import { describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh,
  FrontSide, MeshBasicNodeMaterial, MeshLambertNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Scene, SphereGeometry, Texture,
} from 'three/webgpu'
import { positionLocal } from 'three/tsl'
import { beginDiagnosisRender, diagnosisSceneReady, registerDiagnosisVariant, renderWithDiagnosis } from './diagnosisRender'

describe('diagnosis render overrides', () => {
  it('applies the Cairo town levers for one draw and restores the scene and the frame overrides', async () => {
    const { placeFrameStep } = await import('../systems/placeFrame')
    const scene = new Scene()
    const buildings = new Group()
    buildings.userData.diagnosisGroup = 'buildings'
    const batch = new Mesh(new BoxGeometry(), new MeshStandardNodeMaterial())
    batch.userData.buildingBatch = true
    const door = new Mesh(new BoxGeometry(), new MeshStandardNodeMaterial())
    buildings.add(batch, door)
    const figures = new Group()
    figures.userData.diagnosisGroup = 'figures'
    const people = Array.from({ length: 4 }, () => {
      const person = new Group()
      person.userData.actor = { kind: 'villager' }
      figures.add(person)
      return person
    })
    scene.add(buildings, figures)
    const probe = beginDiagnosisRender(scene, { name: 'town', render: {
      buildingDetailOff: true, buildingsFlat: true, figureShare: 0.5, behaviourInterval: 2, labelsOff: true } })
    const state = { frames: 0, delta: 0 }
    try {
      expect(placeFrameStep('labels', 0.01, state)).toBeNull()
      expect(placeFrameStep('place-behaviour', 0.01, state)).toBeNull()
      renderWithDiagnosis(() => {
        expect([batch.visible, door.visible]).toEqual([true, false])
        expect(batch.material).toBeInstanceOf(MeshBasicNodeMaterial)
        expect(people.filter((person) => person.visible)).toHaveLength(2)
      }, vi.fn(), 0.016)
      expect(probe.error).toBeNull()
      expect([door.visible, people.every((person) => person.visible)]).toEqual([true, true])
      expect(batch.material).toBeInstanceOf(MeshStandardNodeMaterial)
    } finally {
      probe.dispose()
    }
    expect(placeFrameStep('labels', 0.01, { frames: 0, delta: 0 })).toBe(0.01)
  })

  it('hides only the selected scene group for a draw, preserving existing visibility', () => {
    const scene = new Scene()
    const buildings = new Group()
    buildings.userData.diagnosisGroup = 'buildings'
    const figures = new Group()
    figures.userData.diagnosisGroup = 'figures'
    scene.add(buildings, figures)
    const probe = beginDiagnosisRender(scene, { name: 'hide-buildings', hide: 'buildings' })
    try {
      const normal = vi.fn(() => {
        expect(buildings.visible).toBe(false)
        expect(figures.visible).toBe(true)
      })
      const rawCanvas = vi.fn()
      renderWithDiagnosis(normal, rawCanvas, 0.016)
      expect(normal).toHaveBeenCalledOnce()
      expect(rawCanvas).not.toHaveBeenCalled()
      expect(probe.error).toBeNull()
      expect(buildings.visible).toBe(true)
    } finally {
      probe.dispose()
    }
  })

  it('preserves geometry and vertex displacement while swapping and releasing materials', () => {
    const scene = new Scene()
    const sea = new Group()
    sea.name = 'travel-sea'
    const original = new MeshStandardNodeMaterial()
    original.positionNode = positionLocal
    const geometry = new BoxGeometry()
    const mesh = new Mesh(geometry, original)
    scene.add(sea)
    sea.add(mesh)
    const probe = beginDiagnosisRender(scene, { name: 'flat-sea', flat: 'sea' })
    const disposed = vi.fn()
    try {
      const draw = vi.fn(() => {
        expect(mesh.geometry).toBe(geometry)
        expect(mesh.material).toBeInstanceOf(MeshBasicNodeMaterial)
        expect(mesh.material.positionNode).toBe(original.positionNode)
        mesh.material.addEventListener('dispose', disposed)
      })
      renderWithDiagnosis(draw, vi.fn(), 0.016)
      expect(draw).toHaveBeenCalledOnce()
      expect(probe.error).toBeNull()
      expect(mesh.material).toBe(original)
    } finally {
      probe.dispose()
    }
    expect(disposed).toHaveBeenCalledOnce()
  })

  it('restores atmosphere and lighting if a combination draw throws', () => {
    const scene = new Scene()
    const fog = scene.fog = new Fog(0xffffff, 1, 100)
    const environment = scene.environment = new Texture()
    const sun = new DirectionalLight()
    const hemi = new HemisphereLight()
    scene.add(sun, hemi)
    const probe = beginDiagnosisRender(scene, {
      name: 'combo', fogOff: true, reducedLighting: true, canvasPostOff: true,
    })
    try {
      const normal = vi.fn()
      const rawCanvas = vi.fn(() => {
        expect(scene.fog).toBeNull()
        expect(scene.environment).toBeNull()
        expect(sun.visible).toBe(false)
        expect(hemi.visible).toBe(true)
        throw new Error('test render failure')
      })
      renderWithDiagnosis(normal, rawCanvas, 0.016)
      expect(rawCanvas).toHaveBeenCalledOnce()
      expect(normal).not.toHaveBeenCalled()
      expect(probe.error?.message).toBe('test render failure')
      expect(scene.fog).toBe(fog)
      expect(scene.environment).toBe(environment)
      expect(sun.visible).toBe(true)
    } finally {
      probe.dispose()
    }
  })

  it('measures a scene with no visible draws or background through the normal canvas path', () => {
    const scene = new Scene()
    const background = scene.background = new Color(0xffffff)
    const visible = new Group()
    const hidden = new Group()
    hidden.visible = false
    scene.add(visible, hidden)
    const probe = beginDiagnosisRender(scene, { name: 'empty-scene', empty: true })
    try {
      renderWithDiagnosis(() => {
        expect(scene.children.every((child) => !child.visible)).toBe(true)
        expect(scene.background).toBeNull()
      }, vi.fn(), 0.016)
      expect(probe.error).toBeNull()
      expect(scene.background).toBe(background)
      expect(visible.visible).toBe(true)
      expect(hidden.visible).toBe(false)
    } finally {
      probe.dispose()
    }
  })

  it('applies geometry, draw order and shader variants together and restores them after the draw', () => {
    const scene = new Scene()
    scene.fog = new Fog(0xffffff, 95, 250)
    const water = new Group()
    const sky = new Group()
    const terrain = new Group()
    water.name = 'travel-sea'
    sky.name = 'travel-sky'
    terrain.name = 'travel-terrain'
    const material = new MeshStandardNodeMaterial()
    const originalSea = new PlaneGeometry(720, 720, 180, 180)
    const originalSky = new SphereGeometry(900, 32, 20)
    const seaMesh = new Mesh(originalSea, material)
    const skyMesh = new Mesh(originalSky, new MeshBasicNodeMaterial())
    const ground = new Mesh(new BoxGeometry(), new MeshStandardNodeMaterial())
    skyMesh.renderOrder = -10
    water.add(seaMesh)
    sky.add(skyMesh)
    terrain.add(ground)
    scene.add(water, sky, terrain)
    const cheap = new MeshStandardNodeMaterial()
    const build = vi.fn(() => cheap)
    registerDiagnosisVariant(material, build)
    const probe = beginDiagnosisRender(scene, {
      name: 'stack', levers: ['sea-fog-extent', 'sea-segments-60', 'water-octaves-1', 'sky-last',
        'sky-segments-16x10', 'terrain-front-side', 'terrain-lambert'],
    })
    try {
      renderWithDiagnosis(() => {
        expect(seaMesh.geometry.parameters).toMatchObject({ width: 500, widthSegments: 60 })
        expect(seaMesh.material).toBe(cheap)
        expect(skyMesh.geometry.parameters).toMatchObject({ widthSegments: 16, heightSegments: 10 })
        expect(skyMesh.renderOrder).toBeGreaterThan(ground.renderOrder)
        expect(ground.material).toBeInstanceOf(MeshLambertNodeMaterial)
        expect(ground.material.side).toBe(FrontSide)
      }, vi.fn(), 0.016)
      expect(probe.error).toBeNull()
      expect(build.mock.calls).toHaveLength(1)
      expect(seaMesh.geometry).toBe(originalSea)
      expect(seaMesh.material).toBe(material)
      expect(skyMesh.geometry).toBe(originalSky)
      expect(skyMesh.renderOrder).toBe(-10)
    } finally {
      probe.dispose()
    }
  })

  it('records transparent depth-tested sea as already drawn after the opaque queue', () => {
    const scene = new Scene()
    const sea = new Group()
    sea.name = 'travel-sea'
    sea.add(new Mesh(new PlaneGeometry(), new MeshStandardNodeMaterial({ transparent: true, depthTest: true })))
    scene.add(sea)
    const probe = beginDiagnosisRender(scene, { name: 'sea-after-opaque', verify: 'sea-after-opaque' })
    try {
      renderWithDiagnosis(() => {}, vi.fn(), 0.016)
      expect(probe.verification).toMatchObject({ status: 'already-in-effect' })
    } finally {
      probe.dispose()
    }
  })

})

