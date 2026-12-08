const ICONS = require('./icons.js')

Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    name: { type: String, value: '' },
    size: { type: String, value: '32rpx' },
    color: { type: String, value: 'currentColor' }
  },
  data: { styleStr: 'display:none;' },
  observers: {
    'name, size, color': function (name, size, color) {
      const url = ICONS[name]
      if (!url) {
        this.setData({ styleStr: 'display:none;' })
        return
      }
      this.setData({
        styleStr: 'width:' + size + ';height:' + size +
          ';background-color:' + color +
          ';-webkit-mask-image:url("' + url + '");'
      })
    }
  },
  methods: {
    onTap(e) {
      this.triggerEvent('tap', e.detail)
    }
  }
})
