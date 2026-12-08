const FONT = '10px -apple-system, "PingFang SC", sans-serif'

Component({
  properties: {
    type: { type: String, value: 'bar' },
    labels: { type: Array, value: [] },
    values: { type: Array, value: [] },
    colors: { type: Array, value: [] },
    height: { type: Number, value: 360 },
    suffix: { type: String, value: '次' },
    showValue: { type: Boolean, value: true }
  },

  data: {
    legend: [],
    tooltip: { show: false, x: 0, y: 0, text: '' }
  },

  observers: {
    'type, labels, values, colors, height': function () {
      this._scheduleDraw()
    }
  },

  lifetimes: {
    attached() {
      this._geom = null
      this._timer = null
    },
    ready() {
      this._scheduleDraw()
    },
    detached() {
      if (this._timer) clearTimeout(this._timer)
    }
  },

  methods: {
    _scheduleDraw() {
      if (this._timer) clearTimeout(this._timer)
      this._timer = setTimeout(() => this.draw(), 40)
    },

    draw() {
      const query = this.createSelectorQuery()
      query.select('#xtchart').fields({ node: true, size: true }).exec((res) => {
        if (!res || !res[0] || !res[0].node) return
        const canvas = res[0].node
        const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
        const dpr = info.pixelRatio || 2
        const w = res[0].width
        const h = res[0].height
        const pixelW = Math.round(w * dpr)
        const pixelH = Math.round(h * dpr)

        // 尺寸没变就不重置画布：重置会先清空整块画布（切页面时表现为闪一下）；
        // 用 setTransform 代替 scale，避免重复绘制时缩放累加
        if (canvas.width !== pixelW || canvas.height !== pixelH) {
          canvas.width = pixelW
          canvas.height = pixelH
        }
        const ctx = canvas.getContext('2d')
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, w, h)

        const labels = this.data.labels || []
        const values = this.data.values || []
        const type = this.data.type

        if (!values.length || values.every((v) => !v)) {
          ctx.fillStyle = '#94A6BA'
          ctx.font = FONT
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('暂无记录数据', w / 2, h / 2)
          this.setData({ legend: [], tooltip: { show: false, x: 0, y: 0, text: '' } })
          return
        }

        if (type === 'donut') this.drawDonut(ctx, w, h, labels, values)
        else if (type === 'line') this.drawLine(ctx, w, h, labels, values)
        else this.drawBar(ctx, w, h, labels, values)
      })
    },

    _grid(ctx, w, h, plot, max) {
      ctx.font = FONT
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'right'
      for (let i = 0; i <= 4; i++) {
        const y = plot.top + (plot.height * i) / 4
        ctx.strokeStyle = '#E6EEF9'
        ctx.lineWidth = 1
        ctx.setLineDash([4, 4])
        ctx.beginPath()
        ctx.moveTo(plot.left, y)
        ctx.lineTo(w - plot.right, y)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = '#94A6BA'
        ctx.fillText(String(Math.round(max * (4 - i) / 4)), plot.left - 8, y)
      }
    },

    drawBar(ctx, w, h, labels, values) {
      const plot = { left: 34, right: 10, top: 26, bottom: 30 }
      plot.height = h - plot.top - plot.bottom
      const max = Math.max(...values, 1) * 1.2
      const n = values.length
      const step = (w - plot.left - plot.right) / n
      const barW = Math.max(8, Math.min(26, step * 0.5))
      this._geom = { type: 'bar', plot, max, n, step, barW, values, labels }

      this._grid(ctx, w, h, plot, max)
      ctx.font = FONT
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'

      values.forEach((v, i) => {
        const barH = Math.max(2, (v / max) * plot.height)
        const x = plot.left + step * i + (step - barW) / 2
        const y = plot.top + plot.height - barH
        const grad = ctx.createLinearGradient(0, y, 0, y + barH)
        grad.addColorStop(0, '#1E5DB8')
        grad.addColorStop(1, '#86B8FF')
        ctx.fillStyle = grad
        const r = Math.min(6, barW / 2, barH / 2)
        ctx.beginPath()
        ctx.moveTo(x, y + barH)
        ctx.lineTo(x, y + r)
        ctx.quadraticCurveTo(x, y, x + r, y)
        ctx.lineTo(x + barW - r, y)
        ctx.quadraticCurveTo(x + barW, y, x + barW, y + r)
        ctx.lineTo(x + barW, y + barH)
        ctx.closePath()
        ctx.fill()

        if (this.data.showValue) {
          ctx.fillStyle = '#5B6B7F'
          ctx.fillText(String(v), x + barW / 2, y - 14)
        }
        ctx.fillStyle = '#94A6BA'
        const label = labels[i] || ''
        ctx.fillText(label.length > 5 ? label.slice(0, 4) + '…' : label,
          plot.left + step * i + step / 2, plot.top + plot.height + 10)
      })
    },

    drawLine(ctx, w, h, labels, values) {
      const plot = { left: 34, right: 12, top: 26, bottom: 30 }
      plot.height = h - plot.top - plot.bottom
      const max = Math.max(...values, 1) * 1.2
      const n = values.length
      const step = (w - plot.left - plot.right) / Math.max(1, n - 1)
      this._geom = { type: 'line', plot, max, n, step, values, labels }

      this._grid(ctx, w, h, plot, max)
      const pts = values.map((v, i) => ({
        x: plot.left + step * i,
        y: plot.top + plot.height - (v / max) * plot.height
      }))

      const grad = ctx.createLinearGradient(0, plot.top, 0, plot.top + plot.height)
      grad.addColorStop(0, 'rgba(30,93,184,0.24)')
      grad.addColorStop(1, 'rgba(30,93,184,0.01)')
      ctx.beginPath()
      ctx.moveTo(pts[0].x, plot.top + plot.height)
      pts.forEach((p, i) => {
        if (i === 0) ctx.lineTo(p.x, p.y)
        else {
          const prev = pts[i - 1]
          const cx = (prev.x + p.x) / 2
          ctx.bezierCurveTo(cx, prev.y, cx, p.y, p.x, p.y)
        }
      })
      ctx.lineTo(pts[pts.length - 1].x, plot.top + plot.height)
      ctx.closePath()
      ctx.fillStyle = grad
      ctx.fill()

      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      pts.forEach((p, i) => {
        if (i === 0) return
        const prev = pts[i - 1]
        const cx = (prev.x + p.x) / 2
        ctx.bezierCurveTo(cx, prev.y, cx, p.y, p.x, p.y)
      })
      ctx.strokeStyle = '#1E5DB8'
      ctx.lineWidth = 2.5
      ctx.lineCap = 'round'
      ctx.stroke()

      ctx.font = FONT
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      pts.forEach((p, i) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()
        ctx.strokeStyle = '#1E5DB8'
        ctx.lineWidth = 2
        ctx.stroke()
        if (n <= 12 || i % 2 === 0) {
          ctx.fillStyle = '#94A6BA'
          const label = labels[i] || ''
          ctx.fillText(label.length > 5 ? label.slice(0, 4) + '…' : label,
            p.x, plot.top + plot.height + 10)
        }
      })
    },

    drawDonut(ctx, w, h, labels, values) {
      const total = values.reduce((a, b) => a + b, 0)
      const cx = w / 2
      const cy = Math.min(h, 300) / 2
      const r = Math.min(cx, cy) - 24
      const lineW = Math.max(16, r * 0.28)
      const colors = this.data.colors.length
        ? this.data.colors
        : ['#1E5DB8', '#86B8FF', '#FFD76A', '#3FB58C', '#9B8CE8', '#F5A623']

      let angle = -Math.PI / 2
      const gap = 0.035
      values.forEach((v, i) => {
        const sweep = (v / total) * Math.PI * 2
        ctx.beginPath()
        ctx.arc(cx, cy, r, angle + gap / 2, angle + sweep - gap / 2)
        ctx.strokeStyle = colors[i % colors.length]
        ctx.lineWidth = lineW
        ctx.lineCap = 'butt'
        ctx.stroke()
        angle += sweep
      })

      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#1F2D3D'
      ctx.font = 'bold 22px -apple-system, "PingFang SC", sans-serif'
      ctx.fillText(String(total), cx, cy - 4)
      ctx.fillStyle = '#94A6BA'
      ctx.font = FONT
      ctx.fillText('总记录', cx, cy + 16)

      this._geom = { type: 'donut', cx, cy, r, values, labels, total, angleStart: -Math.PI / 2 }
      const legend = labels.map((name, i) => ({
        name,
        value: values[i],
        color: colors[i % colors.length]
      }))
      this.setData({ legend })
    },

    onTouch(e) {
      const g = this._geom
      if (!g) return
      const x = e.touches[0].x
      const y = e.touches[0].y
      let index = -1

      if (g.type === 'bar') {
        const rel = (x - g.plot.left) / g.step
        index = Math.floor(rel)
      } else if (g.type === 'line') {
        index = Math.round((x - g.plot.left) / g.step)
      } else {
        const dx = x - g.cx
        const dy = y - g.cy
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (Math.abs(dist - g.r) < 26) {
          let a = Math.atan2(dy, dx) + Math.PI / 2
          if (a < 0) a += Math.PI * 2
          let acc = 0
          for (let i = 0; i < g.values.length; i++) {
            acc += (g.values[i] / g.total) * Math.PI * 2
            if (a <= acc) { index = i; break }
          }
        }
      }

      if (index < 0 || index >= g.values.length) {
        this.setData({ tooltip: { show: false, x: 0, y: 0, text: '' } })
        return
      }
      this.setData({
        tooltip: {
          show: true,
          x: Math.max(40, Math.min(x, 260)),
          y: Math.max(10, y - 46),
          text: `${g.labels[index]}  ${g.values[index]}${this.data.suffix}`
        }
      })
    }
  }
})
