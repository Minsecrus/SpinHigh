import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  FastForward,
  Gamepad2,
  GitBranch,
  Layers,
  List,
  MoreHorizontal,
  Pause,
  PenSquare,
  Play,
  RefreshCw,
  Settings,
  SkipForward,
  SlidersHorizontal,
  Square,
  UserPlus,
  UserRound,
  Video,
  Zap,
} from 'lucide-react';
import { resolveDrawCount } from './core/pipelineEngine';
import { defaultRegistry, type PluginRegistry } from './core/registry';
import { defaultStorageRepo, type PackStorageRepo } from './core/storage';
import type { MainTab, WheelDefinition } from './core/types';
import { useSpinPipeline } from './core/useSpinPipeline';
import { SpinWheelCanvas, type SpinWheelHandle } from './components/SpinWheelCanvas';
import { WheelListDrawer } from './components/WheelListDrawer';
import { WheelEditorModal } from './components/WheelEditorModal';
import { PipelineTab } from './components/PipelineTab';
import { ProfileTab } from './components/ProfileTab';
import { NumberGeneratorTab } from './components/NumberGeneratorTab';
import { PackSwitcherModal } from './components/PackSwitcherModal';
import {
  DiscoverTab,
  MoreMenuSheet,
  QuickWeightSheet,
  SettingsModal,
} from './components/SettingsAndSheets';

export interface SpinHighAppProps {
  /** Custom PluginRegistry instance for embedding or testing */
  registry?: PluginRegistry;
  /** Custom StorageRepo (e.g., IndexedDB / Memory / Cloud adapter) */
  storage?: PackStorageRepo;
}

function WheelTabIcon({ active }: { active: boolean }) {
  if (active) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="#E53F52" />
        <path d="M12 12 L12 2 A10 10 0 0 1 20.66 7 Z" fill="#F27280" />
        <path d="M12 12 L20.66 7 A10 10 0 0 1 20.66 17 Z" fill="#D42F44" />
        <path d="M12 12 L20.66 17 A10 10 0 0 1 12 22 Z" fill="#F48F9A" />
        <path d="M12 12 L12 22 A10 10 0 0 1 3.34 17 Z" fill="#E53F52" />
        <path d="M12 12 L3.34 17 A10 10 0 0 1 3.34 7 Z" fill="#F27280" />
        <circle cx="12" cy="12" r="3.4" fill="#FFFFFF" />
        <polygon points="12,7.1 10.6,9.5 13.4,9.5" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 2.8 V8.8 M20 7.4 L14.8 10.4 M20 16.6 L14.8 13.6 M12 21.2 V15.2 M4 16.6 L9.2 13.6 M4 7.4 L9.2 10.4"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <circle cx="12" cy="12" r="3" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function BrandLogoSvg({ colors }: { colors: readonly string[] }) {
  const segs = colors.slice(0, 8);
  return (
    <svg className="aside-logo" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#FFFFFF" />
      <g transform="translate(32,32)">
        {segs.map((color, i) => {
          const a0 = (i * Math.PI * 2) / segs.length - Math.PI / 2;
          const a1 = ((i + 1) * Math.PI * 2) / segs.length - Math.PI / 2;
          const r = 24;
          const x0 = Math.cos(a0) * r;
          const y0 = Math.sin(a0) * r;
          const x1 = Math.cos(a1) * r;
          const y1 = Math.sin(a1) * r;
          return (
            <path
              key={`${color}_${i}`}
              d={`M 0 0 L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`}
              fill={color}
            />
          );
        })}
        <circle r="6.2" fill="#FFFFFF" />
        <polygon points="0,-9.2 -2.8,-5 2.8,-5" fill="#FFFFFF" />
      </g>
    </svg>
  );
}

