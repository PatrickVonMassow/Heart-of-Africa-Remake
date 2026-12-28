// The F8 runner drops the sweep on confirmed GPU loss and rejects empty phase
// samples. R3F's frame hooks are replaced by a pump this test drives.

import { BoxGeometry, Group, Mesh, Scene } from 'three/webgpu'
import { setImmediate } from 'node:timers/promises'
import { enableAsyncPipelineCompile } from '../render/asyncPipelines'
import { renderWithDiagnosis } from '../render/diagnosisRender'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { freshGame, withWorld } from '../test/store'
import { useUi } from '../state/ui'
import { useGame } from '../state/store'
import { benchmarkSceneRevision } from '../state/benchmarkScene'
import { markBenchmarkPostStart, markBenchmarkSceneStart } from '../render/benchmarkFrame'
import { getRenderContext, setRenderContext, type RenderContext } from '../render/renderContext'
import { recordDeviceLost, recordGpuError, resetGpuHealth } from '../render/gpuHealth'
import { resetDevAsserts } from './devAssert'
import { loadDiagnosis, reloadForDiagnosis } from './diagnosisCheckpoint'
import * as diagnosisResults from './diagnosisResults'
import type { BenchTimestampPool } from './benchmarkPasses'
import { BENCH_CONFIGS, BENCH_PHASES, BENCH_SEED, LOW_CONFIG_NAME, benchFrameCounts, type BenchReport } from './benchmark'
import { gameRandom } from './gameRandom'
import { mulberry32 } from '../world/noise'

import {
  DIAGNOSIS_REPORT_KEY, diagnosisBaseline, diagnosisEndBaseline, diagnosisFrameCounts, diagnosisPhasePlan, diagnosisProgress,
} from './presetDiagnosis'

// The screening order is seeded-shuffled: the first two lever probes of the low savanna plan.
const F8_PHASES = BENCH_PHASES.map(({ name }) => name)
const LOW_SAVANNA_PLAN = diagnosisPhasePlan(BENCH_PHASES[0], 'low')
const [, { name: FIRST_LEVER }, { name: SECOND_LEVER }] = LOW_SAVANNA_PLAN
// A render failure needs a probe that still draws through the post chain.
const FIRST_HIDE = LOW_SAVANNA_PLAN.find(({ name }) => name.startsWith('hide-'))!.name

const DIAGNOSIS_BASELINE = diagnosisBaseline('low')

const before = new Set<() => void>()
const after = new Set<() => void>()
vi.mock('@react-three/fiber', () => ({
  addEffect: (cb: () => void) => {
    before.add(cb)
    return () => before.delete(cb)
  },
  addAfterEffect: (cb: () => void) => {
    after.add(cb)
    return () => after.delete(cb)
  },
}))
vi.mock('./benchmarkEntry', () => ({
  benchEnterPlace: (placeId: string) => {
    useGame.setState({ mode: 'place', placeId })
    return { journal: 0, money: 0 }
  },
}))

withWorld()

const { captureBenchmarkPhaseTimings, startBenchmark } = await import('./benchmarkRun')

interface FakeGl {
  info: { frame: number; render: { drawCalls: number; triangles: number } }
  backend: { isWebGPUBackend: boolean; device?: { lost: Promise<{ reason: string; message: string }> } }
  getPixelRatio(): number
  setPixelRatio(r: number): void
}

function fakeContext(drawCalls: number, placeMounted = () => useGame.getState().mode === 'place', liveScene?: Scene): FakeGl {
  let pixelRatio = 1
  const gl: FakeGl = {
    info: { frame: 0, render: { drawCalls, triangles: 1200 } },
    backend: { isWebGPUBackend: false },
    getPixelRatio: () => pixelRatio,
    setPixelRatio: (ratio) => {
      pixelRatio = ratio
    },
  }
  const travelTerrain = {}
  const scene = {
    getObjectByName: (name: string) => {
      if (name === 'ground-disc' && placeMounted()) return {}
      if (name === 'travel-terrain' && !placeMounted()) return travelTerrain
      return undefined
    },
    children: [],
  }
  const clock = { elapsedTime: 0, getDelta: () => 0.016, getElapsedTime: () => 0 }
  setRenderContext({ gl, scene: liveScene ?? scene, camera: {}, clock } as unknown as RenderContext)
  return gl
}

/** Drives frames until the run settles; `onFrame(n)` may inject a fault. */
async function pump(
  run: Promise<void>,
  onFrame: (n: number) => void | Promise<void> = () => {},
  render: (n: number) => void = () => {},
  nextFrame = () => new Promise<unknown>((resolve) => setTimeout(resolve, 0)),
): Promise<number> {
  let settled = false
  void run.then(() => (settled = true))
  let n = 0
  while (!settled && n < 25000) {
    n++
    await onFrame(n)
    for (const cb of [...before]) cb()
    getRenderContext()?.clock.getDelta()
    render(n)
    for (const cb of [...after]) cb()
    await nextFrame()
  }
  await run
  return n
}

function report(): BenchReport & { summary: string[] } {
  const file = useUi.getState().benchReport
  expect(file).not.toBeNull()
  return JSON.parse(file!.json)
}

let errors: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  freshGame()
  resetGpuHealth()
  resetDevAsserts()
  useUi.setState({ benchReport: null, benchProgress: null, benchAbort: false, deviceLost: false })
  errors = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  errors.mockRestore()
  setRenderContext(null)
  resetGpuHealth()
})

it('restarts the clock, route RNG and scene lifetime before each Cairo probe', async ({ onTestFinished }) => {
  fakeContext(42)
  const { clock } = getRenderContext()!
  const { debugJumpTo } = useGame.getState()
  onTestFinished(() => useGame.setState({ debugJumpTo }))
  const entries: Array<{ time: number; random: number; revision: number; pos: { x: number; z: number } }> = []
  useGame.setState({
    debugJumpTo: (lat, lon) => {
      debugJumpTo(lat, lon)
      entries.push({ time: clock.elapsedTime, random: gameRandom(), revision: benchmarkSceneRevision(),
        pos: useGame.getState().pos })
    },
  })
  const run = startBenchmark({ short: true, diagnosis: true, routes: ['settlement-standing'] })
  await pump(run, () => {
    if (entries.length >= 3) useUi.getState().requestBenchAbort()
  })
  const random = mulberry32(BENCH_SEED)()
  expect(entries).toEqual([0, 1, 2].map((revision) => ({ time: 0, random, revision, pos: entries[0].pos })))
  expect(benchmarkSceneRevision()).toBe(0)
})

it('reports a changed baseline as invalid and excludes it from measurements', async () => {
  const gl = diagnosisContext()
  const repeated = LOW_SAVANNA_PLAN.find(({ name }) => name.startsWith(`${DIAGNOSIS_BASELINE}-i`))!.name
  const host = window as Window & { __diagnosisFrame?: (position: { probe: string; stage: string }) => void }
  host.__diagnosisFrame = ({ probe, stage }) => {
    gl.info.render.drawCalls = probe === repeated && stage === 'sample' ? 43 : 42
  }
  onTestFinished(() => { delete host.__diagnosisFrame })
  await pump(startBenchmark({ short: true, diagnosis: true, routes: ['savanna-standing'] }), () => {
    if (errors.mock.calls.some(([message]) => String(message).includes('benchmark-scene-mismatch'))) {
      useUi.getState().requestBenchAbort()
    }
  }, () => {
    const draws = () => { gl.info.frame++ }
    renderWithDiagnosis(draws, draws, 1 / 60)
  })

  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.rows).toEqual(expect.arrayContaining([expect.objectContaining({ config: DIAGNOSIS_BASELINE })]))
  expect(result.rows).not.toEqual(expect.arrayContaining([expect.objectContaining({ config: repeated })]))
  expect(result.recovery.invalidRows).toContainEqual(expect.objectContaining({
    probe: repeated, valid: false, reason: 'scene-mismatch', detail: expect.stringContaining('42 → 43 draw calls'),
  }))
})

