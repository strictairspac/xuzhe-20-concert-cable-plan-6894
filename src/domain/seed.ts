import type {
  AccessPoint,
  Batch,
  HandoverLine,
  HexianState,
  IncomingReport,
  WireReport,
} from '../core/types'
import { tagKey } from './reconcile'

export const DEMO_BATCH_ID = 'B1'
export const DEMO_TAB_SEED = 'seed'

export const seedPoints: AccessPoint[] = [
  { id: 'FOH-P1', code: 'FOH-A排', label: '调音台跳线架 A 排', zone: 'FOH 控台' },
  { id: 'FOH-P2', code: 'FOH-B排', label: '调音台跳线架 B 排', zone: 'FOH 控台' },
  { id: 'STG-B1', code: '台口-1', label: '台口信号箱 1 号端子', zone: '舞台台口' },
  { id: 'STG-B2', code: '台口-2', label: '台口信号箱 2 号端子', zone: '舞台台口' },
  { id: 'STG-B3', code: '台口-3', label: '台口信号箱 3 号端子', zone: '舞台台口' },
  { id: 'MON-M1', code: '返送-1口', label: '返送位接口箱 1 口', zone: '返送工作位' },
  { id: 'MON-M2', code: '返送-2口', label: '返送位接口箱 2 口', zone: '返送工作位' },
  { id: 'SUB-Z1', code: '字幕-1', label: '字幕工作位端子 1 口', zone: '字幕工作位' },
  { id: 'SUB-Z2', code: '字幕-2', label: '字幕工作位端子 2 口', zone: '字幕工作位' },
]

export const seedLines: HandoverLine[] = [
  { id: 'L1', code: 'XL-01', name: '返送监听主线', fromPointId: 'FOH-P1', toPointId: 'MON-M1', lengthM: 42, note: '优先级 1，彩排前必须通' },
  { id: 'L2', code: 'XL-02', name: '字幕联络', fromPointId: 'FOH-P2', toPointId: 'SUB-Z1', lengthM: 45, note: '字幕班专用' },
  { id: 'L3', code: 'XL-03', name: '录音回送', fromPointId: 'FOH-P1', toPointId: 'STG-B1', lengthM: 36, note: '多轨录音回传' },
  { id: 'L4', code: 'XL-04', name: '台口返送', fromPointId: 'STG-B3', toPointId: 'MON-M2', lengthM: 18, note: '台口到返送位跨区' },
  { id: 'L5', code: 'XL-05', name: '舞台对讲', fromPointId: 'FOH-P2', toPointId: 'STG-B2', lengthM: 30, note: '对讲基线' },
  { id: 'L6', code: 'XL-06', name: '字幕备用', fromPointId: 'FOH-P2', toPointId: 'SUB-Z2', lengthM: 47, note: '字幕联络备用线' },
  { id: 'L7', code: 'XL-07', name: '返送监听备用', fromPointId: 'FOH-P1', toPointId: 'MON-M2', lengthM: 44, note: '返送主线冗余' },
]

export const seedBatch: Batch = {
  id: DEMO_BATCH_ID,
  code: 'HX-1204-B1',
  name: '12月4日装台核线批次',
  handoffNo: 'JS-20261204-07',
  signedBy: '沈峤（复核员）',
  signedAt: '2026-12-04T16:42:00+08:00',
  createdAt: '2026-12-04T17:00:00+08:00',
}

interface SeedReportSpec {
  id: string
  receiptNo: string
  tag: string
  pointId: string
  side: 'A' | 'B'
  reporter: string
  at: string
}

