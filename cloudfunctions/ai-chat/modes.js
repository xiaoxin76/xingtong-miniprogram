// 问题分类：决定本轮用哪种回答方式
//
// crisis       安全优先：出现伤害自己或孩子的念头，先处理安全，不谈记录
// support      情绪支持：家长在崩溃、绝望、自责，需要先被理解和安抚
// companion    日常陪伴：问近况、今天注意什么、接下来观察什么
// summary      记录总结：整体表现、这周怎么样、帮我总结 / 梳理 / 回顾
// professional 专业观察：概念解释、观察方法、家庭互动、科普
// data         数据说明：记录条数、分类、对比、趋势、未覆盖项
//
// 医疗相关问题单独标记 medical，用「边界说明」处理，不进入数据/专业建议模式。
// 情绪与安全相关的问题优先级最高：家长在难过的时候，不要再让她去填记录。

// 紧急安全信号：出现这些词，先给求助路径，不做记录引导
const CRISIS_WORDS = [
  '不想活', '活不下去', '想死', '自杀', '轻生', '结束生命', '伤害自己', '伤害孩子',
  '打死他', '想掐死', '带着孩子一起', '不想存在'
]

// 情绪信号：崩溃、绝望、自责、撑不住
// 只收"家长自己"的情绪表达，避免"孩子害怕陌生人""这个方法没用"这类描述被误判
const EMOTION_WORDS = [
  '没希望', '没有希望', '绝望', '崩溃', '撑不住', '扛不住', '熬不住', '坚持不下去',
  '好累', '太累了', '累死了', '心累', '想哭', '我一直哭', '自责', '都是我的错',
  '我是不是做错', '对不起孩子', '都怪我', '不知道怎么办', '怎么办才好', '睡不着',
  '压力好大', '快疯了', '孩子能好吗', '会不会好', '能好转', '好不了'
]

const MEDICAL_WORDS = [
  '自闭症', '孤独症', '谱系', '确诊', '诊断', '是不是病', '有病', '正常吗', '不正常',
  '发育迟缓', '发育落后', '干预', '治疗', '吃药', '用药', '康复', '风险', '筛查',
  '评估', '智力', '智商', '障碍', '症'
]

const EXPLAIN_WORDS = [
  '什么是', '是什么意思', '什么意思', '怎么观察', '如何观察', '怎样观察',
  '怎么互动', '如何互动', '怎样互动', '家庭观察', '观察方法', '哪些表现',
  '有哪些表现', '解释', '科普', '含义', '怎么办', '怎么做', '如何做',
  '方法', '技巧', '训练', '怎样互动', '怎么陪', '互动方法'
]

// 总结类问题：要"整体怎么样"，按三段式回答（值得肯定 / 继续观察 / 互动建议）
const SUMMARY_WORDS = [
  '总结', '汇总', '梳理', '回顾', '概况', '整体', '总体', '大体上',
  '最近怎么样', '最近表现', '这周怎么样', '这周表现', '本周怎么样', '本周表现',
  '今天怎么样', '今天表现', '表现如何', '表现怎么样', '有什么变化', '有没有变化',
  '进步', '这段时间'
]

const DATA_WORDS = [
  '记录', '统计', '条数', '几条', '多少次', '几次', '多少', '占比', '比例',
  '分布', '趋势', '变化', '对比', '比较', '上周', '本周', '上月', '本月',
  '最近7天', '最近一周', '最近一个月', '没有记录', '没记录',
  '未记录', '哪些没', '数据'
]

const COMPANION_WORDS = [
  '最近如何', '需要注意', '观察什么', '接下来', '继续观察',
  '怎么办好', '好些了吗', '有什么建议'
]

function hasAny(text, words) {
  return words.some((word) => text.indexOf(word) >= 0)
}

/**
 * @param {string} question
 * @param {string} scene
 * @returns {{mode:string, medical:boolean, crisis:boolean, reason:string}}
 */
function classify(question, scene) {
  const text = String(question || '').trim()

  // 1) 安全优先：先给求助路径，绝不引导继续记录
  if (hasAny(text, CRISIS_WORDS)) {
    return { mode: 'support', medical: false, crisis: true, reason: 'crisis' }
  }

  // 2) 医疗问题：边界说明
  if (hasAny(text, MEDICAL_WORDS)) {
    return { mode: 'professional', medical: true, crisis: false, reason: 'medical' }
  }

  // 3) 情绪：家长在崩溃/绝望/自责时，先接住情绪，不要派任务
  //    必须在"怎么办 / 怎么做"这类解释词之前判断
  if (hasAny(text, EMOTION_WORDS)) {
    return { mode: 'support', medical: false, crisis: false, reason: 'emotion' }
  }

  const explain = hasAny(text, EXPLAIN_WORDS)
  if (explain) {
    return { mode: 'professional', medical: false, crisis: false, reason: 'explain' }
  }

  // 总结类要整体判断，优先于"记录/变化"这类数据词，按三段式回答
  if (hasAny(text, SUMMARY_WORDS)) {
    return { mode: 'summary', medical: false, crisis: false, reason: 'summary' }
  }

  const data = hasAny(text, DATA_WORDS)
  if (data) {
    return { mode: 'data', medical: false, crisis: false, reason: 'data' }
  }

  // 连续追问里的"接下来观察什么"更接近日常陪伴，优先于页面默认模式
  if (hasAny(text, COMPANION_WORDS)) {
    return { mode: 'companion', medical: false, crisis: false, reason: 'companion' }
  }

  if (scene === 'stats') {
    return { mode: 'data', medical: false, crisis: false, reason: 'scene-stats' }
  }

  return { mode: 'companion', medical: false, crisis: false, reason: 'default' }
}

module.exports = {
  CRISIS_WORDS: CRISIS_WORDS,
  EMOTION_WORDS: EMOTION_WORDS,
  MEDICAL_WORDS: MEDICAL_WORDS,
  EXPLAIN_WORDS: EXPLAIN_WORDS,
  SUMMARY_WORDS: SUMMARY_WORDS,
  DATA_WORDS: DATA_WORDS,
  COMPANION_WORDS: COMPANION_WORDS,
  classify: classify
}
