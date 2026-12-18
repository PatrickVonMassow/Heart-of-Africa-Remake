// Verdicts of the two travel-panorama capture checks (polish-panorama,
// section travel-panorama-capture). Pure so a unit test can prove that an
// EMPTY capture fails as empty and an INVERTED band fails as inverted —
// neither may read as a mere threshold miss (point 523).

/** Bottom-quarter opacity bar of the leave capture (point 227). */
export const LEAVE_OPAQUE_MIN = 0.7
/** Pixels the west-placed magenta probe must show looking west (point 90). */
export const COMPASS_WEST_MIN = 200

/**
 * @param {{ frac: number, opaqueAny: number } | null} band bottom-quarter
 *   opaque fraction and the opaque fraction of the WHOLE band
 */
export function leaveCaptureVerdict(band) {
  if (!band) return { ok: false, detail: 'no maasai capture' }
  const nums = `bottom-quarter opaque ${band.frac.toFixed(3)}, whole band opaque ${band.opaqueAny.toFixed(3)}`
  if (band.opaqueAny === 0) return { ok: false, detail: `EMPTY capture (nothing drawn) — ${nums}` }
  return { ok: band.frac > LEAVE_OPAQUE_MIN, detail: nums }
}

/** @param {number} west magenta px looking west @param {number} east looking east */
export function compassVerdict(west, east) {
  const nums = `west ${west}px, east ${east}px`
  if (west === 0 && east === 0) return { ok: false, detail: `EMPTY: probe absent from the band — ${nums}` }
  if (east >= COMPASS_WEST_MIN && east > west) return { ok: false, detail: `INVERTED: the west probe shows east — ${nums}` }
  return { ok: west > COMPASS_WEST_MIN && east < west / 10, detail: nums }
}

/**
 * Nile water bar (point 1502), calibrated from recorded totals: every
 * non-empty capture of nubian-village summed >= 0.0028 (low 0.0010/0/0.0002/
 * 0.0016 on main fe6570d, typical 0.008-0.015), the defect signature is
 * exactly 0. The old bar 0.003 sat on the low reading; 0.001 keeps a ~2.8x
 * margin below it and still fails a band with no water. Calibratable.
 */
export const NILE_TOTAL_MIN = 0.001

/** @param {number[] | null} fractions per-sector water fractions */
export function nileVerdict(fractions) {
  if (!fractions) return { ok: false, detail: 'no capture fractions' }
  const total = fractions.reduce((a, b) => a + b, 0)
  const max = Math.max(...fractions)
  const nums = `sectors ${fractions.map((x) => x.toFixed(4)).join('/')}, total ${total.toFixed(4)}`
  if (total === 0) return { ok: false, detail: `NO WATER in the band — ${nums}` }
  return { ok: total > NILE_TOTAL_MIN && max > total * 0.3 && Math.min(...fractions) >= 0, detail: nums }
}
