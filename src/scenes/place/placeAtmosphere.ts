import { useMemo } from 'react'
import { Color, Fog, type Scene } from 'three/webgpu'
import { usePlaceVisitEffect } from './placeVisitScope'

/** Three derives a fog node from the Fog object identity. Reuse that object
 * on entry so the renderer can reuse the settlement's node programs. */
export function usePlaceAtmosphere(scene: Scene, horizon: string, near: number, far: number): void {
  const fog = useMemo(() => new Fog(horizon, near, far), [horizon, near, far])
  const background = useMemo(() => new Color(horizon), [horizon])
  usePlaceVisitEffect(() => {
    fog.color.set(horizon)
    fog.near = near
    fog.far = far
    background.set(horizon)
    scene.fog = fog
    scene.background = background
    return () => {
      if (scene.fog === fog) scene.fog = null
      if (scene.background === background) scene.background = null
    }
  }, [scene, fog, background, horizon, near, far])
}
