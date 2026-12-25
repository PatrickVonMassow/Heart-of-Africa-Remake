import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { armAim, REST_POSE } from './gesture'
import {
  aimHead,
  contactCrouch,
  CROUCH_GAIN_MIN,
  CROUCH_MAX,
  unsquashHead,
  CONTACT_LEAN_MAX,
  contactLean,
  contactWantsLean,
  holdsPosedReach,
  leastLean,
  nextRelease,
  searchDeepBend,
  gestureArmEuler,
  hangToward,
  HANGING_ROLL_KEEP,
  kneelLegs,
  solveTwoBone,
} from './figureRig'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

describe('two-bone IK puts the hand on the target', () => {
  it('reaches a target in range with the elbow bent toward the pole', () => {
    const s = v(0.17, 1.1, 0)
    const t = v(0.2, 0.75, 0.3)
    const { upper, fore, reached } = solveTwoBone(s, t, 0.23, 0.27, v(0.5, -0.4, -1))
    expect(reached).toBe(true)
    const hand = s.clone().addScaledVector(upper, 0.23).addScaledVector(fore, 0.27)
    expect(hand.distanceTo(t)).toBeLessThan(1e-6)
    // The elbow sits behind the straight shoulder-to-hand line (pole is back).
    const elbow = s.clone().addScaledVector(upper, 0.23)
    expect(elbow.z).toBeLessThan(s.z + (t.z - s.z) * ((elbow.y - s.y) / (t.y - s.y)))
  })

  it('reaches a target in range that lies straight along the pole', () => {
    const s = v(0, 0, 0)
    const t = v(0, 0, 0.3)
    const { upper, fore, reached } = solveTwoBone(s, t, 0.2, 0.2, v(0, 0, -1))
    expect(reached).toBe(true)
    const hand = s.clone().addScaledVector(upper, 0.2).addScaledVector(fore, 0.2)
    expect(hand.distanceTo(t)).toBeLessThan(1e-6)
  })

  it('a target on the shoulder itself folds the arm flat, never NaN', () => {
    const { upper, fore, reached } = solveTwoBone(v(0, 0, 0), v(0, 0, 0), 0.2, 0.2, v(0, 0, -1))
    expect(reached).toBe(true)
    for (const c of [upper.x, upper.y, upper.z, fore.x, fore.y, fore.z]) expect(Number.isFinite(c)).toBe(true)
    expect(upper.clone().add(fore).length()).toBeLessThan(1e-9)
  })

  it('inside the inner limit the arm folds flat, continuous with the boundary', () => {
    const s = v(0, 0, 0)
    const hand = (d: number) => {
      const r = solveTwoBone(s, v(0, -d, 0), 0.23, 0.27, v(0, 0, -1))
      return s.clone().addScaledVector(r.upper, 0.23).addScaledVector(r.fore, 0.27)
    }
    // the inner limit is |0.23 − 0.27| = 0.04: just outside and just inside
    // put the hand at the same place, not half a metre apart
    expect(hand(0.0401).distanceTo(hand(0.039))).toBeLessThan(0.005)
    expect(hand(0.02).length()).toBeCloseTo(0.04, 6)
  })

  it('points straight at a target out of reach', () => {
    const r = solveTwoBone(v(0, 1, 0), v(0, 1, 2), 0.2, 0.2, v(0, 0, -1))
    expect(r.reached).toBe(false)
    expect(r.upper.z).toBeCloseTo(1)
  })
})

