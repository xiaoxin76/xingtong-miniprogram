const app = getApp()
const assets = require('../../utils/assets.js')
const authGuard = require('../../utils/auth-guard.js')

Page({
  data: {
    statusBarHeight: 20,
    assets: assets.getAssetMap(),
    isMock: true
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (!authGuard.guard()) return
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 0 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    }
    if (app && typeof app.isMock === 'function') {
      this.setData({ isMock: app.isMock() })
    }
  },

  onEntryTap(e) {
    const { url, tab } = e.currentTarget.dataset
    if (!url) return
    const isTab = tab === true || tab === 'true'
    if (isTab) wx.switchTab({ url })
    else wx.navigateTo({ url })
  }
})
