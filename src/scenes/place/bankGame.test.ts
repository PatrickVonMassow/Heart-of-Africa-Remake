// THE CHILDREN'S BANK GAME, REPLAYED (work-order 687).
//
// The spec's own test list, one case each: the phases alternate, the caller
// becomes the first catcher, the direction alternates with the side swap, ROCK
// falls once with nobody arriving and once outside the game altogether, a
// the first arrival is audible, the run and the cycle end exactly as specified,
// no utterance reduces a moving child's pace, and a tagged child holds its
// posture through the readable ending before walking home.
//
// The stage here is a bare one — two rocks 20 m apart on open ground, which is
// the shipped stretch measured in `bankStage.test.ts` — so what these cases pin
// is the ROUND. The settlement's own layout, colliders and crowd are what
// `tagShuffle.test.ts` replays.

import { SHIPPED_VOCABULARY } from '../../communication/vocabulary'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SpeechFloor } from '../../communication/speechFloor'
import { bankPlayRocksView } from './riverBank'
import { registerOptions, utterancePlan, utteranceSeconds } from '../../communication/speaking'
import { utteranceOf } from '../../communication/lexicon'
import { balance } from '../../config/balance'
import { resetDevAsserts } from '../../systems/devAssert'
import { mulberry32 } from '../../world/noise'
import { climbBoulder, looseRock } from './looseRocks'
import { buildLayout } from './layout'
import { playRockFlank } from './playRockSurface'
import { standingClear, WALKER_RADIUS } from './collision'
import {
  bankChildCanSeparate,
  bankVoiceRegister,
  bankChildBodyLift,
  bankChildTouching,
  bankLabelSeconds,
  createBankGame,
  insideStrangerBerth,
  openVisitAtBank,
  otherEnd,
  rockAt,
  stationAt,
  stepBankGame,
  touchReach,
  touchStand,
  TOUCH_GAP,
  wordToward,
  type BankConfig,
  type BankEnd,
  type BankStage,
  type BankState,
  type BankUtterance,
  type BankWorld,
  type ClimbStage,
} from './bankGame'
import { CHILD_FIGURE_SCALE, FIGURE_LIMBS } from '../../render/figures'
import { advanceGesture, gesturePose, restGesture, startGesture } from '../../render/gesture'
import { touchedPoint } from './rockTouch'
import * as THREE from 'three'
import { applyFigurePose } from '../../render/figurePose'
import { gestureIfHeard } from '../../communication/spokenGesture'
import { absorbSeparation } from './tagGame'
import {
  addBodies,
  createBodies,
  createInhabitantSet,
  separateGroup,
} from './inhabitantBodies'

const CFG: BankConfig = { ...balance.villageLife.tag, ...balance.villageLife.bankGame }

/**
 * A play rock's drawn flank, as a shape rather than as the shipped mesh: an
 * ellipsoid 1.2 m at its widest, and widest at 0.9 m of its 1.4 m height. That
 * is the property the round depends on and the one the real stone has — narrow
 * where a child stands, broad above it — and stating it here keeps this suite
 * independent of the vertices `playRockSurface.test.ts` measures.
 */
const FLANK_SPAN = 1.2
const FLANK_WIDEST = 0.9
const FLANK_SEMI = 1.05
function testFlank(_end: BankEnd, _bearing: number, y: number): number {
  const t = (y - FLANK_WIDEST) / FLANK_SEMI
  return t <= -1 || t >= 1 ? 0 : FLANK_SPAN * Math.sqrt(1 - t * t)
}

/** Two rocks 20 m apart along x, the water to one side, a boulder in the
 *  children's quarter well away from both. The boulder carries the size a
 *  middling scattered stone has in a shipped village (`looseRock` at instance
 *  scale 0.8), because the climb is played against it. */
const STAGE: BankStage = {
  upstream: { x: -10, z: 0 },
  downstream: { x: 10, z: 0 },
  flank: testFlank,
  water: { x: 0, z: 8 },
  boulder: { ...looseRock([2, -22, 0.8]) },
  roam: { x: 0, z: -22, radius: 8 },
}

/** Open ground: nothing blocks, nothing is occupied, nobody is carried. */
function openWorld(stranger?: { x: number; z: number; radius: number }): BankWorld {
  return {
    radius: 60,
    centerX: 0,
    centerZ: 0,
    childRadius: 0.3,
    blocked: () => false,
    nudge: (x, z) => ({ x, z, found: true }),
    stranger: stranger ?? null,
  }
}

interface Log {
  said: BankUtterance[]
  phases: string[]
  /** The state as it stood when each utterance fell. */
  when: Array<{
    u: BankUtterance
    phase: string
    arrivals: number
    direction: string | null
    cycle: number
    /** WHERE THE SPEAKER WAS AND HOW HIGH IT STOOD when the word fell, never a
     *  flag saying it was climbing (work-order 1080). The flag was what let a
     *  child hovering 2.2 m from the stone pass as a child climbing it. */
    climb: ClimbStage
    speakerX: number
    speakerZ: number
    lift: number
  }>
}

/** Runs the group for `seconds` and records what it said and did. */
function replay(
  seconds: number,
  options: { seed?: number; count?: number; world?: BankWorld; cfg?: BankConfig; stage?: BankStage; observe?: (s: BankState, u: BankUtterance | null, dt: number) => void } = {},
): { s: BankState; log: Log } {
  const cfg = options.cfg ?? CFG
  const stage = options.stage ?? STAGE
  const count = options.count ?? balance.villageLife.tag.childCount
  const rand = mulberry32(options.seed ?? 7)
  const spots = Array.from({ length: count }, (_, i) => ({
    x: stage.roam.x + Math.cos((i / count) * Math.PI * 2) * 2.4,
    z: stage.roam.z + Math.sin((i / count) * Math.PI * 2) * 2.4,
  }))
  const s = createBankGame(spots, rand, cfg)
  const world = options.world ?? openWorld()
  const log: Log = { said: [], phases: [], when: [] }
  const dt = 1 / 60
  for (let t = 0; t < seconds; t += dt) {
    const before = s.phase
    const u = stepBankGame(s, dt, cfg, stage, world, rand)
    options.observe?.(s, u, dt)
    if (s.phase !== before || log.phases.length === 0) log.phases.push(s.phase)
    if (u) {
      log.said.push(u)
      log.when.push({
        u,
        phase: s.phase,
        arrivals: s.children.filter((c) => c.arrived).length,
        direction: s.direction,
        cycle: s.cycles,
        climb: s.children[u.speaker]?.climb ?? 'none',
        speakerX: s.children[u.speaker]?.x ?? NaN,
        speakerZ: s.children[u.speaker]?.z ?? NaN,
        lift: s.children[u.speaker]?.lift ?? 0,
      })
    }
  }
  return { s, log }
}

/**
 * SEVERAL SEEDS, NOT ONE. Which child calls, who is caught and how many runs a
 * cycle holds all fall out of the group's own random stream, so a property of
 * THE ROUND — "ROCK is called once with nobody arriving", "a cycle with two runs
 * alternates its direction" — is asked of a handful of groups rather than of the
 * one that happened to be seeded first. A case that needed a particular seed to
 * see its property would be pinning that seed, not the game.
 */
const SEEDS = [7, 13, 21, 42, 99]

/** Plane distance between two spots. */
function dist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

/** The same replay over every seed, with the logs concatenated. */
function replayAll(
  seconds: number,
  options: { world?: BankWorld; count?: number; cfg?: BankConfig } = {},
) {
  const runs = SEEDS.map((seed) => replay(seconds, { ...options, seed }))
  return {
    runs,
    log: {
      said: runs.flatMap((r) => r.log.said),
      phases: runs.flatMap((r) => r.log.phases),
      when: runs.flatMap((r) => r.log.when),
    } as Log,
  }
}

