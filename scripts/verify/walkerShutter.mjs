/** Run in the page. Hold life in the same frame that supplies the walker index. */
export async function holdWalkerFrame({ find, args, frames }) {
  const pick = new Function('args', `return (${find})(args)`)
  for (let frame = 0; frame <= frames; frame++) {
    if (frame > 0) await new Promise((resolve) => requestAnimationFrame(resolve))
    const who = pick(args)
    if (who !== null) {
      window.__placeFreezeLife(true)
      return who
    }
  }
  return null
}

export function findHeadCarrier({ walkOnly, who }) {
  const w = window.__placeWalkers
  if (!w) return null
  const loads = w.loads()
  const i = w.states.findIndex((s, k) => {
    if (who !== undefined && k !== who) return false
    const g = w.group(k)
    if (!loads[k] || s.mode !== 'walk' || s.pause > 0 || s.seg === 0 || s.seg >= s.route.length - 2 || !g?.visible) return false
    let gait = null
    g.traverse((o) => { if (o.userData.gait && !gait) gait = o.userData.gait })
    return !!gait && gait.walk >= walkOnly
  })
  return i < 0 ? null : i
}

export function findMidStride({ walkOnly, preferred }) {
  const w = window.__placeWalkers
  if (!w) return null
  const midStride = (s, i) => {
    const g = w.group(i)
    if (!g?.visible || s.mode !== 'walk' || s.pause > 0) return false
    let mesh = null
    let gait = null
    g.traverse((o) => {
      if (o.isSkinnedMesh && !mesh) mesh = o
      if (o.userData.gait && !gait) gait = o.userData.gait
    })
    const thigh = mesh?.skeleton.bones.find((b) => b.name === 'bone-thigh.L')
    return !!thigh && Math.abs(thigh.rotation.x) > 0.22 && !!gait && gait.walk >= walkOnly
  }
  if (w.states[preferred] && midStride(w.states[preferred], preferred)) return preferred
  const i = w.states.findIndex(midStride)
  return i < 0 ? null : i
}
