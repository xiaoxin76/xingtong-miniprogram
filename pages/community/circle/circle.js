const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

// 卡片封面配色：按话题标签取色 + emoji，没有配图时用作封面
const TONE_BY_TAG = {
  '睡眠': { tone: 'blue', emoji: '🌙' },
  '户外': { tone: 'mint', emoji: '🌿' },
  '语言': { tone: 'orange', emoji: '🗣' },
  '分享': { tone: 'violet', emoji: '✨' },
  '情绪': { tone: 'violet', emoji: '💗' },
  '喂养': { tone: 'mint', emoji: '🍼' }
}

const FALLBACK_TONES = [
  { tone: 'blue', emoji: '🌙' },
  { tone: 'mint', emoji: '🌿' },
  { tone: 'orange', emoji: '🗣' },
  { tone: 'violet', emoji: '✨' }
]

const COVER_HEIGHTS = [200, 236, 268]

const MAX_IMAGES = 9
const MAX_VIDEO_DURATION = 60

function decorate(post, index) {
  const conf = TONE_BY_TAG[post.tag] || FALLBACK_TONES[index % FALLBACK_TONES.length]
  const text = (post.content || '').replace(/\s+/g, ' ').trim()
  const media = post.media || []
  const first = media[0]
  const hasVideo = !!(first && first.type === 'video')
  let cover = post.cover || ''
  if (!cover && first) {
    cover = hasVideo ? (first.thumb || '') : first.path
  }
  return Object.assign({}, post, {
    tone: conf.tone,
    emoji: conf.emoji,
    coverText: text.slice(0, 26),
    coverH: COVER_HEIGHTS[text.length % COVER_HEIGHTS.length],
    cover: cover,
    media: media,
    hasVideo: hasVideo,
    mediaCount: media.length
  })
}

// 临时文件在会话结束后会失效，发布时尽量转存为本地持久文件；失败则退回临时路径
function saveTempFile(path) {
  return new Promise((resolve) => {
    if (!path) {
      resolve('')
      return
    }
    wx.getFileSystemManager().saveFile({
      tempFilePath: path,
      success: (res) => resolve(res.savedFilePath || path),
      fail: () => resolve(path)
    })
  })
}

function persistMedia(media) {
  return Promise.all(
    (media || []).map((item) => {
      return saveTempFile(item.path).then((path) => {
        if (item.type !== 'video') {
          return Object.assign({}, item, { path: path })
        }
        return saveTempFile(item.thumb).then((thumb) => {
          return Object.assign({}, item, { path: path, thumb: thumb })
        })
      })
    })
  )
}

