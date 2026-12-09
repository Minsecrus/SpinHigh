import type { WheelCategoryId, WheelDefinition, WheelOption, WheelRule } from '../../../core/types';
import { makeWheelOptions } from '../../../core/weights';
import { VIDEO_RAINBOW } from '../../builtin/palettes';

/**
 * Helper to create colored WheelOptions using the exact 8-color rainbow cycle sampled from the video.
 */
function makeOpts(wheelId: string, items: Array<string | [string, number]>): WheelOption[] {
  return makeWheelOptions(wheelId, items, VIDEO_RAINBOW);
}

function w(
  id: string,
  title: string,
  category: WheelCategoryId,
  items: Array<string | [string, number]>,
  rule?: WheelRule,
  weightNote?: string
): WheelDefinition {
  return {
    id,
    title,
    category,
    options: makeOpts(id, items),
    rule: { inPipeline: true, ...(rule || {}) },
    isPreset: true,
    weightNote,
  };
}

// ===== Shared option lists (verified verbatim against reference video) =====

const PROVINCES_34: string[] = [
  '北京', '天津', '上海', '重庆', '河北', '山西', '辽宁', '吉林', '黑龙江',
  '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南',
  '广东', '广西', '海南', '四川', '贵州', '云南', '陕西', '甘肃', '青海',
  '内蒙古', '宁夏', '新疆', '西藏', '香港', '澳门', '台湾',
];

/** Provinces using 3+3 New Gaokao mode */
const PROVINCES_33: string[] = ['北京', '天津', '上海', '浙江', '山东', '海南'];

const TIER_7_EXACT: Array<[string, number]> = [
  ['SSS', 1],
  ['S', 3],
  ['A', 3],
  ['B', 3],
  ['C', 3],
  ['D', 3],
  ['E', 3],
];

const SUBJECTS_9: string[] = [
  '数学', '语文', '英语', '物理', '化学', '生物', '历史', '地理', '政治',
];

const ELECTIVES_6: string[] = ['物理', '化学', '生物', '历史', '地理', '政治'];

const CADRES_8: string[] = [
  '班长', '团支书', '纪律委员', '文体委员',
  '学习委员', '组织委员', '卫生委员', '心理委员',
];

const SCORE_150_10: string[] = [
  '30以下', '30-50', '50-70', '70-90', '90-100',
  '100-110', '110-120', '120-130', '130-140', '140-150',
];

const SCORE_100_7: string[] = [
  '20以下', '20-40', '40-60', '60-70', '70-80', '80-90', '90-100',
];

const SCORE_750_LABELS: string[] = [
  '700以上', '680', '660', '640', '620', '600', '580',
  '560', '540', '520', '500', '480', '460', '440',
  '420', '400', '380', '360', '340', '320', '300以下',
];

/** Exact integer weights measured from W064/W065/W068/W069 (普通学校, sum = 50 -> 2%/4%/6%/8%) */
const WEIGHTS_REGULAR_750 = [
  1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1,
];

/** Higher-centered bell weights for 重点学校 (sum = 62, peaking at 580–640) */
const WEIGHTS_KEY_750 = [
  3, 4, 5, 6, 7, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1,
];

/** Exact integer weights measured from ex_repeat_sc (复读后的高考分数, sum = 68) */
const WEIGHTS_REPEAT_750 = [
  2, 3, 4, 5, 6, 6, 6, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1,
];

const score750 = (weights: number[]): Array<[string, number]> =>
  SCORE_750_LABELS.map((lbl, i) => [lbl, weights[i]]);

/** Exact 58 science major categories transcribed verbatim from W071 & W075 */
const MAJORS_SCIENCE_58: string[] = [
  '数学', '物理学', '化学', '天文学', '地理科学', '大气科学', '海洋科学',
  '地球物理学', '地质学', '生物科学', '统计学', '力学类', '机械工程类',
  '仪器科学与工程类', '材料科学与工程类', '能源动力工程类', '电气工程类',
  '电子信息工程类', '自动化类', '计算机科学与工程类', '土木工程类',
  '水利水电工程类', '测绘工程类', '化工类', '制药工程类', '矿业工程类',
  '纺织工程类', '轻工类', '交通工程类', '海洋工程类', '航空航天类',
  '核工程类', '武器工程类', '环境科学与工程类', '农业工程类', '林业工程类',
  '生物医学工程', '食品科学与工程', '建筑学', '安全工程类', '生物工程类',
  '公安类', '农学类', '植物保护', '园艺学', '生态学', '农业资源与环境',
  '动物科学', '动物医学', '林学', '水产养殖类', '基础医学', '临床医学',
  '预防医学', '中医学', '药学', '中药学', '护理学',
];

