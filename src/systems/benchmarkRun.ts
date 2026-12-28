// In-game render benchmark (design.md §21.1, F8) — the RUNNER: drives the
// fixed route through the config sweep of benchmark.ts on the live scene and
// hands back a downloadable report.
//
// SHIPS IN THE DELIVERED BUILD (CLAUDE.md §7.1 pt. 20) — the numbers must come
// from the player's own hardware and the deployed bundle, not from a dev
// build. It is therefore NOT dev-gated; instead this module is imported
// LAZILY on the F8 keypress (like the TTS stack), so nothing of it enters the
// eager startup chunks.
//
// DETERMINISM (the reason the benchmark exists at all — two runs are otherwise
// incomparable, since other animals spawn and other dramas fire):
// Each configuration starts a fresh scene lifetime with the same route
// position, date, seed, random stream and elapsed time. The frame clock
// advances by a fixed timestep and each sample takes a fixed frame count.

import { addAfterEffect, addEffect } from '@react-three/fiber'
import { balance } from '../config/balance'
import { QUALITY_PRESETS, type DetailLevel } from '../config/quality'
import { getStrings } from '../i18n'
import { asyncPipelineHandle, type PipelineBackend } from '../render/asyncPipelines'
import { describeBackend } from '../render/backendInfo'
import { observeBenchmarkCpuFrame, type BenchCpuBoundaries } from '../render/benchmarkFrame'
import { beginDiagnosisRender, diagnosisSceneReady, hasDiagnosisRender } from '../render/diagnosisRender'
import { lowSceneWarmupStatus } from '../render/lowPipelineWarmup'
import { getRenderContext } from '../render/renderContext'
import { checkGpuLossAfterStall, gpuHealthSnapshot, isDeviceLost } from '../render/gpuHealth'
import { getTerrainRefine, resetTerrainRefine, setTerrainRefine } from '../scenes/travel/terrainLod'
import { getClimateHazeEnabled, setClimateHazeEnabled } from '../scenes/travel/Climate'
import { matchCpuProbeFrames, PERF } from '../scenes/travel/perfProbe'
import { useGame } from '../state/store'
import { finishBenchmarkScene, resetBenchmarkScene } from '../state/benchmarkScene'
import { benchEnterPlace } from './benchmarkEntry'
import { effectiveDprCap, useUi } from '../state/ui'
import { mulberry32 } from '../world/noise'
import { setGameRandomSeed } from './gameRandom'
import {
  BENCH_APP,
  BENCH_CONFIGS,
  BENCH_DAY,
  BENCH_DT,
  BENCH_PHASES,
  BENCH_SEED,
  BENCH_TRAVEL_SPEED,
  BENCH_ZOOM,
  BENCH_PRESET_LEVELS,
  LOW_CONFIG_NAME,
  benchNativePixelRatio,
  PRESET_CONFIG_NAMES,
  benchCaptureMode,
  benchFilename,
  benchInvalidReason,
  benchFrameCounts,
  benchFrameReady,
  benchReadinessPush,
  benchReadyBudget,
  benchRemainingMs,
  benchReportJson,
  benchShortMode,
  benchTotalFrames,
  benchStandingReady,
  benchTrisStable,
  buildLowProfile,
  frameStats,
  headlineSeries,
  installFixedClock,
  sceneTriangleBreakdown,
  sceneTriangleTotals,
  vsyncLikely,
  type BenchConfig,
  type BenchFrameDiagnostic,
  type BenchIssue,
  type BenchPhase,
  type BenchReport,
  type BenchRow,
  type BenchSceneNode,
} from './benchmark'
import {
  createPassRecorder,
  passBreakdown,
  type BenchPassSample,
  type BenchPassTarget,
  type BenchTimestampPool,
} from './benchmarkPasses'
import { uploadSummary } from './diagnosisUploads'
import { captureBenchmarkUploads, type UploadCause } from './benchmarkUploads'
import {
  diagnosisBaseline, diagnosisBudget, diagnosisCadence, diagnosisFilename, diagnosisFrameCounts, diagnosisLadderKey,
  diagnosisProgress, diagnosisPhasePlan, diagnosisExpectedMs, diagnosisFollowUpBudgetMs, diagnosisEndBaseline, diagnosisPresetOrder, diagnosisReadinessFrames, diagnosisReportJson,
  type DiagnosisAbort, type DiagnosisPosition, type DiagnosisPreset, type DiagnosisProbe,
  type DiagnosisStage,
} from './presetDiagnosis'

import { DIAGNOSIS_CHECKPOINT_VERSION, persistDiagnosis, reloadForDiagnosis, replaceInMemoryDiagnosisReport, type DiagnosisCheckpoint } from './diagnosisCheckpoint'
import {
  beginDiagnosisJob, DIAGNOSIS_STALL_MS, diagnosisJobPending, diagnosisVisibility, DiagnosisStall,
  DiagnosisWaitTimeout, finishDiagnosisJob, newDiagnosisRecovery, recoverDiagnosisJob,
  type DiagnosisVisibility,
} from './diagnosisRecovery'

import { captureDiagnosisGpuErrors } from './diagnosisGpuErrors'
import { capDiagnosisGaps, captureDiagnosisHitches, diagnosisPipelineBuilds, DIAGNOSIS_SCRIPT_GAP_LIMIT, retainDiagnosisGap } from './diagnosisHitches'
import { captureDiagnosisWork, prepareDiagnosisTerrain } from '../render/diagnosisWork'
import { beginDiagnosisMedia, clearDiagnosisMedia, diagnosisMediaName, saveDiagnosisMedia, type DiagnosisMedia } from './diagnosisMedia'
import { diagnosisLadder, diagnosisPhaseResults } from './diagnosisResults'
import { analyseRow, planPresetFollowUps } from './diagnosisAnalysis'
import type { AttributionFrame } from './diagnosisAttribution'
import { cpuReference, estimateRefreshHz } from './diagnosisDesign'
import { coldCost, diagnosisReplayFrame, readinessVerdict, rowValidity, trackAssetLoads, type ReadinessVerdict } from './diagnosisReadiness'
import { diagnosisRoutePlan, diagnosisRunRoutes, missingTriggers, walkSteering, type DiagnosisRoute } from './diagnosisRoutes'
import { diagnosisSceneMismatch } from './diagnosisSceneRepeat'
import { devAssert } from './devAssert'
import { readTriggers, resolveDiagnosisRoute } from './diagnosisRouteSetup'
import { triggerWildlifeDrama } from './debugEvents'
import { setDetailFrameTiming, takeDetailLedger } from './longFrame'
import { DIAGNOSIS_ANALYSIS } from '../config/balance'
import { DefaultLoadingManager, type Object3D } from 'three/webgpu'
import { watchProgramBuilds } from '../render/programBuildWatch'
import { downloadBenchmarkFile } from './diagnosisStartup'

interface DiagnosisFrameControl {
  visibility: DiagnosisVisibility
  recordStall: (now: number) => void
  beforeFrame?: () => void
  failure: () => Error | null
  stage: DiagnosisStage
}

interface FrameSample {
  startedAt: number
  frameTimestamp?: number
  cpuMs: number
  cpuPhases: BenchFrameDiagnostic['cpuPhases']
  uploadBytes: BenchFrameDiagnostic['uploadBytes']
  /** Shift+F8 attribution inputs: JS heap after the frame, the diagnosis's own hook time, per-system detail. */
  heapBytes?: number | null
  overheadMs?: number
  systems?: Partial<Record<string, number>>
  /** Pipeline builds counted up to the end of this frame (diagnosisPipelineBuilds). */
  pipelineBuilds?: number
}

