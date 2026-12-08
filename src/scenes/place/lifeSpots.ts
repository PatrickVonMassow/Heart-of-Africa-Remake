// Fixed positions of the settlement-life props (design.md §19). Shared
// between PlaceLife (rendering) and the layout builder (colliders and
// keep-clear zones in layout.ts).

import { balance } from '../../config/balance'
import { nudgeToFree, WALKER_RADIUS, type CircleCollider, type Collider } from './collision'
import { hearthColliderRadius } from './hearth'
import { mulberry32 } from '../../world/noise'
import { ROCK_VILLAGE_ID } from '../../world/communicationRock'
import { PLACES } from '../../world/geo'
import { buildRiverBank } from './riverBank'
import { PLACE_RADIUS } from './placeRadius'

/**
 * Where the loom BELONGS while the village is planned: the buildings are fitted
 * around it and the children's ground is kept clear of it, so the station keeps
 * the established adult/hearing geography.
 *
 * It is a RESERVATION, not the station (work-order 1157). The loom itself is a
 * long warp on the river's axis, and it is laid by `./loom` once the bank, the
 * children's stage and the water lane have settled — starting here, and moving
 * only where the shipped plan cannot give it the room.
 */
export const LOOM_SPOT: [number, number] = [-8.5, -7]
export const WEAVER_OFFSET = 0.55

/** A prop's local +Z points towards the village centre. */
function inwardStationBody(spot: readonly [number, number], offset: number) {
  const yaw = Math.atan2(-spot[0], -spot[1])
  return { x: spot[0] + Math.sin(yaw) * offset, z: spot[1] + Math.cos(yaw) * offset, r: WALKER_RADIUS }
}

/** The reserved body beside the nominal spot, on the village side of it. The
 *  drawn weaver sits where `./loom` puts her; this keeps her usual ground free
 *  while the plan is laid. */
export function weaverStance(spot: readonly [number, number] = LOOM_SPOT) {
  const body = inwardStationBody(spot, WEAVER_OFFSET)
  return { ...body, yaw: Math.atan2(spot[0] - body.x, spot[1] - body.z) }
}

export const VILLAGE_SPOTS = {
  talkers: [4.6, 5.6] as [number, number],
  pounder: [-7, 1.2] as [number, number],
  drummer: [-2.2, 0.2] as [number, number],
  well: [9, 8.5] as [number, number],
}

/** An errand starts and picks stroll destinations on the public side of a
 * closed pen. The perimeter colliders alone also admit points inside it. */
export function errandStandingSpot(colliders: Collider[], x: number, z: number, closedPen?: CircleCollider) {
  return nudgeToFree(closedPen ? [...colliders, closedPen] : colliders, x, z, WALKER_RADIUS)
}

/** Where a talker of a conversing pair stands and which way it faces. */
export interface TalkerStance {
  x: number
  z: number
  yaw: number
}

/** The conversing pair around its spot: a metre apart, face to face — A looks
 *  along world +x, B along −x. Fixed for the pair's life: a listener does not
 *  swivel on his soles (the fidget of the 21.10.2026 report). */
export function talkerStances(x: number, z: number): TalkerStance[] {
  return [
    { x: x - 0.5, z, yaw: Math.PI / 2 },
    { x: x + 0.5, z, yaw: -Math.PI / 2 },
  ]
}

/** Chatting pair on the port plaza. */
export const PORT_TALKERS: [number, number] = [6, 6]

/** The port's standing traders, shared by the drawing and playground search.
 *  `seed` is the settlement-local seed, as used by PlaceLife. */
export function portTraderSpots(seed: number) {
  const rand = mulberry32((seed + 913) >>> 0)
  return [
    { x: 3 + rand() * 2, z: -4 - rand() * 2, phase: rand() * Math.PI * 2 },
    { x: -4 - rand() * 2, z: -2 - rand() * 2, phase: rand() * Math.PI * 2 },
  ]
}

/** Moving porters and walkers cross the settlement; only fixed vignettes
 *  determine the children's hearing clearance, just as in villages. */
export function portAdultStations(seed: number): Array<[number, number]> {
  return [
    ...[-0.5, 0.5].map(dx => [PORT_TALKERS[0] + dx, PORT_TALKERS[1]] as [number, number]),
    ...portTraderSpots(seed).map(({ x, z }) => [x, z] as [number, number]),
  ]
}

