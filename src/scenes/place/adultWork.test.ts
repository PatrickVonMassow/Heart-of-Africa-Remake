// The pure contract for the adults' teaching work (work-order 688/1051): DIG
// is an invitation beside a person, a shared walk, a second utterance beside a
// site, and only then a two-person bout whose strokes alter that site.

import { SHIPPED_VOCABULARY } from '../../communication/vocabulary'
import { describe, expect, it, vi } from 'vitest'
import {
  assertNoOwedWord,
  ADULT_SITUATIONS,
  carryOf,
  clearTask,
  createAdultWork,
  digProgressOf,
  digPhaseOf,
  digStrikeCrossed,
  drawnDigClock,
  PRIMITIVE_DIG_STROKE,
  goalOf,
  isDigging,
  stepAdultWork,
  taskOf,
  JOIN_STAND_OFF,
  WORK_ARRIVE_RADIUS,
  type AdultWorkConfig,
  type AdultWorkState,
  type AdultWorkView,
  type SpokenWord,
} from './adultWork'
import { clearOfSpoil, DIG_RIM_DISTANCE } from './placeGround'
import { SpeechFloor } from '../../communication/speechFloor'
import { instructionDelay, utteranceSeconds } from '../../communication/speaking'
import { balance } from '../../config/balance'
import { DIG_CYCLE_SECONDS, digPose } from '../../render/gesture'
import { keptPace, setOffSpeed, steerHeading, walkStepLength } from '../../render/figureWalk'
import { resetDevAsserts } from '../../systems/devAssert'
import { PLACE_RELEASE, POUR_EMPTY, potWater, TAKE_GRAB } from './waterStand'

const CFG: AdultWorkConfig = {
  intervalSeconds: 1,
  intervalSpread: 0,
  dwellSeconds: 2,
  digSeconds: 6,
  errandSeconds: 90,
  stallSeconds: 20,
  pace: 1.25,
}

const HEAD = { x: 12, z: 0 }
const FOOT = { x: 34, z: -6 }
// The fill spot lies on past the foot, down the shore and in the water
// (work-order 1087); the layout solves it there, and the fixture keeps the
// same relation.
const FILL = { x: 36.5, z: -6.5 }
// The village water stand, beside the fire: where the errand is ordered, where
// the jar is set down, and where both of its words fall (work-order 1087).
const STAND = { x: -2, z: 3 }

function view(
  n: number,
  at?: Array<{ x: number; z: number }>,
  standable: (x: number, z: number) => boolean = () => true,
  childrenHear: (x: number, z: number) => boolean = () => false,
  invitationClear: (x: number, z: number) => boolean = () => true,
): AdultWorkView {
  return {
    vocabulary: SHIPPED_VOCABULARY,
    villagers: Array.from({ length: n }, (_, i) => ({
      x: at?.[i]?.x ?? i * 0.6,
      z: at?.[i]?.z ?? i * 0.4,
      free: true,
    })),
    geography: {
      waterHead: { ...HEAD },
      waterFoot: { ...FOOT },
      waterFill: { ...FILL },
      waterStand: { ...STAND },
      digSites: [
        { x: -11, z: 2, kind: 'pit' },
        { x: -16, z: -1, kind: 'postHole' },
        { x: -4, z: -19, kind: 'patch' },
      ],
    },
    standable,
    invitationClear,
    childrenHear,
  }
}

function walkFrame(state: AdultWorkState, v: AdultWorkView, dt: number): void {
  for (let i = 0; i < v.villagers.length; i++) {
    const me = v.villagers[i]
    const task = taskOf(state, i)
    me.free = !task
    if (!task || task.arrived) continue
    const to = goalOf(task)
    const d = Math.hypot(to.x - me.x, to.z - me.z)
    if (d <= 1e-6) continue
    const step = Math.min(d, CFG.pace * dt)
    me.x += ((to.x - me.x) / d) * step
    me.z += ((to.z - me.z) / d) * step
  }
}

interface SeenWord extends SpokenWord {
  at: { x: number; z: number }
  phases: Array<string | null>
  digging: boolean[]
  /** Who ORDERED the errand the speaker was on, and whom he ordered — read off
   *  the task BEFORE the step, because a report clears its pair in the same
   *  frame it speaks. Together they let a case pair an order with its own
   *  report instead of comparing run-wide sets of speakers. */
  orderedBy: number | null
  carrier: number | null
}

function run(v: AdultWorkView, seconds: number, cfg = CFG): { state: AdultWorkState; words: SeenWord[] } {
  const state = createAdultWork(v.villagers.length, cfg)
  const words: SeenWord[] = []
  const dt = 1 / 60
  for (let elapsed = 0; elapsed < seconds; elapsed += dt) {
    walkFrame(state, v, dt)
    const ends = state.tasks.map((task) => task && { orderedBy: task.orderedBy, carrier: task.partner })
    const word = stepAdultWork(state, v, dt, cfg, () => 0.5)
    if (word) {
      words.push({
        ...word,
        orderedBy: ends[word.speaker]?.orderedBy ?? null,
        carrier: ends[word.speaker]?.carrier ?? null,
        at: { x: v.villagers[word.speaker].x, z: v.villagers[word.speaker].z },
        phases: state.tasks.map((task) => task?.phase ?? null),
        digging: state.tasks.map((_, i) => isDigging(state, i, v)),
      })
    }
  }
  return { state, words }
}

function riverless(v: AdultWorkView): AdultWorkView {
  v.geography.waterHead = null
  v.geography.waterFoot = null
  return v
}

function stageDig(v: AdultWorkView): AdultWorkState {
  const state = createAdultWork(v.villagers.length, CFG)
  stepAdultWork(state, v, CFG.intervalSeconds, CFG, () => 0.5)
  return state
}

function initiatorOf(state: AdultWorkState): number {
  return state.tasks.findIndex((task) => task?.role === 'initiator')
}

function putAtGoal(state: AdultWorkState, v: AdultWorkView, index: number): void {
  const goal = goalOf(taskOf(state, index)!)
  v.villagers[index].x = goal.x
  v.villagers[index].z = goal.z
}

/**
 * Runs out the hold between a word and the act it orders (work-order 1184)
 * without moving anybody and without casting anything new. The body waits for
 * the word to be heard out, and a case that measures what FOLLOWS the word has
 * to wait with it.
 */
function pastHold(state: AdultWorkState, v: AdultWorkView, concept: 'RIVER' | 'DIG' = 'DIG', cfg = CFG): void {
  const dt = 1 / 60
  const next = state.next
  state.next = Infinity
  for (let t = 0; t <= instructionDelay(concept, SHIPPED_VOCABULARY); t += dt) stepAdultWork(state, v, dt, cfg, () => 0.5)
  state.next = next
}

/** Runs the arrived carrier's pour and set-down to their end, casting nothing. */
function setDown(state: AdultWorkState, v: AdultWorkView, index = 0): void {
  for (let f = 0; f <= Math.ceil((balance.waterJarPourSeconds + balance.waterJarPlaceSeconds) * 60) + 3 && (taskOf(state, index)?.carry !== 'none' || taskOf(state, index)?.phase === 'place'); f++) {
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
  }
}

/** `carry`: the returning carrier's jar — already set down (the report is due
 *  at once), or still on his head. */
function threeWordsDue(carry: 'none' | 'fullJar' = 'none'): { state: AdultWorkState; v: AdultWorkView } {
  const v = view(5, [
    // The returning carrier stands at the stand, where his report falls.
    { ...STAND },
    { x: 5, z: 5 },
    { x: 5, z: 5.5 },
    { x: -16, z: -1 },
    { x: -13.6, z: -1 },
  ])
  const state = createAdultWork(5, CFG)
  state.next = Number.POSITIVE_INFINITY
  state.tasks[0] = {
    situation: 'water-back', phase: 'walk', carry, role: 'worker', partner: null, siteIndex: null,
    orderedBy: 1, standSpot: { ...STAND },
    x: STAND.x, z: STAND.z, arrived: false, dug: 0, owes: true,
    say: { at: STAND, aim: STAND }, via: null, age: 0,
  }
  state.tasks[1] = {
    situation: 'dig-first', phase: 'invite', carry: 'digTool', role: 'initiator', partner: 2, siteIndex: 0,
    orderedBy: null, standSpot: null,
    x: v.villagers[2].x, z: v.villagers[2].z, arrived: true, dug: 0, owes: true,
    say: null, via: null, age: 0,
  }
  state.tasks[2] = {
    situation: 'dig-first', phase: 'invite', carry: 'digTool', role: 'partner', partner: 1, siteIndex: 0,
    orderedBy: null, standSpot: null,
    x: -8.6, z: 2, arrived: true, dug: 0, owes: false,
    say: null, via: null, age: 0,
  }
  state.tasks[3] = {
    situation: 'dig-second', phase: 'site', carry: 'digTool', role: 'initiator', partner: 4, siteIndex: 1,
    orderedBy: null, standSpot: null,
    x: -16, z: -1, arrived: true, dug: 0, owes: true,
    say: null, via: null, age: 0,
  }
  state.tasks[4] = {
    situation: 'dig-second', phase: 'site', carry: 'digTool', role: 'partner', partner: 3, siteIndex: 1,
    orderedBy: null, standSpot: null,
    x: -13.6, z: -1, arrived: true, dug: 0, owes: false,
    say: null, via: null, age: 0,
  }
  return { state, v }
}

describe('the adults keep to their four teaching situations', () => {
  it('owns two situations for each of its words', () => {
    expect(ADULT_SITUATIONS.filter((id) => id.startsWith('water-'))).toHaveLength(2)
    expect(ADULT_SITUATIONS.filter((id) => id.startsWith('dig-'))).toHaveLength(2)
  })
})

