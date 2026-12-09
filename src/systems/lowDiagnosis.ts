import { QUALITY_PRESETS } from '../config/quality'
import { BENCH_PHASES, benchFilename, type BenchPhase, type BenchReport, type BenchRow } from './benchmark'

import type { DiagnosisRecovery } from './diagnosisRecovery'

export const LOW_DIAGNOSIS_CHECKPOINT = 'hoa:low-diagnosis:latest'
export const DIAGNOSIS_GAP_MS = 500
export const DIAGNOSIS_BASELINE = 'low-baseline'

export type DiagnosisGroup = 'terrain' | 'dressing' | 'sea' | 'sky' | 'landmarks' | 'natural-sites' | 'rivers' | 'figures' | 'buildings'

export interface DiagnosisProbe {
  name: string
  hide?: DiagnosisGroup
  flat?: 'terrain' | 'sea'
  pixelRatio?: number
  fogOff?: boolean
  reducedLighting?: boolean
  canvasPostOff?: boolean
  empty?: boolean
}

const travelGroups = ['terrain', 'dressing', 'sea', 'sky', 'landmarks', 'natural-sites', 'rivers', 'figures'] as const
const cairoGroups = ['terrain', 'dressing', 'sky', 'buildings', 'figures'] as const

export function diagnosisProbes(phase: BenchPhase): DiagnosisProbe[] {
  return [
    { name: DIAGNOSIS_BASELINE },
    ...(phase.placeId ? cairoGroups : travelGroups).map((hide) => ({ name: `hide-${hide}`, hide })),
    { name: 'flat-terrain', flat: 'terrain' },
    ...(phase.placeId ? [] : [{ name: 'flat-sea', flat: 'sea' as const }]),
    ...[0.6, 0.5, 0.4].map((pixelRatio) => ({ name: `dpr-${pixelRatio}`, pixelRatio })),
    { name: 'fog-haze-off', fogOff: true },
    { name: 'lighting-reduced', reducedLighting: true },
    { name: 'canvas-post-off', canvasPostOff: true },
    { name: 'empty-scene', empty: true },
    { name: 'dpr-0.6-fog-canvas', pixelRatio: 0.6, fogOff: true, canvasPostOff: true },
    { name: 'dpr-0.5-flat-terrain-lighting', pixelRatio: 0.5, flat: 'terrain', reducedLighting: true },
  ]
}

export function diagnosisFrameCounts(short: boolean): BenchReport['frames'] {
  return short ? { settle: 4, sample: 8 } : { settle: 7, sample: 60 }
}

export function diagnosisTotalFrames(short: boolean): number {
  const { settle, sample } = diagnosisFrameCounts(short)
  const probes = BENCH_PHASES.reduce((total, phase) => total + diagnosisProbes(phase).length, 0)
  return probes * (settle + sample)
}

export function diagnosisInitialEstimate(short: boolean): number {
  return Math.round(diagnosisTotalFrames(short) * 1000 / 6)
}

export type DiagnosisStage = 'setup' | 'readiness' | 'settle' | 'sample' | 'gpu-readback' | 'restore'
export interface DiagnosisPosition {
  phase: BenchPhase['name']
  probe: string
  stage: DiagnosisStage
}
export interface DiagnosisAbort extends DiagnosisPosition {
  reason: 'escape' | 'device-loss' | 'error'
  detail: string
}
export interface DiagnosisGap extends DiagnosisPosition {
  frame: number
  ms: number
}

export function recordDiagnosisGap(gaps: DiagnosisGap[], position: DiagnosisPosition, frame: number, ms: number): void {
  if (ms > DIAGNOSIS_GAP_MS && gaps.length < 400) gaps.push({ ...position, frame, ms })
}

export function diagnosisCadence(intervals: readonly number[]): NonNullable<BenchRow['cadence']> {
  return {
    above30Fps: intervals.filter((ms) => ms < 1000 / 30).length,
    below20Fps: intervals.filter((ms) => ms > 1000 / 20).length,
  }
}

export type DiagnosisMetrics = Pick<BenchReport,
  'app' | 'short' | 'seed' | 'day' | 'dt' | 'frames' | 'env' | 'gpuTiming' | 'gpuPassTiming' | 'rows' | 'durationMs'
>
type DiagnosisStatus = 'running' | 'completed' | 'aborted'

