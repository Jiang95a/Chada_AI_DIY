<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useProjectStore } from '@/stores/projects'
import { useAuthStore } from '@/stores/auth'
import OrganizerBenchmark from '@/components/studio/OrganizerBenchmark.vue'
import Icon from '@/components/ui/Icon.vue'
import { useSouvenirs } from '@/services/souvenirs'
import { listBoards, deleteBoard, type BoardRecord } from '@/services/studioVault'
const files = ref<BoardRecord[]>([])
const diskError = ref('')
function reload() {
  diskError.value = ''
  files.value = []
  try {
    files.value = listBoards(auth.user?.id ?? '')
  } catch {
    diskError.value = '本机目录不可用，请检查浏览器存储。'
  }
}
function discard(file: BoardRecord) {
  if (!auth.user?.id || !window.confirm(`删除本机画布「${file.name}」？已创建的活动项目不受影响。`)) return
  try {
    deleteBoard(auth.user.id, file)
    reload()
  } catch {
    diskError.value = '目录已更新，请重新读取后再试。'
  }
}
const auth = useAuthStore(),
  projects = useProjectStore(),
  { items } = useSouvenirs()
const apps = [
  { name: '创作启动台', icon: 'spark', x: 12, y: 8 },
  { name: '项目文件夹', icon: 'layers', x: 26, y: 16 },
  { name: '数据观测站', icon: 'chart', x: 38, y: 11 },
  { name: '素材与票根', icon: 'image', x: 49, y: 23 },
]
const windows = ref(apps.map((a, i) => ({ ...a, id: i, z: i === 0 ? 5 : i, shown: i === 0, max: false })))
let top = 5
const area = ref<HTMLElement>()
const query = ref('')
const signedIn = computed(() => !!auth.user?.id)
const visible = computed(() => windows.value.filter((w) => w.shown))
const active = computed(() => [...visible.value].sort((a, b) => b.z - a.z)[0]?.id)
const published = computed(() => projects.projects.filter((p) => p.status === 'published'))
const results = computed(() =>
  projects.projects.filter((p) => p.document.title.toLowerCase().includes(query.value.trim().toLowerCase()))
)
const shortcuts = [
  ['AI 创作画布', '/canvas', '从需求到报名页', '01'],
  ['活动模板', '/templates', '按活动类型选模板', '02'],
  ['印刷工坊', '/print', '做一张可下载的海报', '03'],
  ['报名沙盘', '/experience', '模拟四种报名方式', '04'],
] as const
function show(i: number) {
  const w = windows.value[i]!
  w.shown = true
  w.z = ++top
}
function toggle(i: number) {
  if (active.value === i) windows.value[i]!.shown = false
  else show(i)
}
let drag: { id: number; x: number; y: number; pointer: number; box: HTMLElement } | undefined
function down(e: PointerEvent, id: number) {
  if (
    e.button !== 0 ||
    (e.target as HTMLElement).closest('button') ||
    windows.value[id]!.max ||
    window.innerWidth <= 850
  )
    return
  const el = e.currentTarget as HTMLElement,
    box = el.parentElement!
  const r = box.getBoundingClientRect()
  drag = { id, x: e.clientX - r.left, y: e.clientY - r.top, pointer: e.pointerId, box }
  el.setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!drag || !area.value || drag.pointer !== e.pointerId) return
  const rect = area.value.getBoundingClientRect(),
    w = windows.value[drag.id]!
  w.x = (Math.max(0, Math.min(rect.width - drag.box.offsetWidth, e.clientX - rect.left - drag.x)) * 100) / rect.width
  w.y = (Math.max(0, Math.min(rect.height - drag.box.offsetHeight, e.clientY - rect.top - drag.y)) * 100) / rect.height
}
function stop() {
  drag = undefined
}
onBeforeUnmount(stop)
watch(
  () => auth.user?.id,
  (id) => {
    query.value = ''
    reload()
    if (id) void projects.loadProjects()
  },
  { immediate: true }
)
</script>
<template>
  <main class="os" @keydown.esc="active !== undefined && toggle(active)">
    <header>
      <RouterLink to="/">心屿同行　/　创造世界</RouterLink>
      <div>
        <RouterLink to="/sky">云上校园</RouterLink><RouterLink to="/room">我的宿舍</RouterLink
        ><RouterLink :to="signedIn ? '/projects' : '/login?redirect=/desk'">{{
          signedIn ? '运营台' : '登录'
        }}</RouterLink>
      </div>
    </header>
    <div class="desktop" ref="area">
      <svg class="art" viewBox="0 0 1400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <circle cx="1020" cy="300" r="223" fill="#ffac76" />
        <circle cx="1020" cy="300" r="262" stroke="#fff2cd" stroke-dasharray="3 14" fill="none" />
        <path v-for="i in 19" :key="i" :d="`M780 ${300 + i * 11}h480`" stroke="#9e5464" :stroke-width="i * 0.58" />
        <path d="M0 460 242 276 612 510 796 399 920 449 1192 345 1400 432V800H0Z" fill="#4e466d" />
        <path d="M0 618 334 422 750 632 1016 521 1290 553 1400 490V800H0Z" fill="#232b4c" />
        <path d="M0 270 1400 62M0 277 1400 69" stroke="#111f37" stroke-width="4" />
        <g transform="translate(1100 110)">
          <path d="M0 0V40" stroke="#14223d" stroke-width="8" />
          <rect x="-64" y="31" width="128" height="93" rx="19" fill="#ff765c" stroke="#15243d" stroke-width="6" />
          <path
            d="M-51 47h29v40h-29ZM-14 47h29v40h-29ZM23 47h29v40H23Z"
            fill="#ffe4b4"
            stroke="#17233c"
            stroke-width="4"
          />
        </g>
        <g fill="#101b34">
          <rect v-for="i in 54" :key="i" :x="i * 28 - 38" :y="570 + ((i * 79) % 149)" width="37" height="257" />
        </g>
      </svg>
      <div class="watermark" aria-hidden="true">XY / STUDIO<br />创作桌面</div>
      <div v-if="!visible.length" class="idle">从下方程序坞打开一个窗口</div>
      <section
        v-for="w in visible"
        :key="w.id"
        :class="{ front: active === w.id, max: w.max }"
        :aria-label="w.name"
        :style="{ left: `min(${w.x}%,100% - var(--wide))`, top: `min(${w.y}%,100% - var(--tall))`, zIndex: w.z }"
        @pointerdown="show(w.id)"
        @focusin="show(w.id)"
      >
        <div
          class="bar"
          @pointerdown="down($event, w.id)"
          @pointermove="move"
          @pointerup="stop"
          @lostpointercapture="stop"
          @pointercancel="stop"
        >
          <Icon :name="w.icon" :size="19" /><strong>{{ w.name }}</strong
          ><button :aria-label="'最小化' + w.name" @click="w.shown = false">−</button
          ><button class="expand" :aria-label="w.max ? '还原窗口' : '最大化窗口'" @click="w.max = !w.max">
            {{ w.max ? '❐' : '□' }}
          </button>
        </div>
        <div class="pane">
          <template v-if="w.id === 0"
            ><small>STUDIO　/　01</small>
            <h1>把想法变成一场活动。</h1>
            <p>从零策划一场活动，或直接选择工具。</p>
            <div class="launch">
              <RouterLink v-for="[name, url, note, num] in shortcuts" :key="url" :to="url"
                ><b>{{ num }}</b
                ><strong>{{ name }} ↗</strong><span>{{ note }}</span></RouterLink
              >
            </div>
            <RouterLink class="row" v-if="signedIn && files[0]" :to="{ path: '/canvas', query: { board: files[0].id } }"
              >继续编辑 · {{ files[0].name }} ↗</RouterLink
            >
            <p v-if="!signedIn">登录后可使用画布、模板和项目管理。印刷工坊和报名沙盘可直接体验。</p>
            <RouterLink class="link" to="/projects/new">新建活动 →</RouterLink></template
          >
          <template v-else-if="w.id === 3"
            ><small>COLLECTION　/　本机收藏</small>
            <h2>收藏夹</h2>
            <p>收藏的是入口与日期，不保留图片和回答。</p>
            <RouterLink v-for="item in items" :key="item.id" class="row" :to="item.url"
              >{{ item.title }}<small>{{ new Date(item.at).toLocaleDateString() }}</small></RouterLink
            >
            <p v-if="!items.length">去印刷工坊做张海报，点击「收进手账」。</p>
            <RouterLink class="link" to="/print">打开印刷工坊 ↗</RouterLink>　<RouterLink class="link" to="/journal"
              >翻开手账 ↗</RouterLink
            ></template
          >
          <template v-else-if="!signedIn"
            ><h2>登录后查看{{ w.name }}</h2>
            <p>这里不会展示其他人的项目或示例统计。</p>
            <RouterLink class="link" to="/login?redirect=/desk">登录我的工作区 →</RouterLink></template
          >
          <p v-else-if="projects.remoteLoading" role="status">正在读取项目…</p>
          <template v-else
            ><p v-if="projects.remoteError">
              云端不可用，以下为本机缓存或示例。<button @click="projects.loadProjects()">再试一次</button>
            </p>
            <template v-if="w.id === 1">
              <h2>本机画布 · {{ files.length }}</h2>
              <button @click="reload">刷新目录</button>
              <p v-if="diskError" role="alert">{{ diskError }}</p>
              <p v-else-if="!files.length">在画布编辑后，存档会出现在这里。</p>
              <div v-for="f in files" :key="f.id" class="row">
                <RouterLink :to="{ path: '/canvas', query: { board: f.id } }"
                  >{{ f.name }} ↗<small style="display: block">{{
                    new Date(f.at).toLocaleString('zh-CN')
                  }}</small></RouterLink
                ><button :aria-label="'删除本机画布 ' + f.name" @click="discard(f)">删除</button>
              </div>
              <h2>活动项目</h2>
              <input v-model="query" placeholder="按活动名称搜索" aria-label="搜索项目" /><RouterLink
                class="row"
                v-for="p in results"
                :key="p.id"
                :to="`/editor/${p.id}`"
                >{{ p.document.title }}<small>编辑 ↗</small></RouterLink
              >
              <p v-if="!results.length">没有匹配的活动。</p>
              <RouterLink class="link" to="/projects">管理全部项目 →</RouterLink></template
            >
            <template v-else
              ><OrganizerBenchmark v-if="published.length" :projects="published" :offline="!!projects.remoteError" />
              <p v-else>发布第一场活动后，就可以查看参与数据。</p>
              <RouterLink class="link" to="/published">查看参与总览 →</RouterLink></template
            ></template
          >
        </div>
      </section>
    </div>
    <nav aria-label="创作程序坞">
      <button
        v-for="w in windows"
        :key="w.id"
        :aria-pressed="active === w.id"
        :class="{ opened: w.shown }"
        @click="toggle(w.id)"
      >
        <Icon :name="w.icon" :size="20" />{{ w.name }}
      </button>
    </nav>
  </main>
