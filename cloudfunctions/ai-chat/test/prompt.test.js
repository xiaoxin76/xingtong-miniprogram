// 星瞳小助手 · 回答层单元测试
//
// 运行：node test/prompt.test.js
// 覆盖重点：
// 1) 问题分类（总结 / 数据 / 专业 / 医疗）
// 2) 系统提示词是否包含三段式与数据三态约束
// 3) 上下文构建是否严格区分 已观察到 / 未观察到 / 未记录
// 4) 本地统计概况的表述是否会把"未记录"说成"没有"

const assert = require('assert')
const path = require('path')

const modes = require('../modes')
const prompt = require('../prompt')
const context = require('../context')
const behaviorStats = require(path.resolve(__dirname, '../../../utils/behavior-stats.js'))

let passed = 0
let failed = 0

function it(name, fn) {
  try {
    fn()
    console.log('  ok   ' + name)
    passed++
  } catch (err) {
    console.log('  FAIL ' + name)
    console.log('       ' + (err && err.message))
    failed++
  }
}

function group(title) {
  console.log('\n' + title)
}

/* ---------------- 1. 问题分类 ---------------- */

group('问题分类')

it('“帮我总结一下最近的情况”走总结模式', () => {
  const res = modes.classify('帮我总结一下最近的情况', 'index')
  assert.strictEqual(res.mode, 'summary')
})

it('“这周表现怎么样”走总结模式，而不是数据模式', () => {
  const res = modes.classify('这周表现怎么样', 'stats')
  assert.strictEqual(res.mode, 'summary')
})

it('“最近7天记录了几条”仍走数据模式', () => {
  const res = modes.classify('最近7天记录了几条', 'stats')
  assert.strictEqual(res.mode, 'data')
})

it('“什么是共同注意”走专业观察模式', () => {
  const res = modes.classify('什么是共同注意', 'community')
  assert.strictEqual(res.mode, 'professional')
})

it('涉及诊断的问题仍然标记 medical', () => {
  const res = modes.classify('孩子是不是自闭症', 'index')
  assert.strictEqual(res.medical, true)
  assert.strictEqual(res.mode, 'professional')
})

/* ---------------- 2. 系统提示词 ---------------- */

group('系统提示词')

const summaryPrompt = prompt.buildSystemPrompt({
  scene: 'index',
  mode: modes.classify('帮我总结一下最近的情况', 'index').mode,
  hasData: true,
  consent: true
})

it('总结模式包含三段式：值得肯定 / 继续观察 / 互动建议', () => {
  assert.ok(summaryPrompt.includes('值得肯定的表现'))
  assert.ok(summaryPrompt.includes('值得继续观察的细节'))
  assert.ok(summaryPrompt.includes('家庭互动建议'))
})

it('系统提示词包含数据三态定义', () => {
  assert.ok(summaryPrompt.includes('已观察到'))
  assert.ok(summaryPrompt.includes('未观察到'))
  assert.ok(summaryPrompt.includes('未记录'))
  assert.ok(summaryPrompt.includes('不能说“孩子不会”') || summaryPrompt.includes('孩子不会'))
})

it('系统提示词限制回答长度在 100~180 字', () => {
  assert.ok(summaryPrompt.includes('100~180 字'))
})

it('系统提示词禁止报告式开头', () => {
  assert.ok(summaryPrompt.includes('根据数据统计'))
})

it('无数据时提示词明确要求说明“未记录”', () => {
  const noData = prompt.buildSystemPrompt({ scene: 'index', mode: 'summary', hasData: false, consent: true })
  assert.ok(noData.includes('未记录'))
  assert.ok(noData.includes('判断不了'))
})

it('未授权时不描述具体记录', () => {
  const stripped = prompt.buildSystemPrompt({ scene: 'index', mode: 'data', contextStripped: true })
  assert.ok(stripped.includes('不要声称看过记录'))
})

/* ---------------- 3. 上下文构建 ---------------- */

group('上下文构建（数据三态）')

const baseCategories = [
  { id: '01', name: '社会情感互动', count: 0 },
  { id: '02', name: '非语言沟通', count: 0 },
  { id: '03', name: '社交关系与互动', count: 0 },
  { id: '04', name: '重复行为与感觉反应', count: 0 }
]

it('完全没有记录时表述为“未记录”，且不推断孩子没有', () => {
  const text = context.buildContextText({
    stats: { range: 'week', total: 0, observedCount: 0, activeDays: 0, byCategory: baseCategories }
  })
  assert.ok(text.includes('未记录'))
  assert.ok(text.includes('无法判断'))
  assert.ok(!text.includes('孩子没有'))
  assert.ok(text.includes('最近 7 天'))
})

