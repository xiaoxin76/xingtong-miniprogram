// 星瞳小助手 · 前端唯一模型调用入口
//
// 链路：页面/助手组件 → ai-client → 云函数 ai-chat → 模型服务
// - 云函数未部署或未配置时，自动回落第一阶段的原生云开发模型，保证可用；
// - 流式体验：云函数聚合返回后，由前端逐字展示（避免云函数无法 SSE 的限制）；
// - 所有记录类上下文都由调用方按 behavior-data / behavior-stats 生成，且必须授权。

const assistantAI = require('./assistant-ai.js')
const aiConsent = require('./ai-consent.js')

const CLOUD_FUNCTION = 'ai-chat'
const DEFAULT_TIMEOUT = 25000
const DUPLICATE_WINDOW = 2500
const MAX_QUESTION = 500
const MAX_HISTORY = 8

let lastAsk = { question: '', at: 0 }

function getAppSafe() {
  try {
    return typeof getApp === 'function' ? getApp() : null
  } catch (e) {
    return null
  }
}

function isProxyEnabled() {
  if (typeof wx === 'undefined' || !wx.cloud || typeof wx.cloud.callFunction !== 'function') {
    return false
  }
  const app = getAppSafe()
  if (app && app.globalData && app.globalData.ai && app.globalData.ai.proxyEnabled === false) {
    return false
  }
  return true
}

// 云端记录开启时，让服务端自己校验儿童归属并统计，避免前端参数被篡改
function resolveContextMode(explicit) {
  if (explicit) return explicit
  const app = getAppSafe()
  if (app && app.globalData && app.globalData.recordCloudEnabled === true) return 'server'
  return 'client-summary'
}

function safeText(value, max) {
  return String(value === undefined || value === null ? '' : value).slice(0, max || 200)
}

function sanitizeStats(stats) {
  if (!stats || typeof stats !== 'object') return null
  const byCategory = (Array.isArray(stats.byCategory) ? stats.byCategory.slice(0, 4) : []).map((item) => ({
    id: safeText(item.id, 2),
    name: safeText(item.name, 20),
    count: Number(item.count) || 0
  }))
  return {
    range: safeText(stats.range, 10),
    total: Number(stats.total) || 0,
    totalCount: Number(stats.totalCount) || 0,
    observedCount: Number(stats.observedCount) || 0,
    observedRate: Number(stats.observedRate) || 0,
    activeDays: Number(stats.activeDays) || 0,
    sampleEnough: stats.sampleEnough === true,
    lastRecordText: safeText(stats.lastRecordText, 20),
    byCategory: byCategory
  }
}

// 记录明细：带上时间与家长填写的观察描述（截断 60 字），模型才能针对记录内容回答
function sanitizeRecords(records) {
  if (!Array.isArray(records)) return []
  return records.slice(0, 20).map((item) => ({
    category: safeText(item.category, 20),
    indicatorName: safeText(item.indicatorName, 20),
    scene: safeText(item.scene, 10),
    date: safeText(item.date, 10),
    time: safeText(item.time, 5),
    count: Number(item.count) || 0,
    duration: Number(item.duration) || 0,
    status: safeText(item.status, 20),
    note: safeText(item.note, 60)
  }))
}

function sanitizeRetrieval(articles) {
  if (!Array.isArray(articles)) return []
  return articles.slice(0, 3).map((item) => ({
    id: safeText(item.id, 64),
    title: safeText(item.title, 60),
    summary: safeText(item.summary, 160),
    excerpt: safeText(item.excerpt, 300)
  })).filter((item) => !!item.title)
}

function callFunction(payload, timeout) {
  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      const err = new Error('请求超时')
      err.code = 'TIMEOUT'
      reject(err)
    }, timeout || DEFAULT_TIMEOUT)

    wx.cloud.callFunction({
      name: CLOUD_FUNCTION,
      data: payload
    }).then((res) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(res && res.result)
    }).catch((err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const error = new Error((err && (err.errMsg || err.message)) || '云函数调用失败')
      error.code = 'INVOKE_FAILED'
      reject(error)
    })
  })
}

// 逐字展示：约 1.2~2 秒展示完一段回答
function reveal(text, onDelta) {
  const content = String(text || '')
  if (!onDelta || !content) return Promise.resolve(content)
  return new Promise((resolve) => {
    const total = content.length
    const step = Math.max(2, Math.ceil(total / 50))
    let index = 0
    const timer = setInterval(() => {
      index = Math.min(total, index + step)
      onDelta(content.slice(0, index))
      if (index >= total) {
        clearInterval(timer)
        resolve(content)
      }
    }, 24)
  })
}

