const app = getApp()
const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    posts: [],
    draft: '',
    draftLen: 0,
    replyingTo: '',
    replyDraft: '',
    isMock: true
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({
      statusBarHeight: sys.statusBarHeight || 20,
      posts: data.getPosts(),
      isMock: app && typeof app.isMock === 'function' ? app.isMock() : true
    })
  },

  onDraftInput(e) {
    const draft = e.detail.value
    this.setData({ draft: draft, draftLen: draft.length })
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
      content: content,
      likes: 0,
      comments: 0,
      liked: false,
      replies: []
    }
    data.addMyPost(post)
    this.setData({ posts: [post].concat(this.data.posts), draft: '', draftLen: 0 })
    wx.showToast({ title: '已发布', icon: 'success' })
  },

  onLikeTap(e) {
    const id = e.currentTarget.dataset.id
    const posts = this.data.posts.map((item) => {
      if (item.id !== id) return item
      const liked = !item.liked
      return Object.assign({}, item, {
        liked: liked,
        likes: Math.max(0, item.likes + (liked ? 1 : -1))
      })
    })
    this.setData({ posts: posts })
  },

  onCommentTap(e) {
    const post = this.data.posts.filter((item) => item.id === e.currentTarget.dataset.id)[0]
    if (!post) return
    wx.showModal({
      title: post.name + ' 的分享',
      content: post.content,
      showCancel: false,
      confirmText: '关闭',
      confirmColor: '#1E5DB8'
    })
  },

  onReplyTap(e) {
    this.setData({
      replyingTo: e.currentTarget.dataset.id,
      replyDraft: ''
    })
  },

  onReplyInput(e) {
    this.setData({ replyDraft: e.detail.value })
  },

  onCancelReply() {
    this.setData({ replyingTo: '', replyDraft: '' })
  },

  onSubmitReply() {
    const content = (this.data.replyDraft || '').trim()
    const id = this.data.replyingTo
    if (!content) {
      wx.showToast({ title: '先写点回复吧', icon: 'none' })
      return
    }
    const target = this.data.posts.filter((item) => item.id === id)[0]
    const reply = {
      id: 'r' + Date.now(),
      name: '我',
      initials: '我',
      time: '刚刚',
      targetId: id,
      targetName: target ? target.name : '家长',
      content: content
    }
    const posts = this.data.posts.map((item) => {
      if (item.id !== id) return item
      return Object.assign({}, item, {
        replies: (item.replies || []).concat(reply),
        comments: (item.comments || 0) + 1
      })
    })
    data.addMyComment(reply)
    this.setData({ posts: posts, replyingTo: '', replyDraft: '' })
    wx.showToast({ title: '回复成功', icon: 'success' })
  },

  onBack() {
    data.goBack()
  }
})
