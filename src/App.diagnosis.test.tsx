import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WebGPURenderer } from 'three/webgpu'
import App from './App'
import { setRenderContext, type RenderContext } from './render/renderContext'
import { useUi } from './state/ui'
import { DIAGNOSIS_CHECKPOINT_VERSION, persistDiagnosis, reloadForDiagnosis, type DiagnosisCheckpoint } from './systems/diagnosisCheckpoint'
import { startBenchmark } from './systems/benchmarkRun'
import { newDiagnosisRecovery } from './systems/diagnosisRecovery'
import { DEVICE_RETRY_MS, diagnosisDeviceDelay } from './systems/diagnosisStartup'
import { freshGame, withWorld } from './test/store'

const { init, constructors } = vi.hoisted(() => ({ init: vi.fn(), constructors: vi.fn() }))

// Let App own the real Canvas key and renderer factory. The DOM canvas shim
// publishes the same handle the R3F bridge would once initialization succeeds.
vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...await importOriginal<typeof import('@react-three/fiber')>(),
  extend: vi.fn(),
  Canvas: ({ gl }: { gl: () => Promise<WebGPURenderer> }) => {
    useEffect(() => {
      let live = true
      void gl().then((renderer) => {
        if (live) setRenderContext({ gl: renderer } as RenderContext)
      })
      return () => { live = false; setRenderContext(null) }
    }, [gl])
    return <canvas aria-label="game scene" />
  },
}))
vi.mock('three/webgpu', async (importOriginal) => ({
  ...await importOriginal<typeof import('three/webgpu')>(),
  WebGPURenderer: class {
    backend = { isWebGPUBackend: true }
    shadowMap = {}
    _getFallback: unknown = () => {}
    constructor(options: { forceWebGL: boolean }) { constructors(options) }
    init() { return init(this._getFallback) }
    dispose() {}
  },
}))
vi.mock('./render/renderSupport', () => ({ renderSupportNow: () => true }))
vi.mock('./render/Effects', () => ({ Effects: () => null }))
vi.mock('./scenes/SceneSwitch', () => ({ SceneSwitch: () => null }))
vi.mock('./ui/AmbienceController', () => ({ AmbienceController: () => null }))
vi.mock('./journal/speech', async (importOriginal) => ({
  ...await importOriginal<typeof import('./journal/speech')>(),
  speechAvailable: () => false,
}))
vi.mock('./systems/benchmarkRun', () => ({ startBenchmark: vi.fn(async () => {}) }))

withWorld()

function runningCheckpoint(): DiagnosisCheckpoint {
  return {
    version: DIAGNOSIS_CHECKPOINT_VERSION, savedAt: Date.now(), status: 'running', recovery: newDiagnosisRecovery(),
    metrics: {
      app: 'HOA', short: true, seed: 1, day: 1, dt: 1 / 60, frames: { settle: 2, sample: 4 },
      env: { backend: 'webgpu', adapter: '', startedAt: '2026-12-09', build: '', commit: '', userAgent: '',
        viewport: { width: 800, height: 600 }, devicePixelRatio: 1 },
      durationMs: 100, gpuTiming: { available: false, reason: 'No timestamps sampled yet' }, rows: [],
    },
  }
}

async function holdCheckpointInMemory(checkpoint: DiagnosisCheckpoint) {
  expect(await persistDiagnosis(checkpoint, undefined,
    () => { throw new Error('localStorage denied') },
    async () => { throw new Error('IndexedDB denied') })).toBe(false)
}

afterEach(async () => {
  await persistDiagnosis({ ...runningCheckpoint(), status: 'completed' })
  localStorage.clear()
  setRenderContext(null)
  useUi.setState({ benchProgress: null, benchReport: null, benchAbort: false })
  vi.useRealTimers()
  vi.resetAllMocks()
})

it('remounts the App canvas and resumes in the real HUD when both checkpoint stores fail', async () => {
  freshGame()
  vi.useFakeTimers()
  init.mockResolvedValue(undefined)
  const { unmount } = render(<App />)
  await act(async () => {})
  const firstCanvas = screen.getByLabelText('game scene')
  const checkpoint = runningCheckpoint()
  await holdCheckpointInMemory(checkpoint)
  await act(async () => { reloadForDiagnosis(false) })
  expect(screen.getByLabelText('game scene')).not.toBe(firstCanvas)
  await act(async () => { await vi.advanceTimersByTimeAsync(250) })
  expect(startBenchmark).toHaveBeenCalledExactlyOnceWith({ diagnosis: true, resume: checkpoint })
  expect(init.mock.calls).toEqual([[expect.any(Function)], [null]])
  unmount()
})