describe('RIVER is ordered and reported at the village water stand', () => {
  it('assembles both adults at their stand spots before giving the order', () => {
    const v = view(2)
    const state = createAdultWork(2, CFG)
    stepAdultWork(state, v, CFG.intervalSeconds, CFG, () => 0.5)
    for (let i = 0; i < 2; i++) {
      putAtGoal(state, v, i)
      v.villagers[i].x += 0.6 // Inside the old 1.1 m radius, still in the approach lane.
    }
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)).toBeNull()
    expect(state.tasks.every((t) => t && !t.arrived)).toBe(true)
    for (let i = 0; i < 2; i++) putAtGoal(state, v, i)
    // The carrier's arrival is recorded after the sender's first turn.
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)).toMatchObject({ id: 'water-out' })
    // The carrier is still at the stand while the order plays (work-order 1184).
    expect(state.tasks[1]).toMatchObject({ phase: 'wait', carry: 'none' })
    pastHold(state, v, 'RIVER')
    // He steps up to the table for the empty jar first (work-order 1405).
    expect(state.tasks[1]).toMatchObject({ phase: 'take', carry: 'none', arrived: false })
  })

  it('finishes the return walk before delivering, even while the report is held', () => {
    const { state, v } = threeWordsDue('fullJar')
    v.childrenHear = () => true
    v.villagers[0].x += 0.6
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(taskOf(state, 0)).toMatchObject({ arrived: false, carry: 'fullJar', owes: true })
    putAtGoal(state, v, 0)
    setDown(state, v)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(taskOf(state, 0)).toMatchObject({ arrived: true, carry: 'none', owes: true, hushed: true })
  })

  it('empties the jar into the pot, then hands it to the stand once, at the release of the set-down', () => {
    // (step 17: ownership changes at the release event, whatever the frame rate)
    for (const dt of [1 / 30, 1 / 60, 1 / 144, 0.3]) {
      const { state, v } = threeWordsDue('fullJar')
      putAtGoal(state, v, 0)
      const log: Array<{ carry: string; dug: number; phase: string }> = []
      for (let t = 0; t < balance.waterJarPourSeconds + balance.waterJarPlaceSeconds + 1; t += dt) {
        const word = stepAdultWork(state, v, dt, CFG, () => 0.5)
        const task = taskOf(state, 0)!
        // no report before the arm is back
        if (task.phase === 'pour' || task.phase === 'place') expect(word?.id).not.toBe('water-back')
        log.push({ carry: task.carry, dug: task.dug, phase: task.phase })
      }
      expect(log.filter((f, k) => k === 0 || f.carry !== log[k - 1].carry).map((f) => f.carry)).toEqual(['fullJar', 'emptyJar', 'none'])
      expect([...new Set(log.map((f) => f.phase))].slice(0, 3)).toEqual(['pour', 'place', 'walk'])
      // each on the first step that reaches it, also one that ends the act
      const due = (phase: string, at: number) => log.findIndex((_, k) => k > 0 && log[k - 1].phase === phase && log[k - 1].dug + dt >= at)
      expect(log.findIndex((f) => f.carry === 'emptyJar')).toBe(due('pour', balance.waterJarPourSeconds * POUR_EMPTY))
      expect(log.findIndex((f) => f.carry === 'none')).toBe(due('place', balance.waterJarPlaceSeconds * PLACE_RELEASE))
    }
  })

  it('delivers and reports when he reaches the table on the last eligible step', () => {
    const { state, v } = threeWordsDue('fullJar')
    putAtGoal(state, v, 0)
    const dt = 1 / 60
    for (const t of state.tasks) if (t) t.age = CFG.errandSeconds - dt / 2
    const said: Array<string | undefined> = []
    let heard = 0
    for (let k = 0; k < (balance.waterJarPourSeconds + balance.waterJarPlaceSeconds + 4) / dt; k++) {
      said.push(stepAdultWork(state, v, dt, CFG, () => 0.5)?.id)
      if (state.tasks[0]?.holdFor !== undefined) heard += dt
    }
    expect(said).toContain('water-back')
    // heard out: the hold runs on although the errand's time is up, and then ends
    expect(heard).toBeGreaterThan(0.5)
    expect(taskOf(state, 0)).toBeNull()
  })

  it.each([[0, 1], [1, 0]])('hears the report out past the deadline with the carrier at %i and the sender at %i', (carrier, sender) => {
    const { state, v } = threeWordsDue('none')
    const back = state.tasks[0]!
    state.tasks = [null, null]
    v.villagers = [{ ...STAND, free: true }, { ...STAND, free: true }]
    state.tasks[carrier] = { ...back, partner: sender, orderedBy: sender, arrived: true }
    state.tasks[sender] = { ...back, situation: 'water-out', phase: 'send', role: 'initiator', partner: carrier, orderedBy: null, arrived: true, owes: false, say: null }
    const dt = 1 / 60
    // the word falls in the pair's last eligible step
    for (const t of state.tasks) t!.age = CFG.errandSeconds - dt / 2
    expect(stepAdultWork(state, v, dt, CFG, () => 0.5)?.id).toBe('water-back')
    const hold = taskOf(state, carrier)!.holdFor!
    expect(hold).toBeGreaterThan(0.5)
    let heard = 0
    while (state.tasks[carrier] && heard < hold + 1) {
      expect(state.tasks[sender], `the sender listens at ${heard.toFixed(2)} s`).not.toBeNull()
      stepAdultWork(state, v, dt, CFG, () => 0.5)
      heard += dt
    }
    expect(heard).toBeGreaterThan(hold - 2 * dt)
    expect(heard).toBeLessThan(hold + 2 * dt)
    expect(state.tasks).toEqual([null, null])
  })

  it('cancelled at any point of the round leaves the jar to the stand, and nothing else behind', () => {
    const at = (phase: 'take' | 'pour' | 'place', carry: 'none' | 'emptyJar' | 'fullJar', dug: number) => {
      const { state, v } = threeWordsDue('fullJar')
      Object.assign(state.tasks[0]!, { phase, carry, dug, arrived: true, situation: phase === 'take' ? 'water-out' : 'water-back', owes: false })
      stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
      return { state, v }
    }
    const take = balance.waterJarTakeSeconds
    const place = balance.waterJarPlaceSeconds
    const before = at('take', 'none', take * (TAKE_GRAB - 0.1))
    expect(taskOf(before.state, 0)!.carry).toBe('none')
    const after = at('take', 'none', take * TAKE_GRAB)
    expect(taskOf(after.state, 0)!.carry).toBe('emptyJar')
    const pouring = at('pour', 'fullJar', balance.waterJarPourSeconds * (POUR_EMPTY - 0.1))
    expect(taskOf(pouring.state, 0)!.carry).toBe('fullJar')
    const held = at('place', 'emptyJar', place * (PLACE_RELEASE - 0.1))
    expect(taskOf(held.state, 0)!.carry).toBe('emptyJar')
    const done = at('place', 'emptyJar', place * PLACE_RELEASE)
    expect(taskOf(done.state, 0)!.carry).toBe('none')
    for (const { state, v } of [before, after, pouring, held, done]) {
      const { phase, carry } = taskOf(state, 0)!
      clearTask(state, 0)
      let last = carryOf(state, 0)
      expect(last, `${phase}: the release itself takes no jar away`).toBe(carry)
      for (let f = 0; f < 400; f++) {
        const from = taskOf(state, 0)?.phase
        stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
        const now = carryOf(state, 0)
        // the hand empties only in the set-down or the take run backwards
        if (last !== 'none' && now === 'none') {
          expect(['place', 'putback'], phase).toContain(from)
          // and only once the jar has come down onto the plank
          const [length, release] = from === 'place' ? [place, PLACE_RELEASE] : [take, 1 - TAKE_GRAB]
          const past = taskOf(state, 0)!.dug - release * length
          expect(past, phase).toBeGreaterThanOrEqual(-1e-9)
          // nor does the hand keep it beyond that point: one tick at most
          expect(past, phase).toBeLessThanOrEqual(1 / 60 + 1e-9)
        }
        last = now
      }
      expect(last).toBe('none')
      expect(state.tasks[0], `${phase}: his errand is over`).toBeNull()
    }
  })

  it('speaks both water words at the STAND, never at the water', () => {
    const { words } = run(view(6), 240)
    const river = words.filter((word) => word.concept === 'RIVER')
    expect(new Set(river.map((word) => word.id))).toEqual(new Set(['water-out', 'water-back']))
    for (const word of river) {
      // BOTH UTTERANCES FALL INSIDE THE VILLAGE, at the stand beside the fire —
      // they used to fall at the water path's head out at the edge of the built
      // ground, which is also where the children's bank game is heard.
      // At the stand: the carrier ON it, the sender a body's width off it.
      expect(Math.hypot(word.at.x - STAND.x, word.at.z - STAND.z))
        .toBeLessThanOrEqual(JOIN_STAND_OFF + WORK_ARRIVE_RADIUS)
      expect(Math.hypot(word.at.x - FOOT.x, word.at.z - FOOT.z)).toBeGreaterThan(4)
      expect(Math.hypot(word.at.x - FILL.x, word.at.z - FILL.z)).toBeGreaterThan(4)
    }
    // THE ORDER points at the river; THE REPORT points into the storage pot
    // he just filled (work-order 1695).
    for (const word of river.filter((w) => w.id === 'water-out')) {
      expect({ x: word.aim.x, z: word.aim.z }).toEqual(FOOT)
    }
    expect(river.some((w) => w.id === 'water-back')).toBe(true)
    for (const word of river.filter((w) => w.id === 'water-back')) {
      expect(Math.hypot(word.aim.x - FOOT.x, word.aim.z - FOOT.z)).toBeGreaterThan(4)
      // At the pot's mouth beside the plank, not at a person or at the ground.
      const { x, z, height } = balance.waterStandPot
      expect(Math.hypot(word.aim.x - STAND.x, word.aim.z - STAND.z)).toBeCloseTo(Math.hypot(x, z), 6)
      expect(word.aim.y).toBeCloseTo(height, 6)
    }
  })

  it('never speaks to nobody: every water word names a villager as its speaker', () => {
    const { words } = run(view(6), 240)
    for (const word of words.filter((w) => w.concept === 'RIVER')) {
      expect(word.speaker).toBeGreaterThanOrEqual(0)
      expect(word.speaker).toBeLessThan(6)
    }
  })

  it('holds a hearing child`s word rather than spending it', () => {
    // THE WATER WORD IS GATED BY A HEARING CHILD exactly as the two DIG
    // utterances are: only the DIG branches carried that check before.
    const deaf = run(view(6), 240)
    const heard = run(view(6, undefined, () => true, () => true), 60)
    expect(deaf.words.some((w) => w.concept === 'RIVER')).toBe(true)
    expect(heard.words.some((w) => w.concept === 'RIVER')).toBe(false)
  })

  it('runs the same round every time, with one jar that is always somebody\'s or the stand\'s', () => {
    const v = view(6)
    const state = createAdultWork(6, CFG)
    // Every round as its order of acts and loads, from the casting to the release.
    const rounds: string[][] = []
    let round: string[] | null = null
    for (let elapsed = 0; elapsed < 600; elapsed += 1 / 60) {
      walkFrame(state, v, 1 / 60)
      const word = stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
      if (word?.concept === 'RIVER') round?.push(word.id)
      const holders = state.tasks.filter((t) => t?.carry === 'emptyJar' || t?.carry === 'fullJar')
      expect(holders.length).toBeLessThanOrEqual(1)
      const carrier = state.tasks.find((t) => t?.role === 'partner' && t.situation.startsWith('water'))
      if (carrier) {
        if (!round) {
          // it opens with the jar on the stand, whatever went before
          expect(holders).toHaveLength(0)
          rounds.push(round = [])
        }
        const now = `${carrier.phase}:${carrier.carry}`
        if (round[round.length - 1] !== now) round.push(now)
      } else {
        expect(holders).toHaveLength(0)
        round = null
      }
    }
    if (round) rounds.pop() // still under way
    expect(rounds.length).toBeGreaterThan(2)
    for (const one of rounds) {
      expect(one).toEqual(['wait:none', 'water-out', 'wait:none', 'take:none', 'take:emptyJar', 'fetch:emptyJar', 'fill:emptyJar', 'walk:fullJar', 'pour:fullJar', 'pour:emptyJar', 'place:emptyJar', 'place:none', 'walk:none', 'water-back', 'walk:none'])
    }
    // nothing is kept of a round: the state holds no count of jars or deliveries
    expect(Object.keys(state).filter((key) => key !== 'floor').sort()).toEqual(Object.keys(createAdultWork(6, CFG)).sort())
  })

  it('gives the order and the report to TWO different men', () => {
    const { words } = run(view(6), 240)
    const out = words.filter((w) => w.id === 'water-out')
    const back = words.filter((w) => w.id === 'water-back')
    expect(out.length).toBeGreaterThan(0)
    expect(back.length).toBeGreaterThan(0)
    // The sender orders, the carrier reports: the same man never does both for
    // one errand, which is what stopped the inhabitant narrating his own act.
    // PER ERRAND, not across the run. Counting distinct speakers over a whole
    // window passes even when every sender reports his own errand: what has to
    // hold is that EACH report comes from someone other than the man who ordered
    // THAT errand.
    for (const report of back) {
      expect(report.orderedBy).not.toBeNull()
      expect(report.orderedBy).not.toBe(report.speaker)
    }
    // And every report answers an order that was actually given, by that sender
    // to that carrier.
    const ordered = out.map((w) => `${w.speaker}->${w.carrier}`)
    for (const report of back) expect(ordered).toContain(`${report.orderedBy}->${report.speaker}`)
  })

  it('carries the empty jar out and the full jar back', () => {
    const v = view(4)
    const state = createAdultWork(4, CFG)
    const carried = new Set<string>()
    for (let elapsed = 0; elapsed < 240; elapsed += 1 / 60) {
      walkFrame(state, v, 1 / 60)
      for (let i = 0; i < 4; i++) {
        const task = taskOf(state, i)
        // (at the pot and the plank the jar runs empty: that is the pour)
        if (task && task.phase !== 'pour' && task.phase !== 'place') carried.add(`${task.situation}:${carryOf(state, i)}`)
      }
      stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    }
    expect(carried).toContain('water-out:emptyJar')
    expect(carried).toContain('water-back:fullJar')
    // AND THE FULL JAR IS NEVER CARRIED OUT, nor the empty one back: the flip
    // happens at the water and only there (work-order 1087).
    expect(carried).not.toContain('water-out:fullJar')
    expect(carried).not.toContain('water-back:emptyJar')
  })
})

