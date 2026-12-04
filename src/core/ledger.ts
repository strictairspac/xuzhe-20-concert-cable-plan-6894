import { resolvePairing } from '../domain/reconcile'
import { tagKey } from '../domain/reconcile'
import { newId } from './storage'
import type {
  AuditEvent,
  ConfirmInput,
  ConfirmResult,
  HexianState,
  IncomingReport,
  IngestResult,
  Role,
  WireReport,
} from './types'

const EVENT_LIMIT = 160

export function appendEvent(state: HexianState, event: Omit<AuditEvent, 'id' | 'at' | 'tabId'> & { tabId: string; at?: string }): HexianState {
  const record: AuditEvent = {
    id: newId('EV'),
    at: event.at ?? new Date().toISOString(),
    tabId: event.tabId,
    kind: event.kind,
    title: event.title,
    detail: event.detail,
    tone: event.tone,
  }
  return { ...state, rev: state.rev + 1, events: [record, ...state.events].slice(0, EVENT_LIMIT) }
}

function event(
  tabId: string,
  kind: AuditEvent['kind'],
  title: string,
  detail?: string,
  tone?: AuditEvent['tone'],
): Omit<AuditEvent, 'id' | 'at'> {
  return { tabId, kind, title, detail, tone }
}

/**
 * 接收线头回报。幂等键是回报单号 receiptNo：
 * 同一张回报（现场重试 / 网络重发 / 补报载荷里夹带的旧单）只入库一次。
 */
export function ingestReports(
  state: HexianState,
  batchId: string,
  incoming: IncomingReport[],
  tabId: string,
  kind: 'ingest' | 'supplement' = 'ingest',
): { state: HexianState; result: IngestResult } {
  const batch = state.batches.find(item => item.id === batchId)
  if (!batch) return { state, result: { ok: false, error: '核线批次不存在。', added: [], duplicates: [] } }
  if (!incoming.length) return { state, result: { ok: false, error: '没有可接收的回报。', added: [], duplicates: [] } }

  for (const item of incoming) {
    if (!item.receiptNo.trim()) return { state, result: { ok: false, error: '存在缺少回报单号的记录，已整批拒收。', added: [], duplicates: [] } }
    if (!item.tag.trim()) return { state, result: { ok: false, error: `回报 ${item.receiptNo} 缺少线头贴号。`, added: [], duplicates: [] } }
    if (!state.points.some(point => point.id === item.pointId)) {
      return { state, result: { ok: false, error: `回报 ${item.receiptNo} 的接入点不在交接资料中：${item.pointId}。`, added: [], duplicates: [] } }
    }
    if (item.side !== 'A' && item.side !== 'B') {
      return { state, result: { ok: false, error: `回报 ${item.receiptNo} 的端别无效。`, added: [], duplicates: [] } }
    }
    if (!item.reporter.trim()) return { state, result: { ok: false, error: `回报 ${item.receiptNo} 缺少填报人。`, added: [], duplicates: [] } }
  }

  const receiptIndex = new Map(state.reports.map(report => [report.receiptNo, report]))
  const added: WireReport[] = []
  const duplicates: WireReport[] = []
  const nextReports = [...state.reports]

  for (const item of incoming) {
    const existing = receiptIndex.get(item.receiptNo.trim())
    if (existing) {
      duplicates.push(existing)
      continue
    }
    const report: WireReport = {
      id: newId('R'),
      receiptNo: item.receiptNo.trim(),
      batchId,
      tag: item.tag.trim(),
      tagKey: tagKey(item.tag),
      pointId: item.pointId,
      side: item.side,
      reporter: item.reporter.trim(),
      at: item.at ?? new Date().toISOString(),
      source: item.source ?? 'manual',
    }
    receiptIndex.set(report.receiptNo, report)
    nextReports.push(report)
    added.push(report)
  }

  let next: HexianState = { ...state, reports: nextReports, rev: state.rev + 1 }
  if (added.length || duplicates.length) {
    const detail =
      `批次 ${batch.code}：新增 ${added.length} 张` +
      (duplicates.length ? `；同单号重试 ${duplicates.length} 张已去重，未新增记录` : '')
    next = appendEvent(next, {
      ...event(tabId, kind, kind === 'supplement' ? '补报回报已接收' : '线头回报已接收', detail, added.length ? 'good' : 'neutral'),
    })
  }
  return { state: next, result: { ok: true, added, duplicates } }
}

