<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch, nextTick } from 'vue'
import type { mountIsland } from './island'
const props = defineProps<{ night: boolean; paused: boolean }>()
const canvas = ref<HTMLCanvasElement>()
const ready = ref(false)
const stillPoints = [
  [34, 39],
  [62, 12],
  [53, 84],
  [62, 25],
]
const points = ref(stillPoints)
const pins = [
  ['活动沙盘', '/experience'],
  ['心理资源', '/resources'],
  ['我的轨迹', '/trace'],
] as const
const stops = [
  {
    name: '林间小屋',
    detail: '走进校园情景剧场，试两种不同的回应。',
    url: '/experience?visit=theatre',
    action: '进入剧场',
  },
  { name: '海岸灯塔', detail: '需要支持时，先找到一个可以联系的人。', url: '/resources', action: '查看支持资源' },
  { name: '回声码头', detail: '沿着时间线，回看自己留下的活动记录。', url: '/trace', action: '查看成长航线' },
]
const focus = ref(-1)
const nav = ref<HTMLElement>()
let blend = 0,
  moving = 0,
  frame = 0,
  angle = -0.28
let stage: ReturnType<typeof mountIsland> | undefined
let observer: ResizeObserver | undefined
let disposed = false,
  contextLost = false
let pointer: number | undefined,
  start = 0
function paint() {
  if (!stage || contextLost || disposed || frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    if (!contextLost) stage?.draw(angle, focus.value, blend, props.night)
  })
}
watch(() => props.night, paint)
function visit(i: number) {
  cancelAnimationFrame(moving)
  stop()
  focus.value = i
  const time = performance.now()
  function tick(now: number) {
    const t = props.paused || !ready.value || i < 0 ? 1 : Math.min(1, Math.max(0, (now - time) / 460))
    blend = i < 0 ? 0 : t * t * (3 - 2 * t)
    paint()
    if (t < 1) moving = requestAnimationFrame(tick)
  }
  tick(time)
}
function back() {
  const index = focus.value
  if (index < 0) return
  visit(-1)
  nextTick(() => nav.value?.querySelectorAll('button')[index]?.focus({ preventScroll: true }))
}
function rotate(delta: number) {
  angle = Math.max(-1.15, Math.min(0.86, angle + delta))
  paint()
}
function down(e: PointerEvent) {
  if (!ready.value || pointer !== undefined || focus.value >= 0 || e.button !== 0) return
  pointer = e.pointerId
  start = e.clientX
  canvas.value?.setPointerCapture(pointer)
}
function drag(e: PointerEvent) {
  if (pointer !== e.pointerId) return
  rotate((e.clientX - start) * 0.006)
  start = e.clientX
}
function stop() {
  pointer = undefined
}
function lost() {
  contextLost = true
  ready.value = false
  points.value = stillPoints
  stop()
}
function restore() {
  contextLost = false
  paint()
}
onMounted(async () => {
  if (!window.WebGL2RenderingContext || !canvas.value || !window.ResizeObserver) return
  try {
    const { mountIsland } = await import('./island')
    if (disposed || !canvas.value) return
    stage = mountIsland(canvas.value, (p) => {
      points.value = p
      ready.value = true
    })
    observer = new ResizeObserver(paint)
    observer.observe(canvas.value)
    paint()
  } catch {
    lost()
  }
})
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(moving)
  cancelAnimationFrame(frame)
  observer?.disconnect()
  stage?.dispose()
})
</script>
<template>
  <div
    class="island-stage"
    role="group"
    aria-label="心屿互动地图"
    :class="{ touring: focus >= 0, night, paused }"
    @keydown.esc="back"
  >
    <div class="viewport">
      <div class="orbit" aria-hidden="true"></div>
      <img v-if="!ready" class="still" alt="林间小屋、灯塔和码头静态地图" :src="'/island.webp'" />
      <canvas
        ref="canvas"
        :class="{ ready }"
        :aria-hidden="!ready"
        :tabindex="ready && focus < 0 ? 0 : -1"
        role="img"
        aria-label="心屿立体地图，可左右拖动，或按左右方向键旋转、Home 键复位"
        @keydown.left.prevent="rotate(-0.32)"
        @keydown.right.prevent="rotate(0.32)"
        @keydown.home.prevent="rotate(-0.28 - angle)"
        @pointerdown="down"
        @pointermove="drag"
        @lostpointercapture="stop"
        @pointercancel="stop"
        @webglcontextlost.prevent="lost"
        @webglcontextrestored="restore"
      />
      <div
        v-if="night && (ready || focus < 0)"
        aria-hidden="true"
        class="beacon"
        :style="{ left: points[3]?.[0] + '%', top: points[3]?.[1] + '%' }"
      ></div>
      <RouterLink
        v-for="(pin, i) in pins"
        v-show="focus < 0"
        :key="pin[0]"
        :to="pin[1]"
        :style="{
          left: `clamp(54px, ${points[i]?.[0]}%, 100% - 54px)`,
          top: `clamp(45px, ${points[i]?.[1]}%, 100% - 34px)`,
        }"
        class="island-pin"
        :class="'pin' + i"
        ><span>{{ pin[0] }} ↗</span></RouterLink
      >
      <div v-if="ready && focus < 0" class="orbit-controls">
        <button aria-label="向左旋转" @click="rotate(-0.32)">↶</button>
        <button aria-label="恢复初始视角" @click="rotate(-0.28 - angle)">复位</button>
        <button aria-label="向右旋转" @click="rotate(0.32)">↷</button>
      </div>
    </div>
    <div ref="nav" class="tour-nav" role="group" aria-label="海岛导览">
      <button v-for="(s, i) in stops" :key="s.name" :aria-pressed="focus === i" @click="visit(focus === i ? -1 : i)">
        <span>0{{ i + 1 }}</span
        >{{ s.name }}
      </button>
    </div>
    <div aria-live="polite">
      <div v-if="stops[focus]" class="stop-card">
        <button @click="back">返回全岛</button>
        <strong>{{ stops[focus]?.name }}</strong>
        <p>{{ stops[focus]?.detail }}</p>
        <RouterLink :to="stops[focus]!.url">{{ stops[focus]?.action }} →</RouterLink>
      </div>
    </div>
  </div>
