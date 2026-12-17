import { describe, expect, it } from 'vitest'
import { placeFrameStep, type PlaceFrameState } from './placeFrame'

const fresh = (): PlaceFrameState => ({ frames: 0, delta: 0 })

describe('placeFrameStep', () => {
  it('runs every callback every frame during play', () => {
    const state = fresh()
    const play = { behaviourInterval: 1, labelsOff: false }
    expect([1, 2, 3].map(() => placeFrameStep('place-behaviour', 0.02, state, play))).toEqual([0.02, 0.02, 0.02])
  })

  it('steps behaviour every Nth frame with the summed delta, so its sim time is kept', () => {
    const state = fresh()
    const probe = { behaviourInterval: 3, labelsOff: false }
    const steps = Array.from({ length: 6 }, () => placeFrameStep('place-behaviour', 0.01, state, probe))
    expect(steps.map((step) => step === null ? null : Number(step.toFixed(3)))).toEqual([null, null, 0.03, null, null, 0.03])
    // Figures and the player are never throttled by the behaviour lever.
    expect(placeFrameStep('place-figures', 0.01, fresh(), probe)).toBe(0.01)
    expect(placeFrameStep('place-player', 0.01, fresh(), probe)).toBe(0.01)
  })

  it('skips only the label callbacks when labels are off', () => {
    const off = { behaviourInterval: 1, labelsOff: true }
    expect(placeFrameStep('labels', 0.01, fresh(), off)).toBeNull()
    expect(placeFrameStep('place-settlement', 0.01, fresh(), off)).toBe(0.01)
  })
})
