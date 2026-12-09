import type {
  SerializedWheelPack,
  WheelCategoryDef,
  WheelDefinition,
  WheelPackPlugin,
} from './types';
import { pickWheelColor } from './weights';

const FALLBACK_COLORS = [
  '#E53F45', '#F5AE09', '#8FD94A', '#22D488',
  '#19CED8', '#4F83E8', '#9B4AEE', '#E146B0',
] as const;

const DEFAULT_EXT_CATEGORIES: WheelCategoryDef[] = [
  { id: 'main', label: '主线', color: '#E53F52', bg: '#FDECEF', order: 1 },
  { id: 'custom', label: '自定义', color: '#64748B', bg: '#F1F5F9', order: 99 },
];

/**
 * Validate and normalize an imported JSON object into a SerializedWheelPack.
 * Accepts `{ format: 'spinhigh-pack', wheels: [...] }`, `{ wheels: [...] }`, or a raw wheel array.
 */
export function parseSerializedPack(
  raw: unknown,
  fallbackName = '导入主题包',
  defaultPalette: readonly string[] = FALLBACK_COLORS
): SerializedWheelPack {
  const isObj = raw !== null && typeof raw === 'object' && !Array.isArray(raw);
  const obj = isObj ? (raw as Record<string, unknown>) : {};
  const rawWheels = Array.isArray(raw) ? raw : obj.wheels;

  if (!Array.isArray(rawWheels) || rawWheels.length === 0) {
    throw new Error('JSON 中未找到有效的 wheels 转盘数组');
  }

  const stamp = Date.now().toString(36);
  const wheels: WheelDefinition[] = rawWheels
    .filter(
      (x): x is Record<string, unknown> =>
        Boolean(
          x &&
            typeof x === 'object' &&
            'title' in x &&
            Array.isArray((x as { options?: unknown }).options)
        )
    )
    .map((w, wi) => {
      const rawOpts = w.options as Array<Record<string, unknown> | string>;
      const id =
        typeof w.id === 'string' && w.id.trim() ? w.id.trim() : `ext_w_${wi + 1}`;
      return {
        id,
        title: String(w.title || `转盘 ${wi + 1}`).trim(),
        category: typeof w.category === 'string' && w.category.trim() ? w.category.trim() : 'main',
        description: typeof w.description === 'string' ? w.description : undefined,
        weightNote: typeof w.weightNote === 'string' ? w.weightNote : undefined,
        isPreset: true,
        order: wi + 1,
        rule:
          w.rule && typeof w.rule === 'object'
            ? (w.rule as WheelDefinition['rule'])
            : { inPipeline: true },
        options: rawOpts.map((o, oi) => {
          if (typeof o === 'string') {
            return {
              id: `${id}_o${oi + 1}`,
              label: o,
              weight: 10,
              color: pickWheelColor(oi, rawOpts.length, defaultPalette),
            };
          }
          return {
            id: typeof o.id === 'string' && o.id ? o.id : `${id}_o${oi + 1}`,
            label: String(o.label ?? `选项 ${oi + 1}`),
            weight: Math.max(0.1, Number(o.weight) || 10),
            color:
              typeof o.color === 'string' && o.color.startsWith('#')
                ? o.color
                : pickWheelColor(oi, rawOpts.length, defaultPalette),
          };
        }),
      };
    });

  if (wheels.length === 0) {
    throw new Error('未解析出包含 title 与 options 的合法转盘');
  }

  const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `ext-${stamp}`;
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_');

  const rawCats = Array.isArray(obj.categories)
    ? (obj.categories as WheelCategoryDef[]).filter(
        (c) => c && typeof c.id === 'string' && typeof c.label === 'string'
      )
    : [];

  return {
    format: 'spinhigh-pack',
    schemaVersion: 1,
    id: safeId.startsWith('ext_') || safeId.startsWith('ext-') ? safeId : `ext_${safeId}`,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : fallbackName,
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : `${wheels.length} 个自定义转盘`,
    description:
      typeof obj.description === 'string'
        ? obj.description
        : `外部热导入主题包，共 ${wheels.length} 个转盘。`,
    badge: typeof obj.badge === 'string' ? obj.badge : '外部导入',
    version: typeof obj.version === 'string' ? obj.version : '1.0.0',
    author: typeof obj.author === 'string' ? obj.author : '自定义',
    accentColor: typeof obj.accentColor === 'string' ? obj.accentColor : '#4F83E8',
    mode: obj.mode === 'collection' ? 'collection' : 'pipeline',
    entityLabel:
      typeof obj.entityLabel === 'string' && obj.entityLabel.trim()
        ? obj.entityLabel.trim()
        : '角色',
    categories: rawCats.length > 0 ? rawCats : DEFAULT_EXT_CATEGORIES,
    wheels,
  };
}

/**
 * Wrap a validated SerializedWheelPack into a live, hot-pluggable WheelPackPlugin.
 */
