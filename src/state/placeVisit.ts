// The settlement visit counter (point 1447): one count per entry into a place
// as the store makes it, so a leave and re-entry of the SAME place in one tick
// counts as a new visit although mode and place id read the same before and
// after. SceneSwitch restarts visit-local state with it; the dev leak watch
// (render/renderLeak.ts) tells a new visit from a settings re-settle by it.

import { useGame } from './store'
import { useUi } from './ui'

let visit = 0
let residencyRun = 0
let previousConfig: string | undefined
const listeners = new Set<() => void>()
useGame.subscribe((s, prev) => {
  if (s.mode !== 'place' || (prev.mode === 'place' && prev.placeId === s.placeId)) return
  visit++
  // Keep the sequence of entries even if React batches a round trip through
  // a different settlement into one render of the original settlement.
  const config = JSON.stringify([s.placeId, s.seed, useUi.getState().detailLevel])
  if (config !== previousConfig) residencyRun++
  previousConfig = config
  for (const l of listeners) l()
})

export function subscribePlaceVisit(l: () => void): () => void {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const currentPlaceVisit = (): number => visit


export const currentPlaceResidencyRun = (): number => residencyRun
