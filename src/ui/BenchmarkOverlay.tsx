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
import { useState } from 'react'
import { diagnosisMediaArchive, type DiagnosisMedia } from '../systems/diagnosisMedia'
import { downloadBenchmarkBlob, downloadBenchmarkFile } from '../systems/diagnosisStartup'
import { startBenchmarkSafely } from '../systems/startBenchmark'
import { DIAGNOSIS_PRESETS, diagnosisExpectedMs, type DiagnosisPreset } from '../systems/presetDiagnosis'
import { diagnosisAnalysisLines, type DiagnosisDigestSection } from '../systems/diagnosisDigest'
import type { Strings } from '../i18n/types'

function phaseLabel(t: Strings, phase: string): string {
  const map: Record<BenchPhaseName, string> = {
    'savanna-standing': t.benchmark.phases.savannaStanding,
    'desert-standing': t.benchmark.phases.desertStanding,
    'savanna-driving': t.benchmark.phases.savannaDriving,
    'settlement-standing': t.benchmark.phases.settlementStanding,
    'dense-herd': t.benchmark.phases.denseHerd,
    'streaming-traversal': t.benchmark.phases.streamingTraversal,
    'first-person-glare': t.benchmark.phases.firstPersonGlare,
    'heavy-rain': t.benchmark.phases.heavyRain,
    'night-campfire': t.benchmark.phases.nightCampfire,
    'grass-fire': t.benchmark.phases.grassFire,
    giza: t.benchmark.phases.giza,
    spring: t.benchmark.phases.spring,
    'settlement-walking': t.benchmark.phases.settlementWalking,
  }
  return map[phase as BenchPhaseName] ?? phase
}

/** The digest the report file carries as its first key — shown for a glance
 *  check before the file is sent on, together with the series to read. */
function reportDigest(json: string, t: Strings): {
  summary: string
  headline: BenchHeadline | null
  gpuReason: string
  lowProfile: BenchLowProfile | null
  media: string[]
} {
  try {
    const parsed = JSON.parse(json) as {
      summary?: string[]
      sections?: DiagnosisDigestSection[]
      headline?: BenchHeadline
      gpuTiming?: { reason?: string }
      lowProfile?: BenchLowProfile | null
      recovery?: { media?: DiagnosisMedia[] }
    }
    const summary = parsed.summary ?? []
    for (const { preset, analysis, analysisSummary } of [...parsed.sections ?? []].reverse()) {
      if (!analysisSummary) continue
      summary.splice(analysisSummary.start, analysisSummary.count, ...diagnosisAnalysisLines(analysis, preset,
        t.benchmark.diagnosisAnalysis, (phase) => phaseLabel(t, phase), t.benchmark.diagnosisPicker.presets[preset]))
    }
    return {
      summary: summary.join('\n'),
      headline: parsed.headline ?? null,
      gpuReason: parsed.gpuTiming?.reason ?? '',
      lowProfile: parsed.lowProfile ?? null,
      media: (parsed.recovery?.media ?? []).flatMap(({ file }) => file ? [file] : []),
    }
  } catch {
    return { summary: '', headline: null, gpuReason: '', lowProfile: null, media: [] }
  }
}

/** Shift+F8: one checkbox per preset; the checked ones run in one diagnosis.
 *  The current graphics level starts checked. */
function DiagnosisPicker() {
  const t = useStrings()
  const [checked, setChecked] = useState<ReadonlySet<DiagnosisPreset>>(
    () => new Set([useUi.getState().detailLevel]),
  )
  const toggle = (preset: DiagnosisPreset) => setChecked((before) => {
    const next = new Set(before)
    if (!next.delete(preset)) next.add(preset)
    return next
  })
  const close = () => useUi.getState().setDiagnosisPicker(false)
  const start = () => {
    close()
    void startBenchmarkSafely({ diagnosis: true, presets: DIAGNOSIS_PRESETS.filter((preset) => checked.has(preset)) })
  }
  return (
    <div className="dialog-backdrop bench-backdrop">
      <div className="dialog bench-picker">
        <h3>{t.benchmark.diagnosisPicker.title}</h3>
        <p className="flavor">{t.benchmark.diagnosisPicker.intro}</p>
        <p className="bench-expected">
          {t.benchmark.diagnosisExpected(formatDuration(diagnosisExpectedMs(DIAGNOSIS_PRESETS.filter((preset) => checked.has(preset)), false)))}
        </p>
        {DIAGNOSIS_PRESETS.map((preset) => (
          <label className="row bench-picker-preset" key={preset}>
            <input type="checkbox" name={preset} checked={checked.has(preset)} onChange={() => toggle(preset)} />
            <span>{t.benchmark.diagnosisPicker.presets[preset]}</span>
          </label>
        ))}
        <div className="actions">
          <button className="hud-button bench-picker-start" onClick={start} disabled={checked.size === 0}>
            {t.benchmark.diagnosisPicker.start}
          </button>
          <button className="hud-button bench-picker-cancel" onClick={close}>
            {t.benchmark.diagnosisPicker.cancel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function BenchmarkOverlay() {
  const t = useStrings()
  const progress = useUi((s) => s.benchProgress)
  const report = useUi((s) => s.benchReport)
  const picker = useUi((s) => s.diagnosisPicker)
  const [exportingMedia, setExportingMedia] = useState(false)

  if (report) {
    const digest = reportDigest(report.json, t)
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
    const download = () => downloadBenchmarkFile(report.filename, report.json)
    const downloadMedia = async () => {
      setExportingMedia(true)
      try {
        const archive = await diagnosisMediaArchive(digest.media)
        downloadBenchmarkBlob(report.filename.replace(/\.json$/, '-media.zip'), archive)
      } catch {
        useGame.getState().setToast(getStrings().benchmark.diagnosisMediaFailed)
      } finally {
        setExportingMedia(false)
      }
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
            {digest.media.length > 0 && (
              <button className="hud-button bench-media" onClick={() => void downloadMedia()} disabled={exportingMedia}>
                {t.benchmark.diagnosisMedia}
              </button>
            )}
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

  if (!progress) return picker ? <DiagnosisPicker /> : null
  const percent = progress.framesTotal > 0 ? progress.framesDone / progress.framesTotal * 100 : 0
  const pct = progress.diagnosis ? Math.floor(percent) : Math.round(percent)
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
        {progress.diagnosis && progress.preset && (
          <p className="bench-preset">{t.benchmark.diagnosisPreset(t.benchmark.diagnosisPicker.presets[progress.preset])}</p>
        )}
        <p className="bench-phase">{t.benchmark.phase(phaseLabel(t, progress.phase))}</p>
        <div className="bench-bar">
          <div className="bench-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        {progress.diagnosis && progress.expectedMs !== undefined && (
          <p className="bench-expected">{t.benchmark.diagnosisExpected(formatDuration(progress.expectedMs))}</p>
        )}
        <p className="bench-remaining">{t.benchmark.remaining(formatDuration(progress.remainingMs))}</p>
        <p className="bench-abort-hint">{t.benchmark.abortHint}</p>
      </div>
    </div>
  )
}
