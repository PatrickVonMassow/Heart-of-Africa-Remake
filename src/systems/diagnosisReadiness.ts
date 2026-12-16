/**
 * Readiness proof of a Shift+F8 row (Sol A10): a row is sampled only once its
 * intended objects draw, no pipeline compiles and no asset load is pending,
 * and its route's triggers are met. First-use costs paid while getting there
 * are recorded separately; a readiness timeout makes the row invalid.
 */
export interface ReadinessReading {
  sceneMounted: boolean
  pipelinesPending: number
  assetsPending: number
  /** Triggers the route still misses (diagnosisRoutes.missingTriggers). */
  missing: readonly string[]
  /** Geometry held stable over the required frames (or a driving route warmed). */
  stable: boolean
}

export type ReadinessVerdict =
  | { state: 'ready' }
  | { state: 'waiting'; blockers: string[] }

/** WebGL releases linked programs over successive frames. A freshly mounted
 * Cairo stable baseline took 71 frames, including its initial geometry settle.
 * Leave room for that queue before sampling any configuration of the phase. */
export function diagnosisReplayFrame(short: boolean, deferredPlaceLinks: boolean): number {
  if (deferredPlaceLinks) return short ? 96 : 144
  return short ? 16 : 45
}

export function readinessVerdict(reading: ReadinessReading): ReadinessVerdict {
  const blockers = [
    reading.sceneMounted ? '' : 'scene not mounted',
    reading.pipelinesPending > 0 ? `${reading.pipelinesPending} pipelines compiling` : '',
    reading.assetsPending > 0 ? `${reading.assetsPending} assets loading` : '',
    ...reading.missing,
    reading.stable ? '' : 'geometry not yet stable',
  ].filter(Boolean)
  return blockers.length ? { state: 'waiting', blockers } : { state: 'ready' }
}

/** First-use costs paid before a row could sample, kept apart from its frame timings. */
export interface ColdCost {
  preset: string
  phase: string
  probe: string
  /** True for the first row of a route in a preset: the costs a player pays on arrival. */
  firstUse: boolean
  readinessMs: number
  readinessFrames: number
  pipelineBuilds: number
  assetLoads: number
  uploadBytes: number | null
  /** The longest single frame while waiting: the visible first-use hitch. */
  longestFrameMs: number
}

export function coldCost(input: Omit<ColdCost, 'longestFrameMs'> & { frameMs: readonly number[] }): ColdCost {
  const { frameMs, ...rest } = input
  return { ...rest, longestFrameMs: frameMs.length ? Math.max(...frameMs) : 0 }
}

export type RowInvalidReason = 'readiness-timeout' | 'trigger-missed' | 'scene-mismatch'

export interface RowValidity {
  valid: boolean
  reason?: RowInvalidReason
  detail?: string
}

/** A row whose readiness timed out is invalid; a missing trigger names the reason. */
export function rowValidity(ready: boolean, last: ReadinessVerdict | null): RowValidity {
  if (ready) return { valid: true }
  const blockers = last?.state === 'waiting' ? last.blockers : []
  const trigger = blockers.find((blocker) => !/^(scene not mounted|\d+ pipelines compiling|\d+ assets loading|geometry not yet stable)$/.test(blocker))
  return trigger
    ? { valid: false, reason: 'trigger-missed', detail: trigger }
    : { valid: false, reason: 'readiness-timeout', detail: blockers.join(', ') || 'readiness never confirmed' }
}

/** Counts outstanding loads of three's default loading manager (glTF, textures). */
export function trackAssetLoads(manager: {
  itemStart: (url: string) => void
  itemEnd: (url: string) => void
  itemError: (url: string) => void
}) {
  let pending = 0
  let completed = 0
  const { itemStart, itemEnd, itemError } = manager
  manager.itemStart = (url) => { pending++; itemStart.call(manager, url) }
  manager.itemEnd = (url) => { pending = Math.max(0, pending - 1); completed++; itemEnd.call(manager, url) }
  manager.itemError = (url) => { pending = Math.max(0, pending - 1); itemError.call(manager, url) }
  return {
    pending: () => pending,
    completed: () => completed,
    stop: () => Object.assign(manager, { itemStart, itemEnd, itemError }),
  }
}
