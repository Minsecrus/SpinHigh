import type { WheelCategoryDef, WheelPackPlugin } from '../../../core/types';
import { makeWheelOptions } from '../../../core/weights';
import { VIDEO_RAINBOW } from '../../builtin/palettes';

const CATEGORIES: WheelCategoryDef[] = [
  { id: 'food', label: '吃喝美食', color: '#F58216', bg: '#FEF3E7', order: 1 },
  { id: 'life', label: '日常生活', color: '#1A9BFF', bg: '#E8F4FF', order: 2 },
  { id: 'party', label: '聚会娱乐', color: '#E146B0', bg: '#FCEAF6', order: 3 },
  { id: 'custom', label: '自定义', color: '#64748B', bg: '#F1F5F9', order: 10 },
];

export const dailyDecisionsPack: WheelPackPlugin = {
  id: 'daily-decisions',
  name: '日常小决定',
  subtitle: '经典通用自由转盘合集',
  description: '吃饭、喝奶茶、周末出行、硬币二选一与聚会真心话，适合作为轻量日常决策转盘独立使用。',
  badge: '通用合集',
  version: '1.1.0',
  author: 'SpinHigh',
  accentColor: '#1A9BFF',
  mode: 'collection',
  entityLabel: '决定',
  categories: CATEGORIES,
  createWheels: () => [
    {
      id: 'dd_meal',
      title: '今天吃什么',
      category: 'food',
      isPreset: true,
      rule: { inPipeline: true },
      options: makeWheelOptions(
        'dd_meal',
        ['火锅', '烧烤', '黄焖鸡', '兰州拉面', '麻辣香锅', '轻食沙拉', '寿司日料', '汉堡披萨', '炒菜盖饭', '螺蛳粉'],
        VIDEO_RAINBOW
      ),
    },
    {
      id: 'dd_drink',
      title: '下午茶喝什么',
      category: 'food',
      isPreset: true,
      rule: { inPipeline: true },
      options: makeWheelOptions(
        'dd_drink',
        [
          ['多喝热水', 2],
          ['冰美式', 4],
          ['生椰拿铁', 4],
          ['杨枝甘露', 3],
          ['珍珠奶茶', 4],
          ['霸气柠檬茶', 3],
          ['茉莉奶绿', 3],
        ],
        VIDEO_RAINBOW
      ),
    },
    {
      id: 'dd_yesno',
      title: '要不要去做',
      category: 'life',
      isPreset: true,
      rule: { inPipeline: true },
      options: makeWheelOptions('dd_yesno', ['冲！现在就去', '算了，再想想'], VIDEO_RAINBOW),
    },
    {
      id: 'dd_weekend',
      title: '周末去哪玩',
      category: 'life',
      isPreset: true,
      rule: { inPipeline: true },
      options: makeWheelOptions(
        'dd_weekend',
        ['宅家补觉打游戏', '逛公园晒太阳', '看场电影', '去图书馆充电', '约朋友探店', '短途爬山露营'],
        VIDEO_RAINBOW
      ),
    },
    {
      id: 'dd_study',
      title: '现在先做哪件事',
      category: 'life',
      isPreset: true,
      rule: { inPipeline: true },
      options: makeWheelOptions(
        'dd_study',
        ['攻克最难的任务', '清理 5 分钟小事', '先写大纲拆解', '番茄钟专注 25 分钟', '整理桌面再开始', '休息 10 分钟'],
        VIDEO_RAINBOW
      ),
    },
    {
      id: 'dd_party',
      title: '聚会真心话大冒险',
      category: 'party',
      isPreset: true,
      rule: { inPipeline: true },
      options: makeWheelOptions(
        'dd_party',
        [
          ['分享最近一件社死小事', 3],
          ['夸奖右手边的人三句话', 3],
          ['唱两句最拿手的歌', 3],
          ['展示相册第 5 张照片', 2],
          ['模仿一个表情包', 3],
          ['免罚金牌 (指定别人)', 1],
        ],
        VIDEO_RAINBOW
      ),
    },
  ],
  migrateWheels: (saved) =>
    saved.map((w) =>
      w.id === 'dd_party'
        ? {
            ...w,
            options: w.options.map((o) =>
              o.label === '免罚金牌（指定别人）' ? { ...o, label: '免罚金牌 (指定别人)' } : o
            ),
          }
        : w
    ),
};