export function createPluginFromSerializedPack(data: SerializedWheelPack): WheelPackPlugin {
  return {
    id: data.id,
    name: data.name,
    subtitle: data.subtitle || `${data.wheels.length} 个转盘`,
    description: data.description || `自定义主题包（${data.wheels.length} 个转盘）`,
    badge: data.badge || '外部导入',
    version: data.version || '1.0.0',
    author: data.author || '用户导入',
    accentColor: data.accentColor || '#4F83E8',
    mode: data.mode || 'pipeline',
    entityLabel: data.entityLabel || '角色',
    isExternal: true,
    categories: data.categories?.length ? data.categories : DEFAULT_EXT_CATEGORIES,
    createWheels: () =>
      data.wheels.map((w) => ({
        ...w,
        options: w.options.map((o) => ({ ...o })),
        rule: w.rule ? { ...w.rule } : { inPipeline: true },
      })),
  };
}

/**
 * Serialize any live pack + its user-tweaked wheels into a portable `.pack.json` bundle.
 */
export function serializePackBundle(
  pack: WheelPackPlugin,
  wheels: WheelDefinition[]
): SerializedWheelPack {
  return {
    format: 'spinhigh-pack',
    schemaVersion: 1,
    id: pack.id,
    name: pack.name,
    subtitle: pack.subtitle,
    description: pack.description,
    badge: pack.badge,
    version: pack.version,
    author: pack.author,
    accentColor: pack.accentColor,
    mode: pack.mode,
    entityLabel: pack.entityLabel,
    categories: pack.categories,
    wheels,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * Starter `.pack.json` template showing declarative conditions, weights, and unique multi-draws.
 */
export function createStarterPackTemplate(): SerializedWheelPack {
  return {
    format: 'spinhigh-pack',
    schemaVersion: 1,
    id: 'my_custom_pack',
    name: '创造一个大学生（示例模板）',
    subtitle: '可自由修改的 SpinHigh 主题包 JSON',
    description: '演示如何通过纯 JSON 声明不等权重、条件分支与多次不重复抽取。',
    badge: '自定义包',
    version: '1.0.0',
    author: '你',
    accentColor: '#19CED8',
    mode: 'pipeline',
    entityLabel: '大学生',
    categories: [
      { id: 'campus', label: '校园生活', color: '#19CED8', bg: '#E6F9FB', order: 1 },
      { id: 'ending', label: '毕业去向', color: '#9B4AEE', bg: '#F4ECFE', order: 2 },
    ],
    wheels: [
      {
        id: 'uni_tier',
        title: '院校层次',
        category: 'campus',
        rule: { inPipeline: true },
        options: [
          { id: 'u1', label: '985 顶尖', weight: 1, color: '#E53F45' },
          { id: 'u2', label: '211 重点', weight: 3, color: '#F5AE09' },
          { id: 'u3', label: '双非一本', weight: 5, color: '#8FD94A' },
          { id: 'u4', label: '普通本科', weight: 6, color: '#22D488' },
          { id: 'u5', label: '高职专科', weight: 4, color: '#19CED8' },
        ],
      },
      {
        id: 'uni_club',
        title: '是否加入社团',
        category: 'campus',
        rule: { inPipeline: true },
        options: [
          { id: 'c1', label: '是', weight: 3, color: '#E53F45' },
          { id: 'c2', label: '否', weight: 2, color: '#F5AE09' },
        ],
      },
      {
        id: 'uni_club_type',
        title: '加入哪些社团(抽两个)',
        category: 'campus',
        rule: {
          inPipeline: true,
          drawCount: 2,
          uniqueDraws: true,
          badge: '仅入社触发',
          conditions: [
            { wheelId: 'uni_club', op: 'equals', value: '是', reason: '未加入社团，已跳过' },
          ],
        },
        options: [
          { id: 'ct1', label: '吉他社', weight: 10, color: '#E53F45' },
          { id: 'ct2', label: '街舞社', weight: 10, color: '#F5AE09' },
          { id: 'ct3', label: '动漫社', weight: 10, color: '#8FD94A' },
          { id: 'ct4', label: 'ACM 算法协会', weight: 10, color: '#22D488' },
          { id: 'ct5', label: '辩论队', weight: 10, color: '#19CED8' },
          { id: 'ct6', label: '摄影协会', weight: 10, color: '#4F83E8' },
        ],
      },
      {
        id: 'uni_grad',
        title: '毕业去向',
        category: 'ending',
        rule: { inPipeline: true },
        options: [
          { id: 'g1', label: '保研上岸', weight: 2, color: '#E53F45' },
          { id: 'g2', label: '考研成功', weight: 3, color: '#F5AE09' },
          { id: 'g3', label: '大厂 Offer', weight: 3, color: '#8FD94A' },
          { id: 'g4', label: '考公考编', weight: 3, color: '#22D488' },
          { id: 'g5', label: '出国深造', weight: 2, color: '#19CED8' },
          { id: 'g6', label: '自由创业', weight: 1, color: '#4F83E8' },
        ],
      },
    ],
  };
}
