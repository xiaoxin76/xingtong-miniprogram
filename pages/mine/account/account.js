const accountApi = require('../../../utils/account.js')
const wxAuth = require('../../../utils/wx-auth.js')

const DEFAULT_AVATAR = require('../../../utils/assets.js').getAsset('starBubble')

Page({
  data: {
    statusBarHeight: 20,
    defaultAvatar: DEFAULT_AVATAR,
    mode: 'login',

    // 本地账号
    nickname: '',
    phone: '',
    code: '',
    smsCode: '',
    countdown: 0,
    password: '',
    confirmPassword: '',
    avatar: '',
    accounts: [],
    currentId: '',
    currentAccount: null,
    isWechatAccount: false,
    // 微信资料默认只读展示，点「修改头像昵称」才展开编辑
    editingProfile: false,

    // 微信登录
    openid: '',
    cloudReady: false,
    wechatLoading: false,
    saving: false
  },

  onLoad(options) {
    const sys = wx.getSystemInfoSync()
    const opt = options || {}
    this.setData({
      statusBarHeight: sys.statusBarHeight || 20,
      // 从设置页「账号与安全」进来时直接定位到切换账号
      mode: opt.mode === 'switch' || opt.mode === 'register' ? opt.mode : 'login'
    })
    this.silentLogin()
  },

  onShow() {
    this.refreshAccounts()
  },

  // 静默获取 openid，不弹授权框
  silentLogin() {
    wxAuth.ensureLogin().then((openid) => {
      this.setData({ openid: openid || '', cloudReady: !!openid })
      if (!openid) return
      wxAuth.getProfile().then((profile) => {
        if (!profile) return
        const current = accountApi.getCurrentAccount()
        if (current && current.id === openid) {
          accountApi.updateAccount(openid, {
            nickname: profile.nickname || current.nickname,
            avatar: profile.avatarFileId || current.avatar
          })
          this.refreshAccounts()
        }
      })
    })
  },

  refreshAccounts() {
    const currentId = accountApi.getCurrentAccountId()
    const current = accountApi.getCurrentAccount()
    this.setData({
      accounts: accountApi.getAccounts(),
      currentId: currentId,
      currentAccount: current,
      isWechatAccount: !!(current && current.source === 'wechat')
    })
  },

  onModeTap(e) {
    this.setData({ mode: e.currentTarget.dataset.mode })
  },

  // ---------- 微信登录 ----------
  onWechatLogin() {
    if (this.data.wechatLoading) return
    this.setData({ wechatLoading: true })

    wxAuth.ensureLogin().then((openid) => {
      if (!openid) {
        this.setData({ wechatLoading: false })
        wx.showModal({
          title: '云开发未就绪',
          content: '请先在开发者工具中开通云开发并部署 login、user 云函数，或继续使用本地账号登录。',
          showCancel: false,
          confirmText: '知道了',
          confirmColor: '#2E6CD4'
        })
        return
      }
      return wxAuth.getProfile().then((profile) => {
        const account = accountApi.saveWechatAccount({
          openid: openid,
          nickname: (profile && profile.nickname) || '',
          avatar: (profile && profile.avatarFileId) || ''
        })
        this.setData({ wechatLoading: false, openid: openid, cloudReady: true })
        this.refreshAccounts()
        if (account) {
          this.setData({
            nickname: account.nickname === '微信用户' ? '' : account.nickname,
            avatar: account.avatar || ''
          })
        }
        wx.showToast({ title: '登录成功', icon: 'success' })
      })
    })
  },

  // 头像：从相册 / 相机 / 微信头像选择，得到临时路径，保存时再上传
  onEditProfile() {
    const current = accountApi.getCurrentAccount()
    this.setData({
      editingProfile: true,
      nickname: current ? (current.nickname || '') : '',
      avatar: current ? (current.avatar || '') : ''
    })
  },

  onCancelEditProfile() {
    this.setData({ editingProfile: false, nickname: '', avatar: '' })
  },

  onChooseAvatar(e) {
    const temp = e && e.detail && e.detail.avatarUrl
    if (!temp) return
    this.setData({ avatar: temp })
  },

  onNicknameChange(e) {
    this.setData({ nickname: e.detail.value })
  },

  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value })
  },

  onSaveProfile() {
    if (this.data.saving) return
    const openid = this.data.openid || wxAuth.getOpenid()
    if (!openid) {
      wx.showToast({ title: '请先完成微信登录', icon: 'none' })
      return
    }
    const nickname = (this.data.nickname || '').trim()
    if (!nickname) {
      wx.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }

    this.setData({ saving: true })
    wx.showLoading({ title: '保存中', mask: true })

    const avatar = this.data.avatar
    const uploadTask = /^(http:\/\/tmp|wxfile:|https?:\/\/usr)/.test(avatar)
      ? wxAuth.uploadAvatar(avatar)
      : Promise.resolve(avatar)

    uploadTask.then((avatarFileId) => {
      const fileId = avatarFileId || avatar || ''
      return wxAuth.saveProfile(nickname, fileId).then((saved) => ({ saved, fileId }))
    }).then((result) => {
      wx.hideLoading()
      const fileId = (result.saved && result.saved.avatarFileId) || result.fileId
      accountApi.saveWechatAccount({
        openid: openid,
        nickname: nickname,
        avatar: fileId
      })
      this.refreshAccounts()
      this.setData({ saving: false, avatar: fileId, editingProfile: false })
      wx.showToast({ title: '已保存', icon: 'success' })
    }).catch(() => {
      wx.hideLoading()
      this.setData({ saving: false })
      wx.showToast({ title: '保存失败，请稍后重试', icon: 'none' })
    })
  },

  // ---------- 本地账号 ----------
  onPhoneInput(e) {
    this.setData({ phone: e.detail.value })
  },

  onCodeInput(e) {
    this.setData({ code: e.detail.value })
  },

  onGetCode() {
    if (this.data.countdown > 0) return
    const phone = (this.data.phone || '').trim()
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的手机号', icon: 'none' })
      return
    }
    const smsCode = String(Math.floor(100000 + Math.random() * 900000))
    this.setData({ smsCode: smsCode, countdown: 60 })
    wx.showModal({
      title: '验证码（演示）',
      content: '你的验证码是：' + smsCode,
      showCancel: false,
      confirmText: '知道了'
    })
    const that = this
    this.smsTimer = setInterval(function () {
      const next = that.data.countdown - 1
      if (next <= 0) {
        that.clearSmsTimer()
        that.setData({ countdown: 0 })
        return
      }
      that.setData({ countdown: next })
    }, 1000)
  },

  clearSmsTimer() {
    if (this.smsTimer) {
      clearInterval(this.smsTimer)
      this.smsTimer = null
    }
  },

  onUnload() {
    this.clearSmsTimer()
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value })
  },

  onConfirmInput(e) {
    this.setData({ confirmPassword: e.detail.value })
  },

  onLogin() {
    const nickname = (this.data.nickname || '').trim()
    const password = this.data.password || ''
    if (!nickname || !password) {
      wx.showToast({ title: '请填写昵称和密码', icon: 'none' })
      return
    }
    const account = accountApi.login(nickname, password)
    if (!account) {
      wx.showToast({ title: '昵称或密码不正确', icon: 'none' })
      return
    }
    this.refreshAccounts()
    wx.showToast({ title: '登录成功', icon: 'success' })
    setTimeout(function () {
      wx.navigateBack()
    }, 600)
  },

  onRegister() {
    const nickname = (this.data.nickname || '').trim()
    const password = this.data.password || ''
    const confirm = this.data.confirmPassword || ''
    const phone = (this.data.phone || '').trim()
    const code = (this.data.code || '').trim()
    if (!nickname) {
      wx.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的手机号', icon: 'none' })
      return
    }
    if (!this.data.smsCode) {
      wx.showToast({ title: '请先获取验证码', icon: 'none' })
      return
    }
    if (code !== this.data.smsCode) {
      wx.showToast({ title: '验证码不正确', icon: 'none' })
      return
    }
    if (password.length < 6) {
      wx.showToast({ title: '密码至少 6 位', icon: 'none' })
      return
    }
    if (password !== confirm) {
      wx.showToast({ title: '两次密码不一致', icon: 'none' })
      return
    }
    const account = accountApi.register(nickname, password, this.data.avatar, phone)
    if (!account) {
      wx.showToast({ title: '昵称或手机号已注册', icon: 'none' })
      return
    }
    this.setData({ smsCode: '', code: '', countdown: 0 })
    this.clearSmsTimer()
    this.refreshAccounts()
    wx.showToast({ title: '注册成功', icon: 'success' })
    setTimeout(function () {
      wx.navigateBack()
    }, 600)
  },

  onSwitchTap(e) {
    const id = e.currentTarget.dataset.id
    if (id === this.data.currentId) return
    const account = accountApi.switchAccount(id)
    if (!account) return
    this.refreshAccounts()
    wx.showToast({ title: '已切换账号', icon: 'success' })
  },

  onLogout() {
    accountApi.logout()
    wxAuth.clearLogin()
    this.refreshAccounts()
    wx.showToast({ title: '已退出登录', icon: 'none' })
    // 退出后回到登录页，未登录不能再回到业务页面
    setTimeout(function () {
      wx.reLaunch({ url: '/pages/login/login' })
    }, 400)
  },

  onBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
    } else {
      wx.switchTab({ url: '/pages/mine/mine' })
    }
  }
})
