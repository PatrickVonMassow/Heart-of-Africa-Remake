import { expect, it, vi } from 'vitest'
import { CHILD_MOTION, shuffleWindows } from '../../../scripts/verify/childMotionMetric.mjs'
import { mulberry32 } from '../../world/noise'
import * as separation from './inhabitantBodies'
import { frame, sample, village, type Track } from './tagShuffleHarness'

it.each([
  { place: 'maasai-village', cadenceSeed: 16, dtFloor: 0.024, jitter: 0.076 },
  { place: 'cairo', cadenceSeed: 104, dtFloor: 0.012, jitter: 0.155 },
])('runner separation does not add tread time at $place', ({ place, cadenceSeed, dtFloor, jitter }) => {
  const solve = separation.separateGroup
  const run = (withLimit: boolean) => {
    const v = village(place, 2972259115)
    if (place === 'cairo') {
      // Isolate the tag round to reproduce the short tread on this cadence.
      v.set.bodies.splice(v.bodies.length)
      v.others.step = () => {}
    }
    const rand = mulberry32(cadenceSeed)
    const paths: Track[][] = v.children.map(() => [])
    const spy = vi.spyOn(separation, 'separateGroup')
    spy.mockImplementation((set, bodies, dt, cfg, world, limits) =>
      solve(set, bodies, dt, cfg, world, withLimit ? limits : undefined),
    )
    try {
      for (let i = 0; i < 1200; i++) {
        frame(v, Math.min(0.1, dtFloor + rand() * jitter))
        sample(v, paths)
      }
    } finally {
      spy.mockRestore()
    }
    return paths
  }

  const unrestricted = run(false)
  const limited = run(true)
  for (const window of [CHILD_MOTION, CHILD_MOTION.short]) {
    const control = shuffleWindows(unrestricted, window)
    const result = shuffleWindows(limited, window)
    expect(result.seconds).toBeGreaterThan(200)
    expect(result.badSeconds).toBeLessThanOrEqual(control.badSeconds + 1e-6)
    expect(result.worstShare).toBeLessThanOrEqual(control.worstShare + 1e-6)
  }
})
