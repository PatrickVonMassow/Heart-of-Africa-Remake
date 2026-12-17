import { BoxGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Scene } from 'three/webgpu'
import { expect, it } from 'vitest'
import { diagnosisBatches } from './diagnosisBatches'

it('splits the real matrices and per-instance attributes into extra draws, then restores the source', () => {
  const scene = new Scene()
  const group = new Group()
  group.name = 'dressing'
  scene.add(group)
  const geometry = new BoxGeometry()
  geometry.setAttribute('seasonTint', new InstancedBufferAttribute(new Float32Array([0.25, 0.5, 0.75]), 1))
  const source = new InstancedMesh(geometry, new MeshStandardMaterial(), 3)
  source.castShadow = true
  for (let i = 0; i < source.count; i++) source.setMatrixAt(i, new Matrix4().makeTranslation(i, 0, 0))
  group.add(source)

  const comparison = diagnosisBatches('dressing', 2)
  const restore = comparison.apply(scene)
  const draws = group.children.slice(1) as InstancedMesh[]
  expect(source.visible).toBe(false)
  expect(draws.map(({ count }) => count)).toEqual([2, 1])
  expect(draws.every(({ material, castShadow }) => material === source.material && castShadow)).toBe(true)
  expect(draws[1].instanceMatrix.array[12]).toBe(2)
  expect(draws[1].geometry.getAttribute('seasonTint').getX(0)).toBe(0.75)
  restore()
  expect(source.visible).toBe(true)
  expect(group.children).toEqual([source])
  comparison.dispose()
})
