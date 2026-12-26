<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Icon from '@/components/ui/Icon.vue'
import { places } from '@/world/places'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useProjectStore } from '@/stores/projects'
import { useWorkspace } from '@/composables/useWorkspace'
import { usePreferences, type ThemePreference } from '@/composables/usePreferences'
import {
  listNotifications,
  markAllNotificationsRead as markAllNotificationsReadApi,
  markNotificationRead,
  type NotificationRecord,
} from '@/services/notifications'

const route = useRoute()
const router = useRouter()
const returnStop = computed(() => places.find((p) => p.name === route.query.fromIsland)?.name)
const auth = useAuthStore()
const projectStore = useProjectStore()
const toast = useToast()
const { selected: currentWorkspace } = useWorkspace()
const { theme, setTheme } = usePreferences()
const rootRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement>()
const notificationState = ref<'loading' | 'error' | 'ready'>('loading')
let trigger: HTMLElement | null = null
function closeMenus(restore = false) {
  showOrgMenu.value = showNotifications.value = showUserMenu.value = false
  if (restore) trigger?.focus()
  trigger = null
}
function toggleMenu(event: MouseEvent, menu: typeof showUserMenu) {
  const opening = !menu.value
  closeMenus()
  if (!opening) return
  trigger = event.currentTarget as HTMLElement
  menu.value = true
  void nextTick(() =>
    rootRef.value
      ?.querySelector<HTMLElement>(
        '.workspace-popover a, .workspace-popover button:enabled, .workspace-popover [tabindex]'
      )
      ?.focus()
  )
}
function toggleOrg(event: MouseEvent) {
  toggleMenu(event, showOrgMenu)
}
function toggleUser(event: MouseEvent) {
  toggleMenu(event, showUserMenu)
}
function toggleNotifications(event: MouseEvent) {
  toggleMenu(event, showNotifications)
}
const searchRef = ref<HTMLInputElement | null>(null)
const searchText = ref('')
const showOrgMenu = ref(false)
const showNotifications = ref(false)
const showUserMenu = ref(false)
const workspaceName = computed(() => currentWorkspace.value.name)
const workspaceType = computed(() => currentWorkspace.value.type)
const workspaceAvatar = computed(() => currentWorkspace.value.avatar)

const notifications = ref<NotificationRecord[]>([])
const unreadNotificationCount = ref(0)

const themeOptions: Array<{ value: ThemePreference; label: string }> = [
  { value: 'sage', label: '鼠尾草绿' },
  { value: 'oat', label: '燕麦米黄' },
  { value: 'mist', label: '雾青' },
  { value: 'slate', label: '雾蓝石板' },
  { value: 'peach', label: '浅杏桃' },
  { value: 'butter', label: '奶油黄' },
  { value: 'sky', label: '晴空蓝' },
]
const themeLabel = computed(() => themeOptions.find((item) => item.value === theme.value)?.label ?? '鼠尾草绿')

const operationNavItems = [
  { href: '/projects', label: '运营概览', icon: 'home' },
  { href: '/published', label: '参与数据', icon: 'chart' },
  { href: '/referrals', label: '转介待办', icon: 'phone' },
]

const toolNavItems = [
  { href: '/desk', label: '创作桌面', icon: 'grid' },
  { href: '/canvas', label: 'AI 创作画布', icon: 'layers' },
  { href: '/projects/new', label: '页面工坊', icon: 'plus' },
  { href: '/templates', label: '模板库', icon: 'grid' },
  { href: '/ai', label: 'AI 助手', icon: 'wand' },
]

const isActive = computed(() => (href: string) => {
  const path = href.split('#')[0] ?? href
  if (href === '/projects') {
    return route.path === '/projects' || /^\/projects\/[^/]+\/(analytics|submissions|exports)$/.test(route.path)
  }
  if (href.includes('#')) return route.hash === `#${href.split('#')[1] ?? ''}`
  return route.path.startsWith(path)
})

