export type Role = 'operator' | 'reviewer' | 'reader'
export type Tone = 'good' | 'warn' | 'neutral'

/** 接入点：现场报送的线头落点，粒度可以是端子排 / 接口箱口 */
export interface AccessPoint {
  id: string
  code: string
  label: string
  zone: string
}

/** 已签交接中的线路：核线的唯一权威依据，给出起点与终点接入点 */
export interface HandoverLine {
  id: string
  code: string
  name: string
  fromPointId: string
  toPointId: string
  lengthM: number
  note: string
}

/** 核线批次：一份已签交接对应一个批次，首批与补报都进入同一批次 */
export interface Batch {
  id: string
  code: string
  name: string
  handoffNo: string
  signedBy: string
  signedAt: string
  createdAt: string
}

export type EndSide = 'A' | 'B'
export type ReportSource = 'first' | 'supplement' | 'manual'

/** 一张线头回报：某一根线某一头的贴号与接入点报送 */
export interface WireReport {
  id: string
  /** 回报单号，重试去重的幂等键：同一张回报重试不新增记录 */
  receiptNo: string
  batchId: string
  /** 贴号原文（短号，常撞） */
  tag: string
  /** 归一化短号，用于同号比对（08 与 8 视为同号） */
  tagKey: string
  pointId: string
  side: EndSide
  reporter: string
  at: string
  source: ReportSource
}

export type ConfirmMethod = 'suggestion' | 'manual' | 'remote'

/** 认线配对记录：一次确认把两张回报认给同一根交接线路 */
export interface Confirmation {
  id: string
  /** 提交动作幂等键：同一提交重试不新增认线记录 */
  actionKey: string
  batchId: string
  lineId: string
  lineCode: string
  lineName: string
  tag: string
  fromReportId: string
  toReportId: string
  fromPointId: string
  toPointId: string
  method: ConfirmMethod
  /** 确认发生时所在标签页标识，用于争用追溯 */
  tabId: string
  at: string
  byRole: Role
  /** 由“模拟邻页抢认”演练产生 */
  simulated?: boolean
}

export interface ReleaseRecord {
  batchId: string
  at: string
  byRole: Role
  byName: string
  note: string
}

export type EventKind =
  | 'ingest'
  | 'supplement'
  | 'confirm'
  | 'manual'
  | 'remote'
  | 'conflict'
  | 'release'
  | 'reset'
  | 'role'

export interface AuditEvent {
  id: string
  at: string
  tabId: string
  kind: EventKind
  title: string
  detail?: string
  tone?: Tone
}

export interface HexianState {
  schema: 1
  rev: number
  role: Role
  points: AccessPoint[]
  lines: HandoverLine[]
  batches: Batch[]
  reports: WireReport[]
  confirmations: Confirmation[]
  releases: Record<string, ReleaseRecord>
  events: AuditEvent[]
  seededAt: string
}

/** 录入表单 / 补报载荷中的新回报（id 与时间由台账补齐） */
export interface IncomingReport {
  receiptNo: string
  tag: string
  pointId: string
  side: EndSide
  reporter: string
  at?: string
  source?: ReportSource
}

export interface ConfirmInput {
  actionKey: string
  lineId: string
  fromReportId: string
  toReportId: string
  method: ConfirmMethod
  simulated?: boolean
}

export type ConfirmErrorCode =
  | 'reader-readonly'
  | 'batch-missing'
  | 'line-missing'
  | 'report-missing'
  | 'pair-invalid'
  | 'line-confirmed'
  | 'report-contended'
  | 'action-duplicate'

export interface ConfirmFailure {
  ok: false
  code: ConfirmErrorCode
  error: string
  winner?: Confirmation
}

export interface ConfirmSuccess {
  ok: true
  confirmation: Confirmation
  idempotent: boolean
}

export type ConfirmResult = ConfirmSuccess | ConfirmFailure

export interface IngestResult {
  ok: boolean
  error?: string
  added: WireReport[]
  duplicates: WireReport[]
}
