const app = getApp()
const scaleConfig = require('../../utils/scale-config.js')
const motionClient = require('../../utils/motion-client.js')
const vad = require('../../utils/vad.js')

const TASKS = [
  {
    id: 's01',
    code: 'S01',
    short: '呼名反应',
    title: 'S01 呼名反应（头部转向）'
  },
  {
    id: 'c05',
    code: 'C05',
    short: '挥手模仿',
    title: 'C05 挥手模仿（动作模仿）'
  },
  {
    id: 's04',
    code: 'S04',
    short: '滚球轮替',
    title: 'S04 滚球轮替（互动轮替）'
  }
]

const ASSIST_LABEL_MAP = {
  none: '无提示/协助',
  adult_prompt: '语言提示',
  adult_physical: '肢体协助',
  adult_roll: '成人代滚',
  unknown: '未看清'
}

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

function getSelectedTaskIds(selectedMap) {
  return TASKS.filter((t) => selectedMap[t.id]).map((t) => t.id)
}

function normalizeSummary(summary) {
  if (!summary) return null
  const events = (summary.events || []).map((ev) => {
    const hasRev = ev.review_start_sec !== null && ev.review_start_sec !== undefined
    const hasMark = ev.mark_time_sec !== null && ev.mark_time_sec !== undefined
    return Object.assign({}, ev, {
      jumpSec: hasRev ? ev.review_start_sec : (hasMark ? ev.mark_time_sec : null),
      hasJump: hasRev || hasMark
    })
  })
  const hasReplay = summary.review_start_sec !== null && summary.review_start_sec !== undefined
  return Object.assign({}, summary, {
    metric_cards: summary.metric_cards || [],
    events: events,
    hasReplay: hasReplay
  })
}

