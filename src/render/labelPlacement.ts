import { addAfterEffect } from '@react-three/fiber'
import { declutterLabels, type ScreenLabel } from '../systems/actorLabels'

const LIFT = '--projected-label-lift'
const HIDDEN = 'data-label-occluded'

/** Lay out the boxes after drei has projected them for this frame. */
export function declutterProjectedLabels(root: HTMLElement): () => void {
  const applied = new Map<HTMLElement, number>()
  const reset = (wrapper: HTMLElement) => {
    wrapper.style.removeProperty(LIFT)
    wrapper.removeAttribute(HIDDEN)
    applied.delete(wrapper)
  }
  const stop = addAfterEffect(() => {
    const boxes: ScreenLabel[] = []
    const wrappers: HTMLElement[] = []
    const viewport = root.getBoundingClientRect()
    for (const card of root.querySelectorAll<HTMLElement>('.projected-label .map-label')) {
      const wrapper = card.closest<HTMLElement>('.projected-label')
      if (!wrapper) continue
      const { left, right, top, bottom, width, height } = card.getBoundingClientRect()
      const previous = applied.get(wrapper) ?? 0
      // Undo this pass's last lift when reading the natural position. A card
      // hidden by decluttering still has geometry and can return next frame.
      if (!width || !height || right <= viewport.left || left >= viewport.right ||
          bottom + previous <= viewport.top || top + previous >= viewport.bottom) continue
      const actorDepth = card.dataset.actorLabelDepth
      boxes.push({
        x: (left + right) / 2,
        y: (top + bottom) / 2 + previous,
        width,
        height,
        depth: actorDepth === undefined ? -Number(wrapper.style.zIndex) : Number(actorDepth),
        priority: actorDepth === undefined ? 1 : 0,
      })
      wrappers.push(wrapper)
    }

    const lifts = declutterLabels(boxes, viewport.top)
    for (const wrapper of applied.keys()) {
      if (!wrappers.includes(wrapper)) reset(wrapper)
    }
    for (let i = 0; i < wrappers.length; i++) {
      const wrapper = wrappers[i]
      const lift = lifts[i]
      if (lift === 0) {
        if (applied.has(wrapper)) reset(wrapper)
        continue
      }
      if (!applied.has(wrapper) || applied.get(wrapper) !== (lift ?? 0)) {
        wrapper.style.setProperty(LIFT, `${lift ?? 0}px`)
        applied.set(wrapper, lift ?? 0)
      }
      wrapper.toggleAttribute(HIDDEN, lift === null)
    }
  })
  return () => {
    stop()
    for (const wrapper of applied.keys()) reset(wrapper)
  }
}
