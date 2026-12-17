// Travel-terrain smooth-shading contract (design.md §3.3, CLAUDE.md §7.1
// pt. 11 "smoothing the geometry of the continent"): the bird's-eye DEM
// relief must shade smooth — per-vertex normals interpolated across faces,
// never per-face facets. The chunk builder and its material live unexported
// inside TravelScene.tsx, so the contract is pinned as a source witness (the
// figures.test.ts precedent): the height-gradient normal derivation and the
// shared indexed vertices must stay, and nothing may opt into flat shading.
// The height field those normals sample is proven C1-smooth in
// src/world/terrain.test.ts — together: smooth field, smooth normals.
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  chunkBaseScale,
  chunkIsCoastal,
  chunkIsMountainous,
  chunkNeedsRefine,
  getTerrainRefine,
  lodSegments,
  refinedSegments,
  resetTerrainRefine,
  setTerrainRefine,
  REFINE_RING_MAX,
  REFINE_SEGMENT_CAP,
} from './terrainLod'
import { BENCH_CONFIGS, BENCH_PHASES, BENCH_SEED } from '../../systems/benchmark'
import { QUALITY_PRESETS } from '../../config/quality'
import { latLonToWorld, RIVERS } from '../../world/geo'
import { densifyRiverAxis } from '../../world/riverProfile'
import { RIVER_WIDTH_DEG } from '../../world/riverWidth'
import { planChunkWindow } from './terrainQueue'
import { buildChunkGeometry, ChunkGeometryBuild, stitchedEdgeHeights } from './TravelScene'
import { createSimpleTravelTerrainMaterial } from './simpleTerrainMaterial'
import { setupGeodata } from '../../test/geodata'

const src = readFileSync(resolve(process.cwd(), 'src/scenes/travel/TravelScene.tsx'), 'utf8')

beforeAll(async () => {
  await setupGeodata()
})

it('keeps terrain colour and fire cues on a Lambert material without a detail normal map', () => {
  const material = createSimpleTravelTerrainMaterial()
  expect(material.type).toBe('MeshLambertNodeMaterial')
  expect(material.colorNode).not.toBeNull()
  expect(material).toHaveProperty('emissiveNode', expect.any(Object))
  expect(material.normalNode).toBeNull()
  material.dispose()
})

describe('travel terrain shading (source witness on the unexported chunk builder)', () => {
  it('uses a single quad for the sea without vertex waves', () => {
    expect(src).toContain('FLAT_WATER_PLANE_GEOMETRY = new THREE.PlaneGeometry(SEA_PLANE_SIZE, SEA_PLANE_SIZE)')
    expect(src).toContain('geometry={simple ? FLAT_WATER_PLANE_GEOMETRY : WATER_PLANE_GEOMETRY}')
  })

  it('no travel-scene material ever opts into flat shading', () => {
    // three.js defaults to smooth (interpolated per-vertex) shading; the pure
    // guard is that the scene never turns flatShading on — which would
    // collapse the central-difference normals below back into hard facets.
    expect(src.includes('flatShading')).toBe(false)
  })

  it('chunk geometry carries explicit smooth normals from the height gradient', () => {
    // Central differences over the margin height grid: one normal per shared
    // vertex, derived from the terrain gradient — interpolated across every
    // face that shares the vertex (the opposite of per-face normals).
    expect(src).toMatch(/const nx = hl - hr/)
    expect(src).toMatch(/const ny = 2 \* step/)
    expect(src).toMatch(/geo\.setAttribute\('normal', new THREE\.BufferAttribute\(normals, 3\)\)/)
  })

  it('keeps the indexed, vertex-sharing mesh (never split into per-face vertices)', () => {
    // toNonIndexed() would duplicate vertices per triangle; with recomputed
    // normals that renders as flat facets even without the flatShading flag.
    expect(src.includes('toNonIndexed')).toBe(false)
    expect(src).toMatch(/geo\.setIndex\(indices\)/)
  })

  it('the far-terrain sheet computes smooth vertex normals on its indexed grid', () => {
    // computeVertexNormals() on an INDEXED grid averages face normals per
    // shared vertex — smooth; on a non-indexed mesh it would be per-face.
    expect(src).toMatch(/geo\.setIndex\(indices\)\s*\n\s*geo\.computeVertexNormals\(\)/)
  })

  it('the chunk loop applies the testable LOD rules (gate wired through, not forked)', () => {
    // The refine gate rides through the memoised probe (terrainLod.ts) — the
    // OR of the coastal and mountain gates, cached per chunk so a crossing
    // never re-probes known ground (docs/perf-driving-hitches.md).
    expect(src).toMatch(/chunkNeedsRefine\(ccx \+ dx, ccz \+ dz\)/)
    expect(src).toMatch(/refinedSegments\(ring, refine, chunkBaseScale\(ccx \+ dx, ccz \+ dz, terrainBaseScale\)\)/)
  })
})

