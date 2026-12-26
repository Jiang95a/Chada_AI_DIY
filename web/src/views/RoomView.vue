<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RoomStage from '@/components/room/RoomStage.vue'
import Icon from '@/components/ui/Icon.vue'
import { fabrics, kinds, parseDecor, timeline, snapshot, type Decor } from '@/components/room/memory'
import { useSouvenirs } from '@/services/souvenirs'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const { items } = useSouvenirs()
const history = computed(() => timeline(items.value))
const selected = ref<string>()
const island = ref<HTMLElement>()
const view = computed(() => snapshot(history.value, selected.value))
const date = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
function rewind(count: number) {
  selected.value = count < history.value.length ? history.value[count - 1]?.id : undefined
}
const storageKey = computed(() => `xy:room:v1:${auth.user?.id ? 'user:' + auth.user.id : 'guest'}`)
const decor = ref(parseDecor(null))
const temporary = ref(false)
watch(
  storageKey,
  (key) => {
    selected.value = undefined
    temporary.value = false
    try {
      decor.value = parseDecor(localStorage.getItem(key))
    } catch {
      decor.value = parseDecor(null)
      temporary.value = true
    }
  },
  { immediate: true, flush: 'sync' }
)
function decorate(change: Partial<Decor>) {
  decor.value = { ...decor.value, ...change }
  try {
    localStorage.setItem(storageKey.value, JSON.stringify(decor.value))
    temporary.value = false
  } catch {
    temporary.value = true
  }
}
</script>
<template>
  <main class="dorm">
    <header>
      <RouterLink to="/sky"><span aria-hidden="true">←</span> 云上校园</RouterLink>
      <span class="brand">心屿同行 <i>✦</i> 夜行线</span>
      <RouterLink to="/settings"><Icon name="sliders" /> 设置</RouterLink>
    </header>
    <div class="layout">
      <div class="home">
        <div class="title">
          <small>XY / MY ROOM</small>
          <h1>我的宿舍</h1>
        </div>
        <RoomStage
          :count="view.count"
          :decor="decor"
          @lamp="decorate({ lamp: !decor.lamp })"
          @island="island?.focus()"
        />
        <section class="decor" aria-label="个性化装饰">
          <h2><Icon name="palette" :size="19" /> 布置房间</h2>
          <div class="choices">
            <button
              v-for="(option, key) in fabrics"
              :key="key"
              :aria-pressed="decor.fabric === key"
              @click="decorate({ fabric: key })"
            >
              <span class="swatch" :style="{ background: option.color }"
                ><Icon v-if="decor.fabric === key" name="check" :size="14" :stroke-width="3" /></span
              >{{ option.name }}
            </button>
          </div>
          <button class="toggle" :aria-pressed="decor.whale" @click="decorate({ whale: !decor.whale })">
            屿鲸玩偶<span />
          </button>
        </section>
        <p v-if="temporary" role="status">本机无法保存，布置只在本次停留期间生效。</p>
      </div>
      <aside aria-label="个人空间">
        <section class="card pass">
          <div class="row">
            <h2><Icon name="card" :size="20" /> 个人证件</h2>
            <small>ISLAND PASS</small>
          </div>
          <div class="identity">
            <div class="portrait" aria-hidden="true">
              <svg viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="39" fill="#233e61" />
                <circle cx="52" cy="25" r="13" fill="#ffe2a0" />
                <path d="M4 51 Q26 28 44 45T76 48Q40 104 4 51" fill="#78aba8" />
                <path d="M7 55 Q22 48 39 56T72 54Q40 103 7 55" fill="#e98165" />
                <path d="M20 20v12m-6-6h12m4-12v6m-3-3h6" stroke="#fff1cc" stroke-width="2" />
              </svg>
            </div>
            <div>
              <strong>{{ auth.user?.displayName || '访客' }}</strong>
              <p>{{ auth.user ? '心屿同行 · 岛民' : '访客模式 · 本机票根' }}</p>
            </div>
          </div>
          <div class="row">
            <span class="barcode" aria-hidden="true" /><RouterLink to="/profile"
              >个人资料 <Icon name="arrow-right"
            /></RouterLink>
          </div>
        </section>
        <section class="card growth" ref="island" tabindex="-1" aria-labelledby="island-heading">
          <div class="row">
            <h2 id="island-heading"><Icon name="spark" :size="20" /> 成长岛</h2>
            <span>累计 {{ view.count }} 张票根</span>
          </div>
          <dl>
            <div v-for="(label, key) in kinds" :key="key">
              <dt>{{ label }}</dt>
              <dd>{{ view.counts[key] }}</dd>
            </div>
          </dl>
          <div class="row">
            <h3><Icon name="clock" /> 时光回溯</h3>
            <button v-if="view.count < history.length" class="latest" @click="rewind(history.length)">回到现在</button>
          </div>
          <template v-if="view.current">
            <div class="ticket" aria-live="polite">
              <time :datetime="new Date(view.current.at).toISOString()">{{ date.format(view.current.at) }}</time>
              <strong>{{ view.current.title }}</strong>
              <div class="row">
                <span>{{ kinds[view.current.kind] }} · {{ view.count }} / {{ history.length }}</span
                ><RouterLink v-if="view.link" :to="view.link">再去看看 <Icon name="arrow-right" /></RouterLink>
              </div>
            </div>
            <div class="range" v-if="history.length > 1">
              <button aria-label="上一张票根" :disabled="view.count <= 1" @click="rewind(view.count - 1)">←</button>
              <input
                type="range"
                aria-label="回溯至第几张票根"
                min="1"
                :max="history.length"
                :value="view.count"
                @input="rewind(($event.target as HTMLInputElement).valueAsNumber)"
              />
              <button aria-label="下一张票根" :disabled="view.count === history.length" @click="rewind(view.count + 1)">
                →
              </button>
            </div>
          </template>
          <p class="empty" v-else>还没有票根。收下第一张海报、剧场或活动票根，桌上的小岛就会长出一棵树。</p>
          <RouterLink class="trace" to="/trace">查看成长足迹 <Icon name="arrow-right" /></RouterLink>
        </section>
      </aside>
    </div>
  </main>
