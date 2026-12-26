<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import { useEditorStore } from '@/stores/editor'
import BaseModal from '@/components/ui/BaseModal.vue'
import Icon from '@/components/ui/Icon.vue'
import QrCode from '@/components/ui/QrCode.vue'
import { copyText } from '@/services/exporters'
import { downloadSharePoster } from '@/services/poster'
import { useToast } from '@/composables/useToast'
import { formatTime } from '@/utils/misc'
import { publishProject as publishProjectApi, unpublishProject as unpublishProjectApi } from '@/services/publish'

const props = withDefaults(
  defineProps<{
    open: boolean
    projectId?: string
    baseRevision?: number
    canPublish?: boolean
  }>(),
  { projectId: '', baseRevision: 0, canPublish: true }
)
const emit = defineEmits<{ close: []; changed: []; preview: [] }>()

const store = useEditorStore()
const { doc } = storeToRefs(store)
const toast = useToast()

const posterBusy = ref(false)

const published = computed(() => Boolean(doc.value.published))
const url = computed(() => store.shareUrl)

// 后端 POST /projects/{id}/publish 的 slug 是选填：不传就按标题自动生成，
// 并且会把生成结果写回项目，下次发布沿用同一个链接。
// 前端以前把 doc.slug 原样塞进去，空串会被当成「显式传了空 slug」，
// 生成出 http://host/ 这种打不开的地址。所以这里空值就不传，交给后端决定。
const normalizedSlug = computed(() => (doc.value.slug ?? '').trim().toLowerCase())
const slugValid = computed(() => normalizedSlug.value === '' || /^[a-z0-9]+(-[a-z0-9]+)*$/.test(normalizedSlug.value))

const busy = ref(false)
const confirming = ref(false)
const failure = ref('')
let session = 0
function reset() {
  session++
  busy.value = confirming.value = false
  failure.value = ''
}
watch(() => [props.open, props.projectId], reset)
onBeforeUnmount(reset)

async function changePublication(action: 'publish' | 'withdraw') {
  if (busy.value || !props.open || !props.canPublish) return
  if (!props.projectId) {
    emit('preview')
    return
  }
  const token = session
  const id = props.projectId
  const slug = doc.value.published?.slug || normalizedSlug.value
  const withdrawing = action === 'withdraw'
  busy.value = true
  failure.value = ''
  try {
    if (withdrawing) {
      await unpublishProjectApi(id)
      if (session !== token) return
      doc.value.published = null
    } else {
      if (id && !published.value && !slugValid.value) throw new Error('访问路径只能使用小写字母、数字和连字符。')
      const result = await publishProjectApi(id, slug || undefined)
      if (session !== token) return
      if (!result.publicSlug || !result.publicUrl) throw new Error('未收到有效的参与链接，请刷新确认发布状态。')
      doc.value.slug = result.publicSlug
      doc.value.published = {
        url: result.publicUrl,
        slug: result.publicSlug,
        at: result.publishedAt ? new Date(result.publishedAt).getTime() : Date.now(),
      }
    }
    emit('changed')
    confirming.value = false
    toast.pushToast(withdrawing ? '已撤下，公开链接已失效' : '最新草稿已发布', 'success')
  } catch (error) {
    if (session === token)
      failure.value =
        (withdrawing ? '撤下失败：' : '发布失败：') + (error instanceof Error ? error.message : '请稍后重试')
  } finally {
    if (session === token) busy.value = false
  }
}

async function copy(): Promise<void> {
  const ok = await copyText(url.value)
  toast.pushToast(ok ? '链接已复制' : '复制失败，手动选中复制吧', ok ? 'success' : 'warn')
}

function openLink(): void {
  window.open(url.value, '_blank', 'noopener')
}

