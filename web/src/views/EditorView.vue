<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, useRoute } from 'vue-router'
import Icon from '@/components/ui/Icon.vue'
import PagesPanel from '@/components/editor/PagesPanel.vue'
import PalettePanel from '@/components/editor/PalettePanel.vue'
import TemplatePanel from '@/components/editor/TemplatePanel.vue'
import InspectorPanel from '@/components/editor/InspectorPanel.vue'
import AiPanel from '@/components/editor/AiPanel.vue'
import PhoneScreen from '@/components/editor/PhoneScreen.vue'
import CreateModal from '@/components/modals/CreateModal.vue'
import PreviewModal from '@/components/modals/PreviewModal.vue'
import PublishModal from '@/components/modals/PublishModal.vue'
import AuditModal from '@/components/modals/AuditModal.vue'
import { useEditorStore } from '@/stores/editor'
import { useProjectStore } from '@/stores/projects'
import { useToast } from '@/composables/useToast'
import { formatTime } from '@/utils/misc'
import type { BlockType, Doc } from '@/types/editor'
import { getDraft, putDraft } from '@/services/draft'
import { ApiError } from '@/services/http'
import { loadTemplateDocument } from '@/services/templates'

type LeftTab = 'pages' | 'components' | 'templates'
type RightTab = 'props' | 'style' | 'ai'
type CreateTab = 'ai' | 'template' | 'poster'

const route = useRoute()
const store = useEditorStore()
const projectStore = useProjectStore()
const toast = useToast()
const { doc, currentPage, blockCount, saving, savedAt, canUndo, canRedo, issueSummary } = storeToRefs(store)

const mobilePane = ref('canvas')
const leftTab = ref<LeftTab>('pages')
const rightTab = ref<RightTab>('props')
const createOpen = ref(false)
const createTab = ref<CreateTab>('ai')
const previewOpen = ref(false)
const publishOpen = ref(false)
import RehearsalBoard from '@/components/RehearsalBoard.vue'
const rehearsal = ref<HTMLDialogElement>()
function acceptRehearsal(pages: Doc['pages']) {
  store.applyDoc({ ...store.doc, pages }, true)
  rehearsal.value?.close()
  toast.pushToast('草稿已更新，可在编辑器撤销', 'success')
}
const auditOpen = ref(false)
const deviceWidth = ref(390)
const activeProjectId = ref('')
const draftRevision = ref(0)
const saveConflict = ref(false)
let syncReady = false
let suppressNextRemoteSave = false
let remoteSaveTimer: number | undefined
let remoteSaveQueue: Promise<boolean> = Promise.resolve(true)

const requestedProjectId = computed(() => String(route.params.projectId ?? ''))

async function loadRequestedProject(): Promise<void> {
  let localProject =
    projectStore.getById(requestedProjectId.value) ??
    projectStore.getBySlug(requestedProjectId.value) ??
    (requestedProjectId.value ? await projectStore.refreshProject(requestedProjectId.value) : undefined) ??
    projectStore.projects[0]
  if (!localProject) return
  const project = (await projectStore.refreshProject(localProject.id)) ?? localProject
  activeProjectId.value = project.id
  let document = project.document
  try {
    const draft = await getDraft(project.id)
    draftRevision.value = draft.revision
    document = draft.document
    saveConflict.value = false
  } catch {
    draftRevision.value = project.draftRevision ?? 0
  }
  store.loadDocument(project.id, document)
  syncReady = true
}

watch(requestedProjectId, loadRequestedProject, { immediate: true })

watch(
  doc,
  (value) => {
    if (!syncReady || !activeProjectId.value) return
    // 先写内存：界面立刻响应，不必等防抖的远端保存。
    // 真正落库由下面的 saveDraftRemote()（900ms 防抖 + 串行队列）负责，
    // 它自己也会回写 draftRevision，所以这里不再另起一次请求。
    projectStore.saveDocument(activeProjectId.value, value)
    if (suppressNextRemoteSave) {
      suppressNextRemoteSave = false
      return
    }
    if (remoteSaveTimer !== undefined) window.clearTimeout(remoteSaveTimer)
    remoteSaveTimer = window.setTimeout(() => {
      void saveDraftRemote(value)
    }, 900)
    const project = projectStore.getById(activeProjectId.value)
    if (!project) return
    if (value.published && project.status !== 'published') {
      projectStore.publishProject(activeProjectId.value, value.published.url, value.published.slug)
    } else if (!value.published && project.status === 'published') {
      projectStore.unpublishProject(activeProjectId.value)
    }
  },
  { deep: true }
)

