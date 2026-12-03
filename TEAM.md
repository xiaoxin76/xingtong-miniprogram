# 星瞳小程序 · 协作说明

## 分工

| 负责人 | 板块 | 主要文件 |
|---|---|---|
| A | 行为记录 | `pages/records/` |
| B | 观察任务 | `pages/tasks/`、`pages/activity/` |
| C | 数据分析 | `pages/stats/`、`pages/trend/`、`components/chart/` |

共用文件：`app.js`、`app.wxss`、`app.json`、`assets/`。共用文件由一人维护，改动前先同步。

## 设计规范

项目级 Skill 已安装：`.agents/skills/ui-de-ai-flavor/SKILL.md`。
开发前请阅读其 `SKILL.md` 与 `references/slop-checklist.md`，遵守：

- 外壳只用中性灰阶，强调色一种
- 同层级统一圆角、0.5px 发丝边框
- 字号不超过 4 种，最小 12px
- 无渐变、无多层阴影、无彩色图标混搭
- IP 是主角，UI 是陪衬；手绘感优先于科技感

## 工作流

1. 在微信开发者工具「版本管理」中克隆项目
2. 各建分支：`feature/records`、`feature/tasks`、`feature/stats`
3. 只修改自己板块的页面文件
4. 完成后在版本管理中提交并合并
5. 合并后在微信开发者工具预览，检查布局与跳转

## 阶段边界

仅实现行为观察、记录与数据可视化。不做风险评估、医学筛查或诊断。
