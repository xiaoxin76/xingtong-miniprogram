const app = getApp()
const scaleConfig = require('../../utils/scale-config.js')
const behaviorData = require('../../utils/behavior-data.js')
const behaviorStats = require('../../utils/behavior-stats.js')
const authGuard = require('../../utils/auth-guard.js')

const MODULES = scaleConfig.DIMENSIONS.map((d) => ({
  id: d.id,
  shortName: d.short,
  name: d.name,
  color: d.color,
  icon: d.icon,
  desc: d.subtitle
}))

const CATEGORY_TABS = [
  { id: 'all', shortName: '全部三维', fullName: '全部三个维度' },
  { id: 'D1', shortName: '社会互动', fullName: '维度一 · 社会互动与共同注意' },
  { id: 'D2', shortName: '沟通与游戏', fullName: '维度二 · 沟通信号与社交游戏' },
  { id: 'D3', shortName: '重复与感觉', fullName: '维度三 · 重复行为、适应与感觉反应' }
]

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const PERIODS = {
  day: { days: 1, label: '今天', trendTitle: '近 7 天趋势' },
  week: { days: 7, label: '近 7 天', trendTitle: '近 8 周趋势' },
  month: { days: 30, label: '近一个月', trendTitle: '近 6 个月趋势' },
  year: { days: 365, label: '近 1 年', trendTitle: '近 5 年趋势' }
}

function startOfWeek(d) {
  const date = new Date(d)
  date.setHours(0, 0, 0, 0)
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return date
}

function pad2(n) {
  return n < 10 ? '0' + n : '' + n
}

function toDateKey(d) {
  const date = d instanceof Date ? d : new Date(behaviorData.parseTime(d))
  if (isNaN(date.getTime())) return ''
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
}

function resolveModuleId(record) {
  return behaviorData.normalizeDimensionId(record)
}

