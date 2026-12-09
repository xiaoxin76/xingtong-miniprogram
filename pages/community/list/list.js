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
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    const categoryId = options.category || 'all'
    const category = data.getCategory(categoryId)
    this._cloudLoaded = !api.isCloudReady()
    this._cloudList = null

    this.setData({
      statusBarHeight: winInfo.statusBarHeight || 20,
      categoryId: categoryId,
      categoryName: category ? category.name : '全部科普'
    })
    wx.setNavigationBarTitle({ title: category ? category.name : '科普列表' })

    // 云开发可用时等云端返回再渲染，避免先闪出本地旧示例文章
    if (api.isCloudReady()) {
      this.loadFromCloud(categoryId)
    } else {
      this.refresh(categoryId)
    }
  },

  onShow() {
    if (this._cloudLoaded) {
      this.refresh(this.data.categoryId)
    }
  },

  // 云端优先：拿到数据后直接展示，仅在云端失败或无数据时回落本地
  loadFromCloud(categoryId) {
    api.listArticles({ category: categoryId || 'all' }).then((list) => {
      this._cloudLoaded = true
      this._cloudList = (list && list.length) ? list : null
      this.refresh(this.data.categoryId)
    }).catch(() => {
      this._cloudLoaded = true
      this.refresh(this.data.categoryId)
    })
  },

  refresh(categoryId) {
    if (api.isCloudReady() && !this._cloudLoaded) return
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