describe('the children`s game at the bank (point 687)', () => {
  it('brings five children to the village round', () => {
    expect(balance.villageLife.tag.childCount).toBe(5)
  })

  it('runs the cycle in order: roam, gather, runs with their swaps, parting, roam again', () => {
    // One cycle per series, so the cycle's own order is what is asked here;
    // the series is asked in its own block below.
    const { s, log } = replay(400, { cfg: { ...CFG, seriesCycles: 1 } })
    expect(s.cycles).toBeGreaterThan(0)
    expect(log.phases[0]).toBe('roam')
    // Every transition is one the state machine allows — no phase reached from
    // one it may not follow.
    const allowed: Record<string, string[]> = {
      roam: ['gather'],
      gather: ['run'],
      run: ['regroup', 'part'],
      regroup: ['run'],
      part: ['roam'],
    }
    for (let i = 1; i < log.phases.length; i++) {
      expect(allowed[log.phases[i - 1]]).toContain(log.phases[i])
    }
    // And a whole cycle really came round: roam → … → part → roam.
    expect(log.phases.filter((p) => p === 'roam').length).toBeGreaterThan(1)
    expect(log.phases).toContain('part')
  })

  it('makes the child who calls RIVER the first catcher', () => {
    const { log } = replay(400)
    const calls = log.said.filter((u) => u.moment === 'call')
    expect(calls.length).toBeGreaterThan(0)
    for (const call of calls) {
      expect(call.concept).toBe('RIVER')
      expect(call.at).toBe('water')
    }
    // Replayed step by step, the caller holds the catcher's role the moment the
    // cycle opens — the round hands it to nobody else first.
    const rand = mulberry32(7)
    const spots = Array.from({ length: 4 }, (_, i) => ({
      x: STAGE.roam.x + Math.cos((i / 4) * Math.PI * 2) * 2.4,
      z: STAGE.roam.z + Math.sin((i / 4) * Math.PI * 2) * 2.4,
    }))
    const s = createBankGame(spots, rand, CFG)
    const world = openWorld()
    let opened = false
    for (let t = 0; t < 400 && !opened; t += 1 / 60) {
      const before = s.phase
      stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
      if (before === 'roam' && s.phase === 'gather') {
        opened = true
        expect(s.caller).toBeGreaterThanOrEqual(0)
        expect(s.children[s.caller].role).toBe('catcher')
        expect(s.children.filter((c) => c.role === 'catcher')).toHaveLength(1)
      }
    }
    expect(opened).toBe(true)
  })

  it('alternates the announced direction with the side swap', () => {
    const cfg: BankConfig = {
      ...CFG,
      roamSeconds: 0.1,
      roamSpread: 0,
      gatherSeconds: 0.1,
      runSeconds: 0.1,
      regroupSeconds: 0.1,
      partSeconds: 0.1,
      utteranceGapSeconds: 0,
      catchDistance: -1,
    }
    const { runs, log } = replayAll(30, { cfg })
    const announced = log.said.filter((u) => u.moment === 'announce').map((u) => u.concept)
    expect(announced.length).toBeGreaterThan(2)
    // Inside ONE cycle the sides swap every run, so the word alternates by
    // construction. Group by the round's cycle count rather than by another
    // utterance: a simultaneous word may be omitted, never used as bookkeeping.
    const cycles: string[][] = []
    for (const run of runs) {
      const byCycle = new Map<number, string[]>()
      for (const w of run.log.when) {
        if (w.u.moment !== 'announce') continue
        const cycle = byCycle.get(w.cycle) ?? []
        cycle.push(w.u.concept)
        byCycle.set(w.cycle, cycle)
      }
      cycles.push(...byCycle.values())
    }
    const multi = cycles.filter((c) => c.length > 1)
    expect(multi.length).toBeGreaterThan(0)
    for (const cycle of multi) {
      for (let i = 1; i < cycle.length; i++) expect(cycle[i]).not.toBe(cycle[i - 1])
    }
  })

  it('calls ROCK once with nobody arriving, and once outside the game altogether', () => {
    const { log } = replayAll(600)
    const rock = log.when.filter((w) => w.u.concept === 'ROCK')
    expect(rock.length).toBeGreaterThan(2)
    // THE TAP: at the start of a run, at the catcher's own rock, with not one
    // child having arrived anywhere.
    const taps = rock.filter((w) => w.u.moment === 'tap')
    expect(taps.length).toBeGreaterThan(0)
    for (const tap of taps) {
      expect(tap.arrivals).toBe(0)
      expect(tap.u.at).toBe('rock')
    }
    // THE BOULDER: while the group ROAMS, at a stone that is no part of the game.
    const boulders = rock.filter((w) => w.u.moment === 'boulder')
    expect(boulders.length).toBeGreaterThan(0)
    for (const b of boulders) {
      expect(b.phase).toBe('roam')
      expect(b.u.at).toBe('boulder')
      // ON the stone, not beside it: standing on its top, at its height.
      expect(b.climb).toBe('top')
      expect(Math.hypot(b.speakerX - STAGE.boulder.x, b.speakerZ - STAGE.boulder.z)).toBeLessThan(1e-6)
      expect(b.lift).toBeCloseTo(STAGE.boulder.height, 6)
      // Aimed at the stone it is standing on — its rim, on the side it climbed
      // from, so the point has a direction instead of running down through the
      // child's own feet.
      expect(Math.hypot(b.u.aim.x - STAGE.boulder.x, b.u.aim.z - STAGE.boulder.z)).toBeCloseTo(
        STAGE.boulder.radius,
        6,
      )
      expect(b.u.aim.y).toBeCloseTo(STAGE.boulder.height, 6)
      // …and it is nowhere near either play rock, so it cannot be read as one.
      for (const end of ['upstream', 'downstream'] as const) {
        const r = rockAt(STAGE, end)
        expect(Math.hypot(b.u.aim.x - r.x, b.u.aim.z - r.z)).toBeGreaterThan(10)
      }
    }
    // The boulder is named at most once per roaming phase — a child that stood
    // at it would otherwise chant.
    const roams = log.phases.filter((p) => p === 'roam').length
    expect(boulders.length).toBeLessThanOrEqual(roams)
  })

  it('calls ROCK on arrival too, not only at the tap and the boulder', () => {
    // Its own test: both replays in one test exceeded 20 seconds on CI.
    const arrivals = replayAll(600, { cfg: { ...CFG, utteranceGapSeconds: 0 } }).log.when
      .filter((w) => w.u.moment === 'arrival')
    expect(arrivals.length).toBeGreaterThan(0)
  })

  it('does not leave roaming until the ordinary boulder has been climbed and named', () => {
    const cfg: BankConfig = {
      ...CFG,
      roamSeconds: 0.1,
      roamSpread: 0,
      roamGoalSeconds: 0.05,
      utteranceGapSeconds: 0,
      // Every call here opens from roaming; a series' later cycles open
      // straight after the last one and have no boulder before them.
      seriesCycles: 1,
    }
    // Two cycles include the longer gather/regroup backstops.
    const { log } = replay(300, { seed: 23, cfg })
    let guarded = false
    let calls = 0
    for (const u of log.said) {
      if (u.moment === 'boulder') guarded = true
      if (u.moment !== 'call') continue
      calls++
      expect(guarded).toBe(true)
      guarded = false
    }
    expect(calls).toBeGreaterThan(1)
  })

  it('opens a cycle after the boulder approach proves unreachable', () => {
    const cfg: BankConfig = {
      ...CFG,
      roamSeconds: 0.1,
      roamSpread: 0,
      roamGoalSeconds: 0.2,
      utteranceGapSeconds: 0,
    }
    // An unbroken wall leaves the children free on its west side and the
    // boulder sealed more than one reach beyond it on the east. This is the
    // world's real obstacle predicate, so `drive` exhausts its deflection
    // choices instead of a test double merely refusing the destination.
    const world: BankWorld = {
      ...openWorld(),
      blocked: (x) => x > -1,
      nudge: (x, z) => ({ x, z, found: false }),
    }
    const rand = mulberry32(29)
    const s = createBankGame(
      [
        { x: -4, z: -23 },
        { x: -5, z: -22 },
        { x: -4, z: -21 },
      ],
      rand,
      cfg,
    )
    const said: BankUtterance[] = []
    let openedAt = 0
    for (let t = 0; t < 10 && s.phase === 'roam'; t += 1 / 60) {
      const u = stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
      if (u) said.push(u)
      openedAt = s.clock
    }

    expect(s.phase).toBe('gather')
    expect(openedAt).toBeGreaterThan(cfg.roamSeconds)
    expect(s.namedBoulder).toBe(false)
    expect(s.abandonedBoulder).toBe(true)
    expect(said.some((u) => u.moment === 'boulder')).toBe(false)
    expect(said.some((u) => u.moment === 'call')).toBe(true)
  })

  it('tries another child when only the nearest boulder route is blocked', () => {
    const cfg: BankConfig = {
      ...CFG,
      roamSeconds: 0.1,
      roamSpread: 0,
      roamGoalSeconds: 0.2,
      utteranceGapSeconds: 0,
    }
    // Child 0 starts nearest to the boulder but west of an unbroken wall. Child
    // 1 is a little farther away on the boulder's east side, where its own
    // approach is open. The first failure must therefore yield the job, not the
    // entire phase guard.
    const world: BankWorld = {
      ...openWorld(),
      blocked: (x) => x > -0.25 && x < 0.25,
      nudge: (x, z) => ({ x, z, found: false }),
    }
    const rand = mulberry32(30)
    const s = createBankGame(
      [
        { x: -1, z: -22 },
        { x: 5.2, z: -22 },
        { x: -4, z: -22 },
      ],
      rand,
      cfg,
    )
    let boulder: BankUtterance | null = null
    for (let t = 0; t < 10 && !boulder; t += 1 / 60) {
      const u = stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
      if (u?.moment === 'boulder') boulder = u
    }

    expect(s.failedClimbers).toEqual([0])
    expect(boulder?.speaker).toBe(1)
    expect(s.namedBoulder).toBe(true)
    expect(s.abandonedBoulder).toBe(false)
  })

  it('holds everybody at the rocks while the catcher`s tap is seen', () => {
    const cfg: BankConfig = { ...CFG, roamSeconds: 0.1, roamSpread: 0, utteranceGapSeconds: 5 }
    const rand = mulberry32(31)
    const spots = Array.from({ length: 4 }, (_, i) => ({
      x: STAGE.roam.x + i * 1.2,
      z: STAGE.roam.z,
    }))
    const s = createBankGame(spots, rand, cfg)
    const world = openWorld()
    let tap: BankUtterance | null = null

    for (let t = 0; t < 60 && !tap; t += 1 / 60) {
      const u = stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
      if (u?.moment === 'tap') tap = u
    }

    expect(tap?.concept).toBe('ROCK')
    expect(s.phase).toBe('run')
    expect(s.phaseFor).toBe(cfg.runSeconds)
    expect(s.children.every((c) => !c.arrived)).toBe(true)
    const atTap = s.children.map((c) => ({ x: c.x, z: c.z }))
    let heldFor = 0
    while (s.tapFor > 0) {
      stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
      heldFor += 1 / 60
      s.children.forEach((c, i) => {
        expect(c.x).toBeCloseTo(atTap[i].x, 9)
        expect(c.z).toBeCloseTo(atTap[i].z, 9)
        expect(c.held).toBe(true)
        expect(c.pace).toBe(0)
      })
    }
    expect(heldFor).toBeGreaterThanOrEqual(cfg.tapPauseSeconds)
    expect(s.phaseFor).toBe(cfg.runSeconds)
  })

  it('drops the parting call and walks from the bank toward the roaming quarter', () => {
    const { log } = replayAll(600)
    expect(log.said.every((u) => !('moment' in u) || (u.moment as string) !== 'parting')).toBe(true)

    const rand = mulberry32(32)
    const s = createBankGame([STAGE.downstream, STAGE.upstream], rand, CFG)
    s.phase = 'run'
    s.phaseFor = CFG.runSeconds
    s.direction = 'UPSTREAM'
    s.runsThisCycle = 1
    s.children[0].role = 'catcher'
    s.children[1].role = 'out'
    s.children[1].slumped = true
    stepBankGame(s, 1 / 60, CFG, STAGE, openWorld(), rand)
    expect(s.phase).toBe('part')
    expect(s.children[1].slumped).toBe(true)
    const before = s.children.map((c) => Math.hypot(c.x - STAGE.roam.x, c.z - STAGE.roam.z))
    const ending = s.children.map((c) => ({ x: c.x, z: c.z }))
    let heldFor = 0
    while (s.endFor > 0) {
      stepBankGame(s, 1 / 60, CFG, STAGE, openWorld(), rand)
      heldFor += 1 / 60
      if (s.endFor > 0) {
        expect(s.children[1].slumped).toBe(true)
        s.children.forEach((c, i) => {
          expect(c.x).toBeCloseTo(ending[i].x, 9)
          expect(c.z).toBeCloseTo(ending[i].z, 9)
          expect(c.held).toBe(true)
        })
      }
    }
    expect(heldFor).toBeGreaterThanOrEqual(CFG.endPauseSeconds)
    expect(s.children[1].slumped).toBe(false)
    for (let t = 0; t < 1; t += 1 / 60) stepBankGame(s, 1 / 60, CFG, STAGE, openWorld(), rand)
    s.children.forEach((c, i) => {
      expect(c.slumped).toBe(false)
      expect(Math.hypot(c.x - STAGE.roam.x, c.z - STAGE.roam.z)).toBeLessThan(before[i])
    })
  })

  it('lets a typical first run tag one or two children and bring the rest home', () => {
    const rand = mulberry32(7)
    const spots = [
      stationAt(STAGE, 'downstream', 0, CFG),
      ...Array.from({ length: 4 }, (_, i) => stationAt(STAGE, 'upstream', i, CFG)),
    ]
    const s = createBankGame(spots, rand, CFG)
    s.phase = 'run'
    s.phaseFor = CFG.runSeconds
    s.from = 'upstream'
    s.direction = 'DOWNSTREAM'
    s.runsThisCycle = 1
    s.children[0].role = 'catcher'
    for (let i = 1; i < s.children.length; i++) s.children[i].role = 'runner'
    const arrived = new Set<number>()
    while (s.phase === 'run') {
      stepBankGame(s, 1 / 60, CFG, STAGE, openWorld(), rand)
      s.children.forEach((c, i) => { if (c.arrived) arrived.add(i) })
    }
    expect(s.tags).toBeGreaterThanOrEqual(1)
    expect(s.tags).toBeLessThanOrEqual(2)
    // The last arrival can close the run in its own frame and is reset by
    // `endRun` before this outside sampler sees it. The surviving roles and the
    // unspent backstop prove that every untagged runner reached the rock.
    expect(s.phaseFor).toBeGreaterThan(0)
    expect(s.children.filter((c) => c.role === 'runner')).toHaveLength(4 - s.tags)
    expect(arrived.size).toBeGreaterThanOrEqual(4 - s.tags - 1)
  })

  it('always speaks the first arrival even inside the ordinary utterance gap', () => {
    const rand = mulberry32(33)
    const s = createBankGame([STAGE.upstream, STAGE.downstream], rand, CFG)
    s.phase = 'run'
    s.phaseFor = CFG.runSeconds
    s.from = 'upstream'
    s.direction = 'DOWNSTREAM'
    s.runsThisCycle = 1
    s.sinceSaid = 0
    s.children[0].role = 'catcher'
    s.children[1].role = 'runner'
    Object.assign(s.children[1], touchStand(STAGE, 'downstream')!)
    let arrival: BankUtterance | null = null
    for (let k = 0; k < 120 && !arrival; k++) {
      arrival = stepBankGame(s, 1 / 60, CFG, STAGE, openWorld(), rand)
    }
    expect(arrival?.moment).toBe('arrival')
    expect(arrival?.speaker).toBe(1)
    expect(s.arrivalSpoken).toBe(true)
  })

  it('ends a run when every runner has arrived or been tagged, and the cycle when none is free', () => {
    const { runs: all, log } = replayAll(600)
    expect(all.reduce((n, r) => n + r.s.runs, 0)).toBeGreaterThan(2)
    // A parting only ever follows a run in which nobody survived free — the
    // state machine reaches `part` from `run` and from nowhere else.
    const toPart: string[] = []
    for (let i = 1; i < log.phases.length; i++) {
      if (log.phases[i] === 'part') toPart.push(log.phases[i - 1])
    }
    expect(toPart.length).toBeGreaterThan(0)
    for (const from of toPart) expect(from).toBe('run')

    // Stepped by hand: one runner touches the far rock while the backstop still
    // has almost all its time left. The empty-free-runner guard must close the
    // run on that frame; deleting that half of `stepRun`'s exit condition leaves
    // this state in `run` and fails the phase assertion below.
    const rand = mulberry32(11)
    const game = createBankGame([STAGE.upstream, STAGE.downstream], rand, CFG)
    const world = openWorld()
    game.phase = 'run'
    game.phaseFor = CFG.runSeconds
    game.from = 'upstream'
    game.direction = 'DOWNSTREAM'
    game.runsThisCycle = 1
    game.children[0].role = 'catcher'
    game.children[1].role = 'runner'

    stepBankGame(game, 1 / 60, CFG, STAGE, world, rand)

    expect(game.phase).toBe('regroup')
    expect(game.phaseFor).toBe(CFG.regroupSeconds)
  })

  it('ends a cycle after one run per child even when nobody is ever tagged', () => {
    const cfg: BankConfig = {
      ...CFG,
      roamSeconds: 0.1,
      roamSpread: 0,
      gatherSeconds: 0.1,
      runSeconds: 0.1,
      regroupSeconds: 0.1,
      tapReturnSeconds: 0.1,
      partSeconds: 0.1,
      catchDistance: -1,
      seriesCycles: 1,
    }
    const { s, log } = replay(30, { seed: 17, cfg })

    expect(s.tags).toBe(0)
    expect(s.cycles).toBeGreaterThan(0)
    expect(log.phases).toContain('part')
    expect(log.phases.filter((phase) => phase === 'roam').length).toBeGreaterThan(1)
    expect(s.runs).toBeGreaterThanOrEqual(s.children.length)
  })

  it('holds the arrival on its flank and leaves the boulder naming on top of its stone', () => {
    const cfg: BankConfig = { ...CFG, utteranceGapSeconds: 0 }
    const world = openWorld()
    const runRand = mulberry32(3)
    const run = createBankGame([STAGE.upstream, touchStand(STAGE, 'downstream')!], runRand, cfg)
    run.phase = 'run'
    run.phaseFor = cfg.runSeconds
    run.from = 'upstream'
    run.direction = 'DOWNSTREAM'
    run.children[0].role = 'catcher'
    run.children[1].role = 'runner'
    let arrival: BankUtterance | null = null
    for (let k = 0; k < 120 && !arrival; k++) {
      arrival = stepBankGame(run, 1 / 60, cfg, STAGE, world, runRand)
    }
    expect(arrival?.moment).toBe('arrival')
    expect(arrival?.speaker).toBe(1)
    expect(run.children[1].pace).toBe(0)
    expect(run.children[1].held).toBe(true)

    // Reviewed, unchanged: the off-game ROCK is spoken on top of its boulder.
    const roamRand = mulberry32(5)
    const roam = createBankGame([STAGE.boulder], roamRand, cfg)
    let boulder: BankUtterance | null = null
    let beforeHeld = false
    for (let t = 0; t < 10 && !boulder; t += 1 / 60) {
      beforeHeld = roam.children[0].climb === 'up'
      boulder = stepBankGame(roam, 1 / 60, cfg, STAGE, world, roamRand)
    }
    expect(boulder?.moment).toBe('boulder')
    expect(boulder?.speaker).toBe(0)
    // Already up the stone on the frame BEFORE the word — the word did not put
    // it there and did not stop it.
    expect(beforeHeld).toBe(true)
    expect(roam.children[0].climb).toBe('top')
    expect(roam.children[0].pace).toBe(0)
    const after = stepBankGame(roam, 1 / 60, cfg, STAGE, world, roamRand)
    expect(after).toBe(null)
    expect(roam.children[0].climb).toBe('top')
  })

  it('does not step down into ground somebody took while it stood up there', () => {
    // Found by the cross-vendor review of 09.09.2026: the descent returned to the
    // foot it came up from without asking whether that ground was still free.
    // The hold is seconds long and the stone stands in the village, so the
    // traveller can walk right up to it — and the child then climbed down inside
    // him.
    const b = STAGE.boulder
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const s = createBankGame([{ x: b.x - 4, z: b.z + 3 }], rand, CFG)
      const c = s.children[0]
      let world = openWorld()
      let planted = false
      let followed = false
      let landed: { x: number; z: number } | null = null
      let biggestStep = 0
      for (let t = 0; t < 60 && !landed; t += 1 / 60) {
        const wasUp = c.climb !== 'none'
        const from = { x: c.x, z: c.z }
        stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
        if (c.climb === 'down') biggestStep = Math.max(biggestStep, Math.hypot(c.x - from.x, c.z - from.z))
        // The moment it is up on the stone, the traveller takes the exact spot it
        // climbed from and stays there.
        if (c.climb === 'top' && !planted) {
          planted = true
          world = openWorld({ x: c.footX, z: c.footZ, radius: 0.35 })
        }
        // …and then he FOLLOWS it: the second round of the same review found that
        // a landing chosen when the hold ended was never looked at again, so a
        // traveller who stepped onto it during the descent had the child set down
        // inside him. He moves onto the new foot halfway down.
        if (c.climb === 'down' && c.climbFor > CFG.climbSinkSeconds * 0.85 && !followed) {
          followed = true
          world = openWorld({ x: c.footX, z: c.footZ, radius: 0.35 })
        }
        if (wasUp && c.climb === 'none') landed = { x: c.x, z: c.z }
      }
      expect(planted).toBe(true)
      expect(followed).toBe(true)
      expect(landed).not.toBeNull()
      // It came down somewhere else, and clear of him.
      expect(insideStrangerBerth(world, CFG, landed!.x, landed!.z)).toBe(false)
      // AND IT WALKED DOWN rather than jumping. The traveller arrives at
      // nine tenths of the way down, which is where a descent read as a fraction
      // of the whole moved the child nine tenths of the way to the new foot in
      // one frame; a step that size is a teleport a hand's breadth above the
      // ground. Bounded by the round's own walking pace, generously.
      expect(biggestStep).toBeLessThan((CFG.walkPace * 3) / 60)
      // …and still at the stone, not carried off across the village.
      const out = Math.hypot(landed!.x - b.x, landed!.z - b.z)
      expect(out).toBeGreaterThan(b.radius)
      expect(out).toBeLessThan(b.radius + world.childRadius + CFG.climbApproach + 0.2)
    }
  })

  it('never opens the cycle out from under a child still standing on the stone', () => {
    // The word falls at the TOP of the climb, and by then the roaming phase's own
    // clock has usually run out — so the cycle was free to open on the very frame
    // the boulder was named, and `openCycle` put the climber back on the ground
    // mid-hold. What the player got was ROCK spoken by a child already walking
    // away from a rock he never saw it on. Replayed at a roaming phase far
    // shorter than the climb, which is the case that made it visible.
    const cfg: BankConfig = { ...CFG, roamSeconds: 0.1, roamSpread: 0 }
    const world = openWorld()
    const b = STAGE.boulder
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const s = createBankGame([{ x: b.x - 4, z: b.z + 3 }], rand, cfg)
      const c = s.children[0]
      let sawTop = false
      let leftRoamWhileUp = false
      let heldFor = 0
      for (let t = 0; t < 60; t += 1 / 60) {
        stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
        if (c.climb === 'top') {
          sawTop = true
          heldFor += 1 / 60
        }
        if (s.phase !== 'roam' && c.climb !== 'none') leftRoamWhileUp = true
        if (sawTop && s.phase !== 'roam') break
      }
      expect(sawTop).toBe(true)
      expect(leftRoamWhileUp).toBe(false)
      // …and the hold it got was its own full length, not whatever was left of a
      // phase that had already expired.
      expect(heldFor).toBeGreaterThan(cfg.climbHoldSeconds - 0.05)
    }
  })

  it('does not carry a boulder trip`s walk home into the next roam', () => {
    // The descent usually ends after the roam clock ran out, so the cycle opens
    // before the climber took a step home; the flag must not outlive that roam,
    // or the child walks a stale trip home in the next one (review, work-order 1169).
    const cfg: BankConfig = { ...CFG, roamSeconds: 0.1, roamSpread: 0 }
    const world = openWorld()
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const count = balance.villageLife.tag.childCount
      const spots = Array.from({ length: count }, (_, i) => ({
        x: STAGE.roam.x + Math.cos((i / count) * Math.PI * 2) * 2.4,
        z: STAGE.roam.z + Math.sin((i / count) * Math.PI * 2) * 2.4,
      }))
      const s = createBankGame(spots, rand, cfg)
      let c = s.children[0]
      let homedAtCycle = false
      let leftRoam = false
      let reopened = false
      for (let t = 0; t < 240 && !reopened; t += 1 / 60) {
        stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
        if (!leftRoam && s.phase !== 'roam') {
          leftRoam = true
          c = s.children.find((k) => k.homing) ?? c
          homedAtCycle = c.homing
        } else if (leftRoam && s.phase === 'roam') {
          reopened = true
          expect(c.homing).toBe(false)
        }
      }
      expect(homedAtCycle).toBe(true) // the case under test really arose
      expect(reopened).toBe(true)
    }
  })

  it('clears the walk home at the roam`s opening, not by the quarter`s radius', () => {
    // ISOLATED from `stepRoam`'s radius check (cross-vendor review of 1169): on
    // the step that reopens the roam, the child stands far OUTSIDE its quarter
    // with the flag set, so only the reset in `openRoam` can clear it.
    const cfg: BankConfig = { ...CFG, roamSeconds: 0.1, roamSpread: 0 }
    const world = openWorld()
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const count = balance.villageLife.tag.childCount
      const spots = Array.from({ length: count }, (_, i) => ({
        x: STAGE.roam.x + Math.cos((i / count) * Math.PI * 2) * 2.4,
        z: STAGE.roam.z + Math.sin((i / count) * Math.PI * 2) * 2.4,
      }))
      const s = createBankGame(spots, rand, cfg)
      const c = s.children[0]
      let leftRoam = false
      let checked = false
      for (let t = 0; t < 240 && !checked; t += 1 / 60) {
        // The step that will reopen the roam (the same condition `advanceBankGame` tests).
        const reopens =
          leftRoam &&
          s.phase === 'part' &&
          s.seriesPlayed >= cfg.seriesCycles &&
          s.endFor <= 0 &&
          s.phaseFor - 1 / 60 <= 0 &&
          !s.children.some((k) => k.arrival)
        if (reopens) {
          c.x = STAGE.roam.x - STAGE.roam.radius - 6
          c.z = STAGE.roam.z
          c.homing = true
        }
        stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
        if (s.phase !== 'roam') leftRoam = true
        else if (reopens) {
          expect(Math.hypot(c.x - STAGE.roam.x, c.z - STAGE.roam.z)).toBeGreaterThan(STAGE.roam.radius)
          expect(c.homing).toBe(false)
          checked = true
        }
      }
      expect(checked).toBe(true) // the reopening step really was reached
    }
  })

  it('walks a homing child from outside its quarter back into it', () => {
    // OBSERVABLE RETURN, not the flag (cross-vendor review of 1169): a child the
    // boulder took out of its quarter gains ground toward the quarter's centre
    // at every half second until it stands inside.
    const cfg: BankConfig = { ...CFG, roamSeconds: 600, roamSpread: 0 }
    const world = openWorld()
    const home = STAGE.roam
    for (const seed of SEEDS) {
      for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
        const rand = mulberry32(seed)
        const s = createBankGame(
          [
            { x: home.x + Math.sin(angle) * (home.radius + 5), z: home.z + Math.cos(angle) * (home.radius + 5) },
            { x: home.x + 1, z: home.z - 1 },
          ],
          rand,
          cfg,
        )
        // The boulder is settled for this roam, so nobody is sent to it.
        s.namedBoulder = true
        const c = s.children[0]
        c.homing = true
        const toHome = () => Math.hypot(c.x - home.x, c.z - home.z)
        let last = toHome()
        let inside = false
        // WALKED, NOT PLACED (cross-vendor review of 1169, round 4): no frame
        // moves the child further than the walking pace carries it, with 5 %
        // tolerance for the separation's sub-millimetre corrections.
        const maxStep = cfg.walkPace * (1 / 60) * 1.05
        // NO STOP ON THE WAY (cross-vendor review of 1169, round 5): once it
        // has set off, every frame it starts outside its quarter moves it. Only
        // the first turn on the spot toward home may stand it.
        let setOff = false
        // 0.5 s samples, at most 20 s of round clock for 5 m at walking pace.
        for (let sample = 0; sample < 40 && !inside; sample++) {
          for (let f = 0; f < 30; f++) {
            const x0 = c.x
            const z0 = c.z
            const wasOutside = toHome() > home.radius
            stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
            const moved = Math.hypot(c.x - x0, c.z - z0)
            const at = `seed ${seed}, angle ${angle.toFixed(2)}, sample ${sample}, frame ${f}`
            expect(moved, at).toBeLessThanOrEqual(maxStep)
            if (setOff && wasOutside) expect(moved, `${at}: stood on the way home`).toBeGreaterThan(1e-6)
            if (moved > 1e-6) setOff = true
          }
          const now = toHome()
          expect(now, `seed ${seed}, angle ${angle.toFixed(2)}, sample ${sample}`).toBeLessThan(last)
          last = now
          inside = now <= home.radius
        }
        expect(inside, `seed ${seed}, angle ${angle.toFixed(2)}`).toBe(true)
      }
    }
  })

  it('turns a failed boulder candidate toward the stone while it walks home', () => {
    // A ground-level playmate turns toward the naming while it walks (work-order
    // 1082). A candidate that gave up on its route and is still walking home when
    // its replacement reaches the top is one of them (cross-vendor review of 1169).
    const cfg: BankConfig = { ...CFG, roamSeconds: 600, roamSpread: 0 }
    const world = openWorld()
    // The quarter lies well away from the stone, so the failed child's walk home
    // is long enough to overlap the replacement's hold at the top.
    const stage: BankStage = { ...STAGE, roam: { x: STAGE.boulder.x - 14, z: STAGE.boulder.z, radius: 3 } }
    const b = stage.boulder
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const s = createBankGame(
        [
          { x: b.x + 3, z: b.z },
          { x: b.x, z: b.z + 4 },
        ],
        rand,
        cfg,
      )
      const failed = s.children[0]
      stepBankGame(s, 1 / 60, cfg, stage, world, rand)
      expect(s.climber).toBe(0)
      // FORCED FAILURE: no progress is possible against a best distance of zero,
      // and the watch has run out.
      failed.goalX = b.x
      failed.goalZ = b.z
      failed.goalFor = cfg.roamGoalSeconds + 1
      stepBankGame(s, 1 / 60, cfg, stage, world, rand)
      expect(s.failedClimbers).toEqual([0])
      expect(failed.homing).toBe(true)
      const toHome = () => Math.hypot(failed.x - stage.roam.x, failed.z - stage.roam.z)
      let watchedWalking = 0
      // EVERY frame of the hold counts (cross-vendor review of 1169, round 4):
      // a frame in which the child stands while still outside its quarter is a
      // stop, and fails, instead of being skipped.
      let stoppedInHold = 0
      let holdStartHome = NaN
      let holdEndHome = NaN
      let holdSeconds = 0
      let worstLook = 0
      // WALKED, NOT PLACED (cross-vendor review of 1169, round 5): no frame
      // carries it further than the walking pace, so a jump cannot stand in for
      // the ground gained below.
      const maxStep = cfg.walkPace * (1 / 60) * 1.05
      for (let t = 0; t < 30 && failed.homing; t += 1 / 60) {
        const x0 = failed.x
        const z0 = failed.z
        const outside = toHome() > stage.roam.radius
        stepBankGame(s, 1 / 60, cfg, stage, world, rand)
        expect(Math.hypot(failed.x - x0, failed.z - z0), `seed ${seed}, t ${t.toFixed(2)}`)
          .toBeLessThanOrEqual(maxStep)
        const atTop = s.children[1].climb === 'top'
        if (!(atTop && outside)) continue
        if (Number.isNaN(holdStartHome)) holdStartHome = Math.hypot(x0 - stage.roam.x, z0 - stage.roam.z)
        holdEndHome = toHome()
        holdSeconds += 1 / 60
        if (Math.hypot(failed.x - x0, failed.z - z0) < 1e-6) stoppedInHold++
        else watchedWalking++
        // After the first second (a half turn at `turnRate` takes 0.87 s),
        // the facing holds on the stone.
        if (watchedWalking > 60) {
          const toStone = Math.atan2(b.x - failed.x, b.z - failed.z)
          const off = Math.abs(Math.atan2(Math.sin(toStone - failed.facing), Math.cos(toStone - failed.facing)))
          worstLook = Math.max(worstLook, off)
        }
      }
      expect(watchedWalking, `seed ${seed}: the replacement stood on top while the failed child walked home`).toBeGreaterThan(90)
      expect(stoppedInHold, `seed ${seed}: frames the homing child stood during the hold`).toBe(0)
      // Real ground gained toward home over the overlap: at least half of what
      // the walking pace covers in that time.
      expect(holdStartHome - holdEndHome, `seed ${seed}`).toBeGreaterThan(0.5 * cfg.walkPace * holdSeconds)
      expect(worstLook, `seed ${seed}`).toBeLessThan(0.2)
    }
  })

  it('keeps a homing child walking through the end of a naming hold', () => {
    // When the hold ends the child still faces the stone, which lies behind its
    // walk; judged by that facing it would be told to stand and turn back — a
    // visible stop (cross-vendor review of 1169, round 4). Every frame from the
    // hold's end until it is inside its quarter must move it.
    const cfg: BankConfig = { ...CFG, roamSeconds: 600, roamSpread: 0 }
    const world = openWorld()
    // Far enough that the walk home outlasts the hold by several seconds.
    const stage: BankStage = { ...STAGE, roam: { x: STAGE.boulder.x - 22, z: STAGE.boulder.z, radius: 3 } }
    const b = stage.boulder
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const s = createBankGame([{ x: b.x + 3, z: b.z }, { x: b.x, z: b.z + 4 }], rand, cfg)
      const failed = s.children[0]
      stepBankGame(s, 1 / 60, cfg, stage, world, rand)
      failed.goalX = b.x
      failed.goalZ = b.z
      failed.goalFor = cfg.roamGoalSeconds + 1
      stepBankGame(s, 1 / 60, cfg, stage, world, rand)
      expect(failed.homing).toBe(true)
      const outside = () => Math.hypot(failed.x - stage.roam.x, failed.z - stage.roam.z) > stage.roam.radius
      let wasTop = false
      let holdEnded = false
      let afterHold = 0
      let stopped = 0
      // Every frame is bounded by the walking pace, and the walk ends INSIDE
      // the quarter, not merely with `homing` cleared (cross-vendor review of
      // 1169, round 5): a sideways walk or a jump cannot pass.
      const maxStep = cfg.walkPace * (1 / 60) * 1.05
      for (let t = 0; t < 30 && failed.homing; t += 1 / 60) {
        const x0 = failed.x
        const z0 = failed.z
        const wasOutside = outside()
        stepBankGame(s, 1 / 60, cfg, stage, world, rand)
        expect(Math.hypot(failed.x - x0, failed.z - z0), `seed ${seed}, t ${t.toFixed(2)}`)
          .toBeLessThanOrEqual(maxStep)
        const atTop = s.children[1].climb === 'top'
        if (wasTop && !atTop) holdEnded = true
        wasTop = atTop
        if (!holdEnded || !wasOutside) continue
        afterHold++
        if (Math.hypot(failed.x - x0, failed.z - z0) < 1e-6) stopped++
      }
      expect(holdEnded, `seed ${seed}: the hold ended while the child was homing`).toBe(true)
      expect(afterHold, `seed ${seed}: frames walked outside the quarter after the hold`).toBeGreaterThan(30)
      expect(stopped, `seed ${seed}: zero-displacement frames after the hold`).toBe(0)
      expect(outside(), `seed ${seed}: arrived inside its quarter`).toBe(false)
    }
  })

  it('keeps a homing child walking when an obstacle deflects its walk past the set-off turn', () => {
    // An obstacle turned a walking child's heading more than `setOffTurn` away
    // from its way while its body still faced the way; reading the heading alone
    // stood it for a frame (cross-vendor review of 1169, round 5). The state a
    // real deflection leaves is imposed on a child walking home over open
    // ground: once as a bare deflection, once with the edge commitment
    // `moveChild` sets for it. Every frame until it stands inside its quarter
    // must move it, never faster than its walking pace.
    // A THIRD VARIANT turns the body off the way too (cross-vendor review of
    // 1169, round 5): with heading AND facing past `setOffTurn`, facing no
    // longer keeps it walking, so only the edge exemption (`edgeFor > 0`) does.
    // It must move on the deflected frame and on every frame that starts with
    // the commitment still running; once that has run out, turning on the spot
    // is the allowed answer and only the pace bound and the arrival are held.
    const cfg: BankConfig = { ...CFG, roamSeconds: 600, roamSpread: 0 }
    const world = openWorld()
    const home = STAGE.roam
    const maxStep = cfg.walkPace * (1 / 60) * 1.05
    for (const seed of SEEDS) {
      for (const variant of ['bare', 'edge', 'edge-turned'] as const) {
        const edge = variant !== 'bare'
        const turned = variant === 'edge-turned'
        for (const side of [1, -1]) {
          const rand = mulberry32(seed)
          const s = createBankGame(
            [
              { x: home.x - home.radius - 6, z: home.z },
              { x: home.x + 1, z: home.z - 1 },
            ],
            rand,
            cfg,
          )
          s.namedBoulder = true
          const c = s.children[0]
          c.homing = true
          const label = `seed ${seed}, ${variant}, side ${side}`
          let deflected = false
          let inside = false
          let frames = 0
          let edgeFrames = 0
          for (let f = 0; f < 60 * 30 && !inside; f++) {
            // Once the child walks toward home with its body on the way,
            // deflect its walk by 110°, past the 90° set-off turn.
            const toHome = Math.atan2(home.x - c.x, home.z - c.z)
            const bodyOff = Math.abs(Math.atan2(Math.sin(toHome - c.facing), Math.cos(toHome - c.facing)))
            if (!deflected && f >= 30 && c.pace > 0 && bodyOff < 0.2) {
              c.heading = toHome + side * ((110 * Math.PI) / 180)
              if (turned) c.facing = c.heading
              if (edge) {
                c.edgeFor = cfg.edgeSeconds
                c.edgeSide = side
              }
              deflected = true
            }
            const x0 = c.x
            const z0 = c.z
            const edgeBefore = c.edgeFor
            if (turned && deflected && edgeBefore > 0) {
              // The imposed state really is past the set-off turn both ways.
              const wayNow = Math.atan2(home.x - x0, home.z - z0)
              const offNow = (a: number) => Math.abs(Math.atan2(Math.sin(wayNow - a), Math.cos(wayNow - a)))
              if (edgeFrames === 0) {
                expect(offNow(c.heading), label).toBeGreaterThan(cfg.setOffTurn)
                expect(offNow(c.facing), label).toBeGreaterThan(cfg.setOffTurn)
              }
            }
            stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
            const moved = Math.hypot(c.x - x0, c.z - z0)
            expect(moved, `${label}, frame ${f}: walked, not placed`).toBeLessThanOrEqual(maxStep)
            inside = Math.hypot(c.x - home.x, c.z - home.z) <= home.radius
            if (!deflected) continue
            frames++
            if (!turned || edgeBefore > 0) {
              expect(moved, `${label}, frame ${f}: stood outside its quarter`).toBeGreaterThan(1e-6)
            }
            if (turned && edgeBefore > 0) edgeFrames++
          }
          expect(deflected, label).toBe(true)
          expect(frames, label).toBeGreaterThan(30)
          if (turned) expect(edgeFrames, `${label}: frames walked on the edge commitment`).toBeGreaterThan(0)
          expect(inside, `${label}: arrived inside its quarter`).toBe(true)
        }
      }
    }
  })

  it('walks a homing child round a wall without stopping for its deflections', () => {
    // The same defect against a REAL obstacle: a wall stands across the way
    // home, the child slides along it and round its end, and every deflection
    // past `setOffTurn` stood it for a frame — 70-200 stopped frames per walk
    // before the fix (cross-vendor review of 1169, round 5). What remains
    // allowed is ONE deliberate turn on the spot where, the wall passed, the way
    // lies behind both its walk and its body, and never stop-walk-stop. Each
    // stopped frame is judged by the state the step STARTED from: it is allowed
    // only with no edge commitment running and with the heading AND the facing
    // both past `setOffTurn` from the way (this world has no route planner, so
    // the way is the quarter's centre).
    const cfg: BankConfig = { ...CFG, roamSeconds: 600, roamSpread: 0 }
    const home = STAGE.roam
    const wx = home.x - home.radius - 2
    // A wall across the way with short arms toward the child: deflections well
    // past 90° (measured up to 3.0 rad) as it works round them.
    const wall = (x: number, z: number) =>
      (Math.abs(x - wx) < 0.3 && Math.abs(z - home.z) < 2.5) ||
      (Math.abs(Math.abs(z - home.z) - 2.5) < 0.3 && x > wx - 0.8 && x < wx + 0.3)
    const world: BankWorld = { ...openWorld(), blocked: wall }
    const maxStep = cfg.walkPace * (1 / 60) * 1.05
    for (const seed of SEEDS) {
      for (const dz of [-1.2, -0.4, 0, 0.5, 1.1]) {
        const rand = mulberry32(seed)
        const s = createBankGame([{ x: wx - 2.5, z: home.z + dz }, { x: home.x + 1, z: home.z - 1 }], rand, cfg)
        s.namedBoulder = true
        const c = s.children[0]
        c.homing = true
        const label = `seed ${seed}, dz ${dz}`
        let setOff = false
        let stopRuns = 0
        let wasStopped = false
        let inside = false
        for (let f = 0; f < 60 * 30 && !inside; f++) {
          const x0 = c.x
          const z0 = c.z
          const toHome = Math.atan2(home.x - x0, home.z - z0)
          const offBefore = (a: number) => Math.abs(Math.atan2(Math.sin(toHome - a), Math.cos(toHome - a)))
          const headingOff = offBefore(c.heading)
          const bodyOff = offBefore(c.facing)
          const edgeBefore = c.edgeFor
          stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
          const moved = Math.hypot(c.x - x0, c.z - z0)
          expect(moved, `${label}, frame ${f}: walked, not placed`).toBeLessThanOrEqual(maxStep)
          inside = Math.hypot(c.x - home.x, c.z - home.z) <= home.radius
          const stopped = moved < 1e-6
          if (setOff && stopped) {
            expect(edgeBefore, `${label}, frame ${f}: stood while going round the wall`).toBeLessThanOrEqual(0)
            expect(headingOff, `${label}, frame ${f}: stood while its walk led toward the way`).toBeGreaterThan(cfg.setOffTurn)
            expect(bodyOff, `${label}, frame ${f}: stood while its body faced the way`).toBeGreaterThan(cfg.setOffTurn)
            if (!wasStopped) stopRuns++
          }
          if (!stopped) setOff = true
          wasStopped = stopped
        }
        expect(inside, `${label}: arrived inside its quarter`).toBe(true)
        expect(stopRuns, `${label}: separate stops after setting off`).toBeLessThanOrEqual(1)
      }
    }
  })

  // THE CLIMB ITSELF (work-order 1080). What shipped before this point was a
  // flag: `climbing` went true for 0.35 s while the child stood 2.2 m from the
  // boulder's centre and the view lifted it 0.32 m where it stood. Every
  // assertion the round had was about the UTTERANCE — that it fell, in the
  // roaming phase, aimed at the boulder — so the picture could be nothing at all
  // and the suite stayed green. These are about the CHILD: where it walks, where
  // it ends up, how high, and for how long.
  it('walks the climber onto the stone, holds it up there and brings it down again', () => {
    const world = openWorld()
    const b = STAGE.boulder
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      // One child, well clear of the stone, so the whole approach is played.
      const s = createBankGame([{ x: b.x - 6, z: b.z + 4 }], rand, CFG)
      const c = s.children[0]
      let approachStop = Infinity
      let onStoneSeconds = 0
      let atTopSeconds = 0
      let highest = 0
      let farthestWhileUp = 0
      let cameDown = false
      let footAt: { x: number; z: number } | null = null
      for (let t = 0; t < 120; t += 1 / 60) {
        const wasUp = c.climb !== 'none'
        stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
        if (!wasUp && c.climb === 'up') {
          // The approach ENDED here: outside the stone's own collider, close
          // enough that what follows is a step and not a leap.
          approachStop = Math.hypot(c.x - b.x, c.z - b.z)
          footAt = { x: c.footX, z: c.footZ }
        }
        if (c.climb !== 'none') {
          onStoneSeconds += 1 / 60
          if (c.climb === 'top') atTopSeconds += 1 / 60
          highest = Math.max(highest, c.lift)
          farthestWhileUp = Math.max(farthestWhileUp, Math.hypot(c.x - b.x, c.z - b.z))
        } else if (wasUp) {
          cameDown = true
          // Back on the ground, at the foot it climbed from.
          expect(c.lift).toBe(0)
          expect(Math.hypot(c.x - footAt!.x, c.z - footAt!.z)).toBeLessThan(1e-6)
          break
        }
      }
      // It walked to the stone rather than stopping a stride short of nothing:
      // the old approach ended at `reachDistance` (2.2 m) from the CENTRE.
      expect(approachStop).toBeGreaterThan(b.radius)
      expect(approachStop).toBeLessThan(b.radius + world.childRadius + CFG.climbApproach + 0.2)
      expect(approachStop).toBeLessThan(CFG.reachDistance)
      // It stood ON the top, not beside it, and never wandered off it.
      expect(highest).toBeCloseTo(b.height, 6)
      expect(farthestWhileUp).toBeLessThan(approachStop + 1e-6)
      // And it was up there long enough to be SEEN. The whole climb is the rise,
      // the hold and the descent; the shipped pose lasted 0.35 s.
      expect(atTopSeconds).toBeGreaterThan(CFG.climbHoldSeconds - 0.05)
      expect(onStoneSeconds).toBeGreaterThan(
        CFG.climbRiseSeconds + CFG.climbHoldSeconds + CFG.climbSinkSeconds - 0.1,
      )
      expect(onStoneSeconds).toBeLessThan(
        CFG.climbRiseSeconds + CFG.climbHoldSeconds + CFG.climbSinkSeconds + 0.1,
      )
      expect(cameDown).toBe(true)
      // Nobody may shove it off the stone while it is up there.
      expect(bankChildCanSeparate({ ...c, climb: 'top' } as typeof c)).toBe(false)
    }
  })

  it('carries the stand`s own length on the word, so word, arm and stand are ONE duration', () => {
    // WORK-ORDER 1082. The note over the child's head lasted `labelSeconds` and
    // the stand `climbHoldSeconds`: 2.6 against 2.8, in agreement only by
    // accident of their values, so lengthening the stand alone would have left a
    // child standing wordless on a stone. The utterance now CARRIES the hold and
    // the scene reads the label's length off it.
    const world = openWorld()
    const b = STAGE.boulder
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const s = createBankGame([{ x: b.x - 6, z: b.z + 4 }], rand, CFG)
      let said: BankUtterance | null = null
      for (let t = 0; t < 120 && !said; t += 1 / 60) {
        const u = stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
        if (u?.moment === 'boulder') said = u
      }
      expect(said).not.toBeNull()
      expect(said!.hold).toBe(CFG.climbHoldSeconds)
      // The note lasts exactly the stand, whatever the stand is set to — and
      // never less than an ordinary word.
      expect(bankLabelSeconds(said!, 2.6)).toBe(CFG.climbHoldSeconds)
      expect(bankLabelSeconds({ ...said!, hold: 12 }, 2.6)).toBe(12)
      expect(bankLabelSeconds({ ...said!, hold: undefined }, 2.6)).toBe(2.6)
      expect(bankLabelSeconds({ ...said!, hold: 0.4 }, 2.6)).toBe(2.6)
    }
  })

  it('turns the rest of the group toward the stone while one of them stands on it — a turn only', () => {
    // WORK-ORDER 1082, part C: something has to pull the eye BEFORE the word
    // does. The others look over while the climber is up there, and they look
    // over WITHOUT stopping: no walk is interrupted, which is the thing the
    // child-motion floor and the shuffle gate would have paid for.
    const world = openWorld()
    const b = STAGE.boulder
    let watchedFrames = 0
    for (const seed of SEEDS) {
      const rand = mulberry32(seed)
      const spots = Array.from({ length: 5 }, (_, i) => ({
        x: STAGE.roam.x + Math.cos((i / 5) * Math.PI * 2) * 2.4,
        z: STAGE.roam.z + Math.sin((i / 5) * Math.PI * 2) * 2.4,
      }))
      const s = createBankGame(spots, rand, CFG)
      let aimedAtTheStone = 0
      let looked = 0
      for (let t = 0; t < 180; t += 1 / 60) {
        const walkedBefore = s.children.map((c) => c.walked)
        stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
        if (s.phase !== 'roam' || !s.children.some((c) => c.climb === 'top')) continue
        watchedFrames++
        for (let i = 0; i < s.children.length; i++) {
          const c = s.children[i]
          if (c.climb !== 'none') continue
          looked++
          // THE TURN: its facing closes on the stone rather than on the way it
          // is walking.
          const toStone = Math.atan2(b.x - c.x, b.z - c.z)
          const off = Math.abs(Math.atan2(Math.sin(c.facing - toStone), Math.cos(c.facing - toStone)))
          if (off < 0.35) aimedAtTheStone++
          // AND NOBODY STOPS FOR IT: a child that was walking keeps walking.
          if (c.pace > 0) expect(c.walked).toBeGreaterThan(walkedBefore[i])
        }
      }
      // Over a stand of seconds every onlooker comes round to it: measured
      // 3121-3193 of 3368 onlooker frames across the five seeds, the remainder
      // being the turn itself at the start of each stand.
      expect(aimedAtTheStone).toBeGreaterThan(looked * 0.8)
    }
    expect(watchedFrames).toBeGreaterThan(60)
  })

  it('holds a tagged child in its posture, and moves it only between runs', () => {
    let slumpedFrames = 0
    let movedWhileSlumped = 0
    let walkedAfterOut = 0
    for (const seed of SEEDS) {
    const rand = mulberry32(seed)
    const spots = Array.from({ length: 5 }, (_, i) => ({ x: STAGE.roam.x + i * 1.1, z: STAGE.roam.z }))
    const s = createBankGame(spots, rand, CFG)
    const world = openWorld()
    const set = createInhabitantSet()
    const bodies = createBodies(s.children.length, { scale: 0.55 })
    addBodies(set, bodies)
    const at = s.children.map((c) => ({ x: c.x, z: c.z }))
    const wasOut = s.children.map(() => false)
    // A child is judged on the frames it was ALREADY slumped at the start of:
    // the frame it is caught in it was still running, and it was running that
    // is caught.
    let was = s.children.map(() => false)
    for (let t = 0; t < 600; t += 1 / 60) {
      const before = was
      const walkedBefore = s.children.map((c) => c.walked)
      stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
      // The scene's integration order: write every body, separate the group,
      // then absorb the resolved positions. Slumped children remain in the set
      // as obstacles, but are not candidates for movement themselves.
      bodies.forEach((body, i) => {
        body.x = s.children[i].x
        body.z = s.children[i].z
      })
      separateGroup(
        set,
        bodies.filter((_, i) => bankChildCanSeparate(s.children[i], bankChildTouching(s, i))),
        1 / 60,
        balance.villageLife.separation,
        world,
      )
      bodies.forEach((body, i) => absorbSeparation(s.children[i], body))
      was = s.children.map((c) => c.slumped)
      s.children.forEach((c, i) => {
        const moved = Math.hypot(c.x - at[i].x, c.z - at[i].z)
        if (c.slumped) {
          wasOut[i] = true
          // It stands where it was tagged: no pace, and it is HELD, which is the
          // reading rather than a stall.
          expect(c.pace).toBe(0)
          expect(c.held).toBe(true)
          expect(s.phase === 'run' || (s.phase === 'part' && s.endFor > 0)).toBe(true)
          if (before[i]) {
            slumpedFrames++
            if (moved > 1e-9) movedWhileSlumped++
          }
        }
        // …and once the readable ending is over, the same child walks home.
        if (wasOut[i] && !c.slumped && s.phase !== 'run' && c.walked > walkedBefore[i]) {
          walkedAfterOut++
        }
        at[i] = { x: c.x, z: c.z }
      })
    }
    }
    expect(slumpedFrames).toBeGreaterThan(60)
    expect(movedWhileSlumped).toBe(0)
    expect(walkedAfterOut).toBeGreaterThan(0)
  })

  it('walks round the traveller instead of stopping the game', () => {
    // The stranger stands in the middle of the lane, squarely on the line the
    // runners take. The game must go on, and nobody may come nearer than a
    // villager's body plus the extra berth.
    const stranger = { x: 0, z: 0, radius: 0.35 }
    const world = openWorld(stranger)
    const { runs: blocked, log } = replayAll(600, { world })
    expect(blocked.reduce((n, r) => n + r.s.runs, 0)).toBeGreaterThan(2)
    expect(log.said.some((u) => u.moment === 'arrival')).toBe(true)
  })

  it('keeps the bank game running without a traveller in the lane', () => {
    // Keep the same five-seed control, with its own timeout budget: both
    // groups together exceeded 20 seconds under concurrent authoring load.
    const { runs: open } = replayAll(600)
    expect(open.reduce((n, r) => n + r.s.runs, 0)).toBeGreaterThan(2)
  })

  it('keeps its distance from the stranger frame by frame', () => {
    const stranger = { x: 0, z: 0, radius: 0.35 }
    const world = openWorld(stranger)
    const rand = mulberry32(13)
    const spots = Array.from({ length: 4 }, (_, i) => ({ x: STAGE.roam.x + i * 1.2, z: STAGE.roam.z }))
    const s = createBankGame(spots, rand, CFG)
    let nearest = Infinity
    for (let t = 0; t < 600; t += 1 / 60) {
      stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
      for (const c of s.children) nearest = Math.min(nearest, Math.hypot(c.x - stranger.x, c.z - stranger.z))
    }
    // A villager gets the two body radii; the stranger gets the calibratable
    // extra on top. Removing `strangerBerth` from the obstacle predicate makes
    // this measured extra clearance collapse to zero and fails here.
    const villagerBerth = stranger.radius + world.childRadius
    expect(nearest - villagerBerth).toBeGreaterThanOrEqual(CFG.strangerBerth - 1e-6)
    // …and they really did come past him: a group that never left its quarter
    // would clear him trivially.
    expect(nearest).toBeLessThan((villagerBerth + CFG.strangerBerth) * 4)
  })

  it('speaks one utterance at a time, with the constant gap between two', () => {
    const rand = mulberry32(21)
    const spots = Array.from({ length: 4 }, (_, i) => ({ x: STAGE.roam.x + i * 1.2, z: STAGE.roam.z }))
    const s = createBankGame(spots, rand, CFG)
    const world = openWorld()
    let last = -Infinity
    let closest = Infinity
    let count = 0
    for (let t = 0; t < 600; t += 1 / 60) {
      const u = stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
      if (!u) continue
      count++
      if (Number.isFinite(last)) closest = Math.min(closest, s.clock - last)
      last = s.clock
    }
    expect(count).toBeGreaterThan(10)
    expect(closest).toBeGreaterThanOrEqual(CFG.utteranceGapSeconds - 1e-6)
  })

  it('holds still for a dt of zero or less, and for a group of none', () => {
    const rand = mulberry32(1)
    const s = createBankGame([{ x: 0, z: 0 }], rand, CFG)
    const world = openWorld()
    expect(stepBankGame(s, 0, CFG, STAGE, world, rand)).toBeNull()
    expect(stepBankGame(s, -1, CFG, STAGE, world, rand)).toBeNull()
    expect(s.clock).toBe(0)
    const empty = createBankGame([], rand, CFG)
    expect(stepBankGame(empty, 1 / 60, CFG, STAGE, world, rand)).toBeNull()
  })

  it('names the ends and their stations the way the round reads them', () => {
    expect(otherEnd('upstream')).toBe('downstream')
    expect(otherEnd('downstream')).toBe('upstream')
    // Running TO the upstream rock is UPSTREAM; the mirror the other way.
    expect(wordToward('upstream')).toBe('UPSTREAM')
    expect(wordToward('downstream')).toBe('DOWNSTREAM')
    expect(rockAt(STAGE, 'upstream')).toEqual(STAGE.upstream)
    // A station stands off its rock on the side facing the other one, so nobody
    // waits with the stone between him and the run.
    const st = stationAt(STAGE, 'upstream', 1, CFG)
    expect(st.x).toBeGreaterThan(STAGE.upstream.x)
    expect(Math.hypot(st.x - STAGE.upstream.x, st.z - STAGE.upstream.z)).toBeGreaterThan(CFG.standOff - 1e-6)
    // Slots fan sideways and then stack back, so a group of four is a line.
    const a = stationAt(STAGE, 'upstream', 0, CFG)
    const b = stationAt(STAGE, 'upstream', 2, CFG)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(CFG.stationSpacing)
  })

  it('bends a roaming walk away from a playmate ahead even with a nearer one behind (point 1403)', () => {
    const cfg: BankConfig = { ...CFG, roamTurn: 0 }
    // Child 0 walks +z; child 1 walks head-on toward it 1 m ahead; child 2,
    // when present, follows 0.5 m behind — nearer than the one ahead.
    const turnOf = (withBehind: boolean) => {
      const { x, z } = STAGE.roam
      const spots = [{ x, z }, { x, z: z + 1 }, ...(withBehind ? [{ x, z: z - 0.5 }] : [])]
      const s = createBankGame(spots, mulberry32(7), cfg)
      expect(s.phase).toBe('roam')
      // No climb: the boulder stands next to the group and would take child 0.
      s.namedBoulder = true
      s.children.forEach((c, i) => {
        c.roamHeading = i === 1 ? Math.PI : 0
        c.heading = c.roamHeading
        c.facing = c.roamHeading
      })
      stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), mulberry32(7))
      return Math.abs(s.children[0].roamHeading)
    }
    const alone = turnOf(false)
    expect(alone).toBeGreaterThan(0.5 * cfg.turnRate / 60)
    expect(turnOf(true)).toBeGreaterThan(0.5 * cfg.turnRate / 60)
  })
})

