<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import OrganizerBenchmark from '@/components/studio/OrganizerBenchmark.vue'
import WorkspaceShell from '@/components/studio/WorkspaceShell.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import Icon from '@/components/ui/Icon.vue'
import { useToast } from '@/composables/useToast'
import { isLocalDraft, useProjectStore, type ProjectRecord, type ProjectStatus } from '@/stores/projects'
import { coverForProject, uniqueCoversForProjects } from '@/utils/projectCover'

import { assess } from '@/services/rehearsal'
const projectStore = useProjectStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const statusFilter = ref<'all' | 'published' | 'draft' | 'review' | 'quiet'>('all')
const sortMode = ref<'updated' | 'created' | 'title' | 'submissions'>('updated')
const openMenuId = ref('')
const actionProjectId = ref('')
const deleteTarget = ref<ProjectRecord | null>(null)

onMounted(() => {
  document.addEventListener('click', closeProjectMenu)
  void projectStore.loadProjects()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', closeProjectMenu)
})

const statusLabels: Record<ProjectStatus, string> = {
  draft: '草稿',
  published: '已发布',
  unpublished: '已下线',
  archived: '已归档',
}

const statusTones: Record<ProjectStatus, string> = {
  draft: 'draft',
  published: 'published',
  unpublished: 'offline',
  archived: 'offline',
}

const projectCovers = computed(() =>
  uniqueCoversForProjects(
    projectStore.projects.map((project) => ({
      id: project.id,
      slug: project.publicSlug || project.document.slug,
      title: project.document.title,
      activityType: project.type,
      coverTone: project.coverTone,
    }))
  )
)

const projects = computed(() =>
  projectStore.projects.map((project) => ({
    ...project,
    title: project.document.title,
    statusLabel: isLocalDraft(project) ? '仅本机 · ' + statusLabels[project.status] : statusLabels[project.status],
    statusTone: statusTones[project.status],
    submissions: project.submissionCount
      ? `${project.submissionCount} 份有效提交`
      : project.status === 'published'
        ? '暂无有效提交'
        : '尚未发布',
    coverImage: projectCovers.value.get(project.id) ?? coverForProject(project),
    updatedAt: formatProjectDate(project.document.updatedAt),
    slug: project.publicSlug || project.document.slug,
  }))
)

const published = computed(() => projectStore.projects.filter((p) => p.status === 'published'))
const focusProject = computed(
  () => projects.value.find((project) => project.status === 'published') ?? projects.value[0] ?? null
)

const stats = computed(() => [
  {
    label: '已发布活动',
    value: String(projectStore.publishedCount),
    hint: '已发布的校园活动',
    icon: 'eye',
    tone: 'primary',
    featured: true,
  },
  {
    label: '当前活动列表',
    value: String(projectStore.projectCount),
    hint: `${projectStore.draftCount} 个仍在筹备`,
    icon: 'layers',
    tone: 'sage',
    featured: false,
  },
  {
    label: '有效提交',
    value: String(projectStore.projects.reduce((sum, project) => sum + project.submissionCount, 0)),
    hint: '当前列表合计 · 非去重人数',
    icon: 'users',
    tone: 'clay',
    featured: false,
  },
  {
    label: '近 7 天新增',
    value: String(
      projectStore.projects.filter((project) => Date.now() - project.document.createdAt < 7 * 86400000).length
    ),
    hint: '最近 7 天创建',
    icon: 'chart',
    tone: 'paper',
    featured: false,
  },
])

const rawSearchQuery = computed(() => {
  const value = route.query.q
  return (Array.isArray(value) ? (value[0] ?? '') : (value ?? '')).trim()
})
const searchQuery = computed(() => rawSearchQuery.value.toLowerCase())

