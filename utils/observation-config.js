// 与 utils/scale-config.js（16—72 月龄 21+5 方案）保持唯一数据源同步
const scaleConfig = require('./scale-config.js')

const MODULES = scaleConfig.DIMENSIONS.map((d) => ({
  id: d.id,
  code: d.code,
  name: d.name,
  short: d.short,
  totalItems: d.totalItems,
  minValid: d.minValid
}))

const INDICATORS = scaleConfig.CORE_ITEMS.map((item) => ({
  id: item.id,
  moduleId: item.dimensionId,
  title: item.title,
  description: item.question,
  method: item.validObserve,
  age: '16—72 月龄',
  mode: item.mode,
  type: item.type,
  anchors: item.anchors,
  pendingNote: item.pendingNote,
  subField: item.subField || null
}))

const STATUSES = [
  { key: 'SCORE_0', score: 0, label: '0 档（通常可见 / 未见明显影响）', count: 1 },
  { key: 'SCORE_1', score: 1, label: '1 档（表现不稳定 / 需支持）', count: 1 },
  { key: 'SCORE_2', score: 2, label: '2 档（较少出现 / 明显妨碍活动）', count: 1 },
  { key: 'NA_OPPORTUNITY', score: null, label: 'NA① 无机会或机会不足', count: 0 },
  { key: 'NA_INAPPLICABLE', score: null, label: 'NA② 年龄、语言或任务条件不适用', count: 0 },
  { key: 'NA_UNCERTAIN', score: null, label: 'NA③ 有机会但无法判断', count: 0 }
]

module.exports = { MODULES, INDICATORS, STATUSES }