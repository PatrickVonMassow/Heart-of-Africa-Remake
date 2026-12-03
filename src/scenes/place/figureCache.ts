import { createContext, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildBodyGeometry, type BodyProportions } from '../../render/figureBody'
import { buildLayerGeometry } from '../../render/figureDress'
import type { VillagerAsset } from '../../render/villagerAsset'
import { gltfFigureGeometry, gltfLayerGeometry, gltfPerson, type GltfPerson } from '../../render/villagerFigureBody'
import type { DressLayer } from '../../systems/appearance'
import type { FigureIdentity } from './figureIdentity'

// ---- geometry caches: one build per distinct body and layer -----------------

function newFigureCache() {
  return {
    body: new Map<string, THREE.BufferGeometry>(),
    layer: new Map<string, THREE.BufferGeometry | null>(),
    figure: new Map<string, THREE.BufferGeometry>(),
    gltfFigure: new Map<string, THREE.BufferGeometry>(),
    gltfLayer: new Map<string, THREE.BufferGeometry | null>(),
  }
}

export type FigureCache = ReturnType<typeof newFigureCache>
const transientCache = newFigureCache()
export const FigureCacheContext = createContext<FigureCache>(transientCache)

let lastPlaceCache: { key: string; cache: FigureCache } | undefined

/** Keep the last visit's CPU geometry. The place release tracker still
 * releases its renderer resources on every leave. Publish only a committed
 * visit so an abandoned render cannot evict the cache. */
export function usePlaceFigureCache(key: string): FigureCache {
  const cache = useMemo(() => lastPlaceCache?.key === key ? lastPlaceCache.cache : newFigureCache(), [key])
  useLayoutEffect(() => {
    lastPlaceCache = { key, cache }
  }, [key, cache])
  return cache
}

function cachedBody(cache: FigureCache, p: BodyProportions, key: string, skin: string, paint: string | null, radial: number) {
  const k = `${key}|${skin}|${paint}|${radial}`
  let g = cache.body.get(k)
  if (!g) {
    g = buildBodyGeometry(p, { skin, paint }, radial)
    cache.body.set(k, g)
  }
  return g
}

const layerKey = (l: DressLayer, key: string, radial: number) =>
  `${key}|${radial}|${l.form}|${l.wear}|${l.material}|${l.colour}|${l.colour2}|${l.pattern}`

function cachedLayer(cache: FigureCache, l: DressLayer, p: BodyProportions, key: string, radial: number) {
  const k = layerKey(l, key, radial)
  if (!cache.layer.has(k)) cache.layer.set(k, buildLayerGeometry(l, p, radial))
  return cache.layer.get(k) ?? null
}

/** Body and every dress layer as ONE geometry: a villager is one draw. */
export function cachedFigure(cache: FigureCache, p: BodyProportions, layers: DressLayer[], key: string, skin: string, paint: string | null, radial: number) {
  const k = `${key}|${skin}|${paint}|${radial}|${layers.map((l) => layerKey(l, '', radial)).join('/')}`
  let g = cache.figure.get(k)
  if (!g) {
    const parts = [cachedBody(cache, p, key, skin, paint, radial)]
    for (const l of layers) {
      const lg = cachedLayer(cache, l, p, key, radial)
      if (lg) parts.push(lg)
    }
    g = parts.length === 1 ? parts[0] : mergeGeometries(parts, false)
    g.computeBoundingSphere()
    cache.figure.set(k, g)
  }
  return g
}

// ---- the glTF body (work-order "glTF villager body"; medium and high) --------

// Figure identities use two sexes, four ages and three builds. Keep those
// asset-specific body templates across visits. The templates are cloned before
// dressing or upload.
const personTemplates = new WeakMap<VillagerAsset, Map<string, GltfPerson>>()

export function cachedPerson(asset: VillagerAsset, id: FigureIdentity): GltfPerson {
  let personCache = personTemplates.get(asset)
  if (!personCache) {
    personCache = new Map()
    personTemplates.set(asset, personCache)
  }
  const k = `${id.sex}|${id.age}|${id.build}`
  let person = personCache.get(k)
  if (!person) {
    const t0 = performance.now()
    person = gltfPerson(asset, id.sex, id.age, id.build)
    personCache.set(k, person)
    // read by the verification's per-village cost record
    performance.measure?.('villager-gltf-person', { start: t0, end: performance.now() })
  }
  return person
}

