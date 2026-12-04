// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { START_YEAR } from '../../config/balance'
import { presenceAt } from '../../systems/seasonalLife'
import { PlaceVisitScope } from './placeVisitScope'
import { useVisitPresence } from './useVisitPresence'

const on = (month: number, dayOfMonth: number): number =>
  (Date.UTC(START_YEAR, month - 1, dayOfMonth) - Date.UTC(START_YEAR, 0, 1)) / 86400000

describe('useVisitPresence (points 142 and 1621)', () => {
  it('reads the new visit day while the resident settlement stays mounted', () => {
    let scope = { active: true, visit: 1, day: on(7, 15) }
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PlaceVisitScope.Provider value={scope}>{children}</PlaceVisitScope.Provider>
    )
    const { result, rerender } = renderHook(() => useVisitPresence('maasai-village'), { wrapper })
    const dry = result.current
    expect(dry).toBe(presenceAt('maasai', on(7, 15), START_YEAR))

    scope = { active: true, visit: 2, day: on(4, 15) }
    rerender()
    expect(result.current).toBe(presenceAt('maasai', on(4, 15), START_YEAR))
    expect(result.current).toBeGreaterThan(dry)
  })

  it('keeps a port without a people at full presence', () => {
    const { result } = renderHook(() => useVisitPresence('cairo'))
    expect(result.current).toBe(1)
  })
})