describe('a play session is a series of cycles before the children scatter', () => {
  /** Fast phases, and nobody ever caught: every cycle ends on the
   *  one-run-per-child backstop. */
  const FAST: BankConfig = {
    ...CFG,
    roamSeconds: 0.1,
    roamSpread: 0,
    gatherSeconds: 0.1,
    runSeconds: 0.1,
    regroupSeconds: 0.1,
    tapReturnSeconds: 0.1,
    partSeconds: 0.1,
    catchDistance: -1,
    // The series mechanism is proven at three, independent of the shipped length.
    seriesCycles: 3,
  }

  /** Every phase change, with the round's counters as they stood after it. */
  function transitions(seconds: number, cfg: BankConfig, seed = 17) {
    const seen: Array<{ from: string; to: string; cycles: number; series: number }> = []
    let before = ''
    replay(seconds, {
      seed,
      cfg,
      observe: (s) => {
        if (before && s.phase !== before) {
          seen.push({ from: before, to: s.phase, cycles: s.cycles, series: s.seriesPlayed })
        }
        before = s.phase
      },
    })
    return seen
  }

  it('ships one cycle to a series', () => {
    expect(balance.villageLife.bankGame.seriesCycles).toBe(1)
  })

  it('plays three cycles back to back, parts only after the third, and starts the next series at one', () => {
    const seen = transitions(240, FAST)
    const roams = seen.filter((t) => t.to === 'roam')
    // Two whole series came round, so the reset is seen as well as the series.
    expect(roams.length).toBeGreaterThanOrEqual(2)
    // Parting ends in roaming only after every third cycle, and roaming always
    // starts a series afresh.
    for (const t of roams) {
      expect(t.from).toBe('part')
      expect(t.cycles % 3).toBe(0)
      expect(t.series).toBe(0)
    }
    // Between two roaming phases: exactly three cycles, the first two of them
    // opening the next cycle straight from their end — no 'roam' between.
    const firstRoam = seen.indexOf(roams[0])
    const secondRoam = seen.indexOf(roams[1])
    const series = seen.slice(firstRoam + 1, secondRoam + 1)
    expect(series.filter((t) => t.to === 'part').map((t) => t.series)).toEqual([1, 2, 3])
    expect(series.filter((t) => t.from === 'part' && t.to === 'gather').map((t) => t.series)).toEqual([1, 2])
    expect(series.filter((t) => t.to === 'roam')).toHaveLength(1)
  })

  it('counts a cycle ended by the one-run-per-child backstop as completed', () => {
    const seen = transitions(60, FAST)
    const firstPart = seen.find((t) => t.to === 'part')
    expect(firstPart).toBeDefined()
    expect(firstPart!.series).toBe(1)
    // Nobody was caught, so it was the backstop that ended it.
    expect(seen.find((t) => t.from === 'part')?.to).toBe('gather')
  })

  it('reopens the next cycle with every child a runner but its caller', () => {
    let checked = 0
    let before = ''
    replay(60, {
      cfg: FAST,
      seed: 17,
      observe: (s) => {
        if (before === 'part' && s.phase === 'gather') {
          checked++
          expect(s.children.filter((c) => c.role === 'catcher')).toHaveLength(1)
          expect(s.children[s.caller].role).toBe('catcher')
          expect(s.children.filter((c) => c.role === 'runner')).toHaveLength(s.children.length - 1)
          expect(s.children.some((c) => c.slumped)).toBe(false)
        }
        before = s.phase
      },
    })
    expect(checked).toBeGreaterThan(0)
  })

  it('opens a later cycle of the series only after the end pause', () => {
    const cfg: BankConfig = { ...FAST, endPauseSeconds: 2 }
    let partFor = 0
    let before = ''
    let checked = 0
    replay(60, {
      cfg,
      seed: 17,
      observe: (s, _u, dt) => {
        if (s.phase === 'part') partFor += dt
        if (before === 'part' && s.phase === 'gather') {
          checked++
          expect(partFor).toBeGreaterThanOrEqual(cfg.endPauseSeconds - 1e-9)
        }
        if (s.phase !== 'part') partFor = 0
        before = s.phase
      },
    })
    expect(checked).toBeGreaterThan(0)
  })

  it('starts a rebuilt round, the one interruption the game has, at the first cycle', () => {
    // The round has no hush or intrusion of its own (the traveller is an
    // obstacle, never a stop); what ends a series early is the group being
    // built afresh, as on leaving and re-entering the settlement.
    const cfg: BankConfig = { ...FAST, seriesCycles: 99 }
    const { s } = replay(60, { cfg, seed: 17 })
    expect(s.seriesPlayed).toBeGreaterThan(0)
    const again = createBankGame(s.children.map((c) => ({ x: c.x, z: c.z })), mulberry32(3), cfg)
    expect(again.seriesPlayed).toBe(0)
    expect(again.phase).toBe('roam')
  })

  it('keeps one cycle per session at a series of one', () => {
    const seen = transitions(60, { ...FAST, seriesCycles: 1 })
    expect(seen.filter((t) => t.from === 'part').every((t) => t.to === 'roam')).toBe(true)
  })
})