it('starts at low and writes all completed rows when Esc interrupts a low phase', async ({ onTestFinished }) => {
  fakeContext(42)
  const { settle, sample } = benchFrameCounts(true)
  const [first, second, third] = BENCH_PHASES
  let thirdPhaseFrames = 0
  let now = 100
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const { debugJumpTo } = useGame.getState()
  onTestFinished(() => useGame.setState({ debugJumpTo }))
  useGame.setState({
    debugJumpTo: (lat, lon) => {
      now += 50
      debugJumpTo(lat, lon)
    },
  })
  const { terrainBaseScaleOverride } = useUi.getState()
  useUi.setState({ terrainBaseScaleOverride: 0.8 })
  onTestFinished(() => useUi.setState({ terrainBaseScaleOverride }))
  const capture = captureBenchmarkPhaseTimings()
  const run = startBenchmark({ short: true })
  expect(useUi.getState().terrainBaseScaleOverride).toBeNull()
  const initialProgress = useUi.getState().benchProgress
  const initialLevel = useUi.getState().detailLevel
  await pump(run, () => {
    now += 200
    const progress = useUi.getState().benchProgress
    if (progress?.configIndex !== 1 || progress.phase !== third.name) return
    if (++thirdPhaseFrames === settle + 3) {
      useUi.getState().requestBenchAbort()
    }
  })
  capture.stop()
  expect(capture.phases.map(({ phase }) => phase)).toEqual([first.name, second.name, third.name])
  expect(capture.phases[0]).toMatchObject({
    config: LOW_CONFIG_NAME,
    warmup: false,
    startedAt: 100,
    resetEndedAt: 150,
    settleStartedAt: 150,
    firstSceneFrameAt: 350,
    settledAt: 150 + settle * 200,
    settleFrames: settle,
    sampleStartedAt: 150 + settle * 200,
    sampleEndedAt: 150 + (settle + sample) * 200,
    sampleIntervals: { count: sample - 1, ms: (sample - 1) * 200 },
  })
  expect(capture.phases[2].sampleStartedAt).toBeDefined()
  expect(capture.phases[2].sampleEndedAt).toBeUndefined()
  expect(capture.phases[2].endedAt).toBeDefined()
  expect(initialProgress).toMatchObject({ config: LOW_CONFIG_NAME, configIndex: 1, phase: first.name })
  expect(initialLevel).toBe('low')
  expect(useUi.getState().terrainBaseScaleOverride).toBe(0.8)
  const r = report()
  expect(r.aborted).toBe(true)
  expect(r.invalidReason).toBeUndefined()
  expect(r.issues).toEqual([expect.objectContaining({
    status: 'aborted', reason: 'Esc pressed', config: LOW_CONFIG_NAME, phase: third.name,
    stage: 'sample', deviceLost: null, lastGoodFrameMs: expect.any(Number),
  })])
  expect(r.rows.map(({ config, phase }) => [config, phase])).toEqual([
    [LOW_CONFIG_NAME, first.name],
    [LOW_CONFIG_NAME, second.name],
  ])
  expect(r.rows.every((row) => row.frame.n === sample - 1 && row.drawCalls === 42 && row.pixelRatio === 0.5)).toBe(true)
  expect(r.lowProfile?.phases.map(({ phase }) => phase)).toEqual([first.name, second.name])
  expect(r.summary[0]).toContain('ABORTED')
})

it('joins delayed GPU batches, CPU phases and the next frame interval by sampled frame', async () => {
  const { settle, sample } = benchFrameCounts(true)
  const pool: BenchTimestampPool = { timestamps: new Map(), frames: [] }
  const pending: Array<[number, string]> = []
  let deliver: (() => void) | undefined
  let batched = false
  const queue = { writeBuffer: (_target: object, _offset: number, _data: Float32Array, _start: number, _size: number) => {} }
  const device = { queue, createBuffer: (_descriptor: { size: number; mappedAtCreation: boolean }) => ({}) }
  const terrain = { parent: { name: 'travel-terrain' } }
  const dressing = { parent: { name: 'travel-dressing' } }
  const output = { name: 'output' }
  const gl = Object.assign(fakeContext(42), {
    _bindings: { updateForRender() {} },
    _geometries: {
      updateAttributes: ({ object }: { object: typeof terrain }) => {
        if (object === terrain) device.createBuffer({ size: 32, mappedAtCreation: true })
        else queue.writeBuffer({}, 0, new Float32Array(10), 0, 3)
      },
    },
    inspector: { beginRender: (_uid: string, _scene: unknown, _camera: unknown, _target: object) => {} },
    backend: {
      isWebGPUBackend: true,
      trackTimestamp: false,
      device,
      timestampQueryPool: { render: pool },
      getTimestampUID: (uid: string) => uid,
      finishRender: (_uid: string) => {},
    },
    hasFeature: () => true,
    resolveTimestampsAsync: () => {
      const batch = pending.splice(0)
      if (!batch.length) return Promise.resolve(undefined)
      batched ||= batch.length > 1
      return new Promise<number>((resolve) => {
        deliver = () => {
          pool.frames = batch.map(([id]) => id)
          for (const [id, uid] of batch) pool.timestamps!.set(uid, id)
          resolve(batch[batch.length - 1][0])
        }
      })
    },
  })

  const first = settle + 1
  const missing = first + 1
  const clock = vi.spyOn(performance, 'now')
  const originalFinish = gl.backend.finishRender
  const originalWrite = queue.writeBuffer
  try {
    await pump(startBenchmark({ short: true }), (n) => {
      if (n % 3 === 0 && deliver) {
        const complete = deliver
        deliver = undefined
        complete()
      }
      clock.mockReturnValue(n * 100 + (n > first ? 3000 : 0))
      if (useUi.getState().benchProgress?.phase !== BENCH_PHASES[0].name) useUi.getState().requestBenchAbort()
    }, (n) => {
      const start = performance.now()
      gl.info.frame = n
      const uid = `r:1:1:f${n}`
      clock.mockReturnValue(start + 2)
      markBenchmarkSceneStart()
      gl.inspector.beginRender(uid, null, null, output)
      if (n === first) gl._geometries.updateAttributes({ object: terrain })
      if (n === missing) gl._geometries.updateAttributes({ object: dressing })
      clock.mockReturnValue(start + 7)
      markBenchmarkPostStart()
      gl.backend.finishRender(uid)
      if (n !== missing) pending.push([n, uid])
      clock.mockReturnValue(start + 10)
    })
  } finally {
    clock.mockRestore()
  }

  expect(batched).toBe(true)
  const result = report()
  expect(result.captureMode).toBe('full')
  const [row] = result.rows
  const frames = row.frameDiagnostics!
  expect(frames).toHaveLength(sample)
  expect(frames[0]).toEqual({
    frame: 1,
    frameMs: 3100,
    cpuMs: 10,
    cpuPhases: { updateMs: 2, sceneMs: 5, postMs: 3 },
    uploadBytes: { terrain: 32, dressing: 0 },
    gpuPasses: [{ pass: 'output', call: 1, ms: first }],
  })
  expect(frames[1]).toMatchObject({ gpuPasses: null, uploadBytes: { terrain: 0, dressing: 12 } })
  expect(frames[2].uploadBytes).toEqual({ terrain: 0, dressing: 0 })
  expect(frames[2].gpuPasses).toEqual([{ pass: 'output', call: 1, ms: first + 2 }])
  expect(frames.at(-1)).toMatchObject({
    frame: sample,
    frameMs: null,
    gpuPasses: [{ pass: 'output', call: 1, ms: settle + sample }],
  })
  expect(row.frame).toMatchObject({ n: sample - 1, max: 3100 })
  expect(row.gpu?.n).toBe(sample - 1)
  expect(row.gpuPasses?.frames).toBe(sample - 1)
  expect(gl.backend.finishRender).toBe(originalFinish)
  expect(gl.backend.trackTimestamp).toBe(false)
  expect(queue.writeBuffer).toBe(originalWrite)
})

it.each(['off', 'timestamps-only'] as const)('runs the same standing sample with capture mode %s', async (mode) => {
  const url = window.location.href
  window.history.replaceState(null, '', `?benchCapture=${mode}`)
  onTestFinished(() => window.history.replaceState(null, '', url))
  const queue = { writeBuffer: vi.fn() }
  const backend = {
    isWebGPUBackend: true,
    trackTimestamp: true,
    device: { queue, createBuffer: vi.fn() },
  }
  const resolveTimestampsAsync = vi.fn(async () => 7)
  const { writeBuffer } = queue
  const gl = Object.assign(fakeContext(42), {
    backend,
    hasFeature: () => true,
    resolveTimestampsAsync,
    _bindings: { updateForRender() {} },
    _geometries: {
      updateAttributes: ({ object }: { object: { name: string } }) => {
        if (object.name === 'travel-terrain') queue.writeBuffer()
      },
    },
  })
  const { updateAttributes } = gl._geometries
  const gpuEnabled = mode === 'timestamps-only'
  await pump(startBenchmark({ short: true }), () => {
    if (useUi.getState().benchProgress?.phase !== BENCH_PHASES[0].name) useUi.getState().requestBenchAbort()
  }, () => {
    expect(backend.trackTimestamp).toBe(gpuEnabled)
    expect(gl._geometries.updateAttributes).toBe(updateAttributes)
    gl._geometries.updateAttributes({ object: { name: 'travel-terrain' } })
    markBenchmarkSceneStart()
    markBenchmarkPostStart()
  })

  expect(writeBuffer).toHaveBeenCalled()
  expect(backend.trackTimestamp).toBe(true)
  const result = report()
  expect(result.captureMode).toBe(mode)
  expect(result.gpuTiming.available).toBe(gpuEnabled)
  expect(result.rows).toHaveLength(1)
  const [row] = result.rows
  const { sample } = benchFrameCounts(true)
  expect(row).toMatchObject({ config: LOW_CONFIG_NAME, phase: BENCH_PHASES[0].name, drawCalls: 42, pixelRatio: 0.5 })
  expect(row.frame.n).toBe(sample - 1)
  expect(row.frameDiagnostics).toHaveLength(sample)
  expect(row.frameDiagnostics!.every((frame) => frame.uploadBytes === null && frame.cpuPhases !== null)).toBe(true)
  if (gpuEnabled) {
    expect(resolveTimestampsAsync).toHaveBeenCalled()
    expect(row.gpu?.median).toBe(7)
  } else {
    expect(resolveTimestampsAsync).not.toHaveBeenCalled()
    expect(row.gpu).toBeNull()
    expect(row.gpuPasses).toBeNull()
    expect(result.gpuTiming.reason).toBe('GPU timestamp capture disabled for comparison')
  }
})

