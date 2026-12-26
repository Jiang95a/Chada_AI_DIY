import { computed, ref, shallowRef, watch, onScopeDispose } from 'vue'
import { localDoc, personalizeDoc } from './planner'
import { assess, explain, relax } from './rehearsal'
import { hasCareWords } from './traceParser'
import type { Doc } from '@/types/editor'

// Only the structured document goes to the editor. Never attach the brief or AI transcript.
export function useCanvasFlow() {
  const brief = ref('校园摄影社秋季招新，周五在学生活动中心，限额 30 人，包含社团介绍和报名表')
  const plan = shallowRef<ReturnType<typeof localDoc>>()
  const original = shallowRef<Doc>()
  const report = shallowRef<Awaited<ReturnType<typeof explain>>>()
  const accepted = ref(false)
  const pending = ref(false)
  const failed = ref(false)
  const title = ref('')
  const blocked = computed(() => hasCareWords(brief.value) || hasCareWords(title.value) || hasCareWords(context.value))
  const before = computed(() => original.value && assess(original.value.pages))
  const proposed = computed(() => {
    const doc = original.value
    if (!doc || !before.value?.edits.length) return doc
    return { ...doc, pages: relax(doc.pages, before.value.edits) }
  })
  const current = computed(() => (accepted.value ? proposed.value : original.value))
  const result = computed(() => current.value && assess(current.value.pages))
  let epoch = 0
  function invalidateReview() {
    epoch++
    report.value = undefined
    pending.value = failed.value = false
  }
  function clearRun() {
    invalidateReview()
    accepted.value = false
    original.value = undefined
  }
  watch(
    brief,
    () => {
      clearRun()
      plan.value = undefined
      title.value = ''
    },
    { flush: 'sync' }
  )
  watch(title, clearRun, { flush: 'sync' })
  onScopeDispose(invalidateReview)
  const context = ref('')
  watch(
    context,
    () => {
      clearRun()
      plan.value = undefined
      title.value = ''
    },
    { flush: 'sync' }
  )
  function replace(doc: Doc, scene: string, reason: string, confirmed = false) {
    clearRun()
    title.value = doc.title
    plan.value = { doc, scene, reason }
    original.value = doc
    accepted.value = confirmed
  }
  function run() {
    clearRun()
    if (blocked.value || !brief.value.trim()) return
    if (!plan.value) {
      plan.value = localDoc([brief.value.trim(), context.value].filter(Boolean).join('，'))
      title.value = plan.value.doc.title
    }
    if (!title.value.trim()) return
    const copy: Doc = JSON.parse(JSON.stringify(plan.value.doc))
    original.value = copy.title === title.value.trim() ? copy : personalizeDoc(copy, title.value, copy.meta.org)
    plan.value = { ...plan.value, doc: original.value }
  }
  async function review() {
    if (!result.value || pending.value) return
    invalidateReview()
    const ticket = epoch
    pending.value = true
    try {
      // explain serializes only fixed personas, reachability and conflict counts.
      const answer = await explain(result.value.runs)
      if (ticket === epoch) report.value = answer
    } catch {
      if (ticket === epoch) failed.value = true
    } finally {
      if (ticket === epoch) pending.value = false
    }
  }
  function toggleDecision() {
    if (!current.value) return
    invalidateReview()
    accepted.value = !accepted.value
  }
  run()
  return {
    brief,
    context,
    replace,
    title,
    plan,
    blocked,
    current,
    result,
    before,
    accepted,
    pending,
    failed,
    report,
    run,
    review,
    toggleDecision,
  }
}
