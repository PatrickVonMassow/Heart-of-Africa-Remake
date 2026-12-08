// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import type { DressLayer } from '../systems/appearance'
import { parseVillager, type VillagerAsset } from './villagerAsset'
import { bakeMorphs } from './villagerBody'
import { bakePose, garmentMeshName, gltfGarment, gltfPerson, hungHeads } from './villagerFigureBody'
import { hipClothParts } from './villagerGarmentFit'

let asset: VillagerAsset
beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

const layer = (form: DressLayer['form'], wear: DressLayer['wear'] = 'waist'): DressLayer =>
  ({ form, wear, slot: 'hip', colour: '#ffffff', material: 'cotton' })

function unaltered(person: ReturnType<typeof gltfPerson>, l: DressLayer) {
  const { rest0, hang, sole, scale, influences } = person.frame
  const geometry = bakePose(bakeMorphs(asset.geometries[garmentMeshName(l)], influences), rest0, hungHeads(asset, rest0, hang), hang)
  const pos = geometry.getAttribute('position')
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * scale, (pos.getY(i) - sole) * scale, pos.getZ(i) * scale)
  return geometry
}

it('lays in the rear of the loin flap band, including its refined vertices', () => {
  for (const [sex, age] of [['male', 'adult'], ['female', 'youth']] as const) {
    const person = gltfPerson(asset, sex, age)
    const garment = layer('loinFlap')
    const cloth = gltfGarment(asset, person, garment)!
    const original = unaltered(person, garment)
    const parts = hipClothParts(original)
    const fitted = cloth.getAttribute('position')
    const raw = original.getAttribute('position')
    let drawnIn = 0
    let refined = 0
    for (let i = 0; i < raw.count; i++) {
      const before = Math.hypot(raw.getX(i), raw.getZ(i))
      const after = Math.hypot(fitted.getX(i), fitted.getZ(i))
      if (parts[i] !== parts[0] || raw.getZ(i) >= 0) expect(after).toBeCloseTo(before, 6)
      else if (before - after > 0.002 * person.p.stature) {
        drawnIn++
        if (i >= 175) refined++
      }
    }
    expect(drawnIn).toBeGreaterThan(10)
    expect(refined).toBeGreaterThan(0)
  }
})
