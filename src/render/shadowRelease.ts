// Freeing the render targets a cascaded shadow node holds (point 546).
//
// WHY. The bird's-eye sun, its target and its CSMShadowNode are MODULE
// singletons (point 96): a fresh node per mount renames the cascade uniform
// buffer in every shadow-receiving material and forces the renderer to re-link
// the whole travel program set. The singleton fixes that freeze — but it also
// means nothing ever tears the node down, and three frees a shadow map only
// when the light node is disposed. So the three cascade maps, allocated on the
// travel scene's first shadow render, stayed resident for the rest of the
// session: measured, every settlement visit after the first bird's-eye frame
// read three render targets above the same settlement seen before it, which is
// what the render-resource-leak invariant reported.
//
// The place scene has no such problem — its lights unmount with it and three
// frees their maps — so the fix makes the travel sun behave like every other
// light: give the maps back when the bird's-eye view is left.
//
// Three recreates the backend data for each disposed target on its next draw.
// Keep the shadow map references and graph so travel can reuse its shaders.
// Detach the cascade lights and targets too: CSMShadowNode only attaches a
// light without a parent. An old travel group leaves their world matrices frozen.

import type { Object3D } from 'three/webgpu'

/** The disposable part of a render target — all this module needs of one. */
interface DisposableTarget {
  dispose: () => void
}

/** One cascade of a CSM node: three's ShadowNode, narrowed to its shadow map.
 *  The map is null until the cascade has been rendered once. */
interface CascadeShadowNode {
  shadowMap?: DisposableTarget | null
}

/** A CSMShadowNode, narrowed to the objects it keeps between travel mounts.
 *  `_shadowNodes` is internal to three. */
export interface CascadedShadowNode {
  lights?: readonly (Object3D & { target: Object3D })[]
  _shadowNodes?: readonly CascadeShadowNode[]
}

/** Detach the cascade lights and targets and return the number of maps disposed.
 * Safe before the first render and on repeated cleanup. */
export function releaseCascadeShadows(csm: CascadedShadowNode | null | undefined): number {
  for (const light of csm?.lights ?? []) {
    light.target.removeFromParent()
    light.removeFromParent()
  }
  const cascades = csm?._shadowNodes
  if (!Array.isArray(cascades)) return 0
  let released = 0
  for (const cascade of cascades) {
    const map = cascade?.shadowMap
    if (!map || typeof map.dispose !== 'function') continue
    map.dispose()
    released++
  }
  return released
}
