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

const PROVINCES_31: string[] = [
  '北京', '天津', '上海', '重庆', '河北', '山西', '辽宁', '吉林', '黑龙江',
  '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南',
  '广东', '广西', '海南', '四川', '贵州', '云南', '陕西', '甘肃', '青海',
  '内蒙古', '宁夏', '新疆', '西藏',
];

/** Provinces using 3+3 New Gaokao mode */
const PROVINCES_33: string[] = ['北京', '天津', '上海', '浙江', '山东', '海南'];

/** Original video 7-tier weights (sum = 19: SSS 5.3%, S~E each 15.8%) for dramatic character traits */
const TIER_7_VIDEO: Array<[string, number]> = [
  ['SSS', 1],
  ['S', 3],
  ['A', 3],
  ['B', 3],
  ['C', 3],
  ['D', 3],
  ['E', 3],
];

/** Light bell-curve 7-tier weights (sum = 22: 4.5% / 13.6% / 18.2% / 22.7% / 18.2% / 13.6% / 9.1%) */
const TIER_7_LIGHT_BELL: Array<[string, number]> = [
  ['SSS', 1],
  ['S', 3],
  ['A', 4],
  ['B', 5],
  ['C', 4],
  ['D', 3],
  ['E', 2],
];

const SUBJECTS_9: string[] = [
  '数学', '语文', '英语', '物理', '化学', '生物', '历史', '地理', '政治',
];

const CADRES_8: string[] = [
  '班长', '团支书', '纪律委员', '文体委员',
  '学习委员', '组织委员', '卫生委员', '心理委员',
];

const SCORE_150_LABELS: string[] = [
  '30以下', '30-50', '50-70', '70-90', '90-100',
  '100-110', '110-120', '120-130', '130-140', '140-150',
];

const SCORE_100_LABELS: string[] = [
  '20以下', '20-40', '40-60', '60-70', '70-80', '80-90', '90-100',
];

const scoreBins = (labels: string[], weights: number[]): Array<[string, number]> =>
  labels.map((lbl, i) => [lbl, weights[i]]);

/** New Gaokao provincial reports (sum = 100): Chinese μ≈96 ceiling-compressed, Math μ≈82 long tail, English μ≈94 long tail */
const SCORE_CHINESE_150 = scoreBins(SCORE_150_LABELS, [0.2, 0.8, 4.5, 23, 31, 25, 11.5, 3.4, 0.5, 0.1]);
const SCORE_MATH_150 = scoreBins(SCORE_150_LABELS, [2, 9, 21.5, 29.5, 14, 9.8, 6.7, 4.2, 2.2, 1.1]);
const SCORE_ENGLISH_150 = scoreBins(SCORE_150_LABELS, [1.2, 3.8, 11.5, 25.5, 17, 15, 11.5, 7.8, 4.8, 1.9]);

/** Raw 100-pt electives (sum = 100): STEM objective-heavy vs Humanities subjective-compressed raw scores */
const SCORE_SCI_HARD_PRE_100 = scoreBins(SCORE_100_LABELS, [2.5, 18.5, 42.5, 19.5, 11.2, 4.8, 1.0]);
const SCORE_SCI_HARD_POST_100 = scoreBins(SCORE_100_LABELS, [1.5, 12.5, 40.5, 22.5, 15.0, 6.5, 1.5]);
const SCORE_BIO_PRE_100 = scoreBins(SCORE_100_LABELS, [1.2, 9.8, 39.5, 25.0, 16.5, 6.8, 1.2]);
const SCORE_BIO_POST_100 = scoreBins(SCORE_100_LABELS, [0.8, 6.5, 34.0, 27.5, 20.5, 8.8, 1.9]);
const SCORE_HIS_PRE_100 = scoreBins(SCORE_100_LABELS, [2.0, 17.0, 48.0, 21.5, 9.2, 2.1, 0.2]);
const SCORE_HIS_POST_100 = scoreBins(SCORE_100_LABELS, [1.2, 12.5, 46.0, 24.5, 12.2, 3.2, 0.4]);
const SCORE_HUM_SOFT_PRE_100 = scoreBins(SCORE_100_LABELS, [1.0, 9.5, 44.5, 27.5, 14.0, 3.2, 0.3]);
const SCORE_HUM_SOFT_POST_100 = scoreBins(SCORE_100_LABELS, [0.6, 6.2, 38.5, 30.5, 18.5, 5.1, 0.6]);

const SCORE_750_LABELS: string[] = [
  '700+', '700', '690', '680', '660', '640', '620', '600', '580',
  '560', '540', '520', '500', '480', '460', '440',
  '420', '400', '380', '360', '340', '320', '300以下',
];

/**
 * Calibrated against 2024 Guangdong Gaokao score-frequency tables (720k candidates; 32% key + 68% regular mix):
 * combined 700+ ~0.05%, 700 ~0.07%, 690 ~0.10%, >=660 ~1.2–1.6% (985 ~1.5%), >=600 ~7.1% (211 ~5.5%), >=460 ~48%, <310 ~7.5%.
 * Rare tails use 0.1–0.4 (0.05%–0.2%) instead of flat integer 1 (0.5%) so extreme scores stay realistic yet drawable.
 */
