<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import CanvasStage from '@/components/studio/CanvasStage.vue'
import BlockView from '@/components/editor/BlockView.vue'
import { themeCssVars } from '@/utils/theme'
import { metaOf } from '@/data/blockCatalog'
import { useCanvasFlow } from '@/services/canvasFlow'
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
  toggleDecision,
} = useCanvasFlow()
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
  if (saving.value || !accepted.value || !current.value || !plan.value || blocked.value) return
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
    if (await router.push(`/editor/${created.value}`)) error.value = '已创建草稿，请重试打开。'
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
      <RouterLink to="/desk">← 工作台</RouterLink>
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
          <h1>AI 无限画布</h1>
        </div>
      </div>
      <span class="summary" aria-live="polite">{{
        pending ? 'AI 复核中' : report ? 'AI 已返回建议' : '本地规划 · 不自动调用 AI'
      }}</span>
      <RouterLink to="/projects">我的项目 ↗</RouterLink>
    </nav>
    <CanvasStage :states="states">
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
        <button class="action primary" :disabled="!canRun" @click="run">▷　运行本地规划与沙盘</button>
      </template>
      <template #1>
        <template v-if="plan">
          <input v-model="title" aria-label="活动标题" placeholder="填写活动标题" maxlength="40" :disabled="saving" />
          <small>本地模板 · {{ plan.scene }}　/　{{ plan.doc.pages.length }} 页</small>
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
          <button class="action primary" :disabled="!accepted || saving" @click="create">
            {{ saving ? '正在创建…' : created ? '打开已有草稿' : '创建项目并进入编辑器 →' }}
          </button>
          <small v-if="error" role="alert">{{ error }}</small>
        </template>
        <p v-else>运行本地沙盘后，由你决定是否采纳方案。</p>
      </template>
    </CanvasStage>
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
</style>
