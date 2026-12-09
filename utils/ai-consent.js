// AI 数据授权（按登录账号隔离）
//
// 只记录“是否允许星瞳小助手读取行为记录”这一项，不保存任何行为数据。
// 未授权时，助手只发送问题文本，不发送统计与记录明细。

const account = require('./account.js')

const KEY = 'xingTongAiConsent'

const CONSENT_TEXT = '授权后，星瞳小助手会把以下内容发送给模型用于回答：\n' +
  '· 记录条数与四类分布\n' +
  '· 行为名称、类别、场景、日期时间与次数\n' +
  '· 你填写的观察描述（备注，最多 60 字）\n\n' +
  '不会发送：姓名、头像、联系方式、原始视频或照片。\n' +
  '你可以随时在「我的 - AI 数据授权」中撤销。'

function storageKey() {
  const id = account.getCurrentAccountId()
  return id ? KEY + '_' + id : KEY
}

function getState() {
  try {
    const value = wx.getStorageSync(storageKey())
    if (value && typeof value === 'object') {
      return {
        records: value.records === true,
        updatedAt: value.updatedAt || ''
      }
    }
  } catch (e) {
    // ignore
  }
  return { records: false, updatedAt: '' }
}

function isGranted() {
  return getState().records === true
}

function grant() {
  const state = { records: true, updatedAt: new Date().toISOString() }
  try {
    wx.setStorageSync(storageKey(), state)
  } catch (e) {
    // ignore
  }
  return state
}

function revoke() {
  const state = { records: false, updatedAt: new Date().toISOString() }
  try {
    wx.setStorageSync(storageKey(), state)
  } catch (e) {
    // ignore
  }
  return state
}

module.exports = {
  CONSENT_TEXT: CONSENT_TEXT,
  getState: getState,
  isGranted: isGranted,
  grant: grant,
  revoke: revoke
}
