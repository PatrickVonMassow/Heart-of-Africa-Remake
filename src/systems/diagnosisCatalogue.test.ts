import { describe, expect, it } from 'vitest'
import { DETAIL_LEVELS, QUALITY_KEYS, QUALITY_PRESETS } from '../config/quality'
import { diagnosisRoutePlan } from './diagnosisRoutes'
import { diagnosisQualityCoverage } from './diagnosisCatalogue'

describe('quality lever catalogue', () => {
  it.each(DETAIL_LEVELS)('has one coverage record per %s quality setting', (preset) => {
    const coverage = diagnosisQualityCoverage(preset)
    expect(coverage.map(({ probe }) => probe)).toEqual(QUALITY_KEYS)
    for (const [index, entry] of coverage.entries()) {
      expect(entry.baseline).toEqual(QUALITY_PRESETS[preset][QUALITY_KEYS[index]])
      if (entry.status === 'measured' || entry.status === 'visual-only') {
        expect(diagnosisRoutePlan(false).some(({ name }) => name === entry.scene)).toBe(true)
        expect(entry.cheaper).not.toEqual(entry.baseline)
      } else {
        expect(entry.reason).toBeTruthy()
      }
    }
  })

  it('distinguishes existing settings, dependencies and deferred work', () => {
    const statuses = (preset: keyof typeof QUALITY_PRESETS) => Object.fromEntries(
      diagnosisQualityCoverage(preset).map(({ probe, status }) => [probe, status]),
    )
    expect(statuses('low')).toMatchObject({
      batchSettlementBuildings: 'no-op', sunShadowResolution: 'dependency-blocked',
      terrainBuildBudgetMs: 'dependency-blocked', waterCalm: 'unwired', wildlifeDensity: 'unwired',
    })
    expect(statuses('medium')).toMatchObject({ ssao: 'no-op', herdGait: 'no-op', bloom: 'measured' })
    expect(statuses('high')).toMatchObject({
      bloom: 'dependency-blocked', sunDiscGain: 'visual-only', springBubbles: 'measured',
      rainDrops: 'measured', pipelineWarmupMaxMs: 'warmup-only',
    })
  })
})
