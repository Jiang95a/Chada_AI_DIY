<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import WorkspaceShell from '@/components/studio/WorkspaceShell.vue'
import Icon from '@/components/ui/Icon.vue'
import { useToast } from '@/composables/useToast'
import OrganizerBenchmark from '@/components/studio/OrganizerBenchmark.vue'
import { getSubmissionSummary, type SubmissionSummary } from '@/services/submissions'
import { useProjectStore, type ProjectRecord } from '@/stores/projects'
import { coverForProject } from '@/utils/projectCover'

const REMOTE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const projectStore = useProjectStore()
const toast = useToast()

const loading = ref(true)
const search = ref('')
const selectedId = ref('')
let revision = 0
const submissionSummary = ref<SubmissionSummary | null>(null)
const submissionLoading = ref(false)
const submissionError = ref('')

const publishedProjects = computed(() =>
  projectStore.projects
    .filter((project) => project.status === 'published')
    .sort((a, b) => b.document.updatedAt - a.document.updatedAt)
)

const visibleProjects = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return publishedProjects.value
  return publishedProjects.value.filter((project) =>
    `${project.document.title} ${project.type} ${project.coverTitle}`.toLowerCase().includes(query)
  )
})

const selectedProject = computed(
  () => visibleProjects.value.find((project) => project.id === selectedId.value) ?? visibleProjects.value[0]
)

const totalParticipants = computed(() =>
  publishedProjects.value.reduce((total, project) => total + project.submissionCount, 0)
)
const withParticipants = computed(() => publishedProjects.value.filter((project) => project.submissionCount > 0).length)
const latestPublished = computed(() => publishedProjects.value[0] ?? null)
const maxSubmissions = computed(() => Math.max(1, ...publishedProjects.value.map((project) => project.submissionCount)))

function projectSlug(project: ProjectRecord): string {
  return project.publicSlug || project.document.published?.slug || project.document.slug
}

