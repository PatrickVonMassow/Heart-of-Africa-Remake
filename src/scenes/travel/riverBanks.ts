// Bank masking at confluences (design.md §11.3; user-reported artifact): a
// river ribbon renders its foam line along both lateral edges — but where a
// tributary runs into another channel, its edges lie INSIDE the joined water
// and painted "bank lines" across the surface. An edge only counts as a real
// bank when the ground just OUTSIDE it is land; edges whose outside probe
// falls into another channel's band (or a distant loop of the own river) are
// interior water and carry no bank treatment. Pure module so the rule is
// unit-testable without three.

export interface BankAxisSample {
  riverId: string
  /** Running index along the river's densified axis. */
  index: number
  lat: number
  lon: number
  /** Outward unit direction (lat, lon) at an axis END sample: the ribbon is
   *  cut straight there, so no water lies beyond that line (point 1243). */
  cap?: { lat: number; lon: number }
}

/** The outward cap directions for a river's first and last axis samples. */
export function axisCaps(
  pts: ReadonlyArray<{ lat: number; lon: number }>,
): { first?: { lat: number; lon: number }; last?: { lat: number; lon: number } } {
  if (pts.length < 2) return {}
  const unit = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
    const l = Math.hypot(b.lat - a.lat, b.lon - a.lon) || 1
    return { lat: (b.lat - a.lat) / l, lon: (b.lon - a.lon) / l }
  }
  return { first: unit(pts[1], pts[0]), last: unit(pts[pts.length - 2], pts[pts.length - 1]) }
}

/** How far beyond the ribbon edge the land probe sits, in degrees. */
export const BANK_PROBE_DEG = 0.075
/** Own-axis samples this close (in indexes) never count: the own band always
 *  covers the probe around bends, which would mask every curved bank. */
export const SELF_ARC_EXCLUSION = 12

/** Spatial hash over the axis samples: a linear scan per edge probe made the
 *  ribbon build quadratic (~23 s at scene switch); with ±1-cell lookups it is
 *  back in the tens of milliseconds. The cell must be ≥ the band radius so a
 *  ±1 neighbourhood always covers a query. */
type BankIndex = Map<string, BankAxisSample[]>
const BANK_GRID_DEG = 0.25

const cellKey = (lat: number, lon: number) => `${Math.round(lat / BANK_GRID_DEG)},${Math.round(lon / BANK_GRID_DEG)}`

export function buildBankIndex(samples: ReadonlyArray<BankAxisSample>): BankIndex {
  const index: BankIndex = new Map()
  for (const s of samples) {
    const key = cellKey(s.lat, s.lon)
    const cell = index.get(key)
    if (cell) cell.push(s)
    else index.set(key, [s])
  }
  return index
}

// --- Confluence/branch overlap masking (point 233) ---------------------------
// At a junction the two arms used to be drawn as two crossing semi-transparent
// strips: the alpha doubled in the shared region (a dark wedge) and each arm's
// geometric edge ran through the other's water. The junction now reads as ONE
// water body: the SENIOR arm draws the shared region at full opacity, while
// the JUNIOR arm's vertices fade out inside the senior's channel band
// (a per-vertex opacity factor, interpolated across the quads, so the
// hand-over is a smooth crossfade rather than a seam).

/** Merge fade edges, as fractions of the channel half-width. The ribbons are
 *  opaque (point 1243), so a doubled overlap shows no seam, while any fade
 *  past the senior's waterline let sand through as a pale line: the junior
 *  must be fully opaque before the senior's edge. */
const MERGE_FADE_INNER = 0.55
const MERGE_FADE_OUTER = 0.95
/** Distance added per degree a point lies past a senior's ribbon end, and
 *  how far inside that end (fraction of the half-width) the junior is
 *  already back to full water, so no pale sliver opens behind the cut. */
const CAP_OVERSHOOT_GAIN = 12
const CAP_INSET = 0.3

/**
 * Which arm of each junction pair yields (pure, data-driven): a river whose
 * course ENDS on another's band is an arriving tributary, one whose course
 * STARTS on another's band is a distributary branch head — both yield to the
 * river that continues through. Where each river's endpoint lies on the
 * other's band (the three Nile arms share the Khartoum point), the later river in data order
 * yields. Pairs with no junction carry no relation — two channels merely
 * passing near each other never fade. Returns "junior|senior" keys.
 */