describe('the contact lean', () => {
  const pivot = v(0, 0.7, 0)
  const fwd = v(0, 0, 1)
  it('leans in just enough for a target just out of reach in front', () => {
    const s = v(0.17, 1.1, 0)
    const t = v(0.17, 0.75, 0.45)
    const lean = contactLean(s, t, 0.5, pivot, fwd)
    expect(lean).toBeGreaterThan(0)
    expect(lean).toBeLessThanOrEqual(CONTACT_LEAN_MAX)
  })
  it('never leans for a target behind, in reach, or far beyond a contact', () => {
    expect(contactLean(v(0.17, 1.1, 0), v(0.17, 0.75, -0.45), 0.5, pivot, fwd)).toBe(0)
    expect(contactLean(v(0.17, 1.1, 0), v(0.17, 0.8, 0.2), 0.5, pivot, fwd)).toBe(0)
    expect(contactLean(v(0.17, 1.1, 0), v(0.17, 1.1, 2), 0.5, pivot, fwd)).toBe(0)
  })
  it('still asks for a lean where the one-pivot lean falls short, so a deeper bend may try', () => {
    // low in front of the feet: further than CONTACT_LEAN_MAX about one pivot
    // brings the shoulder, but within CONTACT_LEAN_REACH of the arm's reach
    const s = v(0.12, 0.65, 0.1)
    const t = v(0.2, 0.15, 0.18)
    const p0 = v(0, 0.35, 0)
    expect(contactLean(s, t, 0.42, p0, fwd)).toBe(0)
    expect(contactWantsLean(s, t, 0.42, p0, fwd)).toBe(true)
  })
  it('asks for no lean where contactLean refuses one by its limits', () => {
    expect(contactWantsLean(v(0.17, 1.1, 0), v(0.17, 0.75, -0.45), 0.5, pivot, fwd)).toBe(false)
    expect(contactWantsLean(v(0.17, 1.1, 0), v(0.17, 0.8, 0.2), 0.5, pivot, fwd)).toBe(false)
    expect(contactWantsLean(v(0.17, 1.1, 0), v(0.17, 1.1, 2), 0.5, pivot, fwd)).toBe(false)
    expect(contactWantsLean(v(0.17, 1.1, 0), v(0.17, 0.75, 0.45), 0.5, pivot, fwd)).toBe(true)
  })
  it('searches the deep bend for a wanted contact, but not for one under a steadied head load', () => {
    const base = { lean: 0, wants: true, posedReach: false, grab: false, steadying: false }
    expect(searchDeepBend(base)).toBe(true)
    expect(searchDeepBend({ ...base, steadying: true })).toBe(false)
    expect(searchDeepBend({ ...base, posedReach: true })).toBe(false)
    expect(searchDeepBend({ ...base, wants: false })).toBe(false)
    // what the one-pivot lean or a lunge asked for is searched as before
    expect(searchDeepBend({ ...base, wants: false, lean: 0.2, steadying: true })).toBe(true)
    expect(searchDeepBend({ ...base, wants: false, grab: true, posedReach: true })).toBe(true)
  })
  it('takes the least lean that reaches, else the one that comes nearest', () => {
    const leans = [0.05, 0.1, 0.15, 0.2]
    expect(leastLean(leans, (l) => 0.12 - l)).toBe(0.15)
    expect(leastLean(leans, (l) => 0.5 - l)).toBe(0.2)
    // a bend that only moves the hand away keeps the trunk upright
    expect(leastLean(leans, (l) => 0.1 + l)).toBe(0)
    // without `nearest` a bend that never reaches keeps the trunk upright
    expect(leastLean(leans, (l) => 0.5 - l, false)).toBe(0)
    expect(leastLean(leans, (l) => 0.12 - l, false)).toBe(0.15)
  })
  it('holds a pose’s reach while it reaches and while its release eases back', () => {
    const leans = [0.05, 0.1, 0.15, 0.2]
    const unreachable = (l: number) => 0.5 - l
    const bend = (reach: boolean, releasing: [number | null, number | null]) =>
      leastLean(leans, unreachable, !holdsPosedReach(reach, releasing))
    // an active reach and a reach releasing on either arm keep the trunk upright
    expect(bend(true, [null, null])).toBe(0)
    expect(bend(false, [0, null])).toBe(0)
    expect(bend(false, [null, 1])).toBe(0)
    // once the release has faded out an ordinary contact bends nearest again
    expect(bend(false, [null, null])).toBe(0.2)
  })
  it('ends a reach’s release when an arriving touch takes the arm over', () => {
    const at = { releasing: null, reach: undefined, lastReach: null, arrive: false, clipsOn: true }
    // a reach given up starts releasing at its last value, and carries on
    const started = nextRelease({ ...at, lastReach: 0.6 })
    expect(started).toBe(0.6)
    expect(nextRelease({ ...at, releasing: started })).toBe(0.6)
    // a touch arriving on the releasing arm drops the stale release target,
    // also on the very frame the reach is given up
    expect(nextRelease({ ...at, releasing: started, arrive: true })).toBeNull()
    expect(nextRelease({ ...at, lastReach: 0.6, arrive: true })).toBeNull()
    // a reach on the arm owns it too; without clips nothing releases
    expect(nextRelease({ ...at, releasing: started, reach: 0.4 })).toBeNull()
    expect(nextRelease({ ...at, lastReach: 0.6, clipsOn: false })).toBeNull()
  })
})

