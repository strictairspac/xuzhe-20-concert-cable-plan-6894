import { useMemo, useState, type FormEvent } from 'react'
import { groupManualByTag, type ManualCandidate } from '../domain/reconcile'
import type { HexianState } from '../core/types'
import { pointLabel } from '../domain/seed'
import { Button } from '../library'
import { Notice } from './UiBits'

interface Props {
  state: HexianState
  manual: ManualCandidate[]
  readonly: boolean
  onConfirm: (pairing: ManualCandidate) => unknown
  onBuild: (lineId: string, fromReportId: string, toReportId: string) => string | Promise<string>
}

function optionText(state: HexianState, candidate: ManualCandidate): string {
  const from = state.reports.find(r => r.id === candidate.fromReportId)
  const to = state.reports.find(r => r.id === candidate.toReportId)
  const line = state.lines.find(l => l.id === candidate.lineId)
  return `${from?.receiptNo ?? candidate.fromReportId}（${from ? pointLabel(state, from.pointId) : '?'}） ↔ ${to?.receiptNo ?? candidate.toReportId}（${to ? pointLabel(state, to.pointId) : '?'}） → ${line?.code ?? candidate.lineId} ${line?.name ?? ''}`
}

export default function ManualDesk({ state, manual, readonly, onConfirm, onBuild }: Props) {
  const groups = useMemo(() => groupManualByTag(manual), [manual])
  const [selected, setSelected] = useState<Record<string, string>>({})
  const [busyKey, setBusyKey] = useState('')

  // 自由配对构造器
  const unconfirmedLines = state.lines.filter(
    line => !state.confirmations.some(c => c.lineId === line.id),
  )
  const freeReports = state.reports.filter(
    report =>
      report.batchId === state.batches[0]?.id &&
      !state.confirmations.some(c => c.fromReportId === report.id || c.toReportId === report.id),
  )
  const [lineId, setLineId] = useState('')
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [buildError, setBuildError] = useState('')

  async function choose(candidate: ManualCandidate) {
    if (readonly) return
    setBusyKey(candidate.key)
    try {
      await onConfirm(candidate)
    } finally {
      setBusyKey('')
    }
  }

  async function submitBuild(event: FormEvent) {
    event.preventDefault()
    setBuildError('')
    if (!lineId || !fromId || !toId) {
      setBuildError('请先选择线路与两头的回报。')
      return
    }
    if (fromId === toId) {
      setBuildError('起点与终点必须是两张不同的回报。')
      return
    }
    const error = await onBuild(lineId, fromId, toId)
    if (error) setBuildError(error)
    else {
      setFromId('')
      setToId('')
    }
  }

  if (!manual.length) {
    return (
      <div className="manual-empty">
        没有遗留的撞号分歧：当前所有可行配对都已被共有建议覆盖或已确认。
      </div>
    )
  }

  return (
    <div className="manual-desk">
      {groups.map(group => {
        const picked = selected[group.tag] ?? group.items[0]?.key ?? ''
        const pickedCandidate = group.items.find(item => item.key === picked) ?? group.items[0]
        const reportCount = new Set(
          group.items.flatMap(item => [item.fromReportId, item.toReportId]),
        ).size
        return (
          <section className="ambiguity-group" key={group.tag} data-tag={group.tag}>
            <header className="ambiguity-head">
              <span className="tag-chip big">贴号 {group.tag}</span>
              <div>
                <h3>短号 {group.tag} 撞号</h3>
                <p>
                  该号出现在 {reportCount} 张未确认回报上，现有 {group.items.length} 种可行配对；
                  最大配法下并非所有选法都共有同一配对，需人工指定。
                </p>
              </div>
            </header>
            <div className="candidate-options" role="radiogroup" aria-label={`贴号 ${group.tag} 的人工配法`}>
              {group.items.map(candidate => (
                <label
                  className={'candidate-option' + (pickedCandidate?.key === candidate.key ? ' selected' : '')}
                  key={candidate.key}
                >
                  <input
                    type="radio"
                    name={'tag-group-' + group.tag}
                    checked={pickedCandidate?.key === candidate.key}
                    onChange={() => setSelected(prev => ({ ...prev, [group.tag]: candidate.key }))}
                    disabled={readonly}
                  />
                  <span className="candidate-text">{optionText(state, candidate)}</span>
                  {candidate.inOptimum
                    ? <span className="option-badge good">可达成最多线路</span>
                    : <span className="option-badge neutral">不在最佳配法内</span>}
                </label>
              ))}
            </div>
            <div className="actions">
              <Button
                primary
                disabled={readonly || !pickedCandidate || busyKey === pickedCandidate.key}
                onClick={() => pickedCandidate && choose(pickedCandidate)}
              >
                确认所选配对
              </Button>
              <small className="muted">确认后该配对占用两张回报与一根线路；另一配法将重新计算共有集。</small>
            </div>
          </section>
        )
      })}

      <section className="manual-builder">
        <h3>按交接起终点自由指定</h3>
        <p>若现场已口头核对清楚，可直接选择线路和两头回报；系统仍会校验同号与接入点。</p>
        <form className="builder-grid" onSubmit={submitBuild}>
          <label className="field">
            <span>交接线路</span>
            <select value={lineId} onChange={event => setLineId(event.target.value)}>
              <option value="">选择线路…</option>
              {unconfirmedLines.map(line => (
                <option key={line.id} value={line.id}>{line.code} {line.name}（{line.fromPointId} → {line.toPointId}）</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>起点那头回报</span>
            <select value={fromId} onChange={event => setFromId(event.target.value)}>
              <option value="">选择回报…</option>
              {freeReports.map(report => (
                <option key={report.id} value={report.id}>{report.receiptNo} · 贴号 {report.tag} · {pointLabel(state, report.pointId)}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>终点那头回报</span>
            <select value={toId} onChange={event => setToId(event.target.value)}>
              <option value="">选择回报…</option>
              {freeReports.map(report => (
                <option key={report.id} value={report.id}>{report.receiptNo} · 贴号 {report.tag} · {pointLabel(state, report.pointId)}</option>
              ))}
            </select>
          </label>
          <div className="builder-action">
            <Button primary type="submit" disabled={readonly}>校验并确认配对</Button>
          </div>
        </form>
        {buildError && <Notice tone="warn">{buildError}</Notice>}
      </section>
    </div>
  )
}
