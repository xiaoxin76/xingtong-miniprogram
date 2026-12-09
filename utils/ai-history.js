// 星瞳小助手 · 对话历史（仅本机，按账号隔离）
//
// 只保存展示所需的字段：id / role / content / scene / articleIds / quote / at。
// 不保存完整 system prompt、不保存记录明细，最多 60 条，支持分页与清空。

const account = require('./account.js')

const KEY = 'xingTongAiHistory'
const MAX = 60
const PAGE_SIZE = 10

function storageKey() {
  const id = account.getCurrentAccountId()
  return id ? KEY + '_' + id : KEY
}

function readAll() {
  try {
    const value = wx.getStorageSync(storageKey())
    if (Array.isArray(value)) return value.filter((item) => item && item.content)
  } catch (e) {
    // ignore
  }
  return []
}

function writeAll(list) {
  try {
    wx.setStorageSync(storageKey(), list.slice(-MAX))
  } catch (e) {
    // ignore
  }
}

function normalize(message) {
  const item = message || {}
  return {
    id: String(item.id || ('m_' + Date.now())),
    role: item.role === 'user' ? 'user' : 'ai',
    content: String(item.content || '').slice(0, 2000),
    scene: String(item.scene || '').slice(0, 20),
    articleIds: Array.isArray(item.articleIds) ? item.articleIds.slice(0, 3).map((id) => String(id).slice(0, 64)) : [],
    // 本轮引用的原话（只做展示回看）
    quote: item.quote && item.quote.text
      ? { text: String(item.quote.text).slice(0, 120), role: item.quote.role === 'ai' ? 'ai' : 'user' }
      : null,
    at: item.at || new Date().toISOString()
  }
}

// 按时间正序返回（旧的在前），最多 MAX 条
function all() {
  return readAll().map(normalize)
}

function append(message) {
  const item = normalize(message)
  if (!item.content) return item
  const list = readAll().filter((existing) => existing.id !== item.id)
  list.push(item)
  writeAll(list)
  return item
}

// page 从 0 开始：0 表示最新一页；返回正序，便于直接插入到消息列表顶部
function getPage(page, size) {
  const list = readAll()
  const pageSize = Math.max(1, Number(size) || PAGE_SIZE)
  const index = Math.max(0, Number(page) || 0)
  const end = Math.max(0, list.length - index * pageSize)
  const start = Math.max(0, end - pageSize)
  return {
    items: list.slice(start, end).map(normalize),
    total: list.length,
    hasMore: start > 0,
    page: index
  }
}

// 给模型用的最近 N 轮（不含系统提示），返回正序
function forModel(size) {
  const limit = Math.max(1, Number(size) || 8)
  return readAll().filter((item) => item.role === 'user' || item.role === 'ai').slice(-limit).map((item) => ({
    role: item.role === 'user' ? 'user' : 'assistant',
    content: String(item.content || '').slice(0, 800)
  }))
}

function clear() {
  try {
    wx.removeStorageSync(storageKey())
  } catch (e) {
    // ignore
  }
}

function count() {
  return readAll().length
}

module.exports = {
  MAX: MAX,
  PAGE_SIZE: PAGE_SIZE,
  all: all,
  append: append,
  getPage: getPage,
  forModel: forModel,
  clear: clear,
  count: count
}
