<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useSouvenirs } from '@/services/souvenirs'
import { journalDate, useJournal } from '@/services/journal'

const { id, state, tickets, footprints, consent, busy, result, range, generate, open, checkSession } = useJournal()
const { items, remove } = useSouvenirs()
const kinds = { poster: '海报', theatre: '剧场', activity: '活动' }
const keepsakes = computed(() => (state.value === 'ready' || (!id.value && state.value === 'guest') ? items.value : []))
const index = ref(0)
const deleting = ref('')
const notice = ref('')
const chapters = ['活动票根', '本机收藏', '足迹回看', 'AI 年鉴']
const sizes = [3, 3, 6, 1]
const pages = computed(() =>
  [tickets.value.length, keepsakes.value.length, footprints.value.length, 1].flatMap((count, chapter) => {
    const size = sizes[chapter]!
    return Array.from({ length: Math.max(1, Math.ceil(count / size)) }, (_, part) => ({
      chapter,
      start: part * size,
      end: (part + 1) * size,
    }))
  })
)
const page = computed(() => pages.value[index.value] ?? pages.value[0]!)
function jump(chapter: number) {
  index.value = pages.value.findIndex((p) => p.chapter === chapter)
}
watch(
  id,
  () => {
    index.value = 0
    deleting.value = notice.value = ''
  },
  { flush: 'sync' }
)
watch(index, () => {
  deleting.value = notice.value = ''
  consent.value = false
})
watch(pages, (next, prev) => {
  const previous = prev[index.value]
  if (!previous) return
  const same = next.filter((p) => p.chapter === previous.chapter)
  index.value = next.indexOf(same.find((p) => p.start === previous.start) ?? same[same.length - 1]!)
})
function discard() {
  checkSession()
  const key = deleting.value
  if (!keepsakes.value.some((item) => item.id === key)) return
  notice.value = remove(key) ? '已移除这张本机票根。' : '移除失败，请检查浏览器存储权限。'
  deleting.value = ''
}
function printPage() {
  checkSession()
  if (state.value === 'ready' || state.value === 'guest') window.print()
}
</script>

