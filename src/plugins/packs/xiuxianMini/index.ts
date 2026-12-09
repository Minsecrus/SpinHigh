import type { WheelCategoryDef, WheelDefinition, WheelPackPlugin } from '../../../core/types';
import { makeWheelOptions } from '../../../core/weights';
import { VIDEO_RAINBOW } from '../../builtin/palettes';

const CATEGORIES: WheelCategoryDef[] = [
  { id: 'origin', label: '出身天赋', color: '#8E44EC', bg: '#F4ECFE', order: 1 },
  { id: 'sect', label: '宗门奇遇', color: '#0FB89B', bg: '#E6F9F5', order: 2 },
  { id: 'realm', label: '修行境界', color: '#F58216', bg: '#FEF3E7', order: 3 },
  { id: 'custom', label: '自定义', color: '#64748B', bg: '#F1F5F9', order: 10 },
];

const REALM_RANK: Record<string, number> = {
  炼气期: 1,
  筑基期: 2,
  金丹期: 3,
  元婴期: 4,
  化神期: 5,
  合体期: 6,
  大乘期: 7,
  渡劫飞升: 8,
};

function make(
  id: string,
  title: string,
  category: string,
  items: Array<string | [string, number]>,
  rule?: WheelDefinition['rule'],
  weightNote?: string
): WheelDefinition {
  return {
    id,
    title,
    category,
    options: makeWheelOptions(id, items, VIDEO_RAINBOW),
    rule: { inPipeline: true, ...(rule || {}) },
    isPreset: true,
    weightNote,
  };
}

