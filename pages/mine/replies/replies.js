const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    messages: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    const messages = data.getReplyMessages()
    this.setData({ messages: messages })
    data.markReplyMessagesRead()
  },

  onGoCircleTap() {
    wx.switchTab({ url: '/pages/community/community' })
  },

  onBack() {
    data.goBack()
  }
})
