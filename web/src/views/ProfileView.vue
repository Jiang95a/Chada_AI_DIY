<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AccountHeading from '@/components/auth/AccountHeading.vue'
import WorkspaceShell from '@/components/studio/WorkspaceShell.vue'
import Icon from '@/components/ui/Icon.vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectStore } from '@/stores/projects'
import { useToast } from '@/composables/useToast'
import { getPortfolio, type Portfolio } from '@/services/portfolio'

const auth = useAuthStore()
const projectStore = useProjectStore()
const toast = useToast()
const displayName = ref('')
const saving = ref(false)
const portfolio = ref<Portfolio | null>(null)
const portfolioLoading = ref(false)
const portfolioError = ref('')
const profileTags = ref<string[]>([])
const newTag = ref('')

const accountLoading = ref(false)
let dataRevision = 0
const projectsError = ref('')
const projectsLoading = ref(false)
const tagKey = computed(() => auth.user?.id ? 'diy-campus:profile-tags:' + auth.user.id : '')
const initials = computed(() => Array.from(auth.user?.displayName || '心')[0]?.toUpperCase())
const publishedCount = computed(() => projectStore.projects.filter((project) => project.status === 'published').length)
const submissionCount = computed(() => projectStore.projects.reduce((sum, project) => sum + project.submissionCount, 0))
watch(
  () => auth.user?.displayName,
  (value) => {
    displayName.value = value || ''
  },
  { immediate: true }
)

function persistTags(): void {
  try {
    if (tagKey.value) localStorage.setItem(tagKey.value, JSON.stringify(profileTags.value))
  } catch {
    toast.pushToast('本机无法保存标签，仅在此页面显示', 'warn')
  }
}

function addTag(): void {
  const value = newTag.value.trim().replace(/^#+/, '').trim().slice(0, 12)
  if (!value) return
  if (profileTags.value.includes(value)) {
    toast.pushToast('这个标签已经存在', 'warn')
    return
  }
  if (profileTags.value.length >= 6) {
    toast.pushToast('最多设置 6 个个人标签', 'warn')
    return
  }
  profileTags.value.push(value)
  newTag.value = ''
  persistTags()
}

function removeTag(value: string): void {
  profileTags.value = profileTags.value.filter((item) => item !== value)
  persistTags()
}

async function saveProfile(): Promise<void> {
  if (saving.value || !auth.user || accountLoading.value) return
  const value = displayName.value.trim()
  if (!value) {
    toast.pushToast('昵称不能为空', 'warn')
    return
  }
  if (value.length > 80) {
    toast.pushToast('昵称最多 80 字', 'warn')
    return
  }
  saving.value = true
  try {
    await auth.updateProfile(value)
    displayName.value = auth.user?.displayName || value
    toast.pushToast('个人资料已更新', 'success')
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '更新失败', 'error')
  } finally {
    saving.value = false
  }
}

async function copyId(): Promise<void> {
  if (!auth.user?.id) return
  try {
    await navigator.clipboard.writeText(auth.user.id)
    toast.pushToast('用户 ID 已复制', 'success')
  } catch {
    toast.pushToast('复制失败', 'warn')
  }
}

function roleLabel(role: Portfolio['items'][number]['role']): string {
  if (role === 'organizer') return '组织者'
  if (role === 'anonymous') return '匿名参加'
  return '参与者'
}

