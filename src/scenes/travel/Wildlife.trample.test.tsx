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

// Mount the scene's React components and effects in jsdom. Strip the Three
// host trees, keeping the simulation component inside its named group.
vi.mock('react/jsx-dev-runtime', async (importOriginal) => {
  const runtime = await importOriginal<typeof import('react/jsx-dev-runtime')>()
  return {
    ...runtime,
    jsxDEV: (...args: Parameters<typeof runtime.jsxDEV>) => {
      if (typeof args[0] !== 'string') return runtime.jsxDEV(...args)
      const props = args[1] as { name?: string; children?: ReturnType<typeof runtime.jsxDEV> }
      return props.name === 'travel-herd-batches' ? props.children ?? null : null
    },
  }
})

it.each(['idle', 'chasing'] as const)('crushes a calf and preserves the %s hunter’s position at death', async (hunter) => {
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
    const { herdsRef, stains, lion } = (window as unknown as {
      __wildlife: {
        herdsRef: { current: Record<string, Array<{ x: number; z: number }>> }
        stains: { current: Array<{ x: number; z: number; r: number }> }
        lion: { mode: string; lx: number; lz: number; timer: number; victim: unknown; victimHunt: boolean }
      }
    }).__wildlife
    const camera = new OrthographicCamera()
    const clock = { elapsedTime: 0 }
    const dt = 1 / 60
    const stepHerd = () => {
      clock.elapsedTime += dt
      frames[0]({ camera, clock }, dt)
    }
    const stepHunt = () => frames[1]({ camera, clock }, dt)
    stepHerd() // Populate the stream keys before isolating the two animals.
    for (const herd of Object.values(herdsRef.current)) herd.length = 0
    const zebra = { x, z, y: heightAt(x, z), rot: 0, scale: 0.55, phase: 0, dead: false, young: true }
    const elephant = { x, z: z - 0.9, y: heightAt(x, z - 0.9), rot: 0, heading: 0, scale: 1, phase: 0 }
    herdsRef.current.zebra.push(zebra)
    herdsRef.current.elephant.push(elephant)

    const initialHunt = { ...lion }
    const start = { lx: x + 12, lz: z }
    const chasing = hunter === 'chasing'
    const mode = chasing ? 'chase' : 'idle'
    Object.assign(lion, { ...start, mode, timer: 30, victim: chasing ? zebra : null, victimHunt: chasing })
    try {
      expect(stains.current).toHaveLength(0)
      stepHerd()

      expect(zebra).toMatchObject({ dead: true, deathCause: 'trample' })
      expect(lion).toMatchObject({ ...start, mode })
      expect(stains.current).toEqual([expect.objectContaining({ x: zebra.x, z: zebra.z, r: expect.any(Number) })])
      const slot = groundStainSlots()[0]
      expect(slot.x).toBe(zebra.x)
      expect(slot.y).toBe(zebra.z)
      expect(slot.z).toBeGreaterThan(0)

      stepHunt()
      stepHerd()
      expect(stains.current).toHaveLength(1)
      expect(lion.mode).toBe(mode)
      expect(zebra).not.toHaveProperty('dissolve')
      if (!chasing) {
        expect(lion).toMatchObject({ ...start, victim: null })
        return
      }

      const distanceToCalf = () => Math.hypot(lion.lx - zebra.x, lion.lz - zebra.z)
      expect(start.lx - lion.lx).toBeGreaterThan(0)
      expect(distanceToCalf()).toBeGreaterThan(11)
      for (let frame = 0; frame < 240 && lion.mode === 'chase'; frame++) {
        const { lx, lz } = lion
        stepHunt()
        expect(Math.hypot(lion.lx - lx, lion.lz - lz)).toBeLessThanOrEqual(4.5 * dt + 1e-8)
        expect(zebra).not.toHaveProperty('dissolve')
      }
      expect(lion.mode).toBe('feed')
      expect(distanceToCalf()).toBeCloseTo(Math.hypot(0.7, 0.25))
      stepHunt()
      expect(zebra).toHaveProperty('dissolve', expect.any(Number))
    } finally {
      Object.assign(lion, initialHunt)
    }
  } finally {
    view.unmount()
    useGame.setState(initial, true)
    frames.length = 0
  }
})
