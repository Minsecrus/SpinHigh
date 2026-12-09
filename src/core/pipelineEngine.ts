import type { PluginRegistry } from './registry';
import type {
  DynamicDrawCount,
  DynamicWeightResult,
  PipelineStepState,
  ProfileArchetype,
  ProfileSession,
  SpinRecord,
  WheelCondition,
  WheelDefinition,
  WheelPackPlugin,
} from './types';
import { pickWeightedIndex } from './weights';

/**
 * Resolve runtime effective options for a wheel, applying the pack's optional
 * `resolveDynamicWeights` modifier without mutating stored base weights.
 */
export function resolveEffectiveWheelOptions(
  pack: WheelPackPlugin,
  wheel: WheelDefinition,
  records: Record<string, SpinRecord>,
  enabled = true,
  currentPicks?: string[]
): DynamicWeightResult {
  if (!enabled || !pack.resolveDynamicWeights) {
    return { options: wheel.options };
  }
  const res = pack.resolveDynamicWeights({ wheel, records, currentPicks });
  if (!res || res.options.length === 0) {
    return { options: wheel.options };
  }
  return res;
}

/**
 * Evaluate a single built-in declarative condition against existing spin records.
 */
export function evaluateCondition(
  cond: WheelCondition,
  records: Record<string, SpinRecord>
): { passed: boolean; reason?: string } {
  const rec = records[cond.wheelId];
  const results = rec && !rec.skipped ? rec.results : [];
  const joined = results.join('、');

  switch (cond.op) {
    case 'exists':
      return results.length > 0
        ? { passed: true }
        : { passed: false, reason: cond.reason || '前置条件未抽取' };

    case 'equals': {
      const target = String(cond.value ?? '');
      const ok = results.some((r) => r.trim() === target.trim());
      return ok ? { passed: true } : { passed: false, reason: cond.reason || `未命中「${target}」` };
    }

    case 'notEquals': {
      const target = String(cond.value ?? '');
      if (results.length === 0) return { passed: true };
      const ok = !results.some((r) => r.trim() === target.trim());
      return ok ? { passed: true } : { passed: false, reason: cond.reason || `已命中「${target}」` };
    }

    case 'includes': {
      const vals = Array.isArray(cond.value) ? cond.value : [String(cond.value ?? '')];
      const ok = vals.some((v) => v && joined.includes(v));
      return ok ? { passed: true } : { passed: false, reason: cond.reason || `不满足「${vals.join('/')}」` };
    }

    case 'notIncludes': {
      const vals = Array.isArray(cond.value) ? cond.value : [String(cond.value ?? '')];
      if (results.length === 0) return { passed: true };
      const ok = !vals.some((v) => v && joined.includes(v));
      return ok ? { passed: true } : { passed: false, reason: cond.reason || `已包含「${vals.join('/')}」` };
    }

    case 'in': {
      const list = Array.isArray(cond.value) ? cond.value : [String(cond.value ?? '')];
      const ok = results.some((r) => list.includes(r.trim()));
      return ok ? { passed: true } : { passed: false, reason: cond.reason || '不在指定范围' };
    }

    case 'notIn': {
      const list = Array.isArray(cond.value) ? cond.value : [String(cond.value ?? '')];
      if (results.length === 0) return { passed: true };
      const ok = !results.some((r) => list.includes(r.trim()));
      return ok ? { passed: true } : { passed: false, reason: cond.reason || '属于排除范围' };
    }

    default:
      return { passed: true };
  }
}

/**
 * Evaluate both built-in declarative conditions AND custom RuleEvaluatorPlugins registered on `registry`.
 */
export function getWheelPrereqStatus(
  wheel: WheelDefinition,
  records: Record<string, SpinRecord>,
  registry: PluginRegistry
): { status: 'ready' | 'waiting' | 'skipped'; reason?: string } {
  let hasWaiting = false;
  let waitingReason: string | undefined;

  const conds = wheel.rule?.conditions;
  if (conds && conds.length > 0) {
    for (const c of conds) {
      const rec = records[c.wheelId];
      if (!rec) {
        hasWaiting = true;
        waitingReason = waitingReason || c.reason || '等待前置转盘结果';
        continue;
      }
      if (rec.skipped) {
        return { status: 'skipped', reason: c.reason || '前置分支已跳过' };
      }
      const res = evaluateCondition(c, records);
      if (!res.passed) {
        return { status: 'skipped', reason: res.reason };
      }
    }
  }

  const customRules = wheel.rule?.customRules;
  if (customRules && customRules.length > 0) {
    for (const ref of customRules) {
      const plugin = registry.getRuleEvaluator(ref.type);
      if (!plugin) {
        // Unknown plugin safely defaults to ready so external packs degrade gracefully
        continue;
      }
      const res = plugin.evaluate({ wheel, records, params: ref.params });
      if (res.status === 'skipped') {
        return { status: 'skipped', reason: ref.reason || res.reason || '未触发该分支' };
      }
      if (res.status === 'waiting') {
        hasWaiting = true;
        waitingReason = waitingReason || ref.reason || res.reason || '等待前置结果';
      }
    }
  }

  return hasWaiting ? { status: 'waiting', reason: waitingReason } : { status: 'ready' };
}