const pageTitle = computed(() => {
  if (route.path === '/projects') return '运营概览'
  if (route.path === '/published') return '参与数据'
  if (route.path === '/referrals') return '转介待办'
  if (route.path === '/campus') return '校园活动'
  if (route.path === '/projects/new') return '页面工坊'
  if (route.path === '/templates') return '活动模板'
  if (route.path === '/ai') return 'AI 策划助手'
  if (route.path === '/profile') return '个人资料'
  if (route.path === '/settings') return '偏好设置'
  if (route.path === '/help') return '帮助与反馈'
  if (/^\/projects\/[^/]+\/(analytics|submissions|exports)$/.test(route.path)) return '活动数据'
  if (route.path.startsWith('/editor')) return '页面工坊'
  if (route.path.startsWith('/p/')) return '校园活动预览'
  return '心屿工作台'
})

const displayName = computed(() => auth.user?.displayName || '我的账号')
const avatarText = computed(() => displayName.value.slice(0, 1).toUpperCase())

async function signOut(): Promise<void> {
  await auth.logout()
  showUserMenu.value = false
  await router.replace('/login')
}

async function loadNotifications(): Promise<void> {
  try {
    notificationState.value = 'loading'
    const data = await listNotifications()
    notificationState.value = 'ready'
    notifications.value = data.items
    unreadNotificationCount.value = data.unread
  } catch {
    notificationState.value = 'error'
  }
}

function notificationTime(value: string): string {
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return ''
  const diff = Date.now() - time
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return new Date(value).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

function queryText(): string {
  const value = route.query.q
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

watch(
  queryText,
  (value) => {
    searchText.value = value
  },
  { immediate: true }
)

function syncSearch(): void {
  if (route.path !== '/projects') return
  void router.replace({
    path: '/projects',
    query: { ...route.query, q: searchText.value.trim() || undefined },
  })
}

function submitSearch(): void {
  if (route.path !== '/projects') {
    void router.push({
      path: '/projects',
      query: { q: searchText.value.trim() || undefined },
    })
    return
  }
  syncSearch()
}

function clearSearch(): void {
  searchText.value = ''
  syncSearch()
  searchRef.value?.focus()
}

async function openNotification(id: string): Promise<void> {
  const item = notifications.value.find((notification) => notification.id === id)
  if (!item) return
  showNotifications.value = false
  if (!item.read) {
    try {
      await markNotificationRead(item.id)
    } catch {
      // 跳转不依赖标记已读成功。
    }
  }
  await loadNotifications()
  await router.push(item.targetPath || '/published')
}

async function markAllNotificationsRead(): Promise<void> {
  try {
    await markAllNotificationsReadApi()
    await loadNotifications()
    toast.pushToast('通知已全部标为已读', 'success')
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '通知操作失败', 'error')
  }
}

function onDocumentClick(event: Event): void {
  if (!trigger || !(event.target instanceof Node)) return
  if (trigger.contains(event.target) || rootRef.value?.querySelector('.workspace-popover')?.contains(event.target))
    return
  closeMenus()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing) return
  if (event.key === 'Escape' && trigger) {
    event.preventDefault()
    closeMenus(true)
  } else if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === 'k' &&
    !document.querySelector('[aria-modal="true"]')
  ) {
    event.preventDefault()
    closeMenus()
    searchRef.value?.focus()
    searchRef.value?.select()
  }
}

watch(
  () => route.path,
  () => closeMenus()
)

