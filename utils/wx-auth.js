// 微信登录与资料：依赖云开发（云函数 login / user）
// 未开通云开发时所有方法返回空值，调用方回落到本地账号逻辑
let cachedOpenid = ''

function isCloudReady() {
  return !!(typeof wx !== 'undefined' && wx.cloud && typeof wx.cloud.callFunction === 'function')
}

function initCloud() {
  if (!isCloudReady()) return false
  try {
    if (typeof wx.cloud.init === 'function') wx.cloud.init({ traceUser: true })
    return true
  } catch (e) {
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
  }).catch(function () {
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