// --- The fill is an act with its own phase (work-order 1087) ---------------
//
// The jar used to flip to 'fullJar' when a SECOND villager was cast at the
// water, so the full jar came from nowhere and the same man in practice went
// down and came up. What is pinned here is the one round trip: the carrier walks
// THROUGH the path's landing to the water, dips for a configured hold, and only
// then turns round with a full jar.
describe('the water carrier dips his jar at the water (work-order 1087)', () => {
  it('reaches the fill without stepping past it at the scene’s 100 ms frame cap', () => {
    const dt = 0.1
    const pace = balance.villageLife.adultErrands.pace
    expect(pace * dt).toBeGreaterThan(2 * balance.bankFillArrivalRadius)

    // At full pace the last stride would cross the entire arrival circle.
    // A carrier facing away must also finish turning and reach the same spot.
    for (const [gap, headingOffset] of [[0.06, 0], [0.19, 0], [0.19, Math.PI]]) {
      const bearing = 0.7
      const dx = Math.sin(bearing)
      const dz = Math.cos(bearing)
      const v = view(1, [{ x: FILL.x - dx * gap, z: FILL.z - dz * gap }])
      const me = v.villagers[0]
      const state = createAdultWork(1, CFG)
      state.next = Infinity
      state.tasks[0] = {
        situation: 'water-out', phase: 'fetch', carry: 'emptyJar', role: 'partner', partner: null, siteIndex: null,
        orderedBy: null, standSpot: { ...STAND },
        ...FILL, arrived: false, dug: 0, owes: false, say: null, via: null, age: 0,
      }

      let speed = pace
      let yaw = bearing + headingOffset
      let remaining = gap
      for (let frame = 0; frame < 20; frame++) {
        stepAdultWork(state, v, dt, CFG, () => 0.5)
        if (taskOf(state, 0)?.phase === 'fill') break
        speed = setOffSpeed(speed, pace, dt)
        const step = walkStepLength(remaining, speed, dt)
        const turn = steerHeading(yaw, bearing, speed, dt)
        yaw = turn.yaw
        const moved = step * turn.pace
        me.x += dx * moved
        me.z += dz * moved
        speed = keptPace(speed, moved, step)
        const next = (FILL.x - me.x) * dx + (FILL.z - me.z) * dz
        expect(next).toBeGreaterThanOrEqual(-1e-9)
        expect(next).toBeLessThanOrEqual(remaining + 1e-9)
        remaining = next
      }
      expect(taskOf(state, 0)).toMatchObject({ phase: 'fill', arrived: true, carry: 'emptyJar' })
      expect(Math.hypot(FILL.x - me.x, FILL.z - me.z)).toBeLessThanOrEqual(balance.bankFillArrivalRadius)
    }
  })

  const fillFrames = () => {
    const v = view(4)
    const state = createAdultWork(4, CFG)
    const seen: Array<{ f: number; i: number; phase: string; carry: string; goal: { x: number; z: number } }> = []
    let f = 0
    for (let elapsed = 0; elapsed < 240; elapsed += 1 / 60) {
      walkFrame(state, v, 1 / 60)
      for (let i = 0; i < 4; i++) {
        const task = taskOf(state, i)
        if (task && task.situation.startsWith('water-')) {
          seen.push({ f, i, phase: task.phase, carry: carryOf(state, i), goal: goalOf(task) })
        }
      }
      stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
      f++
    }
    return seen
  }

  it('sends the carrier to the water, not to the path`s landing', () => {
    const outward = fillFrames().filter((f) => f.phase === 'fetch')
    expect(outward.length).toBeGreaterThan(0)
    // Every outward goal is either the head he speaks at (the `via`) or the FILL
    // spot. The foot is never a destination any more.
    for (const f of outward) {
      const atHead = Math.hypot(f.goal.x - HEAD.x, f.goal.z - HEAD.z) < 1e-6
      const atFill = Math.hypot(f.goal.x - FILL.x, f.goal.z - FILL.z) < 1e-6
      expect(atHead || atFill).toBe(true)
    }
    expect(outward.some((f) => Math.hypot(f.goal.x - FILL.x, f.goal.z - FILL.z) < 1e-6)).toBe(true)
  })

  it('holds a fill phase between the walk down and the walk back, jar still empty', () => {
    const seen = fillFrames()
    const filling = seen.filter((f) => f.phase === 'fill')
    expect(filling.length).toBeGreaterThan(0)
    // The jar is EMPTY for the whole dip — it fills by being dipped, not by
    // being sent.
    for (const f of filling) expect(f.carry).toBe('emptyJar')
    // ... and EACH dip lasts what it is configured to last. The run spans many
    // errands, so the frames are grouped into the individual holds first: a new
    // hold begins wherever the same carrier's fill frames are not consecutive.
    // Grouped PER CARRIER: two carriers can dip at once, and their frames
    // interleave, so a single running group would split every hold into ones.
    const holds: Array<{ i: number; last: number; frames: number }> = []
    const open = new Map<number, { i: number; last: number; frames: number }>()
    for (const frame of filling) {
      const mine = open.get(frame.i)
      if (mine && mine.last === frame.f - 1) {
        mine.last = frame.f
        mine.frames++
      } else {
        const started = { i: frame.i, last: frame.f, frames: 1 }
        open.set(frame.i, started)
        holds.push(started)
      }
    }
    // A hold counts only where the return leg was actually observed after it —
    // the sampling window cuts the last dip in half, and half a dip measures the
    // window rather than the hold.
    const completed = holds.filter((h) =>
      seen.some((frame) => frame.i === h.i && frame.f === h.last + 1 && frame.phase === 'walk'),
    )
    expect(completed.length).toBeGreaterThan(1)
    const expected = balance.bankFillSeconds * 60
    // One frame of slack each way: the phase opens on the arrival frame and
    // closes on the frame that crosses the threshold.
    for (const hold of completed) {
      expect(hold.frames).toBeGreaterThanOrEqual(Math.floor(expected) - 1)
      expect(hold.frames).toBeLessThanOrEqual(Math.ceil(expected) + 1)
    }
  })

  it('sets the jar down even when a child in earshot holds the report back', () => {
    // THE DELIVERY IS NOT THE WORD. Behind the hearing gate the jar was hostage
    // to a passing child: the errand ran into its backstop and was cleared with
    // the water still on the carrier's head, so a fetched jar was DELETED. The
    // report may wait; the water may not.
    const { state, v } = threeWordsDue('fullJar')
    let heard = true
    const listening: AdultWorkView = { ...v, childrenHear: () => heard }
    const carrier = 0
    stepAdultWork(state, listening, 1 / 60, CFG, () => 0.5)
    setDown(state, listening)

    const hushedWord = stepAdultWork(state, listening, 1 / 60, CFG, () => 0.5)
    expect(hushedWord).toBeNull()
    expect(carryOf(state, carrier)).toBe('none')
    expect(taskOf(state, carrier)).toMatchObject({ hushed: true, owes: true })

    // And once the children move off, the report falls.
    heard = false
    const word = stepAdultWork(state, listening, 1 / 60, CFG, () => 0.5)
    expect(word).toMatchObject({ id: 'water-back', concept: 'RIVER', speaker: carrier })
    // The report ends the errand when it has been HEARD OUT (work-order 1184):
    // the carrier stands at the stand through the hold.
    expect(taskOf(state, carrier)).not.toBeNull()
    pastHold(state, listening, 'RIVER')
    expect(taskOf(state, carrier)).toBeNull()
  })

  it('is ONE errand held by ONE carrier, not two castings', () => {
    const seen = fillFrames()
    const outward = new Set(seen.filter((f) => f.phase === 'fetch' || f.phase === 'fill').map((f) => f.i))
    const back = new Set(seen.filter((f) => f.phase === 'walk').map((f) => f.i))
    expect(outward.size).toBeGreaterThan(0)
    // The man who walked back is a man who walked down: no return leg belongs to
    // a villager the errand never sent.
    for (const i of back) expect(outward.has(i)).toBe(true)
    // AND IN ORDER WITHIN EACH ERRAND, not merely somewhere in the window.
    // Run-wide sets pass when villager 3 fetches for one errand and walks back
    // for the NEXT — which is exactly the two castings this point removed. So
    // every carrier's legs are walked as a state machine: he may take a fresh
    // errand after finishing one, but no return leg may follow anything but the
    // dip that filled the jar it carries.
    const NEXT: Record<string, readonly string[]> = {
      start: ['fetch'],
      fetch: ['fetch', 'fill'],
      fill: ['fill', 'walk'],
      walk: ['walk', 'fetch'],
    }
    const leg = new Map<number, string>()
    for (const f of seen) {
      // The SENDER stands in these frames too, on 'send' and 'wait'; his legs are
      // not the carrier's and are not walked here.
      if (f.phase !== 'fetch' && f.phase !== 'fill' && f.phase !== 'walk') continue
      const was = leg.get(f.i) ?? 'start'
      expect(NEXT[was], `villager ${f.i} went ${was} -> ${f.phase} at frame ${f.f}`).toContain(f.phase)
      leg.set(f.i, f.phase)
    }
  })
})

