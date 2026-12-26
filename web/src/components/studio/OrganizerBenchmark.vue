<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { benchmark } from '@/services/organizerMetrics'
interface Item {
  id: string
  submissionCount: number
  document: { title: string }
}
const props = defineProps<{ projects: Item[]; selectedId?: string; offline: boolean }>()
const chosen = ref('')
watch(
  () => props.projects,
  (items) => {
    if (!items.some((p) => p.id === chosen.value)) chosen.value = items[0]?.id ?? ''
  },
  { immediate: true }
)
const item = computed(() => props.projects.find((p) => p.id === (props.selectedId ?? chosen.value)))
const result = computed(() => benchmark(props.projects, item.value?.id ?? ''))
</script>
<template>
  <section v-if="item && result" class="comparison" aria-label="已发布活动对照">
    <header>
      <h2>有效提交对照</h2>
      <select v-if="!selectedId" v-model="chosen" aria-label="选择对照活动">
        <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.document.title }}</option>
      </select>
    </header>
    <small
      >{{ offline ? '本机缓存或示例 · 仅供预览' : '项目服务 · 最近更新的列表（最多 100 项）' }} ·
      {{ projects.length }} 个已发布活动，按提交份数统计，不去重</small
    >
    <div
      class="pair"
      v-for="(row, index) in [
        { label: item.document.title, value: result.value },
        { label: '其余活动中位数', value: result.median },
      ]"
      :key="index"
    >
      <span>{{ row.label }}</span>
      <div><i v-if="row.value !== null" :style="{ width: (row.value / result.max) * 100 + '%' }"></i></div>
      <strong>{{ row.value ?? '—' }}</strong>
    </div>
    <footer>
      <span aria-live="polite"
        >{{ result.share === null ? '当前列表尚无有效提交' : `占已发布活动有效提交的 ${result.share}%` }}。{{
          result.median === null ? '暂无其他活动可比较。' : '各活动开放时间不同，不能据此判断转化率。'
        }}</span
      >
      <RouterLink v-if="!offline" :to="`/projects/${encodeURIComponent(item.id)}/analytics`"
        >{{ result.value ? '查看分日对照' : '排查浏览与填写' }} →</RouterLink
      >
    </footer>
  </section>
</template>
<style scoped>
.comparison {
  min-width: 0;
  padding: clamp(14px, 2vw, 24px);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  line-height: 1.6;
  color: var(--ink-900);
  font-size: 14px;
  overflow-wrap: anywhere;
}
header,
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
h2 {
  font-size: 17px;
  margin: 0;
}
select {
  max-width: 100%;
  min-height: 40px;
  color: inherit;
  font: inherit;
  background: var(--surface);
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 10px;
}
small,
footer {
  font-size: 13px;
  color: var(--ink-600);
}
small {
  display: block;
  margin: 6px 0 16px;
}
.pair {
  display: grid;
  grid-template-columns: minmax(90px, 26%) minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  margin: 12px 0;
}
.pair div {
  background: var(--line);
  height: 10px;
  border-radius: 8px;
  overflow: hidden;
}
.pair i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--primary);
}
.pair + .pair i {
  background: #cf8546;
}
strong {
  font-variant-numeric: tabular-nums;
  min-width: 3ch;
  text-align: right;
}
footer {
  border-top: 1px solid var(--line);
  padding-top: 12px;
}
a {
  color: var(--primary);
  font-weight: 600;
}
@media (max-width: 600px) {
  .pair {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 4px;
  }
  .pair div {
    grid-column: 1/-1;
    grid-row: 2;
  }
  .comparison {
    width: 100%;
    box-sizing: border-box;
  }
}
</style>
