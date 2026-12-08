import { describe, expect, it } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three/webgpu'
import { placeById } from '../../world/geo'
import { buildEhenGeometry, EHEN_DOOR, EHEN_HEIGHT, EHEN_RADIUS, tentForm } from './ehen'

describe('Ahaggar ehen', () => {
  it('fits a broad low arch and its rigging inside the layout collision disk', () => {
    const geometry = buildEhenGeometry()
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox!
    expect(max.y).toBeCloseTo(EHEN_HEIGHT)
    expect(max.y).toBeLessThan(1.1)
    expect(max.x - min.x).toBeGreaterThan(2.5 * max.y)

    const positions = geometry.attributes.position
    for (let i = 0; i < positions.count; i++) {
      expect(Math.hypot(positions.getX(i), positions.getZ(i))).toBeLessThan(EHEN_RADIUS * 1.3)
    }
    geometry.dispose()
  })

  it('opens the front mat only at its doorway and screens the back and ends', () => {
    const material = new MeshBasicMaterial({ side: DoubleSide })
    const mesh = new Mesh(buildEhenGeometry(), material)
    const from = (x: number, z: number, dx: number, dz: number) =>
      new Raycaster(new Vector3(x, 0.22, z), new Vector3(dx, 0, dz), 0, 0.76).intersectObject(mesh)
    const shoulder = EHEN_DOOR.halfWidth + 0.15
    expect(from(0, 1.5, 0, -1)).toHaveLength(0)
    expect(from(-shoulder, 1.5, 0, -1).length).toBeGreaterThan(0)
    expect(from(shoulder, 1.5, 0, -1).length).toBeGreaterThan(0)
    expect(from(0, -1.5, 0, 1).length).toBeGreaterThan(0)
    expect(from(-1.6, 0.3, 1, 0).length).toBeGreaterThan(0)
    expect(from(1.6, 0.3, -1, 0).length).toBeGreaterThan(0)
    mesh.geometry.dispose()
    material.dispose()
  })

  it('selects the desert form only for Tuareg village tents', () => {
    expect(tentForm(placeById('tuareg-village')!)).toBe('ehen')
    expect(tentForm(placeById('cairo')!)).toBe('market-awning')
    expect(tentForm({ kind: 'port', peopleId: 'tuareg' })).toBe('market-awning')
  })
})
