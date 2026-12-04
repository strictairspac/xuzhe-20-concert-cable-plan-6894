import { useMemo, useState } from 'react'
import type { HexianState } from '../core/types'
import { pointLabel } from '../domain/seed'
import { rowTime } from '../core/workspace'

export default function TagBoard({ state }: { state: HexianState }) {
  const [query, setQuery] = useState('')
  const reports = state.reports.filter(report => report.batchId === state.batches[0]?.id)
  const groups = useMemo(() => {
    const map = new Map<string, typeof reports>()
    for (const report of reports) {
      const list = map.get(report.tagKey) ?? []
      list.push(report)
      map.set(report.tagKey, list)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'zh-CN', { numeric: true }))
  }, [reports])

  const term = query.trim().toLowerCase()
  const visibleGroups = term
    ? groups
        .map(([tag, list]) => [tag, list.filter(r =>
          [r.receiptNo, r.tag, r.reporter, pointLabel(state, r.pointId), r.pointId].some(v =>
            String(v).toLowerCase().includes(term),
          ),
        )] as const)
        .filter(([, list]) => list.length)
    : groups

  return (
    <section className="panel side-panel" aria-label="线头回报贴号分组">
      <header className="panel-head">
        <h2>线头回报 · 按贴号分组</h2>
        <span className="muted">{reports.length} 张</span>
      </header>
      <label className="field tag-search">
        <span>筛选回报</span>
        <input type="search" value={query} placeholder="单号 / 贴号 / 接入点 / 填报人" onChange={e => setQuery(e.target.value)} />
      </label>
      <div className="tag-groups">
        {visibleGroups.map(([tag, list]) => {
          const claimed = list.filter(r =>
            state.confirmations.some(c => c.fromReportId === r.id || c.toReportId === r.id),
          ).length
          const collision = new Set(list.map(r => r.pointId)).size > 2 || list.length > 2
          return (
            <details className={'tag-group' + (collision ? ' collision' : '')} key={tag} open={collision || Boolean(term)}>
              <summary>
                <span className="tag-chip">贴号 <b>{tag}</b></span>
                <span className="tag-count">{list.length} 张</span>
                {collision && <span className="collision-flag">短号撞号</span>}
                <span className="tag-claimed">{claimed}/{list.length} 已认</span>
              </summary>
              <ul className="tag-report-list">
                {list.map(report => {
                  const confirmation = state.confirmations.find(
                    c => c.fromReportId === report.id || c.toReportId === report.id,
                  )
                  return (
                    <li key={report.id} className={confirmation ? 'is-claimed' : ''}>
                      <div>
                        <code>{report.receiptNo}</code>
                        <span className="side-tag">{report.side} 端</span>
                        <span className="tag-point">{pointLabel(state, report.pointId)}</span>
                      </div>
                      <div className="tag-report-meta">
                        <span>{report.reporter}</span>
                        <span>{rowTime(report.at)}</span>
                        {confirmation
                          ? <strong className="claimed-line">→ {confirmation.lineCode}</strong>
                          : <em className="free-flag">未认</em>}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </details>
          )
        })}
        {!visibleGroups.length && <p className="muted">没有匹配的回报。</p>}
      </div>
    </section>
  )
}
