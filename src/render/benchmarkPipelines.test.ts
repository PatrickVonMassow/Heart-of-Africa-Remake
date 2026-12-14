import { describe, expect, it, vi } from 'vitest'
import { retainBenchmarkPipelines } from './benchmarkPipelines'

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
  return { renderer: { backend, _pipelines: cache }, cache, draw, pipeline }
}

describe('F8 settlement pipeline retention', () => {
  it('keeps one cache reference per pipeline across cold scene mounts and releases it after F8', () => {
    const { renderer, cache, draw, pipeline } = fakeRenderer()
    const original = cache.getForRender
    const retained = retainBenchmarkPipelines(renderer)!
    for (let entry = 0; entry < 2; entry++) {
      const stop = retained.capture()
      expect(cache.getForRender()).toBe(pipeline)
      expect(cache.getForRender()).toBe(pipeline)
      stop()
      expect(cache.getForRender).toBe(original)
    }

    cache.delete(draw)
    const resources = [pipeline, pipeline.vertexProgram, pipeline.fragmentProgram]
    expect(resources.map(({ usedTimes }) => usedTimes)).toEqual([1, 1, 1])
    retained.release()
    retained.release()
    expect(resources.map(({ usedTimes }) => usedTimes)).toEqual([0, 0, 0])
    expect(cache.delete).toHaveBeenCalledTimes(2)
  })

  it('leaves WebGL and renderers without the cache alone', () => {
    const { renderer } = fakeRenderer()
    expect(retainBenchmarkPipelines({ ...renderer, backend: { isWebGPUBackend: false } })).toBeNull()
    expect(retainBenchmarkPipelines({ backend: renderer.backend })).toBeNull()
  })
})