it('unmounts the failed WebGPU canvas and lets HUD backoff remount and resume it', async () => {
  freshGame()
  vi.useFakeTimers()
  const resume = runningCheckpoint()
  await holdCheckpointInMemory(resume)
  // Arm the startup cache with a document-local running checkpoint.
  reloadForDiagnosis(false)
  const failWrite = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
  vi.stubGlobal('indexedDB', { open: () => { throw new Error('IndexedDB denied') } })
  init.mockRejectedValueOnce(new Error('No WebGPU device')).mockResolvedValue(undefined)
  try {
    const { unmount } = render(<App />)
    await act(async () => {})
    expect(screen.queryByLabelText('game scene')).toBeNull()
    expect(useUi.getState().benchProgress?.diagnosis).toBe(true)
    expect(startBenchmark).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(diagnosisDeviceDelay(0) - 1) })
    expect(constructors).toHaveBeenCalledOnce()
    await act(async () => { await vi.advanceTimersByTimeAsync(251) })
    expect(screen.getByLabelText('game scene')).toBeInTheDocument()
    expect(constructors.mock.calls).toEqual([[expect.objectContaining({ forceWebGL: false })], [expect.objectContaining({ forceWebGL: false })]])
    expect(init.mock.calls).toEqual([[null], [null]])
    expect(startBenchmark).toHaveBeenCalledExactlyOnceWith({
      diagnosis: true, resume: expect.objectContaining({ deviceRetry: expect.objectContaining({ attempts: 1, waitedMs: 2000 }) }),
    })
    unmount()
  } finally {
    failWrite.mockRestore()
    vi.unstubAllGlobals()
  }
})

it.each(['Esc', 'the ten-minute limit'])('draws the game on any backend after %s ends a run waiting for WebGPU', async (end) => {
  freshGame()
  vi.useFakeTimers()
  const resume = runningCheckpoint()
  if (end !== 'Esc') resume.deviceRetry = { startedAt: Date.now(), attempts: 9, waitedMs: DEVICE_RETRY_MS }
  await persistDiagnosis(resume)
  // The startup snapshot of this document names the running checkpoint.
  reloadForDiagnosis(false)
  // This start has no WebGPU: only a renderer that may fall back comes up.
  init.mockImplementation(async (fallback: unknown) => { if (fallback === null) throw new Error('No WebGPU device') })
  const { unmount } = render(<App />)
  if (end === 'Esc') {
    await act(async () => {})
    expect(screen.queryByLabelText('game scene')).toBeNull()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })) })
  }
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(screen.getByLabelText('game scene')).toBeInTheDocument()
  expect(init.mock.calls).toEqual([[null], [expect.any(Function)]])
  expect(constructors).toHaveBeenLastCalledWith(expect.objectContaining({ forceWebGL: false }))
  expect(useUi.getState()).toMatchObject({ benchProgress: null, benchAbort: false, benchReport: { diagnosis: true, aborted: end === 'Esc' } })
  expect(startBenchmark).not.toHaveBeenCalled()
  unmount()
})

it('keeps the restarted canvas when the replaced one loses its device late', async () => {
  freshGame()
  vi.useFakeTimers()
  await persistDiagnosis(runningCheckpoint())
  reloadForDiagnosis(false)
  let failFirst = (_: Error) => {}
  init.mockImplementationOnce(() => new Promise((_, reject) => { failFirst = reject })).mockResolvedValue(undefined)
  const { unmount } = render(<App />)
  await act(async () => {})
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })) })
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  await act(async () => { failFirst(new Error('No WebGPU device')) })
  expect(init).toHaveBeenCalledTimes(2)
  expect(screen.getByLabelText('game scene')).toBeInTheDocument()
  unmount()
})

it('leaves the restarted canvas in charge when the replaced one gets its device late', async () => {
  freshGame()
  vi.useFakeTimers()
  await persistDiagnosis(runningCheckpoint())
  reloadForDiagnosis(false)
  let finishFirst = () => {}
  init.mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve })).mockResolvedValue(undefined)
  const { unmount } = render(<App />)
  await act(async () => {})
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })) })
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  const live = (window as unknown as { __renderer: unknown }).__renderer
  expect(live).toBeDefined()
  await act(async () => { finishFirst() })
  expect(init).toHaveBeenCalledTimes(2)
  expect((window as unknown as { __renderer: unknown }).__renderer).toBe(live)
  unmount()
})