describe('mountain-chunk tessellation gate (silhouette smoothness)', () => {
  // Chunk of a lat/lon point: cx = floor(lon * 10 / 24), cz = floor(-lat * 10 / 24).
  const chunkOf = (lat: number, lon: number): [number, number] => [
    Math.floor((lon * 10) / 24),
    Math.floor((-lat * 10) / 24),
  ]

  it('marks the great massifs and highland scarps as mountainous', () => {
    for (const [name, lat, lon] of [
      ['kilimanjaro', -3.07, 37.35],
      ['ethiopian highlands', 9.5, 38.5],
      ['high atlas', 31.06, -7.91],
    ] as const) {
      const [cx, cz] = chunkOf(lat, lon)
      expect(chunkIsMountainous(cx, cz), name).toBe(true)
    }
  })

  it('leaves the flat basins at base cost', () => {
    for (const [name, lat, lon] of [
      ['sahel plain', 15, 5],
      ['congo basin', -1, 22],
      ['kalahari', -23, 22],
    ] as const) {
      const [cx, cz] = chunkOf(lat, lon)
      expect(chunkIsMountainous(cx, cz), name).toBe(false)
    }
  })

  it('never marks open ocean (bathymetry spans are not mountains)', () => {
    // Deep Atlantic off the west coast: huge sea-floor relief, zero land.
    const [cx, cz] = chunkOf(0, -15)
    expect(chunkIsMountainous(cx, cz)).toBe(false)
  })

  it('doubles a refined near chunk to the pinned floors and never refines far rings', () => {
    // Base LOD unchanged.
    expect(lodSegments(0)).toBe(56)
    expect(lodSegments(3)).toBe(28)
    expect(lodSegments(5)).toBe(20)
    // Refined near rings: 56 -> 112 (one DEM texel ~ 0.21 wu per vertex) and
    // 28 -> 56; the doubling caps at 112 and stops past ring 4.
    expect(REFINE_SEGMENT_CAP).toBe(112)
    expect(REFINE_RING_MAX).toBe(4)
    for (const ring of [0, 1, 2]) expect(refinedSegments(ring, true)).toBe(112)
    for (const ring of [3, 4]) expect(refinedSegments(ring, true)).toBe(56)
    for (const ring of [5, 6]) expect(refinedSegments(ring, true)).toBe(lodSegments(ring))
    // Without a gate the base resolution holds on every ring.
    for (const ring of [0, 3, 5]) expect(refinedSegments(ring, false)).toBe(lodSegments(ring))
  })

  it('a mountainous near chunk gets the doubled segment count end to end', () => {
    const [cx, cz] = chunkOf(-3.07, 37.35) // kilimanjaro at ring 0
    expect(refinedSegments(0, chunkIsMountainous(cx, cz))).toBe(112)
    const [fx, fz] = chunkOf(15, 5) // flat sahel at ring 0
    expect(refinedSegments(0, chunkIsMountainous(fx, fz))).toBe(56)
  })

  it('the coastal gate marks a shoreline chunk and leaves the deep inland alone', () => {
    // Moved to terrainLod.ts with the memoised refine probe — re-pinned here.
    const [ax, az] = chunkOf(31.2, 29.9) // Alexandria: the Mediterranean coast
    expect(chunkIsCoastal(ax, az)).toBe(true)
    const [sx, sz] = chunkOf(23, 10) // central Sahara, no coast for hundreds of km
    expect(chunkIsCoastal(sx, sz)).toBe(false)
  })

  it('chunkNeedsRefine equals the OR of the pure gates and is stable across reads (memo)', () => {
    for (const [lat, lon] of [
      [-3.07, 37.35], // mountainous (kilimanjaro)
      [31.2, 29.9], // coastal (alexandria)
      [15, 5], // neither (sahel plain)
      [0, -15], // open ocean
    ] as const) {
      const [cx, cz] = chunkOf(lat, lon)
      const expected = chunkIsCoastal(cx, cz) || chunkIsMountainous(cx, cz)
      expect(chunkNeedsRefine(cx, cz)).toBe(expected)
      // The memoised second read must return the identical decision.
      expect(chunkNeedsRefine(cx, cz)).toBe(expected)
    }
  })

  // The in-game benchmark (design.md §21.1, F8) prices point 209's refinement
  // on the player's own hardware, so both levers are switchable at runtime.
  // Not player-facing: the benchmark sets them for one config and restores.
  it('the runtime override can switch the refinement off and cap its segments', () => {
    try {
      setTerrainRefine({ enabled: false })
      expect(getTerrainRefine().enabled).toBe(false)
      // Refine off reproduces the pre-209 histogram: every ring at base cost.
      for (const ring of [0, 1, 2, 3, 4]) expect(refinedSegments(ring, true)).toBe(lodSegments(ring))

      resetTerrainRefine()
      setTerrainRefine({ segmentCap: 84 })
      expect(getTerrainRefine().segmentCap).toBe(84)
      for (const ring of [0, 1, 2]) expect(refinedSegments(ring, true)).toBe(84)
      // Below the ring's base resolution the cap must not COARSEN the chunk.
      setTerrainRefine({ segmentCap: 8 })
      expect(refinedSegments(0, true)).toBe(lodSegments(0))
    } finally {
      resetTerrainRefine()
    }
  })

  // WIRING, not just plan: the benchmark's config objects are handed to
  // setTerrainRefine unchanged, so a mis-named key would leave the lever fully
  // ON while the report claimed it off — which is exactly what happened
  // (`{ refine: false }` vs the setter's `enabled`), invisible to a test that
  // only compared the config object with itself. Assert the EFFECT instead.
  it("each benchmark terrain config actually changes what refinedSegments returns", () => {
    try {
      for (const name of ['terrain-refine-off', 'all-off']) {
        resetTerrainRefine()
        const config = BENCH_CONFIGS.find((c) => c.name === name)
        expect(config?.terrain, name).toBeDefined()
        setTerrainRefine(config!.terrain!)
        // Refinement off = the pre-209 histogram: base cost on every ring.
        expect(refinedSegments(0, true), name).toBe(lodSegments(0))
      }
      resetTerrainRefine()
      const cap = BENCH_CONFIGS.find((c) => c.name === 'terrain-cap-84')
      setTerrainRefine(cap!.terrain!)
      expect(refinedSegments(0, true)).toBe(84)
      expect(refinedSegments(0, true)).toBeLessThan(REFINE_SEGMENT_CAP)
    } finally {
      resetTerrainRefine()
    }
  })

  it('resetting restores the shipped defaults exactly', () => {
    setTerrainRefine({ enabled: false, segmentCap: 40 })
    resetTerrainRefine()
    expect(getTerrainRefine()).toEqual({ enabled: true, segmentCap: REFINE_SEGMENT_CAP })
    for (const ring of [0, 1, 2]) expect(refinedSegments(ring, true)).toBe(112)
  })
})