/**
 * Whether a village carries a well at all (user 07./10.09.2026). The
 * communication village fetches its water from the river — its errand adults
 * teach RIVER at the water stand (point 1087) — so a second water source there
 * is redundant and makes the teaching harder to read. Every other village keeps
 * its well. The exception is bound to `ROCK_VILLAGE_ID` rather than a fresh
 * string, so it follows the communication slice if that village ever moves.
 */
export function villageHasWell(placeId: string): boolean {
  return placeId !== ROCK_VILLAGE_ID
}

/**
 * Whether a village's two women pound at the CENTRE mortar (`VILLAGE_SPOTS.pounder`).
 * A riverside village has moved them to the fishers' shore, where they pound
 * and walk to the fish fire to eat (point 1282, `fishFire.ts`); there the
 * centre spot is free. Bankless villages keep the centre mortar.
 */
export function villagePoundsAtCentre(placeId: string): boolean {
  const place = PLACES.find((p) => p.id === placeId)
  return !place || place.kind !== 'village' || !buildRiverBank(place, PLACE_RADIUS)
}

/** The fixed life-prop spots a village's buildings are kept clear of. Derived
 *  from `VILLAGE_SPOTS` so a new prop is covered without a second list. */
export function villageKeepClearSpots(placeId: string): Array<[number, number]> {
  return Object.entries(VILLAGE_SPOTS)
    .filter(([name]) => (name !== 'well' || villageHasWell(placeId)) && (name !== 'pounder' || villagePoundsAtCentre(placeId)))
    .map(([, spot]) => spot)
}

/**
 * Where the ADULTS of a village stand: the fixed vignettes of §19.10 — the pair
 * talking, the pounder, the drummer, the well, the weaver, and the three around
 * the fire, with the fixed stops of the water- and bundle-carriers. Their walks
 * are deliberately NOT here: they cross the whole settlement by design and no
 * placement can separate them from anything.
 *
 * This list exists for one rule (work-order point 481.4): the children must
 * play far enough from the adults that the §13.4 hearing range separates the
 * two groups — among the children the player hears the children, among the
 * adults the adults, and in the middle of the village no babble of both.
 *
 * The well and its water-carrier drop out where `villageHasWell` says no, the
 * centre pounder where `villagePoundsAtCentre` does.
 */
export function villageAdultStations(
  firePos: readonly [number, number],
  placeId: string,
): Array<[number, number]> {
  const [fx, fz] = firePos
  const well: Array<[number, number]> = villageHasWell(placeId)
    ? [VILLAGE_SPOTS.well, [VILLAGE_SPOTS.well[0] - 1.1, VILLAGE_SPOTS.well[1]]] // the water-carrier's stop
    : []
  return [
    VILLAGE_SPOTS.talkers,
    ...(villagePoundsAtCentre(placeId) ? [VILLAGE_SPOTS.pounder] : []),
    VILLAGE_SPOTS.drummer,
    ...well,
    LOOM_SPOT, // the weaver's reserved ground (the laid warp clears them itself)
    [fx, fz], // the fire itself
    [fx + 1.2, fz + 1.0], // the cook
    [fx - 1.3, fz - 0.7], // the fire tender
    [fx + 0.7, fz + 1.8], // the bundle-carrier's stop
  ]
}

/** Solid props, shared by layout collision and the keep-clear footprints. */
export function villageLifeProps(fire: readonly [number, number], placeId: string) {
  return [
    // The hearth collider (point 348 (b)): drawn hearth + calibratable clearance.
    { x: fire[0], z: fire[1], r: hearthColliderRadius() },
    { x: LOOM_SPOT[0], z: LOOM_SPOT[1], r: 1 },
    { x: VILLAGE_SPOTS.talkers[0], z: VILLAGE_SPOTS.talkers[1], r: 0.85 },
    ...(villagePoundsAtCentre(placeId) ? [{ x: VILLAGE_SPOTS.pounder[0], z: VILLAGE_SPOTS.pounder[1], r: 0.55 }] : []),
    { x: VILLAGE_SPOTS.drummer[0], z: VILLAGE_SPOTS.drummer[1], r: 0.8 },
    ...(villageHasWell(placeId)
      ? [{ x: VILLAGE_SPOTS.well[0], z: VILLAGE_SPOTS.well[1], r: 0.75 }]
      : []),
  ]
}

