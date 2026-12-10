import { Frustum, Matrix4, Mesh, type Camera, type Scene } from 'three/webgpu'
import { QUALITY_PRESETS } from '../config/quality'
import { useGame } from '../state/store'
import { useUi } from '../state/ui'
import { asyncPipelineHandle, type PipelineBackend } from './asyncPipelines'

interface Warmup {
  key: string
  stable: number
  startedAt: number
  status: 'warming' | 'ready' | 'timed-out'
  offscreen?: Mesh[]
}

const warmups = new WeakMap<Scene, Warmup>()

function warmupKey(): string | null {
  const ui = useUi.getState()
  if (ui.detailLevel !== 'low' || ui.benchProgress?.diagnosis || ui.deviceLost) return null
  const { mode, placeId, seed } = useGame.getState()
  return `${seed}/${mode}/${placeId ?? ''}/${ui.benchProgress?.phase ?? ''}`
}

export function lowSceneWarmupStatus(scene: Scene): Warmup['status'] | 'inactive' {
  const key = warmupKey()
  if (key === null) return 'inactive'
  const state = warmups.get(scene)
  return state?.key === key ? state.status : 'warming'
}

export function lowSceneWarming(scene: Scene): boolean {
  return lowSceneWarmupStatus(scene) === 'warming'
}

/** Use the live scene pass so the prewarmed pipelines match its target and lights.
 * Offscreen meshes enter the pass with zero instances, so they cannot paint the
 * picture during warmup. Streaming continues while locomotion waits. */
export function renderWithLowPipelineWarmup(
  scene: Scene, camera: Camera, backend: PipelineBackend, draw: () => void,
): void {
  const key = warmupKey()
  if (key === null) {
    warmups.delete(scene)
    draw()
    return
  }
  let state = warmups.get(scene)
  if (state?.key !== key) {
    state = { key, stable: 0, startedAt: performance.now(), status: 'warming' }
    warmups.set(scene, state)
  }
  const { pipelineWarmupMeshesPerFrame, pipelineWarmupStableFrames, pipelineWarmupMaxMs } = QUALITY_PRESETS.low
  if (state.status === 'warming' && performance.now() - state.startedAt >= pipelineWarmupMaxMs) {
    state.status = 'timed-out'
    state.offscreen = undefined
    if (import.meta.env.DEV) {
      console.warn(`Low scene pipeline warmup exceeded ${pipelineWarmupMaxMs} ms (${key}). Resuming movement.`)
    }
  }
  if (state.status !== 'warming') {
    draw()
    return
  }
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
  if (state.stable >= pipelineWarmupStableFrames) {
    state.status = 'ready'
    state.offscreen = undefined
  }
}
