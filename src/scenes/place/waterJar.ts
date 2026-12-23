// The water errand's ONE travelling jar (natural-villager-motion step 17): the
// empty jar at the stand's front edge, in the carrier's hand, in the river,
// lifted onto his head and set down again is a single object handed from
// holder to holder. A hand-over changes its parent and never where it stands:
// what is left between that and the new holder's own rest then fades out.
// Object maths only, so every hand-over is asserted without a renderer.

import * as THREE from 'three/webgpu'
import { balance } from '../../config/balance'
import { FIGURE_LIMBS } from '../../render/figures'
import { fillJarPlacement, JAR_HEIGHT } from './fillJar'
import { PLACE_DOWN, PLACE_RELEASE, SPARE_JAR_LOCAL, standJarLocal } from './waterStand'
import type { AdultCarry } from './adultWork'

type Vec3 = [number, number, number]

/** The jar's hand-over under way. */
export interface JarHandOver {
  /** Seconds since its holder last changed. */
  seconds: number
  /** Where it stood in the holder's frame at that moment. */
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  /** Where the hand held it as it left the crown (the jar's own frame); null
   *  where no hand was on it. */
  grip: THREE.Vector3 | null
  /** Someone has the jar; and, once he let go of it undelivered, whether it is
   *  still on its way back to the plank. */
  held: boolean
  returning: boolean
}

export const newJarHandOver = (): JarHandOver => ({ seconds: 0, position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), grip: null, held: false, returning: false })

const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v))
  return t * t * (3 - 2 * t)
}

/** Gives `jar` to `holder`, its world transform kept; nothing when it is held
 *  there already. True in the frame it changed hands. */
export function handJarTo(jar: THREE.Object3D, holder: THREE.Object3D, state: JarHandOver): boolean {
  if (jar.parent === holder) return false
  jar.parent?.updateWorldMatrix(true, false)
  holder.updateWorldMatrix(true, false)
  holder.attach(jar)
  state.seconds = 0
  state.position.copy(jar.position)
  state.quaternion.copy(jar.quaternion)
  return true
}

/** Moves a held jar from where it was taken onto its holder's own rest (the
 *  holder's origin) over `balance.waterJarSettleSeconds`. */
export function settleJar(jar: THREE.Object3D, state: JarHandOver, dt: number): void {
  state.seconds += Math.max(0, dt)
  const left = 1 - smooth(state.seconds / Math.max(1e-6, balance.waterJarSettleSeconds))
  jar.position.copy(state.position).multiplyScalar(left)
  jar.quaternion.identity().slerp(state.quaternion, left)
}

/** Who has the jar this frame, and what he is doing with it. */
export interface JarBearer {
  villager: number
  handMount: THREE.Object3D | null
  headMount: THREE.Object3D | null
  carry: AdultCarry
  /** Progress of the fill and of the set-down (0..1), null outside them. */
  filling: number | null
  placing: number | null
  /** The place in the stand's row the jar is set down on. */
  slot: number
}

/** The jar's scene objects: itself, its insides, and its home at the stand. */
export interface JarProp {
  jar: THREE.Object3D
  home: THREE.Object3D
  hollow: THREE.Object3D | null
  water: THREE.Object3D | null
}

/** Where the jar is: on the stand, in the hand, on the head, being set down. */
export type JarPlace = 'stand' | 'hand' | 'crown' | 'down'

/**
 * The jar's step for this frame, before its bearer is posed: handed to whoever
 * has it now and moved within his hold. On the crown its transform is the
 * lift's (jarLift.ts `placeLiftedJar`), written once the body is posed.
 * `delivered`: it was released in its place in the row this frame, where the
 * stand's own jar now shows. A jar given up any other way within reach of the
 * stand goes back to the plank's edge from where it was.
 */
