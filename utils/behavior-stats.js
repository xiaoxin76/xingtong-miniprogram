// 统一行为统计与规则化解读模块（对齐 16—72 月龄 21+5 行为观察方案）
//
// 核心约束：
// 1）三维度（7 / 5 / 9 题）分别汇总，绝不相加形成总分；
// 2）三类 NA（NA①无机会 / NA②不适用 / NA③无法判断）与未填写均排除在有效题分母之外，绝不当作 0 分；
// 3）按 80% 有效题覆盖率（6/7、4/5、8/9）判定是否可展示维度概览，不足显示「信息不足」；
// 4）辅助信息（A01–A05）独立呈现，不进入维度分分母；
// 5）面向家长端绝不输出孤独症风险等级、诊断结论、患病概率或截断分。

const behaviorData = require('./behavior-data.js')
const communityData = require('./community-data.js')
const scaleConfig = require('./scale-config.js')

const MODULES = scaleConfig.DIMENSIONS.map((d) => ({
  id: d.id,
  code: d.code,
  name: d.name,
  short: d.short,
  subtitle: d.subtitle,
  totalItems: d.totalItems,
  minValid: d.minValid,
  color: d.color,
  icon: d.icon
}))

const CATEGORY_GUIDE = {
  D1: {
    id: 'D1',
    name: '社会互动与共同注意',
    watch: '呼名反应、主动互动、共同注意、轮替与情感分享（共 7 题）',
    examples: [
      '安静状态下轻声叫名字，看孩子是否转头、应声或暂停手中活动。',
      '指向远处有趣物品时，观察孩子是否顺着指向看过去，或看到喜欢的东西主动分享给你。'
    ]
  },
  D2: {
    id: 'D2',
    name: '沟通信号与社交游戏',
    watch: '手势理解、沟通信号配合、假装游戏、同伴兴趣与动作模仿（共 5 题）',
    examples: [
      '只做熟悉招手手势（不叠加口语提示），观察孩子是否理解并回应。',
      '表达需求时，记录孩子是否会配合看人、表情或动作，不以有无口语单独判定。'
    ]
  },
  D3: {
    id: 'D3',
    name: '重复行为、适应与感觉反应',
    watch: '重复动作/玩法/话语、小变化适应、常规转换、物品依恋、兴趣与感觉反应（共 9 题）',
    examples: [
      '出现重复摇晃、排玩具或小变化时，重点记录是否妨碍当下活动及提示后能否继续。',
      '感觉回避与感觉寻求分开记录；若缺少可评语言，R03 重复话语选择 NA②。'
    ]
  }
}

const GUIDE_REMINDER = '请结合近一个月的自然日常表现如实填写；无机会、条件不适用或无法判断时直接选对应 NA，不要当作正常或困难。'
const DATA_DISCLAIMER = '以上仅为家长日常观察记录的客观整理，三维度不合并总分，不代表发育水平，也不构成任何风险分级或医学诊断。'

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function toKey(value) {
  return behaviorData.toDateKey(value)
}

function startOfWeek(date) {
  const d = behaviorData.startOfDay(date)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return d
}

function startOfMonth(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(1)
  return d
}

function getModule(id) {
  const mapped = scaleConfig.mapDimensionId(id)
  return MODULES.filter((item) => item.id === mapped)[0] || null
}

function getCategoryGuide(id) {
  const mapped = scaleConfig.mapDimensionId(id)
  return CATEGORY_GUIDE[mapped] || null
}

function formatRelativeTime(value) {
  const time = behaviorData.parseTime(value)
  if (isNaN(time)) return ''
  const target = new Date(time)
  const now = new Date()
  const todayKey = toKey(now)
  const targetKey = toKey(target)
  const timeText = pad(target.getHours()) + ':' + pad(target.getMinutes())
  if (targetKey === todayKey) return '今天 ' + timeText
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (targetKey === toKey(yesterday)) return '昨天 ' + timeText
  const diffDays = Math.floor((behaviorData.startOfDay(now) - behaviorData.startOfDay(target)) / 86400000)
  if (diffDays > 1 && diffDays < 30) return diffDays + ' 天前'
  return (target.getMonth() + 1) + '月' + target.getDate() + '日'
}

