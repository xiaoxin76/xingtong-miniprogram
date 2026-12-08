const app = getApp()

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const nowLocal = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const observationConfig = require('../../utils/observation-config.js')

const OBSERVATION_RESULTS = observationConfig.STATUSES

const MODULE_UI = {
  '01': {
    name: '社会情感互动',
    subtitle: '共同注意、呼名反应、情绪分享、模仿',
    icon: 'chat-bubble',
    color: '#2E6CD4'
  },
  '02': {
    name: '非语言沟通',
    subtitle: '目光接触、面部表情、手势与语言协调',
    icon: 'view-list',
    color: '#5C93E8'
  },
  '03': {
    name: '同伴交往与合作游戏',
    subtitle: '社交主动性、社交应答、同伴兴趣、合作游戏',
    icon: 'home',
    color: '#8FBBF3'
  },
  '04': {
    name: '重复行为与感觉反应',
    subtitle: '重复动作、固定玩法、局限兴趣、声音和触觉反应',
    icon: 'error-circle',
    color: '#F5A623'
  }
}

const CATEGORIES = observationConfig.MODULES.map((m) =>
  Object.assign({}, m, MODULE_UI[m.id] || { subtitle: '', icon: 'view-list', color: '#94A6BA' })
)

function moduleIdOf(record) {
  const raw = String(record.moduleId || record.dimensionId || '')
  return CATEGORIES.some((c) => c.id === raw) ? raw : ''
}

function firstLine(text) {
  return String(text || '').split('\n')[0].trim()
}

