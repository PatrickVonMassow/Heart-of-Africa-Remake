import { createRoot, extend } from '@react-three/fiber'
import { act } from '@testing-library/react'
import * as THREE from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { FigureWarmupEnabled } from '../../render/figureWarmup'
import { createSceneFrame } from '../../render/sceneFrame'
import { createScenePass } from '../../render/scenePass'
import type { FigureLook } from './placeFigureContext'
import { SkinnedFigure } from './skinnedFigure'

extend(THREE as unknown as Parameters<typeof extend>[0])

const look: FigureLook = {
  peopleId: 'bambara',
  drivers: { coldness: 0, harmattan: 0, karif: 0 },
  year: 1890,
  palette: ['#3a5a8a', '#8a4a2a', '#c2b090'],
  radial: 8,
  villager: null,
}

function Settlement({ visit }: { visit: number }) {
  return (
    <FigureWarmupEnabled.Provider value={true}>
      <group key={visit}>
        <group name="outdoors">
          <SkinnedFigure look={look} cloth={look.palette[0]} sex="male" />
        </group>
        <group name="indoors" visible={false} position={[3, 0, 5]}>
          <SkinnedFigure look={look} cloth={look.palette[1]} sex="female" headProp={<mesh name="head-load" />} />
        </group>
      </group>
    </FigureWarmupEnabled.Provider>
  )
}

it('submits each rig for color and shadow on entry, including a zero-count indoor body', async () => {
  const scene = new THREE.Scene()
  const renderer = new THREE.WebGPURenderer({ forceWebGL: true })
  const pass = createScenePass(scene, new THREE.PerspectiveCamera())
  const owner = createSceneFrame(pass, renderer)
  const post = new THREE.RenderPipeline(renderer)
  post.outputNode = pass.getTextureNode()
  const root = createRoot(document.createElement('canvas'))
  const gl = { render() {}, setSize() {}, setPixelRatio() {} }
  await root.configure({ gl: gl as never, scene, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  try {
    // Replace a visit before it gets a frame. Only the incoming rigs should
    // reach the renderer, even though the R3F scene is shared across visits.
    await act(async () => root.render(<Settlement visit={1} />))
    const departed = scene.getObjectByName('outdoors')!.getObjectByName('figure-body')
    await act(async () => root.render(<Settlement visit={2} />))
    const outside = scene.getObjectByName('outdoors')!.getObjectByName('figure-body') as THREE.SkinnedMesh
    const inside = scene.getObjectByName('indoors')!.getObjectByName('figure-body') as THREE.SkinnedMesh
    const parent = inside.parent!
    const siblings = [...parent.children]
    expect(inside.geometry).not.toBe(outside.geometry)
    const draws: THREE.SkinnedMesh[][] = []
    let restoredAtPost = false
    let fail = true
    vi.spyOn(renderer, 'render').mockImplementation((object) => {
      if (object !== scene) {
        restoredAtPost = inside.parent === parent && inside.count === 1
        return
      }

      // The scene and its nested shadow draws traverse the same staged graph.
      for (const shadow of [false, true]) {
        const submitted: THREE.SkinnedMesh[] = []
        scene.traverseVisible((drawable) => {
          expect(drawable).not.toBe(departed)
          expect(drawable.name).not.toBe('head-load')
          if (drawable.name === 'figure-body' && (!shadow || drawable.castShadow)) submitted.push(drawable as THREE.SkinnedMesh)
        })
        draws.push(submitted)
      }
      if (inside.parent === scene) {
        expect(outside.count).toBe(1)
        expect(inside.count).toBe(0)
        expect(inside.frustumCulled).toBe(false)
        expect(outside.frustumCulled).toBe(false)
        scene.updateMatrixWorld()
        expect(new THREE.Vector3().setFromMatrixPosition(inside.matrixWorld).toArray()).toEqual([3, 0, 5])
      }
      if (fail) throw new Error('test render failure')
    })

    expect(() => owner.render(post, null)).toThrow('test render failure')
    expect(draws).toEqual([[outside, inside], [outside, inside]])
    expect(parent.children).toEqual(siblings)
    expect(inside.count).toBe(1)
    expect(inside.matrixWorldAutoUpdate).toBe(true)
    expect(outside.frustumCulled).toBe(true)

    fail = false
    owner.render(post, null)
    owner.render(post, null)
    expect(draws.slice(2)).toEqual([[outside, inside], [outside, inside], [outside], [outside]])
    expect(restoredAtPost).toBe(true)
    expect(inside.frustumCulled).toBe(true)
    expect(inside.getObjectByName('head-load')?.visible).toBe(true)
  } finally {
    await act(async () => root.unmount())
    post.dispose()
    pass.dispose()
  }
})
