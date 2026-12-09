import { useRef, useState } from 'react';
import {
  Check,
  Download,
  FileCode2,
  FileUp,
  Layers,
  Puzzle,
  Trash2,
  X,
} from 'lucide-react';
import type { PluginRegistry } from '../core/registry';
import type { WheelPackPlugin } from '../core/types';
import { createStarterPackTemplate } from '../core/packSerializer';

interface PackSwitcherModalProps {
  open: boolean;
  registry: PluginRegistry;
  packs: WheelPackPlugin[];
  activePackId: string;
  activeWheelCount: number;
  onClose: () => void;
  onSelectPack: (packId: string) => void;
  onImportPack: (file: File) => void;
  onExportCurrentPack: () => void;
  onRemoveExternalPack: (packId: string) => void;
}

export function PackSwitcherModal({
  open,
  registry,
  packs,
  activePackId,
  activeWheelCount,
  onClose,
  onSelectPack,
  onImportPack,
  onExportCurrentPack,
  onRemoveExternalPack,
}: PackSwitcherModalProps) {
  const [tab, setTab] = useState<'packs' | 'plugins'>('packs');
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const downloadTemplate = () => {
    const tpl = createStarterPackTemplate();
    const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spinhigh-starter.pack.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const rulePlugins = registry.listRuleEvaluators();
  const constraintPlugins = registry.listConstraints();
  const weightPlugins = registry.listWeightPresets();
  const palettePlugins = registry.listPalettes();
  const soundPlugins = registry.listSoundPacks();
  const ttsPlugins = registry.listTtsProviders();

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet is-tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div>
            <h3>主题包与插件中心</h3>
            <p className="sheet-sub">各主题包独立存储权重与档案 · 支持热插拔 JSON 包</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={19} />
          </button>
        </div>

        <div className="seg-pills is-two">
          <button
            type="button"
            className={`seg-btn ${tab === 'packs' ? 'is-on' : ''}`}
            onClick={() => setTab('packs')}
          >
            <Layers size={13} /> 主题包 ({packs.length})
          </button>
          <button
            type="button"
            className={`seg-btn ${tab === 'plugins' ? 'is-on' : ''}`}
            onClick={() => setTab('plugins')}
          >
            <Puzzle size={13} /> 已挂载插件 (
            {rulePlugins.length +
              constraintPlugins.length +
              weightPlugins.length +
              palettePlugins.length +
              soundPlugins.length +
              ttsPlugins.length}
            )
          </button>
        </div>

        <div className="settings-scroll">
          {tab === 'packs' ? (
            <>
              <div className="pack-list">
                {packs.map((pack) => {
                  const isActive = pack.id === activePackId;
                  const count = isActive ? activeWheelCount : pack.createWheels().length;
                  const accent = pack.accentColor || '#E53F52';
                  return (
                    <div
                      key={pack.id}
                      className={`pack-card ${isActive ? 'is-active' : ''}`}
                      onClick={() => {
                        onSelectPack(pack.id);
                        onClose();
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onSelectPack(pack.id);
                          onClose();
                        }
                      }}
                    >
                      <div className="pack-card-head">
                        <div className="pack-title-wrap">
                          <i className="pack-color-dot" style={{ background: accent }} />
                          <strong>{pack.name}</strong>
                          {pack.badge && (
                            <span
                              className="pack-badge"
                              style={{ color: accent, background: `${accent}16` }}
                            >
                              {pack.badge}
                            </span>
                          )}
                        </div>
                        {isActive ? (
                          <span className="pack-active-pill">
                            <Check size={11} strokeWidth={3} /> 使用中
                          </span>
                        ) : pack.isExternal ? (
                          <button
                            className="mini-icon-btn is-del"
                            title="卸载此外部主题包"
                            aria-label="卸载主题包"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(`确定卸载外部主题包「${pack.name}」并清除其本地档案吗？`)) {
                                onRemoveExternalPack(pack.id);
                              }
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        ) : null}
                      </div>
                      <p className="pack-desc">{pack.description}</p>
                      <div className="pack-meta">
                        <span>{count} 个转盘</span>
                        <span>·</span>
                        <span>{pack.mode === 'pipeline' ? '智能流水线' : '自由合集'}</span>
                        <span>·</span>
                        <span>v{pack.version}</span>
                        {pack.ruleEvaluators?.length || pack.constraints?.length ? (
                          <>
                            <span>·</span>
                            <span>
                              含 {(pack.ruleEvaluators?.length ?? 0) + (pack.constraints?.length ?? 0)} 个专属规则
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pack-io-bar">
                <button
                  type="button"
                  className="pack-io-btn is-accent"
                  onClick={() => fileRef.current?.click()}
                >
                  <FileUp size={14} /> 导入主题包 JSON
                </button>
                <button
                  type="button"
                  className="pack-io-btn"
                  onClick={onExportCurrentPack}
                >
                  <Download size={14} /> 导出当前包
                </button>
                <button
                  type="button"
                  className="pack-io-btn"
                  onClick={downloadTemplate}
                  title="下载包含条件分支与权重示例的 .pack.json 模板"
                >
                  <FileCode2 size={14} /> 下载示例模板
                </button>
              </div>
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
            </>
          ) : (
            <div className="plugin-inspect-list">
              <PluginGroup
                title="规则评估器 (RuleEvaluatorPlugin)"
                items={rulePlugins.map((p) => ({ id: p.id, name: p.name, desc: p.description }))}
              />
              <PluginGroup
                title="重抽约束 (ConstraintPlugin)"
                items={constraintPlugins.map((p) => ({ id: p.id, name: p.name, desc: p.description }))}
              />
              <PluginGroup
                title="权重分布预设 (WeightPresetPlugin)"
                items={weightPlugins.map((p) => ({ id: p.id, name: p.label, desc: p.desc }))}
              />
              <PluginGroup
                title="配色方案 (PalettePlugin)"
                items={palettePlugins.map((p) => ({
                  id: p.id,
                  name: p.name,
                  swatches: p.colors.slice(0, 6),
                }))}
              />
              <PluginGroup
                title="音效包 (SoundPackPlugin)"
                items={soundPlugins.map((p) => ({ id: p.id, name: p.label }))}
              />
              <PluginGroup
                title="语音播报引擎 (TtsProviderPlugin)"
                items={ttsPlugins.map((p) => ({ id: p.id, name: p.name }))}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PluginGroup({
  title,
  items,
}: {
  title: string;
  items: Array<{ id: string; name: string; desc?: string; swatches?: readonly string[] }>;
}) {
  return (
    <div className="settings-group">
      <h4>{title}</h4>
      <div className="plugin-chip-rows">
        {items.map((it) => (
          <div key={it.id} className="plugin-item-row">
            <div className="plugin-item-top">
              <strong>{it.name}</strong>
              <code>{it.id}</code>
            </div>
            {it.desc && <small>{it.desc}</small>}
            {it.swatches && (
              <div className="palette-swatches" style={{ marginTop: 4 }}>
                {it.swatches.map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
