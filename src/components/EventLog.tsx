import type { AuditEvent } from '../core/types'
import { fullTime, tabShort } from '../core/workspace'

const kindLabel: Record<AuditEvent['kind'], string> = {
  ingest: '回报入库',
  supplement: '补报接收',
  confirm: '确认认线',
  manual: '人工核对',
  remote: '邻页抢认',
  conflict: '争用冲突',
  release: '批次放行',
  reset: '数据重置',
  role: '身份切换',
}

export default function EventLog({ events, limit = 40 }: { events: AuditEvent[]; limit?: number }) {
  if (!events.length) return <div className="empty">暂无操作留痕。</div>
  return (
    <ol className="event-log">
      {events.slice(0, limit).map(event => (
        <li key={event.id} className={'event-item tone-' + (event.tone ?? 'neutral')}>
          <div className="event-head">
            <span className="event-kind">{kindLabel[event.kind]}</span>
            <strong>{event.title}</strong>
          </div>
          {event.detail && <p className="event-detail">{event.detail}</p>}
          <div className="event-foot">
            <time dateTime={event.at}>{fullTime(event.at)}</time>
            <code>标签页 {tabShort(event.tabId)}</code>
          </div>
        </li>
      ))}
    </ol>
  )
}
