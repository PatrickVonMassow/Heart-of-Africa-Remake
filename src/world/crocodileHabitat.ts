// The crocodile's habitat (design.md §19.16, point 1670): ONE predicate for
// both the random crocodile event (§14) and the drawn ambush in the travel
// scene, so the two rules for one animal can never disagree again. The Nile
// crocodile is a freshwater/estuarine animal: rivers and lakes yes, the
// brackish water just off a river's SEA mouth yes, the open ocean no.

import { seaMouths } from './riverMouths'
import { balance } from '../config/balance'

let mouths: Array<{ lat: number; lon: number }> | null = null

/** Is (lat, lon) on ocean within the estuary reach of a river's sea mouth? */
export function isEstuaryAt(lat: number, lon: number): boolean {
  mouths ??= seaMouths()
  const reach = balance.crocodile.estuaryReachDeg
  return mouths.some((m) => Math.hypot(m.lat - lat, m.lon - lon) <= reach)
}

/** May a crocodile live on a cell of `terrain` at (lat, lon)? River/lake water
 *  everywhere; ocean only inside a sea mouth's estuary; never land. */
export function crocodileHabitatAt(terrain: string, lat: number, lon: number): boolean {
  if (terrain === 'water') return true
  return terrain === 'ocean' && isEstuaryAt(lat, lon)
}
