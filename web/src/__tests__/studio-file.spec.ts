import { describe, expect, it } from 'vitest'
import { createBlock } from '@/data/blockCatalog'
import { createBlankDoc, createDocFromTemplate, TEMPLATES } from '@/data/templates'
import { localDoc, planToDoc } from '@/services/planner'
import { decodeStudioFile, encodeStudioFile, type StudioFile } from '@/services/studioFile'
import { BLOCK_TYPES, type Doc } from '@/types/editor'

function project(doc: Doc | null = createBlankDoc()): StudioFile {
  return {
    brief: '活动\n需求',
    title: '活动项目',
    scene: 'club',
    doc,
    graph: { custom: ['a', true, null] },
    accepted: false,
  }
}

function fixture() {
  const doc = createBlankDoc()
  doc.pages[0]!.blocks = BLOCK_TYPES.map((type) => createBlock(type))
  return JSON.parse(encodeStudioFile(project(doc)))
}

describe('创作画布项目文件', () => {
  it.each(TEMPLATES)('完整保留 $id 页面、按钮目标、照片及内容，但每次导入都是新草稿', ({ id }) => {
    const doc = createDocFromTemplate(id)
    doc.published = { at: 123, url: 'https://private.example', slug: doc.slug }
    const before = JSON.parse(JSON.stringify(doc))
    const file = { ...project(doc), accepted: true, projectId: 'private-project', token: 'private-token' }
    const encoded = encodeStudioFile(file)
    expect(doc).toEqual(before)
    expect(encoded).not.toContain(doc.id)
    expect(encoded).not.toContain(doc.slug)
    expect(encoded).not.toContain('private')
    expect(Object.keys(JSON.parse(encoded).doc).sort()).toEqual(['meta', 'pages', 'theme', 'title'])
    const restored = decodeStudioFile(encoded)
    expect(restored).toEqual({
      ...project(doc),
      accepted: true,
      doc: {
        ...doc,
        id: expect.any(String),
        slug: expect.any(String),
        createdAt: expect.any(Number),
        updatedAt: expect.any(Number),
        published: null,
      },
    })
    expect(restored.doc!.id).not.toBe(doc.id)
    expect(restored.doc!.slug).not.toBe(doc.slug)
    expect(decodeStudioFile(encoded).doc!.id).not.toBe(restored.doc!.id)
    expect(JSON.parse(encodeStudioFile(restored))).toEqual(JSON.parse(encoded))
  })

  it('本地规划器生成的文档保留页面关系和提取的元数据', () => {
    const { doc } = localDoc('生成一个社团招新报名页，地点：三教，名额：80人')
    const restored = decodeStudioFile(encodeStudioFile(project(doc))).doc!
    expect(restored.pages).toEqual(doc.pages)
    expect(restored.meta).toEqual(doc.meta)
  })

  it('支持仅有画布的草稿，不解释节点结构或文本', () => {
    const file = { ...project(null), graph: { future: { text: '<script>纯文本</script>' } } }
    expect(decodeStudioFile(encodeStudioFile(file))).toEqual(file)
  })

  it('支持规划器生成的可选角色、外链、上传图片和全部组件默认值', () => {
    const doc = planToDoc({
      intent: '',
      reason: '',
      pages: [
        {
          role: 'home',
          name: '首页',
          blocks: [
            { type: 'button', props: { action: { type: 'url', url: 'https://example.com/?a=1&b=2' } } },
            { type: 'image', props: { url: 'data:image/jpeg;base64,/9j/2Q==' } },
            ...BLOCK_TYPES.map((type) => ({ type })),
          ],
        },
      ],
    })
    expect(decodeStudioFile(encodeStudioFile(project(doc))).doc!.pages).toEqual(JSON.parse(JSON.stringify(doc.pages)))
  })

  it.each([
    'javascript:alert(1)',
    'ja\nvascript:1',
    'DATA:text/html,1',
    'data:image/svg+xml;base64,AAAA',
    '//example.com',
    'file:///test',
    'https://user:pass@example.com',
    'https://example.com/?access_token=secret',
    'https://x/\") ;color:red',
  ])('拒绝危险地址 %s，包括隐藏组件及非活动动作', (value) => {
    for (const type of ['banner', 'image', 'qrcode', 'button'] as const) {
      const doc = createBlankDoc()
      const block = createBlock(type)
      block.hidden = true
      if (type === 'button') block.props.action.url = value
      else block.props[type === 'banner' ? 'image' : 'url'] = value
      doc.pages[0]!.blocks.push(block)
      expect(() => encodeStudioFile(project(doc))).toThrow()
    }
  })

  it('拒绝错误格式、额外绑定、危险键及非法值，不允许 normalizeDoc 修复后通过', () => {
    for (const change of [
      { version: '1' },
      { format: 'other' },
      { doc: [] },
      { accepted: 1 },
      { scene: null },
      { title: 2 },
      { brief: '<script>alert(1)</script>' },
      { token: 'abc' },
      { graph: JSON.parse('{"a":[{"__proto__":1}]}') },
      { graph: { constructor: {} } },
      { graph: { access_token: 'abc' } },
      { graph: { projectId: 'secret' } },
    ])
      expect(() => decodeStudioFile(JSON.stringify({ ...fixture(), ...change }))).toThrow()
    for (const change of [
      { published: null },
      { id: 'old' },
      { slug: 'old' },
      { pages: [] },
      { meta: { capacity: '10' } },
    ]) {
      const file = fixture()
      Object.assign(file.doc, change)
      expect(() => decodeStudioFile(JSON.stringify(file))).toThrow()
    }
    expect(() => decodeStudioFile('{')).toThrow()
    expect(() => encodeStudioFile({ ...project(), graph: [NaN] })).toThrow()
  })

  it('拒绝越界、可执行内容、错误组件类型和断开的页面关系', () => {
    const file = fixture()
    const page = file.doc.pages[0]
    const [nav, banner, heading, body, image, card, button, form, radio] = page.blocks
    for (const [target, change] of [
      [file.doc.theme, { bg: 'url(https://x)' }],
      [file.doc.theme, { spacing: 100 }],
      [page, { role: 'evil' }],
      [page, { blocks: Array(65).fill(nav) }],
      [page, { blocks: [nav, nav] }],
      [nav, { type: 'html' }],
      [nav, { hidden: 'false' }],
      [nav.style, { align: 'bogus' }],
      [banner.props, { image: 'javascript:1' }],
      [banner.props, { height: -1 }],
      [heading.props, { size: 'huge' }],
      [body.props, { text: '<img onerror=alert(1)>' }],
      [body.props, { onclick: 'alert(1)' }],
      [image.props, { url: {} }],
      [card.props.items[0], { icon: 'unknown' }],
      [button.props.action, { pageId: 'missing' }],
      [button.props.action, { type: 'eval' }],
      [form.props.fields[0], { type: 'file' }],
      [form.props.fields[0], { required: 1 }],
      [radio.props, { options: [42] }],
    ]) {
      const encoded = JSON.stringify(file, function (key, value) {
        return value === target ? { ...target, ...change } : value
      })
      expect(() => decodeStudioFile(encoded)).toThrow()
    }
  })

  it('按 UTF-8 字节限制文件与画布，限制页面数和嵌套深度', () => {
    const file = fixture()
    const page = file.doc.pages[0]
    file.doc.pages = Array.from({ length: 17 }, (_, i) => ({ ...page, id: `page${i}`, blocks: [] }))
    expect(() => decodeStudioFile(JSON.stringify(file))).toThrow()
    expect(() => encodeStudioFile({ ...project(), graph: '汉'.repeat(90000) })).toThrow()
    expect(() => decodeStudioFile(' '.repeat(4 * 1024 * 1024) + encodeStudioFile(project()))).toThrow()
    const graph = JSON.parse('['.repeat(40) + ']'.repeat(40))
    expect(() => decodeStudioFile(JSON.stringify({ ...fixture(), graph }))).toThrow()
  })
})
