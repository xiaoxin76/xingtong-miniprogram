// 图片资源统一入口：全部走云存储，包内不再保留这些大图（体积已从 1.5MB 降到 ~46KB）
// fileID 格式：cloud://<环境ID>.<存储桶>/<路径>
// frame-record.png 例外：4 个页面用 CSS background 引用，cloud:// 不支持，仍留在包内
const CLOUD_FILES = {
  stickerRecord: 'cloud://cloud1-d7g67qqum81c4e350.636c-cloud1-d7g67qqum81c4e350-1549177123/cards/sticker-record.png',
  stickerTask: 'cloud://cloud1-d7g67qqum81c4e350.636c-cloud1-d7g67qqum81c4e350-1549177123/cards/sticker-task.png',
  stickerStats: 'cloud://cloud1-d7g67qqum81c4e350.636c-cloud1-d7g67qqum81c4e350-1549177123/cards/sticker-stats.png',
  frameStats: 'cloud://cloud1-d7g67qqum81c4e350.636c-cloud1-d7g67qqum81c4e350-1549177123/cards/frame-stats.png',
  frameWide: 'cloud://cloud1-d7g67qqum81c4e350.636c-cloud1-d7g67qqum81c4e350-1549177123/cards/frame-wide.png',
  starBubble: 'cloud://cloud1-d7g67qqum81c4e350.636c-cloud1-d7g67qqum81c4e350-1549177123/cards/ip-star-bubble.png'
}

function getAsset(key) {
  return CLOUD_FILES[key] || ''
}

// 页面 data 里用一份快照，WXML 直接 {{assets.xxx}} 取值
function getAssetMap() {
  const map = {}
  Object.keys(CLOUD_FILES).forEach(function (key) {
    map[key] = getAsset(key)
  })
  return map
}

module.exports = {
  CLOUD_FILES: CLOUD_FILES,
  getAsset: getAsset,
  getAssetMap: getAssetMap
}
