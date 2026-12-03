// 云函数：用户资料
// users 集合以 openid 作为 _id，保存昵称与头像
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const COLLECTION = 'users'

async function ensureCollection() {
  try {
    await db.createCollection(COLLECTION)
  } catch (e) {
    // 集合已存在时会报错，忽略
  }
}

async function getProfile(openid) {
  await ensureCollection()
  try {
    const res = await db.collection(COLLECTION).doc(openid).get()
    return res.data || null
  } catch (e) {
    return null
  }
}

async function saveProfile(openid, event) {
  await ensureCollection()
  const data = {
    nickname: (event.nickname || '').trim(),
    avatarFileId: event.avatarFileId || '',
    updatedAt: new Date().toISOString()
  }
  const exist = await getProfile(openid)
  if (exist) {
    await db.collection(COLLECTION).doc(openid).update({ data: data })
  } else {
    await db.collection(COLLECTION).add({
      data: Object.assign({ _id: openid, createdAt: data.updatedAt }, data)
    })
  }
  return Object.assign({ _id: openid }, data)
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID
  if (!openid) return { ok: false, error: 'no openid' }

  const action = event && event.action
  try {
    if (action === 'get') return { ok: true, data: await getProfile(openid) }
    if (action === 'save') return { ok: true, data: await saveProfile(openid, event) }
    return { ok: false, error: 'unknown action: ' + action }
  } catch (e) {
    return { ok: false, error: e.message || String(e) }
  }
}
