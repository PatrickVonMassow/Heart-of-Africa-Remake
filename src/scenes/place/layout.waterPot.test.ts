// THE STORAGE POT (work-order 1695) stands in front of the water stand's table,
// beside the carrier's place, on every shipped village: a body of its own that
// neither stands in anything else nor takes the ground the errand walks on.

import { beforeAll, expect, it } from 'vitest'
import { balance } from '../../config/balance'
import { setupGeodata } from '../../test/geodata'
import { waterErrandSpots } from './adultWork'
import { insidePlace } from './boundary'
import { resolveMove, standingClear, WALKER_RADIUS, type CircleCollider } from './collision'
import { buildLayout } from './layout'
import { SEEDS, VILLAGES } from './layoutHarness'
import { advancePlaceRoute, buildPlaceNavGrid, findPlaceRoute, navClearBetween, type NavPoint } from './routing'
import { potSpot, tableSpot } from './waterStand'

beforeAll(async () => {
  await setupGeodata()
})

it('stands clear of everything, and the carrier still steps from his waiting spot up to the table', () => {
  const faults: string[] = []
  let stands = 0
  const dry = new Map<string, number[]>()
  const wet = new Set<string>()
  for (const id of VILLAGES.map((p) => p.id)) for (const seed of [...SEEDS, ...Array.from({ length: 6 }, (_, k) => k + 100)]) {
    const l = buildLayout(id, seed)
    if (l.bank && !l.waterPath) faults.push(`${id}@${seed}: a river bank without a water path`)
    if (!l.waterPath) { dry.set(id, [...(dry.get(id) ?? []), seed]); continue }
    wet.add(id)
    if (!l.waterStand) { faults.push(`${id}@${seed}: water path without a stand`); continue }
    stands++
    const standable = (x: number, z: number) =>
      insidePlace(l, x, z, WALKER_RADIUS * 2) && standingClear(l.colliders, x, z, WALKER_RADIUS)
    const spots = waterErrandSpots({ standable }, { waterStand: l.waterStand, waterFoot: l.waterPath.foot })
    if (!spots) { faults.push(`${id}@${seed}: no spots`); continue }
    const pot = potSpot(l.waterStand, spots.carrierSpot)
    const r = balance.waterStandPot.radius
    const body = l.colliders[l.colliders.length - 1] as CircleCollider
    if (body.r !== r) faults.push(`${id}@${seed}: body radius ${body.r}`)
    // both men stand where they would without the pot
    const bare = l.colliders.slice(0, -1)
    const before = waterErrandSpots({ standable: (x, z) => insidePlace(l, x, z, WALKER_RADIUS * 2) && standingClear(bare, x, z, WALKER_RADIUS) }, { waterStand: l.waterStand, waterFoot: l.waterPath.foot })
    if (JSON.stringify(before) !== JSON.stringify(spots)) faults.push(`${id}@${seed}: the pot moves a standing place`)
    // the scene turns the stand by the same spots, so it draws the pot on its body
    if (Math.hypot((body.x ?? 0) - pot.x, (body.z ?? 0) - pot.z) > 1e-9) faults.push(`${id}@${seed}: body off the pot`)
    const others = l.colliders.filter((c) => c !== body && !(c.kind === undefined || c.kind === 'circle' ? c.x === l.waterStand!.x && c.z === l.waterStand!.z : false))
    if (!standingClear(others, pot.x, pot.z, r)) faults.push(`${id}@${seed}: pot in ${JSON.stringify(others.filter((c) => !standingClear([c], pot.x, pot.z, r)))}`)
    for (const f of l.flora) if (Math.hypot(f.x - pot.x, f.z - pot.z) < r + 0.1) faults.push(`${id}@${seed}: plant on the pot`)
    const table = tableSpot(l.waterStand, spots.carrierSpot, standable)
    if (!table) { faults.push(`${id}@${seed}: no table spot`); continue }
    // straight up to the plank from where he waits, and back up from the water
    for (const from of [spots.carrierSpot, l.waterPath.head]) {
      const nav = buildPlaceNavGrid(l, l.colliders, WALKER_RADIUS)
      const me = { ...from }
      const goal = { ...table }
      let route: NavPoint[] | null = null
      for (let k = 0; k < 6000 && Math.hypot(goal.x - me.x, goal.z - me.z) > balance.waterStandTableArrivalRadius; k++) {
        // as the errand's own walk has it: a route only while the line is closed
        const open = navClearBetween(nav, me.x, me.z, goal.x, goal.z)
        if (open) route = null
        else if (!route && k % 60 === 0) route = findPlaceRoute(nav, me, goal)
        if (route) advancePlaceRoute(nav, me, route, 1.2)
        const to = route?.[0] ?? goal
        const d = Math.hypot(to.x - me.x, to.z - me.z) || 1
        const step = Math.min(d, 0.02)
        const [x, z] = resolveMove(l.colliders, me.x + ((to.x - me.x) / d) * step, me.z + ((to.z - me.z) / d) * step, WALKER_RADIUS, [me.x, me.z])
        me.x = x
        me.z = z
      }
      const left = Math.hypot(goal.x - me.x, goal.z - me.z)
      if (left > balance.waterStandTableArrivalRadius) faults.push(`${id}@${seed}: stopped ${left.toFixed(2)} m short`)
    }
  }
  // a village on the water is on it at every seed
  for (const [id, seeds] of dry) if (wet.has(id)) faults.push(`${id}: no water path at seeds ${seeds.join(', ')}`)
  // and these are the villages on the water, so one that loses bank and path everywhere is missed here
  expect([...wet].sort()).toEqual(['bambara-village', 'mandinka-village', 'nubian-village'])
  expect(stands).toBeGreaterThan(20)
  expect(faults.join('\n')).toBe('')
}, 300_000)
