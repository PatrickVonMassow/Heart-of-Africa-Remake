import { describe, it, expect } from 'vitest'
import * as THREE from 'three/webgpu'
import { texture } from 'three/tsl'
import { collectSceneResources, newReleaseSet, pruneDeadBindGroups, releaseRenderLists, releaseSceneResources, releasableTexture, PlaceReleaseTracker } from './placeRelease'

/** Counts 'dispose' events — the signal three's render objects release on. */
function track<T extends THREE.EventDispatcher<{ dispose: object }>>(o: T): { o: T; n: () => number } {
  let n = 0
  o.addEventListener('dispose', () => n++)
  return { o, n: () => n }
}

function scene() {
  const shared = track(new THREE.MeshStandardNodeMaterial())
  const own = track(new THREE.MeshBasicNodeMaterial())
  const multiA = track(new THREE.MeshBasicNodeMaterial())
  const multiB = track(new THREE.MeshBasicNodeMaterial())
  const geoShared = track(new THREE.BoxGeometry())
  const geoSkin = track(new THREE.BufferGeometry())
  const root = new THREE.Scene()
  const group = new THREE.Group()
  root.add(group)
  group.add(new THREE.Mesh(geoShared.o, shared.o))
  group.add(new THREE.Mesh(geoShared.o, own.o))
  group.add(new THREE.SkinnedMesh(geoSkin.o, shared.o))
  group.add(new THREE.Mesh(geoShared.o, [multiA.o, multiB.o]))
  group.add(new THREE.Object3D())
  return { root, group, mats: [shared, own, multiA, multiB], geos: [geoShared, geoSkin] }
}

describe('place release set', () => {
  it('collects each drawn material and geometry once, array materials included', () => {
    const s = scene()
    const set = newReleaseSet()
    collectSceneResources(s.root, set)
    collectSceneResources(s.root, set)
    expect(set.materials.size).toBe(4)
    expect(set.geometries.size).toBe(2)
  })

  it('disposes the whole set exactly once and empties it', () => {
    const s = scene()
    const set = newReleaseSet()
    collectSceneResources(s.root, set)
    expect(releaseSceneResources(set)).toEqual({ materials: 4, geometries: 2, textures: 0 })
    for (const t of [...s.mats, ...s.geos]) expect(t.n()).toBe(1)
    expect(releaseSceneResources(set)).toEqual({ materials: 0, geometries: 0, textures: 0 })
    for (const t of [...s.mats, ...s.geos]) expect(t.n()).toBe(1)
  })
})

describe('PlaceReleaseTracker', () => {
  it('releases what an earlier sample saw, even after the object unmounted', () => {
    const s = scene()
    const gone = track(new THREE.MeshBasicNodeMaterial())
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), gone.o)
    s.group.add(mesh)
    const tracker = new PlaceReleaseTracker(() => s.root, 2)
    tracker.frame() // sampled
    s.group.remove(mesh)
    tracker.frame()
    expect(tracker.leave().materials).toBe(5)
    expect(gone.n()).toBe(1)
    for (const t of s.mats) expect(t.n()).toBe(1)
  })

  it('does not traverse on leave: objects attached after the last sample are kept', () => {
    const s = scene()
    const tracker = new PlaceReleaseTracker(() => s.root, 100)
    tracker.frame()
    const next = track(new THREE.MeshBasicNodeMaterial())
    s.root.add(new THREE.Mesh(new THREE.BufferGeometry(), next.o))
    tracker.leave()
    expect(next.n()).toBe(0)
  })

  it('releases nothing on a leave before the first rendered frame (StrictMode remount)', () => {
    const s = scene()
    const tracker = new PlaceReleaseTracker(() => s.root)
    expect(tracker.leave()).toEqual({ materials: 0, geometries: 0, textures: 0 })
    for (const t of [...s.mats, ...s.geos]) expect(t.n()).toBe(0)
    tracker.frame()
    expect(tracker.leave().materials).toBe(4)
  })
})

