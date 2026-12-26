import type { Souvenir } from '@/services/souvenirs'

export const kinds = { poster: '海报', theatre: '剧场', activity: '活动' }
export const fabrics = {
  coral: { name: '落霞', color: '#e9785b' },
  pine: { name: '松林', color: '#478f83' },
  sea: { name: '海风', color: '#537bbb' },
}
export type Fabric = keyof typeof fabrics
export type Decor = { fabric: Fabric; lamp: boolean; whale: boolean }

export function parseDecor(raw: string | null): Decor {
  const defaults: Decor = { fabric: 'coral', lamp: true, whale: true }
  try {
    const value = JSON.parse(raw ?? 'null')
    if (typeof value?.fabric === 'string' && Object.prototype.hasOwnProperty.call(fabrics, value.fabric))
      defaults.fabric = value.fabric
    for (const key of ['lamp', 'whale'] as const) {
      if (typeof value?.[key] === 'boolean') defaults[key] = value[key]
    }
  } catch {
    /* Invalid local settings are treated as an undecorated room. */
  }
  return defaults
}

// Only the souvenir service supplies history. No journal contents or submission data.
export function timeline(items: readonly Souvenir[]) {
  return items
    .filter(
      (item) =>
        Object.prototype.hasOwnProperty.call(kinds, item.kind) &&
        Number.isFinite(item.at) &&
        item.at > 0 &&
        Number.isFinite(new Date(item.at).valueOf())
    )
    .sort((a, b) => a.at - b.at)
}

export function snapshot(history: readonly Souvenir[], selectedId?: string) {
  const index = history.findIndex((item) => item.id === selectedId)
  const count = index < 0 ? history.length : index + 1
  const counts = { poster: 0, theatre: 0, activity: 0 }
  for (const item of history.slice(0, count)) counts[item.kind]++
  const current = history[count - 1]
  const link = current && /^\/(?![\/\\])[^\s\\]*$/.test(current.url) ? current.url : null
  return { count, counts, current, link }
}
