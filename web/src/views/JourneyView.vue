<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RehearsalBoard from '@/components/RehearsalBoard.vue'
import { examplePages } from '@/services/rehearsal'
import { localDoc } from '@/services/planner'
import PlanPanel from '@/components/studio/PlanPanel.vue'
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
const demoMode = computed(() => route.query.demo === '1')
const session = ref(0)
const explored = ref(0)
const tested = ref<number>()
const before = ref<number>()
const options = ['新生见面会', '心理社团招新', '心晴游园会报名']
const selected = ref(options[0]!)
const original = ref(examplePages())
const demoIndex = computed(() => tabs.indexOf(tab.value))
const hints = [
  '选择一份模拟活动，点击「开始预演」。发现冲突后，可预览修改并复测。',
  '完成两次回应。也可以回到上一步，试试另一种说法。',
  '点击一条末句，回到产生它的那段对话。',
]
function choose(title: string) {
  selected.value = title
  original.value = title === options[0] ? examplePages() : localDoc(title).doc.pages
  restore()
}
function save(pages: typeof sample.value) {
  before.value = tested.value
  tested.value = undefined
  sample.value = pages
  saved.value = true
}
function restore() {
  before.value = undefined
  tested.value = undefined
  sample.value = original.value
  saved.value = false
}
function resetSession() {
  session.value++
  explored.value = 0
  choose(options[0]!)
}
watch(demoMode, resetSession)
function restart() {
  resetSession()
  tab.value = '活动沙盘'
}
</script>
<template>
  <main class="journey">
    <header>
      <div>
        <span>心屿同行　/　访客体验</span>
        <h1>{{ tab }}</h1>
      </div>
      <button v-if="demoMode" @click="restart">重新体验</button>
      <RouterLink v-else to="/ai">用 AI 创建活动　↗</RouterLink>
    </header>
    <div v-if="demoMode" class="demo-rail" aria-label="游客探索路线">
      <strong>游客体验 · 本地模拟</strong><span>第 {{ demoIndex + 1 }} / 3 步</span>
      <p>{{ hints[demoIndex] }}</p>
      <p role="status">
        {{ selected }} · {{ before === undefined ? '' : `调整前 ${before}/4 → `
        }}{{ tested === undefined ? (saved ? '已调整，等待复测' : '尚未预演') : `${tested}/4 条路径通过` }}　·　已探索
        {{ explored }} 条对话
      </p>
    </div>
    <nav aria-label="体验项目">
      <button v-for="name in tabs" :key="name" :aria-pressed="name === tab" @click="tab = name">{{ name }}</button>
    </nav>
    <TheatreJourney
      :key="session"
      :offline-demo="demoMode"
      :club="!demoMode && route.query.scene === 'club'"
      @explored="explored = $event"
      v-show="tab !== '活动沙盘'"
      :map-open="tab === '成长图'"
      @navigate="tab = $event"
    />
    <section v-show="tab === '活动沙盘'">
      <div v-if="demoMode" class="builder">
        <label
          >活动草稿
          <select :value="selected" @change="choose(($event.target as HTMLSelectElement).value)">
            <option v-for="name in options" :key="name">{{ name }}</option>
          </select></label
        >
        <small>本地模板 · {{ sample.length }} 页 · 切换会重置报名修改，不发布活动</small>
      </div>
      <RehearsalBoard :key="session" :pages="sample" :title="selected" demo @tested="tested = $event" @apply="save" />
      <PlanPanel
        v-if="demoMode"
        :key="'panel' + session + selected"
        :pages="sample"
        offline
        @apply="(pages) => (pages === original ? restore() : save(pages))"
      />
      <div v-if="saved" class="saved" role="status">
        样例已更新，可再次运行验证。
        <button @click="restore">恢复原样</button>
      </div>
    </section>
    <div v-if="demoMode" class="demo-next">
      <button v-if="demoIndex === 0" @click="tab = '情景剧场'">
        {{ tested === undefined ? '跳过预演，前往剧场' : '下一站：情景剧场' }} →
      </button>
      <button v-else-if="demoIndex === 1" :disabled="!explored" @click="tab = '成长图'">
        {{ explored ? '查看成长图 →' : '先完成一条对话' }}
      </button>
      <RouterLink v-else to="/">返回校园 →</RouterLink>
    </div>
    <p>
      体验记录仅在本页保留，刷新即重置。<span v-if="tab === '活动沙盘'">自己的活动可在编辑器中打开「沙盘」检查。</span>
    </p>
  </main>
</template>
<style scoped>
.demo-rail {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 18px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: color-mix(in srgb, var(--surface) 84%, var(--primary));
}
.demo-rail p {
  flex-basis: 100%;
  margin: 0;
  line-height: 1.6;
}
.demo-rail span {
  margin-left: auto;
  font-size: 13px;
}
.demo-rail p:last-child {
  color: var(--primary);
  font-weight: 600;
}
.builder {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 22px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}
.builder select {
  max-width: 100%;
  border: 1px solid var(--line);
  background: var(--surface);
  color: inherit;
  font: inherit;
  padding: 10px;
  border-radius: 10px;
}
.builder small {
  color: var(--ink-600);
}
.demo-next button:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}
.demo-next {
  text-align: center;
  margin: 18px 0;
}
.demo-next a,
.demo-next button {
  background: var(--primary);
  color: white;
  border: 0;
  border-radius: 14px;
  padding: 12px 18px;
  font-weight: 700;
  cursor: pointer;
}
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
