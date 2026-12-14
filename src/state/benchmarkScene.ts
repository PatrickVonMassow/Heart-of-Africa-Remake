import type { BenchConfig } from '../systems/benchmark'

// F8 starts a fresh scene lifetime for each row, even when React batches
// consecutive entries into the same place or jumps within the travel view.
let revision = 0
let terrain: BenchConfig['terrain']
const listeners = new Set<() => void>()

export const benchmarkSceneRevision = (): number => revision
export const benchmarkTerrainOverride = (): BenchConfig['terrain'] => terrain

export function subscribeBenchmarkScene(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function resetBenchmarkScene(override: BenchConfig['terrain']): void {
  terrain = override
  revision++
  for (const listener of listeners) listener()
}

export function finishBenchmarkScene(): void {
  terrain = undefined
  revision = 0
  for (const listener of listeners) listener()
}
