import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  getMe,
  login as loginApi,
  logout as logoutApi,
  register as registerApi,
  updateMe,
  type AuthUser,
} from '@/services/auth'
import { getAccessToken, clearTokens } from '@/services/http'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loading = ref(false)
  const error = ref('')

  const isAuthenticated = computed(() => Boolean(user.value && getAccessToken()))
  let session = 0

  async function login(email: string, password: string): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const result = await loginApi(email, password)
      session++
      user.value = result.user
    } catch (err) {
      error.value = err instanceof Error ? err.message : '登录失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function register(email: string, password: string, displayName: string): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const result = await registerApi(email, password, displayName)
      session++
      user.value = result.user
    } catch (err) {
      error.value = err instanceof Error ? err.message : '注册失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function fetchMe(): Promise<void> {
    if (!getAccessToken()) {
      user.value = null
      return
    }
    const request = ++session
    try {
      const current = await getMe()
      if (request === session && getAccessToken() && current?.id) user.value = current
    } catch {
      // Network failures are not proof of logout. The HTTP client clears rejected credentials.
      if (request === session && !getAccessToken()) user.value = null
    }
  }

  async function updateProfile(displayName: string): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const request = session
      const profile = await updateMe(displayName.trim())
      if (request === session && getAccessToken()) user.value = profile
    } catch (err) {
      error.value = err instanceof Error ? err.message : '个人资料更新失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function logout(): Promise<void> {
    session++
    try {
      await logoutApi()
    } finally {
      clearTokens()
      user.value = null
    }
  }

  return {
    user,
    loading,
    error,
    isAuthenticated,
    login,
    register,
    fetchMe,
    updateProfile,
    logout,
  }
})
