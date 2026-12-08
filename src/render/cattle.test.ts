import { describe, expect, it } from 'vitest'
import { buildCattleParts } from './cattle'

describe('Sanga cattle geometry', () => {
  const { body } = buildCattleParts(1)
  const positions = body.getAttribute('position')
  const vertices = Array.from({ length: positions.count }, (_, i) => ({
    x: positions.getX(i),
    y: positions.getY(i),
    z: positions.getZ(i),
  }))
  body.dispose()

  it('flares both horns sideways and turns their tips back in', () => {
    for (const side of [-1, 1]) {
      const horn = vertices.filter(({ x, y, z }) => side * x > 0 && y > 1.2 && z > 0.9)
      const widest = Math.max(...horn.map(({ x }) => side * x))
      const highest = horn.reduce((a, b) => a.y > b.y ? a : b)
      expect(widest).toBeGreaterThan(0.35)
      expect(side * highest.x).toBeLessThan(widest - 0.035)
      expect(highest.y).toBeLessThan(1.5)
    }
  })

  it('has a broad muzzle and a raised shoulder ahead of the back', () => {
    const muzzle = vertices.filter(({ z, y }) => z > 1.11 && y < 0.94)
    expect(Math.max(...muzzle.map(({ x }) => Math.abs(x)))).toBeGreaterThan(0.08)

    const crest = (from: number, to: number) => Math.max(
      ...vertices.filter(({ z }) => z > from && z < to).map(({ y }) => y),
    )
    expect(crest(0.35, 0.65)).toBeGreaterThan(crest(-0.65, 0) + 0.12)
  })
})
