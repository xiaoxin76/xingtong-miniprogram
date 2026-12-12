const app = getApp()

// 默认头像直接用首页那三张插画（写在本文件，避免模块缓存导致取不到）
const AVATARS = [
  { key: 'run', image: '/assets/cards/sticker-record.jpg' },
  { key: 'focus', image: '/assets/cards/sticker-task.jpg' },
  { key: 'chart', image: '/assets/cards/sticker-stats.jpg' }
]

// 头像取值：自己上传的优先，其次按 key 取默认图
function avatarImageOf(child) {
  if (child && child.avatarUrl) return child.avatarUrl
  const key = child && child.avatarKey
  for (let i = 0; i < AVATARS.length; i++) {
    if (AVATARS[i].key === key) return AVATARS[i].image
  }
  return AVATARS[0].image
}

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    children: [],
    currentId: '',
    showForm: false,
    editingId: '',
    today: '',
    birthStart: '',
    avatars: AVATARS,
    // callNames：家长平时怎么喊孩子（小名/昵称，逗号分隔），供 S01 呼名反应自动识别用
    form: { nickname: '', callNames: '', gender: '女', birthday: '', avatarKey: 'run', avatarUrl: '' }
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    const now = new Date()
    const pad = (n) => (n < 10 ? '0' + n : '' + n)
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    // 出生日期范围：往前 12 年以内、不晚于今天
    const birthStart = `${now.getFullYear() - 12}-01-01`
    this.setData({ statusBarHeight: sys.statusBarHeight || 20, today, birthStart })
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const children = app.globalData.children.map((c) => Object.assign({}, c, {
      ageText: app.getChildAge(c),
      recordCount: app.getRecords(c.id).length,
      avatarImage: avatarImageOf(c)
    }))
    this.setData({
      children,
      currentId: app.globalData.currentChildId,
      isMock: app.isMock()
    })
  },

  onAdd() {
    this.setData({
      showForm: true,
      editingId: '',
      form: { nickname: '', callNames: '', gender: '女', birthday: '', avatarKey: AVATARS[0].key, avatarUrl: '' }
    })
  },

  onEdit(e) {
    const child = app.globalData.children.find((c) => c.id === e.currentTarget.dataset.id)
    if (!child) return
    this.setData({
      showForm: true,
      editingId: child.id,
      form: {
        nickname: child.nickname,
        callNames: child.callNames || '',
        gender: child.gender || '',
        birthday: child.birthday || '',
        avatarKey: child.avatarKey || AVATARS[0].key,
        avatarUrl: child.avatarUrl || ''
      }
    })
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id
    const child = app.globalData.children.find((c) => c.id === id)
    wx.showModal({
      title: '删除儿童档案',
      content: `确认删除「${child ? child.nickname : ''}」及其全部记录？该操作不可恢复。`,
      confirmColor: '#F26161',
      success: (res) => {
        if (!res.confirm) return
        app.deleteChild(id)
        this.refresh()
        wx.showToast({ title: '已删除', icon: 'success' })
      }
    })
  },

  onSwitch(e) {
    const id = e.currentTarget.dataset.id
    app.switchChild(id)
    this.refresh()
    wx.showToast({ title: '已设为当前档案', icon: 'success' })
  },

  onNicknameChange(e) {
    this.setData({ 'form.nickname': e.detail.value })
  },

  onCallNamesChange(e) {
    this.setData({ 'form.callNames': e.detail.value })
  },

  onGenderTap(e) {
    this.setData({ 'form.gender': e.currentTarget.dataset.value })
  },

  onAvatarTap(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return
    // 选默认头像时清掉之前上传的图，避免两张同时高亮
    this.setData({ 'form.avatarKey': key, 'form.avatarUrl': '' })
  },

  // 自己上传头像：临时路径会被系统清理，必须 saveFile 持久化
  onUploadAvatar() {
    const persist = (tempFilePath) => {
      wx.saveFile({
        tempFilePath: tempFilePath,
        success: (res) => this.setData({ 'form.avatarUrl': res.savedFilePath }),
        fail: () => this.setData({ 'form.avatarUrl': tempFilePath })
      })
    }
    if (wx.chooseMedia) {
      wx.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sizeType: ['compressed'],
        sourceType: ['album', 'camera'],
        success: (res) => {
          const file = res.tempFiles && res.tempFiles[0]
          if (file && file.tempFilePath) persist(file.tempFilePath)
        }
      })
      return
    }
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      success: (res) => {
        if (res.tempFilePaths && res.tempFilePaths[0]) persist(res.tempFilePaths[0])
      }
    })
  },

  onBirthdayChange(e) {
    this.setData({ 'form.birthday': e.detail.value })
  },

  onSave() {
    const form = this.data.form
    if (!form.nickname.trim()) {
      wx.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }
    const payload = Object.assign({}, form, {
      nickname: form.nickname.trim(),
      callNames: (form.callNames || '').trim(),
      avatarKey: form.avatarKey || AVATARS[0].key,
      avatarUrl: form.avatarUrl || ''
    })
    if (this.data.editingId) app.updateChild(this.data.editingId, payload)
    else app.addChild(payload)
    this.setData({ showForm: false })
    this.refresh()
    wx.showToast({ title: '保存成功', icon: 'success' })
  },

  onCancelForm() {
    this.setData({ showForm: false })
  },

  onBack() {
    wx.navigateBack()
  },

  noop() {}
})
