const app = getApp()
const scaleConfig = require('../../utils/scale-config.js')
const motionClient = require('../../utils/motion-client.js')

const TASKS = [
  {
    id: 's01',
    code: 'S01',
    short: '呼名反应',
    title: '呼名反应（头部转向分析）',
    desc: '上传日常自然叫孩子名字的视频，标记呼名时刻，系统检测随后是否出现持续转头动作。'
  },
  {
    id: 'c05',
    code: 'C05',
    short: '挥手模仿',
    title: '动作模仿（挥手示范分析）',
    desc: '上传家长示范挥手互动的视频，标记示范开始时刻，系统检测孩子是否跟随摆手模仿。'
  },
  {
    id: 's04',
    code: 'S04',
    short: '滚球轮替',
    title: '沟通轮替（面对面滚球分析）',
    desc: '上传面对面滚球互动视频，设置站位、球色与球到孩子面前的机会窗口，系统追踪滚回方向。'
  }
]

function buildAnchorOptions(itemId) {
  const item = scaleConfig.getItem(itemId)
  if (!item || !item.anchors) return []
  return [
    { value: '0', score: 0, naCode: '', badge: '0 档', label: item.anchors[0] },
    { value: '1', score: 1, naCode: '', badge: '1 档', label: item.anchors[1] },
    { value: '2', score: 2, naCode: '', badge: '2 档', label: item.anchors[2] },
    { value: 'NA_UNCERTAIN', score: null, naCode: 'NA_UNCERTAIN', badge: 'NA③', label: '画面遮挡或本次无法判断（不计入有效分母）' }
  ]
}

