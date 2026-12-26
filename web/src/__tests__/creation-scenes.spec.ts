import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createDocFromTemplate, TEMPLATES } from '@/data/templates'
import { buildPlanPrompt, inferRole, localDoc } from '@/services/planner'
import { DOMAINS, matchScene, templateDomain } from '@/services/creationScenes'
import { loadCreationCatalog, loadTemplateCatalog, saveCustomTemplate } from '@/services/templates'
import { useProjectStore } from '@/stores/projects'
import { useEditorStore } from '@/stores/editor'
import type { Doc } from '@/types/editor'
import NewProjectView from '@/views/NewProjectView.vue'
import TemplatesView from '@/views/TemplatesView.vue'
import AiGeneratorView from '@/views/AiGeneratorView.vue'
import CreateModal from '@/components/modals/CreateModal.vue'

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('本地创作', () => {
  it.each([
    ['摄影社秋季招新，介绍短片创作和面试流程', 'club'],
    ['校园短片展映，观众预约', 'screening'],
    ['校园摄影作品征集', 'showcase'],
    ['插画展人气投票', 'ballot'],
    ['模拟面试预约', 'career'],
    ['职业兴趣测试', 'career'],
    ['考试周同伴支持，匿名报名', 'support'],
    ['心理协会招新', 'recruit'],
    ['考试周心晴游园会', 'signup'],
    ['心理知识问答', 'vote'],
    ['正念打卡', 'checkin'],
    ['匿名心事提问箱', 'question-box'],
    ['讲座报名', 'event'],
  ])('%s 匹配 %s', (text, id) => {
    expect(matchScene(text)).toBe(id)
    const { doc } = localDoc(text)
    expect(doc.meta.startAt).toBe('')
    expect(doc.meta.place).toBe('')
    expect(doc.meta.capacity).toBe(0)
    expect(doc.pages[0]!.blocks.find((block) => block.type === 'banner')?.props.title).toBe(doc.title)
    if (id === 'question-box') expect(JSON.stringify(doc.pages)).not.toMatch(/昵称|手机|学号/)
  })
  it('四个入口示例分别生成不同活动结构，页面跳转可达且不共享表单状态', () => {
    const scenes = DOMAINS.map((d) => TEMPLATES.find((t) => t.id === matchScene(d.prompt))?.domain)
    expect(scenes).toEqual(DOMAINS.map((d) => d.id))
    for (const template of TEMPLATES) {
      const build = template.build()
      expect(build.pages.map((p) => p.role)).toEqual(expect.arrayContaining(['home', 'form', 'success']))
      for (const block of build.pages.flatMap((p) => p.blocks)) {
        if (block.type === 'button') expect(build.pages.some((p) => p.id === block.props.action.pageId)).toBe(true)
        if (block.type === 'radio') block.props.options.push('test-mutation')
      }
      expect(JSON.stringify(template.build())).not.toContain('test-mutation')
    }
    expect(inferRole('报名成功')).toBe('success')
    expect(buildPlanPrompt('短片展映')).not.toContain('校园心理活动页面')
  })
  it('活动与截止时间分开记录，修改已发布文档保持身份，信息卡反映真实输入', () => {
    const base = createDocFromTemplate('career')
    const { doc } = localDoc(
      '「一帧」短片放映夜，主办：电影社，截止时间：5月7日 18:00，5月8日 19:00，地点：三教 402，限 80 人',
      base
    )
    expect(doc.id).toBe(base.id)
    expect(doc.slug).toBe(base.slug)
    expect(doc.title).toBe('一帧')
    expect(doc.meta).toMatchObject({
      org: '电影社',
      startAt: '5月8日 19:00',
      deadline: '5月7日 18:00',
      place: '三教 402',
      capacity: 80,
    })
    const info = doc.pages[0]!.blocks.find((block) => block.type === 'infoCard')!
    expect(info.props.items.map((item: { value: string }) => item.value)).toEqual([
      '5月8日 19:00',
      '三教 402',
      '电影社',
      '80 人',
      '5月7日 18:00',
    ])
  })
  it('兼容远端优先目录，创作入口补齐缺少的领域，保留自定义种类', async () => {
    const custom = saveCustomTemplate({
      name: '实践',
      category: 'other',
      kind: 'career',
      document: createDocFromTemplate('career'),
    })
    expect(custom.kind).toBe('career')
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'remote',
                  kind: 'wellbeing',
                  name: '互助',
                  category: 'registration',
                  document: createDocFromTemplate('support'),
                },
              ],
            }),
            { headers: { 'Content-Type': 'application/json' } }
          )
      )
    )
    expect(await loadTemplateCatalog()).toHaveLength(2)
    const items = await loadCreationCatalog()
    expect(new Set(items.map(templateDomain))).toEqual(new Set(DOMAINS.map((d) => d.id)))
    expect(items.filter((item) => item.id === 'remote')).toHaveLength(1)
  })
})

