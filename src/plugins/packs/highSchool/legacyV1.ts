import type { WheelDefinition } from '../../../core/types';
import { buildHighSchoolWheels } from './wheels';

const eq10 = (n: number): number[] => Array.from({ length: n }, () => 10);
const V1_TIER_7 = [1, 3, 3, 3, 3, 3, 3];
const V1_REG_750 = [1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1];
const V1_KEY_750 = [3, 4, 5, 6, 7, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const V1_REP_750 = [2, 3, 4, 5, 6, 6, 6, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1];

/** Exact v1.0.0 wheel titles that were normalized to half-width `()` + Pangu spacing in v1.1.0 */
const V1_TITLES: Record<string, string> = {
  height_m: '身高cm(男)',
  height_f: '身高cm（女）',
  weight_m: '体重kg（男）',
  weight_f: '体重kg（女）',
  parent_edu: '父母学历(抽两次，单亲抽一次)',
  emotion_traits: '情绪特点(抽两个)',
  behavior_habits: '行为习惯(抽两个)',
  score_pre_math: '数学分数（选科前）',
  score_pre_chinese: '语文分数（选科前）',
  score_pre_english: '英语分数（选科前）',
  score_pre_physics: '物理分数（选科前）',
  score_pre_chemistry: '化学分数（选科前）',
  score_pre_biology: '生物分数（选科前）',
  score_pre_history: '历史分数（选科前）',
  score_pre_geography: '地理分数（选科前）',
  score_pre_politics: '政治分数（选科前）',
  subject_dir_312: '选科方向（3+1+2）',
  subject_phy_312: '物理方向（3+1+2）',
  subject_his_312: '历史方向（3+1+2）',
  subject_33: '选科方向（3+3）(抽三次)',
  cadre_post: '选为什么班干部（选科后）',
  rep_post: '选为什么课代表(未选科目重抽)',
  wakeup_time: '自己起床时间(晚于到校时间重抽)',
  bed_time: '一般入睡时间(早于放学时间重抽)',
  sports_rank: '获得名次(参加几次转几次)',
  arts_award: '获得奖项(参与文艺活动)',
  punish_reason: '处分原因（受到几次抽几次）',
  score_post_math: '数学分数（选科后）',
  score_post_chinese: '语文分数（选科后）',
  score_post_english: '英语分数（选科后）',
  score_post_physics: '物理原始分数（选科后）',
  score_post_chemistry: '化学原始分数（选科后）',
  score_post_biology: '生物原始分数（选科后）',
  score_post_history: '历史原始分数（选科后）',
  score_post_geography: '地理原始分数（选科后）',
  score_post_politics: '政治原始分数（选科后）',
  g2_peak_key: '高二最高分数(重点学校)',
  g2_peak_reg: '高二最高分数(普通学校)',
  g3_mock1_key: '高三一模分数(重点学校)',
  g3_mock1_reg: '高三一模分数(普通学校)',
  g3_mock2_key: '高三二模分数(重点学校)',
  g3_mock2_reg: '高三二模分数(普通学校)',
  g3_mock3_key: '高三三模分数(重点学校)',
  g3_mock3_reg: '高三三模分数(普通学校)',
  gaokao_key: '高考分数(重点学校)',
  gaokao_reg: '高考分数(普通学校)',
  admit_major_arts: '录取到的专业类别(文)',
  admit_major_sci: '录取到的专业类别(理)',
  repeat_admit_major_arts: '复读后录取专业类别(文)',
  repeat_admit_major_sci: '复读后录取专业类别(理)',
};

/** Exact v1.0.0 full-width parenthesized option labels normalized in v1.1.0 */
const V1_OPTION_LABELS: Record<string, string[]> = {
  economy: [
    'SSS（请输入文本）',
    'S（富甲一方）',
    'A（小有资产）',
    'B（平凡小康）',
    'C（生活拮据）',
    'D（家徒四壁）',
    'E（负债累累）',
  ],
  family_relation: [
    'SSS（神仙家庭）',
    'S（和谐友爱）',
    'A（寻常温馨）',
    'B（小有争执）',
    'C（冷漠疏离）',
    'D（冲突紧张）',
    'E（水火不容）',
  ],
  physique: [
    'SSS（铁人）',
    'S（强壮）',
    'A（健康）',
    'B（偶有小病）',
    'C（弱不禁风）',
    'D（医院常客）',
    'E（病痛缠身）',
  ],
};

const V1_BADGES: Record<string, string> = {
  emotion_traits: '不重复抽2个',
  behavior_habits: '不重复抽2个',
  subject_dir_312: '3+1+2省份',
  subject_33: '3+3省份 · 抽3科',
  best_friend_rel: '需≥1个朋友',
  repeat_admit_major_arts: '复读·偏文',
  repeat_admit_major_sci: '复读·偏理',
};

/** Exact v1.0.0 weight vectors for every wheel recalibrated in v1.1.0 */
const V1_WEIGHTS: Record<string, number[]> = {
  hometown_type: eq10(4),
  height_m: [1, 1, 2, 2, 2, 2, 1],
  height_f: [1, 1, 2, 2, 2, 2, 2],
  weight_m: [1, 2, 2, 2, 2, 2, 1],
  weight_f: [1, 2, 2, 2, 2, 2, 1],
  appearance: V1_TIER_7,
  family_bg: [1, 5, 5, 5, 15, 5],
  parent_edu: eq10(7),
  economy: [1, 3, 3, 3, 3, 3, 2],
  family_relation: V1_TIER_7,
  iq: V1_TIER_7,
  eq: V1_TIER_7,
  memory: V1_TIER_7,
  expression: V1_TIER_7,
  physique: V1_TIER_7,
  middle_school_grade: [1, 2, 3, 3, 3, 3, 3],
  high_school_level: [1, 3, 3, 3, 3],
  school_management: eq10(4),
  home_distance: [1, 3, 4, 4, 3, 3],
  boarding: [1, 2],
  key_class: [1, 5],
  homeroom_teacher: eq10(9),
  is_specialty: [1, 5],
  specialty_type: eq10(6),
  run_cadre_pre: [1, 2],
  run_rep_pre: [1, 2],
  score_pre_math: eq10(10),
  score_pre_chinese: eq10(10),
  score_pre_english: eq10(10),
  score_pre_physics: eq10(7),
  score_pre_chemistry: eq10(7),
  score_pre_biology: eq10(7),
  score_pre_history: eq10(7),
  score_pre_geography: eq10(7),
  score_pre_politics: eq10(7),
  subject_dir_312: [5, 1],
  subject_phy_312: [11, 3, 3, 2, 2, 1],
  subject_his_312: [8, 4, 4, 2, 2, 1],
  subject_33: eq10(6),
  run_cadre_post: [1, 3],
  run_rep_post: [1, 2],
  school_arrive_time: eq10(5),
  wakeup_time: eq10(10),
  school_leave_time: eq10(3),
  bed_time: eq10(9),
  sports_count: eq10(3),
  sports_rank: [1, 1, 1, 2, 2, 3],
  join_arts: [1, 2],
  arts_award: [1, 1, 2, 2, 2, 3],
  friend_count: [1, 2, 2, 2, 1],
  best_friend_rel: eq10(5),
  dated: [1, 5],
  love_outcome: [1, 4],
  teacher_attitude: [2, 3, 3, 1],
  math_problems_per_class: eq10(6),
  math_accuracy: eq10(5),
  three_good: [1, 2],
  punished: [2, 3],
  score_post_math: eq10(10),
  score_post_chinese: eq10(10),
  score_post_english: eq10(10),
  score_post_physics: eq10(7),
  score_post_chemistry: eq10(7),
  score_post_biology: eq10(7),
  score_post_history: eq10(7),
  score_post_geography: eq10(7),
  score_post_politics: eq10(7),
  regret_subject: eq10(2),
  change_subject: [1, 5],
  g2_peak_key: V1_KEY_750,
  g2_peak_reg: V1_REG_750,
  g3_mock1_key: V1_KEY_750,
  g3_mock1_reg: V1_REG_750,
  g3_mock2_key: V1_KEY_750,
  g3_mock2_reg: V1_REG_750,
  g3_mock3_key: V1_KEY_750,
  g3_mock3_reg: V1_REG_750,
  gaokao_key: V1_KEY_750,
  gaokao_reg: V1_REG_750,
  repeat_year: [1, 6],
  repeat_gaokao_score: V1_REP_750,
};

function sameWeights(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > 1e-6) return false;
  }
  return true;
}

