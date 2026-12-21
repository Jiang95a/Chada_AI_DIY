<script setup lang="ts">
import { ref } from 'vue'
import RehearsalBoard from '@/components/RehearsalBoard.vue'
import { examplePages } from '@/services/rehearsal'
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
        <h1>活动沙盘</h1>
      </div>
      <RouterLink to="/ai">用 AI 创建活动　↗</RouterLink>
    </header>
    <section>
      <RehearsalBoard :pages="sample" title="新生见面会" demo @apply="save" />
      <div v-if="saved" class="saved" role="status">
        样例已更新，可再次运行验证。
        <button @click="restore">恢复原样</button>
      </div>
    </section>
    <p>仅在本页试跑，刷新即重置。自己的活动可在编辑器中打开「沙盘」检查。</p>
  </main>
</template>
<style scoped>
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