function coverImageFor(project: ProjectRecord): string {
  return coverForProject({
    id: project.id,
    title: project.document.title,
    activityType: project.type,
    coverTone: project.coverTone,
  })
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '最近更新'
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

function selectProject(project: ProjectRecord): void {
  selectedId.value = project.id
}

async function loadParticipants(project: ProjectRecord | undefined): Promise<void> {
  const version = ++revision
  submissionSummary.value = null
  submissionError.value = ''
  submissionLoading.value = false
  if (!project || loading.value || projectStore.remoteError) return
  if (!REMOTE_ID_PATTERN.test(project.id)) {
    submissionError.value = '本地演示活动不读取云端汇总。'
    return
  }
  submissionLoading.value = true
  try {
    const data = await getSubmissionSummary(project.id)
    if (version === revision) submissionSummary.value = data
  } catch {
    if (version === revision) submissionError.value = '未获取到提交汇总，请检查连接与活动权限。'
  } finally {
    if (version === revision) submissionLoading.value = false
  }
}

async function refresh(): Promise<void> {
  loading.value = true
  await projectStore.loadProjects()
  loading.value = false
  if (!projectStore.remoteError) toast.pushToast('参与数据已刷新', 'success')
}

watch(
  publishedProjects,
  (projects) => {
    if (!projects.some((project) => project.id === selectedId.value)) {
      selectedId.value = projects[0]?.id ?? ''
    }
  },
  { immediate: true }
)

watch(
  [selectedProject, loading],
  ([project]) => {
    void loadParticipants(project)
  },
  { immediate: true, flush: 'sync' }
)

onMounted(async () => {
  await projectStore.loadProjects()
  loading.value = false
})
</script>

<template>
  <WorkspaceShell>
    <main class="published-page">
      <header class="published-heading">
        <div class="published-heading-copy">
          <h1>参与数据</h1>
          <p>看参与如何发生，而不是只盯一张人数排行榜。</p>
        </div>
        <div class="published-heading-actions">
          <button class="app-button app-button--secondary" type="button" :disabled="loading" @click="refresh">
            <Icon name="refresh" :size="15" />{{ loading ? '同步中' : '刷新数据' }}
          </button>
          <RouterLink class="app-button app-button--primary" to="/projects/new">
            <Icon name="plus" :size="15" />发起新活动
          </RouterLink>
        </div>
      </header>

      <p class="source-label" role="status">
        {{
          loading
            ? '正在同步，当前为本机预览'
            : projectStore.remoteError
              ? '同步失败 · 仅展示缓存或示例，非实时数据'
              : '项目服务 · 当前列表，最多 100 项'
        }}
      </p>
      <section class="participation-overview">
        <article class="participation-total">
          <span>累计有效提交</span>
          <strong>{{ totalParticipants }}</strong>
          <p>来自 {{ publishedProjects.length }} 个已发布活动，只展示活动层面的汇总。</p>
        </article>
        <dl class="participation-facts">
          <div>
            <dt>已发布活动</dt>
            <dd>{{ publishedProjects.length }}</dd>
            <span>按发布状态统计</span>
          </div>
          <div>
            <dt>产生参与的活动</dt>
            <dd>{{ withParticipants }}</dd>
            <span>至少一份有效提交</span>
          </div>
          <div>
            <dt>最近更新</dt>
            <dd>{{ latestPublished ? formatTime(latestPublished.document.updatedAt) : '—' }}</dd>
            <span>{{ latestPublished?.document.title || '暂无发布记录' }}</span>
          </div>
        </dl>
      </section>

      <section v-if="publishedProjects.length" class="published-workspace">
        <aside class="published-apps">
          <header>
            <div>
              <span>校园活动</span>
              <strong>{{ publishedProjects.length }} 个已发布</strong>
            </div>
            <label>
              <Icon name="search" :size="14" />
              <input v-model="search" aria-label="搜索已发布校园活动" placeholder="搜索校园活动" />
            </label>
          </header>

          <div class="published-app-list">
            <button
              v-for="project in visibleProjects"
              :key="project.id"
              type="button"
              :class="{ 'is-active': project.id === selectedProject?.id }"
              @click="selectProject(project)"
            >
              <img class="app-cover-image" :src="coverImageFor(project)" alt="" loading="lazy" />
              <span class="app-list-copy">
                <strong>{{ project.document.title }}</strong>
                <small>{{ project.type }} · {{ formatTime(project.document.updatedAt) }}更新</small>
                <i><b :style="{ width: `${(project.submissionCount / maxSubmissions) * 100}%` }" /></i>
              </span>
              <span class="app-count"
                ><strong>{{ project.submissionCount }}</strong
                ><small>份有效提交</small></span
              >
            </button>

            <p v-if="!visibleProjects.length">没有找到匹配的校园活动。</p>
          </div>
        </aside>

        <section v-if="selectedProject" class="published-detail">
          <header class="selected-app-head">
            <div>
              <span class="selected-status"><i />已发布</span>
              <h2>{{ selectedProject.document.title }}</h2>
              <p>{{ selectedProject.type }} · {{ selectedProject.coverCode || 'CAMPUS APPLICATION' }}</p>
            </div>
            <div class="selected-actions">
              <RouterLink :to="`/p/${projectSlug(selectedProject)}`" target="_blank">
                <Icon name="external" :size="14" />打开页面
              </RouterLink>
              <RouterLink :to="`/editor/${selectedProject.id}`"> <Icon name="layout" :size="14" />继续编辑 </RouterLink>
            </div>
          </header>

          <div class="selected-metrics">
            <article>
              <span><Icon name="users" :size="16" /></span>
              <div>
                <small>有效提交</small><strong>{{ selectedProject.submissionCount }}</strong>
              </div>
            </article>
            <article>
              <span><Icon name="file" :size="16" /></span>
              <div>
                <small>草稿页数</small><strong>{{ selectedProject.document.pages.length }}</strong>
              </div>
            </article>
            <article>
              <span><Icon name="clock" :size="16" /></span>
              <div>
                <small>最近更新</small><strong>{{ formatTime(selectedProject.document.updatedAt) }}</strong>
              </div>
            </article>
            <RouterLink :to="`/projects/${selectedProject.id}/submissions`">
              查看参与明细 <Icon name="arrow-right" :size="14" />
            </RouterLink>
          </div>

          <OrganizerBenchmark
            v-if="!loading"
            :projects="publishedProjects"
            :selected-id="selectedProject.id"
            :offline="!!projectStore.remoteError"
          />
          <section v-if="!loading && !projectStore.remoteError" class="participant-card">
            <header><h3>提交概况</h3></header>
            <div v-if="submissionLoading" class="participant-state">正在读取汇总…</div>
            <div v-else-if="submissionError" class="participant-state is-warning">
              <p>{{ submissionError }}</p>
              <button @click="loadParticipants(selectedProject)">重新读取</button>
            </div>
            <div v-else-if="submissionSummary" class="participant-privacy-summary">
              <span>全部 {{ submissionSummary.total }} 份（含无效）</span
              ><span>匿名 {{ submissionSummary.anonymous }} 份</span
              ><span>记录同意 {{ submissionSummary.consented }} 份</span>
              <small>匿名与同意可重叠。总览不读取姓名、联系方式与回答。</small>
            </div>
          </section>
        </section>
      </section>

      <section v-else class="published-empty">
        <span><Icon name="rocket" :size="28" /></span>
        <strong>还没有已发布的校园活动</strong>
        <p>创建校园活动并完成发布后，这里会汇总有效提交和必要的信息。</p>
        <RouterLink class="app-button app-button--primary" to="/projects/new">
          <Icon name="plus" :size="15" />创建第一个活动
        </RouterLink>
      </section>
    </main>
  </WorkspaceShell>
</template>

<style scoped>
.published-page {
  width: min(1440px, 100%);
  margin: 0 auto;
  padding: 24px 30px 54px;
}

.published-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}

