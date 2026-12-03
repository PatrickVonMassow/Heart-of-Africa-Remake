import * as THREE from 'three/webgpu'
import type { PathDef } from './layout'

/** Half-extent in world units covered by the path mask. */
export const PATH_MASK_EXTENT = 44

/** Rasterize the paths on the CPU and upload their pixels directly. WebGPU's
 * external-image copy from a canvas blocked the first Cairo draw for seconds. */
export function buildPathMaskTexture(paths: readonly PathDef[]): THREE.DataTexture | null {
  if (paths.length === 0) return null
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const toPx = (v: number) => ((v + PATH_MASK_EXTENT) / (PATH_MASK_EXTENT * 2)) * size
  // Two passes: wide soft verge, narrow trodden core.
  for (const pass of [
    { scale: 2.1, alpha: 0.55, blur: 8 },
    { scale: 1.05, alpha: 1.0, blur: 1 },
  ]) {
    ctx.strokeStyle = `rgba(255,255,255,${pass.alpha})`
    ctx.shadowColor = '#fff'
    ctx.shadowBlur = pass.blur
    for (const p of paths) {
      ctx.lineWidth = ((p.width * pass.scale) / (PATH_MASK_EXTENT * 2)) * size
      ctx.beginPath()
      ctx.moveTo(toPx(p.points[0][0]), toPx(p.points[0][1]))
      for (const [x, z] of p.points.slice(1)) ctx.lineTo(toPx(x), toPx(z))
      ctx.stroke()
    }
  }
  const pixels = ctx.getImageData(0, 0, size, size).data
  const data = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength)
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
