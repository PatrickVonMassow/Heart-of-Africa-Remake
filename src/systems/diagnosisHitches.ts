import { RenderTarget } from 'three/webgpu'
import { watchProgramBuilds } from '../render/programBuildWatch'
import type { DiagnosisRecovery } from './diagnosisRecovery'
import { DIAGNOSIS_GAP_MS, type DiagnosisGap, type DiagnosisPosition } from './presetDiagnosis'

const MAX_DIAGNOSIS_GAPS = 128
export const DIAGNOSIS_SCRIPT_GAP_LIMIT = 32

export function capDiagnosisGaps(recovery: DiagnosisRecovery): void {
  recovery.gapCount ??= recovery.gaps.length
  if (recovery.gaps.length <= MAX_DIAGNOSIS_GAPS) return
  const largest = new Set([...recovery.gaps].sort((a, b) => b.ms - a.ms).slice(0, MAX_DIAGNOSIS_GAPS))
  recovery.gaps = recovery.gaps.filter((gap) => largest.has(gap))
}

export function retainDiagnosisGap(recovery: DiagnosisRecovery, gap: DiagnosisGap): boolean {
  const { gaps } = recovery
  recovery.gapCount = (recovery.gapCount ?? gaps.length) + 1
  if (gaps.length >= MAX_DIAGNOSIS_GAPS) {
    const smallest = gaps.reduce((index, entry, i) => entry.ms < gaps[index].ms ? i : index, 0)
    if (gap.ms <= gaps[smallest].ms) return false
    gaps.splice(smallest, 1)
  }
  gaps.push(gap)
  return true
}

export interface DiagnosisLoaf {
  startTime: number
  duration: number
  blockingDuration: number
  scripts: Array<{
    startTime: number
    duration: number
    sourceURL?: string
    sourceFunctionName?: string
    invoker?: string
  }>
}

interface HitchSignals {
  cpuMs: number | null
  gpuMs: number | null
  loaf: DiagnosisLoaf[] | null
  compiled?: boolean
}

export function classifyDiagnosisGap(ms: number, signals: HitchSignals): NonNullable<DiagnosisGap['attribution']> {
  const { cpuMs, gpuMs, loaf } = signals
  const cpu = Math.max(cpuMs ?? 0, ...(loaf ?? []).map((entry) => entry.blockingDuration))
  const gpu = gpuMs ?? 0
  if (cpu >= ms * 0.5 || gpu >= ms * 0.5) {
    return { cause: cpu >= gpu ? 'cpu' : 'gpu', reason: 'Dominant measured work accounts for at least half the interval' }
  }
  if (signals.compiled) return { cause: 'pipeline-compile', reason: 'A pipeline or shader program was built in the interval' }
  const missing = [cpuMs === null ? 'CPU frame timing' : '', gpuMs === null ? 'per-frame GPU timestamp' : '',
    loaf === null ? 'Long Animation Frame API' : ''].filter(Boolean)
  if (missing.length) return { cause: 'indeterminate', reason: `Missing ${missing.join(', ')}` }
  return { cause: 'presentation', reason: 'CPU, GPU and long-animation-frame work leave most of the interval unexplained' }
}

interface LoafEntry extends PerformanceEntry {
  blockingDuration: number
  scripts: DiagnosisLoaf['scripts']
}

interface HitchFrame {
  at: number
  cpuMs: number
  rendererFrame: number
  resize: boolean
  compile: boolean
}

/** Pipeline creations seen since the capture began; a frame whose count moved compiled. */
let pipelineBuilds = 0
export function diagnosisPipelineBuilds(): number {
  return pipelineBuilds
}

