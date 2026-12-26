<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import CanvasStage from '@/components/studio/CanvasStage.vue'
import BlockView from '@/components/editor/BlockView.vue'
import { themeCssVars } from '@/utils/theme'
import { metaOf } from '@/data/blockCatalog'
import { useStudioSession } from '@/services/studioSession'
import CopyLab from '@/components/studio/CopyLab.vue'
import { assess } from '@/services/rehearsal'
import type { Doc } from '@/types/editor'
import { onMounted } from 'vue'
import { DOMAINS } from '@/services/creationScenes'
import { roles } from '@/services/rehearsal'
import { useProjectStore, isLocalDraft } from '@/stores/projects'
import { pushToast } from '@/composables/useToast'

const router = useRouter()
const projects = useProjectStore()
const {
  brief,
  title,
  plan,
  blocked,
  current,
  result,
  before,
  accepted,
  pending,
  failed,
  report,
  run,
  review,
  decision: toggleDecision,
  graph,
  info,
  dirty,
  source,
  aiBusy,
  fileRef,
  proposal,
  history,
  cursor,
  note,
  step,
  save,
  edit,
  acceptAI,
  generate,
  cancel,
  download,
  upload,
  context,
} = useStudioSession()
const inspecting = ref(-1)
const snapshot = computed(() => history.value[inspecting.value]?.file)
function inspectVersion() {
  if (!snapshot.value) return
  step(inspecting.value)
  closePanel()
}
function showDelta(doc: Doc | null | undefined) {
  if (!doc) return '待规划'
  return `${doc.pages.length} 页 · ${doc.pages.reduce((n, p) => n + p.blocks.length, 0)} 个组件 · ${assess(doc.pages).count}/4 路径通过`
}
const modal = ref<'history' | 'generate' | 'copy' | ''>('')
const dialog = ref<HTMLDialogElement>()
const filePicker = ref<HTMLInputElement>()
const savingFile = ref(false)
const locked = computed(() => saving.value || savingFile.value)
function openPanel(mode: 'history' | 'generate') {
  inspecting.value = -1
  modal.value = mode
  if (dialog.value?.showModal) dialog.value.showModal()
  else if (dialog.value) dialog.value.open = true
}
function closePanel() {
  if (dialog.value?.close) dialog.value.close()
  else if (dialog.value) dialog.value.open = false
  modal.value = ''
}
function pick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  savingFile.value = true
  void upload(file).finally(() => (savingFile.value = false))
}
function applyCopy(doc: Doc, label: string) {
  edit(doc, label)
  modal.value = ''
}
function shortcuts(e: KeyboardEvent) {
  if (locked.value || modal.value || e.isComposing || !(e.ctrlKey || e.metaKey)) return
  if (e.key.toLowerCase() === 's') {
    e.preventDefault()
    save()
    return
  }
  if ((e.target as Element)?.closest?.('input,textarea,[contenteditable]')) return
  if (e.key.toLowerCase() === 'z') {
    e.preventDefault()
    step(cursor.value + (e.shiftKey ? 1 : -1))
  }
}
onMounted(() => window.addEventListener('keydown', shortcuts))
onBeforeUnmount(() => window.removeEventListener('keydown', shortcuts))
const pageIndex = ref(0)
const page = computed(() => current.value?.pages[pageIndex.value])
const saving = ref(false)
const created = ref('')
const error = ref('')
let disposed = false
onBeforeUnmount(() => {
  disposed = true
})
watch(
  current,
  () => {
    pageIndex.value = 0
    created.value = error.value = ''
  },
  { flush: 'sync' }
)
const states = computed(() => [
  blocked.value ? '暂停' : brief.value.trim() ? '就绪' : '待输入',
  !plan.value ? '待规划' : current.value ? '完成' : '待更新',
  current.value ? '完成' : '等待',
  result.value ? '完成' : '等待',
  !result.value ? '等待' : pending.value ? '复核中' : failed.value ? '未取得' : report.value ? '已返回' : '待复核',
  !result.value ? '等待' : saving.value ? '创建中' : accepted.value ? '已采纳' : '待确认',
])
const canRun = computed(
  () => !saving.value && !blocked.value && !!brief.value.trim() && (!plan.value || !!title.value.trim())
)
async function create() {
  if (
    locked.value ||
    aiBusy.value ||
    pending.value ||
    !accepted.value ||
    !current.value ||
    !plan.value ||
    blocked.value
  )
    return
  saving.value = true
  error.value = ''
  try {
    if (!created.value) {
      const doc = current.value
      const project = await projects.createProjectRemote({
        title: doc.title,
        type: plan.value.scene,
        org: doc.meta.org,
        document: doc,
      })
      if (disposed) return
      created.value = project.id
      if (isLocalDraft(project)) pushToast('网络不可用，已创建本机离线草稿', 'warn')
    }
    if (dirty.value || !fileRef.value) save()
    const back = fileRef.value && !dirty.value ? '?board=' + encodeURIComponent(fileRef.value.id) : ''
    if (await router.push(`/editor/${created.value}${back}`)) error.value = '已创建草稿，请重试打开。'
  } catch {
    error.value = created.value ? '已创建草稿，请重试打开。' : '创建失败，请检查登录状态后重试。'
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <main class="island-flow">
    <nav>
      <RouterLink to="/desk">← 创作桌面</RouterLink>
      <div class="brand">
        <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
          <circle cx="22" cy="16" r="11" fill="#ff9679" />
          <path
            d="M2 26 Q10 20 20 26T38 26M6 32 Q12 28 20 32T34 32"
            fill="none"
            stroke="#fdf0dd"
            stroke-width="2.6"
            stroke-linecap="round"
          />
        </svg>
        <div>
          <small>心屿同行　/　STUDIO</small>
          <h1>AI 创作画布</h1>
        </div>
      </div>
      <span class="summary" aria-live="polite">{{
        pending
          ? 'AI 复核中'
          : report
            ? 'AI 已返回建议'
            : source + ' · ' + (dirty ? '未保存' : fileRef ? '本机已存' : '新画布')
      }}</span>
      <RouterLink to="/projects">我的项目 ↗</RouterLink>
    </nav>
    <div class="studio-tools" role="toolbar" aria-label="画布工具">
      <button :disabled="locked" @click="save()">保存</button>
      <button :disabled="locked" @click="save(true)">另存副本</button>
      <button :disabled="locked" @click="filePicker?.click()">导入</button>
      <input ref="filePicker" type="file" hidden accept=".json,application/json" @change="pick" />
      <button :disabled="locked" @click="download">导出</button>
      <button :disabled="locked || (cursor <= 0 && !dirty)" @click="step(cursor - 1)">↶ 撤销</button>
      <button :disabled="locked || cursor >= history.length - 1" @click="step(cursor + 1)">↷ 重做</button>
      <button :disabled="locked" @click="openPanel('history')">版本 {{ history.length }}</button>
      <button class="accent" :disabled="locked || blocked || !brief.trim()" @click="openPanel('generate')">
        ✦ AI 生成活动方案
      </button>
      <button :disabled="locked || !current || blocked" @click="modal = 'copy'">局部改写</button>
    </div>
    <div class="notice" role="status" v-if="info">{{ info }}</div>
    <CanvasStage v-model:graph="graph" :states="states">
      <template #0>
        <div class="choices">
          <button
            v-for="scene in DOMAINS"
            :key="scene.id"
            class="chip"
            :disabled="saving"
            @click="brief = scene.prompt"
          >
            {{ scene.label }}
          </button>
        </div>
        <textarea
          v-model="brief"
          aria-label="活动需求"
          maxlength="600"
          :disabled="saving"
          placeholder="描述公开活动的主题、时间、地点与报名方式"
        />
        <small v-if="blocked" role="alert">已暂停。若有即时危险，请联系当地急救或可信任的人。</small>
        <small v-else>只写公开活动信息，勿填个人经历或联系方式。</small>
        <details v-if="context">
          <summary>已接入 {{ context.length }} 字创作要求</summary>
          <p>{{ context }}</p>
        </details>
        <button class="action primary" :disabled="!canRun" @click="run">▷　运行本地规划与沙盘</button>
      </template>
      <template #1>
        <template v-if="plan">
          <input v-model="title" aria-label="活动标题" placeholder="填写活动标题" maxlength="40" :disabled="saving" />
          <small>{{ source }} · {{ plan.scene }}　/　{{ plan.doc.pages.length }} 页</small>
          <button
            v-for="(p, i) in plan.doc.pages"
            :key="p.id"
            class="page-row"
            :disabled="!current"
            :aria-pressed="!!current && pageIndex === i"
            @click="pageIndex = i"
          >
            <strong>{{ p.name }}</strong
            ><span>{{ p.blocks.length }} 组件 →</span>
          </button>
          <button v-if="!current" class="action" :disabled="!canRun" @click="run">更新标题并重新预演</button>
        </template>
        <p v-else>需求已更改。运行本地规划，重新匹配活动模板。</p>
      </template>
      <template #2>
        <template v-if="page && current">
          <div class="row">
            <select v-model="pageIndex" aria-label="预览页面">
              <option v-for="(p, i) in current.pages" :key="p.id" :value="i">{{ p.name }}</option></select
            ><small>只读 · 滚动查看</small>
          </div>
          <div
            :key="page.id"
            class="screen"
            :style="themeCssVars(current.theme)"
            tabindex="0"
            aria-label="组件只读预览"
          >
            <div inert>
              <BlockView
                v-for="block in page.blocks.filter((b) => !b.hidden)"
                :key="block.id"
                :block="block"
                :pages="current.pages"
                :theme="current.theme"
                mode="preview"
              />
            </div>
          </div>
          <small>{{
            page.blocks
              .filter((b) => !b.hidden)
              .map((b) => metaOf(b.type).label)
              .join(' · ')
          }}</small>
        </template>
        <p v-else>等待页面规划。预览使用编辑器的实际组件。</p>
      </template>
      <template #3>
        <template v-if="result">
          <div class="row">
            <strong>{{ result.count }} / {{ roles.length }} 路径通过</strong><small>本地模拟 · 不提交</small>
          </div>
          <div v-for="(r, i) in result.runs" :key="i" class="passage" :class="{ issue: !r.form || r.edits.length }">
            <b>{{ roles[i]?.title }}</b
            ><span>{{
              !r.form || r.edits.length ? r.reason : r.route.map((k) => current?.pages[k]?.name).join(' → ')
            }}</span>
          </div>
          <small>仅检查表单可达性与必填冲突，不代表真实报名。</small>
        </template>
        <p v-else>等待组件生成，再模拟四类参与者的报名路径。</p>
      </template>
      <template #4>
        <p>只向 AI 发送模拟角色、可达性和冲突数。不发送需求、页面、字段内容或报名数据。</p>
        <div class="review" aria-live="polite">
          <template v-if="report"
            ><small>AI 返回 · {{ report.ms }} ms · 资料命中 {{ report.hits }}</small>
            <p>{{ report.suggestion }}</p></template
          >
          <template v-else>{{
            pending
              ? '等待智能体返回…'
              : failed
                ? '未取得有效 AI 建议。保留本地结果，可重试。'
                : '尚未请求 AI。建议仅供参考，不会自动修改草稿。'
          }}</template>
        </div>
        <button class="action" :disabled="!result || pending || saving" @click="review">
          {{ pending ? '复核中…' : failed || report ? '重新请求 AI 复核' : '请求 AI 复核（可选）' }}
        </button>
      </template>
      <template #5>
        <template v-if="before && current">
          <strong>{{ current.title }}</strong>
          <p v-if="before.edits.length">
            本地修改：{{ before.edits.map((e) => `「${e.label}」`).join('、') }} 从必填改为选填。{{
              accepted ? '已重新预演。' : '采纳后自动复测。'
            }}
          </p>
          <p v-else>
            {{
              before.count === roles.length
                ? '未发现必填冲突，确认保留当前方案。'
                : '表单不可达，需在编辑器中手动修复跳转。'
            }}
          </p>
          <button class="action" :disabled="saving" @click="toggleDecision">
            {{ accepted ? '撤销采纳' : before.edits.length ? '采纳修改并复测' : '采纳当前方案' }}
          </button>
          <small>创建时保存活动文档到项目，不含复核对话。不会发布。</small>
          <button class="action primary" :disabled="!accepted || locked || aiBusy || pending" @click="create">
            {{ saving ? '正在创建…' : created ? '打开已有草稿' : '创建项目并进入编辑器 →' }}
          </button>
          <small v-if="error" role="alert">{{ error }}</small>
        </template>
        <p v-else>运行本地沙盘后，由你决定是否采纳方案。</p>
      </template>
    </CanvasStage>
    <CopyLab
      v-if="modal === 'copy' && current"
      :doc="current"
      :context="context"
      :locked="locked"
      @apply="applyCopy"
      @close="modal = ''"
    />
    <dialog ref="dialog" class="studio-dialog" aria-label="画布操作" @cancel="modal = ''">
      <button class="dismiss" @click="closePanel">关闭 ×</button>
      <template v-if="modal === 'history'">
        <h2>创作版本</h2>
        <p>本次打开期间保留最近 16 个版本。恢复后可重做，另存为副本可保留分支。</p>
        <button @click="note('手动快照')">＋ 记录当前版本</button>
        <button
          class="version"
          v-for="(s, i) in history"
          :key="i"
          :aria-pressed="i === inspecting"
          @click="inspecting = i"
        >
          {{ i === cursor ? '当前 · ' : '' }}{{ i + 1 }}　{{ s.label }} · {{ s.file.title || '待规划' }} ·
          {{ new Date(s.time).toLocaleTimeString() }}
        </button>
        <template v-if="snapshot"
          ><div class="diff">
            <div>
              <b>当前</b>
              <h3>{{ title }}</h3>
              <p>{{ showDelta(current) }}</p>
              <p>{{ brief }}</p>
            </div>
            <div>
              <b>所选版本</b>
              <h3>{{ snapshot.title }}</h3>
              <p>{{ showDelta(snapshot.doc) }}</p>
              <p>{{ snapshot.brief }}</p>
            </div>
          </div>
          <button @click="inspectVersion">恢复此版</button></template
        >
      </template>
      <template v-if="modal === 'generate'">
        <h2>AI 生成活动方案</h2>
        <p>只发送下列需求和已连接的创作要求。不会上传已有页面、票根或报名数据。可能产生模型费用。</p>
        <pre
          >{{ brief }}
{{ context }}</pre>
        <button v-if="aiBusy" @click="cancel">忽略本次结果</button>
        <button v-else @click="generate">{{ proposal ? '再生成一版' : '确认发送并生成' }}</button>
        <p role="status">{{ info }}</p>
        <template v-if="proposal"
          ><small>{{ proposal.summary }}</small>
          <ol class="plan-stages" aria-label="本次生成记录">
            <li v-for="stage in proposal.stages" :key="stage.name">
              <strong>{{ stage.name }}</strong>
              <small v-if="Number.isFinite(stage.ms)">{{ stage.ms }} ms</small>
              <span>{{ stage.detail }}</span>
            </li>
          </ol>
          <div class="diff">
            <div v-for="(d, i) in [current, proposal.doc]" :key="i">
              <b>{{ i ? '候选方案' : '原方案' }}</b
              ><template v-if="d"
                ><h3>{{ d.title }}</h3>
                <p>{{ assess(d.pages).count }} / 4 条报名路径通过</p>
                <details v-for="p in d.pages" :key="p.id">
                  <summary>{{ p.name }} · {{ p.blocks.length }} 个组件</summary>
                  <p v-for="b in p.blocks" :key="b.id">
                    {{ metaOf(b.type).label }}　{{
                      b.props.title ||
                      b.props.text ||
                      b.props.question ||
                      b.props.fields?.map?.((f: any) => f.label).join('、')
                    }}
                  </p>
                </details></template
              >
              <p v-else>暂未规划</p>
            </div>
          </div>
          <button
            @click="
              () => {
                acceptAI()
                closePanel()
              }
            "
          >
            采用此方案并重新预演
          </button>
          <button
            @click="
              () => {
                cancel()
                closePanel()
              }
            "
          >
            丢弃候选
          </button>
        </template>
      </template>
    </dialog>
  </main>
</template>
<style scoped>
.island-flow {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  background: #10243b;
  color: #fff6e6;
  overflow: hidden;
  font:
    14px/1.45 'PingFang SC',
    'Microsoft YaHei',
    sans-serif;
}
nav,
.brand,
.row,
.choices,
.page-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
nav {
  padding: 13px 26px;
  background: #142c46;
  border-bottom: 1px solid #ffffff21;
  gap: 26px;
}
nav a {
  font-size: 14px;
  color: inherit;
  text-decoration: none;
  white-space: nowrap;
}
nav a:hover {
  color: #ffa689;
}
.brand {
  margin-right: auto;
  border-left: 1px solid #ffffff38;
  padding-left: 24px;
}
.brand small {
  color: #ffb299;
  letter-spacing: 1px;
  font-size: 10px;
}
h1,
p {
  margin: 0;
}
h1 {
  font-size: 19px;
  letter-spacing: 1px;
}
.summary {
  color: #c6d6df;
  font-size: 13px;
}
.summary:before {
  content: '●';
  color: #8be1c4;
  margin-right: 7px;
}
small {
  font-size: 12px;
  color: #536578;
  line-height: 1.5;
}
.row,
.choices,
.page-row {
  justify-content: space-between;
  gap: 4px;
}
.chip,
.action,
.page-row,
textarea,
input,
select {
  border: 1px solid #d9d5cb;
  border-radius: 9px;
  font: inherit;
  color: inherit;
  background: #fffdf7;
  box-sizing: border-box;
  min-width: 0;
}
.chip,
.action,
.page-row,
select {
  cursor: pointer;
}
.chip {
  padding: 5px 0;
  font-size: 12px;
  flex: 1;
}
.action {
  padding: 8px;
  margin-top: auto;
  font-weight: 650;
  background: #1e3a56;
  color: #fff8eb;
  border: none;
}
.action.primary {
  background: #fa9273;
  color: #162942;
}
:is(.chip, .action, .page-row):not(:disabled):hover {
  filter: brightness(0.94);
}
:disabled {
  cursor: not-allowed;
  opacity: 0.52;
}
textarea,
input,
select {
  padding: 7px 10px;
  width: 100%;
}
textarea {
  height: 89px;
  resize: none;
  line-height: 1.7;
}
select {
  width: 56%;
  padding: 4px 8px;
}
.page-row {
  border: none;
  padding: 4px 10px;
  font-size: 13px;
}
.page-row[aria-pressed='true'] {
  background: #ffdeca;
}
.screen {
  height: 150px;
  overflow: auto;
  scrollbar-width: thin;
  border: 1px solid #dedacf;
  background: var(--page-bg);
  border-radius: 10px;
  color: var(--ink);
  font-family: var(--page-font);
}
.passage {
  display: grid;
  grid-template-columns: 82px 1fr;
  align-items: center;
  padding: 5px 8px;
  font-size: 13px;
  border-radius: 7px;
  background: #dfefe6;
  color: #23594e;
}
.issue {
  background: #ffe1ce;
  color: #903e2e;
}
.review {
  background: #ede9df;
  padding: 11px 12px;
  border-radius: 10px;
  font-size: 13px;
  border-left: 3px solid #ef9171;
}
[role='alert'] {
  color: #9c3524;
}
@media (max-width: 879px), (max-height: 579px) {
  nav {
    padding: 10px 12px;
    gap: 12px;
  }
  .brand {
    padding: 0;
    border: 0;
    gap: 4px;
  }
  .summary,
  .brand small {
    display: none;
  }
  nav a {
    font-size: 12px;
  }
  h1 {
    font-size: 15px;
  }
  .screen {
    height: 280px;
  }
  .action,
  .page-row,
  .chip {
    min-height: 40px;
  }
}
@media (max-width: 370px) {
  .brand svg {
    display: none;
  }
}
.studio-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding: 7px 14px;
  background: #091b2d;
  flex-shrink: 0;
}
.studio-tools button,
.studio-dialog button {
  cursor: pointer;
  border: 1px solid #ffffff24;
  border-radius: 8px;
  background: #1c3651;
  color: #fff2d8;
  padding: 8px 12px;
  font: inherit;
  white-space: nowrap;
}
.studio-tools button:hover,
.studio-tools .accent,
.studio-dialog button[aria-pressed='true'] {
  background: #ffac80;
  color: #14243d;
}
.notice {
  font-size: 13px;
  color: #fff1cd;
  padding: 5px 16px;
}
.plan-stages {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(175px, 100%), 1fr));
  gap: 10px;
  list-style: none;
  padding: 0;
}
.plan-stages li {
  border-top: 3px solid #237568;
  padding: 12px;
  background: #eaf1e9;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.plan-stages small {
  margin-left: 8px;
  color: #375861;
}
.plan-stages span {
  display: block;
  margin-top: 6px;
}
.studio-dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(94vw, 760px);
  max-height: 85dvh;
  padding: 24px;
  border: 0;
  border-radius: 18px;
  background: #fffaed;
  color: #152946;
  overflow: auto;
  overflow-wrap: anywhere;
}
.studio-dialog::backdrop {
  background: #051628b8;
}
.studio-dialog h2 {
  margin: 0 0 18px;
}
.studio-dialog p {
  margin: 10px 0;
}
.studio-dialog pre {
  white-space: pre-wrap;
  background: #f5e9d6;
  padding: 15px;
}
.dismiss {
  float: right;
}
.version {
  display: block;
  width: 100%;
  margin-top: 9px;
  text-align: left;
  white-space: normal !important;
}
.diff {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 14px 0;
}
.diff > div {
  background: #f4eada;
  padding: 14px;
  border-radius: 10px;
  min-width: 0;
}
.diff summary {
  cursor: pointer;
  margin: 8px 0;
}
.diff p {
  font-size: 13px;
}
.studio-dialog button {
  margin: 4px 0;
}
@media (max-width: 600px) {
  .diff {
    grid-template-columns: 1fr;
  }
  .studio-tools button {
    min-height: 40px;
  }
  .studio-tools {
    flex-wrap: wrap;
    padding: 6px;
    gap: 4px;
  }
  .studio-tools button {
    padding: 6px 8px;
    font-size: 12px;
  }
}
</style>
