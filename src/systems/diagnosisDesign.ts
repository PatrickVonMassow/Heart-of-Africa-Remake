import { DIAGNOSIS_ANALYSIS } from '../config/balance'

/** Measurement design of the Shift+F8 diagnosis (Sol A7, A8, A11, A12, A14). */

/** A deterministic 32-bit generator: the same seed gives the same order on every resume. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashSeed(...parts: Array<string | number>): number {
  let h = 2166136261
  for (const char of parts.join('|')) {
    h ^= char.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items]
  const random = mulberry32(seed)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Insert `make(k)` after every `every` items, never as the last entry (an end baseline follows anyway). */
export function interleave<T>(items: readonly T[], every: number, make: (index: number) => T): T[] {
  const out: T[] = []
  let inserted = 0
  items.forEach((item, i) => {
    out.push(item)
    if (every > 0 && (i + 1) % every === 0 && i < items.length - 1) out.push(make(++inserted))
  })
  return out
}

export interface BudgetShares {
  /** Share of frames whose cost exceeds each line, keyed by the ms line. */
  over: Record<string, number>
  hitches: number
  hitchesPerMinute: number
  sampledMs: number
}

/** Budget-share reporting for 10/16.7/33.3/50 ms and hitches per minute of sampled time. */
export function budgetShares(costs: readonly number[], wallMs: readonly number[]): BudgetShares {
  const n = costs.length || 1
  const over: Record<string, number> = {}
  for (const line of DIAGNOSIS_ANALYSIS.budgetLinesMs) over[String(line)] = costs.filter((ms) => ms > line).length / n
  const hitches = costs.filter((ms) => ms > DIAGNOSIS_ANALYSIS.hitchMs).length
  const sampledMs = wallMs.reduce((total, ms) => total + ms, 0)
  return { over, hitches, hitchesPerMinute: sampledMs > 0 ? hitches / (sampledMs / 60_000) : 0, sampledMs }
}

/** Probe names of a targeted 2x2 block: neither (the baseline), A, B and both. */
export function interactionBlock(a: string, b: string): { pair: string; arms: { name: string; levers: string[] }[] } {
  const pair = `pair-${a}+${b}`
  return { pair, arms: [{ name: `${pair}-a`, levers: [a] }, { name: `${pair}-b`, levers: [b] }, { name: `${pair}-ab`, levers: [a, b] }] }
}

/**
 * The interaction of two levers from one 2x2 block, in ms of cost saved:
 * positive = together they save more than the sum of their single savings.
 */
export function interactionEffect(cost: { base: number; a: number; b: number; ab: number }) {
  const savedA = cost.base - cost.a
  const savedB = cost.base - cost.b
  const savedAb = cost.base - cost.ab
  const interaction = savedAb - savedA - savedB
  return { savedA, savedB, savedAb, interaction, additive: Math.abs(interaction) <= 0.1 * Math.max(Math.abs(savedAb), 0.1) }
}

/** What the run logs at every baseline so drift can be told from a lever effect. */
export interface EnvironmentSample {
  at: number
  probe: string
  phase?: string
  pass?: number
  canvas: { width: number; height: number }
  devicePixelRatio: number
  pixelRatio: number
  /** Refresh rate estimated from the shortest steady frame intervals; null when the run never idled. */
  refreshHz: number | null
  visibility: DocumentVisibilityState | 'unknown'
  /** Fixed CPU workload timing: a slower reading at the same work points to thermal or clock drift. */
  cpuReferenceMs: number
}

/** Refresh estimate: the 10th-percentile wall interval, rounded to a common rate. */
export function estimateRefreshHz(intervals: readonly number[]): number | null {
  const sorted = intervals.filter((ms) => ms > 2).sort((a, b) => a - b)
  if (sorted.length < 4) return null
  const hz = 1000 / sorted[Math.floor(sorted.length * 0.1)]
  return Math.round(hz)
}

/** A fixed workload whose duration tracks CPU clock and thermal state. */
export function cpuReference(now: () => number = () => performance.now()): number {
  const start = now()
  let x = 0
  for (let i = 0; i < 200_000; i++) x = (x + Math.sqrt(i * 1.0001)) % 1e6
  if (x < 0) throw new Error('unreachable')
  return now() - start
}

/** Drift verdict over the environment log: clock drift (CPU reference) and changed dimensions. */
export function environmentDrift(samples: readonly EnvironmentSample[]) {
  if (samples.length < 2) return { cpuReferenceDrift: 0, dimensionsChanged: false, hiddenSamples: 0, drifted: false }
  const refs = samples.map((sample) => sample.cpuReferenceMs)
  const min = Math.min(...refs)
  const cpuReferenceDrift = min > 0 ? (Math.max(...refs) - min) / min : 0
  const first = samples[0]
  const dimensionsChanged = samples.some((sample) => sample.canvas.width !== first.canvas.width ||
    sample.canvas.height !== first.canvas.height || sample.devicePixelRatio !== first.devicePixelRatio)
  const hiddenSamples = samples.filter((sample) => sample.visibility === 'hidden').length
  return { cpuReferenceDrift, dimensionsChanged, hiddenSamples,
    drifted: cpuReferenceDrift > DIAGNOSIS_ANALYSIS.followUp.driftShare || dimensionsChanged }
}
