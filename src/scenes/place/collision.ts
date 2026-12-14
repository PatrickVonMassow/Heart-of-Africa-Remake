// 2D collision for the first-person places (design.md §2 "Lively, densely
// built settlements": buildings and solid props are impenetrable for the
// player and the inhabitants). Round objects are circles in the XZ plane;
// rectangular buildings are oriented boxes (OBB) so that their corners are
// covered exactly — the former circle approximation left gaps at the corners
// through which the camera could clip into the walls — and thin wall panels
// (fences, the loom's warp) are capsule segments. Resolution pushes the
// mover out along the contact normal, which yields natural sliding.

import { balance } from '../../config/balance'
import { frameTimingOn, markFrameWork } from '../../systems/longFrame'
import type { PlaceNavGrid } from './routing'

export interface CircleCollider {
  kind?: 'circle'
  x: number
  z: number
  r: number
}

export interface BoxCollider {
  kind: 'box'
  x: number
  z: number
  /** Half extents in the box's local frame (margin included). */
  hx: number
  hz: number
  /** Yaw, matching the building group's rotation.y. */
  rot: number
}

/**
 * Capsule around the segment (x1,z1)→(x2,z2): a continuous WALL PANEL rather
 * than a point (point 413). A fence is drawn as an unbroken run of panels
 * between its posts, and a row of one circle per post left a blocked band that
 * pinched to nothing at each midpoint — a goat crossed it, and where it did not
 * it was shoved sideways along a post's radius (the "abrupt turn" of the same
 * report). One segment per drawn panel gives a band of even thickness whose
 * contact normal is the wall's own, so the mover stops at it and slides.
 */
export interface SegmentCollider {
  kind: 'segment'
  x1: number
  z1: number
  x2: number
  z2: number
  r: number
}

export type Collider = CircleCollider | BoxCollider | SegmentCollider

/**
 * Oriented-box collider for a rotated rectangle (half extents hx/hz, yaw
 * rot). The margin keeps the camera's near plane out of the wall faces.
 */
