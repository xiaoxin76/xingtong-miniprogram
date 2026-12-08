// 云函数：ai-chat（星瞳小助手统一模型网关）
//
// 职责：
// 1) OPENID 鉴权、儿童归属校验（服务端模式）；
// 2) 频率与日额度限制（集合 ai_usage，只存计数）；
// 3) 上下文白名单校验与截断（不接收备注、姓名、媒体、openid）；
// 4) 组装系统提示词 + 站内科普资料，调用模型适配层；
// 5) 超时重试、结构化错误码、用量统计。
//
// 模型无任何数据库工具，只能生成文本；检索与统计都在调用前完成。

const cloud = require('wx-server-sdk')
const providers = require('./providers')
const prompt = require('./prompt')
const modes = require('./modes')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const USAGE_COLLECTION = 'ai_usage'
const CHILDREN = 'children'
const RECORDS = 'behavior_records'

const LIMITS = {
  questionChars: Number(process.env.AI_MAX_QUESTION_CHARS) || 500,
  historyMessages: 8,
  historyChars: 800,
  promptChars: Number(process.env.AI_MAX_INPUT_CHARS) || 6000,
  minute: Number(process.env.AI_MINUTE_LIMIT) || 6,
  day: Number(process.env.AI_DAILY_LIMIT) || 60,
  records: 5,
  articles: 3
}

const RANGE_DAYS = { day: 1, week: 7, month: 30, year: 365 }

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function dayKey(date) {
  const d = date || new Date()
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function clampInt(value, max) {
  const num = Number(value)
  if (!isFinite(num) || num < 0) return 0
  return Math.min(Math.round(num), max || 100000)
}

function safeText(value, max) {
  return String(value === undefined || value === null ? '' : value).slice(0, max || 200)
}

function fail(code, message) {
  return { ok: false, code: code, message: message || code, data: null }
}

/* ---------------- 限流与用量（只存计数，不存内容） ---------------- */

async function ensureUsageCollection() {
  try {
    await db.createCollection(USAGE_COLLECTION)
  } catch (e) {
    // 已存在时忽略
  }
}

async function readUsageDoc(id) {
  try {
    const res = await db.collection(USAGE_COLLECTION).doc(id).get()
    return res.data || null
  } catch (e) {
    return null
  }
}

async function checkQuota(openid) {
  await ensureUsageCollection()
  const day = dayKey()
  const id = openid + '_' + day
  let doc = await readUsageDoc(id)
  if (!doc) {
    try {
      await db.collection(USAGE_COLLECTION).add({
        data: {
          _id: id,
          openid: openid,
          day: day,
          dayCount: 0,
          minuteStart: 0,
          minuteCount: 0,
          promptTokens: 0,
          completionTokens: 0,
          createdAt: new Date().toISOString()
        }
      })
    } catch (e) {
      // 并发创建失败时继续按空计数处理
    }
    doc = { dayCount: 0, minuteStart: 0, minuteCount: 0 }
  }

  const now = Date.now()
  const minuteStart = Number(doc.minuteStart) || 0
  const inSameMinute = minuteStart > 0 && now - minuteStart < 60000
  const minuteCount = inSameMinute ? (Number(doc.minuteCount) || 0) : 0

  if (minuteCount >= LIMITS.minute) {
    return { ok: false, code: 'RATE_LIMITED_MINUTE', retryAfter: 60 }
  }
  if ((Number(doc.dayCount) || 0) >= LIMITS.day) {
    return { ok: false, code: 'RATE_LIMITED_DAY', retryAfter: 3600 }
  }
  return {
    ok: true,
    id: id,
    minuteStart: inSameMinute ? minuteStart : now,
    minuteCount: minuteCount
  }
}

async function consumeQuota(quota) {
  if (!quota || !quota.ok) return
  try {
    await db.collection(USAGE_COLLECTION).doc(quota.id).update({
      data: {
        dayCount: _.inc(1),
        minuteStart: quota.minuteStart,
        minuteCount: quota.minuteCount + 1,
        updatedAt: new Date().toISOString()
      }
    })
  } catch (e) {
    // 计数失败不阻断回答
  }
}

async function addTokens(quota, usage) {
  if (!quota || !quota.ok || !usage) return
  const promptTokens = clampInt(usage.promptTokens, 100000)
  const completionTokens = clampInt(usage.completionTokens, 100000)
  if (!promptTokens && !completionTokens) return
  try {
    await db.collection(USAGE_COLLECTION).doc(quota.id).update({
      data: {
        promptTokens: _.inc(promptTokens),
        completionTokens: _.inc(completionTokens)
      }
    })
  } catch (e) {
    // 忽略
  }
}

/* ---------------- 上下文白名单 ---------------- */

function sanitizeStats(raw) {
  if (!raw || typeof raw !== 'object') return null
  const byCategory = (Array.isArray(raw.byCategory) ? raw.byCategory.slice(0, 4) : []).map((item) => ({
    id: safeText(item.id, 2),
    name: safeText(item.name, 20),
    count: clampInt(item.count, 10000)
  }))
  return {
    range: safeText(raw.range, 10),
    total: clampInt(raw.total, 10000),
    totalCount: clampInt(raw.totalCount, 100000),
    observedCount: clampInt(raw.observedCount, 10000),
    observedRate: clampInt(raw.observedRate, 100),
    activeDays: clampInt(raw.activeDays, 3660),
    sampleEnough: raw.sampleEnough === true,
    lastRecordText: safeText(raw.lastRecordText, 20),
    byCategory: byCategory
  }
}

// 只接收行为名称/类别/场景/日期/次数/状态，不接收备注与任何身份字段
function sanitizeRecords(raw) {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, LIMITS.records).map((item) => ({
    category: safeText(item.category, 20),
    indicatorName: safeText(item.indicatorName, 20),
    scene: safeText(item.scene, 10),
    date: safeText(item.date, 10),
    count: clampInt(item.count, 1000),
    status: safeText(item.status, 20)
  }))
}

