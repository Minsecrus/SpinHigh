import {
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Zap,
  Clock,
  GitBranch,
  RefreshCw,
} from 'lucide-react';
import { getCategoryDef } from '../core/registry';
import type {
  AppSettings,
  PipelineSpeed,
  PipelineStepState,
  WheelCategoryDef,
  WheelPackPlugin,
} from '../core/types';

interface PipelineTabProps {
  pack: WheelPackPlugin;
  categoryMap: Record<string, WheelCategoryDef>;
  steps: PipelineStepState[];
  isRunning: boolean;
  isPaused: boolean;
  activeWheelId: string;
  settings: AppSettings;
  rerollToast: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onStartAuto: (watchOnWheel: boolean) => void;
  onPauseToggle: () => void;
  onStopAuto: () => void;
  onInstantGenerateAll: () => void;
  onNewStudent: () => void;
  onJumpToWheel: (wheelId: string, clearAndRespin?: boolean) => void;
  onSkipStep: (wheelId: string) => void;
  onClearStep: (wheelId: string) => void;
  onEditWheel: (wheelId: string) => void;
  onOpenProfile: () => void;
}

const SPEED_OPTIONS: Array<{ id: PipelineSpeed; label: string; desc: string }> = [
  { id: 'record', label: '录屏节奏', desc: '4.2s 旋转 + 停顿' },
  { id: 'normal', label: '标准', desc: '2.5s 旋转' },
  { id: 'fast', label: '快速', desc: '1.0s 旋转' },
  { id: 'turbo', label: '极速', desc: '0.45s 连抽' },
];