Page({
  data: {
    statusBarHeight: 20,
    segmentValue: 0,
    categories: CATEGORIES,
    activeCategory: '',
    activeCategoryName: '',
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    observationResults: OBSERVATION_RESULTS,
    sourceTypes: [
      { value: '日常', label: '日常观察' },
      { value: '回忆', label: '家长回忆' },
      { value: '结构化', label: '结构化互动' },
      { value: '视频回看', label: '视频回看' }
    ],
    promptMethods: ['无提示', '自然提示', '明确提示', '示范后'],
    dimensions: [],
    indicators: [],
    scenes: ['家庭', '幼儿园', '医院', '户外', '其他'],
    textareaAutosize: { minHeight: 80, maxHeight: 160 },
    showDate: false,
    editingId: '',
    form: {
      dimensionId: '01',
      indicatorId: '',
      indicatorName: '',
      occurredAt: nowLocal(),
      count: 1,
      duration: 5,
      scene: '家庭',
      sourceType: '日常',
      note: ''
    },
    recentRecords: [],
    quickItems: [],
    detailVisible: false,
    detailRecord: null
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
    const recentRecords = app.getRecords().slice(0, 3).map((r) => {
      const dim = dimMap[r.dimensionId]
      const mid = moduleIdOf(r)
      const cat = mid ? CATEGORIES.filter((c) => c.id === mid)[0] : null
      const desc = firstLine(r.note) || r.observationResultLabel || r.scene || '日常观察'
      return Object.assign({}, r, {
        timeText: app.formatTime(r.occurredAt),
        moduleLabel: cat ? cat.id + ' ' + cat.name : (dim ? dim.name : '未分类'),
        moduleColor: (cat && cat.color) || (dim && dim.color) || '#94A6BA',
        descText: desc
      })
    })
    this.setData({
      dimensions: app.globalData.dimensions,
      indicators: dimIndicators,
      quickItems,
      recentRecords
    })
  },

  onTabTap(e) {
    const value = Number(e.currentTarget.dataset.value) || 0
    if (value === this.data.segmentValue) return
    this.setData({ segmentValue: value })
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },

  noop() {},

  onRecordTap(e) {
    const id = e.currentTarget.dataset.id
    const record = this.data.recentRecords.filter((r) => r.id === id)[0]
    if (!record) return
    this.setData({ detailVisible: true, detailRecord: record })
  },

  onCloseDetail() {
    this.setData({ detailVisible: false })
  },

  onDetailEdit() {
    const record = this.data.detailRecord
    this.setData({ detailVisible: false })
    if (record) this.loadRecordForEdit(record.id)
  },

  onDetailDelete() {
    const record = this.data.detailRecord
    if (!record) return
    wx.showModal({
      title: '删除记录',
      content: '确认删除这条行为记录？',
      confirmColor: '#F26161',
      success: (res) => {
        if (!res.confirm) return
        app.deleteRecord(record.id)
        this.setData({ detailVisible: false, detailRecord: null })
        this.refresh()
        wx.showToast({ title: '已删除', icon: 'success' })
      }
    })
  },

  onCategoryTap(e) {
    const id = e.currentTarget.dataset.id
    const category = CATEGORIES.find((c) => c.id === id)
    const source = observationConfig.INDICATORS.filter((i) => i.moduleId === id)
    const questions = source.map((q) => Object.assign({}, q, {
      dimensionId: q.moduleId,
      title: q.title,
      description: q.description,
      result: '',
      prompt: '无提示',
      reason: ''
    }))
    if (!questions.length) {
      wx.showToast({ title: '该分类暂未配置题目', icon: 'none' })
      return
    }
    this.setData({
      activeCategory: id,
      activeCategoryName: category ? category.name : '',
      questions,
      currentIndex: 0,
      currentQuestion: questions[0]
    })
  },

  onBackCategories() {
    this.setData({
      activeCategory: '',
      activeCategoryName: '',
      questions: [],
      currentIndex: 0,
      currentQuestion: null
    })
  },

  onQuizChange(e) {
    const result = e.currentTarget.dataset.result
    const questions = this.data.questions.slice()
    const index = this.data.currentIndex
    if (!questions[index]) return
    questions[index] = Object.assign({}, questions[index], { result })
    this.setData({
      questions,
      currentQuestion: questions[index]
    })
  },

  onSourceTypeTap(e) {
    this.setData({ 'form.sourceType': e.currentTarget.dataset.value })
  },

  onPromptTap(e) {
    const value = e.currentTarget.dataset.value
    const questions = this.data.questions.slice()
    const index = this.data.currentIndex
    if (!questions[index]) return
    questions[index] = Object.assign({}, questions[index], { prompt: value })
    this.setData({
      questions,
      currentQuestion: questions[index]
    })
  },

  onReasonChange(e) {
    const value = e.detail.value
    const questions = this.data.questions.slice()
    const index = this.data.currentIndex
    if (!questions[index]) return
    questions[index] = Object.assign({}, questions[index], { reason: value })
    this.setData({
      questions,
      currentQuestion: questions[index]
    })
  },

  onPrevQuestion() {
    const index = this.data.currentIndex - 1
    if (index < 0) return
    this.setData({
      currentIndex: index,
      currentQuestion: this.data.questions[index]
    })
  },

  onNextQuestion() {
    const questions = this.data.questions.slice()
    const index = this.data.currentIndex
    const current = questions[index]
    if (!current || !current.result) {
      wx.showToast({ title: '请先选择本次观察结果', icon: 'none' })
      return
    }
    if ((current.result === 'NO_OPPORTUNITY' || current.result === 'NOT_APPLICABLE') && !current.reason) {
      wx.showToast({ title: '请填写无法判断/不适用的原因', icon: 'none' })
      return
    }
    if (index < questions.length - 1) {
      this.setData({
        currentIndex: index + 1,
        currentQuestion: questions[index + 1]
      })
      return
    }
    this.saveQuiz(questions)
  },

  saveQuiz(questions) {
    const occurredAt = new Date(this.data.form.occurredAt.replace(/-/g, '/')).toISOString()
    questions.forEach((q) => {
      const result = OBSERVATION_RESULTS.find((r) => r.key === q.result) || OBSERVATION_RESULTS[0]
      const extras = [
        q.prompt ? `提示方式：${q.prompt}` : '',
        q.reason ? `原因：${q.reason}` : ''
      ].filter(Boolean).join('\n')
      app.addRecord({
        indicatorId: q.id,
        indicatorName: q.title,
        dimensionId: q.moduleId,
        moduleId: q.moduleId,
        occurredAt,
        count: 1,
        duration: 0,
        scene: this.data.form.scene,
        note: `${q.description}\n本次观察结果：${result.label}${extras ? '\n' + extras : ''}`,
        source: this.data.form.sourceType,
        sourceType: this.data.form.sourceType,
        recordStatus: result.key,
        promptMethod: q.prompt || '无提示',
        reason: q.reason || '',
        observationResult: result.key,
        observationResultLabel: result.label,
        categoryId: this.data.activeCategory,
        categoryName: this.data.activeCategoryName
      })
    })
    this.onBackCategories()
    this.refresh()
    wx.showToast({ title: `已保存 ${questions.length} 题`, icon: 'success' })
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
        source: this.data.form.sourceType,
        sourceType: this.data.form.sourceType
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
      source: form.sourceType,
      sourceType: form.sourceType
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
        sourceType: this.data.form.sourceType,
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
      segmentValue: 1,
      detailVisible: false,
      editingId: record.id,
      form: {
        dimensionId: record.dimensionId,
        indicatorId: record.indicatorId || '',
        indicatorName: record.indicatorName,
        occurredAt: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
        count: record.count,
        duration: record.duration,
        scene: record.scene,
        sourceType: record.sourceType || '日常',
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
