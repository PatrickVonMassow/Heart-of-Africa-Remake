import { describe, expect, it } from 'vitest'
import { BENCH_PHASES, frameStats, type BenchRow } from './benchmark'
import { diagnosisLadder, diagnosisPhaseResults } from './diagnosisResults'
import { newDiagnosisRecovery } from './diagnosisRecovery'

const phase = BENCH_PHASES[0]

function row(config: string, gpu: number, frame = 100): BenchRow {
  return {
    phase: phase.name, config, frame: frameStats([frame]), cpu: frameStats([8]), gpu: frameStats([gpu]),
    drawCalls: 1, triangles: 1, sceneTriangles: {}, vsyncLikely: false,
    cadence: { above30Fps: frame < 1000 / 30 ? 1 : 0, below20Fps: frame > 50 ? 1 : 0 },
  }
}

describe('adaptive diagnosis', () => {
  const rows = [
    row('low-baseline', 100), row('low-baseline-middle', 110),
    row('fog-haze-off', 40), row('fog-haze-off', 50), row('sky-last', 60), row('sky-last', 80),
    row('sea-swell-off', 105), row('sky-clouds-off', 120),
    row('hide-sea', 1), row('dpr-0.5', 1), row('terrain-front-to-back', 1),
  ]

  it('orders measured cumulative stacks by repeat GPU savings and excludes controls and nonpositive savings', () => {
    const ladder = diagnosisLadder(phase, rows)
    expect(ladder.map(({ levers, pixelRatio }) => [levers, pixelRatio])).toEqual(
      [undefined, 0.6, 0.5].flatMap((ratio) => [[['fog-haze-off'], ratio], [['fog-haze-off', 'sky-last'], ratio]]),
    )
  })

  it('uses the warm baseline for savings and keeps a cold result from qualifying', () => {
    const recovery = newDiagnosisRecovery()
    recovery.ladder[phase.name] = diagnosisLadder(phase, rows)
    const result = diagnosisPhaseResults([
      ...rows.map((entry) => entry.config === 'low-baseline' ? { ...entry, readyTimeout: true } : entry),
      { ...row('stack-1', 18, 30), readyTimeout: true },
    ], recovery)[0]
    expect(result.rankedSingleLevers.find((x) => x.probe === 'fog-haze-off')?.gpuSavedMs).toBe(65)
    expect(result.ladder[0]).toMatchObject({ fps: null, qualifies: false })
    expect(result.recommended?.probe).not.toBe('stack-1')
    expect(result.drift.readings).toHaveLength(1)
  })

  it('marks page-death resume availability on the affected completeness pass', () => {
    const recovery = newDiagnosisRecovery()
    recovery.storageFailures.push({
      position: { phase: phase.name, probe: 'hide-sea', stage: 'sample', pass: 2 },
      reason: 'Page-death resume unavailable: both stores failed',
    })
    const [result, otherPhase] = diagnosisPhaseResults(rows, recovery)
    const passes = result.completeness.filter((entry) => entry.probe === 'hide-sea')
    expect(passes[0].resumeUnavailable).toBeUndefined()
    expect(passes[1].resumeUnavailable).toEqual(['Page-death resume unavailable: both stores failed'])
    expect(otherPhase.completeness.every((entry) => !entry.resumeUnavailable)).toBe(true)
  })

  it('reports drift, both passes, unattempted probes and the smallest stack meeting both cadence targets', () => {
    const recovery = newDiagnosisRecovery()
    recovery.ladder[phase.name] = diagnosisLadder(phase, rows)
    const result = diagnosisPhaseResults([
      ...rows, row('stack-1', 21, 51), row('stack-2', 17, 29), row('stack-1-dpr-0.6', 13, 30),
    ], recovery)[0]
    expect(result.drift.gpuSpreadMs).toBe(10)
    expect(result.rankedSingleLevers.find((x) => x.probe === 'fog-haze-off')).toMatchObject({
      mean: { gpu: 45 }, gpuSavedMs: 60, passes: [{ gpu: { median: 40 } }, { gpu: { median: 50 } }],
    })
    expect(result.recommended).toMatchObject({ probe: 'stack-2', qualifies: true })
    expect(result.completeness.find((x) => x.probe === 'dpr-0.4')).toMatchObject({ status: 'skipped', reason: expect.any(String) })
  })
})
