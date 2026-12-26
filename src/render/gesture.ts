// Villager gestures (point 479): the pose half of what an inhabitant does while
// it speaks. A cone with a sphere head cannot show WHAT it is talking about, and
// the pointing gesture is the anchor the direction words hang on — so the
// figure gains arms, and this module is the state machine that moves them.
//
// Everything here is PURE: no THREE object, no clock, no React. The scene owns
// one `GestureState` per figure and advances it with the frame delta; the pose
// it reads back is a set of Euler angles for the two shoulder pivots plus the
// trunk's lean and turn. That split
// is what lets the whole behaviour be pinned in the fast Vitest layer, and it is
// what lets the speaking layer drive a gesture without knowing any geometry:
// `startGesture` takes a kind and an aim, nothing else.
//
// A gesture NEVER explains itself (point 479.3). This module therefore carries
// no labels, no text and no concept vocabulary — only bodies. What a beckon
// means is decided by what happens next in the world, not here.

import { FIGURE_LIMBS } from './figures'
import { VILLAGER_POSE } from '../config/balance'

/**
 * The five gestures that read at conversational distance.
 * - `beckon`  — come here: the arm scoops toward the speaker, repeatedly.
 * - `point`   — at a visible spot or person: the arm holds a straight aim.
 * - `refuse`  — no: both arms out, palms forward, the trunk shaking.
 * - `indicate`— that way: the arm sweeps out from the body onto a bearing.
 * - `touch`   — ON this: the figure leans in and lays its hand on the thing it
 *               is naming, and holds it there. Unlike the other four it is not
 *               a motion the eye reads on its own — it is read by CONTACT, so
 *               its caller owes it an aim solved against the drawn surface and
 *               a stand close enough for the hand to arrive (work-order 1065).
 */
export type GestureKind = 'beckon' | 'point' | 'refuse' | 'indicate' | 'touch'

/** Every kind, in a stable order (tests). */
export const GESTURE_KINDS: readonly GestureKind[] = ['beckon', 'point', 'refuse', 'indicate', 'touch']

/**
 * How long each gesture runs, in seconds — and for a kind in
 * `GESTURE_NO_FADE_IN`, how long it HOLDS: that kind's fade-out is added beyond
 * this, so `startGesture(kind).duration` is the longer of the two numbers and is
 * the one every bound is stated against. Bounded by construction either way: a
 * gesture is an event, never a state a figure can get stuck in, so
 * `advanceGesture` returns the figure to rest the moment its own duration is
 * spent.
 * Calibratable starting values (CLAUDE.md §2): long enough to read from across a
 * village square, short enough that a figure gesturing twice reads as twice.
 */
export const GESTURE_DURATIONS: Record<GestureKind, number> = {
  beckon: 2.4,
  point: 2.0,
  refuse: 1.6,
  indicate: 2.6,
  // A touch normally runs for as long as the act it belongs to and is given its
  // own duration by the caller; this is what it lasts when nobody says.
  touch: 1.8,
}

/**
 * Seconds the pose takes to grow out of rest and to settle back into it. The
 * envelope is what makes point 479's "the pose returns to rest" true
 * CONTINUOUSLY rather than by a snap on the last frame: a gesture starts at rest
 * (a GESTURE_NO_FADE_IN kind excepted) and ends at rest, so a gesture that runs
 * its course never jerks. Starting a new gesture replaces the running one
 * outright.
 */
export const GESTURE_BLEND = 0.3

/**
 * Kinds with a blend of their own, in seconds. A hand laid on a stone arrives
 * and stays: given the common 0.3 s at each end, a 1.5 s touch would be off the
 * surface for four tenths of its own length (work-order 1065). The touch fades
 * OUT over its 0.12 s; its fade-in is dropped entirely (GESTURE_NO_FADE_IN).
 */
const GESTURE_BLENDS: Partial<Record<GestureKind, number>> = { touch: 0.12 }

/**
 * Kinds that begin AT the pose instead of growing into it — the fade-out is
 * unchanged, only the fade-IN is dropped.
 *
 * A shortened fade-in is not the same as none. Measured 08.09.2026 in the
 * browser: with the touch's 0.12 s ramp the worst reading of the drawn hand
 * during the tap's own hold stood 29-59 cm off the stone, and the run recorded
 * WHEN — 8.95 s into a 9.00 s remainder, i.e. fifty milliseconds after the word
 * opened, while the arm was still swinging in. The word and the gesture are one
 * utterance and are issued in the same frame, so a hand that grows into its pose
 * is by construction NOT on the stone when the word falls — which is the whole
 * claim the tap exists to make (design.md §13.4). The child has also already
 * STOPPED at a distance that only makes sense with the arm extended: `touchStand`
 * solves its stand through the same leaning reach the renderer draws, so the
 * outstretched arm is what its arrival was measured against, not an extra motion
 * afterwards.
 */
export const GESTURE_NO_FADE_IN: readonly GestureKind[] = ['touch']

/** How long this kind takes to grow out of rest and settle back into it. */
export function gestureBlendOf(kind: GestureKind): number {
  return GESTURE_BLENDS[kind] ?? GESTURE_BLEND
}

