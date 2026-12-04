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

function call(action, payload) {
  if (!initCloud()) return Promise.resolve(null)
  return wx.cloud.callFunction({
    name: 'community',
    data: Object.assign({ action: action }, payload || {})
  }).then((res) => {
    const result = res && res.result
    if (!result || !result.ok) return null
    return result.data
  }).catch(() => null)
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

module.exports = {
  isCloudReady: isCloudReady,
  listArticles: listArticles,
  getArticle: getArticle,
  recordRead: recordRead
}