function buildDailySeries(records, days) {
  const countMap = {}
  ;(records || []).forEach((record) => {
    const key = toKey(record.occurredAt)
    if (!key) return
    countMap[key] = (countMap[key] || 0) + 1
  })
  const out = []
  const base = behaviorData.startOfDay(new Date())
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base)
    d.setDate(base.getDate() - i)
    const key = toKey(d)
    out.push({ key: key, label: (d.getMonth() + 1) + '/' + d.getDate(), count: countMap[key] || 0 })
  }
  return out
}

function buildWeeklySeries(records, weeks) {
  const countMap = {}
  ;(records || []).forEach((record) => {
    const key = toKey(startOfWeek(record.occurredAt))
    if (!key) return
    countMap[key] = (countMap[key] || 0) + 1
  })
  const out = []
  const thisWeek = startOfWeek(new Date())
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(thisWeek)
    d.setDate(thisWeek.getDate() - i * 7)
    const key = toKey(d)
    out.push({ key: key, label: (d.getMonth() + 1) + '/' + d.getDate(), count: countMap[key] || 0 })
  }
  return out
}

function buildMonthlySeries(records, months) {
  const countMap = {}
  ;(records || []).forEach((record) => {
    const d = new Date(behaviorData.parseTime(record.occurredAt))
    if (isNaN(d.getTime())) return
    const key = d.getFullYear() + '-' + pad(d.getMonth() + 1)
    countMap[key] = (countMap[key] || 0) + 1
  })
  const out = []
  const now = new Date()
  for (let i = months - 1; i >= 0; i--) {
    const d = startOfMonth(new Date(now.getFullYear(), now.getMonth() - i, 1))
    const key = d.getFullYear() + '-' + pad(d.getMonth() + 1)
    out.push({ key: key, label: (d.getMonth() + 1) + '月', count: countMap[key] || 0 })
  }
  return out
}

function computeStreak(records) {
  const keySet = {}
  ;(records || []).forEach((record) => {
    const key = toKey(record.occurredAt)
    if (key) keySet[key] = true
  })
  const keys = Object.keys(keySet).sort().reverse()
  if (!keys.length) return { days: 0, available: false, text: '暂无记录' }
  const today = behaviorData.startOfDay(new Date())
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const latestKey = keys[0]
  if (latestKey !== toKey(today) && latestKey !== toKey(yesterday)) {
    return { days: 0, available: false, text: '最近两天没有记录' }
  }
  let days = 1
  const cursor = new Date(behaviorData.parseTime(latestKey))
  cursor.setDate(cursor.getDate() - 1)
  while (keySet[toKey(cursor)]) {
    days++
    cursor.setDate(cursor.getDate() - 1)
  }
  if (days < 2) return { days: days, available: false, text: '记录天数不足' }
  return { days: days, available: true, text: '连续 ' + days + ' 天' }
}

function buildWeekCompare(records) {
  const now = new Date()
  const thisWeekStart = startOfWeek(now)
  const lastWeekStart = new Date(thisWeekStart)
  lastWeekStart.setDate(lastWeekStart.getDate() - 7)
  let thisWeek = 0
  let lastWeek = 0
  ;(records || []).forEach((record) => {
    const t = behaviorData.parseTime(record.occurredAt)
    if (isNaN(t)) return
    if (t >= thisWeekStart.getTime()) thisWeek++
    else if (t >= lastWeekStart.getTime()) lastWeek++
  })
  let text = ''
  if (lastWeek > 0) {
    const diff = thisWeek - lastWeek
    if (diff > 0) text = '本周记录条数比上周多了 ' + diff + ' 条，保持自然日常观察即可。'
    else if (diff < 0) text = '本周记录条数比上周少了 ' + Math.abs(diff) + ' 条，按自己的节奏记录即可。'
    else text = '本周记录条数与上周持平。'
  }
  return {
    thisWeek: thisWeek,
    lastWeek: lastWeek,
    diff: thisWeek - lastWeek,
    available: lastWeek > 0,
    text: text
  }
}

