// 星瞳计划 · 自然语言行为识别服务（对齐 21 道核心候选题）
// 职责：把家长口语描述整理成「维度 + 21 项具体观察条目 + 识别依据」，不做风险或医学判断。

const aiClient = require('./ai-client.js')
const scaleConfig = require('./scale-config.js')

const MODULES = scaleConfig.DIMENSIONS.map((d) => ({
  id: d.id,
  name: d.name
}))

const INDICATORS = scaleConfig.CORE_ITEMS.map((item) => ({
  id: item.id,
  moduleId: item.dimensionId,
  title: item.title,
  description: item.question
}))

const DIMENSION_UI = {
  D1: { short: '社会互动', color: '#2E6CD4' },
  D2: { short: '沟通与游戏', color: '#5C93E8' },
  D3: { short: '重复与感觉', color: '#F5A623' },
  AUX: { short: '辅助信息', color: '#3FB58C' }
}

const SCENES = ['家庭', '幼儿园', '医院', '户外', '其他']

// 1）灵活正则匹配：解决家长口语中间插词（如“叫他名字三次才回头”）导致死词命不中的问题
const PATTERNS = {
  /* D1 社会互动与共同注意 */
  S01: [
    /(?:叫|喊|唤)[^，。！？,\.!\?]{0,5}(?:名字|小名|乳名)/,
    /(?:叫|喊|唤)[^，。！？,\.!\?]{0,8}(?:回头|转头|回应|应声|反应|不理|没理|才理|才看|几次|几声|几遍|两次|三次|半天|好几)/,
    /呼名|充耳不闻|喊[^，。]{0,3}不动/
  ],
  S02: [
    /(?:不善于|不爱|不愿意|很少|不会|不怎么)[^，。！？,\.!\?]{0,6}(?:交流|沟通|互动|理人|搭理)/,
    /(?:主动|不太主动|从不主动)[^，。！？,\.!\?]{0,6}(?:找|靠近|邀请|互动|一起玩|招呼)/,
    /自己玩自己的|独自玩|拉着[^，。]{0,3}玩|递玩具/
  ],
  S03: [
    /(?:指|拿|举|递)[^，。！？,\.!\?]{0,6}(?:给我看|给人看|来分享|展示)/,
    /看到[^，。！？,\.!\?]{0,8}(?:指着|分享|拿来)/,
    /主动共同注意|指物分享|展示分享/
  ],
  S04: [
    /(?:传球|滚球|递球|丢球|踢球|轮流|轮替|一来一回|接续|你一下我一下)/,
    /(?:玩|做)[^，。！？,\.!\?]{0,6}(?:回合|轮流|轮替)/
  ],
  S05: [
    /(?:不看|很少看|回避|躲避|不敢看|自然看)[^，。！？,\.!\?]{0,5}(?:人|我|脸|眼睛|眼神|对方)/,
    /(?:眼神|目光)[^，。！？,\.!\?]{0,6}(?:接触|对视|交流|躲闪|回避|飘忽)/,
    /面对面[^，。！？,\.!\?]{0,6}(?:看|对视)/
  ],
  S06: [
    /(?:顺着|跟着)[^，。！？,\.!\?]{0,6}(?:指|手指|方向|视线)[^，。！？,\.!\?]{0,6}(?:看|过去)/,
    /(?:指着|指向)[^，。！？,\.!\?]{0,10}(?:看过去|不看|没看|找目标)/,
    /响应共同注意/
  ],
  S07: [
    /(?:开心|高兴|兴奋|惊讶|难过|委屈)[^，。！？,\.!\?]{0,8}(?:看我|看向|分享|笑|回头)/,
    /(?:分享|表达)[^，。！？,\.!\?]{0,4}(?:情绪|感受|开心|快乐|喜悦)/,
    /回头笑|对我笑|冲我笑|情感分享/
  ],

  /* D2 沟通信号与社交游戏 */
  C01: [
    /(?:招手|挥手|摆手|拜拜|再见|点头|摇头)/,
    /(?:看懂|理解|听懂|不懂|明白|使用)[^，。！？,\.!\?]{0,5}手势/
  ],
  C02: [
    /(?:拉着|牵着|抓着)[^，。！？,\.!\?]{0,4}(?:手|大人)[^，。！？,\.!\?]{0,6}(?:拿|去|指|要)/,
    /(?:表达|想要|要东西)[^，。！？,\.!\?]{0,8}(?:手势|表情|看人|指|比划|配合)/,
    /沟通信号|工具手|不会比划/
  ],
  C03: [
    /假装|过家家|喂娃娃|喂玩偶|空杯[^，。]{0,4}喝|角色扮演|假装打电话|假装做饭|象征性游戏/
  ],
  C04: [
    /(?:小朋友|同伴|别的孩子|同龄|同学|其他孩子)[^，。！？,\.!\?]{0,10}(?:玩|看|留意|靠近|理|躲|加入|互动|兴趣)?/,
    /不跟[^，。！？,\.!\?]{0,4}(?:小孩|孩子|同学)玩/
  ],
  C05: [
    /模仿|跟着做|学我|学动作|跟着拍|示范[^，。！？,\.!\?]{0,6}(?:做|学|跟)/
  ],

  /* D3 重复行为、适应与感觉反应 */
  R01: [
    /(?:反复|一直|不停|经常|总是)?(?:摇晃|转圈|原地转|晃手|甩手|拍手|踮脚|垫脚|蹦跳|抖手)/,
    /重复(?:身体)?动作|刻板动作/
  ],
  R02: [
    /(?:排成一排|摆成一排|排列|排整齐|一条直线|放回原)/,
    /(?:反复|一直|不停)[^，。！？,\.!\?]{0,5}(?:转车轮|转轮子|敲|开关|按按钮|玩同一个)/,
    /(?:难|不肯|不愿)[^，。！？,\.!\?]{0,4}换玩法/
  ],
  R03: [
    /(?:反复|一直|不停|重复)[^，。！？,\.!\?]{0,6}(?:说同一句|说那句|台词|广告词|话语|固定词|固定句)/,
    /鹦鹉学舌|仿说|重复语言|重复话语|自言自语[^，。]{0,4}(?:固定|重复)/
  ],
  R04: [
    /(?:换了|改变|变动|位置变|小变化)[^，。！？,\.!\?]{0,8}(?:哭|闹|烦躁|不适应|不愿意|发脾气|抗拒|难受)/,
    /对[^，。]{0,4}变化[^，。]{0,6}(?:敏感|抗拒|难适应)/
  ],
  R05: [
    /(?:固定|必须按|只能走)[^，。！？,\.!\?]{0,6}(?:顺序|常规|路线|流程|同一条路)/,
    /(?:换活动|结束活动|转换|中断)[^，。！？,\.!\?]{0,8}(?:哭|闹|困难|拒绝|不肯|拖延|帮忙|帮助)/,
    /睡前流程|固定常规/
  ],
  R06: [
    /(?:抱着不放|离不开|必须带着|不肯放下|一直拿着|寸步不离|非要拿)/,
    /(?:依恋|执着)[^，。！？,\.!\?]{0,6}(?:物品|东西|玩具)/
  ],
  R07: [
    /(?:只喜欢|只玩|只看|只对)[^，。！？,\.!\?]{0,8}(?:一种|一个|某个|单一)/,
    /(?:兴趣|爱好)[^，。！？,\.!\?]{0,5}(?:狭窄|单一|局限|难转移|难拓展)/,
    /(?:不愿|不肯|很难)[^，。！？,\.!\?]{0,5}(?:尝试其他|换别的玩|转向其他)/
  ],
  R08: [
    /(?:捂|盖住)[^，。！？,\.!\?]{0,3}耳朵|怕吵|声音敏感|吹风机|吸尘器|鞭炮/,
    /(?:衣物标签|衣服标签|沙子|泥巴|触感|材质|质地)[^，。！？,\.!\?]{0,8}(?:讨厌|抗拒|回避|怕|不让碰|反复摸|闻|舔)/,
    /感觉(?:过度|敏感|寻求)/
  ],
  R09: [
    /(?:突然|经常|总是|一直|容易)?(?:发呆|走神|愣神)/,
    /(?:反应|察觉)[^，。！？,\.!\?]{0,4}(?:偏弱|迟钝|很慢|没反应)/,
    /(?:盯着|凝视|一直看|斜眼看)[^，。！？,\.!\?]{0,6}(?:灯光|灯|风扇|旋转|车轮|影子|边缘)/,
    /对(?:疼|痛|声音|环境)[^，。]{0,4}(?:没反应|不敏感|偏弱)/
  ]
}

