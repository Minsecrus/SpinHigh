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
          <h3>主题包</h3>
          <div className="icon-group">
            <button
              type="button"
              className="icon-btn"
              onClick={() => fileRef.current?.click()}
              title="导入 .pack.json 主题包"
              aria-label="导入主题包"
            >
              <FileUp size={17} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onExportCurrentPack}
              title="导出当前主题包"
              aria-label="导出主题包"
            >
              <Download size={17} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={downloadTemplate}
              title="下载示例 JSON 模板"
              aria-label="下载模板"
            >
              <FileCode2 size={17} strokeWidth={1.75} />
            </button>
            <button className="icon-btn" onClick={onClose} aria-label="关闭">
              <X size={18} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div className="seg-pills is-two">
          <button
            type="button"
            className={`seg-btn ${tab === 'packs' ? 'is-on' : ''}`}
            onClick={() => setTab('packs')}
          >
            主题包 ({packs.length})
          </button>
          <button
            type="button"
            className={`seg-btn ${tab === 'plugins' ? 'is-on' : ''}`}
            onClick={() => setTab('plugins')}
          >
            插件 (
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
                  return (
                    <div
                      key={pack.id}
                      className={`pack-row ${isActive ? 'is-active' : ''}`}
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
                      <div className="pack-row-main">
                        <strong>{pack.name}</strong>
                        <span className="pack-meta">
                          {count} 转盘 · {pack.mode === 'pipeline' ? '流水线' : '自由'}
                          {pack.isExternal ? ' · 已导入' : ''}
                        </span>
                      </div>
                      {isActive ? (
                        <Check size={17} strokeWidth={2.4} className="pack-check-ic" />
                      ) : pack.isExternal ? (
                        <button
                          className="mini-icon-btn is-del"
                          title="卸载"
                          aria-label="卸载主题包"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`卸载「${pack.name}」并清除本地档案？`)) {
                              onRemoveExternalPack(pack.id);
                            }
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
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
                title="规则评估器"
                items={rulePlugins.map((p) => ({ id: p.id, name: p.name }))}
              />
              <PluginGroup
                title="重抽约束"
                items={constraintPlugins.map((p) => ({ id: p.id, name: p.name }))}
              />
              <PluginGroup
                title="权重预设"
                items={weightPlugins.map((p) => ({ id: p.id, name: p.label }))}
              />
              <PluginGroup
                title="配色方案"
                items={palettePlugins.map((p) => ({
                  id: p.id,
                  name: p.name,
                  swatches: p.colors.slice(0, 6),
                }))}
              />
              <PluginGroup
                title="音效包"
                items={soundPlugins.map((p) => ({ id: p.id, name: p.label }))}
              />
              <PluginGroup
                title="语音引擎"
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
