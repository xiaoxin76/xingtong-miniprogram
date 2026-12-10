// 统一行为数据读取层
// 兼容：1）新版 16—72 月龄 21+5 行为观察量表（D1 / D2 / D3 / AUX）；
//      2）快速记录（AI 自然语言识别）；
//      3）历史 01~04 分类记录（无损映射至 D1 / D2 / D3）。

const scaleConfig = require('./scale-config.js')

const STORAGE_KEY = 'xingTongBehaviorRecords'
const CLOUD_FUNCTION = 'behavior'

const RANGES = {
  day: { key: 'day', days: 1, label: '今天', text: '今天' },
  week: { key: 'week', days: 7, label: '最近 7 天', text: '最近 7 天' },
  month: { key: 'month', days: 30, label: '近一个月', text: '近一个月' },
  year: { key: 'year', days: 365, label: '最近 1 年', text: '最近 1 年' },
  all: { key: 'all', days: 0, label: '全部', text: '全部时间' }
}

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function toDateKey(value) {
  const d = value instanceof Date ? value : new Date(parseTime(value))
  if (!d || isNaN(d.getTime())) return ''
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

// iOS 对 "YYYY-MM-DD HH:mm" 解析不稳定：先按原样解析，失败再统一转斜杠
function parseTime(value) {
  if (value === undefined || value === null || value === '') return NaN
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const raw = String(value).trim()
  if (!raw) return NaN
  const direct = new Date(raw).getTime()
  if (!isNaN(direct)) return direct
  return new Date(raw.replace(/-/g, '/')).getTime()
}

function toIso(value) {
  const t = parseTime(value)
  if (isNaN(t)) return ''
  return new Date(t).toISOString()
}

function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

function getAppSafe() {
  try {
    return typeof getApp === 'function' ? getApp() : null
  } catch (e) {
    return null
  }
}

function getRangeConfig(range) {
  return RANGES[range] || RANGES.month
}

// 计算儿童当前（或某时间点）的实足月龄
function calcAgeMonths(birthday, atTime) {
  if (!birthday) return null
  const birthMs = parseTime(birthday)
  if (isNaN(birthMs)) return null
  const ref = atTime ? new Date(parseTime(atTime)) : new Date()
  if (isNaN(ref.getTime())) return null
  const birth = new Date(birthMs)
  let months = (ref.getFullYear() - birth.getFullYear()) * 12 + (ref.getMonth() - birth.getMonth())
  if (ref.getDate() < birth.getDate()) months -= 1
  return months >= 0 ? months : 0
}

function normalizeDimensionId(record) {
  const raw = String(
    record.dimensionId || record.dimension_id ||
    record.moduleId || record.module_id ||
    record.categoryId || record.category_id || ''
  )
  const indicatorId = record.indicatorId || record.indicator_id || record.itemId || record.item_id || ''
  return scaleConfig.mapDimensionId(raw, indicatorId)
}

function normalizeScore(record) {
  if (record.score === 0 || record.score === 1 || record.score === 2) {
    return record.score
  }
  const s = record.recordStatus || record.record_status || record.status || ''
  if (s === 'SCORE_0') return 0
  if (s === 'SCORE_1') return 1
  if (s === 'SCORE_2') return 2
  return null
}

function normalizeNa(record) {
  const raw = record.naCode || record.na_code || record.recordStatus || record.record_status || record.status || ''
  return scaleConfig.normalizeNaCode(raw)
}

function normalizeRecord(record) {
  if (!record || typeof record !== 'object') return null
  const childId = String(record.childId || record.child_id || '')
  const rawId = String(record.id || record._id || '')
  if (!childId && !rawId) return null

  const occurredAt = toIso(
    record.occurredAt || record.occurred_at || record.createdAt || record.created_at
  )
  const indicatorId = record.indicatorId || record.indicator_id || record.itemId || record.item_id || ''
  const fallbackId = 'auto_' + childId + '_' + occurredAt + '_' +
    String(indicatorId || record.indicatorName || '')
  const count = Number(record.count)
  const score = normalizeScore(record)
  const naCode = normalizeNa(record)
  const dimensionId = normalizeDimensionId(record)

  return {
    id: rawId || fallbackId,
    childId: childId,
    indicatorId: indicatorId,
    indicatorName: record.indicatorName || record.indicator_name || '未命名行为',
    dimensionId: dimensionId,
    occurredAt: occurredAt,
    count: count > 0 ? count : 1,
    duration: Number(record.duration) || 0,
    scene: record.scene || '',
    note: record.note || '',
    source: record.source || record.sourceType || record.source_type || '',
    status: record.recordStatus || record.record_status || record.status || 'OBSERVED',
    // 量表与规则扩展字段
    entryMode: record.entryMode || (score !== null || naCode ? 'scale' : (dimensionId === 'AUX' ? 'aux' : 'quick')),
    scaleVersion: record.scaleVersion || record.scale_version || '',
    score: score,
    scoreLabel: record.scoreLabel || record.observationResultLabel || '',
    naCode: naCode,
    naReason: record.naReason || record.reason || '',
    promptMethod: record.promptMethod || '',
    subFieldKey: record.subFieldKey || '',
    subFieldNote: record.subFieldNote || '',
    auxStatus: record.auxStatus || '',
    auxContexts: Array.isArray(record.auxContexts) ? record.auxContexts : [],
    auxMeta: record.auxMeta || '',
    ageMonths: record.ageMonths !== undefined && record.ageMonths !== null ? Number(record.ageMonths) : null,
    createdAt: toIso(record.createdAt || record.created_at)
  }
}

// 业务指纹：即使云端与本机 id 不同，同一条记录也只统计一次
function recordFingerprint(record) {
  return [
    record.childId,
    record.occurredAt,
    record.indicatorId || record.indicatorName,
    record.score !== null ? record.score : record.status,
    record.count
  ].join('|')
}

function sortRecords(list) {
  return list.slice().sort((a, b) => {
    const ta = parseTime(a.occurredAt)
    const tb = parseTime(b.occurredAt)
    if (isNaN(ta) || isNaN(tb)) return 0
    return tb - ta
  })
}

function mergeRecords(list) {
  const seenId = {}
  const seenFp = {}
  const out = []
  ;(list || []).forEach((raw) => {
    const record = normalizeRecord(raw)
    if (!record) return
    if (record.id && seenId[record.id]) return
    const fp = recordFingerprint(record)
    if (seenFp[fp]) return
    if (record.id) seenId[record.id] = true
    seenFp[fp] = true
    out.push(record)
  })
  return sortRecords(out)
}

function readAppRecords() {
  const app = getAppSafe()
  const list = app && app.globalData && app.globalData.records
  return Array.isArray(list) ? list.slice() : []
}

function readStoredRecords() {
  try {
    const value = wx.getStorageSync(STORAGE_KEY)
    return Array.isArray(value) ? value : []
  } catch (e) {
    return []
  }
}

function getAuthorizedChildren() {
  const app = getAppSafe()
  const list = (app && app.globalData && app.globalData.children) || []
  return list.filter((child) => child && child.id)
}

function getCurrentChild() {
  const app = getAppSafe()
  const child = app && typeof app.getCurrentChild === 'function' ? app.getCurrentChild() : null
  if (child && child.id) return child
  const children = getAuthorizedChildren()
  return children[0] || null
}

function isChildAuthorized(childId) {
  if (!childId) return false
  return getAuthorizedChildren().some((child) => child.id === childId)
}

function rangeStartKey(range) {
  const cfg = getRangeConfig(range)
  if (!cfg.days) return ''
  const start = startOfDay(new Date())
  start.setDate(start.getDate() - (cfg.days - 1))
  return toDateKey(start)
}

function filterByRange(records, range) {
  const cfg = getRangeConfig(range)
  if (cfg.key === 'all') return sortRecords(records || [])
  const startKey = rangeStartKey(cfg.key)
  return sortRecords(records || []).filter((record) => {
    const key = toDateKey(record.occurredAt)
    return !!key && key >= startKey
  })
}

function filterByChild(records, childId) {
  if (!childId) return []
  return (records || []).filter((record) => record.childId === childId)
}

function listLocalRecords(options) {
  const opts = options || {}
  const children = getAuthorizedChildren()
  if (!children.length) {
    return { ok: false, code: 'NO_CHILD', child: null, records: [], allRecords: [], source: 'local' }
  }
  const child = opts.childId
    ? children.filter((item) => item.id === opts.childId)[0]
    : getCurrentChild()
  if (!child) {
    return { ok: false, code: 'UNAUTHORIZED', child: null, records: [], allRecords: [], source: 'local' }
  }

  const merged = mergeRecords(readAppRecords().concat(readStoredRecords()))
  const allRecords = filterByChild(merged, child.id)
  return {
    ok: true,
    code: '',
    child: child,
    allRecords: allRecords,
    records: filterByRange(allRecords, opts.range || 'all'),
    source: 'local'
  }
}

function isCloudAvailable() {
  if (typeof wx === 'undefined' || !wx.cloud || typeof wx.cloud.callFunction !== 'function') {
    return false
  }
  const app = getAppSafe()
  if (!app || !app.globalData) return false
  if (!app.globalData.cloudReady) return false
  return app.globalData.recordCloudEnabled === true
}

function fetchCloudRecords(options) {
  const opts = options || {}
  if (!isCloudAvailable()) {
    return Promise.resolve({ ok: false, code: 'CLOUD_UNAVAILABLE', records: [] })
  }
  if (!isChildAuthorized(opts.childId)) {
    return Promise.resolve({ ok: false, code: 'UNAUTHORIZED', records: [] })
  }
  return wx.cloud
    .callFunction({
      name: CLOUD_FUNCTION,
      data: {
        action: 'listRecords',
        childId: opts.childId,
        range: opts.range || 'all'
      }
    })
    .then((res) => {
      const result = res && res.result
      if (!result || !result.ok) {
        return { ok: false, code: (result && result.code) || 'CLOUD_ERROR', records: [] }
      }
      const list = mergeRecords(result.data || []).filter(
        (record) => record.childId === opts.childId
      )
      return { ok: true, code: '', records: list }
    })
    .catch((err) => ({
      ok: false,
      code: 'NETWORK_ERROR',
      records: [],
      error: (err && (err.errMsg || err.message)) || '网络异常'
    }))
}

function loadRecords(options) {
  const local = listLocalRecords(options)
  if (!local.ok) return Promise.resolve(local)
  return fetchCloudRecords({ childId: local.child.id, range: options && options.range }).then((cloud) => {
    if (!cloud.ok || !cloud.records.length) {
      return Object.assign({}, local, {
        cloudCode: cloud.code || '',
        dataNotice: cloud.code === 'NETWORK_ERROR'
          ? '云端数据暂时读取失败，当前展示本机已有记录。'
          : ''
      })
    }
    const allRecords = mergeRecords(local.allRecords.concat(cloud.records))
    return {
      ok: true,
      code: '',
      child: local.child,
      allRecords: allRecords,
      records: filterByRange(allRecords, (options && options.range) || 'all'),
      source: 'local+cloud',
      cloudCode: '',
      dataNotice: ''
    }
  })
}

module.exports = {
  STORAGE_KEY: STORAGE_KEY,
  RANGES: RANGES,
  pad: pad,
  toDateKey: toDateKey,
  parseTime: parseTime,
  toIso: toIso,
  startOfDay: startOfDay,
  getRangeConfig: getRangeConfig,
  calcAgeMonths: calcAgeMonths,
  normalizeDimensionId: normalizeDimensionId,
  normalizeRecord: normalizeRecord,
  mergeRecords: mergeRecords,
  getAuthorizedChildren: getAuthorizedChildren,
  getCurrentChild: getCurrentChild,
  isChildAuthorized: isChildAuthorized,
  rangeStartKey: rangeStartKey,
  filterByRange: filterByRange,
  filterByChild: filterByChild,
  listLocalRecords: listLocalRecords,
  fetchCloudRecords: fetchCloudRecords,
  loadRecords: loadRecords,
  isCloudAvailable: isCloudAvailable
}