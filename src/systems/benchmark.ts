// In-game render benchmark (design.md §21.1, F8) — the PURE half: the config
// sweep plan, the route, the fixed-timestep clock, the statistics and the
// report shaping. Free of three.js, React and the stores, so all of it is
// unit-testable and the lazily loaded runner (benchmarkRun.ts) stays the only
// part that touches the live scene.
//
// WHY it exists: the headless numbers of docs/perf-276-findings.md were taken
// on a machine that is not geometry-bound, so they cannot decide which of the
// point-276 levers is worth shipping. The game measures on the player's own
// hardware instead, in the DELIVERED build, and hands back a report file.
//
// DETERMINISM is the whole point: two runs must differ ONLY in the graphics
// config, never in which animals spawned or which dramas fired. Hence the
// fixed seed, the fixed date, the fixed anchors and — above all — the FIXED
// SIMULATION TIMESTEP with a FIXED FRAME COUNT below: the simulation always
// sees dt = 1/60 s and always takes the same number of steps, so the path
// and the streaming crossings repeat while only the measured wall-clock per
// frame varies. Math.random is seeded once per sweep, so the rolls repeat run
// to run, though not config to config within a sweep.

import { QUALITY_PRESETS, type DetailLevel, type QualityPreset } from '../config/quality'
import { placeById } from '../world/geo'
import { gpuPassSummaryLines, type BenchGpuPassBreakdown, type BenchGpuPassTiming, type BenchPassSample } from './benchmarkPasses'
import type { BenchUploadBytes } from './benchmarkUploads'

/** Simulation timestep every benchmark frame is stepped with (seconds). */
export const BENCH_DT = 1 / 60

/** World seed pinned for the whole run (any fixed value would do). */
export const BENCH_SEED = 18900701

/** Day 181 counted from 1 January 1890 = 1 July 1890: a fixed date, so the
 *  season, the flood and the vegetation state are the same for every config. */
export const BENCH_DAY = 181

/** Overland speed pinned for the driving leg (the shipped default). */
export const BENCH_TRAVEL_SPEED = 5.6

/** Bird's-eye zoom pinned for the run — the reachable default (design.md
 *  §21.4), never a debug wide zoom (CLAUDE.md §7.2, point 172). */
export const BENCH_ZOOM = 0.5

/** Debug render flags a config can override (src/state/ui.ts). */
interface BenchFlags {
  traaEnabled?: boolean
  ssaoEnabled?: boolean
  shadowsEnabled?: boolean
  shadowMapHalf?: boolean
}

/**
 * Terrain near-ring refinement levers. The field names MUST match
 * `setTerrainRefine` in src/scenes/travel/terrainLod.ts — the runner passes
 * this object straight through, and a mismatched key silently does nothing
 * (it did: a `refine` key left point 209's refinement fully on while the
 * report claimed to have switched it off — caught by measuring the terrain
 * triangles, not by a green test).
 */
interface BenchTerrainOverride {
  /** false switches point 209's near-ring refinement off entirely. */
  enabled?: boolean
  /** Caps the refined segment count (default 112). */
  segmentCap?: number
}

export interface BenchConfig {
  name: string
  flags: BenchFlags
  /** Renderer pixel ratio for this config (set directly, so it may also raise
   *  a lower native ratio); undefined keeps the display's own ratio. */
  pixelRatio?: number
  terrain?: BenchTerrainOverride
  /** false hides the travel ground-haze layers (src/scenes/travel/Climate.tsx);
   *  undefined keeps them. Point 1542: the desert's lever-independent pixel cost. */
  climateHaze?: boolean
}

/**
 * The sweep. Every config runs the IDENTICAL route; `baseline` is first so the
 * rest read as deltas against it. The render-feature levers are the debug
 * switches; the geometry levers are the point-276 suspects (terrain refinement
 * and its segment cap); `dpr-1` prices the pixel count; `all-off` is every
 * lever at its cheapest — the floor the others are judged against.
 */
export const BENCH_CONFIGS: readonly BenchConfig[] = [
  { name: 'baseline', flags: {} },
  { name: 'traa-off', flags: { traaEnabled: false } },
  { name: 'ssao-off', flags: { ssaoEnabled: false } },
  { name: 'shadows-off', flags: { shadowsEnabled: false } },
  { name: 'shadow-half', flags: { shadowMapHalf: true } },
  { name: 'post-off', flags: { traaEnabled: false, ssaoEnabled: false } },
  { name: 'dpr-1', flags: {}, pixelRatio: 1 },
  { name: 'terrain-refine-off', flags: {}, terrain: { enabled: false } },
  { name: 'terrain-cap-84', flags: {}, terrain: { segmentCap: 84 } },
  // Not part of 'all-off': that row stays comparable with the reports taken
  // before this lever existed.
  { name: 'climate-haze-off', flags: {}, climateHaze: false },
  {
    name: 'all-off',
    flags: { traaEnabled: false, ssaoEnabled: false, shadowsEnabled: false, shadowMapHalf: true },
    pixelRatio: 1,
    terrain: { enabled: false },
  },
]

