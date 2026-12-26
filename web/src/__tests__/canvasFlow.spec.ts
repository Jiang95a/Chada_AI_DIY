import { describe, expect, it, beforeEach, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import { useCanvasFlow } from '@/services/canvasFlow'
import CanvasView from '@/views/CanvasView.vue'
import CanvasStage from '@/components/studio/CanvasStage.vue'

const mocks = vi.hoisted(() => ({ ask: vi.fn(), create: vi.fn(), push: vi.fn() }))
vi.mock('@/services/agent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/agent')>()),
  askAgent: mocks.ask,
}))
vi.mock('@/stores/projects', () => ({
  useProjectStore: () => ({ createProjectRemote: mocks.create }),
  isLocalDraft: () => false,
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }), RouterLink: { template: '<a><slot/></a>' } }))
const reply = { reply: '{"advice":"提供选填方式"}', flags: [], toolCalls: [], ragHits: 0, latencyMs: 123 }
beforeEach(() => vi.resetAllMocks())

describe('心屿同行画布', () => {
  it('采纳真实修改并复测，撤销还原，改标题或需求丢弃过期结果', async () => {
    const scope = effectScope()
    const flow = scope.run(useCanvasFlow)!
    const original = JSON.stringify(flow.current.value)
    expect(flow.result.value?.count).toBe(3)
    expect(mocks.ask).not.toHaveBeenCalled()
    flow.toggleDecision()
    expect(flow.result.value?.count).toBe(4)
    flow.toggleDecision()
    expect(JSON.stringify(flow.current.value)).toBe(original)
    flow.toggleDecision()
    flow.title.value = '新标题'
    expect(flow.accepted.value).toBe(false)
    expect(flow.result.value).toBeUndefined()
    flow.run()
    expect(flow.current.value?.title).toBe('新标题')
    flow.brief.value = '   '
    flow.run()
    expect(flow.plan.value).toBeUndefined()
    expect(flow.current.value).toBeUndefined()
    scope.stop()
  })
  it('AI 只收到匿名计数，拒绝不合规回答，旧请求不覆盖新结果', async () => {
    const scope = effectScope()
    const flow = scope.run(useCanvasFlow)!
    flow.brief.value = '私人备注ABC123，校园摄影社招新，联系方式 13800000000'
    flow.run()
    let finish!: (value: typeof reply) => void
    mocks.ask
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve
        })
      )
      .mockResolvedValueOnce(reply)
    const old = flow.review()
    expect(JSON.stringify(mocks.ask.mock.calls)).not.toMatch(/ABC123|13800000000|摄影社|联系方式/)
    expect(mocks.ask.mock.calls[0]?.[0]).toContain('必填冲突数')
    flow.toggleDecision()
    expect(flow.pending.value).toBe(false)
    await flow.review()
    finish({ ...reply, reply: '{"advice":"旧建议"}' })
    await old
    expect(flow.report.value?.suggestion).toBe('提供选填方式')
    mocks.ask.mockResolvedValueOnce({ ...reply, flags: ['blocked'] })
    await flow.review()
    expect(flow.report.value).toBeUndefined()
    expect(flow.failed.value).toBe(true)
    expect(flow.current.value).toBeDefined()
    scope.stop()
  })
  it('切换列表与缩放，不经采纳无法创建；创建使用实际文档并跳转', async () => {
    const view = mount(CanvasView, { global: { plugins: [createPinia()] } })
    await nextTick()
    const button = (text: string) => view.findAll('button').find((b) => b.text().includes(text))!
    expect(view.findAll('article')).toHaveLength(6)
    expect(view.findAll('.wire')).toHaveLength(5)
    const initial = view.get('output').text()
    await view.get('[aria-label="放大"]').trigger('click')
    expect(view.get('output').text()).not.toBe(initial)
    await button('列表模式').trigger('click')
    expect(view.find('.stacked').exists()).toBe(true)
    expect(button('创建项目').attributes('disabled')).toBeDefined()
    await button('采纳修改').trigger('click')
    mocks.create.mockResolvedValueOnce({ id: 'new-id' })
    await button('创建项目').trigger('click')
    await flushPromises()
    expect(mocks.create).toHaveBeenCalledTimes(1)
    expect(mocks.create.mock.calls[0]?.[0].document.pages.length).toBeGreaterThan(1)
    expect(mocks.push).toHaveBeenCalledWith('/editor/new-id')
    view.unmount()
  })
  it('平移只改变视口，拖动节点同步更新连线', async () => {
    const canvas = mount(CanvasStage, { props: { states: [] } })
    await nextTick()
    const stage = canvas.get('.stage')
    Object.defineProperty(stage.element, 'setPointerCapture', { value: vi.fn() })
    const gesture = { button: 0, pointerId: 1, clientX: 12, clientY: 15 }
    const path = canvas.get('.wire').attributes('d')
    const transform = canvas.get('.world').attributes('style')
    stage.element.dispatchEvent(new PointerEvent('pointerdown', gesture))
    stage.element.dispatchEvent(new PointerEvent('pointermove', { ...gesture, clientX: 43 }))
    stage.element.dispatchEvent(new PointerEvent('pointerup', gesture))
    await nextTick()
    expect(canvas.get('.world').attributes('style')).not.toBe(transform)
    expect(canvas.get('.wire').attributes('d')).toBe(path)
    canvas.get('header').element.dispatchEvent(new PointerEvent('pointerdown', gesture))
    stage.element.dispatchEvent(new PointerEvent('pointermove', { ...gesture, clientY: 30 }))
    stage.element.dispatchEvent(new PointerEvent('pointerup', gesture))
    await nextTick()
    expect(canvas.get('.wire').attributes('d')).not.toBe(path)
    canvas.unmount()
  })
  it('窄屏自动排列为列表', async () => {
    vi.stubGlobal('innerWidth', 390)
    try {
      const stage = mount(CanvasStage, { props: { states: [] } })
      await nextTick()
      expect(stage.get('.stage').classes()).toContain('stacked')
      stage.unmount()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
