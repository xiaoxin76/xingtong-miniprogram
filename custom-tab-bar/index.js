const communityData = require('../utils/community-data.js')

Component({
  data: {
    selected: 0,
    unreadCount: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', glyph: '⌂' },
      { pagePath: '/pages/records/records', text: '行为记录', glyph: '✎' },
      { pagePath: '/pages/community/community', text: '科普圈', glyph: '✧' },
      { pagePath: '/pages/stats/stats', text: '数据分析', glyph: '◫' },
      { pagePath: '/pages/mine/mine', text: '我的', glyph: '◎' }
    ]
  },
  lifetimes: {
    attached() {
      this.updateUnread()
    }
  },

  pageLifetimes: {
    show() {
      this.updateUnread()
    }
  },

  methods: {
    updateUnread() {
      this.setData({ unreadCount: communityData.getUnreadCount() })
    },

    switchTab(e) {
      const index = e.currentTarget.dataset.index
      if (index === this.data.selected) return
      wx.switchTab({ url: this.data.list[index].pagePath })
    }
  }
})
