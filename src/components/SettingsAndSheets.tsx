import { useRef } from 'react';
import {
  Download,
  FileText,
  FileUp,
  Gamepad2,
  Layers,
  PenSquare,
  Percent,
  Play,
  RotateCcw,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  SoundPackPlugin,
  WeightPresetPlugin,
  WheelDefinition,
  WheelOption,
  WheelPackPlugin,
} from '../core/types';
import { computeSectorArcs, formatPercent } from '../core/weights';
import { WeightNumberInput } from './WeightNumberInput';

interface QuickWeightSheetProps {
  open: boolean;
  wheel: WheelDefinition;
  weightPresets: WeightPresetPlugin[];
  showWeightHints: boolean;
  onToggleHints: (v: boolean) => void;
  onClose: () => void;
  onUpdateWheel: (updated: WheelDefinition) => void;
  onOpenFullEditor: () => void;
  onRestorePreset?: (wheelId: string) => void;
  isPreset: boolean;
  effectiveOptions?: WheelOption[];
  linkageReason?: string;
}

export function QuickWeightSheet({
  open,
  wheel,
  weightPresets,
  showWeightHints,
  onToggleHints,
  onClose,
  onUpdateWheel,
  onOpenFullEditor,
  onRestorePreset,
  isPreset,
  effectiveOptions,
  linkageReason,
}: QuickWeightSheetProps) {
  if (!open) return null;
  const displayOpts =
    effectiveOptions && effectiveOptions.length > 0 ? effectiveOptions : wheel.options;
  const arcPctById = new Map<string, number>();
  for (const a of computeSectorArcs(displayOpts)) {
    arcPctById.set(a.option.id, a.percent);
  }
  const hasEffectiveSubset = Boolean(
    effectiveOptions && effectiveOptions.length > 0 && effectiveOptions.length < wheel.options.length
  );
  const maxW = Math.max(30, ...wheel.options.map((o) => o.weight || 1));
  const sliderMax = Math.ceil(maxW * 1.45);

  const setWeight = (optId: string, w: number) => {
    onUpdateWheel({
      ...wheel,
      options: wheel.options.map((o) =>
        o.id === optId ? { ...o, weight: Math.max(0.1, Math.round(w * 10) / 10) } : o
      ),
    });
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h3 className="sheet-title-trim">{wheel.title}</h3>
          <div className="icon-group">
            <button
              className={`icon-btn ${showWeightHints ? 'is-active' : ''}`}
              onClick={() => onToggleHints(!showWeightHints)}
              title={showWeightHints ? '隐藏扇区百分比' : '显示扇区百分比'}
              aria-label="切换扇区百分比"
            >
              <Percent size={16} strokeWidth={1.8} />
            </button>
            {isPreset && onRestorePreset && (
              <button
                className="icon-btn"
                onClick={() => onRestorePreset(wheel.id)}
                title="还原默认权重"
                aria-label="还原默认权重"
              >
                <RotateCcw size={16} strokeWidth={1.8} />
              </button>
            )}
            <button
              className="icon-btn"
              onClick={() => {
                onClose();
                onOpenFullEditor();
              }}
              title="完整编辑"
              aria-label="完整编辑"
            >
              <PenSquare size={16} strokeWidth={1.8} />
            </button>
            <button className="icon-btn" onClick={onClose} aria-label="关闭">
              <X size={18} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        {linkageReason && (
          <p className="qw-linkage-note">{linkageReason} · 数值为基础权重，百分比为当前联动概率</p>
        )}

        <div className="quick-preset-strip">
          {weightPresets.slice(0, 5).map((p) => (
            <button
              key={p.id}
              className="cat-tab"
              onClick={() => onUpdateWheel({ ...wheel, options: p.apply(wheel.options) })}
            >
              {p.label.replace(/分布|均匀|阶梯|偏态/g, '')}
            </button>
          ))}
        </div>

        <div className="quick-weight-list">
          {wheel.options.map((opt) => {
            const excluded = hasEffectiveSubset && !arcPctById.has(opt.id);
            const pct = arcPctById.get(opt.id) ?? 0;
            return (
              <div
                key={opt.id}
                className="qw-row"
                style={excluded ? { opacity: 0.42 } : undefined}
                title={excluded ? '当前前置条件下已自动排除' : undefined}
              >
                <i className="qw-dot" style={{ background: opt.color }} />
                <span className="qw-label" title={opt.label}>
                  {opt.label}
                </span>
                <input
                  type="range"
                  className="weight-slider"
                  min={0.5}
                  max={sliderMax}
                  step={0.5}
                  value={Math.min(sliderMax, opt.weight)}
                  style={{ '--slider-color': opt.color } as React.CSSProperties}
                  onChange={(e) => setWeight(opt.id, parseFloat(e.target.value))}
                />
                <WeightNumberInput
                  className="weight-num-input is-sm"
                  value={opt.weight}
                  onChange={(w) => setWeight(opt.id, w)}
                  ariaLabel={`${opt.label} 权重`}
                />
                <span className="qw-pct">{formatPercent(pct)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  soundPacks: SoundPackPlugin[];
  entityLabel: string;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  settings,
  soundPacks,
  entityLabel,
  onUpdate,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet is-tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h3>设置</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={19} />
          </button>
        </div>

        <div className="settings-scroll">
          <div className="settings-group">
            <h4>显示</h4>
            <label className="setting-row">
              <strong>录屏纯净模式</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.pureRecordMode}
                onChange={(e) => onUpdate({ pureRecordMode: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <strong>淡出非中奖扇区</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.dimNonWinners}
                onChange={(e) => onUpdate({ dimNonWinners: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <strong>扇区显示概率</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.showWeightHints}
                onChange={(e) => onUpdate({ showWeightHints: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <strong>稀有命中彩带</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.confettiOnRare}
                onChange={(e) => onUpdate({ confettiOnRare: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <strong>桌面竖屏画框</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.desktopPhoneFrame}
                onChange={(e) => onUpdate({ desktopPhoneFrame: e.target.checked })}
              />
            </label>
          </div>

          <div className="settings-group">
            <h4>声音</h4>
            <div className="setting-block">
              <div
                className="seg-pills"
                style={{ gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, soundPacks.length))}, 1fr)` }}
              >
                {soundPacks.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`seg-btn ${settings.soundPackId === s.id ? 'is-on' : ''}`}
                    onClick={() => onUpdate({ soundPackId: s.id })}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="setting-row">
              <strong>停止提示音</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.winChime}
                onChange={(e) => onUpdate({ winChime: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <strong>语音播报</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.ttsEnabled}
                onChange={(e) => onUpdate({ ttsEnabled: e.target.checked })}
              />
            </label>
            {settings.ttsEnabled && (
              <div className="setting-slider-row">
                <span>语速</span>
                <input
                  type="range"
                  min={0.75}
                  max={1.55}
                  step={0.05}
                  value={settings.ttsRate}
                  onChange={(e) => onUpdate({ ttsRate: parseFloat(e.target.value) })}
                />
                <strong>{settings.ttsRate.toFixed(2)}x</strong>
              </div>
            )}
          </div>

          <div className="settings-group">
            <h4>旋转</h4>
            <div className="setting-slider-row">
              <span>时长</span>
              <input
                type="range"
                min={1200}
                max={7000}
                step={200}
                value={settings.spinDurationMs}
                onChange={(e) =>
                  onUpdate({ spinDurationMs: parseInt(e.target.value, 10) })
                }
              />
              <strong>{(settings.spinDurationMs / 1000).toFixed(1)}s</strong>
            </div>
            <label className="setting-row">
              <strong>手转计入{entityLabel}档案</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.autoRecordManualSpin}
                onChange={(e) => onUpdate({ autoRecordManualSpin: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <strong>动态权重联动</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.dynamicWeightLinkage}
                onChange={(e) => onUpdate({ dynamicWeightLinkage: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <strong>同转盘不重复</strong>
              <input
                type="checkbox"
                className="ios-switch is-sm"
                checked={settings.noRepeatSession}
                onChange={(e) => onUpdate({ noRepeatSession: e.target.checked })}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

interface MoreMenuSheetProps {
  open: boolean;
  pack: WheelPackPlugin;
  packCount: number;
  pureRecordMode: boolean;
  onClose: () => void;
  onOpenPacks: () => void;
  onExportPack: () => void;
  onImportPack: (file: File) => void;
  onResetAllDefaults: () => void;
  onNewStudent: () => void;
  onTogglePureRecord: () => void;
  onOpenPipeline: () => void;
  onOpenProfile: () => void;
}

export function MoreMenuSheet({
  open,
  pack,
  packCount,
  pureRecordMode,
  onClose,
  onOpenPacks,
  onExportPack,
  onImportPack,
  onResetAllDefaults,
  onNewStudent,
  onTogglePureRecord,
  onOpenPipeline,
  onOpenProfile,
}: MoreMenuSheetProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  if (!open) return null;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h3>更多</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={19} />
          </button>
        </div>

        <div className="more-icon-grid">
          <button
            className="more-grid-item"
            onClick={() => {
              onClose();
              onOpenPacks();
            }}
            title={`${pack.name}（${packCount} 个主题包）`}
          >
            <span className="more-grid-ic">
              <Layers size={19} strokeWidth={1.7} />
            </span>
            <span>主题包</span>
          </button>
          <button
            className="more-grid-item"
            onClick={() => {
              onClose();
              onOpenPipeline();
            }}
          >
            <span className="more-grid-ic">
              <Play size={18} strokeWidth={1.7} />
            </span>
            <span>流水线</span>
          </button>
          <button
            className="more-grid-item"
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
          >
            <span className="more-grid-ic">
              <FileText size={19} strokeWidth={1.7} />
            </span>
            <span>档案</span>
          </button>
          <button
            className={`more-grid-item ${pureRecordMode ? 'is-active' : ''}`}
            onClick={() => {
              onTogglePureRecord();
              onClose();
            }}
          >
            <span className="more-grid-ic">
              <Video size={19} strokeWidth={1.7} />
            </span>
            <span>{pureRecordMode ? '退出纯净' : '纯净模式'}</span>
          </button>
          <button
            className="more-grid-item"
            onClick={() => {
              onNewStudent();
              onClose();
            }}
          >
            <span className="more-grid-ic">
              <UserPlus size={19} strokeWidth={1.7} />
            </span>
            <span>新建</span>
          </button>
          <button
            className="more-grid-item"
            onClick={() => {
              onExportPack();
              onClose();
            }}
          >
            <span className="more-grid-ic">
              <Download size={19} strokeWidth={1.7} />
            </span>
            <span>导出</span>
          </button>
          <button
            className="more-grid-item"
            onClick={() => fileRef.current?.click()}
          >
            <span className="more-grid-ic">
              <FileUp size={19} strokeWidth={1.7} />
            </span>
            <span>导入</span>
          </button>
          <button
            className="more-grid-item is-danger"
            onClick={() => {
              if (window.confirm(`恢复「${pack.name}」默认选项与权重？自定义转盘会保留。`)) {
                onResetAllDefaults();
                onClose();
              }
            }}
          >
            <span className="more-grid-ic">
              <RotateCcw size={18} strokeWidth={1.7} />
            </span>
            <span>还原</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                onImportPack(f);
                onClose();
              }
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );
}

interface DiscoverTabProps {
  pack: WheelPackPlugin;
  packs: WheelPackPlugin[];
  wheelCount: number;
  doneCount: number;
  onSwitchPack: (packId: string) => void;
  onOpenPacks: () => void;
  onStartPipeline: () => void;
  onOpenPipeline: () => void;
  onOpenProfile: () => void;
  onAppendWheel: (wheel: WheelDefinition) => void;
  onTogglePureRecord: () => void;
}

export function DiscoverTab({
  pack,
  packs,
  wheelCount,
  doneCount,
  onSwitchPack,
  onOpenPacks,
  onStartPipeline,
  onOpenPipeline,
  onOpenProfile,
  onAppendWheel,
  onTogglePureRecord,
}: DiscoverTabProps) {
  return (
    <div className="subpage-container">
      <header className="subpage-header">
        <h1>发现</h1>
        <button className="text-ghost-btn" onClick={onTogglePureRecord}>
          退出纯净模式
        </button>
      </header>

      <div className="discover-hero">
        <div className="discover-badge">
          <Gamepad2 size={14} /> 当前主题包
        </div>
        <h2>{pack.name}</h2>
        <p>
          共 {wheelCount} 个转盘 · {pack.description}
        </p>
        <div className="discover-btns">
          <button className="pipe-primary-btn" onClick={onStartPipeline}>
            <Play size={15} fill="currentColor" /> 自动连抽
          </button>
          <button className="pipe-secondary-btn" onClick={onOpenPipeline}>
            流水线管理
          </button>
          <button className="pipe-secondary-btn" onClick={onOpenProfile}>
            档案 ({doneCount})
          </button>
        </div>
      </div>

      <div className="section-row-head" style={{ marginTop: 4, marginBottom: 0 }}>
        <span className="discover-section-title" style={{ margin: 0 }}>
          已安装主题包（{packs.length}）
        </span>
        <button
          style={{ color: 'var(--accent)', fontSize: 12, fontWeight: 600 }}
          onClick={onOpenPacks}
        >
          管理 / 导入 →
        </button>
      </div>
      <div className="discover-grid">
        {packs.map((p) => (
          <button
            key={p.id}
            className={`discover-pack ${p.id === pack.id ? 'is-active' : ''}`}
            onClick={() => onSwitchPack(p.id)}
          >
            <strong>{p.name}</strong>
            <span>{p.subtitle}</span>
          </button>
        ))}
      </div>

      {pack.quickTemplates && pack.quickTemplates.length > 0 && (
        <>
          <div className="discover-section-title">快捷追加转盘</div>
          <div className="discover-grid">
            {pack.quickTemplates.map((tpl) => (
              <button
                key={tpl.id}
                className="discover-pack"
                onClick={() => onAppendWheel(tpl.create())}
              >
                <strong>{tpl.title}</strong>
                <span>{tpl.subtitle}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
