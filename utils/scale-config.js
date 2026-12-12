// 星瞳计划 · 16—72 月龄儿童行为观察版本化量表配置
// 结构：3 核心维度（7 + 5 + 9 = 21 题）+ 5 项辅助信息（不计分）
// 口径：家长端仅用于记录、可视化展示与缺失解释，不输出风险等级、诊断结论或截断分。

const SCALE_VERSION = 'v1.0-ados2-candidate'
const AGE_MIN_MONTHS = 16
const AGE_MAX_MONTHS = 72
const COVERAGE_THRESHOLD = 0.8

// 研究描述分默认关闭，仅研究端按需显式开启，不与家长端展示混用
const RESEARCH_SCORE_ENABLED = false

const AGE_BANDS = [
  {
    id: '16-23',
    min: 16,
    max: 23,
    label: '16—23 月龄',
    focus: '以非口语互动为主：用滚大球观察轮替、熟悉动作观察模仿、单步假装游戏。',
    avoid: '避免用复杂语言或多步骤游戏要求判为困难。'
  },
  {
    id: '24-35',
    min: 24,
    max: 35,
    label: '24—35 月龄',
    focus: '增加熟悉手势、简单假装与两轮互动；重复话语结合实际语言条件单独审查。',
    avoid: '避免仅因没有口语就把沟通信号配合题记 2 分。'
  },
  {
    id: '36-47',
    min: 36,
    max: 47,
    label: '36—47 月龄',
    focus: '增加熟悉游戏中的轮替与同伴情境观察；缺少园所或同伴机会时选 NA①。',
    avoid: '避免忽略是否有自然同伴接触机会。'
  },
  {
    id: '48-72',
    min: 48,
    max: 72,
    label: '48—72 月龄',
    focus: '可用熟悉规则游戏观察轮替，记录角色游戏或日常活动转换的支持程度。',
    avoid: '避免用更高龄期待回头评价低龄儿童；复杂任务先确认孩子理解规则。'
  }
]

// 3 个核心维度（7 + 5 + 9 = 21 题），三维度绝不相加总分
const DIMENSIONS = [
  {
    id: 'D1',
    code: '01',
    name: '社会互动与共同注意',
    short: '社会互动',
    subtitle: '呼名、主动互动、分享、轮替、看人、响应共同注意、情感分享',
    totalItems: 7,
    minValid: 6,
    color: '#2E6CD4',
    icon: 'chat-bubble'
  },
  {
    id: 'D2',
    code: '02',
    name: '沟通信号与社交游戏',
    short: '沟通与游戏',
    subtitle: '手势理解、沟通信号配合、假装游戏、同伴兴趣、动作模仿',
    totalItems: 5,
    minValid: 4,
    color: '#5C93E8',
    icon: 'view-list'
  },
  {
    id: 'D3',
    code: '03',
    name: '重复行为、适应与感觉反应',
    short: '重复与感觉',
    subtitle: '重复动作、物体玩法、重复话语、变化适应、常规转换、兴趣与感觉',
    totalItems: 9,
    minValid: 8,
    color: '#F5A623',
    icon: 'error-circle'
  }
]

// 独立辅助信息区（5 题，不进入维度分分母）
const AUX_GROUP = {
  id: 'AUX',
  code: '辅助',
  name: '辅助信息（不计分）',
  short: '辅助信息',
  subtitle: '首次留意时间、生活影响、自伤/攻击、能力变化、听力信息',
  totalItems: 5,
  color: '#3FB58C',
  icon: 'info-circle'
}

// 统一 NA 选项（均排除在有效题数之外，不得当作 0 分）
// 家长端只展示「有没有机会」这一层：无机会 / 有机会但无法判断；
// NA_INAPPLICABLE 仅用于兼容历史记录，不再出现在答题界面。
const NA_OPTIONS = [
  { key: 'NA_OPPORTUNITY', shortLabel: 'NA①', label: 'NA① 无机会或机会不足', reasonType: '无机会' },
  { key: 'NA_UNCERTAIN', shortLabel: 'NA②', label: 'NA② 有机会但无法判断', reasonType: '无法判断' },
  { key: 'NA_INAPPLICABLE', shortLabel: 'NA③', label: 'NA③ 年龄、语言或任务条件不适用', reasonType: '条件不适用' }
]

