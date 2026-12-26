<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AccountHeading from '@/components/auth/AccountHeading.vue'
import WorkspaceShell from '@/components/studio/WorkspaceShell.vue'
import Icon from '@/components/ui/Icon.vue'
import { useToast } from '@/composables/useToast'
import {
  usePreferences,
  type DensityPreference,
  type LandingPreference,
  type MotionPreference,
  type ThemePreference,
} from '@/composables/usePreferences'
import { useWorkspace } from '@/composables/useWorkspace'
import { API_BASE } from '@/services/http'

const toast = useToast()
const { density, motion, landing, theme, setDensity, setMotion, setLanding, setTheme, reset } = usePreferences()
const { selected } = useWorkspace()

function chooseDensity(value: DensityPreference): void {
  setDensity(value)
  toast.pushToast('界面密度已更新', 'success')
}

function chooseMotion(value: MotionPreference): void {
  setMotion(value)
  toast.pushToast(value === 'full' ? '已启用界面动效' : '已减少界面动效', 'success')
}

function chooseLanding(value: LandingPreference): void {
  setLanding(value)
  toast.pushToast('默认打开页面已更新', 'success')
}

function chooseTheme(value: ThemePreference): void {
  setTheme(value)
  toast.pushToast('界面配色已更新', 'success')
}

function resetAll(): void {
  reset()
  toast.pushToast('偏好设置已恢复默认', 'info')
}
</script>

<template>
  <WorkspaceShell>
    <main class="settings-page night-account">
      <AccountHeading title="偏好设置" station="02　行程设置">
        <RouterLink to="/profile"><Icon name="users" :size="15" />返回个人资料</RouterLink>
      </AccountHeading>
      <p class="settings-note">偏好只保存在当前设备，不影响团队其他成员。</p>

      <div class="settings-layout">
        <nav class="settings-nav" aria-label="偏好设置目录">
          <RouterLink to="#workspace"><Icon name="home" :size="15" />当前空间</RouterLink>
          <RouterLink to="#appearance"><Icon name="palette" :size="15" />界面偏好</RouterLink>
          <RouterLink to="#startup"><Icon name="clock" :size="15" />启动页面</RouterLink>
          <RouterLink to="#diagnostics"><Icon name="info" :size="15" />服务信息</RouterLink>
        </nav>

        <div class="settings-sections">
          <section id="workspace" class="settings-card">
            <div class="settings-card-head">
              <span><Icon name="home" :size="17" /></span>
              <div>
                <h2>当前空间</h2>
                <p>你正在以下空间管理校园活动。</p>
              </div>
            </div>
            <div class="setting-options">
              <div class="setting-workspace-current">
                <span class="setting-workspace-avatar">{{ selected.avatar }}</span>
                <span>
                  <strong>{{ selected.name }}</strong>
                  <small>{{ selected.type }}</small>
                </span>
                <Icon name="check-circle" :size="17" />
              </div>
              <p class="setting-workspace-hint">目前仅支持一个工作空间。</p>
            </div>
          </section>

          <section id="appearance" class="settings-card">
            <div class="settings-card-head">
              <span><Icon name="palette" :size="17" /></span>
              <div>
                <h2>界面偏好</h2>
                <p>调整信息密度、动画和配色。</p>
              </div>
            </div>
            <div class="setting-row">
              <div>
                <strong>界面密度</strong>
                <p>紧凑模式会缩小卡片间距和封面高度。</p>
              </div>
              <div class="segmented">
                <button
                  type="button"
                  :aria-pressed="density === 'comfortable'"
                  @click="chooseDensity('comfortable')"
                >
                  舒适
                </button>
                <button type="button" :aria-pressed="density === 'compact'" @click="chooseDensity('compact')">
                  紧凑
                </button>
              </div>
            </div>
            <div class="setting-row">
              <div>
                <strong>界面动效</strong>
                <p>减少动效可以降低视觉干扰。</p>
              </div>
              <div class="segmented">
                <button type="button" :aria-pressed="motion === 'full'" @click="chooseMotion('full')">
                  开启
                </button>
                <button type="button" :aria-pressed="motion === 'reduced'" @click="chooseMotion('reduced')">
                  减少
                </button>
              </div>
            </div>
            <div class="setting-row">
              <div>
                <strong>页面配色</strong>
                <p>选择工作台的主题色。</p>
              </div>
              <div class="theme-choice" role="group" aria-label="页面配色">
                <button
                  v-for="item in [
                    { value: 'sage' as const, label: '鼠尾草' },
                    { value: 'oat' as const, label: '燕麦米黄' },
                    { value: 'mist' as const, label: '雾青' },
                    { value: 'slate' as const, label: '雾蓝' },
                    { value: 'peach' as const, label: '浅杏桃' },
                    { value: 'butter' as const, label: '奶油黄' },
                    { value: 'sky' as const, label: '晴空蓝' },
                  ]"
                  :key="item.value"
                  type="button"
                  :aria-pressed="theme === item.value"
                  @click="chooseTheme(item.value)"
                >
                  <i :class="`is-${item.value}`" />{{ item.label }}
                </button>
              </div>
            </div>
          </section>

          <section id="startup" class="settings-card">
            <div class="settings-card-head">
              <span><Icon name="clock" :size="17" /></span>
              <div>
                <h2>登录后默认打开</h2>
                <p>下次登录且没有指定跳转地址时生效。</p>
              </div>
            </div>
            <div class="setting-options setting-options--inline">
              <button
                type="button"
                :aria-pressed="landing === '/projects'"
                @click="chooseLanding('/projects')"
              >
                <Icon name="layout" :size="16" /><span><strong>校园运营台</strong><small>继续管理校园活动</small></span>
              </button>
              <button
                type="button"
                :aria-pressed="landing === '/templates'"
                @click="chooseLanding('/templates')"
              >
                <Icon name="grid" :size="16" /><span><strong>模板库</strong><small>从校园活动模板开始</small></span>
              </button>
            </div>
          </section>

          <section id="diagnostics" class="settings-card">
            <div class="settings-card-head">
              <span><Icon name="info" :size="17" /></span>
              <div>
                <h2>服务信息</h2>
                <p>遇到问题时，可向管理员提供以下信息。</p>
              </div>
            </div>
            <dl class="diagnostic-list">
              <div>
                <dt>业务后端</dt>
                <dd>{{ API_BASE }}</dd>
              </div>
              <div>
                <dt>前端版本</dt>
                <dd>Vue 3 · Vite 8</dd>
              </div>
              <div>
                <dt>智能体</dt>
                <dd>通过业务后端连接</dd>
              </div>
            </dl>
            <button class="settings-reset" type="button" @click="resetAll">
              <Icon name="refresh" :size="14" />恢复默认设置
            </button>
          </section>
        </div>
      </div>
    </main>
  </WorkspaceShell>
