import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, Object3D, type InstancedMesh } from 'three/webgpu'
import { buildEhenGeometry, EHEN_RADIUS } from './ehen'
import type { DwellingDef } from './layout'

/** One shared mesh for the camp's roofs, screens and frames. */
export function EhenTents({ dwellings }: { dwellings: DwellingDef[] }) {
  const tents = useMemo(() => dwellings.filter((d) => d.kind === 'tent'), [dwellings])
  const geometry = useMemo(buildEhenGeometry, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const meshRef = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const pose = new Object3D()
    tents.forEach((d, i) => {
      pose.position.set(d.x, 0, d.z)
      // The screen opens on local +Z, the same axis layout uses for its door.
      pose.rotation.y = d.rot
      pose.scale.setScalar(d.r / EHEN_RADIUS)
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [tents])

  if (!tents.length) return null
  return (
    <instancedMesh ref={meshRef} name="ehen-tents" args={[geometry, undefined, tents.length]} castShadow receiveShadow>
      <meshStandardMaterial side={DoubleSide} vertexColors roughness={1} />
    </instancedMesh>
  )
}
