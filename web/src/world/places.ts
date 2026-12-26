export const places = [
  {
    name: '创意工作室',
    color: '#ff9067',
    clue: '把下一场活动印成一张海报。',
    match: /海报|印刷|艺术|创作|设计|画/,
    objects: [
      ['印刷机', '制作海报', '/print'],
      ['画板', '发现创作活动', '/campus?line=art'],
    ],
  },
  {
    name: '深夜放映厅',
    color: '#d697ff',
    clue: '在片场试一段对话，选另一种结局。',
    match: /电影|放映|剧场|沟通|室友|对话/,
    objects: [
      ['银幕', '开始情景剧场', '/experience?visit=theatre'],
      ['座位', '练习社团初见', '/experience?visit=theatre&scene=club'],
    ],
  },
  {
    name: '生涯天文馆',
    color: '#68dacb',
    clue: '沿星图寻找比赛、实习和新的队友。',
    match: /实习|职业|天文|生涯|比赛|竞赛|工作机会/,
    objects: [
      ['望远镜', '寻找生涯活动', '/campus?line=career'],
      ['星图', '发现校园社团', '/campus?line=club'],
    ],
  },
  {
    name: '校园图书馆',
    color: '#f1c462',
    clue: '从最新的校园活动中，选一个感兴趣的主题。',
    match: /书|知识|学习|校园活动|活动广场|帮助/,
    objects: [
      ['书架', '浏览活动目录', '/campus'],
      ['电脑', '查看使用指南', '/help'],
    ],
  },
  {
    name: '心晴咖啡馆',
    color: '#ffaaa1',
    clue: '坐一会儿，整理今天的精力，或找一份支持。',
    match: /休息|压力|心理|心情|咖啡|焦虑|放松|支持|疲惫|累了/,
    objects: [
      ['咖啡杯', '试试能量牌局', '/tools'],
      ['留言板', '查找支持资源', '/resources'],
    ],
  },
  {
    name: '记忆博物馆',
    color: '#99baff',
    clue: '回到留下记录的那一天，也可以重走一段体验。',
    match: /成长|记录|轨迹|博物馆|记忆|回看/,
    objects: [
      ['展柜', '打开个人轨迹', '/trace'],
      ['照片墙', '翻开成长手账', '/journal'],
    ],
  },
  {
    name: 'AI 工坊',
    color: '#f9aa54',
    clue: '先起草活动，再用四种参与方式检查报名条件。',
    match: /智能|策划|ai|发布|组织|创建|工坊|沙盘|报名/i,
    objects: [
      ['电脑', '打开 AI 创作画布 · 需登录', '/canvas'],
      ['机械台', '试跑报名沙盘', '/experience'],
    ],
  },
] as const
export function locate(text: string) {
  const query = text.trim()
  if (!query) return -1
  const exact = places.findIndex((p) => query.includes(p.name))
  if (exact >= 0) return exact
  // 先识别任务，再匹配主题。比如“策划放映夜”与“看电影”目的地不同。
  const station = (name: (typeof places)[number]['name']) => places.findIndex((p) => p.name === name)
  if (/海报|印刷/.test(query)) return station('创意工作室')
  if (
    /画布|沙盘|报名表|报名页|策划|办(?:一场|个|一次)?(?:校园|电影|活动|放映|短片)|(?:组织|创建|发布|筹备|举办).{0,12}(?:放映|活动|电影|短片)/.test(
      query
    )
  )
    return station('AI 工坊')
  if (/(?:查看|回顾|我的|看看).{0,5}(?:成长|轨迹|记录|票根)/.test(query)) return station('记忆博物馆')
  if (/(?:参加|报名|找|浏览).{0,8}(?:放映|观影|电影)|(?:活动广场|找活动)/.test(query)) return station('校园图书馆')
  return places.findIndex((p) => p.match.test(query))
}
export type Light = '晨光' | '黄昏' | '星夜'
export const lights: Light[] = ['晨光', '黄昏', '星夜']
