<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import BlockView from '@/components/editor/BlockView.vue'
import DynamicParticipation from '@/components/public/DynamicParticipation.vue'
import EchoNote from '@/components/public/EchoNote.vue'
import Icon from '@/components/ui/Icon.vue'
import { FORM_CONTEXT } from '@/composables/formContext'
import { useToast } from '@/composables/useToast'
import { useEditorStore } from '@/stores/editor'
import { publicSamples } from '@/stores/projects'
import { themeCssVars } from '@/utils/theme'
import { parseDate } from '@/utils/misc'
import {
  defaultActivityPrivacy,
  normalizeActivityPrivacy,
  type ActivityPrivacySettings,
} from '@/composables/useActivityPrivacy'
import {
  getPublicActivity,
  getPublicPrivacy,
  recordConsent,
  recordPublicEvent,
  requestReferral,
  submitActivityFeedback,
  submitForm,
} from '@/services/public'
import { ApiError } from '@/services/http'
import type { Doc } from '@/types/editor'

import KeepTicket from '@/components/public/KeepTicket.vue'
const route = useRoute()
const router = useRouter()
const editorStore = useEditorStore()
const toast = useToast()
const remoteDocument = ref<Doc | null>(null)
const remoteActivity = ref<{ name: string; slug: string; status: string } | null>(null)
const publicState = ref<'loading' | 'ready' | 'offline' | 'not-found' | 'error'>('loading')
const submitting = ref(false)
const formStartedPages = new Set<string>()
const consentAccepted = ref(false)
const consentId = ref('')
const formError = ref('')
const hasSubmitted = ref(false)
const privacyKnown = ref(false)
const feedbackChoice = ref('')
const feedbackNote = ref('')
const feedbackSaved = ref(false)
const feedbackBusy = ref(false)
let disposed = false
onBeforeUnmount(() => {
  disposed = true
})
const wantsContact = ref(false)
const referralContact = ref('')
const referralTime = ref('')
const referralBusy = ref(false)

const slug = computed(() => String(route.params.slug ?? ''))
const project = computed(() => publicSamples().find((item) => item.document.slug === slug.value))
const fallbackDocument = computed(() => {
  const cached = project.value
  // A draft is not a published snapshot. Offline public previews are restricted to bundled samples.
  if (!cached || cached.status !== 'published' || !['prj-heart-garden', 'prj-self-care-21'].includes(cached.id))
    return null
  return cached.document
})
const document = computed(
  () => remoteDocument.value ?? (publicState.value === 'offline' ? fallbackDocument.value : null)
)
const privacy = ref<ActivityPrivacySettings>(defaultActivityPrivacy())
const organizer = computed(() => document.value?.meta.org || '校园活动组织者')
const activityPhase = computed(() => {
  const start = parseDate(document.value?.meta.startAt ?? '')
  if (!start) return '开放参与'
  const now = Date.now()
  if (now < start) return '即将开始'
  return '已到开始时间'
})
const pages = computed(() => document.value?.pages ?? [])
const currentPageId = ref('')
const currentPage = computed(
  () =>
    pages.value.find((page) => page.id === currentPageId.value) ??
    pages.value.find((page) => page.role === 'home') ??
    pages.value[0]
)
const visibleBlocks = computed(() => {
  const blocks = currentPage.value?.blocks.filter((block) => !block.hidden) ?? []
  // 表单块自己带一个提交按钮；模板/AI 又插一个「提交」按钮时，公开页会出现两个。
  // 只在有表单的页面去掉这个重复按钮，避免用户点到那个没有校验上下文的按钮。
  const hasForm = blocks.some((block) => block.type === 'form')
  if (!hasForm) return blocks
  return blocks.filter((block) => !(block.type === 'button' && block.props?.action?.type === 'submit'))
})
const hasFormBlock = computed(
  () => currentPage.value?.blocks.some((block) => block.type === 'form' && !block.hidden) ?? false
)
const themeVars = computed(() => themeCssVars(document.value?.theme ?? editorStore.doc.theme))
const shareUrl = computed(
  () => document.value?.published?.url || `${window.location.origin}/p/${document.value?.slug ?? slug.value}`
)
const unavailable = computed(() => {
  if (publicState.value === 'not-found') {
    return {
      icon: 'file',
      title: '活动不存在或尚未发布',
      text: '请确认分享链接是否正确，或联系活动发布者重新发布。',
    }
  }
  if (publicState.value === 'offline')
    return { icon: 'cloud', title: '暂时无法连接活动服务', text: '未读取到已发布版本，请联网后重试。' }
  if (publicState.value === 'error') {
    return {
      icon: 'info',
      title: '活动页面加载失败',
      text: '服务暂时没有返回有效内容，请稍后刷新重试。',
    }
  }
  return {
    icon: 'layers',
    title: '正在加载活动',
    text: '正在获取最新发布内容，请稍候。',
  }
})

