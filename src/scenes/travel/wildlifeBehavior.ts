// Pure helpers for the travel-view wildlife simulation (design.md §19). Kept out
// of Wildlife.tsx so the direction/geometry maths can be unit-tested without a
// browser (the RAF-driven behaviour itself is covered by the Playwright suites).

import type { RegionId } from '../../world/geo'
import { vultureLandedBox, vultureLandedCorners } from '../../render/vultureShape'
import { nileFloodAt, okavangoFloodAt } from '../../systems/season'
import { NATURAL_SITES } from '../../world/data/landmarks'
import { crocodileHabitatAt } from '../../world/crocodileHabitat'

// Heading convention across the wildlife sim: a heading `h` points in the
// direction `(sin h, cos h)` in world (x, z), so `Math.atan2(dx, dz)` yields the
// heading toward an offset `(dx, dz)`.

/**
 * Escape heading away from every threat within `radius` (a threat closer than
 * 1e-4 has no direction and is skipped), distance-weighted and summed (closer
 * threats pull harder). Returns `null` when no threat is in range.
 *
 * Summing over all nearby threats — rather than fleeing only the single nearest —
 * avoids the ~90° frame-to-frame swaps of a nearest-threat pick when two
 * elephants straddle the prey: the summed field varies continuously as the
 * animal moves (design.md §19). Near-symmetric fields can still flip, which
 * committedFleeHeading damps.
 */
export function fleeHeading(
  x: number,
  z: number,
  threats: ReadonlyArray<readonly [number, number]>,
  radius: number,
): number | null {
  let rx = 0
  let rz = 0
  let inRange = false
  let nearHeading = 0
  let nearD = Infinity
  for (const [tx, tz] of threats) {
    const dx = x - tx
    const dz = z - tz
    const d = Math.hypot(dx, dz)
    if (d >= radius || d < 1e-4) continue
    inRange = true
    const w = (radius - d) / radius // stronger the closer the threat
    rx += (dx / d) * w
    rz += (dz / d) * w
    if (d < nearD) {
      nearD = d
      nearHeading = Math.atan2(dx, dz)
    }
  }
  if (!inRange) return null
  const m = Math.hypot(rx, rz)
  // Degenerate case (threats cancel out, e.g. one on each side exactly): fall
  // back to fleeing the single nearest so the animal still bolts rather than
  // freezing between them.
  if (m < 1e-3) return nearHeading
  return Math.atan2(rx, rz)
}

/** Player shyness (design.md §19): the weapon-strength bar at or above which
 *  an ADULT stands its ground against the traveller. The giraffe's 1.5 sits
 *  exactly on it — a lion-killing kick is nothing to flee a human over —
 *  and the lioness's 2.0 (balance.parentDefense.preyWeapon) is above it;
 *  everything weaker bolts. */
export const PLAYER_SHY_STRONG_WEAPON = 1.5

/**
 * Whether an animal flees the traveller's bird's-eye figure (design.md §19):
 * the weak/prey tier flees as adults — read from the §14.1-aligned weapon
 * table (balance.parentDefense.preyWeapon, the same ranking the defence
 * matrix uses) — and so does ANY juvenile (calf, foal, chick, cub),
 * vulnerable whatever its species' adult rank. Apex/strong adults never
 * flee: cheetah, leopard, hyena, the elephant and the armoured crocodile have
 * no weapon entry, and the lion's 2.0 and the giraffe's 1.5 reach the strong
 * bar. The adult plover keeps the broken-wing lure
 * (point 145b) as its own answer to the approaching traveller, and the
 * flamingo — the one weak bird with no weapon entry — flies off. The flee is
 * cosmetic shyness only: the player-collision resolution stays
 * consequence-free and §19.3's walk-into-a-predator attack is untouched.
 */
export function fleesFromPlayer(
  species: string,
  isJuvenile: boolean,
  preyWeapon: Record<string, number>,
): boolean {
  if (isJuvenile) return true
  if (species === 'flamingo') return true // the weak wader — it takes to the air
  const weapon = preyWeapon[species]
  if (weapon === undefined) return false // cheetah/leopard/hyena/elephant/crocodile/plover: no entry
  return weapon < PLAYER_SHY_STRONG_WEAPON
}

/** The set of scripted §19.8 drama / hunt states an animal can be in. A set
 *  flag (defined, or true for the boolean flags) means the animal is CLAIMED by
 *  that drama and its movement is owned by the drama's own logic — not free to
 *  be redirected. */
export interface DramaState {
  caught?: number // seized by a predator (lion or crocodile grip) — thrashing
  fireTrapped?: number // pinned by the grass-fire line (point 145a)
  inWater?: number // struggling in open water (the drowning drama)
  rescued?: boolean // pulled out, walking back to the bank beside the parent
  mired?: number // stuck at the drying waterhole (point 123)
  crossing?: unknown // purposefully swimming a river/lake (point 192)
  vigil?: unknown // mourning over a fallen calf/herd-mate (point 121/126)
  kick?: number // the parent defence strike (points 124/125)
  plungeTo?: unknown // rushing after a swept-over calf (waterfall grief)
  trampleTo?: unknown // charging the elephant that trampled its calf
  defending?: boolean // parent shield / charge / guard / wade for its calf
  fighting?: boolean // running an intraspecies fight/chase (point 264)
  dying?: unknown // an elder dying of old age (design.md §19.18) — it keeps to its decline
  isLionVictim?: boolean // the designated victim of the running lion hunt
  isHunted?: boolean // actively fleeing a predator this frame
}

/** Is this animal currently OWNED by a scripted §19.8 drama or a hunt (point
 *  252 priority ordering)? A predator/drama state must OUTRANK the point-238/239
 *  player-shy flee: an animal in any of these states keeps its drama behaviour
 *  regardless of the traveller's proximity (a hunted prey keeps fleeing the
 *  predator, a caught victim keeps struggling, a defending parent holds its
 *  shield). Only an idle/roaming/grazing animal — none of these flags set — is
 *  free to shy from the player. Broader than `claimedByAnotherDrama` (which
 *  gates the fresh-victim scans): it also covers the surrender/grief drives
 *  (vigil, plunge, trample), the defence strike (kick), the rescue/defence
 *  drives and the being-hunted flee, exactly the states that must beat the player-shy flee. */
export function isInDrama(f: DramaState): boolean {
  return (
    f.caught !== undefined ||
    f.fireTrapped !== undefined ||
    f.inWater !== undefined ||
    f.rescued === true ||
    f.mired !== undefined ||
    f.crossing !== undefined ||
    f.vigil !== undefined ||
    f.kick !== undefined ||
    f.plungeTo !== undefined ||
    f.trampleTo !== undefined ||
    f.defending === true ||
    f.fighting === true ||
    f.dying !== undefined ||
    f.isLionVictim === true ||
    f.isHunted === true
  )
}

/** Whether an animal flees the traveller RIGHT NOW (point 252): the point-238/239
 *  player shyness (`fleesFromPlayer`) applies ONLY to an idle/roaming/grazing
 *  animal — an animal already in a hunt/drama state (`isInDrama`) IGNORES the
 *  player-shy flee for that drama's whole duration, so a running hunt or drama
 *  is never pre-empted by the player wandering near (predator > player-flee >
 *  idle). */
export function fleesPlayerNow(
  species: string,
  isJuvenile: boolean,
  preyWeapon: Record<string, number>,
  drama: DramaState,
): boolean {
  return fleesFromPlayer(species, isJuvenile, preyWeapon) && !isInDrama(drama)
}

/**
 * The drink-errand exemption from the player-shy flee, NARROWED (point 247).
 * The old blanket rule ("any animal with a drink target never shies") existed
 * to protect the staged §19.16 bank dramas — but it also made a PLAIN drinking
 * juvenile ignore the traveller standing over it (the reported bug). The
 * exemption now keeps exactly what it was for:
 * - a STAGED BANK VICTIM — a crocodile's current lunge target, or a drinker
 *   whose bank spot lies inside a lurking crocodile's strike radius (the
 *   imminent-ambush window; fleeing there would starve the drama) — never
 *   shies, juvenile or adult (the mired/caught calves are already covered by
 *   the isInDrama gate);
 * - an ADULT keeps its whole bank errand (the walk-to-water/drink/walk-back
 *   cycle is its own deliberate behaviour, and a standing drinker stays the
 *   ambush's surest catch beside the point-275 waterline trigger);
 * - a plain drinking JUVENILE is NOT exempt — it bolts from the close
 *   traveller like any calf.
 */
export function drinkExemptFromPlayerShy(
  isJuvenile: boolean,
  drinking: boolean,
  stagedBankVictim: boolean,
): boolean {
  if (!drinking) return false
  if (stagedBankVictim) return true
  return !isJuvenile
}

/** Which threat source won the flee arbitration (point 252). The DRAMA and
 *  PREDATOR-flee cases yield no source here: a drama owns its animal's whole
 *  movement, and the predator flee runs its own urgency-scaled block — the
 *  resolver never returns the player source for them (a predator-fleeing prey
 *  may still get the elephant dart), so the player-shy flee can never pre-empt
 *  them. */
export type FleeThreatSource = 'elephant' | 'player'

/** The animal-side state the flee arbitration reads (point 252). */
export interface FleeArbitrationState {
  species: string
  isJuvenile: boolean
  /** The §14.1-aligned weapon table (balance.parentDefense.preyWeapon). */
  preyWeapon: Record<string, number>
  /** The FULL co-active drama/hunt state — every flag, so no drama can slip
   *  past the gate through an incomplete hand-built object. */
  drama: DramaState
  /** Mid drink/bathe bank errand (a.drink set). */
  drinking: boolean
  /** Bound into a staged §19.16 bank drama (see drinkExemptFromPlayerShy). */
  stagedBankVictim: boolean
}

/**
 * THE arbitration point for a free animal's flee target (point 252): ONE
 * resolver ranks every co-active threat instead of scattered checks, so the
 * held dodge heading is chosen consistently. Priority, high to low:
 * 1. Any scripted §19.8 drama — handled BEFORE this resolver (familyHeld owns
 *    the movement); the drama gate inside fleesPlayerNow is the structural
 *    backstop should a drama flag ever reach here.
 * 2. The predator flee — its own block moves the animal; it reaches this
 *    resolver flagged `isHunted`, which silences the player-shy flee while
 *    the elephant dart below stays live (a prey boxed between lion and herd
 *    still darts).
 * 3. The last-moment elephant dart (`elephants` in `elephantRing`).
 * 4. The player-shy flee (`player` in `playerRing`) — only from an idle/
 *    graze/drink state per fleesPlayerNow and the narrowed drink exemption.
 * 5. Nothing (null): idle.
 * The winner's heading feeds the SAME held `dodgeHeading` (turnToward under
 * the caller's turn cap and hysteresis rings), so a hand-over between
 * sources — elephant dart ending into a player flight — turns smoothly and
 * can never flip-flop (the point-237 steady-escape rule ACROSS sources).
 */
export function resolveFleeTarget(
  x: number,
  z: number,
  s: FleeArbitrationState,
  elephants: ReadonlyArray<readonly [number, number]>,
  player: ReadonlyArray<readonly [number, number]>,
  elephantRing: number,
  playerRing: number,
): { source: FleeThreatSource; heading: number } | null {
  // The elephant dart: the top flee reflex — live even for a predator-fleeing
  // prey (the caller passes [] for species that never dart; familyHeld drama
  // animals are handled before this resolver).
  if (elephants.length > 0) {
    const e = fleeHeading(x, z, elephants, elephantRing)
    if (e !== null) return { source: 'elephant', heading: e }
  }
  // The player-shy flee: only from an idle state — a hunt/drama outranks it
  // (fleesPlayerNow), and the staged bank victims / adult drinkers keep
  // their errand (point 247).
  if (drinkExemptFromPlayerShy(s.isJuvenile, s.drinking, s.stagedBankVictim)) return null
  if (!fleesPlayerNow(s.species, s.isJuvenile, s.preyWeapon, s.drama)) return null
  const p = fleeHeading(x, z, player, playerRing)
  return p === null ? null : { source: 'player', heading: p }
}

/**
 * A crossing or swim-out yields to the player-shy flight (design.md §19.5 (c)):
 * a swim is ordinary behaviour, not a drama, so a traveller inside the shy ring
 * ends it and the animal flees — into the water where the escape leads there.
 * Every other drama flag still gates the flight exactly as resolveFleeTarget
 * does; only the crossing itself no longer counts as one here.
 */
export function crossingYieldsToFlight(
  x: number,
  z: number,
  s: FleeArbitrationState,
  player: ReadonlyArray<readonly [number, number]>,
  playerRing: number,
): boolean {
  const free = { ...s, drama: { ...s.drama, crossing: undefined } }
  return resolveFleeTarget(x, z, free, [], player, 0, playerRing) !== null
}

/**
 * One frame of the crossing mover (points 192/312, invariant I4). The swim
 * steps straight for its bank target at `pace`; it ends when the animal stands
 * on land near the target, when it has ARRIVED (within `arriveUnits` — it is
 * then set onto the target, a bank point, so a target whose waterline lies a
 * hair before it cannot stall the swim; the caller grounds an arrival that is
 * still wet, like the deadline), or at the resolve deadline. A target at the
 * animal's own position therefore resolves on the first frame. The old
 * mover skipped every step once within 0.05 of the target but needed land
 * under the body to end — a calf 0.04 short of its bank swam in place for the
 * whole deadline, and the crossing held off its flight from the traveller.
 */
export function crossingStep(
  x: number,
  z: number,
  c: { tx: number; tz: number; time: number },
  dt: number,
  pace: number,
  onLandAt: (x: number, z: number) => boolean,
  resolveSeconds: number,
  arriveUnits: number,
  landUnits = 0.6,
): { x: number; z: number; time: number; end: null | 'landed' | 'arrived' | 'deadline' } {
  const time = c.time + dt
  const dx = c.tx - x
  const dz = c.tz - z
  const d = Math.hypot(dx, dz)
  const stepLen = Math.min(d, pace * dt)
  const nx = d > 0 ? x + (dx / d) * stepLen : x
  const nz = d > 0 ? z + (dz / d) * stepLen : z
  const left = d - stepLen
  if (left <= arriveUnits) return { x: c.tx, z: c.tz, time, end: 'arrived' }
  if (onLandAt(nx, nz) && left < landUnits) return { x: nx, z: nz, time, end: 'landed' }
  if (time > resolveSeconds) return { x: nx, z: nz, time, end: 'deadline' }
  return { x: nx, z: nz, time, end: null }
}

/**
 * Blocking station for a parent whose calf is being run down by a predator
 * (design.md §19): the parent keeps itself between the hunter and its young,
 * at a point `offset` from the calf toward the predator — a living shield on
 * the escape line, so a closing hunter reaches the parent first and takes it
 * in the calf's place. Returns the heading toward that station, or `null`
 * when already on it (the caller holds and faces the hunter down). Also
 * `null` in the degenerate case of the predator standing on the calf — the
 * catch resolution owns that contact.
 */
export function blockHeading(
  x: number,
  z: number,
  calfX: number,
  calfZ: number,
  predX: number,
  predZ: number,
  offset: number,
): number | null {
  const adx = predX - calfX
  const adz = predZ - calfZ
  const ad = Math.hypot(adx, adz)
  if (ad < 1e-4) return null
  const dx = calfX + (adx / ad) * offset - x
  const dz = calfZ + (adz / ad) * offset - z
  if (Math.hypot(dx, dz) < 0.3) return null
  return Math.atan2(dx, dz)
}

/**
 * Water-crossing target (point 192 — the user's water-rule revision: animals
 * may purposefully CROSS a river/lake, they just never spawn or idle in it;
 * the ocean stays absolute). Probes `step`-unit strides (default 1) along
 * `heading`: every wet step must be RIVER/LAKE water ('water', never 'ocean'),
 * and the first LAND cell within `maxUnits` becomes the crossing target. Ocean
 * anywhere on the line, or no land within reach, returns null — no crossing.
 */
export function crossingTarget(
  x: number,
  z: number,
  heading: number,
  maxUnits: number,
  terrainTypeAt: (x: number, z: number) => string,
  step = 1,
): { tx: number; tz: number } | null {
  const sx = Math.sin(heading) * step
  const sz = Math.cos(heading) * step
  for (let i = 1; i * step <= maxUnits; i++) {
    const px = x + sx * i
    const pz = z + sz * i
    const t = terrainTypeAt(px, pz)
    if (t === 'ocean') return null
    if (t !== 'water') return { tx: px, tz: pz } // the far bank
  }
  return null
}

/**
 * A flight's blocked predicate (design.md §19.5, point 312): the OCEAN only.
 * Animals are water-shy, not water-barred — a flight (predator, elephant,
 * traveller) that meets a river or lake goes IN rather than sliding along the
 * bank; the along-shore deflection is for the world's sea edge alone.
 */
export function flightBlocked(terrainType: string): boolean {
  return terrainType === 'ocean'
}

/**
 * One flight step (point 312): deflectedStep against the ocean edge only, so a
 * heading into river/lake water is taken straight while the same heading at a
 * coast is still turned along the shore.
 */
export function fleeWaterStep(
  x: number,
  z: number,
  heading: number,
  dist: number,
  terrainTypeAt: (x: number, z: number) => string,
  lookahead = 0.8,
): { x: number; z: number; heading: number; moved: boolean } {
  return deflectedStep(x, z, heading, dist, (px, pz) => flightBlocked(terrainTypeAt(px, pz)), lookahead)
}

/**
 * The hunted calf's flight step (design.md §19.5): calfFleeStep against the
 * OCEAN only, so a chase victim heading into a river or lake goes straight in
 * instead of fanning along the bank; the corridor/dead-end fallback of
 * calfFleeStep now serves the sea edge alone.
 */
export function chaseFleeStep(
  cx: number,
  cz: number,
  hunterX: number,
  hunterZ: number,
  dist: number,
  terrainTypeAt: (x: number, z: number) => string,
  lookahead = 0.8,
  corridor?: number,
): { x: number; z: number; heading: number; moved: boolean; corridor?: number } {
  return calfFleeStep(
    cx, cz, hunterX, hunterZ, dist,
    (px, pz) => flightBlocked(terrainTypeAt(px, pz)),
    lookahead, corridor,
  )
}

/**
 * A running pace through river/lake water (design.md §19.5): braked to the
 * seasonal swim pace in the water, unchanged on land. Shared by the fleeing
 * victim and its hunter so a swim neither outruns nor is overrun by pace alone.
 */
export function swimBrakedPace(speed: number, terrainType: string, swimPace: number): number {
  return terrainType === 'water' ? Math.min(speed, swimPace) : speed
}

/**
 * The far-bank resolution of a hunt (design.md §19.5): a victim that swam
 * during the chase and stands on dry land ACROSS the water from its entry spot
 * has escaped — the chase ends there instead of resuming on the far side. A
 * landing back on the entry bank (the line to the entry spot stays dry) keeps
 * the chase going.
 */
export function chaseSwimEscaped(
  entry: { x: number; z: number } | undefined,
  x: number,
  z: number,
  terrainTypeAt: (x: number, z: number) => string,
): boolean {
  if (!entry) return false
  const here = terrainTypeAt(x, z)
  if (here === 'water' || here === 'ocean') return false
  // Probes at most 0.2 units apart find every channel at least a quarter unit
  // wide (a line crossing a channel runs through at least its width); a river's
  // half-width is RIVER_WIDTH_DEG (calibratable, about 2.7 units at the default
  // widthFactor), and lakes are wider still.
  const n = Math.max(5, Math.ceil(Math.hypot(x - entry.x, z - entry.z) / 0.2))
  for (let i = 1; i < n; i++) {
    const f = i / n
    if (terrainTypeAt(entry.x + (x - entry.x) * f, entry.z + (z - entry.z) * f) === 'water') return true
  }
  return false
}

/**
 * The roaming crossing decision (point 192, kept by point 312): a ROAMING
 * mover blocked by water crosses only when the readiness roll passes
 * (`roll < chance`) and the channel fits its swim width (`maxUnits`) — the
 * calibratable `balance.waterCross.*`. A flight never asks this.
 */
export function roamCrossing(
  roll: number,
  chance: number,
  x: number,
  z: number,
  heading: number,
  maxUnits: number,
  terrainTypeAt: (x: number, z: number) => string,
  step = 1,
): { tx: number; tz: number } | null {
  if (!(roll < chance)) return null
  return crossingTarget(x, z, heading, maxUnits, terrainTypeAt, step)
}

/**
 * The herd's crossing roll for one drink window (point 1527): one value in
 * [0, 1) per herd (`groupKey`, its birth chunk + species) and window, so every
 * member standing at the bank in that window shares the decision and the herd
 * crosses together rather than one animal at a time.
 */
