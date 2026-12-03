const accountApi = require('../../../utils/account.js')

const DEFAULT_AVATAR = '/assets/ip-star-bubble.png'

Page({
  data: {
    statusBarHeight: 20,
    defaultAvatar: DEFAULT_AVATAR,
    mode: 'login',
    nickname: '',
    phone: '',
    code: '',
    smsCode: '',
    countdown: 0,
    password: '',
    confirmPassword: '',
    avatar: '',
    accounts: [],
    currentId: ''
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    this.refreshAccounts()
  },

  refreshAccounts() {
    this.setData({
      accounts: accountApi.getAccounts(),
      currentId: accountApi.getCurrentAccountId()
    })
  },

  onModeTap(e) {
    this.setData({ mode: e.currentTarget.dataset.mode })
  },

  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value })
  },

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

  onChooseAvatar() {
    const that = this
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success(res) {
        const temp = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath
        if (!temp) return
        const matched = temp.match(/\.([a-zA-Z0-9]+)$/)
        const ext = matched ? matched[1] : 'png'
        const saved = wx.env.USER_DATA_PATH + '/avatar_' + Date.now() + '.' + ext
        try {
          const result = wx.getFileSystemManager().saveFileSync(temp, saved)
          that.setData({ avatar: result })
        } catch (e) {
          that.setData({ avatar: temp })
        }
      }
    })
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
    this.refreshAccounts()
    wx.showToast({ title: '已退出登录', icon: 'none' })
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
