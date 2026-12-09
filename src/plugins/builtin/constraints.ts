import type { ConstraintPlugin } from '../../core/types';

function parseClockMinutes(label: string, shiftEarlyMorning: boolean): number | null {
  const m = label.match(/(\d{1,2})\s*[:：点]\s*(\d{2})?/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  if (Number.isNaN(h) || Number.isNaN(min)) return null;
  let total = h * 60 + min;
  if (shiftEarlyMorning && (h < 3 || (h === 3 && min < 15))) {
    total += 24 * 60;
  }
  return total;
}

export const BUILTIN_CONSTRAINTS: ConstraintPlugin[] = [
  {
    id: 'timeBeforeWheel',
    name: '早于目标时间',
    description: '要求抽出的时间不晚于指定前置转盘（如起床 ≤ 到校）',
    check: ({ drawnLabel, records, constraint }) => {
      if (!constraint.targetWheelId) return { violated: false };
      const targetRec = records[constraint.targetWheelId];
      if (!targetRec || targetRec.skipped || targetRec.results.length === 0) {
        return { violated: false };
      }
      const targetLabel = targetRec.results[0];
      const offset = Number(constraint.params?.offsetMinutes ?? 0);
      const cur = parseClockMinutes(drawnLabel, false);
      const lim = parseClockMinutes(targetLabel, false);
      if (cur !== null && lim !== null && cur > lim + offset) {
        return {
          violated: true,
          reason: `${drawnLabel} 晚于 ${targetRec.wheelTitle}（${targetLabel}），${constraint.message}`,
        };
      }
      return { violated: false };
    },
  },
  {
    id: 'timeAfterWheel',
    name: '晚于目标时间（支持跨零点）',
    description: '要求抽出的时间不早于指定前置转盘（0:00~3:14 自动视为跨夜）',
    check: ({ drawnLabel, records, constraint }) => {
      if (!constraint.targetWheelId) return { violated: false };
      const targetRec = records[constraint.targetWheelId];
      if (!targetRec || targetRec.skipped || targetRec.results.length === 0) {
        return { violated: false };
      }
      const targetLabel = targetRec.results[0];
      const offset = Number(constraint.params?.offsetMinutes ?? 0);
      const cur = parseClockMinutes(drawnLabel, true);
      const lim = parseClockMinutes(targetLabel, true);
      if (cur !== null && lim !== null && cur < lim + offset) {
        return {
          violated: true,
          reason: `${drawnLabel} 早于 ${targetRec.wheelTitle}（${targetLabel}），${constraint.message}`,
        };
      }
      return { violated: false };
    },
  },
  {
    id: 'notEqualToWheel',
    name: '不得与目标转盘重复',
    description: '通用去重约束：抽中与指定前置转盘相同结果时自动重抽',
    check: ({ drawnLabel, records, constraint }) => {
      if (!constraint.targetWheelId) return { violated: false };
      const targetRec = records[constraint.targetWheelId];
      if (!targetRec || targetRec.skipped || targetRec.results.length === 0) {
        return { violated: false };
      }
      if (targetRec.results.some((r) => r.trim() === drawnLabel.trim())) {
        return {
          violated: true,
          reason: `与 ${targetRec.wheelTitle}（${drawnLabel}）重复，${constraint.message}`,
        };
      }
      return { violated: false };
    },
  },
];
