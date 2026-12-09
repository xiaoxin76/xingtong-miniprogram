// 科普圈数据访问层
// 优先调用云函数 community 读取真实数据；云开发不可用 / 调用失败时返回 null，
// 由页面自动回落到 utils/community-data.js 的本地内容，保证离线也能看。
const local = require('./community-data.js')

let initDone = false
let cloudAvailable = false

function initCloud() {
  if (initDone) return cloudAvailable
  initDone = true
  if (typeof wx === 'undefined' || !wx.cloud || typeof wx.cloud.callFunction !== 'function') {
    cloudAvailable = false
    return false
  }
  try {
    // 复用 app.js onLaunch 里的 wx.cloud.init，避免重复初始化触发两次网络请求
    const app = typeof getApp === 'function' ? getApp() : null
    if (app && app.globalData && app.globalData.cloudReady === false) {
      cloudAvailable = false
      return false
    }
    cloudAvailable = true
  } catch (e) {
    cloudAvailable = false
  }
  return cloudAvailable
}

function isCloudReady() {
  return initCloud()
}

// 记录最近一次云端失败原因，页面上直接告诉家长为什么没同步
let lastError = null

function setError(action, message) {
  lastError = { action: action, message: String(message || '') }
}

function getLastError() {
  return lastError
}

function describeLastError() {
  const message = (lastError && lastError.message) || ''
  if (!message) return ''
  if (/FUNCTION_NOT_FOUND|-501000|unknown action|not found/i.test(message)) {
    return '云函数 community 未部署或版本过旧'
  }
  if (/env|environment/i.test(message) && /not|invalid|fail/i.test(message)) {
    return '云开发环境未配置或不可用'
  }
  if (/permission|PERMISSION|-502003/i.test(message)) {
    return '数据库/云存储权限不足'
  }
  if (/timeout|TIMEOUT|超时/i.test(message)) {
    return '请求云端超时'
  }
  return message.slice(0, 40)
}

function call(action, payload) {
  if (!initCloud()) {
    setError(action, '云开发未初始化')
    return Promise.resolve(null)
  }
  return wx.cloud.callFunction({
    name: 'community',
    data: Object.assign({ action: action }, payload || {})
  }).then((res) => {
    const result = res && res.result
    if (!result) {
      setError(action, '云函数无返回')
      return null
    }
    if (!result.ok) {
      setError(action, result.error || '云函数返回失败')
      console.warn('[community] 云函数返回失败', action, result)
      return null
    }
    lastError = null
    return result.data
  }).catch((err) => {
    const message = (err && (err.errMsg || err.message)) || '调用云函数失败'
    setError(action, message)
    console.warn('[community] 调用云函数失败', action, message, err)
    return null
  })
}

// 诊断用：直接拿云函数的原始返回/错误，用来区分「没部署」「环境不对」「数据库异常」
function ping() {
  if (!initCloud()) {
    return Promise.resolve({
      ok: false,
      error: 'wx.cloud 初始化失败（app.globalData.cloudReady 为 false）'
    })
  }
  return wx.cloud.callFunction({
    name: 'community',
    data: { action: 'ping' }
  }).then((res) => {
    if (res && res.result) return res.result
    return { ok: false, error: '云函数无返回' }
  }).catch((err) => ({
    ok: false,
    error: (err && (err.errMsg || err.message)) || '调用云函数失败'
  }))
}

// 返回带 readCountText 的文章数组；无云端数据时返回 null
function listArticles(options) {
  const params = options || {}
  return call('list', { category: params.category || 'all' }).then((list) => {
    if (!list || !list.length) return null
    return local.attachReadText(list)
  })
}

function getArticle(id) {
  return call('detail', { id: id }).then((item) => {
    if (!item) return null
    return local.attachReadText([item])[0]
  })
}

// 阅读数 +1，返回更新后的文章
function recordRead(id) {
  return call('read', { id: id }).then((item) => {
    if (!item) return null
    return local.attachReadText([item])[0]
  })
}

/* ---------------- 家长交流：动态 / 评论 / 点赞 ---------------- */

// 相对时间：云端只存时间戳，展示文案在前端算，避免手机时钟误差影响排序
function formatRelative(ts) {
  const time = Number(ts) || 0
  if (!time) return ''
  const diff = Date.now() - time
  if (diff < 60 * 1000) return '刚刚'
  if (diff < 60 * 60 * 1000) return Math.floor(diff / (60 * 1000)) + ' 分钟前'
  if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / (60 * 60 * 1000)) + ' 小时前'
  if (diff < 7 * 24 * 60 * 60 * 1000) return Math.floor(diff / (24 * 60 * 60 * 1000)) + ' 天前'
  const d = new Date(time)
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'
}

