<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { getAccessToken } from '@/services/http'
import { RouterView } from 'vue-router'
import ToastHost from '@/components/ui/ToastHost.vue'
import { useAuthStore } from '@/stores/auth'
import { usePreferences } from '@/composables/usePreferences'

const auth = useAuthStore()
usePreferences()

const restoring = ref(!!getAccessToken())
if (restoring.value)
  void auth.fetchMe().finally(() => {
    restoring.value = false
  })
function expired() {
  auth.user = null
}
window.addEventListener('auth-expired', expired)
onBeforeUnmount(() => window.removeEventListener('auth-expired', expired))
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <p v-if="restoring && !route.meta.public" role="status" style="padding: 2rem">正在打开工作区…</p>
    <component v-else :is="Component" :key="route.name === 'public-activity' ? route.path : undefined" />
  </RouterView>
  <ToastHost />
</template>
