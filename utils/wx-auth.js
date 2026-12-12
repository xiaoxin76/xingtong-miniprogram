// 微信登录与资料：依赖云开发（云函数 login / user）
// 未开通云开发时所有方法返回空值，调用方回落到本地账号逻辑
let cachedOpenid = ''

function isCloudReady() {
  return !!(typeof wx !== 'undefined' && wx.cloud && typeof wx.cloud.callFunction === 'function')
}

// 与 app.js 使用同一个云开发环境：多环境账号必须指定 env，否则可能连到默认环境
function getEnvId() {
  try {
    const app = getApp()
    return (app && app.globalData && app.globalData.cloudEnvId) || ''
  } catch (e) {
    return ''
  }
}

function initCloud() {
  if (!isCloudReady()) return false
  try {
    const envId = getEnvId()
    if (typeof wx.cloud.init === 'function') {
      wx.cloud.init(envId ? { env: envId, traceUser: true } : { traceUser: true })
    }
    return true
  } catch (e) {
    console.error('[wx-cloud] 云开发初始化失败', e)
    return false
  }
}

function callFn(name, data) {
  if (!initCloud()) return Promise.resolve(null)
  return wx.cloud.callFunction({
    name: name,
    data: data || {}
  }).then(function (res) {
    return (res && res.result) || null
  }).catch(function (err) {
    // 控制台能看到具体原因：FunctionName not found / env not exist / -501000 等
    console.error('[wx-cloud] 云函数调用失败：' + name, err)
    return null
  })
}

// 静默获取 openid（微信登录）
function ensureLogin() {
  if (cachedOpenid) return Promise.resolve(cachedOpenid)
  return callFn('login').then(function (res) {
    if (res && res.openid) {
      cachedOpenid = res.openid
      return cachedOpenid
    }
    return ''
  })
}

function getOpenid() {
  return cachedOpenid
}

function clearLogin() {
  cachedOpenid = ''
}

function getProfile() {
  return callFn('user', { action: 'get' }).then(function (res) {
    return res && res.ok ? res.data : null
  })
}

function saveProfile(nickname, avatarFileId) {
  return callFn('user', {
    action: 'save',
    nickname: nickname || '',
    avatarFileId: avatarFileId || ''
  }).then(function (res) {
    return res && res.ok ? res.data : null
  })
}

// 头像临时文件上传到云存储，返回 fileID；失败返回空字符串
function uploadAvatar(tempPath) {
  if (!tempPath || !initCloud() || !wx.cloud.uploadFile) return Promise.resolve('')
  if (tempPath.indexOf('cloud://') === 0 || tempPath.indexOf('http://usr') === 0) {
    return Promise.resolve(tempPath)
  }
  const matched = tempPath.match(/\.([a-zA-Z0-9]+)$/)
  const ext = matched ? matched[1] : 'png'
  const cloudPath = 'avatars/' + (cachedOpenid || 'u') + '-' + Date.now() + '.' + ext
  return wx.cloud.uploadFile({
    cloudPath: cloudPath,
    filePath: tempPath
  }).then(function (res) {
    return (res && res.fileID) || ''
  }).catch(function () {
    return ''
  })
}

module.exports = {
  isCloudReady: isCloudReady,
  ensureLogin: ensureLogin,
  getOpenid: getOpenid,
  clearLogin: clearLogin,
  getProfile: getProfile,
  saveProfile: saveProfile,
  uploadAvatar: uploadAvatar
}
