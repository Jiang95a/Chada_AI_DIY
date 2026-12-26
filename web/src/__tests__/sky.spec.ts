import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import Sky from '@/views/SkyCampusView.vue'
import { places, locate } from '@/world/places'
import { createRoom } from '@/world/rooms'
import { campus } from '@/world/archipelago'
import { createWhale } from '@/world/whale'
import { askAgent } from '@/services/agent'
vi.mock('@/services/agent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/agent')>()),
  askAgent: vi.fn(),
}))
afterEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})
async function open() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: Sky }],
  })
  await router.push('/sky')
  const w = mount(Sky, { global: { plugins: [router] } })
  await flushPromises()
  return w
}
it.each([
  ['我想办一场校园短片放映夜', 'AI 工坊'],
  ['打开 AI 创作画布', 'AI 工坊'],
  ['设计电影放映夜的报名表', 'AI 工坊'],
  ['参加校园短片放映夜', '校园图书馆'],
  ['画一张放映夜海报', '创意工作室'],
  ['看看我的活动记录', '记忆博物馆'],
  ['去深夜放映厅看海报', '深夜放映厅'],
])('屿鲸按任务指路 %s', (input, name) => {
  expect(places[locate(input)]?.name).toBe(name)
})
it('完整一圈中车厢与所有浮岛边缘保持净空', () => {
  const map = campus()
  const cabin = map.group.getObjectByName('campus-cabin')!
  let closest = Infinity
  for (let frame = 0; frame < 550; frame++) {
    map.animate(frame / 10)
    for (const island of map.islands) {
      closest = Math.min(
        closest,
        Math.hypot(cabin.position.x - island.position.x, cabin.position.z - island.position.z)
      )
    }
  }
  expect(closest).toBeGreaterThan(2.09 + 0.72)
})
it('七座浮岛、十四个物件锚点和屿鲸均可独立构建', () => {
  const map = campus()
  expect(map.islands).toHaveLength(7)
  map.animate(23)
  places.forEach((p, i) => {
    const room = createRoom(i)
    expect(room.anchors).toHaveLength(p.objects.length)
    expect(room.anchors.every((v) => v.toArray().every(Number.isFinite))).toBe(true)
    expect(locate(p.name)).toBe(i)
  })
  const whale = createWhale()
  whale.animate(1, 'travel')
  whale.animate(2, 'happy')
  expect(whale.group.children.length).toBeGreaterThan(0)
})
it('轻量版可进入所有房间，游客不发请求', async () => {
  const w = await open()
  expect(w.find('.fallback').exists()).toBe(true)
  for (const [i, button] of w.findAll('nav button').entries()) {
    await button.trigger('click')
    await flushPromises()
    expect(w.get('h1').text()).toBe(places[i]!.name)
    for (const [j, a] of w.findAll('.actions a').entries()) {
      const url = new URL(a.attributes('href')!, 'https://example.org')
      expect(url.searchParams.get('fromIsland')).toBe(places[i]!.name)
      url.searchParams.delete('fromIsland')
      expect(url.pathname + url.search).toBe(places[i]!.objects[j]![2])
    }
  }
  await w.get('.heading button').trigger('click')
  await flushPromises()
  await w.get('input').setValue('找实习')
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(w.get('h1').text()).toBe('生涯天文馆')
  expect(askAgent).not.toHaveBeenCalled()
  w.unmount()
})
it('拒绝非站点的模型回答，用户改选时丢弃旧响应', async () => {
  localStorage.setItem('diy-campus:access-token', 'mock')
  const w = await open()
  const response = { reply: '{"name":"未知站点"}', flags: [], toolCalls: [], threadId: '1', latencyMs: 1, ragHits: 0 }
  vi.mocked(askAgent).mockResolvedValueOnce(response)
  await w.get('input').setValue('附近有什么')
  await w.get('form button[type=button]').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('AI 暂时无法指路')
  let resolve!: (data: typeof response) => void
  vi.mocked(askAgent).mockReturnValueOnce(
    new Promise((r) => {
      resolve = r
    })
  )
  await w.get('form button[type=button]').trigger('click')
  await w.get('nav button').trigger('click')
  await flushPromises()
  resolve({ ...response, reply: '{"name":"心晴咖啡馆"}' })
  await flushPromises()
  expect(w.get('h1').text()).toBe('创意工作室')
  w.unmount()
})