export function herdCrossingRoll(groupKey: string, window: number): number {
  let h = 0x811c9dc5
  const s = `${groupKey}#${window}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

/**
 * The drink-walk crossing (point 1527): a grazer standing at its drink bank
 * (`bankX/bankZ`, reached from its anchor `x/z`) is the herd mover's "near
 * water" moment. It asks roamCrossing on the line anchor → bank, probed from
 * the bank in half-unit strides, so only a channel right at that bank — never
 * water further off — can be crossed.
 */
export function drinkBankCrossing(
  roll: number,
  chance: number,
  x: number,
  z: number,
  bankX: number,
  bankZ: number,
  maxUnits: number,
  terrainTypeAt: (x: number, z: number) => string,
): { tx: number; tz: number } | null {
  const dx = bankX - x
  const dz = bankZ - z
  if (Math.hypot(dx, dz) < 1e-3) return null
  if (!(roll < chance)) return null // cheap first: the probe below samples terrain
  const heading = Math.atan2(dx, dz)
  // The first half-unit stride must already be wet: a bank that is not at the
  // water has no channel to cross.
  if (terrainTypeAt(bankX + Math.sin(heading) * 0.5, bankZ + Math.cos(heading) * 0.5) !== 'water') return null
  return roamCrossing(roll, chance, bankX, bankZ, heading, maxUnits, terrainTypeAt, 0.5)
}

/**
 * The NEAREST bank for an animal left on river/lake water (point 312): rays in
 * `rays` directions advance together ring by ring in `step` strides, and the
 * first dry cell any of them reaches is the target — the nearest bank these
 * discrete probes find, reached in a straight line. A ray that meets the ocean is
 * dropped (the sea is never swum). `null` when nothing is within `maxUnits`:
 * the caller grounds the animal instead (invariant I4).
 */
export function nearestBankTarget(
  x: number,
  z: number,
  terrainTypeAt: (x: number, z: number) => string,
  maxUnits: number,
  rays = 16,
  step = 0.5,
): { tx: number; tz: number } | null {
  const open = new Array<boolean>(rays).fill(true)
  for (let i = 1; i * step <= maxUnits; i++) {
    const r = i * step
    for (let k = 0; k < rays; k++) {
      if (!open[k]) continue
      const h = (k / rays) * Math.PI * 2
      const px = x + Math.sin(h) * r
      const pz = z + Math.cos(h) * r
      const t = terrainTypeAt(px, pz)
      if (t === 'ocean') open[k] = false
      else if (t !== 'water') return { tx: px, tz: pz }
    }
  }
  return null
}

/** A threat a swim-out bank must keep clear of: its position and the radius
 *  (trigger ring × balance.waterCross.fleeBankClearance) the landing must lie
 *  outside. */
export interface BankThreat {
  x: number
  z: number
  r: number
}

/**
 * The swim-out bank after a flight (the water-edge flee fix): the NEAREST bank
 * whose landing lies outside every threat's ring. The plain nearest bank sent
 * an animal that fled the traveller into a river straight back to the bank the
 * traveller stood on; it landed inside the shy ring, bolted into the water
 * again, and repeated that at the waterline — the reported jitter. With no
 * threat in play this is exactly nearestBankTarget (same rings, same ray
 * order). Where every bank in reach is threatened, the landing farthest
 * outside the rings wins. The caller stores the result as the crossing target,
 * so the choice is made once and held until the swim lands.
 */
export function safeBankTarget(
  x: number,
  z: number,
  terrainTypeAt: (x: number, z: number) => string,
  maxUnits: number,
  threats: ReadonlyArray<BankThreat>,
  rays = 16,
  step = 0.5,
): { tx: number; tz: number } | null {
  const open = new Array<boolean>(rays).fill(true)
  let fallback: { tx: number; tz: number; margin: number } | null = null
  for (let i = 1; i * step <= maxUnits; i++) {
    const r = i * step
    for (let k = 0; k < rays; k++) {
      if (!open[k]) continue
      const h = (k / rays) * Math.PI * 2
      const px = x + Math.sin(h) * r
      const pz = z + Math.cos(h) * r
      const t = terrainTypeAt(px, pz)
      if (t === 'ocean') open[k] = false
      else if (t !== 'water') {
        open[k] = false
        let margin = Infinity
        for (const th of threats) margin = Math.min(margin, Math.hypot(px - th.x, pz - th.z) - th.r)
        if (margin >= 0) return { tx: px, tz: pz }
        if (!fallback || margin > fallback.margin) fallback = { tx: px, tz: pz, margin }
      }
    }
  }
  return fallback ? { tx: fallback.tx, tz: fallback.tz } : null
}

/**
 * Why a free calf is on river/lake water (the water-edge flee fix). Only an
 * unintended step in — the gambol bout off the bank — is the §19.8 fall-in
 * that starts the struggle and the rescue. A calf in flight, on a crossing
 * swim, or swimming out of a chase went in on purpose (§19.5: under flight
 * there is no water restriction, and a juvenile returning to its parent
 * crosses on the same freedom). Classifying its flight swim as a fall-in
 * flipped it between struggling, rescued and fleeing every few frames.
 */
export function calfWaterCause(s: { inFlight: boolean; crossing: boolean; chaseSwim: boolean }): 'fall-in' | 'swim' {
  return s.inFlight || s.crossing || s.chaseSwim ? 'swim' : 'fall-in'
}

/**
 * A following calf whose step toward its parent meets river/lake water (the
 * water-edge flee fix). It swims across (§19.5) — unless the parent stands
 * inside a threat ring, the one it fled across the water: then it holds on its
 * own bank until the threat has gone, instead of swimming back into the ring,
 * bolting again, and shuttling across the river.
 */
export function calfFollowAcrossWater(
  parentX: number,
  parentZ: number,
  threats: ReadonlyArray<BankThreat>,
): 'swim' | 'hold' {
  for (const th of threats) if (Math.hypot(parentX - th.x, parentZ - th.z) < th.r) return 'hold'
  return 'swim'
}

/** Whether river/lake water lies on the straight line between two points,
 *  sampled every `step` units (the calf's bank hold asks this of the line to
 *  its parent, at any distance). */
export function waterBetween(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  terrainTypeAt: (x: number, z: number) => string,
  step = 1,
): boolean {
  const d = Math.hypot(bx - ax, bz - az)
  const n = Math.max(1, Math.ceil(d / step))
  for (let i = 0; i <= n; i++) {
    if (terrainTypeAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n) === 'water') return true
  }
  return false
}

/** The states under which a §19.8 water drama (or another scripted drive)
 *  owns an animal's position (point 312(d)) — keyed on the drama state, never
 *  on the species. */
export interface WaterOwnership {
  dead?: boolean
  inWater?: number
  mired?: number
  rescued?: boolean
  plungeTo?: unknown
  trampleTo?: unknown
  vigil?: unknown
  crossing?: unknown
  caught?: number
  /** A parent whose calf is in the water, mired or seized (wading/charging). */
  childInDrama?: boolean
}

/** Does a running drama own this animal, so no leave-the-water rule may pull
 *  it out (point 312(d))? */
export function waterDramaOwns(s: WaterOwnership): boolean {
  return (
    !!s.dead ||
    s.inWater !== undefined ||
    s.mired !== undefined ||
    !!s.rescued ||
    !!s.plungeTo ||
    !!s.trampleTo ||
    !!s.vigil ||
    s.crossing !== undefined ||
    s.caught !== undefined ||
    !!s.childInDrama
  )
}

/** How long after its last flight step an animal still counts as fleeing —
 *  bridges the backstop sweep's frame slicing, not a gameplay value. */
export const FLIGHT_GRACE_SECONDS = 0.5

export type WaterExit = 'none' | 'swim-to-bank' | 'setback'

/**
 * The §19.5 water backstop decision (point 312). A drama owner is left alone
 * everywhere. Otherwise the open ocean is the world's edge: anyone on it is
 * set back to land at once. River or lake water is shy, not barred: an
 * animal still in flight keeps swimming, and anyone else — idle, resting, a flight just ended —
 * swims for the nearest bank under its own power (never a snap onto land).
 */
export function waterExit(terrainType: string, dramaOwned: boolean, inFlight: boolean): WaterExit {
  if (dramaOwned) return 'none'
  if (terrainType === 'ocean') return 'setback'
  if (terrainType === 'water') return inFlight ? 'none' : 'swim-to-bank'
  return 'none'
}

/**
 * Guard engagement with release-on-recede (point 191). The passive gate
 * ("chasing lion within GUARD_RADIUS of my calf") kept a parent stationed on
 * the lion side of its calf while the hunter merely PASSED — and because the
 * calf follows its parent, the pair leapfrogged after the hunt to the kill
 * (the user's "foreign family chases the predator"). The guard now tracks the
 * closest approach seen (minSeen) and RELEASES once the lion has receded
 * `releaseSlack` past it — a passing hunter is guarded against only while it
 * closes in. Returns the updated minSeen (null = out of radius, reset).
 */
export function guardEngagement(
  d: number,
  minSeen: number | null,
  radius: number,
  releaseSlack = 0.8,
): { engaged: boolean; minSeen: number | null } {
  if (d >= radius) return { engaged: false, minSeen: null }
  const min = minSeen === null ? d : Math.min(minSeen, d)
  return { engaged: d <= min + releaseSlack, minSeen: min }
}

/**
 * Target for a parent whose calf was trampled (design.md §19): it throws itself
 * before the feet of the nearest LIVING elephant and lets itself be trampled
 * too. Returns that elephant's position AND its heading of travel (point 259 —
 * the caller aims at the elephant's FRONT), or `null` when none is left — the
 * caller then ends the grief instead of charging a target that can no longer
 * trample it (a drive with no resolution is a stuck animal).
 *
 * The nearest LIVE position is picked each frame rather than the calf's death spot:
 * the elephant walks on, and the parent means to reach its feet, not the patch
 * of ground where its calf fell.
 */
export function griefTarget(
  x: number,
  z: number,
  elephants: ReadonlyArray<{ x: number; z: number; dead?: boolean; heading?: number }>,
): { x: number; z: number; heading: number } | null {
  let best: { x: number; z: number; heading: number } | null = null
  let bestD = Infinity
  for (const e of elephants) {
    if (e.dead) continue
    const d = Math.hypot(e.x - x, e.z - z)
    if (d < bestD) {
      bestD = d
      best = { x: e.x, z: e.z, heading: e.heading ?? 0 }
    }
  }
  return best
}

/**
 * A point `reach` ahead of an elephant along its heading (design.md §19.8,
 * point 259). A grieving parent must reach the elephant's FRONT to be crushed:
 * with the parent standing ahead along the heading `(sin h, cos h)`, an elephant
 * that keeps walking forward is travelling TOWARD the parent, so the direction
 * condition (`trampleKills`) holds and it goes under the feet. A parent that only
 * reaches the flank or rear is NOT trampled and keeps re-aiming at the front.
 */
export function frontInterceptTarget(
  elephantX: number,
  elephantZ: number,
  heading: number,
  reach: number,
): { x: number; z: number } {
  return { x: elephantX + Math.sin(heading) * reach, z: elephantZ + Math.cos(heading) * reach }
}

/**
 * Deflect one animal's per-frame step so it SLIDES AROUND an elephant's body
 * instead of walking through it (design.md §19.5, point 261). An elephant is a
 * solid obstacle to every other animal's LOCOMOTION (except an animal it is
 * about to trample — elephantWouldTrample's exemption): a step from `(fromX,fromZ)`
 * to `(toX,toZ)` whose straight path would enter the body circle
 * `(obstX,obstZ,radius)` is redirected to the circle's tangent — the returned
 * end point is never inside the circle and always keeps moving forward along the
 * surface (never a dead stop, even for a shot aimed straight at the centre), so
 * the mover rounds the body toward its goal. A step that never touches the
 * circle is returned unchanged.
 *
 * The collider guards only the mover's OWN step (radius = the elephant body
 * radius, no self-radius added) so a deflected animal rests AT the body edge —
 * still inside the wider §19.5 trample reach. It therefore never blocks the
 * designed contacts: the elephant may still step over a pinned animal to
 * trample it, and a grief parent rounds the body to the front and is crushed
 * there (points 259/261). It is not applied to the elephant itself.
 */
export function deflectAroundCircle(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  obstX: number,
  obstZ: number,
  radius: number,
): [number, number] {
  const mx = toX - fromX
  const mz = toZ - fromZ
  const segLen = Math.hypot(mx, mz)
  const fdx = fromX - obstX
  const fdz = fromZ - obstZ
  const fromDist = Math.hypot(fdx, fdz)
  // Closest approach of the step segment to the body centre. If it stays outside
  // the circle the straight step is free — the common case (no elephant in the
  // way) returns untouched.
  let closest2: number
  if (segLen < 1e-9) {
    closest2 = fromDist * fromDist
  } else {
    let tc = -(fdx * mx + fdz * mz) / (segLen * segLen)
    tc = Math.max(0, Math.min(1, tc))
    const px = fromX + mx * tc - obstX
    const pz = fromZ + mz * tc - obstZ
    closest2 = px * px + pz * pz
  }
  if (closest2 >= radius * radius) return [toX, toZ]
  // The step enters the body: slide along the surface instead. Anchor on the
  // boundary at the side the mover approaches FROM, then advance tangentially by
  // the intended step length toward `to`. A centre-aimed shot (no radial side)
  // falls back to the reverse of the motion, then a fixed axis, so it still
  // picks a tangent and slides rather than stalling.
  let rx: number
  let rz: number
  if (fromDist > 1e-6) {
    rx = fdx / fromDist
    rz = fdz / fromDist
  } else if (segLen > 1e-6) {
    rx = -mx / segLen
    rz = -mz / segLen
  } else {
    rx = 1
    rz = 0
  }
  // The two surface tangents; take the one that carries the mover toward `to`.
  const t1x = -rz
  const t1z = rx
  const dirx = segLen > 1e-6 ? mx / segLen : t1x
  const dirz = segLen > 1e-6 ? mz / segLen : t1z
  const useFirst = t1x * dirx + t1z * dirz >= 0
  const tx = useFirst ? t1x : -t1x
  const tz = useFirst ? t1z : -t1z
  let ex = obstX + rx * radius + tx * segLen
  let ez = obstZ + rz * radius + tz * segLen
  // Guarantee the result rests outside the body against round-off: push it
  // back out to the edge radially if needed.
  const edx = ex - obstX
  const edz = ez - obstZ
  const ed = Math.hypot(edx, edz)
  if (ed < radius) {
    if (ed < 1e-6) {
      ex = obstX + rx * radius
      ez = obstZ + rz * radius
    } else {
      ex = obstX + (edx / ed) * radius
      ez = obstZ + (edz / ed) * radius
    }
  }
  return [ex, ez]
}

/**
 * The trample direction condition (design.md §19.5, point 259): an animal caught
 * in the §19.5 elephant-overlap exception is killed ONLY when the elephant is
 * actively moving with a positive component TOWARD it — its per-frame movement
 * vector `(velX, velZ)` has `dot(vel, victim − elephant) > 0` and a magnitude
 * above `speedEps`. Consequences: a STANDING elephant (near-zero velocity) that
 * another animal walks into does NOT kill it, and an animal that runs into an
 * elephant FROM BEHIND (behind its heading of travel, dot < 0) is NOT killed.
 * Only an elephant driving into/over the animal tramples it; the §19.5
 * body-separation parts a harmless overlap otherwise. Boundary: dot = 0 (a
 * purely lateral pass) does not kill.
 */
export function trampleKills(
  velX: number,
  velZ: number,
  elephantX: number,
  elephantZ: number,
  victimX: number,
  victimZ: number,
  speedEps = 1e-4,
): boolean {
  if (Math.hypot(velX, velZ) <= speedEps) return false
  return velX * (victimX - elephantX) + velZ * (victimZ - elephantZ) > 0
}

/**
 * Whether an elephant would trample an animal THIS step (design.md §19.5,
 * points 259/261/263): the animal is within `trampleRadius` of the elephant AND
 * the `trampleKills` direction condition holds (the elephant is moving toward
 * it). This is the SINGLE predicate shared by the trample-kill site and the
 * body-collider exemption: the point-261 body collider must NOT slide a free
 * animal AROUND the body when the elephant is bearing down on it, because that
 * lateral deflection turns the elephant→victim vector perpendicular to the
 * elephant's velocity (dot → 0) and the point-259 directional trample can never
 * fire — the elephant would trample nothing, no stain is laid and the §19.8
 * calf-trample grief chain never starts. The collider therefore EXEMPTS an
 * animal this predicate flags for that elephant (the step lands, the trample
 * catches it); an animal near a NON-trampling elephant (stationary, or not
 * moving toward it) still slides around the body (no walk-through).
 */
export function elephantWouldTrample(
  velX: number,
  velZ: number,
  elephantX: number,
  elephantZ: number,
  victimX: number,
  victimZ: number,
  trampleRadius: number,
  speedEps = 1e-4,
): boolean {
  if (Math.hypot(victimX - elephantX, victimZ - elephantZ) >= trampleRadius) return false
  return trampleKills(velX, velZ, elephantX, elephantZ, victimX, victimZ, speedEps)
}

/**
 * Playful gambolling of a herd calf (design.md §19): on a per-calf cycle the
 * calf breaks into a short bout of scampering hops around its parent. Returns
 * the bout's current heading and hop height (0..1), or `null` outside a bout.
 * Deterministic in (t, phase), so a calf's bouts are steady and phase-shifted
 * against its herd-mates'.
 */
export function gambolState(
  t: number,
  phase: number,
  period = 16,
  activeShare = 0.25,
): { heading: number; hop: number } | null {
  const cycle = (((t + phase * 40) % period) + period) % period / period
  if (cycle >= activeShare) return null
  // A curving scamper: the base direction is per-calf, bent side to side over
  // the bout, with quick bouncy hops on top.
  const heading = phase * Math.PI * 2 + Math.sin((t + phase * 40) * 0.9) * 1.2
  const hop = Math.abs(Math.sin(t * 7 + phase * 3))
  return { heading, hop }
}

/**
 * Grounded standing height for a body on land (design.md §19, points
 * 203(A)/283): a small floor keeps the lowest ground from clipping the body
 * origin under the surface. The renderer draws the body at this height, so
 * EVERY drive that moves an animal must re-derive `a.y` through this exact
 * clamp at the animal's new position — the single shared derivation that makes
 * a moved body stand on precisely the ground drawn under it (the source clamp
 * the buried-warthog assert is armed for).
 */
export const GROUND_BODY_MIN_Y = 0.02
export function groundedBodyY(terrainHeight: number): number {
  return Math.max(GROUND_BODY_MIN_Y, terrainHeight)
}

/**
 * Ground-follow for a mover (point 283): sample the terrain at the animal's
 * CURRENT position and return the grounded body height it should stand at, or
 * `null` on a water cell — water occupants ride their own drama/sheet rules and
 * keep their maintained height. This is the ONE derivation a moving drive and
 * the renderer share (both feed the same terrain sample through `groundedBodyY`),
 * so a body that just moved can never sink under the fresh ground beneath it.
 */
export function groundFollowY(
  x: number,
  z: number,
  sampleTerrainAt: (x: number, z: number) => { type: string; height: number },
): number | null {
  const t = sampleTerrainAt(x, z)
  if (t.type === 'water' || t.type === 'ocean') return null
  return groundedBodyY(t.height)
}

/**
 * Body-separation push (design.md §19): given neighbours as `[x, z, minDist]`,
 * returns the `[dx, dz]` that moves the subject half-way out of every overlap
 * (each of an overlapping pair resolves its own half, so the pair parts
 * symmetrically). Coincident points get a fixed +x nudge instead of dividing
 * by zero; two coincident animals both nudge +x, so they part only once the
 * caller's other forces (or order of resolution) break the tie.
 */
export function separationPush(
  x: number,
  z: number,
  neighbors: ReadonlyArray<readonly [number, number, number]>,
): [number, number] {
  let px = 0
  let pz = 0
  for (const [nx, nz, minD] of neighbors) {
    const dx = x - nx
    const dz = z - nz
    const d = Math.hypot(dx, dz)
    if (d >= minD) continue
    if (d < 1e-5) {
      px += minD * 0.5
      continue
    }
    const need = (minD - d) * 0.5
    px += (dx / d) * need
    pz += (dz / d) * need
  }
  return [px, pz]
}

/**
 * Body separation at a water/coast edge (design.md §19.5, point 222): a pair
 * pinned against water should not part along the straight centre-line — the
 * ocean setback reverts the component pointing INTO the water, and on river or
 * lake water the idle animal would only swim back to the bank (waterExit), so
 * the two stay interpenetrating (the reported waterline bug).
 * Given the inward water normal `waterDir` (unit, pointing into the forbidden
 * water), the push is resolved along the SHORE TANGENT instead: the into-water
 * component is removed, and when the raw push is (almost) purely into the water
 * — so simply removing it would leave nothing and stall — the whole magnitude is
 * redirected along the shore tangent so the animals still slide apart. With
 * `waterDir` null (no water nearby) it is exactly separationPush.
 */
export function edgeSeparationPush(
  x: number,
  z: number,
  neighbors: ReadonlyArray<readonly [number, number, number]>,
  waterDir: readonly [number, number] | null,
): [number, number] {
  const [px, pz] = separationPush(x, z, neighbors)
  if (!waterDir) return [px, pz]
  const [nx, nz] = waterDir
  const into = px * nx + pz * nz
  if (into <= 0) return [px, pz] // already leads away from the water
  let tx = px - nx * into
  let tz = pz - nz * into
  const mag = Math.hypot(px, pz)
  if (Math.hypot(tx, tz) < 0.05 * mag) {
    // Push is (almost) purely into the water: redirect the full magnitude along
    // the shore tangent (the water normal turned 90°) so the pair still parts.
    tx = -nz * mag
    tz = nx * mag
  }
  return [tx, tz]
}

/** Vulture flight (design.md §19): where a flight spawns beyond the view ring
 *  and how far out it must be before it may despawn ("well outside" the view). */
export const FLIGHT_SPAWN_OUT = 20
export const FLIGHT_DESPAWN_OUT = 40

export interface FlightState {
  /** idle = despawned (hidden); in = flying in; active = arrived (circling or
   *  landed — the caller poses it); out = flying off to despawn. */
  mode: 'idle' | 'in' | 'active' | 'out'
  x: number
  z: number
}

/**
 * Where a feeding predator stands (user report 05.10.2026): at `dist` from its
 * victim on the side it actually came from, so it is never drawn snapping
 * across to the far side of a body — or across a river — it reached from the
 * other. A predator standing on the victim falls back to the legacy flank
 * direction (+x, +z slightly).
 */
export function feedFlank(
  victimX: number,
  victimZ: number,
  fromX: number,
  fromZ: number,
  dist: number,
): { x: number; z: number } {
  let dx = fromX - victimX
  let dz = fromZ - victimZ
  let d = Math.hypot(dx, dz)
  if (d < 1e-4) {
    dx = 0.7
    dz = 0.25
    d = Math.hypot(dx, dz)
  }
  return { x: victimX + (dx / d) * dist, z: victimZ + (dz / d) * dist }
}

/** Distance from point (px,pz) to the segment (ax,az)-(bx,bz). The SWEPT
 *  predator catch (point 179): a big clamped-dt step or a tangential pass must
 *  not carry a hunter THROUGH its target without registering the catch — the
 *  point distance at the frame's pre-move position misses it, the segment does
 *  not (the user report: the lion ran through parent AND calf, eating nobody). */
export function segPointDist(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  px: number,
  pz: number,
): number {
  const dx = bx - ax
  const dz = bz - az
  const len2 = dx * dx + dz * dz
  let tt = len2 === 0 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2
  tt = tt < 0 ? 0 : tt > 1 ? 1 : tt
  return Math.hypot(px - (ax + tt * dx), pz - (az + tt * dz))
}

/**
 * Advance a vulture flight one step (design.md §19): vultures never pop in or
 * out of the picture — they spawn beyond the view ring (zoom-aware `viewR`),
 * fly in to their target, and when done fly off and despawn off the view.
 * - idle + want → spawn at the ring on the target's far side, turn inbound
 * - in → fly toward the target; on reach → active (want dropped → out)
 * - active + want → hold (the caller circles/lands it); want dropped → out
 * - out → fly straight away from the player; → idle once off-screen AND past
 *   `viewR` (with `isOffscreen`), else past the ring + FLIGHT_DESPAWN_OUT;
 *   a new want while still out turns it back inbound (retarget, no respawn)
 * Mutates and returns `s`.
 */
export function flightStep(
  s: FlightState,
  want: boolean,
  tx: number,
  tz: number,
  px: number,
  pz: number,
  viewR: number,
  speed: number,
  dt: number,
  reach = 0.6,
  isOffscreen?: (x: number, z: number) => boolean,
): FlightState {
  if (s.mode === 'idle') {
    if (!want) return s
    let dx = tx - px
    let dz = tz - pz
    const d = Math.hypot(dx, dz)
    if (d < 1e-3) {
      dx = 1
      dz = 0
    } else {
      dx /= d
      dz /= d
    }
    // Spawn beyond the view and fly IN — never pop into frame (point 178). The
    // assumed ring (viewR) underestimates the tilted bird's-eye frustum's ground
    // reach (the point-165/172/183 lesson), so with a frustum predicate push the
    // spawn outward in up to twelve ring steps until the point is OFF the
    // rendered frame (after twelve it spawns where it is). Without one (no
    // travel camera mounted) the ring alone is used.
    let out = viewR + FLIGHT_SPAWN_OUT
    s.x = px + dx * out
    s.z = pz + dz * out
    if (isOffscreen) {
      for (let k = 0; k < 12 && !isOffscreen(s.x, s.z); k++) {
        out += FLIGHT_SPAWN_OUT
        s.x = px + dx * out
        s.z = pz + dz * out
      }
    }
    s.mode = 'in'
    return s
  }
  if (!want && s.mode !== 'out') s.mode = 'out'
  if (want && s.mode === 'out') s.mode = 'in' // retarget while still airborne
  if (s.mode === 'in') {
    const dx = tx - s.x
    const dz = tz - s.z
    const d = Math.hypot(dx, dz)
    if (d <= Math.max(reach, speed * dt)) {
      s.x = tx
      s.z = tz
      s.mode = 'active'
    } else {
      s.x += (dx / d) * speed * dt
      s.z += (dz / d) * speed * dt
    }
  } else if (s.mode === 'out') {
    let dx = s.x - px
    let dz = s.z - pz
    const d = Math.hypot(dx, dz)
    if (d < 1e-3) {
      dx = 1
      dz = 0
    } else {
      dx /= d
      dz /= d
    }
    s.x += dx * speed * dt
    s.z += dz * speed * dt
    // Despawn only once the bird has genuinely left the frame (point 195): the
    // raw viewR+margin underestimates the tilted frustum at a wide zoom, so with
    // a projection predicate it must be BOTH off-screen and past the view ring
    // (the ring floor avoids an edge flicker); without one, the radius stands in.
    const gone = isOffscreen ? isOffscreen(s.x, s.z) && d > viewR : d > viewR + FLIGHT_DESPAWN_OUT
    if (gone) s.mode = 'idle'
  }
  return s
}

/** Turn `current` toward `target` (both radians) by at most `maxStep`, taking the
 *  shorter way around. Used to cap per-frame turns so a facing never snaps. */
export function turnToward(current: number, target: number, maxStep: number): number {
  let dh = target - current
  while (dh > Math.PI) dh -= Math.PI * 2
  while (dh < -Math.PI) dh += Math.PI * 2
  return current + Math.max(-maxStep, Math.min(maxStep, dh))
}

/** Angular margin (radians) a fresh flee pick must beat the held heading by
 *  before the commit-and-hold releases (design.md §19.8, point 237). */
export const FLEE_COMMIT_MARGIN = 0.9

/**
 * Commit-and-hold for a fleeing animal's escape heading (design.md §19.8,
 * point 237). A calf ringed by a herd sees `fleeHeading`'s summed-repulsion
 * resultant go near-zero, and its ANGLE then flips ~180° between two
 * comparably-good escapes frame to frame; feeding that jitter straight into the
 * capped `turnToward` trembled the calf's facing between two directions (the
 * user's oscillating-calf report). This keeps the committed heading and accepts
 * a fresh pick only once it diverges past `switchMargin` — the same "commit to
 * one corridor, re-pick only when it closes" discipline `escapeCorridorHeading`/
 * `calfFleeStep` use for the coast flight — so jitter within the margin never
 * flaps the escape (a pick past it, even a ~180° flip, is accepted). The caller still `turnToward`s the returned target under its own
 * turn cap, which smooths a genuine switch. Divergence is measured across the
 * ±π seam.
 */
export function committedFleeHeading(
  held: number | undefined,
  pick: number,
  switchMargin: number = FLEE_COMMIT_MARGIN,
): number {
  if (held === undefined) return pick
  let d = pick - held
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return Math.abs(d) <= switchMargin ? held : pick
}

/**
 * Crocodile ambush target preference (design.md §19.16/§19.8, point 245): a
 * JUVENILE at the bank is the strongly-preferred lunge target so the §19.8
 * sacrifice/rescue drama fires more often — its weight is `bias` (≫ 1), an
 * adult's is 1. Eligibility (a bank drinker, or any prey at the waterline —
 * point 275) is decided by the caller, so the sole discriminator here is
 * young-vs-adult — plus, for the crossing turned back (§19.8, point 362), the
 * calf SWIMMING mid-channel, whose `channelWeight` is the strongest case. The
 * caller keeps that weight above `bias` (debug floor), so it beats every bank case.
 */
export function crocodileTargetWeight(
  isJuvenile: boolean,
  bias: number,
  swimming = false,
  channelWeight = bias,
): number {
  if (isJuvenile && swimming) return channelWeight
  return isJuvenile ? bias : 1
}

/**
 * The mid-channel ambush case (design.md §19.8, point 362): a JUVENILE on a
 * crossing swim, on river/lake water, inside the strike radius. Adult swimmers
 * stay out of reach — the bank cases (drinker, waterline prey) decide them.
 */
export function crocodileChannelPrey(
  dist: number,
  isJuvenile: boolean,
  crossing: boolean,
  onWater: boolean,
  strikeRadius: number,
): boolean {
  return isJuvenile && crossing && onWater && dist <= strikeRadius
}

/** The family fields a crossing start reads (point 362). */
export interface CrossingFamilyMember {
  x: number
  z: number
  young?: boolean
  dead?: boolean
  child?: CrossingFamilyMember
  caught?: number
  inWater?: number
  mired?: number
  fireTrapped?: number
  crossing?: unknown
  vigil?: unknown
  rescued?: boolean
}

/**
 * Who swims when a crossing starts (design.md §19.8, point 362): a family
 * crosses TOGETHER. An adult's crossing takes its living, free calf along —
 * the calf on its own line parallel to the parent's (its flank), probed for the
 * far bank from where it stands, else the parent's bank — and nobody else. A
 * calf alone never starts one (empty result). A calf already in a drama or
 * swim keeps it.
 */
export function familyCrossing<A extends CrossingFamilyMember>(
  starter: A,
  target: { tx: number; tz: number },
  terrainTypeAt: (x: number, z: number) => string,
  maxUnits: number,
): Array<{ animal: A; tx: number; tz: number }> {
  if (starter.young === true || starter.dead) return []
  const out: Array<{ animal: A; tx: number; tz: number }> = [{ animal: starter, tx: target.tx, tz: target.tz }]
  const c = starter.child as A | undefined
  if (
    c && !c.dead && c.young === true && c.caught === undefined && c.inWater === undefined &&
    c.mired === undefined && c.fireTrapped === undefined && c.crossing === undefined &&
    c.vigil === undefined && c.rescued !== true
  ) {
    // The calf's own line, parallel to the parent's: walk to the water, then
    // across it to the first land beyond (the far bank on its flank).
    const span = Math.hypot(target.tx - starter.x, target.tz - starter.z)
    const sx = (target.tx - starter.x) / (span || 1)
    const sz = (target.tz - starter.z) / (span || 1)
    let own: { tx: number; tz: number } | null = null
    let wet = false
    for (let i = 1; i * 0.5 <= span + maxUnits; i++) {
      const px = c.x + sx * i * 0.5
      const pz = c.z + sz * i * 0.5
      const t = terrainTypeAt(px, pz)
      if (t === 'ocean') break
      if (t === 'water') wet = true
      else if (wet) {
        own = { tx: px, tz: pz }
        break
      }
    }
    // No far bank on its flank (sea or a dry probe): the calf follows the
    // parent's target instead, never a route through ocean — if that line
    // meets the sea, it stays.
    if (own !== null || !segmentMeetsOcean(c.x, c.z, target.tx, target.tz, terrainTypeAt))
      out.push({ animal: c, tx: own?.tx ?? target.tx, tz: own?.tz ?? target.tz })
  }
  return out
}

/** Does the straight line between two points cross ocean (0.5-unit probe)? */
function segmentMeetsOcean(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  terrainTypeAt: (x: number, z: number) => string,
): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5)
  for (let i = 1; i <= n; i++) if (terrainTypeAt(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n) === 'ocean') return true
  return false
}

/** The parent's swim back to its seized calf (point 362), carried per frame. */
export interface ChannelReturn {
  /** Time spent on the return — bounded by the crossing deadline (I4). */
  time: number
  /** The steered heading: it turns at the capped rate, never whips round. */
  heading: number
}

/**
 * The rescue pace of the return (design.md §19.8, points 127/122): the burst,
 * braked by the seasonal flow in the water (wadeSpeed); unbraked ashore.
 */
export function channelReturnPace(onWater: boolean, rescue: number, flowFactor: number): number {
  return onWater ? wadeSpeed(rescue, flowFactor) : rescue
}

/** Has the return outlived the crossing deadline (§19.5 — nothing is left swimming)? */
export function channelReturnExpired(r: ChannelReturn | undefined, resolveSeconds: number): boolean {
  return r !== undefined && r.time >= resolveSeconds
}

/**
 * One frame of the parent's return to its calf (design.md §19.8, §19.5,
 * point 362): the heading turns toward the calf by at most `maxTurnRate * dt`
 * (the ordinary capped turn — the reversal is an arc, never a flip), then the
 * body steps along that heading, never past the calf. At or past the deadline
 * nothing moves and `expired` is set: the caller ends the return on a bank.
 */
export function channelReturnStep(
  x: number,
  z: number,
  r: ChannelReturn,
  calfX: number,
  calfZ: number,
  dt: number,
  maxTurnRate: number,
  pace: number,
  resolveSeconds: number,
): { x: number; z: number; heading: number; time: number; expired: boolean } {
  const time = r.time + dt
  if (time >= resolveSeconds) return { x, z, heading: r.heading, time, expired: true }
  const dx = calfX - x
  const dz = calfZ - z
  const d = Math.hypot(dx, dz)
  const heading = d > 1e-6 ? turnToward(r.heading, Math.atan2(dx, dz), maxTurnRate * dt) : r.heading
  const step = Math.min(d, pace * dt)
  return { x: x + Math.sin(heading) * step, z: z + Math.cos(heading) * step, heading, time, expired: false }
}

/**
 * Where a parent ends a mid-channel drama that left it in the water (point
 * 362): no vigil — the water has the body — so it makes the NEAREST bank and
 * rejoins its herd. Ashore already: it stays where it stands. `null` only
 * when no bank lies within reach (the caller grounds it, I4).
 */
export function channelEndingBank(
  x: number,
  z: number,
  terrainTypeAt: (x: number, z: number) => string,
  maxUnits: number,
): { tx: number; tz: number } | null {
  const here = terrainTypeAt(x, z)
  if (here !== 'water' && here !== 'ocean') return { tx: x, tz: z }
  return nearestBankTarget(x, z, terrainTypeAt, maxUnits)
}

/**
 * Whether a fresh hunt seeks a nearby JUVENILE over a generic grazer (design.md
 * §19.8, point 245): juveniles are the preferred prey of every predator, so the
 * calibratable `bias` (balance.family.juvenilePreyBias) is raised well above
 * half — a 0..1 `roll` below it picks the calf hunt.
 */
export function prefersJuvenilePrey(roll: number, bias: number): boolean {
  return roll < bias
}

/**
 * Leashed gambol direction (design.md §19.8): damp the OUTWARD component of
 * the bout heading toward zero at the play range's edge — the tangential
 * component always survives, so a scamper ORBITS its parent instead of
 * crossing the range boundary. Crossing it used to switch play off and the
 * (faster) follow yank on — a per-frame sawtooth that visibly trembled the
 * calf. Damping (rather than blending an opposing home pull) has no
 * cancellation point, so the direction can never alternate between frames.
 * Returns the step direction, length 0..1 (a radially-pinned calf briefly
 * stands rather than jittering).
 */
export function leashedGambolDir(
  heading: number,
  toParentX: number,
  toParentZ: number,
  dist: number,
  range: number,
): [number, number] {
  let dx = Math.sin(heading)
  let dz = Math.cos(heading)
  if (dist > 1e-6 && range > 0) {
    const ox = -toParentX / dist // outward unit (away from the parent)
    const oz = -toParentZ / dist
    const rad = dx * ox + dz * oz // outward component of the bout direction
    if (rad > 0) {
      // Free play near the parent; outward motion dies smoothly at the edge.
      const keep = 1 - Math.min(1, (dist / range) ** 3)
      dx -= ox * rad * (1 - keep)
      dz -= oz * rad * (1 - keep)
    }
  }
  const l = Math.hypot(dx, dz)
  if (l < 1e-4) return [0, 0]
  return l > 1 ? [dx / l, dz / l] : [dx, dz]
}


/**
 * Whether the kill flock is present at all (design.md §19.6, point 162): it
 * circles while the predator FEEDS, and it stays on afterwards only if a real
 * kill left a scrap to finish (a remnant). It must NOT persist through the
 * predator's walk-off on its own: a DRIVE-OFF (the parent saves its calf, no
 * kill) sends the hunt to 'leave' with no remnant, and keying the flock on
 * 'leave' flew it in over a kill that never happened (user report). So the
 * walk-off keeps the flock only when `hasRemnant`.
 */
export function killFlockActive(predatorMode: string, hasRemnant: boolean): boolean {
  return predatorMode === 'feed' || hasRemnant
}

/** The circling kill flock may land once the predator no longer guards the
 *  site: never during the feed, and during the walk-off only after it has
 *  moved this far from the remnant — not only once it despawned beyond the
 *  view ring, which made the flock wait far too long (user report). */
export const VULTURE_DESCEND_CLEAR_DIST = 12

export function killFlockMayDescend(
  predatorMode: string,
  predatorX: number,
  predatorZ: number,
  remnantX: number,
  remnantZ: number,
): boolean {
  if (predatorMode === 'feed') return false
  if (predatorMode === 'leave')
    return Math.hypot(predatorX - remnantX, predatorZ - remnantZ) > VULTURE_DESCEND_CLEAR_DIST
  return true
}

/** One scavenger slot as assignPerCarcassFlocks sees it. */
export interface ScavengerSlotView<T> {
  /** The carcass this slot currently owns, or null when free. */
  target: T | null
  /** The further carcasses of this flock's cluster, queued behind `target`
   *  (persisted by the caller from the previous frame's result, so the claim
   *  survives a hop even where the queued carcasses no longer chain). */
  queue?: ReadonlyArray<T>
  /** The slot's flight has fully despawned (idle) — free to take a new carcass.
   *  A slot still flying in/out is NOT available, so it can't hop mid-flight. */
  available: boolean
}

/** The carcass-cluster claim (design.md §19.6): carcasses within `radius`
 *  (boundary inclusive) of one another share one flock. */
export interface CarcassClusterRule<T> {
  separation: (a: T, b: T) => number
  radius: number
}

/** One flock's ownership for the next frame: its current carcass and the rest
 *  of its claimed cluster, which the caller persists into the next slot view. */
export interface FlockClaim<T> {
  target: T | null
  queue: T[]
}

/**
 * Vulture-flock ownership (design.md §19.6, point 251 + the cluster claim).
 * A distant carcass draws and OWNS its own scavenger flock, so far-apart
 * carcasses draw independent concurrent flocks. Carcasses close together form
 * a CLUSTER that ONE flock claims and works in turn. Rules:
 *  - A cluster is a connected group of eligible carcasses: two carcasses are
 *    connected when they lie within `cluster.radius` of each other (boundary
 *    inclusive) or are already claimed by the same flock (target + queue).
 *    The claim therefore persists across hops: carcasses once chained through
 *    an eaten one stay this flock's even when they lie far apart now.
 *  - A carcass that just left the list still connects, in the frame it leaves,
 *    to carcasses within the radius of it (its flock moves on, not off).
 *  - Each cluster has at most ONE flock. Where clusters of two flocks connect
 *    (a new carcass between them), one flock keeps the merged cluster — a slot
 *    whose own carcass is still present, the lowest index first — and the
 *    other is RELEASED and flies off, so no two flocks are active within the
 *    radius.
 *  - A slot KEEPS its carcass while it is still eligible; when it is gone and
 *    the cluster still holds carcasses, the flock moves on to the member
 *    nearest the finished one. When the cluster is done the slot is RELEASED
 *    (target → null); it flies off and despawns on its own. Only once its
 *    flight has fully left (`available`, idle again) may it take a NEW cluster.
 *  - An unowned cluster goes, nearest-first, to a free available slot, which
 *    targets its member nearest the viewer; two slots never share a carcass.
 * Without `cluster` every carcass is its own cluster (the point-251 rule).
 * The point-162 rule is orthogonal: only real carcasses/remnants are passed
 * in, so a drive-off (no carcass) draws no flock here.
 *
 * Pure over the per-slot view and the live carcass list. Carcass identity is
 * by reference (`===`), matching the herd-array Animal objects; `separation`
 * must still answer for a carcass that has just left the list.
 */
export function assignFlockClusters<T>(
  slots: ReadonlyArray<ScavengerSlotView<T>>,
  carcasses: ReadonlyArray<T>,
  distanceTo: (carcass: T) => number,
  cluster?: CarcassClusterRule<T>,
): FlockClaim<T>[] {
  const live = new Set(carcasses)
  // Nodes: the live carcasses, then each slot's just-finished carcass (a ghost
  // that only links, never becomes a target).
  const nodes: T[] = carcasses.slice()
  const ghostOf = new Map<number, number>() // slot -> ghost node index
  slots.forEach((s, i) => {
    if (s.target !== null && !live.has(s.target)) {
      ghostOf.set(i, nodes.length)
      nodes.push(s.target)
    }
  })
  const index = new Map<T, number>()
  carcasses.forEach((c, k) => index.set(c, k))
  const parent = nodes.map((_, k) => k)
  const find = (k: number): number => {
    while (parent[k] !== k) k = parent[k] = parent[parent[k]]
    return k
  }
  const union = (a: number, b: number) => {
    parent[find(a)] = find(b)
  }
  if (cluster) {
    for (let a = 0; a < nodes.length; a++)
      for (let b = a + 1; b < nodes.length; b++) {
        if (a >= carcasses.length && b >= carcasses.length) continue // two ghosts link nothing
        if (cluster.separation(nodes[a], nodes[b]) <= cluster.radius) union(a, b)
      }
  }
  // Each slot's claimed nodes: its live target, its live queue, its ghost.
  const owned: number[][] = slots.map((s, i) => {
    const ks: number[] = []
    if (s.target !== null && live.has(s.target)) ks.push(index.get(s.target) as number)
    if (cluster) for (const q of s.queue ?? []) if (live.has(q) && q !== s.target) ks.push(index.get(q) as number)
    const g = ghostOf.get(i)
    if (g !== undefined) ks.push(g)
    return ks
  })
  for (const ks of owned) for (let k = 1; k < ks.length; k++) union(ks[0], ks[k])
  // Group the live carcasses into clusters by root.
  const members = new Map<number, T[]>()
  carcasses.forEach((c, k) => {
    const r = find(k)
    const list = members.get(r)
    if (list) list.push(c)
    else members.set(r, [c])
  })
  const result: FlockClaim<T>[] = slots.map(() => ({ target: null, queue: [] }))
  const keeperOf = new Map<number, number>() // cluster root -> slot
  // Owners whose own carcass is still present choose first, then the movers.
  const order = slots.map((_, i) => i)
  const hasLive = (i: number) => slots[i].target !== null && live.has(slots[i].target as T)
  order.sort((a, b) => Number(hasLive(b)) - Number(hasLive(a)) || a - b)
  for (const i of order) {
    if (owned[i].length === 0) continue
    const root = find(owned[i][0])
    const group = members.get(root)
    if (!group || keeperOf.has(root)) continue // cluster done, or merged into another flock
    keeperOf.set(root, i)
    const prev = slots[i].target as T
    let target = group[0]
    if (live.has(prev)) target = prev
    else if (cluster) for (const c of group) if (cluster.separation(prev, c) < cluster.separation(prev, target)) target = c
    result[i] = { target, queue: group.filter((c) => c !== target) }
  }
  // Hand out the unowned clusters nearest-first to free available slots.
  const unowned: T[][] = []
  for (const [root, group] of members) if (!keeperOf.has(root)) unowned.push(group)
  const nearest = (g: T[]) => g.reduce((b, c) => (distanceTo(c) < distanceTo(b) ? c : b))
  unowned.sort((a, b) => distanceTo(nearest(a)) - distanceTo(nearest(b)))
  let si = 0
  for (const group of unowned) {
    while (si < slots.length && (owned[si].length > 0 || result[si].target !== null || !slots[si].available)) si++
    if (si >= slots.length) break
    const target = nearest(group)
    result[si] = { target, queue: group.filter((c) => c !== target) }
    si++
  }
  return result
}

/** The per-slot targets of assignFlockClusters (callers that persist no queue). */
export function assignPerCarcassFlocks<T>(
  slots: ReadonlyArray<ScavengerSlotView<T>>,
  carcasses: ReadonlyArray<T>,
  distanceTo: (carcass: T) => number,
  cluster?: CarcassClusterRule<T>,
): (T | null)[] {
  return assignFlockClusters(slots, carcasses, distanceTo, cluster).map((r) => r.target)
}

/**
 * The vigil at a calf's carcass (design.md §19.8, point 121): while a LIVE
 * vigil-keeper stands within this radius of a carcass, no vulture may LAND on
 * it — the kill flock keeps circling and the ground scavenger does not commit
 * to that carcass. Callers pass only LIVE keepers' distances (a dead keeper
 * guards nothing); with no live keeper they pass Infinity, which never blocks.
 */
export function vigilBlocksLanding(keeperDistToCarcass: number, radius = 4): boolean {
  return keeperDistToCarcass < radius
}

/**
 * The vigil summons its ending (design.md §19.8, point 121 (f)): the calf's
 * carcass draws a predator to the standing keeper once the vigil has stood
 * for the calibratable delay — before that the keeper mourns undisturbed,
 * after it the next idle hunt window claims it as the scripted target.
 */
export function vigilDrawReady(vigilSeconds: number, predatorDelay: number): boolean {
  return vigilSeconds >= predatorDelay
}

/**
 * The elephants' mourning vigil (design.md §19.8, point 126): a herd whose
 * centre comes within `radius` of a mourn target — the graveyard's bones or a
 * dead herd-mate — walks in and holds there. `mourned` is the herd's per-visit
 * latch: once its vigil has run, the herd is not drawn again until it has LEFT
 * the radius (the caller clears the latch out of range), so a herd lingering
 * at the site never loops the vigil forever (point-118 lesson: every drama
 * resolves). A vigil, not a sacrifice — nothing dies of it.
 */
export function shouldMourn(distToTarget: number, radius: number, mourned: boolean): boolean {
  return !mourned && distToTarget < radius
}

/** The broken-wing lure (design.md §19.8, point 145b): a ground-nesting
 *  plover, threatened at its nest, does not flee — it LIES. It drags itself
 *  conspicuously away in front of the threat, wing trailed as if broken,
 *  luring it from the nest; past a safe distance (or when the act has run
 *  its time) it "recovers" and flies back. The one sacrifice that is a lie
 *  rather than a leap — and it can genuinely fail: a predator close at the
 *  moment of recovery sometimes takes the actor. */
const PLOVER_LURE_TRIGGER = 10
const PLOVER_LURE_SAFE = 18
const PLOVER_LURE_SECONDS = 12
const PLOVER_TAKEN_CHANCE = 0.15

/** Whether a threat this close to the nest starts the act. */
export function ploverShouldLure(threatDistToNest: number, trigger: number = PLOVER_LURE_TRIGGER): boolean {
  return threatDistToNest < trigger
}

/** The drag heading: away from the nest, on the side of the threat-nest axis
 *  the bird chose (deterministic per bird) — conspicuously ACROSS the
 *  threat's view, never straight away from it. */
export function ploverLureHeading(nestX: number, nestZ: number, threatX: number, threatZ: number, side: 1 | -1): number {
  const ax = nestX - threatX
  const az = nestZ - threatZ
  const base = Math.atan2(ax, az) // from the threat over the nest
  return base + (side * Math.PI) / 3 // and off to the chosen side
}

/** Whether the act ends this frame: the threat has been drawn far enough
 *  from the nest, or the act has run its time. The drama always resolves
 *  (the point-118 lesson) — 'return' flies the bird home. */
export function ploverLureResolve(
  elapsed: number,
  threatDistToNest: number,
  maxSeconds: number = PLOVER_LURE_SECONDS,
  safeDist: number = PLOVER_LURE_SAFE,
): 'keep' | 'return' {
  return elapsed >= maxSeconds || threatDistToNest >= safeDist ? 'return' : 'keep'
}

/** Sometimes the lie fails: only a PREDATOR near the actor at the recovery
 *  moment can take it — the traveller never harms a bird. */
export function ploverTaken(roll: number, predatorNear: boolean, chance: number = PLOVER_TAKEN_CHANCE): boolean {
  return predatorNear && roll < chance
}

/** Zones whose cured dry-season grass carries the burning of the steppe
 *  (design.md §19.8/§19.13, point 145a): Dybowski watched the inhabitants
 *  fire it at the congo-north latitude, Park saw the same lines of fire from
 *  the Gambia (Sahel). The Congo proper never cures (rain every month) and a
 *  rainless zone grows no grass to burn — both stay out by construction. */
const GRASS_FIRE_ZONES = ['sahel', 'congo-north']

/**
 * Whether the grass fire may burn here and now (point 145a): a cured-grass
 * zone in the DRY season only — never the Congo, never a rainless desert,
 * never the rains. Pure over zone and local wetness.
 */
export function grassFireEligible(zone: string, wetness: number): boolean {
  return GRASS_FIRE_ZONES.includes(zone) && wetness < 0.15
}

/**
 * The crocodile's home water (design.md §19.16, point 130): ~1890 the Nile
 * crocodile (with its western kin) lived in every major African river system
 * and lake — the Nile through Egypt and Sudan, the Niger and Senegal, the
 * Congo basin, the eastern lakes and the Zambezi south. Every region carries
 * such water, so the region list is complete; the REAL restriction is the
 * water itself — a crocodile lives only IN river/lake water or a sea mouth's
 * estuary (crocodileHabitatAt, point 1670; leaving it only for the brief
 * ambush burst onto the bank), never in the waterless desert
 * (which has no water cells).
 */
export const CROCODILE_REGIONS = ['north', 'west', 'central', 'east', 'south'] as const

/** Where a crocodile may exist (point 130): its home water (the §19.5
 *  no-standing-in-water rule exempts it like the flamingos) — the shared
 *  habitat predicate the random event uses too (point 1670): river/lake water
 *  and a sea mouth's estuary, never the open ocean. */
export function crocodileAllowedAt(terrain: string, lat: number, lon: number): boolean {
  return crocodileHabitatAt(terrain, lat, lon)
}

/**
 * The ambush trigger (point 130): a hidden crocodile bursts out only when a
 * shore visitor stands at the bank inside the strike radius — it waits, it
 * never roams or chases across open land.
 */
export function crocodileLungeReady(distToPrey: number, preyAtBank: boolean, strikeRadius: number): boolean {
  return preyAtBank && distToPrey <= strikeRadius
}

/**
 * The BROADENED ambush trigger (design.md §19.16, point 275): the original
 * trigger only fired at a formal bank DRINKER standing in the drink pose, so a
 * lurking crocodile with no drinker in its narrow window read as inert even
 * while grazers stepped to the water beside it. Now ANY prey that has come to
 * the WATERLINE — its rendered feet on land (not on the water itself, so it is
 * standing at the bank rather than crossing) close to a hidden crocodile — is a
 * legal ambush target within the strike radius, whether or not it is drinking.
 *
 * `distToCroc` is the prey's distance to the lurking crocodile (which sits on
 * water), `preyOnLand` is true when the prey stands on a land cell (the bank,
 * not mid-channel), and `bankBand` is the calibratable reach past the water
 * edge that still counts as "at the waterline": a prey up to `bankBand` from
 * the croc is close enough to seize. The ambush stays OCCASIONAL because the
 * croc still only lunges when a prey happens into this shallow band — it never
 * chases across open land, and `crocodileTargetWeight` keeps young preferred.
 */
export function crocodileWaterlinePrey(
  distToCroc: number,
  preyOnLand: boolean,
  strikeRadius: number,
  bankBand: number,
): boolean {
  // The croc lies ON water; a prey on LAND within reach stands at the bank. The
  // effective reach is the smaller of the strike radius and the bank band, so a
  // large strike radius never lets the croc snatch a grazer far up the shore.
  return preyOnLand && distToCroc <= Math.min(strikeRadius, bankBand)
}

/**
 * Whether a crocodile just DRIVEN OFF a seized victim is still resting, and so
 * may not take a new ambush target (design.md §19.16, point 130 read against the
 * broadened waterline trigger). Under the drinker-only trigger a repelled croc
 * rarely found a fresh target, because the freed calf had to enter a drink pose
 * again; now that any bank-stander is catchable, the SAME calf standing where it
 * was rescued is legal the very next frame — the croc would re-seize it at once
 * and never actually retreat, so the parent's defence would read as failed. A
 * repelled crocodile therefore keeps to its water for a calibratable rest.
 * `restUntil` is the elapsed time the rest expires at (undefined = never
 * repelled); pure over (now, restUntil) so it is unit-testable.
 */
export function crocodileAmbushResting(now: number, restUntil: number | undefined): boolean {
  return restUntil !== undefined && now < restUntil
}

/**
 * The crocodile's mouth anchor in world space (design.md §19.16, point 268): a
 * seized victim lies at the crocodile's JAWS, not on its back. The jaw tip sits
 * a fixed distance AHEAD of the body origin along the local +z axis in the
 * crocodile mesh (the snout reaches well past the skull, `snoutBaseZ` ~0.87 with
 * the jaw tubes and nostril out near local z ~1.5); scaling by the instance
 * `scale` and rotating by the croc's facing `rot` places the mouth in world
 * space. `mouthOffsetLocal` is that local forward reach (a shade behind the very
 * snout tip so the victim sits IN the jaws, gripped, not floating off the nose).
 * Returns the world `[x, z]` at which the caught victim (and its thrash) render.
 */
export function crocodileMouthAnchor(
  cx: number,
  cz: number,
  rot: number,
  scale: number,
  mouthOffsetLocal: number,
): [number, number] {
  const reach = mouthOffsetLocal * scale
  return [cx + Math.sin(rot) * reach, cz + Math.cos(rot) * reach]
}

/**
 * The crocodile's own body length in geometry-local units (design.md §19.16):
 * from the snout tip (the jaw tubes reach local z ~1.55) to the tail tip
 * (`tailBaseZ` −0.7 less the 1.45-long tail cone, ~−2.15). Used as the yardstick
 * for "the carcass lies BESIDE the feeding crocodile" — a catch further than its
 * own body from it is not a catch it is holding.
 */
export const CROCODILE_BODY_LENGTH_LOCAL = 3.7

/** Turn rate (rad/s) while hauling a catch back to the water: the crocodile
 *  swings its prey around toward its channel; a facing never snaps (design.md
 *  §19). */
const CROCODILE_DRAG_TURN = 2.2
/** World units within which the haul counts its home water as reached. */
const CROCODILE_DRAG_ARRIVED = 0.2
/** Headings scanned when the jaws must be turned onto water (see below). */
const CROCODILE_JAW_HEADINGS = 12

/**
 * Where a crocodile's FEEDING PAIR may legally stand (design.md §19.16, point
 * 383): the ambusher takes its catch BACK INTO the water — its own body centre
 * on a water cell and the carcass beside it, within its own body length, on
 * water too. The reported picture was the exact inverse (the crocodile wholly on
 * the sand, the carcass at the waterline), because nothing ever tied the two to
 * each other or to the shoreline. Pure over an `isWater` probe so both the sweep
 * test and the in-game invariant assert can share one rule.
 */
export function crocodileFeedPairValid(
  cx: number,
  cz: number,
  vx: number,
  vz: number,
  scale: number,
  isWater: (x: number, z: number) => boolean,
): boolean {
  if (!isWater(cx, cz) || !isWater(vx, vz)) return false
  return Math.hypot(vx - cx, vz - cz) <= CROCODILE_BODY_LENGTH_LOCAL * scale
}

/** Nearest to `rot` of the CROCODILE_JAW_HEADINGS evenly spaced headings whose
 *  jaws anchor lies on water, or null when none of them does — the degenerate
 *  channel narrower than the crocodile's reach. */
function jawHeadingOnWater(
  cx: number,
  cz: number,
  rot: number,
  scale: number,
  mouthOffsetLocal: number,
  isWater: (x: number, z: number) => boolean,
): number | null {
  let best: number | null = null
  let bestTurn = Infinity
  for (let i = 0; i < CROCODILE_JAW_HEADINGS; i++) {
    const r = (i / CROCODILE_JAW_HEADINGS) * Math.PI * 2
    const [mx, mz] = crocodileMouthAnchor(cx, cz, r, scale, mouthOffsetLocal)
    if (!isWater(mx, mz)) continue
    let dh = r - rot
    while (dh > Math.PI) dh -= Math.PI * 2
    while (dh < -Math.PI) dh += Math.PI * 2
    if (Math.abs(dh) < bestTurn) {
      bestTurn = Math.abs(dh)
      best = r
    }
  }
  return best
}

/** One step of crocodileHaulStep: the pair's placement after it. */
export interface CrocodileHold {
  /** The crocodile's body centre after this step. */
  x: number
  z: number
  /** Its facing after this step. */
  rot: number
  /** Where the held catch lies — at the jaws. */
  victimX: number
  victimZ: number
  /** True while the catch is still being hauled back into the water. */
  dragging: boolean
  /** Settled although the rule CANNOT be met here — a puddle smaller than the
   *  crocodile's own reach, or a home spot that is no longer water at all. The
   *  haul always terminates (I4); the caller's invariant assert stands down for
   *  this case rather than accusing the world of a bug the placement cannot fix. */
  stranded: boolean
}
/**
 * THE DRAG-INTO-WATER LEG (design.md §19.16, point 383) — one step of it, and of
 * the feeding hold it settles into.
 *
 * §19.16's ambusher comes OUT of the water for the burst and takes its catch
 * BACK IN: "it drags the body under, and the river keeps it" — the pair never
 * feeds on the bank.
 *
 * Called every frame from the seizure until the carcass is gone, so the pair can
 * never drift apart, and re-hauls if the water mask moves under them (the
 * calibratable river width factor is edited at runtime); only a home that dried
 * up or a channel too narrow for the jaws settles `stranded`.
 *
 *  - NOT yet settled: step toward the home water it lunged from (a validated
 *    water cell) at `dragSpeed`, turning toward it at a capped rate — a visible
 *    haul, never a teleport. The catch rides the jaws throughout.
 *  - Home reached but the jaws still off the water (a channel narrower than the
 *    crocodile's own reach): turn the HEAD onto the water rather than haul
 *    further, so the catch still ends up in the river.
 *  - Settled (body centre AND jaws on water): hold — the feed happens here.
 *
 * Pure over an `isWater` probe so the whole placement is unit-testable.
 */
export function crocodileHaulStep(
  cx: number,
  cz: number,
  rot: number,
  scale: number,
  homeX: number,
  homeZ: number,
  mouthOffsetLocal: number,
  dragSpeed: number,
  dt: number,
  isWater: (x: number, z: number) => boolean,
): CrocodileHold {
  const jaws = (x: number, z: number, r: number): [number, number] =>
    crocodileMouthAnchor(x, z, r, scale, mouthOffsetLocal)
  const settled = (x: number, z: number, r: number): boolean => {
    const [mx, mz] = jaws(x, z, r)
    return isWater(x, z) && isWater(mx, mz)
  }
  const hold = (x: number, z: number, r: number, dragging: boolean, stranded = false): CrocodileHold => {
    const [mx, mz] = jaws(x, z, r)
    return { x, z, rot: r, victimX: mx, victimZ: mz, dragging, stranded }
  }
  if (settled(cx, cz, rot)) return hold(cx, cz, rot, false)
  const dx = homeX - cx
  const dz = homeZ - cz
  const d = Math.hypot(dx, dz)
  if (d <= CROCODILE_DRAG_ARRIVED) {
    // Home reached and still not settled: the body is in its water but the jaws
    // reach past the far bank. Turn the HEAD onto the water rather than haul on.
    if (!isWater(cx, cz)) return hold(cx, cz, rot, false, true) // the home itself dried up
    const target = jawHeadingOnWater(cx, cz, rot, scale, mouthOffsetLocal, isWater)
    if (target === null) return hold(cx, cz, rot, false, true) // no probed heading reaches water
    const r2 = turnToward(rot, target, CROCODILE_DRAG_TURN * dt)
    return hold(cx, cz, r2, !settled(cx, cz, r2))
  }
  const step = Math.min(d, dragSpeed * dt)
  const nx = cx + (dx / d) * step
  const nz = cz + (dz / d) * step
  const nrot = turnToward(rot, Math.atan2(dx, dz), CROCODILE_DRAG_TURN * dt)
  return hold(nx, nz, nrot, !settled(nx, nz, nrot))
}

export const CROCODILE_FEED_THRASH_AMP = 0.35
export const CROCODILE_FEED_GULP_PITCH = 0.22
const CROCODILE_FEED_BOB_AMP = 0.05

/**
 * The feeding motion of a crocodile that has seized a victim (design.md §19.16,
 * point 268): while it grips and consumes, the croc animates as EATING — the
 * classic death-roll / head thrash paired with a gulp bob — so the meal reads as
 * eating rather than a body resting on the croc. Returns the pose deltas to add
 * to the gripping croc's render this frame, driven purely by the elapsed feed
 * time `t` and the per-croc `phase` (desynchronising neighbours):
 *  - `rollYaw`  — a side-to-side wrench of the head/jaws (the thrash), a bounded
 *                 oscillation added to the facing.
 *  - `pitch`    — a periodic gulp: the snout tips up as the croc throws its head
 *                 back to swallow, then drops (always ≥ 0, a nose-up bob).
 *  - `bobY`     — a small vertical heave of the whole body with each gulp.
 * All amplitudes are small and bounded, so stripping the motion leaves the plain
 * gripping pose. Pure over (t, phase) so it is unit-testable.
 */
export function crocodileFeedPose(t: number, phase: number): { rollYaw: number; pitch: number; bobY: number } {
  const ph = phase * Math.PI * 2
  // The thrash: a brisk side-to-side wrench of the jaws (a fast sine).
  const rollYaw = Math.sin(t * 8 + ph) * CROCODILE_FEED_THRASH_AMP
  // The gulp: a slower nose-up heave to work the prey down — rectified so the
  // snout only ever tips UP (a swallow), never buries into the water.
  const gulp = Math.max(0, Math.sin(t * 2.4 + ph))
  return {
    rollYaw,
    pitch: gulp * CROCODILE_FEED_GULP_PITCH,
    bobY: gulp * CROCODILE_FEED_BOB_AMP,
  }
}

/**
 * The resting crocodile's subtle idle yaw (design.md §19.16, points 242/257): a
 * hidden crocodile WAITS — it lies submerged, it does not roam. Its faint life is
 * a BOUNDED oscillation about a FIXED rest heading, an ABSOLUTE value that always
 * returns to centre. It must NEVER be an increment added to the live heading each
 * frame (point 257 regression): steering the persistent facing toward a heading
 * that was itself `heading + sway` fed the sway back in every frame, summing a
 * running integral of the sine that grew into a full-circle rotation. Anchoring
 * the sway to a FIXED restYaw breaks that feedback loop. The amplitude is a few
 * degrees; the per-crocodile phase desynchronises neighbours on the same water.
 */
export const CROCODILE_IDLE_SWAY_AMP = 0.03
export function crocodileIdleYaw(restYaw: number, t: number, phase: number): number {
  return restYaw + Math.sin(t * 0.3 + phase * Math.PI * 2) * CROCODILE_IDLE_SWAY_AMP
}

/**
 * The gripped lunge's hard deadline (point 186): the grip normally ends when the
 * victim's caught-countdown runs out, but a victim REMOVED mid-grip (streamed out
 * in a chunk despawn, taken by another system) freezes that countdown and would pin
 * the crocodile forever. So the grip also expires after gripSeconds of held time,
 * releasing the crocodile no matter what — the §19.8 "every started drama resolves"
 * rule (invariant I4). Pure over the accumulated grip time so it is unit-testable.
 */
export function crocodileGripExpired(gripHeldSeconds: number, gripSeconds: number): boolean {
  return gripHeldSeconds > gripSeconds
}

/**
 * Whether a gripping crocodile still holds an UNRESOLVED catch and must keep
 * holding — it may NOT slink home, idle or roam while this is true (design.md
 * §19.16, point 250). A crocodile owns its victim through the whole §19.8
 * struggle window AND the sink that follows the kill (the river keeps the body,
 * no bank carcass): the prey's dissolve/removal is DRIVEN BY the croc's feed,
 * never a decoupled carcass the croc swam away from while it dissolved on its
 * own (the reported bug — a snapped catch, the croc gone, the prey still
 * consuming itself). Resolved (returns false) only once the victim is freed (a
 * drive-off clears the grip via the retreat flag) or its sinking body has fully
 * gone.
 *
 *   struggle: caught still counting down            -> held
 *   sink:     killed, body dissolving in the water  -> held (the croc drags it under)
 *   done:     freed, or the body fully dissolved    -> released
 *
 * Pure over the victim's state fields so the coupling is unit-testable.
 */
export function crocodileHoldsCatch(
  gripped: boolean,
  caught: number | undefined,
  dead: boolean,
  dissolve: number | undefined,
): boolean {
  if (!gripped) return false
  if (caught !== undefined) return true
  if (dead && dissolve !== undefined && dissolve > 0) return true
  return false
}

/** A landed vulture's hover above its own ground (point 128): clears the
 *  body sphere's ~0.096 reach below the group origin (buildVulture,
 *  src/render/fauna.ts) with margin, so the pecking body never clips. */
export const LANDED_BIRD_HOVER = 0.15

/**
 * Local y of a landed bird over its flock's base point so it stands ON ITS
 * OWN ground (point 128): the terrain under the bird lifts it — positive
 * only, falling ground never pulls a bird down — the hover keeps the pecking
 * body clear, the hop is the feeding bounce. ONE rule shared by the kill
 * flock and the ground scavenger, so the two systems cannot drift apart
 * again (the scavenger's old inline copy hovered at 0.05, below the body's
 * own reach — the user's sunken bird on rising ground).
 */
export function landedBirdY(groupBaseY: number, groundUnderBird: number, hop: number): number {
  const lift = Math.max(0, Math.max(0, groundUnderBird) - groupBaseY)
  return lift + LANDED_BIRD_HOVER + hop
}

/**
 * Standing height anchored to the rendered water sheet (point 196): every
 * water occupant (a struggling calf, a wading parent, a bathing drinker)
 * measures its body from the SURFACE, dipped by its own depth — never from
 * the carved bed, which sits far below the sheet mid-channel. `surface` is
 * the resolved waterSurfaceY sample; a missed edge texel falls back to the
 * bed plus the ribbon's nominal lift.
 */
export function sheetAnchorY(surface: number | null, bedHeight: number, dip: number): number {
  return (surface ?? bedHeight + 0.3) - dip
}

/**
 * A clash's body height at its RENDERED (lunge-offset) spot (point 565): the
 * shove moves the drawn body off the sim spot, and on a slope a.y — the sim
 * spot's ground — left it under the turf it lunged into (the warthog firing
 * of the anchoring tripwire). On land it stands on that spot's own ground and
 * rises by the pose's lift; over water (a fight never steps there, but the
 * offset can reach a bank's edge) it keeps the sim height.
 */
export function clashBodyY(type: string, height: number, simY: number, lift: number): number {
  return (type === 'water' || type === 'ocean' ? simY : groundedBodyY(height)) + lift
}

/**
 * The drink pose's body height at the RENDERED (slid) spot (point 196): on
 * land the body stands on that spot's own ground, over the water's edge a
 * bather rides the sheet chest-deep. It belongs to the slid spot only — a
 * branch that renders the animal back at its sim spot must resync to a.y
 * (point 565: a parent guarding its calf kept the low bank height inland).
 */
export function drinkPoseBodyY(type: string, height: number, surface: number | null): number {
  return type === 'water' ? sheetAnchorY(surface, height, 0.32) : Math.max(0.02, height)
}

/**
 * A shoreline wader's standing height (point 196): legs in the shallow sheet
 * (a fixed wade depth below the surface), but never below its own bed — on
 * the shallow edge it simply stands on the bottom. The flat 0.02 this
 * replaces buried whole flocks on elevated lakes and floated them over low
 * banks.
 */
export function waderStandY(bedHeight: number, surface: number | null): number {
  const bed = Math.max(0.02, bedHeight)
  return Math.max(bed, sheetAnchorY(surface, bedHeight, 0.25))
}

/** That bird's clearance above its own ground — the verify hook's metric,
 *  by construction never below LANDED_BIRD_HOVER. */
export function landedBirdClearance(groupBaseY: number, groundUnderBird: number, hop: number): number {
  return groupBaseY + landedBirdY(groupBaseY, groundUnderBird, hop) - Math.max(0, groundUnderBird)
}

/**
 * The landed vulture's local extents (buildVultureLanded, src/render/
 * faunaVulture.ts; point 1498): the eight corners of its conservative
 * box from the pure shape numbers (src/render/vultureShape.ts). A landed bird
 * now folds its wings, so the deep end is the feet and, under the peck pose,
 * the beak or the tail — the corners bound the real mesh from outside (tested
 * in faunaVulture.test.ts), so the lift they drive always clears it.
 */
const VULTURE_LOW_EXTENTS: readonly (readonly [number, number, number])[] = vultureLandedCorners()
const VULTURE_BOX = vultureLandedBox()

/**
 * The LOWEST point of a landed bird's POSED geometry below its origin (points
 * 202 + 217). The peck/bob feed animation applies TWO rotations to the bird:
 * a forward pitch AND its heading yaw (`bird.rotation.set(pitch, yaw, 0)` in
 * Wildlife.tsx). Point 202 modelled only the pitched HEAD as the deep end, but
 * the SPREAD WINGS reach far out in ±x, and under the pose a wing tip on the
 * descending side of the yaw swings well BELOW the head — the reported
 * wing-through-ground clip (point 217). So the depth is the min y of the whole
 * posed extent set (body, head, both wing tips), not the head alone. The y of a
 * local point under Euler XYZ (z = 0) is
 *   y' = sin(pitch)·sin(yaw)·x + cos(pitch)·y − sin(pitch)·cos(yaw)·z
 * — the `sin(pitch)·sin(yaw)·x` term is the wing-tip dip point 202 missed.
 * Floored at the body reach so a flat pose still clears the pecking body, and
 * scaled with the render scale. ONE shared rule for the kill flock and the
 * ground scavenger (point 128) — do not fork a second clearance path.
 */
export function landedBirdLowestDepth(pitch: number, yaw: number, scale: number): number {
  const s1 = Math.sin(pitch)
  const c1 = Math.cos(pitch)
  const s2 = Math.sin(yaw)
  const c2 = Math.cos(yaw)
  let minY = Infinity
  for (const [x, y, z] of VULTURE_LOW_EXTENTS) {
    const yp = s1 * s2 * x + c1 * y - s1 * c2 * z
    if (yp < minY) minY = yp
  }
  return Math.max(-VULTURE_BOX.minY, -minY) * scale
}

/** Ground-sample offsets under a landed bird's EXTENTS — centre, both flanks
 *  (the folded box's ±x), the pecking head and the tail tip — rotated by
 *  the bird's yaw, so a slope rising under a spread wing or under the head is
 *  seen by the lift (point 202). */
export function birdExtentOffsets(yaw: number, scale: number): [number, number][] {
  const local: [number, number][] = [
    [0, 0],
    [VULTURE_BOX.maxX * scale, 0],
    [VULTURE_BOX.minX * scale, 0],
    [0, VULTURE_BOX.maxZ * scale],
    [0, VULTURE_BOX.minZ * scale],
  ]
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return local.map(([x, z]) => [x * c + z * s, -x * s + z * c])
}

/** Pose-aware landed-bird y (points 202 + 217): the point-128 positive-only
 *  lift onto the HIGHEST ground under the bird's extents, plus a clearance
 *  derived from the posed geometry's lowest point — head AND spread wing tips
 *  under the pitch/yaw pose (never the flat hover) — plus the hop. */
export function landedBirdYPosed(
  groupBaseY: number,
  maxGroundUnder: number,
  hop: number,
  pitch: number,
  yaw: number,
  scale: number,
): number {
  const lift = Math.max(0, Math.max(0, maxGroundUnder) - groupBaseY)
  return lift + landedBirdLowestDepth(pitch, yaw, scale) + 0.06 + hop
}

/** The posed bird's LOWEST-POINT clearance above its own highest ground — the
 *  verify metric; by construction never below the 0.06 margin, and a group
 *  pre-lift bug (the point-185 double lift) still blows past any upper cap. The
 *  lowest point now includes the wing tips (point 217), so this is the wing-tip
 *  clearance, not merely the head's. */
export function landedBirdClearancePosed(
  groupBaseY: number,
  maxGroundUnder: number,
  hop: number,
  pitch: number,
  yaw: number,
  scale: number,
): number {
  return (
    groupBaseY +
    landedBirdYPosed(groupBaseY, maxGroundUnder, hop, pitch, yaw, scale) -
    landedBirdLowestDepth(pitch, yaw, scale) -
    Math.max(0, maxGroundUnder)
  )
}

/** Ordinary prey walk speed (units/s) — the unhurried gait (e.g. the walk back
 *  after a water rescue). The rescue burst is measured against this. */
export const PREY_WALK_SPEED = 3

/**
 * The rescue burst (design.md §19.8, point 127): a parent racing to save its
 * young moves at its ordinary walk times ONE calibratable adrenaline factor
 * (balance.family.rescueBurst) — the single rule behind all four rescue
 * drives (charge, shield, guard, wade to a struggling calf), replacing four
 * hand-set constants. Floored at the walk itself so a debug edit can tune the
 * burst down but never turn a rescue into a stroll slower than walking.
 * GRIEF drives are NOT rescues (nobody can be saved) and keep their own
 * speeds: the trample charge (point 119), the vigil walk (point 121) and the
 * waterfall plunge — do not "unify" them onto this rule.
 */
export function rescueSpeed(burst: number, walk: number = PREY_WALK_SPEED): number {
  return walk * Math.max(1, burst)
}

/**
 * Wading speed in the water (points 122/127): the swollen current that can
 * drown the calf brakes its rescuer too — in the water the burst speed is
 * divided by the season flow factor (wet ~1.8), so the rains' drowning drama
 * stays reachable however hard the parent sprints. A tame or dry-season flow
 * (factor <= 1) never speeds the wader up beyond the burst.
 */
export function wadeSpeed(rescue: number, flowFactor: number): number {
  return rescue / Math.max(1, flowFactor)
}

/**
 * Where an elephant may step (point 126): roaming herds keep to their spawn
 * biomes (savanna/jungle), but a MOURNING herd walks to the bones across any
 * land — the graveyard sits in dry country, and a herd frozen at a desert or
 * mountain texel on the way would never reach the site (the observed failure:
 * relocated mourners standing eternally still one biome border short of the
 * bones). Water stays refused either way — the water dramas own that ground.
 * An elephant STANDING on foreign land (e.g. the graveyard's dry ground after
 * its vigil ended) may always step onto land: the biome rule only stops a
 * roamer from ENTERING foreign ground, never from walking free of it — a
 * herd must not end pinned where its mourning walk took it.
 */
export function elephantStepAllowed(terrain: string, mourning: boolean, standingOn?: string): boolean {
  if (terrain === 'water' || terrain === 'ocean') return false
  if (mourning) return true
  if (standingOn !== undefined && standingOn !== 'savanna' && standingOn !== 'jungle') return true
  return terrain === 'savanna' || terrain === 'jungle'
}

/**
 * The vigil's hard deadline (point 126): the hold window plus a walk-in grant
 * of TWICE the straight-line time — the gentle turn cap arcs the herd in, so
 * a herd drawn at the radius edge would otherwise spend its whole hold window
 * still approaching (or turn away before reaching the bones). The deadline
 * still guarantees the vigil always resolves — never a pinned herd.
 */
export function mournDeadline(now: number, distToTarget: number, holdSeconds: number, speed: number): number {
  return now + holdSeconds + (distToTarget / speed) * 2
}

/**
 * Where a scripted predator enters the stage (the hunt, and the vigil's drawn
 * predator of point 121 (f)): around the centre (cx, cz) it probes 16 bearings
 * from a random start angle on rings from `minR` out to `maxR` and returns the
 * first point OFF the rendered frame, so the predator walks in rather than
 * popping into sight. Without an `offScreen` predicate the `minR` ring point is
 * used; with every probe on screen, the `maxR` ring point.
 */
export function offscreenRingSpawn(
  cx: number,
  cz: number,
  minR: number,
  maxR: number,
  rand01: number,
  offScreen?: (x: number, z: number) => boolean,
): { x: number; z: number } {
  // A scripted predator (the hunt lion, the vigil-drawn predator) must never
  // POP into the rendered frame beside its prey (point 195, the 165/172/183
  // class). Probe angles at increasing radii from minR to maxR and return the
  // FIRST point that is off the rendered frame — nearest-first, so the run-in
  // is as short as the frustum allows. `offScreen` projects a world point
  // through the LIVE camera (the true frustum, not an assumed radius — the
  // point-172 lesson). With no camera mounted (predicate omitted) the minR ring
  // is used.
  const ringPoint = (r: number, k: number, probes: number) => {
    const ang = rand01 * Math.PI * 2 + (k * Math.PI * 2) / probes
    return { x: cx + Math.cos(ang) * r, z: cz + Math.sin(ang) * r }
  }
  if (!offScreen) return ringPoint(minR, 0, 1)
  const PROBES = 16
  const RINGS = 6
  for (let ring = 0; ring <= RINGS; ring++) {
    const r = minR + ((maxR - minR) * ring) / RINGS
    for (let k = 0; k < PROBES; k++) {
      const p = ringPoint(r, k, PROBES)
      if (offScreen(p.x, p.z)) return p
    }
  }
  // Every probe on-screen (a very wide zoom past the abort ring): the spawn is
  // then visible — start as far out as allowed so the run-in is maximal.
  return ringPoint(maxR, 0, 1)
}

/**
 * Streaming despawn verdict for one ground animal (design.md §19.4): judge
 * the animal by where it STANDS, never only by its birth chunk. Roamers and
 * fleers drift chunks away from where they spawned (elephant roam, flight,
 * water crossings), and a zoom-in collapses the despawn ring in one frame —
 * culling by birth-chunk membership deleted animals still in sight beside the
 * player (the sporadic mid-view vanish; its TRAA ghost read as scattered
 * body parts). Verdict:
 *  1. dead carcasses (they dissolve on screen) and untagged animals (e.g.
 *     injected by the verification) are always kept — unchanged;
 *  2. birth chunk still live — kept, no re-home;
 *  3. birth chunk gone but the chunk under its feet is live — kept AND
 *     re-homed there, so future culls judge it where it stands;
 *  4. outside every live chunk — kept while within the despawn ring of the
 *     player OR while the LIVE frustum shows it (`onScreen` projects through
 *     the real camera, never an assumed radius — the point-172 doctrine; this
 *     backstop covers the debug wide-zoom corner where the ring lies inside
 *     the frame);
 *  5. otherwise dropped.
 */
export function keepStreamedAnimal(
  a: { dead?: boolean; chunk?: string; x: number; z: number },
  liveChunkHas: (key: string) => boolean,
  chunkSize: number,
  playerX: number,
  playerZ: number,
  despawnR: number,
  onScreen: (x: number, z: number) => boolean,
): { keep: boolean; rehomeTo?: string } {
  if (a.dead || a.chunk === undefined) return { keep: true }
  if (liveChunkHas(a.chunk)) return { keep: true }
  const cur = `${Math.floor(a.x / chunkSize)},${Math.floor(a.z / chunkSize)}`
  if (liveChunkHas(cur)) return { keep: true, rehomeTo: cur }
  if (Math.hypot(a.x - playerX, a.z - playerZ) <= despawnR) return { keep: true }
  if (onScreen(a.x, a.z)) return { keep: true }
  return { keep: false }
}

/**
 * Which chunk keys must stay in the spawned-chunks set after a despawn pass
 * (design.md §19.4, point 278 — the dressing must NOT grow over a session).
 *
 * The streaming despawn frees a chunk key by DISTANCE alone, and `spawnChunk`
 * re-seeds a chunk deterministically whenever it re-enters the spawn ring. But
 * `keepStreamedAnimal` re-homes a roamer whose birth chunk despawned into the
 * live cell under its feet, so the roamer OUTLIVES its birth chunk's key. When
 * the player returns, that birth chunk re-seeds — a SECOND copy of the same
 * deterministic animals — while the re-homed original still lives. Over a
 * session of back-and-forth that duplicates ~one animal per re-home per round
 * trip: the instanced wildlife count (and its triangles) climbs without bound
 * at a fixed anchor, the point-276/278 regression.
 *
 * Root fix: a birth chunk's key is retained as long as ANY animal still in the
 * herd lists (alive, or a carcass not yet removed) originates there, so
 * `spawnChunk` never re-seeds a chunk whose animals are still present; `dead`
 * is not consulted. Distance still frees a chunk once its animals have
 * genuinely despawned. Returning to a fixed anchor therefore converges to a
 * constant count. A re-homed animal carries an immutable `origin` (its birth
 * chunk); one never re-homed has none, and its current `chunk` is still its
 * birth chunk.
 */
export function retainedSpawnChunks(
  spawned: Iterable<string>,
  animals: Iterable<{ dead?: boolean; origin?: string; chunk?: string }>,
  despawned: (key: string) => boolean,
): Set<string> {
  const alive = new Set<string>()
  for (const a of animals) {
    const key = a.origin ?? a.chunk
    if (key !== undefined) alive.add(key)
  }
  const out = new Set<string>()
  for (const key of spawned) {
    // Keep a chunk in range as before; keep an out-of-range chunk only while it
    // still owns a living (re-homed) animal, so its respawn cannot duplicate.
    if (!despawned(key) || alive.has(key)) out.add(key)
  }
  return out
}

/**
 * One step of a scripted walk under the land constraint (design.md §19.5,
 * point 83): the predator's walk-off must never enter the open ocean — like
 * every streamed animal, it deflects along the coast instead. Tries the
 * intended heading first, then swings alternately outward up to ±90°; if
 * every probe is blocked (a dead-end spit), it stands rather than swims.
 *
 * `maxTurn` is how far that swing may reach, in 15° steps — 6 (±90°) by
 * default, the open-country case this was written for, where a coast is never
 * something a walker has to turn ROUND. Inside a settlement it is: huts, fences
 * and a bounded play ground make pockets whose only way out is backwards, and a
 * caller that lives in one passes 12 (a full circle) so its mover turns around
 * instead of standing there (work-order 648).
 *
 * `course` is the heading this walker was ACTUALLY travelling on — pass `NaN`
 * (the default) to have none. Where it is given, a DEFLECTION may not undo the
 * step before it: the search first considers only the turns that keep the walker
 * within a quarter of the course it is on, and falls back to the full swing only
 * when none of those is free. The intended heading itself is never constrained —
 * a walker with a clear way ahead always takes it, however sharply it just
 * changed its mind.
 *
 * WHY IT EXISTS. The search takes the SMALLEST free turn, and which turns are
 * free depends on where the walker is standing — so the minimum flips between
 * two values that undo one another, frame after frame. Measured in a dead-end
 * lane 0.7 m wide: at the far end the child's smallest free turn was +30°, which
 * walked it back toward the wall; one step later +30° was shut and the smallest
 * free turn was +150°, which walked it out again; one step later +30° was free
 * once more. It shuffled between those two points for as long as it was sent
 * that way — a metre of walking every three seconds and no ground covered at
 * all, which is the user's "Kind zittert auf der Stelle herum". Measured in the
 * settlement he reported it in, one step in ten reversed the one before; in the
 * open, where there is nothing to go round, one in four hundred (work-order 648).
 *
 * `side` is the turn SENSE the caller has committed to — +1 for the turns that
 * add to the heading, −1 for the ones that subtract, 0 (the default) for the
 * symmetric search above. It is what lets a mover go ROUND something rather than
 * bounce off it: within each course pass the committed sense is searched whole
 * before the other sense is looked at, so the walker keeps hugging one
 * edge of an obstacle instead of taking whichever flank is momentarily nearer.
 * A caller with no commitment gets exactly the search this function always did.
 */
export function deflectedStep(
  x: number,
  z: number,
  heading: number,
  dist: number,
  blocked: (x: number, z: number) => boolean,
  lookahead = dist,
  maxTurn = 6,
  course = NaN,
  side = 0,
): { x: number; z: number; heading: number; moved: boolean } {
  // The PROBE reaches `lookahead` ahead while the STEP stays `dist`: a
  // single land cell poking into the water reads as blocked from outside,
  // so the walker never enters a one-cell dead end it must bounce out of.
  const probe = Math.max(dist, lookahead)
  const clear = (h: number) =>
    // Both the STEP TARGET and the far probe must pass `blocked`: the lookahead
    // alone let a walker step into a narrow channel with land beyond it.
    !blocked(x + Math.sin(h) * dist, z + Math.cos(h) * dist) &&
    !blocked(x + Math.sin(h) * probe, z + Math.cos(h) * probe)
  const take = (h: number) => ({
    x: x + Math.sin(h) * dist,
    z: z + Math.cos(h) * dist,
    heading: h,
    moved: true,
  })
  if (clear(heading)) return take(heading)
  // Consulted only in the keeping pass, which runs only with a finite course.
  const keeps = (h: number) => Math.cos(h - course) >= 0
  const swing = Math.max(0, maxTurn)
  // The committed sense is preferred over the other, but never over the COURSE:
  // giving the course up is a turn right round, and a walker that took one
  // merely because it was on its committed side would undo its own step — the
  // very reversal the course rule exists to forbid. So the course passes are
  // outermost, and the commitment only orders the search inside each of them.
  // With no commitment both senses are searched together, smallest turn first.
  const senses = side > 0 ? [[1], [-1]] : side < 0 ? [[-1], [1]] : [[1, -1]]
  // First the turns that keep the course, then — only if the walker is really
  // shut in — the ones that give it up.
  for (const keeping of Number.isFinite(course) ? [true, false] : [false]) {
    for (const signs of senses) {
      for (let step = 1; step <= swing; step++) {
        for (const sgn of signs) {
          const h = heading + sgn * step * (Math.PI / 12) // 15° steps
          if (keeping && !keeps(h)) continue
          if (clear(h)) return take(h)
        }
      }
    }
  }
  return { x, z, heading, moved: false }
}

/**
 * Escape-corridor heading for the predator walk-off (point 188). The old leave
 * course re-aimed at the pure RADIAL (away from the traveller) every frame; at a
 * coast pocket the radial points seaward, the per-step coast deflection points
 * along the beach, and the turn cap dragged the course back each frame — the
 * predator shuttled on the shoreline forever (the user's Cairo report). Instead
 * the leave phase PICKS its heading by corridor: sample `candidates` directions,
 * probe each in `stepLen` strides until `blocked` (ocean) or `maxSteps`, and
 * score = clear land distance + outwardWeight·cos(delta to the radial). The
 * highest score wins — clear land dominates and the outward term biases it —
 * so an inland detour beats a short seaward stub, while open country still
 * leaves radially.
 * The caller STICKS to the returned heading until its corridor closes (re-pick
 * on blocked-ahead only), so the choice cannot flip-flop between two flanking
 * corridors.
 */
export function escapeCorridorHeading(
  x: number,
  z: number,
  radial: number,
  blocked: (x: number, z: number) => boolean,
  stepLen = 2,
  maxSteps = 12,
  candidates = 16,
  outwardWeight = 8,
): number {
  let best = radial
  let bestScore = -Infinity
  for (let k = 0; k < candidates; k++) {
    const h = radial + (k / candidates) * Math.PI * 2
    let clear = 0
    for (let sIdx = 1; sIdx <= maxSteps; sIdx++) {
      if (blocked(x + Math.sin(h) * stepLen * sIdx, z + Math.cos(h) * stepLen * sIdx)) break
      clear += stepLen
    }
    const score = clear + Math.cos(h - radial) * outwardWeight
    if (score > bestScore) {
      bestScore = score
      best = h
    }
  }
  return best
}

/**
 * The flee step for a calf being run down by a land hunt (design.md §19.8,
 * point 157). It heads directly away from the hunter, then routes through
 * deflectedStep so whatever the caller's `blocked` predicate forbids turns it
 * aside instead of pinning it. At a CONCAVE sea
 * pocket the whole ±90° deflection fan lands in water and the direct step
 * dead-ends — the calf froze at the waterline while its parent was eaten
 * (point 226, the user's Cairo coast). That is not a genuine dead-end: land
 * runs along the shore beyond the fan, so the flight falls back to the
 * point-188 escape corridor — the longest clear-LAND heading over the full
 * circle, biased away from the hunter, STICKY across frames while the direct
 * flight stays blocked (`corridor` in → `corridor` out; re-picked only when its
 * way ahead closes, cleared by any successful direct step) so the choice
 * cannot flip-flop between the two along-shore corridors. Only when even the
 * corridor step dead-ends (water on every side) does the calf stand
 * (moved:false) for the catch to resolve — the "always resolves" rule. `dist`
 * stays CALF_FLEE_SPEED*dt (slower than the hunter, so the chase still ends);
 * the caller passes `blocked`: ocean-only for the chase victim (chaseFleeStep,
 * point 312), river/lake/ocean for the fighting quarry.
 */
export function calfFleeStep(
  cx: number,
  cz: number,
  hunterX: number,
  hunterZ: number,
  dist: number,
  blocked: (x: number, z: number) => boolean,
  lookahead = 0.8,
  corridor?: number,
): { x: number; z: number; heading: number; moved: boolean; corridor?: number } {
  const away = Math.atan2(cx - hunterX, cz - hunterZ)
  const direct = deflectedStep(cx, cz, away, dist, blocked, lookahead)
  if (direct.moved) return direct // open flight — the sticky corridor clears
  const probe = Math.max(dist, lookahead)
  let h = corridor
  if (h === undefined || blocked(cx + Math.sin(h) * probe, cz + Math.cos(h) * probe)) {
    // The outward weight scales with the probe stride so a short seaward stub
    // can never outscore a full-length along-shore corridor (with the default
    // stepLen 2 the predator walk-off's weight 8 keeps that margin; at the
    // calf's ~0.8 stride a fixed 8 would tie against 12·0.8 of clear land).
    h = escapeCorridorHeading(cx, cz, away, blocked, probe, 12, 16, probe * 4)
  }
  const step = deflectedStep(cx, cz, h, dist, blocked, lookahead)
  return { ...step, corridor: step.moved ? h : undefined }
}

/**
 * Seasonal multiplier on the river current for the §19.8 water drama
 * (point 122): the rains swell the rivers, the dry season tames them. Linear
 * between the two calibratable factors over the local wetness (0..1).
 */
export function seasonFlowFactor(wetness: number, dryFactor: number, wetFactor: number): number {
  const w = Math.min(1, Math.max(0, wetness))
  return dryFactor + (wetFactor - dryFactor) * w
}

/**
 * The flood-fed drama current (design.md §19.8, point 364): the HIGHER of the
 * wetness-fed factor and a flood-fed one. The flood level (0..1) times the
 * calibratable `floodScale` rides the same dry..wet ramp as the wetness, so a
 * remote-fed crest swells a river under a rainless sky (the Nile at Cairo in
 * October, the Okavango in Botswana's dry July) — and the result is never
 * lower than the wetness-fed factor alone.
 */
export function floodFlowFactor(
  wetness: number,
  flood: number,
  dryFactor: number,
  wetFactor: number,
  floodScale: number,
): number {
  return Math.max(
    seasonFlowFactor(wetness, dryFactor, wetFactor),
    seasonFlowFactor(flood * floodScale, dryFactor, wetFactor),
  )
}

const OKAVANGO_SITE = NATURAL_SITES.find((n) => n.id === 'okavango')

/**
 * The remote-fed flood level (0..1) of the water at a point (point 364): the
 * Nile flood on the Nile's own channel (`riverId === 'nile'`, the same stretch
 * whose ribbon rises with the flood, point 138), the Okavango flood within
 * `okavangoRadiusDeg` of the delta (point 139; the delta has no authored
 * river), 0 everywhere else — the other rivers follow their local rains.
 */
export function remoteFloodAt(
  riverId: string | null,
  lat: number,
  lon: number,
  day: number,
  startYear: number,
  okavangoRadiusDeg: number,
): number {
  if (riverId === 'nile') return nileFloodAt(day, startYear)
  if (OKAVANGO_SITE && Math.hypot(lat - OKAVANGO_SITE.lat, lon - OKAVANGO_SITE.lon) <= okavangoRadiusDeg) {
    return okavangoFloodAt(day, startYear)
  }
  return 0
}

/**
 * THE one place the §19.8 water dramas read their seasonal flow factor
 * (point 364): every drift, drowning, swim pace and rescue brake goes through
 * here, so no call site can keep keying on local wetness alone. The flood only
 * changes the current's FORCE — no water mask, ribbon width or clearance reads
 * this (§19.9's rise stays vertical).
 */
export function dramaFlowFactor(
  wetness: number,
  riverId: string | null,
  lat: number,
  lon: number,
  day: number,
  startYear: number,
  bw: { dryFlowFactor: number; wetFlowFactor: number; floodFlowScale: number; okavangoFloodRadiusDeg: number },
): number {
  const flood = remoteFloodAt(riverId, lat, lon, day, startYear, bw.okavangoFloodRadiusDeg)
  return floodFlowFactor(wetness, flood, bw.dryFlowFactor, bw.wetFlowFactor, bw.floodFlowScale)
}

/**
 * The crest takes the calf (design.md §19.8, point 364): a calf swimming a
 * family crossing in a current at or above the drown threshold is torn off its
 * line with a calibratable per-second chance (a hazard, so the frame rate does
 * not change the odds). It then becomes the ordinary struggling calf — the
 * drift, the parent's braked wade and the point-122 drowning window — the
 * existing drowning drama reached by a new road, never a new death.
 */
export function floodSweepsCrossingCalf(
  effectiveFlow: number,
  drownFlowThreshold: number,
  chancePerSecond: number,
  dt: number,
  roll: number,
): boolean {
  if (effectiveFlow < drownFlowThreshold || chancePerSecond <= 0 || dt <= 0) return false
  return roll < 1 - Math.exp(-chancePerSecond * dt)
}

/**
 * The tear of the crest (point 364): the swept calf is carried `units`
 * downstream at once, along the channel in small channelDriftStep steps, so it
 * leaves the parent's pulling reach and the braked wade after it plays out.
 * Stops early where the water ends.
 */
export function floodTearStep(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  units: number,
  isWater: (x: number, z: number) => boolean,
): { x: number; z: number } {
  const len = Math.hypot(dirX, dirZ)
  if (len < 1e-9 || units <= 0) return { x, z }
  const n = Math.ceil(units / 0.25)
  const sx = (dirX / len) * (units / n)
  const sz = (dirZ / len) * (units / n)
  let p = { x, z }
  for (let i = 0; i < n; i++) {
    const q = channelDriftStep(p.x, p.z, sx, sz, isWater)
    if (q.x === p.x && q.z === p.z) break
    p = q
  }
  return p
}

export type StruggleFate = 'struggling' | 'self-rescue' | 'drowned'

/**
 * The drown/self-rescue decision for an animal carried by the current
 * (design.md §19.8, point 122). Calm water is what the self-rescue was
 * always about: below the flow threshold an unaided animal clambers out
 * exhausted after `selfRescueSeconds` and NEVER drowns. At or above the
 * threshold the current is too strong to leave — the self-rescue must not
 * fire (otherwise nothing ever drowns), and after `drownSeconds` the river
 * takes the animal.
 */
export function waterStruggleFate(
  effectiveFlow: number,
  secondsInWater: number,
  selfRescueSeconds: number,
  drownSeconds: number,
  drownFlowThreshold: number,
): StruggleFate {
  if (effectiveFlow >= drownFlowThreshold) {
    return secondsInWater >= drownSeconds ? 'drowned' : 'struggling'
  }
  return secondsInWater > selfRescueSeconds ? 'self-rescue' : 'struggling'
}

/**
 * One downstream drift step that FOLLOWS the channel (point 122): the raw
 * tangent of the nearest river segment cuts every bend, and the swollen
 * wet-season drift slid the struggling animal ashore within seconds — where
 * the current dies and the drama fizzled. A step that would beach the animal
 * falls back to its lon-only then lat-only component, and if every candidate
 * is dry it stays put (still in the water at its old spot).
 */
export function channelDriftStep(
  x: number,
  z: number,
  stepX: number,
  stepZ: number,
  isWater: (x: number, z: number) => boolean,
): { x: number; z: number } {
  for (const [nx, nz] of [
    [x + stepX, z + stepZ],
    [x + stepX, z],
    [x, z + stepZ],
  ] as const) {
    if (isWater(nx, nz)) return { x: nx, z: nz }
  }
  return { x, z }
}

/**
 * The dry-season mire roll (design.md §19.8, point 123): a gambol bout that
 * ENDS at a lake bank whose season has dried to mud may stick the calf.
 * Deterministic over its inputs — the caller passes its own hash roll.
 */
export function mireRoll(
  bankDistDeg: number,
  bankReachDeg: number,
  wetness: number,
  drynessThreshold: number,
  chance: number,
  roll: number,
): boolean {
  if (bankDistDeg > bankReachDeg) return false // not at the water's edge
  if (wetness >= drynessThreshold) return false // the bank is firm outside the dry season
  return roll < chance
}

/**
 * The mire always resolves (the point-118 lesson): either a predator ends it
 * at the waterhole, or after `mireSeconds` the mud releases the calf.
 */
export function mireFate(secondsMired: number, mireSeconds: number): 'mired' | 'released' {
  return secondsMired >= mireSeconds ? 'released' : 'mired'
}

/**
 * The straggler's lameness roll (design.md §19.8, point 363): only a calf that
 * SURVIVED a hunt aimed at it — its parent drove the predator off, or the chase
 * broke off — may be left lame, and only on the calibratable chance. A calf
 * that was taken never rolls. The caller passes its own deterministic roll.
 */
export function lamenessRoll(calfSurvivedHunt: boolean, chance: number, roll: number): boolean {
  if (!calfSurvivedHunt) return false
  return roll < Math.min(1, Math.max(0, chance))
}

/** The highest lame speed factor: a lame calf is ALWAYS strictly slower than
 *  the herd's pace, whatever a debug edit sets (mirrors ELDER_SPEED_MAX). */
export const LAME_SPEED_MAX = 0.95

/**
 * The pace of a lame pair (point 363): the lame calf moves at the calibratable
 * factor, and its parent's stay-behind MIRRORS that pace — it does not leave
 * the calf (§19.8's constant), so both take the same factor. 1 when the calf is
 * not lame. Clamped into (0.05, LAME_SPEED_MAX] so the pair neither freezes nor
 * keeps the herd's pace.
 */
export function lamePaceFactor(lame: boolean, factor: number): number {
  if (!lame) return 1
  return Math.min(LAME_SPEED_MAX, Math.max(0.05, factor))
}

/**
 * The lameness always resolves (the point-118 lesson): after `healSeconds` the
 * limp ends and the pair rejoins the herd. A non-finite or negative window heals
 * at once, so no debug edit can leave a calf lame for good.
 */
export function lameFate(secondsLame: number, healSeconds: number): 'lame' | 'healed' {
  if (!Number.isFinite(healSeconds) || healSeconds <= 0) return 'healed'
  return secondsLame >= healSeconds ? 'healed' : 'lame'
}

/**
 * Where a lame calf limps to (point 363): the centroid of its LIVING herd-mates
 * within `radius`, skipping itself and its own parent (the stay-behind pair must
 * not chase its own position). Null when no mate is in reach — the pair then
 * stands; a streamed-away herd is the existing adoption/regroup case.
 */
export function herdCentroid(
  mates: readonly { x: number; z: number; dead?: boolean }[],
  x: number,
  z: number,
  radius: number,
  skip: (m: { x: number; z: number; dead?: boolean }) => boolean,
): { x: number; z: number } | null {
  let sx = 0
  let sz = 0
  let n = 0
  for (const m of mates) {
    if (m.dead || skip(m)) continue
    if (Math.hypot(m.x - x, m.z - z) > radius) continue
    sx += m.x
    sz += m.z
    n++
  }
  return n === 0 ? null : { x: sx / n, z: sz / n }
}

/**
 * The vicinity-seeding bounds (point 102 hardened by point 135a): the seeder
 * counts and places against a radius SHRUNK by `margin`, so the guarantee
 * "at least N region-typical animals within `radius`" keeps holding when
 * (1) the observer stands a few units off the settlement anchor (the player
 * measures from the leave point, the seeder from the anchor) and (2) the
 * seeded animals wander for a while before anyone counts. Animals loitering
 * at the outer edge no longer satisfy the count, and fresh seeds land well
 * inside — the per-frame top-up then keeps the pool full against drift.
 */
export function vicinitySeedBounds(
  radius: number,
  clearance: number,
  spread: number,
  margin: number,
): { countRadius: number; distMin: number; distMax: number } {
  const countRadius = Math.max(clearance + spread, radius - margin)
  return {
    countRadius,
    distMin: clearance + spread,
    // Placement + group spread must stay inside the SHRUNK radius.
    distMax: Math.max(clearance + spread, countRadius - 2 * spread),
  }
}

/**
 * Pick a placement anchor from deterministic candidates that is OUTSIDE the
 * rendered frame (design.md §19.5/§19.6, points 165/183 — a guarantee-seeded
 * group must never pop into view; the user report: "sie sollen nur außerhalb des
 * Sichtfeldes spawnen"). Returns the first off-screen LAND candidate, else null.
 * There is deliberately NO on-screen fallback: near water the off-screen
 * candidates can all be river/lake, and the old on-screen-land fallback POPPED a
 * herd into view mid-drive (point 183 — the user's Nile report). On null the
 * caller DEFERS (skips this frame and retries next frame, when the moving camera
 * exposes off-screen land) instead of placing on-screen. The caller supplies the
 * land and on-screen predicates, so this stays pure.
 */
export function pickOffscreenLandAnchor(
  candidates: ReadonlyArray<readonly [number, number]>,
  isLand: (x: number, z: number) => boolean,
  onScreen: (x: number, z: number) => boolean,
): readonly [number, number] | null {
  for (const c of candidates) {
    if (isLand(c[0], c[1]) && !onScreen(c[0], c[1])) return c // off-screen land — the only spot
  }
  return null // no off-screen land — the caller defers (point 183), never pops on-screen
}

/**
 * The vicinity top-up's per-ATTEMPT rand seed (design.md §2.5, point 102): each
 * seeding attempt for a place draws a FRESH candidate set. The old frozen seed
 * `(worldSeed ^ placeHash) + 0x102` was rebuilt identically every frame, so the
 * seeder re-tested the SAME 14 bearings forever — and with a STATIC camera (an
 * idle player right after leaving a settlement: the travel camera mounts
 * already settled and nothing moves it) a frame whose candidates all landed
 * on-screen or on water deferred identically on every later frame, and the
 * vicinity guarantee stalled below its minimum (the point-249 WebGPU flake:
 * count pinned one short across a full 25 sim-second poll). Striding the
 * attempt index by a golden-ratio constant decorrelates consecutive attempts'
 * whole candidate sets, so the seeder EXPLORES the ring over successive frames;
 * every attempt stays reproducible, and attempt 0 is the historical seed.
 */
export function vicinityAttemptSeed(
  worldSeed: number,
  placeHash: number,
  attempt: number,
): number {
  return (((worldSeed ^ placeHash) + 0x102 + Math.imul(attempt, 0x9e3779b1)) >>> 0)
}

/**
 * How many calves a herd group of `n` raises (design.md §19, point 169): a
 * calibratable fraction of the group size, but at least 1 (a herd of three or
 * more always raises a juvenile) and at most floor(n/2) so every calf can be
 * linked to its OWN distinct parent (the .child relation is 1:1). A group below
 * the family-life threshold of 3 raises none.
 */
export function calvesForGroup(n: number, fraction: number): number {
  if (n < 3) return 0
  return Math.max(1, Math.min(Math.floor(n / 2), Math.round(fraction * n)))
}

/**
 * The drinker catchment (design.md §19.13, point 120e, hardened by 135c):
 * how far from the water's AXIS a spawn may lie and still be given a shore
 * walk. Derived from the calibratable river half-width — the fixed 0.35 was
 * a hidden 0.17+0.18 of the scale-true width, and the point-136 widening
 * swallowed the whole drinking belt (the band between waterline and
 * catchment shrank toward zero, starving the dry-season gathering).
 */
export function drinkCatchment(riverWidthDeg: number, dryness: number): number {
  const d = Math.min(1, Math.max(0, dryness))
  // In the rains the belt nearly closes — water stands everywhere, so few
  // walk to the river (0.06 past the waterline); the dry season opens it
  // wide (0.43). The strict dry>wet ordering of point 120e follows from the
  // geometry instead of hanging on spawn-hash luck at one test site.
  return riverWidthDeg + 0.06 + 0.37 * d
}

// --- The food web (design.md §19.3) ------------------------------------------
// The predator/prey/region tables live in this pure module so the fit rules
// are unit-testable without a browser; Wildlife.tsx consumes them for the
// live hunts.

/** Hunt predators of ~1890 Africa (design.md §19). Each attacks the traveller
 *  on contact (§14); the lion is the apex. */
export type PredatorKind = 'lion' | 'cheetah' | 'leopard' | 'hyena'
/** Prey a predator hunts (design.md §19): grazers fitting its prey scheme. */
export type PreyKind = 'zebra' | 'wildebeest' | 'antelope' | 'warthog' | 'giraffe'

/** Food web (design.md §19): each predator's prey scheme. The grazers in turn
 *  feed on the grassland (they graze on open land), so predator → grazer →
 *  plants forms the chain. Lions and hyenas take the big grazers; the cheetah
 *  and leopard take smaller, faster game. The giraffe is LION-ONLY prey
 *  (point 124): cheetah, leopard and hyena do not take giraffe. */
export const PREDATOR_PREY: Record<PredatorKind, PreyKind[]> = {
  lion: ['wildebeest', 'zebra', 'antelope', 'warthog', 'giraffe'],
  hyena: ['wildebeest', 'zebra', 'warthog'],
  cheetah: ['antelope', 'warthog'],
  leopard: ['antelope', 'warthog'],
}
/** Region-appropriate grazers for ~1890 Africa (design.md §19). The eastern and
 *  southern plains hold the great herds; the wooded west/centre and the arid
 *  north offer a narrower range. A hunt's prey is the predator's scheme
 *  intersected with what the region holds, AND the ambient savanna herds are
 *  drawn from this SAME pool (point 208 A2: the visible herds must match the
 *  researched ranges, not appear anywhere savanna). Zebra and wildebeest are
 *  East/South plains species — absent from the West African/Congo savanna in
 *  1890 — and giraffes keep to the eastern and southern plains, so only there
 *  may a hunt take one (point 124). */
export const REGION_PREY: Record<RegionId, PreyKind[]> = {
  east: ['wildebeest', 'zebra', 'antelope', 'warthog', 'giraffe'],
  south: ['wildebeest', 'zebra', 'antelope', 'warthog', 'giraffe'],
  central: ['antelope', 'warthog'],
  west: ['antelope', 'warthog'],
  north: ['antelope', 'warthog'],
}

/** Is this animal already OWNED by another emergent drama (point 197, the 194
 *  seam pattern)? A fresh-victim scan — the crocodile lunge, the grass fire —
 *  must never claim an animal a different system already holds, or two dramas
 *  fight over one actor. Shared so both scans exclude the same set: a caught /
 *  in-water / mired / crossing / fire-trapped / fighting animal, or the hunt's
 *  chase victim. (The scan then adds its own extra gates: the croc needs a
 *  bank drinker or prey at the waterline; the fire needs a calf.) */
export function claimedByAnotherDrama(f: {
  caught?: number
  inWater?: number
  mired?: number
  crossing?: unknown
  fireTrapped?: number
  /** Running an intraspecies fight or chase (point 264) — a fighter is spoken
   *  for exactly like a caught or crossing animal. */
  fight?: unknown
  isLionVictim: boolean
}): boolean {
  return (
    f.caught !== undefined ||
    f.inWater !== undefined ||
    f.mired !== undefined ||
    f.crossing !== undefined ||
    f.fireTrapped !== undefined ||
    f.fight !== undefined ||
    f.isLionVictim
  )
}

/** Which predators roam each region (~1890 range, design.md §19). Lions
 *  everywhere; cheetahs and hyenas favour the open eastern/southern plains;
 *  leopards the wooded west/centre; the arid north holds lion, cheetah and
 *  leopard. Shared (point 208 A3) so the random-event system gates a predator
 *  attack by the SAME roster the rendered world uses — a hyena never attacks in
 *  a region that holds no hyenas. */
export const REGION_PREDATORS: Record<RegionId, PredatorKind[]> = {
  east: ['lion', 'cheetah', 'hyena', 'leopard'],
  south: ['lion', 'cheetah', 'hyena', 'leopard'],
  central: ['lion', 'leopard'],
  west: ['lion', 'leopard'],
  north: ['lion', 'cheetah', 'leopard'],
}

/** A hunt's cast, picked for the region where the hunt BEGINS (design.md §19):
 *  a region-appropriate predator, then prey from its food web that the region
 *  holds. A victim hunt keeps the victim's own species and needs a predator
 *  whose scheme holds it (point 124); the lion takes every prey kind, so it is
 *  the fallback. `rand` is drawn only where a pick is made, as before. */
export function pickHuntSpecies(
  region: RegionId,
  victimSpecies: PreyKind | null,
  rand: () => number,
): { predator: PredatorKind; prey: PreyKind } {
  const predPool = REGION_PREDATORS[region] ?? REGION_PREDATORS.east
  const fitPool = victimSpecies ? predPool.filter((p) => PREDATOR_PREY[p].includes(victimSpecies)) : predPool
  const predator = fitPool.length > 0 ? fitPool[Math.floor(rand() * fitPool.length)] : 'lion'
  if (victimSpecies) return { predator, prey: victimSpecies }
  const regionPrey = REGION_PREY[region] ?? REGION_PREY.east
  const preyPool = PREDATOR_PREY[predator].filter((p) => regionPrey.includes(p))
  const pool = preyPool.length > 0 ? preyPool : regionPrey
  return { predator, prey: pool[Math.floor(rand() * pool.length)] }
}

/** The decorative predators of ~1890 Africa as a species set (design.md §19):
 *  the four `PredatorKind`s plus the crocodile ambusher (§19.16). Read through
 *  isPredatorSpecies, so the orphan-adoption match can reject a predator as an
 *  adopter without importing the render module. */
const PREDATOR_SPECIES: readonly string[] = ['lion', 'cheetah', 'leopard', 'hyena', 'crocodile']
/** Is this species a predator (never an eligible adopter for an orphaned
 *  juvenile, design.md §19.8, point 262)? */
export function isPredatorSpecies(species: string): boolean {
  return PREDATOR_SPECIES.includes(species)
}

/** A minimal structural view of an adult candidate for orphan adoption — kept
 *  narrow so `findAdopter` is unit-testable without the full render `Animal`
 *  type. `species` is OPTIONAL because the render `Animal` carries none (its
 *  kind is the herd array it lives in): the live caller passes a HOMOGENEOUS,
 *  non-predator herd, so same-species and predator eligibility hold by
 *  construction; the pure test passes tagged objects so the same checks are
 *  still exercised. */
export interface AdoptionAdult {
  x: number
  z: number
  /** The adult's kind, when known — matched against the juvenile's and tested
   *  for predator-hood. Absent on the render `Animal` (herd-keyed). */
  species?: string
  /** A juvenile itself, never an adopter. */
  young?: boolean
  /** A dead animal never adopts. */
  dead?: boolean
  /** The adult's current calf, if any: an adult already raising a LIVE young is
   *  skipped so the §19.8 parent↔child relation the dramas read stays 1:1. */
  child?: { dead?: boolean } | null
  /** Standing vigil over its own killed young (point 121): never an adopter. */
  vigil?: unknown
  /** Seconds left in which a parent whose young was just killed adopts no
   *  other young (point 1213) — an adoptee would walk to it at the kill. */
  bereaved?: number
}

/** The escape run of a calf just freed by its parent's sacrifice (design.md
 *  §19.8, point 311): seconds left of the window in which the freed young runs
 *  clear of the predator that took its parent — counted down every frame and
 *  cleared at zero, a HARD deadline so the ending always resolves (invariant
 *  I4). `undefined` means no escape is running.
 *
 *  Exact boundary: the window is OVER once the remaining time has run to zero
 *  or below (a tick of exactly the remaining time ENDS it), so the escape can
 *  never outlive its balance value however the frame times fall. */
export function tickEscapeRun(escape: number | undefined, dt: number): number | undefined {
  if (escape === undefined) return undefined
  const left = escape - dt
  return left > 0 ? left : undefined
}

/** Is this young still running its §19.8 escape (point 311)? While it is, the
 *  point-262 adoption must keep its hands off: an adoption the instant the
 *  parent falls re-parents the calf, which then walks back to its adoptive
 *  parent — right past the feeding predator — instead of fleeing, and the
 *  sacrifice ending never reads as an escape. */
export function inEscapeRun(juvenile: { escape?: number }): boolean {
  return juvenile.escape !== undefined && juvenile.escape > 0
}

/** Is a §19.8 ending currently running on this young, so the point-262 adoption
 *  must wait (point 311)? Two states hold it off, both of them one ending in
 *  progress:
 *   - CAUGHT: a predator has the calf. Adopting it mid-struggle hands a passing
 *     herd-mate the parent role in the middle of someone else's drama — the new
 *     "parent" charges in for a calf it met a heartbeat ago, and its death (or
 *     its drive-off) rewrites an ending that was already resolving.
 *   - ESCAPING: the parent's sacrifice just freed it and it is running clear.
 *  Both are hard-bounded (the caught countdown, the escape deadline), so the
 *  hold always lifts and the adoption follows — deferred, never dropped. */
export function adoptionHeld(juvenile: { caught?: number; escape?: number }): boolean {
  return juvenile.caught !== undefined || inEscapeRun(juvenile)
}

/** A minimal structural view of the §19.8 parent↔child bond — kept narrow so
 *  the link bookkeeping is unit-testable without the render `Animal` type. */
export interface FamilyLinked {
  parent?: FamilyLinked
  child?: FamilyLinked
}

/**
 * Clear the §19.8 parent↔child bond on BOTH sides (point 341). Called wherever
 * an animal LEAVES the herd arrays — the streaming cull of design.md §19.4 and
 * the carcass removal — and by the separation resolve below.
 *
 * The cull removes an animal by distance from the player and used to clear
 * NEITHER side, which is where the family phantom was born: a calf kept its
 * streamed-out parent, and the follow branch only tests `!parent.dead` — a
 * culled parent is not dead — so the calf walked to a frozen phantom position
 * and nursed at nothing, while the orphan adoption (which waits for a DEAD
 * parent) never fired. With both sides cleared the very next adoption pass sees
 * a parentless juvenile and hands it a living herd-mate.
 *
 * Symmetric on purpose: a removed CALF must not leave its parent shielding a
 * ghost either. A back-reference that points elsewhere (a re-parented calf) is
 * left untouched, so severing one pair can never cut another's.
 */
export function severFamilyLinks(a: FamilyLinked): void {
  const parent = a.parent
  if (parent !== undefined) {
    if (parent.child === a) parent.child = undefined
    a.parent = undefined
  }
  const child = a.child
  if (child !== undefined) {
    if (child.parent === a) child.parent = undefined
    a.child = undefined
  }
}

/**
 * The separation window (design.md §19.8, point 341): how long this juvenile
 * has been out of reach of its parent, and whether the bond must now RESOLVE.
 *
 * The bond's own ending. A calf beyond its leash walks straight back to its
 * parent, and since the §19.5 water revision no river or lake stops that walk —
 * but a walk toward a parent it can never reach has no ending at all. So the
 * separation gets a hard deadline like every other §19.8 drama (invariant I4):
 * out of reach — farther than the follow radius — for longer than
 * `windowSeconds` resolves the bond, and the caller severs both links and hands
 * the calf to the orphan adoption (`findAdopter`), which gives it a living
 * parent nearby or leaves it an ordinary parentless juvenile.
 *
 * The clock runs ONLY while the calf is genuinely out of reach: back inside the
 * follow radius resets it, so a gambol at the leash edge or a short flight never
 * trips the window. A §19.8 ending already running on the young (`held` — caught
 * by a predator, or escaping after its parent's sacrifice) FREEZES the clock:
 * that drama owns the pair until it resolves (point 311's ordering).
 *
 * Boundary: the window is over once the accumulated time REACHES it (a tick
 * landing exactly on `windowSeconds` resolves), mirroring the escape run's hard
 * deadline. A `windowSeconds` of zero or less switches the window OFF — a debug
 * edit to zero must not sever every family bond on the next frame.
 */
export function tickFamilySeparation(
  separated: number | undefined,
  distance: number,
  followRadius: number,
  dt: number,
  windowSeconds: number,
  held = false,
): { separated: number | undefined; resolve: boolean } {
  if (held) return { separated, resolve: false } // the running ending owns the pair
  if (distance <= followRadius) return { separated: undefined, resolve: false } // in reach → clock reset
  if (windowSeconds <= 0) return { separated: undefined, resolve: false } // window off
  const t = (separated ?? 0) + dt
  if (t >= windowSeconds) return { separated: undefined, resolve: true }
  return { separated: t, resolve: false }
}

/**
 * Does the END of a juvenile's bond open the mourning window (design.md §19.8,
 * point 369)? THE TRIGGER IS DEATH, NOT DISTANCE. A bond ends two ways: the
 * parent DIES in the world (mourned), or the bond resolves administratively —
 * the parent was streamed out from under the calf, or the separation window
 * released a pair that drifted apart (point 341). Only the first is grieved: a
 * calf that simply lost track of its parent watched nothing happen, and a
 * mourning pose there would be a lie about what the PLAYER watched.
 */
export function orphanMourns(parent: { dead?: boolean } | null | undefined): boolean {
  return parent !== null && parent !== undefined && parent.dead === true
}

/**
 * Tick the orphan's mourning window (design.md §19.8, point 369): the seconds
 * left, or `undefined` once it has run out. The escape run's hard-deadline
 * shape, deliberately shared — the demeanour ALWAYS resolves back to play
 * (invariant I4), whatever else happens to the calf meanwhile.
 */
export function tickMourning(mourn: number | undefined, dt: number): number | undefined {
  return tickEscapeRun(mourn, dt)
}

/** Is this juvenile inside its §19.8 mourning window (point 369)? */
export function isMourning(young: { mourn?: number }): boolean {
  return young.mourn !== undefined && young.mourn > 0
}

/**
 * The play gate (design.md §19.8, point 369): may this juvenile break into a
 * gambol bout right now? `base` is the ordinary play condition (a playful
 * species, inside its leash, no hunt running); grief silences it for the whole
 * window, so an orphan whose parent has just died does not go straight back to
 * gambolling. DANGER outranks both — a seized or hunted calf takes its flight
 * branch long before this gate is consulted.
 */
export function calfMayPlay(base: boolean, young: { mourn?: number }): boolean {
  return base && !isMourning(young)
}

/**
 * Where a juvenile keeps (design.md §19.8, points 341/369): its LIVING parent —
 * the ADOPTIVE one once point 262 has found it, so being adopted changes WHO it
 * follows and not its demeanour, and the two mechanics never cancel each other —
 * or, for an orphan still inside its mourning window, the spot where its parent
 * fell. `null` for an ordinary parentless juvenile, which roams with the herd
 * exactly as before.
 *
 * The mourning anchor is a POINT, never a reference to the body: the carcass is
 * removed long before the window ends, and nothing may survive holding an animal
 * that is gone (point 341's lesson).
 */
export function juvenileAnchor(young: {
  parent?: { x: number; z: number; dead?: boolean }
  mourn?: number
  mournAt?: { x: number; z: number }
}): { x: number; z: number } | null {
  if (young.parent && young.parent.dead !== true) return young.parent
  if (isMourning(young) && young.mournAt) return young.mournAt
  return null
}

/** Orphan adoption (design.md §19.8, point 262): the nearest ELIGIBLE adult
 *  that can take in `juvenile`, or `null` when none is within `radius`. Eligible
 *  is a LIVE adult (not another juvenile) of the young's OWN species — the herds
 *  are single-species, so this is the nearest suitable herd-mate — that is NOT a
 *  predator, NOT the `killer` that just took the parent, NOT the juvenile itself,
 *  NOT already raising a live calf (the 1:1 relation cap), and NOT a parent
 *  mourning its own killed young (vigil or bereaved, point 1213). Same-species,
 *  live and non-predator together make re-linking safe: a returned adopter can
 *  always parent the young and drive its §19.8 defence/rescue/grief roles. The
 *  predator gate applies wherever the adult's `species` is known, the
 *  same-species gate where both sides carry one (the pure test); the live
 *  caller carries no species and enforces both by passing a homogeneous,
 *  non-predator herd.
 *
 *  A young inside a running §19.8 ending — CAUGHT by a predator, or escaping
 *  after its parent's sacrifice (point 311) — is not adoptable at all: the
 *  ending owns it until it resolves. Afterwards the ordinary adoption picks it
 *  up, so point 262's guarantee is deferred, never dropped. */
export function findAdopter<A extends AdoptionAdult>(
  juvenile: { species?: string; x: number; z: number; caught?: number; escape?: number },
  adults: readonly A[],
  radius: number,
  opts: {
    isPredator?: (species: string) => boolean
    killer?: A | null
    /** One further candidate barred from THIS adoption (point 341): the parent a
     *  separation resolve just released, so the freed calf is not handed straight
     *  back to the adult it spent the whole window failing to reach. */
    exclude?: A | null
  } = {},
): A | null {
  if (adoptionHeld(juvenile)) return null // the §19.8 ending resolves first (point 311)
  const isPredator = opts.isPredator ?? isPredatorSpecies
  const killer = opts.killer ?? null
  const excluded = opts.exclude ?? null
  const r2 = radius * radius
  let best: A | null = null
  let bestD2 = Infinity
  for (const a of adults) {
    if ((a as unknown) === (juvenile as unknown)) continue // never itself
    if (a === killer) continue // never the hunter that killed the parent
    if (a === excluded) continue // never the parent a separation just released (point 341)
    if (a.dead) continue // never a dead adult
    if (a.young) continue // must be an adult, not another juvenile
    if (a.species !== undefined) {
      if (isPredator(a.species)) continue // never a predator
      if (juvenile.species !== undefined && a.species !== juvenile.species) continue // own kind only
    }
    if (a.child && !a.child.dead) continue // already raising a live calf → keep 1:1
    if (a.vigil !== undefined) continue // mourning its killed young at the kill site
    if (a.bereaved !== undefined && a.bereaved > 0) continue // just lost its young (point 1213)
    const dx = a.x - juvenile.x
    const dz = a.z - juvenile.z
    const d2 = dx * dx + dz * dz
    if (d2 > r2) continue
    if (d2 < bestD2) {
      bestD2 = d2
      best = a
    }
  }
  return best
}

/** The ambient savanna herd a chunk seeds (point 208 A2): elephants roam every
 *  savanna broadly, but grazer herds are drawn from the region's own
 *  `REGION_PREY` pool so the visible world matches the hunt/vicinity/food-web
 *  rules (a giraffe or zebra never stands as "scenery" in a region that every
 *  other rule calls foreign). Returns null outside the herd-roll band. The roll
 *  bands preserve the prior herd density; only the SPECIES pick is region-gated. */
export function ambientSavannaSpecies(region: RegionId, roll: number): 'elephant' | PreyKind | null {
  if (roll < 0.12) return 'elephant'
  if (roll < 0.62) {
    const pool = REGION_PREY[region] ?? REGION_PREY.east
    const t = (roll - 0.12) / (0.62 - 0.12)
    return pool[Math.min(pool.length - 1, Math.floor(t * pool.length))]
  }
  return null
}

/** The two halves of the defence matrix (design.md §19.8, point 125): the
 *  prey's weapon strength and the predator's readiness to abandon a contested
 *  kill. The predator side runs INVERSELY along §14.1's tested danger order
 *  cheetah < leopard < hyena < lion (src/systems/events.ts — one ordering,
 *  two consumers). */
export interface DefenseWeights {
  preyWeapon: Record<string, number>
  predatorFlight: Record<string, number>
  /** Per-predator fragility under a strong parent's strike (point 146):
   *  scales the KILL outcome of parentAttackOutcome. The lion ships 0 —
   *  nothing kills a lion. */
  killFlight: Record<string, number>
  /** TEST-ONLY (point 177): when set, parentAttackOutcome returns this outcome
   *  regardless of the roll. The roll is hashed on the attacker's phase/position
   *  at resolution time, which drifts with the frame count (variable under load),
   *  so the 146/145c verifications used to RETRY until the roll landed a kill/
   *  drive-off; forcing the outcome makes that single attempt deterministic.
   *  Never set in normal play. */
  forceOutcome?: ParentAttackOutcome
}

/**
 * The parent's defence chance (design.md §19.8, points 124/125): how likely a
 * parent that reaches the predator over its calf drives the hunt off (both
 * live) instead of being taken in the calf's place. Not one number per prey —
 * a factor model over (prey, predator), legible as a RULE rather than dice:
 * weapon × flight, capped at 0.95 (no defence is a certainty). A species
 * missing on either side never defends — the sacrifice stays the norm.
 *
 * THE LINE (point 125): only a parent that ATTACKS ever consults this — the
 * charge and shield rescues (and point 146's revenge kill, killChance). A parent that
 * SURRENDERS never rolls: the vigil-keeper (121d), the trample-throw (119),
 * the waterfall plunge and the mired-calf charge (123) are chance-zero by
 * construction — they never call this helper.
 */
export function defendChance(prey: string, predator: string, weights: DefenseWeights): number {
  const weapon = weights.preyWeapon[prey]
  const flight = weights.predatorFlight[predator]
  if (weapon === undefined || flight === undefined) return 0
  return Math.min(Math.max(weapon * flight, 0), 0.95)
}

/** Resolves one attack: true — the parent drives this predator off (the calf
 *  is freed, the parent lives, the hunt leaves); false — the sacrifice.
 *  Deterministic — the caller passes its own hashed roll, never Math.random. */
export function parentDefends(
  prey: string,
  predator: string,
  roll: number,
  weights: DefenseWeights,
): boolean {
  return roll < defendChance(prey, predator, weights)
}

/**
 * The revenge chance (design.md §19.8, point 146): how likely a parent's
 * strike KILLS the predator outright instead of merely driving it off. Same
 * factor model as defendChance, at a higher bar: the (weapon − 0.5) gate
 * encodes "a RELATIVELY STRONG parent" — the antelope (0.25) kills nothing,
 * by construction — and killFlight the predator's fragility (the lion ships
 * 0: nothing kills a lion). Structurally killChance ≤ defendChance for every
 * pair: (w − 0.5)⁺ ≤ w, and the shipped killFlight never exceeds
 * predatorFlight (swept in the pure test).
 */
export function killChance(prey: string, predator: string, weights: DefenseWeights): number {
  const weapon = weights.preyWeapon[prey]
  const fragility = weights.killFlight[predator]
  if (weapon === undefined || fragility === undefined) return 0
  return Math.min(Math.max(Math.max(0, weapon - 0.5) * fragility, 0), 0.95)
}

/** Three-way resolution of one parent attack (design.md §19.8, points
 *  124/125/146). ONE roll decides, bands nested low to high: below killChance
 *  the predator dies where it stands ('kill'), below defendChance it is
 *  driven off ('driveOff'), else the parent is taken in the calf's place
 *  ('taken'). killChance ≤ defendChance holds for every pair, so the bands
 *  never invert. Only a parent that ATTACKS ever calls this — the surrender
 *  branches (vigil-keeper, trample-throw, waterfall plunge, mired calf)
 *  remain chance-zero by construction and never roll. */
export type ParentAttackOutcome = 'taken' | 'driveOff' | 'kill'
export function parentAttackOutcome(
  prey: string,
  predator: string,
  roll: number,
  weights: DefenseWeights,
): ParentAttackOutcome {
  if (weights.forceOutcome) return weights.forceOutcome // test-only determinism (point 177)
  if (roll < killChance(prey, predator, weights)) return 'kill'
  if (roll < defendChance(prey, predator, weights)) return 'driveOff'
  return 'taken'
}

// ---------------------------------------------------------------------------
// Intraspecies combat (design.md §19.17, point 264).
// Research: docs/intraspecies-combat-1890.md — which of the game's ~1890
// species genuinely fight their OWN kind, on which driver, and how lethally.
// The table below is that research made executable; nothing here is invented.
// ---------------------------------------------------------------------------

/** What drives a species' same-species fighting (research §1). */
export type FightDriver = 'musth' | 'dominance' | 'territorial' | 'resource'

/** One species' row of the researched fight table (docs/intraspecies-combat-1890.md §2/§4). */
export interface FightProfile {
  /** Does this species fight its OWN kind at all? A `false` row is the
   *  research's explicit "does not duel" verdict (§3), not a gap. */
  fights: boolean
  /** The driver behind it; absent on a non-fighting species. */
  driver?: FightDriver
  /** Relative rate at which an eligible adult carries the "wants to fight"
   *  disposition — multiplied by the calibratable balance rate. Tier A (§4)
   *  sits low and dramatic, the ritualised Tier B higher and (bar the
   *  giraffe's rare knock-down) harmless. */
  disposition: number
  /** Chance a CLASH kills the loser instead of ending in submission. Tier A
   *  species (§4) carry a real fatal branch; the ritualised Tier B ones
   *  resolve by one animal yielding — a fight the research says leaves no
   *  wound must not leave a carcass (the giraffe's necking keeps a small
   *  lethality for its rare knock-down death). Scaled by the calibratable balance
   *  lethality factor. */
  lethality: number
  /** Is the disposition SEEDED in the live world? A researched species whose
   *  locomotion is owned by a dedicated system — the elephant herd drive, the
   *  §19.16 crocodile ambush — or that has no ambient same-species population
   *  to fight (the predators exist only as the §19.8 lioness-and-cub family
   *  and as revenge carcasses) keeps its researched row but seeds nothing.
   *  OPEN: give those species the drive when their own systems can host it. */
  live: boolean
}

/**
 * The per-species fight table (docs/intraspecies-combat-1890.md §2 + §4). Every
 * animal the game renders has a row, so "does this one fight?" is answered by
 * the research rather than by whichever species a scan happened to reach.
 */
export const FIGHT_PROFILES: Record<string, FightProfile> = {
  // Tier A — a genuinely lethal same-species fight (research §4).
  // Zebra stallions fight over a harem: savage, occasionally fatal — and the
  // one Tier A species with an ambient same-species herd, so it carries the
  // drive in the live world.
  zebra: { fights: true, driver: 'dominance', disposition: 1, lethality: 0.75, live: true },
  // Musth bulls; the deadliest picture of the set, but an elephant's motion is
  // the herd drive's, not the shared roam core's.
  elephant: { fights: true, driver: 'musth', disposition: 0.4, lethality: 0.8, live: false },
  // Male coalitions and pride takeovers. No ambient lion population exists —
  // herds.lion holds the §19.8 lioness-and-cub family and revenge carcasses.
  lion: { fights: true, driver: 'territorial', disposition: 0.5, lethality: 0.7, live: false },
  leopard: { fights: true, driver: 'territorial', disposition: 0.5, lethality: 0.5, live: false },
  cheetah: { fights: true, driver: 'territorial', disposition: 0.4, lethality: 0.35, live: false },

  // Tier B — a visible contest that ends in submission (research §3/§4).
  // Necking bulls: mostly bruising, a rare knock-down death at high intensity.
  giraffe: { fights: true, driver: 'dominance', disposition: 1.2, lethality: 0.12, live: true },
  // Ritualised lek/rut clashes: the horns meet, nobody dies.
  wildebeest: { fights: true, driver: 'territorial', disposition: 1.6, lethality: 0, live: true },
  antelope: { fights: true, driver: 'territorial', disposition: 1.6, lethality: 0, live: true },
  // Boar shoving, padded by the facial warts.
  warthog: { fights: true, driver: 'dominance', disposition: 1.4, lethality: 0, live: true },
  // Breeding-ground territorial males — water-only, and the §19.16 ambush owns
  // a crocodile's every move.
  crocodile: { fights: true, driver: 'territorial', disposition: 0.5, lethality: 0, live: false },
  // Clan rank aggression is drive-off among adults; the lethal hyena cases are
  // cubs at the den, deliberately out of scope (research §4 Tier B).
  hyena: { fights: true, driver: 'dominance', disposition: 0.8, lethality: 0, live: false },

  // Tier C — squabbles, not duels (research §3): no fight mechanic at all.
  flamingo: { fights: false, disposition: 0, lethality: 0, live: false },
  vulture: { fights: false, disposition: 0, lethality: 0, live: false },
  plover: { fights: false, disposition: 0, lethality: 0, live: false },
}

/** The species that seed the live disposition — the researched fighters whose
 *  locomotion is the shared roam core (see `FightProfile.live`). */
export const FIGHTING_SPECIES: readonly string[] = Object.keys(FIGHT_PROFILES).filter(
  (s) => FIGHT_PROFILES[s].fights && FIGHT_PROFILES[s].live,
)

/** Does this species fight its own kind IN THE WORLD (research §2, live rows
 *  only)? An unknown species — anything not in the table — never does. */
export function speciesFightsOwnKind(species: string): boolean {
  const p = FIGHT_PROFILES[species]
  return p !== undefined && p.fights && p.live
}

/**
 * Does this individual take the "wants to fight" disposition on its roll? The
 * base rate is one calibratable balance value; the species' own row scales it,
 * so a ritual sparring species picks quarrels more often than a musth bull.
 * A non-fighting (or non-live) species never does, whatever the roll.
 */
export function wantsToFight(species: string, roll: number, rate: number): boolean {
  if (!speciesFightsOwnKind(species)) return false
  return roll < Math.max(0, rate) * FIGHT_PROFILES[species].disposition
}

/** Nearest same-species opponent within reach, or null. The caller supplies an
 *  ALREADY-ELIGIBLE list (alive, adult, not drama-claimed, off cooldown), so
 *  this stays a pure nearest-pick the test can drive without a scene. */
export function pickFightOpponent<T extends { x: number; z: number }>(
  x: number,
  z: number,
  candidates: readonly T[],
  radius: number,
): T | null {
  let best: T | null = null
  let bd = radius
  for (const c of candidates) {
    const d = Math.hypot(c.x - x, c.z - z)
    if (d < bd) {
      bd = d
      best = c
    }
  }
  return best
}

/**
 * The two interaction paths (point 264). BOTH want the fight → they CONVERGE,
 * running at each other until they meet. Only the aggressor wants it → it
 * HUNTS the other, which flees; that chase ends in a catch or a drive-off.
 */
export function fightApproach(selfWants: boolean, foeWants: boolean): 'converge' | 'hunt' {
  return selfWants && foeWants ? 'converge' : 'hunt'
}

/** How a running approach resolves this frame. */
export type FightApproachOutcome = 'approach' | 'clash' | 'driveOff'

/**
 * One step of the approach, for BOTH paths (point 264). Contact (`gap` down to
 * the contact radius) starts the clash. A HUNT additionally breaks off once the
 * quarry has been driven the calibratable drive-off distance FROM WHERE THE
 * BOUT BEGAN — the aggressor holds a patch, and once the other is off it the
 * aggressor is satisfied and no kill follows. Measured from the origin, not
 * from the shrinking gap, so BOTH endings are genuinely reachable: a quarry
 * jumped at close range is run down, one with room to run clears the patch
 * first. Both paths carry the §19.8 hard deadline (invariant I4) on top: a
 * converge that can never meet — a river between them, a body it cannot reach
 * — ends in the same peaceful break-off rather than running forever.
 */
export function fightApproachOutcome(
  mode: 'converge' | 'hunt',
  gap: number,
  quarryFromOrigin: number,
  elapsed: number,
  limits: { contactRadius: number; driveOffDistance: number; approachSeconds: number },
): FightApproachOutcome {
  if (gap <= limits.contactRadius) return 'clash'
  if (elapsed >= limits.approachSeconds) return 'driveOff'
  if (mode === 'hunt' && quarryFromOrigin >= limits.driveOffDistance) return 'driveOff'
  return 'approach'
}

/** The resolution of one clash. */
export interface FightResolution {
  /** Which of the pair lost — 'a' is the animal the caller passed first. */
  loser: 'a' | 'b'
  /** Did the loser DIE (its body enters the ordinary carcass system), or did
   *  it merely submit and withdraw? */
  lethal: boolean
}

/** Calibratable weights of the clash resolution (balance.fight). */
export interface FightWeights {
  /** Scales every species' researched lethality. */
  lethalityScale: number
  /** TEST-ONLY (the point-177 `forceOutcome` precedent): pins the lethal
   *  branch so a staged verification needs no retry-until-the-roll-lands loop.
   *  Never set in normal play. */
  forceOutcome?: 'death' | 'submission'
}

/**
 * Who loses, and does it die (point 264)? The loser is a SIZE-WEIGHTED roll —
 * the heavier animal wins the more often, p(a loses) = sizeB / (sizeA + sizeB),
 * so an even pair is a coin flip and a mismatch reads the way the picture
 * suggests. Whether the loss is fatal is the species' researched lethality
 * (docs/intraspecies-combat-1890.md §4) times the calibratable scale: the
 * lethal Tier A fight leaves a carcass, the ritualised Tier B clash ends with
 * the loser yielding and withdrawing unhurt (bar the giraffe's rare fatal
 * knock-down). Pure — the caller passes its own rolls; nothing here calls
 * Math.random.
 */
export function fightResolve(
  species: string,
  sizeA: number,
  sizeB: number,
  rollLoser: number,
  rollLethal: number,
  weights: FightWeights,
): FightResolution {
  const a = Math.max(1e-6, sizeA)
  const b = Math.max(1e-6, sizeB)
  const loser: 'a' | 'b' = rollLoser < b / (a + b) ? 'a' : 'b'
  const base = FIGHT_PROFILES[species]?.lethality ?? 0
  const chance = Math.min(1, Math.max(0, base * Math.max(0, weights.lethalityScale)))
  // A species the research calls non-lethal stays non-lethal whatever is
  // forced: the force pins a ROLL, it may not rewrite the table.
  const lethal =
    chance <= 0 ? false : weights.forceOutcome ? weights.forceOutcome === 'death' : rollLethal < chance
  return { loser, lethal }
}

/** Has this clash run its calibratable course? The single exit of the clash
 *  phase — and, with `fightApproachOutcome`'s deadline, the second half of the
 *  point-186 I4 guarantee that every started fight RESOLVES. */
export function clashOver(clashSeconds: number, duration: number): boolean {
  return clashSeconds >= Math.max(0, duration)
}

/** Where one fighter's body sits and points this frame, relative to its sim
 *  spot: a RENDER overlay only — `dx`/`dz` are never written back to the
 *  animal's position, so the shove cannot accumulate into a drift (the
 *  point-383 lesson). */
export interface ClashPose {
  /** Heading of the body. Off the contact bearing by the splay, so the pair
   *  makes a wedge from above instead of one straight line. */
  yaw: number
  /** Render offset from the sim spot (world units). */
  dx: number
  dz: number
  /** Nose-down positive, reared nose-up negative. */
  pitch: number
  /** How far the body rises so the pitched-down end keeps its feet down. */
  lift: number
}

/** Geometry of the clash pose (design.md §19.17, point 264) — pure, so the
 *  thing the picture depends on is assertable without a browser.
 *
 *  The bird's-eye looks down from ~60° at the achievable zooms, where an
 *  animal is a few dozen pixels: only the ground-plane arrangement and the
 *  height off it carry. Two bodies aimed straight at each other are one
 *  straight line from up there, which is why the first build photographed
 *  what looked like two animals standing. So this returns a SPLAY (each body
 *  turned off the contact bearing about its own head, so the muzzles stay
 *  locked while the rumps open into a wedge), a WHEEL of the locked pair about
 *  that contact point, a SHOVE that travels through the pair (one drives, the
 *  other gives ground; a small `gap` term works the contact open and shut), and
 *  an alternating REAR — one up on its hind legs while the other bores in low.
 *  That standing asymmetry is what reads as interaction; two identical bodies
 *  read as scenery.
 *
 *  Both sides must be called with the SAME `phase` (the aggressor's) so the
 *  two interlock rather than drifting into the same posture, and `intensity`
 *  (balance.fight.clashIntensity) scales the whole thing — 0 collapses it back
 *  to two animals standing nose to nose. */
export function clashPose(
  t: number,
  phase: number,
  aggressor: boolean,
  toFoe: number,
  intensity: number,
  g: ClashPoseGeometry = CLASH_POSE,
): ClashPose {
  const k = Math.max(0, intensity)
  const ph = phase * Math.PI * 2
  const side = aggressor ? 1 : -1
  const drive = Math.sin(t * g.rate + ph)
  const wheel = Math.sin(t * g.rate * 0.37 + ph) * g.wheel * k
  // Saturated, not a plain sine: the rear is HELD near its top for most of its
  // half-cycle and swaps quickly, so at ~4 instants in 5 one animal is plainly
  // up while the other bores in low. A plain sine rises and swaps slowly, which
  // left both bodies near level at whatever moment the eye (or the shutter)
  // happened to catch them.
  const rear = Math.min(1, Math.max(0, Math.sin(t * g.rate * 0.5 + ph + (aggressor ? 0 : Math.PI)) * 3))
  const yaw = toFoe + side * g.splay * k + wheel
  // Turning about the HEAD, not the body centre: translate back by what the
  // turn moved the muzzle, so the contact point holds and only the rump swings.
  let dx = g.headPivot * (Math.sin(toFoe) - Math.sin(yaw))
  let dz = g.headPivot * (Math.cos(toFoe) - Math.cos(yaw))
  const along = drive * g.shove * k * side + Math.sin(t * g.rate * 1.3 + ph) * g.gap * k
  dx += Math.sin(toFoe) * along
  dz += Math.cos(toFoe) * along
  const pitch = (g.drive * (1 - rear) - g.rear * rear) * k
  return { yaw, dx, dz, pitch, lift: Math.abs(Math.sin(pitch)) * g.stance }
}

/** Amplitudes of the clash pose above. Radians for the angles, world units for
 *  the distances; `rate` is the shove cycle in rad/s. */
export interface ClashPoseGeometry {
  splay: number
  headPivot: number
  wheel: number
  shove: number
  gap: number
  rear: number
  drive: number
  stance: number
  rate: number
}

/** The shipped amplitudes. Tuned against the rendered frame at the player's
 *  default zoom 0.5, where the pair spans a few dozen pixels. */
export const CLASH_POSE: ClashPoseGeometry = {
  splay: 0.62, // half-angle of the wedge the two bodies open into
  headPivot: 1.05, // local forward distance to the head — the pivot the splay turns about
  wheel: 0.45, // how far the locked pair swings about its contact point
  shove: 0.5, // how far the drive carries the pair along the contact line
  gap: 0.16, // how far the contact gap itself works open and shut
  rear: 0.95, // the front lifted on the rearing beat
  drive: 0.45, // the head dropped on the driving beat — heads low and forward, boring in
  stance: 0.66, // half the stance length: the rise that keeps the low end's feet down
  rate: 2.6, // a fast, worrying rhythm
}

/** A minimal structural view of one side of a bout, so the pair check below is
 *  testable without the render `Animal`. */
export interface FightSide {
  dead?: boolean
  /** Removed from the herd arrays (culled or consumed). */
  gone?: boolean
  fight?: { foe: FightSide }
}

/**
 * Must this bout be broken off before anything is driven (point 264, the point-341
 * lesson applied to the fight)? A bout is only alive while BOTH sides are alive,
 * present, and still hold EACH OTHER — the caller passes `self.fight.foe` as
 * `foe`, so only the foe's link back is tested here. Checked every frame, so a
 * fighter whose opponent died, was culled or was claimed by another drama is
 * released rather than left engaged with a body that is gone — which would keep
 * its drama flag, its fight pose and its no-flight standing forever.
 */
export function fightPairBroken(self: FightSide, foe: FightSide): boolean {
  return (
    self.dead === true ||
    self.gone === true ||
    foe.dead === true ||
    foe.gone === true ||
    foe.fight?.foe !== self
  )
}

// ---------------------------------------------------------------------------
// Elderly animals and natural death (design.md §19.18, point 265).
// Research: docs/fauna-behaviour-1890.md — which rendered animals visibly age
// (§10.7), how an elder behaves (§3), and how a natural death unfolds (§4/§5):
// a slowing decline, the vultures keyed on the downed animal (§4.4), the fall
// into the ordinary carcass system, and the elephant's drift to water — the
// real kernel the §4.4 graveyard folklore romanticises.
// ---------------------------------------------------------------------------

/** The species with an elderly variant (research §10.7): every rendered mammal
 *  that visibly ages. The crocodile has none (no legible aged cue, §2.4), nor
 *  have the birds. Mirrors `ELDER_BUILDERS` in src/render/fauna.ts. */
export const ELDER_SPECIES = [
  'elephant', 'giraffe', 'zebra', 'wildebeest', 'antelope', 'warthog',
  'lion', 'cheetah', 'leopard', 'hyena',
] as const

/** Does this species have an elderly variant at all? */
export function hasElderVariant(species: string): boolean {
  return (ELDER_SPECIES as readonly string[]).includes(species)
}

/** Is a free adult spawned elderly on its deterministic roll? `fraction` is the
 *  calibratable elderly share of adults (balance.elderly.fraction). */
export function isElderRoll(roll: number, fraction: number): boolean {
  return roll < Math.min(1, Math.max(0, fraction))
}

/** The highest elder speed factor allowed: an elder is ALWAYS strictly slower
 *  than a prime adult, whatever a debug edit sets (research §3.2). */
export const ELDER_SPEED_MAX = 0.95

/** An animal's speed multiplier for its age: 1 for a prime adult, the
 *  calibratable elder factor — clamped strictly below 1 and above 0 — for an elder. */
export function elderSpeedFactor(elderly: boolean | undefined, factor: number): number {
  if (elderly !== true) return 1
  return Math.min(ELDER_SPEED_MAX, Math.max(0.05, factor))
}

/** An elephant herd's shared pace (research §3.1: old elephants keep their place
 *  in the herd — the herd waits for its slowest living member rather than
 *  leaving it). Members already dying have left the herd's drive and do not count. */
export function herdPaceFactor(
  members: ReadonlyArray<{ elderly?: boolean; dead?: boolean; dying?: unknown }>,
  factor: number,
): number {
  let pace = 1
  for (const m of members) {
    if (m.dead || m.dying !== undefined) continue
    pace = Math.min(pace, elderSpeedFactor(m.elderly, factor))
  }
  return pace
}

/** Does this animal START a same-species fight (point 264) on its roll? An
 *  elder never does (research §3.2: it withdraws from contests). */
export function fightInitiates(species: string, elderly: boolean | undefined, roll: number, rate: number): boolean {
  if (elderly === true) return false
  return wantsToFight(species, roll, rate)
}

/**
 * The clash resolution with age (research §3.2): an elder ALWAYS loses to a
 * younger adult — whatever the size roll — and whether the loss is fatal stays
 * the species' researched lethality (`fightResolve`). Two elders, or two prime
 * adults, fall back to the ordinary size-weighted roll.
 */
export function fightResolveAged(
  species: string,
  a: { size: number; elderly?: boolean },
  b: { size: number; elderly?: boolean },
  rollLoser: number,
  rollLethal: number,
  weights: FightWeights,
): FightResolution {
  const res = fightResolve(species, a.size, b.size, rollLoser, rollLethal, weights)
  const ea = a.elderly === true
  const eb = b.elderly === true
  if (ea === eb) return res
  return { loser: ea ? 'a' : 'b', lethal: res.lethal }
}

/** Species whose ousted old male turns SOLITARY (point 265 spec; research §3.1):
 *  the grazers and the big cats. NOT the elephant — old bulls keep their status
 *  (§3.1) — and not the hyena, whose clan rank the research leaves a GAP. */
export const SOLITARY_ELDER_SPECIES: readonly string[] = [
  'zebra', 'wildebeest', 'antelope', 'warthog', 'giraffe', 'lion', 'cheetah', 'leopard',
]

/** Does an elder of this species withdraw from its herd/pride and live alone? */
export function elderTurnsSolitary(species: string): boolean {
  return SOLITARY_ELDER_SPECIES.includes(species)
}

/** The big cats whose ousted old MALE turns solitary (research §3.1): with no
 *  ambient pride or coalition in the world, he appears as the §19.8 hunt's
 *  lone hunter — the nomad that hunts alone. Never the hyena (clan rank). */
export const SOLITARY_ELDER_CATS: readonly string[] = ['lion', 'cheetah', 'leopard']

/** Is this hunt's predator an old ousted male hunting alone? Only a solitary
 *  elder cat on its calibratable elderly roll — never the cub hunt's hyena. */
export function huntPredatorElderly(predator: string, cubHunt: boolean, roll: number, fraction: number): boolean {
  return !cubHunt && SOLITARY_ELDER_CATS.includes(predator) && elderTurnsSolitary(predator) && isElderRoll(roll, fraction)
}

/** Where an ousted elder stands: `distance` from its group's anchor, on the
 *  side it was placed (or along `fallbackAngle` when it stood on the anchor). */
export function solitarySpot(
  ax: number,
  az: number,
  x: number,
  z: number,
  distance: number,
  fallbackAngle: number,
): { x: number; z: number } {
  let dx = x - ax
  let dz = z - az
  const d = Math.hypot(dx, dz)
  if (d < 1e-3) {
    dx = Math.sin(fallbackAngle)
    dz = Math.cos(fallbackAngle)
  } else {
    dx /= d
    dz /= d
  }
  return { x: ax + dx * distance, z: az + dz * distance }
}

/** The chance that an idle elder begins dying of old age within `dt` seconds,
 *  for a calibratable rate of natural deaths per elder per minute (a constant
 *  hazard, so the per-frame roll is frame-rate independent). */
export function naturalDeathChance(ratePerMinute: number, dt: number): number {
  const r = Math.max(0, ratePerMinute)
  const t = Math.max(0, dt)
  return 1 - Math.exp((-r * t) / 60)
}

/** Does an elder begin dying this frame, on its roll? Never at rate 0. */
export function naturalDeathStarts(roll: number, ratePerMinute: number, dt: number): boolean {
  return roll < naturalDeathChance(ratePerMinute, dt)
}

/** The dying animal's own state. `target`: undefined until resolved, then the
 *  spot it drifts to (an elephant's water or graveyard) or null for none. */
export interface DyingState {
  elapsed: number
  /** `elapsed` at the moment it went down; undefined while still on its feet. */
  downSince?: number
  target?: { x: number; z: number; kind: 'water' | 'graveyard' } | null
  /** It has reached its target (or never had one). */
  arrived?: boolean
}

/** The calibratable timing of a natural death (balance.elderly). */
export interface DyingTiming {
  /** Seconds from the first slowdown to the death. */
  seconds: number
  /** Share of `seconds` spent failing on its feet before it goes down. */
  downFraction: number
  /** An animal still short of its target goes down anyway at this multiple of
   *  the failing window — the hard deadline (invariant I4). */
  graceFactor: number
}

export type DyingStage = 'failing' | 'down' | 'dead'

const failSecondsOf = (t: DyingTiming) =>
  Math.max(0.01, t.seconds) * Math.min(0.95, Math.max(0.05, t.downFraction))

/**
 * One step of a natural death (research §5): FAILING on its feet, slowing,
 * for the failing window; then DOWN — distressed on the ground while the
 * vultures gather — for the rest of `seconds`; then DEAD. An animal with a
 * target (the elephant's water) goes down only once `arrived`, or at the grace
 * deadline. Every dying RESOLVES within `dyingDeadline` (invariant I4).
 * Mutates and returns the stage.
 */
export function stepDying(s: DyingState, dt: number, arrived: boolean, t: DyingTiming): DyingStage {
  const before = s.elapsed
  s.elapsed += Math.max(0, dt)
  const fail = failSecondsOf(t)
  const grace = fail * Math.max(1, t.graceFactor)
  if (s.downSince === undefined && s.elapsed >= fail && (arrived || s.elapsed >= grace)) {
    // It went down at the threshold it crossed within this tick, not at the
    // tick's end, so a long tick keeps its remainder (deadline holds exactly).
    s.downSince = Math.max(before, arrived ? fail : grace)
  }
  if (s.downSince === undefined) return 'failing'
  return s.elapsed - s.downSince >= Math.max(0.01, t.seconds) - fail ? 'dead' : 'down'
}

/** Has another drama taken a dying animal over — a predator's catch (or the
 *  hunt's victim), the water, the fire or a crossing? Then that drama decides
 *  its end and owns its body: the decline waits AND its failing/down pose is
 *  not drawn (one predicate for the sim pass and the render, point 265). */
export function dyingSuspended(
  a: { caught?: unknown; inWater?: unknown; fireTrapped?: unknown; crossing?: unknown },
  huntVictim: boolean,
): boolean {
  return huntVictim || a.caught !== undefined || a.inWater !== undefined ||
    a.fireTrapped !== undefined || a.crossing !== undefined
}

/** The latest a dying can resolve: the grace-extended failing window plus the down window. */
export function dyingDeadline(t: DyingTiming): number {
  const fail = failSecondsOf(t)
  return fail * Math.max(1, t.graceFactor) + (Math.max(0.01, t.seconds) - fail)
}

/** The progressive slowdown while failing: its speed multiplier falls linearly
 *  from 1 at the first symptom to `floor` at the end of the failing window,
 *  then holds the floor (so a late elephant still drifts on to its water). */
export function dyingSlowdown(elapsed: number, failSeconds: number, floor: number): number {
  const f = Math.min(1, Math.max(0, floor))
  const p = Math.min(1, Math.max(0, elapsed / Math.max(0.01, failSeconds)))
  return 1 - (1 - f) * p
}

/** The failing window in seconds for a timing (the slowdown's span). */
export function dyingFailSeconds(t: DyingTiming): number {
  return failSecondsOf(t)
}

/**
 * Where a dying ELEPHANT drifts (research §4.1/§4.2/§4.3): its last molars can
 * no longer grind coarse forage, so it seeks soft water-side vegetation and
 * dies there. Within `graveyardReach` of the §4.4 graveyard it goes there —
 * the place such water-side deaths have accumulated; else to the nearest
 * water found; with neither, nowhere (it dies where it stands). One animal's
 * drift — never a herd's pilgrimage (§4.3 MYTH).
 */
export function elephantDyingTarget(
  x: number,
  z: number,
  water: { x: number; z: number } | null,
  graveyard: { x: number; z: number },
  graveyardReach: number,
): { x: number; z: number; kind: 'water' | 'graveyard' } | null {
  if (Math.hypot(graveyard.x - x, graveyard.z - z) <= Math.max(0, graveyardReach)) {
    return { x: graveyard.x, z: graveyard.z, kind: 'graveyard' }
  }
  if (water) return { x: water.x, z: water.z, kind: 'water' }
  return null
}

/** Does a dying animal draw its vulture flock now? Only once it is DOWN — the
 *  flock keys on the distressed/downed animal, never a long pre-death circle
 *  over a walking one (research §4.4: the patient circling is embellished). */
export function dyingDrawsFlock(stage: DyingStage): boolean {
  return stage !== 'failing'
}

/** How far the downed animal has rolled onto its side, `secondsDown` after it
 *  went down: a fall over `fallSeconds`, easing into the lying roll of a body
 *  that is still alive (the carcass pose rolls a little further, PI/2.15). */
export const DYING_DOWN_ROLL = Math.PI / 2.5
export function dyingDownRoll(secondsDown: number, fallSeconds = 1.5): number {
  const p = Math.min(1, Math.max(0, secondsDown / Math.max(0.01, fallSeconds)))
  return DYING_DOWN_ROLL * (1 - (1 - p) * (1 - p))
}

// ---------------------------------------------------------------------------
// Bird flight escape and aerial predators (design.md §19.19; research:
// docs/fauna-behaviour-1890.md PART B). A flight-capable bird keeps a
// GROUND/TAKE-OFF/AIR state; a ground predator or an elephant reaches only a
// bird still on the ground (or caught in its take-off), never an airborne one.
// The raptors hunt airborne birds: the stoop guild by a SCRIPTED
// descend-and-strike event with a two-state high/low band — no persistent
// per-bird altitude (research B3/B4 item 10).
// ---------------------------------------------------------------------------

/** How a bird answers a ground threat (research B1 table). `fly`: a fast burst
 *  launch; `running`: the flamingo's laborious running take-off (a longer
 *  vulnerable window); `crouch`: the plover chick freezes and relies on
 *  camouflage; `none`: not a fly-to-escape prey bird (the vulture, mammals). */
export type BirdEscape = 'fly' | 'running' | 'crouch' | 'none'

export function birdEscapeMode(species: string, isJuvenile: boolean): BirdEscape {
  if (species === 'flamingo') return 'running'
  if (species === 'plover') return isJuvenile ? 'crouch' : 'fly'
  return 'none'
}

/** A bird's flight state. `t` counts seconds in the phase (in `air`: seconds
 *  since the last threat); `lift` is the rendered climb fraction 0..1. */
export interface BirdAirState {
  phase: 'takeoff' | 'air'
  t: number
  lift: number
}

export interface BirdAirCfg {
  /** Seconds from the first wingbeat until the bird is airborne. */
  takeoffSeconds: number
  /** Seconds without a threat before the airborne bird starts to settle. */
  settleSeconds: number
  /** Lift fraction gained / lost per second in the air. */
  climbRate: number
  descendRate: number
}

/**
 * One step of the ground/air machine. `undefined` is the GROUND state. A
 * threatened grounded bird starts its take-off; the take-off is committed (it
 * runs to the end even if the threat turns away); the airborne bird climbs
 * while threatened, and after `settleSeconds` without a threat it descends and
 * lands (returns `undefined`). Pure; returns the next state.
 */
export function birdAirStep(
  s: BirdAirState | undefined,
  threatened: boolean,
  dt: number,
  cfg: BirdAirCfg,
): BirdAirState | undefined {
  if (s === undefined) {
    if (!threatened) return undefined
    s = { phase: 'takeoff', t: 0, lift: 0 }
    if (cfg.takeoffSeconds <= 0) s = { phase: 'air', t: 0, lift: 0 }
    return s
  }
  if (s.phase === 'takeoff') {
    const t = s.t + dt
    return t >= cfg.takeoffSeconds ? { phase: 'air', t: 0, lift: 0 } : { phase: 'takeoff', t, lift: 0 }
  }
  const t = threatened ? 0 : s.t + dt
  if (t < cfg.settleSeconds) return { phase: 'air', t, lift: Math.min(1, s.lift + cfg.climbRate * dt) }
  const lift = s.lift - cfg.descendRate * dt
  return lift <= 0 ? undefined : { phase: 'air', t, lift }
}

/** Airborne — out of every ground hunter's reach (research B1). */
export function isAirborne(s: BirdAirState | undefined): boolean {
  return s !== undefined && s.phase === 'air'
}

/**
 * Can a GROUND predator (or an elephant's feet) reach this bird at
 * `distance`? Only while it is still on the ground or in its take-off — the
 * bird surprised late. An airborne bird is excluded whatever the distance.
 */
export function groundPredatorCanReach(s: BirdAirState | undefined, distance: number, reach: number): boolean {
  return !isAirborne(s) && distance <= reach
}

/** The plover chick's answer to a near threat: crouch and freeze (B1). */
export function chickShouldCrouch(threatDist: number, trigger: number): boolean {
  return threatDist < trigger
}

// --- Aerial predators (research B2.1) ----------------------------------------

/** Attack mode (research B2): `stoop` — the falcons and the two hawk-eagles,
 *  a descend-and-strike from height; `chase` — the accipiters' ambush from
 *  cover and level tail-chase (and the level dashers); `low` — the fish eagle's
 *  surface snatch and the harrier's low quartering, which may also take a bird
 *  still on the ground or the water. */
export type AerialGuild = 'stoop' | 'chase' | 'low'

export type AerialPredatorId =
  | 'peregrine' | 'lanner' | 'barbary' | 'taita' | 'eleonoras'
  | 'bonellisEagle' | 'africanHawkEagle' | 'ayresHawkEagle'
  | 'blackSparrowhawk' | 'africanGoshawk' | 'gabarGoshawk'
  | 'fishEagle' | 'marshHarrier'

/** Per raptor: its guild, render scale, and whether it takes the large prey
 *  bird (the flamingo) or only the small one (the plover). */
export const AERIAL_PREDATORS: Record<AerialPredatorId, { guild: AerialGuild; scale: number; largePrey: boolean }> = {
  peregrine: { guild: 'stoop', scale: 1, largePrey: true },
  lanner: { guild: 'stoop', scale: 1, largePrey: true },
  barbary: { guild: 'stoop', scale: 0.9, largePrey: false },
  taita: { guild: 'stoop', scale: 0.8, largePrey: false },
  eleonoras: { guild: 'chase', scale: 0.9, largePrey: false }, // mostly level manoeuvring
  bonellisEagle: { guild: 'chase', scale: 1.4, largePrey: true }, // the fast dashing attack
  africanHawkEagle: { guild: 'stoop', scale: 1.4, largePrey: true },
  ayresHawkEagle: { guild: 'stoop', scale: 1.2, largePrey: false },
  blackSparrowhawk: { guild: 'chase', scale: 1, largePrey: false },
  africanGoshawk: { guild: 'chase', scale: 0.9, largePrey: false },
  gabarGoshawk: { guild: 'chase', scale: 0.7, largePrey: false },
  fishEagle: { guild: 'low', scale: 1.6, largePrey: true },
  marshHarrier: { guild: 'low', scale: 1.1, largePrey: false },
}

/** Region-keyed aerial-predator pool (research B2.1/B4). `rare` marks the
 *  range-uncertain or localised entries (Taita, Eleonora's) that draw at the
 *  balance's rare weight. The East's wintering harriers are not named by the
 *  research and stay out (B5). */
export const AERIAL_PREDATOR_POOL: Record<RegionId, ReadonlyArray<{ id: AerialPredatorId; rare?: true }>> = {
  north: [{ id: 'barbary' }, { id: 'peregrine' }, { id: 'lanner' }, { id: 'eleonoras', rare: true }, { id: 'bonellisEagle' }],
  west: [
    { id: 'peregrine' }, { id: 'lanner' }, { id: 'africanHawkEagle' }, { id: 'ayresHawkEagle' },
    { id: 'blackSparrowhawk' }, { id: 'africanGoshawk' }, { id: 'gabarGoshawk' }, { id: 'fishEagle' },
  ],
  central: [{ id: 'ayresHawkEagle' }, { id: 'africanGoshawk' }, { id: 'blackSparrowhawk' }, { id: 'fishEagle' }],
  east: [
    { id: 'peregrine' }, { id: 'lanner' }, { id: 'taita', rare: true }, { id: 'africanHawkEagle' },
    { id: 'ayresHawkEagle' }, { id: 'blackSparrowhawk' }, { id: 'africanGoshawk' }, { id: 'gabarGoshawk' },
    { id: 'fishEagle' },
  ],
  south: [
    { id: 'peregrine' }, { id: 'lanner' }, { id: 'taita', rare: true }, { id: 'africanHawkEagle' },
    { id: 'ayresHawkEagle' }, { id: 'blackSparrowhawk' }, { id: 'gabarGoshawk' }, { id: 'africanGoshawk' },
    { id: 'marshHarrier' }, { id: 'fishEagle' },
  ],
}

/** Weighted pick from a region's pool, restricted to the raptors that can take
 *  the given prey (`large`: the flamingo). `roll` in [0, 1). Null when none can. */
export function pickAerialPredator(
  region: RegionId,
  roll: number,
  largePrey: boolean,
  rareWeight: number,
): AerialPredatorId | null {
  const pool = AERIAL_PREDATOR_POOL[region].filter((e) => !largePrey || AERIAL_PREDATORS[e.id].largePrey)
  let total = 0
  for (const e of pool) total += e.rare ? rareWeight : 1
  if (total <= 0) return null
  let r = Math.min(Math.max(roll, 0), 0.999999) * total
  for (const e of pool) {
    r -= e.rare ? rareWeight : 1
    if (r < 0) return e.id
  }
  return pool[pool.length - 1].id
}

/** Whether a guild may take this prey: the stoop and the chase need it
 *  AIRBORNE (an air-catch); the low guild also snatches it from the ground or
 *  the water surface. */
export function aerialCanTake(guild: AerialGuild, preyAirborne: boolean): boolean {
  return guild === 'low' || preyAirborne
}

/** The stoop's height gate — the two-state high/low band of the scripted
 *  event: the dive starts only from the HIGH band onto an airborne prey flying
 *  at or under the LOW band. */
export function stoopDiveAllowed(raptorY: number, preyY: number, preyAirborne: boolean, highY: number, lowY: number): boolean {
  return preyAirborne && raptorY >= highY - 1e-6 && preyY <= lowY
}

export interface AerialHuntCfg {
  highY: number // the stoop's high band (height above ground)
  lowY: number // the low band — the prey's flight ceiling for the stoop gate
  cruiseSpeed: number // the stooper's set-up flight at the high band
  diveSpeed: number // the plunge
  chaseSpeed: number // the level tail-chase / low glide
  strikeReach: number // 3D distance at which the strike resolves
  setupSeconds: number // minimum seconds high before the plunge
  diveCatchChance: number
  chaseCatchChance: number
  deadline: number // hard deadline on the hunting phases (I4)
  feedSeconds: number
  leaveSeconds: number // hard deadline on the departure (I4)
}

/** One aerial hunt — the scripted event. Heights are above the local ground. */
export interface AerialHunt {
  id: AerialPredatorId
  phase: 'high' | 'dive' | 'chase' | 'feed' | 'leave'
  x: number
  z: number
  y: number
  t: number // seconds since the hunt began
  phaseT: number
  heading: number
  outcome?: 'caught' | 'missed' | 'lost'
}

/** Starts a hunt at a spawn point: the stooper enters HIGH, the chase and low
 *  guilds at the prey's own level (surprise from cover / from low). */
export function startAerialHunt(id: AerialPredatorId, x: number, z: number, preyY: number, cfg: AerialHuntCfg): AerialHunt {
  const guild = AERIAL_PREDATORS[id].guild
  const y = guild === 'stoop' ? cfg.highY : Math.max(0.3, preyY)
  return { id, phase: guild === 'stoop' ? 'high' : 'chase', x, z, y, t: 0, phaseT: 0, heading: 0 }
}

export interface AerialPrey {
  x: number
  z: number
  y: number // flight height above ground (0 on the ground)
  airborne: boolean
}

function homeOn(h: AerialHunt, tx: number, ty: number, tz: number, speed: number, dt: number, vertical: boolean): number {
  const dx = tx - h.x
  const dy = vertical ? ty - h.y : 0
  const dz = tz - h.z
  const d = Math.hypot(dx, dy, dz)
  const step = speed * dt
  if (d > 1e-6) {
    const k = Math.min(1, step / d)
    h.x += dx * k
    h.z += dz * k
    if (vertical) h.y += dy * k
    if (Math.hypot(dx, dz) > 1e-4) h.heading = Math.atan2(dx, dz)
  }
  return Math.max(0, d - step)
}

/**
 * Advances an aerial hunt one step and reports what happened this step:
 * `caught` (the caller kills the prey and the raptor feeds), `missed` (the
 * prey out-climbed or dived to cover), `lost` (the prey is gone, landed out of
 * the guild's reach, or the hunting deadline passed), `done` (the departure is
 * over — despawn), or `none`. Every hunt reaches `done` within
 * `deadline + feedSeconds + leaveSeconds` (invariant I4). `roll` in [0, 1)
 * decides a strike. Mutates `h`.
 */
export function aerialHuntStep(
  h: AerialHunt,
  prey: AerialPrey | null,
  dt: number,
  cfg: AerialHuntCfg,
  roll: number,
): 'none' | 'caught' | 'missed' | 'lost' | 'done' {
  h.t += dt
  h.phaseT += dt
  const guild = AERIAL_PREDATORS[h.id].guild
  const toLeave = (outcome: 'missed' | 'lost'): 'missed' | 'lost' => {
    h.phase = 'leave'
    h.phaseT = 0
    h.outcome = outcome
    return outcome
  }
  // The I4 bound holds absolutely: a phase change resets phaseT and drops the
  // step's overflow, so the per-phase timers alone could overrun it by frames.
  if (h.t >= cfg.deadline + cfg.feedSeconds + cfg.leaveSeconds) {
    h.phase = 'leave'
    return 'done'
  }
  if (h.phase === 'leave') {
    h.y += cfg.cruiseSpeed * 0.5 * dt
    h.x += Math.sin(h.heading) * cfg.cruiseSpeed * dt
    h.z += Math.cos(h.heading) * cfg.cruiseSpeed * dt
    return h.phaseT >= cfg.leaveSeconds ? 'done' : 'none'
  }
  if (h.phase === 'feed') {
    h.y = Math.max(0, h.y - cfg.chaseSpeed * dt)
    if (h.phaseT >= cfg.feedSeconds) {
      h.phase = 'leave'
      h.phaseT = 0
    }
    return 'none'
  }
  if (h.t > cfg.deadline) return toLeave('lost')
  if (prey === null) return toLeave('lost')
  if (h.phase === 'high') {
    // Hold the high band and set up over the prey; the plunge waits for the gate.
    // A bird that landed meanwhile keeps the falcon waiting on above it (it may
    // flush again); the deadline above ends the wait (design.md §19.19).
    h.y = cfg.highY
    const left = homeOn(h, prey.x, h.y, prey.z, cfg.cruiseSpeed, dt, false)
    if (h.phaseT >= cfg.setupSeconds && left < cfg.highY && stoopDiveAllowed(h.y, prey.y, prey.airborne, cfg.highY, cfg.lowY)) {
      h.phase = 'dive'
      h.phaseT = 0
    }
    return 'none'
  }
  // A bird that landed mid-plunge or mid-chase is out of the guild's reach.
  if (!aerialCanTake(guild, prey.airborne)) return toLeave('lost')
  if (h.phase === 'dive') {
    const left = homeOn(h, prey.x, prey.y, prey.z, cfg.diveSpeed, dt, true)
    if (left > cfg.strikeReach) return 'none'
    return roll < cfg.diveCatchChance ? caught(h) : toLeave('missed')
  }
  // chase / low: level at the prey's height (surprise from cover or from low).
  const left = homeOn(h, prey.x, prey.y, prey.z, cfg.chaseSpeed, dt, true)
  if (left > cfg.strikeReach) return 'none'
  return roll < cfg.chaseCatchChance ? caught(h) : toLeave('missed')
}

function caught(h: AerialHunt): 'caught' {
  h.phase = 'feed'
  h.phaseT = 0
  h.outcome = 'caught'
  return 'caught'
}
