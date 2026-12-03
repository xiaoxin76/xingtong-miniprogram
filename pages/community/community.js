const app = getApp()

const ARTICLES = [
  {
    id: 'a1',
    tag: '语言',
    title: '12–18 个月词汇发展指南',
    summary: '从"第一个词"到词语爆发期，说说语言里程碑的常见表现。',
    minutes: 4,
    views: 1286,
    glyph: '✎',
    tone: 'blue'
  },
  {
    id: 'a2',
    tag: '睡眠',
    title: '夜醒变多了？可能是睡眠倒退期',
    summary: '4 个月、8 个月、18 个月的睡眠波动，为什么会发生、怎么陪伴。',
    minutes: 5,
    views: 2031,
    glyph: '☾',
    tone: 'purple'
  },
  {
    id: 'a3',
    tag: '喂养',
    title: '挑食期怎么保证营养均衡',
    summary: '不追喂、不强迫，用分餐制和固定餐次帮孩子建立进食节奏。',
    minutes: 3,
    views: 1642,
    glyph: '❋',
    tone: 'orange'
  },
  {
    id: 'a4',
    tag: '情绪',
    title: '分离焦虑，是安全依恋的信号',
    summary: '读懂哭闹背后的依恋需求，用短分离练习逐步建立安全感。',
    minutes: 4,
    views: 987,
    glyph: '♡',
    tone: 'mint'
  },
  {
    id: 'a5',
    tag: '发育',
    title: '大运动的四个关键节点',
    summary: '抬头、翻身、独坐、行走，家庭里可以做的日常小练习。',
    minutes: 6,
    views: 2450,
    glyph: '▲',
    tone: 'blue'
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
    liked: false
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
    liked: false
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
    liked: false
  }
]

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    tab: 'knowledge',
    category: '全部',
    categories: ['全部', '发育', '睡眠', '喂养', '语言', '情绪'],
    articleList: ARTICLES,
    posts: POSTS,
    draft: '',
    draftLen: 0
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
    if (app && typeof app.isMock === 'function') {
      this.setData({ isMock: app.isMock() })
    }
  },

  onTabTap(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.tab) return
    this.setData({ tab })
  },

  onCategoryTap(e) {
    const category = e.currentTarget.dataset.value
    const articleList =
      category === '全部'
        ? ARTICLES
        : ARTICLES.filter((item) => item.tag === category)
    this.setData({ category, articleList })
  },

  onArticleTap(e) {
    const id = e.currentTarget.dataset.id
    const article = ARTICLES.filter((item) => item.id === id)[0]
    if (!article) return
    wx.showModal({
      title: article.title,
      content: article.summary + '\n\n完整科普内容正在整理中。',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#1E5DB8'
    })
  },

  onDraftInput(e) {
    const draft = e.detail.value
    this.setData({ draft, draftLen: draft.length })
  },

  onPublish() {
    const content = (this.data.draft || '').trim()
    if (!content) {
      wx.showToast({ title: '先写点内容吧', icon: 'none' })
      return
    }
    const post = {
      id: 'p' + Date.now(),
      name: '我',
      initials: '我',
      tag: '分享',
      time: '刚刚',
      content,
      likes: 0,
      comments: 0,
      liked: false
    }
    this.setData({ posts: [post].concat(this.data.posts), draft: '', draftLen: 0 })
    wx.showToast({ title: '已发布', icon: 'success' })
  },

  onLikeTap(e) {
    const id = e.currentTarget.dataset.id
    const posts = this.data.posts.map((item) => {
      if (item.id !== id) return item
      const liked = !item.liked
      return Object.assign({}, item, {
        liked,
        likes: Math.max(0, item.likes + (liked ? 1 : -1))
      })
    })
    this.setData({ posts })
  },

  onCommentTap(e) {
    const id = e.currentTarget.dataset.id
    const post = this.data.posts.filter((item) => item.id === id)[0]
    if (!post) return
    wx.showModal({
      title: post.name + ' 的分享',
      content: post.content,
      showCancel: false,
      confirmText: '关闭',
      confirmColor: '#1E5DB8'
    })
  }
})
