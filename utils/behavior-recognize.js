// 星瞳计划 · 自然语言行为识别服务
//
// 职责：把家长的一句话，整理成「维度 + 具体行为编码 + 客观表现 + 识别依据」。
// 不做任何诊断、风险或发育判断，只做归类与结构化。
//
// 识别链路（两级，失败自动降级，并在结果里如实标注来源）：
//   1) 大模型：走 utils/ai-client.js 已有的 task='draft' 通道
//      （云函数 ai-chat → 模型服务；未部署时回落云开发原生模型）；
//   2) 本地规则：大模型不可用时，用行为指标字典的关键词评分兜底，
//      结果标记 source='local'，页面会明确显示「本地规则识别」。
//
// 硬约束：无论哪一级，最终写入的 behaviourId 必须存在于
// utils/observation-config.js 的指标字典中，绝不写入模型自由生成的标签。

const aiClient = require('./ai-client.js')
const observation = require('./observation-config.js')

const MODULES = observation.MODULES
const INDICATORS = observation.INDICATORS

const DIMENSION_UI = {
  '01': { short: '社会情感', color: '#2E6CD4' },
  '02': { short: '非语言沟通', color: '#5C93E8' },
  '03': { short: '社交关系', color: '#4FB4E8' },
  '04': { short: '重复与感觉', color: '#F5A623' }
}

const SCENES = ['家庭', '幼儿园', '医院', '户外', '其他']

// 家长口语 → 现有指标编码。只用于匹配，不新增指标。
const KEYWORDS = {
  /* 01 社会情感互动 */
  S01: ['顺着我的', '顺着我指', '看了过去', '回头看我', '跟着看', '看向我指', '看过去', '回看我', '指过去', '手指', '顺着'],
  S02: ['指给我看', '指着', '指东西', '指一下', '主动指', '指着小鸟', '用手指'],
  S03: ['拿给我看', '举起来', '递给我', '展示给我', '给我看', '画完给我'],
  S04: ['顺着我看', '跟着我转头', '看向我看的', '跟着我的视线', '顺着我的视线'],
  S05: ['看我的反应', '看我脸色', '确认我的反应', '寻求我的反应'],
  S06: ['主动找我', '拉我看', '叫我过去', '分享他做的', '寻求关注'],
  S07: ['叫名字', '喊他', '叫他不理', '叫了两次', '回头看我', '应我', '理我'],
  S08: ['对我笑', '回笑', '笑了一下', '冲我笑', '对着我笑'],
  S09: ['看小朋友', '关注同伴', '靠近同伴', '注意别的孩子'],
  S10: ['模仿', '跟着拍', '学我', '跟着做', '学动作', '学声音', '拍手'],
  S11: ['假装', '过家家', '喂娃娃', '假装打电话', '空杯子喝水'],
  S12: ['听懂指令', '按指令做', '让他拿', '两步指令', '理解我说的话'],

  /* 02 非语言沟通 */
  N01: ['看我的脸', '眼神', '对视', '看着我', '看我的眼睛', '看我的脸'],
  N02: ['表情', '皱眉', '撅嘴', '表情和情境', '情绪表情'],
  N03: ['摆手', '摇头', '看懂手势', '明白我的意思', '手势理解'],
  N04: ['拉着我', '拉着我的手', '牵着', '带我去', '没说话', '用手示意', '让我帮他拿', '让我拿'],
  N05: ['指向', '举起给我看', '展示物品', '指给人看', '指一指'],
  N06: ['挥手', '再见', '拜拜', '打招呼', '招手'],
  N07: ['模仿动作', '模仿表情', '学挥手', '学表情'],
  N08: ['重复我说的话', '鹦鹉学舌', '重复台词', '固定句子', '重复广告词'],
  N09: ['语调', '腔调', '重音', '语速'],

  /* 03 社交关系与互动 */
  R01: ['主动找', '发起', '邀请我玩', '拉着我玩', '凑过来', '主动靠近'],
  R02: ['回应我', '叫他有反应', '搭话', '回应邀请'],
  R03: ['换个玩法', '规则变化', '调整玩法', '改规则也能玩'],
  R04: ['安慰', '心疼', '看到别人哭', '关心别人', '拍拍我'],
  R05: ['轮流', '轮替', '一来一回', '传球', '递球', '等待轮'],
  R06: ['一起假装', '角色扮演', '合作游戏', '一起演'],
  R07: ['小朋友', '同伴', '靠近别人', '一起玩', '同学', '别的孩子'],
  R08: ['一直一起玩', '固定玩伴', '持续玩下去', '总找同一个'],
  R09: ['分享玩具', '一起搭积木', '合作完成', '轮流用'],

  /* 04 重复行为与感觉反应 */
  B01: ['摇晃身体', '转圈', '晃手', '甩手', '蹦跳', '垫脚', '反复拍手'],
  B02: ['转车轮', '反复开关', '按按钮', '反复玩', '同一个动作', '一直玩同一个'],
  B03: ['排成一排', '排列', '摆成一排', '一条直线', '按顺序摆', '放回原来的位置', '放回原来', '排好', '排成', '摆一排'],
  B04: ['盯着车轮', '看风扇', '看旋转', '看灯光', '看影子', '盯着看'],
  B05: ['同样的玩法', '固定步骤', '重复搭建', '只玩一种玩法'],
  B06: ['固定顺序', '必须按顺序', '固定路线', '睡前流程', '改变顺序'],
  B07: ['东西位置变了', '换了杯子', '变化就哭', '细节变化'],
  B08: ['不肯转换', '中断就哭', '换活动困难', '不想换'],
  B09: ['规则变了', '玩法变了', '不适应新规则'],
  B10: ['只喜欢', '一直只玩', '兴趣很窄', '只对某个'],
  B11: ['必须带着', '离不开', '抱着不放', '依恋物品', '一定要拿'],
  B12: ['重复台词', '固定词句', '反复说同一句', '重复同一句话'],
  B13: ['声音', '太吵', '捂耳朵', '吸尘器', '吹风机', '鞭炮', '吓一跳'],
  B14: ['标签', '沙子', '泥巴', '布料', '质地', '不喜欢衣服'],
  B15: ['打针', '摔伤', '冷热', '理发', '疼痛'],
  B16: ['灯光', '风扇', '泡泡', '风车', '陀螺', '影子'],
  B17: ['按压', '喜欢转', '喜欢跳', '震动', '喜欢风']
}

