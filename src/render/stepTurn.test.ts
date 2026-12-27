import { describe, expect, it } from 'vitest'
import { VILLAGER_MOTION as M, VILLAGER_POSE } from '../config/balance'
import { newStepTurn, plantFeet, stepFeet, stepSeconds, stepShape, trackTurn, wrapTurn, type StepTurn } from './stepTurn'

const CFG = VILLAGER_POSE.stepTurn
const STAND = [{ x: 0.09, z: 0 }, { x: -0.09, z: 0 }] as const
const BALL = [{ x: 0, z: 0.12 }, { x: 0, z: 0.12 }] as const
const toe = (f: { x: number; z: number; yaw: number }) => ({ x: f.x + 0.12 * Math.sin(f.yaw), z: f.z + 0.12 * Math.cos(f.yaw) })

interface Frame {
  yaw: number
  feet: StepTurn['feet']
  air: number
}

/** A standing body turned by `total` rad at `rate` rad/s from 0.1 s on (Infinity: at once), then left standing. */
function turn(total: number, rate: number = M.spotTurnRate, hz = 60) {
  const s = newStepTurn()
  plantFeet(s, [{ ...STAND[0], yaw: 0 }, { ...STAND[1], yaw: 0 }])
  const dt = 1 / hz
  let yaw = 0
  const frames: Frame[] = []
  const order: number[] = []
  for (let t = 0; t < 4; t += dt) {
    if (t >= 0.1) yaw += Math.sign(total) * Math.min(Math.abs(total - yaw), rate * dt)
    trackTurn(s, yaw, dt, CFG)
    const was = s.swing?.foot ?? -1
    stepFeet(s, { x: 0, z: 0, yaw, unit: 1 }, STAND, BALL, dt, CFG)
    const air = s.swing?.foot ?? -1
    if (air >= 0 && air !== was) order.push(air)
    frames.push({ yaw, feet: [{ ...s.feet[0] }, { ...s.feet[1] }], air })
  }
  return { s, frames, order }
}