// 2）补充短词表
const KEYWORDS = {
  S01: ['叫名字', '喊名字', '叫他不理', '呼名'],
  S02: ['主动找我', '主动靠近', '主动邀请', '不爱交流', '不善于交流', '很少互动'],
  S03: ['指给我看', '拿给我看', '拿来分享', '展示给我'],
  S04: ['传球', '滚球', '轮流', '轮替', '一来一回'],
  S05: ['看我的脸', '对视', '眼神接触', '不看人', '不看我'],
  S06: ['顺着指向', '顺着我指', '跟着我看', '指向远处'],
  S07: ['情感分享', '分享快乐', '分享开心', '回头笑'],
  C01: ['招手', '挥手', '摆手', '手势理解', '打招呼'],
  C02: ['表达需要', '配合眼神', '配合表情', '用手示意', '比划'],
  C03: ['假装游戏', '过家家', '喂娃娃', '空杯喝水', '角色扮演'],
  C04: ['同伴兴趣', '小朋友', '别的孩子', '靠近同伴'],
  C05: ['动作模仿', '模仿动作', '跟着做', '学动作'],
  R01: ['摇晃身体', '转圈', '晃手', '甩手', '踮脚'],
  R02: ['排成一排', '排列物品', '转车轮', '反复敲', '重复玩法'],
  R03: ['重复话语', '固定台词', '鹦鹉学舌', '反复说同一句'],
  R04: ['小变化', '换杯子', '变化就哭', '不适应变化'],
  R05: ['固定常规', '固定顺序', '转换困难', '不肯换活动'],
  R06: ['抱着不放', '离不开', '强烈依恋', '不肯放下'],
  R07: ['兴趣转换', '兴趣狭窄', '只玩一种', '难以转向'],
  R08: ['捂耳朵', '吸尘器', '吹风机', '声音敏感', '衣物标签', '触感'],
  R09: ['发呆', '走神', '盯灯光', '看风扇', '看旋转', '斜眼看', '反应偏弱']
}

