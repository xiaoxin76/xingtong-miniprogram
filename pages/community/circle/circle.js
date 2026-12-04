const data = require('../../../utils/community-data.js')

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
    media: []
  },

  onLoad() {
    const winInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this.setData({ statusBarHeight: winInfo.statusBarHeight || 20 })
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const list = data.getPostList().map(decorate)
    const columns = [[], []]
    list.forEach((item, index) => {
      columns[index % 2].push(item)
    })
    this.setData({ columns: columns, noteCount: list.length })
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
      .then((saved) => {
        const first = saved[0]
        const post = {
          id: 'p' + Date.now(),
          name: '我',
          initials: '我',
          tag: '分享',
          time: '刚刚',
          content: content,
          media: saved,
          cover: first ? (first.type === 'video' ? (first.thumb || '') : first.path) : '',
          likes: 0,
          comments: 0,
          liked: false,
          replies: []
        }
        data.addMyPost(post)
        this._publishing = false
        wx.hideLoading()
        this.setData({ draft: '', draftLen: 0, media: [], composerVisible: false }, () => {
          this.refresh()
        })
        wx.showToast({ title: '已发布', icon: 'success' })
      })
      .catch(() => {
        this._publishing = false
        wx.hideLoading()
        wx.showToast({ title: '发布失败，请重试', icon: 'none' })
      })
  },

  onLikeTap(e) {
    const id = e.currentTarget.dataset.id
    data.togglePostLike(id)
    this.refresh()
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
