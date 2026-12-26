import { reactive } from 'vue'
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import WorkflowReceipt from '@/components/studio/WorkflowReceipt.vue'
import { examplePages } from '@/services/rehearsal'
import { localDoc } from '@/services/planner'
import type { Page } from '@/types/editor'
it('显示真实检索失败与工具计数，不呈现工具正文；报名调整可撤销', async () => {
  const doc = reactive(localDoc('社团招新').doc)
  doc.pages = examplePages()
  const wrapper = mount(WorkflowReceipt, {
    props: {
      doc,
      fallback: '',
      reply: {
        threadId: '1',
        reply: '',
        ragHits: 0,
        latencyMs: 51,
        flags: [],
        toolCalls: [{ name: 'calculate', result: 'private' }],
        execution: {
          retrieval: 'failed',
          model_calls: 2,
          graph_ms: 42,
          review_ms: 3,
          preparation_ms: 6,
          document_ready: true,
        },
      },
    },
  })
  expect(wrapper.text()).toContain('检索失败')
  expect(wrapper.text()).toContain('模型 2 次')
  expect(wrapper.text()).toContain('42 ms')
  expect(wrapper.text()).not.toContain('private')
  expect(wrapper.text()).toContain('1 / 4')
  await wrapper.get('button').trigger('click')
  const next = wrapper.emitted<[Page[]]>('apply')![0]![0]
  const original = doc.pages
  doc.pages = next
  await wrapper.vm.$forceUpdate()
  expect(wrapper.text()).toContain('4 / 4')
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('apply')![1]![0]).toEqual(original)
})
