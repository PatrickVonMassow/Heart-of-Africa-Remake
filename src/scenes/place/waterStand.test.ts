// The water stand as the carrier works at it (work-order 1405): he stands at
// the table, takes the empty jar up while his hand is out at it, and his report
// points from his own shoulder straight into the storage pot.

import { describe, expect, it } from 'vitest'
import { balance } from '../../config/balance'
import { WALKER_RADIUS } from './collision'
import { armAim, armDirection, FILL_CARRY_SIDE, REST_POSE } from '../../render/gesture'
import {
  potSpot,
  potWater,
  pourDrained,
  pourStream,
  pourTip,
  POUR_EMPTY,
  POUR_OVER,
  POUR_STREAM,
  POUR_TIPPED,
  STAND_PLANK_WIDTH,
  aimFromShoulder,
  toFigureFrame,
  SPARE_JAR_LOCAL,
  standToWorld,
  standYaw,
  tableSpot,
  takeEnvelope,
  takePose,
  TAKE_GRAB,
  TAKE_REACHED,
} from './waterStand'

const STAND = { x: 4, z: -3 }

describe('the carrier stands at the table', () => {
  it('steps in from his waiting spot to the table edge, on the same bearing', () => {
    const from = { x: STAND.x + 2.4 * Math.cos(0.7), z: STAND.z + 2.4 * Math.sin(0.7) }
    const at = tableSpot(STAND, from)!
    expect(Math.hypot(at.x - STAND.x, at.z - STAND.z)).toBeCloseTo(balance.waterStandReach, 9)
    expect(Math.atan2(at.z - STAND.z, at.x - STAND.x)).toBeCloseTo(0.7, 9)
  })

  it('names no spot where the table edge is not standable', () => {
    const from = { x: STAND.x + 2.4, z: STAND.z }
    expect(tableSpot(STAND, from, () => false)).toBeNull()
  })
})

describe('the stand frame', () => {
  it('turns its front (local +Z) toward the water path foot', () => {
    const foot = { x: STAND.x - 10, z: STAND.z + 5 }
    const yaw = standYaw(STAND, foot)
    const front = standToWorld(STAND, yaw, [0, 0, 1])
    const d = Math.hypot(foot.x - STAND.x, foot.z - STAND.z)
    expect(front.x - STAND.x).toBeCloseTo((foot.x - STAND.x) / d, 9)
    expect(front.z - STAND.z).toBeCloseTo((foot.z - STAND.z) / d, 9)
  })

  it('keeps the jar on the plank, the storage pot off it and out of the carrier\'s place', () => {
    const r = 0.16
    expect(SPARE_JAR_LOCAL[2] + r).toBeLessThanOrEqual(0.46)
    const pot = balance.waterStandPot
    const gap = Math.hypot(Math.max(0, Math.abs(pot.x) - STAND_PLANK_WIDTH / 2), Math.max(0, pot.z - 0.46))
    expect(gap).toBeGreaterThan(pot.radius)
    // in front of the table, and he reaches his place without touching it
    expect(pot.z).toBeGreaterThan(0.46)
    expect(Math.hypot(pot.x, pot.z - balance.waterStandReach)).toBeGreaterThan(pot.radius + WALKER_RADIUS + balance.waterStandTableArrivalRadius)
  })

  it('names the pot\'s mouth where the pot stands', () => {
    const foot = { x: STAND.x, z: STAND.z + 9 }
    const { x, z, height } = balance.waterStandPot
    expect(potWater(STAND, foot)).toEqual(standToWorld(STAND, standYaw(STAND, foot), [x, height, z]))
    expect(potSpot(STAND, foot)).toEqual({ x: STAND.x + x, z: STAND.z + z })
  })
})

describe('the pour', () => {
  it('tips the jar over the pot and brings it upright again', () => {
    expect([0, POUR_OVER, POUR_TIPPED, POUR_EMPTY, 1].map(pourTip)).toEqual([0, 0, 1, 1, 0])
  })

  it('lets water fall only from a tipped jar, until it is empty', () => {
    for (let p = 0; p <= 1.0001; p += 0.01) {
      const falls = pourStream(p, 0.18)
      if (p <= POUR_STREAM || p > POUR_EMPTY + 0.1) expect(falls, `${p}`).toBeNull()
      if (p > POUR_STREAM + 0.01 && p < POUR_EMPTY) {
        expect(falls, `${p}`).toMatchObject({ top: 0 })
        // it comes over the lip of a jar that is well over
        expect(pourTip(p) * balance.waterJarPourTilt).toBeGreaterThan(0.6)
      }
    }
    expect(pourStream(0.6, 0.18)).toEqual({ top: 0, bottom: 0.18 })
    expect([0, POUR_STREAM, POUR_EMPTY, 1].map(pourDrained)).toEqual([0, 0, 1, 1])
  })
})

describe('the take', () => {
  it('reaches out first, closes on the jar only while the hand is out, then straightens', () => {
    expect(takeEnvelope(0)).toBe(0)
    expect(takeEnvelope(TAKE_REACHED)).toBe(1)
    expect(takeEnvelope(TAKE_GRAB)).toBe(1)
    expect(takeEnvelope(1)).toBe(0)
  })

  it('puts the carrying arm onto the aim at full reach, and leaves it at rest before', () => {
    const aim = { bearing: -0.1, elevation: -0.6 }
    const out = takePose(0.45, aim)
    const arm = out[FILL_CARRY_SIDE]
    const want = armAim(aim.bearing, aim.elevation)
    expect(arm.pitch).toBeCloseTo(want.pitch, 9)
    expect(arm.yaw).toBeCloseTo(want.yaw, 9)
    expect(out.lean).toBeGreaterThan(0)
    expect(takePose(0, aim)[FILL_CARRY_SIDE]).toEqual(REST_POSE[FILL_CARRY_SIDE])
  })
})

describe('the report points at the water', () => {
  // The arm's line from its own shoulder, under a trunk leaning by `lean`,
  // against the target: the closest distance (m).
  const miss = (shoulder: [number, number, number], target: [number, number, number], lean: number) => {
    const a = aimFromShoulder(shoulder, target, lean)
    const d = armDirection(armAim(a.bearing, a.elevation))
    // Rx(lean): the trunk's frame into the figure's.
    const c = Math.cos(lean), s = Math.sin(lean)
    const dir = [d[0], d[1] * c - d[2] * s, d[1] * s + d[2] * c]
    const v = [target[0] - shoulder[0], target[1] - shoulder[1], target[2] - shoulder[2]]
    const along = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]
    return { off: Math.hypot(v[0] - along * dir[0], v[1] - along * dir[1], v[2] - along * dir[2]), along }
  }

  it('aims the arm’s own line through a jar a metre ahead and below', () => {
    const got = miss([0.17, 1.15, 0.03], [0, 0.7, 1], 0)
    expect(got.along).toBeGreaterThan(0)
    expect(got.off).toBeLessThan(1e-9)
  })

  it('takes the trunk’s lean out of the aim', () => {
    for (const lean of [0.03, 0.34]) expect(miss([-0.17, 1.1, 0.05], [0.2, 0.55, 0.9], lean).off).toBeLessThan(1e-9)
  })

  it('reads a world point in the figure’s own frame', () => {
    const yaw = 0.8
    const ahead = toFigureFrame({ x: 1, z: 2, yaw }, { x: 1 + Math.sin(yaw), y: 0.5, z: 2 + Math.cos(yaw) })
    expect(ahead[0]).toBeCloseTo(0, 12)
    expect(ahead[1]).toBe(0.5)
    expect(ahead[2]).toBeCloseTo(1, 12)
  })
})
