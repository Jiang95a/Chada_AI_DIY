import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useProjectStore } from '@/stores/projects'
import { useAuthStore } from '@/stores/auth'
import { useEditorStore } from '@/stores/editor'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { appRoutes } from '@/router'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})
const user = (id: string) => ({ id, displayName: id, email: id + '@example.com' })
it('复制到云端失败保留原件，成功也不自动发布', async () => {
  const auth = useAuthStore()
  auth.user = user('A')
  const store = useProjectStore()
  const draft = store.createProject({ title: '招新' })
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(
      Response.json({ data: { id: 'cloud', title: '招新', status: 'draft', draftDocument: draft.document } })
    )
  vi.stubGlobal('fetch', fetch)
  await expect(store.copyToCloud(draft.id)).rejects.toThrow()
  expect(store.getById(draft.id)).toBeDefined()
  expect(await store.copyToCloud(draft.id)).toBe('cloud')
  expect(store.getById('cloud')?.status).toBe('draft')
  expect(store.getById(draft.id)?.document.title).toBe('招新')
  expect(JSON.parse(fetch.mock.calls[1]![1].body).initialDocument.published).toBeNull()
})
it('同名项目不丢失，联网刷新保留离线草稿，切换用户分离编辑状态', async () => {
  const auth = useAuthStore()
  auth.user = user('A')
  const store = useProjectStore()
  const editor = useEditorStore()
  const local = store.createProject({ title: '光影摄影社' })
  editor.loadDocument(local.id, local.document)
  editor.saveNow()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ data: [{ id: 'a', title: '光影摄影社', draftRevision: 8 }] }))
  )
  await store.loadProjects()
  expect(store.projects).toHaveLength(2)
  auth.user = user('B')
  expect(store.getById(local.id)).toBeUndefined()
  expect(editor.doc.title).not.toBe('光影摄影社')
  auth.user = user('A')
  expect(store.getById(local.id)?.document.title).toBe('光影摄影社')
  expect(store.getById('a')?.draftRevision).toBe(8)
})
it('旧账号的项目请求不能覆盖新账号', async () => {
  const auth = useAuthStore()
  auth.user = user('A')
  const store = useProjectStore()
  let respond!: (r: Response) => void
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            respond = r
          })
      )
      .mockResolvedValueOnce(Response.json({ data: [] }))
  )
  const pending = store.loadProjects()
  auth.user = user('B')
  await flushPromises()
  respond(Response.json({ data: [{ id: 'a', title: 'A 的项目' }] }))
  await pending
  expect(store.projects).toEqual([])
})
it('断网时错误链接不能读出草稿、提交或申请联系，站内换活动重新加载', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })
  await router.push('/p/unknown-slug')
  await router.isReady()
  const w = mount(App, { global: { plugins: [createPinia(), router] } })
  await flushPromises()
  expect(w.find('.public-document-page').exists()).toBe(false)
  expect(w.find('.activity-referral').exists()).toBe(false)
  await router.push('/p/heart-garden')
  await flushPromises()
  expect(w.text()).toContain('离线示例')
  expect(w.text()).toContain('考试周心晴游园会')
  w.unmount()
})