describe('gestures keep their aim; the resting arm hangs like a person’s', () => {
  it('a pointing arm (raised) keeps its exact Euler', () => {
    const a = armAim(0.4, 0.3)
    const e = gestureArmEuler(a)
    expect([e.x, e.y, e.z]).toEqual([a.pitch, a.yaw, a.roll])
    expect(e.order).toBe('YXZ')
  })
  it('the primitive’s wide resting splay is narrowed', () => {
    const e = gestureArmEuler(REST_POSE.left)
    expect(e.z).toBeCloseTo(REST_POSE.left.roll * HANGING_ROLL_KEEP)
  })
  it('hangToward turns a hanging bone onto a direction in its parent’s frame', () => {
    const parent = new THREE.Quaternion().setFromAxisAngle(v(0, 1, 0), 0.7)
    const dir = v(0.3, -0.5, 0.8).normalize()
    const q = hangToward(dir, parent)
    const world = v(0, -1, 0).applyQuaternion(q).applyQuaternion(parent)
    expect(world.distanceTo(dir)).toBeLessThan(1e-6)
  })
})

describe('kneeling', () => {
  it('lays the shin back along the ground with the knee down', () => {
    const k = kneelLegs(0.31, 0.036)
    expect(k.thigh).toBeLessThan(0)
    // Thigh forward by |thigh|, shin turned back by thigh + 90°: horizontal.
    expect(k.thigh + k.shin).toBeCloseTo(Math.PI / 2)
    expect(k.hipY).toBeCloseTo(0.036 + 0.31 * Math.cos(-k.thigh))
  })
})

describe('the head stays round through a squat', () => {
  it('a squashed, leaning, stooped chain leaves the head unsheared', () => {
    const squash = new THREE.Group()
    squash.scale.set(1, 0.7, 1)
    const chain = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone(), new THREE.Bone()]
    chain[1].rotation.set(0.35, 0.4, 0) // the lean and the turn
    chain[2].rotation.set(0.42, 0, 0) // the elder's stoop
    chain[3].rotation.set(-0.19, 0, 0)
    const head = new THREE.Bone()
    squash.add(chain[0])
    chain.forEach((b, i) => i > 0 && chain[i - 1].add(b))
    chain[3].add(head)
    unsquashHead(head, chain, 0.7)
    squash.updateMatrixWorld(true)
    // a unit sphere on the head stays a unit sphere: every axis keeps length 1
    // and they stay perpendicular
    const e = head.matrixWorld.elements
    const ax = [v(e[0], e[1], e[2]), v(e[4], e[5], e[6]), v(e[8], e[9], e[10])]
    for (const a of ax) expect(a.length()).toBeCloseTo(1, 6)
    expect(ax[0].dot(ax[1])).toBeCloseTo(0, 6)
    expect(ax[1].dot(ax[2])).toBeCloseTo(0, 6)
    // no snap at the threshold: a barely squashed head is oriented like an
    // unsquashed one
    head.quaternion.identity()
    unsquashHead(head, chain, 0.999)
    const nearly = head.quaternion.clone()
    head.quaternion.identity()
    unsquashHead(head, chain, 1)
    expect(nearly.angleTo(head.quaternion)).toBeLessThan(0.02)
    // and no squat leaves it untouched
    expect(head.scale.y).toBe(1)
    expect(head.quaternion.equals(new THREE.Quaternion())).toBe(true)
  })

  it('composes with the head\'s own turn: none at no squash, its world twist kept under one', () => {
    const chain = [new THREE.Bone(), new THREE.Bone()]
    chain[1].rotation.set(0.3, 0, 0)
    chain[0].add(chain[1])
    const head = new THREE.Bone()
    chain[1].add(head)
    const own = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0.5, 0))
    head.quaternion.copy(own)
    unsquashHead(head, chain, 1)
    expect(head.quaternion.angleTo(own)).toBeLessThan(1e-6)
    unsquashHead(head, chain, 0.7)
    chain[0].updateMatrixWorld(true)
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()))
    // the world turn about y survives (the gaze's yaw), the pitch is undone
    expect(Math.atan2(fwd.x, fwd.z)).toBeGreaterThan(0.3)
    expect(Math.abs(fwd.y)).toBeLessThan(1e-6)
  })
})

describe('the squat correction keeps the head facing where the body turns', () => {
  it('a chain turned 90° about y keeps that turn on the squashed head', () => {
    const squash = new THREE.Group()
    squash.scale.set(1, 0.9, 1)
    const chain = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone(), new THREE.Bone()]
    chain[1].rotation.set(0, Math.PI / 2, 0)
    chain[2].rotation.set(0.3, 0, 0)
    const head = new THREE.Bone()
    squash.add(chain[0])
    chain.forEach((b, i) => i > 0 && chain[i - 1].add(b))
    chain[3].add(head)
    unsquashHead(head, chain, 0.9)
    squash.updateMatrixWorld(true)
    const e = head.matrixWorld.elements
    // the head's forward (+z) points where the turned body faces (+x), level
    const fwd = v(e[8], e[9], e[10]).normalize()
    expect(fwd.x).toBeCloseTo(1, 5)
    expect(Math.abs(fwd.y)).toBeLessThan(1e-5)
  })
})