Page({
  data: {
    statusBarHeight: 20,
    // 默认展示「近一个月」，与量表回顾期一致
    currentTab: 'month',
    currentCat: 'all',
    currentCatName: '全部三个维度',
    periodLabel: '近一个月',
    trendTitle: '近 6 个月趋势',
    ageText: '未填写月龄',
    bandLabel: '16—72 月龄适用',
    summary: {
      totalRecords: 0,
      validCoreCount: 0,
      naCount: 0,
      activeModules: 0,
      activeDays: 0,
      deltaText: '暂无对比数据',
      deltaTrend: 'flat'
    },
    scale: {
      version: scaleConfig.SCALE_VERSION,
      versionChanged: false,
      versionNote: '',
      answeredCoreCount: 0,
      validCoreCount: 0,
      hasScaleRecords: false,
      dimensions: [],
      auxList: [],
      filledAuxCount: 0
    },
    modules: [],
    scenes: [],
    chartVisible: true,
    chartImage: '',
    trendSparse: false,
    insight: '',
    insightLines: [],
    sampleNote: ''
  },

  onLoad() {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this.setData({ statusBarHeight: winInfo.statusBarHeight || 20 })
  },

  onShow() {
    if (!authGuard.guard()) return
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      const tabBar = this.getTabBar()
      tabBar.setData({ selected: 3 })
      if (typeof tabBar.updateUnread === 'function') tabBar.updateUnread()
    }
    this.refresh()
  },

  onAssistantPanel() {},

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.currentTab) return
    this.setData({ currentTab: tab }, () => {
      this.refresh()
    })
  },

  switchCategory(e) {
    const id = e.currentTarget.dataset.id
    this.applyCategory(id === this.data.currentCat ? 'all' : id)
  },

  onResetCategory() {
    if (this.data.currentCat === 'all') return
    this.applyCategory('all')
  },

  applyCategory(cat) {
    let fullName = '全部三个维度'
    for (let i = 0; i < CATEGORY_TABS.length; i++) {
      if (CATEGORY_TABS[i].id === cat) {
        fullName = CATEGORY_TABS[i].fullName
        break
      }
    }
    this.setData({ currentCat: cat, currentCatName: fullName }, () => {
      const peek = this.buildTrendData()
      const active = peek.yData.filter((v) => v > 0).length
      this.setData({ trendSparse: active > 0 && active <= 1 })
      this.drawChart()
    })
  },

  refresh() {
    const tab = this.data.currentTab
    const period = PERIODS[tab] || PERIODS.month
    const periodLabel = period.label
    const days = period.days
    const childId = app.globalData.currentChildId
    const child = app.getCurrentChild ? app.getCurrentChild() : null
    const ageMonths = child && child.birthday ? behaviorData.calcAgeMonths(child.birthday) : null
    const band = scaleConfig.getAgeBand(ageMonths)

    const start = new Date()
    start.setDate(start.getDate() - (days - 1))
    start.setHours(0, 0, 0, 0)
    const startKey = toDateKey(start)

    const prevStart = new Date(start)
    prevStart.setDate(start.getDate() - days)
    const prevStartKey = toDateKey(prevStart)

    const allRaw = app.getRecords(childId) || []
    const allNormalized = behaviorData.mergeRecords(allRaw)
    const periodAll = allNormalized.filter((r) => toDateKey(r.occurredAt) >= startKey)
    // 核心三维记录（排除 AUX 辅助信息，避免污染频次与趋势）
    const coreRecords = periodAll.filter((r) => r.dimensionId !== 'AUX')

    let prevCount = 0
    const prevByModule = { D1: 0, D2: 0, D3: 0 }
    allNormalized.forEach((rec) => {
      if (rec.dimensionId === 'AUX') return
      const key = toDateKey(rec.occurredAt)
      if (key >= prevStartKey && key < startKey) {
        prevCount += 1
        if (prevByModule[rec.dimensionId] !== undefined) {
          prevByModule[rec.dimensionId] += 1
        }
      }
    })

    // 1. 按 3 个核心维度统计记录频次
    const modMap = {}
    MODULES.forEach((m) => {
      modMap[m.id] = {
        id: m.id,
        name: m.name,
        color: m.color,
        icon: m.icon,
        desc: m.desc,
        total: 0
      }
    })
    coreRecords.forEach((r) => {
      if (modMap[r.dimensionId]) modMap[r.dimensionId].total += 1
    })

    const totalRecords = coreRecords.length
    let activeModules = 0
    let maxTotal = 0
    const modules = MODULES.map((m) => {
      const item = modMap[m.id]
      if (item.total > 0) activeModules += 1
      if (item.total > maxTotal) maxTotal = item.total
      const prev = prevByModule[m.id] || 0
      const delta = item.total - prev
      item.delta = delta
      item.deltaTrend = delta > 0 ? 'up' : (delta < 0 ? 'down' : 'flat')
      if (prev === 0 && item.total === 0) item.deltaText = ''
      else if (delta > 0) item.deltaText = '比上期多 ' + delta + ' 条'
      else if (delta < 0) item.deltaText = '比上期少 ' + Math.abs(delta) + ' 条'
      else item.deltaText = '与上期一致'
      return item
    })
    modules.forEach((item) => {
      item.barPercent = maxTotal > 0 ? Math.round((item.total / maxTotal) * 100) : 0
    })

    // 2. 场景分布
    const sceneCountMap = {}
    coreRecords.forEach((r) => {
      const name = r.scene || '未填写'
      sceneCountMap[name] = (sceneCountMap[name] || 0) + 1
    })
    const sceneTotal = totalRecords || 1
    const scenes = Object.keys(sceneCountMap)
      .map((name) => ({
        name: name,
        value: sceneCountMap[name],
        percent: Math.round((sceneCountMap[name] / sceneTotal) * 100)
      }))
      .sort((a, b) => b.value - a.value)

    // 3. 统一通过 behaviorStats 计算量表三维覆盖率、NA 排除、独立辅助信息与客观小结
    const statsModel = behaviorStats.buildStats(periodAll, {
      range: tab,
      allRecords: allNormalized,
      includeResearchScore: scaleConfig.RESEARCH_SCORE_ENABLED
    })
    const summaryModel = behaviorStats.buildSummary(statsModel)
    const insightLines = summaryModel.lines.filter((line) => line !== behaviorStats.DATA_DISCLAIMER)
    const sampleNote = statsModel.sampleEnough ? '' : statsModel.sampleNote
    const insight = insightLines.join('\n')

    const diff = totalRecords - prevCount
    let deltaText = '暂无对比数据'
    let deltaTrend = 'flat'
    if (prevCount > 0 || totalRecords > 0) {
      if (diff > 0) {
        deltaText = '较上期 +' + diff + ' 条'
        deltaTrend = 'up'
      } else if (diff < 0) {
        deltaText = '较上期 ' + diff + ' 条'
        deltaTrend = 'down'
      } else {
        deltaText = '与上期持平'
        deltaTrend = 'flat'
      }
    }

    this._currentRecords = coreRecords
    this._chartRecords = allNormalized.filter((r) => r.dimensionId !== 'AUX')

    const trendPeek = this.buildTrendData()
    const activePoints = trendPeek.yData.filter((v) => v > 0).length
    const trendSparse = activePoints > 0 && activePoints <= 1

    const payload = {
      periodLabel: periodLabel,
      trendTitle: period.trendTitle,
      trendSparse: trendSparse,
      ageText: ageMonths !== null ? ageMonths + ' 月龄' : '未填写月龄',
      bandLabel: band ? band.label : '16—72 月龄适用',
      summary: {
        totalRecords: totalRecords,
        validCoreCount: statsModel.scale.validCoreCount,
        naCount: statsModel.naCount,
        activeModules: activeModules,
        activeDays: statsModel.activeDays,
        deltaText: deltaText,
        deltaTrend: deltaTrend
      },
      scale: statsModel.scale,
      modules: modules,
      scenes: scenes,
      insight: insight,
      insightLines: insightLines,
      sampleNote: sampleNote
    }

    const sig = JSON.stringify(payload)
    if (sig === this._dataSig) {
      this.drawChart()
      return
    }
    this._dataSig = sig

    this.setData(payload, () => {
      setTimeout(() => {
        this.drawChart()
      }, 100)
    })
  },

  buildTrendData() {
    const tab = this.data.currentTab
    const cat = this.data.currentCat
    const records = (this._chartRecords || this._currentRecords || []).filter((r) => {
      if (cat === 'all') return true
      return resolveModuleId(r) === cat
    })

    const xData = []
    const yData = []
    const now = new Date()
    now.setHours(0, 0, 0, 0)

    if (tab === 'day') {
      const countByDate = {}
      records.forEach((r) => {
        const key = toDateKey(r.occurredAt)
        if (key) countByDate[key] = (countByDate[key] || 0) + 1
      })
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now)
        d.setDate(now.getDate() - i)
        xData.push(WEEKDAY_NAMES[d.getDay()])
        yData.push(countByDate[toDateKey(d)] || 0)
      }
    } else if (tab === 'week') {
      const countByWeek = {}
      records.forEach((r) => {
        const key = toDateKey(startOfWeek(behaviorData.parseTime(r.occurredAt)))
        if (key) countByWeek[key] = (countByWeek[key] || 0) + 1
      })
      for (let i = 7; i >= 0; i--) {
        const s = startOfWeek(now)
        s.setDate(s.getDate() - i * 7)
        xData.push((s.getMonth() + 1) + '/' + s.getDate())
        yData.push(countByWeek[toDateKey(s)] || 0)
      }
    } else if (tab === 'month') {
      const countByMonth = {}
      records.forEach((r) => {
        const rd = new Date(behaviorData.parseTime(r.occurredAt))
        if (isNaN(rd.getTime())) return
        const key = rd.getFullYear() + '-' + (rd.getMonth() + 1)
        countByMonth[key] = (countByMonth[key] || 0) + 1
      })
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const key = d.getFullYear() + '-' + (d.getMonth() + 1)
        xData.push((d.getMonth() + 1) + '月')
        yData.push(countByMonth[key] || 0)
      }
    } else {
      const countByYear = {}
      records.forEach((r) => {
        const rd = new Date(behaviorData.parseTime(r.occurredAt))
        if (isNaN(rd.getTime())) return
        const y = rd.getFullYear()
        countByYear[y] = (countByYear[y] || 0) + 1
      })
      for (let i = 4; i >= 0; i--) {
        const y = now.getFullYear() - i
        xData.push(y + '年')
        yData.push(countByYear[y] || 0)
      }
    }

    return { xData: xData, yData: yData }
  },

  drawChart() {
    const chartData = this.buildTrendData()
    const xData = chartData.xData
    const yData = chartData.yData

    const sig = this.data.currentTab + '|' + this.data.currentCat + '|' + yData.join(',') + '|' + xData.join(',')
    if (sig === this._renderedSig) return

    if (!this.data.chartVisible) {
      this.setData({ chartVisible: true }, () => {
        setTimeout(() => this.drawChart(), 120)
      })
      return
    }

    let lineColor = '#2E6CD4'
    let areaStart = 'rgba(46, 108, 212, 0.26)'
    if (this.data.currentCat === 'D3') {
      lineColor = '#F5A623'
      areaStart = 'rgba(245, 166, 35, 0.26)'
    } else if (this.data.currentCat === 'D2') {
      lineColor = '#5C93E8'
      areaStart = 'rgba(92, 147, 232, 0.26)'
    }

    const query = wx.createSelectorQuery().in(this)
    query.select('#trendCanvas').fields({ node: true, size: true }).exec((res) => {
      if (!res || !res[0] || !res[0].node) return
      const canvas = res[0].node
      const ctx = canvas.getContext('2d')
      const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : { pixelRatio: 2 }
      const dpr = winInfo.pixelRatio || 2
      const width = res[0].width
      const height = res[0].height

      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, width, height)

      const pad = { top: 28, right: 24, bottom: 28, left: 36 }
      const chartW = width - pad.left - pad.right
      const chartH = height - pad.top - pad.bottom
      const peak = Math.max.apply(null, yData.concat([4]))
      const maxVal = Math.max(8, Math.ceil((peak * 1.15) / 4) * 4)

      ctx.strokeStyle = '#E3EFFC'
      ctx.fillStyle = '#93A5BC'
      ctx.font = '11px sans-serif'
      ctx.textAlign = 'right'
      for (let i = 0; i <= 4; i++) {
        const y = pad.top + (chartH / 4) * i
        const val = Math.round(maxVal - (maxVal / 4) * i)
        ctx.beginPath()
        ctx.setLineDash([4, 4])
        ctx.moveTo(pad.left, y)
        ctx.lineTo(width - pad.right, y)
        ctx.stroke()
        ctx.fillText(String(val), pad.left - 8, y + 4)
      }
      ctx.setLineDash([])

      const stepX = xData.length > 1 ? chartW / (xData.length - 1) : 0
      const plotBottom = pad.top + chartH - 6
      const plotH = plotBottom - pad.top
      const points = yData.map((v, i) => ({
        x: pad.left + stepX * i,
        y: plotBottom - (v / maxVal) * plotH,
        val: v
      }))

      const grad = ctx.createLinearGradient(0, pad.top, 0, plotBottom)
      grad.addColorStop(0, areaStart)
      grad.addColorStop(1, 'rgba(46, 108, 212, 0.02)')
      ctx.beginPath()
      ctx.moveTo(points[0].x, plotBottom)
      ctx.lineTo(points[0].x, points[0].y)
      for (let i = 0; i < points.length - 1; i++) {
        const midX = (points[i].x + points[i + 1].x) / 2
        ctx.bezierCurveTo(midX, points[i].y, midX, points[i + 1].y, points[i + 1].x, points[i + 1].y)
      }
      const last = points[points.length - 1]
      ctx.lineTo(last.x, plotBottom)
      ctx.closePath()
      ctx.fillStyle = grad
      ctx.fill()

      ctx.beginPath()
      ctx.strokeStyle = lineColor
      ctx.lineWidth = 3
      ctx.moveTo(points[0].x, points[0].y)
      for (let i = 0; i < points.length - 1; i++) {
        const midX = (points[i].x + points[i + 1].x) / 2
        ctx.bezierCurveTo(midX, points[i].y, midX, points[i + 1].y, points[i + 1].x, points[i + 1].y)
      }
      ctx.stroke()

      ctx.textAlign = 'center'
      points.forEach((p, i) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.lineWidth = 2.5
        ctx.strokeStyle = lineColor
        ctx.stroke()

        if (p.val > 0) {
          ctx.fillStyle = lineColor
          ctx.font = 'bold 11px sans-serif'
          ctx.fillText(String(p.val), p.x, p.y - 10)
        }

        ctx.fillStyle = '#8FA6BF'
        ctx.font = '10px sans-serif'
        ctx.fillText(xData[i], p.x, height - 8)
      })

      wx.canvasToTempFilePath({
        canvas: canvas,
        x: 0,
        y: 0,
        width: width,
        height: height,
        destWidth: Math.round(width * dpr),
        destHeight: Math.round(height * dpr),
        success: (r) => {
          if (!r || !r.tempFilePath) return
          this._renderedSig = sig
          this.setData({ chartImage: r.tempFilePath, chartVisible: false })
        },
        fail: () => {
          this._renderedSig = ''
          this.setData({ chartVisible: false })
        }
      })
    })
  },

  onGoDimension(e) {
    const dimId = e.currentTarget.dataset.id
    if (dimId) wx.setStorageSync('open_record_category', dimId)
    wx.switchTab({ url: '/pages/records/records' })
  },

  onGoAux() {
    wx.setStorageSync('open_record_category', 'AUX')
    wx.switchTab({ url: '/pages/records/records' })
  },

  onTrend() {
    wx.navigateTo({ url: '/pages/trend/trend' })
  },

  onOpenAI() {
    wx.navigateTo({ url: '/pages/ai-chat/ai-chat' })
  },

  // 量表自评现在是行为记录页的二级流程：用 storage 标记，switchTab 后自动展开
  onOpenScale() {
    wx.setStorageSync('open_record_scale', true)
    wx.switchTab({ url: '/pages/records/records' })
  }
})