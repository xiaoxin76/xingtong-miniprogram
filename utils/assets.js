// 图片资源统一入口
// 说明：云开发不可用（控制台报 cloud init error: Failed to fetch）时 cloud:// 图片会全部空白，
// 因此这里统一改用包内本地图，保证离线 / 未登录云开发时界面依然完整。
// 图片均已压缩：单张 10~40KB，全部资源合计约 320KB。
// 包内素材一律 PNG / JPG：微信小程序 <image> 对本地 webp 支持不稳定（iOS 真机常见整张空白），
// 预览（Chromium 内核）能显示，真机打不开，所以不能再用本地 webp。
const ASSETS = {
  // 首页主视觉：由 220×240 原图双三次放大 + 轻锐化到 440×480（原 webp 仅 110×120，撑到 481rpx 会糊）
  heroBubble: '/assets/assistant/ip-star-bubble-hd.png',
  stickerRecord: '/assets/cards/sticker-record.jpg',
  stickerTask: '/assets/cards/sticker-task.jpg',
  stickerStats: '/assets/cards/sticker-stats.jpg',
  starBubble: '/assets/assistant/ip-star-bubble.png'
}

// 兼容旧调用名（部分页面历史上引用 CLOUD_FILES）
const CLOUD_FILES = ASSETS

// 儿童档案默认头像：沿用首页三张插画，家长也可以自己上传替换
const CHILD_AVATARS = [
  { key: 'run', image: '/assets/cards/sticker-record.jpg' },
  { key: 'focus', image: '/assets/cards/sticker-task.jpg' },
  { key: 'chart', image: '/assets/cards/sticker-stats.jpg' }
]

function getChildAvatar(child) {
  if (child && child.avatarUrl) return child.avatarUrl
  const key = child && child.avatarKey
  for (let i = 0; i < CHILD_AVATARS.length; i++) {
    if (CHILD_AVATARS[i].key === key) return CHILD_AVATARS[i].image
  }
  return CHILD_AVATARS[0].image
}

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
  getAssetMap: getAssetMap,
  CHILD_AVATARS: CHILD_AVATARS,
  getChildAvatar: getChildAvatar
}
