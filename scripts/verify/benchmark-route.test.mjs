import { describe, expect, it } from 'vitest'
import { benchmarkTimingLines, formatBenchmarkTimings, judgeBenchmarkRoute } from './benchmark-route.mjs'

const BUDGET = 300_000
const FRAMES = 1440 // With the route's 20% headroom the lane needs 6 fps.
const travel = {
  config: 'baseline', phase: 'savanna-standing', warmup: false,
  startedAt: 2000, settledAt: 3000, sampleStartedAt: 3000, sampleEndedAt: 4500,
  sampleIntervals: { count: 15, ms: 1500 }, endedAt: 5000,
}
const settlement = {
  config: 'baseline', phase: 'settlement-standing', warmup: false,
  startedAt: 6000, settledAt: 7000, sampleStartedAt: 9000, sampleEndedAt: 12_000,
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
      slowest: { config: 'baseline', phase: 'settlement-standing', fps: 5 },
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
      { resetAndSettleMs: 1000, readinessMs: 0, sampleMs: 1500, finishMs: 500, totalMs: 3000, complete: true },
      { resetAndSettleMs: 1000, readinessMs: 2000, sampleMs: 3000, finishMs: 1000, totalMs: 7000, complete: true },
    ])
    expect(result.outsidePhasesMs).toBe(3000)
    expect(result.elapsedMs).toBe(13_000)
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
      expect.stringMatching(/^benchmark timing phase .*"phase":"savanna-standing"/),
      expect.stringMatching(/^benchmark timing phase .*"phase":"settlement-standing"/),
      expect.stringMatching(/^benchmark timing route .*"verdict":"unmeasured".*"outsidePhasesMs":290000/),
    ])
  })
})
