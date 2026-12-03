const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    articles: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const articles = data.getCollectedIds()
      .map((id) => data.getArticleById(id))
      .filter(Boolean)
      .map((item) => Object.assign({}, item, { collected: true }))
    this.setData({ articles: articles })
  },

  onArticleTap(e) {
    wx.navigateTo({ url: '/pages/community/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  onRemoveTap(e) {
    data.toggleCollect(e.currentTarget.dataset.id)
    this.refresh()
    wx.showToast({ title: '已取消收藏', icon: 'none' })
  },

  onBack() {
    data.goBack()
  }
})
