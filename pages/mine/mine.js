const app = getApp()

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    childCount: 0,
    recordCount: 0,
    taskCount: 0,
    menus: [
      { id: 'activity', label: '活动视图', icon: 'calendar', desc: '周视图 / 月视图查看安排', url: '/pages/activity/activity', type: 'navigate' },
      { id: 'children', label: '儿童档案', icon: 'user', desc: '管理多个儿童档案', url: '/pages/children/children', type: 'navigate' },
      { id: 'history', label: '历史记录', icon: 'time', desc: '查询与筛选全部记录', url: '/pages/history/history', type: 'navigate' },
      { id: 'stats', label: '行为统计', icon: 'chart-bar', desc: '频次、维度与场景分析', url: '/pages/stats/stats', type: 'switch' },
      { id: 'trend', label: '趋势分析', icon: 'chart-line', desc: '随时间观察行为变化', url: '/pages/trend/trend', type: 'navigate' },
      { id: 'community', label: '科普圈', icon: 'chat', desc: '科学知识分享与家长交流', url: '/pages/community/community', type: 'switch' }
    ],
    supportMenus: [
      { id: 'profile', label: '个人信息', icon: 'setting' },
      { id: 'privacy', label: '隐私政策', icon: 'lock-on' },
      { id: 'feedback', label: '意见反馈', icon: 'chat' },
      { id: 'about', label: '关于星瞳', icon: 'info-circle' }
    ],
    safeguards: [
      { label: '监护人授权', icon: 'verified' },
      { label: '数据隔离', icon: 'secure' },
      { label: '最小化采集', icon: 'filter' },
      { label: '访问控制', icon: 'lock-on' },
      { label: '删除机制', icon: 'delete' }
    ]
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 4 })
    }
    this.setData({
      isMock: app.isMock(),
      childCount: app.globalData.children.length,
      recordCount: app.globalData.records.length,
      taskCount: app.globalData.tasks.length
    })
  },

  onMenuTap(e) {
    const { url, type } = e.currentTarget.dataset
    if (type === 'switch') wx.switchTab({ url })
    else wx.navigateTo({ url })
  },

  onSupportTap(e) {
    const id = e.currentTarget.dataset.id
    const titles = {
      profile: '个人信息',
      privacy: '隐私政策',
      feedback: '意见反馈',
      about: '关于星瞳'
    }
    wx.showModal({
      title: titles[id],
      content: id === 'about'
        ? '星瞳是面向儿童家庭的公益性行为观察与记录平台，永久免费。第一阶段仅提供观察记录与可视化，不涉及医学筛查或诊断。'
        : '该功能将在后续版本完善，敬请期待。',
      showCancel: false
    })
  }
})
