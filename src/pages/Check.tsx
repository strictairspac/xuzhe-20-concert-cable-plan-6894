import { useState } from 'react'
import { Link } from 'react-router-dom'
import SectionHead from '../components/SectionHead'
import PresenceChip from '../components/PresenceChip'
import PairingCard from '../components/PairingCard'
import ManualDesk from '../components/ManualDesk'
import LineRoster from '../components/LineRoster'
import TagBoard from '../components/TagBoard'
import { MetricStrip, Notice, ProgressBar } from '../components/UiBits'
import { Button, StatusPill } from '../library'
import { useHexian, hexian } from '../store'
import { reconcile, type ManualCandidate, type Pairing } from '../domain/reconcile'
import { DEMO_BATCH_ID } from '../domain/seed'
import type { ConfirmMethod, ConfirmResult } from '../core/types'

interface NoticeState {
  tone: 'good' | 'warn' | 'neutral'
  text: string
}

export default function Check() {
  const state = useHexian()
  const [notice, setNotice] = useState<NoticeState | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const readonly = state.role === 'reader'
  const view = reconcile(state, DEMO_BATCH_ID)
  const release = state.releases[DEMO_BATCH_ID]
  const batch = state.batches[0]

  function reportResult(result: ConfirmResult, successText: string): string {
    if (result.ok) {
      setNotice({
        tone: 'good',
        text: result.idempotent ? '同一提交的重试已受理，未新增认线记录。' : successText,
      })
      return ''
    }
    setNotice({ tone: 'warn', text: result.error })
    return result.error
  }

  async function confirmOne(pairing: Pairing, method: ConfirmMethod): Promise<string> {
    const result = await hexian.confirm({
      actionKey: crypto.randomUUID(),
      lineId: pairing.lineId,
      fromReportId: pairing.fromReportId,
      toReportId: pairing.toReportId,
      method,
    })
    return reportResult(
      result,
      method === 'manual' ? `已按人工核对确认 ${pairing.lineId} 的配对，其余配法已重新计算。` : `建议配对 ${pairing.lineId} 已确认。`,
    )
  }

  function confirmManual(candidate: ManualCandidate) {
    return confirmOne(candidate, 'manual')
  }

  async function buildManual(lineId: string, fromReportId: string, toReportId: string): Promise<string> {
    const result = await hexian.confirm({
      actionKey: crypto.randomUUID(),
      lineId,
      fromReportId,
      toReportId,
      method: 'manual',
    })
    return reportResult(result, '自由指定的配对已通过同号与起终点校验并确认。')
  }

  async function confirmAllSuggestions() {
    if (bulkBusy || !view.suggestions.length) return
    setBulkBusy(true)
    const summary = await hexian.confirmMany(view.suggestions, 'suggestion')
    setBulkBusy(false)
    if (summary.conflict) {
      setNotice({
        tone: 'warn',
        text: `批量确认在争用处停止：${summary.conflict.error}（本次已确认 ${summary.confirmed} 条）`,
      })
    } else if (summary.confirmed || summary.idempotent) {
      setNotice({
        tone: 'good',
        text: `已确认全部 ${view.suggestions.length} 条共有建议${summary.idempotent ? `（其中 ${summary.idempotent} 条为重试幂等返回）` : ''}。`,
      })
    }
  }

  async function simulateRemote() {
    const target: Pairing | undefined = view.suggestions[0] ?? view.manual[0]
    if (!target) {
      setNotice({ tone: 'neutral', text: '当前没有待确认的配对可供邻页抢认演练。' })
      return
    }
    const result = await hexian.simulateRemote(target)
    if (result.ok) {
      setNotice({
        tone: 'good',
        text: `演练：另一个标签页（T-邻页演练）已先确认 ${target.lineId} 的配对。本页状态已通过跨标签页同步更新；若此时在本页提交同一回报，将收到争用冲突。`,
      })
    } else {
      setNotice({ tone: 'warn', text: result.error })
    }
  }

  const drillTarget = view.suggestions[0] ?? view.manual[0]

  return (
    <main className="check-page">
      <SectionHead
        title="核线页面"
        hint="按已签交接认线：同号两头对上线路起终点，一条回报只认一根线。先取能认最多线路的配法，所有最佳配法共有的配对列为建议，其余留待人工核对。"
      >
        <PresenceChip />
      </SectionHead>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <section className="panel gate-strip" aria-label="批次认线进度">
        <MetricStrip
          items={[
            { label: '线路已确认', value: `${view.confirmedCount}/${view.lineCount}`, detail: '已签交接线路', tone: view.confirmedCount === view.lineCount ? 'good' : 'neutral' },
            { label: '回报已认', value: `${view.claimedReportCount}/${view.reportCount}`, detail: '一张回报只认一根线', tone: view.claimedReportCount === view.reportCount ? 'good' : 'neutral' },
            { label: '最佳配法可认', value: `${view.bestTotal}/${view.lineCount}`, detail: `剩余配法最多再认 ${view.remainingBest} 根`, tone: 'neutral' },
            { label: '共有建议', value: view.suggestions.length, detail: '所有最佳配法共有', tone: view.suggestions.length ? 'good' : 'neutral' },
            { label: '待人工核对', value: view.manual.length, detail: '撞号 / 分歧配对', tone: view.manual.length ? 'warn' : 'neutral' },
          ]}
        />
        <div className="gate-bars">
          <ProgressBar done={view.confirmedCount} total={view.lineCount} label="线路认清进度" />
          <ProgressBar done={view.claimedReportCount} total={view.reportCount} label="回报认领进度" />
        </div>
        <div className="gate-action">
          {release ? (
            <>
              <StatusPill tone="good">批次 {batch?.code} 已放行</StatusPill>
              <Link className="app-link" to="/release">查看放行凭证 →</Link>
            </>
          ) : view.ready ? (
            <>
              <StatusPill tone="good">整批已认清，达到放行条件</StatusPill>
              <Link className="app-link primary-link" to="/release">前往批次放行 →</Link>
            </>
          ) : (
            <>
              <StatusPill tone="warn">整批认清才放行</StatusPill>
              <span className="muted">
                还差 {view.lineCount - view.confirmedCount} 条线路、{view.reportCount - view.claimedReportCount} 张回报未确认。
              </span>
            </>
          )}
        </div>
      </section>

      <div className="check-grid">
        <div className="check-main">
          <section className="panel work-panel" aria-labelledby="suggestions-heading">
            <header className="panel-head">
              <div>
                <h2 id="suggestions-heading">共有最佳配法 · 建议</h2>
                <p className="panel-hint">
                  这些配对出现在<strong>每一种</strong>最多认线配法中，可直接确认；确认后即锁定，补报也不会改动。
                </p>
              </div>
              <div className="head-actions">
                <StatusPill tone={view.suggestions.length ? 'good' : 'neutral'}>{view.suggestions.length} 条</StatusPill>
                <Button primary onClick={confirmAllSuggestions} disabled={readonly || !view.suggestions.length || bulkBusy}>
                  {bulkBusy ? '提交中…' : `一键确认全部建议${view.suggestions.length ? `（${view.suggestions.length}）` : ''}`}
                </Button>
              </div>
            </header>
            {view.suggestions.length ? (
              <div className="pair-grid">
                {view.suggestions.map(pairing => (
                  <PairingCard
                    key={pairing.key}
                    pairing={pairing}
                    state={state}
                    kind="suggestion"
                    disabled={readonly}
                    onConfirm={p => confirmOne(p, 'suggestion')}
                  />
                ))}
              </div>
            ) : (
              <div className="empty">
                {release ? '本批次配对已全部确认并放行。' : '当前没有新的共有建议：建议可能已全部确认，或剩余分歧需要人工指定。'}
              </div>
            )}
          </section>

          <section className="panel work-panel" aria-labelledby="manual-heading">
            <header className="panel-head">
              <div>
                <h2 id="manual-heading">撞号分歧 · 人工核对</h2>
                <p className="panel-hint">
                  短号常撞：同一贴号下存在多张回报、多种最佳配法。系统列出全部可选配对，由现场核对后指定；未被任何最佳配法共有的配对都留在这里。
                </p>
              </div>
              <StatusPill tone={view.manual.length ? 'warn' : 'good'}>{view.manual.length} 条候选</StatusPill>
            </header>
            <ManualDesk state={state} manual={view.manual} readonly={readonly} onConfirm={confirmManual} onBuild={buildManual} />
          </section>

          <section className="panel work-panel" aria-labelledby="confirmed-heading">
            <header className="panel-head">
              <div>
                <h2 id="confirmed-heading">已确认配对（{state.confirmations.filter(c => c.batchId === DEMO_BATCH_ID).length}）</h2>
                <p className="panel-hint">认线记录按回报单号与线路唯一占用；同一张回报的重试提交不会新增记录。</p>
              </div>
            </header>
            {state.confirmations.length ? (
              <div className="pair-grid confirmed-grid">
                {state.confirmations.map(confirmation => (
                  <PairingCard
                    key={confirmation.id}
                    pairing={{
                      key: `confirmed-${confirmation.id}`,
                      lineId: confirmation.lineId,
                      tag: confirmation.tag,
                      fromReportId: confirmation.fromReportId,
                      toReportId: confirmation.toReportId,
                      fromPointId: confirmation.fromPointId,
                      toPointId: confirmation.toPointId,
                    }}
                    state={state}
                    kind="confirmed"
                    confirmationTab={confirmation.tabId}
                    confirmationAt={confirmation.at}
                    confirmationMethod={
                      confirmation.method === 'suggestion' ? '共有建议确认'
                        : confirmation.method === 'manual' ? '人工核对确认'
                        : '邻页抢先确认'
                    }
                  />
                ))}
              </div>
            ) : (
              <div className="empty">还没有确认任何配对。先从上方的共有建议开始。</div>
            )}
          </section>
        </div>

        <aside className="check-side">
          <section className="panel side-panel concurrency-panel">
            <header className="panel-head">
              <h2>双标签页争用</h2>
              <StatusPill tone="neutral">先确认为准</StatusPill>
            </header>
            <p className="panel-hint">
              两个标签页同时提交认线、争用同一张回报时，台账以最新存储做原子读-改-写：先确认的配对落库，后到的提交收到冲突并自动同步结果。
            </p>
            <div className="concurrency-actions">
              <Button onClick={() => window.open(window.location.href, '_blank', 'noopener')}>
                在新标签页打开核线页面
              </Button>
              <Button primary onClick={simulateRemote} disabled={readonly || !drillTarget}>
                模拟邻页抢先确认
              </Button>
            </div>
            <p className="drill-hint">
              演练目标：{drillTarget ? `${drillTarget.lineId} · 贴号 ${drillTarget.tag}` : '无待办配对'}。
              也可手动开两个标签页，对同一条建议同时点「确认认线」验证。
            </p>
            <Link className="app-link" to="/reports">前往线头回报页验证重试去重与补报 →</Link>
          </section>

          <LineRoster state={state} view={view} />
          <TagBoard state={state} />
        </aside>
      </div>
    </main>
  )
}