describe('PlaceReleaseTracker on the renderer draw path', () => {
  /** three r185's RenderObjects.get(object, material, scene, camera, ...): the
   *  call every draw — shadow passes included — makes for its render object. */
  function renderer() {
    const drawn: unknown[] = []
    const objects = {
      get(object: unknown, material: unknown, scene: unknown, camera: unknown) {
        drawn.push([object, material, scene, camera])
        return drawn.length
      },
    }
    return { gl: { _objects: objects }, objects, drawn }
  }

  it('releases a mesh drawn and removed between two scene samples, its own geometry under a shared material too', () => {
    const s = scene()
    const { gl, objects } = renderer()
    const tracker = new PlaceReleaseTracker(() => s.root, 30)
    const detach = tracker.attach(gl)
    tracker.frame() // the sample: the flash below is not in the graph yet
    const flashMat = track(new THREE.MeshBasicNodeMaterial())
    const flashGeo = track(new THREE.BufferGeometry())
    const flash = new THREE.Mesh(flashGeo.o, flashMat.o)
    const sharedGeo = track(new THREE.BufferGeometry())
    const sharer = new THREE.Mesh(sharedGeo.o, s.mats[0].o)
    for (const m of [flash, sharer]) {
      s.group.add(m)
      expect(objects.get(m, m.material, s.root, null)).toBeGreaterThan(0) // drawn, result passed through
      s.group.remove(m)
    }
    tracker.frame()
    tracker.leave()
    detach()
    expect(flashMat.n()).toBe(1)
    expect(flashGeo.n()).toBe(1)
    expect(sharedGeo.n()).toBe(1)
  })

  it('records only draws of its own scene and restores the renderer on detach', () => {
    const s = scene()
    const { gl, objects } = renderer()
    const original = objects.get
    const tracker = new PlaceReleaseTracker(() => s.root)
    const detach = tracker.attach(gl)
    tracker.frame()
    const quad = track(new THREE.MeshBasicNodeMaterial()) // a post pass draws its own quad "scene"
    const q = new THREE.Mesh(new THREE.BufferGeometry(), quad.o)
    objects.get(q, quad.o, q, null)
    detach()
    expect(objects.get).toBe(original)
    tracker.leave()
    expect(quad.n()).toBe(0)
    expect(tracker.attach(null)).toBeTypeOf('function') // fails soft without the internals
  })

  it('releases a texture assigned to a material after its first recorded draw', () => {
    const s = scene()
    const { gl, objects } = renderer()
    const tracker = new PlaceReleaseTracker(() => s.root)
    const detach = tracker.attach(gl)
    tracker.frame()
    const mat = new THREE.MeshBasicNodeMaterial()
    const m = new THREE.Mesh(new THREE.BufferGeometry(), mat)
    objects.get(m, mat, s.root, null) // first draw: no map yet
    const late = track(new THREE.DataTexture(new Uint8Array(4), 1, 1))
    mat.map = late.o // swapped in later; the draw hook does not rescan
    objects.get(m, mat, s.root, null)
    detach()
    tracker.leave()
    expect(late.n()).toBe(1)
  })

  it('releases a texture swapped in and out again during the visit', () => {
    const s = scene()
    const { gl, objects } = renderer()
    const tracker = new PlaceReleaseTracker(() => s.root, 30)
    const detach = tracker.attach(gl)
    const mat = new THREE.MeshBasicNodeMaterial()
    const m = new THREE.Mesh(new THREE.BufferGeometry(), mat)
    objects.get(m, mat, s.root, null)
    tracker.frame() // frame 0: a sample
    const passing = track(new THREE.DataTexture(new Uint8Array(4), 1, 1))
    mat.map = passing.o
    for (let i = 1; i < 30; i++) tracker.frame()
    tracker.frame() // frame 30: the next sample sees the map
    mat.map = null // swapped out before leave
    detach()
    tracker.leave()
    expect(passing.n()).toBe(1)
  })

  it('resumes the texture refresh next frame after the slice runs out', () => {
    const s = scene()
    const { gl, objects } = renderer()
    let ms = 0
    const scans: number[] = []
    const tracker = new PlaceReleaseTracker(() => s.root, 4, () => ms)
    const detach = tracker.attach(gl)
    const maps = s.mats.map((mat, i) => {
      const map = track(new THREE.DataTexture(new Uint8Array(4), 1, 1))
      const mesh = new THREE.Mesh(s.geos[0].o, mat.o)
      objects.get(mesh, mat.o, s.root, null)
      Object.defineProperty(mat.o, 'map', {
        enumerable: true,
        configurable: true,
        get: () => {
          scans.push(i)
          ms += 1.1
          return map.o
        },
      })
      return map
    })

    tracker.frame()
    expect(scans).toEqual([0, 1])
    tracker.frame()
    expect(scans).toEqual([0, 1, 2, 3])
    for (const mat of s.mats) Object.defineProperty(mat.o, 'map', { value: null })
    tracker.frame()
    tracker.frame()
    expect(scans).toHaveLength(4)
    detach()
    expect(tracker.leave().textures).toBe(4)
    for (const map of maps) expect(map.n()).toBe(1)
  })

  it('collects current textures even when leaving with a refresh in progress', () => {
    const s = scene()
    const { gl, objects } = renderer()
    let ms = 0
    const tracker = new PlaceReleaseTracker(() => s.root, 4, () => {
      ms += 3
      return ms
    })
    const detach = tracker.attach(gl)
    for (const mat of s.mats) objects.get(new THREE.Mesh(s.geos[0].o, mat.o), mat.o, s.root, null)
    const late = track(new THREE.DataTexture(new Uint8Array(4), 1, 1))
    s.mats[3].o.map = late.o
    tracker.frame() // reached only the first material
    detach()
    expect(tracker.leave().textures).toBe(1)
    expect(late.n()).toBe(1)

    const detachAgain = tracker.attach(gl)
    const mat = s.mats[3].o
    mat.map = null
    objects.get(new THREE.Mesh(s.geos[0].o, mat), mat, s.root, null)
    const next = track(new THREE.DataTexture(new Uint8Array(4), 1, 1))
    mat.map = next.o
    tracker.frame()
    mat.map = null
    detachAgain()
    expect(tracker.leave().textures).toBe(1)
    expect(next.n()).toBe(1)
  })

  it('can pause within one shader graph and visits a shared node only once', () => {
    const s = scene()
    const { gl, objects } = renderer()
    let ms = 0
    const scans: string[] = []
    const tracker = new PlaceReleaseTracker(() => s.root, 30, () => ms)
    const detach = tracker.attach(gl)
    const mat = s.mats[0].o
    objects.get(new THREE.Mesh(s.geos[0].o, mat), mat, s.root, null)
    const map = track(new THREE.DataTexture(new Uint8Array(4), 1, 1))
    const children = <T>(name: string, nodes: T[]) => () => {
      scans.push(name)
      ms += 1.1
      return nodes
    }
    const leaf = { isNode: true, isTextureNode: true, value: map.o, getChildren: children('map', []) }
    const left = { isNode: true, getChildren: children('left', [leaf]) }
    const right = { isNode: true, getChildren: children('right', [leaf]) }
    const root = { isNode: true, getChildren: children('root', [left, right]) }
    Object.assign(mat, { colorNode: root })

    tracker.frame()
    expect(scans).toEqual(['root', 'right'])
    tracker.frame()
    expect(scans).toEqual(['root', 'right', 'map', 'left'])
    tracker.frame()
    expect(scans).toHaveLength(4)
    mat.colorNode = null
    detach()
    expect(tracker.leave().textures).toBe(1)
    expect(map.n()).toBe(1)
  })

  it('frees a shared geometry on every leave, not only the first (r185 geometry bookkeeping)', () => {
    const s = scene()
    const { gl, objects } = renderer()
    // Faithful to three r185 Geometries: a draw adds the dispose listener only
    // while the geometry's entry is not marked initialized; dispose leaves it marked.
    const data = new Map<object, { initialized: boolean }>()
    let frees = 0
    const draw = (g: THREE.BufferGeometry) => {
      if (data.get(g)?.initialized) return
      data.set(g, { initialized: true })
      const onDispose = () => {
        frees++
        g.removeEventListener('dispose', onDispose)
      }
      g.addEventListener('dispose', onDispose)
    }
    const withGeometries = { ...gl, _geometries: { delete: (o: object) => data.delete(o) } }
    const geo = new THREE.BufferGeometry() // a cached asset both visits draw
    for (let visit = 1; visit <= 2; visit++) {
      const tracker = new PlaceReleaseTracker(() => s.root)
      const detach = tracker.attach(withGeometries)
      tracker.frame()
      const mesh = new THREE.Mesh(geo, s.mats[0].o)
      objects.get(mesh, mesh.material, s.root, null)
      draw(geo)
      detach()
      tracker.leave()
      expect(frees).toBe(visit)
    }
  })

  it('leaves an interleaved geometry to its owner', () => {
    const buffer = new THREE.InterleavedBuffer(new Float32Array(12), 6)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0))
    geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(buffer, 3, 3))
    const root = new THREE.Group()
    root.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial()))
    const set = newReleaseSet()
    collectSceneResources(root, set)
    expect(set.geometries.size).toBe(0)
    expect(set.materials.size).toBe(1)
  })

  it('does not dispose an interleaved geometry drawn through the renderer hook', () => {
    const s = scene()
    const { gl, objects } = renderer()
    const buffer = new THREE.InterleavedBuffer(new Float32Array(12), 6)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0))
    let disposed = 0
    geo.addEventListener('dispose', () => disposed++)
    const tracker = new PlaceReleaseTracker(() => s.root)
    const detach = tracker.attach(gl)
    tracker.frame()
    const mesh = new THREE.Mesh(geo, s.mats[0].o)
    objects.get(mesh, mesh.material, s.root, null)
    detach()
    tracker.leave()
    expect(disposed).toBe(0)
  })
})

