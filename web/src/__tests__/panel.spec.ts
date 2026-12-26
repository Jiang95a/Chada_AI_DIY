import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { ref, defineComponent } from 'vue'
import PlanPanel from '@/components/studio/PlanPanel.vue'
import { candidates, requestPanel } from '@/services/panel'
import { examplePages } from '@/services/rehearsal'
const Host = defineComponent({
  components: { PlanPanel },
  setup() {
    return { pages: ref(examplePages()) }
  },
  template: '<PlanPanel :pages="pages" @apply="pages=$event"/>',
})
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})
describe('报名优化工坊', () => {
  it('可手动改变建议，重算路径并撤销', async () => {
    const w = mount(Host)
    expect(w.text()).toContain('1 → 4')
    await w.get('input').setValue(false)
    expect(w.text()).toContain('1 → 3')
    await w.get('.accept').trigger('click')
    expect(w.text()).toContain('3 / 4')
    await w.get('.applied button').trigger('click')
    expect(w.text()).toContain('1 → 4')
  })
  it('不外发标签，拒绝越界复核', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ data: { selected: [0], approved: [1], plan_ms: 2, review_ms: 5 } }))
    vi.stubGlobal('fetch', fetch)
    await expect(requestPanel(candidates(examplePages()), 'privacy')).rejects.toThrow()
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
      priority: 'privacy',
      candidates: [
        { category: 'identity', affected: 1 },
        { category: 'story', affected: 2 },
      ],
    })
  })
  it('只有通过审核的项预选，未主动采用前不改稿', async () => {
    localStorage.setItem('diy-campus:access-token', 'test')
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(Response.json({ data: { selected: [0, 1], approved: [1], plan_ms: 10, review_ms: 12 } }))
    )
    const w = mount(Host)
    await w.get('.review button').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('独立复核通过 1 项')
    expect(w.text()).toContain('1 → 3')
    expect(w.vm.pages[2]!.blocks[0]!.props.fields[2].required).toBe(true)
  })
})
