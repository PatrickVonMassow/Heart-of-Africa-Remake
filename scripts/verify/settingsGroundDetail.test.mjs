import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { settingsGroundEdgeEnergy } from './settingsGroundDetail.mjs'

async function cairoFrame(texturedEarth) {
  const width = 1440
  const height = 900
  const pixels = Buffer.alloc(width * height, 50)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const isEarth = x >= 80 && x < 430 && y >= 700 && y < 850
      if (isEarth === texturedEarth) pixels[y * width + x] = (x + y) % 2 ? 40 : 60
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer()
}

describe('settings ground edge energy', () => {
  it('ignores edges across the rest of the frame when the sampled earth is flat', async () => {
    expect(await settingsGroundEdgeEnergy(await cairoFrame(false))).toBe(0)
  })

  it('measures the four-neighbour Laplacian of the earth, excluding the crop border', async () => {
    expect(await settingsGroundEdgeEnergy(await cairoFrame(true))).toBe(80)
  })

  it('refuses a frame from another viewport before extracting Cairo pixels', async () => {
    const png = await sharp({ create: { width: 1280, height: 900, channels: 3, background: 'black' } }).png().toBuffer()
    await expect(settingsGroundEdgeEnergy(png)).rejects.toThrow('requires 1440x900 pixels; got 1280x900')
  })
})
