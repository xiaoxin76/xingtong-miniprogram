// 分类按“家长当前要解决的问题”划分，id 保持不变，仅调整展示文案
const CATEGORIES = [
  {
    id: 'milestone',
    name: '早期识别',
    subtitle: '信号与就医',
    icon: 'search',
    tone: 'blue'
  },
  {
    id: 'myth',
    name: '常见误区',
    subtitle: '别被谣言带偏',
    icon: 'error-circle',
    tone: 'orange'
  },
  {
    id: 'expert',
    name: '家庭干预',
    subtitle: '今天就能做',
    icon: 'home',
    tone: 'violet'
  },
  {
    id: 'intervention',
    name: '问题应对',
    subtitle: '按问题找方法',
    icon: 'chat-bubble',
    tone: 'mint'
  }
]

// 本地兜底文章：云端（云函数 community / 云数据库 articles）可用时会被云端数据整体替换；
// 云开发未登录、云函数未部署或断网时，用这里的内容保证科普圈不出现整页空白。
const ARTICLES = [
  {
    id: 'local-a1',
    category: 'expert',
    tag: '就诊指南',
    badge: '就诊指南',
    title: '发育筛查怎么约、怎么看？一文理清流程',
    summary: '从初筛到复筛，家长可以提前准备什么',
    cover: '/assets/community/guide.jpg',
    coverMode: 'aspectFill',
    readCount: 8200,
    minutes: 6,
    originalUrl: '',
    sourceName: '本地示例',
    content: '发育筛查一般分为初筛和复筛两步：初筛多在儿保体检时完成，医生会结合问卷与现场观察给出建议；如果初筛提示需要进一步了解，会建议转诊到儿童保健科或发育行为儿科做复筛。\n\n家长可以提前整理孩子日常的表现片段，例如叫名字时的反应、是否会用手指物、喜欢的玩具和玩法，这些信息对沟通很有帮助。具体筛查项目、时间与流程请以当地妇幼保健机构和医生的建议为准。'
  },
  {
    id: 'local-a2',
    category: 'myth',
    tag: '常见误区',
    badge: '',
    title: '孩子不爱说话，就是内向吗？',
    summary: '先分清性格差异和需要留意的信号',
    cover: '/assets/community/not-introverted.jpg',
    coverMode: 'aspectFill',
    readCount: 5400,
    minutes: 5,
    originalUrl: '',
    sourceName: '本地示例',
    content: '内向是一种性格倾向，表现为在陌生环境中需要更长时间适应；而语言与社交沟通的发展节奏，则需要从多个场景去观察，比如在家里、在熟悉的人面前是否也一样少回应。\n\n如果孩子在熟悉环境里愿意交流、能用表情和动作表达需求，通常不必过度担心；若家长持续感到不安，可以把观察记录带给儿保医生一起讨论，而不是自行下结论。'
  },
  {
    id: 'local-a3',
    category: 'milestone',
    tag: '早期识别',
    badge: '早期识别',
    title: '自闭症不是单一类型：从研究看症状差异',
    summary: '同样是社交困难，表现可能完全不同',
    cover: '/assets/community/subtypes.jpg',
    coverMode: 'aspectFill',
    readCount: 3100,
    minutes: 6,
    originalUrl: '',
    sourceName: '本地示例',
    content: '孤独症谱系的核心表现集中在社交沟通与重复刻板行为两个方面，但不同孩子的组合差异很大：有的语言能力较好却不擅长理解社交规则，有的语言发展慢但愿意主动亲近他人。\n\n因此，单看某一个表现并不能说明问题，需要专业人员结合多方面信息综合评估。家长日常记录的具体场景和频次，往往比一句概括性的描述更有参考价值。'
  },
  {
    id: 'local-a4',
    category: 'myth',
    tag: '术语科普',
    badge: '',
    title: '孤独症、自闭症是同一件事吗？',
    summary: '术语来源与日常使用一次说清',
    cover: '/assets/community/terms.jpg',
    coverMode: 'aspectFill',
    readCount: 2600,
    minutes: 3,
    originalUrl: '',
    sourceName: '本地示例',
    content: '“孤独症”和“自闭症”在中文语境里通常指同一类神经发育差异，前者更多用于医学与政策文件，后者在媒体和日常交流中出现得更多，英文对应 Autism Spectrum Disorder。\n\n不同地区、不同机构的用词习惯会有差别，看到两种说法时不必认为是两种不同的疾病。'
  },
  {
    id: 'local-a5',
    category: 'intervention',
    tag: '家庭支持',
    badge: '',
    title: '家庭互动中的 3 个观察小练习',
    summary: '在游戏和日常里记录孩子的反应',
    cover: '/assets/community/guide.jpg',
    coverMode: 'aspectFill',
    readCount: 1900,
    minutes: 4,
    originalUrl: '',
    sourceName: '本地示例',
    content: '一、叫名字：在孩子专注玩耍时轻声叫 2～3 次，观察是否有抬头、看过来或停顿的反应。\n二、指物：把孩子喜欢的玩具放在稍远处，看他是否会看向玩具再看向你。\n三、模仿：做简单的拍手、挥手动作，观察孩子是否跟随。\n\n每次练习保持轻松，时间不宜过长，把结果按日期记录下来即可，不需要给孩子打分。'
  },
  {
    id: 'local-a6',
    category: 'milestone',
    tag: '发育里程碑',
    badge: '',
    title: '0–3 岁社交沟通的常见观察点',
    summary: '眼神、回应、指物这些细节怎么看',
    cover: '/assets/community/not-introverted.jpg',
    coverMode: 'aspectFill',
    readCount: 1200,
    minutes: 5,
    originalUrl: '',
    sourceName: '本地示例',
    content: '0～1 岁可以留意：是否会被逗笑、是否追视人脸、听到熟悉声音是否有反应。\n1～2 岁可以留意：是否会用手指想要的东西、是否会模仿动作、是否会把东西递给大人分享。\n2～3 岁可以留意：是否会主动发起互动、是否能用简单词语表达需求、是否能理解简单指令。\n\n每个孩子的发展节奏不同，以上仅作日常观察参考，不用于判断或分级。'
  }
]

