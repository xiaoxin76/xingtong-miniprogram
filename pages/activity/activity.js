const app = getApp()

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parseKey = (s) => new Date(s.replace(/-/g, '/'))
const weekNames = ['一', '二', '三', '四', '五', '六', '日']
const EMPTY_DAY = { records: [], tasks: [], count: 0, times: 0 }

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    mode: 0,
    modes: [{ label: '周视图', value: 0 }, { label: '月视图', value: 1 }],
    anchor: '',
    selectedDate: '',
    title: '',
    weekDays: [],
    monthCells: [],
    weekLabels: [],
    weekValues: [],
    weekRecords: 0,
    weekTimes: 0,
    weekTasks: 0,
    dayItems: [],
    dayTotal: 0
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    const pending = wx.getStorageSync('activity_date')
    wx.removeStorageSync('activity_date')
    const today = keyOf(new Date())
    this.setData({
      statusBarHeight: sys.statusBarHeight || 20,
      anchor: pending || today,
      selectedDate: pending || today
    })
  },

  onShow() {
    this.setData({ isMock: app.isMock() })
    this.refresh()
  },

  onModeChange(e) {
    this.setData({ mode: e.detail.value })
    this.refresh()
  },

  onPrev() { this.shift(-1) },
  onNext() { this.shift(1) },

  onToday() {
    const today = keyOf(new Date())
    this.setData({ anchor: today, selectedDate: today })
    this.refresh()
  },

  shift(step) {
    const anchor = parseKey(this.data.anchor)
    if (this.data.mode === 0) anchor.setDate(anchor.getDate() + step * 7)
    else anchor.setMonth(anchor.getMonth() + step)
    this.setData({ anchor: keyOf(anchor), selectedDate: keyOf(anchor) })
    this.refresh()
  },

  onDayTap(e) {
    const date = e.currentTarget.dataset.date
    if (!date) return
    this.setData({ selectedDate: date })
    this.buildDayItems(date)
  },

  refresh() {
    this.buildDayIndex()
    this.setData({ title: this.data.mode === 0 ? '每周活动' : '月度活动' })
    if (this.data.mode === 0) this.buildWeek()
    else this.buildMonth()
    this.buildDayItems(this.data.selectedDate)
  },

  buildDayIndex() {
    const index = {}
    app.globalData.records.forEach((r) => {
      const date = app.formatDate(r.occurredAt)
      if (!index[date]) index[date] = { records: [], tasks: [], count: 0, times: 0 }
      const day = index[date]
      day.records.push(r)
      day.count += 1
      day.times += Number(r.count || 1)
    })
    app.globalData.tasks.forEach((t) => {
      const date = app.formatDate(t.plannedAt)
      if (!index[date]) index[date] = { records: [], tasks: [], count: 0, times: 0 }
      index[date].tasks.push(t)
    })
    this._dayIndex = index
  },

  dayOf(date) {
    return this._dayIndex[date] || EMPTY_DAY
  },

  countOf(date) {
    return this.dayOf(date).count
  },

  buildWeek() {
    const anchor = parseKey(this.data.anchor)
    const offset = (anchor.getDay() || 7) - 1
    const monday = new Date(anchor)
    monday.setDate(anchor.getDate() - offset)
    const weekDays = []
    const weekLabels = []
    const weekValues = []
    let weekRecords = 0
    let weekTimes = 0
    let weekTasks = 0
    const todayKey = keyOf(new Date())

    for (let i = 0; i < 7; i++) {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      const date = keyOf(d)
      const day = this.dayOf(date)
      weekRecords += day.count
      weekTimes += day.times
      weekTasks += day.tasks.length
      weekDays.push({
        date,
        day: d.getDate(),
        week: weekNames[i],
        count: day.count,
        isToday: date === todayKey
      })
      weekLabels.push(weekNames[i])
      weekValues.push(day.count)
    }

    this.setData({
      weekDays, weekLabels, weekValues, weekRecords, weekTimes, weekTasks,
      rangeText: `${weekDays[0].date} 至 ${weekDays[6].date}`
    })
  },

  buildMonth() {
    const anchor = parseKey(this.data.anchor)
    const y = anchor.getFullYear()
    const m = anchor.getMonth()
    const first = new Date(y, m, 1)
    const start = new Date(first)
    start.setDate(1 - ((first.getDay() || 7) - 1))

    const monthCells = []
    const todayKey = keyOf(new Date())
    for (let i = 0; i < 42; i++) {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      const date = keyOf(d)
      monthCells.push({
        date,
        day: d.getDate(),
        inMonth: d.getMonth() === m,
        isToday: date === todayKey,
        count: this.countOf(date)
      })
    }

    const monthPrefix = `${y}-${pad(m + 1)}-`
    let monthRecords = 0
    let monthTimes = 0
    let monthTasks = 0
    Object.keys(this._dayIndex).forEach((date) => {
      if (date.indexOf(monthPrefix) !== 0) return
      const day = this._dayIndex[date]
      monthRecords += day.count
      monthTimes += day.times
      monthTasks += day.tasks.length
    })

    this.setData({
      monthCells,
      rangeText: `${y} 年 ${m + 1} 月`,
      weekRecords: monthRecords,
      weekTimes: monthTimes,
      weekTasks: monthTasks
    })
  },

  buildDayItems(date) {
    const day = this.dayOf(date)
    const records = day.records
    const tasks = day.tasks
    const timeOf = (iso) => {
      const d = new Date(iso)
      return `${pad(d.getHours())}:${pad(d.getMinutes())}`
    }
    const items = []
    records.forEach((r) => {
      const dim = app.getDimension(r.dimensionId)
      items.push({
        id: r.id,
        type: 'record',
        time: timeOf(r.occurredAt),
        title: r.indicatorName,
        subtitle: `${dim ? dim.name : '未分类'} · ${r.scene} · ×${r.count}`,
        tag: r.source === 'manual' ? '手动' : (r.source === 'ai_candidate' ? 'AI 候选' : '已确认'),
        done: true
      })
    })
    tasks.forEach((t) => {
      items.push({
        id: t.id,
        type: 'task',
        time: timeOf(t.plannedAt),
        title: t.title,
        subtitle: `${t.scene} · ${t.status}`,
        tag: '任务',
        done: t.status === '已完成'
      })
    })
    items.sort((a, b) => a.time.localeCompare(b.time))
    this.setData({ dayItems: items, dayTotal: items.length })
  },

  onRecord() {
    wx.switchTab({ url: '/pages/records/records' })
  },

  onBack() { wx.navigateBack() }
})
