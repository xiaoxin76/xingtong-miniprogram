const data = require('../../utils/community-data.js')
const api = require('../../utils/community-api.js')
const assets = require('../../utils/assets.js')
const app = getApp()
const behaviorData = require('../../utils/behavior-data.js')
const authGuard = require('../../utils/auth-guard.js')
const behaviorStats = require('../../utils/behavior-stats.js')

// 首页分类入口：第四个「问题应对」替换为「家长交流」，直接进入交流圈
const ENTRY_CATEGORIES = data.CATEGORIES.map(function (cat) {
  if (cat.id !== 'intervention') return cat
  return {
    id: 'circle',
    name: '家长交流',
    subtitle: '看看大家在聊什么',
    icon: 'user-talk',
    tone: 'mint'
  }
})

// 提取本地有效封面映射与兜底池，防止云端封面权限受限时全部退化成同一张图
function buildLocalCoverHelper() {
  const localArticles = data.getArticles() || []
  const byId = {}
  const byTitle = {}
  const pool = []
  localArticles.forEach(function (item) {
    if (!item || !item.cover || /^cloud:\/\//.test(item.cover)) return
    const info = { cover: item.cover, coverMode: item.coverMode || 'aspectFill' }
    const key = item.id || item._id
    if (key) byId[key] = info
    if (item.title) byTitle[item.title] = info
    if (pool.indexOf(item.cover) < 0) pool.push(item.cover)
  })
  if (!pool.length) pool.push('/assets/community/guide.jpg')
  return { byId, byTitle, pool }
}

Page({
  data: {
    statusBarHeight: 20,
    assets: assets.getAssetMap(),
    categories: ENTRY_CATEGORIES,
    banners: [],
    articles: [],
    // 当前关注的行为分类：由近期真实记录推断，供星瞳助手推荐科普
    focusCategory: ''
  },

  onLoad() {
    const sys = wx.getWindowInfo()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
    this.refresh()
  },

  // 云端拿真实阅读数，失败时保留本地内容
  loadFromCloud() {
    api.listArticles({ category: 'all' }).then((list) => {
      if (!list || !list.length) return
      this._cloudList = list
      this.refresh()
    })
  },

  onShow() {
    if (!authGuard.guard()) return
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 2 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    }
    this.refresh()
    // 每次进入科普圈重新取云端，控制台新导入的文章返回本页即可看到
    this.loadFromCloud()
  },

  refresh() {
    const collected = data.getCollectedIds()
    const localArticles = data.getArticles() || []
    const helper = buildLocalCoverHelper()
    const source = this._cloudList || localArticles
    const all = data.attachReadText(source).map(function (item, idx) {
      const key = item.id || item._id
      const localMatch = helper.byId[key] || (item.title && helper.byTitle[item.title])
      const next = Object.assign({}, item, {
        collected: collected.indexOf(item.id) >= 0
      })
      // 只要封面为空或是 cloud://，渲染前直接替换为本地图片，避免触发网络报错
      if (!next.cover || /^cloud:\/\//.test(next.cover)) {
        if (localMatch) {
          next.cover = localMatch.cover
          next.coverMode = localMatch.coverMode
        } else {
          next.cover = helper.pool[idx % helper.pool.length]
          next.coverMode = 'aspectFill'
        }
      }
      return next
    })
    this.setData({
      banners: all.slice(0, 3),
      // 轮播已展示前 3 篇，「家长都在读」从第 4 篇开始，避免重复
      articles: all.slice(3),
      // 分类入口固定 4 个，不随文章数量增减，保证布局稳定
      categories: ENTRY_CATEGORIES,
      focusCategory: this.resolveFocusCategory()
    })
  },

  // 只读取当前儿童最近 30 天的真实记录，推断当前关注分类；无记录时返回空
  resolveFocusCategory() {
    const child = app && app.getCurrentChild ? app.getCurrentChild() : null
    if (!child) return ''
    const local = behaviorData.listLocalRecords({ childId: child.id, range: 'month' })
    return behaviorStats.inferFocusCategory(local.allRecords || [])
  },

  onSearchTap() {
    wx.navigateTo({ url: '/pages/community/search/search' })
  },

  onAllArticles() {
    wx.navigateTo({ url: '/pages/community/list/list?category=all' })
  },

  // 云存储封面加载失败时，优先用对应文章的本地封面，其次按顺序分配不同本地兜底图
  onCoverError(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    const helper = buildLocalCoverHelper()
    const patch = (list, offset) => (list || []).map(function (item, idx) {
      if (item.id !== id) return item
      const key = item.id || item._id
      const localMatch = helper.byId[key] || (item.title && helper.byTitle[item.title])
      const fallback = localMatch
        ? localMatch.cover
        : helper.pool[(idx + offset) % helper.pool.length]
      const fallbackMode = localMatch ? localMatch.coverMode : 'aspectFill'
      if (item.cover === fallback) return item
      return Object.assign({}, item, { cover: fallback, coverMode: fallbackMode })
    })
    this.setData({
      banners: patch(this.data.banners, 0),
      articles: patch(this.data.articles, 3)
    })
  },

  onFavorites() {
    wx.navigateTo({ url: '/pages/mine/favorites/favorites' })
  },

  onCategoryTap(e) {
    const id = e.currentTarget.dataset.id
    // 「家长交流」入口进入交流圈，其余仍进入分类文章列表
    if (id === 'circle') {
      wx.navigateTo({ url: '/pages/community/circle/circle' })
      return
    }
    wx.navigateTo({ url: '/pages/community/list/list?category=' + id })
  },

  onArticleTap(e) {
    wx.navigateTo({ url: '/pages/community/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  onCollectTap(e) {
    data.toggleCollect(e.currentTarget.dataset.id)
    this.refresh()
  },

  onCircleTap() {
    wx.navigateTo({ url: '/pages/community/circle/circle' })
  }
})