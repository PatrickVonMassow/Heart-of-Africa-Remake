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

export function enableWebgpuPipelineReuse(backend: unknown, inSettlement: () => boolean): void {
  const rendererBackend = backend as { isWebGPUBackend?: boolean; device?: PipelineDevice } | undefined
  if (REVISION !== '185' || !rendererBackend?.isWebGPUBackend) return
  const device = rendererBackend.device
  if (!device || armed.has(device)) return
  const { createShaderModule, createBindGroupLayout, createPipelineLayout, createRenderPipelineAsync } = device
  if (!createShaderModule || !createBindGroupLayout || !createPipelineLayout || !createRenderPipelineAsync) return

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
    if (!inSettlement()) return createRenderPipelineAsync.call(this, descriptor)
    const layout = descriptor.layout === 'auto' ? undefined : layouts.get(descriptor.layout)
    const vertex = shaders.get(descriptor.vertex.module)
    const fragment = descriptor.fragment ? shaders.get(descriptor.fragment.module) : null
    if (layout === undefined || vertex === undefined || fragment === undefined) {
      return createRenderPipelineAsync.call(this, descriptor)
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
    const pending = createRenderPipelineAsync.call(this, descriptor)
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