it('starts the settlement frame count only when the settlement is mounted', async ({ onTestFinished }) => {
  let callbacks = 0
  let now = 100
  const mounted = () => useGame.getState().mode === 'place' && callbacks > 2
  fakeContext(42, mounted)
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const capture = captureBenchmarkPhaseTimings()
  onTestFinished(() => { capture.stop(); clock.mockRestore() })
  const settle = benchFrameCounts(true).settle
  await pump(startBenchmark({ short: true }), () => {
    now += 20
    if (useGame.getState().mode === 'place' && ++callbacks === settle + 3) {
      useUi.getState().requestBenchAbort()
    }
  })
  const phase = capture.phases.find((p) => p.phase === 'settlement-standing')!
  expect(phase.firstSceneFrameAt).toBe(phase.settleStartedAt! + 60)
  expect(phase.settledAt).toBe(phase.settleStartedAt! + (settle + 2) * 20)
  expect(phase.settleFrames).toBe(settle)
})

it.each([true, false])('prices Cairo only after a shadow rebuild settles (completes: %s)', async (completes) => {
  const gl = fakeContext(42)
  let finishCompile: (() => void) | undefined
  const backend = Object.assign(gl.backend, {
    createRenderPipeline: (_object: unknown, pending: unknown[] | null) => {
      pending?.push(new Promise<void>((resolve) => { finishCompile = resolve }))
    },
  })
  const pipelines = enableAsyncPipelineCompile(backend)!
  let now = 100
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  onTestFinished(() => { finishCompile?.(); pipelines.restore(); clock.mockRestore() })

  const { settle, sample } = benchFrameCounts(true)
  let cairoFrames = 0
  await pump(startBenchmark({ short: true }), () => {
    now += 16
  }, () => {
    const progress = useUi.getState().benchProgress
    const switchingShadows = progress?.config === 'shadows-off' && progress.phase === 'settlement-standing'
    if (switchingShadows) {
      cairoFrames++
      if (cairoFrames === settle + 1) backend.createRenderPipeline({}, null)
      if (cairoFrames === settle + 20 && completes) finishCompile?.()
    } else {
      finishCompile?.()
    }
    now += pipelines.state().pending > 0 ? 500 : 2
  }, setImmediate)

  const result = report()
  const row = result.rows.find(({ config, phase }) => config === 'shadows-off' && phase === 'settlement-standing')
  if (completes) {
    expect(result.issues).toEqual([])
    expect(row).toMatchObject({ readyTimeout: false, cpu: { max: 2, n: sample - 1 } })
  } else {
    expect(row).toBeUndefined()
    expect(result.issues).toEqual([expect.objectContaining({
      config: 'shadows-off', phase: 'settlement-standing', stage: 'readiness', status: 'failed',
      reason: 'Settlement pipelines or geometry did not stabilize before the frame limit',
    })])
    expect(result.rows).toContainEqual(expect.objectContaining({
      config: 'shadow-half', phase: 'settlement-standing', readyTimeout: false,
    }))
  }
})

it.each([true, false])('uses ordinary renderer methods on both Cairo entries (WebGPU: %s)', async (webgpu) => {
  const getForRender = () => undefined
  const createNodeBuilderState = () => ({ vertexShader: '', fragmentShader: '' })
  const pipelines = { getForRender, get: () => ({}), delete: () => {} }
  const nodes = { _createNodeBuilderState: createNodeBuilderState }
  const gl = fakeContext(42)
  Object.assign(gl, { _pipelines: pipelines, _nodes: nodes })
  Object.assign(gl.backend, { isWebGPUBackend: webgpu, isWebGLBackend: !webgpu })

  const entries: [typeof getForRender, typeof createNodeBuilderState][] = []
  let wasInCairo = false
  await pump(startBenchmark({ short: true }), () => {
    if (entries.length === 2) useUi.getState().requestBenchAbort()
  }, () => {
    const inCairo = useGame.getState().placeId === 'cairo'
    if (inCairo && !wasInCairo) entries.push([pipelines.getForRender, nodes._createNodeBuilderState])
    wasInCairo = inCairo
  }, setImmediate)

  const gameplayMethods = [getForRender, createNodeBuilderState]
  expect(entries).toEqual([gameplayMethods, gameplayMethods])
})

it('runs the low route, the high warm-up and lever sweep, then the remaining presets', async () => {
  fakeContext(42)
  const originalFireShadows = useUi.getState().fireShadowsEnabled
  useUi.setState({ fireShadowsEnabled: false })
  const passes = new Map<number, { config: string | null; level: string; fireShadows: boolean }>()
  try {
    await pump(startBenchmark({ short: true }), () => {
      const { benchProgress, detailLevel, fireShadowsEnabled } = useUi.getState()
      if (benchProgress && !passes.has(benchProgress.configIndex)) {
        passes.set(benchProgress.configIndex, { config: benchProgress.config, level: detailLevel, fireShadows: fireShadowsEnabled })
      }
    })
    expect(useUi.getState().fireShadowsEnabled).toBe(false)
  } finally {
    useUi.setState({ fireShadowsEnabled: originalFireShadows })
  }
  const configs = [LOW_CONFIG_NAME, ...BENCH_CONFIGS.map(({ name }) => name), 'high-preset', 'medium-preset']
  expect([...passes.keys()]).toEqual([1, 0, ...configs.slice(1).map((_, i) => i + 2)])
  expect([...passes.values()].map(({ config }) => config)).toEqual([LOW_CONFIG_NAME, null, ...configs.slice(1)])
  expect(passes.get(0)).toEqual({ config: null, level: 'high', fireShadows: false })
  expect(passes.get(2)).toEqual({ config: 'baseline', level: 'high', fireShadows: false })
  const r = report()
  expect(r.invalidReason).toBeUndefined()
  expect(r.aborted).toBe(false)
  expect(r.rows.map(({ config, phase }) => [config, phase])).toEqual(
    configs.flatMap((config) => BENCH_PHASES.map(({ name }) => [config, name])),
  )
  expect(r.rows[BENCH_PHASES.length - 1].place).toBe('cairo')
  expect(r.rows[BENCH_PHASES.length].place).toBeNull()
  expect(r.rows.filter((row) => row.frameDiagnostics).map((row) => row.phase))
    .toEqual(BENCH_PHASES.slice(0, 3).map((phase) => phase.name))
  expect(r.rows[0].frameDiagnostics?.every((frame) => frame.gpuPasses === null)).toBe(true)
})

