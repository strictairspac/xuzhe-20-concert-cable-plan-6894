import config from '../../brief.json'

export const meta = config
export const routes = ['/', '/check', '/reports', '/release'] as const
export const moduleNames = ['落场概览', '核线页面', '线头回报', '批次放行'] as const

export const roles = [
  { value: 'operator', label: '录入员' },
  { value: 'reviewer', label: '复核员' },
  { value: 'reader', label: '访客' },
] as const

export function rowTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

export function fullTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

export function tabShort(tabId: string): string {
  if (tabId.startsWith('T-')) return tabId.slice(2)
  return tabId.slice(0, 6)
}
