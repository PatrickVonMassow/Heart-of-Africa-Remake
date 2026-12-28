import { DIAGNOSIS_ANALYSIS, DIAGNOSIS_FPS_LEVELS, DIAGNOSIS_FPS_TARGETS } from '../config/balance'
import { hashSeed, interleave, seededShuffle } from './diagnosisDesign'
import { diagnosisRoutePlan, diagnosisRunRoutes, isTriggerRoute, type DiagnosisRoute } from './diagnosisRoutes'
import { diagnosisAnalysisSection } from './diagnosisAnalysis'
import { diagnosisAnalysisLines } from './diagnosisDigest'
import { en } from '../i18n/en'
import { QUALITY_PRESETS, type DetailLevel, type QualityPreset } from '../config/quality'
import { BENCH_SETTLEMENT_PLACE, benchFilename, benchRemainingMs, frameStats, type BenchPhase, type BenchReport, type BenchRow } from './benchmark'
import { cairoLeverCoverage } from './diagnosisCairo'

import type { DiagnosisLoaf } from './diagnosisHitches'
import { diagnosisPhaseResults } from './diagnosisResults'
import { diagnosisBatchCoverage, diagnosisPassCoverage, diagnosisQualityCoverage, type DiagnosisCoverageStatus, type DiagnosisRenderOverrides } from './diagnosisCatalogue'
import type { DiagnosisRecovery } from './diagnosisRecovery'

/** The saved-report key keeps its historic name; the checkpoint version gates resume. */
export const DIAGNOSIS_REPORT_KEY = 'hoa:low-diagnosis:latest'
/** Every interval above the hitch line is a recorded and attributed gap (item B2). */
export const DIAGNOSIS_GAP_MS = DIAGNOSIS_ANALYSIS.hitchMs

export type DiagnosisPreset = DetailLevel
/** Run order of the selectable presets: the cheapest first. */
export const DIAGNOSIS_PRESETS = ['low', 'medium', 'high'] as const satisfies readonly DiagnosisPreset[]

export function diagnosisBaseline(preset: DiagnosisPreset, at?: 'middle' | 'end' | `i${number}` | 'drift' | 'detail'): string {
  return `${preset}-baseline${at ? `-${at}` : ''}`
}

export function isDiagnosisBaseline(name: string): boolean {
  return /^(low|medium|high)-baseline($|-)/.test(name)
}

/** Key of a phase's ladder inside one preset's section. */
export function diagnosisLadderKey(preset: DiagnosisPreset, phase: BenchPhase['name']): string {
  return `${preset}/${phase}`
}

/** The selected presets in run order, duplicates and unknown names dropped. */
export function diagnosisPresetOrder(selected: readonly string[]): DiagnosisPreset[] {
  return DIAGNOSIS_PRESETS.filter((preset) => selected.includes(preset))
}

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
  quality?: Partial<QualityPreset>
  render?: DiagnosisRenderOverrides
  visualOnly?: boolean
  clip?: boolean
  cpu?: boolean
  /** Follow-up stage: sample this many times the usual frames. */
  sampleFactor?: number
  /** Follow-up stage: per-system timing and per-frame detail switched on. */
  detail?: boolean
}

/** A probe left out of a preset's plan because it would sample that preset's
 *  baseline under a lever name. */
export interface DiagnosisOmission {
  probe: string
  reason: string
  status: Extract<DiagnosisCoverageStatus, 'no-op' | 'dependency-blocked'>
}

const travelGroups = ['terrain', 'dressing', 'sea', 'sky', 'landmarks', 'natural-sites', 'rivers', 'figures'] as const
const cairoGroups = ['terrain', 'dressing', 'sky', 'buildings', 'figures'] as const
const DPR_PROBES = [0.9, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4] as const
const LADDER_RATIOS = [undefined, 0.6, 0.5] as const