// 仅检查可编辑稿中的报名表，排除没有报名环节的活动；不读取报名者资料。
const review = computed(() => {
  const issues = new Map<string, string>()
  for (const project of projects.value) {
    if (!['draft', 'published'].includes(project.status)) continue
    const pages = project.document.pages
    if (!pages.some((p) => p.blocks.some((b) => b.type === 'form'))) continue
    const check = assess(pages)
    if (check.count < 4)
      issues.set(project.id, check.count === 0 ? '报名表不可达' : `${4 - check.count} 种模拟路径受阻`)
  }
  return issues
})
const quiet = computed(
  () => new Set(projects.value.filter((p) => p.status === 'published' && p.submissionCount === 0).map((p) => p.id))
)
const filteredProjects = computed(() => {
  const items = projects.value.filter((project) => {
    const statusMatched =
      statusFilter.value === 'all' ||
      (statusFilter.value === 'published' && project.status === 'published') ||
      (statusFilter.value === 'draft' && project.status === 'draft') ||
      (statusFilter.value === 'review' && review.value.has(project.id)) ||
      (statusFilter.value === 'quiet' && quiet.value.has(project.id))
    if (!statusMatched) return false
    if (!searchQuery.value) return true
    const searchable = `${project.title} ${project.type} ${project.statusLabel} ${project.submissions}`.toLowerCase()
    return searchable.includes(searchQuery.value)
  })
  if (sortMode.value === 'submissions') return [...items].sort((a, b) => b.submissionCount - a.submissionCount)
  if (sortMode.value === 'title') {
    return [...items].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
  }
  if (sortMode.value === 'created') {
    // 后端 GET /projects?sort=created_at 已经支持按创建时间倒序；
    // 这里做本地二次排序，保证离线/演示模式下行为一致。
    return [...items].sort((a, b) => (b.document.createdAt ?? 0) - (a.document.createdAt ?? 0))
  }
  return [...items].sort((a, b) => b.document.updatedAt - a.document.updatedAt)
})

const statusCounts = computed(() => ({
  all: projects.value.length,
  published: projects.value.filter((project) => project.status === 'published').length,
  draft: projects.value.filter((project) => project.status === 'draft').length,
}))

function formatProjectDate(timestamp: number): string {
  const diff = Date.now() - timestamp
  if (diff < 60 * 60 * 1000) return '刚刚更新'
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前更新`
  if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} 天前更新`
  return new Date(timestamp).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

function toggleSort(): void {
  // 只在当前项目列表中排序。
  sortMode.value =
    sortMode.value === 'updated'
      ? 'created'
      : sortMode.value === 'created'
        ? 'title'
        : sortMode.value === 'title'
          ? 'submissions'
          : 'updated'
}

function clearSearch(): void {
  statusFilter.value = 'all'
  void router.replace({ path: '/projects' })
}

function toggleProjectMenu(projectId: string): void {
  openMenuId.value = openMenuId.value === projectId ? '' : projectId
}

function closeProjectMenu(): void {
  openMenuId.value = ''
}

async function duplicate(project: ProjectRecord): Promise<void> {
  if (actionProjectId.value) return
  actionProjectId.value = project.id
  closeProjectMenu()
  try {
    await projectStore.duplicateProjectRemote(project.id)
    toast.pushToast('项目副本已创建', 'success')
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '复制项目失败', 'error')
  } finally {
    actionProjectId.value = ''
  }
}

async function upload(project: ProjectRecord) {
  if (actionProjectId.value || !window.confirm('将这份本机草稿复制到当前账号？本机原稿会保留，不会自动发布。')) return
  actionProjectId.value = project.id
  closeProjectMenu()
  try {
    const id = await projectStore.copyToCloud(project.id)
    toast.pushToast('云端副本已创建，本机原稿已保留', 'success')
    await router.push(`/editor/${id}`)
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '创建失败，请先刷新核对云端列表', 'error')
  } finally {
    actionProjectId.value = ''
  }
}

function askDelete(project: ProjectRecord): void {
  closeProjectMenu()
  deleteTarget.value = project
}