/**
 * How far the figure LEANS INTO a touch (rad). The reach is solved through it —
 * `handAt` is given this same lean — so the stand distance the caller computes
 * and the pose the renderer draws describe one arm, not two.
 */
export const TOUCH_LEAN = 0.5

/** One shoulder pivot's Euler angles, applied in `YXZ` order (see `armDirection`). */
export interface ArmPose {
  /** About local X. Negative raises the arm FORWARD (the figure's +Z). */
  pitch: number
  /** About local Y — the bearing the raised arm swings onto. */
  yaw: number
  /** About local Z. Positive swings the arm toward local +X (outward on the left). */
  roll: number
}

/** The whole figure's gesture pose: two arms plus the trunk that carries them. */
export interface FigurePose {
  /** The figure's LEFT arm — local +X, because forward is +Z and up is +Y. */
  left: ArmPose
  /** The figure's RIGHT arm — local −X. */
  right: ArmPose
  /** Forward lean of the trunk (rad, positive = leaning in). */
  lean: number
  /** Trunk yaw offset (rad) — the shake a refusal carries. It turns the TRUNK,
   *  not the head: the head is a featureless sphere, so yawing it would move no
   *  pixel at all. Point 351's chase reads its posture through `lean` in the
   *  same way. */
  turn: number
  /** How far each hand takes the pointing shape (0 … 1; absent: none) — the
   *  glTF body's `point.L/R` hand morphs (natural-villager-motion step 3). */
  pointHand?: { left: number; right: number }
  /** The skinned body's point, blended from its moving or idle arm. */
  point?: {
    side: ArmSide
    weight: number
    bearing: number
    elevation: number
    sweep: number
    /** A named spot in world coordinates, in metres. */
    target?: readonly [number, number, number]
    /** How much the named spot steers the gaze during a blend to another pose. */
    targetGazeShare?: number
  }
  /** Each clavicle's protraction and elevation (rad; absent: none) — the glTF
   *  body's posable shoulders, added after its clips (natural-villager-motion
   *  step 11). */
  shoulders?: { left: ShoulderPose; right: ShoulderPose }
  /** The weight on one leg (glTF body; absent: on both): the pelvis moved
   *  `shift` (per unit of leg, + over the left foot) and tilted `tilt` (rad)
   *  down to the other side, whose knee softens by it. The feet stay where
   *  they stand (natural-villager-motion step 16). */
  stance?: { shift: number; tilt: number }
  /** Where the head looks (glTF body; absent: along the pose's own turn):
   *  `yaw`/`pitch` relative to the heading (rad), and `turn`, the part of
   *  this pose's `turn` that is the gaze's rather than the trunk's own — the
   *  glTF body takes that part off the trunk and gives the chest only its
   *  share (VILLAGER_POSE.gaze.chestYaw), the head and neck the rest
   *  (natural-villager-motion steps 15/16). */
  gaze?: { yaw: number; pitch: number; turn: number }
  /** How far out each posed hand is solved (glTF body), as a share of the
   *  line from its shoulder to where the pose's arm points the hand (a side
   *  left out: the primitive's own hand): below 1 the elbow bends, above 1
   *  the hand reaches for a target beyond the primitive's straight arm. `lunge`: the trunk may lean in, as far as
   *  it takes, to bring such a hand onto its target (the catch's last stride);
   *  without it a pose with a reach leans by its own lean alone. A number is
   *  that lean-in's share (true = 1), so a blend between poses eases it.
   *  `at`: the world point the hand itself is put on, by `weight` from that
   *  line's end (an object grasped or set down, step 17). */
  reach?: { left?: number; right?: number; lunge?: boolean | number; at?: { left?: ReachPoint; right?: ReachPoint } }
  /** Where a reached hand's elbow points (glTF body), in the chest's own
   *  frame (absent: out, down and back): a hand brought up close in front of
   *  the face needs its elbow down in front, or the solve raises it beside
   *  the head (point 1450). */
  elbow?: { left?: [number, number, number]; right?: [number, number, number] }
  /** How a reached hand is held (glTF body; a side left out: in line with its
   *  forearm, softly curled). */
  hands?: { left?: HandPose; right?: HandPose }
  /** An arm that stands at its pose from the gesture's first frame on (a
   *  GESTURE_NO_FADE_IN kind, the touch): the glTF body takes it from its
   *  clips in that frame instead of over VILLAGER_GLTF.transitionSeconds,
   *  so the hand is on its contact as the word falls. */
  arrive?: { left?: boolean; right?: boolean }
  /** The glTF body's own pose where it differs from this one, which the
   *  primitive figure keeps (the low preset untouched, natural-villager-motion
   *  constraint 7): applyFigurePose writes it onto a skinned figure's pivots. */
  body?: FigurePose
}

/** An open hand shown to somebody, by `weight` (0 … 1): `pitch` (rad) raises the
 *  fingers off the level, the palm facing down at 0, forward at pi/2 and back
 *  at the figure at -pi/2; `yaw` (rad) is the bearing it is shown on. */
export interface HandPose {
  pitch: number
  yaw: number
  weight: number
}

