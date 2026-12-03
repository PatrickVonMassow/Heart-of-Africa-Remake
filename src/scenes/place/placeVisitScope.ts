import { createContext, useContext, useEffect, type EffectCallback } from 'react'

export const PlaceVisitScope = createContext({ active: true, visit: 0 })

export function usePlaceVisitScope() {
  return useContext(PlaceVisitScope)
}

/** A side effect owned by an active visit, such as a global input listener. */
export function usePlaceVisitEffect(effect: EffectCallback, dependencies: readonly unknown[]): void {
  const { active, visit } = usePlaceVisitScope()
  useEffect(() => {
    if (active) return effect()
  }, [active, visit, ...dependencies])
}