// 按 21+5 量表聚合最新一次有效作答，计算三维覆盖率（80% 门槛）、0/1/2/NA 分布与独立辅助信息
function buildScaleSnapshot(records, options) {
  const opts = options || {}
  const sorted = behaviorData.mergeRecords(records || [])
  const latestByItem = {}
  const versionSet = {}

  sorted.forEach((rec) => {
    const itemId = String(rec.indicatorId || '').toUpperCase()
    const def = scaleConfig.getItem(itemId)
    if (!def) return
    // 核心题只采纳带 0/1/2 档或明确 NA 的记录，避免「单次偶发不定档」覆盖已有量表定档
    if (def.dimensionId !== 'AUX' && rec.score === null && !rec.naCode) return
    if (!latestByItem[itemId]) {
      latestByItem[itemId] = rec
      if (rec.scaleVersion) versionSet[rec.scaleVersion] = true
    }
  })

  const dimensions = scaleConfig.DIMENSIONS.map((dim) => {
    const items = scaleConfig.getCoreItemsByDimension(dim.id)
    let validCount = 0
    let score0 = 0
    let score1 = 0
    let score2 = 0
    let naOpportunity = 0
    let naInapplicable = 0
    let naUncertain = 0
    let missingCount = 0
    const scores = []
    const attentionItems = []

    items.forEach((def) => {
      const rec = latestByItem[def.id]
      if (!rec) {
        missingCount += 1
        return
      }
      if (rec.score === 0 || rec.score === 1 || rec.score === 2) {
        validCount += 1
        scores.push(rec.score)
        if (rec.score === 0) score0 += 1
        else if (rec.score === 1) score1 += 1
        else score2 += 1

        if (rec.score >= 1) {
          attentionItems.push({
            id: def.id,
            title: def.title,
            score: rec.score,
            anchorText: def.anchors[rec.score] || '',
            subFieldNote: rec.subFieldNote || '',
            timeText: formatRelativeTime(rec.occurredAt)
          })
        }
      } else if (rec.naCode === 'NA_OPPORTUNITY') {
        naOpportunity += 1
      } else if (rec.naCode === 'NA_INAPPLICABLE') {
        naInapplicable += 1
      } else if (rec.naCode === 'NA_UNCERTAIN') {
        naUncertain += 1
      } else {
        missingCount += 1
      }
    })

    const naTotal = naOpportunity + naInapplicable + naUncertain
    const coverage = Math.round((validCount / dim.totalItems) * 100)
    const sufficient = validCount >= dim.minValid

    // 缺失原因可读解释
    const missingParts = []
    if (naOpportunity > 0) missingParts.push('无机会 ' + naOpportunity + ' 题')
    if (naInapplicable > 0) missingParts.push('不适用 ' + naInapplicable + ' 题')
    if (naUncertain > 0) missingParts.push('无法判断 ' + naUncertain + ' 题')
    if (missingCount > 0) missingParts.push('未填写 ' + missingCount + ' 题')

    // 仅在显式开启研究模式且覆盖率达标时计算描述分，默认不展示给家长端
    const researchScore = opts.includeResearchScore
      ? scaleConfig.computeResearchDomainScore(dim.id, scores)
      : null

    return {
      id: dim.id,
      code: dim.code,
      name: dim.name,
      short: dim.short,
      subtitle: dim.subtitle,
      color: dim.color,
      totalItems: dim.totalItems,
      minValid: dim.minValid,
      validCount: validCount,
      coverage: coverage,
      sufficient: sufficient,
      statusText: sufficient ? '有效覆盖达标' : '信息不足（需至少 ' + dim.minValid + '/' + dim.totalItems + ' 题有效）',
      score0: score0,
      score1: score1,
      score2: score2,
      naTotal: naTotal,
      naOpportunity: naOpportunity,
      naInapplicable: naInapplicable,
      naUncertain: naUncertain,
      missingCount: missingCount,
      missingSummary: missingParts.length ? missingParts.join(' · ') : '本维度全部题目均已有效作答',
      attentionItems: attentionItems,
      researchScore: researchScore
    }
  })

  // 辅助信息（A01–A05，独立呈现，不进入维度分分母）
  const auxList = scaleConfig.AUX_ITEMS.map((def) => {
    const rec = latestByItem[def.id]
    const filled = !!(rec && (rec.auxStatus || rec.note || rec.auxMeta || (rec.auxContexts && rec.auxContexts.length)))
    const isAlert = filled && (
      (def.id === 'A03' && rec.auxStatus && rec.auxStatus.indexOf('未发生') < 0) ||
      (def.id === 'A04' && rec.auxStatus && rec.auxStatus.indexOf('未见') < 0) ||
      (def.id === 'A05' && rec.auxStatus === '异常')
    )
    return {
      id: def.id,
      title: def.title,
      filled: filled,
      isAlert: isAlert,
      status: rec ? (rec.auxStatus || '') : '',
      contexts: rec && rec.auxContexts ? rec.auxContexts.join('、') : '',
      meta: rec ? (rec.auxMeta || '') : '',
      note: rec ? (rec.note || '') : '',
      timeText: rec ? formatRelativeTime(rec.occurredAt) : ''
    }
  })

  const versions = Object.keys(versionSet)
  const answeredCoreCount = dimensions.reduce((s, d) => s + d.validCount + d.naTotal, 0)
  const validCoreCount = dimensions.reduce((s, d) => s + d.validCount, 0)

  return {
    version: versions[0] || scaleConfig.SCALE_VERSION,
    versionChanged: versions.length > 1,
    versionNote: versions.length > 1 ? '包含不同量表版本记录，跨次比较需注意版本口径差异。' : '',
    totalCoreItems: 21,
    answeredCoreCount: answeredCoreCount,
    validCoreCount: validCoreCount,
    hasScaleRecords: answeredCoreCount > 0 || auxList.some((a) => a.filled),
    dimensions: dimensions,
    auxList: auxList,
    filledAuxCount: auxList.filter((a) => a.filled).length
  }
}

