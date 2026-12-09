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
    const sys = wx.getSystemInfoSync()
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
    const source = this._cloudList || data.getArticles()
    const all = data.attachReadText(source).map(function (item) {
      return Object.assign({}, item, { collected: collected.indexOf(item.id) >= 0 })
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

  // 云存储封面加载失败（离线 / 云开发不可用）时换成本地兜底图，避免出现空白方块
  onCoverError(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    const fallback = '/assets/community/guide.jpg'
    const patch = (list) => (list || []).map(function (item) {
      if (item.id !== id || item.cover === fallback) return item
      return Object.assign({}, item, { cover: fallback, coverMode: 'aspectFill' })
    })
    this.setData({
      banners: patch(this.data.banners),
      articles: patch(this.data.articles)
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
