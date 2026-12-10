import { InstancedMesh } from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { gameRandom, setGameRandomSeed } from './gameRandom'

it('replays the route rolls while each split draw gets its own Three identity', () => {
  const ordinaryRandom = vi.spyOn(Math, 'random')
  try {
    setGameRandomSeed(12)
    const rolls = [gameRandom(), gameRandom()]
    expect(ordinaryRandom).not.toHaveBeenCalled()
    const first = new InstancedMesh(undefined, undefined, 1)

    setGameRandomSeed(12)
    expect([gameRandom(), gameRandom()]).toEqual(rolls)
    const second = new InstancedMesh(undefined, undefined, 1)
    expect(second.uuid).not.toBe(first.uuid)

    setGameRandomSeed(null)
    ordinaryRandom.mockReturnValue(0.25)
    expect(gameRandom()).toBe(0.25)
  } finally {
    setGameRandomSeed(null)
    ordinaryRandom.mockRestore()
  }
})
