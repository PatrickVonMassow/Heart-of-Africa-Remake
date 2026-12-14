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
  bindings?: ShaderBindGroup[]
}

interface ShaderBindGroup {
  bindings: ShaderBinding[]
}

interface ShaderBinding {
  name: string
  isNodeUniformBuffer?: boolean
  groupNode: { shared: boolean }
  clone(): ShaderBinding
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

/** WebGL resolves uniform block locations by name. Rename fresh per-object
 * bindings along with the GLSL, preserving their order and the actual buffers. */
function canonicalizeGlBuffers(state: NodeBuilderState): void {
  if (!state.vertexShader || !state.fragmentShader || !state.bindings) return
  const declarations = new Map<string, number>()
  state.bindings = state.bindings.map((group) => {
    if (group.bindings[0]?.groupNode.shared) return group
    const bindings = group.bindings.map((binding) => {
      if (!binding.isNodeUniformBuffer) return binding
      const id = /^NodeBuffer_(\d+)$/.exec(binding.name)?.[1]
      if (id === undefined) return binding
      if (!declarations.has(id)) declarations.set(id, declarations.size)
      const renamed = binding.clone()
      renamed.name = `BenchmarkBufferBlock_${declarations.get(id)}`
      return renamed
    })
    return { ...group, bindings }
  })
  const rename = (code: string) => code.replace(/\b(NodeBuffer_|buffer)(\d+)\b/g, (name, prefix: string, id: string) => {
    const index = declarations.get(id)
    if (index === undefined) return name
    return prefix === 'NodeBuffer_' ? `BenchmarkBufferBlock_${index}` : `benchmarkBuffer_${index}`
  })
  state.vertexShader = rename(state.vertexShader)
  state.fragmentShader = rename(state.fragmentShader)
}

/** Reuse compatible pipelines between F8's freshly mounted settlements.
 * Three still chooses the pipeline by its ordinary shader and render-state key. */
export function retainBenchmarkPipelines(renderer: unknown) {
  const { backend, _pipelines: pipelines, _nodes: nodes } = renderer as {
    backend?: { isWebGPUBackend?: boolean; isWebGLBackend?: boolean }
    _pipelines?: Partial<PipelineCache>
    _nodes?: Partial<NodeManager>
  }
  if ((!backend?.isWebGPUBackend && !backend?.isWebGLBackend) || !pipelines ||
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
        if (backend.isWebGPUBackend) {
          if (state.vertexShader !== null) state.vertexShader = canonicalizeBenchmarkBuffers(state.vertexShader)
          if (state.fragmentShader !== null) state.fragmentShader = canonicalizeBenchmarkBuffers(state.fragmentShader)
        } else {
          canonicalizeGlBuffers(state)
        }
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