/** A world point (m) a reaching hand is put on, by `weight` (0 … 1). */
export interface ReachPoint {
  point: readonly [number, number, number]
  weight: number
}

/** A clavicle's turn off the clip: forward (protraction) and up (elevation, rad). */
export interface ShoulderPose {
  protraction: number
  elevation: number
}

/** Where a reached LEFT hand's elbow points by default, in the chest's
 *  frame (glTF body; the right arm's mirrors x): out, down and back. */
export const ELBOW_DEFAULT: readonly [number, number, number] = VILLAGER_POSE.elbowDefault

/** Carry the pose's optional parts (hand shape, shoulders, stance, gaze, reach, elbow, hands
 *  and body) from `from` onto
 *  `into`, for a caller that copies the arms, lean and turn field by field. */
export function copyPoseExtras(into: FigurePose, from: FigurePose): void {
  into.pointHand = from.pointHand
  into.point = from.point
  into.shoulders = from.shoulders
  into.stance = from.stance
  into.gaze = from.gaze
  into.reach = from.reach
  into.elbow = from.elbow
  into.hands = from.hands
  into.arrive = from.arrive
  into.body = from.body
}

/** Which side an arm belongs to. */
export type ArmSide = 'left' | 'right'

/**
 * Arms at rest: hanging, and rolled OUT far enough to follow the flare of the
 * body cone rather than sink into it. The outward roll is not decoration — at a
 * smaller angle the whole forearm ends up inside the trunk and the figure reads
 * as armless with an odd stripe of self-shadow down its front, which is exactly
 * what the first rendered frame showed. `src/render/figures.test.ts` pins the
 * clearance against the cone so it cannot silently regress.
 * Frozen — the poses below are built fresh, never mutated in place, so a caller
 * can hold this as a comparison baseline.
 */
export const REST_POSE: FigurePose = Object.freeze({
  left: Object.freeze({ pitch: 0.04, yaw: 0, roll: 0.46 }) as ArmPose,
  right: Object.freeze({ pitch: 0.04, yaw: 0, roll: -0.46 }) as ArmPose,
  lean: 0,
  turn: 0,
}) as FigurePose

/**
 * A figure's gesture, or the absence of one. `kind: null` IS the rest state —
 * there is no separate flag, which is why a figure can never be half-gesturing
 * and why two gestures can never run at once on one figure: the field holds one
 * kind, and starting a second overwrites the first.
 */
export interface GestureState {
  kind: GestureKind | null
  /** Seconds since the gesture began. */
  t: number
  /** Seconds it runs in total; 0 at rest. */
  duration: number
  /** Aim in the FIGURE's own frame: 0 straight ahead, +X to its left. */
  bearing: number
  /** Aim elevation (rad): >0 above the shoulder, <0 below it. */
  elevation: number
  /** Per-figure phase offset, read by the refusal's shake so a crowd never
   *  shakes in lockstep. */
  phase: number
  /** The arm that gestures, when the caller solved the aim from that arm's own
   *  shoulder (absent: the arm on the bearing's side, `gestureArm`). */
  side?: ArmSide
  /** Latched at the start of a skinned point or indication. */
  pointSide?: ArmSide
  target?: GestureAim['target']
}

/** The rest state — no gesture running. */
export function restGesture(): GestureState {
  return { kind: null, t: 0, duration: 0, bearing: 0, elevation: 0, phase: 0 }
}

/** Is this figure gesturing right now? */
export function isGesturing(s: GestureState): boolean {
  return s.kind !== null
}

export interface GestureAim {
  /** Bearing in the figure's own frame (rad); 0 is straight ahead. */
  bearing?: number
  /** Elevation of the aimed spot (rad). */
  elevation?: number
  /** Override the kind's default duration (seconds). For a GESTURE_NO_FADE_IN
   *  kind this is the HOLD; its fade-out is added on top. */
  duration?: number
  /** Per-figure phase offset (rad); the refusal's shake reads it so
   *  simultaneous refusals do not beat together. */
  phase?: number
  /** The arm the aim was solved for (see `GestureState.side`). */
  side?: ArmSide
  /** A point's target in world coordinates, in metres. */
  target?: readonly [number, number, number]
}

/**
 * Begin a gesture. Returns a NEW state — the previous one is discarded whole,
 * which is the "no two gestures at once on one figure" rule expressed as data
 * rather than as a check somebody has to remember to write.
 * A non-finite or non-positive duration falls back to the kind's own.
 */
export function startGesture(kind: GestureKind, aim: GestureAim = {}): GestureState {
  const wanted = aim.duration
  const held = Number.isFinite(wanted) && (wanted as number) > 0 ? (wanted as number) : GESTURE_DURATIONS[kind]
  // A KIND THAT BEGINS AT ITS POSE IS ASKED FOR A HOLD, NOT A TOTAL. Its
  // fade-out is added BEYOND the time it was asked to hold, so the pose is
  // whole for every instant of it. Measured 08.09.2026: the tap's gesture ran
  // exactly as long as its hold, so the arm began swinging back out 0.12 s
  // before the hold ended and the check read 50.8 cm off the stone with the
  // word still falling — the same defect as the fade-IN, at the other end.
  const duration = GESTURE_NO_FADE_IN.includes(kind) ? held + gestureBlendOf(kind) : held
  return {
    kind,
    t: 0,
    duration,
    bearing: aim.bearing ?? 0,
    elevation: aim.elevation ?? 0,
    phase: aim.phase ?? 0,
    ...(aim.side ? { side: aim.side } : {}),
    ...(isPoint(kind) ? { pointSide: aim.side ?? gestureArm(aim.bearing ?? 0), target: aim.target } : {}),
  }
}

