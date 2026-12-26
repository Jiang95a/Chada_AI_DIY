<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount, toRaw } from 'vue'
import { assess, relax, roles } from '@/services/rehearsal'
import { goals, candidates, recommended, requestPanel, type Goal, type Decision } from '@/services/panel'
import { getAccessToken } from '@/services/http'
import type { Page } from '@/types/editor'
const props = defineProps<{ pages: Page[]; offline?: boolean; locked?: boolean }>()
const emit = defineEmits<{ apply: [pages: Page[]] }>()
const rows = computed(() => candidates(props.pages))
const priority = ref<Goal>('privacy')
const chosen = ref<number[]>([])
const decision = ref<Decision>()
const pending = ref(false),
  failed = ref(false)
const backup = shallowRef<Page[]>()
let version = 0
function reset() {
  version++
  pending.value = false
  decision.value = undefined
  failed.value = false
  const suggestions = recommended(rows.value, priority.value)
  chosen.value = rows.value.flatMap((r, i) => (suggestions.includes(r.edit) ? [i] : []))
}
watch([rows, priority], reset, { immediate: true, flush: 'sync' })
watch(
  () => props.pages,
  (next) => {
    if (toRaw(next) !== applied) backup.value = undefined
  }
)
onBeforeUnmount(() => version++)
const before = computed(() => assess(props.pages))
const draft = computed(() =>
  relax(
    props.pages,
    rows.value.filter((_, i) => chosen.value.includes(i)).map((r) => r.edit)
  )
)
const after = computed(() => assess(draft.value))
let applied: Page[] | undefined
function apply() {
  if (backup.value) {
    emit('apply', backup.value)
    backup.value = undefined
    return
  }
  backup.value = props.pages
  applied = draft.value
  emit('apply', applied)
}
async function review() {
  if (props.offline || pending.value || !getAccessToken()) return
  const id = ++version,
    owner = getAccessToken()
  pending.value = true
  failed.value = false
  decision.value = undefined
  try {
    const result = await requestPanel(rows.value, priority.value)
    if (id !== version || owner !== getAccessToken()) return
    decision.value = result
    chosen.value = [...result.approved]
  } catch {
    if (id === version) failed.value = true
  } finally {
    if (id === version) pending.value = false
  }
}
</script>
<template>
  <details v-if="rows.length || backup" class="panel">
    <summary>报名优化工坊 · {{ backup ? '已应用' : `${rows.length} 项可复核` }}</summary>
    <div v-if="backup" class="applied">
      已调整本次草稿，当前 {{ before.count }} / 4 条路径通过。<button @click="apply" :disabled="locked">
        撤销本次优化
      </button>
    </div>
    <template v-else>
      <p>选择目标，先按本地规则试算。只改变勾选字段的必填状态，不移除字段，也不发布项目。</p>
      <div class="goals">
        <button v-for="(label, key) in goals" :key="key" :aria-pressed="priority === key" @click="priority = key">
          {{ label }}
        </button>
      </div>
      <div v-if="!offline && getAccessToken() && rows.length <= 20" class="review">
        <button :disabled="pending || locked" @click="review">
          {{ pending ? '正在策划与复核…' : '请 AI 策划与复核' }}
        </button>
        <small>两次模型调用，仅发送目标、约束类别和影响数量，不发送字段名。可能产生费用。</small>
      </div>
      <div role="status">
        <p v-if="decision">
          策划建议 {{ decision.selected.length }} 项 · {{ decision.plan_ms }} ms → 独立复核通过
          {{ decision.approved.length }} 项 · {{ decision.review_ms }} ms。可人工调整。
        </p>
        <p v-else-if="failed">未获得完整审核结果，保留原有选择。未修改草稿。</p>
      </div>
      <label v-for="(row, i) in rows" :key="i">
        <input v-model="chosen" type="checkbox" :value="i" :disabled="pending" />
        <span
          >{{ pages[row.edit.page]?.name }} · {{ row.edit.label }} 改为选填<small
            >影响：{{ row.roles.join('、') }}</small
          ></span
        >
        <b v-if="decision">{{
          decision.approved.includes(i) ? '复核通过' : decision.selected.includes(i) ? '建议保留必填' : '未入选'
        }}</b>
      </label>
      <div class="compare" aria-live="polite">
        <strong>可报名 {{ before.count }} → {{ after.count }} / 4</strong
        ><span v-for="(run, i) in after.runs" :key="i"
          >{{ roles[i]?.title }} ·
          {{
            !run.form ? '不可达' : run.edits.length ? '受阻' : before.runs[i]?.edits.length ? '新增通过' : '通过'
          }}</span
        >
      </div>
      <button class="accept" :disabled="pending || locked || !chosen.length" @click="apply">
        应用 {{ chosen.length }} 项调整
      </button>
    </template>
  </details>
</template>
<style scoped>
.panel {
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  margin: 16px 0;
  color: var(--ink-900);
  background: var(--surface);
  font-size: 14px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  font-weight: 700;
}
button {
  color: var(--primary);
  border: 1px solid var(--line);
  border-radius: 12px;
  cursor: pointer;
  background: var(--surface);
  padding: 10px 14px;
  min-height: 44px;
  font-weight: 600;
}
button[aria-pressed='true'],
.accept {
  background: var(--primary);
  color: white;
}
button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
.goals,
.review,
.applied,
.compare,
label {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 14px;
}
.review small,
label span {
  flex: 1 1 160px;
}
small {
  display: block;
  color: var(--ink-600);
}
label {
  padding-top: 12px;
  border-top: 1px solid var(--line);
  cursor: pointer;
}
input {
  accent-color: var(--primary);
  width: 18px;
  height: 18px;
}
.compare {
  background: color-mix(in srgb, var(--primary) 8%, var(--surface));
  padding: 12px;
  border-radius: 12px;
  margin-bottom: 12px;
}
.compare strong {
  flex-basis: 100%;
}
.compare span {
  font-size: 13px;
}
b {
  color: var(--primary);
}
</style>
