interface ReferenceCounted {
  usedTimes: number
}

interface RenderPipeline extends ReferenceCounted {
  vertexProgram: ReferenceCounted
  fragmentProgram: ReferenceCounted
}

// The Three r185 cache owns a reference to the pipeline and both shader
// stages for each render object. A temporary owner can release those same
// references through Pipelines.delete without retaining a mesh or material.
interface PipelineCache {
  getForRender(object: object, promises?: unknown): RenderPipeline
  get(object: object): { pipeline?: RenderPipeline }
  delete(object: object): unknown
}

/** Reuse compatible WebGPU pipelines between F8's freshly mounted settlements.
 * Three still chooses the pipeline by its ordinary shader and render-state key. */
export function retainBenchmarkPipelines(renderer: unknown) {
  const { backend, _pipelines: pipelines } = renderer as {
    backend?: { isWebGPUBackend?: boolean }
    _pipelines?: Partial<PipelineCache>
  }
  if (!backend?.isWebGPUBackend || !pipelines ||
    typeof pipelines.getForRender !== 'function' || typeof pipelines.get !== 'function' ||
    typeof pipelines.delete !== 'function') return null

  const cache = pipelines as PipelineCache
  const owners = new Map<RenderPipeline, object>()
  return {
    capture() {
      const original = cache.getForRender
      const wrapped: PipelineCache['getForRender'] = function (this: PipelineCache, ...args) {
        const pipeline = original.apply(this, args)
        if (pipeline && !owners.has(pipeline)) {
          const owner = {}
          cache.get(owner).pipeline = pipeline
          pipeline.usedTimes++
          pipeline.vertexProgram.usedTimes++
          pipeline.fragmentProgram.usedTimes++
          owners.set(pipeline, owner)
        }
        return pipeline
      }
      cache.getForRender = wrapped
      return () => {
        if (cache.getForRender === wrapped) cache.getForRender = original
      }
    },
    release() {
      for (const owner of owners.values()) cache.delete(owner)
      owners.clear()
    },
  }
}
