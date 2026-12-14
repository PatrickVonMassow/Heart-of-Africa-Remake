import { DIAGNOSIS_ANALYSIS } from '../config/balance'
import type { BenchPhase, BenchRow } from './benchmark'
import {
  attributeFrame, attributeHitch, INVISIBLE_HITCH_FIXES, markHitchFixes, summarizeAttribution,
  type AttributionCause, type AttributionFrame, type AttributionSummary, type HitchFixClass,
} from './diagnosisAttribution'
import { budgetShares, environmentDrift, interactionEffect, type BudgetShares, type EnvironmentSample } from './diagnosisDesign'
import { planFollowUps, type FollowUpPlan, type ScreeningRoute } from './diagnosisFollowUps'
import type { ColdCost, RowValidity } from './diagnosisReadiness'
import { secondRoute } from './diagnosisRoutes'
import { cairoLeverRanking, phaseAttribution } from './diagnosisCairo'
import type { DiagnosisRecovery } from './diagnosisRecovery'
import { diagnosisPhasePlan, isDiagnosisBaseline, type DiagnosisPreset, type DiagnosisProbe } from './presetDiagnosis'

/** Levers that change no pixel: a hitch they remove is an invisible fix. Others need a still comparison and the user's OK. */
// OPEN: the list is a judgement over the catalogue; extend it when a lever proves picture-neutral.
export const PICTURE_NEUTRAL_LEVERS: ReadonlySet<string> = new Set(['terrainBuildBudgetMs', 'terrainBuildSliced',
  'offscreenBehaviourInterval', 'pipelineWarmupMaxMs', 'batchSettlementBuildings'])

const CAUSE_FIX: Record<AttributionCause, HitchFixClass> = {
  'game-system': 'spread-frame-work', 'render-submit': 'spread-frame-work', 'gpu-pass': 'gpu-quality',
  'heap-gc': 'gc-allocation', 'pipeline-compile': 'pipeline-precompile', 'frame-interval': 'unknown', unattributed: 'unknown',
}

export interface HitchFrame {
  frame: number
  ms: number
  cause: AttributionCause
  fix: HitchFixClass
  invisibleFix: boolean
  gpuPass: string | null
}

export interface DiagnosisRowAnalysis {
  attribution: AttributionSummary
  shares: BudgetShares
  hitchFrames: HitchFrame[]
  /** Mean ms per frame system over the sampled frames; only with detail timing. */
  systems?: Partial<Record<string, number>>
  /** Mean CPU ms per sampled frame before the scene draw and in render submission. */
  cpuMeanMs?: { gameSystems: number | null; renderSubmit: number | null }
}

/** Attribution, budget shares and attributed hitches of one sampled row. */
export function analyseRow(
  preset: DiagnosisPreset, frames: readonly AttributionFrame[], systems?: ReadonlyArray<Partial<Record<string, number>>>,
): DiagnosisRowAnalysis {
  const costs = frames.map((frame) => attributeFrame(frame).costMs)
  const hitchFrames = frames.flatMap((frame, i): HitchFrame[] => {
    const ms = Math.max(costs[i], frame.intervalMs)
    if (ms <= DIAGNOSIS_ANALYSIS.hitchMs) return []
    const attributed = attributeFrame(frame)
    const fix = CAUSE_FIX[attributed.cause]
    return [{ frame: i + 1, ms, cause: attributed.cause, fix, invisibleFix: INVISIBLE_HITCH_FIXES.includes(fix), gpuPass: attributed.gpuPass?.name ?? null }]
  })
  const out: DiagnosisRowAnalysis = {
    attribution: summarizeAttribution(frames, DIAGNOSIS_ANALYSIS.slowFrameMs[preset]),
    shares: budgetShares(costs, frames.map((frame) => frame.intervalMs)),
    hitchFrames,
    cpuMeanMs: {
      gameSystems: micro(mean(frames.flatMap((frame) => frame.updateMs === null ? [] : [frame.updateMs]))),
      renderSubmit: micro(mean(frames.flatMap((frame) => frame.submitMs === null ? [] : [frame.submitMs]))),
    },
  }
  if (systems?.length) {
    const totals: Partial<Record<string, number>> = {}
    for (const ledger of systems) for (const [name, ms] of Object.entries(ledger)) totals[name] = (totals[name] ?? 0) + (ms ?? 0)
    out.systems = Object.fromEntries(Object.entries(totals).map(([name, ms]) => [name, micro((ms ?? 0) / systems.length)]))
  }
  return out
}