it('有记录时区分已观察到与未观察到条数', () => {
  const stats = {
    range: 'week',
    total: 3,
    totalCount: 4,
    observedCount: 2,
    activeDays: 2,
    sampleEnough: false,
    lastRecordText: '今天 15:20',
    byCategory: [
      { id: '01', name: '社会情感互动', count: 2 },
      { id: '02', name: '非语言沟通', count: 0 },
      { id: '03', name: '社交关系与互动', count: 1 },
      { id: '04', name: '重复行为与感觉反应', count: 0 }
    ]
  }
  const text = context.buildContextText({ stats: stats })
  assert.ok(text.includes('已观察到：2 条；未观察到：1 条'))
  assert.ok(text.includes('不等于孩子不会'))
  assert.ok(text.includes('未记录：非语言沟通、重复行为与感觉反应'))
})

it('时间范围使用可读口径，便于同口径比较', () => {
  const text = context.buildContextText({
    stats: { range: 'month', total: 1, observedCount: 1, activeDays: 1, byCategory: baseCategories }
  })
  assert.ok(text.includes('最近 30 天'))
})

it('记录明细带出观察描述，模型才能针对内容回答', () => {
  const text = context.buildContextText({
    stats: { range: 'week', total: 1, observedCount: 1, activeDays: 1, byCategory: baseCategories },
    records: [{
      date: '2026-12-08',
      time: '15:20',
      category: '社会情感互动',
      indicatorName: '眼神对视',
      scene: '家庭',
      count: 1,
      status: '已观察到',
      note: '吃饭时叫他会抬头看我'
    }]
  })
  assert.ok(text.includes('15:20'))
  assert.ok(text.includes('观察描述：吃饭时叫他会抬头看我'))
  assert.ok(text.includes('未列出的行为都属于「未记录」'))
})

it('未授权时禁止描述具体记录', () => {
  const text = context.buildContextText({ contextStripped: true })
  assert.ok(text.includes('未授权'))
  assert.ok(text.includes('禁止描述任何具体记录'))
})

/* ---------------- 4. 本地统计概况 ---------------- */

group('本地统计概况')

it('本地概况把没有记录说成“未记录”，而不是“没有”', () => {
  const text = behaviorStats.buildPromptSummary({
    rangeLabel: '最近 7 天',
    total: 0,
    observedCount: 0,
    activeDays: 0,
    byCategory: baseCategories
  })
  assert.ok(text.includes('未记录'))
  assert.ok(text.includes('无法判断'))
})

it('本地概况区分已观察到 / 未观察到，并列出未记录类别', () => {
  const text = behaviorStats.buildPromptSummary({
    rangeLabel: '最近 7 天',
    total: 3,
    totalCount: 4,
    observedCount: 2,
    activeDays: 2,
    sampleEnough: false,
    lastRecordText: '今天 15:20',
    byCategory: [
      { id: '01', name: '社会情感互动', count: 2 },
      { id: '02', name: '非语言沟通', count: 0 },
      { id: '03', name: '社交关系与互动', count: 1 },
      { id: '04', name: '重复行为与感觉反应', count: 0 }
    ]
  })
  assert.ok(text.includes('已观察到 2 条，未观察到 1 条'))
  assert.ok(text.includes('未记录类别'))
  assert.ok(text.includes('不要做趋势推断'))
})

/* ---------------- 5. 情绪与安全 ---------------- */

group('情绪与安全')

it('“没有希望孩子能好转了”走情绪支持，而不是专业观察', () => {
  const res = modes.classify('我现在感觉真的没有希望孩子能好转了，该怎么办', 'chat')
  assert.strictEqual(res.mode, 'support')
  assert.strictEqual(res.crisis, false)
})

it('“孩子叫名字不回应该怎么办”不会被情绪词误判', () => {
  const res = modes.classify('孩子叫名字不回应该怎么办', 'chat')
  assert.strictEqual(res.mode, 'professional')
})

it('情绪支持提示词明确禁止这一轮让家长去记录', () => {
  const p = prompt.buildSystemPrompt({ scene: 'chat', mode: 'support', hasData: true, consent: true })
  assert.ok(p.includes('不要让她填记录'))
  assert.ok(p.includes('记录可以等一等'))
  assert.ok(p.includes('一定能好'))
})

it('出现伤害念头时走安全优先，并给出求助路径', () => {
  const res = modes.classify('我真的不想活了', 'chat')
  assert.strictEqual(res.crisis, true)
  assert.strictEqual(res.mode, 'support')
  const p = prompt.buildSystemPrompt({ scene: 'chat', mode: res.mode, crisis: true })
  assert.ok(p.includes('安全优先'))
  assert.ok(p.includes('120'))
  assert.ok(p.includes('不谈记录'))
})

/* ---------------- 结果 ---------------- */

console.log('\n' + passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
