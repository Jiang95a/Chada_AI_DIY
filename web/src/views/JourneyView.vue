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
const demoMode = computed(() => route.query.demo === '1')
const demoSteps = [
  { key: '沙盘', visit: undefined, title: '先跑一遍报名路径', text: '用四种参与方式检查活动是否能安心报名。' },
  { key: '剧场', visit: 'theatre', title: '再练一次沟通选择', text: '选择一条回应，观察不同边界下的对话结果。' },
  { key: '成长', visit: 'map', title: '最后查看留下的回响', text: '回看本次体验记录的分支，不制造心理评分。' },
] as const
const demoIndex = computed(() => demoSteps.findIndex((step) => step.visit === (route.query.visit || undefined)))
function advanceDemo() {
  const next = demoSteps[Math.min(demoIndex.value + 1, demoSteps.length - 1)]!
  if (next.visit) void router.replace({ query: { ...route.query, demo: '1', visit: next.visit } })
  else void router.replace({ query: { ...route.query, demo: '1' } })
}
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
    <div v-if="demoMode" class="demo-rail" aria-label="答辩体验流程">
      <div v-for="(step, i) in demoSteps" :key="step.key" :class="{ active: i === demoIndex, done: i < demoIndex }">
        <b>0{{ i + 1 }}</b
        ><span>{{ step.key }}</span>
      </div>
      <p>
        <strong>{{ demoSteps[demoIndex]?.title }}</strong
        >{{ demoSteps[demoIndex]?.text }}
      </p>
    </div>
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
    <div v-if="demoMode" class="demo-next">
      <button v-if="demoIndex < demoSteps.length - 1" type="button" @click="advanceDemo">
        完成本步，进入{{ demoSteps[demoIndex + 1]?.key }} →
      </button>
      <RouterLink v-else to="/">结束体验，回到首页 →</RouterLink>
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
.demo-rail div {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--ink-600);
  font-size: 13px;
}
.demo-rail div + div:before {
  content: '→';
  margin-right: 5px;
  color: var(--line);
}
.demo-rail b {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--line);
}
.demo-rail .active {
  color: var(--primary);
  font-weight: 700;
}
.demo-rail .active b,
.demo-rail .done b {
  background: var(--primary);
  color: white;
}
.demo-rail p {
  flex-basis: 100%;
  margin: 0;
}
.demo-rail p strong {
  margin-right: 8px;
  color: var(--ink-900);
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
