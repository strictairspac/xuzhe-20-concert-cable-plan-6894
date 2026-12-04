import type { HexianState } from './types'

export const STATE_KEY = 'qixian-hexian:state:v1'
export const PRESENCE_KEY = 'qixian-hexian:presence:v1'
const TAB_ID_KEY = 'qixian-hexian:tab-id'

export function newId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14)
  return `${prefix}-${random}`
}

export function getTabId(): string {
  try {
    const existing = sessionStorage.getItem(TAB_ID_KEY)
    if (existing) return existing
    const id = 'T-' + Math.random().toString(16).slice(2, 6).toUpperCase()
    sessionStorage.setItem(TAB_ID_KEY, id)
    return id
  } catch {
    return 'T-UNKNOWN'
  }
}

export function parseState(raw: string | null): HexianState | undefined {
  if (!raw) return undefined
  try {
    const data = JSON.parse(raw) as HexianState
    if (
      data &&
      data.schema === 1 &&
      Array.isArray(data.points) &&
      Array.isArray(data.lines) &&
      Array.isArray(data.batches) &&
      Array.isArray(data.reports) &&
      Array.isArray(data.confirmations) &&
      Array.isArray(data.events) &&
      data.releases &&
      ['operator', 'reviewer', 'reader'].includes(data.role)
    ) {
      return data
    }
  } catch {
    return undefined
  }
  return undefined
}

export function readState(): HexianState | undefined {
  try {
    return parseState(localStorage.getItem(STATE_KEY))
  } catch {
    return undefined
  }
}

/** 单次 setItem 对同一 key 是原子的；读-改-写在同步调用段内完成 */
export function writeState(state: HexianState): string {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出核线凭证。'
  }
}

export interface PresenceEntry {
  at: number
  path: string
}

export function readPresence(): Record<string, PresenceEntry> {
  try {
    return JSON.parse(localStorage.getItem(PRESENCE_KEY) ?? '{}') as Record<string, PresenceEntry>
  } catch {
    return {}
  }
}

export function writePresence(map: Record<string, PresenceEntry>): void {
  try {
    localStorage.setItem(PRESENCE_KEY, JSON.stringify(map))
  } catch {
    /* 在线指示失败不影响认线 */
  }
}

/** 每 2 秒上报本标签页心跳，离开时清除；返回停止函数 */
export function startPresence(tabId: string): () => void {
  const beat = () => {
    const now = Date.now()
    const map = readPresence()
    for (const [id, entry] of Object.entries(map)) {
      if (now - entry.at > 10000) delete map[id]
    }
    map[tabId] = { at: now, path: window.location.pathname }
    writePresence(map)
  }
  beat()
  const timer = window.setInterval(beat, 2000)
  const clear = () => {
    const map = readPresence()
    delete map[tabId]
    writePresence(map)
    window.clearInterval(timer)
  }
  window.addEventListener('beforeunload', clear)
  return () => {
    window.removeEventListener('beforeunload', clear)
    clear()
  }
}