export function stepWaterJar(prop: JarProp, state: JarHandOver, bearer: JarBearer | null, dt: number, delivered = false): JarPlace {
  const { jar, home } = prop
  const full = !!bearer && (bearer.carry === 'fullJar' || (bearer.filling !== null && bearer.filling >= 0.5))
  if (prop.hollow) prop.hollow.visible = !full
  if (prop.water) prop.water.visible = full
  jar.name = !bearer ? 'stand-jar-empty' : full ? 'carried-jar-full' : 'carried-jar-empty'
  if (bearer) jar.userData.villager = bearer.villager
  else delete jar.userData.villager
  if (!bearer) {
    // the next empty jar, back at the plank's front edge
    _edge.set(...SPARE_JAR_LOCAL)
    handJarTo(jar, home, state)
    if (state.held) {
      state.held = false
      state.seconds = 0
      state.position.copy(jar.position)
      state.quaternion.copy(jar.quaternion)
      state.returning = !delivered && jar.position.distanceTo(_edge) < JAR_RETURN_REACH
    } else state.seconds += Math.max(0, dt)
    const back = state.returning ? smooth(state.seconds / Math.max(1e-6, balance.waterJarSettleSeconds)) : 1
    if (back >= 1) state.returning = false
    jar.position.copy(state.position).lerp(_edge, back)
    jar.quaternion.copy(state.quaternion).slerp(_upright, back)
    return 'stand'
  }
  state.held = true
  if (bearer.placing !== null) {
    if (handJarTo(jar, home, state)) {
      const hand = bearer.handMount?.parent
      hand?.updateWorldMatrix(true, false)
      const grip = hand ? jar.worldToLocal(hand.getWorldPosition(new THREE.Vector3())) : null
      state.grip = grip && grip.length() < JAR_HOLD ? grip : null
    }
    placeSetDownJar(jar, state, _edge.set(...SPARE_JAR_LOCAL), _slot.set(...standJarLocal(bearer.slot)), _upright, bearer.placing)
    return 'down'
  }
  if (bearer.filling === null && bearer.carry === 'fullJar') {
    if (bearer.headMount) handJarTo(jar, bearer.headMount, state)
    return 'crown'
  }
  if (bearer.handMount) {
    // the dip TIPS the jar so its mouth goes into the water, never the vessel
    // (work-order 1117); off the fill it hangs
    const placed = fillJarPlacement(bearer.filling)
    bearer.handMount.position.set(...placed.position)
    bearer.handMount.rotation.set(...placed.rotation)
    // the frame it changes hands draws it exactly where it stood
    if (!handJarTo(jar, bearer.handMount, state)) settleJar(jar, state, dt)
  }
  return 'hand'
}
/** How far from the plank's edge a jar given up is still put back (m); one
 *  given up further off is out of the scene's reach. */
const JAR_RETURN_REACH = 2
const _edge = new THREE.Vector3()
const _slot = new THREE.Vector3()
const _upright = new THREE.Quaternion()

const _at = new THREE.Vector3()

/**
 * The jar on its way from the head onto the stand, in the frame it is parented
 * to for the set-down: from `from` (where it left the crown) out over the
 * plank and down onto `edge`, then pushed along the plank to `slot`, standing
 * there from PLACE_RELEASE on.
 */
export function placeSetDownJar(
  jar: THREE.Object3D,
  from: Pick<JarHandOver, 'position' | 'quaternion'>,
  edge: THREE.Vector3,
  slot: THREE.Vector3,
  upright: THREE.Quaternion,
  progress: number,
): void {
  const down = smooth(progress / PLACE_DOWN)
  const push = smooth((progress - PLACE_DOWN) / (PLACE_RELEASE - PLACE_DOWN))
  // out in front of the face before it comes down
  _at.copy(from.position).lerp(edge, SET_DOWN_OUT)
  _at.y = from.position.y
  const u = 1 - down
  jar.position
    .copy(from.position).multiplyScalar(u * u)
    .addScaledVector(_at, 2 * u * down)
    .addScaledVector(edge, down * down)
    .lerp(slot, push)
  jar.quaternion.slerpQuaternions(from.quaternion, upright, down)
}
/** How far out toward the plank's edge the path swings before it falls. */
const SET_DOWN_OUT = 0.5

const JAR_RIM = 0.155
/** How far from its centre a hand still holds the jar (m). */
const JAR_HOLD = 0.3

/** Where the hand takes the standing jar up (world): the grip it then hangs
 *  from, so the grasp itself moves nothing. `yaw` is the carrier's. */
export function jarGripPoint(jar: { x: number; y: number; z: number }, yaw: number): Vec3 {
  return [jar.x - Math.sin(yaw) * 0.04, jar.y + 0.12, jar.z - Math.cos(yaw) * 0.04]
}

/** Where the hand holds a jar he sets down (world): on the rim toward his left
 *  shoulder, which is where the steadying hand has it on the crown. */
export function jarRimPoint(jar: { x: number; y: number; z: number }, person: { x: number; z: number; yaw: number }): Vec3 {
  const dx = person.x + Math.cos(person.yaw) * FIGURE_LIMBS.shoulderX - jar.x
  const dz = person.z - Math.sin(person.yaw) * FIGURE_LIMBS.shoulderX - jar.z
  const d = Math.max(1e-6, Math.hypot(dx, dz))
  return [jar.x + (dx / d) * JAR_RIM, jar.y + JAR_HEIGHT / 2, jar.z + (dz / d) * JAR_RIM]
}

/** Where the hand is on a jar on its way down (world): where it steadied it on
 *  the crown at first, on the rim (`jarRimPoint`) once it stands. */
export function setDownPoint(jar: THREE.Object3D, state: Pick<JarHandOver, 'grip'>, person: { x: number; z: number; yaw: number }, progress: number): Vec3 {
  jar.updateWorldMatrix(true, false)
  const rim = _at.fromArray(jarRimPoint(jar.getWorldPosition(_at), person))
  if (!state.grip) return rim.toArray()
  return jar.localToWorld(_held.copy(state.grip)).lerp(rim, smooth(progress / PLACE_DOWN)).toArray()
}
const _held = new THREE.Vector3()
