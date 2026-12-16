import { analyseRow } from './diagnosisAnalysis'
import { newDiagnosisRecovery } from './diagnosisRecovery'
import { describe, expect, it } from 'vitest'
import { BENCH_PHASES, frameStats, type BenchRow } from './benchmark'
import { DIAGNOSIS_FPS_LEVELS, DIAGNOSIS_FPS_TARGETS } from '../config/balance'
import { QUALITY_PRESETS } from '../config/quality'
import {
  DIAGNOSIS_REPORT_KEY, diagnosisBaseline, diagnosisBudget, diagnosisCadence, diagnosisEndBaseline, diagnosisFpsLine,
  diagnosisFrameCounts, diagnosisPhasePlan, diagnosisPresetOrder, diagnosisProbeCoverage, diagnosisProbes, diagnosisProgress, diagnosisReadinessFrames,
  diagnosisReportJson, diagnosisTargetCheck, diagnosisTargetText, readDiagnosisCheckpoint, recordDiagnosisGap,
  saveDiagnosisCheckpoint, simpleMaterialNoOp, type DiagnosisGap, type DiagnosisPosition, type DiagnosisPreset,
} from './presetDiagnosis'

const [savanna, desert, driving, cairo] = BENCH_PHASES

function row(config: string, phase: BenchRow['phase'], cost: number, preset: DiagnosisPreset = 'low'): BenchRow {
  return {
    config, phase, frame: frameStats([16.7]), cpu: frameStats([cost]), gpu: frameStats([cost]),
    vsyncLikely: true, drawCalls: 1, triangles: 1, sceneTriangles: {}, diagnosisPreset: preset,
    budget: diagnosisBudget([cost], [cost], [16.7]),
  }
}

const metrics: Parameters<typeof diagnosisReportJson>[0] = {
  app: 'HOA', short: true, seed: 1, day: 181, dt: 1 / 60, frames: diagnosisFrameCounts(true),
  env: {
    userAgent: 'test', backend: 'webgpu', adapter: 'test', viewport: { width: 800, height: 600 },
    devicePixelRatio: 1, build: 'test', commit: 'test', startedAt: '2026-12-07',
  },
  gpuTiming: { available: true, reason: '' }, durationMs: 2000, rows: [],
}

