import type { WheelCategoryDef } from '../../../core/types';

export const HIGH_SCHOOL_CATEGORIES: WheelCategoryDef[] = [
  { id: 'basic', label: '基础档案', color: '#E9435A', bg: '#FDECEF', order: 1 },
  { id: 'family', label: '家庭背景', color: '#F58216', bg: '#FEF3E7', order: 2 },
  { id: 'talent', label: '天赋性格', color: '#C68A00', bg: '#FDF7E3', order: 3 },
  { id: 'school', label: '学校班级', color: '#39B54A', bg: '#EAF8EC', order: 4 },
  { id: 'subjects', label: '选科分班', color: '#0FB89B', bg: '#E6F9F5', order: 5 },
  { id: 'routine', label: '日常作息', color: '#1A9BFF', bg: '#E8F4FF', order: 6 },
  { id: 'campus', label: '校园生活', color: '#5865F2', bg: '#EEF0FE', order: 7 },
  { id: 'scores', label: '学科成绩', color: '#8E44EC', bg: '#F4ECFE', order: 8 },
  { id: 'gaokao', label: '模考高考', color: '#D63384', bg: '#FCEAF3', order: 9 },
  { id: 'custom', label: '自定义', color: '#64748B', bg: '#F1F5F9', order: 10 },
];
