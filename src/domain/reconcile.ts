import type { Confirmation, HandoverLine, HexianState, WireReport } from '../core/types'

/** 短号归一化：去掉前导零，使 “08” 与 “8” 视为同一贴号 */
export function tagKey(tag: string): string {
  const trimmed = String(tag ?? '').trim()
  return trimmed.replace(/^0+(?=\d)/, '') || trimmed
}

export function pairingKey(lineId: string, fromReportId: string, toReportId: string): string {
  return `${lineId}::${fromReportId}::${toReportId}`
}

/** 一个可行配对：两张同号回报分别对上某根线路的起点与终点 */
export interface Pairing {
  key: string
  lineId: string
  tag: string
  fromReportId: string
  toReportId: string
  fromPointId: string
  toPointId: string
}

interface Candidate extends Pairing {
  /** 资源占用位掩码：回报与线路各占一位，用于精确最大无冲突选取 */
  mask: bigint
}

export type LineStatusState = 'confirmed' | 'suggested' | 'ambiguous' | 'open' | 'missing'
export interface LineStatus {
  state: LineStatusState
  confirmation?: Confirmation
}

export interface ReportStatus {
  claimed: boolean
  confirmationId?: string
  lineCode?: string
}

export interface ManualCandidate extends Pairing {
  /** 该配对是否出现在至少一个最佳（最多线路）配法中 */
  inOptimum: boolean
}

export interface ReconcileView {
  batchId: string
  /** 扣除已确认配对后，剩余资源最多还能认多少根线路 */
  remainingBest: number
  /** 含已确认在内的最佳可认线路总数 */
  bestTotal: number
  confirmedCount: number
  lineCount: number
  reportCount: number
  claimedReportCount: number
  candidates: Pairing[]
  /** 所有最佳配法都共有的配对 —— 建议 */
  suggestions: Pairing[]
  /** 可行但并非所有最佳配法共有 —— 人工核对 */
  manual: ManualCandidate[]
  /** 一个确定性的最佳配法（用于展示“当前配法”） */
  chosen: Pairing[]
  lineStatus: Record<string, LineStatus>
  reportStatus: Record<string, ReportStatus>
  ready: boolean
}

/**
 * 校验两张回报能否认给一根线路：
 * 贴号相同，且两个接入点恰好对上线路的起点 / 终点（顺序可自动归一）。
 * 成功返回方向归一后的配对。
 */
export function resolvePairing(
  line: HandoverLine,
  reportA: WireReport,
  reportB: WireReport,
): { ok: true; pairing: Pairing } | { ok: false; error: string } {
  if (reportA.id === reportB.id) return { ok: false, error: '需要两张不同的线头回报。' }
  if (tagKey(reportA.tag) !== tagKey(reportB.tag)) {
    return { ok: false, error: `贴号不一致：${reportA.tag} 与 ${reportB.tag} 不是同一个短号。` }
  }
  const build = (from: WireReport, to: WireReport): Pairing => ({
    key: pairingKey(line.id, from.id, to.id),
    lineId: line.id,
    tag: tagKey(from.tag),
    fromReportId: from.id,
    toReportId: to.id,
    fromPointId: line.fromPointId,
    toPointId: line.toPointId,
  })
  if (reportA.pointId === line.fromPointId && reportB.pointId === line.toPointId) {
    return { ok: true, pairing: build(reportA, reportB) }
  }
  if (reportB.pointId === line.fromPointId && reportA.pointId === line.toPointId) {
    return { ok: true, pairing: build(reportB, reportA) }
  }
  return {
    ok: false,
    error: `接入点对不上 ${line.code} ${line.name} 的起终点（${line.fromPointId} → ${line.toPointId}）。`,
  }
}

