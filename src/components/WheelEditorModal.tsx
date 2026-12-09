import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  FileText,
  Palette,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Check,
  Sparkles,
} from 'lucide-react';
import type {
  PalettePlugin,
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

  return (
    <div className="editor-overlay is-open" role="dialog" aria-modal="true" aria-label="编辑转盘">
      <div className="editor-panel">
        <header className="editor-header">
          <button className="icon-btn" onClick={onClose} aria-label="取消">
            <ArrowLeft size={20} />
          </button>
          <h2>{isNew ? '新建转盘' : '编辑转盘与权重'}</h2>
          <button className="editor-save-btn" onClick={handleSave}>
            <Check size={16} strokeWidth={2.5} />
            保存
          </button>
        </header>

        <div className="editor-scroll">
          {/* Live interactive preview + title */}
          <div className="editor-hero-card">
            <div className="editor-preview-wrap">
              <SpinWheelCanvas
                wheelKey={`preview_${wheel.id}`}
                options={options}
                dimNonWinners={false}
                showWeightHints={options.length <= 12}
                size={112}
                disabled
              />
            </div>
            <div className="editor-hero-fields">
              <label className="field-label">转盘标题</label>
              <input
                className="text-input is-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：学籍 / 高考分数"
              />
              <div className="editor-inline-row">
                <select
                  className="select-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="分类"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  {!categories.some((c) => c.id === 'custom') && (
                    <option value="custom">自定义</option>
                  )}
                </select>
                <span className="pill-stat">
                  {options.length} 项 · 总重 {Math.round(totalWeight * 10) / 10}
                </span>
              </div>
            </div>
          </div>

          {/* Compact Pipeline Rule Strip */}
          <div className="editor-rule-bar">
            <label className="check-pill">
              <input
                type="checkbox"
                checked={inPipeline}
                onChange={(e) => setInPipeline(e.target.checked)}
              />
              <span>加入自动流水线</span>
            </label>
            <label className="check-pill">
              <input
                type="checkbox"
                checked={uniqueDraws}
                onChange={(e) => setUniqueDraws(e.target.checked)}
              />
              <span>多次不重复</span>
            </label>
            {!isDynamicCount ? (
              <div className="count-stepper">
                <span>抽取</span>
                <button
                  type="button"
                  onClick={() => setFixedDrawCount((c) => Math.max(1, c - 1))}
                >
                  -
                </button>
                <strong>{fixedDrawCount}</strong>
                <button
                  type="button"
                  onClick={() => setFixedDrawCount((c) => Math.min(6, c + 1))}
                >
                  +
                </button>
                <span>次</span>
              </div>
            ) : (
              <span className="dynamic-rule-tag">动态次数规则</span>
            )}
          </div>

          {wheel.weightNote && (
            <div className="editor-note-banner">
              <Sparkles size={13} />
              <span>{wheel.weightNote}</span>
            </div>
          )}

          {/* Toolbar: Weight presets, Palettes, Bulk edit, Restore */}
          <div className="editor-tools-row">
            <button
              type="button"
              className={`tool-pill-btn ${showPresets ? 'is-on' : ''}`}
              onClick={() => {
                setShowPresets((s) => !s);
                setShowPalettes(false);
              }}
            >
              <SlidersHorizontal size={14} /> 权重分布
            </button>
            <button
              type="button"
              className={`tool-pill-btn ${showPalettes ? 'is-on' : ''}`}
              onClick={() => {
                setShowPalettes((s) => !s);
                setShowPresets(false);
              }}
            >
              <Palette size={14} /> 配色
            </button>
            <button
              type="button"
              className={`tool-pill-btn ${tab === 'bulk' ? 'is-on' : ''}`}
              onClick={() => (tab === 'list' ? switchToBulk() : applyBulkAndReturn())}
            >
              <FileText size={14} /> {tab === 'list' ? '批量文本' : '返回逐项'}
            </button>
            {canRestorePreset && onRestorePreset && (
              <button
                type="button"
                className="tool-pill-btn"
                onClick={handleRestore}
                title="恢复原版视频选项与权重"
              >
                <RotateCcw size={14} /> 还原默认
              </button>
            )}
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
                      <span className="weight-tag">权重</span>
                      <input
                        type="range"
                        className="weight-slider"
                        min={0.5}
                        max={sliderMax}
                        step={0.5}
                        value={Math.min(sliderMax, opt.weight)}
                        style={{ accentColor: opt.color }}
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
                <Plus size={16} /> 添加新选项
              </button>
            </div>
          )}

          <div style={{ height: 32 }} />
        </div>
      </div>
    </div>
  );
}
