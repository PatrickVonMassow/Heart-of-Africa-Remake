// The wordless game of tag in ports and bankless villages (design.md §19.10, work-order 480/351).
//
// They run wild through the settlement, around the huts and past the fire. One
// of them is IT and chases the others; whoever is caught becomes the new IT.
// Any number plays — one chaser and every other child in the group.
//
// A PATH IS NOT A GAME, and that is the design point this module must not undo:
// any fixed route — a ring around the well, an orbit at a set radius, a tour of
// waypoints — is periodic, and the eye recognises it within two passes. A chase
// is not periodic because its target REACTS. Nothing here holds a route.
//
// STAMINA IS WHAT MAKES IT LEGIBLE. The reserve, the pace curve and the two
// decisions live in `systems/pursuit.ts` (a chase with stamina is reusable — a
// goat bolting from someone, a dog in a port); this module adds the ROUND —
// who is IT, who may be caught, and what happens when one of them is — and the
// motion and figure helpers the rounds share (below).
//
// THE MOTION IS SHARED WITH THE BANK ROUND (work-order 687). `moveChild`,
// `trackProgress` and `ageEdge` are exported because the children's bank game
// steers the same bodies with the same deflection, the same one-side commitment
// and the same two stall watches — the round on top differs, the walking does
// not, and a second copy of it would drift from the metric that judges both.
//
// THE STEERING IS THE WILDLIFE'S, NOT THE WALKER'S. The village walkers resolve
// an obstacle by sliding along it and stopping, which is exactly what reads as
// bumping into things. `deflectedStep` probes around the heading and CONTINUES
// the run past the obstacle — a chase wants that one, and reusing it is why this
// behaviour is small rather than large. The move is SUBSTEPPED at under a body
// radius, because `deflectedStep` probes points rather than sweeping: one long
// frame at a debug-raised sprint speed would otherwise land cleanly on the far
// side of a fence panel, overlapping nothing.

import { VILLAGER_GLTF, VILLAGER_POSE, type CaughtSlumpConfig, type ChaserBodyConfig } from '../../config/balance'
import { deflectedStep } from '../travel/wildlifeBehavior'
import { FIGURE_LIMBS } from '../../render/figures'
import {
  armAim,
  armDirection,
  gestureBlendOf,
  REST_POSE,
  startGesture,
  type ArmPose,
  type ArmSide,
  type FigurePose,
  type GestureState,
} from '../../render/gesture'
import {
  createProducerWatch,
  devAssert,
  watchProducer,
  type ProducerWatch,
} from '../../systems/devAssert'
import {
  advanceReserve,
  chaserPresses,
  chooseEffort,
  easeTrend,
  effortPace,
  evadeHeading,
  floorPace,
  headingToward,
  pressState,
  runnerPresses,
  turnToward,
  type Effort,
  type Press,
  type StaminaProfile,
} from '../../systems/pursuit'

/** Everything the round needs beyond the paces, all calibratable
 *  (`balance.villageLife.tag`, debug-editable). */
export interface TagConfig extends StaminaProfile {
  /** A runner sprints while the chaser is this close, and trots beyond it. */
  pressureDistance: number
  /** A chaser presses only at a target within this reach. */
  chaseReach: number
  /** Inside this distance the chaser presses whatever the gap is doing — a child
   *  a couple of steps from a tag runs hardest rather than pacing itself. */
  commitDistance: number
  /** The small distance a catch happens within. */
  catchDistance: number
  /** How much nearer a new candidate must be before the chaser switches to it —
   *  opportunistic, but not chattering between two children abreast. */
  targetSwitchMargin: number
  /** The immunity of the child who just made the tag: without it the two swap the role every
   *  frame and stand jittering together, and with several players the game would
   *  stay a two-child affair while the others idle. */
  immunitySeconds: number
  /** The BACKSTOP (§19.8's house rule that nothing runs forever): one chaser's
   *  tenure. Stamina is what normally ends a pursuit; when a chaser has held the
   *  role this long without a catch, the group breaks off into ordinary idling.
   *  It is per TENURE, not per session — a healthy game with regular catches is
   *  never cut short from outside. */
  resolveCapSeconds: number
  /** How long the group idles before starting again. */
  idleSeconds: number
  /** Time constant of the gap-trend ease — it sets the period of the chaser's
   *  burst-and-trot cadence. */
  trendTau: number
  /** Gap trend at or below which the chaser opens a burst (at a steady chase the
   *  trend sits at zero, so this must admit zero). */
  trendEnter: number
  /** Gap trend at or above which it breaks the burst off and cruises. */
  trendLeave: number
  /** Per-child spread of the drain and recovery RATES and of the opening
   *  reserve, so the group never tires in unison. It never touches the paces, so
   *  the two speed orderings hold for every child. */
  variation: number
  /** Seconds of no real movement before a child is nudged to free ground. */
  unstuckSeconds: number
  /**
   * How long a child keeps going ROUND an obstacle the same way before it is
   * free to pick a side again (point 648).
   *
   * A per-step deflection has no memory, and that is what the user saw. Where
   * the way it wants is shut, the child turns aside; one step later the same way
   * reads clear again, because it has stepped back out of what shut it — so it
   * turns back in, and paces to and fro on the spot for as long as the chase
   * points that way. Measured in the reported village: 12.7 % of all
   * one-second windows covered under a quarter of the ground the child walked in
   * them, the worst 2.71 m walked for 1 cm gained. Holding the escape BEARING
   * for a moment only set the period of that pacing, ~0.9 s per cycle.
   *
   * What ends it is committing to a SIDE: while the way ahead is shut the child
   * searches for its way out in ONE rotational sense, so it follows the
   * obstacle's edge round instead of taking whichever flank is momentarily
   * nearer — and it lets the side go the moment it is travelling where it wanted
   * again. This window is only the BACKSTOP on a side that turned out to be the
   * long way round: long enough to round a hut at a trot, short enough that the
   * child then re-picks rather than circling a whole compound.
   */
  edgeSeconds: number
  /**
   * The dev-mode long-run alarm's window (point 589): a group that CAN play and
   * has produced neither a catch nor a fresh round for this long is broken, not
   * quiet. It must sit clear of the longest LEGITIMATE gap between two round
   * events — a tenure that runs to the backstop plus the idle break after it.
   */
  silenceSeconds: number
  /** Forward lean (rad) at the full sprint; the posture eases toward it in
   *  proportion to the pace, and back to upright while recovering. */
  leanAtSprint: number
  /**
   * How fast the drawn body may turn, in rad/s. The TRAVEL heading is allowed
   * to change instantly — a deflection round a hut corner is a real change of
   * direction — but a body that snapped to it spun about-face inside one frame,
   * measured ~7 times a minute per child. Real children turn at a rate, and the
   * goats already do; this is the same easing.
   */
  turnRate: number
  /** Largest angle (rad) between a RUNNING child's body and its way before it
   *  sets off; past it, the child turns on the spot first (`turnBeforeRun`). */
  setOffTurn: number
  /** Seconds the freshly caught child stands before it gives chase (work-order
   *  1176). Only the caught child pauses; the pause is clamped to
   *  `immunitySeconds`, which protects its catcher. */
  caughtPauseSeconds: number
  /** Forward trunk lean (rad) of a caught child's slump — the tag round's beat
   *  and the bank round's caught children alike (work-order 1239). */
  caughtSlumpLean: number
  /** Outward arm roll (rad) of that slump; the rest pose's is 0.46. */
  caughtSlumpArmRoll: number
  /** Largest trunk turn (rad) the chaser's gaze takes toward its quarry. */
  gazeTurnMax: number
}

/** One child in the group. */
export interface TagChild {
  x: number
  z: number
  /** Travel heading, `atan2(dx, dz)` — normally the deflected step's own; a
   *  blocked step or a turn on the spot sets it directly. */
  heading: number
  /** The heading the BODY is drawn on: `heading` eased at `turnRate`, so a
   *  change of direction is turned into rather than snapped to. */
  facing: number
  /** Whether this runner is currently fleeing rather than drifting back to the
   *  middle. Held across frames: the flee/return choice has its own hysteresis
   *  band, because deciding it on the bare pressure distance flipped the
   *  heading by 180° every time a runner drifted across that one line. */
  evading: boolean
  /** The approach course of a wall bend during an evasion. While the bend
   *  still distorts the rim choice, use the evader's facing for that choice. */
  evadeWallTurn?: { approach: number; holding: boolean }
  /** A shared passing course, held through the encounter's crossing axis. */
  pass?: { mate: number; axis: number; heading: number; expires: number }
  /** Sprint reserve, 0..1. */
  reserve: number
  press: Press
  effort: Effort
  /** Whether this child WANTED to sprint this step (the chaser's own gap-trend
   *  decision is held here across frames for its hysteresis). */
  sprinting: boolean
  /** Per-child rate spread (never a pace). */
  drainScale: number
  recoverScale: number
  /** The pace commanded this step. */
  pace: number
  /** Distance actually WALKED — the gait phase rides it, so a teleport nudge is
   *  deliberately excluded and the legs never flail through a correction. */
  walked: number
  /**
   * AND HOW MUCH OF IT WAS WALKED WHILE THE ROUND WAS ON (point 656). The
   * settlement knows when it is playing, so it counts the metres itself rather
   * than leaving a watcher to guess from a `playing` flag sampled beside a
   * position: a frame's movement is recorded at the sample AFTER it happened,
   * so an outside reconstruction credits the wrong side of a round's first or
   * last frame. Cumulative, and free of the teleport for the same reason
   * `walked` is.
   */
  walkedWhilePlaying: number
  /** Seconds without real movement. */
  pinned: number
  /**
   * HOW OFTEN THIS CHILD HAD TO BE FREED (point 656). Every teleport to free
   * ground — the one a child that cannot move at all is given, and the one a
   * child that walks without getting anywhere is given — is counted here and
   * never reset, because a nudge is a FINDING, not an escape: a child the
   * settlement had to pick up was, by definition, going nowhere for the whole
   * `unstuckSeconds` before it. The count is what lets a check see the episode
   * at all; the correction itself is a position jump, which is exactly what
   * made the symptom invisible to a check that watched positions.
   */
  nudges: number
  /**
   * AND HOW FAR IT WAS CARRIED DOING SO (point 656), in metres, cumulative. The
   * teleport's own distance, taken where the teleport happens, because nothing
   * outside can work it out: a check watching positions sees one vector per
   * frame with the child's walking and the settlement's correction added
   * together, and `walked` is a SCALAR that cannot say which way the legs went.
   * A rescue that only handed the child back the ground it was standing on adds
   * nothing here; one that really moved it adds exactly what it moved it.
   */
  carried: number
  /** Which way round the obstacle in front of it this child is going: +1 for
   *  the turns that add to its heading, −1 for the ones that subtract, 0 while
   *  nothing is in the way. See `TagConfig.edgeSeconds`. */
  edgeSide: number
  /** Seconds left on that commitment. */
  edgeFor: number
  /** The commitment ran out on the CLOCK (point 1424): the course turns back
   *  to the wanted heading at `turnRate` instead of flipping onto it, until it
   *  is on course again. */
  edgeEase: boolean
  /** The start, walked distance and furthest reach of the current progress
   *  window — a child that walks without covering ground is as stuck as one
   *  that cannot move at all (point 648). See `trackProgress`. */
  anchorX: number
  anchorZ: number
  anchorWalked: number
  anchorOut: number
  anchorFor: number
  /** Eased posture, 0 = upright, `leanAtSprint` = flat out. */
  lean: number
  /**
   * Standing because an outside claim ASKED it to (point 481's refusal, the
   * held spot, an errand carried out) or because the catch sequence stands it
   * (the caught child's beat and turn), not because the chase stalled. Those are
   * the cases in which a playing child may be below the floor pace: what was said
   * is being obeyed, and the stillness is the whole reading of it.
   */
  held: boolean
}

