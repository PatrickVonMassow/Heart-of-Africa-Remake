// Per-pass GPU breakdown for the F8 render benchmark (point 1549) — the PURE
// half: parsing three's timestamp UIDs, labelling a pass, folding one frame's
// pass durations and aggregating them per report row. Free of three.js, so all
// of it is unit-testable; benchmarkRun.ts feeds it from the live renderer.
//
// WHY: the whole-frame GPU median cannot say WHICH pass grows when a lever is
// switched off (the shadows-off inversion of point 1549 raised the GPU median
// while draws and triangles fell). three's WebGPUTimestampQueryPool already
// times every render pass separately; this keeps that split instead of only
// its sum, so a run on the affected hardware names the growing pass.
//
// three 0.185 UID scheme (Backend.updateTimeStampUID): a render pass is
// `r:<frameCalls>:<renderContextId>:f<frame>`, where frameCalls is the
// 1-based index of the render call within the frame — i.e. the PASS ORDER.
// That call index is the order passes BEGIN, not the order the GPU runs them:
// a nested render (a shadow map updated while the scene pass records) begins
// after its parent but is submitted before it. The pass order is therefore
// the SUBMISSION order, recorded per UID when the backend finishes the pass.
// Render contexts are shared between targets of equal format, so the context
// id is not a pass identity either; the identity is the render-target OBJECT
// (three names every shadow target `ShadowMap`), keyed for the whole run.

/** One render pass of one frame. */
export interface BenchPassSample {
  /** Pass identity, stable across frames: the target's label, `#2`, `#3`… for
   *  further target objects of the same label; `@2`… for a repeat of the same
   *  target within one frame. */
  pass: string
  /** 1-based position in the frame's GPU submission order. */
  call: number
  /** GPU duration of the pass (ms). */
  ms: number
}

/** One pass aggregated over a row's measured frames. */
export interface BenchGpuPass {
  pass: string
  /** 1-based rank in the row's consensus submission order (the report sorts
   *  by it): a pass precedes another when it was submitted first in most of
   *  the frames both ran in; see aggregatePasses. */
  order: number
  /** Measured frames the pass ran in (an intermittent pass runs in fewer). */
  frames: number
  /** Median duration over the frames the pass ran in (ms). */
  median: number
  /** Mean cost PER MEASURED FRAME, absent frames counted as 0 (ms). These
   *  means add up to the mean whole-frame GPU time, so they are the additive
   *  share a lever moves. */
  mean: number
}

interface ParsedRenderUid {
  call: number
  context: number
  frame: number
}

/** Parse a three render-pass timestamp UID; null for compute or foreign UIDs. */
export function parseRenderUid(uid: string): ParsedRenderUid | null {
  const m = /^r:(\d+):(\d+):f(\d+)$/.exec(uid)
  if (!m) return null
  return { call: Number(m[1]), context: Number(m[2]), frame: Number(m[3]) }
}

/** Structural view of a render target — enough for a label, no three import. */
export interface BenchPassTarget {
  name?: string
  texture?: { name?: string } | null
}

/**
 * Human label of a pass from its render target: the target's texture name
 * (three names its own: `ShadowMap`, `output`, `TRAANode.resolve`,
 * `GTAONode.AO`), else the target's name, else `target`; the canvas when the
 * pass renders to the screen.
 */
export function passLabel(target: BenchPassTarget | null | undefined): string {
  if (!target) return 'canvas'
  return target.texture?.name || target.name || 'target'
}

/**
 * The passes of ONE frame in submission order, from the pool's uid→ms map, the
 * uid→identity map recorded when each pass began and the uid→submission-index
 * map recorded when it was submitted (missing → after the submitted ones, by
 * call index). Entries of other frames and non-render UIDs are ignored; a
 * repeat of the same identity within the frame is suffixed `@2`, `@3`….
 */
export function framePasses(
  timestamps: Iterable<readonly [string, number]>,
  labels: ReadonlyMap<string, string>,
  frame: number,
  submitted: ReadonlyMap<string, number> = new Map(),
): BenchPassSample[] {
  return orderedPasses(
    [...timestamps].filter(([uid]) => parseRenderUid(uid)?.frame === frame),
    labels,
    submitted,
  )
}

function orderedPasses(
  timestamps: Iterable<readonly [string, number]>,
  labels: ReadonlyMap<string, string>,
  submitted: ReadonlyMap<string, number>,
): BenchPassSample[] {
  const rows: Array<{ seq: number; call: number; label: string; ms: number }> = []
  for (const [uid, ms] of timestamps) {
    const p = parseRenderUid(uid)
    if (!p || !Number.isFinite(ms)) continue
    rows.push({ seq: submitted.get(uid) ?? Number.POSITIVE_INFINITY, call: p.call, label: labels.get(uid) ?? `pass ${p.call}`, ms })
  }
  rows.sort((a, b) => a.seq - b.seq || a.call - b.call)
  const seen = new Map<string, number>()
  return rows.map((r, i) => {
    const n = (seen.get(r.label) ?? 0) + 1
    seen.set(r.label, n)
    return { pass: n === 1 ? r.label : `${r.label}@${n}`, call: i + 1, ms: r.ms }
  })
}