describe('preset diagnosis plan', () => {
  it('plans single levers, whole combinations and a floor for all four phases', () => {
    const travel = diagnosisProbes(savanna, 'low')
    expect(diagnosisProbes(desert, 'low').map(({ name }) => name)).toContain('sea-fog-extent')
    expect(diagnosisProbes(driving, 'low').map(({ name }) => name)).toContain('terrainBaseScale')
    expect(cairo.placeId).toBe('cairo')
    expect(travel.map((probe) => probe.name)).toEqual(expect.arrayContaining([
      'low-baseline', 'hide-terrain', 'hide-dressing', 'hide-sea', 'hide-sky', 'hide-landmarks',
      'hide-natural-sites', 'hide-rivers', 'hide-figures', 'flat-terrain', 'flat-sea', 'offscreenBehaviourInterval',
      'dpr-0.45', 'dpr-0.4', 'fog-haze-off', 'lighting-reduced', 'canvas-post-off', 'empty-scene',
      'dpr-0.6-fog-canvas', 'dpr-0.5-flat-terrain-lighting', 'sea-after-opaque', 'terrain-front-to-back',
      'sky-last', 'water-octaves-1', 'terrain-front-side', 'river-detail-off',
    ]))
    expect(diagnosisProbes(cairo, 'low').filter((probe) => probe.hide).map((probe) => probe.hide)).toEqual([
      'terrain', 'dressing', 'sky', 'buildings', 'figures',
    ])
  })

  it('gives every preset its own baselines and measures the detailed levers only where they exist', () => {
    for (const preset of ['medium', 'high'] as const) {
      const plan = diagnosisPhasePlan(savanna, preset)
      const baselines = plan.filter((probe) => probe.kind === 'baseline').map((probe) => probe.name)
      expect(baselines.slice(0, 2)).toEqual([`${preset}-baseline`, `${preset}-baseline-i1`])
      expect(baselines).toContain(`${preset}-baseline-middle`)
      expect(new Set(baselines).size).toBe(baselines.length)
      expect(diagnosisEndBaseline(preset).name).toBe(`${preset}-baseline-end`)
      expect(plan.map((probe) => probe.name)).toEqual(expect.arrayContaining([
        'terrain-biplanar-off', 'terrain-lambert', 'sea-swell-off', 'sea-bathymetry-constant', 'dpr-0.5',
      ]))
      expect(diagnosisProbeCoverage(savanna, preset).omitted).toEqual([])
    }
    const low = diagnosisProbeCoverage(savanna, 'low').omitted
    expect(low).toContainEqual({ probe: 'dpr-0.5', status: 'no-op', reason: 'At or above the low DPR cap' })
    expect(low.map(({ probe }) => probe)).toEqual(expect.arrayContaining(['terrain-biplanar-off', 'sea-swell-off']))
    expect(diagnosisProbeCoverage(cairo, 'low').omitted.map(({ probe }) => probe)).toEqual(['dpr-0.9', 'dpr-0.8', 'dpr-0.7', 'dpr-0.6', 'dpr-0.5', 'cairo-shadows-off'])
  })

  it('runs the selected presets cheapest first and ignores unknown names', () => {
    expect(diagnosisPresetOrder(['high', 'low', 'high', 'ultra'])).toEqual(['low', 'high'])
  })

  it('budgets 60 samples per probe and estimates every selected preset from the remaining plan', () => {
    expect(diagnosisFrameCounts(false).sample).toBe(60)
    const recovery = newDiagnosisRecovery()
    const initial = diagnosisProgress(false, recovery, 0)
    expect(initial.framesTotal).toBeGreaterThan(76 * 67)
    expect(initial.remainingMs).toBe(initial.configCount * 18_000)
    expect(diagnosisProgress(true, recovery, 0).remainingMs).toBeLessThan(initial.remainingMs)
    const both = diagnosisProgress(false, newDiagnosisRecovery(['low', 'medium']), 0)
    expect(both.configCount).toBeGreaterThan(2 * initial.configCount - 1)
    recovery.attempts.push({ preset: 'low', phase: 'savanna-standing', probe: diagnosisBaseline('low'), pass: 1,
      retry: false, stage: 'sample', status: 'measured' })
    recovery.ladder['low/savanna-standing'] = []
    const resumed = diagnosisProgress(false, recovery, 12_000)
    expect(resumed.framesTotal).toBeLessThan(initial.framesTotal)
    expect(resumed.framesDone).toBe(67)
    expect(resumed.remainingMs).toBe((resumed.configCount - 1) * 12_000)
  })
  it('includes extra follow-up samples in the total, in-flight estimate and completed attempts', () => {
    const recovery = newDiagnosisRecovery()
    const before = diagnosisProgress(true, recovery, 0)
    recovery.followUps = { low: { budgetMs: 120_000, estimateMsPerProbe: 1000, unmeasured: [], planned: [{
      rule: 'promising-repeat', route: 'savanna-standing', reason: 'savings',
      probe: { name: 'sky-last-long', pass: 3, sampleFactor: 3 },
    }] } }
    const { settle, sample } = diagnosisFrameCounts(true)
    const length = settle + sample * 3
    expect(diagnosisProgress(true, recovery, 0, length - 1)).toMatchObject({
      framesTotal: before.framesTotal + length, framesDone: length - 1, remainingMs: before.remainingMs + 167,
    })
    recovery.attempts.push({ preset: 'low', phase: 'savanna-standing', probe: 'sky-last-long',
      pass: 3, retry: false, stage: 'sample', status: 'errored' })
    expect(diagnosisProgress(true, recovery, 1000)).toMatchObject({ framesTotal: before.framesTotal + length * 2, framesDone: length })
    recovery.attempts.push({ ...recovery.attempts[0], retry: true, status: 'measured' })
    expect(diagnosisProgress(true, recovery, 2000)).toMatchObject({ framesTotal: before.framesTotal + length * 2, framesDone: length * 2 })
  })

})

