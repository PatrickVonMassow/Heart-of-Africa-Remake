import * as THREE from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'
import { DETACHED_DRAW_SWEEP_FRAMES, DetachedDrawTracker, detachedDrawTracker } from './detachedDraws'

function stage() {
  const scene = new THREE.Scene()
  const released = vi.fn()
  const objects = {
    createRenderObject: (...args: unknown[]) => ({
      object: args[3] as THREE.Object3D,
      onDispose: () => released(args[3]),
      dispose() { this.onDispose() },
    }),
  }
  const draw = (object: THREE.Object3D, into: THREE.Object3D = scene) =>
    objects.createRenderObject(null, null, null, object, null, into)
  return { scene, released, objects, draw, tracker: new DetachedDrawTracker(scene) }
}

describe('draws of objects that left the travel scene (point 1703)', () => {
  it('frees a detached subtree once and keeps what is still in the scene', () => {
    const { scene, released, objects, draw, tracker } = stage()
    tracker.attach({ _objects: objects })
    const group = new THREE.Group(); const gone = new THREE.Mesh(); const kept = new THREE.Mesh()
    scene.add(group.add(gone), kept)
    draw(gone); draw(kept)
    expect(tracker.sweep()).toBe(0)
    scene.remove(group)
    expect(tracker.sweep()).toBe(1)
    expect(released.mock.calls).toEqual([[gone]])
    expect(tracker.sweep()).toBe(0)
  })

  it('leaves other scenes alone and forgets a draw the renderer freed itself', () => {
    const { objects, draw, tracker, released } = stage()
    tracker.attach({ _objects: objects })
    draw(new THREE.Mesh(), new THREE.Scene())
    draw(new THREE.Mesh()).dispose()
    expect(released).toHaveBeenCalledTimes(1)
    expect(tracker.sweep()).toBe(0)
  })

  it('frees the draws of a former mount, sweeps on its interval, and restores the renderer', () => {
    const { scene, objects, draw } = stage()
    const original = objects.createRenderObject
    const tracker = detachedDrawTracker(scene)
    const detach = tracker.attach({ _objects: objects })
    draw(new THREE.Mesh())
    detach()
    expect(objects.createRenderObject).toBe(original)
    const next = detachedDrawTracker(scene)
    const freed = Array.from({ length: DETACHED_DRAW_SWEEP_FRAMES }, () => next.frame())
    expect(freed.at(-1)).toBe(1)
    expect(freed.slice(0, -1).every((n) => n === 0)).toBe(true)
    expect(() => next.attach(null)()).not.toThrow()
  })
})