function isPoint(kind: GestureState['kind']): kind is 'point' | 'indicate' {
  return kind === 'point' || kind === 'indicate'
}

/**
 * Advance a gesture by one frame. Returns the rest state once the duration is
 * spent, so no caller has to notice the end. A negative or non-finite delta is
 * ignored rather than run backwards (a tab that was hidden hands out both).
 */
export function advanceGesture(s: GestureState, dt: number): GestureState {
  if (s.kind === null) return s
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0
  const t = s.t + step
  if (t >= s.duration) return restGesture()
  return { ...s, t }
}

/** Smooth 0→1 ramp with zero slope at both ends. */
function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x))
  return c * c * (3 - 2 * c)
}

/**
 * How far into the pose the figure is at this instant: 0 at the start (1 for a
 * GESTURE_NO_FADE_IN kind), 1 in the middle, 0 again at the end. On a very
 * short duration the blend shrinks to half of it, so the pose still peaks at
 * the middle instead of snapping.
 */
export function gestureEnvelope(s: GestureState): number {
  if (s.kind === null || s.duration <= 0) return 0
  const blend = Math.min(gestureBlendOf(s.kind), s.duration / 2)
  const out = smoothstep((s.duration - s.t) / blend)
  // A kind that begins AT its pose skips the in-ramp only; it still returns to
  // rest, so nothing about point 479's "the pose returns to rest" changes.
  if (GESTURE_NO_FADE_IN.includes(s.kind)) return out
  return Math.min(smoothstep(s.t / blend), out)
}

/**
 * Which arm gestures toward a bearing: the one on that side. The figure faces
 * local +Z with up +Y, so its RIGHT is local −X (forward × up) — a bearing with
 * a positive sine lies to its LEFT. Picking the near arm is what keeps a point
 * from reading as an arm flung across the chest.
 */
export function gestureArm(bearing: number): ArmSide {
  return Math.sin(bearing) >= 0 ? 'left' : 'right'
}

/**
 * The shoulder angles that make a straight arm point along (bearing, elevation)
 * in the figure's own frame. Derived, not tuned: with the `YXZ` order the arm's
 * rest direction (0,−1,0) maps to (cos e·sin b, sin e, cos e·cos b) exactly at
 * this pitch — see `armDirection`, which the test checks against a real
 * `THREE.Object3D` so the maths and the renderer can never drift apart.
 */
export function armAim(bearing: number, elevation: number): ArmPose {
  return { pitch: -(Math.PI / 2 + elevation), yaw: bearing, roll: 0 }
}

/**
 * The unit direction an arm at this pose points in, in the figure's own frame.
 * Mirrors three.js' `YXZ` Euler composition (R = Ry·Rx·Rz) applied to the arm's
 * hanging rest direction (0,−1,0), so a caller can ask "where is the hand
 * aimed?" without touching the scene graph.
 */
export function armDirection(a: ArmPose): [number, number, number] {
  const sr = Math.sin(a.roll)
  const cr = Math.cos(a.roll)
  const sp = Math.sin(a.pitch)
  const cp = Math.cos(a.pitch)
  const sy = Math.sin(a.yaw)
  const cy = Math.cos(a.yaw)
  // Rz then Rx then Ry applied to (0,−1,0).
  const x = sr
  const y = -cr * cp
  const z = -cr * sp
  return [x * cy + z * sy, y, -x * sy + z * cy]
}

/**
 * WHERE THE HAND ACTUALLY IS, in the figure's own frame and in BODY HEIGHTS —
 * shoulder, plus the posed arm, plus the trunk's lean about its pivot. It is
 * the chain `Figure` draws, written once so that a solve, an assertion and the
 * picture can never describe three different arms. Multiply by the figure's
 * own scale for metres.
 *
 * `pivotY` is the height the trunk turns about: 0 for a figure drawn without
 * legs (the trunk starts at the ground), `FIGURE_LIMBS.hipY` for one with them.
 * Getting it wrong moves a leaning hand by centimetres, which is the whole
 * tolerance a touch has.
 */
export function handAt(
  side: ArmSide,
  bearing: number,
  elevation: number,
  lean = 0,
  pivotY = 0,
): [number, number, number] {
  const reach = FIGURE_LIMBS.armLength * Math.cos(elevation)
  const x = (side === 'left' ? FIGURE_LIMBS.shoulderX : -FIGURE_LIMBS.shoulderX) + reach * Math.sin(bearing)
  const y = FIGURE_LIMBS.shoulderY + FIGURE_LIMBS.armLength * Math.sin(elevation)
  const z = reach * Math.cos(bearing)
  const cl = Math.cos(lean)
  const sl = Math.sin(lean)
  return [x, pivotY + (y - pivotY) * cl - z * sl, (y - pivotY) * sl + z * cl]
}

