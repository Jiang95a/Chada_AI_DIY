import { decodeStudioFile, encodeStudioFile, type StudioFile } from './studioFile'
import { parseGraph } from './boardGraph'
export interface BoardRecord {
  id: string
  name: string
  at: number
  content: string
}
const key = (owner: string) => 'xy:studio:v1:' + encodeURIComponent(owner)
export function listBoards(owner: string): BoardRecord[] {
  if (!owner) return []
  const stored = JSON.parse(localStorage.getItem(key(owner)) ?? '[]') as BoardRecord[]
  if (
    !Array.isArray(stored) ||
    stored.some(
      (r) =>
        !r ||
        typeof r.id !== 'string' ||
        typeof r.name !== 'string' ||
        !Number.isFinite(r.at) ||
        typeof r.content !== 'string'
    )
  )
    throw Error('画布目录不可用，暂不覆盖')
  return stored
}
export function readBoard(text: string) {
  const file = decodeStudioFile(text)
  return { ...file, graph: parseGraph(file.graph) }
}
export function saveBoard(owner: string, file: StudioFile, previous?: BoardRecord): BoardRecord {
  if (!owner) throw Error('请先确认账号')
  const records = listBoards(owner)
  if (previous && records.find((r) => r.id === previous.id)?.at !== previous.at)
    throw Error('其他窗口已修改或删除该画布，请另存副本')
  const content = encodeStudioFile(file)
  readBoard(content)
  const next = {
    id: previous?.id ?? crypto.randomUUID(),
    name: file.title.trim() || file.brief.trim().slice(0, 25) || '未命名画布',
    at: Math.max(Date.now(), (previous?.at ?? 0) + 1),
    content,
  }
  localStorage.setItem(key(owner), JSON.stringify([next, ...records.filter((r) => r.id !== next.id)]))
  return next
}
export function deleteBoard(owner: string, record: BoardRecord) {
  const records = listBoards(owner)
  if (!owner || records.find((r) => r.id === record.id)?.at !== record.at) throw Error('画布已发生变化，请刷新')
  localStorage.setItem(key(owner), JSON.stringify(records.filter((r) => r.id !== record.id)))
}
export function downloadBoard(file: StudioFile) {
  const link = document.createElement('a')
  const data = encodeStudioFile(file)
  readBoard(data)
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  link.download = (file.title || '未命名画布').replace(/[^\p{L}\p{N} _-]/gu, '_') + '.xinyu.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
