import { reconcile } from '../domain/reconcile'
import { createSeedState, DEMO_BATCH_ID } from '../domain/seed'
import {
  getTabId,
  parseState,
  readState,
  writeState,
  STATE_KEY,
} from './storage'
import {
  confirmPair as reduceConfirm,
  ingestReports as reduceIngest,
  recordConflict,
  releaseBatch as reduceRelease,
  setRole as reduceSetRole,
} from './ledger'
import type {
  ConfirmFailure,
  ConfirmInput,
  ConfirmResult,
  HexianState,
  IncomingReport,
  Role,
} from './types'
import type { Pairing } from '../domain/reconcile'

type Listener = () => void
type LockNavigator = {
  locks?: {
    request: (name: string, callback: () => unknown) => Promise<unknown>
  }
}

const COMMIT_LOCK = 'qixian-hexian-commit'

class HexianController {
  readonly tabId = getTabId()
  private current: HexianState
  private listeners = new Set<Listener>()

  constructor() {
    this.current = readState() ?? createSeedState()
    // 首次打开落盘样例，使其他标签页 / 刷新都能读到同一批次
    writeState(this.current)
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.handleStorage)
    }
  }

  private handleStorage = (event: StorageEvent) => {
    if (event.key !== STATE_KEY) return
    const next = parseState(event.newValue)
    if (next && next.rev !== this.current.rev) {
      this.current = next
      this.emit()
    }
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getState = (): HexianState => this.current

  private emit() {
    for (const listener of this.listeners) listener()
  }

  /**
   * 跨标签页串行化读-改-写临界区。
   * Web Locks 在同一浏览器的所有标签页 / 进程间互斥，保证并发提交时
   * 第二个临界区一定读到第一个已落库的结果 —— 争用同一回报先确认者为准。
   * 不支持 Web Locks 的环境退化为同步执行（同标签页仍有按钮守卫）。
   */
  private serialize<T>(task: () => T | Promise<T>): Promise<T> {
    const locks = (globalThis as { navigator?: LockNavigator }).navigator?.locks
    if (locks?.request) {
      return locks.request(COMMIT_LOCK, () => Promise.resolve().then(task)) as Promise<T>
    }
    return Promise.resolve().then(task)
  }

  /** 所有写操作都以 localStorage 最新内容为基准做读-改-写 */
  private latest(): HexianState {
    return readState() ?? this.current
  }

  private apply(next: HexianState): string {
    const error = writeState(next)
    if (error) return error
    this.current = next
    this.emit()
    return ''
  }

  setRole(role: Role): Promise<string> {
    return this.serialize(() => {
      const next = reduceSetRole(this.latest(), role)
      return this.apply(next)
    })
  }

  async ingest(incoming: IncomingReport[], kind: 'ingest' | 'supplement' = 'ingest') {
    return this.serialize(() => {
      const latest = this.latest()
      const { state, result } = reduceIngest(latest, DEMO_BATCH_ID, incoming, this.tabId, kind)
      if (!result.ok) return result
      const error = this.apply(state)
      return error ? { ...result, ok: false as const, error } : result
    })
  }

  async confirm(input: ConfirmInput, tabIdOverride?: string): Promise<ConfirmResult> {
    return this.serialize(() => {
      const latest = this.latest()
      const actorTab = tabIdOverride ?? this.tabId
      const { state, result } = reduceConfirm(latest, DEMO_BATCH_ID, input, actorTab, latest.role)
      if (!result.ok) {
        // 把胜者状态同步到本页，并记录争用留痕（仍在同一临界区内）
        const logged = recordConflict(latest, result, this.tabId)
        this.apply(logged)
        return result
      }
      if (result.idempotent) {
        this.current = latest
        this.emit()
        return result
      }
      const error = this.apply(state)
      if (error) return { ok: false, code: 'pair-invalid', error } as ConfirmFailure
      return result
    })
  }

  /** 批量确认共有建议：建议两两不共享资源；逐项原子提交，遇到争用即停 */
  async confirmMany(
    pairings: Pairing[],
    method: ConfirmInput['method'] = 'suggestion',
  ): Promise<{ confirmed: number; idempotent: number; conflict?: ConfirmFailure }> {
    let confirmed = 0
    let idempotent = 0
    let conflict: ConfirmFailure | undefined
    for (const pairing of pairings) {
      const result = await this.confirm({
        actionKey: `batch-${pairing.key}`,
        lineId: pairing.lineId,
        fromReportId: pairing.fromReportId,
        toReportId: pairing.toReportId,
        method,
      })
      if (result.ok) {
        if (result.idempotent) idempotent += 1
        else confirmed += 1
      } else {
        conflict = result
        break
      }
    }
    return { confirmed, idempotent, conflict }
  }

  async release(note: string) {
    return this.serialize(() => {
      const latest = this.latest()
      const outcome = reduceRelease(latest, DEMO_BATCH_ID, note, this.tabId, latest.role)
      if (!outcome.ok || !outcome.state) return { ok: false as const, error: outcome.error ?? '放行失败。' }
      const error = this.apply(outcome.state)
      return error ? { ok: false as const, error } : { ok: true as const, release: outcome.release }
    })
  }

  async reset(): Promise<string> {
    return this.serialize(() => this.apply(createSeedState(this.current.role)))
  }

  /** 演练：以“另一个标签页”的身份抢先确认一个配对（走同一套原子台账） */
  simulateRemote(pairing: Pairing): Promise<ConfirmResult> {
    return this.confirm(
      {
        actionKey: `remote-drill-${pairing.key}-${Date.now()}`,
        lineId: pairing.lineId,
        fromReportId: pairing.fromReportId,
        toReportId: pairing.toReportId,
        method: 'remote',
        simulated: true,
      },
      'T-邻页演练',
    )
  }

  view() {
    return reconcile(this.current, DEMO_BATCH_ID)
  }
}

export const hexian = new HexianController()