export function shouldRunWheel(
  wheel: WheelDefinition,
  records: Record<string, SpinRecord>,
  registry: PluginRegistry
): { shouldRun: boolean; skipReason?: string } {
  const res = getWheelPrereqStatus(wheel, records, registry);
  return res.status === 'ready'
    ? { shouldRun: true }
    : { shouldRun: false, skipReason: res.reason };
}

/**
 * Compute required number of draws for a wheel (fixed or dynamically resolved from a prior record).
 */
export function resolveDrawCount(
  wheel: WheelDefinition,
  records: Record<string, SpinRecord>
): number {
  const dc = wheel.rule?.drawCount;
  if (!dc) return 1;
  if (typeof dc === 'number') return Math.max(1, Math.round(dc));

  const dyn: DynamicDrawCount = dc;
  const maxC = dyn.maxCount ?? 6;

  if (dyn.parseNumberFromWheelId) {
    const rec = records[dyn.parseNumberFromWheelId];
    if (rec && !rec.skipped && rec.results.length > 0) {
      const txt = rec.results[0];
      const digit = txt.match(/(\d+)/);
      if (digit) {
        return Math.max(1, Math.min(maxC, parseInt(digit[1], 10)));
      }
      const cnMap: Record<string, number> = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
      for (const [k, v] of Object.entries(cnMap)) {
        if (txt.includes(k)) return Math.min(maxC, v);
      }
    }
  }

  if (dyn.fromWheelId && dyn.matchMap) {
    const rec = records[dyn.fromWheelId];
    if (rec && !rec.skipped && rec.results.length > 0) {
      const joined = rec.results.join('、');
      for (const entry of dyn.matchMap) {
        if (entry.equals && rec.results.some((r) => r.trim() === entry.equals)) {
          return Math.max(1, Math.min(maxC, entry.count));
        }
        if (entry.includes && joined.includes(entry.includes)) {
          return Math.max(1, Math.min(maxC, entry.count));
        }
      }
    }
  }

  return Math.max(1, Math.min(maxC, dyn.defaultCount));
}

/**
 * Check a drawn option against the wheel's registered ConstraintPlugin (if any).
 */
export function checkRerollConstraint(
  wheel: WheelDefinition,
  drawnLabel: string,
  records: Record<string, SpinRecord>,
  registry: PluginRegistry
): { violated: boolean; reason?: string } {
  const rc = wheel.rule?.rerollConstraint;
  if (!rc) return { violated: false };
  const plugin = registry.getConstraint(rc.type);
  if (!plugin) return { violated: false };
  return plugin.check({ wheel, drawnLabel, records, constraint: rc });
}

/**
 * Compute full ordered pipeline step states for UI display and async sequencing.
 */
export function computePipelineSteps(
  wheels: WheelDefinition[],
  records: Record<string, SpinRecord>,
  activeWheelId: string | null,
  registry: PluginRegistry
): PipelineStepState[] {
  const pipeWheels = wheels.filter((w) => w.rule?.inPipeline !== false);
  return pipeWheels.map((wheel, index) => {
    const rec = records[wheel.id];
    const requiredDraws = resolveDrawCount(wheel, records);
    const prereq = getWheelPrereqStatus(wheel, records, registry);

    if (rec?.skipped) {
      return {
        wheel,
        index,
        status: 'skipped',
        skipReason: rec.skipReason || '已跳过',
        requiredDraws,
        completedDraws: 0,
        record: rec,
      };
    }

    if (prereq.status === 'skipped') {
      return {
        wheel,
        index,
        status: 'skipped',
        skipReason: prereq.reason || '未触发该分支',
        requiredDraws,
        completedDraws: 0,
        record: rec,
      };
    }

    const completedDraws = rec ? rec.results.length : 0;
    if (completedDraws >= requiredDraws) {
      return {
        wheel,
        index,
        status: 'done',
        requiredDraws,
        completedDraws,
        record: rec,
      };
    }

    return {
      wheel,
      index,
      status: wheel.id === activeWheelId ? 'active' : 'pending',
      requiredDraws,
      completedDraws,
      record: rec,
    };
  });
}

/**
 * Default domain-agnostic archetype generator used when a WheelPackPlugin does not provide its own.
 */
export function computePackArchetype(
  pack: WheelPackPlugin,
  wheels: WheelDefinition[],
  records: Record<string, SpinRecord>
): ProfileArchetype {
  if (pack.computeArchetype) {
    return pack.computeArchetype(wheels, records);
  }
  const activeRecs = Object.values(records).filter((r) => !r.skipped && r.results.length > 0);
  const accent = pack.accentColor || '#E53F52';
  if (activeRecs.length === 0) {
    return {
      title: `待生成的${pack.entityLabel}`,
      subtitle: `转动第一个转盘，开启「${pack.name}」`,
      tags: ['未开始'],
      accentColor: '#94A3B8',
      summary: `点击「点击旋转」或启动「自动流水线」，逐步生成专属${pack.entityLabel}档案。`,
    };
  }
  const tags = activeRecs
    .slice(0, 6)
    .map((r) => r.results[0])
    .filter((t) => t && t.length <= 8);
  const totalPipe = wheels.filter((w) => w.rule?.inPipeline !== false).length;
  return {
    title: activeRecs.length >= Math.max(1, totalPipe) ? `${pack.entityLabel}已就绪` : `${pack.name}进行中`,
    subtitle: pack.subtitle,
    tags,
    accentColor: accent,
    summary: `已收录 ${activeRecs.length} 项抽取结果，可继续微调权重重抽或导出档案长图。`,
  };
}

