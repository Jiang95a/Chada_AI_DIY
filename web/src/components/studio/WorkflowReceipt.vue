<script setup lang="ts">
import { computed, shallowRef, watch, toRaw } from 'vue'
import type { Doc, Page } from '@/types/editor'
import type { AgentReply } from '@/services/agent'
import { assess, relax, roles } from '@/services/rehearsal'
const props = defineProps<{ doc: Doc; reply?: AgentReply; fallback: string }>()
const emit = defineEmits<{ apply: [Page[]] }>()
const execution = computed(() => props.reply?.execution)
const checks = computed(() => assess(props.doc.pages))
const proposed = computed(() => relax(props.doc.pages, checks.value.edits))
const previous = shallowRef<Page[]>()
let applied: Page[] | undefined
watch(
  () => props.doc.pages,
  (next) => {
    if (toRaw(next) !== applied) previous.value = undefined
  },
  { flush: 'sync' }
)
function toggle() {
  if (previous.value) {
    emit('apply', previous.value)
    previous.value = undefined
  } else {
    previous.value = props.doc.pages
    applied = proposed.value
    emit('apply', applied)
  }
}
const retrieval = computed(() => {
  const count = props.reply?.ragHits ?? 0
  switch (execution.value?.retrieval) {
    case 'disabled':
      return '知识库未启用'
    case 'failed':
      return '检索失败，未引用资料'
    case 'empty':
      return '未命中资料'
    case 'skipped':
      return '未执行检索'
    default:
      return `带入 ${count} 条参考资料`
  }
})
</script>
<template>
  <article class="receipt" aria-label="本次生成记录">
    <small>本次生成记录</small>
    <h2>{{ fallback ? '本地模板' : '智能体工作流' }}</h2>
    <p v-if="fallback">{{ fallback }}</p>
    <ol>
      <template v-if="reply">
        <li>
          <b>上下文准备</b><time v-if="execution">{{ execution.preparation_ms }} ms</time><span>{{ retrieval }}</span>
        </li>
        <li>
          <b>规划与工具</b><time v-if="execution">{{ execution.graph_ms }} ms</time
          ><span
            ><template v-if="execution">模型 {{ execution.model_calls }} 次 · </template>工具
            {{ reply.toolCalls.length }} 次</span
          ><span v-if="reply.toolCalls.length">{{ reply.toolCalls.map((t) => t.name).join(' → ') }}</span>
        </li>
        <li>
          <b>输出检查</b><time v-if="execution">{{ execution.review_ms }} ms</time
          ><span
            >护栏标记 {{ reply.flags.length }} 项<template v-if="execution">
              · {{ execution.document_ready ? '文档已补齐' : '未返回完整文档' }}</template
            ></span
          >
        </li>
      </template>
      <li v-else><b>本地组装</b><span>按需求匹配模板，未使用模型结果</span></li>
      <li>
        <b>报名路径复测</b><span v-if="!checks.runs.some((r) => r.form)">未找到可达报名表。无需报名的活动可跳过。</span>
        <template v-else>
          <span>{{ checks.count }} / {{ roles.length }} 种参与方式可报名</span>
          <details>
            <summary>查看模拟结果</summary>
            <p v-for="(r, i) in checks.runs" :key="i">{{ roles[i]?.title }}：{{ r.reason }}</p>
          </details>
          <p v-if="checks.edits.length">
            将「{{ checks.edits.map((e) => e.label).join('、') }}」改为选填后，预计
            {{ assess(proposed).count }} 种方式可报名。
          </p>
          <button v-if="previous || checks.edits.length" type="button" @click="toggle">
            {{ previous ? '撤销选填调整' : '改为选填并复测' }}
          </button>
        </template>
      </li>
    </ol>
  </article>
</template>
<style scoped>
.receipt {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 22px;
  overflow-wrap: anywhere;
  color: var(--ink-900);
}
small,
summary {
  color: var(--primary);
}
h2 {
  font-size: 21px;
  margin: 6px 0 14px;
}
ol {
  list-style: none;
  margin: 0;
  padding: 0 0 0 6px;
}
li {
  position: relative;
  border-left: 2px solid var(--line);
  padding: 0 0 18px 18px;
  font-size: 14px;
}
li:last-child {
  padding-bottom: 0;
  border-color: transparent;
}
li:before {
  content: '';
  position: absolute;
  left: -6px;
  top: 6px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--primary);
}
span,
p,
time {
  color: var(--ink-600);
  line-height: 1.6;
  font-size: 13px;
}
span {
  display: block;
  margin: 4px 0;
}
time {
  float: right;
  font-variant-numeric: tabular-nums;
}
summary,
button {
  cursor: pointer;
}
button {
  background: var(--primary);
  color: white;
  border: 0;
  border-radius: 12px;
  padding: 12px 15px;
  font-weight: 600;
}
</style>