function saveDraftRemote(value: Doc): Promise<boolean> {
  const projectId = activeProjectId.value
  if (!projectId) return Promise.resolve(true)
  const snapshot = JSON.parse(JSON.stringify(value)) as Doc

  // 串行保存，避免防抖保存和发布前保存同时携带旧 revision 互相覆盖。
  remoteSaveQueue = remoteSaveQueue
    .catch(() => false)
    .then(async () => {
      try {
        const saved = await putDraft(projectId, draftRevision.value, snapshot)
        if (projectId === activeProjectId.value) {
          draftRevision.value = saved.revision
          saveConflict.value = false
        }
        return true
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          saveConflict.value = true
          toast.pushToast('草稿已在其他页面更新，请刷新后再保存', 'warn')
        }
        // 后端未启动时保留 localStorage 演示能力
        return false
      }
    })
  return remoteSaveQueue
}

async function openPublish(): Promise<void> {
  if (remoteSaveTimer !== undefined) {
    window.clearTimeout(remoteSaveTimer)
    remoteSaveTimer = undefined
  }
  await saveDraftRemote(store.doc)
  if (saveConflict.value) {
    toast.pushToast('草稿存在版本冲突，刷新同步后才能发布', 'warn')
    return
  }
  publishOpen.value = true
}

const saveLabel = computed(() => {
  if (saving.value) return '保存中...'
  if (savedAt.value) return `已保存 ${formatTime(savedAt.value)}`
  return '未保存'
})

function openCreate(tab: CreateTab = 'ai'): void {
  createTab.value = tab
  createOpen.value = true
}

function onApplied(next: Doc, meta?: { persisted?: boolean; revision?: number }): void {
  suppressNextRemoteSave = Boolean(meta?.persisted)
  if (meta?.persisted && meta.revision !== undefined) {
    draftRevision.value = meta.revision
    saveConflict.value = false
  }
  store.applyDoc(next, true)
  createOpen.value = false
  toast.pushToast(`已应用「${next.title}」，可以继续编辑`, 'success')
}

async function useTemplate(id: string): Promise<void> {
  try {
    const document = await loadTemplateDocument(id)
    store.applyDoc(document, true)
    toast.pushToast('模板已套用，所有修改可以撤销', 'success')
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '模板加载失败', 'warn')
  }
}

function requestPalette(): void {
  mobilePane.value = 'left'
  leftTab.value = 'components'
}

function onTitleInput(event: Event): void {
  store.updateTitle((event.target as HTMLInputElement).value)
}

function onKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  const inField = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT'
  const meta = event.ctrlKey || event.metaKey
  if (!meta || inField) return
  if (event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) store.redo()
    else store.undo()
  }
  if (event.key.toLowerCase() === 'y') {
    event.preventDefault()
    store.redo()
  }
  if (event.key.toLowerCase() === 's') {
    event.preventDefault()
    store.saveNow()
    void saveDraftRemote(store.doc)
    toast.pushToast('已保存到本地', 'success')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  if (route.query.create === 'ai' || route.query.create === 'poster' || route.query.create === 'template') {
    openCreate(route.query.create)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  if (remoteSaveTimer !== undefined) window.clearTimeout(remoteSaveTimer)
})
</script>

