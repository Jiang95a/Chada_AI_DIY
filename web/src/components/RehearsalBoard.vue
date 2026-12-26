<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import type { Page } from '@/types/editor'
import { assess, relax, roles, explain } from '@/services/rehearsal'
import { getAccessToken } from '@/services/http'
import Icon from '@/components/ui/Icon.vue'
const props = defineProps<{ pages: Page[]; title: string; demo?: boolean }>()
const emit = defineEmits<{ apply: [Page[]]; tested: [count: number] }>()
const result = computed(() => assess(props.pages))
const changed = computed(() => relax(props.pages, result.value.edits))
const after = computed(() => assess(changed.value))
const focus = ref(1),
  step = ref(0),
  playing = ref(false),
  preview = ref(false)
const current = computed(() => (preview.value ? after.value : result.value))
const active = computed(() => current.value.runs[focus.value]!)
const length = computed(() => Math.max(...current.value.runs.map((x) => x.route.length), 1))
const done = computed(() => step.value >= length.value)
const report = ref<Awaited<ReturnType<typeof explain>>>()
const pending = ref(false),
  failure = ref('')
let timer: number | undefined,
  version = 0
function pause() {
  window.clearInterval(timer)
  playing.value = false
}
function tick() {
  if (done.value) step.value = 0
  step.value++
  if (done.value) {
    pause()
    if (!preview.value) emit('tested', result.value.count)
  }
}
function manual() {
  pause()
  tick()
}
function play() {
  if (playing.value) {
    pause()
    return
  }
  if (done.value) step.value = 0
  playing.value = true
  timer = window.setInterval(tick, 630)
}
function compare() {
  pause()
  preview.value = !preview.value
  step.value = 0
  play()
}
function reset() {
  pause()
  step.value = 0
  preview.value = false
  report.value = undefined
  pending.value = false
  failure.value = ''
  version++
}
watch(() => props.pages, reset, { deep: true })
onBeforeUnmount(reset)
async function requestAdvice() {
  const v = ++version
  pending.value = true
  failure.value = ''
  try {
    const data = await explain(result.value.runs)
    if (v === version) report.value = data
  } catch {
    if (v === version) failure.value = '未取得有效的 AI 建议。仍可查看本地规则检查结果。'
  } finally {
    if (v === version) pending.value = false
  }
}
</script>
<template>
  <div class="reef-board">
    <div class="reef-head">
      <div>
        <span>{{ demo ? '模拟活动' : '当前草稿' }} · 报名路径预演</span>
        <h2>{{ title }}</h2>
      </div>
      <div class="reef-controls">
        <button @click="reset">重置</button><button @click="manual">单步</button
        ><button class="wave-cta" @click="play">{{ playing ? '暂停' : done ? '再次运行' : '开始预演' }}</button>
      </div>
    </div>
    <div class="reef-chart">
      <div class="reef-legend">
        <span>{{ preview ? '修改预览' : '当前流程' }}</span
        ><strong aria-live="polite">{{
          done ? current.count + ' / 4 条路径通过' : '第 ' + step + ' / ' + length + ' 步'
        }}</strong>
      </div>
      <div
        v-for="(test, i) in current.runs"
        :key="i"
        class="reef-row"
        :class="{
          picked: i === focus,
          blocked: step >= test.route.length && !!step && (!test.form || test.edits.length),
        }"
      >
        <button @click="focus = i" :aria-pressed="focus === i">
          <b>0{{ i + 1 }}</b> {{ roles[i]?.title }}
        </button>
        <div class="reef-track">
          <div class="reef-fill" :style="{ width: 100 * Math.min(1, step / Math.max(1, test.route.length)) + '%' }">
            <i />
          </div>
          <span
            v-for="(p, j) in test.route"
            :key="p"
            :style="{ left: (100 * (j + 1)) / test.route.length + '%' }"
            :title="pages[p]?.name"
          ></span>
        </div>
        <strong>{{
          !step ? '待运行' : step < test.route.length ? '前进中' : test.edits.length || !test.form ? '受阻' : '通过'
        }}</strong>
      </div>
      <div class="reef-route">
        <b>{{ roles[focus]?.detail }}</b
        ><span v-for="n in active.route.slice(0, step)" :key="n">→ {{ pages[n]?.name }}</span>
      </div>
    </div>
    <p class="reef-caption">按可见的站内跳转检查报名表必填条件。不会提交表单，也不代表真实参与率。</p>
    <template v-if="done">
      <div class="reef-grid">
        <div>
          <h3>路径明细</h3>
          <button v-for="(r, i) in current.runs" :key="i" class="reef-finding" @click="focus = i">
            <b>{{ roles[i]?.title }}</b
            ><span>{{ r.reason }}</span>
          </button>
        </div>
        <div>
          <h3>本地规则建议</h3>
          <p v-if="!result.edits.length">
            {{
              result.count === 4
                ? '所有测试角色都可以走到报名表。发布前请另行检查知情同意与提交结果。'
                : '请在编辑器中连接首页与报名表，再运行预演。'
            }}
          </p>
          <template v-else>
            <p v-for="e in result.edits" :key="[e.page, e.block, e.field].join('-')">
              {{ pages[e.page]?.name }} · {{ e.label }}　<b>必填 → 选填</b>
            </p>
            <p>预计通过 {{ result.count }} → {{ after.count }} 条。请核对活动是否确实需要这些信息。</p>
            <div class="reef-controls">
              <button @click="compare">{{ preview ? '返回原版' : '预览修改并复测' }}</button
              ><button v-if="preview" class="wave-cta" @click="emit('apply', changed)">
                {{ demo ? '应用到样例' : '应用到草稿' }}
              </button>
            </div>
          </template>
        </div>
      </div>
      <aside v-if="!demo && getAccessToken() && !preview" class="reef-ai">
        <h3><Icon name="spark" /> AI 复核</h3>
        <p>仅发送模拟角色、可达状态和冲突数量。不会发送表单内容或学生记录。</p>
        <button :disabled="pending" @click="requestAdvice">{{ pending ? '正在请求智能体…' : '获取替代方案' }}</button>
        <p role="status">{{ failure || report?.suggestion }}</p>
        <small v-if="report"
          >耗时 {{ report.ms }} ms · 资料命中 {{ report.hits }} 条 · 工具
          {{ report.tools.join('、') || '本轮未调用' }}</small
        >
      </aside>
    </template>
  </div>
