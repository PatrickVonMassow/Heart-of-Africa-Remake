// Terrain chunk LOD rules (design.md §3.3, CLAUDE.md §7.1 pt. 11): extracted
// from TravelScene so the near-ring refinement gates are unit-testable
// (terrainShading.test.ts — the floraStreaming.ts precedent).
//
// The DEM texel is 0.025 deg = 0.25 world units; the base LOD samples a chunk
// at 0.43-1.2 wu per vertex, which re-quantizes the C1-smooth bicubic
// elevation field into polyline folds — the "angular mountains" report. The
// shading is already smooth (central-difference vertex normals), so the
// remaining facets are the SILHOUETTE class: only finer tessellation rounds
// them. Mirroring the accepted coastal doubling, a near chunk with real
// mountain relief doubles its segments (capped): the inner rings (≤ 2) then
// sample mountains at ~1 texel, rings 3–4 at half their base spacing, while the
// flat basins keep the base cost.

import { worldToLatLon } from '../../world/geo'
import { elevationAt, landFractionAt } from '../../world/geodata'
import { lakeContains } from '../../world/hydro'
import { lakeDistance, riverDistance } from '../../world/geoIndex'
import { RIVER_WIDTH_DEG } from '../../world/riverWidth'

/** Chunk edge length in world units — must match TravelScene.tsx (and
 *  Wildlife.tsx, which duplicates it the same way). */
const CHUNK_SIZE = 24

/** Base mesh resolution per chunk by Chebyshev ring distance. */
export function lodSegments(ring: number, baseScale = 1): number {
  const full = ring <= 2 ? 56 : ring <= 4 ? 28 : 20
  return Math.round(full * baseScale)
}

/** Ring limit and cap for the near-ring quality doubling (coastal and
 *  mountainous chunks): 112 segments = 0.21 wu per vertex, just under one
 *  DEM texel — finer would re-sample interpolation, not data. */
export const REFINE_RING_MAX = 4
export const REFINE_SEGMENT_CAP = 112

/**
 * Runtime overrides for the two refinement levers, so the in-game benchmark
 * (design.md §21.1, F8) can price point 209's near-ring refinement on the
 * player's own hardware. NOT player-facing options and not persisted: the
 * benchmark sets them for one config and restores the defaults afterwards.
 * A changed override changes the chunk geometry KEYS, so the next window plan
 * rebuilds — no extra invalidation needed.
 */
let refineEnabled = true
let refineSegmentCap = REFINE_SEGMENT_CAP

interface TerrainRefineOverride {
  enabled: boolean
  segmentCap: number
}

export function setTerrainRefine(override: Partial<TerrainRefineOverride>): void {
  if (override.enabled !== undefined) refineEnabled = override.enabled
  if (override.segmentCap !== undefined) refineSegmentCap = Math.max(1, Math.floor(override.segmentCap))
}

export function getTerrainRefine(): TerrainRefineOverride {
  return { enabled: refineEnabled, segmentCap: refineSegmentCap }
}

/** Back to the shipped defaults (the benchmark's restore path). */
export function resetTerrainRefine(): void {
  refineEnabled = true
  refineSegmentCap = REFINE_SEGMENT_CAP
}

/**
 * Segments for a chunk after the near-ring quality gates. `refine` is the
 * OR of the per-chunk gates (coast-crossing, mountainous); either doubles
 * the base resolution once — never twice — and only inside the near rings.
 */
export function refinedSegments(ring: number, refine: boolean, baseScale = 1): number {
  const base = lodSegments(ring, baseScale)
  if (!refineEnabled || !refine || ring > REFINE_RING_MAX) return base
  // A cap below the base resolution would COARSEN the chunk instead of
  // refining it — the refinement never makes a chunk cheaper than its ring.
  return Math.max(base, Math.min(refineSegmentCap, base * 2))
}

// point 209: a chunk straddling the sea coast gets a finer mesh, so the smooth
// vector shoreline (terrain.ts derives the near-coast land fraction from the
// vector signed distance) is not re-quantized to blocky steps by the coarse
// LOD vertex spacing. Detected cheaply from the raster land mask at a 5x5 grid
// — a mix of sea and land in the chunk means the coast crosses it.
export function chunkIsCoastal(cx: number, cz: number): boolean {
  const x0 = cx * CHUNK_SIZE
  const z0 = cz * CHUNK_SIZE
  let sea = false
  let land = false
  for (let iz = 0; iz <= 4; iz++) {
    for (let ix = 0; ix <= 4; ix++) {
      const { lat, lon } = worldToLatLon(x0 + (ix / 4) * CHUNK_SIZE, z0 + (iz / 4) * CHUNK_SIZE)
      if (landFractionAt(lat, lon) < 0.5) sea = true
      else land = true
      if (sea && land) return true
    }
  }
  return false
}

