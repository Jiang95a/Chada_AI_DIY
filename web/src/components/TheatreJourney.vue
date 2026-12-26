<script setup lang="ts">
import { computed, ref } from 'vue'
import { scripts, alternative } from '@/services/theatre'
import { getAccessToken } from '@/services/http'

defineProps<{ mapOpen: boolean }>()
const emit = defineEmits<{ navigate: [page: '成长图' | '情景剧场'] }>()
type Route = { scene: number; branch: number; end: number }
const current = ref(0)
const first = ref<number>()
const last = ref<number>()
const history = ref<Route[]>([])
const scene = computed(() => scripts[current.value]!)
const branch = computed(() => (first.value === undefined ? undefined : scene.value.branches[first.value]))
const ending = computed(() => (last.value === undefined ? undefined : branch.value?.endings[last.value]))
const archive = computed(() =>
  scripts.map((script, i) => ({ script, paths: history.value.filter((p) => p.scene === i) }))
)
const busy = ref(false)
const suggestion = ref('')
let revision = 0
function open(index: number, b?: number, e?: number) {
  revision++
  busy.value = false
  suggestion.value = ''
  current.value = index
  first.value = b
  last.value = e
  emit('navigate', '情景剧场')
}
function finish(e: number) {
  const b = first.value
  if (b === undefined) return
  open(current.value, b, e)
  if (!history.value.some((p) => p.scene === current.value && p.branch === b && p.end === e))
    history.value.push({ scene: current.value, branch: b, end: e })
}
async function rewrite() {
  if (!branch.value || !ending.value || busy.value) return
  const id = ++revision
  busy.value = true
  suggestion.value = ''
  try {
    const result = await alternative(scene.value, branch.value, ending.value[0])
    if (id === revision) suggestion.value = result
  } catch {
    if (id === revision) suggestion.value = '暂时没有可用的改写，请稍后重试。'
  } finally {
    if (id === revision) busy.value = false
  }
}
</script>
<template>
  <div class="theatre">
    <template v-if="!mapOpen">
      <div class="scenes" aria-label="选择剧本">
        <button v-for="(s, i) in scripts" :key="s.name" :aria-pressed="i === current" @click="i !== current && open(i)">
          {{ s.name }}
        </button>
      </div>
      <div class="stage">
        <div class="setting">
          <span>{{ scene.name }}　/　{{ scene.time }}</span>
          <h2>{{ scene.title }}</h2>
          <svg viewBox="0 0 320 150" aria-hidden="true">
            <circle cx="229" cy="50" r="33" fill="#ffdc91" />
            <path fill="#34767b" d="M0 75Q52 30 125 90T270 68L320 51V150H0Z" />
            <path fill="#125058" d="M0 103Q85 58 160 101T320 88V150H0Z" />
            <path fill="#ffe6b9" d="M95 108L102 42H119L126 108Z" />
            <path fill="#ed8157" d="M91 36L110 21L130 36ZM98 70H123V81H98Z" />
            <path stroke="#ffdc91" stroke-width="7" d="M101 40H120" />
            <path fill="#062f40" d="M0 130Q80 81 155 112T320 122V150H0Z" />
          </svg>
        </div>
        <div class="dialogue">
          <div aria-live="polite">
            <small>{{ scene.role }}</small>
            <p>{{ scene.start }}</p>
            <template v-if="branch"
              ><p class="mine">{{ branch.line }}</p>
              <small>{{ scene.role }}</small>
              <p>{{ branch.reply }}</p></template
            >
            <template v-if="ending"
              ><p class="mine">{{ ending[0] }}</p>
              <small>{{ scene.role }}</small>
              <p>{{ ending[1] }}</p></template
            >
          </div>
          <template v-if="!ending">
            <strong>{{ branch ? '02 / 02' : '01 / 02' }}　你会怎么回应？</strong>
            <template v-if="!branch"
              ><button class="choice" v-for="(b, i) in scene.branches" :key="b.line" @click="open(current, i)">
                {{ b.line }}
              </button></template
            >
            <template v-else
              ><button class="choice" v-for="([line], i) in branch.endings" :key="line" @click="finish(i)">
                {{ line }}
              </button></template
            >
          </template>
          <template v-else>
            <strong>这条对话已记入成长图</strong>
            <div v-if="getAccessToken()">
              <small>仅发送剧本预设对白</small>
              <button :disabled="busy" @click="rewrite">{{ busy ? '改写中…' : 'AI 换个说法' }}</button>
              <p v-if="suggestion" role="status">{{ suggestion }}</p>
            </div>
            <small v-else>当前为预设对话。登录后可选择用 AI 改写最后一句。</small>
          </template>
          <div class="actions" v-if="branch">
            <button @click="open(current, ending ? first : undefined)">回到上一步</button>
            <button v-if="ending" @click="open(current)">从头再试</button>
            <button v-if="ending" class="cta" @click="emit('navigate', '成长图')">查看成长图 →</button>
          </div>
        </div>
      </div>
    </template>
    <template v-else>
      <h2>本次探索 · {{ history.length }} 条不同对话</h2>
      <p>
        {{
          history.length ? '点击末句，回看当时的选择和对方的回应。' : '选一个场景，完成两次回应，就能看到第一条分支。'
        }}
      </p>
      <div class="map">
        <div v-for="({ script, paths }, i) in archive" :key="script.name" class="island">
          <small>0{{ i + 1 }}　/　{{ script.name }}</small>
          <h3>{{ script.title }}</h3>
          <template v-for="(b, j) in script.branches" :key="b.line">
            <div class="fork" v-if="paths.some((p) => p.branch === j)">
              <strong>{{ b.line }}</strong>
              <button
                v-for="p in paths.filter((p) => p.branch === j)"
                :key="p.end"
                class="choice"
                @click="open(i, j, p.end)"
              >
                {{ b.endings[p.end]?.[0] }} ↗
              </button>
            </div>
          </template>
          <button @click="open(i)">{{ paths.length ? '再试一条路径' : '开始练习' }} →</button>
        </div>
      </div>
    </template>
  </div>
