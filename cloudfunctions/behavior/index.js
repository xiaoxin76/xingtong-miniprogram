// 云函数：behavior（只读）
//
// 职责：按当前 openid 与指定 childId 读取真实的儿童档案与行为记录。
// 约束：
// 1) 只提供查询动作，不提供新增 / 修改 / 删除，避免助手侧误改记录；
// 2) 所有查询强制加上 ownerId = 当前 openid，不同账号之间不会混用数据；
// 3) 集合不存在或未部署时返回结构化失败，由前端回落到本机记录。
//
// 需要的云数据库集合（字段与小程序记录结构保持一致）：
// - children：{ _id, ownerId, nickname, birthday, gender, avatarColor, avatarText }
// - behavior_records：{ _id, ownerId, childId, indicatorId, indicatorName,
//     dimensionId, occurredAt, count, duration, scene, note, source, recordStatus }
//
// 部署后在 app.js 的 globalData 中把 recordCloudEnabled 改为 true 即可启用。

const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const CHILDREN = 'children'
const RECORDS = 'behavior_records'
const MAX_LIMIT = 200

const RANGE_DAYS = { day: 1, week: 7, month: 30, year: 365 }

function startKeyOf(range) {
  const days = RANGE_DAYS[range]
  if (!days) return ''
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - (days - 1))
  return d
}

async function listChildren(openid) {
  try {
    const res = await db.collection(CHILDREN)
      .where({ ownerId: openid })
      .limit(MAX_LIMIT)
      .get()
    return { ok: true, data: res.data || [] }
  } catch (e) {
    return { ok: false, code: 'COLLECTION_UNAVAILABLE', data: [] }
  }
}

async function listRecords(openid, event) {
  const childId = event && event.childId
  if (!childId) return { ok: false, code: 'MISSING_CHILD_ID', data: [] }

  // 先确认该儿童属于当前账号，避免越权读取其他儿童
  try {
    const childRes = await db.collection(CHILDREN)
      .where({ _id: childId, ownerId: openid })
      .limit(1)
      .get()
    if (!childRes.data || !childRes.data.length) {
      return { ok: false, code: 'UNAUTHORIZED_CHILD', data: [] }
    }
  } catch (e) {
    return { ok: false, code: 'COLLECTION_UNAVAILABLE', data: [] }
  }

  const where = { ownerId: openid, childId: childId }
  const start = startKeyOf(event && event.range)
  if (start) {
    where.occurredAt = db.command.gte(start.toISOString())
  }

  try {
    const res = await db.collection(RECORDS)
      .where(where)
      .orderBy('occurredAt', 'desc')
      .limit(MAX_LIMIT)
      .get()
    return { ok: true, data: res.data || [] }
  } catch (e) {
    return { ok: false, code: 'COLLECTION_UNAVAILABLE', data: [] }
  }
}

exports.main = async (event) => {
  const openid = cloud.getWXContext().OPENID
  if (!openid) return { ok: false, code: 'NO_AUTH', data: [] }

  const action = event && event.action
  try {
    if (action === 'listChildren') return await listChildren(openid)
    if (action === 'listRecords') return await listRecords(openid, event)
    return { ok: false, code: 'UNKNOWN_ACTION', data: [] }
  } catch (e) {
    return { ok: false, code: 'SERVER_ERROR', data: [] }
  }
}