const answers = reactive<Record<string, string | string[]>>({})
const errors = reactive<Record<string, boolean>>({})

function setAnswer(key: string, value: string | string[]): void {
  answers[key] = value
  if (errors[key]) delete errors[key]
  if (formError.value) formError.value = ''
  void recordFormStarted()
}

function recordFormStarted(): void {
  if (publicState.value !== 'ready') return
  const page = currentPage.value
  if (!page || !page.blocks.some((block) => ['form', 'radio', 'checkbox'].includes(block.type))) return
  if (formStartedPages.has(page.id)) return
  formStartedPages.add(page.id)
  void recordPublicEvent(slug.value, {
    eventType: 'form_started',
    pageId: page.id,
    metadata: { source: 'web' },
  }).catch(() => {
    // 埋点失败不能阻塞表单填写。
  })
}

function clearError(key: string): void {
  if (errors[key]) delete errors[key]
}

provide(FORM_CONTEXT, {
  answers,
  errors,
  setAnswer,
  clearError,
  get consentRequired() {
    return privacy.value.consentRequired
  },
  get consentAccepted() {
    return consentAccepted.value
  },
  get consentText() {
    return privacy.value.consentText
  },
  setConsent(value: boolean) {
    consentAccepted.value = value
  },
  get errorSummary() {
    return formError.value
  },
  get submitting() {
    return submitting.value
  },
})

function resetPage(): void {
  formError.value = ''
  currentPageId.value = pages.value.find((page) => page.role === 'home')?.id ?? pages.value[0]?.id ?? ''
}

watch(document, resetPage, { immediate: true })

async function loadActivity() {
  const requested = slug.value
  publicState.value = 'loading'
  if (!slug.value) {
    publicState.value = 'not-found'
    return
  }
  try {
    const result = await getPublicActivity(requested)
    if (disposed) return
    remoteDocument.value = result.document
    remoteActivity.value = result.activity
    try {
      const settings = await getPublicPrivacy(requested)
      privacy.value = normalizeActivityPrivacy(settings)
      privacyKnown.value = settings?.privacyMode === 'real_name'
    } catch {
      privacy.value = defaultActivityPrivacy()
    }
    if (!disposed) publicState.value = 'ready'
  } catch (error) {
    if (error instanceof ApiError && error.status === 0) {
      // 只有真正断网时才使用本地文档，避免把 404/未发布误显示成本地演示内容。
      publicState.value = 'offline'
    } else if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
      publicState.value = 'not-found'
    } else {
      publicState.value = 'error'
    }
  }
}
onMounted(loadActivity)

function isEmpty(value: string | string[] | undefined): boolean {
  if (value === undefined) return true
  return Array.isArray(value) ? value.length === 0 : !value.trim()
}

function validate(): boolean {
  const missing: string[] = []
  for (const block of currentPage.value?.blocks ?? []) {
    if (block.hidden) continue
    if (block.type === 'form') {
      const fields = Array.isArray(block.props.fields) ? block.props.fields : []
      for (const field of fields) {
        if (!field.required) continue
        const key = `${block.id}:${field.id}`
        if (isEmpty(answers[key])) {
          errors[key] = true
          missing.push(field.label || '未命名字段')
        }
      }
    }
    if ((block.type === 'radio' || block.type === 'checkbox') && block.props.required) {
      if (isEmpty(answers[block.id])) {
        errors[block.id] = true
        missing.push(block.props.question || '必选项')
      }
    }
  }
  formError.value = missing.length ? `还差：${missing.join('、')}` : ''
  return missing.length === 0
}

