const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

Page({
  data: {
    statusBarHeight: 20,
    // 搜索关键词与全量数据：articles 只放过滤后的结果用于渲染
    keyword: '',
    total: 0,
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
    const ids = data.getCollectedIds()
    const local = ids.map((id) => data.getArticleById(id)).filter(Boolean)
    this.render(local)

    // 本地已无演示文章，收藏的真实文章按 id 从云端逐条取回
    const missing = ids.filter((id) => !data.getArticleById(id))
    if (!missing.length) return
    Promise.all(missing.map((id) => api.getArticle(id))).then((list) => {
      const cloud = list.filter(Boolean)
      if (!cloud.length) return
      this.render(local.concat(cloud))
    })
  },

  render(list) {
    // 全量结果缓存一份，搜索时只做本地过滤，不再请求云端
    this.allArticles = list.map((item) => Object.assign({}, item, { collected: true }))
    this.applyFilter()
  },

  applyFilter() {
    const all = this.allArticles || []
    const kw = (this.data.keyword || '').trim().toLowerCase()
    const articles = kw
      ? all.filter((item) => {
          const text = [item.title, item.summary, item.tag].filter(Boolean).join(' ').toLowerCase()
          return text.indexOf(kw) > -1
        })
      : all
    this.setData({ articles, total: all.length })
  },

  onKeywordInput(e) {
    this.setData({ keyword: e.detail.value || '' })
    this.applyFilter()
  },

  onClearKeyword() {
    this.setData({ keyword: '' })
    this.applyFilter()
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
