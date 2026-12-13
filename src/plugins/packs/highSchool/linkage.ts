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

// ===== Admitted major (science 58 & arts 17) score-tier + elective + specialty linkage =====
const SCI_EXCLUDE_685 = new Set([
  '水产养殖类', '林学', '林业工程类', '农业工程类', '农学类', '植物保护',
  '园艺学', '农业资源与环境', '动物科学', '动物医学', '护理学', '中医学',
  '中药学', '纺织工程类', '轻工类', '矿业工程类', '安全工程类', '公安类',
  '测绘工程类', '食品科学与工程', '制药工程类', '预防医学', '生物工程类',
]);

const SCI_EXCLUDE_650 = new Set([
  '水产养殖类', '护理学', '中医学', '中药学', '纺织工程类', '轻工类',
  '矿业工程类', '林业工程类', '林学', '植物保护', '园艺学', '农业工程类',
  '动物科学', '动物医学',
]);

const SCI_EXCLUDE_LOW = new Set([
  '天文学', '核工程类', '武器工程类', '地球物理学', '基础医学',
  '大气科学', '力学类', '海洋科学', '航空航天类',
]);

const SCI_REQUIRES_CHEM = new Set([
  '临床医学', '基础医学', '预防医学', '药学', '中药学', '化学',
  '化工类', '制药工程类', '材料科学与工程类', '生物科学', '生物工程类', '生物医学工程',
]);

const SCI_COMP_FAVORED = new Set([
  '数学', '物理学', '计算机科学与工程类', '化学', '生物科学', '统计学', '电子信息工程类',
]);

/** Relative weight profiles for science majors by score tier */
const SCI_MAJOR_WEIGHT_TOP: Record<string, number> = {
  计算机科学与工程类: 18, 电子信息工程类: 14, 自动化类: 9, 电气工程类: 8,
  数学: 10, 物理学: 9, 统计学: 7, 临床医学: 11, 航空航天类: 6, 核工程类: 4,
  建筑学: 5, 力学类: 4, 生物科学: 6, 化学: 5, 基础医学: 4, 生物医学工程: 5,
  仪器科学与工程类: 5, 能源动力工程类: 5, 机械工程类: 6, 材料科学与工程类: 4,
  天文学: 2.5, 海洋工程类: 2, 海洋科学: 2, 大气科学: 2, 地球物理学: 2,
  交通工程类: 3, 水利水电工程类: 2, 土木工程类: 2, 化工类: 2, 武器工程类: 2,
  环境科学与工程类: 1.5, 地理科学: 1.5, 地质学: 1.2, 生态学: 1.2, 药学: 2,
};

const SCI_MAJOR_WEIGHT_MID: Record<string, number> = {
  计算机科学与工程类: 14, 电子信息工程类: 12, 电气工程类: 10, 自动化类: 9,
  机械工程类: 10, 临床医学: 9, 数学: 6, 物理学: 5, 统计学: 5,
  材料科学与工程类: 6, 能源动力工程类: 6, 土木工程类: 6, 化工类: 5,
  建筑学: 4.5, 交通工程类: 5, 航空航天类: 4, 仪器科学与工程类: 4.5,
  生物医学工程: 4.5, 化学: 4, 生物科学: 4, 药学: 4.5, 水利水电工程类: 3.5,
  测绘工程类: 3, 环境科学与工程类: 3.5, 食品科学与工程: 3.5, 生物工程类: 3,
  力学类: 2.5, 安全工程类: 2.5, 制药工程类: 3, 地理科学: 2.5, 地质学: 2,
  大气科学: 1.8, 海洋科学: 1.8, 海洋工程类: 2, 核工程类: 2, 武器工程类: 1.8,
  地球物理学: 1.5, 基础医学: 2, 预防医学: 2.5, 中医学: 2.5, 中药学: 2,
  公安类: 3, 天文学: 1, 生态学: 1.8, 农学类: 1.5, 园艺学: 1.2, 植物保护: 1,
  农业工程类: 1.2, 林业工程类: 1, 农业资源与环境: 1.2, 动物科学: 1.2,
  动物医学: 1.8, 林学: 1, 水产养殖类: 0.8, 纺织工程类: 1.2, 轻工类: 1.5,
  矿业工程类: 1.5, 护理学: 1.5,
};

const SCI_MAJOR_WEIGHT_GEN: Record<string, number> = {
  计算机科学与工程类: 11, 电子信息工程类: 9, 机械工程类: 10, 电气工程类: 8,
  自动化类: 7, 土木工程类: 7, 护理学: 7, 药学: 6, 中医学: 5, 中药学: 4.5,
  临床医学: 5, 交通工程类: 5, 食品科学与工程: 5, 化工类: 5, 材料科学与工程类: 5,
  能源动力工程类: 4.5, 建筑学: 4, 环境科学与工程类: 4, 生物工程类: 3.5,
  制药工程类: 4, 测绘工程类: 3.5, 安全工程类: 3.5, 轻工类: 3.5, 纺织工程类: 3,
  生物医学工程: 3, 仪器科学与工程类: 3, 水利水电工程类: 3, 公安类: 3,
  数学: 3.5, 物理学: 2.5, 化学: 3, 生物科学: 3, 统计学: 3, 地理科学: 2.5,
  预防医学: 3, 动物医学: 3.5, 农学类: 3, 园艺学: 2.8, 动物科学: 2.5,
  植物保护: 2, 农业工程类: 2.2, 林业工程类: 2, 农业资源与环境: 2, 林学: 2,
  水产养殖类: 2, 矿业工程类: 2.5, 生态学: 2, 地质学: 2, 海洋工程类: 1.5,
  航空航天类: 1.2, 海洋科学: 1, 大气科学: 1, 力学类: 1, 基础医学: 1,
  地球物理学: 0.8, 核工程类: 0.8, 武器工程类: 0.8, 天文学: 0.5,
};

const ARTS_MAJOR_WEIGHT_TOP: Record<string, number> = {
  金融学类: 15, 经济学类: 13, 法学类: 14, 财政学类: 8, 经济与贸易类: 7,
  中国语言文学类: 10, 新闻传播学类: 8, 工商管理类: 7, 公共管理类: 6,
  政治学类: 5, 社会学类: 5, 外国语言文学类: 6, 历史学类: 4.5,
  哲学类: 3.5, 教育学类: 3, 马克思主义理论类: 2, 艺术学类: 1,
};

const ARTS_MAJOR_WEIGHT_MID: Record<string, number> = {
  法学类: 13, 中国语言文学类: 12, 工商管理类: 11, 金融学类: 10, 经济学类: 9,
  新闻传播学类: 9, 外国语言文学类: 9, 教育学类: 9, 公共管理类: 7,
  经济与贸易类: 7, 财政学类: 6, 历史学类: 4.5, 社会学类: 4, 政治学类: 3.5,
  马克思主义理论类: 3, 哲学类: 2.5, 艺术学类: 2,
};

const ARTS_MAJOR_WEIGHT_GEN: Record<string, number> = {
  工商管理类: 15, 教育学类: 14, 中国语言文学类: 11, 外国语言文学类: 10,
  经济与贸易类: 10, 新闻传播学类: 9, 法学类: 9, 公共管理类: 8, 金融学类: 7,
  财政学类: 5, 经济学类: 5, 艺术学类: 4, 历史学类: 2.5, 社会学类: 2,
  政治学类: 1.5, 马克思主义理论类: 1.5, 哲学类: 1,
};

