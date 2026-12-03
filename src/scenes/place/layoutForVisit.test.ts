import { expect, it } from 'vitest'
import { buildLayout, layoutForVisit } from './layout'

it('reuses the last settlement plan and replaces it when its inputs change', () => {
  const first = layoutForVisit('cairo', 7, 0)
  expect(first).toEqual(buildLayout('cairo', 7))
  expect(first.playGround).toMatchObject({ radius: 9.5, openness: 0.8, fabric: 1 })
  expect(first.playGround!.x).toBeCloseTo(26.698635366928624, 11)
  expect(first.playGround!.z).toBeCloseTo(8.098942495399498, 11)
  expect(first.playGround!.clearance).toBeCloseTo(10.807398412527728, 11)
  expect(layoutForVisit('cairo', 7, 0)).toBe(first)

  const recalibrated = layoutForVisit('cairo', 7, 1)
  expect(recalibrated).not.toBe(first)
  expect(layoutForVisit('cairo', 7, 1)).toBe(recalibrated)

  const newWorld = layoutForVisit('cairo', 42, 1)
  expect(newWorld).not.toBe(recalibrated)
  expect(newWorld.dwellings).not.toEqual(recalibrated.dwellings)

  expect(layoutForVisit('giza', 42, 1)).not.toBe(newWorld)
  expect(layoutForVisit('cairo', 42, 1)).not.toBe(newWorld)
})

it('rejects writes to the shared plan and nested visit inputs in development', () => {
  const plan = layoutForVisit('cairo', 7, 0)
  expect(() => { plan.spawnZ = 0 }).toThrow(TypeError)
  expect(() => { plan.playGround!.radius = 0 }).toThrow(TypeError)
  expect(() => { plan.dwellings[0].door[0] = 0 }).toThrow(TypeError)
  expect(() => { plan.paths[0].points[0][0] = 0 }).toThrow(TypeError)
  expect(() => { plan.errands.push([0, 0]) }).toThrow(TypeError)
  expect(layoutForVisit('cairo', 7, 0)).toEqual(buildLayout('cairo', 7))
})
