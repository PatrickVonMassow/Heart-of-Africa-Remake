// Horizon maps at runtime (design.md §2.7): the uniforms leave the terrain
// untouched until the maps are both wanted and loaded, the bake's extent
// matches the UV mapping, and the module issues no request at the low level.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { LinearFilter, TextureNode } from 'three/webgpu'
import {
  HORIZON_BOUNDS,
  HORIZON_MAP_SIZE,
  horizonCloseFade,
  horizonPixelsPerTexel,
  horizonShadeNode,
  horizonShadowSoftnessDeg,
  horizonUniformValues,
  setHorizonMapsWanted,
  setHorizonSun,
} from './horizonMaps'
import { balance } from '../config/balance'
import { QUALITY_PRESETS } from '../config/quality'

describe('horizon map uniforms', () => {
  it('apply only when the level wants the maps AND they have arrived', () => {
    const sun = { azimuthDeg: 270, elevationDeg: 12 }
    expect(horizonUniformValues({ wanted: false, loaded: false, ...sun }).enabled).toBe(0)
    expect(horizonUniformValues({ wanted: true, loaded: false, ...sun }).enabled).toBe(0)
    expect(horizonUniformValues({ wanted: false, loaded: true, ...sun }).enabled).toBe(0)
    expect(horizonUniformValues({ wanted: true, loaded: true, ...sun }).enabled).toBe(1)
  })

  it('split the slice weights across both maps and convert the elevation', () => {
    const v = horizonUniformValues({ wanted: true, loaded: true, azimuthDeg: 300, elevationDeg: 9 })
    const sum = v.weightsA.reduce((a, w) => a + w, 0) + v.weightsB[0] + v.weightsB[1]
    expect(sum).toBeCloseTo(1, 12)
    expect(v.weightsB[0] + v.weightsB[1]).toBeCloseTo(1, 12) // 300° lies between slices 4 and 5
    expect(v.sunElevation).toBeCloseTo((9 * Math.PI) / 180, 12)
    expect(v.clamped).toBe(false)
  })

  it('match the extent of the committed bake', () => {
    const meta = JSON.parse(readFileSync(resolve(process.cwd(), 'public/geodata/horizon.json'), 'utf8'))
    expect(meta.lonMin).toBeCloseTo(HORIZON_BOUNDS.lonMin, 9)
    expect(meta.lonMax).toBeCloseTo(HORIZON_BOUNDS.lonMax, 9)
    expect(meta.latMin).toBeCloseTo(HORIZON_BOUNDS.latMin, 9)
    expect(meta.latMax).toBeCloseTo(HORIZON_BOUNDS.latMax, 9)
    expect(meta.width).toBe(HORIZON_MAP_SIZE.width)
    expect(meta.height).toBe(HORIZON_MAP_SIZE.height)
  })
})

// Point 1531: the ~5.6 km texels showed as stair steps at a close zoom.
describe('horizon shadow smoothing', () => {
  const h = balance.horizonMaps

  it('uses linear sampling when both horizon maps are still placeholders', () => {
    const maps = new Set<TextureNode>()
    horizonShadeNode().traverse((node) => {
      if (node instanceof TextureNode) maps.add(node)
    })
    expect(maps.size).toBe(2)
    for (const { value } of maps) {
      expect(value.image).toMatchObject({ width: 1, height: 1 })
      expect(value.minFilter).toBe(LinearFilter)
      expect(value.magFilter).toBe(LinearFilter)
      expect(value.generateMipmaps).toBe(false)
    }
  })

  it('widen the soft edge with the relief exaggeration', () => {
    expect(horizonShadowSoftnessDeg(1.5, 1, 0.2)).toBeCloseTo(1.7, 12)
    expect(horizonShadowSoftnessDeg(1.5, 15, 0.2)).toBeCloseTo(4.5, 12)
    expect(horizonShadowSoftnessDeg(1.5, 15, 0)).toBe(1.5)
    // At the shipped values the edge spans more than the old fixed ±1.5°.
    expect(horizonShadowSoftnessDeg(h.shadowSoftnessDeg, h.reliefScale, h.shadowSoftnessPerRelief)).toBeGreaterThan(3)
  })

  it('keep full weight below the fade start and none past its end, monotonically', () => {
    const { closeFadeStartPx: a, closeFadeEndPx: b } = h
    expect(a).toBeLessThan(b)
    expect(horizonCloseFade(1, a, b)).toBe(1)
    expect(horizonCloseFade(a, a, b)).toBe(1)
    expect(horizonCloseFade((a + b) / 2, a, b)).toBeCloseTo(0.5, 12)
    expect(horizonCloseFade(b, a, b)).toBe(0)
    expect(horizonCloseFade(10 * b, a, b)).toBe(0)
    let last = 1
    for (let px = 0; px <= b + 8; px += 0.5) {
      const w = horizonCloseFade(px, a, b)
      expect(w).toBeLessThanOrEqual(last)
      last = w
    }
  })

  it('measure a foreshortened texel along its longer side, so it still fades', () => {
    const W = 1000
    const H = 1000
    // 80 px across, 20 px deep: per pixel the UV moves 1/80 and 1/20 of a texel.
    const ppt = horizonPixelsPerTexel(1 / 80 / W, 1 / 20 / H, W, H)
    expect(ppt).toBeCloseTo(80, 9)
    expect(horizonPixelsPerTexel(1 / 20 / W, 1 / 80 / H, W, H)).toBeCloseTo(80, 9)
    expect(horizonCloseFade(ppt, h.closeFadeStartPx, h.closeFadeEndPx)).toBe(0)
    // A square texel reads its side either way.
    expect(horizonPixelsPerTexel(1 / 30 / W, 1 / 30 / H, W, H)).toBeCloseTo(30, 9)
  })
})

describe('horizon map requests follow the effective level', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('no request at low; both maps once when the level rises; none on a second rise', () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => {})) // never settles: the frame is not blocked
    vi.stubGlobal('fetch', fetchMock)
    setHorizonSun(270, 12)
    setHorizonMapsWanted(QUALITY_PRESETS.low.horizonMaps)
    expect(fetchMock).not.toHaveBeenCalled()
    setHorizonMapsWanted(QUALITY_PRESETS.medium.horizonMaps)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const urls = fetchMock.mock.calls.map((c) => String((c as unknown[])[0]))
    expect(urls.some((u) => u.endsWith('geodata/horizon-a.png'))).toBe(true)
    expect(urls.some((u) => u.endsWith('geodata/horizon-b.png'))).toBe(true)
    setHorizonMapsWanted(QUALITY_PRESETS.low.horizonMaps)
    setHorizonMapsWanted(QUALITY_PRESETS.high.horizonMaps)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
