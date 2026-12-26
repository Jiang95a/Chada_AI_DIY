<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Doc } from '@/types/editor'
import { aiIssue, applyCopy, copyDiff, copyIssue, copyTargets, goals, rewriteCopy, tones } from '@/services/copyLab'

const props = defineProps<{ doc: Doc; context: string; locked: boolean }>()
const emit = defineEmits<{ apply: [doc: Doc, label: string]; close: [] }>()
const dialog = ref<HTMLDialogElement>()
const targets = computed(() => copyTargets(props.doc))
const p = ref(0),
  b = ref(0),
  key = ref('')
const blocks = computed(() => targets.value.filter((t) => t.p === p.value))
const fields = computed(() => blocks.value.filter((t) => t.b === b.value))
const field = computed(() => fields.value.find((t) => t.key === key.value))
const goal = ref<(typeof goals)[number]>(goals[0]),
  tone = ref<(typeof tones)[number]>(tones[0])
const manual = ref(''),
  candidates = ref<string[]>([]),
  selected = ref(-1)
const text = computed(() => candidates.value[selected.value] ?? manual.value)
const diff = computed(() => copyDiff(field.value?.original ?? '', text.value))
const issue = computed(() => (field.value ? copyIssue(text.value, field.value.limit) : ''))
const aiWarning = computed(() => (field.value ? aiIssue(field.value.original, field.value.limit) : ''))
const consent = ref(false),
  pending = ref(false),
  error = ref('')
let ticket = 0
function invalidate() {
  ticket++
  pending.value = consent.value = false
  error.value = ''
  selected.value = -1
  candidates.value = []
}
function choose(page: number, block?: number, prop?: string) {
  invalidate()
  p.value = page
  b.value = block ?? blocks.value[0]?.b ?? -1
  key.value = prop ?? fields.value[0]?.key ?? ''
  manual.value = field.value?.original ?? ''
}
watch(
  () => props.doc,
  () => {
    const current = field.value ?? targets.value[0]
    choose(current?.p ?? 0, current?.b, current?.key)
  },
  { deep: true, immediate: true, flush: 'sync' }
)
watch([goal, tone, () => props.context, () => props.locked], invalidate, { flush: 'sync' })
onMounted(() => {
  const el = dialog.value!
  if (el.showModal) el.showModal()
  else el.open = true
})
onBeforeUnmount(() => {
  ticket++
})
function close() {
  invalidate()
  dialog.value?.close?.()
  emit('close')
}
async function generate() {
  const target = field.value
  if (!target || props.locked || pending.value || !consent.value || aiWarning.value) return
  const request = ++ticket
  consent.value = false
  pending.value = true
  error.value = ''
  try {
    const options = await rewriteCopy(target, goal.value, tone.value)
    if (ticket !== request) return
    candidates.value = options
    selected.value = 0
  } catch {
    if (ticket === request) error.value = '未获得可用的安全候选，请重试或手动编辑。'
  } finally {
    if (ticket === request) pending.value = false
  }
}
function apply() {
  const target = field.value
  if (!target || props.locked || pending.value) return
  const doc = applyCopy(props.doc, target, text.value)
  if (!doc) return
  emit('apply', doc, `${selected.value < 0 ? '手动编辑' : 'AI 改写'} · ${target.label}`)
  close()
}
</script>

<template>
  <dialog ref="dialog" class="copy-lab" aria-label="局部文案编辑" @cancel.prevent="close">
    <header>
      <div>
        <small>COPY LAB / 局部编辑</small>
        <h2>文案工作台</h2>
      </div>
      <button type="button" aria-label="关闭文案工作台" @click="close">关闭 ×</button>
    </header>
    <main>
      <div class="location">
        <label
          >页面<select :value="p" @change="choose(Number(($event.target as HTMLSelectElement).value))">
            <option v-for="(page, i) in doc.pages" :key="i" :value="i">{{ i + 1 }} · {{ page.name }}</option>
          </select></label
        >
        <label
          >内容块<select
            :value="b"
            :disabled="!blocks.length"
            @change="choose(p, Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="t in blocks.filter((v, i, a) => !i || a[i - 1]?.b !== v.b)" :key="t.b" :value="t.b">
              {{ t.blockLabel }}
            </option>
          </select></label
        >
        <label
          >文本字段<select
            :value="key"
            :disabled="!fields.length"
            @change="choose(p, b, ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="t in fields" :key="t.key" :value="t.key">{{ t.label }}</option>
          </select></label
        >
      </div>
      <div v-if="field" class="desk">
        <section>
          <h3>
            手动编辑 <span>{{ manual.length }} / {{ field.limit }}</span>
          </h3>
          <textarea
            v-model="manual"
            :maxlength="field.limit"
            aria-label="手动文案"
            rows="4"
            :disabled="locked || pending"
            @focus="selected = -1"
            @input="selected = -1"
          />
          <h3>AI 改写 <span>以原文为准</span></h3>
          <div class="pair">
            <label
              >目标<select v-model="goal">
                <option v-for="item in goals" :key="item">{{ item }}</option>
              </select></label
            >
            <label
              >语气<select v-model="tone">
                <option v-for="item in tones" :key="item">{{ item }}</option>
              </select></label
            >
          </div>
          <p v-if="aiWarning">原文：{{ aiWarning }}</p>
          <label v-else class="consent"
            ><input v-model="consent" type="checkbox" :disabled="locked || pending" />确认本次仅向 AI
            发送右侧或下方的原文、字段名、字数上限、目标和语气。请先核对隐私信息。</label
          >
          <button class="generate" :disabled="locked || pending || !consent || !!aiWarning" @click="generate">
            {{ pending ? '生成中…' : candidates.length ? '重新生成' : '生成 AI 候选' }}
          </button>
          <p v-if="error" role="alert">{{ error }}</p>
        </section>
        <section aria-label="差异审阅">
          <h3>
            差异审阅 <span>{{ selected < 0 ? '手动稿' : `AI 候选 ${selected + 1}` }}</span>
          </h3>
          <div v-if="candidates.length" class="options">
            <button :aria-pressed="selected === -1" @click="selected = -1">手动稿</button>
            <button v-for="(item, i) in candidates" :key="item" :aria-pressed="selected === i" @click="selected = i">
              候选 {{ i + 1 }}
            </button>
          </div>
          <small>原文 · {{ field.original.length }} 字符</small>
          <div class="copy">
            {{ diff.prefix }}<del>{{ diff.removed }}</del
            >{{ diff.suffix }}{{ field.original ? '' : '（空）' }}
          </div>
          <small>应用后 · {{ text.length }} 字符</small>
          <div class="copy" aria-live="polite">
            {{ diff.prefix }}<ins>{{ diff.added }}</ins
            >{{ diff.suffix }}
          </div>
          <p v-if="issue" role="alert">{{ issue }}</p>
          <p v-else-if="text === field.original">尚无改动</p>
          <button
            v-if="selected !== -1"
            :disabled="locked || pending"
            @click="
              () => {
                manual = text
                selected = -1
              }
            "
          >
            复制到手动稿继续编辑
          </button>
        </section>
      </div>
      <p v-else>此页没有可编辑的文本字段。链接和表单受保护，请选择其他页面。</p>
    </main>
    <footer>
      <span>{{ locked ? '画布处理中，暂不可应用' : '仅替换一个字段，链接与表单保持不变' }}</span>
      <button
        class="primary"
        :disabled="locked || pending || !field || !!issue || field.original === text"
        @click="apply"
      >
        确认应用
      </button>
    </footer>
  </dialog>
