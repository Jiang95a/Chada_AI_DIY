import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { benchmark, periodMetrics, delta, guidance } from '@/services/organizerMetrics'
import OrganizerBenchmark from '@/components/studio/OrganizerBenchmark.vue'
import OrganizerTrend from '@/components/studio/OrganizerTrend.vue'
import PublishedDataView from '@/views/PublishedDataView.vue'
import { useProjectStore } from '@/stores/projects'
import type { AnalyticsSummary } from '@/services/analytics'
const now = Date.parse('2026-12-26T00:01:00Z')
const rows = [
  { date: '2026-12-12', views: 20, submissions: 5 },
  { date: '2026-12-19', views: 25, submissions: 1 },
  { date: '2026-12-25', views: 5, submissions: 0 },
  { date: '2026-12-26', views: 150, submissions: 100 },
]
const summary: AnalyticsSummary = {
  pageViews: 200,
  publishedPages: 2,
  submissions: 106,
  validSubmissions: 100,
  byDay: rows,
  byEventType: {},
  formStarted: 105,
  conversionRate: 0.95,
}
const options = { global: { stubs: { RouterLink: { template: '<a><slot/></a>' } } } }
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})
describe('组织者运营对照', () => {
  it('按完整 UTC 日补空档，排除今天和异常日期，支持乱序输入', () => {
    const result = periodMetrics([...rows, { date: '2026-11-31', views: 88, submissions: 1 }].reverse(), 7, now)
    expect(result.comparable).toBe(true)
    expect(result.current).toMatchObject({ views: 30, submissions: 1, start: '2026-12-19', end: '2026-12-25' })
    expect(result.prior.views).toBe(20)
    expect(result.current.items[1]).toMatchObject({ observed: true, views: 0 })
  })
  it('首条记录之前不假设为零，无基线时不声称百分比增幅', () => {
    expect(periodMetrics(rows, 14, now).comparable).toBe(false)
    expect(periodMetrics([], 7, now).current.covered).toBe(0)
    expect(delta(10, 0)).toBe('新增 10')
    expect(delta(0, 0)).toBe('持平')
    expect(delta(1, 4)).toContain('-75%')
  })
  it('剔除自身算对照中位数，保留零提交，无其他项目时无基准', () => {
    const entries = [0, 3, 9].map((submissionCount, i) => ({ id: String(i), submissionCount }))
    expect(benchmark(entries, '2')).toMatchObject({ median: 1.5, share: 75 })
    expect(benchmark(entries.slice(0, 1), '0')).toMatchObject({ median: null, share: null })
    expect(benchmark([], 'missing')).toBeNull()
  })
  it('来源、指标与明细链接随活动切换，离线不误导', async () => {
    const projects = [0, 3, 9].map((submissionCount, i) => ({
      id: String(i),
      submissionCount,
      document: { title: '活动' + i },
    }))
    const w = mount(OrganizerBenchmark, { ...options, props: { projects, offline: true } })
    expect(w.text()).toContain('本机缓存或示例')
    expect(w.find('a').exists()).toBe(false)
    await w.get('select').setValue('2')
    expect(w.text()).toContain('75%')
    await w.setProps({ offline: false })
    expect(w.get('a').attributes('to')).toBe('/projects/2/analytics')
  })
  it('时段、指标、柱组选中值联动，无记录不显示伪造柱', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    const w = mount(OrganizerTrend, { ...options, props: { summary, projectId: 'x' } })
    expect(w.text()).toContain('+50%')
    await w.get('.metrics button:last-child').trigger('click')
    await w.get('.bars button').trigger('click')
    expect(w.text()).toContain('2026-12-19 · 全部提交 1')
    await w.get('header button:last-child').trigger('click')
    expect(w.findAll('.bars button')).toHaveLength(14)
    expect(w.text()).toContain('暂不计算环比')
    await w.setProps({ summary: { ...summary, byDay: [] } })
    expect(w.find('.bars').exists()).toBe(false)
  })
  it('区分埋点错位和无填写，跳到合适的操作', () => {
    expect(guidance({ ...summary, formStarted: 0 }).target).toBe('records')
    expect(guidance({ ...summary, formStarted: 0, validSubmissions: 0, submissions: 0 }).target).toBe('edit')
  })
  it('参与总览只请求汇总，快速换活动时忽略旧返回', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useProjectStore()
    const source = store.projects[0]!
    store.projects = [1, 2].map((i) => ({
      ...source,
      id: `00000000-0000-4000-8000-00000000000${i}`,
      status: 'published',
      document: { ...source.document, title: '活动' + i, updatedAt: 100 - i },
    }))
    vi.spyOn(store, 'loadProjects').mockResolvedValue(undefined)
    let release!: (r: Response) => void
    const wait = new Promise<Response>((r) => {
      release = r
    })
    const fetch = vi
      .fn()
      .mockReturnValueOnce(wait)
      .mockResolvedValueOnce(Response.json({ data: { total: 12, anonymous: 2, consented: 7 } }))
    vi.stubGlobal('fetch', fetch)
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:any(.*)*', component: PublishedDataView }],
    })
    const w = mount(PublishedDataView, {
      global: { plugins: [pinia, router], stubs: { WorkspaceShell: { template: '<div><slot/></div>' } } },
    })
    await flushPromises()
    await w.findAll('.published-app-list button')[1]!.trigger('click')
    await flushPromises()
    release(Response.json({ data: { total: 99 } }))
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls.every(([url]) => String(url).endsWith('/submissions/summary'))).toBe(true)
    expect(w.get('.participant-privacy-summary').text()).toContain('全部 12 份')
    expect(w.text()).not.toContain('全部 99 份')
    w.unmount()
  })
})
