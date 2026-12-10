import { InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Scene } from 'three/webgpu'

type Split = { draws: InstancedMesh[]; version: number; count: number }

/** Build the more expensive arm using the same mesh data, material and
 * simulation output. Only the number of submitted batches changes. */
export function diagnosisBatches(groupName: string, batchSize: number) {
  const sources = new Map<InstancedMesh, Split>()
  const owned = new Set<BufferGeometry>()

  function createDraw(source: InstancedMesh): InstancedMesh {
    let geometry = source.geometry
    const attributes = Object.entries(geometry.attributes).filter(([, value]) => value instanceof InstancedBufferAttribute)
    if (attributes.length > 0) {
      geometry = geometry.clone()
      owned.add(geometry)
      for (const [name, attribute] of attributes) {
        const original = attribute as InstancedBufferAttribute
        const ArrayType = original.array.constructor as Float32ArrayConstructor
        geometry.setAttribute(name, new InstancedBufferAttribute(
          new ArrayType(batchSize * original.itemSize), original.itemSize, original.normalized,
        ))
      }
    }
    const draw = new InstancedMesh(geometry, source.material, batchSize)
    if (source.instanceColor) {
      draw.instanceColor = new InstancedBufferAttribute(new Float32Array(batchSize * 3), 3)
    }
    draw.matrixAutoUpdate = false
    return draw
  }

  return {
    apply(scene: Scene) {
      const shown: [InstancedMesh, Split][] = []
      const root = scene.getObjectByName(groupName)
      root?.traverseVisible((object) => {
        if (!(object instanceof InstancedMesh) || object.count <= batchSize) return
        let split = sources.get(object)
        if (!split) {
          split = { draws: [], count: -1, version: -1 }
          sources.set(object, split)
        }
        shown.push([object, split])
      })
      for (const [source, split] of shown) {
        const batches = Math.ceil(source.count / batchSize)
        const changed = split.version !== source.instanceMatrix.version || split.count !== source.count
        source.visible = false
        for (let i = 0; i < batches; i++) {
          const draw = split.draws[i] ?? (split.draws[i] = createDraw(source))
          const first = i * batchSize
          draw.count = Math.min(batchSize, source.count - first)
          if (changed) {
            draw.instanceMatrix.array.set(source.instanceMatrix.array.subarray(first * 16, (first + draw.count) * 16))
            draw.instanceMatrix.needsUpdate = true
            if (source.instanceColor && draw.instanceColor) {
              draw.instanceColor.array.set(source.instanceColor.array.subarray(first * 3, (first + draw.count) * 3))
              draw.instanceColor.needsUpdate = true
            }
            if (draw.geometry !== source.geometry) {
              for (const [name, attribute] of Object.entries(draw.geometry.attributes)) {
                if (!(attribute instanceof InstancedBufferAttribute)) continue
                const original = source.geometry.getAttribute(name) as InstancedBufferAttribute
                attribute.array.set(original.array.subarray(first * original.itemSize, (first + draw.count) * original.itemSize))
                attribute.needsUpdate = true
              }
            }
          }
          // The source's culling policy is shared across its batches.
          draw.boundingSphere = source.boundingSphere
          draw.frustumCulled = source.frustumCulled
          draw.castShadow = source.castShadow
          draw.receiveShadow = source.receiveShadow
          draw.layers.mask = source.layers.mask
          draw.renderOrder = source.renderOrder
          draw.matrix.copy(source.matrix)
          draw.matrixWorldNeedsUpdate = true
          source.parent?.add(draw)
        }
        split.version = source.instanceMatrix.version
        split.count = source.count
      }
      return () => {
        for (const [source, split] of shown) {
          source.visible = true
          for (const draw of split.draws) draw.removeFromParent()
        }
      }
    },
    dispose() {
      for (const { draws } of sources.values()) for (const draw of draws) draw.dispose()
      for (const geometry of owned) geometry.dispose()
    },
  }
}