// 21 道核心候选题（维度一 7 题 + 维度二 5 题 + 维度三 9 题）
const CORE_ITEMS = [
  // -------- 维度一：社会互动与共同注意（7 题）--------
  {
    id: 'S01',
    dimensionId: 'D1',
    type: 'ability',
    mode: 'T',
    title: '呼名反应',
    question: '附近的人叫名字时，孩子会回应吗？',
    anchors: {
      0: '通常首次呼名就回应',
      1: '回应不稳定或重复呼名后回应',
      2: '多次清楚呼名仍很少回应'
    },
    validObserve: '安静、清醒，未在看呼叫者。转头、应声或与呼名同步且明确的停顿可记录，触碰后反应另记。',
    pendingNote: '核对噪声、遮挡和听力信息，原因不明时选 NA③。',
    ageNotes: {}
  },
  {
    id: 'S02',
    dimensionId: 'D1',
    type: 'ability',
    mode: 'D',
    title: '主动互动',
    question: '自由玩时，孩子会主动邀请你加入吗？',
    anchors: {
      0: '通常会主动邀请',
      1: '偶尔邀请，或大多由成人先发起',
      2: '多次可互动时仍很少邀请'
    },
    validObserve: '成人可回应且未提问或指挥。孩子主动递玩具、招呼或发出明确邀请算一次。',
    pendingNote: '低龄的递物和动作邀请也有效。',
    ageNotes: {}
  },
  {
    id: 'S03',
    dimensionId: 'D1',
    type: 'ability',
    mode: 'T',
    title: '主动共同注意',
    question: '看到有趣东西时，孩子会指给你看或拿来分享吗？',
    anchors: {
      0: '通常主动分享',
      1: '偶尔分享或需要询问才展示',
      2: '多次类似机会仍很少分享'
    },
    validObserve: '东西可见且成人在场。指物或展示伴随面向成人等分享线索，单纯求助另记。',
    pendingNote: '无法区分分享与求助时选 NA③。',
    ageNotes: {}
  },
  {
    id: 'S04',
    dimensionId: 'D1',
    type: 'ability',
    mode: 'T',
    title: '沟通轮替',
    question: '玩来回传球或类似游戏时，孩子会接着你的回合玩吗？',
    anchors: {
      0: '通常能自然接续',
      1: '有时接续，或需再次提醒',
      2: '理解玩法且有多次机会仍很少接续'
    },
    validObserve: '先让孩子理解玩法。成人完成一个回合并停顿，孩子接续算完成。',
    pendingNote: '低龄用滚大球，高龄可换熟悉桌游。',
    ageNotes: {
      '16-23': '建议以滚大球等简单来回互动观察。',
      '24-35': '可用轮流放积木或传球观察两轮以上接续。',
      '36-47': '可用轮流拿游戏材料或熟悉合作游戏观察。',
      '48-72': '可用熟悉规则游戏观察，先确认孩子理解规则。'
    }
  },
  {
    id: 'S05',
    dimensionId: 'D1',
    type: 'ability',
    mode: 'D',
    title: '互动中看向对方',
    question: '一起玩或交谈时，孩子会自然看向你吗？',
    anchors: {
      0: '常自然短暂看向对方',
      1: '有时看向对方，或多在提示后出现',
      2: '多次面对面互动仍很少看向对方'
    },
    validObserve: '对方可见且正在互动。短暂看向脸部可计，视频仅能确认头脸方向时如实标注。',
    pendingNote: '不要求持续对视，脸部不可见时记视频不可评。',
    ageNotes: {}
  },
  {
    id: 'S06',
    dimensionId: 'D1',
    type: 'ability',
    mode: 'T',
    title: '响应共同注意',
    question: '你指向一个东西时，孩子会顺着指向看过去吗？',
    anchors: {
      0: '通常一次指示后找到目标',
      1: '有时找到，或重复指示后找到',
      2: '多次有效指示仍很少找到'
    },
    validObserve: '孩子未在看目标，手势与目标清楚。记录是否定位正确及延迟。',
    pendingNote: '目标遮挡或先已看着目标时排除此机会。',
    ageNotes: {}
  },
  {
    id: 'S07',
    dimensionId: 'D1',
    type: 'ability',
    mode: 'D',
    title: '情感分享',
    question: '孩子开心或惊讶时，会把这种感受分享给你吗？',
    anchors: {
      0: '通常主动分享',
      1: '偶有分享或成人回应后才出现',
      2: '多次相似情境仍很少向他人分享'
    },
    validObserve: '自然出现情绪且成人在场。表情或声音伴随面向成人、展示等行为可计。',
    pendingNote: '按孩子常用表达方式判断，表情不清且无其他线索选 NA③。',
    ageNotes: {}
  },

  // -------- 维度二：沟通信号与社交游戏（5 题）--------
  {
    id: 'C01',
    dimensionId: 'D2',
    type: 'ability',
    mode: 'T',
    title: '手势理解',
    question: '你只用熟悉手势招手时，孩子会做出相应动作吗？',
    anchors: {
      0: '通常一次手势后作相应动作',
      1: '有时做到，或重复手势后做到',
      2: '多次看见熟悉手势仍很少做出相应动作'
    },
    validObserve: '确认手势日常熟悉。只给手势，避免同时用口语暗示答案。',
    pendingNote: '主动使用手势另作子记录，待审核是否独立成题。',
    subField: {
      key: 'gestureUseNote',
      label: '子项记录：主动使用手势（不单独计分）',
      placeholder: '如：是否会主动挥手、指物、点头/摇头表达意思'
    },
    ageNotes: {}
  },
  {
    id: 'C02',
    dimensionId: 'D2',
    type: 'ability',
    mode: 'D',
    title: '沟通信号配合',
    question: '孩子表达需要时，会配合动作、表情或看向你来让你明白吗？',
    anchors: {
      0: '通常用两种可辨线索配合表达',
      1: '偶尔配合或澄清后才补充线索',
      2: '多次表达仍很少配合可辨线索'
    },
    validObserve: '孩子确有表达机会，记录同一次表达中的声音、口语、手势、表情或朝向。',
    pendingNote: '允许非口语组合，不因没有口语就记 2 分。',
    ageNotes: {}
  },
  {
    id: 'C03',
    dimensionId: 'D2',
    type: 'ability',
    mode: 'T',
    title: '假装游戏',
    question: '拿到熟悉道具时，孩子会假装喝水或喂玩偶吗？',
    anchors: {
      0: '通常会自发做适龄假装动作',
      1: '偶尔自发，或示范后才做',
      2: '多次适龄机会和示范后仍很少出现'
    },
    validObserve: '道具熟悉且可操作。记录孩子自发假装、示范后假装或未见表现。',
    pendingNote: '低龄从单步开始，多步情节仅作为较大儿童的待试示例。',
    ageNotes: {
      '16-23': '先观察单步假装动作（如拿空杯假装喝水）。',
      '48-72': '可结合角色扮演或连续情节观察，但以适龄表现为准。'
    }
  },
  {
    id: 'C04',
    dimensionId: 'D2',
    type: 'ability',
    mode: 'H',
    title: '同伴兴趣',
    question: '有小朋友在附近玩时，孩子会留意或尝试加入吗？',
    anchors: {
      0: '通常主动留意或接近',
      1: '表现不稳定，或在成人引导后出现',
      2: '多次自然接触仍很少留意同伴'
    },
    validObserve: '孩子有安全接触机会。留意、靠近、平行玩或邀请分开记录。',
    pendingNote: '近期无同伴接触选 NA①，不要凭亲子互动推断。',
    ageNotes: {}
  },
  {
    id: 'C05',
    dimensionId: 'D2',
    type: 'ability',
    mode: 'T',
    title: '动作模仿',
    question: '看到你做一个简单动作时，孩子会跟着做吗？',
    anchors: {
      0: '通常一次示范后就尝试模仿',
      1: '有时模仿，或重复示范后才尝试',
      2: '多次看清可做的动作仍很少尝试'
    },
    validObserve: '孩子看清示范，动作在其运动能力范围内。记录近似动作和所需提示。',
    pendingNote: '肢体条件不允许时换等价动作或选 NA②。',
    ageNotes: {}
  },

  // -------- 维度三：重复行为、适应与感觉反应（9 题）--------
  {
    id: 'R01',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'D',
    title: '重复身体动作',
    question: '反复摇晃或转圈会影响孩子继续当时的活动吗？',
    anchors: {
      0: '基本未见影响',
      1: '偶有影响，短暂停顿或简单支持后继续',
      2: '反复有明显影响，常需较多支持'
    },
    validObserve: '记录可见动作、次数、持续和活动是否受影响。游戏要求的重复另记。',
    pendingNote: '保留原始动作记录，单次出现不定档。',
    ageNotes: {}
  },
  {
    id: 'R02',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'D',
    title: '重复物体玩法',
    question: '反复转、排或敲物品时，孩子还能换一种玩法吗？',
    anchors: {
      0: '通常可继续或自然换玩法',
      1: '偶尔卡在一种玩法，提示后能换',
      2: '多次出现且经自然提示仍难转向'
    },
    validObserve: '提供熟悉且能多样操作的物品，记录自然出现的重复和转换机会。',
    pendingNote: '练习、探索或任务本身要求重复时另记。',
    ageNotes: {}
  },
  {
    id: 'R03',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'D',
    title: '重复话语',
    question: '重复固定话语时，是否妨碍孩子当下表达或交流？',
    anchors: {
      0: '很少影响表达或交流',
      1: '偶尔影响，支持后能继续',
      2: '反复明显妨碍表达或交流'
    },
    validObserve: '孩子有可理解话语且可辨认语境。记原话、交流用途和是否妨碍交流。',
    pendingNote: '原稿 30 月龄起点待核定；若孩子尚无足够可评语言，请选择 NA②。',
    languageGate: true,
    ageNotes: {
      '16-23': '若尚无短语或可评语言，请选择 NA②（条件不适用）。',
      '24-35': '请结合孩子当前实际语言条件判断；无足够可评语言选 NA②。'
    }
  },
  {
    id: 'R04',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'T',
    title: '对小变化的反应',
    question: '日常出现温和小变化时，孩子能继续活动吗？',
    anchors: {
      0: '通常能继续',
      1: '偶尔需要预告或安抚后恢复',
      2: '多次温和变化后明显难以继续'
    },
    validObserve: '观察自然发生的变化，记录提示、恢复及是否继续。',
    pendingNote: '人为施压、疲劳或重大变化另记。',
    ageNotes: {}
  },
  {
    id: 'R05',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'H',
    title: '固定常规与转换',
    question: '从一项熟悉活动转到另一项时，孩子通常需要多少帮助？',
    anchors: {
      0: '通常可按日常提示完成',
      1: '部分转换需反复提示或额外帮助',
      2: '多天多次转换仍需大量帮助且活动受阻'
    },
    validObserve: '回顾多天熟悉的日常转换。记录预告、帮助程度及完成情况。',
    pendingNote: '与 R04 区分，侧重长期日常常规依赖与转换模式。',
    ageNotes: {}
  },
  {
    id: 'R06',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'H',
    title: '对特定物品的依恋',
    question: '暂时放下某件物品去做其他活动时，孩子能继续吗？',
    anchors: {
      0: '通常能继续其他活动',
      1: '偶尔难以放下，支持后能继续',
      2: '多次难以放下且明显妨碍活动'
    },
    validObserve: '参考自然生活安排，记录是否容易放下及对后续活动的影响。',
    pendingNote: '不人为夺物，不能仅因物品非玩具就计高分。',
    ageNotes: {}
  },
  {
    id: 'R07',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'H',
    title: '兴趣转换',
    question: '在喜欢的活动之外，孩子是否能尝试其他合适活动？',
    anchors: {
      0: '通常能尝试其他活动',
      1: '偶尔只愿做原活动，支持后能尝试',
      2: '多次难以转向并明显妨碍日常活动'
    },
    validObserve: '近一个月有可接受的替代活动，记录选择、尝试和日常影响。',
    pendingNote: '持续时长可单独记录，不以“超过 20 分钟”作为单独分界。',
    ageNotes: {}
  },
  {
    id: 'R08',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'D',
    title: '感觉刺激下的反应',
    question: '遇到日常声音或触感时，孩子是否因回避而难以继续活动？',
    anchors: {
      0: '通常可继续',
      1: '偶尔回避，调整环境后能继续',
      2: '反复明显回避且活动受阻'
    },
    validObserve: '自然出现可描述的刺激，记录回避动作及活动影响。',
    pendingNote: '感觉寻求另记子项，分别记录声音和触感。',
    subField: {
      key: 'sensorySeekingNote',
      label: '子项记录：感觉寻求（声音/触感分开描述，不单独计分）',
      placeholder: '如：是否反复凑近听某种声音、触摸/闻/舔特定材质'
    },
    ageNotes: {}
  },
  {
    id: 'R09',
    dimensionId: 'D3',
    type: 'behavior',
    mode: 'H',
    title: '对日常线索的反应',
    question: '遇到平常能注意到的安全环境线索时，孩子的反应是否经常偏弱并影响活动？',
    anchors: {
      0: '通常能察觉并继续活动',
      1: '偶尔反应偏弱，提醒后能继续',
      2: '反复反应偏弱并明显影响活动'
    },
    validObserve: '只回顾可确认且有机会察觉的安全自然事件，记录线索、反应及情境。',
    pendingNote: '特殊视觉关注另记子项；听视情况或线索可察觉性不明选 NA③。',
    subField: {
      key: 'visualInterestNote',
      label: '子项记录：特殊视觉关注（不单独计分）',
      placeholder: '如：是否持续盯着灯光、旋转风扇/车轮或斜眼看物体边缘'
    },
    ageNotes: {}
  }
]

