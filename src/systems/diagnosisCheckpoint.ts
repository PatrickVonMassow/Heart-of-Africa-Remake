import { DIAGNOSIS_REPORT_KEY, type DiagnosisMetrics } from './presetDiagnosis'
import type { DiagnosisRecovery } from './diagnosisRecovery'

const RESUME_KEY = DIAGNOSIS_REPORT_KEY + ':resume'
const STATE_KEY = RESUME_KEY + ':state'
const FALLBACK_MARKER = 'hoa-diagnosis-state='
/** The discarded runs, for a full local store that refused their record. */
const DISCARDED_COOKIE = 'hoa-diagnosis-discarded='
const DB_TIMEOUT_MS = 5000
export const DIAGNOSIS_RESTART = 'hoa:diagnosis-restart'
/** A run could not be resumed and is offered to the player again. */
export const DIAGNOSIS_RELEASED = 'hoa:diagnosis-released'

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
        const request = store.get(RESUME_KEY)
        let kept = value
        // Decided inside the transaction, from the stored run alone: a write
        // that waited here must not replace a run started later, nor bring
        // back a run that was ended meanwhile.
        if (value) request.onsuccess = () => {
          const stored = request.result as Snapshot | undefined
          const ended = value.checkpoint.status === 'running' && stored?.checkpoint && stored.checkpoint.status !== 'running'
            && runId(stored.checkpoint) === runId(value.checkpoint)
          if (stored?.checkpoint && (ended || runId(stored.checkpoint) > runId(value.checkpoint))) kept = stored
          else store.put(value, RESUME_KEY)
        }
        tx.oncomplete = () => {
          db.close()
          finish(null, kept ?? request.result)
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
  // A damaged running snapshot names no run and cannot be resumed.
  if (snapshot.checkpoint.status === 'running' && !snapshot.checkpoint.metrics?.env?.startedAt) return undefined
  if (snapshot.checkpoint.version === DIAGNOSIS_CHECKPOINT_VERSION) return snapshot
  // Keep the downloadable report from older runs. Old measurements cannot
  // serve as reference rows for a resumed run with the new scene reset.
  if (snapshot.checkpoint.status === 'running' || typeof snapshot.report !== 'string') return undefined
  return { ...snapshot, checkpoint: { ...snapshot.checkpoint, version: DIAGNOSIS_CHECKPOINT_VERSION } }
}

const readFallbackMarker = (): string | undefined => readCookie(FALLBACK_MARKER)
const writeFallbackMarker = (state: string): void => writeCookie(FALLBACK_MARKER, state)

function readCookie(prefix: string): string | undefined {
  try {
    return document.cookie.split('; ').find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length)
  } catch {
    return undefined
  }
}

