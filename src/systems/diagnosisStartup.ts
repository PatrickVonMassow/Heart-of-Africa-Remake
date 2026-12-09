import { describeBackend } from '../render/backendInfo'
import { isDeviceLost } from '../render/gpuHealth'
import { getRenderContext } from '../render/renderContext'
import { useUi } from '../state/ui'
import { diagnosisAtStartup, persistDiagnosis, reloadForDiagnosis, type DiagnosisCheckpoint } from './diagnosisCheckpoint'
import { recoverDiagnosisJob } from './diagnosisRecovery'
import { diagnosisFilename, diagnosisInitialEstimate, diagnosisReportJson } from './lowDiagnosis'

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
  if (typeof URL.createObjectURL !== 'function') return
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The renderer and HUD consult the same startup checkpoint. */
export async function resumeDiagnosis(
  unmounted: () => boolean,
  start: (checkpoint: DiagnosisCheckpoint) => Promise<void>,
): Promise<boolean> {
  const snapshot = await diagnosisAtStartup()
  if (unmounted() || snapshot?.checkpoint.status !== 'running') return false
  const { checkpoint } = snapshot
  const { metrics, recovery } = checkpoint
  const expected = metrics.env.backend
  const retry = checkpoint.deviceRetry ?? { startedAt: Date.now(), attempts: 0 }
  const attemptDeadline = Date.now() + diagnosisDeviceDelay(retry.attempts)
  useUi.getState().setBenchProgress({
    diagnosis: true, config: recovery.current?.probe ?? null, phase: recovery.current?.phase ?? 'savanna-standing',
    framesDone: 0, framesTotal: 0, configIndex: 0, configCount: 0, remainingMs: diagnosisInitialEstimate(metrics.short),
  })
  while (!unmounted()) {
    const ctx = getRenderContext()
    const aborted = useUi.getState().benchAbort
    if (!aborted && ctx && !isDeviceLost() && describeBackend(ctx.gl).backend === expected) {
      useUi.getState().setBenchProgress(null)
      await start(checkpoint)
      return true
    }
    const now = Date.now()
    const exhausted = now - retry.startedAt >= DEVICE_RETRY_MS
    if (aborted || exhausted) {
      const current = recovery.current
      recoverDiagnosisJob(recovery)
      if (exhausted) recovery.finishReason = `No ${expected} device available after ten minutes of retries`
      const status = aborted ? 'aborted' : 'completed'
      const abort = aborted && current ? { ...current, reason: 'escape' as const, detail: 'Esc pressed' } : null
      const json = diagnosisReportJson(metrics, status, null, recovery.gaps, abort, recovery)
      const final = { ...checkpoint, status, savedAt: Math.max(now, checkpoint.savedAt + 1) } as const
      await persistDiagnosis(final, json)
      useUi.getState().clearBenchAbort()
      useUi.getState().setBenchProgress(null)
      publishDiagnosisFile(final, json)
      return true
    }
    if (now >= attemptDeadline) {
      await persistDiagnosis({ ...checkpoint, savedAt: Math.max(now, checkpoint.savedAt + 1),
        deviceRetry: { ...retry, attempts: retry.attempts + 1 } })
      reloadForDiagnosis()
      return true
    }
    await new Promise((resolve) => window.setTimeout(resolve, 250))
  }
  return true
}
