// 统一模型适配层：业务代码只依赖 callModel，不绑定某一家服务商
//
// 支持：
// - openai-compatible：任何 OpenAI 兼容的 /chat/completions 接口
//   （DeepSeek、通义、智谱、Moonshot、自建网关等）
// - mock：本地联调与自动化测试，不发起任何网络请求
//
// 说明：微信云开发原生模型（wx.cloud.extend.AI）只能在客户端调用，
// 因此服务端网关使用 openai-compatible；客户端在网关未配置时会回落到原生模型。

const https = require('https')
const http = require('http')
const { URL } = require('url')

const DEFAULTS = {
  timeout: 15000,
  retry: 1,
  temperature: 0.6,
  maxTokens: 700
}

function readConfig() {
  return {
    provider: (process.env.AI_PROVIDER || 'openai-compatible').trim(),
    baseUrl: (process.env.AI_BASE_URL || '').trim(),
    apiKey: (process.env.AI_API_KEY || '').trim(),
    model: (process.env.AI_MODEL || '').trim(),
    timeout: Number(process.env.AI_TIMEOUT_MS) || DEFAULTS.timeout,
    retry: process.env.AI_MAX_RETRY === undefined ? DEFAULTS.retry : Number(process.env.AI_MAX_RETRY),
    temperature: Number(process.env.AI_TEMPERATURE) || DEFAULTS.temperature,
    maxTokens: Number(process.env.AI_MAX_TOKENS) || DEFAULTS.maxTokens
  }
}

function isConfigured(config) {
  const cfg = config || readConfig()
  if (cfg.provider === 'mock') return true
  return !!(cfg.baseUrl && cfg.apiKey && cfg.model)
}

function normalizeEndpoint(baseUrl) {
  const trimmed = String(baseUrl || '').replace(/\/+$/, '')
  if (/\/chat\/completions$/.test(trimmed)) return trimmed
  return trimmed + '/chat/completions'
}

function requestJson(endpoint, body, headers, timeout) {
  return new Promise((resolve, reject) => {
    let target
    try {
      target = new URL(endpoint)
    } catch (e) {
      reject(Object.assign(new Error('AI_BASE_URL 配置不合法'), { code: 'CONFIG_ERROR' }))
      return
    }
    const transport = target.protocol === 'http:' ? http : https
    const payload = JSON.stringify(body)

    const req = transport.request({
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (target.protocol === 'http:' ? 80 : 443),
      path: target.pathname + target.search,
      method: 'POST',
      headers: Object.assign({
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }, headers || {})
    }, (res) => {
      let raw = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => { raw += chunk })
      res.on('end', () => {
        const status = res.statusCode || 0
        let parsed = null
        try {
          parsed = raw ? JSON.parse(raw) : null
        } catch (e) {
          parsed = null
        }
        if (status < 200 || status >= 300) {
          const err = new Error('模型服务返回 ' + status)
          err.code = status === 429 ? 'UPSTREAM_RATE_LIMITED' : 'UPSTREAM_ERROR'
          err.status = status
          err.retryable = status === 429 || status >= 500
          reject(err)
          return
        }
        if (!parsed) {
          const err = new Error('模型返回内容无法解析')
          err.code = 'UPSTREAM_BAD_RESPONSE'
          err.retryable = true
          reject(err)
          return
        }
        resolve(parsed)
      })
    })

    req.setTimeout(timeout, () => {
      const err = new Error('模型服务响应超时')
      err.code = 'TIMEOUT'
      err.retryable = true
      req.destroy(err)
    })

    req.on('error', (err) => {
      if (err && err.code && err.code !== 'ECONNRESET') {
        err.retryable = err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT' || !err.status
      }
      if (!err.code || typeof err.code !== 'string' || /^E[A-Z]+$/.test(err.code)) {
        err.code = 'NETWORK_ERROR'
        err.retryable = true
      }
      reject(err)
    })

    req.write(payload)
    req.end()
  })
}

function pickAnswer(parsed) {
  if (!parsed) return ''
  if (parsed.choices && parsed.choices[0]) {
    const choice = parsed.choices[0]
    if (choice.message && typeof choice.message.content === 'string') return choice.message.content
    if (typeof choice.text === 'string') return choice.text
  }
  if (typeof parsed.output_text === 'string') return parsed.output_text
  return ''
}

function pickUsage(parsed) {
  const usage = (parsed && parsed.usage) || {}
  return {
    promptTokens: Number(usage.prompt_tokens || usage.input_tokens || 0) || 0,
    completionTokens: Number(usage.completion_tokens || usage.output_tokens || 0) || 0
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * @param {Object} options
 * @param {Array} options.messages [{role, content}]
 * @returns {Promise<{answer:string, usage:Object, model:string, provider:string, attempts:number}>}
 */
async function callModel(options) {
  const opts = options || {}
  const config = opts.config || readConfig()
  if (!isConfigured(config)) {
    const err = new Error('AI_NOT_CONFIGURED')
    err.code = 'NOT_CONFIGURED'
    throw err
  }

  if (config.provider === 'mock') {
    const lastUser = (opts.messages || []).filter((m) => m.role === 'user').pop()
    const question = lastUser ? String(lastUser.content || '').slice(0, 60) : ''
    return {
      answer: '（模拟模式）已收到问题：' + question + '\n' + '本内容仅为居家观察辅助参考，不能替代专业评估。',
      usage: { promptTokens: 0, completionTokens: 0 },
      model: 'mock',
      provider: 'mock',
      attempts: 1
    }
  }

  const endpoint = normalizeEndpoint(config.baseUrl)
  const body = {
    model: config.model,
    messages: opts.messages || [],
    temperature: config.temperature,
    max_tokens: config.maxTokens,
    stream: false
  }
  const headers = { Authorization: 'Bearer ' + config.apiKey }

  let lastError = null
  const maxAttempts = Math.max(1, Math.min(config.retry + 1, 3))
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const parsed = await requestJson(endpoint, body, headers, config.timeout)
      const answer = pickAnswer(parsed)
      if (!answer) {
        const err = new Error('模型返回为空')
        err.code = 'UPSTREAM_EMPTY'
        err.retryable = true
        throw err
      }
      return {
        answer: answer,
        usage: pickUsage(parsed),
        model: config.model,
        provider: config.provider,
        attempts: attempt
      }
    } catch (err) {
      lastError = err
      const retryable = err && err.retryable !== false
      if (!retryable || attempt >= maxAttempts) break
      await wait(300 * attempt)
    }
  }

  const finalErr = new Error((lastError && lastError.message) || '模型调用失败')
  finalErr.code = (lastError && lastError.code) || 'UPSTREAM_ERROR'
  throw finalErr
}

module.exports = {
  DEFAULTS: DEFAULTS,
  readConfig: readConfig,
  isConfigured: isConfigured,
  callModel: callModel,
  normalizeEndpoint: normalizeEndpoint
}
