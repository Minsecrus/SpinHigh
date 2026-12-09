import type {
  DynamicWeightResult,
  SpinRecord,
  WheelDefinition,
  WheelOption,
} from '../../../core/types';
import { parseNumericLabel } from '../../../core/weights';
import { getChosenElectives, getStudentTrack, type ElectiveCode } from './rules';

function erf(x: number): number {
  const s = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
    Math.exp(-ax * ax);
  return s * (1 - poly);
}

function normalCdf(x: number, mean: number, sd: number): number {
  return 0.5 * (1 + erf((x - mean) / (sd * Math.SQRT2)));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function firstResult(records: Record<string, SpinRecord>, id: string): string | null {
  const rec = records[id];
  if (!rec || rec.skipped || rec.results.length === 0) return null;
  return rec.results[0].trim() || null;
}

function roundWeight(w: number): number {
  return Math.max(0.1, Math.round(w * 10) / 10);
}

/**
 * Blend a target probability distribution with the wheel's existing base weights so:
 * 1. Stored user base weights remain untouched and still influence the result.
 * 2. Every option retains a small drawable floor (long-tail comebacks / easter eggs stay possible).
 */
function blendWeights(
  options: WheelOption[],
  targetProbs: number[],
  mix: number,
  minFloorProb = 0.004
): WheelOption[] {
  if (options.length === 0 || options.length !== targetProbs.length) return options;
  const safeBase = options.map((o) =>
    Number.isFinite(o.weight) && o.weight > 0 ? o.weight : 0.001
  );
  const baseSum = safeBase.reduce((a, b) => a + b, 0);
  const targetSum = targetProbs.reduce((a, b) => a + Math.max(0, b), 0);
  if (baseSum <= 0 || targetSum <= 0) return options;

  const mixed = options.map((_, i) => {
    const bp = safeBase[i] / baseSum;
    const tp = Math.max(0, targetProbs[i]) / targetSum;
    return Math.max(minFloorProb, (1 - mix) * bp + mix * tp);
  });
  const mixedSum = mixed.reduce((a, b) => a + b, 0);
  const scale = Math.max(baseSum, options.length * 4);

  return options.map((opt, i) => ({
    ...opt,
    weight: roundWeight((mixed[i] / mixedSum) * scale),
  }));
}

/** Compute exact normal (or log-normal) bin probabilities across arbitrary uneven bin edges */
function cdfBinProbs(
  edges: number[],
  mean: number,
  sd: number,
  opts?: { logNormal?: boolean; descending?: boolean }
): number[] {
  const cdf = (v: number) =>
    opts?.logNormal ? normalCdf(Math.log(Math.max(1e-6, v)), mean, sd) : normalCdf(v, mean, sd);
  const probs: number[] = [];
  for (let i = 0; i <= edges.length; i++) {
    const lo = i === 0 ? 0 : cdf(edges[i - 1]);
    const hi = i === edges.length ? 1 : cdf(edges[i]);
    probs.push(Math.max(0, hi - lo));
  }
  return opts?.descending ? probs.reverse() : probs;
}

/** Generic label-based fallback when user changed option count on a numeric score wheel */
function blendByParsedLabel(
  options: WheelOption[],
  maxScore: number,
  target: number,
  sd: number,
  mix: number,
  minFloorProb = 0.004
): WheelOption[] | null {
  const vals = options.map((o) => parseNumericLabel(o.label, maxScore));
  if (vals.filter((v) => v !== null).length < Math.ceil(options.length * 0.7)) {
    return null;
  }
  const probs = vals.map((v) => {
    if (v === null) return 0.05;
    const z = (v - target) / sd;
    return Math.exp(-0.5 * z * z);
  });
  return blendWeights(options, probs, mix, minFloorProb);
}

// ===== Shared bin edge definitions (matching wheels.ts exact bucket widths) =====
const WEIGHT_M_EDGES = [50, 60, 70, 80, 90, 100];
const WEIGHT_F_EDGES = [40, 50, 60, 70, 80, 90];
const SCORE_150_EDGES = [30, 50, 70, 90, 100, 110, 120, 130, 140];
const SCORE_100_EDGES = [20, 40, 60, 70, 80, 90];
const SCORE_750_EDGES = [
  310, 330, 350, 370, 390, 410, 430, 450, 470, 490,
  510, 530, 550, 570, 590, 610, 630, 650, 670, 690,
];
// math_accuracy options are descending: ['100%', '80%', '50%', '20%', '0%']
const ACCURACY_EDGES = [10, 35, 65, 90];

const HEIGHT_M_MID: Record<string, number> = {
  '155以下': 152,
  '155-165': 160,
  '165-170': 167.5,
  '170-175': 172.5,
  '175-180': 177.5,
  '180-190': 184,
  '190以上': 193,
};

const HEIGHT_F_MID: Record<string, number> = {
  '140以下': 138,
  '140-150': 146,
  '150-160': 155.5,
  '160-170': 164.5,
  '170-180': 174,
  '180-190': 183,
  '190以上': 192,
};

/** Direct-administered municipalities have no "普通地级市" */
const MUNICIPALITIES_TIER1 = new Set(['北京', '上海', '天津']);

/** Mainland 31 Gaokao provinces (used to leave custom user-added options untouched) */
const MAINLAND_PROVINCES_31 = new Set([
  '北京', '天津', '上海', '重庆', '河北', '山西', '辽宁', '吉林', '黑龙江',
  '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南',
  '广东', '广西', '海南', '四川', '贵州', '云南', '陕西', '甘肃', '青海',
  '内蒙古', '宁夏', '新疆', '西藏',
]);

/** 700+ tier: 清北 / 华五 & ultra-top experimental programs */
const ADMIT_700_SCI: Record<string, number> = {
  北京: 58, 上海: 21, 浙江: 7.5, 安徽: 5.5, 江苏: 4.5, 广东: 2, 湖北: 1.5,
};
const ADMIT_700_ARTS: Record<string, number> = {
  北京: 60, 上海: 22, 江苏: 6, 浙江: 5.5, 湖北: 3, 广东: 2, 福建: 1.5,
};

/** 680 tier (670–689): C9 / 华五 / 航开济 & top 985 provinces */
const ADMIT_680_SCI: Record<string, number> = {
  北京: 34, 上海: 20, 浙江: 11, 江苏: 9.5, 安徽: 6, 湖北: 5, 广东: 4.5,
  陕西: 2.8, 天津: 2, 黑龙江: 1.8, 四川: 1.4, 湖南: 1.2, 福建: 0.8,
};
const ADMIT_680_ARTS: Record<string, number> = {
  北京: 37, 上海: 21, 江苏: 10, 浙江: 9, 湖北: 6, 广东: 5.5,
  天津: 3, 四川: 2.5, 福建: 2.5, 山东: 2, 陕西: 1.5,
};

/** 660 tier (650–669): all 18 provinces hosting Project 985 universities (39 total) */
const ADMIT_660_SCI: Record<string, number> = {
  北京: 21, 上海: 13, 江苏: 9.5, 湖北: 8, 广东: 8, 浙江: 7, 陕西: 6,
  四川: 5.5, 天津: 4.5, 安徽: 3.5, 湖南: 3.5, 黑龙江: 3, 福建: 2.5,
  山东: 2.5, 辽宁: 1.5, 重庆: 1.2, 吉林: 1, 甘肃: 0.8,
};
const ADMIT_660_ARTS: Record<string, number> = {
  北京: 24, 上海: 15, 江苏: 10, 湖北: 8.5, 广东: 8.5, 浙江: 7, 四川: 5.5,
  天津: 5, 福建: 4.5, 山东: 3.5, 湖南: 3, 陕西: 2.5, 重庆: 1.5,
  吉林: 1.2, 辽宁: 1, 甘肃: 0.8, 黑龙江: 0.5, 安徽: 0.5,
};

/** 600–649 tier: Project 985 / 211 / Double First-Class distribution across all 31 provinces */
const ADMIT_211_ALL: Record<string, number> = {
  北京: 14, 江苏: 11, 上海: 9, 湖北: 8, 广东: 7, 陕西: 6, 四川: 5.5,
  浙江: 4.5, 湖南: 4.5, 山东: 4.5, 天津: 4, 辽宁: 3.5, 重庆: 3.5,
  福建: 3, 安徽: 3, 吉林: 2.5, 黑龙江: 2.5, 河南: 2, 河北: 1.5,
  江西: 1.5, 山西: 1.2, 云南: 1.2, 甘肃: 1.2, 广西: 1, 海南: 0.9,
  贵州: 0.8, 内蒙古: 0.7, 新疆: 0.6, 宁夏: 0.3, 青海: 0.2, 西藏: 0.15,
};

/** <600 tier: broader provincial higher-ed seat supply & destination popularity */
const ADMIT_GENERAL_ALL: Record<string, number> = {
  江苏: 8.5, 广东: 8, 湖北: 7, 山东: 7, 四川: 6.5, 河南: 6, 陕西: 5.5,
  浙江: 5.5, 湖南: 5, 北京: 4.5, 上海: 4, 河北: 4, 辽宁: 4, 安徽: 4,
  福建: 3.8, 重庆: 3.5, 江西: 3.5, 天津: 3, 吉林: 2.8, 黑龙江: 2.8,
  广西: 2.5, 山西: 2.5, 云南: 2.3, 贵州: 2, 甘肃: 1.6, 内蒙古: 1.4,
  新疆: 1.2, 海南: 1.1, 宁夏: 0.6, 青海: 0.4, 西藏: 0.3,
};

function resolveAdmitProvinceWeights(
  options: WheelOption[],
  records: Record<string, SpinRecord>,
  scoreIds: string[]
): DynamicWeightResult | null {
  const score = getStageScore(records, scoreIds);
  if (score === null) return null;

  const isArts = getStudentTrack(records) === 'arts';
  const home = firstResult(records, 'province');

  let tierMap: Record<string, number>;
  let hardFilter = false;
  let homeMult = 1;
  let homeShare = 0;

  if (score >= 690) {
    tierMap = isArts ? ADMIT_700_ARTS : ADMIT_700_SCI;
    hardFilter = true;
    homeMult = 1.35;
  } else if (score >= 670) {
    tierMap = isArts ? ADMIT_680_ARTS : ADMIT_680_SCI;
    hardFilter = true;
    homeMult = 1.5;
  } else if (score >= 650) {
    tierMap = isArts ? ADMIT_660_ARTS : ADMIT_660_SCI;
    hardFilter = true;
    homeMult = 1.8;
  } else if (score >= 600) {
    tierMap = ADMIT_211_ALL;
    homeMult = score >= 640 ? 2.4 : 3.2;
  } else {
    tierMap = ADMIT_GENERAL_ALL;
    homeShare = score >= 560 ? 0.28 : score >= 460 ? 0.38 : 0.5;
  }

  const kept = hardFilter
    ? options.filter((o) => {
        const lbl = o.label.trim();
        return !MAINLAND_PROVINCES_31.has(lbl) || (tierMap[lbl] ?? 0) > 0;
      })
    : options;
  if (kept.length === 0) return null;

  const knownVals = kept
    .map((o) => tierMap[o.label.trim()])
    .filter((v): v is number => v !== undefined && v > 0);
  const customFallback =
    knownVals.length > 0 ? knownVals.reduce((a, b) => a + b, 0) / knownVals.length : 1;

  const probs = kept.map((o) => {
    const lbl = o.label.trim();
    const base = tierMap[lbl] ?? (MAINLAND_PROVINCES_31.has(lbl) ? 0.15 : customFallback);
    return home && lbl === home ? base * homeMult : base;
  });

  if (home && homeShare > 0) {
    const homeIdx = kept.findIndex((o) => o.label.trim() === home);
    const total = probs.reduce((a, b) => a + b, 0);
    if (homeIdx >= 0 && total > 0) {
      const other = total - probs[homeIdx];
      if (other > 0 && probs[homeIdx] / total < homeShare) {
        probs[homeIdx] = (other * homeShare) / (1 - homeShare);
      }
    }
  }

  const floor = hardFilter ? 0.004 : 0.001;
  return {
    options: blendWeights(kept, probs, 0.96, floor),
  };
}

/** Symmetric antonym pairs blocked across multi-draws on emotion_traits & behavior_habits */
const EMOTION_ANTONYMS: Array<[string, string]> = [
  ['乐观', '悲观'],
  ['松弛', '紧绷'],
  ['元气', '抑郁'],
  ['元气', '麻木'],
  ['元气', '面无表情'],
];

const HABIT_ANTONYMS: Array<[string, string]> = [
  ['爱摆烂', '卷王'],
  ['摸鱼', '劳模'],
  ['急性子', '慢半拍'],
  ['老好人', '杠精'],
  ['怕麻烦', '爱操心'],
];

function collectAntonyms(
  picks: string[] | undefined,
  pairs: Array<[string, string]>
): string[] {
  if (!picks || picks.length === 0) return [];
  const pickedSet = new Set(picks.map((s) => s.trim()));
  const blocked = new Set<string>();
  for (const [a, b] of pairs) {
    if (pickedSet.has(a)) blocked.add(b);
    if (pickedSet.has(b)) blocked.add(a);
  }
  return Array.from(blocked);
}

/** School management -> arrival ['6:00','6:20','6:40','7:00','7:20'] */
const MGMT_TO_ARRIVE: Record<string, number[]> = {
  自由轻松: [1, 3, 12, 34, 50],
  松紧有度: [3, 9, 24, 38, 26],
  纪律严苛: [10, 22, 32, 26, 10],
  衡水模式: [34, 36, 20, 8, 2],
};

/** School management -> leave ['21:30','22:00','22:30'] */
const MGMT_TO_LEAVE: Record<string, number[]> = {
  自由轻松: [68, 27, 5],
  松紧有度: [40, 48, 12],
  纪律严苛: [18, 56, 26],
  衡水模式: [5, 42, 53],
};

function parseClockMinutes(label: string, lateNightWrap = false): number | null {
  const m = label.trim().match(/^(\d{1,2})\s*[:：]\s*(\d{2})$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (lateNightWrap && h < 12) h += 24;
  return h * 60 + min;
}

const ARTS_SPECIALTIES = new Set(['音乐', '舞蹈', '播音主持']);

/** Middle school tier -> [省重点, 市重点, 次级, 一般, 差点没考上] (marginal preserves ~10/22/24/30/14) */
const MIDDLE_TO_HIGH_PROBS: Record<string, number[]> = {
  SSS: [52, 32, 10, 4, 2],
  S: [32, 38, 18, 9, 3],
  A: [16, 34, 28, 17, 5],
  B: [5, 20, 30, 34, 11],
  C: [2, 10, 22, 42, 24],
  D: [1, 4, 14, 41, 40],
  E: [1, 2, 8, 34, 55],
};

/** Home distance -> [住校, 走读] (marginal preserves ~55% boarding) */
const DISTANCE_TO_BOARDING: Record<string, [number, number]> = {
  '不到100m': [10, 90],
  '1km以内': [18, 82],
  '1-3km': [35, 65],
  '3-10km': [60, 40],
  '10-30km': [86, 14],
  '30km以外': [95, 5],
};

/** Zero-mean latent z-offsets calibrated against calibrated school/class marginals */
const SCHOOL_Z: Record<string, number> = {
  省级重点: 0.75,
  市级重点: 0.35,
  次级水平: 0.0,
  一般水平: -0.28,
  差点没考上: -0.68,
};

const SCHOOL_750_BASE: Record<string, number> = {
  省级重点: 565,
  市级重点: 520,
  次级水平: 435,
  一般水平: 395,
  差点没考上: 350,
};

const SUBJECT_PRE_SPEC: Record<
  string,
  { max: 150 | 100; mu: number; shiftScale: number; condSd: number }
> = {
  score_pre_chinese: { max: 150, mu: 105, shiftScale: 10, condSd: 13 },
  score_pre_math: { max: 150, mu: 82, shiftScale: 19, condSd: 21 },
  score_pre_english: { max: 150, mu: 96, shiftScale: 17, condSd: 19 },
  score_pre_physics: { max: 100, mu: 55, shiftScale: 12, condSd: 14 },
  score_pre_chemistry: { max: 100, mu: 55, shiftScale: 12, condSd: 14 },
  score_pre_history: { max: 100, mu: 55, shiftScale: 12, condSd: 14 },
  score_pre_biology: { max: 100, mu: 61, shiftScale: 10, condSd: 13 },
  score_pre_geography: { max: 100, mu: 61, shiftScale: 10, condSd: 13 },
  score_pre_politics: { max: 100, mu: 61, shiftScale: 10, condSd: 13 },
};

const SUBJECT_POST_SPEC: Record<
  string,
  { preId: string; max: 150 | 100; baseMu: number; drift: number; sd: number; name: string }
> = {
  score_post_chinese: { preId: 'score_pre_chinese', max: 150, baseMu: 105, drift: 0, sd: 10, name: '语文' },
  score_post_math: { preId: 'score_pre_math', max: 150, baseMu: 82, drift: 0, sd: 15, name: '数学' },
  score_post_english: { preId: 'score_pre_english', max: 150, baseMu: 96, drift: 0, sd: 13, name: '英语' },
  score_post_physics: { preId: 'score_pre_physics', max: 100, baseMu: 60, drift: 4, sd: 11, name: '物理' },
  score_post_chemistry: { preId: 'score_pre_chemistry', max: 100, baseMu: 60, drift: 4, sd: 11, name: '化学' },
  score_post_history: { preId: 'score_pre_history', max: 100, baseMu: 60, drift: 4, sd: 11, name: '历史' },
  score_post_biology: { preId: 'score_pre_biology', max: 100, baseMu: 65, drift: 3, sd: 10, name: '生物' },
  score_post_geography: { preId: 'score_pre_geography', max: 100, baseMu: 65, drift: 3, sd: 10, name: '地理' },
  score_post_politics: { preId: 'score_pre_politics', max: 100, baseMu: 65, drift: 3, sd: 10, name: '政治' },
};

const CODE_TO_POST_ID: Record<ElectiveCode, string> = {
  物: 'score_post_physics',
  化: 'score_post_chemistry',
  生: 'score_post_biology',
  史: 'score_post_history',
  地: 'score_post_geography',
  政: 'score_post_politics',
};

function getSchool750Baseline(records: Record<string, SpinRecord>, isKey: boolean): number {
  const school = firstResult(records, 'high_school_level');
  const keyClass = firstResult(records, 'key_class');
  let base: number =
    (school !== null ? SCHOOL_750_BASE[school] : undefined) ?? (isKey ? 535 : 400);
  if (keyClass === '是') base += 22;
  else if (keyClass === '否') base -= 6;
  return base;
}

function estimatePostSixTotal(records: Record<string, SpinRecord>): number | null {
  const mainIds = ['score_post_chinese', 'score_post_math', 'score_post_english'];
  const chosen = getChosenElectives(records);
  const elecIds = chosen
    ? Array.from(chosen).map((c) => CODE_TO_POST_ID[c])
    : Object.values(CODE_TO_POST_ID).filter((id) => firstResult(records, id) !== null).slice(0, 3);

  let sum = 0;
  let maxSum = 0;
  let gradedCount = 0;

  for (const id of mainIds) {
    const lbl = firstResult(records, id);
    const v = lbl ? parseNumericLabel(lbl, 150) : null;
    if (v !== null) {
      sum += v;
      maxSum += 150;
    }
  }
  for (const id of elecIds) {
    const lbl = firstResult(records, id);
    const v = lbl ? parseNumericLabel(lbl, 100) : null;
    if (v !== null) {
      // Gentle 等级赋分 adjustment on raw re-selected elective scores
      const isPrimary = id === 'score_post_physics' || id === 'score_post_history';
      const lifted = !isPrimary && gradedCount < 2 ? clamp(v * 0.92 + 6, 30, 99) : v;
      if (!isPrimary) gradedCount++;
      sum += lifted;
      maxSum += 100;
    }
  }

  if (maxSum < 300) return null;
  return clamp((sum / maxSum) * 750, 260, 720);
}

function getStageScore(records: Record<string, SpinRecord>, ids: string[]): number | null {
  for (const id of ids) {
    const lbl = firstResult(records, id);
    if (lbl) {
      const v = parseNumericLabel(lbl, 750);
      if (v !== null) return v;
    }
  }
  return null;
}

function reweight750(
  options: WheelOption[],
  target: number,
  sd: number,
  mix: number,
  minFloorProb = 0.003
): WheelOption[] | null {
  if (options.length === SCORE_750_EDGES.length + 1) {
    const probs = cdfBinProbs(SCORE_750_EDGES, target, sd, { descending: true });
    return blendWeights(options, probs, mix, minFloorProb);
  }
  return blendByParsedLabel(options, 750, target, sd, mix, minFloorProb);
}

/** Diminish upward exam gain near the 750 ceiling so top scores stay realistic */
function taperStageGain(prev: number, baseGain: number): number {
  if (baseGain <= 0) return baseGain;
  if (prev >= 680) return Math.round(baseGain * 0.2);
  if (prev >= 640) return Math.round(baseGain * 0.45);
  if (prev >= 600) return Math.round(baseGain * 0.7);
  if (prev >= 560) return Math.round(baseGain * 0.85);
  return baseGain;
}

/**
 * Option B soft weight linkage for the high-school pack:
 * - Score chain: school/key_class -> pre-selection subjects -> post-selection subjects
 *   -> g2_peak -> mock1 -> mock2 -> mock3 -> gaokao -> repeat_year & repeat_gaokao_score
 * - Commonsense links: height -> weight (BMI), middle_school_grade -> high_school_level,
 *   home_distance -> boarding, math score -> math_accuracy.
 * Pure, non-destructive, zero self-loops, preserves user base weights & long-tail surprises.
 */
export function resolveHighSchoolDynamicWeights({
  wheel,
  records,
  currentPicks,
}: {
  wheel: WheelDefinition;
  records: Record<string, SpinRecord>;
  currentPicks?: string[];
}): DynamicWeightResult | null {
  const { id, options } = wheel;
  if (options.length < 2) return null;

  // 0a. Direct-administered municipalities -> Hometown type (exclude 普通地级市)
  if (id === 'hometown_type') {
    const prov = firstResult(records, 'province');
    if (prov && (MUNICIPALITIES_TIER1.has(prov) || prov === '重庆')) {
      const kept = options.filter((o) => o.label.trim() !== '普通地级市');
      if (kept.length > 0 && kept.length < options.length) {
        const weightByLbl: Record<string, number> =
          prov === '重庆'
            ? { 省会城市: 44, 县城城区: 28, 乡镇农村: 28 }
            : { 省会城市: 78, 县城城区: 14, 乡镇农村: 8 };
        const probs = kept.map((o) => weightByLbl[o.label.trim()] ?? 10);
        return {
          options: blendWeights(kept, probs, 0.9, 0.04),
        };
      }
    }
    return null;
  }

  // 0b. Multi-draw antonym mutual exclusion (emotion_traits & behavior_habits)
  if (id === 'emotion_traits') {
    const excluded = collectAntonyms(currentPicks, EMOTION_ANTONYMS);
    return excluded.length > 0 ? { options, excludeLabels: excluded } : null;
  }
  if (id === 'behavior_habits') {
    const excluded = collectAntonyms(currentPicks, HABIT_ANTONYMS);
    return excluded.length > 0 ? { options, excludeLabels: excluded } : null;
  }

  // 0c. Punishment reason exclusions: day student != dorm violation, never dated != puppy love
  if (id === 'punish_reason') {
    const blocked = new Set<string>();
    if (firstResult(records, 'boarding') === '否') {
      blocked.add('宿舍夜聊违规');
    }
    if (firstResult(records, 'dated') === '否') {
      blocked.add('早恋被抓');
    }
    if (blocked.size > 0) {
      const kept = options.filter((o) => !blocked.has(o.label.trim()));
      if (kept.length > 0 && kept.length < options.length) {
        return { options: kept };
      }
    }
    return null;
  }

  // 0d. School management -> arrival & leave times (+ gentle wakeup/bedtime alignment)
  if (id === 'school_arrive_time' && options.length === 5) {
    const mgmt = firstResult(records, 'school_management');
    const probs = mgmt ? MGMT_TO_ARRIVE[mgmt] : undefined;
    if (!probs) return null;
    return {
      options: blendWeights(options, probs, 0.85, 0.015),
    };
  }
  if (id === 'school_leave_time' && options.length === 3) {
    const mgmt = firstResult(records, 'school_management');
    const probs = mgmt ? MGMT_TO_LEAVE[mgmt] : undefined;
    if (!probs) return null;
    return {
      options: blendWeights(options, probs, 0.85, 0.03),
    };
  }
  if (id === 'wakeup_time') {
    const arr = firstResult(records, 'school_arrive_time');
    const arrMin = arr ? parseClockMinutes(arr) : null;
    if (arrMin !== null) {
      const target = arrMin - 35;
      const probs = options.map((o) => {
        const m = parseClockMinutes(o.label);
        if (m === null) return 0.05;
        if (m >= arrMin) return 0.02;
        const z = (m - target) / 32;
        return Math.exp(-0.5 * z * z);
      });
      return {
        options: blendWeights(options, probs, 0.82, 0.008),
      };
    }
    return null;
  }
  if (id === 'bed_time') {
    const lv = firstResult(records, 'school_leave_time');
    const lvMin = lv ? parseClockMinutes(lv, true) : null;
    if (lvMin !== null) {
      const target = lvMin + 75;
      const probs = options.map((o) => {
        const m = parseClockMinutes(o.label, true);
        if (m === null) return 0.05;
        if (m <= lvMin) return 0.02;
        const z = (m - target) / 48;
        return Math.exp(-0.5 * z * z);
      });
      return {
        options: blendWeights(options, probs, 0.82, 0.01),
      };
    }
    return null;
  }

  // 0e. Specialty -> sports meet & arts participation / placement
  if (id === 'join_sports' && options.length === 2) {
    if (firstResult(records, 'is_specialty') === '是' && firstResult(records, 'specialty_type') === '体育') {
      const probs = options[0].label.trim() === '是' ? [82, 18] : [18, 82];
      return { options: blendWeights(options, probs, 0.9, 0.05) };
    }
    return null;
  }
  if (id === 'sports_rank' && options.length === 6) {
    if (firstResult(records, 'is_specialty') === '是' && firstResult(records, 'specialty_type') === '体育') {
      return {
        options: blendWeights(options, [20, 18, 16, 18, 14, 14], 0.88, 0.04),
      };
    }
    return null;
  }
  if (id === 'join_arts' && options.length === 2) {
    const sp = firstResult(records, 'specialty_type');
    if (firstResult(records, 'is_specialty') === '是' && sp && ARTS_SPECIALTIES.has(sp)) {
      const probs = options[0].label.trim() === '是' ? [72, 28] : [28, 72];
      return { options: blendWeights(options, probs, 0.9, 0.05) };
    }
    return null;
  }
  if (id === 'arts_award' && options.length === 6) {
    const sp = firstResult(records, 'specialty_type');
    if (firstResult(records, 'is_specialty') === '是' && sp && ARTS_SPECIALTIES.has(sp)) {
      return {
        options: blendWeights(options, [12, 22, 26, 18, 12, 10], 0.88, 0.04),
      };
    }
    return null;
  }

  // 0f. Three-good student -> punishment probability (preserves ~8% marginal)
  if (id === 'punished' && options.length === 2) {
    const tg = firstResult(records, 'three_good');
    if (tg === '是' || tg === '否') {
      const pYes = tg === '是' ? 2.5 : 9.5;
      const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
      return {
        options: blendWeights(options, probs, 0.88, 0.015),
      };
    }
    return null;
  }

  // 0g. Regret subject -> change subject (preserves ~8% marginal)
  if (id === 'change_subject' && options.length === 2) {
    const reg = firstResult(records, 'regret_subject');
    if (reg === '是' || reg === '否') {
      const pYes = reg === '是' ? 20 : 2;
      const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
      return {
        options: blendWeights(options, probs, 0.9, 0.015),
      };
    }
    return null;
  }

  // 1. Height -> Weight (BMI log-normal)
  if (id === 'weight_m' || id === 'weight_f') {
    const isMale = id === 'weight_m';
    const hLabel = firstResult(records, isMale ? 'height_m' : 'height_f');
    if (!hLabel) return null;
    const cm =
      (isMale ? HEIGHT_M_MID[hLabel] : HEIGHT_F_MID[hLabel]) ??
      parseNumericLabel(hLabel, 210);
    if (cm === null) return null;
    const hm = clamp(cm, 130, 210) / 100;
    const medianBmi = isMale ? 21.6 : 20.4;
    const logSd = isMale ? 0.145 : 0.135;
    const targetKg = medianBmi * hm * hm;
    const edges = isMale ? WEIGHT_M_EDGES : WEIGHT_F_EDGES;
    if (options.length !== edges.length + 1) return null;
    const probs = cdfBinProbs(edges, Math.log(targetKg), logSd, { logNormal: true });
    return {
      options: blendWeights(options, probs, 0.88, 0.004),
    };
  }

  // 2. Middle school grade -> High school level
  if (id === 'high_school_level' && options.length === 5) {
    const mg = firstResult(records, 'middle_school_grade');
    const probs = mg ? MIDDLE_TO_HIGH_PROBS[mg] : undefined;
    if (!probs) return null;
    return {
      options: blendWeights(options, probs, 0.78, 0.01),
    };
  }

  // 3. Home distance -> Boarding
  if (id === 'boarding' && options.length === 2) {
    const dist = firstResult(records, 'home_distance');
    const pair = dist ? DISTANCE_TO_BOARDING[dist] : undefined;
    if (!pair) return null;
    const probs =
      options[0].label.trim() === '是' ? [pair[0], pair[1]] : [pair[1], pair[0]];
    return {
      options: blendWeights(options, probs, 0.85, 0.03),
    };
  }

  // 4. Math score -> Math accuracy
  if (id === 'math_accuracy') {
    const mLbl =
      firstResult(records, 'score_post_math') ?? firstResult(records, 'score_pre_math');
    if (!mLbl) return null;
    const mVal = parseNumericLabel(mLbl, 150);
    if (mVal === null) return null;
    const targetAcc = clamp((mVal / 150) * 100, 8, 96);
    if (options.length === ACCURACY_EDGES.length + 1) {
      const probs = cdfBinProbs(ACCURACY_EDGES, targetAcc, 18, { descending: true });
      return {
        options: blendWeights(options, probs, 0.82, 0.015),
      };
    }
    return null;
  }

  // 5. School level + key class -> Pre-selection 9 subjects
  const preSpec = SUBJECT_PRE_SPEC[id];
  if (preSpec) {
    const school = firstResult(records, 'high_school_level');
    const keyClass = firstResult(records, 'key_class');
    if (!school && !keyClass) return null;
    let z: number = (school !== null ? SCHOOL_Z[school] : undefined) ?? 0;
    if (keyClass === '是') z += 0.35;
    else if (keyClass === '否') z -= 0.09;
    const target = clamp(
      preSpec.mu + z * preSpec.shiftScale,
      preSpec.max * 0.25,
      preSpec.max * 0.86
    );
    const edges = preSpec.max === 150 ? SCORE_150_EDGES : SCORE_100_EDGES;
    const next =
      options.length === edges.length + 1
        ? blendWeights(options, cdfBinProbs(edges, target, preSpec.condSd), 0.84, 0.005)
        : blendByParsedLabel(options, preSpec.max, target, preSpec.condSd, 0.84, 0.005);
    return next ? { options: next } : null;
  }

  // 6. Pre-selection subject -> Post-selection same subject
  const postSpec = SUBJECT_POST_SPEC[id];
  if (postSpec) {
    const preLbl = firstResult(records, postSpec.preId);
    if (!preLbl) return null;
    const preVal = parseNumericLabel(preLbl, postSpec.max);
    if (preVal === null) return null;
    // 85% anchor on pre-selection score + 15% mild mean reversion + elective focus drift
    const target = clamp(
      preVal * 0.85 + postSpec.baseMu * 0.15 + postSpec.drift,
      postSpec.max * 0.12,
      postSpec.max * 0.94
    );
    const edges = postSpec.max === 150 ? SCORE_150_EDGES : SCORE_100_EDGES;
    const next =
      options.length === edges.length + 1
        ? blendWeights(options, cdfBinProbs(edges, target, postSpec.sd), 0.84, 0.005)
        : blendByParsedLabel(options, postSpec.max, target, postSpec.sd, 0.84, 0.005);
    return next ? { options: next } : null;
  }

  // 7. Grade-2 Peak 750 score <- Post-selection 6-subject total + school/class baseline
  if (id === 'g2_peak_key' || id === 'g2_peak_reg') {
    const isKey = id === 'g2_peak_key';
    const base = getSchool750Baseline(records, isKey);
    const est = estimatePostSixTotal(records);
    const hasSchool =
      firstResult(records, 'high_school_level') !== null ||
      firstResult(records, 'key_class') !== null;
    if (est === null && !hasSchool) return null;
    const target = est !== null ? clamp(est * 0.58 + base * 0.42, 290, 695) : base;
    const sd = est !== null ? 44 : 58;
    const next = reweight750(options, target, sd, est !== null ? 0.86 : 0.72);
    return next ? { options: next } : null;
  }

  // 8. Sequential 750-pt exam chain: mock1 -> mock2 -> mock3 -> gaokao
  const stageChains: Record<
    string,
    { prior: string[][]; sd: number; gain: number; mix: number; minFloorProb: number }
  > = {
    g3_mock1_key: {
      prior: [['g2_peak_key', 'g2_peak_reg']],
      sd: 22,
      gain: 4,
      mix: 0.94,
      minFloorProb: 0.001,
    },
    g3_mock1_reg: {
      prior: [['g2_peak_reg', 'g2_peak_key']],
      sd: 22,
      gain: 4,
      mix: 0.94,
      minFloorProb: 0.001,
    },
    g3_mock2_key: {
      prior: [
        ['g2_peak_key', 'g2_peak_reg'],
        ['g3_mock1_key', 'g3_mock1_reg'],
      ],
      sd: 19,
      gain: 9,
      mix: 0.95,
      minFloorProb: 0.001,
    },
    g3_mock2_reg: {
      prior: [
        ['g2_peak_reg', 'g2_peak_key'],
        ['g3_mock1_reg', 'g3_mock1_key'],
      ],
      sd: 19,
      gain: 9,
      mix: 0.95,
      minFloorProb: 0.001,
    },
    g3_mock3_key: {
      prior: [
        ['g2_peak_key', 'g2_peak_reg'],
        ['g3_mock1_key', 'g3_mock1_reg'],
        ['g3_mock2_key', 'g3_mock2_reg'],
      ],
      sd: 19,
      gain: 10,
      mix: 0.95,
      minFloorProb: 0.001,
    },
    g3_mock3_reg: {
      prior: [
        ['g2_peak_reg', 'g2_peak_key'],
        ['g3_mock1_reg', 'g3_mock1_key'],
        ['g3_mock2_reg', 'g3_mock2_key'],
      ],
      sd: 19,
      gain: 10,
      mix: 0.95,
      minFloorProb: 0.001,
    },
    gaokao_key: {
      prior: [
        ['g2_peak_key', 'g2_peak_reg'],
        ['g3_mock1_key', 'g3_mock1_reg'],
        ['g3_mock2_key', 'g3_mock2_reg'],
        ['g3_mock3_key', 'g3_mock3_reg'],
      ],
      sd: 23,
      gain: 20,
      mix: 0.94,
      minFloorProb: 0.001,
    },
    gaokao_reg: {
      prior: [
        ['g2_peak_reg', 'g2_peak_key'],
        ['g3_mock1_reg', 'g3_mock1_key'],
        ['g3_mock2_reg', 'g3_mock2_key'],
        ['g3_mock3_reg', 'g3_mock3_key'],
      ],
      sd: 23,
      gain: 20,
      mix: 0.94,
      minFloorProb: 0.001,
    },
  };

  const chain = stageChains[id];
  if (chain) {
    const scores = chain.prior
      .map((pair) => getStageScore(records, pair))
      .filter((v): v is number => v !== null);
    if (scores.length === 0) return null;
    const prev = scores[scores.length - 1];
    const g3Scores = chain.prior
      .slice(1)
      .map((pair) => getStageScore(records, pair))
      .filter((v): v is number => v !== null);
    const avgPool = g3Scores.length > 0 ? g3Scores : scores;
    const runningAvg = avgPool.reduce((a, b) => a + b, 0) / avgPool.length;
    const isKey = id.endsWith('_key');
    const schoolBase = getSchool750Baseline(records, isKey);
    const gain = taperStageGain(prev, chain.gain);
    const target = clamp(prev * 0.86 + runningAvg * 0.1 + schoolBase * 0.04 + gain, 285, 702);
    const next = reweight750(options, target, chain.sd, chain.mix, chain.minFloorProb);
    return next ? { options: next } : null;
  }

  // 9. Gaokao score (+ track + home province) -> Admitted university province
  if (id === 'admit_province') {
    return resolveAdmitProvinceWeights(options, records, ['gaokao_key', 'gaokao_reg']);
  }
  if (id === 'repeat_admit_province') {
    return resolveAdmitProvinceWeights(options, records, ['repeat_gaokao_score']);
  }

  // 10. Gaokao score (+ mock delta) -> Repeat year willingness
  if (id === 'repeat_year' && options.length === 2) {
    const gk = getStageScore(records, ['gaokao_key', 'gaokao_reg']);
    if (gk === null) return null;
    let pYes = 16;
    if (gk >= 660) pYes = 3;
    else if (gk >= 620) pYes = 8;
    else if (gk >= 540) pYes = 14;
    else if (gk >= 420) pYes = 22;
    else if (gk >= 340) pYes = 17;
    else pYes = 12;

    const mocks = [
      getStageScore(records, ['g3_mock1_key', 'g3_mock1_reg']),
      getStageScore(records, ['g3_mock2_key', 'g3_mock2_reg']),
      getStageScore(records, ['g3_mock3_key', 'g3_mock3_reg']),
    ].filter((v): v is number => v !== null);
    if (mocks.length > 0) {
      const mAvg = mocks.reduce((a, b) => a + b, 0) / mocks.length;
      const drop = mAvg - gk;
      if (drop >= 40) pYes += 12;
      else if (drop >= 20) pYes += 6;
      else if (drop <= -35) pYes -= 7;
    }
    pYes = clamp(pYes, 2, 45);
    const probs =
      options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return {
      options: blendWeights(options, probs, 0.9, 0.02),
    };
  }

  // 11. Gaokao score -> Repeat-year Gaokao score (diminishing gain at top end)
  if (id === 'repeat_gaokao_score') {
    const gk = getStageScore(records, ['gaokao_key', 'gaokao_reg']);
    if (gk === null) return null;
    const gain =
      gk < 420 ? 45 : gk < 520 ? 38 : gk < 600 ? 28 : gk < 650 ? 18 : 8;
    const target = clamp(gk + gain, 300, 705);
    const next = reweight750(options, target, 38, 0.88);
    return next ? { options: next } : null;
  }

  return null;
}