it('plans no detailed-terrain lever on the Low travel route with its simple terrain', () => {
  const names = diagnosisProbes(savanna, 'low').map((probe) => probe.name)
  for (const lever of ['terrain-biplanar-off', 'terrain-detail-normals-off', 'terrain-splat-two', 'terrain-season-off', 'terrain-lambert']) {
    expect(simpleMaterialNoOp('low', lever)).toBe(true)
    expect(simpleMaterialNoOp('medium', lever)).toBe(false)
    expect(names).not.toContain(lever)
  }
  expect(names).toContain('terrain-front-side')
})

it('plans no detailed-sea lever and no probe at the Low dpr cap on the travel route', () => {
  const names = diagnosisProbes(savanna, 'low').map((probe) => probe.name)
  for (const lever of ['sea-swell-off', 'sea-ripple-off', 'sea-foam-noise-off', 'sea-worley-off', 'sea-bathymetry-constant']) {
    expect(simpleMaterialNoOp('low', lever)).toBe(true)
    expect(names).not.toContain(lever)
  }
  expect(names).toEqual(expect.arrayContaining(['sea-fog-extent', 'water-octaves-1']))
  expect(names).not.toContain('sea-segments-60')
  expect(names).not.toContain(`dpr-${QUALITY_PRESETS.low.dprCap}`)
})

describe('diagnosis frame rates', () => {
  it('counts frame intervals strictly above 30 fps and below 20 fps on the wall clock', () => {
    expect(diagnosisCadence([9, 33, 1000 / 30, 45, 50, 51, 500])).toEqual({ above30Fps: 2, below20Fps: 2 })
  })

  it('judges each frame on the larger of CPU and GPU time and falls back to the wall interval', () => {
    const budget = diagnosisBudget([4, 12, 3], [9, 5, null], [16.7, 16.7, 120])
    expect(budget).toMatchObject({ basis: 'mixed', gpuPaired: 2, cost: { n: 3, median: 12 } })
    expect(budget.above).toEqual({ 100: 1, 60: 2, 30: 2 })
    expect(budget.below).toEqual({ 60: 1, 30: 1, 20: 1 })
    expect(budget.drops).toEqual({ 10: 1, 5: 0 })
    expect(diagnosisBudget([4], [5], [16.7]).basis).toBe('cpu-gpu')
    expect(diagnosisBudget([4], [null], [16.7]).basis).toBe('wall')
  })

  it('states median, p95, p99, shares and drops in fps with the wall clock labelled apart', () => {
    const line = diagnosisFpsLine(diagnosisBudget([5, 5, 8, 20], [4, 4, 4, 4], [16.7, 16.7, 16.7, 16.7]), 60)
    expect(line).toContain('fps median (')
    expect(line).toMatch(/p95 \d+\.\d fps · p99 \d+\.\d fps/)
    expect(line).toContain('75.0 % / 75.0 % / 100.0 % above 100 / 60 / 30 fps')
    expect(line).toContain('0 drops below 10 fps · 0 drops below 5 fps')
    expect(line).toContain('cpu-gpu cost · wall clock 60.0 fps')
  })

  it('checks every preset against its own fps target, hitch limits included', () => {
    const frames = (ms: number[]) => diagnosisBudget(ms, ms, ms)
    const medium = [...Array(92).fill(8), ...Array(7).fill(12), 20]
    expect(diagnosisTargetCheck('medium', [frames(medium)])).toMatchObject({ met: true, aboveShare: 0.92, belowShare: 0.01 })
    expect(diagnosisTargetCheck('medium', [frames([...medium.slice(1), 150])])).toMatchObject({ met: false, dropsBelow10: 1 })
    const high = [...Array(95).fill(14), ...Array(4).fill(20), 150]
    expect(diagnosisTargetCheck('high', [frames(high)])).toMatchObject({ met: true, dropsBelow10: 1 })
    expect(diagnosisTargetCheck('high', [frames([...high.slice(1), 250])])).toMatchObject({ met: false, dropsBelow5: 1 })
    expect(diagnosisTargetCheck('low', [frames([30, 30, 40, 60])])).toMatchObject({ met: false, belowShare: 0.25 })
    expect(diagnosisTargetCheck('low', [])).toBeNull()
    expect(diagnosisTargetText('medium')).toBe('≥ 90.0 % above 100 fps, ≤ 1.0 % below 60 fps, no drop below 10 fps')
    expect(diagnosisTargetText('high')).toBe('≥ 90.0 % above 60 fps, ≤ 1.0 % below 30 fps, at most 1 drop below 10 fps, none below 5 fps')
  })

  it('reports at the levels every target is judged on', () => {
    for (const target of Object.values(DIAGNOSIS_FPS_TARGETS)) {
      expect(DIAGNOSIS_FPS_LEVELS.above).toContain(target.aboveFps)
      expect(DIAGNOSIS_FPS_LEVELS.below).toContain(target.belowFps)
    }
  })
})

