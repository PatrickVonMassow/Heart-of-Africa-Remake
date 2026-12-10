import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { batchBuildingMeshes } from './buildingBatches'

it('merges shared static building pieces in group space and restores them on release', () => {
  const root = new Group()
  root.position.x = 100
  const structure = new Group()
  structure.position.x = 10
  root.add(structure)
  const geometry = new BoxGeometry(2, 2, 2)
  const wall = new MeshStandardMaterial()
  const left = new Mesh(geometry, wall)
  const right = new Mesh(geometry, wall)
  right.position.x = 4
  const separate = new Mesh(geometry, wall)
  separate.renderOrder = 1
  const unshared = new Mesh(geometry, new MeshStandardMaterial())
  structure.add(left, right, separate, unshared)

  const release = batchBuildingMeshes(root, new Set([wall]))
  expect(root.children).toHaveLength(2)
  const batch = root.children[1] as Mesh
  expect(batch.material).toBe(wall)
  expect(batch.geometry.index?.count).toBe(geometry.index!.count * 2)
  batch.geometry.computeBoundingBox()
  expect(batch.geometry.boundingBox?.min).toEqual(new Vector3(9, -1, -1))
  expect(batch.geometry.boundingBox?.max).toEqual(new Vector3(15, 1, 1))
  expect([left, right, separate, unshared].map(({ visible }) => visible)).toEqual([false, false, true, true])

  const disposed = vi.fn()
  batch.geometry.addEventListener('dispose', disposed)
  release()
  expect(disposed).toHaveBeenCalledOnce()
  expect(root.children).toEqual([structure])
  expect(left.visible && right.visible).toBe(true)
})