/**
 * 确认一条认线配对。所有争用判定都基于调用方刚从 localStorage 读到的最新状态：
 * 两张回报与一根线路在既有确认中都只能被占用一次 —— 先提交者落库，后提交者收到争用失败。
 * actionKey 用于同一提交的重试：命中已有动作时幂等返回，不新增认线记录。
 */
export function confirmPair(
  state: HexianState,
  batchId: string,
  input: ConfirmInput,
  tabId: string,
  role: Role,
): { state: HexianState; result: ConfirmResult } {
  if (role === 'reader') {
    return { state, result: { ok: false, code: 'reader-readonly', error: '访客身份为只读，不能提交认线。' } }
  }

  const idempotent = state.confirmations.find(confirmation => confirmation.actionKey === input.actionKey)
  if (idempotent) {
    return { state, result: { ok: true, confirmation: idempotent, idempotent: true } }
  }

  const batch = state.batches.find(item => item.id === batchId)
  if (!batch) return { state, result: { ok: false, code: 'batch-missing', error: '核线批次不存在。' } }

  const line = state.lines.find(item => item.id === input.lineId)
  if (!line) return { state, result: { ok: false, code: 'line-missing', error: '交接线路不存在。' } }

  const reportA = state.reports.find(report => report.id === input.fromReportId && report.batchId === batchId)
  const reportB = state.reports.find(report => report.id === input.toReportId && report.batchId === batchId)
  if (!reportA || !reportB) {
    return { state, result: { ok: false, code: 'report-missing', error: '待认的线头回报不存在或不属于本批次。' } }
  }

  const resolved = resolvePairing(line, reportA, reportB)
  if (!resolved.ok) {
    return { state, result: { ok: false, code: 'pair-invalid', error: resolved.error } }
  }
  const pairing = resolved.pairing

  // 争用同一回报优先判定：跨标签页同时提交时，先落库的确认占用回报，后到者在此被拒
  const reportWinner = state.confirmations.find(
    confirmation =>
      confirmation.fromReportId === pairing.fromReportId ||
      confirmation.toReportId === pairing.fromReportId ||
      confirmation.fromReportId === pairing.toReportId ||
      confirmation.toReportId === pairing.toReportId,
  )
  if (reportWinner) {
    const contendedId = [pairing.fromReportId, pairing.toReportId].find(
      id => id === reportWinner.fromReportId || id === reportWinner.toReportId,
    )
    return {
      state,
      result: {
        ok: false,
        code: 'report-contended',
        error: `回报 ${receiptOf(state, contendedId) ?? contendedId} 已在标签页 ${reportWinner.tabId} 先被确认给 ${reportWinner.lineCode}（贴号 ${reportWinner.tag}）。争用同一回报以先确认的为准，本页提交未生效。`,
        winner: reportWinner,
      },
    }
  }

  const lineWinner = state.confirmations.find(confirmation => confirmation.lineId === line.id)
  if (lineWinner) {
    return {
      state,
      result: {
        ok: false,
        code: 'line-confirmed',
        error: `线路 ${line.code} 已由 ${lineWinner.tabId} 确认（贴号 ${lineWinner.tag}），一根线只能认一次。`,
        winner: lineWinner,
      },
    }
  }

  const confirmation = {
    id: newId('CF'),
    actionKey: input.actionKey,
    batchId,
    lineId: line.id,
    lineCode: line.code,
    lineName: line.name,
    tag: pairing.tag,
    fromReportId: pairing.fromReportId,
    toReportId: pairing.toReportId,
    fromPointId: pairing.fromPointId,
    toPointId: pairing.toPointId,
    method: input.method,
    tabId,
    at: new Date().toISOString(),
    byRole: role,
    simulated: input.simulated ?? false,
  } satisfies HexianState['confirmations'][number]

  let next: HexianState = {
    ...state,
    confirmations: [confirmation, ...state.confirmations],
    rev: state.rev + 1,
  }
  const kind: AuditEvent['kind'] = input.method === 'remote' ? 'remote' : input.method === 'manual' ? 'manual' : 'confirm'
  next = appendEvent(next, {
    ...event(
      tabId,
      kind,
      input.method === 'remote' ? '邻页抢认演练：配对已先确认' : input.method === 'manual' ? '人工核对后确认配对' : '建议配对已确认',
      `${line.code} ${line.name} · 贴号 ${confirmation.tag} · ${reportA.receiptNo}/${reportB.receiptNo} · 标签页 ${tabId}`,
      'good',
    ),
  })
  return { state: next, result: { ok: true, confirmation, idempotent: false } }
}

