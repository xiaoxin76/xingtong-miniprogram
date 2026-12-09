const app = getApp()
const behaviorStats = require('../../utils/behavior-stats.js')
const authGuard = require('../../utils/auth-guard.js')

const MODULES = [
  {
    id: '01',
    shortName: '01 社会情感',
    name: '社会情感互动',
    color: '#2E6CD4',
    icon: 'chat-bubble',
    desc: '共同注意、呼名反应、情绪分享、模仿'
  },
  {
    id: '02',
    shortName: '02 非语言沟通',
    name: '非语言沟通',
    color: '#5C93E8',
    icon: 'view-list',
    desc: '目光接触、面部表情、手势与语言协调'
  },
  {
    id: '03',
    shortName: '03 同伴交往',
    name: '同伴交往与合作游戏',
    color: '#8FBBF3',
    icon: 'home',
    desc: '社交主动性、社交应答、同伴兴趣、合作游戏'
  },
  {
    id: '04',
    shortName: '04 重复与感觉',
    name: '重复行为与感觉反应',
    color: '#F5A623',
    icon: 'error-circle',
    desc: '重复动作、固定玩法、局限兴趣、声音和触觉反应'
  }
]

const CATEGORY_TABS = [
  { id: 'all', shortName: '全部类别', fullName: '全部四大类' },
  { id: '01', shortName: '01 社会情感', fullName: '01 社会情感互动' },
  { id: '02', shortName: '02 非语言沟通', fullName: '02 非语言沟通' },
  { id: '03', shortName: '03 同伴交往', fullName: '03 同伴交往与合作游戏' },
  { id: '04', shortName: '04 重复与感觉', fullName: '04 重复行为与感觉反应' }
]

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

// 周期视图配置：统计范围 + 趋势图跨度
const PERIODS = {
  day: { days: 1, label: '今天', trendTitle: '近 7 天趋势' },
  week: { days: 7, label: '近 7 天', trendTitle: '近 8 周趋势' },
  month: { days: 30, label: '近 30 天', trendTitle: '近 6 个月趋势' },
  year: { days: 365, label: '近 1 年', trendTitle: '近 5 年趋势' }
}

// 本周一 0 点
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
  const date = d instanceof Date ? d : new Date(d)
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
}

// 兼容新版 01~04 模块 ID 及团队现有旧版 5 分类
function resolveModuleId(record) {
  const raw = String(record.module_id || record.moduleId || record.dimensionId || '')
  if (raw === '01' || raw === '02' || raw === '03' || raw === '04') {
    return raw
  }
  const dim = app.getDimension(record.dimensionId)
  const name = dim ? dim.name : ''
  if (name.indexOf('情感') !== -1 || name.indexOf('共同注意') !== -1) return '01'
  if (name.indexOf('语言') !== -1 || name.indexOf('沟通') !== -1) return '02'
  if (name.indexOf('社交') !== -1 || name.indexOf('互动') !== -1 || name.indexOf('日常') !== -1) return '03'
  if (name.indexOf('重复') !== -1 || name.indexOf('感觉') !== -1 || name.indexOf('身体') !== -1 || name.indexOf('运动') !== -1) return '04'
  return '01'
}

// 兼容统一记录状态（默认按 OBSERVED 统计）
function resolveStatus(record) {
  const s = record.record_status || record.recordStatus || 'OBSERVED'
  if (s === 'NOT_OBSERVED' || s === 'NO_OPPORTUNITY' || s === 'NOT_APPLICABLE') {
    return s
  }
  return 'OBSERVED'
}