function describeError(code) {
  const map = {
    NO_AUTH: '登录状态异常，请重新进入小程序后再试。',
    CONSENT_REQUIRED: '需要先授权使用行为记录，才能结合记录回答。',
    RATE_LIMITED_MINUTE: '提问太快了，请稍等一会儿再试。',
    RATE_LIMITED_DAY: '今天的提问次数已达上限，明天再来吧。',
    QUESTION_TOO_LONG: '问题有点长，请精简到 500 字以内。',
    EMPTY_QUESTION: '问题不能为空。',
    TIMEOUT: '回答超时了，可以点「重试」再问一次。',
    NOT_CONFIGURED: 'AI 服务尚未配置，暂时无法回答。',
    UPSTREAM_BUSY: '模型服务繁忙，稍后再试一次。',
    UPSTREAM_ERROR: '模型服务暂时不可用，可以点「重试」。',
    NETWORK_ERROR: '网络似乎不稳定，请检查网络后重试。',
    DUPLICATE: '刚刚已经问过同样的问题，请稍等。',
    NATIVE_ERROR: '回答失败，请检查网络或稍后重试。'
  }
  return map[code] || '暂时无法回答，请稍后重试。'
}

function pickArticles(retrieval, ids) {
  const list = Array.isArray(retrieval) ? retrieval : []
  if (!ids || !ids.length) return []
  return list.filter((item) => ids.indexOf(item.id) >= 0)
}

const NATIVE_DRAFT_SYSTEM = [
  '你是行为观察归类助手。请将家长描述对应到 21 项观察条目之一（D1: S01呼名反应/S02主动互动/S03主动共同注意/S04沟通轮替/S05互动中看向对方/S06响应共同注意/S07情感分享；D2: C01手势理解/C02沟通信号配合/C03假装游戏/C04同伴兴趣/C05动作模仿；D3: R01重复身体动作/R02重复物体玩法/R03重复话语/R04对小变化的反应/R05固定常规与转换/R06对特定物品的依恋/R07兴趣转换/R08感觉刺激下的反应/R09对日常线索的反应）。',
  '若仅涉及生病/头疼/发烧等身体不适或无关内容，behaviorId 与 dimensionId 留空并在 missing 说明无需归类。',
  '只输出纯 JSON：{"behaviorId":"","dimensionId":"","indicatorName":"","scene":"","count":1,"note":"","missing":""}'
].join('\n')

function fallbackNative(options) {
  const opts = options || {}
  const isDraft = opts.task === 'draft'
  const rawText = isDraft ? (opts.userPrompt || opts.question || '') : (opts.question || '')
  const system = opts.system || (isDraft ? NATIVE_DRAFT_SYSTEM : assistantAI.buildSystemPrompt({
    scene: opts.scene,
    childName: '孩子',
    ageText: opts.ageText || '',
    summary: opts.summary || '暂无可用记录。',
    records: opts.records || []
  }))
  const history = isDraft ? [] : (opts.history || []).slice(-MAX_HISTORY)
  const quote = isDraft ? '' : safeText(opts.quote, 200)
  const user = quote ? '（家长引用了这段话：' + quote + '）\n' + rawText : rawText
  return assistantAI.streamChat({
    system: system,
    history: history,
    user: user,
    onChunk: isDraft ? null : opts.onDelta
  }).then((answer) => ({
    ok: true,
    code: '',
    answer: (answer || '').trim(),
    articles: [],
    usage: null,
    source: 'native'
  })).catch((err) => ({
    ok: false,
    code: 'NATIVE_ERROR',
    message: describeError('NATIVE_ERROR'),
    error: err
  }))
}
/**
 * @param {Object} options
 * @param {string} options.scene 页面场景
 * @param {string} options.question 用户问题
 * @param {Array} options.history [{role, content}]
 * @param {boolean} options.consent 是否允许使用行为记录
 * @param {string} options.childId
 * @param {string} options.ageText 年龄段
 * @param {Object} options.stats 第二阶段统计
 * @param {Array} options.records 记录明细（不含备注）
 * @param {Array} options.retrieval 站内科普检索结果
 * @param {string} options.quote 家长长按引用的原话（只作本轮上下文，不参与问题分类）
 * @param {Function} options.onDelta 逐字回调
 * @param {string} options.task 'chat' | 'draft'
 * @param {string} options.userPrompt draft 任务的原始描述
 * @returns {Promise<{ok:boolean, answer?:string, articles?:Array, code?:string, message?:string, source?:string}>}
 */