</template>

<style scoped>
.settings-note { margin: 18px 0; color: var(--muted); }
.settings-layout {
  display: grid;
  align-items: start;
  gap: 18px;
  margin-top: 16px;
  grid-template-columns: 170px minmax(0, 1fr);
}
.settings-nav {
  position: sticky;
  top: 92px;
  display: grid;
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: #152b48;
}
.settings-nav a {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border-radius: 9px;
  color: #fff9ed;
  min-height: 44px;
  font-size: 14px;
}
.settings-nav a:hover {
  color: var(--primary);
  background: var(--primary-soft);
}
.settings-sections {
  display: grid;
  gap: 14px;
}
.settings-card {
  padding: clamp(16px, 2vw, 24px);
  scroll-margin-top: 84px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fff;
  box-shadow: var(--shadow-sm);
}
.settings-card-head {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}
.settings-card-head > span {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  border-radius: 11px;
  color: var(--primary);
  background: var(--primary-soft);
  place-items: center;
}
.settings-card-head h2 {
  margin: 0;
  font-size: 20px;
}
.settings-card-head p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.setting-options {
  display: grid;
  gap: 8px;
  margin-top: 16px;
  grid-template-columns: minmax(0, 1fr);
}
.setting-options--inline {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.setting-options button {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--ink-soft);
  background: var(--surface-soft);
  text-align: left;
  cursor: pointer;
}
.setting-options button[aria-pressed="true"] {
  border-color: #c75543;
  color: var(--primary);
  background: var(--primary-soft);
}
.setting-options button > span:not(.setting-workspace-avatar) {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}
.setting-options strong {
  overflow: hidden;
  font-size: 15px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.setting-options small {
  margin-top: 3px;
  color: var(--muted);
  font-size: 13px;
}
.setting-workspace-current {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface-soft);
}
.setting-workspace-current > span:not(.setting-workspace-avatar) {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}
.setting-workspace-current > svg {
  color: #9b4135;
}
.setting-workspace-hint {
  margin: 7px 2px 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}
.setting-workspace-avatar {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  border-radius: 10px;
  color: #fff;
  background: #172033;
  font-size: 15px;
  font-weight: 800;
  place-items: center;
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 15px 0;
  border-bottom: 1px solid var(--line);
}
.setting-row:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}
.setting-row strong {
  font-size: 15px;
}
.setting-row p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.segmented {
  display: flex;
  flex: none;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface-soft);
}
.segmented button {
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  color: var(--muted);
  background: transparent;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.segmented button[aria-pressed="true"] {
  color: var(--primary);
  background: var(--surface-warm);
  box-shadow: inset 0 0 0 1px #c75543;
}

.theme-choice {
  display: flex;
  max-width: 55%;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.theme-choice button {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 6px;
  padding: 0 9px;
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--ink-600);
  background: var(--surface);
  font-size: 13px;
  cursor: pointer;
}

.theme-choice button[aria-pressed="true"] {
  border-color: var(--brand-400);
  color: var(--brand-800);
  background: var(--surface-warm);
}

.theme-choice i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #6d937f;
}

.theme-choice i.is-oat {
  background: #c18b62;
}

.theme-choice i.is-mist {
  background: #527d78;
}

.theme-choice i.is-slate {
  background: #546b7a;
}

.theme-choice i.is-peach {
  background: #d99a84;
}

.theme-choice i.is-butter {
  background: #d2bc74;
}

.theme-choice i.is-sky {
  background: #84b9d8;
}
.diagnostic-list {
  display: grid;
  gap: 0;
  margin: 16px 0;
}
.diagnostic-list div {
  display: grid;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  grid-template-columns: 110px minmax(0, 1fr);
}
.diagnostic-list dt {
  color: var(--muted);
  font-size: 13px;
}
.diagnostic-list dd {
  margin: 0;
  overflow-wrap: anywhere;
  color: var(--ink-soft);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
}
.settings-reset {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 5px;
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: 9px;
  color: var(--ink-soft);
  background: #fff;
  font-size: 13px;
  cursor: pointer;
}
@media (max-width: 1050px) {
  .settings-layout { grid-template-columns: minmax(0, 1fr); }
  .settings-nav { position: static; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .settings-nav a { justify-content: center; }
}
@media (max-width: 660px) {
  .settings-nav { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .setting-options { grid-template-columns: minmax(0, 1fr); }
  .setting-row { align-items: flex-start; flex-direction: column; gap: 10px; }
  .theme-choice { max-width: none; justify-content: flex-start; }
  .diagnostic-list div { grid-template-columns: 78px minmax(0, 1fr); }
}
</style>
