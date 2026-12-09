import type {
  ConstraintPlugin,
  RuleEvaluatorPlugin,
  SpinRecord,
} from '../../../core/types';

export type ElectiveCode = '物' | '化' | '生' | '史' | '地' | '政';

const ALL_CODES: ElectiveCode[] = ['物', '化', '生', '史', '地', '政'];

const FULL_TO_CODE: Record<string, ElectiveCode> = {
  物理: '物',
  化学: '化',
  生物: '生',
  历史: '史',
  地理: '地',
  政治: '政',
};

const CODE_TO_FULL: Record<ElectiveCode, string> = {
  物: '物理',
  化: '化学',
  生: '生物',
  史: '历史',
  地: '地理',
  政: '政治',
};

/**
 * Resolve chosen elective short codes from 3+1+2 or 3+3 wheel records.
 * Matches exact full subject names first so "生物" never triggers single-char "物" (物理).
 */
export function getChosenElectives(
  records: Record<string, SpinRecord>
): Set<ElectiveCode> | null {
  const candidates = [
    records.subject_phy_312,
    records.subject_his_312,
    records.subject_33,
  ].filter((r): r is SpinRecord => Boolean(r && !r.skipped && r.results.length > 0));

  if (candidates.length === 0) return null;
  const set = new Set<ElectiveCode>();
  for (const rec of candidates) {
    for (const raw of rec.results) {
      const item = raw.trim();
      if (!item) continue;
      if (FULL_TO_CODE[item]) {
        set.add(FULL_TO_CODE[item]);
        continue;
      }
      let remainder = item;
      for (const [full, code] of Object.entries(FULL_TO_CODE)) {
        if (remainder.includes(full)) {
          set.add(code);
          remainder = remainder.split(full).join('');
        }
      }
      for (const code of ALL_CODES) {
        if (remainder.includes(code)) set.add(code);
      }
    }
  }
  return set.size > 0 ? set : null;
}

export function getStudentTrack(
  records: Record<string, SpinRecord>
): 'science' | 'arts' | null {
  const dir = records.subject_dir_312;
  if (dir && !dir.skipped && dir.results.length > 0) {
    return dir.results[0].includes('历史') ? 'arts' : 'science';
  }
  const chosen = getChosenElectives(records);
  if (!chosen) return null;
  return chosen.has('物') ? 'science' : 'arts';
}

export const HIGH_SCHOOL_RULE_EVALUATORS: RuleEvaluatorPlugin[] = [
  {
    id: 'hs:requiresSubject',
    name: '高中选修科目匹配',
    description: '仅在学生选修了指定副科（物/化/生/史/地/政）时执行该转盘',
    evaluate: ({ records, params }) => {
      const code = params?.subject as ElectiveCode | undefined;
      if (!code || !CODE_TO_FULL[code]) return { status: 'ready' };
      const chosen = getChosenElectives(records);
      if (!chosen) return { status: 'waiting', reason: '等待选科结果' };
      if (!chosen.has(code)) {
        return {
          status: 'skipped',
          reason: `未选修「${CODE_TO_FULL[code]}」，已跳过`,
        };
      }
      return { status: 'ready' };
    },
  },
  {
    id: 'hs:requiresTrack',
    name: '高中选科文理分流',
    description: '按物理/偏理或历史/偏文方向自动匹配专业类别转盘',
    evaluate: ({ records, params }) => {
      const required = params?.track as 'science' | 'arts' | undefined;
      if (!required) return { status: 'ready' };
      const track = getStudentTrack(records);
      if (!track) return { status: 'waiting', reason: '等待选科方向' };
      if (track !== required) {
        return {
          status: 'skipped',
          reason:
            required === 'science'
              ? '历史/偏文方向，跳过理科专业'
              : '物理/偏理方向，跳过文科专业',
        };
      }
      return { status: 'ready' };
    },
  },
];

export const HIGH_SCHOOL_CONSTRAINTS: ConstraintPlugin[] = [
  {
    id: 'hs:mustBeSelectedSubject',
    name: '必须为已选科目',
    description: '选科后课代表若抽到未选修副科，自动触发重抽',
    check: ({ drawnLabel, records, constraint }) => {
      const core = ['语文', '数学', '英语'];
      if (core.includes(drawnLabel.trim())) return { violated: false };
      const chosen = getChosenElectives(records);
      if (!chosen) return { violated: false };
      const code = FULL_TO_CODE[drawnLabel.trim()];
      if (code && !chosen.has(code)) {
        const listStr = Array.from(chosen)
          .map((k) => CODE_TO_FULL[k])
          .join('/');
        return {
          violated: true,
          reason: `「${drawnLabel}」不在已选副科（${listStr}）中，${constraint.message}`,
        };
      }
      return { violated: false };
    },
  },
];
