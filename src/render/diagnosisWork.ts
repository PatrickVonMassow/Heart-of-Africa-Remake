import type { WebGPURenderer } from 'three/webgpu'

export interface DiagnosisWork {
  /** Draws as reported by the renderer, including auxiliary passes. */
  draws: number
  /** Submitted instances across instanced draws and auxiliary passes. */
  instances: number | null
  /** Peak terrain jobs waiting or in progress on any sampled frame. */
  buildBacklog: number | null
  /** Sampled frames on which the main thread stepped the build queue. */
  buildFrames: number | null
}

let terrainCapture: ((backlog: number, stepped: boolean) => void) | null = null
let prepareTerrain: (() => void) | null = null

export function observeDiagnosisTerrain(prepare: () => void): () => void {
  prepareTerrain = prepare
  return () => { if (prepareTerrain === prepare) prepareTerrain = null }
}

export function prepareDiagnosisTerrain(): void {
  prepareTerrain?.()
}

export function recordDiagnosisTerrain(backlog: number, stepped: boolean): void {
  terrainCapture?.(backlog, stepped)
}

export function captureDiagnosisWork(info: WebGPURenderer['info']) {
  const update = info.update
  let instances = 0
  let lastInstances = 0
  let buildBacklog: number | null = null
  let buildFrames: number | null = null
  if (typeof update === 'function') {
    info.update = function (object, count, instanceCount) {
      if ('isInstancedMesh' in object) instances += instanceCount
      return update.call(this, object, count, instanceCount)
    }
  }
  terrainCapture = (backlog, stepped) => {
    buildBacklog = Math.max(buildBacklog ?? 0, backlog)
    buildFrames = (buildFrames ?? 0) + Number(stepped)
  }
  return {
    endFrame() {
      lastInstances = instances
      instances = 0
    },
    read(draws: number): DiagnosisWork {
      return { draws, instances: typeof update === 'function' ? lastInstances : null, buildBacklog, buildFrames }
    },
    stop() {
      if (typeof update === 'function') info.update = update
      terrainCapture = null
    },
  }
}
