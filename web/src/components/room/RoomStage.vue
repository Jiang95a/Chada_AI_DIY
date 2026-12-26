<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import Icon from '@/components/ui/Icon.vue'
import type { Pins } from './dorm'
import { fabrics, type Decor } from './memory'
const props = defineProps<{ decor: Decor; count: number }>()
defineEmits<{ lamp: []; island: [] }>()
const canvas = ref<HTMLCanvasElement>()
const pins = ref<Pins>()
let renderer: ReturnType<typeof import('./dorm').mountDorm> | undefined
let closed = false
function flat() {
  closed = true
  renderer?.dispose()
  renderer = undefined
  pins.value = undefined
}
function refresh() {
  renderer?.update(props.decor, props.count)
}
watch(() => [props.decor, props.count], refresh, { deep: true })
onMounted(async () => {
  if (!window.WebGL2RenderingContext || !window.ResizeObserver) return
  try {
    const { mountDorm } = await import('./dorm')
    if (!closed && canvas.value) {
      renderer = mountDorm(canvas.value, (p) => (pins.value = p))
      refresh()
    }
  } catch {
    flat()
  }
})
onBeforeUnmount(flat)
</script>
<template>
  <section
    class="stage"
    aria-label="宿舍桌面"
    :class="{ flat: !pins }"
    :style="{ '--cloth': fabrics[decor.fabric].color }"
  >
    <canvas ref="canvas" @webglcontextlost.prevent="flat" aria-hidden="true" />
    <svg v-if="!pins" viewBox="0 0 800 600" aria-hidden="true">
      <defs>
        <linearGradient id="dorm-wall" x2="0" y2="1">
          <stop stop-color="#ffe0ae" />
          <stop offset="1" stop-color="#cb8052" />
        </linearGradient>
        <radialGradient id="dorm-light">
          <stop stop-color="#fff9bf" />
          <stop offset="1" stop-color="#ffd777" stop-opacity="0" />
        </radialGradient>
      </defs>
      <g :opacity="decor.lamp ? 1 : 0.74">
        <path fill="#844a35" d="M52 98 628 30 750 125V480L178 583 52 468Z" />
        <path fill="url(#dorm-wall)" d="M65 108 623 42V370L65 451Z" />
        <path fill="#bd7b51" d="M623 42 738 131V466L623 370Z" />
        <path fill="#e8ac73" d="M65 451 623 370 738 466 180 566Z" />
        <path v-for="i in 9" :key="i" :d="`M${66 + i * 56} ${451 - i * 8}l116 112`" stroke="#be7a51" stroke-width="2" />
        <g transform="skewY(-7) translate(0 5)">
          <rect x="101" y="145" width="207" height="160" fill="#254366" stroke="#97563b" stroke-width="12" />
          <circle cx="153" cy="193" r="26" fill="#fff1be" />
          <path d="M205 145V305M101 225H308" stroke="#d69055" stroke-width="7" />
          <path d="M348 204H584" stroke="#814737" stroke-width="14" />
          <rect
            v-for="i in 9"
            :key="i"
            :x="350 + i * 17"
            :y="140 + (i % 3) * 8"
            width="15"
            :height="57 - (i % 3) * 8"
            :fill="['#2c5360', '#a85b50', '#ffe1a1'][i % 3]"
          />
          <path d="M66 124Q356 196 618 122" fill="none" stroke="#885037" stroke-width="3" />
          <circle
            v-for="n in 13"
            :key="n"
            :cx="55 + 41 * n"
            :cy="160 - (n - 7) ** 2 * 0.82"
            r="6"
            :fill="decor.lamp ? '#fff9c1' : '#c98d50'"
          />
          <rect x="130" y="368" width="285" height="101" rx="6" fill="#854832" />
          <rect x="109" y="354" width="326" height="25" rx="8" fill="#ac6442" />
          <path d="M109 360 79 317H397L435 360Z" fill="#f4c485" />
          <circle v-if="decor.lamp" cx="153" cy="300" r="128" fill="url(#dorm-light)" />
          <path d="M153 290V336M129 336H177" stroke="#35465a" stroke-width="9" />
          <path d="M113 298H193L173 249H133Z" :fill="decor.lamp ? '#fff4a9' : '#ce8a53'" />
          <rect x="207" y="251" width="112" height="84" rx="7" fill="#599ab1" stroke="#24374c" stroke-width="9" />
          <circle cx="263" cy="296" r="16" fill="#ffe6b9" />
          <path d="M208 336H319L331 347H216Z" fill="#273951" />
          <path d="M336 322H393L415 346H350Z" fill="#fff3cf" />
          <rect x="461" y="271" width="156" height="153" rx="9" fill="#975239" />
          <path d="M469 363H617L701 504H531Z" fill="#7a4639" />
          <path d="M463 330H615L697 463H528Z" fill="#fff0c7" />
          <rect x="485" y="303" width="118" height="42" rx="21" fill="#fff6da" />
          <path d="M481 373H645L701 456V483H526Z" fill="var(--cloth)" />
          <path d="M490 385H651" stroke="#ffdfac" stroke-width="9" />
          <g v-if="decor.whale" transform="translate(574 362)">
            <path fill="#139da9" d="M24 4Q42 -46 69 -32L58 -17 73 -9Q49 6 24 4Z" />
            <ellipse rx="44" ry="31" fill="#389fbb" />
            <ellipse cy="17" rx="32" ry="13" fill="#fff4d9" />
            <circle cx="-22" r="5" />
            <circle cx="10" r="5" />
          </g>
        </g>
        <ellipse cx="382" cy="469" rx="129" ry="47" fill="var(--cloth)" stroke="#ffdfa7" stroke-width="5" />
        <path d="M187 420V517" stroke="#85482f" stroke-width="74" />
        <ellipse cx="187" cy="427" rx="97" ry="35" fill="#eab373" />
        <ellipse cx="187" cy="420" rx="80" ry="27" fill="#39738a" />
        <ellipse cx="187" cy="413" rx="65" ry="23" fill="#92ad66" />
        <g v-if="count">
          <rect x="180" y="363" width="14" height="50" fill="#75462e" />
          <circle cx="187" cy="365" :r="28 + Math.min(count, 12)" fill="#418569" />
          <circle
            v-for="i in Math.min(count, 12)"
            :key="i"
            :cx="187 + Math.cos(i * 2.4) * 50"
            :cy="411 + Math.sin(i * 2.4) * 16"
            r="5"
            fill="#fff0a3"
          />
        </g>
      </g>
    </svg>
    <button class="hot lamp" :style="pins?.lamp" :aria-pressed="decor.lamp" @click="$emit('lamp')">
      <Icon name="zap" />{{ decor.lamp ? '关灯' : '开灯' }}
    </button>
    <RouterLink class="hot desk" :style="pins?.desk" to="/desk"><Icon name="monitor" />创作桌面</RouterLink>
    <RouterLink class="hot journal" :style="pins?.journal" to="/journal"><Icon name="file" />手账</RouterLink>
    <button class="hot island" :style="pins?.island" @click="$emit('island')"><Icon name="spark" />成长岛</button>
  </section>
