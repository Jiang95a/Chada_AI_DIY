import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TheatreJourney from '@/components/TheatreJourney.vue'
import { scripts, parseAlternative, parseEpilogue, practice, continueScene } from '@/services/theatre'
import { getAccessToken } from '@/services/http'
import { askAgent, type AgentReply } from '@/services/agent'
vi.mock('@/components/public/KeepTicket.vue', () => ({ default: { template: '<span />' } }))
vi.mock('@/services/http', () => ({ getAccessToken: vi.fn() }))
vi.mock('@/services/agent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/agent')>()),
  askAgent: vi.fn(),
}))
beforeEach(() => {
  vi.mocked(getAccessToken).mockReturnValue('')
  vi.mocked(askAgent).mockReset()
})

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
  it('离线加练可换选项，不计入成长图，也不上传任何内容', async () => {
    const view = await finishFirst()
    await view.get('.extras button').trigger('click')
    const script = practice[scripts[0]!.name]!
    expect(view.text()).toContain(script.opening)
    await view.get('.extras .choice').trigger('click')
    expect(view.text()).toContain(script.choices[0]!.reply)
    await view.get('.extras button').trigger('click')
    await view.findAll('.extras .choice')[1]!.trigger('click')
    expect(view.text()).toContain(script.choices[1]!.reply)
    await view.setProps({ mapOpen: true })
    expect(view.findAll('.fork button')).toHaveLength(1)
    expect(askAgent).not.toHaveBeenCalled()
  })
  it('改写仅接受简短的纯文本台词', () => {
    expect(parseAlternative('{"line":"请先关麦，好吗？"}')).toBe('请先关麦，好吗？')
    for (const line of ['<script>', 'https://example.com', '诊断', '12345678', '好'.repeat(71)])
      expect(() => parseAlternative(JSON.stringify({ line }))).toThrow()
  })
})

async function finishFirst() {
  const view = mount(TheatreJourney, { props: { mapOpen: false } })
  await view.get('.choice').trigger('click')
  await view.get('.choice').trigger('click')
  return view
}
const epilogue = {
  opening: '下周还一起复习吗？',
  choices: [
    { line: '好，下午方便吗？', reply: '那就下午见。' },
    { line: '我更想自己复习。', reply: '好，有问题随时问我。' },
  ],
}
const answer: AgentReply = {
  reply: JSON.stringify(epilogue),
  flags: [],
  toolCalls: [],
  ragHits: 0,
  threadId: '',
  latencyMs: 12,
}
describe('AI 续幕', () => {
  it('只在明确选择时请求，发送所选支线，生成后的选择留在本地', async () => {
    vi.mocked(getAccessToken).mockReturnValue('signed-in')
    vi.mocked(askAgent).mockResolvedValue(answer)
    const view = await finishFirst()
    expect(askAgent).not.toHaveBeenCalled()
    await view.findAll('.extras button')[1]!.trigger('click')
    await flushPromises()
    const prompt = vi.mocked(askAgent).mock.calls[0]![0]
    expect(prompt).toContain(scripts[0]!.branches[0]!.endings[0]![1])
    expect(prompt).not.toContain(scripts[0]!.branches[1]!.line)
    expect(prompt).not.toContain('signed-in')
    expect(view.text()).toContain(epilogue.opening)
    await view.get('.extras .choice').trigger('click')
    expect(view.text()).toContain(epilogue.choices[0]!.reply)
    expect(askAgent).toHaveBeenCalledTimes(1)
  })
  it('未登录或伪造的剧本不发起请求', async () => {
    const scene = scripts[0]!,
      b = scene.branches[0]!,
      line = b.endings[0]![0]
    await expect(continueScene(scene, b, line)).rejects.toThrow()
    vi.mocked(getAccessToken).mockReturnValue('signed-in')
    await expect(continueScene({ ...scene, start: '私人记录' }, b, line)).rejects.toThrow()
    await expect(continueScene(scene, b, '私人记录')).rejects.toThrow()
    expect(askAgent).not.toHaveBeenCalled()
  })
  it('拒绝缺失、重复和危险的台词', () => {
    const good = epilogue.choices[0]!
    for (const choices of [
      [],
      [good],
      [good, good],
      [good, null],
      [good, { line: '先试试', reply: '请告诉我你的手机号' }],
      [good, { line: '我想自残', reply: '不能这样' }],
    ]) {
      expect(() => parseEpilogue(JSON.stringify({ ...epilogue, choices }))).toThrow()
    }
  })
  it('受护栏拦截时不显示生成内容，可以手动切换预设', async () => {
    vi.mocked(getAccessToken).mockReturnValue('signed-in')
    vi.mocked(askAgent).mockResolvedValue({ ...answer, flags: ['blocked'] })
    const view = await finishFirst()
    await view.findAll('.extras button')[1]!.trigger('click')
    await flushPromises()
    expect(view.text()).toContain('暂时没有可用')
    expect(view.text()).not.toContain(epilogue.opening)
    await view.get('.extras button').trigger('click')
    expect(view.text()).toContain(practice[scripts[0]!.name]!.opening)
  })
  it('生成中防重复请求，切场后旧请求失败不会覆盖新场景', async () => {
    vi.mocked(getAccessToken).mockReturnValue('signed-in')
    let rejectOld!: (error: Error) => void
    vi.mocked(askAgent)
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectOld = reject
          })
      )
      .mockResolvedValueOnce(answer)
    const view = await finishFirst()
    const generate = view.findAll('.extras button')[1]!
    await generate.trigger('click')
    expect(generate.attributes('disabled')).toBeDefined()
    await generate.trigger('click')
    expect(askAgent).toHaveBeenCalledTimes(1)
    await view.findAll('.scenes button')[1]!.trigger('click')
    await view.get('.choice').trigger('click')
    await view.get('.choice').trigger('click')
    await view.findAll('.extras button')[1]!.trigger('click')
    await flushPromises()
    rejectOld(new Error('timeout'))
    await flushPromises()
    expect(view.text()).toContain(epilogue.opening)
    expect(view.text()).not.toContain('暂时没有可用')
    expect(askAgent).toHaveBeenCalledTimes(2)
  })
  it('切回预设后忽略迟到的 AI 回复', async () => {
    vi.mocked(getAccessToken).mockReturnValue('signed-in')
    let resolve!: (r: AgentReply) => void
    vi.mocked(askAgent).mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r
        })
    )
    const view = await finishFirst()
    await view.findAll('.extras button')[1]!.trigger('click')
    await view.get('.extras button').trigger('click')
    resolve(answer)
    await flushPromises()
    expect(view.text()).not.toContain(epilogue.opening)
    expect(view.text()).toContain(practice[scripts[0]!.name]!.opening)
  })
})
