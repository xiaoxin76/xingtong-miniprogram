// 上下文文本构建（纯函数，不依赖 wx-server-sdk，便于本地单元测试）
//
// 设计原则：
// 1) 只描述「资料里有什么」，不做任何推断；
// 2) 严格区分三种数据状态：
//      已观察到 = 有明确记录且记录为 OBSERVED
//      未观察到 = 有明确观察过程，但本次结果为未观察到
//      未记录   = 完全没有相关数据，不能判断
// 3) 类别、场景没出现不等于"未观察到"，一律按「未记录」表述。

const RANGE_TEXT = {
  day: '今天（1 天）',
  week: '最近 7 天',
  month: '最近 30 天',
  year: '最近 1 年',
  all: '全部时间'
}

function rangeText(range) {
  return RANGE_TEXT[range] || '最近 7 天'
}

function categoryText(stats) {
  const list = Array.isArray(stats.byCategory) ? stats.byCategory : []
  const covered = list.filter((item) => item.count > 0)
  const empty = list.filter((item) => !item.count)
  const parts = []
  if (covered.length) {
    parts.push('有记录：' + covered.map((item) => item.name + ' ' + item.count + ' 条').join('，'))
  } else {
    parts.push('四类都还没有记录')
  }
  if (empty.length) {
    parts.push('未记录：' + empty.map((item) => item.name).join('、'))
  }
  return parts.join('；')
}

/**
 * @param {Object} options
 * @param {Object|null} options.stats 统计汇总
 * @param {Array} options.records 记录明细（已脱敏）
 * @param {boolean} options.contextStripped 未授权
 * @param {boolean} options.contextFailed 无法确认归属
 * @returns {string}
 */
function buildContextText(options) {
  const opts = options || {}
  const lines = []

  if (opts.contextFailed) {
    lines.push('本轮无法确认记录归属，未提供任何记录数据。禁止描述任何具体记录。')
    return lines.join('\n')
  }
  if (opts.contextStripped) {
    lines.push('家长未授权使用行为记录，本轮没有记录数据。禁止描述任何具体记录。')
    return lines.join('\n')
  }

  const stats = opts.stats
  if (!stats) {
    lines.push('当前没有可用的记录概况。只能做一般性说明，不得声称看过记录。')
    return lines.join('\n')
  }

  lines.push('时间范围（口径）：' + rangeText(stats.range))

  if (!stats.total) {
    lines.push('记录条数：0 条')
    lines.push('状态：所选范围内没有任何记录（未记录）。')
    lines.push('说明：未记录只表示这部分暂时没有数据、无法判断，不代表这些行为不存在；不要推测原因，也不要建议家长"多加训练"。')
    return lines.join('\n')
  }

  const observed = Number(stats.observedCount) || 0
  const unobserved = Math.max(0, Number(stats.total) - observed)

  lines.push('记录条数：' + stats.total + ' 条' +
    (stats.totalCount && stats.totalCount !== stats.total ? '（合计 ' + stats.totalCount + ' 次行为）' : ''))
  lines.push('已观察到：' + observed + ' 条；未观察到：' + unobserved + ' 条')
  if (unobserved > 0) {
    lines.push('注意：未观察到表示家长观察了但那次没有出现，不等于孩子不会。')
  }
  lines.push('类别分布：' + categoryText(stats))
  lines.push('覆盖天数：' + (stats.activeDays || 0) + ' 天')
  if (stats.lastRecordText) lines.push('最近一次记录：' + stats.lastRecordText)
  if (!stats.sampleEnough) {
    lines.push('样本较少：共 ' + stats.total + ' 条、覆盖 ' + (stats.activeDays || 0) + ' 天，只能做日常观察参考，不得做趋势推断。')
  }

  if (opts.records && opts.records.length) {
    lines.push('')
    lines.push('最近记录明细（仅客观事实，按时间倒序，未列出的行为都属于「未记录」）：')
    opts.records.forEach((item, index) => {
      lines.push(
        (index + 1) + '. ' + (item.date || '近期') + (item.time ? ' ' + item.time : '') + '｜' +
        (item.category || '未分类') + '｜' + (item.indicatorName || '未命名行为') +
        (item.scene ? '｜' + item.scene : '') +
        (item.count ? '｜' + item.count + ' 次' : '') +
        (item.duration ? '｜' + item.duration + ' 分钟' : '') +
        (item.status ? '｜' + item.status : '')
      )
      if (item.note) lines.push('   观察描述：' + item.note)
    })
    lines.push('引用记录时要说明日期、时间与具体行为；不要只报数量，也不要编造未列出的记录。')
  }

  return lines.join('\n')
}

module.exports = {
  RANGE_TEXT: RANGE_TEXT,
  rangeText: rangeText,
  buildContextText: buildContextText
}
