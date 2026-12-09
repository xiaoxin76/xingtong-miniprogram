// 登录页：小程序启动后的入口，未登录无法进入任何业务页面
const accountApi = require('../../utils/account.js')
const wxAuth = require('../../utils/wx-auth.js')
const authGuard = require('../../utils/auth-guard.js')
const assets = require('../../utils/assets.js')

Page({
  data: {
    statusBarHeight: 20,
    logo: assets.getAsset('starBubble'),
    defaultAvatar: assets.getAsset('starBubble'),
    loading: false,
    // 是否已勾选用户协议与隐私政策
    agreed: false,
    // login：还没登录；profile：已拿到 openid，补全头像昵称
    step: 'login',
    openid: '',
    nickname: '',
    avatar: '',
    saving: false
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    const current = accountApi.getCurrentAccount()
    if (!current) return
    if (authGuard.isProfileReady()) {
      authGuard.toHome()
      return
    }
    // 已经有微信登录态但还没确认头像昵称（例如旧版本跳过过），直接停在授权这一步
    this.setData({
      step: 'profile',
      openid: current.id,
      nickname: current.nickname === authGuard.PLACEHOLDER_NICKNAME ? '' : (current.nickname || ''),
      avatar: current.avatar || ''
    })
  },

  // 协议勾选
  onToggleAgree() {
    this.setData({ agreed: !this.data.agreed })
  },

  onOpenTerms() {
    wx.showModal({
      title: '用户协议',
      content: '星瞳是面向儿童家庭的公益性行为观察与记录平台，永久免费。使用过程中请勿上传他人隐私信息；平台提供的记录与统计仅作日常观察参考，不构成医学诊断或治疗建议。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  onOpenPrivacy() {
    wx.showModal({
      title: '隐私政策',
      content: '我们只保存你的微信 openid、昵称和头像，用于登录与展示；行为记录保存在你的账号下，可随时查看、修改或删除；不会向第三方 AI 服务发送姓名、头像、联系方式与原始照片视频。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  // 微信一键登录：云函数 login 取 openid 作为账号 id
  onWechatLogin() {
    if (this.data.loading) return
    if (!this.data.agreed) {
      wx.showToast({ title: '请先阅读并同意用户协议', icon: 'none' })
      return
    }
    if (!wxAuth.isCloudReady()) {
      this.showFallback()
      return
    }
    this.setData({ loading: true })
    wxAuth.ensureLogin().then((openid) => {
      if (!openid) {
        this.setData({ loading: false })
        this.showFallback()
        return null
      }
      this.setData({ openid: openid })
      return wxAuth.getProfile().then((profile) => {
        // 已有资料时预填，但仍然要用户当面确认一次头像昵称
        let nickname = (profile && profile.nickname) || ''
        if (nickname === authGuard.PLACEHOLDER_NICKNAME) nickname = ''
        const avatar = (profile && profile.avatarFileId) || ''
        this.setData({ loading: false, step: 'profile', nickname: nickname, avatar: avatar })
      })
    }).catch(() => {
      this.setData({ loading: false })
      wx.showToast({ title: '登录失败，请稍后重试', icon: 'none' })
    })
  },

  onChooseAvatar(e) {
    const temp = e && e.detail && e.detail.avatarUrl
    if (!temp) return
    this.setData({ avatar: temp })
  },

  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value })
  },

  // 补齐资料后进入首页；头像先传云存储，昵称写 users 集合
  onSubmitProfile() {
    if (this.data.saving) return
    const nickname = (this.data.nickname || '').trim()
    if (!nickname) {
      wx.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }
    if (nickname === authGuard.PLACEHOLDER_NICKNAME) {
      wx.showToast({ title: '请填写自己的昵称', icon: 'none' })
      return
    }
    const openid = this.data.openid || wxAuth.getOpenid()
    if (!openid) {
      this.showFallback()
      return
    }

    this.setData({ saving: true })
    wx.showLoading({ title: '保存中', mask: true })

    const avatar = this.data.avatar
    const needUpload = /^(http:\/\/tmp|wxfile:|https?:\/\/usr)/.test(avatar)
    const uploadTask = needUpload ? wxAuth.uploadAvatar(avatar) : Promise.resolve(avatar)

    uploadTask.then((fileId) => {
      return wxAuth.saveProfile(nickname, fileId || '').then(() => (fileId || ''))
    }).then((fileId) => {
      wx.hideLoading()
      accountApi.saveWechatAccount({ openid: openid, nickname: nickname, avatar: fileId })
      this.setData({ saving: false })
      wx.showToast({ title: '登录成功', icon: 'success' })
      setTimeout(() => authGuard.toHome(), 400)
    }).catch(() => {
      wx.hideLoading()
      this.setData({ saving: false })
      wx.showToast({ title: '保存失败，请稍后重试', icon: 'none' })
    })
  },

  showFallback() {
    wx.showModal({
      title: '微信登录暂不可用',
      content: '请先在云开发控制台开通云开发并部署 login、user 云函数，然后重新进入小程序登录。',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#2E6CD4'
    })
  }
})