describe('render benchmark on a lost GPU device (point 507)', () => {
  it('a device lost mid-run ends the run INVALID with the reason and no rows', async () => {
    fakeContext(42)
    const frames = await pump(startBenchmark({ short: true }), (n) => {
      if (n === 10) recordDeviceLost({ api: 'WebGPU', reason: 'unknown', message: 'Instance dropped' })
    })
    // Stopped AT the loss, not after the sweep.
    expect(frames).toBeLessThan(20)
    const r = report()
    expect(r.aborted).toBe(true)
    expect(r.invalidReason).toContain('GPU device lost')
    expect(r.invalidReason).toContain('reason: unknown')
    expect(r.rows).toEqual([])
    expect(r.lowProfile).toBeNull()
    expect(r.summary[0]).toContain('INVALID')
    expect(r.summary.some((l) => l.includes('no rows were recorded'))).toBe(true)
    expect(useUi.getState().benchReport?.invalidReason).toBe(r.invalidReason)
  })

  it('a loss after a completed healthy measured phase still drops every row', async () => {
    fakeContext(42)
    let measuredDone = false
    await pump(startBenchmark({ short: true }), () => {
      // configIndex 2 starts only after measured config 1 wrote its rows.
      if (!measuredDone && (useUi.getState().benchProgress?.configIndex ?? 0) >= 2) {
        measuredDone = true
        recordDeviceLost({ api: 'WebGPU', reason: 'unknown', message: 'Instance dropped' })
      }
    })
    expect(measuredDone).toBe(true)
    const r = report()
    expect(r.invalidReason).toContain('GPU device lost')
    expect(r.rows).toEqual([])
  })

  it('the restore after the run keeps the live device-loss notice', async () => {
    fakeContext(42)
    await pump(startBenchmark({ short: true }), (n) => {
      if (n === 10) recordDeviceLost({ api: 'WebGPU', reason: 'unknown', message: 'Instance dropped' })
    })
    expect(report().invalidReason).toContain('GPU device lost')
    expect(useUi.getState().deviceLost).toBe(true)
    expect(useUi.getState().deviceLostDismissed).toBe(false)
  })

  it('a loss that stops the frames after rows accumulated ends INVALID, not as a plain abort', async () => {
    fakeContext(42)
    const run = startBenchmark({ short: true })
    let settled = false
    void run.then(() => (settled = true))
    // Healthy frames until the first measured config has written its rows.
    for (let n = 0; n < 9000 && (useUi.getState().benchProgress?.configIndex ?? 0) < 2; n++) {
      for (const cb of [...before]) cb()
      for (const cb of [...after]) cb()
      await new Promise((r) => setTimeout(r, 0))
    }
    expect(useUi.getState().benchProgress?.configIndex).toBe(2)
    // The snapshot restore would erase a toast set in the catch, so spy on it.
    const setToast = vi.spyOn(useGame.getState(), 'setToast')
    // The device dies and no frame callback runs again: only the watchdog ends it.
    recordDeviceLost({ api: 'WebGPU', reason: 'unknown', message: 'Instance dropped' })
    const t = performance.now()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(t + 60000)
    try {
      await run
    } finally {
      clock.mockRestore()
    }
    expect(settled).toBe(true)
    const r = report()
    expect(r.invalidReason).toContain('GPU device lost')
    expect(r.rows).toEqual([])
    expect(setToast).not.toHaveBeenCalled()
  })

  it('an Esc that races the loss still ends INVALID and drops the completed rows', async () => {
    fakeContext(42)
    const run = startBenchmark({ short: true })
    for (let n = 0; n < 9000 && (useUi.getState().benchProgress?.configIndex ?? 0) < 2; n++) {
      for (const cb of [...before]) cb()
      for (const cb of [...after]) cb()
      await new Promise((r) => setTimeout(r, 0))
    }
    expect(useUi.getState().benchProgress?.configIndex).toBe(2)
    // Esc lands first and its frame rejects with the abort; the loss is
    // recorded in the same tick, before the runner's catch classifies it.
    useUi.getState().requestBenchAbort()
    for (const cb of [...before]) cb()
    for (const cb of [...after]) cb()
    recordDeviceLost({ api: 'WebGPU', reason: 'unknown', message: 'Instance dropped' })
    await pump(run)
    const r = report()
    expect(r.invalidReason).toContain('GPU device lost')
    expect(r.rows).toEqual([])
  })

  it('a sweep with zero draw calls ends INVALID instead of reporting fps', async () => {
    fakeContext(0)
    await pump(startBenchmark({ short: true }))
    const r = report()
    expect(r.aborted).toBe(true)
    expect(r.invalidReason).toContain('0 draw calls')
    expect(r.rows).toEqual([])
    // No timing headline (here the wall-clock one) for a run that measured nothing.
    expect(r.summary.some((l) => /end to end|GPU column|CPU column|headline/i.test(l))).toBe(false)
  })

  it('judges the draw count of the last sampled frame, not one drawn after it', async () => {
    const gl = fakeContext(0)
    const run = startBenchmark({ short: true })
    let settled = false
    void run.then(() => (settled = true))
    for (let n = 0; n < 9000 && !settled; n++) {
      gl.info.render.drawCalls = 0
      for (const cb of [...before]) cb()
      for (const cb of [...after]) cb()
      // A later frame draws before the phase reads its counters.
      gl.info.render.drawCalls = 42
      await new Promise((r) => setTimeout(r, 0))
    }
    await run
    const r = report()
    expect(r.invalidReason).toContain('0 draw calls')
    expect(r.rows).toEqual([])
  })
})

describe('regular benchmark phase recovery', () => {
  let now: number
  beforeEach(() => {
    now = 100
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    vi.spyOn(performance, 'now').mockImplementation(() => now)
  })
  afterEach(() => {
    vi.mocked(performance.now).mockRestore()
    vi.useRealTimers()
  })

  it('checks the device after the watchdog fires and drops previous rows only on confirmed loss', async () => {
    const gl = fakeContext(42)
    let lose!: (info: { reason: string; message: string }) => void
    gl.backend.device = { lost: new Promise((resolve) => { lose = resolve }) }
    let stalled = false
    await pump(startBenchmark({ short: true }), async () => {
      if (stalled || useUi.getState().benchProgress?.phase !== 'desert-standing') return
      stalled = true
      now += 21000
      await vi.advanceTimersByTimeAsync(1000)
      expect(useUi.getState().benchReport).toBeNull()
      lose({ reason: 'unknown', message: 'Instance dropped after watchdog' })
    })
    const r = report()
    expect(r.rows).toEqual([])
    expect(r.invalidReason).toContain('Instance dropped after watchdog')
    expect(r.issues).toEqual([expect.objectContaining({
      status: 'aborted', config: LOW_CONFIG_NAME, phase: 'desert-standing', stage: 'settle',
      reason: expect.stringContaining('Instance dropped after watchdog'),
      lastGoodFrameMs: 0, deviceLost: expect.objectContaining({ api: 'WebGPU' }),
    })])
    expect(useUi.getState().deviceLost).toBe(true)
    expect(useUi.getState().benchProgress).toBeNull()
  })

  it('continues past a stalled phase without losing completed rows', async () => {
    fakeContext(42)
    let stalled = false
    await pump(startBenchmark({ short: true }), async () => {
      if (stalled || useUi.getState().benchProgress?.phase !== 'desert-standing') return
      stalled = true
      now += 21000
      await vi.advanceTimersByTimeAsync(1000)
    })
    const r = report()
    expect(r.aborted).toBe(false)
    expect(r.invalidReason).toBeUndefined()
    expect(r.issues).toEqual([{
      status: 'failed', config: LOW_CONFIG_NAME, phase: 'desert-standing', stage: 'settle',
      warmupPass: false, reason: 'No frame callbacks for 20 s', lastGoodFrameMs: 0, deviceLost: null,
    }])
    expect(r.rows.filter((row) => row.config === LOW_CONFIG_NAME).map((row) => row.phase))
      .toEqual(['savanna-standing', 'savanna-driving', 'settlement-standing'])
  })

  it('times out a settlement that never mounts even while frames arrive', async () => {
    fakeContext(42, () => useGame.getState().mode === 'place' && useUi.getState().detailLevel !== 'low')
    await pump(startBenchmark({ short: true }), async () => {
      if (useUi.getState().benchProgress?.config !== LOW_CONFIG_NAME ||
        useGame.getState().mode !== 'place') return
      now += 10000
      await vi.advanceTimersByTimeAsync(1000)
    })
    const r = report()
    expect(r.aborted).toBe(false)
    expect(r.issues).toEqual([expect.objectContaining({
      status: 'failed', config: LOW_CONFIG_NAME, phase: 'settlement-standing', stage: 'settle',
      reason: 'Stage exceeded 120 s', lastGoodFrameMs: 110000, deviceLost: null,
    })])
    expect(r.rows.some((row) => row.config === LOW_CONFIG_NAME && row.phase === 'settlement-standing')).toBe(false)
    expect(r.rows.some((row) => row.config === 'baseline' && row.phase === 'settlement-standing')).toBe(true)
  })

  it('restores the original world, renderer settings and frame hooks when setup fails', async () => {
    const gl = fakeContext(42)
    const random = Math.random
    const { mode, placeId, seed } = useGame.getState()
    const { detailLevel } = useUi.getState()
    const clock = getRenderContext()!.clock
    const { getDelta } = clock
    vi.spyOn(gl, 'setPixelRatio').mockImplementationOnce(() => { throw new Error('DPR change failed') })
    await startBenchmark({ short: true })
    expect(report().issues).toEqual([expect.objectContaining({
      status: 'aborted', config: LOW_CONFIG_NAME, phase: 'savanna-standing', stage: 'setup',
      reason: 'DPR change failed', deviceLost: null, lastGoodFrameMs: null,
    })])
    expect(Math.random).toBe(random)
    expect(clock.getDelta).toBe(getDelta)
    expect(gl.getPixelRatio()).toBe(1)
    expect(useGame.getState()).toMatchObject({ mode, placeId, seed })
    expect(useUi.getState()).toMatchObject({ detailLevel, benchProgress: null, benchAbort: false, deviceLost: false })
    expect(before.size).toBe(0)
    expect(after.size).toBe(0)
  })

  it.each([true, false])('after a failed run, checks the restored drawing before deciding to restart (%s)', async (draws) => {
    const gl = fakeContext(42)
    const restartDrawing = vi.fn()
    Object.assign(getRenderContext()!, { restartDrawing })
    vi.spyOn(gl, 'setPixelRatio').mockImplementationOnce(() => { throw new Error('DPR change failed') })
    const run = startBenchmark({ short: true })
    await vi.advanceTimersByTimeAsync(0)
    expect(useUi.getState().benchReport).toBeNull()
    if (draws) {
      gl.info.frame++
      for (const cb of [...after]) cb()
    } else {
      now += 21000
      await vi.advanceTimersByTimeAsync(1000)
    }
    await run
    expect(restartDrawing).toHaveBeenCalledTimes(draws ? 0 : 1)
    const restore = report().issues?.find((issue) => issue.stage === 'restore')
    if (draws) expect(restore).toBeUndefined()
    else expect(restore).toMatchObject({ status: 'failed', reason: 'No frame callbacks for 20 s', deviceLost: null })
  })

  it('reports the Low warmup limit and samples the phase anyway', async () => {
    const scene = new Scene()
    const terrain = new Group()
    terrain.name = 'travel-terrain'
    scene.add(terrain)
    fakeContext(42, undefined, scene)
    await pump(startBenchmark({ short: true }), () => {
      if (useUi.getState().benchProgress?.phase === 'desert-standing') useUi.getState().requestBenchAbort()
    })
    const r = report()
    expect(r.issues?.[0]).toMatchObject({
      status: 'warning', config: LOW_CONFIG_NAME, phase: 'savanna-standing', stage: 'warmup',
      reason: expect.stringContaining('pipeline warmup'), deviceLost: null,
    })
    expect(r.rows.map((row) => row.phase)).toEqual(['savanna-standing'])
  })
})

