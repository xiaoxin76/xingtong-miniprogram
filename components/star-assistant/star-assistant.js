// 星瞳虚拟陪伴助手
// 第一阶段：全局悬浮展示 + 页面状态识别 + 底部对话面板
// 第二阶段：正式 3D 姿态素材 + 页面快捷问题
// 第三阶段：接入云开发原生模型，支持使用指导、行为记录整理与数据解读

const assistantAI = require('../../utils/assistant-ai.js')
const behaviorData = require('../../utils/behavior-data.js')
const behaviorStats = require('../../utils/behavior-stats.js')
const aiClient = require('../../utils/ai-client.js')
const aiConsent = require('../../utils/ai-consent.js')
const aiHistory = require('../../utils/ai-history.js')
const knowledgeSearch = require('../../utils/knowledge-search.js')

const FALLBACK_BASE = '/assets/assistant/'

// 姿态素材：统一使用 PNG。
// 微信小程序 <image> 对「本地」webp 支持不稳定（iOS 真机常见整张不显示），
// 因此包内素材一律用 PNG / JPG，网络图才用 webp。
const POSE_READY = true
const AVATAR_3D = '/assets/assistant/ip-star-bubble.png'
const POSE = {
  index: '/assets/assistant/pose-home.png',
  records: '/assets/assistant/pose-home.png',
  tasks: '/assets/assistant/pose-home.png',
  community: '/assets/assistant/pose-home.png',
  stats: '/assets/assistant/pose-home.png',
  mine: '/assets/assistant/pose-home.png'
}

// 回答模式对应的轻量姿态（复用同一张姿态图，避免多张素材撑爆主包）
const MODE_POSE = {
  companion: '/assets/assistant/pose-home.png',
  professional: '/assets/assistant/pose-home.png',
  data: '/assets/assistant/pose-home.png',
  medical: '/assets/assistant/pose-home.png'
}

const MODULE_NAMES = {
  '01': '社会情感互动',
  '02': '非语言沟通',
  '03': '同伴交往与合作游戏',
  '04': '重复行为与感觉反应'
}

const ACTION_RECORDS = { label: '去行为记录', url: '/pages/records/records', tab: true }
const ACTION_STATS = { label: '打开数据分析', url: '/pages/stats/stats', tab: true }
const ACTION_HISTORY = { label: '查看历史记录', url: '/pages/history/history', tab: false }
const ACTION_CHILDREN = { label: '打开儿童档案', url: '/pages/children/children', tab: false }
const ACTION_COMMUNITY = { label: '进入科普圈', url: '/pages/community/community', tab: true }

const PRIVACY_TEXT = '1. 只读取当前登录账号下已授权儿童的行为记录；\n' +
  '2. 不同儿童的数据分开统计，不会混用；\n' +
  '3. 只发送行为名称、场景、次数与你填写的观察描述，原始视频与照片不会上传；\n' +
  '4. 记录归你所有，可随时查看、修改或删除；\n' +
  '5. 星瞳只做日常观察记录与统计，不做疾病诊断或风险评估。'

const SCENES = {
  index: {
    anim: 'index',
    fallback: FALLBACK_BASE + 'ip-star-bubble.png',
    tip: '今天一起记录成长吧',
    welcome: '我在。今天想聊聊孩子的近况，还是先看看最近的记录？'
  },
  records: {
    anim: 'records',
    fallback: FALLBACK_BASE + 'ip-star-bubble.png',
    tip: '今天观察到了什么？',
    welcome: '记录的时候有拿不准的地方，随时问我。也可以直接描述刚才看到的情况。'
  },
  tasks: {
    anim: 'tasks',
    fallback: FALLBACK_BASE + 'ip-star-bubble.png',
    tip: '我们一起完成观察吧',
    welcome: '今天的观察任务，需要我陪你过一遍吗？'
  },
  community: {
    anim: 'tasks',
    fallback: FALLBACK_BASE + 'ip-star-bubble.png',
    tip: '一起看看今天的科普内容',
    welcome: '想弄懂哪个概念？我用大白话讲给你听，也可以帮你找相关的科普。'
  },
  stats: {
    anim: 'stats',
    fallback: FALLBACK_BASE + 'ip-star-bubble.png',
    tip: '我来陪你看看近期变化',
    welcome: '想从哪儿看起？我可以按你关心的时间段，讲讲最近记录里比较明显的变化。'
  },
  mine: {
    anim: 'mine',
    fallback: FALLBACK_BASE + 'ip-star-bubble.png',
    tip: '有什么需要我帮忙的吗？',
    welcome: '孩子的信息、隐私授权和对话记录都在这里，需要我帮你找吗？'
  }
}

