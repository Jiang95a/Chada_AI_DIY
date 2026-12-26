import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import type { Component } from 'vue'
import Login from '@/views/LoginView.vue'
import Forgot from '@/views/ForgotPasswordView.vue'
import Reset from '@/views/ResetPasswordView.vue'
import Profile from '@/views/ProfileView.vue'
import Settings from '@/views/SettingsView.vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectStore } from '@/stores/projects'
import { usePreferences } from '@/composables/usePreferences'
import { requestPasswordReset, resetPassword } from '@/services/auth'
import { getPortfolio } from '@/services/portfolio'

vi.mock('@/services/auth', () => ({ requestPasswordReset: vi.fn(), resetPassword: vi.fn() }))
vi.mock('@/services/portfolio', () => ({ getPortfolio: vi.fn() }))
vi.mock('@/components/studio/WorkspaceShell.vue', () => ({ default: { template: '<div><slot /></div>' } }))
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ pushToast: vi.fn() }) }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  usePreferences().reset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

async function render(view: Component, url: string) {
  const blank = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...['/', '/login', '/forgot-password', '/reset-password', '/profile', '/settings', '/projects', '/templates', '/experience', '/help'].map(path => ({ path, component: blank })),
      { path: '/p/:slug', name: 'public-activity', component: blank },
      { path: '/:pathMatch(.*)*', redirect: '/projects' },
    ],
  })
  await router.push(url)
  const wrapper = mount(view, { global: { plugins: [router] } })
  await flushPromises()
  return { router, wrapper }
}

describe('校园夜行线 · 账号页', () => {
  it.each(['//outside.test', '/login', '/missing', 'https://outside.test', '/reset-password?token=x'])('跳过无效或循环跳转 %s', async target => {
    usePreferences().setLanding('/templates')
    vi.spyOn(useAuthStore(), 'login').mockResolvedValue()
    const { wrapper, router } = await render(Login, '/login?redirect=' + encodeURIComponent(target))
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/templates')
  })

  it('保留受保护地址中的查询与锚点，阻止重复提交', async () => {
    const login = vi.spyOn(useAuthStore(), 'login').mockResolvedValue()
    const { wrapper, router } = await render(Login, '/login?redirect=' + encodeURIComponent('/settings?q=1#startup'))
    await wrapper.get('[type=email]').setValue('user@example.com')
    await wrapper.get('[type=password]').setValue('pass')
    await Promise.all([wrapper.get('form').trigger('submit'), wrapper.get('form').trigger('submit')])
    await flushPromises()
    expect(login).toHaveBeenCalledExactlyOnceWith('user@example.com', 'pass')
    expect(router.currentRoute.value.fullPath).toBe('/settings?q=1#startup')
  })

  it('切换注册清除登录错误，拒绝空白昵称', async () => {
    vi.spyOn(useAuthStore(), 'login').mockRejectedValue(new Error('密码有误'))
    const register = vi.spyOn(useAuthStore(), 'register').mockResolvedValue()
    const { wrapper } = await render(Login, '/login')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('密码有误')
    await wrapper.get('.auth-secondary').trigger('click')
    expect(wrapper.text()).not.toContain('密码有误')
    await wrapper.get('[autocomplete=nickname]').setValue('   ')
    await wrapper.get('[autocomplete=new-password]').setValue('12345678')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain('昵称不能为空')
    expect(register).not.toHaveBeenCalled()
  })

  it('找回密码页直接提供公开帮助，更换邮箱不能立即重发给原地址', async () => {
    vi.mocked(requestPasswordReset).mockResolvedValue({ message: '已提交' })
    const { wrapper } = await render(Forgot, '/forgot-password')
    expect(wrapper.find('a[href="/help"]').exists()).toBe(false)
    await wrapper.get('input').setValue('a@example.com')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.auth-submit').attributes('disabled')).toBeDefined()
    await wrapper.get('.forgot-result .auth-link').trigger('click')
    await wrapper.get('form').trigger('submit')
    expect(requestPasswordReset).toHaveBeenCalledTimes(1)
    await wrapper.get('input').setValue('b@example.com')
    await wrapper.get('form').trigger('submit')
    expect(requestPasswordReset).toHaveBeenLastCalledWith('b@example.com')
  })

  it('离开后才收到邮件请求响应时不创建定时器', async () => {
    let finish!: (value: { message: string }) => void
    vi.mocked(requestPasswordReset).mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const { wrapper } = await render(Forgot, '/forgot-password')
    const interval = vi.spyOn(window, 'setInterval')
    await wrapper.get('input').setValue('a@example.com')
    await wrapper.get('form').trigger('submit')
    wrapper.unmount()
    finish({ message: '已提交' })
    await flushPromises()
    expect(interval).not.toHaveBeenCalled()
  })

  it('无令牌不显示表单，拒绝不一致密码，切换令牌忽略旧响应', async () => {
    let finish!: () => void
    vi.mocked(resetPassword).mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const { wrapper, router } = await render(Reset, '/reset-password')
    expect(wrapper.find('form').exists()).toBe(false)
    await router.push('/reset-password?token=first')
    const [password, confirm] = wrapper.findAll('input')
    await password!.setValue('abc12345')
    await confirm!.setValue('abc12346')
    await wrapper.get('form').trigger('submit')
    expect(resetPassword).not.toHaveBeenCalled()
    expect(wrapper.findAll('.auth-error')).toHaveLength(1)
    await confirm!.setValue('abc12345')
    await wrapper.get('form').trigger('submit')
    expect(resetPassword).toHaveBeenCalledWith('first', 'abc12345')
    await router.push('/reset-password?token=second')
    finish()
    await flushPromises()
    expect(wrapper.get('input').element.value).toBe('')
    expect(wrapper.find('.auth-success').exists()).toBe(false)
  })

  it('个人资料统计失败不影响轨迹；本机标签按账号隔离', async () => {
    const auth = useAuthStore()
    auth.user = { id: 'u1', displayName: '小雨', email: 'u@example.com' }
    vi.spyOn(useProjectStore(), 'loadProjects').mockRejectedValue(new Error('统计不可用'))
    vi.mocked(getPortfolio).mockResolvedValue({ userId: 'u1', displayName: '小雨', byMonth: [], items: [], totalActivities: 0, wellbeingCount: 0, careerCount: 0 })
    const { wrapper } = await render(Profile, '/profile')
    expect(wrapper.text()).toContain('统计不可用')
    expect(wrapper.text()).toContain('还没有参与轨迹')
    await wrapper.get('#new-tag').setValue('策划')
    await wrapper.get('.profile-tag-add button').trigger('click')
    expect(wrapper.text()).toContain('# 策划')
    auth.user = { ...auth.user, id: 'u2' }
    await flushPromises()
    expect(wrapper.text()).not.toContain('# 策划')
    expect(wrapper.text()).toContain('账号已变更，请重新加载轨迹')
  })

  it('设置页选择并恢复默认启动页，目录指向对应区块', async () => {
    const { wrapper } = await render(Settings, '/settings')
    expect(wrapper.find('.settings-nav a[href="/settings#startup"]').exists()).toBe(true)
    await wrapper.get('#startup button:last-child').trigger('click')
    expect(usePreferences().landing.value).toBe('/templates')
    expect(wrapper.get('#startup button:last-child').attributes('aria-pressed')).toBe('true')
    await wrapper.get('.settings-reset').trigger('click')
    expect(usePreferences().landing.value).toBe('/projects')
  })
})
