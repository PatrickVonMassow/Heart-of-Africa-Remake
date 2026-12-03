// Three r185 issues one queue.writeTexture call per layer of a DataArrayTexture.
// In a repeat Cairo entry, two hand-morph uploads blocked the main thread
// for 6 s between them. A mapped staging buffer uploads the full array in one
// queued copy (under 8 ms per texture in the same entry probe).
import type { Texture } from 'three/webgpu'

interface FloatArrayImage {
  data: Float32Array
  width: number
  height: number
  depth: number
}

interface TextureOptions {
  image?: FloatArrayImage
}

// Three's public renderer types omit these WebGPU handles.
interface CopyTexture {
  format: string
  dimension: string
  width: number
  height: number
  depthOrArrayLayers: number
}

interface StagingBuffer {
  getMappedRange(): ArrayBuffer
  unmap(): void
  destroy(): void
}

interface CopyDevice {
  limits: { maxBufferSize: number }
  createBuffer(descriptor: { size: number; usage: number; mappedAtCreation: boolean }): StagingBuffer
  createCommandEncoder(): {
    copyBufferToTexture(
      source: { buffer: StagingBuffer; bytesPerRow: number; rowsPerImage: number },
      destination: { texture: CopyTexture },
      size: { width: number; height: number; depthOrArrayLayers: number },
    ): void
    finish(): unknown
  }
  queue: { submit(commands: unknown[]): void }
}

type ArrayTexture = Texture & {
  isDataArrayTexture?: boolean
  layerUpdates?: Set<number>
}

interface TextureState {
  texture?: CopyTexture
  version?: number
}

interface TextureBackend {
  isWebGPUBackend?: boolean
  device?: CopyDevice
  get?(key: Texture): TextureState
  updateTexture?(texture: Texture, options: TextureOptions): void
}

const COPY_ROW_ALIGNMENT = 256
const RGBA_FLOAT_BYTES = 16

function stageFloatArray(device: CopyDevice, target: CopyTexture, image: FloatArrayImage, usage: number): void {
  const { data, width, height, depth } = image
  const buffer = device.createBuffer({ size: data.byteLength, usage, mappedAtCreation: true })
  try {
    new Float32Array(buffer.getMappedRange()).set(data)
    buffer.unmap()
    const encoder = device.createCommandEncoder()
    encoder.copyBufferToTexture(
      { buffer, bytesPerRow: width * RGBA_FLOAT_BYTES, rowsPerImage: height },
      { texture: target },
      { width, height, depthOrArrayLayers: depth },
    )
    // Queue ordering keeps the copy ahead of the draw that uses the texture.
    device.queue.submit([encoder.finish()])
  } finally {
    buffer.destroy()
  }
}

/** Stage full, tightly packed WebGPU float array uploads. Three still owns the
 * destination, partial updates, and resource disposal. */
export function enableStagedTextureUpload(backend: unknown): void {
  const candidate = backend as TextureBackend | undefined
  const copySrc = (globalThis as { GPUBufferUsage?: { COPY_SRC: number } }).GPUBufferUsage?.COPY_SRC
  if (!candidate?.isWebGPUBackend || !candidate.device || !candidate.get || !candidate.updateTexture || copySrc === undefined) return
  const { device, updateTexture } = candidate
  candidate.updateTexture = function (this: TextureBackend, texture: ArrayTexture, options: TextureOptions) {
    const image = options.image
    // Partial updates, flipped rows and unaligned array widths use three's
    // normal per-layer copy, which supports their layout.
    if (texture.isDataArrayTexture && !texture.isRenderTargetTexture &&
      !texture.flipY && !texture.mipmaps.length && !texture.layerUpdates?.size &&
      image?.data instanceof Float32Array && image.depth > 1 && image.width * RGBA_FLOAT_BYTES % COPY_ROW_ALIGNMENT === 0 &&
      image.data.length === image.width * image.height * image.depth * 4 &&
      image.data.byteLength <= device.limits.maxBufferSize) {
      const state = this.get?.(texture)
      const target = state?.texture
      if (state && target?.format === 'rgba32float' && target.dimension === '2d' &&
        target.width === image.width && target.height === image.height && target.depthOrArrayLayers === image.depth) {
        stageFloatArray(device, target, image, copySrc)
        // Match WebGPUTextureUtils.updateTexture's backend cache bookkeeping.
        state.version = texture.version
        return
      }
    }
    updateTexture.call(this, texture, options)
  }
}
