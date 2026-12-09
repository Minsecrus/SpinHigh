import type { WeightPresetPlugin, WheelOption } from '../../core/types';

function makeBell(options: WheelOption[], divisor: number, minSigma: number): WheelOption[] {
  const n = options.length;
  if (n === 0) return options;
  const mid = (n - 1) / 2;
  const sigma = Math.max(minSigma, n / divisor);
  return options.map((o, i) => {
    const z = (i - mid) / sigma;
    return { ...o, weight: Math.max(1, Math.round(24 * Math.exp(-0.5 * z * z))) };
  });
}

export const BUILTIN_WEIGHT_PRESETS: WeightPresetPlugin[] = [
  {
    id: 'uniform',
    label: '等权均匀',
    desc: '每个选项概率相同',
    apply: (options) => options.map((o) => ({ ...o, weight: 10 })),
  },
  {
    id: 'bell',
    label: '正态分布',
    desc: '中间高、两端低（如分数）',
    apply: (options) => makeBell(options, 4.2, 0.85),
  },
  {
    id: 'bellTight',
    label: '集中正态',
    desc: '更集中在中间段，极值稀有',
    apply: (options) => makeBell(options, 5.6, 0.65),
  },
  {
    id: 'skewLeft',
    label: '前重后轻',
    desc: '靠前选项权重更高',
    apply: (options) => {
      const n = options.length;
      return options.map((o, i) => ({
        ...o,
        weight: Math.max(1, Math.round(24 * Math.pow(1 - i / Math.max(1, n), 1.45) + 1)),
      }));
    },
  },
  {
    id: 'skewRight',
    label: '前轻后重',
    desc: '靠后选项权重更高',
    apply: (options) => {
      const n = options.length;
      return options.map((o, i) => ({
        ...o,
        weight: Math.max(1, Math.round(24 * Math.pow((i + 1) / Math.max(1, n), 1.45) + 1)),
      }));
    },
  },
  {
    id: 'pyramidRare',
    label: '稀有度阶梯',
    desc: '首位极稀有，常见项宽大',
    apply: (options) => {
      const n = options.length;
      return options.map((o, i) => {
        const t = n === 1 ? 0.5 : i / (n - 1);
        const val = t < 0.15 ? 1 : t < 0.3 ? 4 : t < 0.72 ? 18 : t < 0.88 ? 10 : 4;
        return { ...o, weight: val };
      });
    },
  },
  {
    id: 'binary80',
    label: '二八偏态',
    desc: '适合两项或主打单项（80/20）',
    apply: (options) => {
      const n = options.length;
      if (n <= 1) return options.map((o) => ({ ...o, weight: 10 }));
      if (n === 2) {
        return [
          { ...options[0], weight: 20 },
          { ...options[1], weight: 80 },
        ];
      }
      return options.map((o, i) => ({
        ...o,
        weight: i === n - 1 ? 60 : Math.max(2, Math.round(40 / (n - 1))),
      }));
    },
  },
];
