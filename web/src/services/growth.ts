import type { InsightEvent, InsightEvidence } from '@/types/insight'
import type { ParticipantTrace } from '@/types/trace'

const dayMs = 86_400_000

// 和后端回看证据使用相同的 UTC 自然日，不把本地时区凌晨的记录配到错误的日期。
export function utcDay(at: number) {
  return new Date(at).toISOString().slice(0, 10)
}

/** 仅供离线展示。绝不把未同步的内容拼进云端证据或分析请求。 */
export function localEvents(traces: ParticipantTrace[]): InsightEvent[] {
  return traces.flatMap((trace) => {
    const history = trace.history?.length
      ? trace.history
      : [{ at: trace.updatedAt, kind: 'snapshot', tags: trace.tags.map((t) => t.content), change: trace.change }]
    return history.map((e) => ({
      source: 'activity' as const,
      activityId: trace.activityId,
      activityTitle: trace.domain === 'career' ? '职规活动' : '心晴活动',
      at: e.at,
      kind: e.kind,
      tags: e.tags,
      change: e.change,
    }))
  })
}

export function isSource(event: InsightEvent, evidence: InsightEvidence) {
  return (
    event.activityTitle === evidence.activityTitle &&
    utcDay(event.at) === evidence.at &&
    (!evidence.quote || !!event.summary?.includes(evidence.quote) || !!event.change?.includes(evidence.quote))
  )
}

export function buildGrowth(events: InsightEvent[], days: number, endDay: string) {
  const end = Date.parse(endDay + 'T00:00:00Z') + dayMs
  const start = end - days * dayMs
  const inPeriod = events.filter((e) => e.at >= start && e.at < end).sort((a, b) => b.at - a.at)
  const counts = new Map<string, number>()
  for (const item of inPeriod) {
    for (const tag of new Set(item.tags)) if (tag.trim()) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  const topics = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8)
  // 固定十个等比时间段，空档留白，不插值、也不计算心理评分。
  const buckets = Array.from({ length: 10 }, (_, i) => {
    const from = start + Math.floor((i * days) / 10) * dayMs
    const until = start + Math.floor(((i + 1) * days) / 10) * dayMs
    return { from: utcDay(from), to: utcDay(until - 1), events: inPeriod.filter((e) => e.at >= from && e.at < until) }
  })
  return { inPeriod, buckets, topics }
}
