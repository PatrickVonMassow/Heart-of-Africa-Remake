import { describe, expect, it } from 'vitest'
import { benchmarkTimingLines, formatBenchmarkTimings, judgeBenchmarkRoute } from './benchmark-route.mjs'

const BUDGET = 300_000
const FRAMES = 1440 // With the route's 20% headroom the lane needs 6 fps.
const travel = {
  config: 'baseline', phase: 'savanna-standing', warmup: false,
  startedAt: 2000, resetEndedAt: 2100, settleStartedAt: 2200,
  firstSettleFrameAt: 2300, settledAt: 3000, settleFrames: 8,
  sampleStartedAt: 3000, sampleEndedAt: 4500,
  sampleIntervals: { count: 15, ms: 1500 }, endedAt: 5000,
}
const settlement = {
  config: 'baseline', phase: 'settlement-standing', warmup: false,
  startedAt: 6000, resetEndedAt: 6100, settleStartedAt: 6200,
  firstSettleFrameAt: 6300, settledAt: 7000, settleFrames: 8,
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
  it('uses the slowest measured route phase to judge a timeout', () => {
    expect(judge()).toMatchObject({
      verdict: 'unmeasured', done: false, elapsedMs: BUDGET, needFps: 6,
      reason: expect.stringContaining('lane delivers 5.0 fps'),
      slowest: { config: 'baseline', phase: 'settlement-standing', stage: 'sample', fps: 5 },
    })
  })

  it('uses the completed settle window, including the first frame, on a lane with fast samples', () => {
    const slowSettle = {
      ...travel, config: 'terrain-cap-84', phase: settlement.phase,
      firstSettleFrameAt: 15_000, settledAt: 15_800,
      sampleStartedAt: 16_000, sampleEndedAt: 17_500, endedAt: 18_000,
    }
    const result = judge({ phases: [slowSettle] })
    expect(result).toMatchObject({
      verdict: 'unmeasured',
      reason: expect.stringContaining('terrain-cap-84/settlement-standing, settle'),
      slowest: { config: 'terrain-cap-84', phase: settlement.phase, stage: 'settle', fps: 8000 / 13_600 },
    })
    expect(result.rows[0]).toMatchObject({
      resetWorldMs: 100, settleMs: 13_600, firstSettleFrameMs: 12_800, settleFrames: 8, fps: 10,
    })
  })

  it('keeps a slow synchronous reset out of the frame rate verdict', () => {
    const slowReset = {
      ...travel,
      resetEndedAt: 15_000, settleStartedAt: 15_100, firstSettleFrameAt: 15_200, settledAt: 15_900,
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

  it('attributes an in-flight settle through the deadline without crediting its later frames', () => {
    const active = {
      config: 'baseline', phase: settlement.phase, warmup: false,
      startedAt: deadline - 3000, resetEndedAt: deadline - 2500, settleStartedAt: deadline - 2000,
      firstSettleFrameAt: deadline + 1, settledAt: deadline + 800, settleFrames: 8,
    }
    expect(judge({ phases: [travel, active] })).toMatchObject({
      verdict: 'fail',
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
      expect.stringMatching(/^benchmark timing route .*"verdict":"unmeasured".*"outsidePhasesMs":290000.*"stage":"sample"/),
    ])
  })
})
