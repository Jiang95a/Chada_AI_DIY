<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import type { InsightEvidence, InsightFacts } from '@/types/insight'
import type { ParticipantTrace } from '@/types/trace'
import { buildGrowth, isSource, localEvents, utcDay } from '@/services/growth'

const props = defineProps<{
  traces: ParticipantTrace[]
  facts: InsightFacts | null
  days: number
  loading: boolean
  loggedIn: boolean
}>()
const emit = defineEmits<{ period: [days: number]; trace: [activityId: string] }>()
const available = computed(() => new Set(props.traces.map((t) => t.activityId)))
const atlas = ref<HTMLElement>()
const tag = ref('')
const segment = ref<number>()
const evidence = ref<InsightEvidence>()
const shown = ref(4)
const growth = computed(() =>
  buildGrowth(
    props.facts?.events ?? localEvents(props.traces),
    props.days,
    props.facts?.periodEnd ?? utcDay(Date.now())
  )
)
const bars = computed(() =>
  growth.value.buckets.map((bucket) => ({
    ...bucket,
    events: bucket.events.filter((e) => !tag.value || e.tags.includes(tag.value)),
  }))
)
const max = computed(() => Math.max(1, ...bars.value.map((b) => b.events.length)))
const visible = computed(() => {
  const source = evidence.value
  if (source) return growth.value.inPeriod.filter((e) => isSource(e, source))
  if (segment.value !== undefined) return bars.value[segment.value]?.events ?? []
  return growth.value.inPeriod.filter((e) => !tag.value || e.tags.includes(tag.value))
})
function reset() {
  evidence.value = undefined
  tag.value = ''
  segment.value = undefined
  shown.value = 4
}
watch(growth, reset)
function selectTag(name: string) {
  const selected = tag.value === name
  reset()
  if (!selected) tag.value = name
}
function selectSegment(i: number) {
  evidence.value = undefined
  segment.value = segment.value === i ? undefined : i
  shown.value = 4
}
async function locate(source: InsightEvidence) {
  reset()
  evidence.value = source
  await nextTick()
  atlas.value?.focus()
}
defineExpose({ locate, reset })
</script>
<template>
  <section ref="atlas" class="atlas" aria-label="成长航线" tabindex="-1">
    <div class="heading">
      <h2>成长航线</h2>
      <div class="period" aria-label="回看时段">
        <button v-for="n in [30, 90, 365]" :key="n" :aria-pressed="days === n" @click="emit('period', n)">
          {{ n }} 天
        </button>
      </div>
    </div>
    <p class="hint">
      {{
        loading
          ? '正在读取记录…'
          : facts
            ? '云端记录 · 与 AI 回看使用同一时段'
            : loggedIn
              ? '暂时无法读取云端，仅展示本机记录'
              : '本机记录 · 不会发送给 AI'
      }}。按 UTC 日期统计，柱高只表示记录次数。
    </p>
    <template v-if="growth.inPeriod.length">
      <div class="topics">
        <button :aria-pressed="!tag" @click="reset">全部 {{ growth.inPeriod.length }}</button>
        <button
          v-for="[name, count] in growth.topics"
          :key="name"
          :aria-pressed="tag === name"
          @click="selectTag(name)"
        >
          {{ name }} {{ count }}
        </button>
      </div>
      <div class="chart" aria-label="按时间段筛选记录">
        <button
          v-for="(b, i) in bars"
          :key="b.from"
          :aria-pressed="segment === i"
          :disabled="!b.events.length"
          :aria-label="`${b.from} 至 ${b.to}，${b.events.length} 条记录`"
          :title="`${b.from} 至 ${b.to}`"
          @click="selectSegment(i)"
        >
          <span>{{ b.events.length || '' }}</span
          ><i :style="{ height: `${b.events.length ? 6 + (65 * b.events.length) / max : 2}px` }"></i>
        </button>
      </div>
      <div class="dates">
        <span>{{ bars[0]?.from }}</span
        ><span>{{ bars[9]?.to }}</span>
      </div>
      <div class="selection" aria-live="polite">
        <strong>
          <template v-if="evidence">回看依据 · {{ evidence.at }} · {{ evidence.activityTitle }}</template>
          <template v-else-if="segment !== undefined">{{ bars[segment]?.from }} 至 {{ bars[segment]?.to }}</template>
          <template v-else>{{ tag || '全部记录' }}</template> · {{ visible.length }} 条</strong
        >
        <button v-if="tag || segment !== undefined || evidence" @click="reset">清除筛选</button>
      </div>
      <p v-if="evidence && !visible.length" class="hint">当前记录已更新，无法核对这条依据。请重新回看。</p>
      <ul>
        <li v-for="(e, i) in visible.slice(0, shown)" :key="i">
          <time>{{ utcDay(e.at) }}</time>
          <div>
            <b>{{ e.activityTitle }}</b
            ><span>{{
              e.source === 'tool'
                ? '工具练习'
                : e.kind === 'note'
                  ? '已保存便签'
                  : e.kind === 'summary'
                    ? '更新摘要'
                    : '活动记录'
            }}</span>
            <p v-if="e.tags.length">{{ e.tags.join(' · ') }}</p>
            <p v-if="e.change">{{ e.change }}</p>
            <p v-if="evidence?.quote">引用：{{ evidence.quote }}</p>
          </div>
          <button v-if="e.source === 'activity' && available.has(e.activityId)" @click="emit('trace', e.activityId)">
            查看原轨迹 ↓
          </button>
          <RouterLink v-else-if="e.source === 'activity'" :to="`/p/${encodeURIComponent(e.activityId)}`"
            >回到活动 ↗</RouterLink
          >
        </li>
      </ul>
      <button v-if="visible.length > shown" class="more" @click="shown += 10">查看更多记录 ↓</button>
    </template>
    <p v-else-if="!loading" class="hint">近 {{ days }} 天没有可绘制的记录。可以切换时间范围，或参加活动后再来。</p>
  </section>
