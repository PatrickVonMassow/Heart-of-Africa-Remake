import { describeBackend } from '../render/backendInfo'
import { isDeviceLost } from '../render/gpuHealth'
import { getRenderContext } from '../render/renderContext'
import { useUi } from '../state/ui'
import { diagnosisAtStartup, persistDiagnosis, reloadForDiagnosis, remountForDiagnosis, replaceInMemoryDiagnosisReport, type DiagnosisCheckpoint } from './diagnosisCheckpoint'
import { diagnosisVisibility, recoverDiagnosisJob } from './diagnosisRecovery'
import { diagnosisBaseline, diagnosisFilename, diagnosisProgress, diagnosisReportJson } from './presetDiagnosis'

export const DEVICE_RETRY_MS = 10 * 60_000

export function diagnosisDeviceDelay(attempts: number): number {
  return Math.min(30_000, 2000 * 2 ** attempts)
}

export function publishDiagnosisFile(checkpoint: DiagnosisCheckpoint, json: string, recovered = false): void {
  const { backend, startedAt } = checkpoint.metrics.env
  const filename = diagnosisFilename(backend, new Date(startedAt))
  useUi.getState().setBenchReport({ filename, json, diagnosis: true, aborted: checkpoint.status === 'aborted', recovered })
  if (!recovered && checkpoint.status === 'completed') downloadBenchmarkFile(filename, json)
}

export function downloadBenchmarkFile(filename: string, json: string): void {
  downloadBenchmarkBlob(filename, new Blob([json], { type: 'application/json' }))
}

export function downloadBenchmarkBlob(filename: string, blob: Blob): void {
  if (typeof URL.createObjectURL !== 'function') return
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

let waitingToResume = 0
let startupAbortRequested = false

export function requestDiagnosisStartupAbort(): boolean {
  if (!waitingToResume) return false
  startupAbortRequested = true
  useUi.getState().requestBenchAbort()
  return true
}

/** Capture Esc while the checkpoint is still loading and during runner handoff. */
export async function resumeDiagnosis(
  unmounted: () => boolean,
  start: (checkpoint: DiagnosisCheckpoint) => Promise<void>,
): Promise<boolean> {
  const pending = diagnosisAtStartup()
  if (!pending) return false
  waitingToResume++
  try {
    const snapshot = await pending
    if (unmounted()) return false
    if (snapshot?.checkpoint.status !== 'running') {
      if (startupAbortRequested) useUi.getState().clearBenchAbort()
      return false
    }
    return await resumeFromCheckpoint(snapshot.checkpoint, unmounted, start)
  } finally {
    if (--waitingToResume === 0) startupAbortRequested = false
  }
}

async function resumeFromCheckpoint(
  checkpoint: DiagnosisCheckpoint,
  unmounted: () => boolean,
  start: (checkpoint: DiagnosisCheckpoint) => Promise<void>,
): Promise<boolean> {
  const { metrics, recovery } = checkpoint
  const expected = metrics.env.backend
  const retry = checkpoint.deviceRetry ?? { startedAt: Date.now(), attempts: 0 }
  const preset = recovery.presets[0]
  const position = recovery.current ?? { preset, phase: 'savanna-standing', probe: diagnosisBaseline(preset), stage: 'setup' } as const
  const visibility = diagnosisVisibility(document, () => Date.now(), (ms) => {
    recovery.pauses.push({ at: new Date().toISOString(), ms, position })
  })
  const attemptStarted = visibility.activeNow()
  const attemptDeadline = attemptStarted + diagnosisDeviceDelay(retry.attempts)
  useUi.getState().setBenchProgress({
    diagnosis: true, preset: recovery.current?.preset ?? preset, config: recovery.current?.probe ?? null,
    phase: recovery.current?.phase ?? 'savanna-standing',
    ...diagnosisProgress(metrics.short, recovery, recovery.activeMs ?? metrics.durationMs),
  })
  try {
    while (!unmounted()) {
      const ctx = getRenderContext()
      const aborted = useUi.getState().benchAbort
      if (!aborted && !visibility.hidden() && ctx && !isDeviceLost() && describeBackend(ctx.gl).backend === expected) {
        useUi.getState().setBenchProgress(null)
        await start(checkpoint)
        return true
      }
      const now = Date.now()
      const waitedMs = (retry.waitedMs ?? 0) + visibility.activeNow() - attemptStarted
      const exhausted = !visibility.hidden() && waitedMs >= DEVICE_RETRY_MS
      if (aborted || exhausted) {
        recoverDiagnosisJob(recovery)
        if (exhausted) recovery.finishReason = `No ${expected} device available after ten minutes of retries`
        const status = aborted ? 'aborted' : 'completed'
        const abort = aborted ? { ...position, reason: 'escape' as const, detail: 'Esc pressed' } : null
        const report = () => diagnosisReportJson(metrics, status, null, recovery.gaps, abort, recovery)
        const final = { ...checkpoint, status, savedAt: Math.max(now, checkpoint.savedAt + 1) } as const
        const json = report()
        const durable = await persistDiagnosis(final, json)
        if (!durable) replaceInMemoryDiagnosisReport(report())
        useUi.getState().clearBenchAbort()
        useUi.getState().setBenchProgress(null)
        publishDiagnosisFile(final, durable ? json : report())
        // The canvas was held to the run's own backend and may never have started.
        remountForDiagnosis()
        return true
      }
      if (!visibility.hidden() && visibility.activeNow() >= attemptDeadline) {
        const durable = await persistDiagnosis({ ...checkpoint, savedAt: Math.max(now, checkpoint.savedAt + 1),
          deviceRetry: { ...retry, attempts: retry.attempts + 1, waitedMs } })
        reloadForDiagnosis(durable)
        // Without a page reload the restarted wait reports its own progress.
        useUi.getState().setBenchProgress(null)
        return true
      }
      await new Promise((resolve) => window.setTimeout(resolve, 250))
    }
    return true
  } finally {
    visibility.stop()
  }
}
