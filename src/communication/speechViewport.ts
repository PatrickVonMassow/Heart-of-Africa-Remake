type ScreenBox = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>

/** Fit the card around a fixed tail tip. Offsets and tail points use the SVG's
 * own units, so distance scaling and the receded appearance apply to both. */
export function fitSpeechCard(
  body: ScreenBox,
  tail: ScreenBox,
  viewport: ScreenBox,
  tailWidth: number,
  tailHeight: number,
) {
  const scale = (tail.right - tail.left) / tailWidth
  const x = (tail.left + tail.right) / 2
  const y = tail.bottom
  if (!(scale > 0) || x < viewport.left || x > viewport.right || y < viewport.top || y > viewport.bottom) {
    return { x: 0, y: 0, baseX: 0, baseY: 0 }
  }

  const gap = 1
  const shift = Math.max(viewport.left + gap - body.left, Math.min(0, viewport.right - gap - body.right))
  const halfTail = (tail.right - tail.left) / 2
  const base = Math.max(body.left + shift + halfTail, Math.min(x, body.right + shift - halfTail))
  const flip = body.top < viewport.top + gap && y + (body.bottom - body.top) + tailHeight * scale <= viewport.bottom - gap
  return {
    x: shift / scale,
    y: flip ? (y + tailHeight * scale - body.top) / scale : 0,
    baseX: (base - x) / scale,
    baseY: flip ? 2 * tailHeight : 0,
  }
}
