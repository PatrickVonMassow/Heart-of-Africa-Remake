// The village water stand as the carrier works at it: where its jars stand,
// where he stands to reach them, how he takes the empty jar up and where his
// report points. Pure, so the reach and the aim are asserted without a scene
// graph; PlaceLife draws exactly what this returns.

import { balance } from '../../config/balance'
import {
  armAim,
  ELBOW_DEFAULT,
  FILL_CARRY_SIDE,
  REST_POSE,
  WORK_LEAN_MAX,
  type ArmPose,
  type FigurePose,
} from '../../render/gesture'
import { JAR_HEIGHT } from './fillJar'

export interface StandPoint {
  x: number
  z: number
}
type Vec3 = [number, number, number]

/** Height of the plank's top the jars stand on (m). */
export const STAND_PLANK_TOP = 0.385
/** Width of the plank along its front (m). */
export const STAND_PLANK_WIDTH = 0.98
/** THE jar's place on the plank (work-order 1695): the one jar of the stand,
 *  empty, taken up here and set down here again. */
export const SPARE_JAR_LOCAL: Vec3 = [0, STAND_PLANK_TOP + JAR_HEIGHT / 2, 0.3]

/** The stand's yaw (three.js `rotation.y`): its front, local +Z, toward
 *  `front` — the water carrier's working spot (`waterErrandSpots`). */
export function standYaw(stand: StandPoint, front: StandPoint | null): number {
  if (!front) return 0
  return Math.atan2(front.x - stand.x, front.z - stand.z)
}

/** A point in the stand's own frame, in world metres (the stand's group stands
 *  at y = 0, as WaterStand draws it). */
export function standToWorld(stand: StandPoint, yaw: number, local: readonly number[]): { x: number; y: number; z: number } {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return { x: stand.x + local[0] * c + local[2] * s, y: local[1], z: stand.z - local[0] * s + local[2] * c }
}

/** Where the storage pot stands (work-order 1695), in the world: beside the
 *  carrier's place at the table, on the ground. */
export function potSpot(stand: StandPoint, front: StandPoint | null): StandPoint {
  const { x, z } = potWater(stand, front)
  return { x, z }
}

/** The middle of the storage pot's mouth (work-order 1695), in the world:
 *  where the pour goes in and where the report points. The pot shows no level. */
export function potWater(stand: StandPoint, front: StandPoint | null): { x: number; y: number; z: number } {
  const { x, z, height } = balance.waterStandPot
  return standToWorld(stand, standYaw(stand, front), [x, height, z])
}

/**
 * Where the carrier stands AT the table: on the line from the stand's centre
 * out to his own working spot, `reach` from the centre (work-order 1405); a
 * spot already within `reach` is kept as it is, unchecked. His working spot on
 * the 2.4 m ring is where he waits for the order; the jar is taken up and set
 * down from here. Off standable ground, null: an errand worked from the
 * waiting ring is the defect this point removes.
 */
export function tableSpot(
  stand: StandPoint,
  from: StandPoint,
  standable: (x: number, z: number) => boolean = () => true,
  reach = balance.waterStandReach,
): StandPoint | null {
  const dx = from.x - stand.x
  const dz = from.z - stand.z
  const d = Math.hypot(dx, dz)
  if (d <= reach) return { x: from.x, z: from.z }
  const spot = { x: stand.x + (dx / d) * reach, z: stand.z + (dz / d) * reach }
  return standable(spot.x, spot.z) ? spot : null
}

/** Where in the take the hand is on the jar (0..1 of the take). */
export const TAKE_REACHED = 0.42
/** Where in the take the hand has closed on the jar: from here he carries it. */
export const TAKE_GRAB = 0.55
/** Where in the take he starts to straighten up again. */
export const TAKE_RETURN = 0.58

/** Where in the pour the jar is off his head, held upright before the pot … */
export const POUR_OVER = 0.3
/** … where the water starts over the lip … */
export const POUR_STREAM = 0.4
/** … where it is tipped as far as it goes … */
export const POUR_TIPPED = 0.5
/** … where the last water has left it: from here he holds an empty jar … */
export const POUR_EMPTY = 0.78
/** … and where he has begun to bring it upright (it stands upright at 1). */
export const POUR_RIGHTING = 0.8

/** How far the jar is tipped (0 upright, 1 the full `waterJarPourTilt`). */
export function pourTip(progress: number): number {
  return smoothstep((progress - POUR_OVER) / (POUR_TIPPED - POUR_OVER)) *
    (1 - smoothstep((progress - POUR_RIGHTING) / (1 - POUR_RIGHTING)))
}

