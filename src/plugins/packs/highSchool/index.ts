import type { WheelPackPlugin } from '../../../core/types';
import { makeWheelOptions } from '../../../core/weights';
import { VIDEO_RAINBOW } from '../../builtin/palettes';
import { HIGH_SCHOOL_CATEGORIES } from './categories';
import { HIGH_SCHOOL_CONSTRAINTS, HIGH_SCHOOL_RULE_EVALUATORS } from './rules';
import { buildHighSchoolWidgets, computeHighSchoolArchetype } from './archetype';
import { buildHighSchoolWheels } from './wheels';

export const highSchoolPack: WheelPackPlugin = {
  id: 'high-school',
  name: '创造一个高中生',
  subtitle: '原视频 1:1 完整复刻版',
  description: '完整收录 104 个联动转盘（1003 个选项），内置原视频像素反推权重、3+1+2/3+3 选科分流、作息自动重抽与高考分数走势。',
  badge: '原版复刻',
  version: '1.0.0',
  author: 'SpinHigh',
  accentColor: '#E53F52',
  mode: 'pipeline',
  entityLabel: '高中生',
  categories: HIGH_SCHOOL_CATEGORIES,
  createWheels: buildHighSchoolWheels,
  ruleEvaluators: HIGH_SCHOOL_RULE_EVALUATORS,
  constraints: HIGH_SCHOOL_CONSTRAINTS,
  computeArchetype: computeHighSchoolArchetype,
  buildProfileWidgets: buildHighSchoolWidgets,
  rerollToggleHint: '约束违规自动重抽（作息/未选科目）',
  quickTemplates: [
    {
      id: 'study',
      title: '晚自习先写哪科',
      subtitle: '8 个选项 · 等权',
      create: () => {
        const id = `custom_study_${Date.now().toString(36)}`;
        return {
          id,
          title: '晚自习先写哪科',
          category: 'custom',
          options: makeWheelOptions(
            id,
            ['数学压轴题', '英语完形阅读', '语文古诗文', '物理大题', '化学方程式', '生物错题本', '整理笔记', '先发呆5分钟'],
            VIDEO_RAINBOW
          ),
          rule: { inPipeline: false },
        };
      },
    },
    {
      id: 'lunch',
      title: '食堂今天吃什么',
      subtitle: '10 个选项 · 等权',
      create: () => {
        const id = `custom_lunch_${Date.now().toString(36)}`;
        return {
          id,
          title: '食堂今天吃什么',
          category: 'custom',
          options: makeWheelOptions(
            id,
            ['黄焖鸡米饭', '兰州拉面', '麻辣香锅', '盖浇饭', '螺蛳粉', '铁板炒饭', '猪脚饭', '水饺馄饨', '轻食沙拉', '去小卖部啃面包'],
            VIDEO_RAINBOW
          ),
          rule: { inPipeline: false },
        };
      },
    },
    {
      id: 'truth',
      title: '毕业班真心话',
      subtitle: '8 个选项 · 含彩蛋权重',
      create: () => {
        const id = `custom_truth_${Date.now().toString(36)}`;
        return {
          id,
          title: '毕业班真心话',
          category: 'custom',
          options: makeWheelOptions(
            id,
            [
              ['高中最难忘的一件事', 3],
              ['有没有偷偷喜欢过同班同学', 3],
              ['最想感谢哪位老师', 3],
              ['做过最叛逆的事是什么', 3],
              ['最想对高一的自己说什么', 3],
              ['考完高考第一件事做什么', 3],
              ['模仿班主任口头禅', 2],
              ['免答金牌（指定下一人）', 1],
            ],
            VIDEO_RAINBOW
          ),
          rule: { inPipeline: false },
        };
      },
    },
  ],
};
