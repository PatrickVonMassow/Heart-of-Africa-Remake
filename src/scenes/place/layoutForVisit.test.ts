import { expect, it } from 'vitest'
import { buildLayout, layoutForVisit } from './layout'

it('reuses the last settlement plan and replaces it when its inputs change', () => {
  const first = layoutForVisit('cairo', 7, 0)
  expect(first).toEqual(buildLayout('cairo', 7))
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