describe('preset diagnosis report', () => {
  it('writes one section per preset with its fps lines and target check', () => {
    const position: DiagnosisPosition = { preset: 'medium', phase: savanna.name, probe: 'hide-terrain', stage: 'sample' }
    const gaps: DiagnosisGap[] = []
    // The gap line is the 100 ms hitch line: 100 ms is no gap, 110 ms is.
    recordDiagnosisGap(gaps, position, 2, 100)
    recordDiagnosisGap(gaps, position, 3, 110)
    const rows = [row('low-baseline', savanna.name, 40), row('medium-baseline', savanna.name, 8, 'medium'),
      row('hide-terrain', savanna.name, 6, 'medium')]
    const recovery = newDiagnosisRecovery(['low', 'medium'])
    const parsed = JSON.parse(diagnosisReportJson({ ...metrics, rows }, 'completed', null, gaps, null, recovery))
    expect(parsed).toMatchObject({ kind: 'preset-diagnosis', presets: ['low', 'medium'] })
    expect(parsed.sections.map(({ preset }: { preset: string }) => preset)).toEqual(['low', 'medium'])
    expect(parsed.sections[1]).toMatchObject({ presetValues: QUALITY_PRESETS.medium, target: { aboveFps: 100 } })
    expect(parsed.sections[1].plan[0].probes[0].name).toBe('medium-baseline')
    expect(parsed.sections[1].phases[0].baseline.budget.cost.median).toBe(8)
    expect(parsed.gaps).toEqual([{ ...position, frame: 3, ms: 110 }])
    expect(parsed.summary).toContain('medium preset · target ≥ 90.0 % above 100 fps, ≤ 1.0 % below 60 fps, no drop below 10 fps')
    expect(parsed.summary).toContain(
      'savanna-standing · medium baseline · 125.0 fps median (8.00 ms) · p95 125.0 fps · p99 125.0 fps · ' +
      '100.0 % / 100.0 % / 100.0 % above 100 / 60 / 30 fps · 0 drops below 10 fps · 0 drops below 5 fps · ' +
      'cpu-gpu cost · wall clock 59.9 fps')
    expect(parsed.summary).toContain('savanna-standing · target met at the baseline · 100.0 % above 100 fps · ' +
      '0.0 % below 60 fps · 0 drops below 10 fps · 0 drops below 5 fps')
    expect(parsed.summary).toContain('savanna-standing · target missed at the baseline · 0.0 % above 30 fps · ' +
      '0.0 % below 20 fps · 0 drops below 10 fps · 0 drops below 5 fps')
    expect(parsed.summary).toContain('desert-standing · medium baseline not measured')
    expect(parsed.summary).toContain('medium · 0 hitches attributed (0 without a known fix class) · 0 picture-neutral hitch fixes · 0 visible ones need the user\'s OK')
    expect(parsed.sections[0].analysis).toMatchObject({ routes: ['savanna-standing', 'desert-standing', 'savanna-driving', 'settlement-standing'],
      followUps: null, invalidRows: [], budgetLinesMs: [10, 16.7, 33.3, 50] })
  })

  it.each(['escape', 'device-loss', 'error'] as const)('keeps completed rows in the %s checkpoint', (reason) => {
    const position: DiagnosisPosition = { preset: 'high', phase: savanna.name, probe: 'flat-terrain', stage: 'settle' }
    const rows = [row('high-baseline', savanna.name, 12, 'high')]
    const partial = { ...metrics, rows }
    const abort = { ...position, reason, detail: 'test interruption' }
    const recovery = newDiagnosisRecovery(['high'])
    saveDiagnosisCheckpoint(localStorage, diagnosisReportJson(partial, 'running', position, [], null, recovery))
    expect(JSON.parse(localStorage.getItem(DIAGNOSIS_REPORT_KEY)!).rows).toEqual(rows)
    saveDiagnosisCheckpoint(localStorage, diagnosisReportJson(partial, 'aborted', position, [], abort, recovery))
    const file = readDiagnosisCheckpoint(localStorage)
    expect(file).toMatchObject({ diagnosis: true, recovered: true, aborted: true })
    expect(file!.filename.startsWith('hoa-preset-diagnosis-')).toBe(true)
    const saved = JSON.parse(file!.json)
    expect(saved).toMatchObject({ rows, aborted: true, abort })
    expect(saved.summary).toContain(`Stopped at high / ${savanna.name} / flat-terrain / settle (${reason}): test interruption`)
    localStorage.removeItem(DIAGNOSIS_REPORT_KEY)
  })

  it('does not reopen a report from before the preset dimension', () => {
    localStorage.setItem(DIAGNOSIS_REPORT_KEY, JSON.stringify({ kind: 'low-preset-diagnosis', env: { backend: 'webgpu', startedAt: '2026-12-07' } }))
    expect(readDiagnosisCheckpoint(localStorage)).toBeNull()
    localStorage.removeItem(DIAGNOSIS_REPORT_KEY)
  })
})