/** 17 humanities/social-science major categories matching exact list count (17个选项) */
const MAJORS_ARTS_17: string[] = [
  '哲学类', '经济学类', '财政学类', '金融学类', '经济与贸易类',
  '法学类', '政治学类', '社会学类', '马克思主义理论类', '教育学类',
  '中国语言文学类', '外国语言文学类', '新闻传播学类', '历史学类',
  '工商管理类', '公共管理类', '艺术学类',
];

const KEY_SCHOOL_LEVELS = ['省级重点', '市级重点'];
const REGULAR_SCHOOL_LEVELS = ['次级水平', '一般水平', '差点没考上'];

/**
 * Complete "用转盘创造一个高中生" wheel suite — 104 linked wheels in exact reference video order.
 * Every opened wheel uses exact verbatim option text and pixel-measured integer sector weights.
 */
export function buildHighSchoolWheels(): WheelDefinition[] {
  const list: WheelDefinition[] = [
    // ===== 1. 基础档案 =====
    w(
      'province',
      '学籍',
      'basic',
      PROVINCES_34,
      undefined,
      '原视频精确还原：34 个省级行政区等权分布'
    ),
    w(
      'hometown_type',
      '成长所在地',
      'basic',
      ['省会城市', '普通地级市', '县城城区', '乡镇农村'],
      undefined,
      '原视频精确还原：4 项等权'
    ),
    w(
      'gender',
      '性别',
      'basic',
      ['男', '女'],
      { badge: '决定身高体重分支' },
      '原视频精确还原：1:1 等权'
    ),
    w(
      'height_m',
      '身高cm(男)',
      'basic',
      [
        ['155以下', 1],
        ['155-165', 1],
        ['165-170', 2],
        ['170-175', 2],
        ['175-180', 2],
        ['180-190', 2],
        ['190以上', 1],
      ],
      {
        badge: '仅男生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '男', reason: '性别为女，跳过男生身高' }],
      },
      '未触发分支补全（对应原列表 7 个选项），权重可随时微调'
    ),
    w(
      'height_f',
      '身高cm（女）',
      'basic',
      [
        ['140以下', 1],
        ['140-150', 1],
        ['150-160', 2],
        ['160-170', 2],
        ['170-180', 2],
        ['180-190', 2],
        ['190以上', 2],
      ],
      {
        badge: '仅女生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '女', reason: '性别为男，跳过女生身高' }],
      },
      '原视频像素精确还原：权重 1:1:2:2:2:2:2'
    ),
    w(
      'weight_m',
      '体重kg（男）',
      'basic',
      [
        ['50以下', 1],
        ['50-60', 2],
        ['60-70', 2],
        ['70-80', 2],
        ['80-90', 2],
        ['90-100', 2],
        ['100以上', 1],
      ],
      {
        badge: '仅男生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '男', reason: '性别为女，跳过男生体重' }],
      },
      '未触发分支补全（对应原列表 7 个选项），参考女生 1:2:2:2:2:2:1 权重'
    ),
    w(
      'weight_f',
      '体重kg（女）',
      'basic',
      [
        ['40以下', 1],
        ['40-50', 2],
        ['50-60', 2],
        ['60-70', 2],
        ['70-80', 2],
        ['80-90', 2],
        ['90以上', 1],
      ],
      {
        badge: '仅女生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '女', reason: '性别为男，跳过女生体重' }],
      },
      '原视频像素精确还原：权重 1:2:2:2:2:2:1'
    ),
    w(
      'appearance',
      '外貌',
      'basic',
      TIER_7_EXACT,
      undefined,
      '原视频像素精确还原：SSS 为 1，其余 S~E 各为 3（SSS 约 5.3%）'
    ),

    // ===== 2. 家庭背景 =====
    w(
      'family_bg',
      '家庭背景',
      'family',
      [
        ['孤儿', 1],
        ['单亲家庭', 5],
        ['重组家庭', 5],
        ['留守家庭', 5],
        ['正常家庭', 15],
        ['弟弟妹妹众多', 5],
      ],
      { badge: '影响父母学历次数' },
      '原视频像素精确还原：权重 1:5:5:5:15:5（正常家庭 41.7%，孤儿 2.8%）'
    ),
    w(
      'parent_edu',
      '父母学历(抽两次，单亲抽一次)',
      'family',
      ['文盲', '小学', '初中', '高中或中专', '大学本科', '大学专科', '研究生'],
      {
        badge: '动态 1~2 次',
        conditions: [
          {
            wheelId: 'family_bg',
            op: 'notEquals',
            value: '孤儿',
            reason: '家庭背景为孤儿，跳过父母学历',
          },
        ],
        drawCount: {
          defaultCount: 2,
          fromWheelId: 'family_bg',
          matchMap: [{ includes: '单亲', count: 1 }],
        },
        uniqueDraws: false,
      },
      '原视频精确还原：7 项等权（顺序严格保留 大学本科 在 大学专科 之前）'
    ),
    w(
      'economy',
      '经济水平',
      'family',
      [
        ['SSS（请输入文本）', 1],
        ['S（富甲一方）', 3],
        ['A（小有资产）', 3],
        ['B（平凡小康）', 3],
        ['C（生活拮据）', 3],
        ['D（家徒四壁）', 3],
        ['E（负债累累）', 2],
      ],
      undefined,
      '原视频像素精确还原：权重 1:3:3:3:3:3:2'
    ),
    w(
      'family_relation',
      '家庭关系',
      'family',
      [
        ['SSS（神仙家庭）', 1],
        ['S（和谐友爱）', 3],
        ['A（寻常温馨）', 3],
        ['B（小有争执）', 3],
        ['C（冷漠疏离）', 3],
        ['D（冲突紧张）', 3],
        ['E（水火不容）', 3],
      ],
      undefined,
      '原视频像素精确还原：权重 1:3:3:3:3:3:3（注：原视频 E（）括号为空，此处补全可读文案）'
    ),

    // ===== 3. 天赋性格 =====
    w(
      'iq',
      '智商',
      'talent',
      TIER_7_EXACT,
      undefined,
      '原视频像素精确还原：权重 1:3:3:3:3:3:3'
    ),
    w(
      'eq',
      '情商',
      'talent',
      TIER_7_EXACT,
      undefined,
      '原视频像素精确还原：权重 1:3:3:3:3:3:3'
    ),
    w(
      'memory',
      '记忆力',
      'talent',
      TIER_7_EXACT,
      undefined,
      '原视频像素精确还原：权重 1:3:3:3:3:3:3'
    ),
    w(
      'expression',
      '表达能力',
      'talent',
      TIER_7_EXACT,
      undefined,
      '原视频像素精确还原：权重 1:3:3:3:3:3:3'
    ),
    w(
      'physique',
      '身体素质',
      'talent',
      [
        ['SSS（铁人）', 1],
        ['S（强壮）', 3],
        ['A（健康）', 3],
        ['B（偶有小病）', 3],
        ['C（弱不禁风）', 3],
        ['D（医院常客）', 3],
        ['E（病痛缠身）', 3],
      ],
      undefined,
      '原视频像素精确还原：权重 1:3:3:3:3:3:3'
    ),
    w(
      'emotion_traits',
      '情绪特点(抽两个)',
      'talent',
      [
        '乐观', '悲观', '易怒', '焦虑', '麻木', '元气',
        '抑郁', '松弛', '紧绷', '多愁善感', '面无表情',
      ],
      { drawCount: 2, uniqueDraws: true, badge: '不重复抽2个' },
      '原视频精确还原：11 项等权'
    ),
    w(
      'behavior_habits',
      '行为习惯(抽两个)',
      'talent',
      [
        '爱摆烂', '卷王', '怕麻烦', '爱操心', '摸鱼', '劳模',
        '急性子', '慢半拍', '拖延症', '强迫症', '完美主义', '空想派',
        '天然呆', '嘴硬', '老好人', '讨好型', '记仇', '杠精',
      ],
      { drawCount: 2, uniqueDraws: true, badge: '不重复抽2个' },
      '原视频精确还原：18 项等权'
    ),
    w(
      'social_trait',
      '社交特点',
      'talent',
      ['社恐', '社牛', '慢热', '自来熟', '话痨', '闷骚', '高冷', '独行侠', '过度礼貌'],
      undefined,
      '原视频精确还原：9 项等权'
    ),

    // ===== 4. 学校班级 =====
    w(
      'middle_school_grade',
      '初中成绩水平',
      'school',
      [
        ['SSS', 1],
        ['S', 2],
        ['A', 3],
        ['B', 3],
        ['C', 3],
        ['D', 3],
        ['E', 3],
      ],
      undefined,
      '原视频像素精确还原：权重 1:2:3:3:3:3:3'
    ),
    w(
      'high_school_level',
      '高中学校水平',
      'school',
      [
        ['省级重点', 1],
        ['市级重点', 3],
        ['次级水平', 3],
        ['一般水平', 3],
        ['差点没考上', 3],
      ],
      { badge: '决定模考分数池' },
      '原视频像素精确还原：权重 1:3:3:3:3（省级重点约 7.7%）'
    ),
    w(
      'school_management',
      '学校管理模式',
      'school',
      ['自由轻松', '松紧有度', '纪律严苛', '衡水模式'],
      undefined,
      '原视频精确还原：4 项等权'
    ),
    w(
      'home_distance',
      '家离学校距离',
      'school',
      [
        ['不到100m', 1],
        ['1km以内', 3],
        ['1-3km', 4],
        ['3-10km', 4],
        ['10-30km', 3],
        ['30km以外', 3],
      ],
      undefined,
      '原视频像素精确还原：权重 1:3:4:4:3:3'
    ),
    w(
      'boarding',
      '是否住校',
      'school',
      [
        ['是', 1],
        ['否', 2],
      ],
      undefined,
      '原视频像素精确还原：是 33.3% / 否 66.7%（1:2）'
    ),
    w(
      'key_class',
      '是否进入重点班',
      'school',
      [
        ['是', 1],
        ['否', 5],
      ],
      undefined,
      '原视频像素精确还原：是 16.7% / 否 83.3%（1:5）'
    ),
    w(
      'homeroom_teacher',
      '班主任教什么',
      'school',
      SUBJECTS_9,
      undefined,
      '原视频精确还原：9 科等权'
    ),
    w(
      'is_specialty',
      '是否为特长生',
      'school',
      [
        ['是', 1],
        ['否', 5],
      ],
      undefined,
      '原视频像素精确还原：是 16.7% / 否 83.3%（1:5）'
    ),
    w(
      'specialty_type',
      '特长生类型',
      'school',
      ['体育', '美术', '音乐', '舞蹈', '播音主持', '学科竞赛'],
      {
        badge: '仅特长生',
        conditions: [
          { wheelId: 'is_specialty', op: 'equals', value: '是', reason: '非特长生，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 6 个选项），可自由编辑'
    ),
    w(
      'run_cadre_pre',
      '是否竞选班干部',
      'school',
      [
        ['是', 1],
        ['否', 2],
      ],
      undefined,
      '原视频还原：是 1 / 否 2'
    ),
    w(
      'cadre',
      '选为什么班干部',
      'school',
      CADRES_8,
      {
        badge: '仅竞选成功',
        conditions: [
          { wheelId: 'run_cadre_pre', op: 'equals', value: '是', reason: '未竞选班干部，已跳过' },
        ],
      },
      '原视频精确还原：8 项等权'
    ),
    w(
      'run_rep_pre',
      '是否竞选课代表',
      'school',
      [
        ['是', 1],
        ['否', 2],
      ],
      undefined,
      '原视频像素精确还原：是 33.3% / 否 66.7%（1:2）'
    ),
    w(
      'rep_pre',
      '选为什么课代表',
      'school',
      SUBJECTS_9,
      {
        badge: '仅竞选课代表',
        conditions: [
          { wheelId: 'run_rep_pre', op: 'equals', value: '是', reason: '未竞选课代表，已跳过' },
        ],
      },
      '原视频精确还原：9 科等权'
    ),

    // ===== 5. 选科前成绩 =====
    w('score_pre_math', '数学分数（选科前）', 'scores', SCORE_150_10, { meta: { scoreMax: 150 } }, '原视频精确还原：10 档等权'),
    w('score_pre_chinese', '语文分数（选科前）', 'scores', SCORE_150_10, { meta: { scoreMax: 150 } }, '原视频精确还原：10 档等权'),
    w('score_pre_english', '英语分数（选科前）', 'scores', SCORE_150_10, { meta: { scoreMax: 150 } }, '原视频精确还原：10 档等权'),
    w('score_pre_physics', '物理分数（选科前）', 'scores', SCORE_100_7, { meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_pre_chemistry', '化学分数（选科前）', 'scores', SCORE_100_7, { meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_pre_biology', '生物分数（选科前）', 'scores', SCORE_100_7, { meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_pre_history', '历史分数（选科前）', 'scores', SCORE_100_7, { meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_pre_geography', '地理分数（选科前）', 'scores', SCORE_100_7, { meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_pre_politics', '政治分数（选科前）', 'scores', SCORE_100_7, { meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),

    // ===== 6. 选科分班 =====
    w(
      'subject_dir_312',
      '选科方向（3+1+2）',
      'subjects',
      [
        ['物理方向', 5],
        ['历史方向', 1],
      ],
      {
        badge: '3+1+2省份',
        conditions: [
          {
            wheelId: 'province',
            op: 'notIn',
            value: PROVINCES_33,
            reason: '该省实行 3+3 模式，自动转入 3+3 选科',
          },
        ],
      },
      '原视频像素精确还原：物理方向 83.3% / 历史方向 16.7%（5:1）'
    ),
    w(
      'subject_phy_312',
      '物理方向（3+1+2）',
      'subjects',
      [
        ['物化生', 11],
        ['物化地', 3],
        ['物化政', 3],
        ['物生地', 2],
        ['物生政', 2],
        ['物地政', 1],
      ],
      {
        badge: '仅物理方向',
        conditions: [
          { wheelId: 'subject_dir_312', op: 'equals', value: '物理方向', reason: '非物理方向，已跳过' },
        ],
      },
      '原视频像素精确还原：权重 11:3:3:2:2:1（物化生占 50%）'
    ),
    w(
      'subject_his_312',
      '历史方向（3+1+2）',
      'subjects',
      [
        ['史政地', 8],
        ['史政生', 4],
        ['史地生', 4],
        ['史化政', 2],
        ['史化地', 2],
        ['史化生', 1],
      ],
      {
        badge: '仅历史方向',
        conditions: [
          { wheelId: 'subject_dir_312', op: 'equals', value: '历史方向', reason: '非历史方向，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 6 个选项），贴近真实选科比例'
    ),
    w(
      'subject_33',
      '选科方向（3+3）(抽三次)',
      'subjects',
      ELECTIVES_6,
      {
        drawCount: 3,
        uniqueDraws: true,
        badge: '3+3省份 · 抽3科',
        conditions: [
          {
            wheelId: 'province',
            op: 'in',
            value: PROVINCES_33,
            reason: '该省实行 3+1+2 模式，已跳过 3+3',
          },
        ],
      },
      '对应原列表 6 科不重复抽 3 次（适用于京津沪浙鲁琼）'
    ),
    w(
      'run_cadre_post',
      '选科后是否竞选班干部',
      'subjects',
      [
        ['是', 1],
        ['否', 3],
      ],
      undefined,
      '原视频像素精确还原：是 25% / 否 75%（1:3）'
    ),
    w(
      'cadre_post',
      '选为什么班干部（选科后）',
      'subjects',
      CADRES_8,
      {
        badge: '仅分班后竞选',
        conditions: [
          { wheelId: 'run_cadre_post', op: 'equals', value: '是', reason: '分班后未竞选班干部，已跳过' },
        ],
      },
      '原视频精确还原：8 项等权'
    ),
    w(
      'run_rep_post',
      '选科后是否竞选课代表',
      'subjects',
      [
        ['是', 1],
        ['否', 2],
      ],
      undefined,
      '原视频像素精确还原：是 33.3% / 否 66.7%（1:2）'
    ),
    w(
      'rep_post',
      '选为什么课代表(未选科目重抽)',
      'subjects',
      SUBJECTS_9,
      {
        badge: '未选科目自动重抽',
        conditions: [
          { wheelId: 'run_rep_post', op: 'equals', value: '是', reason: '分班后未竞选课代表，已跳过' },
        ],
        rerollConstraint: {
          type: 'hs:mustBeSelectedSubject',
          targetWheelId: 'subject_phy_312',
          message: '自动重抽课代表',
          maxRetries: 12,
        },
      },
      '原视频精确还原：9 科等权，流水线自动过滤未选修科目'
    ),

    // ===== 7. 日常作息 =====
    w(
      'school_arrive_time',
      '学校规定到校时间',
      'routine',
      ['6:00', '6:20', '6:40', '7:00', '7:20'],
      undefined,
      '原视频精确还原：5 项等权'
    ),
    w(
      'wakeup_time',
      '自己起床时间(晚于到校时间重抽)',
      'routine',
      ['3:30', '4:00', '4:30', '4:50', '5:10', '5:30', '5:50', '6:10', '6:30', '6:50'],
      {
        badge: '晚于到校自动重抽',
        rerollConstraint: {
          type: 'timeBeforeWheel',
          targetWheelId: 'school_arrive_time',
          message: '触发自动重抽',
          maxRetries: 10,
        },
      },
      '原视频精确还原：10 项等权，晚于到校时间自动重抽'
    ),
    w(
      'school_leave_time',
      '放学时间',
      'routine',
      ['21:30', '22:00', '22:30'],
      undefined,
      '原视频精确还原：3 项等权'
    ),
    w(
      'bed_time',
      '一般入睡时间(早于放学时间重抽)',
      'routine',
      ['22:00', '22:30', '23:00', '23:30', '0:00', '0:30', '1:00', '1:30', '2:00'],
      {
        badge: '早于放学自动重抽',
        rerollConstraint: {
          type: 'timeAfterWheel',
          targetWheelId: 'school_leave_time',
          message: '触发自动重抽',
          maxRetries: 10,
        },
      },
      '原视频精确还原：9 项等权（凌晨 0:00~2:00 自动识别为放学之后）'
    ),

    // ===== 8. 校园生活 =====
    w(
      'join_sports',
      '是否报名校运会',
      'campus',
      [
        ['是', 1],
        ['否', 2],
      ],
      undefined,
      '原视频像素精确还原：是 33.3% / 否 66.7%（1:2）'
    ),
    w(
      'sports_count',
      '参加几次',
      'campus',
      ['1', '2', '3'],
      {
        badge: '决定项目/名次次数',
        conditions: [
          { wheelId: 'join_sports', op: 'equals', value: '是', reason: '未报名校运会，已跳过' },
        ],
      },
      '原视频精确还原：3 项等权'
    ),
    w(
      'sports_event',
      '报名项目',
      'campus',
      ['100m', '200m', '400m', '跳远', '跳高', '800m', '1500m', '3000m', '铅球'],
      {
        badge: '按参加次数抽取',
        conditions: [
          { wheelId: 'join_sports', op: 'equals', value: '是', reason: '未报名校运会，已跳过' },
        ],
        drawCount: {
          defaultCount: 1,
          parseNumberFromWheelId: 'sports_count',
          maxCount: 3,
        },
        uniqueDraws: true,
      },
      '原视频精确还原：9 项等权'
    ),
    w(
      'sports_rank',
      '获得名次(参加几次转几次)',
      'campus',
      [
        ['冠军', 1],
        ['亚军', 1],
        ['季军', 1],
        ['4-5名', 2],
        ['6-8名', 2],
        ['未进决赛', 3],
      ],
      {
        badge: '动态 1~3 次',
        conditions: [
          { wheelId: 'join_sports', op: 'equals', value: '是', reason: '未报名校运会，已跳过' },
        ],
        drawCount: {
          defaultCount: 1,
          parseNumberFromWheelId: 'sports_count',
          maxCount: 3,
        },
        uniqueDraws: false,
      },
      '原视频像素还原：权重 1:1:1:2:2:3（未进决赛 30%）'
    ),
    w(
      'join_arts',
      '是否参与文艺活动',
      'campus',
      [
        ['是', 1],
        ['否', 2],
      ],
      undefined,
      '原视频像素精确还原：是 33.3% / 否 66.7%（1:2）'
    ),
    w(
      'arts_type',
      '参与什么类型活动',
      'campus',
      ['歌唱声乐', '舞蹈表演', '乐器演奏', '小品朗诵/主持'],
      {
        badge: '仅参与文艺活动',
        conditions: [
          { wheelId: 'join_arts', op: 'equals', value: '是', reason: '未参与文艺活动，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 4 个选项），可自由编辑'
    ),
    w(
      'arts_award',
      '获得奖项(参与文艺活动)',
      'campus',
      [
        ['特等奖', 1],
        ['一等奖', 1],
        ['二等奖', 2],
        ['三等奖', 2],
        ['优秀奖', 2],
        ['未获奖', 3],
      ],
      {
        badge: '仅参与文艺活动',
        conditions: [
          { wheelId: 'join_arts', op: 'equals', value: '是', reason: '未参与文艺活动，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 6 个选项），参考校运会阶梯权重'
    ),
    w(
      'friend_count',
      '有多少个朋友',
      'campus',
      [
        ['0', 1],
        ['1', 2],
        ['2', 2],
        ['3', 2],
        ['一大群', 1],
      ],
      undefined,
      '原视频像素精确还原：权重 1:2:2:2:1'
    ),
    w(
      'best_friend_rel',
      '和最好的朋友的关系',
      'campus',
      ['高山流水', '形影不离', '平平常常', '渐行渐远', '狠心决裂'],
      {
        badge: '需≥1个朋友',
        conditions: [
          { wheelId: 'friend_count', op: 'notEquals', value: '0', reason: '朋友数量为 0，已跳过' },
        ],
      },
      '原视频精确还原：5 项等权'
    ),
    w(
      'dated',
      '是否谈过恋爱',
      'campus',
      [
        ['是', 1],
        ['否', 5],
      ],
      undefined,
      '原视频像素精确还原：是 16.7% / 否 83.3%（1:5）'
    ),
    w(
      'love_count',
      '谈过几次',
      'campus',
      [
        ['1次', 5],
        ['2次', 3],
        ['3次', 2],
        ['4次', 1],
        ['5次及以上', 1],
      ],
      {
        badge: '仅谈过恋爱',
        conditions: [
          { wheelId: 'dated', op: 'equals', value: '是', reason: '未谈过恋爱，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 5 个选项）'
    ),
    w(
      'love_outcome',
      '毕业后是否修成正果',
      'campus',
      [
        ['是', 1],
        ['否', 4],
      ],
      {
        badge: '仅谈过恋爱',
        conditions: [
          { wheelId: 'dated', op: 'equals', value: '是', reason: '未谈过恋爱，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 2 个选项，默认 1:4）'
    ),
    w(
      'teacher_attitude',
      '老师对你的态度',
      'campus',
      [
        ['偏爱有加', 2],
        ['重点关注', 3],
        ['寻常态度', 3],
        ['刻意回避', 1],
      ],
      undefined,
      '原视频像素精确还原：权重 2:3:3:1'
    ),
    w(
      'self_study_first',
      '自习课最先学什么',
      'campus',
      ['数学', '语文', '英语', '三门副科', '畅想未来', '思考哲学'],
      undefined,
      '原视频精确还原：6 项等权'
    ),
    w(
      'math_problems_per_class',
      '一节课内能做多少道数学题',
      'campus',
      ['1', '2-3', '4-5', '6-10', '10道以上', '0'],
      undefined,
      '原视频精确还原：6 项等权'
    ),
    w(
      'math_accuracy',
      '正确率有多少',
      'campus',
      ['100%', '80%', '50%', '20%', '0%'],
      undefined,
      '原视频精确还原：5 项等权'
    ),
    w(
      'three_good',
      '是否获得过三好学生',
      'campus',
      [
        ['是', 1],
        ['否', 2],
      ],
      undefined,
      '原视频像素精确还原：是 33.3% / 否 66.7%（1:2）'
    ),
    w(
      'three_good_count',
      '获得过几次三好学生',
      'campus',
      [
        ['1次', 3],
        ['2次', 2],
        ['3次', 1],
      ],
      {
        badge: '仅获三好学生',
        conditions: [
          { wheelId: 'three_good', op: 'equals', value: '是', reason: '未获三好学生，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 3 个选项）'
    ),
    w(
      'punished',
      '是否受到过处分',
      'campus',
      [
        ['是', 2],
        ['否', 3],
      ],
      undefined,
      '原视频像素精确还原：是 40% / 否 60%（2:3）'
    ),
    w(
      'punish_count',
      '受到过几次处分',
      'campus',
      [
        ['1次', 3],
        ['2次', 2],
        ['3次', 1],
      ],
      {
        badge: '决定原因次数',
        conditions: [
          { wheelId: 'punished', op: 'equals', value: '是', reason: '未受过处分，已跳过' },
        ],
      },
      '未触发分支补全（对应原列表 3 个选项）'
    ),
    w(
      'punish_reason',
      '处分原因（受到几次抽几次）',
      'campus',
      [
        '带手机被抓', '逃课旷课', '考试作弊', '打架斗殴', '早恋被抓',
        '顶撞老师', '翻墙出校', '抽烟喝酒', '课堂睡觉屡教不改', '抄作业被抓',
        '宿舍夜聊违规', '染发烫发违纪', '迟到早退过多', '破坏公物', '携带违禁物品',
      ],
      {
        badge: '动态 1~3 次',
        conditions: [
          { wheelId: 'punished', op: 'equals', value: '是', reason: '未受过处分，已跳过' },
        ],
        drawCount: {
          defaultCount: 1,
          parseNumberFromWheelId: 'punish_count',
          maxCount: 3,
        },
        uniqueDraws: true,
      },
      '未触发分支补全（对应原列表 15 个选项），可自由编辑'
    ),

    // ===== 9. 选科后成绩（仅抽主科 + 已选副科） =====
    w('score_post_math', '数学分数（选科后）', 'scores', SCORE_150_10, { meta: { scoreMax: 150 } }, '原视频精确还原：10 档等权'),
    w('score_post_chinese', '语文分数（选科后）', 'scores', SCORE_150_10, { meta: { scoreMax: 150 } }, '原视频精确还原：10 档等权'),
    w('score_post_english', '英语分数（选科后）', 'scores', SCORE_150_10, { meta: { scoreMax: 150 } }, '原视频精确还原：10 档等权'),
    w('score_post_physics', '物理原始分数（选科后）', 'scores', SCORE_100_7, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '物' } }], badge: '选物理触发', meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_post_chemistry', '化学原始分数（选科后）', 'scores', SCORE_100_7, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '化' } }], badge: '选化学触发', meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_post_biology', '生物原始分数（选科后）', 'scores', SCORE_100_7, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '生' } }], badge: '选生物触发', meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_post_history', '历史原始分数（选科后）', 'scores', SCORE_100_7, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '史' } }], badge: '选历史触发', meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_post_geography', '地理原始分数（选科后）', 'scores', SCORE_100_7, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '地' } }], badge: '选地理触发', meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),
    w('score_post_politics', '政治原始分数（选科后）', 'scores', SCORE_100_7, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '政' } }], badge: '选政治触发', meta: { scoreMax: 100 } }, '原视频精确还原：7 档等权'),

    w(
      'regret_subject',
      '是否后悔自己的选科',
      'subjects',
      ['是', '否'],
      undefined,
      '原视频像素精确还原：1:1 等权'
    ),
    w(
      'change_subject',
      '是否更改选科',
      'subjects',
      [
        ['是', 1],
        ['否', 5],
      ],
      undefined,
      '原视频像素精确还原：是 16.7% / 否 83.3%（1:5）'
    ),

    // ===== 10. 模考、高考与录取 =====
    w(
      'g2_peak_key',
      '高二最高分数(重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '高二最高', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对应原列表 21 档分数，重点学校峰值 600–620（可微调）'
    ),
    w(
      'g2_peak_reg',
      '高二最高分数(普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '高二最高', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '原视频像素精确还原：21 档权重总和 50（2%/4%/6%/8%，峰值 500–560）'
    ),
    w(
      'g3_mock1_key',
      '高三一模分数(重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '一模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对应原列表 21 档分数，重点学校分布（可微调）'
    ),
    w(
      'g3_mock1_reg',
      '高三一模分数(普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '一模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '原视频像素精确还原：21 档权重总和 50（2%/4%/6%/8%）'
    ),
    w(
      'g3_mock2_key',
      '高三二模分数(重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '二模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对应原列表 21 档分数，重点学校分布（可微调）'
    ),
    w(
      'g3_mock2_reg',
      '高三二模分数(普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '二模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '原视频像素精确还原：21 档权重总和 50（2%/4%/6%/8%）'
    ),
    w(
      'g3_mock3_key',
      '高三三模分数(重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '三模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对应原列表 21 档分数，重点学校分布（可微调）'
    ),
    w(
      'g3_mock3_reg',
      '高三三模分数(普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '三模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '原视频像素精确还原：21 档权重总和 50（2%/4%/6%/8%）'
    ),
    w(
      'gaokao_key',
      '高考分数(重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '高考', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对应原列表 21 档分数，重点学校分布（可微调）'
    ),
    w(
      'gaokao_reg',
      '高考分数(普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '高考', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '原视频像素精确还原：21 档权重总和 50（2%/4%/6%/8%）'
    ),
    w(
      'admit_province',
      '录取院校所在省份',
      'gaokao',
      PROVINCES_34,
      undefined,
      '原视频精确还原：34 省级行政区等权'
    ),
    w(
      'admit_major_arts',
      '录取到的专业类别(文)',
      'gaokao',
      MAJORS_ARTS_17,
      { customRules: [{ type: 'hs:requiresTrack', params: { track: 'arts' } }], badge: '偏文方向触发' },
      '未触发分支补全（严格对应原列表 17 个选项），可自由编辑'
    ),
    w(
      'admit_major_sci',
      '录取到的专业类别(理)',
      'gaokao',
      MAJORS_SCIENCE_58,
      { customRules: [{ type: 'hs:requiresTrack', params: { track: 'science' } }], badge: '偏理方向触发' },
      '原视频逐项精确还原：58 个理工农医专业类别等权'
    ),
    w(
      'repeat_year',
      '是否选择复读',
      'gaokao',
      [
        ['是', 1],
        ['否', 6],
      ],
      undefined,
      '原视频像素精确还原：是 14.3% / 否 85.7%（1:6）'
    ),
    w(
      'repeat_gaokao_score',
      '复读后的高考分数',
      'gaokao',
      score750(WEIGHTS_REPEAT_750),
      {
        badge: '仅复读触发',
        meta: { scoreStage: '复读高考', scoreMax: 750 },
        conditions: [
          { wheelId: 'repeat_year', op: 'equals', value: '是', reason: '未选择复读，已跳过' },
        ],
      },
      '原视频像素精确还原：权重总和 68（峰值上移至 560–620 分）'
    ),
    w(
      'repeat_admit_province',
      '复读后录取院校所在省份',
      'gaokao',
      PROVINCES_34,
      {
        badge: '仅复读触发',
        conditions: [
          { wheelId: 'repeat_year', op: 'equals', value: '是', reason: '未选择复读，已跳过' },
        ],
      },
      '还原视频复读后重新抽取录取省份流程（34 省等权）'
    ),
    w(
      'repeat_admit_major_arts',
      '复读后录取专业类别(文)',
      'gaokao',
      MAJORS_ARTS_17,
      {
        customRules: [{ type: 'hs:requiresTrack', params: { track: 'arts' } }],
        badge: '复读·偏文',
        conditions: [
          { wheelId: 'repeat_year', op: 'equals', value: '是', reason: '未选择复读，已跳过' },
        ],
      },
      '还原视频复读后重新抽取专业流程（17 项等权）'
    ),
    w(
      'repeat_admit_major_sci',
      '复读后录取专业类别(理)',
      'gaokao',
      MAJORS_SCIENCE_58,
      {
        customRules: [{ type: 'hs:requiresTrack', params: { track: 'science' } }],
        badge: '复读·偏理',
        conditions: [
          { wheelId: 'repeat_year', op: 'equals', value: '是', reason: '未选择复读，已跳过' },
        ],
      },
      '还原视频复读后重新抽取专业流程（58 项等权）'
    ),
  ];

  return list.map((item, idx) => ({ ...item, order: idx + 1 }));
}
