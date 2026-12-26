import { SHIPPED_VOCABULARY } from '../../communication/vocabulary'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { balance } from '../../config/balance'
import { instructionDelay } from '../../communication/speaking'
import { resetDevAsserts } from '../../systems/devAssert'
import { PLACE_RELEASE, POUR_EMPTY, TAKE_GRAB } from './waterStand'
import {
  carryOf, clearTask, createAdultWork, goalOf, stepAdultWork, workArrivalRadius,
  type AdultWorkView, type AdultWorkConfig,
} from './adultWork'

const cfg: AdultWorkConfig = { ...balance.villageLife.adultErrands, intervalSeconds: 1, intervalSpread: 0 }

function fixture(config = cfg) {
  const view: AdultWorkView = {
    vocabulary: SHIPPED_VOCABULARY,
    villagers: [{ x: 0, z: 0, free: true }, { x: 1, z: 0, free: true }],
    geography: {
      waterStand: { x: 0, z: 5 }, waterHead: { x: 10, z: 0 },
      waterFoot: { x: 40, z: 0 }, waterFill: { x: 42, z: 0 }, digSites: [],
    },
    standable: () => true, childrenHear: () => false, invitationClear: () => true,
  }
  const state = createAdultWork(2, config)
  const step = (dt = 0.25) => stepAdultWork(state, view, dt, config, () => 0.5)
  step(config.intervalSeconds)
  const sender = state.tasks.findIndex((t) => t?.phase === 'send')
  const carrier = state.tasks[sender]!.partner!
  const pair = [...state.tasks]
  state.next = Infinity
  view.villagers.forEach((v) => { v.free = false })
  const atGoal = (i: number) => Object.assign(view.villagers[i], goalOf(state.tasks[i]!))
  const walk = (dt = 0.25) => {
    state.tasks.forEach((t, i) => {
      if (!t || t.arrived) return
      const me = view.villagers[i], goal = goalOf(t)
      const distance = Math.hypot(goal.x - me.x, goal.z - me.z)
      if (!distance) return
      const stride = Math.min(distance, config.pace * dt)
      const x = me.x + (goal.x - me.x) / distance * stride
      const z = me.z + (goal.z - me.z) / distance * stride
      if (view.standable(x, z)) Object.assign(me, { x, z })
    })
    return step(dt)
  }
  return { state, view, sender, carrier, pair, step, walk, atGoal }
}

beforeEach(resetDevAsserts)
afterEach(() => { vi.restoreAllMocks(); resetDevAsserts() })

