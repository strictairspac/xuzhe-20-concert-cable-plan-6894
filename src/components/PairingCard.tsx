import { useRef, useState } from 'react'
import type { Pairing } from '../domain/reconcile'
import type { HexianState } from '../core/types'
import { pointLabel } from '../domain/seed'
import { rowTime, tabShort } from '../core/workspace'
import { Button, StatusPill } from '../library'

interface Props {
  pairing: Pairing
  state: HexianState
  kind: 'suggestion' | 'manual' | 'confirmed'
  disabled?: boolean
  onConfirm?: (pairing: Pairing) => unknown
  confirmationTab?: string
  confirmationAt?: string
  confirmationMethod?: string
  testId?: string
}

function EndBlock({ state, reportId, role }: { state: HexianState; reportId: string; role: '起点' | '终点' }) {
  const report = state.reports.find(item => item.id === reportId)
  if (!report) return <div className="end-block missing">回报 {reportId} 已不存在</div>
  const point = state.points.find(item => item.id === report.pointId)
  return (
    <div className={'end-block end-' + role}>
      <div className="end-head">
        <span className="end-role">{role}那头</span>
        <code className="receipt-no">{report.receiptNo}</code>
      </div>
      <div className="end-point" title={pointLabel(state, report.pointId)}>
        <strong>{point?.code ?? report.pointId}</strong>
        <span>{point?.label ?? report.pointId}</span>
      </div>
      <div className="end-meta">
        <span>{report.reporter}</span>
        <span>{rowTime(report.at)}</span>
        <span className="side-tag">{report.side} 端</span>
      </div>
    </div>
  )
}

export default function PairingCard({
  pairing,
  state,
  kind,
  disabled,
  onConfirm,
  confirmationTab,
  confirmationAt,
  confirmationMethod,
  testId,
}: Props) {
  const [busy, setBusy] = useState(false)
  const guard = useRef(false)
  const line = state.lines.find(item => item.id === pairing.lineId)

  async function handleClick() {
    if (guard.current || disabled || !onConfirm) return
    guard.current = true
    setBusy(true)
    try {
      await onConfirm(pairing)
    } finally {
      setBusy(false)
      guard.current = false
    }
  }

  return (
    <article
      className={'pair-card kind-' + kind}
      data-testid={testId ?? `pair-card-${pairing.key}`}
      data-line={pairing.lineId}
    >
      <header className="pair-card-head">
        <span className="tag-chip" title="线头贴号短号（同号两头需对上线路起终点；08 与 8 视为同号）">
          贴号 <b>{state.reports.find(item => item.id === pairing.fromReportId)?.tag ?? pairing.tag}</b>
        </span>
        <span className="line-code">
          <code>{line?.code ?? pairing.lineId}</code>
          {line && <span>{line.name}</span>}
        </span>
        {kind === 'suggestion' && <StatusPill tone="good">所有最佳配法共有</StatusPill>}
        {kind === 'manual' && <StatusPill tone="warn">待人工核对</StatusPill>}
        {kind === 'confirmed' && <StatusPill tone="good">已确认</StatusPill>}
      </header>

      <div className="pair-flow">
        <EndBlock state={state} reportId={pairing.fromReportId} role="起点" />
        <div className="pair-link" aria-hidden="true">
          <span className="pair-link-line" />
          <span className="pair-link-mark">认给 {line?.code ?? pairing.lineId}</span>
          <span className="pair-link-line" />
        </div>
        <EndBlock state={state} reportId={pairing.toReportId} role="终点" />
      </div>

      <footer className="pair-card-foot">
        <span className="pair-endpoints">
          {state.points.find(p => p.id === pairing.fromPointId)?.code ?? pairing.fromPointId}
          <span aria-hidden="true"> → </span>
          {state.points.find(p => p.id === pairing.toPointId)?.code ?? pairing.toPointId}
        </span>
        {kind === 'confirmed' ? (
          <span className="confirmed-meta">
            {confirmationMethod && <em>{confirmationMethod}</em>}
            {confirmationAt && <span>{rowTime(confirmationAt)}</span>}
            {confirmationTab && <code>标签页 {tabShort(confirmationTab)}</code>}
          </span>
        ) : (
          <Button primary className="small-button" disabled={disabled || busy} onClick={handleClick}>
            {busy ? '提交中…' : '确认认线'}
          </Button>
        )}
      </footer>
    </article>
  )
}