function writeCookie(prefix: string, value: string): void {
  try {
    document.cookie = `${prefix}${value}; Path=/; SameSite=Strict; Max-Age=${value ? 31_536_000 : 0}`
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
  // The player ended this run in another tab. The store may hold a newer run,
  // so this one stays in its own document, its final report included.
  if (wasDiscarded(checkpoint)) return true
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
      const kept = (await fallback(snapshot))?.checkpoint
      // Discarded during the write: the marker may describe a newer run now.
      if (wasDiscarded(checkpoint)) return true
      // The marker describes the run the store holds now.
      const { status } = kept ?? checkpoint
      mark(status === 'running' ? 'i' : 'f')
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

/** The newest stored run. A discarded run is never returned as running, whatever
 *  a tab still measuring it wrote after the discard. */
export async function loadDiagnosis(
  local: () => Pick<Storage, 'getItem'> = () => window.localStorage,
  fallback: Fallback = idbSnapshot,
): Promise<Snapshot | undefined> {
  const found = [memory]
  try {
    found.push(parseSnapshot(local().getItem(RESUME_KEY)))
  } catch {
    // IndexedDB can still be readable when localStorage is denied.
  }
  try {
    found.push(current(await fallback()))
  } catch {
    // The local checkpoint can still be current.
  }
  // Chosen after the last read, since another tab may discard the run meanwhile.
  let latest: Snapshot | undefined
  for (const candidate of found) {
    if (!candidate || (candidate.checkpoint.status === 'running' && wasDiscarded(candidate.checkpoint))) continue
    if (!latest || candidate.checkpoint.savedAt > latest.checkpoint.savedAt) latest = candidate
  }
  return latest
}

let startup: ReturnType<typeof loadDiagnosis> | undefined

/** Set in this tab, with the time and the run, for the one reload the diagnosis triggers itself. */
export const DIAGNOSIS_RELOAD_KEY = 'hoa:diagnosis-reload'
const RELOAD_INTENT_MS = 60_000
/** A document still alive this long after its own reload was cancelled. The
 *  browser does not report the cancelling, so only the time can tell. */
export const RELOAD_CANCELLED_MS = 10_000

/** Start times of the runs the player discarded. A tab still measuring such
 *  a run keeps saving it, and no later start may offer it again. */
const DISCARDED_KEY = RESUME_KEY + ':discarded'

/** The run this page load may resume without asking. */
function takeReloadIntent(): string | undefined {
  try {
    const intent = window.sessionStorage.getItem(DIAGNOSIS_RELOAD_KEY)
    window.sessionStorage.removeItem(DIAGNOSIS_RELOAD_KEY)
    if (intent === null) return undefined
    // A reload the browser cancelled leaves its intent behind. The next load
    // then is a navigation, or a reload long after the intent.
    const navigation = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined
    const split = intent.indexOf('|')
    const age = Date.now() - Number(intent.slice(0, split))
    const fresh = (navigation?.type ?? 'reload') === 'reload' && age >= 0 && age < RELOAD_INTENT_MS
    return fresh ? intent.slice(split + 1) : undefined
  } catch {
    return undefined
  }
}

// Consumed on page load, so no later start in this tab can inherit it.
let reloadedRun = takeReloadIntent()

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
  if (!startup && reloadedRun === undefined && memory?.checkpoint.status !== 'running') return undefined
  startup ??= loadDiagnosis().then((snapshot) => {
    const running = snapshot?.checkpoint.status === 'running' && snapshot !== memory
    // Another tab may have replaced the run during the reload.
    return running && runId(snapshot.checkpoint) !== reloadedRun ? undefined : snapshot
  })
  // Another tab may have discarded the run, also one this document still holds.
  return startup.then((snapshot) =>
    snapshot?.checkpoint.status === 'running' && wasDiscarded(snapshot.checkpoint) ? undefined : snapshot)
}

export function reloadForDiagnosis(durable = true): void {
  if (durable && memory && markReloadIntent(memory.checkpoint)) window.location.reload()
  // When the stores are blocked, remount the renderer without losing the
  // checkpoint held by the current document.
  else remountForDiagnosis()
}

function markReloadIntent(checkpoint: DiagnosisCheckpoint): boolean {
  const intent = `${Date.now()}|${runId(checkpoint)}`
  try {
    window.sessionStorage.setItem(DIAGNOSIS_RELOAD_KEY, intent)
    // A later manual reload of this document must not inherit the intent.
    window.setTimeout(() => {
      if (window.sessionStorage.getItem(DIAGNOSIS_RELOAD_KEY) === intent) window.sessionStorage.removeItem(DIAGNOSIS_RELOAD_KEY)
    }, RELOAD_CANCELLED_MS)
    return true
  } catch {
    return false
  }
}

/** The stored run an ordinary start found interrupted, if there is one. */
export async function interruptedDiagnosis(): Promise<DiagnosisCheckpoint | undefined> {
  // A discarded run this document still holds must not hide a newer one.
  if (memory && wasDiscarded(memory.checkpoint)) memory = undefined
  // The startup load may find another run than the one that reloaded the page.
  if (await diagnosisAtStartup() || !diagnosisMayResume()) return undefined
  const checkpoint = (await loadDiagnosis())?.checkpoint
  return checkpoint?.status === 'running' && !wasDiscarded(checkpoint) ? checkpoint : undefined
}

/** The latest state of the run a notice shows, unless another run took its place. */
export async function stillInterrupted(shown: DiagnosisCheckpoint): Promise<DiagnosisCheckpoint | undefined> {
  const checkpoint = await interruptedDiagnosis()
  return checkpoint && runId(checkpoint) === runId(shown) ? checkpoint : undefined
}

const runId = (checkpoint: DiagnosisCheckpoint): string => checkpoint.metrics.env.startedAt

function discardedRuns(): string[] {
  const inCookie = readCookie(DISCARDED_COOKIE)?.split('|') ?? []
  try {
    return [...new Set([...window.localStorage.getItem(DISCARDED_KEY)?.split('|') ?? [], ...inCookie])]
  } catch {
    return inCookie
  }
}

const wasDiscarded = (checkpoint: DiagnosisCheckpoint): boolean => discardedRuns().includes(runId(checkpoint))

/** Hand an interrupted run to this document, as if it had just been saved here. */
export function adoptDiagnosis(checkpoint: DiagnosisCheckpoint): void {
  memory = { checkpoint }
  startup = Promise.resolve(memory)
}

/** Undo the hand-over of a run that could not start, so the notice offers it again. */
export function releaseDiagnosis(checkpoint: DiagnosisCheckpoint): void {
  // A later checkpoint of the run may exist only in this document.
  if (memory?.checkpoint === checkpoint) memory = undefined
  startup = undefined
  reloadedRun = undefined
  window.dispatchEvent(new Event(DIAGNOSIS_RELEASED))
}

/** End an interrupted run for good. Its rows go too, so the write also fits a
 *  store that the running checkpoint had filled. False if nothing was saved. */
export async function discardDiagnosis(checkpoint: DiagnosisCheckpoint): Promise<boolean> {
  const before = memory
  const saved = await persistDiagnosis({
    ...checkpoint, status: 'aborted', savedAt: Math.max(Date.now(), checkpoint.savedAt + 1),
    recovery: { ...checkpoint.recovery, gaps: [] }, metrics: { ...checkpoint.metrics, rows: [] },
  })
  if (!saved) {
    // The stored run is unchanged, so a retry must still find it.
    memory = before
    return false
  }
  const discarded = [...discardedRuns(), runId(checkpoint)]
  try {
    window.localStorage.setItem(DISCARDED_KEY, discarded.join('|'))
  } catch {
    // A tab still measuring this run must learn of its end from somewhere.
    // A browser drops a cookie over 4 KB whole; 100 start times fit.
    writeCookie(DISCARDED_COOKIE, discarded.slice(-100).join('|'))
  }
  return true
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
