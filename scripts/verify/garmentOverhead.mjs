// Steep overhead camera for the garment acceptance frames: the camera stands
// `dist` metres from the aim point along its line of sight, looking down at
// `pitchDeg` below the horizontal. Pure; the suite turns it into a player spot
// (horizontal reach), a camera height and the player's pitch.

/** Look-down angle of the overhead view, degrees below the horizontal. */
export const OVERHEAD_PITCH_DEG = 60

/**
 * @param {number} dist distance from the camera to the aim point along the line of sight (m)
 * @param {number} aimY world height of the aim point (m)
 * @param {number} [pitchDeg] look-down angle below the horizontal (deg)
 * @returns {{ horiz: number, eyeY: number, pitch: number }} horizontal reach,
 *   camera world height, and the player's pitch (rad, negative looks down)
 */
export function overheadCamera(dist, aimY, pitchDeg = OVERHEAD_PITCH_DEG) {
  if (!(dist > 0) || !(pitchDeg > 0 && pitchDeg < 90)) throw new RangeError(`overheadCamera: dist ${dist}, pitch ${pitchDeg}`)
  const r = (pitchDeg * Math.PI) / 180
  return { horiz: dist * Math.cos(r), eyeY: aimY + dist * Math.sin(r), pitch: -r }
}

// The report records travel-world coordinates even when inside a place.
export const GARMENT_REPORT = { seed: 1768195175, place: 'bambara-village', x: -59.45, z: -130.99 }

/** In the page, find a point on the visible posed figure to declare at the
 * shutter. The lineup origin can project into frame even if the body is
 * hidden or absent. */
export function garmentFigureSubject(meshes) {
  const scene = window.__placeScene
  const camera = window.__placeCamera
  const point = scene.position.clone()
  const projected = point.clone()
  for (const id of meshes) {
    const mesh = scene.getObjectByProperty('uuid', id)
    if (!mesh?.visible || mesh.name !== 'figure-body') continue
    const position = mesh.geometry.getAttribute('position')
    const samples = []
    const stride = Math.max(1, Math.floor(position.count / 100))
    for (let i = 0; i < position.count; i += stride) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
      projected.copy(point).project(camera)
      if (Math.abs(projected.x) >= 0.9 || Math.abs(projected.y) >= 0.9 || Math.abs(projected.z) >= 1) continue
      samples.push({ x: point.x, y: point.y, z: point.z, score: projected.x ** 2 + projected.y ** 2 })
    }
    samples.sort((a, b) => a.score - b.score)
    for (const { x, y, z } of samples.slice(0, 12)) {
      if (window.__placeRayHit(x, y, z).hitUuid === id) return { x, y, z }
    }
  }
  return null
}
