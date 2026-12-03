const app = getApp()
const communityData = require('../../utils/community-data.js')
const accountApi = require('../../utils/account.js')

const DEFAULT_AVATAR = require('../../utils/assets.js').getAsset('starBubble')

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    defaultAvatar: DEFAULT_AVATAR,
    avatar: DEFAULT_AVATAR,
    displayName: '星瞳家长',
    isLoggedIn: false,
    childCount: 0,
    recordCount: 0,
    taskCount: 0,
    collectedCount: 0,
    myCommentCount: 0,
    unreadCount: 0,
    interactionMenus: [],
    menus: [
      { id: 'activity', label: '活动视图', icon: 'calendar', desc: '周视图 / 月视图查看安排', url: '/pages/activity/activity', type: 'navigate' },
      { id: 'children', label: '儿童档案', icon: 'user', desc: '管理多个儿童档案', url: '/pages/children/children', type: 'navigate' },
      { id: 'history', label: '历史记录', icon: 'time', desc: '查询与筛选全部记录', url: '/pages/history/history', type: 'navigate' },
      { id: 'stats', label: '行为统计', icon: 'chart-bar', desc: '频次、维度与场景分析', url: '/pages/stats/stats', type: 'switch' },
      { id: 'trend', label: '趋势分析', icon: 'chart-line', desc: '随时间观察行为变化', url: '/pages/trend/trend', type: 'navigate' },
      { id: 'community', label: '科普圈', icon: 'chat', desc: '科学知识分享与家长交流', url: '/pages/community/community', type: 'switch' }
    ],
    supportMenus: [
      { id: 'account', label: '登录 / 切换账号', icon: 'user', url: '/pages/mine/account/account', type: 'navigate' },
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
    const account = accountApi.getCurrentAccount()
    const collectedCount = communityData.getCollectedIds().length
    const myCommentCount = communityData.getMyComments().length
    const unreadCount = communityData.getUnreadCount()
    this.setData({
      avatar: account && account.avatar ? account.avatar : DEFAULT_AVATAR,
      displayName: account ? account.nickname : '星瞳家长',
      isLoggedIn: !!account,
      isMock: app.isMock(),
      childCount: app.globalData.children.length,
      recordCount: app.globalData.records.length,
      taskCount: app.globalData.tasks.length,
      collectedCount: collectedCount,
      myCommentCount: myCommentCount,
      unreadCount: unreadCount,
      interactionMenus: [
        {
          id: 'favorites',
          label: '我的收藏',
          icon: 'star',
          desc: '收藏的科普内容',
          url: '/pages/mine/favorites/favorites',
          badge: 0
        },
        {
          id: 'comments',
          label: '我的评论',
          icon: 'chat',
          desc: '我的分享与回复',
          url: '/pages/mine/comments/comments',
          badge: 0
        },
        {
          id: 'replies',
          label: '回复我的',
          icon: 'notification',
          desc: unreadCount ? '有新的家长回复' : '查看家长回复',
          url: '/pages/mine/replies/replies',
          badge: unreadCount
        }
      ]
    })
  },

  onMenuTap(e) {
    const { url, type } = e.currentTarget.dataset
    if (type === 'switch') wx.switchTab({ url })
    else wx.navigateTo({ url })
  },

  onSupportTap(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.supportMenus.filter((menu) => menu.id === id)[0]
    if (item && item.url) {
      wx.navigateTo({ url: item.url })
      return
    }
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
  },

  onHeroTap() {
    wx.navigateTo({ url: '/pages/mine/account/account' })
  }
})