export function captureDiagnosisHitches(
  renderer: unknown, append: (gap: DiagnosisGap) => boolean, retainScripts: () => boolean = () => true,
  tally: (cause: NonNullable<DiagnosisGap['attribution']>['cause']) => void = () => {},
) {
  let resized = false
  let compiled = false
  let last: (HitchFrame & { position: DiagnosisPosition; frame: number }) | undefined
  let lastIntervalEnd = 0
  let observer: PerformanceObserver | null = null
  let entries: DiagnosisLoaf[] = []
  const pending: Array<{ gap: DiagnosisGap; from: number; to: number; frame: number | null }> = []
  const copy = (records: readonly PerformanceEntry[]) => {
    for (const record of records) {
      const entry = record as LoafEntry
      entries.push({
        startTime: entry.startTime, duration: entry.duration, blockingDuration: entry.blockingDuration,
        scripts: Array.from(entry.scripts ?? []).slice(0, 6).map((script) => ({
          startTime: script.startTime, duration: script.duration, sourceURL: script.sourceURL?.slice(0, 240),
          sourceFunctionName: script.sourceFunctionName?.slice(0, 120), invoker: script.invoker?.slice(0, 120),
        })),
      })
    }
    entries = entries.slice(-120)
  }
  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
    try {
      observer = new PerformanceObserver((list) => copy(list.getEntries()))
      observer.observe({ type: 'long-animation-frame' })
    } catch {
      observer = null
    }
  }

  const targetSetSize = RenderTarget.prototype.setSize
  RenderTarget.prototype.setSize = function (width, height, depth) {
    if (this.width !== width || this.height !== height || this.depth !== (depth ?? 1)) resized = true
    return targetSetSize.call(this, width, height, depth)
  }
  const hooks: Array<() => void> = []
  const watch = (owner: object | undefined, name: string, mark: () => void, canvas?: { width: number; height: number }) => {
    const target = owner as Record<string, unknown> | undefined
    const original = target?.[name]
    if (!target || typeof original !== 'function') return
    const own = Object.hasOwn(target, name)
    target[name] = function (this: unknown, ...args: unknown[]) {
      const width = canvas?.width
      const height = canvas?.height
      if (!canvas) mark()
      const result = original.apply(this, args)
      if (canvas && (canvas.width !== width || canvas.height !== height)) mark()
      return result
    }
    hooks.push(() => {
      if (own) target[name] = original
      else delete target[name]
    })
  }
  const { domElement: canvas, backend } = renderer as { domElement?: { width: number; height: number }; backend?: object }
  // Shadow and post passes restore the same pixel ratio every frame. Only
  // a changed drawing buffer is evidence of a canvas resize.
  if (canvas) {
    const markResize = () => { resized = true }
    watch(renderer as object, 'setSize', markResize, canvas)
    watch(renderer as object, 'setPixelRatio', markResize, canvas)
  }
  const markCompiled = () => {
    compiled = true
    pipelineBuilds++
  }
  watch(backend, 'createRenderPipeline', markCompiled)
  watch(backend, 'createComputePipeline', markCompiled)
  const unwatchNodes = watchProgramBuilds(renderer, markCompiled)

  const reconcile = (gpu: (frame: number) => number | null) => {
    if (observer) copy(observer.takeRecords())
    for (const { gap, from, to, frame } of pending.splice(0)) {
      gap.gpuMs = frame !== null ? gpu(frame) : null
      gap.loaf = observer ? entries.filter((entry) => entry.startTime < to && entry.startTime + entry.duration > from)
        .slice(0, 8).map((entry) => gap.loafScriptsOmitted ? { ...entry, scripts: [] } : entry) : null
      gap.attribution = classifyDiagnosisGap(gap.ms, { cpuMs: gap.cpuMs ?? null, gpuMs: gap.gpuMs, loaf: gap.loaf,
        compiled: gap.compiled === true })
      tally(gap.attribution.cause)
    }
  }

  return {
    observe(position: DiagnosisPosition, frame: number, ms: number, measurement?: Omit<HitchFrame, 'resize' | 'compile'>) {
      const end = measurement?.at ?? performance.now()
      if (last && ms > DIAGNOSIS_GAP_MS && end > lastIntervalEnd) {
        const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
        const gap: DiagnosisGap = {
          ...last.position, frame: last.frame, ms, cpuMs: last.cpuMs, gpuMs: null, heapBytes: heap?.usedJSHeapSize ?? null,
          resized: last.resize || resized, compiled: last.compile || compiled, loaf: null,
        }
        if (!retainScripts()) gap.loafScriptsOmitted = true
        // A gap the detail cap drops is still attributed and counted by cause.
        append(gap)
        pending.push({ gap, from: last.at, to: end, frame: last.rendererFrame })
        lastIntervalEnd = end
      }
      last = measurement ? { ...measurement, position, frame, resize: resized, compile: compiled } : undefined
      resized = false
      compiled = false
    },
    reconcile,
    stop() {
      reconcile(() => null)
      observer?.disconnect()
      RenderTarget.prototype.setSize = targetSetSize
      unwatchNodes?.()
      for (const restore of hooks) restore()
    },
  }
}
