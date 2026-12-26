import { FIELD_TYPE_LABELS, fieldsFor, INFO_ICON_OPTIONS } from '@/data/blockCatalog'
import { PHOTO_LIBRARY } from '@/data/photoLibrary'
import { isBlockType, type BlockType, type Doc } from '@/types/editor'
import { normalizeDoc } from '@/utils/doc'

export interface StudioFile {
  brief: string
  title: string
  scene: string
  doc: Doc | null
  graph: unknown
  accepted: boolean
}

const FORMAT = 'chada-studio'
const VERSION = 1
const MAX_BYTES = 4 * 1024 * 1024
const roles = ['home', 'content', 'form', 'success']
const encoder = new TextEncoder()

type RecordValue = Record<string, unknown>

function check(ok: unknown, message = '项目文件内容不符合规范'): asserts ok {
  if (!ok) throw new Error(message)
}

function limit(text: string, bytes: number) {
  check(text.length <= bytes && encoder.encode(text).length <= bytes, '项目文件或画布数据过大')
}

function portableKey(key: string) {
  const normalized = key.replace(/[-_]/g, '')
  return (
    key !== '__proto__' &&
    !/^(?:constructor|prototype|password|token|accessToken|refreshToken|apiKey|secret|authorization|cookie|credentials|projectId|docId|published)$/i.test(
      normalized
    )
  )
}

// graph 的节点、连线等语义由调用方校验；这里只检查有界 JSON 和不可携带的键。
function checkGraph(value: unknown, depth = 0) {
  check(depth <= 32, '画布数据嵌套过深')
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value)) return
  check(typeof value === 'object')
  if (Array.isArray(value)) {
    for (const item of value) checkGraph(item, depth + 1)
    return
  }
  const proto = Object.getPrototypeOf(value)
  check(proto === null || proto === Object.prototype)
  for (const [key, item] of Object.entries(value)) {
    check(portableKey(key), '画布含不可移植字段')
    checkGraph(item, depth + 1)
  }
}

function record(value: unknown, keys: string[], optional: string[] = []): RecordValue {
  check(value && typeof value === 'object' && !Array.isArray(value))
  check(
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key)) &&
      Object.keys(value).every((key) => keys.includes(key) || optional.includes(key)),
    '项目字段缺失或不受支持'
  )
  return value as RecordValue
}

function list(value: unknown, max: number): unknown[] {
  check(Array.isArray(value) && value.length <= max, '项目列表无效或数量超限')
  return value
}

function text(value: unknown, max = 2000): string {
  check(typeof value === 'string' && value.length <= max, '项目文本类型错误或长度超限')
  check(
    !/<\s*\/?[a-z!]|(?:javascript|vbscript)\s*:|data\s*:\s*(?:text\/html|image\/svg)|\bon[a-z]+\s*=/i.test(value),
    '项目不允许包含可执行内容'
  )
  return value
}

function choice(value: unknown, options: string[]) {
  check(typeof value === 'string' && options.includes(value), '项目选项无效')
}

function range(value: unknown, min: number, max: number, integer = true) {
  check(
    typeof value === 'number' && (!integer || Number.isInteger(value)) && value >= min && value <= max,
    '项目数值超出范围'
  )
}

function color(value: unknown, empty = false) {
  if (empty && value === '') return
  check(typeof value === 'string' && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value), '颜色值无效')
}

function uniqueId(value: unknown, ids: Set<string>) {
  const id = text(value, 128)
  check(/^[\w-]+$/.test(id) && !(id in Object.prototype) && id !== 'prototype' && !ids.has(id), '项目标识无效或重复')
  ids.add(id)
}