export const xiuxianMiniPack: WheelPackPlugin = {
  id: 'xiuxian-mini',
  name: '修仙人生 (示例包)',
  subtitle: '9 轮极速插件示例 · 演示条件分支与境界曲线',
  description: '用于演示 SpinHigh 可插拔架构的轻量主题包：独立定义分类、分支规则、专属称号与境界走势图，零侵入核心代码。',
  badge: '插件示例',
  version: '1.1.0',
  author: 'SpinHigh',
  accentColor: '#8E44EC',
  mode: 'pipeline',
  entityLabel: '修士',
  categories: CATEGORIES,
  rerollToggleHint: '约束违规自动重抽',
  createWheels: () => [
    make('xx_origin', '出身来历', 'origin', [
      ['上古仙族', 1],
      ['修真世家', 3],
      ['皇室贵胄', 3],
      ['山村孤儿', 5],
      ['凡尘书生', 4],
      ['散修遗孤', 4],
    ], undefined, '仙族极稀有（5%）'),
    make('xx_root', '灵根资质', 'origin', [
      ['混沌天灵根', 1],
      ['单系变异灵根', 2],
      ['双系地灵根', 4],
      ['三系真灵根', 6],
      ['五行伪灵根', 6],
      ['无灵根凡胎', 2],
    ], { badge: '决定宗门分支' }, '天灵根约 4.8%'),
    make('xx_join_sect', '是否拜入仙门', 'sect', [
      ['是', 4],
      ['否 (独行散修)', 2],
    ]),
    make('xx_sect', '所属宗门', 'sect', [
      ['青云剑宗', 3],
      ['太虚丹阁', 3],
      ['万法仙宫', 2],
      ['合欢魅宗', 2],
      ['御兽灵谷', 3],
      ['血煞魔教', 2],
    ], {
      badge: '仅拜入仙门',
      conditions: [{ wheelId: 'xx_join_sect', op: 'equals', value: '是', reason: '选择做散修，跳过宗门' }],
    }),
    make('xx_treasure', '本命法宝 (抽两件)', 'sect', [
      '诛仙残剑', '乾坤聚宝盆', '山河社稷图', '炼妖壶',
      '定海神珠', '九幽幡', '青莲丹炉', '破界梭', '护心玉佩',
    ], { drawCount: 2, uniqueDraws: true, badge: '不重复抽 2 件' }),
    make('xx_r_early', '百岁境界', 'realm', [
      ['元婴期', 1],
      ['金丹期', 3],
      ['筑基期', 6],
      ['炼气期', 5],
    ]),
    make('xx_r_mid', '五百岁境界', 'realm', [
      ['合体期', 1],
      ['化神期', 3],
      ['元婴期', 5],
      ['金丹期', 5],
      ['筑基期', 3],
    ]),
    make('xx_r_final', '终极境界', 'realm', [
      ['渡劫飞升', 2],
      ['大乘期', 3],
      ['合体期', 4],
      ['化神期', 5],
      ['元婴期', 4],
      ['金丹期', 2],
    ]),
    make('xx_ending', '一生结局', 'realm', [
      ['白日飞升 · 举霞入仙界', 2],
      ['开宗立派 · 万世敬仰', 4],
      ['隐居桃源 · 逍遥自在', 5],
      ['秘境探宝 · 音讯全无', 4],
      ['渡劫失败 · 兵解转世', 3],
      ['红尘悟道 · 返璞归真', 4],
    ]),
  ],
  migrateWheels: (saved) =>
    saved.map((w) => {
      if (w.id === 'xx_treasure') {
        return {
          ...w,
          title: w.title === '本命法宝(抽两件)' ? '本命法宝 (抽两件)' : w.title,
          rule: w.rule?.badge === '不重复抽2件' ? { ...w.rule, badge: '不重复抽 2 件' } : w.rule,
        };
      }
      if (w.id === 'xx_join_sect') {
        return {
          ...w,
          options: w.options.map((o) =>
            o.label === '否（独行散修）' ? { ...o, label: '否 (独行散修)' } : o
          ),
        };
      }
      return w;
    }),
  computeArchetype: (_wheels, records) => {
    const first = (id: string) => {
      const r = records[id];
      return r && !r.skipped ? r.results[0] || '' : '';
    };
    const root = first('xx_root');
    const fin = first('xx_r_final');
    const origin = first('xx_origin');
    const tags = [origin, root, first('xx_sect') || (first('xx_join_sect') ? '散修' : ''), fin].filter(Boolean);
    if (!tags.length) {
      return {
        title: '凡尘未启',
        subtitle: '转动命运之轮，踏入长生大道',
        tags: ['未开始'],
        accentColor: '#94A3B8',
        summary: '这是一个独立的插件示例包，展示 9 轮条件分支与专属境界曲线。',
      };
    }
    if (fin === '渡劫飞升' && (root.includes('伪灵根') || root.includes('凡胎'))) {
      return {
        title: '逆天改命剑仙',
        subtitle: '以凡躯斩荆棘，终破九重天劫',
        tags,
        accentColor: '#E9435A',
        summary: `${root}起步却证道${fin}，三界传颂的励志传奇。`,
      };
    }
    if (fin === '渡劫飞升' || fin === '大乘期') {
      return {
        title: '绝世大能',
        subtitle: '俯瞰沧海桑田，一步一星河',
        tags,
        accentColor: '#8E44EC',
        summary: `身负${root || '奇缘'}，终成${fin}无上强者。`,
      };
    }
    return {
      title: first('xx_join_sect').includes('散修') ? '逍遥散仙' : '山门真传',
      subtitle: '不求凌绝顶，但求念头通达',
      tags,
      accentColor: '#0FB89B',
      summary: `修行止步于${fin || '问道途中'}，但这一世同样精彩纷呈。`,
    };
  },
  buildProfileWidgets: ({ records }) => {
    const stages = [
      { id: 'xx_r_early', stage: '百岁' },
      { id: 'xx_r_mid', stage: '五百岁' },
      { id: 'xx_r_final', stage: '终局' },
    ];
    const points = stages
      .map((s) => {
        const rec = records[s.id];
        const lbl = rec && !rec.skipped ? rec.results[0] : '';
        const val = REALM_RANK[lbl];
        return val ? { stage: s.stage, label: lbl, value: val, max: 8 } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (points.length < 2) return [];
    return [
      {
        kind: 'lineChart',
        id: 'xx_realm_chart',
        title: '修行境界突破曲线',
        unit: '阶',
        minBound: 1,
        maxBound: 8,
        accentColor: '#8E44EC',
        points,
      },
    ];
  },
};
