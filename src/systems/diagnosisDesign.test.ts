import { describe, expect, it } from 'vitest'
import { budgetShares, environmentDrift, estimateRefreshHz, interactionBlock, interactionEffect, interleave, seededShuffle, type EnvironmentSample } from './diagnosisDesign'

describe('measurement design', () => {
  it('shuffles deterministically per seed and keeps every item', () => {
    const items = Array.from({ length: 20 }, (_, i) => i)
    expect(seededShuffle(items, 7)).toEqual(seededShuffle(items, 7))
    expect(seededShuffle(items, 7)).not.toEqual(items)
    expect([...seededShuffle(items, 8)].sort((a, b) => a - b)).toEqual(items)
  })

  it('interleaves a baseline every n probes but never as the last entry', () => {
    expect(interleave(['a', 'b', 'c', 'd', 'e'], 2, (k) => `base-${k}`)).toEqual(['a', 'b', 'base-1', 'c', 'd', 'base-2', 'e'])
    expect(interleave(['a', 'b'], 2, (k) => `base-${k}`)).toEqual(['a', 'b'])
  })

  it('reports budget shares at 10/16.7/33.3/50 ms and hitches per minute', () => {
    const shares = budgetShares([5, 12, 20, 40, 60, 150], Array(6).fill(10_000))
    expect(shares.over).toEqual({ 10: 5 / 6, 16.7: 4 / 6, 33.3: 3 / 6, 50: 2 / 6 })
    expect(shares).toMatchObject({ hitches: 1, hitchesPerMinute: 1, sampledMs: 60_000 })
  })

  it('builds a 2x2 block and reads the interaction', () => {
    expect(interactionBlock('a', 'b').arms.map(({ name }) => name)).toEqual(['pair-a+b-a', 'pair-a+b-b', 'pair-a+b-ab'])
    expect(interactionEffect({ base: 10, a: 8, b: 9, ab: 7 })).toMatchObject({ interaction: 0, additive: true })
    expect(interactionEffect({ base: 10, a: 8, b: 8, ab: 8 })).toMatchObject({ interaction: -2, additive: false })
  })

  it('logs refresh, dimensions and clock drift', () => {
    expect(estimateRefreshHz([6.94, 6.95, 6.93, 7.1, 13.9, 6.94])).toBe(144)
    const sample = (cpuReferenceMs: number, width = 1920): EnvironmentSample => ({ at: 0, probe: 'b', canvas: { width, height: 1080 },
      devicePixelRatio: 1, pixelRatio: 1, refreshHz: 60, visibility: 'visible', cpuReferenceMs })
    expect(environmentDrift([sample(2), sample(2.1)]).drifted).toBe(false)
    expect(environmentDrift([sample(2), sample(2.6)])).toMatchObject({ drifted: true })
    expect(environmentDrift([sample(2), sample(2, 1280)])).toMatchObject({ dimensionsChanged: true, drifted: true })
  })
})