</template>
<style scoped>
.theatre {
  border: 1px solid var(--line);
  border-radius: 24px;
  padding: clamp(12px, 3vw, 32px);
  background: var(--surface);
  box-shadow: var(--shadow-md);
  line-height: 1.65;
}
button {
  cursor: pointer;
  color: var(--primary);
  background: transparent;
  border: 0;
  font: inherit;
  font-weight: 600;
  min-height: 44px;
  padding: 6px 10px;
  border-radius: 12px;
}
button:hover,
button:focus-visible,
button[aria-pressed='true'],
.mine {
  background: color-mix(in srgb, var(--primary) 11%, var(--surface));
}
.scenes,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 14px;
}
.scenes {
  margin-bottom: 18px;
  justify-content: center;
}
.stage,
.map {
  display: grid;
  grid-template-columns: 1fr 1.65fr;
  gap: clamp(16px, 3vw, 38px);
}
.setting {
  display: flex;
  flex-direction: column;
  background: linear-gradient(155deg, #062f40, #278c89);
  border-radius: 18px;
  color: #fff;
  overflow: hidden;
  padding-top: 26px;
}
.setting span,
.setting h2 {
  margin: 0 24px 16px;
  color: inherit;
}
.setting span {
  color: #ffdc91;
  font-size: 14px;
  letter-spacing: 1px;
}
.setting svg {
  width: 100%;
  margin-top: auto;
}
h2,
h3,
p {
  margin: 0 0 12px;
}
small {
  color: var(--ink-600);
  display: block;
  font-size: 14px;
}
.mine {
  padding: 10px 15px;
  margin-left: auto;
  width: fit-content;
  max-width: 92%;
  border-radius: 14px 14px 2px 14px;
}
.choice {
  border: 1px solid var(--line);
  display: block;
  text-align: left;
  width: 100%;
  padding: 12px 15px;
  margin-top: 10px;
}
.actions {
  margin-top: 14px;
}
.cta,
.cta:hover {
  background: var(--primary);
  color: white;
}
.map {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.island {
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 16px;
}
.fork {
  border-left: 2px solid var(--primary);
  padding-left: 14px;
  margin: 16px 0;
  font-size: 14px;
  position: relative;
}
.fork:before {
  content: '';
  position: absolute;
  top: 6px;
  left: -6px;
  width: 10px;
  height: 10px;
  background: var(--primary);
  border-radius: 50%;
}
@media (max-width: 760px) {
  .map,
  .stage {
    grid-template-columns: 1fr;
  }
  .setting {
    position: relative;
    padding: 16px 0;
  }
  .setting svg {
    position: absolute;
    width: 34%;
    right: 0;
    bottom: 0;
  }
  .setting span,
  .setting h2 {
    margin: 0 12px;
    max-width: 62%;
    font-size: 16px;
  }
  .setting span {
    font-size: 12px;
  }
  .scenes button {
    padding: 4px 6px;
  }
}
</style>
