// 云函数：微信登录
// 云开发环境下无需 wx.login + code2Session，直接取当前用户 openid
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async () => {
  const ctx = cloud.getWXContext()
  return {
    openid: ctx.OPENID || '',
    appid: ctx.APPID || '',
    unionid: ctx.UNIONID || ''
  }
}
