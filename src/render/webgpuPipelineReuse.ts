// Three r185 releases render pipelines with their last render object, so a
// settlement remount requests the same GPU pipelines again. Keep a bounded
// cache of compiled GPU handles on this device. Three still owns its render
// objects, bindings, textures and pipeline reference counts.
import { REVISION } from 'three/webgpu'

type NativeHandle = object
type LayoutDescriptor = { bindGroupLayouts: Array<NativeHandle | null> }
type ShaderDescriptor = { code: string }
type Stage = { module: NativeHandle }
type RenderDescriptor = {
  label?: string
  layout: NativeHandle | 'auto'
  vertex: Stage
  fragment?: Stage | null
}

interface PipelineDevice {
  createShaderModule(descriptor: ShaderDescriptor): NativeHandle
  createBindGroupLayout(descriptor: { entries: unknown[] }): NativeHandle
  createPipelineLayout(descriptor: LayoutDescriptor): NativeHandle
  createRenderPipelineAsync(descriptor: RenderDescriptor): Promise<NativeHandle>
}

// A budget for the GPU pipeline handles and the WGSL strings in their keys.
const MAX_PIPELINES = 128
const armed = new WeakSet<PipelineDevice>()

/** r185 resets its reusable descriptor as soon as the device call returns.
 * Snapshot the dictionary and retain the actual WebGPU handles. */
function snapshotDescriptor(descriptor: RenderDescriptor): RenderDescriptor {
  const { layout, vertex: { module, ...vertex }, fragment, ...state } = descriptor
  const copy = structuredClone({ ...state, vertex })
  const snapshot = { ...copy, layout, vertex: { ...copy.vertex, module } }
  if (!fragment) return { ...snapshot, fragment }
  const { module: fragmentModule, ...fragmentState } = fragment
  return { ...snapshot, fragment: { ...structuredClone(fragmentState), module: fragmentModule } }
}

/** Keep the compatibility driver's asynchronous pipeline requests from
 * arriving as one burst. Yield to the browser between native requests. */
function paceCompilation(device: PipelineDevice, compile: PipelineDevice['createRenderPipelineAsync']) {
  let tail = Promise.resolve()
  return (descriptor: RenderDescriptor): Promise<NativeHandle> => {
    const snapshot = snapshotDescriptor(descriptor)
    const pending = tail
      .then(() => new Promise<void>((resume) => setTimeout(resume, 0)))
      .then(() => compile.call(device, snapshot))
    tail = pending.then(() => {}, () => {})
    return pending
  }
}

export function enableWebgpuPipelineReuse(backend: unknown, inSettlement: () => boolean): void {
  const rendererBackend = backend as {
    isWebGPUBackend?: boolean
    compatibilityMode?: boolean
    device?: PipelineDevice
  } | undefined
  if (REVISION !== '185' || !rendererBackend?.isWebGPUBackend) return
  const device = rendererBackend.device
  if (!device || armed.has(device)) return
  const { createShaderModule, createBindGroupLayout, createPipelineLayout, createRenderPipelineAsync } = device
  if (!createShaderModule || !createBindGroupLayout || !createPipelineLayout || !createRenderPipelineAsync) return
  const compile = rendererBackend.compatibilityMode
    ? paceCompilation(device, createRenderPipelineAsync)
    : createRenderPipelineAsync.bind(device)

  // r185 passes plain descriptor data apart from these native handles.
  // Remember shader source and explicit layout definitions by handle. WebGPU
  // bind groups made from equivalent explicit layouts can share a pipeline.
  const shaders = new WeakMap<NativeHandle, string>()
  const groups = new WeakMap<NativeHandle, string>()
  const layouts = new WeakMap<NativeHandle, string>()
  const cache = new Map<string, Promise<NativeHandle>>()

  device.createShaderModule = function (descriptor) {
    const shader = createShaderModule.call(this, descriptor)
    shaders.set(shader, descriptor.code)
    return shader
  }
  device.createBindGroupLayout = function (descriptor) {
    const layout = createBindGroupLayout.call(this, descriptor)
    groups.set(layout, JSON.stringify(descriptor.entries))
    return layout
  }
  device.createPipelineLayout = function (descriptor) {
    const layout = createPipelineLayout.call(this, descriptor)
    const keys = descriptor.bindGroupLayouts.map((group) => group === null ? null : groups.get(group))
    if (keys.every((key) => key !== undefined)) layouts.set(layout, JSON.stringify(keys))
    return layout
  }
  device.createRenderPipelineAsync = function (descriptor) {
    if (!inSettlement()) return compile(descriptor)
    const layout = descriptor.layout === 'auto' ? undefined : layouts.get(descriptor.layout)
    const vertex = shaders.get(descriptor.vertex.module)
    const fragment = descriptor.fragment ? shaders.get(descriptor.fragment.module) : null
    if (layout === undefined || vertex === undefined || fragment === undefined) {
      return compile(descriptor)
    }
    const key = JSON.stringify({
      ...descriptor,
      label: undefined,
      layout,
      vertex: { ...descriptor.vertex, module: vertex },
      fragment: descriptor.fragment && { ...descriptor.fragment, module: fragment },
    })
    const existing = cache.get(key)
    if (existing) {
      cache.delete(key)
      cache.set(key, existing)
      return existing
    }
    const pending = compile(descriptor)
    cache.set(key, pending)
    if (cache.size > MAX_PIPELINES) {
      const oldest = cache.keys().next()
      if (!oldest.done) cache.delete(oldest.value)
    }
    // A failed compile is retryable. An older evicted request may fail after
    // a new request has already populated the same key.
    void pending.catch(() => {
      if (cache.get(key) === pending) cache.delete(key)
    })
    return pending
  }
  armed.add(device)
}
