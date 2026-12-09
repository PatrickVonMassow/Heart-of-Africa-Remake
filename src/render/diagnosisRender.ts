import { Light, Mesh, MeshBasicNodeMaterial, NodeMaterial, type Object3D, type Scene } from 'three/webgpu'
import type { DiagnosisGroup, DiagnosisProbe } from '../systems/lowDiagnosis'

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

interface DiagnosisRender {
  render(normal: () => void, rawCanvas: () => void): void
  error: Error | null
  dispose(): void
}

let active: DiagnosisRender | null = null

/** Sample the live scene after simulation updates. The changes last only for
 * this draw, so visibility, fog and lights remain available to game systems. */
export function beginDiagnosisRender(scene: Scene, probe: DiagnosisProbe): DiagnosisRender {
  const group = probe.hide ?? probe.flat
  const targets: Object3D[] = []
  const lights: Light[] = []
  if (group || probe.reducedLighting) scene.traverseVisible((object) => {
    if (group && (object.userData.diagnosisGroup === group || groupNames[group].includes(object.name))) targets.push(object)
    if (probe.reducedLighting && object instanceof Light) lights.push(object)
  })
  if (group && targets.length === 0) throw new Error(`diagnosis: the ${group} scene group is missing`)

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

  const state: DiagnosisRender = {
    error: null,
    render(normal, rawCanvas) {
      if (state.error) return
      const { fog, background, environment } = scene
      const visibility = new Map<Object3D, boolean>()
      const materials = new Map<Mesh, Mesh['material']>()
      const hide = (object: Object3D) => {
        visibility.set(object, object.visible)
        object.visible = false
      }
      try {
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
        if (probe.canvasPostOff) rawCanvas()
        else normal()
      } catch (error) {
        state.error = error instanceof Error ? error : new Error(String(error))
      } finally {
        for (const [object, wasVisible] of visibility) object.visible = wasVisible
        for (const [mesh, material] of materials) mesh.material = material
        scene.fog = fog
        scene.background = background
        scene.environment = environment
      }
    },
    dispose() {
      if (active === state) active = null
      for (const material of cheapMaterials.values()) material.dispose()
    },
  }
  active = state
  return state
}

export function renderWithDiagnosis(normal: (delta: number) => void, rawCanvas: () => void, delta: number): void {
  if (active) active.render(() => normal(delta), rawCanvas)
  else normal(delta)
}

export function hasDiagnosisRender(): boolean {
  return active !== null
}