Page({
  data: {
    statusBarHeight: 20,
    columns: [[], []],
    noteCount: 0,
    composerVisible: false,
    draft: '',
    draftLen: 0,
    media: [],
    // 云端不可用时给出明确提示，避免以为已经同步给别人
    syncState: '',
    syncHint: '',
    // 首次拉云端期间显示「正在加载」，避免先闪一下空白/示例内容
    loading: true
  },

  onLoad() {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this.setData({ statusBarHeight: winInfo.statusBarHeight || 20 })
  },

  onShow() {
    this.refresh()
  },

  // 先只渲染本机自己发的动态，再拉云端覆盖；不再用示例内容占位，避免「假动态闪一下」
  refresh() {
    this.setData({ loading: true })
    this.renderPosts(data.getPostList())
    if (!api.isCloudReady()) {
      this.setData({
        loading: false,
        syncState: 'local',
        syncHint: '云端未连接：云开发未初始化。其他手机暂时看不到你的动态'
      })
      return
    }
    api.listPosts().then((list) => {
      if (!list) {
        this.setData({
          loading: false,
          syncState: 'local',
          syncHint: '云端未连接：' + (api.describeLastError() || '动态只保存在本机') + '。其他手机暂时看不到你的动态'
        })
        return
      }
      const cloudIds = {}
      list.forEach((item) => {
        cloudIds[item.id] = true
      })
      // 本机已发布但还没同步上云的动态，暂时留在这台设备上展示
      const pending = []
      data.getMyPosts().forEach((item) => {
        if (cloudIds[item.id]) return
        // 内容与作者都一致时，说明云端其实已经写入过（只是当时没收到回执），直接清掉本机副本
        const duplicated = list.some((remote) => {
          return remote.name === item.name && String(remote.content || '') === String(item.content || '')
        })
        if (duplicated) {
          data.removeMyPost(item.id)
          return
        }
        pending.push(item)
      })
      const mine = pending.map((item) => Object.assign({}, item, {
        likes: Number(item.likes) || 0,
        comments: Number(item.comments) || 0,
        liked: false,
        replies: item.replies || []
      }))
      this.setData({ loading: false, syncState: '', syncHint: '' })
      this.renderPosts(list.concat(mine))
      // 云端恢复后自动把之前只存在本机的动态补传上去
      if (pending.length) this.syncPending(pending)
    })
  },

  // 诊断：直接看云函数原始返回，区分「没部署 / 环境不对 / 数据库异常」
  onDiagnose() {
    api.ping().then((res) => {
      const ok = !!(res && res.ok && res.data && res.data.pong)
      wx.showModal({
        title: ok ? '云函数可正常调用' : '云函数调用失败',
        content: ok
          ? '云函数已部署，联通正常。\n\n如果列表仍提示未连接，说明是读取动态时报错：' +
            (api.describeLastError() || '未知错误') +
            '\n请检查数据库集合 community_posts 是否创建、云函数日志中的报错。'
          : '原始错误：\n' + ((res && res.error) || '未知') +
            '\n\n常见原因：\n1) community 云函数没部署\n2) 部署到了别的云环境\n3) 未开通云开发',
        showCancel: false,
        confirmText: '知道了'
      })
    })
  },

  // 补传本机动态：成功后从本机移除，避免重复上传
  syncPending(pending) {
    if (this._syncing || !pending.length) return
    this._syncing = true
    let synced = 0
    const next = (index) => {
      if (index >= pending.length) {
        this._syncing = false
        if (synced) {
          wx.showToast({ title: '已同步 ' + synced + ' 条动态', icon: 'none' })
          this.refresh()
        }
        return
      }
      const item = pending[index]
      api.uploadPostMedia(item.media || [])
        .catch(() => null)
        .then((uploaded) => {
          if (!uploaded) return null
          return api.addPost({
            name: item.name,
            initials: item.initials,
            tag: item.tag || '分享',
            content: item.content || '',
            media: uploaded
          })
        })
        .then((res) => {
          if (res && res.id) {
            data.removeMyPost(item.id)
            synced += 1
          }
          next(index + 1)
        })
    }
    next(0)
  },

  renderPosts(list) {
    const decorated = (list || []).map(decorate)
    const columns = [[], []]
    decorated.forEach((item, index) => {
      columns[index % 2].push(item)
    })
    this.setData({ columns: columns, noteCount: decorated.length })
  },

  openComposer() {
    this.setData({ composerVisible: true })
  },

  closeComposer() {
    this.setData({ composerVisible: false })
  },

  noop() {},

  onDraftInput(e) {
    const draft = e.detail.value
    this.setData({ draft: draft, draftLen: draft.length })
  },

  addMedia() {
    const media = this.data.media || []
    if (media.length && media[0].type === 'video') {
      wx.showToast({ title: '视频动态只能发 1 个视频', icon: 'none' })
      return
    }
    if (media.length >= MAX_IMAGES) {
      wx.showToast({ title: '最多选 ' + MAX_IMAGES + ' 张图片', icon: 'none' })
      return
    }
    wx.showActionSheet({
      itemList: ['添加图片', '添加视频'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.chooseImages()
        } else {
          this.chooseVideo()
        }
      }
    })
  },

  chooseImages() {
    const media = this.data.media || []
    const left = MAX_IMAGES - media.length
    if (left <= 0) return
    wx.chooseMedia({
      count: left,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const picked = (res.tempFiles || []).map((file) => ({
          type: 'image',
          path: file.tempFilePath || file.path,
          size: file.size || 0
        }))
        if (!picked.length) return
        this.setData({ media: (this.data.media || []).concat(picked).slice(0, MAX_IMAGES) })
      }
    })
  },

  chooseVideo() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: ['album', 'camera'],
      maxDuration: MAX_VIDEO_DURATION,
      camera: 'back',
      success: (res) => {
        const file = (res.tempFiles || [])[0]
        if (!file) return
        if (file.duration > MAX_VIDEO_DURATION) {
          wx.showToast({ title: '视频请控制在 ' + MAX_VIDEO_DURATION + ' 秒内', icon: 'none' })
          return
        }
        const video = {
          type: 'video',
          path: file.tempFilePath || file.path,
          thumb: file.thumbTempFilePath || '',
          duration: file.duration || 0,
          size: file.size || 0
        }
        this.setData({ media: [video] })
      }
    })
  },

  previewMedia(e) {
    const index = Number(e.currentTarget.dataset.index) || 0
    const media = this.data.media || []
    const current = media[index]
    if (!current) return
    if (wx.previewMedia) {
      wx.previewMedia({
        current: index,
        sources: media.map((item) => ({
          url: item.path,
          type: item.type,
          poster: item.thumb || ''
        }))
      })
      return
    }
    if (current.type === 'image') {
      wx.previewImage({
        current: current.path,
        urls: media.filter((item) => item.type === 'image').map((item) => item.path)
      })
    }
  },

  onMediaRemove(e) {
    const index = Number(e.currentTarget.dataset.index)
    const media = (this.data.media || []).slice()
    if (!media[index]) return
    media.splice(index, 1)
    this.setData({ media: media })
  },

  onPublish() {
    const content = (this.data.draft || '').trim()
    const media = this.data.media || []
    if (!content && !media.length) {
      wx.showToast({ title: '先写点内容或选张图片吧', icon: 'none' })
      return
    }
    if (this._publishing) return
    this._publishing = true
    wx.showLoading({ title: '发布中', mask: true })
    persistMedia(media)
      .then((saved) => this.publishPost(content, saved))
      .then((mode) => {
        this._publishing = false
        wx.hideLoading()
        this.setData({ draft: '', draftLen: 0, media: [], composerVisible: false }, () => {
          this.refresh()
        })
        if (mode === 'cloud') {
          wx.showToast({ title: '已发布', icon: 'success' })
          return
        }
        // 只存本机时明确说明原因，避免误以为别人已经能看到
        wx.showModal({
          title: '这条动态只保存在本机',
          content: (api.describeLastError() || '云端暂不可用') +
            '。其他手机看不到，云端恢复后进入本页会自动补传。',
          showCancel: false,
          confirmText: '知道了'
        })
      })
      .catch(() => {
        this._publishing = false
        wx.hideLoading()
        wx.showToast({ title: '发布失败，请重试', icon: 'none' })
      })
  },

  // 云端优先：图片/视频先传到云存储，再写库，换了手机才看得到
  publishPost(content, saved) {
    const name = data.getCurrentUserName()
    return api.uploadPostMedia(saved)
      .catch(() => null)
      .then((uploaded) => {
        if (!uploaded) return 'local'
        return api.addPost({
          name: name,
          initials: name.slice(0, 1),
          tag: '分享',
          content: content,
          media: uploaded
        }).then((res) => (res && res.id ? 'cloud' : 'local'))
      })
      .then((mode) => {
        if (mode === 'local') this.saveLocalPost(content, saved)
        return mode
      })
  },

  // 云开发未就绪时的兜底：只存本机，界面上会提示「已发布到本机」
  saveLocalPost(content, saved) {
    const first = saved[0]
    const name = data.getCurrentUserName()
    data.addMyPost({
      id: 'p' + Date.now(),
      name: name,
      initials: name.slice(0, 1),
      tag: '分享',
      time: '刚刚',
      content: content,
      media: saved,
      cover: first ? (first.type === 'video' ? (first.thumb || '') : first.path) : '',
      likes: 0,
      comments: 0,
      liked: false,
      replies: []
    })
  },

  onLikeTap(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    // 先做即时反馈，再以云端结果为准（同一条动态在任何手机上点赞数都一致）
    const patch = (list) => {
      return (list || []).map((item) => {
        if (item.id !== id) return item
        return Object.assign({}, item, {
          liked: !item.liked,
          likes: Math.max(0, Number(item.likes || 0) + (item.liked ? -1 : 1))
        })
      })
    }
    this.setData({ columns: [patch(this.data.columns[0]), patch(this.data.columns[1])] })
    api.togglePostLike(id).then((res) => {
      if (res) {
        this.refresh()
        return
      }
      // 云端不可用：退回本机记录，至少自己这台设备上状态是对的
      data.togglePostLike(id)
      this.refresh()
    })
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.navigateTo({ url: '/pages/community/post/post?id=' + id })
  },

  onBack() {
    data.goBack()
  }
})