// 5 道辅助信息题（独立呈现，不计入维度分）
const AUX_ITEMS = [
  {
    id: 'A01',
    dimensionId: 'AUX',
    title: '首次留意到的时间',
    hint: '填写首次留意到相关表现的月龄或勾选不确定（不计分）',
    inputType: 'onset',
    statusOptions: ['已填写具体月龄/时间', '不确定具体时间', '暂无明显留意事项']
  },
  {
    id: 'A02',
    dimensionId: 'AUX',
    title: '日常生活影响',
    hint: '按家庭、照护、园所、同伴情境描述具体表现及所需支持（不计分）',
    inputType: 'impact',
    contextOptions: ['家庭', '日常照护', '园所', '同伴互动']
  },
  {
    id: 'A03',
    dimensionId: 'AUX',
    title: '自伤或攻击事件',
    hint: '如有发生，请记录发生情境、经过、是否受伤及处理方式（独立呈现）',
    inputType: 'safety',
    statusOptions: ['近一个月未发生', '有发生（请补充情境与处理）']
  },
  {
    id: 'A04',
    dimensionId: 'AUX',
    title: '已掌握能力的变化',
    hint: '如发现曾稳定掌握的语言、互动或自理能力明显减退，请记录起止时间与经过（独立呈现）',
    inputType: 'regression',
    statusOptions: ['未见明显减退', '有观察到变化（请补充具体能力与时间）']
  },
  {
    id: 'A05',
    dimensionId: 'AUX',
    title: '听力信息',
    hint: '听力情况为行为观察的重要前置背景，请勾选检查状态并可注明日期或疑虑',
    inputType: 'hearing',
    statusOptions: ['正常', '异常', '未查', '不清楚']
  }
]