Page({
  data: {
    statusBarHeight: 20,
    currentTab: 'week',
    currentCat: 'all',
    currentCatName: '全部四大类',
    periodLabel: '近 7 天',
    trendTitle: '近 8 周趋势',
    summary: {
      totalRecords: 0,
      observedCount: 0,
      observedRate: 0,
      activeModules: 0,
      activeDays: 0,
      deltaText: '暂无对比数据',
      deltaTrend: 'flat'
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
    // 不再在 onShow 里重建画布节点：drawChart 会在需要时自行重建，
    // 每次显示都插一次 canvas 会造成布局抖动
    this.refresh()
  },

  // 趋势图已改为「画布离屏绘制 → 导出图片展示」，画布绘制完即从节点树移除，
  // 不会再出现原生组件穿透面板 / tabBar 的问题，这里无需再隐藏或重绘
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
    // 再次点击已选类别时恢复「全部类别」
    this.applyCategory(id === this.data.currentCat ? 'all' : id)
  },

  onResetCategory() {
    if (this.data.currentCat === 'all') return
    this.applyCategory('all')
  },

  applyCategory(cat) {
    let fullName = '全部四大类'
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
    const period = PERIODS[tab] || PERIODS.week
    const periodLabel = period.label
    const days = period.days
    const childId = app.globalData.currentChildId

    const start = new Date()
    start.setDate(start.getDate() - (days - 1))
    start.setHours(0, 0, 0, 0)
    const startKey = toDateKey(start)

    const prevStart = new Date(start)
    prevStart.setDate(start.getDate() - days)
    const prevStartKey = toDateKey(prevStart)

    const allRecords = app.getRecords(childId) || []
    const records = allRecords.filter((r) => toDateKey(r.occurredAt) >= startKey)
    let prevCount = 0
    // 上一周期的分类计数：用来给每类算「比上期多了/少了多少次」
    const prevByModule = { '01': 0, '02': 0, '03': 0, '04': 0 }
    for (let i = 0; i < allRecords.length; i++) {
      const record = allRecords[i]
      const key = toDateKey(record.occurredAt)
      if (key >= prevStartKey && key < startKey) {
        prevCount += 1
        const mid = resolveModuleId(record)
        prevByModule[mid] = (prevByModule[mid] || 0) + 1
      }
    }

    // 1. 按四大模块聚合统计
    const modMap = {}
    for (let i = 0; i < MODULES.length; i++) {
      const m = MODULES[i]
      modMap[m.id] = {
        id: m.id,
        name: m.name,
        color: m.color,
        icon: m.icon,
        desc: m.desc,
        total: 0,
        observed: 0,
        notObserved: 0,
        other: 0,
        percent: 0
      }
    }

    let observedTotal = 0
    for (let i = 0; i < records.length; i++) {
      const r = records[i]
      const mid = resolveModuleId(r)
      const status = resolveStatus(r)
      const bucket = modMap[mid]
      bucket.total += 1
      if (status === 'OBSERVED') {
        bucket.observed += 1
        observedTotal += 1
      } else if (status === 'NOT_OBSERVED') {
        bucket.notObserved += 1
      } else {
        bucket.other += 1
      }
    }

    const totalRecords = records.length
    let activeModules = 0
    let topModule = null
    const modules = MODULES.map((m) => {
      const item = modMap[m.id]
      if (item.total > 0) activeModules += 1
      item.percent = totalRecords > 0 ? Math.round((item.total / totalRecords) * 100) : 0

      // 家长视角的对比文案：直接说「比上期多/少几次」，不说百分比
      const prev = prevByModule[m.id] || 0
      const delta = item.total - prev
      item.prevTotal = prev
      item.delta = delta
      item.deltaTrend = delta > 0 ? 'up' : (delta < 0 ? 'down' : 'flat')
      if (prev === 0 && item.total === 0) {
        item.deltaText = ''
      } else if (delta > 0) {
        item.deltaText = '比上期多 ' + delta + ' 次'
      } else if (delta < 0) {
        item.deltaText = '比上期少 ' + Math.abs(delta) + ' 次'
      } else {
        item.deltaText = '与上期一样'
      }

      if (!topModule || item.total > topModule.total) {
        topModule = item
      }
      return item
    })

    // 条形长度按「本期记录最多的一类」归一，家长一眼能比出多少
    let maxTotal = 0
    modules.forEach((item) => {
      if (item.total > maxTotal) maxTotal = item.total
    })
    modules.forEach((item) => {
      item.barPercent = maxTotal > 0 ? Math.round((item.total / maxTotal) * 100) : 0
    })

    // 2. 场景统计（复用团队 app.js 方法）
    const sceneRaw = app.getSceneDistribution(childId, days)
    const sceneTotal = sceneRaw.reduce((a, b) => a + b.value, 0) || 1
    const scenes = sceneRaw.map((s) => Object.assign({}, s, {
      percent: Math.round((s.value / sceneTotal) * 100)
    }))

    // 3. 核心指标：观察到占比、记录天数、较上期变化
    const observedRate = totalRecords > 0 ? Math.round((observedTotal / totalRecords) * 100) : 0
    const activeDaySet = {}
    for (let i = 0; i < records.length; i++) {
      activeDaySet[toDateKey(records[i].occurredAt)] = 1
    }
    const activeDays = Object.keys(activeDaySet).length
    const diff = totalRecords - prevCount
    let deltaText = '暂无对比数据'
    let deltaTrend = 'flat'
    if (prevCount > 0 || totalRecords > 0) {
      if (diff > 0) {
        deltaText = '较上期 +' + diff + ' 次'
        deltaTrend = 'up'
      } else if (diff < 0) {
        deltaText = '较上期 ' + diff + ' 次'
        deltaTrend = 'down'
      } else {
        deltaText = '与上期持平'
        deltaTrend = 'flat'
      }
    }

    // 4. 客观观察小结（无评价、无诊断措辞）
    // 数字统计与文案统一由 utils/behavior-stats.js 生成，避免与助手口径不一致
    const statsModel = behaviorStats.buildStats(records, { range: tab, allRecords: allRecords })
    const summaryModel = behaviorStats.buildSummary(statsModel)
    // 页面底部已有固定免责说明，这里去掉重复的一行
    const insightLines = summaryModel.lines.filter((line) => line !== behaviorStats.DATA_DISCLAIMER)
    const sampleNote = statsModel.sampleEnough ? '' : statsModel.sampleNote
    const insight = insightLines.join('\n')

    // 最近记录板块已删除：与「行为记录」页重复，明细统一在记录页查看

    // 5. 缓存记录：当前周期用于卡片统计，全量用于趋势图跨周期对比
    this._currentRecords = records
    this._chartRecords = allRecords

    // 趋势数据是否只集中在单个周期（会呈现「前面全平、末尾陡升」的形态）
    const trendPeek = this.buildTrendData()
    const activePoints = trendPeek.yData.filter((v) => v > 0).length
    const trendSparse = activePoints > 0 && activePoints <= 1

    const payload = {
      periodLabel,
      trendTitle: period.trendTitle,
      trendSparse,
      summary: {
        totalRecords,
        observedCount: observedTotal,
        observedRate,
        activeModules,
        activeDays,
        deltaText,
        deltaTrend
      },
      modules,
      scenes,
      insight,
      insightLines,
      sampleNote
    }

    // 切页面回来时数据通常没变，重复 setData 会让整页重绘（趋势曲线跟着闪一下），
    // 用数据指纹判断是否需要更新，没变就直接复用已渲染好的图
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
      // 日视图：近 7 天按天
      const countByDate = {}
      for (let i = 0; i < records.length; i++) {
        const key = toDateKey(records[i].occurredAt)
        countByDate[key] = (countByDate[key] || 0) + 1
      }
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now)
        d.setDate(now.getDate() - i)
        xData.push(WEEKDAY_NAMES[d.getDay()])
        yData.push(countByDate[toDateKey(d)] || 0)
      }
    } else if (tab === 'week') {
      // 周视图：近 8 周按周聚合
      const countByWeek = {}
      for (let i = 0; i < records.length; i++) {
        const key = toDateKey(startOfWeek(records[i].occurredAt))
        countByWeek[key] = (countByWeek[key] || 0) + 1
      }
      for (let i = 7; i >= 0; i--) {
        const s = startOfWeek(now)
        s.setDate(s.getDate() - i * 7)
        xData.push((s.getMonth() + 1) + '/' + s.getDate())
        yData.push(countByWeek[toDateKey(s)] || 0)
      }
    } else if (tab === 'month') {
      // 月视图：近 6 个自然月
      const countByMonth = {}
      for (let i = 0; i < records.length; i++) {
        const rd = new Date(records[i].occurredAt)
        const key = rd.getFullYear() + '-' + (rd.getMonth() + 1)
        countByMonth[key] = (countByMonth[key] || 0) + 1
      }
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const key = d.getFullYear() + '-' + (d.getMonth() + 1)
        xData.push((d.getMonth() + 1) + '月')
        yData.push(countByMonth[key] || 0)
      }
    } else {
      // 年视图：近 5 年按年聚合
      const countByYear = {}
      for (let i = 0; i < records.length; i++) {
        const y = new Date(records[i].occurredAt).getFullYear()
        countByYear[y] = (countByYear[y] || 0) + 1
      }
      for (let i = 4; i >= 0; i--) {
        const y = now.getFullYear() - i
        xData.push(y + '年')
        yData.push(countByYear[y] || 0)
      }
    }

    return { xData, yData }
  },

  drawChart() {
    const chartData = this.buildTrendData()
    const xData = chartData.xData
    const yData = chartData.yData

    // 同一份数据只导出一次图片：来回切页面时不重画、也不换图，曲线才不会闪烁
    const sig = this.data.currentTab + '|' + this.data.currentCat + '|' + yData.join(',') + '|' + xData.join(',')
    if (sig === this._renderedSig) return

    // canvas 绘制完就会被移除（改用图片展示），需要时自动重建
    if (!this.data.chartVisible) {
      this.setData({ chartVisible: true }, () => {
        // 等画布节点完成布局再取尺寸绘制
        setTimeout(() => this.drawChart(), 120)
      })
      return
    }

    let lineColor = '#2E6CD4'
    let areaStart = 'rgba(46, 108, 212, 0.26)'
    if (this.data.currentCat === '04') {
      lineColor = '#F5A623'
      areaStart = 'rgba(245, 166, 35, 0.26)'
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
      // 刻度取 4 等分的整数（如 20/15/10/5/0），避免出现 16/12/8/4 这种不好读的数值
      const peak = Math.max.apply(null, yData.concat([4]))
      const maxVal = Math.max(8, Math.ceil((peak * 1.15) / 4) * 4)

      // 横向虚线网格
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
      // 底部留 6px：0 值不会和底部网格线压在一起、糊成一条粗线
      const plotBottom = pad.top + chartH - 6
      const plotH = plotBottom - pad.top
      const points = yData.map((v, i) => ({
        x: pad.left + stepX * i,
        y: plotBottom - (v / maxVal) * plotH,
        val: v
      }))

      // 渐变填充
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

      // 折线
      ctx.beginPath()
      ctx.strokeStyle = lineColor
      ctx.lineWidth = 3
      ctx.moveTo(points[0].x, points[0].y)
      for (let i = 0; i < points.length - 1; i++) {
        const midX = (points[i].x + points[i + 1].x) / 2
        ctx.bezierCurveTo(midX, points[i].y, midX, points[i + 1].y, points[i + 1].x, points[i + 1].y)
      }
      ctx.stroke()

      // 圆点、数值与 X 轴文字
      ctx.textAlign = 'center'
      points.forEach((p, i) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.lineWidth = 2.5
        ctx.strokeStyle = lineColor
        ctx.stroke()

        // 数值标签：仅非零显示，避免空数据拥挤
        if (p.val > 0) {
          ctx.fillStyle = lineColor
          ctx.font = 'bold 11px sans-serif'
          ctx.fillText(String(p.val), p.x, p.y - 10)
        }

        ctx.fillStyle = '#8FA6BF'
        ctx.font = '10px sans-serif'
        ctx.fillText(xData[i], p.x, height - 8)
      })

      // 画布是原生组件、层级压过自定义 tabBar，这里绘制完导出成图片展示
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
          // 图片已生成，立刻把原生画布从节点树上摘掉，彻底避免层级穿透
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

  onTrend() {
    wx.navigateTo({ url: '/pages/trend/trend' })
  },

  onOpenAI() {
    wx.navigateTo({ url: '/pages/ai-chat/ai-chat' })
  }
})