// Point 1590: the walk back from the fill used to head for the stand at once
// and ran on through the shallows along the bank. It now steps straight back
// onto land first (the layout's `bankFillExit`), then turns for the table.
describe('the carrier leaves the water by the shortest way (point 1590)', () => {
  it('heads for the exit on land first, passes it, then walks to the table', () => {
    const EXIT = { x: FILL.x - 2, z: FILL.z }
    const v = view(4)
    v.geography.waterExit = { ...EXIT }
    const state = createAdultWork(4, CFG)
    const last = new Map<number, string>()
    let returns = 0
    let reports = 0
    const goalsAfterFill = new Map<number, Array<{ x: number; z: number }>>()
    for (let elapsed = 0; elapsed < 240; elapsed += 1 / 60) {
      walkFrame(state, v, 1 / 60)
      const word = stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
      if (word?.id === 'water-back') reports++
      for (let i = 0; i < 4; i++) {
        const t = taskOf(state, i)
        if (!t || t.situation !== 'water-back' || t.phase !== 'walk') {
          if (!t || t.phase !== 'walk') last.set(i, t?.phase ?? 'none')
          continue
        }
        if (last.get(i) === 'fill') {
          returns++
          // The first goal of the walk back is the exit, not the table.
          expect(goalOf(t)).toEqual(EXIT)
          goalsAfterFill.set(i, [])
        }
        const goal = goalOf(t)
        const seen = goalsAfterFill.get(i)
        if (seen && (seen.length === 0 || seen[seen.length - 1].x !== goal.x || seen[seen.length - 1].z !== goal.z)) {
          seen.push(goal)
          // It turns for the table only once the exit is reached.
          if (seen.length === 2) {
            const me = v.villagers[i]
            expect(Math.hypot(me.x - EXIT.x, me.z - EXIT.z)).toBeLessThanOrEqual(balance.bankFillExit.arrivalRadius + CFG.pace / 60)
          }
        }
        last.set(i, 'walk')
      }
    }
    expect(returns).toBeGreaterThan(0)
    for (const goals of goalsAfterFill.values()) {
      expect(goals[0]).toEqual(EXIT)
      expect(goals.length).toBeGreaterThanOrEqual(2)
    }
    // The errand still ends in its report at the stand.
    expect(reports).toBeGreaterThan(0)
  })
})

describe('the water carrier works AT the table (work-order 1405)', () => {
  /** One whole errand, frame by frame: every frame's carrier task and place. */
  function errandFrames() {
    const v = view(6)
    const state = createAdultWork(6, CFG)
    const frames: Array<{ i: number; phase: string; carry: string; x: number; z: number; arrived: boolean; dug: number; spot: { x: number; z: number } | null }> = []
    // Each word with the speaker's spot of its own frame.
    const words: Array<{ word: SpokenWord; spot: { x: number; z: number } | null }> = []
    const dt = 1 / 60
    for (let f = 0; f < 240 * 60; f++) {
      walkFrame(state, v, dt)
      const spots = state.tasks.map((t) => t?.standSpot ?? null)
      const word = stepAdultWork(state, v, dt, CFG, () => 0.5)
      if (word) words.push({ word, spot: spots[word.speaker] ?? null })
      state.tasks.forEach((t, i) => {
        if (t?.role === 'partner' && t.situation.startsWith('water')) {
          frames.push({ i, phase: t.phase, carry: t.carry, x: v.villagers[i].x, z: v.villagers[i].z, arrived: t.arrived, dug: t.dug, spot: t.standSpot })
        }
      })
    }
    return { frames, words, state }
  }
  const fromStand = (p: { x: number; z: number }) => Math.hypot(p.x - STAND.x, p.z - STAND.z)
  const atTable = balance.waterStandReach + balance.waterStandTableArrivalRadius + 1e-6

  it('pours out and sets down standing at the table, not on the 2.4 m ring', () => {
    const { frames } = errandFrames()
    const downs = frames.filter((f) => f.phase === 'pour' || f.phase === 'place')
    expect(downs.length).toBeGreaterThan(0)
    for (const d of downs) expect(fromStand(d)).toBeLessThanOrEqual(atTable)
    expect(atTable).toBeLessThan(JOIN_STAND_OFF - 1)
  })

  it('takes the empty jar up at the table, partway through a visible take', () => {
    const { frames } = errandFrames()
    const taking = frames.filter((f) => f.phase === 'take' && f.arrived)
    expect(taking.length).toBeGreaterThan(0)
    for (const f of taking) {
      expect(fromStand(f)).toBeLessThanOrEqual(atTable)
      // Empty-handed while he reaches, the jar in his hand from the grab on.
      expect(f.carry).toBe(f.dug >= balance.waterJarTakeSeconds * TAKE_GRAB - 1e-9 ? 'emptyJar' : 'none')
    }
    // The jar is never in his hand before he has reached the table for it.
    for (const f of frames.filter((f) => f.phase === 'wait' || (f.phase === 'take' && !f.arrived))) expect(f.carry).toBe('none')
    // And EACH take runs its configured length before he sets off.
    const runs: number[] = []
    const open = new Map<number, number>()
    for (const f of frames) {
      if (f.phase === 'take' && f.arrived) open.set(f.i, (open.get(f.i) ?? 0) + 1)
      else if (open.has(f.i)) {
        runs.push(open.get(f.i)!)
        open.delete(f.i)
      }
    }
    expect(runs.length).toBeGreaterThan(0)
    for (const n of runs) expect(n).toBeGreaterThanOrEqual(Math.floor(balance.waterJarTakeSeconds * 60) - 1)
  })

  it('points the report at the storage pot he just filled', () => {
    const { words, frames } = errandFrames()
    const reports = words.filter((w) => w.word.id === 'water-back')
    expect(reports.length).toBeGreaterThan(0)
    expect(frames.length).toBeGreaterThan(0)
    for (const { word, spot } of reports) {
      // The stand's front faces the carrier's own spot, where the pot is drawn.
      expect(spot).not.toBeNull()
      expect(word.aim).toEqual(potWater(STAND, spot))
    }
  })
})