/**
 * Run-wide pass identity: the label of a render target, and for a SECOND
 * target object carrying the same label `label#2` (then `#3`…), so two shadow
 * maps keep apart however many of them run in a given frame. The canvas has no
 * target object and stays `canvas`.
 */
export function createPassIdentity(): (target: BenchPassTarget | null | undefined) => string {
  const byTarget = new WeakMap<object, string>()
  const perLabel = new Map<string, number>()
  return (target) => {
    if (!target) return passLabel(target)
    const known = byTarget.get(target)
    if (known !== undefined) return known
    const label = passLabel(target)
    const n = (perLabel.get(label) ?? 0) + 1
    perLabel.set(label, n)
    const id = n === 1 ? label : `${label}#${n}`
    byTarget.set(target, id)
    return id
  }
}

/** three's per-type timestamp pool after a resolve (WebGPUTimestampQueryPool). */
export interface BenchTimestampPool {
  /** uid → pass duration (ms); three never prunes it, the recorder clears it. */
  timestamps?: Map<string, number>
  /** Frame numbers of the last resolve, in order. */
  frames?: number[]
}

/** One resolve's outcome: FRESH only when the pool resolved a new frame. */
export type BenchPassTake =
  | { fresh: true; frames: Array<{ frame: number; passes: BenchPassSample[] | null }> }
  | { fresh: false; reason: 'no-pool' | 'stale' }

/** The capture the runner drives from three's hooks (testable without three). */
export interface BenchPassRecorder {
  /** A pass began (inspector.beginRender): remember its identity. */
  begin(uid: string, target: BenchPassTarget | null | undefined): void
  /** A pass was submitted (backend.finishRender): remember its position. */
  submit(uid: string): void
  /** Read every frame in the resolved batch, then clear the pool's map.
   *  Three leaves its previous frame IDs in place on an empty resolve.
   *  A frame with missing submitted passes has a null breakdown. */
  take(pool: BenchTimestampPool | null | undefined): BenchPassTake
}

export function createPassRecorder(): BenchPassRecorder {
  const identity = createPassIdentity()
  const labels = new Map<string, string>()
  const submitted = new Map<string, number>()
  let seq = 0
  let lastFrame: number | null = null
  const prune = (map: Map<string, unknown>, frame: number): void => {
    for (const uid of map.keys()) {
      const p = parseRenderUid(uid)
      if (!p || p.frame <= frame) map.delete(uid)
    }
  }
  return {
    begin(uid, target) {
      labels.set(uid, identity(target))
    },
    submit(uid) {
      submitted.set(uid, ++seq)
    },
    take(pool) {
      const timestamps = pool?.timestamps
      if (!timestamps || !pool?.frames) return { fresh: false, reason: 'no-pool' }
      const latest = latestFrame(pool.frames)
      if (latest === null || latest === lastFrame) return { fresh: false, reason: 'stale' }
      const byFrame = new Map<number, Array<[string, number]>>()
      for (const [uid, ms] of timestamps) {
        const parsed = parseRenderUid(uid)
        if (!parsed) continue
        const entries = byFrame.get(parsed.frame) ?? []
        entries.push([uid, ms])
        byFrame.set(parsed.frame, entries)
      }
      const incomplete = new Set<number>()
      for (const uid of submitted.keys()) {
        const parsed = parseRenderUid(uid)
        if (parsed && !Number.isFinite(timestamps.get(uid))) incomplete.add(parsed.frame)
      }
      const frames = pool.frames
        .filter((frame) => lastFrame === null || frame > lastFrame)
        .map((frame) => ({
          frame,
          passes: incomplete.has(frame) ? null : orderedPasses(byFrame.get(frame) ?? [], labels, submitted),
        }))
      lastFrame = latest
      timestamps.clear()
      prune(labels, latest)
      prune(submitted, latest)
      return { fresh: true, frames }
    },
  }
}

/** The latest frame number among a resolve's frames (three's `pool.frames`). */
export function latestFrame(frames: readonly number[]): number | null {
  return frames.length === 0 ? null : frames[frames.length - 1]
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const s = [...values].sort((a, b) => a - b)
  // The frameStats convention (benchmark.ts): the floor(n/2) element.
  return s[Math.floor(s.length / 2)]
}

/**
 * Aggregate a row's measured frames into one entry per pass, in CONSENSUS
 * submission order. Positions are only comparable within one frame: averaging
 * them over frames where an intermittent pass is missing can invert two passes
 * that always ran in the same order together. So a pass precedes another when
 * it came first in most frames both ran in; passes are emitted in that
 * precedence (Kahn's order), ties and passes that never met by mean position,
 * then name. A precedence cycle (unequal frame orders) is broken inside a
 * source cycle at its pass with the lowest mean position, so no precedence
 * from outside the cycle is reversed. Empty input → empty list.
 */