function sanitizeArticles(raw) {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, LIMITS.articles).map((item) => ({
    id: safeText(item.id, 64),
    title: safeText(item.title, 60),
    summary: safeText(item.summary, 160),
    excerpt: safeText(item.excerpt, 300)
  })).filter((item) => !!item.title)
}

function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return []
  return raw.slice(-LIMITS.historyMessages).map((item) => ({
    role: item && item.role === 'assistant' ? 'assistant' : 'user',
    content: safeText(item && item.content, LIMITS.historyChars)
  })).filter((item) => !!item.content)
}

/* ---------------- 上下文文本 ---------------- */

function buildContextText(options) {
  const opts = options || {}
  const lines = []
  if (opts.contextFailed) {
    lines.push('本轮无法确认记录归属，未提供任何记录数据。禁止描述任何具体记录。')
    return lines.join('\n')
  }
  if (opts.contextStripped) {
    lines.push('家长未授权使用行为记录，本轮没有记录数据。禁止描述任何具体记录。')
    return lines.join('\n')
  }
  const stats = opts.stats
  if (!stats) {
    lines.push('当前没有可用的记录概况。')
  } else if (!stats.total) {
    lines.push('所选时间范围内没有行为记录。不得编造记录。')
  } else {
    const cats = stats.byCategory
      .filter((item) => item.count > 0)
      .map((item) => item.name + ' ' + item.count + ' 条')
      .join('，')
    lines.push('时间范围：' + (stats.range || '最近 7 天'))
    lines.push('记录条数：' + stats.total + ' 条' + (stats.totalCount !== stats.total ? '（合计 ' + stats.totalCount + ' 次行为）' : ''))
    if (cats) lines.push('类别分布：' + cats)
    lines.push('观察到：' + stats.observedCount + '/' + stats.total + ' = ' + stats.observedRate + '%')
    lines.push('覆盖天数：' + stats.activeDays + ' 天')
    if (stats.lastRecordText) lines.push('最近一次记录：' + stats.lastRecordText)
    if (!stats.sampleEnough) lines.push('样本较少：可以做客观说明，但不得做趋势推断。')
  }
  if (opts.records && opts.records.length) {
    lines.push('最近记录明细（仅客观事实）：')
    opts.records.forEach((item, index) => {
      lines.push(
        (index + 1) + '. ' + (item.date || '近期') + '｜' +
        (item.category || '未分类') + '｜' + (item.indicatorName || '未命名行为') +
        (item.scene ? '｜' + item.scene : '') +
        (item.count ? '｜' + item.count + ' 次' : '') +
        (item.status ? '｜' + item.status : '')
      )
    })
  }
  return lines.join('\n')
}

