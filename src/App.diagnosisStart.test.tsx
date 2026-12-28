import { useEffect } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DiagnosisCheckpoint } from './systems/diagnosisCheckpoint'

const { constructors, startBenchmark } = vi.hoisted(() => ({ constructors: vi.fn(), startBenchmark: vi.fn(async () => {}) }))

vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...await importOriginal<typeof import('@react-three/fiber')>(),
  extend: vi.fn(),
  Canvas: ({ gl }: { gl: () => Promise<unknown> }) => {
    useEffect(() => {
      let live = true
      void Promise.all([gl(), import('./render/renderContext')]).then(([renderer, context]) => {
        if (live) context.setRenderContext({ gl: renderer } as never)
      })
      return () => { live = false }
    }, [gl])
    return <canvas aria-label="game scene" />
  },
}))
vi.mock('three/webgpu', async (importOriginal) => ({
  ...await importOriginal<typeof import('three/webgpu')>(),
  WebGPURenderer: class {
    backend: { isWebGPUBackend: boolean }
    shadowMap = {}
    constructor(options: { forceWebGL: boolean }) {
      constructors(options.forceWebGL)
      this.backend = { isWebGPUBackend: !options.forceWebGL }
    }
    async init() {}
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
vi.mock('./systems/benchmarkRun', () => ({ startBenchmark }))

let leave = () => {}

/** A page load: every module is evaluated anew, only the browser stores stay. */
async function loadPage() {
  leave()
  vi.resetModules()
  const { act, fireEvent, render, screen } = await import('@testing-library/react')
  await (await import('./test/geodata')).setupGeodata()
  const { default: App } = await import('./App')
  const checkpoints = await import('./systems/diagnosisCheckpoint')
  const { useUi } = await import('./state/ui')
  // Not freshGame: it clears the store that holds the interrupted run.
  const { useGame } = await import('./state/store')
  useGame.getState().newGame()
  const view = render(<App />)
  leave = () => { view.unmount(); leave = () => {} }
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)) })
  return {
    checkpoints, useUi,
    notice: () => screen.queryByText('An earlier preset diagnosis was interrupted.'),
    click: async (name: string) => {
      fireEvent.click(screen.getByRole('button', { name }))
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)) })
    },
  }
}

async function storeRunningCheckpoint(backend: 'webgpu' | 'webgl2'): Promise<DiagnosisCheckpoint> {
  const { DIAGNOSIS_CHECKPOINT_VERSION, persistDiagnosis } = await import('./systems/diagnosisCheckpoint')
  const { newDiagnosisRecovery } = await import('./systems/diagnosisRecovery')
  const checkpoint: DiagnosisCheckpoint = {
    version: DIAGNOSIS_CHECKPOINT_VERSION, savedAt: Date.now(), status: 'running', recovery: newDiagnosisRecovery(),
    metrics: {
      app: 'HOA', short: true, seed: 1, day: 1, dt: 1 / 60, frames: { settle: 2, sample: 4 },
      env: { backend, adapter: '', startedAt: '2026-12-09', build: '', commit: '', userAgent: '',
        viewport: { width: 800, height: 600 }, devicePixelRatio: 1 },
      durationMs: 100, gpuTiming: { available: false, reason: 'No timestamps sampled yet' }, rows: [],
    },
  }
  expect(await persistDiagnosis(checkpoint)).toBe(true)
  return checkpoint
}

beforeEach(() => { vi.resetModules() })
afterEach(() => {
  leave()
  localStorage.clear()
  sessionStorage.clear()
  vi.clearAllMocks()
})

it('resumes without asking after the diagnosis reloaded the page itself, and only that once', async () => {
  const checkpoint = await storeRunningCheckpoint('webgl2')
  const { reloadForDiagnosis } = await import('./systems/diagnosisCheckpoint')
  // jsdom reports the navigation it does not implement instead of reloading.
  const navigation = vi.spyOn(console, 'error').mockImplementation(() => {})
  reloadForDiagnosis()
  expect(navigation.mock.calls.flat().map(String).join()).toMatch(/navigation/i)
  navigation.mockRestore()

  const page = await loadPage()
  expect(startBenchmark).toHaveBeenCalledExactlyOnceWith({ diagnosis: true, resume: checkpoint })
  expect(constructors.mock.calls).toEqual([[true]])
  expect(page.notice()).toBeNull()

  const next = await loadPage()
  expect(startBenchmark).toHaveBeenCalledOnce()
  expect(next.notice()).toBeInTheDocument()
})

