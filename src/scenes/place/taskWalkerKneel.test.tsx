import { advance, createRoot, extend } from '@react-three/fiber'
import { act } from 'react'
import * as THREE from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { TaskWalker } from './PlaceLife'

extend(THREE as unknown as Parameters<typeof extend>[0])

/** Test the drawn triangles in the box's own frame, including triangles
 *  that cross the box even though all three vertices lie outside it. */
function bundleIntersections(figure: THREE.Object3D, bundle: THREE.Mesh): string[] {
  bundle.geometry.computeBoundingBox()
  const box = bundle.geometry.boundingBox!
  const toBox = bundle.matrixWorld.clone().invert()
  const triangle = new THREE.Triangle()
  const hits: string[] = []
  figure.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh) || object === bundle) return
    const matrix = toBox.clone().multiply(object.matrixWorld)
    const { index, attributes: { position } } = object.geometry
    const vertex = (out: THREE.Vector3, i: number) =>
      out.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix)
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      triangle.set(vertex(triangle.a, i), vertex(triangle.b, i + 1), vertex(triangle.c, i + 2))
      if (box.intersectsTriangle(triangle)) {
        hits.push(object.name || object.geometry.type)
        break
      }
    }
  })
  return hits
}

it.each([30, 60, 120])('keeps the low-preset task walker clear of the bundle throughout full kneel at %i fps', async (fps) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  const scene = new THREE.Group()
  const canvas = document.createElement('canvas')
  const root = createRoot(canvas)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: canvas }
  await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  try {
    // The low preset provides no FigureLookContext, so this mounts the
    // primitive body and advances the same frame callbacks as the village.
    await act(async () => root.render(
      <primitive object={scene}>
        <TaskWalker home={{ x: 0, z: 0, door: [0, 0.5] }} target={[0, 1]}
          cloth="#3a5a8a" carry="bundle" colliders={[]} startDelay={0} dumpId="task-walker-bundle" />
      </primitive>,
    ))
    const walker = scene.getObjectByName('village-task-walker')!
    const figure = walker.getObjectByName('inhabitant')!
    const bundle = walker.getObjectByName('task-walker-load')!.children[0] as THREE.Mesh
    expect(bundle.geometry.type).toBe('BoxGeometry')
    let heldAtFullKneel = false
    let restedAtFullKneel = false
    for (let frame = 1; frame <= 14 * fps; frame++) {
      act(() => advance(frame / fps))
      if (figure.userData.kneel !== 1) {
        if (restedAtFullKneel) break
        continue
      }
      walker.updateWorldMatrix(true, true)
      const base = bundle.parent!.getWorldPosition(new THREE.Vector3())
      heldAtFullKneel ||= !restedAtFullKneel && base.y - walker.position.y > 0.2
      restedAtFullKneel ||= Math.abs(base.y - walker.position.y) < 1e-6
      expect(bundleIntersections(figure, bundle), `frame ${frame}, load base at ${base.toArray()}`).toEqual([])
    }
    expect(heldAtFullKneel).toBe(true)
    expect(restedAtFullKneel).toBe(true)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
