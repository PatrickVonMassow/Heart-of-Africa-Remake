import { describe, expect, it } from 'vitest'
import { BENCH_PHASES, frameStats, type BenchRow } from './benchmark'
import { diagnosisLadder, diagnosisPhaseResults } from './diagnosisResults'
import { newDiagnosisRecovery } from './diagnosisRecovery'
import { diagnosisBudget, diagnosisLadderKey, type DiagnosisPreset } from './presetDiagnosis'

const phase = BENCH_PHASES[0]
const lowKey = diagnosisLadderKey('low', phase.name)

/** One sampled frame whose cost (the larger of CPU and GPU time) is `cost`. */
function row(config: string, gpu: number, cost = gpu, preset: DiagnosisPreset = 'low', frame = 100): BenchRow {
  return {
    phase: phase.name, config, frame: frameStats([frame]), cpu: frameStats([cost]), gpu: frameStats([gpu]),
    drawCalls: 1, triangles: 1, sceneTriangles: {}, vsyncLikely: false, diagnosisPreset: preset,
    cadence: { above30Fps: frame < 1000 / 30 ? 1 : 0, below20Fps: frame > 50 ? 1 : 0 },
    budget: diagnosisBudget([cost], [gpu], [frame]),
  }
}

describe('adaptive diagnosis', () => {
  const rows = [
    row('low-baseline', 100), row('low-baseline-middle', 110),
    row('fog-haze-off', 40), row('fog-haze-off', 50), row('sky-last', 60), row('sky-last', 80),
    row('sea-fog-extent', 105), row('sky-clouds-off', 120),
    row('hide-sea', 1), row('dpr-0.5', 1), row('terrain-front-to-back', 1),
  ]

  it('orders measured cumulative stacks by repeat GPU savings and excludes controls and nonpositive savings', () => {
    const ladder = diagnosisLadder(phase, rows, 'low')
    // Neither alternative DPR is below Low's cap.
    expect(ladder.map(({ levers, pixelRatio }) => [levers, pixelRatio])).toEqual(
      [undefined].flatMap((ratio) => [[['fog-haze-off'], ratio], [['fog-haze-off', 'sky-last'], ratio]]),
    )
    expect(diagnosisLadder(phase, rows.map((entry) => ({ ...entry, diagnosisPreset: 'medium' })), 'medium')
      .map(({ pixelRatio }) => pixelRatio)).toEqual([undefined, undefined, 0.6, 0.6, 0.5, 0.5])
  })

  it('uses the warm baseline for savings and keeps a cold result from qualifying', () => {
    const recovery = newDiagnosisRecovery()
    recovery.ladder[lowKey] = diagnosisLadder(phase, rows, 'low')
    const result = diagnosisPhaseResults([
      ...rows.map((entry) => entry.config === 'low-baseline' ? { ...entry, readyTimeout: true } : entry),
      { ...row('stack-1', 18, 18), readyTimeout: true },
    ], recovery, 'low')[0]
    expect(result.rankedSingleLevers.find((x) => x.probe === 'fog-haze-off')?.gpuSavedMs).toBe(65)
    expect(result.ladder[0]).toMatchObject({ fps: null, qualifies: false })
    expect(result.recommended?.probe).not.toBe('stack-1')
    expect(result.drift.readings).toHaveLength(1)
  })

  it('marks page-death resume availability on the affected completeness pass', () => {
    const recovery = newDiagnosisRecovery()
    recovery.storageFailures.push({
      position: { preset: 'low', phase: phase.name, probe: 'hide-sea', stage: 'sample', pass: 2 },
      reason: 'Page-death resume unavailable: both stores failed',
    })
    const [result, otherPhase] = diagnosisPhaseResults(rows, recovery, 'low')
    const passes = result.completeness.filter((entry) => entry.probe === 'hide-sea')
    expect(passes[0].resumeUnavailable).toBeUndefined()
    expect(passes[1].resumeUnavailable).toEqual(['Page-death resume unavailable: both stores failed'])
    expect(otherPhase.completeness.every((entry) => !entry.resumeUnavailable)).toBe(true)
  })

  it('reports drift, both passes, unattempted probes and the smallest stack meeting the low fps target', () => {
    const recovery = newDiagnosisRecovery()
    recovery.ladder[lowKey] = diagnosisLadder(phase, rows, 'low')
    const result = diagnosisPhaseResults([
      ...rows, row('stack-1', 21, 60), row('stack-2', 17, 30), row('stack-1-dpr-0.6', 13, 30),
    ], recovery, 'low')[0]
    expect(result.drift.gpuSpreadMs).toBe(10)
    expect(result.rankedSingleLevers.find((x) => x.probe === 'fog-haze-off')).toMatchObject({
      mean: { gpu: 45 }, gpuSavedMs: 60, passes: [{ gpu: { median: 40 } }, { gpu: { median: 50 } }],
    })
    expect(result.recommended).toMatchObject({ probe: 'stack-2', qualifies: true, target: { met: true, aboveShare: 1 } })
    expect(result.baseline.target).toMatchObject({ met: false, aboveShare: 0, n: 2 })
    expect(result.completeness.find((x) => x.probe === 'dpr-0.4')).toMatchObject({ status: 'skipped', reason: expect.any(String) })
  })

  it('keeps every preset section on its own rows, baselines, ladder and attempts', () => {
    const recovery = newDiagnosisRecovery(['low', 'medium'])
    recovery.ladder[lowKey] = diagnosisLadder(phase, rows, 'low')
    recovery.attempts.push({ preset: 'low', phase: phase.name, probe: 'hide-sea', pass: 1, retry: false,
      stage: 'sample', status: 'measured' })
    const medium = [row('medium-baseline', 8, 8, 'medium'), row('medium-baseline-middle', 9, 9, 'medium'),
      row('fog-haze-off', 6, 6, 'medium')]
    const [low] = diagnosisPhaseResults([...rows, ...medium], recovery, 'low')
    const [mid] = diagnosisPhaseResults([...rows, ...medium], recovery, 'medium')
    expect(low.drift.readings.map(({ config }) => config)).toEqual(['low-baseline', 'low-baseline-middle'])
    expect(mid.drift.readings.map(({ config }) => config)).toEqual(['medium-baseline', 'medium-baseline-middle'])
    expect(mid.rankedSingleLevers.find((x) => x.probe === 'fog-haze-off')).toMatchObject({ gpuSavedMs: 2.5 })
    expect(mid.ladder).toEqual([])
    expect(mid.completeness.find((x) => x.probe === 'hide-sea' && x.pass === 1)?.status).toBe('skipped')
    expect(low.completeness.find((x) => x.probe === 'hide-sea' && x.pass === 1)?.status).toBe('measured')
    // Medium judges against its own 100 fps target: both 8 and 9 ms frames clear it.
    expect(mid.baseline.target).toMatchObject({ met: true, aboveShare: 1, n: 2 })
  })
})

it('retains the measured workloads of both CPU arms and labels the smaller-batch comparison', () => {
  const baseline = { draws: 30, instances: 120, buildBacklog: 0, buildFrames: 0, groups: null }
  const smallerBatches = { draws: 50, instances: 120, buildBacklog: 0, buildFrames: 0, groups: null }
  const [result] = diagnosisPhaseResults([
    { ...row('medium-baseline', 8, 8, 'medium'), diagnosisWork: baseline },
    { ...row('figure-instancing', 10, 10, 'medium'), diagnosisWork: smallerBatches },
  ], newDiagnosisRecovery(['medium']), 'medium')
  expect(result.rankedSingleLevers.find(({ probe }) => probe === 'figure-instancing')).toMatchObject({
    cpuComparison: { baseline: [baseline], variant: [smallerBatches], variantUsesSmallerBatches: true },
    cpuSavedMs: -2,
  })
})
