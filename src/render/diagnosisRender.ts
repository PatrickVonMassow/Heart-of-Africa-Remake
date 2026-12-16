import {
  Fog, FrontSide, Light, Mesh, MeshBasicNodeMaterial, MeshLambertNodeMaterial, NodeMaterial, type MeshStandardNodeMaterial,
  PlaneGeometry, SphereGeometry, type Material, type Object3D, type Scene,
} from 'three/webgpu'
import type { DiagnosisGroup, DiagnosisLever, DiagnosisProbe } from '../systems/presetDiagnosis'
import type { DiagnosisRenderOverrides } from '../systems/diagnosisCatalogue'
import { diagnosisBatches } from './diagnosisBatches'
import { SEA_PLANE_SEGMENTS, SEA_PLANE_SIZE } from './seaPlaneLattice'
import { setPlaceFrameOverrides } from '../systems/placeFrame'
import { DIAGNOSIS_ANALYSIS } from '../config/balance'

type Variant = (levers: ReadonlySet<DiagnosisLever>) => Material | null
const materialVariants = new WeakMap<Material, Variant>()

export function registerDiagnosisVariant(material: Material, variant: Variant): void {
  materialVariants.set(material, variant)
}

interface DiagnosisSort {
  sortObjects?: boolean
  _opaqueSort?: unknown
}

const groupNames: Record<DiagnosisGroup, readonly string[]> = {
  terrain: ['travel-terrain', 'ground-disc', 'landscape-backdrop'],
  dressing: ['travel-dressing'],
  sea: ['travel-sea'],
  sky: ['travel-sky'],
  landmarks: ['travel-landmarks'],
  'natural-sites': ['travel-natural-sites'],
  rivers: ['travel-rivers'],
  figures: ['traveller-root'],
  buildings: [],
}

/** Check the mounted renderables before applying an ablation. A named React
 * group may already exist while its streamed or lazy children are still absent. */
export function diagnosisSceneReady(scene: Scene, probe: DiagnosisProbe, settlement: boolean): boolean {
  const required = new Set<DiagnosisGroup>(settlement ? ['terrain', 'sky'] : ['terrain', 'sea', 'sky'])
  if (probe.hide) required.add(probe.hide)
  if (probe.flat) required.add(probe.flat)
  scene.traverseVisible((root) => {
    for (const group of required) {
      if (root.userData.diagnosisGroup !== group && !groupNames[group].includes(root.name)) continue
      root.traverseVisible((object) => {
        if (!(object instanceof Mesh) || object.count === 0 || object.geometry.drawRange.count === 0 ||
          !(object.geometry.getAttribute('position')?.count > 0)) return
        const hasMaterial = Array.isArray(object.material)
          ? object.material.some((material) => material.visible) : object.material.visible
        if (hasMaterial) required.delete(group)
      })
    }
  })
  return required.size === 0
}

interface DiagnosisRender {
  render(normal: () => void, rawCanvas: () => void): void
  error: Error | null
  verification?: { status: 'already-in-effect' | 'different-state'; reason: string }
  dispose(): void
}

let active: DiagnosisRender | null = null

/** Sample the live scene after simulation updates. The changes last only for
 * this draw, so visibility, fog and lights remain available to game systems. */
