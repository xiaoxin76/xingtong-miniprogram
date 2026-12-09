const app = getApp()
const communityData = require('../../utils/community-data.js')
const authGuard = require('../../utils/auth-guard.js')
const accountApi = require('../../utils/account.js')
const assets = require('../../utils/assets.js')

const DEFAULT_AVATAR = require('../../utils/assets.js').getAsset('starBubble')

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    defaultAvatar: DEFAULT_AVATAR,
    avatar: DEFAULT_AVATAR,
    displayName: '星瞳家长',
    isLoggedIn: false,
    collectedCount: 0,
    myCommentCount: 0,
    unreadCount: 0,
    // 当前档案：所有记录 / 统计都只显示这个孩子的数据
    currentChild: null,
    interactionMenus: [],
    menus: [
      { id: 'activity', label: '活动视图', icon: 'calendar', desc: '周视图 / 月视图查看安排', url: '/pages/activity/activity', type: 'navigate' },
      { id: 'children', label: '儿童档案', icon: 'user', desc: '管理多个儿童档案', url: '/pages/children/children', type: 'navigate' },
      { id: 'history', label: '历史记录', icon: 'time', desc: '查询与筛选全部记录', url: '/pages/history/history', type: 'navigate' },
      { id: 'stats', label: '行为统计', icon: 'chart-bar', desc: '频次、维度与场景分析', url: '/pages/stats/stats', type: 'switch' },
      { id: 'trend', label: '趋势分析', icon: 'chart-line', desc: '随时间观察行为变化', url: '/pages/trend/trend', type: 'navigate' },
      { id: 'community', label: '科普圈', icon: 'chat', desc: '科学知识分享与家长交流', url: '/pages/community/community', type: 'switch' }
    ]
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (!authGuard.guard()) return
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 4 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    }
    const account = accountApi.getCurrentAccount()
    const child = app.getCurrentChild()
    const collectedCount = communityData.getCollectedIds().length
    const myCommentCount = communityData.getMyComments().length
    const unreadCount = communityData.getUnreadCount()
    this.setData({
      avatar: account && account.avatar ? account.avatar : DEFAULT_AVATAR,
      displayName: account ? account.nickname : '星瞳家长',
      isLoggedIn: !!account,
      isMock: app.isMock(),
      currentChild: child ? Object.assign({}, child, {
        ageText: app.getChildAge(child),
        avatarImage: assets.getChildAvatar(child)
      }) : null,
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

  // 当前档案卡片：没有档案时直接去建立，有档案时去切换/编辑
  onChildTap() {
    wx.navigateTo({ url: '/pages/children/children' })
  },

  // 设置：账号切换、退出登录、隐私授权等都收进设置页
  onSettingsTap() {
    wx.navigateTo({ url: '/pages/mine/settings/settings' })
  },

  onHeroTap() {
    wx.navigateTo({ url: '/pages/mine/account/account' })
  }
})
