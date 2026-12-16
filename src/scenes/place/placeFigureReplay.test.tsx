import { act, render } from '@testing-library/react'
import { expect, it, onTestFinished, vi } from 'vitest'
import { finishBenchmarkScene, resetBenchmarkScene } from '../../state/benchmarkScene'
import { useGame } from '../../state/store'
import { figureIdentity } from './figureIdentity'
import { Figure } from './placeFigure'
import { FigureLookContext, type FigureLook } from './placeFigureContext'

vi.mock('./skinnedFigure', () => ({
  SkinnedFigure: ({ identityKey }: { identityKey: string }) => <span>{identityKey}</span>,
}))

it('replays the same inhabitant identities across scene remounts', () => {
  const { seed, placeId } = useGame.getState()
  onTestFinished(() => {
    finishBenchmarkScene()
    useGame.setState({ seed, placeId })
  })
  useGame.setState({ seed: 42, placeId: 'cairo' })
  const look = {} as FigureLook
  const residents = (
    <FigureLookContext.Provider value={look}>
      <Figure cloth="linen" benchmarkId="porters/0" />
      <Figure cloth="linen" benchmarkId="porters/1" />
    </FigureLookContext.Provider>
  )
  const cast = () => {
    const view = render(residents)
    const keys = Array.from(view.container.querySelectorAll('span'), (node) => node.textContent!)
    view.unmount()
    return keys
  }
  const ordinary = cast()
  expect(cast()).not.toEqual(ordinary)

  act(() => resetBenchmarkScene(undefined, () => {}))
  const initial = cast()
  expect(initial).toEqual(['42/cairo/porters/0', '42/cairo/porters/1'])
  act(() => resetBenchmarkScene(undefined, () => {}))
  expect(cast().map((key) => figureIdentity(key, 1))).toEqual(initial.map((key) => figureIdentity(key, 1)))
})