/**
 * THE LONG-RUN SPEECH ALARM (point 589), which moved here with the words. It
 * used to watch the situation catalogue, and the five-word rebuild deleted that
 * catalogue and left the alarm — and its debug slider — watching a producer that
 * could no longer produce anything at all. The bank round is what speaks now, so
 * the window is judged against the round's own longest legitimate quiet spell.
 */
describe('the round is watched for going silent (point 589)', () => {
  beforeEach(() => {
    resetDevAsserts()
  })
  afterEach(() => {
    resetDevAsserts()
  })

  const codes = () =>
    ((window as unknown as { __assertLog?: Array<{ code: string }> }).__assertLog ?? []).map(
      (e) => e.code,
    )

  it('stays quiet over a healthy group, well past its own window', () => {
    replayAll(CFG.roundSilenceSeconds + 60)
    expect(codes()).toEqual([])
  })

  it('never fires on a group of one, who has nobody to play the round with', () => {
    replay(CFG.roundSilenceSeconds * 2, { count: 1 })
    expect(codes()).toEqual([])
  })

  it('FIRES when a group that could play says nothing for its window', () => {
    // A round the phases can never carry forward: every child is held where it
    // stands, so no rock is ever reached, no call is ever made, and only the
    // RESULT — nothing said — catches it. The timers all keep running.
    const frozen: BankWorld = {
      ...openWorld(),
      blocked: () => true,
      nudge: (x, z) => ({ x, z, found: false }),
    }
    const cfg: BankConfig = { ...CFG, roundSilenceSeconds: 30 }
    replay(cfg.roundSilenceSeconds + 20, { cfg, world: frozen })
    expect(codes().join(' ')).toContain('bank-speech-silent')
  })

  it('counts the round it watched — the window is not simply never armed', () => {
    const { s } = replay(180)
    expect(s.speech.produced).toBeGreaterThan(1)
    expect(s.speech.silence).toBeLessThanOrEqual(CFG.roundSilenceSeconds)
  })
})