function cycleTheme(): void {
  const index = themeOptions.findIndex((item) => item.value === theme.value)
  const next = themeOptions[(index + 1) % themeOptions.length]
  if (!next) return
  setTheme(next.value)
  toast.pushToast(`已切换为${next.label}`, 'success')
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentClick)
  document.addEventListener('focusin', onDocumentClick)
  window.addEventListener('keydown', onKeydown)
  void loadNotifications()
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentClick)
  document.removeEventListener('focusin', onDocumentClick)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="rootRef" class="workspace-layout studio-workspace">
    <a class="workspace-skip" href="#workspace-body" @click.prevent="contentRef?.focus()">跳到工作区正文</a>
    <aside class="workspace-sidebar">
      <RouterLink class="workspace-brand" to="/" aria-label="返回心屿同行首页">
        <span class="workspace-brand-mark"><span /><span /></span>
        <span class="workspace-brand-copy">
          <strong>心屿同行</strong>
          <small>校园创作中心</small>
        </span>
      </RouterLink>

      <div class="workspace-popover-anchor workspace-org-anchor">
        <button class="workspace-org-card" type="button" :aria-expanded="showOrgMenu" @click="toggleOrg">
          <span class="workspace-org-avatar">{{ workspaceAvatar }}</span>
          <span>
            <strong>{{ workspaceName }}</strong>
            <small>{{ workspaceType }}</small>
          </span>
          <Icon name="chevron" :size="15" :class="{ 'is-rotated': showOrgMenu }" />
        </button>
        <div v-if="showOrgMenu" class="workspace-popover workspace-org-menu">
          <p>当前组织身份</p>
          <div class="workspace-identity">
            <span class="workspace-menu-avatar">{{ workspaceAvatar }}</span>
            <span>
              <strong>{{ workspaceName }}</strong>
              <small>{{ workspaceType }}</small>
            </span>
          </div>
          <div class="workspace-role-note">
            <p>当前权限</p>
            <span>发起校园活动</span>
            <span>管理本人活动与参与数据</span>
            <span>处理本人活动的转介待办</span>
          </div>
          <RouterLink class="workspace-menu-footer" to="/settings#workspace" @click="showOrgMenu = false">
            <Icon name="sliders" :size="14" />查看身份说明
          </RouterLink>
        </div>
      </div>

      <nav class="workspace-nav" aria-label="心屿工作台导航">
        <span class="workspace-nav-label">运营空间</span>
        <RouterLink
          v-for="item in operationNavItems"
          :key="item.href"
          class="workspace-nav-item"
          :class="{ 'is-active': isActive(item.href) }"
          :to="item.href"
        >
          <Icon :name="item.icon" :size="17" />
          <span>{{ item.label }}</span>
        </RouterLink>
        <span class="workspace-nav-label workspace-nav-label--tools">创作工具</span>
        <RouterLink
          v-for="item in toolNavItems"
          :key="item.href"
          class="workspace-nav-item"
          :class="{ 'is-active': isActive(item.href), 'is-ai': item.href === '/ai' }"
          :to="item.href"
        >
          <Icon :name="item.icon" :size="17" />
          <span>{{ item.label }}</span>
        </RouterLink>
        <RouterLink class="workspace-nav-item workspace-nav-item--visitor" to="/">
          <Icon name="external" :size="17" />
          <span>返回校园夜行线</span>
          <Icon name="arrow-right" :size="14" />
        </RouterLink>
      </nav>

      <div class="workspace-sidebar-bottom">
        <RouterLink class="workspace-nav-item workspace-help-link" to="/help">
          <Icon name="help" :size="17" />
          <span>帮助与反馈</span>
        </RouterLink>
        <button class="workspace-profile" type="button" :aria-expanded="showUserMenu" @click="toggleUser">
          <span class="workspace-profile-avatar">{{ avatarText }}</span>
          <span>
            <strong>{{ displayName }}</strong>
            <small>活动组织者</small>
          </span>
          <Icon name="sliders" :size="15" />
        </button>
      </div>
    </aside>

    <div class="workspace-main">
      <header class="workspace-topbar">
        <div class="workspace-breadcrumb">
          <RouterLink to="/projects"><Icon name="home" :size="13" />心屿工作台</RouterLink>
          <span>/</span>
          <strong>{{ pageTitle }}</strong>
        </div>
        <div class="workspace-actions">
          <label class="workspace-search">
            <Icon name="search" :size="16" />
            <input
              ref="searchRef"
              v-model="searchText"
              aria-label="搜索项目"
              placeholder="搜索校园活动..."
              @input="syncSearch"
              aria-keyshortcuts="Control+k Meta+k"
              @keydown.esc.prevent="clearSearch"
              @keydown.enter="!$event.isComposing && submitSearch()"
            />
            <button
              v-if="searchText"
              class="workspace-search-clear"
              type="button"
              aria-label="清空搜索"
              @click="clearSearch"
            >
              <Icon name="close" :size="12" />
            </button>
            <kbd>Ctrl K</kbd>
          </label>
          <button
            class="app-icon-button workspace-theme-button"
            type="button"
            :aria-label="`切换配色，当前为${themeLabel}`"
            :title="`切换配色：${themeLabel}`"
            @click="cycleTheme"
          >
            <span class="workspace-theme-swatch" :class="`is-${theme}`" />
          </button>
          <div class="workspace-popover-anchor">
            <button
              class="app-icon-button workspace-notification-button"
              type="button"
              aria-label="通知"
              :aria-expanded="showNotifications"
              @click="toggleNotifications"
            >
              <Icon name="bell" :size="17" />
              <span v-if="unreadNotificationCount" class="workspace-notification-dot" />
            </button>
            <div v-if="showNotifications" class="workspace-popover workspace-notification-menu">
              <div class="workspace-popover-heading">
                <strong>通知</strong>
                <span v-if="notificationState === 'ready'">{{ unreadNotificationCount }} 条未读</span>
              </div>
              <div
                v-if="notificationState !== 'ready' || !notifications.length"
                role="status"
                class="notification-state"
                tabindex="-1"
              >
                <template v-if="notificationState === 'error'"
                  >通知暂时无法读取。<button type="button" @click="loadNotifications">重新加载</button></template
                >
                <template v-else>{{
                  notificationState === 'loading' ? '正在读取通知…' : '暂无通知。新的活动消息会出现在这里。'
                }}</template>
              </div>
              <template v-else>
                <button
                  v-for="item in notifications"
                  :key="item.id"
                  type="button"
                  :class="{ 'is-unread': !item.read }"
                  @click="openNotification(item.id)"
                >
                  <span class="workspace-notification-icon"><Icon name="bell" :size="14" /></span>
                  <span
                    ><strong>{{ item.title }}</strong
                    ><small>{{ item.body }}</small
                    ><em>{{ notificationTime(item.createdAt) }}</em></span
                  >
                </button>
                <button
                  class="workspace-menu-footer"
                  type="button"
                  :disabled="unreadNotificationCount === 0"
                  @click="markAllNotificationsRead"
                >
                  <Icon name="check" :size="14" />
                  {{ unreadNotificationCount ? '全部标为已读' : '全部已读' }}
                </button>
              </template>
            </div>
          </div>
          <div class="workspace-popover-anchor">
            <button
              class="workspace-top-avatar"
              type="button"
              aria-label="账号菜单"
              :aria-expanded="showUserMenu"
              @click="toggleUser"
            >
              {{ avatarText }}
            </button>
            <div v-if="showUserMenu" class="workspace-popover workspace-user-menu">
              <div class="workspace-user-card">
                <span class="workspace-profile-avatar">{{ avatarText }}</span>
                <span
                  ><strong>{{ displayName }}</strong
                  ><small>{{ auth.user?.email || '活动组织者' }}</small></span
                >
              </div>
              <RouterLink to="/profile" @click="showUserMenu = false"
                ><Icon name="users" :size="14" />个人资料</RouterLink
              >
              <RouterLink to="/settings" @click="showUserMenu = false"
                ><Icon name="sliders" :size="14" />偏好设置</RouterLink
              >
              <RouterLink to="/help" @click="showUserMenu = false"
                ><Icon name="help" :size="14" />帮助与反馈</RouterLink
              >
              <button type="button" @click="signOut"><Icon name="external" :size="14" />退出登录</button>
            </div>
          </div>
        </div>
      </header>
      <div id="workspace-body" ref="contentRef" tabindex="-1" class="workspace-content">
        <RouterLink v-if="returnStop" :to="{ path: '/sky', query: { stop: returnStop } }" class="return-island"
          >← 返回{{ returnStop }}</RouterLink
        ><slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.workspace-skip {
  position: fixed;
  top: -100px;
  left: 14px;
  padding: 12px;
  background: var(--surface);
  z-index: 200;
}
.workspace-skip:focus {
  top: 12px;
}
.notification-state {
  padding: 16px;
  font-size: 14px;
  color: var(--ink-600);
  line-height: 1.65;
}
.workspace-popover {
  max-height: min(66dvh, 480px);
  overflow: auto;
  overflow-wrap: anywhere;
}
.workspace-popover
  :is(.workspace-identity strong, .workspace-identity small, .workspace-role-note span, .workspace-role-note p) {
  font-size: 13px;
}
@media (max-width: 980px) {
  .workspace-topbar {
    height: auto;
    padding: 10px 14px;
    flex-wrap: wrap;
    gap: 8px;
  }
  .workspace-topbar .workspace-actions {
    width: 100%;
    min-width: 0;
    gap: 6px;
  }
  .workspace-topbar .workspace-search {
    display: flex;
    min-width: 0;
    flex: 1;
    height: 44px;
  }
  .workspace-search input {
    min-width: 0;
    font-size: 16px;
  }
  .workspace-search kbd {
    display: none;
  }
  .workspace-actions .workspace-popover {
    max-width: calc(100vw - 32px);
  }
  .workspace-actions .workspace-notification-menu {
    right: -46px;
  }
  .workspace-actions :is(.workspace-top-avatar, .app-icon-button) {
    width: 40px;
    height: 40px;
  }
  .workspace-breadcrumb {
    display: none;
  }
}

