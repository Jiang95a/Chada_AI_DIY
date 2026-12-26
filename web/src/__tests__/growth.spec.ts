import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia, disposePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useTraceStore } from '@/stores/trace'
import { emptyTrace, type ParticipantTrace } from '@/types/trace'
import { buildGrowth, localEvents, isSource, utcDay } from '@/services/growth'
import { fetchRemoteTrace, saveRemoteTrace } from '@/services/traces'
import { fetchInsightFacts, analyzeInsight } from '@/services/insights'
import type { InsightFacts, InsightEvent } from '@/types/insight'
import TraceTimelineView from '@/views/TraceTimelineView.vue'

vi.mock('@/services/traces', () => ({
  fetchRemoteTrace: vi.fn(),
  fetchRemoteTraceList: vi.fn(async () => []),
  saveRemoteTrace: vi.fn(),
  deleteRemoteTrace: vi.fn(),
}))
vi.mock('@/services/insights', () => ({ fetchInsightFacts: vi.fn(), analyzeInsight: vi.fn() }))
const at = Date.parse('2026-12-01T00:00:00Z')
const event: InsightEvent = {
  activityId: 'campus',
  activityTitle: '校园游园会',
  source: 'activity',
  kind: 'input',
  at,
  tags: ['交流', '交流'],
  summary: '第一次举手',
}
const facts: InsightFacts = {
  periodStart: '2026-12-01',
  periodEnd: '2026-12-30',
  generatedAt: '',
  activityCount: 1,
  formCount: 0,
  eventCount: 1,
  traceCount: 1,
  tagCounts: { 交流: 1 },
  activities: [],
  forms: [],
  events: [event],
}
const user = { id: 'user-a', email: 'a@example.org', displayName: '甲' }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('成长航线', () => {
  it('按 UTC 日切分，空档不补记录，主题按事件去重', () => {
    const records = [at - 1, at, at + 86400000 * 30 - 1, at + 86400000 * 30].map((t) => ({ ...event, at: t }))
    const result = buildGrowth(records, 30, '2026-12-30')
    expect(result.buckets.map((b) => b.events.length)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 1])
    expect(result.topics).toEqual([['交流', 2]])
    expect(utcDay(result.inPeriod[0]!.at)).toBe('2026-12-30')
    expect(buildGrowth(records, 365, '2026-12-30').buckets.flatMap((b) => b.events)).toHaveLength(3)
  })
  it('不把便签和私有原话拼进本机图表或 AI 引文', () => {
    const trace = emptyTrace('user-a', 'a')
    trace.summary = '私人摘要'
    trace.notes = [{ text: '私有便签', at, activityId: 'a' }]
    const data = JSON.stringify(localEvents([trace]))
    expect(data).not.toContain('私人摘要')
    expect(data).not.toContain('私有便签')
    const evidence = { at: '2026-12-01', activityTitle: event.activityTitle, quote: '举手' }
    expect(isSource(event, evidence)).toBe(true)
    expect(isSource({ ...event, at: at - 1 }, evidence)).toBe(false)
    expect(isSource({ ...event, activityTitle: '另一场' }, evidence)).toBe(false)
    expect(isSource({ ...event, summary: '无关' }, evidence)).toBe(false)
  })
})