export default function App({
  registry = defaultRegistry,
  storage = defaultStorageRepo,
}: SpinHighAppProps = {}) {
  const [activeTab, setActiveTab] = useState<MainTab>('wheel');
  const [listOpen, setListOpen] = useState(false);
  const [editorTarget, setEditorTarget] = useState<{
    wheel: WheelDefinition;
    isNew: boolean;
  } | null>(null);
  const [quickWeightOpen, setQuickWeightOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [packsOpen, setPacksOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const wheelRef = useRef<SpinWheelHandle | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [wheelSize, setWheelSize] = useState<number>(324);

  const showToast = useCallback((msg: string, dur = 2400) => {
    setToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), dur);
  }, []);

  const handleRequestTab = useCallback((tab: 'wheel' | 'profile') => {
    setActiveTab(tab);
  }, []);

  const ctrl = useSpinPipeline({
    registry,
    storage,
    wheelRef,
    onToast: showToast,
    onRequestTab: handleRequestTab,
  });

  const {
    audio,
    packs,
    activePack,
    categoryMap,
    presetMap,
    settings,
    updateSettings,
    wheels,
    activeWheel,
    activeWheelOptions,
    activeLinkageReason,
    session,
    savedSessions,
    pipelineSteps,
    doneCount,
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
  } = ctrl;

  const palettes = registry.listPalettes();
  const weightPresets = registry.listWeightPresets();
  const soundPacks = registry.listSoundPacks();
  const defaultColors = registry.getDefaultColors();

  // Keep canvas size responsive to available vertical/horizontal room
  useEffect(() => {
    if (activeTab !== 'wheel') return;
    const el = stageWrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const usable = Math.min(rect.width - 12, rect.height - 12) - 36;
      const clamped = Math.max(210, Math.min(368, Math.floor(usable)));
      if (Number.isFinite(clamped) && clamped > 0) setWheelSize(clamped);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeTab, settings.pureRecordMode, settings.desktopPhoneFrame]);

  const activeWheelRec = activeWheel ? session.records[activeWheel.id] : undefined;
  const activeReqDraws = activeWheel ? resolveDrawCount(activeWheel, session.records) : 1;

  // Build inline display slots for multi-draw ("?? + ??" -> "大学专科 + ??" -> "大学专科 + 大学本科")
  const resultSlots = useMemo(() => {
    const autoTrack = settings.autoRecordManualSpin || pipeRunning;
    const saved =
      autoTrack && activeWheelRec && !activeWheelRec.skipped ? activeWheelRec.results : [];
    const savedColors =
      autoTrack && activeWheelRec && !activeWheelRec.skipped ? activeWheelRec.colors : [];

    if (activeReqDraws <= 1) {
      if (isSpinning) return [{ text: liveLabel, state: 'rolling' as const }];
      if (rerollNotice) return [{ text: liveLabel, state: 'reroll' as const }];
      if (isWinnerShown && liveLabel !== '??') {
        return [{ text: liveLabel, state: 'just-won' as const, color: savedColors[0] }];
      }
      if (saved.length > 0) {
        return [{ text: saved[0], state: 'filled' as const, color: savedColors[0] }];
      }
      return [{ text: liveLabel, state: 'next' as const }];
    }

    const respinningFull = saved.length >= activeReqDraws && (isSpinning || Boolean(rerollNotice));
    const base = respinningFull ? [] : saved.slice(0, activeReqDraws);
    const baseColors = respinningFull ? [] : savedColors.slice(0, activeReqDraws);
    const filledCount = base.length;

    return Array.from({ length: activeReqDraws }, (_, i) => {
      if (i < filledCount) {
        const justWon =
          isWinnerShown && !isSpinning && !rerollNotice && i === filledCount - 1;
        return {
          text: base[i],
          state: justWon ? ('just-won' as const) : ('filled' as const),
          color: baseColors[i],
        };
      }
      if (i === filledCount) {
        if (isSpinning) return { text: liveLabel, state: 'rolling' as const };
        if (rerollNotice) return { text: liveLabel, state: 'reroll' as const };
        if (!autoTrack && isWinnerShown && liveLabel !== '??') {
          return { text: liveLabel, state: 'just-won' as const };
        }
        return { text: '??', state: 'next' as const };
      }
      return { text: '??', state: 'pending' as const };
    });
  }, [
    activeReqDraws,
    activeWheelRec,
    settings.autoRecordManualSpin,
    pipeRunning,
    isSpinning,
    isWinnerShown,
    rerollNotice,
    liveLabel,
  ]);

  const multiSlotSizeClass = useMemo(() => {
    if (!activeWheel || activeReqDraws <= 1) return '';
    const lens = activeWheel.options.map((o) => o.label.length).sort((a, b) => a - b);
    const p85 = lens.length
      ? lens[Math.min(lens.length - 1, Math.floor(lens.length * 0.85))]
      : 4;
    const actualChars = resultSlots.reduce((sum, s) => sum + s.text.length, 0);
    const estChars =
      Math.max(actualChars, activeReqDraws * Math.min(p85, 8)) + (activeReqDraws - 1) * 3;
    if (estChars <= 13) return 'is-multi-lg';
    if (estChars <= 21) return 'is-multi-md';
    return 'is-multi-sm';
  }, [activeWheel, activeReqDraws, resultSlots]);

  // Enforce "must finish spinning current wheel before advancing to next"
  const activeWheelCompleted = useMemo(() => {
    if (!activeWheel) return false;
    if (activeWheel.rule?.inPipeline === false || !settings.autoRecordManualSpin) {
      return isWinnerShown && !rerollNotice;
    }
    return Boolean(
      activeWheelRec &&
        !activeWheelRec.skipped &&
        activeWheelRec.results.length >= activeReqDraws &&
        !rerollNotice
    );
  }, [
    activeWheel,
    activeWheelRec,
    activeReqDraws,
    settings.autoRecordManualSpin,
    isWinnerShown,
    rerollNotice,
  ]);

  const canGoNext = !isSpinning && !pipeRunning && activeWheelCompleted;

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (editorTarget) setEditorTarget(null);
        else if (packsOpen) setPacksOpen(false);
        else if (quickWeightOpen) setQuickWeightOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (moreOpen) setMoreOpen(false);
        else if (listOpen) setListOpen(false);
        return;
      }

      if (editorTarget || packsOpen || quickWeightOpen || settingsOpen || moreOpen || listOpen) {
        return;
      }
      if (activeTab !== 'wheel') return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (pipeRunning) ctrl.togglePausePipeline();
        else ctrl.handleManualSpin();
      } else if (e.key === 'l' || e.key === 'L') {
        setListOpen(true);
      } else if (e.key === 'n' || e.key === 'N') {
        if (canGoNext) {
          ctrl.handleNextWheel();
        } else if (!isSpinning && !pipeRunning) {
          showToast('请先完成当前转盘旋转', 1400);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeTab,
    editorTarget,
    packsOpen,
    quickWeightOpen,
    settingsOpen,
    moreOpen,
    listOpen,
    pipeRunning,
    isSpinning,
    canGoNext,
    showToast,
    ctrl,
  ]);

  const startAutoAndCloseOverlays = useCallback(
    (watchOnWheel = true) => {
      setListOpen(false);
      setQuickWeightOpen(false);
      setSettingsOpen(false);
      setMoreOpen(false);
      setPacksOpen(false);
      ctrl.startAutoPipeline(watchOnWheel);
    },
    [ctrl]
  );

  const recentRecords = useMemo(
    () =>
      Object.values(session.records)
        .filter((r) => !r.skipped && r.results.length > 0)
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 8),
    [session.records]
  );

  const effectiveTab: MainTab =
    settings.pureRecordMode && (activeTab === 'pipeline' || activeTab === 'profile')
      ? 'wheel'
      : !settings.pureRecordMode && activeTab === 'discover'
        ? 'pipeline'
        : activeTab;

  return (
    <div className={`app-outer ${settings.desktopPhoneFrame ? '' : 'is-fullbleed'}`}>
      <div className="app-shell">
        {toast && <div className="app-toast">{toast}</div>}

        <main className="app-main">
          {effectiveTab === 'wheel' && activeWheel && (
            <div className="wheel-page">
              <header className="wheel-topbar">
                <button
                  className="icon-btn"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="设置"
                  title="设置"
                >
                  <Settings size={20} strokeWidth={1.7} />
                </button>

                {(!settings.pureRecordMode || pipeRunning) && (
                  <span className="topbar-progress" title="已完成进度">
                    {pipeRunning && !pipePaused && <i className="pipe-strip-dot is-live" />}
                    {doneCount}/{eligibleCount}
                  </span>
                )}

                <button
                  className="icon-btn"
                  onClick={() => setMoreOpen(true)}
                  aria-label="更多"
                  title="更多"
                >
                  <MoreHorizontal size={21} strokeWidth={1.8} />
                </button>
              </header>

              <div className="wheel-title-wrap">
                <h1 className="wheel-plain-title">{activeWheel.title}</h1>
              </div>

              <div className="live-result-wrap">
                {activeReqDraws > 1 ? (
                  <div
                    className={`live-result-slots ${multiSlotSizeClass}`}
                    aria-live="polite"
                  >
                    {resultSlots.map((slot, i) => (
                      <span key={i} className="live-slot-item">
                        {i > 0 && (
                          <span className="live-slot-sep" aria-hidden="true">
                            +
                          </span>
                        )}
                        <span
                          className={`live-slot is-${slot.state}`}
                          style={
                            slot.color
                              ? ({ '--slot-color': slot.color } as React.CSSProperties)
                              : undefined
                          }
                        >
                          {slot.text}
                        </span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`live-result-text ${
                      resultSlots[0].text.length > 9 ? 'is-compact' : ''
                    } ${resultSlots[0].state === 'just-won' ? 'is-winner' : ''} ${
                      resultSlots[0].state === 'reroll' ? 'is-reroll' : ''
                    }`}
                  >
                    {resultSlots[0].text}
                  </div>
                )}

                {rerollNotice && (
                  <div className="reroll-inline-banner">
                    <RefreshCw size={11} />
                    <span>{rerollNotice}</span>
                  </div>
                )}
              </div>

              <div className="wheel-center-flex" ref={stageWrapRef}>
                <SpinWheelCanvas
                  ref={wheelRef}
                  wheelKey={`${activePack.id}::${activeWheel.id}`}
                  options={activeWheelOptions}
                  dimNonWinners={settings.dimNonWinners}
                  showWeightHints={settings.showWeightHints}
                  confettiOnRare={settings.confettiOnRare}
                  disabled={pipeRunning}
                  size={wheelSize}
                  onTick={(ratio) => audio.playTick(settings.soundPackId, ratio)}
                  onSpinStart={() => setIsSpinning(true)}
                  onPointerChange={(lbl) => setLiveLabel(lbl)}
                  onSpinEnd={() => setIsSpinning(false)}
                  onWheelClick={ctrl.handleManualSpin}
                />
              </div>

              {/* Unified single-row player transport bar */}
              <div className="wheel-transport-row" role="toolbar" aria-label="转盘控制">
                <button
                  className="icon-btn is-muted"
                  onClick={() => setQuickWeightOpen(true)}
                  disabled={pipeRunning}
                  aria-label="快捷微调权重"
                  title={activeLinkageReason ? `权重（${activeLinkageReason}）` : '权重'}
                >
                  <SlidersHorizontal size={19} strokeWidth={1.7} />
                </button>

                <button
                  className="icon-btn is-muted"
                  onClick={() => setListOpen(true)}
                  disabled={pipeRunning}
                  aria-label="转盘列表"
                  title="转盘列表 (L)"
                >
                  <List size={20} strokeWidth={1.75} />
                </button>

                {pipeRunning ? (
                  <button
                    className="transport-play-btn is-running"
                    onClick={ctrl.togglePausePipeline}
                    aria-label={pipePaused ? '继续自动连抽' : '暂停自动连抽'}
                    title={pipePaused ? '继续 (Space)' : '暂停 (Space)'}
                  >
                    {pipePaused ? (
                      <Play size={22} fill="currentColor" style={{ marginLeft: 2 }} />
                    ) : (
                      <Pause size={21} fill="currentColor" />
                    )}
                  </button>
                ) : (
                  <button
                    className={`transport-play-btn ${isSpinning ? 'is-spinning' : ''}`}
                    onClick={ctrl.handleManualSpin}
                    disabled={isSpinning}
                    aria-label="点击旋转"
                    title="旋转当前转盘 (Space)"
                  >
                    <Play size={22} fill="currentColor" style={{ marginLeft: 2 }} />
                  </button>
                )}

                {pipeRunning ? (
                  <button
                    className="icon-btn is-muted is-stop-active"
                    onClick={() => ctrl.stopPipeline(false)}
                    aria-label="停止自动连抽"
                    title="停止连抽"
                  >
                    <Square size={16} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    className={`icon-btn is-muted ${canGoNext ? 'is-next-ready' : ''}`}
                    onClick={ctrl.handleNextWheel}
                    disabled={!canGoNext}
                    aria-label="下一个转盘"
                    title={canGoNext ? '下一个 (N)' : '请先旋转当前转盘'}
                  >
                    <SkipForward size={20} strokeWidth={1.75} />
                  </button>
                )}

                <button
                  className="icon-btn is-muted"
                  onClick={() => setEditorTarget({ wheel: activeWheel, isNew: false })}
                  disabled={pipeRunning}
                  aria-label="编辑当前转盘"
                  title="编辑"
                >
                  <PenSquare size={19} strokeWidth={1.7} />
                </button>
              </div>
            </div>
          )}

          {effectiveTab === 'pipeline' && (
            <PipelineTab
              pack={activePack}
              categoryMap={categoryMap}
              steps={pipelineSteps}
              isRunning={pipeRunning}
              isPaused={pipePaused}
              activeWheelId={activeWheel?.id ?? ''}
              settings={settings}
              rerollToast={rerollNotice}
              onUpdateSettings={updateSettings}
              onStartAuto={startAutoAndCloseOverlays}
              onPauseToggle={ctrl.togglePausePipeline}
              onStopAuto={() => ctrl.stopPipeline(false)}
              onInstantGenerateAll={ctrl.handleInstantGenerateAll}
              onNewStudent={() => ctrl.handleNewSession(false)}
              onJumpToWheel={(id, clearAndRespin) => {
                ctrl.selectWheel(id, clearAndRespin);
                setActiveTab('wheel');
              }}
              onSkipStep={ctrl.skipStep}
              onClearStep={ctrl.clearStepAndFocus}
              onEditWheel={(id) => {
                const target = wheels.find((w) => w.id === id);
                if (target) setEditorTarget({ wheel: target, isNew: false });
              }}
              onOpenProfile={() => setActiveTab('profile')}
            />
          )}

          {effectiveTab === 'profile' && (
            <ProfileTab
              pack={activePack}
              categoryMap={categoryMap}
              archetype={currentArchetype}
              widgets={profileWidgets}
              profile={session}
              savedProfiles={savedSessions}
              wheels={wheels}
              paletteColors={defaultColors}
              onRenameProfile={ctrl.renameSession}
              onNewStudent={() => ctrl.handleNewSession(false)}
              onInstantGenerateAll={ctrl.handleInstantGenerateAll}
              onLoadProfile={ctrl.loadArchivedSession}
              onDeleteProfile={ctrl.deleteArchivedSession}
              onRespinWheel={(id) => {
                ctrl.selectWheel(id, true);
                setActiveTab('wheel');
              }}
            />
          )}

          {effectiveTab === 'discover' && (
            <DiscoverTab
              pack={activePack}
              packs={packs}
              wheelCount={wheels.length}
              doneCount={doneCount}
              onSwitchPack={(id) => ctrl.switchPack(id)}
              onOpenPacks={() => setPacksOpen(true)}
              onStartPipeline={() => startAutoAndCloseOverlays(true)}
              onOpenPipeline={() => {
                updateSettings({ pureRecordMode: false });
                setActiveTab('pipeline');
              }}
              onOpenProfile={() => {
                updateSettings({ pureRecordMode: false });
                setActiveTab('profile');
              }}
              onAppendWheel={ctrl.appendWheel}
              onTogglePureRecord={() => updateSettings({ pureRecordMode: false })}
            />
          )}

          {effectiveTab === 'number' && (
            <NumberGeneratorTab settings={settings} audio={audio} />
          )}
        </main>

        <nav className="bottom-tabbar" aria-label="主导航">
          <button
            className={`tab-item ${effectiveTab === 'wheel' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('wheel')}
          >
            <WheelTabIcon active={effectiveTab === 'wheel'} />
            <span>转盘</span>
          </button>

          {settings.pureRecordMode ? (
            <button
              className={`tab-item ${effectiveTab === 'discover' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('discover')}
            >
              <Gamepad2 size={21} strokeWidth={1.85} />
              <span>发现</span>
            </button>
          ) : (
            <>
              <button
                className={`tab-item ${effectiveTab === 'pipeline' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('pipeline')}
              >
                <GitBranch size={20} strokeWidth={1.85} />
                <span>流水线</span>
                {pipeRunning && <span className="tab-live-dot" />}
              </button>

              <button
                className={`tab-item ${effectiveTab === 'profile' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('profile')}
              >
                <UserRound size={20} strokeWidth={1.85} />
                <span>档案</span>
              </button>
            </>
          )}

          <button
            className={`tab-item ${effectiveTab === 'number' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('number')}
          >
            <span className="num-23-icon">
              <span>23</span>
            </span>
            <span>数字</span>
          </button>
        </nav>

        <WheelListDrawer
          open={listOpen}
          wheels={wheels}
          categoryMap={categoryMap}
          activeWheelId={activeWheel?.id ?? ''}
          records={session.records}
          pureRecordMode={settings.pureRecordMode}
          onClose={() => setListOpen(false)}
          onSelect={(id) => {
            ctrl.selectWheel(id, false);
            setActiveTab('wheel');
          }}
          onEdit={(id) => {
            const target = wheels.find((w) => w.id === id);
            if (target) setEditorTarget({ wheel: target, isNew: false });
          }}
          onDuplicate={ctrl.duplicateWheel}
          onDelete={ctrl.deleteWheel}
          onCreate={() => setEditorTarget({ wheel: ctrl.createDraftWheel(), isNew: true })}
          onReorderWheel={ctrl.reorderWheel}
        />

        {activeWheel && (
          <QuickWeightSheet
            open={quickWeightOpen}
            wheel={activeWheel}
            weightPresets={weightPresets}
            showWeightHints={settings.showWeightHints}
            onToggleHints={(v) => updateSettings({ showWeightHints: v })}
            onClose={() => setQuickWeightOpen(false)}
            onUpdateWheel={ctrl.updateWheelInline}
            onOpenFullEditor={() => setEditorTarget({ wheel: activeWheel, isNew: false })}
            onRestorePreset={ctrl.restoreSinglePreset}
            isPreset={presetMap.has(activeWheel.id)}
            effectiveOptions={activeWheelOptions}
            linkageReason={activeLinkageReason}
          />
        )}

        <WheelEditorModal
          open={Boolean(editorTarget)}
          wheel={editorTarget?.wheel ?? null}
          categories={activePack.categories}
          palettes={palettes}
          weightPresets={weightPresets}
          isNew={editorTarget?.isNew}
          canRestorePreset={Boolean(
            editorTarget && !editorTarget.isNew && presetMap.has(editorTarget.wheel.id)
          )}
          onClose={() => setEditorTarget(null)}
          onSave={ctrl.saveWheel}
          onRestorePreset={ctrl.restoreSinglePreset}
        />

        <SettingsModal
          open={settingsOpen}
          settings={settings}
          soundPacks={soundPacks}
          entityLabel={activePack.entityLabel}
          onUpdate={updateSettings}
          onClose={() => setSettingsOpen(false)}
        />

        <MoreMenuSheet
          open={moreOpen}
          pack={activePack}
          packCount={packs.length}
          pureRecordMode={settings.pureRecordMode}
          onClose={() => setMoreOpen(false)}
          onOpenPacks={() => setPacksOpen(true)}
          onExportPack={ctrl.exportCurrentPack}
          onImportPack={ctrl.importPackFile}
          onResetAllDefaults={ctrl.resetAllDefaults}
          onNewStudent={() => ctrl.handleNewSession(false)}
          onTogglePureRecord={() => updateSettings({ pureRecordMode: !settings.pureRecordMode })}
          onOpenPipeline={() => {
            if (settings.pureRecordMode) updateSettings({ pureRecordMode: false });
            setActiveTab('pipeline');
          }}
          onOpenProfile={() => {
            if (settings.pureRecordMode) updateSettings({ pureRecordMode: false });
            setActiveTab('profile');
          }}
        />

        <PackSwitcherModal
          open={packsOpen}
          registry={registry}
          packs={packs}
          activePackId={activePack.id}
          activeWheelCount={wheels.length}
          onClose={() => setPacksOpen(false)}
          onSelectPack={(id) => ctrl.switchPack(id)}
          onImportPack={ctrl.importPackFile}
          onExportCurrentPack={ctrl.exportCurrentPack}
          onRemoveExternalPack={ctrl.removeExternalPack}
        />
      </div>

      {settings.desktopPhoneFrame && !settings.pureRecordMode && (
        <aside className="desktop-aside" aria-label="快捷控制台">
          <div className="aside-brand">
            <BrandLogoSvg colors={defaultColors} />
            <div className="aside-brand-text">
              <h1>SpinHigh</h1>
              <button
                className="aside-pack-trigger"
                onClick={() => setPacksOpen(true)}
                title="切换主题包与插件"
              >
                <span>{activePack.name}</span>
                <ChevronRight size={13} strokeWidth={1.7} />
              </button>
            </div>
          </div>

          <div className="aside-section">
            <div className="aside-icon-bar" role="toolbar" aria-label="快捷操作">
              {!pipeRunning ? (
                <button
                  className="aside-ig-btn is-accent"
                  onClick={() => startAutoAndCloseOverlays(true)}
                  title="自动连抽流水线"
                  aria-label="自动连抽"
                >
                  <FastForward size={16} strokeWidth={1.8} />
                </button>
              ) : (
                <button
                  className="aside-ig-btn is-accent"
                  onClick={() => ctrl.stopPipeline(false)}
                  title="停止自动流水线"
                  aria-label="停止"
                >
                  <Square size={14} fill="currentColor" />
                </button>
              )}
              <button
                className="aside-ig-btn"
                onClick={ctrl.handleInstantGenerateAll}
                title={`一键瞬抽完整${activePack.entityLabel}`}
                aria-label="一键瞬抽"
              >
                <Zap size={16} strokeWidth={1.75} />
              </button>
              <button
                className="aside-ig-btn"
                onClick={() => setPacksOpen(true)}
                title="主题包与插件"
                aria-label="主题包"
              >
                <Layers size={16} strokeWidth={1.75} />
              </button>
              <button
                className="aside-ig-btn"
                onClick={() => updateSettings({ pureRecordMode: true })}
                title="录屏纯净模式"
                aria-label="纯净模式"
              >
                <Video size={16} strokeWidth={1.75} />
              </button>
              <button
                className="aside-ig-btn"
                onClick={() => ctrl.handleNewSession(false)}
                title="新建档案"
                aria-label="新建档案"
              >
                <UserPlus size={16} strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {recentRecords.length > 0 && (
            <div className="aside-section">
              <div className="aside-section-head">
                <span className="aside-archetype-title">{currentArchetype.title}</span>
                <button
                  className="ig-btn is-xs"
                  onClick={() => setActiveTab('profile')}
                  title="查看完整档案"
                  aria-label="查看完整档案"
                >
                  <ArrowUpRight size={14} strokeWidth={1.75} />
                </button>
              </div>
              <div className="aside-recent-list">
                {recentRecords.map((r) => (
                  <div key={r.wheelId} className="aside-recent-row">
                    <span>{r.wheelTitle.replace(/\([^)]*\)|（[^）]*）/g, '').trim()}</span>
                    <strong title={r.results.join('、')}>{r.results.join(' / ')}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
