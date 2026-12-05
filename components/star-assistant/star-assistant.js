const LOCAL_BASE = '/assets/assistant/'

// 统一停靠在页面左上方；若个别页面顶部有搜索框或标题，微调该页 topOffset / leftOffset（单位 px）即可
const SCENE_CONFIG = {
  index: {
    anim: 'welcome',
    img: LOCAL_BASE + 'ip-star-bubble.png',
    fallbackImg: LOCAL_BASE + 'ip-star-bubble.png',
    topOffset: 4,
    leftOffset: 0,
    tip: '一起记录孩子的成长变化吧！'
  },
  records: {
    anim: 'record',
    img: LOCAL_BASE + 'sticker-record.png',
    fallbackImg: LOCAL_BASE + 'sticker-record.jpg',
    topOffset: -42,
    leftOffset: 112,
    tip: '今天有什么新的小发现吗？'
  },
  tasks: {
    anim: 'observe',
    img: LOCAL_BASE + 'sticker-task.png',
    fallbackImg: LOCAL_BASE + 'sticker-task.jpg',
    topOffset: 4,
    leftOffset: 0,
    tip: '今天一起完成一个小观察吧！'
  },
  community: {
    anim: 'observe',
    img: LOCAL_BASE + 'sticker-task.png',
    fallbackImg: LOCAL_BASE + 'sticker-task.jpg',
    // 避开科普圈左上角头像，停在顶部栏头像右侧的浅蓝留白区（若想放搜索框下方可改 topOffset: 48, leftOffset: 0）
    topOffset: -36,
    leftOffset: 44,
    tip: '今天一起完成一个小观察吧！'
  },
  stats: {
    anim: 'analyze',
    img: LOCAL_BASE + 'sticker-stats.png',
    fallbackImg: LOCAL_BASE + 'sticker-stats.jpg',
    topOffset: 4,
    leftOffset: 0,
    tip: '我来陪你看看最近的记录变化。'
  },
  mine: {
    anim: 'calm',
    img: LOCAL_BASE + 'ip-star-bubble.png',
    fallbackImg: LOCAL_BASE + 'ip-star-bubble.png',
    topOffset: -42,
    leftOffset: 64,
    tip: '这里可以查看孩子的信息与设置。'
  }
}

const TAB_INDEX_TO_SCENE = ['index', 'records', 'community', 'stats', 'mine']

