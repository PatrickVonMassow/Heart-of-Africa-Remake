// The water errand's ONE travelling jar (natural-villager-motion step 17): the
// empty jar at the stand's front edge, in the carrier's hand, in the river,
// lifted onto his head, emptied into the storage pot and set down again is a single object handed from
// holder to holder. A hand-over changes its parent and never where it stands:
// what is left between that and the new holder's own rest then fades out.
// Object maths only, so every hand-over is asserted without a renderer.

import * as THREE from 'three/webgpu'
import { balance } from '../../config/balance'
import { FIGURE_LIMBS } from '../../render/figures'
import { fillJarPlacement, JAR_HEIGHT } from './fillJar'
import { PLACE_DOWN, POUR_OVER, pourDrained, pourTip, SPARE_JAR_LOCAL } from './waterStand'
import type { AdultCarry } from './adultWork'

type Vec3 = [number, number, number]

/** The jar's rim radius (m), as PlaceLife draws it. */
const JAR_RIM = 0.155

/** The jar's hand-over under way. */
export interface JarHandOver {
  /** Seconds since its holder last changed. */
  seconds: number
  /** Where it stood in the holder's frame at that moment. */
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  /** Where the hand held it as it left its last holder (the jar's own frame); null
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
  /** Progress of the fill, the pour and the set-down (0..1), null outside them. */
  filling: number | null
  pouring: number | null
  placing: number | null
}

/** The jar's scene objects: itself, its insides, and its home at the stand. */
export interface JarProp {
  jar: THREE.Object3D
  home: THREE.Object3D
  hollow: THREE.Object3D | null
  water: THREE.Object3D | null
}

/** Where the jar is: on the stand, in the hand, on the head, over the
 *  storage pot, being set down. */
export type JarPlace = 'stand' | 'hand' | 'crown' | 'pour' | 'down'

/**
 * The jar's step for this frame, before its bearer is posed: handed to whoever
 * has it now and moved within his hold. On the crown its transform is the
 * lift's (jarLift.ts `placeLiftedJar`), written once the body is posed.
 * Released on the plank it stands where it was set. A jar given up any other
 * way within reach of the stand goes back there from where it was.
 */
