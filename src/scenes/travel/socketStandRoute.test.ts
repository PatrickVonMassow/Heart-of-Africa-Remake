// Point 1472: the communication drive's stand in front of the Bandiagara
// socket. The talus dressing is drawn per seed; on some seeds a trunk stands on
// the fixed spot and the drive's planner found no route to it. These seeds are
// the measured ones; the chosen stand must route from the downstream arrival.
import { describe, it, expect, beforeAll } from 'vitest'
import { setupGeodata } from '../../test/geodata'
import { buildPlaceNavGrid, findPlaceRoute, navRestrict } from '../place/routing'
import { settlementCollisionRadius } from './settlementEntry'
import { collidableFloraNear } from './TravelScene'
import { sampleTerrain, isBlocked } from '../../world/terrain'
import { worldToLatLon, PLACES, latLonToWorld } from '../../world/geo'
import { FORM_SOCKETS, socketPosition } from '../../world/forms'
import { balance } from '../../config/balance'
import { clearStand, socketStands } from '../../../scripts/verify/communicationRouteCore.mjs'

beforeAll(async () => {
  await setupGeodata()
})

/** The arrival measured in the red run: swimmable floodplain water. */
const ARRIVAL = { x: -38.85370325211086, z: -145.62843680891507 }
const BLOCKED_SEEDS = [26, 61, 70, 72, 85, 93, 96, 144, 231, 275, 465, 740]

/** The planner of scripts/verify/communicationDriver.mjs travelTo, swim allowed. */
function routes(seed: number, target: { x: number; z: number }, tolerance = 0.15): boolean {
  const origin = ARRIVAL
  const reach = Math.hypot(target.x - origin.x, target.z - origin.z) + 5
  const colliders = collidableFloraNear(origin.x, origin.z, seed, reach).map(([x, z, r]) => ({ x: x - origin.x, z: z - origin.z, r }))
  for (const place of PLACES) {
    const p = latLonToWorld(place.lat, place.lon)
    if (Math.hypot(p.x - origin.x, p.z - origin.z) > 2) {
      colliders.push({ x: p.x - origin.x, z: p.z - origin.z, r: settlementCollisionRadius(balance.placeEnterRadius, balance.placeCollisionFactor) })
    }
  }
  const grid = buildPlaceNavGrid({ radius: reach } as Parameters<typeof buildPlaceNavGrid>[0], colliders, 0.6, 1.2, 0.25)
  navRestrict(grid, (x, z) => {
    const p = worldToLatLon(x + origin.x, z + origin.z)
    return !isBlocked(sampleTerrain(p.lat, p.lon, seed).type, p.lat, p.lon)
  })
  const dx = target.x - origin.x, dz = target.z - origin.z, len = Math.hypot(dx, dz)
  return findPlaceRoute(grid, { x: 0, z: 0 }, { x: dx * (1 - tolerance / len), z: dz * (1 - tolerance / len) }, 12) !== null
}

describe('stand in front of the Bandiagara socket', () => {
  const at = socketPosition(FORM_SOCKETS.find((s) => s.id === 'bandiagara-talus')!)
  const socket = latLonToWorld(at.lat, at.lon)

  it('the arrival lies on swimmable water, which is no obstacle', () => {
    const p = worldToLatLon(ARRIVAL.x, ARRIVAL.z)
    const type = sampleTerrain(p.lat, p.lon, BLOCKED_SEEDS[0]).type
    expect(type).toBe('water')
    expect(isBlocked(type, p.lat, p.lon)).toBe(false)
  })

  it.each(BLOCKED_SEEDS)('seed %i: a trunk bars the fixed spot, the chosen stand routes within fit reach', (seed) => {
    expect(routes(seed, { x: socket.x, z: socket.z + 2.5 })).toBe(false)
    const stand = clearStand(socketStands(socket, 2.5, balance.digRadius), collidableFloraNear(socket.x, socket.z, seed, 4))
    expect(stand).not.toBeNull()
    expect(Math.hypot(stand!.x - socket.x, stand!.z - socket.z)).toBeLessThan(balance.digRadius)
    expect(routes(seed, stand!)).toBe(true)
  })
})
