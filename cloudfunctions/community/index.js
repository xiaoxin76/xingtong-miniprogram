// 云函数：科普圈内容服务
// 提供文章列表、详情、阅读数统计；数据存云数据库 articles 集合
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const COLLECTION = 'articles'
const META_COLLECTION = 'meta'
const META_ID = 'community_schema'

// 字段结构版本：只表示"文章需要的字段是否已补齐"，与阅读量完全无关
// 提升这个数字只会执行「补空字段」，不会覆盖已有内容，也不会清零阅读量
const SCHEMA_VERSION = 4

// 迁移锁有效期（毫秒），超过视为死锁，可被后续请求抢占
const LOCK_TTL = 120000

// 允许用种子补齐的字段：仅在库中缺失或为空字符串时才写入
const FILLABLE_FIELDS = [
  'category', 'tag', 'badge', 'title', 'summary',
  'cover', 'coverMode', 'minutes', 'content',
  'originalUrl', 'sourceName'
]

// 示例文章已全部移除：真实文章由云开发控制台导入，云函数不再内置任何虚构内容，
// 避免删除线上文章后被 seed / 迁移逻辑重新写回。阅读量重置仍走 action: 'resetRead'
const SEED_ARTICLES = []

async function ensureCollection(name) {
  try {
    await db.createCollection(name || COLLECTION)
  } catch (e) {
    // 集合已存在时会报错，忽略
  }
}

async function seedIfEmpty() {
  if (!SEED_ARTICLES.length) return false
  await ensureCollection(COLLECTION)
  const counter = await db.collection(COLLECTION).count()
  if (counter.total > 0) return false
  await Promise.all(SEED_ARTICLES.map((item) => db.collection(COLLECTION).add({
    data: Object.assign({}, item)
  })))
  return true
}

// ---------- 迁移元数据与锁 ----------
async function readMeta() {
  try {
    const res = await db.collection(META_COLLECTION).doc(META_ID).get()
    return res.data || null
  } catch (e) {
    return null
  }
}

async function ensureMetaDoc() {
  await ensureCollection(META_COLLECTION)
  const meta = await readMeta()
  if (meta) return meta
  try {
    await db.collection(META_COLLECTION).add({
      data: { _id: META_ID, schemaVersion: 0, status: 'idle', lockedAt: 0 }
    })
  } catch (e) {
    // 并发下可能已被其他请求创建
  }
  return await readMeta()
}

// 条件更新拿锁：只有锁已过期（或从未加锁）的请求才能写入，
// 保证同一时刻只有一个请求在跑迁移，其余直接跳过
async function acquireLock(currentVersion) {
  const now = Date.now()
  try {
    const res = await db.collection(META_COLLECTION)
      .where({
        _id: META_ID,
        schemaVersion: currentVersion,
        lockedAt: _.lt(now - LOCK_TTL)
      })
      .update({ data: { status: 'running', lockedAt: now } })
    return !!(res && res.stats && res.stats.updated > 0)
  } catch (e) {
    return false
  }
}

async function releaseLock(patch) {
  try {
    await db.collection(META_COLLECTION).doc(META_ID).update({
      data: Object.assign({ status: 'idle', lockedAt: 0 }, patch || {})
    })
  } catch (e) {
    // 释放失败不影响主流程，锁会在 TTL 后自动过期
  }
}

function isEmptyValue(value) {
  if (value === undefined || value === null) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  return false
}

// 只补空字段：库中已有内容一律保留，绝不覆盖
function buildPatch(existing, seed) {
  const patch = {}
  FILLABLE_FIELDS.forEach((key) => {
    if (isEmptyValue(existing[key]) && !isEmptyValue(seed[key])) {
      patch[key] = seed[key]
    }
  })
  return patch
}

async function fetchDoc(id) {
  try {
    const res = await db.collection(COLLECTION).doc(id).get()
    return res.data || null
  } catch (e) {
    return null
  }
}

async function fillMissingFields() {
  let updated = 0
  let created = 0
  for (let i = 0; i < SEED_ARTICLES.length; i++) {
    const seed = SEED_ARTICLES[i]
    const existing = await fetchDoc(seed._id)
    if (!existing) {
      await db.collection(COLLECTION).add({ data: Object.assign({}, seed) })
      created++
      continue
    }
    const patch = buildPatch(existing, seed)
    if (Object.keys(patch).length === 0) continue
    await db.collection(COLLECTION).doc(seed._id).update({ data: patch })
    updated++
  }
  return { updated: updated, created: created }
}

// 结构迁移：失败时不提升版本号，锁自动过期后下次重试
async function ensureSchema() {
  const meta = await ensureMetaDoc()
  if (!meta) return false
  if (meta.schemaVersion >= SCHEMA_VERSION && meta.status !== 'running') return false

  const locked = await acquireLock(meta.schemaVersion)
  if (!locked) return false

  try {
    const result = await fillMissingFields()
    await releaseLock({
      schemaVersion: SCHEMA_VERSION,
      migratedAt: new Date().toISOString(),
      lastError: ''
    })
    return result
  } catch (e) {
    await releaseLock({ lastError: e.message || String(e) })
    return false
  }
}

async function getList(event) {
  await seedIfEmpty()
  await ensureSchema()
  const category = event.category
  const query = category && category !== 'all' ? { category: category } : {}
  const res = await db.collection(COLLECTION)
    .where(query)
    .orderBy('readCount', 'desc')
    .limit(50)
    .get()
  return res.data
}

async function getDetail(event) {
  if (!event.id) return null
  await seedIfEmpty()
  await ensureSchema()
  return await fetchDoc(event.id)
}

async function addRead(event) {
  if (!event.id) return null
  await seedIfEmpty()
  try {
    await db.collection(COLLECTION).doc(event.id).update({ data: { readCount: _.inc(1) } })
    return await fetchDoc(event.id)
  } catch (e) {
    return null
  }
}

// 阅读量重置：只在显式 action: 'resetRead' 时执行
// 不随部署、也不随版本迁移自动运行
async function resetReadCount(event) {
  let ids = event && Array.isArray(event.ids) ? event.ids : []
  if (!ids.length) {
    // 未指定文章时，重置集合内全部文章的阅读数
    const res = await db.collection(COLLECTION).field({ _id: true }).limit(100).get()
    ids = res.data.map((item) => item._id)
  }
  let updated = 0
  for (let i = 0; i < ids.length; i++) {
    try {
      await db.collection(COLLECTION).doc(ids[i]).update({ data: { readCount: 0 } })
      updated++
    } catch (e) {
      // 单条失败不影响其他条目
    }
  }
  return { updated: updated, ids: ids }
}

// 手动补字段：不拿锁、不改版本号，仅补空
async function manualSync() {
  await seedIfEmpty()
  return await fillMissingFields()
}

exports.main = async (event) => {
  const action = event && event.action
  try {
    let data = null
    if (action === 'list') data = await getList(event)
    else if (action === 'detail') data = await getDetail(event)
    else if (action === 'read') data = await addRead(event)
    else if (action === 'seed') data = { seeded: await seedIfEmpty() }
    else if (action === 'sync') data = await manualSync()
    else if (action === 'resetRead') data = await resetReadCount(event)
    else return { ok: false, error: 'unknown action: ' + action }
    return { ok: true, data: data }
  } catch (e) {
    return { ok: false, error: e.message || String(e) }
  }
}