it('starts the game normally on an ordinary start and only reports the interrupted run', async () => {
  await storeRunningCheckpoint('webgl2')
  const page = await loadPage()
  expect(startBenchmark).not.toHaveBeenCalled()
  expect(page.useUi.getState().benchProgress).toBeNull()
  // The interrupted run's backend does not decide this start's renderer.
  expect(constructors.mock.calls).toEqual([[false]])
  expect(page.notice()).toBeInTheDocument()
})

it.each([
  { backend: 'webgpu' as const, renderers: [[false]] },
  { backend: 'webgl2' as const, renderers: [[false], [true]] },
])('Resume continues a $backend run on its own backend', async ({ backend, renderers }) => {
  const checkpoint = await storeRunningCheckpoint(backend)
  const page = await loadPage()
  await page.click('Resume')
  expect(startBenchmark).toHaveBeenCalledExactlyOnceWith({ diagnosis: true, resume: checkpoint })
  expect(constructors.mock.calls).toEqual(renderers)
  expect(page.notice()).toBeNull()
})

it('Discard ends the run for good, so a second start shows no notice', async () => {
  await storeRunningCheckpoint('webgpu')
  const page = await loadPage()
  await page.click('Discard')
  expect(page.notice()).toBeNull()
  expect((await page.checkpoints.loadDiagnosis())?.checkpoint.status).toBe('aborted')

  const next = await loadPage()
  expect(next.notice()).toBeNull()
  expect(startBenchmark).not.toHaveBeenCalled()
})

it('ignores a reload intent on a navigation and an expired one on a reload', async () => {
  await storeRunningCheckpoint('webgpu')
  const { DIAGNOSIS_RELOAD_KEY } = await import('./systems/diagnosisCheckpoint')
  const entries = vi.spyOn(performance, 'getEntriesByType')
    .mockReturnValue([{ type: 'navigate' }] as unknown as PerformanceEntryList)
  sessionStorage.setItem(DIAGNOSIS_RELOAD_KEY, `${Date.now()}|2026-12-09`)
  const reopened = await loadPage()
  expect(reopened.notice()).toBeInTheDocument()
  expect(sessionStorage.getItem(DIAGNOSIS_RELOAD_KEY)).toBeNull()

  entries.mockReturnValue([{ type: 'reload' }] as unknown as PerformanceEntryList)
  sessionStorage.setItem(DIAGNOSIS_RELOAD_KEY, `${Date.now() - 3_600_000}|2026-12-09`)
  const reloadedLater = await loadPage()
  entries.mockRestore()
  expect(reloadedLater.notice()).toBeInTheDocument()
  expect(startBenchmark).not.toHaveBeenCalled()
})

it('does not resume a run that was discarded or replaced while the page reloaded', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const { DIAGNOSIS_RELOAD_KEY, discardDiagnosis, persistDiagnosis } = await import('./systems/diagnosisCheckpoint')
  sessionStorage.setItem(DIAGNOSIS_RELOAD_KEY, `${Date.now()}|2026-12-08`)
  const replaced = await loadPage()
  expect(startBenchmark).not.toHaveBeenCalled()
  // The run that took its place is still reported.
  expect(replaced.notice()).toBeInTheDocument()

  await discardDiagnosis(checkpoint)
  await persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 1000 })
  sessionStorage.setItem(DIAGNOSIS_RELOAD_KEY, `${Date.now()}|2026-12-09`)
  await loadPage()
  expect(startBenchmark).not.toHaveBeenCalled()
})

it('does not offer a discarded run again when another tab still saves it', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const otherTab = await import('./systems/diagnosisCheckpoint')
  const page = await loadPage()
  await page.click('Discard')
  await otherTab.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 1000 })
  expect((await loadPage()).notice()).toBeNull()

  // A different run is reported again.
  const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
  await otherTab.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 2000, metrics: { ...checkpoint.metrics, env } })
  const next = await loadPage()
  expect(next.notice()).toBeInTheDocument()

  // Discarding it too does not bring the first one back.
  await next.click('Discard')
  await otherTab.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 3000 })
  expect((await loadPage()).notice()).toBeNull()
})

