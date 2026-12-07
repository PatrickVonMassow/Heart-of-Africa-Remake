import { afterEach, expect, it, vi } from 'vitest'
import { findBundleKneel, findHeadCarrier, findMidStride, holdWalkerFrame } from './walkerShutter.mjs'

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

it('holds a different walker mid-stride after the preferred walker stops', async () => {
  const states = [{ mode: 'walk', pause: 1 }, { mode: 'walk', pause: 0 }]
  const figure = (angle, walk) => ({
    visible: true,
    traverse: (visit) => visit({
      isSkinnedMesh: true,
      skeleton: { bones: [{ name: 'bone-thigh.L', rotation: { x: angle } }] },
      userData: { gait: { walk } },
    }),
  })
  const groups = [figure(0.25, 1), figure(0.25, 0.9)]
  const freeze = vi.fn()
  vi.stubGlobal('window', {
    __placeWalkers: { states, group: (who) => groups[who] },
    __placeFreezeLife: freeze,
  })
  vi.stubGlobal('requestAnimationFrame', (tick) => {
    groups[1] = figure(-0.25, 1)
    tick()
  })
  const args = { walkOnly: 0.98, preferred: 0 }
  expect(findMidStride(args)).toBeNull()
  await expect(holdWalkerFrame({ find: findMidStride.toString(), args, frames: 1 })).resolves.toBe(1)
  expect(freeze).toHaveBeenCalledExactlyOnceWith(true)
  states[0].pause = 0
  expect(findMidStride(args)).toBe(0)
})

it('holds the bundle carrier as it reaches full kneel, even if it starts fully knelt', async () => {
  const figure = { userData: { kneel: 1 } }
  const load = { children: [{ geometry: { type: 'BoxGeometry' } }] }
  const walker = {
    visible: true,
    getObjectByName: (name) => ({ inhabitant: figure, 'task-walker-load': load })[name],
  }
  const freeze = vi.fn()
  vi.stubGlobal('window', {
    __placeScene: { getObjectByName: () => walker },
    __placeFreezeLife: freeze,
  })
  const pending = []
  vi.stubGlobal('requestAnimationFrame', (tick) => pending.push(tick))
  const held = holdWalkerFrame({ find: findBundleKneel.toString(), args: {}, frames: 2 })

  expect(freeze).not.toHaveBeenCalled()
  figure.userData.kneel = 0.9
  pending.shift()()
  await Promise.resolve()
  expect(freeze).not.toHaveBeenCalled()
  figure.userData.kneel = 1
  pending.shift()()
  expect(await held).toBe(true)
  expect(freeze).toHaveBeenCalledExactlyOnceWith(true)
})