describe('seam stitch: shared-edge height morph (no T-junction crack, point 220)', () => {
  const chunkOf = (lat: number, lon: number): [number, number] => [
    Math.floor((lon * 10) / 24),
    Math.floor((-lat * 10) / 24),
  ]

  it('morphs a fine edge onto the coarse neighbour chord (identity when equal)', () => {
    // edgeSeg === segments: every vertex is its own anchor -> unchanged.
    const anchors = Float32Array.from([1, 2, 5, 3, 4])
    const id = stitchedEdgeHeights(anchors, 4)
    expect(Array.from(id)).toEqual([1, 2, 5, 3, 4])

    // A finer 4-seg edge stitched onto a 2-seg (coarse) neighbour: the two
    // coincident vertices keep the anchor heights, the in-between ones land on
    // the straight chord — exactly what the coarse chunk's linear edge draws.
    const coarse = Float32Array.from([1, 5, 3]) // edgeSeg = 2
    const s = stitchedEdgeHeights(coarse, 4)
    expect(s[0]).toBeCloseTo(1, 12) // corner
    expect(s[2]).toBeCloseTo(5, 12) // shared mid vertex
    expect(s[4]).toBeCloseTo(3, 12) // corner
    expect(s[1]).toBeCloseTo(3, 12) // chord midpoint of (1,5)
    expect(s[3]).toBeCloseTo(4, 12) // chord midpoint of (5,3)
  })

  it('preserves the two edge corners under any morph', () => {
    const coarse = Float32Array.from([7, -2, 9]) // edgeSeg 2
    const s = stitchedEdgeHeights(coarse, 8)
    expect(s[0]).toBeCloseTo(7, 12)
    expect(s[8]).toBeCloseTo(9, 12)
  })

  it('two adjacent chunks at different LOD agree on every shared-edge vertex', async () => {
    // A fine mountain chunk (112 seg) east of which sits a coarse chunk (56).
    const [cx, cz] = chunkOf(-3.07, 37.35) // kilimanjaro relief
    // A meshes fine; its east edge is stitched down to the neighbour's 56.
    const A = buildChunkGeometry(cx, cz, 1, 112, [112, 112, 112, 56])
    // B (east neighbour) meshes coarse; its west edge stays its own 56.
    const B = buildChunkGeometry(cx + 1, cz, 1, 56, [56, 56, 56, 56])
    const pa = A.getAttribute('position').array as Float32Array
    const pb = B.getAttribute('position').array as Float32Array
    const nA = 113
    const nB = 57
    // A east edge vertex i -> i*nA + (nA-1); B west edge vertex k -> k*nB.
    // A vertex 2k coincides with B vertex k along the shared boundary line.
    let maxGap = 0
    for (let k = 0; k <= 56; k++) {
      const ya = pa[(2 * k * nA + (nA - 1)) * 3 + 1]
      const yb = pb[(k * nB) * 3 + 1]
      maxGap = Math.max(maxGap, Math.abs(ya - yb))
    }
    expect(maxGap).toBeLessThan(1e-6)
    A.dispose()
    B.dispose()
  })

  it('the stitch is doing real work: the unstitched fine edge would gap the coarse chord', async () => {
    // Same boundary, but A's east edge left at its own 112 (no morph). Its
    // odd (in-between) vertices follow the true curved terrain, which departs
    // from the coarse neighbour's straight chord — the T-junction the skirt
    // could not always hide once a 112-seg chunk met a 56-seg one.
    const [cx, cz] = chunkOf(-3.07, 37.35)
    const A = buildChunkGeometry(cx, cz, 1, 112, [112, 112, 112, 112]) // unstitched east
    const B = buildChunkGeometry(cx + 1, cz, 1, 56, [56, 56, 56, 56])
    const pa = A.getAttribute('position').array as Float32Array
    const pb = B.getAttribute('position').array as Float32Array
    const nA = 113
    const nB = 57
    let maxOddGap = 0
    for (let k = 0; k < 56; k++) {
      // A odd vertex 2k+1 sits between B vertices k and k+1: compare to the
      // chord the coarse chunk actually renders there (its linear midpoint).
      const yaOdd = pa[((2 * k + 1) * nA + (nA - 1)) * 3 + 1]
      const chord = (pb[(k * nB) * 3 + 1] + pb[((k + 1) * nB) * 3 + 1]) / 2
      maxOddGap = Math.max(maxOddGap, Math.abs(yaOdd - chord))
    }
    // A real, human-visible deviation exists without the stitch (the crack),
    // far exceeding the epsilon the stitched edges meet within.
    expect(maxOddGap).toBeGreaterThan(1e-3)
    A.dispose()
    B.dispose()
  })
})

