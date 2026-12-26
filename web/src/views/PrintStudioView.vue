<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import KeepTicket from '@/components/public/KeepTicket.vue'
const paper = ref<HTMLCanvasElement>()
const title = ref('天台放映会'),
  caption = ref('周五 19:30   /   图书馆天台'),
  seed = ref(0),
  palette = ref(0)
const colors = [
  ['晚霞', '#151d40', '#f96348', '#fff0cb'],
  ['潮水', '#0b393d', '#57cfb4', '#fff3cd'],
  ['葡萄', '#2e1644', '#bc8aff', '#faf5c7'],
]
function draw() {
  const c = paper.value?.getContext('2d')
  if (!c) return
  const [, ink, hot, base] = colors[palette.value]!
  function rect(color: string, x: number, y: number, w: number, h: number) {
    c!.fillStyle = color
    c!.fillRect(x, y, w, h)
  }
  function type(text: string, size: number, x: number, y: number, color: string, width = 960) {
    c!.fillStyle = color
    c!.font = `900 ${size}px 'Microsoft YaHei', sans-serif`
    c!.fillText(text, x, y, width)
  }
  rect(base!, 0, 0, 1080, 1440)
  rect(ink!, 42, 42, 996, 1356)
  rect(base!, 48, 48, 984, 1344)
  type('XY    /    AFTER HOURS', 36, 88, 131, ink!)
  type(`NO. 0${seed.value + 1}`, 34, 810, 131, ink!)
  rect(ink!, 84, 169, 912, 5)
  type(title.value.trim() || '未命名活动', 151, 76, 345, ink!, 914)
  c.save()
  c.beginPath()
  c.rect(84, 400, 912, 790)
  c.clip()
  rect(ink!, 84, 400, 912, 790)
  const x = 400 + seed.value * 126
  c.beginPath()
  c.arc(x, 770, 311, 0, Math.PI * 2)
  c.fillStyle = hot!
  c.fill()
  for (let k = 0; k < 19; k++) rect(ink!, 84, 767 + k * 17, 912, 1 + k * 0.68)
  for (let i = 0; i < 30; i++) {
    const a = 84 + i * 34,
      h = 55 + ((i * 137 + seed.value * 71) % 210)
    rect(ink!, a, 1190 - h, 40, h)
    for (let j = 0; j < h / 29 - 1; j++) if ((i + j) % 3) rect(base!, a + 8, 1200 - h + j * 29, 10, 8)
  }
  c.translate(525, 701)
  c.rotate(-0.29)
  rect(base!, -680, -7, 1360, 13)
  rect(base!, -10, 0, 20, 64)
  c.rotate(0.29)
  rect(base!, -136, 56, 272, 178)
  rect(ink!, -125, 68, 250, 152)
  for (let i = 0; i < 3; i++) rect(base!, -115 + 80 * i, 81, 70, 81)
  type('心 屿   /   0' + (seed.value + 1), 30, -105, 207, base!)
  c.restore()
  type(caption.value.trim(), 44, 87, 1293, ink!, 900)
  rect(hot!, 86, 1336, 910, 13)
  let n = 8123
  for (let i = 0; i < 38000; i++) {
    n = (n * 16807) % 2147483647
    const a = n % 1080
    n = (n * 16807) % 2147483647
    rect(i % 2 ? '#fff8da33' : '#12113229', a, n % 1440, 2, 2)
  }
}
onMounted(draw)
watch([title, caption, seed, palette], draw)
function save() {
  draw()
  const link = document.createElement('a')
  link.href = paper.value!.toDataURL('image/png')
  link.download = '心屿夜行海报.png'
  link.click()
}
</script>
<template>
  <main class="print">
    <div class="desk">
      <canvas width="1080" height="1440" ref="paper" :aria-label="`海报预览：${title} ${caption}`" role="img" />
    </div>
    <section>
      <RouterLink to="/">← 返回夜行线</RouterLink>
      <h1>印刷工坊</h1>
      <p>一张缆车夜行海报。只在本机绘制，不会发布活动。</p>
      <label>活动名称<input v-model="title" maxlength="12" /></label
      ><label>时间与地点<input v-model="caption" maxlength="32" /></label>
      <div>
        <button v-for="(p, i) in colors" :key="i" :aria-pressed="palette === i" @click="palette = i">
          <i :style="{ background: p[2] }" />{{ p[0] }}
        </button>
      </div>
      <button @click="seed = (seed + 1) % 3">换一版构图 ↻</button
      ><button class="save" @click="save">保存 PNG · 1080 × 1440</button
      ><KeepTicket
        :ticket="{
          kind: 'poster',
          id: `poster:${title.trim()}:${palette}:${seed}`,
          title: title.trim() || '未命名海报',
          url: '/print',
        }"
      />
      <RouterLink to="/campus?line=art">发现创作活动 ↗</RouterLink>
    </section>
  </main>
</template>
<style scoped>
.print {
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  gap: 5vw;
  background: #101831;
  color: #fff1d1;
  padding: 52px 8%;
  min-height: 85svh;
}
.desk {
  display: grid;
  place-items: center;
  background: radial-gradient(#fcdfb526 1px, transparent 1px) 0 0/14px 14px;
  padding: 20px;
}
canvas {
  width: 100%;
  max-width: 420px;
  transform: rotate(-3deg);
  box-shadow: 10px 20px 44px #04071c;
}
h1 {
  font-size: clamp(38px, 5vw, 74px);
  margin: 10px 0;
  color: inherit;
}
p {
  color: inherit;
  line-height: 1.6;
}
section {
  max-width: 450px;
  min-width: 0;
}
input,
label,
a {
  display: block;
  color: inherit;
}
a {
  font-size: 14px;
}
label {
  margin-top: 18px;
}
input,
button {
  color: inherit;
  background: transparent;
  border: 1px solid #fff1d187;
  padding: 12px;
  border-radius: 5px;
  font: inherit;
  margin: 8px 6px 8px 0;
}
input,
.save {
  width: 100%;
  box-sizing: border-box;
}
button {
  cursor: pointer;
}
button[aria-pressed='true'],
.save {
  background: #ffedc9;
  color: #111934;
}
i {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 100%;
  margin-right: 5px;
}
.save {
  margin-bottom: 22px;
  font-weight: bold;
  background: #ff936d;
  border: 0;
}
@media (max-width: 740px) {
  .print {
    grid-template-columns: minmax(0, 1fr);
    padding: 26px 6% 54px;
  }
  .desk canvas {
    max-width: 240px;
  }
  section {
    margin: auto;
    width: 100%;
  }
  button {
    padding: 10px;
  }
}
</style>