.published-heading h1 {
  margin: 0;
  color: var(--brand-900);
  font-family: var(--font-serif);
  font-size: 34px;
  letter-spacing: -0.04em;
}

.published-heading-copy > p:last-child {
  margin-top: 7px;
  color: var(--ink-500);
  font-size: 13px;
}

.published-heading-actions {
  display: flex;
  gap: 8px;
}

.participation-overview {
  display: grid;
  margin-top: 20px;
  border-block: 1px solid var(--line);
  background: var(--surface-warm);
  grid-template-columns: minmax(300px, 1.15fr) minmax(360px, 1fr);
}

.participation-total {
  display: flex;
  min-height: 190px;
  justify-content: center;
  padding: 26px 30px;
  border-right: 1px solid var(--line);
  flex-direction: column;
}

.participation-total > span {
  color: var(--accent-700);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.08em;
}

.participation-total > strong {
  margin-top: 4px;
  color: var(--brand-900);
  font-family: var(--font-serif);
  font-size: clamp(64px, 7vw, 96px);
  font-weight: 600;
  letter-spacing: -0.07em;
  line-height: 0.9;
}

.participation-total > p {
  max-width: 360px;
  margin-top: 16px;
  color: var(--ink-600);
  font-size: 12px;
  line-height: 1.7;
}

.participation-facts {
  display: grid;
  margin: 0;
  padding: 0 26px;
}

.participation-facts > div {
  display: grid;
  min-height: 63px;
  align-items: center;
  border-bottom: 1px solid var(--line);
  gap: 14px;
  grid-template-columns: minmax(120px, 0.8fr) auto minmax(150px, 1fr);
}

.participation-facts > div:last-child {
  border-bottom: 0;
}

.participation-facts dt {
  color: var(--ink-700);
  font-size: 11px;
  font-weight: 700;
}

.participation-facts dd {
  color: var(--brand-900);
  font-family: var(--font-serif);
  font-size: 25px;
  font-weight: 600;
}

.participation-facts span {
  color: var(--ink-500);
  font-size: 10px;
  text-align: right;
}

.published-workspace {
  display: grid;
  align-items: start;
  gap: 28px;
  margin-top: 26px;
  grid-template-columns: 290px minmax(0, 1fr);
}