Page({
  data: {
    tasks: TASKS,
    task: 's01',
    currentTask: TASKS[0],
    videoPath: '',
    videoDuration: 0,
    currentTime: 0,
    currentTimeText: '0.0',

    // S01 / C05 参数
    markTimes: [],
    caregiverSide: 'any',
    sideOptions: [
      { value: 'any', label: '任意方向' },
      { value: 'left', label: '画面左侧' },
      { value: 'right', label: '画面右侧' },
      { value: 'camera', label: '镜头正前' }
    ],
    responseWindow: 10,
    windowOptions: [6, 10, 15],

    // S04 参数
    s04Layout: 'child_left',
    ballColor: 'yellow',
    ballColors: [
      { value: 'yellow', label: '黄色' },
      { value: 'orange', label: '橙色' },
      { value: 'red', label: '红色' },
      { value: 'green', label: '绿色' },
      { value: 'blue', label: '蓝色' }
    ],
    s04Start: 0,
    s04StartText: '0.0',
    s04End: 3,
    s04EndText: '3.0',
    assistance: 'none',
    assistanceOptions: [
      { value: 'none', label: '无提示/协助' },
      { value: 'adult_prompt', label: '成人语言提示' },
      { value: 'adult_physical', label: '成人肢体协助' },
      { value: 'adult_roll', label: '成人代滚' },
      { value: 'unknown', label: '未看清' }
    ],

    // 分析状态与结果
    analyzing: false,
    statusText: '',
    summary: null,
    anchorOptions: buildAnchorOptions('S01'),
    selectedChoice: ''
  },

  onLoad(options) {
    const t = String((options && options.task) || 's01').toLowerCase()
    if (t === 's01' || t === 'c05' || t === 's04') {
      this.switchTask(t)
    }
  },

  switchTask(id) {
    const current = TASKS.filter((item) => item.id === id)[0] || TASKS[0]
    this.setData({
      task: current.id,
      currentTask: current,
      markTimes: [],
      summary: null,
      anchorOptions: buildAnchorOptions(current.code),
      selectedChoice: ''
    })
  },

  onTaskSwitch(e) {
    const id = e.currentTarget.dataset.id
    if (id && id !== this.data.task) this.switchTask(id)
  },

  onChooseVideo() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: ['album', 'camera'],
      maxDuration: 30,
      compressed: true,
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) return
        const dur = Math.round((Number(file.duration) || 0) * 10) / 10
        const defaultEnd = dur > 0 ? Math.min(dur, 4.0) : 3.0
        this.setData({
          videoPath: file.tempFilePath,
          videoDuration: dur,
          currentTime: 0,
          currentTimeText: '0.0',
          markTimes: [],
          s04Start: 0,
          s04StartText: '0.0',
          s04End: defaultEnd,
          s04EndText: defaultEnd.toFixed(1),
          summary: null,
          selectedChoice: ''
        })
      }
    })
  },

  onVideoTimeUpdate(e) {
    const t = Number(e.detail && e.detail.currentTime) || 0
    this.setData({
      currentTime: t,
      currentTimeText: t.toFixed(1)
    })
  },

  onAddMarkTime() {
    const val = Number(this.data.currentTime.toFixed(1))
    const list = this.data.markTimes.slice()
    if (list.indexOf(val) >= 0) {
      wx.showToast({ title: '该时刻已添加', icon: 'none' })
      return
    }
    list.push(val)
    list.sort((a, b) => a - b)
    this.setData({ markTimes: list })
  },

  onRemoveMarkTime(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const list = this.data.markTimes.slice()
    list.splice(idx, 1)
    this.setData({ markTimes: list })
  },

  onSideTap(e) { this.setData({ caregiverSide: e.currentTarget.dataset.value }) },
  onWindowTap(e) { this.setData({ responseWindow: Number(e.currentTarget.dataset.value) }) },
  onLayoutTap(e) { this.setData({ s04Layout: e.currentTarget.dataset.value }) },
  onBallColorTap(e) { this.setData({ ballColor: e.currentTarget.dataset.value }) },
  onAssistTap(e) { this.setData({ assistance: e.currentTarget.dataset.value }) },

  onSetS04Start() {
    const t = Number(this.data.currentTime.toFixed(1))
    this.setData({ s04Start: t, s04StartText: t.toFixed(1) })
  },

  onSetS04End() {
    const t = Number(this.data.currentTime.toFixed(1))
    this.setData({ s04End: t, s04EndText: t.toFixed(1) })
  },

  onRunAnalyze() {
    if (this.data.analyzing) return
    if (!this.data.videoPath) {
      wx.showToast({ title: '请先选择或拍摄视频', icon: 'none' })
      return
    }

    const task = this.data.task
    let params = { task: task }
    if (task === 's01') {
      if (!this.data.markTimes.length) {
        wx.showToast({ title: '请先标记至少一个呼名时刻', icon: 'none' })
        return
      }
      params.event_times = this.data.markTimes
      params.caregiver_side = this.data.caregiverSide
    } else if (task === 'c05') {
      if (!this.data.markTimes.length) {
        wx.showToast({ title: '请先标记至少一个示范时刻', icon: 'none' })
        return
      }
      params.event_times = this.data.markTimes
      params.response_window_sec = this.data.responseWindow
    } else {
      if (this.data.s04End <= this.data.s04Start) {
        wx.showToast({ title: '机会结束时间需晚于开始时间', icon: 'none' })
        return
      }
      params.layout = this.data.s04Layout
      params.ball_color = this.data.ballColor
      params.opportunity_start = this.data.s04Start
      params.opportunity_end = this.data.s04End
      params.assistance = this.data.assistance
    }

    this.setData({ analyzing: true, statusText: '准备上传视频…', summary: null })
    motionClient.analyzeVideo(this.data.videoPath, params, (msg) => {
      this.setData({ statusText: msg })
    }).then((res) => {
      const summary = res.summary || null
      let preset = ''
      if (summary && summary.suggested_score !== undefined && summary.suggested_score !== null) {
        preset = String(summary.suggested_score)
      } else if (summary && summary.suggested_na) {
        preset = summary.suggested_na
      }
      this.setData({
        analyzing: false,
        statusText: '',
        summary: summary,
        selectedChoice: preset
      })
      wx.showToast({ title: '分析完成', icon: 'success' })
    }).catch((err) => {
      this.setData({ analyzing: false, statusText: '' })
      wx.showModal({
        title: '未能完成分析',
        content: (err && err.message) || '请检查网络连接或云托管服务状态后重试',
        showCancel: false
      })
    })
  },

  onReplayReview() {
    const sec = this.data.summary && this.data.summary.review_start_sec
    if (sec === null || sec === undefined) return
    const ctx = wx.createVideoContext('analyzeVideo', this)
    ctx.seek(Math.max(0, Number(sec)))
    ctx.play()
  },

  onJumpToSec(e) {
    const sec = e.currentTarget.dataset.sec
    if (sec === null || sec === undefined || sec === '') return
    const ctx = wx.createVideoContext('analyzeVideo', this)
    ctx.seek(Math.max(0, Number(sec)))
    ctx.play()
  },

  onAnchorTap(e) {
    this.setData({ selectedChoice: String(e.currentTarget.dataset.value || '') })
  },

  onSaveRecord() {
    if (!this.data.selectedChoice) {
      wx.showToast({ title: '请先点选确认后的观察档位', icon: 'none' })
      return
    }
    const item = scaleConfig.getItem(this.data.currentTask.code)
    if (!item) return
    const opt = this.data.anchorOptions.filter((o) => o.value === this.data.selectedChoice)[0]
    const isNa = this.data.selectedChoice.indexOf('NA_') === 0
    const score = isNa ? null : Number(this.data.selectedChoice)
    const statusCode = isNa ? this.data.selectedChoice : ('SCORE_' + score)
    const statusLabel = isNa ? 'NA③ 无法判断' : (score + ' 档：' + (opt ? opt.label : ''))
    const summary = this.data.summary || {}

    app.addRecord({
      dimensionId: item.dimensionId,
      moduleId: item.dimensionId,
      categoryId: item.dimensionId,
      categoryName: scaleConfig.getDimension(item.dimensionId).name,
      behaviorId: item.id,
      indicatorId: item.id,
      indicatorName: item.title,
      score: score,
      scoreLabel: statusLabel,
      naCode: isNa ? this.data.selectedChoice : '',
      recordStatus: statusCode,
      observationResult: statusCode,
      observationResultLabel: statusLabel,
      occurredAt: new Date().toISOString(),
      scene: '家庭',
      scaleVersion: scaleConfig.SCALE_VERSION,
      note: '【视频辅助观察】' + (summary.headline || '') + (summary.detail ? '；' + summary.detail : ''),
      source: '视频辅助',
      sourceType: '视频辅助',
      entryMode: 'video_ai',
      captureMethod: 'video_motion'
    })

    wx.showToast({ title: '已同步至行为记录', icon: 'success' })
    setTimeout(() => { wx.navigateBack() }, 800)
  }
})