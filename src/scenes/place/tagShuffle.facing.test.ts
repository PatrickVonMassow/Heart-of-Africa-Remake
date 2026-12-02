// THE CHILDREN RUN FACING WHERE THEY RUN (user report 21.10.2026, "Die Kinder
// laufen seitwärts"), replayed at the reported seed in the bambara village,
// whose children play the bank round. When a phase starts (the gather, a run)
// the whole group's way turns at once; the body eases after it at `turnRate`,
// and a group that set off at once ran up to 175° off its body for ~2 m each.

import { describe, expect, it } from 'vitest'
import { balance } from '../../config/balance'
import { claimBodies } from './inhabitantBodies'
import { frame, KID_SCALE, village } from './tagShuffleHarness'

describe('the children run facing where they run', () => {
  it('never runs a child far with its body more than a quarter turn off its travel', () => {
    const v = village('bambara-village', 2694999956)
    const prev = v.children.map((c) => ({ x: c.x, z: c.z }))
    const sideways = v.children.map(() => 0)
    let worst = 0
    let running = 0
    // 160 s covers the first gather (100 s) and the first run after it.
    for (let t = 0; t < 160; t += 1 / 60) {
      frame(v, 1 / 60)
      v.children.forEach((c, i) => {
        const dx = c.x - prev[i].x
        const dz = c.z - prev[i].z
        prev[i] = { x: c.x, z: c.z }
        const d = Math.hypot(dx, dz)
        const travel = Math.atan2(dx, dz)
        const off = Math.abs(Math.atan2(Math.sin(c.facing - travel), Math.cos(c.facing - travel)))
        // A run (over 2.5 m/s) with the body past a quarter turn. Judged as a
        // DISTANCE so a single-frame push of the group separation is no run.
        if (d * 60 > 2.5) running++
        if (d * 60 > 2.5 && off > Math.PI / 2) {
          sideways[i] += d
          worst = Math.max(worst, sideways[i])
        } else sideways[i] = 0
      })
    }
    expect(running).toBeGreaterThan(500)
    expect(worst).toBeLessThan(0.3)
  }, 60_000)

  // Also the walk out of a way round an obstacle that ran out on the clock
  // (point 1424, 0.303 m, the boulder climber at t 80.05 s): it eases round now.
  it('never walks a child far backwards', () => {
    // A walk (over 1 m/s) with the body past three-eighths of a turn off its
    // travel. The roam's rim reflection flipped the walk in one frame and
    // left a child walking backwards for metres.
    const v = village('bambara-village', 2694999956)
    const prev = v.children.map((c) => ({ x: c.x, z: c.z }))
    const backwards = v.children.map(() => 0)
    let worst = 0
    for (let t = 0; t < 160; t += 1 / 60) {
      frame(v, 1 / 60)
      v.children.forEach((c, i) => {
        const dx = c.x - prev[i].x
        const dz = c.z - prev[i].z
        prev[i] = { x: c.x, z: c.z }
        const d = Math.hypot(dx, dz)
        const travel = Math.atan2(dx, dz)
        const off = Math.abs(Math.atan2(Math.sin(c.facing - travel), Math.cos(c.facing - travel)))
        if (d * 60 > 1 && off > (Math.PI * 3) / 4) {
          backwards[i] += d
          worst = Math.max(worst, backwards[i])
        } else backwards[i] = 0
      })
    }
    expect(worst).toBeLessThan(0.3)
  }, 60_000)

  it('limits backward speed when separation pushes a runner away from another child', () => {
    const v = village('bambara-village', 2694999956)
    const dt = 1 / 60
    const walkPace = balance.villageLife.bankGame.walkPace
    const [blocker] = claimBodies(v.set, 1, { fixed: true, scale: KID_SCALE })
    blocker.active = false
    let contact = -1
    let contactPush = 0
    let contactLimitError = Infinity
    let worst = 0
    for (let t = 0; t < 160; t += dt) {
      const prev = v.children.map(({ x, z, nudges }) => ({ x, z, nudges }))
      const steered: { x: number; z: number }[] = []
      frame(v, dt, () => {
        for (const { x, z } of v.children) steered.push({ x, z })
        if (t < 100 || contact !== -1) return
        // A playmate occupies the lane as the runner finishes its stride.
        // Set up the overlap here so changes to the earlier route cannot
        // remove the contact this replay is meant to exercise.
        contact = v.children.findIndex((c, i) => {
          if (c.held || c.pace <= walkPace || c.nudges !== prev[i].nudges) return false
          const fx = Math.sin(c.facing)
          const fz = Math.cos(c.facing)
          const forward = (c.x - prev[i].x) * fx + (c.z - prev[i].z) * fz
          const push = balance.villageLife.separation.maxSpeed * dt
          return forward > walkPace * dt && !v.world.blocked(c.x - fx * push, c.z - fz * push)
        })
        if (contact === -1) return
        const c = v.children[contact]
        blocker.x = c.x + Math.sin(c.facing) * 0.04
        blocker.z = c.z + Math.cos(c.facing) * 0.04
        blocker.active = true
      })
      v.children.forEach((c, i) => {
        if (c.pace <= walkPace || c.held || c.nudges !== prev[i].nudges) return
        const fx = Math.sin(c.facing)
        const fz = Math.cos(c.facing)
        const steeredBack = ((prev[i].x - steered[i].x) * fx + (prev[i].z - steered[i].z) * fz) / dt
        const resolvedBack = ((prev[i].x - c.x) * fx + (prev[i].z - c.z) * fz) / dt
        const limitError = resolvedBack - Math.max(walkPace, steeredBack)
        if (blocker.active && i === contact) {
          contactPush = resolvedBack - steeredBack
          contactLimitError = Math.abs(limitError)
        }
        worst = Math.max(worst, limitError)
      })
      blocker.active = false
    }
    expect(contact).toBeGreaterThanOrEqual(0)
    expect(contactPush).toBeGreaterThan(0)
    expect(contactLimitError).toBeLessThanOrEqual(1e-6)
    expect(worst).toBeLessThanOrEqual(1e-6)
  }, 60_000)
})
