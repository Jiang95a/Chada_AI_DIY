<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RehearsalBoard from '@/components/RehearsalBoard.vue'
import { examplePages } from '@/services/rehearsal'
import TheatreJourney from '@/components/TheatreJourney.vue'
const tabs = ['活动沙盘', '情景剧场', '成长图'] as const
const route = useRoute()
const router = useRouter()
const tab = computed<(typeof tabs)[number]>({
  get: () => (route.query.visit === 'theatre' ? '情景剧场' : route.query.visit === 'map' ? '成长图' : '活动沙盘'),
  set: (name) => {
    if (tab.value === name) return
    const visit = name === '情景剧场' ? 'theatre' : name === '成长图' ? 'map' : undefined
    void router.replace({ query: { ...route.query, visit } })
  },
})
const sample = ref(examplePages())
const saved = ref(false)
function save(pages: typeof sample.value) {
  sample.value = pages
  saved.value = true
}
function restore() {
  sample.value = examplePages()
  saved.value = false
}
</script>
<template>
  <main class="journey">
    <header>
      <div>
        <span>心屿同行　/　访客体验</span>
        <h1>{{ tab }}</h1>
      </div>
      <RouterLink to="/ai">用 AI 创建活动　↗</RouterLink>
    </header>
    <nav aria-label="体验项目">
      <button v-for="name in tabs" :key="name" :aria-pressed="name === tab" @click="tab = name">{{ name }}</button>
    </nav>
    <TheatreJourney v-show="tab !== '活动沙盘'" :map-open="tab === '成长图'" @navigate="tab = $event" />
    <section v-show="tab === '活动沙盘'">
      <RehearsalBoard :pages="sample" title="新生见面会" demo @apply="save" />
      <div v-if="saved" class="saved" role="status">
        样例已更新，可再次运行验证。
        <button @click="restore">恢复原样</button>
      </div>
    </section>
    <p>
      体验记录仅在本页保留，刷新即重置。<span v-if="tab === '活动沙盘'">自己的活动可在编辑器中打开「沙盘」检查。</span>
    </p>
  </main>
</template>
<style scoped>
nav {
  display: flex;
  gap: 4px;
  margin-bottom: 18px;
}
nav button {
  padding: 0 clamp(8px, 3vw, 22px);
  font-weight: 600;
  font-size: 15px;
}
nav button[aria-pressed='false'] {
  background: transparent;
  color: var(--ink-600);
}
nav button:hover {
  box-shadow: inset 0 0 0 1px var(--primary);
}
.journey {
  max-width: 1150px;
  margin: 0 auto;
  padding: 44px 5% 90px;
  position: relative;
  color: var(--ink-900);
}
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 25px;
}
h1 {
  font-size: clamp(32px, 4vw, 48px);
  letter-spacing: -0.04em;
  margin: 5px 0;
}
header a,
button {
  display: inline-flex;
  align-items: center;
  background: var(--primary);
  color: white;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 14px;
  border: 0;
  cursor: pointer;
}
section {
  border: 1px solid var(--line);
  padding: clamp(14px, 3.3vw, 40px);
  background: var(--surface);
  border-radius: 24px;
  box-shadow: var(--shadow-md);
}
p,
header span {
  font-size: 14px;
  color: var(--ink-600);
}
.saved {
  padding-top: 14px;
}
@media (max-width: 600px) {
  .journey {
    padding: 22px 12px 90px;
  }
}
</style>