/** One dress layer on a person's glTF body: the pipeline's garment
 *  (render/villagerFigureBody.ts gltfLayerGeometry), shared, never mutated. */
function cachedGltfLayer(cache: FigureCache, asset: VillagerAsset, person: GltfPerson, l: DressLayer, key: string, radial: number) {
  const k = layerKey(l, `${person.geometry.id}|${key}`, radial)
  if (!cache.gltfLayer.has(k)) cache.gltfLayer.set(k, gltfLayerGeometry(asset, person, l))
  return cache.gltfLayer.get(k) ?? null
}

/** The glTF body painted (skin, scalp) with every dress layer, as ONE geometry
 *  skinned to the asset's bones. The layers are the pipeline's garments,
 *  fitted to every clip and measured (scripts/villager/, penetration report),
 *  with the cover mask of the worn ones; no code-built layer. */
export function cachedGltfFigure(cache: FigureCache, asset: VillagerAsset, person: GltfPerson, layers: DressLayer[], key: string, skin: string, paint: string | null, radial: number) {
  const k = `${person.geometry.id}|${key}|${skin}|${paint}|${radial}|${layers.map((l) => layerKey(l, '', radial)).join('/')}`
  let g = cache.gltfFigure.get(k)
  if (!g) {
    const t0 = performance.now()
    g = gltfFigureGeometry(asset, person, layers, skin, paint, radial, (l) => cachedGltfLayer(cache, asset, person, l, key, radial))
    cache.gltfFigure.set(k, g)
    performance.measure?.('villager-gltf-figure', { start: t0, end: performance.now() })
  }
  return g
}

// ---- GPU release of the shared geometries ------------------------------------
// The place sweep frees vertex buffers and morph textures on leave. The last
// place cache keeps CPU geometry, which uploads again when drawn on re-entry.

const geometryUsers = new Map<THREE.BufferGeometry, number>()
/** Geometries the caches dropped while a figure still drew them: no later
 *  figure can reach them, so their last release may free the GPU side. */
const orphaned = new WeakSet<THREE.BufferGeometry>()

export function holdGeometry(g: THREE.BufferGeometry): void {
  geometryUsers.set(g, (geometryUsers.get(g) ?? 0) + 1)
}

/** Free an unreachable geometry once the current commit is done: a figure of an
 *  incoming settlement rendered in the same commit took it from the caches
 *  before they were cleared and holds it in its layout effect, after this
 *  commit's unmounts — then it stays orphaned and goes on that last release. */
function disposeAfterCommit(g: THREE.BufferGeometry): void {
  queueMicrotask(() => {
    if (geometryUsers.has(g)) orphaned.add(g)
    else g.dispose()
  })
}

export function releaseGeometry(g: THREE.BufferGeometry): void {
  const n = (geometryUsers.get(g) ?? 1) - 1
  if (n > 0) {
    geometryUsers.set(g, n)
    return
  }
  geometryUsers.delete(g)
  // No dispose here (point 1566): three/webgpu shares node-builder state, and
  // with it the morph DataArrayTexture, between render objects of one material
  // and geometry. A mid-visit dispose freed that texture and its dispose
  // listener; the next figure drawing the cached geometry re-uploaded a texture
  // nothing freed again (measured: +5..+13 per village). The place sweep
  // (placeRelease.ts) disposes every drawn geometry on leave instead; a
  // geometry no cache holds any more (the bird's-eye traveller, outside that
  // sweep) is unreachable for a redraw and is freed here.
  if (orphaned.has(g)) disposeAfterCommit(g)
}

/** Drop the standalone figure cache on place leave. The settlement has its
 * own one-visit cache. A standalone geometry still in use is disposed on its
 * last release. Returns the entries dropped. */
export function releaseFigureCaches(): number {
  const maps = Object.values(transientCache)
  let n = 0
  for (const m of maps) {
    n += m.size
    for (const v of m.values()) {
      if (!(v instanceof THREE.BufferGeometry)) continue
      // Unused now and unreachable after the clear: free it; still drawn: free
      // it on its last release.
      if (geometryUsers.has(v)) orphaned.add(v)
      else disposeAfterCommit(v)
    }
    m.clear()
  }
  return n
}

/** Entries held by the figure caches (verification and tests). */
export function figureCacheSize(): number {
  return Object.values(transientCache).reduce((size, map) => size + map.size, 0)
}