it.each(['Discard', 'Resume'])('%s leaves a run alone that replaced the one shown, and offers that one', async (name) => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const otherTab = await import('./systems/diagnosisCheckpoint')
  const page = await loadPage()
  const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
  await otherTab.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 1000, metrics: { ...checkpoint.metrics, env } })
  await page.click(name)
  expect(page.notice()).toBeInTheDocument()
  expect(startBenchmark).not.toHaveBeenCalled()
  const stored = (await page.checkpoints.loadDiagnosis())?.checkpoint
  expect(stored).toMatchObject({ status: 'running', metrics: { env: { startedAt: '2026-12-10' } } })

  // The next click acts on the replacement.
  await page.click('Resume')
  expect(startBenchmark).toHaveBeenCalledExactlyOnceWith({ diagnosis: true, resume: stored })
})

it.each(['webgpu', 'webgl2'] as const)('offers a %s run again when Resume could not start it', async (backend) => {
  const checkpoint = await storeRunningCheckpoint(backend)
  const page = await loadPage()
  startBenchmark.mockRejectedValueOnce(new Error('chunk failed to load'))
  await page.click('Resume')
  expect(startBenchmark).toHaveBeenCalledOnce()
  expect(page.notice()).toBeInTheDocument()

  await page.click('Resume')
  expect(startBenchmark).toHaveBeenCalledTimes(2)
  expect(startBenchmark).toHaveBeenLastCalledWith({ diagnosis: true, resume: checkpoint })
})

it('drops the reload intent when the browser cancelled the reload', async () => {
  await storeRunningCheckpoint('webgpu')
  const { DIAGNOSIS_RELOAD_KEY, RELOAD_CANCELLED_MS, reloadForDiagnosis } = await import('./systems/diagnosisCheckpoint')
  const navigation = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers({ toFake: ['setTimeout'] })
  try {
    reloadForDiagnosis()
    expect(sessionStorage.getItem(DIAGNOSIS_RELOAD_KEY)).not.toBeNull()
    vi.advanceTimersByTime(RELOAD_CANCELLED_MS)
  } finally {
    vi.useRealTimers()
    navigation.mockRestore()
  }
  expect(sessionStorage.getItem(DIAGNOSIS_RELOAD_KEY)).toBeNull()
  expect((await loadPage()).notice()).toBeInTheDocument()
  expect(startBenchmark).not.toHaveBeenCalled()
})

it.each(['running', 'aborted', 'completed'] as const)('a tab saving a discarded run as %s does not overwrite the run that replaced it', async (status) => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const otherTab = await import('./systems/diagnosisCheckpoint')
  const page = await loadPage()
  await page.click('Discard')
  const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
  await page.checkpoints.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 1000, metrics: { ...checkpoint.metrics, env } })
  expect(await otherTab.persistDiagnosis({ ...checkpoint, status, savedAt: Date.now() + 2000 }, status === 'running' ? undefined : '{}')).toBe(true)
  // The measuring tab finds the replacement too, and keeps its own final report.
  if (status !== 'running') expect((await otherTab.loadDiagnosis())?.report).toBe('{}')
  expect((await otherTab.interruptedDiagnosis())?.metrics.env.startedAt).toBe('2026-12-10')

  const next = await loadPage()
  expect(next.notice()).toBeInTheDocument()
  expect((await next.checkpoints.loadDiagnosis())?.checkpoint.metrics.env.startedAt).toBe('2026-12-10')
})

it('a run discarded while its final save was still pending does not hide the run that replaced it', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const otherTab = await import('./systems/diagnosisCheckpoint')
  const page = await loadPage()
  let finishWrite = () => {}
  const full = { setItem: (key: string, value: string) => {
    if (value.length > 100) throw new Error('QuotaExceededError')
    localStorage.setItem(key, value)
  } }
  const pending = otherTab.persistDiagnosis({ ...checkpoint, status: 'aborted' }, undefined, () => full,
    () => new Promise((resolve) => { finishWrite = () => resolve(undefined) }))
  await page.click('Discard')
  const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
  await page.checkpoints.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 1000, metrics: { ...checkpoint.metrics, env } })
  finishWrite()
  expect(await pending).toBe(true)
  expect((await loadPage()).notice()).toBeInTheDocument()
})

