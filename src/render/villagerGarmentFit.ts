import * as THREE from 'three/webgpu'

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
  const bodyPos = body.getAttribute('position') as THREE.BufferAttribute
  const bodyJoints = body.getAttribute('skinIndex') as THREE.BufferAttribute
  const bodyWeights = body.getAttribute('skinWeight') as THREE.BufferAttribute
  const joints = cloth.getAttribute('skinIndex') as THREE.BufferAttribute
  const weights = cloth.getAttribute('skinWeight') as THREE.BufferAttribute
  const trunk = new Set(['hips', 'spine', 'spine1', 'chest', 'neck'].map((name) => bones.indexOf(name)))
  let top = -Infinity
  for (let i = 0; i < pos.count; i++) top = Math.max(top, pos.getY(i))
  const transition = 0.045 * stature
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
    if (ids.every((v) => bodyPos.getY(v) < top - transition) || !ids.every(onTrunk)) continue
    corners.push(ids)
    const [a, b, c] = ids.map((v) => new THREE.Vector3().fromBufferAttribute(bodyPos, v))
    triangles.push(new THREE.Triangle(a, b, c))
  }

  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  const bary = new THREE.Vector3()
  const target = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const blend = THREE.MathUtils.smoothstep(y, top - transition, top - 0.012 * stature)
    if (blend === 0) continue
    ray.direction.set(pos.getX(i), 0, pos.getZ(i)).normalize().negate()
    ray.origin.set(0, y, 0).addScaledVector(ray.direction, -stature)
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
    if (triangle < 0 || !triangles[triangle].getBarycoord(target, bary)) continue

    // A small outward allowance keeps the rim clear of the triangulated skin.
    target.addScaledVector(ray.direction, -0.003 * stature)
    pos.setXYZ(i, THREE.MathUtils.lerp(pos.getX(i), target.x, blend), y, THREE.MathUtils.lerp(pos.getZ(i), target.z, blend))
    const influences = new Map<number, number>()
    const addWeight = (bone: number, share: number) => influences.set(bone, (influences.get(bone) ?? 0) + share)
    for (let k = 0; k < 4; k++) addWeight(joints.getComponent(i, k), weights.getComponent(i, k) * (1 - blend))
    corners[triangle].forEach((v, j) => {
      for (let k = 0; k < 4; k++) {
        const bone = bodyJoints.getComponent(v, k)
        if (trunk.has(bone)) addWeight(bone, bodyWeights.getComponent(v, k) * bary.getComponent(j) * blend)
      }
    })
    const strongest = [...influences].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = strongest.reduce((sum, [, w]) => sum + w, 0)
    for (let k = 0; k < 4; k++) {
      joints.setComponent(i, k, strongest[k]?.[0] ?? 0)
      weights.setComponent(i, k, (strongest[k]?.[1] ?? 0) / total)
    }
  }
  cloth.computeVertexNormals()
}
