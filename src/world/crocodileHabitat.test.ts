// Point 1670: one crocodile-habitat rule for the random event and the drawn
// ambush — rivers, lakes and estuaries yes, coastal and offshore ocean no.
import { beforeAll, describe, expect, it } from 'vitest'
import { crocodileHabitatAt, isEstuaryAt } from './crocodileHabitat'
import { sampleTerrain } from './terrain'
import { eventChance, type EventContext } from '../systems/events'
import { crocodileAllowedAt } from '../scenes/travel/wildlifeBehavior'
import { crocodileNeedsReanchor } from '../scenes/travel/waterEdgeRules'
import { balance } from '../config/balance'
import { setupGeodata } from '../test/geodata'

beforeAll(async () => {
  await setupGeodata()
})

const SEED = 1
const terrainAt = (lat: number, lon: number) => sampleTerrain(lat, lon, SEED).type

const eventCtx = (lat: number, lon: number): EventContext => {
  const terrain = terrainAt(lat, lon)
  return {
    terrain, lat, lon,
    inWater: terrain === 'water' || terrain === 'ocean',
    nearWaterfall: false, wetland: false, protectedByFriends: false,
    regionPredators: [], equipment: {},
  }
}

/** Real places, each sampled through the world's own terrain. */
const CASES: Array<{ name: string; lat: number; lon: number; terrain: string; habitat: boolean }> = [
  { name: 'Lake Victoria (freshwater)', lat: -1, lon: 33, terrain: 'water', habitat: true },
  { name: 'Seaward of the Rosetta Nile mouth (estuary)', lat: 31.55, lon: 30.4, terrain: 'ocean', habitat: true },
  { name: 'Off the Congo mouth inside the estuary', lat: -6.05, lon: 12.15, terrain: 'ocean', habitat: true },
  { name: 'Gulf of Sidra, no river mouth (coastal ocean)', lat: 31, lon: 17.5, terrain: 'ocean', habitat: false },
  { name: 'Off the Congo mouth (offshore)', lat: -6.1, lon: 11.6, terrain: 'ocean', habitat: false },
  { name: 'Mid-Mediterranean (offshore)', lat: 33.5, lon: 20, terrain: 'ocean', habitat: false },
]

describe('shared crocodile habitat (point 1670)', () => {
  for (const c of CASES) {
    it(`${c.name}: habitat ${c.habitat} on the event and the ambush path`, () => {
      expect(terrainAt(c.lat, c.lon)).toBe(c.terrain)
      expect(crocodileHabitatAt(c.terrain, c.lat, c.lon)).toBe(c.habitat)
      // Event path: the random crocodile attack fires only in habitat.
      expect(eventChance('crocodileAttack', eventCtx(c.lat, c.lon)) > 0).toBe(c.habitat)
      // Drawn path: spawn/drag gate and the resting re-anchor agree with it.
      expect(crocodileAllowedAt(c.terrain, c.lat, c.lon)).toBe(c.habitat)
      expect(crocodileNeedsReanchor(c.terrain, c.lat, c.lon)).toBe(!c.habitat)
    })
  }

  it('land is never habitat, even at a river mouth', () => {
    for (const t of ['coast', 'desert', 'savanna', 'jungle', 'mountain']) {
      expect(crocodileHabitatAt(t, 31.45, 30.42), t).toBe(false)
      expect(crocodileAllowedAt(t, 31.45, 30.42), t).toBe(false)
    }
  })

  it('the estuary ends at its calibrated reach from the mouth', () => {
    const r = balance.crocodile.estuaryReachDeg
    expect(isEstuaryAt(-6.05, 12.3 - r * 0.9)).toBe(true)
    expect(isEstuaryAt(-6.05, 12.3 - r * 1.1)).toBe(false)
  })
})
