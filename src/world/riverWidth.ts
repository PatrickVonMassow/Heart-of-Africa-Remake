// The river half-width in degrees — in its own module (importing only balance)
// because terrain.ts, hydro.ts and many other modules need it and
// terrain→geo→hydro already form an init-time chain (geo shifts places via
// riverDistanceExact at module load); hydro importing terrain closed that into a cycle and left hydro's
// segment index uninitialized. 0.17° is the strictly-scaled base; the factor
// widens for playability (point 136, a user decision — canoe navigation on
// true scale was fiddly). Read at build time; a debug edit applies on reload.
import { balance } from '../config/balance'

export const RIVER_WIDTH_DEG = 0.17 * balance.river.widthFactor

/** Leave room for the narrow shore between the two Lake Albert reaches. */
export function riverHalfWidthAt(lat: number, lon: number): number {
  const { lakeAlbertNorthernJunction, narrowRadiusDeg, widthBlendDeg, narrowWidthFactor } = balance.river.junction
  const dLat = lat - lakeAlbertNorthernJunction.lat
  const dLon = lon - lakeAlbertNorthernJunction.lon
  const outerRadiusDeg = narrowRadiusDeg + widthBlendDeg
  if (Math.abs(dLat) >= outerRadiusDeg || Math.abs(dLon) >= outerRadiusDeg) return RIVER_WIDTH_DEG
  const t = Math.max(0, Math.min(1, (Math.hypot(dLat, dLon) - narrowRadiusDeg) / widthBlendDeg))
  return RIVER_WIDTH_DEG * (narrowWidthFactor + (1 - narrowWidthFactor) * t * t * (3 - 2 * t))
}

/** Weight of the flat channel bed and water surface at Lake Albert's northern shore. */
export function lakeAlbertJunctionBlend(lat: number, lon: number): number {
  const { lakeAlbertNorthernJunction, levelRadiusDeg, levelBlendDeg, levelLatitudeScale, levelLongitudeScale } = balance.river.junction
  const dLat = (lat - lakeAlbertNorthernJunction.lat) * levelLatitudeScale
  const dLon = (lon - lakeAlbertNorthernJunction.lon) * levelLongitudeScale
  const outer = levelRadiusDeg + levelBlendDeg
  if (Math.abs(dLat) >= outer || Math.abs(dLon) >= outer) return 0
  const t = Math.max(0, Math.min(1, (outer - Math.hypot(dLat, dLon)) / levelBlendDeg))
  return t * t * (3 - 2 * t)
}
