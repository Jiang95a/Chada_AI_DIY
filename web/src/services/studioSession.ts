import { computed, ref, shallowRef, watch, onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useCanvasFlow } from './canvasFlow'
import { askAgent, extractJson, PLAN_SYSTEM_EXTRA } from './agent'
import { buildPlanPrompt, normalizePlan, planToDoc } from './planner'
import { contextFor, defaultGraph, type BoardGraph } from './boardGraph'
import { listBoards, readBoard, saveBoard, downloadBoard, type BoardRecord } from './studioVault'
import { encodeStudioFile, type StudioFile } from './studioFile'
import type { Doc } from '@/types/editor'
import { getAccessToken } from './http'
import { hasCareWords } from './traceParser'

interface Snapshot {
  file: StudioFile
  label: string
  time: number
}
const clone = <T>(data: T): T => JSON.parse(JSON.stringify(data))
export function useStudioSession() {
  const auth = useAuthStore()
  const router = useRouter()
  const owner = computed(() => auth?.user?.id ?? '')
  const flow = useCanvasFlow()
  const graph = ref<BoardGraph>(defaultGraph())
  const { brief, context, title, accepted, current, plan, blocked, replace } = flow
  const info = ref(''),
    source = ref('本地模板'),
    dirty = ref(false),
    aiBusy = ref(false)
  const fileRef = shallowRef<BoardRecord>()
  const proposal = shallowRef<{ doc: Doc; summary: string; stages: { name: string; detail: string; ms: number }[] }>()
  const history = shallowRef<Snapshot[]>([]),
    cursor = ref(-1)
  let version = 0,
    restoring = false,
    timer: number | undefined,
    checkpoint: number | undefined,
    closed = false
  const bundle = (): StudioFile => ({
    brief: brief.value,
    title: title.value,
    scene: plan.value?.scene || '校园活动',
    accepted: accepted.value,
    graph: graph.value,
    doc: current.value ? (plan.value?.doc ?? null) : null,
  })
  function note(label: string) {
    window.clearTimeout(checkpoint)
    const next = { file: clone(bundle()), label, time: Date.now() }
    const prior = history.value.slice(0, cursor.value + 1)
    if (prior.length && JSON.stringify(prior[prior.length - 1]!.file) === JSON.stringify(next.file)) return
    history.value = [...prior, next].slice(-16)
    cursor.value = history.value.length - 1
  }
  function save(copy = false) {
    window.clearTimeout(timer)
    if (blocked.value) {
      info.value = '已暂停自动保存，请检查输入。'
      return false
    }
    if (!copy && fileRef.value && !current.value && readBoard(fileRef.value.content).doc) copy = true
    if (!owner.value) {
      info.value = '未确认账号，仅在此页编辑，可导出文件。'
      return false
    }
    try {
      fileRef.value = saveBoard(owner.value, bundle(), copy ? undefined : fileRef.value)
      dirty.value = false
      if (
        !closed &&
        router.currentRoute?.value.path === '/canvas' &&
        router.currentRoute.value.query.board !== fileRef.value.id
      ) {
        void router.replace({ path: '/canvas', query: { ...router.currentRoute.value.query, board: fileRef.value.id } })
      }
      if (!aiBusy.value && !proposal.value) info.value = '已保存到本机'
      return true
    } catch (e) {
      info.value =
        e instanceof Error && e.message.includes('其他窗口')
          ? e.message
          : '保存失败，请导出备份并检查存储空间或文件内容'
      return false
    }
  }
  function changed() {
    if (restoring) return
    dirty.value = true
    window.clearTimeout(timer)
    window.clearTimeout(checkpoint)
    checkpoint = window.setTimeout(() => note('编辑画布'), 650)
    if (owner.value)
      timer = window.setTimeout(() => {
        if (fileRef.value && !current.value && readBoard(fileRef.value.content).doc) {
          info.value = '需求已改动，原方案已保留。重新运行或另存副本。'
          return
        }
        save()
      }, 850)
  }
  watch(
    () => contextFor(graph.value),
    (v) => {
      context.value = v
    },
    { flush: 'sync' }
  )
  watch(
    [brief, title, context, current],
    () => {
      version++
      proposal.value = undefined
      aiBusy.value = false
      if (!plan.value) source.value = '等待规划'
    },
    { flush: 'sync' }
  )
  watch([graph, brief, title, accepted, current], changed, { deep: true, flush: 'sync' })
  function restore(file: StudioFile, label: string) {
    restoring = true
    version++
    aiBusy.value = false
    proposal.value = undefined
    try {
      graph.value = clone(file.graph) as BoardGraph
      brief.value = ''
      brief.value = file.brief
      if (file.doc) {
        replace(clone(file.doc), file.scene, label, file.accepted)
      } else title.value = file.title
      source.value = label
    } finally {
      restoring = false
    }
  }
  function step(to: number) {
    if (to === cursor.value - 1 && JSON.stringify(history.value[cursor.value]?.file) !== JSON.stringify(bundle())) {
      note('编辑画布')
      to = cursor.value - 1
    }
    const snap = history.value[to]
    if (!snap) return
    restore(snap.file, snap.label)
    cursor.value = to
    changed()
    window.clearTimeout(checkpoint)
  }
  function run() {
    flow.run()
    if (!flow.plan.value?.reason || source.value === '等待规划') source.value = '本地模板'
    note('重新规划')
  }
  function decision() {
    flow.toggleDecision()
    note(accepted.value ? '采纳与复测' : '撤销采纳')
  }
  function edit(doc: Doc, label: string) {
    note('修改前')
    replace(doc, plan.value?.scene || '校园活动', label)
    source.value = label
    note(label)
  }
  function acceptAI() {
    if (proposal.value) edit(proposal.value.doc, 'AI 方案')
  }
  async function generate() {
    if (aiBusy.value || blocked.value || !brief.value.trim()) return
    const id = ++version,
      token = getAccessToken()
    aiBusy.value = true
    proposal.value = undefined
    info.value = '正在生成备选方案…'
    try {
      const prompt = buildPlanPrompt([brief.value.trim(), context.value].filter(Boolean).join('\n'))
      const reply = await askAgent(prompt, { systemExtra: PLAN_SYSTEM_EXTRA })
      if (closed || version !== id) return
      if (token !== getAccessToken()) throw Error()
      const report = reply.execution
      if (reply.flags.length || !report || !Number.isInteger(report.model_calls) || report.model_calls < 1)
        throw Error()
      const parsed = normalizePlan(extractJson(reply.reply))
      if (!parsed) throw Error()
      const doc = planToDoc(parsed)
      if (hasCareWords(doc.title)) throw Error()
      const safe = readBoard(encodeStudioFile({ ...bundle(), doc, title: doc.title, accepted: false })).doc
      if (!safe) throw Error()
      const retrieval = {
        matched: `带入 ${reply.ragHits} 条资料`,
        failed: '检索失败',
        empty: '未命中资料',
        skipped: '未执行检索',
        disabled: '知识库未启用',
      }[report.retrieval]
      // 只保留展示所需的计数和工具名，不把工具返回内容写进画布。
      proposal.value = {
        doc: safe,
        summary: `本次生成 · 服务端耗时 ${reply.latencyMs} ms`,
        stages: [
          { name: '上下文准备', detail: retrieval || '未报告检索状态', ms: report.preparation_ms },
          {
            name: '规划与工具',
            detail:
              `模型 ${report.model_calls} 次 · 工具 ${reply.toolCalls.length} 次 ${reply.toolCalls.map((t) => t.name).join(' → ')}`.trim(),
            ms: report.graph_ms,
          },
          {
            name: '输出检查',
            detail: report.document_ready ? '已返回完整文档' : '前端按方案组装',
            ms: report.review_ms,
          },
        ],
      }
      info.value = '方案已返回，待你确认'
    } catch {
      if (id === version) info.value = '未获得可用的 AI 方案，原稿未变。可重试或使用本地规划。'
    } finally {
      if (id === version) aiBusy.value = false
    }
  }
  function cancel() {
    version++
    aiBusy.value = false
    proposal.value = undefined
    info.value = '已忽略本次结果'
  }
  function download() {
    try {
      downloadBoard(bundle())
      info.value = '已导出画布文件'
    } catch {
      info.value = '暂时无法导出，请检查文档与连接。'
    }
  }
  async function upload(file: File) {
    const id = version,
      account = owner.value
    try {
      if (file.size > 4194304) throw Error()
      const input = readBoard(await file.text())
      if (closed || id !== version || account !== owner.value) return
      if (!window.confirm('作为新画布打开？当前未导出的修改请先保存。导入后需重新确认方案。')) return
      if (dirty.value && owner.value && !save()) return
      restore({ ...input, accepted: false }, '导入副本')
      fileRef.value = undefined
      history.value = []
      cursor.value = -1
      note('导入副本')
      info.value = '导入成功'
      changed()
    } catch {
      info.value = '无法导入：请选择有效的心屿画布文件（不超过 4 MiB）'
    }
  }
  function open() {
    const id = router.currentRoute?.value.query.board ?? new URLSearchParams(window.location.search).get('board')
    if (id && owner.value) {
      try {
        const record = listBoards(owner.value).find((r) => r.id === id)
        if (!record) throw Error()
        restore(readBoard(record.content), '本机存档')
        fileRef.value = record
        info.value = '本机存档已恢复'
      } catch {
        info.value = '无法打开此画布，原存档未被覆盖'
      }
    }
    note(fileRef.value ? '本机存档' : '初始方案')
  }
  function flush() {
    if (dirty.value && owner.value) save(!!fileRef.value && !current.value)
  }
  function warn(e: BeforeUnloadEvent) {
    flush()
    if (dirty.value) {
      e.preventDefault()
      e.returnValue = ''
    }
  }
  watch(
    owner,
    () => {
      window.clearTimeout(timer)
      window.clearTimeout(checkpoint)
      fileRef.value = undefined
      dirty.value = false
      history.value = []
      cursor.value = -1
      restore({ brief: '', title: '', doc: null, graph: defaultGraph(), accepted: false, scene: '校园活动' }, '新画布')
      info.value = ''
      open()
    },
    { flush: 'sync' }
  )
  onMounted(() => {
    open()
    window.addEventListener('beforeunload', warn)
    window.addEventListener('pagehide', flush)
  })
  onBeforeUnmount(() => {
    closed = true
    version++
    window.clearTimeout(timer)
    window.clearTimeout(checkpoint)
    flush()
    window.removeEventListener('beforeunload', warn)
    window.removeEventListener('pagehide', flush)
  })
  return {
    ...flow,
    graph,
    info,
    dirty,
    source,
    aiBusy,
    fileRef,
    proposal,
    history,
    cursor,
    note,
    step,
    save,
    run,
    decision,
    edit,
    acceptAI,
    generate,
    cancel,
    download,
    upload,
  }
}