/** The centre pounders' bodies (point 1274), where the renderer stands them. */
function centrePounderBodies() {
  const { standOff, pounders } = balance.villageLife.mortar
  return [
    inwardStationBody(VILLAGE_SPOTS.pounder, -standOff),
    ...(pounders > 1 ? [inwardStationBody(VILLAGE_SPOTS.pounder, standOff)] : []),
  ]
}

/** The prop alone does not cover every figure: reserve the body spots too (the
 *  weaver's is the nominal reservation `weaverStance`, not where she is drawn). */
export function villageLifeFootprints(fire: readonly [number, number], placeId: string) {
  return [
    ...villageLifeProps(fire, placeId),
    weaverStance(),
    // The women pounding (point 1274), where the renderer stands them: the first
    // on the outer side of the mortar, the second across it on the village side.
    ...(villagePoundsAtCentre(placeId) ? centrePounderBodies() : []),
    ...[-0.5, 0.5].map(dx => ({ x: VILLAGE_SPOTS.talkers[0] + dx, z: VILLAGE_SPOTS.talkers[1], r: WALKER_RADIUS })),
    { x: VILLAGE_SPOTS.drummer[0], z: VILLAGE_SPOTS.drummer[1], r: WALKER_RADIUS },
    ...(villageHasWell(placeId)
      ? [{ x: VILLAGE_SPOTS.well[0] - 1.1, z: VILLAGE_SPOTS.well[1], r: WALKER_RADIUS }]
      : []),
    ...[[1.2, 1], [-1.3, -0.7], [0.7, 1.8]].map(([dx, dz]) => ({ x: fire[0] + dx, z: fire[1] + dz, r: WALKER_RADIUS })),
  ]
}

/** The children's play ground: where the group plays, and how far it roams. */
export interface PlayGround {
  x: number
  z: number
  radius: number
  /** Distance from the ground's RIM to the nearest adult station. The hearing
   *  rule holds when this is at least the hearing radius. */
  clearance: number
  /** Fraction of the ground a child can actually stand on, 0..1; 1 when the
   *  caller gave no collider predicate. */
  openness: number
  /** Fraction of the ground with a building's centre within `FABRIC_REACH`, 0..1 — how
   *  much of the play spot stands AGAINST the settlement rather than out on the
   *  bare edge behind it (point 524). 1 when the caller named no fabric. */
  fabric: number
}

/** The smallest ground a game of tag is still a game on. Below this the group
 *  is a huddle, so the search stops shrinking here even if the separation is
 *  then short — and says so through `clearance` rather than pretending. */
export const MIN_PLAY_RADIUS = 4

/**
 * Room kept between the ground's far edge and the walkable rim, where the
 * ground's size leaves it, so a player can stand around the group and watch it
 * from ANY side. Walking past the rim
 * LEAVES the settlement (design.md §2), so a ground pushed hard against it
 * would put the spectator out of the village on half the bearings — and
 * watching is how the whole teaching is learned.
 */
export const SPECTATOR_MARGIN = 5

/**
 * How near a building's centre must stand for that patch of ground to count as being
 * AGAINST the settlement (point 524). Six metres is a village yard: at that
 * distance a hut fills a good part of the frame behind a child, while eight or
 * more let the outer half of a ground drift onto the bare plain and still score
 * full marks — measured against `verification/480-village-tag`, the frame that
 * showed one child on empty ground with the village out of shot.
 */
export const FABRIC_REACH = 6

/**
 * How much of the ground must stand against the fabric for it to rank first;
 * below it the search falls back (see `childPlayGround`). Half is the bar the
 * sparsest shipped plans can still clear; the ring and compound plans reach 0.9
 * and above.
 */
export const MIN_FABRIC = 0.5

/**
 * The least of a ground a child must actually be able to stand on. Openness was
 * only ever a SCORE term, which let a ground with perfect fabric win at 36 % —
 * mongo-village, seed 7, a disc whose middle lay two metres from the chief's
 * hut. That is the "ground you cannot see into" the placement rule was written
 * about (point 480's own evidence), so it is a floor now and not a preference,
 * ranked BESIDE `MIN_FABRIC` among the separated candidates, and never paid for
 * with separation: a settlement that offers no open separated ground keeps
 * its separation and reports the openness it had to accept.
 */
