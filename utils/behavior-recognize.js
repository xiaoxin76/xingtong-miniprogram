// 星瞳计划 · 自然语言行为识别服务（已对齐 21 题三维结构：D1 / D2 / D3）
const aiClient = require('./ai-client.js')
const observation = require('./observation-config.js')
const scaleConfig = require('./scale-config.js')

const MODULES = observation.MODULES
const INDICATORS = observation.INDICATORS

const DIMENSION_UI = {
  D1: { short: '社会互动', color: '#2E6CD4' },
  D2: { short: '沟通与游戏', color: '#5C93E8' },
  D3: { short: '重复与感觉', color: '#F5A623' },
  AUX: { short: '辅助信息', color: '#3FB58C' }
}

const SCENES = ['家庭', '幼儿园', '医院', '户外', '其他']

// 家长口语 → 21 道核心候选题编号（S01-S07 / C01-C05 / R01-R09）
const KEYWORDS = {
  /* D1 社会互动与共同注意（7 题） */
  S01: ['叫名字', '喊名字', '喊他', '叫他不理', '叫了两次', '应声', '呼名', '叫她'],
  S02: ['主动找我', '主动靠近', '邀我一起玩', '拉着我玩', '递玩具给我', '招呼我', '主动邀请'],
  S03: ['指给我看', '拿给我看', '举起来给我看', '展示给我', '画完给我看', '拿来分享', '指着分享'],
  S04: ['传球', '滚球', '一来一回', '轮流', '轮替', '接续回合', '你一下我一下', '递球'],
  S05: ['看我的脸', '看向我', '对视', '眼神', '看着我说话', '面对面看我'],
  S06: ['顺着我指', '顺着我的手指', '看了过去', '跟着我看', '顺着指向', '指向远处', '看过去'],
  S07: ['对我笑', '开心看我', '惊讶看我', '分享高兴', '分享快乐', '回头笑', '冲我笑'],

  /* D2 沟通信号与社交游戏（5 题） */
  C01: ['招手', '挥手', '摆手', '手势', '点头', '摇头', '看懂手势', '再见', '拜拜'],
  C02: ['拉着我的手', '配合眼神', '配合表情', '用手示意', '表达需要', '比划', '既看我又指'],
  C03: ['假装', '过家家', '喂娃娃', '假装喝水', '假装打电话', '空杯子', '喂玩偶', '角色扮演'],
  C04: ['小朋友', '同伴', '别的孩子', '同学', '靠近小朋友', '和小朋友玩', '一起玩'],
  C05: ['模仿', '跟着做', '学我', '学动作', '跟着拍手', '示范后跟着'],

  /* D3 重复行为、适应与感觉反应（9 题） */
  R01: ['摇晃', '转圈', '晃手', '甩手', '反复拍手', '原地转', '踮脚'],
  R02: ['排成一排', '排列', '摆成一排', '放回原来', '转车轮', '反复敲', '反复开关', '换玩法'],
  R03: ['重复说话', '固定台词', '反复说同一句', '鹦鹉学舌', '重复广告词', '重复话语'],
  R04: ['小变化', '换了杯子', '位置变了', '变化就哭', '换路线', '小变动'],
  R05: ['固定顺序', '固定常规', '转换困难', '不肯换活动', '睡前流程', '中断就哭', '不肯结束'],
  R06: ['抱着不放', '离不开', '必须带着', '不肯放下', '依恋物品', '一直拿着'],
  R07: ['只喜欢', '只玩一种', '不愿尝试其他', '兴趣转换', '不肯换别的玩', '一直只看'],
  R08: ['捂耳朵', '怕吵', '吸尘器', '吹风机', '衣物标签', '沙子', '触感', '声音敏感', '反复摸', '闻东西'],
  R09: ['反应偏弱', '叫不动', '盯灯光', '看风扇', '看旋转', '斜眼看', '盯车轮', '对疼痛没反应']
}

const DIMENSION_KEYWORDS = {
  D1: ['叫名字', '呼名', '共同注意', '分享', '轮替', '轮流', '眼神', '看我', '主动互动'],
  D2: ['手势', '招手', '沟通', '表达', '假装', '过家家', '小朋友', '同伴', '模仿'],
  D3: ['重复', '反复', '转圈', '排列', '台词', '变化', '常规', '转换', '依恋', '声音', '触感', '灯光']
}

