<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'
import { askAgent, extractJson, PLAN_SYSTEM_EXTRA, probeAgent } from '@/services/agent'
import { buildPlanPrompt, normalizePlan, planToDoc } from '@/services/planner'
import { runContinuation, scripts } from '@/services/theatre'
import { getAccessToken } from '@/services/http'
const running = ref(false)
const results = ref<string[]>([])
let closed = false
onBeforeUnmount(() => {
  closed = true
})
async function check() {
  if (running.value) return
  running.value = true
  results.value = []
  const owner = getAccessToken()
  const valid = () => !closed && !!owner && owner === getAccessToken()
  let phase = '连接检查'
  try {
    if (!owner) {
      results.value.push('请先登录。')
      return
    }
    const status = await probeAgent(5000)
    if (!valid()) return
    if (!status.ok) {
      results.value.push(status.health?.ok ? '模型未配置，未发起生成。' : '服务未就绪，请检查业务后端与智能体。')
      return
    }
    results.value.push('智能体已连接，等待模型返回活动方案。')
    phase = '活动生成'
    const reply = await askAgent(buildPlanPrompt('校园读书会招新，包含活动介绍和报名表'), {
      systemExtra: PLAN_SYSTEM_EXTRA,
    })
    if (!valid()) return
    const plan = normalizePlan(extractJson(reply.reply))
    if (!plan || !reply.execution?.model_calls || reply.flags.length) throw Error()
    const doc = planToDoc(plan)
    if (!doc.pages.some((p) => p.blocks.some((b) => b.type === 'form'))) throw Error()
    results.value[0] = `活动生成通过 · ${doc.pages.length} 页 · 模型调用 ${reply.execution.model_calls} 次`
    phase = '剧场续写'
    const scene = scripts[0]!,
      branch = scene.branches[0]!
    const { execution, script } = await runContinuation(scene, branch, branch.endings[0]![0])
    if (!valid()) return
    if (!execution?.model_calls) throw Error()
    results.value.push(`剧场续写通过 · ${script.choices.length} 个回应 · 模型调用 ${execution.model_calls} 次`)
  } catch {
    if (valid()) results.value.push(`${phase}未通过：请检查服务连接、执行指标、护栏或返回格式。未使用模板替代。`)
  } finally {
    running.value = false
    if (!closed && owner !== getAccessToken()) results.value = ['登录状态已变化，请重新检查。']
  }
}
</script>
<template>
  <details class="model-check">
    <summary>答辩前检查 · 在线模型</summary>
    <p>
      只发送固定的读书会招新需求和虚构宿舍对白，不读取本页输入，不创建项目。最多发起两次智能体请求，可能产生费用和服务端会话记录。
    </p>
    <button type="button" :disabled="running" @click="check">
      {{ running ? '检查中…' : '验证活动生成与剧场续写' }}
    </button>
    <div role="status">
      <p v-for="line in results" :key="line">{{ line }}</p>
    </div>
  </details>
</template>
<style scoped>
.model-check {
  padding: 16px 20px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
  color: var(--ink-900);
  font-size: 14px;
  line-height: 1.65;
}
summary {
  cursor: pointer;
  font-weight: 600;
}
button {
  background: var(--primary);
  color: white;
  padding: 12px;
  border: 0;
  border-radius: 10px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.65;
}
</style>
