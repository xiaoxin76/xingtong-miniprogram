const CATEGORIES = [
  {
    id: 'milestone',
    name: '发育里程碑',
    subtitle: '成长的每一步',
    image: '/assets/community/growth-boy.webp'
  },
  {
    id: 'myth',
    name: '行为误区',
    subtitle: '谣言粉碎机',
    image: '/assets/community/magnifier-boy.webp'
  },
  {
    id: 'expert',
    name: '专家讲堂',
    subtitle: '专业解读',
    image: '/assets/community/reading-boy.webp'
  },
  {
    id: 'intervention',
    name: '家长干预',
    subtitle: '家庭支持',
    image: '/assets/community/parenting-boy.webp'
  }
]

const ARTICLES = [
  {
    id: 'a1',
    category: 'milestone',
    tag: '热门推荐',
    badge: '热门推荐',
    title: '0–3 岁自闭症早期“微小”信号，家长如何识别？',
    summary: '10 个日常细节，帮您打消疑虑',
    cover: '/assets/cards/sticker-record.png',
    coverMode: 'widthFix',
    readCount: '3.2万',
    minutes: 6,
    content: '正文内容待补充。这里先放占位文字，后续直接替换 content 字段即可。'
  },
  {
    id: 'a2',
    category: 'intervention',
    tag: '专家支招',
    badge: '专家支招',
    title: '不理人、不看人？3 个游戏训练眼神对视',
    summary: '10 个日常细节，帮您打消疑虑',
    cover: '/assets/community/living-room.webp',
    coverMode: 'aspectFill',
    readCount: '5万+',
    minutes: 5,
    content: '正文内容待补充。这里先放占位文字，后续直接替换 content 字段即可。'
  },
  {
    id: 'a3',
    category: 'myth',
    tag: '热点辟谣',
    badge: '热点辟谣',
    title: '自闭症是教养不当引起的吗？打破这 3 个谣言',
    summary: '别再自责，科学证据在这里',
    cover: '/assets/community/hugging-boy.webp',
    coverMode: 'widthFix',
    readCount: '2.8万',
    minutes: 4,
    content: '正文内容待补充。这里先放占位文字，后续直接替换 content 字段即可。'
  },
  {
    id: 'a4',
    category: 'expert',
    tag: '专家讲堂',
    badge: '',
    title: '语言发育慢就是“贵人语迟”吗？',
    summary: '分清正常差异和需要关注的信号',
    cover: '/assets/community/reading-boy.webp',
    coverMode: 'widthFix',
    readCount: '1.6万',
    minutes: 5,
    content: '正文内容待补充。这里先放占位文字，后续直接替换 content 字段即可。'
  },
  {
    id: 'a5',
    category: 'milestone',
    tag: '发育里程碑',
    badge: '',
    title: '大运动的几个关键节点，家庭里怎么观察',
    summary: '抬头、翻身、独坐、行走的日常练习',
    cover: '/assets/community/growth-boy.webp',
    coverMode: 'widthFix',
    readCount: '1.1万',
    minutes: 4,
    content: '正文内容待补充。这里先放占位文字，后续直接替换 content 字段即可。'
  },
  {
    id: 'a6',
    category: 'intervention',
    tag: '家长干预',
    badge: '',
    title: '把日常变成练习：亲子互动中的小技巧',
    summary: '从游戏、阅读和家务里找机会',
    cover: '/assets/community/parenting-boy.webp',
    coverMode: 'widthFix',
    readCount: '9800',
    minutes: 3,
    content: '正文内容待补充。这里先放占位文字，后续直接替换 content 字段即可。'
  }
]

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