const FOLLOW_UP_PASS = 3
/** Millisecond means are kept to the microsecond: the checkpoint must stay small. */
function micro(ms: number): number
function micro(ms: number | null): number | null
function micro(ms: number | null): number | null {
  return ms === null ? null : Math.round(ms * 1000) / 1000
}
const cost = (row: BenchRow) => row.budget?.cost.median ?? row.frame.median
const mean = (values: readonly number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

function routeRows(rows: readonly BenchRow[], route: string, preset: DiagnosisPreset, screening: boolean) {
  return rows.filter((row) => row.phase === route && row.diagnosisPreset === preset && !row.readyTimeout &&
    (screening ? row.diagnosisPass !== FOLLOW_UP_PASS : row.diagnosisPass === FOLLOW_UP_PASS))
}

export function probeInRoute(route: BenchPhase, preset: DiagnosisPreset, name: string, recovery: DiagnosisRecovery): DiagnosisProbe | undefined {
  return diagnosisPhasePlan(route, preset).find((probe) => probe.name === name) ??
    recovery.ladder[`${preset}/${route.name}`]?.find((probe) => probe.name === name)
}

/** The screening readings the follow-up rules take, per route. */
export function screeningRoutes(
  rows: readonly BenchRow[], recovery: DiagnosisRecovery, preset: DiagnosisPreset, routes: readonly BenchPhase[],
  winners: ReadonlyMap<string, ScreeningRoute['winner']>,
): ScreeningRoute[] {
  return routes.map((route) => {
    const own = routeRows(rows, route.name, preset, true)
    const baselines = own.filter((row) => isDiagnosisBaseline(row.config))
    const base = mean(baselines.map(cost))
    const byProbe = new Map<string, BenchRow[]>()
    for (const row of own) if (!isDiagnosisBaseline(row.config)) byProbe.set(row.config, [...byProbe.get(row.config) ?? [], row])
    const frames = baselines.reduce((total, row) => total + (row.analysis?.attribution.frames ?? 0), 0)
    const slow = baselines.reduce((total, row) => total + (row.analysis?.attribution.slowFrames ?? 0), 0)
    return {
      route: route.name,
      baselineCosts: baselines.map(cost),
      levers: [...byProbe].map(([probe, passes]) => {
        const leverCost = mean(passes.map(cost))
        return { probe, savedMs: base === null || leverCost === null ? null : base - leverCost, passCosts: passes.map(cost) }
      }),
      // A row whose phase-end retry measured it is no longer invalid.
      invalid: (recovery.invalidRows ?? []).filter((row) => row.preset === preset && row.phase === route.name && row.pass !== FOLLOW_UP_PASS &&
        !own.some((measured) => measured.config === row.probe && (measured.diagnosisPass ?? 1) === row.pass))
        .map((row) => ({ probe: row.probe, pass: row.pass, reason: row.reason ?? 'invalid' })),
      slowShare: frames ? slow / frames : 0,
      hitches: baselines.reduce((total, row) => total + (row.analysis?.shares.hitches ?? 0), 0),
      winner: winners.get(route.name) ?? null,
    }
  })
}

export function planPresetFollowUps(
  rows: readonly BenchRow[], recovery: DiagnosisRecovery, preset: DiagnosisPreset, routes: readonly BenchPhase[],
  winners: ReadonlyMap<string, ScreeningRoute['winner']>, short: boolean, estimateMsPerProbe?: number, budgetMs?: number,
): FollowUpPlan {
  const byName = new Map<string, BenchPhase>(routes.map((route) => [route.name, route]))
  return planFollowUps(preset, screeningRoutes(rows, recovery, preset, routes, winners), (route, name) => {
    const phase = byName.get(route)
    return phase ? probeInRoute(phase, preset, name, recovery) : undefined
  }, { short, estimateMsPerProbe, budgetMs, routeNames: routes.map(({ name }) => name), secondRoute })
}

/** The analysis block of one preset's report section. */
export function diagnosisAnalysisSection(
  rows: readonly BenchRow[], recovery: DiagnosisRecovery, preset: DiagnosisPreset, routes: readonly BenchPhase[],
) {
  const plan = recovery.followUps?.[preset]
  const measured = (route: string, probe: string) => rows.some((row) => row.phase === route && row.diagnosisPreset === preset &&
    row.config === probe && row.diagnosisPass === FOLLOW_UP_PASS && !row.readyTimeout)
  const followRows = (route: string, name: string) => rows.find((row) => row.phase === route && row.diagnosisPreset === preset &&
    row.config === name && row.diagnosisPass === FOLLOW_UP_PASS)
  const pairs = new Map<string, string>()
  for (const item of plan?.planned ?? []) {
    const match = /^(pair-.+)-(none|a|b|ab)$/.exec(item.probe.name)
    if (item.rule === 'interaction-pair' && match) pairs.set(`${item.route}/${match[1]}`, item.route)
  }
  type Interaction = { route: string; pair: string; complete: boolean } & Partial<ReturnType<typeof interactionEffect>>
  const interactions = [...pairs].map(([key, route]): Interaction => {
    const pair = key.slice(route.length + 1)
    const arm = (suffix: string) => followRows(route, `${pair}-${suffix}`)
    const [base, a, b, ab] = [arm('none'), arm('a'), arm('b'), arm('ab')]
    if (!base || !a || !b || !ab) return { route, pair, complete: false }
    return { route, pair, complete: true, ...interactionEffect({ base: cost(base), a: cost(a), b: cost(b), ab: cost(ab) }) }
  })
  const presetRows = rows.filter((row) => row.diagnosisPreset === preset && !row.readyTimeout)
  const hitches = [
    ...presetRows.flatMap((row) => (row.analysis?.hitchFrames ?? []).map((hitch) => ({
      ...hitch, phase: row.phase, probe: row.config, pass: row.diagnosisPass ?? 1, source: 'sampled-frame' as const }))),
    ...recovery.gaps.filter((gap) => gap.preset === preset).map((gap) => ({ ...attributeHitch(gap), source: 'frame-gap' as const })),
  ]
  const stills = (route: string, probe: string) => (recovery.media ?? [])
    .filter((media) => media.preset === preset && media.phase === route as BenchPhase['name'] && (media.probe === probe || isDiagnosisBaseline(media.probe)) && media.file)
    .map((media) => media.file as string)
  const hitchFixes = routes.flatMap((route) => {
    const own = routeRows(rows, route.name, preset, true)
    const baselines = own.filter((row) => isDiagnosisBaseline(row.config))
    if (!baselines.length) return []
    const baseHitches = (mean(baselines.map((row) => row.analysis?.shares.hitches ?? 0)) ?? 0)
    const levers = [...new Set(own.filter((row) => !isDiagnosisBaseline(row.config)).map((row) => row.config))].map((probe) => ({
      probe,
      hitches: mean(own.filter((row) => row.config === probe).map((row) => row.analysis?.shares.hitches ?? 0)) ?? 0,
      invisible: PICTURE_NEUTRAL_LEVERS.has(probe),
      stills: stills(route.name, probe),
    }))
    return markHitchFixes(baseHitches, levers).map((mark) => ({ route: route.name, ...mark }))
  })
  const environment = (recovery.environment ?? []).filter((sample) => sample.probe.startsWith(`${preset}-`))
  return {
    routes: routes.map(({ name }) => name),
    budgetLinesMs: DIAGNOSIS_ANALYSIS.budgetLinesMs,
    phaseAttribution: phaseAttribution(rows, preset, routes),
    cairoLevers: cairoLeverRanking(rows, preset),
    gapCauses: recovery.gapCauses ?? {},
    attribution: routes.map((route) => ({
      phase: route.name,
      baselines: routeRows(rows, route.name, preset, true).filter((row) => isDiagnosisBaseline(row.config))
        .flatMap((row) => row.analysis ? [{ probe: row.config, ...row.analysis }] : []),
    })),
    followUps: plan ? {
      rules: 'Fixed before the run (src/config/balance.ts DIAGNOSIS_ANALYSIS.followUp)',
      budgetMs: plan.budgetMs,
      planned: plan.planned.map((item) => ({ rule: item.rule, route: item.route, probe: item.probe.name, reason: item.reason, reasonArgs: item.reasonArgs,
        measured: measured(item.route, item.probe.name) })),
      unmeasured: plan.unmeasured.map((item) => ({ rule: item.rule, route: item.route, probe: item.probe.name, reason: item.reason, reasonArgs: item.reasonArgs,
        why: item.why, exclusion: item.exclusion })),
    } : null,
    interactions,
    hitches,
    hitchesUnattributed: hitches.filter((hitch) => hitch.fix === 'unknown').length,
    hitchFixes,
    coldCosts: (recovery.coldCosts ?? []).filter((entry) => entry.preset === preset),
    invalidRows: (recovery.invalidRows ?? []).filter((row) => row.preset === preset),
    environment: { samples: environment, ...environmentDrift(environment) },
  }
}

export type DiagnosisInvalidRow = { preset: DiagnosisPreset; phase: string; probe: string; pass: number } & RowValidity
export type { ColdCost, EnvironmentSample }