// 行为都没命中时，用大类关键词兜底
const DIMENSION_KEYWORDS = {
  '01': ['共同注意', '叫名字', '回应', '模仿', '分享', '微笑', '假装', '指令'],
  '02': ['眼神', '眼睛', '表情', '手势', '说话', '沟通', '语言', '语调', '指着'],
  '03': ['小朋友', '同伴', '一起玩', '轮流', '合作', '朋友', '互动', '陪着'],
  '04': ['重复', '反复', '固定', '排列', '声音', '触觉', '质地', '旋转', '感觉', '兴趣']
}

const SCENE_WORDS = [
  { scene: '幼儿园', words: ['幼儿园', '老师', '班里', '托班'] },
  { scene: '医院', words: ['医院', '诊室', '候诊', '医生', '打针'] },
  { scene: '户外', words: ['公园', '小区', '楼下', '户外', '游乐场', '商场', '超市'] },
  { scene: '家庭', words: ['家', '客厅', '卧室', '家里', '沙发上', '地垫'] }
]

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function getModule(id) {
  return MODULES.filter((item) => item.id === id)[0] || null
}

function getIndicator(id) {
  return INDICATORS.filter((item) => item.id === id)[0] || null
}

function dimensionName(id) {
  const mod = getModule(id)
  return mod ? mod.name : ''
}

function dimensionShort(id) {
  return DIMENSION_UI[id] ? DIMENSION_UI[id].short : ''
}

function dimensionColor(id) {
  return DIMENSION_UI[id] ? DIMENSION_UI[id].color : '#94A6BA'
}

// 指标字典（供「修改识别结果」面板使用）
function getCatalog() {
  return MODULES.map((mod) => ({
    id: mod.id,
    name: mod.name,
    short: dimensionShort(mod.id),
    color: dimensionColor(mod.id),
    items: INDICATORS.filter((item) => item.moduleId === mod.id).map((item) => ({
      id: item.id,
      name: item.title,
      description: item.description
    }))
  }))
}

function kwWeight(kw) {
  return kw.length >= 2 ? kw.length : 2
}

function detectScene(text) {
  const content = String(text || '')
  for (let i = 0; i < SCENE_WORDS.length; i++) {
    const item = SCENE_WORDS[i]
    for (let j = 0; j < item.words.length; j++) {
      if (content.indexOf(item.words[j]) >= 0) return item.scene
    }
  }
  return ''
}

// 行为要素提取：只做客观切分，不做任何判断
function extract(text) {
  const raw = String(text || '').trim()
  const content = raw
  const repetition = /反复|一直|又.*放回|好几次|很多次|每次|连续/.test(content)
    ? '描述里提到反复出现'
    : '描述里没有提到次数'
  const context = detectScene(content)
  return {
    subject: '孩子',
    action: '',
    object: '',
    context: context || '未说明',
    repetition: repetition,
    performance: raw.slice(0, 120)
  }
}