describe('textures bound by released materials', () => {
  it('disposes map properties and TSL texture nodes once, sharing included', () => {
    const map = track(new THREE.DataTexture(new Uint8Array(4), 1, 1))
    const viaNode = track(new THREE.CanvasTexture(document.createElement('canvas')))
    const a = new THREE.MeshStandardNodeMaterial()
    a.map = map.o
    const b = new THREE.MeshStandardNodeMaterial()
    b.colorNode = texture(viaNode.o).rgb.mul(0.5)
    const c = new THREE.MeshBasicNodeMaterial()
    c.colorNode = texture(viaNode.o)
    const root = new THREE.Group()
    for (const m of [a, b, c]) root.add(new THREE.Mesh(new THREE.BufferGeometry(), m))
    const set = newReleaseSet()
    collectSceneResources(root, set)
    expect(releaseSceneResources(set).textures).toBe(2)
    expect(map.n()).toBe(1)
    expect(viaNode.n()).toBe(1)
  })

  it('leaves render-target and depth textures alone', () => {
    const rt = new THREE.RenderTarget(4, 4)
    expect(releasableTexture(rt.texture)).toBe(false)
    expect(releasableTexture(new THREE.DepthTexture(4, 4))).toBe(false)
    expect(releasableTexture(new THREE.DataTexture(new Uint8Array(4), 1, 1))).toBe(true)
    expect(releasableTexture(null)).toBe(false)
  })

  it('leaves GPU-written textures alone: their contents cannot re-upload from a source', () => {
    expect(releasableTexture(new THREE.StorageTexture(4, 4))).toBe(false)
    expect(releasableTexture(new THREE.FramebufferTexture(4, 4))).toBe(false)
    const tex = new THREE.StorageTexture(4, 4)
    const m = new THREE.MeshBasicNodeMaterial()
    m.colorNode = texture(tex)
    const set = newReleaseSet()
    collectSceneResources(new THREE.Mesh(new THREE.BufferGeometry(), m), set)
    expect(set.textures.size).toBe(0)
  })
})

