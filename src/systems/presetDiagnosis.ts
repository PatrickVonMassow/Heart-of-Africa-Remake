import { QUALITY_PRESETS } from '../config/quality'
import { BENCH_PHASES, benchFilename, benchRemainingMs, type BenchPhase, type BenchReport, type BenchRow } from './benchmark'

import type { DiagnosisLoaf } from './diagnosisHitches'
import { diagnosisPhaseResults } from './diagnosisResults'
import type { DiagnosisRecovery } from './diagnosisRecovery'

export const LOW_DIAGNOSIS_CHECKPOINT = 'hoa:low-diagnosis:latest'
export const DIAGNOSIS_GAP_MS = 500
export const DIAGNOSIS_BASELINE = 'low-baseline'

export type DiagnosisGroup = 'terrain' | 'dressing' | 'sea' | 'sky' | 'landmarks' | 'natural-sites' | 'rivers' | 'figures' | 'buildings'

export const SEA_LEVERS = ['sea-fog-extent', 'sea-swell-off', 'sea-ripple-off', 'sea-foam-noise-off',
  'sea-worley-off', 'sea-bathymetry-constant', 'water-octaves-1', 'sea-segments-60'] as const
export const TERRAIN_LEVERS = ['terrain-biplanar-off', 'terrain-detail-normals-off', 'terrain-splat-two',
  'terrain-season-off', 'terrain-front-side', 'terrain-lambert'] as const
export const SKY_LEVERS = ['sky-last', 'sky-clouds-off', 'sky-wash-off', 'sky-segments-16x10'] as const
export type DiagnosisLever = typeof SEA_LEVERS[number] | typeof TERRAIN_LEVERS[number] |
  typeof SKY_LEVERS[number] | 'river-detail-off' | 'fog-haze-off' | 'lighting-reduced' | 'canvas-post-off'

