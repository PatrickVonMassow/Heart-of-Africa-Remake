// The San camp is built of its own dwellings and plan (point 1521): open-fronted
// grass shelters in loose family groups (docs/peoples-1890.md §9, the *scherm*),
// not the Zulu beehive huts in a ring around a kraal.

import { beforeAll, describe, expect, it } from 'vitest'
import { setupGeodata } from '../../test/geodata'
import { SEEDS, sharedLayout } from './layoutHarness'
import { dwellingCircleRadius, unevenBearings } from './layout'
import { GRASS_SHELTER_PEOPLES, REGION_PLACE_STYLES, VILLAGE_PLANS } from './regionStyles'
import { SHELTER, dwellingRoofProfile } from './roofClearance'

beforeAll(async () => {
  await setupGeodata()
})

const RESIDENCE = new Set(['hut', 'box', 'tent', 'shelter'])

describe('San camp dwellings and plan (point 1521)', () => {
  it('maps the San to a dispersed camp of grass shelters, the Zulu to a ring', () => {
    expect(VILLAGE_PLANS.san).toBe('scatter')
    expect(VILLAGE_PLANS.zulu).toBe('ring')
    expect(GRASS_SHELTER_PEOPLES.has('san')).toBe(true)
    expect(GRASS_SHELTER_PEOPLES.has('zulu')).toBe(false)
  })

  it.each(SEEDS)('seed %i: every San residence is a grass shelter, and the chief and trade spot are shelters', (seed) => {
    const layout = sharedLayout('san-village', seed)
    const homes = layout.dwellings.filter((d) => RESIDENCE.has(d.kind))
    expect(homes.length).toBeGreaterThanOrEqual(6)
    expect(homes.every((d) => d.kind === 'shelter')).toBe(true)
    expect(layout.interactives.map((it) => it.shelter)).toEqual([true, true])
    // No kraal fence or other shared enclosure.
    expect(layout.fences).toHaveLength(0)
  })

  it.each(SEEDS)('seed %i: the shelters do not stand on one ring around the centre', (seed) => {
    const homes = sharedLayout('san-village', seed).dwellings.filter((d) => d.kind === 'shelter')
    const dist = homes.map((d) => Math.hypot(d.x, d.z))
    expect(Math.max(...dist) - Math.min(...dist)).toBeGreaterThan(6)
  })

  it.each(SEEDS)('seed %i: the Zulu village keeps its walled huts, no shelters', (seed) => {
    const layout = sharedLayout('zulu-village', seed)
    expect(layout.dwellings.some((d) => d.kind === 'shelter')).toBe(false)
    expect(layout.interactives.some((it) => it.shelter)).toBe(false)
  })

  it('draws uneven bearings that still close the circle', () => {
    let s = 1
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    const b = unevenBearings(rand, 5)
    const gaps = b.slice(1).map((v, i) => v - b[i])
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(1.3)
    expect(b[4] - b[0]).toBeLessThan(Math.PI * 2)
  })

  it('collides a shelter at its body and keeps its half-dome underside', () => {
    const style = REGION_PLACE_STYLES.south
    const d = { kind: 'shelter' as const, x: 0, z: 0, rot: 0, r: SHELTER.r, h: SHELTER.h, floors: 1, door: [0, 0] as [number, number] }
    expect(dwellingCircleRadius(d, style)).toBeGreaterThanOrEqual(SHELTER.r + 0.25)
    const roof = dwellingRoofProfile(d, style)
    expect(roof.underside(0, 0)).toBeCloseTo(SHELTER.h)
    expect(roof.lowest).toBeCloseTo(0)
  })
})
