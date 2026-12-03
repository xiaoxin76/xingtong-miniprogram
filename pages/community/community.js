const data = require('../../utils/community-data.js')
const api = require('../../utils/community-api.js')
const assets = require('../../utils/assets.js')

Page({
  data: {
    statusBarHeight: 20,
    assets: assets.getAssetMap(),
    swiperIndex: 0,
    categories: data.CATEGORIES,
    banners: [],
    articles: []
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
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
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
    const counts = {}
    all.forEach(function (item) {
      counts[item.category] = (counts[item.category] || 0) + 1
    })
    // 有内容时只展示有文章的分类，避免空入口；数据未返回前保留完整导航
    const categories = all.length
      ? data.CATEGORIES.filter(function (cat) { return counts[cat.id] > 0 })
      : data.CATEGORIES
    this.setData({
      banners: all.slice(0, 3),
      articles: all.slice(1),
      categories: categories
    })
  },

  onSwiperChange(e) {
    this.setData({ swiperIndex: e.detail.current })
  },

  onPrev() {
    const len = this.data.banners.length
    if (!len) return
    this.setData({ swiperIndex: (this.data.swiperIndex - 1 + len) % len })
  },

  onNext() {
    const len = this.data.banners.length
    if (!len) return
    this.setData({ swiperIndex: (this.data.swiperIndex + 1) % len })
  },

  onSearchTap() {
    wx.navigateTo({ url: '/pages/community/search/search' })
  },

  onCategoryTap(e) {
    wx.navigateTo({ url: '/pages/community/list/list?category=' + e.currentTarget.dataset.id })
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
