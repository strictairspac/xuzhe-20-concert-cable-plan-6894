import { Link } from 'react-router-dom'
import { useHexian } from '../store'
import { reconcile } from '../domain/reconcile'
import { DEMO_BATCH_ID } from '../domain/seed'
import { MetricStrip, ProgressBar } from '../components/UiBits'
import { StatusPill } from '../library'
import { meta } from '../core/workspace'

const rules = [
  { title: '按已签交接认线', detail: '核线只对照已签署的交接凭证：每条线路的起点、终点接入点是唯一依据。' },
  { title: '同号两头对上起终点', detail: '贴号相同的两张回报，其接入点必须分别落在同一根线路的起点与终点。' },
  { title: '一条回报只认一根线', detail: '配对选取是资源互斥的：每张回报、每根线路在一个配法中最多出现一次。' },
  { title: '最多配法 + 共有配对', detail: '先精确求出能认最多线路的配法；逐个剔除配对，凡在所有最佳配法中都存在的列为建议。' },
  { title: '其余留人工核对', detail: '撞号导致的多解配对进入人工核对台，由现场按实物指定后再确认。' },
  { title: '并发、重试与补报', detail: '两标签页争用同一回报以先确认者为准；同单号重试不新增记录；补报保留已确认配对；整批认清才放行。' },
]

export default function Overview() {
  const state = useHexian()
  const view = reconcile(state, DEMO_BATCH_ID)
  const release = state.releases[DEMO_BATCH_ID]

  return (
    <main>
      <section className="hero hexian-hero">
        <div className="hero-copy">
          <span className="hero-kicker">{meta.direction} · 批次 {state.batches[0]?.code}</span>
          <h1>短号常撞，<br />认线先算最佳配法</h1>
          <p>{meta.intro}</p>
          <div className="actions">
            <Link className="app-button primary link-button" to="/check">进入核线页面 →</Link>
            <Link className="app-button secondary link-button" to="/reports">接收 / 重试回报</Link>
          </div>
          <div className="hero-role-note">
            <StatusPill tone="neutral">演示身份：{state.role === 'operator' ? '录入员' : state.role === 'reviewer' ? '复核员' : '访客'}</StatusPill>
            <span>数据保存在本机浏览器，可开两个标签页验证争用。</span>
          </div>
        </div>
        <div className="hero-figure">
          <div className="hero-status-card">
            <header>
              <span>本批核线态势</span>
              <StatusPill tone={release ? 'good' : view.ready ? 'good' : 'warn'}>
                {release ? '已放行' : view.ready ? '可放行' : '核线中'}
              </StatusPill>
            </header>
            <MetricStrip
              items={[
                { label: '线路', value: `${view.confirmedCount}/${view.lineCount}`, detail: '已确认' },
                { label: '回报', value: `${view.claimedReportCount}/${view.reportCount}`, detail: '已认领' },
                { label: '最佳可认', value: `${view.bestTotal}`, detail: `共 ${view.lineCount} 根` },
                { label: '共有建议', value: view.suggestions.length, detail: '待确认' },
              ]}
            />
            <div className="hero-bars">
              <ProgressBar done={view.confirmedCount} total={view.lineCount} label="线路" />
              <ProgressBar done={view.claimedReportCount} total={view.reportCount} label="回报" />
            </div>
            <Link className="app-link" to="/check">查看配法与建议 →</Link>
          </div>
        </div>
      </section>

      <div className="overview-grid">
        <section className="panel">
          <h2>核线规则如何落地</h2>
          <ol className="rule-list">
            {rules.map((rule, index) => (
              <li key={rule.title}>
                <span className="rule-no">{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <h3>{rule.title}</h3>
                  <p>{rule.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="overview-side">
          <section className="panel">
            <h2>现场演练路线</h2>
            <ol className="inline-list playbook">
              {meta.playbook.map((step, index) => (
                <li key={step}>
                  <span className="playbook-no">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <Link className="app-link" to="/release">整批放行与凭证导出 →</Link>
          </section>

          <section className="panel">
            <h2>算法口径</h2>
            <p>{meta.method}</p>
            <dl className="batch-meta compact-meta">
              <div><dt>候选配对</dt><dd><code>{view.candidates.length}</code> 个</dd></div>
              <div><dt>最多认线</dt><dd><code>{view.bestTotal}</code> 根（含已确认 {view.confirmedCount}）</dd></div>
              <div><dt>共有配对</dt><dd><code>{view.suggestions.length}</code> 条列为建议</dd></div>
              <div><dt>人工候选</dt><dd><code>{view.manual.length}</code> 条待核对</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </main>
  )
}
