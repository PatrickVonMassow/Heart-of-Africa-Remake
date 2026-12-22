import { expect, it } from 'vitest'
import { fitSpeechCard } from './speechViewport'

const viewport = { left: 0, right: 800, top: 0, bottom: 600 }
const fit = (left: number, top: number, scale = 1) => {
  const width = 100 * scale
  const height = 40 * scale
  const x = left + width / 2
  const bottom = top + height
  const body = { left, right: left + width, top, bottom }
  const tail = { left: x - 9 * scale, right: x + 9 * scale, top: bottom, bottom: bottom + 11 * scale }
  return fitSpeechCard(body, tail, viewport, 18, 11)
}

it('shifts a clipped card in either direction and bends the tail base onto the card', () => {
  expect(fit(-45, 50)).toEqual({ x: 46, y: 0, baseX: 5, baseY: 0 })
  expect(fit(745, 50)).toEqual({ x: -46, y: 0, baseX: -5, baseY: 0 })
  expect(fit(-22, 50, 0.5)).toEqual({ x: 46, y: 0, baseX: 5, baseY: 0 })
})

it('flips a clipping card below the tip where there is room', () => {
  expect(fit(100, -25)).toEqual({ x: 0, y: 62, baseX: 0, baseY: 22 })
})

it('keeps clear cards and cards anchored outside the viewport at their projection', () => {
  expect(fit(100, 50)).toEqual({ x: 0, y: 0, baseX: 0, baseY: 0 })
  expect(fit(-55, 50)).toEqual({ x: 0, y: 0, baseX: 0, baseY: 0 })
})
