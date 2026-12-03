const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    article: null,
    collected: false
  },

  onLoad(options) {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
    const article = data.getArticleById(options.id || '')
    if (!article) {
      wx.showToast({ title: '内容不存在', icon: 'none' })
      return
    }
    wx.setNavigationBarTitle({ title: article.tag || '科普详情' })
    this.setData({
      article: article,
      collected: data.getCollectedIds().indexOf(article.id) >= 0
    })
  },

  onCollect() {
    if (!this.data.article) return
    const collected = data.toggleCollect(this.data.article.id)
    this.setData({ collected: collected })
    wx.showToast({ title: collected ? '已收藏' : '已取消收藏', icon: 'none' })
  },

  onBack() {
    data.goBack()
  }
})