function buildStats(records, options) {
  const opts = options || {}
  const range = opts.range || 'month'
  const rangeCfg = behaviorData.getRangeConfig(range)
  const list = (records || []).map((record) => behaviorData.normalizeRecord(record) || record)
  const allRecords = opts.allRecords || list

  // 辅助信息不计入核心三维条数统计
  const coreRecords = list.filter((r) => r.dimensionId !== 'AUX')
  const total = coreRecords.length
  const totalCount = coreRecords.reduce((sum, record) => sum + (Number(record.count) || 1), 0)

  const counts = {}
  MODULES.forEach((m) => { counts[m.id] = 0 })
  let validScoreOrObserved = 0
  let naCount = 0
  const daySet = {}

  coreRecords.forEach((record) => {
    const id = record.dimensionId
    if (counts[id] !== undefined) counts[id]++
    if (record.naCode) {
      naCount++
    } else if (record.score !== null || record.status === 'OBSERVED') {
      validScoreOrObserved++
    }
    const key = toKey(record.occurredAt)
    if (key) daySet[key] = true
  })

  const byCategory = MODULES.map((m) => {
    const count = counts[m.id]
    const percent = total > 0 ? Math.round((count / total) * 100) : 0
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      short: m.short,
      color: m.color,
      count: count,
      percent: percent,
      percentText: percent + '%'
    }
  })

  const coveredCategories = byCategory.filter((item) => item.count > 0).length
  const sortedCategories = byCategory.slice().sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count
    return a.id.localeCompare(b.id)
  })
  const topCategory = sortedCategories[0] && sortedCategories[0].count > 0 ? sortedCategories[0] : null

  const activeDays = Object.keys(daySet).length
  const sortedAll = behaviorData.mergeRecords(allRecords)
  const lastRecord = sortedAll[0] || null
  const streak = computeStreak(sortedAll)
  const sampleEnough = total >= 5 && activeDays >= 2
  const sampleNote = sampleEnough
    ? ''
    : '当前样本较少（共 ' + total + ' 条记录，覆盖 ' + activeDays + ' 天），暂不做趋势推断。'

  const scaleSnapshot = buildScaleSnapshot(list, { includeResearchScore: opts.includeResearchScore })

  return {
    range: rangeCfg.key,
    rangeLabel: rangeCfg.label,
    rangeText: rangeCfg.text,
    days: rangeCfg.days,
    total: total,
    totalCount: totalCount,
    observedCount: validScoreOrObserved,
    naCount: naCount,
    observedRate: total > 0 ? Math.round((validScoreOrObserved / total) * 100) : 0,
    byCategory: byCategory,
    coveredCategories: coveredCategories,
    topCategory: topCategory,
    activeDays: activeDays,
    daily: buildDailySeries(allRecords, 7),
    weekly: buildWeeklySeries(allRecords, 8),
    monthly: buildMonthlySeries(allRecords, 6),
    lastRecordAt: lastRecord ? lastRecord.occurredAt : '',
    lastRecordText: lastRecord ? formatRelativeTime(lastRecord.occurredAt) : '',
    lastRecordName: lastRecord ? lastRecord.indicatorName : '',
    streak: streak,
    sampleEnough: sampleEnough,
    sampleNote: sampleNote,
    compare: buildWeekCompare(allRecords),
    scale: scaleSnapshot,
    hasData: total > 0 || scaleSnapshot.hasScaleRecords
  }
}