const PROVINCE_WHEEL_IDS = new Set([
  'province',
  'admit_province',
  'repeat_admit_province',
]);
const NON_GAOKAO_REGIONS = new Set(['香港', '澳门', '台湾']);

/** Exact v1.1.0–v1.3.0 tight-bell weights relaxed in v1.4.0 for better character-roll fun */
const V11_TIGHT_TIER_WEIGHTS: Record<string, number[]> = {
  appearance: [1, 4, 10, 18, 11, 5, 1],
  economy: [1, 3, 11, 40, 28, 12, 5],
  family_relation: [2, 7, 16, 13, 6, 4, 2],
  iq: [1, 4, 10, 18, 11, 5, 1],
  eq: [1, 4, 10, 18, 11, 5, 1],
  memory: [1, 4, 10, 18, 11, 5, 1],
  expression: [1, 4, 10, 18, 11, 5, 1],
  physique: [1, 6, 19, 14, 6, 3, 1],
};

const V14_TITLES: Record<string, string> = {
  rep_post: '选为什么课代表 (未选科目重抽)',
  wakeup_time: '自己起床时间 (晚于到校时间重抽)',
  bed_time: '一般入睡时间 (早于放学时间重抽)',
};

const V14_BADGES: Record<string, string> = {
  rep_post: '未选科目自动重抽',
  wakeup_time: '晚于到校自动重抽',
  bed_time: '早于放学自动重抽',
};

