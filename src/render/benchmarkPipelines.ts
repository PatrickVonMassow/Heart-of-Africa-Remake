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

interface NodeBuilderState {
  vertexShader: string | null
  fragmentShader: string | null
}

interface NodeManager {
  _createNodeBuilderState(builder: unknown): NodeBuilderState
}

/** Three assigns WGSL buffer names from a global declaration counter, so a
 * freshly mounted rig generates byte-different shader source for the same
 * layout and code. Rename those identifiers in declaration order. The binding
 * indices, group indices and buffer contents still belong to the fresh draw. */
export function canonicalizeBenchmarkBuffers(shader: string): string {
  const declarations = new Map<string, number>()
  return shader.replace(/\bNodeBuffer_(\d+)(Struct)?\b/g, (_, id: string, suffix: string | undefined) => {
    if (!declarations.has(id)) declarations.set(id, declarations.size)
    return `NodeBuffer_${declarations.get(id)}${suffix ?? ''}`
  })
}

/** Reuse compatible WebGPU pipelines between F8's freshly mounted settlements.
 * Three still chooses the pipeline by its ordinary shader and render-state key. */
export function retainBenchmarkPipelines(renderer: unknown) {
  const { backend, _pipelines: pipelines, _nodes: nodes } = renderer as {
    backend?: { isWebGPUBackend?: boolean }
    _pipelines?: Partial<PipelineCache>
    _nodes?: Partial<NodeManager>
  }
  if (!backend?.isWebGPUBackend || !pipelines ||
    typeof pipelines.getForRender !== 'function' || typeof pipelines.get !== 'function' ||
    typeof pipelines.delete !== 'function' || typeof nodes?._createNodeBuilderState !== 'function') return null

  const cache = pipelines as PipelineCache
  const nodeManager = nodes as NodeManager
  const owners = new Map<RenderPipeline, object>()
  return {
    capture() {
      const createState = nodeManager._createNodeBuilderState
      const stableState: NodeManager['_createNodeBuilderState'] = function (this: NodeManager, builder) {
        const state = createState.call(this, builder)
        if (state.vertexShader !== null) state.vertexShader = canonicalizeBenchmarkBuffers(state.vertexShader)
        if (state.fragmentShader !== null) state.fragmentShader = canonicalizeBenchmarkBuffers(state.fragmentShader)
        return state
      }
      nodeManager._createNodeBuilderState = stableState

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
        if (nodeManager._createNodeBuilderState === stableState) nodeManager._createNodeBuilderState = createState
        if (cache.getForRender === wrapped) cache.getForRender = original
      }
    },
    release() {
      for (const owner of owners.values()) cache.delete(owner)
      owners.clear()
    },
  }
}