export function aggregatePasses(frames: readonly (readonly BenchPassSample[])[]): BenchGpuPass[] {
  const byPass = new Map<string, { ms: number[]; calls: number[] }>()
  // before.get(a).get(b): frames in which a was submitted before b.
  const before = new Map<string, Map<string, number>>()
  for (const frame of frames) {
    for (const s of frame) {
      const e = byPass.get(s.pass) ?? { ms: [], calls: [] }
      e.ms.push(s.ms)
      e.calls.push(s.call)
      byPass.set(s.pass, e)
    }
    for (const a of frame) {
      for (const b of frame) {
        if (a.call >= b.call) continue
        const m = before.get(a.pass) ?? new Map<string, number>()
        m.set(b.pass, (m.get(b.pass) ?? 0) + 1)
        before.set(a.pass, m)
      }
    }
  }
  const meanPos = (pass: string): number => {
    const calls = byPass.get(pass)!.calls
    return calls.reduce((a, b) => a + b, 0) / calls.length
  }
  const wins = (a: string, b: string): boolean => (before.get(a)?.get(b) ?? 0) > (before.get(b)?.get(a) ?? 0)
  const byPosition = (a: string, b: string): number => meanPos(a) - meanPos(b) || a.localeCompare(b)
  const remaining = new Set(byPass.keys())
  const ordered: string[] = []
  // Passes reachable from `from` along precedence edges within `pool`.
  const reach = (from: string, pool: readonly string[]): Set<string> => {
    const seen = new Set<string>([from])
    const stack = [from]
    while (stack.length > 0) {
      const a = stack.pop()!
      for (const b of pool) if (!seen.has(b) && wins(a, b)) (seen.add(b), stack.push(b))
    }
    return seen
  }
  while (remaining.size > 0) {
    const pool = [...remaining]
    const free = pool.filter((p) => !pool.some((q) => q !== p && wins(q, p)))
    // Stuck on a cycle: break it inside a SOURCE component — a pass that can
    // reach every pass reaching it — so no edge into the component is reversed.
    // Reachability is built only then, so an acyclic row never pays for it.
    const inSourceComponent = (): string[] => {
      const reaches = new Map(pool.map((p) => [p, reach(p, pool)] as const))
      return pool.filter((p) => pool.every((q) => !reaches.get(q)!.has(p) || reaches.get(p)!.has(q)))
    }
    const next = (free.length > 0 ? free : inSourceComponent()).sort(byPosition)[0]
    ordered.push(next)
    remaining.delete(next)
  }
  const n = frames.length
  return ordered.map((pass, i) => {
    const e = byPass.get(pass)!
    return {
      pass,
      order: i + 1,
      frames: e.ms.length,
      median: median(e.ms),
      mean: n > 0 ? e.ms.reduce((a, b) => a + b, 0) / n : 0,
    }
  })
}

/** A row's breakdown: the measured frames it covers and its passes. */
export interface BenchGpuPassBreakdown {
  /** Measured frames whose passes were resolved (the mean's denominator). */
  frames: number
  /** Measured frames that resolved a GPU total but no single pass — a broken
   *  capture, kept visible instead of silently lowering every mean. */
  emptyFrames: number
  passes: BenchGpuPass[]
}

/** Build a row's breakdown from its measured frames; null without frames. */
export function passBreakdown(frames: readonly (readonly BenchPassSample[])[]): BenchGpuPassBreakdown | null {
  if (frames.length === 0) return null
  return { frames: frames.length, emptyFrames: frames.filter((f) => f.length === 0).length, passes: aggregatePasses(frames) }
}

/** Report-level availability of the breakdown — flagged, never faked. */
export interface BenchGpuPassTiming {
  available: boolean
  reason: string
}

/** The row fields the digest reads (a structural subset of BenchRow). */
interface PassRow {
  config: string
  phase: string
  gpuPasses?: BenchGpuPassBreakdown | null
}

/** `ShadowMap 3.21 (75/150)` — mean per measured frame, plus the frames it ran
 *  in when that is not every one. */
export function formatPass(p: BenchGpuPass, measuredFrames: number): string {
  const share = p.frames < measuredFrames ? ` (${p.frames}/${measuredFrames})` : ''
  return `${p.pass} ${p.mean.toFixed(2)}${share}`
}

/**
 * Digest lines of the breakdown: one line per row, the passes in pass order
 * with their mean ms per measured frame. Unavailable → one line saying why;
 * an older report without the field → nothing.
 */
export function gpuPassSummaryLines(timing: BenchGpuPassTiming | undefined, rows: readonly PassRow[]): string[] {
  if (!timing) return []
  if (!timing.available) return ['', `GPU PASS BREAKDOWN: unavailable — ${timing.reason}`]
  const lines = ['', 'GPU PASS BREAKDOWN — mean ms per measured frame, in pass order (frames ran/measured where fewer):']
  for (const r of rows) {
    const b = r.gpuPasses
    const body = b && b.passes.length > 0 ? b.passes.map((p) => formatPass(p, b.frames)).join(' | ') : 'n/a'
    const empty = b && b.emptyFrames > 0 ? ` — ${b.emptyFrames}/${b.frames} frames without passes` : ''
    lines.push(`  ${r.config} / ${r.phase}: ${body}${empty}`)
  }
  return lines
}
