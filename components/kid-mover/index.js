Component({
  properties: {
    kidKey: {
      type: String,
      value: ''
    },
    src: {
      type: String,
      value: ''
    },
    x: {
      type: Number,
      value: 0
    },
    y: {
      type: Number,
      value: 0
    },
    size: {
      type: Number,
      value: 170
    },
    active: {
      type: Boolean,
      value: false
    },
    resetToken: {
      type: Number,
      value: 0
    },
    editable: {
      type: Boolean,
      value: false
    }
  },

  data: {
    innerX: 0,
    innerY: 0
  },

  observers: {
    'x, y, resetToken': function (x, y) {
      this.setData({ innerX: x, innerY: y })
    }
  },

  methods: {
    onChange(e) {
      if (!this.properties.editable) return
      this.triggerEvent('change', {
        key: this.properties.kidKey,
        x: e.detail.x,
        y: e.detail.y
      })
    },

    onTap() {
      if (!this.properties.editable) return
      this.triggerEvent('select', { key: this.properties.kidKey })
    },

    onLongTap() {
      if (!this.properties.editable) return
      this.triggerEvent('longtap', { key: this.properties.kidKey })
    }
  }
})