async function confirmDelete(): Promise<void> {
  if (!deleteTarget.value || actionProjectId.value) return
  actionProjectId.value = deleteTarget.value.id
  try {
    await projectStore.removeProjectRemote(deleteTarget.value.id)
    toast.pushToast('项目已删除', 'success')
    deleteTarget.value = null
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '删除项目失败', 'error')
  } finally {
    actionProjectId.value = ''
  }
}
</script>

<template>
  <WorkspaceShell>
    <main id="overview" class="dashboard-page studio-dashboard">
      <p v-if="projectStore.remoteError" class="data-origin" role="status">
        未能连接项目服务。当前展示本机缓存或示例，提交数量仅供预览。
      </p>
      <section class="dashboard-heading">
        <div class="dashboard-heading__copy">
          <h1>运营概览</h1>
          <p>查看活动进度和报名情况，或从一份新方案开始。</p>
          <div class="dashboard-heading__actions">
            <RouterLink to="/ai" class="dashboard-period"><Icon name="spark" :size="16" /> AI 策划活动</RouterLink>
            <RouterLink class="app-button app-button--primary" to="/projects/new">
              <Icon name="plus" :size="16" />
              发起校园活动
            </RouterLink>
          </div>
        </div>
        <RouterLink
          v-if="focusProject"
          class="dashboard-focus"
          :to="`/projects/${focusProject.id}/analytics`"
          aria-label="查看活动速览数据"
        >
          <img :src="focusProject.coverImage" alt="" decoding="async" />
          <span class="dashboard-focus__shade" />
          <div class="dashboard-focus__copy">
            <span>活动速览</span>
            <strong>{{ focusProject.title }}</strong>
            <small>{{ focusProject.submissions }}<Icon name="arrow-right" :size="14" /></small>
          </div>
        </RouterLink>
      </section>

      <p v-if="projectStore.projects.some(isLocalDraft)" role="status" class="data-origin">
        标记「仅本机」的项目不会自动上传。请在当前浏览器继续编辑，清除站点数据前请先备份。
      </p>
      <section class="stats-grid" aria-label="运营数据概览">
        <article
          v-for="stat in stats"
          :key="stat.label"
          class="stat-card"
          :class="[`stat-card--${stat.tone}`, { 'stat-card--feature': stat.featured }]"
        >
          <div class="stat-card__top">
            <span class="stat-icon" :class="`stat-icon--${stat.tone}`">
              <Icon :name="stat.icon" :size="17" />
            </span>
            <span class="stat-label">{{ stat.label }}</span>
          </div>
          <div class="stat-card__copy">
            <strong>{{ stat.value }}</strong>
            <small>{{ stat.hint }}</small>
          </div>
        </article>
      </section>

      <OrganizerBenchmark
        v-if="!projectStore.remoteLoading"
        :projects="published"
        :offline="!!projectStore.remoteError"
      />
      <section id="activities" class="projects-section">
        <header class="projects-section-heading">
          <div>
            <h2>活动项目</h2>
            <p>按状态筛选、继续编辑，或查看每场活动沉淀下的参与数据。</p>
          </div>
          <span>{{ statusCounts.all }} 个项目</span>
        </header>
        <div class="check-queue" v-if="projects.length">
          <div>
            <strong>活动巡检</strong
            ><small
              >{{ projectStore.remoteError ? '本机缓存或示例' : '当前列表' }} · 仅检查编辑稿，不代表线上版本</small
            >
          </div>
          <button
            :aria-pressed="statusFilter === 'review'"
            @click="statusFilter = statusFilter === 'review' ? 'all' : 'review'"
          >
            报名待检查 <b>{{ review.size }}</b>
          </button>
          <button
            :aria-pressed="statusFilter === 'quiet'"
            @click="statusFilter = statusFilter === 'quiet' ? 'all' : 'quiet'"
          >
            已发布零有效提交 <b>{{ quiet.size }}</b>
          </button>
        </div>
        <div class="projects-toolbar">
          <div class="project-view-tabs">
            <button :class="{ 'is-active': statusFilter === 'all' }" type="button" @click="statusFilter = 'all'">
              全部项目 <span>{{ statusCounts.all }}</span>
            </button>
            <button
              :class="{ 'is-active': statusFilter === 'published' }"
              type="button"
              @click="statusFilter = 'published'"
            >
              已发布 <span>{{ statusCounts.published }}</span>
            </button>
            <button :class="{ 'is-active': statusFilter === 'draft' }" type="button" @click="statusFilter = 'draft'">
              草稿 <span>{{ statusCounts.draft }}</span>
            </button>
          </div>
          <div class="project-toolbar-actions">
            <button class="project-filter" type="button" @click="toggleSort">
              {{
                sortMode === 'updated'
                  ? '最近更新'
                  : sortMode === 'created'
                    ? '最近创建'
                    : sortMode === 'title'
                      ? '名称排序'
                      : '提交数优先'
              }}
              <Icon name="chevron" :size="13" />
            </button>
          </div>
        </div>

        <div v-if="projectStore.remoteError" class="project-sync-warning">
          <Icon name="cloud" :size="15" />
          <span>{{ projectStore.remoteError }}</span>
          <button type="button" @click="projectStore.loadProjects">重新同步</button>
        </div>

        <div v-if="searchQuery" class="project-search-summary">
          <span>搜索“{{ rawSearchQuery }}”，找到 {{ filteredProjects.length }} 个项目</span>
          <button type="button" @click="clearSearch">清除搜索</button>
        </div>

        <div v-if="projectStore.remoteLoading && projectStore.projects.length === 0" class="project-empty-state">
          <span><Icon name="layers" :size="22" /></span>
          <strong>正在加载校园活动</strong>
          <p>正在同步运营数据，请稍候。</p>
        </div>

        <div v-else class="project-grid">
          <article
            v-for="(project, index) in filteredProjects"
            :key="project.id"
            class="project-card"
            :class="{ 'has-open-menu': openMenuId === project.id, 'project-card--lead': index === 0 }"
          >
            <div class="project-cover" :class="`project-cover--${project.coverTone}`">
              <img class="project-cover-image" :src="project.coverImage" alt="" loading="lazy" decoding="async" />
              <div class="project-cover-panel">
                <span class="project-cover-code">{{ project.coverCode }}</span>
                <strong>{{ project.coverTitle }}</strong>
              </div>
              <span class="project-cover-dot" />
            </div>
            <div class="project-card-body">
              <div class="project-card-head">
                <div>
                  <span class="project-type">{{ project.type }}</span>
                  <h2>{{ project.title }}</h2>
                </div>
                <div class="project-more-wrap" @click.stop>
                  <button
                    class="project-more"
                    :class="{ 'is-open': openMenuId === project.id }"
                    type="button"
                    aria-label="更多操作"
                    :aria-expanded="openMenuId === project.id"
                    @click.stop="toggleProjectMenu(project.id)"
                  >
                    <Icon name="more" :size="17" />
                  </button>
                  <div v-if="openMenuId === project.id" class="project-context-menu" @click.stop>
                    <RouterLink :to="`/editor/${project.id}`" @click="closeProjectMenu">
                      <Icon name="layout" :size="14" />继续编辑
                    </RouterLink>
                    <RouterLink
                      v-if="project.status === 'published'"
                      :to="`/p/${project.slug}`"
                      target="_blank"
                      rel="noopener"
                      @click="closeProjectMenu"
                    >
                      <Icon name="eye" :size="14" />查看发布版
                    </RouterLink>
                    <RouterLink :to="`/projects/${project.id}/analytics`" @click="closeProjectMenu">
                      <Icon name="chart" :size="14" />查看数据
                    </RouterLink>
                    <button type="button" :disabled="actionProjectId === project.id" @click="duplicate(project)">
                      <Icon name="copy" :size="14" />{{ actionProjectId === project.id ? '处理中…' : '创建副本' }}
                    </button>
                    <button
                      v-if="isLocalDraft(project)"
                      type="button"
                      :disabled="!!actionProjectId"
                      @click="upload(project)"
                    >
                      复制到云端
                    </button>
                    <div class="project-context-divider" />
                    <button class="is-danger" type="button" @click="askDelete(project)">
                      <Icon name="trash" :size="14" />删除项目
                    </button>
                  </div>
                </div>
              </div>
              <RouterLink v-if="review.has(project.id)" class="check-link" :to="`/editor/${project.id}`"
                >编辑稿 · {{ review.get(project.id) }}　去检查 →</RouterLink
              >
              <div class="project-meta-row">
                <span class="status-pill" :class="`status-pill--${project.statusTone}`">
                  <span />{{ project.statusLabel }}
                </span>
                <span>{{ project.submissions }}</span>
              </div>
              <div class="project-card-footer">
                <span>{{ project.updatedAt }}</span>
                <div class="project-card-actions">
                  <RouterLink :to="`/projects/${project.id}/analytics`">
                    <Icon name="chart" :size="14" />数据
                  </RouterLink>
                  <RouterLink
                    v-if="project.status === 'published'"
                    :to="`/p/${project.slug}`"
                    target="_blank"
                    rel="noopener"
                    ><Icon name="eye" :size="14" />查看</RouterLink
                  >
                  <RouterLink class="project-edit-link" :to="`/editor/${project.id}`">
                    编辑<Icon name="arrow-right" :size="14" />
                  </RouterLink>
                </div>
              </div>
            </div>
          </article>

          <div v-if="filteredProjects.length === 0" class="project-empty-state">
            <span><Icon :name="projectStore.projects.length === 0 ? 'file' : 'search'" :size="22" /></span>
            <strong>{{ projectStore.projects.length === 0 ? '还没有校园活动' : '没有找到匹配的活动' }}</strong>
            <p>
              {{
                projectStore.projects.length === 0
                  ? '从活动模板、AI 或海报开始制作第一个校园活动页面。'
                  : '尝试换一个关键词，或者清除当前搜索与筛选条件。'
              }}
            </p>
            <RouterLink
              v-if="projectStore.projects.length === 0"
              class="app-button app-button--primary"
              to="/projects/new"
            >
              <Icon name="plus" :size="14" />
              发起第一个校园活动
            </RouterLink>
            <button v-else class="app-button app-button--secondary" type="button" @click="clearSearch">清除搜索</button>
          </div>

          <RouterLink v-if="projectStore.projects.length > 0" class="project-create-card" to="/projects/new">
            <span class="project-create-icon"><Icon name="plus" :size="21" /></span>
            <strong>创建一场新的校园活动</strong>
            <p>从社团、创作或生涯模板开始，或者让 AI 根据需求生成。</p>
            <span>开始创建 <Icon name="arrow-right" :size="14" /></span>
          </RouterLink>
        </div>
      </section>
    </main>

    <BaseModal
      :open="Boolean(deleteTarget)"
      title="删除项目"
      subtitle="删除后项目将从工作台移除，此操作不能直接撤销。"
      :width="430"
      @close="deleteTarget = null"
    >
      <div class="delete-project-confirm">
        <span><Icon name="alert" :size="20" /></span>
        <div>
          <strong>确定删除「{{ deleteTarget?.document.title }}」？</strong>
          <p>项目对应的报名数据和公开链接将无法继续访问，请确认不再需要后再删除。</p>
        </div>
      </div>
      <template #footer>
        <button class="app-button app-button--secondary" type="button" @click="deleteTarget = null">取消</button>
        <button class="delete-project-button" type="button" :disabled="Boolean(actionProjectId)" @click="confirmDelete">
          <Icon name="trash" :size="14" />{{ actionProjectId ? '正在删除…' : '确认删除' }}
        </button>
      </template>
    </BaseModal>
  </WorkspaceShell>
