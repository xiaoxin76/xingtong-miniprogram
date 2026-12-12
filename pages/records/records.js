const app = getApp()
const authGuard = require('../../utils/auth-guard.js')
const scaleConfig = require('../../utils/scale-config.js')
const behaviorData = require('../../utils/behavior-data.js')
const behaviorStats = require('../../utils/behavior-stats.js')
const behaviorRecognize = require('../../utils/behavior-recognize.js')

const pad = (n) => (n < 10 ? '0' + n : '' + n)
const nowLocal = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const QUICK_UI_VERSION = '21+5 量表与 AI 识别版'

// 三个版面的标识：视频分析 / 维度观察 / 快速记录
const SEGMENTS = ['video', 'scale', 'quick']

const MODE_LABELS = {
  D: '自然观察（D）',
  T: '简单机会（T）',
  H: '日常回顾（H）'
}

const NA_PLACEHOLDERS = {
  NA_OPPORTUNITY: '例如：近一个月未接触同龄小朋友 / 近期缺少相关互动场景',
  NA_INAPPLICABLE: '例如：孩子目前尚无短语表达 / 肢体或月龄条件暂不适用',
  NA_UNCERTAIN: '例如：当时环境较吵或有遮挡 / 无法区分是分享还是单纯求助'
}

function firstLine(text) {
  return String(text || '').split('\n')[0].trim()
}

function splitDateTime(value) {
  const parts = String(value || '').split(' ')
  return { date: parts[0] || '', time: parts[1] || '' }
}

// 为快速记录的 AI 识别结果挂载对应观察项的「细节追问」与 0/1/2/不定档 快捷选项
function attachFollowUp(result, presetValue) {
  if (!result) return result
  const item = result.behaviorId ? scaleConfig.getItem(result.behaviorId) : null
  if (!item || !item.anchors) {
    return Object.assign({}, result, {
      followUpQuestion: '',
      followUpHint: '',
      followUpOptions: [],
      followUpValue: ''
    })
  }
  const isBehavior = item.type === 'behavior'
  const options = [
    {
      value: '0',
      score: 0,
      badge: '0 档',
      tag: isBehavior ? '未见明显影响' : '日常通常可见',
      label: item.anchors[0]
    },
    {
      value: '1',
      score: 1,
      badge: '1 档',
      tag: '偶发/需提示',
      label: item.anchors[1]
    },
    {
      value: '2',
      score: 2,
      badge: '2 档',
      tag: isBehavior ? '反复妨碍活动' : '多次机会仍少见',
      label: item.anchors[2]
    },
    {
      value: 'casual',
      score: null,
      badge: '不定档',
      tag: '仅单次留痕',
      label: '仅这一次偶发或普通日常玩耍，暂不定档'
    }
  ]
  return Object.assign({}, result, {
    followUpQuestion: item.question,
    followUpHint: item.validObserve || '',
    followUpOptions: options,
    followUpValue: presetValue !== undefined ? String(presetValue) : ''
  })
}

function buildAgeInfo(child) {
  if (!child || !child.birthday) {
    return {
      ageMonths: null,
      ageText: '未填写出生日期',
      bandId: '',
      bandLabel: '适用范围 16—72 月龄',
      focus: '请在儿童档案补充出生日期，系统会自动匹配对应月龄段的观察要点。',
      avoid: '',
      outOfRange: false
    }
  }
  const ageMonths = behaviorData.calcAgeMonths(child.birthday)
  const band = scaleConfig.getAgeBand(ageMonths)
  const outOfRange = ageMonths !== null && (ageMonths < scaleConfig.AGE_MIN_MONTHS || ageMonths > scaleConfig.AGE_MAX_MONTHS)
  return {
    ageMonths: ageMonths,
    ageText: ageMonths !== null ? ageMonths + ' 月龄' : '未填写出生日期',
    bandId: band ? band.id : '',
    bandLabel: band ? band.label + '工作分层' : (outOfRange ? '超出 16—72 月龄适用范围' : '16—72 月龄适用'),
    focus: band ? band.focus : '当前月龄超出本套观察条目适用范围（16—72 月龄），记录仅作日常留痕。',
    avoid: band ? band.avoid : '',
    outOfRange: outOfRange
  }
}

function buildCategoriesWithProgress(scaleSnapshot) {
  const dimMap = {}
  ;(scaleSnapshot && scaleSnapshot.dimensions || []).forEach((d) => {
    dimMap[d.id] = d
  })
  const coreCards = scaleConfig.DIMENSIONS.map((d) => {
    const snap = dimMap[d.id]
    const valid = snap ? snap.validCount : 0
    const answered = snap ? (snap.validCount + snap.naTotal) : 0
    return {
      id: d.id,
      code: d.code,
      name: d.name,
      subtitle: d.subtitle,
      icon: d.icon,
      color: d.color,
      totalItems: d.totalItems,
      progressText: `近30天已填 ${answered}/${d.totalItems} 题（有效 ${valid}）`
    }
  })
  const auxFilled = scaleSnapshot ? scaleSnapshot.filledAuxCount : 0
  coreCards.push({
    id: scaleConfig.AUX_GROUP.id,
    code: scaleConfig.AUX_GROUP.code,
    name: scaleConfig.AUX_GROUP.name,
    subtitle: scaleConfig.AUX_GROUP.subtitle,
    icon: scaleConfig.AUX_GROUP.icon,
    color: scaleConfig.AUX_GROUP.color,
    totalItems: scaleConfig.AUX_GROUP.totalItems,
    progressText: `已记录 ${auxFilled}/5 项 · 独立呈现`
  })
  return coreCards
}

