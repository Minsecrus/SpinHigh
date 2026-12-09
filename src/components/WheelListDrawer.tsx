import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Copy,
  PenSquare,
  Plus,
  Search,
  Trash2,
  X,
  CheckCircle2,
  SkipForward,
} from 'lucide-react';
import { getCategoryDef } from '../core/registry';
import type {
  SpinRecord,
  WheelCategoryDef,
  WheelCategoryId,
  WheelDefinition,
} from '../core/types';

interface WheelListDrawerProps {
  open: boolean;
  wheels: WheelDefinition[];
  categoryMap: Record<string, WheelCategoryDef>;
  activeWheelId: string;
  records: Record<string, SpinRecord>;
  pureRecordMode: boolean;
  onClose: () => void;
  onSelect: (wheelId: string) => void;
  onEdit: (wheelId: string) => void;
  onDuplicate: (wheelId: string) => void;
  onDelete: (wheelId: string) => void;
  onCreate: () => void;
  onMoveWheel: (wheelId: string, dir: 'up' | 'down') => void;
}

type SortMode = 'default' | 'reorder' | 'countDesc' | 'countAsc' | 'title';

function isWeightedWheel(w: WheelDefinition): boolean {
  if (w.options.length < 2) return false;
  const first = w.options[0].weight;
  return w.options.some((o) => Math.abs(o.weight - first) > 0.05);
}

