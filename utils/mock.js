// 模拟数据层：仅在未配置云开发环境时使用，UI 会明确标注「模拟数据」
const dimensions = [
  { id: 'dim_social', name: '社交互动', color: '#2688D9', icon: '👥' },
  { id: 'dim_language', name: '语言沟通', color: '#57B9E8', icon: '💬' },
  { id: 'dim_motor', name: '身体运动', color: '#52C89B', icon: '🏃' },
  { id: 'dim_repetitive', name: '重复性行为', color: '#F5A623', icon: '🔁' },
  { id: 'dim_sensory', name: '感觉反应', color: '#9B8CE8', icon: '✨' },
  { id: 'dim_daily', name: '日常行为', color: '#FF8B94', icon: '🍚' }
]

const indicators = [
  { id: 'ind_1', dimensionId: 'dim_social', name: '主动与同伴打招呼' },
  { id: 'ind_2', dimensionId: 'dim_social', name: '分享玩具或食物' },
  { id: 'ind_3', dimensionId: 'dim_language', name: '用完整句子表达需求' },
  { id: 'ind_4', dimensionId: 'dim_language', name: '回应他人称呼' },
  { id: 'ind_5', dimensionId: 'dim_motor', name: '连续跳跃' },
  { id: 'ind_6', dimensionId: 'dim_motor', name: '骑平衡车' },
  { id: 'ind_7', dimensionId: 'dim_repetitive', name: '反复旋转物品' },
  { id: 'ind_8', dimensionId: 'dim_repetitive', name: '重复拍手' },
  { id: 'ind_9', dimensionId: 'dim_sensory', name: '对声音表现出不适' },
  { id: 'ind_10', dimensionId: 'dim_daily', name: '独立完成进餐' },
  { id: 'ind_11', dimensionId: 'dim_daily', name: '按时午睡' }
]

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
    id: 'rec_001', childId: 'child_001', indicatorId: 'ind_1', indicatorName: '主动与同伴打招呼',
    dimensionId: 'dim_social', occurredAt: iso(0, 9, 30), count: 3, duration: 5,
    scene: '家庭', note: '在小区花园遇到邻居小朋友，主动挥手。', source: 'manual', createdAt: iso(0, 9, 35)
  },
  {
    id: 'rec_002', childId: 'child_001', indicatorId: 'ind_3', indicatorName: '用完整句子表达需求',
    dimensionId: 'dim_language', occurredAt: iso(0, 12, 10), count: 2, duration: 3,
    scene: '家庭', note: '说“妈妈，我想喝水”。', source: 'manual', createdAt: iso(0, 12, 15)
  },
  {
    id: 'rec_003', childId: 'child_001', indicatorId: 'ind_5', indicatorName: '连续跳跃',
    dimensionId: 'dim_motor', occurredAt: iso(-1, 16, 40), count: 12, duration: 8,
    scene: '医院', note: '候诊区安静地跳跃，未影响他人。', source: 'human_verified', createdAt: iso(-1, 16, 45)
  },
  {
    id: 'rec_004', childId: 'child_001', indicatorId: 'ind_10', indicatorName: '独立完成进餐',
    dimensionId: 'dim_daily', occurredAt: iso(-2, 18, 20), count: 1, duration: 25,
    scene: '家庭', note: '独立吃完一碗饭，洒出少量。', source: 'manual', createdAt: iso(-2, 18, 25)
  },
  {
    id: 'rec_005', childId: 'child_001', indicatorId: 'ind_7', indicatorName: '反复旋转物品',
    dimensionId: 'dim_repetitive', occurredAt: iso(-3, 10, 15), count: 5, duration: 12,
    scene: '家庭', note: '转动积木车轮，反复约两分钟。', source: 'ai_candidate', createdAt: iso(-3, 10, 20)
  },
  {
    id: 'rec_006', childId: 'child_002', indicatorId: 'ind_2', indicatorName: '分享玩具或食物',
    dimensionId: 'dim_social', occurredAt: iso(0, 15, 5), count: 1, duration: 4,
    scene: '家庭', note: '把饼干分给哥哥。', source: 'manual', createdAt: iso(0, 15, 10)
  }
]

const tasks = [
  {
    id: 'task_001', childId: 'child_001', title: '周末社交互动观察',
    scene: '家庭', indicatorIds: ['ind_1', 'ind_2'],
    plannedAt: iso(1, 10, 0), description: '观察孩子在集体游戏中的主动互动行为。',
    status: '待开始', createdAt: iso(-1, 20, 0)
  },
  {
    id: 'task_002', childId: 'child_001', title: '复诊候诊行为记录',
    scene: '医院', indicatorIds: ['ind_5', 'ind_9'],
    plannedAt: iso(-2, 9, 0), description: '记录候诊期间的身体运动与感觉反应。',
    status: '已完成', createdAt: iso(-5, 21, 0)
  }
]

module.exports = {
  dimensions,
  indicators,
  children,
  records,
  tasks
}
