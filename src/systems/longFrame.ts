// Dev-mode long-frame detector for the travel view (docs/perf-1523-findings.md).
//
// Instrumented systems add their main-thread milliseconds to the CURRENT frame
// window with `markFrameWork`; the travel scene's root frame callback closes the
// window once per frame with `closeFrameWindow`. A window at or above
// `balance.travelFrame.longFrameMs` is reported with the system that owned most
// of it — or as unattributed when no instrumented system owned a real share, so
// the report never blames a bystander.
//
// The report is a console.warn plus a bounded `window.__longFrameLog`, rate-
// limited per owner. It deliberately does NOT use devAssert's console.error: the
// headless verify lanes paint on a software rasteriser whose ordinary frames
// already exceed the line, and that environment transient must not fail every
// suite (CLAUDE.md §7.2: fail soft for environment transients). DEV only.

import { balance } from '../config/balance'

/** System names the travel view attributes long frames to. */
export type FrameSystem =
  | 'terrain-stream'
  | 'flora-stream'
  | 'shader-programs'
  | 'environment-rebake'
  // Per-frame CPU attribution of the driving hitches (docs/perf-1543-driving-hitches.md):
  // the remaining travel-view frame callbacks, booked through `timedFrame`.
  | 'render-submit'
  | 'wildlife'
  | 'travel-core'
  | 'climate'
  | 'rivers'
  | 'scene-misc'
  // Nested inside 'render-submit' (src/render/renderSplitWatch.ts): exclusive
  // renderer.render time by kind, and the WebGPU calls that can block or build.
  | 'render:main'
  | 'render:quad'
  | 'render:shadow'
  | 'gpu:get-texture'
  | 'gpu:submit'
  | 'gpu:write-buffer'
  | 'gpu:create-pipeline'
  | 'gpu:create-shader'
  | 'gpu:create-bindgroup'
  | 'gpu:create-buffer'
  // Settlement systems (Shift+F8 Cairo split, src/systems/placeFrame.ts).
  | 'place-figures'
  | 'place-behaviour'
  | 'place-player'
  | 'place-settlement'
  | 'labels'
  // Nested inside 'place-behaviour' and 'place-player': every collision resolve.
  | 'place-collision'

export interface LongFrameReport {
  /** Length of the closed frame window (ms). */
  ms: number
  /** The owning system, or 'unattributed'. */
  owner: FrameSystem | 'unattributed'
  /** Instrumented milliseconds per system inside the window. */
  work: Partial<Record<FrameSystem, number>>
  t: number
}

const work: Partial<Record<FrameSystem, number>> = {}
// The same bookings, drained once per rendered frame by the __perf probe
// (`takeFrameLedger`), so a CPU frame — R3F's before-to-after effect window,
// the number the F8 benchmark reports — carries its own per-system split.
const ledger: Partial<Record<FrameSystem, number>> = {}
let windowStart: number | null = null
const lastWarned = new Map<string, number>()
const WARN_RATE_MS = 2000
const LOG_CAP = 100

/** Add `ms` of main-thread work by `system` to the current frame window. */
export function markFrameWork(system: FrameSystem, ms: number): void {
  if (detailTiming) detailLedger[system] = (detailLedger[system] ?? 0) + ms
  if (!import.meta.env.DEV) return
  work[system] = (work[system] ?? 0) + ms
  ledger[system] = (ledger[system] ?? 0) + ms
}

/** Shift+F8 follow-ups switch per-system timing on in production too, only
 *  for the probes of routes with spikes; its own ledger leaves the DEV one alone. */
let detailTiming = false
const detailLedger: Partial<Record<FrameSystem, number>> = {}

export function setDetailFrameTiming(on: boolean): void {
  detailTiming = on
  for (const k of Object.keys(detailLedger) as FrameSystem[]) delete detailLedger[k]
}

export function takeDetailLedger(): Partial<Record<FrameSystem, number>> {
  const out = { ...detailLedger }
  for (const k of Object.keys(detailLedger) as FrameSystem[]) delete detailLedger[k]
  return out
}

/** True while frame work is booked anywhere: always in DEV, else only during
 *  diagnosis detail timing. Callers skip their clock reads otherwise. */
export function frameTimingOn(): boolean {
  return import.meta.env.DEV || detailTiming
}

/** Return and clear the per-system milliseconds booked since the last call. */
export function takeFrameLedger(): Partial<Record<FrameSystem, number>> {
  const out = { ...ledger }
  for (const k of Object.keys(ledger) as FrameSystem[]) delete ledger[k]
  return out
}

/** Wrap a frame callback so its main-thread time is booked as `system` work.
 *  Production reads no clock unless diagnosis detail timing is on. */
export function timedFrame<A extends unknown[]>(system: FrameSystem, fn: (...args: A) => void): (...args: A) => void {
  if (!import.meta.env.DEV) {
    return (...args: A) => {
      if (!detailTiming) return fn(...args)
      const t0 = performance.now()
      try {
        fn(...args)
      } finally {
        markFrameWork(system, performance.now() - t0)
      }
    }
  }
  return (...args: A) => {
    const t0 = performance.now()
    try {
      fn(...args)
    } finally {
      markFrameWork(system, performance.now() - t0)
    }
  }
}

/** The owner of a frame window: the system with the most instrumented work,
 *  provided it owns at least `ownerShare` of the window; else 'unattributed'. */
export function frameOwner(
  windowMs: number,
  frameWork: Partial<Record<FrameSystem, number>>,
  ownerShare: number,
): FrameSystem | 'unattributed' {
  let best: FrameSystem | null = null
  let bestMs = 0
  for (const [name, ms] of Object.entries(frameWork) as Array<[FrameSystem, number]>) {
    if (ms > bestMs) {
      best = name
      bestMs = ms
    }
  }
  return best !== null && bestMs >= windowMs * ownerShare ? best : 'unattributed'
}

/** Close the frame window at `now` (performance.now ms): returns the report if
 *  the window was long, else null, and opens the next window. */
export function closeFrameWindow(now: number): LongFrameReport | null {
  if (!import.meta.env.DEV) return null
  const start = windowStart
  windowStart = now
  let report: LongFrameReport | null = null
  if (start !== null) {
    const ms = now - start
    const { longFrameMs, ownerShare } = balance.travelFrame
    if (ms >= longFrameMs) {
      report = { ms, owner: frameOwner(ms, work, ownerShare), work: { ...work }, t: now }
      emit(report)
    }
  }
  for (const k of Object.keys(work) as FrameSystem[]) delete work[k]
  return report
}

/** Forget the open window (scene unmount): the gap until the next travel frame
 *  is not a frame. */
export function resetFrameWindow(): void {
  windowStart = null
  for (const k of Object.keys(work) as FrameSystem[]) delete work[k]
  lastWarned.clear()
}

function emit(report: LongFrameReport): void {
  if (typeof window !== 'undefined') {
    const w = window as unknown as { __longFrameLog?: LongFrameReport[] }
    const log = (w.__longFrameLog ??= [])
    log.push(report)
    if (log.length > LOG_CAP) log.splice(0, log.length - LOG_CAP)
  }
  const last = lastWarned.get(report.owner) ?? -Infinity
  if (report.t - last < WARN_RATE_MS) return
  lastWarned.set(report.owner, report.t)
  const parts = Object.entries(report.work).map(([k, v]) => `${k} ${v.toFixed(1)} ms`)
  console.warn(
    `[LONG FRAME] travel ${report.ms.toFixed(0)} ms — owner: ${report.owner}${parts.length ? ` (${parts.join(', ')})` : ''}`,
  )
}
