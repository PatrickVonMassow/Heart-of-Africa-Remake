import { DIAGNOSIS_ANALYSIS } from '../config/balance'

/**
 * Spike attribution for ordinary slow frames (Shift+F8). One measured frame is
 * split into the time its sources explain; whatever they leave is reported as
 * unattributed, never folded into a named bucket.
 */
export interface AttributionFrame {
  /** Wall interval from this frame's start to the next one's. */
  intervalMs: number
  /** CPU time inside the frame callback. */
  cpuMs: number
  /** Renderer boundaries: game systems before the scene draw, then scene and post submission. */
  updateMs: number | null
  submitMs: number | null
  /** GPU time per pass of this frame, null without timestamps. */
  gpuPasses: ReadonlyArray<{ name: string; ms: number }> | null
  /** JS heap change over the frame, bytes; null where the browser exposes no heap. */
  heapDeltaBytes: number | null
  /** Time the diagnosis spent in its own hooks during this frame. */
  overheadMs: number
  /** A pipeline or shader program was built during this frame. */
  compiled?: boolean
}

/** Frame-interval time not covered by CPU or GPU work, split by its evidence (item B2). */
export interface UncoveredSplit {
  gcHeapMs: number
  pipelineCompileMs: number
  presentationWaitMs: number
  unattributedMs: number
}

export type AttributionCause = 'game-system' | 'render-submit' | 'gpu-pass' | 'frame-interval' | 'heap-gc' | 'pipeline-compile' | 'unattributed'

export interface FrameAttribution {
  costMs: number
  cause: AttributionCause
  gameSystemMs: number | null
  renderSubmitMs: number | null
  gpuMs: number | null
  gpuPass: { name: string; ms: number } | null
  /** Interval time beyond the frame's CPU and GPU work: scheduling and presentation. */
  frameIntervalMs: number
  gc: boolean
  heapDeltaBytes: number | null
  /** CPU time outside the renderer boundaries and the diagnosis hooks. */
  unattributedMs: number
  overheadMs: number
  uncovered: UncoveredSplit
}

/** GC evidence takes the whole uncovered time, then a compile; otherwise up to
 *  one refresh is presentation wait and the remainder stays unattributed. */
export function splitUncovered(frameIntervalMs: number, gc: boolean, compiled: boolean): UncoveredSplit {
  const none = { gcHeapMs: 0, pipelineCompileMs: 0, presentationWaitMs: 0, unattributedMs: 0 }
  if (frameIntervalMs <= 0) return none
  if (gc) return { ...none, gcHeapMs: frameIntervalMs }
  if (compiled) return { ...none, pipelineCompileMs: frameIntervalMs }
  const presentationWaitMs = Math.min(frameIntervalMs, DIAGNOSIS_ANALYSIS.presentationWaitMaxMs)
  return { ...none, presentationWaitMs, unattributedMs: frameIntervalMs - presentationWaitMs }
}

const pos = (ms: number) => Math.max(0, ms)

export function attributeFrame(frame: AttributionFrame): FrameAttribution {
  const gpuMs = frame.gpuPasses ? frame.gpuPasses.reduce((total, pass) => total + pass.ms, 0) : null
  const gpuPass = frame.gpuPasses?.reduce<{ name: string; ms: number } | null>(
    (top, pass) => top === null || pass.ms > top.ms ? { name: pass.name, ms: pass.ms } : top, null) ?? null
  const costMs = Math.max(frame.cpuMs, gpuMs ?? 0)
  const explainedCpu = (frame.updateMs ?? 0) + (frame.submitMs ?? 0) + frame.overheadMs
  const unattributedMs = frame.updateMs === null && frame.submitMs === null
    ? pos(frame.cpuMs - frame.overheadMs) : pos(frame.cpuMs - explainedCpu)
  const frameIntervalMs = pos(frame.intervalMs - costMs)
  const gc = frame.heapDeltaBytes !== null && -frame.heapDeltaBytes >= DIAGNOSIS_ANALYSIS.gcDropBytes
  const candidates: Array<[AttributionCause, number]> = [
    ['game-system', frame.updateMs ?? 0],
    ['render-submit', frame.submitMs ?? 0],
    // GPU time explains the frame only where it exceeds the CPU time it overlaps.
    ['gpu-pass', pos((gpuMs ?? 0) - frame.cpuMs)],
    ['frame-interval', frameIntervalMs],
    ['unattributed', unattributedMs],
  ]
  const [top, topMs] = candidates.reduce((best, entry) => entry[1] > best[1] ? entry : best)
  let cause: AttributionCause = top
  // A collection shows up as unexplained CPU or interval time; with GC evidence it is named.
  if (gc && (cause === 'unattributed' || cause === 'frame-interval')) cause = 'heap-gc'
  else if (frame.compiled && (cause === 'unattributed' || cause === 'frame-interval')) cause = 'pipeline-compile'
  if (topMs <= 0) cause = 'unattributed'
  return {
    costMs, cause, gameSystemMs: frame.updateMs, renderSubmitMs: frame.submitMs, gpuMs, gpuPass,
    frameIntervalMs, gc, heapDeltaBytes: frame.heapDeltaBytes, unattributedMs, overheadMs: frame.overheadMs,
    uncovered: splitUncovered(frameIntervalMs, gc, frame.compiled === true),
  }
}