/**
 * The row name of the point-293 LOW-preset profiling pass. The sweep above
 * forces the HIGH graphics level so every lever stays measurable; this extra
 * pass instead applies the actual LOW `QUALITY_PRESETS` values, so the report
 * can show WHERE the frame cost still sits at low and the player can decide the
 * next reduction. Kept distinct from the sweep's config names so the rows and
 * the low profile can be picked apart from one another.
 */
export const LOW_CONFIG_NAME = 'low-preset'

/**
 * The row names of the preset passes (point 1524): every graphics level is
 * measured with its REAL `QUALITY_PRESETS` values. The low pass keeps its
 * point-293 name so its profile can be compared with previous reports.
 */
export const PRESET_CONFIG_NAMES: Readonly<Record<DetailLevel, string>> = {
  high: 'high-preset',
  medium: 'medium-preset',
  low: LOW_CONFIG_NAME,
}

/**
 * The NATIVE renderer pixel ratio: R3F's default `dpr={[1, 2]}` clamp of the
 * display ratio, which is what an uncapped level (medium/high) renders at.
 */
export function benchNativePixelRatio(devicePixelRatio: number | undefined): number {
  return Math.min(Math.max(1, devicePixelRatio || 1), 2)
}

/** Preset order: low before the lever sweep, high and medium afterwards. */
export const BENCH_PRESET_LEVELS = ['low', 'high', 'medium'] as const satisfies readonly DetailLevel[]

export type BenchPhaseName = 'savanna-standing' | 'desert-standing' | 'savanna-driving' | 'settlement-standing' |
  import('./diagnosisRoutes').DiagnosisRouteName

export interface BenchPhase {
  name: BenchPhaseName
  lat: number
  lon: number
  /** true = hold forward for the whole phase (the streaming/driving state). */
  drive: boolean
  /** A settlement entered after the jump (the walkable local scene with its
   *  inhabitants active); undefined = the phase stays in the bird's-eye view. */
  placeId?: string
}

/** The port city the settlement phase stands in: Cairo, the size-3 port of
 *  the user's 5 FPS bug report (20.11.2026). Calibratable. */
export const BENCH_SETTLEMENT_PLACE = 'cairo'

/**
 * The route: the three travel states of point 276 in order, then the
 * settlement. The travel anchors are the ones `scripts/perf-bench.mjs`
 * measures, so the in-game numbers and the headless ones describe the same
 * places. The settlement phase runs LAST so it is always entered from the
 * bird's-eye view, exactly as a player walks in; its anchor is Cairo's own
 * map position (`placeById`), so the jump lands where `debugJumpToPlace` does.
 */
export const BENCH_PHASES: readonly BenchPhase[] = [
  { name: 'savanna-standing', lat: -2.5, lon: 34.0, drive: false },
  { name: 'desert-standing', lat: 23.0, lon: 15.0, drive: false },
  { name: 'savanna-driving', lat: -2.5, lon: 34.0, drive: true },
  {
    name: 'settlement-standing',
    lat: placeById(BENCH_SETTLEMENT_PLACE).lat,
    lon: placeById(BENCH_SETTLEMENT_PLACE).lon,
    drive: false,
    placeId: BENCH_SETTLEMENT_PLACE,
  },
]

interface BenchFrameCounts {
  /** Frames run and DISCARDED after a jump/config change (pipeline rebuild,
   *  chunk and flora streaming settle here). */
  settle: number
  /** Frames run after the settle. There are sample − 1 intervals between
   *  their start times. */
  sample: number
}

/** `?bench=short` shrinks the sample so the automated check finishes fast. */
export function benchShortMode(search: string): boolean {
  return /(^|[?&])bench=short(&|$)/.test(search)
}

/** Fixed frame budget per phase. Full run: 2.5 s of samples after a 1.3 s
 *  settle — the settlement phase takes the same budget as the travel ones. */
export function benchFrameCounts(short: boolean): BenchFrameCounts {
  return short ? { settle: 8, sample: 16 } : { settle: 80, sample: 150 }
}

/** Settlement readiness (point 1561): after the fixed settle the settlement
 *  phase keeps running UNMEASURED frames until the drawn triangle count has
 *  held within `tolerance` for `stableFrames` frames — a half-built walkable
 *  scene must never be sampled. `maxFrames` caps the wait; a phase that hits it
 *  is recorded as a failure. Calibratable estimates. */
