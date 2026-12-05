const app = getApp()

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const dayKey = (d) => {
  const date = new Date(d)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    dimensions: [],
    scenes: ['全部', '家庭', '幼儿园', '医院', '户外', '其他'],
    sources: [
      { value: '', label: '全部来源' },
      { value: '日常', label: '日常观察' },
      { value: '回忆', label: '家长回忆' },
      { value: '结构化', label: '结构化互动' },
      { value: '视频回看', label: '视频回看' }
    ],
    ranges: [
      { value: 7, label: '近 7 天' },
      { value: 30, label: '近 30 天' },
      { value: 0, label: '全部' }
    ],
    filters: { dimensionId: '', scene: '', source: '', days: 0, keyword: '' },
    total: 0,
    groups: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    this.setData({ dimensions: app.globalData.dimensions, isMock: app.isMock() })
    this.applyFilters()
  },

  applyFilters() {
    if (this._keywordTimer) {
      clearTimeout(this._keywordTimer)
      this._keywordTimer = null
    }
    const list = app.getFilteredRecords(app.globalData.currentChildId, this.data.filters)
    const map = {}
    const dimMap = {}
    app.globalData.dimensions.forEach((d) => { dimMap[d.id] = d })
    list.forEach((r) => {
      const key = dayKey(r.occurredAt)
      if (!map[key]) map[key] = []
      const dim = dimMap[r.dimensionId]
      map[key].push(Object.assign({}, r, {
        time: `${pad(new Date(r.occurredAt).getHours())}:${pad(new Date(r.occurredAt).getMinutes())}`,
        dimensionName: dim ? dim.name : '未分类',
        dimensionColor: dim ? dim.color : '#94A6BA',
        sourceText: r.source === '回忆' ? '家长回忆' : (r.source === '结构化' ? '结构化互动' : (r.source === '视频回看' ? '视频回看' : '日常观察'))
      }))
    })
    const groups = Object.keys(map).sort((a, b) => b.localeCompare(a)).map((date) => ({
      date,
      items: map[date]
    }))
    this.setData({ groups, total: list.length })
  },

  onKeyword(e) {
    const keyword = e.detail.value
    this.setData({ 'filters.keyword': keyword }, () => {
      if (this._keywordTimer) clearTimeout(this._keywordTimer)
      this._keywordTimer = setTimeout(() => {
        this._keywordTimer = null
        this.applyFilters()
      }, 250)
    })
  },

  onDimensionTap(e) {
    const id = e.currentTarget.dataset.id
    this.setData({ 'filters.dimensionId': this.data.filters.dimensionId === id ? '' : id })
    this.applyFilters()
  },

  onSceneTap(e) {
    const value = e.currentTarget.dataset.value
    this.setData({ 'filters.scene': value === '全部' ? '' : value })
    this.applyFilters()
  },

  onSourceTap(e) {
    this.setData({ 'filters.source': e.currentTarget.dataset.value })
    this.applyFilters()
  },

  onRangeTap(e) {
    this.setData({ 'filters.days': Number(e.currentTarget.dataset.value) })
    this.applyFilters()
  },

  onEdit(e) {
    wx.switchTab({ url: '/pages/records/records' })
    wx.setStorageSync('editing_record_id', e.currentTarget.dataset.id)
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '删除记录',
      content: '确认删除这条行为记录？',
      confirmColor: '#F26161',
      success: (res) => {
        if (!res.confirm) return
        app.deleteRecord(id)
        this.applyFilters()
        wx.showToast({ title: '已删除', icon: 'success' })
      }
    })
  },

  onBack() {
    wx.navigateBack()
  }
})