const DIMENSION_MAP = {}
DIMENSIONS.forEach((d) => { DIMENSION_MAP[d.id] = d })

const ITEM_MAP = {}
CORE_ITEMS.forEach((item) => { ITEM_MAP[item.id] = item })
AUX_ITEMS.forEach((item) => { ITEM_MAP[item.id] = item })

function getDimension(id) {
  return DIMENSION_MAP[id] || (id === 'AUX' ? AUX_GROUP : null)
}

function getCoreItemsByDimension(dimId) {
  return CORE_ITEMS.filter((item) => item.dimensionId === dimId)
}

function getItem(id) {
  return ITEM_MAP[id] || null
}

function getAgeBand(ageMonths) {
  const m = Number(ageMonths)
  if (!isFinite(m) || m <= 0) return null
  for (let i = 0; i < AGE_BANDS.length; i++) {
    if (m >= AGE_BANDS[i].min && m <= AGE_BANDS[i].max) return AGE_BANDS[i]
  }
  return null
}

// 兼容旧版 4 分类（01~04）及新版（D1/D2/D3/AUX）与题号前缀（S/C/R/A）
function mapDimensionId(rawDim, indicatorId) {
  const itemKey = String(indicatorId || '').trim().toUpperCase()
  if (/^S\d{2}$/.test(itemKey)) return 'D1'
  if (/^C\d{2}$/.test(itemKey)) return 'D2'
  if (/^R\d{2}$/.test(itemKey)) return 'D3'
  if (/^A\d{2}$/.test(itemKey)) return 'AUX'

  const raw = String(rawDim || '').trim().toUpperCase()
  if (raw === 'D1' || raw === 'D2' || raw === 'D3' || raw === 'AUX') return raw
  // 旧版 4 模块无损映射：01 社会情感 -> D1；02 非语言沟通 / 03 社交关系 -> D2；04 重复与感觉 -> D3
  if (raw === '01' || raw === '1') return 'D1'
  if (raw === '02' || raw === '2' || raw === '03' || raw === '3') return 'D2'
  if (raw === '04' || raw === '4') return 'D3'
  return ''
}