export const MIN_OPENNESS = 0.7

/**
 * The openness a ground needs where it gives up the fabric floor to stay in
 * call reach of the bank stage's stand (work-order 1245). Measured over 600
 * river layouts: at `MIN_OPENNESS` every one found such a ground, but the
 * children's motion gates failed in quarters squeezed between the last huts
 * (bambara@236333330 rescued a child, @9 shuffled 0.36 %); at 0.9 every one
 * still finds a ground in reach.
 */
export const REACH_OPENNESS = 0.9

/**
 * What the search is trading off among the grounds that keep their distance.
 * Standing against the village outweighs everything — a chase nobody can place
 * in a settlement teaches nothing — a clear ground outweighs a big one, and
 * SIZE is the lever that gives, because a smaller ground pulled in among the
 * huts reads as village life where a large one pushed out to the rim does not.
 */
const WEIGHT_FABRIC = 10
const WEIGHT_OPENNESS = 6
const WEIGHT_SIZE = 4

/** Metres between two candidate grounds in size and in distance from the
 *  centre; the bearings are a fixed fan, so their spacing grows outward. */
const SEARCH_STEP = 0.5

/**
 * Places the children's play ground: a disc that keeps the §13.4 hearing radius
 * (`minClearance`) between the children and every adult vignette — so a player
 * among the children is out of earshot of the adults and the other way round
 * (point 481.4) — and that STANDS AGAINST the settlement's built fabric, so the
 * chase is watched with the village behind it (point 524).
 *
 * Derived rather than hand-placed on purpose — the built fabric and the free
 * ground differ with each people's plan (design.md §4.5) and seed, and a
 * hard-coded corner would silently stop being a good one.
 *
 * WHAT GIVES, AND IN WHICH ORDER. The disc stays inside the walkable rim with a
 * spectator's margin around it where its size leaves room for one (a disc as
 * wide as the walkable radius sits centred); beyond that the search ranks
 * candidates:
 *  1. separated AND against the fabric AND open (`MIN_OPENNESS`), falling back
 *     to the best separated ground when that is against the fabric;
 *  2. against the fabric alone: the SEPARATION gives before the picture does
 *     (point 524.2), because children pushed out behind the rocks stop being
 *     village life at all. A caller that gets one of these back has two teaching
 *     voices inside one earshot and must tell them apart by other means;
 *  3. separated alone, then whatever the place allows.
 * Within ranks 1 and 3 the score below decides (rank 2 takes the highest
 * clearance first and scores only among equals), and SIZE is what it spends: the ground
 * SHRINKS (down to MIN_PLAY_RADIUS) to sit among the huts rather than reaching
 * out past the last of them. `clearance`, `openness` and `fabric` report what
 * was actually achieved, so a layout that cannot manage one of them fails a
 * test instead of quietly failing the player.
 */