const DIMENSION_KEYWORDS = {
  D1: ['叫名字', '名字', '呼名', '共同注意', '分享', '轮替', '轮流', '眼神', '看我', '互动', '交流', '沟通', '不理'],
  D2: ['手势', '招手', '挥手', '表达', '假装', '过家家', '小朋友', '同伴', '模仿'],
  D3: ['重复', '反复', '转圈', '排列', '台词', '变化', '常规', '转换', '依恋', '声音', '触感', '灯光', '发呆', '感觉']
}

const SCENE_WORDS = [
  { scene: '幼儿园', words: ['幼儿园', '老师', '班里', '托班'] },
  { scene: '医院', words: ['医院', '诊室', '候诊', '医生', '打针'] },
  { scene: '户外', words: ['公园', '小区', '楼下', '户外', '游乐场', '商场', '超市'] },
  { scene: '家庭', words: ['家', '客厅', '卧室', '家里', '沙发上', '地垫', '吃饭', '饭桌'] }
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
  const key = String(id || '').trim().toUpperCase()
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
  const repetition = /反复|一直|又.*放回|好几次|很多次|三次|两次|每次|连续|经常|总是/.test(raw)
    ? '描述里提到多次或反复出现'
    : '描述里未说明具体频次'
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

// 去除互为子串的重复依据，保留更完整的一段原话
function mergeHits(hits) {
  const unique = []
  ;(hits || []).forEach((h) => {
    const t = String(h || '').trim()
    if (!t || unique.indexOf(t) >= 0) return
    unique.push(t)
  })
  return unique.filter((a) => !unique.some((b) => b !== a && b.indexOf(a) >= 0))
}

function scoreIndicator(indicator, content, model) {
  const hits = []
  let score = 0

  // 1. 灵活正则匹配（支持家长自然口语）
  const patterns = PATTERNS[indicator.id] || []
  patterns.forEach((reg) => {
    const m = content.match(reg)
    if (m && m[0]) {
      hits.push(m[0])
      score += 6
    }
  })

  // 2. 关键词匹配
  const keywords = KEYWORDS[indicator.id] || []
  keywords.forEach((kw) => {
    if (kw && content.indexOf(kw) >= 0) {
      hits.push(kw)
      score += Math.max(3, kw.length)
    }
  })

  // 3. 观察项标题直出
  const title = indicator.title.replace(/[：:]/g, '')
  if (title && content.indexOf(title) >= 0) {
    hits.push(title)
    score += 8
  }

  // 4. 大模型语义加权（不再被本地零命中拦截）
  if (model) {
    if (model.behaviorId && model.behaviorId === indicator.id) {
      score += 12
      hits.push('AI语义匹配')
    }
    const modelText = [model.indicatorName || '', model.note || ''].join(' ').trim()
    if (modelText) {
      if (model.indicatorName && (model.indicatorName.indexOf(title) >= 0 || title.indexOf(model.indicatorName) >= 0)) {
        score += 10
        hits.push('AI归类：' + model.indicatorName)
      } else {
        patterns.forEach((reg) => {
          const m = modelText.match(reg)
          if (m && m[0]) {
            score += 6
            hits.push('AI提取：' + m[0])
          }
        })
      }
    }
    if (score > 0 && model.dimensionId && indicator.moduleId === model.dimensionId) {
      score += 3
    }
  }

  return { score: score, hits: mergeHits(hits) }
}

function dimensionFallback(text) {
  const content = String(text || '')
  let best = ''
  let bestScore = 0
  let bestHits = []
  Object.keys(DIMENSION_KEYWORDS).forEach((id) => {
    const keywords = DIMENSION_KEYWORDS[id]
    let score = 0
    const hits = []
    keywords.forEach((kw) => {
      if (kw && content.indexOf(kw) >= 0) {
        score += Math.max(2, kw.length)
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
  return { dimensionId: best, score: bestScore, hits: mergeHits(bestHits) }
}

function confidenceOf(score, fromModel) {
  const base = 48 + Math.min(score, 16) * 2.5 + (fromModel ? 8 : 0)
  return Math.max(45, Math.min(95, Math.round(base)))
}

function confidenceLabel(value) {
  if (value >= 75) return '较高'
  if (value >= 58) return '中等'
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
    evidence: (hits || []).slice(0, 3).join('、'),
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
  const behaviorId = String(obj.behaviorId || obj.indicatorId || obj.itemId || '').trim().toUpperCase()
  const dim = normalizeDim(obj.dimensionId, behaviorId)
  const name = String(obj.indicatorName || obj.behaviorName || '').trim().slice(0, 30)
  if (!dim && !name && !behaviorId) return null
  return {
    behaviorId: getIndicator(behaviorId) ? behaviorId : '',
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
    // 对全部 21 题联合评分（自然口语正则 + 关键词 + 大模型语义）
    const candidates = []
    INDICATORS.forEach((indicator) => {
      const res = scoreIndicator(indicator, raw, model)
      if (res.score >= 3) {
        candidates.push({
          indicator: indicator,
          score: res.score,
          hits: res.hits
        })
      }
    })
    candidates.sort((a, b) => b.score - a.score)

    // 最多返回前 3 个明确命中的观察项（例如一句话里同时包含呼名 + 交流 + 发呆）
    const topList = candidates.slice(0, 3)
    const results = []
    topList.forEach((item) => {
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