Component({
  properties: {
    scene: {
      type: String,
      value: '',
      observer(val) {
        if (val) this.applyScene(val, !this._ready)
      }
    },
    tabIndex: {
      type: Number,
      value: -1,
      observer(idx) {
        if (idx >= 0 && TAB_INDEX_TO_SCENE[idx]) {
          this.applyScene(TAB_INDEX_TO_SCENE[idx], !this._ready)
        }
      }
    }
  },

  data: {
    currentScene: 'index',
    currentConfig: SCENE_CONFIG.index,
    posTop: 94,
    posLeft: 10,
    bubbleAlign: 'left',
    imgSrc: SCENE_CONFIG.index.img,
    showBubble: false,
    isPaused: false,
    isDragging: false,
    switching: false,
    tapBounce: false
  },

  lifetimes: {
    attached() {
      this._ready = true
      this.initLayoutMetrics()
      const target = this.properties.scene || TAB_INDEX_TO_SCENE[this.properties.tabIndex] || 'index'
      this.applyScene(target, true)
    },
    detached() {
      this.clearTimers()
    }
  },

  pageLifetimes: {
    show() {
      this.setData({ isPaused: false })
      const target = this.properties.scene || TAB_INDEX_TO_SCENE[this.properties.tabIndex]
      if (target && target !== this.data.currentScene) {
        this.applyScene(target)
      }
    },
    hide() {
      this.clearTimers()
      this.setData({ isPaused: true, showBubble: false, isDragging: false })
    }
  },

  methods: {
    initLayoutMetrics() {
      const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      const winWidth = winInfo.windowWidth || 375
      const winHeight = winInfo.windowHeight || 667
      const statusBarHeight = winInfo.statusBarHeight || 20
      const btnSizePx = Math.round((84 * winWidth) / 750)

      let baseTop = statusBarHeight + 48
      if (wx.getMenuButtonBoundingClientRect) {
        const menu = wx.getMenuButtonBoundingClientRect()
        if (menu && menu.bottom) {
          baseTop = menu.bottom + 6
        }
      }

      this._metrics = {
        winWidth,
        winHeight,
        btnSizePx,
        baseTop,
        baseLeft: 10,
        minTop: Math.max(4, statusBarHeight - 4),
        maxTop: winHeight - btnSizePx - 96
      }
    },

    getScenePosition(cfg) {
      if (!this._metrics) this.initLayoutMetrics()
      const m = this._metrics
      const rawTop = m.baseTop + (cfg.topOffset || 0)
      const rawLeft = m.baseLeft + (cfg.leftOffset || 0)
      return {
        posTop: Math.max(m.minTop, Math.min(m.maxTop, rawTop)),
        posLeft: Math.max(6, Math.min(m.winWidth - m.btnSizePx - 6, rawLeft))
      }
    },

    clearTimers() {
      if (this._bubbleTimer) {
        clearTimeout(this._bubbleTimer)
        this._bubbleTimer = null
      }
      if (this._switchTimer) {
        clearTimeout(this._switchTimer)
        this._switchTimer = null
      }
      if (this._bounceTimer) {
        clearTimeout(this._bounceTimer)
        this._bounceTimer = null
      }
    },

    applyScene(sceneKey, isInit = false) {
      const cfg = SCENE_CONFIG[sceneKey] || SCENE_CONFIG.index
      if (!isInit && sceneKey === this.data.currentScene && this.data.imgSrc) {
        return
      }
      this._fallbackUsed = false
      const pos = this.getScenePosition(cfg)

      if (isInit) {
        this.setData({
          currentScene: sceneKey,
          currentConfig: cfg,
          posTop: pos.posTop,
          posLeft: pos.posLeft,
          bubbleAlign: 'left',
          imgSrc: cfg.img
        })
        return
      }

      this.setData({
        switching: true,
        showBubble: false,
        posTop: pos.posTop,
        posLeft: pos.posLeft,
        bubbleAlign: 'left'
      })

      if (this._switchTimer) clearTimeout(this._switchTimer)
      this._switchTimer = setTimeout(() => {
        this.setData({
          currentScene: sceneKey,
          currentConfig: cfg,
          imgSrc: cfg.img,
          switching: false
        })
      }, 130)
    },

    onImgError() {
      if (this._fallbackUsed) return
      this._fallbackUsed = true
      const fallback = this.data.currentConfig.fallbackImg
      if (fallback && fallback !== this.data.imgSrc) {
        this.setData({ imgSrc: fallback })
      }
    },

    // 手势开始：记录起点，用于区分点击与拖拽
    onTouchStart(e) {
      const touch = e.touches && e.touches[0]
      if (!touch) return
      this._drag = {
        startX: touch.clientX,
        startY: touch.clientY,
        origLeft: this.data.posLeft,
        origTop: this.data.posTop,
        moved: false
      }
    },

    // 手势拖动：按住可任意移动避开文字
    onTouchMove(e) {
      if (!this._drag || !this._metrics) return
      const touch = e.touches && e.touches[0]
      if (!touch) return

      const dx = touch.clientX - this._drag.startX
      const dy = touch.clientY - this._drag.startY

      if (!this._drag.moved && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        this._drag.moved = true
        this.setData({ isDragging: true, showBubble: false })
      }

      if (!this._drag.moved) return

      const m = this._metrics
      const nextLeft = Math.max(6, Math.min(m.winWidth - m.btnSizePx - 6, this._drag.origLeft + dx))
      const nextTop = Math.max(m.minTop, Math.min(m.maxTop, this._drag.origTop + dy))
      this.setData({ posLeft: nextLeft, posTop: nextTop })
    },

    // 手势结束：未移动按点击处理，移动过则自动吸边
    onTouchEnd() {
      if (!this._drag) return
      const wasMoved = this._drag.moved
      this._drag = null

      if (!wasMoved) {
        this.onTapAssistant()
        return
      }

      const m = this._metrics
      const centerX = this.data.posLeft + m.btnSizePx / 2
      const snapRight = centerX > m.winWidth / 2
      this.setData({
        isDragging: false,
        posLeft: snapRight ? m.winWidth - m.btnSizePx - 10 : 10,
        bubbleAlign: snapRight ? 'right' : 'left'
      })
    },

    onTapAssistant() {
      const nextShow = !this.data.showBubble
      this.setData({
        showBubble: nextShow,
        tapBounce: true
      })

      if (this._bounceTimer) clearTimeout(this._bounceTimer)
      this._bounceTimer = setTimeout(() => {
        this.setData({ tapBounce: false })
      }, 360)

      if (this._bubbleTimer) clearTimeout(this._bubbleTimer)
      if (nextShow) {
        this._bubbleTimer = setTimeout(() => {
          this.setData({ showBubble: false })
        }, 5500)
      }
    },

    onBubbleTap() {},

    onGoAIChat() {
      this.clearTimers()
      this.setData({ showBubble: false })
      wx.navigateTo({ url: '/pages/ai-chat/ai-chat' })
    }
  }
})