export interface DiagnosisProbe {
  name: string
  levers?: readonly DiagnosisLever[]
  verify?: 'sea-after-opaque' | 'terrain-front-to-back'
  kind?: 'baseline' | 'single' | 'ladder'
  pass?: number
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

/** Levers that only rewrite the detailed terrain graph: with Low's simple
 *  Lambert travel terrain they swap nothing and would sample baseline noise. */
const DETAILED_TERRAIN_LEVERS: ReadonlySet<string> = new Set(['terrain-biplanar-off', 'terrain-detail-normals-off',
  'terrain-splat-two', 'terrain-season-off', 'terrain-lambert'])

/** Levers that only rewrite the detailed sea graph (water.ts variant); the
 *  Low simple sea registers no variant, so they would sample baseline noise. */
const DETAILED_SEA_LEVERS: ReadonlySet<string> = new Set(['sea-swell-off', 'sea-ripple-off', 'sea-foam-noise-off',
  'sea-worley-off', 'sea-bathymetry-constant'])

export function lowSimpleMaterialNoOp(lever: string): boolean {
  return (QUALITY_PRESETS.low.simpleTerrain === true && DETAILED_TERRAIN_LEVERS.has(lever)) ||
    (QUALITY_PRESETS.low.simpleSea === true && DETAILED_SEA_LEVERS.has(lever))
}

export function diagnosisProbes(phase: BenchPhase): DiagnosisProbe[] {
  return [
    { name: DIAGNOSIS_BASELINE, kind: 'baseline' },
    ...(phase.placeId ? cairoGroups : travelGroups).map((hide) => ({ name: `hide-${hide}`, hide })),
    { name: 'flat-terrain', flat: 'terrain' },
    ...(phase.placeId ? [] : [{ name: 'flat-sea', flat: 'sea' as const }]),
    // A probe at Low's own dpr cap would sample the baseline under a lever name.
    ...[0.7, 0.6, 0.5, 0.45, 0.4].filter((pixelRatio) => pixelRatio !== QUALITY_PRESETS.low.dprCap)
      .map((pixelRatio) => ({ name: `dpr-${pixelRatio}`, pixelRatio })),
    ...([
      ...SKY_LEVERS,
      ...(phase.placeId ? ['terrain-front-side', 'terrain-lambert', 'water-octaves-1', 'river-detail-off'] as const : ([...TERRAIN_LEVERS, ...SEA_LEVERS, 'river-detail-off'] as const)
        .filter((lever) => !lowSimpleMaterialNoOp(lever))),
      'fog-haze-off', 'lighting-reduced', 'canvas-post-off',
    ] as const).map((lever) => makeLeverProbe(lever, [lever])),
    { name: 'terrain-front-to-back', verify: 'terrain-front-to-back' },
    ...(phase.placeId ? [] : [{ name: 'sea-after-opaque', verify: 'sea-after-opaque' as const }]),
    { name: 'empty-scene', empty: true },
    { name: 'dpr-0.6-fog-canvas', pixelRatio: 0.6, fogOff: true, canvasPostOff: true },
    { name: 'dpr-0.5-flat-terrain-lighting', pixelRatio: 0.5, flat: 'terrain', reducedLighting: true },
  ]
}

export function makeLeverProbe(name: string, levers: readonly DiagnosisLever[], pixelRatio?: number): DiagnosisProbe {
  return {
    name, levers, pixelRatio,
    fogOff: levers.includes('fog-haze-off'),
    reducedLighting: levers.includes('lighting-reduced'),
    canvasPostOff: levers.includes('canvas-post-off'),
  }
}

export function diagnosisPhasePlan(phase: BenchPhase): DiagnosisProbe[] {
  const [baseline, ...probes] = diagnosisProbes(phase)
  const controls = probes.filter(({ name }) => name === 'dpr-0.6-fog-canvas' || name === 'dpr-0.5-flat-terrain-lighting')
  const single = probes.filter((probe) => !controls.includes(probe))
  return [
    { ...baseline, pass: 1 },
    ...single.map((probe) => ({ ...probe, kind: 'single' as const, pass: 1 })),
    { name: 'low-baseline-middle', kind: 'baseline', pass: 1 },
    ...single.map((probe) => ({ ...probe, kind: 'single' as const, pass: 2 })),
    ...controls.map((probe) => ({ ...probe, pass: 1 })),
  ]
}

export function diagnosisEndBaseline(): DiagnosisProbe {
  return { name: 'low-baseline-end', kind: 'baseline', pass: 1 }
}

export function diagnosisFrameCounts(short: boolean): BenchReport['frames'] {
  return short ? { settle: 2, sample: 4 } : { settle: 7, sample: 60 }
}

export function diagnosisProgress(
  short: boolean, recovery: DiagnosisRecovery, activeMs: number, probeFrames = 0,
) {
  const { settle, sample } = diagnosisFrameCounts(short)
  const framesPerProbe = settle + sample
  const attempts = new Set<string>()
  const retries = new Set<string>()
  for (const attempt of recovery.attempts) {
    const { phase, probe, pass, retry, status } = attempt
    const key = `${phase}/${probe}/${pass}`
    if (status !== 'page-died') attempts.add(`${key}/${retry}`)
    if (retry || status === 'errored' || status === 'stalled' || status === 'device-loss') retries.add(key)
    if (!retry && (status === 'measured' || status === 'skipped')) retries.delete(key)
  }
  const configCount = BENCH_PHASES.reduce((total, phase) => total + diagnosisPhasePlan(phase).length + 1 +
    (recovery.ladder[phase.name]?.length ?? 3 * diagnosisProbes(phase).filter((probe) => probe.levers).length),
  retries.size)
  const framesTotal = configCount * framesPerProbe
  const framesDone = Math.min(framesTotal, attempts.size * framesPerProbe + probeFrames)
  // Seed the estimate from the observed route until this run has a completed probe.
  const remainingMs = attempts.size === 0 || activeMs <= 0
    ? Math.round((framesTotal - framesDone) / framesPerProbe * (short ? 1000 : 18_000))
    : benchRemainingMs(framesDone, framesTotal, activeMs)
  return { framesDone, framesTotal, configIndex: attempts.size, configCount, remainingMs }
}

export type DiagnosisStage = 'setup' | 'readiness' | 'settle' | 'sample' | 'pipeline-compile' | 'gpu-readback' | 'restore'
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
  cpuMs?: number | null
  gpuMs?: number | null
  heapBytes?: number | null
  loaf?: DiagnosisLoaf[] | null
  loafScriptsOmitted?: boolean
  resized?: boolean
  compiled?: boolean
  attribution?: { cause: 'cpu' | 'gpu' | 'presentation' | 'indeterminate'; reason: string }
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
  const ranking = recovery ? undefined : rankDiagnosisRows(metrics.rows)
  const phases = recovery ? diagnosisPhaseResults(metrics.rows, recovery) : undefined
  const e = metrics.env
  const gapCount = recovery?.gapCount ?? gaps.length
  const summary = [
    `${metrics.app} — low-preset diagnosis — ${status.toUpperCase()}${metrics.short ? ' (short mode)' : ''}`,
    `${e.startedAt} · ${e.backend} · ${e.viewport.width}x${e.viewport.height} @dpr ${e.devicePixelRatio} · build ${e.build} ${e.commit}`,
    `${metrics.frames.sample} sampled frames per probe · ${gapCount} frame gaps above ${DIAGNOSIS_GAP_MS} ms (${gaps.length} detailed)`,
  ]
  if (abort) summary.push(`Stopped at ${abort.phase} / ${abort.probe} / ${abort.stage} (${abort.reason}): ${abort.detail}`)
  if (!metrics.gpuTiming.available) summary.push(`GPU timings unavailable: ${metrics.gpuTiming.reason}`)
  if (recovery?.finishReason) summary.push(recovery.finishReason)
  if (phases) for (const phase of phases) {
    const best = phase.recommended
    const target = best?.qualifies ? 'target met' : 'best measured'
    summary.push(best
      ? `${phase.phase} · ${target} · ${best.levers.join(', ') || (best.pixelRatio === null ? 'low baseline' : 'DPR only')}${best.pixelRatio !== null ? ` · DPR ${best.pixelRatio}` : ''} · ${best.fps?.toFixed(1)} fps · ${((best.below20 ?? 0) * 100).toFixed(1)}% below 20 fps`
      : `${phase.phase} · no GPU-ranked stack measured`)
  }
  for (const { phase, baselineFps, probes } of ranking ?? []) {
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
    plan: BENCH_PHASES.map((phase) => ({
      phase: phase.name, place: phase.placeId ?? null,
      probes: recovery
        ? [...diagnosisPhasePlan(phase), ...(recovery.ladder[phase.name] ?? []), diagnosisEndBaseline()]
        : diagnosisProbes(phase),
    })),
    status,
    aborted: status === 'aborted',
    position,
    abort,
    frameGapThresholdMs: DIAGNOSIS_GAP_MS,
    gaps,
    gapCount,
    ranking,
    recovery: recovery && { ...recovery, gaps: undefined, gapCount: undefined },
    phases,
    ...(recovery?.storageFailures.length ? {
      resumeAvailability: 'Page-death resume was unavailable at each recorded storage failure',
    } : {}),
    openDecisions: [
      'Warm baselines provide the reference when available. Timed-out rows are retained and cannot establish that the target was reached.',
      'The gap cause is inferred from the dominant signal at half the measured interval. Presentation includes unaccounted scheduling time.',
      'The report keeps the 128 longest gaps and counts every gap. Script details are sampled from the first 32 gaps.',
      'Each independently planned pass is retried at phase end. A second device loss for the same lever skips all its pending passes.',
      'The two-layer travel splat folds rock into sand and forest into grass; the independent slope projection is still available.',
      'Sea extent uses a camera-centred square with half-width at the live fog far distance, rounded down to ten world units.',
      'Cairo keeps its original group scope. Travel-only sea and splat shader probes are omitted there. River probes cover the Cairo surface, foam and backdrop.',
      'Ladder order is frozen before phase-end retries so a reload cannot change the hardware recipe of an already measured stack.',
    ],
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
