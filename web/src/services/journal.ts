import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useTraceStore } from '@/stores/trace'
import { getAccessToken } from '@/services/http'
import { getPortfolio, type PortfolioItem } from '@/services/portfolio'
import { analyzeInsight, fetchInsightFacts } from '@/services/insights'
import type { InsightAnalyzeResponse } from '@/types/insight'

export function journalDate(at: number) {
  const date = new Date(at)
  if (!(at > 0) || !Number.isFinite(date.getTime())) return '日期未记录'
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('.')
}

export function journalTicket(item: PortfolioItem) {
  const anonymous = item.role === 'anonymous' || item.privacyMode === 'anonymous'
  const at = Date.parse(item.lastJoinedAt || item.firstJoinedAt)
  return {
    title: anonymous ? '匿名活动' : item.title || '未命名活动',
    label: anonymous ? '匿名参与' : item.role === 'organizer' ? '组织活动' : '参与活动',
    at: Number.isFinite(at) ? at : 0,
    count: item.joinedCount > 0 ? item.joinedCount : null,
    url: !anonymous && item.slug && /^[a-zA-Z0-9_-]+$/.test(item.slug) ? `/p/${item.slug}` : '',
  }
}

/** Public route: wait for App's session restoration, then verify the portfolio owner before opening private pages. */
export function useJournal() {
  const auth = useAuthStore()
  const traces = useTraceStore()
  const id = computed(() => auth.user?.id || '')
  const state = ref<'guest' | 'loading' | 'ready' | 'failed'>('guest')
  const tickets = shallowRef<ReturnType<typeof journalTicket>[]>([])
  const consent = ref(false)
  const busy = ref(false)
  const result = shallowRef<InsightAnalyzeResponse>()
  const range = ref('')
  let revision = 0
  let token = ''

  function reset() {
    revision++
    tickets.value = []
    state.value = 'guest'
    consent.value = busy.value = false
    result.value = undefined
    range.value = ''
    token = ''
  }
  function current(version: number) {
    if (version !== revision) return false
    if (token && token === getAccessToken()) return true
    reset()
    state.value = 'failed'
    return false
  }
  async function open() {
    reset()
    const version = revision
    const owner = id.value
    if (!owner) return
    token = getAccessToken()
    if (!current(version)) return
    state.value = 'loading'
    try {
      const portfolio = await getPortfolio()
      if (!current(version)) return
      if (portfolio.userId !== owner) {
        state.value = 'failed'
        return
      }
      tickets.value = portfolio.items.map(journalTicket).sort((a, b) => b.at - a.at)
      state.value = 'ready'
    } catch {
      if (current(version)) state.value = 'failed'
    }
  }
  watch(id, open, { immediate: true, flush: 'sync' })
  function checkSession() {
    if (token) current(revision)
  }
  window.addEventListener('storage', checkSession)
  window.addEventListener('pageshow', checkSession)
  onScopeDispose(() => {
    revision++
    window.removeEventListener('storage', checkSession)
    window.removeEventListener('pageshow', checkSession)
  })

  // Only metadata: never expose a private note, summary, activity ID or user-entered tag.
  const footprints = computed(() =>
    state.value !== 'ready'
      ? []
      : traces
          .list()
          .filter((trace) => trace.userId === id.value)
          .map((trace) => ({
            at: trace.updatedAt,
            days: [...new Set(trace.history?.map((event) => journalDate(event.at)))],
            count: trace.history?.length ?? 0,
          }))
  )

  async function generate() {
    const version = revision
    if (state.value !== 'ready' || !consent.value || busy.value || !current(version)) return
    consent.value = false
    busy.value = true
    result.value = undefined
    range.value = ''
    try {
      const facts = await fetchInsightFacts(365)
      if (!current(version)) return
      if (!facts) throw new Error('Facts unavailable')
      range.value = `${facts.periodStart} — ${facts.periodEnd} · UTC · ${facts.events.length} 条事件`
      if (!facts.events.length) {
        result.value = { status: 'insufficient_data' }
        return
      }
      const analysis = await analyzeInsight(365, { allowQuote: false })
      if (current(version)) result.value = analysis
    } catch {
      if (current(version)) result.value = { status: 'analysis_error' }
    } finally {
      if (version === revision) busy.value = false
    }
  }
  return { id, state, tickets, footprints, consent, busy, result, range, generate, open, checkSession }
}
