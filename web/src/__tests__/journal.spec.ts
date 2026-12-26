import { flushPromises, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import JournalView from '@/views/JournalView.vue'
import { useAuthStore } from '@/stores/auth'
import { useTraceStore } from '@/stores/trace'
import { getPortfolio, type Portfolio } from '@/services/portfolio'
import { fetchInsightFacts, analyzeInsight } from '@/services/insights'
import type { InsightFacts, InsightAnalyzeResponse } from '@/types/insight'

vi.mock('@/services/portfolio', () => ({ getPortfolio: vi.fn() }))
vi.mock('@/services/insights', () => ({ fetchInsightFacts: vi.fn(), analyzeInsight: vi.fn() }))
let pinia: ReturnType<typeof createPinia>
let view: VueWrapper
const user = { id: 'a', displayName: '甲', email: 'a@test.com' }
const portfolio = {
  userId: 'a',
  items: Array.from({ length: 4 }, (_, n) => ({
    title: `票根${n}`,
    slug: `slug${n}`,
    role: n === 1 ? 'anonymous' : 'participant',
    lastJoinedAt: '2026-12-02',
  })),
} as unknown as Portfolio
const facts = { periodStart: '2026-01-01', periodEnd: '2026-12-31', events: [{}] } as InsightFacts
const click = (text: string) =>
  view
    .findAll('button')
    .find((b) => b.text().includes(text))!
    .trigger('click')
async function render() {
  view = mount(JournalView, { global: { plugins: [pinia], stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
}
async function authorize() {
  await click('AI 年鉴')
  await view.get('input').setValue(true)
  await click('生成我的年鉴')
  await flushPromises()
}
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  localStorage.setItem('diy-campus:access-token', 'A')
  useAuthStore().user = { ...user }
  vi.mocked(getPortfolio).mockResolvedValue(portfolio)
  vi.mocked(fetchInsightFacts).mockResolvedValue(facts)
})
afterEach(() => {
  view.unmount()
  disposePinia(pinia)
  localStorage.clear()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

it('访客不读取设备轨迹、账号档案或云端事实，纪念票需确认才移除', async () => {
  useAuthStore().user = null
  localStorage.clear()
  localStorage.setItem(
    'xy:souvenirs:v1:guest',
    JSON.stringify([{ id: 'x', kind: 'poster', title: '手绘展', at: 10000, url: '/print' }])
  )
  const list = vi.spyOn(useTraceStore(), 'list')
  await render()
  await click('本机收藏')
  expect(view.text()).toContain('手绘展')
  await click('移除本机票根')
  expect(view.text()).toContain('手绘展')
  await click('确认移除')
  expect(view.text()).not.toContain('手绘展')
  await click('足迹回看')
  await click('AI 年鉴')
  expect(list).not.toHaveBeenCalled()
  expect(getPortfolio).not.toHaveBeenCalled()
  expect(fetchInsightFacts).not.toHaveBeenCalled()
  expect(view.find('input').exists()).toBe(false)
})
it('票根只用真实档案，匿名不暴露标题与链接，翻页可打印', async () => {
  await render()
  expect(view.text()).toContain('票根0')
  expect(view.text()).toContain('匿名参与')
  expect(view.text()).not.toContain('票根1')
  const urls = view.findAllComponents(RouterLinkStub).map((el) => el.props('to'))
  expect(urls).toContain('/p/slug0')
  expect(urls).not.toContain('/p/slug1')
  await click('下一页')
  expect(view.text()).toContain('票根3')
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  await click('打印本页')
  expect(print).toHaveBeenCalledOnce()
  await click('上一页')
  expect(view.text()).toContain('票根0')
})
it('归属不符不显示票根或请求分析', async () => {
  vi.mocked(getPortfolio).mockResolvedValueOnce({ ...portfolio, userId: 'b' })
  await render()
  expect(view.text()).not.toContain('票根0')
  await click('AI 年鉴')
  expect(view.find('input').exists()).toBe(false)
})
it('按次授权，空数据不分析，重试不带纪念票、摘要或引文', async () => {
  localStorage.setItem(
    'xy:souvenirs:v1:user:a',
    JSON.stringify([{ id: 'z', kind: 'poster', title: '纪念海报', at: 10000, url: '/print' }])
  )
  vi.mocked(fetchInsightFacts).mockResolvedValueOnce({ ...facts, events: [] })
  vi.mocked(analyzeInsight).mockResolvedValueOnce({
    status: 'crisis',
    resources: [{ label: '求助', value: '支持资源' }],
    insight: { title: '错误正文' },
  } as InsightAnalyzeResponse)
  await render()
  await click('AI 年鉴')
  await click('生成我的年鉴')
  expect(fetchInsightFacts).not.toHaveBeenCalled()
  await authorize()
  expect(view.text()).toContain('记录不足')
  expect(analyzeInsight).not.toHaveBeenCalled()
  expect(view.get('button.action').attributes('disabled')).toBeDefined()
  await authorize()
  expect(analyzeInsight).toHaveBeenCalledWith(365, { allowQuote: false })
  expect(view.text()).toContain('支持资源')
  expect(view.text()).not.toContain('错误正文')
})
it('回看只显示本账号记录日期，年鉴正文不显示证据原话，跨窗口令牌变化后合上', async () => {
  localStorage.setItem('diy-campus:trace:v1:a:x', JSON.stringify({ summary: '私有摘要', updatedAt: 1700000000000 }))
  localStorage.setItem('diy-campus:trace:v1:b:y', JSON.stringify({ summary: '他人摘要', updatedAt: 1700000000000 }))
  vi.mocked(analyzeInsight).mockResolvedValueOnce({
    status: 'ok',
    insight: { title: '回看时刻', findings: [{ text: '回看正文', evidence: [{ quote: '私有摘要' }] }] },
  } as unknown as InsightAnalyzeResponse)
  await render()
  await click('足迹回看')
  expect(view.findAll('details')).toHaveLength(1)
  expect(view.text()).not.toContain('私有摘要')
  await authorize()
  expect(view.text()).toContain('回看正文')
  expect(view.text()).not.toContain('私有摘要')
  localStorage.setItem('diy-campus:access-token', 'B')
  window.dispatchEvent(new StorageEvent('storage'))
  await flushPromises()
  expect(view.text()).not.toContain('回看正文')
  expect(view.text()).toContain('私人页面已合上')
})
it('切换账号后不接受迟到的年鉴', async () => {
  let done!: (r: InsightAnalyzeResponse) => void
  vi.mocked(analyzeInsight).mockReturnValueOnce(new Promise((resolve) => (done = resolve)))
  await render()
  await authorize()
  expect(analyzeInsight).toHaveBeenCalledOnce()
  vi.mocked(getPortfolio).mockResolvedValueOnce({ ...portfolio, userId: 'b', items: [] })
  useAuthStore().user = { ...user, id: 'b' }
  done({ status: 'crisis', message: '旧用户内容' })
  await flushPromises()
  await click('AI 年鉴')
  expect(view.text()).not.toContain('旧用户内容')
  expect(view.get('button.action').attributes('disabled')).toBeDefined()
})
