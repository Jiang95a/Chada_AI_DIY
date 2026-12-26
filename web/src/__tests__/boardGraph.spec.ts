import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import CanvasStage from '@/components/studio/CanvasStage.vue'
import { contextFor, contribution, defaultGraph, parseGraph, type BoardGraph } from '@/services/boardGraph'

function sample() {
  const graph = defaultGraph()
  graph.nodes.push(
    { id: 'n1', kind: 'constraint', title: '范围', text: '仅限校内', x: 0, y: 20 },
    { id: 'n2', kind: 'copy', title: '主题', text: '春日集市', x: 80, y: 30 },
    { id: 'n3', kind: 'note', title: '草稿', text: '临时想法', x: 20, y: 30 },
    { id: 'n4', kind: 'copy', title: '参考', text: '仅参考', x: 20, y: 10 }
  )
  graph.edges.push(
    { from: 'n1', to: '0' },
    { from: 'n2', to: 'n1' },
    { from: 'n2', to: '1' },
    { from: 'n3', to: '1' },
    { from: 'n4', to: '2' }
  )
  return graph
}

describe('创作画布数据', () => {
  it('严格往返、按依赖顺序合并且共享上游只出现一次，断开后重新计算', () => {
    const original = sample()
    const graph = parseGraph(original)
    expect(graph).toEqual(original)
    expect(contextFor(graph)).toBe('文案：春日集市\n约束：仅限校内')
    expect(contribution(graph).inputs.size).toBe(3)
    graph.edges.shift()
    expect(contextFor(graph)).toBe('文案：春日集市')
    expect(original.edges).toHaveLength(5)
    Object.assign(graph.nodes[7]!, { text: '稿'.repeat(496) + '😊' })
    expect(contextFor(graph)).toBe('文案：' + '稿'.repeat(496))
  })
  it('拒绝缺失节点、额外字段、错误类型、越界数据、重复或悬空边、自环、跨主流程环', () => {
    const graph = sample()
    const bad = [
      null,
      {},
      { ...graph, extra: 1 },
      { ...graph, nodes: [] },
      { ...graph, nodes: [...graph.nodes, graph.nodes[6]] },
      ...[
        { id: '1' },
        { kind: 'invalid' },
        { x: NaN },
        { y: Infinity },
        { x: -10001 },
        { text: 7 },
        { title: ' ' },
        { title: '长'.repeat(33) },
        { text: '长'.repeat(501) },
      ].map((change) => ({ ...graph, nodes: graph.nodes.map((n, i) => (i === 6 ? { ...n, ...change } : n)) })),
      ...[
        ['0', '1'],
        ['n1', '0'],
        ['n1', 'n2'],
        ['n2', 'n2'],
        ['n2', 'n5'],
        ['4', 'n2'],
      ].map(([from, to]) => ({ ...graph, edges: [...graph.edges, { from, to }] })),
    ]
    for (const value of bad) expect(() => parseGraph(value)).toThrow()
  })
})

