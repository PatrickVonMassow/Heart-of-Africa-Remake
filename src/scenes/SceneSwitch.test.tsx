import { describe, it, expect, beforeEach, onTestFinished, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { useEffect } from 'react'

const life = vi.hoisted(() => ({ mounts: [] as string[], unmounts: [] as string[], visits: [] as number[], days: [] as Array<number | undefined> }))

vi.mock('./place/placeRenderScope', () => ({
  PlaceRenderScope: ({ children, active }: { children: React.ReactNode; active: boolean }) =>
    <div hidden={!active}>{children}</div>,
}))

vi.mock('./travel/TravelScene', () => ({ TravelScene: () => null }))
vi.mock('./place/PlaceScene', async () => {
  const { usePlaceVisitEffect, usePlaceVisitScope } = await import('./place/placeVisitScope')
  return {
    PlaceScene: ({ placeId }: { placeId: string }) => {
      const { visit, day } = usePlaceVisitScope()
      usePlaceVisitEffect(() => {
        life.visits.push(visit)
        life.days.push(day)
      }, [])
      useEffect(() => {
        life.mounts.push(placeId)
        return () => void life.unmounts.push(placeId)
      }, [placeId])
      return <div>{placeId}</div>
    },
  }
})

import { SceneSwitch } from './SceneSwitch'
import { freshGame, g } from '../test/store'
import { useGame } from '../state/store'
import { useUi } from '../state/ui'
import { finishBenchmarkScene, resetBenchmarkScene } from '../state/benchmarkScene'

describe('SceneSwitch', () => {
  beforeEach(() => {
    freshGame()
    useUi.setState({ detailLevel: 'high' })
    life.visits.length = 0
    life.days.length = 0
    life.mounts.length = 0
    life.unmounts.length = 0
  })

  it('remounts the settlement scene on a place-to-place change that never shows travel', () => {
    act(() => g().enterPlace('cairo'))
    render(<SceneSwitch />)
    expect(life.mounts).toEqual(['cairo'])
    act(() => {
      g().leavePlace()
      g().enterPlace('tuareg-village')
    })
    expect(g().mode).toBe('place')
    expect(life.unmounts).toEqual(['cairo'])
    expect(life.mounts).toEqual(['cairo', 'tuareg-village'])
  })

  it('evicts the first place when a batched trip enters another place and returns', () => {
    act(() => g().enterPlace('cairo'))
    render(<SceneSwitch />)
    act(() => {
      g().leavePlace()
      g().enterPlace('tuareg-village')
      g().leavePlace()
      g().enterPlace('cairo')
    })
    expect(life.unmounts).toEqual(['cairo'])
    expect(life.mounts).toEqual(['cairo', 'cairo'])
  })

  it('begins a new visit without remounting on a same-place round trip in one tick', () => {
    act(() => g().enterPlace('cairo'))
    render(<SceneSwitch />)
    act(() => {
      g().leavePlace()
      g().enterPlace('cairo')
    })
    expect(life.unmounts).toEqual([])
    expect(life.mounts).toEqual(['cairo'])
    expect(life.visits).toHaveLength(2)
    expect(life.visits[1]).toBeGreaterThan(life.visits[0])
  })

  it('remounts the same settlement for every benchmark row', () => {
    act(() => g().enterPlace('cairo'))
    const view = render(<SceneSwitch />)
    onTestFinished(() => { view.unmount(); finishBenchmarkScene() })
    const committed = vi.fn()
    act(() => resetBenchmarkScene(undefined, committed))
    act(() => resetBenchmarkScene(undefined, committed))
    expect(life.mounts).toEqual(['cairo', 'cairo', 'cairo'])
    expect(life.unmounts).toEqual(['cairo', 'cairo'])
    expect(committed).toHaveBeenCalledTimes(2)
  })

  it('detaches during travel and reuses the same settlement on re-entry', () => {
    act(() => g().enterPlace('cairo'))
    const view = render(<SceneSwitch />)
    const place = view.getByText('cairo')
    act(() => g().leavePlace())
    expect(place).not.toBeVisible()
    expect(life.unmounts).toEqual([])
    act(() => g().enterPlace('cairo'))
    expect(view.getByText('cairo')).toBe(place)
    expect(place).toBeVisible()
    view.unmount()
    expect(life.unmounts).toEqual(['cairo'])
  })

  it('starts fresh visit effects with the new date after travel', () => {
    useGame.setState({ day: 10 })
    act(() => g().enterPlace('cairo'))
    render(<SceneSwitch />)
    act(() => {
      g().leavePlace()
      useGame.setState({ day: 20 })
    })
    expect(life.days).toEqual([10])
    act(() => g().enterPlace('cairo'))
    expect(life.days).toEqual([10, 20])
    expect(life.mounts).toEqual(['cairo'])
  })

  it.each(['seed', 'graphics detail'])('evicts a detached place when its %s changes', (change) => {
    act(() => g().enterPlace('cairo'))
    const view = render(<SceneSwitch />)
    act(() => g().leavePlace())
    act(() => {
      if (change === 'seed') useGame.setState({ seed: g().seed + 1 })
      else useUi.setState({ detailLevel: 'medium' })
    })
    expect(view.queryByText('cairo')).toBeNull()
    expect(life.unmounts).toEqual(['cairo'])
    act(() => g().enterPlace('cairo'))
    expect(life.mounts).toEqual(['cairo', 'cairo'])
  })
})
