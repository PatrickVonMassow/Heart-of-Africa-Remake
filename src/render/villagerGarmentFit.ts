import * as THREE from 'three/webgpu'

/** Sample the trunk cross-section at a garment vertex's height and bearing. */
function trunkSurface(body: THREE.BufferGeometry, bones: readonly string[], minY: number, maxY: number, reach: number, includeThighs = false) {
  const bodyPos = body.getAttribute('position') as THREE.BufferAttribute
  const bodyJoints = body.getAttribute('skinIndex') as THREE.BufferAttribute
  const bodyWeights = body.getAttribute('skinWeight') as THREE.BufferAttribute
  const names = ['hips', 'spine', 'spine1', 'chest', 'neck']
  if (includeThighs) names.push('thigh.L', 'thigh.R')
  const trunk = new Set(names.map((name) => bones.indexOf(name)))
  const index = body.getIndex()!
  const triangles: THREE.Triangle[] = []
  const corners: Array<readonly [number, number, number]> = []
  const onTrunk = (v: number) => {
    let share = 0
    for (let k = 0; k < 4; k++) {
      if (trunk.has(bodyJoints.getComponent(v, k))) share += bodyWeights.getComponent(v, k)
    }
    return share >= 0.75
  }
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const
    if (ids.every((v) => bodyPos.getY(v) < minY) || ids.every((v) => bodyPos.getY(v) > maxY) || !ids.every(onTrunk)) continue
    corners.push(ids)
    const [a, b, c] = ids.map((v) => new THREE.Vector3().fromBufferAttribute(bodyPos, v))
    triangles.push(new THREE.Triangle(a, b, c))
  }

  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  const bary = new THREE.Vector3()
  const target = new THREE.Vector3()
  const at = (x: number, y: number, z: number) => {
    ray.direction.set(x, 0, z).normalize().negate()
    ray.origin.set(0, y, 0).addScaledVector(ray.direction, -reach)
    let best = Infinity
    let triangle = -1
    for (let j = 0; j < triangles.length; j++) {
      const { a, b, c } = triangles[j]
      if (!ray.intersectTriangle(a, b, c, false, hit)) continue
      const d = ray.origin.distanceToSquared(hit)
      if (d >= best) continue
      target.copy(hit)
      best = d
      triangle = j
    }
    if (triangle < 0 || !triangles[triangle].getBarycoord(target, bary)) return null
    return { target, inward: ray.direction, bary, ids: corners[triangle] }

  }
  return { at, bodyJoints, bodyWeights, trunk }
}

function writeWeights(
  joints: THREE.BufferAttribute,
  weights: THREE.BufferAttribute,
  vertex: number,
  influences: Map<number, number>,
): void {
  const strongest = [...influences].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const total = strongest.reduce((sum, [, w]) => sum + w, 0)
  for (let k = 0; k < 4; k++) {
    joints.setComponent(vertex, k, strongest[k]?.[0] ?? 0)
    weights.setComponent(vertex, k, (strongest[k]?.[1] ?? 0) / total)
  }
}

/** Seat the upper rows of the existing breast cloth on the trunk. The rim
 * takes the underlying body's weights so that it follows the chest through
 * a bend. The correction fades into the original cut below the bust. */
export function seatBreastCloth(
  cloth: THREE.BufferGeometry,
  body: THREE.BufferGeometry,
  bones: readonly string[],
  stature: number,
): void {
  const pos = cloth.getAttribute('position') as THREE.BufferAttribute
  const joints = cloth.getAttribute('skinIndex') as THREE.BufferAttribute
  const weights = cloth.getAttribute('skinWeight') as THREE.BufferAttribute
  let top = -Infinity
  for (let i = 0; i < pos.count; i++) top = Math.max(top, pos.getY(i))
  const transition = 0.045 * stature
  const surface = trunkSurface(body, bones, top - transition, top, stature)
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const blend = THREE.MathUtils.smoothstep(y, top - transition, top - 0.012 * stature)
    if (blend === 0) continue
    const hit = surface.at(pos.getX(i), y, pos.getZ(i))
    if (!hit) continue
    const { target, inward, ids, bary } = hit
    // A small outward allowance keeps the rim clear of the triangulated skin.
    target.addScaledVector(inward, -0.003 * stature)
    pos.setXYZ(i, THREE.MathUtils.lerp(pos.getX(i), target.x, blend), y, THREE.MathUtils.lerp(pos.getZ(i), target.z, blend))
    const influences = new Map<number, number>()
    const addWeight = (bone: number, share: number) => influences.set(bone, (influences.get(bone) ?? 0) + share)
    for (let k = 0; k < 4; k++) addWeight(joints.getComponent(i, k), weights.getComponent(i, k) * (1 - blend))
    ids.forEach((v, j) => {
      for (let k = 0; k < 4; k++) {
        const bone = surface.bodyJoints.getComponent(v, k)
        if (surface.trunk.has(bone)) addWeight(bone, surface.bodyWeights.getComponent(v, k) * bary.getComponent(j) * blend)
      }
    })
    writeWeights(joints, weights, i, influences)
  }
  cloth.computeVertexNormals()
}

