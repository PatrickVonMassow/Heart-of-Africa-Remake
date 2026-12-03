import { DataArrayTexture, FloatType } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableStagedTextureUpload } from './stagedTextureUpload'

function setup(width = 16) {
  const height = 2
  const depth = 3
  const data = Float32Array.from({ length: width * height * depth * 4 }, (_, i) => i / 1024)
  const texture = new DataArrayTexture(data, width, height, depth)
  texture.type = FloatType
  texture.needsUpdate = true
  const memory = new ArrayBuffer(data.byteLength)
  const buffer = { getMappedRange: vi.fn(() => memory), unmap: vi.fn(), destroy: vi.fn() }
  const command = {}
  const encoder = { copyBufferToTexture: vi.fn(), finish: vi.fn(() => command) }
  const device = {
    limits: { maxBufferSize: data.byteLength },
    createBuffer: vi.fn(() => buffer),
    createCommandEncoder: vi.fn(() => encoder),
    queue: { submit: vi.fn() },
  }
  const target = { format: 'rgba32float', dimension: '2d', width, height, depthOrArrayLayers: depth }
  const state = { texture: target, version: 0 }
  const original = vi.fn<(texture: DataArrayTexture, options: { image: unknown }) => void>()
  const backend = { isWebGPUBackend: true, device, get: vi.fn(() => state), updateTexture: original }
  return { data, texture, memory, buffer, command, encoder, device, target, state, original, backend }
}

describe('staged WebGPU float array uploads', () => {
  beforeEach(() => vi.stubGlobal('GPUBufferUsage', { COPY_SRC: 4 }))
  afterEach(() => vi.unstubAllGlobals())

  it('queues an exact copy of the full array and advances the backend texture version', () => {
    const { data, texture, memory, buffer, command, encoder, device, target, state, original, backend } = setup()
    enableStagedTextureUpload(backend)
    backend.updateTexture(texture, { image: texture.image })

    expect(original).not.toHaveBeenCalled()
    expect(device.createBuffer).toHaveBeenCalledWith({ size: data.byteLength, usage: 4, mappedAtCreation: true })
    expect(new Float32Array(memory)).toEqual(data)
    expect(encoder.copyBufferToTexture).toHaveBeenCalledExactlyOnceWith(
      { buffer, bytesPerRow: 256, rowsPerImage: 2 },
      { texture: target },
      { width: 16, height: 2, depthOrArrayLayers: 3 },
    )
    expect(device.queue.submit).toHaveBeenCalledExactlyOnceWith([command])
    expect(buffer.unmap.mock.invocationCallOrder[0]).toBeLessThan(device.queue.submit.mock.invocationCallOrder[0])
    expect(buffer.destroy.mock.invocationCallOrder[0]).toBeGreaterThan(device.queue.submit.mock.invocationCallOrder[0])
    expect(state.version).toBe(texture.version)
  })

  it('leaves the WebGL 2 upload method intact even when WebGPU globals exist', () => {
    const { texture, device, original, backend } = setup()
    backend.isWebGPUBackend = false
    enableStagedTextureUpload(backend)

    expect(backend.updateTexture).toBe(original)
    backend.updateTexture(texture, { image: texture.image })
    expect(original).toHaveBeenCalledOnce()
    expect(backend.get).not.toHaveBeenCalled()
    expect(device.createBuffer).not.toHaveBeenCalled()
  })

  it.each(['unaligned', 'partial', 'flipped', 'oversized', 'unsupported', 'format', 'mipmaps', 'render target', 'non-array'] as const)('uses the original upload for %s data', (kind) => {
    const { texture, device, target, original, backend } = setup(kind === 'unaligned' ? 17 : 16)
    if (kind === 'partial') texture.addLayerUpdate(1)
    if (kind === 'flipped') texture.flipY = true
    if (kind === 'format') target.format = 'rgba16float'
    if (kind === 'mipmaps') Object.defineProperty(texture, 'mipmaps', { value: [texture.image] })
    if (kind === 'render target') texture.isRenderTargetTexture = true
    if (kind === 'non-array') Object.defineProperty(texture, 'isDataArrayTexture', { value: false })
    if (kind === 'oversized') device.limits.maxBufferSize = 1
    if (kind === 'unsupported') vi.stubGlobal('GPUBufferUsage', undefined)
    enableStagedTextureUpload(backend)
    const options = { image: texture.image }
    backend.updateTexture(texture, options)
    expect(original).toHaveBeenCalledExactlyOnceWith(texture, options)
    expect(original.mock.contexts[0]).toBe(backend)
    expect(device.createBuffer).not.toHaveBeenCalled()
  })
})
