// app.js
const mock = require('./utils/mock.js')

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const dateKey = (d) => {
  const date = d instanceof Date ? d : new Date(d)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// 行为记录本地缓存：只做本机持久化，不改变记录结构
const RECORD_STORAGE_KEY = 'xingTongBehaviorRecords'

App({
  globalData: {
    // 未配置云开发环境时默认为模拟数据模式；接入云开发后改为 false
    mockMode: true,
    cloudReady: false,
    // 部署 cloudfunctions/behavior 后置为 true，助手会额外合并云端只读记录
    recordCloudEnabled: false,
    // AI 网关开关：置为 false 时前端直接回落到云开发原生模型
    ai: {
      proxyEnabled: true,
      cloudFunction: 'ai-chat'
    },
    currentChildId: mock.children[0].id,
    children: mock.children.slice(),
    dimensions: mock.dimensions.slice(),
    indicators: mock.indicators.slice(),
    records: mock.records.slice(),
    tasks: mock.tasks.slice()
  },

  onLaunch() {
    // 先把本机缓存恢复出来，保证未联网时也能看到上一次的记录
    this.restoreRecords()

    // 云开发：初始化成功后，科普圈会走云函数读取真实数据；失败则自动回落到本地内容
    if (wx.cloud) {
      try {
        wx.cloud.init({ traceUser: true })
        this.globalData.cloudReady = true
      } catch (e) {
        this.globalData.cloudReady = false
      }
    }
  },

  // 读取本机缓存的行为记录（不存在时保留初始数据）
  restoreRecords() {
    try {
      const stored = wx.getStorageSync(RECORD_STORAGE_KEY)
      if (Array.isArray(stored)) {
        this.globalData.records = stored
        this.invalidateRecordCache()
      }
    } catch (e) {
      // 读取失败时继续使用内存数据，不影响页面渲染
    }
  },

  // 写回本机缓存：只在新增 / 修改 / 删除后调用，不参与任何数据统计
  persistRecords() {
    try {
      wx.setStorageSync(RECORD_STORAGE_KEY, this.globalData.records)
    } catch (e) {
      // 存储空间不足或权限异常时静默失败，内存数据仍然可用
    }
  },

  isMock() {
    return this.globalData.mockMode || !this.globalData.cloudReady
  },

  getCurrentChild() {
    const { children, currentChildId } = this.globalData
    return children.find((c) => c.id === currentChildId) || children[0] || null
  },

  switchChild(id) {
    if (this.globalData.children.some((c) => c.id === id)) {
      this.globalData.currentChildId = id
      return true
    }
    return false
  },

  getChildAge(child) {
    if (!child || !child.birthday) return ''
    const birth = new Date(child.birthday)
    const now = new Date()
    let years = now.getFullYear() - birth.getFullYear()
    const months = now.getMonth() - birth.getMonth()
    if (months < 0 || (months === 0 && now.getDate() < birth.getDate())) years--
    return years >= 0 ? `${years} 岁` : ''
  },

  getDimension(id) {
    return this.globalData.dimensions.find((d) => d.id === id) || null
  },

  getIndicator(id) {
    return this.globalData.indicators.find((i) => i.id === id) || null
  },

  invalidateRecordCache() {
    this._recordCache = null
  },

  getRecords(childId) {
    if (!this._recordCache) {
      this._recordCache = this.globalData.records
        .slice()
        .sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt))
    }
    const id = childId || this.globalData.currentChildId
    return this._recordCache.filter((r) => r.childId === id)
  },

  addRecord(record) {
    const item = Object.assign({}, record, {
      id: `rec_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      childId: record.childId || this.globalData.currentChildId,
      source: record.source || 'manual',
      createdAt: new Date().toISOString()
    })
    this.globalData.records.unshift(item)
    this.invalidateRecordCache()
    this.persistRecords()
    return item
  },

  updateRecord(id, patch) {
    const idx = this.globalData.records.findIndex((r) => r.id === id)
    if (idx < 0) return null
    this.globalData.records[idx] = Object.assign({}, this.globalData.records[idx], patch)
    this.invalidateRecordCache()
    this.persistRecords()
    return this.globalData.records[idx]
  },

  deleteRecord(id) {
    const idx = this.globalData.records.findIndex((r) => r.id === id)
    if (idx < 0) return false
    this.globalData.records.splice(idx, 1)
    this.invalidateRecordCache()
    this.persistRecords()
    return true
  },

  getStats(childId) {
    const records = this.getRecords(childId)
    const today = dateKey(new Date())
    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - 6)
    const weekStart = dateKey(weekAgo)
    let todayCount = 0
    let weekCount = 0
    const dimensions = new Set()
    records.forEach((r) => {
      const key = dateKey(r.occurredAt)
      if (key === today) todayCount++
      if (key >= weekStart) weekCount++
      dimensions.add(r.dimensionId)
    })
    return {
      today: todayCount,
      week: weekCount,
      total: records.length,
      dimensionCount: dimensions.size
    }
  },

  getTasks(childId) {
    const id = childId || this.globalData.currentChildId
    return this.globalData.tasks.filter((t) => t.childId === id)
  },

  getTaskStats(childId) {
    const tasks = this.getTasks(childId)
    return {
      all: tasks.length,
      '待开始': tasks.filter((t) => t.status === '待开始').length,
      '进行中': tasks.filter((t) => t.status === '进行中').length,
      '已完成': tasks.filter((t) => t.status === '已完成').length,
      '已取消': tasks.filter((t) => t.status === '已取消').length
    }
  },

  getRecordsInDays(childId, days) {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - (days - 1))
    cutoff.setHours(0, 0, 0, 0)
    const startKey = dateKey(cutoff)
    return this.getRecords(childId).filter((r) => dateKey(r.occurredAt) >= startKey)
  },

  getTrendSeries(childId, days) {
    const records = this.getRecordsInDays(childId, days)
    const countByDate = {}
    const timesByDate = {}
    records.forEach((r) => {
      const key = dateKey(r.occurredAt)
      countByDate[key] = (countByDate[key] || 0) + 1
      timesByDate[key] = (timesByDate[key] || 0) + Number(r.count || 1)
    })

    const labels = []
    const values = []
    const countValues = []
    const base = new Date()
    base.setDate(base.getDate() - (days - 1))
    for (let i = 0; i < days; i++) {
      const d = new Date(base)
      d.setDate(base.getDate() + i)
      const key = dateKey(d)
      labels.push(`${d.getMonth() + 1}/${d.getDate()}`)
      values.push(countByDate[key] || 0)
      countValues.push(timesByDate[key] || 0)
    }
    return { labels, values, countValues, total: records.length }
  },

  getIndicatorFrequency(childId, days, limit) {
    const records = this.getRecordsInDays(childId, days || 30)
    const map = {}
    records.forEach((r) => {
      const name = r.indicatorName || '未命名行为'
      map[name] = (map[name] || 0) + Number(r.count || 1)
    })
    return Object.keys(map)
      .map((name) => ({ name, value: map[name] }))
      .sort((a, b) => b.value - a.value)
      .slice(0, limit || 6)
  },

  getDimensionDistribution(childId, days) {
    const records = this.getRecordsInDays(childId, days || 30)
    const map = {}
    records.forEach((r) => {
      const key = r.dimensionId || 'unknown'
      map[key] = (map[key] || 0) + 1
    })
    return Object.keys(map).map((key) => {
      const dim = this.getDimension(key)
      return {
        name: dim ? dim.name : '未分类',
        value: map[key],
        color: dim ? dim.color : '#94A6BA'
      }
    }).sort((a, b) => b.value - a.value)
  },

  getSceneDistribution(childId, days) {
    const records = this.getRecordsInDays(childId, days || 30)
    const map = {}
    records.forEach((r) => {
      const key = r.scene || '未填写'
      map[key] = (map[key] || 0) + 1
    })
    return Object.keys(map)
      .map((name) => ({ name, value: map[name] }))
      .sort((a, b) => b.value - a.value)
  },

  getFilteredRecords(childId, filters) {
    const f = filters || {}
    let list = this.getRecords(childId)
    if (f.dimensionId) list = list.filter((r) => r.dimensionId === f.dimensionId)
    if (f.scene) list = list.filter((r) => r.scene === f.scene)
    if (f.source) list = list.filter((r) => r.source === f.source)
    if (f.days) list = this.getRecordsInDays(childId, f.days)
    if (f.keyword) {
      const kw = f.keyword.toLowerCase()
      list = list.filter((r) =>
        (r.indicatorName || '').toLowerCase().includes(kw) ||
        (r.note || '').toLowerCase().includes(kw)
      )
    }
    return list
  },

  addTask(task) {
    const item = Object.assign({}, task, {
      id: `task_${Date.now()}`,
      status: task.status || '待开始',
      createdAt: new Date().toISOString()
    })
    this.globalData.tasks.unshift(item)
    return item
  },

  updateTask(id, patch) {
    const idx = this.globalData.tasks.findIndex((t) => t.id === id)
    if (idx < 0) return null
    this.globalData.tasks[idx] = Object.assign({}, this.globalData.tasks[idx], patch)
    return this.globalData.tasks[idx]
  },

  deleteTask(id) {
    const idx = this.globalData.tasks.findIndex((t) => t.id === id)
    if (idx < 0) return false
    this.globalData.tasks.splice(idx, 1)
    return true
  },

  formatDate(isoStr) {
    if (!isoStr) return ''
    const d = new Date(isoStr)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  },

  addChild(child) {
    const item = Object.assign({}, child, {
      id: `child_${Date.now()}`,
      createdAt: new Date().toISOString()
    })
    this.globalData.children.unshift(item)
    return item
  },

  updateChild(id, patch) {
    const idx = this.globalData.children.findIndex((c) => c.id === id)
    if (idx < 0) return null
    this.globalData.children[idx] = Object.assign({}, this.globalData.children[idx], patch)
    return this.globalData.children[idx]
  },

  deleteChild(id) {
    const { children, records, tasks } = this.globalData
    const idx = children.findIndex((c) => c.id === id)
    if (idx < 0) return false
    children.splice(idx, 1)
    this.globalData.records = records.filter((r) => r.childId !== id)
    this.invalidateRecordCache()
    this.persistRecords()
    this.globalData.tasks = tasks.filter((t) => t.childId !== id)
    if (this.globalData.currentChildId === id) {
      this.globalData.currentChildId = children.length ? children[0].id : ''
    }
    return true
  },

  formatTime(isoStr) {
    if (!isoStr) return ''
    const d = new Date(isoStr)
    const today = dateKey(new Date())
    const key = dateKey(d)
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
    if (key === today) return `今天 ${time}`
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    if (key === dateKey(yesterday)) return `昨天 ${time}`
    return `${d.getMonth() + 1}月${d.getDate()}日 ${time}`
  }
})