function generateCandidates(
  lines: HandoverLine[],
  reports: WireReport[],
  lockedReportIds: ReadonlySet<string>,
  lockedLineIds: ReadonlySet<string>,
): Candidate[] {
  const activeReports = reports.filter(report => !lockedReportIds.has(report.id))
  const activeLines = lines.filter(line => !lockedLineIds.has(line.id))
  const reportIndex = new Map(activeReports.map((report, index) => [report.id, index]))
  const lineIndex = new Map(activeLines.map((line, index) => [line.id, activeReports.length + index]))
  const candidates: Candidate[] = []
  for (const line of activeLines) {
    const fromReports = activeReports.filter(report => report.pointId === line.fromPointId)
    const toReports = activeReports.filter(report => report.pointId === line.toPointId)
    for (const from of fromReports) {
      for (const to of toReports) {
        if (from.id === to.id || tagKey(from.tag) !== tagKey(to.tag)) continue
        const pairing: Pairing = {
          key: pairingKey(line.id, from.id, to.id),
          lineId: line.id,
          tag: tagKey(from.tag),
          fromReportId: from.id,
          toReportId: to.id,
          fromPointId: line.fromPointId,
          toPointId: line.toPointId,
        }
        const mask =
          (1n << BigInt(reportIndex.get(from.id)!) ) |
          (1n << BigInt(reportIndex.get(to.id)!)) |
          (1n << BigInt(lineIndex.get(line.id)!))
        candidates.push({ ...pairing, mask })
      }
    }
  }
  // 稳定次序：线路编号、贴号、回报单号，保证结果可复现
  candidates.sort((a, b) =>
    a.lineId.localeCompare(b.lineId) ||
    a.tag.localeCompare(b.tag, 'zh-CN', { numeric: true }) ||
    a.fromReportId.localeCompare(b.fromReportId) ||
    a.toReportId.localeCompare(b.toReportId),
  )
  return candidates
}

interface PackResult {
  size: number
  chosen: Candidate[]
}

/**
 * 精确求解：在候选配对中选取数量最多的两两资源不相交集合。
 * 候选规模为演示 / 现场录入量级，位掩码 + 记忆化 DFS 可瞬时完成。
 */
function maximumPacking(
  candidates: Candidate[],
  options: { banned?: ReadonlySet<string>; requiredKey?: string } = {},
): PackResult {
  let list = candidates.filter(candidate => !options.banned?.has(candidate.key))
  let baseMask = 0n
  const forced: Candidate[] = []
  if (options.requiredKey) {
    const required = candidates.find(candidate => candidate.key === options.requiredKey)
    if (!required || options.banned?.has(required.key)) return { size: -1, chosen: [] }
    baseMask = required.mask
    forced.push(required)
    list = list.filter(candidate => candidate.key !== required.key)
  }
  const n = list.length
  const memo = new Map<string, number>()
  const dp = (index: number, mask: bigint): number => {
    if (index === n) return 0
    const memoKey = `${index}:${mask.toString(36)}`
    const cached = memo.get(memoKey)
    if (cached !== undefined) return cached
    const current = list[index]
    let best = dp(index + 1, mask)
    if ((current.mask & mask) === 0n) {
      best = Math.max(best, 1 + dp(index + 1, mask | current.mask))
    }
    memo.set(memoKey, best)
    return best
  }
  const size = forced.length + dp(0, baseMask)
  const chosen = [...forced]
  let mask = baseMask
  for (let index = 0; index < n; index += 1) {
    const current = list[index]
    const take =
      (current.mask & mask) === 0n &&
      1 + dp(index + 1, mask | current.mask) === dp(index, mask)
    if (take) {
      chosen.push(current)
      mask |= current.mask
    }
  }
  return { size, chosen }
}

function toPairing(candidate: Candidate): Pairing {
  return {
    key: candidate.key,
    lineId: candidate.lineId,
    tag: candidate.tag,
    fromReportId: candidate.fromReportId,
    toReportId: candidate.toReportId,
    fromPointId: candidate.fromPointId,
    toPointId: candidate.toPointId,
  }
}