</template>
<style scoped>
.stage {
  position: relative;
  aspect-ratio: 1.26;
  width: 100%;
  container-type: inline-size;
  isolation: isolate;
}
canvas,
svg[viewBox='0 0 800 600'] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 24px 24px #020f2270);
}
.flat canvas {
  opacity: 0;
}
.hot {
  position: absolute;
  transform: translate(-50%, -100%);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 13px;
  border-radius: 18px;
  border: 1px solid #fff4d9;
  background: #fff6e4;
  color: #172d49;
  font-size: 14px;
  font-weight: 650;
  white-space: nowrap;
  box-shadow: 0 5px 18px #27132044;
  cursor: pointer;
  text-decoration: none;
  line-height: 1.25;
}
.hot:after {
  content: '';
  position: absolute;
  top: calc(100% + 4px);
  width: 8px;
  height: 8px;
  border: 2px solid #ffefd2;
  border-radius: 50%;
  background: #ff714d;
  box-shadow: 0 0 0 4px #ff734b66;
}
.hot:hover,
.hot:focus-visible {
  background: #ff936e;
  color: #11283f;
  outline: 2px solid #fff5dc;
  outline-offset: 3px;
  z-index: 2;
}
.lamp {
  left: 18%;
  top: 36%;
}
.desk {
  left: 37%;
  top: 38%;
}
.journal {
  left: 51%;
  top: 47%;
}
.island {
  left: 24%;
  top: 61%;
}
@container (max-width:620px) {
  .hot {
    padding: 8px 10px;
    font-size: 13px;
  }
  .hot :deep(svg) {
    display: none;
  }
  .flat .lamp {
    left: 16%;
    top: 30%;
  }
  .flat .desk {
    left: 38%;
    top: 38%;
  }
  .flat .journal {
    left: 55%;
    top: 52%;
  }
  .stage:not(.flat) .lamp {
    left: 22% !important;
    top: 24% !important;
  }
  .stage:not(.flat) .desk {
    left: 46% !important;
    top: 31% !important;
  }
  .stage:not(.flat) .journal {
    left: 61% !important;
    top: 49% !important;
  }
}
</style>