const V14_CHINESE = [1, 1, 1, 14, 21, 26, 20, 11, 4, 1];
const V14_MATH = [2, 9, 21, 30, 14, 10, 7, 4, 2, 1];
const V14_ENGLISH = [1, 3, 11, 26, 17, 15, 12, 8, 4, 3];
const V14_HARD_PRE = [2, 17, 42, 20, 12, 5, 2];
const V14_HARD_POST = [1, 10, 39, 23, 16, 8, 3];
const V14_SOFT_PRE = [1, 8, 38, 25, 17, 8, 3];
const V14_SOFT_POST = [1, 4, 31, 28, 22, 10, 4];
const V14_REG_750 = [1, 1, 1, 1, 1, 1, 1, 2, 4, 6, 9, 12, 15, 18, 19, 20, 19, 18, 15, 12, 24];
const V14_KEY_750 = [1, 1, 3, 5, 9, 15, 20, 24, 26, 25, 23, 18, 12, 7, 4, 2, 1, 1, 1, 1, 1];
const V14_REP_750 = [1, 1, 1, 2, 4, 6, 9, 13, 17, 19, 21, 21, 21, 18, 15, 11, 8, 5, 3, 2, 2];
const V15_21_REG_750 = [0.1, 0.1, 0.2, 0.4, 0.7, 1.2, 2, 3.3, 5, 7, 10, 12, 15, 18, 19, 20, 19, 18, 15, 12, 22];
const V15_21_KEY_750 = [0.3, 1.3, 4, 6.8, 10.6, 15.5, 20.5, 24.5, 26.5, 25, 22, 17.5, 11.5, 6.5, 3.5, 1.8, 1, 0.5, 0.3, 0.2, 0.2];
const V15_21_REP_750 = [0.2, 0.7, 1.5, 2.8, 4.8, 7, 10, 13.5, 17, 19.5, 21, 21, 20.5, 17.5, 14.5, 10.5, 7.5, 4.8, 2.8, 1.7, 1.2];

const V15_1_MATH = [2.2, 9.5, 22, 30, 14.5, 9.8, 6.5, 3.8, 1.4, 0.3];
const V15_1_ENGLISH = [1.2, 3.8, 12, 26.5, 17.5, 15, 11.5, 7.5, 4.4, 0.6];
const V15_1_WEIGHTS: Record<string, number[]> = {
  score_pre_math: V15_1_MATH,
  score_post_math: V15_1_MATH,
  score_pre_english: V15_1_ENGLISH,
  score_post_english: V15_1_ENGLISH,
};

const SCORE_750_OLD_PRESET_WEIGHTS: Record<string, number[][]> = {
  g2_peak_key: [V1_KEY_750, V14_KEY_750, V15_21_KEY_750],
  g2_peak_reg: [V1_REG_750, V14_REG_750, V15_21_REG_750],
  g3_mock1_key: [V1_KEY_750, V14_KEY_750, V15_21_KEY_750],
  g3_mock1_reg: [V1_REG_750, V14_REG_750, V15_21_REG_750],
  g3_mock2_key: [V1_KEY_750, V14_KEY_750, V15_21_KEY_750],
  g3_mock2_reg: [V1_REG_750, V14_REG_750, V15_21_REG_750],
  g3_mock3_key: [V1_KEY_750, V14_KEY_750, V15_21_KEY_750],
  g3_mock3_reg: [V1_REG_750, V14_REG_750, V15_21_REG_750],
  gaokao_key: [V1_KEY_750, V14_KEY_750, V15_21_KEY_750],
  gaokao_reg: [V1_REG_750, V14_REG_750, V15_21_REG_750],
  repeat_gaokao_score: [V1_REP_750, V14_REP_750, V15_21_REP_750],
};