export interface AttributionSummary {
  frames: number
  slowFrames: number
  thresholdMs: number
  byCause: Partial<Record<AttributionCause, number>>
  /** Mean ms per source over the slow frames. */
  meanMs: { gameSystem: number | null; renderSubmit: number | null; gpu: number | null; frameInterval: number; unattributed: number }
  topGpuPasses: Array<{ name: string; frames: number }>
  gcFrames: number
  /** Unattributed time as a share of the slow frames' total interval. */
  unattributedShare: number
  /** Median diagnosis hook time per frame over all frames. */
  overheadMedianMs: number
  /** Mean uncovered interval ms per frame over ALL frames, split by evidence. */
  uncoveredMeanMs: UncoveredSplit
  /** Frames on which a pipeline or shader program was built. */
  compileFrames: number
}

const microMean = (values: readonly number[]) => Math.round((meanOf(values) ?? 0) * 1000) / 1000
const meanOf = (values: readonly number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

export function summarizeAttribution(frames: readonly AttributionFrame[], thresholdMs: number): AttributionSummary {
  const attributed = frames.map(attributeFrame)
  const slow = attributed.filter((frame, i) => Math.max(frame.costMs, frames[i].intervalMs) > thresholdMs)
  const slowInputs = frames.filter((frame, i) => Math.max(attributed[i].costMs, frame.intervalMs) > thresholdMs)
  const byCause: AttributionSummary['byCause'] = {}
  for (const frame of slow) byCause[frame.cause] = (byCause[frame.cause] ?? 0) + 1
  const passes = new Map<string, number>()
  for (const frame of slow) if (frame.gpuPass) passes.set(frame.gpuPass.name, (passes.get(frame.gpuPass.name) ?? 0) + 1)
  const sortedOverhead = frames.map((frame) => frame.overheadMs).sort((a, b) => a - b)
  const totalInterval = slowInputs.reduce((total, frame) => total + frame.intervalMs, 0)
  const unattributed = slow.reduce((total, frame) => total + frame.unattributedMs, 0)
  const nonNull = (values: ReadonlyArray<number | null>) => values.filter((value): value is number => value !== null)
  return {
    frames: frames.length,
    slowFrames: slow.length,
    thresholdMs,
    byCause,
    meanMs: {
      gameSystem: meanOf(nonNull(slow.map((frame) => frame.gameSystemMs))),
      renderSubmit: meanOf(nonNull(slow.map((frame) => frame.renderSubmitMs))),
      gpu: meanOf(nonNull(slow.map((frame) => frame.gpuMs))),
      frameInterval: meanOf(slow.map((frame) => frame.frameIntervalMs)) ?? 0,
      unattributed: meanOf(slow.map((frame) => frame.unattributedMs)) ?? 0,
    },
    topGpuPasses: [...passes].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => ({ name, frames: count })),
    gcFrames: slow.filter((frame) => frame.gc).length,
    unattributedShare: totalInterval > 0 ? unattributed / totalInterval : 0,
    overheadMedianMs: sortedOverhead.length ? sortedOverhead[Math.floor(sortedOverhead.length / 2)] : 0,
    uncoveredMeanMs: {
      gcHeapMs: microMean(attributed.map((frame) => frame.uncovered.gcHeapMs)),
      pipelineCompileMs: microMean(attributed.map((frame) => frame.uncovered.pipelineCompileMs)),
      presentationWaitMs: microMean(attributed.map((frame) => frame.uncovered.presentationWaitMs)),
      unattributedMs: microMean(attributed.map((frame) => frame.uncovered.unattributedMs)),
    },
    compileFrames: frames.filter((frame) => frame.compiled).length,
  }
}