describe('render lists on leaving a place', () => {
  type List = { begin(): List; finish(): void; push(...a: unknown[]): void; renderItems: Array<{ object: unknown }> }
  type Lists = { get(scene: unknown, camera: unknown): List; dispose(): void }
  async function renderLists(): Promise<Lists> {
    const listsPath = 'three/src/renderers/common/RenderLists.js'
    const lightingPath = 'three/src/renderers/common/Lighting.js'
    const { default: RenderLists } = (await import(/* @vite-ignore */ listsPath)) as { default: new (l: unknown) => Lists }
    const { default: Lighting } = (await import(/* @vite-ignore */ lightingPath)) as { default: new () => unknown }
    return new RenderLists(new Lighting())
  }
  /** One shadow pass of a village: its sun's shadow camera draws a figure. */
  function shadowPass(lists: Lists, scene: THREE.Scene, camera: THREE.Camera, figure: THREE.Mesh) {
    const list = lists.get(scene, camera).begin()
    list.push(figure, figure.geometry, figure.material, 0, 0, null, null)
    list.finish()
  }
  const pinned = (lists: Lists, scene: THREE.Scene, camera: THREE.Camera, figure: THREE.Mesh) =>
    lists.get(scene, camera).renderItems.some((i) => i.object === figure)

  it('a shadow camera that never renders again pins the figure it last drew, until the lists are released', async () => {
    const lists = await renderLists()
    const scene = new THREE.Scene()
    // the left village's sun: still reachable (three's node caches hold its shadow node)
    const oldShadowCamera = new THREE.OrthographicCamera()
    const oldFigure = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicNodeMaterial())
    shadowPass(lists, scene, oldShadowCamera, oldFigure)
    // the next village renders with its own lights; the old camera is never drawn again
    shadowPass(lists, scene, new THREE.OrthographicCamera(), new THREE.Mesh())
    expect(pinned(lists, scene, oldShadowCamera, oldFigure)).toBe(true) // the retention
    expect(releaseRenderLists({ _renderLists: lists })).toBe(true)
    expect(pinned(lists, scene, oldShadowCamera, oldFigure)).toBe(false)
  })

  it('fails soft on a renderer without render lists', () => {
    expect(releaseRenderLists(null)).toBe(false)
    expect(releaseRenderLists({})).toBe(false)
  })
})

