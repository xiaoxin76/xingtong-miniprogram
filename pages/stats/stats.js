const app = getApp()

const MODULES = [
  { id: '01', shortTitle: '社会情感', name: '01 社会情感互动', icon: 'heart', color: '#2b5db8', softBg: '#e4efff' },
  { id: '02', shortTitle: '非语言', name: '02 非语言沟通', icon: 'chat', color: '#4785e6', softBg: '#e8f3ff' },
  { id: '03', shortTitle: '社交关系', name: '03 社交关系与互动', icon: 'usergroup', color: '#5c9df5', softBg: '#edf6ff' },
  { id: '04', shortTitle: '重复感觉', name: '04 重复行为与感觉反应', icon: 'star', color: '#f29238', softBg: '#fff2e0' }
]

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function pad2(n) {
  return n < 10 ? '0' + n : '' + n
}

function toDateKey(d) {
  const date = d instanceof Date ? d : new Date(d)
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
}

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
    child: { nickname: '未选择档案', avatarText: '星' },
    ageText: '',
    currentTab: 'week',
    currentCat: 'all',
    currentCatName: '全部四大类',
    summary: { totalRecords: 0, observedCount: 0, activeModules: 0 },
    activeStatus: { observed: 0, notObserved: 0, other: 0 },
    modules: [],
    scenes: [],
    insight: ''
  },

  onLoad() {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this.setData({ statusBarHeight: winInfo.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3 })
    }
    setTimeout(() => {
      this.refresh()
    }, 60)
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.currentTab) return
    this.setData({ currentTab: tab }, () => {
      this.refresh()
    })
  },

  switchCategory(e) {
    const id = e.currentTarget.dataset.id
    // 再次点击当前已选中的卡片，切回“全部四大类”
    const nextCat = this.data.currentCat === id ? 'all' : id
    this.applyCategory(nextCat)
  },

  resetCategory() {
    this.applyCategory('all')
  },

  applyCategory(catId) {
    let fullName = '全部四大类'
    let statusObj = this._allStatus || { observed: 0, notObserved: 0, other: 0 }

    if (catId !== 'all') {
      for (let i = 0; i < this.data.modules.length; i++) {
        const m = this.data.modules[i]
        if (m.id === catId) {
          fullName = m.name
          statusObj = { observed: m.observed, notObserved: m.notObserved, other: m.other }
          break
        }
      }
    }

    this.setData({
      currentCat: catId,
      currentCatName: fullName,
      activeStatus: statusObj
    }, () => {
      this.drawChart()
    })
  },

  refresh() {
    const tab = this.data.currentTab
    const days = tab === 'week' ? 7 : 28
    const childId = app.globalData.currentChildId
    const child = app.getCurrentChild() || { nickname: '未选择档案', avatarText: '星' }
    const records = app.getRecordsInDays(childId, days)

    const modMap = {}
    for (let i = 0; i < MODULES.length; i++) {
      const m = MODULES[i]
      modMap[m.id] = {
        id: m.id,
        shortTitle: m.shortTitle,
        name: m.name,
        icon: m.icon,
        color: m.color,
        softBg: m.softBg,
        total: 0,
        observed: 0,
        notObserved: 0,
        other: 0,
        percent: 0
      }
    }

    let observedTotal = 0
    let notObservedTotal = 0
    let otherTotal = 0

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
        notObservedTotal += 1
      } else {
        bucket.other += 1
        otherTotal += 1
      }
    }

    const totalRecords = records.length
    let activeModules = 0
    let topModule = null
    const modules = MODULES.map((m) => {
      const item = modMap[m.id]
      if (item.total > 0) activeModules += 1
      item.percent = totalRecords > 0 ? Math.round((item.total / totalRecords) * 100) : 0
      if (!topModule || item.total > topModule.total) {
        topModule = item
      }
      return item
    })

    const sceneRaw = app.getSceneDistribution(childId, days)
    const sceneTotal = sceneRaw.reduce((a, b) => a + b.value, 0) || 1
    const scenes = sceneRaw.map((s) => Object.assign({}, s, {
      percent: Math.round((s.value / sceneTotal) * 100)
    }))

    const periodLabel = tab === 'week' ? '近 7 天' : '近 4 周'
    let insight = periodLabel + '内暂无观察记录，完成记录后将在此按四大类别汇总。'
    if (totalRecords > 0 && topModule) {
      insight = periodLabel + '共记录 ' + totalRecords + ' 次观察（其中观察到 ' + observedTotal + ' 次），已覆盖 ' + activeModules + '/4 个行为类别；记录最多的类别为「' + topModule.name + '」（' + topModule.total + ' 次）。'
    }

    this._currentRecords = records
    this._allStatus = { observed: observedTotal, notObserved: notObservedTotal, other: otherTotal }

    let activeStatus = this._allStatus
    if (this.data.currentCat !== 'all' && modMap[this.data.currentCat]) {
      const cur = modMap[this.data.currentCat]
      activeStatus = { observed: cur.observed, notObserved: cur.notObserved, other: cur.other }
    }

    this.setData({
      child,
      ageText: app.getChildAge(child),
      summary: {
        totalRecords,
        observedCount: observedTotal,
        activeModules
      },
      activeStatus,
      modules,
      scenes,
      insight
    }, () => {
      setTimeout(() => {
        this.drawChart()
      }, 100)
    })
  },

  buildTrendData() {
    const tab = this.data.currentTab
    const cat = this.data.currentCat
    const records = (this._currentRecords || []).filter((r) => {
      if (cat === 'all') return true
      return resolveModuleId(r) === cat
    })

    const xData = []
    const yData = []
    const now = new Date()
    now.setHours(0, 0, 0, 0)

    if (tab === 'week') {
      const countByDate = {}
      for (let i = 0; i < records.length; i++) {
        const key = toDateKey(records[i].occurredAt)
        countByDate[key] = (countByDate[key] || 0) + 1
      }
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now)
        d.setDate(now.getDate() - i)
        const key = toDateKey(d)
        xData.push(WEEKDAY_NAMES[d.getDay()])
        yData.push(countByDate[key] || 0)
      }
    } else {
      const weekCounts = [0, 0, 0, 0]
      for (let i = 0; i < records.length; i++) {
        const rd = new Date(records[i].occurredAt)
        rd.setHours(0, 0, 0, 0)
        const diffDays = Math.floor((now.getTime() - rd.getTime()) / 86400000)
        if (diffDays >= 0 && diffDays < 28) {
          const weekIdx = 3 - Math.floor(diffDays / 7)
          weekCounts[weekIdx] += 1
        }
      }
      xData.push('第1周', '第2周', '第3周', '第4周')
      for (let i = 0; i < 4; i++) {
        yData.push(weekCounts[i])
      }
    }

    return { xData, yData }
  },

  drawChart() {
    const chartData = this.buildTrendData()
    const xData = chartData.xData
    const yData = chartData.yData

    let lineColor = '#2b5db8'
    let areaStart = 'rgba(43, 93, 184, 0.24)'
    if (this.data.currentCat === '04') {
      lineColor = '#f29238'
      areaStart = 'rgba(242, 146, 56, 0.26)'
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

      const pad = { top: 26, right: 22, bottom: 26, left: 34 }
      const chartW = width - pad.left - pad.right
      const chartH = height - pad.top - pad.bottom
      const maxVal = Math.max.apply(null, yData.concat([4])) + 2

      ctx.strokeStyle = '#e8f1ff'
      ctx.fillStyle = '#8aa3c7'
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
      const points = yData.map((v, i) => ({
        x: pad.left + stepX * i,
        y: pad.top + chartH - (v / maxVal) * chartH,
        val: v
      }))

      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + chartH)
      grad.addColorStop(0, areaStart)
      grad.addColorStop(1, 'rgba(43, 93, 184, 0.02)')
      ctx.beginPath()
      ctx.moveTo(points[0].x, pad.top + chartH)
      ctx.lineTo(points[0].x, points[0].y)
      for (let i = 0; i < points.length - 1; i++) {
        const midX = (points[i].x + points[i + 1].x) / 2
        ctx.bezierCurveTo(midX, points[i].y, midX, points[i + 1].y, points[i + 1].x, points[i + 1].y)
      }
      const last = points[points.length - 1]
      ctx.lineTo(last.x, pad.top + chartH)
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

        ctx.fillStyle = lineColor
        ctx.font = 'bold 11px sans-serif'
        ctx.fillText(String(p.val), p.x, p.y - 10)

        ctx.fillStyle = '#6b82a3'
        ctx.font = '11px sans-serif'
        ctx.fillText(xData[i], p.x, height - 6)
      })
    })
  },

  onTrend() {
    wx.navigateTo({ url: '/pages/trend/trend' })
  },

  onHistory() {
    wx.navigateTo({ url: '/pages/history/history' })
  },

  onGoRecord() {
    wx.switchTab({ url: '/pages/records/records' })
  }
})