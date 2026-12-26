import { it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { useAuthStore } from '@/stores/auth'
import { useStudioSession } from '@/services/studioSession'
import { listBoards, readBoard, deleteBoard, saveBoard } from '@/services/studioVault'
import { askAgent } from '@/services/agent'
vi.mock('@/services/agent', async (orig) => ({
  ...(await orig<typeof import('@/services/agent')>()),
  askAgent: vi.fn(),
}))
const pinia = createPinia()
beforeEach(() => {
  localStorage.clear()
  setActivePinia(pinia)
  useAuthStore().user = { id: 'studio', displayName: '测试', email: 'test@example.org' }
})
afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
})
async function setup(path = '/canvas') {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/canvas', component: {} }] })
  await router.push(path)
  let session!: ReturnType<typeof useStudioSession>
  const view = mount(
    {
      setup() {
        session = useStudioSession()
        return () => null
      },
    },
    { global: { plugins: [router, pinia] } }
  )
  return { session, view, router }
}
it('改名、采纳、保存、恢复与多窗口冲突', async () => {
  const { session: s, view, router } = await setup()
  s.title.value = '星空招新'
  s.run()
  s.decision()
  expect(s.save()).toBe(true)
  await flushPromises()
  const first = listBoards('studio')[0]!
  expect(router.currentRoute.value.query.board).toBe(first.id)
  expect(listBoards('other')).toEqual([])
  expect(readBoard(first.content).doc?.title).toBe('星空招新')
  view.unmount()
  const next = await setup('/canvas?board=' + first.id)
  expect(next.session.current.value?.title).toBe('星空招新')
  expect(next.session.accepted.value).toBe(true)
  saveBoard('studio', readBoard(first.content), first)
  expect(next.session.save()).toBe(false)
  expect(next.session.info.value).toContain('其他窗口')
  expect(next.session.save(true)).toBe(true)
  expect(listBoards('studio')).toHaveLength(2)
  expect(() => deleteBoard('studio', first)).toThrow()
  next.view.unmount()
})
it('连接要求让下游失效，重新规划并可撤销重做', async () => {
  const { session: s, view } = await setup()
  s.graph.value.nodes.push({ id: 'n1', kind: 'constraint', title: '人数', text: '限额 12 人', x: 2, y: 3 })
  s.graph.value.edges.push({ from: 'n1', to: '0' })
  expect(s.current.value).toBeUndefined()
  s.run()
  s.decision()
  expect(s.accepted.value).toBe(true)
  s.step(s.cursor.value - 1)
  expect(s.accepted.value).toBe(false)
  s.step(s.cursor.value + 1)
  expect(s.accepted.value).toBe(true)
  expect(s.context.value).toContain('限额 12 人')
  view.unmount()
})
it('AI 候选不自动写稿，丢弃后原稿保持不变', async () => {
  const { session: s, view } = await setup()
  const old = s.current.value
  const response = {
    reply: JSON.stringify({
      title: '光影展',
      pages: [{ name: '展览', role: 'home', blocks: [{ type: 'heading', props: { text: '你好' } }] }],
    }),
    flags: [],
    threadId: 't',
    toolCalls: [{ name: 'lookup', result: '非公开正文' }],
    latencyMs: 42,
    ragHits: 0,
    execution: {
      model_calls: 1,
      graph_ms: 35,
      review_ms: 4,
      preparation_ms: 3,
      document_ready: true,
      retrieval: 'empty' as const,
    },
  }
  vi.mocked(askAgent).mockResolvedValue(response)
  await s.generate()
  expect(s.proposal.value?.doc.title).toBe('光影展')
  expect(s.proposal.value?.stages.map((stage) => stage.ms)).toEqual([3, 35, 4])
  expect(s.proposal.value?.stages[0]?.detail).toBe('未命中资料')
  expect(s.proposal.value?.stages[1]?.detail).toContain('lookup')
  expect(JSON.stringify(s.proposal.value)).not.toContain('非公开正文')
  expect(s.current.value).toBe(old)
  s.cancel()
  expect(s.current.value).toBe(old)
  await s.generate()
  s.acceptAI()
  expect(s.current.value?.title).toBe('光影展')
  s.step(0)
  expect(s.current.value?.title).toBe(old?.title)
  view.unmount()
})
