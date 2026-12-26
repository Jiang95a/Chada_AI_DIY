export const coreLabels = ['活动需求', '页面规划', '组件预览', '报名沙盘', 'AI 复核', '人工决策']
export const creativeLabels = { copy: '文案', constraint: '约束', note: '注释' }
export type CreativeKind = keyof typeof creativeLabels
export type Point = { x: number; y: number }
export type BoardNode = Point & { id: string } & (
    { kind: 'core' } | { kind: CreativeKind; title: string; text: string }
  )
export type BoardEdge = { from: string; to: string }
// The six core slots always run in order. Only user-created edges are stored.
export type BoardGraph = { nodes: BoardNode[]; edges: BoardEdge[] }
export const coreEdges = coreLabels.slice(1).map((_, i) => ({ from: String(i), to: String(i + 1) }))
export const limits = { nodes: 30, edges: 64, coordinate: 10000, title: 32, text: 500 }
export const card = { width: 342, height: 314, gap: 54 }

export function positionAt(index: number): Point {
  const i = index - coreLabels.length
  const col = i < 0 ? (index < 3 ? index : 5 - index) : i % 3
  const row = i < 0 ? Math.floor(index / 3) : -1 - Math.floor(i / 3)
  return { x: col * (card.width + card.gap), y: row * (card.height + card.gap) }
}

export function defaultGraph(): BoardGraph {
  return {
    nodes: coreLabels.map((_, i) => ({ id: String(i), kind: 'core', ...positionAt(i) })),
    edges: [],
  }
}

export function connectionError(graph: BoardGraph, { from, to }: BoardEdge): string {
  if (from === to) return '不能连接自身'
  if (![from, to].every((id) => graph.nodes.some((node) => node.id === id))) return '连接节点不存在'
  if (graph.edges.length >= limits.edges) return '连线数量已达上限'
  const edges = [...coreEdges, ...graph.edges]
  if (edges.some((edge) => edge.from === from && edge.to === to)) return '该连接已存在'
  const reachable = new Set([to])
  for (const id of reachable) {
    if (id === from) return '无法连接：会形成环路'
    for (const edge of edges) if (edge.from === id) reachable.add(edge.to)
  }
  return ''
}

function fields(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== keys.length ||
    !keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  ) {
    throw new Error('画布数据字段不正确')
  }
}

function coordinate(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > limits.coordinate) {
    throw new Error('节点坐标无效')
  }
  return value
}

export function parseGraph(raw: unknown): BoardGraph {
  fields(raw, ['nodes', 'edges'])
  const { nodes, edges } = raw
  if (
    !Array.isArray(nodes) ||
    nodes.length < coreLabels.length ||
    nodes.length > limits.nodes ||
    !Array.isArray(edges) ||
    edges.length > limits.edges
  )
    throw new Error('画布节点或连线数量无效')
  const graph: BoardGraph = { nodes: [], edges: [] }
  for (const [i, value] of nodes.entries()) {
    const core = i < coreLabels.length
    const keys = ['kind', 'id', 'x', 'y']
    fields(value, core ? keys : [...keys, 'title', 'text'])
    const { id, kind, title, text } = value
    const point = { x: coordinate(value.x), y: coordinate(value.y) }
    if (core) {
      if (kind !== 'core' || id !== String(i)) throw new Error('核心节点缺失或顺序错误')
      graph.nodes.push({ id: String(i), kind, ...point })
    } else {
      if (
        typeof id !== 'string' ||
        !/^n[1-9]\d{0,7}$/.test(id) ||
        graph.nodes.some((n) => n.id === id) ||
        (kind !== 'copy' && kind !== 'constraint' && kind !== 'note') ||
        typeof title !== 'string' ||
        !title.trim() ||
        title.length > limits.title ||
        /[\r\n]/.test(title) ||
        typeof text !== 'string' ||
        text.length > limits.text
      )
        throw new Error('创作节点无效或编号重复')
      graph.nodes.push({ id, kind, title, text, ...point })
    }
  }
  for (const value of edges) {
    fields(value, ['from', 'to'])
    const { from, to } = value
    if (typeof from !== 'string' || typeof to !== 'string') throw new Error('连线端点无效')
    const error = connectionError(graph, { from, to })
    if (error) throw new Error(error)
    graph.edges.push({ from, to })
  }
  return graph
}

// Walk upstream from the two inputs, emitting each dependency before its consumer.
// Only copy/constraint paths carry content; notes and other core slots are references.
export function contribution(graph: BoardGraph) {
  const visited = new Set<string>()
  const inputs = new Set<BoardEdge>()
  const lines: string[] = []
  function visit(id: string) {
    if (visited.has(id)) return
    visited.add(id)
    for (const edge of graph.edges) {
      if (edge.to !== id) continue
      const node = graph.nodes.find((n) => n.id === edge.from)
      if (node?.kind !== 'copy' && node?.kind !== 'constraint') continue
      inputs.add(edge)
      visit(node.id)
    }
    const node = graph.nodes.find((n) => n.id === id)
    if (node && node.kind !== 'core' && node.text.trim())
      lines.push(`${creativeLabels[node.kind]}：${node.text.trim()}`)
  }
  visit('0')
  visit('1')
  return { inputs, text: lines.join('\n') }
}

export function contextFor(graph: BoardGraph): string {
  return contribution(graph)
    .text.slice(0, 500)
    .replace(/[\uD800-\uDBFF]$/, '')
}
