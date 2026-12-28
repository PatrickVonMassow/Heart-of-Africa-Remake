import { DIAGNOSIS_REPORT_KEY, type DiagnosisMetrics } from './presetDiagnosis'
import type { DiagnosisRecovery } from './diagnosisRecovery'

const RESUME_KEY = DIAGNOSIS_REPORT_KEY + ':resume'
const STATE_KEY = RESUME_KEY + ':state'
const FALLBACK_MARKER = 'hoa-diagnosis-state='
const DB_TIMEOUT_MS = 5000
export const DIAGNOSIS_RESTART = 'hoa:diagnosis-restart'

/** Version 4 starts each row from a fresh scene lifetime. */
export const DIAGNOSIS_CHECKPOINT_VERSION = 4

export interface DiagnosisCheckpoint {
  version: typeof DIAGNOSIS_CHECKPOINT_VERSION
  savedAt: number
  status: 'running' | 'completed' | 'aborted'
  recovery: DiagnosisRecovery
  metrics: DiagnosisMetrics
  deviceRetry?: { startedAt: number; attempts: number; waitedMs?: number }
}

interface Snapshot {
  checkpoint: DiagnosisCheckpoint
  report?: string
}

type Fallback = (value?: Snapshot) => Promise<Snapshot | undefined>

function idbSnapshot(value?: Snapshot): Promise<Snapshot | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(RESUME_KEY, 1)
    let expired = false
    const timeout = window.setTimeout(() => {
      expired = true
      reject(new Error('IndexedDB checkpoint timed out'))
    }, DB_TIMEOUT_MS)
    const finish = (error: unknown, result?: Snapshot) => {
      window.clearTimeout(timeout)
      if (error) reject(error)
      else resolve(result)
    }
    open.onupgradeneeded = () => open.result.createObjectStore('checkpoint')
    open.onerror = () => finish(open.error)
    open.onsuccess = () => {
      const db = open.result
      if (expired) return db.close()
      try {
        const tx = db.transaction('checkpoint', value ? 'readwrite' : 'readonly')
        const store = tx.objectStore('checkpoint')
        const request = value ? store.put(value, RESUME_KEY) : store.get(RESUME_KEY)
        tx.oncomplete = () => {
          db.close()
          finish(null, value ?? request.result)
        }
        tx.onabort = () => {
          db.close()
          finish(tx.error ?? new Error('IndexedDB checkpoint transaction aborted'))
        }
      } catch (error) {
        db.close()
        finish(error)
      }
    }
  })
}

let memory: Snapshot | undefined

function parseSnapshot(json: string | null): Snapshot | undefined {
  if (!json) return undefined
  const snapshot = JSON.parse(json) as Snapshot
  return current(snapshot)
}

function current(snapshot: Snapshot | undefined): Snapshot | undefined {
  if (!snapshot?.checkpoint) return undefined
  if (snapshot.checkpoint.version === DIAGNOSIS_CHECKPOINT_VERSION) return snapshot
  // Keep the downloadable report from older runs. Old measurements cannot
  // serve as reference rows for a resumed run with the new scene reset.
  if (snapshot.checkpoint.status === 'running' || typeof snapshot.report !== 'string') return undefined
  return { ...snapshot, checkpoint: { ...snapshot.checkpoint, version: DIAGNOSIS_CHECKPOINT_VERSION } }
}

function readFallbackMarker(): string | undefined {
  try {
    return document.cookie.split('; ').find((cookie) => cookie.startsWith(FALLBACK_MARKER))?.slice(FALLBACK_MARKER.length)
  } catch {
    return undefined
  }
}

function writeFallbackMarker(state: string): void {
  try {
    document.cookie = `${FALLBACK_MARKER}${state}; Path=/; SameSite=Strict; Max-Age=${state ? 31_536_000 : 0}`
  } catch {
    // A denied cookie store cannot supply the hint for an otherwise readable IDB.
  }
}

export async function persistDiagnosis(
  checkpoint: DiagnosisCheckpoint, report?: string,
  local: () => Pick<Storage, 'setItem'> = () => window.localStorage,
  fallback: Fallback = idbSnapshot,
): Promise<boolean> {
  // A finished run is opened from its report and never resumed as a checkpoint.
  const snapshot: Snapshot = {
    checkpoint: checkpoint.status !== 'running' && report !== undefined
      ? { ...checkpoint, recovery: { ...checkpoint.recovery, gaps: [] }, metrics: { ...checkpoint.metrics, rows: [] } }
      : checkpoint,
    report,
  }
  memory = snapshot
  const mark = (state: string) => {
    try {
      local().setItem(STATE_KEY, state)
      if (readFallbackMarker()) writeFallbackMarker('')
    } catch {
      // A readable but full local store may have no room even for this marker.
      writeFallbackMarker(state)
    }
  }
  // Reserve the marker before trying the large write, so a full store can
  // still switch the existing marker to the IndexedDB checkpoint.
  if (checkpoint.status === 'running') mark('i')
  try {
    local().setItem(RESUME_KEY, JSON.stringify(snapshot))
  } catch (error) {
    try {
      await fallback(snapshot)
      mark(checkpoint.status === 'running' ? 'i' : 'f')
      return true
    } catch (secondError) {
      const reason = `Page-death resume unavailable: ${String(error)}; ${String(secondError)}`
      if (checkpoint.recovery.storageFailures.at(-1)?.reason !== reason) {
        checkpoint.recovery.storageFailures.push({
          position: checkpoint.recovery.current ?? checkpoint.recovery.attempts.at(-1) ?? null,
          reason,
        })
      }
      return false
    }
  }
  mark(checkpoint.status === 'running' ? 'r' : 'f')
  if (report !== undefined) {
    try {
      local().setItem(DIAGNOSIS_REPORT_KEY, report)
    } catch {
      // The resume snapshot also holds the final report.
    }
  }
  return true
}

