import { newDiagnosisRecovery } from './diagnosisRecovery'
import { describe, expect, it } from 'vitest'
import { BENCH_PHASES, frameStats, type BenchRow } from './benchmark'
import { QUALITY_PRESETS } from '../config/quality'
import {
  DIAGNOSIS_BASELINE, LOW_DIAGNOSIS_CHECKPOINT, diagnosisCadence, diagnosisFrameCounts, diagnosisProgress,
  diagnosisProbes, diagnosisReportJson, lowSimpleMaterialNoOp, readDiagnosisCheckpoint, recordDiagnosisGap, saveDiagnosisCheckpoint,
  type DiagnosisGap, type DiagnosisPosition,
} from './presetDiagnosis'

const [savanna, desert, driving, cairo] = BENCH_PHASES

function row(config: string, phase: BenchRow['phase'], frame: number, cpu: number, gpu?: number): BenchRow {
  return {
    config, phase, frame: frameStats([frame]), cpu: frameStats([cpu]), gpu: gpu === undefined ? null : frameStats([gpu]),
    vsyncLikely: false, drawCalls: 1, triangles: 1, sceneTriangles: {},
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

describe('low-preset diagnosis', () => {
  it('plans single levers, whole combinations and a floor for all four phases', () => {
    const travel = diagnosisProbes(savanna)
    expect(diagnosisProbes(desert)).toEqual(travel)
    expect(diagnosisProbes(driving)).toEqual(travel)
    expect(cairo.placeId).toBe('cairo')
    expect(travel.map((probe) => probe.name)).toEqual(expect.arrayContaining([
      DIAGNOSIS_BASELINE, 'hide-terrain', 'hide-dressing', 'hide-sea', 'hide-sky', 'hide-landmarks',
      'hide-natural-sites', 'hide-rivers', 'hide-figures', 'flat-terrain', 'flat-sea', 'dpr-0.7', 'dpr-0.6',
      'dpr-0.45', 'dpr-0.4', 'fog-haze-off', 'lighting-reduced', 'canvas-post-off', 'empty-scene',
      'dpr-0.6-fog-canvas', 'dpr-0.5-flat-terrain-lighting', 'sea-after-opaque', 'terrain-front-to-back',
      'sky-last', 'water-octaves-1', 'terrain-front-side', 'river-detail-off',
    ]))
    expect(diagnosisProbes(cairo).filter((probe) => probe.hide).map((probe) => probe.hide)).toEqual([
      'terrain', 'dressing', 'sky', 'buildings', 'figures',
    ])
  })

  it('budgets 60 samples per probe and estimates from the remaining plan and elapsed time', () => {
    expect(diagnosisFrameCounts(false).sample).toBe(60)
    const recovery = newDiagnosisRecovery()
    const initial = diagnosisProgress(false, recovery, 0)
    expect(initial.framesTotal).toBeGreaterThan(76 * 67)
    expect(initial.remainingMs).toBe(initial.configCount * 18_000)
    expect(diagnosisProgress(true, recovery, 0).remainingMs).toBeLessThan(initial.remainingMs)
    recovery.attempts.push({ phase: 'savanna-standing', probe: DIAGNOSIS_BASELINE, pass: 1,
      retry: false, stage: 'sample', status: 'measured' })
    recovery.ladder['savanna-standing'] = []
    const resumed = diagnosisProgress(false, recovery, 12_000)
    expect(resumed.framesTotal).toBeLessThan(initial.framesTotal)
    expect(resumed.framesDone).toBe(67)
    expect(resumed.remainingMs).toBe((resumed.configCount - 1) * 12_000)
  })

  it('counts frame intervals strictly above 30 fps and below 20 fps', () => {
    expect(diagnosisCadence([9, 33, 1000 / 30, 45, 50, 51, 500])).toEqual({ above30Fps: 2, below20Fps: 2 })
  })

  it('ranks measured results against each phase baseline and records frame gaps', () => {
    const position: DiagnosisPosition = { phase: savanna.name, probe: 'hide-terrain', stage: 'sample' }
    const gaps: DiagnosisGap[] = []
    recordDiagnosisGap(gaps, position, 2, 500)
    recordDiagnosisGap(gaps, position, 3, 510)
    const rows = [
      row(DIAGNOSIS_BASELINE, savanna.name, 150, 30, 120),
      row('hide-terrain', savanna.name, 100, 25),
      row('dpr-0.6-fog-canvas', savanna.name, 40, 35, 25),
      row(DIAGNOSIS_BASELINE, desert.name, 200, 20, 180),
      row('hide-terrain', desert.name, 250, 12, 190),
    ]
    const parsed = JSON.parse(diagnosisReportJson({ ...metrics, rows }, 'completed', null, gaps, null))
    expect(parsed.ranking[0].probes).toMatchObject([
      { probe: 'dpr-0.6-fog-canvas', frameSavedMs: 110, cpuSavedMs: -5, gpuSavedMs: 95, resultingFps: 25 },
      { probe: 'hide-terrain', frameSavedMs: 50, gpuSavedMs: null },
      { probe: DIAGNOSIS_BASELINE, frameSavedMs: 0 },
    ])
    expect(parsed.ranking[1].probes[1]).toMatchObject({ probe: 'hide-terrain', frameSavedMs: -50, resultingFps: 4 })
    expect(parsed.gaps).toEqual([{ ...position, frame: 3, ms: 510 }])
    expect(parsed.summary).toContain('dpr-0.6-fog-canvas → 110.00 / 25.0 / -5.00 / 95.00')
  })

  it.each(['escape', 'device-loss', 'error'] as const)('keeps completed rows in the %s checkpoint', (reason) => {
    const position: DiagnosisPosition = { phase: savanna.name, probe: 'flat-terrain', stage: 'settle' }
    const rows = [row(DIAGNOSIS_BASELINE, savanna.name, 150, 30, 120)]
    const partial = { ...metrics, rows }
    const abort = { ...position, reason, detail: 'test interruption' }
    saveDiagnosisCheckpoint(localStorage, diagnosisReportJson(partial, 'running', position, [], null))
    expect(JSON.parse(localStorage.getItem(LOW_DIAGNOSIS_CHECKPOINT)!).rows).toEqual(rows)
    saveDiagnosisCheckpoint(localStorage, diagnosisReportJson(partial, 'aborted', position, [], abort))
    const file = readDiagnosisCheckpoint(localStorage)
    expect(file).toMatchObject({ diagnosis: true, recovered: true, aborted: true })
    const saved = JSON.parse(file!.json)
    expect(saved).toMatchObject({ rows, aborted: true, abort })
    expect(saved.summary).toContain(`Stopped at ${savanna.name} / flat-terrain / settle (${reason}): test interruption`)
    localStorage.removeItem(LOW_DIAGNOSIS_CHECKPOINT)
  })
})

it('plans no detailed-terrain lever on the Low travel route with its simple terrain', () => {
  const travel = BENCH_PHASES.find((phase) => !phase.placeId)!
  const names = diagnosisProbes(travel).map((probe) => probe.name)
  for (const lever of ['terrain-biplanar-off', 'terrain-detail-normals-off', 'terrain-splat-two', 'terrain-season-off', 'terrain-lambert']) {
    expect(lowSimpleMaterialNoOp(lever)).toBe(true)
    expect(names).not.toContain(lever)
  }
  expect(names).toContain('terrain-front-side')
})

it('plans no detailed-sea lever and no probe at the Low dpr cap on the travel route', () => {
  const travel = BENCH_PHASES.find((phase) => !phase.placeId)!
  const names = diagnosisProbes(travel).map((probe) => probe.name)
  for (const lever of ['sea-swell-off', 'sea-ripple-off', 'sea-foam-noise-off', 'sea-worley-off', 'sea-bathymetry-constant']) {
    expect(lowSimpleMaterialNoOp(lever)).toBe(true)
    expect(names).not.toContain(lever)
  }
  expect(names).toEqual(expect.arrayContaining(['sea-fog-extent', 'sea-segments-60', 'water-octaves-1']))
  expect(names).not.toContain(`dpr-${QUALITY_PRESETS.low.dprCap}`)
})