describe('DIG is a summons said twice', () => {
  it('walks to a free adult and addresses the invitation to that person', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const task = taskOf(state, initiator)!
    const partner = task.partner!
    expect(task.phase).toBe('invite')
    expect(task.arrived).toBe(false)
    expect(taskOf(state, partner)).toMatchObject({ role: 'partner', phase: 'invite', arrived: true })

    putAtGoal(state, v, initiator)
    const word = stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(word).toMatchObject({ concept: 'DIG', speaker: initiator, purpose: 'invitation' })
    expect(word?.aim).toEqual({ x: v.villagers[partner].x, y: 1, z: v.villagers[partner].z })
  })

  it('does not partly start the joint walk when the initiator has lost its standing spot', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const task = taskOf(state, initiator)!
    const partner = taskOf(state, task.partner!)!
    task.standSpot = null
    putAtGoal(state, v, initiator)
    const before = { x: task.x, z: task.z }

    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)

    expect(task).toMatchObject({ ...before, phase: 'invite' })
    expect(partner).toMatchObject({ phase: 'invite', arrived: true })
    expect(task.pendingWord).toBeUndefined()
  })

  it('sends the invited pair toward one site, says DIG there, then starts both digging', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    putAtGoal(state, v, initiator)
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)?.purpose).toBe('invitation')
    // The invitation is heard out before either man sets off (work-order 1184).
    expect(taskOf(state, initiator)!.phase).toBe('invite')
    pastHold(state, v)

    const first = taskOf(state, initiator)!
    const second = taskOf(state, partner)!
    expect(first.phase).toBe('site')
    expect(second.phase).toBe('site')
    expect(first.arrived).toBe(false)
    expect(second.arrived).toBe(false)
    expect(first.siteIndex).toBe(second.siteIndex)
    const site = v.geography.digSites[first.siteIndex!]
    for (const task of [first, second]) {
      const goal = goalOf(task)
      expect(Math.hypot(goal.x - site.x, goal.z - site.z)).toBeCloseTo(DIG_RIM_DISTANCE)
      expect(clearOfSpoil(site, goal.x, goal.z)).toBe(true)
    }

    putAtGoal(state, v, initiator)
    putAtGoal(state, v, partner)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5) // both arrival flags
    const atSite = stepAdultWork(state, v, utteranceSeconds(4) + balance.communication.consequenceSeconds, CFG, () => 0.5)
    expect(atSite).toMatchObject({ concept: 'DIG', speaker: initiator, purpose: 'site' })
    expect(atSite?.aim).toEqual({ x: site.x, y: 0, z: site.z })
    // Neither blade moves until the word at the hole has been heard out.
    expect(isDigging(state, initiator, v)).toBe(false)
    pastHold(state, v)
    expect(isDigging(state, initiator, v)).toBe(true)
    expect(isDigging(state, partner, v)).toBe(true)
  })

  it('keeps both real tools through the invitation, walk, and whole stroke', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    expect(carryOf(state, initiator)).toBe('digTool')
    expect(carryOf(state, partner)).toBe('digTool')
    putAtGoal(state, v, initiator)
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)?.purpose).toBe('invitation')
    expect(carryOf(state, initiator)).toBe('digTool')
    expect(carryOf(state, partner)).toBe('digTool')
    // Through the invitation's hold into the joint walk (work-order 1184).
    pastHold(state, v)
    expect(taskOf(state, initiator)!.phase).toBe('site')
    expect(taskOf(state, partner)!.phase).toBe('site')
    expect(carryOf(state, initiator)).toBe('digTool')
    expect(carryOf(state, partner)).toBe('digTool')
    putAtGoal(state, v, initiator)
    putAtGoal(state, v, partner)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    const atSite = stepAdultWork(state, v, utteranceSeconds(4) + balance.communication.consequenceSeconds, CFG, () => 0.5)
    expect(atSite?.purpose).toBe('site')
    // Through the word at the hole into the stroke itself.
    pastHold(state, v)
    expect(isDigging(state, initiator, v)).toBe(true)
    expect(isDigging(state, partner, v)).toBe(true)
    for (let t = 0; t < DIG_CYCLE_SECONDS; t += 1 / 60) stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(carryOf(state, initiator)).toBe('digTool')
    expect(carryOf(state, partner)).toBe('digTool')
  })

  it('uses two different sites for the two bouts in a teaching round', () => {
    const { words } = run(riverless(view(6)), 180)
    const siteWords = words.filter((word) => word.purpose === 'site')
    expect(siteWords.some((word) => word.id === 'dig-first')).toBe(true)
    expect(siteWords.some((word) => word.id === 'dig-second')).toBe(true)
    const first = siteWords.find((word) => word.id === 'dig-first')!
    const second = siteWords.find((word) => word.id === 'dig-second')!
    expect(`${first.aim.x},${first.aim.z}`).not.toBe(`${second.aim.x},${second.aim.z}`)
  })

  it('never stages a solo bout when no second adult is free', () => {
    const v = riverless(view(5))
    const state = createAdultWork(5, CFG)
    for (let elapsed = 0; elapsed < 30; elapsed += 1 / 60) {
      for (let i = 0; i < v.villagers.length; i++) v.villagers[i].free = i === 0 && !taskOf(state, i)
      stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    }
    expect(state.staged['dig-first'] ?? 0).toBe(0)
    expect(state.staged['dig-second'] ?? 0).toBe(0)
    expect(state.tasks.every((task) => task === null)).toBe(true)
  })

  it('invites only a free adult standing clear of the children`s ground', () => {
    const positions = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 14, z: 0 }, { x: 3, z: 0 }]
    const v = riverless(view(4, positions, undefined, undefined, (x) => x > 10))
    const state = stageDig(v)
    const initiator = initiatorOf(state)

    expect(taskOf(state, initiator)?.partner).toBe(2)
    expect(v.invitationClear(v.villagers[2].x, v.villagers[2].z)).toBe(true)
  })

  it('skips a dig bout when no free partner stands clear of the children`s ground', () => {
    const v = riverless(view(4, undefined, undefined, undefined, () => false))
    const state = stageDig(v)

    expect(state.tasks.every((task) => task === null)).toBe(true)
    expect(state.staged['dig-first'] ?? 0).toBe(0)
  })

  it('holds both utterances while a child can hear and resumes each afterwards', () => {
    let audibleToChild = true
    const v = riverless(view(4, undefined, undefined, () => audibleToChild))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    putAtGoal(state, v, initiator)

    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)).toBeNull()
    expect(taskOf(state, initiator)).toMatchObject({ phase: 'invite', owes: true, hushed: true })
    audibleToChild = false
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)?.purpose).toBe('invitation')
    pastHold(state, v)

    putAtGoal(state, v, initiator)
    putAtGoal(state, v, partner)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    audibleToChild = true
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)).toBeNull()
    expect(taskOf(state, initiator)).toMatchObject({ phase: 'site', owes: true, hushed: true })
    expect(isDigging(state, initiator, v)).toBe(false)
    audibleToChild = false
    expect(stepAdultWork(state, v, utteranceSeconds(4) + balance.communication.consequenceSeconds, CFG, () => 0.5)?.purpose).toBe('site')
    pastHold(state, v)
    expect(isDigging(state, initiator, v)).toBe(true)
    expect(isDigging(state, partner, v)).toBe(true)
  })

  it('holds the site word when a bystander enters the hole after staging', () => {
    const v = riverless(view(5))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    putAtGoal(state, v, initiator)
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)?.purpose).toBe('invitation')
    pastHold(state, v)

    const site = v.geography.digSites[taskOf(state, initiator)!.siteIndex!]
    const bystander = v.villagers.findIndex((_, i) => i !== initiator && i !== partner)
    v.villagers[bystander].x = site.x
    v.villagers[bystander].z = site.z
    putAtGoal(state, v, initiator)
    putAtGoal(state, v, partner)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)

    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)).toBeNull()
    expect(taskOf(state, initiator)).toMatchObject({ phase: 'site', owes: true, hushed: true })
    expect(isDigging(state, initiator, v)).toBe(false)

    v.villagers[bystander].x = 40
    v.villagers[bystander].z = 40
    expect(stepAdultWork(state, v, utteranceSeconds(4) + balance.communication.consequenceSeconds, CFG, () => 0.5)?.purpose).toBe('site')
    pastHold(state, v)
    expect(isDigging(state, initiator, v)).toBe(true)
    expect(isDigging(state, partner, v)).toBe(true)
  })
})