function url(value: unknown) {
  if (value === '') return
  const raw = text(value, 2048)
  check(/^https?:\/\/[^/]/i.test(raw) && !/[\s\p{Cc}\\"'`<>()]/u.test(raw), '仅支持安全的 HTTP(S) 地址')
  const parsed = new URL(raw)
  check(!parsed.username && !parsed.password, '地址不可包含登录凭据')
  parsed.searchParams.forEach((_, key) => check(portableKey(key), '地址不可包含凭据或项目绑定'))
}

// 内置照片按稳定标识传输，避免把本机构建的资源路径带到另一版本。
function image(value: unknown, exporting: boolean) {
  check(typeof value === 'string')
  const photo = PHOTO_LIBRARY.find((item) => (exporting ? item.url === value : `photo:${item.id}` === value))
  if (photo) return exporting ? `photo:${photo.id}` : photo.url
  if (/^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(value)) return value
  url(value)
  return value
}

function options(value: unknown) {
  for (const option of list(value, 64)) text(option, 256)
}

function propsFor(type: BlockType, raw: unknown, pages: Set<string>, exporting: boolean) {
  const fields = fieldsFor(type)
  const props = record(
    raw,
    fields.map((field) => field.key)
  )
  for (const field of fields) {
    const value = props[field.key]
    switch (field.kind) {
      case 'text':
        if (field.key === 'image' || (type === 'image' && field.key === 'url'))
          props[field.key] = image(value, exporting)
        else if (field.key === 'url') url(value)
        else text(value)
        break
      case 'textarea':
        text(value, 10000)
        break
      case 'switch':
        check(typeof value === 'boolean')
        break
      case 'select':
        choice(
          value,
          field.options.map((item) => item.value)
        )
        break
      case 'number':
        range(value, field.min ?? 0, field.max ?? 1000)
        break
      case 'color':
        color(value)
        break
      case 'lines':
        options(value)
        break
      case 'action': {
        const action = record(value, ['type', 'url', 'pageId'], ['targetRole'])
        choice(action.type, ['page', 'url', 'submit', 'none'])
        if (Object.prototype.hasOwnProperty.call(action, 'targetRole')) choice(action.targetRole, roles)
        url(action.url)
        check(action.pageId === '' || pages.has(text(action.pageId, 128)), '按钮目标页面不存在')
        break
      }
      case 'fields': {
        const ids = new Set<string>()
        for (const row of list(value, 32)) {
          const item = record(row, ['id', 'label', 'type', 'required', 'placeholder', 'options'])
          uniqueId(item.id, ids)
          text(item.label)
          text(item.placeholder)
          choice(
            item.type,
            FIELD_TYPE_LABELS.map((field) => field.value)
          )
          check(typeof item.required === 'boolean')
          options(item.options)
        }
        break
      }
      case 'items': {
        const ids = new Set<string>()
        for (const row of list(value, 32)) {
          const item = record(row, ['id', 'icon', 'label', 'value'])
          uniqueId(item.id, ids)
          text(item.label)
          text(item.value)
          choice(
            item.icon,
            INFO_ICON_OPTIONS.map((icon) => icon.value)
          )
        }
        break
      }
    }
  }
}

function validateDoc(raw: unknown, exporting: boolean) {
  const doc = record(raw, ['title', 'theme', 'meta', 'pages'])
  check(text(doc.title, 40).trim())
  const theme = record(doc.theme, [
    'primary',
    'accent',
    'bg',
    'text',
    'radius',
    'fontScale',
    'spacing',
    'buttonStyle',
    'font',
  ])
  for (const key of ['primary', 'accent', 'bg', 'text']) color(theme[key])
  range(theme.radius, 0, 32, false)
  range(theme.fontScale, 0.9, 1.2, false)
  range(theme.spacing, 0.8, 1.6, false)
  choice(theme.buttonStyle, ['solid', 'gradient', 'outline'])
  choice(theme.font, ['sans', 'serif', 'round'])
  const labels = ['org', 'startAt', 'place', 'deadline', 'contact']
  const meta = record(doc.meta, [...labels, 'capacity'])
  for (const key of labels) text(meta[key])
  range(meta.capacity, 0, 999999)

  const pageIds = new Set<string>()
  const blockIds = new Set<string>()
  const pages = list(doc.pages, 16).map((rawPage) => {
    const page = record(rawPage, ['id', 'name', 'role', 'bg', 'blocks'])
    uniqueId(page.id, pageIds)
    check(text(page.name, 16).trim())
    choice(page.role, roles)
    color(page.bg, true)
    return page
  })
  check(
    pages.some((page) => page.role === 'home'),
    '项目缺少首页'
  )
  for (const page of pages) {
    for (const rawBlock of list(page.blocks, 64)) {
      const block = record(rawBlock, ['id', 'type', 'style', 'props', 'hidden'])
      uniqueId(block.id, blockIds)
      check(isBlockType(block.type) && typeof block.hidden === 'boolean', '不支持的组件或显示状态')
      const style = record(block.style, ['bg', 'paddingX', 'paddingY', 'radius', 'align'])
      color(style.bg, true)
      for (const key of ['paddingX', 'paddingY', 'radius']) range(style[key], 0, 128)
      choice(style.align, ['left', 'center', 'right'])
      propsFor(block.type, block.props, pageIds, exporting)
    }
  }
}

function validate(raw: unknown, exporting: boolean) {
  const file = record(raw, ['format', 'version', 'brief', 'title', 'scene', 'doc', 'graph', 'accepted'])
  check(file.format === FORMAT && file.version === VERSION, '不支持的项目文件格式或版本')
  check(typeof file.accepted === 'boolean')
  const brief = text(file.brief, 10000)
  const title = text(file.title, 128)
  const scene = text(file.scene, 128)
  const { format, version, doc, graph, accepted } = file
  checkGraph(graph)
  limit(JSON.stringify(graph), 256 * 1024)
  if (doc !== null) validateDoc(doc, exporting)
  return { format, version, brief, title, scene, doc, graph, accepted }
}

export function encodeStudioFile({ brief, title, scene, doc, graph, accepted }: StudioFile): string {
  // 只投影创作内容；JSON 副本同时隔离 Vue 响应式对象和可选的 undefined targetRole。
  const content = doc === null ? null : { title: doc.title, theme: doc.theme, meta: doc.meta, pages: doc.pages }
  checkGraph(graph)
  const json = JSON.stringify({ format: FORMAT, version: VERSION, brief, title, scene, doc: content, graph, accepted })
  limit(json, MAX_BYTES)
  const result = JSON.stringify(validate(JSON.parse(json), true))
  limit(result, MAX_BYTES)
  return result
}

export function decodeStudioFile(text: string): StudioFile {
  check(typeof text === 'string')
  limit(text, MAX_BYTES)
  const file = validate(JSON.parse(text), false)
  // normalizeDoc 只负责创建全新的草稿身份，不能用它容错或静默丢弃非法组件。
  const doc = file.doc === null ? null : normalizeDoc(file.doc)
  check(file.doc === null || doc)
  const { brief, title, scene, graph, accepted } = file
  return { brief, title, scene, graph, accepted, doc }
}
