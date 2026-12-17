// Where the river-rim water check reads its bands (work-orders 525, 568).
//
// The drawn river surface runs from the waterline `reach` metres out; past that
// edge the §2.5 panorama carries the same water on. Since the backdrop's rim
// was pushed out to the drawn river's far edge (work-order 1245), that handover
// lies at `distance + reach` along the bank normal — NOT at the plain plate
// radius + 12 the check used to aim at. Measured 31.10.2026 (WebGPU, seed 42):
// the radius lines fell 5.7-7.7 m in front of the player, both inside the drawn
// shallows, and read the bed showing through the 0.94-opaque bank water (step
// 18.7; 8.8 with the drawn water forced opaque) instead of the handover (1.3).
//
// The points lie on the camera's OWN forward line (its position along the
// current), so they project into the picture rather than far off its side.
// Pure and browser-free, so it is unit-tested.

/** Metres the panorama's tucked rim spans before it lies flat at the water
 *  (BACKDROP_DISC_OVERLAP in src/scenes/place/backdrop.ts). */
export const RIM_ZONE_M = 2
/** Metres out from the waterline where the shore froth ends. */
export const FROTH_REACH_M = 3
/** The drawn water's height (−BANK_WATER_DROP). */
export const WATER_Y = -0.25
export const BAND_ROWS_MIN = 4

/**
 * World points of the three band lines, on the camera's forward line.
 * @param river `{ normal, downstream, distance, reach }` from `__placeRiver()`
 * @param camera the camera position `{ x, z }`
 * @returns `{ far, top, bottom, froth }` — far: where the far band stops, as
 *   many metres past the zone as the near band spans, so it stays on the
 *   river short of its far shore; top: the far side of the handover zone;
 *   bottom: the drawn surface's far edge; froth: where the shore froth ends.
 */
export function rimSeamPoints(river, camera) {
  const { normal, downstream, distance, reach } = river
  if (!(reach > 0)) throw new Error('rimSeamPoints: the river reports no drawn reach')
  const along = camera.x * downstream.x + camera.z * downstream.z
  const at = (out, y) => ({ x: normal.x * out + downstream.x * along, y, z: normal.z * out + downstream.z * along })
  const edge = distance + reach
  const span = reach - FROTH_REACH_M
  return {
    far: at(edge + RIM_ZONE_M + span, WATER_Y),
    top: at(edge + RIM_ZONE_M, WATER_Y),
    bottom: at(edge, WATER_Y), froth: at(distance + FROTH_REACH_M, WATER_Y),
  }
}

const CHANNELS = [0, 1, 2]

function colorGradient(rows) {
  const middle = (rows.length - 1) / 2
  const spread = rows.reduce((sum, _, i) => sum + (i - middle) ** 2, 0)
  return CHANNELS.map((channel) => rows.reduce((sum, row, i) => sum + (i - middle) * row[channel], 0) / spread)
}

/** Read the water tone beneath bright streaks by taking the lower tenth of
 *  the residuals after removing the shared screen-space gradient. */
function bandTone(rows, firstRow, gradient) {
  return CHANNELS.map((channel) => {
    const slope = gradient[channel]
    const residuals = rows.map((row, i) => row[channel] - slope * (i + firstRow)).sort((a, b) => a - b)
    const base = residuals[Math.floor(rows.length * 0.1)]
    return (y) => base + slope * y
  })
}

/** Compare the two water surfaces at the same row, then test the intervening
 *  pixels against the tone between them. The sky reflection brightens toward
 *  the horizon even on a continuous sheet of water. Estimate the local gradient
 *  from the far band, where the ripples resolve toward a flat sheet. Apply it
 *  to equal windows on both sides so a near-band streak cannot tilt the fit. */
export function rimColorSteps(captures, margin) {
  const mean = (band) => captures[0][band].map((_, i) => CHANNELS.map((channel) =>
    captures.reduce((sum, capture) => sum + capture[band][i][channel], 0) / captures.length,
  ))
  const farRows = mean('far')
  const nearRows = mean('near')
  const zone = mean('zone')
  const count = Math.min(farRows.length, nearRows.length)
  const last = zone.length - 1
  const midpoint = last / 2
  const farWindow = farRows.slice(-count)
  const gradient = colorGradient(farWindow)
  const farTone = bandTone(farWindow, 1 - margin - count, gradient)
  const nearTone = bandTone(nearRows.slice(0, count), last + margin, gradient)
  const far = farTone.map((tone) => tone(midpoint))
  const near = nearTone.map((tone) => tone(midpoint))
  const step = Math.max(...CHANNELS.map((channel) => Math.abs(far[channel] - near[channel])))
  const zoneStep = Math.max(...CHANNELS.map((channel) => {
    const top = farTone[channel](0)
    const bottom = nearTone[channel](last)
    const deviations = zone.map((row, i) => {
      const progress = last === 0 ? 0.5 : i / last
      return Math.abs(row[channel] - (top + (bottom - top) * progress))
    }).sort((a, b) => a - b)
    return deviations[Math.floor(zone.length * 0.9)]
  }))
  return { far, near, step, zoneStep }
}