describe('sliced chunk build (docs/perf-1543-driving-hitches.md)', () => {
  const chunkOf = (lat: number, lon: number): [number, number] => [
    Math.floor((lon * 10) / 24),
    Math.floor((-lat * 10) / 24),
  ]

  it.each([
    { segments: 112, edges: [112, 56, 112, 56] as const, fit: false },
    { segments: 28, edges: [28, 28, 28, 10] as const, fit: true },
  ])('slicing yields the same $segments-segment geometry as a one-shot build', ({ segments, edges, fit }) => {
    const [cx, cz] = chunkOf(-3.07, 37.35)
    const whole = buildChunkGeometry(cx, cz, 1, segments, edges, fit)
    const sliced = new ChunkGeometryBuild(cx, cz, 1, segments, edges, fit)
    // A clock that is always past the deadline: every step does one unit.
    let steps = 0
    while (!sliced.step(0, () => 1)) steps++
    // Height rows (including margins), vertex rows, and the finish.
    expect(steps + 1).toBe((segments + 3) + (segments + 1) + 1)
    const geo = sliced.geometry as NonNullable<typeof sliced.geometry>
    for (const name of ['position', 'normal', 'color', 'splat', 'uv', 'seasonUV']) {
      expect(Array.from(geo.getAttribute(name).array)).toEqual(Array.from(whole.getAttribute(name).array))
    }
    expect(Array.from(geo.getIndex()!.array)).toEqual(Array.from(whole.getIndex()!.array))
    whole.dispose()
    geo.dispose()
  })

  it('a step works until the deadline and then yields', () => {
    const [cx, cz] = chunkOf(-3.07, 37.35)
    const build = new ChunkGeometryBuild(cx, cz, 1, 56, [56, 56, 56, 56])
    let t = 0
    // Each clock read advances 1 ms; deadline 5 → yields after a few units.
    expect(build.step(5, () => t++)).toBe(false)
    expect(build.geometry).toBeNull()
    expect(t).toBeLessThanOrEqual(6)
    while (!build.step(Infinity)) {
      // finish
    }
    expect(build.geometry).not.toBeNull()
    build.geometry?.dispose()
  })
})

