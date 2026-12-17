import sharp from 'sharp'

export const MAX_CANVAS_COLOUR_SHARE = 0.98

function intersection(a, b) {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const width = Math.min(a.x + a.width, b.x + b.width) - x
  const height = Math.min(a.y + a.height, b.y + b.height) - y
  return width > 0 && height > 0 ? { x, y, width, height } : null
}

/** Portion of the PNG occupied by the scene canvas, in fractions of the PNG size. */
export function canvasRegion({ canvas, viewport, scroll }, clip, locatorBox) {
  let capture = clip ? intersection(viewport, clip) : viewport
  if (locatorBox) {
    // Playwright encloses locator screenshots in whole document pixels.
    const { x, y, width, height } = locatorBox
    const left = Math.floor(x + scroll.x)
    const top = Math.floor(y + scroll.y)
    capture = {
      x: left - scroll.x,
      y: top - scroll.y,
      width: Math.ceil(x + scroll.x + width) - left,
      height: Math.ceil(y + scroll.y + height) - top,
    }
  }
  const visible = capture && intersection(capture, canvas)
  if (!visible) return null
  return {
    x: (visible.x - capture.x) / capture.width,
    y: (visible.y - capture.y) / capture.height,
    width: visible.width / capture.width,
    height: visible.height / capture.height,
  }
}

/** Read the dominant exact RGB colour from the same PNG that would be written. */
export async function judgeCanvasPixels(png, region, maxShare = MAX_CANVAS_COLOUR_SHARE) {
  const image = sharp(png)
  const { width, height } = await image.metadata()
  const left = Math.min(width - 1, Math.floor(region.x * width))
  const top = Math.min(height - 1, Math.floor(region.y * height))
  const right = Math.min(width, Math.ceil((region.x + region.width) * width))
  const bottom = Math.min(height, Math.ceil((region.y + region.height) * height))
  const { data, info } = await image
    .extract({ left, top, width: right - left, height: bottom - top })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const counts = new Map()
  let dominant = 0
  let most = 0
  for (let i = 0; i < data.length; i += info.channels) {
    const rgb = data.readUIntBE(i, 3)
    const count = (counts.get(rgb) ?? 0) + 1
    counts.set(rgb, count)
    if (count > most) {
      most = count
      dominant = rgb
    }
  }
  const share = most / (info.width * info.height)
  return { ok: share <= maxShare, colour: `#${dominant.toString(16).padStart(6, '0')}`, share }
}
