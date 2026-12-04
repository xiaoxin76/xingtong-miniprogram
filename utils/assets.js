// 图片资源统一入口
// 说明：云开发不可用（控制台报 cloud init error: Failed to fetch）时 cloud:// 图片会全部空白，
// 因此这里统一改用包内本地图，保证离线 / 未登录云开发时界面依然完整。
// 图片均已压缩：单张 10~40KB，全部资源合计约 320KB。
const ASSETS = {
  stickerRecord: '/assets/cards/sticker-record.png',
  stickerTask: '/assets/cards/sticker-task.png',
  stickerStats: '/assets/cards/sticker-stats.png',
  frameStats: '/assets/cards/frame-stats.png',
  frameWide: '/assets/cards/frame-wide.png',
  starBubble: '/assets/ip-star-bubble.png'
}

// 兼容旧调用名（部分页面历史上引用 CLOUD_FILES）
const CLOUD_FILES = ASSETS

function getAsset(key) {
  return ASSETS[key] || ''
}

// 页面 data 里用一份快照，WXML 直接 {{assets.xxx}} 取值
function getAssetMap() {
  const map = {}
  Object.keys(ASSETS).forEach(function (key) {
    map[key] = getAsset(key)
  })
  return map
}

module.exports = {
  CLOUD_FILES: CLOUD_FILES,
  getAsset: getAsset,
  getAssetMap: getAssetMap
}