export function childPlayGround(
  stations: ReadonlyArray<readonly [number, number]>,
  walkRadius: number,
  playRadius: number,
  minClearance = 0,
  options: {
    /** Whether a child may stand at a point — the settlement's own collider
     *  predicate. Given one, the search prefers OPEN ground among the bearings
     *  that are far enough away. It is not decoration: the first placement put
     *  the group behind a boulder line, where the chase read as two heads
     *  bobbing between rocks (verification/480-village-tag). Watching them is
     *  the whole teaching, so a ground you cannot see into is a bad ground. */
    free?: (x: number, z: number) => boolean
    /** The settlement's BUILT FABRIC: the ground positions of its dwellings and
     *  functional buildings. Given it, the search keeps the play ground against
     *  them (point 524). Left out, nothing is known and every ground counts as
     *  standing against the village. */
    fabric?: ReadonlyArray<readonly [number, number]>
    bearings?: number
    /** A point the ground should lie NEAR (work-order 1245 — the bank
     *  village's quarter lies BESIDE its bank stage, design.md §13.4): among
     *  the grounds that meet every floor, the best whose centre lies within
     *  `within` of it is preferred. Never bought with a floor. */
    near?: { x: number; z: number; within: number }
    /** A point the ground's CALLS must reach (work-order 1245 — the stand the
     *  bank stage is watched from): a ground whose far rim lies beyond `within`
     *  of it is taken only when no floor-keeping ground is in reach and no
     *  nearly clear one (`REACH_OPENNESS`) is in reach at the cost of the fabric
     *  floor, and then the nearest one is. The separation never gives way. */
    reach?: { x: number; z: number; within: number }
  } = {},
): PlayGround {
  const near = options.near ?? null
  const reach = options.reach ?? null
  const bearings = options.bearings ?? 64
  const rMax = Math.max(1, Math.min(playRadius, walkRadius))
  const rMin = Math.min(rMax, MIN_PLAY_RADIUS)
  const fabric = options.fabric
  /** The disc sampled the same way for both measures: middle, and three rings. */
  const sample = (x: number, z: number, r: number, hit: (sx: number, sz: number) => boolean): number => {
    let ok = hit(x, z) ? 1 : 0
    let n = 1
    for (const ring of [0.35, 0.7, 1]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        n++
        if (hit(x + Math.cos(a) * r * ring, z + Math.sin(a) * r * ring)) ok++
      }
    }
    return ok / n
  }
  /** Fraction of the disc a child could stand on; 1 when nothing is known. */
  const openness = (x: number, z: number, r: number): number => {
    const free = options.free
    return free ? sample(x, z, r, free) : 1
  }
  /** Fraction of the disc with a building centre within reach; 1 when nothing is known. */
  const nearFabric = (x: number, z: number): boolean => {
    if (!fabric) return true
    for (const [bx, bz] of fabric) {
      const dx = bx - x
      const dz = bz - z
      // Reject the surrounding square before testing the exact radial reach.
      if (Math.abs(dx) <= FABRIC_REACH && Math.abs(dz) <= FABRIC_REACH && Math.hypot(dx, dz) <= FABRIC_REACH) {
        return true
      }
    }
    return false
  }
  const fabricAt = (x: number, z: number, r: number): number =>
    fabric ? sample(x, z, r, nearFabric) : 1
  const measure = (x: number, z: number, r: number, clearance: number): PlayGround => ({
    x,
    z,
    radius: r,
    clearance,
    openness: openness(x, z, r),
    fabric: fabricAt(x, z, r),
  })
  const score = (g: PlayGround): number =>
    g.fabric * WEIGHT_FABRIC + g.openness * WEIGHT_OPENNESS + (g.radius / rMax) * WEIGHT_SIZE

  /**
   * Every candidate disc, largest first and out at the rim first, with the
   * distance to the nearest adult station already worked out. The clearance is
   * the CHEAP half — it needs no colliders — so the ranks below filter on it
   * before anything is sampled.
   */
  const eachCandidate = (visit: (x: number, z: number, r: number, clearance: number) => void): void => {
    for (let r = rMax; r >= rMin - 1e-9; r -= SEARCH_STEP) {
      // The whole ground stays inside the walkable area with a spectator's
      // margin around it: walking past the rim LEAVES the settlement, so a
      // ground pushed against it would put the watcher outside on half the
      // bearings.
      const rimDistance = Math.max(0, walkRadius - r - SPECTATOR_MARGIN)
      for (let d = rimDistance; d >= -1e-9; d -= SEARCH_STEP) {
        // At the centre every bearing is the same point.
        const fan = d < 1e-9 ? 1 : bearings
        for (let k = 0; k < fan; k++) {
          const a = (k / bearings) * Math.PI * 2
          const x = Math.cos(a) * d
          const z = Math.sin(a) * d
          let nearest = Infinity
          for (const [sx, sz] of stations) nearest = Math.min(nearest, Math.hypot(x - sx, z - sz))
          visit(x, z, r, nearest - r)
        }
      }
    }
  }

  // Rank 1: far enough from the adults, standing against the village AND open
  // enough to play on. Only the candidates that already clear the cheap half are
  // ever sampled. The pick
  // is held in an object rather than a `let`, because the assignment happens
  // inside the visitor and a captured `let` keeps its initial narrowing.
  //
  // Several picks are kept, and the order between them is the rule: the best
  // ground that meets BOTH floors wins, and only where the settlement offers no
  // such ground does the openness floor give way — never the separation, which
  // is what the whole placement exists for.
  //
  // The `near` and `reach` points are PREFERENCES inside this rank only
  // (work-order 1245): no floor is given up for `near`; for `reach` only the
  // fabric floor is, and only for a nearly clear ground (`openInReach`).
  const picked: {
    best: PlayGround | null
    both: PlayGround | null
    near: PlayGround | null
    inReach: PlayGround | null
    nearInReach: PlayGround | null
    openInReach: PlayGround | null
    nearest: PlayGround | null
    nearestReach: number
  } = { best: null, both: null, near: null, inReach: null, nearInReach: null, openInReach: null, nearest: null, nearestReach: Infinity }
  /** How far a ground's far rim lies from the reach point. */
  const rimFrom = (g: { x: number; z: number; radius: number }) => (reach ? Math.hypot(g.x - reach.x, g.z - reach.z) + g.radius : 0)
  eachCandidate((x, z, r, clearance) => {
    if (clearance < minClearance) return
    const here = measure(x, z, r, clearance)
    if (!picked.best || score(here) > score(picked.best)) picked.best = here
    // In reach of the stage's stand, the FABRIC floor gives way before the
    // call does (work-order 1245): the bank village's ground lies beside its
    // bank stage (design.md §13.4). Separation still holds, and the ground has
    // to be nearly clear (`REACH_OPENNESS`), not merely open enough.
    if (reach && here.openness >= REACH_OPENNESS && rimFrom(here) <= reach.within &&
      (!picked.openInReach || score(here) > score(picked.openInReach))) picked.openInReach = here
    if (here.fabric < MIN_FABRIC || here.openness < MIN_OPENNESS) return
    if (!picked.both || score(here) > score(picked.both)) picked.both = here
    if (near && Math.hypot(x - near.x, z - near.z) <= near.within && (!picked.near || score(here) > score(picked.near))) picked.near = here
    if (reach) {
      const rim = rimFrom(here)
      if (rim <= reach.within && (!picked.inReach || score(here) > score(picked.inReach))) picked.inReach = here
      if (rim <= reach.within && near && Math.hypot(x - near.x, z - near.z) <= near.within &&
        (!picked.nearInReach || score(here) > score(picked.nearInReach))) picked.nearInReach = here
      if (rim < picked.nearestReach) {
        picked.nearest = here
        picked.nearestReach = rim
      }
    }
  })
  // Beside the stage and in reach of its stand; else in reach; else a nearly
  // clear ground in reach without the fabric floor; else the nearest to the
  // stand — all but that third among the grounds that keep every floor.
  const preferred = picked.near ?? picked.both
  if (preferred && (!reach || rimFrom(preferred) <= reach.within)) return preferred
  // A ground both beside the stage and in reach beats one merely in reach.
  if (picked.nearInReach) return picked.nearInReach
  if (picked.inReach) return picked.inReach
  if (picked.openInReach) return picked.openInReach
  if (picked.nearest) return picked.nearest
  const separated = picked.best
  if (separated && separated.fabric >= MIN_FABRIC) return separated

  // Rank 2: the best-scoring separated ground does not stand against the
  // village (a lower-scoring separated one might; it is not looked for), so the SEPARATION
  // gives (point 524.2) — and gives as little as it must. Walked in order of
  // clearance, the first ground that stands against the fabric is the one that
  // loses the least, and only the equally-clear ones after it are weighed. The
  // whole set is only laid out HERE, on the path that needs it sorted.
  const candidates: Array<{ x: number; z: number; r: number; clearance: number }> = []
  eachCandidate((x, z, r, clearance) => void candidates.push({ x, z, r, clearance }))
  candidates.sort((a, b) => b.clearance - a.clearance)
  let fallback: PlayGround | null = null
  let lastResort: PlayGround | null = null
  for (const c of candidates) {
    if (fallback && c.clearance < fallback.clearance - 1e-9) break
    const here = measure(c.x, c.z, c.r, c.clearance)
    lastResort ??= here
    if (here.fabric < MIN_FABRIC) continue
    if (!fallback || score(here) > score(fallback)) fallback = here
  }
  if (fallback) return fallback

  // Rank 3: nothing here stands against the fabric at all — take the separation
  // if the place allows one, else the clearest ground there is, and REPORT it.
  return (
    separated ??
    lastResort ?? { x: 0, z: 0, radius: rMax, clearance: -Infinity, openness: 0, fabric: 0 }
  )
}