it.each([
  ['running', 'a newer run'], ['aborted', 'a newer run'], ['running', 'the discard of the same run'],
] as const)('a save (%s) still waiting for IndexedDB does not overwrite %s', async (status, successor) => {
  const newer = successor === 'a newer run'
  const stored = new Map<string, unknown>()
  const opened: (() => void)[] = []
  let hold = true
  const objectStore = () => ({
    get: (key: string) => {
      const request = { result: stored.get(key), onsuccess: null as (() => void) | null }
      queueMicrotask(() => request.onsuccess?.())
      return request
    },
    put: (value: unknown, key: string) => { stored.set(key, value) },
  })
  const db = { close: () => {}, transaction: () => {
    const tx = { objectStore, oncomplete: null as (() => void) | null }
    setTimeout(() => tx.oncomplete?.())
    return tx
  } }
  vi.stubGlobal('indexedDB', { open: () => {
    const request = { result: db, onsuccess: null as (() => void) | null }
    if (hold) opened.push(() => request.onsuccess?.())
    else queueMicrotask(() => request.onsuccess?.())
    return request
  } })
  try {
    const checkpoint = await storeRunningCheckpoint('webgpu')
    const measuring = await import('./systems/diagnosisCheckpoint')
    vi.resetModules()
    const other = await import('./systems/diagnosisCheckpoint')
    const full = () => ({ setItem: () => { throw new Error('QuotaExceededError') } })
    const pending = measuring.persistDiagnosis({ ...checkpoint, status, savedAt: Date.now() + 2000 }, undefined, full)
    await vi.waitFor(() => expect(opened).toHaveLength(1))
    hold = false
    // No discard record: the full store refused it, or the discard itself is the waiting save.
    const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
    const replacement = { ...checkpoint, savedAt: Date.now() + 1000, metrics: { ...checkpoint.metrics, env } }
    if (newer) await other.persistDiagnosis(replacement, undefined, full)
    else {
      const refused = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })
      expect(await other.discardDiagnosis(checkpoint)).toBe(true)
      refused.mockRestore()
    }
    const held = structuredClone([...stored.values()])
    expect(held).toMatchObject([{ checkpoint: newer ? replacement : { status: 'aborted' } }])
    const mark = `hoa-diagnosis-state=${newer ? 'i' : 'f'}`
    expect(document.cookie).toContain(mark)
    opened[0]()
    expect(await pending).toBe(true)
    expect([...stored.values()]).toEqual(held)
    expect(document.cookie).toContain(mark)
    localStorage.clear()
    if (!newer) {
      // The measuring tab knows of the discard: it neither restarts the run
      // from its own memory nor saves it again once the store has room.
      measuring.remountForDiagnosis()
      expect(await measuring.diagnosisAtStartup()).toBeUndefined()
      expect(await measuring.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 3000 })).toBe(true)
      expect(localStorage).toHaveLength(0)
    }
    // A fresh page holds no run of its own and depends on the shared marker.
    vi.resetModules()
    expect((await import('./systems/diagnosisCheckpoint')).diagnosisMayResume()).toBe(newer)
  } finally {
    document.cookie = 'hoa-diagnosis-state=; Path=/; Max-Age=0'
    document.cookie = 'hoa-diagnosis-discarded=; Path=/; Max-Age=0'
    vi.unstubAllGlobals()
  }
})

it('a tab still measuring cannot bring back a run whose discard found the local store full', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const measuring = await import('./systems/diagnosisCheckpoint')
  vi.resetModules()
  const other = await import('./systems/diagnosisCheckpoint')
  const setItem = Storage.prototype.setItem
  // Room for the ended run, none for the record of the discard.
  const nearlyFull = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key.endsWith(':discarded')) throw new Error('QuotaExceededError')
    setItem.call(this, key, value)
  })
  try {
    expect(await other.discardDiagnosis(checkpoint)).toBe(true)
    // A second refused record must not push the first one out.
    const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
    const later = { ...checkpoint, savedAt: Date.now() + 1000, metrics: { ...checkpoint.metrics, env } }
    await other.persistDiagnosis(later)
    expect(await other.discardDiagnosis(later)).toBe(true)
    nearlyFull.mockRestore()
    expect(await measuring.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 3000 })).toBe(true)
    vi.resetModules()
    const stored = (await (await import('./systems/diagnosisCheckpoint')).loadDiagnosis())?.checkpoint
    expect(stored).toMatchObject({ status: 'aborted', metrics: { env: { startedAt: '2026-12-10' } } })
    expect((await loadPage()).notice()).toBeNull()
  } finally {
    nearlyFull.mockRestore()
    document.cookie = 'hoa-diagnosis-discarded=; Path=/; Max-Age=0'
  }
})