describe('the step turn', () => {
  it('the game\'s spot turn: 180° takes about a second at VILLAGER_MOTION.spotTurnRate, four to six steps at every frame rate, either way round', () => {
    expect(Math.PI / M.spotTurnRate).toBeCloseTo(1.047, 2)
    for (const hz of [10, 30, 60, 120]) {
      for (const way of [1, -1]) {
        const r = turn(way * Math.PI * 0.999, M.spotTurnRate, hz)
        expect(r.s.steps, `${hz} Hz`).toBeGreaterThanOrEqual(4)
        expect(r.s.steps, `${hz} Hz`).toBeLessThanOrEqual(6)
        // the inner foot sets out first and the feet take turns
        expect(r.order[0], `${hz} Hz`).toBe(way > 0 ? 0 : 1)
        for (let k = 1; k < 4; k++) expect(r.order[k], `${hz} Hz step ${k}`).toBe(1 - r.order[k - 1])
      }
    }
  })

  it('45 and 90° step round too, and every turn ends with both feet under the body', () => {
    for (const deg of [45, 90, 180]) {
      const r = turn((deg * Math.PI) / 180 - 1e-3)
      if (deg === 45) expect(r.s.steps).toBe(2)
      if (deg === 90) expect(r.s.steps).toBeLessThanOrEqual(4)
      const end = r.frames[r.frames.length - 1]
      end.feet.forEach((f) => expect(Math.abs(wrapTurn(end.yaw - f.yaw)), `${deg}°`).toBeLessThanOrEqual(CFG.settle))
      expect(end.air).toBe(-1)
    }
  })

  it('a planted foot stays where it is (ankle and ball), and a step turns its foot by at most footMax and the body by at most headingMax', () => {
    for (const rate of [1.5, M.spotTurnRate, 3.6]) {
      for (const hz of [30, 60, 120]) {
        const { frames } = turn(Math.PI * 0.99, rate, hz)
        let slid = 0
        const from: Array<{ yaw: number; body: number } | null> = [null, null]
        for (let k = 1; k < frames.length; k++) {
          const [b, a] = [frames[k], frames[k - 1]]
          for (const i of [0, 1]) {
            if (b.air === i && a.air !== i) from[i] = { yaw: a.feet[i].yaw, body: a.yaw }
            const f = from[i]
            if (a.air === i && b.air !== i && f) {
              expect(Math.abs(wrapTurn(b.feet[i].yaw - f.yaw))).toBeLessThanOrEqual(CFG.footMax + 1e-9)
              // (to the frames the lift and the landing fall into)
              expect(Math.abs(b.yaw - f.body)).toBeLessThanOrEqual(CFG.headingMax + (2 * rate) / hz + 1e-9)
            }
            if (a.air === i || b.air === i) continue
            slid = Math.max(slid, Math.hypot(b.feet[i].x - a.feet[i].x, b.feet[i].z - a.feet[i].z))
            slid = Math.max(slid, Math.hypot(toe(b.feet[i]).x - toe(a.feet[i]).x, toe(b.feet[i]).z - toe(a.feet[i]).z))
          }
        }
        expect(slid, `${rate} rad/s at ${hz} Hz`).toBeLessThan(1e-9)
      }
    }
  })

  it('a slow sway within the trigger moves no foot; a yaw set at once is stepped after', () => {
    const s = newStepTurn()
    plantFeet(s, [{ ...STAND[0], yaw: 0 }, { ...STAND[1], yaw: 0 }])
    for (let t = 0; t < 12; t += 1 / 60) {
      const yaw = 0.35 * Math.sin(0.6 * t)
      trackTurn(s, yaw, 1 / 60, CFG)
      stepFeet(s, { x: 0, z: 0, yaw, unit: 1 }, STAND, BALL, 1 / 60, CFG)
    }
    expect(s.steps).toBe(0)
    const r = turn(0.7, Infinity)
    expect(r.s.steps).toBeGreaterThanOrEqual(2)
    expect(r.s.steps).toBeLessThanOrEqual(4)
  })

  it('turned faster than the feet can step, a planted foot turns about its ball and never lags past twistMax', () => {
    const { frames } = turn(3, 12)
    let pivoted = false
    for (let k = 1; k < frames.length; k++) {
      const [b, a] = [frames[k], frames[k - 1]]
      for (const i of [0, 1]) {
        if (a.air === i || b.air === i) continue
        expect(Math.abs(wrapTurn(b.yaw - b.feet[i].yaw))).toBeLessThanOrEqual(CFG.twistMax + 1e-9)
        if (b.feet[i].yaw !== a.feet[i].yaw) pivoted = true
        expect(Math.hypot(toe(b.feet[i]).x - toe(a.feet[i]).x, toe(b.feet[i]).z - toe(a.feet[i]).z)).toBeLessThan(1e-9)
      }
    }
    expect(pivoted).toBe(true)
  })

  it('turned too fast, a step still turns its foot by at most footMax, the landing frame included', () => {
    const { frames } = turn(3, 12)
    const from = [0, 0]
    let landings = 0
    for (let k = 1; k < frames.length; k++) {
      const [b, a] = [frames[k], frames[k - 1]]
      for (const i of [0, 1]) {
        if (b.air === i && a.air !== i) from[i] = a.feet[i].yaw
        if (a.air !== i || b.air === i) continue
        landings++
        expect(Math.abs(wrapTurn(b.feet[i].yaw - from[i]))).toBeLessThanOrEqual(CFG.footMax + 1e-9)
      }
    }
    expect(landings).toBeGreaterThan(1)
  })

  it('a frame as long as a step still draws the foot in the air before it lands', () => {
    const s = newStepTurn()
    plantFeet(s, [{ ...STAND[0], yaw: 0.6 }, { ...STAND[1], yaw: 0.6 }])
    const dt = stepSeconds(0, CFG)
    let steps = 0
    for (let k = 0; k < 12; k++) {
      const air = s.swing
      trackTurn(s, 0, dt, CFG)
      stepFeet(s, { x: 0, z: 0, yaw: 0, unit: 1 }, STAND, BALL, dt, CFG)
      if (s.steps > steps) expect(air).not.toBeNull()
      steps = s.steps
    }
    expect(steps).toBeGreaterThanOrEqual(2)
  })

  it('a reversal in mid-step carries the foot in the air round without a jump', () => {
    const s = newStepTurn()
    plantFeet(s, [{ ...STAND[0], yaw: 0 }, { ...STAND[1], yaw: 0 }])
    let yaw = 0
    let worst = 0
    for (let t = 0; t < 2; t += 1 / 60) {
      yaw += (t < 0.37 ? 1 : t < 0.9 ? -1 : 0) * (M.spotTurnRate / 60)
      trackTurn(s, yaw, 1 / 60, CFG)
      const was = [{ ...s.feet[0] }, { ...s.feet[1] }]
      stepFeet(s, { x: 0, z: 0, yaw, unit: 1 }, STAND, BALL, 1 / 60, CFG)
      s.feet.forEach((f, i) => (worst = Math.max(worst, Math.hypot(f.x - was[i].x, f.z - was[i].z))))
    }
    // (a quarter-turn step's own fastest frame: ~0.13 over 0.18 s)
    expect(worst).toBeLessThan(0.03)
    s.feet.forEach((f) => expect(Math.abs(wrapTurn(yaw - f.yaw))).toBeLessThanOrEqual(CFG.settle))
  })

  it('a goal carried past 180° off the lift-off in mid-step leaves the foot its way round', () => {
    for (const way of [1, -1]) {
      const s = newStepTurn()
      plantFeet(s, [{ ...STAND[0], yaw: 0 }, { ...STAND[1], yaw: 0 }])
      let yaw = way * 2.9
      let crossed = false
      for (let k = 0; k < 14; k++) {
        if (k > 2) yaw += way * 0.12
        trackTurn(s, yaw, 1 / 120, CFG)
        const was = s.swing && { foot: s.swing.foot, yaw: s.feet[s.swing.foot].yaw }
        stepFeet(s, { x: 0, z: 0, yaw, unit: 1 }, STAND, BALL, 1 / 120, CFG)
        if (!was || s.swing?.foot !== was.foot) continue
        if (Math.abs(s.swing.goal - s.swing.from.yaw) > Math.PI) crossed = true
        expect(way * (s.feet[was.foot].yaw - was.yaw), `frame ${k}`).toBeGreaterThanOrEqual(-1e-9)
      }
      expect(crossed).toBe(true)
    }
  })

  it('the foot is off the ground through the step, its toes hanging as it leaves and level as it lands', () => {
    expect(stepShape(0, CFG)).toEqual({ lift: 0, toes: 0 })
    expect(stepShape(0.5, CFG).lift).toBeCloseTo(1, 9)
    expect(stepShape(0.25, CFG).lift).toBeCloseTo(Math.SQRT1_2 ** CFG.liftPower, 9)
    expect(stepShape(0.25, { ...CFG, liftPower: CFG.liftPower * 2 }).lift).toBeCloseTo(stepShape(0.25, CFG).lift ** 2, 9)
    expect(CFG.liftPower).toBeGreaterThan(2) // leaves and meets the ground softly
    expect(stepShape(0.3, CFG).toes).toBeGreaterThan(stepShape(0.7, CFG).toes)
    expect(stepShape(1, CFG).toes).toBeCloseTo(0, 9)
  })
})
