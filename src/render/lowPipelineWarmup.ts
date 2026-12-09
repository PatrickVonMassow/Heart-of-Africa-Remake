import { Frustum, Matrix4, Mesh, type Camera, type Scene } from 'three/webgpu'
import { QUALITY_PRESETS } from '../config/quality'
import { useGame } from '../state/store'
import { useUi } from '../state/ui'
import { asyncPipelineHandle, type PipelineBackend } from './asyncPipelines'

interface Warmup {
  key: string
  elapsed: number
  stable: number
  ready: boolean
  offscreen?: Mesh[]
}

const warmups = new WeakMap<Scene, Warmup>()

function warmupKey(): string | null {
  const ui = useUi.getState()
  if (ui.detailLevel !== 'low' || ui.benchProgress || ui.deviceLost) return null
  const { mode, placeId, seed } = useGame.getState()
  return `${seed}/${mode}/${placeId ?? ''}`
}

export function lowSceneWarming(scene: Scene): boolean {
  const key = warmupKey()
  if (key === null) return false
  const state = warmups.get(scene)
  return state?.key !== key || !state.ready
}

/** Use the live scene pass so the prewarmed pipelines match its target and lights.
 * Offscreen meshes enter the pass with zero instances, so they cannot paint the
 * picture during warmup. Streaming continues while locomotion waits. */
export function renderWithLowPipelineWarmup(
  scene: Scene, camera: Camera, backend: PipelineBackend, delta: number, draw: () => void,
): void {
  const key = warmupKey()
  if (key === null) {
    warmups.delete(scene)
    draw()
    return
  }
  let state = warmups.get(scene)
  if (state?.key !== key) {
    state = { key, elapsed: 0, stable: 0, ready: false }
    warmups.set(scene, state)
  }
  if (state.ready) {
    draw()
    return
  }
  const { pipelineWarmupMeshesPerFrame, pipelineWarmupStableFrames, pipelineWarmupMaxSeconds } = QUALITY_PRESETS.low
  state.elapsed += delta
  const ground = scene.getObjectByName(useGame.getState().mode === 'place' ? 'ground-disc' : 'travel-terrain')
  if (ground && !state.offscreen && (ground instanceof Mesh || ground.children.length > 0)) {
    const offscreen: Mesh[] = []
    scene.updateMatrixWorld()
    camera.updateWorldMatrix(true, false)
    const matrix = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const frustum = new Frustum().setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    scene.traverseVisible((object) => {
      if (object instanceof Mesh && object.frustumCulled && camera.layers.test(object.layers) &&
        !frustum.intersectsObject(object)) offscreen.push(object)
    })
    state.offscreen = offscreen
  }

  const staged = state.offscreen?.splice(0, pipelineWarmupMeshesPerFrame) ?? []
  const counts = staged.map((mesh) => mesh.count)
  try {
    for (const mesh of staged) {
      mesh.frustumCulled = false
      mesh.count = 0
    }
    draw()
  } finally {
    staged.forEach((mesh, index) => {
      mesh.count = counts[index]
      mesh.frustumCulled = true
    })
  }
  const pipelines = asyncPipelineHandle(backend)?.state()
  const warm = !pipelines || (pipelines.pending === 0 && pipelines.queued === 0)
  state.stable = warm && state.offscreen?.length === 0 ? state.stable + 1 : 0
  if (state.stable >= pipelineWarmupStableFrames || state.elapsed >= pipelineWarmupMaxSeconds) {
    state.ready = true
    state.offscreen = undefined
  }
}
