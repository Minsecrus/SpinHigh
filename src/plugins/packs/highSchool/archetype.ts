import type {
  CompareBarItem,
  LineChartPoint,
  ProfileArchetype,
  ProfileWidgetContext,
  ProfileWidgetData,
  SpinRecord,
  WheelDefinition,
} from '../../../core/types';
import { parseNumericLabel } from '../../../core/weights';
import { getStudentTrack } from './rules';

const SUBJECT_BAR_SPECS = [
  { id: 'score_pre_math', postId: 'score_post_math', name: '数学', max: 150 },
  { id: 'score_pre_chinese', postId: 'score_post_chinese', name: '语文', max: 150 },
  { id: 'score_pre_english', postId: 'score_post_english', name: '英语', max: 150 },
  { id: 'score_pre_physics', postId: 'score_post_physics', name: '物理', max: 100 },
  { id: 'score_pre_chemistry', postId: 'score_post_chemistry', name: '化学', max: 100 },
  { id: 'score_pre_biology', postId: 'score_post_biology', name: '生物', max: 100 },
  { id: 'score_pre_history', postId: 'score_post_history', name: '历史', max: 100 },
  { id: 'score_pre_geography', postId: 'score_post_geography', name: '地理', max: 100 },
  { id: 'score_pre_politics', postId: 'score_post_politics', name: '政治', max: 100 },
];

export function extractGaokaoPoints(
  wheels: WheelDefinition[],
  records: Record<string, SpinRecord>
): LineChartPoint[] {
  const pts: LineChartPoint[] = [];
  for (const w of wheels) {
    const stage = w.rule?.meta?.scoreStage;
    const scoreMax = Number(w.rule?.meta?.scoreMax ?? 0);
    if (typeof stage !== 'string' || scoreMax < 500) continue;
    const rec = records[w.id];
    if (!rec || rec.skipped || !rec.results.length) continue;
    const num = parseNumericLabel(rec.results[0], scoreMax);
    if (num !== null) {
      pts.push({ stage, label: rec.results[0], value: Math.round(num), max: scoreMax });
    }
  }
  return pts;
}

export function buildHighSchoolWidgets({
  wheels,
  records,
}: ProfileWidgetContext): ProfileWidgetData[] {
  const widgets: ProfileWidgetData[] = [];

  const points = extractGaokaoPoints(wheels, records);
  if (points.length >= 2) {
    widgets.push({
      kind: 'lineChart',
      id: 'hs_gaokao_trend',
      title: '模考与高考走势',
      unit: '分',
      minBound: 200,
      maxBound: 750,
      accentColor: '#E9435A',
      points,
    });
  }

  const items: CompareBarItem[] = [];
  for (const s of SUBJECT_BAR_SPECS) {
    const preRec = records[s.id];
    const postRec = records[s.postId];
    const preLabel = preRec && !preRec.skipped ? preRec.results[0] : undefined;
    const postLabel = postRec && !postRec.skipped ? postRec.results[0] : undefined;
    const preVal = preLabel ? parseNumericLabel(preLabel, s.max) : null;
    const postVal = postLabel ? parseNumericLabel(postLabel, s.max) : null;
    if (preVal !== null || postVal !== null) {
      items.push({
        id: s.id,
        name: s.name,
        max: s.max,
        seriesA: preVal !== null && preLabel ? { label: preLabel, value: preVal } : undefined,
        seriesB: postVal !== null && postLabel ? { label: postLabel, value: postVal } : undefined,
      });
    }
  }

  if (items.length > 0) {
    widgets.push({
      kind: 'compareBars',
      id: 'hs_subject_compare',
      title: '单科成绩对比',
      legendA: '选科前',
      legendB: '选科后',
      colorA: '#60A5FA',
      colorB: '#E53F52',
      items,
    });
  }

  return widgets;
}