const SCENE_WORDS = [
  { scene: '幼儿园', words: ['幼儿园', '老师', '班里', '托班'] },
  { scene: '医院', words: ['医院', '诊室', '候诊', '医生', '打针'] },
  { scene: '户外', words: ['公园', '小区', '楼下', '户外', '游乐场', '商场', '超市'] },
  { scene: '家庭', words: ['家', '客厅', '卧室', '家里', '沙发上', '地垫'] }
]

function normalizeDim(id) {
  return scaleConfig.mapDimensionId(id)
}

function getModule(id) {
  const mapped = normalizeDim(id)
  if (mapped === 'AUX') return scaleConfig.AUX_GROUP
  return MODULES.filter((item) => item.id === mapped)[0] || null
}

function getIndicator(id) {
  const key = String(id || '').toUpperCase()
  return INDICATORS.filter((item) => item.id === key)[0] || null
}

function dimensionName(id) {
  const mod = getModule(id)
  return mod ? mod.name : ''
}

function dimensionShort(id) {
  const mapped = normalizeDim(id)
  return DIMENSION_UI[mapped] ? DIMENSION_UI[mapped].short : ''
}

function dimensionColor(id) {
  const mapped = normalizeDim(id)
  return DIMENSION_UI[mapped] ? DIMENSION_UI[mapped].color : '#94A6BA'
}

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

function extract(text) {
  const raw = String(text || '').trim()
  const repetition = /反复|一直|又.*放回|好几次|很多次|每次|连续/.test(raw)
    ? '描述里提到反复出现'
    : '描述里没有提到次数'
  const context = detectScene(raw)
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
  const title = indicator.title.replace(/[：:]/g, '')
  if (title && content.indexOf(title) >= 0) {
    hits.push(title)
    score += 8
  }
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
  const conf = confidenceOf(score, opts.fromModel)
  return {
    dimensionId: indicator.moduleId,
    dimensionName: dimensionName(indicator.moduleId),
    dimensionShort: dimensionShort(indicator.moduleId),
    dimensionColor: dimensionColor(indicator.moduleId),
    behaviorId: indicator.id,
    behaviorName: indicator.title,
    status: 'matched',
    statusLabel: '已匹配观察项',
    confidence: conf,
    confidenceLabel: confidenceLabel(conf),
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
  const mapped = normalizeDim(dimensionId)
  const value = confidenceOf(4, !!model)
  return {
    dimensionId: mapped,
    dimensionName: dimensionName(mapped),
    dimensionShort: dimensionShort(mapped),
    dimensionColor: dimensionColor(mapped),
    behaviorId: '',
    behaviorName: model && model.indicatorName ? model.indicatorName : '',
    status: 'dimension',
    statusLabel: '仅判断到维度',
    confidence: value,
    confidenceLabel: confidenceLabel(value),
    evidence: (hits || []).slice(0, 3).join('、') || (model ? '大模型给出的维度判断' : ''),
    extractedBehavior: '',
    source: source,
    selected: true,
    corrected: false,
    originalBehaviorId: '',
    originalDimensionId: mapped
  }
}

// 兼容大模型返回 D1-D3 或旧 01-04 编码，统一规范为 D1/D2/D3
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
  const dim = normalizeDim(obj.dimensionId)
  const name = String(obj.indicatorName || '').trim().slice(0, 30)
  if (!dim && !name) return null
  return {
    dimensionId: dim === 'AUX' ? '' : dim,
    indicatorName: name,
    scene: String(obj.scene || '').slice(0, 8),
    count: Number(obj.count) || 1,
    note: String(obj.note || '').slice(0, 160),
    missing: String(obj.missing || '').slice(0, 60)
  }
}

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
    let candidates = localCandidates(raw).filter((item) => item.score >= 3)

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
    if (!strong.length && candidates.length) strong = candidates.slice(0, 1)
    strong = strong.slice(0, 3)
    const results = []

    strong.forEach((item) => {
      if (results.some((r) => r.behaviorId === item.indicator.id)) return
      results.push(buildResult(item.indicator, item.score, item.hits, {
        fromModel: !!model,
        source: source,
        extractedBehavior: model && model.note ? model.note : ''
      }))
    })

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