import { DIAGNOSIS_FPS_TARGETS } from '../config/balance'
import { type BenchPhase, type BenchRow } from './benchmark'
import {
  diagnosisBaseline, diagnosisEndBaseline, diagnosisLadderKey, diagnosisLadderRatios, diagnosisPhasePlan, diagnosisProbes,
  diagnosisTargetCheck, isDiagnosisBaseline, makeLeverProbe, poolDiagnosisBudgets,
  type DiagnosisBudget, type DiagnosisPreset, type DiagnosisProbe,
} from './presetDiagnosis'
import type { DiagnosisRecovery } from './diagnosisRecovery'
import { diagnosisRunRoutes } from './diagnosisRoutes'

function mean(values: readonly number[]): number | null {
  return values.length ? values.reduce((total, x) => total + x, 0) / values.length : null
}

function meanGpu(rows: readonly BenchRow[]): number | null {
  return mean(rows.flatMap((row) => row.gpu ? [row.gpu.median] : []))
}

const budgets = (rows: readonly BenchRow[]): DiagnosisBudget[] => rows.flatMap((row) => row.budget ? [row.budget] : [])

/** Screening comparisons use their own valid rows. Follow-ups are reported separately. */
function sectionRows(rows: readonly BenchRow[], phase: BenchPhase, preset: DiagnosisPreset): BenchRow[] {
  return rows.filter((row) => row.phase === phase.name && row.diagnosisPreset === preset && !row.readyTimeout && row.diagnosisPass !== 3)
}

export function diagnosisLeverResults(phase: BenchPhase, rows: readonly BenchRow[], preset: DiagnosisPreset) {
  const phaseRows = sectionRows(rows, phase, preset)
  const baselines = phaseRows.filter((row) => isDiagnosisBaseline(row.config))
  const baselineGpu = meanGpu(baselines)
  const baselineFrame = mean(baselines.map((row) => row.frame.median))
  const baselineCpu = mean(baselines.map((row) => row.cpu.median))
  return diagnosisProbes(phase, preset).filter((probe) => probe.kind !== 'baseline' && !probe.visualOnly).map((probe) => {
    const passes = phaseRows.filter((row) => row.config === probe.name)
    const gpu = meanGpu(passes)
    const frame = mean(passes.map((row) => row.frame.median))
    const cpu = mean(passes.map((row) => row.cpu.median))
    return {
      probe: probe.name,
      levers: probe.levers ?? [],
      passes,
      ...(probe.cpu ? { cpuComparison: {
        baseline: baselines.flatMap((row) => row.diagnosisWork ? [row.diagnosisWork] : []),
        variant: passes.flatMap((row) => row.diagnosisWork ? [row.diagnosisWork] : []),
        variantUsesSmallerBatches: probe.render?.splitBatches !== undefined,
      } } : {}),
      mean: {
        frame, cpu, gpu, fps: mean(budgets(passes).map((budget) => budget.cost.fps)),
        wallFps: mean(passes.map((row) => row.frame.fps)),
      },
      frameSavedMs: frame === null || baselineFrame === null ? null : baselineFrame - frame,
      cpuSavedMs: cpu === null || baselineCpu === null ? null : baselineCpu - cpu,
      gpuSavedMs: gpu === null || baselineGpu === null ? null : baselineGpu - gpu,
    }
  }).sort((a, b) => (b.gpuSavedMs ?? -Infinity) - (a.gpuSavedMs ?? -Infinity))
}

export function diagnosisLadder(phase: BenchPhase, rows: readonly BenchRow[], preset: DiagnosisPreset): DiagnosisProbe[] {
  const ranked = diagnosisLeverResults(phase, rows, preset).flatMap(({ levers, gpuSavedMs }) =>
    gpuSavedMs !== null && gpuSavedMs > 0 ? levers : [])
  return diagnosisLadderRatios(preset).flatMap((ratio) => ranked.map((_, index) => {
    const name = `stack-${index + 1}${ratio === undefined ? '' : `-dpr-${ratio}`}`
    return { ...makeLeverProbe(name, ranked.slice(0, index + 1), ratio), kind: 'ladder', pass: 1 }
  }))
}

/** A candidate stack's fps reading and its preset target check. */
function candidate(preset: DiagnosisPreset, passes: readonly BenchRow[]) {
  const pooled = poolDiagnosisBudgets(budgets(passes))
  const check = pooled ? diagnosisTargetCheck(preset, [pooled]) : null
  return {
    fps: pooled ? pooled.cost.fps : null,
    wallFps: mean(passes.map((row) => row.frame.fps)),
    belowShare: check?.belowShare ?? null,
    target: check,
    qualifies: check?.met ?? false,
  }
}

