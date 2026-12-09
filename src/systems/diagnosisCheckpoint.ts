import { LOW_DIAGNOSIS_CHECKPOINT, type DiagnosisMetrics } from './lowDiagnosis'
import type { DiagnosisRecovery } from './diagnosisRecovery'

const RESUME_KEY = LOW_DIAGNOSIS_CHECKPOINT + ':resume'
const DB_TIMEOUT_MS = 5000

export interface DiagnosisCheckpoint {
  version: 1
  savedAt: number
  status: 'running' | 'completed' | 'aborted'
  recovery: DiagnosisRecovery
  metrics: DiagnosisMetrics
  deviceRetry?: { startedAt: number; attempts: number }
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
    }
  })
}

let memory: Snapshot | undefined

function parseSnapshot(json: string | null): Snapshot | undefined {
  if (!json) return undefined
  const snapshot = JSON.parse(json) as Snapshot
  return snapshot?.checkpoint?.version === 1 ? snapshot : undefined
}

export async function persistDiagnosis(
  checkpoint: DiagnosisCheckpoint, report?: string,
  local: () => Pick<Storage, 'setItem'> = () => window.localStorage,
  fallback: Fallback = idbSnapshot,
): Promise<void> {
  const snapshot: Snapshot = { checkpoint, report }
  memory = snapshot
  try {
    local().setItem(RESUME_KEY, JSON.stringify(snapshot))
  } catch (error) {
    try {
      await fallback(snapshot)
    } catch (secondError) {
      checkpoint.recovery.storageFailures.push({
        position: checkpoint.recovery.current ?? checkpoint.recovery.attempts.at(-1) ?? null,
        reason: `Page-death resume unavailable: ${String(error)}; ${String(secondError)}`,
      })
    }
    return
  }
  if (report !== undefined) {
    try {
      local().setItem(LOW_DIAGNOSIS_CHECKPOINT, report)
    } catch {
      // The resume snapshot also holds the final report.
    }
  }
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
    consider(await fallback())
  } catch {
    // The local checkpoint can still be current.
  }
  return latest
}

let startup: ReturnType<typeof loadDiagnosis> | undefined

export function diagnosisAtStartup(): ReturnType<typeof loadDiagnosis> {
  return startup ??= loadDiagnosis()
}

export function reloadForDiagnosis(): void {
  window.location.reload()
}