describe('both diggers work the rim of their own site', () => {
  const RIM_SLACK = balance.villageLife.adultErrands.digStandTolerance

  function seeded(seed: number): () => number {
    let s = (seed * 2654435761) >>> 0
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 0x100000000
    }
  }

  /** A village of four adults and three sites, all shifted by the seed: the
   *  defect of work-order 1125 was every bout, so the sweep has to see the
   *  same answer at every layout it can reach. */
  function scattered(rand: () => number): AdultWorkView {
    const v = riverless(view(4, Array.from({ length: 4 }, () => ({ x: (rand() - 0.5) * 26, z: (rand() - 0.5) * 26 }))))
    v.geography.digSites = [
      { x: -11 + (rand() - 0.5) * 9, z: 2 + (rand() - 0.5) * 9, kind: 'pit' },
      { x: -16 + (rand() - 0.5) * 9, z: -1 + (rand() - 0.5) * 9, kind: 'postHole' },
      { x: -4 + (rand() - 0.5) * 9, z: -19 + (rand() - 0.5) * 9, kind: 'patch' },
    ]
    return v
  }

  it('holds every digging body inside its working rim across many seeds', () => {
    let seen = 0
    for (let seed = 1; seed <= 40; seed++) {
      const rand = seeded(seed)
      const v = scattered(rand)
      const state = createAdultWork(v.villagers.length, CFG)
      const dt = 1 / 60
      for (let elapsed = 0; elapsed < 120; elapsed += dt) {
        walkFrame(state, v, dt)
        stepAdultWork(state, v, dt, CFG, rand)
        for (let i = 0; i < v.villagers.length; i++) {
          const task = taskOf(state, i)
          if (!task || task.phase !== 'dig' || task.siteIndex === null) continue
          const site = v.geography.digSites[task.siteIndex]
          const away = Math.hypot(v.villagers[i].x - site.x, v.villagers[i].z - site.z)
          expect(away).toBeLessThanOrEqual(DIG_RIM_DISTANCE + RIM_SLACK)
          expect(isDigging(state, i, v)).toBe(true)
          seen++
        }
      }
    }
    // The sweep is worthless if it never reached a bout.
    expect(seen).toBeGreaterThan(1000)
  })

  it('stands the pair across the hole rather than shoulder to shoulder', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rand = seeded(seed)
      const v = scattered(rand)
      const state = createAdultWork(v.villagers.length, CFG)
      const dt = 1 / 60
      let checked = 0
      for (let elapsed = 0; elapsed < 120 && checked === 0; elapsed += dt) {
        walkFrame(state, v, dt)
        stepAdultWork(state, v, dt, CFG, rand)
        const first = state.tasks.findIndex((t) => t?.phase === 'dig' && t.role === 'initiator')
        if (first < 0) continue
        const mate = taskOf(state, first)!.partner!
        const site = v.geography.digSites[taskOf(state, first)!.siteIndex!]
        const one = v.villagers[first]
        const other = v.villagers[mate]
        // THE HOLE IS BETWEEN THEM, MEASURED AS SUCH. A midpoint reading proves
        // nothing — both bodies are inside the rim, so their middle always is
        // too, and two men side by side on one arc pass it. What has to hold is
        // that their bearings from the site point OPPOSITE ways and that the
        // line joining them runs through the pit rather than past it.
        const a = { x: one.x - site.x, z: one.z - site.z }
        const b = { x: other.x - site.x, z: other.z - site.z }
        const span = Math.hypot(a.x - b.x, a.z - b.z)
        expect(a.x * b.x + a.z * b.z).toBeLessThan(0)
        expect(Math.abs(a.x * b.z - a.z * b.x) / span).toBeLessThanOrEqual(RIM_SLACK)
        expect(span).toBeGreaterThan(DIG_RIM_DISTANCE)
        checked++
      }
      expect(checked).toBe(1)
    }
  })

  it('lets a body that ended up away from its site stand idle instead of digging', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    putAtGoal(state, v, initiator)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    pastHold(state, v) // the invitation is heard out before the joint walk
    putAtGoal(state, v, initiator)
    putAtGoal(state, v, partner)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    stepAdultWork(state, v, utteranceSeconds(4) + balance.communication.consequenceSeconds, CFG, () => 0.5)
    pastHold(state, v) // and so is the word at the hole
    expect(isDigging(state, partner, v)).toBe(true)

    // The old join stand, 2.4 m out: a full stroke there hoed unbroken ground.
    const site = v.geography.digSites[taskOf(state, partner)!.siteIndex!]
    v.villagers[partner].x = site.x + JOIN_STAND_OFF
    v.villagers[partner].z = site.z
    expect(isDigging(state, partner, v)).toBe(false)
    expect(isDigging(state, initiator, v)).toBe(true)
  })

  it('credits the excavation nothing for a body that is standing idle', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    putAtGoal(state, v, initiator)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    pastHold(state, v) // the invitation is heard out before the joint walk
    putAtGoal(state, v, initiator)
    putAtGoal(state, v, partner)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    stepAdultWork(state, v, utteranceSeconds(4) + balance.communication.consequenceSeconds, CFG, () => 0.5)
    pastHold(state, v) // and so is the word at the hole
    const siteIndex = taskOf(state, partner)!.siteIndex!
    const site = v.geography.digSites[siteIndex]

    const dugSoFar = () => digProgressOf(state, v.geography.digSites.length)[siteIndex].dug

    // Both at the rim: the hole takes both men's seconds.
    const dt = 1 / 60
    const withPair = dugSoFar()
    stepAdultWork(state, v, dt, CFG, () => 0.5)
    expect(dugSoFar() - withPair).toBeCloseTo(dt * 2)

    // One of them displaced: his stroke stops, and so does his credit. A hole
    // that kept deepening under an idle body would complete without being dug.
    v.villagers[partner].x = site.x + JOIN_STAND_OFF
    v.villagers[partner].z = site.z
    const alone = dugSoFar()
    stepAdultWork(state, v, dt, CFG, () => 0.5)
    expect(dugSoFar() - alone).toBeCloseTo(dt)
  })
})

describe('digging records work at the site', () => {
  it('crosses one strike per tool cycle', () => {
    let strikes = 0
    const dt = 1 / 60
    for (let t = 0; t < DIG_CYCLE_SECONDS * 10; t += dt) if (digStrikeCrossed(t, t + dt)) strikes++
    expect(strikes).toBe(10)
  })

  it('counts one strike per drawn blade contact, whatever the frame steps, a pause or an interruption', () => {
    // the glTF stroke shape: a longer period, the blade meeting the ground inside it
    const stroke = { seconds: 2.4, strikeAt: 0.93 }
    let seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (const phase of [0, 0.37, 1.11, 2.39]) {
      let dug = 0
      let counted = 0
      let drawn = 0
      for (let k = 0; k < 4000; k++) {
        // variable steps, frames with no time (a pause), stretches where the
        // bout is interrupted and the work clock (and the drawn stroke) stands
        const dt = k % 97 < 9 ? 0 : k % 211 < 30 ? 0 : rand() * 0.12
        const before = dug
        dug += dt
        if (digStrikeCrossed(before, dug, phase, stroke)) counted++
        // the drawn stroke is the clip at (dug + phase) mod its period: a
        // contact is drawn where that passes the blade's instant
        const a = (before + phase) % stroke.seconds
        const b = (dug + phase) % stroke.seconds
        const laps = Math.floor((dug + phase) / stroke.seconds) - Math.floor((before + phase) / stroke.seconds)
        if (dt > 0) drawn += laps === 0 ? (a < stroke.strikeAt && b >= stroke.strikeAt ? 1 : 0) : (a < stroke.strikeAt ? 1 : 0) + (laps - 1) + (b >= stroke.strikeAt ? 1 : 0)
      }
      expect(counted, `phase ${phase}`).toBe(drawn)
      expect(counted).toBeGreaterThan(50)
    }
  })

  it('the drawn stroke runs on the work clock as the step leaves it: each counted strike is drawn that frame, held through a hold and a fade', () => {
    const i = 3
    const phase = digPhaseOf(i)
    const task = { phase: 'dig', dug: 0 }
    let drawn = 0
    let counted = 0
    let atStrike = 0
    for (let k = 0; k < 900; k++) {
      // the step: the hole deepens only in some frames (a shove, a pause)
      const before = task.dug
      if (k % 50 >= 8) task.dug += 1 / 60
      const strike = digStrikeCrossed(before, task.dug, phase, PRIMITIVE_DIG_STROKE)
      // then the figure: the drawn clock is the work clock, never ahead or behind
      drawn = drawnDigClock(drawn, task, true)
      expect(drawn).toBe(task.dug)
      if (!strike) continue
      counted++
      // the primitive's pose at the drawn clock is at its blow (the arms'
      // lowest swing, raise ~0) in the very frame the strike is counted
      if (digPose(drawn, phase).left.pitch > digPose(0, 0).left.pitch - 0.01) atStrike++
    }
    expect(counted).toBeGreaterThan(5)
    expect(atStrike).toBe(counted)
    // the errand moves on: the stroke holds where it stopped while the pose
    // fades, and starts from the top once it is gone
    const end = drawn
    expect(drawnDigClock(drawn, { phase: 'fetch', dug: 0 }, true)).toBe(end)
    expect(drawnDigClock(drawn, null, true)).toBe(end)
    expect(drawnDigClock(drawn, null, false)).toBe(0)
  })

  it('the stroke that completes the bout is drawn: the final advance survives the task\'s removal', () => {
    const v = riverless(view(6))
    v.geography.digSites = v.geography.digSites.slice(0, 1)
    const state = stageDig(v)
    const first = initiatorOf(state)
    const partner = state.tasks[first]!.partner!
    for (let clock = 0; clock < 5; clock += 0.1) {
      v.villagers.forEach((me, i) => { me.free = !state.tasks[i] })
      stepAdultWork(state, v, 0.1, CFG, () => 0.5)
    }
    // the body stepped first completes its bout in a step that crosses its strike
    const lo = Math.min(first, partner)
    const hi = Math.max(first, partner)
    const dt = 1 / 60
    const strike = 3 * DIG_CYCLE_SECONDS - digPhaseOf(lo)
    const cfg = { ...CFG, digSeconds: strike + dt / 4 }
    const start = { [lo]: strike - dt / 4, [hi]: strike - 1 }
    for (const i of [lo, hi]) {
      Object.assign(state.tasks[i]!, { phase: 'dig', arrived: true, owes: false, dug: start[i] })
      putAtGoal(state, v, i)
    }
    const drawn = [lo, hi].map((i) => drawnDigClock(0, taskOf(state, i), true))
    const strikes = state.siteProgress[0]?.strikes ?? 0
    stepAdultWork(state, v, dt, cfg, () => 0.5)
    expect(state.tasks[lo]).toBeNull()
    expect(state.tasks[hi]).toBeNull()
    // the excavation counted the strike in this step ...
    expect(state.siteProgress[0].strikes).toBe(strikes + 1)
    expect(state.siteProgress[0].completed).toBe(true)
    // ... and the drawn stroke reaches it in the same frame, at its blow
    const after = [lo, hi].map((i, k) => drawnDigClock(drawn[k], taskOf(state, i), true, state.digEnded[i]))
    expect(after[0]).toBeCloseTo(start[lo] + dt, 9)
    expect(digPose(after[0], digPhaseOf(lo)).left.pitch).toBeGreaterThan(digPose(0, 0).left.pitch - 0.01)
    // the partner, released before its own step, holds its clock where it was
    expect(after[1]).toBe(start[hi])
    // the next step carries no completion: the stroke holds through the fade
    stepAdultWork(state, v, dt, cfg, () => 0.5)
    expect(drawnDigClock(after[0], taskOf(state, lo), true, state.digEnded[lo])).toBe(after[0])
  })

  it('the primitive stroke still strikes at the turn of its cycle', () => {
    expect(PRIMITIVE_DIG_STROKE).toEqual({ seconds: DIG_CYCLE_SECONDS, strikeAt: 0 })
  })

  it('adds worker-seconds and strike events only after the second utterance', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    const siteIndex = taskOf(state, initiator)!.siteIndex!
    putAtGoal(state, v, initiator)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    pastHold(state, v) // the invitation is heard out before the joint walk
    putAtGoal(state, v, initiator)
    putAtGoal(state, v, partner)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(digProgressOf(state, v.geography.digSites.length)[siteIndex]).toEqual({ dug: 0, strikes: 0 })
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    // The word at the hole is heard out too, before the first stroke falls.
    for (let t = 0; t < 5 + utteranceSeconds(4) + balance.communication.consequenceSeconds + instructionDelay('DIG', SHIPPED_VOCABULARY); t += 1 / 60) {
      walkFrame(state, v, 1 / 60)
      stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    }
    const progress = digProgressOf(state, v.geography.digSites.length)[siteIndex]
    expect(progress.dug).toBeGreaterThan(9)
    expect(progress.strikes).toBeGreaterThanOrEqual(6)
  })

  it('a finished bout leaves a result that a later visit restores', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const index = taskOf(state, initiatorOf(state))!.siteIndex!
    state.next = 1000
    for (let t = 0; t < 45; t += 1 / 60) {
      walkFrame(state, v, 1 / 60)
      stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    }
    const progress = digProgressOf(state, v.geography.digSites.length)
    expect(progress[index].completed).toBe(true)
    expect(state.tasks.every((task) => task === null)).toBe(true)
    const nextVisit = createAdultWork(4, CFG, progress)
    expect(digProgressOf(nextVisit, progress.length)).toEqual(progress)
    nextVisit.siteProgress[index].dug++
    expect(nextVisit.siteProgress[index].dug).not.toBe(progress[index].dug)
  })

  it('returns progress as a copy rather than exposing scheduler state', () => {
    const state = createAdultWork(1, CFG)
    state.siteProgress[0] = { dug: 4, strikes: 2 }
    const shown = digProgressOf(state, 2)
    shown[0].dug = 99
    expect(state.siteProgress[0].dug).toBe(4)
    expect(shown[1]).toEqual({ dug: 0, strikes: 0 })
  })
})