async function handleAction(action: any): Promise<void> {
  if (!action || submitting.value) return
  if (action.type === 'url' && action.url) {
    window.open(String(action.url), '_blank', 'noopener')
    return
  }
  if (action.type === 'page') {
    const target =
      pages.value.find((page) => page.id === action.pageId) ??
      pages.value.find((page) => page.role === action.targetRole)
    if (target) currentPageId.value = target.id
    return
  }
  if (action.type === 'submit') {
    if (hasSubmitted.value) {
      toast.pushToast('这次报名已提交，无需重复提交', 'info')
      return
    }
    if (publicState.value !== 'ready') {
      toast.pushToast('当前为预览或正在加载，不能提交报名', 'warn')
      return
    }
    const activitySlug = slug.value
    if (privacy.value.consentRequired && !consentAccepted.value) {
      toast.pushToast('请先勾选表单上方的参与说明', 'warn')
      return
    }
    if (!validate()) {
      toast.pushToast('请先补全红色标记的必填项', 'warn')
      return
    }
    const formBlock = currentPage.value?.blocks.find((block) => block.type === 'form' && !block.hidden)
    if (!formBlock || !currentPage.value) {
      toast.pushToast('当前页面没有可提交的表单', 'warn')
      return
    }
    const pageId = currentPage.value.id
    const snapshot = JSON.parse(JSON.stringify(answers))
    submitting.value = true
    try {
      if (privacy.value.consentRequired && !consentId.value) {
        const consent = await recordConsent(activitySlug, privacy.value.consentText)
        if (disposed) return
        consentId.value = consent.consentId
      }
      await submitForm(activitySlug, {
        pageId,
        formComponentId: formBlock.id,
        answers: snapshot,
        privacy: privacy.value.consentRequired ? { consentId: consentId.value } : undefined,
      })
      if (disposed) return
      const successPage = pages.value.find((page) => page.role === 'success')
      if (successPage) currentPageId.value = successPage.id
      formError.value = ''
      hasSubmitted.value = true
      toast.pushToast('报名提交成功', 'success')
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        consentId.value = ''
      }
      toast.pushToast(error instanceof Error ? error.message : '后端提交失败', 'warn')
    } finally {
      submitting.value = false
    }
  }
}

async function saveFeedback(): Promise<void> {
  if (feedbackBusy.value || feedbackSaved.value) return
  if (!feedbackChoice.value) {
    toast.pushToast('先选择一个最接近的感受吧', 'warn')
    return
  }
  try {
    feedbackBusy.value = true
    await submitActivityFeedback(slug.value, {
      choice:
        feedbackChoice.value === 'okay' ? 'neutral' : feedbackChoice.value === 'not-fit' ? 'unhelpful' : 'helpful',
      comment: feedbackNote.value.trim() || undefined,
    })
    feedbackSaved.value = true
    toast.pushToast('谢谢你的反馈', 'success')
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '反馈保存失败', 'warn')
  } finally {
    feedbackBusy.value = false
  }
}

async function submitReferral(): Promise<void> {
  if (!wantsContact.value || referralBusy.value || publicState.value !== 'ready') return
  referralBusy.value = true
  try {
    const result = await requestReferral(slug.value, {
      wantsContact: true,
      contact: referralContact.value.trim() || undefined,
      preferredTime: referralTime.value.trim() || undefined,
    })
    toast.pushToast(result.message, 'success')
    wantsContact.value = false
    referralContact.value = ''
    referralTime.value = ''
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '提交失败，请稍后再试', 'error')
  } finally {
    referralBusy.value = false
  }
}

