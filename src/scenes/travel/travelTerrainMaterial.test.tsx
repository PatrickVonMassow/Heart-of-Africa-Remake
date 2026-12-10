import { act, renderHook } from '@testing-library/react'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { expect, it } from 'vitest'
import { useUi } from '../../state/ui'
import { useTravelTerrainMaterial } from './travelTerrainMaterial'

it('reuses the detailed terrain material on a medium preset re-render', () => {
  const { detailLevel } = useUi.getState()
  useUi.setState({ detailLevel: 'medium' })
  const { result, rerender, unmount } = renderHook(useTravelTerrainMaterial)
  try {
    const detailed = result.current
    expect(detailed).toBeInstanceOf(MeshStandardNodeMaterial)
    rerender()
    expect(result.current).toBe(detailed)

    act(() => useUi.setState({ detailLevel: 'low' }))
    expect(result.current).not.toBe(detailed)
    act(() => useUi.setState({ detailLevel: 'medium' }))
    expect(result.current).toBe(detailed)
  } finally {
    unmount()
    useUi.setState({ detailLevel })
  }
})
