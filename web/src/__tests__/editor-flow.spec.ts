import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { nextTick } from 'vue'
import EditorView from '@/views/EditorView.vue'
import PhoneScreen from '@/components/editor/PhoneScreen.vue'
import { useProjectStore } from '@/stores/projects'
import { useEditorStore } from '@/stores/editor'
import TemplatePanel from '@/components/editor/TemplatePanel.vue'
import { createDemoDoc, TEMPLATES } from '@/data/templates'
import { getDraft, putDraft } from '@/services/draft'
import { publishProject, unpublishProject } from '@/services/publish'
import { ApiError } from '@/services/http'

vi.mock('@/services/draft', () => ({ getDraft: vi.fn(), putDraft: vi.fn() }))
vi.mock('@/services/publish', () => ({ publishProject: vi.fn(), unpublishProject: vi.fn() }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
})
afterEach(() => vi.unstubAllGlobals())

async function setup(id = 'a') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const projects = useProjectStore()
  const editor = useEditorStore()
  vi.spyOn(projects, 'refreshProject').mockImplementation(async (key) => {
    if (key === 'missing') return undefined
    const project = projects.createProject({ title: key })
    project.id = key
    projects.projects[0]!.id = key
    return project
  })
  vi.mocked(getDraft).mockImplementation(async (key) => ({
    revision: 8,
    document: { ...createDemoDoc(), title: key, published: null },
  }))
  vi.mocked(putDraft).mockImplementation(async (_, rev, document) => ({ revision: rev + 1, document }))
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/editor/:projectId', component: EditorView },
      { path: '/projects/:id?', component: EditorView },
    ],
  })
  await router.push('/editor/' + id)
  const wrapper = mount(EditorView, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
        PagesPanel: true,
        PalettePanel: true,
        AiPanel: true,
        InspectorPanel: true,
        CreateModal: true,
        RehearsalBoard: true,
        AuditModal: true,
        QrCode: true,
        PhoneScreen: true,
      },
    },
  })
  await flushPromises()
  return { wrapper, editor, router, projects }
}

