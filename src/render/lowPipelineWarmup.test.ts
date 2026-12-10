import { BoxGeometry, Group, Mesh, PerspectiveCamera, Scene } from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { QUALITY_PRESETS } from '../config/quality'
import { useGame } from '../state/store'
import { useUi } from '../state/ui'
import { enableAsyncPipelineCompile } from './asyncPipelines'
import { lowSceneWarming, renderWithLowPipelineWarmup } from './lowPipelineWarmup'

it('stages offscreen meshes in the live draw and holds movement until pipelines are warm', async () => {
  const ui = useUi.getState()
  const { mode, placeId } = useGame.getState()
  useUi.setState({ detailLevel: 'low', benchProgress: null, deviceLost: false })
  useGame.setState({ mode: 'travel', placeId: null })
  const scene = new Scene()
  const terrain = new Group()
  terrain.name = 'travel-terrain'
  const mesh = new Mesh(new BoxGeometry())
  mesh.position.set(200, 0, -4)
  terrain.add(mesh)
  scene.add(terrain)
  const camera = new PerspectiveCamera()
  let complete!: () => void
  const backend = {
    createRenderPipeline: (_object: unknown, pending: unknown[] | null) => {
      pending?.push(new Promise<void>((resolve) => { complete = resolve }))
    },
  }
  const handle = enableAsyncPipelineCompile(backend)
  const draw = vi.fn()
  try {
    expect(lowSceneWarming(scene)).toBe(true)
    renderWithLowPipelineWarmup(scene, camera, backend, () => {
      expect(mesh.frustumCulled).toBe(false)
      expect(mesh.count).toBe(0)
      backend.createRenderPipeline(mesh, null)
    })
    expect(mesh.frustumCulled).toBe(true)
    expect(mesh.count).toBe(1)
    const frames = QUALITY_PRESETS.low.pipelineWarmupStableFrames
    for (let i = 0; i < frames; i++) renderWithLowPipelineWarmup(scene, camera, backend, draw)
    expect(lowSceneWarming(scene)).toBe(true)
    complete()
    await Promise.resolve()
    for (let i = 0; i < frames; i++) renderWithLowPipelineWarmup(scene, camera, backend, draw)
    expect(lowSceneWarming(scene)).toBe(false)
    const progress = { config: 'low-preset', configIndex: 0, configCount: 1, framesDone: 0, framesTotal: 10,
      remainingMs: 1000, phase: 'savanna-standing' }
    useUi.setState({ benchProgress: progress })
    expect(lowSceneWarming(scene)).toBe(true)
    useUi.setState({ benchProgress: { ...progress, diagnosis: true } })
    expect(lowSceneWarming(scene)).toBe(false)
    useUi.setState({ benchProgress: null })
    useGame.setState({ mode: 'place', placeId: 'cairo' })
    expect(lowSceneWarming(scene)).toBe(true)
  } finally {
    handle?.restore()
    useGame.setState({ mode, placeId })
    useUi.setState(ui)
  }
})