/* ---------------- 服务端上下文（可选，云模式） ---------------- */

function rangeStart(range) {
  const days = RANGE_DAYS[range]
  if (!days) return null
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - (days - 1))
  return d.toISOString()
}

async function loadServerContext(openid, childId, range) {
  try {
    const childRes = await db.collection(CHILDREN)
      .where({ _id: childId, ownerId: openid })
      .limit(1)
      .get()
    if (!childRes.data || !childRes.data.length) return { ok: false, code: 'UNAUTHORIZED_CHILD' }
  } catch (e) {
    return { ok: false, code: 'CONTEXT_UNAVAILABLE' }
  }

  const where = { ownerId: openid, childId: childId }
  const start = rangeStart(range)
  if (start) where.occurredAt = db.command.gte(start)

  try {
    const res = await db.collection(RECORDS)
      .where(where)
      .orderBy('occurredAt', 'desc')
      .limit(200)
      .get()
    const list = res.data || []
    const counts = {}
    let observed = 0
    const days = {}
    list.forEach((item) => {
      const id = String(item.dimensionId || item.moduleId || '')
      if (id) counts[id] = (counts[id] || 0) + 1
      if ((item.recordStatus || 'OBSERVED') === 'OBSERVED') observed++
      const key = String(item.occurredAt || '').slice(0, 10)
      if (key) days[key] = true
    })
    const names = { '01': '社会情感互动', '02': '非语言沟通', '03': '社交关系与互动', '04': '重复行为与感觉反应' }
    return {
      ok: true,
      stats: {
        range: range || 'week',
        total: list.length,
        totalCount: list.reduce((sum, item) => sum + (Number(item.count) || 1), 0),
        observedCount: observed,
        observedRate: list.length ? Math.round((observed / list.length) * 100) : 0,
        activeDays: Object.keys(days).length,
        sampleEnough: list.length >= 5 && Object.keys(days).length >= 2,
        byCategory: Object.keys(names).map((id) => ({ id: id, name: names[id], count: counts[id] || 0 }))
      }
    }
  } catch (e) {
    return { ok: false, code: 'CONTEXT_UNAVAILABLE' }
  }
}

/* ---------------- 主流程 ---------------- */

function normalizeError(err) {
  const code = (err && err.code) || 'UPSTREAM_ERROR'
  if (code === 'TIMEOUT') return fail('TIMEOUT', '模型响应超时，请稍后重试。')
  if (code === 'NOT_CONFIGURED') return fail('NOT_CONFIGURED', 'AI 服务尚未配置。')
  if (code === 'UPSTREAM_RATE_LIMITED') return fail('UPSTREAM_BUSY', '模型服务繁忙，请稍后重试。')
  if (code === 'CONFIG_ERROR') return fail('NOT_CONFIGURED', 'AI 服务配置有误。')
  return fail('UPSTREAM_ERROR', '模型服务暂时不可用，请稍后重试。')
}

