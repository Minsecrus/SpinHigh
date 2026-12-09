import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileJson,
  History,
  ImageDown,
  PenLine,
  RotateCcw,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react';
import { computePackArchetype } from '../core/pipelineEngine';
import { exportSessionPng, formatSessionMarkdown } from '../core/profileExport';
import { getCategoryDef } from '../core/registry';
import type {
  CompareBarsWidgetData,
  LineChartWidgetData,
  ProfileArchetype,
  ProfileSession,
  ProfileWidgetData,
  WheelCategoryDef,
  WheelDefinition,
  WheelPackPlugin,
} from '../core/types';

interface ProfileTabProps {
  pack: WheelPackPlugin;
  categoryMap: Record<string, WheelCategoryDef>;
  archetype: ProfileArchetype;
  widgets: ProfileWidgetData[];
  profile: ProfileSession;
  savedProfiles: ProfileSession[];
  wheels: WheelDefinition[];
  paletteColors?: readonly string[];
  onRenameProfile: (name: string) => void;
  onNewStudent: () => void;
  onInstantGenerateAll: () => void;
  onLoadProfile: (id: string) => void;
  onDeleteProfile: (id: string) => void;
  onRespinWheel: (wheelId: string) => void;
}

export function ProfileTab({
  pack,
  categoryMap,
  archetype,
  widgets,
  profile,
  savedProfiles,
  wheels,
  paletteColors,
  onRenameProfile,
  onNewStudent,
  onInstantGenerateAll,
  onLoadProfile,
  onDeleteProfile,
  onRespinWheel,
}: ProfileTabProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.name);
  const [copied, setCopied] = useState(false);

  const drawnCount = useMemo(
    () =>
      Object.values(profile.records).filter((r) => !r.skipped && r.results.length > 0).length,
    [profile.records]
  );

  const grouped = useMemo(() => {
    const catIds = Array.from(new Set(wheels.map((w) => w.category))).sort(
      (a, b) => getCategoryDef(categoryMap, a).order - getCategoryDef(categoryMap, b).order
    );
    return catIds
      .map((catId) => {
        const meta = getCategoryDef(categoryMap, catId);
        const items = wheels
          .filter((w) => w.category === catId)
          .map((w) => ({ wheel: w, rec: profile.records[w.id] }))
          .filter((x) => x.rec && !x.rec.skipped && x.rec.results.length > 0);
        return { catId, meta, items };
      })
      .filter((g) => g.items.length > 0);
  }, [wheels, categoryMap, profile.records]);

  const handleCopyMd = async () => {
    const md = formatSessionMarkdown(pack, profile, wheels);
    try {
      await navigator.clipboard.writeText(md);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = md;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ ...profile, archetype }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.name.replace(/[^\w\u4e00-\u9fa5-]/g, '')}_档案.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="subpage-container">
      <header className="subpage-header">
        <h1>档案</h1>
        <button className="icon-btn" onClick={onNewStudent} title="新建档案" aria-label="新建档案">
          <UserPlus size={18} strokeWidth={1.75} />
        </button>
      </header>

      <section className="profile-hero-card">
        <div className="profile-hero-inner">
          <div className="profile-name-row">
            {editingName ? (
              <form
                className="inline-name-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (nameDraft.trim()) onRenameProfile(nameDraft.trim());
                  setEditingName(false);
                }}
              >
                <input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={() => {
                    if (nameDraft.trim()) onRenameProfile(nameDraft.trim());
                    setEditingName(false);
                  }}
                />
              </form>
            ) : (
              <button
                className="profile-name-btn"
                onClick={() => {
                  setNameDraft(profile.name);
                  setEditingName(true);
                }}
                title="修改名称"
              >
                <span>{profile.name}</span>
                <PenLine size={11} />
              </button>
            )}
            <span className="profile-count-plain">{drawnCount} 项</span>
          </div>

          <h2 className="profile-archetype-title">{archetype.title}</h2>
          <p className="profile-archetype-sub">{archetype.summary}</p>

          {archetype.tags.length > 0 && (
            <div className="profile-tag-row">
              {archetype.tags.map((t) => (
                <span key={t} className="profile-tag">
                  #{t}
                </span>
              ))}
            </div>
          )}

          {drawnCount > 0 ? (
            <div className="icon-group is-soft" role="toolbar" aria-label="档案操作">
              <button
                className="ig-soft-btn"
                onClick={() => exportSessionPng(pack, profile, wheels, paletteColors)}
                title="导出 PNG 长图"
                aria-label="导出 PNG 长图"
              >
                <ImageDown size={16} strokeWidth={1.75} />
              </button>
              <button
                className="ig-soft-btn"
                onClick={handleCopyMd}
                title={copied ? '已复制' : '复制 Markdown 文案'}
                aria-label="复制文案"
              >
                {copied ? <Check size={16} strokeWidth={1.9} /> : <Copy size={16} strokeWidth={1.75} />}
              </button>
              <button
                className="ig-soft-btn"
                onClick={handleExportJson}
                title="导出 JSON"
                aria-label="导出 JSON"
              >
                <FileJson size={16} strokeWidth={1.75} />
              </button>
              <button
                className="ig-soft-btn"
                onClick={onInstantGenerateAll}
                title="一键重随"
                aria-label="一键重随"
              >
                <Zap size={16} strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <button className="spin-pill-btn is-sm" onClick={onInstantGenerateAll}>
              <Zap size={15} strokeWidth={1.8} style={{ marginRight: 5 }} /> 一键瞬抽
            </button>
          )}
        </div>
      </section>

      {/* Pack-provided Pluggable Visualization Widgets */}
      {widgets.map((widget) =>
        widget.kind === 'lineChart' ? (
          <LineChartWidget key={widget.id} widget={widget} />
        ) : (
          <CompareBarsWidget key={widget.id} widget={widget} />
        )
      )}

      {/* Categorized Record Cards */}
      {grouped.map((g) => (
        <section key={g.catId} className="profile-group-card">
          <div className="profile-group-head">
            <h3 className="group-heading">{g.meta.label}</h3>
            <span className="group-count">{g.items.length}</span>
          </div>
          <div className="profile-kv-grid">
            {g.items.map(({ wheel, rec }) => {
              if (!rec) return null;
              const shortTitle =
                wheel.title.replace(/\([^)]*\)|（[^）]*）/g, '').trim() || wheel.title;
              return (
                <div
                  key={wheel.id}
                  className="profile-kv-item"
                  onClick={() => onRespinWheel(wheel.id)}
                  title="点击重抽"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onRespinWheel(wheel.id);
                  }}
                >
                  <div className="kv-label">
                    <span>{shortTitle}</span>
                    <RotateCcw size={10} className="kv-respin-ic" />
                  </div>
                  <div className="kv-value">{rec.results.join(' / ')}</div>
                  {rec.rerollCount ? (
                    <div className="kv-sub">重抽 {rec.rerollCount}</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* Saved Archive (isolated per Pack) */}
      {savedProfiles.length > 0 && (
        <section className="profile-group-card">
          <div className="profile-group-head">
            <span className="archive-title">
              <History size={14} /> 历史存档（{savedProfiles.length}）
            </span>
          </div>
          <div className="archive-list">
            {savedProfiles.map((sp) => {
              const a = computePackArchetype(pack, wheels, sp.records);
              const cnt = Object.values(sp.records).filter(
                (r) => !r.skipped && r.results.length > 0
              ).length;
              return (
                <div key={sp.id} className="archive-item">
                  <button
                    className="archive-main-btn"
                    onClick={() => onLoadProfile(sp.id)}
                  >
                    <div>
                      <strong>{sp.name}</strong>
                      <span className="archive-arch" style={{ color: a.accentColor }}>
                        「{a.title}」
                      </span>
                    </div>
                    <small>
                      {cnt} 项 ·{' '}
                      {new Date(sp.updatedAt).toLocaleString('zh-CN', {
                        month: 'numeric',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </small>
                  </button>
                  <button
                    className="mini-icon-btn is-del"
                    onClick={() => onDeleteProfile(sp.id)}
                    aria-label="删除存档"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function LineChartWidget({ widget }: { widget: LineChartWidgetData }) {
  const { points, title, unit = '', accentColor = '#E9435A' } = widget;
  if (points.length < 2) return null;

  const delta = points[points.length - 1].value - points[0].value;
  const gradId = `area_${widget.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const W = 340;
  const H = 156;
  const padL = 40;
  const padR = 16;
  const gx0 = padL + 18;
  const gx1 = W - padR - 18;
  const padT = 28;
  const padB = 28;

  const rawMin = Math.min(...points.map((p) => p.value));
  const rawMax = Math.max(...points.map((p) => p.value));
  const padVal = Math.max(1, (rawMax - rawMin) * 0.25 || (rawMax > 50 ? 50 : 1));
  const minV =
    widget.minBound !== undefined ? Math.max(widget.minBound, rawMin - padVal) : rawMin - padVal;
  const maxV =
    widget.maxBound !== undefined ? Math.min(widget.maxBound, rawMax + padVal) : rawMax + padVal;
  const span = Math.max(1, maxV - minV);

  const coords = points.map((p, i) => ({
    ...p,
    x: gx0 + ((gx1 - gx0) * i) / Math.max(1, points.length - 1),
    y: H - padB - ((p.value - minV) / span) * (H - padT - padB),
  }));

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaD = `${pathD} L ${coords[coords.length - 1].x} ${H - padB} L ${coords[0].x} ${H - padB} Z`;

  return (
    <section className="profile-chart-card">
      <div className="section-row-head">
        <h3>{title}</h3>
        <span className={`delta-text ${delta >= 0 ? 'is-up' : 'is-down'}`}>
          {delta >= 0 ? `+${delta}` : delta}
          {unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="score-svg-chart" role="img" aria-label={title}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.18" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const y = padT + (H - padT - padB) * t;
          const val = Math.round(maxV - span * t);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#F1F5F9" strokeWidth="1" />
              <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#9CA3AF">
                {val}
              </text>
            </g>
          );
        })}
        <path d={areaD} fill={`url(#${gradId})`} />
        <path d={pathD} fill="none" stroke={accentColor} strokeWidth="2.5" strokeLinejoin="round" />
        {coords.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r="4.2" fill="#FFFFFF" stroke={accentColor} strokeWidth="2.5" />
            <text
              x={c.x}
              y={c.y - 9}
              textAnchor="middle"
              fontSize="10"
              fontWeight="500"
              fill={accentColor}
            >
              {c.label}
            </text>
            <text x={c.x} y={H - 8} textAnchor="middle" fontSize="9.5" fill="#6B7280">
              {c.stage}
            </text>
          </g>
        ))}
      </svg>
    </section>
  );
}

function CompareBarsWidget({ widget }: { widget: CompareBarsWidgetData }) {
  const colorA = '#CBD5E1';
  const colorB = widget.colorB || '#E53F52';
  return (
    <section className="profile-chart-card">
      <div className="section-row-head">
        <h3>{widget.title}</h3>
        <span className="chart-legend">
          <i style={{ background: colorA }} /> {widget.legendA}
          <i style={{ background: colorB }} /> {widget.legendB}
        </span>
      </div>
      <div className="subject-bars-list">
        {widget.items.map((sb) => (
          <div key={sb.id} className="subj-bar-row">
            <span className="subj-name">{sb.name}</span>
            <div className="subj-tracks">
              {sb.seriesA && (
                <div className="subj-track-row">
                  <div className="subj-track">
                    <div
                      className="subj-fill"
                      style={{
                        background: colorA,
                        width: `${Math.min(100, (sb.seriesA.value / sb.max) * 100)}%`,
                      }}
                    />
                  </div>
                  <em className="subj-val">{sb.seriesA.label}</em>
                </div>
              )}
              {sb.seriesB && (
                <div className="subj-track-row">
                  <div className="subj-track">
                    <div
                      className="subj-fill"
                      style={{
                        background: colorB,
                        width: `${Math.min(100, (sb.seriesB.value / sb.max) * 100)}%`,
                      }}
                    />
                  </div>
                  <em className="subj-val" style={{ color: colorB }}>
                    {sb.seriesB.label}
                  </em>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
