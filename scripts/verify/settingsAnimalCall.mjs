// Playwright serializes this function into the page.
export function sampleAnimalCallFrame({ wildlife, herds, frame, injected }) {
  if (window.__wildlife !== wildlife || wildlife.herdsRef.current !== herds) {
    throw new Error('Wildlife remounted during the animal call check')
  }
  const currentFrame = wildlife.frames()
  if (currentFrame <= frame) return false

  return {
    started: window.__ambience.started(),
    frame: currentFrame,
    present: injected === null || herds.elephant.includes(injected),
    layer: window.__ambience.layerTarget('aniElephant'),
    proximity: window.__ambience.animalProx().elephant,
  }
}