<template>
  <main class="journal">
    <header>
      <RouterLink to="/room">← 我的宿舍</RouterLink>
      <span>心屿同行 <b>✦</b> 夜行线</span>
      <RouterLink to="/sky">云上校园 ↗</RouterLink>
    </header>
    <div class="book">
      <aside>
        <div class="printmark">ISLAND NIGHT LINE <span>✳</span> JOURNAL</div>
        <h1>我的手账<span>。</span></h1>
        <div class="postcard" aria-hidden="true">
          <svg viewBox="0 0 420 222" fill="none">
            <rect width="420" height="222" fill="#172f50" />
            <circle cx="305" cy="86" r="56" fill="#ff906e" />
            <path d="M0 125 Q65 85 131 140 T276 135 Q345 84 420 130 V222 H0" fill="#426581" />
            <path d="M0 139 Q40 121 108 157 T247 144 Q310 114 420 160 V222 H0" fill="#263f61" />
            <g stroke="#f9ebce" stroke-width="1.4">
              <path d="M35 52h12m-6-6v12m126-22h8m-4-4v8m200 31h14m-7-7v14M91 87h8m-4-4v8" />
              <path d="M0 117 C60 114 90 29 168 75 S277 110 313 86" stroke-dasharray="4 6" />
              <circle cx="125" cy="62" r="5" fill="#ff906e" />
              <circle cx="313" cy="86" r="5" fill="#172f50" />
            </g>
            <path d="M0 187 L420 153 V222 H0" fill="#102443" />
            <g transform="translate(0 181) rotate(-4.6)">
              <path d="M0 0H425M40 0V50m100-50v50m100-50v50m100-50v50" stroke="#ff906e" stroke-width="3" />
              <g v-for="n in 3" :key="n" :transform="`translate(${n * 74 - 24},-31)`">
                <rect width="71" height="28" rx="5" fill="#fff0ce" />
                <rect y="19" width="71" height="5" fill="#f77953" />
                <rect v-for="i in 5" :key="i" :x="13 * i - 9" y="5" width="10" height="10" rx="2" fill="#294e6a" />
              </g>
              <path d="M272-3v-28h29q14 0 34 21v7" fill="#fff0ce" />
              <path d="M295-27h7l16 12h-23" fill="#294e6a" />
              <path d="M272-12h58l4 5h-62" fill="#f77953" />
            </g>
          </svg>
        </div>
        <nav aria-label="手账目录">
          <button
            v-for="(chapter, n) in chapters"
            :key="chapter"
            :aria-current="page.chapter === n ? 'page' : undefined"
            @click="jump(n)"
          >
            <small>0{{ n + 1 }}</small
            >{{ chapter }}<span>{{ page.chapter === n ? '●' : '○' }}</span>
          </button>
        </nav>
      </aside>
      <section aria-label="当前手账页">
        <div class="printmark">
          心屿同行 / 个人手账
          <span>{{ String(index + 1).padStart(2, '0') }} — {{ String(pages.length).padStart(2, '0') }}</span>
        </div>
        <article :key="index" aria-live="polite">
          <h2>{{ chapters[page.chapter] }}</h2>
          <p v-if="state === 'loading'" role="status">正在核对账号档案…</p>
          <div v-else-if="state === 'failed'" class="blank">
            <p>暂时无法确认档案归属，私人页面已合上。</p>
            <button @click="open">重新读取</button>
          </div>
          <template v-else-if="page.chapter === 1">
            <p>本机保存的纪念票 · 不代表报名或出席，不用于 AI</p>
            <p v-if="!keepsakes.length" class="blank">还没有收藏。下次遇见喜欢的海报或剧场，可以把纪念票夹在这里。</p>
            <div v-for="item in keepsakes.slice(page.start, page.end)" :key="item.id" class="ticket">
              <div>
                <small>{{ journalDate(item.at) }} · {{ kinds[item.kind] }}</small>
                <h3>{{ item.title }}</h3>
                <template v-if="deleting === item.id"
                  ><button @click="discard">确认移除</button> · <button @click="deleting = ''">取消</button></template
                >
                <button v-else @click="deleting = item.id">移除本机票根</button>
              </div>
              <RouterLink :to="item.url">回看 ↗</RouterLink>
            </div>
            <p role="status">{{ notice }}</p>
          </template>
          <div v-else-if="state === 'guest'" class="blank">
            <h3>把这一页留给你。</h3>
            <p>登录后才能打开账号票根、个人足迹和 AI 年鉴。访客模式不读取私人记录。</p>
            <RouterLink class="action" to="/login?redirect=/journal">登录打开手账 →</RouterLink>
            <button @click="jump(1)">查看本机收藏（{{ keepsakes.length }}）</button>
          </div>
          <template v-else-if="page.chapter === 0">
            <p>账号档案 · 共 {{ tickets.length }} 张，按最近参与时间排列</p>
            <p v-if="!tickets.length" class="blank">档案里还没有活动。参加活动后，第一张票根会出现在这里。</p>
            <div v-for="(ticket, n) in tickets.slice(page.start, page.end)" :key="n" class="ticket">
              <div>
                <small>{{ journalDate(ticket.at) }} · {{ ticket.label }}</small>
                <h3>{{ ticket.title }}</h3>
                <small v-if="ticket.count">共 {{ ticket.count }} 次</small>
              </div>
              <RouterLink v-if="ticket.url" :to="ticket.url">回看 ↗</RouterLink><span v-else>存根</span>
            </div>
          </template>
          <template v-else-if="page.chapter === 2">
            <p>本机当前账号 · 按活动列出最近更新和留存记录数，不展示原文。</p>
            <p v-if="!footprints.length" class="blank">这里还没有足迹。没有记录的日子，就让纸页留白。</p>
            <details v-for="(entry, n) in footprints.slice(page.start, page.end)" :key="n">
              <summary>
                <time>{{ journalDate(entry.at) }}</time> · {{ entry.count ? `留存 ${entry.count} 条记录` : '轨迹快照' }}
              </summary>
              <p>{{ entry.days.length ? '记录日期：' + entry.days.join('、') : '没有留存更早的记录日期。' }}</p>
            </details>
          </template>
          <template v-else>
            <p>近 365 天 · 当前账号云端记录，不是自然年统计</p>
            <small>{{ range }}</small>
            <div v-if="result?.status === 'crisis'" role="alert">
              <h3>先照顾好此刻的自己</h3>
              <p>{{ result.message || '请联系信任的人或专业支持。如有紧急危险，请立即联系当地急救服务。' }}</p>
              <p v-for="r in result.resources" :key="r.label">{{ r.label }} · {{ r.value }}</p>
            </div>
            <div v-else-if="result?.status === 'ok' && result.insight" class="reading">
              <h3>{{ result.insight.title }}</h3>
              <p v-for="finding in result.insight.findings" :key="finding.text">{{ finding.text }}</p>
              <p>{{ result.insight.change }}</p>
              <p>{{ result.insight.nextStep }}</p>
              <p>{{ result.insight.question }}</p>
              <small>AI 生成，仅供回看，不是诊断。{{ result.insight.limits }}</small>
            </div>
            <p v-else-if="busy" role="status">正在核对云端记录并整理年鉴…</p>
            <div v-else>
              <p v-if="result?.status === 'insufficient_data'">这段时间的记录不足，未生成年鉴。</p>
              <p v-else-if="result" role="alert">暂时无法生成年鉴。稍后可重新授权再试。</p>
              <div class="authorization">
                <h3>生成前，请先确认</h3>
                <p>
                  服务端会将活动、表单和工具记录的统计、日期、标题、类型与标签交给
                  AI，并保存分析结果。不提供摘要和变化原文，不上传本机收藏。不用于诊断。
                </p>
                <label><input v-model="consent" type="checkbox" /> 我同意本次联网 AI 分析</label>
                <button class="action" :disabled="!consent" @click="generate">生成我的年鉴 →</button>
              </div>
            </div>
          </template>
        </article>
        <footer>
          <button :disabled="index === 0" @click="index--">← 上一页</button>
          <button @click="printPage">打印本页 / PDF</button>
          <button :disabled="index === pages.length - 1" @click="index++">下一页 →</button>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped src="./journal.css"></style>
