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
    statusFilter: '',
    statusTabs: ['全部', '待开始', '进行中', '已完成', '已取消'],
    scenes: ['家庭', '幼儿园', '医院', '户外', '其他'],
    indicators: [],
    tasks: [],
    stats: { all: 0, '待开始': 0, '进行中': 0, '已完成': 0, '已取消': 0 },
    showForm: false,
    editingId: '',
    showDate: false,
    form: { title: '', scene: '家庭', indicatorIds: [], plannedAt: nowLocal(), description: '' }
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
    this.refresh()
  },

  refresh() {
    const all = app.getTasks()
    const filtered = this.data.statusFilter
      ? all.filter((t) => t.status === this.data.statusFilter)
      : all
    const statusKeys = {
      '待开始': 'pending',
      '进行中': 'ongoing',
      '已完成': 'done',
      '已取消': 'cancelled'
    }
    const tasks = filtered.map((t) => Object.assign({}, t, {
      timeText: app.formatTime(t.plannedAt),
      statusKey: statusKeys[t.status] || 'pending',
      indicatorNames: (t.indicatorIds || [])
        .map((id) => app.getIndicator(id))
        .filter(Boolean)
        .map((i) => i.name)
    }))
    this.setData({
      tasks,
      stats: app.getTaskStats(),
      isMock: app.isMock()
    })
    this.syncIndicators()
  },

  syncIndicators() {
    const ids = this.data.form.indicatorIds
    this.setData({
      indicators: app.globalData.indicators.map((i) => Object.assign({}, i, {
        selected: ids.indexOf(i.id) >= 0
      }))
    })
  },

  onFilterTap(e) {
    const value = e.currentTarget.dataset.value
    this.setData({ statusFilter: value === '全部' ? '' : value })
    this.refresh()
  },

  onAdd() {
    // 观察任务归属到当前儿童档案，没有档案时先建立
    if (!app.getCurrentChild()) {
      wx.showModal({
        title: '先建立儿童档案',
        content: '观察任务会归属到具体的儿童档案，建立后各页面只显示这个孩子的数据。',
        confirmText: '去建立',
        success: (res) => {
          if (res.confirm) wx.navigateTo({ url: '/pages/children/children' })
        }
      })
      return
    }
    this.setData({
      showForm: true,
      editingId: '',
      form: { title: '', scene: '家庭', indicatorIds: [], plannedAt: nowLocal(), description: '' }
    })
    this.syncIndicators()
  },

  onEdit(e) {
    const task = app.globalData.tasks.find((t) => t.id === e.currentTarget.dataset.id)
    if (!task) return
    const d = new Date(task.plannedAt)
    this.setData({
      showForm: true,
      editingId: task.id,
      form: {
        title: task.title,
        scene: task.scene,
        indicatorIds: task.indicatorIds || [],
        plannedAt: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
        description: task.description || ''
      }
    })
    this.syncIndicators()
  },

  onTitleChange(e) { this.setData({ 'form.title': e.detail.value }) },
  onDescChange(e) { this.setData({ 'form.description': e.detail.value }) },

  onSceneTap(e) { this.setData({ 'form.scene': e.currentTarget.dataset.value }) },

  onIndicatorTap(e) {
    const id = e.currentTarget.dataset.id
    const ids = this.data.form.indicatorIds.slice()
    const idx = ids.indexOf(id)
    if (idx >= 0) ids.splice(idx, 1)
    else ids.push(id)
    this.setData({ 'form.indicatorIds': ids })
    this.syncIndicators()
  },

  onDateOpen() { this.setData({ showDate: true }) },
  onDateConfirm(e) { this.setData({ 'form.plannedAt': e.detail.value, showDate: false }) },
  onDateCancel() { this.setData({ showDate: false }) },

  onSave() {
    const form = this.data.form
    if (!form.title.trim()) {
      wx.showToast({ title: '请填写任务名称', icon: 'none' })
      return
    }
    const payload = {
      title: form.title.trim(),
      scene: form.scene,
      indicatorIds: form.indicatorIds,
      plannedAt: new Date(form.plannedAt.replace(/-/g, '/')).toISOString(),
      description: form.description.trim(),
      childId: app.globalData.currentChildId
    }
    if (this.data.editingId) app.updateTask(this.data.editingId, payload)
    else app.addTask(payload)
    this.setData({ showForm: false })
    this.refresh()
    wx.showToast({ title: '任务已保存', icon: 'success' })
  },

  onStatus(e) {
    const { id, status } = e.currentTarget.dataset
    app.updateTask(id, { status })
    this.refresh()
    wx.showToast({ title: `已标记为${status}`, icon: 'success' })
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '删除任务',
      content: '确认删除该观察任务？',
      confirmColor: '#F26161',
      success: (res) => {
        if (!res.confirm) return
        app.deleteTask(id)
        this.refresh()
        wx.showToast({ title: '已删除', icon: 'success' })
      }
    })
  },

  onCancelForm() { this.setData({ showForm: false }) },
  onBack() { wx.navigateBack() },
  noop() {}
})