function downloadCalendar(): void {
  const start = parseDate(document.value?.meta.startAt ?? '')
  if (!start) {
    toast.pushToast('活动还没有填写开始时间', 'warn')
    return
  }
  const stamp = (time: number) => {
    const date = new Date(time)
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(
      date.getMinutes()
    )}00`
  }
  const escape = (value: string) =>
    value
      .replace(/\\/g, '\\\\')
      .replace(/\r\n?|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//XinYu TongXing//Activity//CN',
    'BEGIN:VEVENT',
    `UID:${encodeURIComponent(slug.value)}-${start}@xinyu`,
    `DTSTART:${stamp(start)}`,
    `DTSTAMP:${new Date()
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z')}`,
    `SUMMARY:${escape(document.value?.title || '校园活动')}`,
    `LOCATION:${escape(document.value?.meta.place || '')}`,
    `DESCRIPTION:${escape(shareUrl.value)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const link = window.document.createElement('a')
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = `${document.value?.title || '校园活动'}.ics`
  link.click()
  URL.revokeObjectURL(url)
}

async function shareActivity(): Promise<void> {
  try {
    if (navigator.share) {
      await navigator.share({ title: document.value?.title ?? '校园活动', url: shareUrl.value })
      return
    }
    await navigator.clipboard.writeText(shareUrl.value)
    toast.pushToast('活动链接已复制', 'success')
  } catch {
    toast.pushToast('分享已取消', 'info')
  }
}

function goBack(): void {
  if (window.history.state?.back) router.back()
  else void router.push('/campus')
}
</script>

<template>
  <main class="activity-page studio-activity">
    <div
      class="activity-shell public-document-shell"
      :class="{ 'is-unavailable': publicState === 'error' || publicState === 'not-found' }"
      :style="themeVars"
    >
      <header class="activity-nav public-document-nav">
        <div class="activity-nav-left">
          <button class="activity-back" type="button" aria-label="返回上一页" @click="goBack">←</button>
          <span class="activity-brand"
            ><i><b /><b /></i><span>心屿同行</span></span
          >
        </div>
        <button v-if="publicState === 'ready'" type="button" aria-label="分享活动" @click="shareActivity">
          <Icon name="external" :size="15" />分享
        </button>
      </header>

      <div v-if="currentPage" class="public-document-page" :class="{ 'is-form-page': hasFormBlock }">
        <BlockView
          v-for="block in visibleBlocks"
          :key="block.id"
          :block="block"
          :theme="document?.theme ?? editorStore.doc.theme"
          :pages="pages"
          :share-url="shareUrl"
          mode="preview"
          @action="handleAction"
        />
      </div>

      <div v-else class="public-document-empty">
        <Icon :name="unavailable.icon" :size="28" />
        <strong>{{ unavailable.title }}</strong>
        <p>{{ unavailable.text }}</p>
        <button v-if="publicState === 'offline' || publicState === 'error'" @click="loadActivity">重新加载</button>
        <RouterLink to="/campus">返回活动广场</RouterLink>
      </div>
    </div>
    <p v-if="document" class="activity-preview-note" role="status">
      公开活动 · {{ activityPhase }} ·
      {{
        remoteActivity?.status === 'published'
          ? '后端已发布'
          : project?.status === 'published'
            ? '离线示例 · 不可提交'
            : '本地预览'
      }}
      <span v-if="submitting"> · 提交中...</span>
    </p>
    <DynamicParticipation v-if="document && publicState === 'ready'" :slug="slug" />
    <EchoNote v-if="document && publicState === 'ready'" :slug="slug" />
    <section v-if="hasSubmitted" class="activity-feedback">
      <div>
        <KeepTicket
          v-if="privacyKnown && document"
          :ticket="{ kind: 'activity', id: 'activity:' + slug, title: document.title, url: '/p/' + slug }"
        />
        <span>活动后的轻量反馈</span>
        <h3>这次参与，对你来说怎么样？</h3>
        <p>不评价心理状态，只帮助组织者把下一次活动做得更好。</p>
      </div>
      <div class="feedback-choices">
        <button
          v-for="item in [
            { id: 'helpful', label: '有一点帮助' },
            { id: 'okay', label: '感觉还可以' },
            { id: 'not-fit', label: '不太适合我' },
          ]"
          :key="item.id"
          type="button"
          :class="{ 'is-active': feedbackChoice === item.id }"
          :disabled="feedbackBusy || feedbackSaved"
          @click="feedbackChoice = item.id"
        >
          {{ item.label }}
        </button>
      </div>
      <input
        :disabled="feedbackBusy || feedbackSaved"
        v-model="feedbackNote"
        maxlength="160"
        placeholder="一句可选建议，不填写也可以"
      />
      <button :disabled="feedbackBusy || feedbackSaved" class="feedback-save" type="button" @click="saveFeedback">
        <Icon name="check" :size="13" />{{ feedbackSaved ? '已记录' : feedbackBusy ? '提交中…' : '留下反馈' }}
      </button>
    </section>
    <aside v-if="publicState === 'ready'" class="activity-referral">
      <label class="referral-toggle">
        <input v-model="wantsContact" type="checkbox" />
        <span><strong>我希望有人联系我</strong><small>只提交你的联系意愿，不会包含活动回答内容。</small></span>
      </label>
      <div v-if="wantsContact" class="referral-fields">
        <input v-model="referralContact" maxlength="40" placeholder="怎么联系你（选填）" />
        <input v-model="referralTime" maxlength="60" placeholder="希望什么时间（选填）" />
        <button type="button" :disabled="referralBusy" @click="submitReferral">
          <Icon name="send" :size="14" />{{ referralBusy ? '提交中…' : '提交联系意愿' }}
        </button>
      </div>
    </aside>
    <aside v-if="document" class="activity-safety-footer">
      <div>
        <Icon name="users" :size="15" />
        <span
          >活动组织方：<strong>{{ organizer }}</strong></span
        >
      </div>
      <p>本页面用于活动组织与参与，不提供心理诊断或治疗建议。</p>
      <button type="button" @click="downloadCalendar"><Icon name="calendar" :size="13" />加入日历</button>
      <RouterLink to="/resources">查看心理资源与求助方向 <Icon name="arrow-right" :size="13" /></RouterLink>
    </aside>
  </main>
</template>

<style scoped>
.public-document-shell.is-unavailable .public-document-page {
  min-height: 0;
}

.public-document-shell.is-unavailable .public-document-empty {
  min-height: 340px;
}

.public-document-page.is-form-page {
  min-height: 0;
}

.activity-feedback,
.activity-referral {
  width: min(760px, calc(100% - 32px));
  margin: 14px auto 0;
  border: 1px solid #dce8df;
  border-radius: 9px;
  background: rgb(255 255 255 / 82%);
  box-shadow: 0 14px 35px -34px rgb(32 63 46 / 30%);
}

.activity-feedback {
  padding: 16px;
}

.activity-referral {
  padding: 14px;
}

.referral-toggle {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
}

.referral-toggle input {
  margin-top: 2px;
  accent-color: var(--brand-600);
}

.referral-toggle > span {
  display: flex;
  flex-direction: column;
}

.referral-toggle strong {
  color: var(--ink-700);
  font-size: 13px;
}

.referral-toggle small {
  margin-top: 3px;
  color: var(--ink-500);
  font-size: 11.5px;
  line-height: 1.6;
}

.referral-fields {
  display: grid;
  gap: 7px;
  margin-top: 10px;
}

.referral-fields input {
  width: 100%;
  min-height: 34px;
  padding: 0 9px;
  border: 1px solid var(--line);
  border-radius: 8px;
  outline: 0;
  font-size: 12.5px;
}

.referral-fields button {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 0;
  border-radius: 8px;
  color: #fff;
  background: var(--brand-600);
  font-size: 12.5px;
  cursor: pointer;
}

.referral-fields button:disabled {
  opacity: 0.55;
  cursor: wait;
}

.activity-feedback > div:first-child > span {
  color: var(--brand-500);
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.08em;
}

.activity-feedback h3 {
  margin-top: 4px;
  font-family: var(--font-serif);
  font-size: 17px;
}

.activity-feedback p {
  margin-top: 5px;
  color: var(--ink-600);
  font-size: 12.5px;
}

.feedback-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 13px;
}

.feedback-choices button {
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--ink-500);
  background: #fff;
  font-size: 12.5px;
  cursor: pointer;
}

.feedback-choices button.is-active {
  border-color: var(--brand-300);
  color: var(--brand-700);
  background: var(--brand-50);
}

.activity-feedback > input {
  width: 100%;
  min-height: 34px;
  margin-top: 8px;
  padding: 0 9px;
  border: 1px solid var(--line);
  border-radius: 8px;
  outline: 0;
  font-size: 12.5px;
}

.activity-feedback .feedback-save {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 8px;
  padding: 0;
  border: 0;
  color: var(--brand-600);
  background: transparent;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.activity-safety-footer {
  display: flex;
  width: min(760px, calc(100% - 32px));
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin: 18px auto 28px;
  padding: 11px 14px;
  border: 1px solid #dde8df;
  border-radius: 8px;
  color: #718078;
  background: rgb(255 255 255 / 72%);
  font-size: 11.5px;
}

.activity-safety-footer > div,
.activity-safety-footer > button,
.activity-safety-footer > a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.activity-safety-footer p {
  flex: 1;
  text-align: center;
}

.activity-safety-footer a {
  color: var(--brand-600);
  font-weight: 700;
}

.activity-safety-footer > button {
  padding: 0;
  border: 0;
  color: var(--brand-600);
  background: transparent;
  font-size: 11.5px;
  cursor: pointer;
}

@media (max-width: 640px) {
  .activity-safety-footer {
    align-items: flex-start;
    flex-direction: column;
  }

  .activity-safety-footer p {
    text-align: left;
  }
}
</style>
