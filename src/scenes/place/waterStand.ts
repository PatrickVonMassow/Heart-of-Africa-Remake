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
/** Width of the plank along its front (m): three jars side by side. */
export const STAND_PLANK_WIDTH = 0.98
/** The full jars' places (plank frame, m): along the front, either side of the
 *  empty one; the plank's back half lies out of the carrier's arm. */
const FULL_JAR_PLACES = [[-0.32, 0.3], [0.32, 0.3]] as const
/** The empty jar waiting at the plank's front edge. */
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

/** Where full jar `i` of the row stands, in the stand's frame (its centre). */
export function standJarLocal(i: number): Vec3 {
  const [x, z] = FULL_JAR_PLACES[i % FULL_JAR_PLACES.length]
  return [x, STAND_PLANK_TOP + JAR_HEIGHT / 2, z]
}

/** The water in the newest jar standing on the stand: the mouth of the last
 *  shown slot. `count` is the state's `standJars`; with none, the first slot. */
export function newestJarWater(stand: StandPoint, front: StandPoint | null, count: number): { x: number; y: number; z: number } {
  const slot = Math.max(0, Math.min(balance.waterStandCapacity, count) - 1)
  const [x, y, z] = standJarLocal(slot)
  return standToWorld(stand, standYaw(stand, front), [x, y + JAR_HEIGHT / 2, z])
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

/** Where in the set-down the jar stands at the plank's front edge … */
export const PLACE_DOWN = 0.45
/** … and where it stands in its place beside the empty one, released: only now
 *  does the hand come away, so the jar never slides on by itself. */
export const PLACE_RELEASE = 0.72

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

/** How far the hand is given to the jar he sets down (1 until the push ends). */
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

/** The carrier SETTING THE FULL JAR DOWN: the hand that steadied it stays on
 *  its rim (`at`) from the crown to its place in the row, then comes away. The
 *  arm of a body without a hand to put there eases out along the aim. */
export function placePose(progress: number, aim: { bearing: number; elevation: number }, at: readonly [number, number, number]): FigurePose {
  const hold = placeEnvelope(progress)
  const pose = reachPose(hold * smoothstep(progress / PLACE_ARM_OUT), aim, at, hold)
  // the elbow out to the side, as it is while the hand steadies the load, then
  // down and back like any reaching arm's
  const down = smoothstep(progress / PLACE_DOWN)
  const elbow = PLACE_ELBOW.map((v, k) => v + (ELBOW_DEFAULT[k] - v) * down) as Vec3
  pose.elbow = FILL_CARRY_SIDE === 'left' ? { left: elbow } : { right: [-elbow[0], elbow[1], elbow[2]] }
  return pose
}
/** Where the elbow points as the hand leaves the crown (the chest's frame, the
 *  left arm's): the steadying hand's own. */
const PLACE_ELBOW: Vec3 = [1, -0.3, 0.2]
/** The share of the set-down over which the arm comes out from the head carry. */
const PLACE_ARM_OUT = 0.2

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