describe('编辑与发布的边界', () => {
  it('打开不产生写请求，切换时提交原项目待保存的快照，未知项目不回退', async () => {
    const { wrapper, router } = await setup()
    expect(putDraft).not.toHaveBeenCalled()
    await wrapper.get('[aria-label="活动名称"]').setValue('新标题')
    await router.push('/editor/b')
    await flushPromises()
    expect(putDraft).toHaveBeenCalledExactlyOnceWith('a', 8, expect.objectContaining({ title: '新标题' }))
    expect((wrapper.get('[aria-label="活动名称"]').element as HTMLInputElement).value).toBe('b')
    await router.push('/editor/missing')
    await flushPromises()
    expect(wrapper.text()).toContain('无法打开这个项目')
    expect(wrapper.find('.editor-publish-button').exists()).toBe(false)
  })
  it('预览时快捷键不修改草稿，关闭后可快捷保存且不重复提交', async () => {
    const { wrapper, editor } = await setup()
    editor.addBlock('text')
    const count = editor.blockCount
    const shortcut = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true }))
    await wrapper.get('.editor-preview-link:has(+ .editor-publish-button)').trigger('click')
    shortcut('z')
    shortcut('s')
    await flushPromises()
    expect(editor.blockCount).toBe(count)
    expect(putDraft).not.toHaveBeenCalled()
    await wrapper.get('[aria-label="关闭预览"]').trigger('click')
    shortcut('s')
    shortcut('s')
    await flushPromises()
    expect(putDraft).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.editor-save').text()).toBe('云端已保存')
  })
  it('保存失败阻止发布，冲突锁定后不自动重写', async () => {
    const { wrapper } = await setup()
    vi.mocked(putDraft)
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new ApiError(409, 'conflict', '冲突'))
    await wrapper.get('.editor-publish-button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.pub').exists()).toBe(false)
    await wrapper.get('.editor-warning button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('版本冲突')
    expect(wrapper.get('.editor-publish-button').attributes('disabled')).toBeDefined()
    expect(publishProject).not.toHaveBeenCalled()
  })
  it('等待保存时的后续编辑不会被当成已保存版本', async () => {
    const { wrapper, editor } = await setup()
    let finish!: (response: Awaited<ReturnType<typeof putDraft>>) => void
    vi.mocked(putDraft).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      })
    )
    await wrapper.get('.editor-publish-button').trigger('click')
    editor.updateTitle('后续编辑')
    await nextTick()
    finish({ revision: 9, document: editor.doc })
    await flushPromises()
    expect(wrapper.find('.pub').exists()).toBe(false)
    await wrapper.get('.editor-publish-button').trigger('click')
    await flushPromises()
    expect(putDraft).toHaveBeenLastCalledWith('a', 9, expect.objectContaining({ title: '后续编辑' }))
    expect(wrapper.find('.pub').exists()).toBe(true)
  })
  it('网络错误不伪造发布或撤下，可重试和沿用原链接更新，撤销编辑不撤下活动', async () => {
    const { wrapper, editor, projects } = await setup()
    editor.addBlock('text')
    await nextTick()
    vi.mocked(publishProject)
      .mockRejectedValueOnce(new Error('失败'))
      .mockResolvedValue({ publicSlug: 'hello', publicUrl: 'https://a.test/p/hello' })
    await wrapper.get('.editor-publish-button').trigger('click')
    await flushPromises()
    await wrapper.get('.pub__empty button').trigger('click')
    await flushPromises()
    expect(editor.doc.published).toBeNull()
    expect(wrapper.text()).toContain('发布失败')
    await wrapper.get('.pub__empty button').trigger('click')
    await flushPromises()
    expect(projects.getById('a')?.status).toBe('published')
    await wrapper.get('.pub > .btn--primary').trigger('click')
    await flushPromises()
    expect(publishProject).toHaveBeenLastCalledWith('a', 'hello')
    vi.mocked(unpublishProject).mockRejectedValueOnce(new Error('失败'))
    await wrapper.get('.pub__actions .btn--danger').trigger('click')
    expect(unpublishProject).not.toHaveBeenCalled()
    await wrapper.get('.pub__note .btn--danger').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('撤下失败')
    expect(editor.doc.published?.slug).toBe('hello')
    await wrapper.get('[aria-label="关闭"]').trigger('click')
    await wrapper.get('[aria-label="撤销"]').trigger('click')
    expect(editor.doc.published?.slug).toBe('hello')
    expect(putDraft).toHaveBeenCalledTimes(1)
  })
  it('本地草稿明确标为演示，不调用发布接口', async () => {
    const { wrapper } = await setup('prj-mindful-club')
    await wrapper.get('.editor-publish-button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('打开本地预览')
    await wrapper.get('.pub__empty button').trigger('click')
    expect(wrapper.find('.pub__link').exists()).toBe(false)
    expect(wrapper.text()).toContain('预览')
    expect(putDraft).not.toHaveBeenCalled()
    expect(publishProject).not.toHaveBeenCalled()
  })
  it('预览定位到首页，不渲染隐藏块，编辑时仍可操作', async () => {
    const doc = createDemoDoc()
    const home = doc.pages.find((p) => p.role === 'home')!
    const other = doc.pages.find((p) => p.role !== 'home')!
    home.blocks[0]!.hidden = true
    const wrapper = mount(PhoneScreen, {
      props: { page: other, pages: [other, home], theme: doc.theme, mode: 'preview' },
      global: { stubs: { BlockView: true } },
    })
    expect(wrapper.emitted('navigate')).toEqual([[home.id]])
    await wrapper.setProps({ page: home })
    expect(wrapper.findAll('.slot-wrap')).toHaveLength(home.blocks.filter((block) => !block.hidden).length)
    await wrapper.setProps({ mode: 'edit' })
    expect(wrapper.findAll('.slot')).toHaveLength(home.blocks.length)
  })
  it('模板面板保留所有本地模板，通用、支持、生涯均可筛选和保存', async () => {
    const wrapper = mount(TemplatePanel, { global: { plugins: [createPinia()], stubs: { teleport: true } } })
    await flushPromises()
    const names = () => wrapper.findAll('.tcard__name').map((item) => item.text())
    expect(names()).toEqual(TEMPLATES.map((item) => item.name))
    for (const [label, domain] of [
      ['心理支持', 'support'],
      ['生涯发展', 'career'],
      ['通用活动', 'general'],
    ]) {
      await wrapper
        .findAll('.tpl__kinds button')
        .find((b) => b.text() === label)!
        .trigger('click')
      expect(names()).toEqual(
        TEMPLATES.filter((item) =>
          domain === 'general' ? !['support', 'career'].includes(item.domain) : item.domain === domain
        ).map((item) => item.name)
      )
      expect(names().length).toBeGreaterThan(0)
    }
    await wrapper.get('.tpl__save').trigger('click')
    await wrapper.get('.save-template-form input').setValue('我的校园活动')
    await wrapper.get('.modal__foot .btn--primary').trigger('click')
    await flushPromises()
    expect(names()[0]).toBe('我的校园活动')
    await wrapper.get('.tcard__btn').trigger('click')
    expect(wrapper.emitted('use')?.[0]?.[0]).toMatch(/^custom-/)
  })
})
