<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref } from 'vue'

const props = defineProps<{ states: string[] }>()
const labels = ['活动需求', '页面规划', '组件预览', '报名沙盘', 'AI 复核', '人工决策']
const width = 342,
  height = 314,
  gap = 54
const initial = () => labels.map((_, i) => ({ x: (i < 3 ? i : 5 - i) * (width + gap), y: i < 3 ? 0 : height + gap }))
const nodes = ref(initial())
const stage = ref<HTMLElement>()
const pan = ref({ x: 0, y: 0 })
const zoom = ref(1)
const mobile = ref(false)
const list = ref(false)
const stacked = computed(() => mobile.value || list.value)
const active = ref(-1)
let drag: { pointer: number; index: number; x: number; y: number } | undefined
function fit(reset = false) {
  if (reset) nodes.value = initial()
  const el = stage.value
  if (!el || stacked.value) return
  const xs = nodes.value.map((n) => n.x),
    ys = nodes.value.map((n) => n.y)
  const left = Math.min(...xs),
    top = Math.min(...ys)
  const w = Math.max(...xs) - left + width,
    h = Math.max(...ys) - top + height
  zoom.value = Math.max(0.1, Math.min(1.18, (el.clientWidth - 56) / w, (el.clientHeight - 40) / h))
  pan.value = {
    x: (el.clientWidth - w * zoom.value) / 2 - left * zoom.value,
    y: (el.clientHeight - h * zoom.value) / 2 - top * zoom.value,
  }
}
function scale(factor: number, e?: WheelEvent) {
  if (!stage.value || stacked.value || drag) return
  const rect = stage.value.getBoundingClientRect()
  const x = e ? e.clientX - rect.left : rect.width / 2,
    y = e ? e.clientY - rect.top : rect.height / 2
  const next = Math.min(2, Math.max(0.1, zoom.value * factor))
  pan.value = { x: x - ((x - pan.value.x) * next) / zoom.value, y: y - ((y - pan.value.y) * next) / zoom.value }
  zoom.value = next
}
function wheel(e: WheelEvent) {
  if (stacked.value || (!e.ctrlKey && (e.target as Element).closest('article'))) return
  e.preventDefault()
  scale(Math.exp(-e.deltaY * 0.0015), e)
}
function start(e: PointerEvent, index = -1) {
  if (stacked.value || e.button !== 0 || drag || !stage.value) return
  stage.value.setPointerCapture(e.pointerId)
  active.value = index
  drag = { pointer: e.pointerId, index, x: e.clientX, y: e.clientY }
}
function move(e: PointerEvent) {
  if (!drag || drag.pointer !== e.pointerId) return
  const target = nodes.value[drag.index] ?? pan.value
  const divisor = drag.index < 0 ? 1 : zoom.value
  target.x += (e.clientX - drag.x) / divisor
  target.y += (e.clientY - drag.y) / divisor
  drag.x = e.clientX
  drag.y = e.clientY
}
function end(e: PointerEvent) {
  if (drag?.pointer === e.pointerId) drag = undefined
}
const links = computed(() =>
  nodes.value.slice(1).map((b, i) => {
    const a = nodes.value[i]!
    const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
    const dx = horizontal ? Math.sign(b.x - a.x) : 0,
      dy = horizontal ? 0 : Math.sign(b.y - a.y)
    const x = a.x + ((1 + dx) * width) / 2,
      y = a.y + ((1 + dy) * height) / 2
    const u = b.x + ((1 - dx) * width) / 2,
      v = b.y + ((1 - dy) * height) / 2
    return {
      d: `M${x},${y} C${x + dx * 36},${y + dy * 36} ${u - dx * 36},${v - dy * 36} ${u},${v}`,
      state: props.states[i + 1],
    }
  })
)
function toggleList() {
  list.value = !list.value
  resize()
}
function resize() {
  mobile.value = window.innerWidth < 880 || window.innerHeight < 580
  void nextTick(() => fit())
}
onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
})
onBeforeUnmount(() => window.removeEventListener('resize', resize))
</script>
<template>
  <div
    ref="stage"
    class="stage"
    :class="{ stacked }"
    :style="
      stacked ? {} : { backgroundPosition: `${pan.x}px ${pan.y}px`, backgroundSize: `${24 * zoom}px ${24 * zoom}px` }
    "
    @wheel="wheel"
    @pointerdown="start($event)"
    @pointermove="move"
    @lostpointercapture="end"
    @pointercancel="end"
    @pointerup="end"
  >
    <div class="world" :style="stacked ? {} : { transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})` }">
      <svg v-if="!stacked" width="1" height="1" aria-hidden="true">
        <defs>
          <marker id="island-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
            <path d="M0 0 L6 3 L0 6 Z" fill="#ff997b" />
          </marker>
        </defs>
        <path
          v-for="(edge, i) in links"
          :key="i"
          class="wire"
          :data-state="edge.state"
          :d="edge.d"
          marker-end="url(#island-arrow)"
        />
      </svg>
      <article
        v-for="(node, i) in nodes"
        :key="i"
        :style="
          stacked
            ? {}
            : {
                left: node.x + 'px',
                top: node.y + 'px',
                width: width + 'px',
                height: height + 'px',
                zIndex: active === i ? 2 : 1,
              }
        "
        @pointerdown.stop="active = i"
      >
        <header @pointerdown.stop="start($event, i)">
          <b>0{{ i + 1 }}</b>
          <h2>{{ labels[i] }}</h2>
          <span :data-state="states[i]">{{ states[i] }}</span
          ><em v-if="!stacked" aria-hidden="true">⠿</em>
        </header>
        <div class="body"><slot :name="String(i)" /></div>
      </article>
    </div>
  </div>
  <footer v-if="!mobile">
    <span>{{ stacked ? '按步骤浏览' : '拖动空白平移 · 滚轮缩放 · 拖动标题移动节点' }}</span>
    <template v-if="!stacked"
      ><button aria-label="缩小" @click="scale(0.85)">−</button><output>{{ Math.round(zoom * 100) }}%</output
      ><button aria-label="放大" @click="scale(1 / 0.85)">＋</button><button @click="fit()">全览</button
      ><button @click="fit(true)">重排</button></template
    >
    <button @click="toggleList">
      {{ stacked ? '返回画布' : '列表模式' }}
    </button>
  </footer>
