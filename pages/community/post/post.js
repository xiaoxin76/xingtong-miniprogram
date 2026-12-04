const data = require('../../../utils/community-data.js')

Page({
  data: {
    statusBarHeight: 20,
    post: null,
    following: false,
    liked: false,
    collected: false,
    likes: 0,
    commentDraft: ''
  },

  onLoad(options) {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this.setData({ statusBarHeight: winInfo.statusBarHeight || 20 })
    this._id = options.id || ''
    if (!this._id) {
      wx.showToast({ title: '内容不存在', icon: 'none' })
      return
    }
    this.refresh()
  },

  onShow() {
    if (this._id) this.refresh()
  },

  refresh() {
    const post = data.getPostById(this._id)
    if (!post) {
      wx.showToast({ title: '内容不存在', icon: 'none' })
      return
    }
    this.setData({
      post: Object.assign({}, post, { media: post.media || [] }),
      following: post.followed,
      liked: post.liked,
      collected: post.collected,
      likes: post.likes
    })
  },

  onFollow() {
    const post = this.data.post
    if (!post) return
    const following = data.toggleFollow(post.name)
    this.setData({ following: following })
    wx.showToast({ title: following ? '已关注' : '已取消关注', icon: 'none' })
  },

  onLike() {
    if (!this._id) return
    data.togglePostLike(this._id)
    this.refresh()
  },

  onCollect() {
    if (!this._id) return
    const collected = data.togglePostCollect(this._id)
    this.setData({ collected: collected })
    wx.showToast({ title: collected ? '已收藏' : '已取消收藏', icon: 'none' })
  },

  onCommentInput(e) {
    this.setData({ commentDraft: e.detail.value })
  },

  onCommentIcon() {
    // 底部输入框聚焦，交给系统键盘处理
    wx.showToast({ title: '在下方输入框评论', icon: 'none' })
  },

  onCommentSubmit() {
    const content = (this.data.commentDraft || '').trim()
    if (!content) {
      wx.showToast({ title: '先写点内容吧', icon: 'none' })
      return
    }
    data.addPostComment(this._id, content)
    this.setData({ commentDraft: '' })
    this.refresh()
    wx.showToast({ title: '评论成功', icon: 'success' })
  },

  onPreviewMedia(e) {
    const post = this.data.post
    const media = (post && post.media) || []
    const index = Number(e.currentTarget.dataset.index) || 0
    const current = media[index]
    if (!current || current.type !== 'image') return
    wx.previewImage({
      current: current.path,
      urls: media.filter((item) => item.type === 'image').map((item) => item.path)
    })
  },

  onBack() {
    data.goBack()
  }
})