/** Exact v1.4.0 weights recalibrated in v1.5.0 (realistic ceilings & rare-tail convergence) */
const V14_WEIGHTS: Record<string, number[]> = {
  height_m: [1, 8, 20, 31, 25, 14, 1],
  height_f: [1, 2, 37, 52, 6, 1, 1],
  weight_m: [7, 26, 33, 22, 9, 2, 1],
  weight_f: [3, 28, 43, 20, 4, 1, 1],
  family_bg: [1, 10, 4, 9, 68, 8],
  score_pre_math: V14_MATH,
  score_pre_chinese: V14_CHINESE,
  score_pre_english: V14_ENGLISH,
  score_pre_physics: V14_HARD_PRE,
  score_pre_chemistry: V14_HARD_PRE,
  score_pre_biology: V14_SOFT_PRE,
  score_pre_history: V14_HARD_PRE,
  score_pre_geography: V14_SOFT_PRE,
  score_pre_politics: V14_SOFT_PRE,
  wakeup_time: [1, 1, 1, 2, 3, 7, 10, 12, 9, 4],
  bed_time: [2, 5, 12, 13, 9, 4, 2, 2, 1],
  love_count: [5, 3, 2, 1, 1],
  punish_count: [3, 2, 1],
  score_post_math: V14_MATH,
  score_post_chinese: V14_CHINESE,
  score_post_english: V14_ENGLISH,
  score_post_physics: V14_HARD_POST,
  score_post_chemistry: V14_HARD_POST,
  score_post_biology: V14_SOFT_POST,
  score_post_history: V14_HARD_POST,
  score_post_geography: V14_SOFT_POST,
  score_post_politics: V14_SOFT_POST,
  g2_peak_key: V14_KEY_750,
  g2_peak_reg: V14_REG_750,
  g3_mock1_key: V14_KEY_750,
  g3_mock1_reg: V14_REG_750,
  g3_mock2_key: V14_KEY_750,
  g3_mock2_reg: V14_REG_750,
  g3_mock3_key: V14_KEY_750,
  g3_mock3_reg: V14_REG_750,
  gaokao_key: V14_KEY_750,
  gaokao_reg: V14_REG_750,
  repeat_gaokao_score: V14_REP_750,
};

/**
 * Lossless migration from v1.0.0 / v1.1.0 (or unversioned cache) to v1.2.0:
 * - v1.0.0 -> v1.1.0: updates untouched titles, option labels, badges, and weights.
 * - v1.1.0 -> v1.2.0: removes non-Gaokao regions (香港/澳门/台湾) from the 3 province wheels.
 * - Leaves all user-customized titles, options, weights, and custom wheels untouched.
 */
