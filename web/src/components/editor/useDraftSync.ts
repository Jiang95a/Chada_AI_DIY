import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/projects'
import { getDraft, putDraft } from '@/services/draft'
import { ApiError } from '@/services/http'
import type { Doc } from '@/types/editor'

export function useDraftSync() {
  const store = useEditorStore()
  const projects = useProjectStore()
  const projectId = ref('')
  const revision = ref(0)
  const local = ref(false)
  const state = ref<'loading' | 'missing' | 'ready' | 'pending' | 'saving' | 'saved' | 'failed' | 'conflict'>('loading')
  const ready = computed(() => Boolean(projectId.value))
  const label = computed(
    () =>
      ({
        loading: '正在打开',
        missing: '无法打开',
        ready: local.value ? '本地草稿' : '草稿已加载',
        pending: '待保存',
        saving: '保存中…',
        saved: local.value ? '已存本地' : '云端已保存',
        failed: local.value ? '本地保存失败' : '同步失败',
        conflict: '版本冲突',
      })[state.value]
  )

  let generation = 0
  let change = 0
  let timer: number | undefined
  let queued = -1
  let queue = Promise.resolve(true)
  let publication: Doc['published'] = null
  let slug = ''
  let persisted = false

  function clearTimer() {
    window.clearTimeout(timer)
    timer = undefined
  }

  // 同一份快照只入队一次。切换项目时先排空旧队列，再读取新项目的 revision。
  function save(checkRevision = false): Promise<boolean> {
    clearTimer()
    const id = projectId.value
    if (!id || state.value === 'conflict') return Promise.resolve(false)
    // 手动保存和防抖可复用结果；再次发布时必须校验其他窗口是否改过草稿。
    if (queued === change && (!checkRevision || state.value === 'saving')) return queue
    const version = change
    queued = version
    const snapshot = JSON.parse(JSON.stringify(store.doc)) as Doc
    const isLocal = local.value
    if (isLocal) store.savedAt = null
    store.saveNow()
    const localSaved = store.savedAt !== null
    state.value = 'saving'
    queue = queue.then(async () => {
      if (state.value === 'conflict') return false
      try {
        if (!isLocal) {
          const result = await putDraft(id, revision.value, snapshot)
          setRevision(id, result.revision)
        } else if (!localSaved) throw new Error('local storage')
        if (version === change) state.value = 'saved'
        return true
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) state.value = 'conflict'
        else if (version === change) state.value = 'failed'
        if (version === queued) queued = -1
        return false
      }
    })
    return queue
  }

  function setRevision(id: string, value: number) {
    revision.value = value
    const project = projects.getById(id)
    if (project && !local.value) project.draftRevision = value
  }

  function leave() {
    if (timer !== undefined) void save()
    projectId.value = ''
    generation++
  }

  async function load(requested: string) {
    leave()
    const token = generation
    await queue
    if (token !== generation) return
    state.value = 'loading'
    const cached =
      projects.getById(requested) ??
      projects.getBySlug(requested) ??
      (requested === 'demo' ? projects.getById('prj-heart-garden') : undefined)
    const isLocal = !!cached && /^prj[-_]/.test(cached.id) && cached.draftRevision === undefined
    const project = isLocal ? cached : await projects.refreshProject(cached?.id ?? requested)
    if (token !== generation) return
    if (!project) {
      state.value = 'missing'
      return
    }
    const draft = isLocal ? null : await getDraft(project.id).catch(() => null)
    if (token !== generation) return
    local.value = isLocal
    const document = draft?.document ?? project.document
    // 发布是项目状态，不能由旧草稿、模板或撤销快照决定。
    publication = project.status === 'published' ? (project.document.published ?? document.published) : null
    slug = project.publicSlug || publication?.slug || document.slug
    store.loadDocument(project.id, { ...document, slug, published: publication })
    publication = store.doc.published
    slug = store.doc.slug
    await nextTick()
    if (token !== generation) return
    setRevision(project.id, draft?.revision ?? project.draftRevision ?? 0)
    queued = -1
    change = 0
    persisted = false
    state.value = 'ready'
    projectId.value = project.id
  }

  function recordPublication() {
    publication = store.doc.published
    slug = store.doc.slug
    const project = projects.getById(projectId.value)
    if (project) {
      project.status = publication ? 'published' : 'unpublished'
      project.publicSlug = slug
      project.publicUrl = publication?.url
    }
    persisted = true
    store.saveNow()
  }

  function apply(next: Doc, meta?: { persisted?: boolean; revision?: number }) {
    persisted = !!meta?.persisted
    if (persisted && meta?.revision !== undefined) setRevision(projectId.value, meta.revision)
    store.applyDoc({ ...next, id: store.doc.id, slug, published: publication }, true)
  }

  watch(
    () => store.doc,
    (value) => {
      if (!ready.value) return
      if (value.published !== publication || value.slug !== slug) {
        value.published = publication
        value.slug = slug
        return
      }
      projects.saveDocument(projectId.value, value)
      clearTimer()
      change++
      if (persisted) {
        persisted = false
        state.value = 'saved'
        return
      }
      if (state.value === 'conflict') return
      state.value = 'pending'
      timer = window.setTimeout(() => void save(), 900)
    },
    { deep: true }
  )

  onBeforeUnmount(leave)
  return { projectId, revision, local, state, ready, label, load, save, apply, recordPublication }
}