/**
 * The aim from a figure standing at (x,z) facing `yaw`, to a world point —
 * expressed in the figure's OWN frame, which is what `startGesture` wants. The
 * facing convention is the codebase's own (`rotation.y = atan2(dx, dz)`, local
 * +Z onto the heading), so a figure that turns takes its aim with it.
 */
export function aimAt(
  figure: { x: number; z: number; yaw: number },
  target: { x: number; y: number; z: number },
  shoulderY: number,
): { bearing: number; elevation: number } {
  const dx = target.x - figure.x
  const dz = target.z - figure.z
  // Into the figure's frame: rotate the world offset back by its yaw.
  const c = Math.cos(figure.yaw)
  const s = Math.sin(figure.yaw)
  const localX = dx * c - dz * s
  const localZ = dx * s + dz * c
  const flat = Math.hypot(localX, localZ)
  return {
    bearing: Math.atan2(localX, localZ),
    elevation: Math.atan2(target.y - shoulderY, flat || 1e-6),
  }
}

/** How far an indication leans the trunk in (rad); an aim solved for it takes
 *  this lean back out. */
export const INDICATE_LEAN = VILLAGER_POSE.indicate.lean

/** Blend an angle from rest toward a target by the envelope. */
function toward(rest: number, target: number, e: number): number {
  return rest + (target - rest) * e
}

/** Blend a whole arm from its rest pose toward a target pose. */
function blendArm(rest: ArmPose, target: ArmPose, e: number): ArmPose {
  return {
    pitch: toward(rest.pitch, target.pitch, e),
    yaw: toward(rest.yaw, target.yaw, e),
    roll: toward(rest.roll, target.roll, e),
  }
}

function pointingBody(s: GestureState, side: ArmSide, lean: number, sweep: number): FigurePose {
  const { gazeLead, protraction } = VILLAGER_POSE.point
  const blend = Math.min(GESTURE_BLEND, Math.max(0, s.duration - gazeLead) / 2)
  const weight = blend > 0 ? Math.min(smoothstep((s.t - gazeLead) / blend), smoothstep((s.duration - s.t) / blend)) : 0
  const left = side === 'left' ? weight : 0
  const right = side === 'right' ? weight : 0
  return {
    ...REST_POSE,
    lean: lean * weight,
    gaze: { yaw: s.bearing, pitch: s.elevation, turn: 0 },
    point: { side, weight, bearing: s.bearing, elevation: s.elevation, sweep, target: s.target },
    pointHand: { left, right },
    shoulders: { left: { protraction: protraction * left, elevation: 0 }, right: { protraction: protraction * right, elevation: 0 } },
  }
}

/**
 * The beckon's and the refusal's glTF body. Their hands show something and
 * touch nothing, so each names a reach within the drawn arm: without one the
 * hand counted as a contact short of its target, the trunk bent up to 0.85 rad
 * further to bring it there and the face followed the hand to the ground. The
 * gaze stays on the person addressed, whatever the trunk does. The beckon's
 * open hand scoops palm down, the refusal's palms face that person.
 * `arm` and `other` are the primitive's unblended arms, `scoop` how far the
 * beckon has drawn in (0 … 1), `e` the gesture's envelope.
 */
function callingBody(s: GestureState, posed: FigurePose, side: ArmSide, arm: ArmPose, other: ArmPose, scoop: number, e: number): FigurePose {
  const { beckon, refuse } = VILLAGER_POSE
  const both = s.kind === 'refuse'
  const reach = toward(1, both ? refuse.reach : toward(beckon.reachOut, beckon.reachIn, scoop), e)
  const hand: HandPose = both
    ? { pitch: refuse.hand, yaw: Math.min(refuse.yawMax, Math.max(-refuse.yawMax, s.bearing)), weight: e }
    : { pitch: toward(beckon.handOut, beckon.handIn, scoop), yaw: s.bearing, weight: e }
  const [x, y, z] = both ? refuse.elbow : beckon.elbow
  const raised = (which: ArmSide): ArmPose => {
    if (!both && which !== side) return posed[which]
    return blendArm(REST_POSE[which], { ...(which === side ? arm : other), pitch: both ? refuse.arm : beckon.arm }, e)
  }
  return {
    left: raised('left'),
    right: raised('right'),
    lean: posed.lean,
    turn: posed.turn,
    gaze: { yaw: s.bearing, pitch: s.elevation, turn: 0 },
    reach: both ? { left: reach, right: reach } : { [side]: reach },
    elbow: { left: [x, y, z], right: [-x, y, z] },
    hands: both ? { left: hand, right: hand } : { [side]: hand },
  }
}

/**
 * The pose a gesture shows at its current instant. Pure: the same state always
 * yields the same pose, and a rest state always yields exactly `REST_POSE`.
 *
 * Most gestures are a MOTION rather than a held shape — at conversational
 * distance a static arm reads as a stick, while a scoop, a shake or a sweep
 * reads as an intention; `point` and `touch` hold still on purpose:
 * - `beckon`  scoops the raised arm back toward the trunk, twice, leaning in.
 * - `point`   holds one straight aim, still, so the eye follows the arm out.
 * - `refuse`  raises both arms outward, palms forward, and shakes the trunk.
 * - `indicate` sweeps the arm from straight ahead out onto the bearing and
 *              holds it there — the travelling yaw is what tells it apart from
 *              a point at a still frame AND in motion.
 * - `touch`   leans in and lays the hand on the aimed surface, still, the free
 *              arm swung back.
 */
