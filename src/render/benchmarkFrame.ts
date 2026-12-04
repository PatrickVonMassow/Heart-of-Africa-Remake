/** CPU phase boundaries observed only during sampled F8 travel frames. */
export interface BenchCpuBoundaries {
  sceneStartedAt?: number
  postStartedAt?: number
}

let observed: BenchCpuBoundaries | null = null

export function observeBenchmarkCpuFrame(frame: BenchCpuBoundaries | null): void {
  observed = frame
}

export function markBenchmarkSceneStart(): void {
  if (observed) observed.sceneStartedAt = performance.now()
}

export function markBenchmarkPostStart(): void {
  if (observed) observed.postStartedAt = performance.now()
}
