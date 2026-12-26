import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Component } from 'vue'
import Campus from '@/views/CampusActivitiesView.vue'
import Tools from '@/views/WellbeingToolsView.vue'
import Resources from '@/views/WellbeingResourcesView.vue'
import PublicShell from '@/components/public/WellbeingPublicShell.vue'
import Workspace from '@/components/studio/WorkspaceShell.vue'
import { listPublicActivities } from '@/services/public'
import { listNotifications } from '@/services/notifications'
vi.mock('@/services/public', () => ({ listPublicActivities: vi.fn() }))
vi.mock('@/services/notifications', () => ({
  listNotifications: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
}))
enableAutoUnmount(afterEach)
afterEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})
async function setup(component: Component, path = '/campus') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{path:'/:pathMatch(.*)*',component:{}}],
  })
  await router.push(path)
  const w = mount(component, { attachTo: document.body, global: { plugins: [createPinia(), router] } })
  await flushPromises()
  return w
}
it('公共端当前页与跳过导航支持键盘访问', async () => {
  const w = await setup(PublicShell)
  expect(w.findAll('nav a[aria-current="page"]').map((a) => a.attributes('href'))).toEqual(['/campus', '/campus'])
  await w.get('.skip-content').trigger('click')
  expect(document.activeElement).toBe(w.get('#content').element)
})
it('匹配为空时一键清空关键词和分类并将焦点还给搜索框', async () => {
  vi.mocked(listPublicActivities).mockResolvedValue([
    { title: '心理社团', slug: 'a', activityType: '招新' },
    { title: '心晴散步', slug: 'b', activityType: '游园' },
  ] as Awaited<ReturnType<typeof listPublicActivities>>)
  const w = await setup(Campus)
  await w.findAll('.campus-types button')[1]!.trigger('click')
  await w.get('input').setValue('不存在')
  expect(w.text()).toContain('没有找到匹配活动')
  await w.get('.filter-feedback button').trigger('click')
  expect(w.get('.filter-feedback').text()).toContain('2 / 2')
  expect(document.activeElement).toBe(w.get('input').element)
})
it('夜行线按站点发现非心理活动，全线保留未分类项目', async () => {
  vi.mocked(listPublicActivities).mockResolvedValue([
    {title:'求职实习分享',slug:'career'}, {title:'摄影展览',slug:'art'}, {title:'桌游之夜',slug:'fun'}
  ] as Awaited<ReturnType<typeof listPublicActivities>>)
  const w=await setup(Campus,'/campus?line=career')
  expect(w.get('.featured-event').text()).toContain('求职实习分享')
  expect(w.get('.filter-feedback').text()).toContain('1 / 3')
  await w.get('.line-filter button').trigger('click');await flushPromises()
  expect(w.get('.filter-feedback').text()).toContain('3 / 3')
  expect(w.text()).toContain('桌游之夜')
})
it('无公开活动不误报筛选无结果', async () => {
  vi.mocked(listPublicActivities).mockResolvedValue([])
  const w = await setup(Campus)
  expect(w.text()).toContain('暂时没有公开的校园活动')
  expect(w.get('.campus-state a').attributes('href')).toBe('/experience?visit=theatre')
})
it('求助号码可直拨，不依赖运营台权限', async () => {
  const w = await setup(Resources, '/resources')
  expect(w.findAll('.emergency-strip a').map((a) => a.attributes('href'))).toEqual(['tel:120', 'tel:110'])
})
it('工具切换遵循方向键焦点，拒绝仅含空白的记录', async () => {
  const w = await setup(Tools, '/tools')
  await w.get('#tools-energy-tab').trigger('keydown', { key: 'ArrowRight' })
  expect(document.activeElement).toBe(w.get('#tools-thought-tab').element)
  expect(w.get('#tools-thought-tab').attributes('aria-selected')).toBe('true')
  await w.get('#panel-thought textarea').setValue('    ')
  await w.get('#panel-thought .btn--primary').trigger('click')
  expect(w.get('.trace-count').text()).toBe('0')
  expect(w.text()).toContain('先写一点，再保存')
  await w.get('#tools-thought-tab').trigger('keydown', { key: 'Home' })
  expect(w.get('#tools-energy-tab').attributes('tabindex')).toBe('0')
})
it('运营台菜单互斥，通知可重试，Escape 恢复触发按钮焦点，快捷键定位搜索', async () => {
  vi.mocked(listNotifications).mockRejectedValueOnce(Error()).mockResolvedValueOnce({ items: [], unread: 0 })
  const w = await setup(Workspace, '/projects')
  await w.get('.workspace-notification-button').trigger('click')
  expect(w.text()).toContain('通知暂时无法读取')
  await w.get('.notification-state button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('暂无通知')
  await w.get('.workspace-top-avatar').trigger('click')
  expect(w.findAll('.workspace-popover')).toHaveLength(1)
  await w.get('.workspace-user-menu a').trigger('keydown', { key: 'Escape' })
  expect(document.activeElement).toBe(w.get('.workspace-top-avatar').element)
  await w.trigger('keydown', { ctrlKey: true, key: 'k' })
  expect(document.activeElement).toBe(w.get('.workspace-search input').element)
  await w.get('.workspace-top-avatar').trigger('click')
  await w.get('.workspace-content').trigger('mousedown')
  expect(w.find('.workspace-popover').exists()).toBe(false)
})