export function boxCollider(
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  rot: number,
  margin = 0.15,
): Collider {
  return { kind: 'box', x: cx, z: cz, hx: hx + margin, hz: hz + margin, rot }
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** Push a mover circle out of one collider; returns the corrected position. */
function pushOut(c: Collider, px: number, pz: number, radius: number): [number, number] {
  if (c.kind === 'box') {
    const sin = Math.sin(c.rot)
    const cos = Math.cos(c.rot)
    // World → box-local (inverse of the group yaw used in boxCollider).
    const dx = px - c.x
    const dz = pz - c.z
    const lx = cos * dx - sin * dz
    const lz = sin * dx + cos * dz
    const qx = clamp(lx, -c.hx, c.hx)
    const qz = clamp(lz, -c.hz, c.hz)
    let ox = lx
    let oz = lz
    if (qx === lx && qz === lz) {
      // Center inside the box: exit along the smallest penetration axis.
      const penX = c.hx - Math.abs(lx)
      const penZ = c.hz - Math.abs(lz)
      if (penX <= penZ) ox = (lx >= 0 ? 1 : -1) * (c.hx + radius)
      else oz = (lz >= 0 ? 1 : -1) * (c.hz + radius)
    } else {
      const ddx = lx - qx
      const ddz = lz - qz
      const d = Math.hypot(ddx, ddz)
      if (d >= radius) return [px, pz]
      if (d < 1e-4) {
        // Just outside the surface (under 0.1 mm off it): push along the
        // dominant face normal.
        if (Math.abs(qx) === c.hx && Math.abs(lx) >= Math.abs(lz)) ox = (lx >= 0 ? 1 : -1) * (c.hx + radius)
        else oz = (lz >= 0 ? 1 : -1) * (c.hz + radius)
      } else {
        ox = qx + (ddx / d) * radius
        oz = qz + (ddz / d) * radius
      }
    }
    // Box-local → world.
    return [c.x + cos * ox + sin * oz, c.z - sin * ox + cos * oz]
  }

  if (c.kind === 'segment') {
    // Nearest point on the panel's axis, then the circle case around it.
    const ex = c.x2 - c.x1
    const ez = c.z2 - c.z1
    const len2 = ex * ex + ez * ez
    const t = len2 < 1e-12 ? 0 : clamp(((px - c.x1) * ex + (pz - c.z1) * ez) / len2, 0, 1)
    const qx = c.x1 + ex * t
    const qz = c.z1 + ez * t
    const sdx = px - qx
    const sdz = pz - qz
    const smin = c.r + radius
    const sd2 = sdx * sdx + sdz * sdz
    if (sd2 >= smin * smin) return [px, pz]
    const sd = Math.sqrt(sd2)
    if (sd < 1e-4) {
      // Exactly on the axis: leave along the panel's left normal, so the exit
      // side stays deterministic instead of depending on floating-point noise.
      const len = Math.sqrt(len2) || 1
      return [qx + (-ez / len) * smin, qz + (ex / len) * smin]
    }
    return [qx + (sdx / sd) * smin, qz + (sdz / sd) * smin]
  }

  const dx = px - c.x
  const dz = pz - c.z
  const min = c.r + radius
  const d2 = dx * dx + dz * dz
  if (d2 >= min * min) return [px, pz]
  const d = Math.sqrt(d2)
  if (d < 1e-4) {
    // Dead center: push away from the place origin to stay deterministic
    // (+x at the origin itself), so the length below is never zero.
    const ox = px === 0 && pz === 0 ? 1 : px
    const oz = pz
    const len = Math.hypot(ox, oz)
    return [c.x + (ox / len) * min, c.z + (oz / len) * min]
  }
  return [c.x + (dx / d) * min, c.z + (dz / d) * min]
}

/**
 * Push a circle of radius `radius` standing at the target position out of every
 * collider it overlaps. Iterates until no collider pushes anymore (corners
 * between neighboring or even overlapping objects), capped to keep the
 * per-frame cost bounded.
 */
function resolveOverlaps(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
): [number, number] {
  let px = x
  let pz = z
  for (let pass = 0; pass < 10; pass++) {
    let moved = false
    for (const c of colliders) {
      const [nx, nz] = pushOut(c, px, pz, radius)
      if (nx !== px || nz !== pz) moved = true
      px = nx
      pz = nz
    }
    if (!moved) break
  }
  return [px, pz]
}

/** Most substeps one swept resolve may take. It caps the distance a single move
 *  can cover (`MAX_SWEEP_SUBSTEPS × radius/2`, ~9.6 m for an inhabitant) rather
 *  than letting a huge jump fall back to a tunnelling position test — far more
 *  than any walker, goat or the player covers in a frame, so nothing legitimate
 *  is truncated, and a genuine teleport passes no `from` in the first place. */
const MAX_SWEEP_SUBSTEPS = 64

/**
 * Move a circle of radius `radius` to the target position.
 *
 * With `from` — the mover's PREVIOUS position — the move is SWEPT (point 413):
 * the path from `from` to the target is walked in substeps no longer than half
 * the mover's radius, each of them resolved against the colliders, so the mover
 * is caught at the near edge of the first collider it meets and then slides
 * along it. Every collider, inflated by the mover's own radius, is at least
 * 2·radius thick, so a sample spacing of radius/2 cannot step THROUGH one — at
 * most a near-tangent chord shorter than the spacing is skipped, which grazes
 * an edge rather than crossing a wall. The position test alone landed a long step on the far side of a wall, overlapping
 * nothing and pushed back by nothing (the goat through the fence).
 *
 * Without `from` the call stays a pure position test — an already-overlapping
 * mover is still pushed out, which is what a spawn or a teleport needs.
 */
export function resolveMove(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
  from?: readonly [number, number],
): [number, number] {
  if (!frameTimingOn()) return sweepMove(colliders, x, z, radius, from)
  const t0 = performance.now()
  try {
    return sweepMove(colliders, x, z, radius, from)
  } finally {
    markFrameWork('place-collision', performance.now() - t0)
  }
}

function sweepMove(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
  from?: readonly [number, number],
): [number, number] {
  if (!from) return resolveOverlaps(colliders, x, z, radius)
  let px = from[0]
  let pz = from[1]
  let dx = x - px
  let dz = z - pz
  const dist = Math.hypot(dx, dz)
  const stepLen = Math.max(radius * 0.5, 1e-3)
  let steps = Math.max(1, Math.ceil(dist / stepLen))
  if (steps > MAX_SWEEP_SUBSTEPS) {
    // Longer than one resolve may sweep: travel as far as the substep budget
    // allows along the same direction. Falling through at full length would be
    // exactly the tunnelling this replaces.
    const f = (MAX_SWEEP_SUBSTEPS * stepLen) / dist
    dx *= f
    dz *= f
    steps = MAX_SWEEP_SUBSTEPS
  }
  const sx = dx / steps
  const sz = dz / steps
  for (let i = 0; i < steps; i++) {
    const [nx, nz] = resolveOverlaps(colliders, px + sx, pz + sz, radius)
    px = nx
    pz = nz
  }
  return [px, pz]
}

// --- Body radii and spawn freedom (point 155) ---------------------------------
// The default collision radius of a settlement inhabitant. Shared so the
// layout builder and PlaceLife validate spawn/errand points against the SAME
// footprint the walkers move with.
export const WALKER_RADIUS = 0.3
/** The player's own collision radius. Shared for the same reason: the layout
 *  places colliders whose stand-off has to land the player exactly where the
 *  boundary says he may stand (work-order 482's water wall). */
export const PLAYER_RADIUS = 0.35
/** The chief’s solid footprint: he is drawn on the villagers' body and scale,
 *  so he takes a villager's footprint. */
export const CHIEF_BODY_RADIUS = WALKER_RADIUS
/** Directions probed for an escape / spiral samples on the innermost ring. */
const ESCAPE_DIRECTIONS = 12

/** True if a mover circle of `radius` at (x,z) overlaps this collider. */
export function colliderOverlaps(c: Collider, x: number, z: number, radius: number): boolean {
  const [nx, nz] = pushOut(c, x, z, radius)
  return nx !== x || nz !== z
}

/** The standing circle is clear: no collider overlaps a mover of `radius`
 *  standing at (x,z) — it fits there (point 155). */
export function standingClear(colliders: Collider[], x: number, z: number, radius: number): boolean {
  for (const c of colliders) if (colliderOverlaps(c, x, z, radius)) return false
  return true
}

/** At least one step of length `step` off (x,z) lands on clear ground: the
 *  spot is not a fully enclosed pocket the mover cannot leave (point 155). Only
 *  the step's endpoint is tested, not the ground between. */
export function hasEscapeDirection(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
  step: number,
): boolean {
  for (let i = 0; i < ESCAPE_DIRECTIONS; i++) {
    const a = (i / ESCAPE_DIRECTIONS) * Math.PI * 2
    if (standingClear(colliders, x + Math.cos(a) * step, z + Math.sin(a) * step, radius)) return true
  }
  return false
}

/** A spawn/target point is usable only if the mover FITS there AND can LEAVE
 *  (point 155): a clear standing circle plus one open escape direction against
 *  the full collider set — stall boards and rocks included. */
export function spawnPointFree(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
  step: number = radius * 2,
): boolean {
  return standingClear(colliders, x, z, radius) && hasEscapeDirection(colliders, x, z, radius, step)
}

/** A usable spawn point near (x,z), with whether one was actually FOUND
 *  (point 198): if the point is already free, keep it; otherwise spiral outward
 *  over rings (deterministic ring/angle order) and take the first free sample —
 *  on the nearest ring that has one, not necessarily the nearest point (point 155).
 *  When none is found within `maxRings`, `found` is false and the position falls
 *  back to the original — so a caller can tell "relocated / already free" from
 *  "gave up" instead of resetting an unstuck counter over a walker that never
 *  moved (the pinned-forever bug). Escape callers can require `minDistance`
 *  from the input; ordinary spawn placement keeps its zero-distance default. */
export function tryNudgeToFree(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
  step: number = radius * 2,
  maxRings = 12,
  minDistance = 0,
): { pos: [number, number]; found: boolean } {
  if (minDistance === 0 && spawnPointFree(colliders, x, z, radius, step)) return { pos: [x, z], found: true }
  for (let ring = 1; ring <= maxRings; ring++) {
    const rr = ring * step
    const n = ESCAPE_DIRECTIONS * ring // denser sampling on the larger rings
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const px = x + Math.cos(a) * rr
      const pz = z + Math.sin(a) * rr
      if ((px - x) ** 2 + (pz - z) ** 2 < minDistance ** 2) continue
      if (spawnPointFree(colliders, px, pz, radius, step)) return { pos: [px, pz], found: true }
    }
  }
  return { pos: [x, z], found: false }
}