export async function loadDiagnosis(
  local: () => Pick<Storage, 'getItem'> = () => window.localStorage,
  fallback: Fallback = idbSnapshot,
): Promise<Snapshot | undefined> {
  let latest = memory
  const consider = (candidate?: Snapshot) => {
    if (candidate && (!latest || candidate.checkpoint.savedAt > latest.checkpoint.savedAt)) latest = candidate
  }
  try {
    consider(parseSnapshot(local().getItem(RESUME_KEY)))
  } catch {
    // IndexedDB can still be readable when localStorage is denied.
  }
  try {
    consider(current(await fallback()))
  } catch {
    // The local checkpoint can still be current.
  }
  return latest
}

let startup: ReturnType<typeof loadDiagnosis> | undefined

/** Set in this tab for the one reload the diagnosis triggers itself. */
export const DIAGNOSIS_RELOAD_KEY = 'hoa:diagnosis-reload'

function takeReloadIntent(): boolean {
  try {
    const intended = window.sessionStorage.getItem(DIAGNOSIS_RELOAD_KEY) !== null
    window.sessionStorage.removeItem(DIAGNOSIS_RELOAD_KEY)
    return intended
  } catch {
    return false
  }
}

// Consumed on page load, so no later start in this tab can inherit it.
const reloadedByDiagnosis = takeReloadIntent()

/** Whether a stored run may still be marked as running. This alone never
 *  starts it: see `diagnosisAtStartup`. */
export function diagnosisMayResume(
  local: () => Pick<Storage, 'getItem' | 'setItem'> = () => window.localStorage,
): boolean {
  if (memory?.checkpoint.status === 'running') return true
  try {
    const storage = local()
    const state = readFallbackMarker() ?? storage.getItem(STATE_KEY)
    if (state !== null) return state === 'r' || state === 'i'
    // Existing local checkpoints predate the marker. Classify them once.
    const legacy = parseSnapshot(storage.getItem(RESUME_KEY))
    if (!legacy) return false
    const running = legacy.checkpoint.status === 'running'
    storage.setItem(STATE_KEY, running ? 'r' : 'f')
    return running
  } catch {
    return true
  }
}

/** The run to resume without asking: only after the diagnosis reloaded the page
 *  itself, or while its checkpoint belongs to this document. */
export function diagnosisAtStartup(): ReturnType<typeof loadDiagnosis> | undefined {
  if (!diagnosisMayResume()) return undefined
  if (!startup && !reloadedByDiagnosis && memory?.checkpoint.status !== 'running') return undefined
  return startup ??= loadDiagnosis()
}

export function reloadForDiagnosis(durable = true): void {
  if (durable && markReloadIntent()) window.location.reload()
  // When the stores are blocked, remount the renderer without losing the
  // checkpoint held by the current document.
  else remountForDiagnosis()
}

function markReloadIntent(): boolean {
  try {
    window.sessionStorage.setItem(DIAGNOSIS_RELOAD_KEY, '1')
    return true
  } catch {
    return false
  }
}

/** The stored run an ordinary start found interrupted, if there is one. */
export async function interruptedDiagnosis(): Promise<DiagnosisCheckpoint | undefined> {
  if (diagnosisAtStartup() || !diagnosisMayResume()) return undefined
  const checkpoint = (await loadDiagnosis())?.checkpoint
  return checkpoint?.status === 'running' ? checkpoint : undefined
}

/** Hand an interrupted run to this document, as if it had just been saved here. */
export function adoptDiagnosis(checkpoint: DiagnosisCheckpoint): void {
  memory = { checkpoint }
  startup = Promise.resolve(memory)
}

/** End an interrupted run for good. Its rows go too, so the write also fits a
 *  store that the running checkpoint had filled. */
export function discardDiagnosis(checkpoint: DiagnosisCheckpoint): Promise<boolean> {
  return persistDiagnosis({
    ...checkpoint, status: 'aborted', savedAt: Math.max(Date.now(), checkpoint.savedAt + 1),
    recovery: { ...checkpoint.recovery, gaps: [] }, metrics: { ...checkpoint.metrics, rows: [] },
  })
}

/** Remount the canvas in this document. The startup snapshot is replaced by the
 *  latest checkpoint, so after an ended run the canvas starts on any backend. */
export function remountForDiagnosis(): void {
  startup = Promise.resolve(memory)
  window.dispatchEvent(new Event(DIAGNOSIS_RESTART))
}

export function replaceInMemoryDiagnosisReport(report: string): void {
  if (memory) memory.report = report
}