/** Levers that only rewrite the detailed terrain graph: with a simple Lambert
 *  travel terrain they swap nothing and would sample baseline noise. */
const DETAILED_TERRAIN_LEVERS: ReadonlySet<string> = new Set(['terrain-biplanar-off', 'terrain-detail-normals-off',
  'terrain-splat-two', 'terrain-season-off', 'terrain-lambert'])

/** Levers that only rewrite the detailed sea graph (water.ts variant); the
 *  simple sea registers no variant, so they would sample baseline noise. */
const DETAILED_SEA_LEVERS: ReadonlySet<string> = new Set(['sea-swell-off', 'sea-ripple-off', 'sea-foam-noise-off',
  'sea-worley-off', 'sea-bathymetry-constant'])

export function simpleMaterialNoOp(preset: DiagnosisPreset, lever: string): boolean {
  return (QUALITY_PRESETS[preset].simpleTerrain && DETAILED_TERRAIN_LEVERS.has(lever)) ||
    (QUALITY_PRESETS[preset].simpleSea && DETAILED_SEA_LEVERS.has(lever))
}

function catalogueProbes(phase: BenchPhase, preset: DiagnosisPreset): DiagnosisProbe[] {
  return [...diagnosisQualityCoverage(preset), ...diagnosisPassCoverage(preset), ...diagnosisBatchCoverage].flatMap((entry): DiagnosisProbe[] => {
    if (entry.scene !== phase.name || (entry.status !== 'measured' && entry.status !== 'visual-only') || entry.probe === 'dprCap') return []
    return [{ name: entry.probe, quality: entry.quality, render: entry.render, clip: entry.clip, cpu: entry.cpu, visualOnly: entry.status === 'visual-only' || undefined }]
  })
}

/** The probes one preset measures in one phase, and the ones it omits as no-ops. */
export function diagnosisProbeCoverage(phase: BenchPhase, preset: DiagnosisPreset) {
  const full = fullProbeCoverage(phase, preset)
  const { thinned } = phase as Partial<DiagnosisRoute>
  if (!thinned) return full
  const later = thinned.presets.slice(thinned.presets.indexOf(preset) + 1)
  const elsewhere = new Set([
    ...later.flatMap((other) => fullProbeCoverage(phase, other).probes),
    ...thinned.earlier.flatMap((route) => fullProbeCoverage(route, preset).probes),
  ].map(({ name }) => name))
  return { ...full, probes: full.probes.filter((probe) => probe.kind === 'baseline' || !elsewhere.has(probe.name)) }
}

