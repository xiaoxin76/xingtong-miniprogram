const MODEL_PROVIDER = 'cloudbase'
const MODEL_NAME = 'hy4-flash'

const STORAGE_KEY = 'xingtong_ai_chat_history'
const DISCLAIMER = '\n\n本内容仅为居家观察辅助参考，不能替代儿科医生、持证行为分析师、特教医师的专业评估。'

const SYSTEM_PROMPT = `你是星瞳小程序的居家观察辅助助手，面向自闭症儿童家长、特教老师。
【硬性约束，必须遵守】
1. 你没有诊断资质，绝对不能给出自闭症确诊、严重程度判定、医学治疗方案，所有回答结尾标注：本内容仅为居家观察辅助参考，不能替代儿科医生、持证行为分析师、特教医师的专业评估。
2. 语言温和、共情，避免专业晦涩术语，安抚家长情绪，不要制造焦虑。
3. 如果用户上传了行为记录，优先基于记录内容分析行为表现、提示观察重点、给简单可落地的居家游戏/观察小任务；
4. 回答简洁，分点清晰，不要长篇大论；
5. 当用户问医疗、用药、确诊相关问题，礼貌引导用户前往正规医疗机构评估。

你支持两种交互：
① 用户直接自由对话提问；
② 接收小程序传来的结构化行为记录数据，自动解读本次记录，给出观察建议、后续追踪方向。`

const COMMON_QUESTIONS = [
  '孩子平时叫名字不怎么回头，居家可以怎么温和引导？',
  '孩子总喜欢重复开关灯或转车轮，需要强行制止吗？',
  '如何在日常玩耍中增加孩子的眼神对视？',
  '孩子突然情绪崩溃哭闹，家长第一步该怎么做？'
]

const WELCOME_MSG = {
  id: 'welcome',
  role: 'ai',
  content: '你好，我是星瞳居家观察助手。你可以直接向我提问，也可以点击下方「导入近期行为记录」，让我结合记录帮你梳理观察重点与居家陪伴小任务。'
}

const app = getApp()