function scoreIndicator(indicator, content, extraText) {
  const keywords = KEYWORDS[indicator.id] || []
  const hits = []
  let score = 0
  keywords.forEach((kw) => {
    if (kw && content.indexOf(kw) >= 0) {
      hits.push(kw)
      score += kwWeight(kw)
    }
  })
  // 标题直接出现（如家长说了「共同注意」这类词）额外加权
  const title = indicator.title.replace(/[：:]/g, '')
  if (title && content.indexOf(title) >= 0) {
    hits.push(title)
    score += 8
  }
  // 大模型给出的行为名称与本指标标题互相包含时加权
  if (extraText) {
    const name = String(extraText)
    if (name && (name.indexOf(indicator.title) >= 0 || indicator.title.indexOf(name) >= 0)) {
      score += 8
      if (hits.indexOf('模型命名匹配') < 0) hits.push('模型命名匹配')
    }
  }
  return { score: score, hits: hits }
}

function localCandidates(text) {
  const content = String(text || '')
  const list = []
  INDICATORS.forEach((indicator) => {
    const result = scoreIndicator(indicator, content, '')
    if (result.score > 0) {
      list.push({ indicator: indicator, score: result.score, hits: result.hits })
    }
  })
  list.sort((a, b) => b.score - a.score)
  return list
}

function dimensionFallback(text) {
  const content = String(text || '')
  let best = ''
  let bestScore = 0
  let bestHits = []
  Object.keys(DIMENSION_KEYWORDS).forEach((id) => {
    const keywords = DIMENSION_KEYWORDS[id].filter((kw) => kw.length >= 2)
    let score = 0
    const hits = []
    keywords.forEach((kw) => {
      if (content.indexOf(kw) >= 0) {
        score += kwWeight(kw)
        hits.push(kw)
      }
    })
    if (score > bestScore) {
      bestScore = score
      best = id
      bestHits = hits
    }
  })
  if (!best) return null
  return { dimensionId: best, score: bestScore, hits: bestHits }
}

function confidenceOf(score, fromModel) {
  const base = 38 + score * 6 + (fromModel ? 10 : 0)
  return Math.max(35, Math.min(94, Math.round(base)))
}

function confidenceLabel(value) {
  if (value >= 75) return '较高'
  if (value >= 55) return '中等'
  return '较低'
}

function buildResult(indicator, score, hits, options) {
  const opts = options || {}
  return {
    dimensionId: indicator.moduleId,
    dimensionName: dimensionName(indicator.moduleId),
    dimensionShort: dimensionShort(indicator.moduleId),
    dimensionColor: dimensionColor(indicator.moduleId),
    behaviorId: indicator.id,
    behaviorName: indicator.title,
    status: 'matched',
    statusLabel: '已匹配行为',
    confidence: confidenceOf(score, opts.fromModel),
    confidenceLabel: confidenceLabel(confidenceOf(score, opts.fromModel)),
    evidence: hits.slice(0, 3).join('、'),
    extractedBehavior: opts.extractedBehavior || '',
    source: opts.source || 'local',
    selected: true,
    corrected: false,
    originalBehaviorId: indicator.id,
    originalDimensionId: indicator.moduleId
  }
}

function buildDimensionResult(dimensionId, hits, model, source) {
  const score = 4
  const value = confidenceOf(score, !!model)
  return {
    dimensionId: dimensionId,
    dimensionName: dimensionName(dimensionId),
    dimensionShort: dimensionShort(dimensionId),
    dimensionColor: dimensionColor(dimensionId),
    behaviorId: '',
    behaviorName: model && model.indicatorName ? model.indicatorName : '',
    status: 'dimension',
    statusLabel: '仅判断到大类',
    confidence: value,
    confidenceLabel: confidenceLabel(value),
    evidence: (hits || []).slice(0, 3).join('、') || (model ? '大模型给出的大类判断' : ''),
    extractedBehavior: '',
    source: source,
    selected: true,
    corrected: false,
    originalBehaviorId: '',
    originalDimensionId: dimensionId
  }
}

// 解析大模型返回的 draft JSON（契约见 cloudfunctions/ai-chat/prompt.js）
function parseModelAnswer(answer) {
  const match = String(answer || '').match(/\{[\s\S]*\}/)
  if (!match) return null
  let obj = null
  try {
    obj = JSON.parse(match[0])
  } catch (e) {
    return null
  }
  if (!obj || typeof obj !== 'object') return null
  const rawDim = String(obj.dimensionId || '').replace(/[^0-9]/g, '')
  const dim = rawDim && getModule(rawDim) ? rawDim : ''
  const name = String(obj.indicatorName || '').trim().slice(0, 30)
  if (!dim && !name) return null
  return {
    dimensionId: dim,
    indicatorName: name,
    scene: String(obj.scene || '').slice(0, 8),
    count: Number(obj.count) || 1,
    note: String(obj.note || '').slice(0, 160),
    missing: String(obj.missing || '').slice(0, 60)
  }
}