function fullProbeCoverage(phase: BenchPhase, preset: DiagnosisPreset) {
  const omitted: DiagnosisOmission[] = []
  if (phase.placeId === BENCH_SETTLEMENT_PLACE && phase.drive) {
    // The Cairo walk screens the Cairo levers and the settlement catalogue levers (item B3).
    const cairo = cairoLeverCoverage(preset)
    return { omitted: cairo.omitted, probes: [{ name: diagnosisBaseline(preset), kind: 'baseline' as const },
      ...catalogueProbes({ ...phase, name: 'settlement-standing' }, preset), ...cairo.probes] }
  }
  if (isTriggerRoute(phase)) {
    // A trigger route screens only the catalogue levers whose active scene it is.
    return { omitted, probes: [{ name: diagnosisBaseline(preset), kind: 'baseline' as const },
      ...catalogueProbes(phase, preset)] }
  }
  const { dprCap } = QUALITY_PRESETS[preset]
  const dpr = DPR_PROBES.filter((pixelRatio) => {
    if (pixelRatio < (dprCap ?? 1)) return true
    omitted.push({ probe: `dpr-${pixelRatio}`, status: 'no-op', reason: `At or above the ${preset} DPR cap` })
    return false
  })
  const travelLevers = ([...TERRAIN_LEVERS, ...SEA_LEVERS, 'river-detail-off'] as const).filter((lever) => {
    if (lever === 'sea-segments-60' && QUALITY_PRESETS[preset].simpleSea) {
      omitted.push({ probe: lever, status: 'no-op', reason: 'Simple sea already uses a single quad' })
      return false
    }
    if (!simpleMaterialNoOp(preset, lever)) return true
    omitted.push({ probe: lever, status: 'dependency-blocked', reason: `The ${preset} simple material has no detailed graph` })
    return false
  })
  const probes: DiagnosisProbe[] = [
    { name: diagnosisBaseline(preset), kind: 'baseline' },
    ...(phase.placeId ? cairoGroups : travelGroups).map((hide) => ({ name: `hide-${hide}`, hide })),
    { name: 'flat-terrain', flat: 'terrain' },
    ...(phase.placeId ? [] : [{ name: 'flat-sea', flat: 'sea' as const }]),
    ...dpr.map((pixelRatio) => ({ name: `dpr-${pixelRatio}`, pixelRatio })),
    ...catalogueProbes(phase, preset),
    ...([
      ...SKY_LEVERS,
      ...(phase.placeId ? ['terrain-front-side', 'terrain-lambert', 'water-octaves-1', 'river-detail-off'] as const : travelLevers),
      'fog-haze-off', 'lighting-reduced', 'canvas-post-off',
    ] as const).map((lever) => makeLeverProbe(lever, [lever])),
    { name: 'terrain-front-to-back', verify: 'terrain-front-to-back' },
    ...(phase.placeId ? [] : [{ name: 'sea-after-opaque', verify: 'sea-after-opaque' as const }]),
    { name: 'empty-scene', empty: true },
    { name: 'dpr-0.6-fog-canvas', pixelRatio: Math.min(0.6, dprCap ?? 1), fogOff: true, canvasPostOff: true },
    { name: 'dpr-0.5-flat-terrain-lighting', pixelRatio: Math.min(0.5, dprCap ?? 1), flat: 'terrain', reducedLighting: true },
  ]
  if (!phase.placeId) return { probes, omitted }
  const cairo = cairoLeverCoverage(preset)
  return {
    probes: [...probes, ...cairo.probes.filter((probe) => !probes.some(({ name }) => name === probe.name))],
    omitted: [...omitted.filter(({ probe }) => probe.startsWith('dpr-')), ...cairo.omitted],
  }
}

export function diagnosisProbes(phase: BenchPhase, preset: DiagnosisPreset): DiagnosisProbe[] {
  return diagnosisProbeCoverage(phase, preset).probes
}

/** Ladder pixel ratios for a preset: a ratio at its own dpr cap repeats the stack. */
export function diagnosisLadderRatios(preset: DiagnosisPreset): Array<number | undefined> {
  return LADDER_RATIOS.filter((ratio) => ratio === undefined || ratio < (QUALITY_PRESETS[preset].dprCap ?? 1))
}

export function makeLeverProbe(name: string, levers: readonly DiagnosisLever[], pixelRatio?: number): DiagnosisProbe {
  return {
    name, levers, pixelRatio,
    fogOff: levers.includes('fog-haze-off'),
    reducedLighting: levers.includes('lighting-reduced'),
    canvasPostOff: levers.includes('canvas-post-off'),
  }
}