function buildSummary(stats) {
  if (!stats || !stats.hasData) {
    const lines = [
      (stats && stats.rangeText ? stats.rangeText : '当前') +
      '还没有行为观察记录。完成日常观察或按维度填写后，这里会按真实记录客观整理，不做任何推测或分级。'
    ]
    return { sampleEnough: false, lines: lines, text: lines.join('\n') }
  }

  const lines = []
  const filled = stats.byCategory.filter((item) => item.count > 0)
  const catText = filled.map((item) => item.name + ' ' + item.count + ' 条').join('，')

  let first = stats.range === 'day'
    ? '今天共记录了 ' + stats.total + ' 条核心维度观察'
    : stats.rangeText + '，共记录了 ' + stats.total + ' 条核心维度观察'
  if (catText) first += '，其中' + catText
  first += '。'
  lines.push(first)

  // 量表覆盖度说明（分别汇报三维，绝不相加总分）
  if (stats.scale && stats.scale.hasScaleRecords) {
    const covParts = stats.scale.dimensions.map((d) =>
      d.short + '有效 ' + d.validCount + '/' + d.totalItems + ' 题（' + (d.sufficient ? '已达 80% 门槛' : '信息不足') + '）'
    )
    lines.push('量表有效覆盖情况（三维度分别统计，不合并总分）：' + covParts.join('；') + '。')
    if (stats.naCount > 0) {
      lines.push('共有 ' + stats.naCount + ' 条记录选为 NA（无机会/不适用/无法判断），已从有效题数中排除，未当作正常或困难处理。')
    }
  }

  if (stats.lastRecordText) {
    lines.push('最近一次记录：' + stats.lastRecordText + '。')
  }

  if (!stats.sampleEnough) {
    lines.push(stats.sampleNote)
  }

  lines.push(DATA_DISCLAIMER)
  return {
    sampleEnough: stats.sampleEnough,
    lines: lines,
    text: lines.join('\n')
  }
}

