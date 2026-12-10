import { describe, expect, it } from 'vitest'
import { BENCH_PHASES, type BenchRow } from './benchmark'
import { analyseRow, diagnosisAnalysisSection, planPresetFollowUps, screeningRoutes } from './diagnosisAnalysis'
import type { AttributionFrame } from './diagnosisAttribution'
import type { ScreeningRoute } from './diagnosisFollowUps'
import { newDiagnosisRecovery } from './diagnosisRecovery'

const savanna = BENCH_PHASES[0]
const frame = (intervalMs: number, patch: Partial<AttributionFrame> = {}): AttributionFrame => ({
  intervalMs, cpuMs: Math.min(intervalMs, 8), updateMs: 3, submitMs: 4, gpuPasses: [{ name: 'scene', ms: 5 }],
  heapDeltaBytes: 0, overheadMs: 0.1, ...patch,
})

function row(config: string, cost: number, pass = 1, frames: AttributionFrame[] = [frame(cost)]): BenchRow {
  return {
    config, phase: 'savanna-standing', diagnosisPreset: 'high', diagnosisPass: pass,
    frame: { n: frames.length, median: cost, p95: cost, p99: cost, max: cost, fps: 1000 / cost },
    budget: { basis: 'cpu-gpu', gpuPaired: 1, cost: { n: 1, median: cost, p95: cost, p99: cost, max: cost, fps: 1000 / cost },
      above: {}, below: {}, drops: {} },
    analysis: analyseRow('high', frames),
  } as unknown as BenchRow
}

describe('diagnosis analysis', () => {
  it('attributes a row, its budget shares and its hitches with a fix class', () => {
    const analysis = analyseRow('high', [frame(10), frame(20, { cpuMs: 19, updateMs: 15 }), frame(140, { cpuMs: 130, updateMs: 120 })],
      [{ wildlife: 2 }, { wildlife: 4 }])
    expect(analysis.attribution.slowFrames).toBe(2)
    expect(analysis.shares.hitches).toBe(1)
    expect(analysis.hitchFrames).toEqual([expect.objectContaining({ frame: 3, cause: 'game-system', fix: 'spread-frame-work', invisibleFix: true })])
    expect(analysis.systems).toEqual({ wildlife: 3 })
  })

  it('feeds the screening to the follow-up rules and reports them with the remainder', () => {
    const rows = [row('high-baseline', 20), row('high-baseline-middle', 20.4), row('high-baseline-end', 20.2),
      row('sky-last', 17), row('sky-last', 17.2, 2), row('dpr-0.8', 15), row('dpr-0.8', 15.1, 2),
      row('fog-haze-off', 19.9), row('fog-haze-off', 19.95, 2)]
    const recovery = newDiagnosisRecovery(['high'])
    recovery.invalidRows = [{ preset: 'high', phase: 'savanna-standing', probe: 'hide-sea', pass: 1, valid: false, reason: 'readiness-timeout' }]
    const screening = screeningRoutes(rows, recovery, 'high', [savanna], new Map())
    expect(screening[0]).toMatchObject({ baselineCosts: [20, 20.4, 20.2], invalid: [{ probe: 'hide-sea', reason: 'readiness-timeout' }] })
    expect(screening[0].levers.find(({ probe }) => probe === 'sky-last')?.savedMs).toBeCloseTo(20.2 - 17.1)
    const winners = new Map<string, ScreeningRoute['winner']>([
      [savanna.name, { probe: 'dpr-0.8', levers: [], pixelRatio: 0.8 }],
    ])
    const plan = recovery.followUps = { high: planPresetFollowUps(rows, recovery, 'high', [savanna], winners, false) }
    expect(plan.high!.planned.map(({ rule }) => rule)).toEqual(expect.arrayContaining(['invalid-rerun', 'promising-repeat', 'interaction-pair']))
    const section = diagnosisAnalysisSection([...rows, row('sky-last-long', 17, 3)], recovery, 'high', [savanna])
    expect(section.followUps?.planned.find(({ probe }) => probe === 'sky-last-long')).toMatchObject({ measured: true })
    expect(section.followUps?.planned.every(({ reason }) => reason)).toBe(true)
    expect(section.invalidRows).toHaveLength(1)
    expect(section.followUps?.unmeasured).toContainEqual(expect.objectContaining({
      rule: 'winner-second-route', route: 'dense-herd', probe: 'winner-savanna-standing', why: 'Second route is outside this run',
    }))
    expect(section.interactions).toEqual([{ route: 'savanna-standing', pair: 'pair-dpr-0.8+sky-last', complete: false }])
    const completed = diagnosisAnalysisSection([...rows,
      row('pair-dpr-0.8+sky-last-none', 20, 3), row('pair-dpr-0.8+sky-last-a', 15, 3),
      row('pair-dpr-0.8+sky-last-b', 17, 3), row('pair-dpr-0.8+sky-last-ab', 13, 3),
    ], recovery, 'high', [savanna])
    expect(completed.interactions).toEqual([expect.objectContaining({
      route: 'savanna-standing', pair: 'pair-dpr-0.8+sky-last', complete: true, interaction: -1,
    })])
  })

  it('marks a picture-neutral lever that removes hitches as an invisible fix', () => {
    const hitchy = [frame(140, { cpuMs: 130, updateMs: 120 }), frame(10)]
    const rows = [row('high-baseline', 20, 1, hitchy), row('high-baseline-end', 20, 1, hitchy),
      row('terrainBuildBudgetMs', 19, 1, [frame(10), frame(10)]), row('floraDensity', 18, 1, [frame(10), frame(10)])]
    const recovery = newDiagnosisRecovery(['high'])
    recovery.media = [{ preset: 'high', phase: 'savanna-standing', probe: 'terrainBuildBudgetMs', kind: 'still', file: 'high/savanna-standing/terrainBuildBudgetMs.png' }]
    const { hitchFixes, hitches } = diagnosisAnalysisSection(rows, recovery, 'high', [savanna])
    expect(hitches.filter(({ probe }) => probe.startsWith('high-baseline'))).toHaveLength(2)
    expect(hitchFixes).toEqual([
      expect.objectContaining({ probe: 'terrainBuildBudgetMs', invisibleFix: true, needsUserOk: false,
        stills: ['high/savanna-standing/terrainBuildBudgetMs.png'] }),
      expect.objectContaining({ probe: 'floraDensity', invisibleFix: false, needsUserOk: true }),
    ])
  })
})
