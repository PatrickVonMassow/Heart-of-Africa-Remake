import { MeshLambertNodeMaterial } from 'three/webgpu'
import { float } from 'three/tsl'
import { expect, it, vi } from 'vitest'
import { createWaterMaterial } from './water'

vi.mock('./demElevation', () => ({
  seaSheetCover: () => float(1),
  terrainLandFraction: () => float(0),
}))

it('lights the simple sea without adding wave displacement or writing depth', () => {
  const { material } = createWaterMaterial(true)
  expect(material).toBeInstanceOf(MeshLambertNodeMaterial)
  expect(material.lights).toBe(true)
  expect(material.positionNode).toBeNull()
  expect(material.transparent).toBe(true)
  expect(material.depthWrite).toBe(false)
  expect(material.opacityNode).not.toBeNull()
})
