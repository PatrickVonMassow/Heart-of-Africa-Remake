// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sampleAnimalCallFrame } from './settingsAnimalCall.mjs'

afterEach(() => vi.unstubAllGlobals())

function fixture() {
  const injected = { x: 4, z: 2 }
  const herds = { elephant: [injected] }
  const wildlife = { herdsRef: { current: herds }, frames: vi.fn(() => 11) }
  const ambience = {
    started: () => true,
    layerTarget: vi.fn(() => 0.27),
    animalProx: () => ({ elephant: 0.9 }),
  }
  vi.stubGlobal('__wildlife', wildlife)
  vi.stubGlobal('__ambience', ambience)
  return { injected, herds, wildlife, frame: 11 }
}

describe('settings animal call frame probe', () => {
  it('only reads the report after wildlife processes the fixture', () => {
    const staged = fixture()
    const sample = new Function(`return (${sampleAnimalCallFrame.toString()})`)()
    expect(sample(staged)).toBe(false)
    expect(window.__ambience.layerTarget).not.toHaveBeenCalled()
    staged.wildlife.frames.mockReturnValue(12)
    expect(sample(staged)).toEqual({
      started: true, frame: 12, present: true, layer: 0.27, proximity: 0.9,
    })
    expect(window.__ambience.layerTarget).toHaveBeenCalledWith('aniElephant')
  })

  it('detects a lost fixture even if another elephant has the same coordinates', () => {
    const staged = fixture()
    staged.herds.elephant = [{ ...staged.injected }]
    staged.wildlife.frames.mockReturnValue(12)
    expect(sampleAnimalCallFrame(staged).present).toBe(false)
  })

  it('reports a remount instead of reading the new herd as silence', () => {
    const staged = fixture()
    staged.wildlife.herdsRef.current = { elephant: [] }
    expect(() => sampleAnimalCallFrame(staged)).toThrow('Wildlife remounted')
  })
})