export function gesturePose(s: GestureState): FigurePose {
  const e = gestureEnvelope(s)
  if (s.kind === null || (e <= 0 && (!isPoint(s.kind) || s.t >= s.duration || s.duration <= 0))) {
    return { left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 }
  }
  const side = s.side ?? gestureArm(s.bearing)
  const otherSide: ArmSide = side === 'left' ? 'right' : 'left'
  const restArm = REST_POSE[side]
  const restOther = REST_POSE[otherSide]
  // Progress through the gesture, 0..1 — the beckon's scoops and the refusal's
  // shakes ride this rather than a wall clock, so such a gesture given a longer
  // duration is SLOWER (the indicate sweep rides its own seconds, below). The
  // envelope check above has already left for any duration <= 0.
  const u = Math.max(0, Math.min(1, s.t / s.duration))

  let arm: ArmPose
  let other: ArmPose = restOther
  let lean = 0
  let turn = 0
  let sweep = 1
  let scoop = 0

  switch (s.kind) {
    case 'beckon': {
      // Two scoops: the forearm-less arm swings up and forward, then folds back
      // toward the shoulder. The scoop rides `u`, so both beats always fit.
      scoop = 0.5 - 0.5 * Math.cos(u * 4 * Math.PI)
      arm = {
        pitch: -(1.35 + scoop * 0.5),
        yaw: s.bearing * 0.55,
        roll: restArm.roll * 0.4,
      }
      lean = 0.09
      break
    }
    case 'point': {
      arm = armAim(s.bearing, s.elevation)
      lean = 0.04
      break
    }
    case 'refuse': {
      // Both arms out and up, palms forward; the trunk shakes three times.
      // Above the horizontal, or it reads as reaching down rather than refusing:
      // a hanging arm is at pitch 0, so π/2 only gets it level.
      arm = { pitch: -1.85, yaw: 0, roll: (side === 'left' ? 1 : -1) * 0.7 }
      other = { pitch: -1.85, yaw: 0, roll: (otherSide === 'left' ? 1 : -1) * 0.7 }
      turn = Math.sin(u * 6 * Math.PI + s.phase) * 0.42
      lean = -0.05
      break
    }
    case 'indicate': {
      // The arm leaves straight ahead and travels onto the bearing, then holds:
      // "that way", not "that spot".
      //
      // THE SWEEP RIDES ITS OWN SECONDS, not a fraction of whatever length the
      // caller asked for (work-order 1082). Read as 60 % of the duration, an
      // arm asked to stay out for the seven seconds a child stands on a stone
      // travelled onto the bearing in slow motion for four of them — a sweep so
      // slow it reads as a figure losing its balance rather than as pointing.
      // At the kind's own length the two readings are identical, so nothing
      // about an ordinary "that way" changes; a LONGER gesture now sweeps at
      // that same pace and then simply holds the aim for the rest.
      sweep = smoothstep(s.t / (GESTURE_DURATIONS.indicate * VILLAGER_POSE.indicate.sweep))
      arm = armAim(s.bearing * sweep, s.elevation * sweep)
      lean = INDICATE_LEAN
      break
    }
    case 'touch': {
      // The reaching arm holds the aim it was given — still, because the hand
      // is ON something and a hand that keeps moving is not resting on a stone.
      // The trunk leans into the reach (the lean the stand was solved through),
      // and the FREE arm swings back a little, which is what a body does when
      // it puts its weight onto one hand and is what tells this apart from a
      // point at a still frame.
      arm = armAim(s.bearing, s.elevation)
      other = { pitch: restOther.pitch + 0.34, yaw: 0, roll: restOther.roll * 0.8 }
      lean = TOUCH_LEAN
      break
    }
  }

  const posed: FigurePose = {
    left: side === 'left' ? blendArm(REST_POSE.left, arm, e) : blendArm(REST_POSE.left, other, e),
    right: side === 'right' ? blendArm(REST_POSE.right, arm, e) : blendArm(REST_POSE.right, other, e),
    lean: lean * e,
    turn: turn * e,
  }
  if (isPoint(s.kind)) posed.body = pointingBody(s, s.pointSide ?? side, lean, sweep)
  if (s.kind === 'beckon' || s.kind === 'refuse') posed.body = callingBody(s, posed, side, arm, other, scoop, e)
  // A kind that begins at its pose names its arm, so the glTF body does not
  // ease it out of the clips' swing after the word has fallen.
  if (GESTURE_NO_FADE_IN.includes(s.kind)) posed.arrive = side === 'left' ? { left: true } : { right: true }
  return posed
}

/**
 * Seconds one stroke of digging takes: raise, strike, and back. Calibratable
 * shape — slow enough that the raised arms are seen at the top of the stroke,
 * quick enough that a bout reads as work rather than as a stretch.
 */
