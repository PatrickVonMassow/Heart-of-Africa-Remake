import { RenderTarget } from 'three/webgpu'
import { watchProgramBuilds } from '../render/programBuildWatch'
import { DIAGNOSIS_GAP_MS, type DiagnosisGap, type DiagnosisPosition } from './lowDiagnosis'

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
}

export function classifyDiagnosisGap(ms: number, signals: HitchSignals): NonNullable<DiagnosisGap['attribution']> {
  const { cpuMs, gpuMs, loaf } = signals
  const cpu = Math.max(cpuMs ?? 0, ...(loaf ?? []).map((entry) => entry.blockingDuration))
  const gpu = gpuMs ?? 0
  if (cpu >= ms * 0.5 || gpu >= ms * 0.5) {
    return { cause: cpu >= gpu ? 'cpu' : 'gpu', reason: 'Dominant measured work accounts for at least half the interval' }
  }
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

export function captureDiagnosisHitches(
  renderer: unknown, append: (gap: DiagnosisGap) => void, retainScripts: () => boolean = () => true,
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
  const watch = (owner: object | undefined, name: string, mark: () => void) => {
    const target = owner as Record<string, unknown> | undefined
    const original = target?.[name]
    if (!target || typeof original !== 'function') return
    const own = Object.hasOwn(target, name)
    target[name] = function (this: unknown, ...args: unknown[]) {
      mark()
      return original.apply(this, args)
    }
    hooks.push(() => {
      if (own) target[name] = original
      else delete target[name]
    })
  }
  watch(renderer as object, 'setSize', () => { resized = true })
  watch(renderer as object, 'setPixelRatio', () => { resized = true })
  watch((renderer as { backend?: object }).backend, 'createRenderPipeline', () => { compiled = true })
  watch((renderer as { backend?: object }).backend, 'createComputePipeline', () => { compiled = true })
  const unwatchNodes = watchProgramBuilds(renderer, () => { compiled = true })

  const reconcile = (gpu: (frame: number) => number | null) => {
    if (observer) copy(observer.takeRecords())
    for (const { gap, from, to, frame } of pending.splice(0)) {
      gap.gpuMs = frame !== null ? gpu(frame) : null
      gap.loaf = observer ? entries.filter((entry) => entry.startTime < to && entry.startTime + entry.duration > from)
        .slice(0, 8).map((entry) => gap.loafScriptsOmitted ? { ...entry, scripts: [] } : entry) : null
      gap.attribution = classifyDiagnosisGap(gap.ms, { cpuMs: gap.cpuMs ?? null, gpuMs: gap.gpuMs, loaf: gap.loaf })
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