it('waits for the sea and the selected probe geometry even when their groups are mounted', () => {
  const scene = new Scene()
  const makeGroup = (name: string) => {
    const group = new Group()
    group.name = name
    scene.add(group)
    return group
  }
  makeGroup('travel-terrain').add(new Mesh(new BoxGeometry()))
  makeGroup('travel-sky').add(new Mesh(new SphereGeometry()))
  const sea = makeGroup('travel-sea')
  const dressing = makeGroup('travel-dressing')
  const probe = { name: 'hide-dressing', hide: 'dressing' as const }
  expect(diagnosisSceneReady(scene, probe, false)).toBe(false)
  sea.add(new Mesh(new PlaneGeometry()))
  expect(diagnosisSceneReady(scene, probe, false)).toBe(false)
  const material = new MeshBasicNodeMaterial()
  const tree = new Mesh(new BoxGeometry(), material)
  tree.count = 0
  dressing.add(tree)
  expect(diagnosisSceneReady(scene, probe, false)).toBe(false)
  tree.count = 1
  expect(diagnosisSceneReady(scene, probe, false)).toBe(true)
  material.visible = false
  expect(diagnosisSceneReady(scene, probe, false)).toBe(false)
  material.visible = true
  tree.visible = false
  expect(diagnosisSceneReady(scene, probe, false)).toBe(false)
})

it('fails a hide probe whose group is missing instead of sampling the baseline', () => {
  const scene = new Scene()
  scene.add(new Group())
  const probe = beginDiagnosisRender(scene, { name: 'hide-buildings', hide: 'buildings' })
  try {
    renderWithDiagnosis(vi.fn(), vi.fn(), 0.016)
    expect(probe.error?.message).toMatch(/buildings scene group is missing/)
  } finally {
    probe.dispose()
  }
})
