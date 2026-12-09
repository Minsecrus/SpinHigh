import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioDispatcher } from './audioEngine';
import {
  checkRerollConstraint,
  computePackArchetype,
  computePipelineSteps,
  createEmptySession,
  getWheelPrereqStatus,
  resolveDrawCount,
  resolveEffectiveWheelOptions,
  runInstantPipeline,
  shouldRunWheel,
} from './pipelineEngine';
import { buildCategoryMap, type PluginRegistry } from './registry';
import type { PackStorageRepo } from './storage';
import type {
  AppSettings,
  PipelineSpeed,
  ProfileSession,
  SerializedWheelPack,
  SpinRecord,
  WheelDefinition,
  WheelPackPlugin,
} from './types';
import { pickWheelColor } from './weights';
import {
  createPluginFromSerializedPack,
  parseSerializedPack,
  serializePackBundle,
} from './packSerializer';
import type { SpinWheelHandle } from './types';

const SPEED_CONFIG: Record<
  PipelineSpeed,
  {
    spinMs: number;
    pauseMs: number;
    switchMs: number;
    rerollPauseMs: number;
    minTurns: number;
    maxTurns: number;
    waitTts: boolean;
  }
> = {
  record: { spinMs: 4100, pauseMs: 1150, switchMs: 320, rerollPauseMs: 900, minTurns: 6, maxTurns: 9, waitTts: true },
  normal: { spinMs: 2400, pauseMs: 720, switchMs: 220, rerollPauseMs: 650, minTurns: 5, maxTurns: 7, waitTts: true },
  fast: { spinMs: 950, pauseMs: 320, switchMs: 120, rerollPauseMs: 360, minTurns: 3, maxTurns: 4, waitTts: false },
  turbo: { spinMs: 440, pauseMs: 130, switchMs: 65, rerollPauseMs: 160, minTurns: 2, maxTurns: 2, waitTts: false },
};

const waitFrames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );

function loadPackWheels(pack: WheelPackPlugin, storage: PackStorageRepo): WheelDefinition[] {
  const saved = storage.getWheels(pack.id);
  const savedVer = storage.getPackVersion(pack.id);
  if (!saved) {
    storage.setPackVersion(pack.id, pack.version);
    return pack.createWheels();
  }
  if (savedVer !== pack.version) {
    const migrated = pack.migrateWheels ? pack.migrateWheels(saved, savedVer) : saved;
    storage.setWheels(pack.id, migrated);
    storage.setPackVersion(pack.id, pack.version);
    return migrated;
  }
  return saved;
}

export interface UseSpinPipelineOptions {
  registry: PluginRegistry;
  storage: PackStorageRepo;
  wheelRef: React.RefObject<SpinWheelHandle | null>;
  onToast: (msg: string, durationMs?: number) => void;
  onRequestTab?: (tab: 'wheel' | 'profile') => void;
}

/**
 * Headless React controller decoupling pack switching, per-pack persistence, manual spin,
 * async automated pipeline loop, dynamic counts, constraint auto-rerolls, and wheel CRUD
 * from the presentation shell.
 */
