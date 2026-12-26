import { apiRequest, readData } from './http'
import { assess, roles, type Edit } from './rehearsal'
import type { Page } from '@/types/editor'
export const goals = { privacy: '少收个人信息', speed: '简化填表', participation: '覆盖更多参与方式' }
export type Goal = keyof typeof goals
export function candidates(pages: Page[]) {
  const { runs, edits } = assess(pages)
  return edits.map((edit) => {
    const affected = runs.flatMap((run, i) =>
      run.edits.some((x) => x.page === edit.page && x.block === edit.block && x.field === edit.field) ? [i] : []
    )
    const category = affected.includes(1) ? 'identity' : affected.includes(2) ? 'story' : 'burden'
    return { edit, category, roles: affected.map((i) => roles[i]!.title) }
  })
}
export interface Decision {
  selected: number[]
  approved: number[]
  plan_ms: number
  review_ms: number
}
export async function requestPanel(rows: ReturnType<typeof candidates>, priority: Goal) {
  const body = { priority, candidates: rows.map((row) => ({ category: row.category, affected: row.roles.length })) }
  const result = readData<Decision>(
    await apiRequest('/ai/panel', { method: 'POST', body: JSON.stringify(body) }, { timeoutMs: 32000 })
  )
  if (
    !Array.isArray(result.selected) ||
    !Array.isArray(result.approved) ||
    result.selected.some((i) => !Number.isInteger(i) || !rows[i]) ||
    result.approved.some((i) => !result.selected.includes(i)) ||
    ![result.plan_ms, result.review_ms].every((t) => Number.isInteger(t) && t >= 0)
  )
    throw new Error('无效复核')
  return result
}
export function recommended(rows: ReturnType<typeof candidates>, goal: Goal): Edit[] {
  return rows
    .filter(
      (row) =>
        goal === 'participation' || (goal === 'speed' ? row.roles.includes(roles[3]!.title) : row.category !== 'burden')
    )
    .map((row) => row.edit)
}
