// The ONE way into the render benchmark (design.md §21.1, point 280).
//
// The benchmark ships in the delivered build because its numbers must come from
// the player's own hardware — which means the player has to be able to START it
// there. A single function key is not enough for that: on many keyboards F8 is a
// hardware/media key that needs Fn and never produces a keydown at all, browser
// extensions and DevTools bind it, and the failure looks identical to a broken
// build. So the key, the debug-menu button and the ?bench=1 URL parameter all
// come through here.
//
// The runner is imported LAZILY so it stays out of the eager startup chunks
// (like the TTS stack). A failure before F8 can take a sample still produces
// a downloadable report.

import { useUi } from '../state/ui'
import { useGame } from '../state/store'
import { getStrings } from '../i18n'
import { adoptDiagnosis, loadDiagnosis, releaseDiagnosis, remountForDiagnosis, stillInterrupted, type DiagnosisCheckpoint } from './diagnosisCheckpoint'
import { publishDiagnosisFile, resumeDiagnosis } from './diagnosisStartup'
import { readDiagnosisCheckpoint, type DiagnosisPreset } from './presetDiagnosis'
import { BENCH_APP, BENCH_DAY, BENCH_DT, BENCH_SEED, benchCaptureMode, benchFilename, benchFrameCounts,
  benchInvalidReason, benchReportJson, benchShortMode } from './benchmark'
import { describeBackend } from '../render/backendInfo'
import { gpuHealthSnapshot, isDeviceLost } from '../render/gpuHealth'
import { getRenderContext } from '../render/renderContext'

/** Start the benchmark, or explain why it could not start. Never throws. */
export async function startBenchmarkSafely(options: {
  short?: boolean; diagnosis?: boolean; resume?: DiagnosisCheckpoint; presets?: readonly DiagnosisPreset[]
} = {}): Promise<void> {
  const ui = useUi.getState()
  if (ui.benchProgress || ui.benchReport) return // already running or showing its report
  try {
    const runner = await import('./benchmarkRun')
    await runner.startBenchmark(options)
  } catch (error) {
    if (options.diagnosis) {
      useGame.getState().setToast(getStrings().benchmark.unavailable)
      if (options.resume) releaseDiagnosis(options.resume)
      return
    }
    const reason = error instanceof Error ? error.message : String(error)
    const startedAt = new Date()
    const short = options.short ?? benchShortMode(location.search)
    const context = getRenderContext()
    const { backend, adapter } = context ? describeBackend(context.gl) : { backend: 'unknown', adapter: 'unknown' }
    const { deviceLost } = gpuHealthSnapshot()
    const invalidReason = benchInvalidReason({ deviceLost }) ?? reason
    ui.setBenchReport({
      aborted: true,
      invalidReason,
      filename: benchFilename(backend, startedAt),
      json: benchReportJson({
        kind: 'render-benchmark', app: BENCH_APP, short, seed: BENCH_SEED, day: BENCH_DAY, dt: BENCH_DT,
        frames: benchFrameCounts(short), captureMode: benchCaptureMode(location.search),
        env: {
          backend, adapter, userAgent: navigator.userAgent,
          viewport: { width: window.innerWidth, height: window.innerHeight }, devicePixelRatio: window.devicePixelRatio,
          build: import.meta.env.MODE, commit: import.meta.env.VITE_BUILD_COMMIT ?? 'unknown', startedAt: startedAt.toISOString(),
        },
        headline: 'cpu', gpuTiming: { available: false, reason }, rows: [], lowProfile: null, durationMs: 0,
        aborted: true, invalidReason,
        issues: [{ status: 'aborted', reason, config: null, phase: null, stage: 'setup',
          warmupPass: false, lastGoodFrameMs: null, deviceLost }],
      }),
    })
  }
}

/** Whether the page was opened with the benchmark's own URL parameter — the
 *  entry point no keyboard, focus rule or extension can intercept, and the
 *  easiest thing to hand a remote tester as a link. `?bench=short` shortens the
 *  sampling the way the automated check does. */
export function benchmarkFromUrl(search: string): { start: boolean; short: boolean } {
  const value = new URLSearchParams(search).get('bench')
  if (value === null) return { start: false, short: false }
  return { start: value !== '0' && value !== 'false', short: value === 'short' }
}

/** Open the latest checkpoint without starting another run. */
export async function openDiagnosisCheckpoint(search: string): Promise<boolean> {
  if (new URLSearchParams(search).get('lowDiagnosis') !== 'report') return false
  const ui = useUi.getState()
  if (ui.benchProgress || ui.benchReport) return true
  try {
    const snapshot = await loadDiagnosis()
    if (snapshot?.report) {
      publishDiagnosisFile(snapshot.checkpoint, snapshot.report, true)
      return true
    }
    const file = readDiagnosisCheckpoint(window.localStorage)
    if (file) ui.setBenchReport(file)
    else useGame.getState().setToast(getStrings().benchmark.diagnosisNoCheckpoint)
  } catch {
    useGame.getState().setToast(getStrings().benchmark.diagnosisNoCheckpoint)
  }
  return true
}

export function resumeBenchmarkDiagnosis(unmounted: () => boolean): Promise<boolean> {
  return resumeDiagnosis(unmounted, (resume) => startBenchmarkSafely({ diagnosis: true, resume }))
}

/** The player chose to resume a run that an ordinary start left alone. */
export async function resumeInterruptedDiagnosis(shown: DiagnosisCheckpoint, unmounted: () => boolean): Promise<void> {
  const checkpoint = await stillInterrupted(shown)
  if (!checkpoint) return
  adoptDiagnosis(checkpoint)
  const ctx = getRenderContext()
  if (ctx && !isDeviceLost() && describeBackend(ctx.gl).backend === checkpoint.metrics.env.backend) {
    await resumeBenchmarkDiagnosis(unmounted)
    // The run belongs to another backend, so the canvas restarts on that one.
  } else remountForDiagnosis()
}
