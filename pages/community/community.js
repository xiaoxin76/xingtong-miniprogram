const data = require('../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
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

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
    this.refresh()
  },

  refresh() {
    const collected = data.getCollectedIds()
    const all = data.getArticles().map(function (item) {
      return Object.assign({}, item, { collected: collected.indexOf(item.id) >= 0 })
    })
    this.setData({
      banners: all.slice(0, 3),
      articles: all.slice(1)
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
