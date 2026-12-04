import type { HexianState } from '../core/types'
import type { ReconcileView } from '../domain/reconcile'
import { StatusPill } from '../library'
import { pointLabel } from '../domain/seed'

const statusText: Record<string, { label: string; tone: 'good' | 'warn' | 'neutral' }> = {
  confirmed: { label: '已认线', tone: 'good' },
  suggested: { label: '共有建议', tone: 'good' },
  ambiguous: { label: '撞号待核', tone: 'warn' },
  open: { label: '有可行配法', tone: 'neutral' },
  missing: { label: '缺回报 / 对不上', tone: 'warn' },
}

export default function LineRoster({ state, view }: { state: HexianState; view: ReconcileView }) {
  return (
    <section className="panel side-panel" aria-label="已签交接线路">
      <header className="panel-head">
        <h2>已签交接线路</h2>
        <StatusPill tone="neutral">{state.batches[0]?.handoffNo}</StatusPill>
      </header>
      <p className="panel-hint">认线只依据这份已签交接：同号两头必须对上下列起终点。</p>
      <ol className="line-roster">
        {state.lines.map(line => {
          const status = view.lineStatus[line.id] ?? { state: 'missing' as const }
          const meta = statusText[status.state]
          const confirmation = status.confirmation
          return (
            <li key={line.id} className={'roster-line status-' + status.state}>
              <div className="roster-title">
                <code>{line.code}</code>
                <strong>{line.name}</strong>
                <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
              </div>
              <div className="roster-route">
                <span>{pointLabel(state, line.fromPointId)}</span>
                <span className="roster-arrow">→</span>
                <span>{pointLabel(state, line.toPointId)}</span>
              </div>
              {confirmation && (
                <div className="roster-confirmed">
                  贴号 {confirmation.tag} · 回报 {state.reports.find(r => r.id === confirmation.fromReportId)?.receiptNo} /
                  {' '}{state.reports.find(r => r.id === confirmation.toReportId)?.receiptNo}
                  {confirmation.simulated ? '（邻页演练）' : ''}
                </div>
              )}
              {status.state === 'missing' && <div className="roster-note">{line.note}</div>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