<template>
  <main class="editor-shell studio-editor">
    <header class="editor-topbar">
      <div class="editor-project-area">
        <RouterLink class="editor-back-link" to="/projects/new">
          <span>←</span>
          页面工坊
        </RouterLink>
        <RouterLink class="editor-logo" to="/projects/new" aria-label="返回页面工坊"
          ><span><i /><i /></span
        ></RouterLink>
        <div class="editor-project-copy">
          <input :value="doc.title" aria-label="活动名称" @input="onTitleInput" />
          <span :class="{ 'is-conflict': saveConflict }"><i />{{ saveConflict ? '草稿冲突' : saveLabel }}</span>
        </div>
        <button class="editor-project-more" type="button" aria-label="AI 创建" @click="openCreate('ai')">
          <Icon name="wand" :size="16" />
        </button>
      </div>

      <div class="editor-history">
        <button type="button" :disabled="!canUndo" aria-label="撤销" @click="store.undo()">
          <Icon name="undo" :size="16" />
        </button>
        <button type="button" :disabled="!canRedo" aria-label="重做" @click="store.redo()">
          <Icon name="redo" :size="16" />
        </button>
      </div>

      <div class="editor-top-actions">
        <button class="editor-preview-link" type="button" @click="rehearsal?.showModal()">
          <Icon name="layers" :size="15" />沙盘
        </button>
        <button class="editor-preview-link" type="button" @click="auditOpen = true">
          <Icon name="check-circle" :size="15" />质量检查
        </button>
        <button class="editor-preview-link" type="button" @click="openCreate('poster')">
          <Icon name="image" :size="15" />海报
        </button>
        <button class="editor-preview-link" type="button" @click="previewOpen = true">
          <Icon name="eye" :size="15" />预览
        </button>
        <button class="app-button app-button--primary editor-publish-button" type="button" @click="openPublish">
          发布
        </button>
      </div>
    </header>

    <nav class="editor-panes" aria-label="编辑工作区">
      <button
        v-for="item in [
          { key: 'left', label: '页面与组件' },
          { key: 'canvas', label: '活动画布' },
          { key: 'right', label: '属性与 AI' },
        ]"
        :key="item.key"
        type="button"
        :aria-pressed="mobilePane === item.key"
        @click="mobilePane = item.key"
      >
        {{ item.label }}
      </button>
    </nav>
    <div class="editor-layout" :data-pane="mobilePane">
      <aside class="editor-left">
        <div class="editor-side-tabs">
          <button type="button" :class="{ 'is-active': leftTab === 'pages' }" @click="leftTab = 'pages'">页面</button>
          <button type="button" :class="{ 'is-active': leftTab === 'components' }" @click="leftTab = 'components'">
            组件
          </button>
          <button type="button" :class="{ 'is-active': leftTab === 'templates' }" @click="leftTab = 'templates'">
            模板
          </button>
        </div>
        <div class="editor-studio-panel">
          <PagesPanel v-if="leftTab === 'pages'" />
          <PalettePanel v-else-if="leftTab === 'components'" @add="store.addBlock($event as BlockType)" />
          <TemplatePanel v-else @use="useTemplate" @open-create="openCreate('template')" />
        </div>
      </aside>

      <section class="editor-workspace">
        <div class="editor-canvas-toolbar">
          <span><i />{{ currentPage?.name }} · {{ currentPage?.blocks.length }} 个组件</span>
          <div class="studio-device-tabs">
            <button
              v-for="width in [375, 390, 430]"
              :key="width"
              type="button"
              :class="{ 'is-active': deviceWidth === width }"
              @click="deviceWidth = width"
            >
              {{ width }}
            </button>
          </div>
        </div>
        <div class="editor-canvas-stage studio-editor-stage">
          <PhoneScreen
            v-if="currentPage"
            :page="currentPage"
            :theme="doc.theme"
            :pages="doc.pages"
            :share-url="store.shareUrl"
            :selected-id="store.selectedBlockId"
            :width="deviceWidth"
            mode="edit"
            @select="store.selectBlock"
            @insert="(type, index) => store.addBlock(type, index)"
            @move="(id, index) => store.moveBlock(id, index)"
            @move-by="(id, delta) => store.moveBlockBy(id, delta)"
            @remove="store.removeBlock"
            @duplicate="store.duplicateBlock"
            @toggle-hidden="store.toggleHidden"
            @request-palette="requestPalette"
          />
        </div>
        <div class="editor-statusbar">
          <span><i class="status-dot status-dot--green" />{{ doc.pages.length }} 页 · {{ blockCount }} 个组件</span>
          <span
            >{{
              issueSummary.error
                ? `${issueSummary.error} 个错误`
                : issueSummary.warn
                  ? `${issueSummary.warn} 条建议`
                  : '检查通过'
            }}
            · {{ doc.published ? '已发布' : '草稿' }}</span
          >
        </div>
      </section>

      <aside class="editor-right">
        <div class="editor-inspector-tabs">
          <button type="button" :class="{ 'is-active': rightTab === 'props' }" @click="rightTab = 'props'">属性</button>
          <button type="button" :class="{ 'is-active': rightTab === 'style' }" @click="rightTab = 'style'">样式</button>
          <button type="button" :class="{ 'is-active': rightTab === 'ai' }" @click="rightTab = 'ai'">
            <Icon name="spark" :size="13" />AI 建议
          </button>
        </div>
        <div class="editor-studio-panel editor-studio-panel--right">
          <InspectorPanel v-show="rightTab !== 'ai'" :tab="rightTab === 'style' ? 'style' : 'props'" />
          <AiPanel v-show="rightTab === 'ai'" @generate="openCreate('ai')" />
        </div>
      </aside>
    </div>

    <CreateModal
      :open="createOpen"
      :initial-tab="createTab"
      :project-id="activeProjectId"
      :base-revision="draftRevision"
      @close="createOpen = false"
      @applied="onApplied"
    />
    <PreviewModal :open="previewOpen" @close="previewOpen = false" />
    <PublishModal
      :open="publishOpen"
      :project-id="activeProjectId"
      :base-revision="draftRevision"
      @close="publishOpen = false"
    />
    <dialog ref="rehearsal" class="rehearsal-dialog" aria-label="报名路径预演">
      <form method="dialog"><button>关闭 ×</button></form>
      <RehearsalBoard :title="doc.title" :pages="doc.pages" @apply="acceptRehearsal" />
    </dialog>
    <AuditModal :open="auditOpen" @close="auditOpen = false" />
  </main>