export function beginDiagnosisRender(scene: Scene, probe: DiagnosisProbe, renderer?: DiagnosisSort): DiagnosisRender {
  const levers = new Set(probe.levers)
  const split = probe.render?.splitBatches
  const batches = split && diagnosisBatches(split.group, split.size)
  const replacements = new Map<Material, Material>()
  const geometries = new Map<string, PlaneGeometry | SphereGeometry>()
  const terrainGroups = groupNames.terrain
  const sceneLever = Array.from(levers).some((lever) =>
    lever.startsWith('sky-') || lever.startsWith('sea-') || lever.startsWith('terrain-') ||
    lever === 'water-octaves-1' || lever === 'river-detail-off')
  const hasRiverLever = levers.has('river-detail-off') || levers.has('water-octaves-1')
  const group = probe.hide ?? probe.flat
  const town = probe.render
  if (town?.behaviourInterval !== undefined || town?.labelsOff) {
    setPlaceFrameOverrides({ behaviourInterval: town.behaviourInterval, labelsOff: town.labelsOff })
  }

  const cheapMaterials = new Map<Mesh['material'], MeshBasicNodeMaterial>()
  const materialFor = (original: Mesh['material']): MeshBasicNodeMaterial => {
    const cached = cheapMaterials.get(original)
    if (cached) return cached
    if (Array.isArray(original)) throw new Error('diagnosis: expected a single terrain or sea material')
    const flat = new MeshBasicNodeMaterial({
      color: 0x808080,
      side: original.side,
      fog: !('fog' in original) || original.fog !== false,
      depthTest: original.depthTest,
      depthWrite: original.depthWrite,
      transparent: original.transparent,
      blending: original.blending,
    })
    // Keep vertex displacement, including the sea's wave geometry.
    if (original instanceof NodeMaterial) flat.positionNode = original.positionNode
    cheapMaterials.set(original, flat)
    return flat
  }

  const replacement = (material: Material, terrain: boolean): Material => {
    const cached = replacements.get(material)
    if (cached) return cached
    let variant = materialVariants.get(material)?.(levers) ?? null
    if (terrain && levers.has('terrain-lambert') && material instanceof NodeMaterial) {
      const source = variant instanceof NodeMaterial ? variant : material
      const lambert = new MeshLambertNodeMaterial()
      lambert.color.copy((source as MeshBasicNodeMaterial).color)
      lambert.colorNode = source.colorNode
      lambert.normalNode = source.normalNode
      lambert.positionNode = source.positionNode
      Object.assign(lambert, { emissiveNode: (source as MeshStandardNodeMaterial).emissiveNode })
      lambert.vertexColors = source.vertexColors
      lambert.side = source.side
      lambert.fog = source.fog
      variant?.dispose()
      variant = lambert
    }
    if (terrain && levers.has('terrain-front-side') && material.side !== FrontSide) {
      variant ??= material.clone()
      variant.side = FrontSide
    }
    replacements.set(material, variant ?? material)
    return variant ?? material
  }
  const state: DiagnosisRender = {
    error: null,
    render(normal, rawCanvas) {
      if (state.error) return
      const { fog, background, environment } = scene
      const visibility = new Map<Object3D, boolean>()
      const materials = new Map<Mesh, Mesh['material']>()
      const order = new Map<Object3D, number>()
      const geometry = new Map<Mesh, Mesh['geometry']>()
      const moveSky = (object: Object3D) => {
        order.set(object, object.renderOrder)
        object.renderOrder = Number.MAX_SAFE_INTEGER
      }
      const hide = (object: Object3D) => {
        visibility.set(object, object.visible)
        object.visible = false
      }
      let restoreBatches: (() => void) | undefined
      try {
        restoreBatches = batches?.apply(scene)
        const targets: Object3D[] = []
        const lights: Light[] = []
        if (group || probe.reducedLighting) scene.traverseVisible((object) => {
          if (group && (object.userData.diagnosisGroup === group || groupNames[group].includes(object.name))) targets.push(object)
          if (probe.reducedLighting && object instanceof Light) lights.push(object)
        })
        // A probe whose group is gone would sample the baseline as a "saving".
        if (group && targets.length === 0) throw new Error(`diagnosis: the ${group} scene group is missing`)
        if (sceneLever || probe.verify) {
          scene.traverseVisible((root) => {
            const terrain = terrainGroups.includes(root.name)
            const sky = root.name === 'travel-sky' || root.userData.diagnosisGroup === 'sky'
            const sea = root.name === 'travel-sea'
            const river = hasRiverLever &&
              (root.name === 'travel-rivers' || root.name === 'place-river' || root.name === 'place-river-foam')
            if (!terrain && !sky && !sea && !river) return
            if (sky && levers.has('sky-last')) moveSky(root)
            let verified = 0
            let mismatch = 0
            root.traverseVisible((object) => {
              if (!(object instanceof Mesh) || materials.has(object) || Array.isArray(object.material)) return
              const verifySea = sea && probe.verify === 'sea-after-opaque'
              const verifyTerrain = terrain && probe.verify === 'terrain-front-to-back'
              if (verifySea || verifyTerrain) {
                verified++
                if (verifySea ? !object.material.transparent || !object.material.depthTest
                  : object.material.transparent || object.renderOrder !== 0 || renderer?.sortObjects !== true ||
                    renderer._opaqueSort != null) mismatch++
              }
              if (levers.size) {
                const alternate = replacement(object.material, terrain)
                if (alternate !== object.material) {
                  materials.set(object, object.material)
                  object.material = alternate
                }
              }
              if (sky && levers.has('sky-last')) moveSky(object)
              if (sky && levers.has('sky-segments-16x10') && object.geometry instanceof SphereGeometry) {
                const radius = object.geometry.parameters.radius
                const key = `sky:${radius}`
                if (!geometries.has(key)) geometries.set(key, new SphereGeometry(radius, 16, 10))
                geometry.set(object, object.geometry)
                object.geometry = geometries.get(key)!
              }
              if (sea && (levers.has('sea-fog-extent') || levers.has('sea-segments-60'))) {
                const size = levers.has('sea-fog-extent') && fog instanceof Fog
                  ? Math.min(SEA_PLANE_SIZE, (2 * fog.far) / object.scale.x) : SEA_PLANE_SIZE
                const original = object.geometry
                const segments = original instanceof PlaneGeometry ? original.parameters.widthSegments : SEA_PLANE_SEGMENTS
                const cheaperSegments = levers.has('sea-segments-60') ? Math.min(segments, 60) : segments
                // Fog may ease every frame. Quantise the size to avoid allocating a mesh per frame.
                const extent = Math.floor(size / 10) * 10
                const key = `sea:${extent}:${cheaperSegments}`
                if (!geometries.has(key)) geometries.set(key, new PlaneGeometry(extent, extent, cheaperSegments, cheaperSegments))
                geometry.set(object, object.geometry)
                object.geometry = geometries.get(key)!
              }
            })
            if (verified > 0) state.verification = {
              status: mismatch === 0 ? 'already-in-effect' : 'different-state',
              reason: probe.verify === 'sea-after-opaque'
                ? `${verified - mismatch}/${verified} sea meshes in the transparent queue with depth test`
                : `${verified - mismatch}/${verified} terrain meshes use the default opaque depth sort within their render group`,
            }
          })
        }
        if (probe.fogOff) scene.fog = null
        if (probe.empty) {
          scene.background = null
          for (const child of scene.children) hide(child)
        }
        if (probe.reducedLighting) {
          scene.environment = null
          for (const light of lights) {
            // Keep the hemisphere fill and remove direct and local lighting.
            if (light.type !== 'HemisphereLight') hide(light)
          }
        }
        if (probe.hide) for (const target of targets) hide(target)
        if (probe.flat) for (const target of targets) target.traverseVisible((object) => {
          if (!(object instanceof Mesh) || materials.has(object)) return
          materials.set(object, object.material)
          object.material = materialFor(object.material)
        })
        if (town?.buildingDetailOff || town?.buildingsFlat || town?.figureShare !== undefined) {
          applyTownOverrides(scene, town, hide, (mesh) => {
            if (materials.has(mesh) || Array.isArray(mesh.material)) return
            materials.set(mesh, mesh.material)
            mesh.material = materialFor(mesh.material)
          })
        }
        if (probe.canvasPostOff) rawCanvas()
        else normal()
      } catch (error) {
        state.error = error instanceof Error ? error : new Error(String(error))
      } finally {
        restoreBatches?.()
        for (const [object, original] of geometry) object.geometry = original
        for (const [object, original] of order) object.renderOrder = original
        for (const [object, wasVisible] of visibility) object.visible = wasVisible
        for (const [mesh, material] of materials) mesh.material = material
        scene.fog = fog
        scene.background = background
        scene.environment = environment
      }
    },
    dispose() {
      if (town?.behaviourInterval !== undefined || town?.labelsOff) setPlaceFrameOverrides(null)
      batches?.dispose()
      if (active === state) active = null
      for (const material of cheapMaterials.values()) material.dispose()
      for (const [original, variant] of replacements) if (original !== variant) variant.dispose()
      for (const value of geometries.values()) value.dispose()
    },
  }
  active = state
  return state
}

