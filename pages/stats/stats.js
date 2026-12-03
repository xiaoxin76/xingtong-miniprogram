const app = getApp()

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    child: null,
    ageText: '',
    days: 30,
    ranges: [
      { value: 7, label: '近 7 天' },
      { value: 30, label: '近 30 天' },
      { value: 90, label: '近 90 天' }
    ],
    summary: { records: 0, times: 0, dimensions: 0, scenes: 0 },
    freqLabels: [],
    freqValues: [],
    distLabels: [],
    distValues: [],
    distColors: [],
    scenes: [],
    insight: ''
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3 })
    }
    this.refresh()
  },

  onDaysTap(e) {
    this.setData({ days: Number(e.currentTarget.dataset.value) })
    this.refresh()
  },

  refresh() {
    const days = this.data.days
    const child = app.getCurrentChild() || { nickname: '未选择档案', avatarText: '?' }
    const records = app.getRecordsInDays(app.globalData.currentChildId, days)

    const freq = app.getIndicatorFrequency(app.globalData.currentChildId, days, 6)
    const dist = app.getDimensionDistribution(app.globalData.currentChildId, days)
    const sceneRaw = app.getSceneDistribution(app.globalData.currentChildId, days)
    const sceneTotal = sceneRaw.reduce((a, b) => a + b.value, 0) || 1
    const scenes = sceneRaw.map((s) => Object.assign({}, s, {
      percent: Math.round((s.value / sceneTotal) * 100)
    }))

    const times = records.reduce((sum, r) => sum + Number(r.count || 1), 0)
    let insight = '当前所选周期内暂无记录，开始记录后即可查看行为分布。'
    if (freq.length) {
      insight = `近 ${days} 天共记录 ${records.length} 次观察，累计行为 ${times} 次；最常记录的行为是「${freq[0].name}」，共 ${freq[0].value} 次。`
    }

    this.setData({
      isMock: app.isMock(),
      child,
      ageText: app.getChildAge(child),
      summary: {
        records: records.length,
        times,
        dimensions: dist.length,
        scenes: scenes.length
      },
      freqLabels: freq.map((f) => f.name),
      freqValues: freq.map((f) => f.value),
      distLabels: dist.map((d) => d.name),
      distValues: dist.map((d) => d.value),
      distColors: dist.map((d) => d.color),
      scenes,
      insight
    })
  },

  onTrend() {
    wx.navigateTo({ url: '/pages/trend/trend' })
  },

  onHistory() {
    wx.navigateTo({ url: '/pages/history/history' })
  }
})