const TAB_INDEX_TO_SCENE = ['index', 'records', 'community', 'stats', 'mine']

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function dateKey(value) {
  const raw = String(value === undefined || value === null ? '' : value)
  const hit = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (hit) return hit[1] + '-' + pad(Number(hit[2])) + '-' + pad(Number(hit[3]))
  const d = value ? new Date(value) : new Date()
  if (isNaN(d.getTime())) return ''
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

// iOS 对 "YYYY-MM-DD HH:mm" 解析不稳定，统一转成斜杠格式
function parseTime(value) {
  if (!value) return NaN
  if (typeof value === 'number') return value
  return new Date(String(value).replace(/-/g, '/')).getTime()
}

// 家长在问题里点明时间范围时，按问题取数，保证引用的是同一口径
function detectRange(text) {
  const raw = String(text || '')
  if (/今年|最近一年|最近1年/.test(raw)) return 'year'
  if (/这个月|本月|最近一个月|最近30天|30天/.test(raw)) return 'month'
  if (/这周|本周|最近一周|最近7天|7天|一周/.test(raw)) return 'week'
  if (/今天|今日|当天/.test(raw)) return 'day'
  return ''
}

Component({
  properties: {
    scene: {
      type: String,
      value: '',
      observer(val) {
        if (val) this.applyScene(val)
      }
    },
    tabIndex: {
      type: Number,
      value: -1,
      observer(idx) {
        if (idx >= 0 && TAB_INDEX_TO_SCENE[idx]) {
          this.applyScene(TAB_INDEX_TO_SCENE[idx])
        }
      }
    },
    // 页面自身弹层（详情、日期选择等）打开时隐藏悬浮角色，避免盖住弹层操作
    floatHidden: {
      type: Boolean,
      value: false
    },
    // 行为记录页当前选中的分类（01~04），用于生成该类别的观察建议
    category: {
      type: String,
      value: '',
      observer() {
        if (this._attached) this.refreshPanel()
      }
    },
    // 数据分析页当前周期（day/week/month/year）
    period: {
      type: String,
      value: '',
      observer() {
        if (this._attached) this.refreshPanel()
      }
    }
  },

  data: {
    currentScene: 'index',
    currentConfig: SCENES.index,
    imgSrc: POSE.index,
    avatarSrc: AVATAR_3D,
    switching: false,
    isPaused: false,
    tapBounce: false,
    tipVisible: false,
    panelVisible: false,
    closing: false,
    panelHeight: 480,
    panelTop: 30,
    // 顶部安全区：头部整体避开微信胶囊按钮
    statusBarHeight: 20,
    navBarHeight: 44,
    capsuleRight: 100,
    // 底部原生 tabBar 占用的高度（px），面板停在它上面
    tabBarReserve: 50,
    messages: [],
    quickQuestions: [],
    aiReady: false,
    // 第二阶段：页面级真实数据面板
    panelCard: null,
    tipText: '',
    dataState: 'ready',
    // 第三阶段：AI 授权与对话状态
    aiConsentGranted: false,
    aiState: 'idle',
    stateText: '',
    aiErrorText: '',
    retryQuestion: '',
    draftMode: false,
    draft: null,
    inputVal: '',
    sending: false,
    scrollIntoId: '',
    kbHeight: 0,
    // 正在引用的消息（长按气泡选择「引用」后出现，发送后清空）
    quote: null,
    // 长按气泡弹出的浮动菜单：{ index, left, top }
    msgMenu: null
  },

  lifetimes: {
    attached() {
      const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      this._winHeight = winInfo.windowHeight || 667
      const winWidth = winInfo.windowWidth || 375
      const statusBar = winInfo.statusBarHeight || 20
      // 微信胶囊按钮的位置：面板头部必须整体让开，否则「×」会和「… / ⊙」叠在一起
      let capsule = null
      try {
        capsule = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null
      } catch (e) {
        capsule = null
      }
      const capsuleBottom = (capsule && capsule.bottom) || statusBar + 44
      const capsuleLeft = (capsule && capsule.left) || winWidth - 96
      // 原生 tabBar 高度约 50px + 底部安全区。
      // 只有在 windowHeight 把 tabBar 区域也算进来时才需要预留，否则会多出一段空白
      const screenHeight = winInfo.screenHeight || this._winHeight
      const safeBottom = winInfo.safeArea && winInfo.screenHeight
        ? Math.max(0, Math.round(winInfo.screenHeight - winInfo.safeArea.bottom))
        : 0
      const tabBarOverlaps = screenHeight - this._winHeight < 60
      const tabBarReserve = tabBarOverlaps ? 50 + safeBottom : 0
      this._tabBarReserve = tabBarReserve
      // 展开后铺满 tabBar 以上区域：用「可视高度 - tabBar 预留」作为基准，
      // 高度不再超出可视区，头部才不会被顶到屏幕外与胶囊重叠
      this._panelBase = Math.max(320, Math.round(this._winHeight - tabBarReserve))
      this.setData({
        statusBarHeight: statusBar,
        navBarHeight: Math.round(capsuleBottom - statusBar + 8),
        capsuleRight: Math.round(Math.max(0, winWidth - capsuleLeft + 8)),
        tabBarReserve: tabBarReserve,
        panelTop: Math.round(capsuleBottom + 8),
        panelHeight: this._panelBase,
        aiReady: assistantAI.isAvailable() || aiClient.isProxyEnabled(),
        aiConsentGranted: aiConsent.isGranted()
      })

      const target = this.properties.scene || TAB_INDEX_TO_SCENE[this.properties.tabIndex] || 'index'
      this.applyScene(target, true)
      this._attached = true
      this.loadData()
      this.scheduleTip()
    },
    detached() {
      this.clearTimers()
    }
  },

  pageLifetimes: {
    show() {
      this.setData({ isPaused: false, aiConsentGranted: aiConsent.isGranted() })
      const target = this.properties.scene || TAB_INDEX_TO_SCENE[this.properties.tabIndex]
      if (target && target !== this.data.currentScene) {
        this.applyScene(target)
      }
      // 每次回到页面都重新读取真实记录，避免删除/新增后仍显示旧数字
      this.loadData()
      if (this.data.panelVisible) this.refreshPanel()
    },
    hide() {
      this.clearTimers()
      this.setData({
        isPaused: true,
        switching: false,
        tipVisible: false,
        panelVisible: false,
        kbHeight: 0
      })
    }
  },

  methods: {
    resolveImage(sceneKey) {
      const cfg = SCENES[sceneKey] || SCENES.index
      return POSE_READY && POSE[sceneKey] ? POSE[sceneKey] : cfg.fallback
    },

    getQuickList(sceneKey) {
      return this.buildQuickQuestions(sceneKey)
    },

    applyScene(sceneKey, isInit = false) {
      const key = SCENES[sceneKey] ? sceneKey : 'index'
      const cfg = SCENES[key]
      const quick = this.getQuickList(key).map((item) => item.q)
      const welcomeMsg = { id: 'welcome', role: 'ai', content: this.buildWelcome(key, cfg), articles: [] }

      if (isInit) {
        this.setData({
          currentScene: key,
          currentConfig: cfg,
          imgSrc: this.resolveImage(key),
          avatarSrc: POSE_READY ? AVATAR_3D : this.resolveImage(key),
          messages: [welcomeMsg],
          quickQuestions: quick,
          tipText: cfg.tip,
          switching: true
        })
        if (this._switchTimer) clearTimeout(this._switchTimer)
        this._switchTimer = setTimeout(() => {
          this.setData({ switching: false })
        }, 90)
        return
      }

      if (key === this.data.currentScene) return

      this.setData({ switching: true, tipVisible: false })
      if (this._switchTimer) clearTimeout(this._switchTimer)
      this._switchTimer = setTimeout(() => {
        this.setData({
          currentScene: key,
          currentConfig: cfg,
          imgSrc: this.resolveImage(key),
          avatarSrc: POSE_READY ? AVATAR_3D : this.resolveImage(key),
          switching: false,
          messages: [welcomeMsg],
          quickQuestions: quick,
          tipText: cfg.tip,
          quote: null,
          scrollIntoId: 'assistant-bottom'
        })
        this.refreshPanel()
      }, 140)
    },

    scheduleTip() {
      if (this._tipTimer) clearTimeout(this._tipTimer)
      if (this._tipHideTimer) clearTimeout(this._tipHideTimer)
      this._tipTimer = setTimeout(() => {
        this.setData({ tipVisible: true })
      }, 1200)
      this._tipHideTimer = setTimeout(() => {
        this.setData({ tipVisible: false })
      }, 6200)
    },

    clearTimers() {
      const keys = ['_tipTimer', '_tipHideTimer', '_switchTimer', '_bounceTimer', '_replyTimer', '_closeTimer', '_refreshTimer']
      keys.forEach((k) => {
        if (this[k]) {
          clearTimeout(this[k])
          this[k] = null
        }
      })
    },

    onImgError() {
      const fallback = this.data.currentConfig.fallback
      if (fallback && fallback !== this.data.imgSrc) {
        this.setData({ imgSrc: fallback })
      }
    },

    onFigureTap() {
      // 统一进入完整对话页：和「AI 观察助手」入口是同一个页面，不再弹底部面板
      if (this.data.panelVisible) return
      this.setData({ tipVisible: false, tapBounce: true })
      if (this._bounceTimer) clearTimeout(this._bounceTimer)
      this._bounceTimer = setTimeout(() => {
        this.setData({ tapBounce: false })
      }, 260)

      // 连点只跳一次，避免叠出多个对话页
      if (this._navigating) return
      const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
      const route = pages.length ? pages[pages.length - 1].route : ''
      if (route === 'pages/ai-chat/ai-chat') return
      this._navigating = true
      setTimeout(() => {
        this._navigating = false
      }, 800)
      wx.navigateTo({
        url: '/pages/ai-chat/ai-chat',
        fail: () => wx.redirectTo({ url: '/pages/ai-chat/ai-chat' })
      })
    },

    onClosePanel() {
      if (this.data.closing) return
      // 先播退场动画（保留当前键盘偏移，避免滑动过程中位置跳动），结束后再销毁节点
      this.setData({ closing: true })
      if (this._closeTimer) clearTimeout(this._closeTimer)
      this._closeTimer = setTimeout(() => {
        this.setData({
          panelVisible: false,
          closing: false,
          inputVal: '',
          quote: null,
          msgMenu: null,
          kbHeight: 0,
          panelHeight: this._panelBase || 480
        })
        this.triggerEvent('panelchange', { visible: false })
      }, 200)
    },

    onKeyboardHeight(e) {
      const height = (e && e.detail && e.detail.height) || 0
      const base = this._panelBase || 480
      const full = this._winHeight || 667
      this.setData({
        kbHeight: height,
        // 键盘弹出时面板贴着键盘上沿，高度按整个可视区计算，顶部才不会出现空隙
        panelHeight: height > 0 ? Math.max(260, Math.round(full - height)) : base
      })
      this.scrollToBottom()
    },

    onInput(e) {
      this.setData({ inputVal: e.detail.value })
    },

    onQuickTap(e) {
      const question = e.currentTarget.dataset.q
      if (!question) return
      const item = this.findQuick(question)
      if (item && item.mode === 'draft') {
        this.enterDraftMode()
        return
      }
      // 纯数字类问题用本地规则回答，保证与统计完全一致；其余问题交给 AI
      if (item && item.local && item.a) {
        this.answerLocally(question, item)
        return
      }
      this.sendText(question, true)
    },

    answerLocally(question, item) {
      const content = typeof item.a === 'function' ? item.a() : item.a
      const now = Date.now()
      this.setData({
        inputVal: '',
        tipVisible: false,
        messages: this.data.messages.concat([
          { id: 'u_' + now, role: 'user', content: question },
          {
            id: 'a_' + (now + 1),
            role: 'ai',
            content: content || '暂时没有可用的汇总内容。',
            articles: [],
            action: item.action || null
          }
        ])
      }, () => this.scrollToBottom())
    },

    findQuick(question) {
      const list = this.buildQuickQuestions(this.data.currentScene)
      return list.filter((item) => item.q === question)[0] || null
    },

    onActionTap(e) {
      const { url, tab, act } = e.currentTarget.dataset
      if (act === 'privacy') {
        this.showPrivacy()
        return
      }
      if (act === 'aiConsent') {
        this.onGrantConsent()
        return
      }
      if (act === 'aiRevoke') {
        this.onRevokeConsent()
        return
      }
      if (act === 'clearChat') {
        this.onClearChat()
        return
      }
      this.setData({ panelVisible: false, kbHeight: 0 })
      if (!url) return
      if (tab === true || tab === 'true') wx.switchTab({ url })
      else wx.navigateTo({ url })
    },

    /* ---------------- 第三阶段：授权 / 对话状态 / 重试 ---------------- */

    setAIState(state) {
      const map = {
        idle: '',
        listening: '我在听',
        thinking: '思考中…',
        answering: '正在回答…',
        completed: '已回答',
        error: '出错了'
      }
      const patch = { aiState: state, stateText: map[state] || '' }
      // 回到待机时恢复当前页面姿态，避免一直停留在回答姿态
      if (state === 'idle') patch.imgSrc = this.resolveImage(this.data.currentScene)
      this.setData(patch)
      if (state === 'completed') {
        if (this._idleTimer) clearTimeout(this._idleTimer)
        this._idleTimer = setTimeout(() => {
          if (this.data.aiState === 'completed') this.setAIState('idle')
        }, 2200)
      }
    },

    ensureHistory() {
      if (this._historyLoaded) return
      this._historyLoaded = true
      const page = aiHistory.getPage(0, aiHistory.PAGE_SIZE)
      if (!page.items.length) return
      const messages = (this.data.messages || []).filter((item) => item.id === 'welcome')
      this.setData({
        messages: messages.concat(page.items.map((item) => ({
          id: item.id,
          role: item.role,
          content: item.content,
          quote: item.quote || null,
          articles: [],
          fromHistory: true
        })))
      }, () => this.scrollToBottom())
    },

    onGrantConsent() {
      wx.showModal({
        title: '允许星瞳使用行为记录？',
        content: aiConsent.CONSENT_TEXT,
        confirmText: '允许',
        cancelText: '暂不',
        success: (res) => {
          if (res.confirm) {
            aiConsent.grant()
            this.setData({ aiConsentGranted: true })
            this.pushAIMessage('已授权。现在可以结合你的记录回答，随时可以在「我的 - AI 数据授权」撤销。')
            this.refreshPanel()
          } else {
            this.pushAIMessage('已选择暂不授权。我会只回答一般性问题，不会读取孩子的记录。')
          }
        }
      })
    },

    onRevokeConsent() {
      wx.showModal({
        title: '撤销 AI 数据授权',
        content: '撤销后，星瞳小助手将不再读取任何行为记录，只回答一般性问题。',
        confirmColor: '#F26161',
        success: (res) => {
          if (!res.confirm) return
          aiConsent.revoke()
          this.setData({ aiConsentGranted: false })
          this.pushAIMessage('已撤销授权，后续回答不会使用任何记录数据。')
          this.refreshPanel()
        }
      })
    },

    onClearChat() {
      wx.showModal({
        title: '清空对话',
        content: '将删除本机保存的对话历史，删除后不可恢复。行为记录不受影响。',
        confirmColor: '#F26161',
        success: (res) => {
          if (!res.confirm) return
          aiHistory.clear()
          this.setData({
            messages: [{
              id: 'welcome',
              role: 'ai',
              content: this.buildWelcome(this.data.currentScene, this.data.currentConfig),
              articles: []
            }],
            aiState: 'idle',
            stateText: '',
            retryQuestion: '',
            aiErrorText: '',
            quote: null
          }, () => this.scrollToBottom())
        }
      })
    },

    onRetryAI() {
      const question = this.data.retryQuestion
      if (!question || this.data.sending) return
      this.sendToAI(question)
    },

    showPrivacy() {
      wx.showModal({
        title: '隐私与数据授权',
        content: PRIVACY_TEXT,
        showCancel: false,
        confirmText: '我知道了'
      })
    },

    // 长按气泡：贴着这条消息弹出「复制 / 引用」，不再从屏幕底部弹 actionSheet
    onMsgLongPress(e) {
      const index = Number(e.currentTarget.dataset.index)
      const msg = this.data.messages[index]
      if (!msg || !msg.content) return
      const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || null
      // 触摸点优先（菜单贴着手指/文字出现）；取不到时回落到消息节点的位置
      if (touch && touch.clientX) {
        this.openMsgMenu(index, touch.clientX, touch.clientY)
        return
      }
      this.createSelectorQuery()
        .selectAll('.msg')
        .boundingClientRect((rects) => {
          const rect = rects && rects[index]
          if (!rect) {
            this.openMsgMenu(index, 0, 0)
            return
          }
          const anchorY = msg.role === 'user' ? rect.bottom : rect.top
          this.openMsgMenu(index, msg.role === 'user' ? rect.right : rect.left, anchorY)
        })
        .exec()
    },

    // 把菜单放到气泡外侧：上方放得下就放上方，否则放下方，并夹在屏幕内
    openMsgMenu(index, anchorX, anchorY) {
      const winW = this._winWidth || 375
      const winH = this._winHeight || 667
      const px = (rpx) => rpx * winW / 750
      const menuW = px(250)
      const menuH = px(96)
      const gap = px(14)
      const edge = px(16)
      // 上边界避开「收起 / 清空」那一行，菜单不会被顶栏盖住
      const safeTop = Math.max((this.data.statusBarHeight || 20) + px(8), (this.data.panelTop || 0) + px(8))
      const msg = this.data.messages[index] || {}

      // 拿不到坐标时按气泡自身位置兜底：家长消息靠右，星瞳消息靠左
      const x = anchorX || (msg.role === 'user' ? winW - px(40) : px(40))
      const y = anchorY || Math.round(winH / 2)

      let left = Math.min(Math.max(edge, x - menuW / 2), Math.max(edge, winW - menuW - edge))
      let top = y - menuH - gap
      if (top < safeTop) top = y + gap
      top = Math.min(Math.max(safeTop, top), winH - menuH - px(16))
      this.setData({
        msgMenu: { index: index, left: Math.round(left), top: Math.round(top) }
      })
    },

    onCloseMsgMenu() {
      if (!this.data.msgMenu) return
      this.setData({ msgMenu: null })
    },

    onMsgMenuTap(e) {
      const act = e.currentTarget.dataset.act
      const menu = this.data.msgMenu
      const msg = menu ? this.data.messages[menu.index] : null
      this.setData({ msgMenu: null })
      if (!msg) return
      if (act === 'copy') {
        wx.setClipboardData({
          data: String(msg.content || ''),
          success: () => wx.showToast({ title: '已复制', icon: 'none' })
        })
        return
      }
      if (act === 'quote') {
        this.setData({
          quote: {
            id: msg.id,
            role: msg.role,
            roleText: msg.role === 'ai' ? '星瞳小助手' : '我',
            text: String(msg.content || '').slice(0, 120)
          }
        })
      }
    },

    onCancelQuote() {
      this.setData({ quote: null })
    },

    onSend() {
      this.sendText(this.data.inputVal, false)
    },

    sendText(rawText, isQuick) {
      const text = String(rawText || '').trim()
      if (!text || this.data.sending) return
      if (this.data.draftMode) {
        this.enterDraftFromText(text)
        return
      }
      this.sendToAI(text, isQuick)
    },

    // 组装本轮可发送的数据：未授权时不附带任何记录
    buildAskContext(scene, question) {
      // 问题里点了时间范围就以问题为准（今天 / 7 天 / 30 天 / 1 年）
      const range = detectRange(question) || this.rangeForScene(scene)
      const bundle = this.getStatsBundle(range)
      const consent = aiConsent.isGranted()
      const child = bundle.child
      // 只把最近 20 条记录交给模型，带上时间与家长填写的观察描述，模型才能针对内容回答
      const MAX_DETAIL_RECORDS = 20
      const detail = consent ? bundle.records.slice()
        .sort((a, b) => parseTime(b.occurredAt) - parseTime(a.occurredAt))
        .slice(0, MAX_DETAIL_RECORDS) : []
      const records = detail.map((record) => {
        const mod = behaviorStats.getModule(record.dimensionId)
        const time = new Date(parseTime(record.occurredAt))
        return {
          category: mod ? mod.name : '未分类',
          indicatorName: record.indicatorName,
          scene: record.scene || '',
          date: behaviorData.toDateKey(record.occurredAt),
          time: isNaN(time.getTime()) ? '' : pad(time.getHours()) + ':' + pad(time.getMinutes()),
          count: record.count,
          duration: record.duration || 0,
          status: record.status === 'OBSERVED' ? '已观察到' : '未观察到',
          note: String(record.note || '').slice(0, 60)
        }
      })
      return {
        consent: consent,
        childId: child ? child.id : '',
        ageText: this.getAgeText(child),
        stats: bundle.stats,
        records: records,
        range: range,
        summary: behaviorStats.buildPromptSummary(bundle.stats)
      }
    },

    async sendToAI(text) {
      if (this.data.sending) return
      const scene = this.data.currentScene
      const question = String(text || '').trim()
      if (!question) return

      const ask = this.buildAskContext(scene, question)
      const history = aiHistory.forModel(6)
      const aiIndex = this.data.messages.length + 1
      // 引用：把被引用的那句话原样带到这一轮，气泡里也保留一份，方便回看
      const quote = this.data.quote
      const quoted = quote ? String(quote.text || '').slice(0, 120) : ''
      const userMsg = {
        id: 'u_' + Date.now(),
        role: 'user',
        content: question,
        quote: quoted ? { text: quoted, role: quote.role } : null
      }
      const aiMsg = { id: 'a_' + Date.now(), role: 'ai', content: '', streaming: true }

      this.setData({
        inputVal: '',
        sending: true,
        retryQuestion: '',
        aiErrorText: '',
        quote: null,
        messages: this.data.messages.concat([userMsg, aiMsg])
      }, () => this.scrollToBottom())
      this.setAIState('thinking')

      // 站内科普检索（失败不影响回答）
      let articles = []
      try {
        articles = await knowledgeSearch.search(question)
      } catch (e) {
        articles = []
      }

      const res = await aiClient.chat({
        scene: scene,
        question: question,
        history: history,
        consent: ask.consent,
        childId: ask.childId,
        ageText: ask.ageText,
        stats: ask.stats,
        records: ask.records,
        range: ask.range,
        quote: quoted,
        retrieval: articles,
        summary: ask.summary,
        onDelta: (partial) => {
          this.setAIState('answering')
          this.setData({ ['messages[' + aiIndex + '].content']: partial })
          this.scrollToBottom()
        }
      })

      if (res.ok) {
        // V2：不再机械追加免责声明，安全提示由提示词按场景决定
        const finalText = res.answer
        aiHistory.append({ id: userMsg.id, role: 'user', content: question, scene: scene, quote: userMsg.quote })
        aiHistory.append({
          id: aiMsg.id,
          role: 'ai',
          content: finalText,
          scene: scene,
          articleIds: (res.articles || []).map((item) => item.id)
        })
        const patch = {
          ['messages[' + aiIndex + '].content']: finalText,
          ['messages[' + aiIndex + '].streaming']: false,
          ['messages[' + aiIndex + '].articles']: res.articles || [],
          ['messages[' + aiIndex + '].mode']: res.mode || '',
          sending: false,
          retryQuestion: ''
        }
        // 按回答类型切换轻量姿态：陪伴 / 观察 / 数据
        const modePose = MODE_POSE[res.mode]
        if (modePose) patch.imgSrc = modePose
        this.setData(patch, () => this.scrollToBottom())
        this.setAIState('completed')
        return
      }

      const message = res.message || aiClient.describeError(res.code)
      this.setData({
        ['messages[' + aiIndex + '].content']: message,
        ['messages[' + aiIndex + '].streaming']: false,
        ['messages[' + aiIndex + '].error']: true,
        sending: false,
        aiErrorText: message,
        retryQuestion: question
      }, () => this.scrollToBottom())
      this.setAIState('error')
    },

    buildAIErrorText(err, questionText) {
      const notReady = err && err.code === 'AI_NOT_READY'
      const tip = notReady
        ? '云开发 AI 尚未就绪：请确认基础库版本 ≥ 3.7.1，且 app.js 已调用 wx.cloud.init。'
        : 'AI 调用失败，请检查网络，或在云开发控制台确认 hy4-flash 已开启。'
      const item = questionText ? this.findQuick(questionText) : null
      let localText = ''
      if (item) {
        localText = typeof item.a === 'function' ? item.a() : item.a
      }
      return '暂时无法连接 AI。\n\n' + tip +
        (localText ? '\n\n先给你本地指引：\n' + localText : '')
    },

    /* ---------------- 记录整理 ---------------- */

    enterDraftMode() {
      if (this.data.currentScene !== 'records') return
      this.setData({ draftMode: true, draft: null })
      this.pushAIMessage(
        '请用自己的话描述当时的情况：什么时间、在哪里、孩子做了什么、你看到了什么。\n\n' +
        '我只会整理你描述到的内容，不会补充其他信息。'
      )
    },

    enterDraftFromText(text) {
      const ctx = this.getContext()
      const system = assistantAI.buildSystemPrompt({
        scene: this.data.currentScene,
        childName: ctx.childName,
        ageText: ctx.ageText,
        summary: ctx.summary
      }) + '\n\n本次任务：把家长描述整理成记录草稿，严格按用户消息中的 JSON 格式输出，不要输出多余文字。'

      const aiIndex = this.data.messages.length + 1
      const userMsg = { id: 'u_' + Date.now(), role: 'user', content: text }
      const aiMsg = { id: 'a_' + Date.now(), role: 'ai', content: '正在整理…', streaming: true }
      this.setData({
        inputVal: '',
        sending: true,
        messages: this.data.messages.concat([userMsg, aiMsg])
      }, () => this.scrollToBottom())

      this.setAIState('thinking')
      aiClient
        .chat({
          task: 'draft',
          scene: this.data.currentScene,
          userPrompt: assistantAI.buildRecordPrompt(text),
          question: assistantAI.buildRecordPrompt(text),
          system: system,
          history: [],
          consent: false,
          summary: ctx.summary
        })
        .then((res) => {
          if (!res.ok) {
            this.setData({
              ['messages[' + aiIndex + '].content']: res.message || aiClient.describeError(res.code),
              ['messages[' + aiIndex + '].streaming']: false,
              sending: false
            }, () => this.scrollToBottom())
            this.setAIState('error')
            return
          }
          const draft = assistantAI.parseDraft(res.answer)
          if (!draft) {
            this.setData({
              ['messages[' + aiIndex + '].content']:
                '这段描述还缺少可整理的信息（比如孩子具体做了什么）。\n\n' +
                '可以补充「在哪里、孩子做了什么、发生了几次」后再试一次。',
              ['messages[' + aiIndex + '].streaming']: false,
              sending: false
            }, () => this.scrollToBottom())
            this.setAIState('error')
            return
          }
          this.setData({
            ['messages[' + aiIndex + '].content']:
              '已整理成一条待确认记录，请检查下面内容是否只包含你描述的信息。' +
              (draft.missing ? '\n\n还需补充：' + draft.missing : ''),
            ['messages[' + aiIndex + '].streaming']: false,
            sending: false,
            draft: draft,
            draftMode: false
          }, () => this.scrollToBottom())
          this.setAIState('completed')
        })
        .catch((err) => {
          this.setData({
            ['messages[' + aiIndex + '].content']: this.buildAIErrorText(err, ''),
            ['messages[' + aiIndex + '].streaming']: false,
            sending: false
          }, () => this.scrollToBottom())
        })
    },

    pushAIMessage(content) {
      this.setData({
        messages: this.data.messages.concat([{
          id: 'a_' + Date.now(),
          role: 'ai',
          content: content,
          articles: []
        }])
      }, () => this.scrollToBottom())
    },

    onDraftSave() {
      const draft = this.data.draft
      if (!draft) return
      const app = this.getAppSafe()
      if (!app || !app.addRecord) {
        wx.showToast({ title: '当前无法保存记录', icon: 'none' })
        return
      }
      app.addRecord({
        indicatorName: draft.indicatorName,
        dimensionId: draft.dimensionId,
        moduleId: draft.dimensionId,
        categoryId: draft.dimensionId,
        categoryName: draft.dimensionName,
        occurredAt: new Date().toISOString(),
        count: draft.count,
        duration: 0,
        scene: draft.scene || '',
        note: draft.note,
        source: 'AI整理',
        sourceType: 'AI整理',
        recordStatus: 'OBSERVED',
        observationResultLabel: '已观察到'
      })
      this.setData({ draft: null })
      this.triggerEvent('recordsaved')
      this.pushAIMessage('已保存 1 条记录。你可以在「行为记录」的最近记录里查看或继续补充。')
      wx.showToast({ title: '记录已保存', icon: 'success' })
    },

    onDraftCancel() {
      this.setData({ draft: null, draftMode: false })
      this.pushAIMessage('已取消，这条草稿不会保存。需要时点上面的「帮我整理成一条记录」重新开始。')
    },

    onCancelDraftMode() {
      this.setData({ draftMode: false })
      this.pushAIMessage('已退出记录整理模式，有问题可以继续问我。')
    },

    /* ---------------- 第二阶段：真实数据读取与页面面板 ---------------- */

    loadData() {
      if (!this._attached) return
      const child = behaviorData.getCurrentChild()
      if (!child) {
        this._data = { child: null, allRecords: [], ok: false, code: 'NO_CHILD' }
        this.refreshPanel()
        return
      }
      const local = behaviorData.listLocalRecords({ childId: child.id, range: 'all' })
      this._data = {
        child: local.child || child,
        allRecords: local.allRecords || [],
        ok: !!local.ok,
        code: local.code || ''
      }
      this.refreshPanel()
      if (!local.ok) return
      // 云端只读补充：未部署或网络异常时静默回落到本机记录
      behaviorData.fetchCloudRecords({ childId: child.id, range: 'all' }).then((cloud) => {
        if (!cloud || !cloud.ok || !cloud.records.length) return
        const base = (this._data && this._data.allRecords) || []
        const merged = behaviorData.mergeRecords(base.concat(cloud.records))
        if (merged.length === base.length) return
        this._data.allRecords = merged
        this.refreshPanel()
      }).catch(() => {})
    },

    // 统一取数：儿童范围 → 时间范围 → 统计，全部走同一个统计模块
    getStatsBundle(range) {
      const child = behaviorData.getCurrentChild()
      const all = (this._data && this._data.allRecords) || []
      const scoped = behaviorData.filterByChild(all, child ? child.id : '')
      const key = behaviorData.getRangeConfig(range).key
      const records = behaviorData.filterByRange(scoped, key)
      return {
        child: child,
        records: records,
        allRecords: scoped,
        stats: behaviorStats.buildStats(records, { range: key, allRecords: scoped })
      }
    },

    resolveRange() {
      return this.rangeForScene(this.data.currentScene)
    },

    rangeForScene(scene) {
      if (scene === 'index') return 'day'
      if (scene === 'records') return 'week'
      if (scene === 'tasks') return 'week'
      if (scene === 'community') return 'month'
      if (scene === 'stats') return this.properties.period || 'week'
      return 'month'
    },

    resolveCategory(bundle) {
      const prop = this.properties.category || ''
      if (this.data.currentScene === 'community') {
        return prop || behaviorStats.inferFocusCategory(bundle.allRecords)
      }
      return prop
    },

    refreshPanel() {
      if (!this._attached) return
      const scene = this.data.currentScene
      const bundle = this.getStatsBundle(this.resolveRange())
      const child = bundle.child
      const card = behaviorStats.buildSceneContent(scene, {
        stats: bundle.stats,
        state: child ? 'ready' : 'unauthorized',
        categoryId: this.resolveCategory(bundle),
        child: child,
        ageText: this.getAgeText(child),
        allTotal: bundle.allRecords.length
      })
      if (child && scene === 'mine') {
        const granted = aiConsent.isGranted()
        card.rows = card.rows.concat([{
          label: 'AI 数据授权',
          value: granted ? '已授权（可撤销）' : '未授权'
        }])
        card.actions = card.actions.concat([
          granted
            ? { label: '撤销授权', act: 'aiRevoke' }
            : { label: '授权 AI 读取记录', act: 'aiConsent', primary: true },
          { label: '清空对话', act: 'clearChat' }
        ])
      }
      this.setData({
        panelCard: card,
        tipText: card.tip || this.data.currentConfig.tip,
        dataState: !child ? 'unauthorized' : (bundle.stats.total ? 'ready' : 'empty'),
        quickQuestions: this.buildQuickQuestions(scene).map((item) => item.q)
      })
      // 还没有开始对话时，欢迎语跟随真实数据更新
      const messages = this.data.messages || []
      if (messages.length <= 1 && messages[0] && messages[0].id === 'welcome') {
        this.setData({
          messages: [Object.assign({}, messages[0], {
            content: this.buildWelcome(scene, this.data.currentConfig)
          })]
        })
      }
    },

    buildWelcome(sceneKey, cfg) {
      const config = cfg || SCENES[sceneKey] || SCENES.index
      const base = config.welcome
      if (!this._data) return base
      const child = behaviorData.getCurrentChild()
      if (!child) {
        return base + '\n\n还没有可用的儿童档案，暂时无法读取记录。可以先在「我的 - 儿童档案」中创建。'
      }
      const stats = this.getStatsBundle(this.resolveRange()).stats
      if (!stats.total) {
        return base + '\n\n' + stats.rangeText + '还没有行为记录，完成一次日常观察后我就能帮你汇总。'
      }
      // 欢迎语只做轻提示，不铺开统计，避免一开口就像报告
      return base + '\n\n' + stats.rangeText + '有 ' + stats.total + ' 条记录，想听我讲讲吗？'
    },

    getAgeText(child) {
      const app = this.getAppSafe()
      if (!app || typeof app.getChildAge !== 'function') return ''
      return app.getChildAge(child)
    },

    /* ---------------- 页面上下文（仅本地汇总） ---------------- */

    getContext() {
      const bundle = this.getStatsBundle('all')
      // 不把昵称等身份信息发给模型，只提供年龄段与本地汇总
      return {
        childName: '孩子',
        ageText: this.getAgeText(bundle.child),
        summary: behaviorStats.buildPromptSummary(bundle.stats)
      }
    },

    buildRecordSummary(app) {
      return behaviorStats.buildPromptSummary(this.getStatsBundle('all').stats)
    },

    /* ---------------- 快捷问题 ---------------- */

    buildQuickQuestions(sceneKey) {
      const scene = SCENES[sceneKey] ? sceneKey : 'index'
      const bundle = this.getStatsBundle(this.rangeForScene(scene))
      const stats = bundle.stats
      const guide = behaviorStats.getCategoryGuide(this.properties.category)

      const guideAnswer = () => {
        if (!guide) {
          return '先在页面上选择一个分类，我会给出这一类别的观察重点和家庭示例。'
        }
        return guide.name + '类可以重点观察：' + guide.watch + '。\n\n家庭示例：\n· ' +
          guide.examples.join('\n· ') +
          '\n\n记录时按实际情况填写，不必为了完成任务刻意引导孩子表现。'
      }

      const focusId = this.properties.category ||
        behaviorStats.inferFocusCategory(bundle.allRecords) || '01'
      const focus = behaviorStats.getModule(focusId)
      const articles = behaviorStats.recommendArticles(focusId, 3)
      const articlesAnswer = () => {
        if (!articles.length) return '暂时没有找到相关的科普内容。'
        return '围绕「' + (focus ? focus.name : '日常观察') + '」先看这几篇：\n\n' +
          articles.map((item, i) => (i + 1) + '. ' + item.title + '\n   ' + item.summary).join('\n') +
          '\n\n点下面的按钮可以直接打开，内容仅作科普参考。'
      }
      const articleAction = articles[0]
        ? { label: '打开相关文章', url: articles[0].url }
        : ACTION_COMMUNITY

      const periodLabel = behaviorData.getRangeConfig(this.properties.period || 'week').label
      const todayQuestion = stats.total ? '今天有哪些记录？' : '今天可以从哪里开始观察？'
      const guideModule = guide ? behaviorStats.getModule(guide.id) : null
      const catLabel = guide ? '「' + (guideModule ? guideModule.short : guide.name) + '」' : '这个行为'
      const focusLabel = focus ? '「' + focus.short + '」' : '这个行为'

      // 快捷问题随页面与真实数据变化，回答统一交给 AI（隐私说明除外）
      const common = {
        index: [
          { q: todayQuestion, a: () => this.buildTodaySummary() },
          { q: '最近有什么变化？', a: () => this.buildRecentStats() },
          {
            q: '今天可以观察什么？',
            a: '日常里最容易看到的是共同注意、呼名反应和手势，比如他有没有把喜欢的东西拿给你看。'
          }
        ],
        records: [
          {
            q: catLabel + '应该怎么观察？',
            a: guideAnswer
          },
          {
            q: '家里可以怎样互动？',
            a: guide
              ? '可以顺着孩子当下在做的事加入，比如把玩具递给他、等他回应，不要求他必须看向你。'
              : '先选择页面上的分类，我可以给几个贴近日常的互动例子。'
          },
          {
            q: '这个分类包含哪些表现？',
            a: guide
              ? guide.name + '主要看：' + guide.watch + '。'
              : '四个分类分别关注社会情感、非语言沟通、社交互动和重复行为与感觉反应。'
          },
          {
            q: '帮我整理成一条记录。',
            a: '可以。先描述当时的情况，我再整理成记录给你确认。',
            mode: 'draft'
          }
        ],
        tasks: [
          { q: '今天有哪些观察任务？', a: () => this.buildTasksSummary() },
          {
            q: '今天可以观察什么？',
            a: '在自然情境里留意共同注意、呼名反应和手势，看到什么记什么，不用刻意制造场景。'
          },
          {
            q: '如何记录观察结果？',
            a: '完成观察后，到「行为记录」选择对应分类补一条记录即可。',
            action: ACTION_RECORDS
          }
        ],
        community: [
          {
            q: '帮我解释一下相关科普',
            a: articlesAnswer,
            action: articleAction
          },
          {
            q: focusLabel + '是什么意思？',
            a: focus
              ? focus.name + '是日常观察里的一个方向，可以在具体场景里慢慢看，不用急着下判断。'
              : '可以告诉我你关心哪个行为，我用日常的话解释给你听。'
          },
          {
            q: '有哪些家庭观察方法？',
            a: '先跟着孩子当下的兴趣走，把看到的具体行为记下来；不要求他表演，也不强迫对视或互动。'
          }
        ],
        stats: [
          { q: periodLabel + '有什么变化？', a: () => this.buildRecentStats() },
          { q: '哪个分类记录比较多？', a: () => this.buildTopCategory() },
          {
            q: '帮我总结本月记录。',
            a: () => behaviorStats.buildSummary(this.getStatsBundle('month').stats).text
          }
        ],
        mine: [
          { q: '我的数据保存在哪里？', a: PRIVACY_TEXT, local: true },
          {
            q: '如何修改孩子的信息？',
            a: '在「我的」里进入儿童档案，可以修改昵称、生日等信息。',
            action: ACTION_CHILDREN
          },
          {
            q: '如何查看历史记录？',
            a: '在「我的」或数据分析页进入历史记录，可以按时间、类别和场景筛选查看。',
            action: ACTION_HISTORY
          }
        ]
      }
      return common[scene] || common.index
    },

    /* ---------------- 本地数据汇总（只读） ---------------- */

    getAppSafe() {
      try {
        return getApp()
      } catch (e) {
        return null
      }
    },

    moduleNameOf(record, app) {
      const raw = String(record.moduleId || record.dimensionId || '')
      const mod = behaviorStats.getModule(raw)
      if (mod) return mod.name
      const dims = (app && app.globalData && app.globalData.dimensions) || []
      const hit = dims.filter((d) => d.id === raw)[0]
      return hit ? hit.name : '未分类'
    },

    buildTodaySummary() {
      const bundle = this.getStatsBundle('day')
      const stats = bundle.stats
      if (!stats.total) {
        return '今天还没有行为记录。可以先在「行为记录」完成一次观察，再回来让我汇总。'
      }
      const lines = []
      const names = bundle.records
        .map((r) => r.indicatorName || '未命名行为')
        .filter((n, i, arr) => arr.indexOf(n) === i)
        .slice(0, 4)
      lines.push('今天共记录 ' + stats.total + ' 条：' + names.join('、') +
        (bundle.records.length > names.length ? ' 等' : '') + '。')
      const cats = stats.byCategory.filter((c) => c.count > 0).map((c) => c.name + ' ' + c.count + ' 条')
      if (cats.length) lines.push('按类别：' + cats.join('；') + '。')
      if (stats.lastRecordText) lines.push('最近一次：' + stats.lastRecordText + '。')
      lines.push('以上只是对已有记录的客观汇总，不代表任何判断。')
      return lines.join('\n')
    },

    buildTasksSummary() {
      const app = this.getAppSafe()
      const tasks = app && app.getTasks ? app.getTasks() : []
      if (!tasks.length) return '当前还没有观察任务。你可以在「观察任务」页新建一个小任务，或直接从行为记录开始。'
      const pending = tasks.filter((t) => t.status !== '已完成' && t.status !== '已取消')
      const done = tasks.length - pending.length
      const first = pending.slice(0, 2).map((t) => '· ' + (t.title || '未命名任务') + '（' + t.status + '）')
      return '当前共 ' + tasks.length + ' 个任务，已完成 ' + done + ' 个，待完成 ' + pending.length + ' 个。' +
        (first.length ? '\n\n最近待办：\n' + first.join('\n') : '\n\n任务都已完成，可以新建一个继续观察。')
    },

    buildRecentStats() {
      const stats = this.getStatsBundle('week').stats
      return behaviorStats.buildSummary(stats).text
    },

    buildTopCategory() {
      const stats = this.getStatsBundle('month').stats
      if (!stats.total || !stats.topCategory) {
        return '目前还没有行为记录，暂时无法汇总类别分布。'
      }
      const top = stats.topCategory
      const second = stats.byCategory.filter((c) => c.count > 0 && c.id !== top.id)[0]
      let text = '目前记录最多的是「' + top.name + '」，共 ' + top.count + ' 条，占本期记录的 ' + top.percent + '%'
      if (second) text += '；其次是「' + second.name + '」' + second.count + ' 条'
      return text + '。\n\n这反映的是你记录的重点方向，并不代表孩子的能力或发育结论，可以留意是否还有其他类别需要补充观察。'
    },

    scrollToBottom() {
      this.setData({ scrollIntoId: '' })
      const done = () => this.setData({ scrollIntoId: 'assistant-bottom' })
      if (wx.nextTick) wx.nextTick(done)
      else setTimeout(done, 30)
    },

    noop() {}
  }
})