export function rankDiagnosisRows(rows: readonly BenchRow[]) {
  return BENCH_PHASES.map(({ name: phase }) => {
    const phaseRows = rows.filter((row) => row.phase === phase)
    const baseline = phaseRows.find((row) => row.config === DIAGNOSIS_BASELINE)
    const probes = baseline ? phaseRows.map((row) => ({
      probe: row.config,
      frameSavedMs: baseline.frame.median - row.frame.median,
      cpuSavedMs: baseline.cpu.median - row.cpu.median,
      gpuSavedMs: baseline.gpu && row.gpu ? baseline.gpu.median - row.gpu.median : null,
      resultingFps: row.frame.fps,
    })).sort((a, b) => b.frameSavedMs - a.frameSavedMs) : []
    return { phase, baselineFps: baseline?.frame.fps ?? null, probes }
  })
}

export function diagnosisReportJson(
  metrics: DiagnosisMetrics,
  status: DiagnosisStatus,
  position: DiagnosisPosition | null,
  gaps: readonly DiagnosisGap[],
  abort: DiagnosisAbort | null,
  recovery?: DiagnosisRecovery,
): string {
  const ranking = rankDiagnosisRows(metrics.rows)
  const e = metrics.env
  const summary = [
    `${metrics.app} — low-preset diagnosis — ${status.toUpperCase()}${metrics.short ? ' (short mode)' : ''}`,
    `${e.startedAt} · ${e.backend} · ${e.viewport.width}x${e.viewport.height} @dpr ${e.devicePixelRatio} · build ${e.build} ${e.commit}`,
    `${metrics.frames.sample} sampled frames per probe · ${gaps.length} frame gaps above ${DIAGNOSIS_GAP_MS} ms`,
  ]
  if (abort) summary.push(`Stopped at ${abort.phase} / ${abort.probe} / ${abort.stage} (${abort.reason}): ${abort.detail}`)
  if (!metrics.gpuTiming.available) summary.push(`GPU timings unavailable: ${metrics.gpuTiming.reason}`)
  for (const { phase, baselineFps, probes } of ranking) {
    if (baselineFps === null) continue
    summary.push('', `${phase} · low baseline ${baselineFps.toFixed(1)} fps`,
      'Probe → frame ms saved / resulting FPS / CPU ms saved / GPU ms saved')
    for (const probe of probes) {
      summary.push(`${probe.probe} → ${probe.frameSavedMs.toFixed(2)} / ${probe.resultingFps.toFixed(1)} / ${probe.cpuSavedMs.toFixed(2)} / ${probe.gpuSavedMs?.toFixed(2) ?? '—'}`)
    }
  }
  return JSON.stringify({
    summary,
    ...metrics,
    kind: 'low-preset-diagnosis',
    preset: 'low',
    presetValues: QUALITY_PRESETS.low,
    captureMode: 'timestamps-only',
    plan: BENCH_PHASES.map((phase) => ({ phase: phase.name, place: phase.placeId ?? null, probes: diagnosisProbes(phase) })),
    status,
    aborted: status === 'aborted',
    position,
    abort,
    frameGapThresholdMs: DIAGNOSIS_GAP_MS,
    gaps,
    ranking,
    recovery,
  }, null, 2)
}

/** A checkpoint is replaced only once a fresh snapshot is ready to persist. */
export function saveDiagnosisCheckpoint(storage: Pick<Storage, 'setItem'>, json: string): void {
  storage.setItem(LOW_DIAGNOSIS_CHECKPOINT, json)
}

export function diagnosisFilename(backend: string, date: Date): string {
  return benchFilename(backend, date).replace('hoa-bench-', 'hoa-low-diagnosis-')
}

export function readDiagnosisCheckpoint(storage: Pick<Storage, 'getItem'>) {
  const json = storage.getItem(LOW_DIAGNOSIS_CHECKPOINT)
  if (json === null) return null
  const report = JSON.parse(json) as {
    kind?: string
    status?: string
    env?: { backend?: string; startedAt?: string }
  } | null
  if (report?.kind !== 'low-preset-diagnosis' || typeof report.env?.backend !== 'string' ||
      typeof report.env.startedAt !== 'string') return null
  const date = new Date(report.env.startedAt)
  if (!Number.isFinite(date.getTime())) return null
  return {
    filename: diagnosisFilename(report.env.backend, date),
    json,
    diagnosis: true,
    recovered: true,
    aborted: report.status === 'aborted',
  }
}