/** Connected pieces of a flat hip cloth, in builder order (band, front,
 * back). The exported refinement appends vertices to each piece. */
export function hipClothParts(cloth: THREE.BufferGeometry): Uint32Array {
  const count = cloth.getAttribute('position').count
  const index = cloth.getIndex()!
  const parent = Uint32Array.from({ length: count }, (_, i) => i)
  const root = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let i = 0; i < index.count; i += 3) {
    const ids = [root(index.getX(i)), root(index.getX(i + 1)), root(index.getX(i + 2))]
    const first = Math.min(...ids)
    for (const id of ids) parent[id] = first
  }
  return parent.map((_, i) => root(i))
}

/** Draw in the rear loop while keeping the band's front and the flaps as cut. */
export function seatLoinFlapBand(
  cloth: THREE.BufferGeometry,
  body: THREE.BufferGeometry,
  bones: readonly string[],
  hipY: number,
  stature: number,
): void {
  const pos = cloth.getAttribute('position') as THREE.BufferAttribute
  const parts = hipClothParts(cloth)
  const surface = trunkSurface(body, bones, hipY, hipY + 0.1 * stature, stature)
  for (let i = 0; i < pos.count; i++) {
    if (parts[i] !== parts[0]) continue
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const radius = Math.hypot(x, z)
    const rear = THREE.MathUtils.smoothstep(-z / radius, 0.15, 0.85)
    if (rear === 0) continue
    const hit = surface.at(x, y, z)
    if (!hit) continue
    const excess = radius - Math.hypot(hit.target.x, hit.target.z) - 0.006 * stature
    // Keep a fraction of the existing cross-section's thickness.
    const inset = Math.max(0, excess) * rear * 0.8
    pos.setXYZ(i, x + inset * hit.inward.x, y, z + inset * hit.inward.z)
  }
  cloth.computeVertexNormals()
}

/** Let the rear flap fall from the seat through a dig. Its lower edge was
 * driven by the thighs and trailed away when they folded forward. */
export function hangRearHipFlap(cloth: THREE.BufferGeometry, bones: readonly string[], hipY: number, stature: number): void {
  const pos = cloth.getAttribute('position') as THREE.BufferAttribute
  const parts = hipClothParts(cloth)
  const rear = parts.reduce((last, part) => Math.max(last, part), 0)
  const hips = bones.indexOf('hips')
  const thighs = new Set([bones.indexOf('thigh.L'), bones.indexOf('thigh.R')])
  const joints = cloth.getAttribute('skinIndex') as THREE.BufferAttribute
  const weights = cloth.getAttribute('skinWeight') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    if (parts[i] !== rear) continue
    const fall = THREE.MathUtils.smoothstep(hipY - pos.getY(i), -0.02 * stature, 0.08 * stature)
    if (fall === 0) continue
    const influence = new Map<number, number>()
    for (let k = 0; k < 4; k++) {
      const bone = joints.getComponent(i, k)
      const weight = weights.getComponent(i, k)
      if (weight <= 0) continue
      const transfer = thighs.has(bone) ? weight * fall * 0.65 : 0
      influence.set(bone, (influence.get(bone) ?? 0) + weight - transfer)
      influence.set(hips, (influence.get(hips) ?? 0) + transfer)
    }
    writeWeights(joints, weights, i, influence)
  }
}