export function diagnosisPhasePlan(phase: BenchPhase, preset: DiagnosisPreset): DiagnosisProbe[] {
  const [baseline, ...probes] = diagnosisProbes(phase, preset)
  const controls = probes.filter(({ name }) => name === 'dpr-0.6-fog-canvas' || name === 'dpr-0.5-flat-terrain-lighting')
  const single = probes.filter((probe) => !controls.includes(probe) && !probe.visualOnly)
  const visual = probes.filter((probe) => probe.visualOnly)
  // Screening order is shuffled per preset, phase and pass with a fixed seed,
  // and interleaved baselines bracket drift (Sol A7, A8).
  let interleaved = 0
  const pass = (n: 1 | 2) => interleave(
    seededShuffle(single, hashSeed(preset, phase.name, n)).map((probe) => ({ ...probe, kind: 'single' as const, pass: n })),
    DIAGNOSIS_ANALYSIS.baselineEvery,
    (): DiagnosisProbe => ({ name: diagnosisBaseline(preset, `i${++interleaved}`), kind: 'baseline', pass: 1 }))
  return [
    { ...baseline, pass: 1 },
    ...pass(1),
    { name: diagnosisBaseline(preset, 'middle'), kind: 'baseline', pass: 1 },
    ...pass(2),
    ...controls.map((probe) => ({ ...probe, pass: 1 })),
    ...visual.map((probe) => ({ ...probe, pass: 1 })),
  ]
}

export function diagnosisEndBaseline(preset: DiagnosisPreset): DiagnosisProbe {
  return { name: diagnosisBaseline(preset, 'end'), kind: 'baseline', pass: 1 }
}

/** The WebGL 2 renderer releases one newly linked draw per animation frame.
 * Split batches must finish that queue before either arm can be timed. */
export function diagnosisReadinessFrames(frames: number, webgl: boolean, probe: DiagnosisProbe): number {
  return webgl && probe.render?.splitBatches ? frames * 4 : frames
}

export function diagnosisFrameCounts(short: boolean): BenchReport['frames'] {
  return short ? { settle: 2, sample: 4 } : { settle: 7, sample: 60 }
}

export function diagnosisProgress(
  short: boolean, recovery: DiagnosisRecovery, activeMs: number, probeFrames = 0,
) {
  const { settle, sample } = diagnosisFrameCounts(short)
  const framesPerProbe = settle + sample
  const followUpFrames = new Map<string, number>()
  for (const preset of recovery.presets) {
    for (const { route, probe } of recovery.followUps?.[preset]?.planned ?? []) {
      followUpFrames.set(`${preset}/${route}/${probe.name}/${probe.pass ?? 3}`, settle + sample * (probe.sampleFactor ?? 1))
    }
  }
  const attempts = new Map<string, number>()
  const retries = new Set<string>()
  for (const attempt of recovery.attempts) {
    const { preset, phase, probe, pass, retry, status } = attempt
    const key = `${preset}/${phase}/${probe}/${pass}`
    if (status !== 'page-died') attempts.set(`${key}/${retry}`, followUpFrames.get(key) ?? framesPerProbe)
    if (retry || status === 'errored' || status === 'stalled' || status === 'device-loss') retries.add(key)
    if (!retry && (status === 'measured' || status === 'skipped')) retries.delete(key)
  }
  const routes = diagnosisRunRoutes(recovery)
  const configCount = followUpFrames.size + recovery.presets.reduce((sum, preset) => sum + routes.reduce((total, phase) =>
    total + diagnosisPhasePlan(phase, preset).length + 1 +
    (recovery.ladder[diagnosisLadderKey(preset, phase.name)]?.length ??
      diagnosisLadderRatios(preset).length * diagnosisProbes(phase, preset).filter((probe) => probe.levers).length), 0),
  retries.size)
  const totalExtra = [...followUpFrames.values(), ...Array.from(retries, (key) => followUpFrames.get(key) ?? framesPerProbe)]
    .reduce((extra, frames) => extra + frames - framesPerProbe, 0)
  const framesTotal = configCount * framesPerProbe + totalExtra
  const framesDone = Math.min(framesTotal, [...attempts.values()].reduce((total, frames) => total + frames, probeFrames))
  // Seed the estimate from the observed route until this run has a completed probe.
  const remainingMs = attempts.size === 0 || activeMs <= 0
    ? Math.round((framesTotal - framesDone) / framesPerProbe * (short ? 1000 : 18_000))
    : benchRemainingMs(framesDone, framesTotal, activeMs)
  return { framesDone, framesTotal, configIndex: attempts.size, configCount, remainingMs }
}

