import type { CreationDomain } from '@/data/templates'
import type { TemplateCatalogItem } from '@/services/templates'

export const DOMAINS = [
  {
    id: 'club',
    label: '社团活动',
    title: '摄影社招新',
    prompt: '校园摄影社秋季招新，包含社团介绍、活动方向和报名表',
    icon: 'users',
  },
  {
    id: 'creative',
    label: '展映创作',
    title: '短片放映夜',
    prompt: '校园短片放映夜，展示影片介绍、观众预约和映后讨论',
    icon: 'image',
  },
  {
    id: 'career',
    label: '生涯发展',
    title: '职业体验日',
    prompt: '职业体验日，包含校友分享、实习方向选择和分场次报名',
    icon: 'rocket',
  },
  {
    id: 'support',
    label: '校园支持',
    title: '同伴支持活动',
    prompt: '考试周同伴支持活动，可匿名报名，说明隐私范围和自愿参与原则',
    icon: 'spark',
  },
] as const

export function matchScene(text: string): string {
  if (/提问箱|树洞|心事箱|匿名提问|匿名表达/.test(text)) return 'question-box'
  const support = /心理|心晴|朋辈|同伴支持|校园支持|关怀|正念|解压|团辅|情绪|减压|倾诉|互助/.test(text)
  if (/招新|纳新|新成员|加入我们/.test(text)) return support ? 'recruit' : 'club'
  if (/投票|票选|评选/.test(text)) return 'ballot'
  if (/投稿|征集|征稿|征片|作品提交/.test(text)) return 'showcase'
  if (/放映|展映|映后|观影|影展|电影节/.test(text)) return 'screening'
  if (/职业|求职|生涯|就业|实习|简历|面试|校招|招聘|校友分享/.test(text)) return 'career'
  if (support) {
    if (/问答|科普|答题|测试/.test(text)) return 'vote'
    if (/打卡|关怀练习|正念练习/.test(text)) return 'checkin'
    if (/招募/.test(text)) return 'recruit'
    if (/游园/.test(text)) return 'signup'
    return 'support'
  }
  if (/社团招募|招募|社员|招收成员/.test(text)) return 'club'
  if (/展览|作品展|创作|插画|艺术|摄影展|短片/.test(text)) return 'showcase'
  return 'event'
}

export function templateDomain(template: TemplateCatalogItem): CreationDomain {
  if (template.domain) return template.domain
  if (template.kind === 'career') return 'career'
  if (template.kind === 'wellbeing') return 'support'
  const scene = matchScene(template.name)
  if (['screening', 'showcase', 'ballot'].includes(scene)) return 'creative'
  if (scene === 'career') return 'career'
  if (scene === 'event' || scene === 'club') return 'club'
  return 'support'
}