const seedReportSpecs: SeedReportSpec[] = [
  // 短号 12 撞号：两根线（L1 / L7）各两头，FOH-P1 上有两张同号回报，配法有两种
  { id: 'R1001', receiptNo: 'HB-1001', tag: '12', pointId: 'FOH-P1', side: 'A', reporter: '阿凯·调音台组', at: '2026-12-04T17:02:00+08:00' },
  { id: 'R1002', receiptNo: 'HB-1002', tag: '12', pointId: 'MON-M1', side: 'B', reporter: '小余·返送组', at: '2026-12-04T17:05:00+08:00' },
  { id: 'R1003', receiptNo: 'HB-1003', tag: '12', pointId: 'FOH-P1', side: 'A', reporter: '阿凯·调音台组', at: '2026-12-04T17:06:00+08:00' },
  { id: 'R1004', receiptNo: 'HB-1004', tag: '12', pointId: 'MON-M2', side: 'B', reporter: '小余·返送组', at: '2026-12-04T17:09:00+08:00' },
  // 短号 08 唯一一对 → L2（补报会再带来同号 08 的另一对 → L6）
  { id: 'R1005', receiptNo: 'HB-1005', tag: '08', pointId: 'FOH-P2', side: 'A', reporter: '阿凯·调音台组', at: '2026-12-04T17:11:00+08:00' },
  { id: 'R1006', receiptNo: 'HB-1006', tag: '08', pointId: 'SUB-Z1', side: 'B', reporter: '林栀·字幕组', at: '2026-12-04T17:13:00+08:00' },
  // 短号 21 唯一一对 → L3
  { id: 'R1007', receiptNo: 'HB-1007', tag: '21', pointId: 'FOH-P1', side: 'A', reporter: '阿凯·调音台组', at: '2026-12-04T17:15:00+08:00' },
  { id: 'R1008', receiptNo: 'HB-1008', tag: '21', pointId: 'STG-B1', side: 'B', reporter: '老周·台口组', at: '2026-12-04T17:18:00+08:00' },
  // 短号 05 唯一一对 → L5
  { id: 'R1009', receiptNo: 'HB-1009', tag: '05', pointId: 'FOH-P2', side: 'A', reporter: '阿凯·调音台组', at: '2026-12-04T17:20:00+08:00' },
  { id: 'R1010', receiptNo: 'HB-1010', tag: '05', pointId: 'STG-B2', side: 'B', reporter: '老周·台口组', at: '2026-12-04T17:22:00+08:00' },
]

function toReport(spec: SeedReportSpec, source: WireReport['source']): WireReport {
  return {
    ...spec,
    batchId: DEMO_BATCH_ID,
    tagKey: tagKey(spec.tag),
    source,
  }
}

export const seedReports: WireReport[] = seedReportSpecs.map(spec => toReport(spec, 'first'))

/** 补报载荷：4 张新回报（L4 的 33 号对、L6 的 08 号第二对）+ 1 张 HB-1005 原样重试 */
export const supplementInputs: IncomingReport[] = [
  { receiptNo: 'HB-2011', tag: '33', pointId: 'STG-B3', side: 'B', reporter: '老周·台口组', at: '2026-12-04T18:02:00+08:00', source: 'supplement' },
  { receiptNo: 'HB-2012', tag: '33', pointId: 'MON-M2', side: 'B', reporter: '小余·返送组', at: '2026-12-04T18:05:00+08:00', source: 'supplement' },
  { receiptNo: 'HB-2013', tag: '08', pointId: 'FOH-P2', side: 'A', reporter: '阿凯·调音台组', at: '2026-12-04T18:08:00+08:00', source: 'supplement' },
  { receiptNo: 'HB-2014', tag: '08', pointId: 'SUB-Z2', side: 'B', reporter: '林栀·字幕组', at: '2026-12-04T18:11:00+08:00', source: 'supplement' },
  // 现场网络重试：同一张 HB-1005 再次报送，必须去重
  { receiptNo: 'HB-1005', tag: '08', pointId: 'FOH-P2', side: 'A', reporter: '阿凯·调音台组', at: '2026-12-04T17:11:00+08:00', source: 'first' },
]

export function createSeedState(role: HexianState['role'] = 'operator'): HexianState {
  const seededAt = new Date().toISOString()
  return {
    schema: 1,
    rev: 1,
    role,
    points: structuredClone(seedPoints),
    lines: structuredClone(seedLines),
    batches: [structuredClone(seedBatch)],
    reports: structuredClone(seedReports),
    confirmations: [],
    releases: {},
    events: [
      {
        id: 'EV-SEED-1',
        at: '2026-12-04T17:00:00+08:00',
        tabId: DEMO_TAB_SEED,
        kind: 'ingest',
        title: '首批线头回报已载入',
        detail: '10 张回报、4 组贴号；短号 12 存在撞号。',
        tone: 'neutral',
      },
      {
        id: 'EV-SEED-2',
        at: '2026-12-04T16:42:00+08:00',
        tabId: DEMO_TAB_SEED,
        kind: 'release',
        title: '已签交接凭证 JS-20261204-07',
        detail: '沈峤（复核员）签发，含 7 条线路起终点。',
        tone: 'good',
      },
    ],
    seededAt,
  }
}

export function pointLabel(state: Pick<HexianState, 'points'>, pointId: string): string {
  const point = state.points.find(item => item.id === pointId)
  return point ? `${point.code} ${point.label}` : pointId
}

export function nextReceiptNo(reports: WireReport[]): string {
  const max = reports.reduce((acc, report) => {
    const match = /^HB-(\d+)$/.exec(report.receiptNo)
    return match ? Math.max(acc, Number(match[1])) : acc
  }, 1000)
  return `HB-${max + 1}`
}