describe('the tapping child`s hand is ON the stone it names (work-order 1065)', () => {
  it('speaks the tap only from a spot its hand reaches the drawn flank from', () => {
    for (const seed of SEEDS) {
      const { log } = replay(220, { seed })
      const taps = log.when.filter((w) => w.u.moment === 'tap')
      expect(taps.length).toBeGreaterThan(0)
      for (const tap of taps) {
        // The rock the tap names is the one the run is TOWARDS, which is the
        // one the speaker is standing at.
        const end: BankEnd = tap.direction === 'UPSTREAM' ? 'upstream' : 'downstream'
        const spoke = { x: tap.speakerX, z: tap.speakerZ }
        const reach = touchReach(STAGE, end, spoke)!
        expect(reach).not.toBeNull()
        expect(Math.abs(reach.gap)).toBeLessThanOrEqual(TOUCH_GAP)
        // ...and that is much nearer than the waiting station it used to hold.
        expect(dist(spoke, rockAt(STAGE, end))).toBeLessThan(CFG.standOff - 1)
      }
    }
  })

  it('carries the touch, its solved arm and the whole tap interval as its hold', () => {
    const { log } = replay(220, { seed: SEEDS[0] })
    const taps = log.said.filter((u) => u.moment === 'tap')
    expect(taps.length).toBeGreaterThan(0)
    for (const tap of taps) {
      expect(tap.gesture).toBe('touch')
      expect(tap.hold).toBe(CFG.tapPauseSeconds)
      // Straight ahead: a figure lays its hand on what it faces.
      expect(tap.arm?.bearing).toBe(0)
      expect(tap.arm?.elevation).toBeGreaterThan(0)
      // The aim's height is where the hand meets the stone, not a nominal 0.6.
      expect(tap.aim.y).toBeGreaterThan(0.2)
      expect(tap.aim.y).toBeLessThan(0.8)
    }
  })

  it('opens the run SILENTLY where the stone cannot be reached, rather than tapping the air', () => {
    // A stage whose stones present no flank at all: nothing to lay a hand on.
    const unreachable: BankStage = { ...STAGE, flank: () => 0 }
    const { log, s } = replay(220, { seed: SEEDS[0], stage: unreachable })
    expect(log.said.filter((u) => u.moment === 'tap')).toHaveLength(0)
    // ...and the game goes on: runs are still played and the other words fall.
    expect(s.runs).toBeGreaterThan(0)
    expect(log.said.filter((u) => u.moment === 'announce').length).toBeGreaterThan(0)
  })

  it('sends ONE child to the stone and leaves the rest at their stations', () => {
    const { s } = replay(70, { seed: SEEDS[0] })
    if (s.phase !== 'gather' && s.phase !== 'regroup') return
    const near = s.children.filter((c, i) => {
      const end = otherEnd(s.from)
      return i !== s.tapper && dist(c, rockAt(STAGE, end)) < CFG.standOff - 0.5
    })
    expect(near).toHaveLength(0)
  })
})


