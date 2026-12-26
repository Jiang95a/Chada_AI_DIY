import type { AnalyticsDay, AnalyticsSummary } from './analytics'

const day = 86400000
const dateKey = (time: number) => new Date(time).toISOString().slice(0, 10)
const count = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0)

// Backend groups by calendar day and omits inactive days. Never compare a partial day or a pre-observation window.
export function periodMetrics(rows: AnalyticsDay[], span: 7 | 14, now = Date.now()) {
  const end = Date.parse(dateKey(now) + 'T00:00:00Z')
  const lookup = new Map<string, { views: number; submissions: number }>()
  let earliest = Infinity
  for (const row of rows) {
    const at = Date.parse(`${row.date}T00:00:00Z`)
    if (!Number.isFinite(at) || dateKey(at) !== row.date || at >= end) continue
    const views = count(row.views),
      submissions = count(row.submissions ?? row.count)
    if (!views && !submissions) continue
    earliest = Math.min(at, earliest)
    lookup.set(row.date, { views, submissions })
  }
  const series = Array.from({ length: span * 2 }, (_, i) => {
    const at = end - (2 * span - i) * day
    const date = dateKey(at)
    return { date, observed: at >= earliest, ...(lookup.get(date) ?? { views: 0, submissions: 0 }) }
  })
  const summarize = (items: typeof series) => ({
    items,
    start: items[0]!.date,
    end: items[items.length - 1]!.date,
    covered: items.filter((i) => i.observed).length,
    views: items.reduce((sum, i) => sum + i.views, 0),
    submissions: items.reduce((sum, i) => sum + i.submissions, 0),
  })
  const current = summarize(series.slice(span)),
    prior = summarize(series.slice(0, span))
  return { current, prior, comparable: prior.covered === span }
}
export function delta(now: number, prior: number) {
  const change = now - prior
  if (!change) return '持平'
  if (!prior) return `新增 ${now}`
  return `${change > 0 ? '+' : ''}${change}（${change > 0 ? '+' : ''}${Number(((change / prior) * 100).toFixed(1))}%）`
}
export function benchmark(projects: { id: string; submissionCount: number }[], id: string) {
  const selected = projects.find((p) => p.id === id)
  if (!selected) return null
  const peers = projects
    .filter((p) => p.id !== id)
    .map((p) => count(p.submissionCount))
    .sort((a, b) => a - b)
  const mid = Math.floor(peers.length / 2)
  const median = peers.length ? (peers[mid]! + peers[peers.length - 1 - mid]!) / 2 : null
  const value = count(selected.submissionCount)
  const total = peers.reduce((a, b) => a + b, value)
  return {
    value,
    median,
    share: total ? Number(((100 * value) / total).toFixed(1)) : null,
    max: Math.max(value, median ?? 0, 1),
  }
}
export function guidance(s: AnalyticsSummary) {
  if (s.validSubmissions > s.formStarted || (s.formStarted > 0 && !s.pageViews))
    return { text: '各环节计数不匹配，请先核对公开页埋点和提交来源。', action: '核对参与记录', target: 'records' }
  if (!s.pageViews)
    return { text: '还没有浏览记录。先确认页面已发布，再检查分享链接。', action: '检查发布设置', target: 'edit' }
  if (!s.formStarted)
    return {
      text: '已有浏览，尚未记录开始填写。若活动需要报名，请检查入口是否可达。',
      action: '检查报名入口',
      target: 'edit',
    }
  if (s.validSubmissions < s.submissions)
    return {
      text: `共有 ${s.submissions - s.validSubmissions} 条非有效提交。先核对记录状态，再评估报名效果。`,
      action: '查看参与记录',
      target: 'records',
    }
  if (s.validSubmissions < s.formStarted)
    return {
      text: '有效提交少于开始填写次数。可在沙盘检查必填条件；重复填写也会造成差异。',
      action: '进入编辑器',
      target: 'edit',
    }
  return { text: '已有有效提交。安排活动前，可核对参与记录与场地名额。', action: '查看参与记录', target: 'records' }
}