/** The round. */
export interface TagState {
  children: TagChild[]
  /** Index of IT, or −1 while the group idles. */
  chaser: number
  /** The chaser's current quarry, or −1. */
  target: number
  /** The child who just made the tag, under immunity, or −1. */
  immune: number
  immuneFor: number
  /** Eased d(gap)/dt toward the current target; reset whenever the gap jumps. */
  gapTrend: number
  /** Last frame's gap, or NaN when there is nothing to compare with. */
  lastGap: number
  /** How long the CURRENT chaser has held the role. */
  chaserFor: number
  /** Seconds left of the idle break. */
  idleFor: number
  playing: boolean
  /**
   * SIM seconds of this group's clock that were actually PLAYED (point 656).
   * The settlement counts them itself, so a check need not decide from a
   * sampled flag which side of a round's first frame an interval belongs to.
   */
  playedClock: number
  /** Catches so far — a probe for the tests and the live check. */
  tags: number
  /**
   * SIM seconds this group has run, playing and idling alike. It is the game's
   * OWN clock, and the live verification samples against IT rather than against
   * a count of frames drawn: a frame budget buys wildly different amounts of
   * game on a fast machine and a loaded one, and a window that happened to be
   * shorter than one chase is what turns "the chaser's identity changes" red
   * without a bug behind it.
   */
  clock: number
  /** The long-run alarm's watch over the play itself (point 589): how long the
   *  group has produced no catch and no fresh round. */
  play: ProducerWatch
  /** Seconds left of the caught child's beat (work-order 1176): the CHASER
   *  stands, arms dropped, while the child that caught it runs off. */
  pauseFor: number
  /** After the beat the chaser finishes turning on the spot to its quarry
   *  before running (the turn itself opens in the beat's second half); true
   *  until its body faces the way it wants to go. */
  turning: boolean
  /** Children who made a catch since the scene last drained this: each owes one
   *  wordless cry (work-order 1176). Never the caught child; at most four wait,
   *  and a catch beyond that cries nothing. */
  cries: number[]
}

/** The settlement as the chase sees it. `blocked` answers for the STATIC set —
 *  colliders, the fire ring and the walkable rim — and `occupied` for the
 *  inhabitants standing about, so a child walks ROUND a body like round a hut. */
export interface TagWorld {
  /** Radius of the play ground the children keep to. */
  radius: number
  /** Middle of that ground; the settlement's own middle when left out. The
   *  children play in a bounded corner of the settlement rather than across all
   *  of it (point 481.4), so the ground and the settlement are not the same
   *  circle and the evade must bend back toward the RIGHT one. */
  centerX?: number
  centerZ?: number
  /** The mover footprint — the same one the picture draws the child with. */
  childRadius: number
  blocked: (x: number, z: number) => boolean
  nudge: (x: number, z: number) => { x: number; z: number; found: boolean }
  /**
   * ANOTHER INHABITANT'S BODY IS GROUND TO WALK ROUND, NOT SOMETHING TO
   * DISCOVER BY COLLISION (point 657). Without this, `blocked` knew only the
   * geometry: a chase whose heading crossed an adult standing in the ground
   * read the way as open, walked into the body, and the separation pass pushed
   * it straight back out — `walked` grew, ground covered did not, which is the
   * measured walking-on-the-spot of the user's report.
   *
   * Answers whether a body OTHER than child `self`'s stands at (x, z), judged
   * with the child's own footprint. `partner` is the child the round pairs
   * `self` with this step — the chaser's quarry, the quarry's chaser, −1 for
   * everyone else — and the predicate must NOT count that one: a chaser that
   * treated its target as a wall would deflect round it at arm's length and
   * never close the catch. The pair needs no steering anyway — each aims at or
   * away from the other — and the separation still keeps their bodies apart.
   *
   * DELIBERATELY NOT part of `blocked`: the catch's `lineClear` must stay a
   * wall test (a tag past a third child is a tag, through a wall it is not),
   * and the `tag-inside` invariant judges where a child may STAND, which a
   * moving body it is being pushed clear of must not fail.
   */
  occupied?: (self: number, partner: number, x: number, z: number) => boolean
}

/**
 * An outside behaviour's claim on one child for a moment: the heading and the
 * pace it should move at because of something that was SAID (the situations of
 * point 481). It returns null for a child that is simply playing.
 *
 * The chase keeps everything else — the collisions, the deflection and the
 * sprint reserve — so a child carrying out an errand is still a child in a game
 * of tag. The pace is the claim's own; the chase's floor pace does not apply. The CHASER is never steered: the round belongs to it.
 */
export type TagSteer = (index: number, s: TagState) => { heading: number; pace: number } | null

const dist = (a: TagChild, b: TagChild) => Math.hypot(a.x - b.x, a.z - b.z)

/** Deterministic per-child spread around 1 (never applied to a pace). */
function spread(rand: () => number, variation: number): number {
  return 1 + (rand() * 2 - 1) * variation
}

/**
 * A group at its spawn points. Every point must already be free — the caller
 * validates it against the real collider set the way point 155 validates a
 * walker's errand target — and each child draws its own rate spread and opening
 * reserve, so the group never tires in unison.
 */
export function createTagGame(
  spots: ReadonlyArray<{ x: number; z: number }>,
  rand: () => number,
  cfg: TagConfig,
): TagState {
  const children: TagChild[] = spots.map((p) => {
    // The body STARTS on its travel heading: easing it in from a fixed zero
    // would spin every child once on the first frames of a visit.
    const heading = rand() * Math.PI * 2
    return {
      x: p.x,
      z: p.z,
      heading,
      facing: heading,
      evading: false,
      reserve: 1 - rand() * cfg.variation,
      press: 'press' as Press,
      effort: 'cruise' as Effort,
      sprinting: false,
      drainScale: spread(rand, cfg.variation),
      recoverScale: spread(rand, cfg.variation),
      pace: 0,
      walked: 0,
      walkedWhilePlaying: 0,
      pinned: 0,
      nudges: 0,
      carried: 0,
      edgeSide: 0,
      edgeFor: 0,
      edgeEase: false,
      anchorX: p.x,
      anchorZ: p.z,
      anchorWalked: 0,
      anchorOut: 0,
      anchorFor: 0,
      lean: 0,
      held: false,
    }
  })
  return {
    children,
    chaser: -1,
    target: -1,
    immune: -1,
    immuneFor: 0,
    gapTrend: 0,
    lastGap: NaN,
    chaserFor: 0,
    idleFor: 0,
    playing: false,
    playedClock: 0,
    tags: 0,
    clock: 0,
    play: createProducerWatch(),
    pauseFor: 0,
    turning: false,
    cries: [],
  }
}

/** The nearest child the chaser may catch: never itself, never the one still
 *  under its immunity. An exact tie keeps the LOWER index, so two children
 *  abreast cannot flip the quarry frame by frame. */