function diagnosisContext() {
  const scene = new Scene()
  const travel = new Group()
  const cairo = new Group()
  for (const name of [
    'travel-terrain', 'travel-dressing', 'travel-sea', 'travel-sky', 'travel-landmarks',
    'travel-natural-sites', 'travel-rivers', 'traveller-root',
  ]) {
    const group = new Group()
    group.name = name
    group.add(new Mesh(new BoxGeometry()))
    travel.add(group)
  }
  for (const tag of ['ground-disc', 'dressing', 'sky', 'buildings', 'figures']) {
    const group = new Group()
    if (tag === 'ground-disc') group.name = tag
    else group.userData.diagnosisGroup = tag
    group.add(new Mesh(new BoxGeometry()))
    cairo.add(group)
  }
  scene.add(travel)
  const unsubscribe = useGame.subscribe(({ mode }, previous) => {
    if (mode === previous.mode) return
    scene.remove(travel, cairo)
    scene.add(mode === 'place' ? cairo : travel)
  })
  onTestFinished(() => {
    unsubscribe()
    localStorage.removeItem(DIAGNOSIS_REPORT_KEY)
  })
  return fakeContext(42, undefined, scene)
}

it('runs every low diagnosis probe and keeps its checkpoint, including the Cairo rows', { timeout: 45000 }, async () => {
  const gl = diagnosisContext()
  const original = useUi.getState()
  useUi.setState({ detailLevel: 'high', subOneDprEnabled: false })
  onTestFinished(() => useUi.setState({
    detailLevel: original.detailLevel, subOneDprEnabled: original.subOneDprEnabled,
  }))
  let now = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const hook = window as Window & { __diagnosisFrame?: (position: { phase: string; probe: string; stage: string }, frame: number) => void }
  hook.__diagnosisFrame = ({ phase, probe, stage }, frame) => {
    if (phase === 'savanna-standing' && probe === DIAGNOSIS_BASELINE && stage === 'sample' && frame === 1) now += 180
  }
  onTestFinished(() => {
    clock.mockRestore()
    delete hook.__diagnosisFrame
  })
  const draws = () => {
    if (useUi.getState().benchProgress) expect(useUi.getState().detailLevel).toBe('low')
    gl.info.frame++
  }
  await pump(startBenchmark({ diagnosis: true, short: true, routes: F8_PHASES }), () => { now += 16 },
    () => renderWithDiagnosis(draws, draws, 1 / 60), setImmediate)
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.kind).toBe('preset-diagnosis')
  expect(result.status, JSON.stringify(result.abort)).toBe('completed')
  // A deliberately slow baseline interval selects and executes the detailed follow-up.
  const followUps = result.sections[0].analysis.followUps
  expect(followUps.planned).toEqual([expect.objectContaining({
    rule: 'spike-detail', route: 'savanna-standing', probe: 'low-baseline-detail', measured: true,
  })])
  type Row = BenchReport['rows'][number]
  expect(result.rows.map((row: Row) => [row.phase, row.config, row.diagnosisPass])).toEqual([
    ...BENCH_PHASES.flatMap((phase) => [...diagnosisPhasePlan(phase, 'low'), diagnosisEndBaseline('low')]
      .filter(({ visualOnly }) => !visualOnly).map((probe) => [phase.name, probe.name, probe.pass])),
    ['savanna-standing', 'low-baseline-detail', 3],
  ])
  expect(result.rows.every((row: Row) => row.frame.n === diagnosisFrameCounts(true).sample - 1)).toBe(true)
  const baselineKeys = result.rows.filter(({ config }: Row) => config.startsWith('low-baseline'))
    .map(({ phase, config, diagnosisPass }: Row) => `${phase}/${config}/${diagnosisPass}`)
  expect(result.sections[0].analysis.environment.samples
    .map(({ phase, probe, pass }: { phase: string; probe: string; pass: number }) => `${phase}/${probe}/${pass}`)).toEqual(baselineKeys)
  expect(result.rows.filter((row: BenchReport['rows'][number]) => row.config === DIAGNOSIS_BASELINE)
    .map((row: BenchReport['rows'][number]) => [row.pixelRatio, row.place]))
    .toEqual([[0.5, null], [0.5, null], [0.5, null], [0.5, 'cairo']])
  expect(result.rows.every((row: BenchReport['rows'][number]) => row.analysis?.shares.over['16.7'] !== undefined)).toBe(true)
  expect(result.rows.find((row: BenchReport['rows'][number]) => row.config === 'dpr-0.4').pixelRatio).toBe(0.4)
  // ?lowDiagnosis=report reads this snapshot; the separate report key is a
  // best-effort copy that a full local store may refuse.
  expect((await loadDiagnosis())?.report).toBe(useUi.getState().benchReport!.json)
  expect(useUi.getState()).toMatchObject({ detailLevel: 'high', subOneDprEnabled: false, benchProgress: null })
  expect(gl.getPixelRatio()).toBe(1)
})

it('runs every selected preset against its own baselines in one run', { timeout: 90000 }, async () => {
  const gl = diagnosisContext()
  const levels: string[] = []
  const hook = window as Window & { __diagnosisFrame?: (position: { preset: string }) => void }
  hook.__diagnosisFrame = ({ preset }) => {
    if (useUi.getState().detailLevel !== preset) levels.push(`${preset}≠${useUi.getState().detailLevel}`)
  }
  onTestFinished(() => { delete hook.__diagnosisFrame })
  const draws = () => { gl.info.frame++ }
  const phases = ['savanna-standing', 'settlement-standing'] as const
  await pump(startBenchmark({ diagnosis: true, short: true, presets: ['medium', 'low'], routes: phases }), undefined,
    () => renderWithDiagnosis(draws, draws, 1 / 60), setImmediate)
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.status, JSON.stringify(result.abort)).toBe('completed')
  expect(result.presets).toEqual(['low', 'medium'])
  expect(levels).toEqual([])
  type Row = BenchReport['rows'][number]
  const planned = (preset: 'low' | 'medium') => BENCH_PHASES.filter(({ name }) => phases.some((phase) => phase === name)).flatMap((phase) =>
    [...diagnosisPhasePlan(phase, preset), diagnosisEndBaseline(preset)]
      .filter(({ visualOnly }) => !visualOnly).map((probe) => [preset, phase.name, probe.name]))
  expect(result.rows.filter((row: Row) => row.diagnosisPass !== 3).map((row: Row) => [row.diagnosisPreset, row.phase, row.config]))
    .toEqual([...planned('low'), ...planned('medium')])
  expect(result.rows.filter((row: Row) => row.config === 'medium-baseline').map((row: Row) => row.pixelRatio))
    .toEqual([1, 1])
  expect(result.rows.every((row: Row) => row.budget?.cost.n === diagnosisFrameCounts(true).sample - 1)).toBe(true)
  expect(result.recovery.attempts.every((attempt: { preset: string }) => ['low', 'medium'].includes(attempt.preset))).toBe(true)
  expect(result.sections.map((section: { preset: string }) => section.preset)).toEqual(['low', 'medium'])
  expect(result.sections[1].phases.at(-1).completeness.find(({ probe }: { probe: string }) => probe === 'sunDiscGain'))
    .toMatchObject({ status: 'visual-only' })
  expect(useUi.getState()).toMatchObject({ diagnosisQuality: null, diagnosisRender: null })
  expect(result.sections[1].phases[0].completeness.every(({ status }: { status: string }) => status === 'measured')).toBe(true)
  expect(result.summary).toContain('medium preset · target ≥ 90.0 % above 100 fps, ≤ 1.0 % below 60 fps, no drop below 10 fps')
})

