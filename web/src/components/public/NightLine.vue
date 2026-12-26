<script setup lang="ts">
import { computed, ref } from 'vue'
const stops = [
  {
    name: '社团码头',
    tag: 'CLUB',
    line: 'club',
    x: 225,
    y: 321,
    desc: '从一场初见开始，试试怎么加入一群陌生人。',
    action: '体验社团初见',
    url: '/experience?visit=theatre&scene=club',
    ink: '#ffb25c',
    sky: '#664589',
  },
  {
    name: '印刷工坊',
    tag: 'PRINT',
    line: 'art',
    x: 563,
    y: 258,
    desc: '调两种油墨，做一张能带走的校园海报。',
    action: '制作活动海报',
    url: '/print',
    ink: '#ff805c',
    sky: '#a14766',
  },
  {
    name: '生涯天台',
    tag: 'FUTURE',
    line: 'career',
    x: 888,
    y: 191,
    desc: '实习、竞赛、项目组，看看校园里的下一次机会。',
    action: '浏览生涯活动',
    url: '/campus?line=career',
    ink: '#8ce9df',
    sky: '#1a667d',
  },
  {
    name: '心晴灯塔',
    tag: 'CARE',
    line: 'care',
    x: 1190,
    y: 130,
    desc: '想歇一歇，或找人聊聊？这里有可以联系的资源。',
    action: '查看支持资源',
    url: '/resources',
    ink: '#fbd7a1',
    sky: '#554785',
  },
]
const index = ref(1)
const stop = computed(() => stops[index.value]!)
const paused = ref(false)
const towers = Array.from({ length: 42 }, (_, i) => ({ x: i * 36 - 10, h: 30 + ((i * 73) % 110), w: 23 + (i % 4) * 6 }))
function select(i: number) {
  index.value = (i + stops.length) % stops.length
}
</script>
<template>
  <section
    class="line"
    :class="{ paused }"
    :style="{ '--glow': stop.ink, '--twilight': stop.sky }"
    aria-label="心屿校园夜行线"
  >
    <div class="panorama">
      <svg class="world" viewBox="0 0 1400 650" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="inksky" x2="0" y2="1">
            <stop stop-color="#101936" />
            <stop offset=".45" stop-color="#283567" />
            <stop offset=".75" style="stop-color: var(--twilight)" />
            <stop offset="1" style="stop-color: var(--glow)" />
          </linearGradient>
          <linearGradient id="inksea" x2="0" y2="1">
            <stop stop-color="#344775" />
            <stop offset="1" stop-color="#0b132b" />
          </linearGradient>
          <pattern id="lit" width="16" height="20" patternUnits="userSpaceOnUse">
            <path d="M1 2h7v5H1zM11 12h3v5h-3z" fill="#ffe5a2" opacity=".62" />
          </pattern>
          <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r=".85" fill="#ffecc8" opacity=".24" />
          </pattern>
          <g id="pine"><path d="M-18 0L-6-24H-14L-4-46H-9L0-72 10-46H5L15-24H7L19 0Z" /></g>
        </defs>
        <path fill="url(#inksky)" d="M0 0h1400v490H0z" />
        <circle
          v-for="i in 90"
          :key="i"
          :cx="(i * 113) % 1400"
          :cy="(i * i * 7) % 360"
          :r="i % 9 === 0 ? 1.9 : 0.85"
          fill="#fff1c7"
          :opacity="0.3 + (i % 6) / 10"
        />
        <g class="sun" :style="{ transform: `translate(${905 + (index - 1) * 90}px,${300 - index * 13}px)` }">
          <circle r="213" fill="none" stroke="#fff2ca" opacity=".25" />
          <circle r="192" fill="none" stroke="#ffe2a4" stroke-dasharray="2 9" />
          <circle r="156" fill="var(--glow)" />
          <path
            v-for="i in 10"
            :key="i"
            :d="`M-160 ${i * 14}h320`"
            :stroke-width="i * 0.78"
            stroke="#58376c"
            opacity=".65"
          />
        </g>
        <path fill="#483966" d="M0 320l180-45 167 92 132-60 106 36 100-43 138 65 140-38 141 20 172-122 124 38v220H0Z" />
        <path fill="url(#dots)" d="M0 0H1400V485H0Z" />
        <g v-for="(t, i) in towers" :key="i" :transform="`translate(${t.x},${463 - t.h})`">
          <path :d="`M0 0h${t.w}v${t.h}H0z`" fill="#23294e" />
          <rect x="4" y="6" :width="t.w - 8" :height="t.h - 9" fill="url(#lit)" :opacity="0.18 + (i % 5) * 0.11" />
        </g>
        <path fill="url(#inksea)" d="M0 463h1400v187H0z" />
        <path
          v-for="i in 110"
          :key="i"
          :d="`M${(i * 137) % 1390} ${466 + ((i * i * 5) % 174)}h${6 + (i % 5) * 9}`"
          stroke="#b5dcff"
          opacity=".26"
        />
        <g :style="{ transform: `translateX(${905 + (index - 1) * 90}px)` }">
          <path
            v-for="i in 27"
            :key="i"
            :d="`M${-95 + ((i * 67) % 124)} ${466 + i * 5}h${117 - i * 4}`"
            stroke="var(--glow)"
            stroke-width="3"
            opacity=".65"
          />
        </g>
        <g fill="#111f3f">
          <path
            d="M0 435L121 399 227 453 326 478 450 476 541 415 680 439 772 497 905 480 1035 511 1122 415 1257 379 1400 302V523L1225 501 1112 528 936 508 751 523 530 480 349 516 0 496Z"
          />
          <use
            v-for="i in 20"
            :key="i"
            href="#pine"
            :transform="`translate(${(i * 53) % 670},${457 + (i % 4) * 10}) scale(${0.6 + (i % 4) * 0.18})`"
          />
          <use
            v-for="i in 22"
            :key="i"
            href="#pine"
            :transform="`translate(${1090 + i * 16},${464 - i * 5}) scale(${0.8 + (i % 3) * 0.25})`"
          />
        </g>
        <g fill="#152444" stroke="#101932" stroke-width="5">
          <path
            d="M96 480V397l45-37 45 37v83Z M427 467V357l66-42v42l66-42v42l66-42v152Z M791 480V347h170v133Z M830 347v-52h80v52Z"
          />
          <path fill="url(#lit)" d="M111 406h57v40h-57zM444 378h163v47H444zM803 361h142v85H803z" />
          <path fill="#fde4b2" d="M1158 434l17-184h37l16 184Z" />
          <path fill="#fa7654" d="M1168 312h50l3 39h-57ZM1164 234l29-28 31 28Z" />
          <path fill="#ffeb99" d="M1172 234h43v24h-43z" />
        </g>
        <path fill="#fff5b2" opacity=".2" d="M1193 245L1400 177V277Z" />
        <g stroke="#0c162d" fill="none">
          <path
            v-for="s in stops"
            :key="s.line"
            :d="`M${s.x - 16} 473L${s.x} ${s.y}L${s.x + 16} 473`"
            stroke-width="5"
          />
          <path d="M-20 369L225 321 563 258 888 191 1190 130 1440 80" stroke-width="5" />
          <path d="M-20 377L225 329 563 266 888 199 1190 138 1440 88" stroke-width="2" />
        </g>
        <g class="tram" :style="{ transform: `translate(${stop.x}px,${stop.y}px)` }">
          <g class="swing">
            <path d="M0 0v22M-31 26h62" stroke="#0e1935" stroke-width="9" />
            <rect x="-48" y="24" width="96" height="70" rx="17" fill="var(--glow)" stroke="#0f172e" stroke-width="5" />
            <path
              fill="#fff1bd"
              stroke="#102140"
              stroke-width="4"
              d="M-41 37h24v29h-24zM-12 37h24v29h-24zM17 37h24v29H17z"
            />
            <text y="85" text-anchor="middle" font-size="14" font-family="monospace" font-weight="bold" fill="#0c1734">
              XY · 0{{ index + 1 }}
            </text>
          </g>
        </g>
        <path d="M0 518Q145 520 269 574T661 636Q979 649 1150 590T1400 520V650H0Z" fill="#0b132b" />
        <g fill="#0b132b">
          <use
            v-for="i in 14"
            :key="i"
            href="#pine"
            :transform="`translate(${i % 2 ? i * 13 : 1400 - i * 12} ${545 + i * 5}) scale(${1.2 + (i % 4) * 0.42})`"
          />
        </g>
      </svg>
      <div class="title">
        <span>心屿同行　／　CAMPUS AFTER HOURS</span>
        <h1>下课以后，<br />去哪一站<span>？</span></h1>
        <button @click="paused = !paused" :aria-pressed="paused">{{ paused ? '▷ 播放动效' : 'Ⅱ 暂停动效' }}</button>
      </div>
      <div class="pins" role="group" aria-label="选择缆车站">
        <button
          v-for="(s, i) in stops"
          :key="s.line"
          :style="{ left: s.x / 14 + '%', top: s.y / 6.5 + '%' }"
          :aria-pressed="index === i"
          @click="select(i)"
        >
          0{{ i + 1 }}　{{ s.name }}
        </button>
      </div>
    </div>
    <div class="platform">
      <div class="switches">
        <button aria-label="上一站" @click="select(index - 1)">←</button
        ><button aria-label="下一站" @click="select(index + 1)">→</button>
      </div>
      <div class="ticket" aria-live="polite">
        <div class="stub">
          XY—0{{ index + 1 }}<b>{{ stop.tag }}</b>
        </div>
        <div class="info">
          <h2>{{ stop.name }}</h2>
          <p>{{ stop.desc }}</p>
        </div>
        <RouterLink :to="stop.url" class="enter">{{ stop.action }} ↗</RouterLink>
      </div>
      <RouterLink class="prime" to="/sky">乘缆车去 3D 校园 ↗</RouterLink>
    </div>
    <nav class="spaces" aria-label="三大空间">
      <RouterLink to="/sky"><b>01</b> 探索世界 <small>云上校园 ↗</small></RouterLink>
      <RouterLink to="/room"><b>02</b> 个人世界 <small>宿舍与手账 ↗</small></RouterLink>
      <RouterLink to="/desk"><b>03</b> 创造世界 <small>创作桌面 ↗</small></RouterLink>
    </nav>
    <div class="links">
      <RouterLink :to="`/campus?line=${stop.line}`">本站活动</RouterLink
      ><RouterLink to="/campus">全部校园活动</RouterLink><RouterLink to="/experience?demo=1">开始探索 →</RouterLink
      ><RouterLink to="/#island">海岛支线 ↓</RouterLink>
    </div>
  </section>