/** How much of the water has left the jar (0 brim-full, 1 empty). */
export function pourDrained(progress: number): number {
  return Math.max(0, Math.min(1, (progress - POUR_STREAM) / (POUR_EMPTY - POUR_STREAM)))
}

/** The falling water between the jar's lip and the pot, as heights (m) under
 *  the lip: its front falls into the pot as it starts, its tail as it stops.
 *  Null while nothing falls. `drop` is the way from the lip into the pot. */
export function pourStream(progress: number, drop: number): { top: number; bottom: number } | null {
  const seconds = balance.waterJarPourSeconds
  const fallen = (from: number) => 4.9 * Math.max(0, (progress - from) * seconds) ** 2
  const bottom = Math.min(drop, fallen(POUR_STREAM))
  const top = fallen(POUR_EMPTY)
  return bottom > 0 && top < bottom ? { top, bottom } : null
}

/** Where in the set-down the jar stands in its place on the plank … */
export const PLACE_DOWN = 0.52
/** … and where it is released: only now does the hand come away. */
export const PLACE_RELEASE = 0.64

function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x))
  return c * c * (3 - 2 * c)
}

/** How far out the reach is (0 standing, 1 at the jar) at this take progress. */
export function takeEnvelope(progress: number): number {
  const p = Math.max(0, Math.min(1, progress))
  if (p < TAKE_REACHED) return smoothstep(p / TAKE_REACHED)
  if (p > TAKE_RETURN) return 1 - smoothstep((p - TAKE_RETURN) / (1 - TAKE_RETURN))
  return 1
}

/** How far the hand has raised the jar (m) at this take progress: up off the
 *  plank from the grasp on, while the arm only begins to draw it in. */
function takeRise(progress: number): number {
  return balance.waterJarRise * smoothstep((progress - TAKE_GRAB) / TAKE_RISE)
}
/** The share of the take the rise lasts. */
const TAKE_RISE = 0.15

/** How far the hand is given to the jar he sets down (1 until he lets go). */
export function placeEnvelope(progress: number): number {
  return 1 - smoothstep((progress - PLACE_RELEASE) / (1 - PLACE_RELEASE))
}

/**
 * The carrying arm out along `aim` (in the figure's own frame, as `aimAt`
 * gives it) by `e`, the trunk leaning in no deeper than a digging strike. The
 * glTF body puts the hand itself on `at` (world) by `hold`, leaning as
 * far as that takes, and folds by its pick-up clip instead of the lean.
 */
export function reachPose(e: number, aim: { bearing: number; elevation: number }, at?: readonly [number, number, number], hold = e): FigurePose {
  const rest = REST_POSE[FILL_CARRY_SIDE]
  const target = armAim(aim.bearing, aim.elevation)
  const carrying: ArmPose = {
    pitch: rest.pitch + (target.pitch - rest.pitch) * e,
    yaw: rest.yaw + (target.yaw - rest.yaw) * e,
    // The outward roll keeps a HANGING arm clear of the body; one out in front
    // is clear already.
    roll: rest.roll * (1 - 0.9 * e),
  }
  const free = { ...REST_POSE[FILL_CARRY_SIDE === 'left' ? 'right' : 'left'] }
  const left = FILL_CARRY_SIDE === 'left'
  return {
    left: left ? carrying : free,
    right: left ? free : carrying,
    lean: WORK_LEAN_MAX * e,
    turn: 0,
    // Without a point to touch, the glTF body holds the arm along the aim from
    // its own drawn shoulder rather than reaching it to the primitive's hand.
    reach: {
      ...(left ? { left: 1 } : { right: 1 }),
      ...(at ? { lunge: e, at: left ? { left: { point: at, weight: hold } } : { right: { point: at, weight: hold } } } : {}),
    },
  }
}

/** The carrier TAKING THE EMPTY JAR UP (work-order 1405): out to the jar,
 *  closed on it, and back with it. Driven by progress through the take. The
 *  hand put on the grip `at` raises the jar off the plank before it draws it
 *  in; a stiff arm without a hand to put there keeps its plain aim. */
export function takePose(progress: number, aim: { bearing: number; elevation: number }, at?: readonly [number, number, number]): FigurePose {
  return reachPose(takeEnvelope(progress), aim, at && [at[0], at[1] + takeRise(progress), at[2]])
}

type Aim = { bearing: number; elevation: number }

/** The carrier POURING THE WATER OUT (work-order 1695): the hand that steadied
 *  the jar stays on its side (`at`) from the crown on, the other comes under
 *  its foot for the pour (`under`) and is gone again once it is upright. The
 *  arms of a body without hands to put there ease out along the aims. */
