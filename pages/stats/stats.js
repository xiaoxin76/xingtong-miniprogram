const IMG_BASE = 'cloud://cloud1-d7g67qqum81c4e350.636c-cloud1-d7g67qqum81c4e350-1549177123/cards/'
const app = getApp()

const MODULES = [
  { id: '01', shortTitle: '社会情感', name: '01 社会情感互动', img: IMG_BASE + 'parenting-boy.webp', color: '#2b5db8' },
  { id: '02', shortTitle: '非语言', name: '02 非语言沟通', img: IMG_BASE + 'reading-boy.webp', color: '#4785e6' },
  { id: '03', shortTitle: '社交关系', name: '03 社交关系与互动', img: IMG_BASE + 'growth-boy.webp', color: '#5c9df5' },
  { id: '04', shortTitle: '重复感觉', name: '04 重复行为与感觉反应', img: IMG_BASE + 'magnifier-boy.webp', color: '#f29238' }
]

const WEEK_DAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

Page({
  data: {
    statusBarHeight: 20,
    currentTab: 'week',
    currentCat: 'all',
    currentCatName: '全部四大类',
    child: { nickname: '星星', avatarText: '星' },
    ageText: '',
    summary: {
      totalRecords: 0,
      observedCount: 0,
      activeModules: 0
    },
    modules: MODULES.map(m => ({
      ...m,
      total: 0,
      observed: 0,
      notObserved: 0,
      other: 0,
      percent: 0
    })),
    activeStatus: {
      observed: 0,
      notObserved: 0,
      other: 0
    },
    scenes: [],
    insight: '当前周期内暂无观察记录，点击上方或底部按钮去记录一次吧。'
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
    const nextCat = this.data.currentCat === id ? 'all' : id
    const found = MODULES.find(m => m.id === nextCat)
    this.setData({
      currentCat: nextCat,
      currentCatName: found ? found.name : '全部四大类'
    }, () => {
      this.refresh()
    })
  },

  resetCategory() {
    this.setData({
      currentCat: 'all',
      currentCatName: '全部四大类'
    }, () => {
      this.refresh()
    })
  },

  onHistory() {
    wx.navigateTo({ url: '/pages/history/history' })
  },

  onOpenAI() {
    wx.navigateTo({ url: '/pages/ai-chat/ai-chat' })
  },
  
  onTrend() {
    wx.navigateTo({ url: '/pages/trend/trend' })
  },

  onGoRecord() {
    wx.switchTab({ url: '/pages/records/records' })
  },

  getChildAndRecords() {
    const g = (app && app.globalData) || {}
    const children = g.children || wx.getStorageSync('children') || []
    const currentChildId = g.currentChildId || wx.getStorageSync('currentChildId')
    let child = g.currentChild || children.find(c => c.id === currentChildId) || children[0] || { nickname: '星星', age: 6 }

    let ageText = ''
    if (child.ageText) {
      ageText = child.ageText
    } else if (child.age) {
      ageText = `${child.age} 岁`
    } else if (child.birthday) {
      const birth = new Date(child.birthday)
      if (!isNaN(birth.getTime())) {
        const diffYears = Math.max(0, Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000)))
        ageText = `${diffYears} 岁`
      }
    }

    const allRecords = g.records || wx.getStorageSync('records') || []
    const records = currentChildId
      ? allRecords.filter(r => !r.childId || r.childId === currentChildId)
      : allRecords

    return {
      child: {
        ...child,
        nickname: child.nickname || child.name || '星星',
        avatarText: (child.nickname || child.name || '星').slice(0, 1)
      },
      ageText,
      records
    }
  },

  normalizeModuleId(rec) {
    const raw = String(rec.moduleId || rec.categoryId || rec.category || rec.module || '')
    if (raw.startsWith('01') || raw.includes('社会情感')) return '01'
    if (raw.startsWith('02') || raw.includes('非语言')) return '02'
    if (raw.startsWith('03') || raw.includes('社交关系')) return '03'
    if (raw.startsWith('04') || raw.includes('重复') || raw.includes('感觉')) return '04'
    return '01'
  },

  normalizeStatus(rec) {
    const s = String(rec.status || rec.result || rec.observed || '')
    if (s === 'observed' || s === 'true' || s === '1' || s.includes('观察到') && !s.includes('未')) return 'observed'
    if (s === 'notObserved' || s === 'false' || s === '0' || s.includes('未观察')) return 'notObserved'
    return 'other'
  },

  getRecordTime(rec) {
    const t = rec.createdAt || rec.timestamp || rec.date || rec.time
    const d = new Date(t)
    return isNaN(d.getTime()) ? new Date() : d
  },

  refresh() {
    const { child, ageText, records } = this.getChildAndRecords()
    const isWeek = this.data.currentTab === 'week'
    const now = new Date()
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime()
    const rangeDays = isWeek ? 7 : 28
    const startMs = todayEnd - rangeDays * 24 * 3600 * 1000 + 1

    const periodRecords = records.filter(r => {
      const ms = this.getRecordTime(r).getTime()
      return ms >= startMs && ms <= todayEnd
    })

    const modMap = {}
    MODULES.forEach(m => {
      modMap[m.id] = {
        id: m.id,
        shortTitle: m.shortTitle,
        name: m.name,
        img: m.img,
        color: m.color,
        total: 0,
        observed: 0,
        notObserved: 0,
        other: 0,
        percent: 0
      }
    })

    let totalObserved = 0
    const sceneCount = {}

    periodRecords.forEach(rec => {
      const mid = this.normalizeModuleId(rec)
      const status = this.normalizeStatus(rec)
      const m = modMap[mid]
      if (m) {
        m.total += 1
        if (status === 'observed') {
          m.observed += 1
          totalObserved += 1
        } else if (status === 'notObserved') {
          m.notObserved += 1
        } else {
          m.other += 1
        }
      }
      const sceneName = rec.scene || rec.sceneName || '家庭'
      sceneCount[sceneName] = (sceneCount[sceneName] || 0) + 1
    })

    const totalRecords = periodRecords.length
    let activeModules = 0
    const modules = MODULES.map(m => {
      const item = modMap[m.id]
      if (item.total > 0) activeModules += 1
      item.percent = totalRecords > 0 ? Math.round((item.total / totalRecords) * 100) : 0
      return item
    })

    const scenes = Object.keys(sceneCount)
      .map(name => ({
        name,
        value: sceneCount[name],
        percent: totalRecords > 0 ? Math.round((sceneCount[name] / totalRecords) * 100) : 0
      }))
      .sort((a, b) => b.value - a.value)

    // 当前筛选类别的状态细分
    const activeCat = this.data.currentCat
    const filteredRecords = activeCat === 'all'
      ? periodRecords
      : periodRecords.filter(r => this.normalizeModuleId(r) === activeCat)

    const activeStatus = { observed: 0, notObserved: 0, other: 0 }
    filteredRecords.forEach(r => {
      activeStatus[this.normalizeStatus(r)] += 1
    })

    // 阶段观察小结文案
    let insight = `近 ${isWeek ? '7 天' : '4 周'}暂无观察记录，建议结合日常互动持续记录。`
    if (totalRecords > 0) {
      const topMod = [...modules].sort((a, b) => b.total - a.total)[0]
      insight = `近 ${isWeek ? '7 天' : '4 周'}共记录 ${totalRecords} 次观察（其中观察到 ${totalObserved} 次），已覆盖 ${activeModules}/4 个行为类别；记录最多的类别为「${topMod.name}」（${topMod.total} 次）。`
    }

    // 构建趋势数据
    const trendPoints = this.buildTrendPoints(filteredRecords, isWeek, now)

    this.setData({
      child,
      ageText,
      summary: {
        totalRecords,
        observedCount: totalObserved,
        activeModules
      },
      modules,
      activeStatus,
      scenes,
      insight
    }, () => {
      this.drawTrendChart(trendPoints)
    })
  },

  buildTrendPoints(records, isWeek, now) {
    const points = []
    if (isWeek) {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
        points.push({ label: WEEK_DAYS[d.getDay()], key, value: 0 })
      }
      records.forEach(r => {
        const d = this.getRecordTime(r)
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
        const pt = points.find(p => p.key === key)
        if (pt) pt.value += 1
      })
    } else {
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime()
      for (let w = 3; w >= 0; w--) {
        const end = todayEnd - w * 7 * 24 * 3600 * 1000
        const start = end - 7 * 24 * 3600 * 1000 + 1
        points.push({ label: `第${4 - w}周`, start, end, value: 0 })
      }
      records.forEach(r => {
        const ms = this.getRecordTime(r).getTime()
        const pt = points.find(p => ms >= p.start && ms <= p.end)
        if (pt) pt.value += 1
      })
    }
    return points
  },

  drawTrendChart(points) {
    const query = this.createSelectorQuery()
    query.select('#trendCanvas')
      .fields({ node: true, size: true })
      .exec(res => {
        if (!res || !res[0] || !res[0].node) return
        const canvas = res[0].node
        const width = res[0].width
        const height = res[0].height
        const dpr = (wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : wx.getSystemInfoSync().pixelRatio) || 2

        canvas.width = width * dpr
        canvas.height = height * dpr
        const ctx = canvas.getContext('2d')
        ctx.scale(dpr, dpr)
        ctx.clearRect(0, 0, width, height)

        const padL = 28
        const padR = 18
        const padT = 26
        const padB = 26
        const chartW = width - padL - padR
        const chartH = height - padT - padB

        const maxVal = Math.max(4, ...points.map(p => p.value))
        const yMax = Math.ceil(maxVal / 2) * 2
        const steps = 4

        // 水平虚线网格与 Y 轴刻度
        ctx.font = '11px sans-serif'
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        for (let i = 0; i <= steps; i++) {
          const val = Math.round((yMax / steps) * i)
          const y = padT + chartH - (chartH / steps) * i
          ctx.fillStyle = '#8fa4c2'
          ctx.fillText(String(val), padL - 8, y)

          ctx.beginPath()
          ctx.setLineDash([4, 4])
          ctx.strokeStyle = 'rgba(130, 165, 214, 0.25)'
          ctx.lineWidth = 1
          ctx.moveTo(padL, y)
          ctx.lineTo(width - padR, y)
          ctx.stroke()
        }
        ctx.setLineDash([])

        const coords = points.map((p, idx) => {
          const x = points.length > 1
            ? padL + (chartW / (points.length - 1)) * idx
            : padL + chartW / 2
          const y = padT + chartH - (p.value / yMax) * chartH
          return { x, y, value: p.value, label: p.label }
        })

        // 折线下方浅蓝渐变填充
        const grad = ctx.createLinearGradient(0, padT, 0, padT + chartH)
        grad.addColorStop(0, 'rgba(43, 93, 184, 0.18)')
        grad.addColorStop(1, 'rgba(43, 93, 184, 0.01)')

        ctx.beginPath()
        coords.forEach((c, i) => {
          if (i === 0) ctx.moveTo(c.x, c.y)
          else {
            const prev = coords[i - 1]
            const cx = (prev.x + c.x) / 2
            ctx.bezierCurveTo(cx, prev.y, cx, c.y, c.x, c.y)
          }
        })
        ctx.lineTo(coords[coords.length - 1].x, padT + chartH)
        ctx.lineTo(coords[0].x, padT + chartH)
        ctx.closePath()
        ctx.fillStyle = grad
        ctx.fill()

        // 主折线
        ctx.beginPath()
        coords.forEach((c, i) => {
          if (i === 0) ctx.moveTo(c.x, c.y)
          else {
            const prev = coords[i - 1]
            const cx = (prev.x + c.x) / 2
            ctx.bezierCurveTo(cx, prev.y, cx, c.y, c.x, c.y)
          }
        })
        ctx.strokeStyle = '#2b5db8'
        ctx.lineWidth = 2.5
        ctx.stroke()

        // 数据圆点、顶部数值与 X 轴标签
        ctx.textAlign = 'center'
        coords.forEach(c => {
          ctx.beginPath()
          ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2)
          ctx.fillStyle = '#ffffff'
          ctx.fill()
          ctx.lineWidth = 2.5
          ctx.strokeStyle = '#2b5db8'
          ctx.stroke()

          ctx.fillStyle = '#2b5db8'
          ctx.font = 'bold 11px sans-serif'
          ctx.textBaseline = 'bottom'
          ctx.fillText(String(c.value), c.x, c.y - 8)

          ctx.fillStyle = '#6b84a8'
          ctx.font = '11px sans-serif'
          ctx.textBaseline = 'top'
          ctx.fillText(c.label, c.x, padT + chartH + 8)
        })
      })
  }
})