/** A chunk peaking above this is mountain terrain (terrain.ts MOUNTAIN_M). */
const MOUNTAIN_CHUNK_PEAK_M = 1600
/**
 * Land-relief span (meters) above which a chunk reads as mountainous. A 2.4
 * deg chunk is large, so the span accumulates: measured over the whole world
 * grid, 250 m marks 78 % of land chunks, 400 m marks 60 %, 600 m 45 %. 400
 * keeps every massif and the valley scarps (Atlas, Kilimanjaro, Ethiopian
 * highlands, the Nile valley) while the flat basins (Sahel, Congo, Kalahari)
 * stay at base cost.
 */
export const MOUNTAIN_CHUNK_RELIEF_M = 400

/**
 * Whether a chunk carries mountain relief that would visibly step at the
 * base LOD. Probed on the same cheap 5x5 grid as the coastal gate, from the
 * real (bicubic, seed-independent) elevation — the identical value
 * sampleTerrain().elevation carries. Pure sea-floor spans are bathymetry
 * under the ocean plane, never mountains.
 */
export function chunkIsMountainous(cx: number, cz: number): boolean {
  const x0 = cx * CHUNK_SIZE
  const z0 = cz * CHUNK_SIZE
  let min = Infinity
  let max = -Infinity
  for (let iz = 0; iz <= 4; iz++) {
    for (let ix = 0; ix <= 4; ix++) {
      const { lat, lon } = worldToLatLon(x0 + (ix / 4) * CHUNK_SIZE, z0 + (iz / 4) * CHUNK_SIZE)
      const e = elevationAt(lat, lon)
      if (e < min) min = e
      if (e > max) max = e
    }
  }
  if (max <= 0) return false
  return max > MOUNTAIN_CHUNK_PEAK_M || max - Math.max(min, 0) > MOUNTAIN_CHUNK_RELIEF_M
}

/**
 * The OR of the two near-ring refine gates, memoised per chunk in a module
 * map: both probes are pure per chunk and seed-independent (raster/DEM reads),
 * but cost ~25 samples each — and the crossing loop used to re-probe ~80
 * chunks every crossing even over long-known ground, a measurable slice of
 * the crossing burst (docs/perf-driving-hitches.md). Bounded: cleared
 * wholesale once it exceeds a long drive's worth of booleans.
 */
const refineCache = new Map<string, boolean>()
const REFINE_CACHE_MAX = 20000
export function chunkNeedsRefine(cx: number, cz: number): boolean {
  const key = `${cx},${cz}`
  const hit = refineCache.get(key)
  if (hit !== undefined) return hit
  const refine = chunkIsCoastal(cx, cz) || chunkIsMountainous(cx, cz)
  if (refineCache.size >= REFINE_CACHE_MAX) refineCache.clear()
  refineCache.set(key, refine)
  return refine
}

// The ribbon and lake sheets follow the continuous terrain field. Coarsening
// across their carved banks can connect dry vertices over the water. Keep the
// existing grid anywhere water can reach, with a pad for the full grid's
// largest triangle (1.2 wu per side, 0.17 degrees along the diagonal).
const WATER_PROBE_STEPS = 6
const WATER_PROBE_REACH = Math.SQRT2 * CHUNK_SIZE / (10 * 2 * WATER_PROBE_STEPS)
const WATER_MESH_PAD = 0.17
const waterChunkCache = new Map<string, boolean>()

function probeInlandWater(cx: number, cz: number): boolean {
  const centre = worldToLatLon((cx + 0.5) * CHUNK_SIZE, (cz + 0.5) * CHUNK_SIZE)
  if (lakeContains(centre.lat, centre.lon)) return true
  const shoreReach = WATER_MESH_PAD + WATER_PROBE_REACH
  const riverReach = RIVER_WIDTH_DEG + shoreReach
  for (let iz = 0; iz <= WATER_PROBE_STEPS; iz++) {
    for (let ix = 0; ix <= WATER_PROBE_STEPS; ix++) {
      const { lat, lon } = worldToLatLon(
        (cx + ix / WATER_PROBE_STEPS) * CHUNK_SIZE,
        (cz + iz / WATER_PROBE_STEPS) * CHUNK_SIZE,
      )
      if (riverDistance(lat, lon, riverReach, 2) < riverReach ||
          lakeDistance(lat, lon, shoreReach, 2) < shoreReach) return true
    }
  }
  return false
}

export function chunkBaseScale(cx: number, cz: number, scale: number): number {
  if (scale === 1) return 1
  const key = `${cx},${cz}`
  let wet = waterChunkCache.get(key)
  if (wet === undefined) {
    wet = probeInlandWater(cx, cz)
    if (waterChunkCache.size >= REFINE_CACHE_MAX) waterChunkCache.clear()
    waterChunkCache.set(key, wet)
  }
  return wet ? 1 : scale
}