it.each(['escape', 'error'] as const)('records %s while preserving prior probe rows', { timeout: 45000 }, async (reason) => {
  diagnosisContext()
  let injected = false
  let throwOnDraw = false
  let now = 100
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const hook = window as Window & { __diagnosisFrame?: (position: { probe: string; stage: string }) => void }
  const target = reason === 'escape' ? FIRST_LEVER : FIRST_HIDE
  hook.__diagnosisFrame = ({ probe, stage }) => {
    if (injected || probe !== target || stage !== 'sample') return
    injected = true
    if (reason === 'escape') useUi.getState().requestBenchAbort()
    else throwOnDraw = true
  }
  onTestFinished(() => { delete hook.__diagnosisFrame; clock.mockRestore() })
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    now += 600
  }, () => {
    renderWithDiagnosis(() => {
      if (throwOnDraw) {
        throwOnDraw = false
        throw new Error('test render failure')
      }
    }, () => {}, 1 / 60)
  })
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(injected, JSON.stringify(result.abort)).toBe(true)
  expect(result.rows[0].config).toBe(DIAGNOSIS_BASELINE)
  if (reason === 'escape') {
    expect(result).toMatchObject({
      status: 'aborted', abort: { reason, phase: 'savanna-standing', probe: FIRST_LEVER, stage: 'sample' },
    })
    expect(result.rows).toHaveLength(1)
  } else {
    expect(result.status).toBe('completed')
    expect(result.recovery.attempts).toContainEqual(expect.objectContaining({
      probe: target, stage: 'sample', status: 'errored', reason: 'test render failure',
    }))
    expect(result.recovery.attempts).toContainEqual(expect.objectContaining({
      probe: target, status: 'measured', retry: true,
    }))
  }
  expect(result.gaps).toContainEqual(expect.objectContaining({
    phase: 'savanna-standing', probe: DIAGNOSIS_BASELINE, stage: 'sample', frame: 1, ms: 600,
  }))
  expect((await loadDiagnosis())?.report).toBe(useUi.getState().benchReport!.json)
  expect(useUi.getState().benchProgress).toBeNull()
})

vi.mock('./diagnosisCheckpoint', async (importOriginal) => ({
  ...await importOriginal<typeof import('./diagnosisCheckpoint')>(),
  reloadForDiagnosis: vi.fn(),
}))

it('checkpoints device loss, resumes past the probe and skips it after a second device loss', { timeout: 45000 }, async () => {
  diagnosisContext()
  let losses = 0
  const loseAt = (retry: boolean) => () => {
    const progress = useUi.getState().benchProgress
    if (progress?.phase === 'savanna-standing' && progress.config === FIRST_LEVER &&
        losses === Number(retry) && (!retry || progress.configIndex > 30)) {
      losses++
      recordDeviceLost({ api: 'WebGPU', reason: 'unknown', message: 'Instance dropped' })
    }
  }
  vi.mocked(reloadForDiagnosis).mockClear()
  await pump(startBenchmark({ diagnosis: true, short: true }), loseAt(false))
  const first = (await loadDiagnosis())!.checkpoint
  expect(first.recovery.attempts.at(-1)).toMatchObject({ probe: FIRST_LEVER, status: 'device-loss' })
  resetGpuHealth()
  await pump(startBenchmark({ diagnosis: true, resume: first }), loseAt(true))
  const second = (await loadDiagnosis())!.checkpoint
  expect(second.recovery.attempts.at(-1)).toMatchObject({ probe: FIRST_LEVER, status: 'device-loss', pass: 2 })
  resetGpuHealth()
  await pump(startBenchmark({ diagnosis: true, resume: second }))
  expect(vi.mocked(reloadForDiagnosis)).toHaveBeenCalledTimes(2)
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.status).toBe('completed')
  expect(result.recovery.attempts).toContainEqual(expect.objectContaining({
    probe: FIRST_LEVER, status: 'skipped', reason: 'Device lost twice during this probe',
  }))
})

it('pauses a hidden tab and skips a visible 120-second no-frame interval by reloading before retrying', { timeout: 45000 }, async () => {
  diagnosisContext()
  let now = 100
  let hidden = false
  let paused = false
  let stalled = false
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const hiddenProperty = vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  onTestFinished(() => { clock.mockRestore(); hiddenProperty.mockRestore() })
  const noFrames = async () => {
    now += 121_000
    await new Promise((resolve) => setTimeout(resolve, 1100))
  }
  vi.mocked(reloadForDiagnosis).mockClear()
  await pump(startBenchmark({ diagnosis: true, short: true }), async () => {
    now += 16
    const config = useUi.getState().benchProgress?.config
    if (!paused && config === 'low-baseline') {
      paused = true
      hidden = true
      document.dispatchEvent(new Event('visibilitychange'))
      await noFrames()
      hidden = false
      document.dispatchEvent(new Event('visibilitychange'))
    }
    if (!stalled && config === FIRST_LEVER) {
      stalled = true
      await noFrames()
    }
  })
  const snapshot = (await loadDiagnosis())!.checkpoint
  expect(snapshot.status).toBe('running')
  expect(snapshot.recovery.attempts.at(-1)).toMatchObject({ probe: FIRST_LEVER, status: 'stalled' })
  expect(vi.mocked(reloadForDiagnosis)).toHaveBeenCalledOnce()
  await pump(startBenchmark({ diagnosis: true, resume: snapshot }))
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.status).toBe('completed')
  expect(result.recovery.pauses).toMatchObject([{ ms: 121_000, position: { probe: 'low-baseline' } }])
  const stalls = result.recovery.attempts.filter(({ status }: { status: string }) => status === 'stalled')
  expect(stalls).toMatchObject([{ phase: 'savanna-standing', probe: FIRST_LEVER, stage: 'settle', frame: 0 }])
  expect(result.sections[0].phases[0].completeness.find(({ probe }: { probe: string }) => probe === FIRST_LEVER).status).toBe('retried')
})

it('reloads past a probe when low-baseline restoration throws, then retries it', { timeout: 45000 }, async () => {
  const gl = diagnosisContext()
  const original = gl.setPixelRatio
  let threw = false
  gl.setPixelRatio = (ratio) => {
    if (!threw && gl.getPixelRatio() === 0.45 && ratio === 0.5) {
      threw = true
      throw new Error('test DPR restore failure')
    }
    original(ratio)
  }
  vi.mocked(reloadForDiagnosis).mockClear()
  await pump(startBenchmark({ diagnosis: true, short: true }))
  const resume = (await loadDiagnosis())!.checkpoint
  expect(resume.recovery.attempts.at(-1)).toMatchObject({
    probe: 'dpr-0.45', status: 'errored', stage: 'restore', reason: 'Error: test DPR restore failure',
  })
  expect(resume.metrics.rows.some((row) => row.config === 'dpr-0.45')).toBe(false)
  expect(vi.mocked(reloadForDiagnosis)).toHaveBeenCalledOnce()
  gl.setPixelRatio = original
  await pump(startBenchmark({ diagnosis: true, resume }))
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.status).toBe('completed')
  expect(result.sections[0].phases[0].completeness.find(({ probe }: { probe: string }) => probe === 'dpr-0.45').status).toBe('retried')
})

it('records a prologue restore failure without changing the skipped probe outcome', async () => {
  const gl = diagnosisContext()
  // Capture the in-flight marker for the first job and simulate a second page death.
  const loading = startBenchmark({ diagnosis: true, short: true })
  const snapshot = structuredClone((await loadDiagnosis())!.checkpoint)
  useUi.getState().requestBenchAbort()
  await pump(loading)
  expect(snapshot.recovery.current).toMatchObject({ probe: DIAGNOSIS_BASELINE })
  snapshot.recovery.attempts.push({ ...snapshot.recovery.current!, status: 'page-died' })
  const setPixelRatio = gl.setPixelRatio
  let failed = false
  gl.setPixelRatio = (ratio) => {
    if (ratio === 0.5 && !failed) {
      failed = true
      throw new Error(`prologue rejected DPR ${ratio}`)
    }
    setPixelRatio(ratio)
  }
  vi.mocked(reloadForDiagnosis).mockClear()
  await pump(startBenchmark({ diagnosis: true, resume: snapshot }))
  expect(vi.mocked(reloadForDiagnosis)).toHaveBeenCalledOnce()
  const restarted = (await loadDiagnosis())!.checkpoint
  expect(restarted.recovery.attempts.at(-1)).toMatchObject({ probe: DIAGNOSIS_BASELINE, status: 'skipped' })
  expect(restarted.recovery.restoreFailures).toMatchObject([{ probe: DIAGNOSIS_BASELINE, reason: expect.stringContaining('prologue rejected') }])
  await pump(startBenchmark({ diagnosis: true, resume: restarted }), () => {
    if (useUi.getState().benchProgress?.config === FIRST_LEVER) useUi.getState().requestBenchAbort()
  })
  expect(report().rows).toEqual([])
})

