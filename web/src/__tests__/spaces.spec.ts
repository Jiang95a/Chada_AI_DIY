import { mount, flushPromises } from '@vue/test-utils'
import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useSouvenirs } from '@/services/souvenirs'
import Desk from '@/views/DeskView.vue'
beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})
it('本机票根去重，拒绝外链，切换用户不串号，允许删除', () => {
  const scope = effectScope(),
    auth = useAuthStore(),
    box = scope.run(() => useSouvenirs())!
  const ticket = { id: '1', title: '展映', url: '/print', kind: 'poster' as const }
  expect(box.add(ticket)).toBe(true)
  box.add(ticket)
  expect(box.items.value.length).toBe(1)
  expect(box.add({ ...ticket, url: 'https://example.org' })).toBe(false)
  auth.user = { id: 'abc', displayName: '测试', email: 'a@example.org' }
  expect(box.items.value).toEqual([])
  box.add({ ...ticket, id: '2' })
  auth.user = null
  expect(box.items.value.map((t) => t.id)).toEqual(['1'])
  box.remove('1')
  expect(box.items.value).toEqual([])
  scope.stop()
})
it('游客桌面窗口切换与恢复，不读取云端项目和演示统计', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: Desk }],
  })
  await router.push('/desk')
  const w = mount(Desk, { global: { plugins: [createPinia(), router] } })
  await flushPromises()
  expect(w.find('a[href="/canvas"]').exists()).toBe(true)
  const buttons = w.findAll('nav button')
  await buttons[2]!.trigger('click')
  expect(w.text()).toContain('登录后查看数据观测站')
  await buttons[2]!.trigger('click')
  expect(w.get('.front').text()).toContain('创作启动台')
  expect(fetch).not.toHaveBeenCalled()
  w.unmount()
})
