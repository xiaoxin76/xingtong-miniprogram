const app = getApp()

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    days: 14,
    ranges: [
      { value: 7, label: '近 7 天' },
      { value: 14, label: '近 14 天' },
      { value: 30, label: '近 30 天' }
    ],
    labels: [],
    values: [],
    countValues: [],
    dimLabels: [],
    dimValues: [],
    peak: 0,
    peakDate: '',
    average: 0,
    changeText: '—',
    insight: ''
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    this.setData({ isMock: app.isMock() })
    this.refresh()
  },

  onDaysTap(e) {
    this.setData({ days: Number(e.currentTarget.dataset.value) })
    this.refresh()
  },

  refresh() {
    const days = this.data.days
    const childId = app.globalData.currentChildId
    const trend = app.getTrendSeries(childId, days)
    const countValues = trend.countValues
    const dist = app.getDimensionDistribution(childId, days)
    const peak = Math.max(...trend.values, 0)
    const peakIndex = trend.values.indexOf(peak)
    const average = trend.values.length
      ? (trend.values.reduce((a, b) => a + b, 0) / trend.values.length).toFixed(1)
      : '0.0'
    const half = Math.floor(trend.values.length / 2)
    const first = trend.values.slice(0, half).reduce((a, b) => a + b, 0)
    const last = trend.values.slice(half).reduce((a, b) => a + b, 0)
    const change = first ? Math.round(((last - first) / first) * 100) : 0
    const changeText = `${change >= 0 ? '↑' : '↓'} ${Math.abs(change)}%`

    let insight = '所选周期内暂无记录，趋势图将在产生记录后自动生成。'
    if (trend.total) {
      insight = `近 ${days} 天共记录 ${trend.total} 次观察，平均每天 ${average} 次；记录最多的一天是 ${trend.labels[peakIndex]}（${peak} 次）。后半周期较前半周期${change >= 0 ? '增加' : '减少'} ${Math.abs(change)}%。`
    }

    this.setData({
      labels: trend.labels,
      values: trend.values,
      countValues,
      dimLabels: dist.map((d) => d.name),
      dimValues: dist.map((d) => d.value),
      peak,
      peakDate: trend.labels[peakIndex] || '—',
      average,
      changeText,
      insight
    })
  },

  onBack() { wx.navigateBack() }
})