export const DIG_CYCLE_SECONDS = 1.5

/**
 * The DEEPEST a working trunk folds (rad): the digging strike at the bottom of
 * its swing. It is named because it is the ceiling every other work pose is held
 * to — the dig is the one adult act design.md §13.4 holds up as legible from the
 * body alone, so nothing that must also be read may tip further than it does.
 */
export const WORK_LEAN_MAX = 0.34

/**
 * A figure WORKING THE GROUND (work-order point 483): both arms swing a tool up
 * and drive it down while the trunk folds over the spot, over and over. This is
 * the one adult action the teaching hangs on — the player has to read "digging"
 * from the body alone, because nothing ever translates the word for him.
 *
 * A pose, not a gesture: it has no duration and no aim, it simply repeats while
 * the villager is at work, and the caller drops back to `REST_POSE` (or to a
 * gesture) when the bout ends. Driven by SECONDS OF WORK rather than by a
 * wall-clock reading, so two villagers digging the same patch are not in
 * lockstep and a paused bout does not keep swinging.
 */
export function digPose(seconds: number, phase = 0): FigurePose {
  const cycle = ((seconds + phase) / DIG_CYCLE_SECONDS) % 1
  const p = cycle < 0 ? cycle + 1 : cycle
  // The lift takes the longer half and the strike the shorter one, which is
  // what makes the motion read as a blow rather than as a wave.
  const raise = p < 0.62 ? smoothstep(p / 0.62) : 1 - smoothstep((p - 0.62) / 0.38)
  // Down and forward at the strike, up and back at the top of the swing.
  const pitch = -0.7 - raise * 1.0
  const roll = 0.16 - raise * 0.05
  return {
    // Both hands are on the shaft, so the arms move together and stay rolled in
    // close to the body (far less outward roll than rest) rather than hanging
    // out along the cone.
    left: { pitch, yaw: -0.12, roll },
    right: { pitch, yaw: 0.12, roll: -roll },
    // The trunk folds over the ground at the strike and comes up with the lift.
    lean: WORK_LEAN_MAX - raise * 0.2,
    turn: 0,
  }
}

/**
 * THE ELEVATION AN ARM HANGS AT, in `armAim`'s own terms — the inverse of the
 * rest pitch, so a pose that swings an arm from rest onto an aim can interpolate
 * ONE number instead of blending a pitch that means something else at each end.
 */
const REST_ELEVATION = -Math.PI / 2 - REST_POSE.left.pitch

/**
 * How far the fill folds the trunk, how low it sinks the body, and where it puts
 * the carrying hand (work-order 1085, design.md §13.4).
 *
 * WHY THERE ARE THREE NUMBERS AND NOT ONE. The first fill was a fold alone, to
 * 0.74 rad, and four re-aimed cameras all read it the same way: a man lying
 * face-down in the river. A villager is a legless cone, so a trunk past the
 * dig's own magnitude has nothing left to read as a bend — there is no knee to
 * say the body meant to go down. A fold reads as a bend only when the HEIGHT
 * and the ARMS move with it, so the fill moves all three: the fold is capped at
 * `WORK_LEAN_MAX`, the body sinks to `FILL_SQUAT` of its height, and the
 * remaining reach is the arm's. (The bank game's caught children once squatted
 * the same way; that deeper squat read as a fall or a bow and was replaced by a
 * standing slump in work-order 1239 — the fill's shallower fold is its own.)
 *
 * The squat is not part of `FigurePose` because it is not an angle: it is the
 * y-squash the caller puts on the figure's own group. `fillSquat` returns it
 * off the same envelope as the pose, so the sink and the fold can never come
 * apart.
 */
export const FILL_SQUAT = 0.72

/** The bearing the carrying arm swings onto (rad): across the front of the body,
 *  so the jar hangs where the player can see it rather than beside a flank. */
export const FILL_REACH_BEARING = 0.22

/** The elevation the carrying arm reaches to (rad): down and a little forward.
 *  With `WORK_LEAN_MAX` and `FILL_SQUAT` it puts the hand under an eighth of the
 *  figure's height, which is where water at the feet is — the reach the fold no
 *  longer provides. */
const FILL_REACH_ELEVATION = -1.28

/** The side the jar is carried on, and therefore the arm that dips it. */
export const FILL_CARRY_SIDE: ArmSide = 'left'

/** Where in the fill the dip is all the way down, and where he comes up again. */
export const FILL_DOWN = VILLAGER_POSE.fill.down
export const FILL_UP = VILLAGER_POSE.fill.up

/**
 * The dip's envelope: down over the first quarter, HELD through the middle, up
 * over the last quarter. The hold is what makes the fill an act rather than a
 * dab — the readable moment the jar is filling — and it is the only part of the
 * motion a screenshot can be expected to catch.
 */
export function fillDip(progress: number): number {
  const p = Math.max(0, Math.min(1, progress))
  if (p < FILL_DOWN) return smoothstep(p / FILL_DOWN)
  if (p > FILL_UP) return 1 - smoothstep((p - FILL_UP) / (1 - FILL_UP))
  return 1
}

