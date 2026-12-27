import { afterEach, describe, expect, it, vi } from 'vitest'
import { setRenderContext, type RenderContext } from '../render/renderContext'
import { useUi } from '../state/ui'
import { diagnosisAtStartup, persistDiagnosis, reloadForDiagnosis, remountForDiagnosis, type DiagnosisCheckpoint } from './diagnosisCheckpoint'
import { newDiagnosisRecovery } from './diagnosisRecovery'
import { DEVICE_RETRY_MS, diagnosisDeviceDelay, requestDiagnosisStartupAbort, resumeDiagnosis } from './diagnosisStartup'

vi.mock('./diagnosisCheckpoint', () => ({
  diagnosisAtStartup: vi.fn(),
  persistDiagnosis: vi.fn(),
  reloadForDiagnosis: vi.fn(),
  remountForDiagnosis: vi.fn(),
  replaceInMemoryDiagnosisReport: vi.fn(),
}))

function running(): DiagnosisCheckpoint {
  return {
    version: 4, savedAt: Date.now(), status: 'running', recovery: newDiagnosisRecovery(), metrics: {
      app: 'HOA', short: true, env: {
        backend: 'webgpu', adapter: '', startedAt: '2026-12-09', build: '', commit: '', userAgent: '',
        viewport: { width: 800, height: 600 }, devicePixelRatio: 1,
      },
      seed: 1, day: 1, dt: 1 / 60, frames: { settle: 2, sample: 4 }, durationMs: 100,
      gpuTiming: { available: false, reason: 'No timestamps sampled yet' }, rows: [],
    },
  }
}

afterEach(() => {
  setRenderContext(null)
  useUi.getState().clearBenchAbort()
  useUi.getState().setBenchReport(null)
  useUi.getState().setBenchProgress(null)
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('diagnosis startup recovery', () => {
  it('leaves Escape available to the HUD during ordinary startup', async () => {
    vi.mocked(diagnosisAtStartup).mockReturnValue(undefined)
    const result = resumeDiagnosis(() => false, vi.fn())
    expect(requestDiagnosisStartupAbort()).toBe(false)
    expect(useUi.getState().benchAbort).toBe(false)
    expect(await result).toBe(false)
  })

  it('passes the running checkpoint directly to the runner when the original backend is ready', async () => {
    const checkpoint = running()
    vi.mocked(diagnosisAtStartup).mockResolvedValue({ checkpoint })
    setRenderContext({ gl: { backend: { isWebGPUBackend: true } } } as unknown as RenderContext)
    const start = vi.fn(async () => {})
    expect(await resumeDiagnosis(() => false, start)).toBe(true)
    expect(start).toHaveBeenCalledWith(checkpoint)
  })

  it.each([true, false])('honors Esc while waiting for the checkpoint or device (checkpoint pending: %s)', async (pending) => {
    vi.useFakeTimers()
    vi.mocked(persistDiagnosis).mockResolvedValue(true)
    const checkpoint = running()
    let loaded!: (snapshot: { checkpoint: DiagnosisCheckpoint }) => void
    vi.mocked(diagnosisAtStartup).mockReturnValue(new Promise((resolve) => { loaded = resolve }))
    const start = vi.fn(async () => {})
    const result = resumeDiagnosis(() => false, start)
    if (!pending) {
      loaded({ checkpoint })
      await vi.advanceTimersByTimeAsync(0)
    }
    expect(Boolean(useUi.getState().benchProgress)).toBe(!pending)
    expect(requestDiagnosisStartupAbort()).toBe(true)
    if (pending) loaded({ checkpoint })
    await vi.advanceTimersByTimeAsync(250)
    expect(await result).toBe(true)
    expect(start).not.toHaveBeenCalled()
    expect(reloadForDiagnosis).not.toHaveBeenCalled()
    expect(remountForDiagnosis).toHaveBeenCalledOnce()
    expect(JSON.parse(useUi.getState().benchReport!.json)).toMatchObject({
      status: 'aborted', abort: { reason: 'escape', detail: 'Esc pressed' },
    })
    expect(requestDiagnosisStartupAbort()).toBe(false)
  })

  it('backs off with the original backend, then reports only after the ten-minute retry window', async () => {
    vi.useFakeTimers()
    vi.mocked(persistDiagnosis).mockResolvedValue(true)
    const checkpoint = running()
    const startedAt = Date.now()
    const start = vi.fn(async () => {})
    setRenderContext({ gl: { backend: { isWebGLBackend: true } } } as unknown as RenderContext)
    vi.mocked(diagnosisAtStartup).mockResolvedValue({ checkpoint })
    let result = resumeDiagnosis(() => false, start)
    await vi.advanceTimersByTimeAsync(diagnosisDeviceDelay(0))
    expect(await result).toBe(true)
    expect(start).not.toHaveBeenCalled()
    expect(reloadForDiagnosis).toHaveBeenCalledOnce()
    expect(persistDiagnosis).toHaveBeenCalledWith(expect.objectContaining({
      status: 'running', deviceRetry: { startedAt, attempts: 1, waitedMs: 2000 },
    }))
    vi.setSystemTime(startedAt + DEVICE_RETRY_MS - 250)
    vi.mocked(diagnosisAtStartup).mockResolvedValue({ checkpoint: {
      ...checkpoint, deviceRetry: { startedAt, attempts: 30, waitedMs: DEVICE_RETRY_MS - 250 },
    } })
    result = resumeDiagnosis(() => false, start)
    await vi.advanceTimersByTimeAsync(250)
    expect(await result).toBe(true)
    expect(start).not.toHaveBeenCalled()
    expect(remountForDiagnosis).toHaveBeenCalledOnce()
    const report = JSON.parse(useUi.getState().benchReport!.json)
    expect(report).toMatchObject({
      status: 'completed', recovery: { finishReason: 'No webgpu device available after ten minutes of retries' },
    })
    expect(report.sections[0].phases[0].completeness.every(({ status }: { status: string }) => status === 'skipped')).toBe(true)
  })
})
