<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import type { mountIsland } from './island'
const canvas = ref<HTMLCanvasElement>()
const ready = ref(false)
const points = ref([
  [34, 39],
  [62, 12],
  [53, 84],
])
const pins = [
  ['活动沙盘', '/experience'],
  ['心理资源', '/resources'],
  ['我的轨迹', '/trace'],
]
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
let blend = 0
let moving = 0
function visit(i: number) {
  cancelAnimationFrame(moving)
  stop()
  focus.value = i
  const start = performance.now()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function tick(now: number) {
    const t = reduced || i < 0 ? 1 : Math.min(1, (now - start) / 460)
    blend = i < 0 ? 0 : t * t * (3 - 2 * t)
    paint()
    if (t < 1) moving = requestAnimationFrame(tick)
  }
  tick(start)
}
let stage: ReturnType<typeof mountIsland> | undefined,
  observer: ResizeObserver | undefined,
  disposed = false,
  frame = 0,
  angle = -0.28
let pointer: number | undefined,
  start = 0
function paint() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => stage?.draw(angle, focus.value, blend))
}
function rotate(delta: number) {
  angle = Math.max(-1.15, Math.min(0.86, angle + delta))
  paint()
}
function down(e: PointerEvent) {
  if (pointer !== undefined || focus.value >= 0) return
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
  ready.value = false
}
onMounted(async () => {
  if (!window.WebGL2RenderingContext || !canvas.value) return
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
  <div class="island-stage" :class="{ touring: focus >= 0 }" @keydown.esc="visit(-1)">
    <div class="tour-nav" aria-label="海岛导览">
      <button v-for="(s, i) in stops" :key="s.name" :aria-pressed="focus === i" @click="visit(focus === i ? -1 : i)">
        {{ s.name }}
      </button>
    </div>
    <img v-if="!ready" class="still" alt="林间小屋、灯塔和码头" :src="'/island.webp'" />
    <canvas
      ref="canvas"
      :class="{ ready }"
      aria-label="心屿立体地图，可左右拖动"
      @pointerdown="down"
      @pointermove="drag"
      @lostpointercapture="stop"
      @pointercancel="stop"
      @webglcontextlost="lost"
      @webglcontextrestored="paint"
    />
    <RouterLink
      v-for="(pin, i) in pins"
      v-show="focus < 0"
      :key="i"
      :to="pin[1]!"
      :style="{ left: points[i]?.[0] + '%', top: points[i]?.[1] + '%' }"
      class="island-pin"
      :class="'pin' + i"
      ><span>{{ pin[0] }} ↗</span></RouterLink
    >
    <div v-if="stops[focus]" class="stop-card" aria-live="polite">
      <button @click="visit(-1)">返回全岛</button>
      <strong>{{ stops[focus]?.name }}</strong>
      <p>{{ stops[focus]?.detail }}</p>
      <RouterLink :to="stops[focus]!.url">{{ stops[focus]?.action }} →</RouterLink>
    </div>
    <div v-else-if="ready" class="orbit-controls">
      <button aria-label="向左旋转" @click="rotate(-0.32)">↶</button>
      <button aria-label="恢复初始视角" @click="rotate(-0.28 - angle)">复位</button>
      <button aria-label="向右旋转" @click="rotate(0.32)">↷</button>
    </div>
  </div>
</template>
<style scoped>
.tour-nav,
.stop-card {
  position: absolute;
  z-index: 2;
  background: #fffffff5;
  color: #123d49;
  box-shadow: 0 8px 22px #123d491f;
}
.tour-nav {
  top: 0;
  left: 0;
  display: flex;
  border-radius: 22px;
  padding: 3px;
  transform: translateY(-80%);
}
.tour-nav button,
.stop-card button {
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  border: none;
  border-radius: 20px;
  background: transparent;
  color: inherit;
  min-height: 36px;
  padding: 0 10px;
}
.tour-nav button[aria-pressed='true'],
.tour-nav button:hover {
  color: white;
  background: #105c60;
}
.stop-card {
  bottom: 0;
  left: 4%;
  right: 4%;
  padding: 12px 16px;
  border-radius: 18px;
  font-size: 14px;
}
.stop-card button {
  float: right;
  background: #e4f5ee;
}
.stop-card p {
  margin: 4px 0;
  font-size: 13px;
}
.stop-card a {
  font-weight: bold;
  color: #00625c;
}
.touring canvas {
  cursor: default;
}
@media (max-width: 820px) {
  .tour-nav {
    left: 50%;
    top: auto;
    bottom: -49px;
    transform: translateX(-50%);
    white-space: nowrap;
  }
  .orbit-controls {
    bottom: 0 !important;
    right: 0 !important;
    transform: none !important;
  }
  .orbit-controls button {
    width: 32px !important;
    height: 32px !important;
  }
  .stop-card {
    bottom: 0;
    left: 0;
    right: 0;
  }
}

.island-stage {
  position: relative;
  aspect-ratio: 1.22;
  isolation: isolate;
  user-select: none;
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
canvas {
  opacity: 0;
  touch-action: pan-y;
  cursor: grab;
}
canvas:active {
  cursor: grabbing;
}
canvas.ready {
  opacity: 1;
}
.island-pin {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: translate(-50%, -100%);
  font-size: 13px;
  min-height: 44px;
  font-weight: 600;
  color: #123d49;
  white-space: nowrap;
}
.island-pin span,
.orbit-controls {
  border: 1px solid #ffffffde;
  border-radius: 99px;
  background: #ffffffed;
  box-shadow: 0 8px 30px #1d667c20;
  backdrop-filter: blur(12px);
}
.island-pin span {
  padding: 7px 14px;
  transition: transform 0.2s;
}
.island-pin:hover span {
  transform: translateY(-3px);
  background: white;
}
.island-pin::after {
  content: '';
  position: absolute;
  bottom: -6px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 0 4px #ffffff70;
}
.pin0 {
  transform: translate(-93%, -100%);
}
.pin2 {
  transform: translate(-50%, 12%);
}
.pin2::after {
  bottom: auto;
  top: -6px;
}
.orbit-controls {
  position: absolute;
  bottom: 0;
  right: 2%;
  display: flex;
  align-items: center;
}
.orbit-controls button {
  width: 44px;
  height: 44px;
  border-radius: 40px;
  border: 0;
  background: transparent;
  color: #15536a;
  font-size: 22px;
  cursor: pointer;
}
.orbit-controls button:nth-child(2) {
  font-size: 12px;
}
.orbit-controls button:hover {
  background: #e2f7fb;
}
@media (max-width: 820px) {
  .orbit-controls {
    bottom: -49px;
    right: 50%;
    transform: translateX(50%);
  }
  .island-pin span {
    font-size: 12px;
    padding: 6px 10px;
  }
  .pin0 {
    transform: translate(-66%, -100%);
  }
  .pin1 {
    transform: translate(-52%, -78%);
  }
}
</style>