function inferFocusCategory(records) {
  const list = (records || []).filter((r) => r.dimensionId && r.dimensionId !== 'AUX')
  if (!list.length) return ''
  const counts = {}
  list.forEach((record) => {
    const dim = scaleConfig.mapDimensionId(record.dimensionId, record.indicatorId)
    if (!dim || dim === 'AUX') return
    counts[dim] = (counts[dim] || 0) + 1
  })
  const sorted = behaviorData.mergeRecords(list)
  let best = ''
  let bestCount = 0
  Object.keys(counts).forEach((id) => {
    if (counts[id] > bestCount) {
      best = id
      bestCount = counts[id]
    }
  })
  const latestDim = sorted[0] ? scaleConfig.mapDimensionId(sorted[0].dimensionId, sorted[0].indicatorId) : ''
  if (latestDim && counts[latestDim] === bestCount) {
    best = latestDim
  }
  return best
}

const ARTICLE_KEYWORDS = {
  D1: ['社交', '共同注意', '呼名', '互动', '情感', '分享'],
  D2: ['手势', '沟通', '假装', '游戏', '同伴', '模仿', '表达'],
  D3: ['重复', '感觉', '常规', '变化', '兴趣', '刻板', '误区']
}

function recommendArticles(categoryId, limit) {
  const mapped = scaleConfig.mapDimensionId(categoryId) || 'D1'
  const articles = communityData.getArticles()
  const keywords = ARTICLE_KEYWORDS[mapped] || []
  const scored = articles.map((article, index) => {
    const text = [article.title, article.summary, article.tag].join(' ')
    let score = 100 - index
    keywords.forEach((word) => {
      if (text.indexOf(word) >= 0) score += 20
    })
    return { article: article, score: score }
  })
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit || 3).map((item) => ({
    id: item.article.id,
    title: item.article.title,
    summary: item.article.summary,
    tag: item.article.tag || '',
    url: '/pages/community/detail/detail?id=' + item.article.id
  }))
}

/* ---------------- 助手面板内容（按页面生成） ---------------- */

function emptyCard(title, subtitle) {
  return {
    title: title,
    subtitle: subtitle || '',
    rows: [],
    categories: [],
    links: [],
    notes: [],
    notice: '',
    actions: [],
    tip: ''
  }
}

