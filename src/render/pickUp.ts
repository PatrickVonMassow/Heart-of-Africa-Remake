// The pick-up clips' timing (natural-villager-motion step 17): down to the
// object, the hand at it, up again. The caller plays the three parts at its
// own pace (`pickPhase`), the clip gives the body for each (`pickClipTime`).
// Pure, so the grasp's body and the grasp's event stay one clock.

/** The game's two pick-ups: at a table's height, and on the ground. */
export type PickKind = 'table' | 'ground'

/** The villager.glb clip each one plays. */
export const PICK_CLIPS: Record<PickKind, 'pickTable' | 'pickGround'> = { table: 'pickTable', ground: 'pickGround' }

/** What a figure's hands are picking up, for the glTF body's clips. */
export interface PickUpWork {
  kind: PickKind
  /** 0 standing … 1 at the object … 2 about to rise … 3 standing again. */
  phase: number
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** An act's progress (0..1) as the pick-up's phase: at the object from
 *  `reached`, rising from `leaves` on. */
export function pickPhase(progress: number, reached: number, leaves: number): number {
  const p = clamp01(progress)
  if (p < reached) return p / Math.max(1e-6, reached)
  if (p <= leaves) return 1 + (p - reached) / Math.max(1e-6, leaves - reached)
  return 2 + (p - leaves) / Math.max(1e-6, 1 - leaves)
}

/** Where in the clip that phase is (s): its own down, hold and up parts. */
export function pickClipTime(clip: { duration: number; phases?: { hold: number; up: number } }, phase: number): number {
  const { hold, up } = clip.phases ?? { hold: clip.duration / 2, up: clip.duration / 2 }
  const at = Math.min(3, Math.max(0, phase))
  if (at <= 1) return hold * at
  if (at <= 2) return hold + (up - hold) * (at - 1)
  return up + (clip.duration - up) * (at - 2)
}

/** How far down the pick-up is at that phase (0 standing, 1 at the object). */
export function pickDepth(phase: number): number {
  const t = clamp01(phase <= 1 ? phase : phase >= 2 ? 3 - phase : 1)
  return t * t * (3 - 2 * t)
}
