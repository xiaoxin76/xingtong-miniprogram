// 模拟数据层：仅在未配置云开发环境时使用，UI 会明确标注「模拟数据」
const observation = require('./observation-config.js')

const DIMENSION_COLORS = {
  '01': '#2688D9',
  '02': '#57B9E8',
  '03': '#52C89B',
  '04': '#F5A623'
}

const dimensions = observation.MODULES.map((m) => ({
  id: m.id,
  name: m.name,
  color: DIMENSION_COLORS[m.id] || '#94A6BA'
}))

const indicators = observation.INDICATORS.map((i) => ({
  id: i.id,
  dimensionId: i.moduleId,
  name: i.title,
  description: i.description,
  method: i.method,
  age: i.age
}))

const children = [
  {
    id: 'child_001',
    nickname: '星星',
    gender: '女',
    birthday: '2020-05-12',
    avatarColor: '#FFD66B',
    avatarText: '星',
    createdAt: '2026-01-01T09:00:00.000Z'
  },
  {
    id: 'child_002',
    nickname: '晨晨',
    gender: '男',
    birthday: '2022-08-03',
    avatarColor: '#A8D8FF',
    avatarText: '晨',
    createdAt: '2026-03-18T09:00:00.000Z'
  }
]

const now = new Date()
const iso = (dayOffset, hour, minute) => {
  const d = new Date(now)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

const records = [
  {
    id: 'rec_001', childId: 'child_001', indicatorId: 'S01', indicatorName: '共同注意：跟随手指指示',
    dimensionId: '01', occurredAt: iso(0, 9, 30), count: 1, duration: 5,
    scene: '家庭', note: '指向窗外的汽车时，孩子看向了汽车并回看家长。',
    source: '日常', sourceType: '日常', recordStatus: 'OBSERVED', createdAt: iso(0, 9, 35)
  },
  {
    id: 'rec_002', childId: 'child_001', indicatorId: 'N01', indicatorName: '社交性眼神对视',
    dimensionId: '02', occurredAt: iso(0, 12, 10), count: 2, duration: 3,
    scene: '家庭', note: '说话时孩子自然看向家长面部，持续数秒。',
    source: '日常', sourceType: '日常', recordStatus: 'OBSERVED', createdAt: iso(0, 12, 15)
  },
  {
    id: 'rec_003', childId: 'child_001', indicatorId: 'R05', indicatorName: '双向轮替互动',
    dimensionId: '03', occurredAt: iso(-1, 16, 40), count: 6, duration: 8,
    scene: '医院', note: '候诊时与家长轮流搭积木，能等待轮次。',
    source: '日常', sourceType: '日常', recordStatus: 'OBSERVED', createdAt: iso(-1, 16, 45)
  },
  {
    id: 'rec_004', childId: 'child_001', indicatorId: 'B06', indicatorName: '固定安排、顺序或路线',
    dimensionId: '04', occurredAt: iso(-2, 18, 20), count: 1, duration: 25,
    scene: '家庭', note: '睡前坚持先洗脸再刷牙，顺序变化后会重新要求按原顺序来。',
    source: '回忆', sourceType: '回忆', recordStatus: 'OBSERVED', createdAt: iso(-2, 18, 25)
  },
  {
    id: 'rec_005', childId: 'child_001', indicatorId: 'B02', indicatorName: '重复操作物品',
    dimensionId: '04', occurredAt: iso(-3, 10, 15), count: 5, duration: 12,
    scene: '家庭', note: '反复转动积木车轮，较少尝试其他玩法。',
    source: '日常', sourceType: '日常', recordStatus: 'OBSERVED', createdAt: iso(-3, 10, 20)
  },
  {
    id: 'rec_006', childId: 'child_002', indicatorId: 'S03', indicatorName: '共同注意：展示分享',
    dimensionId: '01', occurredAt: iso(0, 15, 5), count: 1, duration: 4,
    scene: '家庭', note: '把画好的作品举起来给家长看，并等待回应。',
    source: '日常', sourceType: '日常', recordStatus: 'OBSERVED', createdAt: iso(0, 15, 10)
  }
]

const tasks = [
  {
    id: 'task_001', childId: 'child_001', title: '共同注意与分享观察',
    scene: '家庭', indicatorIds: ['S01', 'S02'],
    plannedAt: iso(1, 10, 0), description: '在日常游戏中观察孩子跟随指示和指物分享的表现。',
    status: '待开始', createdAt: iso(-1, 20, 0)
  },
  {
    id: 'task_002', childId: 'child_001', title: '候诊互动与感觉反应记录',
    scene: '医院', indicatorIds: ['R05', 'B13'],
    plannedAt: iso(-2, 9, 0), description: '记录候诊期间的轮替互动及对声音线索的反应。',
    status: '已完成', createdAt: iso(-1, 20, 30)
  }
]

module.exports = {
  dimensions,
  indicators,
  children,
  records,
  tasks
}