export function nearestCatchable(s: TagState): number {
  if (s.chaser < 0 || s.chaser >= s.children.length) return -1
  const c = s.children[s.chaser]
  let best = -1
  let bestD = Infinity
  for (let i = 0; i < s.children.length; i++) {
    if (i === s.chaser) continue
    if (i === s.immune && s.immuneFor > 0) continue
    const d = dist(c, s.children[i])
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/** The quarry this step: the nearest catchable child, but the CURRENT one is
 *  kept unless a candidate is nearer by more than the switch margin — the chaser
 *  switches when someone crosses its path, and not for a hand's breadth. */
export function chooseTarget(s: TagState, cfg: TagConfig): number {
  const nearest = nearestCatchable(s)
  if (nearest < 0) return -1
  const cur = s.target
  const curValid =
    cur >= 0 && cur < s.children.length && cur !== s.chaser && !(cur === s.immune && s.immuneFor > 0)
  if (!curValid || cur === nearest) return nearest
  const c = s.children[s.chaser]
  return dist(c, s.children[nearest]) < dist(c, s.children[cur]) - cfg.targetSwitchMargin
    ? nearest
    : cur
}

/** True when the straight line between two children is clear of everything the
 *  world blocks — a tag reached THROUGH a hut wall or a fence panel would read
 *  as a bug, and the sampling only runs on a catch that is otherwise due. */
export function lineClear(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  world: TagWorld,
  samples = 4,
): boolean {
  for (let i = 1; i < samples; i++) {
    const t = i / samples
    if (world.blocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false
  }
  return true
}

/** The catch itself: within the small calibratable distance AND with the line
 *  between the two clear. Boundary-exact — exactly AT the distance is a catch. */
export function catchReached(a: TagChild, b: TagChild, cfg: TagConfig, world: TagWorld): boolean {
  return (
    Math.hypot(a.x - b.x, a.z - b.z) <= cfg.catchDistance &&
    lineClear(a.x, a.z, b.x, b.z, world)
  )
}

/** Open a round: the freshest child is IT (ties to the lower index), so a round
 *  never opens with a chaser that is already spent. */
function startRound(s: TagState, cfg: TagConfig): void {
  let best = 0
  for (let i = 1; i < s.children.length; i++) {
    if (s.children[i].reserve > s.children[best].reserve) best = i
  }
  s.chaser = best
  s.children[best].sprinting = false
  s.target = -1
  s.immune = -1
  s.immuneFor = 0
  s.chaserFor = 0
  s.gapTrend = 0
  s.lastGap = NaN
  s.pauseFor = 0
  s.turning = false
  s.playing = true
  // They are about to run: opening the round on a commanded pace of zero would
  // leave one frame in which a PLAYING child stands still — the very thing the
  // floor exists to forbid, and what any observer of the state would read.
  for (const c of s.children) {
    c.pace = floorPace(cfg)
    c.held = false
    c.pass = undefined
  }
}

/** Break the round off into ordinary idling for a while before starting again. */
function breakOffRound(s: TagState, cfg: TagConfig): void {
  s.playing = false
  s.pauseFor = 0
  s.turning = false
  s.idleFor = cfg.idleSeconds
  s.chaser = -1
  s.target = -1
  s.immune = -1
  s.immuneFor = 0
  s.chaserFor = 0
  s.gapTrend = 0
  s.lastGap = NaN
  for (const c of s.children) {
    c.pace = 0
    c.effort = 'recover'
    c.sprinting = false
    c.held = false
    // The round is over and nobody is walking into anything: whatever this child
    // had run up against belongs to the round that just ended (point 656). Kept,
    // it would teleport a child on the first blocked frame of the NEXT one.
    c.pinned = 0
    c.evadeWallTurn = undefined
  }
}

/**
 * The commitment to one way round ages on the CLOCK, not on the walking, and
 * every child is aged every frame the round steps (the frame the tenure cap
 * breaks the round off returns before it). Ageing it only where it is USED would freeze
 * it on a child that stands — a call obeyed, a spot held, a round break — and
 * that child would then set off again round an obstacle it is no longer at.
 */
export function ageEdge(c: TagChild, dt: number): void {
  if (c.edgeFor > 0) {
    c.edgeFor = Math.max(0, c.edgeFor - dt)
    if (c.edgeFor === 0) {
      c.edgeSide = 0
      // Ended by the clock, not by an opened way: the wanted heading may lie
      // right behind the course (measured 185°), and taken at once the walk
      // flipped in one frame while the body eased after it — a child walking
      // backwards. `moveChild` eases the course round instead — for a child
      // that is walking: one told to stand sets off on what it is given.
      c.edgeEase = !c.held
    }
  }
  if (c.held) c.edgeEase = false
}

/** The signed angle from `from` to `to`, in (−π, π]. */
function angleTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

/** How far off the wanted heading a child may end up and still count as going
 *  where it wanted: one probe step of the deflection (15°) and a little over. */
const ON_COURSE = Math.PI / 10

/** How far ahead a step probes, in child radii. */
const STEP_LOOKAHEAD_RADII = 2

/** Small yaw allowance for the step probe's 15° deflection increments. */
const STEP_DEFLECTION_TURN = Math.PI / 12

/**
 * How far ahead the wanted heading must be OPEN before a child that is going
 * round something turns back onto it, as a multiple of its own footprint. It is
 * deliberately several times the deflection's own probe: what re-entered the
 * pocket was the momentary clearance one step outside its mouth, and a way out
 * that is only one step deep is not a way out.
 */
const OPEN_AHEAD = 8
/** How many points along it are sampled — enough that a fence panel or a hut
 *  corner between the child and open ground cannot fall between two of them. */
const OPEN_SAMPLES = 4

/** Whether the child could really set off on `heading` from where it stands:
 *  clear over the whole opening distance, not merely at the next step.
 *  `blockedAt` is the predicate THIS child steers by — the static world plus
 *  the other inhabitants' bodies (point 657), the same one its steps probe. */
function wayOpen(
  c: TagChild,
  heading: number,
  world: TagWorld,
  blockedAt: (x: number, z: number) => boolean,
  maxReach = Infinity,
): boolean {
  const reach = Math.min(world.childRadius * OPEN_AHEAD, maxReach)
  for (let i = 1; i <= OPEN_SAMPLES; i++) {
    const d = (reach * i) / OPEN_SAMPLES
    if (blockedAt(c.x + Math.sin(heading) * d, c.z + Math.cos(heading) * d)) return false
  }
  return true
}

/** How far a child must get from where it last got somewhere before it counts
 *  as having covered ground, as a multiple of its own footprint. At the floor
 *  pace a playing child walks more than three times this in the window below, so
 *  only one that is going nowhere ever reaches it. */
const PROGRESS_AWAY = 3

/** How much farther the legs may travel than the ground they cover before the
 *  progress watch calls it shuffling. This is the rescue-side form of the
 *  short trace measure's path/ground ratio: ordinary turns cover well over a
 *  fifth of their path, while a fast shiver repeatedly spends the same ground. */
const PROGRESS_RATIO = 5

/** How far off the straight flee the child who just made the tag breaks away while
 *  its immunity runs — 60°: enough that the inbound and outbound legs of the
 *  tag U-turn no longer cancel inside a one-second window, small enough that
 *  it still reads as running from the new chaser. */
const PEEL_ANGLE = Math.PI / 3

/** Whether the NEXT COUPLE OF STEPS along `heading` are walkable — a short
 *  probe for a heading about to be taken: the per-step deflection handles a
 *  bend further on, so only the immediate ground has to answer. */
function nearWalkable(
  c: TagChild,
  heading: number,
  world: TagWorld,
  blockedAt: (x: number, z: number) => boolean,
): boolean {
  for (const m of [1.5, 3]) {
    const d = world.childRadius * m
    if (blockedAt(c.x + Math.sin(heading) * d, c.z + Math.cos(heading) * d)) return false
  }
  return true
}

/**
 * THE ESCAPE, AND THE FINDING IT LEAVES BEHIND (point 656). Both stall watches
 * end here — the one for a child that cannot move at all and the one for a child
 * that walks without getting anywhere — so the settlement picks it up in exactly
 * one place and every such rescue is counted in exactly one place.
 *
 * The count is the point. The teleport ENDS the reported episode ("hängt kurz
 * fest") half a second before a two-second window could close on it, and it ends
 * it with a position jump, which any check that watches positions reads as the
 * child walking out of its own pocket. Counting it turns the correction from an
 * alibi into the evidence. `walked` is deliberately left alone: the gait rides
 * it, and the legs must not flail through a correction the eye never sees.
 *
 * The anchor is re-taken here too, so the frame that freed a child cannot charge
 * it a second rescue from the other watch a few lines later.
 */
function escapeNudge(c: TagChild, world: TagWorld, fromProgress = false): void {
  // A child that is physically pinned asks for free ground around where it is.
  // A child shuffling on otherwise-open ground is already standing somewhere
  // valid, so asking about that same point returns it unchanged and cannot
  // break the steering loop. Put the progress rescue beyond the whole observed
  // oscillation before resolving that requested point against the ground. One
  // old anchor-radius (0.9 m) left the reported seed in the same loop (26
  // rescues in 90 s); two radii ended it with one rescue, carrying 2.30 m.
  let free = world.nudge(c.x, c.z)
  if (fromProgress && (!free.found || Math.hypot(free.x - c.x, free.z - c.z) < 1e-6)) {
    const away = world.childRadius * PROGRESS_AWAY * 2
    free = world.nudge(c.x + Math.sin(c.heading) * away, c.z + Math.cos(c.heading) * away)
  }
  if (free.found) {
    // How far the settlement moved it, recorded where it is known (point 656).
    c.carried += Math.hypot(free.x - c.x, free.z - c.z)
    c.x = free.x
    c.z = free.z
  }
  // Counted whether or not free ground was found: the child stood its whole
  // window without getting anywhere either way, and a settlement that cannot
  // even offer it a way out is the worse finding of the two.
  c.nudges++
  c.pinned = 0
  c.anchorX = c.x
  c.anchorZ = c.z
  c.anchorWalked = c.walked
  c.anchorOut = 0
  c.anchorFor = 0
}

/**
 * Read one child's position back from its resolved BODY, and with it whatever
 * the separation's own escape did (point 656 follow-up). `separateGroup` has a
 * third rescue path neither of the chase's watches sees: a body pressed between
 * a collider and another body past its wedge window is teleported to free
 * ground by the separation itself. Uncounted, that jump stood in the trace as
 * the child walking out of its pocket — the exact blind spot point 656 closed
 * for `escapeNudge`, open again one layer down. The body counts what the
 * separation did where it does it; this folds the count and the carried metres
 * into the child's own `nudges`/`carried`, which is where every consumer
 * already reads rescues, and re-takes the anchor exactly as `escapeNudge` does,
 * so the frame that freed the child cannot charge it a second rescue from the
 * progress watch. BOTH settlements use it — the live scene and the replay —
 * because a write-back done by hand in one of them is how the two fell apart
 * before.
 */
export function absorbSeparation(
  c: TagChild,
  body: { x: number; z: number; nudges: number; carried: number },
): void {
  c.x = body.x
  c.z = body.z
  if (body.nudges > 0 || body.carried > 0) {
    c.nudges += body.nudges
    c.carried += body.carried
    body.nudges = 0
    body.carried = 0
    c.pinned = 0
    c.anchorX = c.x
    c.anchorZ = c.z
    c.anchorWalked = c.walked
    c.anchorOut = 0
    c.anchorFor = 0
  }
}

/** Begin a fresh, complete progress window at the child's current ground. */
function resetProgress(c: TagChild): void {
  c.anchorX = c.x
  c.anchorZ = c.z
  c.anchorWalked = c.walked
  c.anchorOut = 0
  c.anchorFor = 0
}

/**
 * A CHILD THAT WALKS WITHOUT GETTING ANYWHERE IS STUCK (point 648), and it took
 * the reported bug to see it: the stall watch only ever counted the frames in
 * which a child could not move AT ALL, so a child wedged in a hand's breadth of
 * free ground — between a hut and the edge of its play ground — walked its two
 * centimetres one way and its two centimetres back, at the full commanded pace,
 * for as long as anything sent it there. Measured in one such slot: 5.3 m walked
 * inside 15 cm. Every frame of it satisfied the old watch.
 *
 * So progress is watched instead of motion. Half the window without covering
 * ground gives up whatever way round the child had committed to — the cheap
 * answer, and usually enough. The whole window asks the settlement for free
 * ground when the child's legs travelled a real distance but reached less than
 * a fifth of it, the same standard as the trace measure.
 *
 * THE WINDOW MUST FINISH BEFORE ITS ANCHOR MOVES (point 666). Resetting it the
 * instant the child crossed `childRadius * PROGRESS_AWAY` made the rescue blind
 * to a shiver wider than that radius: every swing re-took the anchor and set
 * `anchorFor` back to zero, so the rescue could be postponed forever. A healthy
 * walk now renews the anchor only at the end of the window; a wide, fast
 * out-and-back spends the same ground for that whole window and is rescued.
 */
export function trackProgress(c: TagChild, dt: number, cfg: TagConfig, world: TagWorld): void {
  if (!(c.pace > 0) || c.held) {
    resetProgress(c)
    // A child that is not walking is not stuck on anything — it is standing
    // because the round is over or because it was TOLD to (point 656). Leaving
    // the count of the frames before it standing would fire a teleport on the
    // first blocked frame after the hold, on a child that had just been asked
    // to stand still.
    c.pinned = 0
    return
  }
  c.anchorOut = Math.max(c.anchorOut, Math.hypot(c.x - c.anchorX, c.z - c.anchorZ))
  c.anchorFor += dt
  if (
    c.anchorFor >= cfg.unstuckSeconds * 0.5 &&
    c.anchorOut <= world.childRadius * PROGRESS_AWAY &&
    c.edgeFor > 0
  ) {
    c.edgeSide = 0
    c.edgeFor = 0
  }
  if (c.anchorFor < cfg.unstuckSeconds) return

  const walked = Math.max(0, c.walked - c.anchorWalked)
  const walkedEnough = walked > world.childRadius * PROGRESS_AWAY
  if (walkedEnough && c.anchorOut * PROGRESS_RATIO < walked) escapeNudge(c, world, true)
  else resetProgress(c)
}

/** The static world plus the other bodies, as every probe of a step reads it. */
function stepBlocked(world: TagWorld, occupied?: (x: number, z: number) => boolean): (x: number, z: number) => boolean {
  return occupied ? (x: number, z: number) => world.blocked(x, z) || occupied(x, z) : world.blocked
}

/** Going round something and the way it wants has opened: it is past whatever
 *  it was going round, and takes its own heading again. */
function releaseEdge(
  c: TagChild,
  desired: number,
  world: TagWorld,
  blockedAt: (x: number, z: number) => boolean,
  stopAt?: { x: number; z: number },
): void {
  const remaining = stopAt ? Math.hypot(stopAt.x - c.x, stopAt.z - c.z) : Infinity
  if (c.edgeFor > 0 && wayOpen(c, desired, world, blockedAt, remaining)) {
    c.edgeSide = 0
    c.edgeFor = 0
  }
}

/**
 * Whether a child about to RUN must first turn its body toward its way. The
 * travel heading may jump — a new phase, a reversal, a sharp deflection — and
 * the body only follows at `turnRate`; set off at once and the child sprinted
 * sideways or backwards until its body caught up (user report 21.10.2026,
 * measured 0.3-0.65 s and up to 2.5 m at a time at the bambara village). Points
 * the heading at the way so the caller's facing ease turns into it, and the
 * child stands until it is within `setOffTurn`. Running only: a walking child
 * may look aside (the bank round's roaming watcher) without stopping.
 */
export function turnBeforeRun(
  c: TagChild,
  desired: number,
  cfg: TagConfig,
  world: TagWorld,
  /** As `moveChild`'s: the bodies it steers round, and a contact stand. */
  occupied?: (x: number, z: number) => boolean,
  stopAt?: { x: number; z: number },
): boolean {
  // A runner turns on the spot rather than easing its course round: the eased
  // exit from a commitment is the walk's (point 1424), and an eased course
  // fighting a runner's fresh heading ran it sideways.
  c.edgeEase = false
  // A pinned child is left to `moveChild`, whose quarter turns and rescue
  // free it; it is not running anywhere meanwhile.
  if (c.pinned > 0) return false
  // The commitment is settled BEFORE the course is judged: a way that opened
  // ends it, and the child would otherwise be judged on the edge course it is
  // about to leave and run off backwards along `desired`.
  releaseEdge(c, desired, world, stepBlocked(world, occupied), stopAt)
  // While going round something the child steers on its committed course.
  const way = c.edgeFor > 0 ? c.heading : desired
  if (Math.abs(angleTo(c.facing, way)) <= cfg.setOffTurn) return false
  c.heading = way
  // A turn on the spot is a commanded stand: the legs settle and the stall
  // watches read the child as still, not as stuck.
  c.held = true
  return true
}

/**
 * Move one child `distance` along `desired`, substepped so nothing is stepped over,
 * deflected around whatever is in the way, and nudged free if it is genuinely
 * pinned. The heading it ends on is the one it TRAVELLED — and that heading is
 * handed back to the deflection as the COURSE it is on, so a step round a hut
 * can never undo the step before it (point 648).
 *
 * WHERE IT HAS TO GO ROUND SOMETHING, IT GOES ROUND (point 648). Two rules
 * together make that, and neither works without the other:
 *  - it keeps to ONE SIDE — the deflection searches its way out in the sense
 *    this child committed to, so it follows the obstacle's edge instead of
 *    taking whichever flank is momentarily nearer;
 *  - and while it is going round, it holds its COURSE rather than re-aiming at
 *    what it wants every frame, until the way it wants is open for a real
 *    distance ahead. Re-aiming is what the pacing was: one step outside the
 *    pocket the wanted heading reads clear again, so the child turned straight
 *    back into it.
 * The commitment ends by itself the moment the way it wants is open, and
 * `edgeSeconds` is only the backstop on a side that was the long way round.
 */
export function moveChild(
  c: TagChild,
  desired: number,
  distance: number,
  dt: number,
  cfg: TagConfig,
  world: TagWorld,
  /** The other inhabitants' bodies as THIS child must steer round them (point
   *  657): self and the tag partner already excluded. Layered over the static
   *  `blocked` for every probe of the step, so a body is walked round exactly
   *  the way a hut is — and left out of `escapeNudge`, whose target the static
   *  world answers for (a rescue beside a moving body is resolved by the
   *  separation the frame after). */
  occupied?: (x: number, z: number) => boolean,
  /** A contact approach ends at this stand. Probe the path to it, without
   * requiring walkable ground beyond it inside the stone being touched. */
  stopAt?: { x: number; z: number },
  /** Tag runners turn with their bodies, including before a rear deflection. */
  turnToStep = false,
  /** It stood turning on the spot last frame: it finishes that turn first. */
  wasHeld = false,
): void {
  const blockedAt = stepBlocked(world, occupied)
  const maxStep = Math.max(0.05, world.childRadius * 0.9)
  const steps = Math.max(1, Math.ceil(distance / maxStep))
  const len = distance / steps
  const look = Math.max(len, world.childRadius * STEP_LOOKAHEAD_RADII)
  releaseEdge(c, desired, world, blockedAt, stopAt)
  // What it steers on this frame: where it wants to go, or — while it is going
  // round something — the course it is already on along that obstacle's edge,
  // or — just out of such a commitment — its course turning toward the way it
  // wants at the body's own `turnRate`.
  if (c.edgeFor > 0 || Math.abs(angleTo(c.heading, desired)) <= ON_COURSE) c.edgeEase = false
  const courseToTake = c.edgeFor > 0 ? c.heading : desired
  // A set-off turn can end with the new course still a quarter-turn from the
  // body. Taking it in one stride can send the child straight back over the
  // ground it just covered. Finish the turn while running. A clear passing
  // lane stays straight, but steering around a new obstruction bends again.
  const bodyTurn = cfg.turnRate * dt
  const steer = turnToStep && (!c.pass || c.edgeFor > 0)
    ? turnToward(c.facing, courseToTake, bodyTurn)
    : c.edgeEase ? turnToward(c.heading, courseToTake, cfg.turnRate * dt) : courseToTake
  let heading = steer
  let course = c.heading
  let moved = false
  for (let k = 0; k < steps; k++) {
    // THE PROBE TURNS THE FULL CIRCLE, not the wildlife's ±90°. A coast is
    // something an animal walks along; a settlement is something a child walks
    // ROUND, and between the huts, the fences and the bounded play ground it
    // meets pockets whose only way out is backwards. With the ±90° arc such a
    // pocket left the child STANDING until the unstuck timer teleported it —
    // the user's "hängt kurz fest": measured at his seed, every single stalled
    // frame had free ground 105–150° off the heading it wanted, just outside
    // what the probe could see.
    const probe = stopAt ? Math.min(look, Math.hypot(stopAt.x - c.x, stopAt.z - c.z)) : look
    const r = deflectedStep(c.x, c.z, heading, len, blockedAt, probe, 12, course, c.edgeSide)
    if (!r.moved) break
    if (turnToStep && !moved) {
      // The tight limit is for a runner already turning on the spot, which
      // finishes its turn, and for a step bent round another body, where a
      // run of such strides loops tightly round the playmate. A runner on the
      // move bent by the ground alone turns while it runs, up to the set-off.
      const tight = r.heading !== steer && (wasHeld || !!occupied &&
        deflectedStep(c.x, c.z, heading, len, world.blocked, probe, 12, course, c.edgeSide).heading !== r.heading)
      const turnLimit = tight
        ? Math.min(cfg.setOffTurn, Math.max(STEP_DEFLECTION_TURN, bodyTurn))
        : cfg.setOffTurn
      if (Math.abs(angleTo(c.facing, r.heading)) > turnLimit) {
        // A succession of abrupt sideways deflections can spend a metre of
        // strides in a tight loop. Commit to the available way and face it
        // before taking that stride, even during an obstructed pass.
        c.heading = r.heading
        c.edgeSide = angleTo(steer, r.heading) > 0 ? 1 : -1
        c.edgeFor = Math.max(0, cfg.edgeSeconds)
        c.held = true
        return
      }
    }
    c.walked += Math.hypot(r.x - c.x, r.z - c.z)
    c.x = r.x
    c.z = r.z
    heading = r.heading
    course = r.heading
    moved = true
  }
  if (moved) {
    c.heading = heading
    c.pinned = 0
    // Something stood in the way of where it wanted to go and it had to turn
    // aside for it: from here it goes round that obstacle the way this step
    // turned, and keeps to that side until the way it wants is open again.
    // Judged against what it STEERED, so an eased course is no deflection.
    const off = angleTo(steer, heading)
    if (c.edgeFor <= 0 && Math.abs(off) > ON_COURSE) {
      c.edgeSide = off > 0 ? 1 : -1
      c.edgeFor = Math.max(0, cfg.edgeSeconds)
    }
    return
  }
  // Blocked on every probe: turn a quarter — to the side it is already going
  // round, so the two rules never pull against each other — and try again next
  // frame; and if it is still standing there past its window, it is picked up
  // and set down on free ground — counted, see `escapeNudge`.
  c.heading = desired + (c.edgeSide < 0 ? -Math.PI / 2 : Math.PI / 2)
  c.pinned += dt
  if (c.pinned > cfg.unstuckSeconds) escapeNudge(c, world)
}

/** A wall can turn the quarry's travel course across the flee bearing in one
 *  step. If that would release an obstacle commitment into a turn on the spot,
 *  use the body's facing while it catches up with the bend. The facing and
 *  both pursuit bearings update every frame, so agreement or the end of the
 *  obstacle commitment returns the choice to the travel course. */
function evaderHeading(
  c: TagChild,
  chaser: TagChild,
  dt: number,
  cfg: TagConfig,
  world: TagWorld,
  isTarget: boolean,
  occupied?: (x: number, z: number) => boolean,
): number {
  const cx = world.centerX ?? 0
  const cz = world.centerZ ?? 0
  const desired = evadeHeading(c.x, c.z, chaser.x, chaser.z, world.radius, cx, cz, undefined, undefined, c.heading)
  const wallTurn = c.evadeWallTurn
  c.evadeWallTurn = undefined
  if (!wallTurn || c.edgeFor <= dt) return desired

  const bend = angleTo(wallTurn.approach, c.heading)
  if (Math.sign(bend) !== c.edgeSide || Math.abs(bend) <= ON_COURSE) return desired
  const steady = evadeHeading(c.x, c.z, chaser.x, chaser.z, world.radius, cx, cz, undefined, undefined, c.facing)
  const rimChange = Math.abs(angleTo(steady, desired))
  if (rimChange <= Math.PI / 2) return desired

  if (!wallTurn.holding) {
    // A new quarry direction only needs this correction if the change of
    // intent exceeds the wall bend plus the normal set-off allowance. The
    // evader can then keep running along the edge where it would otherwise
    // drop the commitment and stop to turn.
    if (!isTarget || rimChange <= cfg.setOffTurn + Math.abs(bend)) return desired
    if (
      Math.abs(angleTo(c.facing, c.heading)) > cfg.setOffTurn ||
      Math.abs(angleTo(c.facing, desired)) <= cfg.setOffTurn
    ) return desired
    const blockedAt = stepBlocked(world, occupied)
    if (!wayOpen(c, desired, world, blockedAt) || wayOpen(c, steady, world, blockedAt)) return desired
  }
  wallTurn.holding = true
  c.evadeWallTurn = wallTurn
  return steady
}

/** Notice an oncoming child within four probe radii. Very close, a child
 * pressing into a playmate that is turning can also start a pass. */
const PASS_RANGE = 4
const PASS_APPROACH = Math.PI / 3
const PASS_TURN = Math.PI / 4
const PASS_CONTACT_RADII = 1.25

function clearPass(children: TagChild[], i: number): void {
  const child = children[i]
  const mateIndex = child.pass?.mate
  if (mateIndex === undefined) return
  child.pass = undefined
  const mate = children[mateIndex]
  if (mate?.pass?.mate === i) mate.pass = undefined
}

/** Agree on the two courses before either child moves. The encounter's axis
 * stays fixed while both turn, so neither steers back into the other child's
 * lane when its view of the encounter changes. */
function planPasses(s: TagState, world: TagWorld, floor: number, setOffTurn: number): void {
  const { children, chaser, target, clock } = s
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (!child.pass) continue
    const { mate: j, axis, expires } = child.pass
    const mate = children[j]
    if (
      mate?.pass?.mate !== i ||
      clock >= expires ||
      (mate.x - child.x) * Math.sin(axis) + (mate.z - child.z) * Math.cos(axis) <= 0 ||
      (i === chaser && j === target) ||
      (j === chaser && i === target)
    ) clearPass(children, i)
  }

  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (child.pass) continue
    for (let j = i + 1; j < children.length; j++) {
      const mate = children[j]
      if (mate.pass || (i === chaser && j === target) || (j === chaser && i === target)) continue
      const gap = dist(child, mate)
      if (gap > world.childRadius * PASS_RANGE || gap <= 1e-6) continue
      const axis = bearingTo(child, mate)
      const reverse = axis + Math.PI
      const fromAxis = angleTo(axis, child.heading)
      const mateFromAxis = angleTo(reverse, mate.heading)
      const approaching = !child.held && child.pace >= floor && Math.abs(fromAxis) <= PASS_APPROACH
      const mateApproaching = !mate.held && mate.pace >= floor && Math.abs(mateFromAxis) <= PASS_APPROACH
      const close = gap <= world.childRadius * PASS_CONTACT_RADII
      if (!(approaching && mateApproaching) && !(close && (approaching || mateApproaching))) continue

      const reach = gap / (2 * Math.cos(PASS_TURN)) + world.childRadius * STEP_LOOKAHEAD_RADII
      const occupied = world.occupied
      const blocked = stepBlocked(world, occupied && ((x, z) => occupied(i, -1, x, z)))
      const mateBlocked = stepBlocked(world, occupied && ((x, z) => occupied(j, -1, x, z)))
      // First try the side their courses already favour. A straight-on tie
      // gives both children the same convention in their own frame of travel.
      const preferred = fromAxis + mateFromAxis < -1e-6 ? -1 : 1
      for (const side of [preferred, -preferred]) {
        const heading = axis + side * PASS_TURN
        const mateHeading = reverse + side * PASS_TURN
        if (Math.abs(angleTo(child.facing, heading)) > setOffTurn || !wayOpen(child, heading, world, blocked, reach)) continue
        if (Math.abs(angleTo(mate.facing, mateHeading)) > setOffTurn || !wayOpen(mate, mateHeading, world, mateBlocked, reach)) continue
        // Allow both runners time to cross at the floor pace. A third body may
        // close a lane after it was chosen, so an interrupted pass can expire.
        const expires = clock + (2 * reach) / floor
        child.pass = { mate: j, axis, heading, expires }
        mate.pass = { mate: i, axis: reverse, heading: mateHeading, expires }
        break
      }
      if (child.pass) break
    }
  }
}

/** Deflect a stride into a playmate's footprint even during a pass. A blocked
 * lane can push one child into the other's course after the pass was planned.
 * Steps that hold or open the gap remain possible from within contact. */
function tagOccupied(
  s: TagState,
  i: number,
  partner: number,
  world: TagWorld,
): ((x: number, z: number) => boolean) | undefined {
  const child = s.children[i]
  const occupied = world.occupied
  const radius = world.childRadius
  // Probe the committed lane ahead for the passing mate. Other playmates
  // affect the stride only at imminent contact, so a group can still run
  // through open gaps between children moving in the same direction.
  const passReach = radius * (1 + STEP_LOOKAHEAD_RADII)
  const nearby = s.children.filter((mate, j) =>
    j !== i && j !== partner && dist(child, mate) < (j === child.pass?.mate ? passReach : radius * 2),
  )
  if (!nearby.length) return occupied && ((x, z) => occupied(i, partner, x, z))
  return (x, z) => !!occupied?.(i, partner, x, z) || nearby.some((mate) => {
    const gap = Math.hypot(x - mate.x, z - mate.z)
    return gap < radius && gap < dist(child, mate) - 1e-6
  })
}

/**
 * One step of the game. Mutates in place — a settlement runs this every frame —
 * and is otherwise pure: every decision is a function of the state, the config
 * and the world predicate, which is why the whole behaviour is pinned in the
 * fast test layer.
 *
 * The player is NOT part of `blocked`, deliberately: no inhabitant in this
 * settlement treats the traveller as a wall, and a game of tag that could be
 * blocked by standing in it would be a way to freeze the vignette.
 *
 * `steer` is the optional claim an outside behaviour has on a child for a
 * moment (the situations of point 481): it decides that child's DIRECTION and
 * pace, everything else stays the chase's.
 */
export function stepTagGame(
  s: TagState,
  dt: number,
  cfg: TagConfig,
  world: TagWorld,
  steer?: TagSteer,
): void {
  // THE LONG-RUN ALARM (point 589), judged on what the PLAYER would have seen:
  // a catch, or a fresh round starting. Not on the timers meant to produce them
  // — a chase that runs on forever with a dead catch test keeps every timer
  // moving and still shows a group that never plays. A group of one has nobody
  // to chase and is quiet by right. DEV-gated at the CALL SITE, so a production
  // build allocates nothing per frame.
  const dev = import.meta.env.DEV
  const tags = dev ? s.tags : 0
  const wasPlaying = dev ? s.playing : false
  advanceTagGame(s, dt, cfg, world, steer)
  if (dev) {
    watchProducer(s.play, {
      code: 'tag-silent',
      dt,
      produced: s.tags !== tags || (s.playing && !wasPlaying),
      expected: s.children.length >= 2,
      maxSilenceSeconds: cfg.silenceSeconds,
      detail: () =>
        `${s.children.length} children, ${s.playing ? `chaser ${s.chaser} for ${s.chaserFor.toFixed(0)}s` : `idling for ${s.idleFor.toFixed(0)}s more`}`,
    })
  }
}

function advanceTagGame(
  s: TagState,
  dt: number,
  cfg: TagConfig,
  world: TagWorld,
  steer?: TagSteer,
): void {
  const n = s.children.length
  // The other inhabitants' bodies, as ground each child steers round (point
  // 657). Bound per child below, so every probe of a step already excludes the
  // child itself and its tag partner.
  const occ = world.occupied
  // Judged on the state as RECEIVED, before anything below repairs it — a step
  // that quietly mends a broken state and then asserts would report nothing.
  assertRoundSound(s, dt, cfg)
  // The roster is fixed for a visit, but a defensive repair costs three lines
  // and keeps every index sound if it ever is not. A group that has shrunk
  // below two is the case the index check alone MISSES: with one child left and
  // the role still on it, every index is in range and the round simply ran on —
  // measured, 43 s of a lone child wandering targetless before the backstop
  // finally idled it. A lone child falls back to ordinary idling instead.
  if (s.chaser >= n || n < 2) s.chaser = -1
  if (s.immune >= n) {
    s.immune = -1
    s.immuneFor = 0
  }
  if (s.target >= n) s.target = -1
  if (!(dt > 0)) return
  s.clock += dt

  if (!s.playing || s.chaser < 0) {
    s.playing = false
    s.idleFor -= dt
    for (let i = 0; i < n; i++) {
      const c = s.children[i]
      c.evadeWallTurn = undefined
      c.pass = undefined
      // Between rounds the group stands and recovers — unless somebody was told
      // to do something (point 481): the break is where a call, an errand and a
      // refusal are actually SEEN, because here a child that stays put stays put
      // instead of shuffling at the chase's floor pace.
      const claim = steer?.(i, s) ?? null
      c.pace = claim ? Math.max(0, claim.pace) : 0
      c.held = !!claim && c.pace <= 0
      c.effort = 'recover'
      ageEdge(c, dt)
      if (claim && c.pace > 0) {
        // No round runs, so no child has a tag partner: every other body is
        // ground this errand walks round (point 657).
        moveChild(c, claim.heading, c.pace * dt, dt, cfg, world, occ && ((x, z) => occ(i, -1, x, z)))
        c.facing = turnToward(c.facing, c.heading, cfg.turnRate * dt)
      }
      trackProgress(c, dt, cfg, world)
      c.reserve = advanceReserve(c.reserve, c.pace, dt, cfg, c.drainScale, c.recoverScale)
      c.lean += (0 - c.lean) * Math.min(1, dt * 4)
    }
    assertPlaced(s, cfg, world)
    // A lone child never chases itself: it simply idles like any other village
    // figure until it has company again. Started AFTER the assert, so the fresh
    // round is judged on the step that actually runs it rather than on the idle
    // paces it still carries.
    if (s.idleFor <= 0 && n >= 2) startRound(s, cfg)
    return
  }

  s.chaserFor += dt
  // The game's own count of the seconds it was PLAYED (point 656), for the same
  // reason as the metres below: a watcher reconstructing it from a sampled flag
  // has to decide which side of a round's first frame the interval belongs to,
  // and the settlement need not guess.
  s.playedClock += dt
  if (s.immuneFor > 0) {
    s.immuneFor = Math.max(0, s.immuneFor - dt)
    if (s.immuneFor === 0) s.immune = -1
  }
  // The caught child's beat runs on the round's clock; its turn to the quarry
  // opens in the beat's second half and, when the beat ends, finishes on the
  // spot before it runs (work-order 1176).
  if (s.pauseFor > 0) {
    s.pauseFor = Math.max(0, s.pauseFor - dt)
    if (s.pauseFor === 0) s.turning = true
  }
  if (s.chaserFor >= cfg.resolveCapSeconds) {
    breakOffRound(s, cfg)
    assertPlaced(s, cfg, world)
    return
  }

  const chaser = s.children[s.chaser]
  const prevTarget = s.target
  s.target = chooseTarget(s, cfg)
  const target = s.target >= 0 ? s.children[s.target] : null

  // The gap and its trend. The trend is RESET whenever the gap jumps for a
  // reason that is not motion — a target switch, or no target at all — because
  // one frame of that difference would otherwise latch the burst decision.
  const gap = target ? dist(chaser, target) : Infinity
  if (!target || s.target !== prevTarget || !Number.isFinite(s.lastGap)) {
    s.gapTrend = 0
  } else {
    s.gapTrend = easeTrend(s.gapTrend, (gap - s.lastGap) / dt, dt, cfg.trendTau)
  }
  s.lastGap = gap

  // Where the game IS. A runner nobody is pressing drifts back to it rather than
  // fleeing on to the rim: children who are not being chased stay in the game,
  // and without it the group spreads to the edge and tag becomes a two-child
  // affair while the others stand at the wall.
  let cx = 0
  let cz = 0
  for (const c of s.children) {
    cx += c.x
    cz += c.z
  }
  cx /= n
  cz /= n

  const floor = floorPace(cfg)
  planPasses(s, world, floor, cfg.setOffTurn)
  for (let i = 0; i < n; i++) {
    const c = s.children[i]
    const walkedBefore = c.walked
    const isChaser = i === s.chaser
    // Keep the pursuit line clear once a tag is allowed. During immunity the
    // catch is closed, so neither child should stride into the other's body.
    const partner = s.immuneFor > 0 ? -1 : isChaser ? s.target : i === s.target ? s.chaser : -1
    const occAt = tagOccupied(s, i, partner, world)
    let wants: boolean
    let desired: number
    // The caught child standing out its beat, or turning to its quarry after it.
    let standing = false
    if (isChaser) {
      wants =
        !!target &&
        chaserPresses(
          c.sprinting,
          gap,
          s.gapTrend,
          cfg.chaseReach,
          cfg.trendEnter,
          cfg.trendLeave,
          cfg.commitDistance,
        )
      desired = target ? headingToward(c.x, c.z, target.x, target.z, c.heading) : c.heading
      // A CHASER THAT MAY NOT CATCH DOES NOT PRESS (point 657). While the
      // tag-back window runs, the catch is forbidden — but the chaser still
      // aimed at its quarry, so one that was already AT it walked into the
      // body at the floor pace for the whole window, legs pumping against the
      // separation with no ground covered, a guaranteed
      // red window (measured at both reported seeds, every frozen pair in the
      // traces was this). Where it is that close it ORBITS the quarry instead
      // — real ground covered, visibly circling for the tag it is owed — and
      // presses again the moment the window ends.
      if (target && s.immuneFor > 0 && gap < cfg.catchDistance + world.childRadius * 2) {
        const to = headingToward(c.x, c.z, target.x, target.z, c.heading)
        const side = Math.sin(c.heading - to) >= 0 ? 1 : -1
        // A quarter-turn off the line to the quarry orbits it; inside the
        // catch ring the turn opens a little further, so the circle drifts
        // outward instead of grinding along the body.
        desired = to + side * (Math.PI / 2 + (gap < cfg.catchDistance ? 0.35 : 0))
      }
      // THE CAUGHT CHILD STOPS FOR A BEAT (work-order 1176): standing where it
      // was touched, then turning on the spot through the eased facing until
      // it looks where it will run. No second timer: the turn ends on course.
      // The turn opens in the beat's second half — measured, a whole turn left
      // until after the beat held a cornered runner shuffling at the rim beside
      // the standing chaser (0.25-0.34 % of judged time at two seeds, gate 0.25).
      if (s.pauseFor > 0) {
        standing = true
        if (s.pauseFor <= cfg.caughtPauseSeconds / 2) c.heading = desired
      } else if (s.turning) {
        if (Math.abs(angleTo(c.facing, desired)) > ON_COURSE) {
          standing = true
          c.heading = desired
        } else {
          s.turning = false
        }
      }
    } else {
      const gapToChaser = dist(c, chaser)
      wants = runnerPresses(gapToChaser, cfg.pressureDistance)
      // The FLEE/RETURN choice gets its own hysteresis band, and it is NOT the
      // sprint decision: deciding the heading on the bare pressure distance made
      // a runner drifting across that one line swing 180° between fleeing
      // outward and walking back to the middle, frame after frame. The band
      // reuses the existing switch margin rather than adding a knob — it starts
      // fleeing at the pressure distance and only stops once the chaser is
      // clearly past it.
      if (gapToChaser <= cfg.pressureDistance) c.evading = true
      else if (gapToChaser > cfg.pressureDistance + cfg.targetSwitchMargin) c.evading = false
      desired = c.evading
        ? evaderHeading(c, chaser, dt, cfg, world, i === s.target, occAt)
        : Math.hypot(c.x - cx, c.z - cz) > cfg.pressureDistance
          ? headingToward(c.x, c.z, cx, cz, c.heading)
          : c.heading
      // THE CHILD WHO JUST MADE THE TAG PEELS OFF SIDEWAYS (point 657). Its flee is
      // the chase line reversed BY CONSTRUCTION — it walked toward the quarry,
      // now it walks away from the same child — and at the floor pace a spent
      // ex-chaser walks that knife-edge U-turn as a metre of legs for a
      // handbreadth of ground, which is indistinguishable from pacing
      // (measured: 1.29 m walked inside 0.29 m across one catch). While its
      // immunity runs — the window in which it cannot be tagged back anyway —
      // it breaks away at an angle instead, on whichever side keeps more of
      // its momentum and is walkable.
      if (c.evading && i === s.immune && s.immuneFor > 0) {
        const keep = angleTo(c.heading, desired + PEEL_ANGLE)
        const first = Math.abs(keep) <= Math.abs(angleTo(c.heading, desired - PEEL_ANGLE)) ? 1 : -1
        for (const side of [first, -first]) {
          const peeled = desired + side * PEEL_ANGLE
          if (nearWalkable(c, peeled, world, world.blocked)) {
            desired = peeled
            break
          }
        }
      }
    }
    // What was SAID overrides where the chase would go — for a runner only, and
    // only for the moment the action lasts (point 481). THE FLOOR IS THE CHASE'S
    // OWN, not a claim's: it forbids a child the chase is steering from standing
    // still mid-game, but a child that was TOLD to stand — the refusal, the held
    // spot, an errand target reached — is obeying, and the stillness is the
    // reading. Forcing the floor on it walked a standing child forward at the
    // floor pace into whatever was in front of it, where the blocked-step fallback then
    // turned it a quarter every frame: the child spun on the spot instead of
    // standing (measured at the user's seed, 3930 of 3931 commanded-still frames).
    const claim = isChaser ? null : (steer?.(i, s) ?? null)
    if (claim) {
      clearPass(s.children, i)
      desired = claim.heading
    } else if (!standing && c.pass) desired = c.pass.heading
    c.sprinting = wants && !standing
    c.press = pressState(c.press, c.reserve, cfg)
    c.effort = chooseEffort(c.press, c.sprinting)
    c.pace = standing
      ? 0
      : claim
        ? Math.max(0, claim.pace)
        : Math.max(floor, effortPace(c.effort, c.reserve, cfg, isChaser ? 'chaser' : 'runner'))
    // The beat is a commanded stillness like a claim's: the floor and the stall
    // watch leave it alone and the legs settle to standing.
    const wasHeld = c.held
    c.held = standing || (!!claim && c.pace <= 0)
    ageEdge(c, dt)
    // A commanded stillness moves nothing — `walked` stays, and the stall watch
    // reads the child as still (clearing `pinned`) rather than stuck on
    // geometry, so its legs stay still.
    if (isChaser || !c.evading || claim) c.evadeWallTurn = undefined
    if (c.pace > 0 && (claim || !turnBeforeRun(c, desired, cfg, world, occAt))) {
      const followWall = !isChaser && c.evading && !claim && c.edgeFor > 0
      if (!followWall) c.evadeWallTurn = undefined
      const { x, z, heading: approach, walked } = c
      moveChild(c, desired, c.pace * dt, dt, cfg, world, occAt, undefined, !claim, wasHeld)
      if (followWall && !c.evadeWallTurn && c.walked > walked && c.heading !== approach) {
        const reach = world.childRadius * STEP_LOOKAHEAD_RADII
        if (world.blocked(x + Math.sin(approach) * reach, z + Math.cos(approach) * reach)) {
          c.evadeWallTurn = { approach, holding: false }
        }
      }
    }
    trackProgress(c, dt, cfg, world)
    // Whatever its legs did this frame, they did it while the round was on.
    c.walkedWhilePlaying += c.walked - walkedBefore
    // The BODY turns at a rate toward where it is going. The travel heading may
    // jump — a deflection round a hut corner is a real change of direction — but
    // a body that snapped to it spun about-face inside a single frame.
    // Through the beat's first half the body stays as it was caught.
    if (!(isChaser && s.pauseFor > cfg.caughtPauseSeconds / 2)) c.facing = turnToward(c.facing, c.heading, cfg.turnRate * dt)
    c.reserve = advanceReserve(c.reserve, c.pace, dt, cfg, c.drainScale, c.recoverScale)
    // The posture is a function of the PACE, not of the decision: it changes
    // continuously with the speed, so nothing snaps when a threshold is crossed.
    const top = cfg.sprintSpeed * (isChaser ? 1 : cfg.runnerBoost)
    const wantLean = cfg.leanAtSprint * Math.max(0, Math.min(1, (c.pace - floor) / Math.max(1e-6, top - floor)))
    c.lean += (wantLean - c.lean) * Math.min(1, dt * 4)
  }

  // ONE catch per step, evaluated after the movement, so two can never resolve
  // in the same frame. Only the CURRENT quarry is tested, which is worth a note
  // for whoever recalibrates next: with the switch margin (`targetSwitchMargin`)
  // well above the catch distance (`catchDistance`) a non-target child could in
  // principle sit inside the catch ring untagged. Measured over 8×600 s with
  // five children (at the calibration of the time) that never
  // once happened — evasion keeps the others out — but a much larger catch ring
  // or a much larger margin would reopen it.
  //
  // AND NO CATCH AT ALL WHILE THE TAG-BACK WINDOW RUNS (point 648). Protecting
  // only the child that just tagged left the ROLE free to run round a knot: in a
  // cluster of three, A tags B, B tags C and C tags A again, each catch clearing
  // the last one's protection — measured at the reported seed, the role changed
  // every two or three FRAMES, and since a new chaser turns away from the child
  // that just tagged it, all three stood trembling within 7 cm of one another for
  // seconds at a time. That is the user's "Kind zittert auf der Stelle herum" at
  // its worst. The window is the same one the child who just made the tag already had,
  // so the round keeps its calibration: it is simply the whole group's now, and
  // the role can change at most once in it.
  if (target) {
    const caught = s.immuneFor <= 0 && catchReached(chaser, target, cfg, world)
    if (caught) {
      const old = s.chaser
      s.chaser = s.target
      s.immune = old
      s.immuneFor = cfg.immunitySeconds
      s.chaserFor = 0
      s.target = -1
      s.gapTrend = 0
      s.lastGap = NaN
      s.tags++
      // Only the caught child stops; the catcher runs off at once, and it is
      // the catcher who cries out (work-order 1176).
      // Never longer than the tag-back window, whatever a debug edit sets: the
      // head start of the catcher-that-was is pause plus immunity, one timer.
      s.pauseFor = Math.max(0, Math.min(cfg.caughtPauseSeconds, cfg.immunitySeconds))
      s.turning = false
      if (s.cries.length < 4) s.cries.push(old)
      // The new chaser owes the child that just tagged it a turn away before it
      // resumes — the same hysteresis that keeps the animals' dodge and guard
      // states from flapping.
      const now = s.children[s.chaser]
      const gone = s.children[old]
      now.heading = headingToward(gone.x, gone.z, now.x, now.z, now.heading)
      now.sprinting = false
    }
  }

  assertPlaced(s, cfg, world)
}

// --- What the eye reads (work-order 1176) -----------------------------------
// The round above is pure logic; nothing in it was DRAWN, so a player could not
// tell which child was IT or when a catch happened. What follows decides the
// bodies: the catcher's forward arms and gaze, the reaching hand of the grab,
// the caught child's beat and the catcher's wordless cry. Still pure — the
// scene writes the result onto the figures (`PlaceLife.tsx`).

/** How a child's body reads in the tag round. */
type TagBody = 'chaser' | 'caught' | 'runner'

/** The chaser holds its arms forward; the freshly caught child stands out its
 *  beat in the caught slump; everyone else runs as before. */
export function tagBody(s: TagState, i: number): TagBody {
  if (!s.playing || i !== s.chaser) return 'runner'
  return s.pauseFor > 0 ? 'caught' : 'chaser'
}

/** Bearing (world, `atan2(dx, dz)`) from one child to another. */
function bearingTo(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.atan2(b.x - a.x, b.z - a.z)
}

/**
 * The chaser's trunk turn toward its quarry, within `gazeTurnMax` of its
 * facing, so the eye sees WHOM it is after before the hand goes up. Zero for
 * every other child, and for the chaser while it stands out its beat.
 */
export function chaserGaze(s: TagState, cfg: TagConfig): number {
  if (tagBody(s, s.chaser) !== 'chaser' || s.target < 0) return 0
  const c = s.children[s.chaser]
  const q = s.children[s.target]
  if (!c || !q) return 0
  const limit = Math.max(0, cfg.gazeTurnMax)
  return Math.max(-limit, Math.min(limit, angleTo(c.facing, bearingTo(c, q))))
}

/** True while the chaser is free to run and its quarry is inside the commit
 *  distance: the window the grab gesture is held in. */
export function grabDue(s: TagState, cfg: TagConfig): boolean {
  if (tagBody(s, s.chaser) !== 'chaser' || s.turning || s.target < 0) return false
  const c = s.children[s.chaser]
  const q = s.children[s.target]
  return !!c && !!q && dist(c, q) <= cfg.commitDistance
}

/** How high on the quarry the grab aims, in its own body heights: just above
 *  the hip, where the trunk is widest. Shape, not balance. */
const GRAB_HEIGHT = 0.46

/** How far outside the reaching shoulder the trunk turn puts the quarry, in
 *  shoulder half-separations, so the aim never crosses the chest and the arm
 *  choice (`grabAim`'s side, held via `prevSide`) cannot flicker between the
 *  two sides. */
const GRAB_SIDE_OFFSET = 1.5

/** A figure as the grab sees it: where it stands and which way its body faces. */
interface GrabFigure {
  x: number
  z: number
  facing: number
}

/** The grab this frame: the reaching arm, the trunk turn and the arm's aim in
 *  the turned trunk's frame (what `startGesture('touch', …)` takes). */
export interface GrabAim {
  side: ArmSide
  turn: number
  bearing: number
  elevation: number
  /** The straight-arm share at which the hand meets the quarry's surface
   *  (a `level` aim only; else 1): the glTF body's `reach`. */
  reach: number
}

/** A grab aimed LEVEL (natural-villager-motion step 15): at the height of the
 *  reaching shoulder itself, `elevation` (rad) off the horizontal, the reach
 *  measured to the quarry's surface and capped at `reachMax`. */
export interface LevelGrab {
  elevation: number
  /** The least of the straight arm the hand is held out at. */
  reachMin: number
  reachMax: number
}

/** A point of the figure's own frame (unscaled body heights) carried into the
 *  trunk's frame: the inverse of the trunk group's `rotation.set(lean, turn, 0)`
 *  (three.js 'XYZ', so the matrix is Rx(lean)·Ry(turn)) about the hip pivot. */
function intoTrunk(p: [number, number, number], lean: number, turn: number): [number, number, number] {
  const y0 = p[1] - FIGURE_LIMBS.hipY
  // Rx(-lean)
  const cl = Math.cos(lean)
  const sl = Math.sin(lean)
  const y1 = y0 * cl + p[2] * sl
  const z1 = -y0 * sl + p[2] * cl
  // Ry(-turn)
  const ct = Math.cos(turn)
  const st = Math.sin(turn)
  return [p[0] * ct - z1 * st, y1, p[0] * st + z1 * ct]
}

/** A point of the trunk's frame back into the figure's own frame. */
function outOfTrunk(p: [number, number, number], lean: number, turn: number): [number, number, number] {
  const ct = Math.cos(turn)
  const st = Math.sin(turn)
  const x1 = p[0] * ct + p[2] * st
  const z1 = -p[0] * st + p[2] * ct
  const cl = Math.cos(lean)
  const sl = Math.sin(lean)
  return [x1, p[1] * cl - z1 * sl + FIGURE_LIMBS.hipY, p[1] * sl + z1 * cl]
}

/** A world point into a figure's own frame, in its body heights. */
function intoFigure(f: GrabFigure, scale: number, x: number, y: number, z: number): [number, number, number] {
  const dx = x - f.x
  const dz = z - f.z
  const c = Math.cos(f.facing)
  const s = Math.sin(f.facing)
  // Ry(-facing): the figure's local +Z is the world direction (sin f, cos f).
  return [(dx * c - dz * s) / scale, y / scale, (dx * s + dz * c) / scale]
}

/** The shoulder pivot of one side, in the trunk's frame. */
function shoulderIn(side: ArmSide): [number, number, number] {
  return [
    (side === 'left' ? 1 : -1) * FIGURE_LIMBS.shoulderX,
    FIGURE_LIMBS.shoulderY - FIGURE_LIMBS.hipY,
    0,
  ]
}

/**
 * Aim the chaser's reaching hand at the quarry: at its central axis at
 * `GRAB_HEIGHT` of its body (no surface offset), solved through the SAME
 * pivot chain the figure draws (hip-pivoted trunk with its lean and turn, then
 * the shoulder), so the hand the player sees is the hand this aims. The arm
 * points straight at the target point, which puts the hand as close to it as an
 * arm of that length can — on it once the quarry is within reach, and INTO the
 * body a little on the frame the gap closes past it. With `level` the aim is
 * taken at the reaching shoulder's own height and tilted by `level.elevation`,
 * and the reach is the distance to the quarry's surface, floored at 0.5 and
 * capped at `level.reachMax`.
 *
 * `prevSide` is the arm already reaching: it is kept while it can still aim
 * without crossing the chest.
 */
export function grabAim(
  chaser: GrabFigure,
  quarry: { x: number; z: number },
  lean: number,
  scale: number,
  gazeTurnMax: number,
  prevSide: ArmSide | null = null,
  level: LevelGrab | null = null,
): GrabAim {
  const toQuarry = angleTo(chaser.facing, bearingTo(chaser, quarry))
  const flat = Math.max(1e-6, Math.hypot(quarry.x - chaser.x, quarry.z - chaser.z))
  const side: ArmSide = prevSide ?? (toQuarry >= 0 ? 'left' : 'right')
  const limit = Math.max(0, gazeTurnMax)
  const aimFrom = (arm: ArmSide): GrabAim => {
    const sign = arm === 'left' ? 1 : -1
    const offset = Math.asin(Math.min(1, (GRAB_SIDE_OFFSET * FIGURE_LIMBS.shoulderX * scale) / flat))
    const turn = Math.max(-limit, Math.min(limit, toQuarry - sign * offset))
    const sh = shoulderIn(arm)
    // level: at the reaching shoulder's own height in the figure's frame
    const height = level ? outOfTrunk(sh, lean, turn)[1] : GRAB_HEIGHT
    const target = intoFigure(chaser, scale, quarry.x, height * scale, quarry.z)
    const t = intoTrunk(target, lean, turn)
    const w = [t[0] - sh[0], t[1] - sh[1], t[2] - sh[2]]
    let reach = 1
    if (level) {
      // to the quarry's surface at that height, the hand's own radius off it
      const surface = trunkRadiusAt(height * scale, scale) / scale + FIGURE_LIMBS.handRadius
      reach = Math.min(level.reachMax, Math.max(level.reachMin, (Math.hypot(w[0], w[1], w[2]) - surface) / FIGURE_LIMBS.armLength))
    }
    return {
      side: arm,
      turn,
      bearing: Math.atan2(w[0], w[2]),
      elevation: Math.atan2(w[1], Math.hypot(w[0], w[2]) || 1e-6) + (level?.elevation ?? 0),
      reach,
    }
  }
  const fits = (a: GrabAim) => (a.side === 'left' ? Math.sin(a.bearing) >= 0 : Math.sin(a.bearing) < 0)
  const first = aimFrom(side)
  if (fits(first)) return first
  const other = aimFrom(side === 'left' ? 'right' : 'left')
  if (fits(other)) return other
  // Neither arm can reach it without crossing the chest (the gaze limit is
  // spent): keep the arm, aimed as far inward as its own side allows.
  return { ...first, bearing: (side === 'left' ? 1 : -1) * 1e-3 }
}

/**
 * Where the drawn hand of `side` stands in the world for a pose — the figure's
 * own chain, for the tests. `lift` is the body's height
 * above the ground it stands on; `reach` the share of the straight arm the
 * hand stands out at (a glTF body's `reach`).
 */
export function grabHandWorld(
  f: GrabFigure,
  arm: ArmPose,
  side: ArmSide,
  lean: number,
  turn: number,
  scale: number,
  lift = 0,
  reach = 1,
): [number, number, number] {
  const d = armDirection(arm)
  const sh = shoulderIn(side)
  const len = FIGURE_LIMBS.armLength * reach
  const hand = outOfTrunk(
    [sh[0] + d[0] * len, sh[1] + d[1] * len, sh[2] + d[2] * len],
    lean,
    turn,
  )
  const c = Math.cos(f.facing)
  const s = Math.sin(f.facing)
  // Ry(facing), then the figure's scale and place.
  return [
    f.x + scale * (hand[0] * c + hand[2] * s),
    lift + scale * hand[1],
    f.z + scale * (-hand[0] * s + hand[2] * c),
  ]
}

/** The drawn trunk's radius at a height above the feet, for a figure WITH legs:
 *  the tunic cone from the hip to the crown (see `Figure` in `PlaceLife.tsx`). */
function trunkRadiusAt(height: number, scale: number): number {
  const L = FIGURE_LIMBS
  const trunkH = 1 - L.hipY
  const base = L.bodyRadius * trunkH
  const y = height / scale - L.hipY
  if (y < 0 || y > trunkH) return 0
  return scale * base * (1 - y / trunkH)
}

/** How far a hand's surface stands off a child's drawn body: negative when it
 *  rests on or in it. Judged horizontally at the hand's own height. */
export function handGapToBody(
  hand: [number, number, number],
  body: { x: number; z: number },
  scale: number,
  groundY = 0,
): number {
  const axis = Math.hypot(hand[0] - body.x, hand[2] - body.z)
  return axis - trunkRadiusAt(hand[1] - groundY, scale) - FIGURE_LIMBS.handRadius * scale
}

/**
 * The grab gesture steered for one frame: begun at its pose (the touch kind
 * has no fade-in), re-aimed and kept alive while `aim` is given, and let go the
 * moment it is not — the fade-out starts THIS frame, so a near miss reads as a
 * miss. With an aim, a gesture of any other kind is replaced by the grab;
 * without one it is left alone.
 */
export function steerGrab(g: GestureState, aim: { bearing: number; elevation: number } | null): GestureState {
  if (aim) {
    if (g.kind !== 'touch') return startGesture('touch', { bearing: aim.bearing, elevation: aim.elevation, duration: GRAB_HOLD_AHEAD })
    return {
      ...g,
      bearing: aim.bearing,
      elevation: aim.elevation,
      duration: Math.max(g.duration, g.t + GRAB_HOLD_AHEAD),
    }
  }
  if (g.kind !== 'touch') return g
  return { ...g, duration: Math.min(g.duration, g.t + gestureBlendOf('touch')) }
}

/** Seconds a held grab is kept ahead of its own clock: renewed every frame
 *  while it is due, so it only runs out if nobody steers it any more. */
const GRAB_HOLD_AHEAD = 1

/**
 * A CAUGHT CHILD'S SLUMP (work-order 1239), shared by the tag round's beat and
 * the bank round's caught children. It stands at full height with the trunk
 * leaned forward and both arms hanging plumb in the world: the arm pitch is the
 * negative of the lean, so the trunk's tilt and the shoulder's cancel and the
 * hands hang straight down in front of the leaning body. The roll is smaller
 * than the rest pose's, so the arms hang close to the body.
 *
 * It replaced a squat (y-squash 0.66, 0.85 rad fold, arms crossed) that read
 * as falling over or as a bow. The head is not posed on its own: it is a sphere
 * without a neck, so "head hanging" is carried by the trunk lean alone.
 */
export function caughtSlumpPose(cfg: Pick<TagConfig, 'caughtSlumpLean' | 'caughtSlumpArmRoll'>): FigurePose {
  const lean = cfg.caughtSlumpLean
  const roll = cfg.caughtSlumpArmRoll
  return {
    left: { pitch: -lean, yaw: 0, roll },
    right: { pitch: -lean, yaw: 0, roll: -roll },
    lean,
    turn: 0,
  }
}

/**
 * The pose a bank-round child is drawn with: a caught one stands in the caught
 * slump; any other shows its gesture on top of the run's lean. The glTF body's
 * own (`body`, natural-villager-motion step 16) eases into and out of its
 * slump by `slump` (0 … 1, `easeWeight`); the primitive switches as before.
 */
export function bankFigurePose(
  slumped: boolean,
  shown: FigurePose,
  runLean: number,
  cfg: Pick<TagConfig, 'caughtSlumpLean' | 'caughtSlumpArmRoll'>,
  slump = slumped ? 1 : 0,
  slumpCfg: CaughtSlumpConfig = VILLAGER_POSE.caughtSlump,
): FigurePose {
  const free: FigurePose = { left: shown.left, right: shown.right, lean: runLean + shown.lean, turn: shown.turn }
  // the tap's touch keeps naming its arm (FigurePose.arrive)
  if (shown.arrive) free.arrive = shown.arrive
  if (shown.body) free.body = { ...shown.body, lean: runLean + shown.body.lean }
  const pose = slumped ? caughtSlumpPose(cfg) : free
  if (slump <= 0) return pose
  const body = mixIntoCaught(free.body ?? free, caughtBodyPose(slumpCfg), smooth01(slump))
  // A child easing out of its slump still taps on the word frame.
  if (!slumped && free.arrive && body !== free) body.arrive = free.arrive
  return { ...pose, body }
}

// ---- the glTF body's tag poses (natural-villager-motion steps 15 and 16) -----
//
// The primitive figure keeps the poses above (the low preset untouched); the
// skinned body draws `body`: a chaser that runs with the run's own small lean
// and its free arm swinging, looks at its quarry with head and neck (the chest
// a quarter), readies one arm, bent, as the quarry comes near and reaches it
// out level at shoulder height with the clavicle forward; and a caught child
// that brakes and settles into a quiet planted hold — the trunk a little
// forward over the spine alone, the shoulders forward and down, the head bowed
// to the ground ahead, the arms hanging by the clip.

/** Per child, the glTF body's eased weights. */
export interface TagBodyWeights {
  /** 0 … 1 into the caught slump. */
  slump: number
  /** 0 … 1 into the chaser's prepared arm. */
  prepare: number
  /** 0 … 1 from the prepared arm into the reach: the glTF body's own blend
   *  (the primitive's grab begins at its pose; the bank tap keeps that rule). */
  reach: number
  /** The side the prepared or reaching arm is on, held while it is up. */
  side: ArmSide | null
  /** 1 … 0 out of an arm handover: the reach changed sides (`handOverArm`)
   *  and the body drawn the frame before (`handFrom`) blends into the new. */
  handover: number
  handFrom: FigurePose | null
  /** The quarry's bearing UNWRAPPED across frames (`holdBearing`), for the
   *  readied arm's blend only; null until the first frame. */
  heldBearing: number | null
}
export const newTagBodyWeights = (): TagBodyWeights => ({ slump: 0, prepare: 0, reach: 0, side: null, handover: 0, handFrom: null, heldBearing: null })

/**
 * Carry the quarry's bearing on from the frame before without its ±π wrap.
 * A part-readied arm blends from the clip's yaw toward a target that turns
 * with the bearing; as the quarry passes behind, the wrapped bearing jumps by
 * 2π and the blend by `prepare`·2π, which no pure function of the wrapped
 * bearing can avoid. The unwrapped one keeps it continuous. It re-centres on
 * the wrapped bearing whenever a whole turn is invisible in the drawn arm:
 * not readied (the clip has the arm) or fully readied with no reach out.
 */
export function holdBearing(w: TagBodyWeights, bearing: number): void {
  const invisible = w.prepare <= 0 || (w.prepare >= 1 && w.reach <= 0)
  w.heldBearing = invisible || w.heldBearing === null ? bearing : w.heldBearing + angleTo(w.heldBearing, bearing)
}

/**
 * Take the reaching arm's side from a fresh grab aim. When the reach passes to
 * the other arm (the quarry crossed past the gaze limit), the body drawn the
 * frame before is kept, to blend out of over `prepareSeconds` (eased by
 * `easeHandover`), so neither arm snaps.
 */
export function handOverArm(w: TagBodyWeights, side: ArmSide, last: FigurePose | null | undefined): void {
  if (w.side && side !== w.side && last) {
    w.handFrom = last
    w.handover = 1
  }
  w.side = side
}

/** Ease an arm handover out (`handOverArm`). */
export function easeHandover(w: TagBodyWeights, dt: number, c: ChaserBodyConfig = VILLAGER_POSE.tagChaser): void {
  w.handover = easeWeight(w.handover, false, c.prepareSeconds, dt)
  if (w.handover <= 0) w.handFrom = null
}

/** Ease a 0 … 1 weight toward `on` (1) or off (0) over `seconds`. */
export function easeWeight(w: number, on: boolean, seconds: number, dt: number): number {
  const step = Math.max(0, dt) / Math.max(1e-6, seconds)
  return on ? Math.min(1, w + step) : Math.max(0, w - step)
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** Smoothstep: a weight eased in and out at both ends, never a kink. */
const smooth01 = (v: number) => {
  const w = clamp01(v)
  return w * w * (3 - 2 * w)
}
const lerp = (a: number, b: number, w: number) => a + (b - a) * w
const lerpArm = (a: ArmPose, b: ArmPose, w: number): ArmPose => ({
  pitch: lerp(a.pitch, b.pitch, w),
  yaw: lerp(a.yaw, b.yaw, w),
  roll: lerp(a.roll, b.roll, w),
})

/**
 * Two poses blended by `w` (0: `a` exactly, 1: `b` exactly), the optional parts
 * included: an absent clavicle or stance is at 0, a reach absent on one side 1, an absent lunge 0
 * (blended as a share), an absent gaze the horizon along the pose's own turn.
 */
export function mixPose(a: FigurePose, b: FigurePose, w: number): FigurePose {
  if (w <= 0) return a
  if (w >= 1) return b
  const sh = (p: FigurePose, s: 'left' | 'right') => p.shoulders?.[s] ?? { protraction: 0, elevation: 0 }
  const re = (p: FigurePose, s: 'left' | 'right') => p.reach?.[s] ?? 1
  const gz = (p: FigurePose) => p.gaze ?? { yaw: p.turn, pitch: 0, turn: 0 }
  const lu = (p: FigurePose) => Number(p.reach?.lunge ?? 0)
  const out: FigurePose = {
    left: lerpArm(a.left, b.left, w),
    right: lerpArm(a.right, b.right, w),
    lean: lerp(a.lean, b.lean, w),
    turn: lerp(a.turn, b.turn, w),
  }
  if (a.shoulders || b.shoulders) {
    const one = (s: 'left' | 'right') => ({
      protraction: lerp(sh(a, s).protraction, sh(b, s).protraction, w),
      elevation: lerp(sh(a, s).elevation, sh(b, s).elevation, w),
    })
    out.shoulders = { left: one('left'), right: one('right') }
  }
  if (a.stance || b.stance) {
    out.stance = { shift: lerp(a.stance?.shift ?? 0, b.stance?.shift ?? 0, w), tilt: lerp(a.stance?.tilt ?? 0, b.stance?.tilt ?? 0, w) }
  }
  if (a.reach || b.reach) {
    // a side neither pose names stays absent (the primitive's own hand)
    const one = (s: 'left' | 'right') => (a.reach?.[s] === undefined && b.reach?.[s] === undefined ? undefined : lerp(re(a, s), re(b, s), w))
    // the lunge's lean-in eased as a share, never switched off mid-blend
    const lunge = lerp(lu(a), lu(b), w)
    out.reach = { left: one('left'), right: one('right'), ...(lunge > 0 ? { lunge } : {}) }
  }
  if (a.gaze || b.gaze) {
    const ga = gz(a)
    const gb = gz(b)
    out.gaze = { yaw: lerp(ga.yaw, gb.yaw, w), pitch: lerp(ga.pitch, gb.pitch, w), turn: lerp(ga.turn, gb.turn, w) }
  }
  return out
}

/**
 * The caught child's settled hold on the glTF body (step 16): the trunk
 * leaned `trunk` over spine/spine1/chest only (the lean never reaches the
 * hips), both clavicles forward and dropped, the head bowed by the gaze, the
 * arms at rest so the clip hangs them (the clavicles carry them a little
 * forward), the weight on the left leg and the other knee softened. No lift
 * and no squash: the feet stay where they stand.
 */
export function caughtBodyPose(c: CaughtSlumpConfig = VILLAGER_POSE.caughtSlump): FigurePose {
  const shoulder = () => ({ protraction: c.shoulderForward, elevation: -c.shoulderDrop })
  return {
    left: { ...REST_POSE.left },
    right: { ...REST_POSE.right },
    lean: c.trunk,
    turn: 0,
    stance: { shift: c.weightShift, tilt: c.pelvisTilt },
    shoulders: { left: shoulder(), right: shoulder() },
    gaze: { yaw: 0, pitch: -c.headBow, turn: 0 },
  }
}

/** Seconds the chaser's readied arm eases in and out over: `prepareSeconds`,
 *  but never faster than a glTF body's clip hands an arm over
 *  (`VILLAGER_GLTF.transitionSeconds`), so the arm is fully readied — the
 *  clip's swing gone from it — once the weight reaches 1. */
export function readySeconds(c: ChaserBodyConfig = VILLAGER_POSE.tagChaser): number {
  return Math.max(c.prepareSeconds, VILLAGER_GLTF.transitionSeconds)
}

/** True while the chaser is free to run and its quarry is inside the prepare
 *  distance — wider than the commit distance, so the readied arm is only
 *  drawn and never gates or delays the grab (`grabDue` is unchanged). */
export function prepareDue(s: TagState, cfg: TagConfig, chaser: ChaserBodyConfig = VILLAGER_POSE.tagChaser): boolean {
  if (tagBody(s, s.chaser) !== 'chaser' || s.turning || s.target < 0) return false
  const c = s.children[s.chaser]
  const q = s.children[s.target]
  return !!c && !!q && dist(c, q) <= Math.max(chaser.prepareDistance, cfg.commitDistance)
}

/** The bearing of the chaser's quarry off its facing (rad, unclamped: the
 *  head's own limit clamps it), or 0 for every other child and in the beat. */
export function quarryBearing(s: TagState, i: number): number {
  if (i !== s.chaser || tagBody(s, i) !== 'chaser' || s.target < 0) return 0
  const c = s.children[i]
  const q = s.children[s.target]
  return c && q ? angleTo(c.facing, bearingTo(c, q)) : 0
}

/** What the glTF body's tag pose is built from, besides the primitive's. */
export interface TagBodyInput {
  weights: TagBodyWeights
  /** The level grab (`grabAim` with a `LevelGrab`), while a grab is out. */
  aim: GrabAim | null
  /** The quarry's bearing off the facing (`quarryBearing`). */
  bearing: number
}

/**
 * The reaching child on the glTF body (step 15): the run's own lean capped
 * at `chaser.leanMax` (no touch lean), the gaze on the quarry with the chest
 * taking only its share, the free arm left to the clip's swing, and the one
 * arm blended from its swing into the bent preparation by `prepare` and out
 * into the level reach by the grab's envelope `grab`.
 */
export function reachBodyPose(
  shown: FigurePose,
  grab: number,
  aim: GrabAim | null,
  side: ArmSide,
  runLean: number,
  bearing: number,
  prepare: number,
  c: ChaserBodyConfig = VILLAGER_POSE.tagChaser,
  held: number = bearing,
): FigurePose {
  const p = smooth01(prepare)
  const g = aim ? clamp01(grab) : 0
  const sign = side === 'left' ? 1 : -1
  const other: ArmSide = side === 'left' ? 'right' : 'left'
  const restOf = (s: ArmSide) => (s === 'left' ? REST_POSE.left : REST_POSE.right)
  // The pivots' trunk turns by the whole pose turn, the gaze's included, while
  // the glTF trunk takes only the chest's share of a gaze: the readied arm
  // takes that turn back out, so it is held ahead of the drawn body and never
  // swept round with the head as the quarry's bearing changes.
  const turn = (aim?.turn ?? 0) * g + bearing * (1 - g)
  // the reaching side starts from rest (the clip's swing), not from the
  // primitive's grab, which is aimed for another chain. The held yaw is left
  // UNWRAPPED, and taken from the bearing unwrapped across frames (`held`,
  // `holdBearing`): a wrapped target flips by 2π as the quarry passes behind,
  // and the partial blend from the clip's yaw would snap the arm across the
  // body. Against the drawn `turn` it differs only by whole turns once readied.
  const armTurn = (aim?.turn ?? 0) * g + held * (1 - g)
  const ready = lerpArm(restOf(side), armAim(sign * c.prepareOut - armTurn, c.prepareElevation), p)
  const arm = aim ? lerpArm(ready, armAim(aim.bearing, aim.elevation), g) : ready
  const reach = lerp(lerp(1, c.prepareReach, p), aim?.reach ?? 1, g)
  const protraction = lerp(c.prepareProtraction * p, c.reachProtraction, g)
  // the other arm: the clip's swing while a grab is out (the primitive's grab
  // may be on that side), else whatever the gesture gives it
  const own = aim ? restOf(other) : shown[other]
  const pose: FigurePose = {
    left: side === 'left' ? arm : { ...own },
    right: side === 'right' ? arm : { ...own },
    lean: Math.min(Math.max(0, runLean), c.leanMax),
    turn,
    shoulders: {
      left: { protraction: side === 'left' ? protraction : 0, elevation: 0 },
      right: { protraction: side === 'right' ? protraction : 0, elevation: 0 },
    },
    gaze: { yaw: bearing, pitch: 0, turn: bearing * (1 - g) },
  }
  // A named reach takes the arm from the clip (a skinned figure's contact):
  // from the first readied frame on, so the clip lets go of it while the arm
  // comes up rather than after; an arm left to the swing names none.
  // The lunge only once the reach is fully out and the quarry inside it.
  if (p > 0 || g > 0) pose.reach = { [side]: reach, lunge: !!aim && g >= 1 && aim.reach < c.reachMax }
  return pose
}

/**
 * The arms, lean and turn a tag child is drawn with. The runners keep exactly
 * what they had (the gesture's arms, the run's lean). The CHASER's arms rest
 * forward instead of at its sides — a grabbing posture, blended under whatever
 * gesture is playing so the grab grows out of it and fades back into it. The
 * caught child stands its beat in the caught slump (`caughtSlumpPose`). A
 * reaching hand leans the body by the touch's own lean, not on top of the
 * run's — the stronger of the two.
 */
export function tagFigurePose(
  body: TagBody,
  shown: FigurePose,
  envelope: number,
  runLean: number,
  turn: number,
  cfg: Pick<TagConfig, 'caughtSlumpLean' | 'caughtSlumpArmRoll'>,
  drawn: TagBodyInput | null = null,
): FigurePose {
  const pose = primitiveTagPose(body, shown, envelope, runLean, turn, cfg)
  if (!drawn) return pose
  // THE glTF BODY'S OWN (steps 15/16): a reaching child (the chaser, or the
  // catcher on its catch frame) through `reachBodyPose`, eased into and out of
  // the caught hold by the slump weight. The freshly caught child blends from
  // the runner it was a frame ago, its run lean uncapped, never from a reach.
  const w = drawn.weights
  const reaching = body === 'chaser' || !!drawn.aim || w.prepare > 0
  const side: ArmSide = drawn.aim?.side ?? w.side ?? (drawn.bearing >= 0 ? 'left' : 'right')
  const grab = Math.min(envelope, smooth01(w.reach))
  let under = reaching
    ? reachBodyPose(shown, grab, drawn.aim, side, runLean, drawn.bearing, w.prepare, VILLAGER_POSE.tagChaser, w.heldBearing ?? drawn.bearing)
    : runnerBody(shown, runLean, turn)
  // the reach handed to the other arm: out of the body drawn before the switch
  if (reaching && w.handFrom && w.handover > 0) under = mixPose(w.handFrom, under, smooth01(1 - w.handover))
  if (!reaching && w.slump <= 0) return shown.body ? { ...pose, body: under } : pose
  return { ...pose, body: mixIntoCaught(under, caughtBodyPose(), smooth01(w.slump)) }
}

/** A runner's skinned body: its gesture's own (a point) or its arms, on the run. */
function runnerBody(shown: FigurePose, runLean: number, turn: number): FigurePose {
  const from = shown.body ?? { left: shown.left, right: shown.right, lean: shown.lean, turn }
  return { ...from, lean: Math.max(runLean, from.lean), turn }
}

/** Blend a body into the caught hold; a point it carries fades out with it. */
function mixIntoCaught(from: FigurePose, caught: FigurePose, share: number): FigurePose {
  const body = mixPose(from, caught, share)
  const point = from.point
  if (point && share < 1) {
    const weight = point.weight * (1 - share)
    body.point = { ...point, weight, targetGazeShare: (point.targetGazeShare ?? 1) * (1 - share) }
    body.pointHand = point.side === 'left' ? { left: weight, right: 0 } : { left: 0, right: weight }
  }
  return body
}

/** The primitive figure's tag pose (unchanged by natural-villager-motion). */
function primitiveTagPose(
  body: TagBody,
  shown: FigurePose,
  envelope: number,
  runLean: number,
  turn: number,
  cfg: Pick<TagConfig, 'caughtSlumpLean' | 'caughtSlumpArmRoll'>,
): FigurePose {
  if (body === 'caught') return { ...caughtSlumpPose(cfg), turn }
  const lean = Math.max(runLean, shown.lean)
  if (body !== 'chaser') return { left: shown.left, right: shown.right, lean, turn }
  const keep = 1 - Math.max(0, Math.min(1, envelope))
  const under = (arm: ArmPose, rest: ArmPose, forward: ArmPose): ArmPose => ({
    pitch: arm.pitch + (forward.pitch - rest.pitch) * keep,
    yaw: arm.yaw + (forward.yaw - rest.yaw) * keep,
    roll: arm.roll + (forward.roll - rest.roll) * keep,
  })
  return {
    left: under(shown.left, REST_POSE.left, CHASER_ARMS.left),
    right: under(shown.right, REST_POSE.right, CHASER_ARMS.right),
    lean,
    turn,
  }
}

/**
 * The primitive catcher's arms (the glTF body's chaser swings its free arm
 * and readies one, `reachBodyPose`): both held out in front, hands at chest height and turned
 * a little inward toward each other. The figure's arm is one straight limb, so
 * "elbows bent" is carried by the inward turn rather than a joint. Shape, not
 * balance: it is a posture, and `figures.test.ts` style clearance holds because
 * both arms stand well off the cone.
 */
export const CHASER_ARMS: Readonly<{ left: ArmPose; right: ArmPose }> = Object.freeze({
  left: armAim(-0.2, -0.18),
  right: armAim(0.2, -0.18),
})

/**
 * The wordless cries due this frame (work-order 1176): each catch owes one to
 * the child that MADE it. A cry that would fall while an exchange holds the
 * floor within earshot of it is DROPPED, not deferred — a cry is not a message.
 * Drains the queue either way.
 */
export function takeCries(s: TagState, floorHeld: (child: TagChild) => boolean): number[] {
  const due = s.cries.filter((i) => {
    const c = s.children[i]
    return !!c && !floorHeld(c)
  })
  s.cries.length = 0
  return due
}

/**
 * The armed invariants (point 207(i)). Tests only look where they look; this
 * channel turns every session — including the user's own play — into a detector
 * for the rare states that hide between several continuous quantities and a role
 * that moves between figures. A violation reports itself with the state that
 * produced it, so a bug report names the situation instead of a feeling.
 *
 * This half judges the ROUND as the step RECEIVED it — exactly one chaser while
 * playing, a tenure inside the cap, reserves in bounds, nobody pinned past its
 * window — because a step that repairs a broken state and only then asserts
 * would report nothing at all.
 */
function assertRoundSound(s: TagState, dt: number, cfg: TagConfig): void {
  const n = s.children.length
  devAssert(
    !s.playing || (s.chaser >= 0 && s.chaser < n && n >= 2),
    'tag-one-chaser',
    () => `playing with chaser ${s.chaser} of ${n}`,
  )
  devAssert(
    !s.playing || s.chaserFor <= cfg.resolveCapSeconds + dt + 1e-6,
    'tag-resolve-cap',
    () => `one chaser has held the role ${s.chaserFor.toFixed(1)}s of ${cfg.resolveCapSeconds}s`,
  )
  for (let i = 0; i < n; i++) {
    const c = s.children[i]
    devAssert(
      c.reserve >= 0 && c.reserve <= 1,
      'tag-reserve',
      () => `child ${i} reserve ${c.reserve}`,
    )
    devAssert(
      !s.playing || c.pinned <= cfg.unstuckSeconds + dt + 1e-6,
      'tag-pinned',
      () => `child ${i} has not moved for ${c.pinned.toFixed(1)}s`,
    )
  }
}

/** Where the step LEFT them: no child inside a collider, outside the walkable
 *  rim or standing below the floor while a chase runs — the one exception being
 *  a child that was TOLD to stand (`held`), which is obeying rather than stuck. */
function assertPlaced(s: TagState, cfg: TagConfig, world: TagWorld): void {
  const floor = floorPace(cfg)
  for (let i = 0; i < s.children.length; i++) {
    const c = s.children[i]
    devAssert(
      !world.blocked(c.x, c.z),
      'tag-inside',
      () => `child ${i} stands at ${c.x.toFixed(2)},${c.z.toFixed(2)} (r ${Math.hypot(c.x, c.z).toFixed(2)} of ${world.radius})`,
    )
    devAssert(
      !s.playing || c.held || c.pace >= floor - 1e-6,
      'tag-floor',
      () => `child ${i} commanded ${c.pace.toFixed(2)} below the floor ${floor.toFixed(2)}`,
    )
  }
}