// 调用真实模型；任何失败都返回 null，由本地规则兜底（不伪造结果）
function callModel(text) {
  if (!aiClient || typeof aiClient.chat !== 'function') return Promise.resolve(null)
  try {
    return aiClient
      .chat({
        scene: 'records',
        task: 'draft',
        userPrompt: text,
        consent: false,
        timeout: 20000
      })
      .then((res) => {
        if (!res || !res.ok) return null
        const parsed = parseModelAnswer(res.answer)
        if (!parsed) return null
        parsed.mode = res.mode || ''
        parsed.engine = res.source || ''
        return parsed
      })
      .catch(() => null)
  } catch (e) {
    return Promise.resolve(null)
  }
}

/**
 * 识别一段家长描述
 * @param {string} text
 * @param {Object} options { preferLocal }
 * @returns {Promise<{ok:boolean, code?:string, source:string, results:Array, needMore:boolean, missing:string, extracted:Object, model:Object}>}
 */
function recognize(text, options) {
  const opts = options || {}
  const raw = String(text || '').trim()
  if (!raw) {
    return Promise.resolve({
      ok: false,
      code: 'EMPTY',
      message: '先描述一下刚刚发生的事情',
      source: '',
      results: [],
      needMore: true,
      missing: '',
      extracted: extract(''),
      model: null
    })
  }

  const extracted = extract(raw)
  const task = opts.preferLocal ? Promise.resolve(null) : callModel(raw)

  return task.then((model) => {
    const source = model ? 'llm' : 'local'
    let candidates = localCandidates(raw)

    // 本地至少要有一条能站得住的证据（命中分 >= 3），模型只做加权重排，不凭空造匹配
    candidates = candidates.filter((item) => item.score >= 3)

    // 用大模型的判断做加权：维度一致 +4，行为名称相近 +8
    if (model) {
      candidates = candidates.map((item) => {
        const extra = scoreIndicator(item.indicator, raw, model.indicatorName)
        let boost = extra.score - item.score
        if (model.dimensionId && item.indicator.moduleId === model.dimensionId) boost += 4
        return {
          indicator: item.indicator,
          score: item.score + boost,
          hits: extra.hits
        }
      })
      candidates.sort((a, b) => b.score - a.score)
    }

    let strong = candidates.filter((item) => item.score >= 4)
    // 只有一条候选且证据偏弱时，也允许它成为结果，避免把明显线索丢掉
    if (!strong.length && candidates.length) strong = candidates.slice(0, 1)
    strong = strong.slice(0, 3)
    const results = []

    strong.forEach((item) => {
      // 与已确认的行为去重
      if (results.some((r) => r.behaviorId === item.indicator.id)) return
      results.push(buildResult(item.indicator, item.score, item.hits, {
        fromModel: !!model,
        source: source,
        extractedBehavior: model && model.note ? model.note : ''
      }))
    })

    // 没有明确行为：尝试只判断大类
    if (!results.length) {
      const dim = dimensionFallback(raw)
      const dimId = (model && model.dimensionId) || (dim && dim.dimensionId) || ''
      if (dimId) {
        const fallback = buildDimensionResult(dimId, dim ? dim.hits : [], model, source)
        if (model && model.note) fallback.extractedBehavior = model.note
        results.push(fallback)
      }
    }

    const missing = model && model.missing
      ? model.missing
      : '可以再补充：当时在做什么？你做了什么？孩子具体是怎么回应的？'

    const sceneGuess = (model && model.scene) || (extracted.context !== '未说明' ? extracted.context : '')
    const performance = model && model.note ? model.note : extracted.performance

    return {
      ok: true,
      code: '',
      source: source,
      engine: model ? (model.engine || 'llm') : 'local',
      results: results,
      needMore: !results.length,
      missing: results.length ? '' : missing,
      extracted: Object.assign({}, extracted, {
        scene: sceneGuess,
        performance: performance
      }),
      model: model,
      rawDescription: raw
    }
  })
}

module.exports = {
  MODULES,
  INDICATORS,
  SCENES,
  DIMENSION_UI,
  getCatalog,
  getModule,
  getIndicator,
  dimensionName,
  dimensionShort,
  dimensionColor,
  detectScene,
  extract,
  parseModelAnswer,
  recognize
}
