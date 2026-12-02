import { expect, it } from 'vitest'
import { balance } from '../../config/balance'
import { separateChildren } from './childSeparation'
import { bodyRadiusOf } from './inhabitantBodies'
import { village } from './tagShuffleHarness'

it('clears two constrained runners at the Cairo playground rim in one frame', () => {
  const v = village('cairo', 2972259115, 2)
  const [runner, playmate] = v.children
  const { x, z, radius } = v.ground
  const dt = 0.075
  const cfg = balance.villageLife.separation
  const contact = 2 * bodyRadiusOf(cfg, v.bodies[0]) - cfg.slop
  const gap = () => Math.hypot(runner.x - playmate.x, runner.z - playmate.z)
  const rim = z - radius + 0.02

  // Stage a contact on the seeded ground. Both runners have already used
  // their backward allowance on the steering step across each other's path.
  Object.assign(playmate, { x: x - 0.26, z: rim + 0.11, facing: 0, pace: 3.8 })
  Object.assign(runner, { x: x + 0.13, z: rim + 0.04, facing: Math.PI, pace: 3.8 })
  expect(gap()).toBeGreaterThan(contact)
  expect(v.world.blocked(runner.x, runner.z)).toBe(false)
  expect(v.world.blocked(playmate.x, playmate.z)).toBe(false)
  const before = v.children.map(({ x, z, nudges }) => ({ x, z, nudges }))
  Object.assign(runner, { x, z: rim + 0.2 })
  Object.assign(playmate, { x, z: rim })

  expect(gap()).toBeCloseTo(0.2)
  expect(v.world.blocked(runner.x, runner.z)).toBe(false)
  expect(v.world.blocked(playmate.x, playmate.z)).toBe(false)

  separateChildren(v.set, v.bodies, v.children, before, dt, v.world, v.bank)

  expect(gap()).toBeGreaterThanOrEqual(contact - 1e-6)
  expect(runner.z).toBeLessThanOrEqual(rim + 0.2 + 1e-6)
  expect(playmate.z).toBeGreaterThanOrEqual(rim - 1e-6)
  expect(v.world.blocked(runner.x, runner.z)).toBe(false)
  expect(v.world.blocked(playmate.x, playmate.z)).toBe(false)
  expect(v.children.map((c) => c.nudges)).toEqual([0, 0])
})