export function migrateHighSchoolWheelsV1(
  saved: WheelDefinition[],
  fromVersion: string | null = null
): WheelDefinition[] {
  const freshMap = new Map<string, WheelDefinition>();
  for (const fw of buildHighSchoolWheels()) {
    freshMap.set(fw.id, fw);
  }

  const runV1ToV11 = fromVersion === null || fromVersion === '1.0.0';

  return saved.map((w) => {
    const fresh = freshMap.get(w.id);
    if (!fresh) return w;

    let cur = w;

    if (runV1ToV11) {
      const oldTitle = V1_TITLES[cur.id];
      const nextTitle = oldTitle && cur.title === oldTitle ? fresh.title : cur.title;

      const oldBadge = V1_BADGES[cur.id];
      const nextRule =
        oldBadge && cur.rule?.badge === oldBadge
          ? { ...cur.rule, badge: fresh.rule?.badge }
          : cur.rule;

      const oldLabels = V1_OPTION_LABELS[cur.id];
      const oldWeights = V1_WEIGHTS[cur.id];
      const canSyncWeights =
        Boolean(oldWeights) &&
        cur.options.length === fresh.options.length &&
        sameWeights(
          cur.options.map((o) => o.weight),
          oldWeights!
        );

      let optionsChanged = false;
      const nextOptions = cur.options.map((opt, idx) => {
        const fOpt = fresh.options[idx];
        if (!fOpt) return opt;
        const nextLabel =
          oldLabels && opt.label === oldLabels[idx] ? fOpt.label : opt.label;
        const nextWeight = canSyncWeights ? fOpt.weight : opt.weight;
        if (nextLabel !== opt.label || nextWeight !== opt.weight) {
          optionsChanged = true;
          return { ...opt, label: nextLabel, weight: nextWeight };
        }
        return opt;
      });

      const nextWeightNote =
        canSyncWeights || (!oldWeights && fresh.weightNote)
          ? fresh.weightNote
          : cur.weightNote;

      if (
        nextTitle !== cur.title ||
        nextRule !== cur.rule ||
        optionsChanged ||
        nextWeightNote !== cur.weightNote
      ) {
        cur = {
          ...cur,
          title: nextTitle,
          rule: nextRule,
          options: optionsChanged ? nextOptions : cur.options,
          weightNote: nextWeightNote,
        };
      }
    }

    // v1.1.0 -> v1.2.0: drop 香港 / 澳门 / 台湾 from the 3 province wheels
    if (PROVINCE_WHEEL_IDS.has(cur.id)) {
      const filtered = cur.options.filter((o) => !NON_GAOKAO_REGIONS.has(o.label.trim()));
      if (filtered.length !== cur.options.length) {
        cur = {
          ...cur,
          options: filtered,
          weightNote: fresh.weightNote,
        };
      }
    }

    // v1.2.0 -> v1.3.0: add skip conditions on family_relation (孤儿) & math_accuracy (0 道题)
    if (
      (cur.id === 'family_relation' || cur.id === 'math_accuracy') &&
      (!cur.rule?.conditions || cur.rule.conditions.length === 0) &&
      fresh.rule?.conditions
    ) {
      cur = {
        ...cur,
        rule: { ...(cur.rule || {}), conditions: fresh.rule.conditions },
      };
    }

    // v1.3.0 -> v1.4.0: restore video weights on talents & light bell on appearance/economy/family_relation
    const prevTight = V11_TIGHT_TIER_WEIGHTS[cur.id];
    if (
      prevTight &&
      cur.options.length === fresh.options.length &&
      sameWeights(
        cur.options.map((o) => o.weight),
        prevTight
      )
    ) {
      cur = {
        ...cur,
        options: cur.options.map((opt, idx) => ({ ...opt, weight: fresh.options[idx].weight })),
        weightNote: fresh.weightNote,
      };
    }

    // v1.4.0 -> v1.5.0: tighten subject score ceilings (esp. Chinese & humanities raw scores) and rare tails
    const prevV14 = V14_WEIGHTS[cur.id];
    if (
      prevV14 &&
      cur.options.length === fresh.options.length &&
      sameWeights(
        cur.options.map((o) => o.weight),
        prevV14
      )
    ) {
      cur = {
        ...cur,
        options: cur.options.map((opt, idx) => ({ ...opt, weight: fresh.options[idx].weight })),
        weightNote: fresh.weightNote,
      };
    }

    // v1.5.0/v1.5.1 -> v1.5.2: restore realistic long upper tails on Math & English (140+ more common than Chinese)
    const prevV151 = V15_1_WEIGHTS[cur.id];
    if (
      prevV151 &&
      cur.options.length === fresh.options.length &&
      sameWeights(
        cur.options.map((o) => o.weight),
        prevV151
      )
    ) {
      cur = {
        ...cur,
        options: cur.options.map((opt, idx) => ({ ...opt, weight: fresh.options[idx].weight })),
        weightNote: fresh.weightNote,
      };
    }

    // v1.4.0 -> v1.5.1: upgrade untouched 21-bin 750-pt wheels (700以上..300以下) to 23-bin (700+/700/690/680..300以下)
    const old750List = SCORE_750_OLD_PRESET_WEIGHTS[cur.id];
    if (
      old750List &&
      cur.options.length === 21 &&
      cur.options[0]?.label.trim() === '700以上' &&
      old750List.some((wVec) =>
        sameWeights(
          cur.options.map((o) => o.weight),
          wVec
        )
      )
    ) {
      cur = {
        ...cur,
        options: fresh.options.map((o) => ({ ...o })),
        weightNote: fresh.weightNote,
      };
    }

    // v1.4.0 -> v1.5.0: update titles & badges for wheels now pre-filtered via dynamic linkage
    const prevV14Title = V14_TITLES[cur.id];
    const prevV14Badge = V14_BADGES[cur.id];
    const nextTitleV15 =
      prevV14Title && cur.title === prevV14Title ? fresh.title : cur.title;
    const nextRuleV15 =
      prevV14Badge && cur.rule?.badge === prevV14Badge
        ? { ...cur.rule, badge: fresh.rule?.badge }
        : cur.rule;
    if (nextTitleV15 !== cur.title || nextRuleV15 !== cur.rule) {
      cur = {
        ...cur,
        title: nextTitleV15,
        rule: nextRuleV15,
        weightNote: fresh.weightNote ?? cur.weightNote,
      };
    }

    return cur;
  });
}
