import { describe, expect, it } from 'vitest'
import { Group, Mesh, Object3D, Scene } from 'three/webgpu'
import { frameStats, type BenchRow } from './benchmark'
import { attributeFrame, splitUncovered, type AttributionFrame } from './diagnosisAttribution'
import { cairoLeverCoverage, cairoLeverRanking, phaseAttribution } from './diagnosisCairo'
import { diagnosisSceneGroup, diagnosisSource } from './diagnosisGroups'
import { classifyDiagnosisGap } from './diagnosisHitches'
import { diagnosisRoute } from './diagnosisRoutes'
import { uploadSummary } from './diagnosisUploads'
import { diagnosisBudget, diagnosisPhasePlan, diagnosisProbeCoverage, type DiagnosisPreset } from './presetDiagnosis'
import { BENCH_PHASES } from './benchmark'

function row(config: string, phase: BenchRow['phase'], cost: number, extra: Partial<BenchRow> = {}, preset: DiagnosisPreset = 'low'): BenchRow {
  return {
    config, phase, frame: frameStats([16.7]), cpu: frameStats([cost]), gpu: frameStats([cost]),
    vsyncLikely: true, drawCalls: 1, triangles: 1, sceneTriangles: {}, diagnosisPreset: preset, diagnosisPass: 1,
    budget: diagnosisBudget([cost], [cost], [16.7]), ...extra,
  }
}

const frame = (extra: Partial<AttributionFrame>): AttributionFrame => ({
  intervalMs: 50, cpuMs: 10, updateMs: 4, submitMs: 5, gpuPasses: [{ name: 'output', ms: 12 }],
  heapDeltaBytes: 0, overheadMs: 0.1, ...extra,
})

describe('Cairo low levers (item B3)', () => {
  it('screens the town levers on both Cairo routes, and names the shadow lever a no-op at low', () => {
    const low = cairoLeverCoverage('low')
    expect(low.probes.map(({ name }) => name)).toEqual(['cairo-building-detail-off', 'cairo-buildings-flat',
      'cairo-figures-50pct', 'cairo-behaviour-every-2', 'cairo-labels-off', 'cairo-batching-off', 'lighting-reduced'])
    expect(low.omitted).toEqual([{ probe: 'cairo-shadows-off', status: 'no-op', reason: 'Sun shadows are off in this preset' }])
    expect(cairoLeverCoverage('high').probes.map(({ name }) => name)).toContain('cairo-shadows-off')
    const walk = diagnosisPhasePlan(diagnosisRoute('settlement-walking')!, 'low').map(({ name }) => name)
    expect(walk).toEqual(expect.arrayContaining(['low-baseline', 'low-baseline-middle', 'cairo-figures-50pct',
      'cairo-behaviour-every-2', 'figureLimbSegments', 'lighting-reduced']))
    expect(walk).not.toContain('hide-terrain')
    const standing = diagnosisProbeCoverage(BENCH_PHASES[3], 'low').probes.map(({ name }) => name)
    expect(standing).toEqual(expect.arrayContaining(['hide-buildings', 'cairo-labels-off', 'cairo-batching-off']))
    expect(standing.filter((name) => name === 'lighting-reduced')).toHaveLength(1)
  })

  it('ranks the levers by frame time saved against each route\'s own baseline', () => {
    const rows = [
      row('low-baseline', 'settlement-walking', 100), row('low-baseline-middle', 'settlement-walking', 110),
      row('cairo-figures-50pct', 'settlement-walking', 80), row('cairo-labels-off', 'settlement-walking', 104),
      row('cairo-batching-off', 'settlement-walking', 130), row('hide-terrain', 'settlement-walking', 10),
      row('low-baseline', 'settlement-standing', 50), row('cairo-figures-50pct', 'settlement-standing', 45),
    ]
    const ranking = cairoLeverRanking(rows, 'low')
    expect(ranking.map(({ route, baselineMs }) => [route, baselineMs])).toEqual([['settlement-standing', 50], ['settlement-walking', 105]])
    expect(ranking[1].levers.map(({ probe, savedMs }) => [probe, savedMs])).toEqual([
      ['cairo-figures-50pct', 25], ['cairo-labels-off', 1], ['cairo-batching-off', -25]])
  })
})