export function buildJuniorPairs(
  rivers: ReadonlyArray<{ id: string; pts: ReadonlyArray<{ lat: number; lon: number }> }>,
  bandDeg: number,
): Set<string> {
  const minDist = (p: { lat: number; lon: number }, pts: ReadonlyArray<{ lat: number; lon: number }>) => {
    let best = Infinity
    for (const q of pts) best = Math.min(best, Math.hypot(q.lat - p.lat, q.lon - p.lon))
    return best
  }
  const joinsOther = (a: (typeof rivers)[number], b: (typeof rivers)[number]) =>
    minDist(a.pts[a.pts.length - 1], b.pts) < bandDeg || minDist(a.pts[0], b.pts) < bandDeg
  const out = new Set<string>()
  for (let i = 0; i < rivers.length; i++) {
    for (let j = i + 1; j < rivers.length; j++) {
      const a = rivers[i]
      const b = rivers[j]
      const aJoins = joinsOther(a, b)
      const bJoins = joinsOther(b, a)
      if (aJoins && !bJoins) out.add(`${a.id}|${b.id}`)
      else if (bJoins && !aJoins) out.add(`${b.id}|${a.id}`)
      else if (aJoins && bJoins) out.add(`${b.id}|${a.id}`) // tie: later data order yields
    }
  }
  return out
}

const sstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Per-vertex merge opacity factor: 0 deep inside a senior partner's channel
 * band (that arm draws the shared water once), 1 outside every senior band,
 * smooth in between. `juniorPairs` comes from buildJuniorPairs; a river that
 * is senior (or unrelated) at a point always keeps 1.
 */
export function mergeFactorAt(
  lat: number,
  lon: number,
  selfId: string,
  index: BankIndex,
  bandDeg: number,
  juniorPairs: ReadonlySet<string>,
): number {
  const ci = Math.round(lat / BANK_GRID_DEG)
  const cj = Math.round(lon / BANK_GRID_DEG)
  let dmin = Infinity
  // A senior draws nothing beyond its straight-cut ribbon end, so a point past
  // its cap line is outside its water however close the end sample is — the
  // juniors keep that water (point 1243: the hole at the Nile's Khartoum head).
  // The overshoot grows the distance steeply but continuously, so the column
  // interpolation sees no step.
  const beyond = new Map<string, number>()
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      for (const s of index.get(`${ci + di},${cj + dj}`) ?? []) {
        if (!s.cap) continue
        const e = (lat - s.lat) * s.cap.lat + (lon - s.lon) * s.cap.lon + bandDeg * CAP_INSET
        if (e > 0) beyond.set(s.riverId, Math.max(beyond.get(s.riverId) ?? 0, e))
      }
    }
  }
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const cell = index.get(`${ci + di},${cj + dj}`)
      if (!cell) continue
      for (const s of cell) {
        if (s.riverId === selfId || !juniorPairs.has(`${selfId}|${s.riverId}`)) continue
        const d = Math.hypot(s.lat - lat, s.lon - lon) + CAP_OVERSHOOT_GAIN * (beyond.get(s.riverId) ?? 0)
        if (d < dmin) dmin = d
      }
    }
  }
  return sstep(bandDeg * MERGE_FADE_INNER, bandDeg * MERGE_FADE_OUTER, dmin)
}

/** Quads across the ribbon width (point 1243). With only the two edge
 *  vertices, a junior arm's merge factor was interpolated linearly from one
 *  bank to the other: at Khartoum the Blue Nile's far half stayed
 *  half-transparent and its near half alpha-doubled the White Nile, a
 *  straight-edged wedge. Columns let the per-vertex fade follow the senior
 *  band's curved boundary. */
export const RIBBON_COLUMNS = 12

/**
 * Merge factors at the RIBBON_COLUMNS + 1 vertices of one ribbon row, from
 * the left edge (t = 0) to the right edge (t = 1), linear in lat/lon.
 */
export function rowMergeFactors(
  left: { lat: number; lon: number },
  right: { lat: number; lon: number },
  columns: number,
  selfId: string,
  index: BankIndex,
  bandDeg: number,
  juniorPairs: ReadonlySet<string>,
): number[] {
  const out: number[] = []
  for (let c = 0; c <= columns; c++) {
    const t = c / columns
    out.push(mergeFactorAt(
      left.lat + (right.lat - left.lat) * t,
      left.lon + (right.lon - left.lon) * t,
      selfId, index, bandDeg, juniorPairs,
    ))
  }
  return out
}

/**
 * True when the probe point just outside a ribbon edge lies inside another
 * channel's water band — the edge is interior to the joined water body.
 */
export function edgeIsInterior(
  probeLat: number,
  probeLon: number,
  selfId: string,
  selfIndex: number,
  index: BankIndex,
  bandDeg: number,
): boolean {
  const ci = Math.round(probeLat / BANK_GRID_DEG)
  const cj = Math.round(probeLon / BANK_GRID_DEG)
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const cell = index.get(`${ci + di},${cj + dj}`)
      if (!cell) continue
      for (const s of cell) {
        if (s.riverId === selfId && Math.abs(s.index - selfIndex) <= SELF_ARC_EXCLUSION) continue
        if (Math.hypot(s.lat - probeLat, s.lon - probeLon) < bandDeg) return true
      }
    }
  }
  return false
}
