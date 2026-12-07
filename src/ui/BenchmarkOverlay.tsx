// In-game render benchmark (design.md §21.1; started from the debug menu's
// button or F8): the modal progress overlay while the sweep runs, and the
// result panel with the download/copy controls once it is done. All text comes
// from the language files (§17), bar an unknown phase id shown raw.
//
// The heavy runner (src/systems/benchmarkRun.ts) is imported lazily by
// startBenchmarkSafely; this overlay only reads the progress/report the runner
// publishes into the UI store, so while no benchmark runs it costs no more than
// its two store subscriptions.

import { useGame } from '../state/store'
import { useUi } from '../state/ui'
import { formatDominance, formatDuration, type BenchHeadline, type BenchLowProfile, type BenchPhaseName } from '../systems/benchmark'
import { getStrings, useStrings } from '../i18n'
import type { Strings } from '../i18n/types'

function phaseLabel(t: Strings, phase: string): string {
  const map: Record<BenchPhaseName, string> = {
    'savanna-standing': t.benchmark.phases.savannaStanding,
    'desert-standing': t.benchmark.phases.desertStanding,
    'savanna-driving': t.benchmark.phases.savannaDriving,
    'settlement-standing': t.benchmark.phases.settlementStanding,
  }
  return map[phase as BenchPhaseName] ?? phase
}

/** The digest the report file carries as its first key — shown for a glance
 *  check before the file is sent on, together with the series to read. */
function reportDigest(json: string): {
  summary: string
  headline: BenchHeadline | null
  gpuReason: string
  lowProfile: BenchLowProfile | null
} {
  try {
    const parsed = JSON.parse(json) as {
      summary?: string[]
      headline?: BenchHeadline
      gpuTiming?: { reason?: string }
      lowProfile?: BenchLowProfile | null
    }
    return {
      summary: (parsed.summary ?? []).join('\n'),
      headline: parsed.headline ?? null,
      gpuReason: parsed.gpuTiming?.reason ?? '',
      lowProfile: parsed.lowProfile ?? null,
    }
  } catch {
    return { summary: '', headline: null, gpuReason: '', lowProfile: null }
  }
}

export function BenchmarkOverlay() {
  const t = useStrings()
  const progress = useUi((s) => s.benchProgress)
  const report = useUi((s) => s.benchReport)

  if (report) {
    const digest = reportDigest(report.json)
    // Which of the three measured series actually answers the question — said
    // outright, so nobody reads a vsync-capped wall clock as a verdict.
    const headlineNote =
      digest.headline === 'gpu'
        ? t.benchmark.headline.gpu
        : digest.headline === 'wall'
          ? t.benchmark.headline.wall
          : digest.headline === 'cpu'
            ? t.benchmark.headline.cpu(digest.gpuReason)
            : null
    const download = () => {
      const blob = new Blob([report.json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = report.filename
      a.click()
      URL.revokeObjectURL(url)
    }
    const copy = () => {
      void navigator.clipboard
        ?.writeText(report.json)
        .then(() => useGame.getState().setToast(getStrings().benchmark.copied))
        .catch(() => {
          // Clipboard unavailable (permissions) — the download still delivers it.
        })
    }
    return (
      <div className="dialog-backdrop bench-backdrop">
        <div className="dialog bench-report">
          <h3>{report.diagnosis
            ? report.recovered ? t.benchmark.diagnosisCheckpoint : t.benchmark.diagnosisResult
            : t.benchmark.doneTitle}</h3>
          {report.invalidReason ? (
            <p className="bench-aborted bench-invalid">{t.benchmark.invalidNote(report.invalidReason)}</p>
          ) : (
            report.aborted && <p className="bench-aborted">{t.benchmark.abortedNote}</p>
          )}
          {headlineNote && !report.invalidReason && <p className="bench-headline">{headlineNote}</p>}
          {digest.lowProfile && digest.lowProfile.dominant.length > 0 && (
            <div className="bench-low-profile">
              <p className="bench-low-title">{t.benchmark.lowProfile.title}</p>
              <p className="bench-low-dominant">
                {t.benchmark.lowProfile.dominatedBy(formatDominance(digest.lowProfile.dominant))}
              </p>
            </div>
          )}
          <pre className="bench-summary">{digest.summary}</pre>
          <div className="actions">
            <button className="hud-button bench-download" onClick={download}>
              {t.benchmark.download}
            </button>
            <button className="hud-button bench-copy" onClick={copy}>
              {t.benchmark.copy}
            </button>
            <button className="hud-button bench-close" onClick={() => useUi.getState().setBenchReport(null)}>
              {t.benchmark.close}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!progress) return null
  const pct = progress.framesTotal > 0 ? Math.round((progress.framesDone / progress.framesTotal) * 100) : 0
  return (
    <div className="dialog-backdrop bench-backdrop">
      <div className="dialog bench-progress">
        <h3>{progress.diagnosis ? t.benchmark.diagnosisTitle : t.benchmark.title}</h3>
        <p className="bench-config">
          {progress.config === null
            ? t.benchmark.warmup
            : (progress.diagnosis ? t.benchmark.diagnosisProbe : t.benchmark.config)(
              progress.config, progress.configIndex, progress.configCount,
            )}
        </p>
        <p className="bench-phase">{t.benchmark.phase(phaseLabel(t, progress.phase))}</p>
        <div className="bench-bar">
          <div className="bench-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="bench-remaining">{t.benchmark.remaining(formatDuration(progress.remainingMs))}</p>
        <p className="bench-abort-hint">{t.benchmark.abortHint}</p>
      </div>
    </div>
  )
}