// 近 30 天量表完成度：已填题数 / 21 项核心观察
function buildScaleProgress(scaleSnapshot) {
  const total = scaleConfig.CORE_ITEMS.length
  const snapMap = {}
  ;((scaleSnapshot && scaleSnapshot.dimensions) || []).forEach((d) => {
    snapMap[d.id] = d
  })

  let answered = 0
  let nextDimensionId = ''
  const dims = scaleConfig.DIMENSIONS.map((dim) => {
    const snap = snapMap[dim.id]
    let filled = 0
    if (snap) filled = (Number(snap.validCount) || 0) + (Number(snap.naTotal) || 0)
    if (filled > dim.totalItems) filled = dim.totalItems
    answered += filled
    if (!nextDimensionId && filled < dim.totalItems) nextDimensionId = dim.id
    return { id: dim.id, name: dim.name, filled: filled, totalItems: dim.totalItems }
  })

  if (answered > total) answered = total
  if (!nextDimensionId) nextDimensionId = scaleConfig.DIMENSIONS[0].id
  return {
    answered: answered,
    total: total,
    remaining: Math.max(0, total - answered),
    done: answered >= total,
    dims: dims,
    nextDimensionId: nextDimensionId
  }
}

Page({
  data: {
    statusBarHeight: 20,
    // 版面：video = 视频分析（S01/C05/S04），scale = 维度自评（二级，需指定维度），quick = 快速记录（AI 识别）
    // 默认停在快速记录，避免落在「维度自评但未选维度」的空状态
    segment: 'quick',
    // 视频分析：默认三项都勾选，上传后一次性联合分析
    videoTaskSelected: { s01: true, c05: true, s04: true },
    // 示例视频：把 mp4 按下面文件名放进 assets/videos/ 即可自动播放，
    // 文件不存在时自动退化为文字拍摄要点（binderror 处理），无需改代码
    exampleVideos: {
      s01: '/assets/videos/example-s01.mp4',
      c05: '/assets/videos/example-c05.mp4',
      s04: '/assets/videos/example-s04.mp4'
    },
    exampleTaskId: 's01',
    exampleErrorMap: {},
    // 视频分析三个任务：与 pages/video-analyze 的 tasks 参数对应
    videoTasks: [
      { id: 's01', code: 'S01', name: '呼名反应', icon: 'user-talk', desc: '叫名字后是否在 10 秒内转头看向声源' },
      { id: 'c05', code: 'C05', name: '挥手模仿', icon: 'check-circle', desc: '示范挥手后是否模仿同一动作' },
      { id: 's04', code: 'S04', name: '滚球轮替', icon: 'chat-bubble', desc: '来回顾次与是否主动把球推回' }
    ],
    // 维度自评（原「维度观察」）的完成度，用于快速记录页的入口提示与「继续做题」定位
    scaleProgress: { answered: 0, total: 21, remaining: 21, done: false, dims: [], nextDimensionId: '' },
    quickUiVersion: QUICK_UI_VERSION,
    scaleVersion: scaleConfig.SCALE_VERSION,
    ageInfo: buildAgeInfo(null),
    categories: buildCategoriesWithProgress(null),
    activeCategory: '',
    activeCategoryName: '',
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    // 只保留「有没有机会」这一层判断：无机会 / 有机会但无法判断
    naOptions: [
      { key: 'NA_OPPORTUNITY', shortLabel: 'NA①', label: 'NA① 无机会或机会不足' },
      { key: 'NA_UNCERTAIN', shortLabel: 'NA②', label: 'NA② 有机会但无法判断' }
    ],
    auxItems: [],
    // 自评只保留「近一月回顾」这一种口径，场景 / 提示程度由家长在备注里补充
    scenes: ['家庭', '幼儿园', '医院', '户外', '其他'],
    datePart: '',
    timePart: '',
    editingId: '',
    form: {
      occurredAt: nowLocal(),
      scene: '',
      sourceType: '近一个月日常回顾'
    },
    recentRecords: [],
    // 快速记录 · AI 自然语言识别
    aiText: '',
    aiRecognizing: false,
    aiSource: '',
    aiEngine: '',
    aiResults: [],
    aiNeedMore: false,
    aiMissing: '',
    aiExtracted: null,
    aiModel: null,
    aiError: '',
    aiScene: '家庭',
    // 修改识别结果弹层
    correctVisible: false,
    correctIndex: -1,
    correctDim: 'D1',
    correctCatalog: behaviorRecognize.getCatalog(),
    // 最近记录筛选弹层
    filterVisible: false,
    filterDimension: '',
    filterRange: 0,
    filterDimensions: scaleConfig.DIMENSIONS.map((d) => ({ id: d.id, name: d.short }))
      .concat([{ id: 'AUX', name: '辅助信息' }]),
    filterRanges: [
      { value: 0, label: '全部时间' },
      { value: 1, label: '今天' },
      { value: 7, label: '近 7 天' },
      { value: 30, label: '近一个月' }
    ],
    detailVisible: false,
    detailRecord: null
  },

  onLoad() {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    const dt = splitDateTime(this.data.form.occurredAt)
    this.setData({
      statusBarHeight: winInfo.statusBarHeight || 20,
      datePart: dt.date,
      timePart: dt.time
    })
  },
  onOpenVideoAnalyze(e) {
    if (typeof this.requireChild === 'function' && !this.requireChild()) return
    const task = String((e.currentTarget.dataset && e.currentTarget.dataset.task) || 's01').toLowerCase()
    wx.navigateTo({ url: '/pages/video-analyze/video-analyze?task=' + task })
  },

  // 勾选要分析的行为（至少留一项）
  onToggleVideoTask(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    const map = Object.assign({}, this.data.videoTaskSelected)
    map[id] = !map[id]
    if (!map.s01 && !map.c05 && !map.s04) {
      wx.showToast({ title: '至少保留一项行为', icon: 'none' })
      return
    }
    this.setData({ videoTaskSelected: map })
  },

  // 点上传区：从相册选视频，选完把视频和所选行为一起带进分析页
  onPickVideoFromAlbum() {
    this.startPickVideo(['album'])
  },

  // 「现在拍摄」：直接调起相机，最多录 60 秒
  onCaptureVideo() {
    this.startPickVideo(['camera'])
  },

  startPickVideo(sourceType) {
    if (typeof this.requireChild === 'function' && !this.requireChild()) return

    // 开发者工具跑在 PC 上，调不起摄像头，chooseMedia 会退化成「打开文件」对话框；
    // 真机（预览/体验版/正式版）才会直接打开相机，这里给模拟器一个明确提示。
    const info = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()
    const isDevtools = info && info.platform === 'devtools'
    if (isDevtools && sourceType.indexOf('camera') > -1) {
      wx.showModal({
        title: '模拟器无法调起摄像头',
        content: '「现在拍摄」需要在小程序真机预览或体验版里才会打开相机。这里先用本地视频文件模拟一次拍摄流程，可以吗？',
        confirmText: '选视频',
        cancelText: '取消',
        confirmColor: '#2E6CD4',
        success: (res) => {
          if (res.confirm) this.chooseVideo(['album'])
        }
      })
      return
    }
    this.chooseVideo(sourceType)
  },

  chooseVideo(sourceType) {
    const map = this.data.videoTaskSelected
    const ids = ['s01', 'c05', 's04'].filter((k) => map[k])
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: sourceType,
      maxDuration: 60,
      camera: 'back',
      compressed: true,
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) return
        const duration = Math.round((Number(file.duration) || 0) * 10) / 10
        wx.setStorageSync('video_analyze_pending', { path: file.tempFilePath, duration: duration })
        const tasks = ids.length === 3 ? 'all' : ids.join(',')
        wx.navigateTo({ url: '/pages/video-analyze/video-analyze?tasks=' + tasks })
      }
    })
  },

  // 示例视频加载失败（文件还没放进去）时，退化为文字要点
  onExampleVideoError() {
    const map = Object.assign({}, this.data.exampleErrorMap)
    map[this.data.exampleTaskId] = true
    this.setData({ exampleErrorMap: map })
  },

  onSwitchExampleTask(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    this.setData({ exampleTaskId: id })
  },

  // 示例说明：告诉家长怎么拍才可分析
  onShowExample() {
    wx.showModal({
      title: '示例：怎么拍一段可分析的视频',
      content: '1. 手机固定（靠墙或用支架），保证孩子全身在画面里，背景尽量简单；\n2. 光线充足、不要逆光，避免其他人频繁入镜；\n3. 先安静 2–3 秒，再发出指令（叫名字 / 示范挥手 / 推球），把孩子的反应完整录下来；\n4. 时长 10–30 秒即可，不剪辑、不加滤镜、不放大；\n5. 一次只拍一个行为，拍完回到这里直接上传。',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#2E6CD4'
    })
  },

  onShow() {
    if (!authGuard.guard()) return
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 1 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    }
    // 维度自评是二级流程，必须有明确的维度；否则（如上一次中途退出）回到快速记录，避免空白页
    if (this.data.segment === 'scale' && !this.data.activeCategory) {
      this.setData({ segment: 'quick' })
    }
    this.refresh()

    const pendingId = wx.getStorageSync('editing_record_id')
    if (pendingId) {
      wx.removeStorageSync('editing_record_id')
      this.loadRecordForEdit(pendingId)
      return
    }

    const openCat = wx.getStorageSync('open_record_category')
    if (openCat) {
      wx.removeStorageSync('open_record_category')
      this.setData({ segment: 'scale' }, () => {
        this.openCategory(openCat)
      })
      return
    }

    // 从数据分析页 / 首页的「量表自评」入口进来：直接进第一道未完成的题
    const openScale = wx.getStorageSync('open_record_scale')
    if (openScale) {
      wx.removeStorageSync('open_record_scale')
      this.openScale()
    }
  },

  refresh() {
    const child = app.getCurrentChild ? app.getCurrentChild() : null
    const ageInfo = buildAgeInfo(child)
    const rawRecords = app.getRecords() || []
    const monthRecords = behaviorData.filterByRange(
      behaviorData.mergeRecords(rawRecords),
      'month'
    )
    const scaleSnapshot = behaviorStats.buildScaleSnapshot(monthRecords)
    const categories = buildCategoriesWithProgress(scaleSnapshot)

    const list = this.applyFilters(rawRecords).slice(0, 6).map((raw) => {
      const r = behaviorData.normalizeRecord(raw) || raw
      const dimId = r.dimensionId || ''
      const dimName = behaviorRecognize.dimensionName(dimId)
      const dimColor = behaviorRecognize.dimensionColor(dimId)
      const summary = firstLine(raw.rawDescription || '') || r.scoreLabel || firstLine(r.note || '') || r.indicatorName || '未填写描述'

      let badgeText = '已记录'
      let badgeColor = '#3FB58C'
      if (r.dimensionId === 'AUX') {
        badgeText = r.auxStatus || '辅助信息'
        badgeColor = '#3FB58C'
      } else if (r.naCode) {
        badgeText = scaleConfig.getNaLabel(r.naCode).split(' ')[0] || 'NA'
        badgeColor = '#8C9BB0'
      } else if (r.score === 0 || r.score === 1 || r.score === 2) {
        badgeText = r.score + ' 档'
        badgeColor = r.score === 2 ? '#E08A2E' : (r.score === 1 ? '#2E6CD4' : '#3FB58C')
      } else {
        const status = raw.confirmStatus || 'confirmed'
        badgeText = status === 'corrected' ? '已修改' : (status === 'pending' ? '待确认' : '已确认')
        badgeColor = status === 'corrected' ? '#1E5DB8' : (status === 'pending' ? '#E6A23C' : '#3FB58C')
      }

      return Object.assign({}, raw, {
        dimensionId: dimId,
        score: r.score,
        naCode: r.naCode,
        naReason: r.naReason,
        subFieldNote: r.subFieldNote,
        auxStatus: r.auxStatus,
        timeText: app.formatTime(r.occurredAt),
        moduleLabel: dimName || '未分类',
        moduleColor: dimColor,
        summaryText: summary,
        behaviorLabel: (r.indicatorId ? r.indicatorId + ' ' : '') + (r.indicatorName || '未匹配行为'),
        statusLabel: badgeText,
        statusColor: badgeColor,
        descText: r.scoreLabel || firstLine(r.note) || r.scene || '日常观察'
      })
    })

    this._monthScaleSnapshot = scaleSnapshot
    this.setData({
      ageInfo: ageInfo,
      categories: categories,
      recentRecords: list,
      scaleProgress: buildScaleProgress(scaleSnapshot)
    })
  },

  applyFilters(records) {
    const dimensionId = this.data.filterDimension
    const range = Number(this.data.filterRange) || 0
    let list = records || []
    if (dimensionId) {
      list = list.filter((r) => behaviorData.normalizeDimensionId(r) === dimensionId)
    }
    if (range > 0) {
      const from = new Date()
      from.setHours(0, 0, 0, 0)
      if (range > 1) from.setDate(from.getDate() - (range - 1))
      const limit = from.getTime()
      list = list.filter((r) => {
        const t = behaviorData.parseTime(r.occurredAt)
        return !isNaN(t) && t >= limit
      })
    }
    return list
  },

  requireChild() {
    if (app.getCurrentChild()) return true
    wx.showModal({
      title: '先建立儿童档案',
      content: '行为记录会归属到具体的儿童档案，建立后各页面只显示这个孩子的数据。',
      confirmText: '去建立',
      success: (res) => {
        if (res.confirm) wx.navigateTo({ url: '/pages/children/children' })
      }
    })
    return false
  },

  // 维度自评是二级流程：直接进到第一道未完成的题，不再先选维度
  openScale() {
    if (!this.requireChild()) return
    const dimId = (this.data.scaleProgress && this.data.scaleProgress.nextDimensionId) || scaleConfig.DIMENSIONS[0].id
    const occurredAt = nowLocal()
    const dt = splitDateTime(occurredAt)
    this.setData({
      segment: 'scale',
      datePart: dt.date,
      timePart: dt.time,
      'form.occurredAt': occurredAt
    }, () => {
      this.openCategory(dimId)
    })
  },

  // 辅助信息（A01–A05，不计分）也走同一个二级流程
  openAuxFromQuick() {
    if (!this.requireChild()) return
    this.setData({ segment: 'scale' }, () => this.openAuxForm())
  },

  backToRecords() {
    this.setData({
      segment: 'quick',
      activeCategory: '',
      activeCategoryName: '',
      questions: [],
      currentIndex: 0,
      currentQuestion: null,
      auxItems: []
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },

  onTabTap(e) {
    const segment = String((e.currentTarget.dataset && e.currentTarget.dataset.segment) || '')
    // 只接受三个已知版面，避免出现「Tab 高亮了但没有任何版面匹配」的空白页
    if (SEGMENTS.indexOf(segment) < 0 || segment === this.data.segment) return
    if (!this.requireChild()) return
    // 切 Tab 时退出可能残留的维度逐题填写状态
    const payload = { segment: segment, activeCategory: '', activeCategoryName: '' }
    // 进入维度自评时刷新一次观察时间，避免沿用上次的时间
    if (segment === 'scale') {
      const occurredAt = nowLocal()
      const dt = splitDateTime(occurredAt)
      payload.datePart = dt.date
      payload.timePart = dt.time
      payload['form.occurredAt'] = occurredAt
    }
    this.setData(payload)
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },

  /* ---------------- 21+5 维度量表填写 ---------------- */

  onCategoryTap(e) {
    if (!this.requireChild()) return
    this.openCategory(e.currentTarget.dataset.id)
  },

  openCategory(id) {
    if (id === 'AUX') {
      this.openAuxForm()
      return
    }
    const dim = scaleConfig.getDimension(id)
    if (!dim) return
    const bandId = this.data.ageInfo.bandId
    const items = scaleConfig.getCoreItemsByDimension(id)
    const questions = items.map((item) => ({
      id: item.id,
      dimensionId: item.dimensionId,
      type: item.type,
      title: item.title,
      question: item.question,
      modeLabel: MODE_LABELS[item.mode] || '日常观察',
      validObserve: item.validObserve,
      pendingNote: item.pendingNote,
      ageHint: (bandId && item.ageNotes && item.ageNotes[bandId]) || '',
      languageGate: !!item.languageGate,
      subField: item.subField || null,
      anchorOptions: [
        { score: 0, badge: '0 档', label: item.anchors[0] },
        { score: 1, badge: '1 档', label: item.anchors[1] },
        { score: 2, badge: '2 档', label: item.anchors[2] }
      ],
      score: null,
      naCode: '',
      naNeedReason: false,
      naReason: '',
      subFieldNote: '',
      // 简化后不再让家长选提示程度，留空表示未记录
      prompt: '',
      note: ''
    }))
    this.setData({
      activeCategory: id,
      activeCategoryName: dim.name,
      activeCategoryCode: dim.code || '',
      questions: questions,
      currentIndex: 0,
      currentQuestion: questions[0]
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 150 })
  },

  openAuxForm() {
    const rawRecords = behaviorData.mergeRecords(app.getRecords() || [])
    const latestAux = {}
    rawRecords.forEach((r) => {
      if (r.dimensionId === 'AUX' && r.indicatorId && !latestAux[r.indicatorId]) {
        latestAux[r.indicatorId] = r
      }
    })

    const auxItems = scaleConfig.AUX_ITEMS.map((def) => {
      const prev = latestAux[def.id]
      const checkedList = (prev && prev.auxContexts) || []
      return {
        id: def.id,
        title: def.title,
        hint: def.hint,
        inputType: def.inputType,
        statusOptions: def.statusOptions || [],
        status: prev ? (prev.auxStatus || '') : '',
        contextItems: (def.contextOptions || []).map((name) => ({
          name: name,
          checked: checkedList.indexOf(name) >= 0
        })),
        meta: prev ? (prev.auxMeta || '') : '',
        note: prev ? (prev.note || '') : ''
      }
    })

    this.setData({
      activeCategory: 'AUX',
      activeCategoryName: scaleConfig.AUX_GROUP.name,
      auxItems: auxItems
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 150 })
  },

  // 不再有维度列表页：返回即退出自评，回到快速记录
  onBackCategories() {
    this.backToRecords()
  },

  onScoreTap(e) {
    const score = Number(e.currentTarget.dataset.score)
    const questions = this.data.questions.slice()
    const idx = this.data.currentIndex
    if (!questions[idx]) return
    questions[idx] = Object.assign({}, questions[idx], {
      score: score,
      naCode: '',
      naReason: ''
    })
    this.setData({ questions: questions, currentQuestion: questions[idx] })
  },

  onNaTap(e) {
    const naCode = e.currentTarget.dataset.code
    const questions = this.data.questions.slice()
    const idx = this.data.currentIndex
    if (!questions[idx]) return
    // 只有「有机会但无法判断」才需要补充说明；「无机会」点完即算填完，不再追问
    const needReason = naCode === 'NA_UNCERTAIN'
    questions[idx] = Object.assign({}, questions[idx], {
      score: null,
      naCode: naCode,
      naNeedReason: needReason,
      naReason: needReason ? (questions[idx].naReason || '') : '',
      naPlaceholder: NA_PLACEHOLDERS[naCode] || '请补充具体情况（选填）'
    })
    this.setData({ questions: questions, currentQuestion: questions[idx] })
  },

  onNaReasonInput(e) {
    const value = e.detail.value
    const questions = this.data.questions.slice()
    const idx = this.data.currentIndex
    if (!questions[idx]) return
    questions[idx] = Object.assign({}, questions[idx], { naReason: value })
    this.setData({ questions: questions, currentQuestion: questions[idx] })
  },

  onSubFieldInput(e) {
    const value = e.detail.value
    const questions = this.data.questions.slice()
    const idx = this.data.currentIndex
    if (!questions[idx]) return
    questions[idx] = Object.assign({}, questions[idx], { subFieldNote: value })
    this.setData({ questions: questions, currentQuestion: questions[idx] })
  },

  onQuestionNoteInput(e) {
    const value = e.detail.value
    const questions = this.data.questions.slice()
    const idx = this.data.currentIndex
    if (!questions[idx]) return
    questions[idx] = Object.assign({}, questions[idx], { note: value })
    this.setData({ questions: questions, currentQuestion: questions[idx] })
  },

  onPrevQuestion() {
    const idx = this.data.currentIndex - 1
    if (idx < 0) return
    this.setData({ currentIndex: idx, currentQuestion: this.data.questions[idx] })
    wx.pageScrollTo({ scrollTop: 0, duration: 120 })
  },

  onNextQuestion() {
    const questions = this.data.questions
    const idx = this.data.currentIndex
    const cur = questions[idx]
    if (!cur) return
    if (cur.score === null && !cur.naCode) {
      wx.showToast({ title: '请先选 0/1/2 或 NA', icon: 'none' })
      return
    }
    if (idx < questions.length - 1) {
      this.setData({ currentIndex: idx + 1, currentQuestion: questions[idx + 1] })
      wx.pageScrollTo({ scrollTop: 0, duration: 120 })
      return
    }
    this.saveScaleQuestions(questions)
  },

  saveScaleQuestions(questions) {
    const answered = (questions || []).filter((q) => q.score !== null || !!q.naCode)
    if (!answered.length) {
      wx.showToast({ title: '本维度暂无已填写条目', icon: 'none' })
      this.onBackCategories()
      return
    }
    const occurredAt = new Date().toISOString()
    const ageMonths = this.data.ageInfo.ageMonths

    answered.forEach((q) => {
      const isNa = !!q.naCode
      const anchorObj = !isNa ? q.anchorOptions.filter((a) => a.score === q.score)[0] : null
      const resultLabel = isNa
        ? scaleConfig.getNaLabel(q.naCode)
        : (q.score + ' 档：' + (anchorObj ? anchorObj.label : ''))
      const recordStatus = isNa ? q.naCode : ('SCORE_' + q.score)
      const noteParts = [
        q.note ? '观察备注：' + q.note : '',
        q.subField && q.subFieldNote ? (q.subField.label + '：' + q.subFieldNote) : '',
        isNa && q.naReason ? ('NA 原因说明：' + q.naReason) : '',
        q.prompt ? ('提示方式：' + q.prompt) : ''
      ].filter(Boolean)

      app.addRecord({
        indicatorId: q.id,
        indicatorName: q.title,
        dimensionId: q.dimensionId,
        moduleId: q.dimensionId,
        categoryId: q.dimensionId,
        categoryName: this.data.activeCategoryName,
        occurredAt: occurredAt,
        count: 1,
        duration: 0,
        scene: this.data.form.scene,
        source: this.data.form.sourceType,
        sourceType: this.data.form.sourceType,
        entryMode: 'scale',
        scaleVersion: scaleConfig.SCALE_VERSION,
        ageMonths: ageMonths,
        score: isNa ? null : q.score,
        scoreLabel: resultLabel,
        naCode: isNa ? q.naCode : '',
        naReason: isNa ? q.naReason : '',
        recordStatus: recordStatus,
        observationResult: recordStatus,
        observationResultLabel: resultLabel,
        promptMethod: q.prompt || '',
        subFieldKey: q.subField ? q.subField.key : '',
        subFieldNote: q.subFieldNote || '',
        note: noteParts.join('\n') || resultLabel
      })
    })

    const skipped = questions.length - answered.length
    this.onBackCategories()
    this.refresh()
    wx.showToast({
      title: skipped > 0 ? `已保存 ${answered.length} 题（${skipped} 题待补）` : `已保存 ${answered.length} 题`,
      icon: 'success'
    })
  },

  /* ---------------- 辅助信息（A01-A05，不计分） ---------------- */

  onAuxStatusTap(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const value = e.currentTarget.dataset.value
    const auxItems = this.data.auxItems.slice()
    if (!auxItems[idx]) return
    auxItems[idx] = Object.assign({}, auxItems[idx], { status: value })
    this.setData({ auxItems: auxItems })
  },

  onAuxContextTap(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const cidx = Number(e.currentTarget.dataset.cidx)
    const auxItems = this.data.auxItems.slice()
    if (!auxItems[idx] || !auxItems[idx].contextItems[cidx]) return
    const list = auxItems[idx].contextItems.slice()
    list[cidx] = Object.assign({}, list[cidx], { checked: !list[cidx].checked })
    auxItems[idx] = Object.assign({}, auxItems[idx], { contextItems: list })
    this.setData({ auxItems: auxItems })
  },

  onAuxMetaInput(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const auxItems = this.data.auxItems.slice()
    if (!auxItems[idx]) return
    auxItems[idx] = Object.assign({}, auxItems[idx], { meta: e.detail.value })
    this.setData({ auxItems: auxItems })
  },

  onAuxNoteInput(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const auxItems = this.data.auxItems.slice()
    if (!auxItems[idx]) return
    auxItems[idx] = Object.assign({}, auxItems[idx], { note: e.detail.value })
    this.setData({ auxItems: auxItems })
  },

  onSaveAux() {
    const items = this.data.auxItems || []
    const filled = items.filter((item) => {
      const hasCtx = item.contextItems && item.contextItems.some((c) => c.checked)
      return !!(item.status || item.meta || item.note || hasCtx)
    })
    if (!filled.length) {
      wx.showToast({ title: '请至少填写一项辅助信息', icon: 'none' })
      return
    }
    const occurredAt = new Date().toISOString()
    const ageMonths = this.data.ageInfo.ageMonths

    filled.forEach((item) => {
      const contexts = (item.contextItems || []).filter((c) => c.checked).map((c) => c.name)
      const summaryParts = [
        item.status ? item.status : '',
        contexts.length ? ('涉及情境：' + contexts.join('、')) : '',
        item.meta ? item.meta : '',
        item.note ? item.note : ''
      ].filter(Boolean)

      app.addRecord({
        indicatorId: item.id,
        indicatorName: item.title,
        dimensionId: 'AUX',
        moduleId: 'AUX',
        categoryId: 'AUX',
        categoryName: scaleConfig.AUX_GROUP.name,
        occurredAt: occurredAt,
        count: 1,
        duration: 0,
        scene: contexts[0] || '家庭',
        source: '辅助信息',
        sourceType: '辅助信息',
        entryMode: 'aux',
        scaleVersion: scaleConfig.SCALE_VERSION,
        ageMonths: ageMonths,
        recordStatus: 'AUX_INFO',
        observationResult: 'AUX_INFO',
        observationResultLabel: item.status || (contexts.length ? contexts.join('、') : '已记录'),
        auxStatus: item.status || '',
        auxContexts: contexts,
        auxMeta: item.meta || '',
        note: summaryParts.join('；')
      })
    })

    this.onBackCategories()
    this.refresh()
    wx.showToast({ title: `已保存 ${filled.length} 项辅助信息`, icon: 'success' })
  },

  /* ---------------- 最近记录筛选与详情 ---------------- */

  onFilterOpen() { this.setData({ filterVisible: true }) },
  onFilterClose() { this.setData({ filterVisible: false }) },
  onFilterDimension(e) {
    this.setData({ filterDimension: e.currentTarget.dataset.id || '' }, () => this.refresh())
  },
  onFilterRange(e) {
    this.setData({ filterRange: Number(e.currentTarget.dataset.value) || 0 }, () => this.refresh())
  },
  onFilterReset() {
    this.setData({ filterDimension: '', filterRange: 0 }, () => this.refresh())
  },
  noop() {},

  onRecordTap(e) {
    const id = e.currentTarget.dataset.id
    const record = this.data.recentRecords.filter((r) => r.id === id)[0]
    if (!record) return
    this.setData({ detailVisible: true, detailRecord: record })
  },

  onCloseDetail() { this.setData({ detailVisible: false }) },

  onDetailEdit() {
    const record = this.data.detailRecord
    this.setData({ detailVisible: false })
    if (!record) return
    if (record.dimensionId === 'AUX') {
      this.setData({ segment: 'scale' }, () => this.openAuxForm())
      return
    }
    this.loadRecordForEdit(record.id)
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

  /* ---------------- 快速记录：AI 自然语言识别 ---------------- */

  onAiInput(e) { this.setData({ aiText: e.detail.value, aiError: '' }) },
  onAiSceneTap(e) { this.setData({ aiScene: e.currentTarget.dataset.value }) },

  onAiReset() {
    this.setData({
      aiResults: [],
      aiNeedMore: false,
      aiMissing: '',
      aiExtracted: null,
      aiModel: null,
      aiError: '',
      aiSource: '',
      editingId: ''
    })
  },

  onRecognize() {
    if (!this.requireChild()) return
    const text = String(this.data.aiText || '').trim()
    if (!text) {
      wx.showToast({ title: '先描述一下刚刚发生的事情', icon: 'none' })
      return
    }
    if (text.length < 6) {
      wx.showToast({ title: '再多说一点细节', icon: 'none' })
      return
    }
    if (this.data.aiRecognizing) return
    this.setData({
      aiRecognizing: true,
      aiError: '',
      aiResults: [],
      aiNeedMore: false,
      aiMissing: ''
    })
    behaviorRecognize.recognize(text).then((res) => {
      const occurredAt = nowLocal()
      const dt = splitDateTime(occurredAt)
      const scene = (res.extracted && res.extracted.scene) || behaviorRecognize.detectScene(text) || '家庭'
      const results = (res.results || []).map((r) => attachFollowUp(r, ''))
      this.setData({
        aiRecognizing: false,
        aiSource: res.source,
        aiEngine: res.engine || '',
        aiResults: results,
        aiNeedMore: !!res.needMore,
        aiMissing: res.missing || '',
        aiExtracted: res.extracted || null,
        aiModel: res.model || null,
        aiScene: scene,
        datePart: dt.date,
        timePart: dt.time,
        'form.occurredAt': occurredAt
      })
      if (res.needMore) wx.showToast({ title: '需要再补充一点描述', icon: 'none' })
    }).catch(() => {
      this.setData({ aiRecognizing: false, aiError: '识别没有成功，请稍后再试' })
    })
  },

  onResultToggle(e) {
    const index = Number(e.currentTarget.dataset.index)
    const results = this.data.aiResults.slice()
    if (!results[index]) return
    results[index] = Object.assign({}, results[index], { selected: !results[index].selected })
    this.setData({ aiResults: results })
  },

  onFollowUpTap(e) {
    const index = Number(e.currentTarget.dataset.index)
    const value = String(e.currentTarget.dataset.value || '')
    const results = this.data.aiResults.slice()
    if (!results[index]) return
    results[index] = Object.assign({}, results[index], { followUpValue: value })
    this.setData({ aiResults: results })
  },

  onCorrectTap(e) {
    const index = Number(e.currentTarget.dataset.index)
    const result = this.data.aiResults[index]
    if (!result) return
    this.setData({
      correctVisible: true,
      correctIndex: index,
      correctDim: result.dimensionId || 'D1'
    })
  },

  onCorrectClose() { this.setData({ correctVisible: false, correctIndex: -1 }) },
  onCorrectDim(e) { this.setData({ correctDim: e.currentTarget.dataset.id || 'D1' }) },

  onCorrectPick(e) {
    const id = e.currentTarget.dataset.id
    const item = behaviorRecognize.getIndicator(id)
    const index = this.data.correctIndex
    const results = this.data.aiResults.slice()
    if (!item || !results[index]) return
    const updated = Object.assign({}, results[index], {
      dimensionId: item.moduleId,
      dimensionName: behaviorRecognize.dimensionName(item.moduleId),
      dimensionShort: behaviorRecognize.dimensionShort(item.moduleId),
      dimensionColor: behaviorRecognize.dimensionColor(item.moduleId),
      behaviorId: item.id,
      behaviorName: item.title,
      status: 'matched',
      statusLabel: '家长已修改',
      corrected: true,
      selected: true,
      confidenceLabel: '家长确认'
    })
    // 切换具体观察项后，同步刷新该题的细节追问与选项
    results[index] = attachFollowUp(updated, '')
    this.setData({ aiResults: results, correctVisible: false, correctIndex: -1 })
  },

  onConfirmSave() {
    const text = String(this.data.aiText || '').trim()
    const selected = this.data.aiResults.filter((r) => r.selected)
    if (!selected.length) {
      wx.showToast({
        title: this.data.aiResults.length ? '请至少保留一条结果，或点「重新描述」放弃本次记录' : '先补充一点描述再保存',
        icon: 'none'
      })
      return
    }
    const missing = selected.filter((r) => !r.behaviorId)
    if (missing.length) {
      wx.showToast({ title: '有一条还没对应具体观察项，点“修改”选一下', icon: 'none' })
      return
    }
    const unconfirmed = selected.filter((r) => !r.followUpValue)
    if (unconfirmed.length) {
      wx.showToast({ title: '请先点选下方「细节追问」中的对应表现', icon: 'none' })
      return
    }
    const time = new Date(String(this.data.form.occurredAt).replace(/-/g, '/'))
    if (isNaN(time.getTime())) {
      wx.showToast({ title: '时间格式不对，请重新选择', icon: 'none' })
      return
    }
    const occurredAt = time.toISOString()
    const aiResultJson = JSON.stringify({
      source: this.data.aiSource,
      engine: this.data.aiEngine,
      extracted: this.data.aiExtracted,
      model: this.data.aiModel,
      results: this.data.aiResults
    })
    const isEdit = !!this.data.editingId
    const scene = this.data.aiScene || '家庭'
    const ageMonths = this.data.ageInfo.ageMonths

    const buildScorePayload = (r) => {
      const opt = (r.followUpOptions || []).filter((o) => o.value === r.followUpValue)[0]
      const isScored = r.followUpValue === '0' || r.followUpValue === '1' || r.followUpValue === '2'
      const scoreVal = isScored ? Number(r.followUpValue) : null
      const recordStatus = isScored ? ('SCORE_' + scoreVal) : 'OBSERVED'
      const scoreLabel = isScored
        ? (scoreVal + ' 档：' + (opt ? opt.label : ''))
        : '单次偶发（暂不定档）'
      return {
        score: scoreVal,
        scoreLabel: scoreLabel,
        recordStatus: recordStatus,
        observationResult: recordStatus,
        observationResultLabel: scoreLabel,
        followUpChoice: r.followUpValue
      }
    }

    if (isEdit) {
      const r = selected[0]
      const scorePayload = buildScorePayload(r)
      app.updateRecord(this.data.editingId, Object.assign({
        rawDescription: text,
        dimensionId: r.dimensionId,
        moduleId: r.dimensionId,
        categoryId: r.dimensionId,
        categoryName: r.dimensionName,
        behaviorId: r.behaviorId,
        indicatorId: r.behaviorId,
        indicatorName: r.behaviorName,
        extractedBehavior: r.extractedBehavior || (this.data.aiExtracted && this.data.aiExtracted.performance) || '',
        occurredAt: occurredAt,
        observationTime: occurredAt,
        scene: scene,
        ageMonths: ageMonths,
        scaleVersion: scaleConfig.SCALE_VERSION,
        confidence: r.confidence,
        aiResult: aiResultJson,
        aiSource: this.data.aiSource,
        confirmStatus: r.corrected ? 'corrected' : 'confirmed',
        correctedBehaviorId: r.corrected ? r.behaviorId : '',
        note: r.extractedBehavior || firstLine(text)
      }, scorePayload))
    } else {
      selected.forEach((r) => {
        const scorePayload = buildScorePayload(r)
        app.addRecord(Object.assign({
          rawDescription: text,
          dimensionId: r.dimensionId,
          moduleId: r.dimensionId,
          categoryId: r.dimensionId,
          categoryName: r.dimensionName,
          behaviorId: r.behaviorId,
          indicatorId: r.behaviorId,
          indicatorName: r.behaviorName,
          extractedBehavior: r.extractedBehavior || (this.data.aiExtracted && this.data.aiExtracted.performance) || '',
          occurredAt: occurredAt,
          observationTime: occurredAt,
          scene: scene,
          ageMonths: ageMonths,
          scaleVersion: scaleConfig.SCALE_VERSION,
          confidence: r.confidence,
          aiResult: aiResultJson,
          aiSource: this.data.aiSource,
          confirmStatus: r.corrected ? 'corrected' : 'confirmed',
          correctedBehaviorId: r.corrected ? r.behaviorId : '',
          originalBehaviorId: r.originalBehaviorId || '',
          displayQuestion: firstLine(text).slice(0, 40),
          count: 1,
          duration: 0,
          note: r.extractedBehavior || firstLine(text),
          source: '日常',
          sourceType: '日常',
          entryMode: 'quick',
          captureMethod: 'ai_text'
        }, scorePayload))
      })
    }

    this.setData({
      aiText: '',
      aiResults: [],
      aiNeedMore: false,
      aiMissing: '',
      aiExtracted: null,
      aiModel: null,
      aiSource: '',
      editingId: ''
    })
    this.refresh()
    wx.showToast({
      title: isEdit ? '已更新' : (selected.length > 1 ? '已保存 ' + selected.length + ' 条' : '已保存'),
      icon: 'success'
    })
  },

  onDateChange(e) {
    const date = e.detail.value
    const time = this.data.timePart || '00:00'
    this.setData({ datePart: date, 'form.occurredAt': date + ' ' + time })
  },

  onTimeChange(e) {
    const time = e.detail.value
    const date = this.data.datePart || splitDateTime(nowLocal()).date
    this.setData({ timePart: time, 'form.occurredAt': date + ' ' + time })
  },

  formatOccurredAt(value) {
    const d = new Date(String(value).replace(/-/g, '/'))
    const date = isNaN(d.getTime()) ? new Date() : d
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  },

  loadRecordForEdit(id) {
    const record = app.globalData.records.find((r) => r.id === id)
    if (!record) return
    const text = record.rawDescription || record.note || record.displayQuestion || record.indicatorName || ''
    const behaviorId = record.behaviorId || record.indicatorId || ''
    const indicator = behaviorId ? behaviorRecognize.getIndicator(behaviorId) : null
    const dimensionId = behaviorData.normalizeDimensionId(record) || (indicator ? indicator.moduleId : '')
    const occurredAt = this.formatOccurredAt(record.occurredAt)
    const dt = splitDateTime(occurredAt)
    const presetFollowUp = (record.score === 0 || record.score === 1 || record.score === 2)
      ? String(record.score)
      : 'casual'
    const results = indicator && dimensionId ? [attachFollowUp({
      dimensionId: dimensionId,
      dimensionName: behaviorRecognize.dimensionName(dimensionId),
      dimensionShort: behaviorRecognize.dimensionShort(dimensionId),
      dimensionColor: behaviorRecognize.dimensionColor(dimensionId),
      behaviorId: indicator.id,
      behaviorName: indicator.title,
      status: 'matched',
      statusLabel: record.confirmStatus === 'corrected' ? '家长已修改' : '原有记录',
      confidence: Number(record.confidence) || 80,
      confidenceLabel: record.confidenceLabel || '已确认',
      evidence: '来自已有记录',
      extractedBehavior: record.extractedBehavior || record.note || '',
      source: record.aiSource || 'record',
      selected: true,
      corrected: record.confirmStatus === 'corrected',
      originalBehaviorId: record.originalBehaviorId || indicator.id,
      originalDimensionId: dimensionId
    }, presetFollowUp)] : []
    this.setData({
      segment: 'quick',
      detailVisible: false,
      editingId: record.id,
      aiText: text,
      aiResults: results,
      aiNeedMore: false,
      aiMissing: '',
      aiExtracted: null,
      aiModel: null,
      aiSource: record.aiSource || '',
      aiScene: record.scene || '家庭',
      correctVisible: false,
      correctIndex: -1,
      datePart: dt.date,
      timePart: dt.time,
      'form.occurredAt': occurredAt
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 300 })
  },

  onHistory() {
    wx.navigateTo({ url: '/pages/history/history' })
  }
})