export function benchReadyBudget(short: boolean): { stableFrames: number; tolerance: number; maxFrames: number } {
  return short ? { stableFrames: 6, tolerance: 0.02, maxFrames: 180 } : { stableFrames: 12, tolerance: 0.02, maxFrames: 600 }
}

/** True once the last `stableFrames` triangle readings are all non-zero and
 *  spread by at most `tolerance` of their maximum. Pure (point 1561). */
export function benchTrisStable(history: readonly number[], stableFrames: number, tolerance: number): boolean {
  if (stableFrames < 1 || history.length < stableFrames) return false
  const tail = history.slice(-stableFrames)
  const max = Math.max(...tail)
  const min = Math.min(...tail)
  return min > 0 && max - min <= max * tolerance
}

/** Standing-probe readiness. An empty probe draws no geometry, so it is
 *  ready after `stableFrames` consecutive warm frames rather than on a
 *  non-zero triangle count (which it may never reach). Pure. */
export function benchStandingReady(history: readonly number[], warmFrames: number, empty: boolean,
  stableFrames: number, tolerance: number): boolean {
  return empty ? warmFrames >= stableFrames : benchTrisStable(history, stableFrames, tolerance)
}

/** One readiness reading: while shader pipelines still compile, the renderer
 *  SKIPS their objects (src/render/asyncPipelines.ts) and the triangle count
 *  holds flat at a half-built value (WebGL 2 first Cairo entry: 6031 triangles
 *  against ~254k). So stability only counts frames drawn with a warm pipeline
 *  set — a cold frame clears the history. Pure (point 1561). */
/** Whether a readiness frame counts: the outgoing travel scene is gone and
 *  no pipeline is pending or queued (absent handle = synchronous compile). */
export function benchFrameReady(travelMounted: boolean, pipelines: { pending: number; queued: number } | null): boolean {
  return !travelMounted && (!pipelines || (pipelines.pending === 0 && pipelines.queued === 0))
}

export function benchReadinessPush(history: number[], triangles: number, pipelinesWarm: boolean): number[] {
  if (!pipelinesWarm) return []
  history.push(triangles)
  return history
}

/** The state patch that puts a settlement on the LATER-entry path before the
 *  benchmark enters it: already visited and entered, no bounty pending — so no
 *  config pays a first-arrival journal entry or a bounty another one skips. */
export function benchLaterEntryPatch(
  state: { visitedPlaces: readonly string[]; enteredPlaces: readonly string[] },
  id: string,
): { pendingBounties: never[]; visitedPlaces: string[]; enteredPlaces: string[] } {
  return {
    pendingBounties: [],
    visitedPlaces: state.visitedPlaces.includes(id) ? [...state.visitedPlaces] : [...state.visitedPlaces, id],
    enteredPlaces: state.enteredPlaces.includes(id) ? [...state.enteredPlaces] : [...state.enteredPlaces, id],
  }
}

/**
 * Total frames the run takes, warm-up pass included. The warm-up repeats the
 * route once at the baseline config before the lever sweep and is discarded
 * to warm the high preset's caches (terrain geometry, flora, shader compiles).
 */
export function benchTotalFrames(short: boolean, configs: number = BENCH_CONFIGS.length): number {
  const c = benchFrameCounts(short)
  return (configs + 1) * BENCH_PHASES.length * (c.settle + c.sample)
}

interface FrameStats {
  n: number
  median: number
  p95: number
  p99: number
  max: number
  /** Frames per second implied by the MEDIAN frame time. */
  fps: number
}

/** Percentile of a sorted array, the `scripts/perf-bench.mjs` convention. */
function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

/** Median/p95/p99/max (ms) and the implied fps of a frame-time sample. */
export function frameStats(samples: readonly number[]): FrameStats {
  const s = [...samples].sort((a, b) => a - b)
  const median = quantile(s, 0.5)
  return {
    n: s.length,
    median,
    p95: quantile(s, 0.95),
    p99: quantile(s, 0.99),
    max: s.length === 0 ? 0 : s[s.length - 1],
    fps: median > 0 ? 1000 / median : 0,
  }
}

/**
 * Whether the wall-clock frame time looks VSYNC-CAPPED rather than
 * GPU-limited. A page cannot disable vsync, so a config that is comfortably
 * fast reads as a flat ~16.7 ms (or ~8.3 ms at 120 Hz) and the levers are
 * indistinguishable in the wall clock. The report carries the flag so a
 * capped number is never read as "this lever is worth nothing".
 */
export function vsyncLikely(stats: FrameStats): boolean {
  if (stats.n === 0) return false
  for (const hz of [60, 120, 144]) {
    const period = 1000 / hz
    if (Math.abs(stats.median - period) < period * 0.06) return true
  }
  return false
}

/** Which measured series actually answers "what does this lever cost?". */
export type BenchHeadline = 'gpu' | 'cpu' | 'wall'

