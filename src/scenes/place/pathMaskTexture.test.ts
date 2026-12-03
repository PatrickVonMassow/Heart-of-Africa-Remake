import * as THREE from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { buildPathMaskTexture, PATH_MASK_EXTENT } from './pathMaskTexture'

it('rasterizes both passes on the CPU and uploads their pixels with the original sampling', () => {
  const width = 512
  const pixels = new Uint8ClampedArray(width * width * 4)
  pixels.set([139, 139, 139, 255], 4)
  const ctx = {
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    getImageData: vi.fn(() => ({ data: pixels })),
  }
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  try {
    expect(buildPathMaskTexture([])).toBeNull()
    expect(getContext).not.toHaveBeenCalled()

    const texture = buildPathMaskTexture([{ width: 2, points: [[-PATH_MASK_EXTENT, 0], [PATH_MASK_EXTENT, 0]] }])!
    expect(getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true })
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, width, width)
    expect(ctx.moveTo.mock.calls).toEqual([[0, 256], [0, 256]])
    expect(ctx.lineTo.mock.calls).toEqual([[512, 256], [512, 256]])
    expect(ctx.stroke).toHaveBeenCalledTimes(2)
    expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, width, width)
    expect(texture).toBeInstanceOf(THREE.DataTexture)
    expect(texture.image).toMatchObject({ width, height: width })
    expect(texture.image.data?.buffer).toBe(pixels.buffer)
    expect(texture.image.data?.subarray(4, 8)).toEqual(new Uint8Array([139, 139, 139, 255]))
    expect(texture.flipY).toBe(false)
    expect(texture.generateMipmaps).toBe(true)
    expect(texture.magFilter).toBe(THREE.LinearFilter)
    expect(texture.minFilter).toBe(THREE.LinearMipmapLinearFilter)
    expect(texture.version).toBeGreaterThan(0)
    texture.dispose()
  } finally {
    getContext.mockRestore()
  }
})