describe('bind groups three never forgets', () => {
  /** three r185's bookkeeping, reduced to what the leak is made of: each
   *  sampled texture's data keeps a Set of the bind groups sampling it, and
   *  destroying a bind group deletes its bindings data but not those entries. */
  function renderer() {
    const textureData = new WeakMap<object, { bindGroups: Set<object> }>()
    const bindingData = new WeakMap<object, object>()
    const memoryMap = new Map<object, number>()
    const map = <V,>(m: WeakMap<object, V>) => ({ has: (o: object) => m.has(o), get: (o: object) => m.get(o) })
    const r = { info: { memoryMap }, _textures: map(textureData), _bindings: map(bindingData) }
    const upload = (t: THREE.Texture) => {
      memoryMap.set(t, 0)
      textureData.set(t, { bindGroups: new Set() })
    }
    const draw = (samples: THREE.Texture[]) => {
      const group = { bindings: samples.map((t) => ({ texture: t })) }
      bindingData.set(group, {})
      for (const t of samples) textureData.get(t)!.bindGroups.add(group)
      return group
    }
    const destroy = (group: object) => bindingData.delete(group) // what _destroyBindings does
    // a disposed texture leaves the renderer (geometry dispose frees a morph texture)
    const release = (t: THREE.Texture) => memoryMap.delete(t)
    return { r, upload, draw, destroy, release, groups: (t: THREE.Texture) => textureData.get(t)!.bindGroups }
  }

  it('a session texture keeps every destroyed figure bind group, and with it the figure morph texture, until pruned', () => {
    const { r, upload, draw, destroy, release, groups } = renderer()
    const dfg = new THREE.DataTexture() // lives for the session, never disposed
    upload(dfg)
    const kept = draw([dfg])
    for (let village = 0; village < 3; village++) {
      const morph = new THREE.DataArrayTexture()
      upload(morph)
      destroy(draw([dfg, morph])) // the village's figure, left again
      release(morph)
    }
    expect(groups(dfg).size).toBe(4) // the leak: three destroyed groups still referenced
    expect(pruneDeadBindGroups(r)).toBe(3)
    expect([...groups(dfg)]).toEqual([kept]) // a live group is never touched
    expect(pruneDeadBindGroups(r)).toBe(0)
  })

  it('fails soft on a renderer without the bookkeeping', () => {
    expect(pruneDeadBindGroups(null)).toBe(0)
    expect(pruneDeadBindGroups({ info: {} })).toBe(0)
  })
})