</template>
<style scoped>
.rehearsal-dialog {
  box-sizing: border-box;
  width: min(980px, 96vw);
  max-height: 90dvh;
  margin: auto;
  border: 0;
  border-radius: 22px;
  background: var(--surface);
  padding: clamp(14px, 3vw, 40px);
  color: var(--ink-900);
}
.rehearsal-dialog::backdrop {
  background: #0c243490;
  backdrop-filter: blur(5px);
}
.rehearsal-dialog form {
  text-align: right;
}
.rehearsal-dialog button {
  background: none;
  border: 0;
  cursor: pointer;
  min-height: 44px;
}
.editor-panes {
  display: none;
}
.editor-shell {
  min-width: 0;
}
.editor-shell .editor-top-actions button,
.editor-shell .editor-back-link {
  font-size: 13px;
  white-space: nowrap;
  min-height: 38px;
}
.editor-shell .editor-project-copy span,
.editor-shell .editor-statusbar,
.editor-shell .editor-canvas-toolbar {
  font-size: 12px;
}
.editor-shell .editor-canvas-stage {
  background-color: var(--surface-soft);
  background-image: radial-gradient(#7e9ca639 1px, transparent 1px);
  background-size: 18px 18px;
}
@media (max-width: 1159px) {
  .editor-shell {
    height: 100dvh;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .editor-shell .editor-topbar {
    height: auto;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px;
    padding: 8px 12px;
  }
  .editor-project-area,
  .editor-project-copy {
    min-width: 0;
  }
  .editor-project-copy {
    flex: 1;
  }
  .editor-shell .editor-project-copy input {
    max-width: 100%;
    width: 100%;
  }
  .editor-shell .editor-top-actions {
    grid-column: 1/-1;
    gap: 4px;
    overflow-x: auto;
    justify-content: flex-start;
  }
  .editor-shell .editor-top-actions button {
    flex-shrink: 0;
    min-height: 44px;
    padding: 0 12px;
  }
  .editor-shell .editor-history button {
    width: 38px;
    height: 38px;
  }
  .editor-shell .editor-logo {
    display: none;
  }
  .editor-panes {
    display: flex;
    justify-content: center;
    gap: 4px;
    background: var(--surface);
    padding: 5px;
    border-bottom: 1px solid var(--line);
  }
  .editor-panes button {
    border: 0;
    color: var(--ink);
    background: transparent;
    border-radius: 10px;
    flex: 1;
    font-size: 14px;
    min-height: 44px;
    cursor: pointer;
  }
  .editor-panes button[aria-pressed='true'] {
    background: var(--primary);
    color: #fff;
  }
  .editor-shell .editor-layout {
    display: block;
    min-height: 0;
    height: auto;
    flex: 1;
  }
  .editor-layout > :is(.editor-left, .editor-right, .editor-workspace) {
    height: 100%;
    width: 100%;
    min-height: 0;
    max-width: none;
  }
  .editor-layout:not([data-pane='canvas']) .editor-workspace,
  .editor-layout:not([data-pane='left']) .editor-left,
  .editor-layout:not([data-pane='right']) .editor-right {
    display: none;
  }
  .editor-shell .editor-canvas-stage {
    padding: 10px;
    overflow: auto;
    min-height: 0;
  }
  .editor-shell .editor-canvas-stage :deep(.phone) {
    max-width: calc(100% - 20px);
    min-width: 0;
  }
  .editor-shell .editor-canvas-toolbar {
    padding: 6px 12px;
  }
  .editor-shell .editor-canvas-toolbar > span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .editor-shell .editor-statusbar {
    padding: 0 10px;
    font-size: 11px;
    flex-shrink: 0;
  }
  .editor-shell .editor-studio-panel {
    overflow: auto;
    min-height: 0;
  }
}
@media (max-width: 480px) {
  .editor-shell .editor-top-actions button {
    font-size: 12px;
    padding: 0 8px;
  }
  .editor-top-actions :deep(svg) {
    display: none;
  }
  .editor-shell .editor-history button {
    width: 30px;
  }
}
</style>
