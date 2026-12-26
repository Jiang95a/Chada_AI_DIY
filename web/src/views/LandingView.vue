<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import Icon from '@/components/ui/Icon.vue'
import TracePulseCard from '@/components/public/TracePulseCard.vue'
import { listPublicActivities, type PublicActivitySummary } from '@/services/public'
import { useProjectStore } from '@/stores/projects'
import { emptyTrace, type ParticipantTrace } from '@/types/trace'
import NightLine from '@/components/public/NightLine.vue'
import IslandStage from '@/components/public/IslandStage.vue'
import { coverForProject, uniqueCoversForProjects } from '@/utils/projectCover'

const route = useRoute()
const night = ref(false)
const paused = ref(false)
const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')
const reduced = ref(reduce?.matches ?? false)
function syncMotion() {
  reduced.value = reduce?.matches ?? false
}
onMounted(() => reduce?.addEventListener?.('change', syncMotion))
onBeforeUnmount(() => reduce?.removeEventListener?.('change', syncMotion))
const projectStore = useProjectStore()
const activities = ref<PublicActivitySummary[]>([])
const activitiesLoading = ref(true)
const offline = ref(false)

const visibleActivities = computed(() => activities.value.slice(0, 3))
const activityCovers = computed(() =>
  uniqueCoversForProjects(
    visibleActivities.value.map((activity) => ({
      id: activity.slug,
      title: activity.title,
      description: activity.description,
      activityType: activity.activityType,
      coverTone: activity.coverTone,
    }))
  )
)

function keepsFor(activity: PublicActivitySummary): string {
  const text = `${activity.title} ${activity.description ?? ''} ${activity.activityType ?? ''}`
  if (/招新|加入|社团/.test(text)) return '一次被看见的选择'
  if (/打卡|21 天|练习|连续/.test(text)) return '一段连续记录'
  if (/问答|知识|科普|测试/.test(text)) return '一次自我校准'
  if (/游园|压力|放松|心晴/.test(text)) return '一张压力地图'
  if (/职规|生涯|职业|方向/.test(text)) return '一条方向线索'
  return '一段只属于你的记录'
}

const demoNow = Date.now()
const demoTraces: ParticipantTrace[] = [
  {
    ...emptyTrace('demo', '', 'mental'),
    summary: '最近睡眠不太好，想先把自己缓下来。',
    change: '从「压力」到「睡眠」',
    tags: [
      { content: '压力', source: 'auto' as const, createdAt: demoNow - 9 * 86400000 },
      { content: '睡眠', source: 'auto' as const, createdAt: demoNow - 2 * 86400000 },
      { content: '家庭', source: 'auto' as const, createdAt: demoNow - 3600000 },
    ],
    sessionContext: {
      currentHint: '今晚先只改一件事：把手机放到够不着的地方。',
      availablePaths: ['sleep', 'breathe', 'note'],
    },
    history: [
      { at: demoNow - 9 * 86400000, kind: 'input' as const, tags: ['压力'], summary: '期末压力很大' },
      { at: demoNow - 5 * 86400000, kind: 'input' as const, tags: ['压力', '睡眠'], summary: '晚上老是睡不着' },
      { at: demoNow - 2 * 86400000, kind: 'input' as const, tags: ['睡眠'], summary: '睡得不太好' },
      {
        at: demoNow - 3600000,
        kind: 'input' as const,
        tags: ['睡眠', '家庭'],
        summary: '家里问起来有点烦',
        change: '从「压力」到「睡眠」',
      },
    ],
    updatedAt: demoNow,
  },
]

function coverImageFor(activity: PublicActivitySummary): string {
  return (
    activityCovers.value.get(activity.slug) ??
    coverForProject({
      id: activity.slug,
      title: activity.title,
      description: activity.description,
      activityType: activity.activityType,
      coverTone: activity.coverTone,
    })
  )
}

async function loadActivities(): Promise<void> {
  activitiesLoading.value = true
  try {
    const remote = await listPublicActivities({ pageSize: 12 })
    activities.value = remote
  } catch {
    offline.value = true
    activities.value = []
  }

  if (offline.value) {
    const local = projectStore.projects
      .filter((project) => project.status === 'published')
      .map((project) => ({
        slug: project.publicSlug || project.document.slug,
        title: project.document.title,
        description: project.type,
        activityType: project.type,
        coverTone: project.coverTone,
        coverCode: project.coverCode,
        coverTitle: project.coverTitle,
        status: project.status,
        updatedAt: new Date(project.document.updatedAt).toISOString(),
      }))
    activities.value = local
  }
  activitiesLoading.value = false
}

