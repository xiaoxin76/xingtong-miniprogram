const app = getApp()

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const nowLocal = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    segmentValue: 0,
    segmentOptions: [{ label: '记录表单', value: 0 }, { label: '最近记录', value: 1 }],
    dimensions: [],
    indicators: [],
    scenes: ['家庭', '医院', '户外', '其他'],
    textareaAutosize: { minHeight: 80, maxHeight: 160 },
    child: null,
    ageText: '',
    showDate: false,
    editingId: '',
    form: {
      dimensionId: 'dim_social',
      indicatorId: '',
      indicatorName: '',
      occurredAt: nowLocal(),
      count: 1,
      duration: 5,
      scene: '家庭',
      note: ''
    },
    recentRecords: [],
    quickItems: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 1 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    }
    this.refresh()
    const pendingId = wx.getStorageSync('editing_record_id')
    if (pendingId) {
      wx.removeStorageSync('editing_record_id')
      this.loadRecordForEdit(pendingId)
    }
  },

  refresh() {
    const child = app.getCurrentChild() || { nickname: '未选择档案', avatarText: '?' }
    const dimIndicators = app.globalData.indicators.filter((i) => i.dimensionId === this.data.form.dimensionId)
    const prevCounts = {}
    this.data.quickItems.forEach((q) => { prevCounts[q.id] = q.count })
    const quickItems = dimIndicators.slice(0, 4).map((i) => ({
      id: i.id,
      name: i.name,
      count: prevCounts[i.id] || 0
    }))
    const dimMap = {}
    app.globalData.dimensions.forEach((d) => { dimMap[d.id] = d })
    const recentRecords = app.getRecords().slice(0, 6).map((r) => {
      const dim = dimMap[r.dimensionId]
      return Object.assign({}, r, {
        timeText: app.formatTime(r.occurredAt),
        dimensionName: dim ? dim.name : '未分类',
        dimensionColor: dim ? dim.color : '#94A6BA'
      })
    })
    this.setData({
      isMock: app.isMock(),
      child,
      ageText: app.getChildAge(child),
      dimensions: app.globalData.dimensions,
      indicators: dimIndicators,
      quickItems,
      recentRecords
    })
  },

  onSegmentChange(e) {
    this.setData({ segmentValue: e.detail.value })
  },

  onDimensionTap(e) {
    const dimensionId = e.currentTarget.dataset.id
    const dim = app.getDimension(dimensionId)
    const form = Object.assign({}, this.data.form, {
      dimensionId,
      indicatorId: '',
      indicatorName: dim ? '' : this.data.form.indicatorName
    })
    this.setData({
      form,
      indicators: app.globalData.indicators.filter((i) => i.dimensionId === dimensionId)
    })
    this.refresh()
  },

  onIndicatorTap(e) {
    const id = e.currentTarget.dataset.id
    const indicator = app.getIndicator(id)
    this.setData({
      'form.indicatorId': id,
      'form.indicatorName': indicator ? indicator.name : ''
    })
  },

  onCustomName(e) {
    this.setData({ 'form.indicatorName': e.detail.value, 'form.indicatorId': '' })
  },

  onCountChange(e) {
    this.setData({ 'form.count': e.detail.value })
  },

  onDurationChange(e) {
    this.setData({ 'form.duration': e.detail.value })
  },

  onSceneTap(e) {
    this.setData({ 'form.scene': e.currentTarget.dataset.value })
  },

  onNoteChange(e) {
    this.setData({ 'form.note': e.detail.value })
  },

  onDateOpen() {
    this.setData({ showDate: true })
  },

  onDateConfirm(e) {
    const value = e.detail.value
    this.setData({ 'form.occurredAt': value, showDate: false })
  },

  onDateCancel() {
    this.setData({ showDate: false })
  },

  onQuickChange(e) {
    const index = e.currentTarget.dataset.index
    const items = this.data.quickItems.slice()
    if (!items[index]) return
    items[index] = Object.assign({}, items[index], { count: Number(e.detail.value) || 0 })
    this.setData({ quickItems: items })
  },

  onQuickSave() {
    const chosen = this.data.quickItems.filter((q) => q.count > 0)
    if (!chosen.length) {
      wx.showToast({ title: '请先设置次数', icon: 'none' })
      return
    }
    const occurredAt = new Date(this.data.form.occurredAt.replace(/-/g, '/')).toISOString()
    chosen.forEach((q) => {
      app.addRecord({
        indicatorId: q.id,
        indicatorName: q.name,
        dimensionId: this.data.form.dimensionId,
        occurredAt,
        count: q.count,
        duration: 0,
        scene: this.data.form.scene,
        note: '快捷计数',
        source: 'manual'
      })
    })
    this.setData({
      quickItems: this.data.quickItems.map((q) => Object.assign({}, q, { count: 0 }))
    })
    this.refresh()
    wx.showToast({ title: `已保存 ${chosen.length} 条`, icon: 'success' })
  },

  onSave() {
    const form = this.data.form
    if (!form.indicatorName.trim()) {
      wx.showToast({ title: '请选择或填写行为名称', icon: 'none' })
      return
    }
    const payload = {
      indicatorId: form.indicatorId,
      indicatorName: form.indicatorName.trim(),
      dimensionId: form.dimensionId,
      occurredAt: new Date(form.occurredAt.replace(/-/g, '/')).toISOString(),
      count: Number(form.count) || 1,
      duration: Number(form.duration) || 0,
      scene: form.scene,
      note: form.note.trim(),
      source: 'manual'
    }
    const wasEditing = !!this.data.editingId
    if (wasEditing) app.updateRecord(this.data.editingId, payload)
    else app.addRecord(payload)
    this.resetForm()
    this.refresh()
    wx.showToast({ title: wasEditing ? '已更新' : '记录已保存', icon: 'success' })
  },

  resetForm() {
    this.setData({
      editingId: '',
      form: {
        dimensionId: this.data.form.dimensionId,
        indicatorId: '',
        indicatorName: '',
        occurredAt: nowLocal(),
        count: 1,
        duration: 5,
        scene: '家庭',
        note: ''
      }
    })
  },

  onEdit(e) {
    this.loadRecordForEdit(e.currentTarget.dataset.id)
  },

  loadRecordForEdit(id) {
    const record = app.globalData.records.find((r) => r.id === id)
    if (!record) return
    const d = new Date(record.occurredAt)
    this.setData({
      segmentValue: 0,
      editingId: record.id,
      form: {
        dimensionId: record.dimensionId,
        indicatorId: record.indicatorId || '',
        indicatorName: record.indicatorName,
        occurredAt: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
        count: record.count,
        duration: record.duration,
        scene: record.scene,
        note: record.note || ''
      },
      indicators: app.globalData.indicators.filter((i) => i.dimensionId === record.dimensionId)
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 300 })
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
        this.refresh()
        wx.showToast({ title: '已删除', icon: 'success' })
      }
    })
  },

  onHistory() {
    wx.navigateTo({ url: '/pages/history/history' })
  }
})
