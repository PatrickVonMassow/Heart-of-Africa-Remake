export interface ResidentPlaceResources {
  renderTargets: number
  textures: number
  pipelines: number
}

const EMPTY: ResidentPlaceResources = { renderTargets: 0, textures: 0, pipelines: 0 }
const detached = new WeakMap<object, () => ResidentPlaceResources>()

/** The current detached slot on this renderer, independently of leak-watch state. */
export function registerDetachedPlace(renderer: object, read: () => ResidentPlaceResources): () => void {
  detached.set(renderer, read)
  return () => {
    if (detached.get(renderer) === read) detached.delete(renderer)
  }
}

export function residentPlaceResources(renderer: object | undefined): ResidentPlaceResources {
  return (renderer && detached.get(renderer)?.()) || EMPTY
}
