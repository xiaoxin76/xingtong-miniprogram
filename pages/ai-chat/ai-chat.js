// 星瞳小助手 · 完整对话页（第三阶段）
//
// 链路：本页 → utils/ai-client.js → 云函数 ai-chat → 模型服务
// 上下文：behavior-data / behavior-stats（按儿童隔离）+ knowledge-search（站内科普）
// 授权：ai-consent，未授权时只发问题文本，不发任何记录。

const app = getApp()
const aiClient = require('../../utils/ai-client.js')
const aiConsent = require('../../utils/ai-consent.js')
const aiHistory = require('../../utils/ai-history.js')
const knowledgeSearch = require('../../utils/knowledge-search.js')
const behaviorData = require('../../utils/behavior-data.js')
const behaviorStats = require('../../utils/behavior-stats.js')

const WELCOME_MSG = {
  id: 'welcome',
  role: 'ai',
  content: '我在。想聊聊孩子最近的记录，还是想弄懂某个观察问题？\n\n涉及记录的问题需要先授权，我会清楚告诉你用了哪些数据。'
}

const COMMON_QUESTIONS = [
  '孩子最近的行为记录有哪些变化？',
  '共同注意应该观察哪些表现？',
  '如何在家庭中开展呼名反应观察？',
  '孩子不愿意参与互动怎么办？',
  '最近有哪些行为还没有记录？',
  '如何理解非语言沟通？'
]

const STATE_TEXT = {
  idle: '',
  listening: '我在听',
  thinking: '思考中…',
  answering: '正在回答…',
  completed: '已回答',
  error: '出错了'
}

function safeWelcome() {
  return Object.assign({}, WELCOME_MSG)
}

