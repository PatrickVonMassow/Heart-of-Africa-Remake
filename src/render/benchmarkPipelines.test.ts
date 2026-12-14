import { describe, expect, it, vi } from 'vitest'
import { canonicalizeBenchmarkBuffers, retainBenchmarkPipelines } from './benchmarkPipelines'

const shader = (first: number, second: number) => `
struct NodeBuffer_${first}Struct { value: array<vec4<f32>, 6> }
@binding(7) @group(1) var<uniform> NodeBuffer_${first}: NodeBuffer_${first}Struct;
struct NodeBuffer_${second}Struct { value: array<vec4<f32>, 6> }
@binding(9) @group(1) var<uniform> NodeBuffer_${second}: NodeBuffer_${second}Struct;
fn read() -> vec4<f32> { return NodeBuffer_${first}.value[0] - NodeBuffer_${second}.value[2]; }
`

function fakeRenderer() {
  const pipeline = { usedTimes: 1, vertexProgram: { usedTimes: 1 }, fragmentProgram: { usedTimes: 1 } }
  const draws = new Map<object, { pipeline?: typeof pipeline }>()
  const draw = {}
  const cache = {
    getForRender: vi.fn(() => pipeline),
    get(object: object) {
      if (!draws.has(object)) draws.set(object, {})
      return draws.get(object)!
    },
    delete: vi.fn((object: object) => {
      const current = draws.get(object)?.pipeline
      if (current) {
        current.usedTimes--
        current.vertexProgram.usedTimes--
        current.fragmentProgram.usedTimes--
      }
      draws.delete(object)
    }),
  }
  cache.get(draw).pipeline = pipeline
  const backend = { isWebGPUBackend: true }
  const nodes = { _createNodeBuilderState: vi.fn(() => ({ vertexShader: shader(81, 24), fragmentShader: null })) }
  return { renderer: { backend, _pipelines: cache, _nodes: nodes }, cache, draw, nodes, pipeline }
}

describe('F8 settlement pipeline retention', () => {
  it('gives equivalent WGSL buffer declarations the same names without changing their binding layout or use', () => {
    expect(canonicalizeBenchmarkBuffers(shader(610655, 610736))).toBe(shader(0, 1))
    expect(canonicalizeBenchmarkBuffers(shader(789628, 789709))).toBe(shader(0, 1))
    expect(canonicalizeBenchmarkBuffers(shader(789628, 789709).replace('@binding(9)', '@binding(8)')))
      .toBe(shader(0, 1).replace('@binding(9)', '@binding(8)'))
  })

  it('keeps one cache reference per pipeline across cold scene mounts and releases it after F8', () => {
    const { renderer, cache, draw, nodes, pipeline } = fakeRenderer()
    const original = cache.getForRender
    const createState = nodes._createNodeBuilderState
    const retained = retainBenchmarkPipelines(renderer)!
    for (let entry = 0; entry < 2; entry++) {
      const stop = retained.capture()
      expect(cache.getForRender()).toBe(pipeline)
      expect(cache.getForRender()).toBe(pipeline)
      expect(nodes._createNodeBuilderState()).toEqual({ vertexShader: shader(0, 1), fragmentShader: null })
      stop()
      expect(cache.getForRender).toBe(original)
      expect(nodes._createNodeBuilderState).toBe(createState)
    }

    cache.delete(draw)
    const resources = [pipeline, pipeline.vertexProgram, pipeline.fragmentProgram]
    expect(resources.map(({ usedTimes }) => usedTimes)).toEqual([1, 1, 1])
    retained.release()
    retained.release()
    expect(resources.map(({ usedTimes }) => usedTimes)).toEqual([0, 0, 0])
    expect(cache.delete).toHaveBeenCalledTimes(2)
  })

  it('matches GLSL block names to local bindings and keeps shared bindings and buffer contents', () => {
    const { renderer } = fakeRenderer()
    const buffer = new Float32Array([1, 2, 3])
    const binding = {
      name: 'NodeBuffer_67',
      isNodeUniformBuffer: true,
      groupNode: { shared: false },
      buffer,
      clone() { return { ...this } },
    }
    const shared = { ...binding, name: 'NodeBuffer_51', groupNode: { shared: true } }
    const sharedGroup = { bindings: [shared] }
    const vertexShader = 'uniform NodeBuffer_67 { vec4 buffer67[2]; };\nvec4 read() { return buffer67[0]; }'
    const fragmentShader = 'uniform NodeBuffer_51 { vec4 buffer51[2]; };'
    const nodes = {
      _createNodeBuilderState: () => ({ vertexShader, fragmentShader, bindings: [sharedGroup, { bindings: [binding] }] }),
    }
    const retained = retainBenchmarkPipelines({ ...renderer, backend: { isWebGLBackend: true }, _nodes: nodes })!
    const stop = retained.capture()
    const state = nodes._createNodeBuilderState()
    stop()
    retained.release()

    expect(state.vertexShader).toBe('uniform BenchmarkBufferBlock_0 { vec4 benchmarkBuffer_0[2]; };\nvec4 read() { return benchmarkBuffer_0[0]; }')
    expect(state.fragmentShader).toBe(fragmentShader)
    expect(state.bindings[0]).toBe(sharedGroup)
    expect(state.bindings[1].bindings[0].name).toBe('BenchmarkBufferBlock_0')
    expect(state.bindings[1].bindings[0].buffer).toBe(buffer)
    expect(binding.name).toBe('NodeBuffer_67')
  })

  it('leaves renderers without the cache alone', () => {
    const { renderer } = fakeRenderer()
    expect(retainBenchmarkPipelines({ ...renderer, backend: { isWebGPUBackend: false } })).toBeNull()
    expect(retainBenchmarkPipelines({ backend: renderer.backend })).toBeNull()
  })
})
