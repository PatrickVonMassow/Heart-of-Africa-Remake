import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NodeFrame, PerspectiveCamera, RenderPipeline, Scene, Texture, WebGPURenderer } from 'three/webgpu'
import { velocity } from 'three/tsl'
import BloomNode from 'three/addons/tsl/display/BloomNode.js'
import GTAONode from 'three/addons/tsl/display/GTAONode.js'
import TRAANode from 'three/addons/tsl/display/TRAANode.js'
import { Effects } from './Effects'
import { createScenePass } from './scenePass'
import { useUi } from '../state/ui'
import { useGame } from '../state/store'
import { EyeAdaptationNode } from './eyeAdaptation'
import { finishBenchmarkScene, resetBenchmarkScene } from '../state/benchmarkScene'

const fiber = vi.hoisted(() => ({ state: {} as Record<string, unknown>, frame: () => {} }))
vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: Record<string, unknown>) => unknown) => selector(fiber.state),
  useFrame: (callback: (state: Record<string, unknown>, delta: number) => void) => {
    fiber.frame = () => callback(fiber.state, 1 / 60)
  },
}))
vi.mock('./environment', () => ({ createEnvironmentTexture: () => new Texture(), updateEnvironmentTexture: () => {} }))

const initialUi = useUi.getState()
const currentPass = () => (window as unknown as { __scenePass: ReturnType<typeof createScenePass> }).__scenePass

const initialMode = useGame.getState().mode
afterEach(() => {
  finishBenchmarkScene()
  useUi.setState(initialUi, true)
  useGame.setState({ mode: initialMode })
})

function mountEffects() {
  const gl = new WebGPURenderer({ forceWebGL: true })
  vi.spyOn(gl, 'render').mockImplementation(() => {})
  fiber.state = { gl, scene: new Scene(), camera: new PerspectiveCamera(), clock: { elapsedTime: 0 } }
  // All graph construction and disposal is real; jsdom cannot draw a frame.
  const renderPipeline = vi.spyOn(RenderPipeline.prototype, 'render').mockImplementation(() => {})
  const view = render(<Effects />)
  fiber.frame()
  const processing = () => {
    fiber.frame()
    return renderPipeline.mock.instances.at(-1)!
  }
  return { ...view, processing }
}