it('plans reduced post passes and CPU overrides only where active', () => {
  expect(diagnosisProbes(cairo, 'high')).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'ssao-half-resolution', render: { ssaoScale: 0.5 } }),
    expect.objectContaining({ name: 'bloom-half-resolution', render: { bloomScale: 0.25 } }),
    expect.objectContaining({ name: 'batchSettlementBuildings', quality: { batchSettlementBuildings: true }, cpu: true }),
  ]))
  expect(diagnosisProbes(cairo, 'high').map(({ name }) => name)).not.toContain('bloom')
  expect(diagnosisProbes(cairo, 'medium').map(({ name }) => name)).not.toContain('ssao-half-resolution')
  expect(diagnosisProbes(driving, 'medium')).toContainEqual(
    expect.objectContaining({ name: 'terrainBuildBudgetMs', quality: { terrainBuildBudgetMs: 1.5 }, cpu: true }),
  )
})

it('plans the high sun disc change exactly once as a visual-only probe', () => {
  const probes = diagnosisPhasePlan(cairo, 'high').filter(({ name }) => name === 'sunDiscGain')
  expect(probes).toEqual([expect.objectContaining({ pass: 1, visualOnly: true, quality: { sunDiscGain: 2 } })])
})

it('allows the WebGL 2 program release queue to drain for split batches', () => {
  const probe = diagnosisProbes(savanna, 'medium').find(({ name }) => name === 'dressing-instancing')!
  expect(diagnosisReadinessFrames(180, true, probe)).toBe(720)
  expect(diagnosisReadinessFrames(180, false, probe)).toBe(180)
  expect(diagnosisReadinessFrames(180, true, { name: 'medium-baseline' })).toBe(180)
})

it('prints the route budget and attribution from a valid alternate baseline', () => {
  const opening = { ...row('low-baseline', savanna.name, 16), readyTimeout: true }
  const middle = { ...row('low-baseline-middle', savanna.name, 18),
    analysis: analyseRow('low', [{ intervalMs: 50, cpuMs: 40, updateMs: 35, submitMs: 5,
      gpuPasses: null, heapDeltaBytes: null, overheadMs: 0.1 }]) }
  const recovery = newDiagnosisRecovery(['low'])
  const detail = { ...row('low-baseline-detail', savanna.name, 50), diagnosisPass: 3 }
  const { summary, sections } = JSON.parse(diagnosisReportJson({ ...metrics, rows: [opening, middle, detail] },
    'completed', null, [], null, recovery))
  expect(sections[0].phases[0].drift.readings.map(({ config }: BenchRow) => config)).toEqual(['low-baseline-middle'])
  expect(summary.find((line: string) => line.startsWith('savanna-standing · budget'))).toContain('game systems 1')
})