</template>
<style scoped>
.os {
  height: 100vh;
  height: 100dvh;
  display: grid;
  grid-template-rows: auto 1fr auto;
  color: #fff2d8;
  background: #111d38;
  font: 15px/1.5 system-ui;
}
.os :is(a, button) {
  color: inherit;
  text-decoration: none;
  font: inherit;
  cursor: pointer;
}
button {
  border: none;
  background: none;
}
header,
header div,
.bar,
nav,
nav button,
.row {
  display: flex;
  align-items: center;
  gap: 12px;
}
header,
.row {
  justify-content: space-between;
}
header {
  padding: 15px 4%;
  flex-wrap: wrap;
}
header div {
  gap: 20px;
  font-size: 14px;
}
.desktop {
  position: relative;
  overflow: hidden;
  min-height: 0;
  background: linear-gradient(#1b2e55, #8d5977 54%, #ffad7a);
}
.art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.watermark,
.idle {
  position: absolute;
  font-size: clamp(20px, 3vw, 50px);
  font-weight: 900;
  line-height: 1.15;
  right: 5%;
  bottom: 8%;
  text-align: right;
}
.idle {
  top: 45%;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 20px;
}
section {
  --wide: min(610px, 88%);
  --tall: min(550px, 95%);
  position: absolute;
  width: var(--wide);
  height: var(--tall);
  border-radius: 19px;
  background: #fff8e7;
  color: #16243d;
  border: 2px solid #172441;
  box-shadow: 0 22px 55px #07133252;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
}
.max {
  inset: 2% !important;
  width: 96%;
  height: 96%;
}
.bar {
  background: #b8c2ca;
  padding: 4px 12px;
  touch-action: none;
  user-select: none;
  cursor: move;
}
.front .bar {
  background: #ffaf81;
}
.bar strong {
  flex: 1;
}
.bar button {
  width: 38px;
  height: 38px;
  font-size: 22px;
}
.bar button:hover {
  background: #fff4;
}
.pane {
  padding: clamp(18px, 3vw, 32px);
  overflow: auto;
  overscroll-behavior: contain;
}
.pane :is(h1, h2) {
  font-size: clamp(24px, 3vw, 34px);
  margin: 6px 0;
  color: inherit;
}
.pane p {
  font-size: 14px;
  margin: 10px 0 16px;
  color: #40516a;
}
.launch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.launch a {
  padding: 14px;
  background: #ffe6c7;
  border-radius: 12px;
  border: 1px solid #17254422;
  display: grid;
  gap: 3px;
}
.launch a:first-child {
  color: #fff3d9;
  background: #162949;
}
.launch a:hover {
  outline: 2px solid #e78255;
}
.launch b {
  font: 13px monospace;
}
.launch strong {
  font-size: 20px;
}
.launch span {
  font-size: 13px;
}
.pane .link {
  display: inline-block;
  padding: 9px 0;
  text-decoration: underline;
  font-weight: 650;
}
.row {
  border-bottom: 1px dashed #15264a55;
  padding: 14px 0;
  overflow-wrap: anywhere;
}
.row small {
  white-space: nowrap;
}
input {
  width: 100%;
  padding: 13px;
  border: 1px solid #b4ada0;
  border-radius: 12px;
}
nav {
  padding: 10px;
  justify-content: center;
  gap: 6px;
}
nav button {
  position: relative;
  padding: 12px;
  border-radius: 13px;
}
nav button[aria-pressed='true'] {
  color: #172743;
  background: #ffb58c;
}
.opened:after {
  content: '';
  position: absolute;
  bottom: 3px;
  left: 50%;
  width: 4px;
  height: 4px;
  background: currentColor;
  border-radius: 50%;
}
.os :is(button, a):focus-visible {
  outline: 3px solid #18a999;
  outline-offset: -2px;
}
@media (max-width: 850px) {
  section {
    inset: 3% !important;
    width: 94%;
    height: 94%;
  }
  section:not(.front),
  .expand {
    display: none;
  }
  nav button {
    flex-direction: column;
    gap: 5px;
    font-size: 12px;
    padding: 8px 3px 12px;
    flex: 1;
  }
  nav {
    padding: 7px 4px max(7px, env(safe-area-inset-bottom));
  }
  header {
    font-size: 13px;
    padding: 10px 4%;
    gap: 6px;
  }
  header div {
    font-size: 12px;
    gap: 12px;
  }
  .bar {
    cursor: auto;
  }
  .launch {
    gap: 7px;
  }
  .launch a {
    padding: 10px;
  }
  .launch span {
    font-size: 12px;
  }
}
</style>