function receiptOf(state: HexianState, reportId?: string): string | undefined {
  if (!reportId) return undefined
  return state.reports.find(report => report.id === reportId)?.receiptNo
}

/** 放行：整批认清（全部线路有确认、全部回报被认走）才允许 */
export function releaseBatch(
  state: HexianState,
  batchId: string,
  note: string,
  tabId: string,
  role: Role,
): { state: HexianState; ok: boolean; error?: string; release?: HexianState['releases'][string] } {
  if (role === 'reader') return { state, ok: false, error: '访客身份不能放行批次。' }
  const batch = state.batches.find(item => item.id === batchId)
  if (!batch) return { state, ok: false, error: '核线批次不存在。' }
  if (state.releases[batchId]) return { state, ok: false, error: '该批次已放行，凭证已生成。' }

  const confirmedLineIds = new Set(state.confirmations.filter(c => c.batchId === batchId).map(c => c.lineId))
  const claimedReportIds = new Set(
    state.confirmations
      .filter(c => c.batchId === batchId)
      .flatMap(c => [c.fromReportId, c.toReportId]),
  )
  const batchReports = state.reports.filter(report => report.batchId === batchId)
  const missingLines = state.lines.filter(line => !confirmedLineIds.has(line.id))
  const unclaimedReports = batchReports.filter(report => !claimedReportIds.has(report.id))

  if (missingLines.length || unclaimedReports.length) {
    const parts: string[] = []
    if (missingLines.length) parts.push(`${missingLines.length} 条线路未确认`)
    if (unclaimedReports.length) parts.push(`${unclaimedReports.length} 张回报未认线`)
    return { state, ok: false, error: `整批尚未认清（${parts.join('，')}），全部配对确认后才能放行。` }
  }

  const release = {
    batchId,
    at: new Date().toISOString(),
    byRole: role,
    byName: role === 'reviewer' ? '复核员' : '录入员',
    note: note.trim(),
  }
  let next: HexianState = { ...state, releases: { ...state.releases, [batchId]: release }, rev: state.rev + 1 }
  next = appendEvent(next, {
    ...event(tabId, 'release', `批次 ${batch.code} 整批放行`, `${state.lines.length} 条线路、${batchReports.length} 张回报全部认清。${note.trim() ? '说明：' + note.trim() : ''}`, 'good'),
  })
  return { state: next, ok: true, release }
}

export function setRole(state: HexianState, role: Role): HexianState {
  if (state.role === role) return state
  return appendEvent({ ...state, role, rev: state.rev + 1 }, {
    ...event(getTabIdSafe(), 'role', `演示身份切换为${role === 'operator' ? '录入员' : role === 'reviewer' ? '复核员' : '访客'}`),
    tone: 'neutral',
  })
}

function getTabIdSafe(): string {
  try {
    return sessionStorage.getItem('qixian-hexian:tab-id') ?? 'T-UNKNOWN'
  } catch {
    return 'T-UNKNOWN'
  }
}

/** 争用失败也要留痕，并把最新状态同步给当前标签页 */
export function recordConflict(state: HexianState, failure: Extract<ConfirmResult, { ok: false }>, tabId: string): HexianState {
  return appendEvent(state, {
    ...event(tabId, 'conflict', '认线争用：同一回报先确认者为准', failure.error, 'warn'),
  })
}