// 示例动态已全部移除：家长交流只展示云端真实动态（以及本机自己发布的），
// 不再预置虚构的帖子，避免打开页面先闪出一批假内容再被真实数据替换。
const POSTS = []

const account = require('./account.js')

const COLLECT_KEY = 'xingTongCommunityCollected'
const MY_POSTS_KEY = 'xingTongCommunityMyPosts'
const MY_COMMENTS_KEY = 'xingTongCommunityMyComments'
const REPLY_MESSAGES_KEY = 'xingTongCommunityReplyMessages'
const POST_LIKE_KEY = 'xingTongCommunityPostLikes'
const POST_COLLECT_KEY = 'xingTongCommunityPostCollects'
const FOLLOW_KEY = 'xingTongCommunityFollows'
const POST_COMMENTS_KEY = 'xingTongCommunityPostComments'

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

// 同步成功后从本机移除，避免下次进来又当成「未同步」重复上传
function removeMyPost(id) {
  if (!id) return false
  const list = getMyPosts().filter((item) => item && item.id !== id)
  writeArray(storageKey(MY_POSTS_KEY), list)
  return true
}

// ---------- 帖子互动：点赞 / 收藏 / 关注 / 评论 ----------
function toggleInList(key, id) {
  if (!id) return false
  const list = readArray(storageKey(key))
  const index = list.indexOf(id)
  if (index >= 0) {
    list.splice(index, 1)
  } else {
    list.push(id)
  }
  writeArray(storageKey(key), list)
  return index < 0
}

function getPostLikes() {
  return readArray(storageKey(POST_LIKE_KEY))
}

function togglePostLike(id) {
  return toggleInList(POST_LIKE_KEY, id)
}

function getPostCollects() {
  return readArray(storageKey(POST_COLLECT_KEY))
}

function togglePostCollect(id) {
  return toggleInList(POST_COLLECT_KEY, id)
}

function getFollows() {
  return readArray(storageKey(FOLLOW_KEY))
}

function isFollowing(name) {
  return getFollows().indexOf(name) >= 0
}

function toggleFollow(name) {
  return toggleInList(FOLLOW_KEY, name)
}

function getPostCommentsMap() {
  try {
    const value = wx.getStorageSync(storageKey(POST_COMMENTS_KEY))
    return value && typeof value === 'object' ? value : {}
  } catch (e) {
    return {}
  }
}

