import type { DiagnosisMedia } from './diagnosisMedia'
import type { BenchPhaseName } from './benchmark'
import type { DiagnosisGap, DiagnosisPosition, DiagnosisPreset, DiagnosisProbe } from './presetDiagnosis'

export type DiagnosisOutcome = 'visual-only' | 'measured' | 'stalled' | 'errored' | 'page-died' | 'device-loss' | 'skipped'

export interface DiagnosisAttempt extends DiagnosisPosition {
  pass: number
  retry: boolean
  status: DiagnosisOutcome
  reason?: string
  frame?: number
}

export interface DiagnosisJob {
  preset: DiagnosisPreset
  phase: BenchPhaseName
  probe: string
  pass: number
  retry: boolean
}

export interface DiagnosisRecovery {
  /** The presets this run measures, in run order; fixed at the start. */
  presets: DiagnosisPreset[]
  gaps: DiagnosisGap[]
  gapCount?: number
  /** Every gap's attributed cause, counted before the detail cap drops any (item B2). */
  gapCauses?: Partial<Record<NonNullable<DiagnosisGap['attribution']>['cause'], number>>
  /** Frozen ladders keyed by `diagnosisLadderKey(preset, phase)`. */
  ladder: Partial<Record<string, DiagnosisProbe[]>>
  current: (DiagnosisPosition & DiagnosisJob) | null
  attempts: DiagnosisAttempt[]
  pauses: Array<{ at: string; ms: number; position: DiagnosisPosition }>
  storageFailures: Array<{ position: (DiagnosisPosition & { pass?: number }) | null; reason: string }>
  media?: DiagnosisMedia[]
  activeMs?: number
  restoreFailures?: Array<DiagnosisJob & { reason: string }>
  setupFailures?: Array<DiagnosisPosition & { reason: string }>
  finishReason?: string
  /** The routes this run measures, in run order; fixed at the start (absent: the four F8 phases). */
  routes?: string[]
  /** A short run without an explicit route list screens each lever once per kind of route. */
  thinned?: boolean
  /** Frozen follow-up plans per preset, decided once its screening finished. */
  followUps?: Partial<Record<DiagnosisPreset, import('./diagnosisFollowUps').FollowUpPlan>>
  coldCosts?: import('./diagnosisReadiness').ColdCost[]
  invalidRows?: import('./diagnosisAnalysis').DiagnosisInvalidRow[]
  environment?: import('./diagnosisDesign').EnvironmentSample[]
}

export function newDiagnosisRecovery(presets: DiagnosisPreset[] = ['low']): DiagnosisRecovery {
  return { presets, gaps: [], ladder: {}, current: null, attempts: [], pauses: [], storageFailures: [] }
}

function sameJob(a: DiagnosisJob, b: DiagnosisJob): boolean {
  return a.preset === b.preset && a.phase === b.phase && a.probe === b.probe && a.pass === b.pass
}

export function beginDiagnosisJob(state: DiagnosisRecovery, job: DiagnosisJob): void {
  state.current = { ...job, stage: 'setup' }
}

export function finishDiagnosisJob(
  state: DiagnosisRecovery, status: DiagnosisOutcome, reason?: string, frame?: number,
): void {
  if (!state.current) return
  const job = state.current
  state.attempts.push({ ...job, status, reason, frame })
  state.current = null
}

export function recoverDiagnosisJob(state: DiagnosisRecovery): void {
  if (state.current) finishDiagnosisJob(state, 'page-died', 'Page closed before the probe checkpoint completed')
}

export function diagnosisJobPending(state: DiagnosisRecovery, job: DiagnosisJob): boolean {
  const attempts = state.attempts.filter((attempt) => sameJob(attempt, job))
  if (attempts.at(-1)?.status === 'measured' || attempts.at(-1)?.status === 'visual-only') return false
  const deviceLosses = state.attempts.filter((a) => a.preset === job.preset && a.phase === job.phase &&
    a.probe === job.probe && a.status === 'device-loss')
  const deaths = attempts.filter((attempt) => attempt.status === 'page-died')
  if (deaths.length >= 2 && !attempts.some((attempt) => attempt.status === 'skipped' || attempt.status === 'measured')) {
    beginDiagnosisJob(state, job)
    finishDiagnosisJob(state, 'skipped', 'Page died twice during this probe')
    return false
  }
  if (deviceLosses.length >= 2) {
    if (!attempts.some(({ status }) => status === 'skipped')) {
      beginDiagnosisJob(state, job)
      finishDiagnosisJob(state, 'skipped', 'Device lost twice during this probe')
    }
    return false
  }
  const intoPass = attempts.filter((attempt) => attempt.retry === job.retry)
  const last = intoPass.at(-1)
  if (last && last.status !== 'page-died') return false
  if (job.retry && !attempts.some((attempt) => !attempt.retry &&
      attempt.status !== 'measured' && attempt.status !== 'page-died' && attempt.status !== 'skipped')) return false
  return true
}

export class DiagnosisStall extends Error {
  readonly frame: number

  constructor(frame: number) {
    super('No frame received for 120 seconds')
    this.frame = frame
  }
}

export class DiagnosisWaitTimeout extends Error {}

export const DIAGNOSIS_STALL_MS = 120_000

/** Track elapsed visible time even if the browser throttles the watchdog. */
export function diagnosisVisibility(
  doc: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>,
  now: () => number,
  onPause: (ms: number) => void,
) {
  let hiddenAt = doc.hidden ? now() : null
  let paused = 0
  let changes = 0
  const toggle = () => {
    changes++
    if (doc.hidden) hiddenAt ??= now()
    else if (hiddenAt !== null) {
      const ms = now() - hiddenAt
      paused += ms
      hiddenAt = null
      onPause(ms)
    }
  }
  doc.addEventListener('visibilitychange', toggle)
  return {
    activeNow: () => (hiddenAt ?? now()) - paused,
    hidden: () => doc.hidden,
    changes: () => changes,
    stop: () => {
      doc.removeEventListener('visibilitychange', toggle)
      if (hiddenAt !== null) onPause(now() - hiddenAt)
    },
  }
}

export type DiagnosisVisibility = ReturnType<typeof diagnosisVisibility>
