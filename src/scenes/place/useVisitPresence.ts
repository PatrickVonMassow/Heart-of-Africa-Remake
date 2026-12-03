// The share of a people at home on the visit's day (point 142): the adult
// walkers and the playing children thin in a transhumant people's away season.
// Read from the visit scope's day, because a resident settlement scene
// (point 1621) outlives its visits: a per-mount reading would keep the first
// visit's season for every later entry.

import { useMemo } from 'react'
import { START_YEAR } from '../../config/balance'
import { useGame } from '../../state/store'
import { presenceAt } from '../../systems/seasonalLife'
import { placeById } from '../../world/geo'
import { usePlaceVisitScope } from './placeVisitScope'

export function useVisitPresence(placeId: string): number {
  const { day } = usePlaceVisitScope()
  return useMemo(() => {
    const place = placeById(placeId)
    if (!place?.peopleId) return 1
    return presenceAt(place.peopleId, day ?? useGame.getState().day, START_YEAR)
  }, [placeId, day])
}
