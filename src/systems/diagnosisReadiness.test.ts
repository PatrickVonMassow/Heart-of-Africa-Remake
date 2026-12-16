import { describe, expect, it } from 'vitest'
import { coldCost, diagnosisReplayFrame, readinessVerdict, rowValidity, trackAssetLoads } from './diagnosisReadiness'

const ready = { sceneMounted: true, pipelinesPending: 0, assetsPending: 0, missing: [], stable: true }

describe('readiness proof', () => {
  it('reserves a fixed longer replay for places with deferred links', () => {
    expect(diagnosisReplayFrame(true, false)).toBe(16)
    expect(diagnosisReplayFrame(true, true)).toBe(96)
    expect(diagnosisReplayFrame(false, true)).toBe(144)
  })

  it('samples only when objects draw, pipelines and assets are ready and triggers are met', () => {
    expect(readinessVerdict(ready)).toEqual({ state: 'ready' })
    expect(readinessVerdict({ ...ready, pipelinesPending: 2, assetsPending: 1, missing: ['grass fire not burning'] })).toEqual({
      state: 'waiting', blockers: ['2 pipelines compiling', '1 assets loading', 'grass fire not burning'] })
  })

  it('invalidates a timed-out row and names a missed trigger', () => {
    expect(rowValidity(true, null)).toEqual({ valid: true })
    expect(rowValidity(false, readinessVerdict({ ...ready, pipelinesPending: 1 })))
      .toEqual({ valid: false, reason: 'readiness-timeout', detail: '1 pipelines compiling' })
    expect(rowValidity(false, readinessVerdict({ ...ready, missing: ['place-rain not drawn'] })))
      .toMatchObject({ reason: 'trigger-missed', detail: 'place-rain not drawn' })
  })

  it('keeps first-use costs apart with their longest frame', () => {
    expect(coldCost({ preset: 'high', phase: 'giza', probe: 'high-baseline', firstUse: true, readinessMs: 900, readinessFrames: 30,
      pipelineBuilds: 12, assetLoads: 2, uploadBytes: null, frameMs: [16, 340, 20] })).toMatchObject({ longestFrameMs: 340, pipelineBuilds: 12 })
  })

  it('counts pending loads of the loading manager and restores it', () => {
    const calls: string[] = []
    const manager = { itemStart: (u: string) => calls.push(`s${u}`), itemEnd: (u: string) => calls.push(`e${u}`), itemError: (u: string) => calls.push(`x${u}`) }
    const original = manager.itemStart
    const loads = trackAssetLoads(manager)
    manager.itemStart('a')
    manager.itemStart('b')
    manager.itemEnd('a')
    expect([loads.pending(), loads.completed()]).toEqual([1, 1])
    manager.itemError('b')
    expect(loads.pending()).toBe(0)
    loads.stop()
    expect(manager.itemStart).toBe(original)
    expect(calls).toEqual(['sa', 'sb', 'ea', 'xb'])
  })
})
