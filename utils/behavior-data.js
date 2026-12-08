// 第二阶段：统一行为数据读取层
//
// 设计原则：
// 1) 只读：这里不新增、不修改、不删除任何行为记录，写入仍由 app.js 的
//    addRecord / updateRecord / deleteRecord 负责；
// 2) 按儿童隔离：所有查询都必须落到某一个 childId，且该儿童必须在当前
//    账号已授权的档案列表内，绝不跨儿童合并数据；
// 3) 多源统一：内存（app.globalData.records）+ 本机缓存
//    （wx 本地存储）+ 云端（云函数 behavior，只读）统一成同一种记录结构；
// 4) 合并去重：按 id 与业务指纹去重，保证同一条记录不会重复计数。

const STORAGE_KEY = 'xingTongBehaviorRecords'
const CLOUD_FUNCTION = 'behavior'

const RANGES = {
  day: { key: 'day', days: 1, label: '今天', text: '今天' },
  week: { key: 'week', days: 7, label: '最近 7 天', text: '最近 7 天' },
  month: { key: 'month', days: 30, label: '最近 30 天', text: '最近 30 天' },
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
  return RANGES[range] || RANGES.week
}

function normalizeDimensionId(record) {
  const raw = String(
    record.dimensionId || record.dimension_id ||
    record.moduleId || record.module_id ||
    record.categoryId || record.category_id || ''
  )
  const hit = raw.match(/(\d{1,2})/)
  if (!hit) return ''
  const num = Number(hit[1])
  if (num < 1 || num > 4) return ''
  return num < 10 ? '0' + num : '' + num
}

function normalizeRecord(record) {
  if (!record || typeof record !== 'object') return null
  const childId = String(record.childId || record.child_id || '')
  const rawId = String(record.id || record._id || '')
  if (!childId && !rawId) return null

  const occurredAt = toIso(
    record.occurredAt || record.occurred_at || record.createdAt || record.created_at
  )
  const fallbackId = 'auto_' + childId + '_' + occurredAt + '_' +
    String(record.indicatorId || record.indicator_id || record.indicatorName || '')
  const count = Number(record.count)

  return {
    id: rawId || fallbackId,
    childId: childId,
    indicatorId: record.indicatorId || record.indicator_id || '',
    indicatorName: record.indicatorName || record.indicator_name || '未命名行为',
    dimensionId: normalizeDimensionId(record),
    occurredAt: occurredAt,
    count: count > 0 ? count : 1,
    duration: Number(record.duration) || 0,
    scene: record.scene || '',
    note: record.note || '',
    source: record.source || record.sourceType || record.source_type || '',
    status: record.recordStatus || record.record_status || record.status || 'OBSERVED',
    createdAt: toIso(record.createdAt || record.created_at)
  }
}

// 业务指纹：即使云端与本机 id 不同，同一条记录也只统计一次
function recordFingerprint(record) {
  return [
    record.childId,
    record.occurredAt,
    record.indicatorId || record.indicatorName,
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

// 合并多来源记录：先按 id 去重，再按业务指纹去重；先到者优先，只读不覆盖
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

// 本地读取：内存 + 本机缓存，仅保留当前授权儿童的数据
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
  // 需要先部署云函数 behavior，并在 app.js 中把 recordCloudEnabled 置为 true
  return app.globalData.recordCloudEnabled === true
}

// 云端读取（只读）。任何异常都返回结构化结果，由调用方决定是否提示，不抛错。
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

// 统一入口：先本地，再按需合并云端结果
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
