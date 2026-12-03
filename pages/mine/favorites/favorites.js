const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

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
    const articles = list.map((item) => Object.assign({}, item, { collected: true }))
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
