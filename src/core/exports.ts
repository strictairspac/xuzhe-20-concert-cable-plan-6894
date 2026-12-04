import type { HexianState } from './types'
import { reconcile } from '../domain/reconcile'
import { meta } from './workspace'

export function buildCredential(state: HexianState, batchId: string) {
  const batch = state.batches.find(item => item.id === batchId)
  const view = reconcile(state, batchId)
  return {
    workspace: meta.title,
    exportedAt: new Date().toISOString(),
    handover: batch
      ? {
          handoffNo: batch.handoffNo,
          batchCode: batch.code,
          batchName: batch.name,
          signedBy: batch.signedBy,
          signedAt: batch.signedAt,
        }
      : null,
    release: state.releases[batchId] ?? null,
    points: state.points,
    lines: state.lines,
    reports: state.reports.filter(report => report.batchId === batchId),
    confirmations: state.confirmations.filter(confirmation => confirmation.batchId === batchId),
    analysis: {
      maximumRecognizableLines: view.bestTotal,
      remainingBest: view.remainingBest,
      commonSuggestionKeys: view.suggestions.map(pairing => pairing.key),
      manualCandidateKeys: view.manual.map(candidate => ({ key: candidate.key, inOptimum: candidate.inOptimum })),
    },
    auditEvents: state.events,
  }
}

export function exportCredential(state: HexianState, batchId: string): void {
  const payload = buildCredential(state, batchId)
  const text = JSON.stringify(payload, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: `${meta.slug}-hexian-${payload.handover?.batchCode ?? batchId}.json`,
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
