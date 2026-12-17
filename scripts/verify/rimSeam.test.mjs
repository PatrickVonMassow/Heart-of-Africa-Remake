import { describe, expect, it } from 'vitest'
import { FROTH_REACH_M, RIM_ZONE_M, WATER_Y, rimColorSteps, rimSeamPoints } from './rimSeam.mjs'

// The bambara-village reading of 31.10.2026: normal along +x, current along +z.
const river = { normal: { x: 1, z: 0 }, downstream: { x: 0, z: 1 }, distance: 41.2, reach: 10 }
const camera = { x: 37.1, z: -28 }

describe('rimSeamPoints', () => {
  it('puts the lines on the camera’s own forward line, not the place centre’s', () => {
    const p = rimSeamPoints(river, camera)
    for (const pt of [p.far, p.top, p.bottom, p.froth]) expect(pt.z).toBeCloseTo(-28)
  })

  it('aims the bottom line at the drawn surface’s far edge, the top past the rim zone', () => {
    const p = rimSeamPoints(river, camera)
    expect(p.bottom.x).toBeCloseTo(51.2)
    expect(p.top.x).toBeCloseTo(51.2 + RIM_ZONE_M)
    expect(p.froth.x).toBeCloseTo(41.2 + FROTH_REACH_M)
    expect(p.bottom.y).toBe(WATER_Y)
  })

  it('gives the far band the near band’s width in metres, so it stops short of the far shore', () => {
    const p = rimSeamPoints(river, camera)
    expect(p.far.x - p.top.x).toBeCloseTo(p.bottom.x - p.froth.x)
    expect(p.far.x).toBeCloseTo(51.2 + RIM_ZONE_M + 7)
  })

  it('keeps the near band between froth and edge, nearer than the far band', () => {
    const p = rimSeamPoints(river, camera)
    expect(p.top.x).toBeLessThan(p.far.x)
    expect(p.froth.x).toBeLessThan(p.bottom.x)
    expect(p.bottom.x).toBeLessThan(p.top.x)
  })

  it('follows an oblique bank frame', () => {
    const s = Math.SQRT1_2
    const r = { normal: { x: s, z: s }, downstream: { x: -s, z: s }, distance: 40, reach: 10 }
    const p = rimSeamPoints(r, { x: 0, z: 10 })
    const out = (pt) => pt.x * s + pt.z * s
    const along = (pt) => -pt.x * s + pt.z * s
    expect(out(p.bottom)).toBeCloseTo(50)
    expect(along(p.bottom)).toBeCloseTo(10 * s)
  })

  it('refuses a river that reports no drawn reach rather than guessing one', () => {
    expect(() => rimSeamPoints({ ...river, reach: undefined }, camera)).toThrow(/reach/)
  })
})

describe('rimColorSteps', () => {
  const margin = 6
  const colors = (y, offset = 0) => [102 - y * 0.8 + offset, 125 - y * 0.4, 117 - y * 0.2]
  const rows = (start, length, color) => Array.from({ length }, (_, i) => color(start + i))
  const capture = ({ far = colors, near = colors, zone = colors } = {}) => ({
    far: rows(-32, 27, far),
    zone: rows(0, 16, zone),
    near: rows(21, 103, near),
  })

  it('passes a continuous gradient even when the average band colors are far apart', () => {
    const reading = rimColorSteps([capture()], margin)
    expect(reading.far[0]).toBeCloseTo(colors(7.5)[0])
    expect(reading.step).toBeCloseTo(0)
    expect(reading.zoneStep).toBeCloseTo(0)
  })

  it('still finds a surface mismatch superimposed on the gradient', () => {
    const reading = rimColorSteps([capture({ far: (y) => colors(y, 22) })], margin)
    expect(reading.step).toBeCloseTo(22)
  })

  it('keeps a broad near-side streak out of the gradient estimate', () => {
    const reading = rimColorSteps([capture({ near: (y) => colors(y, Math.max(0, y - 28) * 1.8) })], margin)
    expect(reading.step).toBeCloseTo(0)
    expect(reading.zoneStep).toBeCloseTo(0)
  })

  it.each([-20, 20])('finds a thin band with offset %s inside the zone', (offset) => {
    const reading = rimColorSteps([capture({ zone: (y) => colors(y, y >= 7 && y <= 8 ? offset : 0) })], margin)
    expect(reading.step).toBeCloseTo(0)
    expect(reading.zoneStep).toBeCloseTo(Math.abs(offset))
  })

  it('averages the moving streaks before estimating the underlying tone', () => {
    const first = capture({ near: (y) => colors(y, y % 2 ? 18 : 0) })
    const second = capture({ near: (y) => colors(y, y % 2 ? 0 : 18) })
    const reading = rimColorSteps([first, second], margin)
    expect(reading.step).toBeCloseTo(9)
  })
})
