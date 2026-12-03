import { createContext, useContext, useEffect, useMemo, type EffectCallback, type RefObject } from 'react'
import type { Group } from 'three/webgpu'

export const PlaceVisitScope = createContext<{ active: boolean; visit: number; day?: number }>({ active: true, visit: 0 })

export function usePlaceVisitScope() {
  return useContext(PlaceVisitScope)
}

/** A side effect owned by an active visit, such as a global input listener. */
export function usePlaceVisitEffect(effect: EffectCallback, dependencies: readonly unknown[]): void {
  const { active, visit } = usePlaceVisitScope()
  useEffect(() => {
    if (active) return effect()
    // The caller supplies the dependencies for its effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, visit, ...dependencies])
}


/** Initialize visit-local simulation without changing the lifetime of its meshes. */
export function usePlaceVisitMemo<T>(initialize: () => T, dependencies: readonly unknown[]): T {
  const { visit } = usePlaceVisitScope()
  // The caller supplies the dependencies for its initializer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(initialize, [visit, ...dependencies])
}

export const PlaceRenderGroup = createContext<RefObject<Group | null> | null>(null)

export function usePlaceRenderGroup() {
  return useContext(PlaceRenderGroup)
}
