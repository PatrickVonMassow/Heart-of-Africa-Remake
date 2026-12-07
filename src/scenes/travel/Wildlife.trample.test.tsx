import { render } from '@testing-library/react'
import { OrthographicCamera } from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { groundStainSlots } from '../../render/groundStains'
import { useGame } from '../../state/store'
import { BENCH_SEED } from '../../systems/benchmark'
import { setupGeodata } from '../../test/geodata'
import { latLonToWorld, worldToLatLon } from '../../world/geo'
import { sampleTerrain } from '../../world/terrain'
import { Wildlife } from './Wildlife'

const frames = vi.hoisted(() => [] as Array<(
  state: { clock: { elapsedTime: number }; camera: OrthographicCamera },
  delta: number,
) => void>)
vi.mock('../../render/useTimedFrame', () => ({
  useTimedFrame: (_system: string, callback: (typeof frames)[number]) => { frames.push(callback) },
}))

// Mount the scene's React components and effects in jsdom, omitting the
// Three host elements. The simulation still writes its real stain uniforms.
vi.mock('react/jsx-dev-runtime', async (importOriginal) => {
  const runtime = await importOriginal<typeof import('react/jsx-dev-runtime')>()
  return {
    ...runtime,
    jsxDEV: (...args: Parameters<typeof runtime.jsxDEV>) => typeof args[0] === 'string' ? null : runtime.jsxDEV(...args),
  }
})

it('uploads a ground stain at a zebra freshly killed by a moving elephant', async () => {
  await setupGeodata()
  const initial = useGame.getState()
  const { x, z } = latLonToWorld(-2.2, 34.8)
  const heightAt = (x: number, z: number) => {
    const { lat, lon } = worldToLatLon(x, z)
    return sampleTerrain(lat, lon, BENCH_SEED).height
  }
  useGame.setState({ seed: BENCH_SEED, mode: 'travel', placeId: null, pos: { x, z: z - 8 } })
  const view = render(<Wildlife />)
  try {
    const { herdsRef, stains } = (window as unknown as {
      __wildlife: {
        herdsRef: { current: Record<string, Array<{ x: number; z: number }>> }
        stains: { current: Array<{ x: number; z: number; r: number }> }
      }
    }).__wildlife
    const camera = new OrthographicCamera()
    const clock = { elapsedTime: 0 }
    const step = () => {
      clock.elapsedTime += 1 / 60
      frames[0]({ camera, clock }, 1 / 60)
    }
    step() // Populate the stream keys before isolating the two actors.
    for (const herd of Object.values(herdsRef.current)) herd.length = 0
    const zebra = { x, z, y: heightAt(x, z), rot: 0, scale: 1, phase: 0, dead: false }
    const elephant = { x, z: z - 0.9, y: heightAt(x, z - 0.9), rot: 0, heading: 0, scale: 1, phase: 0 }
    herdsRef.current.zebra.push(zebra)
    herdsRef.current.elephant.push(elephant)

    expect(stains.current).toHaveLength(0)
    step()

    expect(zebra).toMatchObject({ dead: true, deathCause: 'trample' })
    expect(stains.current).toEqual([expect.objectContaining({ x: zebra.x, z: zebra.z, r: expect.any(Number) })])
    const slot = groundStainSlots()[0]
    expect(slot.x).toBe(zebra.x)
    expect(slot.y).toBe(zebra.z)
    expect(slot.z).toBeGreaterThan(0)
    step()
    expect(stains.current).toHaveLength(1)
  } finally {
    view.unmount()
    useGame.setState(initial, true)
    frames.length = 0
  }
})
