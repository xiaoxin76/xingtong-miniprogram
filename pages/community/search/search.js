const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

Page({
  data: {
    statusBarHeight: 20,
    keyword: '',
    results: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
    // 先用本地内容兜底，再拉云端；云端失败时保持本地结果
    this.setData({ results: this.decorate(this.filterArticles('')) })
    this.loadFromCloud()
  },

  onShow() {
    this.setData({ results: this.decorate(this.filterArticles(this.data.keyword)) })
  },

  loadFromCloud() {
    api.listArticles({ category: 'all' }).then((list) => {
      if (!list || !list.length) return
      this._cloudList = list
      this.setData({ results: this.decorate(this.filterArticles(this.data.keyword)) })
    })
  },

  // 云端优先，未拉到云端时回落到本地文章
  filterArticles(keyword) {
    const source = this._cloudList || data.getArticles()
    const kw = (keyword || '').trim().toLowerCase()
    if (!kw) return source
    return source.filter((item) => {
      return (
        (item.title || '').toLowerCase().includes(kw) ||
        (item.summary || '').toLowerCase().includes(kw) ||
        (item.tag || '').toLowerCase().includes(kw)
      )
    })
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
      results: this.decorate(this.filterArticles(keyword))
    })
  },

  onClear() {
    this.setData({ keyword: '', results: this.decorate(this.filterArticles('')) })
  },

  onArticleTap(e) {
    wx.navigateTo({ url: '/pages/community/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  onCollectTap(e) {
    data.toggleCollect(e.currentTarget.dataset.id)
    this.setData({ results: this.decorate(this.filterArticles(this.data.keyword)) })
  },

  onBack() {
    data.goBack()
  }
})