describe('the single-utterance frame slot', () => {
  it('speaks at most one word a frame', () => {
    const { state, v } = threeWordsDue()
    const word = stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)

    expect(word).toMatchObject({ concept: 'RIVER', speaker: 0 })
    expect(state.last).toMatchObject({ id: word!.id, concept: word!.concept, speaker: word!.speaker })
    expect(taskOf(state, 1)?.owes).toBe(true)
    expect(taskOf(state, 3)?.owes).toBe(true)
  })

  it('holds the second atom back rather than swallowing it, when two fall together', () => {
    const { state, v } = threeWordsDue()
    const words: SpokenWord[] = []
    for (let frame = 0; frame < 3; frame++) {
      const word = stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
      if (word) words.push(word)
    }

    expect(words).toHaveLength(3)
    expect(words.map((word) => word.concept)).toEqual(['RIVER', 'DIG', 'DIG'])
    expect(words.map((word) => word.purpose ?? 'water')).toEqual(['water', 'invitation', 'site'])
    expect(new Set(words.map((word) => word.speaker)).size).toBe(3)
  })
})

describe('task lifecycle safeguards', () => {
  it('clears both members when either half of a pair is abandoned', () => {
    const v = riverless(view(4))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    const partner = taskOf(state, initiator)!.partner!
    clearTask(state, partner)
    expect(taskOf(state, initiator)).toBeNull()
    expect(taskOf(state, partner)).toBeNull()
  })

  it('refuses a site whose partner is already standing on it', () => {
    const v = riverless(view(2, [{ x: 0, z: 0 }, { x: -11, z: 2 }]))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    expect(taskOf(state, initiator)?.siteIndex).not.toBe(0)
  })

  it('keeps an assigned hole for its walking pair and makes it available after their bout', () => {
    const v = riverless(view(6))
    v.geography.digSites = v.geography.digSites.slice(0, 1)
    const state = stageDig(v)
    const first = initiatorOf(state)
    const partner = state.tasks[first]!.partner!
    for (let clock = 0; clock < 5; clock += 0.1) {
      v.villagers.forEach((me, i) => { me.free = !state.tasks[i] })
      stepAdultWork(state, v, 0.1, CFG, () => 0.5)
    }
    expect(state.tasks.filter(Boolean)).toHaveLength(2)
    // Complete this pair's final work phase, then let the catalogue retry. Both
    // bodies go to their own rim stand first: the excavation only takes work
    // from a man who is standing at it (work-order 1125).
    for (const i of [first, partner]) {
      Object.assign(state.tasks[i]!, { phase: 'dig', arrived: true, owes: false, dug: CFG.digSeconds })
      putAtGoal(state, v, i)
    }
    stepAdultWork(state, v, 0.1, CFG, () => 0.5)
    expect(state.tasks[first]).toBeNull()
    for (let clock = 0; clock < 2; clock += 0.1) {
      v.villagers.forEach((me, i) => { me.free = !state.tasks[i] })
      stepAdultWork(state, v, 0.1, CFG, () => 0.5)
    }
    expect(state.tasks.filter(Boolean)).toHaveLength(2)
    expect(state.tasks.filter((t) => t?.siteIndex === 0)).toHaveLength(2)
    expect(Object.values(state.staged).reduce((sum, n) => sum + n, 0)).toBe(2)
  })

  it('never stages work where the second stand has no room', () => {
    const v = riverless(view(3, undefined, () => false))
    const state = stageDig(v)
    expect(state.tasks.every((task) => task === null)).toBe(true)
    expect(state.staged['dig-first'] ?? 0).toBe(0)
  })

  it('reports and releases an unreachable pair that still owes its word at the errand backstop', () => {
    resetDevAsserts()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const v = riverless(view(3))
    const state = stageDig(v)
    // Exercise the independent hard backstop, with stall recovery tuned later.
    const cfg = { ...CFG, stallSeconds: CFG.errandSeconds * 2 }
    for (let elapsed = 0; elapsed < CFG.errandSeconds + 1; elapsed += 1 / 30) {
      for (const villager of v.villagers) villager.free = false
      stepAdultWork(state, v, 1 / 30, cfg, () => 0.5)
    }
    expect(state.tasks.every((task) => task === null)).toBe(true)
    // The pair never assembled, so no word was ever WITHHELD: this reports as
    // the walking failure it is, and must not be filed as a lost word — the two
    // send a reader to different subsystems (work-order 1073).
    const reported = errors.mock.calls.map((call) => String(call[0])).join(' ')
    expect(reported).toContain('[ASSERT] adult-pair-never-met')
    expect(reported).not.toContain('[ASSERT] adult-atom-lost')
    errors.mockRestore()
    resetDevAsserts()
  })

  it('files a withheld word as a loss even after its moment has passed', () => {
    // THE SIDE DOOR THE REVIEW FOUND. `hushed` answers only for the frame it is
    // read in, and a word stops being sayable the instant its speaker steps out
    // of place — a carrier a metre past his stand, a partner who has not arrived.
    // If the report asked `hushed` at expiry, one such frame before the task ran
    // out would file a word the village really did withhold as a pair that never
    // met, which is exactly the blanket excuse this point removed.
    resetDevAsserts()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const v = riverless(view(3, undefined, undefined, () => true))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    putAtGoal(state, v, initiator)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    const t = taskOf(state, initiator)!
    expect(t).toMatchObject({ owes: true, hushed: true, withheld: true })
    // His moment passes: the live hush goes out, the debt does not.
    t.hushed = false
    assertNoOwedWord(t, initiator)
    const reported = errors.mock.calls.flat().join(' ')
    expect(reported).toContain('adult-atom-lost')
    expect(reported).not.toContain('adult-pair-never-met')
    errors.mockRestore()
    resetDevAsserts()
  })

  it('lets a paid word clear its own history, so the next one starts clean', () => {
    resetDevAsserts()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const v = riverless(view(3, undefined, undefined, () => true))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    putAtGoal(state, v, initiator)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    const t = taskOf(state, initiator)!
    expect(t.withheld).toBe(true)
    state.next = Infinity
    t.age = CFG.errandSeconds - 0.025
    expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)?.purpose).toBe('invitation')
    // Paid at the bound. The DIG he now owes at the site was never withheld by
    // anybody, and must not inherit the last word's record.
    expect(taskOf(state, initiator)?.withheld).toBeUndefined()
    errors.mockRestore()
    resetDevAsserts()
  })

  it('files a word the FRAME passed over as withheld, not as a pair that never met', () => {
    // Three words fall due at once and the village says one a frame, so two are
    // simply passed over — no floor refused them and no child was near. If that
    // deferral left no record, a speaker who then steps out of his own place
    // before his task runs out is filed as a pair that never assembled, and the
    // word he was really owed goes unreported.
    resetDevAsserts()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { state, v } = threeWordsDue()
    const said = stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(said).not.toBeNull()
    // The second digging pair is at its site with its DIG due; whoever spoke
    // this frame, it was not them.
    const passedOver = 3
    expect(said!.speaker).not.toBe(passedOver)
    const t = taskOf(state, passedOver)!
    expect(t).toMatchObject({ owes: true, phase: 'site' })
    expect(t.withheld, 'a word nobody refused, that still did not get out, kept no record').toBe(true)
    // His moment passes: his partner is no longer standing ready at the site, so
    // the word stops being sayable and the LIVE hush goes out with it.
    taskOf(state, t.partner!)!.arrived = false
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(t.hushed).toBe(false)
    expect(t.owes).toBe(true)
    t.age = CFG.errandSeconds
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    const reported = errors.mock.calls.flat().join(' ')
    expect(reported).toContain('adult-atom-lost')
    expect(reported).not.toContain('adult-pair-never-met')
    errors.mockRestore()
    resetDevAsserts()
  })

  it('forces a child-held word before expiry and reports the hush instead of excusing it', () => {
    resetDevAsserts()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const v = riverless(view(3, undefined, undefined, () => true))
    const state = stageDig(v)
    const initiator = initiatorOf(state)
    putAtGoal(state, v, initiator)
    stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(taskOf(state, initiator)).toMatchObject({ owes: true, hushed: true })
    state.next = Infinity
    const t = taskOf(state, initiator)!
    t.age = CFG.errandSeconds - 0.025
    const word = stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)
    expect(word?.purpose).toBe('invitation')
    expect(t.age).toBeLessThan(CFG.errandSeconds)
    expect(errors.mock.calls.flat().join(' ')).toContain('adult-atom-lost')
    errors.mockRestore()
    resetDevAsserts()
  })

  it.each([90, 300])('releases a queued word whose partner steps away before its %ss task expires', (errandSeconds) => {
    resetDevAsserts()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { state, v } = threeWordsDue()
    state.tasks[0] = state.tasks[1] = state.tasks[2] = null
    const cfg = { ...CFG, errandSeconds }
    v.childrenHear = () => true
    expect(stepAdultWork(state, v, 0.1, cfg, () => 0.5)).toBeNull()
    const task = state.tasks[3]!, partner = state.tasks[4]!
    expect(task.withheld).toBe(true)
    partner.arrived = false
    v.villagers[4].x += 10
    const since = state.clock
    expect(stepAdultWork(state, v, 0.1, cfg, () => 0.5)).toBeNull()
    expect(task.hushed).toBe(false)
    expect(state.floor!.waiting(task.speechOwner!)).toBe(true)
    let paid: SpokenWord | null = null
    while (state.clock < errandSeconds && !paid) paid = stepAdultWork(state, v, 0.1, cfg, () => 0.5)
    expect(paid).toMatchObject({ concept: 'DIG', purpose: 'site', speaker: 3 })
    expect(task.owes).toBe(false)
    expect(task.age).toBeLessThan(errandSeconds)
    expect(state.clock - since).toBeLessThanOrEqual(balance.communication.speechHoldSeconds + 0.1)
    expect(state.floor!.forcedCount).toBe(1)
    expect(errors.mock.calls.flat().join(' ')).toContain('adult-atom-lost')
    expect(errors.mock.calls.flat().join(' ')).toContain('dig-second pair 3/4')
    errors.mockRestore()
    resetDevAsserts()
  })

  it('is inert in a settlement with neither water nor work', () => {
    const v = riverless(view(3))
    v.geography.digSites = []
    const state = createAdultWork(3, CFG)
    for (let t = 0; t < 30; t += 1 / 60) expect(stepAdultWork(state, v, 1 / 60, CFG, () => 0.5)).toBeNull()
    expect(state.last).toBeNull()
  })
})


