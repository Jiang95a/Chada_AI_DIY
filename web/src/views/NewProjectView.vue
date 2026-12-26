<script setup lang="ts">
import { computed, watch, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import WorkspaceShell from '@/components/studio/WorkspaceShell.vue'
import Icon from '@/components/ui/Icon.vue'
import { useToast } from '@/composables/useToast'
import { useProjectStore } from '@/stores/projects'
import { loadCreationCatalog, type TemplateCatalogItem } from '@/services/templates'
import { DOMAINS, templateDomain } from '@/services/creationScenes'
import { personalizeDoc } from '@/services/planner'
import type { CreationDomain } from '@/data/templates'
import coverSupport from '@/assets/photos/activity-garden.jpg'
import coverCareer from '@/assets/photos/career-talk.jpg'
import coverClub from '@/assets/photos/activity-club.jpg'
import coverCreative from '@/assets/photos/activity-workshop.jpg'

const router = useRouter()
const projectStore = useProjectStore()
const toast = useToast()
const catalog = ref<TemplateCatalogItem[]>([])
const domain = ref<CreationDomain>('club')
const selectedTemplate = ref('')
const title = ref('')
const org = ref('')
const prompt = ref('')
const creating = ref(false)
const covers = { club: coverClub, creative: coverCreative, career: coverCareer, support: coverSupport }
const templates = computed(() => catalog.value.filter((item) => templateDomain(item) === domain.value))
const selected = computed(() => templates.value.find((item) => item.id === selectedTemplate.value))
const preview = computed(() => selected.value?.build())
const action = computed(() => preview.value?.pages.find((page) => page.role === 'form')?.name)
watch(templates, (items) => {
  selectedTemplate.value = items[0]?.id ?? ''
})
onMounted(async () => {
  catalog.value = await loadCreationCatalog()
})

async function create(poster = false): Promise<void> {
  if (creating.value || !selected.value || !preview.value) return
  creating.value = true
  try {
    const template = selected.value
    const document = personalizeDoc(template.build(), title.value, org.value)
    const project = await projectStore.createProjectRemote({
      title: document.title,
      org: document.meta.org,
      type: template.name,
      templateId: template.id,
      document,
    })
    await router.push({ path: `/editor/${project.id}`, query: poster ? { create: 'poster' } : undefined })
  } catch (error) {
    toast.pushToast(error instanceof Error ? error.message : '创建项目失败，请稍后重试', 'error')
  } finally {
    creating.value = false
  }
}

function openAiGenerator(): void {
  const text = [
    title.value.trim() && `「${title.value.trim()}」`,
    selected.value?.name,
    org.value.trim() && `主办：${org.value.trim()}`,
    prompt.value.trim(),
  ]
    .filter(Boolean)
    .join('，')
  void router.push({ path: '/ai', query: { prompt: text } })
}
</script>

<template>
  <WorkspaceShell>
    <main class="create-page studio-create">
      <div class="create-heading">
        <div>
          <RouterLink class="create-back" to="/projects"><span>←</span>返回项目列表</RouterLink>
          <p class="eyebrow">Page workshop</p>
          <h1>制作一个校园活动页面</h1>
          <p>选一个场景直接开工，或带着需求去生成草稿。</p>
        </div>
        <div class="create-steps" aria-label="创建流程">
          <span class="is-active"><b>1</b> 描述活动</span><i /> <span><b>2</b> 生成页面</span><i />
          <span><b>3</b> 进入编辑</span>
        </div>
      </div>

      <div class="create-layout">
        <section class="create-form-card">
          <div class="create-section-heading">
            <span>01</span>
            <div>
              <h2>基础信息</h2>
              <p>先给活动起一个清晰的名字。</p>
            </div>
          </div>
          <label class="field">
            <span>活动名称</span>
            <input v-model="title" maxlength="40" :placeholder="preview?.title" />
            <small>留空将使用模板名称。</small>
          </label>
          <div class="field-row">
            <label class="field"
              ><span>组织者</span
              ><input v-model="org" maxlength="60" :placeholder="preview?.meta.org || '填写组织名称（选填）'"
            /></label>
            <label class="field">
              <span>活动类型</span>
              <select v-model="domain">
                <option v-for="item in DOMAINS" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
          </div>

          <div class="create-divider" />
          <div class="create-section-heading">
            <span>02</span>
            <div>
              <h2>选择页面模板</h2>
              <p>切换活动类型可以查看其他领域的模板。</p>
            </div>
          </div>
          <div id="templates" class="template-grid">
            <label v-for="template in templates" :key="template.id" class="template-option">
              <input v-model="selectedTemplate" name="template" type="radio" :value="template.id" />
              <img class="template-option__image" :src="covers[domain]" alt="" loading="lazy" decoding="async" />
              <span class="template-check"><Icon name="check" :size="12" /></span>
              <span class="template-code">{{ template.scene }}</span>
              <span class="template-art" aria-hidden="true"><i /><i /><i /></span>
              <strong>{{ template.name }}</strong>
              <small>{{ template.tagline }}</small>
            </label>
          </div>

          <div class="create-divider" />
          <div class="create-section-heading">
            <span>03</span>
            <div>
              <h2>让 AI 帮你构思页面</h2>
              <p>描述活动对象和参与方式，或者上传一张活动海报。</p>
            </div>
          </div>
          <label class="field">
            <span>活动需求</span>
            <textarea v-model="prompt" rows="4" maxlength="800" :placeholder="selected?.tagline" />
            <small>活动需求仅用于 AI 辅助生成，直接使用模板不会自动填写这些内容。</small>
          </label>
          <button class="poster-upload" type="button" :disabled="creating || !selected" @click="create(true)">
            <span class="poster-upload-icon"><Icon name="upload" :size="19" /></span>
            <span><strong>制作活动海报</strong><small>上传已有图片，或让 AI 生成新的视觉底图</small></span>
            <span class="poster-upload-action">开始制作</span>
          </button>

          <div class="create-form-actions">
            <RouterLink class="app-button app-button--secondary" to="/projects">取消</RouterLink>
            <button
              class="app-button app-button--secondary"
              type="button"
              :disabled="creating"
              @click="openAiGenerator"
            >
              <Icon name="spark" :size="16" /> AI 辅助生成
            </button>
            <button
              class="app-button app-button--primary"
              type="button"
              :disabled="creating || !selected"
              @click="create()"
            >
              <Icon name="wand" :size="16" /> {{ creating ? '正在创建…' : '使用模板进入页面工坊' }}
            </button>
          </div>
        </section>

        <aside v-if="preview && selected" class="create-preview" aria-live="polite">
          <div class="create-preview-header">
            <span>页面预览</span><span>{{ preview.pages.length }} 页</span>
          </div>
          <div class="create-phone">
            <div class="create-phone-nav">
              <span>{{ org.trim() || preview.meta.org || selected.scene }}</span
              ><span>•••</span>
            </div>
            <div class="create-phone-hero">
              <span>{{ selected.scene }}</span
              ><strong>{{ title.trim() || preview.title }}</strong>
            </div>
            <div class="create-phone-content">
              <strong>{{ selected.name }}</strong>
              <p>{{ selected.tagline }}</p>
              <div class="create-phone-info">
                <span>{{ preview.meta.startAt || '时间待补充' }}</span
                ><span>{{ preview.meta.place || '地点待补充' }}</span>
              </div>
              <div v-if="action" class="create-phone-button">{{ action }}</div>
            </div>
          </div>
          <div class="create-preview-list">
            <div v-for="(page, index) in preview.pages" :key="page.id">
              <span class="create-preview-check">{{ index + 1 }}</span
              ><span
                ><strong>{{ page.name }}</strong
                ><small>{{ page.blocks.length }} 个组件</small></span
              >
            </div>
          </div>
          <p class="create-preview-tip">模板是可编辑的示例。发布前请核对活动安排与表单字段。</p>
        </aside>
      </div>
    </main>
  </WorkspaceShell>
</template>

<style scoped>
.studio-create {
  --primary: #172c48;
  --brand-700: #172c48;
  --accent-600: #ad422d;
}
.create-preview,
.create-form-card {
  background: #fffdf7;
  min-width: 0;
}
.template-grid {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 165px), 1fr));
}
.template-option:has(input:checked),
.template-option:focus-within {
  outline: 3px solid #ec8069;
  outline-offset: 2px;
}
.template-option::after {
  background: linear-gradient(180deg, #172c4855, #0e2039db);
}
.template-code {
  padding-right: 24px;
}
.template-option strong {
  margin-top: auto;
}
.create-phone {
  max-width: 90%;
  overflow-wrap: anywhere;
}
.create-phone-nav,
.create-phone-hero {
  background: #172c48;
}
.create-phone-hero span {
  color: #ffa58e;
}
.create-phone-button {
  background: #172c48;
}
.create-preview-check {
  color: #172c48;
  background: #ffd9ca;
}
.create-phone span,
.create-phone p,
.create-preview-list small,
.create-preview-tip,
.template-option small {
  font-size: 11px;
}
.create-phone-nav {
  height: auto;
  padding: 10px;
}
.create-preview-list strong,
.create-phone-button {
  font-size: 12px;
}
.create-form-actions {
  flex-wrap: wrap;
}
@media (max-width: 1160px) {
  .create-preview {
    display: block;
  }
  .create-phone {
    display: none;
  }
  .create-preview-list {
    padding-top: 14px;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  }
}
</style>