</template>
<style scoped>
.atlas {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 22px;
  padding: clamp(14px, 3vw, 32px);
  margin-top: 22px;
  scroll-margin-top: 88px;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}
.heading,
.selection,
.dates,
.topics,
.period {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.heading,
.selection,
.dates {
  justify-content: space-between;
}
h2,
p,
ul {
  margin: 0;
  padding: 0;
}
h2 {
  font-size: 23px;
  letter-spacing: -0.03em;
}
.hint,
li p,
.dates,
time,
li span {
  color: var(--ink-600);
  font-size: 13px;
  line-height: 1.75;
}
.hint,
.topics {
  margin-top: 12px;
}
button,
a {
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  color: var(--primary);
  font-weight: 600;
  background: none;
  border: 0;
  min-height: 36px;
  border-radius: 10px;
  padding: 6px 10px;
}
button:hover:not(:disabled) {
  box-shadow: inset 0 0 0 1px var(--primary);
}
.period,
.topics button {
  background: var(--surface-soft);
  border-radius: 12px;
  padding: 4px;
}
.topics button {
  padding: 5px 12px;
}
.period button[aria-pressed='true'],
.topics button[aria-pressed='true'] {
  color: white;
  background: var(--primary);
}
.chart {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  background: linear-gradient(transparent, color-mix(in srgb, var(--primary) 7%, transparent));
  margin-top: 16px;
  border-bottom: 1px solid var(--line);
}
.chart button {
  height: 110px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 6px;
  padding: 4px 0 0;
  border-radius: 8px 8px 0 0;
}
.chart i {
  display: block;
  width: 65%;
  max-width: 54px;
  border-radius: 10px 10px 0 0;
  background: linear-gradient(#47baa7, #177a82);
}
.chart button:disabled {
  cursor: default;
  opacity: 0.35;
}
.chart button[aria-pressed='true'] {
  box-shadow: inset 0 0 0 2px var(--primary);
}
.chart button[aria-pressed='true'] i {
  background: #dc8845;
}
.dates {
  margin-top: 4px;
  font-variant-numeric: tabular-nums;
}
.selection {
  margin: 20px 0 10px;
  font-size: 14px;
}
li {
  list-style: none;
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) auto;
  gap: 8px;
  align-items: baseline;
  padding: 12px 0;
  border-top: 1px solid var(--line);
  font-size: 14px;
}
li span {
  display: inline-block;
  margin-left: 10px;
}
li a {
  padding-inline: 0;
}
.more {
  display: block;
  margin: 4px auto;
}
@media (max-width: 540px) {
  li {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  li div {
    grid-row: 2;
    grid-column: 1/-1;
  }
  .period button {
    padding: 6px 9px;
  }
}
</style>
