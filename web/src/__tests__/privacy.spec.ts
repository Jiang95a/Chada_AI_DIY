import { describe, it, expect } from 'vitest'
import { toolStorageKey, toolReceipt } from '@/services/toolRecords'
import { parseTrace } from '@/services/traceParser'
import type { ParticipantTrace } from '@/types/trace'

const trace: ParticipantTrace = {
  activityId: '101',
  userId: 'who',
  domain: 'mental',
  semester: 'spring',
  summary: '',
  sessionContext: { currentHint: '', availablePaths: ['company'] },
  tags: [{ content: '想认识人', source: 'auto', createdAt: 8 }],
  updatedAt: 8,
}
describe('尊重当前选择', () => {
  it.each(['不想认识人', '今天不想说话', '只想一个人待着', '不想社交'])('%s 不再突出结伴', async (text) => {
    const result = await parseTrace({ text, trace })
    expect(result.matchedTags).not.toContain('想认识人')
    expect(result.sessionContext?.availablePaths[0]).toBe('quiet')
    expect(result.sessionContext?.availablePaths).not.toContain('company')
    expect(result.summary).not.toContain('想认识人')
    expect(trace.tags[0]?.content).toBe('想认识人')
  })
  it('仍然优先显示求助入口', async () => {
    const result = await parseTrace({ text: '我不想说话，我不想活', trace })
    expect(result.sessionContext?.availablePaths[0]).toBe('ask-help')
  })
  it('正常表达社交意愿时保留结伴', async () => {
    const result = await parseTrace({ text: '我想认识几个朋友', trace })
    expect(result.sessionContext?.availablePaths).toContain('company')
  })
  it('访客和各账号独立，身份未确认时不读取缓存', () => {
    expect(new Set([toolStorageKey('a', true), toolStorageKey('b', true), toolStorageKey(undefined, false)]).size).toBe(
      3
    )
    expect(toolStorageKey(undefined, true)).toBe('')
  })
  it('只生成工具名和时间凭据', () => {
    expect(toolReceipt('thought', 22)).toEqual({ type: 'thought', createdAtMs: 22, title: '想法捕捉' })
  })
})
