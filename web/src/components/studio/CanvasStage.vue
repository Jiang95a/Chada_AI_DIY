<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch, useId } from 'vue'
import {
  card,
  connectionError,
  contribution,
  contextFor,
  coreEdges,
  coreLabels,
  creativeLabels,
  defaultGraph,
  limits,
  positionAt,
  type BoardGraph,
  type BoardNode,
  type CreativeKind,
  type Point,
} from '@/services/boardGraph'

const props = defineProps<{ states: string[] }>()
const graph = defineModel<BoardGraph>('graph', { default: defaultGraph })
const nodes = computed(() => graph.value.nodes)
const { width, height } = card
const marker = useId()
const source = ref('')
const notice = ref('')
const panel = ref(false)
const data = computed(() => contribution(graph.value))
const nodeById = computed(() => new Map(nodes.value.map((n) => [n.id, n])))
function name(id: string) {
  const node = nodeById.value.get(id)
  return node && node.kind !== 'core' ? `${node.title} · ${node.id}` : coreLabels[Number(id)]
}
function patch(id: string, change: Point | { text: string } | { title: string }) {
  graph.value = { ...graph.value, nodes: nodes.value.map((n) => (n.id === id ? { ...n, ...change } : n)) }
}
function add(kind: CreativeKind) {
  if (nodes.value.length >= limits.nodes) return
  let i = 1
  while (nodeById.value.has(`n${i}`)) i++
  let slot = coreLabels.length
  while (
    nodes.value.some((n) => Math.abs(n.x - positionAt(slot).x) < width && Math.abs(n.y - positionAt(slot).y) < height)
  )
    slot++
  const point = positionAt(slot)
  const node = { id: `n${i}`, kind, title: creativeLabels[kind], text: '', x: point.x, y: bound(point.y) }
  graph.value = { ...graph.value, nodes: [...nodes.value, node] }
  panel.value = false
  source.value = ''
  notice.value = kind === 'note' ? '注释仅供参考' : '点「连接」，将内容接入活动需求或页面规划'
  void nextTick(() => focusNode(node.id, true))
}
function remove(id: string) {
  if (nodeById.value.get(id)?.kind === 'core') return
  graph.value = {
    nodes: nodes.value.filter((n) => n.id !== id),
    edges: graph.value.edges.filter((e) => e.from !== id && e.to !== id),
  }
  cancel()
  active.value = ''
  void nextTick(() => fit())
}
function rename(node: BoardNode, event: Event) {
  if (node.kind === 'core') return
  const input = event.target as HTMLInputElement
  input.value = input.value.trim() || node.title
  patch(node.id, { title: input.value })
}
function cancel() {
  panel.value = false
  source.value = notice.value = ''
}
function connect(id: string) {
  panel.value = false
  if (source.value === id) return cancel()
  if (!source.value) {
    source.value = id
    notice.value = ''
    return
  }
  const edge = { from: source.value, to: id }
  const error = connectionError(graph.value, edge)
  if (error) {
    notice.value = error
    return
  }
  const next = { ...graph.value, edges: [...graph.value.edges, edge] }
  notice.value = contribution(next).inputs.has(edge) ? '已连接 · 参与规划' : '已连接 · 仅参考关联'
  source.value = ''
  graph.value = next
}
function disconnect(index: number) {
  graph.value = { ...graph.value, edges: graph.value.edges.filter((_, i) => i !== index) }
  notice.value = '已断开连接'
}
function reset() {
  graph.value = { ...graph.value, nodes: nodes.value.map((node, i) => ({ ...node, ...positionAt(i) })) }
  cancel()
  void nextTick(() => fit())
}
const stage = ref<HTMLElement>()
const pan = ref({ x: 0, y: 0 })
const zoom = ref(1)
const mobile = ref(false)
const list = ref(false)
const stacked = computed(() => mobile.value || list.value)
const active = ref('')
let drag: { pointer: number; id: string; x: number; y: number; origin: Point } | undefined
function focusNode(id: string, edit = false) {
  const node = nodeById.value.get(id)
  if (!node) return
  active.value = id
  panel.value = false
  const article = stage.value?.querySelector<HTMLElement>(`[data-node="${id}"]`)
  if (stacked.value) article?.scrollIntoView?.({ block: 'center' })
  else fit([node])
  article?.querySelector<HTMLElement>(edit ? '.draft' : 'header')?.focus({ preventScroll: true })
}
function fit(targets = nodes.value) {
  const el = stage.value
  if (!el || stacked.value) return
  const xs = targets.map((n) => n.x),
    ys = targets.map((n) => n.y)
  const left = Math.min(...xs),
    top = Math.min(...ys)
  const w = Math.max(...xs) - left + width,
    h = Math.max(...ys) - top + height
  zoom.value =
    el.clientWidth && el.clientHeight
      ? Math.max(0.01, Math.min(1.25, (el.clientWidth - 56) / w, (el.clientHeight - 40) / h))
      : 1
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
  const next = Math.min(2, Math.max(0.01, zoom.value * factor))
  pan.value = { x: x - ((x - pan.value.x) * next) / zoom.value, y: y - ((y - pan.value.y) * next) / zoom.value }
  zoom.value = next
}
function wheel(e: WheelEvent) {
  if (stacked.value || (!e.ctrlKey && (e.target as Element).closest('article'))) return
  e.preventDefault()
  scale(Math.exp(-e.deltaY * 0.0015), e)
}
function start(e: PointerEvent, id = '') {
  if (stacked.value || e.button !== 0 || drag || !stage.value) return
  stage.value.setPointerCapture?.(e.pointerId)
  active.value = id
  const { x, y } = nodeById.value.get(id) ?? pan.value
  drag = { pointer: e.pointerId, id, x: e.clientX, y: e.clientY, origin: { x, y } }
}
function bound(n: number) {
  return Math.max(-limits.coordinate, Math.min(limits.coordinate, n))
}
function move(e: PointerEvent) {
  if (!drag || drag.pointer !== e.pointerId) return
  const divisor = drag.id ? zoom.value : 1
  const x = drag.origin.x + (e.clientX - drag.x) / divisor
  const y = drag.origin.y + (e.clientY - drag.y) / divisor
  if (drag.id) patch(drag.id, { x: bound(x), y: bound(y) })
  else pan.value = { x, y }
}
function key(e: KeyboardEvent, node: BoardNode) {
  if (e.key === 'Enter') return source.value ? connect(node.id) : focusNode(node.id)
  if (stacked.value) return
  const step = e.shiftKey ? 40 : 8
  const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
  const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
  if (!dx && !dy) return
  e.preventDefault()
  patch(node.id, { x: bound(node.x + dx), y: bound(node.y + dy) })
}
function end(e: PointerEvent) {
  if (drag?.pointer === e.pointerId) drag = undefined
}
const links = computed(() =>
  [...coreEdges, ...graph.value.edges].map((edge, i) => {
    const a = nodeById.value.get(edge.from)!
    const b = nodeById.value.get(edge.to)!
    const kind = i < coreEdges.length ? 'flow' : data.value.inputs.has(edge) ? 'input' : 'reference'
    const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
    const dx = horizontal ? Math.sign(b.x - a.x) : 0,
      dy = horizontal ? 0 : Math.sign(b.y - a.y)
    const x = a.x + ((1 + dx) * width) / 2,
      y = a.y + ((1 + dy) * height) / 2
    const u = b.x + ((1 - dx) * width) / 2,
      v = b.y + ((1 - dy) * height) / 2
    return {
      d: `M${x},${y} C${x + dx * 36},${y + dy * 36} ${u - dx * 36},${v - dy * 36} ${u},${v}`,
      kind,
      state: kind === 'flow' ? props.states[i + 1] : undefined,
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
watch(nodeById, (map) => {
  if (!map.has(active.value)) active.value = ''
  if (!map.has(source.value)) source.value = ''
})
onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
})
onBeforeUnmount(() => window.removeEventListener('resize', resize))
</script>
<template>
  <div class="tools" @keydown.esc="cancel">
    <div class="strip">
      <button
        v-for="(label, kind) in creativeLabels"
        :key="kind"
        :disabled="nodes.length >= limits.nodes"
        :aria-label="`添加${label}`"
        @click="add(kind)"
      >
        ＋ {{ label }}
      </button>
      <button :aria-expanded="panel" @click="panel = !panel">连线 {{ graph.edges.length }}</button>
      <select
        v-if="source"
        aria-label="连接目标"
        :value="''"
        @change="connect(($event.target as HTMLSelectElement).value)"
      >
        <option value="" disabled>选择终点…</option>
        <option v-for="n in nodes" :key="n.id" :value="n.id" :disabled="n.id === source">{{ name(n.id) }}</option>
      </select>
      <select v-else aria-label="聚焦节点" :value="''" @change="focusNode(($event.target as HTMLSelectElement).value)">
        <option value="" disabled>聚焦节点…</option>
        <option v-for="n in nodes" :key="n.id" :value="n.id">{{ name(n.id) }}</option>
      </select>
      <button v-if="source" @click="cancel">取消</button>
      <button v-if="stacked && !source" @click="reset">重排</button>
      <div v-if="notice || source" role="status">
        {{ notice || `从 ${name(source)} 出发 · 点「接入」或选择终点` }}
        <button v-if="!source" aria-label="关闭提示" @click="notice = ''">×</button>
      </div>
      <span v-if="!source" class="legend"><i />规划输入 <i />参考关联</span>
    </div>
    <section v-if="panel" aria-label="连线管理">
      <div class="line"><strong>自由连线</strong><button @click="panel = false">关闭</button></div>
      <p>文案、约束可串联接入活动需求或页面规划，按路径合并前 500 字。注释与其他路径仅供参考。六步主流程固定。</p>
      <div v-for="(edge, i) in graph.edges" :key="edge.from + ':' + edge.to" class="line">
        <b :class="{ input: data.inputs.has(edge) }">{{ data.inputs.has(edge) ? '规划输入' : '参考关联' }}</b>
        <span>{{ name(edge.from) }} → {{ name(edge.to) }}</span>
        <button @click="disconnect(i)">断开</button>
      </div>
      <p v-if="!graph.edges.length">尚未连接。点击节点上的「连接」选择起点。</p>
      <p v-if="data.text" class="context">
        {{ data.text.length > 500 ? '已截取前 500 字' : '附加内容' }}<br />{{ contextFor(graph) }}
      </p>
    </section>
  </div>
  <div
    ref="stage"
    @keydown.esc="cancel"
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
          <marker
            v-for="(color, kind) in { flow: '#ff997b', input: '#55e3f1', reference: '#b7a5f6' }"
            :key="kind"
            :id="`${marker}-${kind}`"
            markerWidth="7"
            markerHeight="7"
            refX="6"
            refY="3"
            orient="auto"
          >
            <path d="M0 0 L6 3 L0 6 Z" :fill="color" />
          </marker>
        </defs>
        <path
          v-for="(edge, i) in links"
          :key="i"
          class="wire"
          :data-state="edge.state"
          :d="edge.d"
          :data-kind="edge.kind"
          :marker-end="`url(#${marker}-${edge.kind})`"
        />
      </svg>
      <article
        v-for="(node, i) in nodes"
        :key="node.id"
        :data-node="node.id"
        :data-kind="node.kind"
        :class="{ selected: active === node.id, linking: source === node.id }"
        :style="
          stacked
            ? {}
            : {
                left: node.x + 'px',
                top: node.y + 'px',
                width: width + 'px',
                height: height + 'px',
                zIndex: active === node.id ? 2 : 1,
              }
        "
        @pointerdown.stop="active = node.id"
        @focusin="active = node.id"
      >
        <header
          tabindex="0"
          title="回车聚焦 · 方向键移动 · Shift 加速"
          @keydown.self="key($event, node)"
          @pointerdown.stop="start($event, node.id)"
        >
          <b>{{ node.kind === 'core' ? `0${i + 1}` : creativeLabels[node.kind] }}</b>
          <template v-if="node.kind === 'core'">
            <h2>{{ coreLabels[i] }}</h2>
            <span :data-state="states[i]">{{ states[i] }}</span>
          </template>
          <input
            v-else
            aria-label="节点名称"
            :maxlength="limits.title"
            :value="node.title"
            @pointerdown.stop
            @change="rename(node, $event)"
            @keydown.enter="($event.target as HTMLInputElement).blur()"
          />
          <button
            class="port"
            :aria-pressed="source === node.id"
            :aria-label="`${source === node.id ? '取消连接' : source ? '接入' : '连接'}${name(node.id)}`"
            @pointerdown.stop
            @click="connect(node.id)"
          >
            {{ source === node.id ? '取消' : source ? '接入' : '连接' }}
          </button>
          <em v-if="!stacked" aria-hidden="true">⠿</em>
        </header>
        <div v-if="node.kind === 'core'" class="body"><slot :name="String(i)" /></div>
        <div v-else class="body creative">
          <textarea
            class="draft"
            :aria-label="`${creativeLabels[node.kind]}内容`"
            :placeholder="node.kind === 'note' ? '记录思路，仅供参考…' : '写下公开活动信息，勿填个人隐私…'"
            :maxlength="limits.text"
            :value="node.text"
            @input="patch(node.id, { text: ($event.target as HTMLTextAreaElement).value })"
          />
          <div class="line">
            <small
              >{{ node.text.length }} / {{ limits.text }} ·
              {{
                graph.edges.some((e) => e.from === node.id && data.inputs.has(e))
                  ? '规划输入'
                  : node.kind === 'note' || graph.edges.some((e) => e.from === node.id)
                    ? '仅参考'
                    : '未接入'
              }}</small
            >
            <button @click="remove(node.id)">删除节点</button>
          </div>
        </div>
      </article>
    </div>
  </div>
  <footer v-if="!mobile">
    <span>{{ stacked ? '按步骤浏览' : '拖动空白平移 · 滚轮缩放 · 拖动标题移动节点' }}</span>
    <template v-if="!stacked"
      ><button aria-label="缩小" @click="scale(0.85)">−</button><output>{{ Math.round(zoom * 100) }}%</output
      ><button aria-label="放大" @click="scale(1 / 0.85)">＋</button><button @click="fit()">全览</button
      ><button @click="reset">重排</button></template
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
  gap: 7px;
  cursor: grab;
  padding: 11px 14px;
  border-radius: 18px 18px 0 0;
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
.stacked article[data-kind='core'] + article[data-kind='core']:before {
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
.tools {
  position: relative;
  z-index: 5;
  background: #122940;
  border-bottom: 1px solid #ffffff20;
  padding: 8px 22px;
  font-size: 13px;
}
.strip,
.line,
.legend {
  display: flex;
  align-items: center;
  gap: 8px;
}
.strip {
  flex-wrap: wrap;
}
.tools select {
  min-width: 0;
  max-width: 180px;
  background: #1a3652;
  color: #f7f5ed;
  border: 1px solid #ffffff26;
  border-radius: 9px;
  padding: 6px;
  font: inherit;
}
.legend {
  margin-left: auto;
  color: #d0dae7;
  font-size: 12px;
}
.legend i {
  width: 25px;
  border-top: 3px solid #55e3f1;
}
.legend i + i {
  margin-left: 10px;
  border-top: 2px dashed #b7a5f6;
}
[role='status'] {
  padding-top: 6px;
  color: #ffd4ad;
  overflow-wrap: anywhere;
}
.tools section {
  position: absolute;
  right: 12px;
  top: 100%;
  width: min(400px, calc(100% - 24px));
  box-sizing: border-box;
  max-height: 55dvh;
  overflow: auto;
  background: #18334e;
  padding: 14px;
  border: 1px solid #ffffff30;
  border-radius: 14px;
  box-shadow: 0 16px 50px #020d1d88;
}
.tools p {
  line-height: 1.7;
  color: #dce4ed;
}
.context {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.line {
  justify-content: space-between;
}
section .line + .line {
  border-top: 1px solid #ffffff26;
  padding: 8px 0;
}
.line span {
  flex: 1;
  overflow-wrap: anywhere;
}
.line b {
  color: #cfc3ff;
  font-size: 12px;
}
.line b.input {
  color: #55e3f1;
}
.wire[data-kind='input'] {
  stroke: #55e3f1;
  stroke-width: 3;
  stroke-dasharray: none;
}
.wire[data-kind='reference'] {
  stroke: #b7a5f6;
  stroke-dasharray: 3 5;
}
article.selected {
  outline: 3px solid #ffa58b;
  outline-offset: 3px;
}
article.linking {
  outline: 3px solid #55e3f1;
  outline-offset: 3px;
}
article[data-kind='copy'] {
  background: #ddf4ee;
}
article[data-kind='constraint'] {
  background: #ffe7d8;
}
article[data-kind='note'] {
  background: #ece8ff;
}
header input,
.draft {
  box-sizing: border-box;
  min-width: 0;
  flex: 1;
  color: inherit;
  border: 1px solid #23365326;
  border-radius: 8px;
  padding: 6px;
  background: #ffffff91;
  font: inherit;
}
header input {
  font-weight: bold;
}
.draft {
  min-height: 144px;
  padding: 12px;
  resize: none;
}
.creative .draft {
  flex: 1 1 auto;
}
article button {
  font-size: 12px;
  font-weight: 600;
  background: #ffffff88;
  color: #264b64;
  border: 1px solid #25496348;
  padding: 6px 9px;
}
article button:hover,
.port[aria-pressed='true'] {
  background: #193d59;
  color: white;
}
.creative button {
  color: #993b27;
}
.creative button:hover {
  background: #ffcfbe;
}
:focus-visible {
  outline: 3px solid #1684bf;
  outline-offset: 1px;
}
@media (max-width: 879px), (max-height: 579px) {
  .tools {
    padding: 6px 10px;
  }
  .legend {
    display: none;
  }
  .strip {
    gap: 5px;
  }
  .tools button,
  .tools select,
  article button {
    min-height: 36px;
    padding: 5px 8px;
  }
  .tools select {
    max-width: 130px;
  }
  header {
    padding: 10px;
    gap: 5px;
    flex-wrap: wrap;
  }
  header input,
  .draft {
    font-size: 16px;
  }
  h2 {
    font-size: 15px;
  }
  header span {
    padding: 3px 6px;
  }
}
</style>
