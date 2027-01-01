import type { WheelOption } from './types';

/**
 * Color math utilities (domain- & palette-independent).
 */
export function pickWheelColor(
  index: number,
  total: number,
  palette: readonly string[]
): string {
  const len = palette.length;
  if (len === 0) return '#E53F45';
  const rawIdx = index % len;
  if (total > 1 && index === total - 1 && rawIdx === 0) {
    const prevIdx = (index - 1) % len;
    for (let cand = 1; cand < len; cand++) {
      if (cand !== prevIdx) return palette[cand];
    }
  }
  return palette[rawIdx];
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 229,
      parseInt(clean[1] + clean[1], 16) || 63,
      parseInt(clean[2] + clean[2], 16) || 69,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [229, 63, 69];
}

export function mixWithWhite(hex: string, amount: number): string {
  const t = Math.max(0, Math.min(1, amount));
  const [r, g, b] = hexToRgb(hex);
  const nr = Math.round(r + (255 - r) * t);
  const ng = Math.round(g + (255 - g) * t);
  const nb = Math.round(b + (255 - b) * t);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Pure geometry & weighted selection math for spin wheels.
 */
export interface SectorArc {
  index: number;
  option: WheelOption;
  weight: number;
  fraction: number;
  percent: number;
  /** Start angle in radians (0 = 12 o'clock, increasing clockwise) */
  startRad: number;
  endRad: number;
  sweepRad: number;
  midRad: number;
  sweepDeg: number;
}

const TAU = Math.PI * 2;

export function normalizeRad(rad: number): number {
  const m = rad % TAU;
  return m < 0 ? m + TAU : m;
}

export function computeSectorArcs(options: WheelOption[]): SectorArc[] {
  if (!options.length) return [];
  const safeWeights = options.map((o) =>
    Number.isFinite(o.weight) && o.weight > 0 ? o.weight : 0.001
  );
  const total = safeWeights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  return options.map((option, index) => {
    const w = safeWeights[index];
    const fraction = w / total;
    const sweepRad = fraction * TAU;
    const startRad = cursor;
    const endRad = index === options.length - 1 ? TAU : cursor + sweepRad;
    cursor = endRad;
    return {
      index,
      option,
      weight: w,
      fraction,
      percent: fraction * 100,
      startRad,
      endRad,
      sweepRad,
      midRad: startRad + sweepRad / 2,
      sweepDeg: fraction * 360,
    };
  });
}

export function getSectorAtPointer(
  arcs: SectorArc[],
  rotationRad: number
): SectorArc | null {
  if (!arcs.length) return null;
  const local = normalizeRad(-rotationRad);
  for (let i = 0; i < arcs.length; i++) {
    const a = arcs[i];
    if (local >= a.startRad && local < a.endRad) return a;
  }
  return arcs[arcs.length - 1];
}

export function pickWeightedIndex(
  options: WheelOption[],
  excludeLabels?: Set<string>
): number {
  if (!options.length) return -1;
  const candidates = options.map((o, i) => ({
    index: i,
    weight:
      excludeLabels && excludeLabels.has(o.label)
        ? 0
        : Number.isFinite(o.weight) && o.weight > 0
          ? o.weight
          : 0,
  }));
  let total = candidates.reduce((s, c) => s + c.weight, 0);
  if (total <= 0) {
    const fallbackWeights: number[] = options.map((o) => (excludeLabels?.has(o.label) ? 0 : 1));
    total = fallbackWeights.reduce((s, w) => s + w, 0);
    let r = Math.random() * total;
    for (let i = 0; i < fallbackWeights.length; i++) {
      if (fallbackWeights[i] <= 0) continue;
      r -= fallbackWeights[i];
      if (r <= 0) return i;
    }
    return options.length - 1;
  }
  let r = Math.random() * total;
  for (const c of candidates) {
    if (c.weight <= 0) continue;
    r -= c.weight;
    if (r <= 0) return c.index;
  }
  const lastValid = candidates.filter((c) => c.weight > 0).pop();
  return lastValid ? lastValid.index : 0;
}

export function computeTargetRotation(
  currentRotationRad: number,
  targetArc: SectorArc,
  minTurns = 6,
  maxTurns = 9
): number {
  const pad = targetArc.sweepRad < 0.08 ? 0.25 : 0.14;
  const randomFrac = pad + Math.random() * (1 - pad * 2);
  const desiredLocal = targetArc.startRad + targetArc.sweepRad * randomFrac;
  const targetMod = normalizeRad(TAU - desiredLocal);
  const currentMod = normalizeRad(currentRotationRad);
  let delta = targetMod - currentMod;
  if (delta <= 0) delta += TAU;
  const extraTurns = minTurns + Math.floor(Math.random() * (maxTurns - minTurns + 1));
  return currentRotationRad + extraTurns * TAU + delta;
}

export function formatPercent(pct: number): string {
  if (pct >= 10) return `${pct.toFixed(1).replace(/\.0$/, '')}%`;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  return `${pct.toFixed(2)}%`;
}

export function parseBulkOptions(
  text: string,
  pickColor: (index: number, total: number) => string
): WheelOption[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    let label = line;
    let weight = 10;

    const sepMatch = line.match(/^(.+?)\s*[:：|,\t]\s*(\d+(?:\.\d+)?)\s*$/);
    if (sepMatch) {
      label = sepMatch[1].trim();
      weight = Math.max(0.1, parseFloat(sepMatch[2]));
    } else {
      const spaceMatch = line.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*$/);
      if (spaceMatch && !/^\d+[-~]\d+$/.test(line)) {
        label = spaceMatch[1].trim();
        weight = Math.max(0.1, parseFloat(spaceMatch[2]));
      }
    }

    return {
      id: `opt_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      label: label || `选项 ${idx + 1}`,
      weight: Math.round(weight * 10) / 10,
      color: pickColor(idx, lines.length),
    };
  });
}

/**
 * Generic numeric extractor for range / threshold labels (e.g. "560", "120-130", "300以下", "700以上", "700+").
 */
export function parseNumericLabel(label: string, maxScore = 750): number | null {
  if (!label) return null;
  const range = label.match(/(\d+(?:\.\d+)?)\s*[-~—至]\s*(\d+(?:\.\d+)?)/);
  if (range) {
    return (parseFloat(range[1]) + parseFloat(range[2])) / 2;
  }
  const below = label.match(/(\d+(?:\.\d+)?)\s*以下/);
  if (below) {
    const v = parseFloat(below[1]);
    return Math.max(0, v - (maxScore >= 500 ? 25 : 10));
  }
  const above = label.match(/(\d+(?:\.\d+)?)\s*(?:以上|\+(?!\d))/);
  if (above) {
    const v = parseFloat(above[1]);
    return Math.min(maxScore, v + (maxScore >= 500 ? 15 : 5));
  }
  const exact = label.match(/(\d+(?:\.\d+)?)/);
  return exact ? parseFloat(exact[1]) : null;
}

/**
 * Helper to create colored WheelOptions from compact labels or `[label, weight]` tuples.
 */
export function makeWheelOptions(
  wheelId: string,
  items: Array<string | [string, number]>,
  palette: readonly string[]
): WheelOption[] {
  const total = items.length;
  return items.map((item, i) => {
    const label = Array.isArray(item) ? item[0] : item;
    const weight = Array.isArray(item) ? item[1] : 10;
    return {
      id: `${wheelId}_o${i + 1}`,
      label,
      weight,
      color: pickWheelColor(i, total, palette),
    };
  });
}
