import { advance, createRoot, extend, useFrame } from '@react-three/fiber'
import { act } from '@testing-library/react'
import { Group, Scene } from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { PlaceRenderScope } from './placeRenderScope'
import { ScenePortal } from './scenePortal'

it('detaches the same meshes and pauses frames, including frames inside a bone portal', async () => {
  extend({ Group })
  const scene = new Scene()
  const root = createRoot(document.createElement('canvas'))
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await root.configure({ scene, gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  const frame = vi.fn()
  const bone = new Group()

  function Tick({ name }: { name: string }) {
    useFrame(() => { frame(name) })
    return <group name={name} />
  }

  const draw = (active: boolean) => root.render(
    <PlaceRenderScope active={active}>
      <Tick name="direct" />
      <primitive object={bone}><ScenePortal container={bone}><Tick name="portal" /></ScenePortal></primitive>
    </PlaceRenderScope>,
  )

  try {
    await act(async () => { draw(true) })
    const direct = scene.getObjectByName('direct')
    const portal = scene.getObjectByName('portal')
    expect(direct).toBeDefined()
    expect(portal).toBeDefined()
    act(() => advance(1))
    expect(frame.mock.calls).toEqual([['direct'], ['portal']])

    frame.mockClear()
    await act(async () => { draw(false) })
    act(() => advance(2))
    expect(scene.children).toEqual([])
    expect(frame).not.toHaveBeenCalled()

    await act(async () => { draw(true) })
    act(() => advance(3))
    expect(scene.getObjectByName('direct')).toBe(direct)
    expect(scene.getObjectByName('portal')).toBe(portal)
    expect(frame.mock.calls).toEqual([['direct'], ['portal']])
  } finally {
    await act(async () => { root.unmount() })
  }
})