/**
 * The render-side Cairo levers (item B3), applied to this draw only: building
 * detail hides the small building pieces that stay outside the settlement
 * batches, flat buildings shade every building mesh with one unlit material,
 * and a figure share draws only that share of the inhabitants.
 */
function applyTownOverrides(scene: Scene, town: DiagnosisRenderOverrides, hide: (object: Object3D) => void,
  flatten: (mesh: Mesh) => void): void {
  const { detailVertexMax } = DIAGNOSIS_ANALYSIS.cairoLevers
  let actors = 0
  scene.traverseVisible((root) => {
    const kind = root.userData.diagnosisGroup
    if (kind === 'buildings' && (town.buildingDetailOff || town.buildingsFlat)) {
      root.traverseVisible((object) => {
        if (!(object instanceof Mesh)) return
        if (town.buildingsFlat) flatten(object)
        if (town.buildingDetailOff && !object.userData.buildingBatch &&
          (object.geometry.getAttribute('position')?.count ?? 0) <= detailVertexMax) hide(object)
      })
    }
    if (kind === 'figures' && town.figureShare !== undefined) {
      const share = town.figureShare
      root.traverseVisible((object) => {
        if (!object.userData.actor || object === root) return
        // Keep `share` of the actors, spread evenly through the scene order.
        const keep = Math.floor((actors + 1) * share) > Math.floor(actors * share)
        actors++
        if (!keep) hide(object)
      })
    }
  })
}

export function renderWithDiagnosis(normal: (delta: number) => void, rawCanvas: () => void, delta: number): void {
  if (active) active.render(() => normal(delta), rawCanvas)
  else normal(delta)
}

export function hasDiagnosisRender(): boolean {
  return active !== null
}