export function computeHighSchoolArchetype(
  wheels: WheelDefinition[],
  records: Record<string, SpinRecord>
): ProfileArchetype {
  const get = (id: string) => {
    const r = records[id];
    return r && !r.skipped && r.results.length ? r.results : [];
  };
  const first = (id: string) => get(id)[0] ?? '';

  const trajectory = extractGaokaoPoints(wheels, records);
  const firstScore = trajectory.length >= 2 ? trajectory[0].value : null;
  const lastScore = trajectory.length >= 1 ? trajectory[trajectory.length - 1].value : null;
  const delta = firstScore !== null && lastScore !== null ? lastScore - firstScore : 0;
  const isArts = getStudentTrack(records) === 'arts';
  const equivLast = lastScore !== null ? (isArts ? lastScore + 28 : lastScore) : null;

  const repeated = first('repeat_year').includes('是');
  const schoolLvl = first('high_school_level');
  const keyClass = first('key_class').includes('是');
  const familyRel = first('family_relation');
  const iq = first('iq');
  const love = first('dated').includes('是');
  const loveEnd = first('love_outcome');
  const friends = first('friend_count');
  const merit = first('three_good').includes('是');

  const tags: string[] = [];
  if (first('province')) tags.push(first('province'));
  if (first('gender')) tags.push(first('gender') === '男' ? '男生' : '女生');
  if (schoolLvl) tags.push(schoolLvl);
  if (keyClass) tags.push('重点班');
  if (merit) tags.push('三好学生');
  if (repeated) tags.push('复读逆袭');
  if (love && loveEnd.includes('是')) tags.push('终成眷属');
  if (familyRel.startsWith('SSS') || familyRel.startsWith('SS')) tags.push('神仙家庭');
  if (iq.includes('SS') || iq.includes('天才')) tags.push('高智商');
  if (friends === '0') tags.push('独行侠');
  else if (friends.includes('一大群')) tags.push('社交达人');

  if (equivLast !== null && equivLast >= 660 && firstScore !== null && firstScore <= (isArts ? 540 : 560)) {
    return {
      title: '大器晚成',
      subtitle: '前期蓄力，高考一鸣惊人',
      tags: tags.slice(0, 6),
      accentColor: '#E9435A',
      summary: `模考起步 ${firstScore} 分，最终冲至 ${lastScore} 分（+${delta}），用硬实力书写了最燃的逆袭剧本。`,
    };
  }
  if (repeated && trajectory.length >= 2) {
    const prev = trajectory[trajectory.length - 2].value;
    const diff = (lastScore ?? prev) - prev;
    if (diff >= 30) {
      return {
        title: '破茧重来',
        subtitle: '多战一年，终抵理想彼岸',
        tags: tags.slice(0, 6),
        accentColor: '#8E44EC',
        summary: `毅然选择复读，成绩较前一年提升 ${diff} 分，最终定格在 ${lastScore} 分，不负孤勇。`,
      };
    }
  }
  if (equivLast !== null && equivLast >= 675) {
    return {
      title: '天选学神',
      subtitle: '清北梯队，一路高歌猛进',
      tags: tags.slice(0, 6),
      accentColor: '#D63384',
      summary: `最终考出 ${lastScore} 分的耀眼成绩，是全校老师念念不忘的传奇人物。`,
    };
  }
  if (delta >= 55 && lastScore !== null) {
    return {
      title: '黑马逆袭',
      subtitle: '越到后期越稳健的后程选手',
      tags: tags.slice(0, 6),
      accentColor: '#F58216',
      summary: `从 ${firstScore} 分一路爬坡到 ${lastScore} 分（+${delta}），越接近终局越能爆发惊人能量。`,
    };
  }
  if (delta <= -55 && lastScore !== null) {
    return {
      title: '意难平剧本',
      subtitle: '实力犹在，只差一点考场运气',
      tags: tags.slice(0, 6),
      accentColor: '#5865F2',
      summary: `模考曾达 ${firstScore} 分，最终考出 ${lastScore} 分，人生路还长，这只是青春的一章。`,
    };
  }
  if (equivLast !== null && equivLast >= 600) {
    return {
      title: '稳健尖子生',
      subtitle: '脚踏实地，名校稳稳在握',
      tags: tags.slice(0, 6),
      accentColor: '#0FB89B',
      summary: `全程发挥扎实，最终收获 ${lastScore} 分，在自己的节奏里交出了漂亮的高中答卷。`,
    };
  }
  if (love && loveEnd.includes('是')) {
    return {
      title: '青春纯爱主角',
      subtitle: '比起分数，更珍贵的是并肩的人',
      tags: tags.slice(0, 6),
      accentColor: '#E9435A',
      summary: '校园心动最终修成正果，这份从校服开始的羁绊成了高中最闪亮的注脚。',
    };
  }
  if (friends.includes('一大群') || get('cadre').length > 0) {
    return {
      title: '热血校园达人',
      subtitle: '青春不只刷题，更有满屏故事',
      tags: tags.slice(0, 6),
      accentColor: '#1A9BFF',
      summary: '活跃在班级与校园的各个角落，把三年高中过成了热闹滚烫的群像剧。',
    };
  }

  const count = Object.values(records).filter((r) => !r.skipped && r.results.length > 0).length;
  if (count === 0) {
    return {
      title: '待生成的青春',
      subtitle: '转动第一个转盘，开启高中人生',
      tags: ['未开始'],
      accentColor: '#94A3B8',
      summary: '点击「点击旋转」或启动「自动流水线」，逐步生成专属高中生档案。',
    };
  }

  return {
    title: '平凡闪光少年',
    subtitle: '每一步选择，都拼出独一无二的你',
    tags: tags.slice(0, 6),
    accentColor: '#39B54A',
    summary:
      lastScore !== null
        ? `已记录 ${count} 项人生切片，最终高考 ${lastScore} 分，普通却炽热的青春最动人。`
        : `已记录 ${count} 项人生切片，命运齿轮仍在转动中……`,
  };
}
