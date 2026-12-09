import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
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
  SlidersHorizontal,
  Square,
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
        ctrl.handleNextWheel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, editorTarget, packsOpen, quickWeightOpen, settingsOpen, moreOpen, listOpen, pipeRunning, ctrl]);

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

  const activeWheelRec = activeWheel ? session.records[activeWheel.id] : undefined;
  const activeReqDraws = activeWheel ? resolveDrawCount(activeWheel, session.records) : 1;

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
                  <Settings size={21} strokeWidth={1.75} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setMoreOpen(true)}
                  aria-label="更多"
                  title="更多操作 / 主题包"
                >
                  <MoreHorizontal size={22} strokeWidth={1.9} />
                </button>
              </header>

              <div className="wheel-selector-wrap">
                <button
                  className="wheel-selector-pill"
                  onClick={() => setListOpen(true)}
                  title="打开转盘列表"
                >
                  <List size={17} strokeWidth={2} />
                  <span>{activeWheel.title}</span>
                </button>
              </div>

              <div className="live-result-wrap">
                <div
                  className={`live-result-text ${liveLabel.length > 9 ? 'is-compact' : ''} ${
                    isWinnerShown ? 'is-winner' : ''
                  }`}
                >
                  {liveLabel}
                </div>

                {rerollNotice && (
                  <div className="reroll-inline-banner">
                    <RefreshCw size={11} />
                    <span>{rerollNotice}</span>
                  </div>
                )}

                {!settings.pureRecordMode &&
                  !rerollNotice &&
                  activeReqDraws > 1 &&
                  activeWheelRec &&
                  !activeWheelRec.skipped &&
                  activeWheelRec.results.length > 0 && (
                    <div className="multi-draw-pills">
                      <span className="multi-pill is-count">
                        {Math.min(activeWheelRec.results.length, activeReqDraws)}/{activeReqDraws}
                      </span>
                      {activeWheelRec.results.map((r, i) => (
                        <span key={i} className="multi-pill">
                          <i style={{ background: activeWheelRec.colors[i] || '#E53F52' }} />
                          {r}
                        </span>
                      ))}
                    </div>
                  )}
              </div>

              <div className="wheel-center-flex" ref={stageWrapRef}>
                <SpinWheelCanvas
                  ref={wheelRef}
                  wheelKey={`${activePack.id}::${activeWheel.id}`}
                  options={activeWheel.options}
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

              <div className="wheel-controls-row">
                <button
                  className="icon-btn is-muted"
                  onClick={() => setQuickWeightOpen(true)}
                  disabled={pipeRunning}
                  aria-label="快捷微调权重"
                  title="快捷微调权重"
                >
                  <SlidersHorizontal size={21} strokeWidth={1.75} />
                </button>

                <button
                  className={`spin-pill-btn ${isSpinning || pipeRunning ? 'is-spinning' : ''}`}
                  onClick={ctrl.handleManualSpin}
                  disabled={isSpinning || pipeRunning}
                >
                  {pipeRunning ? (pipePaused ? '已暂停' : '自动旋转中') : '点击旋转'}
                </button>

                <button
                  className="icon-btn is-muted"
                  onClick={() => setEditorTarget({ wheel: activeWheel, isNew: false })}
                  disabled={pipeRunning}
                  aria-label="编辑当前转盘"
                  title="编辑当前转盘"
                >
                  <PenSquare size={21} strokeWidth={1.75} />
                </button>
              </div>

              {(!settings.pureRecordMode || pipeRunning) && (
                <div className={`wheel-pipe-strip ${pipeRunning ? 'is-running' : ''}`}>
                  <div className="pipe-strip-info">
                    <span
                      className={`pipe-strip-dot ${pipeRunning && !pipePaused ? 'is-live' : ''}`}
                    />
                    {pipeRunning ? (
                      <span>
                        {pipePaused ? '流水线已暂停' : '自动连抽中'} ·{' '}
                        <strong>
                          {doneCount}/{eligibleCount}
                        </strong>
                      </span>
                    ) : (
                      <span>
                        {activePack.entityLabel}进度{' '}
                        <strong>
                          {doneCount}/{eligibleCount}
                        </strong>
                      </span>
                    )}
                  </div>

                  <div className="pipe-strip-btns">
                    {pipeRunning ? (
                      <>
                        <button className="strip-btn" onClick={ctrl.togglePausePipeline}>
                          {pipePaused ? <Play size={11} fill="currentColor" /> : <Pause size={11} />}
                          {pipePaused ? '继续' : '暂停'}
                        </button>
                        <button
                          className="strip-btn is-accent"
                          onClick={() => ctrl.stopPipeline(false)}
                        >
                          <Square size={10} fill="currentColor" /> 停止
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="strip-btn is-accent"
                          onClick={() => startAutoAndCloseOverlays(true)}
                          title="按顺序和条件分支自动连续旋转"
                        >
                          <Play size={10} fill="currentColor" /> 自动连抽
                        </button>
                        <button
                          className="strip-btn"
                          onClick={ctrl.handleNextWheel}
                          disabled={isSpinning}
                          title="切换到下一个待抽转盘 (快捷键 N)"
                        >
                          下一个 <ChevronRight size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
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
                {pipeRunning && <span className="tab-badge">●</span>}
              </button>

              <button
                className={`tab-item ${effectiveTab === 'profile' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('profile')}
              >
                <UserRound size={20} strokeWidth={1.85} />
                <span>档案</span>
                {doneCount > 0 && <span className="tab-badge">{doneCount}</span>}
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
          onMoveWheel={ctrl.moveWheel}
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
            <div>
              <h1>青春转盘 SpinHigh</h1>
              <p>{activePack.name}</p>
            </div>
          </div>

          <button
            className="aside-pack-pill"
            onClick={() => setPacksOpen(true)}
            title="切换主题包、导入 JSON 包或查看已挂载插件"
          >
            <Layers size={14} />
            <span className="aside-pack-name">{activePack.name}</span>
            <span className="aside-pack-badge">{packs.length} 包 · 切换</span>
          </button>

          <div className="aside-card">
            <div className="aside-card-title">
              <span>当前{activePack.entityLabel}</span>
              <span style={{ color: currentArchetype.accentColor }}>
                「{currentArchetype.title}」
              </span>
            </div>
            <div className="aside-stat-row">
              <div className="aside-stat">
                <strong>{wheels.length}</strong>
                <span>总转盘数</span>
              </div>
              <div className="aside-stat">
                <strong>
                  {doneCount}/{eligibleCount}
                </strong>
                <span>已抽进度</span>
              </div>
            </div>
            <div className="aside-quick-btns">
              {!pipeRunning ? (
                <button
                  className="aside-btn is-accent"
                  onClick={() => startAutoAndCloseOverlays(true)}
                >
                  <Play size={14} fill="currentColor" /> 启动自动连抽流水线
                </button>
              ) : (
                <button
                  className="aside-btn is-accent"
                  onClick={() => ctrl.stopPipeline(false)}
                >
                  <Square size={12} fill="currentColor" /> 停止自动流水线
                </button>
              )}
              <button className="aside-btn" onClick={ctrl.handleInstantGenerateAll}>
                <Zap size={14} /> 一键瞬抽完整{activePack.entityLabel}
              </button>
              <button
                className="aside-btn"
                onClick={() => updateSettings({ pureRecordMode: true })}
              >
                <Video size={14} /> 切换 1:1 录屏纯净模式
              </button>
            </div>
          </div>

          {recentRecords.length > 0 && (
            <div className="aside-card">
              <div className="aside-card-title">
                <span>最近抽取</span>
                <button
                  style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 600 }}
                  onClick={() => setActiveTab('profile')}
                >
                  完整档案 →
                </button>
              </div>
              <div className="aside-recent-list">
                {recentRecords.map((r) => (
                  <div key={r.wheelId} className="aside-recent-row">
                    <span>{r.wheelTitle.replace(/\([^)]*\)|（[^）]*）/g, '')}</span>
                    <strong title={r.results.join('、')}>{r.results.join(' / ')}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="aside-card">
            <p className="aside-kbd-hint">
              <span className="aside-kbd-item">
                <kbd>Space</kbd> 旋转/暂停
              </span>
              <span className="aside-kbd-item">
                <kbd>N</kbd> 下一个转盘
              </span>
              <span className="aside-kbd-item">
                <kbd>L</kbd> 转盘列表
              </span>
              <span className="aside-kbd-item">
                <kbd>Esc</kbd> 关闭弹窗
              </span>
            </p>
          </div>
        </aside>
      )}
    </div>
  );
}