describe('arriving runners name the far stone by contact', () => {
  function arriving(spots: Array<{ x: number; z: number }>, cfg = CFG) {
    const rand = mulberry32(33)
    const s = createBankGame([{ x: -20, z: 0 }, ...spots], rand, cfg)
    s.phase = 'run'
    s.phaseFor = cfg.runSeconds
    s.from = 'upstream'
    s.direction = 'DOWNSTREAM'
    s.runsThisCycle = 1
    s.children[0].role = 'catcher'
    s.children[0].madeTag = true
    return { s, rand }
  }

  // BOTH CADENCES, ONE ANSWER. The pair used to straddle the hearing radius —
  // the same approach came out audible at a tenth of a second and inaudible at
  // a sixtieth — and the case recorded that split. Point 1173 moved the stage,
  // the fixture's arrival now lands the same side of the radius at both (since
  // work-order 1245 the outside: the rocks keep the stretch's full 21 m span
  // once pulled straight inland rather than toward the centre), and
  // that AGREEMENT is the stronger property: what the listener hears must not
  // depend on how fast frames arrive. It is asserted as such below.
  it.each([{ dt: 1 / 60, audible: false }, { dt: 0.1, audible: false }])('resolves the same arrival approach to an audible=$audible hold at dt=$dt', ({ dt, audible }) => {
    const layout = buildLayout('bambara-village', 3791639114)
    const rocks = layout.playRocks!
    const stage: BankStage = { ...STAGE, ...rocks, flank: playRockFlank(rocks) }
    const midpoint = { x: (rocks.upstream.x + rocks.downstream.x) / 2, z: (rocks.upstream.z + rocks.downstream.z) / 2 }
    const rock = rocks.downstream
    const bearing = Math.atan2(midpoint.x - rock.x, midpoint.z - rock.z) + 25 * Math.PI / 180
    const cfg = { ...CFG, arrivalHoldSeconds: 9 }
    const { s, rand } = arriving([{ x: rock.x + Math.sin(bearing) * 2.1, z: rock.z + Math.cos(bearing) * 2.1 }], cfg)
    Object.assign(s.children[0], midpoint)
    const world = { ...openWorld(), radius: 100,
      blocked: (x: number, z: number) => !standingClear(layout.colliders, x, z, WALKER_RADIUS),
    }
    let word: BankUtterance | null = null
    for (let k = 0; k < 600 && !word; k++) word = stepBankGame(s, dt, cfg, stage, world, rand)
    expect(word?.moment).toBe('arrival')
    const c = s.children[1]
    expect(c.arrival?.holdFor).toBe(9)
    expect(dist(c, rock)).toBeLessThan(1.4)
    const distance = dist(c, midpoint)
    expect(distance <= balance.communication.hearingRadius).toBe(audible)

    // The scene records an opening even when the distance gate rests its arm.
    // Measure the same pivots as the browser, with both listener distances.
    const root = new THREE.Group()
    root.position.set(c.x, 0, c.z)
    root.rotation.y = c.facing
    root.scale.setScalar(CHILD_FIGURE_SCALE)
    const trunk = new THREE.Group()
    trunk.position.y = FIGURE_LIMBS.hipY
    root.add(trunk)
    const arm = new THREE.Group()
    arm.position.set(FIGURE_LIMBS.shoulderX, FIGURE_LIMBS.shoulderY - FIGURE_LIMBS.hipY, 0)
    arm.rotation.order = 'YXZ'
    trunk.add(arm)
    const hand = new THREE.Group()
    hand.position.y = -FIGURE_LIMBS.armLength
    arm.add(hand)
    let heard = gestureIfHeard(4, word!.gesture, { ...word!.arm, duration: word!.hold })
    let observed = gestureIfHeard(distance, word!.gesture, { ...word!.arm, duration: word!.hold })
    expect(observed.kind).toBe(audible ? 'touch' : null)
    let readings = 0
    while (c.arrival!.holdFor! > 0) {
      for (const gesture of [heard, observed]) {
        applyFigurePose({ arms: [arm], trunk }, gesturePose(gesture))
        const p = hand.getWorldPosition(new THREE.Vector3())
        const gap = Math.hypot(p.x - rock.x, p.z - rock.z) -
          stage.flank('downstream', Math.atan2(p.x - rock.x, p.z - rock.z), p.y) -
          FIGURE_LIMBS.handRadius * CHILD_FIGURE_SCALE
        if (gesture.kind === 'touch') expect(Math.abs(gap)).toBeLessThanOrEqual(TOUCH_GAP)
        else {
          // The arm at rest, plainly off the stone (0.55-0.59 m on the stage
          // work-order 1245 moved; 0.64-0.69 m before).
          expect(gap).toBeGreaterThan(0.5)
          expect(gap).toBeLessThan(0.69)
        }
      }
      expect(Math.abs(touchReach(stage, 'downstream', c)!.gap)).toBeLessThanOrEqual(TOUCH_GAP)
      readings++
      stepBankGame(s, dt, cfg, stage, world, rand)
      heard = advanceGesture(heard, dt)
      observed = advanceGesture(observed, dt)
    }
    expect(readings).toBeGreaterThanOrEqual(Math.floor(9 / dt))
  })

  it('offers every play-rock ROCK with a solved touch at the speaker`s own spot over a Bambara cycle', () => {
    const layout = buildLayout('bambara-village', 3791639114)
    const rocks = layout.playRocks!
    const bank = layout.bank!
    const quarter = layout.playGround!
    const stage: BankStage = {
      upstream: rocks.upstream, downstream: rocks.downstream,
      flank: playRockFlank(rocks),
      water: { x: bank.nx * bank.distance, z: bank.nz * bank.distance },
      boulder: climbBoulder(layout.rocks, quarter, balance.villageLife.bankGame.climbableRockTop)!,
      roam: quarter,
    }
    // Replay the actual stage and drawn rock colliders. Village routing and
    // the live crowd are covered by tagShuffle and the reviewer's browser run.
    const rockColliders = layout.colliders.filter((c) =>
      'x' in c && [rocks.upstream, rocks.downstream].some((r) => dist(c, r) < 0.01))
    const world = { ...openWorld(), radius: 100,
      blocked: (x: number, z: number) => !standingClear(rockColliders, x, z, WALKER_RADIUS),
    }
    const gestures = Array.from({ length: balance.villageLife.tag.childCount }, restGesture)
    const moments = new Map<number, BankUtterance>()
    const samples = { tap: 0, arrival: 0 }
    const { s, log } = replay(360, { seed: 3791639114, stage, world, cfg: { ...CFG, utteranceGapSeconds: 0 },
      observe: (state, word, dt) => {
        for (let i = 0; i < gestures.length; i++) gestures[i] = advanceGesture(gestures[i], dt)
        if (word?.gesture === 'touch') {
          gestures[word.speaker] = startGesture('touch', { ...word.arm, duration: word.hold })
          moments.set(word.speaker, word)
        }
        state.children.forEach((c, i) => {
          const touching = bankChildTouching(state, i)
          if (!touching) return
          const word = moments.get(i)!
          expect(word).toBeDefined()
          if (!word || (word.moment !== 'tap' && word.moment !== 'arrival')) return
          samples[word.moment]++
          expect(bankChildCanSeparate(c, touching)).toBe(false)
          // Even the deepest possible frozen stride must draw this hold at
          // its solved height, from the word's frame through the entire hold.
          expect(bankChildBodyLift(c, -0.03, touching)).toBe(0)
          expect(c.lean).toBe(0)
          const shown = gesturePose(gestures[i])
          const rock = word.aim
          expect(c.facing).toBeCloseTo(Math.atan2(rock.x - c.x, rock.z - c.z), 9)
          const at = touchedPoint(dist(c, rock), gestures[i].elevation, CHILD_FIGURE_SCALE,
            FIGURE_LIMBS.hipY, shown.lean + c.lean)
          const bearing = Math.atan2(c.x - rock.x, c.z - rock.z) +
            Math.atan2(-at.offAxis, Math.sqrt(at.radius ** 2 - at.offAxis ** 2))
          const end = dist(rock, stage.upstream) < 0.01 ? 'upstream' : 'downstream'
          const gap = at.radius - FIGURE_LIMBS.handRadius * CHILD_FIGURE_SCALE - stage.flank(end, bearing, at.height)
          expect(Math.abs(gap), JSON.stringify({ moment: word.moment, clock: state.clock, gesture: gestures[i], tap: state.tapFor, arrival: c.arrival })).toBeLessThanOrEqual(TOUCH_GAP)
        })
      },
    })
    expect(samples.tap).toBeGreaterThan(60)
    expect(samples.arrival).toBeGreaterThan(60)
    expect(s.cycles).toBeGreaterThan(0)
    const words = log.when.filter(({ u }) => u.at === 'rock' && u.concept === 'ROCK')
    expect(new Set(words.map(({ u }) => u.moment))).toEqual(new Set(['tap', 'arrival']))
    for (const { u, speakerX: x, speakerZ: z } of words) {
      const end = dist(u.aim, stage.upstream) < 0.01 ? 'upstream' : 'downstream'
      const reach = touchReach(stage, end, { x, z })!
      expect(reach).not.toBeNull()
      expect(Math.abs(reach.gap)).toBeLessThanOrEqual(TOUCH_GAP)
      expect(u.gesture).toBe('touch')
      expect(u.arm).toEqual({ bearing: 0, elevation: reach.elevation })
    }
  })

  it.each([1 / 60, 0.1])('walks the last metre into contact without overshooting at dt=%s', (dt) => {
    const { s, rand } = arriving([{ x: 8, z: 0 }])
    const c = s.children[1]
    const first = stepBankGame(s, 1 / 60, CFG, STAGE, openWorld(), rand)
    expect(first).toBeNull()
    expect(s.phase).toBe('regroup')
    expect(s.phaseFor).toBe(CFG.regroupSeconds)
    expect(c.arrival).not.toBeNull()
    expect(dist(c, STAGE.downstream)).toBeGreaterThan(1.8)
    let word: BankUtterance | null = null
    for (let k = 0; k < 600 && !word; k++) word = stepBankGame(s, dt, CFG, STAGE, openWorld(), rand)
    expect(word?.moment).toBe('arrival')
    expect(Math.abs(touchReach(STAGE, 'downstream', c)!.gap)).toBeLessThanOrEqual(TOUCH_GAP)
    expect(s.tags).toBe(0)
  })

  it.each([1 / 60, 0.1])('reaches a stand beside the collider without probing past it at dt=%s', (dt) => {
    const stand = touchStand(STAGE, 'downstream', undefined, -Math.PI / 2)!
    const radius = dist(stand, STAGE.downstream) - 0.005
    const world = { ...openWorld(), blocked: (x: number, z: number) => dist({ x, z }, STAGE.downstream) < radius }
    const { s, rand } = arriving([{ x: 8, z: 0 }])
    const c = s.children[1]
    stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
    expect(c.arrival).not.toBeNull()
    const start = { x: c.x, z: c.z, walked: c.walked }
    const approach = dist(c, c.arrival!.stand)
    // Carry an obstacle-following heading into the approach: both the short
    // step probe and the longer clearance probe must end at the contact goal.
    c.edgeFor = CFG.edgeSeconds
    c.edgeSide = 1
    c.heading = 0
    let word: BankUtterance | null = null
    const budget = Math.ceil(approach / (CFG.walkPace * dt)) + 2
    for (let k = 0; k < budget && !word; k++) {
      word = stepBankGame(s, dt, CFG, STAGE, world, rand)
      expect(world.blocked(c.x, c.z)).toBe(false)
    }
    expect(word?.moment).toBe('arrival')
    expect(Math.abs(touchReach(STAGE, 'downstream', c)!.gap)).toBeLessThanOrEqual(TOUCH_GAP)
    expect(c.walked - start.walked).toBeCloseTo(dist(start, c), 10)
    expect(c.nudges).toBe(0)
  })

  it.each([0.7, 2.3])('expires an occupied stone queue silently after %s seconds while regroup still has time', (seconds) => {
    const cfg = { ...CFG, arrivalApproachSeconds: seconds }
    const { s, rand } = arriving([{ x: 8, z: 0 }], cfg)
    const world = openWorld()
    const dt = 1 / 60
    stepBankGame(s, dt, cfg, STAGE, world, rand)
    const c = s.children[1]
    expect(s.phase).toBe('regroup')
    expect(c.arrival?.approachFor).toBe(seconds)
    const stand = c.arrival!.stand
    world.occupied = (_self, _partner, x, z) => dist({ x, z }, stand) < world.childRadius * 2
    const start = { x: c.x, z: c.z }
    let elapsed = 0
    while (c.arrival && elapsed < seconds + dt * 2) {
      const word = stepBankGame(s, dt, cfg, STAGE, world, rand)
      elapsed += dt
      expect(word?.moment).not.toBe('arrival')
      expect(bankChildTouching(s, 1)).toBe(false)
      if (c.arrival) {
        expect({ x: c.x, z: c.z }).toEqual(start)
        expect(c.held).toBe(true)
        expect(c.pace).toBe(0)
      }
    }
    expect(c.arrival).toBeNull()
    expect(elapsed).toBeGreaterThanOrEqual(seconds - 1e-9)
    expect(elapsed).toBeLessThanOrEqual(seconds + dt)
    expect(s.phase).toBe('regroup')
    expect(s.phaseFor).toBeGreaterThan(cfg.regroupSeconds - seconds - dt * 2)
    expect(s.tags).toBe(0)
  })

  it('arrives silently when the far flank is blocked', () => {
    const { s, rand } = arriving([{ x: 8, z: 0 }])
    const world = { ...openWorld(), blocked: (x: number, z: number) => dist({ x, z }, STAGE.downstream) < 1.7 }
    const said: BankUtterance[] = []
    for (let k = 0; k < 120; k++) {
      const u = stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
      if (u) said.push(u)
      expect(s.children[1].arrival).toBeNull()
      expect(bankChildTouching(s, 1)).toBe(false)
    }
    expect(s.phase).toBe('regroup')
    expect(s.tags).toBe(0)
    expect(s.children[1].arrival).toBeNull()
    expect(said.filter((u) => u.moment === 'arrival')).toHaveLength(0)
  })

  it.each([0.7, 2.3])('keeps contact for the configured %s seconds across the side swap', (seconds) => {
    const cfg = { ...CFG, arrivalHoldSeconds: seconds }
    const { s, rand } = arriving([{ x: 8, z: 0 }], cfg)
    const c = s.children[1]
    const dt = 1 / 60
    let word: BankUtterance | null = null
    for (let k = 0; k < 600 && !word; k++) word = stepBankGame(s, dt, cfg, STAGE, openWorld(), rand)
    expect(word?.moment).toBe('arrival')
    expect(word?.hold).toBe(seconds)
    expect(c.arrival?.holdFor).toBe(seconds)
    const at = { x: c.x, z: c.z, facing: c.facing }
    let elapsed = 0
    while (c.arrival && elapsed < seconds + 1) {
      expect(bankChildCanSeparate(c)).toBe(false)
      stepBankGame(s, dt, cfg, STAGE, openWorld(), rand)
      elapsed += dt
      if (c.arrival) {
        expect({ x: c.x, z: c.z, facing: c.facing }).toEqual(at)
        expect(c.held).toBe(true)
        expect(c.pace).toBe(0)
      }
    }
    expect(elapsed).toBeGreaterThanOrEqual(seconds)
    expect(elapsed).toBeLessThan(seconds + dt * 3)
    expect(c.arrival).toBeNull()
    expect(bankChildCanSeparate(c)).toBe(true)
  })

  it.each([
    [1, 'roam'],
    [3, 'gather'],
  ] as const)('finishes a last-run arrival hold before the series of %i moves on to %s', (seriesCycles, next) => {
    const cfg = { ...CFG, partSeconds: 0.1, endPauseSeconds: 0.1, arrivalHoldSeconds: 2, seriesCycles }
    const { s, rand } = arriving([{ x: 8, z: 0 }], cfg)
    s.runsThisCycle = s.children.length
    let word: BankUtterance | null = null
    for (let k = 0; k < 600 && !word; k++) word = stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
    expect(word?.moment).toBe('arrival')
    expect(s.phase).toBe('part')
    expect(s.phaseFor).toBeLessThan(0)
    const c = s.children[1]
    const at = { x: c.x, z: c.z }
    while (c.arrival) {
      stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
      expect(s.phase).toBe('part')
      if (c.arrival) expect({ x: c.x, z: c.z }).toEqual(at)
    }
    stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
    expect(s.phase).toBe(next)
  })

  it('gives up a newly obstructed approach silently without freezing the next run', () => {
    const { s, rand } = arriving([{ x: 8, z: 0 }])
    const world = openWorld()
    stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)
    expect(s.children[1].arrival).not.toBeNull()
    world.blocked = (x, z) => dist({ x, z }, STAGE.downstream) < 1.7
    expect(stepBankGame(s, 1 / 60, CFG, STAGE, world, rand)).toBeNull()
    expect(s.children[1].arrival).toBeNull()
    expect(s.phase).toBe('regroup')
  })

  it('reserves distinct stands or waits when several runners arrive together', () => {
    const cfg = { ...CFG, utteranceGapSeconds: 0, catchDistance: -1 }
    const { s, rand } = arriving([{ x: 8, z: -0.7 }, { x: 8, z: 0 }, { x: 8, z: 0.7 }], cfg)
    const spoken = new Set<number>()
    const touched = new Set<number>()
    for (let k = 0; k < 600; k++) {
      const u = stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
      if (u?.moment === 'arrival') spoken.add(u.speaker)
      const holding = s.children.filter((c) => c.arrival?.holdFor != null)
      s.children.forEach((c, i) => { if (c.arrival?.holdFor != null) touched.add(i) })
      for (const c of holding) {
        for (const other of s.children) {
          if (other !== c) expect(dist(c, other)).toBeGreaterThanOrEqual(0.6 - 1e-6)
        }
      }
    }
    expect(spoken.size).toBeGreaterThanOrEqual(1)
    expect(touched.size).toBe(3)
  })
})


