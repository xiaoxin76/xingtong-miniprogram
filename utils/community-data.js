// 分类按“家长当前要解决的问题”划分，id 保持不变，仅调整展示文案
const CATEGORIES = [
  {
    id: 'milestone',
    name: '早期识别',
    subtitle: '信号与就医',
    glyph: '⌕',
    tone: 'blue'
  },
  {
    id: 'myth',
    name: '常见误区',
    subtitle: '别被谣言带偏',
    glyph: '≠',
    tone: 'orange'
  },
  {
    id: 'expert',
    name: '家庭干预',
    subtitle: '今天就能做',
    glyph: '♡',
    tone: 'violet'
  },
  {
    id: 'intervention',
    name: '问题应对',
    subtitle: '按问题找方法',
    glyph: '!',
    tone: 'mint'
  }
]

const ARTICLES = []

const POSTS = [
  {
    id: 'p1',
    name: '小满妈妈',
    initials: '满',
    tag: '睡眠',
    time: '12 分钟前',
    content: '最近娃睡前特别兴奋，讲完绘本还要再玩半小时。试了提前半小时关灯，第三天就顺过来了，分享给同样卡在睡前的家长。',
    likes: 12,
    comments: 5,
    liked: false,
    replies: [
      {
        id: 'r1',
        name: '橙子妈妈',
        initials: '橙',
        time: '8 分钟前',
        content: '我们也试了提前关灯，确实有用，谢谢分享！'
      }
    ]
  },
  {
    id: 'p2',
    name: '木木爸爸',
    initials: '木',
    tag: '户外',
    time: '1 小时前',
    content: '第一次带娃去公园的沙池，一开始只肯站在边上看着，二十分钟后自己蹲下去挖沙了。原来真的不用催，给足时间就好。',
    likes: 26,
    comments: 9,
    liked: false,
    replies: [
      {
        id: 'r2',
        name: '豆豆爸爸',
        initials: '豆',
        time: '40 分钟前',
        content: '给足时间这点太认同了，我家也是慢慢才愿意下沙池。'
      }
    ]
  },
  {
    id: 'p3',
    name: '安安妈妈',
    initials: '安',
    tag: '语言',
    time: '3 小时前',
    content: '想问下大家，两岁只会说单字算正常吗？儿保医生说可以先多描述日常动作，我在纠结要不要做语言评估。',
    likes: 8,
    comments: 14,
    liked: false,
    replies: [
      {
        id: 'r3',
        name: '乐乐妈妈',
        initials: '乐',
        time: '2 小时前',
        content: '可以先多描述日常动作，我们那会儿这样试了两周，词明显多了。'
      },
      {
        id: 'r4',
        name: '晨晨爸爸',
        initials: '晨',
        time: '1 小时前',
        content: '拿不准就去做个评估，早了解早安心。'
      }
    ]
  }
]

const account = require('./account.js')

const COLLECT_KEY = 'xingTongCommunityCollected'
const MY_POSTS_KEY = 'xingTongCommunityMyPosts'
const MY_COMMENTS_KEY = 'xingTongCommunityMyComments'
const REPLY_MESSAGES_KEY = 'xingTongCommunityReplyMessages'

function readArray(key) {
  try {
    const value = wx.getStorageSync(key)
    return Array.isArray(value) ? value : []
  } catch (e) {
    return []
  }
}

function writeArray(key, list) {
  try {
    wx.setStorageSync(key, list)
  } catch (e) {
    // ignore storage failure
  }
}

function storageKey(base) {
  const id = account.getCurrentAccountId()
  return id ? base + '_' + id : base
}

// ---------- 阅读去重：同一篇文章同一自然日只计一次 ----------
const READ_LOG_KEY = 'xingTongCommunityReadLog'

