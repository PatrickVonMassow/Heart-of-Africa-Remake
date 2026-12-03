import { afterEach, expect, it, vi } from 'vitest'
import { findHeadCarrier, holdWalkerFrame } from './walkerShutter.mjs'

afterEach(() => vi.unstubAllGlobals())

it('holds the frame that finds a live carrier, even when the next frame would end the walk', async () => {
  const states = [0, 1].map(() => ({ mode: 'walk', pause: 0, seg: 0, route: Array(5) }))
  const figure = { visible: true, traverse: (visit) => visit({ userData: { gait: { walk: 1 } } }) }
  const freeze = vi.fn()
  vi.stubGlobal('window', {
    __placeWalkers: { states, loads: () => [true, false], group: () => figure },
    __placeFreezeLife: freeze,
  })
  const pending = []
  vi.stubGlobal('requestAnimationFrame', (tick) => pending.push(tick))
  const held = holdWalkerFrame({ find: findHeadCarrier.toString(), args: { walkOnly: 0.98 }, frames: 2 })

  states[0].seg = 1
  pending.shift()()
  expect(await held).toBe(0)
  expect(freeze).toHaveBeenCalledExactlyOnceWith(true)
  expect(pending).toHaveLength(0)
  // Another walker cannot substitute for the one found at the shutter.
  states[0].pause = 1
  states[1].seg = 1
  window.__placeWalkers.loads = () => [false, true]
  expect(findHeadCarrier({ walkOnly: 0.98 })).toBe(1)
  expect(findHeadCarrier({ walkOnly: 0.98, who: 0 })).toBeNull()
})

it('leaves life running if no qualifying frame arrives by the limit', async () => {
  const freeze = vi.fn()
  vi.stubGlobal('window', { __placeFreezeLife: freeze })
  const next = vi.fn((tick) => tick())
  vi.stubGlobal('requestAnimationFrame', next)
  await expect(holdWalkerFrame({ find: findHeadCarrier.toString(), args: { walkOnly: 0.98 }, frames: 2 })).resolves.toBeNull()
  expect(next).toHaveBeenCalledTimes(2)
  expect(freeze).not.toHaveBeenCalled()
})