/** A wedged inhabitant always gets a placement, even when both ring searches
 *  fail. Every search must displace it by the configured minimum; only the
 *  caller's fixed, known-free anchor is exempt as the last resort. */
export function escapeToFree(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
  nav: PlaceNavGrid,
  homeAnchor: readonly [number, number],
): { pos: [number, number]; rung: 'near' | 'wide' | 'grid' | 'home' } {
  const minDistance = balance.walkerUnstuckMinDistance
  const near = tryNudgeToFree(colliders, x, z, radius, undefined, undefined, minDistance)
  if (near.found) return { pos: near.pos, rung: 'near' }
  const wide = tryNudgeToFree(colliders, x, z, radius, undefined, 24, minDistance)
  if (wide.found) return { pos: wide.pos, rung: 'wide' }

  // Scan all free cells: a local routing search can also exhaust its rings.
  let nearest: [number, number] | null = null
  let distance = Infinity
  for (let i = 0; i < nav.n; i++) {
    const px = nav.min + i * nav.cell
    for (let j = 0; j < nav.n; j++) {
      if (!nav.free[i * nav.n + j]) continue
      const pz = nav.min + j * nav.cell
      const d = (px - x) ** 2 + (pz - z) ** 2
      if (d < minDistance ** 2) continue
      if (d < distance) {
        nearest = [px, pz]
        distance = d
      }
    }
  }
  return nearest
    ? { pos: nearest, rung: 'grid' }
    : { pos: [homeAnchor[0], homeAnchor[1]], rung: 'home' }
}