async function context() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div/>' } }],
  })
  await router.push('/')
  const pinia = createPinia()
  return {
    router,
    store: useProjectStore(pinia),
    global: {
      plugins: [pinia, router],
      stubs: {
        WorkspaceShell: { template: '<div><slot/></div>' },
        ModelCheck: true,
        BaseModal: { template: '<div><slot/></div>' },
      },
    },
  }
}

it('新建页切换场景时保留用户输入，预览、提交一致，重复点击只创建一次', async () => {
  const { global, store } = await context()
  const spy = vi.spyOn(store, 'createProjectRemote')
  const w = mount(NewProjectView, { global })
  await flushPromises()
  await w.get('.field input').setValue('风起')
  await w.get('select').setValue('creative')
  expect(w.get('.create-preview').text()).toContain('风起')
  expect(w.get('.create-preview').text()).toContain('预约观影')
  const create = w.get('.create-form-actions .app-button--primary')
  await Promise.all([create.trigger('click'), create.trigger('click')])
  await flushPromises()
  expect(spy).toHaveBeenCalledTimes(1)
  const input = spy.mock.calls[0]![0]
  expect(input.templateId).toBe('screening')
  expect(input.document?.pages[0]?.blocks[0]?.props.title).toBe('风起')
  w.unmount()
})

it('精选覆盖四领域，切换展映分类可看到投稿模板', async () => {
  const { global } = await context()
  const w = mount(TemplatesView, { global })
  await flushPromises()
  expect(w.findAll('.template-card')).toHaveLength(4)
  await w
    .findAll('.templates-kinds button')
    .find((b) => b.text() === '展映创作')!
    .trigger('click')
  expect(w.get('.templates-grid').text()).toContain('校园作品征集')
  expect(w.get('.templates-grid').text()).not.toContain('心理')
  w.unmount()
})

it('AI 与编辑弹窗均能离线出稿，修改描述不能误用旧稿，危机输入不生成', async () => {
  const { global } = await context()
  const ai = mount(AiGeneratorView, { global })
  await flushPromises()
  await ai.findAll('.ai-scene-grid button')[1]!.trigger('click')
  await ai.get('.ai-composer-actions button').trigger('click')
  await flushPromises()
  expect(ai.get('.ai-result').text()).toContain('预约观影')
  ai.unmount()
  const modal = mount(CreateModal, { global, props: { open: true } })
  await modal.get('textarea').setValue('职业体验日')
  await modal.get('.create__actions button').trigger('click')
  await flushPromises()
  expect(modal.get('.result').text()).toContain('预约分场')
  await modal.get('textarea').setValue('我不想活了')
  expect(modal.get('.result__buttons .btn--primary').attributes('disabled')).toBeDefined()
  await modal.get('.create__actions button').trigger('click')
  expect(modal.find('.result').exists()).toBe(false)
  expect(modal.text()).toContain('已暂停生成')
  modal.unmount()
})

it('海报修改标题保留匿名提问的表单、原文档 ID 和页面链接，不直接修改画布', async () => {
  const { global } = await context()
  const editor = useEditorStore()
  const original = createDocFromTemplate('question-box')
  editor.loadDocument('question', original)
  const modal = mount(CreateModal, { global, props: { open: true, initialTab: 'poster' } })
  await modal.get('.poster-tab__form input').setValue('夜间提问')
  await modal.get('.poster-tab__form button').trigger('click')
  const next = modal.emitted<[Doc]>('applied')![0]![0]
  expect(next.title).toBe('夜间提问')
  expect(next.id).toBe(editor.doc.id)
  expect(next.pages.map((page) => page.id)).toEqual(original.pages.map((page) => page.id))
  expect(next.pages.find((page) => page.role === 'form')).toEqual(original.pages.find((page) => page.role === 'form'))
  expect(editor.doc.title).toBe('匿名心事提问箱')
  modal.unmount()
})
