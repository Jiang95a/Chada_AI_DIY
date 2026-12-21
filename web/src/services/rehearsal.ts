import type { Page } from '@/types/editor'

import { hasCareWords } from './traceParser'
import { askAgent, extractJson } from './agent'

export const roles = [
  { title: '普通报名', detail: '可填写全部必填项', limit: Infinity, skip: /(?!)/ },
  {
    title: '不留身份',
    detail: '不留姓名或联系方式',
    limit: Infinity,
    skip: /姓名|真名|学号|电话|手机|邮箱|微信|身份证|联系方式|name|phone|email/i,
  },
  { title: '只想旁听', detail: '不公开分享个人经历', limit: Infinity, skip: /分享|发言|经历|困扰|自我介绍|上台/ },
  { title: '快速报名', detail: '最多两项必填', limit: 2, skip: /(?!)/ },
]
type Field = { label?: string; type?: string; required?: boolean }
export type Edit = { page: number; block: number; field: number; label: string }
export interface Passage {
  route: number[]
  form: boolean
  edits: Edit[]
  reason: string
}

// Breadth-first search only follows actions available to a visitor. Never send a submission.
export function simulate(pages: Page[], role: (typeof roles)[number]): Passage {
  const queue: number[][] = pages.length
    ? [
        [
          Math.max(
            0,
            pages.findIndex((p) => p.role === 'home')
          ),
        ],
      ]
    : []
  const seen = new Set<number>()
  let best: Passage | undefined
  let fallback: number[] = []
  while (queue.length) {
    const route = queue.shift()!
    const i = route[route.length - 1]!
    if (seen.has(i)) continue
    seen.add(i)
    fallback = route
    const page = pages[i]!
    for (const [block, b] of page.blocks.entries()) {
      if (b.hidden) continue
      const a = b.props.action
      if (b.type === 'button' && a?.type === 'page') {
        let k = pages.findIndex((p) => p.id === a.pageId)
        if (k < 0) k = pages.findIndex((p) => p.role === a.targetRole)
        if (k >= 0 && !seen.has(k)) queue.push([...route, k])
      }
      if (b.type !== 'form' || !Array.isArray(b.props.fields)) continue
      const required: Edit[] = []
      const edits: Edit[] = []
      for (const [field, f] of (b.props.fields as Field[]).entries()) {
        if (!f?.required) continue
        const x = { page: i, block, field, label: f.label || '未命名字段' }
        required.push(x)
        if (role.skip.test(x.label + ' ' + (f.type === 'tel' ? '手机' : f.type || '')) || required.length > role.limit)
          edits.push(x)
      }
      if (!edits.length) return { route, form: true, edits, reason: '可到达表单，必填条件匹配' }
      if (!best || best.edits.length > edits.length)
        best = { route, form: true, edits, reason: '必填冲突 · ' + edits.map((x) => x.label).join('、') }
    }
  }
  return best ?? { route: fallback, form: false, edits: [], reason: '未找到可达的报名表，请检查按钮跳转和表单可见性' }
}
export function assess(pages: Page[]) {
  const runs = roles.map((r) => simulate(pages, r))
  const edits = [
    ...new Map(runs.flatMap((r) => r.edits).map((e) => [[e.page, e.block, e.field].join('/'), e])).values(),
  ]
  return { runs, edits, count: runs.filter((x) => x.form && !x.edits.length).length }
}
export function relax(pages: Page[], edits: Edit[]): Page[] {
  const draft: Page[] = JSON.parse(JSON.stringify(pages))
  for (const e of edits) {
    const field = draft[e.page]?.blocks[e.block]?.props.fields?.[e.field]
    if (field && (field.label || '未命名字段') === e.label) field.required = false
  }
  return draft
}
export function examplePages(): Page[] {
  const basic = { hidden: false, style: { bg: '', paddingX: 0, paddingY: 0, radius: 0, align: 'left' as const } }
  return ['社团邀约', '活动介绍', '报名表'].map((name, i) => ({
    name,
    role: i === 2 ? 'form' : i === 0 ? 'home' : 'content',
    id: 'p' + i,
    bg: '',
    blocks:
      i === 2
        ? [
            {
              ...basic,
              id: 'form',
              type: 'form',
              props: { fields: ['场次', '姓名', '分享一次个人经历'].map((label) => ({ label, required: true })) },
            },
          ]
        : [{ ...basic, id: 'btn' + i, type: 'button', props: { action: { type: 'page', pageId: 'p' + (i + 1) } } }],
  }))
}

// Only send categories, never field labels, private notes, project content or responses.
export async function explain(runs: Passage[]) {
  const info = runs.map((r, i) => [roles[i]!.title, r.form ? '必填冲突数 ' + r.edits.length : '不可达'])
  const response = await askAgent(
    '为校园心理社团活动策划者提供报名表可及性建议，根据模拟检查结果：' +
      JSON.stringify(info) +
      '。参考活动资料，给出一个具体的替代方案。请仅返回 JSON {"advice":"一句中文，80字内"}。'
  )
  const suggestion = (extractJson(response.reply) as { advice?: unknown } | null)?.advice
  if (
    typeof suggestion !== 'string' ||
    !suggestion.trim() ||
    suggestion.length > 160 ||
    hasCareWords(suggestion) ||
    response.flags.length ||
    /诊断|强制收集|https?:|<|>/.test(suggestion)
  )
    throw new Error('未通过格式或内容检查')
  return { suggestion, hits: response.ragHits, tools: response.toolCalls.map((t) => t.name), ms: response.latencyMs }
}
