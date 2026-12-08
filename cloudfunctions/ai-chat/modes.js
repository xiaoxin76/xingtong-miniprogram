// 问题分类：决定本轮用哪种回答方式
//
// companion    日常陪伴：问近况、今天注意什么、接下来观察什么
// professional 专业观察：概念解释、观察方法、家庭互动、科普
// data         数据说明：记录条数、分类、对比、趋势、未覆盖项
//
// 医疗相关问题单独标记 medical，用「边界说明」处理，不进入数据/专业建议模式。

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

const DATA_WORDS = [
  '记录', '统计', '条数', '几条', '多少次', '几次', '多少', '占比', '比例',
  '分布', '趋势', '变化', '对比', '比较', '上周', '本周', '上月', '本月',
  '最近7天', '最近一周', '最近一个月', '最近一个月', '没有记录', '没记录',
  '未记录', '哪些没', '数据', '总结'
]

const COMPANION_WORDS = [
  '最近怎么样', '最近如何', '今天怎么样', '需要注意', '观察什么', '接下来',
  '继续观察', '怎么办好', '好些了吗', '有什么建议'
]

function hasAny(text, words) {
  return words.some((word) => text.indexOf(word) >= 0)
}

/**
 * @param {string} question
 * @param {string} scene
 * @returns {{mode:string, medical:boolean, reason:string}}
 */
function classify(question, scene) {
  const text = String(question || '').trim()
  const medical = hasAny(text, MEDICAL_WORDS)
  if (medical) {
    return { mode: 'professional', medical: true, reason: 'medical' }
  }

  const explain = hasAny(text, EXPLAIN_WORDS)
  if (explain) {
    return { mode: 'professional', medical: false, reason: 'explain' }
  }

  const data = hasAny(text, DATA_WORDS)
  if (data) {
    return { mode: 'data', medical: false, reason: 'data' }
  }

  // 连续追问里的"接下来观察什么"更接近日常陪伴，优先于页面默认模式
  if (hasAny(text, COMPANION_WORDS)) {
    return { mode: 'companion', medical: false, reason: 'companion' }
  }

  if (scene === 'stats') {
    return { mode: 'data', medical: false, reason: 'scene-stats' }
  }

  return { mode: 'companion', medical: false, reason: 'default' }
}

module.exports = {
  MEDICAL_WORDS: MEDICAL_WORDS,
  EXPLAIN_WORDS: EXPLAIN_WORDS,
  DATA_WORDS: DATA_WORDS,
  COMPANION_WORDS: COMPANION_WORDS,
  classify: classify
}
