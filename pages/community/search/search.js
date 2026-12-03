const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    keyword: '',
    results: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
    this.setData({ results: this.decorate(data.getArticles()) })
  },

  onShow() {
    this.setData({ results: this.decorate(data.searchArticles(this.data.keyword)) })
  },

  decorate(list) {
    const collected = data.getCollectedIds()
    return list.map(function (item) {
      return Object.assign({}, item, { collected: collected.indexOf(item.id) >= 0 })
    })
  },

  onInput(e) {
    const keyword = e.detail.value
    this.setData({
      keyword: keyword,
      results: this.decorate(data.searchArticles(keyword))
    })
  },

  onClear() {
    this.setData({ keyword: '', results: this.decorate(data.getArticles()) })
  },

  onArticleTap(e) {
    wx.navigateTo({ url: '/pages/community/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  onCollectTap(e) {
    data.toggleCollect(e.currentTarget.dataset.id)
    this.setData({ results: this.decorate(data.searchArticles(this.data.keyword)) })
  },

  onBack() {
    data.goBack()
  }
})
