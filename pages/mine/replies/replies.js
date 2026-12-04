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
    this.refreshTabBadge()
  },

  // 通知所有已存在的自定义 tabBar 重新计算未读数，避免角标残留
  refreshTabBadge() {
    const pages = getCurrentPages() || []
    pages.forEach((page) => {
      if (typeof page.getTabBar !== 'function') return
      const tabBar = page.getTabBar()
      if (tabBar && typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    })
  },

  onMessageTap(e) {
    const postId = e.currentTarget.dataset.postId
    if (!postId) {
      wx.showToast({ title: '这条回复暂未关联帖子', icon: 'none' })
      return
    }
    wx.navigateTo({ url: '/pages/community/post/post?id=' + postId })
  },

  onGoCircleTap() {
    wx.switchTab({ url: '/pages/community/community' })
  },

  onBack() {
    data.goBack()
  }
})
