const ACCOUNTS_KEY = 'xingTongAccounts'
const SESSION_KEY = 'xingTongCurrentAccountId'

function getAccounts() {
  try {
    const value = wx.getStorageSync(ACCOUNTS_KEY)
    return Array.isArray(value) ? value : []
  } catch (e) {
    return []
  }
}

function saveAccounts(accounts) {
  try {
    wx.setStorageSync(ACCOUNTS_KEY, accounts)
  } catch (e) {
    // ignore storage failure
  }
}

function getCurrentAccountId() {
  try {
    return wx.getStorageSync(SESSION_KEY) || ''
  } catch (e) {
    return ''
  }
}

function getCurrentAccount() {
  const id = getCurrentAccountId()
  if (!id) return null
  return getAccounts().filter((item) => item.id === id)[0] || null
}

function register(nickname, password, avatar, phone) {
  const accounts = getAccounts()
  const name = (nickname || '').trim()
  const mobile = (phone || '').trim()
  if (accounts.some((item) => item.nickname === name)) return null
  if (mobile && accounts.some((item) => item.phone === mobile)) return null
  const account = {
    id: 'u_' + Date.now(),
    nickname: name,
    password: password,
    phone: mobile,
    avatar: avatar || '',
    createdAt: new Date().toISOString()
  }
  accounts.unshift(account)
  saveAccounts(accounts)
  try {
    wx.setStorageSync(SESSION_KEY, account.id)
  } catch (e) {
    // ignore storage failure
  }
  return account
}

function login(nickname, password) {
  const name = (nickname || '').trim()
  const account = getAccounts().filter((item) => item.nickname === name && item.password === password)[0]
  if (!account) return null
  try {
    wx.setStorageSync(SESSION_KEY, account.id)
  } catch (e) {
    // ignore storage failure
  }
  return account
}

function switchAccount(id) {
  const account = getAccounts().filter((item) => item.id === id)[0]
  if (!account) return null
  try {
    wx.setStorageSync(SESSION_KEY, account.id)
  } catch (e) {
    // ignore storage failure
  }
  return account
}

function updateAvatar(id, avatar) {
  const accounts = getAccounts()
  const index = accounts.findIndex((item) => item.id === id)
  if (index < 0) return null
  accounts[index] = Object.assign({}, accounts[index], { avatar: avatar })
  saveAccounts(accounts)
  return accounts[index]
}

function logout() {
  try {
    wx.removeStorageSync(SESSION_KEY)
  } catch (e) {
    // ignore storage failure
  }
}

module.exports = {
  getAccounts: getAccounts,
  getCurrentAccountId: getCurrentAccountId,
  getCurrentAccount: getCurrentAccount,
  register: register,
  login: login,
  switchAccount: switchAccount,
  updateAvatar: updateAvatar,
  logout: logout
}