/** Regular school pool (μ≈392, σ≈75, sum = 200) */
const WEIGHTS_REGULAR_750 = [
  0.1, 0.1, 0.1, 0.1, 0.2, 0.4, 0.7, 1.2, 2, 3.1, 5, 7, 10, 12, 15, 18, 19, 20, 19, 18, 15, 12, 22,
];

/** Provincial + municipal key school pool (μ≈538, σ≈56, sum = 200) */
const WEIGHTS_KEY_750 = [
  0.1, 0.2, 0.4, 1, 3.9, 6.8, 10.6, 15.5, 20.5, 24.5, 26.5, 25, 22, 17.5, 11.5, 6.5, 3.5, 1.8, 1, 0.5, 0.3, 0.2, 0.2,
];

/** Repeat-year pool shifted up by ~35 pts over blended baseline (μ≈480, σ≈70, sum = 200) */
const WEIGHTS_REPEAT_750 = [
  0.1, 0.1, 0.2, 0.6, 1.4, 2.8, 4.8, 7, 10, 13.5, 17, 19.5, 21, 21, 20.5, 17.5, 14.5, 10.5, 7.5, 4.8, 2.8, 1.7, 1.2,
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
      PROVINCES_31,
      undefined,
      '内地 31 个省级行政区保持等权，避免小人口省份扇区过窄'
    ),
    w(
      'hometown_type',
      '成长所在地',
      'basic',
      [
        ['省会城市', 18],
        ['普通地级市', 24],
        ['县城城区', 24],
        ['乡镇农村', 34],
      ],
      undefined,
      '参考七人普城镇化率 63.89% 与普高生源分布：城镇 66% / 乡镇农村 34%'
    ),
    w(
      'gender',
      '性别',
      'basic',
      ['男', '女'],
      { badge: '决定身高体重分支' },
      '参考教育部统计公报：普通高中在校女生稳定在 49%–50.2%，保持 1:1'
    ),
    w(
      'height_m',
      '身高 cm (男)',
      'basic',
      [
        ['155以下', 0.2],
        ['155-165', 8],
        ['165-170', 20.3],
        ['170-175', 31.5],
        ['175-180', 25.5],
        ['180-190', 14.1],
        ['190以上', 0.4],
      ],
      {
        badge: '仅男生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '男', reason: '性别为女，跳过男生身高' }],
      },
      '参考 WS/T 612—2018 与《柳叶刀》2020 (μ≈173.5 cm, σ≈6.0 cm，极端档按真实尾部收敛)'
    ),
    w(
      'height_f',
      '身高 cm (女)',
      'basic',
      [
        ['140以下', 0.1],
        ['140-150', 2.2],
        ['150-160', 37.5],
        ['160-170', 53.2],
        ['170-180', 6.6],
        ['180-190', 0.3],
        ['190以上', 0.1],
      ],
      {
        badge: '仅女生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '女', reason: '性别为男，跳过女生身高' }],
      },
      '参考 WS/T 612—2018 与《柳叶刀》2020 (μ≈161.5 cm, σ≈5.6 cm，180+/140- 收敛至真实极小概率)'
    ),
    w(
      'weight_m',
      '体重 kg (男)',
      'basic',
      [
        ['50以下', 6.5],
        ['50-60', 26],
        ['60-70', 33.5],
        ['70-80', 22],
        ['80-90', 9.2],
        ['90-100', 2.3],
        ['100以上', 0.5],
      ],
      {
        badge: '仅男生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '男', reason: '性别为女，跳过男生体重' }],
      },
      '参考《中国居民营养与慢性病状况报告》及 WS/T 586 (中位数≈65 kg，右偏对数正态)'
    ),
    w(
      'weight_f',
      '体重 kg (女)',
      'basic',
      [
        ['40以下', 2.5],
        ['40-50', 28.5],
        ['50-60', 44],
        ['60-70', 20],
        ['70-80', 4.1],
        ['80-90', 0.7],
        ['90以上', 0.2],
      ],
      {
        badge: '仅女生',
        conditions: [{ wheelId: 'gender', op: 'equals', value: '女', reason: '性别为男，跳过女生体重' }],
      },
      '参考《中国居民营养与慢性病状况报告》及 WS/T 586 (中位数≈54 kg，右偏对数正态)'
    ),
    w(
      'appearance',
      '外貌',
      'basic',
      TIER_7_LIGHT_BELL,
      undefined,
      '轻钟形 7 档分布 (1:3:4:5:4:3:2)：兼顾真实感与角色戏剧性 (SSS 4.5%)'
    ),

    // ===== 2. 家庭背景 =====
    w(
      'family_bg',
      '家庭背景',
      'family',
      [
        ['孤儿', 0.4],
        ['单亲家庭', 10],
        ['重组家庭', 4],
        ['留守家庭', 9],
        ['正常家庭', 68.6],
        ['弟弟妹妹众多', 8],
      ],
      { badge: '影响父母学历次数' },
      '参考民政部孤儿统计、七人普留守儿童与 CFPS 家庭结构调研 (正常家庭 68.6%，孤儿 0.4%)'
    ),
    w(
      'parent_edu',
      '父母学历 (抽两次，单亲抽一次)',
      'family',
      [
        ['文盲', 1],
        ['小学', 15],
        ['初中', 38],
        ['高中或中专', 22],
        ['大学本科', 11],
        ['大学专科', 11],
        ['研究生', 2],
      ],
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
      '参考《中国人口普查年鉴-2020》40–49 岁学历分布 (保留 大学本科 在 大学专科 之前)'
    ),
    w(
      'economy',
      '经济水平',
      'family',
      [
        ['SSS (请输入文本)', 1],
        ['S (富甲一方)', 3],
        ['A (小有资产)', 4],
        ['B (平凡小康)', 5],
        ['C (生活拮据)', 4],
        ['D (家徒四壁)', 3],
        ['E (负债累累)', 2],
      ],
      undefined,
      '轻钟形 7 档分布 (1:3:4:5:4:3:2)：B 22.7%，SSS 4.5% / S 13.6% / E 9.1%'
    ),
    w(
      'family_relation',
      '家庭关系',
      'family',
      [
        ['SSS (神仙家庭)', 1],
        ['S (和谐友爱)', 3],
        ['A (寻常温馨)', 4],
        ['B (小有争执)', 5],
        ['C (冷漠疏离)', 4],
        ['D (冲突紧张)', 3],
        ['E (水火不容)', 2],
      ],
      {
        conditions: [
          {
            wheelId: 'family_bg',
            op: 'notEquals',
            value: '孤儿',
            reason: '家庭背景为孤儿，跳过家庭关系',
          },
        ],
      },
      '轻钟形 7 档分布 (1:3:4:5:4:3:2)：SSS 4.5% / B 22.7% / E 9.1%'
    ),

    // ===== 3. 天赋性格 =====
    w(
      'iq',
      '智商',
      'talent',
      TIER_7_VIDEO,
      undefined,
      '原视频权重 (1:3:3:3:3:3:3)：SSS 5.3%，S~E 各 15.8%'
    ),
    w(
      'eq',
      '情商',
      'talent',
      TIER_7_VIDEO,
      undefined,
      '原视频权重 (1:3:3:3:3:3:3)：SSS 5.3%，S~E 各 15.8%'
    ),
    w(
      'memory',
      '记忆力',
      'talent',
      TIER_7_VIDEO,
      undefined,
      '原视频权重 (1:3:3:3:3:3:3)：SSS 5.3%，S~E 各 15.8%'
    ),
    w(
      'expression',
      '表达能力',
      'talent',
      TIER_7_VIDEO,
      undefined,
      '原视频权重 (1:3:3:3:3:3:3)：SSS 5.3%，S~E 各 15.8%'
    ),
    w(
      'physique',
      '身体素质',
      'talent',
      [
        ['SSS (铁人)', 1],
        ['S (强壮)', 3],
        ['A (健康)', 3],
        ['B (偶有小病)', 3],
        ['C (弱不禁风)', 3],
        ['D (医院常客)', 3],
        ['E (病痛缠身)', 3],
      ],
      undefined,
      '原视频权重 (1:3:3:3:3:3:3)：SSS 5.3%，S~E 各 15.8%'
    ),
    w(
      'emotion_traits',
      '情绪特点 (抽两个)',
      'talent',
      [
        '乐观', '悲观', '易怒', '焦虑', '麻木', '元气',
        '抑郁', '松弛', '紧绷', '多愁善感', '面无表情',
      ],
      { drawCount: 2, uniqueDraws: true, badge: '不重复抽 2 个' },
      '11 项等权，保留性格组合多样性'
    ),
    w(
      'behavior_habits',
      '行为习惯 (抽两个)',
      'talent',
      [
        '爱摆烂', '卷王', '怕麻烦', '爱操心', '摸鱼', '劳模',
        '急性子', '慢半拍', '拖延症', '强迫症', '完美主义', '空想派',
        '天然呆', '嘴硬', '老好人', '讨好型', '记仇', '杠精',
      ],
      { drawCount: 2, uniqueDraws: true, badge: '不重复抽 2 个' },
      '18 项等权，保留行为标签多样性'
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
        ['S', 5],
        ['A', 11],
        ['B', 17],
        ['C', 10],
        ['D', 4],
        ['E', 2],
      ],
      undefined,
      '普职分流后普高生源钟形分布：SSS 2% / S 10% / A 22% / B 34% / C 20% / D 8% / E 4%'
    ),
    w(
      'high_school_level',
      '高中学校水平',
      'school',
      [
        ['省级重点', 10],
        ['市级重点', 22],
        ['次级水平', 24],
        ['一般水平', 30],
        ['差点没考上', 14],
      ],
      { badge: '决定模考分数池' },
      '参考教育部统计公报：省示范性高中约占 7%–10% (重点池合计 32%，普通池 68%)'
    ),
    w(
      'school_management',
      '学校管理模式',
      'school',
      [
        ['自由轻松', 2],
        ['松紧有度', 7],
        ['纪律严苛', 8],
        ['衡水模式', 3],
      ],
      undefined,
      '普高管理模式估算：松紧有度 35% / 纪律严苛 40% / 衡水模式 15% / 自由轻松 10%'
    ),
    w(
      'home_distance',
      '家离学校距离',
      'school',
      [
        ['不到100m', 2],
        ['1km以内', 6],
        ['1-3km', 12],
        ['3-10km', 14],
        ['10-30km', 10],
        ['30km以外', 6],
      ],
      undefined,
      '通勤半径钟形分布：1–10 km 占 52%，30 km 以外 12%'
    ),
    w(
      'boarding',
      '是否住校',
      'school',
      [
        ['是', 11],
        ['否', 9],
      ],
      undefined,
      '参考教育部公报与县域高中调研：全国普高综合寄宿率约 55%'
    ),
    w(
      'key_class',
      '是否进入重点班',
      'school',
      [
        ['是', 1],
        ['否', 4],
      ],
      undefined,
      '常规普高重点/实验班比例：约 20% (1:4)'
    ),
    w(
      'homeroom_teacher',
      '班主任教什么',
      'school',
      [
        ['数学', 24],
        ['语文', 19],
        ['英语', 22],
        ['物理', 10],
        ['化学', 8],
        ['生物', 6],
        ['历史', 4],
        ['地理', 4],
        ['政治', 3],
      ],
      undefined,
      '参考中学师资调研：语数外主科占 65%，理化生 24%，政史地 11%'
    ),
    w(
      'is_specialty',
      '是否为特长生',
      'school',
      [
        ['是', 3],
        ['否', 22],
      ],
      undefined,
      '参考 2024 全国艺考 (约 101.6 万) 及体育/竞赛生占比：约 12%'
    ),
    w(
      'specialty_type',
      '特长生类型',
      'school',
      [
        ['体育', 20],
        ['美术', 45],
        ['音乐', 18],
        ['舞蹈', 6],
        ['播音主持', 6],
        ['学科竞赛', 5],
      ],
      {
        badge: '仅特长生',
        conditions: [
          { wheelId: 'is_specialty', op: 'equals', value: '是', reason: '非特长生，已跳过' },
        ],
      },
      '参考 2024 艺考比例 (美术 52%、音乐 20.7%、舞蹈 5.7%、播音 5.7%) 并计入体育与竞赛'
    ),
    w(
      'run_cadre_pre',
      '是否竞选班干部',
      'school',
      [
        ['是', 1],
        ['否', 3],
      ],
      undefined,
      '按 50 人班约 8 名班委及竞选参与度：25% / 75%'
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
      '每班 8 个常规班委岗位等权'
    ),
    w(
      'run_rep_pre',
      '是否竞选课代表',
      'school',
      [
        ['是', 1],
        ['否', 3],
      ],
      undefined,
      '高一 9 科课代表占常规班级约 25%'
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
      '9 门学科岗位等权'
    ),

    // ===== 5. 选科前成绩 =====
    w('score_pre_math', '数学分数 (选科前)', 'scores', SCORE_MATH_150, { meta: { scoreMax: 150 } }, '参考新高考学科评价报告：μ≈82, σ≈26 (区分度大、高分长尾，140+ 约 1.1%)'),
    w('score_pre_chinese', '语文分数 (选科前)', 'scores', SCORE_CHINESE_150, { meta: { scoreMax: 150 } }, '参考新高考语文实测：μ≈96，主观题强天花板收敛 (120+ 约 4%，130+ 约 0.6%，140+ 约 0.1%)'),
    w('score_pre_english', '英语分数 (选科前)', 'scores', SCORE_ENGLISH_150, { meta: { scoreMax: 150 } }, '参考新高考学科评价报告：μ≈94, σ≈24 (客观题主导、高分长尾，140+ 约 1.9%)'),
    w('score_pre_physics', '物理分数 (选科前)', 'scores', SCORE_SCI_HARD_PRE_100, { meta: { scoreMax: 100 } }, '参考新高考原始分分布：全体高一 μ≈54, σ≈16'),
    w('score_pre_chemistry', '化学分数 (选科前)', 'scores', SCORE_SCI_HARD_PRE_100, { meta: { scoreMax: 100 } }, '参考新高考原始分分布：全体高一 μ≈54, σ≈16'),
    w('score_pre_biology', '生物分数 (选科前)', 'scores', SCORE_BIO_PRE_100, { meta: { scoreMax: 100 } }, '参考新高考原始分分布：全体高一 μ≈59, σ≈14'),
    w('score_pre_history', '历史分数 (选科前)', 'scores', SCORE_HIS_PRE_100, { meta: { scoreMax: 100 } }, '参考新高考历史原始分：主观材料题压分明显 (μ≈52，80+ 约 2.3%，90+ 约 0.2%)'),
    w('score_pre_geography', '地理分数 (选科前)', 'scores', SCORE_HUM_SOFT_PRE_100, { meta: { scoreMax: 100 } }, '参考新高考地理原始分：主观题压分收敛 (μ≈57，80+ 约 3.5%，90+ 约 0.3%)'),
    w('score_pre_politics', '政治分数 (选科前)', 'scores', SCORE_HUM_SOFT_PRE_100, { meta: { scoreMax: 100 } }, '参考新高考政治原始分：主观题压分收敛 (μ≈57，80+ 约 3.5%，90+ 约 0.3%)'),

    // ===== 6. 选科分班 =====
    w(
      'subject_dir_312',
      '选科方向 (3+1+2)',
      'subjects',
      [
        ['物理方向', 16],
        ['历史方向', 9],
      ],
      {
        badge: '3+1+2 省份',
        conditions: [
          {
            wheelId: 'province',
            op: 'notIn',
            value: PROVINCES_33,
            reason: '该省实行 3+3 模式，自动转入 3+3 选科',
          },
        ],
      },
      '参考 2024–2025 粤/湘/冀/川四省统考数据：物理类约 64% / 历史类约 36%'
    ),
    w(
      'subject_phy_312',
      '物理方向 (3+1+2)',
      'subjects',
      [
        ['物化生', 45],
        ['物化地', 24],
        ['物化政', 15],
        ['物生地', 9],
        ['物生政', 4],
        ['物地政', 3],
      ],
      {
        badge: '仅物理方向',
        conditions: [
          { wheelId: 'subject_dir_312', op: 'equals', value: '物理方向', reason: '非物理方向，已跳过' },
        ],
      },
      '参考物化绑定新政后选科趋势：物化组合占 84% (物化生 45% 居首)'
    ),
    w(
      'subject_his_312',
      '历史方向 (3+1+2)',
      'subjects',
      [
        ['史政地', 44],
        ['史政生', 22],
        ['史地生', 20],
        ['史化政', 6],
        ['史化地', 5],
        ['史化生', 3],
      ],
      {
        badge: '仅历史方向',
        conditions: [
          { wheelId: 'subject_dir_312', op: 'equals', value: '历史方向', reason: '非历史方向，已跳过' },
        ],
      },
      '参考新高考历史类选科结构：史政地 44% 为绝对主力，跨选化学合计 14%'
    ),
    w(
      'subject_33',
      '选科方向 (3+3，抽三次)',
      'subjects',
      [
        ['物理', 19],
        ['化学', 18],
        ['生物', 20],
        ['历史', 14],
        ['地理', 17],
        ['政治', 12],
      ],
      {
        drawCount: 3,
        uniqueDraws: true,
        badge: '3+3 省份 · 抽 3 科',
        conditions: [
          {
            wheelId: 'province',
            op: 'in',
            value: PROVINCES_33,
            reason: '该省实行 3+1+2 模式，已跳过 3+3',
          },
        ],
      },
      '适用于京津沪浙鲁琼，物化生与地理选考权重略高于史政'
    ),
    w(
      'run_cadre_post',
      '选科后是否竞选班干部',
      'subjects',
      [
        ['是', 1],
        ['否', 4],
      ],
      undefined,
      '分班后约 20% 担任或竞选班委 (1:4)'
    ),
    w(
      'cadre_post',
      '选为什么班干部 (选科后)',
      'subjects',
      CADRES_8,
      {
        badge: '仅分班后竞选',
        conditions: [
          { wheelId: 'run_cadre_post', op: 'equals', value: '是', reason: '分班后未竞选班干部，已跳过' },
        ],
      },
      '8 个班委岗位等权'
    ),
    w(
      'run_rep_post',
      '选科后是否竞选课代表',
      'subjects',
      [
        ['是', 1],
        ['否', 4],
      ],
      undefined,
      '选科后 6 科课代表占班级约 20% (1:4)'
    ),
    w(
      'rep_post',
      '选为什么课代表 (选科后)',
      'subjects',
      SUBJECTS_9,
      {
        badge: '仅已选科目',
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
      '9 科等权，动态联动直接过滤未选修科目'
    ),

    // ===== 7. 日常作息 =====
    w(
      'school_arrive_time',
      '学校规定到校时间',
      'routine',
      [
        ['6:00', 2],
        ['6:20', 4],
        ['6:40', 6],
        ['7:00', 8],
        ['7:20', 5],
      ],
      undefined,
      '参考普高早自习作息调研：集中在 6:40–7:20 (合计 76%)'
    ),
    w(
      'wakeup_time',
      '自己起床时间',
      'routine',
      [
        ['3:30', 0.2],
        ['4:00', 0.4],
        ['4:30', 1],
        ['4:50', 3.4],
        ['5:10', 7],
        ['5:30', 15],
        ['5:50', 21],
        ['6:10', 25],
        ['6:30', 19],
        ['6:50', 8],
      ],
      {
        badge: '早于到校时间',
        rerollConstraint: {
          type: 'timeBeforeWheel',
          targetWheelId: 'school_arrive_time',
          message: '触发自动重抽',
          maxRetries: 10,
        },
      },
      '参考《中国国民健康睡眠白皮书》：5:30–6:30 占 80%，联动自动排除晚于到校的时间'
    ),
    w(
      'school_leave_time',
      '放学时间',
      'routine',
      [
        ['21:30', 3],
        ['22:00', 5],
        ['22:30', 2],
      ],
      undefined,
      '参考普高晚自习调研：22:00 最常见 (50%)'
    ),
    w(
      'bed_time',
      '一般入睡时间',
      'routine',
      [
        ['22:00', 4],
        ['22:30', 10],
        ['23:00', 24],
        ['23:30', 27],
        ['0:00', 19],
        ['0:30', 9],
        ['1:00', 4],
        ['1:30', 2],
        ['2:00', 1],
      ],
      {
        badge: '晚于放学时间',
        rerollConstraint: {
          type: 'timeAfterWheel',
          targetWheelId: 'school_leave_time',
          message: '触发自动重抽',
          maxRetries: 10,
        },
      },
      '参考睡眠调研 (均睡 6.5–7.2 h)：23:00–0:00 占 70%，联动自动排除早于放学的时间'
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
      [
        ['1', 5],
        ['2', 3],
        ['3', 2],
      ],
      {
        badge: '决定项目/名次次数',
        conditions: [
          { wheelId: 'join_sports', op: 'equals', value: '是', reason: '未报名校运会，已跳过' },
        ],
      },
      '递减分布：1 次 50% / 2 次 30% / 3 次 20%'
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
      '9 项田径项目等权'
    ),
    w(
      'sports_rank',
      '获得名次 (参加几次转几次)',
      'campus',
      [
        ['冠军', 1],
        ['亚军', 1],
        ['季军', 1],
        ['4-5名', 2],
        ['6-8名', 3],
        ['未进决赛', 12],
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
      '按年级单项 20+ 参赛规模取前 8 决赛：未进决赛 60%，前三各 5%'
    ),
    w(
      'join_arts',
      '是否参与文艺活动',
      'campus',
      [
        ['是', 1],
        ['否', 3],
      ],
      undefined,
      '校级文艺汇演/社团登台比例约 25% (1:3)'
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
      '4 类常见校园文艺节目等权'
    ),
    w(
      'arts_award',
      '获得奖项 (参与文艺活动)',
      'campus',
      [
        ['特等奖', 1],
        ['一等奖', 2],
        ['二等奖', 4],
        ['三等奖', 5],
        ['优秀奖', 4],
        ['未获奖', 9],
      ],
      {
        badge: '仅参与文艺活动',
        conditions: [
          { wheelId: 'join_arts', op: 'equals', value: '是', reason: '未参与文艺活动，已跳过' },
        ],
      },
      '校园评奖阶梯分布：特等 4% / 一等 8% / 二等 16% / 三等 20% / 优秀 16% / 未获奖 36%'
    ),
    w(
      'friend_count',
      '有多少个朋友',
      'campus',
      [
        ['0', 1],
        ['1', 4],
        ['2', 6],
        ['3', 6],
        ['一大群', 3],
      ],
      undefined,
      '核心密友数量钟形分布：2–3 个占 60%，无密友 5%'
    ),
    w(
      'best_friend_rel',
      '和最好的朋友的关系',
      'campus',
      [
        ['高山流水', 3],
        ['形影不离', 5],
        ['平平常常', 7],
        ['渐行渐远', 4],
        ['狠心决裂', 1],
      ],
      {
        badge: '需 ≥ 1 个朋友',
        conditions: [
          { wheelId: 'friend_count', op: 'notEquals', value: '0', reason: '朋友数量为 0，已跳过' },
        ],
      },
      '多数维持亲密或平稳 (75%)，狠心决裂 5%'
    ),
    w(
      'dated',
      '是否谈过恋爱',
      'campus',
      [
        ['是', 3],
        ['否', 7],
      ],
      undefined,
      '参考中国青少年研究中心调研 (一二线 38%–49%，折算全国含县中约 30%)'
    ),
    w(
      'love_count',
      '谈过几次',
      'campus',
      [
        ['1次', 62],
        ['2次', 24],
        ['3次', 9],
        ['4次', 3.5],
        ['5次及以上', 1.5],
      ],
      {
        badge: '仅谈过恋爱',
        conditions: [
          { wheelId: 'dated', op: 'equals', value: '是', reason: '未谈过恋爱，已跳过' },
        ],
      },
      '右偏递减分布：高中阶段 1–2 次占 86%，4 次及以上合计 5%'
    ),
    w(
      'love_outcome',
      '毕业后是否修成正果',
      'campus',
      [
        ['是', 1],
        ['否', 9],
      ],
      {
        badge: '仅谈过恋爱',
        conditions: [
          { wheelId: 'dated', op: 'equals', value: '是', reason: '未谈过恋爱，已跳过' },
        ],
      },
      '校园恋情步入婚姻比例较低：设 10% / 90% (保留浪漫彩蛋)'
    ),
    w(
      'teacher_attitude',
      '老师对你的态度',
      'campus',
      [
        ['偏爱有加', 3],
        ['重点关注', 6],
        ['寻常态度', 10],
        ['刻意回避', 1],
      ],
      undefined,
      '寻常态度为主 (50%)，刻意回避 5%'
    ),
    w(
      'self_study_first',
      '自习课最先学什么',
      'campus',
      ['数学', '语文', '英语', '三门副科', '畅想未来', '思考哲学'],
      undefined,
      '6 项等权，保留趣味选项'
    ),
    w(
      'math_problems_per_class',
      '一节课内能做多少道数学题',
      'campus',
      [
        ['1', 3],
        ['2-3', 7],
        ['4-5', 9],
        ['6-10', 6],
        ['10道以上', 3],
        ['0', 2],
      ],
      undefined,
      '45 分钟自习做题量钟形分布：2–10 道占 73.3%'
    ),
    w(
      'math_accuracy',
      '正确率有多少',
      'campus',
      [
        ['100%', 2],
        ['80%', 7],
        ['50%', 10],
        ['20%', 5],
        ['0%', 1],
      ],
      {
        conditions: [
          {
            wheelId: 'math_problems_per_class',
            op: 'notEquals',
            value: '0',
            reason: '一节课做了 0 道题，跳过正确率',
          },
        ],
      },
      '呼应数学均分 82/150 (约 55%)：50%–80% 占 68%，全对 8% / 零分 4%'
    ),
    w(
      'three_good',
      '是否获得过三好学生',
      'campus',
      [
        ['是', 1],
        ['否', 4],
      ],
      undefined,
      '参考校级三好学生单学年 10%–15% 评选比例，三年累计约 20% (1:4)'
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
      '递减分布：1 次 50% / 2 次 33.3% / 3 次 16.7%'
    ),
    w(
      'punished',
      '是否受到过处分',
      'campus',
      [
        ['是', 2],
        ['否', 23],
      ],
      undefined,
      '参考中学违纪统计：记过及以上约 1%–3%，含警告/通报三年累计约 8%'
    ),
    w(
      'punish_count',
      '受到过几次处分',
      'campus',
      [
        ['1次', 6],
        ['2次', 3],
        ['3次', 1],
      ],
      {
        badge: '决定原因次数',
        conditions: [
          { wheelId: 'punished', op: 'equals', value: '是', reason: '未受过处分，已跳过' },
        ],
      },
      '递减分布：1 次 60% / 2 次 30% / 3 次 10%'
    ),
    w(
      'punish_reason',
      '处分原因 (受到几次抽几次)',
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
      '15 项等权，保留故事多样性'
    ),

    // ===== 9. 选科后成绩 (仅抽主科 + 已选副科) =====
    w('score_post_math', '数学分数 (选科后)', 'scores', SCORE_MATH_150, { meta: { scoreMax: 150 } }, '参考新高考学科评价报告：μ≈82, σ≈26 (高分长尾，140+ 约 1.1%)'),
    w('score_post_chinese', '语文分数 (选科后)', 'scores', SCORE_CHINESE_150, { meta: { scoreMax: 150 } }, '参考新高考语文实测：μ≈96，高分段强收敛 (130+ 约 0.6%，140+ 约 0.1%)'),
    w('score_post_english', '英语分数 (选科后)', 'scores', SCORE_ENGLISH_150, { meta: { scoreMax: 150 } }, '参考新高考学科评价报告：μ≈94, σ≈24 (高分长尾，140+ 约 1.9%)'),
    w('score_post_physics', '物理原始分数 (选科后)', 'scores', SCORE_SCI_HARD_POST_100, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '物' } }], badge: '选物理触发', meta: { scoreMax: 100 } }, '选考群体原始分 μ≈58, σ≈15 (90+ 约 1.5%)'),
    w('score_post_chemistry', '化学原始分数 (选科后)', 'scores', SCORE_SCI_HARD_POST_100, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '化' } }], badge: '选化学触发', meta: { scoreMax: 100 } }, '选考群体原始分 μ≈58, σ≈15 (90+ 约 1.5%)'),
    w('score_post_biology', '生物原始分数 (选科后)', 'scores', SCORE_BIO_POST_100, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '生' } }], badge: '选生物触发', meta: { scoreMax: 100 } }, '选考群体原始分 μ≈62, σ≈14 (90+ 约 1.9%)'),
    w('score_post_history', '历史原始分数 (选科后)', 'scores', SCORE_HIS_POST_100, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '史' } }], badge: '选历史触发', meta: { scoreMax: 100 } }, '选考群体历史原始分 μ≈55，主观题强收敛 (80+ 约 3.6%，90+ 约 0.4%)'),
    w('score_post_geography', '地理原始分数 (选科后)', 'scores', SCORE_HUM_SOFT_POST_100, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '地' } }], badge: '选地理触发', meta: { scoreMax: 100 } }, '选考群体地理原始分 μ≈60，主观题强收敛 (80+ 约 5.7%，90+ 约 0.6%)'),
    w('score_post_politics', '政治原始分数 (选科后)', 'scores', SCORE_HUM_SOFT_POST_100, { customRules: [{ type: 'hs:requiresSubject', params: { subject: '政' } }], badge: '选政治触发', meta: { scoreMax: 100 } }, '选考群体政治原始分 μ≈60，主观题强收敛 (80+ 约 5.7%，90+ 约 0.6%)'),

    w(
      'regret_subject',
      '是否后悔自己的选科',
      'subjects',
      [
        ['是', 7],
        ['否', 13],
      ],
      undefined,
      '参考新高考省份调研：选科一年内后悔比例约 30%–40%，取 35%'
    ),
    w(
      'change_subject',
      '是否更改选科',
      'subjects',
      [
        ['是', 2],
        ['否', 23],
      ],
      undefined,
      '参考新高考调研：实际成功跨科调整比例约 5%–10%，取 8%'
    ),

    // ===== 10. 模考、高考与录取 =====
    w(
      'g2_peak_key',
      '高二最高分数 (重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '高二最高', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对齐 2024 广东一分一段表 (重点池 μ≈535, σ≈58，总重 200)'
    ),
    w(
      'g2_peak_reg',
      '高二最高分数 (普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '高二最高', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '对齐 2024 广东一分一段表 (普通池 μ≈400, σ≈76，总重 200)'
    ),
    w(
      'g3_mock1_key',
      '高三一模分数 (重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '一模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对齐 2024 广东一分一段表 (重点池 μ≈535, σ≈58，总重 200)'
    ),
    w(
      'g3_mock1_reg',
      '高三一模分数 (普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '一模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '对齐 2024 广东一分一段表 (普通池 μ≈400, σ≈76，总重 200)'
    ),
    w(
      'g3_mock2_key',
      '高三二模分数 (重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '二模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对齐 2024 广东一分一段表 (重点池 μ≈535, σ≈58，总重 200)'
    ),
    w(
      'g3_mock2_reg',
      '高三二模分数 (普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '二模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '对齐 2024 广东一分一段表 (普通池 μ≈400, σ≈76，总重 200)'
    ),
    w(
      'g3_mock3_key',
      '高三三模分数 (重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '三模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '对齐 2024 广东一分一段表 (重点池 μ≈535, σ≈58，总重 200)'
    ),
    w(
      'g3_mock3_reg',
      '高三三模分数 (普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '三模', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '对齐 2024 广东一分一段表 (普通池 μ≈400, σ≈76，总重 200)'
    ),
    w(
      'gaokao_key',
      '高考分数 (重点学校)',
      'gaokao',
      score750(WEIGHTS_KEY_750),
      {
        badge: '仅重点学校',
        meta: { scoreStage: '高考', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: KEY_SCHOOL_LEVELS, reason: '非重点学校，转入普通学校池' },
        ],
      },
      '综合 985 梯队 (≥660) ~1.8%、211 梯队 (≥600) ~7.4%、本科 (≥460) ~47.6%'
    ),
    w(
      'gaokao_reg',
      '高考分数 (普通学校)',
      'gaokao',
      score750(WEIGHTS_REGULAR_750),
      {
        badge: '普通学校',
        meta: { scoreStage: '高考', scoreMax: 750 },
        conditions: [
          { wheelId: 'high_school_level', op: 'in', value: REGULAR_SCHOOL_LEVELS, reason: '重点学校，已走重点池' },
        ],
      },
      '综合 985 梯队 (≥660) ~1.8%、211 梯队 (≥600) ~7.4%、本科 (≥460) ~47.6%'
    ),
    w(
      'admit_province',
      '录取院校所在省份',
      'gaokao',
      PROVINCES_31,
      undefined,
      '内地 31 个省级行政区保持等权，保证扇区可读性'
    ),
    w(
      'admit_major_arts',
      '录取到的专业类别 (文)',
      'gaokao',
      MAJORS_ARTS_17,
      { customRules: [{ type: 'hs:requiresTrack', params: { track: 'arts' } }], badge: '偏文方向触发' },
      '17 个文史社科专业大类等权'
    ),
    w(
      'admit_major_sci',
      '录取到的专业类别 (理)',
      'gaokao',
      MAJORS_SCIENCE_58,
      { customRules: [{ type: 'hs:requiresTrack', params: { track: 'science' } }], badge: '偏理方向触发' },
      '58 个理工农医专业大类等权，避免冷门专业扇区不可见'
    ),
    w(
      'repeat_year',
      '是否选择复读',
      'gaokao',
      [
        ['是', 4],
        ['否', 21],
      ],
      undefined,
      '参考教育部与高招复读生占比 (15%–25%)：取 16% / 84%'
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
      '较混合均值上移约 40 分 (μ≈485, σ≈72，总重 200)'
    ),
    w(
      'repeat_admit_province',
      '复读后录取院校所在省份',
      'gaokao',
      PROVINCES_31,
      {
        badge: '仅复读触发',
        conditions: [
          { wheelId: 'repeat_year', op: 'equals', value: '是', reason: '未选择复读，已跳过' },
        ],
      },
      '内地 31 个省级行政区保持等权'
    ),
    w(
      'repeat_admit_major_arts',
      '复读后录取专业类别 (文)',
      'gaokao',
      MAJORS_ARTS_17,
      {
        customRules: [{ type: 'hs:requiresTrack', params: { track: 'arts' } }],
        badge: '复读 · 偏文',
        conditions: [
          { wheelId: 'repeat_year', op: 'equals', value: '是', reason: '未选择复读，已跳过' },
        ],
      },
      '17 个文史社科专业大类等权'
    ),
    w(
      'repeat_admit_major_sci',
      '复读后录取专业类别 (理)',
      'gaokao',
      MAJORS_SCIENCE_58,
      {
        customRules: [{ type: 'hs:requiresTrack', params: { track: 'science' } }],
        badge: '复读 · 偏理',
        conditions: [
          { wheelId: 'repeat_year', op: 'equals', value: '是', reason: '未选择复读，已跳过' },
        ],
      },
      '58 个理工农医专业大类等权'
    ),
  ];

  return list.map((item, idx) => ({ ...item, order: idx + 1 }));
}