describe('回看时段与账号边界', () => {
  let pinia: ReturnType<typeof createPinia>
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    localStorage.setItem('diy-campus:access-token', 'session-a')
    useAuthStore().user = { ...user }
  })
  afterEach(() => {
    disposePinia(pinia)
    localStorage.clear()
    vi.useRealTimers()
    vi.clearAllMocks()
  })
  it('按主题、时间定位原轨迹时恢复被过滤条目，不把摘要复制到图中', async () => {
    localStorage.setItem(
      'diy-campus:trace:v1:user-a:campus',
      JSON.stringify({ ...emptyTrace(user.id, 'campus'), summary: '私有摘要' })
    )
    vi.mocked(fetchInsightFacts).mockResolvedValueOnce({
      ...facts,
      events: [event, { ...event, at: at + 86400000 * 7, tags: ['睡眠'] }],
    })
    const view = mount(TraceTimelineView, {
      attachTo: document.body,
      global: { plugins: [pinia], stubs: { RouterLink: true } },
    })
    await flushPromises()
    await view.get('.trace-hero-actions button').trigger('click')
    expect(view.find('.trace-item').exists()).toBe(false)
    await view
      .findAll('.topics button')
      .find((button) => button.text().includes('交流'))!
      .trigger('click')
    await view.get('.chart button').trigger('click')
    expect(view.findAll('.atlas li')).toHaveLength(1)
    expect(view.get('.atlas').text()).not.toContain('私有摘要')
    await view.get('.atlas li button').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(view.get('.trace-item').element)
    expect(view.get('.trace-item').text()).toContain('私有摘要')
    view.unmount()
  })
  it('换账号时清除内存、取消延迟上传，并丢弃旧请求', async () => {
    vi.useFakeTimers()
    const store = useTraceStore()
    store.updateSummary('a', '旧用户的摘要')
    const old = deferred<ParticipantTrace>()
    vi.mocked(fetchRemoteTrace).mockReturnValueOnce(old.promise)
    const request = store.absorbNote('b', 'mental', { text: '旧账号便签' })
    useAuthStore().user = { ...user, id: 'user-b' }
    old.resolve({ ...emptyTrace(user.id, 'b'), summary: '旧用户的远端摘要' })
    await request
    await vi.advanceTimersByTimeAsync(1500)
    expect(store.list()).toEqual([])
    expect(saveRemoteTrace).not.toHaveBeenCalled()
    expect(localStorage.getItem('diy-campus:trace:v1:user-b:b')).toBeNull()
    useAuthStore().user = { ...user }
    expect(store.list()[0]?.summary).toBe('旧用户的摘要')
  })
  it('新设备首次加载较早的云端轨迹，登出立即清空', async () => {
    const store = useTraceStore()
    vi.mocked(fetchRemoteTrace).mockResolvedValueOnce({ ...emptyTrace(user.id, 'b'), updatedAt: at, summary: '旧记录' })
    await store.load('b')
    expect(store.get('b')?.summary).toBe('旧记录')
    localStorage.removeItem('diy-campus:access-token')
    window.dispatchEvent(new CustomEvent('auth-expired'))
    expect(store.list()).toHaveLength(0)
  })
  it('云端时段切换时忽略晚到的结果，复位引用授权，点击依据定位同日事件', async () => {
    const slow = deferred<InsightFacts>()
    vi.mocked(fetchInsightFacts)
      .mockResolvedValueOnce(facts)
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(facts)
    vi.mocked(analyzeInsight).mockResolvedValueOnce({
      status: 'ok',
      insight: {
        title: '活动回看',
        findings: [{ text: '你的记录', evidence: [{ at: '2026-12-01', activityTitle: event.activityTitle }] }],
        nextStep: '',
        change: '',
        question: '',
        confidence: 'medium',
        visualPreset: '',
        limits: '',
      },
    })
    const view = mount(TraceTimelineView, { global: { plugins: [pinia], stubs: { RouterLink: true } } })
    await flushPromises()
    await view.get('input[type=checkbox]').setValue(true)
    await view.findAll('.period button')[1]!.trigger('click')
    await view.findAll('.period button')[2]!.trigger('click')
    slow.resolve({ ...facts, activityCount: 99 })
    await flushPromises()
    expect(view.text()).not.toContain('99 场')
    await view.get('.trace-review-btn').trigger('click')
    await flushPromises()
    expect(analyzeInsight).toHaveBeenCalledWith(365, { allowQuote: false })
    await view.get('.trace-review-evidence button').trigger('click')
    expect(view.get('.selection').text()).toContain('回看依据 · 2026-12-01 · 校园游园会 · 1 条')
    useAuthStore().user = null
    await flushPromises()
    expect(view.text()).not.toContain('校园游园会')
    view.unmount()
  })
})