</template>
<style scoped>
.stage {
  position: relative;
  overflow: hidden;
  flex: 1;
  background: radial-gradient(#7493af55 1.1px, transparent 1.4px) 0 0/24px 24px;
  cursor: grab;
  touch-action: none;
}
.world {
  position: absolute;
  transform-origin: 0 0;
  top: 0;
  left: 0;
}
svg {
  position: absolute;
  overflow: visible;
  pointer-events: none;
}
.wire {
  fill: none;
  stroke: #8498ac;
  stroke-width: 2.5;
  stroke-dasharray: 5 5;
}
.wire:is([data-state='完成'], [data-state='已采纳'], [data-state='已返回']) {
  stroke: #89d5c7;
  stroke-dasharray: none;
}
.wire:is([data-state='复核中'], [data-state='待确认'], [data-state='待复核'], [data-state='创建中']) {
  stroke: #ff9b7d;
  animation: flow 1s linear infinite;
}
@keyframes flow {
  to {
    stroke-dashoffset: -20;
  }
}
@media (prefers-reduced-motion: reduce) {
  .wire {
    animation: none !important;
  }
}
article {
  box-sizing: border-box;
  position: absolute;
  background: #fbf6eb;
  color: #192f48;
  box-shadow:
    0 12px 25px #06121f4f,
    inset 0 1px #fff;
  border-radius: 18px;
  cursor: auto;
  display: flex;
  flex-direction: column;
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: grab;
  padding: 14px 17px;
  border-bottom: 1px solid #dedacf;
  user-select: none;
}
header b,
output {
  font: 600 13px monospace;
}
header b {
  color: #ad4934;
}
h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
header span {
  margin-left: auto;
  border-radius: 12px;
  background: #e9e6dc;
  font-size: 12px;
  padding: 3px 9px;
  color: #596573;
}
header span:is([data-state='完成'], [data-state='已采纳'], [data-state='已返回']) {
  background: #d4ece3;
  color: #165e57;
}
header span:is([data-state='待确认'], [data-state='复核中'], [data-state='未取得'], [data-state='待复核']) {
  background: #ffddca;
  color: #8d3626;
}
em {
  color: #899197;
  font-style: normal;
}
.body {
  padding: 15px 17px;
  overflow: auto;
  scrollbar-width: thin;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 14px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.body > :deep(*) {
  flex-shrink: 0;
}
footer {
  padding: 10px 24px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-top: 1px solid #ffffff21;
  font-size: 13px;
  color: #becfdd;
}
footer span {
  margin-right: auto;
}
button {
  color: #fff7ec;
  background: #ffffff12;
  border: 1px solid #ffffff20;
  padding: 6px 11px;
  border-radius: 9px;
  cursor: pointer;
}
button:hover {
  background: #ffffff30;
}
.stacked {
  overflow: auto;
  touch-action: auto;
  cursor: auto;
  padding: 18px 12px 32px;
}
.stacked .world {
  position: relative;
  margin: auto;
  max-width: 560px;
  display: grid;
  gap: 24px;
  grid-template-columns: minmax(0, 1fr);
}
.stacked article {
  position: relative;
}
.stacked article + article:before {
  content: '↓';
  position: absolute;
  bottom: 100%;
  left: 50%;
  color: #ffa58b;
  line-height: 24px;
}
.stacked header {
  cursor: auto;
}
</style>
