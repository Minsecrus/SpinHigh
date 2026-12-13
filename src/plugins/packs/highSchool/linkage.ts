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

function allResults(records: Record<string, SpinRecord>, id: string): string[] {
  const rec = records[id];
  if (!rec || rec.skipped || rec.results.length === 0) return [];
  return rec.results.map((r) => r.trim()).filter(Boolean);
}

function roundWeight(w: number): number {
  return Math.max(0.01, Math.round(w * 100) / 100);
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

/**
 * Multiplicative (Bayesian) reweighting for continuous & sequential wheels
 * (750-pt exams, pre/post subject scores, BMI weight, wakeup/bedtime, math accuracy):
 * - Computes `bp^baseAlpha * tp` instead of additive `(1 - mix) * bp + mix * tp`.
 * - Completely eliminates "teleportation cliffs" (e.g. 500 -> 300以下 in one exam) caused by
 *   additive leakage of the unconditional pool, while still respecting user base weights locally.
 */
function reweightContinuous(
  options: WheelOption[],
  targetProbs: number[],
  baseAlpha = 0.1
): WheelOption[] {
  if (options.length === 0 || options.length !== targetProbs.length) return options;
  const safeBase = options.map((o) =>
    Number.isFinite(o.weight) && o.weight > 0 ? o.weight : 0.001
  );
  const baseSum = safeBase.reduce((a, b) => a + b, 0);
  const targetSum = targetProbs.reduce((a, b) => a + Math.max(0, b), 0);
  if (baseSum <= 0 || targetSum <= 0) return options;

  const raw = options.map((_, i) => {
    const bp = safeBase[i] / baseSum;
    const tp = Math.max(0, targetProbs[i]) / targetSum;
    return Math.pow(bp, baseAlpha) * tp;
  });
  const rawSum = raw.reduce((a, b) => a + b, 0);
  if (rawSum <= 0) return options;

  const scale = Math.max(baseSum, options.length * 4);
  return options.map((opt, i) => {
    const p = raw[i] / rawSum;
    const weight = p < 1e-5 ? 0 : Math.max(0.01, Math.round(p * scale * 100) / 100);
    return { ...opt, weight };
  });
}

/** Quadratic upper-tail compression modeling real subjective-marking / top-end score ceilings */
interface CeilingWarp {
  knee: number;
  strength: number;
  max: number;
}

function warpScore(x: number, warp?: CeilingWarp): number {
  if (!warp || x <= warp.knee) return x;
  const span = Math.max(1, warp.max - warp.knee);
  const d = x - warp.knee;
  return x + (warp.strength * d * d) / span;
}

/** Compute exact normal (or log-normal / ceiling-compressed truncated) bin probabilities across uneven edges */
function cdfBinProbs(
  edges: number[],
  mean: number,
  sd: number,
  opts?: {
    logNormal?: boolean;
    descending?: boolean;
    minBound?: number;
    maxBound?: number;
    ceilingWarp?: CeilingWarp;
  }
): number[] {
  const evalX = (v: number) =>
    opts?.ceilingWarp ? warpScore(v, opts.ceilingWarp) : v;
  const rawCdf = (v: number) =>
    opts?.logNormal
      ? normalCdf(Math.log(Math.max(1e-6, v)), mean, sd)
      : normalCdf(evalX(v), mean, sd);
  const loFloor = opts?.minBound !== undefined ? rawCdf(opts.minBound) : 0;
  const hiCeil = opts?.maxBound !== undefined ? rawCdf(opts.maxBound) : 1;
  const span = Math.max(1e-9, hiCeil - loFloor);
  const cdf = (v: number) => clamp((rawCdf(v) - loFloor) / span, 0, 1);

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
  baseAlpha = 0.12,
  ceilingWarp?: CeilingWarp
): WheelOption[] | null {
  const vals = options.map((o) => parseNumericLabel(o.label, maxScore));
  if (vals.filter((v) => v !== null).length < Math.ceil(options.length * 0.7)) {
    return null;
  }
  const probs = vals.map((v) => {
    if (v === null) return 0.05;
    const z = (warpScore(v, ceilingWarp) - target) / sd;
    return Math.exp(-0.5 * z * z);
  });
  return reweightContinuous(options, probs, baseAlpha);
}

// ===== Shared bin edge definitions (matching wheels.ts exact bucket widths) =====
const WEIGHT_M_EDGES = [50, 60, 70, 80, 90, 100];
const WEIGHT_F_EDGES = [40, 50, 60, 70, 80, 90];
const SCORE_150_EDGES = [30, 50, 70, 90, 100, 110, 120, 130, 140];
const SCORE_100_EDGES = [20, 40, 60, 70, 80, 90];
const SCORE_750_EDGES = [
  310, 330, 350, 370, 390, 410, 430, 450, 470, 490,
  510, 530, 550, 570, 590, 610, 630, 650, 670, 685, 695, 705,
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

/** Convert an arts (历史类) total score to its rank-equivalent science (物理类) score */
function toScienceEquivScore(score: number, isArts: boolean): number {
  if (!isArts) return score;
  if (score >= 610) return score + 30;
  if (score >= 520) return score + 25;
  return score + 20;
}

/** 700+ sci / 660+ arts tier: 清北 / 华五 & ultra-top experimental programs */
const ADMIT_700_SCI: Record<string, number> = {
  北京: 58, 上海: 21, 浙江: 7.5, 安徽: 5.5, 江苏: 4.5, 广东: 2, 湖北: 1.5,
};
const ADMIT_700_ARTS: Record<string, number> = {
  北京: 64, 上海: 22, 江苏: 6, 浙江: 5.5, 湖北: 1.5, 广东: 1,
};

/** 680 sci (670–689) / 640–659 arts tier: C9 / 华五 / 人大 / 北师 / 南开 / 武大 / 中大 */
const ADMIT_680_SCI: Record<string, number> = {
  北京: 34, 上海: 20, 浙江: 11, 江苏: 9.5, 安徽: 6, 湖北: 5, 广东: 4.5,
  陕西: 2.8, 天津: 2, 黑龙江: 1.8, 四川: 1.4, 湖南: 1.2, 福建: 0.8,
};
const ADMIT_680_ARTS: Record<string, number> = {
  北京: 38, 上海: 22, 江苏: 10.5, 浙江: 9.5, 湖北: 6.5, 广东: 6,
  天津: 3.5, 福建: 2.5, 四川: 1.5,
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
  const equiv = toScienceEquivScore(score, isArts);
  const home = firstResult(records, 'province');

  let tierMap: Record<string, number>;
  let hardFilter = false;
  let homeMult = 1;
  let homeShare = 0;

  if (equiv >= 690) {
    tierMap = isArts ? ADMIT_700_ARTS : ADMIT_700_SCI;
    hardFilter = true;
    homeMult = 1.35;
  } else if (equiv >= 670) {
    tierMap = isArts ? ADMIT_680_ARTS : ADMIT_680_SCI;
    hardFilter = true;
    homeMult = 1.5;
  } else if (equiv >= 650) {
    tierMap = isArts ? ADMIT_660_ARTS : ADMIT_660_SCI;
    hardFilter = true;
    homeMult = 1.8;
  } else if (equiv >= 600) {
    tierMap = ADMIT_211_ALL;
    homeMult = equiv >= 640 ? 2.4 : 3.2;
  } else {
    tierMap = ADMIT_GENERAL_ALL;
    homeShare = equiv >= 560 ? 0.28 : equiv >= 460 ? 0.38 : 0.5;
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
  SSS: [68, 25, 5, 1.5, 0.5],
  S: [38, 42, 14, 5, 1],
  A: [17, 38, 28, 14, 3],
  B: [3, 21, 33, 33, 10],
  C: [0.5, 8, 21, 46, 24.5],
  D: [0.2, 2, 10, 42.8, 45],
  E: [0.1, 0.9, 5, 31, 63],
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
  省级重点: 572,
  市级重点: 512,
  次级水平: 422,
  一般水平: 374,
  差点没考上: 315,
};

const WARP_CHINESE: CeilingWarp = { knee: 116, strength: 0.42, max: 150 };
const WARP_SCI_HARD: CeilingWarp = { knee: 82, strength: 0.4, max: 100 };
const WARP_BIO: CeilingWarp = { knee: 83, strength: 0.4, max: 100 };
const WARP_HISTORY: CeilingWarp = { knee: 74, strength: 0.55, max: 100 };
const WARP_HUM_SOFT: CeilingWarp = { knee: 76, strength: 0.55, max: 100 };
const WARP_750_SCI: CeilingWarp = { knee: 660, strength: 0.42, max: 750 };
const WARP_750_ARTS: CeilingWarp = { knee: 612, strength: 0.78, max: 750 };

/** Standard-normal quantile cutpoints for middle_school_grade [SSS 2%, S 10%, A 22%, B 34%, C 20%, D 8%, E 4%] */
const MIDDLE_GRADE_EDGES = [-1.751, -1.175, -0.468, 0.412, 1.175, 2.054];

/** Zero-mean standardized scores for video 7-tier weights (1:3:3:3:3:3:3 -> mean ≈ 0, sd ≈ 0.92) */
const VIDEO_TIER_Z: Record<string, number> = {
  SSS: 1.65,
  S: 1.15,
  A: 0.65,
  B: 0.16,
  C: -0.34,
  D: -0.84,
  E: -1.34,
};

function parseTierZ(label: string | null): number {
  if (!label) return 0;
  const m = label.trim().match(/^(SSS|[SABCDE])(?:\b|[\s(（])/);
  const code = m ? m[1] : label.trim();
  return VIDEO_TIER_Z[code] ?? 0;
}

/** Zero-sum study-effort / grit scores across all 18 equal-weight behavior_habits (sum = 0) */
const HABIT_GRIT: Record<string, number> = {
  卷王: 1.5,
  劳模: 1.2,
  完美主义: 0.7,
  强迫症: 0.5,
  爱操心: 0.4,
  记仇: 0.2,
  爱摆烂: -1.5,
  摸鱼: -1.1,
  拖延症: -0.7,
  空想派: -0.6,
  怕麻烦: -0.4,
  慢半拍: -0.2,
};

/** Zero-sum exam-composure delta (Gaokao clutch/choke pts) across all 11 equal-weight emotion_traits (sum = 0) */
const EMOTION_CLUTCH: Record<string, number> = {
  松弛: 7,
  乐观: 5,
  元气: 4,
  焦虑: -6,
  紧绷: -5,
  抑郁: -3,
  悲观: -2,
};

/** Volatility multiplier deltas across habits & emotions (mean ≈ 0) */
const TRAIT_VOL_DELTA: Record<string, number> = {
  焦虑: 0.16,
  紧绷: 0.14,
  易怒: 0.1,
  急性子: 0.14,
  爱摆烂: 0.08,
  空想派: 0.06,
  松弛: -0.1,
  面无表情: -0.08,
  麻木: -0.06,
  劳模: -0.1,
  完美主义: -0.1,
  强迫症: -0.1,
  慢半拍: -0.06,
};

const ARTS_SPORTS_SPECIALTIES = new Set(['体育', '美术', '音乐', '舞蹈', '播音主持']);

interface StudentTraitProfile {
  iq: number;
  mem: number;
  exp: number;
  phy: number;
  grit: number;
  clutch: number;
  volMult: number;
  specialty: string | null;
  habits: Set<string>;
  emotions: Set<string>;
  hasTalentOrHabit: boolean;
}

function getStudentTraitProfile(records: Record<string, SpinRecord>): StudentTraitProfile {
  const iqLbl = firstResult(records, 'iq');
  const memLbl = firstResult(records, 'memory');
  const expLbl = firstResult(records, 'expression');
  const phyLbl = firstResult(records, 'physique');
  const habitList = allResults(records, 'behavior_habits');
  const emotionList = allResults(records, 'emotion_traits');

  const iq = parseTierZ(iqLbl);
  const mem = parseTierZ(memLbl);
  const exp = parseTierZ(expLbl);
  const phy = parseTierZ(phyLbl);

  let gritRaw = 0;
  let volDelta = 0;
  for (const h of habitList) {
    gritRaw += HABIT_GRIT[h] ?? 0;
    volDelta += TRAIT_VOL_DELTA[h] ?? 0;
  }
  let clutchRaw = 0;
  for (const e of emotionList) {
    clutchRaw += EMOTION_CLUTCH[e] ?? 0;
    volDelta += TRAIT_VOL_DELTA[e] ?? 0;
  }

  const specialty =
    firstResult(records, 'is_specialty') === '是'
      ? firstResult(records, 'specialty_type')
      : null;

  return {
    iq,
    mem,
    exp,
    phy,
    grit: clamp(gritRaw, -2.8, 2.8),
    clutch: clamp(clutchRaw, -12, 12),
    volMult: clamp(1 + volDelta, 0.78, 1.38),
    specialty,
    habits: new Set(habitList),
    emotions: new Set(emotionList),
    hasTalentOrHabit: Boolean(
      iqLbl || memLbl || expLbl || phyLbl || habitList.length > 0 || emotionList.length > 0 || specialty
    ),
  };
}

/**
 * Subject-specific talent composite z-score (mean ≈ 0):
 * - Math/Physics lean heavily on IQ (+ competition specialty) -> realistic STEM tilt
 * - Chinese/History/Politics lean on Expression + Memory (+ artistic sensitivity) -> realistic Humanities tilt
 * - Chemistry/Geography bridge logic + memory; Biology/English lean strongly on Memory + grit
 */
function getSubjectTalentZ(subjectKey: string, p: StudentTraitProfile): number {
  const isComp = p.specialty === '学科竞赛';
  const detailBonus = (p.habits.has('完美主义') || p.habits.has('强迫症') ? 0.14 : 0) - (p.habits.has('急性子') ? 0.1 : 0);
  switch (subjectKey) {
    case 'math':
      return 0.8 * p.iq + 0.1 * p.mem - 0.05 * p.exp + 0.18 * p.grit + detailBonus + (isComp ? 1.35 : 0);
    case 'physics':
      return 0.82 * p.iq + 0.06 * p.mem - 0.06 * p.exp + 0.14 * p.grit + (isComp ? 1.35 : 0);
    case 'chemistry':
      return 0.55 * p.iq + 0.42 * p.mem + 0.16 * p.grit + detailBonus + (isComp ? 0.85 : 0);
    case 'biology':
      return 0.28 * p.iq + 0.66 * p.mem + 0.06 * p.exp + 0.16 * p.grit + (isComp ? 0.6 : 0);
    case 'chinese':
      return (
        0.1 * p.iq +
        0.38 * p.mem +
        0.68 * p.exp +
        0.1 * p.grit +
        (p.emotions.has('多愁善感') ? 0.28 : 0) +
        (p.specialty === '播音主持' ? 0.35 : 0)
      );
    case 'english':
      return 0.18 * p.iq + 0.66 * p.mem + 0.32 * p.exp + 0.2 * p.grit + detailBonus;
    case 'history':
      return (
        0.15 * p.iq +
        0.6 * p.mem +
        0.46 * p.exp +
        0.14 * p.grit +
        (p.emotions.has('多愁善感') || p.habits.has('杠精') ? 0.16 : 0)
      );
    case 'geography':
      return 0.42 * p.iq + 0.46 * p.mem + 0.2 * p.exp + 0.14 * p.grit;
    case 'politics':
      return (
        0.1 * p.iq +
        0.54 * p.mem +
        0.56 * p.exp +
        0.16 * p.grit +
        (p.habits.has('杠精') || p.habits.has('爱操心') ? 0.16 : 0)
      );
    default:
      return 0;
  }
}

const CODE_TO_PRE_ID: Record<ElectiveCode, string> = {
  物: 'score_pre_physics',
  化: 'score_pre_chemistry',
  生: 'score_pre_biology',
  史: 'score_pre_history',
  地: 'score_pre_geography',
  政: 'score_pre_politics',
};

function getPreElectiveZMap(records: Record<string, SpinRecord>): Partial<Record<ElectiveCode, number>> {
  const out: Partial<Record<ElectiveCode, number>> = {};
  for (const [code, preId] of Object.entries(CODE_TO_PRE_ID) as Array<[ElectiveCode, string]>) {
    const lbl = firstResult(records, preId);
    const spec = SUBJECT_PRE_SPEC[preId];
    if (!lbl || !spec) continue;
    const val = parseNumericLabel(lbl, spec.max);
    if (val === null) continue;
    out[code] = clamp((val - spec.mu) / Math.max(8, spec.condSd), -2.2, 2.2);
  }
  return out;
}

const SUBJECT_PRE_SPEC: Record<
  string,
  {
    key: string;
    max: 150 | 100;
    mu: number;
    schoolScale: number;
    talentScale: number;
    condSd: number;
    warp?: CeilingWarp;
  }
> = {
  score_pre_chinese: { key: 'chinese', max: 150, mu: 97.5, schoolScale: 8.5, talentScale: 8.2, condSd: 9.6, warp: WARP_CHINESE },
  score_pre_math: { key: 'math', max: 150, mu: 82, schoolScale: 16, talentScale: 19, condSd: 18.8 },
  score_pre_english: { key: 'english', max: 150, mu: 94, schoolScale: 15.5, talentScale: 16, condSd: 17.5 },
  score_pre_physics: { key: 'physics', max: 100, mu: 54, schoolScale: 9.5, talentScale: 11.2, condSd: 11.2, warp: WARP_SCI_HARD },
  score_pre_chemistry: { key: 'chemistry', max: 100, mu: 54, schoolScale: 9.5, talentScale: 10.5, condSd: 11.4, warp: WARP_SCI_HARD },
  score_pre_history: { key: 'history', max: 100, mu: 53, schoolScale: 8.5, talentScale: 9.2, condSd: 10.2, warp: WARP_HISTORY },
  score_pre_biology: { key: 'biology', max: 100, mu: 59, schoolScale: 8.2, talentScale: 9.4, condSd: 10.0, warp: WARP_BIO },
  score_pre_geography: { key: 'geography', max: 100, mu: 58, schoolScale: 8.0, talentScale: 8.8, condSd: 9.8, warp: WARP_HUM_SOFT },
  score_pre_politics: { key: 'politics', max: 100, mu: 58, schoolScale: 8.0, talentScale: 9.0, condSd: 9.8, warp: WARP_HUM_SOFT },
};

const SUBJECT_POST_SPEC: Record<
  string,
  {
    key: string;
    preId: string;
    max: 150 | 100;
    baseMu: number;
    rho: number;
    drift: number;
    sd: number;
    warp?: CeilingWarp;
    name: string;
  }
> = {
  score_post_chinese: { key: 'chinese', preId: 'score_pre_chinese', max: 150, baseMu: 97.5, rho: 0.78, drift: 0, sd: 7.4, warp: WARP_CHINESE, name: '语文' },
  score_post_math: { key: 'math', preId: 'score_pre_math', max: 150, baseMu: 82, rho: 0.82, drift: 0, sd: 13.0, name: '数学' },
  score_post_english: { key: 'english', preId: 'score_pre_english', max: 150, baseMu: 94, rho: 0.82, drift: 0, sd: 12.2, name: '英语' },
  score_post_physics: { key: 'physics', preId: 'score_pre_physics', max: 100, baseMu: 57, rho: 0.8, drift: 2.2, sd: 8.2, warp: WARP_SCI_HARD, name: '物理' },
  score_post_chemistry: { key: 'chemistry', preId: 'score_pre_chemistry', max: 100, baseMu: 57, rho: 0.8, drift: 2.2, sd: 8.2, warp: WARP_SCI_HARD, name: '化学' },
  score_post_history: { key: 'history', preId: 'score_pre_history', max: 100, baseMu: 55.5, rho: 0.78, drift: 1.8, sd: 7.5, warp: WARP_HISTORY, name: '历史' },
  score_post_biology: { key: 'biology', preId: 'score_pre_biology', max: 100, baseMu: 61.5, rho: 0.8, drift: 1.8, sd: 7.5, warp: WARP_BIO, name: '生物' },
  score_post_geography: { key: 'geography', preId: 'score_pre_geography', max: 100, baseMu: 60.5, rho: 0.78, drift: 1.8, sd: 7.3, warp: WARP_HUM_SOFT, name: '地理' },
  score_post_politics: { key: 'politics', preId: 'score_pre_politics', max: 100, baseMu: 60.5, rho: 0.78, drift: 1.8, sd: 7.3, warp: WARP_HUM_SOFT, name: '政治' },
};

const CODE_TO_POST_ID: Record<ElectiveCode, string> = {
  物: 'score_post_physics',
  化: 'score_post_chemistry',
  生: 'score_post_biology',
  史: 'score_post_history',
  地: 'score_post_geography',
  政: 'score_post_politics',
};

const ELECTIVE_NAME_TO_CODE: Record<string, ElectiveCode> = {
  物理: '物',
  化学: '化',
  生物: '生',
  历史: '史',
  地理: '地',
  政治: '政',
};

function getSchool750Baseline(records: Record<string, SpinRecord>, isKey: boolean): number {
  const school = firstResult(records, 'high_school_level');
  const keyClass = firstResult(records, 'key_class');
  const track = getStudentTrack(records);
  let base: number =
    (school !== null ? SCHOOL_750_BASE[school] : undefined) ?? (isKey ? 535 : 400);
  if (keyClass === '是') base += 22;
  else if (keyClass === '否') base -= 6;
  // Real Gaokao track gap: 历史类 averages ~25–30 pts lower than 物理类 (zero-mean across 64/36 mix)
  if (track === 'science') base += isKey ? 11 : 9;
  else if (track === 'arts') base -= isKey ? 20 : 16;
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
      // 等级赋分 adjustment on raw re-selected elective scores (lifts ~58 raw -> ~68 assigned)
      const isPrimary = id === 'score_post_physics' || id === 'score_post_history';
      const lifted = !isPrimary && gradedCount < 2 ? clamp(v * 0.88 + 15, 30, 99) : v;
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
  baseAlpha = 0.08,
  isArts = false
): WheelOption[] | null {
  const warp = isArts ? WARP_750_ARTS : WARP_750_SCI;
  const warpedTarget = warpScore(target, warp);
  if (options.length === SCORE_750_EDGES.length + 1) {
    const probs = cdfBinProbs(SCORE_750_EDGES, warpedTarget, sd, {
      descending: true,
      minBound: 150,
      maxBound: 750,
      ceilingWarp: warp,
    });
    return reweightContinuous(options, probs, baseAlpha);
  }
  return blendByParsedLabel(options, 750, warpedTarget, sd, baseAlpha, warp);
}

/** Diminish upward exam gain near the track's realistic ceiling so top scores stay credible */
function taperStageGain(prev: number, baseGain: number, isArts = false): number {
  if (baseGain <= 0) return baseGain;
  const eq = toScienceEquivScore(prev, isArts);
  if (eq >= 680) return Math.round(baseGain * 0.2);
  if (eq >= 640) return Math.round(baseGain * 0.45);
  if (eq >= 600) return Math.round(baseGain * 0.7);
  if (eq >= 560) return Math.round(baseGain * 0.85);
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

  // 0c2. Post-selection subject rep: exclude unchosen electives directly (no reroll needed)
  if (id === 'rep_post') {
    const chosen = getChosenElectives(records);
    if (!chosen) return null;
    const kept = options.filter((o) => {
      const code = ELECTIVE_NAME_TO_CODE[o.label.trim()];
      return !code || chosen.has(code);
    });
    if (kept.length > 0 && kept.length < options.length) {
      return { options: kept };
    }
    return null;
  }

  // 0d. School management -> arrival & leave times (+ filtered wakeup/bedtime alignment, no reroll needed)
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
      let kept = options.filter((o) => {
        const m = parseClockMinutes(o.label);
        return m === null || m < arrMin;
      });
      if (kept.length === 0) {
        kept = options.filter((o) => {
          const m = parseClockMinutes(o.label);
          return m === null || m <= arrMin;
        });
      }
      const pool = kept.length > 0 ? kept : options;
      const target = arrMin - 35;
      const probs = pool.map((o) => {
        const m = parseClockMinutes(o.label);
        if (m === null) return 0.05;
        const z = (m - target) / 26;
        return Math.exp(-0.5 * z * z);
      });
      return {
        options: reweightContinuous(pool, probs, 0.15),
      };
    }
    return null;
  }
  if (id === 'bed_time') {
    const lv = firstResult(records, 'school_leave_time');
    const lvMin = lv ? parseClockMinutes(lv, true) : null;
    if (lvMin !== null) {
      let kept = options.filter((o) => {
        const m = parseClockMinutes(o.label, true);
        return m === null || m > lvMin;
      });
      if (kept.length === 0) {
        kept = options.filter((o) => {
          const m = parseClockMinutes(o.label, true);
          return m === null || m >= lvMin;
        });
      }
      const pool = kept.length > 0 ? kept : options;
      const target = lvMin + 75;
      const probs = pool.map((o) => {
        const m = parseClockMinutes(o.label, true);
        if (m === null) return 0.05;
        const z = (m - target) / 45;
        return Math.exp(-0.5 * z * z);
      });
      return {
        options: reweightContinuous(pool, probs, 0.15),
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
      options: reweightContinuous(options, probs, 0.12),
    };
  }

  // 1b. Talent & habits -> Middle school grade (gentle variance-preserving coherence, exact marginal)
  if (id === 'middle_school_grade' && options.length === 7) {
    const traits = getStudentTraitProfile(records);
    if (!traits.hasTalentOrHabit) return null;
    const zMid = clamp(
      0.3 * traits.iq + 0.22 * traits.mem + 0.12 * traits.exp + 0.18 * traits.grit,
      -1.5,
      1.5
    );
    const probs = cdfBinProbs(MIDDLE_GRADE_EDGES, zMid, 0.9, { descending: true });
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
      options: blendWeights(options, probs, 0.92, 0.004),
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
        options: reweightContinuous(options, probs, 0.15),
      };
    }
    return null;
  }

  // 5. School level + key class + talent/habit bias -> Pre-selection 9 subjects (creates real 偏科!)
  const preSpec = SUBJECT_PRE_SPEC[id];
  if (preSpec) {
    const school = firstResult(records, 'high_school_level');
    const keyClass = firstResult(records, 'key_class');
    const traits = getStudentTraitProfile(records);
    if (!school && !keyClass && !traits.hasTalentOrHabit) return null;
    let schoolZ: number = (school !== null ? SCHOOL_Z[school] : undefined) ?? 0;
    if (keyClass === '是') schoolZ += 0.35;
    else if (keyClass === '否') schoolZ -= 0.09;
    const talentZ = getSubjectTalentZ(preSpec.key, traits);
    const artsPenalty =
      traits.specialty && ARTS_SPORTS_SPECIALTIES.has(traits.specialty)
        ? preSpec.max === 150
          ? -3
          : -2
        : 0;
    const target = clamp(
      preSpec.mu + schoolZ * preSpec.schoolScale + talentZ * preSpec.talentScale + artsPenalty,
      preSpec.max * 0.18,
      preSpec.max * 0.86
    );
    const effSd = preSpec.condSd * (0.65 + 0.35 * traits.volMult);
    const edges = preSpec.max === 150 ? SCORE_150_EDGES : SCORE_100_EDGES;
    const next =
      options.length === edges.length + 1
        ? reweightContinuous(
            options,
            cdfBinProbs(edges, target, effSd, {
              minBound: 0,
              maxBound: preSpec.max,
              ceilingWarp: preSpec.warp,
            }),
            0.12
          )
        : blendByParsedLabel(
            options,
            preSpec.max,
            target,
            effSd,
            0.12,
            preSpec.warp
          );
    return next ? { options: next } : null;
  }

  // 5b. Pre-selection subject strengths (偏科) -> 3+1+2 / 3+3 elective choices (soft, marginal-preserving)
  if (id === 'subject_dir_312' && options.length === 2) {
    const zMap = getPreElectiveZMap(records);
    if (zMap.物 === undefined && zMap.史 === undefined) return null;
    const sciZ = (zMap.物 ?? 0) + 0.35 * (zMap.化 ?? 0) + 0.15 * (zMap.生 ?? 0);
    const humZ = (zMap.史 ?? 0) + 0.35 * (zMap.政 ?? 0) + 0.15 * (zMap.地 ?? 0);
    const diff = clamp(sciZ - humZ, -2.8, 2.8);
    // Logit calibrated so average diff=0 stays ~64% 物理 / 36% 历史
    const logit = 0.78 + 0.72 * diff;
    const pPhy = clamp(1 / (1 + Math.exp(-logit)), 0.12, 0.94);
    const probs = options[0].label.includes('物理') ? [pPhy, 1 - pPhy] : [1 - pPhy, pPhy];
    return {
      options: blendWeights(options, probs, 0.92, 0.04),
    };
  }
  if (id === 'subject_phy_312' || id === 'subject_his_312') {
    const zMap = getPreElectiveZMap(records);
    if (Object.keys(zMap).length === 0) return null;
    const primary: ElectiveCode = id === 'subject_phy_312' ? '物' : '史';
    const allCodes: ElectiveCode[] = ['物', '化', '生', '史', '地', '政'];
    const probs = options.map((o) => {
      const codes = allCodes.filter((c) => c !== primary && o.label.includes(c));
      if (codes.length === 0) return o.weight;
      const avgZ = codes.reduce((s, c) => s + (zMap[c] ?? 0), 0) / codes.length;
      return o.weight * Math.exp(0.42 * clamp(avgZ, -2, 2));
    });
    return {
      options: blendWeights(options, probs, 0.9, 0.01),
    };
  }
  if (id === 'subject_33') {
    const zMap = getPreElectiveZMap(records);
    if (Object.keys(zMap).length === 0) return null;
    const probs = options.map((o) => {
      const code = ELECTIVE_NAME_TO_CODE[o.label.trim()];
      if (!code || zMap[code] === undefined) return o.weight;
      return o.weight * Math.exp(0.45 * clamp(zMap[code]!, -2, 2));
    });
    return {
      options: blendWeights(options, probs, 0.9, 0.02),
    };
  }

  // 6. Pre-selection subject + talent/habit grit -> Post-selection same subject (stationary in warped space)
  const postSpec = SUBJECT_POST_SPEC[id];
  if (postSpec) {
    const preLbl = firstResult(records, postSpec.preId);
    if (!preLbl) return null;
    const preVal = parseNumericLabel(preLbl, postSpec.max);
    if (preVal === null) return null;
    const traits = getStudentTraitProfile(records);
    const preSpecRef = SUBJECT_PRE_SPEC[postSpec.preId];
    const talentZ = getSubjectTalentZ(postSpec.key, traits);
    const personalEq =
      postSpec.baseMu + (preSpecRef ? talentZ * preSpecRef.talentScale * 0.45 : 0);
    const habitDrift = traits.grit * (postSpec.max === 150 ? 2.1 : 1.3);
    const preWarped = warpScore(preVal, postSpec.warp);
    const target = clamp(
      preWarped * postSpec.rho + personalEq * (1 - postSpec.rho) + postSpec.drift + habitDrift,
      postSpec.max * 0.12,
      warpScore(postSpec.max * 0.92, postSpec.warp)
    );
    const effSd = postSpec.sd * (0.55 + 0.45 * traits.volMult);
    const edges = postSpec.max === 150 ? SCORE_150_EDGES : SCORE_100_EDGES;
    const next =
      options.length === edges.length + 1
        ? reweightContinuous(
            options,
            cdfBinProbs(edges, target, effSd, {
              minBound: 0,
              maxBound: postSpec.max,
              ceilingWarp: postSpec.warp,
            }),
            0.1
          )
        : blendByParsedLabel(
            options,
            postSpec.max,
            target,
            effSd,
            0.1,
            postSpec.warp
          );
    return next ? { options: next } : null;
  }

  // 7. Grade-2 Peak 750 score <- Post-selection 6-subject total + school/class baseline + grit/specialty
  if (id === 'g2_peak_key' || id === 'g2_peak_reg') {
    const isKey = id === 'g2_peak_key';
    const isArts = getStudentTrack(records) === 'arts';
    const base = getSchool750Baseline(records, isKey);
    const est = estimatePostSixTotal(records);
    const traits = getStudentTraitProfile(records);
    const hasSchool =
      firstResult(records, 'high_school_level') !== null ||
      firstResult(records, 'key_class') !== null;
    if (est === null && !hasSchool && !traits.hasTalentOrHabit) return null;
    const specialtyShift =
      traits.specialty === '学科竞赛'
        ? 22
        : traits.specialty && ARTS_SPORTS_SPECIALTIES.has(traits.specialty)
          ? -14
          : 0;
    const rawTarget =
      est !== null ? est * 0.56 + base * 0.44 : base + traits.iq * 18 + traits.mem * 10;
    const target = clamp(rawTarget + traits.grit * 4 + specialtyShift, 240, isArts ? 658 : 690);
    const sd = (est !== null ? 54 : 64) * (0.7 + 0.3 * traits.volMult) * (isArts ? 0.94 : 1);
    const next = reweight750(options, target, sd, est !== null ? 0.12 : 0.22, isArts);
    return next ? { options: next } : null;
  }

  // 8. Sequential 750-pt exam chain: g2_peak -> mock1 (hard dip) -> mock2 -> mock3 -> gaokao (comeback / clutch!)
  const stageChains: Record<
    string,
    {
      prior: string[][];
      sd: number;
      gain: number;
      gritWeight: number;
      phyWeight: number;
      clutchWeight: number;
      baseAlpha: number;
    }
  > = {
    g3_mock1_key: {
      prior: [['g2_peak_key', 'g2_peak_reg']],
      sd: 22,
      gain: -10,
      gritWeight: 2.8,
      phyWeight: 0.8,
      clutchWeight: 0,
      baseAlpha: 0.08,
    },
    g3_mock1_reg: {
      prior: [['g2_peak_reg', 'g2_peak_key']],
      sd: 22,
      gain: -10,
      gritWeight: 2.8,
      phyWeight: 0.8,
      clutchWeight: 0,
      baseAlpha: 0.08,
    },
    g3_mock2_key: {
      prior: [
        ['g2_peak_key', 'g2_peak_reg'],
        ['g3_mock1_key', 'g3_mock1_reg'],
      ],
      sd: 19,
      gain: 7,
      gritWeight: 4.8,
      phyWeight: 1.5,
      clutchWeight: 0,
      baseAlpha: 0.06,
    },
    g3_mock2_reg: {
      prior: [
        ['g2_peak_reg', 'g2_peak_key'],
        ['g3_mock1_reg', 'g3_mock1_key'],
      ],
      sd: 19,
      gain: 7,
      gritWeight: 4.8,
      phyWeight: 1.5,
      clutchWeight: 0,
      baseAlpha: 0.06,
    },
    g3_mock3_key: {
      prior: [
        ['g2_peak_key', 'g2_peak_reg'],
        ['g3_mock1_key', 'g3_mock1_reg'],
        ['g3_mock2_key', 'g3_mock2_reg'],
      ],
      sd: 19,
      gain: 8,
      gritWeight: 4.8,
      phyWeight: 1.5,
      clutchWeight: 0,
      baseAlpha: 0.06,
    },
    g3_mock3_reg: {
      prior: [
        ['g2_peak_reg', 'g2_peak_key'],
        ['g3_mock1_reg', 'g3_mock1_key'],
        ['g3_mock2_reg', 'g3_mock2_key'],
      ],
      sd: 19,
      gain: 8,
      gritWeight: 4.8,
      phyWeight: 1.5,
      clutchWeight: 0,
      baseAlpha: 0.06,
    },
    gaokao_key: {
      prior: [
        ['g2_peak_key', 'g2_peak_reg'],
        ['g3_mock1_key', 'g3_mock1_reg'],
        ['g3_mock2_key', 'g3_mock2_reg'],
        ['g3_mock3_key', 'g3_mock3_reg'],
      ],
      sd: 22,
      gain: 15,
      gritWeight: 4.2,
      phyWeight: 1.5,
      clutchWeight: 1.0,
      baseAlpha: 0.06,
    },
    gaokao_reg: {
      prior: [
        ['g2_peak_reg', 'g2_peak_key'],
        ['g3_mock1_reg', 'g3_mock1_key'],
        ['g3_mock2_reg', 'g3_mock2_key'],
        ['g3_mock3_reg', 'g3_mock3_key'],
      ],
      sd: 22,
      gain: 15,
      gritWeight: 4.2,
      phyWeight: 1.5,
      clutchWeight: 1.0,
      baseAlpha: 0.06,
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
    const isArts = getStudentTrack(records) === 'arts';
    const schoolBase = getSchool750Baseline(records, isKey);
    const traits = getStudentTraitProfile(records);
    const rawGain =
      chain.gain +
      traits.grit * chain.gritWeight +
      traits.phy * chain.phyWeight +
      traits.clutch * chain.clutchWeight;
    const gain = taperStageGain(prev, rawGain, isArts);
    const target = clamp(
      prev * 0.86 + runningAvg * 0.1 + schoolBase * 0.04 + gain,
      240,
      isArts ? 662 : 695
    );
    const effSd = chain.sd * traits.volMult * (isArts ? 0.94 : 1);
    const next = reweight750(options, target, effSd, chain.baseAlpha, isArts);
    return next ? { options: next } : null;
  }

  // 9. Gaokao score (+ track + home province) -> Admitted university province
  if (id === 'admit_province') {
    return resolveAdmitProvinceWeights(options, records, ['gaokao_key', 'gaokao_reg']);
  }
  if (id === 'repeat_admit_province') {
    return resolveAdmitProvinceWeights(options, records, ['repeat_gaokao_score']);
  }

  // 10. Gaokao score (+ track rank-equivalence + mock delta) -> Repeat year willingness
  if (id === 'repeat_year' && options.length === 2) {
    const gk = getStageScore(records, ['gaokao_key', 'gaokao_reg']);
    if (gk === null) return null;
    const isArts = getStudentTrack(records) === 'arts';
    const eqGk = toScienceEquivScore(gk, isArts);
    let pYes = 16;
    if (eqGk >= 660) pYes = 3;
    else if (eqGk >= 620) pYes = 8;
    else if (eqGk >= 540) pYes = 14;
    else if (eqGk >= 420) pYes = 22;
    else if (eqGk >= 340) pYes = 17;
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

  // 11. Gaokao score + track ceiling + grit/composure -> Repeat-year Gaokao score
  if (id === 'repeat_gaokao_score') {
    const gk = getStageScore(records, ['gaokao_key', 'gaokao_reg']);
    if (gk === null) return null;
    const isArts = getStudentTrack(records) === 'arts';
    const eqGk = toScienceEquivScore(gk, isArts);
    const traits = getStudentTraitProfile(records);
    const baseGain =
      eqGk < 420 ? 45 : eqGk < 520 ? 38 : eqGk < 600 ? 28 : eqGk < 650 ? 18 : 8;
    const rawGain = baseGain + traits.grit * 7.5 + traits.clutch * 0.6 + traits.phy * 2;
    const gain = taperStageGain(gk, rawGain, isArts);
    const target = clamp(gk + gain, 260, isArts ? 662 : 695);
    const next = reweight750(options, target, 36 * traits.volMult * (isArts ? 0.94 : 1), 0.08, isArts);
    return next ? { options: next } : null;
  }

  return null;
}
