import { useState } from 'react'
import { Link } from 'react-router-dom'
import SectionHead from '../components/SectionHead'
import EventLog from '../components/EventLog'
import { Notice, ProgressBar } from '../components/UiBits'
import { Button, StatusPill } from '../library'
import { useHexian, hexian } from '../store'
import { batchGate } from '../domain/reconcile'
import { DEMO_BATCH_ID, pointLabel } from '../domain/seed'
import { exportCredential } from '../core/exports'
import { fullTime } from '../core/workspace'

export default function Release() {
  const state = useHexian()
  const [notice, setNotice] = useState<{ tone: 'good' | 'warn' | 'neutral'; text: string } | null>(null)
  const [note, setNote] = useState('')
  const [resetArmed, setResetArmed] = useState(false)
  const readonly = state.role === 'reader'
  const gate = batchGate(state, DEMO_BATCH_ID)
  const { view } = gate
  const batch = state.batches[0]
  const release = state.releases[DEMO_BATCH_ID]

  async function doRelease() {
    const result = await hexian.release(note)
    if (result.ok) {
      setNotice({ tone: 'good', text: `批次 ${batch?.code} 已整批放行，核线凭证可导出。` })
      setNote('')
    } else {
      setNotice({ tone: 'warn', text: result.error ?? '放行失败。' })
    }
  }

  async function doReset() {
    if (!resetArmed) {
      setResetArmed(true)
      return
    }
    await hexian.reset()
    setResetArmed(false)
    setNotice({ tone: 'neutral', text: '演示数据已重置为首次打开的样例（首批 10 张回报）。' })
  }

  const checks = [
    {
      label: `已签交接包含 ${view.lineCount} 条线路与完整接入点`,
      done: state.lines.length > 0 && state.points.length > 0,
      detail: batch ? `凭证 ${batch.handoffNo} · ${batch.signedBy}` : '',
    },
    {
      label: `全部 ${view.lineCount} 条线路都有确认配对`,
      done: gate.missingLines.length === 0,
      detail: gate.missingLines.length
        ? `未确认：${gate.missingLines.map(line => `${line.code} ${line.name}`).join('、')}`
        : '每条线路的起终点两头均已认线',
    },
    {
      label: `全部 ${view.reportCount} 张回报都认给一根线路`,
      done: gate.unclaimedReports.length === 0,
      detail: gate.unclaimedReports.length
        ? `未认：${gate.unclaimedReports.map(r => r.receiptNo).join('、')}`
        : '无遗漏回报，且一张回报只占用一次',
    },
    {
      label: '不存在未处理的跨标签页争用',
      done: true,
      detail: '争用失败的提交已留痕，胜者配对为准',
    },
  ]

  return (
    <main>
      <SectionHead
        title="批次放行"
        hint="整批认清才放行：所有交接线路都有确认配对、所有线头回报都已认线后，才能生成放行凭证并导出 JSON。"
      >
        <Link className="app-link" to="/check">返回核线页面 →</Link>
      </SectionHead>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <div className="release-grid">
        <div className="release-main">
          <section className="panel">
            <header className="panel-head">
              <h2>放行门禁</h2>
              {release ? <StatusPill tone="good">已放行</StatusPill> : <StatusPill tone={gate.ready ? 'good' : 'warn'}>{gate.ready ? '条件满足' : '尚未认清'}</StatusPill>}
            </header>

            <div className="gate-progress">
              <ProgressBar done={view.confirmedCount} total={view.lineCount} label="线路确认" />
              <ProgressBar done={view.claimedReportCount} total={view.reportCount} label="回报认领" />
            </div>

            <ul className="gate-checklist">
              {checks.map((check, index) => (
                <li key={index} className={check.done ? 'check-done' : 'check-pending'}>
                  <span className="check-mark" aria-hidden="true">{check.done ? '✓' : '!'}</span>
                  <div>
                    <strong>{check.label}</strong>
                    <p>{check.detail}</p>
                  </div>
                </li>
              ))}
            </ul>

            {release ? (
              <div className="release-record">
                <h3>放行凭证已生成</h3>
                <dl className="batch-meta">
                  <div><dt>放行时间</dt><dd>{fullTime(release.at)}</dd></div>
                  <div><dt>放行身份</dt><dd>{release.byName}（{release.byRole === 'reviewer' ? '复核员' : release.byRole === 'operator' ? '录入员' : '访客'}）</dd></div>
                  {release.note && <div><dt>放行说明</dt><dd>{release.note}</dd></div>}
                </dl>
                <div className="actions action-row">
                  <Button primary onClick={() => exportCredential(state, DEMO_BATCH_ID)}>导出核线交接凭证 JSON</Button>
                </div>
              </div>
            ) : (
              <>
                <label className="field">
                  <span>放行说明（可选）</span>
                  <textarea rows={3} value={note} disabled={readonly} onChange={e => setNote(e.target.value)} placeholder="例如：7 条线路核线一致，同意放行交演出组。" />
                </label>
                <div className="actions action-row">
                  <Button primary onClick={doRelease} disabled={readonly || !gate.ready}>
                    {gate.ready ? `整批放行 ${batch?.code ?? ''}` : '整批认清后才能放行'}
                  </Button>
                  <Button onClick={() => exportCredential(state, DEMO_BATCH_ID)}>导出当前核线记录</Button>
                  {readonly && <span className="muted">访客身份为只读，请切换到录入员或复核员。</span>}
                </div>
                {!gate.ready && (
                  <p className="feedback" role="alert">
                    还差 {gate.missingLines.length} 条线路、{gate.unclaimedReports.length} 张回报。
                    <Link className="app-link" to="/check">去核线页面处理 →</Link>
                  </p>
                )}
              </>
            )}
          </section>

          <section className="panel">
            <header className="panel-head">
              <h2>操作留痕（含跨标签页争用）</h2>
              <StatusPill tone="neutral">{state.events.length} 条</StatusPill>
            </header>
            <EventLog events={state.events} />
          </section>

          <section className="panel danger-panel">
            <h2>演示数据</h2>
            <p>清空本机浏览器中的核线状态并恢复首次样例（首批 10 张回报、0 条确认），便于反复演练完整流程。</p>
            <Button className={resetArmed ? 'danger-button armed' : 'danger-button'} onClick={doReset}>
              {resetArmed ? '再点一次确认重置' : '重置演示数据'}
            </Button>
          </section>
        </div>

        <aside className="release-side">
          <section className="panel side-panel">
            <header className="panel-head">
              <h2>已签交接凭证</h2>
              <StatusPill tone="good">已签署</StatusPill>
            </header>
            <dl className="batch-meta">
              <div><dt>凭证号</dt><dd><code>{batch?.handoffNo}</code></dd></div>
              <div><dt>批次</dt><dd><code>{batch?.code}</code> {batch?.name}</dd></div>
              <div><dt>签署人</dt><dd>{batch?.signedBy}</dd></div>
              <div><dt>签署时间</dt><dd>{fullTime(batch?.signedAt ?? '')}</dd></div>
            </dl>
            <div className="table-scroll table-wrap">
              <table aria-label="已签交接线路清单">
                <thead>
                  <tr><th>编号</th><th>线路</th><th>起点</th><th>终点</th><th>状态</th></tr>
                </thead>
                <tbody>
                  {state.lines.map(line => {
                    const status = view.lineStatus[line.id]?.state ?? 'missing'
                    const label = status === 'confirmed' ? '已认' : status === 'suggested' ? '建议' : status === 'ambiguous' ? '待核' : '未认'
                    return (
                      <tr key={line.id}>
                        <td><code>{line.code}</code></td>
                        <td>{line.name}</td>
                        <td>{pointLabel(state, line.fromPointId)}</td>
                        <td>{pointLabel(state, line.toPointId)}</td>
                        <td><span className={'status-text status-' + status}>{label}</span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="actions action-row">
              <Button primary onClick={() => exportCredential(state, DEMO_BATCH_ID)}>导出核线凭证</Button>
            </div>
          </section>
        </aside>
      </div>
    </main>
  )
}