describe('post chain ownership', () => {
  it('restarts jitter and temporal history on each benchmark scene revision', () => {
    useUi.setState({ detailLevel: 'medium', traaEnabled: true })
    const view = mountEffects()
    const pass = currentPass()
    const temporalPrototype = TRAANode.prototype as TRAANode & { setSize(width: number, height: number): void }
    const setSize = vi.spyOn(temporalPrototype, 'setSize')
    const camera = fiber.state.camera as PerspectiveCamera
    const offsets: number[] = []
    vi.mocked((fiber.state.gl as WebGPURenderer).render).mockImplementation(() => {
      offsets.push(camera.view!.offsetX)
    })
    const clock = fiber.state.clock as { elapsedTime: number }
    for (let i = 0; i < 2; i++) {
      resetBenchmarkScene(undefined, () => {})
      clock.elapsedTime = 4 / 60
      fiber.frame()
      clock.elapsedTime = 5 / 60
      fiber.frame()
    }
    expect(setSize.mock.calls.filter(([w, h]) => w === 1 && h === 1)).toHaveLength(2)
    expect(offsets).toHaveLength(4)
    expect(offsets[0]).not.toBe(offsets[1])
    expect(offsets.slice(0, 2)).toEqual(offsets.slice(2, 4))
    expect(currentPass()).toBe(pass)
    view.unmount()
  })

  it.each(['low', 'medium', 'high'] as const)('%s: toggles preserve the scene target and fragment outputs', (detailLevel) => {
    useUi.setState({ detailLevel, traaEnabled: true, ssaoEnabled: true })
    const view = mountEffects()
    const pass = currentPass()
    const target = pass.renderTarget
    const mrt = pass.getMRT()
    const textures = [...target.textures]
    const disposeScene = vi.spyOn(pass, 'dispose')
    for (const traaEnabled of [false, true, false, true, false]) {
      act(() => useUi.getState().setTraaEnabled(traaEnabled))
      expect(currentPass()).toBe(pass)
      expect(currentPass().renderTarget).toBe(target)
      expect(currentPass().getMRT()).toBe(mrt)
      expect(currentPass().renderTarget.textures).toEqual(textures)
      expect(textures.map((texture) => texture.name)).toEqual(['output', 'normal', 'velocity'])
      expect(disposeScene).not.toHaveBeenCalled()
    }
    view.unmount()
    expect(disposeScene).toHaveBeenCalledTimes(1)
    expect(currentPass()).toBeUndefined()
  })

  it('disposes each replaced post chain while preserving the scene through LOW and back', () => {
    useUi.setState({ detailLevel: 'high', traaEnabled: true, ssaoEnabled: true })
    const view = mountEffects()
    const pass = currentPass()
    const disposeScene = vi.spyOn(pass, 'dispose')
    const clearJitter = vi.spyOn(fiber.state.camera as PerspectiveCamera, 'clearViewOffset')
    const clearVelocity = vi.spyOn(velocity, 'setProjectionMatrix')
    const transitions = [
      { traaEnabled: false }, { traaEnabled: true }, { ssaoEnabled: false },
      { detailLevel: 'low' as const },
      { detailLevel: 'medium' as const }, { detailLevel: 'high' as const },
    ]
    for (const state of transitions) {
      const previous = view.processing()
      const disposePost = vi.spyOn(previous, 'dispose')
      act(() => useUi.setState(state))
      const next = view.processing()
      // Medium -> high with AO already off need not rebuild anything.
      expect(disposePost).toHaveBeenCalledTimes(next === previous ? 0 : 1)
      expect(currentPass()).toBe(pass)
      expect(disposeScene).not.toHaveBeenCalled()
    }
    expect(clearJitter).toHaveBeenCalled()
    expect(clearVelocity).toHaveBeenCalledWith(null)
    const finalPost = vi.spyOn(view.processing(), 'dispose')
    view.unmount()
    expect(finalPost).toHaveBeenCalledTimes(1)
    expect(disposeScene).toHaveBeenCalledTimes(1)
  })

  it('draws the scene before post on every frame across effect and graphics transitions', () => {
    const view = mountEffects()
    const gl = fiber.state.gl as WebGPURenderer
    const order: string[] = []
    vi.mocked(gl.render).mockImplementation((object) => {
      expect(object).toBe(fiber.state.scene)
      order.push('scene')
    })
    vi.mocked(RenderPipeline.prototype.render).mockImplementation(function (this: { outputNode: unknown }) {
      order.push('post')
      expect(order).toEqual(['scene', 'post'])
      // The real output ContextNode disables upstream automatic jitter: the
      // frame owner now brackets scene + post, including the first-ever frame.
      const output = this.outputNode as unknown as { getFlowContextData: () => Record<string, unknown> }
      expect(output.getFlowContextData().renderPipeline).toBeNull()
    })
    for (const state of [
      { traaEnabled: false }, { traaEnabled: true }, { detailLevel: 'high' as const },
      { ssaoEnabled: false }, { detailLevel: 'low' as const },
      { detailLevel: 'medium' as const }, { traaEnabled: false },
    ]) {
      act(() => useUi.setState(state))
      order.length = 0
      fiber.frame()
      expect(order).toEqual(['scene', 'post'])
    }
    view.unmount()
  })

  it('counts a committed pipeline rebuild, which is what the browser suite waits on', () => {
    const builds = () => (window as unknown as { __postBuilds?: number }).__postBuilds ?? 0
    const view = mountEffects()
    const afterMount = builds()
    expect(afterMount).toBeGreaterThan(0)
    act(() => useUi.setState({ traaEnabled: false }))
    expect(builds()).toBe(afterMount + 1)
    // A write that leaves the EFFECTIVE value alone rebuilds nothing, which is
    // why the suite only waits when the effective value changed.
    act(() => useUi.setState({ traaEnabled: false }))
    expect(builds()).toBe(afterMount + 1)
    view.unmount()
  })

  it.each(['scene', 'camera'] as const)('releases the scene pass when its %s changes', (field) => {
    const view = mountEffects()
    const previous = currentPass()
    const dispose = vi.spyOn(previous, 'dispose')
    fiber.state[field] = field === 'scene' ? new Scene() : new PerspectiveCamera()
    view.rerender(<Effects />)
    expect(currentPass()).not.toBe(previous)
    expect(dispose).toHaveBeenCalledTimes(1)
    const finalDispose = vi.spyOn(currentPass(), 'dispose')
    view.unmount()
    expect(finalDispose).toHaveBeenCalledTimes(1)
    expect(dispose).toHaveBeenCalledTimes(1)
  })

  // design.md §2.7: the adapting exposure is first-person only, at high only;
  // the bird's-eye view never builds it, whatever the level.
  const features = () =>
    (window as unknown as { __postFeatures?: { eyeAdaptation: boolean; sunGlare: boolean } }).__postFeatures
  it.each([
    ['place', 'high', true], ['place', 'medium', false], ['place', 'low', false],
    ['travel', 'high', false], ['travel', 'medium', false],
  ] as const)('%s at %s: eye adaptation and glare in the chain = %s', (mode, detailLevel, expected) => {
    useGame.setState({ mode })
    useUi.setState({ detailLevel })
    const view = mountEffects()
    expect(features()?.eyeAdaptation).toBe(expected)
    expect(features()?.sunGlare).toBe(expected)
    view.unmount()
  })

  it('switching to the bird\'s-eye view drops the adaptation node and frees it', () => {
    useGame.setState({ mode: 'place' })
    useUi.setState({ detailLevel: 'high' })
    const dispose = vi.spyOn(EyeAdaptationNode.prototype, 'dispose')
    const view = mountEffects()
    expect(features()?.eyeAdaptation).toBe(true)
    act(() => useGame.setState({ mode: 'travel' }))
    expect(features()?.eyeAdaptation).toBe(false)
    expect(dispose).toHaveBeenCalledTimes(1)
    view.unmount()
    dispose.mockRestore()
  })

  it('keeps the common passes on a scene cut and restarts the same temporal history', () => {
    useGame.setState({ mode: 'travel' })
    useUi.setState({ detailLevel: 'high', traaEnabled: true, ssaoEnabled: true })
    const temporalPrototype = TRAANode.prototype as TRAANode & { setSize(width: number, height: number): void }
    const resetHistory = vi.spyOn(temporalPrototype, 'setSize')
    const disposals = [vi.spyOn(TRAANode.prototype, 'dispose'), vi.spyOn(BloomNode.prototype, 'dispose'), vi.spyOn(GTAONode.prototype, 'dispose')]
    const view = mountEffects()
    try {
      const temporal = resetHistory.mock.instances.at(-1)
      expect(temporal).toBeInstanceOf(TRAANode)
      for (const mode of ['place', 'travel', 'place'] as const) {
        resetHistory.mockClear()
        act(() => useGame.setState({ mode }))
        expect(resetHistory).toHaveBeenCalledExactlyOnceWith(1, 1)
        expect(resetHistory.mock.instances[0]).toBe(temporal)
        disposals.forEach((dispose) => expect(dispose).not.toHaveBeenCalled())
      }
      view.unmount()
      disposals.forEach((dispose) => expect(dispose).toHaveBeenCalledTimes(1))
    } finally {
      resetHistory.mockRestore()
      disposals.forEach((dispose) => dispose.mockRestore())
    }
  })

  it.each(['medium', 'high'] as const)('seeds TRAA from the new scene before resolving a cut at %s', (detailLevel) => {
    useGame.setState({ mode: 'travel' })
    useUi.setState({ detailLevel, traaEnabled: true, ssaoEnabled: true })
    const temporalPrototype = TRAANode.prototype as unknown as {
      setSize(width: number, height: number): void
      updateBefore(frame: NodeFrame): void
      beautyNode: { renderTarget: { setSize(width: number, height: number): void; texture: Texture } }
    }
    const sizes = vi.spyOn(temporalPrototype, 'setSize')
    const view = mountEffects()
    const temporal = sizes.mock.contexts.at(-1) as typeof temporalPrototype
    const gl = fiber.state.gl as WebGPURenderer
    const copy = vi.spyOn(gl, 'copyTextureToTexture').mockImplementation(() => {})
    vi.spyOn(gl, 'initRenderTarget').mockImplementation(() => {})
    vi.spyOn(gl, 'setScissorTest').mockImplementation(() => {})
    const frame = new NodeFrame()
    frame.renderer = gl
    const beauty = temporal.beautyNode.renderTarget
    beauty.setSize(32, 16)

    // Run r185's real history logic with the renderer's GPU operations mocked.
    temporal.updateBefore(frame)
    const history = copy.mock.calls[0][1]
    copy.mockClear()
    temporal.updateBefore(frame)
    expect(copy).toHaveBeenCalledTimes(1)
    expect(copy.mock.calls[0][0]).not.toBe(beauty.texture)

    act(() => useGame.setState({ mode: 'place' }))
    const draw = vi.mocked(gl.render)
    draw.mockClear()
    copy.mockClear()
    temporal.updateBefore(frame)
    expect(copy.mock.calls[0]).toEqual([beauty.texture, history])
    expect(copy.mock.invocationCallOrder[0]).toBeLessThan(draw.mock.invocationCallOrder[0])
    view.unmount()
  })

  // Point 1520: a replaced environment texture leaks its PMREM render target, so
  // pipeline rebuilds must keep the one scene texture and free it only on unmount.
  it('keeps the one environment texture across pipeline rebuilds and frees it on unmount', () => {
    useGame.setState({ mode: 'travel' })
    useUi.setState({ detailLevel: 'medium', traaEnabled: true, ssaoEnabled: true })
    const builds = () => (window as unknown as { __postBuilds?: number }).__postBuilds ?? 0
    const view = mountEffects()
    const scene = fiber.state.scene as Scene
    const env = scene.environment!
    const disposed = vi.fn()
    env.addEventListener('dispose', disposed)
    for (const state of [{ traaEnabled: false }, { detailLevel: 'high' as const }, { detailLevel: 'low' as const }, { detailLevel: 'medium' as const }, { traaEnabled: true }]) {
      const before = builds()
      act(() => useUi.setState(state))
      view.processing()
      expect(builds()).toBe(before + 1)
      expect(scene.environment).toBe(env)
      expect(disposed).not.toHaveBeenCalled()
    }
    view.unmount()
    expect(disposed).toHaveBeenCalledTimes(1)
    expect(scene.environment).toBeNull()
  })
})