it('waits for baseline scene geometry when only the compositor is drawing', async () => {
  const gl = diagnosisContext()
  gl.info.render.triangles = 1
  let baselineFrames = 0
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    const probe = useUi.getState().benchProgress?.config
    if (probe === DIAGNOSIS_BASELINE && ++baselineFrames === 22) {
      gl.info.render.triangles = 12_000
    }
    if (probe === FIRST_LEVER) useUi.getState().requestBenchAbort()
  })
  expect(report().rows).toMatchObject([{ config: DIAGNOSIS_BASELINE, readyTimeout: false, triangles: 12_000 }])
})

it('waits for stable geometry before sampling a standing ablation probe', async () => {
  const gl = diagnosisContext()
  gl.info.render.triangles = 12_000
  let probeFrames = 0
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    const probe = useUi.getState().benchProgress?.config
    if (probe === FIRST_LEVER) {
      // Streaming: the count keeps growing for 30 frames, then holds.
      probeFrames++
      gl.info.render.triangles = probeFrames < 30 ? 2_000 + probeFrames * 200 : 9_000
    }
    if (probe === SECOND_LEVER) useUi.getState().requestBenchAbort()
  })
  expect(report().rows).toEqual(expect.arrayContaining([
    expect.objectContaining({ config: FIRST_LEVER, readyTimeout: false, triangles: 9_000 }),
  ]))
})

it('records a failed attempt without sampling while pipeline compilation stays pending', async () => {
  const gl = diagnosisContext()
  const backend = Object.assign(gl.backend, {
    createRenderPipeline: (_object: unknown, pending: unknown[] | null) => {
      pending?.push(new Promise(() => {}))
    },
  })
  const pipelines = enableAsyncPipelineCompile(backend)
  onTestFinished(() => pipelines?.restore())
  backend.createRenderPipeline({}, null)
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    if (useUi.getState().benchProgress?.config === FIRST_LEVER) useUi.getState().requestBenchAbort()
  })
  expect(report().rows).toEqual([])
  expect(JSON.parse(useUi.getState().benchReport!.json).recovery.attempts).toContainEqual(expect.objectContaining({
    probe: DIAGNOSIS_BASELINE, stage: 'readiness', status: 'errored',
  }))
})

it('reloads past a timed-out timestamp readback without aborting diagnosis', { timeout: 45000 }, async () => {
  const gl = diagnosisContext()
  const backend = Object.assign(gl.backend, { isWebGPUBackend: true, trackTimestamp: false })
  const live = Object.assign(gl, {
    backend,
    hasFeature: () => true,
    resolveTimestampsAsync: () => new Promise<number>(() => {}),
  })
  let now = 100
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  onTestFinished(() => clock.mockRestore())
  const hook = window as Window & { __diagnosisFrame?: (position: { stage: string }, frame: number) => void }
  let readbackNext = false
  let held = false
  hook.__diagnosisFrame = ({ stage }, frame) => {
    if (stage === 'sample' && frame === diagnosisFrameCounts(true).sample - 1) readbackNext = true
  }
  onTestFinished(() => { delete hook.__diagnosisFrame })
  vi.mocked(reloadForDiagnosis).mockClear()
  await pump(startBenchmark({ diagnosis: true, short: true }), async () => {
    now += 16
    if (readbackNext && !held) {
      held = true
      now += 121_000
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
  })
  const snapshot = (await loadDiagnosis())!.checkpoint
  expect(snapshot.status).toBe('running')
  expect(snapshot.recovery.attempts.at(-1)).toMatchObject({
    probe: DIAGNOSIS_BASELINE, status: 'errored', stage: 'gpu-readback', reason: 'diagnosis: gpu-readback timed out',
  })
  expect(vi.mocked(reloadForDiagnosis)).toHaveBeenCalledOnce()
  live.resolveTimestampsAsync = async () => {
    const probe = useUi.getState().benchProgress?.config
    if (probe === 'fog-haze-off') return 3
    if (probe === 'sky-last') return 4
    return 6
  }
  // Resume the route and hand off to Esc as soon as the real measured ladder starts.
  let stackMeasured = false
  await pump(startBenchmark({ diagnosis: true, resume: snapshot }), () => {
    if (useUi.getState().benchProgress?.config === 'stack-2') {
      stackMeasured = true
      useUi.getState().requestBenchAbort()
    }
  })
  expect(stackMeasured).toBe(true)
  expect(report().rows).toContainEqual(expect.objectContaining({ config: 'stack-1', gpu: expect.objectContaining({ median: 6 }) }))
})

it('times out Cairo settling while outgoing frames keep drawing', { timeout: 45000 }, async () => {
  diagnosisContext()
  const scene = getRenderContext()!.scene
  let now = 100
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  let ground: ReturnType<typeof scene.getObjectByName>
  let slot: NonNullable<typeof ground>['parent'] = null
  let jumped = false
  const hook = window as Window & { __diagnosisFrame?: (position: { phase: string; probe: string; stage: string }) => void }
  hook.__diagnosisFrame = (position) => {
    if (ground && !ground.parent && position.phase === 'settlement-standing' && position.probe !== DIAGNOSIS_BASELINE) {
      slot?.add(ground)
      useUi.getState().requestBenchAbort()
    }
    if (position.phase !== 'settlement-standing' || position.probe !== DIAGNOSIS_BASELINE ||
        position.stage !== 'settle' || ground) return
    ground = scene.getObjectByName('ground-disc')!
    slot = ground.parent
    ground.removeFromParent()
  }
  onTestFinished(() => { delete hook.__diagnosisFrame; clock.mockRestore() })
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    now += 16
    if (ground && !jumped) {
      jumped = true
      now += 121_000
    }
  })
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.recovery.attempts).toContainEqual(expect.objectContaining({
    phase: 'settlement-standing', probe: DIAGNOSIS_BASELINE, stage: 'settle', status: 'errored', reason: 'diagnosis: settle timed out',
  }))
})

it.each([false, true])('bounds failures between probes across reloads (persistent: %s)', { timeout: 45000 }, async (persistent) => {
  diagnosisContext()
  const ladder = vi.spyOn(diagnosisResults, 'diagnosisLadder').mockImplementationOnce(() => {
    throw new Error('test ladder planning failure')
  })
  onTestFinished(() => ladder.mockRestore())
  vi.mocked(reloadForDiagnosis).mockClear()
  await pump(startBenchmark({ diagnosis: true, short: true, routes: ['savanna-standing'] }))
  const snapshot = (await loadDiagnosis())!.checkpoint
  expect(snapshot.status).toBe('running')
  expect(snapshot.recovery.finishReason).toBeUndefined()
  expect(snapshot.recovery.setupFailures).toMatchObject([{ probe: 'adaptive-ladder', reason: 'test ladder planning failure' }])
  if (persistent) ladder.mockImplementationOnce(() => { throw new Error('test ladder planning failure again') })
  await pump(startBenchmark({ diagnosis: true, resume: snapshot }))
  expect(vi.mocked(reloadForDiagnosis)).toHaveBeenCalledOnce()
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.status).toBe('completed')
  if (persistent) {
    expect(result.recovery.finishReason).toContain('could not continue after a restart')
    expect(result.rows).toHaveLength(snapshot.metrics.rows.length)
  } else {
    expect(result.recovery.finishReason).toBeUndefined()
    expect(result.abort).toBeNull()
    expect(result.rows.length).toBeGreaterThan(snapshot.metrics.rows.length)
  }
})


it('records an uncaptured GPU error against the active probe and measures its phase-end retry', { timeout: 45000 }, async () => {
  diagnosisContext()
  let injected = false
  const hook = window as Window & { __diagnosisFrame?: (position: { phase: string; probe: string; stage: string }) => void }
  hook.__diagnosisFrame = ({ phase, probe, stage }) => {
    if (injected || phase !== 'savanna-standing' || probe !== FIRST_LEVER || stage !== 'sample') return
    injected = true
    recordGpuError({ api: 'WebGPU', type: 'GPUValidationError', message: 'test uncaptured validation error' })
  }
  onTestFinished(() => { delete hook.__diagnosisFrame })
  await pump(startBenchmark({ diagnosis: true, short: true, routes: ['savanna-standing'] }))
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.status).toBe('completed')
  expect(result.sections[0].phases[0].completeness.find(({ probe }: { probe: string }) => probe === FIRST_LEVER)).toMatchObject({
    status: 'retried',
    attempts: [
      { status: 'errored', stage: 'sample', reason: 'test uncaptured validation error' },
      { status: 'measured', retry: true },
    ],
  })
})