const heapBytes = (): number | null =>
  (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory?.usedJSHeapSize ?? null

/** Measure phases at the renderer's boundaries using the same clock as cpuMs. */
function cpuPhases(start: number, end: number, boundaries: BenchCpuBoundaries | null): FrameSample['cpuPhases'] {
  const { sceneStartedAt, postStartedAt } = boundaries ?? {}
  if (sceneStartedAt === undefined || postStartedAt === undefined) return null
  return { updateMs: sceneStartedAt - start, sceneMs: postStartedAt - sceneStartedAt, postMs: end - postStartedAt }
}

/** Monotonic page-clock timestamps for the verifier, including an active phase. */
interface BenchPhaseTiming {
  config: string
  phase: string
  warmup: boolean
  startedAt: number
  resetEndedAt?: number
  settleStartedAt?: number
  firstSceneFrameAt?: number
  settledAt?: number
  settleFrames?: number
  sampleStartedAt?: number
  sampleEndedAt?: number
  sampleIntervals?: { count: number; ms: number }
  endedAt?: number
}

let phaseTimings: BenchPhaseTiming[] | null = null

export function captureBenchmarkPhaseTimings(): { phases: readonly Readonly<BenchPhaseTiming>[]; stop: () => void } {
  if (!import.meta.env.DEV || phaseTimings !== null) throw new Error('benchmark phase capture is unavailable')
  const phases: BenchPhaseTiming[] = []
  phaseTimings = phases
  return {
    phases,
    stop: () => {
      if (phaseTimings === phases) phaseTimings = null
    },
  }
}

/** Raised when Esc aborts the run; unwinds to the restore block. */
class BenchAborted extends Error {}

/** A proven loss, or a diagnosis sample that cannot be trusted. */
class BenchInvalid extends Error {}
class BenchStall extends Error {}
class BenchTimeout extends Error {}
class BenchEmptyPhase extends Error {}

/** The invalid reason from the GPU health record alone (a lost device). */
function deviceLostReason(): string | null {
  return isDeviceLost() ? benchInvalidReason({ deviceLost: gpuHealthSnapshot().deviceLost }) : null
}

/** A run that stops receiving frames (backgrounded tab, lost context) must not
 *  hang the overlay forever. */
const FRAME_STALL_MS = 20000
const PHASE_WAIT_MS = 120000
class DiagnosisLateReadiness extends Error {}

/** Guards a second run: the HUD checks the UI store, this catches the rest. */
let running = false

function pressKey(code: string, down: boolean): void {
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
}

// --- GPU timing (the series the geometry question actually needs) ------------

/** The renderer inspector's per-pass hook (three 0.185 InspectorBase). */
type BeginRender = (uid: string, scene: unknown, camera: unknown, target: BenchPassTarget | null) => void

/** Minimal structural view of the renderer's timestamp plumbing (three 0.185). */
interface TimestampRenderer {
  backend?: {
    isWebGPUBackend?: boolean
    trackTimestamp?: boolean
    timestampQueryPool?: Record<string, BenchTimestampPool | null | undefined>
    /** Submits a render pass's commands — the GPU order of the passes. */
    finishRender?: (renderContext: unknown) => unknown
    getTimestampUID?: (renderContext: unknown) => string
  }
  hasFeature?: (name: string) => boolean
  resolveTimestampsAsync?: (type?: string) => Promise<number | undefined>
  inspector?: { beginRender?: BeginRender }
}

/** Where a resolve delivers: the frame totals and, per frame, its passes. */
interface GpuSink {
  totals: number[]
  passesByFrame: Map<number, BenchPassSample[]>
}

interface GpuTimer {
  available: boolean
  /** Why GPU time is missing — carried into the report, never a fake number. */
  reason: string
  /** Whether the per-pass breakdown is being recorded (point 1549). */
  passesAvailable: boolean
  /** Why the breakdown is missing while totals may still exist. */
  passesReason: string
  /** Kick a resolve if none is in flight; a settled one appends to `sink`. */
  poll(sink: GpuSink | null): void
  /** Await the in-flight resolve (and one more) so a phase's samples are in. */
  flush(sink: GpuSink | null): Promise<void>
  restore(): void
}

/**
 * Real GPU milliseconds per frame via the WebGPU backend's timestamp queries.
 *
 * Why it matters: point 276's regression is GEOMETRY (terrain 1.99x, dressing
 * 2.41x). A page cannot disable vsync, so a config 40 % more expensive on the
 * GPU reads as a flat 16.7 ms wall clock AND as unchanged CPU time — exactly
 * the lever the benchmark exists to price would look free. `trackTimestamp`
 * makes three write timestamp queries around every render pass;
 * `resolveTimestampsAsync('render')` returns the summed GPU duration of the
 * last frame in the resolved batch.
 *
 * three requests every adapter-supported feature at device creation, so
 * `timestamp-query` is already enabled where the hardware has it and the flag
 * can be flipped for the run and restored afterwards. Everything here is
 * defensive: a missing feature or a throwing resolve marks the series
 * unavailable and the run continues on the other two.
 */
function createGpuTimer(gl: unknown, enabled: boolean): GpuTimer {
  const renderer = gl as TimestampRenderer
  const backend = renderer.backend
  const off: GpuTimer = {
    available: false,
    reason: '',
    passesAvailable: false,
    passesReason: '',
    poll: () => {},
    flush: () => Promise.resolve(),
    restore: () => {},
  }
  if (!enabled) {
    const reason = 'GPU timestamp capture disabled for comparison'
    if (backend?.trackTimestamp === true) {
      backend.trackTimestamp = false
      off.restore = () => { backend.trackTimestamp = true }
    }
    return { ...off, reason, passesReason: reason }
  }
  if (!backend || backend.isWebGPUBackend !== true) {
    return { ...off, reason: 'WebGL 2 backend has no timestamp queries', passesReason: 'WebGL 2 backend has no timestamp queries' }
  }
  if (typeof renderer.resolveTimestampsAsync !== 'function') {
    return { ...off, reason: 'renderer exposes no timestamp resolve', passesReason: 'renderer exposes no timestamp resolve' }
  }
  try {
    if (renderer.hasFeature?.('timestamp-query') !== true) {
      return { ...off, reason: 'adapter without the timestamp-query feature', passesReason: 'adapter without the timestamp-query feature' }
    }
  } catch {
    return { ...off, reason: 'timestamp-query feature check failed', passesReason: 'timestamp-query feature check failed' }
  }
  const originalTrack = backend.trackTimestamp === true
  backend.trackTimestamp = true

  // Per-pass capture (point 1549), wrapped for the run only and restored in
  // `restore`: the inspector's beginRender sees every pass's UID with its
  // target (the identity), the backend's finishRender submits it (the GPU
  // order). Without both hooks the breakdown is flagged unavailable.
  const recorder = createPassRecorder()
  type Hooked = Record<string, unknown>
  const hooks: Array<() => void> = []
  const wrap = (owner: Hooked, key: string, make: (orig: (...a: unknown[]) => unknown) => (...a: unknown[]) => unknown): boolean => {
    const orig = owner[key]
    if (typeof orig !== 'function') return false
    const own = Object.prototype.hasOwnProperty.call(owner, key)
    owner[key] = make(orig as (...a: unknown[]) => unknown)
    hooks.push(() => {
      if (own) owner[key] = orig
      else delete owner[key]
    })
    return true
  }
  const inspector = renderer.inspector as Hooked | undefined
  const getUid = backend.getTimestampUID
  let passesAvailable = false
  let passesReason = 'renderer exposes no per-pass hooks (inspector.beginRender, backend.finishRender)'
  if (inspector && typeof inspector.beginRender === 'function' && typeof backend.finishRender === 'function' && typeof getUid === 'function') {
    wrap(inspector, 'beginRender', (orig) =>
      function benchBeginRender(this: unknown, ...a: unknown[]) {
        if (typeof a[0] === 'string') recorder.begin(a[0], a[3] as BenchPassTarget | null)
        return orig.apply(this, a)
      },
    )
    wrap(backend as Hooked, 'finishRender', (orig) =>
      function benchFinishRender(this: unknown, ...a: unknown[]) {
        const result = orig.apply(this, a)
        try {
          const uid = getUid.call(backend, a[0])
          if (typeof uid === 'string') recorder.submit(uid)
        } catch {
          // A context without a UID is simply not ordered.
        }
        return result
      },
    )
    passesAvailable = true
    passesReason = ''
  }

  let restored = false
  const timer: GpuTimer = {
    available: true,
    reason: '',
    passesAvailable,
    passesReason,
    poll: () => {},
    flush: () => Promise.resolve(),
    restore: () => {
      restored = true
      backend.trackTimestamp = originalTrack
      for (const undo of hooks.splice(0)) undo()
    },
  }
  let inFlight: Promise<void> | null = null
  const resolveOnce = (sink: GpuSink | null): Promise<void> => {
    // One resolve at a time: three returns the SAME promise for a concurrent
    // call, which would record one duration twice.
    if (inFlight) return inFlight
    inFlight = (renderer.resolveTimestampsAsync as (type?: string) => Promise<number | undefined>)('render')
      .then((ms) => {
        if (restored || !timer.available) return
        if (!timer.passesAvailable) {
          if (typeof ms === 'number' && ms > 0 && sink !== null) sink.totals.push(ms)
          return
        }
        const take = recorder.take(backend.timestampQueryPool?.render)
        if (!take.fresh) {
          // three handed back its cached last value: no new frame was
          // resolved, so neither the total nor the passes are recorded (the
          // old code counted that duration twice).
          if (take.reason === 'no-pool') {
            timer.passesAvailable = false
            timer.passesReason = 'timestamp pool exposes no per-pass durations'
          }
          return
        }
        if (sink) {
          for (const { frame, passes } of take.frames) {
            if (passes !== null && passes.length > 0) sink.passesByFrame.set(frame, passes)
          }
        }
      })
      .catch(() => {
        timer.available = false
        timer.reason = 'timestamp resolve failed mid-run'
      })
      .finally(() => {
        inFlight = null
      })
    return inFlight
  }
  timer.poll = (sink) => {
    if (timer.available) void resolveOnce(sink)
  }
  timer.flush = async (sink) => {
    if (!timer.available) return
    if (inFlight) await inFlight
    if (timer.available && !restored) await resolveOnce(sink)
  }
  return timer
}

/**
 * Run exactly `count` rendered frames, measuring each. Hooks R3F's global
 * before/after render callbacks: 'before' runs ahead of every root's update,
 * 'after' once the frame's useFrame work and the render submission are done —
 * so their difference is the CPU cost of the frame, uncapped by vsync, while
 * the before-to-before interval is the wall-clock frame time.
 */
/** Cap on the unmeasured frames that wait for TravelScene to remount after
 *  the settlement phase (its `travel-terrain` node, plus one frame for the
 *  mount effect). Calibratable. */
const BENCH_REMOUNT_MAX_FRAMES = 300

function runFrames(
  count: number,
  collect: FrameSample[] | null,
  onFrame: () => void,
  until?: () => boolean,
  acceptFrame?: () => boolean,
  diagnostics?: { uploads: ReturnType<typeof captureBenchmarkUploads> | null; detail?: boolean },
  control?: DiagnosisFrameControl,
  timeoutMs = PHASE_WAIT_MS,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let seen = 0
    let cpuStart = 0
    let boundaries: BenchCpuBoundaries | null = null
    let lastFrameAt = control?.visibility.activeNow() ?? performance.now()
    const began = lastFrameAt
    let lastAcceptedAt = began
    let startedAt = lastFrameAt
    let visibilityChanges = control?.visibility.changes()
    let done = false
    let hookMs = 0
    const offBefore = addEffect(() => {
      cpuStart = performance.now()
      hookMs = 0
      startedAt = control?.visibility.activeNow() ?? cpuStart
      if (!control?.visibility.hidden()) {
        try {
          control?.beforeFrame?.()
        } catch (error) {
          finish(error instanceof Error ? error : new Error(String(error)))
        }
      }
      if (diagnostics) {
        boundaries = {}
        observeBenchmarkCpuFrame(boundaries)
        diagnostics.uploads?.beginFrame()
      }
      if (control) hookMs += performance.now() - cpuStart
    })
    const offAfter = addAfterEffect((frameTimestamp) => {
      if (done) return
      const now = performance.now()
      if (diagnostics) observeBenchmarkCpuFrame(null)
      const uploadBytes = diagnostics?.uploads?.endFrame() ?? null
      try {
        if (control?.visibility.hidden()) return
        if (control && visibilityChanges !== control.visibility.changes()) {
          lastFrameAt = control.visibility.activeNow()
          visibilityChanges = control.visibility.changes()
        }
        // Still check for abort or device loss while the outgoing scene draws.
        if (control && useUi.getState().benchAbort) return finish(new BenchAborted())
        const lost = deviceLostReason()
        if (lost !== null) return finish(new BenchInvalid(lost))
        if (useUi.getState().benchAbort) return finish(new BenchAborted())
        const failure = control?.failure()
        if (failure) return finish(failure)
        lastFrameAt = control?.visibility.activeNow() ?? now
        if (acceptFrame && !acceptFrame()) return
        lastAcceptedAt = lastFrameAt
        seen++
        let sample: FrameSample | undefined
        if (collect) {
          sample = {
            startedAt,
            ...(import.meta.env.DEV ? { frameTimestamp } : {}),
            cpuMs: now - cpuStart,
            cpuPhases: cpuPhases(cpuStart + hookMs, now, boundaries),
            uploadBytes,
            ...(control ? { heapBytes: heapBytes(), systems: diagnostics?.detail ? takeDetailLedger() : undefined,
              pipelineBuilds: diagnosisPipelineBuilds() } : {}),
          }
          collect.push(sample)
        }
        onFrame()
        const finished = seen >= count || (until !== undefined && until())
        if (finished) finish(null)
        if (sample && control) {
          const ended = performance.now()
          sample.cpuMs = ended - cpuStart
          sample.overheadMs = hookMs + ended - now
        }
      } catch (error) {
        finish(error instanceof Error ? error : new Error(String(error)))
      }
    })
    const watchdog = window.setInterval(() => {
      if (useUi.getState().benchAbort) return finish(new BenchAborted('Esc pressed'))
      if (control) {
        const lost = deviceLostReason()
        if (lost !== null) return finish(new BenchInvalid(lost))
        const failure = control.failure()
        if (failure) return finish(failure)
      }
      if (control?.visibility.hidden()) return
      const now = control?.visibility.activeNow() ?? performance.now()
      if (now - lastFrameAt >= (control ? DIAGNOSIS_STALL_MS : FRAME_STALL_MS)) {
        control?.recordStall(now)
        finish(control ? new DiagnosisStall(seen) : new BenchStall('No frame callbacks for 20 s'))
      } else if (!control && now - began >= timeoutMs) {
        finish(new BenchTimeout(`Stage exceeded ${timeoutMs / 1000} s`))
      } else if (control && (
        (control.stage === 'settle' && acceptFrame && now - lastAcceptedAt >= DIAGNOSIS_STALL_MS) ||
        (now - began >= DIAGNOSIS_STALL_MS &&
          (control.stage === 'readiness' || control.stage === 'setup' || control.stage === 'restore'))
      )) {
        finish(new DiagnosisWaitTimeout(`diagnosis: ${control.stage} timed out`))
      }
    }, 1000)
    function finish(error: Error | null): void {
      if (done) return
      done = true
      if (diagnostics) observeBenchmarkCpuFrame(null)
      offBefore()
      offAfter()
      window.clearInterval(watchdog)
      if (error) reject(error)
      else resolve()
    }
  })
}

