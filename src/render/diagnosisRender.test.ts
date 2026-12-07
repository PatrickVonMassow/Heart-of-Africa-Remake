import { describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh,
  MeshBasicNodeMaterial, MeshStandardNodeMaterial, Scene, Texture,
} from 'three/webgpu'
import { positionLocal } from 'three/tsl'
import { beginDiagnosisRender, renderWithDiagnosis } from './diagnosisRender'

describe('diagnosis render overrides', () => {
  it('hides only the selected scene group for a draw, preserving existing visibility', () => {
    const scene = new Scene()
    const buildings = new Group()
    buildings.userData.diagnosisGroup = 'buildings'
    const figures = new Group()
    figures.userData.diagnosisGroup = 'figures'
    scene.add(buildings, figures)
    const probe = beginDiagnosisRender(scene, { name: 'hide-buildings', hide: 'buildings' })
    try {
      const normal = vi.fn(() => {
        expect(buildings.visible).toBe(false)
        expect(figures.visible).toBe(true)
      })
      const rawCanvas = vi.fn()
      renderWithDiagnosis(normal, rawCanvas, 0.016)
      expect(normal).toHaveBeenCalledOnce()
      expect(rawCanvas).not.toHaveBeenCalled()
      expect(probe.error).toBeNull()
      expect(buildings.visible).toBe(true)
    } finally {
      probe.dispose()
    }
  })

  it('preserves geometry and vertex displacement while swapping and releasing materials', () => {
    const scene = new Scene()
    const sea = new Group()
    sea.name = 'travel-sea'
    const original = new MeshStandardNodeMaterial()
    original.positionNode = positionLocal
    const geometry = new BoxGeometry()
    const mesh = new Mesh(geometry, original)
    scene.add(sea)
    sea.add(mesh)
    const probe = beginDiagnosisRender(scene, { name: 'flat-sea', flat: 'sea' })
    const disposed = vi.fn()
    try {
      const draw = vi.fn(() => {
        expect(mesh.geometry).toBe(geometry)
        expect(mesh.material).toBeInstanceOf(MeshBasicNodeMaterial)
        expect(mesh.material.positionNode).toBe(original.positionNode)
        mesh.material.addEventListener('dispose', disposed)
      })
      renderWithDiagnosis(draw, vi.fn(), 0.016)
      expect(draw).toHaveBeenCalledOnce()
      expect(probe.error).toBeNull()
      expect(mesh.material).toBe(original)
    } finally {
      probe.dispose()
    }
    expect(disposed).toHaveBeenCalledOnce()
  })

  it('restores atmosphere and lighting if a combination draw throws', () => {
    const scene = new Scene()
    const fog = scene.fog = new Fog(0xffffff, 1, 100)
    const environment = scene.environment = new Texture()
    const sun = new DirectionalLight()
    const hemi = new HemisphereLight()
    scene.add(sun, hemi)
    const probe = beginDiagnosisRender(scene, {
      name: 'combo', fogOff: true, reducedLighting: true, canvasPostOff: true,
    })
    try {
      const normal = vi.fn()
      const rawCanvas = vi.fn(() => {
        expect(scene.fog).toBeNull()
        expect(scene.environment).toBeNull()
        expect(sun.visible).toBe(false)
        expect(hemi.visible).toBe(true)
        throw new Error('test render failure')
      })
      renderWithDiagnosis(normal, rawCanvas, 0.016)
      expect(rawCanvas).toHaveBeenCalledOnce()
      expect(normal).not.toHaveBeenCalled()
      expect(probe.error?.message).toBe('test render failure')
      expect(scene.fog).toBe(fog)
      expect(scene.environment).toBe(environment)
      expect(sun.visible).toBe(true)
    } finally {
      probe.dispose()
    }
  })

  it('measures a scene with no visible draws or background through the normal canvas path', () => {
    const scene = new Scene()
    const background = scene.background = new Color(0xffffff)
    const visible = new Group()
    const hidden = new Group()
    hidden.visible = false
    scene.add(visible, hidden)
    const probe = beginDiagnosisRender(scene, { name: 'empty-scene', empty: true })
    try {
      renderWithDiagnosis(() => {
        expect(scene.children.every((child) => !child.visible)).toBe(true)
        expect(scene.background).toBeNull()
      }, vi.fn(), 0.016)
      expect(probe.error).toBeNull()
      expect(scene.background).toBe(background)
      expect(visible.visible).toBe(true)
      expect(hidden.visible).toBe(false)
    } finally {
      probe.dispose()
    }
  })
})