it('resumes a page-death marker with measured progress and the elapsed estimate', async () => {
  diagnosisContext()
  let now = 100
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  onTestFinished(() => clock.mockRestore())
  let snapshot: NonNullable<Awaited<ReturnType<typeof loadDiagnosis>>>['checkpoint'] | undefined
  await pump(startBenchmark({ diagnosis: true, short: true }), async () => {
    now += 30
    if (useUi.getState().benchProgress?.config !== FIRST_LEVER) return
    snapshot = structuredClone((await loadDiagnosis())!.checkpoint)
    useUi.getState().requestBenchAbort()
  })
  expect(snapshot?.recovery.current).toMatchObject({ probe: FIRST_LEVER, stage: 'settle' })
  expect(snapshot?.metrics.rows.map(({ config }) => config)).toEqual([DIAGNOSIS_BASELINE])
  const prior = diagnosisProgress(true, snapshot!.recovery, snapshot!.recovery.activeMs!)
  expect(prior.framesDone).toBe(6)
  expect(prior.remainingMs).toBeGreaterThan(0)
  expect(prior.remainingMs).not.toBe(prior.configCount * 1000)
  let checked = false
  await pump(startBenchmark({ diagnosis: true, resume: snapshot }), () => {
    const progress = useUi.getState().benchProgress
    if (!checked && progress?.config === FIRST_LEVER) {
      checked = true
      expect(progress).toMatchObject({ framesDone: prior.framesDone, remainingMs: prior.remainingMs })
    }
    if (progress?.config === SECOND_LEVER) useUi.getState().requestBenchAbort()
  })
  expect(checked).toBe(true)
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.rows.map(({ config }: { config: string }) => config)).toEqual([DIAGNOSIS_BASELINE, FIRST_LEVER])
  expect(result.sections[0].phases[0].completeness.find(({ probe }: { probe: string }) => probe === FIRST_LEVER)).toMatchObject({
    status: 'retried',
    attempts: [{ status: 'page-died', stage: 'settle' }, { status: 'measured' }],
  })
})

it('invalidates a trigger route whose trigger never appears and keeps its cold costs apart', { timeout: 30000 }, async () => {
  const gl = diagnosisContext()
  const draws = () => { gl.info.frame++ }
  await pump(startBenchmark({ diagnosis: true, short: true, routes: ['dense-herd'] }), undefined,
    () => renderWithDiagnosis(draws, draws, 1 / 60))
  const result = JSON.parse(useUi.getState().benchReport!.json)
  expect(result.recovery.routes).toEqual(['dense-herd'])
  const { analysis } = result.sections[0]
  expect(analysis.invalidRows).toContainEqual(expect.objectContaining({
    phase: 'dense-herd', probe: DIAGNOSIS_BASELINE, valid: false, reason: 'trigger-missed', detail: 'travel-herd-batches not drawn',
  }))
  expect(result.rows.filter((row: BenchReport['rows'][number]) => row.phase === 'dense-herd')).toEqual([])
  expect(analysis.coldCosts.length).toBeGreaterThan(0)
  expect(analysis.coldCosts[0]).toMatchObject({ phase: 'dense-herd', firstUse: true })
  expect(analysis.followUps.planned.some(({ rule }: { rule: string }) => rule === 'invalid-rerun')).toBe(true)
})

it('prices the same interval-start frames for budget and attribution', async () => {
  const pool: BenchTimestampPool = { timestamps: new Map(), frames: [] }
  const gl = diagnosisContext()
  Object.assign(gl, {
    inspector: { beginRender: (_uid: string, _scene: unknown, _camera: unknown, _target: object) => {} },
    hasFeature: () => true,
    resolveTimestampsAsync: async () => 1,
  })
  const live = gl as typeof gl & {
    inspector: { beginRender(uid: string, scene: unknown, camera: unknown, target: object): void }
  }
  const backend = Object.assign(gl.backend, {
    isWebGPUBackend: true, trackTimestamp: false, timestampQueryPool: { render: pool },
    getTimestampUID: (uid: string) => uid, finishRender: (_uid: string) => {},
  })
  const hook = window as Window & { __diagnosisFrame?: (position: { probe: string; stage: string }, frame: number) => void }
  let gpuMs = 1
  hook.__diagnosisFrame = ({ probe, stage }, frame) => {
    if (probe !== DIAGNOSIS_BASELINE) useUi.getState().requestBenchAbort()
    gpuMs = stage === 'sample' ? [10, 20, 30, 90][frame] : 1
  }
  onTestFinished(() => { delete hook.__diagnosisFrame })
  let now = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  onTestFinished(() => clock.mockRestore())
  await pump(startBenchmark({ diagnosis: true, short: true, routes: ['savanna-standing'] }),
    () => { now += 100 }, (n) => {
      gl.info.frame = n
      const uid = `r:1:1:f${n}`
      live.inspector.beginRender(uid, null, null, { name: 'scene' })
      backend.finishRender(uid)
      pool.frames = [n]
      pool.timestamps!.set(uid, gpuMs)
    })

  const [row] = report().rows
  expect(row.budget).toMatchObject({ basis: 'cpu-gpu', gpuPaired: 3, cost: { n: 3, median: 20, max: 30 } })
  expect(row.analysis?.attribution.meanMs.gpu).toBe(20)
})

it('accounts for diagnosis bookkeeping after the render in measured overhead', async () => {
  const gl = diagnosisContext()
  let now = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  const hook = window as Window & { __diagnosisFrame?: (position: { probe: string; stage: string }) => void }
  let sampling = false
  hook.__diagnosisFrame = ({ probe, stage }) => {
    if (probe !== DIAGNOSIS_BASELINE) useUi.getState().requestBenchAbort()
    sampling = stage === 'sample'
  }
  const render = gl.info.render
  Object.defineProperty(gl.info, 'render', { get() {
    if (sampling) now += 3
    return render
  } })
  onTestFinished(() => {
    clock.mockRestore()
    delete hook.__diagnosisFrame
  })
  await pump(startBenchmark({ diagnosis: true, short: true, routes: ['savanna-standing'] }),
    () => { now += 16 }, () => { gl.info.frame++ })
  const [row] = report().rows
  const overhead = row.analysis?.attribution.overheadMedianMs ?? 0
  expect(overhead).toBeGreaterThanOrEqual(6)
  expect(row.cpu.median).toBeGreaterThanOrEqual(overhead)
})

it.each(['a second Esc', 'a held Esc'])('restarts the canvas when %s falls into the redraw check of an aborted diagnosis', async (press) => {
  diagnosisContext()
  const restartDrawing = vi.fn()
  Object.assign(getRenderContext()!, { restartDrawing })
  let now = 100
  let again = false
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    if (useUi.getState().benchReport) {
      if (!again || press === 'a held Esc') useUi.getState().requestBenchAbort()
      again = true
      now += 1000
    } else if (useUi.getState().benchProgress?.config === FIRST_LEVER) useUi.getState().requestBenchAbort()
  })
  expect(again).toBe(true)
  expect(useUi.getState().benchAbort).toBe(false)
  expect(restartDrawing).toHaveBeenCalledOnce()
})

it('keeps a drawing canvas while Esc is held through the redraw check of an aborted diagnosis', async () => {
  const gl = diagnosisContext()
  const restartDrawing = vi.fn()
  Object.assign(getRenderContext()!, { restartDrawing })
  let now = 100
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    const ended = useUi.getState().benchReport !== null
    if (ended) now += 1000
    if (ended || useUi.getState().benchProgress?.config === FIRST_LEVER) useUi.getState().requestBenchAbort()
  }, () => { gl.info.frame++ })
  expect(useUi.getState().benchReport).toMatchObject({ aborted: true })
  expect(restartDrawing).not.toHaveBeenCalled()
})

it('restarts the canvas when restoring the pixel ratio after an aborted diagnosis fails', async () => {
  const gl = diagnosisContext()
  const restartDrawing = vi.fn()
  Object.assign(getRenderContext()!, { restartDrawing })
  let failed = false
  await pump(startBenchmark({ diagnosis: true, short: true }).catch(() => { failed = true }), () => {
    if (useUi.getState().benchProgress?.config !== FIRST_LEVER || useUi.getState().benchAbort) return
    gl.setPixelRatio = () => { throw new Error('DPR change failed') }
    useUi.getState().requestBenchAbort()
  }, () => { gl.info.frame++ })
  expect(failed).toBe(true)
  expect(restartDrawing).toHaveBeenCalledOnce()
  expect(useUi.getState().benchReport).toMatchObject({ diagnosis: true, aborted: true })
  expect((await loadDiagnosis())?.checkpoint.status).toBe('aborted')
})

it.each([true, false])('after an aborted diagnosis, restarts the canvas only when no frame is drawn (%s)', async (draws) => {
  const gl = diagnosisContext()
  const restartDrawing = vi.fn()
  Object.assign(getRenderContext()!, { restartDrawing })
  let now = 100
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  await pump(startBenchmark({ diagnosis: true, short: true }), () => {
    if (useUi.getState().benchReport) {
      // The restored game: either its next frame draws, or nothing does until the stall limit.
      if (draws) gl.info.frame++
      else now += 1000
    } else if (useUi.getState().benchProgress?.config === FIRST_LEVER) useUi.getState().requestBenchAbort()
  })
  expect(useUi.getState().benchReport).toMatchObject({ diagnosis: true, aborted: true })
  expect(restartDrawing).toHaveBeenCalledTimes(draws ? 0 : 1)
})
