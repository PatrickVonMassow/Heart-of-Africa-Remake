import { BufferGeometry, Material, Matrix4, Mesh, type Group } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Combine static building pieces that share a material and render state. The
 * original objects still own their materials, transforms and DOM labels. */
export function batchBuildingMeshes(root: Group, materials: ReadonlySet<Material>): () => void {
  const groups = new Map<string, Mesh<BufferGeometry, Material>[]>()
  root.updateWorldMatrix(true, true)
  const inverse = new Matrix4().copy(root.matrixWorld).invert()
  root.traverseVisible((object) => {
    if (!(object instanceof Mesh) || object.type !== 'Mesh' || object.children.length ||
      Array.isArray(object.material) || !materials.has(object.material) || object.material.transparent) return
    const { geometry, material } = object
    if (geometry.morphAttributes.position || geometry.drawRange.count !== Infinity ||
      object.matrixWorld.determinant() <= 0) return
    const format = Object.keys(geometry.attributes).sort().map((name) => {
      const attr = geometry.getAttribute(name)
      return [name, attr.itemSize, attr.normalized, attr.array.constructor.name]
    })
    const key = JSON.stringify([material.id, object.castShadow, object.receiveShadow,
      object.layers.mask, object.renderOrder, object.frustumCulled, geometry.index !== null, format])
    const group = groups.get(key) ?? []
    group.push(object)
    groups.set(key, group)
  })
  const batches: Mesh[] = []
  const hidden: Mesh[] = []
  const transform = new Matrix4()
  for (const pieces of groups.values()) {
    if (pieces.length < 2) continue
    const geometries = pieces.map((piece) =>
      piece.geometry.clone().applyMatrix4(transform.multiplyMatrices(inverse, piece.matrixWorld)))
    const geometry = mergeGeometries(geometries)
    for (const copy of geometries) copy.dispose()
    if (!geometry) continue
    const first = pieces[0]
    const mesh = new Mesh(geometry, first.material)
    // The Shift+F8 building-detail probe keeps the batches and hides the rest.
    mesh.userData.buildingBatch = true
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    mesh.layers.mask = first.layers.mask
    mesh.renderOrder = first.renderOrder
    mesh.frustumCulled = first.frustumCulled
    root.add(mesh)
    batches.push(mesh)
    for (const piece of pieces) piece.visible = false
    hidden.push(...pieces)
  }
  return () => {
    for (const mesh of batches) {
      root.remove(mesh)
      mesh.geometry.dispose()
    }
    for (const piece of hidden) piece.visible = true
  }
}
