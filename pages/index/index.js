const app = getApp()
const assets = require('../../utils/assets.js')

const POSITION_KEY = 'xingTongCardArtPositions_v6'
const SIZE_KEY = 'xingTongKidSizes_v1'

const DEFAULT_SIZE = {
  records: 230,
  stats: 170,
  activity: 170
}

const SIZE_RANGE = {
  records: [110, 300],
  stats: [100, 210],
  activity: [100, 210]
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const round = (value) => Math.round(value)

const buildLayout = (windowWidth) => {
  const w = windowWidth || 375
  const rpx = w / 750
  const contentW = w - 56 * rpx
  const smallW = (contentW - 14 * rpx) / 2
  const cards = {
    records: { w: contentW, h: 300 * rpx },
    activity: { w: smallW, h: 280 * rpx },
    stats: { w: smallW, h: 280 * rpx }
  }
  const kidSizes = Object.assign({}, DEFAULT_SIZE)
  const defaults = {}
  const bounds = {}

  Object.keys(cards).forEach((key) => {
    const size = kidSizes[key] * rpx
    const card = cards[key]
    const defaultX = key === 'records' ? 16 * rpx : (card.w - size) / 2
    const defaultY = key === 'records' ? 10 * rpx : 8 * rpx
    defaults[key] = { x: round(defaultX), y: round(defaultY) }
    bounds[key] = { maxX: round(card.w - size), maxY: round(card.h - size) }
  })

  return { defaults, bounds, cards, kidSizes }
}

const FALLBACK_LAYOUT = buildLayout(375)

Page({
  data: {
    statusBarHeight: 20,
    assets: assets.getAssetMap(),
    isMock: true,
    greeting: '你好',
    editing: false,
    activeKid: '',
    resetTokens: {
      records: 0,
      stats: 0,
      activity: 0
    },

    entries: [
      { id: 'records', title: '行为记录', url: '/pages/records/records', tab: true },
      { id: 'stats', title: '数据分析', url: '/pages/stats/stats', tab: true },
      { id: 'activity', title: '观察任务', url: '/pages/activity/activity', tab: false }
    ],

    artPos: FALLBACK_LAYOUT.defaults,
    kidSizes: FALLBACK_LAYOUT.kidSizes
  },

  onLoad() {
    this.initPage()
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 0 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    }
    if (app && typeof app.isMock === 'function') {
      this.setData({ isMock: app.isMock() })
    }
  },

  onHide() {
    if (this._saveTimer) this.savePositions()
  },

  onUnload() {
    if (this._saveTimer) this.savePositions()
  },

  initPage() {
    const sys = wx.getSystemInfoSync()
    const windowWidth = sys.windowWidth || 375
    const layout = buildLayout(windowWidth)

    this._rpx = windowWidth / 750
    this._cards = layout.cards
    this._defaults = layout.defaults

    let saved = {}
    let savedSizes = {}
    try {
      saved = wx.getStorageSync(POSITION_KEY) || {}
      savedSizes = wx.getStorageSync(SIZE_KEY) || {}
    } catch (e) {
      saved = {}
      savedSizes = {}
    }

    const kidSizes = Object.assign({}, layout.kidSizes, savedSizes)
    const bounds = {}
    Object.keys(layout.cards).forEach((key) => {
      bounds[key] = this.boundsFor(key, kidSizes[key])
    })
    this._bounds = bounds

    const artPos = {
      records: this.readPos(saved.records, layout.defaults.records, bounds.records),
      stats: this.readPos(saved.stats, layout.defaults.stats, bounds.stats),
      activity: this.readPos(saved.activity, layout.defaults.activity, bounds.activity)
    }

    this._artPos = {
      records: { x: artPos.records.x, y: artPos.records.y },
      stats: { x: artPos.stats.x, y: artPos.stats.y },
      activity: { x: artPos.activity.x, y: artPos.activity.y }
    }

    const hour = new Date().getHours()
    let greeting = '你好'
    if (hour >= 5 && hour < 11) greeting = '早上好'
    else if (hour >= 11 && hour < 14) greeting = '中午好'
    else if (hour >= 14 && hour < 18) greeting = '下午好'
    else greeting = '晚上好'

    this.setData({
      statusBarHeight: sys.statusBarHeight || 20,
      greeting,
      artPos,
      kidSizes
    })
  },

  boundsFor(key, size) {
    const card = this._cards && this._cards[key]
    const rpx = this._rpx || (375 / 750)
    if (!card) return FALLBACK_LAYOUT.bounds[key]
    const px = size * rpx
    return {
      maxX: Math.max(0, round(card.w - px)),
      maxY: Math.max(0, round(card.h - px))
    }
  },

  readPos(saved, fallback, bounds) {
    if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
      return {
        x: round(clamp(saved.x, 0, bounds.maxX)),
        y: round(clamp(saved.y, 0, bounds.maxY))
      }
    }
    return { x: fallback.x, y: fallback.y }
  },

  savePositions() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer)
      this._saveTimer = null
    }
    try {
      wx.setStorageSync(POSITION_KEY, this._artPos || this.data.artPos)
      wx.setStorageSync(SIZE_KEY, this.data.kidSizes)
    } catch (e) {}
  },

  scheduleSavePositions() {
    if (this._saveTimer) clearTimeout(this._saveTimer)
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null
      try {
        wx.setStorageSync(POSITION_KEY, this._artPos || this.data.artPos)
        wx.setStorageSync(SIZE_KEY, this.data.kidSizes)
      } catch (e) {}
    }, 300)
  },

  onToggleEdit() {
    const editing = !this.data.editing
    if (!editing) this.savePositions()
    this.setData({ editing, activeKid: editing ? this.data.activeKid : '' })
  },

  onKidSelect(e) {
    if (!this.data.editing) return
    const key = e.detail.key
    if (this.data.activeKid !== key) {
      this.setData({ activeKid: key })
    }
  },

  onKidChange(e) {
    if (!this.data.editing) return
    const { key, x, y } = e.detail
    const size = this.data.kidSizes && this.data.kidSizes[key]
    if (!size) return
    const bounds = this.boundsFor(key, size)
    if (!this._artPos || !this._artPos[key] || !bounds) return

    const nextX = round(clamp(x, 0, bounds.maxX))
    const nextY = round(clamp(y, 0, bounds.maxY))

    this._artPos[key].x = nextX
    this._artPos[key].y = nextY

    if (this.data.activeKid !== key) {
      this.setData({ activeKid: key })
    }
    this.scheduleSavePositions()
  },

  onKidLongTap(e) {
    if (!this.data.editing) return
    const key = e.detail.key
    const fallback = (this._defaults && this._defaults[key]) || FALLBACK_LAYOUT.defaults[key]
    if (!fallback || !this._artPos || !this._artPos[key]) return

    this._artPos[key].x = fallback.x
    this._artPos[key].y = fallback.y
    this.savePositions()

    const patch = {}
    patch['artPos.' + key + '.x'] = fallback.x
    patch['artPos.' + key + '.y'] = fallback.y
    patch['kidSizes.' + key] = DEFAULT_SIZE[key]
    patch['resetTokens.' + key] = (this.data.resetTokens[key] || 0) + 1
    this.setData(patch)
    this.scheduleSavePositions()
  },

  onResizeKid(e) {
    if (!this.data.editing) return
    const key = this.data.activeKid || 'records'
    const delta = Number(e.currentTarget.dataset.delta) || 0
    const range = SIZE_RANGE[key] || [100, 220]
    const current = this.data.kidSizes[key] || DEFAULT_SIZE[key]
    const next = clamp(current + delta, range[0], range[1])

    const bounds = this.boundsFor(key, next)
    const pos = (this._artPos && this._artPos[key]) || FALLBACK_LAYOUT.defaults[key]
    const nextX = round(clamp(pos.x, 0, bounds.maxX))
    const nextY = round(clamp(pos.y, 0, bounds.maxY))

    this._artPos[key] = { x: nextX, y: nextY }

    const patch = {}
    patch['kidSizes.' + key] = next
    patch['artPos.' + key + '.x'] = nextX
    patch['artPos.' + key + '.y'] = nextY
    patch['resetTokens.' + key] = (this.data.resetTokens[key] || 0) + 1
    this.setData(patch)
    this.scheduleSavePositions()
  },

  onResetKid() {
    if (!this.data.editing) return
    const key = this.data.activeKid || 'records'
    this.onKidLongTap({ detail: { key } })
  },

  onEntryTap(e) {
    const { url, tab } = e.currentTarget.dataset
    if (!url) return
    const isTab = tab === true || tab === 'true'
    if (isTab) wx.switchTab({ url })
    else wx.navigateTo({ url })
  }
})
