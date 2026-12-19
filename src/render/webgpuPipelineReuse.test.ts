import { describe, expect, it, vi } from 'vitest'
import { enableWebgpuPipelineReuse } from './webgpuPipelineReuse'

function setup(isWebGPUBackend = true, compatibilityMode = false) {
  interface Descriptor {
    label?: string
    layout: object | 'auto'
    vertex: { module: object }
    fragment: { module: object; targets: Array<{ format: string }> }
    multisample: { count: number }
  }
  const compile = vi.fn(async (_descriptor: Descriptor) => ({}))
  const device = {
    createShaderModule: (_descriptor: { code: string }) => ({}),
    createBindGroupLayout: (_descriptor: { entries: unknown[] }) => ({}),
    createPipelineLayout: (_descriptor: { bindGroupLayouts: object[] }) => ({}),
    createRenderPipelineAsync: compile,
  }
  const backend = { isWebGPUBackend, compatibilityMode, device }
  let inSettlement = true
  enableWebgpuPipelineReuse(backend, () => inSettlement)
  function pipeline(shader = 'vertex', binding = 0): Descriptor {
    const group = device.createBindGroupLayout({ entries: [{ binding, visibility: 1, buffer: { type: 'uniform' } }] })
    return {
      layout: device.createPipelineLayout({ bindGroupLayouts: [group] }),
      vertex: { module: device.createShaderModule({ code: shader }) },
      fragment: { module: device.createShaderModule({ code: 'fragment' }), targets: [{ format: 'rgba8unorm' }] },
      multisample: { count: 1 },
    }
  }
  return { backend, device, pipeline, compile, leave: () => { inSettlement = false } }
}

describe('WebGPU render pipeline reuse', () => {
  it('shares an in-flight or resolved pipeline across re-created modules and explicit layouts', async () => {
    const { backend, device, pipeline, compile } = setup()
    const wrapped = device.createRenderPipelineAsync
    enableWebgpuPipelineReuse(backend, () => true)
    expect(device.createRenderPipelineAsync).toBe(wrapped)
    const first = device.createRenderPipelineAsync({ ...pipeline(), label: 'first visit' })
    expect(device.createRenderPipelineAsync({ ...pipeline(), label: 'second visit' })).toBe(first)
    await first
    expect(device.createRenderPipelineAsync(pipeline())).toBe(first)
    expect(compile).toHaveBeenCalledOnce()
  })

  it('separates shader code, bind group layouts, attachments and multisampling', () => {
    const { device, pipeline, compile } = setup()
    device.createRenderPipelineAsync(pipeline())
    device.createRenderPipelineAsync(pipeline('another vertex shader'))
    device.createRenderPipelineAsync(pipeline('vertex', 1))
    device.createRenderPipelineAsync({ ...pipeline(), multisample: { count: 4 } })
    const otherTarget = pipeline()
    otherTarget.fragment.targets[0].format = 'rgba16float'
    device.createRenderPipelineAsync(otherTarget)
    expect(compile).toHaveBeenCalledTimes(5)
  })

  it('passes automatic or unknown layouts through and leaves WebGL 2 untouched', () => {
    const { device, pipeline, compile } = setup()
    for (const layout of ['auto', {}] as const) {
      const descriptor = { ...pipeline(), layout }
      device.createRenderPipelineAsync(descriptor)
      device.createRenderPipelineAsync(descriptor)
    }
    expect(compile).toHaveBeenCalledTimes(4)
    const fallback = setup(false)
    expect(fallback.device.createRenderPipelineAsync).toBe(fallback.compile)
  })

  it('leaves travel requests on the original compilation path', () => {
    const { device, pipeline, compile, leave } = setup()
    device.createRenderPipelineAsync(pipeline())
    leave()
    device.createRenderPipelineAsync(pipeline())
    expect(compile).toHaveBeenCalledTimes(2)
  })

  it('paces native requests on compatibility WebGPU and snapshots reused descriptors', async () => {
    vi.useFakeTimers()
    try {
      const { device, pipeline, compile, leave } = setup(true, true)
      let finishFirst!: (result: object) => void
      compile.mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve }))
      const descriptor = pipeline()
      const expected = pipeline()
      expected.layout = descriptor.layout
      expected.vertex.module = descriptor.vertex.module
      expected.fragment.module = descriptor.fragment.module
      const first = device.createRenderPipelineAsync(descriptor)
      expect(device.createRenderPipelineAsync(pipeline())).toBe(first)
      leave()
      const second = device.createRenderPipelineAsync({ ...pipeline(), layout: 'auto' })
      descriptor.multisample.count = 4
      descriptor.fragment.targets[0].format = 'rgba16float'

      expect(compile).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(100)
      expect(compile).toHaveBeenCalledExactlyOnceWith(expected)
      const [snapshot] = compile.mock.calls[0]
      expect(snapshot.layout).toBe(expected.layout)
      expect(snapshot.vertex.module).toBe(expected.vertex.module)
      expect(snapshot.fragment.module).toBe(expected.fragment.module)
      const handle = {}
      finishFirst(handle)
      await expect(first).resolves.toBe(handle)
      await vi.runAllTimersAsync()
      await expect(second).resolves.toEqual({})
      expect(compile).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('continues the compatibility queue after a native compile rejects', async () => {
    vi.useFakeTimers()
    try {
      const { device, pipeline, compile } = setup(true, true)
      compile.mockRejectedValueOnce(new Error('compile failed'))
      const failed = expect(device.createRenderPipelineAsync(pipeline('invalid'))).rejects.toThrow('compile failed')
      const next = device.createRenderPipelineAsync(pipeline())
      await vi.runAllTimersAsync()
      await failed
      await expect(next).resolves.toEqual({})
    } finally {
      vi.useRealTimers()
    }
  })

  it('evicts the oldest unused key at capacity and retries failed requests', async () => {
    const { device, pipeline, compile } = setup()
    const first = device.createRenderPipelineAsync(pipeline('first'))
    const recent = device.createRenderPipelineAsync(pipeline('recent'))
    for (let i = 0; i < 127; i++) device.createRenderPipelineAsync(pipeline(String(i)))
    expect(device.createRenderPipelineAsync(pipeline('recent'))).toBe(recent)
    expect(device.createRenderPipelineAsync(pipeline('first'))).not.toBe(first)
    compile.mockRejectedValueOnce(new Error('compile failed'))
    await expect(device.createRenderPipelineAsync(pipeline('retry'))).rejects.toThrow('compile failed')
    await expect(device.createRenderPipelineAsync(pipeline('retry'))).resolves.toEqual({})
  })
})