export function pourPose(
  progress: number,
  aim: Aim,
  at: readonly [number, number, number],
  underAim: Aim,
  under: readonly [number, number, number],
): FigurePose {
  const pose = reachPose(smoothstep(progress / POUR_ARM_OUT), aim, at, 1)
  const out = smoothstep(progress / POUR_OVER)
  const elbow = CROWN_ELBOW.map((v, k) => v + (POUR_ELBOW[k] - v) * out) as Vec3
  const second = smoothstep((progress - POUR_ARM_OUT) / (POUR_OVER - POUR_ARM_OUT)) *
    (1 - smoothstep((progress - POUR_RIGHTING) / (1 - POUR_RIGHTING)))
  const left = FILL_CARRY_SIDE === 'left'
  const free = reachPose(second, underAim)
  const arm = left ? free.left : free.right
  const rest = REST_POSE[left ? 'right' : 'left']
  const other: ArmPose = { pitch: arm.pitch, yaw: arm.yaw, roll: rest.roll * (1 - 0.9 * second) }
  pose[left ? 'right' : 'left'] = other
  pose.elbow = left ? { left: elbow, right: mirrored(POUR_ELBOW) } : { right: mirrored(elbow), left: POUR_ELBOW }
  const held = { point: under, weight: second }
  pose.reach = {
    ...pose.reach,
    left: 1,
    right: 1,
    at: { ...pose.reach?.at, ...(left ? { right: held } : { left: held }) },
  }
  return pose
}

/** The carrier SETTING THE EMPTY JAR DOWN: the hand that poured stays on it
 *  (`at`) from the pot to its place on the plank, then comes away. The arm of
 *  a body without a hand to put there eases back along the aim. */
export function placePose(progress: number, aim: Aim, at: readonly [number, number, number]): FigurePose {
  const hold = placeEnvelope(progress)
  const pose = reachPose(hold, aim, at, hold)
  // the elbow down and back like any reaching arm's
  const down = smoothstep(progress / PLACE_DOWN)
  const elbow = POUR_ELBOW.map((v, k) => v + (ELBOW_DEFAULT[k] - v) * down) as Vec3
  pose.elbow = FILL_CARRY_SIDE === 'left' ? { left: elbow } : { right: mirrored(elbow) }
  return pose
}
const mirrored = (v: Vec3): Vec3 => [-v[0], v[1], v[2]]
/** Where the elbow points as the hand leaves the crown (the chest's frame, the
 *  left arm's): the steadying hand's own; and with the jar held out to pour. */
const CROWN_ELBOW: Vec3 = [1, -0.3, 0.2]
const POUR_ELBOW: Vec3 = [1, -0.8, -0.2]
/** The share of the pour over which the arm comes out from the head carry. */
const POUR_ARM_OUT = 0.12

/** A world point in a figure's own frame (local +Z ahead, +X to its left,
 *  y kept as given), under the codebase's yaw convention. */
export function toFigureFrame(
  figure: { x: number; z: number; yaw: number },
  p: { x: number; y: number; z: number },
): [number, number, number] {
  const dx = p.x - figure.x
  const dz = p.z - figure.z
  const c = Math.cos(figure.yaw)
  const s = Math.sin(figure.yaw)
  return [dx * c - dz * s, p.y, dx * s + dz * c]
}

/** A point in a figure's own frame, in the world: `toFigureFrame` undone. */
export function fromFigureFrame(figure: { x: number; z: number; yaw: number }, p: readonly [number, number, number]): Vec3 {
  const c = Math.cos(figure.yaw)
  const s = Math.sin(figure.yaw)
  return [figure.x + p[0] * c + p[2] * s, p[1], figure.z - p[0] * s + p[2] * c]
}

/**
 * The arm aim from the DRAWN SHOULDER to a target, both in the figure's own
 * frame (work-order 1405), as the trunk that carries the arm takes it: the
 * trunk leans by `lean` (about its X, top toward +Z), so the aim is turned back
 * through that lean. Measured from the body's centre line and an assumed
 * shoulder, a point at a jar a metre off ran parallel past it and well below.
 */
export function aimFromShoulder(
  shoulder: readonly [number, number, number],
  target: readonly [number, number, number],
  lean = 0,
): { bearing: number; elevation: number } {
  const x = target[0] - shoulder[0]
  const y0 = target[1] - shoulder[1]
  const z0 = target[2] - shoulder[2]
  // Rx(-lean): y' = y cos + z sin, z' = -y sin + z cos.
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  const y = y0 * c + z0 * s
  const z = -y0 * s + z0 * c
  return { bearing: Math.atan2(x, z), elevation: Math.atan2(y, Math.hypot(x, z)) }
}
