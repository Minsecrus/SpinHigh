import { useRef } from 'react';
import {
  Download,
  FileText,
  FileUp,
  Gamepad2,
  Layers,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  SoundPackPlugin,
  WeightPresetPlugin,
  WheelDefinition,
  WheelPackPlugin,
} from '../core/types';
import { computeSectorArcs, formatPercent } from '../core/weights';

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
}: QuickWeightSheetProps) {
  if (!open) return null;
  const arcs = computeSectorArcs(wheel.options);
  const maxW = Math.max(30, ...wheel.options.map((o) => o.weight || 1));
  const sliderMax = Math.ceil(maxW * 1.45);

  const setWeight = (optId: string, w: number) => {
    onUpdateWheel({
      ...wheel,
      options: wheel.options.map((o) =>
        o.id === optId ? { ...o, weight: Math.max(0.5, Math.round(w * 2) / 2) } : o
      ),
    });
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div>
            <h3>快捷微调权重</h3>
            <p className="sheet-sub">{wheel.title} · 拖动即实时改变上方转盘角度</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={19} />
          </button>
        </div>

        <div className="quick-preset-strip">
          {weightPresets.slice(0, 5).map((p) => (
            <button
              key={p.id}
              className="cat-chip"
              onClick={() => onUpdateWheel({ ...wheel, options: p.apply(wheel.options) })}
            >
              {p.label}
            </button>
          ))}
          {isPreset && onRestorePreset && (
            <button className="cat-chip is-sort" onClick={() => onRestorePreset(wheel.id)}>
              <RotateCcw size={11} /> 恢复原版
            </button>
          )}
        </div>

        <label className="sheet-inline-toggle">
          <span>在转盘扇区上显示百分比</span>
          <input
            type="checkbox"
            className="ios-switch is-sm"
            checked={showWeightHints}
            onChange={(e) => onToggleHints(e.target.checked)}
          />
        </label>

        <div className="quick-weight-list">
          {wheel.options.map((opt, idx) => {
            const pct = arcs[idx]?.percent ?? 0;
            return (
              <div key={opt.id} className="qw-row">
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
                  style={{ accentColor: opt.color }}
                  onChange={(e) => setWeight(opt.id, parseFloat(e.target.value))}
                />
                <input
                  type="number"
                  className="weight-num-input is-sm"
                  min={0.1}
                  max={9999}
                  step={1}
                  value={opt.weight}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 0.1) setWeight(opt.id, v);
                  }}
                />
                <span className="qw-pct">{formatPercent(pct)}</span>
              </div>
            );
          })}
        </div>

        <div className="sheet-footer">
          <button
            className="primary-soft-btn"
            onClick={() => {
              onClose();
              onOpenFullEditor();
            }}
          >
            <SlidersHorizontal size={14} /> 打开完整选项编辑器（增删改/配色/批量导入）
          </button>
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
          <h3>转盘设置</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={19} />
          </button>
        </div>

        <div className="settings-scroll">
          <div className="settings-group">
            <h4>
              <Video size={14} /> 显示与录屏
            </h4>
            <label className="setting-row">
              <div>
                <strong>录屏纯净模式（1:1 复刻原视频）</strong>
                <small>隐藏多余角标，底部切回经典三栏（转盘/发现/数字）</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.pureRecordMode}
                onChange={(e) => onUpdate({ pureRecordMode: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <div>
                <strong>停止时淡出非中奖扇区</strong>
                <small>中奖扇区保持鲜艳，其余变为柔和浅色</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.dimNonWinners}
                onChange={(e) => onUpdate({ dimNonWinners: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <div>
                <strong>扇区显示权重百分比</strong>
                <small>在较宽的扇区文字下方显示概率</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.showWeightHints}
                onChange={(e) => onUpdate({ showWeightHints: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <div>
                <strong>稀有命中微彩带</strong>
                <small>抽中概率 ≤ 6.5% 的稀有选项时触发庆祝动效</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.confettiOnRare}
                onChange={(e) => onUpdate({ confettiOnRare: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <div>
                <strong>桌面端竖屏手机画框</strong>
                <small>宽屏浏览器中居中展示竖屏卡片框架</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.desktopPhoneFrame}
                onChange={(e) => onUpdate({ desktopPhoneFrame: e.target.checked })}
              />
            </label>
          </div>

          <div className="settings-group">
            <h4>
              <Volume2 size={14} /> 音效插件与语音播报
            </h4>
            <div className="setting-block">
              <div className="setting-block-head">
                <strong>拨片音效包</strong>
              </div>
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
              <div>
                <strong>停止提示音（叮）</strong>
                <small>转盘停稳时播放清脆铃声</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.winChime}
                onChange={(e) => onUpdate({ winChime: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <div>
                <strong>中文语音播报中奖结果</strong>
                <small>调用已挂载 TTS 插件朗读抽中的选项</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.ttsEnabled}
                onChange={(e) => onUpdate({ ttsEnabled: e.target.checked })}
              />
            </label>
            {settings.ttsEnabled && (
              <div className="setting-slider-row">
                <span>播报语速</span>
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
            <h4>
              <Sparkles size={14} /> 旋转与记录
            </h4>
            <div className="setting-slider-row">
              <span>手动旋转时长</span>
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
              <div>
                <strong>手动旋转自动记入{entityLabel}档案</strong>
                <small>关闭后仅作为自由小决定转盘使用</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
                checked={settings.autoRecordManualSpin}
                onChange={(e) => onUpdate({ autoRecordManualSpin: e.target.checked })}
              />
            </label>
            <label className="setting-row">
              <div>
                <strong>同转盘临时不重复抽取</strong>
                <small>连续手转同一转盘时自动排除已抽过的结果</small>
              </div>
              <input
                type="checkbox"
                className="ios-switch"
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
          <h3>更多操作</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={19} />
          </button>
        </div>

        <div className="more-action-list">
          <button
            className="more-action-item"
            onClick={() => {
              onClose();
              onOpenPacks();
            }}
          >
            <Layers size={18} />
            <div>
              <strong>切换主题包 / 插件中心（{packCount}）</strong>
              <small>当前：{pack.name} · 支持热导入自定义 JSON 主题包</small>
            </div>
          </button>
          <button
            className="more-action-item"
            onClick={() => {
              onClose();
              onOpenPipeline();
            }}
          >
            <Play size={18} />
            <div>
              <strong>自动抽取流水线</strong>
              <small>按顺序与条件分支连续转动「{pack.name}」</small>
            </div>
          </button>
          <button
            className="more-action-item"
            onClick={() => {
              onClose();
              onOpenProfile();
            }}
          >
            <FileText size={18} />
            <div>
              <strong>查看{pack.entityLabel}档案卡</strong>
              <small>查看专属图表、称号评价并导出 PNG 长图</small>
            </div>
          </button>
          <button
            className="more-action-item"
            onClick={() => {
              onTogglePureRecord();
              onClose();
            }}
          >
            <Video size={18} />
            <div>
              <strong>{pureRecordMode ? '退出录屏纯净模式' : '进入录屏纯净模式'}</strong>
              <small>1:1 极简白底界面，适合直接手机/电脑录屏</small>
            </div>
          </button>
          <button
            className="more-action-item"
            onClick={() => {
              onNewStudent();
              onClose();
            }}
          >
            <UserPlus size={18} />
            <div>
              <strong>开启新{pack.entityLabel}档案</strong>
              <small>保存当前已抽记录到历史存档，重新开始</small>
            </div>
          </button>
          <button
            className="more-action-item"
            onClick={() => {
              onExportPack();
              onClose();
            }}
          >
            <Download size={18} />
            <div>
              <strong>导出当前主题包（.pack.json）</strong>
              <small>备份或分享你微调后的完整题库与权重</small>
            </div>
          </button>
          <button className="more-action-item" onClick={() => fileRef.current?.click()}>
            <FileUp size={18} />
            <div>
              <strong>热导入外部主题包（JSON）</strong>
              <small>独立注册为新主题包，不影响现有题库与档案</small>
            </div>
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
          <button
            className="more-action-item is-danger"
            onClick={() => {
              if (
                window.confirm(
                  `确定恢复「${pack.name}」所有预设转盘的默认选项与权重吗？自定义转盘会保留。`
                )
              ) {
                onResetAllDefaults();
                onClose();
              }
            }}
          >
            <RotateCcw size={18} />
            <div>
              <strong>恢复当前包默认题库与权重</strong>
              <small>仅重置「{pack.name}」预设项，不影响其他主题包</small>
            </div>
          </button>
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
