// What a figure turns toward (natural-villager-motion step 12): the caller that
// moves its group names the heading the turn is bound for, and whether it is
// walking or standing. The glTF body looks there first (the head leads the
// turn) and, standing, steps the turn round instead of walking it in place.
import type * as THREE from 'three/webgpu'

export interface HeadingIntent {
  /** The heading the body turns to (rad, world, as the group's rotation.y). */
  yaw: number
  /** On its way (a turn is walked round); false: standing, a turn is stepped. */
  walking: boolean
}

/** Name the heading `group` turns to this frame. */
export function intendHeading(group: THREE.Object3D | null | undefined, yaw: number, walking: boolean): void {
  if (!group) return
  const it = group.userData.heading as HeadingIntent | null | undefined
  if (it) {
    it.yaw = yaw
    it.walking = walking
  } else group.userData.heading = { yaw, walking } satisfies HeadingIntent
}

/** The groups between a figure and the one its caller turns, at most. */
const DEPTH = 4

/** Take the heading named for the figure drawn under `figure` since it was
 *  last taken (null: none, its caller names none or no longer turns it). */
export function takeHeading(figure: THREE.Object3D): HeadingIntent | null {
  let at = figure.parent
  for (let k = 0; at && k < DEPTH; k++, at = at.parent) {
    const it = at.userData.heading as HeadingIntent | null | undefined
    if (!it) continue
    at.userData.heading = null
    return it
  }
  return null
}
