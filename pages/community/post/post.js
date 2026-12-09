const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

Page({
  data: {
    statusBarHeight: 20,
    post: null,
    following: false,
    liked: false,
    collected: false,
    likes: 0,
    commentDraft: '',
    // 正在回复的评论：{ id, name }，为 null 表示直接评论帖子
    replyTo: null,
    inputFocus: false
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

  // 云端优先：别人的动态与评论在所有手机上都是同一份；云端不可用时回落本机内容
  refresh() {
    const local = data.getPostById(this._id)
    if (local) this.renderPost(local)
    api.getPost(this._id).then((remote) => {
      if (remote) {
        this.renderPost(remote)
        return
      }
      if (!local) wx.showToast({ title: '内容不存在', icon: 'none' })
    })
  },

  renderPost(post) {
    const id = post.id || this._id
    const myName = data.getCurrentUserName()
    this.setData({
      post: Object.assign({}, post, {
        id: id,
        media: post.media || [],
        // mine=true 的评论才允许长按删除；本机评论按昵称判断
        replies: (post.replies || []).map((item) => Object.assign({}, item, {
          mine: typeof item.mine === 'boolean' ? item.mine : item.name === myName
        }))
      }),
      following: data.isFollowing(post.name),
      liked: post.liked === true,
      collected: data.getPostCollects().indexOf(id) >= 0,
      likes: Number(post.likes) || 0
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
    const liked = this.data.liked
    this.setData({
      liked: !liked,
      likes: Math.max(0, Number(this.data.likes || 0) + (liked ? -1 : 1))
    })
    api.togglePostLike(this._id).then((res) => {
      if (res) {
        this.refresh()
        return
      }
      // 云端不可用：退回本机点赞记录
      data.togglePostLike(this._id)
      this.refresh()
    })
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
    this.setData({ inputFocus: true })
  },

  // 点某条评论：直接在输入框里回复这个人
  onReplyComment(e) {
    // 刚长按弹过删除确认时，不要顺带聚焦到「回复」
    if (Date.now() - (this._longPressAt || 0) < 600) return
    const { id, name } = e.currentTarget.dataset
    if (!name) return
    this.setData({
      replyTo: { id: id || '', name: name },
      inputFocus: true
    })
  },

  onCancelReply() {
    this.setData({ replyTo: null, inputFocus: false })
  },

  // 长按自己的评论：确认后删除（云端校验 openid，只能删自己的）
  onCommentLongPress(e) {
    this._longPressAt = Date.now()
    const dataset = e.currentTarget.dataset
    const id = dataset.id
    const mine = dataset.mine === true || dataset.mine === 'true'
    if (!id || !mine) return
    wx.showModal({
      title: '删除这条评论',
      content: '删除后其他家长也看不到这条评论了，确定删除吗？',
      confirmText: '删除',
      confirmColor: '#D9534F',
      success: (res) => {
        if (!res.confirm) return
        wx.showLoading({ title: '删除中', mask: true })
        api.deleteComment({ postId: this._id, commentId: id }).then((result) => {
          wx.hideLoading()
          // 云端不可用 / 本机评论：直接删本地副本
          if (!result || !result.deleted) {
            data.removePostComment(this._id, id)
            if (result && result.error && result.error.indexOf('自己') >= 0) {
              wx.showToast({ title: result.error, icon: 'none' })
              return
            }
          }
          this.refresh()
          wx.showToast({ title: '已删除', icon: 'none' })
        })
      }
    })
  },

  onCommentSubmit() {
    const content = (this.data.commentDraft || '').trim()
    if (!content) {
      wx.showToast({ title: '先写点内容吧', icon: 'none' })
      return
    }
    if (this._commenting) return
    this._commenting = true
    const replyTo = this.data.replyTo
    const name = data.getCurrentUserName()
    api.addComment({
      postId: this._id,
      content: content,
      name: name,
      initials: name.slice(0, 1),
      replyToId: replyTo ? replyTo.id : '',
      replyToName: replyTo ? replyTo.name : ''
    }).then((res) => {
      // 云端未就绪时至少在自己手机上留下这条评论
      if (!res) data.addPostComment(this._id, content, replyTo)
      this._commenting = false
      this.setData({ commentDraft: '', replyTo: null, inputFocus: false })
      this.refresh()
      wx.showToast({ title: '评论成功', icon: 'success' })
    })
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
