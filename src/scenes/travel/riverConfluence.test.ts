// Point 1243: at Khartoum the Blue Nile's junction fade was sampled at the two
// ribbon edges only and interpolated linearly across the width, drawing a
// straight-edged wedge. The rendered merge field (piecewise linear between
// the row's column vertices) must track the true per-point fade.
import { describe, it, expect } from 'vitest'
import { RIVERS_DATA } from '../../world/data/rivers'
import { densifyRiverAxis } from '../../world/riverProfile'
import { RIVER_WIDTH_DEG } from '../../world/terrain'
import {
  buildBankIndex,
  buildJuniorPairs,
  mergeFactorAt,
  rowMergeFactors,
  axisCaps,
  RIBBON_COLUMNS,
  type BankAxisSample,
} from './riverBanks'

const KHARTOUM = { lat: 15.62, lon: 32.49 }

function setup() {
  const axes = RIVERS_DATA.map((r) => ({ id: r.id, pts: densifyRiverAxis(r.points) }))
  const samples: BankAxisSample[] = []
  for (const a of axes) {
    const caps = axisCaps(a.pts)
    a.pts.forEach((p, i) => samples.push({
      riverId: a.id, index: i, lat: p.lat, lon: p.lon,
      cap: i === 0 ? caps.first : i === a.pts.length - 1 ? caps.last : undefined,
    }))
  }
  return { axes, index: buildBankIndex(samples), pairs: buildJuniorPairs(axes, RIVER_WIDTH_DEG) }
}

/** Largest gap between the true fade and its column interpolation over the
 *  junction rows of one river (rows within 0.6° of Khartoum). */
function worstInterpolationError(riverId: string, columns: number): number {
  const { axes, index, pairs } = setup()
  const pts = axes.find((a) => a.id === riverId)!.pts
  let worst = 0
  for (let i = 0; i < pts.length; i++) {
    if (Math.hypot(pts[i].lat - KHARTOUM.lat, pts[i].lon - KHARTOUM.lon) > 0.6) continue
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    // Same side vector as the ribbon build (world x = lon, z = -lat).
    let nLat = -(b.lon - a.lon)
    let nLon = b.lat - a.lat
    const inv = RIVER_WIDTH_DEG / (Math.hypot(nLat, nLon) || 1)
    nLat *= inv
    nLon *= inv
    const left = { lat: pts[i].lat - nLat, lon: pts[i].lon - nLon }
    const right = { lat: pts[i].lat + nLat, lon: pts[i].lon + nLon }
    const cols = rowMergeFactors(left, right, columns, riverId, index, RIVER_WIDTH_DEG, pairs)
    for (let s = 0; s <= 64; s++) {
      const t = s / 64
      const x = t * columns
      const c = Math.min(columns - 1, Math.floor(x))
      const interp = cols[c] + (cols[c + 1] - cols[c]) * (x - c)
      const truth = mergeFactorAt(
        left.lat + (right.lat - left.lat) * t, left.lon + (right.lon - left.lon) * t,
        riverId, index, RIVER_WIDTH_DEG, pairs,
      )
      worst = Math.max(worst, Math.abs(interp - truth))
    }
  }
  return worst
}

describe('Khartoum confluence merge field (point 1243)', () => {
  it('the Blue Nile yields to the White Nile and both yield to the Nile', () => {
    const { pairs } = setup()
    expect(pairs.has('blue-nile|white-nile')).toBe(true)
    expect(pairs.has('blue-nile|nile')).toBe(true)
    expect(pairs.has('white-nile|nile')).toBe(true)
  })

  it('edge-only sampling misses the fade across the junction (the old wedge)', () => {
    expect(worstInterpolationError('blue-nile', 1)).toBeGreaterThan(0.4)
  })

  it('the column vertices follow the true fade across every junction row', () => {
    for (const id of ['blue-nile', 'white-nile']) {
      expect(worstInterpolationError(id, RIBBON_COLUMNS)).toBeLessThan(0.2)
    }
  })
})

describe('senior ribbon end (point 1243)', () => {
  it('a junior keeps its water just past the Nile head, where the Nile draws nothing', () => {
    const { axes, index, pairs } = setup()
    const nile = axes.find((a) => a.id === 'nile')!.pts
    const cap = axisCaps(nile).first!
    // A quarter band upstream of the Nile's first row, on its axis line.
    const q = { lat: nile[0].lat + cap.lat * RIVER_WIDTH_DEG * 0.25, lon: nile[0].lon + cap.lon * RIVER_WIDTH_DEG * 0.25 }
    expect(mergeFactorAt(q.lat, q.lon, 'white-nile', index, RIVER_WIDTH_DEG, pairs)).toBe(1)
    // Just inside the head the Nile draws it, and the junior yields.
    const r = { lat: nile[2].lat, lon: nile[2].lon }
    expect(mergeFactorAt(r.lat, r.lon, 'white-nile', index, RIVER_WIDTH_DEG, pairs)).toBe(0)
  })
})
