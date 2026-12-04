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

  observers: {
    // 任何页面切换高亮时都重新算一次未读数，避免回读后角标残留
    'selected': function () {
      this.updateUnread()
    }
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
      const count = communityData.getUnreadCount()
      if (count !== this.data.unreadCount) {
        this.setData({ unreadCount: count })
      }
    },

    switchTab(e) {
      const index = e.currentTarget.dataset.index
      if (index === this.data.selected) return
      this.updateUnread()
      wx.switchTab({ url: this.data.list[index].pagePath })
    }
  }
})