describe('adult errand progress release', () => {
  it.each(['sender', 'carrier'] as const)('releases both men when the %s cannot reach his stand, then casts water again', (blockedRole) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = fixture()
    const blocked = f[blockedRole], waiting = blocked === f.sender ? f.carrier : f.sender
    f.atGoal(waiting)
    const goal = goalOf(f.state.tasks[blocked]!)
    Object.assign(f.view.villagers[blocked], { x: goal.x + 2, z: goal.z })
    f.view.standable = (x, z) => Math.hypot(x - goal.x, z - goal.z) >= 2
    for (let elapsed = 0; elapsed < cfg.stallSeconds - 0.25; elapsed += 0.25) f.walk()
    expect(f.state.tasks).toEqual(f.pair)
    expect(f.state.tasks[waiting]!.arrived).toBe(true)
    f.walk()
    expect(f.state.tasks).toEqual([null, null])
    expect(f.pair.every((t) => t!.age < cfg.errandSeconds)).toBe(true)
    expect(f.state.emitted).toEqual([])
    expect(errors).not.toHaveBeenCalled()
    f.view.standable = () => true
    f.view.villagers.forEach((v) => { v.free = true })
    f.state.next = 0
    f.step()
    expect(f.state.staged['water-out']).toBe(2)
    expect(f.state.tasks.every((t) => t?.situation === 'water-out')).toBe(true)
    expect(f.state.tasks.some((t) => f.pair.includes(t))).toBe(false)
  })

  it('counts shuffling back and forth as stalled rather than fresh progress', () => {
    const f = fixture()
    f.atGoal(f.sender)
    const goal = goalOf(f.state.tasks[f.carrier]!)
    for (let tick = 0; tick < cfg.stallSeconds * 4; tick++) {
      Object.assign(f.view.villagers[f.carrier], { x: goal.x + 2 + tick % 2, z: goal.z })
      f.step()
    }
    expect(f.state.tasks).toEqual([null, null])
  })

  it('keeps an arrived sender while his carrier makes steady headway for longer than the stall window', () => {
    const f = fixture()
    f.atGoal(f.sender)
    const goal = goalOf(f.state.tasks[f.carrier]!)
    Object.assign(f.view.villagers[f.carrier], { x: goal.x + 60, z: goal.z })
    for (let elapsed = 0; elapsed < cfg.stallSeconds * 2; elapsed += 0.25) f.walk()
    expect(f.state.tasks).toEqual(f.pair)
    expect(f.state.tasks[f.sender]!.arrived).toBe(true)
    expect(f.state.tasks[f.carrier]!.arrived).toBe(false)
  })

  it('starts a fresh stall window after renewed headway', () => {
    const f = fixture()
    f.atGoal(f.sender)
    const goal = goalOf(f.state.tasks[f.carrier]!)
    Object.assign(f.view.villagers[f.carrier], { x: goal.x + 5, z: goal.z })
    for (let elapsed = 0; elapsed < cfg.stallSeconds - 0.25; elapsed += 0.25) f.step()
    f.view.villagers[f.carrier].x -= 1
    f.step()
    for (let elapsed = 0; elapsed < cfg.stallSeconds - 0.25; elapsed += 0.25) f.step()
    expect(f.state.tasks).toEqual(f.pair)
    f.step()
    expect(f.state.tasks).toEqual([null, null])
  })

  it('resets between legs, permits filling and completes a round trip with the sender waiting', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = fixture({ ...cfg, stallSeconds: 2 })
    f.atGoal(f.sender)
    f.step(1.5)
    f.atGoal(f.carrier)
    const words: string[] = []
    let filled = false
    for (let elapsed = 0; elapsed < cfg.errandSeconds && f.state.tasks.some(Boolean); elapsed += 0.25) {
      const word = f.walk()
      if (word) words.push(word.id)
      if (f.state.tasks[f.carrier]?.phase === 'fill') filled = true
    }
    expect(words).toEqual(['water-out', 'water-back'])
    expect(filled).toBe(true)
    expect(f.state.tasks).toEqual([null, null])
    expect(errors).not.toHaveBeenCalled()
  })

  it('releases a stalled return leg along with its waiting sender', () => {
    const f = fixture()
    f.atGoal(f.sender)
    f.atGoal(f.carrier)
    // The order is spoken first and obeyed a moment later (work-order 1184), so
    // the budget covers the hold between the two.
    const ticks = 4 + Math.ceil(instructionDelay('RIVER', SHIPPED_VOCABULARY) / 0.25)
    for (let tick = 0; tick < ticks && f.state.tasks[f.carrier]!.phase !== 'take'; tick++) f.step()
    // He steps up to the table and takes the empty jar up (work-order 1405).
    f.atGoal(f.carrier)
    for (let tick = 0; tick < 40 && f.state.tasks[f.carrier]!.phase !== 'fetch'; tick++) f.step()
    f.atGoal(f.carrier)
    while (f.state.tasks[f.carrier]!.situation !== 'water-back') f.step()
    for (let elapsed = 0; elapsed < cfg.stallSeconds; elapsed += 0.25) f.step()
    // the sender is free; the carrier keeps the full jar until it is poured and back
    expect(f.state.tasks[f.sender]).toBeNull()
    bringsHome(f, 'fullJar', ['walk', 'pour', 'place', 'walk'])
  })

  it('brings the empty jar back when released during the take or on the way to the water', () => {
    for (const phase of ['take', 'fetch'] as const) {
      const f = fixture()
      f.atGoal(f.sender)
      f.atGoal(f.carrier)
      for (let k = 0; k < 40 && f.state.tasks[f.carrier]!.phase !== 'take'; k++) f.step()
      f.atGoal(f.carrier)
      for (let k = 0; k < 40 && !(f.state.tasks[f.carrier]!.phase === phase && f.state.tasks[f.carrier]!.carry === 'emptyJar'); k++) f.step(0.05)
      clearTask(f.state, f.sender)
      expect(f.state.tasks[f.sender]).toBeNull()
      bringsHome(f, 'emptyJar', phase === 'take' ? ['putback'] : ['walk', 'putback'])
    }
  })

  it('keeps the jar while the way back is blocked, delivers once it opens, and water is cast again', () => {
    const f = fixture()
    f.atGoal(f.sender)
    f.atGoal(f.carrier)
    for (let k = 0; k < 40 && f.state.tasks[f.carrier]!.phase !== 'take'; k++) f.step()
    f.atGoal(f.carrier)
    for (let k = 0; k < 40 && f.state.tasks[f.carrier]!.phase !== 'fetch'; k++) f.step()
    f.atGoal(f.carrier)
    while (f.state.tasks[f.carrier]!.situation !== 'water-back') f.step()
    f.state.tasks[f.carrier]!.via = { x: 30, z: 9 }
    const held = f.state.tasks[f.carrier]!
    for (let elapsed = 0; elapsed < cfg.stallSeconds * 3; elapsed += 0.25) {
      f.step()
      expect(f.state.tasks[f.carrier]).toBe(held)
      expect(held.carry).toBe('fullJar')
    }
    // the next attempt heads for the stand itself, not for the waypoint that failed
    expect(held.via).toBeNull()
    bringsHome(f, 'fullJar', ['walk', 'pour', 'place', 'walk'])
    expect(f.state.tasks).toEqual([null, null])
    f.view.villagers.forEach((v) => { v.free = true })
    f.state.next = 0
    f.step()
    expect(f.state.staged['water-out']).toBe(2)
  })

  it('leaves no holder behind when the carrier himself is gone, and water is cast again', () => {
    const f = fixture()
    f.atGoal(f.sender)
    f.atGoal(f.carrier)
    for (let k = 0; k < 40 && f.state.tasks[f.carrier]!.phase !== 'take'; k++) f.step()
    f.atGoal(f.carrier)
    for (let k = 0; k < 40 && f.state.tasks[f.carrier]!.phase !== 'fetch'; k++) f.step()
    const men = f.view.villagers
    f.view.villagers = men.map((v, i) => (i === f.carrier ? undefined! : v))
    f.step()
    expect(f.state.tasks).toEqual([null, null])
    f.view.villagers = men
    men.forEach((v) => { v.free = true })
    f.state.next = 0
    f.step()
    expect(f.state.staged['water-out']).toBe(2)
  })

  /** Walks the released carrier home: the jar leaves his hands only at the stand, and he says nothing. */
  function bringsHome(f: ReturnType<typeof fixture>, carry: string, phases: string[]) {
    const seen: string[] = []
    expect(f.state.tasks[f.carrier]!.carry).toBe(carry)
    for (let k = 0; k < 2000 && f.state.tasks[f.carrier]; k++) {
      const t = f.state.tasks[f.carrier]!
      if (seen[seen.length - 1] !== t.phase) seen.push(t.phase)
      if (t.carry === 'none') expect(['place', 'putback', 'walk']).toContain(t.phase)
      const before = t.carry
      const phase = t.phase
      const away = !t.arrived
      // on his own feet: every step of the way back is taken with the jar
      expect(f.walk(0.05) ?? null).toBeNull()
      const now = carryOf(f.state, f.carrier)
      if (away && before !== 'none') expect(now).toBe(before)
      // the pour only empties the jar; it leaves his hands in the set-down alone
      if (now !== before) {
        expect(now).toBe(before === 'fullJar' ? 'emptyJar' : 'none')
        expect(before === 'fullJar' ? ['pour'] : ['place', 'putback']).toContain(phase)
        // at that movement's own moment, not on its first tick
        const due = phase === 'pour' ? balance.waterJarPourSeconds * POUR_EMPTY
          : phase === 'place' ? balance.waterJarPlaceSeconds * PLACE_RELEASE : balance.waterJarTakeSeconds * (1 - TAKE_GRAB)
        expect(t.dug, phase).toBeGreaterThanOrEqual(due - 1e-9)
        expect(t.dug, phase).toBeLessThanOrEqual(due + 0.05 + 1e-9)
      }
    }
    expect(seen).toEqual(phases)
    expect(f.state.tasks).toEqual([null, null])
  }

  it('still diagnoses an ordinary cancellation of a pair that never met', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = fixture()
    clearTask(f.state, f.carrier)
    expect(errors.mock.calls.flat().join(' ')).toContain('adult-pair-never-met')
  })

  it('does not excuse dropping a withheld word when a coarse step crosses the stall deadline', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = fixture()
    f.view.childrenHear = () => true
    f.atGoal(f.sender)
    f.atGoal(f.carrier)
    f.step()
    f.step()
    const sender = f.state.tasks[f.sender]!, carrier = f.state.tasks[f.carrier]!
    expect(sender.withheld).toBe(true)
    const owner = sender.speechOwner!
    expect(f.state.floor!.waiting(owner)).toBe(true)
    carrier.arrived = false
    f.view.villagers[f.carrier].x += 3
    f.step(cfg.stallSeconds)
    expect(f.state.tasks).toEqual([null, null])
    expect(f.state.floor!.waiting(owner)).toBe(false)
    expect(errors.mock.calls.flat().join(' ')).toContain('adult-atom-lost')
    expect(errors.mock.calls.flat().join(' ')).not.toContain('adult-pair-never-met')
  })

  it('does not impose a stale speech deadline when a displaced partner keeps making headway', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = fixture()
    f.view.childrenHear = () => true
    f.atGoal(f.sender)
    f.atGoal(f.carrier)
    f.step()
    f.step()
    expect(f.state.tasks[f.sender]!.withheld).toBe(true)
    f.state.tasks[f.carrier]!.arrived = false
    f.view.villagers[f.carrier].x += 80
    for (let elapsed = 0; elapsed < cfg.stallSeconds * 2; elapsed += 0.25) f.walk()
    expect(f.state.tasks).toEqual(f.pair)
    expect(f.state.tasks[f.sender]!.owes).toBe(true)
    expect(f.state.floor!.forcedCount).toBe(0)
    expect(errors).not.toHaveBeenCalled()
  })

  it('lets a carrier nudged off his table spot still make the report (work-order 1698)', () => {
    // Measured: 0.19 m off a 0.1 m spot, the report refused once and then held
    // for the floor's full 240 s while both men stood idle at the stand.
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = fixture()
    const report = () => f.state.tasks[f.carrier]
    for (let elapsed = 0; elapsed < cfg.errandSeconds && !(report()?.situation === 'water-back' && report()!.phase === 'place'); elapsed += 0.25) f.walk()
    expect(report()).toMatchObject({ situation: 'water-back', phase: 'place', owes: true })
    // One refused turn, as the run had it, then the push.
    f.view.childrenHear = () => true
    for (let elapsed = 0; elapsed < balance.waterJarPlaceSeconds + 0.5; elapsed += 0.25) f.walk()
    expect(report()).toMatchObject({ phase: 'walk', carry: 'none', withheld: true, owes: true })
    const table = goalOf(report()!)
    f.view.villagers[f.carrier].x = table.x + 0.193
    f.view.villagers[f.carrier].z = table.z
    expect(report()!.arrived).toBe(true)
    expect(0.193).toBeGreaterThan(workArrivalRadius(report()!))
    f.view.childrenHear = () => false
    let waited = 0
    while (report()?.owes && waited < 30) { f.walk(); waited += 0.25 }
    expect(report()?.owes, `still silent after ${waited} s`).toBe(false)
    expect(waited).toBeLessThanOrEqual(1)
    expect(f.state.last).toMatchObject({ id: 'water-back', concept: 'RIVER', speaker: f.carrier })
    expect(f.state.floor!.forcedCount).toBe(0)
    expect(errors).not.toHaveBeenCalled()
  })
})