onMounted(() => {
  void loadActivities()
})
</script>

<template>
  <main class="landing-page">
    <NightLine />
    <section
      v-if="route.hash === '#island'"
      id="island"
      class="coast"
      :class="{ night, paused: paused || reduced }"
      data-enter
    >
      <div class="sky" aria-hidden="true">
        <div class="disc"></div>
        <template v-if="night"
          ><i
            v-for="i in 44"
            :key="i"
            :style="{ left: ((i * 37) % 100) + '%', top: ((i * i * 7) % 100) + '%', opacity: ((i % 4) + 1) / 5 }"
          ></i
        ></template>
        <svg v-else viewBox="0 0 132 56" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M4 22Q17 23 20 32Q23 20 37 16M57 8Q67 6 73 14Q74 6 86 3M90 46Q98 46 102 51Q104 43 113 40" />
        </svg>
      </div>
      <svg class="bay" aria-hidden="true" viewBox="0 0 1500 420" preserveAspectRatio="none">
        <path
          fill="#8cbac4"
          opacity=".45"
          d="M0 94Q80 15 182 75T419 102L702 121L997 85Q1200 110 1300 48T1500 47V160H0Z"
        />
        <path
          fill="#649ca8"
          opacity=".35"
          d="M0 80Q120 76 170 109T589 134L900 133Q1200 95 1260 107Q1380 61 1500 74V160H0Z"
        />
        <defs>
          <linearGradient id="waves" x1="0" y1="0" x2="0" y2="1">
            <stop stop-color="#c2e8e6" />
            <stop offset="1" stop-color="#80c6cb" />
          </linearGradient>
        </defs>
        <path d="M0 137H1500V420H0Z" fill="url(#waves)" />
        <path
          v-for="n in 75"
          :key="n"
          :d="'M' + ((n * 307) % 1510) + ' ' + (140 + ((n * n * 13) % 279)) + 'h' + (12 + ((n * 53) % 60))"
          stroke="white"
          stroke-linecap="round"
          :stroke-width="1 + (n % 3)"
          opacity=".48"
        />
      </svg>
      <div class="inner">
        <div class="hero-copy">
          <div class="ambience">
            <span class="kicker"><i /> 心屿同行 · 海岛支线</span>
            <div class="sky-controls">
              <button type="button" :aria-pressed="night" aria-label="海岛夜景" @click="night = !night">
                {{ night ? '☀ 日景' : '☾ 夜景' }}
              </button>
              <button
                v-if="!reduced"
                type="button"
                :aria-pressed="paused"
                aria-label="暂停海岛动效"
                @click="paused = !paused"
              >
                {{ paused ? '播放动效' : '暂停动效' }}
              </button>
            </div>
          </div>
          <h2 class="island-title">沿着海岸，<br />找到你的<em>下一站</em>。</h2>
          <p>选一处地标，去小屋练习对话，到灯塔寻找支持，或在码头回看自己的轨迹。</p>
          <div class="actions">
            <RouterLink class="prime" to="/experience">体验报名沙盘 <Icon name="arrow-right" :size="19" /></RouterLink
            ><RouterLink to="/">返回夜行线 ↑</RouterLink>
          </div>
        </div>
        <IslandStage class="map" :night="night" :paused="paused || reduced" />
      </div>
      <a href="#nearby" class="scroll-more"><Icon name="down" :size="17" /> 近期活动</a>
    </section>

    <section id="nearby" class="activities-section">
      <header>
        <div>
          <span>UPCOMING TOGETHER</span>
          <h2>近期活动</h2>
          <p>社团、展览、竞赛和校园支持，都在这里。</p>
        </div>
        <RouterLink to="/campus">查看全部 <Icon name="arrow-right" :size="15" /></RouterLink>
      </header>

      <p v-if="offline" class="data-origin">
        未连接到活动服务，当前仅展示本机缓存或示例。<RouterLink to="/campus">去活动广场重试</RouterLink>
      </p>
      <p v-if="activitiesLoading" class="activity-empty">正在加载近期活动…</p>

      <div
        v-else-if="visibleActivities.length"
        class="activity-grid"
        :class="{ 'is-compact': visibleActivities.length < 3 }"
      >
        <RouterLink
          v-for="(activity, index) in visibleActivities"
          :key="activity.slug"
          :to="`/p/${activity.slug}`"
          class="activity-card"
          :class="[`activity-card--${index + 1}`, `tone-${activity.coverTone || 'read'}`]"
        >
          <img class="activity-cover" :src="coverImageFor(activity)" alt="" loading="lazy" />
          <span class="activity-type">{{ activity.activityType || '校园活动' }}</span>
          <div>
            <small>0{{ index + 1 }}</small>
            <strong>{{ activity.title }}</strong>
            <p>{{ activity.description || '查看活动详情与参与方式。' }}</p>
            <span class="activity-keeps">会留下：{{ keepsFor(activity) }}</span>
          </div>
          <span class="activity-open">了解活动 <Icon name="arrow-right" :size="14" /></span>
        </RouterLink>
      </div>

      <div v-else class="activity-empty">
        <p>近期还没有发布的活动。</p>
        <RouterLink to="/campus">去活动广场看看 <Icon name="arrow-right" :size="14" /></RouterLink>
      </div>
    </section>

    <section class="trace-section">
      <div class="trace-copy">
        <span>MY TRACE · 个人轨迹</span>
        <h2>你不是每场活动，<br />都从零开始。</h2>
        <p>参加过的活动会留下标签、摘要和变化。下次打开，先看到上次那句话；想回看时，也知道自己是怎么走过来的。</p>
        <RouterLink to="/trace">看看我的轨迹 <Icon name="arrow-right" :size="15" /></RouterLink>
      </div>
      <div class="trace-demo">
        <TracePulseCard :traces="demoTraces" :show-link="false" />
        <small>示意：一名参与者 14 天的记录，只有本人能看到。</small>
      </div>
    </section>
  </main>
