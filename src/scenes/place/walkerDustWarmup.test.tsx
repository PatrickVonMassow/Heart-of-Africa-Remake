import { act } from '@testing-library/react'
import { advance, createRoot, extend } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { balance } from '../../config/balance'
import { useUi } from '../../state/ui'
import { dustSources, type DustFoot } from './dustFeet'
import { WalkerDust } from './SmokeDust'

vi.mock('../../render/shelterWetness', () => ({ shelteredGroundWetnessAt: () => 0 }))

extend(THREE as unknown as Parameters<typeof extend>[0])

it('submits the empty pool on entry, then draws only while puffs are live', async () => {
  const submitted: number[] = []
  const gl = {
    render(scene: THREE.Scene) {
      scene.traverseVisible((object) => {
        if (object instanceof THREE.InstancedMesh) submitted.push(object.count)
      })
    },
    setSize() {},
    setPixelRatio() {},
  }
  const canvas = document.createElement('canvas')
  const root = createRoot(canvas)
  const initialLevel = useUi.getState().detailLevel
  const walker: DustFoot = { x: 0, z: 0, mode: 'walk', pause: 0 }
  const source = () => [walker]
  dustSources.add(source)
  useUi.setState({ detailLevel: 'medium' })
  try {
    await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
    await act(async () => root.render(<WalkerDust />))

    act(() => advance(0.1))
    act(() => advance(0.2))
    expect(submitted).toEqual([0])

    walker.x += Math.max(0.1, balance.walkerDust.spacing)
    act(() => advance(0.3))
    expect(submitted).toEqual([0, 1])

    walker.mode = 'idle'
    for (let frame = 4; frame < 100; frame++) act(() => advance(frame / 10))
    const afterExpiry = submitted.length
    act(() => advance(10))
    expect(submitted).toHaveLength(afterExpiry)
    expect(submitted.slice(1).every((count) => count === 1)).toBe(true)

    await act(async () => root.render(<group />))
    await act(async () => root.render(<WalkerDust />))
    act(() => advance(10.1))
    act(() => advance(10.2))
    expect(submitted.slice(afterExpiry)).toEqual([0])
  } finally {
    await act(async () => root.unmount())
    dustSources.delete(source)
    useUi.setState({ detailLevel: initialLevel })
  }
})
