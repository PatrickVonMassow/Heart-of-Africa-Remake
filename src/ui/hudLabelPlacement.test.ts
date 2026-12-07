import { flushGlobalEffects } from '@react-three/fiber'
import { expect, it, vi } from 'vitest'
import { balance } from '../config/balance'
import { hudLabelOffset, keepProjectedLabelsClear } from './hudLabelPlacement'

const stackBox = { left: 100, right: 300, top: 56, bottom: 144 }
const labelBox = { left: 180, right: 220, top: 135.5, bottom: 155.5 }

it('pushes an intersecting label down past the stack by the configured gap', () => {
  expect(hudLabelOffset(labelBox, stackBox, 6)).toBe(15)
  expect(hudLabelOffset({ ...labelBox, top: 45, bottom: 65 }, stackBox, 6)).toBe(105)
})

it('keeps clear, edge-touching and hidden labels on their projection', () => {
  expect(hudLabelOffset({ ...labelBox, left: 300, right: 350 }, stackBox, 6)).toBe(0)
  expect(hudLabelOffset({ ...labelBox, top: 144 }, stackBox, 6)).toBe(0)
  expect(hudLabelOffset({ ...labelBox, top: 40, bottom: 56 }, stackBox, 6)).toBe(0)
  expect(hudLabelOffset({ ...labelBox, bottom: labelBox.top }, stackBox, 6)).toBe(0)
  expect(hudLabelOffset(labelBox, { ...stackBox, bottom: stackBox.top }, 6)).toBe(0)
})

it('measures after projection and follows camera motion, new row heights and dismissal', () => {
  const root = document.createElement('div')
  root.innerHTML = `
    <div class="hud-notice-stack"><div>Toast</div></div>
    <div class="projected-label"><div class="map-label">Chief</div></div>
  `
  const stack = root.querySelector<HTMLElement>('.hud-notice-stack')!
  const wrapper = root.querySelector<HTMLElement>('.projected-label')!
  const card = root.querySelector('.map-label')!
  const shift = () => parseFloat(wrapper.style.getPropertyValue('--hud-label-shift')) || 0
  let stackHeight = stackBox.bottom - stackBox.top
  let projectionTop = labelBox.top
  vi.spyOn(stack, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 56, 200, stackHeight))
  vi.spyOn(card, 'getBoundingClientRect').mockImplementation(() => new DOMRect(180, projectionTop + shift(), 40, 20))
  const stop = keepProjectedLabelsClear(stack)
  const frame = () => flushGlobalEffects('after', 0)
  try {
    frame()
    const first = Math.ceil(stackBox.bottom + balance.hudLabelGapPx - projectionTop)
    expect(shift()).toBe(first)
    frame()
    expect(shift()).toBe(first)

    stackHeight += 40
    frame()
    expect(shift()).toBe(first + 40)

    projectionTop += 100
    frame()
    expect(shift()).toBe(0)

    projectionTop = labelBox.top
    frame()
    expect(shift()).toBe(first + 40)
    stack.replaceChildren()
    frame()
    expect(shift()).toBe(0)
  } finally {
    stop()
  }
})
