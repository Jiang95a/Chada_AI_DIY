import { describe, it, expect } from 'vitest'
import { assess, examplePages, relax } from '@/services/rehearsal'
describe('报名预演', () => {
  it('复测只放宽冲突字段且保持原版不变', () => {
    const pages = examplePages()
    const before = assess(pages)
    expect(before.count).toBe(1)
    expect(before.edits.map((e) => e.label)).toEqual(['姓名', '分享一次个人经历'])
    const next = relax(pages, before.edits)
    expect(assess(next).count).toBe(4)
    expect(assess(pages)).toEqual(before)
    expect(next[2]!.blocks[0]!.props.fields[0].required).toBe(true)
  })
  it('隐藏入口、循环、断链和空文档均不能通过', () => {
    for (const t of ['hide', 'loop', 'missing']) {
      const pages = examplePages()
      const b = pages[1]!.blocks[0]!
      b.hidden = t === 'hide'
      if (!b.hidden) b.props.action.pageId = t === 'loop' ? 'p0' : 'missing'
      expect(assess(pages).count).toBe(0)
    }
    expect(assess([]).count).toBe(0)
  })
  it('允许选择可以到达的替代路线，从真实首页出发', () => {
    const pages = examplePages()
    const btn = JSON.parse(JSON.stringify(pages[0]!.blocks[0]))
    btn.props.action.pageId = 'p2'
    pages[0]!.blocks.push(btn)
    pages.reverse()
    expect(assess(pages).runs[0]?.route).toEqual([2, 0])
  })
})
