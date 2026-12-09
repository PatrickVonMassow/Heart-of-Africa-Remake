import { BENCH_PHASES, type BenchPhase, type BenchRow } from './benchmark'
import {
  diagnosisEndBaseline, diagnosisPhasePlan, diagnosisProbes, makeLeverProbe, type DiagnosisProbe,
} from './lowDiagnosis'
import type { DiagnosisRecovery } from './diagnosisRecovery'

function mean(values: readonly number[]): number | null {
  return values.length ? values.reduce((total, x) => total + x, 0) / values.length : null
}

function meanGpu(rows: readonly BenchRow[]): number | null {
  return mean(rows.flatMap((row) => row.gpu ? [row.gpu.median] : []))
}

export function diagnosisLeverResults(phase: BenchPhase, rows: readonly BenchRow[]) {
  const phaseRows = rows.filter((row) => row.phase === phase.name)
  const baselines = phaseRows.filter((row) => /^low-baseline($|-)/.test(row.config))
  const readyBaselines = baselines.filter(({ readyTimeout }) => !readyTimeout)
  const reference = readyBaselines.length ? readyBaselines : baselines
  const baselineGpu = meanGpu(reference)
  const baselineFrame = mean(reference.map((row) => row.frame.median))
  const baselineCpu = mean(reference.map((row) => row.cpu.median))
  return diagnosisProbes(phase).filter((probe) => probe.kind !== 'baseline').map((probe) => {
    const passes = phaseRows.filter((row) => row.config === probe.name)
    const gpu = meanGpu(passes)
    const frame = mean(passes.map((row) => row.frame.median))
    const cpu = mean(passes.map((row) => row.cpu.median))
    return {
      probe: probe.name,
      levers: probe.levers ?? [],
      passes,
      mean: { frame, cpu, gpu, fps: mean(passes.map((row) => row.frame.fps)) },
      frameSavedMs: frame === null || baselineFrame === null ? null : baselineFrame - frame,
      cpuSavedMs: cpu === null || baselineCpu === null ? null : baselineCpu - cpu,
      gpuSavedMs: gpu === null || baselineGpu === null ? null : baselineGpu - gpu,
    }
  }).sort((a, b) => (b.gpuSavedMs ?? -Infinity) - (a.gpuSavedMs ?? -Infinity))
}

export function diagnosisLadder(phase: BenchPhase, rows: readonly BenchRow[]): DiagnosisProbe[] {
  const ranked = diagnosisLeverResults(phase, rows).flatMap(({ levers, gpuSavedMs }) =>
    gpuSavedMs !== null && gpuSavedMs > 0 ? levers : [])
  return [undefined, 0.6, 0.5].flatMap((ratio) => ranked.map((_, index) => {
    const name = `stack-${index + 1}${ratio === undefined ? '' : `-dpr-${ratio}`}`
    return { ...makeLeverProbe(name, ranked.slice(0, index + 1), ratio), kind: 'ladder', pass: 1 }
  }))
}

export function diagnosisPhaseResults(rows: readonly BenchRow[], recovery: DiagnosisRecovery) {
  return BENCH_PHASES.map((phase) => {
    const phaseRows = rows.filter((row) => row.phase === phase.name)
    const plannedLadder = recovery.ladder[phase.name]
    const plan = [...diagnosisPhasePlan(phase), ...(plannedLadder ?? []), diagnosisEndBaseline()]
    const completeness = plan.map((probe) => {
      const attempts = recovery.attempts.filter((a) => a.phase === phase.name && a.probe === probe.name &&
        a.pass === (probe.pass ?? 1))
      const last = attempts.at(-1)
      let status: string | undefined = last?.status
      if (last?.status === 'measured' && (last.retry || attempts.length > 1)) status = 'retried'
      if (last?.status === 'device-loss') status = 'errored'
      const resumeUnavailable = recovery.storageFailures.filter(({ position }) => !position ||
        (position.phase === phase.name && position.probe === probe.name &&
          (position.pass === undefined || position.pass === (probe.pass ?? 1))))
      return {
        probe: probe.name, pass: probe.pass, status: status ?? 'skipped',
        ...(resumeUnavailable.length ? { resumeUnavailable: resumeUnavailable.map(({ reason }) => reason) } : {}),
        reason: last?.reason ?? (last ? null : recovery.finishReason ?? 'Probe had not run when this report was saved'),
        attempts,
      }
    })
    const baseline = phaseRows.filter((row) => /^low-baseline($|-)/.test(row.config))
    const spread = (values: number[]) => values.length > 1 ? Math.max(...values) - Math.min(...values) : null
    const ladder = (plannedLadder ?? []).map((probe) => {
      const row = phaseRows.find((r) => r.config === probe.name)
      const below20 = row?.cadence ? row.cadence.below20Fps / row.frame.n : null
      return { probe: probe.name, levers: probe.levers ?? [], pixelRatio: probe.pixelRatio ?? null,
        fps: row?.frame.fps ?? null, below20,
        qualifies: row !== undefined && !row.readyTimeout && row.frame.fps >= 30 && below20 !== null && below20 <= 0.05 }
    })
    const rankedSingleLevers = diagnosisLeverResults(phase, rows)
    const stockAndSingles = [
      { probe: 'low-baseline', levers: [], pixelRatio: null, passes: baseline },
      ...rankedSingleLevers.flatMap(({ probe, levers, passes }) => {
        const dpr = /^dpr-(0\.\d+)$/.exec(probe)
        return levers.length || dpr
          ? [{ probe, levers, pixelRatio: dpr ? Number(dpr[1]) : null, passes }] : []
      }),
    ].flatMap(({ passes, ...probe }) => {
      const fps = mean(passes.map((row) => row.frame.fps))
      const timed = passes.filter(({ cadence }) => cadence)
      const n = timed.reduce((count, row) => count + row.frame.n, 0)
      const below20 = n ? timed.reduce((count, row) => count + (row.cadence?.below20Fps ?? 0), 0) / n : null
      if (fps === null) return []
      return [{ ...probe, fps, below20, qualifies: passes.every(({ readyTimeout }) => !readyTimeout) && fps >= 30 && below20 !== null && below20 <= 0.05 }]
    })
    const candidates = [...ladder, ...stockAndSingles]
    const qualify = candidates.filter((item) => item.qualifies)
      .sort((a, b) => a.levers.length + Number(a.pixelRatio !== null) -
        b.levers.length - Number(b.pixelRatio !== null) || (b.pixelRatio ?? 1) - (a.pixelRatio ?? 1))[0]
    const best = qualify ?? candidates.filter((item) => item.fps !== null)
      .sort((a, b) => (b.fps ?? 0) - (a.fps ?? 0) || (a.below20 ?? 1) - (b.below20 ?? 1))[0]

    return {
      phase: phase.name,
      rankedSingleLevers,
      drift: { readings: baseline, frameSpreadMs: spread(baseline.map((r) => r.frame.median)),
        gpuSpreadMs: spread(baseline.flatMap((r) => r.gpu ? [r.gpu.median] : [])) },
      ladder,
      ladderNote: plannedLadder?.length ? null : 'No ladder was planned without positive measured GPU savings',
      recommended: best ? { ...best, fpsShortfall: Math.max(0, 30 - (best.fps ?? 0)),
        below20Excess: best.below20 === null ? null : Math.max(0, best.below20 - 0.05) } : null,
      completeness,
    }
  })
}