/** Reset every state a config must not inherit (determinism rule 2). */
function resetWorld(
  phase: BenchPhase, config: BenchConfig, clock: { elapsedTime: number },
  snapshot: ReturnType<typeof useGame.getState>, diagnosis: boolean,
): { journal: number; money: number } | undefined {
  const route = 'seed' in phase ? resolveDiagnosisRoute(phase as DiagnosisRoute) : null
  balance.randomEventsEnabled = false
  balance.deadline.enabled = false
  balance.travelSpeed = BENCH_TRAVEL_SPEED * (route?.speedFactor ?? 1)
  // Each route replays its own random stream; the world seed stays the F8 one.
  const seed = route?.seed ?? BENCH_SEED
  setGameRandomSeed(seed)
  if (!diagnosis) Math.random = mulberry32(seed)
  clock.elapsedTime = 0
  useGame.setState({
    ...snapshot,
    seed: BENCH_SEED,
    day: BENCH_DAY,
    mode: 'travel',
    placeId: null,
    journalOpen: false,
    victory: false,
    defeat: null,
  })
  useUi.setState({
    dialog: null,
    prompt: null,
    mapOpen: false,
    debugOpen: false,
    stateDumpOpen: false,
    // Written straight, not through setTravelZoom: the exact benchmark zoom,
    // whatever the debug unlock currently allows.
    travelZoom: BENCH_ZOOM,
    // No journal pop-up or read-aloud may interrupt a measured frame.
    journalDnd: true,
  })
  if (route?.routeDay !== undefined) useGame.setState({ day: route.routeDay })
  useGame.getState().debugJumpTo(route?.lat ?? phase.lat, route?.lon ?? phase.lon)
  // Every settlement config takes the same silent later-entry path.
  const entryCost = phase.placeId === undefined ? undefined : benchEnterPlace(phase.placeId)
  resetBenchmarkScene(config.terrain, () => {
    // R3F may render outgoing frames before the new React scene is committed.
    clock.elapsedTime = 0
    setGameRandomSeed(seed)
    if (!diagnosis) Math.random = mulberry32(seed)
  })
  return entryCost
}

/** Apply one config's levers (the flags reset to their defaults first, so no
 *  config can leak into the next). */
function applyConfig(config: BenchConfig, defaultPixelRatio: number): void {
  const f = config.flags
  useUi.setState({
    // Force the HIGH graphics level so every render lever is ON in the baseline
    // and each config's flag can then suppress its own feature — otherwise the
    // level's preset (e.g. SSAO off at medium) would gate a flag out and a
    // config would measure nothing (point 276 part B / point 277).
    detailLevel: 'high',
    terrainBaseScaleOverride: null,
    traaEnabled: f.traaEnabled ?? true,
    ssaoEnabled: f.ssaoEnabled ?? true,
    shadowsEnabled: f.shadowsEnabled ?? true,
    shadowMapHalf: f.shadowMapHalf ?? false,
  })
  resetTerrainRefine()
  if (config.terrain) setTerrainRefine(config.terrain)
  setClimateHazeEnabled(config.climateHaze ?? true)
  const ctx = getRenderContext()
  ctx?.gl.setPixelRatio(config.pixelRatio ?? defaultPixelRatio)
}

/**
 * Apply one graphics level's actual `QUALITY_PRESETS` values for a preset pass
 * (point 293 for low, point 1524 for medium/high). Unlike `applyConfig` (which
 * forces HIGH so every lever stays isolable), this sets the graphics level so
 * the effective* selectors read the preset for everything reactive (post,
 * shadows, campfire shadows, flora radius), and applies the two imperative
 * levers the scene does not re-read on its own — the pixel ratio (the level's
 * EFFECTIVE dpr cap, else the native ratio) and the terrain refinement. The
 * individual debug flags are set neutral so the preset's own AND-gates decide.
 */
function applyPreset(level: DetailLevel, nativePixelRatio: number, exact = false): void {
  const preset = QUALITY_PRESETS[level]
  useUi.setState({
    detailLevel: level,
    diagnosisQuality: null,
    diagnosisRender: null,
    terrainBaseScaleOverride: null,
    traaEnabled: true,
    ssaoEnabled: true,
    shadowsEnabled: true,
    shadowMapHalf: false,
    fireShadowsEnabled: true,
    ...(exact ? { subOneDprEnabled: true, floraThinningEnabled: true, offscreenThrottleEnabled: true } : {}),
  })
  resetTerrainRefine()
  setTerrainRefine({ enabled: preset.terrainRefine })
  setClimateHazeEnabled(true)
  const ctx = getRenderContext()
  ctx?.gl.setPixelRatio(effectiveDprCap(useUi.getState()) ?? nativePixelRatio)
}

/**
 * Run the whole sweep and publish its outcome in the UI store.
 */
export async function startBenchmark(options: {
  short?: boolean; diagnosis?: boolean; resume?: DiagnosisCheckpoint; presets?: readonly DiagnosisPreset[]
  /** Shift+F8 route names; absent = the run mode's route plan. */
  routes?: readonly string[]
} = {}): Promise<void> {
  if (running) return
  const ctx = getRenderContext()
  if (!ctx) throw new Error(getStrings().benchmark.unavailable)
  running = true
  try {
    await runBenchmark(ctx, options)
  } finally {
    running = false
  }
}