describe('the call register reaches the documented spectator stand', () => {
  it.each(['call', 'announce', 'arrival', 'tap', 'boulder'] as const)('%s selects its own voice register', (moment) => {
    expect(bankVoiceRegister(moment)).toBe(['tap', 'boulder'].includes(moment) ? 'talk' : 'call')
  })

  it.each(['bambara-village', 'mandinka-village', 'nubian-village'])('measures every call word in a complete %s round at the stand', (id) => {
    const layout = buildLayout(id, 3791639114)
    const rocks = layout.playRocks!
    const stand = bankPlayRocksView(rocks)
    for (const rock of [rocks.upstream, rocks.downstream]) {
      expect(balance.communication.call.reach).toBeGreaterThanOrEqual(dist(stand, rock))
    }
    const bank = layout.bank!
    const stage: BankStage = {
      ...STAGE, ...rocks, flank: playRockFlank(rocks),
      water: { x: bank.nx * bank.distance, z: bank.nz * bank.distance },
      roam: layout.playGround!,
      boulder: climbBoulder(layout.rocks, layout.playGround!, balance.villageLife.bankGame.climbableRockTop)!,
    }
    const { log, s: state } = replay(600, { stage, seed: 3791639114, world: { ...openWorld(), radius: 100 } })
    expect(state.cycles).toBeGreaterThan(0)
    const heard = new Set<string>()
    // THE QUARTER IS SEATED WITHIN CALL REACH OF THIS STAND (work-order 1245),
    // so the round's RIVER call from it is heard here too.
    const g = layout.playGround!
    expect(dist(stand, g) + g.radius).toBeLessThanOrEqual(balance.communication.call.reach)
    for (const { u, speakerX: x, speakerZ: z } of log.when) {
      if (bankVoiceRegister(u.moment) !== 'call') continue
      const distance = dist(stand, { x, z })
      const plan = utterancePlan(utteranceOf(u.concept, SHIPPED_VOCABULARY), distance, { ...registerOptions('call'), voice: 'child', volume: 1 })
      expect(plan.gain, `${id} ${u.moment} ${distance.toFixed(2)} m`).toBeGreaterThanOrEqual(0.2)
      expect(plan.syllables[0].peak).toBeGreaterThanOrEqual(0.85 * 1.25 * 0.2)
      expect(gestureIfHeard(distance, u.gesture, {}, balance.communication.call.reach).kind).toBe(u.gesture)
      heard.add(u.concept)
    }
    expect(heard).toEqual(new Set(['RIVER', 'UPSTREAM', 'DOWNSTREAM', 'ROCK']))
  })
})


it('queues the bank call through an adult consequence, then calls while the carrier walks', () => {
  const cfg = { ...CFG, roamGuardSeconds: 0 }
  const rand = mulberry32(7)
  const state = createBankGame([{ x: 0, z: -22 }, { x: 2, z: -22 }], rand, cfg)
  state.phaseFor = 0
  state.namedBoulder = true
  let clock = 0
  const stand = { x: 0, z: -20 }
  const floor = new SpeechFloor(() => ({ ...stand, active: true }), () => clock)
  const adult = {}
  const source = { ...stand, register: 'talk' as const }
  expect(floor.request({ situation: adult, name: 'water errand', word: 'dispatch', source, sources: () => [source] })).toBe(true)
  const world = { ...openWorld(), floor }
  const window = utteranceSeconds(4) + balance.communication.consequenceSeconds
  for (clock = 0.1; clock < window - 1e-8; clock += 0.1) {
    expect(stepBankGame(state, 0.1, cfg, STAGE, world, rand)).toBeNull()
    expect(state.phase).toBe('roam')
  }
  expect(floor.waiting(state)).toBe(true)
  clock = window
  expect(stepBankGame(state, 0.1, cfg, STAGE, world, rand)?.moment).toBe('call')
  expect(state.phase).toBe('gather')
  expect(floor.forcedCount).toBe(0)
})