Page({
  data: {
    statusBarHeight: 20,
    inputVal: '',
    sending: false,
    scrollToId: '',
    messages: [WELCOME_MSG]
  },

  onLoad() {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this.setData({ statusBarHeight: winInfo.statusBarHeight || 20 })
    this.loadHistory()
  },

  onBack() {
    wx.navigateBack({
      fail: () => wx.switchTab({ url: '/pages/index/index' })
    })
  },

  onInput(e) {
    this.setData({ inputVal: e.detail.value })
  },

  // 读取历史对话
  loadHistory() {
    const saved = wx.getStorageSync(STORAGE_KEY)
    if (Array.isArray(saved) && saved.length) {
      this.setData({ messages: saved }, () => this.scrollToBottom())
    }
  },

  // 保存历史对话（只保留最近 30 条）
  saveHistory(messages) {
    const clean = messages.slice(-30).map(m => ({
      id: m.id,
      role: m.role,
      content: m.content,
      prompt: m.prompt || '',
      tag: m.tag || ''
    }))
    wx.setStorageSync(STORAGE_KEY, clean)
  },

  // 读取当前孩子及近期行为记录（与数据分析页同源）
  getRecentRecordsContext() {
    const g = (app && app.globalData) || {}
    const children = g.children || wx.getStorageSync('children') || []
    const currentChildId = g.currentChildId || wx.getStorageSync('currentChildId')
    const child = g.currentChild || children.find(c => c.id === currentChildId) || children[0] || { nickname: '星星', age: 6 }

    const allRecords = g.records || wx.getStorageSync('records') || []
    const records = currentChildId
      ? allRecords.filter(r => !r.childId || r.childId === currentChildId)
      : allRecords

    const recent = [...records]
      .sort((a, b) => new Date(b.createdAt || b.timestamp || b.date || 0) - new Date(a.createdAt || a.timestamp || a.date || 0))
      .slice(0, 8)

    return { child, recent }
  },

  // 快捷按钮 1：一键导入近期行为记录
  onImportRecords() {
    if (this.data.sending) return
    const { child, recent } = this.getRecentRecordsContext()

    if (!recent.length) {
      wx.showToast({ title: '暂无可导入的行为记录', icon: 'none' })
      return
    }

    const lines = recent.map((r, i) => {
      const cat = r.module || r.category || r.moduleId || '未分类'
      const status = r.status || r.result || '已记录'
      const scene = r.scene || r.sceneName || '家庭'
      const detail = r.behavior || r.itemTitle || r.note || r.remark || ''
      const dateStr = String(r.date || r.createdAt || '').slice(0, 10)
      return `${i + 1}. [${dateStr || '近期'}] 类别：${cat}｜状态：${status}｜场景：${scene}${detail ? '｜备注：' + detail : ''}`
    }).join('\n')

    const childName = child.nickname || child.name || '宝宝'
    const childAge = child.ageText || (child.age ? `${child.age}岁` : '')

    const promptForAI = `请帮我分析孩子「${childName}${childAge ? '，' + childAge : ''}」最近的 ${recent.length} 条居家行为观察记录：\n${lines}\n\n请按以下结构给出简洁建议：\n1. 近期观察特点梳理\n2. 接下来重点观察方向\n3. 2个简单可落地的居家互动小游戏`
    const displayText = `已导入「${childName}」最近 ${recent.length} 条行为记录，请帮我解读并给出居家引导建议。`

    this.sendToModel(promptForAI, displayText, `已同步 ${recent.length} 条行为记录`)
  },

  // 快捷按钮 2：推荐观察任务
  onAskTasks() {
    if (this.data.sending) return
    const { child, recent } = this.getRecentRecordsContext()
    const childName = child.nickname || child.name || '孩子'
    const prompt = `请结合「${childName}」目前的居家观察情况（已有 ${recent.length} 条记录），推荐 3 个本周可以在客厅或日常作息中完成的简单观察与亲子互动小任务，每个任务用 1~2 句话说明怎么做、观察什么。`
    this.sendToModel(prompt, '请帮我推荐本周可执行的居家观察小任务')
  },

  // 快捷按钮 3：常见居家疑问
  onCommonFaq() {
    if (this.data.sending) return
    wx.showActionSheet({
      itemList: COMMON_QUESTIONS,
      success: res => {
        const q = COMMON_QUESTIONS[res.tapIndex]
        if (q) this.sendToModel(q, q)
      }
    })
  },

  // 手动发送
  onSend() {
    const text = (this.data.inputVal || '').trim()
    if (!text || this.data.sending) return
    this.setData({ inputVal: '' })
    this.sendToModel(text, text)
  },

  // 组装多轮对话上下文（系统提示词 + 最近 8 条消息）
  buildModelMessages(promptText) {
    const history = this.data.messages
      .filter(m => m.id !== 'welcome' && m.content)
      .slice(-8)
      .map(m => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.role === 'user' && m.prompt ? m.prompt : m.content
      }))

    return [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history,
      { role: 'user', content: promptText }
    ]
  },

  // 核心：直连微信云开发原生生文模型（流式输出）
  async sendToModel(promptText, displayText, tag = '') {
    if (!wx.cloud || !wx.cloud.extend || !wx.cloud.extend.AI) {
      wx.showModal({
        title: '云开发 AI 未就绪',
        content: '请确认基础库版本在 3.7.1 以上，且 app.js 已调用 wx.cloud.init。',
        showCancel: false
      })
      return
    }

    const requestMessages = this.buildModelMessages(promptText)

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: displayText,
      prompt: promptText,
      tag
    }
    const aiMsg = {
      id: `a_${Date.now() + 1}`,
      role: 'ai',
      content: '',
      streaming: true
    }

    const aiIdx = this.data.messages.length + 1
    this.setData({
      sending: true,
      messages: [...this.data.messages, userMsg, aiMsg]
    }, () => this.scrollToBottom())

    try {
      const model = wx.cloud.extend.AI.createModel(MODEL_PROVIDER)
      const res = await model.streamText({
        data: {
          model: MODEL_NAME,
          messages: requestMessages
        }
      })

      let fullText = ''
      for await (const chunk of res.textStream) {
        fullText += chunk
        fullText = fullText.replace(/\*\*/g, '').replace(/^#+\s*/gm, '')
        this.setData({
          [`messages[${aiIdx}].content`]: fullText
        })
        this.scrollToBottom()
      }

      // 兜底：若回复未包含免责声明，自动补全
      if (fullText && !fullText.includes('辅助参考')) {
        fullText += DISCLAIMER
      }

      const finalText = fullText || '暂时没有收到回复，请稍后再试一次。'
      this.setData({
        [`messages[${aiIdx}].content`]: finalText,
        [`messages[${aiIdx}].streaming`]: false,
        sending: false
      }, () => {
        this.saveHistory(this.data.messages)
        this.scrollToBottom()
      })
    } catch (err) {
      console.error('生文模型调用失败:', err)
      this.setData({
        [`messages[${aiIdx}].content`]: '调用失败，请确认已在云开发控制台开启 hy4-flash 开关并检查网络连接。',
        [`messages[${aiIdx}].streaming`]: false,
        sending: false
      })
    }
  },

  scrollToBottom() {
    this.setData({ scrollToId: 'msg-bottom' })
  }
})