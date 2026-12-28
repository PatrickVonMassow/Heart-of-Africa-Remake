import { describe, expect, it, vi } from 'vitest'
import { DIAGNOSIS_CHECKPOINT_VERSION, DIAGNOSIS_RESTART, diagnosisAtStartup, diagnosisMayResume, loadDiagnosis, persistDiagnosis, reloadForDiagnosis, type DiagnosisCheckpoint } from './diagnosisCheckpoint'
import { newDiagnosisRecovery } from './diagnosisRecovery'

function checkpoint(savedAt: number): DiagnosisCheckpoint {
  return { version: DIAGNOSIS_CHECKPOINT_VERSION, savedAt, status: 'running', recovery: newDiagnosisRecovery(), metrics: {
    app: 'HOA', short: true, seed: 1, day: 1, dt: 1 / 60, frames: { settle: 4, sample: 8 },
    env: { backend: 'webgpu', adapter: '', build: '', commit: '', startedAt: '2026-12-09',
      userAgent: '', viewport: { width: 800, height: 600 }, devicePixelRatio: 1 },
    gpuTiming: { available: false, reason: '' }, durationMs: 0, rows: [],
  } }
}

describe('diagnosis checkpoints', () => {
  it('opens older completed reports and excludes older running checkpoints', async () => {
    const saved = { ...checkpoint(Date.now()), version: 3 }
    const store = (snapshot: unknown) => () => ({ getItem: () => JSON.stringify(snapshot) })
    const noFallback = async () => undefined
    const done = await loadDiagnosis(store({ checkpoint: { ...saved, status: 'completed' }, report: 'old report' }), noFallback)
    expect(done?.report).toBe('old report')
    const running = await loadDiagnosis(store({ checkpoint: saved }), noFallback)
    expect(running?.checkpoint.savedAt).not.toBe(saved.savedAt)
  })

  it('skips IndexedDB on fresh startup and reads only the marker after completion', async () => {
    const open = vi.fn()
    vi.stubGlobal('indexedDB', { open })
    try {
      expect(await diagnosisAtStartup()).toBeUndefined()
      const done = { ...checkpoint(1), status: 'completed' } as const
      await persistDiagnosis(done, '{}')
      const getItem = vi.spyOn(Storage.prototype, 'getItem')
      expect(await diagnosisAtStartup()).toBeUndefined()
      expect(getItem.mock.calls).toEqual([['hoa:low-diagnosis:latest:resume:state']])
      getItem.mockRestore()
      expect(open).not.toHaveBeenCalled()
    } finally {
      localStorage.clear()
      vi.unstubAllGlobals()
    }
  })

  it('detects an in-flight marker for either store and a denied local store', () => {
    for (const state of ['r', 'i']) {
      const storage = { getItem: vi.fn(() => state), setItem: vi.fn() }
      expect(diagnosisMayResume(() => storage)).toBe(true)
      expect(storage.getItem).toHaveBeenCalledOnce()
    }
    expect(diagnosisMayResume(() => { throw new Error('denied') })).toBe(true)
  })

  it('uses the durable fallback if local storage is full and prefers the newest snapshot', async () => {
    const old = checkpoint(1)
    const fresh = checkpoint(2)
    const storage = { getItem: () => JSON.stringify({ checkpoint: old }) }
    const fail = () => ({ setItem: () => { throw new Error('QuotaExceededError') } })
    const write = vi.fn(async () => ({ checkpoint: fresh }))
    await persistDiagnosis(fresh, undefined, fail, write)
    expect(write).toHaveBeenCalledWith({ checkpoint: fresh, report: undefined })
    expect((await loadDiagnosis(() => storage, async () => ({ checkpoint: fresh })))?.checkpoint).toBe(fresh)
    expect(fresh.recovery.storageFailures).toEqual([])
  })

  it('signals an IndexedDB resume even when a full local store cannot write its marker', async () => {
    const fresh = checkpoint(3)
    const full = () => ({ setItem: () => { throw new Error('QuotaExceededError') } })
    // Like the real store, it answers with the snapshot it holds after the write.
    const write = async <T,>(written: T) => written
    try {
      expect(await persistDiagnosis(fresh, undefined, full, write)).toBe(true)
      vi.resetModules()
      const newDocument = await import('./diagnosisCheckpoint')
      expect(newDocument.diagnosisMayResume()).toBe(true)
      await persistDiagnosis({ ...fresh, status: 'completed' }, '{}', full, write)
      expect(newDocument.diagnosisMayResume()).toBe(false)
    } finally {
      document.cookie = 'hoa-diagnosis-state=; Path=/; Max-Age=0'
    }
  })

  it('never resumes a checkpoint saved before the preset dimension', async () => {
    const old = { ...checkpoint(5), version: 1 }
    const storage = { getItem: () => JSON.stringify({ checkpoint: old }), setItem: vi.fn() }
    vi.resetModules()
    const fresh = await import('./diagnosisCheckpoint')
    expect(fresh.diagnosisMayResume(() => ({ ...storage, getItem: (key: string) => key.endsWith(':state') ? null : storage.getItem() }))).toBe(false)
    expect(await fresh.loadDiagnosis(() => storage, async () => ({ checkpoint: old as unknown as DiagnosisCheckpoint }))).toBeUndefined()
  })

  it('keeps an in-memory checkpoint and records dual storage failure', async () => {
    const fresh = checkpoint(3)
    const denied = () => { throw new Error('local storage denied') }
    const fail = async () => { throw new Error('IndexedDB denied') }
    expect(await persistDiagnosis(fresh, undefined, denied, fail)).toBe(false)
    const restart = vi.fn()
    window.addEventListener(DIAGNOSIS_RESTART, restart, { once: true })
    reloadForDiagnosis(false)
    expect(restart).toHaveBeenCalledOnce()
    expect((await diagnosisAtStartup())?.checkpoint).toBe(fresh)
    expect((await loadDiagnosis(denied, fail))?.checkpoint).toBe(fresh)
    expect(fresh.recovery.storageFailures[0]?.reason).toContain('Page-death resume unavailable')
    document.cookie = 'hoa-diagnosis-state=; Path=/; Max-Age=0'
  })
})
