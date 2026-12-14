import { describe, expect, it } from 'vitest'
import { FIXED_ROUTE_BUDGET_MS, benchmarkTimingLines, formatBenchmarkTimings, judgeBenchmarkRoute } from './benchmark-route.mjs'

const BUDGET = 300_000
const FRAMES = 1440 // With the route's 20% headroom the lane needs 6 fps.
const travel = {
  config: 'baseline', phase: 'savanna-standing', warmup: false,
  startedAt: 2000, resetEndedAt: 2100, settleStartedAt: 2200,
  firstSceneFrameAt: 2300, settledAt: 3000, settleFrames: 8,
  sampleStartedAt: 3000, sampleEndedAt: 4500,
  sampleIntervals: { count: 15, ms: 1500 }, endedAt: 5000,
}
const settlement = {
  config: 'baseline', phase: 'settlement-standing', warmup: false,
  startedAt: 6000, resetEndedAt: 6100, settleStartedAt: 6200,
  firstSceneFrameAt: 6300, settledAt: 7000, settleFrames: 8,
  sampleStartedAt: 9000, sampleEndedAt: 12_000,
  sampleIntervals: { count: 15, ms: 3000 }, endedAt: 13_000,
}
const deadline = 1000 + BUDGET
const trace = (overrides = {}) => ({
  startedAt: 1000, observedAt: deadline + 200, reportAt: null, aborted: false,
  phases: [travel, settlement], ...overrides,
})
const judge = (overrides) => judgeBenchmarkRoute(trace(overrides), BUDGET, FRAMES)

