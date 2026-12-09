// 第二阶段：统一行为统计与规则化解读模块
//
// 口径约定（全模块唯一口径，页面与助手都从这里取数，避免各页面各写一套）：
// - 记录条数：一条记录算 1（即使记录里填写了出现次数）；
// - 行为次数：记录中 count 字段之和，只在明确写「次行为」时使用；
// - 记录占比：某类记录条数 / 该时间范围内记录总条数；
// - 观察到占比：结果为 OBSERVED 的条数 / 该时间范围内记录总条数；
// - 趋势推断：仅当样本 ≥ 5 条且覆盖 ≥ 2 个自然日时才给出趋势描述。
//
// 本模块不接入大语言模型，全部文案由真实统计数字套用固定模板生成，
// 不使用「风险 / 疑似 / 诊断 / 发育水平」等判断性表述。

const behaviorData = require('./behavior-data.js')
const communityData = require('./community-data.js')

const MODULES = [
  { id: '01', name: '社会情感互动', short: '社会情感', color: '#2E6CD4' },
  { id: '02', name: '非语言沟通', short: '非语言', color: '#5C93E8' },
  { id: '03', name: '社交关系与互动', short: '社交关系', color: '#8FBBF3' },
  { id: '04', name: '重复行为与感觉反应', short: '重复与感觉', color: '#F5A623' }
]

const CATEGORY_GUIDE = {
  '01': {
    id: '01',
    name: '社会情感互动',
    watch: '共同注意、呼名反应、情绪分享与模仿',
    examples: [
      '指向窗外的小鸟，看孩子是否会跟着看，再回看你。',
      '把孩子画的作品举起来，观察他是否会主动拿给你看。',
      '在孩子专心玩耍时轻声叫一次名字，记录他是否转头或回应。'
    ]
  },
  '02': {
    id: '02',
    name: '非语言沟通',
    watch: '目光接触、面部表情、手势与语言配合',
    examples: [
      '说话时观察孩子是否会自然看向你的脸。',
      '用手指向远处的玩具，看孩子是否理解这个手势。',
      '打招呼或告别时，观察孩子是否会挥手回应。'
    ]
  },
  '03': {
    id: '03',
    name: '社交关系与互动',
    watch: '主动发起、社交应答、轮流与合作游戏',
    examples: [
      '把球递给孩子，观察他是否会把球递回来。',
      '和同伴一起搭积木，记录轮流与等待的表现。',
      '在孩子旁边玩一个新玩具，看他是否会靠近或加入。'
    ]
  },
  '04': {
    id: '04',
    name: '重复行为与感觉反应',
    watch: '重复动作、固定玩法、感觉反应与兴趣范围',
    examples: [
      '记录孩子反复转动车轮或排列玩具的时长与场景。',
      '睡前流程发生变化时，记录孩子的反应和恢复过程。',
      '遇到吸尘器、吹风机等声音时，记录孩子的实际表现。'
    ]
  }
}

const GUIDE_REMINDER = '按实际情况记录，不必为了完成任务刻意引导孩子表现；如果这一次没有观察到，如实选择「本次未观察到」即可。'

const DATA_DISCLAIMER = '以上仅为记录频次的客观汇总，不代表孩子的发育水平，也不构成任何医学判断。'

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
  return MODULES.filter((item) => item.id === id)[0] || null
}

function getCategoryGuide(id) {
  return CATEGORY_GUIDE[id] || null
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
    out.push({
      key: key,
      label: d.getMonth() + 1 + '/' + d.getDate(),
      count: countMap[key] || 0
    })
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
    out.push({
      key: key,
      label: d.getMonth() + 1 + '/' + d.getDate(),
      count: countMap[key] || 0
    })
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
    out.push({
      key: key,
      label: d.getMonth() + 1 + '月',
      count: countMap[key] || 0
    })
  }
  return out
}

// 连续记录天数：仅当连续 ≥ 2 天，且最后一条落在今天或昨天时才给出
function computeStreak(records) {
  const keySet = {}
  ;(records || []).forEach((record) => {
    const key = toKey(record.occurredAt)
    if (key) keySet[key] = true
  })
  const keys = Object.keys(keySet).sort().reverse()
  if (!keys.length) {
    return { days: 0, available: false, text: '暂无记录' }
  }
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
  if (days < 2) {
    return { days: days, available: false, text: '记录天数不足' }
  }
  return { days: days, available: true, text: '连续 ' + days + ' 天' }
}

