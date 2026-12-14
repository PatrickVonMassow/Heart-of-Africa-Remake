import { describe, expect, it } from 'vitest'
import { attributeFrame, attributeHitch, markHitchFixes, summarizeAttribution, type AttributionFrame } from './diagnosisAttribution'

const frame = (patch: Partial<AttributionFrame>): AttributionFrame => ({
  intervalMs: 16, cpuMs: 8, updateMs: 3, submitMs: 4, gpuPasses: [{ name: 'scene', ms: 6 }], heapDeltaBytes: 0, overheadMs: 0.2, ...patch,
})

describe('slow-frame attribution', () => {
  it('names the dominant source and keeps the rest visible', () => {
    expect(attributeFrame(frame({ updateMs: 12, cpuMs: 17, intervalMs: 18 })).cause).toBe('game-system')
    expect(attributeFrame(frame({ submitMs: 14, cpuMs: 18.5, intervalMs: 19 })).cause).toBe('render-submit')
    const gpu = attributeFrame(frame({ gpuPasses: [{ name: 'scene', ms: 9 }, { name: 'ssao', ms: 14 }], intervalMs: 24 }))
    expect(gpu).toMatchObject({ cause: 'gpu-pass', gpuMs: 23, gpuPass: { name: 'ssao', ms: 14 } })
    const wait = attributeFrame(frame({ intervalMs: 40 }))
    expect(wait.cause).toBe('frame-interval')
    expect(wait.frameIntervalMs).toBeCloseTo(32)
    expect(attributeFrame(frame({ cpuMs: 30, intervalMs: 31 })).cause).toBe('unattributed')
  })

  it('names a collection only with heap evidence and measures its own overhead', () => {
    const gc = attributeFrame(frame({ cpuMs: 30, intervalMs: 31, heapDeltaBytes: -4_000_000 }))
    expect(gc).toMatchObject({ cause: 'heap-gc', gc: true, overheadMs: 0.2 })
    expect(gc.unattributedMs).toBeCloseTo(30 - 7.2)
    expect(attributeFrame(frame({ cpuMs: 30, intervalMs: 31, heapDeltaBytes: null })).gc).toBe(false)
  })

  it('summarizes only frames above the threshold, with unattributed share and overhead', () => {
    const summary = summarizeAttribution([frame({ intervalMs: 9 }), frame({ updateMs: 12, cpuMs: 17, intervalMs: 18 }),
      frame({ cpuMs: 30, intervalMs: 31, overheadMs: 0.4 })], 10)
    expect(summary).toMatchObject({ frames: 3, slowFrames: 2, byCause: { 'game-system': 1, unattributed: 1 }, overheadMedianMs: 0.2 })
    expect(summary.unattributedShare).toBeGreaterThan(0.3)
  })
})

describe('hitch attribution', () => {
  const hitch = { ms: 240, preset: 'high', phase: 'savanna-driving', probe: 'high-baseline' }
  it('gives every hitch a cause and a fix class, invisible fixes marked', () => {
    expect(attributeHitch({ ...hitch, compiled: true })).toMatchObject({ fix: 'pipeline-precompile', invisibleFix: true })
    expect(attributeHitch({ ...hitch, attribution: { cause: 'pipeline-compile', reason: 'r' } })).toMatchObject({ fix: 'pipeline-precompile', invisibleFix: true })
    expect(attributeHitch({ ...hitch, attribution: { cause: 'gpu', reason: 'r' } })).toMatchObject({ fix: 'gpu-quality', invisibleFix: false })
    expect(attributeHitch({ ...hitch, attribution: { cause: 'cpu', reason: 'r' },
      loaf: [{ scripts: [{ sourceFunctionName: 'buildChunk' }] }] })).toMatchObject({ fix: 'spread-frame-work', evidence: 'Long scripts: buildChunk' })
    expect(attributeHitch({ ...hitch, attribution: { cause: 'presentation', reason: 'r' }, heapBytes: 5  })).toMatchObject({ cause: 'presentation or scheduling', fix: 'unknown', invisibleFix: false })
    expect(attributeHitch(hitch).cause).toBe('indeterminate')
  })

  it('marks levers removing hitches as invisible fixes or as needing the user OK', () => {
    const marks = markHitchFixes(3, [
      { probe: 'terrainBuildBudgetMs', hitches: 0, invisible: true, stills: ['a.png'] },
      { probe: 'floraDensity', hitches: 1, invisible: false, stills: ['b.png'] },
      { probe: 'sky-last', hitches: 3, invisible: true, stills: [] },
    ])
    expect(marks).toEqual([
      expect.objectContaining({ probe: 'terrainBuildBudgetMs', invisibleFix: true, needsUserOk: false, stills: ['a.png'] }),
      expect.objectContaining({ probe: 'floraDensity', invisibleFix: false, needsUserOk: true }),
    ])
  })
})
