import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createBlock, DEFAULT_THEME } from '@/data/blockCatalog'
import { makePage } from '@/utils/doc'
import type { Doc } from '@/types/editor'
import CopyLab from '@/components/studio/CopyLab.vue'
import { aiIssue, applyCopy, copyDiff, copyTargets } from '@/services/copyLab'

const ask = vi.hoisted(() => vi.fn())
vi.mock('@/services/agent', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services/agent')>()), askAgent: ask,
}))
enableAutoUnmount(afterEach)
afterEach(() => ask.mockReset())
function fixture(): Doc {
  return { id:'id', title:'内部项目', slug:'secret', createdAt:0, updatedAt:0, published:null, theme:DEFAULT_THEME,
    meta:{ org:'主办方', startAt:'', place:'', deadline:'', capacity:0, contact:'13800000000' },
    pages:[makePage('私密页','home',[
      createBlock('banner',{title:'星空之旅', subtitle:'周五出发',image:'https://example.org'}),
      createBlock('button'), createBlock('image'),createBlock('qrcode'),createBlock('countdown'),
    ]), makePage('报名','form',[createBlock('form'), createBlock('radio'), createBlock('checkbox')])] }
}
function open() {
  return mount(CopyLab, { attachTo: document.body, props:{doc:fixture(), context:'用户私密要求',locked:false} })
}
const reply = {reply:JSON.stringify({candidates:['星空之旅','星空漫游','星空漫游','<script>','一起看星星', {url:'xx'}]}),flags:[],toolCalls:[]}
describe('文案工作台', () => {
  it('仅允许选中的纯文本属性，拒绝伪造路径、过期原文和不安全内容', () => {
    const doc = fixture(), targets = copyTargets(doc), target = targets[0]!
    expect(targets.map(t=>t.key)).toEqual(['title','subtitle','text','caption','label','label','doneText'])
    for(const key of ['image','url','action','__proto__','fields']) expect(applyCopy(doc,{...target,key},'文案')).toBeNull()
    for(const text of ['','星空之旅','a'.repeat(121),'<img src=x>', 'javascript:alert(1)','https://example.org','a\u202eb']) expect(applyCopy(doc,target,text)).toBeNull()
    expect(aiIssue('电话 138 0000 0000',120)).toBeTruthy()
    expect(applyCopy(doc,{...target,original:'过期'},'文案')).toBeNull()
    expect(copyDiff('🌜夜航','🌛夜航')).toEqual({prefix:'',suffix:'夜航',removed:'🌜',added:'🌛'})
  })
  it('切换字段并手动审阅，不发送请求，不变更原始文档',async () => {
    const w = open()
    const doc = w.props('doc')
    const expected = JSON.parse(JSON.stringify(doc)) as Doc
    expected.pages[0]!.blocks[0]!.props.subtitle = '周六出发'
    await w.findAll('select')[2]!.setValue('subtitle')
    await w.get('textarea').setValue('周六出发')
    expect(w.get('del').text()).toBe('五')
    expect(w.get('ins').text()).toBe('六')
    await w.get('.primary').trigger('click')
    expect(w.emitted('apply')?.[0]).toEqual([expected,'手动编辑 · 副标题'])
    expect(doc.pages[0]!.blocks[0]!.props.subtitle).toBe('周五出发')
    expect(w.emitted('close')).toHaveLength(1)
    expect(ask).not.toHaveBeenCalled()
  })
  it('逐次确认最小上下文，过滤候选，重生成失败保留已审阅结果',async () => {
    const w = open()
    ask.mockResolvedValueOnce(reply).mockResolvedValueOnce({...reply,flags:['blocked']})
    await w.get('.generate').trigger('click')
    expect(ask).not.toHaveBeenCalled()
    await w.get('input').setValue(true)
    await w.get('.generate').trigger('click')
    await flushPromises()
    expect(ask.mock.calls[0]![0]).toContain('星空之旅')
    expect(JSON.stringify(ask.mock.calls)).not.toMatch(/用户私密要求|周五出发|example.org|私密页|内部项目|13800000000/)
    expect(w.findAll('.options button')).toHaveLength(3)
    await w.findAll('.options button')[2]!.trigger('click')
    expect(w.get('ins').text()).toBe('一起看星星')
    expect(w.get('.generate').attributes('disabled')).toBeDefined()
    await w.get('input').setValue(true)
    await w.get('.generate').trigger('click')
    await flushPromises()
    expect(w.get('[role=alert]').text()).toContain('重试')
    expect(w.get('ins').text()).toBe('一起看星星')
    expect(w.emitted('apply')).toBeUndefined()
  })
  it('丢弃上下文变化前的慢响应，锁定和无文本页禁止应用',async () => {
    const w = open()
    let resolve!: (data:typeof reply)=>void
    ask.mockReturnValueOnce(new Promise(done=>{resolve=done}))
    await w.get('input').setValue(true)
    await w.get('.generate').trigger('click')
    await w.setProps({context:'需求已变'})
    resolve(reply)
    await flushPromises()
    expect(w.find('.options').exists()).toBe(false)
    await w.get('textarea').setValue('新文案')
    await w.setProps({locked:true})
    expect(w.get('.primary').attributes('disabled')).toBeDefined()
    await w.setProps({locked:false})
    await w.get('select').setValue('1')
    expect(w.find('textarea').exists()).toBe(false)
    expect(w.get('.primary').attributes('disabled')).toBeDefined()
  })
})