async function chat(options) {
  const opts = options || {}
  const task = opts.task === 'draft' ? 'draft' : 'chat'
  const question = String(task === 'draft' ? (opts.userPrompt || opts.question) : opts.question || '').trim()

  if (!question) {
    return { ok: false, code: 'EMPTY_QUESTION', message: describeError('EMPTY_QUESTION') }
  }
  if (task === 'chat' && question.length > MAX_QUESTION) {
    return { ok: false, code: 'QUESTION_TOO_LONG', message: describeError('QUESTION_TOO_LONG') }
  }

  const now = Date.now()
  if (task === 'chat' && question === lastAsk.question && now - lastAsk.at < DUPLICATE_WINDOW) {
    return { ok: false, code: 'DUPLICATE', message: describeError('DUPLICATE') }
  }
  lastAsk = { question: question, at: now }

  const consent = opts.consent === undefined ? aiConsent.isGranted() : opts.consent === true
  const retrieval = sanitizeRetrieval(opts.retrieval)

  const payload = {
    action: 'chat',
    task: task,
    scene: safeText(opts.scene, 20),
    question: question,
    history: (Array.isArray(opts.history) ? opts.history.slice(-MAX_HISTORY) : []).map((item) => ({
      role: item.role === 'assistant' || item.role === 'ai' ? 'assistant' : 'user',
      content: safeText(item.content, 800)
    })),
    consent: task === 'draft' ? false : consent,
    childId: consent ? safeText(opts.childId, 64) : '',
    ageText: consent ? safeText(opts.ageText, 20) : '',
    contextMode: resolveContextMode(opts.contextMode),
    range: safeText(opts.range, 10),
    stats: consent ? sanitizeStats(opts.stats) : null,
    records: consent ? sanitizeRecords(opts.records) : [],
    retrieval: retrieval,
    // 家长长按引用的原话，只作为本轮上下文，不参与问题分类
    quote: safeText(opts.quote, 200),
    userPrompt: task === 'draft' ? safeText(opts.userPrompt, 1200) : ''
  }

  if (!isProxyEnabled()) {
    return fallbackNative(opts)
  }

  let result = null
  try {
    result = await callFunction(payload, opts.timeout)
  } catch (err) {
    const code = (err && err.code) || 'NETWORK_ERROR'
    if (code === 'TIMEOUT') {
      return { ok: false, code: 'TIMEOUT', message: describeError('TIMEOUT') }
    }
    // 云函数未部署、无权限等：回落到原生模型，保证旧功能可用
    return fallbackNative(opts)
  }

  if (!result) {
    return fallbackNative(opts)
  }

  if (!result.ok) {
    const code = result.code || 'UPSTREAM_ERROR'
    if (code === 'NOT_CONFIGURED') {
      return fallbackNative(opts)
    }
    return {
      ok: false,
      code: code,
      message: result.message || describeError(code),
      retryable: code !== 'RATE_LIMITED_DAY' && code !== 'QUESTION_TOO_LONG'
    }
  }

  const data = result.data || {}
  const answer = String(data.answer || '').trim()
  if (!answer) {
    return { ok: false, code: 'UPSTREAM_ERROR', message: describeError('UPSTREAM_ERROR'), retryable: true }
  }

  if (task === 'chat' && opts.onDelta) {
    await reveal(answer, opts.onDelta)
  }

  return {
    ok: true,
    code: '',
    answer: answer,
    articles: pickArticles(retrieval, data.articleIds),
    usage: data.usage || null,
    source: 'proxy',
    mode: data.mode || '',
    medical: data.medical === true,
    consentUsed: data.consentUsed === true,
    contextStripped: data.contextStripped === true
  }
}

module.exports = {
  CLOUD_FUNCTION: CLOUD_FUNCTION,
  MAX_QUESTION: MAX_QUESTION,
  MAX_HISTORY: MAX_HISTORY,
  isProxyEnabled: isProxyEnabled,
  describeError: describeError,
  sanitizeStats: sanitizeStats,
  sanitizeRecords: sanitizeRecords,
  sanitizeRetrieval: sanitizeRetrieval,
  reveal: reveal,
  chat: chat
}