/**
 * The series the report leads with.
 *
 * The question point 276 asks is a GPU question (terrain 1.99x, dressing
 * 2.41x): a config 40 % more expensive on the GPU shows up in NEITHER a
 * vsync-capped wall clock NOR the CPU time. So wherever real GPU timestamps
 * exist they are the headline; without them a capped wall clock is worthless
 * and only the CPU time carries information (it still misses pure GPU cost —
 * the report must say so rather than imply a verdict); only an UNCAPPED wall
 * clock is a trustworthy end-to-end number on its own.
 */
export function headlineSeries(gpuAvailable: boolean, vsyncCapped: boolean): BenchHeadline {
  if (gpuAvailable) return 'gpu'
  return vsyncCapped ? 'cpu' : 'wall'
}

/** One-line English note for the report digest (the UI localizes its own). */
export function headlineNote(headline: BenchHeadline, gpuReason: string): string {
  if (headline === 'gpu') return 'HEADLINE: gpu — real GPU timestamps, unaffected by vsync.'
  if (headline === 'wall') return 'HEADLINE: frame — the wall clock is not vsync-capped here, so it measures end to end.'
  return `HEADLINE: cpu — no GPU timestamps (${gpuReason}) and the wall clock is vsync-capped, so pure GPU cost is NOT measured here.`
}

/** The three clock members installFixedClock replaces. */
interface FixedClockTarget {
  elapsedTime: number
  getDelta(): number
  getElapsedTime(): number
}

/**
 * Fixed-timestep clock (the determinism device). R3F reads `clock.getDelta()`
 * exactly ONCE per frame and hands the result to every `useFrame`, and the
 * scenes read `clock.elapsedTime` for their animation phases — so replacing
 * those three on the live clock makes the whole simulation advance by exactly
 * `dt` per rendered frame, whatever the frame really took. Returns the restore
 * function; the runner calls it in a `finally`.
 */
export function installFixedClock(
  clock: FixedClockTarget, dt: number = BENCH_DT,
  shaderClock?: { time: number; deltaTime: number; update(): void },
): () => void {
  const originalDelta = clock.getDelta
  const originalElapsed = clock.getElapsedTime
  const originalTime = clock.elapsedTime
  clock.getDelta = function fixedDelta(this: FixedClockTarget): number {
    // The single per-frame advance: the elapsed time moves in lockstep with
    // the simulation, never with the wall clock.
    this.elapsedTime += dt
    return dt
  }
  // Plain THREE.Clock.getElapsedTime() calls getDelta() internally, which
  // would advance the clock again for every reader. Here it only reads.
  clock.getElapsedTime = function fixedElapsed(this: FixedClockTarget): number {
    return this.elapsedTime
  }
  // Three's TSL animation uniforms have their own wall clock. Preserve its
  // frame bookkeeping while giving water, smoke and fire the simulation time.
  const updateShaderClock = shaderClock?.update
  const shaderTime = shaderClock?.time
  const shaderDelta = shaderClock?.deltaTime
  if (shaderClock && updateShaderClock) {
    shaderClock.update = () => {
      updateShaderClock.call(shaderClock)
      shaderClock.time = clock.elapsedTime
      shaderClock.deltaTime = dt
    }
  }
  return () => {
    clock.getDelta = originalDelta
    clock.getElapsedTime = originalElapsed
    clock.elapsedTime = originalTime
    if (shaderClock && updateShaderClock && shaderTime !== undefined && shaderDelta !== undefined) {
      shaderClock.update = updateShaderClock
      shaderClock.time = shaderTime
      shaderClock.deltaTime = shaderDelta
    }
  }
}

// --- Scene-graph triangle breakdown -----------------------------------------

/** Structural view of an Object3D — enough for the count, no three.js import. */
export interface BenchSceneNode {
  name?: string
  visible?: boolean
  isMesh?: boolean
  isInstancedMesh?: boolean
  count?: number
  geometry?: {
    index?: { count: number } | null
    attributes?: { position?: { count: number } }
  } | null
  material?: { name?: string; type?: string } | null
  children?: readonly BenchSceneNode[]
}

interface BenchTriGroup {
  tris: number
  meshes: number
}

/** Triangles one mesh node draws (instances included). */
function nodeTriangles(node: BenchSceneNode): number {
  const g = node.geometry
  if (!g) return 0
  const verts = g.index ? g.index.count : (g.attributes?.position?.count ?? 0)
  return Math.round((verts / 3) * (node.isInstancedMesh ? (node.count ?? 1) : 1))
}

/** Group key: the nearest named ancestor with its instance index stripped, so
 *  `chunk-3,7` and `chunk-4,7` fold into one system row. Unnamed streamed
 *  geometry (terrain, ribbons, water sheets) falls back to its material. */