// 当前账号昵称：发布动态 / 评论都统一用它，避免出现「我」这种占位名
function getCurrentUserName() {
  const user = account.getCurrentAccount()
  return (user && user.nickname) || '我'
}

function addPostComment(postId, content, replyTo) {
  const text = (content || '').trim()
  if (!postId || !text) return null
  const name = getCurrentUserName()
  const target = replyTo || {}
  const comment = {
    id: 'c' + Date.now(),
    name: name,
    initials: name.slice(0, 1),
    time: '刚刚',
    content: text,
    replyToId: target.id || '',
    replyToName: target.name || ''
  }
  const map = getPostCommentsMap()
  map[postId] = (map[postId] || []).concat(comment)
  try {
    wx.setStorageSync(storageKey(POST_COMMENTS_KEY), map)
  } catch (e) {
    // ignore storage failure
  }

  // 同步到「我的评论」，方便在个人中心回看
  const post = getPostById(postId)
  const mine = getMyComments()
  mine.unshift(Object.assign({}, comment, {
    targetId: postId,
    targetName: post ? post.name : '家长'
  }))
  writeArray(storageKey(MY_COMMENTS_KEY), mine)
  return comment
}

// 删除本机保存的评论，并从「我的评论」里同步移除
function removePostComment(postId, commentId) {
  if (!postId || !commentId) return false
  const map = getPostCommentsMap()
  const list = map[postId] || []
  const next = list.filter(function (item) {
    return !item || item.id !== commentId
  })
  map[postId] = next
  try {
    wx.setStorageSync(storageKey(POST_COMMENTS_KEY), map)
  } catch (e) {
    // ignore storage failure
  }
  const mine = getMyComments().filter(function (item) {
    return !item || item.id !== commentId
  })
  writeArray(storageKey(MY_COMMENTS_KEY), mine)
  return next.length !== list.length
}

// 信息流数据：我的动态在前，合并点赞/收藏/关注/新增评论
function getPostList() {
  const likes = getPostLikes()
  const collects = getPostCollects()
  const follows = getFollows()
  const commentsMap = getPostCommentsMap()
  const all = getMyPosts().concat(getPosts())
  return all.map(function (item) {
    const extra = commentsMap[item.id] || []
    const storedLiked = likes.indexOf(item.id) >= 0
    const liked = item.liked || storedLiked
    return Object.assign({}, item, {
      replies: (item.replies || []).concat(extra),
      comments: (item.comments || 0) + extra.length,
      liked: liked,
      likes: (item.likes || 0) + (liked && !item.liked ? 1 : 0),
      collected: collects.indexOf(item.id) >= 0,
      followed: follows.indexOf(item.name) >= 0
    })
  })
}

function getPostById(id) {
  return getPostList().filter(function (item) { return item.id === id })[0] || null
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
  // 不再预置「别人回复你」的示例消息：没有真实回复时保持为空，角标也不会凭空出现
  if (list === '' || list === undefined || list === null) {
    list = []
  }
  if (!Array.isArray(list)) return []
  // 清掉早期版本写入的两条示例回复，旧缓存也不会再伪造未读角标
  return list.filter((item) => item && item.id !== 'm1' && item.id !== 'm2')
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
  getPostList: getPostList,
  getPostById: getPostById,
  getPostLikes: getPostLikes,
  togglePostLike: togglePostLike,
  getPostCollects: getPostCollects,
  togglePostCollect: togglePostCollect,
  isFollowing: isFollowing,
  toggleFollow: toggleFollow,
  addPostComment: addPostComment,
  removePostComment: removePostComment,
  getCurrentUserName: getCurrentUserName,
  getCollectedIds: getCollectedIds,
  toggleCollect: toggleCollect,
  getMyPosts: getMyPosts,
  addMyPost: addMyPost,
  removeMyPost: removeMyPost,
  getMyComments: getMyComments,
  addMyComment: addMyComment,
  getReplyMessages: getReplyMessages,
  getUnreadCount: getUnreadCount,
  markReplyMessagesRead: markReplyMessagesRead,
  addReplyMessage: addReplyMessage,
  goBack: goBack
}
