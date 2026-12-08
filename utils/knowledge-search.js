// 站内科普检索（只使用项目内已审核的文章）
//
// 数据来源：云函数 community 的 articles 集合；不可用时回落 utils/community-data.js。
// 输出仅包含 id / 标题 / 摘要 / 片段，用于拼进模型上下文，不编造任何文章。

const local = require('./community-data.js')
const api = require('./community-api.js')

// 领域词更容易命中真正相关的文章
const DOMAIN_TERMS = [
  '共同注意', '呼名', '叫名字', '目光', '眼神', '手势', '表情', '模仿',
  '情绪', '分享', '社交', '同伴', '轮流', '合作', '互动',
  '重复', '刻板', '感觉', '触觉', '听觉', '声音', '语言', '沟通',
  '睡眠', '饮食', '入园', '里程碑', '误区', '筛查', '就诊', '家庭', '游戏'
]

// 这些二字组合没有区分度，不参与检索
const STOP_GRAMS = [
  '什么', '怎么', '如何', '哪些', '可以', '孩子', '最近', '记录', '行为',
  '是否', '需要', '应该', '一下', '这个', '那个', '为什', '么是', '是多',
  '多少', '请问', '帮我', '看看', '介绍', '解释', '一周', '时间', '变化',
  '情况', '数据', '分析', '统计', '条数', '条记', '记录', '多少条'
]

// 领域词 → 站内文章标签/主题的映射：没有逐字命中时也能找到相关科普
const TOPIC_TAGS = {
  '共同注意': ['发育里程碑', '社交', '家庭支持'],
  '呼名': ['发育里程碑', '家庭支持'],
  '叫名字': ['发育里程碑', '家庭支持'],
  '目光': ['发育里程碑', '语言'],
  '眼神': ['发育里程碑', '语言'],
  '手势': ['发育里程碑', '语言'],
  '表情': ['发育里程碑', '语言'],
  '模仿': ['发育里程碑', '家庭支持'],
  '情绪': ['家庭支持', '常见误区'],
  '社交': ['发育里程碑', '社交'],
  '同伴': ['社交', '家庭支持'],
  '轮流': ['家庭支持', '社交'],
  '互动': ['家庭支持', '社交'],
  '重复': ['常见误区', '家庭支持'],
  '刻板': ['常见误区'],
  '感觉': ['常见误区', '家庭支持'],
  '语言': ['语言', '常见误区', '发育里程碑'],
  '沟通': ['语言', '发育里程碑'],
  '睡眠': ['家庭支持'],
  '饮食': ['家庭支持'],
  '入园': ['社交', '家庭支持'],
  '里程碑': ['发育里程碑'],
  '误区': ['常见误区'],
  '筛查': ['早期识别'],
  '就诊': ['早期识别']
}

const DATA_QUESTION_WORDS = ['记录', '统计', '条数', '多少条', '趋势', '变化', '分布', '上周', '本周', '最近一周', '最近7天', '数据分析']

const MAX_ARTICLES = 3

function unique(list) {
  return list.filter((item, index) => item && list.indexOf(item) === index)
}

function extractTerms(question) {
  const text = String(question || '').toLowerCase()
  const terms = []
  DOMAIN_TERMS.forEach((term) => {
    if (text.indexOf(term) >= 0) terms.push(term)
  })
  const latin = text.match(/[a-z0-9]{2,}/g) || []
  latin.forEach((term) => terms.push(term))

  const cn = text.replace(/[^\u4e00-\u9fa5]/g, '')
  for (let i = 0; i < cn.length - 1; i++) {
    const gram = cn.slice(i, i + 2)
    if (STOP_GRAMS.indexOf(gram) < 0) terms.push(gram)
  }
  return unique(terms).slice(0, 24)
}

function isDataQuestion(question) {
  const text = String(question || '')
  return DATA_QUESTION_WORDS.some((word) => text.indexOf(word) >= 0)
}

function scoreArticle(article, terms) {
  const title = String(article.title || '').toLowerCase()
  const summary = String(article.summary || '').toLowerCase()
  const tag = String(article.tag || '').toLowerCase()
  const content = String(article.content || '').toLowerCase()
  let score = 0
  let strong = 0
  terms.forEach((term) => {
    if (title.indexOf(term) >= 0) {
      score += 8
      strong++
    } else if (tag.indexOf(term) >= 0) {
      score += 6
      strong++
    } else if (summary.indexOf(term) >= 0) {
      score += 4
    } else if (content.indexOf(term) >= 0) {
      score += 2
    }
  })

  // 领域词按主题映射加分：例如「共同注意」会命中「发育里程碑」类文章
  terms.forEach((term) => {
    const tags = TOPIC_TAGS[term]
    if (!tags) return
    tags.forEach((item) => {
      if (tag.indexOf(item) >= 0 || title.indexOf(item) >= 0) {
        score += 10
        strong++
      }
    })
  })
  return { score: score, strong: strong }
}

function buildExcerpt(article, terms) {
  const content = String(article.content || '').replace(/\s+/g, ' ').trim()
  if (!content) return ''
  let hit = -1
  for (let i = 0; i < terms.length; i++) {
    const index = content.indexOf(terms[i])
    if (index >= 0 && (hit < 0 || index < hit)) hit = index
  }
  if (hit < 0) return content.slice(0, 160)
  const start = Math.max(0, hit - 60)
  return content.slice(start, start + 220)
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      resolve(null)
    }, ms)
    promise.then((value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }).catch(() => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(null)
    })
  })
}

function scoreList(articles, question) {
  if (isDataQuestion(question)) return []
  const terms = extractTerms(question)
  if (!terms.length) return []
  return (articles || [])
    .map((article) => {
      const result = scoreArticle(article, terms)
      return { article: article, score: result.score, strong: result.strong }
    })
    .filter((item) => (item.score >= 8 && item.strong >= 1) || item.score >= 14)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ARTICLES)
    .map((item) => ({
      id: item.article.id || item.article._id,
      title: item.article.title || '',
      summary: item.article.summary || '',
      tag: item.article.tag || '',
      excerpt: buildExcerpt(item.article, extractTerms(question)),
      url: '/pages/community/detail/detail?id=' + (item.article.id || item.article._id)
    }))
}

/**
 * @param {string} question
 * @param {Object} options { limit }
 * @returns {Promise<Array>} 最多 3 篇匹配文章；无匹配返回空数组
 */
function search(question, options) {
  const opts = options || {}
  const limit = Math.max(1, Number(opts.limit) || MAX_ARTICLES)
  // 纯数据类问题不检索科普，避免无关文章干扰回答
  if (isDataQuestion(question)) return Promise.resolve([])
  const localArticles = local.getArticles()
  return withTimeout(api.listArticles({ category: 'all' }), opts.timeout || 2500)
    .then((remote) => {
      const source = (remote && remote.length) ? remote : localArticles
      return scoreList(source, question).slice(0, limit)
    })
}

module.exports = {
  DOMAIN_TERMS: DOMAIN_TERMS,
  MAX_ARTICLES: MAX_ARTICLES,
  extractTerms: extractTerms,
  isDataQuestion: isDataQuestion,
  scoreList: scoreList,
  search: search
}