function groupKey(name: string | null, node: BenchSceneNode): string {
  if (name !== null) return name.replace(/-?\d+,-?\d+/, '').replace(/[\s-]*\d+$/, '') || name
  const mat = node.material?.name || node.material?.type || '?'
  return `(unnamed) ${mat}${node.isInstancedMesh ? ' [inst]' : ''}`
}

/**
 * Triangles of the visible scene geometry per system (an inventory: no camera
 * culling or draw ranges), attributing every visible mesh to its nearest
 * NAMED ancestor — the scene's own group names ARE the system boundaries
 * (the `scripts/perf-breakdown.mjs` rule, brought in-game). Invisible subtrees
 * are skipped: they cost nothing.
 */
export function sceneTriangleBreakdown(root: BenchSceneNode): Record<string, BenchTriGroup> {
  const out: Record<string, BenchTriGroup> = {}
  const walk = (node: BenchSceneNode, inherited: string | null): void => {
    if (node.visible === false) return
    const name = node.name ? node.name : inherited
    if (node.isMesh) {
      const key = groupKey(name, node)
      const row = (out[key] ??= { tris: 0, meshes: 0 })
      row.tris += nodeTriangles(node)
      row.meshes += 1
    }
    for (const child of node.children ?? []) walk(child, name)
  }
  walk(root, null)
  return out
}

/** Compact scene inventory for diagnosis, whose report repeats rows in its comparisons. */
export function sceneTriangleTotals(root: BenchSceneNode): BenchTriGroup {
  const totals = { tris: 0, meshes: 0 }
  const walk = (node: BenchSceneNode): void => {
    if (node.visible === false) return
    if (node.isMesh) {
      totals.tris += nodeTriangles(node)
      totals.meshes++
    }
    for (const child of node.children ?? []) walk(child)
  }
  walk(root)
  return totals
}

// --- Report -----------------------------------------------------------------

interface BenchEnvironment {
  userAgent: string
  /** 'webgpu' or 'webgl2' — the backend the renderer actually got. */
  backend: string
  /** Adapter/renderer string where the backend exposes one. */
  adapter: string
  viewport: { width: number; height: number }
  devicePixelRatio: number
  /** Vite build mode and the commit the bundle was built from. */
  build: string
  commit: string
  startedAt: string
}

export interface BenchFrameDiagnostic {
  /** 1-based position in this row's sample. */
  frame: number
  /** Start of this frame to start of the next (ms). The last sample has no
   *  measured successor. A gap after submission belongs to this interval. */
  frameMs: number | null
  cpuMs: number
  /** CPU milliseconds from the same frame. Scene includes render setup;
   *  post includes render cleanup. Null if the phase hooks were not reached. */
  cpuPhases: { updateMs: number; sceneMs: number; postMs: number } | null
  /** Resolved render passes in submission order, null without a readback for
   *  this frame. See gpuPassTiming for backend support. */
  gpuPasses: BenchPassSample[] | null
  /** Geometry buffer bytes submitted on the CPU in this frame, including
   *  backend padding of new mapped buffers. Null when hooks are unavailable. */
  uploadBytes: BenchUploadBytes | null
}

export interface BenchRow {
  config: string
  phase: BenchPhaseName
  /** Wall-clock frame interval (ms) — vsync-capped, see `vsyncLikely`. */
  frame: FrameStats
  /** CPU time inside the frame (ms): every useFrame plus the render
   *  submission, measured between R3F's before/after effects. Not capped by
   *  vsync, but blind to pure GPU cost. */
  cpu: FrameStats
  /** REAL GPU time (ms) from the backend's timestamp queries — the series
   *  that answers the geometry question. null where unavailable (WebGL 2, or
   *  an adapter without `timestamp-query`); never fabricated. */
  gpu: FrameStats | null
  /** Wall-clock interval counts against 30 / 20 fps (refresh-capped). */
  cadence?: { above30Fps: number; below20Fps: number }
  /** Diagnosis rows: the per-frame cost (max of CPU and GPU time, wall
   *  interval where no GPU time is paired) and its frame counts above /
   *  below / dropping below the reported fps levels, keyed by fps. */
  budget?: {
    basis: 'cpu-gpu' | 'mixed' | 'wall'
    gpuPaired: number
    cost: FrameStats
    above: Record<string, number>
    below: Record<string, number>
    drops: Record<string, number>
  }
  /** Diagnosis rows: the graphics preset the probe was measured in. */
  diagnosisPreset?: DetailLevel
  diagnosisPass?: number
  diagnosisWork?: import('../render/diagnosisWork').DiagnosisWork
  /** Shift+F8: geometry uploads per sampled frame by scene group, and the
   *  largest sources with their kind (item B2). */
  uploads?: {
    bytesPerFrame: Record<string, number>
    causes: Array<import('./benchmarkUploads').UploadCause & { bytesPerFrame: number }>
  }
  verification?: { status: 'already-in-effect' | 'different-state'; reason: string }
  /** Per-pass split of the measured GPU frames, in pass order (point 1549).
   *  null where the breakdown is unavailable; absent in older reports. */
  gpuPasses?: BenchGpuPassBreakdown | null
  /** Sampled low-preset travel frames, in chronological order. */
  frameDiagnostics?: BenchFrameDiagnostic[]
  vsyncLikely: boolean
  drawCalls: number
  triangles: number
  /** Renderer pixel ratio the row was measured at (point 1524: the baseline
   *  inherits the ratio active when F8 was pressed, so it is recorded rather
   *  than assumed). Absent in reports from older builds. */
  pixelRatio?: number
  /** The settlement the game stood in at the end of the sample (point 1561),
   *  null in the bird's-eye view — the evidence a settlement row really
   *  measured the walkable scene. Absent in reports from older builds. */
  place?: string | null
  /** Settlement rows: true when the readiness wait hit its cap and the sample
   *  may still show a half-built scene (point 1561). */
  readyTimeout?: boolean
  /** Shift+F8: slow-frame attribution, budget shares and attributed hitches of the sampled frames. */
  analysis?: import('./diagnosisAnalysis').DiagnosisRowAnalysis
  /** Settlement rows: journal entries added and money gained by the entry
   *  itself — 0/0 is the proof of the later-entry path (point 1561). */
  entryCost?: { journal: number; money: number }
  /** Scene-graph triangles per system at the end of the sample. */
  sceneTriangles: Record<string, BenchTriGroup>
}

