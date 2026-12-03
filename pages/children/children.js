const app = getApp()

const AVATARS = [
  { color: '#FFD76A', text: '星' },
  { color: '#86B8FF', text: '辰' },
  { color: '#9B8CE8', text: '瞳' },
  { color: '#3FB58C', text: '禾' },
  { color: '#F5A623', text: '阳' },
  { color: '#F28B9B', text: '朵' }
]

Page({
  data: {
    statusBarHeight: 20,
    isMock: true,
    children: [],
    currentId: '',
    showForm: false,
    editingId: '',
    showDate: false,
    avatars: AVATARS,
    form: { nickname: '', gender: '女', birthday: '', avatarColor: '#FFD76A', avatarText: '星' }
  },

  onLoad() {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const children = app.globalData.children.map((c) => Object.assign({}, c, {
      ageText: app.getChildAge(c),
      recordCount: app.getRecords(c.id).length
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
      form: { nickname: '', gender: '女', birthday: '', avatarColor: '#FFD76A', avatarText: '星' }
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
        gender: child.gender || '',
        birthday: child.birthday || '',
        avatarColor: child.avatarColor || '#FFD76A',
        avatarText: child.avatarText || (child.nickname || '星').slice(0, 1)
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

  onGenderTap(e) {
    this.setData({ 'form.gender': e.currentTarget.dataset.value })
  },

  onAvatarTap(e) {
    const { color, text } = e.currentTarget.dataset
    this.setData({ 'form.avatarColor': color, 'form.avatarText': text })
  },

  onDateOpen() {
    this.setData({ showDate: true })
  },

  onDateConfirm(e) {
    this.setData({ 'form.birthday': e.detail.value, showDate: false })
  },

  onDateCancel() {
    this.setData({ showDate: false })
  },

  onSave() {
    const form = this.data.form
    if (!form.nickname.trim()) {
      wx.showToast({ title: '请填写昵称', icon: 'none' })
      return
    }
    const payload = Object.assign({}, form, {
      nickname: form.nickname.trim(),
      avatarText: form.avatarText || form.nickname.trim().slice(0, 1)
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
