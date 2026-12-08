import * as THREE from 'three'
import { describe, it, expect, vi } from 'vitest'
import { overheadCamera, OVERHEAD_PITCH_DEG, garmentFigureSubject } from './garmentOverhead.mjs'

describe('overheadCamera', () => {
  it('keeps the line-of-sight distance and the look-down angle', () => {
    for (const dist of [3, 7]) {
      const c = overheadCamera(dist, 0.47)
      expect(Math.hypot(c.horiz, c.eyeY - 0.47)).toBeCloseTo(dist, 9)
      expect(Math.atan2(c.eyeY - 0.47, c.horiz)).toBeCloseTo(-c.pitch, 9)
    }
  })

  it('looks down steeply (55-70 deg) and stands above the eye height', () => {
    expect(OVERHEAD_PITCH_DEG).toBeGreaterThanOrEqual(55)
    expect(OVERHEAD_PITCH_DEG).toBeLessThanOrEqual(70)
    const c = overheadCamera(3, 0.47)
    expect(c.pitch).toBeCloseTo((-60 * Math.PI) / 180, 9)
    expect(c.horiz).toBeCloseTo(1.5, 9)
    expect(c.eyeY).toBeGreaterThan(1.5)
  })

  it('rejects a non-positive distance or a flat/vertical angle', () => {
    expect(() => overheadCamera(0, 0)).toThrow(RangeError)
    expect(() => overheadCamera(3, 0, 0)).toThrow(RangeError)
    expect(() => overheadCamera(3, 0, 90)).toThrow(RangeError)
  })
})

it('accepts a projected point only when the camera ray meets the staged body', () => {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50)
  camera.position.z = 3
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
  mesh.name = 'figure-body'
  scene.add(mesh)
  scene.updateMatrixWorld(true)
  camera.updateMatrixWorld(true)
  const hit = vi.fn(() => ({ hitUuid: mesh.uuid }))
  vi.stubGlobal('window', { __placeScene: scene, __placeCamera: camera, __placeRayHit: hit })
  try {
    expect(garmentFigureSubject([mesh.uuid])).not.toBeNull()
    hit.mockReturnValue({ hitUuid: 'obstruction' })
    expect(garmentFigureSubject([mesh.uuid])).toBeNull()
    mesh.position.x = 10
    scene.updateMatrixWorld(true)
    hit.mockClear()
    expect(garmentFigureSubject([mesh.uuid])).toBeNull()
    expect(hit).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})