/** Remove excess ease over the short skirt's hips. Blend to the original
 * hem so the thigh can still move under the skirt when the legs cross. */
export function fitShortSkirtHips(
  cloth: THREE.BufferGeometry,
  body: THREE.BufferGeometry,
  bones: readonly string[],
  hipY: number,
  stature: number,
): void {
  const pos = cloth.getAttribute('position') as THREE.BufferAttribute
  const bottomOfFit = hipY - 0.1 * stature
  const topOfFit = hipY + 0.12 * stature
  const surface = trunkSurface(body, bones, bottomOfFit, topOfFit, stature, true)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const blend = THREE.MathUtils.smoothstep(y, bottomOfFit, hipY)
    if (blend === 0 || y > topOfFit) continue
    const hit = surface.at(x, y, z)
    if (!hit) continue
    const gap = Math.hypot(x, z) - Math.hypot(hit.target.x, hit.target.z)
    const inset = Math.max(0, gap - 0.012 * stature) * blend * 0.7
    pos.setXYZ(i, x + inset * hit.inward.x, y, z + inset * hit.inward.z)
  }
  cloth.computeVertexNormals()
}

/** Share the chest wrapper's middle between the two thighs. Near the waist
 * it still follows the trunk, and the hem has its own swing-leg weights. */
export function drapeChestWrapper(
  cloth: THREE.BufferGeometry,
  bones: readonly string[],
  hipY: number,
  kneeY: number,
  stature: number,
): void {
  const pos = cloth.getAttribute('position') as THREE.BufferAttribute
  const joints = cloth.getAttribute('skinIndex') as THREE.BufferAttribute
  const weights = cloth.getAttribute('skinWeight') as THREE.BufferAttribute
  const left = bones.indexOf('thigh.L')
  const right = bones.indexOf('thigh.R')
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const blend = THREE.MathUtils.smoothstep(y, kneeY, kneeY + 0.07 * stature)
      * (1 - THREE.MathUtils.smoothstep(y, hipY - 0.13 * stature, hipY - 0.035 * stature))
    if (blend === 0) continue
    const influence = new Map<number, number>()
    for (let k = 0; k < 4; k++) {
      const weight = weights.getComponent(i, k)
      if (weight > 0) influence.set(joints.getComponent(i, k), weight)
    }
    const l = influence.get(left) ?? 0
    const r = influence.get(right) ?? 0
    if (l === r) continue
    const transfer = (l - r) * blend * 0.4
    influence.set(left, l - transfer)
    influence.set(right, r + transfer)
    writeWeights(joints, weights, i, influence)
  }
}

/** Let each side of the front hem follow its own shin through a stride. The
 * upper panel and the back of the wrapper retain their original drape. */
export function followShinsAtWrapperHem(cloth: THREE.BufferGeometry, bones: readonly string[], kneeY: number, stature: number): void {
  const pos = cloth.getAttribute('position') as THREE.BufferAttribute
  const joints = cloth.getAttribute('skinIndex') as THREE.BufferAttribute
  const weights = cloth.getAttribute('skinWeight') as THREE.BufferAttribute
  const shinOf = new Map(['L', 'R'].map((side) => [bones.indexOf(`thigh.${side}`), bones.indexOf(`shin.${side}`)]))
  let hem = Infinity
  for (let i = 0; i < pos.count; i++) hem = Math.min(hem, pos.getY(i))
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const front = THREE.MathUtils.smoothstep(z / Math.hypot(x, z), 0.1, 0.85)
    const blend = front * (1 - THREE.MathUtils.smoothstep(y, hem, kneeY))
    if (blend === 0) continue
    const influence = new Map<number, number>()
    for (let k = 0; k < 4; k++) {
      const bone = joints.getComponent(i, k)
      const weight = weights.getComponent(i, k)
      if (weight <= 0) continue
      const shin = shinOf.get(bone)
      const transfer = shin === undefined ? 0 : weight * blend * 0.55
      influence.set(bone, (influence.get(bone) ?? 0) + weight - transfer)
      if (shin !== undefined) influence.set(shin, (influence.get(shin) ?? 0) + transfer)
    }
    writeWeights(joints, weights, i, influence)
    pos.setZ(i, z + 0.009 * stature * blend)
  }
  cloth.computeVertexNormals()
}