function buildSceneContent(scene, options) {
  const opts = options || {}
  const stats = opts.stats
  const state = opts.state || 'ready'

  if (state === 'unauthorized') {
    const card = emptyCard('还没有可用的儿童档案', '先创建或选择一个儿童档案')
    card.rows = [{ label: '数据状态', value: '未授权', strong: true }]
    card.notice = '星瞳只读取当前账号下已授权儿童的数据，不会跨儿童混用。'
    card.actions = [{ label: '打开儿童档案', url: '/pages/children/children' }]
    card.tip = '先建立儿童档案吧'
    return card
  }

  const total = stats ? stats.total : 0
  const filled = stats ? stats.byCategory.filter((item) => item.count > 0) : []

  if (scene === 'index') {
    const card = emptyCard('今日观察概况', stats ? stats.rangeText : '今天')
    card.rows = [
      { label: '今日记录', value: total + ' 条', strong: true },
      { label: '最近一次', value: stats && stats.lastRecordText ? stats.lastRecordText : '暂无记录' },
      { label: '记录最多', value: stats && stats.topCategory ? stats.topCategory.short + ' ' + stats.topCategory.count + ' 条' : '暂无' },
      { label: '连续记录', value: stats && stats.streak.available ? stats.streak.days + ' 天' : '数据不足' }
    ]
    card.categories = filled
    card.notice = '请在自然日常情境下观察记录；无机会或无法判断时直接选对应 NA 即可。'
    card.actions = [
      { label: '去记录', url: '/pages/records/records', tab: true, primary: true },
      { label: '查看详细数据', url: '/pages/history/history' }
    ]
    card.tip = total > 0 ? '今天已记录 ' + total + ' 条，继续保持自然观察' : '今天还没有记录，从一次观察开始吧'
    return card
  }

  if (scene === 'records') {
    const guide = getCategoryGuide(opts.categoryId)
    const current = guide && stats ? stats.byCategory.filter((item) => item.id === guide.id)[0] : null
    const card = emptyCard(
      guide ? guide.name + ' · 观察提示' : '三维观察填写提示',
      (stats ? stats.rangeText : '近一个月') + (guide && current ? ' · 本维度 ' + current.count + ' 条' : '')
    )
    card.rows = guide && current
      ? [
        { label: '本维度记录', value: current.count + ' 条', strong: true },
        { label: '观察重点', value: guide.watch }
      ]
      : [
        { label: '核心结构', value: '3 维度（7+5+9 题）', strong: true },
        { label: '覆盖维度', value: (stats ? stats.coveredCategories : 0) + '/3' },
        { label: '辅助信息', value: '5 项独立记录（不计分）' }
      ]
    card.notes = guide
      ? ['观察示例 1：' + guide.examples[0], '观察示例 2：' + guide.examples[1], GUIDE_REMINDER]
      : ['按近一个月的真实日常表现填写；遇到无机会、年龄/语言不适用或无法判断时，请选择对应 NA 选项。']
    card.categories = filled
    card.notice = '本量表适用于 16—72 月龄儿童日常观察整理，不输出风险分级或医学结论。'
    card.actions = [
      { label: '查看数据分析', url: '/pages/stats/stats', tab: true, primary: true },
      { label: '历史记录', url: '/pages/history/history' }
    ]
    card.tip = guide ? guide.name + '观察要点已准备好' : '按近一个月表现选择对应维度开始记录'
    return card
  }

  if (scene === 'community') {
    const focusId = opts.categoryId || (stats && stats.topCategory ? stats.topCategory.id : '')
    const focus = getModule(focusId)
    const articles = recommendArticles(focusId || 'D1', 3)
    const card = emptyCard(
      focus ? '围绕「' + focus.name + '」的科普推荐' : '科普内容推荐',
      focus ? '结合近期记录较多的维度挑选' : '先按主题浏览，也可以从记录开始'
    )
    card.rows = [
      { label: '关注维度', value: focus ? focus.name : '暂未确定', strong: true },
      { label: '相关文章', value: articles.length + ' 篇' }
    ]
    card.links = articles.map((item) => ({ label: item.title, sub: item.summary, url: item.url }))
    card.notice = '科普内容仅作参考，不能替代儿科医生或专业人员的评估。'
    card.actions = [{ label: '进入科普圈', url: '/pages/community/community', tab: true }]
    card.tip = focus ? '看看' + focus.short + '相关的科普' : '一起看看今天的科普内容'
    return card
  }

  if (scene === 'tasks') {
    const card = emptyCard('观察任务与记录', stats ? stats.rangeLabel : '近一个月')
    card.rows = [
      { label: '本期记录', value: total + ' 条', strong: true },
      { label: '最近一次', value: stats && stats.lastRecordText ? stats.lastRecordText : '暂无记录' }
    ]
    card.categories = filled
    card.notice = '不需要为了完成次数刻意追问；孩子不愿参与或出现不适时请立刻中止。'
    card.actions = [
      { label: '去记录', url: '/pages/records/records', tab: true, primary: true },
      { label: '查看详细数据', url: '/pages/history/history' }
    ]
    card.tip = '在自然亲子互动中轻松记录吧'
    return card
  }

  if (scene === 'stats') {
    const summary = buildSummary(stats)
    const scale = stats && stats.scale
    const card = emptyCard('本期观察整理', (stats ? stats.rangeLabel : '近一个月') + ' · ' + total + ' 条记录')
    card.rows = [
      { label: '核心记录', value: total + ' 条', strong: true },
      { label: '有效题覆盖', value: scale ? scale.validCoreCount + '/21 题' : '0/21 题' },
      { label: '排除 NA 项', value: (stats ? stats.naCount : 0) + ' 条（不计作 0 分）' },
      { label: '辅助信息', value: scale ? scale.filledAuxCount + '/5 项' : '0/5 项' }
    ]
    card.notes = summary.lines
    card.categories = filled
    card.notice = DATA_DISCLAIMER
    card.actions = [
      { label: '查看历史记录', url: '/pages/history/history', primary: true },
      { label: '去补充记录', url: '/pages/records/records', tab: true }
    ]
    card.tip = total > 0 ? '三维度已分别整理，点击查看覆盖说明' : '记录还不多，先完成一次观察吧'
    return card
  }

  const card = emptyCard('我的数据与授权', '仅展示当前账号下的数据')
  const child = opts.child
  card.rows = [
    { label: '当前儿童', value: child && child.nickname ? child.nickname : '未选择档案', strong: true },
    { label: '年龄', value: opts.ageText || '未填写' },
    { label: '累计记录', value: (opts.allTotal || 0) + ' 条' },
    { label: '授权范围', value: '仅当前账号已授权儿童' }
  ]
  card.notes = [
    '记录优先保存在本机，可按需同步到云账号；不同儿童严格隔离，不混用数据。',
    '星瞳仅用于 16—72 月龄儿童日常观察整理，不输出风险等级或诊断结论。'
  ]
  card.notice = DATA_DISCLAIMER
  card.actions = [
    { label: '儿童档案', url: '/pages/children/children', primary: true },
    { label: '历史记录', url: '/pages/history/history' },
    { label: '隐私说明', act: 'privacy' }
  ]
  card.tip = '有什么需要我帮忙的吗？'
  return card
}

