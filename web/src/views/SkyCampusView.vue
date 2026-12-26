<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { places, locate, lights, type Light } from '@/world/places'
import { getAccessToken } from '@/services/http'
import { askAgent, extractJson } from '@/services/agent'
import { hasCareWords } from '@/services/traceParser'
import ArrivalFilm from '@/components/public/ArrivalFilm.vue'
const route = useRoute(),
  router = useRouter()
const canvas = ref<HTMLCanvasElement>(),
  stage = ref<HTMLElement>()
const index = computed(() => places.findIndex((p) => p.name === route.query.stop))
const place = computed(() => places[index.value])
const mode = ref<Light>('黄昏'),
  paused = ref(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
const state = ref<'loading' | 'ready' | 'flat'>('loading'),
  points = ref<number[][]>([])
const query = ref(''),
  tip = ref(''),
  pending = ref(false),
  care = ref(false)
let world: ReturnType<typeof import('@/world/renderer').mountWorld> | undefined,
  version = 0,
  closed = false
function flat() {
  state.value = 'flat'
  world?.dispose()
  world = undefined
  points.value = []
}
async function start() {
  if (!canvas.value || !window.WebGL2RenderingContext || !window.ResizeObserver) {
    flat()
    return
  }
  try {
    const { mountWorld } = await import('@/world/renderer')
    if (closed || !canvas.value || state.value === 'flat') return
    world = mountWorld(
      canvas.value,
      (pts) => {
        if (pts.length !== points.value.length || pts.some((p, i) => p.some((v, k) => v !== points.value[i]?.[k])))
          points.value = pts
      },
      go
    )
    state.value = 'ready'
    world.setLight(mode.value)
    world.pause(paused.value)
    world.visit(index.value)
  } catch {
    flat()
  }
}
const arrival = ref(false)
onMounted(() => {
  if (!paused.value && index.value < 0 && typeof window.matchMedia === 'function') {
    try {
      arrival.value = !sessionStorage.getItem('xy:arrival')
      sessionStorage.setItem('xy:arrival', '1')
    } catch {
      /* no storage: skip intro */
    }
  }
  void start()
})
onBeforeUnmount(() => {
  closed = true
  version++
  world?.dispose()
})
function cancel() {
  version++
  pending.value = false
  world?.thinking(false)
}
function destination(url: string) {
  const target = router.resolve(url)
  return { path: target.path, query: { ...target.query, fromIsland: place.value?.name } }
}
function go(i: number) {
  cancel()
  tip.value = ''
  care.value = false
  void router.replace({ path: '/sky', query: { stop: places[i]?.name } })
}
watch(index, async (i) => {
  cancel()
  world?.visit(i)
  await nextTick()
  stage.value?.focus({ preventScroll: true })
})
watch(mode, (m) => world?.setLight(m))
watch(paused, (p) => world?.pause(p))
watch(query, () => {
  cancel()
  tip.value = ''
  care.value = false
})
async function guide(online = false) {
  const text = query.value.trim()
  if (!text || pending.value) return
  care.value = hasCareWords(text)
  if (care.value) {
    tip.value = '如果你正面临危险，请立即联系当地急救服务或身边可信任的人。'
    return
  }
  if (!online) {
    const i = locate(text)
    if (i < 0) tip.value = '没找到合适的站点。试试「想画海报」「找实习」或「想休息」。'
    else go(i)
    return
  }
  const owner = getAccessToken()
  if (!owner) return
  const id = ++version
  pending.value = true
  world?.thinking(true)
  try {
    const reply = await askAgent(
      `你是校园导航员屿鲸。仅从下列目的地中选择最符合需求的一处，只输出 JSON {"name":"地点全名"}，不使用工具。地点：${JSON.stringify(places.map((p) => [p.name, p.clue]))}。需求：${JSON.stringify(text)}`,
      { timeoutMs: 18000 }
    )
    if (closed || id !== version || owner !== getAccessToken()) return
    if (reply.flags.includes('crisis_intercepted')) {
      care.value = true
      tip.value = '请优先寻求身边可信任的人或专业人员支持。'
      return
    }
    const name = (extractJson(reply.reply) as { name?: unknown } | null)?.name
    const dest = places.findIndex((p) => p.name === name)
    if (dest < 0 || reply.flags.length || reply.toolCalls.length) throw Error()
    go(dest)
  } catch {
    if (id === version) tip.value = 'AI 暂时无法指路，仍可用本机搜索或下方站点。'
  } finally {
    if (id === version) cancel()
  }
}
</script>
<template>
  <main class="campus3d" :data-time="mode" @keydown.esc="go(-1)">
    <ArrivalFilm v-if="arrival" @done="arrival = false" />
    <header>
      <RouterLink to="/">← 夜行线</RouterLink>
      <div class="clock"><RouterLink to="/room">我的宿舍</RouterLink><RouterLink to="/desk">创作桌面</RouterLink></div>
      <div class="clock">
        <button v-for="m in lights" :key="m" :aria-pressed="m === mode" @click="mode = m">{{ m }}</button>
      </div>
      <button v-if="state !== 'flat'" @click="paused = !paused">{{ paused ? '播放' : '暂停' }}动效</button>
    </header>
    <section class="window" ref="stage" tabindex="-1" aria-label="漂浮校园场景">
      <div class="sun"></div>
      <div class="stars" v-if="mode === '星夜'"></div>
      <div class="heading">
        <small>XY / SKY CAMPUS　{{ place ? '0' + (index + 1) : '07 ISLANDS' }}</small>
        <h1>{{ place?.name ?? '云上校园' }}</h1>
        <button v-if="place" @click="go(-1)">← 返回群岛</button>
      </div>
      <canvas v-show="state !== 'flat'" ref="canvas" @webglcontextlost.prevent="flat" aria-hidden="true" />
      <div v-if="state === 'flat'" class="fallback">
        <img :src="'/island.webp'" alt="海岛平面导览" />
        <p>轻量地图 · 使用下方站点继续探索</p>
      </div>
      <div v-if="state === 'loading'" class="loading">正在搭建岛屿… <button @click="flat">切换轻量版</button></div>
      <template v-if="state === 'ready'">
        <template v-if="place"
          ><RouterLink
            v-for="(p, i) in points"
            :key="i"
            class="pin"
            :style="{ left: p[0] + '%', top: p[1] + '%' }"
            :to="destination(place.objects[i]?.[2] ?? '/sky')"
            >{{ place.objects[i]?.[0] }} ↗</RouterLink
          ></template
        >
        <template v-else
          ><button
            v-for="(p, i) in points"
            :key="i"
            class="pin"
            :style="{ left: p[0] + '%', top: p[1] + '%' }"
            @click="go(i)"
          >
            {{ places[i]?.name }}
          </button></template
        >
        <div class="orbit">
          <button aria-label="左转" @click="world?.turn(-0.18)">↶</button
          ><button aria-label="右转" @click="world?.turn(0.18)">↷</button><button @click="flat">轻量版</button>
        </div>
      </template>
    </section>
    <div class="dock">
      <div class="guide">
        <div>
          <strong>屿鲸　/　{{ place ? '到站啦' : '校园向导' }}</strong>
          <p>{{ place?.clue ?? '选择浮岛，或输入你想做的事。' }}</p>
        </div>
        <div v-if="place" class="actions">
          <RouterLink v-for="o in place.objects" :key="o[0]" :to="destination(o[2])">{{ o[1] }} ↗</RouterLink>
        </div>
        <form v-else @submit.prevent="guide(false)">
          <input v-model="query" maxlength="100" placeholder="例如：我想办一场放映夜" aria-label="想去哪里" /><button
            :disabled="!query.trim()"
          >
            查找地点</button
          ><button type="button" v-if="getAccessToken()" :disabled="pending || !query.trim()" @click="guide(true)">
            {{ pending ? '思考中…' : '请 AI 推荐' }}
          </button>
        </form>
      </div>
      <small v-if="!place && getAccessToken()">仅点击「请 AI 推荐」才会上传本次输入，请勿填写私人信息。</small>
      <p v-if="tip" role="status">{{ tip }} <RouterLink v-if="care" to="/resources">查看支持资源 →</RouterLink></p>
      <nav aria-label="群岛站点">
        <button v-for="(s, i) in places" :key="s.name" :aria-pressed="index === i" @click="go(i)">
          <b :style="{ color: s.color }">0{{ i + 1 }}</b
          >{{ s.name }}
        </button>
      </nav>
    </div>
  </main>
</template>
<style scoped>
.campus3d {
  background: #101c35;
  color: #fff3dc;
  min-height: 100svh;
  font: 15px/1.5 system-ui;
  --sky: linear-gradient(#44477a, #ed9383 60%, #f8be86 72%, #b98492);
  --disc: #ffedb0;
}
.campus3d[data-time='晨光'] {
  --sky: linear-gradient(#488cb7, #aadee6 64%, #fff1c9);
  --disc: #fff9d8;
}
.campus3d[data-time='星夜'] {
  --sky: linear-gradient(#081637, #283967 65%, #696295);
  --disc: #b4edff;
}
.campus3d :is(button, a) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  cursor: pointer;
  border: none;
  border-radius: 10px;
  padding: 6px 13px;
  text-decoration: none;
  background: #233451;
  color: inherit;
  font: inherit;
}
.campus3d :is(button, a):hover,
.campus3d [aria-pressed='true'] {
  background: #ffb783;
  color: #18213a;
}
.campus3d :focus-visible {
  outline: 3px solid #5aecca;
  outline-offset: 2px;
}
header,
.guide,
form,
.actions,
.orbit,
.clock,
nav {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
header,
.guide {
  justify-content: space-between;
}
header {
  padding: 10px 4%;
}
.window {
  height: clamp(460px, calc(100svh - 258px), 900px);
  overflow: hidden;
  position: relative;
  background: var(--sky);
}
.window:focus {
  outline: none;
}
.sun {
  position: absolute;
  right: 9%;
  top: 8%;
  width: clamp(70px, 10vw, 150px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--disc);
  box-shadow: 0 0 90px var(--disc);
}
.stars {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(#fff9 1px, transparent 1.5px) 0 0/73px 101px,
    radial-gradient(#fff8 1px, transparent 1.5px) 10px 30px/123px 83px;
}
.heading,
.orbit {
  position: absolute;
  z-index: 1;
}
.heading {
  top: 5%;
  left: 4%;
  text-shadow: 0 2px 8px #14234299;
  pointer-events: none;
}
.heading button {
  pointer-events: auto;
}
.heading h1 {
  font-size: clamp(25px, 3vw, 52px);
  color: white;
  line-height: 1.2;
  margin: 6px 0 10px;
  letter-spacing: -0.04em;
}
.heading small {
  letter-spacing: 0.18em;
}
.orbit {
  right: 3%;
  bottom: 3%;
}
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.campus3d .pin {
  position: absolute;
  transform: translate(-50%, -90%);
  background: #fff5db;
  color: #171f3b;
  box-shadow: 0 4px 20px #12235144;
  border-radius: 24px;
  font-weight: 700;
  white-space: nowrap;
  min-height: 34px;
  font-size: 13px;
  z-index: 2;
}
.fallback,
.loading {
  position: absolute;
  inset: 0;
  display: grid;
  justify-items: center;
  align-content: center;
  color: #132041;
}
.loading {
  color: white;
}
.fallback img {
  width: min(65%, 390px);
}
.fallback p {
  background: #ffefd4;
  padding: 8px 16px;
  border-radius: 20px;
}
.dock {
  padding: 18px 4% 24px;
  max-width: 1600px;
  margin: auto;
}
.dock strong {
  color: #8de4cf;
}
.dock p {
  margin: 4px 0;
  color: inherit;
}
.dock nav {
  border-top: 1px solid #ffffff22;
  margin-top: 12px;
  padding-top: 12px;
  justify-content: space-between;
}
.dock nav b {
  margin-right: 7px;
  font: 12px monospace;
}
.dock nav button[aria-pressed='true'] b {
  color: #101c35 !important;
}
.actions a:first-child,
form button:first-of-type {
  background: #ffbd89;
  color: #131f35;
}
input {
  font: inherit;
  border: none;
  background: #fff6de;
  color: #132041;
  padding: 10px 14px;
  border-radius: 10px;
  min-width: 0;
  width: 215px;
}
button:disabled {
  opacity: 0.65;
}
.dock small {
  display: block;
  color: #d7dfee;
  margin-top: 6px;
}
@media (max-width: 900px) {
  .window {
    height: clamp(360px, 54svh, 560px);
  }
  .campus3d .pin {
    font-size: 11px;
    padding: 4px 6px;
    min-height: 29px;
  }
  .guide {
    gap: 12px;
  }
  .dock nav {
    justify-content: start;
  }
  .campus3d :is(button, a) {
    font-size: 13px;
    padding: 6px 9px;
  }
  .clock {
    gap: 2px;
  }
  .heading {
    top: 12px;
  }
  .heading small {
    font-size: 10px;
  }
  form {
    width: 100%;
  }
  input {
    flex: 1;
    min-width: 130px;
  }
  .dock nav button {
    flex: 1 0 110px;
  }
}
@media (max-width: 520px) {
  .window {
    height: 390px;
  }
  .campus3d .pin {
    font-size: 10px;
    padding: 3px 5px;
    min-height: 27px;
  }
  .heading h1 {
    font-size: 24px;
  }
  .campus3d header :is(button, a) {
    padding: 6px;
    font-size: 12px;
  }
  header {
    gap: 3px;
    padding: 8px 2%;
  }
  .dock {
    padding: 12px 4% 26px;
  }
  .dock nav button {
    flex: 1 0 90px;
    padding: 4px;
    font-size: 12px;
  }
  .dock nav b {
    display: none;
  }
  .guide p {
    font-size: 14px;
  }
  .heading button {
    min-height: 30px;
  }
}
</style>