function resolveAdmitMajorSciWeights(
  options: WheelOption[],
  records: Record<string, SpinRecord>,
  scoreIds: string[]
): DynamicWeightResult | null {
  const score = getStageScore(records, scoreIds);
  if (score === null) return null;

  let excluded: Set<string> | null = null;
  let weightMap: Record<string, number>;
  if (score >= 685) {
    excluded = SCI_EXCLUDE_685;
    weightMap = SCI_MAJOR_WEIGHT_TOP;
  } else if (score >= 650) {
    excluded = SCI_EXCLUDE_650;
    weightMap = SCI_MAJOR_WEIGHT_TOP;
  } else if (score >= 580) {
    weightMap = SCI_MAJOR_WEIGHT_MID;
  } else if (score >= 460) {
    weightMap = SCI_MAJOR_WEIGHT_GEN;
  } else {
    excluded = SCI_EXCLUDE_LOW;
    weightMap = SCI_MAJOR_WEIGHT_GEN;
  }

  const kept = excluded
    ? options.filter((o) => !excluded!.has(o.label.trim()))
    : options;
  const pool = kept.length >= 4 ? kept : options;

  const chosen = getChosenElectives(records);
  const lacksChem = Boolean(chosen && !chosen.has('化'));
  const specialty =
    firstResult(records, 'is_specialty') === '是'
      ? firstResult(records, 'specialty_type')
      : null;

  const knownVals = pool
    .map((o) => weightMap[o.label.trim()])
    .filter((v): v is number => v !== undefined && v > 0);
  const customFallback =
    knownVals.length > 0 ? knownVals.reduce((a, b) => a + b, 0) / knownVals.length : 3;

  const probs = pool.map((o) => {
    const lbl = o.label.trim();
    let w = weightMap[lbl] ?? customFallback;
    if (lacksChem && SCI_REQUIRES_CHEM.has(lbl)) w *= 0.08;
    if (specialty === '学科竞赛' && SCI_COMP_FAVORED.has(lbl)) w *= 3.2;
    return w;
  });

  return {
    options: reweightContinuous(pool, probs, 0.25),
  };
}

