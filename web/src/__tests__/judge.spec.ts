import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { it, expect, afterEach, vi } from 'vitest'
import Journey from '@/views/JourneyView.vue'
import ModelCheck from '@/components/studio/ModelCheck.vue'
const respond = (data: unknown) => Response.json({ data })
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})
it('游客体验即使已登录也不调用模型，重开清除活动和剧场记录', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/experience', component: Journey },
      { path: '/', component: Journey },
    ],
  })
  await router.push('/experience?demo=1&visit=unknown')
  localStorage.setItem('diy-campus:access-token', 'test')
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const w = mount(Journey, { global: { plugins: [router] } })
  expect(w.text()).toContain('游客体验 · 本地模拟')
  expect(w.text()).toContain('第 1 / 3 步')
  await w.get('select').setValue('心理社团招新')
  expect(w.get('.reef-head h2').text()).toBe('心理社团招新')
  await w.get('.demo-next button').trigger('click')
  await flushPromises()
  await w.get('.choice').trigger('click')
  await w.get('.choice').trigger('click')
  expect(w.text()).not.toContain('AI 续写一幕')
  expect(w.text()).toContain('已探索 1 条对话')
  await w.get('header button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('已探索 0 条对话')
  expect(w.get('.reef-head h2').text()).toBe('新生见面会')
  expect(fetch).not.toHaveBeenCalled()
  w.unmount()
})
it('在线检查未配置时只探活，不花费模型请求', async () => {
  localStorage.setItem('diy-campus:access-token', 'test')
  const fetch = vi.fn().mockResolvedValue(respond({ ok: true, configured: false }))
  vi.stubGlobal('fetch', fetch)
  const w = mount(ModelCheck)
  expect(fetch).not.toHaveBeenCalled()
  await w.get('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('模型未配置')
  expect(fetch).toHaveBeenCalledTimes(1)
})
it.each([0, 1])('检查使用实际响应契约：续幕模型调用 %i 次', async (calls) => {
  localStorage.setItem('diy-campus:access-token', 'test')
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(respond({ ok: true, configured: true }))
    .mockResolvedValueOnce(
      respond({
        execution: { model_calls: 1 },
        reply: JSON.stringify({ pages: [{ name: '报名', blocks: [{ type: 'form', props: { fields: [] } }] }] }),
      })
    )
    .mockResolvedValueOnce(
      respond({
        execution: { model_calls: calls },
        reply: JSON.stringify({
          opening: '周末怎么安排？',
          choices: [
            { line: '出门走走', reply: '好啊。' },
            { line: '在宿舍学习', reply: '也不错。' },
          ],
        }),
      })
    )
  vi.stubGlobal('fetch', fetch)
  const w = mount(ModelCheck)
  await w.get('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('活动生成通过')
  expect(w.text()).toContain(calls ? '剧场续写通过' : '剧场续写未通过')
  expect(fetch).toHaveBeenCalledTimes(3)
})
