// Shift+F8 Cairo low coverage (items B2, B3): the Cairo low levers, their
// ranking by frame time saved against each Cairo route's own baseline, and the
// per-phase frame attribution every route's baselines carry.

import { DIAGNOSIS_ANALYSIS } from '../config/balance'
import { QUALITY_PRESETS } from '../config/quality'
import type { BenchPhase, BenchRow } from './benchmark'
import { diagnosisQualityCoverage } from './diagnosisCatalogue'
import { CAIRO_ROUTES } from './diagnosisRoutes'
import { isDiagnosisBaseline, type DiagnosisOmission, type DiagnosisPreset, type DiagnosisProbe } from './presetDiagnosis'

const FOLLOW_UP_PASS = 3

/** The Cairo low levers (item B3). Each Cairo route prices them against its own baseline. */
export function cairoLeverCoverage(preset: DiagnosisPreset): { probes: DiagnosisProbe[]; omitted: DiagnosisOmission[] } {
  const { figureShare, behaviourInterval } = DIAGNOSIS_ANALYSIS.cairoLevers
  const values = QUALITY_PRESETS[preset]
  const probes: DiagnosisProbe[] = [
    { name: 'cairo-building-detail-off', render: { buildingDetailOff: true } },
    { name: 'cairo-buildings-flat', render: { buildingsFlat: true } },
    { name: `cairo-figures-${Math.round(figureShare * 100)}pct`, render: { figureShare } },
    { name: `cairo-behaviour-every-${behaviourInterval}`, render: { behaviourInterval }, cpu: true },
    { name: 'cairo-labels-off', render: { labelsOff: true }, cpu: true },
    // The batching arm runs whichever way the preset does not, so its sign says what batching buys.
    { name: values.batchSettlementBuildings ? 'cairo-batching-off' : 'cairo-batching-on',
      quality: { batchSettlementBuildings: !values.batchSettlementBuildings }, cpu: true },
    { name: 'lighting-reduced', levers: ['lighting-reduced'], reducedLighting: true },
  ]
  const omitted: DiagnosisOmission[] = []
  if (values.sunShadows) probes.push({ name: 'cairo-shadows-off', quality: { sunShadows: false } })
  else omitted.push({ probe: 'cairo-shadows-off', status: 'no-op', reason: 'Sun shadows are off in this preset' })
  return { probes, omitted }
}

/** Catalogue levers whose scene is the settlement, measured on every Cairo route. */
function cairoCatalogueNames(preset: DiagnosisPreset): string[] {
  return diagnosisQualityCoverage(preset)
    .filter((entry) => entry.scene === 'settlement-standing' && entry.status === 'measured')
    .map((entry) => entry.probe)
}

/** Names the Cairo ranking covers. */
export function cairoLeverNames(preset: DiagnosisPreset): string[] {
  return [...cairoLeverCoverage(preset).probes.map(({ name }) => name), ...cairoCatalogueNames(preset)]
}

const cost = (row: BenchRow) => row.budget?.cost.median ?? row.frame.median
const median = (values: readonly number[]) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export interface CairoLeverRank {
  probe: string
  /** Baseline median frame cost minus the lever's, ms; negative costs time. */
  savedMs: number
  probeMs: number
  rows: number
}

/** The Cairo levers per Cairo route, ranked by frame time saved (item B3). */
export function cairoLeverRanking(rows: readonly BenchRow[], preset: DiagnosisPreset) {
  const names = new Set(cairoLeverNames(preset))
  return CAIRO_ROUTES.flatMap((route) => {
    const own = rows.filter((row) => row.phase === route && row.diagnosisPreset === preset && !row.readyTimeout &&
      row.diagnosisPass !== FOLLOW_UP_PASS)
    const baselineMs = median(own.filter((row) => isDiagnosisBaseline(row.config)).map(cost))
    if (baselineMs === null) return []
    const levers = [...names].flatMap((probe): CairoLeverRank[] => {
      const probeMs = median(own.filter((row) => row.config === probe).map(cost))
      return probeMs === null ? [] : [{ probe, savedMs: baselineMs - probeMs, probeMs, rows: own.filter((row) => row.config === probe).length }]
    }).sort((a, b) => b.savedMs - a.savedMs)
    return [{ route, baselineMs, levers }]
  })
}

const meanOf = (values: readonly number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

/**
 * The per-phase frame attribution of one preset (item B2), read from each
 * route's screening baselines: draws and triangles per scene group, CPU per
 * game system and render submission, GPU per pass, uploads per group with
 * their largest sources, the uncovered interval by evidence, and hitches by cause.
 */
export function phaseAttribution(rows: readonly BenchRow[], preset: DiagnosisPreset, routes: readonly BenchPhase[]) {
  return routes.flatMap((route) => {
    const baselines = rows.filter((row) => row.phase === route.name && row.diagnosisPreset === preset &&
      isDiagnosisBaseline(row.config) && row.diagnosisPass !== FOLLOW_UP_PASS && !row.readyTimeout)
    if (!baselines.length) return []
    const first = baselines.find((row) => row.diagnosisWork?.groups) ?? baselines[0]
    const systems: Record<string, number> = {}
    const withSystems = baselines.filter((row) => row.analysis?.systems)
    for (const row of withSystems) {
      for (const [name, ms] of Object.entries(row.analysis?.systems ?? {})) systems[name] = (systems[name] ?? 0) + (ms ?? 0) / withSystems.length
    }
    const mean = (pick: (row: BenchRow) => number | null | undefined) =>
      meanOf(baselines.flatMap((row) => { const value = pick(row); return value === null || value === undefined ? [] : [value] }))
    const uploads = baselines.find((row) => row.uploads)?.uploads ?? null
    const hitchCauses: Record<string, number> = {}
    for (const row of baselines) for (const hitch of row.analysis?.hitchFrames ?? []) hitchCauses[hitch.cause] = (hitchCauses[hitch.cause] ?? 0) + 1
    return [{
      phase: route.name,
      baselines: baselines.length,
      frameMs: mean(cost),
      groups: Object.entries(first.diagnosisWork?.groups ?? {}).sort((a, b) => b[1].triangles - a[1].triangles)
        .map(([group, work]) => ({ group, ...work })),
      cpu: {
        gameSystemsMs: mean((row) => row.analysis?.cpuMeanMs?.gameSystems),
        renderSubmitMs: mean((row) => row.analysis?.cpuMeanMs?.renderSubmit),
        systems: Object.entries(systems).sort((a, b) => b[1] - a[1]).map(([system, ms]) => ({ system, ms })),
      },
      gpuPasses: (first.gpuPasses?.passes ?? []).map(({ pass, mean: ms }) => ({ pass, ms })),
      uploads,
      uncovered: {
        gcHeapMs: mean((row) => row.analysis?.attribution.uncoveredMeanMs?.gcHeapMs) ?? 0,
        pipelineCompileMs: mean((row) => row.analysis?.attribution.uncoveredMeanMs?.pipelineCompileMs) ?? 0,
        presentationWaitMs: mean((row) => row.analysis?.attribution.uncoveredMeanMs?.presentationWaitMs) ?? 0,
        unattributedMs: mean((row) => row.analysis?.attribution.uncoveredMeanMs?.unattributedMs) ?? 0,
      },
      hitchCauses,
    }]
  })
}