/** The hitch (frame gap) signals the runner already keeps per gap. */
export interface HitchEvidence {
  ms: number
  preset: string
  phase: string
  probe: string
  attribution?: { cause: 'cpu' | 'gpu' | 'pipeline-compile' | 'presentation' | 'indeterminate'; reason: string }
  compiled?: boolean
  resized?: boolean
  heapBytes?: number | null
  loaf?: ReadonlyArray<{ scripts: ReadonlyArray<{ sourceFunctionName?: string; sourceURL?: string }> }> | null
}

/** The class of fix a hitch's cause points to; the first four never change the picture. */
export type HitchFixClass = 'pipeline-precompile' | 'spread-frame-work' | 'gc-allocation' | 'streaming-off-frame' |
  'gpu-quality' | 'unknown'

export const INVISIBLE_HITCH_FIXES: readonly HitchFixClass[] = ['pipeline-precompile', 'spread-frame-work', 'gc-allocation', 'streaming-off-frame']

export interface HitchCause {
  ms: number
  preset: string
  phase: string
  probe: string
  cause: string
  fix: HitchFixClass
  invisibleFix: boolean
  evidence: string
}

/** Every hitch gets a named cause and the fix class it points to. */
export function attributeHitch(hitch: HitchEvidence): HitchCause {
  const base = { ms: hitch.ms, preset: hitch.preset, phase: hitch.phase, probe: hitch.probe }
  const scripts = (hitch.loaf ?? []).flatMap((entry) => entry.scripts)
    .map((script) => script.sourceFunctionName || script.sourceURL || '').filter(Boolean)
  const make = (cause: string, fix: HitchFixClass, evidence: string): HitchCause =>
    ({ ...base, cause, fix, invisibleFix: INVISIBLE_HITCH_FIXES.includes(fix), evidence })
  if (hitch.compiled || hitch.attribution?.cause === 'pipeline-compile') return make('pipeline compile', 'pipeline-precompile', 'A render or compute pipeline was created inside the gap')
  if (hitch.resized) return make('render-target resize', 'streaming-off-frame', 'A render target or the canvas was resized inside the gap')
  const kind = hitch.attribution?.cause
  if (kind === 'gpu') return make('GPU work', 'gpu-quality', hitch.attribution?.reason ?? 'GPU time dominates')
  if (kind === 'cpu') {
    return make('CPU work', 'spread-frame-work', scripts.length ? `Long scripts: ${scripts.slice(0, 3).join(', ')}` : hitch.attribution?.reason ?? 'CPU time dominates')
  }
  if (kind === 'presentation') {
    return make('presentation or scheduling', 'unknown', hitch.attribution?.reason ?? 'Unexplained interval')
  }
  return make('indeterminate', 'unknown', hitch.attribution?.reason ?? 'No hitch signal was recorded')
}

export interface LeverHitchReading {
  probe: string
  hitches: number
  /** Whether the lever leaves the picture unchanged (no visible quality cost). */
  invisible: boolean
  /** Names of the still pictures that prove the comparison. */
  stills: readonly string[]
}

export interface HitchFixMark {
  probe: string
  baselineHitches: number
  leverHitches: number
  /** Removes hitches without a visible change: applies to the preset directly. */
  invisibleFix: boolean
  /** Removes hitches only at a visible cost: needs the user's OK before a preset gets it. */
  needsUserOk: boolean
  stills: readonly string[]
}

/** Levers that remove hitches against the baseline, marked by whether the picture changes. */
export function markHitchFixes(baselineHitches: number, levers: readonly LeverHitchReading[]): HitchFixMark[] {
  return levers.filter((lever) => lever.hitches < baselineHitches).map((lever) => ({
    probe: lever.probe,
    baselineHitches,
    leverHitches: lever.hitches,
    invisibleFix: lever.invisible,
    needsUserOk: !lever.invisible,
    stills: lever.stills,
  }))
}
