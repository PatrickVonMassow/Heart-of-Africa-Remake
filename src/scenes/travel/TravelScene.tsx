// Bird's-eye travel view (design.md §2): 3D terrain around the player,
// top-down oriented movement, camera following from above. Visuals: TSL sky
// dome, sun with soft shadows, animated ocean, instanced biome vegetation.

import { registerDiagnosisVariant } from '../../render/diagnosisRender'
import type { DiagnosisLever } from '../../systems/lowDiagnosis'

import { registerRangedCaster, updateRangedCasters } from '../../render/shadowCasterRange'
import { CASCADE_SELECT_PRIORITY, updateCascadeSkip } from '../../render/cascadeSkip'
import { monumentGlyph, villageGlyph, type GlyphPart } from '../../render/placeMarkerGlyphs'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { addAfterEffect, addEffect, useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { TalusSocket } from './TalusSocket'
import { FieldSphinx } from '../../render/sphinxProbe'
import * as THREE from 'three/webgpu'
import {
  attribute,
  float,
  mix,
  mx_fractal_noise_float,
  normalMap,
  normalWorldGeometry,
  positionWorld,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl'
import { travelBlockedAt, useGame } from '../../state/store'
import {
  useUi,
  effectiveShadows,
  effectiveShadowResolution,
  effectiveTerrainRefine,
  effectiveSimpleSea,
  effectiveSimpleTravelTerrain,
  effectiveTerrainBuildBudgetMs,
  effectiveTerrainBuildSliced,
  effectiveTerrainBaseScale,
  effectiveFloraFogFactor,
  effectiveFloraDensity,
  effectiveFloraMeshScale,
  effectiveFloraCastShadow,
  effectiveFigureLimbSegments,
  effectiveHorizonMaps,
} from '../../state/ui'
import { balance, START_YEAR, TRAVELLER_LOOK } from '../../config/balance'
import {
  PLACES,
  landmarkLabelHiddenByMapPoint,
  latLonToWorld,
  placeById,
  placeDiscovered,
  worldToLatLon,
  type PlaceDef,
} from '../../world/geo'
import { mapPointGlyphHiddenByLandmark } from '../../systems/economy'
import {
  enterHintName,
  settlementCollisionRadius,
  settlementColliders,
  settlementEnterCandidate,
} from './settlementEntry'
import { bindTravelSpace } from './travelSpace'
import { isBlocked, sampleTerrain, type TerrainType } from '../../world/terrain'
import { REFINE_RING_MAX, chunkBaseScale, chunkNeedsRefine, refinedSegments, setTerrainRefine } from './terrainLod'
import {
  drainSlicedQueue,
  newSlicedDrainState,
  orderChunkJobs,
  planChunkWindow,
  predictedNextCenter,
  retainSlicedBuilds,
  type ChunkJob,
  type SliceBuild,
} from './terrainQueue'
import { lakeDistance, riverDistance } from '../../world/geoIndex'
import { communicationRockSite, ROCK_DRESSING_CLEARANCE, ROCK_VILLAGE_ID } from '../../world/communicationRock'
import { LAKES } from '../../world/data/lakes'
import { CULTURAL_LANDMARKS, ELEPHANT_GRAVEYARD, MOUNTAINS, NATURAL_SITES, WATERFALLS } from '../../world/data/landmarks'
import { consumeTouchLook, consumeTouchPinch, moveAxes, onKeyPress, wheelTargetsScene } from '../../systems/input'
import { resolveTravelMove } from '../../systems/movement'
import { CURRENT_WEATHER, nileFloodAt, okavangoFloodAt, seasonalSnowAt, sunDimFactor } from '../../systems/season'
import { crownCollapse, drynessFromTint, FLORA_COLOR_LIFT, groundSprout, seasonTintNode, wetGroundColor, wetGroundRoughness } from '../../render/seasonTint'
import { seasonalSnowNode, setSeasonalSnow } from '../../render/seasonalSnow'
import { bloodGroundColor, bloodGroundRoughness, groundStainMask } from '../../render/groundStains'
import { burnEmberEmissive, burnScarColor, burnScarMask } from './burnScarNode'
import { RiversAndLakes } from './Rivers'
import { NILE_FLOOD, waterSurfaceY } from './waterSurface'
import { seasonFieldGreens, seasonFieldTintAt, seasonFieldTintAttrNode, seasonFieldTintNode, seasonFieldUV, updateSeasonField } from '../../render/seasonField'
import { capturePanorama, hasPanoramaCapture } from './panoramaCapture'
import { CAMERA_OFFSET, TRAVEL_CAMERA_FOV_DEG, followAt, followPose, southReachShift, stepFollow, type FollowState } from './followCamera'
import {
  NATURAL_SITES_GROUP,
  PANORAMA_BAND_BY_KIND,
  PANORAMA_CHUNK_RADIUS,
  panoramaCaptureFar,
  panoramaCaptureHideNames,
  panoramaCaptureReady,
} from './panoramaMath'
import {
  updateTrailPoint,
  canoeDragPose,
  CANOE_TRAIL_FAR,
  CANOE_DRAG_LEN,
  type TrailPoint,
} from './canoeDrag'
import { SWIM_IMMERSION, travellerPose } from './travellerPose'
import { inReedBelt, solidDressingAllowed } from './waterEdgeRules'
import { chunkOffsetsByDistance, floraAmortiseMaxStep, floraChunkRange, floraFillBatchSize, floraFogFar, floraInSpawnCircle, floraKeptAtDensity, floraShouldRebuild, floraSpawnRadius } from './floraStreaming'
import { farTerrainColor } from './farColor'
import { FIGURE_LIMBS, TRAVELLER_PACK } from '../../render/figures'
import { FIGURE_STATURE } from '../../render/figureBody'
import { gaitCadence, gaitPhase } from '../../render/fauna'
import { Figure } from '../place/placeFigure'
import { FigureLookContext, LimbDetailContext } from '../place/placeFigureContext'
import { useFigureLook } from '../place/useFigureLook'
import { SunHelmet } from '../place/castHats'
import { getStrings, useStrings } from '../../i18n'
import { SkyDome } from '../../render/sky'
import { useSceneSun } from '../../render/sceneSun'
import { horizonShadeNode, horizonSkyOcclusionNode, setHorizonMapsWanted, setHorizonSun } from '../../render/horizonMaps'
import { TRAVEL_SKY } from '../../render/skyPresets'
import { createWaterMaterial } from '../../render/water'
import { SEA_PLANE_SEGMENTS, SEA_PLANE_SIZE, seaPlaneOrigin } from '../../render/seaPlaneLattice'
import { buildErraticBoulder } from '../../render/flora'
import { buildVegetationGeometry, CROWN_SPECIES, type VegetationGeometry } from './floraGeometry'
import { buildGraveyardRemains, graveyardLayout, type GraveyardLayout } from '../../render/graveyardRemains'
import { buildRockTemples } from '../../render/abuSimbel'
import { buildMeroePyramids, buildGizaPyramids, buildStoneCity, buildRockChurches, buildCoastalRuins,
  buildStelae,
  buildCastles,
  buildCliffDwellings,
  buildCrater,
  buildVolcano,
  buildDelta,
  buildDeltaWater,
  buildWetland,
} from '../../render/landmarks'
import { mulberry32, hashChunk } from '../../world/noise'
import { PERF, maxFrameMs, recordBurst, recordCpuFrame, recordFrame, resetPerf } from './perfProbe'
import { closeFrameWindow, markFrameWork, resetFrameWindow, takeFrameLedger } from '../../systems/longFrame'
import { lowSceneWarming } from '../../render/lowPipelineWarmup'
import { useTimedFrame } from '../../render/useTimedFrame'
import { markInstancesForUpload } from '../../render/instanceUpload'
import { Climate } from './Climate'
import { FRAME_EDGE_MARGIN, pointOnScreen, setFrameVisibilityTest } from './frameVisibility'
import { FLORA_SPECIES, type FloraSpecies } from './floraSpecies'
import { ActorLabels } from '../ActorLabels'
import { markActor } from '../actorLabelSource'
import { RegionBorders } from './RegionBorders'
import { Wildlife } from './Wildlife'
import { collidableAnimalsNear } from './wildlifeCollision'
import { UNSTUCK_KEY_CODE, UNSTUCK_KEY_LABEL, escapeOutcome, findFreeSpot, newStallState, stuckHintDue, updateStall } from '../../systems/unstuck'

import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { releaseCascadeShadowMaps, type CascadedShadowNode } from '../../render/shadowRelease'

/** The bird's-eye traveller's own collision radius, in world units. */
const TRAVEL_PLAYER_RADIUS = 0.5

/**
 * The escape values are calibrated for the walking scale of a settlement
 * (metres); on the continent map one second of movement is `travelSpeed` world
 * units instead of `placeWalkSpeed` metres, so the lengths are scaled by that
 * ratio and "half a step of progress" keeps its meaning in both views.
 */
function travelScale(): number {
  return balance.travelSpeed / Math.max(1e-3, balance.placeWalkSpeed)
}

/**
 * The circles the bird's-eye traveller collides with around (x,z) — the large
 * flora, the wildlife and the settlement footprints (design.md §11/§19). The
 * settlement circles stay ONE-WAY, so a traveller who already stands inside one
 * is never pushed out of it.
 *
 * `reach` is how far from (x,z) the returned set is COMPLETE, in world units: a
 * caller that only steps one frame's distance needs a step's worth, one that may
 * PLACE the traveller further out must ask for its own radius (work-order 610).
 * Sampled once at the player and used over a wider ring, the set silently omits
 * whatever stands out there, and the search lands him on a tree nobody looked at.
 */
function travelObstacles(x: number, z: number, seed: number, reach: number): Array<[number, number, number]> {
  const out = collidableFloraNear(x, z, seed, reach + TRAVEL_PLAYER_RADIUS)
  for (const a of collidableAnimalsNear(x, z, TRAVEL_PLAYER_RADIUS + reach)) out.push(a)
  const places = settlementColliders(
    x,
    z,
    PLACE_WORLD_POSITIONS,
    settlementCollisionRadius(balance.placeEnterRadius, balance.placeCollisionFactor),
    TRAVEL_PLAYER_RADIUS,
    reach,
  )
  for (const c of places) out.push(c)
  return out
}

const CHUNK_SIZE = 24 // world units
const CHUNK_RADIUS = 6 // chunks kept around the player in each direction (terrain LOD)

// World positions of every settlement marker, precomputed once for the
// per-frame enter-candidate test (design.md §2.3, settlementEnterCandidate).
const PLACE_WORLD_POSITIONS = PLACES.map((p) => {
  const w = latLonToWorld(p.lat, p.lon)
  return { id: p.id, x: w.x, z: w.z }
})
// Flora streaming rules (point 164) live in floraStreaming.ts so they are
// unit-testable; the render loop below consumes them.
// Beyond this debug-zoom factor the chunk-bound dressing (trees, rocks …)
// hides: it only ever covers a bounded radius, which would read as a dark
// dressed island on the far-terrain sheet (design.md §21.4). Kept at/below
// what FLORA_RANGE_MAX (floraStreaming.ts) covers so the streaming edge never
// enters view.
const VEGETATION_HIDE_ZOOM = 2.5
/** Zoom-1 southward aim shift for the live fov and balance compensation
 *  (design.md §2.1): the view reaches about as far south as north. Read per
 *  frame so a calibration change through window.__balance shows at once. */
function travelSouthShift(cam: THREE.Camera): number {
  const fov = cam instanceof THREE.PerspectiveCamera ? cam.fov : TRAVEL_CAMERA_FOV_DEG
  return southReachShift(CAMERA_OFFSET, fov, balance.travelCameraFollow.southReachCompensation)
}
const SKIRT_DROP = 1.6 // vertical skirt hiding cracks between LOD levels

// The LOD segment rules (base resolution per ring plus the near-ring quality
// doubling for coastal and mountainous chunks) live in terrainLod.ts so they
// are unit-testable (terrainShading.test.ts).

// The coast/mountain refine probes live in terrainLod.ts (point 209), memoised
// per chunk there so a crossing never re-probes long-known ground
// (docs/perf-driving-hitches.md).

// The sun direction is no longer a constant here: the one scene sun
// (render/sceneSun.ts) derives it from the date and latitude (design.md §2.7).

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`
}

/**
 * Morph one chunk edge onto the coarser neighbour's anchor polyline so the two
 * adjacent LOD chunks share an IDENTICAL boundary curve — no T-junction crack
 * (point 220). `anchorH` holds the neighbour-resolution edge samples (length
 * `edgeSeg + 1`, corners included); each of this chunk's `segments + 1` edge
 * vertices is placed by linear interpolation between the two bracketing
 * anchors, so every fine vertex lands exactly on the coarse chord. When
 * `edgeSeg === segments` (neighbour equal or finer) the result is the identity.
 * The field the anchors sample (`sampleTerrain`) is deterministic per (lat,lon),
 * so both sides compute bit-identical edges and meet flush.
 */
// Pure helper extracted for unit testing (terrainShading.test.ts); not a component.
// eslint-disable-next-line react/only-export-components
export function stitchedEdgeHeights(anchorH: ArrayLike<number>, segments: number): Float32Array {
  const edgeSeg = anchorH.length - 1
  const out = new Float32Array(segments + 1)
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * edgeSeg
    let j = Math.floor(t)
    if (j >= edgeSeg) j = edgeSeg - 1
    const frac = t - j
    out[i] = anchorH[j] * (1 - frac) + anchorH[j + 1] * frac
  }
  return out
}

/**
 * Build one terrain chunk with smooth, seam-free normals: heights are sampled
 * with a one-vertex margin ring and normals derived by central differences,
 * so neighboring chunks agree exactly at their shared edges. Each shared edge
 * is additionally stitched to the coarser neighbour's resolution (edgeSegs,
 * point 220) so a fine chunk meeting a coarse one has no T-junction gap; a
 * dropped skirt still backs the seam against any residual hairline.
 */
// Exported for the terrain build queue (terrainQueue.ts) and the seam-agreement
// unit test (terrainShading.test.ts); not a component.
// eslint-disable-next-line react/only-export-components
export function buildChunkGeometry(
  cx: number,
  cz: number,
  seed: number,
  segments: number,
  edgeSegs: readonly [number, number, number, number] = [segments, segments, segments, segments],
  fitEdgeAnchors = false,
): THREE.BufferGeometry {
  const build = new ChunkGeometryBuild(cx, cz, seed, segments, edgeSegs, fitEdgeAnchors)
  while (!build.step(Infinity)) {
    // runs to completion: an Infinity deadline never yields
  }
  return build.geometry as THREE.BufferGeometry
}

/**
 * The same build, resumable across frames (docs/perf-1543-driving-hitches.md):
 * a refined 112-seg chunk samples ~13k terrain points (~37 ms headless, the
 * measured driving hitch), so `step` advances whole rows of the height grid,
 * then whole vertex rows, then the stitch/index/skirt finish, and yields once
 * the deadline passes — always doing at least one unit so a build can never
 * stall. The result is identical to the one-shot build: same samples, same
 * order, only spread over frames.
 */
// eslint-disable-next-line react/only-export-components
export class ChunkGeometryBuild {
  geometry: THREE.BufferGeometry | null = null
  private readonly n: number
  private readonly m: number
  private readonly step_: number
  private readonly x0: number
  private readonly z0: number
  private readonly positions: Float32Array
  private readonly normals: Float32Array
  private readonly colors: Float32Array
  private readonly splats: Float32Array
  private readonly uvs: Float32Array
  private readonly seasonUVs: Float32Array
  private readonly heights: Float32Array
  private readonly seed: number
  private readonly segments: number
  private readonly edgeSegs: readonly [number, number, number, number]
  private readonly fitEdgeAnchors: boolean
  /** Next height-grid row to sample, then next vertex row (offset by m). */
  private row = 0

  constructor(
    cx: number,
    cz: number,
    seed: number,
    segments: number,
    edgeSegs: readonly [number, number, number, number],
    fitEdgeAnchors = false,
  ) {
    this.seed = seed
    this.segments = segments
    this.edgeSegs = edgeSegs
    this.fitEdgeAnchors = fitEdgeAnchors
    this.n = segments + 1
    this.step_ = CHUNK_SIZE / segments
    this.x0 = cx * CHUNK_SIZE
    this.z0 = cz * CHUNK_SIZE
    const total = this.n * this.n + 4 * this.n // grid + skirt
    this.positions = new Float32Array(total * 3)
    this.normals = new Float32Array(total * 3)
    this.colors = new Float32Array(total * 3)
    this.splats = new Float32Array(total * 4)
    // Planar uv matching the material's top projection (world xz * 0.5): the
    // normal-map TBN derives from uv screen derivatives, so without a real uv
    // attribute the tangent basis degenerates (and every material build warns).
    this.uvs = new Float32Array(total * 2)
    // The season field's texture coordinate (point 151): baked per vertex, so
    // ground tint/collapse follow THIS spot's climate, not the player's.
    this.seasonUVs = new Float32Array(total * 2)
    // Height grid including a margin ring for normal computation.
    this.m = this.n + 2
    this.heights = new Float32Array(this.m * this.m)
  }

  /** Advance until `now()` reaches `deadline` (at least one unit); true once
   *  `geometry` is ready. */
  step(deadline: number, now: () => number = () => performance.now()): boolean {
    const { m, n } = this
    while (this.geometry === null) {
      if (this.row < m) this.sampleRow(this.row)
      else if (this.row < m + n) this.vertexRow(this.row - m)
      else this.finish()
      this.row += 1
      if (this.geometry === null && deadline !== Infinity && now() >= deadline) return false
    }
    return true
  }

  private sampleRow(iz: number): void {
    const { m, n, step_: step, x0, z0, seed, heights, colors, splats } = this
    for (let ix = 0; ix < m; ix++) {
      const x = x0 + (ix - 1) * step
      const z = z0 + (iz - 1) * step
      const { lat, lon } = worldToLatLon(x, z)
      const s = sampleTerrain(lat, lon, seed)
      heights[iz * m + ix] = s.height
      if (ix >= 1 && ix <= n && iz >= 1 && iz <= n) {
        const vi = (iz - 1) * n + (ix - 1)
        colors[vi * 3] = s.color[0]
        colors[vi * 3 + 1] = s.color[1]
        colors[vi * 3 + 2] = s.color[2]
        splats[vi * 4] = s.splat[0]
        splats[vi * 4 + 1] = s.splat[1]
        splats[vi * 4 + 2] = s.splat[2]
        splats[vi * 4 + 3] = s.splat[3]
      }
    }
  }

  private vertexRow(iz: number): void {
    const { m, n, step_: step, x0, z0, heights, positions, uvs, seasonUVs, normals } = this
    for (let ix = 0; ix < n; ix++) {
      const vi = iz * n + ix
      positions[vi * 3] = x0 + ix * step
      positions[vi * 3 + 1] = heights[(iz + 1) * m + (ix + 1)]
      positions[vi * 3 + 2] = z0 + iz * step
      uvs[vi * 2] = (x0 + ix * step) * 0.5
      uvs[vi * 2 + 1] = (z0 + iz * step) * 0.5
      {
        const g = worldToLatLon(x0 + ix * step, z0 + iz * step)
        const [su, svv] = seasonFieldUV(g.lat, g.lon)
        seasonUVs[vi * 2] = su
        seasonUVs[vi * 2 + 1] = svv
      }
      const hl = heights[(iz + 1) * m + ix]
      const hr = heights[(iz + 1) * m + (ix + 2)]
      const hd = heights[iz * m + (ix + 1)]
      const hu = heights[(iz + 2) * m + (ix + 1)]
      const nx = hl - hr
      const nz = hd - hu
      const ny = 2 * step
      const inv = 1 / Math.hypot(nx, ny, nz)
      normals[vi * 3] = nx * inv
      normals[vi * 3 + 1] = ny * inv
      normals[vi * 3 + 2] = nz * inv
    }
  }

  private finish(): void {
    const { n, segments, edgeSegs, x0, z0, seed, positions, normals, colors, splats, uvs, seasonUVs } = this
    // Edge index for edge e (0 north/-z, 1 south/+z, 2 west/-x, 3 east/+x) at
    // along-edge position i (0..segments). Shared by the seam stitch and the
    // skirt below.
    const edgeIndex = (e: number, i: number): number => {
      switch (e) {
        case 0: return i // north edge (iz = 0)
        case 1: return (n - 1) * n + i // south edge
        case 2: return i * n // west edge
        default: return i * n + (n - 1) // east edge
      }
    }

    // Seam stitch (point 220): where a neighbour meshes coarser than this chunk
    // (edgeSegs[e] < segments), snap this edge's vertices onto the neighbour's
    // anchor polyline so both chunks share one identical boundary curve — the
    // T-junction that the SKIRT_DROP skirt could not always hide once the
    // point-230 mountain doubling put a 112-seg chunk beside a 28/56-seg one.
    // Only the FINER side morphs (the coarser side has edgeSeg === segments, an
    // identity); both compute the same deterministic anchors and meet flush.
    for (let e = 0; e < 4; e++) {
      const edgeSeg = edgeSegs[e]
      if (edgeSeg >= segments) continue
      const anchorH = new Float32Array(edgeSeg + 1)
      for (let j = 0; j <= edgeSeg; j++) {
        const f = (j / edgeSeg) * CHUNK_SIZE
        let x: number
        let z: number
        switch (e) {
          case 0: x = x0 + f; z = z0; break
          case 1: x = x0 + f; z = z0 + CHUNK_SIZE; break
          case 2: x = x0; z = z0 + f; break
          default: x = x0 + CHUNK_SIZE; z = z0 + f; break
        }
        const { lat, lon } = worldToLatLon(x, z)
        anchorH[j] = sampleTerrain(lat, lon, seed).height
      }
      if (this.fitEdgeAnchors && segments % edgeSeg !== 0) {
        // Wet/dry transitions can have non-nested grids. Give each coarse
        // anchor a fine vertex, then distribute the rest along its chords.
        // Height-only stitching would cut across any missed coarse anchor.
        const along = e < 2 ? 0 : 2
        const origin = e < 2 ? x0 : z0
        for (let j = 0; j < edgeSeg; j++) {
          const first = Math.round(j * segments / edgeSeg)
          const last = Math.round((j + 1) * segments / edgeSeg)
          for (let i = first; i < last; i++) {
            const t = (i - first) / (last - first)
            const vi = edgeIndex(e, i)
            positions[vi * 3 + along] = origin + (j + t) * CHUNK_SIZE / edgeSeg
            positions[vi * 3 + 1] = anchorH[j] * (1 - t) + anchorH[j + 1] * t
            uvs[vi * 2 + along / 2] = positions[vi * 3 + along] * 0.5
            const { lat, lon } = worldToLatLon(positions[vi * 3], positions[vi * 3 + 2])
            const [su, sv] = seasonFieldUV(lat, lon)
            seasonUVs[vi * 2] = su
            seasonUVs[vi * 2 + 1] = sv
          }
        }
      } else {
        const stitched = stitchedEdgeHeights(anchorH, segments)
        for (let i = 0; i <= segments; i++) {
          positions[edgeIndex(e, i) * 3 + 1] = stitched[i]
        }
      }
    }

    // Preallocated index buffer (docs/perf-driving-hitches.md): the former
    // number[] push built ~37k-150k elements of GC garbage per chunk — the
    // largest single allocation of the crossing burst.
    const indexArray = new Uint32Array(segments * segments * 6 + 4 * (n - 1) * 6)
    let ii = 0
    for (let iz = 0; iz < segments; iz++) {
      for (let ix = 0; ix < segments; ix++) {
        const a = iz * n + ix
        const b = a + 1
        const c = a + n
        const d = c + 1
        indexArray[ii++] = a
        indexArray[ii++] = c
        indexArray[ii++] = b
        indexArray[ii++] = b
        indexArray[ii++] = c
        indexArray[ii++] = d
      }
    }

    // Skirt: duplicate the (now stitched) border vertices, dropped by SKIRT_DROP.
    // The terrain material renders double-sided, so winding does not matter here.
    let sv = n * n
    for (let e = 0; e < 4; e++) {
      const base = sv
      for (let i = 0; i < n; i++) {
        const src = edgeIndex(e, i)
        positions[sv * 3] = positions[src * 3]
        positions[sv * 3 + 1] = positions[src * 3 + 1] - SKIRT_DROP
        positions[sv * 3 + 2] = positions[src * 3 + 2]
        normals[sv * 3] = normals[src * 3]
        normals[sv * 3 + 1] = normals[src * 3 + 1]
        normals[sv * 3 + 2] = normals[src * 3 + 2]
        colors[sv * 3] = colors[src * 3]
        colors[sv * 3 + 1] = colors[src * 3 + 1]
        colors[sv * 3 + 2] = colors[src * 3 + 2]
        for (let k = 0; k < 4; k++) splats[sv * 4 + k] = splats[src * 4 + k]
        uvs[sv * 2] = uvs[src * 2]
        uvs[sv * 2 + 1] = uvs[src * 2 + 1]
        seasonUVs[sv * 2] = seasonUVs[src * 2]
        seasonUVs[sv * 2 + 1] = seasonUVs[src * 2 + 1]
        sv++
      }
      for (let i = 0; i < n - 1; i++) {
        const a = edgeIndex(e, i)
        const b = edgeIndex(e, i + 1)
        indexArray[ii++] = a
        indexArray[ii++] = b
        indexArray[ii++] = base + i
        indexArray[ii++] = b
        indexArray[ii++] = base + i + 1
        indexArray[ii++] = base + i
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('splat', new THREE.BufferAttribute(splats, 4))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setAttribute('seasonUV', new THREE.BufferAttribute(seasonUVs, 2))
    const indices = new THREE.BufferAttribute(indexArray, 1)
    geo.setIndex(indices)
    this.geometry = geo
  }
}

// The season tint curves live in render/seasonTint.ts so the settlement
// scene shares them (point 143). THIS scene samples the per-position season
// FIELD (render/seasonField.ts, point 151) through baked seasonUV
// attributes; only the place scene still drives the single SEASON_TINT_U
// uniform — one place, one greenness, correct there.

// Travel materials are MODULE singletons (point 96): a remounted travel scene
// must reuse the same material instances, or the renderer builds ~100 fresh
// programs per visit cycle and the first draw after leavePlace() links them
// synchronously (~7-10 s main-thread freeze, CDP-profiled).
let terrainMaterialCache: THREE.MeshStandardNodeMaterial | null = null
let simpleWaterHandleCache: ReturnType<typeof createWaterMaterial> | null = null
let waterHandleCache: ReturnType<typeof createWaterMaterial> | null = null
// The far ring carries the same horizon-map terms as the near chunks (design.md
// §2.7), or a shadowed slope would change brightness at the ring's seam when the
// debug zoom shows it. Both terms are exactly 1 until the maps apply. The
// colorNode reads the vertex colour itself, so vertexColors stays off or the
// material would multiply it in a second time.
const FAR_TERRAIN_MATERIAL = (() => {
  const m = new THREE.MeshStandardNodeMaterial({ vertexColors: false, roughness: 1 })
  m.colorNode = vertexColor().rgb.mul(horizonShadeNode())
  m.aoNode = horizonSkyOcclusionNode()
  return m
})()
const SIMPLE_FAR_TERRAIN_MATERIAL = new THREE.MeshLambertNodeMaterial({ vertexColors: true })
export function createSimpleTravelTerrainMaterial(): THREE.MeshLambertNodeMaterial {
  const material = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide })
  const tint = seasonTintNode(vertexColor().rgb, seasonFieldTintNode())
  material.colorNode = bloodGroundColor(
    burnScarColor(wetGroundColor(seasonalSnowNode(tint)), burnScarMask()),
    groundStainMask(),
  )
  material.emissiveNode = burnEmberEmissive()
  return material
}
let simpleTerrainMaterial: THREE.MeshLambertNodeMaterial | null = null

const REMAINS_MATERIAL = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true })
const REMAINS_IVORY_MATERIAL = new THREE.MeshStandardMaterial({ roughness: 0.65, vertexColors: true })
const LANDMARK_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })

// The water plane's geometry, shared across mounts (point 96): larger than
// the fog far distance so its edge is never visible.
const WATER_PLANE_GEOMETRY = new THREE.PlaneGeometry(SEA_PLANE_SIZE, SEA_PLANE_SIZE, SEA_PLANE_SEGMENTS, SEA_PLANE_SEGMENTS)

// Elephant-graveyard remains (point 96: built once per seed, not per mount;
// point 1498: bones and ivory, never whole bodies).
let graveyardGeoCache: { seed: number; bones: THREE.BufferGeometry; ivory: THREE.BufferGeometry } | null = null
function getGraveyardGeos(seed: number, layout: GraveyardLayout) {
  if (graveyardGeoCache?.seed === seed) return graveyardGeoCache
  if (graveyardGeoCache) {
    graveyardGeoCache.bones.dispose()
    graveyardGeoCache.ivory.dispose()
  }
  graveyardGeoCache = { seed, ...buildGraveyardRemains(layout) }
  return graveyardGeoCache
}
/**
 * Terrain material (design.md §3): biome vertex tint over splatted tileable
 * PBR ground textures (scripts/generate-terrain-textures.mjs), with detail
 * normal maps and bi-planar rock on steep slopes.
 */
function createTerrainMaterial(): THREE.MeshStandardNodeMaterial {
  if (terrainMaterialCache) return terrainMaterialCache
  const base = import.meta.env.BASE_URL
  const loader = new THREE.TextureLoader()
  const load = (name: string, srgb: boolean) => {
    const t = loader.load(`${base}geodata/tex/${name}.png`)
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const albedos = [load('sand_a', true), load('grass_a', true), load('rock_a', true), load('forest_a', true)]
  const normalsTex = [load('sand_n', false), load('grass_n', false), load('rock_n', false), load('forest_n', false)]

  const build = (levers: ReadonlySet<DiagnosisLever>): THREE.MeshStandardNodeMaterial => {
    const mat = new THREE.MeshStandardNodeMaterial()
    mat.metalness = 0
    mat.side = THREE.DoubleSide // skirts + steep slopes
    mat.vertexColors = false

    // Cast: the TSL typings do not carry the attribute's vec4 type through.
    const w = attribute('splat', 'vec4') as unknown as ReturnType<typeof vec4>

    const uvTop = positionWorld.xz.mul(0.5)

    const twoLayers = levers.has('terrain-splat-two')
    const noSeason = levers.has('terrain-season-off')
    const firstWeight = twoLayers ? w.x.add(w.z) : w.x
    const secondWeight = twoLayers ? w.y.add(w.w) : w.y
    let albedo = texture(albedos[0], uvTop).rgb.mul(firstWeight)
    albedo = albedo.add(texture(albedos[1], uvTop).rgb.mul(secondWeight))
    if (!twoLayers) {
      albedo = albedo.add(texture(albedos[2], uvTop).rgb.mul(w.z))
      albedo = albedo.add(texture(albedos[3], uvTop).rgb.mul(w.w))
    }

    // Steep slopes turn rocky; bi-planar side projection avoids stretching.
    const ny = normalWorldGeometry.y
    const slopeW = smoothstep(float(0.86), float(0.62), ny)
    const nx = normalWorldGeometry.x.abs()
    const nz = normalWorldGeometry.z.abs()
    const sideBlend = nx.div(nx.add(nz).add(1e-4))
    const rockZY = texture(albedos[2], positionWorld.zy.mul(0.5)).rgb
    const rockXY = texture(albedos[2], positionWorld.xy.mul(0.5)).rgb
    if (!levers.has('terrain-biplanar-off')) albedo = mix(albedo, mix(rockXY, rockZY, sideBlend), slopeW)

    // Vertex tint carries biome/region hue; boost recenters the mid-gray
    // detail albedo around 1.0.
    // Ground tint by the GROUND's own position (point 151): the chunk vertices
    // carry seasonUV into the shared field — never the player's tint.
    const tint = noSeason ? vertexColor().rgb : seasonTintNode(vertexColor().rgb, seasonFieldTintNode())
    const groundColor = tint.mul(albedo.mul(2.6))
    mat.colorNode = noSeason ? groundColor : seasonalSnowNode(groundColor)

    // Blended detail normal map (top projection).
    if (!levers.has('terrain-detail-normals-off')) {
      let nrm = texture(normalsTex[0], uvTop).rgb.mul(firstWeight)
      nrm = nrm.add(texture(normalsTex[1], uvTop).rgb.mul(secondWeight))
      if (!twoLayers) {
        nrm = nrm.add(texture(normalsTex[2], uvTop).rgb.mul(w.z.add(slopeW)))
        nrm = nrm.add(texture(normalsTex[3], uvTop).rgb.mul(w.w))
      }
      mat.normalNode = normalMap(vec4(nrm, 1), vec2(0.55, 0.55))
    }

    // Blood soaks the GROUND (design.md §19.5, point 267): the kill/trample
    // stains are a shading term of the terrain itself, so the red patch follows
    // the relief exactly instead of floating over it as a disc the rising ground
    // pokes through. One mask node, shared by the colour and the roughness below.
    const stainMask = groundStainMask()

    // Per-material roughness, pulled toward a wet sheen as the rain soaks the
    // ground (design.md §19.13, point 225 — shared GROUND_WET_U uniform), and
    // down again where fresh blood glistens.
    const roughness = twoLayers
      ? firstWeight.mul(0.95).add(secondWeight.mul(0.92)) : w.dot(vec4(0.95, 0.92, 0.85, 0.9))
    mat.roughnessNode = bloodGroundRoughness(noSeason ? roughness : wetGroundRoughness(roughness), stainMask)

    // Large-scale brightness variation keeps distant terrain from tiling.
    const macro = mx_fractal_noise_float(vec3(positionWorld.xz.mul(0.05), 1.0), 3).mul(0.5).add(0.5)
    // Rain darkens the terrain toward damp (point 225), applied last over the tint,
    // splat albedo and macro variation so the whole ground reads wet together —
    // and the blood over all of it, so a stain neither bleaches with the season
    // nor washes out in the rain.
    // The grass fire's burn scar soots the ground under the blood (design.md
    // §19.8/§19.13): like the blood it is a term of the terrain itself, so it
    // follows the relief; the ember band at the burning line glows emissive.
    const scarMask = burnScarMask()
    // The land's own shadow and the sky its hollows cannot see (design.md §2.7,
    // render/horizonMaps.ts): both exactly 1 until the baked maps are loaded,
    // and never loaded at the low level.
    const varied = mat.colorNode.mul(macro.mul(0.3).add(0.85))
    mat.colorNode = bloodGroundColor(
      burnScarColor(noSeason ? varied : wetGroundColor(varied), scarMask),
      stainMask,
    ).mul(horizonShadeNode())
    mat.aoNode = horizonSkyOcclusionNode()
    mat.emissiveNode = burnEmberEmissive()
    return mat
  }
  const mat = build(new Set())
  registerDiagnosisVariant(mat, (levers) => {
    const changes = ['terrain-biplanar-off', 'terrain-detail-normals-off', 'terrain-splat-two', 'terrain-season-off'] as const
    return changes.some((lever) => levers.has(lever)) ? build(levers) : null
  })
  terrainMaterialCache = mat
  return mat
}

// The chunk-geometry cache is MODULE state (point 96): the chunk meshes opt out
// of disposal (`dispose={null}` on each), so a per-mount cache would leak every visited chunk's
// GPU buffers on each place visit; the module cache instead REUSES them on
// re-entry (no rebuild either). Seed-keyed — a new run disposes and restarts.
const chunkGeometryCache = new Map<string, THREE.BufferGeometry>()
let chunkCacheSeed: number | null = null
// Latest BUILT geometry key per chunk `cx,cz` (any resolution): while a merely
// re-keyed chunk (its LOD or a neighbour's stitch resolution changed) waits in
// the build queue, its previous geometry keeps drawing as a stand-in — a stale
// LOD for a few frames is invisible, a hole is not
// (docs/perf-driving-hitches.md).
const chunkLatestKey = new Map<string, string>()

// Terrain chunks whose meshes are COMMITTED to the scene (the active set after
// React flushed it). The panorama capture gates on this (panoramaCaptureReady):
// the first travel frame after leaving a settlement runs before the chunk
// meshes mount, and a capture that frame baked a terrainless band — the
// point-227 grey horizon line on re-entry.
let committedTerrainChunks: ReadonlySet<string> = new Set()

// The per-frame terrain build budget is a quality-preset value
// (terrainBuildBudgetMs, src/config/quality.ts): the queue drains sliced builds
// (ChunkGeometryBuild) until it is spent, so no single chunk overruns a frame
// (docs/perf-1543-driving-hitches.md).
// Prefetch lookahead (wu): once the drive heading puts a point this far ahead
// into the next chunk, that window's builds start early, so the crossing
// usually finds its chunks already built.
const PREFETCH_LOOKAHEAD = CHUNK_SIZE / 2

function TerrainChunks() {
  const seed = useGame((s) => s.seed)
  const terrainRefine = useUi(effectiveTerrainRefine)
  const buildBudgetMs = useUi(effectiveTerrainBuildBudgetMs)
  const buildSliced = useUi(effectiveTerrainBuildSliced)
  const terrainBaseScale = useUi(effectiveTerrainBaseScale)
  const cache = useRef(chunkGeometryCache)
  const [active, setActive] = useState<string[]>([])
  const activeSig = useRef('')
  const lastCenter = useRef<string | null>(null)
  const simpleMaterial = useUi(effectiveSimpleTravelTerrain)
  const material = simpleMaterial
    ? (simpleTerrainMaterial ??= createSimpleTravelTerrainMaterial())
    : createTerrainMaterial()
  // Horizon maps (design.md §2.7): the fetch follows the EFFECTIVE level — none
  // at low, one when it rises — and the shading follows the scene sun.
  const horizonWanted = useUi(effectiveHorizonMaps)
  const sceneSun = useSceneSun()
  const balanceRev = useGame((s) => s.balanceVersion)
  useEffect(() => setHorizonMapsWanted(horizonWanted), [horizonWanted])
  useEffect(() => {
    setHorizonSun(sceneSun.angles.azimuth, (Math.asin(sceneSun.light[1]) * 180) / Math.PI)
  }, [sceneSun, balanceRev])
  // Budgeted build queue (docs/perf-driving-hitches.md): the boundary crossing
  // used to build every changed chunk of the window synchronously in one frame
  // (~40-60 geometries, the tallest driving hitch). It now enqueues the missing
  // builds and the loop below drains a few per frame; stand-ins cover re-keyed
  // chunks meanwhile (chunkLatestKey above).
  const queueRef = useRef<ChunkJob[]>([])
  const desiredRef = useRef<ChunkJob[]>([])
  const prefetchRef = useRef<{ center: string; keys: Set<string>; queue: ChunkJob[] } | null>(null)
  const prevPos = useRef<{ x: number; z: number } | null>(null)
  const sliced = useRef(newSlicedDrainState<ChunkJob>())

  // Reset the cache when a new run (seed) starts — NOT on remount.
  useEffect(() => {
    if (chunkCacheSeed === seed) return
    chunkCacheSeed = seed
    cache.current.forEach((g) => g.dispose())
    cache.current.clear()
    chunkLatestKey.clear()
    lastCenter.current = null
    queueRef.current = []
    desiredRef.current = []
    prefetchRef.current = null
    sliced.current = newSlicedDrainState<ChunkJob>()
    activeSig.current = ''
    setActive([])
  }, [seed])

  // The low graphics level (point 276, secondary lever — cheap on a fast GPU, a
  // win on weak ones): drop the near-ring terrain refinement (point 209's coast/
  // mountain doubling) by driving the same runtime override the F8 benchmark
  // uses. Reset `lastCenter` so the next frame re-plans the window at the new
  // segment counts rather than waiting for a chunk crossing. Medium/high keep it
  // enabled — the shipped default, picture-identical to today.
  useEffect(() => {
    setTerrainRefine({ enabled: terrainRefine })
    lastCenter.current = null
    return () => {
      // On unmount restore the shipped default so a later benchmark/scene is clean.
      setTerrainRefine({ enabled: true })
    }
  }, [terrainRefine])

  useEffect(() => {
    lastCenter.current = null
  }, [terrainBaseScale])

  // Publish the committed chunk set AFTER the React flush (effects run
  // post-commit): the panorama-capture gate must see exactly the chunks whose
  // meshes the scene actually draws, never the mid-frame planned set.
  useEffect(() => {
    committedTerrainChunks = new Set(active.map((key) => key.slice(0, key.indexOf(':'))))
    return () => {
      committedTerrainChunks = new Set()
    }
  }, [active])

  useFrame(() => {
    const t0 = performance.now()
    const pos = useGame.getState().pos
    const cx = Math.floor(pos.x / CHUNK_SIZE)
    const cz = Math.floor(pos.z / CHUNK_SIZE)
    const center = chunkKey(cx, cz)
    let worked = false
    let sliceOnly = false

    // Plan the window around a centre: segment count per offset, memoized so
    // the seam stitch can read a chunk's four neighbours (some just outside
    // the render window) cheaply. Near-ring quality doubling (terrainLod.ts):
    // coast-crossing chunks (point 209 — the smooth vector shoreline must not
    // re-quantize to mesh steps) and mountainous chunks (the smooth bicubic
    // relief must not fold into polyline facets) share one capped doubling
    // behind the persistent per-chunk probe memo.
    const planWindow = (ccx: number, ccz: number): ChunkJob[] => {
      const segsCache = new Map<string, number>()
      const segsAt = (dx: number, dz: number): number => {
        const k = `${dx},${dz}`
        const hit = segsCache.get(k)
        if (hit !== undefined) return hit
        const ring = Math.max(Math.abs(dx), Math.abs(dz))
        const refine = ring <= REFINE_RING_MAX && chunkNeedsRefine(ccx + dx, ccz + dz)
        const s = refinedSegments(ring, refine, chunkBaseScale(ccx + dx, ccz + dz, terrainBaseScale))
        segsCache.set(k, s)
        return s
      }
      return planChunkWindow(ccx, ccz, CHUNK_RADIUS, segsAt, terrainBaseScale < 1)
    }
    const hasStandIn = (chunk: string): boolean => {
      const k = chunkLatestKey.get(chunk)
      return k !== undefined && cache.current.has(k)
    }
    const buildJob = (job: ChunkJob): void => {
      if (cache.current.has(job.key)) return
      cache.current.set(job.key, buildChunkGeometry(job.cx, job.cz, seed, job.segments, job.edgeSegs, job.fitEdgeAnchors))
      chunkLatestKey.set(job.chunk, job.key)
    }
    const beginJob = (job: ChunkJob): SliceBuild | null => {
      if (cache.current.has(job.key)) return null
      const build = new ChunkGeometryBuild(job.cx, job.cz, seed, job.segments, job.edgeSegs, job.fitEdgeAnchors)
      // Unsliced (low): the whole chunk in one step, the budget checked between chunks.
      if (buildSliced) return build
      const whole: SliceBuild & { build: ChunkGeometryBuild } = { step: () => build.step(Infinity), build }
      return whole
    }
    const completeJob = (job: ChunkJob, slice: SliceBuild): void => {
      if (cache.current.has(job.key)) return
      const build = slice instanceof ChunkGeometryBuild ? slice : (slice as SliceBuild & { build: ChunkGeometryBuild }).build
      cache.current.set(job.key, build.geometry as THREE.BufferGeometry)
      chunkLatestKey.set(job.chunk, job.key)
    }

    if (center !== lastCenter.current) {
      const prevCenter = lastCenter.current
      lastCenter.current = center
      const jobs = planWindow(cx, cz)
      desiredRef.current = jobs
      prefetchRef.current = null // superseded by the real crossing
      const missing = jobs.filter((j) => !cache.current.has(j.key))
      // A one-chunk step is the DRIVING case: spread the builds over the
      // coming frames (stand-ins cover meanwhile, and the prefetch has usually
      // built ahead already). Any larger jump — teleport, scene entry, first
      // frame — builds synchronously as before: no stand-ins exist there, and
      // a progressive fill would show holes.
      const [pcx, pcz] = prevCenter === null ? [NaN, NaN] : prevCenter.split(',').map(Number)
      const adjacent = prevCenter !== null && Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) === 1
      if (adjacent) {
        retainSlicedBuilds(sliced.current, missing)
        queueRef.current = orderChunkJobs(missing, hasStandIn)
      } else {
        sliced.current = newSlicedDrainState<ChunkJob>()
        for (const job of missing) buildJob(job)
        queueRef.current = []
      }
      worked = true
    } else if (
      prevPos.current !== null &&
      queueRef.current.length === 0 &&
      // A window build is still pending after the drain shifts it off the queue.
      (prefetchRef.current !== null || sliced.current.current === null)
    ) {
      // Idle between crossings: prefetch the predicted next window along the
      // drive heading so the crossing finds its chunks already built.
      const predicted = predictedNextCenter(pos, prevPos.current, CHUNK_SIZE, PREFETCH_LOOKAHEAD)
      if (predicted !== null) {
        const pKey = chunkKey(predicted.cx, predicted.cz)
        if (prefetchRef.current?.center !== pKey) {
          const jobs = planWindow(predicted.cx, predicted.cz)
          const queue = orderChunkJobs(jobs.filter((j) => !cache.current.has(j.key)), hasStandIn)
          retainSlicedBuilds(sliced.current, queue)
          prefetchRef.current = { center: pKey, keys: new Set(jobs.map((j) => j.key)), queue }
        }
      }
    }
    prevPos.current = { x: pos.x, z: pos.z }

    // Drain under the frame budget: the current window first (it fills real
    // gaps), then the prefetch queue.
    const q = queueRef.current.length > 0 ? queueRef.current : (prefetchRef.current?.queue ?? [])
    if (q.length > 0 || sliced.current.current !== null) {
      const completed = drainSlicedQueue(
        q,
        sliced.current,
        buildBudgetMs,
        () => performance.now(),
        beginJob,
        completeJob,
        (job) => !hasStandIn(job.chunk),
      )
      // Only a landed build can change the drawn set; a sliced step is still
      // booked as streaming work below.
      if (completed > 0) worked = true
      else sliceOnly = true
    }

    if (worked) {
      // Resolve the drawn set: the desired key where built, else the chunk's
      // latest older geometry (a stale LOD beats a hole; a never-built chunk
      // waits at the queue front — it has hole priority).
      const resolved: string[] = []
      for (const job of desiredRef.current) {
        if (cache.current.has(job.key)) {
          resolved.push(job.key)
        } else {
          const fallback = chunkLatestKey.get(job.chunk)
          if (fallback !== undefined && cache.current.has(fallback)) resolved.push(fallback)
        }
      }
      const sig = resolved.join('|')
      if (sig !== activeSig.current) {
        activeSig.current = sig
        // Bound the cache: drop geometries neither drawn nor about to be
        // needed (desired still queued, or prefetched for the next window).
        if (cache.current.size > 700) {
          const keep = new Set(resolved)
          for (const job of desiredRef.current) keep.add(job.key)
          if (prefetchRef.current !== null) for (const k of prefetchRef.current.keys) keep.add(k)
          for (const [key, geo] of cache.current) {
            if (!keep.has(key)) {
              geo.dispose()
              cache.current.delete(key)
            }
          }
          for (const [chunk, key] of chunkLatestKey) {
            if (!cache.current.has(key)) chunkLatestKey.delete(chunk)
          }
        }
        setActive(resolved)
      }
    }
    if (import.meta.env.DEV && (worked || sliceOnly)) {
      const ms = performance.now() - t0
      recordBurst(PERF.terrain, ms)
      markFrameWork('terrain-stream', ms)
    }
  })

  return (
    <>
      {active.map((key) => {
        const geo = cache.current.get(key)
        if (!geo) return null
        return <mesh key={key} geometry={geo} material={material} receiveShadow dispose={null} />
      })}
    </>
  )
}

/** Animated water surface at sea level, following the player. */
function WaterPlane() {
  const ref = useRef<THREE.Mesh>(null)
  const simple = useUi(effectiveSimpleSea)
  const { material, offset, calm, planeScale } = simple
    ? (simpleWaterHandleCache ??= createWaterMaterial(true))
    : (waterHandleCache ??= createWaterMaterial())
  useTimedFrame('scene-misc', () => {
    const pos = useGame.getState().pos
    const zoom = useUi.getState().travelZoom
    if (ref.current) {
      // In the debug zoom range the plane grows with the view so the sea
      // reaches the horizon at the whole-continent zoom; the wave field calms
      // to glass out there — crests, foam and glints alias into speckle noise
      // at that distance (design.md §21).
      const s = Math.max(1, zoom / 2)
      // Laid on the world-fixed vertex lattice, not at his exact position
      // (point 314): the per-vertex waves then stay put while he walks.
      const o = seaPlaneOrigin(pos.x, pos.z, s)
      ref.current.position.set(o.x, 0, o.z)
      ref.current.scale.setScalar(s)
      // The shader reconstructs world XZ as local * scale + offset; feed it
      // the same scale, or the bathymetry drifts against the land while the
      // player walks in the zoomed view.
      planeScale.value = s
      calm.value = Math.min(1, Math.max(0, (zoom - 1) / 0.6))
      offset.value.set(o.x, -o.z) // plane local Y maps to world -Z
    }
  })
  // Dev hook for the headless verification (CLAUDE.md §7.2): the shader's
  // scale uniform must track the mesh scale.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__water = {
      planeScale: () => planeScale.value,
      meshScale: () => ref.current?.scale.x ?? 0,
    }
    return () => {
      delete w.__water
    }
  }, [planeScale])
  return (
    // Geometry and material are module singletons; the whole element opts out
    // of auto-dispose (point 96).
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} geometry={WATER_PLANE_GEOMETRY} material={material} dispose={null} />
  )
}

/**
 * Whole-continent far terrain for the debug zoom range (design.md §21): a
 * single coarse vertex-colored sheet over Africa's bounding box, built lazily
 * the first time the view zooms past the default distance and shown only
 * there. It sits slightly below the detailed chunks, which keep drawing on
 * top around the traveller — except on land lower than 0.8, where the sheet's
 * 1.2 land floor lifts it above them; at that camera height the coarse relief and the
 * biome colors read as a map of the whole continent.
 */
const FAR_TERRAIN = { x0: -220, x1: 560, z0: -400, z1: 390, step: 2.5 }

function buildFarTerrainGeometry(seed: number): THREE.BufferGeometry {
  const nx = Math.round((FAR_TERRAIN.x1 - FAR_TERRAIN.x0) / FAR_TERRAIN.step) + 1
  const nz = Math.round((FAR_TERRAIN.z1 - FAR_TERRAIN.z0) / FAR_TERRAIN.step) + 1
  const positions = new Float32Array(nx * nz * 3)
  const colors = new Float32Array(nx * nz * 3)
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const vi = iz * nx + ix
      const x = FAR_TERRAIN.x0 + ix * FAR_TERRAIN.step
      const z = FAR_TERRAIN.z0 + iz * FAR_TERRAIN.step
      const { lat, lon } = worldToLatLon(x, z)
      const s = sampleTerrain(lat, lon, seed)
      positions[vi * 3] = x
      // Land is clamped to clear the sea-level water plane even after the
      // sheet's -0.4 sink — with margin, or the grazing view angle tears the
      // coast into depth-precision stripes; water cells keep their carved
      // height (inland rivers stay visible, the sea sinks under the plane).
      positions[vi * 3 + 1] =
        s.type === 'ocean' || s.type === 'water' ? s.height : Math.max(s.height, 1.2)
      positions[vi * 3 + 2] = z
      // Bake the chunks' mean ground-texture response into the vertex color
      // (farColor.ts), so the sheet does not read as a pale frame around the
      // detailed chunk rectangle in the mid-zoom range.
      const c = farTerrainColor(s.color, s.splat)
      colors[vi * 3] = c[0]
      colors[vi * 3 + 1] = c[1]
      colors[vi * 3 + 2] = c[2]
    }
  }
  const indices: number[] = []
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix
      const b = a + 1
      const c = a + nx
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function FarTerrain() {
  const seed = useGame((s) => s.seed)
  const zoom = useUi((s) => s.travelZoom)
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null)
  const material = useUi(effectiveSimpleTravelTerrain) ? SIMPLE_FAR_TERRAIN_MATERIAL : FAR_TERRAIN_MATERIAL

  // Reset on a new game (the biome warp is seeded).
  useEffect(() => {
    setGeo(null)
  }, [seed])
  useEffect(() => {
    if (zoom <= 1 || geo) return
    // Build once, lazily: only the debug zoom range ever shows the sheet.
    setGeo(buildFarTerrainGeometry(seed))
  }, [zoom, geo, seed])
  useEffect(() => {
    return () => {
      geo?.dispose()
    }
  }, [geo])

  // Dev hook for the headless verification (CLAUDE.md §7.2).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__farTerrain = {
      built: () => geo !== null,
      vertices: () => (geo ? (geo.getAttribute('position')?.count ?? 0) : 0),
      visible: () => geo !== null && useUi.getState().travelZoom > 1,
    }
    return () => {
      delete w.__farTerrain
    }
  }, [geo])

  if (!geo || zoom <= 1) return null
  // Sunk a little below the detailed chunks so they stay on top around the
  // traveller without z-fighting (low land aside, see the land floor above); at continent distance the offset (and the
  // slightly fattened coastline it causes) is imperceptible.
  return <mesh geometry={geo} material={material} position={[0, -0.4, 0]} frustumCulled={false} dispose={null} />
}

// The sun light, its target and the CSM shadow node are MODULE singletons
// (point 96): a fresh CSMShadowNode per mount sits in every material's lights
// graph, changes every pipeline cache key and forces the renderer to re-link
// the whole travel program set on the first draw after leavePlace().
const TRAVEL_HEMI_LIGHT = new THREE.HemisphereLight('#bdd7e8', '#8a7a55', 0.85)

// CSMShadowNode.setup() creates fresh reference nodes on every lights-graph
// rebuild, which renames its cascade uniform buffer in the GENERATED code of
// every shadow-receiving material — so a travel remount produced ~80 byte-new
// shader sources and the renderer re-linked them all synchronously (the point
// 96 freeze). Memoizing the setup keeps the node graph — and therefore the
// generated source — stable, and the code-keyed program cache hits instead.
class StableCSMShadowNode extends CSMShadowNode {
  private stableSetup: ReturnType<CSMShadowNode['setup']> = null
  setup(builder: Parameters<CSMShadowNode['setup']>[0]): ReturnType<CSMShadowNode['setup']> {
    this.stableSetup ??= super.setup(builder)
    return this.stableSetup
  }
}

const SUN_BASE_INTENSITY = 2.4
let sunSingleton: {
  light: THREE.DirectionalLight
  target: THREE.Object3D
  csm: StableCSMShadowNode
} | null = null
function getSun() {
  if (sunSingleton) return sunSingleton
  const light = new THREE.DirectionalLight('#fff1da', SUN_BASE_INTENSITY)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.camera.near = 10
  light.shadow.camera.far = 400
  light.shadow.bias = -0.0004
  const target = new THREE.Object3D()
  light.target = target
  const csm = new StableCSMShadowNode(light, { cascades: 3, maxFar: 240, mode: 'practical' })
  csm.fade = true
  ;(light.shadow as unknown as { shadowNode: unknown }).shadowNode = csm
  sunSingleton = { light, target, csm }
  return sunSingleton
}

/**
 * Sun light tracking the player, with cascaded shadow maps (design.md §2):
 * high resolution near the camera, softer/coarser further out.
 */
function Sun() {
  const { light, target, csm } = getSun()
  // Re-derived on date/latitude change only; the per-frame follow below reads
  // the memoised vector.
  const sunDir = useSceneSun().light
  // Live check (enrichments --section=solar-sun): the light that casts the shadows.
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__sunLight = light

  // Give the cascade shadow maps back when the bird's-eye view is left (point
  // 546). The light and its CSM node are singletons, so three never disposes
  // them and their three render targets stayed resident for the whole session
  // — every settlement visit after the first bird's-eye frame then read three
  // render targets above the same settlement seen before it, which is what the
  // render-resource-leak invariant reported. Only the targets go; the node
  // graph is untouched, so the point-96 re-link does not come back, and three
  // re-creates them on the first bird's-eye frame after the settlement.
  useEffect(() => {
    return () => {
      releaseCascadeShadowMaps(csm as unknown as CascadedShadowNode)
    }
  }, [csm])
  // Sun shadow-map resolution follows the graphics level (design.md §21, point
  // 276): low 1024, medium 2048, high 4096 — and the touch/debug half override
  // halves it again. On the low level a very weak GPU can also tune shadows off.
  const shadowSize = useUi(effectiveShadowResolution)
  const shadowsEnabled = useUi(effectiveShadows)

  // The sun stops casting shadows if the level or the player's flag disables them.
  useEffect(() => {
    light.castShadow = shadowsEnabled
  }, [light, shadowsEnabled])

  // A mapSize change only takes effect once the existing shadow render target
  // is freed, so three rebuilds it at the new resolution.
  useEffect(() => {
    if (light.shadow.mapSize.x === shadowSize) return
    light.shadow.mapSize.set(shadowSize, shadowSize)
    const map = light.shadow.map
    if (map) {
      map.dispose()
      light.shadow.map = null as unknown as typeof map
    }
  }, [light, shadowSize])

  // Only the cascades the view can sample re-render (point 1524), selected on
  // THIS frame's camera: after the follow (priority 0), before the post render.
  // The travel ground never lies below sea level, the plane measured against.
  useTimedFrame('scene-misc', ({ camera }) => {
    const cascadesInUse = updateCascadeSkip(csm, camera as THREE.PerspectiveCamera, 0)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__cascadesInUse = cascadesInUse
  }, CASCADE_SELECT_PRIORITY)

  useTimedFrame('scene-misc', () => {
    const pos = useGame.getState().pos
    updateRangedCasters(pos.x, pos.z, useUi.getState().travelZoom, sunDir[1] / Math.max(1e-6, Math.hypot(sunDir[0], sunDir[2])))
    light.position.set(pos.x + sunDir[0] * 130, sunDir[1] * 130, pos.z + sunDir[2] * 130)
    target.position.set(pos.x, 0, pos.z)
    // Overcast dims the sun with the season (design.md §19, point 120c). The
    // wetness is Climate's per-frame scratch — one derivation for the whole
    // scene, not a second one here.
    light.intensity = SUN_BASE_INTENSITY * sunDimFactor(CURRENT_WEATHER.wetness, balance.season.weatherStrength)
      // The harmattan pall conceals the sun (Dobson 1781) — a modest extra dim.
      * (1 - CURRENT_WEATHER.dust * 0.25 * Math.min(1, Math.max(0, balance.season.weatherStrength)))
      // Lightning flash (point 166): a bright additive burst over the dimmed storm
      // light — brief (Climate decays it in <300 ms) so it reads as a bolt.
      + SUN_BASE_INTENSITY * CURRENT_WEATHER.flash * 2
  })
  return (
    <>
      <primitive object={target} dispose={null} />
      <primitive object={light} dispose={null} />
    </>
  )
}

// --- Instanced biome vegetation ---------------------------------------------

// The roster itself lives in floraSpecies.ts so the label layer's test can
// sweep the real list (point 342); the names stay local here.
type Species = FloraSpecies
const SPECIES = FLORA_SPECIES
const MAX_INSTANCES: Record<Species, number> = {
  acacia: 1600,
  jungle: 2600,
  palm: 700,
  bush: 1800,
  rock: 900,
  baobab: 260,
  termite: 620,
  deadtree: 380,
  papyrus: 1100,
  kopje: 300,
}
const CANDIDATES_PER_CHUNK = 22
// The dry-season deformation is baked into the INSTANCE MATRICES (point 175), not
// a per-instance vertex-shader attribute (which raced on WebGPU). CROWN species
// split into a trunk mesh (plain matrix) + a crown mesh whose matrix carries the
// bare-branch collapse; GROUND species (foliage class 2) fold the sprout scale
// into their single plant matrix; the rest never deform.
const GROUND_SPECIES: ReadonlySet<Species> = new Set<Species>(['bush', 'papyrus'])
// Low Details (point 276, lever 5): the low, dense dressing stops casting shadows
// — thinning the shadow pass at a barely visible cost. Trees keep their shadows.
const LOW_DETAILS_NO_SHADOW_SPECIES: ReadonlySet<Species> = new Set<Species>(['bush', 'papyrus', 'rock'])

/**
 * Species choice per terrain type; roll decides density. Region/period
 * flavor (design.md §19): baobabs, termite mounds and kopjes in the
 * savanna, dead trees at the desert edge, papyrus along rivers and lakes.
 */
function pickSpecies(type: TerrainType, roll: number, nearWater: boolean): Species | null {
  // Reed belts follow the water regardless of the biome (Nile, lakes).
  if (nearWater && type !== 'ocean' && roll < 0.55) return 'papyrus'
  switch (type) {
    case 'jungle':
      return roll < 0.8 ? 'jungle' : roll < 0.9 ? 'bush' : null
    case 'savanna':
      if (roll < 0.3) return 'acacia'
      if (roll < 0.62) return 'bush'
      if (roll < 0.68) return 'rock'
      if (roll < 0.71) return 'baobab'
      if (roll < 0.79) return 'termite'
      if (roll < 0.82) return 'kopje'
      if (roll < 0.85) return 'deadtree'
      return null
    case 'desert':
      return roll < 0.07 ? 'rock' : roll < 0.13 ? 'bush' : roll < 0.16 ? 'deadtree' : null
    case 'mountain':
      return roll < 0.34 ? 'rock' : roll < 0.42 ? 'bush' : roll < 0.46 ? 'kopje' : null
    case 'coast':
      return roll < 0.3 ? 'palm' : null
    default:
      return null
  }
}

// Large, solid dressing the traveller collides with (design.md §19): trees and
// boulder piles, by their horizontal footprint radius (before per-instance
// scale). Bushes, reeds, termite mounds and loose rocks stay passable.
const COLLIDABLE_FLORA: Partial<Record<Species, number>> = {
  acacia: 0.4,
  jungle: 0.5,
  palm: 0.32,
  baobab: 0.7,
  kopje: 1.0,
}

/** The widest circle a collidable plant can carry: the largest species at the
 *  largest per-instance scale (the `0.75 + r4 * 0.55` factor below). A query
 *  bound needs it as slop — a trunk whose CENTRE lies just outside the radius
 *  asked for still reaches into it. */
const MAX_FLORA_RADIUS = Math.max(...Object.values(COLLIDABLE_FLORA).filter((r) => r !== undefined)) * 1.3

/** Default reach of a dressing query: one travel frame's step with room to
 *  spare. Callers that place the traveller further out pass their own. */
const FLORA_QUERY_REACH = 3

interface PlacedFlora {
  species: Species
  x: number
  z: number
  height: number
  /** Per-instance hash for rotation AND scale — the collider radius derives
   *  from the same value, so its circle matches the drawn footprint. */
  r4: number
  /** Per-instance roll for the render's non-uniform y-scale. */
  roll: number
}

/**
 * The single flora placement decision (design.md §2.6, point 129): given a
 * chunk candidate, returns the instance the RENDERER draws there, or null.
 * Both the Vegetation renderer and `collidableFloraNear` call this, so a plant
 * that is not drawn (suppressed near water by `solidDressingAllowed`, above the
 * snow line, or beside a settlement) can never leave a phantom collider —
 * the invisible-wall bug of point 129, where the collision used different
 * placement logic than the render. What the collider skips is render-only
 * thinning of placed plants: the instance cap, the spawn circle, the paced
 * fill and the zoom hiding.
 */
// Exported for the communication rock (world/communicationRock.ts) and the
// placement-cache equality test (floraPlacementCache.test.ts); not a component.
// eslint-disable-next-line react/only-export-components
export function placedFloraAt(ccx: number, ccz: number, i: number, seed: number): PlacedFlora | null {
  const rx = hashChunk(ccx, ccz, i * 4, seed)
  const rz = hashChunk(ccx, ccz, i * 4 + 1, seed)
  const roll = hashChunk(ccx, ccz, i * 4 + 2, seed)
  const x = (ccx + rx) * CHUNK_SIZE
  const z = (ccz + rz) * CHUNK_SIZE
  const ll = worldToLatLon(x, z)
  const s = sampleTerrain(ll.lat, ll.lon, seed)
  if (s.height <= 0.05) return null
  // The river-distance query cap MUST exceed the reed belt's outer edge
  // (RIVER_WIDTH_DEG + 0.045) and the solid-dressing clearance
  // (RIVER_WIDTH_DEG + 0.06). The point-136 river widening pushed
  // RIVER_WIDTH_DEG to ~0.27, so the old cap of 0.3 landed INSIDE both bands:
  // far-from-river points read as "in the reed belt" (papyrus everywhere) and
  // "too close to a channel" (all trees suppressed) — the render went
  // reed-only and the collider (with its own, uncapped logic) kept phantom
  // tree circles: the point-129 invisible walls. 0.45 is the module's own
  // internal cap and clears both bands with headroom.
  const rd = riverDistance(ll.lat, ll.lon, 0.45)
  const lsd = lakeDistance(ll.lat, ll.lon, 0.1)
  const nearWater = inReedBelt(rd, lsd)
  const species = pickSpecies(s.type, roll, nearWater)
  if (!species) return null
  // The renderer's exact suppression rules, kept in lockstep (point 129):
  if (species !== 'papyrus' && !solidDressingAllowed(s.type, rd, lsd)) return null
  if (species === 'rock' && s.type === 'mountain' && s.height > 6.5) return null // snow line
  for (const p of PLACES) {
    const w = latLonToWorld(p.lat, p.lon)
    if (Math.hypot(x - w.x, z - w.z) < 4) return null
  }
  // The communication PoC's erratic must be UNMISTAKABLE against any other rock
  // nearby (work-order 482), so the dressing keeps clear of it — decided HERE,
  // in the one placement the renderer and the collider share, so the clearing
  // can never drift apart from what is drawn.
  const rock = communicationRockSite(seed)
  const rw = latLonToWorld(rock.lat, rock.lon)
  if (Math.hypot(x - rw.x, z - rw.z) < ROCK_DRESSING_CLEARANCE) return null
  const r4 = hashChunk(ccx, ccz, i * 4 + 3, seed)
  return { species, x, z, height: s.height, r4, roll }
}

// Per-chunk placement cache (docs/perf-driving-hitches.md): the placement
// decision is deterministic per (chunk, candidate, seed) and calendar-
// independent (the season tint is read separately at bake time), so the
// every-16-wu rescan of ~841 chunks only computes the chunks it has never
// decided — the rest are lookups. The render fill AND the collider read the
// SAME cached arrays, which keeps the point-129 render/collider lockstep by
// construction: one decision, one storage. Seed-keyed like the terrain chunk
// cache; bounded by evicting chunks far outside the current scan square.
const floraChunkCache = new Map<string, ReadonlyArray<PlacedFlora>>()
let floraChunkCacheSeed: number | null = null
let floraPlacementComputeCount = 0
const FLORA_CHUNK_CACHE_MAX = 4096

/** Every placed plant of one chunk, in candidate order (the fill's insertion
 *  order — the buffer-cap drop order must not change), cached per chunk. */
// Exported for the placement-cache and communication-rock tests.
// eslint-disable-next-line react/only-export-components
export function placedFloraChunk(ccx: number, ccz: number, seed: number): ReadonlyArray<PlacedFlora> {
  if (floraChunkCacheSeed !== seed) {
    floraChunkCacheSeed = seed
    floraChunkCache.clear()
  }
  const key = `${ccx},${ccz}`
  const hit = floraChunkCache.get(key)
  if (hit) return hit
  floraPlacementComputeCount += 1
  const placed: PlacedFlora[] = []
  for (let i = 0; i < CANDIDATES_PER_CHUNK; i++) {
    const p = placedFloraAt(ccx, ccz, i, seed)
    if (p) placed.push(p)
  }
  floraChunkCache.set(key, placed)
  return placed
}

/** How many chunk placement scans have actually computed (cache misses) — the
 *  test witness that a rescan recomputes only the genuinely new chunks. */
// eslint-disable-next-line react/only-export-components
export function floraPlacementComputes(): number {
  return floraPlacementComputeCount
}

function evictFloraChunkCache(cx: number, cz: number, range: number): void {
  if (floraChunkCache.size <= FLORA_CHUNK_CACHE_MAX) return
  for (const key of floraChunkCache.keys()) {
    const comma = key.indexOf(',')
    const dx = Number(key.slice(0, comma)) - cx
    const dz = Number(key.slice(comma + 1)) - cz
    if (Math.max(Math.abs(dx), Math.abs(dz)) > range + 2) floraChunkCache.delete(key)
  }
}

/**
 * Collidable dressing near a point as circles `[x, z, radius]` — derived from
 * the SAME placement the renderer draws (`placedFloraChunk`, one shared cache
 * over `placedFloraAt`), so a suppressed or unrendered plant never leaves a
 * phantom collider, and restricted to the player's chunk neighbourhood and the
 * LARGE collidable species only (small or sparse dressing never blocks — "no
 * getting stuck on a blade of grass", user decision, point 129).
 *
 * `reach` is the radius around (px,pz) the answer is COMPLETE for: every plant
 * whose circle touches that disc is returned, and the chunk neighbourhood widens
 * with it, so a caller looking further out than a step is never handed a short
 * list (work-order 610).
 */
// Exported for the collision tests (communicationRock.test.ts, which pins the
// erratic's circle to the site the scene draws); not a component.
// eslint-disable-next-line react/only-export-components
export function collidableFloraNear(
  px: number,
  pz: number,
  seed: number,
  reach = FLORA_QUERY_REACH,
): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = []
  const pcx = Math.floor(px / CHUNK_SIZE)
  const pcz = Math.floor(pz / CHUNK_SIZE)
  // Only dressing this close can block a candidate inside `reach`; the widest
  // trunk is the slop on top of it.
  const QUERY = reach + MAX_FLORA_RADIUS
  // Enough chunks that the whole query square is covered, never fewer than the
  // neighbours a step-sized query needs.
  const span = Math.max(1, Math.ceil(QUERY / CHUNK_SIZE))
  for (let dz = -span; dz <= span; dz++) {
    for (let dx = -span; dx <= span; dx++) {
      for (const placed of placedFloraChunk(pcx + dx, pcz + dz, seed)) {
        const baseR = COLLIDABLE_FLORA[placed.species]
        if (baseR === undefined) continue
        if (Math.abs(placed.x - px) > QUERY || Math.abs(placed.z - pz) > QUERY) continue
        out.push([placed.x, placed.z, baseR * (0.75 + placed.r4 * 0.55)])
      }
    }
  }
  // The erratic of the communication PoC is solid rock like the dressing it is
  // built from, and its circle comes from the SAME site the scene draws it at
  // (work-order 482) — never a second, hand-kept position.
  const rock = communicationRockSite(seed)
  const rw = latLonToWorld(rock.lat, rock.lon)
  if (Math.abs(rw.x - px) <= reach + rock.radius && Math.abs(rw.z - pz) <= reach + rock.radius) {
    out.push([rw.x, rw.z, rock.radius])
  }
  return out
}

// The vegetation InstancedMeshes are MODULE singletons (point 96): a fresh
// InstancedMesh per mount creates a fresh internal instance-matrix buffer
// node whose generated uniform name differs, so every remount produced
// byte-new shader sources for the whole dressing set and re-linked them
// synchronously after leavePlace().
// The base mesh per species (trunk/props for crown species, the whole plant
// otherwise) plus a crown mesh for the CROWN_SPECIES whose instance matrix bears
// the dry-season collapse (point 175).
interface VegetationMeshes {
  base: Record<Species, THREE.InstancedMesh>
  crown: Partial<Record<Species, THREE.InstancedMesh>>
}
const vegetationGeometryCache = new Map<number, VegetationGeometry>()
function getVegetationGeometry(scale: number): VegetationGeometry {
  const cached = vegetationGeometryCache.get(scale)
  if (cached) return cached
  const geometry = buildVegetationGeometry(scale)
  vegetationGeometryCache.set(scale, geometry)
  return geometry
}

let vegetationMeshCache: VegetationMeshes | null = null
function getVegetationMeshes(scale: number): VegetationMeshes {
  if (vegetationMeshCache) return vegetationMeshCache
  const geometry = getVegetationGeometry(scale)
  // Season tint (design.md §19.13, point 120d): only the FOLIAGE follows the
  // season — a greenness mask keeps rocks, trunks and termite mounds out of
  // it. §19.9's colors sit between the seasons: the rains deepen the green,
  // the dry season bleaches it toward straw.
  const material = new THREE.MeshStandardNodeMaterial()
  material.roughness = 0.92
  material.vertexColors = true
  // Season COLOUR by the PLANT's own position (point 151): a per-instance
  // seasonTint the CPU bakes at each rebuild, recoloured per vertex here. The
  // dry-season DEFORMATION is NOT a positionNode any more (point 175): reading
  // that per-instance attribute in the vertex stage raced its rebuild re-upload
  // on the WebGPU backend and jittered the crowns. The collapse now rides the
  // crown mesh's INSTANCE MATRIX (the stable transform path); only the colour,
  // whose per-instance re-upload race is imperceptible, still keys on the attribute.
  // Brightness lift (point 206): the GROUND multiplies its albedo by 2.6 (in
  // createTerrainMaterial;
  // ~329) but the flora never got the matching lift, and the crown greens are
  // intrinsically dark (~6-18% luminance) — under the filmic tone mapping the
  // trees read as NEAR-BLACK silhouettes even on their sunlit tops (the first
  // find of the point-203 visual sweep, user-confirmed a bug). The shared
  // FLORA_COLOR_LIFT (1.9, gated with the crown colours in flora.test.ts)
  // keeps the crowns a step darker than the boosted ground so they still read
  // as foliage. The Central reopen's remaining darkness was the JUNGLE crown
  // palette itself (sRGB->linear trap, fixed in buildJungleTree), not this lift.
  material.colorNode = seasonTintNode(vertexColor().rgb, seasonFieldTintAttrNode()).mul(FLORA_COLOR_LIFT)
  const base = {} as Record<Species, THREE.InstancedMesh>
  const crown: Partial<Record<Species, THREE.InstancedMesh>> = {}
  const makeMesh = (geo: THREE.BufferGeometry, cap: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, material, cap)
    // One baked field-tint value per instance, written where the matrices are.
    mesh.geometry.setAttribute('seasonTint', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1))
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.visible = false // shown by the first fill that gives it plants
    return mesh
  }
  for (const sp of SPECIES) {
    const cap = MAX_INSTANCES[sp]
    base[sp] = makeMesh(geometry.base[sp], cap)
    const crownGeometry = geometry.crown[sp]
    if (crownGeometry) crown[sp] = makeMesh(crownGeometry, cap)
  }
  vegetationMeshCache = { base, crown }
  return vegetationMeshCache
}

// Every detail variant shares the current instance matrices, counts and season
// tints. Swapping the geometry alone avoids a placement rebuild or a new set of
// per-mesh shader bindings when a level changes.
function applyVegetationGeometry(meshes: VegetationMeshes, scale: number): void {
  const variant = getVegetationGeometry(scale)
  const apply = (mesh: THREE.InstancedMesh, geometry: THREE.BufferGeometry) => {
    if (mesh.geometry === geometry) return
    geometry.setAttribute('seasonTint', mesh.geometry.getAttribute('seasonTint'))
    mesh.geometry = geometry
  }
  for (const sp of SPECIES) {
    apply(meshes.base[sp], variant.base[sp])
    const crownMesh = meshes.crown[sp]
    const crownGeometry = variant.crown[sp]
    if (crownMesh && crownGeometry) apply(crownMesh, crownGeometry)
  }
}

// --- Amortised, double-buffered flora fill (docs/perf-driving-hitches.md) ----
// The every-16-wu rebuild used to run its whole 841-chunk scan and matrix bake
// in one frame. A movement-step rebuild now fills SCRATCH buffers over a few
// frames (floraFillBatchSize bounds them) and swaps the completed result into
// the instance buffers atomically — the previously completed circle keeps
// drawing during the fill, and by floraStreaming's margin bound its edge stays
// beyond the fog-visible ground the whole time (points 164/171 no-pop).

interface FloraScratch {
  base: Float32Array
  crown: Float32Array | null
  tint: Float32Array
}
// Module singletons like the meshes (point 96): allocated once at the caps;
// fills never overlap (one fill at a time, restarted on a new trigger).
let floraScratchCache: Record<Species, FloraScratch> | null = null
function getFloraScratch(): Record<Species, FloraScratch> {
  if (floraScratchCache) return floraScratchCache
  const out = {} as Record<Species, FloraScratch>
  for (const sp of SPECIES) {
    out[sp] = {
      base: new Float32Array(MAX_INSTANCES[sp] * 16),
      crown: CROWN_SPECIES.has(sp) ? new Float32Array(MAX_INSTANCES[sp] * 16) : null,
      tint: new Float32Array(MAX_INSTANCES[sp]),
    }
  }
  floraScratchCache = out
  return out
}

interface FloraFill {
  /** The fill's anchor — the player position at fill START (the hysteresis
   *  anchor too, so movement during the fill counts against the margin). */
  anchorX: number
  anchorZ: number
  spawnR: number
  cx: number
  cz: number
  range: number
  offsets: ReadonlyArray<readonly [number, number]>
  next: number
  batch: number
  counts: Record<Species, number>
  collapseEnabled: boolean
  /** Flora density factor (point 310): the share of thinnable dressing drawn. */
  density: number
}

const FILL_MTX = new THREE.Matrix4()
const FILL_CROWN_MTX = new THREE.Matrix4()
const FILL_CROWN_LOCAL = new THREE.Matrix4()
const FILL_QUAT = new THREE.Quaternion()
const FILL_UP = new THREE.Vector3(0, 1, 0)
const FILL_SCL = new THREE.Vector3()
const FILL_POS = new THREE.Vector3()

function zeroSpeciesCounts(): Record<Species, number> {
  return {
    acacia: 0, jungle: 0, palm: 0, bush: 0, rock: 0,
    baobab: 0, termite: 0, deadtree: 0, papyrus: 0, kopje: 0,
  }
}

/** Process up to `limit` chunk offsets of the fill into the scratch buffers. */
function stepFloraFill(fill: FloraFill, seed: number, limit: number): void {
  const scratch = getFloraScratch()
  let processed = 0
  while (fill.next < fill.offsets.length && processed < limit) {
    const [dx, dz] = fill.offsets[fill.next]
    fill.next += 1
    processed += 1
    // ONE placement decision shared with collidableFloraNear (point 129):
    // whatever is not placed here also carries no collider.
    for (const placed of placedFloraChunk(fill.cx + dx, fill.cz + dz, seed)) {
      const { species, x, z, height, r4, roll } = placed
      // Circular streaming edge at fog far + margin (points 164/171): a plant
      // beyond it is not drawn, so the edge sits in the fog, out of sight.
      if (!floraInSpawnCircle(x, z, fill.anchorX, fill.anchorZ, fill.spawnR)) continue
      // LOW's density lever (point 310): thins only the non-collidable small
      // dressing, so no drawn-away plant keeps a collider.
      if (!floraKeptAtDensity(COLLIDABLE_FLORA[species] === undefined, r4, fill.density)) continue
      const idx = fill.counts[species]
      if (idx >= MAX_INSTANCES[species]) continue
      // This plant's own dry-season state (points 151/175): its field tint
      // drives both the baked colour and — on the CPU here, never a
      // vertex-shader attribute — the matrix-borne deformation, gated by the
      // debug toggle. dryness 0 leaves the plant at its full shape.
      const ll = worldToLatLon(x, z)
      const tintV = seasonFieldTintAt(ll.lat, ll.lon)
      const dryness = fill.collapseEnabled ? drynessFromTint(tintV) : 0
      FILL_QUAT.setFromAxisAngle(FILL_UP, r4 * Math.PI * 2)
      const sc = 0.75 + r4 * 0.55
      const yf = 0.85 + roll * 0.3
      // Ground flora (bush/papyrus, foliage class 2) sprouts from the soil: its
      // whole matrix scale withdraws toward the base in the dry season.
      const sprout = GROUND_SPECIES.has(species) ? groundSprout(dryness) : 1
      FILL_SCL.set(sc * sprout, sc * yf * sprout, sc * sprout)
      FILL_POS.set(x, height, z)
      FILL_MTX.compose(FILL_POS, FILL_QUAT, FILL_SCL)
      const s = scratch[species]
      FILL_MTX.toArray(s.base, idx * 16)
      s.tint[idx] = tintV
      if (s.crown) {
        // Bare branches (point 144) via the matrix (point 175): the crown
        // shrinks x/z toward the trunk axis and drops in y — Scale(shrink,1,
        // shrink) then a y-drop in the plant's local frame (plant × collapse).
        const { shrink, drop } = crownCollapse(dryness)
        FILL_CROWN_LOCAL.makeScale(shrink, 1, shrink)
        FILL_CROWN_LOCAL.elements[13] = -drop
        FILL_CROWN_MTX.multiplyMatrices(FILL_MTX, FILL_CROWN_LOCAL)
        FILL_CROWN_MTX.toArray(s.crown, idx * 16)
      }
      fill.counts[species] = idx + 1
    }
  }
}

/** Copy the completed scratch fill into the live instance buffers — one atomic
 *  swap, one GPU re-upload, never a partially filled circle on screen. */
function swapFloraFill(fill: FloraFill, meshes: VegetationMeshes): void {
  const scratch = getFloraScratch()
  for (const sp of SPECIES) {
    const nInst = fill.counts[sp]
    const s = scratch[sp]
    const apply = (mesh: THREE.InstancedMesh, source: Float32Array) => {
      ;(mesh.instanceMatrix.array as Float32Array).set(source.subarray(0, nInst * 16))
      mesh.count = nInst
      // An empty instanced mesh still costs a draw in the main pass and in
      // each shadow cascade (point 1524), so it is hidden until it has plants.
      mesh.visible = nInst > 0
      // Upload the live instances only, not the buffer's whole capacity.
      markInstancesForUpload(mesh.instanceMatrix, nInst)
      const tintAttr = mesh.geometry.getAttribute('seasonTint') as THREE.InstancedBufferAttribute
      ;(tintAttr.array as Float32Array).set(s.tint.subarray(0, nInst))
      markInstancesForUpload(tintAttr, nInst)
    }
    apply(meshes.base[sp], s.base)
    const crownMesh = meshes.crown[sp]
    if (crownMesh && s.crown) apply(crownMesh, s.crown)
  }
  evictFloraChunkCache(fill.cx, fill.cz, fill.range)
}

function Vegetation() {
  const seed = useGame((s) => s.seed)
  const meshScale = useUi(effectiveFloraMeshScale)
  const meshes = getVegetationMeshes(meshScale)
  useLayoutEffect(() => applyVegetationGeometry(meshes, meshScale), [meshes, meshScale])
  const lastBuild = useRef<{ x: number; z: number; fogFar: number } | null>(null)
  const hiddenRef = useRef(false)
  // Counts actual streaming rebuilds (point 171): a real rebuild signal for the
  // verify — the drawn COUNT is buffer-saturated and stable at a wide zoom, so
  // it cannot tell whether the flora followed the player.
  const rebuildCountRef = useRef(0)
  // The dry-season deformation is baked into the matrices at each rebuild
  // (point 175), so flipping the debug collapse toggle forces one re-bake.
  const lastCollapseRef = useRef(true)
  // A changed flora density (level switch, point 310) re-streams likewise.
  const lastDensityRef = useRef<number | null>(null)
  // The anchor, radius and density of the fill the meshes are DRAWING (dev
  // hook): a check comparing two fills must compare them plant by plant at
  // the same place, since the spawn circle follows the fill-start position.
  const drawnFillRef = useRef<{ x: number; z: number; spawnR: number; density: number } | null>(null)
  // The in-progress amortised fill (docs/perf-driving-hitches.md), if any.
  const fillRef = useRef<FloraFill | null>(null)

  useEffect(() => {
    lastBuild.current = null // force rebuild on new run
    fillRef.current = null
  }, [seed])

  // The low graphics level (point 276, lever 5): drop cast shadows on the low,
  // dense dressing (bush/papyrus/rock) to thin the shadow pass. Medium/high keep
  // `castShadow = true`, so they are picture-identical to today.
  const floraCastShadow = useUi(effectiveFloraCastShadow)
  useEffect(() => {
    for (const sp of SPECIES) {
      const cast = floraCastShadow || !LOW_DETAILS_NO_SHADOW_SPECIES.has(sp)
      meshes.base[sp].castShadow = cast
      const cm = meshes.crown[sp]
      if (cm) cm.castShadow = cast
    }
  }, [meshes, floraCastShadow])

  // Dev hook for the headless verification (CLAUDE.md §7.2).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__vegetation = {
      visible: () => !hiddenRef.current,
      rebuilds: () => rebuildCountRef.current,
      drawnFill: () => drawnFillRef.current,
      // The collidable dressing the traveller is actually tested against, so a
      // blocked step can be traced to the circle that blocks it.
      obstaclesNear: (x: number, z: number) => collidableFloraNear(x, z, useGame.getState().seed),
      // Every flora instance PLACED near a point (point 129), before the
      // render's spawn circle, cap and fill thin it: the phantom-collider
      // invariant asserts collidableFloraNear is a subset of this, so a
      // suppressed plant can never block. The drawn buffers are read by
      // drawnTranslations.
      renderedNear: (x: number, z: number) => {
        const seed = useGame.getState().seed
        const pcx = Math.floor(x / CHUNK_SIZE)
        const pcz = Math.floor(z / CHUNK_SIZE)
        const drawn: Array<{ x: number; z: number; species: Species }> = []
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++)
            for (const placed of placedFloraChunk(pcx + dx, pcz + dz, seed))
              drawn.push({ x: placed.x, z: placed.z, species: placed.species })
        return drawn
      },
      // The field's tint at the traveller (point 151) — the scene has no
      // global tint any more; checks read the value where the player stands.
      seasonTint: () => {
        const p = useGame.getState().pos
        return seasonFieldTintAt(-p.z / 10, p.x / 10)
      },
      // Fixed-position field reads for the point-151 witness (via the app
      // graph — a dynamic import would get a fresh module whose field is
      // untouched, the HMR trap).
      seasonTintAt: (lat: number, lon: number) => seasonFieldTintAt(lat, lon),
      seasonGreens: () => seasonFieldGreens(),
      // The (x,z) of every instance the mesh is DRAWING for a species right now
      // (point 164): the driven-stability check diffs this across chunk crosses
      // — an in-view plant that disappears and reappears would be the jump.
      drawnTranslations: (species: Species) => {
        const m = meshes.base[species]
        const arr = m.instanceMatrix.array as Float32Array
        const out: Array<[number, number]> = []
        for (let k = 0; k < m.count; k++) out.push([arr[k * 16 + 12], arr[k * 16 + 14]])
        return out
      },
      // The matrix-borne crown collapse (point 175): the x-scale ratio crown/base
      // per drawn instance equals `shrink` (1 - dryness*0.6). min < 1 means the
      // crown is collapsed (dry), ~1 means full (wet). Confirms the collapse is
      // actually applied to the crown mesh — headless can prove the wiring even
      // though the WebGPU jitter it fixes cannot be reproduced. null when the
      // species has no crown mesh or nothing is drawn.
      crownCollapse: (species: Species): { min: number; max: number; count: number } | null => {
        const cm = meshes.crown[species]
        const bm = meshes.base[species]
        if (!cm || cm.count === 0) return null
        const c = cm.instanceMatrix.array as Float32Array
        const b = bm.instanceMatrix.array as Float32Array
        let min = Infinity
        let max = -Infinity
        for (let k = 0; k < cm.count; k++) {
          const cx = Math.hypot(c[k * 16], c[k * 16 + 1], c[k * 16 + 2])
          const bx = Math.hypot(b[k * 16], b[k * 16 + 1], b[k * 16 + 2])
          const r = bx > 0 ? cx / bx : 1
          if (r < min) min = r
          if (r > max) max = r
        }
        return { min, max, count: cm.count }
      },
    }
    return () => {
      delete w.__vegetation
    }
  }, [meshes])

  useFrame(() => {
    // The foliage follows the season (design.md §19.13) through the per-position
    // season field: neutral at the half-way point, straw when dry, deepened
    // green in the rains. Strength 0 pins it to neutral. The field's greenness
    // is lerped toward the calendar, so a forced season fades in rather than
    // snapping.
    //
    // Driven by the RELATIVE greenness, not by CURRENT_WEATHER's absolute
    // wetness. The absolute reading is capped at each zone's own peak, so
    // outside the Congo it never approached 1 and the ground stayed straw all
    // year — the East African plains reached 8% green at the height of their
    // long rains. The Serengeti greens completely on less water than the Congo;
    // vegetation asks "how wet for HERE". See floraGreennessAt (systems/season.ts).
    {
      const s = useGame.getState()
      // The season field (point 151): every slot's greenness follows the
      // calendar (lerped) and the ground/vegetation sample it per POSITION —
      // the old player-position uniform made the whole scene's flora slide
      // while walking a wetness gradient.
      updateSeasonField(
        s.day, START_YEAR,
        useUi.getState().seasonWetnessOverride,
        Math.min(1, Math.max(0, balance.season.weatherStrength)),
      )
      // The Nile flood (point 138): one CPU source for the ribbon rise and the
      // canoe float height. Blended like the tint, so a debug month jump makes
      // the river rise over a moment rather than snap.
      const floodTarget = nileFloodAt(s.day, START_YEAR) * balance.season.nileFloodRise
      NILE_FLOOD.rise += (floodTarget - NILE_FLOOD.rise) * 0.02
      // Seasonal snow on the two real massifs (point 141): Atlas Nov-Apr,
      // Drakensberg Jun-Aug. Colour-only; permanent ice is baked in terrain.ts.
      const strength = Math.min(1, Math.max(0, balance.season.weatherStrength))
      setSeasonalSnow(
        seasonalSnowAt(s.day, 'atlas', START_YEAR) * strength,
        seasonalSnowAt(s.day, 'drakensberg', START_YEAR) * strength,
      )
    }
    // In the far debug zoom the dressing hides (bounded radius); the
    // far-terrain sheet carries the look out there.
    const zoom = useUi.getState().travelZoom
    const hide = zoom > VEGETATION_HIDE_ZOOM
    if (hide !== hiddenRef.current) {
      hiddenRef.current = hide
      for (const sp of SPECIES) {
        meshes.base[sp].visible = !hide && meshes.base[sp].count > 0
        const cm = meshes.crown[sp]
        if (cm) cm.visible = !hide && cm.count > 0
      }
    }
    if (hide) return
    const pos = useGame.getState().pos
    // Flipping the collapse toggle (point 175) re-bakes the matrices next tick.
    const collapseEnabled = useUi.getState().seasonCollapseEnabled
    if (collapseEnabled !== lastCollapseRef.current) {
      lastCollapseRef.current = collapseEnabled
      lastBuild.current = null
    }
    const density = effectiveFloraDensity(useUi.getState())
    if (density !== lastDensityRef.current) {
      lastDensityRef.current = density
      lastBuild.current = null
    }
    // Streaming with a rebuild hysteresis (points 164 + 171): the drawn edge is
    // a circle sized to the SEASON-FREE fog far (point 175: FLORA_FOG, not the
    // per-frame-lerped TRAVEL_FOG) — the dry-season max visible limit plus a
    // reserve, so it always sits in dense fog beyond anything the player can see.
    // A rebuild fires only once the player has moved the hysteresis step or the
    // ZOOM/region changed the far, NOT on the season's per-frame fog drift — that
    // per-frame rebuild re-uploaded the seasonTint buffer and raced the crown
    // collapse on WebGPU ("jumping trees").
    // The low graphics level (point 276, lever 5): a tighter flora fog radius
    // drops the instance count quadratically. Medium/high pass factor 1, so the
    // radius is FLORA_FOG.far exactly (picture-neutral). A changed factor moves
    // the spawn radius, so floraShouldRebuild re-streams.
    const fogFar = floraFogFar(effectiveFloraFogFactor(useUi.getState()))
    const t0 = performance.now()
    let worked = false
    if (floraShouldRebuild(pos, lastBuild.current, fogFar)) {
      // Amortised vs synchronous (docs/perf-driving-hitches.md): the plain
      // DRIVING step spreads the refill across a bounded few frames — the
      // completed old circle keeps drawing meanwhile and, by the margin bound
      // in floraStreaming.test.ts, still covers everything the fog shows. A
      // radius change (zoom/region fog), a run's first build, a remount and
      // any long jump swap synchronously as before: there the old circle no
      // longer covers (or does not exist).
      const last = lastBuild.current
      const amortise =
        last !== null &&
        Math.abs(floraSpawnRadius(fogFar) - floraSpawnRadius(last.fogFar)) < 1 &&
        Math.hypot(pos.x - last.x, pos.z - last.z) <= floraAmortiseMaxStep()
      // Anchor at fill START (the hysteresis anchor too): movement during the
      // fill counts against FLORA_SPAWN_MARGIN (floraStreaming.ts), not against a stale origin.
      lastBuild.current = { x: pos.x, z: pos.z, fogFar }
      rebuildCountRef.current++
      const rC = floraChunkRange(fogFar, CHUNK_SIZE)
      // Nearest-chunk-first (point 171): when a species' instance buffer
      // fills, the plants dropped are those of the FARTHEST chunks, so the drawn edge
      // stays a fogged circle, not a ragged chunk-order boundary.
      const offsets = chunkOffsetsByDistance(rC)
      const fill: FloraFill = {
        anchorX: pos.x,
        anchorZ: pos.z,
        spawnR: floraSpawnRadius(fogFar),
        cx: Math.floor(pos.x / CHUNK_SIZE),
        cz: Math.floor(pos.z / CHUNK_SIZE),
        range: rC,
        offsets,
        next: 0,
        batch: floraFillBatchSize(offsets.length),
        counts: zeroSpeciesCounts(),
        collapseEnabled,
        density,
      }
      fillRef.current = fill
      if (!amortise) {
        stepFloraFill(fill, seed, Infinity)
        swapFloraFill(fill, meshes)
        drawnFillRef.current = { x: fill.anchorX, z: fill.anchorZ, spawnR: fill.spawnR, density: fill.density }
        fillRef.current = null
      }
      worked = true
    }
    // Advance the in-progress fill by one bounded batch per frame; swap the
    // completed result in atomically (double-buffered — the drawn circle
    // never regresses mid-fill).
    const fill = fillRef.current
    if (fill) {
      stepFloraFill(fill, seed, fill.batch)
      if (fill.next >= fill.offsets.length) {
        swapFloraFill(fill, meshes)
        drawnFillRef.current = { x: fill.anchorX, z: fill.anchorZ, spawnR: fill.spawnR, density: fill.density }
        fillRef.current = null
      }
      worked = true
    }
    if (worked && import.meta.env.DEV) {
      const ms = performance.now() - t0
      recordBurst(PERF.flora, ms)
      markFrameWork('flora-stream', ms)
    }
  })

  return (
    <>
      {SPECIES.map((sp) => (
        <primitive key={sp} object={meshes.base[sp]} dispose={null} />
      ))}
      {SPECIES.filter((sp) => meshes.crown[sp]).map((sp) => (
        <primitive key={`${sp}-crown`} object={meshes.crown[sp]!} dispose={null} />
      ))}
    </>
  )
}

// --- Places, landmarks, player ----------------------------------------------

function PortMarker() {
  return (
    <group>
      {/* Main trading house with a flat roof */}
      <mesh position={[0, 0.7, 0]} castShadow>
        <boxGeometry args={[2.0, 1.4, 1.5]} />
        <meshStandardMaterial color="#e8dcbc" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.48, 0]} castShadow>
        <boxGeometry args={[2.2, 0.16, 1.7]} />
        <meshStandardMaterial color="#a8875a" roughness={0.9} />
      </mesh>
      {/* Annex */}
      <mesh position={[1.5, 0.5, 0.4]} castShadow>
        <boxGeometry args={[1.1, 1.0, 1.0]} />
        <meshStandardMaterial color="#dccf9f" roughness={0.85} />
      </mesh>
      {/* Watch tower with dome */}
      <mesh position={[-1.35, 1.2, 0.35]} castShadow>
        <cylinderGeometry args={[0.26, 0.32, 2.4, 8]} />
        <meshStandardMaterial color="#e0d3ae" roughness={0.85} />
      </mesh>
      <mesh position={[-1.35, 2.5, 0.35]} castShadow>
        <sphereGeometry args={[0.32, 10, 8]} />
        <meshStandardMaterial color="#b07840" roughness={0.6} metalness={0.2} />
      </mesh>
      {/* Flag */}
      <mesh position={[0.9, 2.1, -0.5]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 1.4, 5]} />
        <meshStandardMaterial color="#6b5230" />
      </mesh>
      <mesh position={[1.12, 2.6, -0.5]} castShadow>
        <boxGeometry args={[0.42, 0.26, 0.02]} />
        <meshStandardMaterial color="#b03a2e" side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Village glyph: three huts, merged into one wall and one roof mesh shared by
 *  every village marker (render/placeMarkerGlyphs.ts, point 1524). */
function VillageMarker() {
  return <GlyphMeshes parts={villageGlyph()} />
}

/** Marker for a monument site (design.md §4.4, point 273): a small three-pyramid
 *  glyph in the SW-diagonal row, so Giza reads as the pyramids on the map. */
function MonumentMarker() {
  return <GlyphMeshes parts={monumentGlyph()} />
}

function GlyphMeshes({ parts }: { parts: GlyphPart[] }) {
  return (
    <group>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} castShadow dispose={null} />
      ))}
    </group>
  )
}

/**
 * Panorama capture on settlement APPROACH (design.md §2.5, point 81): a few
 * strides before the enter radius, the travel scene renders the 360° horizon
 * band from the settlement's position — proactively, because once placeId is
 * set React switches the scene before another frame runs. The capture is
 * cached per place+seed, so entering finds it ready.
 */
const CAPTURE_APPROACH_RING = 4 // world units beyond the enter radius

function PanoramaCaptureTrigger() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useTimedFrame('scene-misc', () => {
    const s = useGame.getState()
    if (s.placeId) return
    const ring = balance.placeEnterRadius + CAPTURE_APPROACH_RING
    for (const p of PLACES) {
      const w = latLonToWorld(p.lat, p.lon)
      if (Math.hypot(w.x - s.pos.x, w.z - s.pos.z) > ring) continue
      // Kind gate (point 335): a total map over PlaceKind, so a future kind
      // must be decided about rather than silently inheriting the band.
      if (!PANORAMA_BAND_BY_KIND[p.kind]) return
      if (hasPanoramaCapture(p.id, s.seed)) return
      // Points 227/335: never capture before the terrain AROUND the capture
      // point is committed — a band shot on the first frame after leaving (or
      // right after a teleport) has no chunk meshes yet and bakes a terrainless
      // horizon (a grey line over water sheets). Retry on a later frame; the
      // traveller is still inside the ring when the chunks land.
      if (!panoramaCaptureReady(committedTerrainChunks, w.x, w.z, CHUNK_SIZE, PANORAMA_CHUNK_RADIUS)) return
      const h = Math.max(0, sampleTerrain(p.lat, p.lon, s.seed).height)
      // DEV probe (point 90 verification): a loud magenta pillar injected at
      // a known offset for exactly this capture — the place scene then
      // proves the band's compass orientation seed-independently.
      let probe: THREE.Mesh | null = null
      if (import.meta.env.DEV) {
        const off = (window as unknown as Record<string, { dx: number; dz: number } | undefined>).__panoProbeOffset
        if (off) {
          probe = new THREE.Mesh(
            new THREE.BoxGeometry(2, 8, 2),
            new THREE.MeshBasicMaterial({ color: '#ff00ff' }),
          )
          probe.position.set(w.x + off.dx, h + 4, w.z + off.dz)
          ;(scene as unknown as THREE.Scene).add(probe)
        }
      }
      // Low camera: near landmarks (Giza at Cairo) must rise ABOVE the
      // horizon line to survive onto the horizon cylinder.
      capturePanorama(
        gl as unknown as THREE.WebGPURenderer,
        scene as unknown as THREE.Scene,
        { x: w.x, y: h + 1.2, z: w.z },
        p.id,
        s.seed,
        panoramaCaptureHideNames(p.id),
        panoramaCaptureFar(PANORAMA_CHUNK_RADIUS, CHUNK_SIZE),
      )
      if (probe) {
        ;(scene as unknown as THREE.Scene).remove(probe)
        probe.geometry.dispose()
        ;(probe.material as THREE.Material).dispose()
      }
      return
    }
  })
  return null
}

function PlaceMarker({ place }: { place: PlaceDef }) {
  const t = useStrings()
  const seed = useGame((s) => s.seed)
  // A place's name is revealed only once it has been visited (design.md §17);
  // until then it shows a localized placeholder for its kind.
  const discovered = useGame((s) => placeDiscovered(place.id, s.visitedPlaces, s.landmarksSeen))
  // While the traveller stands within this settlement's enter radius, the
  // "Space to enter" hint takes over and the name-label is hidden (design.md §2.3).
  const enterHintShown = useUi((s) => s.enterPlaceId === place.id)
  const p = latLonToWorld(place.lat, place.lon)
  const y = useMemo(() => Math.max(0.2, sampleTerrain(place.lat, place.lon, seed).height), [place, seed])
  // Casts the sun shadow only near the traveller (point 1524): far markers sat
  // in the cascades' sunward beam and cost three draws per mesh for nothing.
  const groupRef = useRef<THREE.Group>(null)
  useEffect(() => (groupRef.current ? registerRangedCaster(groupRef.current) : undefined), [y])
  return (
    <group ref={groupRef} position={[p.x, y, p.z]} name={`place-marker-${place.id}`}>
      {mapPointGlyphHiddenByLandmark(place.id) ? null : place.kind === 'port' ? (
        <PortMarker />
      ) : place.kind === 'monument' ? (
        <MonumentMarker />
      ) : (
        <VillageMarker />
      )}
      {!enterHintShown && (
        <Html wrapperClass="projected-label" center position={[0, 2.9, 0]} distanceFactor={60}>
          <div className={`map-label${discovered ? '' : ' undiscovered'}`}>
            {discovered ? t.places[place.id] : t.unknownPlaces[place.kind]}
          </div>
        </Html>
      )}
    </group>
  )
}

/** Atlas-style labels for the named landmarks (design.md §4.4). */
function LandmarkLabels() {
  const t = useStrings()
  const seed = useGame((s) => s.seed)
  // A landmark's name is revealed only once it has been sighted (design.md §17,
  // the same "seen" set that earns its discovery bounty); until then a
  // localized placeholder for its kind.
  const seen = useGame((s) => s.landmarksSeen)
  const items = useMemo(() => {
    const lakes = LAKES.map((l) => ({
      key: l.id,
      kind: 'lake' as const,
      name: t.landmarks[l.id],
      lat: l.center[1],
      lon: l.center[0],
      y: 0.4,
      water: true,
    }))
    const mountains = MOUNTAINS.map((m) => ({
      key: m.id,
      kind: 'mountain' as const,
      name: t.landmarks[m.id],
      lat: m.lat,
      lon: m.lon,
      y: Math.max(0.5, sampleTerrain(m.lat, m.lon, seed).height) + 1.2,
      water: false,
    }))
    const falls = WATERFALLS.map((w) => ({
      key: w.id,
      kind: 'waterfall' as const,
      name: t.landmarks[w.id],
      lat: w.lat,
      lon: w.lon,
      y: 1.0,
      water: true,
    }))
    const g = ELEPHANT_GRAVEYARD
    const graveyard = {
      key: g.id,
      // Neutral on purpose: naming the kind would spoil what is found here.
      kind: 'site' as const,
      name: t.landmarks[g.id],
      lat: g.lat,
      lon: g.lon,
      y: Math.max(0.5, sampleTerrain(g.lat, g.lon, seed).height) + 0.8,
      water: false,
    }
    const cultural = CULTURAL_LANDMARKS.map((c) => ({
      key: c.id,
      kind: 'cultural' as const,
      name: t.landmarks[c.id],
      lat: c.lat,
      lon: c.lon,
      y: Math.max(0.5, sampleTerrain(c.lat, c.lon, seed).height) + 1.0,
      water: false,
    }))
    // Natural point-landmarks (design.md §4.4): delta and wetland read as
    // water features (water-label styling like the lakes).
    const natural = NATURAL_SITES.map((n) => ({
      key: n.id,
      kind: 'natural' as const,
      name: t.landmarks[n.id],
      lat: n.lat,
      lon: n.lon,
      y: Math.max(0.5, sampleTerrain(n.lat, n.lon, seed).height) + 1.0,
      water: n.kind === 'delta' || n.kind === 'wetland',
    }))
    // One site, one label (point 338): where a map point denotes the same site
    // as a landmark, the map point's label is the one that renders — it names
    // the place the player can enter. Keyed on shared identity, not distance.
    return [...lakes, ...mountains, ...falls, graveyard, ...cultural, ...natural].filter(
      (it) => !landmarkLabelHiddenByMapPoint(it.key),
    )
  }, [seed, t])
  return (
    <>
      {items.map((it) => {
        const p = latLonToWorld(it.lat, it.lon)
        const discovered = seen.includes(it.key)
        return (
          <Html key={it.key} wrapperClass="projected-label" center position={[p.x, it.y, p.z]} distanceFactor={60}>
            <div className={`map-label landmark${it.water ? ' water-label' : ''}${discovered ? '' : ' undiscovered'}`}>
              {discovered ? it.name : t.unknownPlaces[it.kind]}
            </div>
          </Html>
        )
      })}
    </>
  )
}

/** Free camps (design.md §6): an X of lashed poles marks each pitched camp.
 *  Its name stands here permanently, so the §17.8 Ctrl layer is told not to
 *  print the same word a second time (`permanentLabel`) — the camp stays a
 *  candidate, it is simply already labelled. */
function CampMarkers() {
  const t = useStrings()
  const camps = useGame((s) => s.freeCamps)
  const seed = useGame((s) => s.seed)
  return (
    <>
      {camps.map((c) => {
        const p = latLonToWorld(c.lat, c.lon)
        const y = Math.max(0.2, sampleTerrain(c.lat, c.lon, seed).height)
        return (
          <group
            key={c.id}
            position={[p.x, y + 0.4, p.z]}
            userData={markActor({ kind: 'camp', height: 2.2, permanentLabel: true })}
          >
            <mesh rotation={[0, 0, Math.PI / 4]} castShadow>
              <cylinderGeometry args={[0.09, 0.09, 2.0, 6]} />
              <meshStandardMaterial color="#7c5a34" roughness={0.95} />
            </mesh>
            <mesh rotation={[0, 0, -Math.PI / 4]} castShadow>
              <cylinderGeometry args={[0.09, 0.09, 2.0, 6]} />
              <meshStandardMaterial color="#7c5a34" roughness={0.95} />
            </mesh>
            <Html wrapperClass="projected-label" center position={[0, 1.5, 0]} distanceFactor={60}>
              <div className="map-label">{t.labels.camp}</div>
            </Html>
          </group>
        )
      })}
    </>
  )
}

/** Red debug cross with a label, used for the hidden objects (design.md §21). */
function HiddenCross({ lat, lon, label, scale = 1 }: { lat: number; lon: number; label: string; scale?: number }) {
  const seed = useGame((s) => s.seed)
  const p = latLonToWorld(lat, lon)
  const y = Math.max(0.2, sampleTerrain(lat, lon, seed).height)
  return (
    <group position={[p.x, y + 0.5, p.z]} scale={scale}>
      <mesh rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[2.4, 0.4, 0.4]} />
        <meshStandardMaterial color="#c0392b" />
      </mesh>
      <mesh rotation={[0, 0, -Math.PI / 4]}>
        <boxGeometry args={[2.4, 0.4, 0.4]} />
        <meshStandardMaterial color="#c0392b" />
      </mesh>
      <Html wrapperClass="projected-label" center position={[0, 1.6, 0]} distanceFactor={60}>
        <div className="map-label">{label}</div>
      </Html>
    </group>
  )
}

/**
 * Elephant graveyard (design.md §4.4/§19.18): recognisable from afar as the
 * place old elephants' water-side deaths accumulated — collapsed skeletons
 * with standing rib arches, skulls and jaws, scattered long bones, ribs and
 * ivory tusks over a bone-strewn patch of ground (point 1498: remains, never
 * whole bodies). Layout is seeded per run (graveyardRemains.ts).
 */
function ElephantGraveyard() {
  const seed = useGame((s) => s.seed)
  const layout = useMemo(() => {
    const g = ELEPHANT_GRAVEYARD
    const center = latLonToWorld(g.lat, g.lon)
    const groundY = Math.max(0.2, sampleTerrain(g.lat, g.lon, seed).height)
    return { center, groundY, remains: graveyardLayout(seed) }
  }, [seed])

  const { bones, ivory } = getGraveyardGeos(seed, layout.remains)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    const r = layout.remains
    w.__graveyard = {
      skeletons: r.skeletons.length,
      skulls: r.skeletons.length + r.skulls.length,
      tusks: r.tusks.length,
      bones: r.longBones.length + r.ribs.length,
      // No whole elephant body stands on the site: the tallest remains (the
      // rib arches) stay low, in world units above the ground.
      remainsHeight: (bones.computeBoundingBox(), bones.boundingBox!.max.y),
      x: layout.center.x,
      z: layout.center.z,
    }
    return () => {
      delete w.__graveyard
    }
  }, [layout, bones])

  return (
    <group position={[layout.center.x, layout.groundY, layout.center.z]}>
      {/* Bone-strewn pale ground patch. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <circleGeometry args={[8, 28]} />
        <meshStandardMaterial color="#b9ad90" roughness={1} />
      </mesh>
      <mesh geometry={bones} material={REMAINS_MATERIAL} castShadow receiveShadow dispose={null} />
      <mesh geometry={ivory} material={REMAINS_IVORY_MATERIAL} castShadow dispose={null} />
    </group>
  )
}

// The erratic's geometry, a module singleton like the other cached travel-scene
// geometries (point 96): a fresh one per mount would re-link its shader program
// on every return from a settlement.
let erraticGeoCache: THREE.BufferGeometry | null = null
function getErraticGeo(): THREE.BufferGeometry {
  if (!erraticGeoCache) erraticGeoCache = buildErraticBoulder()
  return erraticGeoCache
}

/**
 * The communication PoC's landmark boulder (work-order 482, dug at in 487;
 * docs/communication-poc-spec.md). The chief's drum message sends the player
 * UPSTREAM along the river to "the big rock", so the rock is a real feature of
 * the bird's-eye world — outside the village, standing alone on the Niger's
 * bank, with the dressing cleared around it so nothing else can be mistaken for
 * it. Position, footprint and dig spot all come from the ONE seeded site
 * (world/communicationRock.ts), so the picture and the shovel cannot disagree.
 *
 * Drawn inside `travel-dressing`, with the trees and animals: like them it is
 * travel-scale symbolism, and the settlement panorama (which captures the map
 * landscape at person scale) would put a 30-km monolith on the horizon.
 */
function CommunicationRock() {
  const seed = useGame((s) => s.seed)
  const castShadow = useUi(effectiveFloraCastShadow)
  const site = useMemo(() => {
    const s = communicationRockSite(seed)
    const p = latLonToWorld(s.lat, s.lon)
    // The block's base sits AT the ground the terrain mesh draws — the site's
    // own `groundY`, not a clamped height (work-order 585). The floor of 0.2
    // this used to carry lifted the boulder off every stretch of bank lying
    // below it, and the player looked under a rock that stood on nothing.
    return { ...s, x: p.x, z: p.z, y: s.groundY }
  }, [seed])

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    const village = placeById(ROCK_VILLAGE_ID)
    w.__communicationRock = {
      lat: site.lat,
      lon: site.lon,
      // The village the message is spoken in — the verification photographs
      // both ends of the errand from this one hook.
      village: { lat: village.lat, lon: village.lon },
      x: site.x,
      z: site.z,
      y: site.y,
      // What the ground under the block is, so a verification can ask whether
      // the drawn base and the drawn ground are the same height (work-order 585)
      // instead of trusting that they are.
      groundY: site.groundY,
      radius: site.radius,
      height: site.height,
      upstreamDeg: site.upstreamDeg,
    }
    return () => {
      delete w.__communicationRock
    }
  }, [site])

  return (
    <mesh
      geometry={getErraticGeo()}
      material={LANDMARK_MATERIAL}
      position={[site.x, site.y, site.z]}
      rotation={[0, site.yaw, 0]}
      castShadow={castShadow}
      receiveShadow
      dispose={null}
    />
  )
}

/**
 * Built cultural landmarks (design.md §4.4): the pyramids of Meroë, Great
 * Zimbabwe, the rock-hewn churches of Lalibela, the coastal ruins of Kilwa,
 * the stelae of Aksum, the Gondarine castles, the Bandiagara cliff dwellings
 * the pyramids of Giza and the rock temples of Abu Simbel, each placed at its real ~1890 position with a
 * per-run yaw jitter (Giza, Abu Simbel and Bandiagara excepted). Achievements of African civilisations — the discovery journal
 * (§16) carries that framing.
 */
function CulturalLandmarks() {
  const fitted = useGame((s) => s.spentSockets.includes('bandiagara-talus'))
  const seed = useGame((s) => s.seed)
  const geos = useMemo(
    () => ({
      pyramids: buildMeroePyramids(),
      // The Sphinx is its own mesh below (FieldSphinx, the picture checks' probe).
      'giza-pyramids': buildGizaPyramids('landmark', false),
      'rock-temples': buildRockTemples(),
      'stone-city': buildStoneCity(),
      'rock-churches': buildRockChurches(),
      'coastal-ruins': buildCoastalRuins(),
      stelae: buildStelae(),
      castles: buildCastles(),
      'cliff-dwellings': buildCliffDwellings(),
    }),
    [],
  )
  const material = LANDMARK_MATERIAL
  const items = useMemo(
    () =>
      CULTURAL_LANDMARKS.map((c, i) => {
        const w = latLonToWorld(c.lat, c.lon)
        const y = Math.max(0.2, sampleTerrain(c.lat, c.lon, seed).height)
        // Seeded per-run, per-site yaw so orientation varies between
        // playthroughs — except Giza: its row diagonal (Khufu NE) and the
        // east-facing Sphinx are real geography the geometry encodes, and the
        // west-bank footprint clearance assumes the unrotated extent. The
        // Bandiagara cliff is held unrotated too; its talus socket is built for
        // that orientation. Abu Simbel's facades face the river (the turn is
        // in its geometry), so it is held unrotated as well.
        const yaw = (c.kind === 'giza-pyramids' || c.kind === 'rock-temples' || c.id === 'bandiagara') ? 0 : mulberry32((seed ^ (0x9e3779b1 * (i + 1))) >>> 0)() * Math.PI * 2
        return { id: c.id, kind: c.kind, x: w.x, z: w.z, y, yaw }
      }),
    [seed],
  )

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__culturalLandmarks = { count: items.length, ids: items.map((it) => it.id) }
    return () => {
      delete w.__culturalLandmarks
    }
  }, [items])

  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose())
    },
    [geos, material],
  )

  return (
    <>
      {items.map((it) => (
        <group key={it.id} position={[it.x, it.y, it.z]} rotation={[0, it.yaw, 0]}>
        {it.id === 'bandiagara' && <TalusSocket fitted={fitted} />}
        <mesh
          geometry={geos[it.kind]}
          material={material}
          castShadow
          receiveShadow
          dispose={null}
        />
        {it.kind === 'giza-pyramids' && <FieldSphinx lod="landmark" material={material} probe="__gizaTravelSphinx" castShadow />}
        </group>
      ))}
    </>
  )
}

/**
 * Natural point-landmarks (design.md §4.4): the Ngorongoro crater, the
 * smoking Ol Doinyo Lengai, the Okavango delta and the Sudd — built like
 * CulturalLandmarks (shared vertex-color material, per-run yaw, disposal, DEV
 * hook), except that the Sudd aims its yaw at its nearest river channel.
 */
function NaturalSites() {
  const seed = useGame((s) => s.seed)
  const geos = useMemo(
    () => ({
      crater: buildCrater(),
      volcano: buildVolcano(),
      delta: buildDelta(),
      deltaWater: buildDeltaWater(),
      wetland: buildWetland(),
    }),
    [],
  )
  const material = LANDMARK_MATERIAL
  const items = useMemo(
    () =>
      NATURAL_SITES.map((n, i) => {
        const w = latLonToWorld(n.lat, n.lon)
        const y = Math.max(0.2, sampleTerrain(n.lat, n.lon, seed).height)
        // Seeded per-run, per-site yaw so orientation varies between playthroughs.
        let yaw = mulberry32((seed ^ (0x85ebca6b * (i + 1))) >>> 0)() * Math.PI * 2
        if (n.id === 'sudd') {
          // The marsh reaches TOWARD its river (point 189): the build's +z axis
          // is the riverward tongue, so aim it at the nearest channel sample —
          // a random yaw left the swamp reading as a pond detached from the
          // White Nile (the user report). Probe a small ring for the direction.
          let best = Infinity
          for (let k = 0; k < 16; k++) {
            const ang = (k / 16) * Math.PI * 2
            const pll = worldToLatLon(w.x + Math.sin(ang) * 3, w.z + Math.cos(ang) * 3)
            const rd = riverDistance(pll.lat, pll.lon, 1.2)
            if (rd < best) {
              best = rd
              yaw = ang
            }
          }
        }
        return { id: n.id, kind: n.kind, x: w.x, z: w.z, y, yaw }
      }),
    [seed],
  )

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__naturalSites = {
      count: items.length,
      ids: items.map((it) => it.id),
      // Point 139 — read through the app graph (the HMR fresh-instance trap).
      deltaFlood: () => deltaFlood.current,
      deltaWaterScale: () => deltaWaterRef.current?.scale.x ?? null,
    }
    return () => {
      delete w.__naturalSites
    }
  }, [items])

  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose())
    },
    [geos, material],
  )

  // The Okavango inversion (point 139): the delta's water fan swells to its
  // peak in the LOCAL dry season (Jun-Aug) and shrinks when Botswana's own
  // rains fall — the Angolan flood pulse arriving half a year late. Scaled at
  // OBJECT level (whole mesh, affine): safe where per-vertex mask displacement
  // is not (the bare-branches shards, point 144).
  const deltaWaterRef = useRef<THREE.Mesh>(null)
  const deltaFlood = useRef(0)
  useTimedFrame('scene-misc', () => {
    const m = deltaWaterRef.current
    if (!m) return
    const target = okavangoFloodAt(useGame.getState().day, START_YEAR)
    deltaFlood.current += (target - deltaFlood.current) * 0.02
    const sc = 0.7 + deltaFlood.current * 0.55 // 0.7 at low water .. 1.25 at the July peak
    m.scale.set(sc, 1, sc)
  })

  return (
    <>
      {items.map((it) => (
        <group key={it.id} position={[it.x, it.y, it.z]} rotation={[0, it.yaw, 0]}>
          <mesh geometry={geos[it.kind]} material={material} castShadow receiveShadow dispose={null} />
          {it.kind === 'delta' && (
            <mesh
              ref={deltaWaterRef}
              geometry={geos.deltaWater}
              material={material}
              receiveShadow
              dispose={null}
            />
          )}
        </group>
      ))}
    </>
  )
}

/** Debug-only markers for hidden objects: grave and treasure caches (§21). */
function GraveMarker() {
  const t = useStrings()
  const grave = useGame((s) => s.graveLatLon)
  const sites = useGame((s) => s.treasureSites)
  useGame((s) => s.balanceVersion) // re-render when debug toggles change
  if (!balance.showHiddenObjects) return null
  return (
    <>
      <HiddenCross lat={grave.lat} lon={grave.lon} label={t.labels.graveDebug} />
      {sites.filter((s) => !s.dug).map((s, i) => (
        <HiddenCross key={i} lat={s.lat} lon={s.lon} label={t.treasures[s.treasure]} scale={0.7} />
      ))}
    </>
  )
}

/** The shoulder line of the standing adult man (render/figureBody.ts). */
const FIGURE_SHOULDER_Y = FIGURE_STATURE * 0.815
/** The traveller's cloth palette: one cloth, no rank. */
const TRAVELLER_PALETTE: readonly string[] = [TRAVELLER_LOOK.khaki]
const _crownAt = new THREE.Vector3()

/** The dugout hull + gunwale rim, reused by the ridden and the dragged canoe. */
function CanoeHull() {
  return (
    <>
      {/* Hull: an elongated open bowl. */}
      <mesh position={[0, -0.02, 0]} scale={[0.72, 0.46, 2.15]} castShadow receiveShadow>
        <sphereGeometry args={[0.5, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#5a3f28" roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {/* Solid floor across the hull interior: reads as the canoe's bottom and
          keeps the ground (on land) or the water — river ribbon or sea plane —
          from showing up through the open hull. */}
      <mesh position={[0, -0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.68, 2.0, 1]} receiveShadow>
        <circleGeometry args={[0.5, 24]} />
        <meshStandardMaterial color="#4a3420" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* Gunwale rim — the boat's outline reads clearly from the bird's eye. */}
      <mesh position={[0, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.74, 2.18, 1]} castShadow>
        <torusGeometry args={[0.5, 0.045, 8, 24]} />
        <meshStandardMaterial color="#7a5836" roughness={0.8} />
      </mesh>
    </>
  )
}

/** A canoe paddle: a shaft with a flat blade, carried with the stowed (dragged)
 *  canoe; the ridden canoe draws its own paddle inline. */
function CanoePaddle() {
  return (
    <>
      <mesh castShadow>
        <cylinderGeometry args={[0.028, 0.028, 0.7, 6]} />
        <meshStandardMaterial color="#8a6a3e" roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.44, 0]} castShadow>
        <boxGeometry args={[0.12, 0.3, 0.02]} />
        <meshStandardMaterial color="#8a6a3e" roughness={0.9} />
      </mesh>
    </>
  )
}

/** The expedition leader: khaki outfit, pith helmet, backpack. */
function Player() {
  const ref = useRef<THREE.Group>(null)
  const inner = useRef<THREE.Group>(null)
  const boat = useRef<THREE.Group>(null)
  const carry = useRef<THREE.Group>(null)
  const paddle = useRef<THREE.Group>(null)
  const woundLight = useRef<THREE.Group>(null)
  const woundSevere = useRef<THREE.Group>(null)
  const woundShoulders = useRef<THREE.Group>(null)
  const follow = useRef<THREE.Group>(null)
  /** The primitive body's distance-driven stride; the skinned one measures its own. */
  const gait = useRef(0)
  const walked = useRef(0)
  /** Kneels in the canoe: the legs fold into the hull. */
  const kneeling = useRef(false)
  const cadence = useMemo(() => gaitCadence(FIGURE_LIMBS.hipY), [])
  const look = useFigureLook(null, TRAVELLER_PALETTE, 'expedition')
  const limbSegments = useUi(effectiveFigureLimbSegments)
  const heading = useRef(0)
  const last = useRef<{ x: number; z: number } | null>(null)
  const bobTime = useRef(0)
  const wasCanoeing = useRef<boolean | null>(null)
  const wasCarrying = useRef<boolean | null>(null)
  const trailRef = useRef<TrailPoint | null>(null)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    // The drawn traveller, for the figure census of the verification.
    const w = window as unknown as Record<string, unknown>
    w.__travellerRoot = ref.current
    return () => {
      delete w.__player
      delete w.__travellerRoot
    }
  }, [])

  useTimedFrame('travel-core', (_, dt) => {
    const s = useGame.getState()
    if (!ref.current) return
    const ll = worldToLatLon(s.pos.x, s.pos.z)
    const t = sampleTerrain(ll.lat, ll.lon, s.seed)
    ref.current.position.set(s.pos.x, Math.max(0, t.height), s.pos.z)

    // With a canoe in the pack (possession-based, like the HUD canoe glow):
    // on water the explorer rides it, on land he drags it along behind him
    // (design.md §7/§11).
    const hasCanoe = (s.equipment.canoe ?? 0) > 0
    const onWater = t.type === 'water' || t.type === 'ocean'
    bobTime.current += dt

    // Face the movement direction; the gait carries the walk's rise and fall.
    const prev = last.current
    let moving = false
    if (prev) {
      const dx = s.pos.x - prev.x
      const dz = s.pos.z - prev.z
      moving = Math.hypot(dx, dz) > 0.001
      if (moving) {
        const target = Math.atan2(dx, dz)
        let diff = target - heading.current
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        heading.current += diff * Math.min(1, dt * 10)
        walked.current += Math.hypot(dx, dz)
      }
    }

    // Float the canoe on the rendered water surface (waterSurface.ts): the
    // river ribbon rides its axis rows above the bed and the lake sheet sits
    // just above the lake-wide bedMax, and the float height comes from that
    // same construction — the local bed under the hull can lie far lower
    // where the relief slopes across the channel, and floating on it sank
    // the hull under the ribbon (design.md §7/§11.3). The sea plane sits at
    // ~0 and covers everything else. The query runs on water- and
    // ocean-typed ground, and waterSurfaceY finds the ribbon by river
    // proximity, so a mouth cell misclassified as ocean keeps the lift.
    const refY = Math.max(0, t.height)
    // Query the surface whenever the traveller is ON water — riding or
    // swimming (point 152): the swimmer floats on the SAME rendered surface
    // the canoe rides. Lake Edward made the old terrain-height walk plain:
    // its sheet spans the lake-wide bedMax high above the carved rift bed,
    // so the figure walked the bottom, readable through the water.
    const surfaceY = onWater ? (waterSurfaceY(ll.lat, ll.lon, s.seed, t.height) ?? 0) : 0
    const wounds = s.afflictions.wounds
    const pose = travellerPose({ hasCanoe, onWater, wounds, surfaceY, refY, bobTime: bobTime.current })
    const { canoeing, carrying } = pose

    if (inner.current) {
      inner.current.rotation.y = heading.current
      inner.current.position.y = pose.figureY
    }
    if (boat.current) {
      boat.current.rotation.y = heading.current
      boat.current.position.y = pose.boatY
    }
    // A gentle, one-sided paddle stroke while riding.
    if (paddle.current) paddle.current.rotation.x = 0.35 + Math.sin(bobTime.current * 3.2) * 0.4

    // Dragged canoe (design.md §7/§11): a trailer behind the walked path,
    // swung clear of stones, trees, animals and settlement edges, lying on
    // the terrain (pitch to the tail's ground, roll on cross-slopes).
    if (carrying && carry.current) {
      const obstacles = collidableFloraNear(s.pos.x, s.pos.z, s.seed)
      for (const a of collidableAnimalsNear(s.pos.x, s.pos.z, CANOE_TRAIL_FAR + 2)) obstacles.push(a)
      for (const p of PLACES) {
        const w = latLonToWorld(p.lat, p.lon)
        if (Math.hypot(w.x - s.pos.x, w.z - s.pos.z) < CANOE_TRAIL_FAR + 4) obstacles.push([w.x, w.z, 1.6])
      }
      // The rendered water sheet is a hard bound for the dragged hull: the
      // trailer swings to land rather than piercing a river/lake surface or
      // the sea at a bank (user-reported clipping).
      const isWater = (x: number, z: number) => {
        const g = worldToLatLon(x, z)
        const t = sampleTerrain(g.lat, g.lon, s.seed)
        return t.type === 'ocean' || waterSurfaceY(g.lat, g.lon, s.seed, t.height) !== null
      }
      const trail = updateTrailPoint(s.pos.x, s.pos.z, trailRef.current, heading.current, obstacles, isWater)
      trailRef.current = trail
      const groundAt = (x: number, z: number) => {
        const g = worldToLatLon(x, z)
        return Math.max(0, sampleTerrain(g.lat, g.lon, s.seed).height)
      }
      const dLen = Math.hypot(trail.x - s.pos.x, trail.z - s.pos.z) || 1
      const pdx = -(trail.z - s.pos.z) / dLen
      const pdz = (trail.x - s.pos.x) / dLen
      const gT = groundAt(trail.x, trail.z)
      const gL = groundAt(trail.x + pdx * 0.7, trail.z + pdz * 0.7)
      const gR = groundAt(trail.x - pdx * 0.7, trail.z - pdz * 0.7)
      const drag = canoeDragPose(s.pos.x, s.pos.z, refY, trail, gT, gL, gR)
      carry.current.rotation.order = 'YXZ'
      carry.current.position.set(drag.centreX, drag.centreY, drag.centreZ)
      carry.current.rotation.set(drag.pitch, drag.yaw, drag.roll)
      if (import.meta.env.DEV) {
        const w = window as unknown as Record<string, Record<string, unknown>>
        if (w.__player) {
          w.__player.drag = {
            x: trail.x,
            z: trail.z,
            ground: gT,
            farY: refY + drag.centreY + (CANOE_DRAG_LEN / 2) * Math.tan(drag.pitch),
            pitch: drag.pitch,
            roll: drag.roll,
          }
        }
      }
    } else if (!carrying) {
      trailRef.current = null
    }

    // Boat and load show on a flip of their state; the wound marks, scaling
    // with severity (design.md §6/§16), are set every frame below.
    if (wasCanoeing.current !== canoeing || wasCarrying.current !== carrying) {
      wasCanoeing.current = canoeing
      wasCarrying.current = carrying
      if (boat.current) boat.current.visible = canoeing
      if (carry.current) carry.current.visible = carrying
    }
    kneeling.current = pose.kneeling
    gait.current = gaitPhase(walked.current, cadence)
    // Every frame, not on the flip: the helmet's marks remount with the body
    // when the glTF asset arrives or the detail level changes.
    if (woundLight.current) woundLight.current.visible = pose.woundLight
    if (woundSevere.current) woundSevere.current.visible = pose.woundSevere
    if (woundShoulders.current) woundShoulders.current.visible = pose.woundShoulders
    // Pack and shoulder marks follow the drawn crown down into the kneel.
    const crown = inner.current?.getObjectByName('figure-crown')
    if (crown && inner.current && follow.current) {
      inner.current.updateWorldMatrix(true, true)
      crown.getWorldPosition(_crownAt)
      inner.current.worldToLocal(_crownAt)
      follow.current.position.y = _crownAt.y - FIGURE_STATURE
    }
    if (import.meta.env.DEV) {
      // Merged EVERY frame, not inside the change gate above: the gate only
      // fires when canoe/carry state FLIPS, so a check that jumped the
      // player (e.g. onto Lake Edward, point 152) read a stale snapshot from
      // wherever the last flip happened. Object.assign, not replacement —
      // the drag block earlier in this frame writes __player.drag and a
      // fresh object every frame would drop it.
      const w = window as unknown as { __player?: Record<string, unknown> }
      w.__player = Object.assign(w.__player ?? {}, {
        canoeing,
        carrying,
        wounds,
        // Point 152: the swim float, checkable — the figure's local lift
        // and the surface/ground samples it derives from.
        swimming: pose.swimming,
        swimImmersion: SWIM_IMMERSION,
        figureLocalY: inner.current?.position.y ?? 0,
        surfaceY,
        refY,
      })
    }
    last.current = { x: s.pos.x, z: s.pos.z }
  })

  return (
    <group ref={ref} name="traveller-root">
      {/* Ridden dugout, shown only while travelling water (toggled in useFrame).
          The traveller's OWN boat: marked, but never named by the §17.8 layer,
          which says what the player is looking AT — a canoe set down in the
          world is that, the one he sits in is not. */}
      <group
        ref={boat}
        visible={false}
        userData={markActor({ kind: 'canoe', height: 0.9, ownedByPlayer: true })}
      >
        <CanoeHull />
        {/* Paddle held to the right, dipping with the stroke. */}
        <group ref={paddle} position={[0.34, 0.16, 0.05]}>
          <mesh position={[0, 0, 0.34]} rotation={[0.32, 0, 0]} castShadow>
            <cylinderGeometry args={[0.028, 0.028, 0.7, 6]} />
            <meshStandardMaterial color="#8a6a3e" roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.16, 0.62]} rotation={[0.32, 0, 0]} castShadow>
            <boxGeometry args={[0.12, 0.02, 0.3]} />
            <meshStandardMaterial color="#8a6a3e" roughness={0.9} />
          </mesh>
        </group>
      </group>
      {/* Dragged canoe on land: a trailer following the walked path around
          obstacles, lying on the terrain behind the figure (posed per frame
          from canoeDrag.ts — child of the root, not of the yawing figure). */}
      <group
        ref={carry}
        visible={false}
        userData={markActor({ kind: 'canoe', height: 0.7, ownedByPlayer: true })}
      >
        <CanoeHull />
        {/* Paddle stowed lengthwise inside the hull. */}
        <group position={[0.09, 0.0, 0.1]} rotation={[Math.PI / 2, 0, 0.05]}>
          <CanoePaddle />
        </group>
      </group>
      <group ref={inner}>
        {/* The expedition leader on the villagers' figure body (skinned and
            dressed on medium/high, primitive on low) at their stature, in
            khaki drill with the sun helmet (docs/giza-1890.md §4.1). He walks
            by his own measured ground speed and kneels in the canoe, his legs
            folded into the hull. Never named by the Ctrl layer: he is the
            player. From the steep bird's-eye the crown and shoulders are what
            read, so the wound marks sit there: light, a bandage strap over the
            helmet with a blood spot; severe, the strap runs red and blood soaks
            both shoulders (design.md §6), toggled in useFrame. */}
        <LimbDetailContext.Provider value={limbSegments}>
          <FigureLookContext.Provider value={look}>
            <Figure
              cloth={TRAVELLER_LOOK.khaki}
              skin={TRAVELLER_LOOK.skin}
              sex="male"
              age="adult"
              legs
              gait={gait}
              kneeling={kneeling}
              ownedByPlayer
              headProp={
                <SunHelmet colour={TRAVELLER_LOOK.sunHelmet}>
                  <group ref={woundLight} visible={false}>
                    <mesh position={[0, 0.03, 0]} castShadow>
                      <boxGeometry args={[0.065, 0.026, 0.23]} />
                      <meshStandardMaterial color="#ece6d6" roughness={1} />
                    </mesh>
                    <mesh position={[0, 0.045, 0.05]} rotation={[-Math.PI / 2, 0, 0]}>
                      <circleGeometry args={[0.032, 12]} />
                      <meshStandardMaterial color="#a01c1c" roughness={0.8} side={THREE.DoubleSide} />
                    </mesh>
                  </group>
                  <group ref={woundSevere} visible={false}>
                    <mesh position={[0, 0.032, 0]}>
                      <boxGeometry args={[0.07, 0.03, 0.24]} />
                      <meshStandardMaterial color="#8a1717" roughness={0.85} />
                    </mesh>
                  </group>
                </SunHelmet>
              }
            />
          </FigureLookContext.Provider>
        </LimbDetailContext.Provider>
        {/* Authored at the standing figure's heights; lowered each frame with
            the drawn crown, so pack and shoulders follow the kneel. */}
        <group ref={follow}>
          {/* Backpack — on the BACK (local -z; +z is the heading, see TRAVELLER_PACK). */}
          <mesh position={[...TRAVELLER_PACK.offset]} castShadow>
            <boxGeometry args={[...TRAVELLER_PACK.size]} />
            <meshStandardMaterial color={TRAVELLER_LOOK.pack} roughness={0.95} />
          </mesh>
          {/* Blood soaking both shoulders (top-facing, reads from above). */}
          <group ref={woundShoulders} visible={false}>
            <mesh position={[-0.15, FIGURE_SHOULDER_Y, 0]}>
              <sphereGeometry args={[0.07, 12, 8]} />
              <meshStandardMaterial color="#8a1717" roughness={0.85} />
            </mesh>
            <mesh position={[0.15, FIGURE_SHOULDER_Y, 0]}>
              <sphereGeometry args={[0.06, 12, 8]} />
              <meshStandardMaterial color="#7a1414" roughness={0.85} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

export function TravelScene() {
  const sun = useSceneSun()
  const camera = useThree((s) => s.camera)
  const setPrompt = useUi((s) => s.setPrompt)
  /** Stall watch (work-order 604): a held input that gets nowhere raises the
   *  hint naming the escape key — it never frees the traveller by itself. */
  const travelStall = useRef(newStallState(useGame.getState().pos.x, useGame.getState().pos.z))
  /** The smoothed point the bird's-eye camera hangs from and aims at (point 1286). */
  const follow = useRef<FollowState>(followAt(useGame.getState().pos.x, useGame.getState().pos.z, useUi.getState().travelZoom))

  // Snap the camera to the follow pose on mount (no visible flight from the
  // previous first-person pose). On unmount the near plane returns to the
  // first-person default — the debug zoom range widens it (depth precision),
  // and the shared camera must never carry that into another scene.
  useEffect(() => {
    const pos = useGame.getState().pos
    follow.current = followAt(pos.x, pos.z, useUi.getState().travelZoom)
    const pose = followPose(follow.current, CAMERA_OFFSET, travelSouthShift(camera))
    camera.position.set(...pose.position)
    camera.lookAt(...pose.target)
    return () => {
      camera.near = 0.1
      camera.updateProjectionMatrix()
    }
  }, [camera])

  // Install the shared frame-visibility test (point 165): the wildlife
  // guarantee-seeders read it to place animals OUTSIDE the rendered frame so
  // nothing pops into view. Projects a ground point via the LIVE camera to NDC
  // (the real frustum, not an assumed 100×zoom radius — the point-172 lesson),
  // with an edge margin so a borderline placement that camera jitter would flip
  // into view counts as on-screen too. Production, not a dev hook.
  useEffect(() => {
    setFrameVisibilityTest((x, z) => pointOnScreen(camera, x, 0, z, FRAME_EDGE_MARGIN))
    return () => setFrameVisibilityTest(null)
  }, [camera])

  // Dev hook (point 171): the REAL ground radius the camera covers, by casting
  // the frustum corners/edges to the y=0 plane and taking the farthest hit from
  // the player. This is the measured view radius the flora streaming must clear
  // — not the assumed 100×zoom that let point 164's check pass while plants
  // still popped in sight.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    const ray = new THREE.Raycaster()
    const CORNERS: Array<[number, number]> = [
      [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [-1, 0], [1, 0],
    ]
    const proj = new THREE.Vector3()
    w.__camera = {
      groundViewRadius: () => {
        const p = useGame.getState().pos
        let maxD = 0
        for (const [nx, ny] of CORNERS) {
          ray.setFromCamera(new THREE.Vector2(nx, ny), camera)
          const dy = ray.ray.direction.y
          if (dy >= -1e-6) continue // ray points at or above the horizon
          const t = -ray.ray.origin.y / dy
          if (t <= 0 || !isFinite(t)) continue
          const gx = ray.ray.origin.x + ray.ray.direction.x * t
          const gz = ray.ray.origin.z + ray.ray.direction.z * t
          maxD = Math.max(maxD, Math.hypot(gx - p.x, gz - p.z))
        }
        return maxD
      },
      // Project a ground point (x, y, z) to NDC — the PICTURE-truthful test of
      // what the player sees (point 171): a plant is on screen iff both NDC
      // components are within [-1, 1] and it is in front of the camera (z<1).
      // The real visible extent is the frustum, not the fog far (which clearView
      // pushes to the horizon at a wide zoom), so a pop must be judged on screen,
      // never against a computed radius.
      ndc: (x: number, z: number, y = 0) => {
        proj.set(x, y, z).project(camera)
        return { x: proj.x, y: proj.y, z: proj.z }
      },
      onScreen: (x: number, z: number, y = 0) => {
        proj.set(x, y, z).project(camera)
        return proj.z < 1 && Math.abs(proj.x) <= 1 && Math.abs(proj.y) <= 1
      },
      // The camera's unit view direction (point 1286): constant while walking
      // and on a stop, since position and aim share one follow point.
      viewDir: () => {
        const d = camera.getWorldDirection(new THREE.Vector3())
        return { x: d.x, y: d.y, z: d.z }
      },
      // How far south of the traveller the camera aims at the current zoom
      // (design.md §2.1 south reach): the frame centre is this far south, so
      // the traveller sits above the picture centre.
      aimShift: () => travelSouthShift(camera) * useUi.getState().travelZoom,
      // True once the bird's-eye camera has caught up to its lerp target in the
      // ground plane (point 177/165; the height eases on the same follow and is
      // not checked): the camera eases toward (pos.x, .y*zoom, pos.z + (.z+shift)*zoom)
      // on a dt-scaled follow (point 1286), a jump snaps. A
      // teleport-then-fixed-sleep verification revealed just-seeded off-screen
      // animals purely by the still-moving camera under load; polling this before
      // scanning removes that reveal-by-camera-motion false pop.
      settled: () => {
        const p = useGame.getState().pos
        const zoom = useUi.getState().travelZoom
        return (
          Math.abs(camera.position.x - p.x) < 0.5 &&
          Math.abs(camera.position.z - (p.z + (CAMERA_OFFSET.z + travelSouthShift(camera)) * zoom)) < 0.5
        )
      },
    }
    return () => {
      delete w.__camera
    }
  }, [camera])

  // Mouse-wheel zoom (design.md §21): always available; zooming out beyond
  // the default distance requires the debug unlock (clamped in setTravelZoom).
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const ui = useUi.getState()
      if (ui.dialog) return
      // Point 325: a wheel over a scrollable overlay (debug menu, journal, load
      // table) scrolls THAT panel only — scrolling the long debug panel must
      // not zoom the view underneath it.
      if (!wheelTargetsScene(e.target)) return
      ui.setTravelZoom(ui.travelZoom * Math.exp(e.deltaY * 0.0009))
    }
    window.addEventListener('wheel', onWheel, { passive: true })
    // Dev-only readiness flag for the headless verification (CLAUDE.md §7.2):
    // the wheel zoom only responds while this travel scene is mounted.
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__travelWheelReady = true
    return () => {
      window.removeEventListener('wheel', onWheel)
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__travelWheelReady = false
    }
  }, [])

  // DEV attribution probe (docs/perf-driving-hitches.md): the per-burst cost
  // of the terrain/flora streaming work plus a frame-delta ring, for the
  // driven verification and manual profiling of the driving hitches.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    // Per-frame CPU split (docs/perf-1543-driving-hitches.md): the same
    // before/after window the F8 benchmark measures, with the booked systems.
    const heap = () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0
    let cpuStart = 0
    let heapStart = 0
    const offBefore = addEffect(() => {
      takeFrameLedger() // work booked between frames belongs to no frame
      cpuStart = performance.now()
      heapStart = heap()
    })
    const offAfter = addAfterEffect((frameTimestamp) => {
      const now = performance.now()
      recordCpuFrame({
        t: now,
        frameTimestamp,
        cpu: now - cpuStart,
        work: takeFrameLedger(),
        heapDropMb: Math.max(0, heapStart - heap()) / 1e6,
      })
    })
    w.__perf = {
      terrain: PERF.terrain,
      flora: PERF.flora,
      frames: () => PERF.frames.slice(),
      cpuFrames: () => PERF.cpuFrames.slice(),
      maxFrameMs: (sinceT?: number) => maxFrameMs(sinceT ?? 0),
      now: () => performance.now(),
      reset: resetPerf,
    }
    return () => {
      offBefore()
      offAfter()
      delete w.__perf
      resetFrameWindow()
    }
  }, [])

  // Digging is done by clicking the shovel item (design.md §17); the G key
  // remains as a convenience/gamepad binding for digging on the spot.
  useEffect(() => {
    const offG = onKeyPress('KeyG', () => {
      if (!useUi.getState().dialog) useGame.getState().dig()
    })
    return () => {
      offG()
      setPrompt(null)
    }
  }, [setPrompt])

  // Space only enters settlements; carried forms act through the inventory.
  useEffect(() => {
    const off = bindTravelSpace(PLACE_WORLD_POSITIONS)
    return () => {
      off()
      useUi.getState().setEnterPlaceId(null)
    }
  }, [])

  // The escape from a wedge, in the bird's-eye view too (work-order 604): the
  // same wedge can close around a landmark's collider, a settlement circle and a
  // stand of trees. The lengths are calibrated for the walking scale of a
  // settlement, so they are scaled here by the ratio of the travel speed — half
  // a step of progress means the same thing on the continent map. Free of cost:
  // no day passes, no provisions, nothing is journaled.
  useEffect(() => {
    const off = onKeyPress(UNSTUCK_KEY_CODE, () => {
      if (useUi.getState().dialog) return
      const g = useGame.getState()
      const p = g.pos
      const scale = travelScale()
      const maxRadius = balance.unstuck.searchRadius * scale
      // The obstacles are sampled ONCE, at the player, but the rings reach as
      // far as `maxRadius` — so the query must reach that far too (work-order
      // 610). Asking only for a step's worth left the outer rings blind, and a
      // landing spot could overlap a tree the search never saw: the next frame's
      // resolver pushes him out again, which is a hit papered over, not a place.
      const obstacles = travelObstacles(p.x, p.z, g.seed, maxRadius)
      const free = (x: number, z: number) => {
        const ll = worldToLatLon(x, z)
        if (isBlocked(sampleTerrain(ll.lat, ll.lon, g.seed).type, ll.lat, ll.lon)) return false
        return obstacles.every(([ox, oz, r]) => Math.hypot(x - ox, z - oz) >= r + TRAVEL_PLAYER_RADIUS)
      }
      const { pos, found } = findFreeSpot(p.x, p.z, {
        step: balance.unstuck.searchStep * scale,
        maxRadius,
        accept: free,
        blocked: (x, z) => obstacles.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) < r),
        // Nothing within reach: he stays where he is rather than being flung
        // across the continent — the map has no entry point to fall back on.
        fallback: [p.x, p.z],
      })
      // Report what happened, not what was hoped for (work-order 610): with
      // nothing free within reach the fallback IS his own position, so no state
      // changes — and the stall state is LEFT standing, because he is still
      // stuck and the hint must remain true.
      const outcome = escapeOutcome(p.x, p.z, { pos, found })
      const t = getStrings().toasts
      if (outcome === 'freed') {
        useGame.setState({ pos: { x: pos[0], z: pos[1] } })
        travelStall.current = newStallState(pos[0], pos[1])
      }
      g.setToast(
        outcome === 'freed' ? t.unstuckFreed : outcome === 'alreadyFree' ? t.unstuckAlreadyFree : t.unstuckNoRoom,
      )
    })
    return off
  }, [])

  useTimedFrame('travel-core', ({ scene }, rawDt) => {
    if (import.meta.env.DEV) {
      const now = performance.now()
      recordFrame(now, rawDt * 1000)
      // Long-frame detector (docs/perf-1523-findings.md): closes the frame
      // window and reports a long one with its owning system.
      closeFrameWindow(now)
    }
    if (lowSceneWarming(scene)) return
    const dt = Math.min(rawDt, 0.1)
    const s = useGame.getState()

    // Movement: screen up = north (-z). The open journal (even while it is
    // being read aloud) no longer freezes travel (design.md §16); only a modal
    // dialog blocks movement.
    let movingInput = false
    if (!useUi.getState().dialog) {
      const beforeX = s.pos.x // position before this frame's move (s is the pre-move snapshot)
      const beforeZ = s.pos.z
      const a = moveAxes()
      movingInput = a.x !== 0 || a.y !== 0
      if (movingInput) s.moveTravel(a.x, -a.y, dt)
      // The river current sweeps the traveller downstream even while idle
      // (design.md §11); moving with it is faster, against it slower.
      s.driftCurrent(dt)

      // Collision with trees, animals and settlements (design.md §11/§19): the
      // traveller cannot walk through the large dressing, the wildlife or a
      // settlement's footprint. The swept resolve clamps the move at an
      // obstacle it enters (no tunnelling at speed) and slides along it, so
      // movement never passes through. The settlement circles are ONE-WAY
      // (settlementColliders): a place the traveller already stands inside —
      // after a debug jump, a resumed snapshot or a successor start — lets him
      // walk back out, and its radius stays below the enter radius so the
      // "Space to enter" hint always arms before the collider stops him.
      const p = useGame.getState().pos
      const PLAYER_R = TRAVEL_PLAYER_RADIUS
      const obstacles = collidableFloraNear(p.x, p.z, s.seed)
      const animals = collidableAnimalsNear(p.x, p.z, PLAYER_R + 1.5)
      for (const o of animals) obstacles.push(o)
      const places = settlementColliders(
        beforeX,
        beforeZ,
        PLACE_WORLD_POSITIONS,
        settlementCollisionRadius(balance.placeEnterRadius, balance.placeCollisionFactor),
        PLAYER_R,
        Math.hypot(p.x - beforeX, p.z - beforeZ) + 1,
      )
      for (const c of places) obstacles.push(c)
      if (obstacles.length > 0) {
        let [nx, nz] = resolveTravelMove(beforeX, beforeZ, p.x, p.z, obstacles, PLAYER_R)
        // A PUSH out of an animal or a tree must not carry him from open ground
        // into blocked water (point 1212: an antelope wading onto him at the
        // delta shore pushed him into the closed Mediterranean). He holds his
        // last spot instead. His own step is left alone (moveTravel judged it),
        // and one already stranded keeps the push, so no progress out is undone.
        const pushed = nx !== p.x || nz !== p.z
        if (pushed && !travelBlockedAt(beforeX, beforeZ, s.seed) && travelBlockedAt(nx, nz, s.seed)) [nx, nz] = [beforeX, beforeZ]
        if (nx !== p.x || nz !== p.z) useGame.setState({ pos: { x: nx, z: nz } })
      }
    }

    // Stall watch (work-order 604), the same rule as inside a settlement: an
    // input held while the position does not advance raises the hint that names
    // the escape key. It only informs — it never moves him by itself.
    {
      const here = useGame.getState().pos
      const scale = travelScale()
      const before = travelStall.current.stuck
      travelStall.current = updateStall(travelStall.current, here.x, here.z, movingInput, dt, {
        stallDistance: balance.unstuck.stallDistance * scale,
        stallSeconds: balance.unstuck.stallSeconds,
      })
      const strings = getStrings()
      if (stuckHintDue(travelStall.current.stuck, before, movingInput, useGame.getState().toast !== null)) {
        useGame.getState().setToast(strings.toasts.stuckHint(UNSTUCK_KEY_LABEL))
      } else if (!travelStall.current.stuck && before) {
        const g = useGame.getState()
        if (g.toast === strings.toasts.stuckHint(UNSTUCK_KEY_LABEL)) g.setToast(null)
      }
    }

    // Touch pinch drives the bird's-eye zoom through the same clamp/debug gate
    // as the wheel (design.md §17.5/§21.4, point 84); the look-drag is drained
    // and ignored here (there is no yaw in the bird's-eye view).
    if (!useUi.getState().dialog) {
      const pinch = consumeTouchPinch()
      if (pinch !== 1) {
        const ui = useUi.getState()
        ui.setTravelZoom(ui.travelZoom * pinch)
      }
    }
    consumeTouchLook()

    // Camera follows from above with a slight tilt; the zoom factor scales
    // the offset (the wheel always zooms; past the default distance only with
    // the debug unlock).
    const pos = useGame.getState().pos
    const zoom = useUi.getState().travelZoom
    // Position and aim share one smoothed follow point, so the viewing angle
    // stays constant in every direction and on a stop (point 1286).
    // Uncapped frame time: the movement cap would slow the follow below 10 fps.
    follow.current = stepFollow(follow.current, pos.x, pos.z, zoom, rawDt, balance.travelCameraFollow)
    const pose = followPose(follow.current, CAMERA_OFFSET, travelSouthShift(camera))
    camera.position.set(...pose.position)
    camera.lookAt(...pose.target)
    // In the debug zoom range nothing is closer than the zoomed-out camera
    // offset, so the near plane can move out — with near 0.1 the depth buffer
    // resolves only ~1 unit at continental distances and the far sheet's
    // coasts would tear into stripes against the sea plane (design.md §21).
    const nearPlane = zoom > 1 ? 4 : 0.1
    if (camera.near !== nearPlane) {
      camera.near = nearPlane
      camera.updateProjectionMatrix()
    }

    // Settlement entry (design.md §2.3): reaching the enter radius no longer
    // enters on its own — the "Space to enter <name>" hint shows and a Space
    // press (handled above) confirms. A river/lake passage never offers entry:
    // a riverside village reaches near the channel, so a canoe drift must not
    // pull the traveller in (water guard kept from the auto-enter era).
    const ll = worldToLatLon(pos.x, pos.z)
    const onWater = sampleTerrain(ll.lat, ll.lon, s.seed).type === 'water'
    const enterId = settlementEnterCandidate(
      pos.x,
      pos.z,
      PLACE_WORLD_POSITIONS,
      balance.placeEnterRadius,
      onWater,
    )
    if (useUi.getState().enterPlaceId !== enterId) useUi.getState().setEnterPlaceId(enterId)

    const strings = getStrings()
    const nearCamp = s.freeCamps.some(
      (c) => !c.looted && Math.hypot(c.lat - ll.lat, c.lon - ll.lon) <= balance.camps.campRadiusDeg,
    )
    // The enter hint takes precedence over the camp prompt when both are in range.
    // An UNDISCOVERED settlement's name stays hidden (point 287): the hint reads
    // its localized KIND placeholder to match its §17.2 map label (point 318),
    // using the SAME discovery flag (placeDiscovered) the map-label gate reads.
    const prompt = enterId
      ? strings.prompts.enterPlace(
          enterHintName(
            placeDiscovered(enterId, s.visitedPlaces, s.landmarksSeen),
            strings.places[enterId],
            strings.unknownPlaces[placeById(enterId).kind],
          ),
        )
      : nearCamp
        ? strings.prompts.openCamp
        : null
    if (useUi.getState().prompt !== prompt) setPrompt(prompt)
  })

  return (
    // Disposal is SURGICAL here (point 96): every element that references a
    // module-cached singleton (terrain/water/river materials, the CSM sun,
    // the instanced dressing/wildlife pools, cached geometries) carries its
    // own dispose={null}, so unmounting the travel scene never drops their
    // shader programs from the renderer cache — releasing them made every
    // later leave re-link the whole travel program set synchronously
    // (~7-10 s main-thread freeze, CDP-profiled: getProgramParameter
    // self-time). A blanket dispose={null} on this root is deliberately NOT
    // used: it also spared the ~270 per-mount JSX geometries (player figure,
    // markers, camps, waterfalls …) and leaked them on every place visit.
    // See the leave-transition gate in scripts/verify/polish.mjs.
    <group>
      {/* Named so the panorama capture can hide sky and weather: the band
          keeps alpha-0 sky, and the place scene's own dome shows through. */}
      <group name="travel-sky">
        <SkyDome preset={TRAVEL_SKY} sunDirection={sun.disc} />
      </group>
      <group name="travel-climate">
        <Climate />
      </group>
      <primitive object={TRAVEL_HEMI_LIGHT} dispose={null} />
      <Sun />
      {/* Named system groups (the F8 report attributes every mesh to its
          nearest named ancestor, benchmark.ts groupKey): without them the
          terrain chunks, sea, rivers and borders fell together under the
          material name "(unnamed) MeshStandardNodeMaterial". */}
      <group name="travel-terrain">
        <TerrainChunks />
        <FarTerrain />
      </group>
      <group name="travel-rivers">
        <RiversAndLakes />
      </group>
      <group name="travel-region-borders">
        <RegionBorders />
      </group>
      <group name="travel-sea">
        <WaterPlane />
      </group>
      {/* Named for the panorama capture: the symbolic travel-scale dressing
          (trees the size of hills, animals, markers) would read absurd on
          the person-scale horizon — the capture keeps terrain, water,
          mountains and the cultural landmarks. */}
      <group name="travel-dressing">
        <Vegetation />
        <Wildlife />
        <CommunicationRock />
      </group>
      <group name="travel-places">
        {PLACES.map((p) => (
          <PlaceMarker key={p.id} place={p} />
        ))}
      </group>
      <PanoramaCaptureTrigger />
      <group name="travel-landmarks">
        <LandmarkLabels />
        <ElephantGraveyard />
        <CulturalLandmarks />
      </group>
      {/* Map symbols, kept out of the panorama capture (panoramaCaptureHideNames). */}
      <group name={NATURAL_SITES_GROUP}>
        <NaturalSites />
      </group>
      <group name="travel-markers">
        <CampMarkers />
        <GraveMarker />
      </group>
      <Player />
      {/* Names the animals, people and usable objects on screen while Ctrl is
          held (design.md §17.8); mounts nothing at all while it is not. */}
      <ActorLabels />
    </group>
  )
}