/** 对整个批次执行认线分析：最大配法 + 所有最佳配法共有集 + 人工核对集 */
export function reconcile(state: HexianState, batchId: string): ReconcileView {
  const batchReports = state.reports.filter(report => report.batchId === batchId)
  const confirmations = state.confirmations.filter(confirmation => confirmation.batchId === batchId)
  const lockedReportIds = new Set<string>(
    confirmations.flatMap(confirmation => [confirmation.fromReportId, confirmation.toReportId]),
  )
  const lockedLineIds = new Set<string>(confirmations.map(confirmation => confirmation.lineId))

  const candidates = generateCandidates(state.lines, batchReports, lockedReportIds, lockedLineIds)
  const optimum = maximumPacking(candidates)
  const remainingBest = optimum.size

  const suggestions: Pairing[] = []
  const manual: ManualCandidate[] = []
  for (const candidate of candidates) {
    // 若剔除该配对后最大数下降，则它出现在每一个最佳配法中
    const without = maximumPacking(candidates, { banned: new Set([candidate.key]) }).size
    if (without < remainingBest) {
      suggestions.push(toPairing(candidate))
    } else {
      // 否则看它能否进入某个最佳配法，用于人工队列的依据标注
      const withIt = maximumPacking(candidates, { requiredKey: candidate.key }).size
      manual.push({ ...toPairing(candidate), inOptimum: withIt === remainingBest })
    }
  }

  const lineStatus: Record<string, LineStatus> = {}
  for (const line of state.lines) {
    const confirmation = confirmations.find(item => item.lineId === line.id)
    if (confirmation) {
      lineStatus[line.id] = { state: 'confirmed', confirmation }
    } else if (suggestions.some(pairing => pairing.lineId === line.id)) {
      lineStatus[line.id] = { state: 'suggested' }
    } else if (manual.some(pairing => pairing.lineId === line.id && pairing.inOptimum)) {
      lineStatus[line.id] = { state: 'ambiguous' }
    } else if (candidates.some(candidate => candidate.lineId === line.id)) {
      lineStatus[line.id] = { state: 'open' }
    } else {
      lineStatus[line.id] = { state: 'missing' }
    }
  }

  const reportStatus: Record<string, ReportStatus> = {}
  for (const report of batchReports) {
    const confirmation = confirmations.find(
      item => item.fromReportId === report.id || item.toReportId === report.id,
    )
    reportStatus[report.id] = confirmation
      ? {
          claimed: true,
          confirmationId: confirmation.id,
          lineCode: confirmation.lineCode,
        }
      : { claimed: false }
  }

  const claimedReportCount = new Set(
    confirmations.flatMap(confirmation => [confirmation.fromReportId, confirmation.toReportId]),
  ).size
  const confirmedCount = confirmations.length
  const ready =
    state.lines.length > 0 &&
    state.lines.every(line => lockedLineIds.has(line.id)) &&
    batchReports.length > 0 &&
    batchReports.every(report => lockedReportIds.has(report.id))

  return {
    batchId,
    remainingBest,
    bestTotal: confirmedCount + remainingBest,
    confirmedCount,
    lineCount: state.lines.length,
    reportCount: batchReports.length,
    claimedReportCount,
    candidates: candidates.map(toPairing),
    suggestions,
    manual,
    chosen: optimum.chosen.map(toPairing),
    lineStatus,
    reportStatus,
    ready,
  }
}

/** 人工队列按撞号短号分组，便于展示“同号 N 张回报、若干种最佳配法” */
export function groupManualByTag(manual: ManualCandidate[]): Array<{ tag: string; items: ManualCandidate[] }> {
  const groups = new Map<string, ManualCandidate[]>()
  for (const item of manual) {
    const list = groups.get(item.tag) ?? []
    list.push(item)
    groups.set(item.tag, list)
  }
  return [...groups.entries()]
    .map(([tag, items]) => ({ tag, items }))
    .sort((a, b) => a.tag.localeCompare(b.tag, 'zh-CN', { numeric: true }))
}

/** 批次放行门禁：整批线路全部有确认配对、全部回报都被认走 */
export function batchGate(state: HexianState, batchId: string) {
  const view = reconcile(state, batchId)
  const missingLines = state.lines.filter(line => view.lineStatus[line.id]?.state !== 'confirmed')
  const unclaimedReports = state.reports.filter(
    report => report.batchId === batchId && !view.reportStatus[report.id]?.claimed,
  )
  return {
    ready: view.ready,
    view,
    missingLines,
    unclaimedReports,
    released: Boolean(state.releases[batchId]),
  }
}
