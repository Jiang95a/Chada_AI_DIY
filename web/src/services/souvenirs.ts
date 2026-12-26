import { computed, readonly, ref, watch, onScopeDispose } from 'vue'
import { defineStore, getActivePinia, storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
export interface Souvenir {
  id: string
  title: string
  at: number
  kind: 'poster' | 'theatre' | 'activity'
  url: string
}
const useTicketBox = defineStore('ticket-box', () => ({ entries: ref<Souvenir[]>([]), activeKey: ref('') }))
function clean(value: unknown): Souvenir | null {
  if (!value || typeof value !== 'object') return null
  const { id, title, at, kind, url } = value as Souvenir
  if (
    typeof id !== 'string' ||
    !id ||
    id.length > 180 ||
    typeof title !== 'string' ||
    !title.trim() ||
    !Number.isSafeInteger(at) ||
    at < 1 ||
    at > 8640000000000000
  )
    return null
  if (!(
    (kind === 'poster' && url === '/print') ||
    (kind === 'theatre' && url === '/experience?visit=theatre') ||
    (kind === 'activity' && typeof url === 'string' && /^\/p\/[a-zA-Z0-9_-]+$/.test(url))
  ))
    return null
  return { id, title: title.trim().slice(0, 80), at, kind, url }
}
export function useSouvenirs() {
  const { entries, activeKey } = getActivePinia()
    ? storeToRefs(useTicketBox())
    : { entries: ref<Souvenir[]>([]), activeKey: ref('') }
  function load(key: string) {
    activeKey.value = key
    entries.value = []
    try {
      const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      if (Array.isArray(data))
        entries.value = data
          .map(clean)
          .filter((x): x is Souvenir => !!x)
          .slice(0, 120)
    } catch {
      /* unavailable storage never exposes another account */
    }
  }
  const auth = getActivePinia() ? useAuthStore() : null
  const key = computed(() => `xy:souvenirs:v1:${auth?.user?.id ? 'user:' + auth.user.id : 'guest'}`)
  watch(
    key,
    (k) => {
      load(k)
    },
    { immediate: true, flush: 'sync' }
  )
  function sync(e: StorageEvent) {
    if (e.key === key.value || e.key === null) load(key.value)
  }
  window.addEventListener('storage', sync)
  onScopeDispose(() => window.removeEventListener('storage', sync))
  function persist(next: Souvenir[]) {
    if (activeKey.value !== key.value) return false
    try {
      localStorage.setItem(key.value, JSON.stringify(next))
      entries.value = next
      return true
    } catch {
      return false
    }
  }
  function add(item: Omit<Souvenir, 'at'>) {
    const entry = clean({ ...item, at: Date.now() })
    if (!entry) return false
    if (entries.value.some((e) => e.id === entry.id)) return true
    return persist([entry, ...entries.value].slice(0, 120))
  }
  function remove(id: string) {
    return persist(entries.value.filter((e) => e.id !== id))
  }
  return { items: readonly(entries), add, remove }
}
