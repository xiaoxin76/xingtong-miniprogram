// 设置页：账号、隐私、通用功能集中在这里，主「我的」页面只保留核心功能
const aiConsent = require('../../../utils/ai-consent.js')
const aiHistory = require('../../../utils/ai-history.js')
const authGuard = require('../../../utils/auth-guard.js')

const PRIVACY_TEXT = '1. 只读取当前登录账号下已授权儿童的行为记录；\n' +
  '2. 不同儿童的数据分开统计，不会混用；\n' +
  '3. 只发送行为名称、场景、次数与你填写的观察描述给 AI，原始视频与照片不会上传；\n' +
  '4. 记录归你所有，可随时查看、修改或删除；\n' +
  '5. 星瞳只做日常观察记录与统计，不做疾病诊断或风险评估。'

Page({
  data: {
    statusBarHeight: 20,
    aiConsentText: '',
    aiHistoryText: '',
    storageText: ''
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (!authGuard.guard()) return
    this.refresh()
  },

  refresh() {
    const granted = aiConsent.isGranted()
    const historyCount = aiHistory.count()
    let storageText = ''
    try {
      const info = wx.getStorageInfoSync()
      storageText = (info.currentSize || 0) + ' KB'
    } catch (e) {
      storageText = ''
    }
    this.setData({
      aiConsentText: granted ? '已授权' : '未授权',
      aiHistoryText: historyCount ? historyCount + ' 条' : '暂无',
      storageText: storageText
    })
  },

  onBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
    } else {
      wx.switchTab({ url: '/pages/mine/mine' })
    }
  },

  onProfile() {
    wx.navigateTo({ url: '/pages/mine/account/account' })
  },

  onSwitchAccount() {
    wx.navigateTo({ url: '/pages/mine/account/account?mode=switch' })
  },

  // AI 数据授权：查看说明 / 授权 / 撤销
  onAiConsent() {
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
          this.refresh()
          wx.showModal({
            title: '已授权',
            content: '星瞳小助手可以结合记录回答了。不会发送姓名、头像、联系方式、原始视频或记录备注。',
            showCancel: false
          })
          return
        }
        if (pick === '撤销 AI 数据授权') {
          aiConsent.revoke()
          this.refresh()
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
  onAiHistory() {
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
              this.refresh()
              wx.showToast({ title: '已清空', icon: 'success' })
            }
          })
        }
      }
    })
  },

  onPrivacy() {
    wx.showModal({
      title: '隐私与数据授权',
      content: PRIVACY_TEXT,
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  onStorage() {
    let info = null
    try {
      info = wx.getStorageInfoSync()
    } catch (e) {
      info = null
    }
    const size = info ? info.currentSize : 0
    const count = info ? (info.keys || []).length : 0
    wx.showModal({
      title: '存储空间',
      content: '本机已使用 ' + size + ' KB，共 ' + count + ' 项缓存。\n\n行为记录与账号信息保存在本机，清理微信缓存会一并清除，请谨慎操作。',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  onFeedback() {
    wx.showModal({
      title: '意见反馈',
      content: '该功能将在后续版本完善，敬请期待。',
      showCancel: false
    })
  },

  onAbout() {
    wx.showModal({
      title: '关于星瞳',
      content: '星瞳是面向儿童家庭的公益性行为观察与记录平台，永久免费。当前版本提供行为观察记录、数据统计与可视化，不涉及医学筛查或诊断。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后需要重新用微信登录才能查看记录。',
      confirmText: '退出',
      confirmColor: '#F26161',
      success: (res) => {
        if (!res.confirm) return
        authGuard.logoutAndToLogin()
      }
    })
  }
})