// 自然周对比：本周（周一至今天）与上周（周一至周日）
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
    if (diff > 0) text = '本周记录次数比上周增加了 ' + diff + ' 次，可以继续保持日常观察。'
    else if (diff < 0) text = '本周记录次数比上周减少了 ' + Math.abs(diff) + ' 次，按自己的节奏记录即可。'
    else text = '本周记录次数与上周持平。'
  }
  return {
    thisWeek: thisWeek,
    lastWeek: lastWeek,
    diff: thisWeek - lastWeek,
    available: lastWeek > 0,
    text: text
  }
}

function buildStats(records, options) {
  const opts = options || {}
  const range = opts.range || 'week'
  const rangeCfg = behaviorData.getRangeConfig(range)
  // 统一成行为数据层的记录结构，兼容页面传入的原始字段（recordStatus / moduleId 等）
  const list = (records || []).map((record) => behaviorData.normalizeRecord(record) || record)
  const allRecords = opts.allRecords || list

  const total = list.length
  const totalCount = list.reduce((sum, record) => sum + (Number(record.count) || 1), 0)

  const counts = {}
  MODULES.forEach((module) => { counts[module.id] = 0 })
  let observedCount = 0
  const daySet = {}

  list.forEach((record) => {
    const id = record.dimensionId
    if (counts[id] !== undefined) counts[id]++
    if (record.status === 'OBSERVED') observedCount++
    const key = toKey(record.occurredAt)
    if (key) daySet[key] = true
  })

  const byCategory = MODULES.map((module) => {
    const count = counts[module.id]
    const percent = total > 0 ? Math.round((count / total) * 100) : 0
    return {
      id: module.id,
      name: module.name,
      short: module.short,
      color: module.color,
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

  return {
    range: rangeCfg.key,
    rangeLabel: rangeCfg.label,
    rangeText: rangeCfg.text,
    days: rangeCfg.days,
    total: total,
    totalCount: totalCount,
    observedCount: observedCount,
    observedRate: total > 0 ? Math.round((observedCount / total) * 100) : 0,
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
    hasData: total > 0
  }
}

// 规则化自然语言总结：数字 100% 来自 buildStats 结果
function buildSummary(stats) {
  if (!stats || !stats.total) {
    const lines = [
      stats && stats.rangeText
        ? stats.rangeText + '还没有行为记录。完成一次观察后，这里会按真实记录汇总，不会展示推测内容。'
        : '当前还没有可用的行为记录。完成一次观察后，这里会按真实记录汇总，不会展示推测内容。'
    ]
    return { sampleEnough: false, lines: lines, text: lines.join('\n') }
  }

  const lines = []
  const filled = stats.byCategory.filter((item) => item.count > 0)
  const catText = filled.map((item) => item.name + '类 ' + item.count + ' 条').join('，')

  let first = stats.range === 'day'
    ? '今天共记录了 ' + stats.total + ' 条行为记录'
    : stats.rangeText + '，你共记录了 ' + stats.total + ' 条行为记录'
  if (stats.totalCount !== stats.total) {
    first += '（合计 ' + stats.totalCount + ' 次行为）'
  }
  if (catText) first += '，其中' + catText
  first += '。'
  lines.push(first)

  if (stats.topCategory) {
    lines.push(
      '记录最多的是「' + stats.topCategory.name + '」，共 ' + stats.topCategory.count +
      ' 条，占本期记录的 ' + stats.topCategory.percent + '%。'
    )
  }

  // 「今天」视角不混入周对比，避免口径混淆
  if (stats.compare && stats.compare.available && stats.range !== 'day') {
    lines.push(stats.compare.text)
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

// 关注分类：优先取记录最多的类别；并列时取最近一条记录所属类别
function inferFocusCategory(records) {
  const list = records || []
  if (!list.length) return ''
  const counts = {}
  list.forEach((record) => {
    if (!record.dimensionId) return
    counts[record.dimensionId] = (counts[record.dimensionId] || 0) + 1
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
  if (sorted[0] && sorted[0].dimensionId && counts[sorted[0].dimensionId] === bestCount) {
    best = sorted[0].dimensionId
  }
  return best
}

const ARTICLE_KEYWORDS = {
  '01': ['社交', '共同注意', '互动', '情绪', '模仿', '里程碑'],
  '02': ['语言', '沟通', '表达', '眼神', '手势', '术语'],
  '03': ['互动', '同伴', '合作', '家庭', '支持', '社交'],
  '04': ['重复', '感觉', '行为', '观察', '误区', '刻板']
}

function recommendArticles(categoryId, limit) {
  const articles = communityData.getArticles()
  const keywords = ARTICLE_KEYWORDS[categoryId] || []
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
      {
        label: '记录最多',
        value: stats && stats.topCategory
          ? stats.topCategory.name + ' ' + stats.topCategory.count + ' 条'
          : '暂无'
      },
      { label: '连续记录', value: stats && stats.streak.available ? stats.streak.days + ' 天' : '数据不足' }
    ]
    card.categories = filled
    if (total > 0) {
      card.notes = ['最近一次记录：' + stats.lastRecordName + '（' + stats.lastRecordText + '）']
    }
    card.notice = total > 0
      ? '提醒家长：在日常自然情境里观察即可，不需要刻意安排孩子表现。'
      : '今天还没有记录。完成一次日常观察，就能在这里看到今日概况。'
    card.actions = [
      { label: '去记录', url: '/pages/records/records', tab: true, primary: true },
      { label: '查看详细数据', url: '/pages/history/history' }
    ]
    card.tip = total > 0 ? '今天已记录 ' + total + ' 条，继续保持日常观察' : '今天还没有记录，从一次观察开始吧'
    return card
  }

  if (scene === 'records') {
    const guide = getCategoryGuide(opts.categoryId)
    const current = guide && stats ? stats.byCategory.filter((item) => item.id === guide.id)[0] : null
    const card = emptyCard(
      guide ? guide.name + ' · 观察提示' : '分类观察提示',
      (stats ? stats.rangeText : '最近 7 天') + (guide && current ? ' · 本类 ' + current.count + ' 条' : '')
    )
    card.rows = guide && current
      ? [
        { label: '本类记录', value: current.count + ' 条', strong: true },
        { label: '本期占比', value: current.percent + '%' },
        { label: '观察重点', value: guide.watch }
      ]
      : [
        { label: '最近 7 天', value: total + ' 条', strong: true },
        { label: '覆盖类别', value: stats.coveredCategories + '/4' },
        { label: '最近一次', value: stats.lastRecordText || '暂无记录' }
      ]
    card.notes = guide
      ? ['家庭观察示例：' + guide.examples[0], '另一个示例：' + guide.examples[1], GUIDE_REMINDER]
      : ['先在页面上选择一个分类，我会给出这一类别的观察重点和家庭示例。']
    card.categories = filled
    card.notice = '记录按实际情况填写，不必为了完成任务刻意引导孩子表现。'
    card.actions = [
      { label: '查看详细数据', url: '/pages/history/history', primary: true },
      { label: '分类统计', url: '/pages/stats/stats', tab: true }
    ]
    card.tip = guide ? current.count + ' 条' + guide.name + '记录，看看观察重点' : '今天观察到了什么？'
    return card
  }

  if (scene === 'community') {
    const focusId = opts.categoryId || (stats && stats.topCategory ? stats.topCategory.id : '')
    const focus = getModule(focusId)
    const articles = recommendArticles(focusId || '01', 3)
    const card = emptyCard(
      focus ? '围绕「' + focus.name + '」的科普推荐' : '科普内容推荐',
      focus ? '结合你近期记录较多的方向挑选' : '先按主题浏览，也可以从记录开始'
    )
    card.rows = [
      { label: '关注类别', value: focus ? focus.name : '暂未确定', strong: true },
      { label: '相关文章', value: articles.length + ' 篇' },
      { label: '数据依据', value: focus ? '近期记录较多的类别' : '默认推荐' }
    ]
    card.links = articles.map((item) => ({
      label: item.title,
      sub: item.summary,
      url: item.url
    }))
    card.notice = '科普内容仅作参考，不能替代儿科医生或专业人员的评估。'
    card.actions = [{ label: '进入科普圈', url: '/pages/community/community', tab: true }]
    card.tip = focus ? '看看' + focus.short + '相关的科普' : '一起看看今天的科普内容'
    return card
  }

  if (scene === 'tasks') {
    const card = emptyCard('观察任务与记录', stats ? stats.rangeLabel : '最近 7 天')
    card.rows = [
      { label: '近 7 天', value: total + ' 条', strong: true },
      { label: '最近一次', value: stats && stats.lastRecordText ? stats.lastRecordText : '暂无记录' },
      { label: '记录最多', value: stats && stats.topCategory ? stats.topCategory.name : '暂无' }
    ]
    card.categories = filled
    card.notice = '任务只是提醒，是否记录以真实观察为准，不需要为了完成任务刻意安排。'
    card.actions = [
      { label: '去记录', url: '/pages/records/records', tab: true, primary: true },
      { label: '查看详细数据', url: '/pages/history/history' }
    ]
    card.tip = '我们一起完成观察吧'
    return card
  }

  if (scene === 'stats') {
    const summary = buildSummary(stats)
    const card = emptyCard('本期记录解读', stats.rangeLabel + ' · ' + total + ' 条记录')
    card.rows = [
      { label: '记录条数', value: total + ' 条', strong: true },
      {
        label: '观察到占比',
        value: stats.observedCount + '/' + total + ' = ' + stats.observedRate + '%'
      },
      {
        label: '较上期',
        value: stats.compare.available
          ? (stats.compare.diff > 0 ? '+' + stats.compare.diff : String(stats.compare.diff)) + ' 次'
          : '不可比'
      },
      { label: '最近一次', value: stats.lastRecordText || '暂无记录' }
    ]
    card.notes = summary.lines
    card.categories = filled
    card.notice = stats.sampleEnough
      ? DATA_DISCLAIMER
      : stats.sampleNote + ' ' + DATA_DISCLAIMER
    card.actions = [
      { label: '查看详细数据', url: '/pages/history/history', primary: true },
      { label: '查看趋势', url: '/pages/trend/trend' },
      { label: '去记录', url: '/pages/records/records', tab: true }
    ]
    card.tip = total > 0 ? '本期共 ' + total + ' 条记录，我来帮你读一读' : '记录还不多，先积累几次吧'
    return card
  }

  // mine：儿童信息与数据管理入口
  const card = emptyCard('我的数据与授权', '仅展示当前账号下的数据')
  const child = opts.child
  card.rows = [
    { label: '当前儿童', value: child && child.nickname ? child.nickname : '未选择档案', strong: true },
    { label: '年龄', value: opts.ageText || '未填写' },
    { label: '累计记录', value: (opts.allTotal || 0) + ' 条' },
    { label: '授权范围', value: '仅当前账号已授权儿童' }
  ]
  card.notes = [
    '记录优先保存在本机，可按需同步到你的云账号；不会跨儿童混用数据。',
    '原始视频与照片不会上传给第三方 AI 服务，记录可随时查看、修改或删除。'
  ]
  card.notice = '星瞳只做日常行为记录与统计，不提供疾病诊断或风险评估。'
  card.actions = [
    { label: '儿童档案', url: '/pages/children/children', primary: true },
    { label: '历史记录', url: '/pages/history/history' },
    { label: '隐私说明', act: 'privacy' }
  ]
  card.tip = '有什么需要我帮忙的吗？'
  return card
}

// 供助手系统提示使用的纯文本概况（只含汇总数字，不含身份信息）
// 严格区分：已观察到 / 未观察到 / 未记录（类别没有记录 = 未记录，不是未观察到）
function buildPromptSummary(stats) {
  if (!stats || !stats.total) {
    const label = stats && stats.rangeLabel ? stats.rangeLabel : '所选时间范围'
    return label + '内没有任何记录（未记录）。未记录只表示暂时无法判断，不代表这些行为不存在。'
  }
  const covered = stats.byCategory.filter((item) => item.count > 0)
  const empty = stats.byCategory.filter((item) => !item.count)
  const cats = covered.map((item) => item.name + ' ' + item.count + ' 条').join('，')
  const unobserved = Math.max(0, stats.total - stats.observedCount)
  let text = '所选时间范围：' + stats.rangeLabel + '；记录 ' + stats.total + ' 条'
  if (stats.totalCount !== stats.total) text += '（合计 ' + stats.totalCount + ' 次行为）'
  text += '；类别分布：' + (cats || '四类都还没有记录')
  if (empty.length) text += '；未记录类别：' + empty.map((item) => item.name).join('、')
  text += '；已观察到 ' + stats.observedCount + ' 条，未观察到 ' + unobserved + ' 条'
  text += '；覆盖 ' + stats.activeDays + ' 天'
  text += '；最近一次记录：' + (stats.lastRecordText || '无')
  if (!stats.sampleEnough) text += '；样本较少，只能作为日常观察参考，不要做趋势推断'
  return text + '。'
}

module.exports = {
  MODULES: MODULES,
  CATEGORY_GUIDE: CATEGORY_GUIDE,
  DATA_DISCLAIMER: DATA_DISCLAIMER,
  getModule: getModule,
  getCategoryGuide: getCategoryGuide,
  formatRelativeTime: formatRelativeTime,
  buildStats: buildStats,
  buildSummary: buildSummary,
  buildWeekCompare: buildWeekCompare,
  computeStreak: computeStreak,
  inferFocusCategory: inferFocusCategory,
  recommendArticles: recommendArticles,
  buildSceneContent: buildSceneContent,
  buildPromptSummary: buildPromptSummary
}