export function diagnosisPhaseResults(rows: readonly BenchRow[], recovery: DiagnosisRecovery, preset: DiagnosisPreset) {
  const target = DIAGNOSIS_FPS_TARGETS[preset]
  return diagnosisRunRoutes(recovery).map((phase) => {
    const phaseRows = sectionRows(rows, phase, preset)
    const plannedLadder = recovery.ladder[diagnosisLadderKey(preset, phase.name)]
    const plan = [...diagnosisPhasePlan(phase, preset), ...(plannedLadder ?? []), diagnosisEndBaseline(preset)]
    const completeness = plan.map((probe) => {
      const attempts = recovery.attempts.filter((a) => a.preset === preset && a.phase === phase.name &&
        a.probe === probe.name && a.pass === (probe.pass ?? 1))
      const last = attempts.at(-1)
      let status: string | undefined = last?.status
      if (last?.status === 'measured' && (last.retry || attempts.length > 1)) status = 'retried'
      if (last?.status === 'device-loss') status = 'errored'
      const resumeUnavailable = recovery.storageFailures.filter(({ position }) => !position ||
        (position.preset === preset && position.phase === phase.name && position.probe === probe.name &&
          (position.pass === undefined || position.pass === (probe.pass ?? 1))))
      return {
        probe: probe.name, pass: probe.pass, status: status ?? 'skipped',
        ...(resumeUnavailable.length ? { resumeUnavailable: resumeUnavailable.map(({ reason }) => reason) } : {}),
        reason: last?.reason ?? (last ? null : recovery.finishReason ?? 'Probe had not run when this report was saved'),
        attempts,
      }
    })
    const baseline = phaseRows.filter((row) => isDiagnosisBaseline(row.config))
    const spread = (values: number[]) => values.length > 1 ? Math.max(...values) - Math.min(...values) : null
    const ladder = (plannedLadder ?? []).map((probe) => {
      const row = phaseRows.find((r) => r.config === probe.name)
      return { probe: probe.name, levers: probe.levers ?? [], pixelRatio: probe.pixelRatio ?? null,
        ...candidate(preset, row ? [row] : []) }
    })
    const rankedSingleLevers = diagnosisLeverResults(phase, rows, preset)
    const stockAndSingles = [
      { probe: diagnosisBaseline(preset), levers: [], pixelRatio: null, passes: baseline },
      ...rankedSingleLevers.flatMap(({ probe, levers, passes }) => {
        const dpr = /^dpr-(0\.\d+)$/.exec(probe)
        return levers.length || dpr
          ? [{ probe, levers, pixelRatio: dpr ? Number(dpr[1]) : null, passes }] : []
      }),
    ].flatMap(({ passes, ...probe }) => {
      const reading = candidate(preset, passes)
      return reading.fps === null ? [] : [{ ...probe, ...reading }]
    })
    const candidates = [...ladder, ...stockAndSingles]
    const qualify = candidates.filter((item) => item.qualifies)
      .sort((a, b) => a.levers.length + Number(a.pixelRatio !== null) -
        b.levers.length - Number(b.pixelRatio !== null) || (b.pixelRatio ?? 1) - (a.pixelRatio ?? 1))[0]
    const best = qualify ?? candidates.filter((item) => item.fps !== null)
      .sort((a, b) => (b.fps ?? 0) - (a.fps ?? 0) || (a.belowShare ?? 1) - (b.belowShare ?? 1))[0]
    const baselineBudget = poolDiagnosisBudgets(budgets(baseline))

    return {
      phase: phase.name,
      baseline: {
        budget: baselineBudget,
        wallFps: mean(baseline.map((row) => row.frame.fps)),
        target: baselineBudget ? diagnosisTargetCheck(preset, [baselineBudget]) : null,
      },
      rankedSingleLevers,
      drift: { readings: baseline, frameSpreadMs: spread(baseline.map((r) => r.frame.median)),
        gpuSpreadMs: spread(baseline.flatMap((r) => r.gpu ? [r.gpu.median] : [])) },
      ladder,
      ladderNote: plannedLadder?.length ? null : 'No ladder was planned without positive measured GPU savings',
      recommended: best ? { ...best, fpsShortfall: Math.max(0, target.aboveFps - (best.fps ?? 0)),
        belowExcess: best.belowShare === null ? null : Math.max(0, best.belowShare - target.maxBelowShare) } : null,
      completeness,
    }
  })
}