/** Screening probes of one preset over a run's routes, ladders included. */
function screeningProbes(preset: DiagnosisPreset, routes: readonly BenchPhase[]): number {
  return routes.reduce((total, phase) => total + diagnosisPhasePlan(phase, preset).length + 1 +
    diagnosisLadderRatios(preset).length * diagnosisProbes(phase, preset).filter((probe) => probe.levers).length, 0)
}

/** The follow-up stage of a preset: its fixed budget, cut to what the run
 *  budget leaves after the active time so far (item B5). */
export function diagnosisFollowUpBudgetMs(short: boolean, presetIndex: number, activeMs: number): number {
  const mode = short ? 'short' : 'full'
  const left = DIAGNOSIS_ANALYSIS.runBudgetMs[mode] * (presetIndex + 1) - activeMs
  return Math.max(0, Math.min(DIAGNOSIS_ANALYSIS.followUp.budgetMs[mode], left))
}

/** The expected wall time of a run before it starts (item B5): every screening
 *  probe at the per-probe estimate plus the follow-ups the run budget leaves. */
export function diagnosisExpectedMs(presets: readonly DiagnosisPreset[], short: boolean): number {
  const mode = short ? 'short' : 'full'
  const routes = diagnosisRunRoutes({ routes: diagnosisRoutePlan(short).map(({ name }) => name), thinned: short, presets })
  return presets.reduce((total, preset) => {
    const screening = screeningProbes(preset, routes) * DIAGNOSIS_ANALYSIS.followUp.probeEstimateMs[mode]
    const followUps = Math.max(0, Math.min(DIAGNOSIS_ANALYSIS.followUp.budgetMs[mode], DIAGNOSIS_ANALYSIS.runBudgetMs[mode] - screening))
    return total + screening + followUps
  }, 0)
}