function buildPromptSummary(stats) {
  if (!stats || !stats.hasData) {
    const label = stats && stats.rangeLabel ? stats.rangeLabel : '所选时间范围'
    return label + '内没有任何记录（未记录）。未记录或 NA 只表示信息不足，不代表表现正常或存在困难。'
  }
  const covered = stats.byCategory.filter((item) => item.count > 0)
  const cats = covered.map((item) => item.name + ' ' + item.count + ' 条').join('，')
  let text = '时间范围：' + stats.rangeLabel + '；核心维度记录 ' + stats.total + ' 条'
  if (cats) text += '（' + cats + '）'
  if (stats.scale && stats.scale.hasScaleRecords) {
    const cov = stats.scale.dimensions.map((d) =>
      d.short + '有效 ' + d.validCount + '/' + d.totalItems + (d.sufficient ? '（达标）' : '（信息不足）')
    ).join('，')
    text += '；量表覆盖：' + cov
  }
  text += '；覆盖 ' + stats.activeDays + ' 天；NA 排除 ' + (stats.naCount || 0) + ' 条'
  text += '；三维度不合并总分，不做医学诊断或风险分级。'
  return text
}

module.exports = {
  MODULES: MODULES,
  CATEGORY_GUIDE: CATEGORY_GUIDE,
  DATA_DISCLAIMER: DATA_DISCLAIMER,
  getModule: getModule,
  getCategoryGuide: getCategoryGuide,
  formatRelativeTime: formatRelativeTime,
  buildScaleSnapshot: buildScaleSnapshot,
  buildStats: buildStats,
  buildSummary: buildSummary,
  buildWeekCompare: buildWeekCompare,
  computeStreak: computeStreak,
  inferFocusCategory: inferFocusCategory,
  recommendArticles: recommendArticles,
  buildSceneContent: buildSceneContent,
  buildPromptSummary: buildPromptSummary
}