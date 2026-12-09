import sharp from 'sharp'
import { SETTINGS_VIEWPORT } from './settingsSceneLuma.mjs'

// At Cairo's spawn, the old centre crop mostly covered the deliberately
// smoother trodden lane. The rendered WebGPU and WebGL 2 frames show grain
// across the earth to its left. Sample that foreground, clear of the HUD.
const CAIRO_GROUND_CROP = { left: 80, top: 700, width: 350, height: 150 }

export async function settingsGroundEdgeEnergy(png) {
  const image = sharp(png)
  const { width, height } = await image.metadata()
  if (width !== SETTINGS_VIEWPORT.width || height !== SETTINGS_VIEWPORT.height) {
    throw new Error(`Settings ground crop requires ${SETTINGS_VIEWPORT.width}x${SETTINGS_VIEWPORT.height} pixels; got ${width}x${height}`)
  }
  const { data, info } = await image.extract(CAIRO_GROUND_CROP).greyscale().removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let energy = 0
  for (let y = 1; y < info.height - 1; y++) {
    for (let x = 1; x < info.width - 1; x++) {
      const i = y * info.width + x
      energy += Math.abs(4 * data[i] - data[i - 1] - data[i + 1] - data[i - info.width] - data[i + info.width])
    }
  }
  return energy / ((info.width - 2) * (info.height - 2))
}
