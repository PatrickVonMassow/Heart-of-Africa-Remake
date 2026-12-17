import type { BenchConfig } from '../systems/benchmark'

// F8 starts a fresh scene lifetime for each row, even when React batches
// consecutive entries into the same place or jumps within the travel view.
let revision = 0
let terrain: BenchConfig['terrain']
let onCommit: (() => void) | undefined
const listeners = new Set<() => void>()

export const benchmarkSceneRevision = (): number => revision
export const benchmarkTerrainOverride = (): BenchConfig['terrain'] => terrain

export function subscribeBenchmarkScene(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function resetBenchmarkScene(override: BenchConfig['terrain'], ready: () => void): void {
  terrain = override
  onCommit = ready
  revision++
  for (const listener of listeners) listener()
}

export function benchmarkSceneCommitted(committed: number): void {
  if (committed !== revision) return
  const ready = onCommit
  onCommit = undefined
  ready?.()
}

export function finishBenchmarkScene(): void {
  terrain = undefined
  onCommit = undefined
  revision = 0
  for (const listener of listeners) listener()
}