</template>

<style scoped>
.landing-page {
  color: var(--ink-900);
  overflow: clip;
}
.coast {
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: center;
  min-height: calc(100svh - 76px);
  background:
    radial-gradient(ellipse at 10% 55%, #fcfcec 0%, #fbfcf1a6 30%, transparent 62%),
    linear-gradient(180deg, #addff4, #e5f7f9 48%, #fff6d9 65%, #a2dbe6);
  color: #113744;
}
.coast::before {
  content: '';
  z-index: -1;
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 32% 18%, #ffffffb5 1%, transparent 19%),
    radial-gradient(ellipse at 92% 30%, #fff9 1%, transparent 18%);
}
.bay {
  width: 100%;
  position: absolute;
  bottom: 0;
  height: 53%;
  z-index: -2;
}
.coast::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 8% 54%, #f6fbed 1%, #f4fcec96 30%, transparent 55%);
  z-index: -1;
}
.inner,
.activities-section,
.trace-section {
  width: min(90%, 1320px);
  margin: auto;
}
.inner {
  display: grid;
  grid-template-columns: 42% 58%;
  align-items: center;
  padding: 16px 0 50px;
}
.kicker,
.activities-section header span,
.trace-copy > span {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  letter-spacing: 0.17em;
  font-weight: 600;
  color: #23636a;
}
.kicker i {
  width: 27px;
  height: 2px;
  background: currentColor;
}
.hero-copy {
  position: relative;
  z-index: 1;
  animation: land 0.7s ease-out both;
}
.island-title,
h2,
p {
  margin: 0;
}
.island-title {
  font-size: clamp(36px, 4.4vw, 70px);
  font-weight: 700;
  line-height: 1.24;
  letter-spacing: -0.055em;
  margin: 25px 0;
}
.island-title em {
  color: #087e7b;
  font-style: normal;
}
p {
  font-size: clamp(15px, 1.2vw, 18px);
  line-height: 1.85;
  color: var(--ink-600);
}
.hero-copy p {
  max-width: 26em;
  color: #345464;
  text-wrap: pretty;
}
.actions {
  display: flex;
  gap: 14px;
  margin-top: 36px;
  flex-wrap: wrap;
}
.actions a,
.activity-empty a,
.trace-copy a,
.activities-section header a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 52px;
  padding: 0 24px;
  border-radius: 40px;
  background: #ffffffdf;
  color: #144652;
  font-weight: 600;
  font-size: 15px;
  transition:
    transform 0.25s,
    box-shadow 0.25s;
}
.actions .prime,
.activity-empty a,
.trace-copy a {
  background: #0a505a;
  color: white;
  box-shadow: 0 6px 16px #0a505a20;
}
.actions a:hover,
.trace-copy a:hover,
.activity-card:hover,
.activities-section header a:hover {
  transform: translateY(-3px);
  box-shadow: 0 9px 24px #17424e21;
}
.actions a:active {
  transform: translateY(1px);
}
.map {
  width: 105%;
  margin-left: -2%;
  animation: land 1s ease-out both;
}
.scroll-more {
  display: flex;
  align-items: center;
  gap: 10px;
  position: absolute;
  bottom: 26px;
  left: max(5%, calc((100% - 1320px) / 2));
  color: #153e4e;
  min-height: 44px;
  font-size: 14px;
}
.activities-section,
.trace-section {
  min-height: 85svh;
  display: flex;
  justify-content: center;
  flex-direction: column;
  gap: 38px;
  padding: 78px 0;
  scroll-margin-top: 70px;
}
.activities-section header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  flex-wrap: wrap;
}
h2 {
  font-size: clamp(30px, 3.2vw, 48px);
  line-height: 1.32;
  letter-spacing: -0.045em;
  margin: 12px 0 16px;
}
.activity-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 24px;
}
.activity-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 15px;
  background: var(--surface);
  border-radius: 24px;
  overflow: hidden;
  transition:
    transform 0.24s,
    box-shadow 0.24s;
  padding-bottom: 20px;
  border: 1px solid var(--line);
}
.activity-card img {
  width: 100%;
  aspect-ratio: 1.8;
  object-fit: cover;
  transition: transform 0.35s;
}
.activity-card:hover img {
  transform: scale(1.025);
}
.activity-type {
  position: absolute;
  top: 18px;
  left: 18px;
  background: white;
  padding: 7px 14px;
  border-radius: 20px;
  font-size: 13px;
}
.activity-card > div,
.activity-open {
  padding: 0 22px;
}
.activity-card strong {
  display: block;
  font-size: 22px;
  line-height: 1.4;
  margin: 6px 0;
}
.activity-card p {
  font-size: 15px;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.activity-keeps,
.activity-open {
  font-size: 14px;
  display: flex;
  gap: 12px;
  align-items: center;
  color: var(--primary);
  margin-top: 12px;
}
.activity-open {
  margin-top: auto;
}
.activity-empty {
  background: var(--surface-mist);
  padding: 50px 30px;
  border-radius: 25px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}
.trace-section {
  display: grid;
  grid-template-columns: 0.85fr 1.15fr;
  align-items: center;
  border-top: 1px solid var(--line);
  gap: 6vw;
}
.trace-demo {
  min-width: 0;
}
.trace-demo small {
  display: block;
  color: var(--ink-600);
  margin-top: 12px;
}
.trace-copy a {
  margin-top: 30px;
}
@keyframes land {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (max-width: 1000px) {
  .actions a {
    padding: 0 16px;
    font-size: 14px;
  }
  .activity-grid {
    gap: 12px;
  }
}
@media (max-width: 820px) {
  .coast {
    min-height: calc(100svh - 64px);
    padding: 26px 0 48px;
  }
  .inner {
    display: flex;
    flex-direction: column;
    padding: 0;
    gap: 22px;
  }
  .hero-copy {
    text-align: center;
  }
  .island-title {
    font-size: clamp(34px, 8.3vw, 50px);
    margin: 12px 0 18px;
  }
  .hero-copy p {
    font-size: 15px;
  }
  .kicker i,
  .scroll-more {
    display: none;
  }
  .actions {
    justify-content: center;
    margin-top: 20px;
    gap: 8px;
  }
  .actions a {
    font-size: 14px;
    min-height: 46px;
    padding: 0 15px;
  }
  .map {
    width: min(100%, 530px);
    margin: 0;
  }
  .bay {
    height: 46%;
  }
  .activities-section,
  .trace-section {
    min-height: auto;
    padding: 56px 0;
    gap: 24px;
  }
  .activity-grid,
  .trace-section {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 355px) {
  .actions a {
    padding: 0 10px;
    gap: 3px;
    font-size: 13px;
  }
  .inner {
    width: 94%;
  }
}
.sky {
  position: absolute;
  inset: 0 0 65%;
  pointer-events: none;
  z-index: -1;
}
.disc {
  position: absolute;
  right: 9%;
  top: 25%;
  width: clamp(54px, 6vw, 94px);
  aspect-ratio: 1;
  background: #fff6d3;
  box-shadow:
    0 0 0 12px #fffbda44,
    0 0 68px 25px #fff4ba96;
  border-radius: 50%;
}
.sky svg {
  position: absolute;
  width: 10%;
  left: 46%;
  top: 35%;
  color: #366b7aa6;
  animation: glide 14s ease-in-out infinite alternate;
}
.sky i {
  position: absolute;
  width: 3px;
  height: 3px;
  background: #fff;
  border-radius: 50%;
  box-shadow: 0 0 8px 1px #ffffffe0;
}
.bay path[stroke] {
  animation: shimmer 6s ease-in-out infinite alternate;
}
.bay path:nth-child(3n) {
  animation-delay: -3s;
}
@keyframes glide {
  to {
    transform: translate(30px, -14px);
  }
}
@keyframes shimmer {
  to {
    opacity: 0.15;
    transform: translateX(18px);
  }
}
.paused .bay path,
.paused .sky svg {
  animation-play-state: paused;
}
.ambience,
.sky-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.sky-controls {
  gap: 2px;
  background: #ffffffa8;
  border: 1px solid #fff;
  border-radius: 32px;
  padding: 2px;
}
.sky-controls button {
  background: none;
  border: 0;
  color: #184657;
  min-height: 36px;
  font-size: 13px;
  font-weight: 600;
  border-radius: 24px;
  padding: 0 12px;
  cursor: pointer;
}
.sky-controls button:hover {
  background: #fff;
}
.coast :is(button, a):focus-visible {
  outline: 3px solid currentColor;
  outline-offset: 4px;
}
.coast.night {
  color: #fbfcff;
  background: linear-gradient(#07182f, #193b65 42%, #846280 69%, #33667a);
}
.night:before {
  background: radial-gradient(ellipse at 80% 32%, #2a81a64d, transparent 40%);
}
.night:after {
  background: radial-gradient(ellipse at 10% 64%, #0c2544dd, transparent 58%);
}
.night .bay {
  filter: brightness(0.44) hue-rotate(20deg) saturate(1.75);
}
.night .disc {
  background: #fff8df;
  box-shadow:
    0 0 0 12px #fffbda16,
    0 0 62px 18px #ffebb468;
}
.night .hero-copy p,
.night .scroll-more {
  color: #e6f3fc;
}
.night .kicker,
.night em {
  color: #99efdb;
}
.night .actions .prime {
  background: #9bf1da;
  color: #103d47;
}
.night .sky-controls {
  background: #132d4d;
  border-color: #ffffff50;
}
.night .sky-controls button {
  color: #f8fcff;
}
.night .sky-controls button:hover {
  background: #245772;
}
@media (max-width: 820px) {
  .ambience {
    justify-content: center;
  }
  .sky svg {
    display: none;
  }
  .disc {
    right: 3%;
    top: 95%;
    width: 54px;
  }
  .sky {
    height: 41%;
  }
  .kicker {
    font-size: 12px;
  }
  .night:after {
    background: linear-gradient(#061b3244, #061b3266, transparent);
  }
  .hero-copy {
    width: 100%;
  }
  .hero-copy p {
    margin: auto;
  }
  .actions a {
    padding: 0 12px;
    gap: 6px;
  }
  .sky-controls button {
    padding: 0 9px;
  }
}
@media (max-width: 390px) {
  .kicker {
    letter-spacing: 0;
  }
  .ambience {
    gap: 5px;
  }
  .sky-controls button {
    padding: 0 6px;
    font-size: 12px;
  }
  .actions a {
    padding: 0 8px;
    font-size: 13px;
    gap: 4px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .hero-copy,
  .map,
  .sky svg,
  .bay path[stroke] {
    animation: none;
  }
  .actions a {
    transition: none;
  }
}
</style>
