import { afterEach, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import IslandStage from '@/components/public/IslandStage.vue'

afterEach(() => vi.unstubAllGlobals())

it('没有 WebGL 时静态海岛保留地标入口，支持键盘退出导览', async () => {
  vi.stubGlobal('WebGL2RenderingContext', undefined)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: IslandStage }],
  })
  await router.push('/')
  const view = mount(IslandStage, {
    attachTo: document.body,
    props: { night: false, paused: true },
    global: { plugins: [router] },
  })
  expect(view.get('img').attributes('src')).toBe('/island.webp')
  expect(view.find('.orbit-controls').exists()).toBe(false)
  expect(view.findAll('.island-pin').map((link) => link.attributes('href'))).toEqual([
    '/experience',
    '/resources',
    '/trace',
  ])
  await view.setProps({ night: true })
  expect(view.find('.beacon').exists()).toBe(true)
  for (const [index, url] of ['/experience?visit=theatre', '/resources', '/trace'].entries()) {
    const stop = view.findAll('.tour-nav button')[index]!
    await stop.trigger('click')
    expect(stop.attributes('aria-pressed')).toBe('true')
    expect(view.get('.stop-card a').attributes('href')).toBe(url)
    await view.get('.stop-card button').trigger('keydown', { key: 'Escape' })
    expect(view.find('.stop-card').exists()).toBe(false)
    expect(document.activeElement).toBe(stop.element)
  }
  view.unmount()
})