</template>
<style scoped>
.reef-board {
  color: var(--ink-900);
  text-align: left;
  line-height: 1.65;
  font-size: 15px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.reef-head,
.reef-controls,
.reef-legend,
.reef-route {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.reef-head,
.reef-legend {
  justify-content: space-between;
}
.reef-head > div:first-child {
  min-width: 0;
  flex: 1 1 220px;
}
.reef-head span,
.reef-caption,
small {
  color: var(--ink-600);
  font-size: 13px;
}
h2,
h3,
p {
  margin: 0 0 10px;
}
h2 {
  font-size: clamp(22px, 3vw, 31px);
  font-weight: 650;
}
h3 {
  font-size: 17px;
}
button {
  min-height: 44px;
  padding: 0 15px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  cursor: pointer;
  font: inherit;
  font-size: 14px;
}
button:hover {
  border-color: var(--brand-500);
}
.wave-cta {
  background: var(--primary);
  color: white;
}
.reef-chart {
  padding: clamp(12px, 3vw, 30px);
  background:
    radial-gradient(#c7f5fc20 1px, transparent 1px) 0 0 / 18px 18px,
    linear-gradient(122deg, #102e3d, #104b51);
  border-radius: 20px;
  color: white;
  margin: 16px 0 10px;
}
.reef-legend {
  font-size: 13px;
  letter-spacing: 1px;
  margin-bottom: 15px;
}
.reef-row {
  --beam: #70e7ca;
  display: grid;
  grid-template-columns: auto 1fr 58px;
  align-items: center;
  gap: 20px;
  border-radius: 10px;
  margin: 5px 0;
  font-size: 14px;
}
.reef-row.picked {
  background: #d3fffc12;
}
.reef-row.blocked {
  --beam: #ffb17a;
}
.reef-row button {
  background: none;
  color: white;
  border: 0;
  padding-inline: 10px;
}
.reef-row b {
  font: 12px monospace;
  color: #9dd1d6;
  margin-right: 5px;
}
.reef-row strong {
  font-size: 13px;
  color: var(--beam);
  font-weight: 500;
  text-align: center;
}
.reef-track {
  height: 2px;
  background: #ffffff40;
  position: relative;
}
.reef-fill {
  height: 100%;
  background: var(--beam);
  position: relative;
  transition: width 0.48s ease-out;
}
.reef-fill i,
.reef-track span {
  position: absolute;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  top: 50%;
  background: #80a4aa;
  transform: translate(-50%, -50%);
}
.reef-fill i {
  width: 14px;
  height: 14px;
  left: 100%;
  z-index: 1;
  background: var(--beam);
  box-shadow:
    0 0 0 6px #ffffff19,
    0 0 20px var(--beam);
}
.reef-route {
  font-size: 13px;
  color: #c9ebec;
  margin-top: 16px;
  border-top: 1px solid #ffffff25;
  padding-top: 14px;
}
.reef-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 28px;
  margin: 24px 0;
}
.reef-finding {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 12px;
  text-align: left;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--line);
  padding: 7px 0;
  border-radius: 0;
}
.reef-finding b {
  flex-shrink: 0;
}
.reef-ai {
  background: var(--surface-mist);
  padding: 16px;
  border-radius: 15px;
}
@media (max-width: 680px) {
  .reef-grid {
    grid-template-columns: 1fr;
  }
  .reef-row {
    gap: 10px;
    grid-template-columns: 88px 1fr 44px;
  }
  .reef-row button {
    padding: 0;
    font-size: 13px;
  }
  .reef-row b {
    display: none;
  }
  .reef-controls button {
    padding: 0 11px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .reef-fill {
    transition: none;
  }
}
</style>