/**
 * The first point near (x, z) that `accept` allows, over the same widening rings
 * and the same deterministic ring/angle order as `tryNudgeToFree` — for a caller
 * whose free ground is more than the collider set (point 524).
 *
 * It exists because the collider-only nudge above cannot see those other bounds:
 * the children's play ground is a DISC, and a nudge that escaped the huts by
 * teleporting a child clean out of its own ground left the game's `tag-inside`
 * invariant firing every frame. `accept` is the caller's whole rule, so a FOUND
 * spot is one the caller itself calls free; with `found: false` the original
 * position comes back unchanged.
 */
export function nudgeWhere(
  x: number,
  z: number,
  accept: (x: number, z: number) => boolean,
  step = 0.6,
  maxRings = 12,
): { pos: [number, number]; found: boolean } {
  if (accept(x, z)) return { pos: [x, z], found: true }
  for (let ring = 1; ring <= maxRings; ring++) {
    const rr = ring * step
    const n = ESCAPE_DIRECTIONS * ring // denser sampling on the larger rings
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const px = x + Math.cos(a) * rr
      const pz = z + Math.sin(a) * rr
      if (accept(px, pz)) return { pos: [px, pz], found: true }
    }
  }
  return { pos: [x, z], found: false }
}

/** A usable spawn point near (x,z), position only (point 155). Thin wrapper
 *  over `tryNudgeToFree` for callers that only need the point (the layout
 *  builder, the animals, the scene spawns and others). Falls back to the
 *  original point if none is found. */
export function nudgeToFree(
  colliders: Collider[],
  x: number,
  z: number,
  radius: number,
  step: number = radius * 2,
  maxRings = 12,
): [number, number] {
  return tryNudgeToFree(colliders, x, z, radius, step, maxRings).pos
}
