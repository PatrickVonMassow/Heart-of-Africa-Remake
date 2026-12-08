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

function share(geometry: ReturnType<typeof unaltered>, vertex: number, bone: number): number {
  const joints = geometry.getAttribute('skinIndex')
  const weights = geometry.getAttribute('skinWeight')
  let sum = 0
  for (let k = 0; k < 4; k++) if (joints.getComponent(vertex, k) === bone) sum += weights.getComponent(vertex, k)
  return sum
}

it.each(['loinFlap', 'apron'] as const)('hangs the lower rear %s more from the pelvis, preserving the front and waist weights', (form) => {
  const person = gltfPerson(asset, 'female', 'adult')
  const garment = layer(form)
  const cloth = gltfGarment(asset, person, garment)!
  const original = unaltered(person, garment)
  const parts = hipClothParts(original)
  const rear = Math.max(...parts)
  const hips = asset.bones.indexOf('hips')
  let moved = 0
  for (let i = 0; i < parts.length; i++) {
    const before = share(original, i, hips)
    const after = share(cloth, i, hips)
    if (parts[i] !== rear) expect(after).toBeCloseTo(before, 6)
    else if (after > before + 0.1) moved++
  }
  expect(moved).toBeGreaterThan(15)
})

it('takes excess radius out of the adult woman’s short skirt above the hem', () => {
  const person = gltfPerson(asset, 'female', 'adult')
  const garment = layer('skirtShort')
  const cloth = gltfGarment(asset, person, garment)!
  const raw = unaltered(person, garment).getAttribute('position')
  const fitted = cloth.getAttribute('position')
  let drawnIn = 0
  for (let i = 0; i < fitted.count; i++) {
    const originalRadius = Math.hypot(raw.getX(i), raw.getZ(i))
    const newRadius = Math.hypot(fitted.getX(i), fitted.getZ(i))
    expect(newRadius).toBeLessThanOrEqual(originalRadius + 1e-6)
    if (fitted.getY(i) <= person.p.hipY - 0.1 * person.p.stature) expect(newRadius).toBeCloseTo(originalRadius, 6)
    if (originalRadius - newRadius > 0.008 * person.p.stature) drawnIn++
  }
  expect(drawnIn).toBeGreaterThan(20)
})

it('shares the chest wrapper mid-panel between thighs, while keeping the waist wrapper on its own rigging', () => {
  const person = gltfPerson(asset, 'female', 'adult')
  const { hipY, kneeY, stature } = person.p
  const left = asset.bones.indexOf('thigh.L')
  const right = asset.bones.indexOf('thigh.R')
  let softened = 0
  for (const wear of ['chest', 'waist'] as const) {
    const garment = layer('wrapLong', wear)
    const raw = unaltered(person, garment)
    const fitted = gltfGarment(asset, person, garment)!
    const pos = raw.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const before = share(raw, i, left) - share(raw, i, right)
      const after = share(fitted, i, left) - share(fitted, i, right)
      if (pos.getY(i) >= kneeY && (wear === 'waist' || pos.getY(i) >= hipY - 0.035 * stature)) {
        expect(after).toBeCloseTo(before, 6)
      } else if (wear === 'chest' && pos.getY(i) > kneeY && Math.abs(before) - Math.abs(after) > 0.15) softened++
    }
  }
  expect(softened).toBeGreaterThan(30)
})

it.each(['chest', 'waist'] as const)('gives the %s wrapper’s front hem shin follow and room for the stride', (wear) => {
  const person = gltfPerson(asset, 'female', 'adult')
  const garment = layer('wrapLong', wear)
  const raw = unaltered(person, garment)
  const cloth = gltfGarment(asset, person, garment)!
  const pos = raw.getAttribute('position')
  const fitted = cloth.getAttribute('position')
  let follows = 0
  for (let i = 0; i < pos.count; i++) {
    const depth = fitted.getZ(i) - pos.getZ(i)
    if (pos.getZ(i) <= 0 || pos.getY(i) >= person.p.kneeY) expect(depth).toBeCloseTo(0, 7)
    if (depth <= 0.004 * person.p.stature) continue
    const shin = asset.bones.indexOf(pos.getX(i) > 0 ? 'shin.L' : 'shin.R')
    if (share(cloth, i, shin) > share(raw, i, shin) + 0.1) follows++
  }
  expect(follows).toBeGreaterThan(10)
})