describe('画布编辑', () => {
  it('无外部模型保留六个槽位和固定连线，支持创建、改名、移动、连线和重排', async () => {
    const wrap = mount(CanvasStage, { props: { states: ['就绪'] }, slots: { 0: '首个槽位', 5: '末个槽位' } })
    await nextTick()
    expect(wrap.findAll('article')).toHaveLength(6)
    expect(wrap.text()).toContain('首个槽位')
    expect(wrap.text()).toContain('末个槽位')
    expect(wrap.get('header span').text()).toBe('就绪')
    expect(wrap.findAll('.wire')).toHaveLength(5)
    const latest = () => wrap.emitted<[BoardGraph]>('update:graph')!.slice(-1)[0]![0]
    const port = (id: string) => wrap.get(`[data-node="${id}"] .port`)
    await wrap.get('[aria-label="添加文案"]').trigger('click')
    await wrap.get('[aria-label="节点名称"]').setValue('新主题')
    await wrap.get('.draft').setValue('欢迎参加')
    await port('n1').trigger('click')
    await port('0').trigger('click')
    expect(contextFor(latest())).toEqual('文案：欢迎参加')
    expect(wrap.find('.wire[data-kind=input]').exists()).toBe(true)
    const before = wrap.get('.wire[data-kind=input]').attributes('d')
    await wrap.get('[data-node="n1"] header').trigger('keydown', { key: 'ArrowLeft' })
    expect(wrap.get('.wire[data-kind=input]').attributes('d')).not.toBe(before)
    const header = wrap.get('[data-node="n1"] header')
    const stage = wrap.get('.stage')
    const event = { pointerId: 1, button: 0, clientX: 10, clientY: 15 }
    header.element.dispatchEvent(new PointerEvent('pointerdown', event))
    stage.element.dispatchEvent(new PointerEvent('pointermove', { ...event, clientY: 60 }))
    stage.element.dispatchEvent(new PointerEvent('pointerup', event))
    await nextTick()
    expect(latest().nodes[6]!.y).toBeGreaterThan(-368)
    await wrap
      .findAll('button')
      .find((b) => b.text() === '重排')!
      .trigger('click')
    expect(wrap.get('.wire[data-kind=input]').attributes('d')).toBe(before)
    expect(latest().nodes[6]).toMatchObject({ title: '新主题', text: '欢迎参加' })
    await port('1').trigger('click')
    await port('n1').trigger('click')
    expect(wrap.text()).toContain('环路')
    await header.trigger('keydown', { key: 'Escape' })
    await wrap.get('[aria-expanded]').trigger('click')
    await wrap
      .findAll('button')
      .find((b) => b.text() === '断开')!
      .trigger('click')
    expect(contextFor(latest())).toBe('')
    wrap.unmount()
  })
  it('聚焦、平移与缩放只影响视口，外部载入后更新节点和参考连线', async () => {
    const wrap = mount(CanvasStage, { props: { states: [], graph: defaultGraph() } })
    await nextTick()
    const world = wrap.get('.world')
    const before = world.attributes('style')
    await wrap.get('[aria-label="聚焦节点"]').setValue('3')
    expect(world.attributes('style')).not.toBe(before)
    const scale = wrap.get('output').text()
    await wrap.get('[aria-label="放大"]').trigger('click')
    expect(wrap.get('output').text()).not.toBe(scale)
    const stage = wrap.get('.stage')
    const event = { pointerId: 1, button: 0, clientX: 10, clientY: 15 }
    const current = world.attributes('style')
    stage.element.dispatchEvent(new PointerEvent('pointerdown', event))
    stage.element.dispatchEvent(new PointerEvent('pointermove', { ...event, clientX: 60 }))
    stage.element.dispatchEvent(new PointerEvent('pointerup', event))
    await nextTick()
    expect(world.attributes('style')).not.toBe(current)
    expect(wrap.emitted('update:graph')).toBeUndefined()
    await wrap.setProps({ graph: sample() })
    expect(wrap.findAll('.wire[data-kind=reference]')).toHaveLength(2)
    expect(wrap.findAll('.wire[data-kind=input]')).toHaveLength(3)
    await wrap
      .findAll('button')
      .find((b) => b.text() === '列表模式')!
      .trigger('click')
    expect(wrap.get('.stage').classes()).toContain('stacked')
    wrap.unmount()
  })
  it('窄屏双向模型使用下拉连接，注释只作参考，删除同步清理边', async () => {
    vi.stubGlobal('innerWidth', 390)
    try {
      const model = ref(defaultGraph())
      const wrap = mount(CanvasStage, {
        props: {
          states: [],
          graph: model.value,
          'onUpdate:graph': (next: BoardGraph) => {
            model.value = next
            void wrap.setProps({ graph: next })
          },
        },
      })
      await nextTick()
      expect(wrap.get('.stage').classes()).toContain('stacked')
      await wrap.get('[aria-label="添加注释"]').trigger('click')
      await wrap.get('.draft').setValue('仅内部使用')
      await wrap.get('[data-node="n1"] .port').trigger('click')
      await wrap.get('[aria-label="连接目标"]').setValue('1')
      expect(model.value.edges).toEqual([{ from: 'n1', to: '1' }])
      expect(contextFor(model.value)).toBe('')
      expect(wrap.text()).toContain('参考关联')
      await wrap.get('.creative button').trigger('click')
      expect(model.value).toEqual(defaultGraph())
      wrap.unmount()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
