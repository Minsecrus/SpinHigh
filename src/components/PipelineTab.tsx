import {
  CheckCircle2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Square,
  UserPlus,
  UserRound,
  Zap,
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
        <h1>流水线</h1>
        <button className="icon-btn" onClick={onNewStudent} title="新建档案" aria-label="新建档案">
          <UserPlus size={18} strokeWidth={1.75} />
        </button>
      </header>

      <section className="pipe-hero-card">
        <div className="pipe-hero-top">
          <div className="pipe-hero-nums">
            <strong>{doneCount}</strong>
            <span>/ {eligibleTotal}</span>
            {skippedCount > 0 && <em className="pipe-skip-inline">跳过 {skippedCount}</em>}
          </div>

          <div className="icon-group is-soft" role="toolbar" aria-label="流水线控制">
            {!isRunning ? (
              <>
                <button
                  className="ig-soft-btn is-accent"
                  onClick={() => onStartAuto(true)}
                  title={isFinished ? '重新连抽' : doneCount > 0 ? '继续连抽' : '自动连抽'}
                  aria-label="自动连抽"
                >
                  <Play size={15} strokeWidth={1.9} />
                </button>
                <button
                  className="ig-soft-btn"
                  onClick={onInstantGenerateAll}
                  title={isFinished ? '一键重随' : '一键瞬抽'}
                  aria-label="一键瞬抽"
                >
                  <Zap size={15} strokeWidth={1.8} />
                </button>
                {isFinished && (
                  <button
                    className="ig-soft-btn"
                    onClick={onOpenProfile}
                    title={`查看${pack.entityLabel}档案`}
                    aria-label="查看档案"
                  >
                    <UserRound size={15} strokeWidth={1.8} />
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  className="ig-soft-btn"
                  onClick={onPauseToggle}
                  title={isPaused ? '继续' : '暂停'}
                  aria-label={isPaused ? '继续' : '暂停'}
                >
                  {isPaused ? <Play size={15} strokeWidth={1.9} /> : <Pause size={15} strokeWidth={1.8} />}
                </button>
                <button
                  className="ig-soft-btn is-accent"
                  onClick={onStopAuto}
                  title="停止"
                  aria-label="停止"
                >
                  <Square size={13} fill="currentColor" />
                </button>
              </>
            )}
          </div>
        </div>

        <div className="pipe-progress-track">
          <div className="pipe-progress-fill" style={{ width: `${pct}%` }} />
        </div>

        {rerollToast && (
          <div className="pipe-alert-banner">
            <RefreshCw size={12} />
            <span>{rerollToast}</span>
          </div>
        )}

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

        <div className="pipe-toggles">
          <label className="pipe-toggle-item">
            <span>违规自动重抽</span>
            <input
              type="checkbox"
              className="ios-switch is-sm"
              checked={settings.pipelineAutoReroll}
              onChange={(e) => onUpdateSettings({ pipelineAutoReroll: e.target.checked })}
            />
          </label>
          <label className="pipe-toggle-item">
            <span>等待语音播报</span>
            <input
              type="checkbox"
              className="ios-switch is-sm"
              checked={settings.pipelineWaitTts}
              onChange={(e) => onUpdateSettings({ pipelineWaitTts: e.target.checked })}
            />
          </label>
        </div>
      </section>

      <section className="pipe-list-section">
        <div className="section-row-head">
          <h2>步骤 · {steps.length}</h2>
        </div>

        <div className="pipe-step-group">
          {steps.map((step, i) => {
            const isCurrent = step.wheel.id === activeWheelId;
            return (
              <div
                key={step.wheel.id}
                className={`pipe-step-row is-${step.status} ${isCurrent ? 'is-focused' : ''}`}
                onClick={() => onJumpToWheel(step.wheel.id, false)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onJumpToWheel(step.wheel.id, false);
                }}
              >
                <div className="pipe-step-index">
                  {step.status === 'done' ? (
                    <CheckCircle2 size={15} className="st-done-ic" />
                  ) : step.status === 'skipped' ? (
                    <span>—</span>
                  ) : (
                    <span>{i + 1}</span>
                  )}
                </div>

                <div className="pipe-step-body">
                  <span className="pipe-step-title">{step.wheel.title}</span>
                  {step.status === 'done' && step.record ? (
                    <span className="pipe-step-val">
                      {step.record.results.join(' / ')}
                      {step.record.rerollCount ? ` · 重抽${step.record.rerollCount}` : ''}
                    </span>
                  ) : step.status === 'skipped' ? (
                    <span className="pipe-step-sub">跳过</span>
                  ) : step.requiredDraws > 1 ? (
                    <span className="pipe-step-sub">
                      抽 {step.requiredDraws} 次
                    </span>
                  ) : null}
                </div>

                <div
                  className="pipe-step-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    className="mini-icon-btn"
                    title="权重"
                    aria-label="微调权重"
                    onClick={() => onEditWheel(step.wheel.id)}
                  >
                    <SlidersHorizontal size={13} />
                  </button>
                  {step.status === 'done' ? (
                    <button
                      className="mini-icon-btn"
                      title="重抽"
                      aria-label="重抽"
                      onClick={() => onJumpToWheel(step.wheel.id, true)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  ) : step.status === 'skipped' ? (
                    <button
                      className="mini-icon-btn"
                      title="恢复"
                      aria-label="恢复"
                      onClick={() => onClearStep(step.wheel.id)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  ) : (
                    <button
                      className="mini-icon-btn"
                      title="跳过"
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
