<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { AnalyticsSummary } from '@/services/analytics'
import { periodMetrics, delta, guidance } from '@/services/organizerMetrics'
const props = defineProps<{ summary: AnalyticsSummary; projectId: string }>()
const span = ref<7 | 14>(7)
const metric = ref<'views' | 'submissions'>('views')
const selected = ref<number>()
const period = computed(() => periodMetrics(Array.isArray(props.summary.byDay) ? props.summary.byDay : [], span.value))
const advice = computed(() => guidance(props.summary))
const peak = computed(() =>
  Math.max(
    1,
    ...period.value.current.items.map((item) => item[metric.value]),
    ...period.value.prior.items.map((item) => item[metric.value])
  )
)
const index = computed(
  () =>
    selected.value ??
    period.value.current.items.reduce(
      (best, item, i, arr) => (item[metric.value] >= arr[best]![metric.value] ? i : best),
      0
    )
)
const point = computed(() => period.value.current.items[index.value]!)
const prior = computed(() => period.value.prior.items[index.value]!)
watch([period, metric], () => (selected.value = undefined), { flush: 'sync' })
const labels = { views: '浏览', submissions: '全部提交' }
</script>
<template>
  <article class="ops-trend">
    <header>
      <h2>分日对照</h2>
      <div>
        <button v-for="n in [7, 14] as const" :key="n" :aria-pressed="span === n" @click="span = n">{{ n }} 天</button>
      </div>
    </header>
    <small>业务后端 · 完整自然日（UTC），不含今天</small>
    <template v-if="period.current.covered">
      <div class="metrics">
        <button v-for="(label, k) in labels" :key="k" :aria-pressed="metric === k" @click="metric = k">
          <span>{{ label }}</span
          ><strong>{{ period.current[k] }}</strong
          ><small>{{
            period.comparable ? '较前期 ' + delta(period.current[k], period.prior[k]) : '暂不计算环比'
          }}</small>
        </button>
      </div>
      <div class="legend">
        <span>本期 {{ period.current.start.slice(5) }} — {{ period.current.end.slice(5) }}</span
        ><span v-if="period.comparable">前期 {{ period.prior.start.slice(5) }} — {{ period.prior.end.slice(5) }}</span>
      </div>
      <div class="bars">
        <button
          v-for="(item, i) in period.current.items"
          :key="item.date"
          :disabled="!item.observed"
          :aria-label="`${item.date} ${labels[metric]} ${item.observed ? item[metric] : '未观察'}`"
          :aria-pressed="i === index"
          @click="selected = i"
          @focus="selected = i"
        >
          <i :style="{ height: `${(100 * item[metric]) / peak}%` }"></i
          ><i v-if="period.comparable" :style="{ height: `${(100 * period.prior.items[i]![metric]) / peak}%` }"></i>
        </button>
      </div>
      <div class="axis">
        <small>{{ period.current.start.slice(5) }}</small
        ><small>{{ period.current.end.slice(5) }}</small>
      </div>
      <p aria-live="polite">
        {{ point.date }} · {{ labels[metric] }} {{ point[metric] }}
        <span v-if="period.comparable"> / {{ prior.date }} · {{ prior[metric] }}</span>
      </p>
      <small v-if="!period.comparable">首条浏览或提交记录距今不足两个完整周期。灰色斜纹表示尚无观测依据。</small>
      <small v-else>点击柱组查看同一星期几的次数。提交含无效记录，不是去重人数。</small>
    </template>
    <p v-else>暂无完整日数据。当天的浏览与提交计入累计值，次日再参与对照。</p>
    <footer>
      <b>按累计数据建议</b>
      <p>{{ advice.text }}</p>
      <RouterLink
        :to="
          advice.target === 'edit'
            ? `/editor/${encodeURIComponent(projectId)}`
            : `/projects/${encodeURIComponent(projectId)}/submissions`
        "
        >{{ advice.action }} →</RouterLink
      >
    </footer>
  </article>
</template>
<style scoped>
.ops-trend {
  min-width: 0;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: clamp(12px, 2vw, 24px);
  font-size: 14px;
  color: var(--ink-900);
  line-height: 1.55;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
header,
.axis,
.legend {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}
h2 {
  font-size: 18px;
  margin: 0;
}
small,
.legend {
  color: var(--ink-600);
  font-size: 12px;
}
button {
  background: transparent;
  color: inherit;
  cursor: pointer;
  border: 0;
  font: inherit;
  border-radius: 10px;
  padding: 9px 12px;
}
header button[aria-pressed='true'] {
  background: var(--primary);
  color: white;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 14px 0;
}
.metrics button {
  text-align: left;
  border: 1px solid var(--line);
  padding: 10px;
}
.metrics button[aria-pressed='true'] {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--primary) 7%, transparent);
}
strong {
  display: block;
  font-size: 24px;
}
.bars {
  display: flex;
  gap: 2px;
  height: 135px;
  padding-top: 8px;
  background: repeating-linear-gradient(0deg, var(--line) 0 1px, transparent 1px 25%);
}
.bars button {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  flex: 1;
  min-width: 0;
  padding: 0;
  border-radius: 4px;
}
.bars button:disabled {
  background: repeating-linear-gradient(45deg, var(--line) 0 1px, transparent 1px 6px);
  cursor: default;
}
.bars button[aria-pressed='true'],
.bars button:enabled:hover {
  background: color-mix(in srgb, var(--primary) 12%, transparent);
  box-shadow: inset 0 -2px var(--primary);
}
.bars i,
.legend span:before {
  background: var(--primary);
  border-radius: 4px 4px 0 0;
  width: 36%;
  max-width: 20px;
}
.bars i + i,
.legend span + span:before {
  background: #cf8546;
}
.legend span:before {
  content: '';
  display: inline-block;
  width: 9px;
  height: 9px;
  margin-right: 5px;
  border-radius: 50%;
}
.axis {
  margin-top: 6px;
}
p {
  margin: 8px 0;
}
footer {
  margin-top: 16px;
  border-top: 1px solid var(--line);
  padding-top: 14px;
}
a {
  font-weight: 600;
  color: var(--primary);
}
</style>