export function createEmptySession(pack: WheelPackPlugin, customName?: string): ProfileSession {
  const now = Date.now();
  const d = new Date(now);
  const stamp = `${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(
    d.getHours()
  ).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  return {
    id: `ses_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    packId: pack.id,
    name: customName || `${pack.entityLabel} #${stamp}`,
    createdAt: now,
    updatedAt: now,
    completed: false,
    records: {},
    recordOrder: [],
  };
}

/**
 * Pure synchronous full-pipeline executor (used by "一键瞬抽" and automated invariant tests).
 */
export function runInstantPipeline(opts: {
  pack: WheelPackPlugin;
  wheels: WheelDefinition[];
  baseSession: ProfileSession;
  registry: PluginRegistry;
  autoReroll: boolean;
  dynamicWeightLinkage?: boolean;
}): { session: ProfileSession; totalRerolls: number } {
  const {
    pack,
    wheels,
    baseSession,
    registry,
    autoReroll,
    dynamicWeightLinkage = true,
  } = opts;
  const records: Record<string, SpinRecord> = { ...baseSession.records };
  const order: string[] = [...baseSession.recordOrder];
  let globalRerolls = 0;

  const pipeWheels = wheels.filter((w) => w.rule?.inPipeline !== false);
  for (const wheel of pipeWheels) {
    const existing = records[wheel.id];
    const check = shouldRunWheel(wheel, records, registry);
    if (!check.shouldRun) {
      if (!existing) {
        records[wheel.id] = {
          wheelId: wheel.id,
          wheelTitle: wheel.title,
          category: wheel.category,
          results: [],
          colors: [],
          timestamp: Date.now(),
          skipped: true,
          skipReason: check.skipReason || '未触发该分支',
        };
      }
      continue;
    }

    const required = resolveDrawCount(wheel, records);
    if (existing && !existing.skipped && existing.results.length >= required) {
      continue;
    }

    const pickedLabels: string[] = existing && !existing.skipped ? [...existing.results] : [];
    const pickedColors: string[] = existing && !existing.skipped ? [...existing.colors] : [];
    let wheelRerolls = 0;
    const rerollHistory: string[] = [];
    let rerollReason: string | undefined;

    while (pickedLabels.length < required) {
      const resolved = resolveEffectiveWheelOptions(
        pack,
        wheel,
        records,
        dynamicWeightLinkage,
        pickedLabels
      );
      const effectiveOptions = resolved.options;
      const exclude = new Set<string>();
      if (wheel.rule?.uniqueDraws) pickedLabels.forEach((l) => exclude.add(l));
      if (resolved.excludeLabels) {
        for (const lbl of resolved.excludeLabels) {
          if (exclude.size + 1 < effectiveOptions.length) exclude.add(lbl);
        }
      }
      const maxRetries = wheel.rule?.rerollConstraint?.maxRetries ?? 14;
      let chosenOpt = effectiveOptions[0];
      let found = false;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const idx = pickWeightedIndex(effectiveOptions, exclude);
        const opt = effectiveOptions[idx] || effectiveOptions[0];
        const vio = autoReroll
          ? checkRerollConstraint(wheel, opt.label, records, registry)
          : { violated: false };
        if (!vio.violated) {
          chosenOpt = opt;
          found = true;
          break;
        }
        wheelRerolls++;
        globalRerolls++;
        rerollHistory.push(opt.label);
        rerollReason = vio.reason;
        if (attempt >= 2) exclude.add(opt.label);
      }

      if (!found) {
        const valid = effectiveOptions.find(
          (o) =>
            (!wheel.rule?.uniqueDraws || !pickedLabels.includes(o.label)) &&
            !checkRerollConstraint(wheel, o.label, records, registry).violated
        );
        chosenOpt = valid || effectiveOptions[0];
      }

      pickedLabels.push(chosenOpt.label);
      pickedColors.push(chosenOpt.color);
    }

    records[wheel.id] = {
      wheelId: wheel.id,
      wheelTitle: wheel.title,
      category: wheel.category,
      results: pickedLabels,
      colors: pickedColors,
      timestamp: Date.now(),
      targetDrawCount: required,
      rerollCount: wheelRerolls,
      rerollHistory,
      rerollReason,
    };
    if (!order.includes(wheel.id)) order.push(wheel.id);
  }

  const archetype = computePackArchetype(pack, wheels, records);
  return {
    totalRerolls: globalRerolls,
    session: {
      ...baseSession,
      updatedAt: Date.now(),
      completed: true,
      records,
      recordOrder: order,
      archetype,
    },
  };
}