function resolveAdmitMajorArtsWeights(
  options: WheelOption[],
  records: Record<string, SpinRecord>,
  scoreIds: string[]
): DynamicWeightResult | null {
  const score = getStageScore(records, scoreIds);
  if (score === null) return null;

  const eq = toScienceEquivScore(score, true);
  const specialty =
    firstResult(records, 'is_specialty') === '是'
      ? firstResult(records, 'specialty_type')
      : null;
  const isArtExam = specialty === '美术' || specialty === '音乐' || specialty === '舞蹈';
  const isBroadcast = specialty === '播音主持';

  const weightMap =
    eq >= 670
      ? ARTS_MAJOR_WEIGHT_TOP
      : eq >= 585
        ? ARTS_MAJOR_WEIGHT_MID
        : ARTS_MAJOR_WEIGHT_GEN;

  // Non-arts-exam 640+ humanities students practically never enroll in 艺术学类
  const kept =
    eq >= 670 && !isArtExam && !isBroadcast
      ? options.filter((o) => o.label.trim() !== '艺术学类')
      : options;
  const pool = kept.length >= 4 ? kept : options;

  const knownVals = pool
    .map((o) => weightMap[o.label.trim()])
    .filter((v): v is number => v !== undefined && v > 0);
  const customFallback =
    knownVals.length > 0 ? knownVals.reduce((a, b) => a + b, 0) / knownVals.length : 5;

  const probs = pool.map((o) => {
    const lbl = o.label.trim();
    let w = weightMap[lbl] ?? customFallback;
    if (isArtExam && lbl === '艺术学类') w *= 9;
    if (isBroadcast && lbl === '新闻传播学类') w *= 4.5;
    if (isBroadcast && lbl === '艺术学类') w *= 4;
    return w;
  });

  return {
    options: reweightContinuous(pool, probs, 0.25),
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

function parseTierCode(label: string | null): string | null {
  if (!label) return null;
  const m = label.trim().match(/^(SSS|[SABCDE])(?:\b|[\s(（])/);
  const code = m ? m[1] : label.trim();
  return code in VIDEO_TIER_Z ? code : null;
}

function parseTierZ(label: string | null): number {
  const code = parseTierCode(label);
  return code ? (VIDEO_TIER_Z[code] ?? 0) : 0;
}

/** Light-bell 7-tier (1:3:4:5:4:3:2) zero-mean scores for appearance & economy */
const LIGHT_BELL_Z: Record<string, number> = {
  SSS: 1.85,
  S: 1.25,
  A: 0.65,
  B: 0.05,
  C: -0.55,
  D: -1.15,
  E: -1.75,
};

function parseLightBellZ(label: string | null): number {
  const code = parseTierCode(label);
  return code ? (LIGHT_BELL_Z[code] ?? 0) : 0;
}

const PHYSIQUE_JOIN_SPORTS: Record<string, number> = {
  SSS: 74,
  S: 54,
  A: 42,
  B: 32,
  C: 20,
  D: 10,
  E: 4,
};

const PHYSIQUE_SPORTS_RANK: Record<string, number[]> = {
  SSS: [18, 15, 14, 18, 17, 18],
  S: [9, 9, 9, 15, 20, 38],
  A: [5, 5, 6, 11, 17, 56],
  B: [2.5, 3, 4, 8.5, 14, 68],
  C: [0.8, 1.2, 2, 5, 11, 80],
  D: [0.2, 0.4, 0.8, 2.6, 7, 89],
  E: [0.1, 0.2, 0.4, 1.3, 4, 94],
};

const OUTGOING_SOCIAL = new Set(['社牛', '话痨', '自来熟']);
const INTROVERT_SOCIAL = new Set(['社恐', '独行侠', '高冷', '闷骚']);

/** Standard-normal quantile cutpoints for friend_count [0:5%, 1:20%, 2:30%, 3:30%, 一大群:15%] */
const FRIEND_COUNT_EDGES = [-1.645, -0.674, 0.126, 1.036];
/** Standard-normal quantile cutpoints for best_friend_rel (descending: 高山流水 15% .. 狠心决裂 5%) */
const BEST_FRIEND_EDGES = [-1.645, -0.674, 0.253, 1.036];

/** Zero-sum social_trait sociability scores (sum = 0 across 9 equal-weight traits) */
const SOCIAL_FRIEND_Z: Record<string, number> = {
  社牛: 1.15,
  自来熟: 0.75,
  话痨: 0.55,
  过度礼貌: -0.05,
  慢热: -0.2,
  闷骚: -0.25,
  高冷: -0.55,
  社恐: -0.65,
  独行侠: -0.75,
};

/** Zero-sum social_trait dating propensity scores (sum = 0 across 9 equal-weight traits) */
const SOCIAL_DATE_Z: Record<string, number> = {
  社牛: 0.65,
  自来熟: 0.48,
  话痨: 0.25,
  闷骚: -0.05,
  过度礼貌: -0.1,
  慢热: -0.15,
  高冷: -0.25,
  社恐: -0.4,
  独行侠: -0.43,
};

const LOVE_COUNT_OUTCOME_SHIFT: Record<string, number> = {
  '1次': 0.42,
  '2次': -0.1,
  '3次': -0.55,
  '4次': -1.0,
  '5次及以上': -1.35,
};

/** Ordered parent education z-scores (mean ≈ 0 under census 1/15/38/22/11/11/2%) */
const PARENT_EDU_Z: Record<string, number> = {
  文盲: -2.0,
  小学: -1.1,
  初中: -0.35,
  高中或中专: 0.3,
  大学专科: 0.9,
  大学本科: 1.35,
  研究生: 2.0,
};

const HOMETOWN_EDU_SHIFT: Record<string, number> = {
  省会城市: 0.72,
  普通地级市: 0.28,
  县城城区: -0.1,
  乡镇农村: -0.51,
};

const HOMETOWN_DIST_SHIFT: Record<string, number> = {
  省会城市: -0.26,
  普通地级市: -0.28,
  县城城区: -0.4,
  乡镇农村: 0.62,
};

const HOME_DISTANCE_RANK: Record<string, number> = {
  '不到100m': -1.5,
  '1km以内': -0.9,
  '1-3km': -0.3,
  '3-10km': 0.2,
  '10-30km': 0.8,
  '30km以外': 1.4,
};

/** Relative middle-school tier standing vs expected tier per high-school level (鸡头凤尾) */
const MID_STANDING: Record<string, number> = {
  SSS: 2.25,
  S: 1.5,
  A: 0.75,
  B: 0,
  C: -0.75,
  D: -1.45,
  E: -2.05,
};

const SCHOOL_EXPECTED_MID: Record<string, number> = {
  省级重点: 1.25,
  市级重点: 0.55,
  次级水平: 0.02,
  一般水平: -0.45,
  差点没考上: -1.1,
};

const SUBJECT_NAME_TO_KEY: Record<string, string> = {
  数学: 'math',
  语文: 'chinese',
  英语: 'english',
  物理: 'physics',
  化学: 'chemistry',
  生物: 'biology',
  历史: 'history',
  地理: 'geography',
  政治: 'politics',
};

const SUBJECT_NAME_TO_PRE_ID: Record<string, string> = {
  数学: 'score_pre_math',
  语文: 'score_pre_chinese',
  英语: 'score_pre_english',
  物理: 'score_pre_physics',
  化学: 'score_pre_chemistry',
  生物: 'score_pre_biology',
  历史: 'score_pre_history',
  地理: 'score_pre_geography',
  政治: 'score_pre_politics',
};

const MATH_SPEED_RANK: Record<string, number> = {
  '0': -1.9,
  '1': -1.1,
  '2-3': -0.4,
  '4-5': 0.2,
  '6-10': 0.9,
  '10道以上': 1.6,
};

const DISLIKED_ADJUST_MAJORS = new Set([
  '土木工程类', '环境科学与工程类', '化工类', '材料科学与工程类',
  '矿业工程类', '水产养殖类', '林学', '农学类', '护理学',
  '哲学类', '历史学类', '马克思主义理论类', '地质学', '测绘工程类',
]);

const DREAM_MAJORS = new Set([
  '计算机科学与工程类', '电子信息工程类', '电气工程类', '自动化类',
  '临床医学', '金融学类', '经济学类', '法学类',
]);

function getAveragePreScoreZ(records: Record<string, SpinRecord>): number | null {
  let sum = 0;
  let count = 0;
  for (const [preId, spec] of Object.entries(SUBJECT_PRE_SPEC)) {
    const lbl = firstResult(records, preId);
    if (!lbl) continue;
    const val = parseNumericLabel(lbl, spec.max);
    if (val === null) continue;
    sum += clamp((val - spec.mu) / Math.max(8, spec.condSd), -2.4, 2.4);
    count++;
  }
  return count > 0 ? sum / count : null;
}

function getHeightWeightZ(records: Record<string, SpinRecord>): { hZ: number; bmiZ: number } | null {
  const isMale = firstResult(records, 'gender') !== '女';
  const hLbl = firstResult(records, isMale ? 'height_m' : 'height_f');
  const wLbl = firstResult(records, isMale ? 'weight_m' : 'weight_f');
  if (!hLbl && !wLbl) return null;
  const cm = hLbl
    ? ((isMale ? HEIGHT_M_MID[hLbl] : HEIGHT_F_MID[hLbl]) ?? parseNumericLabel(hLbl, 210))
    : null;
  const kg = wLbl ? parseNumericLabel(wLbl, 120) : null;
  const hMean = isMale ? 173.5 : 161.5;
  const hSd = isMale ? 6.0 : 5.6;
  const hZ = cm !== null ? clamp((cm - hMean) / hSd, -2.5, 2.5) : 0;
  let bmiZ = 0;
  if (cm !== null && kg !== null && cm > 100) {
    const hm = cm / 100;
    const bmi = kg / (hm * hm);
    const med = isMale ? 21.6 : 20.4;
    bmiZ = clamp(Math.log(Math.max(12, bmi) / med) / 0.14, -2.5, 2.5);
  }
  return { hZ, bmiZ };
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

  // 0a2. Hometown -> Parent education, Family -> Economy & Family relation, Hometown -> Home distance
  if (id === 'parent_edu') {
    const ht = firstResult(records, 'hometown_type');
    const shift = ht ? HOMETOWN_EDU_SHIFT[ht] : undefined;
    if (shift === undefined) return null;
    const probs = options.map((o) => {
      const z = PARENT_EDU_Z[o.label.trim()] ?? 0;
      return o.weight * Math.exp(shift * z * 0.7);
    });
    return { options: reweightContinuous(options, probs, 0) };
  }
  if (id === 'economy' && options.length === 7) {
    const ht = firstResult(records, 'hometown_type');
    const famBg = firstResult(records, 'family_bg');
    const edus = allResults(records, 'parent_edu');
    if (!ht && !famBg && edus.length === 0) return null;
    const eduVals = edus
      .map((e) => PARENT_EDU_Z[e])
      .filter((v): v is number => v !== undefined);
    const avgEduZ =
      eduVals.length > 0 ? eduVals.reduce((a, b) => a + b, 0) / eduVals.length : 0;
    let zEcon = avgEduZ * 0.36;
    if (ht === '省会城市') zEcon += 0.28;
    else if (ht === '普通地级市') zEcon += 0.1;
    else if (ht === '县城城区') zEcon -= 0.06;
    else if (ht === '乡镇农村') zEcon -= 0.22;
    if (famBg === '正常家庭') zEcon += 0.08;
    else if (famBg === '孤儿') zEcon -= 0.55;
    else if (famBg === '单亲家庭') zEcon -= 0.22;
    else if (famBg === '留守家庭') zEcon -= 0.24;
    else if (famBg === '弟弟妹妹众多') zEcon -= 0.26;
    zEcon = clamp(zEcon, -1.4, 1.4);
    const probs = options.map((o) => {
      const z = parseLightBellZ(o.label);
      return o.weight * Math.exp(zEcon * z * 0.3);
    });
    return { options: reweightContinuous(options, probs, 0) };
  }
  if (id === 'family_relation' && options.length === 7) {
    const famBg = firstResult(records, 'family_bg');
    const econLbl = firstResult(records, 'economy');
    if (!famBg && !econLbl) return null;
    let zRel = parseLightBellZ(econLbl) * 0.16;
    if (famBg === '正常家庭') zRel += 0.2;
    else if (famBg === '重组家庭') zRel -= 0.45;
    else if (famBg === '留守家庭') zRel -= 0.3;
    else if (famBg === '单亲家庭') zRel -= 0.22;
    else if (famBg === '弟弟妹妹众多') zRel -= 0.12;
    zRel = clamp(zRel, -1.2, 1.2);
    const probs = options.map((o) => {
      const z = parseLightBellZ(o.label);
      return o.weight * Math.exp(zRel * z * 0.28);
    });
    return { options: reweightContinuous(options, probs, 0) };
  }
  if (id === 'home_distance') {
    const ht = firstResult(records, 'hometown_type');
    const shift = ht ? HOMETOWN_DIST_SHIFT[ht] : undefined;
    if (shift === undefined) return null;
    const probs = options.map((o) => {
      const r = HOME_DISTANCE_RANK[o.label.trim()] ?? 0;
      return o.weight * Math.exp(shift * r * 0.85);
    });
    return { options: reweightContinuous(options, probs, 0) };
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

  // 0c. Punishment reason exclusions + trait/schedule-aligned weighting
  if (id === 'punish_reason') {
    const blocked = new Set<string>();
    const boarding = firstResult(records, 'boarding');
    const dated = firstResult(records, 'dated');
    if (boarding === '否') blocked.add('宿舍夜聊违规');
    if (dated === '否') blocked.add('早恋被抓');
    const kept = blocked.size > 0 ? options.filter((o) => !blocked.has(o.label.trim())) : options;
    const pool = kept.length > 0 ? kept : options;

    const traits = getStudentTraitProfile(records);
    const mgmt = firstResult(records, 'school_management');
    const bedLbl = firstResult(records, 'bed_time');
    const bedMin = bedLbl ? parseClockMinutes(bedLbl, true) : null;
    const lateSleeper = bedMin !== null && bedMin >= 24 * 60 + 30;
    const tAtt = firstResult(records, 'teacher_attitude');
    const avgZ = getAveragePreScoreZ(records) ?? 0;

    const probs = pool.map((o) => {
      const lbl = o.label.trim();
      let mult = 1;
      if (lbl === '顶撞老师') {
        if (traits.habits.has('杠精') || traits.habits.has('嘴硬') || traits.emotions.has('易怒')) mult *= 2.8;
        if (tAtt === '刻意回避') mult *= 1.6;
        if (traits.habits.has('老好人') || traits.habits.has('讨好型')) mult *= 0.25;
      } else if (lbl === '课堂睡觉屡教不改') {
        if (lateSleeper) mult *= 2.4;
        if (traits.habits.has('爱摆烂') || traits.habits.has('摸鱼')) mult *= 2.0;
        if (traits.habits.has('卷王')) mult *= 0.35;
      } else if (lbl === '迟到早退过多') {
        if (boarding === '否') mult *= 1.9;
        if (traits.habits.has('拖延症') || traits.habits.has('慢半拍')) mult *= 2.2;
      } else if (lbl === '早恋被抓') {
        if (mgmt === '衡水模式' || mgmt === '纪律严苛') mult *= 2.3;
      } else if (lbl === '抄作业被抓') {
        if (traits.habits.has('拖延症') || traits.habits.has('爱摆烂') || traits.habits.has('摸鱼') || traits.habits.has('怕麻烦')) mult *= 2.1;
        if (avgZ > 0.6) mult *= 0.4;
      } else if (lbl === '打架斗殴') {
        if (traits.emotions.has('易怒') || traits.habits.has('急性子')) mult *= 2.4;
        if (traits.phy > 0.5) mult *= 1.6;
        if (traits.phy < -0.6) mult *= 0.35;
      } else if (lbl === '考试作弊') {
        if (avgZ < -0.4 && traits.emotions.has('焦虑')) mult *= 2.0;
        if (avgZ > 0.7) mult *= 0.3;
      } else if (lbl === '翻墙出校') {
        if (boarding === '是') mult *= 1.6;
        if (mgmt === '衡水模式' || mgmt === '纪律严苛') mult *= 1.5;
      }
      return o.weight * mult;
    });
    return { options: reweightContinuous(pool, probs, 0) };
  }

  // 0c2. Post-selection subject rep: filter unchosen electives + favor strongest subjects!
  if (id === 'rep_post') {
    const chosen = getChosenElectives(records);
    const kept = chosen
      ? options.filter((o) => {
          const code = ELECTIVE_NAME_TO_CODE[o.label.trim()];
          return !code || chosen.has(code);
        })
      : options;
    const pool = kept.length > 0 ? kept : options;
    let hasScore = false;
    const probs = pool.map((o) => {
      const preId = SUBJECT_NAME_TO_PRE_ID[o.label.trim()];
      const spec = preId ? SUBJECT_PRE_SPEC[preId] : undefined;
      const lbl = preId ? firstResult(records, preId) : null;
      const val = lbl && spec ? parseNumericLabel(lbl, spec.max) : null;
      if (val !== null && spec) {
        hasScore = true;
        const z = clamp((val - spec.mu) / Math.max(8, spec.condSd), -2.2, 2.4);
        return o.weight * Math.exp(0.85 * z);
      }
      return o.weight;
    });
    if (hasScore) {
      return { options: reweightContinuous(pool, probs, 0) };
    }
    return pool.length < options.length ? { options: pool } : null;
  }

  // 0c3. Pre-selection subject rep: gentle tilt toward talent-strong subjects
  if (id === 'rep_pre') {
    const traits = getStudentTraitProfile(records);
    if (!traits.hasTalentOrHabit) return null;
    const probs = options.map((o) => {
      const key = SUBJECT_NAME_TO_KEY[o.label.trim()];
      if (!key) return o.weight;
      const tz = clamp(getSubjectTalentZ(key, traits), -2, 2);
      return o.weight * Math.exp(0.45 * tz);
    });
    return { options: reweightContinuous(options, probs, 0) };
  }

  // 0c4. Cadre & subject-rep participation + role matching
  if ((id === 'run_cadre_pre' || id === 'run_cadre_post') && options.length === 2) {
    const social = firstResult(records, 'social_trait');
    const eqLbl = firstResult(records, 'eq');
    const expLbl = firstResult(records, 'expression');
    const keyClass = firstResult(records, 'key_class');
    const traits = getStudentTraitProfile(records);
    if (!social && !eqLbl && !expLbl && !traits.hasTalentOrHabit) return null;

    const isPost = id === 'run_cadre_post';
    let logit = isPost ? -1.55 : -1.2;
    logit += parseTierZ(eqLbl) * 0.34 + parseTierZ(expLbl) * 0.24 + traits.grit * 0.22;
    if (social && OUTGOING_SOCIAL.has(social)) logit += 0.6;
    else if (social && INTROVERT_SOCIAL.has(social)) logit -= 0.58;
    if (keyClass === '是') logit += 0.16;
    if (traits.habits.has('爱操心') || traits.habits.has('劳模')) logit += 0.28;
    if (traits.habits.has('怕麻烦') || traits.habits.has('爱摆烂') || traits.habits.has('摸鱼')) logit -= 0.4;
    if (isPost) {
      const prevCadre = firstResult(records, 'run_cadre_pre');
      if (prevCadre === '是') logit += 0.92;
      else if (prevCadre === '否') logit -= 0.28;
    }
    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 3, 72);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.92, 0.02) };
  }

  if (id === 'cadre' || id === 'cadre_post') {
    const social = firstResult(records, 'social_trait');
    const eqZ = parseTierZ(firstResult(records, 'eq'));
    const expZ = parseTierZ(firstResult(records, 'expression'));
    const keyClass = firstResult(records, 'key_class');
    const traits = getStudentTraitProfile(records);
    const avgZ = id === 'cadre_post' ? (getAveragePreScoreZ(records) ?? 0) : 0;
    if (!social && !traits.hasTalentOrHabit && !keyClass) return null;

    const probs = options.map((o) => {
      const lbl = o.label.trim();
      let s = 0;
      if (lbl === '班长' || lbl === '团支书') {
        s = eqZ * 0.45 + expZ * 0.35 + (social && OUTGOING_SOCIAL.has(social) ? 0.5 : 0) + traits.grit * 0.18;
      } else if (lbl === '学习委员') {
        s = traits.iq * 0.55 + traits.grit * 0.35 + (keyClass === '是' ? 0.35 : 0) + avgZ * 0.7;
      } else if (lbl === '文体委员') {
        s =
          traits.phy * 0.5 +
          (traits.specialty && ARTS_SPORTS_SPECIALTIES.has(traits.specialty) ? 1.1 : 0) +
          (traits.emotions.has('元气') ? 0.4 : 0);
      } else if (lbl === '纪律委员') {
        s =
          (traits.habits.has('强迫症') || traits.habits.has('完美主义') || traits.habits.has('爱操心') ? 0.55 : 0) +
          (traits.emotions.has('易怒') || social === '高冷' ? 0.35 : 0);
      } else if (lbl === '心理委员') {
        s =
          eqZ * 0.5 +
          (traits.habits.has('老好人') || traits.emotions.has('松弛') || traits.emotions.has('乐观') || traits.emotions.has('多愁善感') ? 0.55 : 0);
      } else if (lbl === '组织委员') {
        s = (social && OUTGOING_SOCIAL.has(social) ? 0.55 : 0) + expZ * 0.25 + (traits.habits.has('爱操心') ? 0.35 : 0);
      } else if (lbl === '卫生委员') {
        s = (traits.habits.has('强迫症') || traits.habits.has('完美主义') || traits.habits.has('劳模') ? 0.55 : 0);
      }
      return o.weight * Math.exp(clamp(s, -2, 2.4));
    });
    return { options: reweightContinuous(options, probs, 0) };
  }

  if ((id === 'run_rep_pre' || id === 'run_rep_post') && options.length === 2) {
    const social = firstResult(records, 'social_trait');
    const eqLbl = firstResult(records, 'eq');
    const traits = getStudentTraitProfile(records);
    if (!social && !eqLbl && !traits.hasTalentOrHabit) return null;

    const isPost = id === 'run_rep_post';
    let logit = isPost ? -1.52 : -1.16;
    logit += parseTierZ(eqLbl) * 0.2 + traits.grit * 0.26 + Math.max(traits.iq, traits.mem, traits.exp) * 0.22;
    if (traits.habits.has('怕麻烦') || traits.habits.has('爱摆烂') || traits.habits.has('摸鱼')) logit -= 0.4;
    if (social === '社恐' || social === '独行侠') logit -= 0.32;
    if (isPost) {
      const prevRep = firstResult(records, 'run_rep_pre');
      if (prevRep === '是') logit += 0.8;
      else if (prevRep === '否') logit -= 0.22;
      const avgZ = getAveragePreScoreZ(records);
      if (avgZ !== null) logit += avgZ * 0.4;
    }
    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 3, 68);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.92, 0.02) };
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

  // 0d2. Talent / physique / economy / school -> Specialty probability & type (no contradictions!)
  if (id === 'is_specialty' && options.length === 2) {
    const phyCode = parseTierCode(firstResult(records, 'physique'));
    const iqCode = parseTierCode(firstResult(records, 'iq'));
    const expCode = parseTierCode(firstResult(records, 'expression'));
    const appCode = parseTierCode(firstResult(records, 'appearance'));
    const econLbl = firstResult(records, 'economy');
    const school = firstResult(records, 'high_school_level');
    if (!phyCode && !iqCode && !expCode && !appCode && !econLbl && !school) return null;

    const phyLogit: Record<string, number> = {
      SSS: 1.15, S: 0.48, A: 0.08, B: -0.05, C: -0.18, D: -0.35, E: -0.55,
    };
    const isKeySchool = school === '省级重点' || school === '市级重点';
    let logit = -2.2;
    if (phyCode) logit += phyLogit[phyCode] ?? 0;
    if (iqCode === 'SSS') logit += isKeySchool ? 0.95 : 0.4;
    else if (iqCode === 'S' && school === '省级重点') logit += 0.35;
    if (expCode === 'SSS') logit += 0.65;
    else if (expCode === 'S') logit += 0.25;
    else if (expCode === 'E') logit -= 0.18;
    if (appCode === 'SSS') logit += 0.55;
    else if (appCode === 'S') logit += 0.24;
    else if (appCode === 'E') logit -= 0.16;

    const econZ = parseLightBellZ(econLbl);
    // Arts bootcamps correlate with family resources; sports/olympiad talent softens low-economy barrier
    const lowCostTalent = phyCode === 'SSS' || phyCode === 'S' || iqCode === 'SSS';
    logit += econZ * (lowCostTalent ? 0.12 : 0.26);
    if (school === '一般水平' || school === '差点没考上') logit += 0.12;
    else if (isKeySchool && iqCode !== 'SSS' && iqCode !== 'S') logit -= 0.12;

    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 3, 52);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return {
      options: blendWeights(options, probs, 0.94, 0.02),
    };
  }

  if (id === 'specialty_type') {
    const phyCode = parseTierCode(firstResult(records, 'physique'));
    const iqCode = parseTierCode(firstResult(records, 'iq'));
    const expCode = parseTierCode(firstResult(records, 'expression'));
    const appCode = parseTierCode(firstResult(records, 'appearance'));
    const memZ = parseTierZ(firstResult(records, 'memory'));
    const econZ = parseLightBellZ(firstResult(records, 'economy'));
    const school = firstResult(records, 'high_school_level');
    const keyClass = firstResult(records, 'key_class');
    const social = firstResult(records, 'social_trait');
    const emotions = new Set(allResults(records, 'emotion_traits'));
    if (!phyCode && !iqCode && !expCode && !appCode && !school && !social) return null;

    // Hard contradiction exclusions
    const blocked = new Set<string>();
    if (phyCode === 'D' || phyCode === 'E') {
      blocked.add('体育');
      blocked.add('舞蹈');
    }
    if (expCode === 'E' || (expCode === 'D' && social && INTROVERT_SOCIAL.has(social))) {
      blocked.add('播音主持');
    }
    if (iqCode === 'D' || iqCode === 'E' || school === '差点没考上') {
      blocked.add('学科竞赛');
    }
    const kept = options.filter((o) => !blocked.has(o.label.trim()));
    const pool = kept.length >= 2 ? kept : options;

    const phySports: Record<string, number> = { SSS: 1.8, S: 1.05, A: 0.3, B: -0.25, C: -1.0 };
    const phyDance: Record<string, number> = { SSS: 0.75, S: 0.45, A: 0.2, B: -0.05, C: -0.65 };
    const iqComp: Record<string, number> = { SSS: 2.35, S: 1.35, A: 0.25, B: -0.7, C: -1.5 };
    const expHost: Record<string, number> = { SSS: 1.6, S: 0.95, A: 0.25, B: -0.15, C: -0.65, D: -1.3 };
    const appBonus: Record<string, number> = { SSS: 0.85, S: 0.5, A: 0.2, B: 0, C: -0.25, D: -0.55, E: -0.85 };

    const probs = pool.map((o) => {
      const lbl = o.label.trim();
      let score = 0;
      if (lbl === '体育') {
        score = -0.35 + (phyCode ? (phySports[phyCode] ?? 0) : 0) + (emotions.has('元气') ? 0.25 : 0);
      } else if (lbl === '学科竞赛') {
        score =
          -0.95 +
          (iqCode ? (iqComp[iqCode] ?? 0) : 0) +
          (school === '省级重点' ? 1.1 : school === '市级重点' ? 0.45 : school === '一般水平' ? -0.9 : 0) +
          (keyClass === '是' ? 0.5 : 0);
      } else if (lbl === '播音主持') {
        score =
          -0.25 +
          (expCode ? (expHost[expCode] ?? 0) : 0) +
          (appCode ? (appBonus[appCode] ?? 0) * 0.75 : 0) +
          (social && OUTGOING_SOCIAL.has(social) ? 0.5 : social && INTROVERT_SOCIAL.has(social) ? -0.85 : 0);
      } else if (lbl === '舞蹈') {
        score =
          -0.15 +
          (phyCode ? (phyDance[phyCode] ?? 0) : 0) +
          (appCode ? (appBonus[appCode] ?? 0) * 0.85 : 0) +
          econZ * 0.2;
      } else if (lbl === '音乐') {
        score =
          (expCode ? (VIDEO_TIER_Z[expCode] ?? 0) * 0.3 : 0) +
          memZ * 0.2 +
          econZ * 0.3 +
          (emotions.has('多愁善感') || emotions.has('元气') ? 0.2 : 0);
      } else if (lbl === '美术') {
        score = 0.05 + econZ * 0.25;
      }
      return o.weight * Math.exp(clamp(score, -3.5, 4.0));
    });

    return {
      options: reweightContinuous(pool, probs, 0),
    };
  }

  // 0e. Specialty + physique/expression -> sports meet & arts participation / placement
  if (id === 'join_sports' && options.length === 2) {
    const isSportsSpec =
      firstResult(records, 'is_specialty') === '是' &&
      firstResult(records, 'specialty_type') === '体育';
    const phyCode = parseTierCode(firstResult(records, 'physique'));
    if (!isSportsSpec && !phyCode) return null;
    const traits = getStudentTraitProfile(records);
    const social = firstResult(records, 'social_trait');
    let pYes = isSportsSpec
      ? phyCode === 'SSS'
        ? 92
        : 85
      : (phyCode ? PHYSIQUE_JOIN_SPORTS[phyCode] : 33) ?? 33;
    if (!isSportsSpec) {
      if (traits.emotions.has('元气') || (social && OUTGOING_SOCIAL.has(social))) pYes += 5;
      if (traits.habits.has('爱摆烂') || traits.habits.has('怕麻烦')) pYes -= 5;
    }
    pYes = clamp(pYes, 3, 94);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.94, 0.02) };
  }
  if (id === 'sports_event') {
    const hw = getHeightWeightZ(records);
    const traits = getStudentTraitProfile(records);
    if (!hw && !traits.hasTalentOrHabit) return null;
    const hZ = hw?.hZ ?? 0;
    const bmiZ = hw?.bmiZ ?? 0;
    const probs = options.map((o) => {
      const lbl = o.label.trim();
      let s = 0;
      if (lbl === '铅球') {
        s = bmiZ * 1.15 + hZ * 0.25 + (bmiZ < -1 ? -0.8 : 0);
      } else if (lbl === '跳高' || lbl === '跳远') {
        s = hZ * 0.8 - bmiZ * 0.55;
      } else if (lbl === '100m' || lbl === '200m') {
        s = hZ * 0.35 - Math.abs(bmiZ - 0.1) * 0.3;
      } else if (lbl === '800m' || lbl === '1500m' || lbl === '3000m') {
        s = -bmiZ * 0.65 + traits.phy * 0.22;
      } else if (lbl === '400m') {
        s = hZ * 0.2 - bmiZ * 0.35;
      }
      return o.weight * Math.exp(clamp(s, -2.2, 2.2));
    });
    return { options: reweightContinuous(options, probs, 0) };
  }

  if (id === 'sports_rank' && options.length === 6) {
    const isSportsSpec =
      firstResult(records, 'is_specialty') === '是' &&
      firstResult(records, 'specialty_type') === '体育';
    const phyCode = parseTierCode(firstResult(records, 'physique'));
    if (!isSportsSpec && !phyCode) return null;
    const probs = isSportsSpec
      ? phyCode === 'SSS'
        ? [32, 22, 16, 14, 10, 6]
        : [22, 19, 16, 18, 13, 12]
      : (phyCode ? PHYSIQUE_SPORTS_RANK[phyCode] : undefined);
    if (!probs) return null;
    return {
      options: reweightContinuous(options, probs, 0.08),
    };
  }
  if (id === 'join_arts' && options.length === 2) {
    const sp = firstResult(records, 'specialty_type');
    const isArtsSpec =
      firstResult(records, 'is_specialty') === '是' && Boolean(sp && ARTS_SPECIALTIES.has(sp));
    const expCode = parseTierCode(firstResult(records, 'expression'));
    const appCode = parseTierCode(firstResult(records, 'appearance'));
    const social = firstResult(records, 'social_trait');
    if (!isArtsSpec && !expCode && !appCode && !social) return null;
    let pYes = isArtsSpec ? 76 : 23;
    if (!isArtsSpec) {
      if (expCode) pYes += (VIDEO_TIER_Z[expCode] ?? 0) * 6;
      if (appCode) pYes += (LIGHT_BELL_Z[appCode] ?? 0) * 4;
      if (social && OUTGOING_SOCIAL.has(social)) pYes += 7;
      else if (social && INTROVERT_SOCIAL.has(social)) pYes -= 7;
    }
    pYes = clamp(pYes, 4, 85);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.92, 0.02) };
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

  // 0e2. Personality, appearance & family -> friendships & romance (dated, love_count, love_outcome)
  if (id === 'friend_count' && options.length === 5) {
    const social = firstResult(records, 'social_trait');
    const eqLbl = firstResult(records, 'eq');
    const expLbl = firstResult(records, 'expression');
    const appLbl = firstResult(records, 'appearance');
    const traits = getStudentTraitProfile(records);
    if (!social && !eqLbl && !expLbl && !appLbl && !traits.hasTalentOrHabit) return null;

    let zSoc =
      (social ? (SOCIAL_FRIEND_Z[social] ?? 0) : 0) +
      parseTierZ(eqLbl) * 0.32 +
      parseTierZ(expLbl) * 0.16 +
      parseLightBellZ(appLbl) * 0.1;
    if (traits.emotions.has('元气') || traits.emotions.has('乐观') || traits.emotions.has('松弛')) zSoc += 0.22;
    if (
      traits.emotions.has('抑郁') ||
      traits.emotions.has('麻木') ||
      traits.emotions.has('面无表情') ||
      traits.emotions.has('易怒')
    ) {
      zSoc -= 0.22;
    }
    if (traits.habits.has('老好人') || traits.habits.has('讨好型')) zSoc += 0.18;
    if (traits.habits.has('杠精') || traits.habits.has('记仇')) zSoc -= 0.22;
    zSoc = clamp(zSoc, -1.7, 1.7);

    const probs = cdfBinProbs(FRIEND_COUNT_EDGES, zSoc, 0.72);
    return {
      options: reweightContinuous(options, probs, 0.12),
    };
  }

  if (id === 'best_friend_rel' && options.length === 5) {
    const eqLbl = firstResult(records, 'eq');
    const famRelLbl = firstResult(records, 'family_relation');
    const social = firstResult(records, 'social_trait');
    const fCount = firstResult(records, 'friend_count');
    const traits = getStudentTraitProfile(records);
    if (!eqLbl && !famRelLbl && !social && !traits.hasTalentOrHabit) return null;

    let zBond = parseTierZ(eqLbl) * 0.36 + parseLightBellZ(famRelLbl) * 0.16;
    if (
      traits.emotions.has('乐观') ||
      traits.emotions.has('元气') ||
      traits.emotions.has('松弛') ||
      traits.emotions.has('多愁善感')
    ) {
      zBond += 0.22;
    }
    if (
      traits.emotions.has('易怒') ||
      traits.emotions.has('麻木') ||
      traits.emotions.has('悲观') ||
      traits.emotions.has('面无表情')
    ) {
      zBond -= 0.22;
    }
    if (traits.habits.has('老好人') || traits.habits.has('爱操心')) zBond += 0.22;
    if (traits.habits.has('杠精') || traits.habits.has('记仇') || traits.habits.has('嘴硬')) zBond -= 0.28;
    if (social === '慢热' || social === '闷骚') zBond += 0.14;
    else if (social === '社牛') zBond += 0.08;
    else if (social === '独行侠' || social === '过度礼貌') zBond -= 0.18;
    if (fCount === '1') zBond += 0.16;
    zBond = clamp(zBond, -1.5, 1.5);

    const probs = cdfBinProbs(BEST_FRIEND_EDGES, zBond, 0.84, { descending: true });
    return {
      options: reweightContinuous(options, probs, 0.12),
    };
  }

  if (id === 'dated' && options.length === 2) {
    const appLbl = firstResult(records, 'appearance');
    const eqLbl = firstResult(records, 'eq');
    const expLbl = firstResult(records, 'expression');
    const social = firstResult(records, 'social_trait');
    const econLbl = firstResult(records, 'economy');
    const famRelLbl = firstResult(records, 'family_relation');
    const hometown = firstResult(records, 'hometown_type');
    const mgmt = firstResult(records, 'school_management');
    const traits = getStudentTraitProfile(records);
    if (!appLbl && !eqLbl && !social && !econLbl && !mgmt && !traits.hasTalentOrHabit) return null;

    let logit =
      -0.98 +
      parseLightBellZ(appLbl) * 0.56 +
      parseTierZ(eqLbl) * 0.36 +
      parseTierZ(expLbl) * 0.18 +
      parseLightBellZ(econLbl) * 0.14 +
      (social ? (SOCIAL_DATE_Z[social] ?? 0) : 0);

    if (traits.emotions.has('元气') || traits.emotions.has('乐观') || traits.emotions.has('多愁善感')) {
      logit += 0.2;
    }
    if (traits.emotions.has('抑郁') || traits.emotions.has('麻木') || traits.emotions.has('面无表情')) {
      logit -= 0.3;
    }
    if (traits.habits.has('爱摆烂') || traits.habits.has('摸鱼') || traits.habits.has('空想派')) {
      logit += 0.14;
    }
    if (traits.habits.has('卷王') || traits.habits.has('劳模')) {
      logit -= 0.32;
    }
    if (mgmt === '自由轻松') logit += 0.45;
    else if (mgmt === '松紧有度') logit += 0.12;
    else if (mgmt === '纪律严苛') logit -= 0.18;
    else if (mgmt === '衡水模式') logit -= 0.52;

    if (hometown === '省会城市') logit += 0.2;
    else if (hometown === '普通地级市') logit += 0.06;
    else if (hometown === '县城城区') logit -= 0.08;
    else if (hometown === '乡镇农村') logit -= 0.16;

    const famRelCode = parseTierCode(famRelLbl);
    if (famRelCode === 'D' || famRelCode === 'E') logit += 0.18;

    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 4, 78);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return {
      options: blendWeights(options, probs, 0.94, 0.02),
    };
  }

  if (id === 'love_count' && options.length === 5) {
    const appLbl = firstResult(records, 'appearance');
    const social = firstResult(records, 'social_trait');
    const famRelCode = parseTierCode(firstResult(records, 'family_relation'));
    const mgmt = firstResult(records, 'school_management');
    const traits = getStudentTraitProfile(records);
    if (!appLbl && !social && !famRelCode && !mgmt && !traits.hasTalentOrHabit) return null;

    let churn = parseLightBellZ(appLbl) * 0.3;
    if (social && OUTGOING_SOCIAL.has(social)) churn += 0.4;
    else if (social && INTROVERT_SOCIAL.has(social)) churn -= 0.42;
    else if (social === '慢热') churn -= 0.45;

    if (
      traits.habits.has('爱摆烂') ||
      traits.habits.has('摸鱼') ||
      traits.habits.has('急性子') ||
      traits.habits.has('杠精') ||
      traits.emotions.has('易怒')
    ) {
      churn += 0.32;
    }
    if (
      traits.habits.has('卷王') ||
      traits.habits.has('劳模') ||
      traits.habits.has('完美主义') ||
      traits.habits.has('爱操心') ||
      traits.habits.has('老好人')
    ) {
      churn -= 0.36;
    }
    if (famRelCode === 'D' || famRelCode === 'E') churn += 0.38;
    else if (famRelCode === 'SSS' || famRelCode === 'S') churn -= 0.28;
    if (mgmt === '自由轻松') churn += 0.24;
    else if (mgmt === '衡水模式' || mgmt === '纪律严苛') churn -= 0.2;
    churn = clamp(churn, -1.6, 1.8);

    const probs = options.map((o, i) => o.weight * Math.exp(churn * (i - 0.55) * 0.52));
    return {
      options: reweightContinuous(options, probs, 0),
    };
  }

  if (id === 'love_outcome' && options.length === 2) {
    const famRelLbl = firstResult(records, 'family_relation');
    const econLbl = firstResult(records, 'economy');
    const famBg = firstResult(records, 'family_bg');
    const eqLbl = firstResult(records, 'eq');
    const social = firstResult(records, 'social_trait');
    const lCount = firstResult(records, 'love_count');
    const traits = getStudentTraitProfile(records);
    if (!famRelLbl && !econLbl && !eqLbl && !lCount && !traits.hasTalentOrHabit) return null;

    let logit =
      -2.62 +
      parseLightBellZ(famRelLbl) * 0.56 +
      parseLightBellZ(econLbl) * 0.36 +
      parseTierZ(eqLbl) * 0.46 +
      (lCount ? (LOVE_COUNT_OUTCOME_SHIFT[lCount] ?? 0) : 0);

    if (famBg === '正常家庭') logit += 0.16;
    else if (famBg === '孤儿' || famBg === '重组家庭' || famBg === '留守家庭') logit -= 0.22;

    if (traits.emotions.has('松弛') || traits.emotions.has('乐观') || traits.emotions.has('元气')) {
      logit += 0.26;
    }
    if (
      traits.emotions.has('易怒') ||
      traits.emotions.has('焦虑') ||
      traits.emotions.has('抑郁') ||
      traits.emotions.has('悲观') ||
      traits.emotions.has('麻木')
    ) {
      logit -= 0.3;
    }
    if (
      traits.habits.has('劳模') ||
      traits.habits.has('老好人') ||
      traits.habits.has('爱操心') ||
      traits.habits.has('完美主义')
    ) {
      logit += 0.24;
    }
    if (
      traits.habits.has('爱摆烂') ||
      traits.habits.has('摸鱼') ||
      traits.habits.has('杠精') ||
      traits.habits.has('记仇') ||
      traits.habits.has('嘴硬') ||
      traits.habits.has('急性子')
    ) {
      logit -= 0.32;
    }
    if (social === '慢热' || social === '闷骚') logit += 0.2;

    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 1.2, 44);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return {
      options: blendWeights(options, probs, 0.94, 0.01),
    };
  }

  // 0f. Campus academic feedback: teacher_attitude, self_study_first, math_problems_per_class, three_good, punished
  if (id === 'teacher_attitude' && options.length === 4) {
    const avgZ = getAveragePreScoreZ(records);
    const keyClass = firstResult(records, 'key_class');
    const isLeader =
      firstResult(records, 'run_cadre_pre') === '是' ||
      firstResult(records, 'run_cadre_post') === '是' ||
      firstResult(records, 'run_rep_pre') === '是' ||
      firstResult(records, 'run_rep_post') === '是';
    const traits = getStudentTraitProfile(records);
    const eqZ = parseTierZ(firstResult(records, 'eq'));
    if (avgZ === null && !keyClass && !traits.hasTalentOrHabit) return null;

    const z = avgZ ?? 0;
    const goodScore =
      z * 0.95 +
      (keyClass === '是' ? 0.3 : 0) +
      (isLeader ? 0.55 : 0) +
      traits.grit * 0.3 +
      eqZ * 0.25;
    const badScore =
      -z * 0.55 -
      traits.grit * 0.45 +
      (traits.habits.has('杠精') || traits.habits.has('嘴硬') || traits.emotions.has('易怒') ? 0.75 : 0) -
      (isLeader ? 0.55 : 0);

    const probs = options.map((o) => {
      const lbl = o.label.trim();
      if (lbl === '偏爱有加') return o.weight * Math.exp(clamp(goodScore * 0.85 - 0.18, -2.6, 2.2));
      if (lbl === '重点关注') {
        // Both top students and struggling/rebellious kids draw teacher attention
        return o.weight * Math.exp(clamp(Math.max(goodScore * 0.38, badScore * 0.45) - 0.1, -1.2, 1.5));
      }
      if (lbl === '刻意回避') return o.weight * Math.exp(clamp(badScore * 0.9 - goodScore * 0.5 - 0.15, -2.5, 2.2));
      return o.weight;
    });
    return { options: reweightContinuous(options, probs, 0) };
  }

  if (id === 'self_study_first') {
    const traits = getStudentTraitProfile(records);
    const avgZ = getAveragePreScoreZ(records);
    if (!traits.hasTalentOrHabit && avgZ === null) return null;
    const daydream =
      -0.18 +
      (traits.habits.has('空想派') ? 1.05 : 0) +
      (traits.habits.has('爱摆烂') || traits.habits.has('摸鱼') ? 0.75 : 0) +
      (traits.habits.has('拖延症') ? 0.4 : 0) +
      (traits.emotions.has('多愁善感') ? 0.55 : 0) -
      (traits.habits.has('卷王') ? 1.35 : 0) -
      (traits.habits.has('劳模') || traits.habits.has('完美主义') ? 0.85 : 0);
    const preZ = (preId: string) => {
      const spec = SUBJECT_PRE_SPEC[preId];
      const lbl = firstResult(records, preId);
      const val = lbl && spec ? parseNumericLabel(lbl, spec.max) : null;
      return val !== null && spec ? clamp((val - spec.mu) / Math.max(8, spec.condSd), -2, 2) : 0;
    };
    const elecMap = getPreElectiveZMap(records);
    const elecVals = Object.values(elecMap).filter((v): v is number => v !== undefined);
    const elecAvg = elecVals.length > 0 ? elecVals.reduce((a, b) => a + b, 0) / elecVals.length : 0;

    const probs = options.map((o) => {
      const lbl = o.label.trim();
      if (lbl === '畅想未来' || lbl === '思考哲学') {
        return o.weight * Math.exp(clamp(daydream, -2.2, 1.8));
      }
      if (lbl === '数学') return o.weight * Math.exp(clamp(preZ('score_pre_math') * 0.35 + traits.grit * 0.12, -1.2, 1.2));
      if (lbl === '语文') return o.weight * Math.exp(clamp(preZ('score_pre_chinese') * 0.35, -1.2, 1.2));
      if (lbl === '英语') return o.weight * Math.exp(clamp(preZ('score_pre_english') * 0.35, -1.2, 1.2));
      if (lbl === '三门副科') return o.weight * Math.exp(clamp(elecAvg * 0.35 + traits.grit * 0.1, -1.2, 1.2));
      return o.weight;
    });
    return { options: reweightContinuous(options, probs, 0) };
  }

  if (id === 'math_problems_per_class') {
    const mLbl = firstResult(records, 'score_post_math') ?? firstResult(records, 'score_pre_math');
    const mVal = mLbl ? parseNumericLabel(mLbl, 150) : null;
    const traits = getStudentTraitProfile(records);
    if (mVal === null && !traits.hasTalentOrHabit) return null;
    const mZ = mVal !== null ? clamp((mVal - 82) / 24, -2.2, 2.4) : 0;
    let speedZ = mZ * 0.82 + traits.grit * 0.25;
    if (traits.habits.has('急性子') || traits.habits.has('卷王')) speedZ += 0.32;
    if (traits.habits.has('慢半拍')) speedZ -= 0.42;
    if (traits.habits.has('爱摆烂') || traits.habits.has('摸鱼')) speedZ -= 0.4;
    speedZ = clamp(speedZ, -2.0, 2.2);

    const probs = options.map((o) => {
      const lbl = o.label.trim();
      const rank = MATH_SPEED_RANK[lbl];
      if (rank === undefined) return o.weight;
      let w = o.weight * Math.exp(speedZ * rank * 0.56);
      if (lbl === '0' && mVal !== null && mVal >= 115 && !traits.habits.has('爱摆烂') && !traits.habits.has('摸鱼')) {
        w *= 0.12;
      }
      return w;
    });
    return { options: reweightContinuous(options, probs, 0) };
  }

  if (id === 'three_good' && options.length === 2) {
    const avgZ = getAveragePreScoreZ(records);
    const keyClass = firstResult(records, 'key_class');
    const tAtt = firstResult(records, 'teacher_attitude');
    const isLeader =
      firstResult(records, 'run_cadre_pre') === '是' ||
      firstResult(records, 'run_cadre_post') === '是' ||
      firstResult(records, 'run_rep_pre') === '是' ||
      firstResult(records, 'run_rep_post') === '是';
    const traits = getStudentTraitProfile(records);
    const eqZ = parseTierZ(firstResult(records, 'eq'));
    if (avgZ === null && !keyClass && !tAtt && !traits.hasTalentOrHabit) return null;

    let logit =
      -2.16 +
      (avgZ ?? 0) * 1.05 +
      (keyClass === '是' ? 0.45 : 0) +
      (isLeader ? 0.58 : 0) +
      traits.grit * 0.34 +
      eqZ * 0.22;
    if (tAtt === '偏爱有加') logit += 0.85;
    else if (tAtt === '重点关注') logit += 0.15;
    else if (tAtt === '寻常态度') logit -= 0.15;
    else if (tAtt === '刻意回避') logit -= 1.35;

    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 1.5, 76);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.94, 0.015) };
  }

  if (id === 'three_good_count' && options.length === 3) {
    const avgZ = getAveragePreScoreZ(records) ?? 0;
    const tAtt = firstResult(records, 'teacher_attitude');
    const traits = getStudentTraitProfile(records);
    const strength = clamp(avgZ * 0.65 + traits.grit * 0.25 + (tAtt === '偏爱有加' ? 0.55 : 0), -1.2, 2.0);
    const probs = options.map((o, i) => o.weight * Math.exp(strength * (i - 0.6) * 0.55));
    return { options: reweightContinuous(options, probs, 0) };
  }

  if (id === 'punished' && options.length === 2) {
    const tg = firstResult(records, 'three_good');
    const mgmt = firstResult(records, 'school_management');
    const tAtt = firstResult(records, 'teacher_attitude');
    const traits = getStudentTraitProfile(records);
    if (!tg && !mgmt && !tAtt && !traits.hasTalentOrHabit) return null;

    let logit = -2.85 - traits.grit * 0.42;
    if (tg === '是') logit -= 1.25;
    else if (tg === '否') logit += 0.18;
    if (traits.habits.has('杠精') || traits.habits.has('嘴硬') || traits.emotions.has('易怒') || traits.habits.has('急性子')) {
      logit += 0.48;
    }
    if (mgmt === '衡水模式') logit += 0.35;
    else if (mgmt === '纪律严苛') logit += 0.14;
    else if (mgmt === '自由轻松') logit -= 0.45;
    if (tAtt === '刻意回避') logit += 0.5;
    else if (tAtt === '偏爱有加') logit -= 0.4;

    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 1.0, 38);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.92, 0.01) };
  }

  // 0g. Post-selection elective performance -> regret_subject -> change_subject
  if (id === 'regret_subject' && options.length === 2) {
    const chosen = getChosenElectives(records);
    const traits = getStudentTraitProfile(records);
    if (!chosen && !traits.hasTalentOrHabit) return null;

    let postZSum = 0;
    let deltaSum = 0;
    let cnt = 0;
    if (chosen) {
      for (const code of chosen) {
        const postId = CODE_TO_POST_ID[code];
        const preId = CODE_TO_PRE_ID[code];
        const postSpec = SUBJECT_POST_SPEC[postId];
        const postLbl = firstResult(records, postId);
        const preLbl = firstResult(records, preId);
        const postVal = postLbl && postSpec ? parseNumericLabel(postLbl, 100) : null;
        const preVal = preLbl ? parseNumericLabel(preLbl, 100) : null;
        if (postVal !== null && postSpec) {
          postZSum += clamp((postVal - postSpec.baseMu) / 13, -2.2, 2.2);
          if (preVal !== null) deltaSum += clamp((postVal - preVal) / 15, -2, 2);
          cnt++;
        }
      }
    }
    const avgPostZ = cnt > 0 ? postZSum / cnt : 0;
    const avgDelta = cnt > 0 ? deltaSum / cnt : 0;
    let logit = -0.68 - avgPostZ * 0.78 - avgDelta * 0.55;
    if (traits.emotions.has('焦虑') || traits.emotions.has('悲观') || traits.emotions.has('多愁善感')) {
      logit += 0.25;
    }
    if (traits.emotions.has('松弛') || traits.emotions.has('乐观')) {
      logit -= 0.22;
    }
    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 8, 78);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.92, 0.03) };
  }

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

  // 3b. Middle school grade relative to high school level (鸡头凤尾) -> Key class
  if (id === 'key_class' && options.length === 2) {
    const mg = firstResult(records, 'middle_school_grade');
    const school = firstResult(records, 'high_school_level');
    if (!mg && !school) return null;
    const traits = getStudentTraitProfile(records);
    const midScore = mg ? (MID_STANDING[mg] ?? 0) : 0;
    const expMid = school ? (SCHOOL_EXPECTED_MID[school] ?? 0) : 0;
    const rel = midScore - expMid + traits.iq * 0.24 + traits.grit * 0.16;
    const logit = -1.65 + rel * 1.15;
    const pYes = clamp((1 / (1 + Math.exp(-logit))) * 100, 3, 76);
    const probs = options[0].label.trim() === '是' ? [pYes, 100 - pYes] : [100 - pYes, pYes];
    return { options: blendWeights(options, probs, 0.94, 0.02) };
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

  // 9b. Gaokao score (+ electives + specialty) -> Admitted major category
  if (id === 'admit_major_sci') {
    return resolveAdmitMajorSciWeights(options, records, ['gaokao_key', 'gaokao_reg']);
  }
  if (id === 'repeat_admit_major_sci') {
    return resolveAdmitMajorSciWeights(options, records, ['repeat_gaokao_score']);
  }
  if (id === 'admit_major_arts') {
    return resolveAdmitMajorArtsWeights(options, records, ['gaokao_key', 'gaokao_reg']);
  }
  if (id === 'repeat_admit_major_arts') {
    return resolveAdmitMajorArtsWeights(options, records, ['repeat_gaokao_score']);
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
    const admitMajor =
      firstResult(records, 'admit_major_sci') ?? firstResult(records, 'admit_major_arts');
    if (admitMajor && eqGk >= 580) {
      if (DISLIKED_ADJUST_MAJORS.has(admitMajor)) pYes += eqGk >= 640 ? 6 : 4;
      else if (DREAM_MAJORS.has(admitMajor)) pYes -= 2;
    }
    pYes = clamp(pYes, 2, 48);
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