function monthLabel(value: string): string {
  if (!value) return '时间未记录'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`
}

watch(tagKey, (key) => {
  newTag.value = ''
  profileTags.value = []
  if (!key) return
  try {
    const tags: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(tags)) {
      profileTags.value = [...new Set(tags.filter((tag): tag is string => typeof tag === 'string' && tag.length <= 12 && !!tag.trim()))].slice(0, 6)
    }
  } catch {
    profileTags.value = []
  }
}, { immediate: true })

async function loadProjects(): Promise<void> {
  if (projectsLoading.value || !auth.user) return
  const current = dataRevision
  projectsLoading.value = true
  projectsError.value = ''
  try {
    await projectStore.loadProjects()
    if (current === dataRevision) projectsError.value = projectStore.remoteError
  } catch (error) {
    if (current !== dataRevision) return
    projectsError.value = error instanceof Error ? error.message : '活动统计加载失败'
  } finally {
    if (current === dataRevision) projectsLoading.value = false
  }
}

async function loadPortfolio(): Promise<void> {
  if (portfolioLoading.value || !auth.user) return
  const current = dataRevision
  portfolioError.value = ''
  portfolioLoading.value = true
  try {
    const result = await getPortfolio()
    if (current !== dataRevision) return
    if (result.userId !== auth.user?.id) throw new Error('账号已变更，请重新加载轨迹')
    portfolio.value = result
  } catch (error) {
    if (current !== dataRevision) return
    portfolioError.value = error instanceof Error ? error.message : '成长档案加载失败'
  } finally {
    if (current === dataRevision) portfolioLoading.value = false
  }
}

watch(() => auth.user?.id, (id) => {
  dataRevision++
  portfolio.value = null
  portfolioLoading.value = projectsLoading.value = false
  if (id) {
    void loadProjects()
    void loadPortfolio()
  }
}, { immediate: true })

async function loadAccount(): Promise<void> {
  if (accountLoading.value || auth.user) return
  accountLoading.value = true
  try {
    await auth.fetchMe()
  } catch {
    toast.pushToast('账号信息加载失败', 'error')
  } finally {
    accountLoading.value = false
  }
}

onMounted(loadAccount)
</script>

<template>
  <WorkspaceShell>
    <main class="account-page night-account">
      <AccountHeading title="个人资料" station="01　我的站牌">
        <RouterLink to="/settings"><Icon name="sliders" :size="15" />偏好设置</RouterLink>
        <RouterLink to="/help"><Icon name="help" :size="15" />帮助与反馈</RouterLink>
      </AccountHeading>
      <p v-if="accountLoading" role="status" class="journey-state">正在加载账号信息…</p>
      <div v-else-if="!auth.user" role="alert" class="journey-state">
        账号信息暂时不可用。
        <button type="button" @click="loadAccount">重新加载账号</button>
        <RouterLink to="/login?redirect=/profile">返回登录</RouterLink>
      </div>
      <template v-else>
        <section class="profile-hero">
          <div class="profile-monogram">
            <strong>{{ initials }}</strong>
            <small>心屿成员</small>
          </div>
          <div class="profile-identity">
            <span v-if="auth.user.status" class="profile-status"><i />{{ auth.user?.status === 'active' ? '账号正常' : '账号受限' }}</span>
            <h2>{{ auth.user?.displayName || '未命名用户' }}</h2>
            <p>{{ auth.user?.email || '正在加载账号信息…' }}</p>
            <div v-if="profileTags.length" class="profile-tag-list">
              <span v-for="tag in profileTags" :key="tag"># {{ tag }}</span>
            </div>
            <p v-else class="profile-tag-empty">还没有个人标签，可以在下方补充。</p>
          </div>
        </section>

        <div class="account-grid">
          <section class="account-card identity-card">
            <header>
              <h2>基本信息</h2>
              <p>昵称用于活动组织与团队协作。</p>
            </header>
            <form class="profile-form" @submit.prevent="saveProfile">
              <label>
                <span>昵称</span>
                <input v-model="displayName" :disabled="saving" required autocomplete="nickname" maxlength="80" placeholder="输入你的昵称" />
              </label>
              <label>
                <span>邮箱</span>
                <input :value="auth.user?.email || ''" readonly />
              </label>
              <label>
                <span>用户 ID</span>
                <div class="profile-id">
                  <input :value="auth.user?.id || ''" readonly />
                  <button type="button" @click="copyId"><Icon name="copy" :size="13" />复制</button>
                </div>
              </label>
              <div class="profile-tag-editor">
                <label for="new-tag">个人标签 · 仅保存在本机（{{ profileTags.length }}/6）</label>
                <div class="profile-tag-list profile-tag-list--editable">
                  <button v-for="tag in profileTags" :key="tag" type="button" :aria-label="'移除标签 ' + tag" @click="removeTag(tag)">
                    # {{ tag }} <Icon name="close" :size="10" />
                  </button>
                </div>
                <div class="profile-tag-add">
                  <input
                    id="new-tag"
                    v-model="newTag"
                    maxlength="12"
                    placeholder="例如：活动策划、视觉设计"
                    @keydown.enter.prevent="!$event.isComposing && addTag()"
                  />
                  <button type="button" @click="addTag"><Icon name="plus" :size="13" />添加</button>
                </div>
              </div>
              <button class="profile-save" type="submit" :disabled="saving">
                <Icon name="check" :size="15" />{{ saving ? '保存中…' : '保存资料' }}
              </button>
            </form>
          </section>

          <aside class="profile-side">
            <p v-if="projectsLoading" role="status">正在加载活动统计…</p>
            <div v-else-if="projectsError" class="journey-state is-error" role="alert">
              {{ projectsError }}
              <button type="button" @click="loadProjects">重新加载统计</button>
            </div>
            <section v-else class="overview-card">
              <div>
                <span>组织活动</span>
                <strong>{{ projectStore.projectCount }}</strong>
              </div>
              <div>
                <span>已经发布</span>
                <strong>{{ publishedCount }}</strong>
              </div>
              <div>
                <span>累计参与</span>
                <strong>{{ submissionCount }}</strong>
              </div>
            </section>
            <section class="account-tip">
              <Icon name="lock" :size="18" />
              <div>
                <strong>数据边界</strong>
                <p>匿名参与不会在这里展示活动回答。</p>
              </div>
            </section>
          </aside>
        </div>

        <section class="journey-section">
          <header>
            <div>
              <h2>我的参与轨迹</h2>
              <p>只展示你本人参与或组织过的已发布活动。</p>
            </div>
            <span v-if="portfolio" class="journey-count">{{ portfolio.totalActivities }} 场活动</span>
          </header>

          <div v-if="portfolioLoading" class="journey-state">
            <Icon name="refresh" :size="22" />
            <strong>正在整理参与轨迹</strong>
          </div>
          <div v-else-if="portfolioError" class="journey-state is-error">
            <Icon name="alert" :size="22" />
            <strong>参与轨迹暂时不可用</strong>
            <p role="alert">{{ portfolioError }}</p>
            <button type="button" @click="loadPortfolio">重新加载轨迹</button>
          </div>
          <div v-else-if="portfolio" class="journey-content">
            <div class="journey-metrics">
              <div>
                <strong>{{ portfolio.wellbeingCount }}</strong
                ><span>心理活动</span>
              </div>
              <div>
                <strong>{{ portfolio.careerCount }}</strong
                ><span>生涯活动</span>
              </div>
              <div>
                <strong>{{ portfolio.totalActivities }}</strong
                ><span>全部场次</span>
              </div>
            </div>

            <div v-if="portfolio.items.length" class="journey-list">
              <article v-for="(item, index) in portfolio.items" :key="item.projectId">
                <span class="journey-index">{{ String(index + 1).padStart(2, '0') }}</span>
                <span class="journey-line"><i /></span>
                <div class="journey-copy">
                  <span class="journey-role" :class="`is-${item.role}`">{{ roleLabel(item.role) }}</span>
                  <h3>{{ item.title }}</h3>
                  <p>{{ item.activityType }} · {{ monthLabel(item.firstJoinedAt) }}</p>
                </div>
                <RouterLink v-if="item.slug" :to="{ name: 'public-activity', params: { slug: item.slug } }" target="_blank" rel="noopener" :aria-label="'打开活动：' + item.title">
                  <Icon name="arrow-right" :size="16" />
                </RouterLink>
              </article>
            </div>
            <p v-else class="journey-state">还没有参与轨迹，先去参加一场心晴活动吧。</p>
          </div>
        </section>
      </template>
    </main>
  </WorkspaceShell>
</template>

<style scoped>
.profile-hero, .account-card, .journey-section, .overview-card, .account-tip {
  padding: clamp(16px, 2vw, 26px);
  background: var(--surface);
  border-radius: 18px;
  border: 1px solid var(--line);
}
.profile-hero, .account-grid, .journey-section { margin-top: 16px; }
.profile-hero { display: flex; align-items: center; gap: 22px; }
.profile-monogram { display: grid; justify-items: center; gap: 8px; flex: none; }
.profile-monogram strong { display: grid; place-items: center; width: 74px; height: 74px; border-radius: 50%; background: #ff9982; font-size: 34px; }
.profile-identity { min-width: 0; padding-left: 22px; border-left: 1px dashed #c6bbaa; }
.account-page :is(p, h2, h3) { margin: 0; }
.account-page p, .overview-card span, .journey-metrics span { color: var(--muted); }
.account-page h2 { font-size: 21px; }
.profile-status, .journey-role, .journey-count { color: #994331; font-size: 13px; font-weight: 700; }
.profile-tag-list { display: flex; flex-wrap: wrap; gap: 6px; }
.profile-identity .profile-tag-list { margin-top: 10px; }
.profile-tag-list > span { padding: 3px 9px; border-radius: 6px; background: var(--surface-warm); }
.account-grid, .journey-content { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(280px, 1fr); align-items: start; gap: 16px; }
.profile-form, .profile-form label, .profile-tag-editor, .profile-side, .journey-metrics { display: grid; gap: 8px; min-width: 0; }
.profile-form, .profile-side { gap: 16px; }
.profile-form, .journey-content { margin-top: 18px; }
.profile-form label { font-weight: 600; }
#app .account-page .profile-form input {
  width: 100%; min-width: 0; min-height: 46px; padding: 0 12px; border: 1px solid #bdb8af;
  border-radius: 9px; font-size: 16px; background: #fffef9; color: #182f50; font-weight: 400;
}
#app .account-page .profile-form input:read-only { background: #f2eee5; color: #526175; }
.profile-id, .profile-tag-add, .account-tip { display: flex; gap: 8px; }
.account-page button, .journey-list article > a, .journey-state a {
  display: inline-flex; justify-content: center; align-items: center; gap: 5px; flex: none;
  min-width: 44px; min-height: 44px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--line);
  background: var(--surface-soft); color: var(--primary); font-size: 14px;
}
.profile-form .profile-save { background: var(--primary); color: #fff9ed; font-weight: 700; }
.profile-save:disabled { opacity: .65; }
.overview-card { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; text-align: center; }
.overview-card strong, .journey-metrics strong { display: block; font-size: 24px; }
.account-tip { background: #ffe2d7; }
.journey-section > header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 14px; border-bottom: 1px dashed #c6bbaa; }
.journey-content { grid-template-columns: 180px minmax(0, 1fr); }
.journey-metrics div { padding: 12px; border-radius: 9px; background: var(--surface-soft); }
.journey-list article { display: grid; grid-template-columns: 24px 14px minmax(0, 1fr) auto; align-items: center; gap: 10px; }
.journey-line { align-self: stretch; display: grid; justify-items: center; background: linear-gradient(#ef856b, #ef856b) center / 2px 100% no-repeat; }
.journey-line i { margin-top: 24px; width: 12px; height: 12px; border: 3px solid #ef856b; border-radius: 50%; background: var(--surface); }
.journey-copy { padding: 16px 0; }
.journey-state { display: grid; gap: 10px; justify-items: center; padding: 32px 12px; text-align: center; }
.journey-state.is-error { color: #983e31; }
@media (max-width: 1000px) {
  .account-grid, .journey-content { grid-template-columns: minmax(0, 1fr); }
  .journey-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 600px) {
  .profile-hero { gap: 12px; align-items: start; }
  .profile-monogram strong { width: 52px; height: 52px; font-size: 24px; }
  .profile-identity { padding-left: 12px; }
  .journey-list article { grid-template-columns: 14px minmax(0, 1fr) auto; }
  .journey-index { display: none; }
  .journey-metrics div { padding: 6px; }
}
</style>