describe('low travel terrain base mesh', () => {
  const scale = QUALITY_PRESETS.low.terrainBaseScale

  it('reduces the dry grids and keeps full grids beside the Nile and Lake Victoria', () => {
    expect([0, 3, 5].map((ring) => lodSegments(ring, scale))).toEqual([21, 11, 8])
    expect(QUALITY_PRESETS.medium.terrainBaseScale).toBe(1)
    expect(QUALITY_PRESETS.high.terrainBaseScale).toBe(1)
    for (const [lat, lon, expected] of [[30.04, 31.23, 1], [-1, 33, 1], [23, 15, scale]]) {
      const { x, z } = latLonToWorld(lat, lon)
      expect(chunkBaseScale(Math.floor(x / 24), Math.floor(z / 24), scale)).toBe(expected)
    }
  })

  it('keeps the full grid on both banks of every authored river', () => {
    const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
    for (const river of RIVERS) {
      for (const { lat, lon } of densifyRiverAxis(river.points)) {
        for (const [dLat, dLon] of offsets) {
          const { x, z } = latLonToWorld(lat + dLat * RIVER_WIDTH_DEG, lon + dLon * RIVER_WIDTH_DEG)
          expect(chunkBaseScale(Math.floor(x / 24), Math.floor(z / 24), scale), river.id).toBe(1)
        }
      }
    }
  })

  it.each([
    ...BENCH_PHASES.filter((phase) => !phase.placeId && !phase.drive),
    // A northbound drive starting just south of this chunk boundary crosses
    // into the next window. Price that window as well as the starting one.
    { name: 'savanna-driving next chunk', lat: -2.3, lon: 34 },
  ])('reduces the projected terrain for $name', ({ lat, lon }) => {
    const { x, z } = latLonToWorld(lat, lon)
    const cx = Math.floor(x / 24)
    const cz = Math.floor(z / 24)
    const plan = (factor: number) => planChunkWindow(cx, cz, 6, (dx, dz) =>
      lodSegments(Math.max(Math.abs(dx), Math.abs(dz)), chunkBaseScale(cx + dx, cz + dz, factor)),
    )
    // Two triangles per grid cell and eight per segment around the four skirts.
    const triangles = (factor: number) => plan(factor).reduce(
      (sum, { segments }) => sum + 2 * segments ** 2 + 8 * segments, 0,
    )
    expect(triangles(1)).toBe(352832)
    expect(triangles(scale)).toBeLessThan(230000)
    const job = plan(scale).find((candidate) => candidate.cx === cx && candidate.cz === cz)!
    const geometry = buildChunkGeometry(cx, cz, BENCH_SEED, job.segments, job.edgeSegs, job.fitEdgeAnchors)
    expect(geometry.index!.count / 3).toBe(2 * job.segments ** 2 + 8 * job.segments)
    geometry.dispose()
  })

  it('fits a non-nested 28-segment edge onto every chord of its 10-segment neighbour', () => {
    const fine = buildChunkGeometry(15, 1, BENCH_SEED, 28, [28, 28, 28, 10], true)
    const coarse = buildChunkGeometry(16, 1, BENCH_SEED, 10)
    const a = fine.getAttribute('position')
    const b = coarse.getAttribute('position')
    for (let j = 0; j < 10; j++) {
      const first = Math.round(j * 28 / 10)
      const last = Math.round((j + 1) * 28 / 10)
      for (let i = first; i <= last; i++) {
        const vertex = i * 29 + 28
        const t = (i - first) / (last - first)
        expect(a.getX(vertex)).toBe(b.getX(j * 11))
        expect(a.getY(vertex)).toBeCloseTo(b.getY(j * 11) * (1 - t) + b.getY((j + 1) * 11) * t, 5)
        expect(a.getZ(vertex)).toBeCloseTo(b.getZ(j * 11) * (1 - t) + b.getZ((j + 1) * 11) * t, 5)
      }
    }
    fine.dispose()
    coarse.dispose()
  })
})