Page({
  data: {
    tasks: TASKS,
    selectedMap: { s01: true, c05: true, s04: true },
    selectedCount: 3,

    videoPath: '',
    videoDuration: 0,
    currentTime: 0,
    currentTimeText: '0.0',

    // S01 参数
    s01Marks: [],
    // VAD 候选打点（检测到成人开口的时刻，家长逐条采纳）
    s01Candidates: [],
    vadRunning: false,
    vadStatus: '',
    callNamesHint: '',
    caregiverSide: 'any',
    sideOptions: [
      { value: 'any', label: '任意方向' },
      { value: 'left', label: '画面左侧' },
      { value: 'right', label: '画面右侧' },
      { value: 'camera', label: '镜头正前' }
    ],

    // C05 参数（支持单点示范结束，或先点“示范开始”再点“示范结束”形成区间）
    c05DraftStart: null,
    c05DraftStartText: '',
    c05Demos: [], // [{ start: number|null, end: number, label: string }]
    c05Layout: 'single_child',
    c05LayoutOptions: [
      { value: 'single_child', label: '单人全画面' },
      { value: 'child_left', label: '孩左 / 成人右（算相似度）' },
      { value: 'child_right', label: '孩右 / 成人左（算相似度）' }
    ],
    responseWindow: 10,
    windowOptions: [6, 10, 15],

    // S04 参数（支持单轮直跑或多轮机会列表）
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
    s04End: 10,
    s04EndText: '10.0',
    assistance: 'none',
    assistanceOptions: [
      { value: 'none', label: '无提示/协助' },
      { value: 'adult_prompt', label: '成人语言提示' },
      { value: 'adult_physical', label: '成人肢体协助' },
      { value: 'adult_roll', label: '成人代滚' },
      { value: 'unknown', label: '未看清' }
    ],
    s04Opportunities: [], // [{ start, end, assistance, label }]

    // 分析状态与批量结果
    analyzing: false,
    statusText: '',
    resultCards: [],
    successCount: 0,
    ratedCount: 0
  },

  onLoad(options) {
    const t = String((options && options.task) || 'all').toLowerCase()
    // 行为记录页可以一次勾选多项：tasks=s01,c05
    const tasksParam = String((options && options.tasks) || '').toLowerCase()
    if (tasksParam) {
      const map = { s01: false, c05: false, s04: false }
      tasksParam.split(',').forEach((id) => {
        if (map[id] === false) map[id] = true
      })
      const count = getSelectedTaskIds(map).length
      if (count) {
        this.setData({ selectedMap: map, selectedCount: count })
      }
    } else if (t === 's01' || t === 'c05' || t === 's04') {
      const map = { s01: false, c05: false, s04: false }
      map[t] = true
      this.setData({ selectedMap: map, selectedCount: 1 })
    } else {
      this.setData({
        selectedMap: { s01: true, c05: true, s04: true },
        selectedCount: 3
      })
    }

    // 档案里的常用称呼：VAD 阶段不参与判定，后续接入语音识别时用它比对关键词
    const child = app.getCurrentChild ? app.getCurrentChild() : null
    if (child && child.callNames) {
      this.setData({ callNamesHint: '已记录常用称呼：' + child.callNames })
    }

    // 在行为记录页已经选好视频时，直接带进分析页，家长不用再选一次
    const pending = wx.getStorageSync('video_analyze_pending')
    if (pending && pending.path) {
      wx.removeStorageSync('video_analyze_pending')
      this.applyVideo(pending.path, Number(pending.duration) || 0)
    }
  },

  // 统一处理「拿到视频」后的状态重置（本页选视频 / 上一页带过来都走这里）
  applyVideo(path, dur) {
    const duration = Math.round((Number(dur) || 0) * 10) / 10
    const defaultEnd = duration > 0 ? duration : 10.0
    this.setData({
      videoPath: path,
      videoDuration: duration,
      currentTime: 0,
      currentTimeText: '0.0',
      s01Marks: [],
      s01Candidates: [],
      vadRunning: false,
      vadStatus: '',
      c05DraftStart: null,
      c05DraftStartText: '',
      // 默认把整段视频当作 1 次示范（结束于视频末尾），家长无需打点
      c05Demos: [{
        start: null,
        end: defaultEnd,
        label: '整段 ' + defaultEnd.toFixed(1) + 's',
        auto: true
      }],
      s04Start: 0,
      s04StartText: '0.0',
      s04End: defaultEnd,
      s04EndText: defaultEnd.toFixed(1),
      // 空数组 = 用整段作为 1 轮机会，同样无需手动累加
      s04Opportunities: [],
      resultCards: [],
      successCount: 0,
      ratedCount: 0
    })
    // 换了视频就自动重跑一次呼名时刻检测，家长不用再点按钮
    this._vadStartedFor = ''
    this.scheduleAutoDetect()
  },

  // 自动检测：同一个视频只自动跑一次，失败后可由家长点「重新检测」
  scheduleAutoDetect() {
    const path = this.data.videoPath
    if (!path || this._vadStartedFor === path) return
    this._vadStartedFor = path
    setTimeout(() => {
      if (this.data.videoPath !== path) return
      if (!this.data.selectedMap.s01) return
      this.runCallDetection(true)
    }, 500)
  },

  onToggleTask(e) {
    if (this.data.analyzing) return
    const id = e.currentTarget.dataset.id
    if (!id) return
    const map = Object.assign({}, this.data.selectedMap)
    map[id] = !map[id]
    const count = getSelectedTaskIds(map).length
    if (count === 0) {
      wx.showToast({ title: '至少保留一项分析行为', icon: 'none' })
      return
    }
    this.setData({ selectedMap: map, selectedCount: count }, () => {
      // 打开 S01 时如果还没识别过，补跑一次自动检测
      if (map.s01 && !this.data.s01Candidates.length) this.scheduleAutoDetect()
    })
  },

  onSelectAllTasks() {
    if (this.data.analyzing) return
    this.setData({
      selectedMap: { s01: true, c05: true, s04: true },
      selectedCount: 3
    }, () => {
      if (!this.data.s01Candidates.length) this.scheduleAutoDetect()
    })
  },

  onChooseVideo() {
    if (this.data.analyzing) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: ['album', 'camera'],
      maxDuration: 60,
      compressed: true,
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) return
        this.applyVideo(file.tempFilePath, Number(file.duration) || 0)
      }
    })
  },

  // --- S01 呼名时刻自动检测（VAD） ---
  // 视频一进来就自动跑一次，识别到的时刻默认全部计入，家长只需取消认错的点
  onDetectCallMarks() {
    this.runCallDetection(false)
  },

  runCallDetection(silent) {
    if (this.data.analyzing || this.data.vadRunning) return
    if (!this.data.videoPath) {
      if (!silent) wx.showToast({ title: '请先上传或拍摄视频', icon: 'none' })
      return
    }
    this.setData({ vadRunning: true, vadStatus: '正在检测视频里的说话片段…' })
    if (!silent) wx.showLoading({ title: '正在检测说话片段', mask: true })

    vad.detectCallCandidates(this.data.videoPath).then((onsets) => {
      if (!silent) wx.hideLoading()
      if (!onsets.length) {
        this.setData({
          vadRunning: false,
          vadStatus: '这段视频里没检测到清晰的说话片段，请手动点「+ S01 呼名」标记'
        })
        return
      }
      const marks = this.data.s01Marks.slice()
      onsets.forEach((sec) => {
        if (marks.indexOf(sec) < 0) marks.push(sec)
      })
      marks.sort((a, b) => a - b)
      this.setData({
        vadRunning: false,
        s01Marks: marks,
        s01Candidates: onsets.map((sec) => ({
          sec: sec,
          timeText: sec.toFixed(1) + 's',
          adopted: true
        })),
        vadStatus: '已自动标出 ' + onsets.length + ' 处说话时刻（已计入）；如果某次不是在喊名字，点一下取消'
      })
    }).catch((err) => {
      if (!silent) wx.hideLoading()
      this.setData({
        vadRunning: false,
        vadStatus: (err && err.message) || '音轨解析失败，请手动标记呼名时刻'
      })
    })
  },

  // 点候选 = 采纳 / 取消采纳（认错的点一下去掉）
  onToggleCandidate(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const list = this.data.s01Candidates.slice()
    const item = list[idx]
    if (!item) return
    let marks = this.data.s01Marks.slice()
    if (item.adopted) {
      marks = marks.filter((sec) => sec !== item.sec)
      list[idx] = Object.assign({}, item, { adopted: false })
    } else {
      if (marks.indexOf(item.sec) < 0) marks.push(item.sec)
      marks.sort((a, b) => a - b)
      list[idx] = Object.assign({}, item, { adopted: true })
    }
    this.setData({ s01Marks: marks, s01Candidates: list })
  },

  onVideoTimeUpdate(e) {
    const t = Number(e.detail && e.detail.currentTime) || 0
    this.setData({
      currentTime: t,
      currentTimeText: t.toFixed(1)
    })
  },

  // --- S01 打点 ---
  onAddS01Mark() {
    const val = Number(this.data.currentTime.toFixed(1))
    const list = this.data.s01Marks.slice()
    if (list.indexOf(val) >= 0) {
      wx.showToast({ title: '该呼名时刻已添加', icon: 'none' })
      return
    }
    list.push(val)
    list.sort((a, b) => a - b)
    this.setData({ s01Marks: list })
    wx.showToast({ title: '已记呼名 ' + val + 's', icon: 'none' })
  },

  onRemoveS01Mark(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const list = this.data.s01Marks.slice()
    list.splice(idx, 1)
    this.setData({ s01Marks: list })
  },

  // --- C05 示范起止/单点打点 ---
  onSetC05Start() {
    const val = Number(this.data.currentTime.toFixed(1))
    this.setData({
      c05DraftStart: val,
      c05DraftStartText: val.toFixed(1)
    })
    wx.showToast({ title: '示范开始 ' + val + 's，结束时再点右侧', icon: 'none' })
  },

  onAddC05End() {
    const endVal = Number(this.data.currentTime.toFixed(1))
    let startVal = this.data.c05DraftStart
    let finalEnd = endVal
    if (startVal !== null && startVal > finalEnd) {
      const tmp = startVal
      startVal = finalEnd
      finalEnd = tmp
    }
    if (startVal !== null && Math.abs(finalEnd - startVal) < 0.1) {
      startVal = null
    }
    const label = startVal !== null ? (startVal + 's–' + finalEnd + 's') : (finalEnd + 's 结束')
    // 手动打点时去掉「整段」这个自动默认项，避免和真实示范区间重复
    const list = this.data.c05Demos.filter((d) => !d.auto)
    list.push({ start: startVal, end: finalEnd, label: label })
    list.sort((a, b) => a.end - b.end)
    this.setData({
      c05Demos: list,
      c05DraftStart: null,
      c05DraftStartText: ''
    })
    wx.showToast({ title: '已记示范 ' + label, icon: 'none' })
  },

  onRemoveC05Demo(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const list = this.data.c05Demos.slice()
    list.splice(idx, 1)
    this.setData({ c05Demos: list })
  },

  // --- S04 起止与多轮机会 ---
  onSetS04Start() {
    const t = Number(this.data.currentTime.toFixed(1))
    this.setData({ s04Start: t, s04StartText: t.toFixed(1) })
    wx.showToast({ title: '滚球开始 ' + t + 's', icon: 'none' })
  },

  onSetS04End() {
    const t = Number(this.data.currentTime.toFixed(1))
    this.setData({ s04End: t, s04EndText: t.toFixed(1) })
    wx.showToast({ title: '滚球结束 ' + t + 's', icon: 'none' })
  },

  onAddS04Opportunity() {
    if (this.data.s04End <= this.data.s04Start) {
      wx.showToast({ title: '结束时间需晚于开始时间', icon: 'none' })
      return
    }
    const list = this.data.s04Opportunities.slice()
    const assistText = ASSIST_LABEL_MAP[this.data.assistance] || '无协助'
    list.push({
      start: this.data.s04Start,
      end: this.data.s04End,
      assistance: this.data.assistance,
      label: this.data.s04StartText + 's–' + this.data.s04EndText + 's（' + assistText + '）'
    })
    list.sort((a, b) => a.start - b.start)
    this.setData({ s04Opportunities: list })
    wx.showToast({ title: '已加入第 ' + list.length + ' 轮机会', icon: 'none' })
  },

  onRemoveS04Opportunity(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const list = this.data.s04Opportunities.slice()
    list.splice(idx, 1)
    this.setData({ s04Opportunities: list })
  },

  onSideTap(e) { this.setData({ caregiverSide: e.currentTarget.dataset.value }) },
  onC05LayoutTap(e) { this.setData({ c05Layout: e.currentTarget.dataset.value }) },
  onWindowTap(e) { this.setData({ responseWindow: Number(e.currentTarget.dataset.value) }) },
  onLayoutTap(e) { this.setData({ s04Layout: e.currentTarget.dataset.value }) },
  onBallColorTap(e) { this.setData({ ballColor: e.currentTarget.dataset.value }) },
  onAssistTap(e) { this.setData({ assistance: e.currentTarget.dataset.value }) },

  onRunAnalyze() {
    if (this.data.analyzing) return
    if (!this.data.videoPath) {
      wx.showToast({ title: '请先选择或拍摄视频', icon: 'none' })
      return
    }

    const selected = getSelectedTaskIds(this.data.selectedMap)
    if (!selected.length) {
      wx.showToast({ title: '请至少勾选一项行为', icon: 'none' })
      return
    }

    if (selected.indexOf('s01') >= 0 && !this.data.s01Marks.length) {
      // 还没识别过就先自动识别一次；识别失败才提示手动打点
      if (!this.data.vadRunning && !this.data.s01Candidates.length) {
        wx.showToast({ title: '正在自动识别呼名时刻，请稍候再分析', icon: 'none' })
        this.runCallDetection(false)
        return
      }
      wx.showToast({ title: '请为 S01 保留至少一个呼名时刻', icon: 'none' })
      return
    }
    if (selected.indexOf('c05') >= 0 && !this.data.c05Demos.length) {
      wx.showToast({ title: '请先为 C05 标记至少一个示范结束时刻', icon: 'none' })
      return
    }
    if (selected.indexOf('s04') >= 0 && !this.data.s04Opportunities.length && this.data.s04End <= this.data.s04Start) {
      wx.showToast({ title: 'S04 结束时间需晚于开始时间', icon: 'none' })
      return
    }

    const c05Intervals = this.data.c05Demos.map((d) => ({
      start: d.start,
      end: d.end
    }))
    const s04Opps = this.data.s04Opportunities.length
      ? this.data.s04Opportunities.map((o) => ({
          start: o.start,
          end: o.end,
          assistance: o.assistance
        }))
      : null

    const params = {
      task: 'batch',
      tasks: selected,
      s01: {
        event_times: this.data.s01Marks,
        caregiver_side: this.data.caregiverSide
      },
      c05: {
        event_times: this.data.c05Demos.map((d) => d.end),
        demo_intervals: c05Intervals,
        layout: this.data.c05Layout,
        response_window_sec: this.data.responseWindow
      },
      s04: {
        layout: this.data.s04Layout,
        ball_color: this.data.ballColor,
        opportunity_start: this.data.s04Start,
        opportunity_end: this.data.s04End,
        assistance: this.data.assistance,
        opportunities: s04Opps
      }
    }

    this.setData({
      analyzing: true,
      statusText: '准备上传视频…',
      resultCards: [],
      successCount: 0,
      ratedCount: 0
    })

    motionClient.analyzeVideo(this.data.videoPath, params, (msg) => {
      this.setData({ statusText: msg })
    }).then((res) => {
      const resultsMap = (res && res.results) || {}
      const cards = []
      let successCount = 0
      let ratedCount = 0

      selected.forEach((id) => {
        const meta = TASKS.filter((t) => t.id === id)[0]
        const itemRes = resultsMap[id] || { ok: false, error: '未返回该项分析结果' }
        const ok = Boolean(itemRes.ok && itemRes.summary)
        const summary = ok ? normalizeSummary(itemRes.summary) : null

        let preset = ''
        if (summary && summary.suggested_score !== undefined && summary.suggested_score !== null) {
          preset = String(summary.suggested_score)
        } else if (summary && summary.suggested_na) {
          preset = summary.suggested_na
        }

        if (ok) successCount += 1
        if (ok && preset) ratedCount += 1

        cards.push({
          id: id,
          code: meta.code,
          title: meta.title,
          ok: ok,
          error: itemRes.error || '',
          summary: summary,
          metrics: itemRes.metrics || {},
          unifiedEvents: itemRes.unified_events || [],
          anchorOptions: buildAnchorOptions(meta.code),
          selectedChoice: preset
        })
      })

      this.setData({
        analyzing: false,
        statusText: '',
        resultCards: cards,
        successCount: successCount,
        ratedCount: ratedCount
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

  onJumpToSec(e) {
    const sec = e.currentTarget.dataset.sec
    if (sec === null || sec === undefined || sec === '') return
    wx.pageScrollTo({ scrollTop: 0, duration: 220 })
    const ctx = wx.createVideoContext('analyzeVideo', this)
    ctx.seek(Math.max(0, Number(sec)))
    ctx.play()
  },

  onAnchorTap(e) {
    const taskId = e.currentTarget.dataset.task
    const val = String(e.currentTarget.dataset.value || '')
    const cards = this.data.resultCards.map((card) => {
      if (card.id !== taskId) return card
      return Object.assign({}, card, { selectedChoice: val })
    })
    const ratedCount = cards.filter((c) => c.ok && c.selectedChoice).length
    this.setData({ resultCards: cards, ratedCount: ratedCount })
  },

  onSaveAllRecords() {
    const toSave = this.data.resultCards.filter((c) => c.ok && c.selectedChoice)
    if (!toSave.length) {
      wx.showToast({ title: '请先为至少一项点选观察档位', icon: 'none' })
      return
    }

    const baseTs = Date.now()
    toSave.forEach((card, idx) => {
      const item = scaleConfig.getItem(card.code)
      if (!item) return
      const choice = card.selectedChoice
      const opt = card.anchorOptions.filter((o) => o.value === choice)[0]
      const isNa = choice.indexOf('NA_') === 0
      const score = isNa ? null : Number(choice)
      const statusCode = isNa ? choice : ('SCORE_' + score)
      const statusLabel = isNa ? 'NA③ 无法判断' : (score + ' 档：' + (opt ? opt.label : ''))
      const summary = card.summary || {}
      const kpiText = (summary.metric_cards || [])
        .map((k) => k.label + ' ' + k.value)
        .join('｜')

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
        naCode: isNa ? choice : '',
        recordStatus: statusCode,
        observationResult: statusCode,
        observationResultLabel: statusLabel,
        occurredAt: new Date(baseTs + idx * 1000).toISOString(),
        scene: '家庭',
        scaleVersion: scaleConfig.SCALE_VERSION,
        note: '【视频辅助观察】' + (kpiText ? kpiText + '；' : '') + (summary.headline || ''),
        metrics: card.metrics || {},
        unifiedEvents: card.unifiedEvents || [],
        source: '视频辅助',
        sourceType: '视频辅助',
        entryMode: 'video_ai',
        captureMethod: 'video_motion'
      })
    })

    wx.showToast({ title: '已保存 ' + toSave.length + ' 条行为记录', icon: 'success' })
    setTimeout(() => { wx.navigateBack() }, 850)
  }
})