it('keeps adult speech and its consequences exclusive while silent work continues', () => {
  const v = view(6)
  v.geography = {
    waterStand: { x: 2, z: 2 }, waterHead: { x: 4, z: 0 },
    waterFoot: { x: 6, z: 0 }, waterFill: { x: 7, z: 0 },
    digSites: [{ x: -5, z: 4, kind: 'pit' }, { x: -5, z: -4, kind: 'postHole' }],
  }
  let clock = 0
  const floor = new SpeechFloor(() => ({ x: 0, z: 0, active: true }), () => clock)
  v.floor = floor
  const state = createAdultWork(6, CFG)
  const active = new Set<object>()
  let nextWord = 0
  let completed = 0
  for (; clock < 180; clock += 0.1) {
    v.villagers.forEach((me, i) => {
      if (state.tasks[i]) return
      const x = i * 0.4, z = 0
      const distance = Math.hypot(x - me.x, z - me.z)
      if (distance > 0) {
        const step = Math.min(distance, CFG.pace * 0.1)
        me.x += (x - me.x) / distance * step
        me.z += (z - me.z) / distance * step
      }
    })
    walkFrame(state, v, 0.1)
    const tasks = [...state.tasks]
    stepAdultWork(state, v, 0.1, CFG, () => 0.5)
    for (const word of state.emitted) {
      expect(clock + 1e-8).toBeGreaterThanOrEqual(nextWord)
      nextWord = clock + utteranceSeconds(4) + balance.communication.consequenceSeconds
      const owner = tasks[word.speaker]!.speechOwner!
      if (word.purpose === 'invitation' || word.id === 'water-out') {
        expect(active.has(owner)).toBe(false)
        active.add(owner)
      } else {
        expect(active.delete(owner)).toBe(true)
        completed++
      }
    }
  }
  expect(completed).toBeGreaterThan(5)
  expect(floor.forcedCount).toBe(0)
})


it.each(['walking', 'hushed', 'occupied site'] as const)(
  'sends water and admits a bank call while a %s dig pair yields, without forcing', (obstruction) => {
    const cfg = balance.villageLife.adultErrands
    const v = view(10)
    v.geography = {
      waterStand: { x: 2, z: 2 }, waterHead: { x: 4, z: 0 },
      waterFoot: { x: 6, z: 0 }, waterFill: { x: 7, z: 0 },
      digSites: [{ x: -5, z: 4, kind: 'pit' }, { x: -5, z: -4, kind: 'postHole' }],
    }
    let clock = 0
    const floor = new SpeechFloor(() => ({ x: 0, z: 0, active: true }), () => clock)
    v.floor = floor
    const state = createAdultWork(v.villagers.length, cfg)
    state.cursor = 2 // Open with DIG, then let the shipped catalogue cast the rest.
    let heldSpeaker = -1, heldUntil = 0
    let heldSite = { x: Infinity, z: Infinity }
    let dispatchDuringHold = false, bankDuringHold = false
    let firstFill = Infinity, nextSpeech = 0
    const bank = {}
    const source = { x: 22, z: 0, register: 'call' as const }
    v.childrenHear = (x, z) => obstruction === 'hushed' && clock < heldUntil &&
      Math.hypot(x - heldSite.x, z - heldSite.z) <= WORK_ARRIVE_RADIUS
    for (; clock < 360; clock += 0.1) {
      v.villagers.forEach((me, i) => {
        // A free bystander steps onto the already assigned site. He is never
        // cast into a task while obstructing it, and leaves after the hold.
        if (obstruction === 'occupied site' && i === 9 && clock < heldUntil) {
          Object.assign(me, heldSite, { free: false })
          return
        }
        const task = state.tasks[i]
        me.free = !task
        if (obstruction === 'walking' && i === heldSpeaker && clock < heldUntil) return
        if (task?.arrived) return
        const goal = task ? goalOf(task) : { x: i * 0.4, z: 0 }
        const distance = Math.hypot(goal.x - me.x, goal.z - me.z)
        if (!distance) return
        const step = Math.min(distance, cfg.pace * 0.1)
        me.x += (goal.x - me.x) / distance * step
        me.z += (goal.z - me.z) / distance * step
      })
      stepAdultWork(state, v, 0.1, cfg, () => 0.5)
      for (const word of state.emitted) {
        expect(clock + 1e-8).toBeGreaterThanOrEqual(nextSpeech)
        nextSpeech = clock + utteranceSeconds(4) + balance.communication.consequenceSeconds
        if (word.purpose === 'invitation' && heldSpeaker === -1) {
          heldSpeaker = word.speaker
          heldSite = { ...v.geography.digSites[state.tasks[word.speaker]!.siteIndex!] }
          heldUntil = clock + 60
        }
        if (word.id === 'water-out' && clock < heldUntil) dispatchDuringHold = true
      }
      if (heldSpeaker >= 0 && !bankDuringHold && clock < heldUntil && floor.request({
        situation: bank, name: 'bank call', word: 'RIVER', source, sources: () => [source], ends: true,
      })) {
        expect(clock + 1e-8).toBeGreaterThanOrEqual(nextSpeech)
        nextSpeech = clock + utteranceSeconds(4) + balance.communication.consequenceSeconds
        bankDuringHold = true
      }
      if (state.tasks.some((t) => t?.phase === 'fill')) firstFill = Math.min(firstFill, clock)
    }
    expect(dispatchDuringHold).toBe(true)
    expect(bankDuringHold).toBe(true)
    expect(firstFill).toBeLessThan(180)
    expect(floor.forcedCount).toBe(0)
  },
)