describe('fixed-frame benchmark route budget', () => {
  it('marks a timeout unmeasured when the slowest sample misses the required rate', () => {
    const result = judge()
    expect(result).toMatchObject({
      verdict: 'unmeasured', done: false, elapsedMs: BUDGET, needFps: 6,
      reason: expect.stringContaining('lane delivers 5.0 fps'),
    })
    expect(result.slowest).toEqual({ config: 'baseline', phase: 'settlement-standing', fps: 5 })
  })

  it('fails with fast samples and names the largest settle cost summed across configs', () => {
    const entry = (startedAt, config, phase, firstFrameMs, warmup) => ({
      config, phase, warmup, startedAt,
      resetEndedAt: startedAt + 100, settleStartedAt: startedAt + 200,
      firstSceneFrameAt: startedAt + 200 + firstFrameMs, settledAt: startedAt + 16_200, settleFrames: 8,
      sampleStartedAt: startedAt + 16_200, sampleEndedAt: startedAt + 17_200,
      sampleIntervals: { count: 15, ms: 1000 }, endedAt: startedAt + 17_200,
    })
    const result = judge({ phases: [
      entry(2000, 'baseline', settlement.phase, 15_000, true),
      entry(20_000, 'terrain-cap-84', settlement.phase, 15_000, false),
      entry(38_000, 'baseline', travel.phase, 15_500, false),
    ] })
    expect(result).toMatchObject({
      verdict: 'fail',
      reason: 'settlement-standing entry first-frame waits took 30.0 s of 300.0 s',
    })
    expect(result.slowest).toEqual({ config: 'baseline', phase: settlement.phase, fps: 15 })
    expect(result.rows[1]).toMatchObject({
      resetWorldMs: 100, setupMs: 100, settleMs: 16_000, firstSettleFrameMs: 15_000, settleFrames: 8, settleFps: 0.5, fps: 15,
    })
    expect(formatBenchmarkTimings(result, BUDGET).at(-1)).toContain(`"reason":"${result.reason}"`)
  })

  it('names the remaining settle frames when they cost more than the first frame', () => {
    expect(judge({ phases: [travel] }).reason).toBe('savanna-standing remaining settle frames took 0.7 s of 300.0 s')
  })

  it('keeps a slow synchronous reset out of the frame rate verdict', () => {
    const slowReset = {
      ...travel,
      resetEndedAt: 15_000, settleStartedAt: 15_100, firstSceneFrameAt: 15_200, settledAt: 15_900,
      sampleStartedAt: 15_900, sampleEndedAt: 17_400, endedAt: 17_900,
    }
    expect(judge({ phases: [slowReset] })).toMatchObject({
      verdict: 'fail',
      rows: [{ resetWorldMs: 13_000, settleFps: 10, fps: 10 }],
    })
  })

  it('fails with an adequate or unknown rate, including an unfinished sample', () => {
    expect(judge({ phases: [travel] }).verdict).toBe('fail')
    expect(judge({ phases: [] }).verdict).toBe('fail')
    expect(judge({ phases: [{ ...settlement, sampleEndedAt: deadline + 1 }] }).verdict).toBe('fail')
  })

  it('passes a slow lane if the report was published by the deadline', () => {
    expect(judge({ reportAt: deadline })).toMatchObject({ verdict: 'pass', done: true })
    expect(judge({ reportAt: deadline + 1 })).toMatchObject({ verdict: 'unmeasured', done: false })
  })

  it('allows the observed game-faithful workload and still cuts off a late report', () => {
    const calibrated = trace({ reportAt: 1000 + 431_643 })
    expect(judgeBenchmarkRoute(calibrated, BUDGET, FRAMES).done).toBe(false)
    expect(judgeBenchmarkRoute(calibrated, FIXED_ROUTE_BUDGET_MS, FRAMES)).toMatchObject({
      verdict: 'pass', done: true, elapsedMs: 431_643,
    })
    const late = trace({ reportAt: 1000 + FIXED_ROUTE_BUDGET_MS + 1 })
    expect(judgeBenchmarkRoute(late, FIXED_ROUTE_BUDGET_MS, FRAMES)).toMatchObject({
      verdict: 'fail', done: false, elapsedMs: FIXED_ROUTE_BUDGET_MS,
    })
  })

  it('fails an aborted route even when a completed phase ran below the required rate', () => {
    expect(judge({ reportAt: 14_000, aborted: true })).toMatchObject({ verdict: 'fail', done: false })
  })

  it('accounts for setup, readiness, sample, finishing and time outside the phases', () => {
    const result = judge({ reportAt: 14_000 })
    expect(result.rows).toMatchObject([
      { resetWorldMs: 100, setupMs: 100, settleMs: 800, readinessMs: 0, sampleMs: 1500, finishMs: 500, totalMs: 3000, complete: true },
      { resetWorldMs: 100, setupMs: 100, settleMs: 800, readinessMs: 2000, sampleMs: 3000, finishMs: 1000, totalMs: 7000, complete: true },
    ])
    expect(result.outsidePhasesMs).toBe(3000)
    expect(result.elapsedMs).toBe(13_000)
  })

  it('records settlement settle costs on a passing route, including the warm-up pass', () => {
    const warmup = { ...travel, phase: settlement.phase, warmup: true }
    const result = judge({ reportAt: 14_000, phases: [warmup, settlement] })
    expect(result.verdict).toBe('pass')
    const receipt = formatBenchmarkTimings(result, BUDGET).at(-1).slice('benchmark timing route '.length)
    expect(JSON.parse(receipt)).toMatchObject({
      elapsedMs: 13_000,
      settlementSettle: { firstFrameMs: 200, remainingMs: 1400 },
    })
  })

  it('uses the first mounted settlement frame even when an outgoing callback came earlier', () => {
    const active = { ...settlement, firstSettleFrameAt: 6209, firstSceneFrameAt: 6900 }
    expect(judge({ phases: [active] }).rows[0]).toMatchObject({
      firstSettleFrameMs: 700, settleMs: 800, settleFrames: 8,
    })
  })

  it('attributes an in-flight settle through the deadline without crediting its later frames', () => {
    const active = {
      config: 'baseline', phase: settlement.phase, warmup: false,
      startedAt: deadline - 3000, resetEndedAt: deadline - 2500, settleStartedAt: deadline - 2000,
      firstSceneFrameAt: deadline + 1, settledAt: deadline + 800, settleFrames: 8,
    }
    expect(judge({ phases: [travel, active] })).toMatchObject({
      verdict: 'fail',
      reason: 'settlement-standing entry first-frame waits took 2.0 s of 300.0 s',
      settlementSettle: { firstFrameMs: 2000, remainingMs: 0 },
      rows: [
        { complete: true },
        { complete: false, resetWorldMs: 500, setupMs: 500, settleMs: 2000, firstSettleFrameMs: null, settleFrames: null, settleFps: null },
      ],
    })
  })

  it('records an in-flight phase at the deadline without crediting its later frames', () => {
    const active = { ...settlement, sampleEndedAt: deadline + 100, endedAt: deadline + 150 }
    const later = { ...travel, startedAt: deadline + 150 }
    const result = judge({ phases: [travel, active, later] })
    expect(result.rows).toHaveLength(2)
    expect(result.rows[1]).toMatchObject({ complete: false, fps: null, sampleMs: deadline - 9000, finishMs: 0 })
    expect(result.slowest).toMatchObject({ phase: travel.phase, fps: 10 })
    expect(result.outsidePhasesMs + result.rows.reduce((ms, row) => ms + row.totalMs, 0)).toBe(BUDGET)
  })

  it('carries attribution through the suite runner without turning it into check lines', () => {
    const timings = formatBenchmarkTimings(judge(), BUDGET)
    const output = ['PASS  progress modal', ...timings, 'UNMEASURED  fixed-frame route — too slow'].join('\n')
    expect(benchmarkTimingLines(output)).toEqual([
      expect.stringMatching(/^benchmark timing phase .*"phase":"savanna-standing".*"resetWorldMs":100.*"settleFps":10/),
      expect.stringMatching(/^benchmark timing phase .*"phase":"settlement-standing"/),
      expect.stringMatching(/^benchmark timing route .*"verdict":"unmeasured".*"outsidePhasesMs":290000.*"reason":"lane delivers 5\.0 fps/),
    ])
  })
})
