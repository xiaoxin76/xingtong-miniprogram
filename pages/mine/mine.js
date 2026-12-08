const app = getApp()
const communityData = require('../../utils/community-data.js')
const accountApi = require('../../utils/account.js')
const aiConsent = require('../../utils/ai-consent.js')
const aiHistory = require('../../utils/ai-history.js')

const DEFAULT_AVATAR = require('../../utils/assets.js').getAsset('starBubble')

const PRIVACY_TEXT = '1. 只读取当前登录账号下已授权儿童的行为记录；\n' +
  '2. 不同儿童的数据分开统计，不会混用；\n' +
  '3. 原始视频与照片不会上传给第三方 AI 服务；\n' +
  '4. 记录归你所有，可随时查看、修改或删除；\n' +
  '5. 星瞳只做日常观察记录与统计，不做疾病诊断或风险评估。'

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
      { id: 'privacy', label: '隐私与数据授权', icon: 'lock-on' },
      { id: 'aiConsent', label: 'AI 数据授权', icon: 'lock-on' },
      { id: 'aiHistory', label: 'AI 对话历史', icon: 'chat' },
      { id: 'feedback', label: '意见反馈', icon: 'chat' },
      { id: 'about', label: '关于星瞳', icon: 'info-circle' }
    ]
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 4 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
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
    if (id === 'aiConsent') {
      this.showAiConsent()
      return
    }
    if (id === 'aiHistory') {
      this.showAiHistory()
      return
    }
    const item = this.data.supportMenus.filter((menu) => menu.id === id)[0]
    if (item && item.url) {
      wx.navigateTo({ url: item.url })
      return
    }
    const titles = {
      profile: '个人信息',
      privacy: '隐私与数据授权',
      feedback: '意见反馈',
      about: '关于星瞳'
    }
    let content = '该功能将在后续版本完善，敬请期待。'
    if (id === 'privacy') content = PRIVACY_TEXT
    if (id === 'about') {
      content = '星瞳是面向儿童家庭的公益性行为观察与记录平台，永久免费。当前版本提供行为观察记录、数据统计与可视化，不涉及医学筛查或诊断。'
    }
    wx.showModal({
      title: titles[id],
      content: content,
      showCancel: false
    })
  },

  onHeroTap() {
    wx.navigateTo({ url: '/pages/mine/account/account' })
  },

  // AI 数据授权：查看说明 / 授权 / 撤销
  showAiConsent() {
    const granted = aiConsent.isGranted()
    const items = granted
      ? ['查看授权说明', '撤销 AI 数据授权']
      : ['允许 AI 读取行为记录', '查看授权说明']
    wx.showActionSheet({
      itemList: items,
      success: (res) => {
        const pick = items[res.tapIndex]
        if (pick === '允许 AI 读取行为记录') {
          aiConsent.grant()
          wx.showModal({
            title: '已授权',
            content: '星瞳小助手可以结合记录回答了。不会发送姓名、头像、联系方式、原始视频或记录备注。',
            showCancel: false
          })
          return
        }
        if (pick === '撤销 AI 数据授权') {
          aiConsent.revoke()
          wx.showModal({
            title: '已撤销授权',
            content: '后续回答不会再读取任何行为记录，只回答一般性问题。',
            showCancel: false
          })
          return
        }
        wx.showModal({
          title: 'AI 数据授权说明',
          content: aiConsent.CONSENT_TEXT,
          showCancel: false
        })
      }
    })
  },

  // AI 对话历史：查看 / 清空（仅本机）
  showAiHistory() {
    const count = aiHistory.count()
    const items = ['查看对话历史', count ? '清空对话历史（' + count + ' 条）' : '暂无对话历史']
    wx.showActionSheet({
      itemList: items,
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.navigateTo({ url: '/pages/ai-chat/ai-chat' })
          return
        }
        if (res.tapIndex === 1 && count) {
          wx.showModal({
            title: '清空对话历史',
            content: '仅删除本机保存的对话，行为记录不受影响。',
            confirmColor: '#F26161',
            success: (r) => {
              if (!r.confirm) return
              aiHistory.clear()
              wx.showToast({ title: '已清空', icon: 'success' })
            }
          })
        }
      }
    })
  }
})
