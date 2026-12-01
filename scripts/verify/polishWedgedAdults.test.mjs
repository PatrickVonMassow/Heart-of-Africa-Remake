import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Execute the shipped section in isolation, including the callback Playwright
// evaluates in the page, with a controllable renderer and wall clock.
const source = readFileSync(new URL('./polish-villagers.mjs', import.meta.url), 'utf8')
const start = source.indexOf("if (section('wedged-adults'))")
const sectionBody = source.slice(start, source.indexOf('// THE INHABITANTS TAKE NOTICE', start))

async function observe(limits) {
  vi.useFakeTimers()
  const checks = new Map()
  const shots = []
  const drawn = [0, 0]
  const pending = new Set()
  const walker = { x: 0, z: 0 }
  const errand = { x: 0, z: 0 }
  const finishPolishSuite = vi.fn(async () => {
    expect(game).toMatchObject({ placeId: null, seed: 42 })
  })
  const game = {
    placeId: 'original-village',
    seed: 42,
    setJournalOpen: () => {},
    enterPlace: (id) => { game.placeId = id },
    leavePlace: () => { game.placeId = null },
  }
  let nextRaf = 0
  const finished = runInNewContext(`(async () => { ${sectionBody} })()`, {
    section: (name) => name === 'wedged-adults',
    check: (name, pass, detail) => checks.set(name, { pass, detail }),
    frame: async (name) => { shots.push(name) },
    finishPolishSuite,
    nextFrames: async () => {},
    page: {
      evaluate: async (callback, args) => callback(args),
      waitForFunction: async (predicate) => {
        expect(predicate()).toBe(true)
      },
    },
    window: {
      __game: { getState: () => game, setState: (patch) => Object.assign(game, patch) },
      __balance: { walkerUnstuckSeconds: 4, walkerUnstuckMinDistance: 1 },
      __placeWalkers: { states: [walker] },
      __placeErrands: () => ({ villagers: [errand] }),
      __placeColliders: [{ x: 1, z: 0 }, { x: 5, z: 0 }],
      __colliderSize: () => 1,
      __placePlayer: {},
    },
    setTimeout,
    clearTimeout,
    performance: { now: () => Date.now() },
    requestAnimationFrame: (tick) => {
      const id = ++nextRaf
      const phase = shots.length
      pending.add(id)
      if (drawn[phase] < limits[phase]) {
        setTimeout(() => {
          pending.delete(id)
          drawn[phase]++
          walker.x += 0.02
          errand.x += 0.02
          tick()
        }, 40)
      }
      return id
    },
    cancelAnimationFrame: (id) => pending.delete(id),
  })
  await vi.runAllTimersAsync()
  await finished
  expect(pending.size).toBe(0)
  expect(game).toMatchObject({ placeId: null, seed: 42 })
  return { checks, shots, drawn, finishPolishSuite }
}

describe('wedged-adults frame reads', () => {
  afterEach(() => vi.useRealTimers())

  it('fails and restores the seed even when the first trace sees no frames', async () => {
    const { checks, shots, finishPolishSuite } = await observe([0, 0])
    expect(checks.get('wedged adults: the trace collects all 1200 requested frames')).toEqual({
      pass: false, detail: '0/1200 frames at the 120 s wall-clock cap',
    })
    expect(checks.get('the trace outlasts the escape window it has to outlast').pass).toBe(false)
    expect(checks.get('the trace reads both steppers of the village').pass).toBe(false)
    expect(shots).toEqual([])
    expect(finishPolishSuite).toHaveBeenCalledOnce()
  })

  it.each([[20, false], [371, true]])('reports a stall after %i frames in the escape trace', async (frames, escapePass) => {
    const { checks, shots, drawn, finishPolishSuite } = await observe([1200, frames])
    expect(drawn).toEqual([1200, frames])
    expect(checks.get('wedged adults: the trace collects all 600 requested frames')).toEqual({
      pass: false, detail: `${frames}/600 frames at the 120 s wall-clock cap`,
    })
    expect(checks.get('and the adult put into it is out of it again within the escape window').pass).toBe(escapePass)
    expect(shots).toEqual(['1138-wedged-adults-before'])
    expect(finishPolishSuite).toHaveBeenCalledOnce()
  })

  it('keeps both frame windows and both shutters when the renderer keeps drawing', async () => {
    const { checks, shots, drawn, finishPolishSuite } = await observe([1200, 600])
    expect(drawn).toEqual([1200, 600])
    expect([...checks.values()].map(({ pass }) => pass)).toEqual(Array(9).fill(true))
    expect(shots).toEqual(['1138-wedged-adults-before', '1138-wedged-adults-after'])
    expect(finishPolishSuite).not.toHaveBeenCalled()
  })
})