</template>
<style scoped>
.line {
  background: #0b132b;
  color: #fff0cf;
  --glow: #ff805c;
  position: relative;
  isolation: isolate;
  overflow: hidden;
}
.panorama {
  position: relative;
  max-width: 1800px;
  margin: auto;
  height: clamp(480px, 44vw, 790px);
}
.world,
.pins {
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
}
.pins {
  pointer-events: none;
}
.line button,
.line a {
  color: inherit;
  cursor: pointer;
  text-decoration: none;
  font: inherit;
}
.line button {
  background: none;
  border: 0;
}
.title {
  position: absolute;
  left: 6%;
  top: 8%;
  color: #fff0cf;
}
.title > span,
.stub {
  font: 700 clamp(10px, 1vw, 15px) monospace;
  letter-spacing: 0.14em;
}
.title h1 {
  font-size: clamp(48px, 6vw, 105px);
  font-weight: 900;
  color: inherit;
  letter-spacing: -0.065em;
  line-height: 1.07;
  margin: 14px 0;
  text-shadow: 4px 5px #10172a;
  transform: rotate(-4deg);
  transform-origin: left bottom;
}
.title h1 span {
  color: var(--glow);
}
.title button {
  font-size: 12px;
  padding: 8px;
  position: absolute;
  top: 0;
  left: calc(100% + 20px);
  white-space: nowrap;
}
.title {
  top: 5%;
}
.title h1 {
  font-size: clamp(44px, 5.3vw, 90px);
}
.pins button {
  pointer-events: auto;
  position: absolute;
  transform: translate(-50%, -130%);
  white-space: nowrap;
  background: #0b132b;
  border: 1px solid #fff0cf80;
  border-radius: 4px;
  padding: 9px 14px;
  font-size: 14px;
  font-weight: bold;
  box-shadow: 3px 4px #10162f;
}
.pins button[aria-pressed='true'],
.pins button:hover,
.line .enter {
  color: #101a33;
  background: var(--glow);
}
.line :is(a, button):focus-visible {
  outline: 3px solid #55dfce;
  outline-offset: 4px;
}
.tram,
.sun {
  transition: transform 1.1s cubic-bezier(0.25, 0.75, 0.3, 1);
}
.swing {
  animation: sway 5s ease-in-out infinite alternate;
}
@keyframes sway {
  from {
    transform: rotate(-3deg);
  }
  to {
    transform: rotate(3deg);
  }
}
.paused .swing {
  animation-play-state: paused;
}
.paused .tram,
.paused .sun {
  transition: none;
}
.platform,
.links,
.ticket,
.switches {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 18px;
}
.platform {
  position: relative;
  margin: -3vw auto 0;
  padding: 0 4%;
}
.switches {
  gap: 6px;
}
.switches button {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid #fff0cf88;
  font-size: 23px;
}
.switches button:hover {
  color: var(--glow);
}
.ticket {
  background: #ffefcc;
  color: #141b36;
  padding: 15px 19px;
  border-radius: 5px;
  box-shadow: 0 5px var(--glow);
  gap: 22px;
}
.stub {
  border-right: 2px dashed #17234566;
  padding: 7px 18px 7px 0;
}
.stub b {
  display: block;
  margin-top: 5px;
  font-size: 16px;
}
.info h2 {
  font-size: 24px;
  letter-spacing: -0.04em;
  margin: 0;
  color: inherit;
}
.info p {
  margin: 4px 0 0;
  color: inherit;
  font-size: 14px;
}
.line .enter {
  font-weight: bold;
  padding: 14px 18px;
  border: 2px solid #141b36;
  white-space: nowrap;
  box-shadow: 3px 3px #141b36;
}
.line .prime {
  border-bottom: 1px solid;
  white-space: nowrap;
  font-size: 15px;
  padding: 8px 0;
}
.links {
  padding: 24px 0 28px;
  font-size: 13px;
  color: #ecdfc4;
}
.links a:hover,
.line .prime:hover {
  color: var(--glow);
}
@media (max-width: 950px) {
  .stub {
    display: none;
  }
  .ticket {
    gap: 12px;
  }
  .platform {
    gap: 12px;
  }
  .title h1 {
    font-size: 52px;
  }
}
@media (max-width: 760px) {
  .panorama {
    height: clamp(375px, 90vw, 490px);
  }
  .world {
    top: auto;
    height: 72%;
    width: 116%;
    left: -8%;
  }
  .title {
    top: 6%;
    left: 6%;
    right: 6%;
  }
  .title h1 {
    font-size: clamp(39px, 8vw, 54px);
    margin-top: 11px;
  }
  .title button {
    position: absolute;
    left: auto;
    right: 0;
    top: 36px;
  }
  .pins {
    display: flex;
    inset: auto 0 0;
    height: auto;
    justify-content: center;
    gap: 4px;
  }
  .pins button {
    position: static;
    transform: none;
    padding: 9px 4px;
    font-size: 12px;
  }
  .platform {
    margin: 14px 0 0;
    display: grid;
    grid-template-columns: auto auto;
    gap: 18px;
  }
  .ticket {
    grid-column: 1/-1;
    grid-row: 1;
    padding: 12px;
    display: grid;
    grid-template-columns: 1fr auto;
  }
  .line .enter {
    font-size: 13px;
    padding: 12px 8px;
  }
  .info h2 {
    font-size: 20px;
  }
  .info p {
    font-size: 13px;
  }
  .links {
    font-size: 12px;
    gap: 12px;
    padding: 16px 0 26px;
  }
  .line .prime {
    justify-self: end;
  }
  .switches {
    justify-self: start;
  }
  .platform {
    grid-template-columns: 1fr 1fr;
  }
  .pins button {
    white-space: normal;
    line-height: 1.3;
    max-width: 23%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tram,
  .sun {
    transition: none;
  }
  .swing {
    animation: none;
  }
}
.spaces {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  max-width: 990px;
  margin: 32px auto 0;
  padding: 0 20px;
  gap: 10px;
}
.spaces a {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 8px;
  border-top: 1px solid #fff0cf50;
  font-size: 16px;
}
.spaces a:hover {
  background: #ffffff0d;
}
.spaces b {
  color: var(--glow);
  font: 700 13px monospace;
}
.spaces small {
  margin-left: auto;
  color: #d2c6b7;
  font-size: 12px;
}
@media (max-width: 760px) {
  .spaces {
    padding: 0 10px;
    gap: 5px;
    margin-top: 15px;
  }
  .spaces a {
    display: grid;
    gap: 3px;
    font-size: 14px;
    padding: 8px 3px;
  }
  .spaces small {
    margin: 0;
    font-size: 11px;
  }
  .line .links {
    flex-wrap: wrap;
  }
}
</style>
