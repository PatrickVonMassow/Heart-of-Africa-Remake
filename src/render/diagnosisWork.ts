import type { WebGPURenderer } from 'three/webgpu'

import { diagnosisSceneGroup } from '../systems/diagnosisGroups'

/** Draws and triangles of one scene group in the last sampled frame. */
export interface GroupWork {
  draws: number
  triangles: number
}

export interface DiagnosisWork {
  /** Draws as reported by the renderer, including auxiliary passes. */
  draws: number
  /** Submitted instances across instanced draws and auxiliary passes. */
  instances: number | null
  /** Peak terrain jobs waiting or in progress on any sampled frame. */
  buildBacklog: number | null
  /** Sampled frames on which the main thread stepped the build queue. */
  buildFrames: number | null
  /** Per scene group, every pass included (item B2); null without the renderer hook. */
  groups: Record<string, GroupWork> | null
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
  let groups: Record<string, GroupWork> = {}
  let lastGroups: Record<string, GroupWork> = {}
  let buildBacklog: number | null = null
  let buildFrames: number | null = null
  if (typeof update === 'function') {
    info.update = function (object, count, instanceCount) {
      if ('isInstancedMesh' in object) instances += instanceCount
      const row = (groups[diagnosisSceneGroup(object)] ??= { draws: 0, triangles: 0 })
      row.draws++
      // The renderer's own triangle rule: meshes and sprites only.
      if ((object as { isMesh?: boolean }).isMesh || (object as { isSprite?: boolean }).isSprite) {
        row.triangles += Math.round(instanceCount * (count / 3))
      }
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
      lastGroups = groups
      groups = {}
    },
    read(draws: number): DiagnosisWork {
      return { draws, instances: typeof update === 'function' ? lastInstances : null, buildBacklog, buildFrames,
        groups: typeof update === 'function' ? lastGroups : null }
    },
    stop() {
      if (typeof update === 'function') info.update = update
      terrainCapture = null
    },
  }
}