</template>
<style scoped>
.island-stage {
  position: relative;
  isolation: isolate;
  user-select: none;
  --glass: #fffffff2;
  --ink: #133f49;
  --accent: #12645e;
  --line: #ffffffdb;
  --chosen: #105c60;
  --contrast: white;
}
.night {
  --glass: #102e49f5;
  --ink: #edfaff;
  --accent: #91f4de;
  --line: #97e1ff55;
  --chosen: #a2efdf;
  --contrast: #10394a;
}
.viewport {
  position: relative;
  aspect-ratio: 1.28;
}
.orbit {
  position: absolute;
  inset: 40% 1% 9%;
  border: 1px dashed #ffffffb0;
  border-radius: 50%;
  box-shadow: 0 0 0 15px #ffffff17;
  transform: rotate(-6deg);
  pointer-events: none;
}
canvas,
.still {
  display: block;
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  object-fit: contain;
  filter: drop-shadow(8px 22px 13px #106a8940);
}
.night .still {
  filter: brightness(0.75) hue-rotate(16deg) drop-shadow(0 12px 16px #0004);
}
canvas {
  opacity: 0;
  touch-action: pan-y;
  pointer-events: none;
  border-radius: 24px;
}
canvas.ready {
  opacity: 1;
  cursor: grab;
  pointer-events: auto;
}
canvas.ready:active {
  cursor: grabbing;
}
.touring canvas {
  cursor: default;
}
.beacon {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 5%;
  aspect-ratio: 1;
  border-radius: 50%;
  box-shadow: 0 0 28px 8px #ffb331ba;
  background: #ffdf7b6b;
  pointer-events: none;
}
.beacon:after {
  content: '';
  position: absolute;
  inset: -10%;
  border-radius: 50%;
  border: 1px solid #fff0b9;
  animation: light 3s ease-out infinite;
}
@keyframes light {
  to {
    transform: scale(2.9);
    opacity: 0;
  }
}
.paused .beacon:after,
.touring .orbit {
  display: none;
}
.island-pin,
.tour-nav,
.orbit-controls,
.stop-card {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  border: 1px solid var(--line);
  border-radius: 99px;
  background: var(--glass);
  box-shadow: 0 8px 28px #06334924;
  backdrop-filter: blur(10px);
}
.island-pin {
  min-height: 40px;
  padding: 0 13px;
  white-space: nowrap;
  transform: translate(-50%, -100%);
}
.island-pin::after {
  content: '';
  position: absolute;
  bottom: -7px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--chosen);
  box-shadow: 0 0 0 4px var(--glass);
}
.pin2 {
  transform: translate(-50%, 0);
}
.pin2::after {
  bottom: auto;
  top: -7px;
}
.orbit-controls {
  bottom: 0;
  right: 1%;
}
button {
  font: inherit;
  cursor: pointer;
  border: none;
  border-radius: 32px;
  background: transparent;
  color: inherit;
  min-height: 42px;
  padding: 0 11px;
}
.orbit-controls button {
  width: 42px;
  padding: 0;
  font-size: 22px;
}
.orbit-controls button:nth-child(2) {
  font-size: 12px;
}
.tour-nav {
  position: relative;
  margin: 12px auto 0;
  width: fit-content;
  max-width: 100%;
  padding: 3px;
  gap: 2px;
  white-space: nowrap;
}
.tour-nav span {
  margin-right: 6px;
  color: var(--accent);
  font: 12px monospace;
}
.tour-nav button[aria-pressed='true'],
button:hover,
.island-pin:hover {
  color: var(--contrast);
  background: var(--chosen);
}
.tour-nav button:is([aria-pressed='true'], :hover) span {
  color: inherit;
}
.stop-card {
  display: block;
  bottom: 68px;
  left: 6%;
  right: 6%;
  padding: 15px 18px;
  border-radius: 20px;
  font-size: 15px;
  font-weight: 400;
}
.stop-card button {
  float: right;
  background: var(--chosen);
  color: var(--contrast);
  font-size: 13px;
}
.stop-card p {
  margin: 7px 0;
  color: var(--ink);
  font-size: 13px;
  line-height: 1.6;
}
.stop-card a {
  font-weight: bold;
  color: var(--accent);
  display: inline-block;
  line-height: 2;
}
:is(button, a, canvas):focus-visible {
  outline: 3px solid var(--chosen);
  outline-offset: 3px;
  box-shadow: 0 0 0 3px var(--glass);
}
@media (max-width: 1050px) {
  .island-pin {
    font-size: 12px;
    min-height: 36px;
    padding: 0 9px;
  }
  .orbit-controls button {
    width: 36px;
    min-height: 36px;
  }
}
@media (max-width: 820px) {
  .viewport {
    margin-bottom: 22px;
  }
  .orbit-controls {
    bottom: -14px;
  }
  .stop-card {
    left: 0;
    right: 0;
    bottom: 65px;
  }
  .tour-nav button {
    padding: 0 8px;
  }
}
@media (max-width: 480px) {
  .viewport {
    margin-bottom: 49px;
  }
  .orbit-controls {
    bottom: -45px;
    right: 50%;
    transform: translateX(50%);
  }
  .tour-nav {
    width: 100%;
    justify-content: space-evenly;
  }
  .tour-nav button {
    flex: 1;
    font-size: 12px;
    padding: 0 4px;
  }
  .tour-nav span {
    margin-right: 3px;
    font-size: 10px;
  }
  .stop-card {
    padding: 10px 13px;
  }
  .stop-card p {
    margin: 4px 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .beacon:after {
    animation: none;
  }
}
</style>