describe('the contact crouch', () => {
  it('takes the least flex that reaches, the same every call, never bouncing', () => {
    // shortfall shrinks as the hips drop: reached from 0.4 rad on
    const short = (c: number) => 0.2 - c * 0.5
    const first = contactCrouch(short)
    expect(first).toBeCloseTo(0.4, 9)
    for (let i = 0; i < 5; i++) expect(contactCrouch(short)).toBe(first)
    expect(contactCrouch(() => -1)).toBe(0)
    // out of reach at every flex: no squat for a hand no crouch helps
    expect(contactCrouch(() => 1)).toBe(0)
    expect(contactCrouch((c) => 0.5 + c)).toBe(0)
    // a low contact just beyond reach: the flex that comes closest
    expect(contactCrouch((c) => 0.5 - 0.4 * Math.min(c, 0.6))).toBeCloseTo(0.6, 9)
    // a gain below CROUCH_GAIN_MIN keeps the shallower flex
    expect(contactCrouch((c) => 0.5 - CROUCH_GAIN_MIN * 0.5 * c)).toBe(0)
    expect(contactCrouch((c) => (c >= CROUCH_MAX - 1e-9 ? 0.1 : 0.5))).toBe(CROUCH_MAX)
  })
})

describe('the head aimed over neck and head', () => {
  const FACE = v(0, 0, 1)
  /** A chest, neck and head rolled by `roll` in all, aimed ahead; the head's world turn. */
  const aimed = (roll: number, neckShare: number, weight: number, level: number, yaw = 0) => {
    const turn = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
    const [chest, neck, head] = [turn(0, 0, roll / 2), turn(0, 0, roll / 4), turn(0, 0, roll / 4)]
    aimHead(chest, neck, head, v(Math.sin(yaw), 0, Math.cos(yaw)), neckShare, weight, level)
    return chest.multiply(neck).multiply(head)
  }
  const rollOf = (q: THREE.Quaternion) => new THREE.Euler().setFromQuaternion(q, 'YXZ').z

  it('takes out exactly its share of the roll, however neck and head split it', () => {
    for (const neckShare of [0, 0.3, 0.5, 1]) {
      expect(rollOf(aimed(0.4, neckShare, 1, 0))).toBeCloseTo(0.4, 6)
      expect(rollOf(aimed(0.4, neckShare, 1, 0.5))).toBeCloseTo(0.2, 6)
      expect(rollOf(aimed(0.4, neckShare, 1, 1))).toBeCloseTo(0, 6)
      expect(rollOf(aimed(0.4, neckShare, 0.5, 0.5))).toBeCloseTo(0.3, 6)
    }
  })

  it('the neck takes its share of the turn and the head the rest', () => {
    for (const neckShare of [0, 0.3, 1]) {
      const [neck, head] = [new THREE.Quaternion(), new THREE.Quaternion()]
      aimHead(new THREE.Quaternion(), neck, head, v(Math.sin(0.6), 0, Math.cos(0.6)), neckShare, 0.5, 1)
      const still = new THREE.Quaternion()
      expect(neck.angleTo(still)).toBeCloseTo(0.3 * neckShare, 6)
      expect(head.angleTo(still)).toBeCloseTo(0.3 * (1 - neckShare), 6)
    }
  })

  it('neck and head each take their share of a roll out', () => {
    const roll = (z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, z, 'YXZ'))
    for (const neckShare of [0, 0.3, 1]) {
      const [neck, head] = [roll(0.1), roll(0.1)]
      aimHead(roll(0.2), neck, head, v(0, 0, 1), neckShare, 0.5, 1)
      expect(neck.angleTo(roll(0.1 - 0.2 * neckShare))).toBeCloseTo(0, 6)
      expect(head.angleTo(roll(0.1 - 0.2 * (1 - neckShare)))).toBeCloseTo(0, 6)
    }
  })

  it('turns the face onto the wanted direction, level or not', () => {
    for (const level of [0, 1]) {
      const face = FACE.clone().applyQuaternion(aimed(0.2, 0.4, 1, level, 0.6))
      expect(face.distanceTo(v(Math.sin(0.6), 0, Math.cos(0.6)))).toBeLessThan(1e-6)
    }
  })
})
