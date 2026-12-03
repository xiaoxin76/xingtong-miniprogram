const data = require('../../../utils/community-data.js')
const api = require('../../../utils/community-api.js')

// 只允许打开公众号文章域名，避免把任意链接交给开放接口
const OFFICIAL_HOSTS = ['mp.weixin.qq.com']

Page({
  data: {
    statusBarHeight: 20,
    article: null,
    collected: false,
    hasOriginal: false
  },

  onLoad(options) {
    const sys = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: sys.statusBarHeight || 20 })

    const id = options.id || ''
    if (!id) {
      wx.showToast({ title: '内容不存在', icon: 'none' })
      return
    }
    this._id = id

    const localArticle = data.getArticleById(id)
    if (localArticle) {
      wx.setNavigationBarTitle({ title: localArticle.tag || '科普详情' })
      this.applyArticle(localArticle, data.getCollectedIds().indexOf(localArticle.id) >= 0)

      // 先用本地内容撑起首屏，再拉云端真实数据
      this.loadFromCloud()
      this.reportRead()
      return
    }

    // 本地没有（例如控制台新导入的文章）：直接取云端，取到再渲染
    wx.showLoading({ title: '加载中', mask: true })
    api.getArticle(id).then((item) => {
      wx.hideLoading()
      if (!item) {
        wx.showToast({ title: '内容不存在', icon: 'none' })
        return
      }
      this.applyArticle(item, data.getCollectedIds().indexOf(item.id) >= 0)
      wx.setNavigationBarTitle({ title: item.tag || '科普详情' })
      this.reportRead()
    }).catch(() => {
      wx.hideLoading()
      wx.showToast({ title: '内容不存在', icon: 'none' })
    })
  },

  applyArticle(raw, collected) {
    if (!raw) return
    const article = data.attachReadText([raw])[0]
    const patch = {
      article: article,
      hasOriginal: !!(article.originalUrl && this.isValidOriginalUrl(article.originalUrl))
    }
    if (typeof collected === 'boolean') patch.collected = collected
    this.setData(patch)
  },

  isValidOriginalUrl(url) {
    if (!url || typeof url !== 'string') return false
    if (!/^https:\/\//i.test(url)) return false
    const lower = url.toLowerCase()
    return OFFICIAL_HOSTS.some((host) => lower.indexOf(host) >= 0)
  },

  loadFromCloud() {
    api.getArticle(this._id).then((item) => {
      if (item) this.applyArticle(item)
    })
  },

  // 进入详情页计一次阅读：同一篇文章同一天只计一次，避免来回进入重复累加
  reportRead() {
    if (!this._id) return
    if (data.hasReadToday(this._id)) return
    data.markReadToday(this._id)
    api.recordRead(this._id).then((item) => {
      if (item) this.applyArticle(item)
    })
  },

  // 阅读公众号原文：只跳转，不计阅读数
  onOpenOriginal() {
    const article = this.data.article
    const url = article && article.originalUrl

    if (!url) {
      wx.showToast({ title: '暂未关联公众号原文', icon: 'none' })
      return
    }
    if (!this.isValidOriginalUrl(url)) {
      wx.showToast({ title: '原文链接无效，请检查是否为公众号文章链接', icon: 'none' })
      return
    }
    if (typeof wx.openOfficialAccountArticle !== 'function') {
      wx.showModal({
        title: '无法打开',
        content: '当前微信版本不支持跳转公众号文章，请升级微信后再试。',
        showCancel: false,
        confirmText: '知道了',
        confirmColor: '#2E6CD4'
      })
      return
    }

    wx.showLoading({ title: '正在打开', mask: true })
    wx.openOfficialAccountArticle({
      url: url,
      success: () => {
        wx.hideLoading()
      },
      fail: (err) => {
        wx.hideLoading()
        const errMsg = (err && err.errMsg) || ''
        if (errMsg.indexOf('cancel') >= 0) return
        wx.showModal({
          title: '打开失败',
          content: '请确认小程序与公众号为同一主体并已在后台关联。也可以复制文章链接后在浏览器打开。',
          confirmText: '复制链接',
          cancelText: '知道了',
          confirmColor: '#2E6CD4',
          success: (res) => {
            if (res.confirm) {
              wx.setClipboardData({
                data: url,
                success: () => wx.showToast({ title: '链接已复制', icon: 'none' })
              })
            }
          }
        })
      }
    })
  },

  onCollect() {
    if (!this.data.article) return
    const collected = data.toggleCollect(this.data.article.id)
    this.setData({ collected: collected })
    wx.showToast({ title: collected ? '已收藏' : '已取消收藏', icon: 'none' })
  },

  onBack() {
    data.goBack()
  }
})
