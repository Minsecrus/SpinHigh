import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  GitBranch,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  PalettePlugin,
  SpinWheelHandle,
  WeightPresetPlugin,
  WheelCategoryDef,
  WheelCategoryId,
  WheelDefinition,
  WheelOption,
} from '../core/types';
import {
  computeSectorArcs,
  formatPercent,
  parseBulkOptions,
  pickWheelColor,
} from '../core/weights';
import { SpinWheelCanvas } from './SpinWheelCanvas';

interface WheelEditorModalProps {
  open: boolean;
  wheel: WheelDefinition | null;
  categories: WheelCategoryDef[];
  palettes: PalettePlugin[];
  weightPresets: WeightPresetPlugin[];
  isNew?: boolean;
  canRestorePreset?: boolean;
  onClose: () => void;
  onSave: (updated: WheelDefinition) => void;
  onRestorePreset?: (wheelId: string) => WheelDefinition | null;
}

export function WheelEditorModal({
  open,
  wheel,
  categories,
  palettes,
  weightPresets,
  isNew = false,
  canRestorePreset = false,
  onClose,
  onSave,
  onRestorePreset,
}: WheelEditorModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WheelCategoryId>('custom');
  const [options, setOptions] = useState<WheelOption[]>([]);
  const [inPipeline, setInPipeline] = useState(true);
  const [fixedDrawCount, setFixedDrawCount] = useState<number>(1);
  const [isDynamicCount, setIsDynamicCount] = useState(false);
  const [uniqueDraws, setUniqueDraws] = useState(false);

  const [tab, setTab] = useState<'list' | 'bulk'>('list');
  const [bulkText, setBulkText] = useState('');
  const [paletteId, setPaletteId] = useState(() => palettes[0]?.id ?? 'video');
  const [showPresets, setShowPresets] = useState(false);
  const [showPalettes, setShowPalettes] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const previewWheelRef = useRef<SpinWheelHandle | null>(null);
  const catMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!catMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (catMenuRef.current && !catMenuRef.current.contains(e.target as Node)) {
        setCatMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [catMenuOpen]);

  useEffect(() => {
    if (!open || !wheel) return;
    setTitle(wheel.title);
    setCategory(wheel.category);
    setOptions(wheel.options.map((o) => ({ ...o })));
    setInPipeline(wheel.rule?.inPipeline !== false);
    const dc = wheel.rule?.drawCount;
    if (typeof dc === 'object' && dc !== null) {
      setIsDynamicCount(true);
      setFixedDrawCount(dc.defaultCount);
    } else {
      setIsDynamicCount(false);
      setFixedDrawCount(typeof dc === 'number' ? dc : 1);
    }
    setUniqueDraws(Boolean(wheel.rule?.uniqueDraws));
    setTab('list');
    setShowPresets(false);
    setShowPalettes(false);
    setCatMenuOpen(false);
  }, [open, wheel]);

  const arcs = useMemo(() => computeSectorArcs(options), [options]);
  const totalWeight = useMemo(
    () => options.reduce((s, o) => s + (o.weight > 0 ? o.weight : 0), 0),
    [options]
  );
  const maxWeight = useMemo(
    () => Math.max(20, ...options.map((o) => o.weight || 1)),
    [options]
  );

  if (!open || !wheel) return null;

  const fallbackColors = palettes[0]?.colors ?? ['#E53F45', '#F5AE09', '#8FD94A', '#22D488', '#19CED8', '#4F83E8', '#9B4AEE', '#E146B0'];
  const activePalette =
    palettes.find((p) => p.id === paletteId)?.colors ?? fallbackColors;

  const updateOpt = (id: string, patch: Partial<WheelOption>) => {
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const addOption = () => {
    setOptions((prev) => {
      const next = [
        ...prev,
        {
          id: `opt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          label: `选项 ${prev.length + 1}`,
          weight: 10,
          color: pickWheelColor(prev.length, prev.length + 1, activePalette),
        },
      ];
      return next;
    });
  };

  const removeOption = (id: string) => {
    if (options.length <= 1) return;
    setOptions((prev) => prev.filter((o) => o.id !== id));
  };

  const moveOption = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= options.length) return;
    setOptions((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleApplyPalette = (pid: string) => {
    setPaletteId(pid);
    const cols = palettes.find((p) => p.id === pid)?.colors ?? fallbackColors;
    setOptions((prev) =>
      prev.map((o, i) => ({ ...o, color: pickWheelColor(i, prev.length, cols) }))
    );
  };

  const handleApplyWeightPreset = (preset: WeightPresetPlugin) => {
    setOptions((prev) => preset.apply(prev));
  };

  const switchToBulk = () => {
    const text = options
      .map((o) => (o.weight === 10 ? o.label : `${o.label}:${o.weight}`))
      .join('\n');
    setBulkText(text);
    setTab('bulk');
  };

  const applyBulkAndReturn = () => {
    const parsed = parseBulkOptions(bulkText, (i, total) =>
      pickWheelColor(i, total, activePalette)
    );
    if (parsed.length > 0) {
      setOptions(parsed);
    }
    setTab('list');
  };

  const handleRestore = () => {
    if (!onRestorePreset) return;
    const orig = onRestorePreset(wheel.id);
    if (orig) {
      setTitle(orig.title);
      setCategory(orig.category);
      setOptions(orig.options.map((o) => ({ ...o })));
    }
  };

  const handleSave = () => {
    let finalOpts = options;
    if (tab === 'bulk') {
      const parsed = parseBulkOptions(bulkText, (i, total) =>
        pickWheelColor(i, total, activePalette)
      );
      if (parsed.length > 0) finalOpts = parsed;
    }
    const cleanOpts = finalOpts
      .map((o, i) => ({
        ...o,
        label: o.label.trim() || `选项 ${i + 1}`,
        weight: Math.max(0.1, Number.isFinite(o.weight) ? Math.round(o.weight * 10) / 10 : 1),
      }));
    if (cleanOpts.length === 0) return;

    const nextRule = {
      ...(wheel.rule || {}),
      inPipeline,
      uniqueDraws,
      drawCount: isDynamicCount ? wheel.rule?.drawCount : fixedDrawCount,
    };

    onSave({
      ...wheel,
      title: title.trim() || '未命名转盘',
      category,
      options: cleanOpts,
      rule: nextRule,
    });
    onClose();
  };

  const sliderMax = Math.max(40, Math.ceil(maxWeight * 1.4));
  const categoryOptions = categories.some((c) => c.id === 'custom')
    ? categories
    : [
        ...categories,
        { id: 'custom', label: '自定义', color: '#64748B', bg: '#F1F5F9', order: 999 },
      ];
  const activeCatLabel =
    categoryOptions.find((c) => c.id === category)?.label ?? '自定义';

  return (
    <div className="editor-overlay is-open" role="dialog" aria-modal="true" aria-label="编辑转盘">
      <div className="editor-panel">
        <header className="editor-header">
          <button className="icon-btn" onClick={onClose} aria-label="取消">
            <ArrowLeft size={20} strokeWidth={1.75} />
          </button>
          <h2>{isNew ? '新建转盘' : '编辑转盘'}</h2>
          <button
            className="icon-btn is-save-icon"
            onClick={handleSave}
            title="保存"
            aria-label="保存"
          >
            <Check size={20} strokeWidth={1.9} />
          </button>
        </header>

        <div className="editor-scroll">
          {/* Side-by-side hero: larger 152px live wheel on left + compact right column */}
          <div className="editor-hero-card is-split">
            <div className="editor-preview-left" title="点击转盘可试转验证权重">
              <SpinWheelCanvas
                ref={previewWheelRef}
                wheelKey={`preview_${wheel.id}`}
                options={options}
                dimNonWinners={true}
                showWeightHints={false}
                confettiOnRare={false}
                size={152}
                onWheelClick={() =>
                  previewWheelRef.current?.spin({
                    durationMs: 1400,
                    minTurns: 3,
                    maxTurns: 4,
                    silent: true,
                  })
                }
              />
            </div>

            <div className="editor-right-col">
              <input
                className="text-input is-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="转盘标题"
              />

              <div className="editor-right-row">
                <div className="cat-popover-wrap" ref={catMenuRef}>
                  <button
                    type="button"
                    className={`rule-chip ${catMenuOpen ? 'is-open' : ''}`}
                    onClick={() => setCatMenuOpen((v) => !v)}
                    aria-haspopup="listbox"
                    aria-expanded={catMenuOpen}
                    aria-label="选择分类"
                  >
                    <span className="chip-txt">{activeCatLabel}</span>
                    <ChevronDown
                      size={12}
                      strokeWidth={1.8}
                      className={`chip-chev ${catMenuOpen ? 'is-rot' : ''}`}
                    />
                  </button>
                  {catMenuOpen && (
                    <div className="cat-popover-menu" role="listbox">
                      {categoryOptions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          role="option"
                          aria-selected={c.id === category}
                          className={`cat-popover-item ${c.id === category ? 'is-selected' : ''}`}
                          onClick={() => {
                            setCategory(c.id);
                            setCatMenuOpen(false);
                          }}
                        >
                          <span>{c.label}</span>
                          {c.id === category && <Check size={13} strokeWidth={2} />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="editor-rule-toggles">
                <button
                  type="button"
                  className={`rule-chip ${inPipeline ? 'is-on' : ''}`}
                  onClick={() => setInPipeline((v) => !v)}
                  aria-pressed={inPipeline}
                >
                  <GitBranch size={12} strokeWidth={1.75} />
                  <span className="chip-txt">流水线</span>
                </button>
                <button
                  type="button"
                  className={`rule-chip ${uniqueDraws ? 'is-on' : ''}`}
                  onClick={() => setUniqueDraws((v) => !v)}
                  aria-pressed={uniqueDraws}
                >
                  <Shuffle size={12} strokeWidth={1.75} />
                  <span className="chip-txt">不重复</span>
                </button>
              </div>

              <div className="editor-right-row">
                {!isDynamicCount ? (
                  <div className="count-stepper">
                    <button
                      type="button"
                      disabled={fixedDrawCount <= 1}
                      onClick={() => setFixedDrawCount((c) => Math.max(1, c - 1))}
                      aria-label="减少抽取次数"
                    >
                      <Minus size={12} strokeWidth={1.9} />
                    </button>
                    <span className="stepper-val">
                      <em className="stepper-num">{fixedDrawCount}</em>
                      <span className="stepper-unit">次</span>
                    </span>
                    <button
                      type="button"
                      disabled={fixedDrawCount >= 6}
                      onClick={() => setFixedDrawCount((c) => Math.min(6, c + 1))}
                      aria-label="增加抽取次数"
                    >
                      <Plus size={12} strokeWidth={1.9} />
                    </button>
                  </div>
                ) : (
                  <span className="dynamic-rule-plain">动态次数</span>
                )}
              </div>
            </div>
          </div>

          {/* Toolbar row aligned cleanly with option list */}
          <div className="editor-bar-between">
            <div className="icon-group is-soft" role="toolbar" aria-label="编辑工具">
              <button
                type="button"
                className={`ig-soft-btn ${showPresets ? 'is-accent' : ''}`}
                onClick={() => {
                  setShowPresets((s) => !s);
                  setShowPalettes(false);
                }}
                title="权重分布预设"
                aria-label="权重预设"
              >
                <SlidersHorizontal size={15} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={`ig-soft-btn ${showPalettes ? 'is-accent' : ''}`}
                onClick={() => {
                  setShowPalettes((s) => !s);
                  setShowPresets(false);
                }}
                title="切换配色"
                aria-label="配色"
              >
                <Palette size={15} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={`ig-soft-btn ${tab === 'bulk' ? 'is-accent' : ''}`}
                onClick={() => (tab === 'list' ? switchToBulk() : applyBulkAndReturn())}
                title={tab === 'list' ? '批量文本编辑' : '返回逐项编辑'}
                aria-label="批量编辑"
              >
                <FileText size={15} strokeWidth={1.75} />
              </button>
              {canRestorePreset && onRestorePreset && (
                <button
                  type="button"
                  className="ig-soft-btn"
                  onClick={handleRestore}
                  title="还原默认"
                  aria-label="还原"
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                </button>
              )}
            </div>

            <div className="editor-bar-right">
              <span className="editor-count-plain">{options.length} 项</span>
              {tab === 'list' && (
                <button
                  type="button"
                  className="ig-soft-btn"
                  onClick={addOption}
                  title="添加选项"
                  aria-label="添加选项"
                >
                  <Plus size={16} strokeWidth={1.85} />
                </button>
              )}
            </div>
          </div>

          {showPresets && (
            <div className="preset-grid">
              {weightPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="preset-card-btn"
                  onClick={() => handleApplyWeightPreset(p)}
                >
                  <strong>{p.label}</strong>
                  <span>{p.desc}</span>
                </button>
              ))}
            </div>
          )}

          {showPalettes && (
            <div className="palette-grid">
              {palettes.map((pal) => (
                <button
                  key={pal.id}
                  type="button"
                  className={`palette-btn ${paletteId === pal.id ? 'is-on' : ''}`}
                  onClick={() => handleApplyPalette(pal.id)}
                >
                  <div className="palette-swatches">
                    {pal.colors.slice(0, 6).map((c, i) => (
                      <i key={i} style={{ background: c }} />
                    ))}
                  </div>
                  <span>{pal.name}</span>
                </button>
              ))}
            </div>
          )}

          {tab === 'bulk' ? (
            <div className="bulk-editor-box">
              <p className="bulk-hint">
                每行一个选项；支持 <code>选项:权重</code> 或 <code>选项 权重</code>（不写权重默认 10）：
              </p>
              <textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                rows={12}
                placeholder={'SSS（神仙家庭）:1\nS（和谐友爱）:8\nA（寻常温馨）:18'}
              />
              <button
                type="button"
                className="primary-soft-btn"
                onClick={applyBulkAndReturn}
              >
                解析并预览扇区
              </button>
            </div>
          ) : (
            <div className="option-editor-list">
              {options.map((opt, idx) => {
                const arc = arcs[idx];
                const pct = arc ? arc.percent : 0;
                const deg = arc ? arc.sweepDeg : 0;
                return (
                  <div key={opt.id} className="option-editor-row">
                    <div className="opt-row-top">
                      <label className="color-dot-picker" title="修改扇区颜色">
                        <input
                          type="color"
                          value={opt.color}
                          onChange={(e) => updateOpt(opt.id, { color: e.target.value })}
                        />
                        <span style={{ backgroundColor: opt.color }} />
                      </label>

                      <input
                        className="opt-label-input"
                        type="text"
                        value={opt.label}
                        onChange={(e) => updateOpt(opt.id, { label: e.target.value })}
                        placeholder={`选项 ${idx + 1}`}
                      />

                      <div className="opt-order-btns">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveOption(idx, -1)}
                          aria-label="上移选项"
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === options.length - 1}
                          onClick={() => moveOption(idx, 1)}
                          aria-label="下移选项"
                        >
                          <ChevronDown size={14} />
                        </button>
                        <button
                          type="button"
                          className="is-del"
                          disabled={options.length <= 1}
                          onClick={() => removeOption(opt.id)}
                          aria-label="删除选项"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="opt-row-weight">
                      <input
                        type="range"
                        className="weight-slider"
                        min={0.5}
                        max={sliderMax}
                        step={0.5}
                        value={Math.min(sliderMax, opt.weight)}
                        style={{ '--slider-color': opt.color } as React.CSSProperties}
                        onChange={(e) =>
                          updateOpt(opt.id, { weight: parseFloat(e.target.value) })
                        }
                      />
                      <input
                        type="number"
                        className="weight-num-input"
                        min={0.1}
                        max={9999}
                        step={1}
                        value={opt.weight}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v) && v >= 0.1) {
                            updateOpt(opt.id, { weight: v });
                          }
                        }}
                      />
                      <span className="weight-pct" title={`扇区角度 ${deg.toFixed(1)}°`}>
                        {formatPercent(pct)}
                      </span>
                    </div>
                  </div>
                );
              })}

              <button type="button" className="add-option-btn" onClick={addOption}>
                <Plus size={15} /> 添加选项
              </button>
            </div>
          )}

          <div style={{ height: 32 }} />
        </div>
      </div>
    </div>
  );
}