</template>

<style scoped>
.copy-lab {
  --line: #2b415e;
  --light: #a9c1dd;
  color-scheme: dark;
  margin: auto;
  padding: 0;
  width: min(920px, 95vw);
  max-width: 95vw;
  max-height: 92dvh;
  border: 1px solid #395878;
  border-radius: 20px;
  color: #edf6ff;
  background: radial-gradient(ellipse at top left, #163356, transparent 53%), #091425;
  box-shadow: 0 22px 96px #0009;
  font:
    14px/1.55 system-ui,
    sans-serif;
}
.copy-lab[open] {
  display: flex;
  flex-direction: column;
}
.copy-lab::backdrop {
  background: #010817c9;
  backdrop-filter: blur(5px);
}
.copy-lab * {
  box-sizing: border-box;
  min-width: 0;
}
header,
footer,
h3 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
header,
footer,
main {
  padding: 18px 24px;
}
header {
  border-bottom: 1px solid var(--line);
}
footer {
  border-top: 1px solid var(--line);
}
main {
  overflow: auto;
  overscroll-behavior: contain;
}
h2,
h3 {
  margin: 0;
  font-weight: 600;
  color: #eff7ff;
}
h2 {
  font-size: 22px;
}
h3 {
  font-size: 15px;
  margin-bottom: 10px;
}
small {
  color: #80ceff;
  letter-spacing: 0.09em;
  font-size: 12px;
}
span,
label,
p {
  font-size: 13px;
  color: var(--light);
  font-weight: 400;
}
.location,
.desk,
.pair {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.location {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-bottom: 18px;
}
section {
  background: #0c1a2cee;
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 14px;
}
button,
textarea,
select,
.copy {
  font: inherit;
  color: inherit;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: #071222;
  padding: 10px 12px;
}
textarea,
select {
  display: block;
  width: 100%;
  margin-top: 5px;
  color: #edf6ff;
}
textarea {
  resize: vertical;
  margin-bottom: 20px;
}
.copy {
  margin: 6px 0 16px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 23dvh;
  overflow: auto;
  line-height: 1.8;
}
del {
  color: #ffb4bc;
  background: #73294177;
}
ins {
  color: #89f7d6;
  background: #09634e88;
  text-decoration: none;
}
button {
  cursor: pointer;
  background: #142943;
  white-space: nowrap;
}
button:hover:not(:disabled),
button[aria-pressed='true'],
.generate {
  background: #153962;
  border-color: #478dd5;
  color: #c8e8ff;
}
button:disabled {
  cursor: not-allowed;
  opacity: 0.48;
}
.primary {
  background: #2874da;
  color: white;
  border-color: #579df6;
  font-weight: 600;
}
.consent {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 14px 0;
  cursor: pointer;
}
input {
  flex: none;
  margin: 4px 0;
  accent-color: #4aaaff;
}
.generate {
  width: 100%;
}
.options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}
.options button {
  font-size: 13px;
  padding: 7px 9px;
}
p[role='alert'] {
  color: #ffbcaa;
}
@media (max-width: 680px) {
  .desk {
    grid-template-columns: 1fr;
  }
  header,
  footer,
  main,
  section {
    padding: 12px;
  }
  .location {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .location label:first-child {
    grid-column: 1/-1;
  }
  textarea,
  select {
    font-size: 16px;
  }
}
</style>
