// Frees what the renderer keeps for objects that left the travel scene (point 1703).
//
// In three.js r185 a render object is freed only when its MATERIAL is disposed,
// and the material's listener holds the render object, its mesh and geometry.
// Terrain chunks, rivers, lakes and animals share session-long materials, so
// every one that ever left the scene stayed in memory: measured, about 26 meshes
// and 11 MiB of heap per rebuild of the travel view. Disposing the shared
// materials would recompile them; this frees only the draws of detached objects.
import type * as THREE from 'three/webgpu'

/** Frames between sweeps. A rebuilt scene has drawn by then, so it already uses
 *  the pipelines it shares with the old one and nothing recompiles. */
export const DETACHED_DRAW_SWEEP_FRAMES = 30

interface RenderObjectLike { object: THREE.Object3D; dispose(): void; onDispose: (() => void) | null }
interface RenderObjectsLike { createRenderObject?: (...args: unknown[]) => RenderObjectLike }

export class DetachedDrawTracker {
  private readonly draws = new Set<RenderObjectLike>()
  private readonly scene: THREE.Object3D
  private frames = 0
  constructor(scene: THREE.Object3D) { this.scene = scene }

  /** Record the draws created for this scene (three internals, read defensively). */
  attach(renderer: unknown): () => void {
    const objects = (renderer as { _objects?: RenderObjectsLike | null } | null)?._objects
    const original = objects?.createRenderObject
    if (!objects || typeof original !== 'function') return () => {}
    const { draws, scene } = this
    const wrapped = function (this: unknown, ...args: unknown[]): RenderObjectLike {
      const draw = original.apply(this, args)
      // createRenderObject(nodes, geometries, renderer, object, material, scene, …)
      if (args[5] === scene) {
        draws.add(draw)
        const freed = draw.onDispose
        draw.onDispose = () => { draws.delete(draw); freed?.() }
      }
      return draw
    }
    objects.createRenderObject = wrapped
    return () => { if (objects.createRenderObject === wrapped) objects.createRenderObject = original }
  }

  /** Call once per frame; returns how many draws were freed. */
  frame(): number {
    return ++this.frames % DETACHED_DRAW_SWEEP_FRAMES === 0 ? this.sweep() : 0
  }

  sweep(): number {
    let freed = 0
    for (const draw of this.draws) {
      let root: THREE.Object3D = draw.object
      while (root.parent) root = root.parent
      if (root === this.scene) continue
      draw.dispose()
      freed++
    }
    return freed
  }
}

const trackers = new WeakMap<object, DetachedDrawTracker>()

/** One tracker per scene, so a rebuilt travel view frees its predecessor's draws. */
export function detachedDrawTracker(scene: THREE.Object3D): DetachedDrawTracker {
  let tracker = trackers.get(scene)
  if (!tracker) trackers.set(scene, tracker = new DetachedDrawTracker(scene))
  return tracker
}