describe('per-phase frame attribution (item B2)', () => {
  it('splits the uncovered interval by GC, compile, presentation wait and the unattributed rest', () => {
    expect(splitUncovered(30, true, true)).toMatchObject({ gcHeapMs: 30, pipelineCompileMs: 0 })
    expect(splitUncovered(30, false, true)).toMatchObject({ pipelineCompileMs: 30, presentationWaitMs: 0 })
    const plain = splitUncovered(30, false, false)
    expect(plain.presentationWaitMs).toBeCloseTo(1000 / 60)
    expect(plain.unattributedMs).toBeCloseTo(30 - 1000 / 60)
    expect(attributeFrame(frame({ intervalMs: 400, compiled: true })).cause).toBe('pipeline-compile')
    expect(attributeFrame(frame({ intervalMs: 400 })).cause).toBe('frame-interval')
  })

  it('names a compile inside a frame gap', () => {
    expect(classifyDiagnosisGap(300, { cpuMs: 20, gpuMs: 20, loaf: [], compiled: true }).cause).toBe('pipeline-compile')
    expect(classifyDiagnosisGap(300, { cpuMs: 200, gpuMs: 20, loaf: [], compiled: true }).cause).toBe('cpu')
  })

  it('charges draws and uploads to the scene group and the nearest named source', () => {
    const scene = new Scene()
    const dressing = Object.assign(new Group(), { name: 'travel-dressing' })
    const herds = Object.assign(new Group(), { name: 'travel-herd-batches' })
    const zebra = new Mesh()
    herds.add(zebra)
    dressing.add(herds)
    const town = new Group()
    town.userData.diagnosisGroup = 'figures'
    const villager = Object.assign(new Object3D(), { name: 'inhabitant 12' })
    town.add(villager)
    scene.add(dressing, town)
    expect([diagnosisSceneGroup(zebra), diagnosisSource(zebra)]).toEqual(['travel-dressing', 'travel-herd-batches'])
    expect([diagnosisSceneGroup(villager), diagnosisSource(villager)]).toEqual(['figures', 'inhabitant'])
    const summary = uploadSummary([
      { group: 'travel-dressing', source: 'travel-herd-batches', kind: 'instance-matrix', bytes: 200_000 },
      { group: 'travel-dressing', source: 'travel-flora-batches', kind: 'geometry', bytes: 40_000 },
      { group: 'travel-terrain', source: 'chunk', kind: 'geometry', bytes: 10_000 },
    ], 10)
    expect(summary.bytesPerFrame).toEqual({ 'travel-dressing': 24_000, 'travel-terrain': 1000 })
    expect(summary.causes[0]).toMatchObject({ source: 'travel-herd-batches', kind: 'instance-matrix', bytesPerFrame: 20_000 })
  })

  it('reads each route\'s baselines into one attribution block', () => {
    const analysis = {
      attribution: { uncoveredMeanMs: { gcHeapMs: 1, pipelineCompileMs: 2, presentationWaitMs: 3, unattributedMs: 4 } },
      systems: { 'place-behaviour': 3, labels: 1 }, cpuMeanMs: { gameSystems: 6, renderSubmit: 7 },
      hitchFrames: [{ cause: 'game-system' }],
    } as unknown as BenchRow['analysis']
    const rows = [
      row('low-baseline', 'settlement-walking', 100, {
        analysis, diagnosisWork: { draws: 9, instances: 0, buildBacklog: null, buildFrames: null,
          groups: { buildings: { draws: 4, triangles: 900 }, figures: { draws: 5, triangles: 2000 } } },
        uploads: { bytesPerFrame: { figures: 512 }, causes: [] },
      }),
      row('cairo-labels-off', 'settlement-walking', 90),
    ]
    const [block] = phaseAttribution(rows, 'low', [diagnosisRoute('settlement-walking')!])
    expect(block).toMatchObject({
      phase: 'settlement-walking', baselines: 1, frameMs: 100,
      groups: [{ group: 'figures', draws: 5, triangles: 2000 }, { group: 'buildings', draws: 4, triangles: 900 }],
      cpu: { gameSystemsMs: 6, renderSubmitMs: 7, systems: [{ system: 'place-behaviour', ms: 3 }, { system: 'labels', ms: 1 }] },
      uploads: { bytesPerFrame: { figures: 512 } },
      uncovered: { gcHeapMs: 1, pipelineCompileMs: 2, presentationWaitMs: 3, unattributedMs: 4 },
      hitchCauses: { 'game-system': 1 },
    })
  })
})

describe('run time up front (item B5)', async () => {
  const { diagnosisExpectedMs, diagnosisFollowUpBudgetMs } = await import('./presetDiagnosis')
  it('expects one Low run within the earlier ~2.5 h on the slow reference PC', () => {
    const low = diagnosisExpectedMs(['low'], false)
    expect(low).toBeGreaterThan(90 * 60_000)
    expect(low).toBeLessThanOrEqual(150 * 60_000)
    expect(diagnosisExpectedMs(['low', 'medium'], false)).toBeGreaterThan(low)
  })

  it('gives the follow-up stage only what the run budget leaves', () => {
    expect(diagnosisFollowUpBudgetMs(false, 0, 60 * 60_000)).toBe(45 * 60_000)
    expect(diagnosisFollowUpBudgetMs(false, 0, 130 * 60_000)).toBe(20 * 60_000)
    expect(diagnosisFollowUpBudgetMs(false, 0, 160 * 60_000)).toBe(0)
    expect(diagnosisFollowUpBudgetMs(false, 1, 160 * 60_000)).toBe(45 * 60_000)
  })
})
