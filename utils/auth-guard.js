// 登录守卫：需要登录才能进入的页面统一调用这里
// 说明：本地会话（storage）只决定「能不能进页面」，真正的数据权限仍由云函数按 OPENID 校验
const account = require('./account.js')
const wxAuth = require('./wx-auth.js')

const LOGIN_PAGE = '/pages/login/login'
const HOME_PAGE = '/pages/index/index'
// 跳过授权时的占位昵称，视同「还没填」
const PLACEHOLDER_NICKNAME = '微信用户'

function isLoggedIn() {
  return !!account.getCurrentAccountId()
}

// 微信登录只是拿到 openid，昵称头像必须用户在首次登录时确认
function isProfileReady() {
  const current = account.getCurrentAccount()
  if (!current) return false
  const nickname = (current.nickname || '').trim()
  return !!nickname && nickname !== PLACEHOLDER_NICKNAME
}

// 既能进页面，也完成了首次资料授权
function canEnter() {
  return isLoggedIn() && isProfileReady()
}

// 页面 onShow 第一行调用；返回 false 说明已跳转登录页，后续逻辑不要再执行
function guard() {
  if (canEnter()) return true
  wx.reLaunch({ url: LOGIN_PAGE })
  return false
}

// 登录成功后统一回首页
function toHome() {
  wx.switchTab({ url: HOME_PAGE })
}

// 退出登录：清掉本地会话与云登录缓存，回到登录页
function logoutAndToLogin() {
  account.logout()
  wxAuth.clearLogin()
  wx.reLaunch({ url: LOGIN_PAGE })
}

module.exports = {
  LOGIN_PAGE: LOGIN_PAGE,
  HOME_PAGE: HOME_PAGE,
  PLACEHOLDER_NICKNAME: PLACEHOLDER_NICKNAME,
  isLoggedIn: isLoggedIn,
  isProfileReady: isProfileReady,
  canEnter: canEnter,
  guard: guard,
  toHome: toHome,
  logoutAndToLogin: logoutAndToLogin
}
