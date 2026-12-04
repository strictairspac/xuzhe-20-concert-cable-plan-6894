import { useMemo, useState, type FormEvent } from 'react'
import SectionHead from '../components/SectionHead'
import { Notice, MetricStrip } from '../components/UiBits'
import { Button } from '../library'
import { useHexian, hexian } from '../store'
import { DEMO_BATCH_ID, supplementInputs, nextReceiptNo, pointLabel } from '../domain/seed'
import { rowTime } from '../core/workspace'
import type { EndSide, IncomingReport, IngestResult, ReportSource, WireReport } from '../core/types'

const sourceLabel: Record<ReportSource, string> = {
  first: '首批报送',
  supplement: '补报',
  manual: '手工录入',
}

function toIncoming(report: WireReport): IncomingReport {
  return {
    receiptNo: report.receiptNo,
    tag: report.tag,
    pointId: report.pointId,
    side: report.side,
    reporter: report.reporter,
    at: report.at,
    source: report.source === 'manual' ? 'manual' : 'first',
  }
}

export default function Reports() {
  const state = useHexian()
  const [notice, setNotice] = useState<{ tone: 'good' | 'warn' | 'neutral'; text: string } | null>(null)
  const [query, setQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const readonly = state.role === 'reader'
  const batch = state.batches[0]
  const reports = useMemo(
    () => state.reports.filter(report => report.batchId === DEMO_BATCH_ID),
    [state.reports],
  )
  const supplementReceived = reports.some(report => report.receiptNo === 'HB-2011')

  const [form, setForm] = useState<IncomingReport>({
    receiptNo: nextReceiptNo(state.reports),
    tag: '',
    pointId: state.points[0]?.id ?? '',
    side: 'A',
    reporter: '现场组员',
  })

  function showIngestResult(result: IngestResult, context: string) {
    if (!result.ok) {
      setNotice({ tone: 'warn', text: result.error ?? '接收失败。' })
      return
    }
    if (result.duplicates.length && !result.added.length) {
      setNotice({
        tone: 'good',
        text: `${context}：${result.duplicates.map(r => r.receiptNo).join('、')} 为同一张线头回报的重试，按回报单号去重，未新增记录。`,
      })
    } else {
      setNotice({
        tone: 'good',
        text: `${context}：新增 ${result.added.length} 张回报${result.duplicates.length ? `；${result.duplicates.length} 张重试重复已忽略` : ''}。`,
      })
    }
  }

  async function receiveSupplement() {
    const result = await hexian.ingest(supplementInputs, 'supplement')
    showIngestResult(result, '补报接收完成')
  }

  async function submitManual(event: FormEvent) {
    event.preventDefault()
    const result = await hexian.ingest([{ ...form, receiptNo: form.receiptNo.trim(), source: 'manual' }], 'ingest')
    showIngestResult(result, '新回报已入库')
    if (result.ok && result.added.length) {
      setForm(previous => ({ ...previous, receiptNo: nextReceiptNo(hexian.getState().reports), tag: '' }))
    }
  }

  async function retryReport(report: WireReport) {
    const result = await hexian.ingest([toIncoming(report)], 'ingest')
    showIngestResult(result, `重试报送 ${report.receiptNo}`)
  }

  const term = query.trim().toLowerCase()
  const visible = reports.filter(report => {
    if (sourceFilter && report.source !== sourceFilter) return false
    if (!term) return true
    return [report.receiptNo, report.tag, report.reporter, pointLabel(state, report.pointId)]
      .some(value => String(value).toLowerCase().includes(term))
  })

  const claimedCount = reports.filter(report =>
    state.confirmations.some(c => c.fromReportId === report.id || c.toReportId === report.id),
  ).length

  return (
    <main>
      <SectionHead title="线头回报" hint="现场两头各报线头贴号与接入点。回报单号是幂等键：同一张回报重试只去重，不新增记录；补报并入同一批次，已确认配对保留。" />

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <MetricStrip
        items={[
          { label: '回报总数', value: reports.length, detail: `批次 ${batch?.code}` },
          { label: '已认线', value: claimedCount, detail: '被确认配对占用', tone: 'good' },
          { label: '未认线', value: reports.length - claimedCount, detail: '等待核线确认', tone: reports.length - claimedCount ? 'warn' : 'good' },
          { label: '补报状态', value: supplementReceived ? '已接收' : '待补报', detail: '4 张新回报 + 1 张重试', tone: supplementReceived ? 'good' : 'neutral' },
        ]}
      />

      <div className="reports-grid">
        <section className="panel">
          <h2>批次与补报</h2>
          <dl className="batch-meta">
            <div><dt>批次单号</dt><dd><code>{batch?.code}</code></dd></div>
            <div><dt>批次名称</dt><dd>{batch?.name}</dd></div>
            <div><dt>已签交接</dt><dd><code>{batch?.handoffNo}</code> · {batch?.signedBy}</dd></div>
            <div><dt>交接签署</dt><dd>{rowTime(batch?.signedAt ?? '')}</dd></div>
          </dl>
          <p className="panel-hint">
            补报只追加回报，不会改动任何已确认配对；核线页会在锁定既有配对的前提下重新计算剩余最佳配法。
          </p>
          <div className="actions action-row">
            <Button primary onClick={receiveSupplement} disabled={readonly || supplementReceived}>
              {supplementReceived ? '补报已接收' : '接收补报（4 张新回报 + 1 张重试）'}
            </Button>
          </div>
          <p className="muted drill-note">
            补报载荷末尾夹带了 HB-1005 的原样重发，接收后应提示「重复 1 张已忽略」，台账条数不增加。
          </p>
        </section>

        <section className="panel">
          <h2>录入新的线头回报</h2>
          <form className="form-grid" onSubmit={submitManual}>
            <div className="form-grid compact">
              <label className="field">
                <span>回报单号</span>
                <input value={form.receiptNo} onChange={e => setForm({ ...form, receiptNo: e.target.value })} placeholder="HB-3001" />
              </label>
              <label className="field">
                <span>线头贴号（短号）</span>
                <input value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })} placeholder="如 12 / 08" />
              </label>
              <label className="field">
                <span>接入点</span>
                <select value={form.pointId} onChange={e => setForm({ ...form, pointId: e.target.value })}>
                  {state.points.map(point => (
                    <option key={point.id} value={point.id}>{point.code} · {point.label}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>报送端别</span>
                <select value={form.side} onChange={e => setForm({ ...form, side: e.target.value as EndSide })}>
                  <option value="A">A 端（头端）</option>
                  <option value="B">B 端（尾端）</option>
                </select>
              </label>
            </div>
            <label className="field">
              <span>填报人</span>
              <input value={form.reporter} onChange={e => setForm({ ...form, reporter: e.target.value })} placeholder="如 阿凯·调音台组" />
            </label>
            <div className="actions">
              <Button primary type="submit" disabled={readonly}>提交回报</Button>
              <span className="muted">同一单号再次提交将被判定为重试并去重。</span>
            </div>
          </form>
        </section>
      </div>

      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>回报台账</h2>
            <p className="panel-hint">每张回报一行；「重试报送」用原载荷和原单号重新提交，验证幂等不新增。</p>
          </div>
          <div className="filters-inline">
            <label className="field">
              <span>搜索</span>
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="单号 / 贴号 / 接入点" />
            </label>
            <label className="field">
              <span>来源</span>
              <select value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}>
                <option value="">全部来源</option>
                <option value="first">首批报送</option>
                <option value="supplement">补报</option>
                <option value="manual">手工录入</option>
              </select>
            </label>
          </div>
        </header>
        <div className="table-scroll">
          <table aria-label="线头回报台账">
            <thead>
              <tr>
                <th scope="col">回报单号</th>
                <th scope="col">贴号</th>
                <th scope="col">接入点</th>
                <th scope="col">端别</th>
                <th scope="col">填报人</th>
                <th scope="col">报送时间</th>
                <th scope="col">来源</th>
                <th scope="col">认线状态</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(report => {
                const confirmation = state.confirmations.find(
                  c => c.fromReportId === report.id || c.toReportId === report.id,
                )
                return (
                  <tr key={report.id} className={confirmation ? 'row-claimed' : ''}>
                    <th scope="row"><code>{report.receiptNo}</code></th>
                    <td><span className="tag-chip inline"> {report.tag} </span></td>
                    <td>{pointLabel(state, report.pointId)}</td>
                    <td>{report.side}</td>
                    <td>{report.reporter}</td>
                    <td>{rowTime(report.at)}</td>
                    <td>{sourceLabel[report.source]}</td>
                    <td>
                      {confirmation
                        ? <span className="claimed-line">已认给 {confirmation.lineCode}（贴号 {confirmation.tag}）</span>
                        : <span className="free-flag">未认线</span>}
                    </td>
                    <td>
                      <Button
                        className="small-button"
                        disabled={readonly}
                        onClick={() => retryReport(report)}
                        aria-label={`重试报送 ${report.receiptNo}`}
                      >
                        重试报送
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!visible.length && <div className="empty">没有符合筛选条件的回报。</div>}
        </div>
      </section>
    </main>
  )
}