</template>
<style scoped>
.dorm {
  --paper: #fff3db;
  --night: #14253e;
  --coral: #ff906c;
  min-height: 100svh;
  padding: 0 clamp(16px, 4vw, 72px) 34px;
  color: var(--paper);
  background:
    radial-gradient(ellipse at 31% 47%, #374d70 0, transparent 57%), linear-gradient(135deg, #142742, #0e1930);
  font: 15px/1.55 var(--font-sans);
}
.dorm :is(button, a, h2, h3),
.row,
.identity,
header,
.decor,
.choices,
.range {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dorm :is(button, a) {
  min-height: 36px;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  text-decoration: none;
  font: inherit;
  font-weight: 600;
  justify-content: center;
  padding: 0;
}
.dorm :is(button, a):hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.dorm :is(h1, h2, h3, p, dd) {
  margin: 0;
  color: inherit;
}
.dorm :focus-visible,
.growth:focus {
  outline: 3px solid var(--coral);
  outline-offset: 4px;
}
.dorm aside :focus-visible {
  outline-color: #99603c;
}
header,
.layout {
  max-width: 1450px;
  margin: auto;
}
header,
.row {
  justify-content: space-between;
}
header {
  padding: 14px 0;
  border-bottom: 1px solid #fff3db33;
  font-size: 14px;
}
header a span {
  font-size: 21px;
}
.brand {
  letter-spacing: 0.15em;
  font: 600 16px var(--font-serif);
}
.brand i {
  color: var(--coral);
  font-style: normal;
  margin: 0 8px;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(310px, 27vw, 384px);
  align-items: center;
  gap: clamp(24px, 4vw, 76px);
  padding-top: clamp(25px, 4vh, 52px);
}
.home {
  position: relative;
  min-width: 0;
  max-width: 1020px;
  margin: auto;
  width: 100%;
}
.home:before {
  content: '';
  position: absolute;
  inset: 2% 0 16%;
  pointer-events: none;
  background:
    radial-gradient(circle, #ffe3ad 1px, transparent 1.8px) 6px 10px / 143px 151px,
    radial-gradient(circle, #ffb182 1px, transparent 2px) 4px 21px / 263px 241px;
  opacity: 0.57;
}
.title {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  pointer-events: none;
}
small {
  font: 600 11px/1.4 monospace;
  letter-spacing: 0.15em;
}
.title small {
  color: #ffb18d;
}
h1 {
  font: 600 clamp(32px, 3vw, 50px)/1.45 var(--font-serif);
  letter-spacing: 0.08em;
}
.home .stage {
  margin-top: -5%;
  margin-bottom: 2%;
}
h2 {
  font-size: 18px;
}
h3 {
  font-size: 16px;
}
.decor {
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px 22px;
  font-size: 14px;
}
.decor h2 {
  font-size: 15px;
}
.choices {
  gap: 16px;
}
.swatch {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  border-radius: 50%;
}
[aria-pressed='true'] .swatch {
  outline: 1px solid var(--paper);
  outline-offset: 2px;
}
.toggle span {
  display: flex;
  align-items: center;
  border-radius: 12px;
  padding: 3px;
  width: 32px;
  background: #69788a;
}
.toggle span:before {
  content: '';
  height: 14px;
  width: 14px;
  background: var(--paper);
  border-radius: 50%;
}
.toggle[aria-pressed='true'] span {
  justify-content: flex-end;
  background: #dc704b;
}
aside {
  min-width: 0;
  display: grid;
  gap: 18px;
}
.card {
  min-width: 0;
  color: var(--night);
  background: var(--paper);
  border-radius: 19px;
  padding: 20px 24px;
  box-shadow: 0 10px 44px #030f242e;
  font-size: 14px;
}
.pass {
  background: linear-gradient(110deg, #ffefcb, #ffd4b1);
  position: relative;
  overflow: hidden;
}
.pass:after {
  content: '';
  pointer-events: none;
  position: absolute;
  right: -65px;
  top: 23px;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  background: repeating-radial-gradient(circle, #9f573726 0 1px, transparent 1px 7px);
}
.pass .row {
  position: relative;
  z-index: 1;
}
.identity {
  gap: 16px;
  padding: 17px 0 14px;
  margin-bottom: 6px;
  border-bottom: 1px dashed #7e604c88;
  overflow-wrap: anywhere;
}
.portrait {
  flex: none;
  width: 65px;
  line-height: 0;
}
.identity strong {
  font: 700 23px var(--font-serif);
}
.identity p,
.row span,
.ticket time {
  font-size: 13px;
  color: #535769;
}
.barcode {
  width: 92px;
  height: 20px;
  background: repeating-linear-gradient(
    90deg,
    #273b51 0 2px,
    transparent 2px 5px,
    #273b51 5px 6px,
    transparent 6px 8px,
    #273b51 8px 12px,
    transparent 12px 15px
  );
}
dl {
  display: flex;
  text-align: center;
  margin: 17px 0;
  padding: 13px 0;
  border-block: 1px solid #18345524;
}
dl div {
  flex: 1;
  display: flex;
  flex-direction: column-reverse;
}
dl div + div {
  border-left: 1px dashed #18345544;
}
dt {
  font-size: 13px;
  color: #575d6a;
}
dd {
  font:
    700 25px/1.3 Georgia,
    serif;
}
.ticket,
.empty {
  padding: 15px;
  background: #f6e5c9;
  border-radius: 10px;
  overflow-wrap: anywhere;
}
.growth .empty {
  margin: 14px 0 19px;
  line-height: 1.8;
}
.ticket {
  margin-top: 10px;
  padding-bottom: 7px;
}
.ticket strong {
  display: block;
  margin-top: 5px;
  font-size: 16px;
}
.range {
  margin: 5px 0 10px;
}
.range button {
  font-size: 21px;
  min-width: 36px;
}
.range button:disabled {
  opacity: 0.32;
  cursor: default;
}
input[type='range'] {
  accent-color: #bd5032;
  min-width: 0;
  flex: 1;
  cursor: pointer;
  min-height: 34px;
}
.dorm .trace {
  background: var(--night);
  color: var(--paper);
  border-radius: 10px;
  min-height: 44px;
  margin-top: 14px;
}
.trace :deep(svg) {
  color: var(--coral);
}
@media (max-width: 940px) {
  .layout {
    display: block;
  }
  .home {
    max-width: 700px;
  }
  .home .stage {
    margin-top: -4%;
  }
  aside {
    margin: 28px auto 0;
    max-width: 700px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
  .card {
    padding: 17px;
  }
}
@media (max-width: 620px) {
  aside {
    grid-template-columns: 1fr;
  }
  .brand {
    font-size: 12px;
    letter-spacing: 0;
  }
  .brand i {
    margin: 0 1px;
  }
  header {
    font-size: 13px;
  }
  .home .stage {
    margin-top: 0;
  }
  .decor h2 {
    width: 100%;
    justify-content: center;
  }
  .decor {
    gap: 4px 12px;
    font-size: 13px;
  }
  .choices {
    gap: 10px;
  }
  .swatch {
    width: 17px;
    height: 17px;
  }
  .title {
    flex-direction: row-reverse;
    justify-content: space-between;
    align-items: center;
  }
  .dorm .decor button {
    gap: 5px;
  }
}
@media (max-width: 365px) {
  .brand {
    display: none;
  }
}
</style>
