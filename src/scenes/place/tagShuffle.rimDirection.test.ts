import { expect, it } from 'vitest'
import { balance } from '../../config/balance'
import { createTagGame, stepTagGame } from './tagGame'
import { village } from './tagShuffleHarness'

it('keeps the evader moving through the Maasai wall deflection', () => {
  const { world } = village('maasai-village', 4)
  const cfg = balance.villageLife.tag
  const dt = 1 / 60
  // Child 1 and the chaser immediately before the traced turn at 5.95 s.
  // Replay their steering against the same static ground while the chaser
  // stands out the end of its caught beat.
  const game = createTagGame(
    [
      { x: 9.615510716, z: -11.164262881 },
      { x: 10.904329062, z: -6.676647398 },
    ],
    () => 0.5,
    cfg,
  )
  const [runner, chaser] = game.children
  Object.assign(game, { playing: true, chaser: 1, target: 0, pauseFor: 7 * dt })
  Object.assign(runner, {
    heading: -3.379836619,
    facing: -3.682978418,
    evading: true,
    reserve: 0.533,
    press: 'recover',
    edgeSide: 1,
    edgeFor: 2.8,
  })
  const staticWorld = { ...world, occupied: undefined }
  const away = Math.atan2(runner.x - chaser.x, runner.z - chaser.z)
  expect(Math.sin(runner.heading - away)).toBeLessThan(0)

  stepTagGame(game, dt, cfg, staticWorld)

  // The wall really did turn the travelled course across the flee bearing.
  expect(Math.sin(runner.heading - away)).toBeGreaterThan(0)
  expect(runner.edgeFor).toBeGreaterThan(0)

  const walked = runner.walked
  for (let frame = 0; frame < 5; frame++) {
    stepTagGame(game, dt, cfg, staticWorld)
    expect(runner.held).toBe(false)
  }
  expect(runner.walked - walked).toBeGreaterThan(0.1)

  // Once the way out opens, the obstacle commitment can end on this step.
  stepTagGame(game, dt, cfg, { ...staticWorld, blocked: () => false })
  expect(runner.edgeFor).toBe(0)
})