async function runBenchmark(
  ctx: NonNullable<ReturnType<typeof getRenderContext>>,
  options: NonNullable<Parameters<typeof startBenchmark>[0]>,
): Promise<void> {
  const ui = useUi.getState()
  if (import.meta.env.DEV) (window as unknown as { __f8detail?: unknown[] }).__f8detail = []
  const search = typeof location === 'undefined' ? '' : location.search
  const diagnosis = options.diagnosis === true
  const short = options.resume?.metrics.short ?? options.short ?? (diagnosis ? new URLSearchParams(search).get('lowDiagnosis') === 'short' : benchShortMode(search))
  const captureMode = diagnosis ? 'timestamps-only' : benchCaptureMode(search)
  const counts = diagnosis ? diagnosisFrameCounts(short) : benchFrameCounts(short)
  // The sweep configs PLUS the preset passes (low/medium/high), so the progress
  // bar and the estimate cover them; every config runs every phase, the
  // settlement included.
  const measuredConfigs = BENCH_CONFIGS.length + BENCH_PRESET_LEVELS.length
  const framesTotal = benchTotalFrames(short, measuredConfigs)

  // --- everything restored in the finally below ---
  const originalRandom = Math.random
  const gameSnapshot = { ...useGame.getState() }
  const uiSnapshot = { ...useUi.getState() }
  const balanceSnapshot = {
    travelSpeed: balance.travelSpeed,
    randomEventsEnabled: balance.randomEventsEnabled,
    deadlineEnabled: balance.deadline.enabled,
  }
  const terrainSnapshot = getTerrainRefine()
  // The ratio active when F8 was pressed — restored afterwards. It is NOT the
  // sweep's ratio: started from LOW it is the preset cap, which made the
  // reference's forced-HIGH baseline cheaper than `dpr-1` (point 1524). The
  // sweep and the uncapped presets render at the NATIVE ratio instead.
  const defaultPixelRatio = ctx.gl.getPixelRatio()
  const nativePixelRatio = benchNativePixelRatio(window.devicePixelRatio)
  // Real GPU milliseconds where the backend can measure them — the only series
  // that answers the geometry question under vsync.
  const gpu = createGpuTimer(ctx.gl, captureMode !== 'off')
  const renderInfo = (): { drawCalls?: number; triangles?: number } =>
    (ctx.gl.info as { render?: { drawCalls?: number; triangles?: number } }).render ?? {}

  if (!options.resume) ui.clearBenchAbort()
  ui.setBenchReport(null)
  const startedAt = options.resume ? new Date(options.resume.metrics.env.startedAt) : new Date()
  const t0 = performance.now()
  const rows: BenchRow[] = options.resume?.metrics.rows.slice() ?? []
  const timings = import.meta.env.DEV ? phaseTimings : null
  let framesDone = 0
  let probeFrames = 0
  let aborted = false
  let invalidReason: string | null = null
  let dprRestoreError: unknown = null
  const issues: BenchIssue[] = []
  let benchmarkPosition: Pick<BenchIssue, 'config' | 'phase' | 'stage' | 'warmupPass'> = {
    config: null, phase: null, stage: 'setup', warmupPass: false,
  }
  let lastGoodFrameMs: number | null = null
  let checkingLoss = false
  const recordIssue = (status: BenchIssue['status'], reason: string): void => {
    issues.push({ ...benchmarkPosition, status, reason, lastGoodFrameMs, deviceLost: gpuHealthSnapshot().deviceLost })
  }
  const classifyBenchmarkError = async (error: unknown): Promise<unknown> => {
    if (error instanceof BenchStall || error instanceof BenchTimeout || error instanceof BenchEmptyPhase) {
      checkingLoss = true
      try {
        await checkGpuLossAfterStall(ctx.gl)
      } finally {
        checkingLoss = false
      }
    }
    const lost = deviceLostReason()
    if (lost !== null) return new BenchInvalid(lost)
    return useUi.getState().benchAbort ? new BenchAborted('Esc pressed') : error
  }
  const flushBenchmarkGpu = async (sink: GpuSink | null): Promise<void> => {
    if (!gpu.available) return
    const began = performance.now()
    let watchdog: number | undefined
    try {
      await Promise.race([
        gpu.flush(sink),
        new Promise<never>((_, reject) => {
          watchdog = window.setInterval(() => {
            const lost = deviceLostReason()
            if (lost !== null) reject(new BenchInvalid(lost))
            else if (useUi.getState().benchAbort) reject(new BenchAborted('Esc pressed'))
            else if (performance.now() - began >= FRAME_STALL_MS) reject(new BenchTimeout('GPU timestamp readback exceeded 20 s'))
          }, 1000)
        }),
      ])
    } catch (error) {
      if (error instanceof BenchTimeout) {
        gpu.available = false
        gpu.reason = error.message
      }
      throw error
    } finally {
      window.clearInterval(watchdog)
    }
    if (!gpu.available) recordIssue('warning', gpu.reason)
  }
  const selected = diagnosisPresetOrder(options.presets ?? ['low'])
  const recovery = options.resume?.recovery ?? newDiagnosisRecovery(selected.length ? selected : ['low'])
  if (diagnosis && !options.resume) {
    recovery.routes = diagnosisRoutePlan(short, options.routes).map(({ name }) => name)
    recovery.thinned = short && !options.routes?.length
  }
  // The preset whose probes run now; every probe restores to its baseline.
  let diagnosisPreset: DiagnosisPreset = recovery.current?.preset ?? recovery.presets[0]
  let position: DiagnosisPosition = {
    preset: diagnosisPreset, phase: BENCH_PHASES[0].name, probe: diagnosisBaseline(diagnosisPreset), stage: 'setup',
  }
  let diagnosisAbort: DiagnosisAbort | null = null
  const captureMedia = async (probe: DiagnosisProbe, phase: BenchPhase): Promise<DiagnosisMedia> => {
    const kind = probe.clip ? 'clip' : 'still'
    const entry = { preset: diagnosisPreset, phase: phase.name, probe: probe.name, kind } as const
    const file = diagnosisMediaName(entry, kind)
    let capture: ReturnType<typeof beginDiagnosisMedia> | undefined
    try {
      capture = beginDiagnosisMedia(ctx.gl.domElement as HTMLCanvasElement, kind)
      const shutter = capture.frame
      await runFrames(kind === 'clip' ? 14 : 1, null, () => {
        gpu.poll(null)
        shutter()
      }, undefined, undefined, undefined, controls('capture'))
      const blob = await waitDiagnosis('capture', capture.finish)
      await waitDiagnosis('capture', () => saveDiagnosisMedia(file, blob))
      return { ...entry, file }
    } catch (error) {
      if (error instanceof BenchAborted) throw error
      return { ...entry, error: error instanceof Error ? error.message : String(error) }
    } finally {
      capture?.dispose()
    }
  }
  if (diagnosis) capDiagnosisGaps(recovery)
  const hitches = diagnosis ? captureDiagnosisHitches(ctx.gl, (gap) => retainDiagnosisGap(recovery, gap),
    () => (recovery.gapCount ?? 0) < DIAGNOSIS_SCRIPT_GAP_LIMIT,
    (cause) => { (recovery.gapCauses ??= {})[cause] = (recovery.gapCauses[cause] ?? 0) + 1 }) : null
  const visibility = diagnosisVisibility(document, () => performance.now(), (ms) => {
    if (diagnosis) recovery.pauses.push({ at: new Date().toISOString(), ms, position })
  })
  const priorActiveMs = recovery.activeMs ?? options.resume?.metrics.durationMs ?? 0
  const activeStartedAt = visibility.activeNow()
  const diagnosisActiveMs = () => priorActiveMs + visibility.activeNow() - activeStartedAt
  let reloading = false
  let gpuErrorsAtStart = 0
  let probeGpuErrors: ReturnType<typeof captureDiagnosisGpuErrors> | null = null
  let diagnosisRender: ReturnType<typeof beginDiagnosisRender> | null = null
  const failure = (): Error | null => {
    if (diagnosisRender?.error) return diagnosisRender.error
    const scoped = probeGpuErrors?.failure()
    if (scoped) return scoped
    const { uncapturedErrors, omittedErrors } = gpuHealthSnapshot()
    if (uncapturedErrors.length + omittedErrors <= gpuErrorsAtStart) return null
    return new Error(uncapturedErrors.at(-1)?.message || 'uncaptured GPU error')
  }

  let lastDiagnosisFrame: number | undefined
  let diagnosisFrame = 0
  let cpuFrameStart = 0
  let activeFrameStart = 0
  let framePosition = position
  let stageVisibility = visibility.changes()
  const stopHitchBefore = hitches ? addEffect(() => {
    cpuFrameStart = performance.now()
    activeFrameStart = visibility.activeNow()
    framePosition = position
  }) : undefined
  const stopHitchAfter = hitches ? addAfterEffect(() => {
    if (visibility.hidden()) return
    const unchangedVisibility = stageVisibility === visibility.changes()
    const elapsed = lastDiagnosisFrame !== undefined && unchangedVisibility ? activeFrameStart - lastDiagnosisFrame : 0
    hitches.observe(framePosition, framePosition === position ? ++diagnosisFrame : 1, elapsed, {
      at: cpuFrameStart, cpuMs: performance.now() - cpuFrameStart, rendererFrame: ctx.gl.info.frame,
    })
    lastDiagnosisFrame = activeFrameStart
    stageVisibility = visibility.changes()
  }) : undefined

  const controls = (stage: DiagnosisStage) => {
    position = { ...position, stage }
    diagnosisFrame = 0
    if (recovery.current) recovery.current.stage = stage
    return {
      failure,
      visibility,
      stage,
      ...(import.meta.env.DEV ? {
        beforeFrame: () => (window as Window & {
          __diagnosisFrame?: (position: DiagnosisPosition, frame: number) => void
        }).__diagnosisFrame?.(position, diagnosisFrame),
      } : {}),
      recordStall(now: number) {
        hitches?.observe(position, diagnosisFrame, now - (lastDiagnosisFrame ?? now))
        lastDiagnosisFrame = undefined
      },
    }
  }

  const waitDiagnosis = async <T,>(stage: DiagnosisStage, wait: () => Promise<T>): Promise<T> => {
    controls(stage)
    let watchdog: number | undefined
    try {
      const result = await Promise.race([
        wait(),
        new Promise<never>((_, reject) => {
          const began = visibility.activeNow()
          watchdog = window.setInterval(() => {
            const lost = deviceLostReason()
            const error = useUi.getState().benchAbort ? new BenchAborted()
              : lost !== null ? new BenchInvalid(lost) : failure()
            if (error) reject(error)
            else if (!visibility.hidden() && visibility.activeNow() - began > DIAGNOSIS_STALL_MS) {
              reject(new DiagnosisWaitTimeout(`diagnosis: ${stage} timed out`))
            }
          }, 100)
        }),
      ])
      const lost = deviceLostReason()
      if (useUi.getState().benchAbort) throw new BenchAborted()
      if (lost !== null) throw new BenchInvalid(lost)
      const error = failure()
      if (error) throw error
      return result
    } finally {
      window.clearInterval(watchdog)
    }
  }

  const diagnosisExpected = diagnosis ? diagnosisExpectedMs(recovery.presets, short) : 0
  const publish = (config: string | null, configIndex: number, phase: string): void => {
    const progress = diagnosis ? diagnosisProgress(short, recovery, diagnosisActiveMs(), probeFrames) : null
    useUi.getState().setBenchProgress({
      config,
      phase,
      ...(progress ? {
        diagnosis: true,
        preset: diagnosisPreset,
        expectedMs: diagnosisExpected,
        ...progress,
        configIndex: progress.configIndex + 1,
      } : {
        configIndex, configCount: measuredConfigs, framesDone, framesTotal,
        remainingMs: benchRemainingMs(framesDone, framesTotal, performance.now() - t0),
      }),
    })
  }

  // Outstanding glTF/texture loads gate readiness; restored in the finally below.
  const assets = trackAssetLoads(DefaultLoadingManager)
  /** First-use costs from a probe's world reset to its readiness, kept apart from the sampled frames. */
  const beginColdWatch = () => {
    const began = performance.now()
    const loadsBefore = assets.completed()
    let builds = 0
    let frames = 0
    let last = began
    const frameMs: number[] = []
    const unwatch = watchProgramBuilds(ctx.gl, () => { builds++ })
    const off = addAfterEffect(() => {
      const now = performance.now()
      frameMs.push(now - last)
      last = now
      frames++
    })
    const stop = () => {
      off()
      unwatch?.()
    }
    return {
      stop,
      finish(phase: string, probe: string) {
        stop()
        const firstUse = !(recovery.coldCosts ?? []).some((entry) => entry.preset === diagnosisPreset && entry.phase === phase)
        return coldCost({ preset: diagnosisPreset, phase, probe, firstUse, readinessMs: performance.now() - began,
          readinessFrames: frames, pipelineBuilds: builds, assetLoads: assets.completed() - loadsBefore, uploadBytes: null, frameMs })
      },
    }
  }

  /** One phase: reset, settle (discarded), then the measured fixed run. */
  const runPhase = async (
    config: BenchConfig,
    configIndex: number,
    phase: BenchPhase,
    measured: boolean,
    diagnosisProbe?: DiagnosisProbe,
    warmed = false,
  ): Promise<DiagnosisMedia | undefined> => {
    if (!diagnosisProbe) benchmarkPosition = {
      config: config.name, phase: phase.name, stage: 'setup', warmupPass: !measured,
    }
    let sinceUpdate = 0
    // GPU durations of the measured frames. During the settle the queries are
    // still resolved but DISCARDED (an unresolved pool overflows at 2048).
    const gpuSamples: GpuSink = { totals: [], passesByFrame: new Map() }
    let gpuSink: GpuSink | null = diagnosisProbe && gpu.passesAvailable ? gpuSamples : null
    const tick = (): void => {
      if (diagnosisProbe) probeFrames++
      else framesDone++
      gpu.poll(gpuSink)
      if (++sinceUpdate >= 15) {
        sinceUpdate = 0
        publish(measured ? config.name : null, configIndex, phase.name)
      }
    }
    const timing: BenchPhaseTiming | null = timings === null || diagnosisProbe ? null : {
      config: config.name, phase: phase.name, warmup: !measured, startedAt: performance.now(),
    }
    if (timing) timings?.push(timing)
    let cold: ReturnType<typeof beginColdWatch> | null = null
    try {
      if (diagnosisProbe?.quality || diagnosisProbe?.render) {
        useUi.setState({ diagnosisQuality: diagnosisProbe.quality ?? null, diagnosisRender: diagnosisProbe.render ?? null })
      }
      const entryCost = resetWorld(phase, config, ctx.clock, gameSnapshot, diagnosis)
      const route = diagnosisProbe && 'triggers' in phase ? phase as DiagnosisRoute : null
      cold = diagnosisProbe ? beginColdWatch() : null
      if (timing) timing.resetEndedAt = performance.now()
      publish(measured ? config.name : null, configIndex, phase.name)
      const sceneNodes = ctx.scene
      const settlementMounted = () => sceneNodes.getObjectByName('ground-disc') !== undefined
      let readyTimeout: boolean | undefined
      const placePhase = phase.placeId !== undefined
      const pipelines = asyncPipelineHandle((ctx.gl as unknown as { backend?: PipelineBackend }).backend)
      const waitReadiness = (count: number, draw: () => void, until?: () => boolean, accept?: () => boolean) =>
        runFrames(count, null, draw, until, accept, undefined, diagnosisProbe ? controls('readiness') : undefined,
          QUALITY_PRESETS.low.pipelineWarmupMaxMs)
      const warnWarmupTimeout = async (error: BenchTimeout): Promise<void> => {
        const classified = await classifyBenchmarkError(error)
        if (!(classified instanceof BenchTimeout)) throw classified
        recordIssue('warning', classified.message)
      }
      // Triggers gate the start of sampling only: a herd or a fire may leave the view mid-row.
      const diagnosisReady = (withTriggers = true) => diagnosisProbe !== undefined &&
        (placePhase ? settlementMounted() : sceneNodes.getObjectByName('travel-terrain') !== undefined) &&
        benchFrameReady(placePhase && sceneNodes.getObjectByName('travel-terrain') !== undefined, pipelines?.state() ?? null) &&
        diagnosisSceneReady(sceneNodes, diagnosisProbe, placePhase) &&
        (diagnosisProbe.empty || (renderInfo().triangles ?? 0) > 1) &&
        assets.pending() === 0 && (!withTriggers || triggersMissing().length === 0)
      // An empty or hidden-group probe removes what a trigger looks for: only the baseline render proves it.
      const triggersMissing = (): string[] => route && !diagnosisProbe?.empty && !diagnosisProbe?.hide
        ? missingTriggers(route.triggers, readTriggers(sceneNodes as unknown as Object3D, route, useGame.getState().mode === 'place')) : []
      if (diagnosisProbe && (placePhase || !sceneNodes.getObjectByName('travel-terrain'))) {
        ctx.gl.setPixelRatio(Math.min(nativePixelRatio, QUALITY_PRESETS[diagnosisPreset].dprCap ?? nativePixelRatio))
        const mounted = phase.placeId === undefined
          ? () => sceneNodes.getObjectByName('travel-terrain') !== undefined
          : settlementMounted
        await waitReadiness(short ? 4 : 18, () => gpu.poll(gpuSink), undefined, mounted)
      }
      if (diagnosisProbe) {
        controls('setup')
        diagnosisRender = beginDiagnosisRender(ctx.scene, diagnosisProbe, ctx.gl)
        setClimateHazeEnabled(!diagnosisProbe.fogOff)
        ctx.gl.setPixelRatio(Math.min(nativePixelRatio,
          diagnosisProbe.pixelRatio ?? QUALITY_PRESETS[diagnosisPreset].dprCap ?? nativePixelRatio))
      }
      const budget = benchReadyBudget(short)
      // The regular F8 route measures the Low scene after the same preroll as
      // play. Shift+F8 owns its own per-probe readiness and recovery below.
      if (!diagnosisProbe && config.name === LOW_CONFIG_NAME && sceneNodes.isScene) {
        benchmarkPosition.stage = 'warmup'
        const warm = () => lowSceneWarmupStatus(sceneNodes) !== 'warming'
        try {
          await waitReadiness(budget.maxFrames, () => gpu.poll(null), warm)
          if (lowSceneWarmupStatus(sceneNodes) !== 'ready') {
            throw new BenchTimeout('Low scene pipeline warmup reached its frame or time limit')
          }
        } catch (error) {
          if (!(error instanceof BenchTimeout)) throw error
          await warnWarmupTimeout(error)
        }
      }
      const streamComparison = phase.drive && diagnosisProbe !== undefined
      if (phase.drive && !streamComparison) pressKey('KeyW', true)
      if (timing) timing.settleStartedAt = performance.now()
      if (!diagnosisProbe) benchmarkPosition.stage = 'settle'
      await runFrames(counts.settle, null, timing === null ? tick : () => {
        timing.firstSceneFrameAt ??= performance.now()
        tick()
      }, undefined, phase.placeId === undefined ? undefined : settlementMounted, undefined,
      diagnosisProbe ? controls('settle') : undefined)
      if (timing) {
        timing.settledAt = performance.now()
        timing.settleFrames = counts.settle
      }
      if (diagnosisProbe) {
        let warmFrames = 0
        let tris: number[] = []
        let ready = false
        const triggerFrames = route?.screening === 'scene' ? DIAGNOSIS_ANALYSIS.triggerFrames[short ? 'short' : 'full'] : 0
        const maxFrames = Math.max(triggerFrames, diagnosisReadinessFrames(budget.maxFrames, backend === 'webgl2', diagnosisProbe))
        // Sample at a fixed point in the replay. A cold pipeline can keep
        // warming beyond it, but the sample must then come from a fresh replay.
        const preRoll = diagnosisReplayFrame(short, placePhase && backend === 'webgl2' && pipelines !== null)
        const sceneFrame = () => Math.round(ctx.clock.elapsedTime / BENCH_DT)
        let verdict: ReadinessVerdict | null = null
        let fireTries = 0
        await waitReadiness(maxFrames, () => {
          gpu.poll(null)
          const missing = triggersMissing()
          // The grass-fire route lights the shipped debug fire until it burns.
          if (missing.includes('grass fire not burning') && fireTries++ % 30 === 0) triggerWildlifeDrama('grassFire')
          const state = pipelines?.state()
          const warm = diagnosisReady()
          warmFrames = warm ? warmFrames + 1 : 0
          // Driving changes the visible chunk set. Every standing probe needs
          // stable geometry: one streamed mesh per group is not a full scene.
          if (!phase.drive) {
            tris = benchReadinessPush(tris, renderInfo().triangles ?? 0, warm)
            ready = benchStandingReady(tris, warmFrames, diagnosisProbe.empty === true, budget.stableFrames, budget.tolerance)
          } else ready = warmFrames >= 2
          verdict = readinessVerdict({
            sceneMounted: warm || (placePhase ? settlementMounted() : sceneNodes.getObjectByName('travel-terrain') !== undefined),
            pipelinesPending: state ? state.pending + state.queued : 0, assetsPending: assets.pending(), missing, stable: ready,
          })
        }, () => ready && sceneFrame() >= preRoll)
        const coldEntry = cold?.finish(phase.name, diagnosisProbe.name)
        cold = null
        if (coldEntry) (recovery.coldCosts ??= []).push(coldEntry)
        if (ready && sceneFrame() > preRoll) {
          if (!warmed) throw new DiagnosisLateReadiness()
          const detail = `The scene was ready at frame ${sceneFrame()}; sampling starts after frame ${preRoll}`
          ;(recovery.invalidRows ??= []).push({ preset: diagnosisPreset, phase: phase.name, probe: diagnosisProbe.name,
            pass: diagnosisProbe.pass ?? 1, valid: false, reason: 'readiness-timeout', detail })
          throw new DiagnosisWaitTimeout(`diagnosis: ${detail}`)
        }
        if (!ready) {
          // The row is invalid: recorded with its reason, never sampled as if ready.
          const validity = rowValidity(false, verdict)
          ;(recovery.invalidRows ??= []).push({ preset: diagnosisPreset, phase: phase.name, probe: diagnosisProbe.name,
            pass: diagnosisProbe.pass ?? 1, ...validity })
          const state = pipelines?.state()
          const pipelineState = state ? ` (${state.pending} compiling, ${state.queued} awaiting release)` : ''
          throw new DiagnosisWaitTimeout(validity.reason === 'trigger-missed'
            ? `diagnosis: route trigger missed (${validity.detail})`
            : `diagnosis: readiness timed out before the scene and pipelines were ready${pipelineState}`)
        }
        readyTimeout = false
      } else if (placePhase) {
        benchmarkPosition.stage = 'readiness'
        let tris: number[] = []
        let ready = false
        await waitReadiness(budget.maxFrames, () => {
          gpu.poll(gpuSink)
          const outgoing = sceneNodes.getObjectByName('travel-terrain') !== undefined
          tris = benchReadinessPush(tris, renderInfo().triangles ?? 0,
            settlementMounted() && benchFrameReady(outgoing, pipelines?.state() ?? null))
          ready = benchTrisStable(tris, budget.stableFrames, budget.tolerance)
        }, () => ready)
        // A capped warmup cannot supply standing numbers. Report the failed
        // phase and let the next config take its own readiness window.
        if (!ready) throw new BenchTimeout('Settlement pipelines or geometry did not stabilize before the frame limit')
        readyTimeout = false
      }
      const needsMedia = diagnosisProbe && !recovery.media?.some((image) =>
        image.preset === diagnosisPreset && image.phase === phase.name && image.probe === diagnosisProbe.name && image.file)
      if (diagnosisProbe?.visualOnly) return await captureMedia(diagnosisProbe, phase)
      gpuSink = measured ? gpuSamples : null
      const samples: FrameSample[] = []
      // Capture the standard sample's last frame before GPU readback lets the
      // scene advance. Longer follow-ups use that same frame for scene counts.
      let render: { drawCalls?: number; triangles?: number } = {}
      let sceneTriangles: BenchRow['sceneTriangles'] = {}
      const rendererFrames: Array<number | null> = []
      const diagnoseFrames = measured && config.name === LOW_CONFIG_NAME && phase.placeId === undefined
      // Shift+F8 prices uploads on every probe, so no row carries a hook cost the others lack.
      const uploads = (diagnoseFrames && captureMode === 'full') || diagnosisProbe ? captureBenchmarkUploads(ctx.gl) : null
      if (streamComparison) {
        prepareDiagnosisTerrain()
        pressKey('KeyW', true)
      }
      const work = diagnosisProbe && (diagnosisProbe.cpu || diagnosisProbe.kind === 'baseline')
        ? captureDiagnosisWork(ctx.gl.info) : null
      if (timing) timing.sampleStartedAt = performance.now()
      // Every Shift+F8 row carries the per-system CPU split (item B2), so every
      // probe pays the same clock-read overhead as the baseline it is priced against.
      const detail = diagnosisProbe !== undefined
      const steering = diagnosisProbe && route?.walk
        ? walkSteering(route.seed, counts.sample * (diagnosisProbe.sampleFactor ?? 1)) : null
      let steered = 0
      let walkFrame = 0
      if (!diagnosisProbe) benchmarkPosition.stage = 'sample'
      if (detail) setDetailFrameTiming(true)
      let uploadCauses: UploadCause[] | null = null
      try {
        await runFrames(counts.sample * (diagnosisProbe?.sampleFactor ?? 1), samples, () => {
          if (diagnosisProbe && !diagnosisReady(false)) {
            throw new Error('diagnosis: the scene or its pipelines became unready during sampling')
          }
          if (steering) {
            const turn = steering[walkFrame++] ?? 0
            if (turn !== steered) {
              if (steered !== 0) pressKey(steered < 0 ? 'ArrowLeft' : 'ArrowRight', false)
              if (turn !== 0) pressKey(turn < 0 ? 'ArrowLeft' : 'ArrowRight', true)
              steered = turn
            }
          }
          tick()
          const counters = { ...renderInfo() }
          if (samples.length === counts.sample) {
            render = counters
            if (measured) {
              const scene = ctx.scene as unknown as BenchSceneNode
              sceneTriangles = diagnosisProbe ? { scene: sceneTriangleTotals(scene) } : sceneTriangleBreakdown(scene)
            }
          }
          work?.endFrame()
          // This is the f<number> field of three’s render-pass timestamp UIDs.
          const frame = ctx.gl.info.frame
          rendererFrames.push(Number.isSafeInteger(frame) ? frame : null)
        }, undefined, undefined, diagnoseFrames || diagnosisProbe ? { uploads, detail } : undefined,
        diagnosisProbe ? controls('sample') : undefined)
      } finally {
        if (detail) setDetailFrameTiming(false)
        uploadCauses = diagnosisProbe ? uploads?.causes() ?? null : null
        uploads?.restore()
        work?.stop()
      }
      const intervals = samples.slice(1).map((sample, i) => sample.startedAt - samples[i].startedAt)
      if (timing) {
        timing.sampleEndedAt = performance.now()
        if (measured && (render.drawCalls ?? 0) > 0) {
          timing.sampleIntervals = { count: intervals.length, ms: intervals.reduce((total, ms) => total + ms, 0) }
        }
      }
      const probe = import.meta.env.DEV ? matchCpuProbeFrames(PERF.cpuFrames, samples) : null
      // Drain the last in-flight resolve so the phase's GPU sample is complete.
      if (diagnosisProbe) {
        const timestamps = gpu.available
        await waitDiagnosis('gpu-readback', () => gpu.flush(gpuSink))
        if (timestamps && !gpu.available) throw new Error(gpu.reason)
      }
      else {
        benchmarkPosition.stage = 'gpu-readback'
        await flushBenchmarkGpu(gpuSink)
      }
      if (import.meta.env.DEV) {
        const w = window as unknown as { __f8detail?: unknown[] }
        ;(w.__f8detail ??= []).push({
          config: config.name,
          phase: phase.name,
          measured,
          cpuMs: samples.map((x) => x.cpuMs),
          work: probe?.map((frame) => frame.work) ?? null,
          heapDropMb: probe?.map((frame) => frame.heapDropMb) ?? null,
        })
      }
      if (!measured) return
      hitches?.reconcile((id) => gpuSamples.passesByFrame.get(id)?.reduce((total, pass) => total + pass.ms, 0) ?? null)
      const invalid = diagnosisProbe?.empty ? deviceLostReason() : benchInvalidReason({
        deviceLost: gpuHealthSnapshot().deviceLost,
        drawCalls: render.drawCalls ?? 0,
      })
      if (invalid !== null) {
        if (!diagnosisProbe && !isDeviceLost()) {
          benchmarkPosition.stage = 'sample'
          throw new BenchEmptyPhase(invalid)
        }
        throw new BenchInvalid(invalid)
      }
      const sceneReading = {
        config: config.name, phase: phase.name, diagnosisPreset: diagnosisProbe ? diagnosisPreset : undefined,
        drawCalls: render.drawCalls ?? 0, triangles: render.triangles ?? 0, sceneTriangles,
      }
      if (diagnosisProbe) {
        const detail = diagnosisSceneMismatch(rows, sceneReading)
        if (detail !== null) {
          ;(recovery.invalidRows ??= []).push({ preset: diagnosisPreset, phase: phase.name, probe: diagnosisProbe.name,
            pass: diagnosisProbe.pass ?? 1, valid: false, reason: 'scene-mismatch', detail })
          devAssert(false, 'benchmark-scene-mismatch', () => detail)
          throw new Error(`diagnosis: scene-mismatch (${detail})`)
        }
      }
      const frame = frameStats(intervals)
      const gpuPasses = [...new Set(rendererFrames)]
        .flatMap((id) => {
          const passes = id === null ? undefined : gpuSamples.passesByFrame.get(id)
          return passes === undefined ? [] : [passes]
        })
      // With per-pass timing, each GPU total sums the passes for one sampled frame.
      const gpuTotals = gpu.passesAvailable
        ? gpuPasses.map((passes) => passes.reduce((total, pass) => total + pass.ms, 0))
        : gpuSamples.totals
      const game = useGame.getState()
      const measuredFrames = diagnosisProbe ? intervals.map((intervalMs, i): AttributionFrame => {
        const sample = samples[i]
        const id = rendererFrames[i]
        const passes = id === null || !gpu.available ? undefined : gpuSamples.passesByFrame.get(id)
        const prior = samples[i - 1]?.heapBytes
        return {
          intervalMs, cpuMs: sample.cpuMs,
          updateMs: sample.cpuPhases?.updateMs ?? null,
          submitMs: sample.cpuPhases ? sample.cpuPhases.sceneMs + sample.cpuPhases.postMs : null,
          gpuPasses: passes?.map((pass) => ({ name: pass.pass, ms: pass.ms })) ?? null,
          heapDeltaBytes: sample.heapBytes != null && prior != null ? sample.heapBytes - prior : null,
          overheadMs: sample.overheadMs ?? 0,
          compiled: sample.pipelineBuilds !== undefined && samples[i - 1]?.pipelineBuilds !== undefined &&
            sample.pipelineBuilds > (samples[i - 1].pipelineBuilds ?? 0),
        }
      }) : []
      rows.push({
        ...sceneReading,
        frame,
        ...(diagnosisProbe ? {
          cadence: diagnosisCadence(intervals),
          budget: diagnosisBudget(measuredFrames.map(({ cpuMs }) => cpuMs),
            measuredFrames.map(({ gpuPasses }) => gpuPasses?.reduce((total, pass) => total + pass.ms, 0) ?? null), intervals),
          diagnosisPreset, diagnosisPass: diagnosisProbe.pass,
          analysis: analyseRow(diagnosisPreset, measuredFrames,
            detail ? samples.slice(0, -1).flatMap(({ systems }) => systems ? [systems] : []) : undefined),
          ...(work ? { diagnosisWork: work.read(render.drawCalls ?? 0) } : {}),
          ...(uploadCauses ? { uploads: uploadSummary(uploadCauses, samples.length) } : {}),
          ...(diagnosisRender?.verification ? { verification: diagnosisRender.verification } : {}),
        } : {}),
        cpu: frameStats(samples.slice(1).map((s) => s.cpuMs)),
        // Never fabricated: no timestamps, no number.
        gpu: gpu.available && gpuTotals.length > 0 ? frameStats(gpuTotals) : null,
        // The per-pass split of those same frames (point 1549).
        gpuPasses: gpu.available && gpu.passesAvailable ? passBreakdown(gpuPasses) : null,
        ...(diagnoseFrames ? {
          frameDiagnostics: samples.map((sample, i): BenchFrameDiagnostic => {
            const id = rendererFrames[i]
            return {
              frame: i + 1,
              frameMs: intervals[i] ?? null,
              cpuMs: sample.cpuMs,
              cpuPhases: sample.cpuPhases,
              uploadBytes: sample.uploadBytes,
              gpuPasses: id !== null && gpu.available && gpu.passesAvailable
                ? gpuSamples.passesByFrame.get(id) ?? null
                : null,
            }
          }),
        } : {}),
        vsyncLikely: vsyncLikely(frame),
        pixelRatio: ctx.gl.getPixelRatio(),
        place: game.mode === 'place' ? game.placeId : null,
        ...(readyTimeout !== undefined ? { readyTimeout } : {}),
        ...(entryCost !== undefined ? { entryCost } : {}),
      })
      if (diagnosisProbe?.kind === 'baseline') {
        const canvas = ctx.gl.domElement as HTMLCanvasElement | undefined
        ;(recovery.environment ??= []).push({
          at: Date.now(), probe: diagnosisProbe.name, phase: phase.name, pass: diagnosisProbe.pass ?? 1,
          canvas: { width: canvas?.width ?? 0, height: canvas?.height ?? 0 },
          devicePixelRatio: window.devicePixelRatio, pixelRatio: ctx.gl.getPixelRatio(), refreshHz: estimateRefreshHz(intervals),
          visibility: typeof document === 'undefined' ? 'unknown' : document.visibilityState, cpuReferenceMs: cpuReference(),
        })
      }
      return diagnosisProbe && needsMedia ? await captureMedia(diagnosisProbe, phase) : undefined
    } finally {
      cold?.stop()
      // The forward key is released whatever happens — an abort must never
      // leave the traveller walking.
      if (phase.drive) pressKey('KeyW', false)
      if (phase.placeId !== undefined && phase.drive) {
        pressKey('ArrowLeft', false)
        pressKey('ArrowRight', false)
      }
      if (diagnosisRender) {
        const render = diagnosisRender
        diagnosisRender = null
        render.dispose()
      }
      if (timing) timing.endedAt = performance.now()
    }
  }

  /** Back to the bird's-eye view BEFORE the next config's levers apply. The
   *  settlement phase runs last, and TravelScene's mount effect writes the
   *  player's terrain-refine setting over the global override — so the levers
   *  must land after the remount, or `terrain-refine-off` measures nothing.
   *  The frames are unmeasured and uncounted (only the GPU pool is drained). */
  const leaveSettlement = async (): Promise<void> => {
    if (useGame.getState().mode !== 'place') return
    useGame.setState({ mode: 'travel', placeId: null })
    const scene = ctx.scene as unknown as { getObjectByName(name: string): unknown }
    let mountedFrames = 0
    await runFrames(
      BENCH_REMOUNT_MAX_FRAMES,
      null,
      () => {
        gpu.poll(null)
        if (scene.getObjectByName('travel-terrain') !== undefined) mountedFrames++
      },
      () => mountedFrames >= 2,
      undefined, undefined, diagnosis ? controls('setup') : undefined,
    )
    if (mountedFrames < 2) throw new BenchTimeout('Travel scene did not remount after the settlement')
  }

  const runPass = async (config: BenchConfig, index: number, measured: boolean, apply: () => void): Promise<void> => {
    benchmarkPosition = { config: config.name, phase: BENCH_PHASES[0].name, stage: 'remount', warmupPass: !measured }
    try {
      if (index !== 1 && useGame.getState().mode === 'place') await leaveSettlement()
    } catch (error) {
      await recoverPhase(error)
    }
    benchmarkPosition.stage = 'setup'
    apply()
    for (const phase of BENCH_PHASES) {
      try {
        await runPhase(config, index, phase, measured)
      } catch (error) {
        await recoverPhase(error)
      }
    }
  }

  const recoverPhase = async (caught: unknown): Promise<void> => {
    const error = await classifyBenchmarkError(caught)
    if (error instanceof BenchStall || error instanceof BenchTimeout || error instanceof BenchEmptyPhase) {
      recordIssue('failed', error.message)
      return
    }
    throw error
  }

  const runPreset = (level: DetailLevel, configIndex: number): Promise<void> => {
    return runPass({ name: PRESET_CONFIG_NAMES[level], flags: {} }, configIndex, true, () => applyPreset(level, nativePixelRatio))
  }

  const { backend, adapter } = describeBackend(ctx.gl)
  const reportMetrics = () => {
    // Completed probe timings survive a later abort or a failed resolve.
    const gpuMeasured = rows.some((row) => row.gpu !== null)
    const gpuReason = gpuMeasured ? '' : gpu.reason || 'no GPU timestamps were resolved'
    const passesMeasured = gpuMeasured && (diagnosis || gpu.passesAvailable) && rows.some((row) => row.gpuPasses != null)
    return {
      app: BENCH_APP,
      short,
      seed: BENCH_SEED,
      day: BENCH_DAY,
      dt: BENCH_DT,
      frames: counts,
      env: options.resume?.metrics.env ?? {
        userAgent: navigator.userAgent,
        backend,
        adapter,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        devicePixelRatio: window.devicePixelRatio,
        build: import.meta.env.MODE,
        commit: import.meta.env.VITE_BUILD_COMMIT ?? 'unknown',
        startedAt: startedAt.toISOString(),
      },
      gpuTiming: { available: gpuMeasured, reason: gpuReason },
      gpuPassTiming: {
        available: passesMeasured,
        reason: passesMeasured ? '' : gpuReason || gpu.passesReason || 'no per-pass GPU timestamps were resolved',
      },
      rows,
      durationMs: (options.resume?.metrics.durationMs ?? 0) + Math.round(performance.now() - t0),
    }
  }

  let savedAt = options.resume?.savedAt ?? 0
  const checkpoint = (status: DiagnosisCheckpoint['status'], report?: string): Promise<boolean> => {
    savedAt = Math.max(Date.now(), savedAt + 1)
    recovery.activeMs = diagnosisActiveMs()
    return persistDiagnosis({ version: DIAGNOSIS_CHECKPOINT_VERSION, savedAt, status, metrics: reportMetrics(), recovery }, report)
  }

  const restorePreset = (preset: DiagnosisPreset): void => {
    applyPreset(preset, nativePixelRatio, true)
    const currentUi = useUi.getState()
    const ratio = effectiveDprCap(currentUi) ?? nativePixelRatio
    if (currentUi.detailLevel !== preset || currentUi.terrainBaseScaleOverride !== null ||
        currentUi.diagnosisQuality !== null || currentUi.diagnosisRender !== null ||
        !currentUi.traaEnabled || !currentUi.ssaoEnabled || !currentUi.shadowsEnabled ||
        currentUi.shadowMapHalf || !currentUi.fireShadowsEnabled || !currentUi.subOneDprEnabled ||
        hasDiagnosisRender() || !getClimateHazeEnabled() ||
        getTerrainRefine().enabled !== QUALITY_PRESETS[preset].terrainRefine ||
        ctx.gl.getPixelRatio() !== ratio) throw new Error(`Could not verify restoration to ${preset} baseline`)
  }

  const runDiagnosis = async (): Promise<void> => {
    delete recovery.finishReason
    position = recovery.current ?? position
    recoverDiagnosisJob(recovery)
    if (!options.resume && typeof indexedDB !== 'undefined') {
      // The report exposes the latest run's media only. An unavailable store
      // is reported per capture and does not invalidate frame timings.
      await waitDiagnosis('capture', clearDiagnosisMedia).catch((error: unknown) => {
        if (error instanceof BenchAborted) throw error
      })
    }
    if (useUi.getState().benchAbort) throw new BenchAborted()
    let index = 0
    const measure = async (
      preset: DiagnosisPreset, phase: BenchPhase, probe: DiagnosisProbe, retry: boolean,
    ): Promise<boolean> => {
      const job = { preset, phase: phase.name, probe: probe.name, pass: probe.pass ?? 1, retry }
      const before = recovery.attempts.length
      diagnosisPreset = preset
      if (!diagnosisJobPending(recovery, job)) {
        if (recovery.attempts.length === before) return true
        try {
          restorePreset(preset)
          await checkpoint('running')
          return true
        } catch (error) {
          (recovery.restoreFailures ??= []).push({ ...job, reason: String(error) })
          const durable = await checkpoint('running')
          reloading = true
          reloadForDiagnosis(durable)
          return false
        }
      }
      probeFrames = 0
      position = { preset, phase: phase.name, probe: probe.name, stage: 'setup' }
      beginDiagnosisJob(recovery, job)
      await checkpoint('running')
      while (visibility.hidden() && !useUi.getState().benchAbort) {
        await new Promise((resolve) => window.setTimeout(resolve, 200))
      }
      if (useUi.getState().benchAbort) throw new BenchAborted()
      const { uncapturedErrors, omittedErrors } = gpuHealthSnapshot()
      gpuErrorsAtStart = uncapturedErrors.length + omittedErrors
      const previousRows = rows.length
      const previousEnvironment = recovery.environment?.length ?? 0
      let reload = false
      let measured = false
      let media: DiagnosisMedia | undefined
      try {
        restorePreset(preset)
        const injected = import.meta.env.DEV
          ? (window as Window & { __diagnosisProbeError?: (position: DiagnosisPosition) => void }).__diagnosisProbeError : null
        injected?.(position)
        const device = (ctx.gl.backend as unknown as { device?: GPUDevice }).device
        const scope = probeGpuErrors = captureDiagnosisGpuErrors(device)
        try {
          const config = { name: probe.name, flags: {} }
          const configIndex = ++index
          try {
            media = await runPhase(config, configIndex, phase, true, probe)
          } catch (error) {
            if (!(error instanceof DiagnosisLateReadiness)) throw error
            media = await runPhase(config, configIndex, phase, true, probe, true)
          }
          const scoped = await waitDiagnosis('pipeline-compile', scope.finish)
          if (scoped) throw scoped
        } finally {
          // Restore device methods even when a render or readback throws.
          void scope.finish()
          probeGpuErrors = null
        }
        measured = true
      } catch (error) {
        rows.length = previousRows
        if (recovery.environment) recovery.environment.length = previousEnvironment
        hitches?.reconcile(() => null)
        if (error instanceof BenchAborted || useUi.getState().benchAbort) throw new BenchAborted()
        const lost = deviceLostReason()
        const reason = error instanceof Error ? error.message : String(error)
        if (lost !== null) {
          finishDiagnosisJob(recovery, 'device-loss', lost)
          reload = true
        } else if (error instanceof DiagnosisStall) {
          finishDiagnosisJob(recovery, 'stalled', reason, error.frame)
          reload = true
        } else {
          finishDiagnosisJob(recovery, 'errored', reason)
          reload = error instanceof DiagnosisWaitTimeout &&
            (position.stage === 'gpu-readback' || position.stage === 'pipeline-compile')
        }
      }
      try {
        restorePreset(preset)
        if (measured) {
          finishDiagnosisJob(recovery, probe.visualOnly ? 'visual-only' : 'measured')
          if (media) {
            const captures = recovery.media ??= []
            const old = captures.findIndex((entry) => entry.preset === preset && entry.phase === phase.name && entry.probe === probe.name)
            if (old === -1) captures.push(media)
            else captures[old] = media
          }
        }
      } catch (error) {
        rows.length = previousRows
        if (recovery.environment) recovery.environment.length = previousEnvironment
        if (measured) {
          controls('restore')
          finishDiagnosisJob(recovery, 'errored', String(error))
        } else {
          (recovery.restoreFailures ??= []).push({ ...job, reason: String(error) })
        }
        reload = true
      }
      const durable = await checkpoint('running')
      if (!reload) return true
      reloading = true
      reloadForDiagnosis(durable)
      return false
    }
    const screenRoute = async (preset: DiagnosisPreset, phase: BenchPhase): Promise<boolean> => {
      const initial = diagnosisPhasePlan(phase, preset)
      for (const probe of initial) if (!await measure(preset, phase, probe, false)) return false
      position = { preset, phase: phase.name, probe: 'adaptive-ladder', stage: 'setup' }
      const ladder = recovery.ladder[diagnosisLadderKey(preset, phase.name)] ??= diagnosisLadder(phase, rows, preset)
      for (const probe of ladder) if (!await measure(preset, phase, probe, false)) return false
      for (const probe of [...initial, ...ladder]) if (!await measure(preset, phase, probe, true)) return false
      const end = diagnosisEndBaseline(preset)
      return await measure(preset, phase, end, false) && await measure(preset, phase, end, true)
    }
    const routes = diagnosisRunRoutes(recovery)
    for (const preset of recovery.presets) {
      for (const phase of routes) if (!await screenRoute(preset, phase)) return
      // Second stage: rules fixed in advance pick the follow-ups from the
      // complete screening; frozen so a reload replays the same plan.
      position = { preset, phase: routes[0].name, probe: 'follow-ups', stage: 'setup' }
      const followUps = (recovery.followUps ??= {})[preset] ??= planPresetFollowUps(rows, recovery, preset, routes,
        new Map(diagnosisPhaseResults(rows, recovery, preset).map((result) => [result.phase, result.recommended
          ? { probe: result.recommended.probe, levers: result.recommended.levers, pixelRatio: result.recommended.pixelRatio }
          : null])), short, undefined,
        diagnosisFollowUpBudgetMs(short, recovery.presets.indexOf(preset), diagnosisActiveMs()))
      for (const retry of [false, true]) for (const item of followUps.planned) {
        const phase = routes.find((route) => route.name === item.route)
        if (phase && !await measure(preset, phase, item.probe, retry)) return
      }
    }
  }

  const stopBenchmarkFrames = diagnosis ? undefined : addAfterEffect(() => {
    if (!checkingLoss && !isDeviceLost() && (renderInfo().drawCalls ?? 0) > 0) lastGoodFrameMs = performance.now() - t0
  })
  const restoreClock = installFixedClock(ctx.clock, BENCH_DT, ctx.gl.inspector?.nodeFrame)
  try {
    if (diagnosis) await runDiagnosis()
    else {
      // Measure low after the usual per-phase settle, before asking a weak
      // machine to render any of the forced-high passes.
      const [firstPreset, ...remainingPresets] = BENCH_PRESET_LEVELS
      await runPreset(firstPreset, 1)

      // Warm the baseline caches before measuring the forced-high levers.
      await runPass(BENCH_CONFIGS[0], 0, false, () => {
        // The lever sweep inherits the player's fire-shadow flag.
        useUi.setState({ fireShadowsEnabled: uiSnapshot.fireShadowsEnabled })
        applyConfig(BENCH_CONFIGS[0], nativePixelRatio)
      })

      for (let i = 0; i < BENCH_CONFIGS.length; i++) {
        const config = BENCH_CONFIGS[i]
        await runPass(config, i + 2, true, () => applyConfig(config, nativePixelRatio))
      }

      for (let i = 0; i < remainingPresets.length; i++) {
        await runPreset(remainingPresets[i], BENCH_CONFIGS.length + i + 2)
      }
      const lost = deviceLostReason()
      if (lost !== null) throw new BenchInvalid(lost)
      if (rows.length === 0) {
        invalidReason = issues.find((issue) => issue.status === 'failed')?.reason ?? 'No valid measurements'
        aborted = true
      }
    }
  } catch (caught) {
    aborted = true
    // A lost device can stop the frame callbacks altogether: the watchdog's
    // "no frames", an Esc that raced the loss, or any other failure then
    // still ends the run INVALID.
    const lost = caught instanceof BenchInvalid ? null : deviceLostReason()
    const error = lost !== null ? new BenchInvalid(lost) : caught
    if (diagnosis) {
      diagnosisAbort = {
        ...position,
        reason: caught instanceof BenchAborted ? 'escape' : deviceLostReason() !== null ? 'device-loss' : 'error',
        detail: caught instanceof BenchAborted ? 'Esc pressed' : error instanceof Error ? error.message : String(error),
      }
      if (!(caught instanceof BenchAborted)) {
        finishDiagnosisJob(recovery, 'errored', diagnosisAbort.detail)
        const failures = recovery.setupFailures ??= []
        const failedHere = failures.some((entry) => entry.preset === position.preset && entry.phase === position.phase &&
          entry.probe === position.probe && entry.stage === position.stage)
        failures.push({ ...position, reason: diagnosisAbort.detail })
        if (failedHere) {
          aborted = false
          recovery.finishReason = `Diagnosis could not continue after a restart: ${diagnosisAbort.detail}`
        } else {
          reloading = true
          const durable = await checkpoint('running')
          reloadForDiagnosis(durable)
        }
      }
    } else {
      const reason = error instanceof BenchAborted ? 'Esc pressed' : error instanceof Error ? error.message : String(error)
      recordIssue('aborted', reason)
      if (isDeviceLost()) {
        invalidReason = reason
        rows.length = 0
      }
    }
  } finally {
    stopBenchmarkFrames?.()
    visibility.stop()
    assets.stop()
    setDetailFrameTiming(false)
    stopHitchBefore?.()
    stopHitchAfter?.()
    hitches?.stop()
    restoreClock()
    gpu.restore()
    setGameRandomSeed(null)
    Math.random = originalRandom
    resetTerrainRefine()
    setTerrainRefine(terrainSnapshot)
    setClimateHazeEnabled(true)
    balance.travelSpeed = balanceSnapshot.travelSpeed
    balance.randomEventsEnabled = balanceSnapshot.randomEventsEnabled
    balance.deadline.enabled = balanceSnapshot.deadlineEnabled
    useGame.setState(gameSnapshot)
    finishBenchmarkScene()
    // A device lost during the run outlives it: the restore keeps the live
    // loss notice and its dismissal instead of the pre-run values.
    const { deviceLost, deviceLostDismissed } = useUi.getState()
    useUi.setState({ ...uiSnapshot, deviceLost, deviceLostDismissed })
    useUi.getState().setBenchProgress(null)
    useUi.getState().clearBenchAbort()
    try {
      if (!isDeviceLost()) ctx.gl.setPixelRatio(defaultPixelRatio)
    } catch (error) {
      dprRestoreError = error
    }
  }

  /** Wait for one drawn frame after the restore; the error when none came in time. */
  const redrawError = async (): Promise<unknown> => {
    if (!ctx.restartDrawing || isDeviceLost() || getRenderContext() !== ctx) return null
    const deadline = performance.now() + FRAME_STALL_MS
    const frame = ctx.gl.info.frame
    const drawn = () => ctx.gl.info.frame !== frame && (renderInfo().triangles ?? 0) > 0
    for (;;) {
      try {
        await runFrames(1, null, () => {}, undefined, drawn, undefined, undefined, deadline - performance.now())
        return null
      } catch (caught) {
        const error = await classifyBenchmarkError(caught)
        if (!(error instanceof BenchAborted)) return error
        // The run is over: another Esc has nothing left to abort, so the check
        // goes on, within the one deadline.
        useUi.getState().clearBenchAbort()
        if (drawn()) return null
        if (performance.now() >= deadline) return error
      }
    }
  }
  const restartIfAlive = () => {
    if (!isDeviceLost() && getRenderContext() === ctx) ctx.restartDrawing?.()
  }

  if (diagnosis) {
    if (reloading) {
      if (dprRestoreError !== null) throw dprRestoreError
      return
    }
    const status = aborted ? 'aborted' : 'completed'
    if (aborted) finishDiagnosisJob(recovery, 'skipped', 'Esc pressed before the probe completed')
    const report = () => diagnosisReportJson(reportMetrics(), status, aborted ? position : null, recovery.gaps, diagnosisAbort, recovery)
    let json = report()
    if (!await checkpoint(status, json)) {
      json = report()
      replaceInMemoryDiagnosisReport(json)
    }
    if (!aborted) downloadBenchmarkFile(diagnosisFilename(backend, startedAt), json)
    useUi.getState().setBenchReport({
      filename: diagnosisFilename(backend, startedAt),
      json,
      diagnosis: true,
      aborted,
    })
    // Thrown only now: the ended run is stored, so no later start resumes it.
    if (dprRestoreError !== null) {
      restartIfAlive()
      throw dprRestoreError
    }
    if (await redrawError() !== null) restartIfAlive()
    return
  }

  benchmarkPosition.stage = 'restore'
  if (dprRestoreError !== null) {
    recordIssue('failed', dprRestoreError instanceof Error ? dprRestoreError.message : String(dprRestoreError))
  }
  const undrawn = await redrawError()
  if (undrawn !== null) {
    recordIssue(isDeviceLost() ? 'aborted' : 'failed', undrawn instanceof Error ? undrawn.message : String(undrawn))
    restartIfAlive()
  }
  const lossAtRestore = deviceLostReason()
  if (lossAtRestore !== null) {
    aborted = true
    invalidReason = lossAtRestore
    rows.length = 0
  }

  const metrics = reportMetrics()
  // "Capped" if the wall clock sat at a refresh period in most rows.
  const capped = rows.length > 0 && rows.filter((r) => r.vsyncLikely).length * 2 >= rows.length
  const report: BenchReport = {
    ...metrics,
    kind: 'render-benchmark',
    captureMode,
    headline: headlineSeries(metrics.gpuTiming.available, capped),
    lowProfile: invalidReason === null ? buildLowProfile(rows) : null,
    aborted,
    issues,
    ...(invalidReason !== null ? { invalidReason } : {}),
  }
  useUi.getState().setBenchReport({
    filename: benchFilename(backend, startedAt),
    json: benchReportJson(report),
    aborted,
    ...(invalidReason !== null ? { invalidReason } : {}),
  })
}
