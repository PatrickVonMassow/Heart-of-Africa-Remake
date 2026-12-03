// @vitest-environment node
// Reproduction (point 1447): the figure geometry caches are keyed per person,
// dress layer and village palette, so visiting village after village only ever
// grew them — the CPU arrays of every figure built this session stayed on the
// heap (~120 MB per village measured). The settlement cache now retains one place.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import * as THREE from 'three/webgpu'
import { createRoot, extend } from '@react-three/fiber'
import Info from 'three/src/renderers/common/Info.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import type { FigureLook } from './placeFigureContext'
import { FigureCacheContext, figureCacheSize, releaseFigureCaches, usePlaceFigureCache } from './figureCache'
import { SkinnedFigure } from './skinnedFigure'
import { PlaceReleaseTracker } from './placeRelease'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let asset: VillagerAsset

beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

const VILLAGES = [
  { peopleId: 'bambara', palette: ['#3a5a8a', '#8a4a2a', '#c2b090'] },
  { peopleId: 'hausa', palette: ['#5a3a8a', '#2a8a4a', '#b0c290'] },
  { peopleId: 'zulu', palette: ['#8a3a3a', '#4a2a8a', '#90b0c2'] },
]

function CachedPlace({ cacheKey, children }: { cacheKey: string; children: React.ReactNode }) {
  const cache = usePlaceFigureCache(cacheKey)
  return <FigureCacheContext value={cache}>{children}</FigureCacheContext>
}

type GeometryTracker = {
  has(renderObject: { geometry: THREE.BufferGeometry }): boolean
  initGeometry(renderObject: { geometry: THREE.BufferGeometry; getAttributes(): unknown[] }): void
  delete(geometry: THREE.BufferGeometry): void
}

async function visit(v: (typeof VILLAGES)[number], i: number, villager = asset, cacheKey?: string, tracker?: { info: Info; geometries: GeometryTracker }) {
  const look: FigureLook = {
    peopleId: v.peopleId,
    drivers: { coldness: 0, harmattan: 0, karif: 0 },
    year: 1890,
    palette: v.palette,
    radial: 16,
    villager,
  }
  const scene = new THREE.Group()
  const root = createRoot({} as HTMLCanvasElement)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  const figures = (
    <primitive object={scene}>
      {(['female', 'male'] as const).map((sex) => (
        <SkinnedFigure key={sex} look={look} cloth={v.palette[0]} scale={1} sex={sex} age="adult" identityKey={`v${i}-${sex}`} />
      ))}
    </primitive>
  )
  await act(async () => root.render(cacheKey ? <CachedPlace cacheKey={cacheKey}>{figures}</CachedPlace> : figures))
  const bodies: THREE.SkinnedMesh[] = []
  scene.traverse((o) => o.name === 'figure-body' && bodies.push(o as THREE.SkinnedMesh))
  let memory: number[] | undefined
  if (tracker) {
    const { info, geometries } = tracker
    const release = new PlaceReleaseTracker(() => scene)
    release.attach({ _geometries: geometries })
    for (const { geometry } of bodies) {
      const renderObject = { geometry, getAttributes: () => Object.values(geometry.attributes) }
      if (!geometries.has(renderObject)) geometries.initGeometry(renderObject)
    }
    memory = [info.memory.geometries]
    release.frame()
    release.leave()
    memory.push(info.memory.geometries)
  }
  await act(async () => root.unmount())
  return { bodies, memory }
}

describe('figure caches across village visits', () => {
  it('reuses undressed templates for the same asset after releasing a visit', async () => {
    const villager = { ...asset }
    const bodyBuilds = () => performance.getEntriesByName('villager-gltf-person').length
    const before = bodyBuilds()
    await visit(VILLAGES[0], 0, villager)
    expect(bodyBuilds()).toBe(before + 2)
    releaseFigureCaches()
    expect(figureCacheSize()).toBe(0)

    await visit(VILLAGES[0], 0, villager)
    expect(bodyBuilds()).toBe(before + 2)
    releaseFigureCaches()

    await visit(VILLAGES[0], 0, { ...villager })
    expect(bodyBuilds()).toBe(before + 4)
    releaseFigureCaches()
  })

  it('reuses dressed geometry for a repeat entry while releasing its GPU resources on each leave', async () => {
    const geometryModule = 'three/src/renderers/common/Geometries.js'
    const { default: Geometries } = await import(/* @vite-ignore */ geometryModule) as {
      default: new (attributes: { delete(): void }, info: Info) => GeometryTracker
    }
    const info = new Info()
    const tracker = { info, geometries: new Geometries({ delete() {} }, info) }
    const first = await visit(VILLAGES[0], 0, asset, 'first-high', tracker)
    const repeat = await visit(VILLAGES[0], 0, asset, 'first-high', tracker)
    expect(first.memory).toEqual([2, 0])
    expect(repeat.memory).toEqual([2, 0])
    for (const [i, body] of repeat.bodies.entries()) {
      expect(body.geometry).toBe(first.bodies[i].geometry)
      expect(body.skeleton).not.toBe(first.bodies[i].skeleton)
    }

    const changed = await visit(VILLAGES[0], 0, asset, 'first-medium')
    expect(changed.bodies[0].geometry).not.toBe(repeat.bodies[0].geometry)

    const fresh = await visit(VILLAGES[0], 0, asset, 'first-high')
    await visit(VILLAGES[1], 1, asset, 'second-high')
    const afterHop = await visit(VILLAGES[0], 0, asset, 'first-high')
    expect(afterHop.bodies[0].geometry).not.toBe(fresh.bodies[0].geometry)
  })

  it('grow with every village while nothing releases them', async () => {
    releaseFigureCaches()
    const sizes: number[] = []
    for (const [i, v] of VILLAGES.entries()) {
      await visit(v, i)
      sizes.push(figureCacheSize())
    }
    expect(sizes[1]).toBeGreaterThan(sizes[0])
    expect(sizes[2]).toBeGreaterThan(sizes[1])
  })

  it('stay bounded by one village when each leave releases them', async () => {
    releaseFigureCaches()
    const sizes: number[] = []
    for (const [i, v] of VILLAGES.entries()) {
      await visit(v, i)
      sizes.push(figureCacheSize())
      expect(releaseFigureCaches()).toBe(sizes[i])
      expect(figureCacheSize()).toBe(0)
    }
    expect(Math.max(...sizes)).toBeLessThan(sizes[0] * 2)
  })
})
