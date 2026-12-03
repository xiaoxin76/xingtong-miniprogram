const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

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
    // 先用本地内容渲染，再拉云端覆盖（云端失败时保留本地）
    this.refresh(categoryId)
    this.loadFromCloud(categoryId)
    wx.setNavigationBarTitle({ title: category ? category.name : '科普列表' })
  },

  onShow() {
    this.refresh(this.data.categoryId)
  },

  // 云端优先：拿到数据后覆盖本地结果
  loadFromCloud(categoryId) {
    api.listArticles({ category: categoryId || 'all' }).then((list) => {
      if (!list || !list.length) return
      this._cloudList = list
      this.refresh(this.data.categoryId)
    })
  },

  refresh(categoryId) {
    const collected = data.getCollectedIds()
    const source = this._cloudList || data.getArticlesByCategory(categoryId)
    const filtered = (categoryId && categoryId !== 'all')
      ? source.filter((item) => item.category === categoryId)
      : source
    const articles = data.attachReadText(filtered).map(function (item) {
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