export function stepWaterJar(prop: JarProp, state: JarHandOver, bearer: JarBearer | null, dt: number): JarPlace {
  const { jar, home } = prop
  const full = !!bearer && (bearer.carry === 'fullJar' || (bearer.filling !== null && bearer.filling >= 0.5))
  if (prop.hollow) prop.hollow.visible = !full
  if (prop.water) {
    prop.water.visible = full
    // the level sinks in the jar as it runs out, down to the foot
    prop.water.scale.y = 1 - 0.95 * (bearer?.pouring != null ? pourDrained(bearer.pouring) : 0)
  }
  jar.name = !bearer ? 'stand-jar-empty' : full ? 'carried-jar-full' : 'carried-jar-empty'
  if (bearer) jar.userData.villager = bearer.villager
  else delete jar.userData.villager
  if (!bearer) {
    // back in its place on the plank
    _edge.set(...SPARE_JAR_LOCAL)
    handJarTo(jar, home, state)
    if (state.held) {
      state.held = false
      state.seconds = 0
      state.position.copy(jar.position)
      state.quaternion.copy(jar.quaternion)
      state.returning = jar.position.distanceTo(_edge) < JAR_RETURN_REACH
    } else state.seconds += Math.max(0, dt)
    const back = state.returning ? smooth(state.seconds / Math.max(1e-6, balance.waterJarSettleSeconds)) : 1
    if (back >= 1) state.returning = false
    jar.position.copy(state.position).lerp(_edge, back)
    jar.quaternion.copy(state.quaternion).slerp(_upright, back)
    // a carrier gone mid-dip leaves his figure's stretch in it (`attach`)
    jar.scale.setScalar(1)
    return 'stand'
  }
  state.held = true
  if (bearer.pouring !== null || bearer.placing !== null) {
    // both run in the stand's own frame, where the pot and the plank stand
    if (handJarTo(jar, home, state)) {
      const hand = bearer.handMount?.parent
      hand?.updateWorldMatrix(true, false)
      const grip = hand ? jar.worldToLocal(hand.getWorldPosition(new THREE.Vector3())) : null
      state.grip = grip && grip.length() < JAR_HOLD ? grip : null
    }
    if (bearer.pouring !== null) {
      placePouredJar(jar, state, bearer.pouring)
      return 'pour'
    }
    placeSetDownJar(jar, _edge.set(...SPARE_JAR_LOCAL), bearer.placing ?? 0)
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
 *  given up further off has lost its carrier altogether (a released one brings
 *  it back himself, adultWork.ts `jarHomeward`) and stands there at once. */
const JAR_RETURN_REACH = 2
const _edge = new THREE.Vector3()
const _upright = new THREE.Quaternion()

const _at = new THREE.Vector3()

/** Where the jar is held before the pot, upright, and tipped over it, in the
 *  stand's frame: `ahead` of the carrier's place toward the pot. The LIP is what
 *  is placed; the jar turns about it, so the water falls from one spot. */
export function pouredJar(tip: number, position: THREE.Vector3, quaternion: THREE.Quaternion, lip: THREE.Vector3): void {
  const pot = balance.waterStandPot
  const dx = pot.x
  const dz = pot.z - balance.waterStandReach
  const d = Math.max(1e-6, Math.hypot(dx, dz))
  const held = balance.waterJarPourHold
  const ahead = held.ahead + JAR_RIM + (d - LIP_SHORT - held.ahead - JAR_RIM) * tip
  const up = held.height + JAR_HEIGHT / 2 + (pot.height + LIP_CLEAR - held.height - JAR_HEIGHT / 2) * tip
  lip.set((dx / d) * ahead, up, balance.waterStandReach + (dz / d) * ahead)
  quaternion.setFromAxisAngle(_yAxis, Math.atan2(dx, dz)).multiply(_tilt.setFromAxisAngle(_xAxis, balance.waterJarPourTilt * tip))
  position.set(0, -JAR_HEIGHT / 2, -JAR_RIM).applyQuaternion(quaternion).add(lip)
}
/** How far short of the mouth's middle the lip stands, and how far above the
 *  rim it is at the height of the pour (m). */
const LIP_SHORT = 0.03
const LIP_CLEAR = 0.07
const _yAxis = new THREE.Vector3(0, 1, 0)
const _xAxis = new THREE.Vector3(1, 0, 0)
const _tilt = new THREE.Quaternion()
const _lip = new THREE.Vector3()
const _to = new THREE.Vector3()
const _toTurn = new THREE.Quaternion()

/** Out in front before it comes down: from `from` to `to` on a bow. */
function bowed(jar: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, share: number): void {
  _at.copy(from).lerp(to, SET_DOWN_OUT)
  _at.y = from.y
  const u = 1 - share
  jar.position.copy(from).multiplyScalar(u * u).addScaledVector(_at, 2 * u * share).addScaledVector(to, share * share)
}

/** The jar emptied into the storage pot, in the stand's frame: from `from`
 *  (where it left the crown) to before the pot, tipped over it and upright
 *  again. The set-down starts where this ends. */
export function placePouredJar(jar: THREE.Object3D, from: Pick<JarHandOver, 'position' | 'quaternion'>, progress: number): void {
  pouredJar(pourTip(progress), _to, _toTurn, _lip)
  const over = smooth(progress / POUR_OVER)
  bowed(jar, from.position, _to, over)
  jar.quaternion.slerpQuaternions(from.quaternion, _toTurn, over)
}

/** The emptied jar on its way from before the pot (where the pour left it) onto
 *  its place on the plank, in the stand's frame, standing there from PLACE_DOWN
 *  on. It swings round him at arm's length as he turns, never in past his chest. */
export function placeSetDownJar(jar: THREE.Object3D, to: THREE.Vector3, progress: number): void {
  pouredJar(0, _to, _toTurn, _lip)
  const down = smooth(progress / PLACE_DOWN)
  const reach = balance.waterStandReach
  const from = Math.atan2(_to.x, reach - _to.z)
  const turn = from + (Math.atan2(to.x, reach - to.z) - from) * down
  const out = Math.hypot(_to.x, reach - _to.z)
  const away = out + (Math.hypot(to.x, reach - to.z) - out) * down
  // level at first, then down onto the plank
  const y = _to.y + (to.y - _to.y) * down * down
  jar.position.set(Math.sin(turn) * away, y, reach - Math.cos(turn) * away)
  jar.quaternion.slerpQuaternions(_toTurn, _upright, down)
}
/** How far out toward its goal the path swings before it falls. */
const SET_DOWN_OUT = 0.5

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

/** Where the two hands hold the jar he pours (the jar's own frame, +X his left,
 *  +Z the pot): the steadying hand high on its side, the other under its foot. */
const POUR_HOLD = new THREE.Vector3(0.175, 0.06, -0.03)
const POUR_UNDER = new THREE.Vector3(-0.13, -0.13, -0.08)

/** Where the hands are on a jar he pours (world): the first where it steadied
 *  the jar on the crown, then on its side; the second always under its foot. */
export function pourPoints(jar: THREE.Object3D, state: Pick<JarHandOver, 'grip'>, progress: number): { hold: Vec3; under: Vec3 } {
  jar.updateWorldMatrix(true, false)
  _held.copy(state.grip ?? POUR_HOLD).lerp(POUR_HOLD, smooth(progress / POUR_OVER))
  return { hold: jar.localToWorld(_held).toArray(), under: jar.localToWorld(_at.copy(POUR_UNDER)).toArray() }
}

/** Where the hand is on a jar on its way down (world): where it poured from at
 *  first, on the rim (`jarRimPoint`) once it stands. */
export function setDownPoint(jar: THREE.Object3D, person: { x: number; z: number; yaw: number }, progress: number): Vec3 {
  jar.updateWorldMatrix(true, false)
  const rim = _at.fromArray(jarRimPoint(jar.getWorldPosition(_at), person))
  return jar.localToWorld(_held.copy(POUR_HOLD)).lerp(rim, smooth(progress / PLACE_DOWN)).toArray()
}
const _held = new THREE.Vector3()