it('a save that passed the discard check just before the discard does not bring the run back', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const { DIAGNOSIS_REPORT_KEY } = await import('./systems/presetDiagnosis')
  const page = await loadPage()
  await page.click('Discard')
  localStorage.setItem(DIAGNOSIS_REPORT_KEY + ':resume', JSON.stringify({ checkpoint: { ...checkpoint, savedAt: Date.now() + 3000 } }))
  const next = await loadPage()
  expect(next.notice()).toBeNull()
  expect(await next.checkpoints.loadDiagnosis()).toBeUndefined()
})

it('does not return a run that another tab discards while the stores are being read', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const otherTab = await import('./systems/diagnosisCheckpoint')
  vi.resetModules()
  const reading = await import('./systems/diagnosisCheckpoint')
  let finishRead = () => {}
  const load = reading.loadDiagnosis(undefined, () => new Promise((resolve) => { finishRead = () => resolve(undefined) }))
  expect(await otherTab.discardDiagnosis(checkpoint)).toBe(true)
  finishRead()
  expect(await load).toBeUndefined()
})

it('skips a damaged stored run and still finds the intact one in the other store', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  vi.resetModules()
  const { loadDiagnosis } = await import('./systems/diagnosisCheckpoint')
  const damaged = { checkpoint: { ...checkpoint, savedAt: Date.now() + 3000, metrics: {} } } as never
  expect((await loadDiagnosis(undefined, async () => damaged))?.checkpoint.savedAt).toBe(checkpoint.savedAt)
})

it('does not show a failed discard for the run that replaced it', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const otherTab = await import('./systems/diagnosisCheckpoint')
  const page = await loadPage()
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })
  await page.click('Discard')
  full.mockRestore()
  expect(page.notice()).toBeNull()
  const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
  await otherTab.persistDiagnosis({ ...checkpoint, savedAt: Date.now() + 1000, metrics: { ...checkpoint.metrics, env } })
  await page.click('Resume')
  expect(page.notice()).toBeInTheDocument()
})

it('does not resume a run that another tab discarded when only the canvas restarts', async () => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const otherTab = await import('./systems/diagnosisCheckpoint')
  const page = await loadPage()
  const { act } = await import('@testing-library/react')
  page.checkpoints.adoptDiagnosis(checkpoint)
  await otherTab.discardDiagnosis(checkpoint)
  await act(async () => {
    page.checkpoints.remountForDiagnosis()
    await new Promise((resolve) => setTimeout(resolve, 400))
  })
  expect(startBenchmark).not.toHaveBeenCalled()
  expect(page.useUi.getState().benchProgress).toBeNull()
})

it('keeps the notice when the discard cannot be saved, and a retry ends the run', async () => {
  await storeRunningCheckpoint('webgpu')
  const page = await loadPage()
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })
  await page.click('Discard')
  full.mockRestore()
  const { screen } = await import('@testing-library/react')
  expect(screen.getByText('The interrupted diagnosis could not be discarded. Please try again.')).toBeInTheDocument()
  await page.click('Discard')
  expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull()
  expect((await loadPage()).notice()).toBeNull()
})

it.each([true, false])('after a new diagnosis ends, reports the old run only if it was not replaced (replaced: %s)', async (replaced) => {
  const checkpoint = await storeRunningCheckpoint('webgpu')
  const page = await loadPage()
  const { act } = await import('@testing-library/react')
  const progress = { diagnosis: true } as NonNullable<ReturnType<typeof page.useUi.getState>['benchProgress']>
  act(() => { page.useUi.setState({ benchProgress: progress }) })
  expect(page.notice()).toBeNull()
  if (replaced) {
    const env = { ...checkpoint.metrics.env, startedAt: '2026-12-10' }
    await page.checkpoints.persistDiagnosis({ ...checkpoint, status: 'completed', savedAt: Date.now() + 1000, metrics: { ...checkpoint.metrics, env } })
  }
  await act(async () => {
    page.useUi.setState({ benchProgress: null })
    await new Promise((resolve) => setTimeout(resolve, 400))
  })
  if (replaced) expect(page.notice()).toBeNull()
  else expect(page.notice()).toBeInTheDocument()
})
