import { timingVerdict } from './load-proof-core.mjs'

const TIMING_PREFIX = 'benchmark timing '

export function formatBenchmarkTimings({ rows, slowest, elapsedMs, outsidePhasesMs, needFps, verdict }, budgetMs) {
  return [
    ...rows.map((row) => `${TIMING_PREFIX}phase ${JSON.stringify(row)}`),
    `${TIMING_PREFIX}route ${JSON.stringify({
      verdict, budgetMs, elapsedMs, outsidePhasesMs, needFps,
      slowest,
    })}`,
  ]
}

/** Preserve attribution in the parent suite log, including on an unmeasured run. */
export function benchmarkTimingLines(output) {
  return output.split('\n').filter((line) => line.startsWith(TIMING_PREFIX))
}

/** Attribute the time through publication or the deadline, whichever came first. */
export function judgeBenchmarkRoute({ startedAt, observedAt, reportAt, aborted, phases }, budgetMs, totalFrames) {
  const deadline = startedAt + budgetMs
  const stop = Math.min(reportAt ?? observedAt, deadline)
  const elapsedMs = stop - startedAt
  let slowest = null
  let phaseMs = 0
  const rows = []
  for (const phase of phases) {
    if (phase.startedAt >= stop) break
    const end = Math.min(phase.endedAt ?? stop, stop)
    const resetEnd = Math.min(phase.resetEndedAt ?? end, end)
    const settleStart = Math.min(phase.settleStartedAt ?? end, end)
    const settled = Math.min(phase.settledAt ?? end, end)
    const settleMs = settled - settleStart
    const settleFrames = phase.settledAt !== undefined && phase.settledAt <= end ? phase.settleFrames : null
    // The first frame's delivery is part of the fixed settle budget. It can
    // include scene mounting and compilation after the synchronous reset returns.
    const settleFps = settleFrames > 0 && settleMs > 0 ? 1000 * settleFrames / settleMs : null
    const sampleStart = Math.min(phase.sampleStartedAt ?? end, end)
    const sampleEnd = Math.min(phase.sampleEndedAt ?? end, end)
    const intervals = phase.sampleIntervals
    const fps = phase.sampleEndedAt !== undefined && phase.sampleEndedAt <= stop && intervals?.count > 0 && intervals.ms > 0
      ? 1000 * intervals.count / intervals.ms
      : null
    const row = {
      config: phase.config,
      phase: phase.phase,
      warmup: phase.warmup,
      complete: phase.endedAt !== undefined && phase.endedAt <= stop,
      totalMs: end - phase.startedAt,
      resetWorldMs: resetEnd - phase.startedAt,
      setupMs: settleStart - resetEnd,
      settleMs,
      firstSettleFrameMs: phase.firstSettleFrameAt !== undefined && phase.firstSettleFrameAt <= end
        ? phase.firstSettleFrameAt - settleStart
        : null,
      settleFrames,
      settleFps,
      readinessMs: sampleStart - settled,
      sampleMs: sampleEnd - sampleStart,
      finishMs: end - sampleEnd,
      fps,
    }
    phaseMs += row.totalMs
    rows.push(row)
    for (const [stage, rate] of [['settle', settleFps], ['sample', fps]]) {
      if (rate !== null && (slowest === null || rate < slowest.fps)) {
        slowest = { config: phase.config, phase: phase.phase, stage, fps: rate }
      }
    }
  }
  // Keep the existing 20% headroom for work outside the fixed frame count.
  const needFps = Math.max(1, Math.ceil(totalFrames / (budgetMs / 1000 * 0.8)))
  const done = !aborted && reportAt !== null && reportAt <= deadline
  const lane = timingVerdict({ ok: done, needFps, measuredFps: aborted ? null : slowest?.fps ?? null })
  const reason = lane.reason === null ? null : `${lane.reason} (${slowest.config}/${slowest.phase}, ${slowest.stage})`
  return { ...lane, reason, done, elapsedMs, outsidePhasesMs: elapsedMs - phaseMs, rows, slowest, needFps }
}