export type DiagnosisStage = 'setup' | 'readiness' | 'settle' | 'sample' | 'pipeline-compile' | 'gpu-readback' | 'capture' | 'restore'
export interface DiagnosisPosition {
  preset: DiagnosisPreset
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
  attribution?: { cause: 'cpu' | 'gpu' | 'pipeline-compile' | 'presentation' | 'indeterminate'; reason: string }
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

export type DiagnosisBudget = NonNullable<BenchRow['budget']>
type FpsCounts = Record<string, number>

const countLevels = (costs: readonly number[], levels: readonly number[], above: boolean): FpsCounts =>
  Object.fromEntries(levels.map((fps) => [String(fps),
    costs.filter((ms) => above ? ms < 1000 / fps : ms > 1000 / fps).length]))

/**
 * The per-frame cost a frame rate is judged on: the larger of the frame's CPU
 * and GPU time, independent of the display refresh cap. A frame without a
 * paired GPU time falls back to its wall-clock interval, and the basis says so.
 */
export function diagnosisBudget(
  cpuMs: readonly number[], gpuMs: readonly (number | null)[], wallMs: readonly number[],
): DiagnosisBudget {
  let paired = 0
  const costs = cpuMs.map((cpu, i) => {
    const gpu = gpuMs[i]
    if (gpu === null || gpu === undefined) return wallMs[i] ?? cpu
    paired++
    return Math.max(cpu, gpu)
  })
  return {
    basis: paired === costs.length && costs.length > 0 ? 'cpu-gpu' : paired === 0 ? 'wall' : 'mixed',
    gpuPaired: paired,
    cost: frameStats(costs),
    above: countLevels(costs, DIAGNOSIS_FPS_LEVELS.above, true),
    below: countLevels(costs, DIAGNOSIS_FPS_LEVELS.below, false),
    drops: countLevels(costs, DIAGNOSIS_FPS_LEVELS.drops, false),
  }
}

const fpsOf = (ms: number): number => ms > 0 ? 1000 / ms : 0
const pct = (share: number): string => `${(share * 100).toFixed(1)} %`

export interface DiagnosisTargetCheck {
  met: boolean
  n: number
  aboveShare: number
  belowShare: number
  dropsBelow10: number
  dropsBelow5: number
}

/** One preset's fps target over the frames of one scene's rows. */
export function diagnosisTargetCheck(
  preset: DiagnosisPreset, budgets: readonly DiagnosisBudget[],
): DiagnosisTargetCheck | null {
  const target = DIAGNOSIS_FPS_TARGETS[preset]
  const n = budgets.reduce((total, budget) => total + budget.cost.n, 0)
  if (n === 0) return null
  const count = (pick: (budget: DiagnosisBudget) => number | undefined) =>
    budgets.reduce((total, budget) => total + (pick(budget) ?? 0), 0)
  // Counts at the target's own levels, recomputed from the reported levels.
  const above = count((budget) => budget.above[String(target.aboveFps)])
  const below = count((budget) => budget.below[String(target.belowFps)])
  const dropsBelow10 = count((budget) => budget.drops['10'])
  const dropsBelow5 = count((budget) => budget.drops['5'])
  const aboveShare = above / n
  const belowShare = below / n
  const met = aboveShare >= target.minAboveShare && belowShare <= target.maxBelowShare &&
    (target.maxDropsBelow10 === null || dropsBelow10 <= target.maxDropsBelow10) &&
    (target.maxDropsBelow5 === null || dropsBelow5 <= target.maxDropsBelow5)
  return { met, n, aboveShare, belowShare, dropsBelow10, dropsBelow5 }
}

export function diagnosisTargetText(preset: DiagnosisPreset): string {
  const t = DIAGNOSIS_FPS_TARGETS[preset]
  const drops = [
    t.maxDropsBelow10 === null ? null : t.maxDropsBelow10 === 0 ? 'no drop below 10 fps'
      : `at most ${t.maxDropsBelow10} drop below 10 fps`,
    t.maxDropsBelow5 === null || t.maxDropsBelow10 === 0 ? null : 'none below 5 fps',
  ].filter(Boolean)
  return [`≥ ${pct(t.minAboveShare)} above ${t.aboveFps} fps`, `≤ ${pct(t.maxBelowShare)} below ${t.belowFps} fps`,
    ...drops].join(', ')
}

/** The fps line of one row or pooled reading: median, p95/p99 and the shares. */
export function diagnosisFpsLine(budget: DiagnosisBudget, wallFps: number | null): string {
  const n = budget.cost.n || 1
  const share = (counts: FpsCounts) => Object.entries(counts)
    .sort(([a], [b]) => Number(b) - Number(a)).map(([, value]) => pct(value / n))
  const levels = DIAGNOSIS_FPS_LEVELS.above.join(' / ')
  return [
    `${fpsOf(budget.cost.median).toFixed(1)} fps median (${budget.cost.median.toFixed(2)} ms)`,
    `p95 ${fpsOf(budget.cost.p95).toFixed(1)} fps`, `p99 ${fpsOf(budget.cost.p99).toFixed(1)} fps`,
    `${share(budget.above).join(' / ')} above ${levels} fps`,
    ...DIAGNOSIS_FPS_LEVELS.drops.map((fps) => `${budget.drops[String(fps)] ?? 0} drops below ${fps} fps`),
    `${budget.basis} cost`,
    ...(wallFps === null ? [] : [`wall clock ${wallFps.toFixed(1)} fps`]),
  ].join(' · ')
}

/** Pool several rows' budgets into one reading of the same scene. */
export function poolDiagnosisBudgets(budgets: readonly DiagnosisBudget[]): DiagnosisBudget | null {
  if (budgets.length === 0) return null
  if (budgets.length === 1) return budgets[0]
  const sum = (pick: (budget: DiagnosisBudget) => FpsCounts) => {
    const out: FpsCounts = {}
    for (const budget of budgets) for (const [key, value] of Object.entries(pick(budget))) out[key] = (out[key] ?? 0) + value
    return out
  }
  const median = (pick: (stats: DiagnosisBudget['cost']) => number) =>
    [...budgets.map((budget) => pick(budget.cost))].sort((a, b) => a - b)[Math.floor(budgets.length / 2)]
  const basis = budgets.every((budget) => budget.basis === 'cpu-gpu') ? 'cpu-gpu'
    : budgets.every((budget) => budget.basis === 'wall') ? 'wall' : 'mixed'
  return {
    basis, gpuPaired: budgets.reduce((total, budget) => total + budget.gpuPaired, 0),
    // Pooled quantiles take the middle reading: the sampled frames are not kept per row.
    cost: { n: budgets.reduce((total, budget) => total + budget.cost.n, 0), median: median((c) => c.median),
      p95: median((c) => c.p95), p99: median((c) => c.p99), max: Math.max(...budgets.map((b) => b.cost.max)),
      fps: fpsOf(median((c) => c.median)) },
    above: sum((budget) => budget.above), below: sum((budget) => budget.below), drops: sum((budget) => budget.drops),
  }
}

export type DiagnosisMetrics = Pick<BenchReport,
  'app' | 'short' | 'seed' | 'day' | 'dt' | 'frames' | 'env' | 'gpuTiming' | 'gpuPassTiming' | 'rows' | 'durationMs'
>
type DiagnosisStatus = 'running' | 'completed' | 'aborted'

export function diagnosisReportJson(
  metrics: DiagnosisMetrics,
  status: DiagnosisStatus,
  position: DiagnosisPosition | null,
  gaps: readonly DiagnosisGap[],
  abort: DiagnosisAbort | null,
  recovery: DiagnosisRecovery,
): string {
  const e = metrics.env
  const gapCount = recovery.gapCount ?? gaps.length
  const sections = recovery.presets.map((preset) => ({
    preset,
    presetValues: QUALITY_PRESETS[preset],
    coverage: [...diagnosisQualityCoverage(preset), ...diagnosisPassCoverage(preset), ...diagnosisBatchCoverage],
    target: { ...DIAGNOSIS_FPS_TARGETS[preset], text: diagnosisTargetText(preset) },
    plan: diagnosisRunRoutes(recovery).map((phase) => ({
      phase: phase.name, place: phase.placeId ?? null,
      probes: [...diagnosisPhasePlan(phase, preset), ...(recovery.ladder[diagnosisLadderKey(preset, phase.name)] ?? []),
        diagnosisEndBaseline(preset)],
      omitted: diagnosisProbeCoverage(phase, preset).omitted,
    })),
    phases: diagnosisPhaseResults(metrics.rows, recovery, preset),
    analysisSummary: { start: 0, count: 0 },
    analysis: diagnosisAnalysisSection(metrics.rows, recovery, preset, diagnosisRunRoutes(recovery)),
  }))
  const summary = [
    `${metrics.app} — preset diagnosis (${recovery.presets.join(', ')}) — ${status.toUpperCase()}${metrics.short ? ' (short mode)' : ''}`,
    `${e.startedAt} · ${e.backend} · ${e.viewport.width}x${e.viewport.height} @dpr ${e.devicePixelRatio} · build ${e.build} ${e.commit}`,
    `${metrics.frames.sample} sampled frames per probe · ${gapCount} frame gaps above ${DIAGNOSIS_GAP_MS} ms (${gaps.length} detailed)`,
    'fps = 1000 / frame cost, the larger of CPU and GPU time per frame (wall interval where no GPU time is paired); wall-clock fps is labelled separately',
  ]
  if (abort) summary.push(`Stopped at ${abort.preset} / ${abort.phase} / ${abort.probe} / ${abort.stage} (${abort.reason}): ${abort.detail}`)
  if (!metrics.gpuTiming.available) summary.push(`GPU timings unavailable: ${metrics.gpuTiming.reason}`)
  if (recovery.finishReason) summary.push(recovery.finishReason)
  for (const section of sections) {
    summary.push('', `${section.preset} preset · target ${section.target.text}`)
    for (const phase of section.phases) {
      const baseline = phase.baseline
      summary.push(baseline.budget
        ? `${phase.phase} · ${section.preset} baseline · ${diagnosisFpsLine(baseline.budget, baseline.wallFps)}`
        : `${phase.phase} · ${section.preset} baseline not measured`)
      const check = baseline.target
      if (check) {
        summary.push(`${phase.phase} · target ${check.met ? 'met' : 'missed'} at the baseline · ${pct(check.aboveShare)} above ${section.target.aboveFps} fps · ${pct(check.belowShare)} below ${section.target.belowFps} fps · ${check.dropsBelow10} drops below 10 fps · ${check.dropsBelow5} drops below 5 fps`)
      }
      const best = phase.recommended
      const verdict = best?.qualifies ? 'target met' : 'best measured'
      summary.push(best
        ? `${phase.phase} · ${verdict} · ${best.levers.join(', ') || (best.pixelRatio === null ? `${section.preset} baseline` : 'DPR only')}${best.pixelRatio !== null ? ` · DPR ${best.pixelRatio}` : ''} · ${best.fps?.toFixed(1)} fps median · ${pct(best.belowShare ?? 0)} below ${section.target.belowFps} fps`
        : `${phase.phase} · no stack measured`)
    }
    const lines = diagnosisAnalysisLines(section.analysis, section.preset, en.benchmark.diagnosisAnalysis)
    section.analysisSummary = { start: summary.length, count: lines.length }
    summary.push(...lines)
  }
  return JSON.stringify({
    summary,
    ...metrics,
    kind: 'preset-diagnosis',
    presets: recovery.presets,
    captureMode: 'timestamps-only',
    sections,
    status,
    aborted: status === 'aborted',
    position,
    abort,
    frameGapThresholdMs: DIAGNOSIS_GAP_MS,
    gaps,
    gapCount,
    recovery: { ...recovery, gaps: undefined, gapCount: undefined },
    ...(recovery.storageFailures.length ? {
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
      'Each selected preset runs every phase against its own baselines. Pooled p95/p99 take the middle row reading; shares and drops count every sampled frame.',
      'Screening order is shuffled per preset, route and pass with a fixed seed; interleaved baselines bracket drift. Follow-up rules and budgets are fixed in src/config/balance.ts before the run.',
      'Re-measure earlier preset comparisons in settlement, night-campfire, Giza and first-person phases, including the Cairo Low retune.',
      'A route whose trigger never appears, or whose readiness times out, records an invalid row instead of a measurement. First-use costs before readiness are kept apart from the sampled frames.',
      'The game has no night: the campfire route samples the village fire in daylight. The first-person glare route cannot aim the camera at the sun.',
    ],
  }, null, 2)
}

/** A checkpoint is replaced only once a fresh snapshot is ready to persist. */
export function saveDiagnosisCheckpoint(storage: Pick<Storage, 'setItem'>, json: string): void {
  storage.setItem(DIAGNOSIS_REPORT_KEY, json)
}

export function diagnosisFilename(backend: string, date: Date): string {
  return benchFilename(backend, date).replace('hoa-bench-', 'hoa-preset-diagnosis-')
}

export function readDiagnosisCheckpoint(storage: Pick<Storage, 'getItem'>) {
  const json = storage.getItem(DIAGNOSIS_REPORT_KEY)
  if (json === null) return null
  const report = JSON.parse(json) as {
    kind?: string
    status?: string
    env?: { backend?: string; startedAt?: string }
  } | null
  if (report?.kind !== 'preset-diagnosis' || typeof report.env?.backend !== 'string' ||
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
