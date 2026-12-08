import { addAfterEffect } from '@react-three/fiber'
import { balance } from '../config/balance'

type ScreenBox = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>

/** Downward screen-space offset from a label's original projection. */
export function hudLabelOffset(label: ScreenBox, stack: ScreenBox, gap: number, previous = 0): number {
  if (label.right <= label.left || label.bottom <= label.top ||
      stack.right <= stack.left || stack.bottom <= stack.top) return 0
  const top = label.top - previous
  const bottom = label.bottom - previous
  if (label.right <= stack.left || label.left >= stack.right || bottom <= stack.top || top >= stack.bottom) return 0
  return Math.ceil(stack.bottom + Math.max(0, gap) - top)
}

const SHIFT = '--hud-label-shift'

export function keepProjectedLabelsClear(stack: HTMLElement): () => void {
  const root = stack.parentElement
  if (!root) return () => {}
  const placeLabels = (bounds: DOMRect | null) => {
    // Measure the visible card, including its own rise or scale. Collect the
    // reads first so a style write cannot force another layout for each label.
    const changes: { wrapper: HTMLElement; offset: number }[] = []
    for (const wrapper of root.querySelectorAll<HTMLElement>('.projected-label')) {
      const previous = parseFloat(wrapper.style.getPropertyValue(SHIFT)) || 0
      const card = bounds && wrapper.querySelector('.map-label, .region-label, .speech-bubble')
      const offset = card && bounds ? hudLabelOffset(card.getBoundingClientRect(), bounds, balance.hudLabelGapPx, previous) : 0
      if (offset !== previous) changes.push({ wrapper, offset })
    }
    for (const { wrapper, offset } of changes) {
      if (offset) wrapper.style.setProperty(SHIFT, `${offset}px`)
      else wrapper.style.removeProperty(SHIFT)
    }
  }

  // Drei has published this frame's projected positions when the after-effect runs.
  let hadNotices = false
  const unsubscribe = addAfterEffect(() => {
    const hasNotices = stack.childElementCount > 0
    if (hasNotices || hadNotices) placeLabels(hasNotices ? stack.getBoundingClientRect() : null)
    hadNotices = hasNotices
  })
  return () => {
    unsubscribe()
    if (hadNotices) placeLabels(null)
  }
}
