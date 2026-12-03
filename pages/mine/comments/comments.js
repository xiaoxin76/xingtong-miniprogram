const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    posts: [],
    comments: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    this.setData({
      posts: data.getMyPosts(),
      comments: data.getMyComments()
    })
  },

  onGoCircleTap() {
    wx.switchTab({ url: '/pages/community/community' })
  },

  onBack() {
    data.goBack()
  }
})
