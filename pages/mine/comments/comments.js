const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

Page({
  data: {
    statusBarHeight: 20,
    loading: true,
    posts: [],
    comments: []
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    // 先展示本机数据（云端未就绪时发的帖子、本机评论），再从云端补齐
    this.setData({
      posts: data.getMyPosts(),
      comments: data.getMyComments()
    })
    this.loadCloud()
  },

  // 发布成功写入云端的动态不会存进本机缓存（circle.js 只在云端失败时才 addMyPost），
  // 所以这里按作者名从云端再取一次，与本机未同步的帖子合并去重。
  loadCloud() {
    const myName = data.getCurrentUserName()

    api.listPosts().then((list) => {
      if (!list) {
        this.setData({ loading: false })
        return
      }
      const local = data.getMyPosts()
      const localIds = {}
      const localContents = {}
      local.forEach((item) => {
        if (!item) return
        localIds[item.id] = true
        localContents[String(item.content || '')] = true
      })

      const cloudMine = list.filter((item) => {
        // mine 由云函数按 openid 标记；旧版云函数没有该字段时退回昵称比对
        if (!item) return false
        if (item.mine !== true && item.name !== myName) return false
        if (localIds[item.id]) return false
        // 已上云但本机副本还没清掉的，按内容去重，避免出现两条一样的
        return !localContents[String(item.content || '')]
      })

      this.setData({ loading: false, posts: local.concat(cloudMine) })
    })

    // 我回复了谁：云端按 openid 取自己发过的评论，换手机也看得到
    api.listMyComments().then((list) => {
      if (!list) return
      this.setData({ comments: this.mergeComments(data.getMyComments(), list) })
    })
  },

  // 本机评论优先，云端评论按 id / 内容补进来
  mergeComments(localList, cloudList) {
    const ids = {}
    const contents = {}
    ;(localList || []).forEach((item) => {
      if (!item) return
      if (item.id) ids[item.id] = true
      contents[String(item.content || '')] = true
    })
    const extra = (cloudList || []).filter((item) => {
      if (!item) return false
      if (item.id && ids[item.id]) return false
      return !contents[String(item.content || '')]
    })
    return (localList || []).concat(extra)
  },

  onGoCircleTap() {
    wx.switchTab({ url: '/pages/community/community' })
  },

  onBack() {
    data.goBack()
  }
})
