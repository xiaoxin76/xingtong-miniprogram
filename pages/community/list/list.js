const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    categoryId: 'all',
    categoryName: '全部科普',
    articles: []
  },

  onLoad(options) {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
    const categoryId = options.category || 'all'
    const category = data.getCategory(categoryId)
    this.setData({
      categoryId: categoryId,
      categoryName: category ? category.name : '全部科普'
    })
    this.refresh(categoryId)
    wx.setNavigationBarTitle({ title: category ? category.name : '科普列表' })
  },

  onShow() {
    this.refresh(this.data.categoryId)
  },

  refresh(categoryId) {
    const collected = data.getCollectedIds()
    const articles = data.getArticlesByCategory(categoryId).map(function (item) {
      return Object.assign({}, item, { collected: collected.indexOf(item.id) >= 0 })
    })
    this.setData({ articles: articles })
  },

  onArticleTap(e) {
    wx.navigateTo({ url: '/pages/community/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  onCollectTap(e) {
    data.toggleCollect(e.currentTarget.dataset.id)
    this.refresh(this.data.categoryId)
  },

  onBack() {
    data.goBack()
  }
})