function normalizeComment(item) {
  const c = item || {}
  return {
    id: c.id || c._id || '',
    name: c.name || '家长',
    initials: c.initials || '家',
    content: c.content || '',
    replyToId: c.replyToId || '',
    replyToName: c.replyToName || '',
    // 自己的评论才允许长按删除
    mine: c.mine === true,
    time: formatRelative(c.createdAt)
  }
}

function normalizePost(item) {
  const p = item || {}
  return {
    id: p.id || p._id || '',
    name: p.name || '家长',
    initials: p.initials || '家',
    tag: p.tag || '分享',
    content: p.content || '',
    media: Array.isArray(p.media) ? p.media : [],
    replies: Array.isArray(p.replies) ? p.replies.map(normalizeComment) : [],
    likes: Number(p.likes) || 0,
    comments: Number(p.comments) || 0,
    liked: p.liked === true,
    // 云函数已按 openid 标记，用于「我的」页筛出自己的动态
    mine: p.mine === true,
    time: formatRelative(p.createdAt)
  }
}

// 返回动态数组；云端不可用 / 无数据时返回 null，由页面回落到本机内容
function listPosts() {
  return call('postList').then((list) => {
    if (!Array.isArray(list)) return null
    return list.map((item) => normalizePost(item))
  })
}

function getPost(id) {
  if (!id) return Promise.resolve(null)
  return call('postDetail', { id: id }).then((post) => (post ? normalizePost(post) : null))
}

// 发布动态：media 需先经 uploadPostMedia 转成 fileID
function addPost(payload) {
  return call('postAdd', payload || {})
}

function togglePostLike(postId) {
  if (!postId) return Promise.resolve(null)
  return call('postLike', { postId: postId })
}

function addComment(payload) {
  return call('commentAdd', payload || {})
}

// 删除自己的评论：返回 { deleted: true } / { deleted: false, error }
function deleteComment(payload) {
  return call('commentDelete', payload || {})
}

// 「我的评论」：云端按 openid 返回自己发过的评论，含所属动态的作者名
function listMyComments() {
  return call('myComments').then((list) => {
    if (!Array.isArray(list)) return null
    return list.map((item) => ({
      id: item.id || '',
      targetId: item.postId || '',
      targetName: item.targetName || '家长',
      name: item.name || '家长',
      initials: item.initials || '家',
      content: item.content || '',
      time: formatRelative(item.createdAt)
    }))
  })
}

function uploadOne(filePath, cloudPath) {
  return new Promise((resolve, reject) => {
    wx.cloud.uploadFile({
      cloudPath: cloudPath,
      filePath: filePath,
      success: (res) => resolve((res && res.fileID) || ''),
      fail: reject
    })
  })
}

function extOf(path, fallback) {
  const hit = String(path || '').match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
  return hit ? hit[1] : fallback
}

// 把本地/临时文件传到云存储：不传的话别人手机上根本看不到图片和视频
function uploadPostMedia(media) {
  const list = (media || []).slice(0, 9)
  if (!initCloud()) return Promise.resolve(null)
  if (!list.length) return Promise.resolve([])
  if (typeof wx.cloud.uploadFile !== 'function') return Promise.resolve(null)
  const stamp = Date.now()
  return Promise.all(list.map((item, index) => {
    const type = item && item.type === 'video' ? 'video' : 'image'
    const cloudPath = 'community/' + stamp + '_' + index + '.' + extOf(item.path, 'jpg')
    return uploadOne(item.path, cloudPath).then((fileID) => {
      if (!fileID) return null
      if (type !== 'video' || !item.thumb) {
        return { type: type, fileID: fileID, thumbFileID: '' }
      }
      const thumbPath = 'community/' + stamp + '_' + index + '_thumb.' + extOf(item.thumb, 'jpg')
      return uploadOne(item.thumb, thumbPath).then((thumbFileID) => ({
        type: type,
        fileID: fileID,
        thumbFileID: thumbFileID || ''
      }))
    })
  })).then((list) => list.filter((item) => !!item))
}

module.exports = {
  isCloudReady: isCloudReady,
  getLastError: getLastError,
  describeLastError: describeLastError,
  ping: ping,
  listArticles: listArticles,
  getArticle: getArticle,
  recordRead: recordRead,
  listPosts: listPosts,
  getPost: getPost,
  addPost: addPost,
  togglePostLike: togglePostLike,
  addComment: addComment,
  deleteComment: deleteComment,
  listMyComments: listMyComments,
  uploadPostMedia: uploadPostMedia,
  formatRelative: formatRelative
}