export function WheelListDrawer({
  open,
  wheels,
  categoryMap,
  activeWheelId,
  records,
  pureRecordMode,
  onClose,
  onSelect,
  onEdit,
  onDuplicate,
  onDelete,
  onCreate,
  onMoveWheel,
}: WheelListDrawerProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<WheelCategoryId | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cycleSort = () => {
    const order: SortMode[] = ['default', 'reorder', 'countDesc', 'countAsc', 'title'];
    const next = order[(order.indexOf(sortMode) + 1) % order.length];
    setSortMode(next);
  };

  const sortLabel: Record<SortMode, string> = {
    default: '原版顺序',
    reorder: '手动排序中',
    countDesc: '选项最多',
    countAsc: '选项最少',
    title: '按标题',
  };

  const usedCategories = useMemo(() => {
    const set = new Set<WheelCategoryId>();
    wheels.forEach((w) => set.add(w.category));
    return Array.from(set).sort(
      (a, b) => getCategoryDef(categoryMap, a).order - getCategoryDef(categoryMap, b).order
    );
  }, [wheels, categoryMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = wheels.filter((w) => {
      if (selectedCat !== 'all' && w.category !== selectedCat) return false;
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.options.some((o) => o.label.toLowerCase().includes(q))
      );
    });
    if (sortMode === 'countDesc') {
      list = [...list].sort((a, b) => b.options.length - a.options.length);
    } else if (sortMode === 'countAsc') {
      list = [...list].sort((a, b) => a.options.length - b.options.length);
    } else if (sortMode === 'title') {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
    }
    return list;
  }, [wheels, query, selectedCat, sortMode]);

  return (
    <div
      className={`list-drawer-overlay ${open ? 'is-open' : ''}`}
      aria-hidden={!open}
    >
      <div className="list-drawer-panel">
        {/* Exact 1:1 top header matching reference video */}
        <header className="list-drawer-header">
          <button
            className="icon-btn"
            onClick={onClose}
            aria-label="返回转盘"
            title="返回"
          >
            <ArrowLeft size={21} strokeWidth={1.9} />
          </button>

          {searchOpen ? (
            <div className="list-search-box">
              <Search size={15} className="muted-icon" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索转盘或选项…"
              />
              {query && (
                <button
                  className="mini-clear-btn"
                  onClick={() => setQuery('')}
                  aria-label="清空"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          ) : (
            <h2 className="list-drawer-title">
              转盘列表
              {!pureRecordMode && (
                <span className="list-title-count">{wheels.length}</span>
              )}
            </h2>
          )}

          <div className="list-header-actions">
            <button
              className={`icon-btn ${searchOpen ? 'is-active' : ''}`}
              onClick={() => {
                if (searchOpen) {
                  setQuery('');
                  setSearchOpen(false);
                } else {
                  setSearchOpen(true);
                }
              }}
              aria-label="搜索转盘"
              title="搜索"
            >
              {searchOpen ? <X size={19} /> : <Search size={19} strokeWidth={1.9} />}
            </button>
            <button
              className={`icon-btn ${sortMode !== 'default' ? 'is-active' : ''}`}
              onClick={cycleSort}
              aria-label="排序"
              title={`排序：${sortLabel[sortMode]}`}
            >
              <ArrowUpDown size={19} strokeWidth={1.9} />
            </button>
          </div>
        </header>

        {/* Subtle status / category chips (hidden in pure record mode for exact 1:1 minimalism) */}
        {(!pureRecordMode || sortMode !== 'default') && (
          <div className="list-filter-strip">
            {sortMode !== 'default' && (
              <button
                className="cat-chip is-sort"
                onClick={() => setSortMode('default')}
                title="点击恢复原版顺序"
              >
                {sortLabel[sortMode]} ×
              </button>
            )}
            {!pureRecordMode && (
              <>
                <button
                  className={`cat-chip ${selectedCat === 'all' ? 'is-selected' : ''}`}
                  onClick={() => setSelectedCat('all')}
                >
                  全部 {wheels.length}
                </button>
                {usedCategories.map((cat) => (
                  <button
                    key={cat}
                    className={`cat-chip ${selectedCat === cat ? 'is-selected' : ''}`}
                    onClick={() => setSelectedCat(cat)}
                  >
                    {getCategoryDef(categoryMap, cat).label}
                  </button>
                ))}
              </>
            )}
          </div>
        )}

        {/* Cards */}
        <div className="list-drawer-scroll">
          {filtered.length === 0 ? (
            <div className="empty-hint">
              没有找到匹配的转盘，试试更换关键词或点击右下角「+」新建。
            </div>
          ) : (
            filtered.map((wheel) => {
              const isActive = wheel.id === activeWheelId;
              const weighted = isWeightedWheel(wheel);
              const rec = records[wheel.id];
              const isConfirmDel = confirmDeleteId === wheel.id;
              const rawIndex = wheels.findIndex((w) => w.id === wheel.id);

              return (
                <div
                  key={wheel.id}
                  className={`wheel-list-card ${isActive ? 'is-active' : ''}`}
                  onClick={() => {
                    if (sortMode === 'reorder') return;
                    onSelect(wheel.id);
                    onClose();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && sortMode !== 'reorder') {
                      onSelect(wheel.id);
                      onClose();
                    }
                  }}
                >
                  <div className="wheel-card-top">
                    <span className="wheel-card-title">{wheel.title}</span>
                    {!pureRecordMode && rec && !rec.skipped && rec.results.length > 0 && (
                      <span className="wheel-card-result-pill" title={rec.results.join('、')}>
                        <CheckCircle2 size={11} />
                        {rec.results.join(' / ')}
                      </span>
                    )}
                    {!pureRecordMode && rec?.skipped && (
                      <span className="wheel-card-skip-pill">
                        <SkipForward size={11} /> 已跳过
                      </span>
                    )}
                  </div>

                  <div className="wheel-card-bottom">
                    <div className="wheel-card-meta">
                      <span>{wheel.options.length}个选项</span>
                      {!pureRecordMode && weighted && (
                        <span className="meta-dot-tag">含权重</span>
                      )}
                      {!pureRecordMode && wheel.rule?.badge && (
                        <span className="meta-dot-tag is-rule">{wheel.rule.badge}</span>
                      )}
                    </div>

                    <div
                      className="wheel-card-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {sortMode === 'reorder' ? (
                        <>
                          <button
                            className="card-icon-btn"
                            disabled={rawIndex <= 0}
                            onClick={() => onMoveWheel(wheel.id, 'up')}
                            title="上移"
                            aria-label="上移"
                          >
                            <ChevronUp size={17} />
                          </button>
                          <button
                            className="card-icon-btn"
                            disabled={rawIndex >= wheels.length - 1}
                            onClick={() => onMoveWheel(wheel.id, 'down')}
                            title="下移"
                            aria-label="下移"
                          >
                            <ChevronDown size={17} />
                          </button>
                        </>
                      ) : isConfirmDel ? (
                        <div className="inline-confirm">
                          <button
                            className="confirm-del-btn"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDelete(wheel.id);
                            }}
                          >
                            确认删除
                          </button>
                          <button
                            className="confirm-cancel-btn"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            className="card-icon-btn"
                            onClick={() => onEdit(wheel.id)}
                            title="编辑选项与权重"
                            aria-label="编辑"
                          >
                            <PenSquare size={15} strokeWidth={1.7} />
                          </button>
                          <button
                            className="card-icon-btn"
                            onClick={() => onDuplicate(wheel.id)}
                            title="复制转盘"
                            aria-label="复制"
                          >
                            <Copy size={15} strokeWidth={1.7} />
                          </button>
                          <button
                            className="card-icon-btn is-danger"
                            disabled={wheels.length <= 1}
                            onClick={() => setConfirmDeleteId(wheel.id)}
                            title="删除转盘"
                            aria-label="删除"
                          >
                            <Trash2 size={15} strokeWidth={1.7} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div style={{ height: 84 }} />
        </div>

        {/* Exact rose-red floating '+' button matching reference video */}
        <button
          className="list-fab-btn"
          onClick={onCreate}
          aria-label="新建转盘"
          title="新建转盘"
        >
          <Plus size={26} strokeWidth={2.3} />
        </button>
      </div>
    </div>
  );
}