export type BenchStage = 'setup' | 'warmup' | 'settle' | 'readiness' | 'sample' | 'gpu-readback' | 'remount' | 'restore'

export interface BenchIssue {
  status: 'failed' | 'aborted' | 'warning'
  reason: string
  config: string | null
  phase: BenchPhaseName | null
  stage: BenchStage
  warmupPass: boolean
  /** Time since the run began, in ms, of the last frame with draw calls. */
  lastGoodFrameMs: number | null
  deviceLost: { api: string; reason: string; message: string; at: string } | null
}

export interface BenchReport {
  app: string
  kind: 'render-benchmark'
  short: boolean
  seed: number
  day: number
  dt: number
  frames: BenchFrameCounts
  env: BenchEnvironment
  /** Capture mode for same-build observer-effect comparisons. Older reports omit it. */
  captureMode?: BenchCaptureMode
  /** Whether real GPU timestamps were measured, and why not when they were
   *  not — an unavailable series is FLAGGED, never faked. */
  gpuTiming: { available: boolean; reason: string }
  /** Whether the per-pass GPU breakdown was measured, and why not (point
   *  1549). Absent in reports from older builds. */
  gpuPassTiming?: BenchGpuPassTiming
  /** The series to read as the result (see `headlineSeries`). */
  headline: BenchHeadline
  rows: BenchRow[]
  /** The point-293 LOW-preset cost profile: the per-system ranking at the low
   *  graphics level, so the player sees the dominant remaining systems and can
   *  pick the next cut. null if the low pass produced no rows (e.g. aborted). */
  lowProfile: BenchLowProfile | null
  /** Wall-clock duration of the whole sweep (ms). */
  durationMs: number
  aborted: boolean
  /** Absent in reports from builds predating phase recovery. */
  issues?: BenchIssue[]
  /** Set when loss invalidated the sweep or no valid measurements remain. */
  invalidReason?: string
}

export type BenchCaptureMode = 'full' | 'timestamps-only' | 'off'

/** Applies to F8, the debug menu and the auto-start URL alike. */
export function benchCaptureMode(search: string): BenchCaptureMode {
  const value = new URLSearchParams(search).get('benchCapture')
  return value === 'timestamps-only' || value === 'off' ? value : 'full'
}

/**
 * Why a measurement cannot be trusted, or null. A lost device makes three's
 * renderer return early from every render(): the frames are empty yet still
 * vsync-paced, so they read as a healthy 60 fps (field report 20.11.2026: 42
 * rows, all drawCalls 0). A measured phase with zero draw calls is the same
 * symptom where the loss itself went unreported.
 */
export function benchInvalidReason(input: {
  deviceLost: { reason: string; message: string } | null
  drawCalls?: number
}): string | null {
  if (input.deviceLost) {
    return `GPU device lost (reason: ${input.deviceLost.reason}; ${input.deviceLost.message})`
  }
  if (input.drawCalls !== undefined && input.drawCalls <= 0) {
    return 'a measured phase drew nothing (0 draw calls)'
  }
  return null
}

// --- LOW-preset cost profile (point 293) ------------------------------------