export function PipelineTab({
  pack,
  categoryMap,
  steps,
  isRunning,
  isPaused,
  activeWheelId,
  settings,
  rerollToast,
  onUpdateSettings,
  onStartAuto,
  onPauseToggle,
  onStopAuto,
  onInstantGenerateAll,
  onNewStudent,
  onJumpToWheel,
  onSkipStep,
  onClearStep,
  onEditWheel,
  onOpenProfile,
}: PipelineTabProps) {
  const doneCount = steps.filter((s) => s.status === 'done').length;
  const skippedCount = steps.filter((s) => s.status === 'skipped').length;
  const eligibleTotal = Math.max(1, steps.length - skippedCount);
  const pct = Math.min(100, Math.round((doneCount / eligibleTotal) * 100));
  const remaining = steps.filter((s) => s.status === 'pending' || s.status === 'active').length;
  const isFinished = remaining === 0 && doneCount > 0;

  return (
    <div className="subpage-container">
      <header className="subpage-header">
        <h1>自动流水线</h1>
        <button className="text-ghost-btn" onClick={onNewStudent} title={`保存当前并开启新${pack.entityLabel}`}>
          <UserPlus size={14} /> 新建{pack.entityLabel}
        </button>
      </header>

      {/* Progress & Main Controls */}
      <section className="pipe-hero-card">
        <div className="pipe-hero-top">
          <div>
            <div className="pipe-hero-label">{pack.name} · 智能分支流水线</div>
            <div className="pipe-hero-nums">
              <strong>{doneCount}</strong>
              <span>/ {eligibleTotal} 项</span>
              {skippedCount > 0 && (
                <em className="pipe-skip-badge">自动跳过 {skippedCount} 项</em>
              )}
            </div>
          </div>
          <div className="pipe-pct-ring">{pct}%</div>
        </div>

        <div className="pipe-progress-track">
          <div className="pipe-progress-fill" style={{ width: `${pct}%` }} />
        </div>

        {rerollToast && (
          <div className="pipe-alert-banner">
            <RefreshCw size={13} />
            <span>{rerollToast}</span>
          </div>
        )}

        <div className="pipe-btn-grid">
          {!isRunning ? (
            <>
              <button
                className="pipe-primary-btn"
                onClick={() => onStartAuto(true)}
              >
                <Play size={16} fill="currentColor" />
                {isFinished ? '重新开始观看' : doneCount > 0 ? '继续自动连抽' : '开始自动连抽'}
              </button>
              <button
                className="pipe-secondary-btn"
                onClick={onInstantGenerateAll}
                title="按当前权重与分支规则瞬间抽完全部剩余转盘"
              >
                <Zap size={16} />
                {isFinished ? '一键重随人生' : '一键瞬抽全部'}
              </button>
            </>
          ) : (
            <>
              <button className="pipe-primary-btn is-pause" onClick={onPauseToggle}>
                {isPaused ? <Play size={16} fill="currentColor" /> : <Pause size={16} />}
                {isPaused ? '继续流水线' : '暂停'}
              </button>
              <button className="pipe-secondary-btn is-stop" onClick={onStopAuto}>
                停止
              </button>
            </>
          )}
        </div>

        {isFinished && (
          <button className="pipe-finish-cta" onClick={onOpenProfile}>
            <Sparkles size={15} />
            全部抽取完成 · 查看专属{pack.entityLabel}档案卡 →
          </button>
        )}

        {/* Speed Selector */}
        <div className="pipe-speed-section">
          <span className="pipe-mini-label">
            <FastForward size={12} /> 抽取节奏
          </span>
          <div className="pipe-speed-pills">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={`pipe-speed-btn ${settings.pipelineSpeed === sp.id ? 'is-on' : ''}`}
                onClick={() => onUpdateSettings({ pipelineSpeed: sp.id })}
                title={sp.desc}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rule switches */}
        <div className="pipe-toggles">
          <label className="pipe-toggle-item">
            <span>
              <GitBranch size={13} /> {pack.rerollToggleHint || '约束违规自动重抽'}
            </span>
            <input
              type="checkbox"
              className="ios-switch is-sm"
              checked={settings.pipelineAutoReroll}
              onChange={(e) => onUpdateSettings({ pipelineAutoReroll: e.target.checked })}
            />
          </label>
          <label className="pipe-toggle-item">
            <span>
              <Clock size={13} /> 播报完中文语音再切下一个
            </span>
            <input
              type="checkbox"
              className="ios-switch is-sm"
              checked={settings.pipelineWaitTts}
              onChange={(e) => onUpdateSettings({ pipelineWaitTts: e.target.checked })}
            />
          </label>
        </div>
      </section>

      {/* Step Timeline */}
      <section className="pipe-list-section">
        <div className="section-row-head">
          <h2>流水线步骤（{steps.length}）</h2>
          <span className="section-row-hint">按条件自动分流 · 点击可跳转单抽</span>
        </div>

        <div className="pipe-step-list">
          {steps.map((step, i) => {
            const cat = getCategoryDef(categoryMap, step.wheel.category);
            const isCurrent = step.wheel.id === activeWheelId;
            return (
              <div
                key={step.wheel.id}
                className={`pipe-step-card is-${step.status} ${isCurrent ? 'is-focused' : ''}`}
                onClick={() => onJumpToWheel(step.wheel.id, false)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onJumpToWheel(step.wheel.id, false);
                }}
              >
                <div className="pipe-step-index">
                  {step.status === 'done' ? (
                    <CheckCircle2 size={17} className="st-done-ic" />
                  ) : step.status === 'skipped' ? (
                    <SkipForward size={15} className="st-skip-ic" />
                  ) : (
                    <span>{i + 1}</span>
                  )}
                </div>

                <div className="pipe-step-body">
                  <div className="pipe-step-head">
                    <span className="pipe-step-title">{step.wheel.title}</span>
                    <span
                      className="pipe-cat-dot"
                      style={{ color: cat.color, backgroundColor: cat.bg }}
                    >
                      {cat.label}
                    </span>
                  </div>

                  {step.status === 'done' && step.record ? (
                    <div className="pipe-step-result">
                      {step.record.results.map((r, ri) => (
                        <span
                          key={ri}
                          className="result-chip"
                          style={{
                            borderColor: (step.record?.colors[ri] || '#E9435A') + '55',
                          }}
                        >
                          <i style={{ background: step.record?.colors[ri] || '#E9435A' }} />
                          {r}
                        </span>
                      ))}
                      {step.record.rerollCount ? (
                        <span className="reroll-mini-tag">
                          重抽 {step.record.rerollCount} 次
                        </span>
                      ) : null}
                    </div>
                  ) : step.status === 'skipped' ? (
                    <div className="pipe-step-sub is-skip">
                      {step.skipReason || '未触发该分支，已自动跳过'}
                    </div>
                  ) : (
                    <div className="pipe-step-sub">
                      {step.wheel.options.length} 个选项
                      {step.requiredDraws > 1 && ` · 需抽 ${step.requiredDraws} 次`}
                      {step.completedDraws > 0 && `（已抽 ${step.completedDraws}）`}
                      {step.wheel.rule?.badge && ` · ${step.wheel.rule.badge}`}
                    </div>
                  )}
                </div>

                <div
                  className="pipe-step-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    className="mini-icon-btn"
                    title="微调权重"
                    aria-label="微调权重"
                    onClick={() => onEditWheel(step.wheel.id)}
                  >
                    <SlidersHorizontal size={13} />
                  </button>
                  {step.status === 'done' ? (
                    <button
                      className="mini-icon-btn"
                      title="重抽这一项"
                      aria-label="重抽"
                      onClick={() => onJumpToWheel(step.wheel.id, true)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  ) : step.status === 'skipped' ? (
                    <button
                      className="mini-icon-btn"
                      title="恢复并手动抽"
                      aria-label="恢复"
                      onClick={() => onClearStep(step.wheel.id)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  ) : (
                    <button
                      className="mini-icon-btn"
                      title="跳过这一项"
                      aria-label="跳过"
                      onClick={() => onSkipStep(step.wheel.id)}
                    >
                      <SkipForward size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
