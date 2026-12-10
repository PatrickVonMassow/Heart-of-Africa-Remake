// The benchmark's entry points (point 280). A single function key was the sole
// way in, and on the user's machine that key never reached the page at all —
// so the paths that cannot be intercepted are pinned here.
import { describe, it, expect } from 'vitest'
import { benchmarkFromUrl, startBenchmarkSafely } from './startBenchmark'
import { useUi } from '../state/ui'

describe('benchmark URL entry point', () => {
  it('does not start when the parameter is absent', () => {
    expect(benchmarkFromUrl('')).toEqual({ start: false, short: false })
    expect(benchmarkFromUrl('?lang=de')).toEqual({ start: false, short: false })
  })

  it('starts on the plain parameter, however it is written', () => {
    expect(benchmarkFromUrl('?bench=1').start).toBe(true)
    expect(benchmarkFromUrl('?bench=').start).toBe(true) // a bare ?bench= still means "run it"
    expect(benchmarkFromUrl('?lang=de&bench=1').start).toBe(true)
  })

  it('takes the short sampling only when asked for it', () => {
    expect(benchmarkFromUrl('?bench=short')).toEqual({ start: true, short: true })
    expect(benchmarkFromUrl('?bench=1').short).toBe(false)
  })

  it('an explicit off value does not start it', () => {
    // So a link can carry the parameter without firing — the automated check
    // and a shared URL both need to be able to say "no".
    expect(benchmarkFromUrl('?bench=0').start).toBe(false)
    expect(benchmarkFromUrl('?bench=false').start).toBe(false)
  })
})

it('offers a downloadable failure report when F8 has no renderer', async () => {
  try {
    await startBenchmarkSafely({ short: true })
    const file = useUi.getState().benchReport
    expect(file).toMatchObject({ aborted: true, filename: expect.stringMatching(/^hoa-bench-.*-unknown\.json$/) })
    expect(JSON.parse(file!.json)).toMatchObject({
      kind: 'render-benchmark', short: true, rows: [],
      issues: [{ status: 'aborted', stage: 'setup', reason: expect.any(String),
        config: null, phase: null, lastGoodFrameMs: null, deviceLost: null }],
    })
  } finally {
    useUi.getState().setBenchReport(null)
  }
})