/** One system's share of a phase's rendered triangles at the low preset. */
interface BenchRankEntry {
  /** The scene-graph system name (the `sceneTriangleBreakdown` key). */
  system: string
  tris: number
  meshes: number
  /** Share of the phase's total rendered triangles, 0..1. */
  pct: number
}

/** The low-preset cost picture for one route phase. */
interface BenchLowPhaseRanking {
  phase: BenchPhaseName
  /** Sum of the ranked systems' triangles (the scene-graph total). */
  totalTris: number
  /** `renderer.info` draw calls / triangles at the end of the phase's sample. */
  drawCalls: number
  triangles: number
  /** The whole-frame timing series at the low preset (per-system GPU cost is
   *  NOT attributable — timestamp queries are per render pass, not per object
   *  group — so the per-system split is by triangle share, and the frame series
   *  give the absolute cost the ranking sits inside). gpu is null off WebGPU. */
  frame: FrameStats
  cpu: FrameStats
  gpu: FrameStats | null
  /** Systems ranked most-expensive-first by triangle share. */
  ranking: BenchRankEntry[]
}

export interface BenchLowProfile {
  /** The LOW `QUALITY_PRESETS` values that were applied, echoed into the file. */
  preset: QualityPreset
  /** One ranked picture per route phase. */
  phases: BenchLowPhaseRanking[]
  /** The densest phase (most rendered triangles) — the worst case the "frame is
   *  dominated by …" digest line speaks about. */
  headlinePhase: BenchPhaseName
  /** The headline phase's top systems, for the digest dominance line. */
  dominant: BenchRankEntry[]
}

/**
 * Rank the systems of one scene-graph breakdown most-expensive-first by triangle
 * share — the honest per-system cost signal at a fixed preset (point 293).
 * Geometry is the lever the real-hardware benchmark proved dominant (points
 * 276/277: terrain 1.99x, dressing 2.41x), and the rendered triangle count is
 * the per-system attributable proxy for it: GPU timestamps resolve per render
 * pass, not per object group, so a per-system GPU split cannot be measured and
 * is never fabricated here. Ties break by name so the order is deterministic.
 */
export function rankSystemsByTriangles(breakdown: Record<string, BenchTriGroup>): BenchRankEntry[] {
  const total = Object.values(breakdown).reduce((sum, g) => sum + g.tris, 0)
  return Object.entries(breakdown)
    .map(([system, g]) => ({ system, tris: g.tris, meshes: g.meshes, pct: total > 0 ? g.tris / total : 0 }))
    .sort((a, b) => b.tris - a.tris || a.system.localeCompare(b.system))
}

/**
 * Build the low-preset profile from the sweep's rows: the LOW_CONFIG_NAME rows
 * ranked per phase, the densest phase chosen for the dominance digest. Returns
 * null when the low pass produced no rows. `topN` caps the dominance list.
 */
export function buildLowProfile(rows: readonly BenchRow[], topN = 5): BenchLowProfile | null {
  const lowRows = rows.filter((r) => r.config === LOW_CONFIG_NAME)
  if (lowRows.length === 0) return null
  const phases: BenchLowPhaseRanking[] = lowRows.map((r) => {
    const ranking = rankSystemsByTriangles(r.sceneTriangles)
    return {
      phase: r.phase,
      totalTris: ranking.reduce((sum, e) => sum + e.tris, 0),
      drawCalls: r.drawCalls,
      triangles: r.triangles,
      frame: r.frame,
      cpu: r.cpu,
      gpu: r.gpu,
      ranking,
    }
  })
  const headline = phases.reduce((a, b) => (b.totalTris > a.totalTris ? b : a))
  return {
    preset: QUALITY_PRESETS.low,
    phases,
    headlinePhase: headline.phase,
    dominant: headline.ranking.slice(0, topN),
  }
}

/** "terrain 42 %, flora 28 %, wildlife 12 %" from a ranked list. */
export function formatDominance(entries: readonly BenchRankEntry[]): string {
  return entries.map((e) => `${e.system} ${Math.round(e.pct * 100)} %`).join(', ')
}

/**
 * Digest lines for the low-preset profile, appended after the sweep table so
 * the file names the remaining cost centres at a glance (point 293).
 */
export function lowProfileSummaryLines(profile: BenchLowProfile): string[] {
  const lines = [
    '',
    'LOW PRESET PROFILE — where the frame cost still sits at the low graphics level:',
    `at LOW the frame is dominated by: ${formatDominance(profile.dominant)}  (${profile.headlinePhase})`,
  ]
  for (const p of profile.phases) {
    const gpu = p.gpu ? `${p.gpu.median.toFixed(2)}ms gpu` : 'gpu n/a'
    lines.push(`  ${pad(p.phase, PHASE_COL)}${padStart(String(p.totalTris), 9)} tris · ${padStart(String(p.drawCalls), 5)} draws · ${gpu} · ${p.cpu.median.toFixed(2)}ms cpu · ${p.frame.median.toFixed(2)}ms frame`)
    for (const e of p.ranking.slice(0, 6)) {
      lines.push(`    ${pad(e.system, 22)}${padStart(String(e.tris), 9)}${padStart(`${Math.round(e.pct * 100)}%`, 5)}${padStart(`${e.meshes} mesh`, 10)}`)
    }
  }
  return lines
}