async function handleChat(openid, event) {
  const task = event.task === 'draft' ? 'draft' : 'chat'
  const question = safeText(event.question, LIMITS.questionChars + 1).trim()
  if (!question) return fail('EMPTY_QUESTION', '问题不能为空。')
  // 草稿任务携带的是整理指令，长度上限按输入描述计算
  if (task === 'chat' && question.length > LIMITS.questionChars) {
    return fail('QUESTION_TOO_LONG', '问题过长，请精简到 ' + LIMITS.questionChars + ' 字以内。')
  }
  const config = providers.readConfig()
  if (!providers.isConfigured(config)) {
    return fail('NOT_CONFIGURED', 'AI 服务尚未配置。')
  }

  const quota = await checkQuota(openid)
  if (!quota.ok) return fail(quota.code, quota.code === 'RATE_LIMITED_MINUTE' ? '提问太快了，请稍后再试。' : '今日提问次数已达上限。')

  if (task === 'draft') {
    await consumeQuota(quota)
    const messages = [
      { role: 'system', content: prompt.buildDraftSystemPrompt() },
      { role: 'user', content: safeText(event.userPrompt || question, 1200) }
    ]
    try {
      const result = await providers.callModel({ messages: messages, config: config })
      await addTokens(quota, result.usage)
      return {
        ok: true,
        code: '',
        data: {
          answer: result.answer,
          articleIds: [],
          usage: result.usage,
          model: result.model
        }
      }
    } catch (err) {
      return normalizeError(err)
    }
  }

  const consent = event.consent === true
  let stats = consent ? sanitizeStats(event.stats) : null
  let records = consent ? sanitizeRecords(event.records) : []
  const articles = sanitizeArticles(event.retrieval)
  let contextStripped = false
  let contextFailed = false

  if (consent && event.contextMode === 'server' && event.childId) {
    const serverContext = await loadServerContext(openid, String(event.childId).slice(0, 64), safeText(event.range, 10))
    if (serverContext.ok) {
      stats = sanitizeStats(serverContext.stats)
      records = []
    } else {
      stats = null
      records = []
      contextStripped = true
      contextFailed = true
    }
  }

  if (!consent) {
    stats = null
    records = []
    contextStripped = true
  }

  // 问题分类由服务端计算，前端传入的模式只做参考，不参与信任判断
  const modeInfo = modes.classify(question, safeText(event.scene, 20))

  const system = prompt.buildSystemPrompt({
    scene: safeText(event.scene, 20),
    mode: modeInfo.mode,
    medical: modeInfo.medical,
    hasData: !!(stats && stats.total),
    ageText: consent ? safeText(event.ageText, 20) : '',
    consent: consent,
    articles: articles,
    contextStripped: contextStripped,
    contextFailed: contextFailed
  })
  const contextText = buildContextText({
    stats: stats,
    records: records,
    contextStripped: contextStripped,
    contextFailed: contextFailed
  })
  const history = sanitizeHistory(event.history)

  const userContent = [
    '家长问题：' + question,
    '',
    '【可用资料】',
    contextText
  ].join('\n')

  const messages = [{ role: 'system', content: system }]
    .concat(history)
    .concat([{ role: 'user', content: userContent }])

  // 总长度兜底截断：保留系统提示与最后一条用户消息
  let total = messages.reduce((sum, item) => sum + item.content.length, 0)
  while (total > LIMITS.promptChars && messages.length > 2) {
    const removed = messages.splice(1, 1)[0]
    total -= removed.content.length
  }

  await consumeQuota(quota)

  try {
    const result = await providers.callModel({ messages: messages, config: config })
    await addTokens(quota, result.usage)
    return {
      ok: true,
      code: '',
      data: {
        answer: result.answer,
        articleIds: articles.map((item) => item.id),
        usage: result.usage,
        model: result.model,
        mode: modeInfo.medical ? 'medical' : modeInfo.mode,
        medical: modeInfo.medical,
        consentUsed: consent,
        contextStripped: contextStripped
      }
    }
  } catch (err) {
    return normalizeError(err)
  }
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID
  if (!openid) return fail('NO_AUTH', '未获取到用户身份。')

  const action = (event && event.action) || 'chat'
  try {
    if (action === 'chat') return await handleChat(openid, event || {})
    if (action === 'usage') {
      const quota = await checkQuota(openid)
      return {
        ok: true,
        code: '',
        data: {
          minuteLimit: LIMITS.minute,
          dayLimit: LIMITS.day,
          rateLimited: !quota.ok,
          code: quota.ok ? '' : quota.code
        }
      }
    }
    return fail('UNKNOWN_ACTION', '未知操作。')
  } catch (e) {
    return fail('SERVER_ERROR', '服务暂时不可用，请稍后重试。')
  }
}