Page({
  data: {
    statusBarHeight: 20,
    inputVal: '',
    sending: false,
    scrollToId: '',
    messages: [safeWelcome()],
    aiState: 'idle',
    stateText: '',
    aiConsentGranted: false,
    aiErrorText: '',
    retryQuestion: '',
    pageIndex: 0,
    hasMore: false,
    loadingMore: false,
    quickPills: []
  },

  onLoad(options) {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this._scene = (options && options.scene) || 'chat'
    this.setData({
      statusBarHeight: winInfo.statusBarHeight || 20,
      aiConsentGranted: aiConsent.isGranted()
    })
    this.loadLatestHistory()
    this.refreshQuick()
  },

  // 快捷问题随真实数据变化，避免每次都是同一批
  refreshQuick() {
    const child = behaviorData.getCurrentChild()
    const all = child
      ? behaviorData.listLocalRecords({ childId: child.id, range: 'all' }).allRecords
      : []
    const stats = behaviorStats.buildStats(behaviorData.filterByRange(all, 'week'), {
      range: 'week',
      allRecords: all
    })
    const focus = behaviorStats.getModule(behaviorStats.inferFocusCategory(all))
    let pills = []
    if (stats.total) {
      pills = [
        { q: '最近有什么变化？' },
        { q: '哪个分类记录比较多？' },
        { q: '帮我总结本月记录。' }
      ]
    } else {
      pills = [
        { q: '今天可以从哪里开始观察？' },
        { q: focus ? '「' + focus.short + '」应该怎么观察？' : '什么是共同注意？' },
        { q: '孩子不愿意互动怎么办？' }
      ]
    }
    this.setData({ quickPills: pills })
  },

  onQuickAsk(e) {
    const question = e.currentTarget.dataset.q
    if (!question || this.data.sending) return
    this.send(question)
  },

  onBack() {
    wx.navigateBack({
      fail: () => wx.switchTab({ url: '/pages/index/index' })
    })
  },

  /* ---------------- 历史（仅本机，分页） ---------------- */

  loadLatestHistory() {
    const page = aiHistory.getPage(0, aiHistory.PAGE_SIZE)
    const messages = [safeWelcome()].concat(page.items.map((item) => ({
      id: item.id,
      role: item.role,
      content: item.content,
      articles: []
    })))
    this.setData({ messages: messages, pageIndex: 0, hasMore: page.hasMore }, () => this.scrollToBottom())
  },

  onLoadMore() {
    if (this.data.loadingMore || !this.data.hasMore) return
    const next = this.data.pageIndex + 1
    const page = aiHistory.getPage(next, aiHistory.PAGE_SIZE)
    if (!page.items.length) {
      this.setData({ hasMore: false })
      return
    }
    this.setData({ loadingMore: true })
    const messages = this.data.messages.slice()
    const insertAt = messages.length && messages[0].id === 'welcome' ? 1 : 0
    const older = page.items.map((item) => ({
      id: item.id,
      role: item.role,
      content: item.content,
      articles: []
    }))
    messages.splice.apply(messages, [insertAt, 0].concat(older))
    this.setData({
      messages: messages,
      pageIndex: next,
      hasMore: page.hasMore,
      loadingMore: false
    })
  },

  onClearHistory() {
    wx.showModal({
      title: '清空对话',
      content: '将删除本机保存的对话历史，行为记录不受影响。',
      confirmColor: '#F26161',
      success: (res) => {
        if (!res.confirm) return
        aiHistory.clear()
        this.setData({
          messages: [safeWelcome()],
          pageIndex: 0,
          hasMore: false,
          aiState: 'idle',
          stateText: '',
          retryQuestion: '',
          aiErrorText: ''
        })
      }
    })
  },

  /* ---------------- 授权 ---------------- */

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
          this.pushAI('已授权，现在可以结合记录回答。撤回入口在「我的 - AI 数据授权」。')
        } else {
          this.pushAI('已选择暂不授权，我会只回答一般性问题，不读取孩子的记录。')
        }
      }
    })
  },

  onRevokeConsent() {
    wx.showModal({
      title: '撤销 AI 数据授权',
      content: '撤销后不再读取任何行为记录，只回答一般性问题。',
      confirmColor: '#F26161',
      success: (res) => {
        if (!res.confirm) return
        aiConsent.revoke()
        this.setData({ aiConsentGranted: false })
        this.pushAI('已撤销授权，后续回答不会使用任何记录数据。')
      }
    })
  },

  /* ---------------- 上下文 ---------------- */

  buildAskContext() {
    const child = behaviorData.getCurrentChild()
    const consent = aiConsent.isGranted()
    const all = child
      ? behaviorData.listLocalRecords({ childId: child.id, range: 'all' }).allRecords
      : []
    const range = 'week'
    const ranged = behaviorData.filterByRange(all, range)
    const stats = behaviorStats.buildStats(ranged, { range: range, allRecords: all })
    const records = consent ? ranged.slice(0, 5).map((record) => {
      const mod = behaviorStats.getModule(record.dimensionId)
      return {
        category: mod ? mod.name : '未分类',
        indicatorName: record.indicatorName,
        scene: record.scene || '',
        date: behaviorData.toDateKey(record.occurredAt),
        count: record.count,
        status: record.status === 'OBSERVED' ? '已观察到' : '未观察到'
      }
    }) : []
    return {
      child: child,
      consent: consent,
      stats: stats,
      records: records,
      range: range,
      ageText: child && app.getChildAge ? app.getChildAge(child) : '',
      summary: behaviorStats.buildPromptSummary(stats)
    }
  },

  /* ---------------- 发送 ---------------- */

  onInput(e) {
    this.setData({ inputVal: e.detail.value })
  },

  onSend() {
    const text = String(this.data.inputVal || '').trim()
    if (!text || this.data.sending) return
    this.setData({ inputVal: '' })
    this.send(text)
  },

  onRetry() {
    const question = this.data.retryQuestion
    if (!question || this.data.sending) return
    this.send(question)
  },

  onImportRecords() {
    if (this.data.sending) return
    if (!aiConsent.isGranted()) {
      wx.showModal({
        title: '需要先授权',
        content: '结合记录回答前，需要你先授权我读取记录；不会发送姓名、头像和备注。',
        confirmText: '去授权',
        success: (res) => {
          if (res.confirm) this.onGrantConsent()
        }
      })
      return
    }
    const { records } = this.buildAskContext()
    if (!records.length) {
      this.pushAI('最近 7 天还没有可用的行为记录，先在「行为记录」完成一次观察吧。')
      return
    }
    this.send('请结合我最近 7 天的行为记录，帮我梳理观察重点和下一步可以留意的方向。')
  },

  onAskTasks() {
    if (this.data.sending) return
    this.send('请结合我最近的记录情况，推荐 2~3 个本周可以在家里完成的观察小任务，并说明观察什么。')
  },

  onCommonFaq() {
    if (this.data.sending) return
    wx.showActionSheet({
      itemList: COMMON_QUESTIONS,
      success: (res) => {
        const question = COMMON_QUESTIONS[res.tapIndex]
        if (question) this.send(question)
      }
    })
  },

  setAIState(state) {
    this.setData({ aiState: state, stateText: STATE_TEXT[state] || '' })
    if (state === 'completed') {
      if (this._idleTimer) clearTimeout(this._idleTimer)
      this._idleTimer = setTimeout(() => {
        if (this.data.aiState === 'completed') this.setAIState('idle')
      }, 2200)
    }
  },

  pushAI(content) {
    this.setData({
      messages: this.data.messages.concat([{
        id: 'a_' + Date.now(),
        role: 'ai',
        content: content,
        articles: []
      }])
    }, () => this.scrollToBottom())
  },

  async send(question) {
    if (this.data.sending) return
    const text = String(question || '').trim()
    if (!text) return

    const ask = this.buildAskContext()
    const history = aiHistory.forModel(6)
    const aiIndex = this.data.messages.length + 1
    const userMsg = { id: 'u_' + Date.now(), role: 'user', content: text }
    const aiMsg = { id: 'a_' + (Date.now() + 1), role: 'ai', content: '', streaming: true, articles: [] }

    this.setData({
      sending: true,
      retryQuestion: '',
      aiErrorText: '',
      messages: this.data.messages.concat([userMsg, aiMsg])
    }, () => this.scrollToBottom())
    this.setAIState('thinking')

    let articles = []
    try {
      articles = await knowledgeSearch.search(text)
    } catch (e) {
      articles = []
    }

    const res = await aiClient.chat({
      scene: this._scene || 'chat',
      question: text,
      history: history,
      consent: ask.consent,
      childId: ask.child ? ask.child.id : '',
      ageText: ask.ageText,
      stats: ask.stats,
      records: ask.records,
      retrieval: articles,
      summary: ask.summary,
      onDelta: (partial) => {
        this.setAIState('answering')
        this.setData({ ['messages[' + aiIndex + '].content']: partial })
        this.scrollToBottom()
      }
    })

    if (res.ok) {
      // V2：不再机械追加免责声明，由提示词按问题类型决定是否提示
      const finalText = res.answer
      aiHistory.append({ id: userMsg.id, role: 'user', content: text, scene: this._scene || 'chat' })
      aiHistory.append({
        id: aiMsg.id,
        role: 'ai',
        content: finalText,
        scene: this._scene || 'chat',
        articleIds: (res.articles || []).map((item) => item.id)
      })
      this.setData({
        ['messages[' + aiIndex + '].content']: finalText,
        ['messages[' + aiIndex + '].streaming']: false,
        ['messages[' + aiIndex + '].articles']: res.articles || [],
        sending: false,
        retryQuestion: '',
        hasMore: true
      }, () => this.scrollToBottom())
      this.setAIState('completed')
      return
    }

    const message = res.message || aiClient.describeError(res.code)
    this.setData({
      ['messages[' + aiIndex + '].content']: message,
      ['messages[' + aiIndex + '].streaming']: false,
      sending: false,
      aiErrorText: message,
      retryQuestion: text
    }, () => this.scrollToBottom())
    this.setAIState('error')
  },

  onArticleTap(e) {
    const url = e.currentTarget.dataset.url
    if (url) wx.navigateTo({ url: url })
  },

  scrollToBottom() {
    this.setData({ scrollToId: '' })
    const done = () => this.setData({ scrollToId: 'msg-bottom' })
    if (wx.nextTick) wx.nextTick(done)
    else setTimeout(done, 30)
  }
})