function isNaCode(code) {
  return code === 'NA_OPPORTUNITY' ||
    code === 'NA_INAPPLICABLE' ||
    code === 'NA_UNCERTAIN' ||
    code === 'NO_OPPORTUNITY' ||
    code === 'NOT_APPLICABLE'
}

function normalizeNaCode(code) {
  if (code === 'NA_OPPORTUNITY' || code === 'NO_OPPORTUNITY') return 'NA_OPPORTUNITY'
  if (code === 'NA_INAPPLICABLE' || code === 'NOT_APPLICABLE') return 'NA_INAPPLICABLE'
  if (code === 'NA_UNCERTAIN') return 'NA_UNCERTAIN'
  return ''
}

function getNaLabel(code) {
  const norm = normalizeNaCode(code)
  const hit = NA_OPTIONS.filter((o) => o.key === norm)[0]
  return hit ? hit.label : ''
}

// 研究用维度描述分：P_d = 100 * sum(x_i) / (2 * n_d)，仅覆盖率达标时计算，默认不展示给家长端
function computeResearchDomainScore(dimId, scores) {
  const dim = DIMENSION_MAP[dimId]
  if (!dim) return null
  const valid = (scores || []).filter((v) => v === 0 || v === 1 || v === 2)
  if (valid.length < dim.minValid) return null
  const sum = valid.reduce((a, b) => a + b, 0)
  return Math.round((100 * sum) / (2 * valid.length) * 10) / 10
}

module.exports = {
  SCALE_VERSION: SCALE_VERSION,
  AGE_MIN_MONTHS: AGE_MIN_MONTHS,
  AGE_MAX_MONTHS: AGE_MAX_MONTHS,
  COVERAGE_THRESHOLD: COVERAGE_THRESHOLD,
  RESEARCH_SCORE_ENABLED: RESEARCH_SCORE_ENABLED,
  AGE_BANDS: AGE_BANDS,
  DIMENSIONS: DIMENSIONS,
  AUX_GROUP: AUX_GROUP,
  NA_OPTIONS: NA_OPTIONS,
  CORE_ITEMS: CORE_ITEMS,
  AUX_ITEMS: AUX_ITEMS,
  getDimension: getDimension,
  getCoreItemsByDimension: getCoreItemsByDimension,
  getItem: getItem,
  getAgeBand: getAgeBand,
  mapDimensionId: mapDimensionId,
  isNaCode: isNaCode,
  normalizeNaCode: normalizeNaCode,
  getNaLabel: getNaLabel,
  computeResearchDomainScore: computeResearchDomainScore
}