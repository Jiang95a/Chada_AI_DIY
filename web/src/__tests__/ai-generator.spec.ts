import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import { appRoutes } from '@/router'

/**
 * 这两个功能是「点了有没有反应」型的，光看代码不算数，得真挂载一次：
 *   1. 心晴模板 —— 从死锚点改成真路由，页面上要真有 4 张模板卡
 *   2. AI 生成 —— 左侧栏按钮要进入独立的全屏生成页
 */

async function mountAt(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(App, { global: { plugins: [createPinia(), router] } })
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await flushPromises()
  return wrapper
}

describe('心晴模板与 AI 生成页面', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    localStorage.clear()
    // 路由守卫要求登录态，这里塞一个假 token 只为过门（不发请求）
    localStorage.setItem('diy-campus:access-token', 'test-token')
    // 明确模拟后端离线，验证模板与 AI 的本地降级链，避免假 token 触发 401 跳登录。
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('模板页渲染 4 张模板卡', async () => {
    const wrapper = await mountAt('/templates')
    expect(wrapper.findAll('.template-card').length).toBe(4)
    expect(wrapper.text()).toContain('用这个模板创建')
    wrapper.unmount()
  })

  it('左侧栏「心晴模板」是真链接，不是死锚点', async () => {
    const wrapper = await mountAt('/projects')
    const hrefs = wrapper.findAll('a.workspace-nav-item').map((node) => node.attributes('href'))
    expect(hrefs).toContain('/templates')
    expect(hrefs.some((href) => String(href).includes('#'))).toBe(false)
    wrapper.unmount()
  })

  it('左侧栏「AI 生成」进入独立创作页', async () => {
    const wrapper = await mountAt('/projects')
    expect(wrapper.find('.ai-page').exists()).toBe(false)

    const aiButton = wrapper.find('.workspace-nav-item.is-ai')
    expect(aiButton.exists()).toBe(true)
    await aiButton.trigger('click')

    // 路由是懒加载的（studio.routes.ts 里 component 写成 () => import(...)），
    // 点一下不会同步渲染：动态 import 还没 resolve 时 DOM 是空的。
    // 单靠 flushPromises 只能冲掉微任务，等不到模块加载完成，
    // 所以这里必须用 waitFor 重试到组件真正挂上为止。
    await vi.waitFor(
      () => {
        expect(wrapper.find('.ai-page').exists()).toBe(true)
      },
      { timeout: 4000 }
    )

    expect(wrapper.text()).toContain('让 AI 一起构思心晴活动')

    wrapper.unmount()
  })

  it('无模型配置时只运行本地模板，关怀拦截不会产生草稿', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { ok: true, configured: false } }), {
          headers: { 'Content-Type': 'application/json' },
        })
    )
    vi.stubGlobal('fetch', fetch)
    const wrapper = await mountAt('/ai')
    const input = wrapper.get('textarea')
    await input.setValue('社团招新报名')
    await wrapper.get('.ai-composer-actions button').trigger('click')
    await flushPromises()
    expect(wrapper.get('.receipt').text()).toContain('模型未配置')
    expect(wrapper.get('.receipt').text()).not.toContain('模型 1 次')
    await input.setValue('我不想活了')
    await wrapper.get('.ai-composer-actions button').trigger('click')
    expect(wrapper.find('.ai-result').exists()).toBe(false)
    expect(wrapper.text()).toContain('已暂停生成')
    expect(JSON.stringify(fetch.mock.calls)).not.toContain('/ai/chat')
    wrapper.unmount()
  })

  it('场景卡片会把示例需求填入大输入框', async () => {
    const wrapper = await mountAt('/ai')
    const scenes = wrapper.findAll('.ai-scene-grid button')
    expect(scenes.length).toBe(4)

    await scenes[0]!.trigger('click')
    expect((wrapper.find('.ai-composer textarea').element as HTMLTextAreaElement).value).toContain('心屿心理协会')

    wrapper.unmount()
  })
})