</template>

<style scoped>
.check-queue {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 16px;
  margin-bottom: 16px;
}
.check-queue div {
  margin-right: auto;
}
.check-queue small {
  display: block;
  color: var(--ink-600);
  margin-top: 4px;
}
.check-queue button {
  cursor: pointer;
  color: var(--primary);
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px;
  min-height: 44px;
}
.check-queue b {
  margin-left: 6px;
}
.check-queue button[aria-pressed='true'],
.check-queue button:hover {
  color: white;
  background: var(--primary);
}
.check-link {
  color: var(--primary);
  font-size: 13px;
  font-weight: 600;
  display: block;
  margin: 8px 0;
}

.project-card.has-open-menu {
  z-index: 12;
  overflow: visible;
}

.project-sync-warning {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 9px 11px;
  border: 1px solid #fdecc8;
  border-radius: 10px;
  color: #92400e;
  background: #fffaeb;
  font-size: 10px;
}

.project-sync-warning span {
  flex: 1;
}

.project-sync-warning button {
  padding: 3px 7px;
  border: 1px solid #f5d383;
  border-radius: 6px;
  color: #92400e;
  background: #fff;
  font-size: 9px;
  cursor: pointer;
}

.project-card.has-open-menu .project-cover {
  border-radius: var(--radius-md, 12px) var(--radius-md, 12px) 0 0;
}