async function downloadPoster(): Promise<void> {
  if (posterBusy.value) return
  posterBusy.value = true
  try {
    await downloadSharePoster(doc.value, url.value)
    toast.pushToast('分享海报已下载', 'success')
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '海报生成失败', 'error')
  } finally {
    posterBusy.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="props.open"
    :title="!projectId ? '本地演示' : published ? '管理发布' : '发布活动页面'"
    :subtitle="
      !projectId
        ? '仅供当前浏览器离线演示，不会发布到公网。'
        : published
          ? '保存草稿不会改变公开页面。更新发布后，原链接继续有效。'
          : '确认后，任何获得链接的人都可以访问此活动。'
    "
    :width="680"
    @close="!busy && emit('close')"
  >
    <div class="pub" :aria-busy="busy">
      <p v-if="failure || !canPublish" class="pub__failure" role="alert">
        {{ failure || '草稿已变动，请关闭后重新保存。' }}
      </p>
      <div v-if="!projectId || !published" class="pub__empty">
        <span class="pub__empty-icon"><Icon name="rocket" :size="22" /></span>
        <p class="pub__empty-title">{{ doc.title }}</p>
        <p class="pub__empty-text">
          {{ doc.pages.length }} 个页面 · {{ doc.meta.capacity > 0 ? '限 ' + doc.meta.capacity + ' 人' : '不限人数'
          }}<br />{{
            projectId
              ? '将发布已保存的草稿，并生成参与链接与二维码。'
              : '本机项目仅支持预览，不能收集报名或生成公开链接。'
          }}
        </p>
        <button
          type="button"
          class="btn btn--primary btn--lg"
          :disabled="busy || !canPublish"
          @click="changePublication('publish')"
        >
          <Icon name="rocket" :size="15" /> {{ busy ? '处理中…' : projectId ? '发布并生成二维码' : '打开本地预览' }}
        </button>
      </div>

      <template v-else>
        <div class="pub__main" :class="{ 'pub__main--local': !projectId }">
          <div v-if="projectId" class="pub__qr">
            <QrCode :value="url" :size="168" />
            <p class="pub__qr-tip">手机扫码打开</p>
          </div>

          <div class="pub__info">
            <span class="tag tag--mint"><Icon name="check" :size="11" /> {{ projectId ? '已发布' : '本地演示' }}</span>
            <p class="pub__name">{{ doc.title }}</p>
            <p class="pub__meta">
              {{ projectId ? '发布于' : '生成于' }} {{ doc.published ? formatTime(doc.published.at) : '' }} ·
              {{ doc.pages.length }} 个页面 ·
              {{ doc.meta.capacity > 0 ? `限 ${doc.meta.capacity} 人` : '不限人数' }}
            </p>

            <div class="pub__link">
              <input
                class="input pub__input"
                aria-label="活动链接"
                :value="url"
                readonly
                @focus="($event.target as HTMLInputElement).select()"
              />
              <button type="button" class="btn btn--sm" @click="copy"><Icon name="copy" :size="12" /> 复制</button>
            </div>

            <div class="pub__actions">
              <button type="button" class="btn btn--sm" @click="openLink">
                <Icon name="external" :size="12" /> 打开链接
              </button>
              <button type="button" class="btn btn--sm" :disabled="posterBusy" @click="downloadPoster">
                <Icon name="download" :size="12" />
                {{ posterBusy ? '生成中…' : '下载分享海报' }}
              </button>
              <button type="button" class="btn btn--sm btn--danger" :disabled="busy" @click="confirming = true">
                {{ projectId ? '撤下' : '关闭演示' }}
              </button>
            </div>
          </div>
        </div>

        <div v-if="confirming" class="pub__note">
          <p>{{ projectId ? '确认撤下？原链接和二维码将无法访问活动。' : '确认关闭本地演示？' }}</p>
          <button class="btn" type="button" :disabled="busy" @click="confirming = false">取消</button>
          <button class="btn btn--danger" type="button" :disabled="busy" @click="changePublication('withdraw')">
            {{ busy ? '处理中…' : '确认撤下' }}
          </button>
        </div>
        <button
          v-else-if="projectId"
          type="button"
          class="btn btn--primary"
          :disabled="busy || !canPublish"
          @click="changePublication('publish')"
        >
          {{ busy ? '发布中…' : '更新发布' }}
        </button>
      </template>
    </div>
  </BaseModal>
</template>

<style scoped>
.pub {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pub__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  padding: 26px 12px;
  border: 1px dashed var(--line-strong);
  border-radius: 9px;
  background: var(--surface-soft);
  text-align: center;
}

.pub__empty-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 8px;
  background: var(--accent-50);
  color: var(--brand-600);
}

.pub__empty-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink-900);
}

.pub__empty-text {
  max-width: 380px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--ink-500);
  margin-bottom: 4px;
}

.pub__main {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 18px;
  align-items: center;
}

.pub__qr {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: #fff;
  box-shadow: 0 16px 40px -30px rgba(15, 23, 42, 0.5);
}

.pub__qr-tip {
  font-size: 10.5px;
  color: var(--ink-600);
}

.pub__info {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.pub__name {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink-900);
}

.pub__meta {
  font-size: 13px;
  color: var(--ink-400);
}

.pub__link {
  display: flex;
  gap: 6px;
  margin-top: 3px;
}

.pub__input {
  flex: 1;
  min-width: 0;
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.pub__actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.pub__note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--brand-50);
  color: var(--ink-600);
  font-size: 11px;
  line-height: 1.7;
}

.pub__name,
.pub__empty-title {
  overflow-wrap: anywhere;
  font-size: 18px;
}
.pub__failure {
  padding: 12px;
  border-radius: 10px;
  background: #fff3ef;
  color: #992f22;
  overflow-wrap: anywhere;
}
.pub__main--local {
  grid-template-columns: minmax(0, 1fr);
}
.pub__note {
  font-size: 14px;
}
.pub__note p {
  flex: 1 1 220px;
}
@media (max-width: 640px) {
  .pub__main {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .pub__qr {
    justify-self: center;
    padding: 10px;
  }
  .pub .btn {
    min-height: 44px;
  }
  .pub__actions > button {
    flex: 1 0 auto;
  }
}
</style>