export const BENCH_APP = 'The Heart of Africa (POC remake)'

/** Download filename `hoa-bench-<YYYY-MM-DD>-<backend>.json` (design.md §21.1). */
export function benchFilename(backend: string, date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const tag = backend.replace(/[^a-z0-9]+/gi, '').toLowerCase() || 'unknown'
  return `hoa-bench-${y}-${m}-${d}-${tag}.json`
}

/** Digest column width for the phase name: the longest one plus a gap. */
const PHASE_COL = Math.max(...BENCH_PHASES.map((p) => p.name.length)) + 2

function pad(s: string, n: number): string {
  return s.length >= n ? s : s + ' '.repeat(n - s.length)
}
function padStart(s: string, n: number): string {
  return s.length >= n ? s : ' '.repeat(n - s.length) + s
}

/**
 * Short human-readable digest so the file can be sanity-checked at a glance
 * before it is sent — one table row per config × phase.
 */
export function benchSummaryLines(report: BenchReport): string[] {
  const e = report.env
  const num = (v: number | undefined): string => (v === undefined ? '—' : v.toFixed(2))
  const lines = [
    `${report.app} — render benchmark${report.short ? ' (short mode)' : ''}${report.invalidReason ? ' — INVALID' : report.aborted ? ' — ABORTED' : ''}`,
    ...(report.invalidReason ? [`INVALID RUN — ${report.invalidReason}; no rows were recorded.`] : []),
    ...(report.issues ?? []).map((issue) =>
      `${issue.status.toUpperCase()} — ${[issue.config, issue.phase, issue.stage].filter(Boolean).join(' / ')}: ${issue.reason}`),
    `${e.startedAt} · ${e.backend} · ${e.viewport.width}x${e.viewport.height} @dpr ${e.devicePixelRatio} · build ${e.build} ${e.commit}`,
    `fixed timestep ${report.dt.toFixed(5)}s · ${report.frames.sample} sampled frames per phase · seed ${report.seed} · day ${report.day}`,
    // An INVALID run measured nothing, so no timing series is the headline.
    ...(report.invalidReason ? [] : [headlineNote(report.headline, report.gpuTiming.reason)]),
    `${pad('config', 20)}${pad('phase', PHASE_COL)}${padStart('fps', 7)}${padStart('gpu', 8)}${padStart('gpu95', 8)}${padStart('cpu', 8)}${padStart('frame', 8)}${padStart('f95', 8)}${padStart('draws', 8)}${padStart('tris', 10)}${padStart('dpr', 6)}`,
  ]
  for (const r of report.rows) {
    lines.push(
      pad(r.config, 20) +
        pad(r.phase, PHASE_COL) +
        padStart(r.frame.fps.toFixed(1), 7) +
        padStart(num(r.gpu?.median), 8) +
        padStart(num(r.gpu?.p95), 8) +
        padStart(num(r.cpu.median), 8) +
        padStart(num(r.frame.median), 8) +
        padStart(num(r.frame.p95), 8) +
        padStart(String(r.drawCalls), 8) +
        padStart(String(r.triangles), 10) +
        padStart(r.pixelRatio === undefined ? '—' : r.pixelRatio.toFixed(2), 6) +
        (r.vsyncLikely ? '  [vsync-capped]' : ''),
    )
  }
  lines.push(...gpuPassSummaryLines(report.gpuPassTiming, report.rows))
  if (report.lowProfile) lines.push(...lowProfileSummaryLines(report.lowProfile))
  if (report.rows.some((row) => row.frameDiagnostics)) {
    lines.push('', 'LOW PRESET FRAME DIAGNOSTICS — frameMs spans this frame start to the next. CPU and GPU timings are in ms. Null fields have no measurement.')
  }
  return lines
}

/** The report file: valid JSON whose FIRST key is the readable digest. */
export function benchReportJson(report: BenchReport): string {
  return JSON.stringify({ summary: benchSummaryLines(report), ...report }, null, 2)
}

/** Remaining wall-clock estimate (ms) from the frames left and the pace so far. */
export function benchRemainingMs(framesDone: number, framesTotal: number, elapsedMs: number): number {
  if (framesDone <= 0) return 0
  const perFrame = elapsedMs / framesDone
  return Math.max(0, Math.round((framesTotal - framesDone) * perFrame))
}

/** `m:ss` for the progress overlay. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