it('counts live detached draws and their exclusive GPU resources', () => {
  const scene = new THREE.Scene()
  const resident = new THREE.Group()
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardNodeMaterial())
  const removed = mesh.clone()
  resident.add(mesh, removed)
  const light = new THREE.DirectionalLight()
  const target = new THREE.RenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4) })
  light.shadow.map = target
  resident.add(light)
  scene.add(resident)

  const exclusive = new THREE.Texture()
  const shared = new THREE.Texture()
  const orphaned = new THREE.Texture()
  const group = { bindings: [{ texture: exclusive }, { texture: shared }] }
  const travel = { bindings: [{ texture: shared }] }
  const orphan = { bindings: [{ texture: orphaned }] }
  const draw = { _bindings: [group] }
  const staleDraw = { _bindings: [orphan] }
  const owned = { usedTimes: 1 }
  const stale = { usedTimes: 1 }
  const renderer = {
    _objects: { get: (object: unknown) => object === mesh ? draw : staleDraw },
    _pipelines: new Map([[draw, { pipeline: owned }], [staleDraw, { pipeline: stale }]]),
    _textures: new Map<object, { bindGroups?: Set<object>; initialized?: boolean; textures?: THREE.Texture[]; depthTexture?: THREE.Texture | null }>([
      [target, { initialized: true, textures: target.textures, depthTexture: target.depthTexture }],
      [exclusive, { bindGroups: new Set([group]) }],
      [shared, { bindGroups: new Set([group, travel]) }],
      [orphaned, { bindGroups: new Set([orphan]) }],
    ]),
    _bindings: new Map([[group, owned], [travel, { usedTimes: 1 }], [orphan, stale]]),
    info: { memoryMap: new Map([exclusive, shared, orphaned, target.texture, target.depthTexture!].map((t) => [t, 1])) },
  }
  const tracker = new PlaceReleaseTracker(() => scene)
  const detach = tracker.attach(renderer)
  Reflect.apply(renderer._objects.get, renderer._objects, [mesh, mesh.material, scene])
  Reflect.apply(renderer._objects.get, renderer._objects, [removed, removed.material, scene])
  detach()
  removed.removeFromParent()
  resident.removeFromParent()

  expect(tracker.residentResources(renderer, resident)).toEqual({ renderTargets: 1, textures: 3, pipelines: 1 })
  owned.usedTimes++
  expect(tracker.residentResources(renderer, resident)).toEqual({ renderTargets: 1, textures: 2, pipelines: 0 })
  renderer._textures.delete(target)
  renderer.info.memoryMap.delete(target.texture)
  renderer.info.memoryMap.delete(target.depthTexture!)
  expect(tracker.residentResources(renderer, resident)).toEqual({ renderTargets: 0, textures: 0, pipelines: 0 })
})
