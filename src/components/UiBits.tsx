import type { ReactNode } from 'react'
import { StatusPill } from '../library'
import type { Tone } from '../core/types'

export function Notice({ tone = 'warn', children, testId }: { tone?: Tone; children: ReactNode; testId?: string }) {
  if (!children) return null
  return (
    <div className={'notice notice-' + tone} role="alert" data-testid={testId}>
      <StatusPill tone={tone}>{tone === 'good' ? '已受理' : tone === 'warn' ? '需处理' : '提示'}</StatusPill>
      <div className="notice-body">{children}</div>
    </div>
  )
}

export function MetricStrip({ items }: { items: Array<{ label: string; value: string | number; detail?: string; tone?: Tone }> }) {
  return (
    <dl className="metrics">
      {items.map(metric => (
        <div className="metric" key={metric.label} data-tone={metric.tone ?? 'neutral'}>
          <dt>{metric.label}</dt>
          <dd>
            <strong>{metric.value}</strong>
            {metric.detail && <small>{metric.detail}</small>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <div className="progress-wrap">
      <div className="progress-meta">
        <span>{label}</span>
        <code>{done}/{total}</code>
      </div>
      <div className="progress-track" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} aria-label={label}>
        <span className="progress-fill" style={{ width: percent + '%' }} data-complete={done === total} />
      </div>
    </div>
  )
}
