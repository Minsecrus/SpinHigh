import type { PalettePlugin } from '../../core/types';

/** Exact 8-color vivid rainbow cycle sampled directly from reference video pixels */
export const VIDEO_RAINBOW = [
  '#E53F45',
  '#F5AE09',
  '#8FD94A',
  '#22D488',
  '#19CED8',
  '#4F83E8',
  '#9B4AEE',
  '#E146B0',
] as const;

export const BUILTIN_PALETTES: PalettePlugin[] = [
  { id: 'video', name: '原版彩虹', colors: VIDEO_RAINBOW },
  {
    id: 'candy',
    name: '元气糖果',
    colors: ['#FF5C77', '#FF9F43', '#FFC83D', '#5CD669', '#2EC4B6', '#3A9BFF', '#8C6BFF', '#F368E0'],
  },
  {
    id: 'morandi',
    name: '清雅莫兰迪',
    colors: ['#D66B6B', '#DF9D6B', '#C9B46A', '#7FB18B', '#6FAAB0', '#6F8EC4', '#947BB8', '#C67BA4'],
  },
  {
    id: 'campus',
    name: '青春校服',
    colors: ['#E84A5F', '#FF847C', '#F7B731', '#26DE81', '#2BCBBA', '#45AAF2', '#4B7BEC', '#A55EEA'],
  },
  {
    id: 'warm',
    name: '暖阳日落',
    colors: ['#D93848', '#EE5A36', '#F7882F', '#F7B32B', '#E36478', '#C44569', '#8E44AD', '#F19066'],
  },
  {
    id: 'ocean',
    name: '海盐蓝绿',
    colors: ['#0A84FF', '#19CED8', '#22D488', '#34B3F1', '#5E5CE6', '#4F83E8', '#15B8A6', '#6C63FF'],
  },
];
