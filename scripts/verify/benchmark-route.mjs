import { timingVerdict } from './load-proof-core.mjs'

const TIMING_PREFIX = 'benchmark timing '

// Rebuilding Cairo pipelines on each mount is part of the unmodified F8 route.
// At 300 s, a WebGPU run had already spent 108.8 s on Cairo settle frames after
// entry. The full WebGPU calibration on the RTX 4070 Ti took 431.6 s under
// concurrent unit load (14 Dec 2026). Round up with 20% of the budget as spare.
export const FIXED_ROUTE_BUDGET_MS = 540_000

export function formatBenchmarkTimings({ rows, slowest, elapsedMs, outsidePhasesMs, settlementSettle, needFps, verdict, reason }, budgetMs) {
  return [
    ...rows.map((row) => `${TIMING_PREFIX}phase ${JSON.stringify(row)}`),
    `${TIMING_PREFIX}route ${JSON.stringify({
      verdict, budgetMs, elapsedMs, outsidePhasesMs, settlementSettle, needFps,
      slowest, reason,
    })}`,
  ]
}

/** Preserve attribution in the parent suite log, including on an unmeasured run. */
export function benchmarkTimingLines(output) {
  return output.split('\n').filter((line) => line.startsWith(TIMING_PREFIX))
}

function settleCosts(rows) {
  const costsByPhase = new Map()
  for (const row of rows) {
    const costs = costsByPhase.get(row.phase) ?? { firstFrameMs: 0, remainingMs: 0 }
    // A settle still waiting for its first frame at the deadline spent all its observed time there.
    const firstFrameMs = row.firstSettleFrameMs ?? row.settleMs
    costs.firstFrameMs += firstFrameMs
    costs.remainingMs += row.settleMs - firstFrameMs
    costsByPhase.set(row.phase, costs)
  }
  return costsByPhase
}

function largestSettleCost(costsByPhase, elapsedMs) {
  let largestMs = 0
  let description = null
  for (const [phase, { firstFrameMs, remainingMs }] of costsByPhase) {
    if (firstFrameMs > largestMs) {
      largestMs = firstFrameMs
      description = `${phase} entry first-frame waits`
    }
    if (remainingMs > largestMs) {
      largestMs = remainingMs
      description = `${phase} remaining settle frames`
    }
  }
  return description === null ? null : `${description} took ${(largestMs / 1000).toFixed(1)} s of ${(elapsedMs / 1000).toFixed(1)} s`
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
      firstSettleFrameMs: phase.firstSceneFrameAt !== undefined && phase.firstSceneFrameAt <= end
        ? phase.firstSceneFrameAt - settleStart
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
    if (fps !== null && (slowest === null || fps < slowest.fps)) {
      slowest = { config: phase.config, phase: phase.phase, fps }
    }
  }
  // Keep the existing 20% headroom for work outside the fixed frame count.
  const needFps = Math.max(1, Math.ceil(totalFrames / (budgetMs / 1000 * 0.8)))
  const done = !aborted && reportAt !== null && reportAt <= deadline
  const lane = timingVerdict({ ok: done, needFps, measuredFps: aborted ? null : slowest?.fps ?? null })
  const settle = settleCosts(rows)
  const settlementSettle = settle.get('settlement-standing') ?? { firstFrameMs: 0, remainingMs: 0 }
  let reason = lane.reason
  if (lane.verdict === 'unmeasured') reason = `${lane.reason} (${slowest.config}/${slowest.phase} sample)`
  if (lane.verdict === 'fail' && !aborted) reason = largestSettleCost(settle, elapsedMs)
  return { ...lane, reason, done, elapsedMs, outsidePhasesMs: elapsedMs - phaseMs, settlementSettle, rows, slowest, needFps }
}