function todayKey() {
  const d = new Date()
  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function getReadLog() {
  let log = null
  try {
    log = wx.getStorageSync(storageKey(READ_LOG_KEY))
  } catch (e) {
    log = null
  }
  if (!log || log.date !== todayKey() || !Array.isArray(log.ids)) {
    return { date: todayKey(), ids: [] }
  }
  return log
}

function hasReadToday(id) {
  return getReadLog().ids.indexOf(id) >= 0
}

function markReadToday(id) {
  const log = getReadLog()
  if (log.ids.indexOf(id) >= 0) return
  log.ids.push(id)
  try {
    wx.setStorageSync(storageKey(READ_LOG_KEY), log)
  } catch (e) {
    // ignore storage failure
  }
}

// 阅读数格式化：32000 -> 3.2万
function formatCount(value) {
  const num = Number(value) || 0
  if (num >= 10000) {
    const wan = num / 10000
    return (wan >= 10 ? Math.round(wan) : Math.round(wan * 10) / 10) + '万'
  }
  return String(num)
}

// 给文章补上展示用字段；云数据库返回的是 _id，这里统一成 id
function attachReadText(list) {
  return (list || []).map((item) => {
    const raw = Object.assign({}, item, { id: item.id || item._id })
    raw.readCount = Number(raw.readCount) || 0
    raw.readCountText = formatCount(raw.readCount)
    return raw
  })
}

function getArticles() {
  return ARTICLES.slice()
}

function getArticleById(id) {
  return ARTICLES.filter((item) => item.id === id)[0] || null
}

function getArticlesByCategory(categoryId) {
  if (!categoryId || categoryId === 'all') return ARTICLES.slice()
  return ARTICLES.filter((item) => item.category === categoryId)
}

function searchArticles(keyword) {
  const kw = (keyword || '').trim().toLowerCase()
  if (!kw) return ARTICLES.slice()
  return ARTICLES.filter((item) => {
    return (
      (item.title || '').toLowerCase().includes(kw) ||
      (item.summary || '').toLowerCase().includes(kw) ||
      (item.tag || '').toLowerCase().includes(kw)
    )
  })
}

function getCategory(id) {
  return CATEGORIES.filter((item) => item.id === id)[0] || null
}

function getPosts() {
  return POSTS.map((item) =>
    Object.assign({}, item, {
      replies: (item.replies || []).map((reply) => Object.assign({}, reply))
    })
  )
}

function getCollectedIds() {
  return readArray(storageKey(COLLECT_KEY))
}

function toggleCollect(id) {
  const ids = getCollectedIds()
  const index = ids.indexOf(id)
  if (index >= 0) {
    ids.splice(index, 1)
  } else {
    ids.push(id)
  }
  writeArray(storageKey(COLLECT_KEY), ids)
  return ids.indexOf(id) >= 0
}

function getMyPosts() {
  return readArray(storageKey(MY_POSTS_KEY))
}

function addMyPost(post) {
  const list = getMyPosts()
  list.unshift(post)
  writeArray(storageKey(MY_POSTS_KEY), list)
  return post
}

function getMyComments() {
  return readArray(storageKey(MY_COMMENTS_KEY))
}

function addMyComment(comment) {
  const list = getMyComments()
  list.unshift(comment)
  writeArray(storageKey(MY_COMMENTS_KEY), list)
  return comment
}

function getReplyMessages() {
  const key = storageKey(REPLY_MESSAGES_KEY)
  let list
  try {
    list = wx.getStorageSync(key)
  } catch (e) {
    list = ''
  }
  if (list === '' || list === undefined || list === null) {
    list = [
      {
        id: 'm1',
        from: '橙子妈妈',
        initials: '橙',
        time: '8 分钟前',
        content: '回复了你的分享：我也试了提前关灯，真的有用！',
        read: false
      },
      {
        id: 'm2',
        from: '晨晨爸爸',
        initials: '晨',
        time: '1 小时前',
        content: '回复了你的提问：建议先做儿保评估，早了解早安心。',
        read: false
      }
    ]
    writeArray(key, list)
  }
  return Array.isArray(list) ? list : []
}

function getUnreadCount() {
  return getReplyMessages().filter((item) => !item.read).length
}

function markReplyMessagesRead() {
  const list = getReplyMessages().map((item) => Object.assign({}, item, { read: true }))
  writeArray(storageKey(REPLY_MESSAGES_KEY), list)
  return list
}

function addReplyMessage(message) {
  const list = getReplyMessages()
  list.unshift(Object.assign({}, message, { read: false }))
  writeArray(storageKey(REPLY_MESSAGES_KEY), list)
  return list
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) {
    wx.navigateBack()
  } else {
    wx.switchTab({ url: '/pages/community/community' })
  }
}

module.exports = {
  CATEGORIES: CATEGORIES,
  ARTICLES: ARTICLES,
  POSTS: POSTS,
  formatCount: formatCount,
  attachReadText: attachReadText,
  hasReadToday: hasReadToday,
  markReadToday: markReadToday,
  getArticles: getArticles,
  getArticleById: getArticleById,
  getArticlesByCategory: getArticlesByCategory,
  searchArticles: searchArticles,
  getCategory: getCategory,
  getPosts: getPosts,
  getCollectedIds: getCollectedIds,
  toggleCollect: toggleCollect,
  getMyPosts: getMyPosts,
  addMyPost: addMyPost,
  getMyComments: getMyComments,
  addMyComment: addMyComment,
  getReplyMessages: getReplyMessages,
  getUnreadCount: getUnreadCount,
  markReplyMessagesRead: markReplyMessagesRead,
  addReplyMessage: addReplyMessage,
  goBack: goBack
}
