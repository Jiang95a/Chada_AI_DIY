<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AuthShell from '@/components/auth/AuthShell.vue'
import Icon from '@/components/ui/Icon.vue'
import { useAuthStore } from '@/stores/auth'
import { getLandingPath } from '@/composables/usePreferences'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const mode = ref<'login' | 'register'>('login')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const displayName = ref('')
const localError = ref('')

const pending = ref(false)
let disposed = false
onBeforeUnmount(() => { disposed = true })

function destination(): string {
  const target = route.query.redirect
  if (typeof target !== 'string' || !/^\/(?!\/)/.test(target) || target.includes('\\')) return getLandingPath()
  const resolved = router.resolve(target)
  if (!resolved.matched.length || resolved.matched.some(record => record.path.includes(':pathMatch'))) return getLandingPath()
  return /^\/(login|forgot-password|reset-password)\/?$/i.test(resolved.path) ? getLandingPath() : target
}

function switchMode(): void {
  if (pending.value) return
  password.value = ''
  showPassword.value = false
  localError.value = ''
  mode.value = mode.value === 'login' ? 'register' : 'login'
}

async function submit(): Promise<void> {
  if (pending.value || auth.loading) return
  localError.value = ''
  if (mode.value === 'register' && !displayName.value.trim()) {
    localError.value = '昵称不能为空'
    return
  }
  if (mode.value === 'register' && (password.value.length < 8 || password.value.length > 128 || !password.value.trim())) {
    localError.value = '密码需为 8 至 128 位，不能全为空格'
    return
  }
  pending.value = true
  try {
    if (mode.value === 'login') {
      await auth.login(email.value.trim(), password.value)
    } else {
      await auth.register(email.value.trim(), password.value, displayName.value.trim())
    }
    if (disposed) return
    if (await router.replace(destination())) localError.value = '登录成功，但页面跳转失败，请返回首页。'
  } catch (error) {
    localError.value = error instanceof Error ? error.message : '操作失败，请稍后再试'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <AuthShell
    :title="mode === 'login' ? '进入运营台' : '创建心屿账号'"
    :description="
      mode === 'login'
        ? '登录后，继续筹备你的校园活动。'
        : '创建账号后可以组织活动、使用页面工坊并查看参与数据。'
    "
  >
    <form class="auth-form" @submit.prevent="submit">
      <label v-if="mode === 'register'" class="auth-field">
        <span>昵称</span>
        <input v-model="displayName" :disabled="pending" autocomplete="nickname" required maxlength="80" placeholder="你的昵称" />
      </label>
      <label class="auth-field">
        <span>邮箱</span>
        <input v-model="email" :disabled="pending" required maxlength="190" type="email" autocomplete="email" placeholder="name@example.com" />
      </label>
      <label class="auth-field">
        <span>密码</span>
        <span class="auth-password-field">
          <input
            v-model="password"
            required
            :type="showPassword ? 'text' : 'password'"
            :minlength="mode === 'register' ? 8 : undefined"
            :maxlength="mode === 'register' ? 128 : undefined"
            :disabled="pending"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            :placeholder="mode === 'login' ? '输入密码' : '8 至 128 位'"
          />
          <button
            class="auth-password-toggle"
            type="button"
            :aria-label="showPassword ? '隐藏密码' : '显示密码'"
            @click="showPassword = !showPassword"
          >
            <Icon name="eye" :size="16" />
          </button>
        </span>
      </label>
      <p v-if="localError" role="alert" class="auth-error">{{ localError }}</p>

      <div class="auth-actions">
        <button class="auth-submit" type="submit" :disabled="pending || auth.loading">
          {{ pending || auth.loading ? '处理中…' : mode === 'login' ? '登录' : '创建账号' }}
        </button>
        <button class="auth-secondary" type="button" :disabled="pending" @click="switchMode">
          {{ mode === 'login' ? '创建账号' : '返回登录' }}
        </button>
      </div>
    </form>

    <div v-if="mode === 'login'" class="auth-forgot">
      <RouterLink class="auth-link" to="/forgot-password">忘记密码？</RouterLink>
    </div>
  </AuthShell>
</template>