.published-apps,
.published-detail,
.participant-card,
.published-empty {
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.published-apps {
  overflow: hidden;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.published-apps > header {
  display: flex;
  gap: 12px;
  padding: 17px;
  border-bottom: 1px solid var(--line);
  flex-direction: column;
}

.published-apps > header > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.published-apps > header span {
  color: var(--ink-800, #1e293b);
  font-size: 13px;
  font-weight: 750;
}

.published-apps > header strong {
  color: var(--ink-400, #98a2b3);
  font-size: 10px;
}

.published-apps label {
  display: flex;
  height: 35px;
  align-items: center;
  gap: 7px;
  padding: 0 10px;
  border: 1px solid var(--line, #e9ecf3);
  border-radius: 2px;
  color: var(--ink-400, #98a2b3);
  background: var(--ink-50, #f8fafc);
}

.published-apps input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 9px;
}

.published-app-list {
  display: grid;
  max-height: 590px;
  padding: 4px 0;
  overflow-y: auto;
  gap: 4px;
}

.published-app-list > button {
  display: grid;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid transparent;
  border-radius: 2px;
  color: var(--ink-800, #1e293b);
  background: transparent;
  text-align: left;
  cursor: pointer;
  grid-template-columns: 42px minmax(0, 1fr) auto;
}

.published-app-list > button:hover {
  background: var(--surface-soft);
}

.published-app-list > button.is-active {
  border-color: var(--brand-100);
  background: var(--surface-warm);
  box-shadow: none;
}

.app-cover-image {
  width: 42px;
  height: 52px;
  border-radius: 0;
  object-fit: cover;
}

.app-list-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.app-list-copy > strong {
  overflow: hidden;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-list-copy > small {
  margin-top: 3px;
  color: var(--ink-400, #98a2b3);
  font-size: 7px;
}

.app-list-copy > i {
  height: 3px;
  margin-top: 8px;
  overflow: hidden;
  border-radius: 99px;
  background: var(--ink-100, #f2f4f7);
}

.app-list-copy > i > b {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent-500);
}

.app-count {
  display: flex;
  align-items: flex-end;
  flex-direction: column;
}

.app-count > strong {
  color: var(--brand-600);
  font-size: 15px;
}

.app-count > small {
  margin-top: 2px;
  color: var(--ink-400, #98a2b3);
  font-size: 7px;
}

.published-app-list > p {
  padding: 24px 10px;
  color: var(--ink-400, #98a2b3);
  font-size: 9px;
  text-align: center;
}

.published-detail {
  min-width: 0;
  overflow: hidden;
  border-top: 1px solid var(--line);
}

.selected-app-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px;
  background: var(--surface-warm);
}

.selected-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #07845f;
  font-size: 8px;
  font-weight: 750;
}

.selected-status i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #12b76a;
  box-shadow: 0 0 0 4px rgb(18 183 106 / 9%);
}

.selected-app-head h2 {
  margin: 8px 0 4px;
  color: var(--ink-900, #101828);
  font-size: 26px;
  letter-spacing: -0.035em;
}

.selected-app-head p {
  color: var(--ink-400, #98a2b3);
  font-size: 9px;
}

.selected-actions {
  display: flex;
  gap: 6px;
}

.selected-actions a {
  display: inline-flex;
  min-height: 33px;
  align-items: center;
  gap: 5px;
  padding: 0 10px;
  border: 1px solid var(--line, #e9ecf3);
  border-radius: 2px;
  color: var(--ink-600, #475467);
  background: #fff;
  font-size: 8px;
}

.selected-actions a:first-child {
  border-color: var(--brand-100, #e0e7ff);
  color: var(--brand-600);
}

.selected-metrics {
  display: grid;
  align-items: center;
  gap: 0;
  padding: 16px 22px 10px;
  border-bottom: 1px solid var(--line);
  grid-template-columns: repeat(3, minmax(120px, 1fr)) auto;
}

.selected-metrics article {
  display: flex;
  min-height: 61px;
  align-items: center;
  gap: 9px;
  padding: 0 14px;
  border-right: 1px solid var(--line);
  background: transparent;
}

.selected-metrics article > span {
  display: grid;
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  border-radius: 2px;
  color: var(--brand-600);
  background: var(--brand-50);
  place-items: center;
}

.selected-metrics article > div {
  display: flex;
  flex-direction: column;
}

.selected-metrics small {
  color: var(--ink-400, #98a2b3);
  font-size: 7px;
}

.selected-metrics strong {
  margin-top: 2px;
  color: var(--ink-800, #1e293b);
  font-size: 19px;
}

.selected-metrics > a {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  gap: 5px;
  padding: 0 11px;
  color: var(--brand-600);
  font-size: 8px;
  font-weight: 700;
  white-space: nowrap;
}

.participant-card {
  margin: 0 22px 22px;
  border-top: 1px solid var(--line);
  box-shadow: none;
}

.participant-card > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 15px 16px;
  border-bottom: 1px solid var(--line, #e9ecf3);
}

.participant-card > header span {
  color: var(--brand-600);
  font-size: 7px;
  font-weight: 750;
  letter-spacing: 0.08em;
}

.participant-card h3 {
  margin-top: 4px;
  color: var(--ink-900, #101828);
  font-size: 13px;
}

.participant-total {
  padding: 4px 8px;
  border-radius: 999px;
  color: var(--ink-500, #667085) !important;
  background: var(--ink-50, #f8fafc);
  letter-spacing: 0 !important;
}

.participant-privacy-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  padding: 9px 16px;
  border-bottom: 1px solid var(--line, #e9ecf3);
  background: #fbfcf9;
}

.participant-privacy-summary span {
  padding: 4px 7px;
  border-radius: 999px;
  color: var(--ink-500, #667085);
  background: #fff;
  font-size: 7px;
}

.source-label,
.participant-privacy-summary small {
  color: var(--ink-600);
  font-size: 13px;
  line-height: 1.6;
}
.participant-card .participant-privacy-summary span {
  font-size: 13px;
  color: var(--ink-800);
  background: var(--surface);
}
.participant-card .participant-privacy-summary {
  flex-wrap: wrap;
}
.participant-privacy-summary small {
  flex-basis: 100%;
}
.participant-state {
  display: flex;
  min-height: 190px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 6px;
  padding: 24px;
  color: var(--ink-400, #98a2b3);
  text-align: center;
}

.participant-state.is-warning {
  color: #b45309;
  background: #fffcf5;
}

.participant-state strong {
  color: var(--ink-700, #344054);
  font-size: 10px;
}

.participant-state.is-warning strong {
  color: #92400e;
}

.participant-state p {
  max-width: 420px;
  font-size: 8px;
  line-height: 1.7;
}

.participant-state button,
.participant-state a {
  margin-top: 4px;
  padding: 5px 8px;
  border: 1px solid var(--line, #e9ecf3);
  border-radius: 6px;
  color: var(--brand-600);
  background: #fff;
  font-size: 8px;
  cursor: pointer;
}

.participant-empty-icon {
  display: grid;
  width: 42px;
  height: 42px;
  margin-bottom: 3px;
  border-radius: 8px;
  color: var(--brand-500);
  background: var(--brand-50);
  place-items: center;
}

.published-empty {
  display: flex;
  min-height: 420px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 9px;
  margin-top: 18px;
  text-align: center;
}

.published-empty > span {
  display: grid;
  width: 58px;
  height: 58px;
  border-radius: 10px;
  color: var(--brand-600);
  background: var(--brand-50);
  place-items: center;
}

.published-empty strong {
  margin-top: 4px;
  color: var(--ink-900, #101828);
  font-size: 15px;
}

.published-empty p {
  max-width: 460px;
  color: var(--ink-500, #667085);
  font-size: 10px;
  line-height: 1.7;
}

.published-empty a {
  margin-top: 7px;
}

@media (max-width: 1180px) {
  .participation-overview {
    grid-template-columns: 1fr;
  }

  .participation-total {
    min-height: 170px;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }

  .published-workspace {
    grid-template-columns: 290px minmax(0, 1fr);
  }

  .selected-metrics {
    grid-template-columns: repeat(3, minmax(100px, 1fr));
  }

  .selected-metrics > a {
    grid-column: 1 / -1;
    justify-self: end;
  }
}

@media (max-width: 860px) {
  .published-page {
    padding: 20px 16px 42px;
  }

  .published-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .published-workspace {
    grid-template-columns: 1fr;
  }

  .participation-facts {
    padding: 0 18px;
  }

  .participation-facts > div {
    grid-template-columns: 1fr auto;
  }

  .participation-facts span {
    grid-column: 1 / -1;
    padding-bottom: 10px;
    text-align: left;
  }

  .published-app-list {
    max-height: 300px;
  }

  .selected-app-head {
    flex-direction: column;
  }

  .participant-card {
    margin: 0 14px 14px;
  }
}

@media (max-width: 560px) {
  .published-heading-actions {
    width: 100%;
    flex-direction: column;
  }

  .selected-metrics {
    grid-template-columns: 1fr;
  }
}
</style>
