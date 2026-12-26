import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import TheatreJourney from '@/components/TheatreJourney.vue'
import { scripts, parseAlternative } from '@/services/theatre'
vi.mock('@/services/http', () => ({ getAccessToken: () => null }))

describe('访客情景剧场', () => {
  it('遍历三个场景的全部结局，回溯与回看不重复记录', async () => {
    const view = mount(TheatreJourney, { props: { mapOpen: false } })
    for (const [s, scene] of scripts.entries()) {
      await view.findAll('.scenes button')[s]!.trigger('click')
      for (const [i, b] of scene.branches.entries()) {
        await view.findAll('.choice')[i]!.trigger('click')
        for (const [j, ending] of b.endings.entries()) {
          await view.findAll('.choice')[j]!.trigger('click')
          expect(view.text()).toContain(ending[1])
          await view.get('.actions button').trigger('click')
          expect(view.text()).not.toContain(ending[1])
        }
        await view.get('.actions button').trigger('click')
      }
    }
    await view.setProps({ mapOpen: true })
    expect(view.findAll('.fork button')).toHaveLength(12)
    await view.get('.fork button').trigger('click')
    await view.setProps({ mapOpen: false })
    expect(view.text()).toContain(scripts[0]!.branches[0]!.endings[0]![1])
    await view.get('.actions button').trigger('click')
    await view.get('.choice').trigger('click')
    await view.setProps({ mapOpen: true })
    expect(view.findAll('.fork button')).toHaveLength(12)
  })
  it('改写仅接受简短的纯文本台词', () => {
    expect(parseAlternative('{"line":"请先关麦，好吗？"}')).toBe('请先关麦，好吗？')
    for (const line of ['<script>', 'https://example.com', '诊断', '12345678', '好'.repeat(71)])
      expect(() => parseAlternative(JSON.stringify({ line }))).toThrow()
  })
})