/**
 * A figure FETCHING WATER at its feet (work-order 1085): it sinks, folds no
 * deeper than a digging strike, and reaches down past the hem of its cone with
 * the jar while the free arm swings back and out for balance.
 *
 * A pose, not a gesture — like `digPose` it has no duration and no aim, and the
 * caller drops back to rest when the act ends. Driven by PROGRESS through the
 * fill (0..1) rather than by a wall clock, so the hold lasts as long as the act
 * says and a paused errand does not keep dipping.
 *
 * The free arm is not decoration: a body that only bends reads as a bow, and the
 * arm thrown back is what says the bend was meant to put something down there.
 */
export function fillPose(progress: number): FigurePose {
  const down = fillDip(progress)
  const aim = armAim(FILL_REACH_BEARING * down, REST_ELEVATION + (FILL_REACH_ELEVATION - REST_ELEVATION) * down)
  const carrying: ArmPose = {
    pitch: aim.pitch,
    yaw: aim.yaw,
    // The outward roll goes with the arm: it exists to keep a HANGING arm clear
    // of the cone, and an arm swung out in front is clear of it already. A tenth
    // is left standing so the elbow does not graze the flank on the way down.
    roll: REST_POSE.left.roll * (1 - down * 0.9),
  }
  const free: ArmPose = {
    // Positive pitch swings the arm BACK (negative raises it forward).
    pitch: REST_POSE.right.pitch + down * 0.55,
    yaw: 0,
    roll: REST_POSE.right.roll * (1 + down * 0.6),
  }
  return {
    left: FILL_CARRY_SIDE === 'left' ? carrying : free,
    right: FILL_CARRY_SIDE === 'left' ? free : carrying,
    lean: WORK_LEAN_MAX * down,
    turn: 0,
  }
}

/**
 * The y-squash that goes with `fillPose` at the same progress: 1 while the
 * figure stands, `FILL_SQUAT` at the bottom of the dip. The caller applies it to
 * the figure's group (`g.scale.set(1, fillSquat(p), 1)`).
 */
export function fillSquat(progress: number): number {
  return 1 - fillDip(progress) * (1 - FILL_SQUAT)
}

/**
 * WHERE THE FILLING HAND IS, in the figure's own frame and in body heights,
 * squat included — the same chain `handAt` walks, but off a POSE rather than off
 * an aim, because the fill's arm carries a roll that an aim cannot express.
 *
 * It exists so the reach can be ASSERTED (the jar prop is not hung from it
 * yet) without anybody re-deriving the arm: a solve, a test and the drawn hand must describe
 * one arm (work-order 1065's lesson, paid for in centimetres).
 */
export function fillHandAt(progress: number, pivotY = 0): [number, number, number] {
  return fillHandPoint(progress, [0, 0, 0], pivotY)
}

/**
 * Any point given in the filling HAND's own frame (the pivot the jar hangs in),
 * carried through the same chain as `fillHandAt` into the figure's frame, squat
 * included. It is how the tipped jar's mouth is asserted at the water surface
 * (work-order 1117) without a scene graph.
 */
export function fillHandPoint(
  progress: number,
  local: readonly [number, number, number],
  pivotY = 0,
): [number, number, number] {
  const pose = fillPose(progress)
  const arm = FILL_CARRY_SIDE === 'left' ? pose.left : pose.right
  // three.js `YXZ` on the arm pivot: R = Ry(yaw)·Rx(pitch)·Rz(roll), applied to
  // the hand offset (0, -armLength) plus the local point.
  const [lx, ly0, lz] = local
  const ly = ly0 - FIGURE_LIMBS.armLength
  const sr = Math.sin(arm.roll)
  const cr = Math.cos(arm.roll)
  const ax = lx * cr - ly * sr
  const ay = lx * sr + ly * cr
  const sp = Math.sin(arm.pitch)
  const cp = Math.cos(arm.pitch)
  const by = ay * cp - lz * sp
  const bz = ay * sp + lz * cp
  const sy = Math.sin(arm.yaw)
  const cy = Math.cos(arm.yaw)
  const x = (FILL_CARRY_SIDE === 'left' ? FIGURE_LIMBS.shoulderX : -FIGURE_LIMBS.shoulderX) + ax * cy + bz * sy
  const y = FIGURE_LIMBS.shoulderY + by
  const z = -ax * sy + bz * cy
  const cl = Math.cos(pose.lean)
  const sl = Math.sin(pose.lean)
  const squat = fillSquat(progress)
  return [x, (pivotY + (y - pivotY) * cl - z * sl) * squat, (y - pivotY) * sl + z * cl]
}

/**
 * How far a pose stands from rest, as a single scalar (rad, summed over the
 * angles that move). The tests use it to say "this figure is visibly
 * gesturing" without asserting on a hand-picked angle.
 */
export function poseDistanceFromRest(p: FigurePose): number {
  const arm = (a: ArmPose, r: ArmPose) =>
    Math.abs(a.pitch - r.pitch) + Math.abs(a.yaw - r.yaw) + Math.abs(a.roll - r.roll)
  return arm(p.left, REST_POSE.left) + arm(p.right, REST_POSE.right) + Math.abs(p.lean) + Math.abs(p.turn)
}