export function useSpinPipeline({
  registry,
  storage,
  wheelRef,
  onToast,
  onRequestTab,
}: UseSpinPipelineOptions) {
  const audio = useMemo(() => new AudioDispatcher(registry), [registry]);

  // Re-render when plugins are hot-registered / unregistered
  const [registryRev, setRegistryRev] = useState(0);
  useEffect(() => registry.subscribe(() => setRegistryRev((r) => r + 1)), [registry]);

  const packs = useMemo(() => {
    void registryRev;
    return registry.listPacks();
  }, [registry, registryRev]);

  const [activePackId, setActivePackId] = useState<string>(() => {
    const def = registry.getDefaultPack().id;
    const saved = storage.getActivePackId(def);
    return registry.getPack(saved) ? saved : def;
  });

  const activePack: WheelPackPlugin = useMemo(
    () => registry.getPack(activePackId) ?? registry.getDefaultPack(),
    [registry, activePackId, registryRev]
  );

  const categoryMap = useMemo(
    () => buildCategoryMap(activePack.categories),
    [activePack.categories]
  );

  const defaultPackWheels = useMemo(() => activePack.createWheels(), [activePack]);
  const presetMap = useMemo(() => {
    const m = new Map<string, WheelDefinition>();
    defaultPackWheels.forEach((w) => m.set(w.id, w));
    return m;
  }, [defaultPackWheels]);

  const [settings, setSettings] = useState<AppSettings>(() => storage.getSettings());

  const [wheels, setWheels] = useState<WheelDefinition[]>(() =>
    loadPackWheels(activePack, storage)
  );

  const [activeWheelId, setActiveWheelId] = useState<string>(() => {
    const saved = storage.getActiveWheelId(activePack.id);
    const list = storage.getWheels(activePack.id) ?? activePack.createWheels();
    if (saved && list.some((w) => w.id === saved)) return saved;
    return list[0]?.id ?? '';
  });

  const [session, setSession] = useState<ProfileSession>(
    () => storage.getSession(activePack.id) ?? createEmptySession(activePack)
  );

  const [savedSessions, setSavedSessions] = useState<ProfileSession[]>(() =>
    storage.getArchive(activePack.id)
  );

  // Live spin & pipeline flags
  const [liveLabel, setLiveLabel] = useState<string>('??');
  const [isWinnerShown, setIsWinnerShown] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [rerollNotice, setRerollNotice] = useState<string | null>(null);
  const [sessionExcludes, setSessionExcludes] = useState<Record<string, string[]>>({});
  const [pipeRunning, setPipeRunning] = useState<boolean>(false);
  const [pipePaused, setPipePaused] = useState<boolean>(false);

  // Latest mutable refs for async pipeline safety
  const packRef = useRef(activePack);
  packRef.current = activePack;
  const wheelsRef = useRef(wheels);
  wheelsRef.current = wheels;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const pipeTokenRef = useRef(0);
  const pipePausedRef = useRef(false);
  const skipPersistPackRef = useRef<string | null>(null);

  // Persist settings globally
  useEffect(() => storage.setSettings(settings), [storage, settings]);
  useEffect(() => storage.setActivePackId(activePack.id), [storage, activePack.id]);

  // Persist pack-scoped state (guarded during pack switch transition)
  useEffect(() => {
    if (skipPersistPackRef.current === activePack.id) return;
    storage.setWheels(activePack.id, wheels);
  }, [storage, activePack.id, wheels]);

  useEffect(() => {
    if (skipPersistPackRef.current === activePack.id) return;
    storage.setActiveWheelId(activePack.id, activeWheelId);
  }, [storage, activePack.id, activeWheelId]);

  useEffect(() => {
    if (skipPersistPackRef.current === activePack.id) return;
    if (session.packId === activePack.id) {
      storage.setSession(activePack.id, session);
    }
  }, [storage, activePack.id, session]);

  useEffect(() => {
    if (skipPersistPackRef.current === activePack.id) return;
    storage.setArchive(activePack.id, savedSessions);
  }, [storage, activePack.id, savedSessions]);

  const activeWheel = useMemo(
    () => wheels.find((w) => w.id === activeWheelId) || wheels[0],
    [wheels, activeWheelId]
  );

  const effectiveWheelInfo = useMemo(() => {
    if (!activeWheel) return { options: [], reason: undefined as string | undefined };
    return resolveEffectiveWheelOptions(
      activePack,
      activeWheel,
      session.records,
      settings.dynamicWeightLinkage
    );
  }, [activePack, activeWheel, session.records, settings.dynamicWeightLinkage]);

  useEffect(() => {
    if (activeWheel && activeWheel.id !== activeWheelId) {
      setActiveWheelId(activeWheel.id);
    }
  }, [activeWheel, activeWheelId]);

  const pipelineSteps = useMemo(
    () => computePipelineSteps(wheels, session.records, activeWheel?.id ?? null, registry),
    [wheels, session.records, activeWheel?.id, registry]
  );

  const doneCount = useMemo(
    () => pipelineSteps.filter((s) => s.status === 'done').length,
    [pipelineSteps]
  );
  const skippedCount = useMemo(
    () => pipelineSteps.filter((s) => s.status === 'skipped').length,
    [pipelineSteps]
  );
  const eligibleCount = Math.max(1, pipelineSteps.length - skippedCount);

  const currentArchetype = useMemo(
    () => computePackArchetype(activePack, wheels, session.records),
    [activePack, wheels, session.records]
  );

  const profileWidgets = useMemo(
    () => activePack.buildProfileWidgets?.({ wheels, records: session.records }) ?? [],
    [activePack, wheels, session.records]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const stopPipeline = useCallback(
    (silent = false) => {
      pipeTokenRef.current += 1;
      pipePausedRef.current = false;
      setPipeRunning(false);
      setPipePaused(false);
      setRerollNotice(null);
      wheelRef.current?.cancel();
      audio.stopSpeaking();
      setIsSpinning(false);
      if (!silent) onToast('已停止自动流水线', 1600);
    },
    [audio, onToast, wheelRef]
  );

  const togglePausePipeline = useCallback(() => {
    pipePausedRef.current = !pipePausedRef.current;
    setPipePaused(pipePausedRef.current);
  }, []);

  // Switch active WheelPackPlugin cleanly with isolated persistence
  const switchPack = useCallback(
    (nextPackId: string, silent = false) => {
      const target = registry.getPack(nextPackId);
      if (!target || target.id === packRef.current.id) return;

      stopPipeline(true);
      skipPersistPackRef.current = target.id;

      const nextWheels = loadPackWheels(target, storage);
      const savedActive = storage.getActiveWheelId(target.id);
      const nextActiveId =
        savedActive && nextWheels.some((w) => w.id === savedActive)
          ? savedActive
          : nextWheels[0]?.id ?? '';
      const nextSession = storage.getSession(target.id) ?? createEmptySession(target);
      const nextArchive = storage.getArchive(target.id);

      packRef.current = target;
      wheelsRef.current = nextWheels;
      sessionRef.current = nextSession;

      setActivePackId(target.id);
      setWheels(nextWheels);
      setActiveWheelId(nextActiveId);
      setSession(nextSession);
      setSavedSessions(nextArchive);
      setSessionExcludes({});
      setLiveLabel('??');
      setIsWinnerShown(false);
      setRerollNotice(null);

      requestAnimationFrame(() => {
        skipPersistPackRef.current = null;
      });

      onRequestTab?.('wheel');
      if (!silent) onToast(`已切换主题包：「${target.name}」`, 2000);
    },
    [registry, storage, stopPipeline, onRequestTab, onToast]
  );

  // Hot-import a standalone `.pack.json` and register it as a live plugin!
  const importPackFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const fallbackName = file.name.replace(/\.(pack\.)?json$/i, '') || '导入主题包';
        const serialized = parseSerializedPack(parsed, fallbackName);

        // Avoid colliding with built-in pack IDs
        const existing = registry.getPack(serialized.id);
        if (existing && !existing.isExternal) {
          serialized.id = `ext_${serialized.id}_${Date.now().toString(36)}`;
        }

        const plugin = createPluginFromSerializedPack(serialized);
        const prevExts = storage.getExternalPacks().filter((p) => p.id !== serialized.id);
        storage.setExternalPacks([...prevExts, serialized]);
        // Clear any stale wheels under same id so newly imported wheels load fresh
        storage.setWheels(serialized.id, plugin.createWheels());
        storage.setPackVersion(serialized.id, plugin.version);
        registry.registerPack(plugin);
        switchPack(plugin.id, true);
        onToast(`已热加载主题包：「${plugin.name}」（${serialized.wheels.length} 个转盘）`, 2800);
      } catch (err) {
        onToast(`导入失败：${err instanceof Error ? err.message : 'JSON 格式错误'}`, 3200);
      }
    },
    [registry, storage, switchPack, onToast]
  );

  // Export current active pack + tweaked weights as a reusable `.pack.json`
  const exportCurrentPack = useCallback(() => {
    const bundle: SerializedWheelPack = serializePackBundle(packRef.current, wheelsRef.current);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safe = packRef.current.name.replace(/[^\w\u4e00-\u9fa5-]/g, '');
    a.download = `${safe}_${new Date().toISOString().slice(0, 10)}.pack.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`已导出「${packRef.current.name}」主题包`);
  }, [onToast]);

  const removeExternalPack = useCallback(
    (packId: string) => {
      const target = registry.getPack(packId);
      if (!target || !target.isExternal) return;
      if (packRef.current.id === packId) {
        const fallback = registry.listPacks().find((p) => p.id !== packId);
        if (fallback) switchPack(fallback.id, true);
      }
      registry.unregisterPack(packId);
      storage.setExternalPacks(storage.getExternalPacks().filter((p) => p.id !== packId));
      storage.clearPackData(packId);
      onToast(`已卸载外部主题包：「${target.name}」`);
    },
    [registry, storage, switchPack, onToast]
  );

  const waitInterruptible = useCallback(async (ms: number, token: number): Promise<boolean> => {
    const step = 45;
    let elapsed = 0;
    while (elapsed < ms) {
      if (pipeTokenRef.current !== token) return false;
      if (pipePausedRef.current) {
        await new Promise((r) => setTimeout(r, 80));
        continue;
      }
      const chunk = Math.min(step, ms - elapsed);
      await new Promise((r) => setTimeout(r, chunk));
      elapsed += chunk;
    }
    while (pipePausedRef.current) {
      if (pipeTokenRef.current !== token) return false;
      await new Promise((r) => setTimeout(r, 80));
    }
    return pipeTokenRef.current === token;
  }, []);

  const commitDrawResult = useCallback(
    (
      wheel: WheelDefinition,
      label: string,
      color: string,
      extra?: { rerollCount?: number; rerollHistory?: string[]; rerollReason?: string }
    ) => {
      const prev = sessionRef.current;
      const required = resolveDrawCount(wheel, prev.records);
      const existing = prev.records[wheel.id];
      const shouldAppend = existing && !existing.skipped && existing.results.length < required;

      const rec: SpinRecord = {
        wheelId: wheel.id,
        wheelTitle: wheel.title,
        category: wheel.category,
        results: shouldAppend ? [...existing.results, label] : [label],
        colors: shouldAppend ? [...existing.colors, color] : [color],
        timestamp: Date.now(),
        targetDrawCount: required,
        rerollCount: (shouldAppend ? existing.rerollCount ?? 0 : 0) + (extra?.rerollCount ?? 0),
        rerollHistory: [
          ...(shouldAppend ? existing.rerollHistory ?? [] : []),
          ...(extra?.rerollHistory ?? []),
        ],
        rerollReason: extra?.rerollReason ?? existing?.rerollReason,
      };

      const next: ProfileSession = {
        ...prev,
        updatedAt: Date.now(),
        records: { ...prev.records, [wheel.id]: rec },
        recordOrder: prev.recordOrder.includes(wheel.id)
          ? prev.recordOrder
          : [...prev.recordOrder, wheel.id],
      };
      sessionRef.current = next;
      setSession(next);
      return next;
    },
    []
  );

  const selectWheel = useCallback(
    (wheelId: string, clearRecord = false) => {
      if (pipeRunning) stopPipeline(true);
      audio.stopSpeaking();
      setRerollNotice(null);
      setIsWinnerShown(false);
      setLiveLabel('??');
      setActiveWheelId(wheelId);
      if (clearRecord) {
        setSession((prev) => {
          const nextRecs = { ...prev.records };
          delete nextRecs[wheelId];
          const updated: ProfileSession = {
            ...prev,
            completed: false,
            updatedAt: Date.now(),
            records: nextRecs,
            recordOrder: prev.recordOrder.filter((id) => id !== wheelId),
          };
          sessionRef.current = updated;
          return updated;
        });
      }
    },
    [pipeRunning, stopPipeline, audio]
  );

  const handleManualSpin = useCallback(async () => {
    if (!activeWheel || isSpinning || pipeRunning) return;
    audio.unlock();
    audio.stopSpeaking();
    setRerollNotice(null);
    setIsWinnerShown(false);

    const curRec = sessionRef.current.records[activeWheel.id];
    const reqDraws = resolveDrawCount(activeWheel, sessionRef.current.records);
    const exclude = new Set<string>();
    const isMidMulti =
      Boolean(curRec && !curRec.skipped && curRec.results.length > 0 && curRec.results.length < reqDraws);
    const currentPicks = isMidMulti && curRec ? curRec.results : [];

    const effRes = resolveEffectiveWheelOptions(
      packRef.current,
      activeWheel,
      sessionRef.current.records,
      settingsRef.current.dynamicWeightLinkage,
      currentPicks
    );
    const optCount = effRes.options.length;

    if (activeWheel.rule?.uniqueDraws && isMidMulti && curRec) {
      curRec.results.forEach((r) => exclude.add(r));
    } else if (settingsRef.current.noRepeatSession) {
      (sessionExcludes[activeWheel.id] || []).forEach((r) => exclude.add(r));
    }
    if (effRes.excludeLabels) {
      for (const lbl of effRes.excludeLabels) {
        if (exclude.size + 1 < optCount) exclude.add(lbl);
      }
    }

    const res = await wheelRef.current?.spin({
      durationMs: settingsRef.current.spinDurationMs,
      excludeLabels: exclude.size > 0 && exclude.size < optCount ? exclude : undefined,
    });
    if (!res) return;

    setLiveLabel(res.option.label);
    setIsWinnerShown(true);

    const violation = checkRerollConstraint(
      activeWheel,
      res.option.label,
      sessionRef.current.records,
      registry
    );
    if (violation.violated) {
      audio.playReroll(settingsRef.current.soundPackId);
      setRerollNotice(`${violation.reason}（可再次点击重抽）`);
      audio.speak(`${res.option.label}，需要重抽`, {
        enabled: settingsRef.current.ttsEnabled,
        providerId: settingsRef.current.ttsProviderId,
        rate: settingsRef.current.ttsRate,
        volume: settingsRef.current.ttsVolume,
      });
      return;
    }

    const isRare = activeWheel.options.length >= 4 && res.percent <= 6.5;
    audio.playWinChime(settingsRef.current.winChime, settingsRef.current.soundPackId, isRare);

    if (settingsRef.current.noRepeatSession) {
      setSessionExcludes((prev) => {
        const cur = prev[activeWheel.id] || [];
        const next = cur.includes(res.option.label) ? cur : [...cur, res.option.label];
        return {
          ...prev,
          [activeWheel.id]: next.length >= activeWheel.options.length ? [] : next,
        };
      });
    }

    if (settingsRef.current.autoRecordManualSpin) {
      commitDrawResult(activeWheel, res.option.label, res.option.color);
    }

    audio.speak(res.option.label, {
      enabled: settingsRef.current.ttsEnabled,
      providerId: settingsRef.current.ttsProviderId,
      rate: settingsRef.current.ttsRate,
      volume: settingsRef.current.ttsVolume,
    });
  }, [activeWheel, isSpinning, pipeRunning, sessionExcludes, registry, audio, wheelRef, commitDrawResult]);

  const handleNextWheel = useCallback(() => {
    const steps = computePipelineSteps(
      wheelsRef.current,
      sessionRef.current.records,
      activeWheel?.id ?? null,
      registry
    );
    const curIdx = steps.findIndex((s) => s.wheel.id === activeWheel?.id);
    const after = steps
      .slice(curIdx + 1)
      .find((s) => s.status === 'pending' || s.status === 'active');
    const anyLeft = after || steps.find((s) => s.status === 'pending' || s.status === 'active');
    if (anyLeft) {
      selectWheel(anyLeft.wheel.id);
    } else {
      onToast('全部流水线转盘已抽完！可前往档案查看');
      if (!settingsRef.current.pureRecordMode) onRequestTab?.('profile');
    }
  }, [activeWheel?.id, registry, selectWheel, onToast, onRequestTab]);

  const handleNewSession = useCallback(
    (silent = false) => {
      if (pipeRunning) stopPipeline(true);
      audio.stopSpeaking();
      const cur = sessionRef.current;
      const hasRecords = Object.values(cur.records).some(
        (r) => !r.skipped && r.results.length > 0
      );
      if (hasRecords) {
        setSavedSessions((prev) => [cur, ...prev.filter((p) => p.id !== cur.id)].slice(0, 30));
      }
      const fresh = createEmptySession(packRef.current);
      sessionRef.current = fresh;
      setSession(fresh);
      setSessionExcludes({});
      setRerollNotice(null);
      setIsWinnerShown(false);
      setLiveLabel('??');
      if (wheelsRef.current.length > 0) {
        setActiveWheelId(wheelsRef.current[0].id);
      }
      if (!silent) {
        const noun = packRef.current.entityLabel;
        onToast(hasRecords ? `已存档上一份${noun}档案，开启新记录！` : `已重置为新${noun}档案`);
      }
    },
    [pipeRunning, stopPipeline, audio, onToast]
  );

  const startAutoPipeline = useCallback(
    async (watchOnWheel = true) => {
      audio.unlock();
      audio.stopSpeaking();

      const preSteps = computePipelineSteps(
        wheelsRef.current,
        sessionRef.current.records,
        null,
        registry
      );
      if (!preSteps.some((s) => s.status === 'pending' || s.status === 'active')) {
        handleNewSession(true);
      }

      const token = pipeTokenRef.current + 1;
      pipeTokenRef.current = token;
      pipePausedRef.current = false;
      setPipeRunning(true);
      setPipePaused(false);
      if (watchOnWheel) onRequestTab?.('wheel');

      await waitFrames();

      let guard = 0;
      while (pipeTokenRef.current === token && guard < 350) {
        guard++;
        if (pipePausedRef.current) {
          if (!(await waitInterruptible(100, token))) return;
        }

        const curWheels = wheelsRef.current;
        const curRecords = sessionRef.current.records;
        const steps = computePipelineSteps(curWheels, curRecords, null, registry);
        const nextStep = steps.find(
          (s) =>
            (s.status === 'pending' || s.status === 'active') &&
            getWheelPrereqStatus(s.wheel, curRecords, registry).status === 'ready'
        );

        if (!nextStep) {
          const fallback = steps.find((s) => s.status === 'pending' || s.status === 'active');
          if (!fallback) break;
          const chk = shouldRunWheel(fallback.wheel, curRecords, registry);
          const skippedRec: SpinRecord = {
            wheelId: fallback.wheel.id,
            wheelTitle: fallback.wheel.title,
            category: fallback.wheel.category,
            results: [],
            colors: [],
            timestamp: Date.now(),
            skipped: true,
            skipReason: chk.skipReason || '前置条件未满足',
          };
          const updated = {
            ...sessionRef.current,
            records: { ...sessionRef.current.records, [fallback.wheel.id]: skippedRec },
          };
          sessionRef.current = updated;
          setSession(updated);
          continue;
        }

        const wheel = nextStep.wheel;
        const speedCfg = SPEED_CONFIG[settingsRef.current.pipelineSpeed];

        setActiveWheelId(wheel.id);
        setLiveLabel('??');
        setIsWinnerShown(false);
        setRerollNotice(null);

        await waitFrames();
        if (!(await waitInterruptible(speedCfg.switchMs, token))) return;

        const required = resolveDrawCount(wheel, sessionRef.current.records);
        let completed = sessionRef.current.records[wheel.id]?.results.length ?? 0;

        while (completed < required && pipeTokenRef.current === token) {
          const curSpeed = SPEED_CONFIG[settingsRef.current.pipelineSpeed];
          const maxRetries = wheel.rule?.rerollConstraint?.maxRetries ?? 10;
          let rerollCount = 0;
          const rerollHistory: string[] = [];
          let rerollReason: string | undefined;
          let accepted: { label: string; color: string; percent: number } | null = null;
          const invalidCache = new Set<string>();

          const curPicks = sessionRef.current.records[wheel.id]?.results ?? [];
          const effRes = resolveEffectiveWheelOptions(
            packRef.current,
            wheel,
            sessionRef.current.records,
            settingsRef.current.dynamicWeightLinkage,
            curPicks
          );
          const optCount = effRes.options.length;

          for (let attempt = 0; attempt <= maxRetries; attempt++) {
            if (pipeTokenRef.current !== token) return;
            const exclude = new Set<string>();
            if (wheel.rule?.uniqueDraws) {
              curPicks.forEach((x) => exclude.add(x));
            }
            if (effRes.excludeLabels) {
              for (const lbl of effRes.excludeLabels) {
                if (exclude.size + 1 < optCount) exclude.add(lbl);
              }
            }
            if (attempt >= 3) {
              invalidCache.forEach((x) => exclude.add(x));
            }

            setIsWinnerShown(false);
            const result = await wheelRef.current?.spin({
              durationMs: curSpeed.spinMs,
              minTurns: curSpeed.minTurns,
              maxTurns: curSpeed.maxTurns,
              excludeLabels:
                exclude.size > 0 && exclude.size < optCount ? exclude : undefined,
            });
            if (!result || pipeTokenRef.current !== token) return;

            setLiveLabel(result.option.label);
            setIsWinnerShown(true);

            if (settingsRef.current.pipelineAutoReroll) {
              const check = checkRerollConstraint(
                wheel,
                result.option.label,
                sessionRef.current.records,
                registry
              );
              if (check.violated && attempt < maxRetries) {
                rerollCount++;
                rerollHistory.push(result.option.label);
                rerollReason = check.reason;
                invalidCache.add(result.option.label);
                audio.playReroll(settingsRef.current.soundPackId);
                setRerollNotice(`${check.reason}（第 ${rerollCount} 次）`);
                if (!(await waitInterruptible(curSpeed.rerollPauseMs, token))) return;
                continue;
              }
            }

            accepted = {
              label: result.option.label,
              color: result.option.color,
              percent: result.percent,
            };
            setRerollNotice(null);
            break;
          }

          if (!accepted || pipeTokenRef.current !== token) return;

          const isRare = wheel.options.length >= 4 && accepted.percent <= 6.5;
          audio.playWinChime(
            settingsRef.current.winChime,
            settingsRef.current.soundPackId,
            isRare
          );

          commitDrawResult(wheel, accepted.label, accepted.color, {
            rerollCount,
            rerollHistory,
            rerollReason,
          });
          completed++;

          const liveSpeed = SPEED_CONFIG[settingsRef.current.pipelineSpeed];
          const shouldSpeak =
            settingsRef.current.ttsEnabled && settingsRef.current.pipelineSpeed !== 'turbo';
          const ttsPromise = audio.speak(accepted.label, {
            enabled: shouldSpeak,
            providerId: settingsRef.current.ttsProviderId,
            rate: settingsRef.current.ttsRate,
            volume: settingsRef.current.ttsVolume,
          });

          if (settingsRef.current.pipelineWaitTts && liveSpeed.waitTts && shouldSpeak) {
            await ttsPromise;
          }
          if (!(await waitInterruptible(liveSpeed.pauseMs, token))) return;
        }
      }

      if (pipeTokenRef.current === token) {
        const arch = computePackArchetype(
          packRef.current,
          wheelsRef.current,
          sessionRef.current.records
        );
        const doneSession: ProfileSession = {
          ...sessionRef.current,
          completed: true,
          updatedAt: Date.now(),
          archetype: arch,
        };
        sessionRef.current = doneSession;
        setSession(doneSession);
        setPipeRunning(false);
        setPipePaused(false);
        setRerollNotice(null);
        onToast(`🎉 生成完成！称号：「${arch.title}」`, 4000);
      }
    },
    [audio, registry, handleNewSession, onRequestTab, waitInterruptible, wheelRef, commitDrawResult, onToast]
  );

  const handleInstantGenerateAll = useCallback(() => {
    audio.unlock();
    if (pipeRunning) stopPipeline(true);
    audio.stopSpeaking();

    const curWheels = wheelsRef.current;
    const preSteps = computePipelineSteps(curWheels, sessionRef.current.records, null, registry);
    const allDone = !preSteps.some((s) => s.status === 'pending' || s.status === 'active');

    let baseSession = sessionRef.current;
    if (allDone) {
      const prev = sessionRef.current;
      setSavedSessions((list) => [prev, ...list.filter((p) => p.id !== prev.id)].slice(0, 30));
      baseSession = createEmptySession(packRef.current);
    }

    const { session: finished } = runInstantPipeline({
      pack: packRef.current,
      wheels: curWheels,
      baseSession,
      registry,
      autoReroll: settingsRef.current.pipelineAutoReroll,
      dynamicWeightLinkage: settingsRef.current.dynamicWeightLinkage,
    });

    sessionRef.current = finished;
    setSession(finished);
    audio.playWinChime(settingsRef.current.winChime, settingsRef.current.soundPackId, true);
    onRequestTab?.('profile');
    onToast(
      `✨ 已瞬抽完整${packRef.current.entityLabel}：「${finished.archetype?.title ?? '完成'}」`,
      3000
    );
  }, [audio, pipeRunning, stopPipeline, registry, onRequestTab, onToast]);

  // Wheel CRUD
  const saveWheel = useCallback(
    (updated: WheelDefinition) => {
      setWheels((prev) =>
        prev.some((w) => w.id === updated.id)
          ? prev.map((w) => (w.id === updated.id ? updated : w))
          : [...prev, updated]
      );
      setActiveWheelId(updated.id);
      onToast(`已保存「${updated.title}」`, 1800);
    },
    [onToast]
  );

  const updateWheelInline = useCallback((updated: WheelDefinition) => {
    setWheels((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
  }, []);

  const duplicateWheel = useCallback(
    (wheelId: string) => {
      const orig = wheelsRef.current.find((w) => w.id === wheelId);
      if (!orig) return;
      const copyId = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const copy: WheelDefinition = {
        ...orig,
        id: copyId,
        title: `${orig.title} (副本)`,
        isPreset: false,
        options: orig.options.map((o, i) => ({ ...o, id: `${copyId}_o${i + 1}` })),
        rule: { ...(orig.rule || {}), inPipeline: false },
      };
      setWheels((prev) => {
        const idx = prev.findIndex((w) => w.id === wheelId);
        const next = [...prev];
        next.splice(idx + 1, 0, copy);
        return next;
      });
      onToast(`已复制「${orig.title}」`, 1600);
    },
    [onToast]
  );

  const deleteWheel = useCallback(
    (wheelId: string) => {
      if (wheelsRef.current.length <= 1) return;
      const target = wheelsRef.current.find((w) => w.id === wheelId);
      setWheels((prev) => prev.filter((w) => w.id !== wheelId));
      setActiveWheelId((cur) => {
        if (cur !== wheelId) return cur;
        return wheelsRef.current.find((w) => w.id !== wheelId)?.id ?? cur;
      });
      if (target) onToast(`已删除「${target.title}」`, 1600);
    },
    [onToast]
  );

  const reorderWheel = useCallback((fromId: string, toId: string) => {
    if (fromId === toId) return;
    setWheels((prev) => {
      const fromIdx = prev.findIndex((w) => w.id === fromId);
      const toIdx = prev.findIndex((w) => w.id === toId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const next = [...prev];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      return next;
    });
  }, []);

  const createDraftWheel = useCallback((): WheelDefinition => {
    const id = `custom_${Date.now().toString(36)}`;
    const colors = registry.getDefaultColors();
    return {
      id,
      title: '新转盘',
      category: 'custom',
      isPreset: false,
      rule: { inPipeline: false, drawCount: 1, uniqueDraws: false },
      options: ['选项一', '选项二', '选项三', '选项四'].map((label, i) => ({
        id: `${id}_o${i + 1}`,
        label,
        weight: 10,
        color: pickWheelColor(i, 4, colors),
      })),
    };
  }, [registry]);

  const restoreSinglePreset = useCallback(
    (wheelId: string): WheelDefinition | null => {
      const orig = presetMap.get(wheelId);
      if (!orig) return null;
      const cloned: WheelDefinition = {
        ...orig,
        options: orig.options.map((o) => ({ ...o })),
      };
      setWheels((prev) => prev.map((w) => (w.id === wheelId ? cloned : w)));
      onToast(`已恢复「${orig.title}」默认权重`, 1800);
      return cloned;
    },
    [presetMap, onToast]
  );

  const resetAllDefaults = useCallback(() => {
    const customs = wheelsRef.current.filter((w) => !presetMap.has(w.id));
    storage.setPackVersion(packRef.current.id, packRef.current.version);
    setWheels([...packRef.current.createWheels(), ...customs]);
    onToast(`已恢复「${packRef.current.name}」默认题库与权重`);
  }, [presetMap, storage, onToast]);

  const skipStep = useCallback((wheelId: string) => {
    const target = wheelsRef.current.find((w) => w.id === wheelId);
    if (!target) return;
    setSession((prev) => {
      const up: ProfileSession = {
        ...prev,
        updatedAt: Date.now(),
        records: {
          ...prev.records,
          [wheelId]: {
            wheelId,
            wheelTitle: target.title,
            category: target.category,
            results: [],
            colors: [],
            timestamp: Date.now(),
            skipped: true,
            skipReason: '手动跳过',
          },
        },
      };
      sessionRef.current = up;
      return up;
    });
  }, []);

  const clearStepAndFocus = useCallback(
    (wheelId: string) => {
      selectWheel(wheelId, true);
      onRequestTab?.('wheel');
    },
    [selectWheel, onRequestTab]
  );

  const renameSession = useCallback((name: string) => {
    setSession((prev) => {
      const up = { ...prev, name, updatedAt: Date.now() };
      sessionRef.current = up;
      return up;
    });
  }, []);

  const loadArchivedSession = useCallback(
    (id: string) => {
      const found = savedSessions.find((p) => p.id === id);
      if (!found) return;
      const cur = sessionRef.current;
      const curHas = Object.values(cur.records).some((r) => !r.skipped && r.results.length > 0);
      setSavedSessions((prev) => {
        const rest = prev.filter((p) => p.id !== id && p.id !== cur.id);
        return curHas ? [cur, ...rest] : rest;
      });
      sessionRef.current = found;
      setSession(found);
      onToast(`已载入档案：${found.name}`);
    },
    [savedSessions, onToast]
  );

  const deleteArchivedSession = useCallback((id: string) => {
    setSavedSessions((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const appendWheel = useCallback(
    (wheel: WheelDefinition) => {
      setWheels((prev) => [...prev, wheel]);
      selectWheel(wheel.id);
      onRequestTab?.('wheel');
      onToast(`已添加「${wheel.title}」`);
    },
    [selectWheel, onRequestTab, onToast]
  );

  return {
    audio,
    packs,
    activePack,
    categoryMap,
    presetMap,
    settings,
    updateSettings,
    wheels,
    activeWheel,
    activeWheelOptions: effectiveWheelInfo.options,
    activeLinkageReason: effectiveWheelInfo.reason,
    activeWheelId,
    session,
    savedSessions,
    pipelineSteps,
    doneCount,
    skippedCount,
    eligibleCount,
    currentArchetype,
    profileWidgets,
    liveLabel,
    setLiveLabel,
    isWinnerShown,
    isSpinning,
    setIsSpinning,
    rerollNotice,
    pipeRunning,
    pipePaused,
    switchPack,
    importPackFile,
    exportCurrentPack,
    removeExternalPack,
    selectWheel,
    handleManualSpin,
    handleNextWheel,
    handleNewSession,
    startAutoPipeline,
    stopPipeline,
    togglePausePipeline,
    handleInstantGenerateAll,
    saveWheel,
    updateWheelInline,
    duplicateWheel,
    deleteWheel,
    reorderWheel,
    createDraftWheel,
    restoreSinglePreset,
    resetAllDefaults,
    skipStep,
    clearStepAndFocus,
    renameSession,
    loadArchivedSession,
    deleteArchivedSession,
    appendWheel,
  };
}
