import { expect, it } from 'vitest'
import { createWaterMaterial } from './water'

it('uses an unlit flat sea that blends the shoreline without writing depth', () => {
  const { material } = createWaterMaterial(true)
  expect(material).toMatchObject({
    type: 'MeshBasicNodeMaterial',
    transparent: true,
    depthWrite: false,
    positionNode: null,
  })
  expect(material.colorNode).not.toBeNull()
  expect(material.opacityNode).not.toBeNull()
  material.dispose()
})