describe('catchers regroup together and share the tap', () => {
  function endingRun(cfg: BankConfig) {
    const rand = mulberry32(1109)
    const s = createBankGame([
      stationAt(STAGE, 'upstream', 0, cfg),
      { x: 4, z: 0 },
      stationAt(STAGE, 'downstream', 0, cfg),
    ], rand, cfg)
    s.phase = 'run'
    s.phaseFor = 0
    s.direction = 'DOWNSTREAM'
    s.from = 'upstream'
    s.runsThisCycle = 1
    s.children[0].role = 'catcher'
    s.children[0].madeTag = true
    s.children[1].role = 'out'
    s.children[1].slumped = true
    stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
    expect(s.phase).toBe('regroup')
    expect(s.children[1].role).toBe('catcher')
    return { s, rand }
  }

  it('waits past the old deadline for a mid-stretch catcher to reach its station', () => {
    const cfg = { ...CFG, walkPace: 0.5, utteranceGapSeconds: 0, catchDistance: -1 }
    const { s, rand } = endingRun(cfg)
    const station = stationAt(STAGE, 'upstream', 1, cfg)
    let elapsed = 0
    while (s.phase === 'regroup' && elapsed < cfg.regroupSeconds) {
      const before = dist(s.children[1], station)
      stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
      elapsed += 1 / 60
      if (before > cfg.reachDistance) expect(s.phase).toBe('regroup')
    }
    expect(elapsed).toBeGreaterThan(14)
    expect(elapsed).toBeLessThan(cfg.regroupSeconds)
    expect(s.phase).toBe('run')
    expect(dist(s.children[1], station)).toBeLessThanOrEqual(cfg.reachDistance * 0.6)
  })

  it('opens at the backstop when a catcher genuinely cannot arrive', () => {
    const cfg = { ...CFG, walkPace: 0, utteranceGapSeconds: 0, catchDistance: -1 }
    const { s, rand } = endingRun(cfg)
    const stranded = { x: s.children[1].x, z: s.children[1].z }
    for (let elapsed = 0; elapsed < cfg.regroupSeconds - 0.1; elapsed += 1 / 60) {
      stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
      expect(s.phase).toBe('regroup')
    }
    for (let i = 0; i < 10 && s.phase === 'regroup'; i++) stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
    expect(s.phase).toBe('run')
    expect(dist(s.children[1], stranded)).toBe(0)
  })

  it('assigns successive turns to the least-used catcher, with index breaking ties', () => {
    const cfg = { ...CFG, utteranceGapSeconds: 0, catchDistance: -1 }
    const { s, rand } = endingRun(cfg)
    expect(s.tapper).toBe(0)
    for (let t = 0; t < cfg.regroupSeconds + 1 && s.phase === 'regroup'; t += 1 / 60) {
      stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
    }
    expect(s.tapTurns).toEqual([1, 0, 0])
    s.tapFor = 0
    s.returnFor = null
    s.phaseFor = 0
    stepBankGame(s, 1 / 60, cfg, STAGE, openWorld(), rand)
    expect(s.phase).toBe('regroup')
    expect(s.tapper).toBe(1)
  })
})

it.each([-1, 1])('steers away from a catcher on side %i of the running line', (side) => {
  const rand = mulberry32(7)
  const s = createBankGame([{ x: 0, z: 0 }, { x: 2, z: side * 4 }], rand, CFG)
  s.phase = 'run'
  s.phaseFor = CFG.runSeconds
  s.from = 'upstream'
  s.direction = 'DOWNSTREAM'
  const [runner, catcher] = s.children
  runner.role = 'runner'
  runner.lane = 0
  runner.heading = Math.PI / 2
  runner.facing = runner.heading
  catcher.role = 'catcher'

  stepBankGame(s, 1 / 60, CFG, STAGE, openWorld(), rand)

  expect(runner.z * side).toBeLessThan(0)
})

describe('the tapper walks back into the catcher line before the charge', () => {
  function readyGroup(catcherCount: number, cfg: BankConfig) {
    const rand = mulberry32(1109)
    const spots = Array.from({ length: catcherCount }, (_, slot) => stationAt(STAGE, 'upstream', slot, cfg))
    spots.push(stationAt(STAGE, 'downstream', 0, cfg))
    const s = createBankGame(spots, rand, cfg)
    s.phase = catcherCount === 1 ? 'gather' : 'regroup'
    s.phaseFor = cfg.regroupSeconds
    s.from = 'downstream'
    s.tapper = catcherCount - 1
    s.children.forEach((c, i) => { c.role = i < catcherCount ? 'catcher' : 'runner' })
    const touch = touchStand(STAGE, 'upstream', openWorld().blocked)!
    Object.assign(s.children[s.tapper], { x: touch.x, z: touch.z })
    return { s, rand, touch }
  }

  it.each([1, 3])('returns the tapper to its own station with %i catchers', (count) => {
    const cfg = { ...CFG, utteranceGapSeconds: 0, catchDistance: -1 }
    const { s, rand, touch } = readyGroup(count, cfg)
    const held = s.children.map((c) => ({ x: c.x, z: c.z }))
    const world = openWorld()
    let tap: BankUtterance | null = null
    for (let i = 0; i < 10 && !tap; i++) {
      const word = stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
      if (word?.moment === 'tap') tap = word
    }
    expect(tap?.speaker).toBe(s.tapper)
    expect(Math.abs(touchReach(STAGE, 'upstream', s.children[s.tapper])!.gap)).toBeLessThanOrEqual(TOUCH_GAP)
    let walkedBack = false
    for (let t = 0; t < cfg.tapPauseSeconds + cfg.tapReturnSeconds + 1 && s.returnFor !== null; t += 1 / 60) {
      stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
      s.children.forEach((c, i) => {
        if (i !== s.tapper) {
          expect(dist(c, held[i])).toBe(0)
          expect(c.held).toBe(true)
        } else if (!c.held) {
          walkedBack = true
          expect(s.tapFor).toBe(0)
          expect(c.pace).toBe(cfg.walkPace)
        }
      })
      expect(s.phaseFor).toBe(cfg.runSeconds)
    }
    expect(walkedBack).toBe(true)
    expect(s.returnFor).toBeNull()
    expect(s.phase).toBe('run')
    s.children.slice(0, count).forEach((c, slot) => {
      expect(dist(c, stationAt(STAGE, 'upstream', slot, cfg))).toBeLessThanOrEqual(cfg.reachDistance * 0.6)
      expect(dist(c, touch)).toBeGreaterThan(world.childRadius * 2)
      expect(Math.abs(touchReach(STAGE, 'upstream', c)!.gap)).toBeGreaterThan(TOUCH_GAP)
    })
    const runner = s.children[count]
    // Released at once: it turns its body to its way first, then runs.
    for (let t = 0; t < Math.PI / cfg.turnRate + 0.1 && dist(runner, held[count]) === 0; t += 1 / 60) {
      stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
    }
    expect(runner.held).toBe(false)
    expect(dist(runner, held[count])).toBeGreaterThan(0)
  })

  it('releases an obstructed return at the short backstop without teleporting', () => {
    const cfg = { ...CFG, utteranceGapSeconds: 0, catchDistance: -1, walkPace: 0 }
    const { s, rand, touch } = readyGroup(2, cfg)
    const world = openWorld()
    for (let i = 0; i < 3; i++) stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
    while (s.tapFor > 0) stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
    let elapsed = 0
    while (s.returnFor !== null && elapsed < cfg.tapReturnSeconds + 1) {
      stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
      elapsed += 1 / 60
    }
    expect(elapsed).toBeGreaterThanOrEqual(cfg.tapReturnSeconds)
    expect(s.returnFor).toBeNull()
    expect(dist(s.children[s.tapper], touch)).toBe(0)
    expect(s.phaseFor).toBe(cfg.runSeconds)
    stepBankGame(s, 1 / 60, cfg, STAGE, world, rand)
    expect(s.phaseFor).toBeLessThan(cfg.runSeconds)
  })
})

it('starts natural first and follow-up charges with the whole catcher group off the touch spot', () => {
  const cfg = { ...CFG, roamSeconds: 0.1, roamSpread: 0, utteranceGapSeconds: 0 }
  let returning = false
  let firstCharges = 0
  let groupCharges = 0
  let lastTapper = -1
  replay(360, { cfg, observe: (s, word) => {
    if (word?.moment === 'call') {
      expect(s.tapTurns.every((turns) => turns === 0)).toBe(true)
      lastTapper = -1
    }
    if (word?.moment === 'tap') {
      if (s.children.filter((c) => c.role === 'catcher').length >= 2) expect(s.tapper).not.toBe(lastTapper)
      lastTapper = s.tapper
    }
    if (returning && s.returnFor === null && s.phase === 'run') {
      const end = otherEnd(s.from)
      const touch = touchStand(STAGE, end, openWorld().blocked)!
      const group = s.children.filter((c) => c.role === 'catcher')
      if (group.length === 1) firstCharges++
      else groupCharges++
      group.forEach((c, slot) => {
        expect(dist(c, stationAt(STAGE, end, slot, cfg))).toBeLessThanOrEqual(cfg.reachDistance * 0.6)
        expect(dist(c, touch)).toBeGreaterThan(openWorld().childRadius * 2)
      })
    }
    returning = s.returnFor !== null
  } })
  expect(firstCharges).toBeGreaterThan(0)
  expect(groupCharges).toBeGreaterThan(0)
})

// THE CHILDREN PLAY BY THEIR OWN GAME, NEVER BY WHAT THE PLAYER HAS HEARD: the
// round takes no listener memory, so every cycle opens with its RIVER call and
// every run with its announced direction.
describe('the bank plays by its own activity, not by the listener', () => {
  beforeEach(() => resetDevAsserts())
  afterEach(() => vi.restoreAllMocks())

  it('calls RIVER in every cycle and announces every run, with nothing heard', () => {
    for (const seed of SEEDS) {
      const errors = vi.spyOn(console, 'error')
      const { s, log } = replay(360, { seed })
      expect(s.cycles).toBeGreaterThan(1)
      const calls = log.said.filter((u) => u.concept === 'RIVER' && u.moment === 'call')
      expect(calls.length).toBeGreaterThan(1)
      let announced = false
      let taps = 0
      for (const u of log.said) {
        if (u.moment === 'announce') announced = true
        if (u.moment === 'tap') {
          // Every run's tap follows its own direction announcement.
          expect(announced).toBe(true)
          announced = false
          taps++
        }
      }
      expect(taps).toBeGreaterThan(1)
      expect(errors).not.toHaveBeenCalled()
      vi.restoreAllMocks()
    }
  })
  it('still reports a direction run whose announcement is missing', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    replay(180, { observe: (s) => {
      if (s.phase === 'run') s.direction = null
    } })
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('[ASSERT] bank-run-unannounced'))
  })
})

// THE VISIT OPENS AT THE BANK (work-order 1250). A fresh round began with a
// ~55 s silent roam and the walk down; the player at the river heard nothing for
// over a minute. The visit now finds the group at its rocks.
describe('a visit finds the children playing at the bank (work-order 1250)', () => {
  function visit(seed: number) {
    const count = balance.villageLife.tag.childCount
    const rand = mulberry32(seed)
    const spots = Array.from({ length: count }, (_, i) => ({
      x: STAGE.roam.x + Math.cos((i / count) * Math.PI * 2) * 2.4,
      z: STAGE.roam.z + Math.sin((i / count) * Math.PI * 2) * 2.4,
    }))
    const s = createBankGame(spots, rand, CFG)
    const world: BankWorld = openWorld()
    openVisitAtBank(s, STAGE, CFG, world)
    return { s, world, rand, spots }
  }

  it('places the group at its rocks: the runners at the near stations, the first catcher at the far rock', () => {
    const { s, spots } = visit(7)
    // The runners' rock is the one nearer the quarter the group was spawned in.
    const mid = { x: spots.reduce((a, p) => a + p.x, 0) / spots.length, z: spots.reduce((a, p) => a + p.z, 0) / spots.length }
    const from: BankEnd = dist(STAGE.upstream, mid) <= dist(STAGE.downstream, mid) ? 'upstream' : 'downstream'
    const far = touchStand(STAGE, otherEnd(from))!
    expect(dist(s.children[0], far)).toBeLessThan(1e-9)
    for (let i = 1; i < s.children.length; i++) {
      expect(dist(s.children[i], stationAt(STAGE, from, i - 1, CFG))).toBeLessThan(1e-9)
    }
    // Every child keeps its quarter spot as the anchor of the roam to come.
    s.children.forEach((c, i) => {
      expect(c.anchorX).toBe(spots[i].x)
      expect(c.anchorZ).toBe(spots[i].z)
    })
  })

  it('calls RIVER at once with nothing heard, then plays the round as ever', () => {
    const { s, world, rand } = visit(13)
    const said: BankUtterance[] = []
    const phases: string[] = []
    const dt = 1 / 60
    for (let t = 0; t < 400; t += dt) {
      const u = stepBankGame(s, dt, CFG, STAGE, world, rand)
      if (u) said.push(u)
      if (phases[phases.length - 1] !== s.phase) phases.push(s.phase)
    }
    expect(said[0]?.concept).toBe('RIVER')
    expect(phases[0]).toBe('gather')
    // The roam, and the boulder named in it, follow the first cycle.
    expect(phases).toContain('part')
    expect(phases.slice(1)).toContain('roam')
    expect(said.some((u) => u.moment === 'boulder')).toBe(true)
  })

  it('announces the first run after the opening RIVER with nothing heard, without a floor', () => {
    for (const seed of [13, ...SEEDS]) {
      const { s, world, rand } = visit(seed)
      expect(world.floor).toBeUndefined()
      const said: BankUtterance[] = []
      const dt = 1 / 60
      for (let t = 0; t < 30 && s.phase !== 'run'; t += dt) {
        const u = stepBankGame(s, dt, CFG, STAGE, world, rand)
        if (u) said.push(u)
      }
      // The run's opening step speaks its tap; take it as well.
      for (let k = 0; k < 3 && said.length < 3; k++) {
        const u = stepBankGame(s, dt, CFG, STAGE, world, rand)
        if (u) said.push(u)
      }
      expect(said.slice(0, 3).map((u) => `${u.concept}:${u.moment}`)).toEqual([
        'RIVER:call',
        `${s.direction}:announce`,
        'ROCK:tap',
      ])
    }
  })

  it('never speaks later than a few seconds after the visit opens, over several seeds', () => {
    for (const seed of SEEDS) {
      const { s, world, rand } = visit(seed)
      const dt = 1 / 60
      let first = Infinity
      for (let t = 0; t < 10 && first === Infinity; t += dt) {
        if (stepBankGame(s, dt, CFG, STAGE, world, rand)) first = t
      }
      expect(first).toBeLessThan(3)
    }
  })
})