.workspace-notification-menu > button.is-unread {
  background: var(--brand-50);
}

.workspace-notification-menu > button.is-unread strong::after {
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-left: 6px;
  border-radius: 50%;
  background: var(--brand-500);
  content: '';
  vertical-align: middle;
}

.workspace-notification-menu .workspace-menu-footer:disabled {
  opacity: 0.48;
  cursor: default;
}

.workspace-theme-button {
  background: var(--surface);
}

.workspace-theme-swatch {
  width: 17px;
  height: 17px;
  border: 3px solid var(--surface);
  border-radius: 50%;
  background: var(--brand-600);
  box-shadow: 0 0 0 1px var(--line-strong);
}

.workspace-theme-swatch.is-oat {
  background: #c7a77f;
}

.workspace-theme-swatch.is-mist {
  background: #6da49a;
}

.workspace-theme-swatch.is-slate {
  background: #7293ad;
}

.workspace-theme-swatch.is-peach {
  background: #dda08b;
}

.workspace-theme-swatch.is-butter {
  background: #d5bf78;
}

.workspace-theme-swatch.is-sky {
  background: #89bedb;
}

.workspace-identity {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 4px 12px 10px;
}

.workspace-identity > span:last-child {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.workspace-identity strong {
  font-size: 10px;
}

.workspace-identity small {
  margin-top: 3px;
  color: var(--muted);
  font-size: 8px;
}

.workspace-role-note {
  display: grid;
  gap: 5px;
  margin: 0 12px 10px;
  padding: 10px;
  border-radius: 9px;
  background: var(--surface-soft);
}

.workspace-role-note p {
  padding: 0;
  color: #8e98aa;
  font-size: 7px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.workspace-role-note span {
  color: var(--ink-500);
  font-size: 8px;
}
.return-island {
  display: inline-block;
  padding: 12px 20px;
  color: var(--primary);
  font-weight: 600;
}
</style>
