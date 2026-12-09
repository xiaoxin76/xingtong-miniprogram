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

function swapCoverExt(fileId) {
  const raw = String(fileId || '')
  if (/\.webp$/i.test(raw)) return raw.replace(/\.webp$/i, '.jpg')
  if (/\.jpg$/i.test(raw)) return raw.replace(/\.jpg$/i, '.webp')
  return ''
}

// 服务端把文章的 cloud:// 封面换成临时 HTTPS 链接（不受前端存储权限限制，且自动兼容 .jpg / .webp）
async function resolveArticleCovers(articles) {
  const list = Array.isArray(articles) ? articles : []
  if (!list.length) return list

  const fileIds = []
  list.forEach((item) => {
    const cover = item && item.cover
    if (!cover || !/^cloud:\/\//.test(cover)) return
    fileIds.push(cover)
    const alt = swapCoverExt(cover)
    if (alt) fileIds.push(alt)
  })
  if (!fileIds.length) return list

  const urlMap = await fetchFileUrls(fileIds)
  return list.map((item) => {
    if (!item || !item.cover || !/^cloud:\/\//.test(item.cover)) return item
    const alt = swapCoverExt(item.cover)
    const resolved = urlMap[item.cover] || (alt && urlMap[alt]) || ''
    if (!resolved) return item
    return Object.assign({}, item, { cover: resolved })
  })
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
  return await resolveArticleCovers(res.data || [])
}

async function getDetail(event) {
  if (!event.id) return null
  await seedIfEmpty()
  await ensureSchema()
  const doc = await fetchDoc(event.id)
  if (!doc) return null
  const list = await resolveArticleCovers([doc])
  return list[0]
}

async function addRead(event) {
  if (!event.id) return null
  await seedIfEmpty()
  try {
    await db.collection(COLLECTION).doc(event.id).update({ data: { readCount: _.inc(1) } })
    const doc = await fetchDoc(event.id)
    if (!doc) return null
    const list = await resolveArticleCovers([doc])
    return list[0]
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

/* ---------------- 家长交流：动态 / 评论 / 点赞（跨设备同步） ---------------- */

const POST_COLLECTION = 'community_posts'
const COMMENT_COLLECTION = 'community_comments'
const LIKE_COLLECTION = 'community_post_likes'
const POST_LIMIT = 50
const COMMENT_LIMIT = 100
const MEDIA_LIMIT = 9

function safeText(value, max) {
  return String(value === undefined || value === null ? '' : value).slice(0, max || 200)
}

async function ensurePostCollections() {
  const names = [POST_COLLECTION, COMMENT_COLLECTION, LIKE_COLLECTION]
  for (let i = 0; i < names.length; i++) {
    try {
      await db.createCollection(names[i])
    } catch (e) {
      // 集合已存在时忽略
    }
  }
}

// 批量把云存储 fileID 换成可直接访问的临时链接，跨设备才能看到图片/视频
// 批量把云存储 fileID 换成可直接访问的临时链接，跨设备才能看到图片/视频
async function fetchFileUrls(fileList) {
  const urlMap = {}
  const unique = []
  ;(fileList || []).forEach((id) => {
    if (id && unique.indexOf(id) < 0) unique.push(id)
  })
  if (!unique.length) return urlMap
  for (let i = 0; i < unique.length; i += 50) {
    try {
      const res = await cloud.getTempFileURL({ fileList: unique.slice(i, i + 50) })
      ;(res.fileList || []).forEach((item) => {
        if (item && item.fileID && item.tempFileURL) urlMap[item.fileID] = item.tempFileURL
      })
    } catch (e) {
      // 单批失败不影响其他批次
    }
  }
  return urlMap
}

function mediaToClient(media, urlMap) {
  const list = Array.isArray(media) ? media.slice(0, MEDIA_LIMIT) : []
  const map = urlMap || {}
  return list.map((item) => ({
    type: item && item.type === 'video' ? 'video' : 'image',
    path: item && item.fileID ? (map[item.fileID] || '') : '',
    thumb: item && item.thumbFileID ? (map[item.thumbFileID] || '') : ''
  })).filter((item) => !!item.path)
}

function mediaFileIds(media) {
  const ids = []
  ;(Array.isArray(media) ? media : []).forEach((item) => {
    if (item && item.fileID) ids.push(item.fileID)
    if (item && item.thumbFileID) ids.push(item.thumbFileID)
  })
  return ids
}

async function resolveMedia(media) {
  const urlMap = await fetchFileUrls(mediaFileIds(media))
  return mediaToClient(media, urlMap)
}

async function isPostLiked(postId, openid) {
  if (!openid) return false
  try {
    await db.collection(LIKE_COLLECTION).doc(postId + '_' + openid).get()
    return true
  } catch (e) {
    return false
  }
}

async function fetchPostDoc(id) {
  try {
    const res = await db.collection(POST_COLLECTION).doc(id).get()
    return res.data || null
  } catch (e) {
    return null
  }
}

async function listComments(postId, openid) {
  try {
    const res = await db.collection(COMMENT_COLLECTION)
      .where({ postId: postId })
      .orderBy('createdAt', 'asc')
      .limit(COMMENT_LIMIT)
      .get()
    return (res.data || []).map((item) => ({
      id: item._id,
      name: safeText(item.name, 20) || '家长',
      initials: safeText(item.initials, 2) || '家',
      content: safeText(item.content, 500),
      replyToId: safeText(item.replyToId, 64),
      replyToName: safeText(item.replyToName, 20),
      createdAt: Number(item.createdAt) || 0,
      // 标记是不是自己发的，前端据此决定能否长按删除
      mine: !!(openid && item.openid === openid)
    }))
  } catch (e) {
    return []
  }
}

function basePost(post) {
  if (!post) return null
  return {
    id: post._id,
    name: safeText(post.name, 20) || '家长',
    initials: safeText(post.initials, 2) || '家',
    tag: safeText(post.tag, 10) || '分享',
    content: safeText(post.content, 1000),
    createdAt: Number(post.createdAt) || 0,
    likes: Number(post.likeCount) || 0,
    comments: Number(post.commentCount) || 0
  }
}

async function listPosts(openid) {
  await ensurePostCollections()
  let posts = []
  try {
    const res = await db.collection(POST_COLLECTION).orderBy('createdAt', 'desc').limit(POST_LIMIT).get()
    posts = res.data || []
  } catch (e) {
    return []
  }
  if (!posts.length) return []

  // 点赞状态一次查完，避免每条动态各查一次
  const likedMap = {}
  if (openid) {
    try {
      const likeRes = await db.collection(LIKE_COLLECTION)
        .where({ openid: openid, postId: _.in(posts.map((item) => item._id)) })
        .limit(POST_LIMIT)
        .get()
      ;(likeRes.data || []).forEach((item) => {
        likedMap[item.postId] = true
      })
    } catch (e) {
      // 点赞查询失败不影响列表
    }
  }

  // 媒体链接也一次性批量换，避免每条动态各调一次
  const fileIds = []
  posts.forEach((post) => {
    mediaFileIds(post.media).forEach((id) => fileIds.push(id))
  })
  const urlMap = await fetchFileUrls(fileIds)

  return posts.map((post) => Object.assign(basePost(post), {
    liked: likedMap[post._id] === true,
    // 用 openid 判断是不是自己的动态，比按昵称比对可靠
    mine: !!openid && post.openid === openid,
    media: mediaToClient(post.media, urlMap)
  }))
}

async function getPostDetail(event, openid) {
  const id = safeText(event.id, 64)
  if (!id) return null
  await ensurePostCollections()
  const post = await fetchPostDoc(id)
  if (!post) return null
  return Object.assign(basePost(post), {
    liked: await isPostLiked(id, openid),
    media: await resolveMedia(post.media),
    replies: await listComments(id, openid)
  })
}

async function addPost(event, openid) {
  if (!openid) return null
  const content = safeText(event.content, 1000).trim()
  const media = Array.isArray(event.media) ? event.media.slice(0, MEDIA_LIMIT) : []
  if (!content && !media.length) return null
  await ensurePostCollections()
  const name = safeText(event.name, 20) || '家长'
  const doc = {
    openid: openid,
    name: name,
    initials: safeText(event.initials, 2) || name.slice(0, 1),
    tag: safeText(event.tag, 10) || '分享',
    content: content,
    media: media.map((item) => ({
      type: item && item.type === 'video' ? 'video' : 'image',
      fileID: safeText(item && item.fileID, 300),
      thumbFileID: safeText(item && item.thumbFileID, 300)
    })).filter((item) => !!item.fileID),
    createdAt: Date.now(),
    likeCount: 0,
    commentCount: 0
  }
  try {
    const res = await db.collection(POST_COLLECTION).add({ data: doc })
    return { id: res._id }
  } catch (e) {
    return null
  }
}

async function toggleLike(event, openid) {
  const postId = safeText(event.postId, 64)
  if (!postId || !openid) return null
  await ensurePostCollections()
  const likeId = postId + '_' + openid
  let liked = false
  try {
    await db.collection(LIKE_COLLECTION).doc(likeId).get()
    await db.collection(LIKE_COLLECTION).doc(likeId).remove()
    liked = false
  } catch (e) {
    try {
      await db.collection(LIKE_COLLECTION).add({
        data: { _id: likeId, postId: postId, openid: openid, createdAt: Date.now() }
      })
      liked = true
    } catch (err) {
      return null
    }
  }
  try {
    await db.collection(POST_COLLECTION).doc(postId).update({
      data: { likeCount: _.inc(liked ? 1 : -1) }
    })
  } catch (e) {
    // 计数失败不影响点赞本身
  }
  return { liked: liked }
}

async function addComment(event, openid) {
  const postId = safeText(event.postId, 64)
  const content = safeText(event.content, 500).trim()
  if (!postId || !content || !openid) return null
  await ensurePostCollections()
  const name = safeText(event.name, 20) || '家长'
  const doc = {
    postId: postId,
    openid: openid,
    name: name,
    initials: safeText(event.initials, 2) || name.slice(0, 1),
    content: content,
    replyToId: safeText(event.replyToId, 64),
    replyToName: safeText(event.replyToName, 20),
    createdAt: Date.now()
  }
  try {
    const res = await db.collection(COMMENT_COLLECTION).add({ data: doc })
    try {
      await db.collection(POST_COLLECTION).doc(postId).update({
        data: { commentCount: _.inc(1) }
      })
    } catch (e) {
      // 帖子已被删除时忽略计数
    }
    return { id: res._id, createdAt: doc.createdAt }
  } catch (e) {
    return null
  }
}

// 只能删自己的评论：用 openid 校验，避免家长之间的评论被互相删除
async function deleteComment(event, openid) {
  const postId = safeText(event.postId, 64)
  const commentId = safeText(event.commentId, 64)
  if (!postId || !commentId || !openid) return null
  await ensurePostCollections()
  let comment = null
  try {
    const res = await db.collection(COMMENT_COLLECTION).doc(commentId).get()
    comment = res.data || null
  } catch (e) {
    return { deleted: false, error: '评论不存在' }
  }
  if (!comment || comment.postId !== postId) return { deleted: false, error: '评论不存在' }
  if (comment.openid !== openid) return { deleted: false, error: '只能删除自己发的评论' }
  try {
    await db.collection(COMMENT_COLLECTION).doc(commentId).remove()
    try {
      await db.collection(POST_COLLECTION).doc(postId).update({
        data: { commentCount: _.inc(-1) }
      })
    } catch (e) {
      // 计数失败不影响删除
    }
    return { deleted: true }
  } catch (e) {
    return { deleted: false, error: '删除失败，请重试' }
  }
}

// 「我的评论」：按 openid 查自己发过的评论，并带上所属动态的作者名，
// 这样在「我的」页也能看到已经存到云端的评论（换手机同样能看到）。
async function listMyComments(openid) {
  if (!openid) return []
  await ensurePostCollections()
  let comments = []
  try {
    const res = await db.collection(COMMENT_COLLECTION)
      .where({ openid: openid })
      .orderBy('createdAt', 'desc')
      .limit(COMMENT_LIMIT)
      .get()
    comments = res.data || []
  } catch (e) {
    return []
  }
  if (!comments.length) return []

  const postIds = []
  comments.forEach((item) => {
    if (item.postId && postIds.indexOf(item.postId) < 0) postIds.push(item.postId)
  })

  const postMap = {}
  if (postIds.length) {
    try {
      const postRes = await db.collection(POST_COLLECTION)
        .where({ _id: _.in(postIds) })
        .limit(COMMENT_LIMIT)
        .get()
      ;(postRes.data || []).forEach((post) => {
        postMap[post._id] = post
      })
    } catch (e) {
      // 动态被删除时只是没有作者名，不影响评论本身
    }
  }

  return comments.map((item) => {
    const post = postMap[item.postId] || null
    return {
      id: item._id,
      postId: item.postId,
      name: safeText(item.name, 20) || '家长',
      initials: safeText(item.initials, 2) || '家',
      content: safeText(item.content, 500),
      replyToName: safeText(item.replyToName, 20),
      createdAt: Number(item.createdAt) || 0,
      targetName: post ? (safeText(post.name, 20) || '家长') : '家长'
    }
  })
}

exports.main = async (event) => {
  const action = event && event.action
  const openid = cloud.getWXContext().OPENID || ''
  try {
    let data = null
    if (action === 'list') data = await getList(event)
    else if (action === 'detail') data = await getDetail(event)
    else if (action === 'read') data = await addRead(event)
    else if (action === 'seed') data = { seeded: await seedIfEmpty() }
    else if (action === 'sync') data = await manualSync()
    else if (action === 'resetRead') data = await resetReadCount(event)
    else if (action === 'postList') data = await listPosts(openid)
    else if (action === 'postDetail') data = await getPostDetail(event, openid)
    else if (action === 'postAdd') data = await addPost(event, openid)
    else if (action === 'postLike') data = await toggleLike(event, openid)
    else if (action === 'commentAdd') data = await addComment(event, openid)
    else if (action === 'commentDelete') data = await deleteComment(event, openid)
    else if (action === 'myComments') data = await listMyComments(openid)
    else if (action === 'ping') data = { pong: true, now: Date.now() }
    else return { ok: false, error: 'unknown action: ' + action }
    return { ok: true, data: data }
  } catch (e) {
    return { ok: false, error: e.message || String(e) }
  }
}