.project-more-wrap {
  position: relative;
  flex: 0 0 auto;
}

.project-more.is-open {
  color: var(--brand-600);
  background: var(--brand-50);
}

.project-context-menu {
  position: absolute;
  z-index: 30;
  top: 36px;
  right: 0;
  display: grid;
  width: 158px;
  padding: 5px;
  border: 1px solid var(--line, #e9ecf3);
  border-radius: 11px;
  background: #fff;
  box-shadow: 0 16px 38px -16px rgb(15 23 42 / 28%);
}

.project-context-menu > a,
.project-context-menu > button {
  display: flex;
  width: 100%;
  min-height: 34px;
  align-items: center;
  gap: 8px;
  padding: 0 9px;
  border: 0;
  border-radius: 7px;
  color: var(--ink-600, #475467);
  background: transparent;
  font-size: 10px;
  text-align: left;
  cursor: pointer;
}

.project-context-menu > a:hover,
.project-context-menu > button:hover:not(:disabled) {
  color: var(--ink-900, #0f172a);
  background: var(--ink-50, #f8fafc);
}

.project-context-menu > button:disabled {
  opacity: 0.55;
  cursor: wait;
}

.project-context-menu > button.is-danger {
  color: #d92d20;
}

.project-context-menu > button.is-danger:hover {
  color: #b42318;
  background: var(--rose-50, #fef2f2);
}

.project-context-divider {
  height: 1px;
  margin: 4px;
  background: var(--line, #e9ecf3);
}

.delete-project-confirm {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.delete-project-confirm > span {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  border-radius: 8px;
  color: #d92d20;
  background: var(--rose-50, #fef2f2);
  place-items: center;
}

.delete-project-confirm strong {
  color: var(--ink-900, #101828);
  font-size: 12px;
}

.delete-project-confirm p {
  margin: 6px 0 0;
  color: var(--ink-500, #667085);
  font-size: 11px;
  line-height: 1.7;
}

.delete-project-button {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  gap: 6px;
  padding: 0 13px;
  border: 0;
  border-radius: 9px;
  color: #fff;
  background: #d92d20;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.delete-project-button:hover:not(:disabled) {
  background: #b42318;
}

.delete-project-button:disabled {
  opacity: 0.55;
  cursor: wait;
}
</style>
