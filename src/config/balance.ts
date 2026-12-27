// Central balance configuration (CLAUDE.md §2).
// All values below are calibratable educated guesses unless design.md fixes
// them explicitly (e.g. starting money 250 $, start year 1890). The debug
// menu (F1) exposes them at runtime for fine-tuning.

import type { Material } from '../world/geo'
import type { EquipmentId } from '../state/store'

interface BalanceConfig {
  /** Calibratable clearance in CSS pixels below the HUD notice stack. */
  hudLabelGapPx: number
  /** Travel speed on the continent map, world units per second (1 unit = 0.1 degree). */
  travelSpeed: number
  /** Walking speed inside places (first-person), meters per second. */
  placeWalkSpeed: number
  /** Speed factor for strafing and walking backward inside places (design.md §2). */
  placeStrafeFactor: number
  /**
   * How high a scattered stone's top may stand, in metres, and still be GROUND
   * rather than an obstacle (design.md §16, work-order 1149). A stone below it
   * raises the ground under the walk the way an excavation's spoil does — the
   * player and every villager ride up and over it — and it leaves the collider
   * set. A stone at or above it keeps its collider and stays something to walk
   * around. Calibratable (CLAUDE.md §2, design.md §14) and strictly below
   * `villageLife.bankGame.climbableRockTop`, so no stone is ground and climbing
   * stone at once.
   */
  placeStepOverTop: number
  /** Seconds an inhabitant may be physically pinned (no real movement while it
   *  has a walk target) before it is teleport-nudged to the nearest free spot
   *  (point 155) — a small invisible correction, inhabitants only. */
  walkerUnstuckSeconds: number
  /** Calibratable minimum displacement in metres for an inhabitant's escape
   *  search. The caller's home anchor is exempt as the final fallback. */
  walkerUnstuckMinDistance: number
  /** The PLAYER's own escape from a wedge (work-order 604): the key frees him,
   *  the detection only tells him the key exists. The lengths are calibrated for
   *  the walking scale of a settlement; the bird's-eye view scales them by the
   *  ratio of its own travel speed, so "half a step of progress" means the same
   *  thing on the continent map. */
  unstuck: {
    /** How far he must get from where the stall began before that counts as
     *  movement, in metres. */
    stallDistance: number
    /** Seconds of HELD movement input without that progress before the hint shows. */
    stallSeconds: number
    /** How far the outward search for free ground looks, in metres. */
    searchRadius: number
    /** Ring spacing of that search, in metres. */
    searchStep: number
  }
  /** How deep the traveller wades into a settlement's river before he is out of
   *  his depth, in metres (work-order 584). It is the settlement's walkable
   *  region ON the water: he walks down the drawn shore this far, and past it
   *  the boundary ends and the bird's-eye view — where the river is swum and the
   *  current carries him — takes over. Nothing ever HOLDS him at the water. */
  bankWadeDepth: number
  /** How deep the water stands where a water carrier fills his jar, in metres
   *  (work-order 1087). The fill spot is solved on the shore profile at this
   *  depth rather than pinned to a distance, so it stays at the waterline
   *  whatever the calibratable river width does to it. Ankle-deep: he stands IN
   *  the water, which is what makes the act read as fetching from the river,
   *  and far short of `bankWadeDepth`, so filling is never wading. */
  bankFillDepth: number
  /** How long the jar stays under, in seconds (work-order 1087) — the readable
   *  hold between the dip going down and the jar coming up full. */
  bankFillSeconds: number
  /** The jar's tip through the fill (work-order 1117, design.md §13.4): its
   *  MOUTH goes into the water, never the vessel. Angles and offsets are in the
   *  carrying hand's own frame, reached at the bottom of the dip. */
  bankFillJar: {
    /** Tip about the hand's x axis, mouth forward and down (rad). */
    tilt: number
    /** Jar centre's distance from the grip toward the mouth (m): the hand holds it near the base. */
    reach: number
    /** How far up the arm the grip sits during the tip (m). */
    lift: number
  }
  /** The ring the surface answers the dip with (work-order 1117), at the jar's
   *  mouth for as long as the fill phase runs. */
  bankFillRing: {
    /** Rings drawn at once, evenly staggered in phase. */
    count: number
    /** Seconds one ring takes to spread from `startRadius` to `endRadius`. */
    period: number
    startRadius: number
    endRadius: number
    /** Opacity of a newborn ring at the full dip; it fades as it spreads. */
    opacity: number
  }
  /** The ring the surface shows round a villager's legs while the ground under
   *  him lies below the water plane (point 1590): without it a figure standing
   *  in the near-opaque shallows reads as standing ON the water. */
  bankWadeRing: {
    /** Outer radius round the figure's centre (m). */
    radius: number
    /** Opacity once the water is `fullDepth` deep or deeper. */
    opacity: number
    /** Depth (m) at which the ring reaches full opacity; it fades in below. */
    fullDepth: number
  }
  /** How far past the settlement's waterline the landscape backdrop turns map
   *  LAND into water, filling the gap between the drawn river and the map's
   *  own river course (work-order 1250), in place metres. */
  backdropRiverFillReach: number
  /** The storage pot in front of the water stand's table (work-order 1695):
   *  its foot's place in the stand's frame (`x` along the plank, `z` toward
   *  the carrier), its height, its widest and its mouth radius (m). */
  waterStandPot: { x: number; z: number; height: number; radius: number; mouthRadius: number }
  /** Seconds the carrier takes to bring the full jar from his head over the
   *  storage pot, empty it and hold it upright again. */
  waterJarPourSeconds: number
  /** Where he holds the jar upright before the pot, before and after he tips it:
   *  its middle `ahead` of his place at the table and above the ground (m). */
  waterJarPourHold: { ahead: number; height: number }
  /** How far the jar tips past upright at the height of the pour (rad). */
  waterJarPourTilt: number
  /** Arrival tolerance at the separate working spots beside the water stand. */
  waterStandArrivalRadius: number
  /** How far from the water stand's centre the carrier stands while he takes
   *  the empty jar up, pours it out and sets it down: at the table's edge. */
  waterStandReach: number
  /** Arrival tolerance at that table spot: tight, so he stands at the plank. */
  waterStandTableArrivalRadius: number
  /** Seconds the carrier takes to reach for the empty jar on the stand, lift
   *  it into his hand and straighten up again. */
  waterJarTakeSeconds: number
  /** How far the hand raises the empty jar off the plank before drawing it in (m). */
  waterJarRise: number
  /** Seconds the carrier takes to lift the filled jar from his hand at the
   *  hip onto his head, the steadying hand rising with it (never a pop
   *  between the two carry poses). */
  waterJarLiftSeconds: number
  /** Seconds the carrier takes to set the emptied jar down on the stand: from
   *  over the pot to its place on the plank, then his arm back. */
  waterJarPlaceSeconds: number
  /** Seconds a jar just taken in the hand takes to swing from how it was
   *  grasped to how it hangs there. */
  waterJarSettleSeconds: number
  /** Arrival tolerance at the fill spot in the river (work-order 1117), so the
   *  carrier dips ankle-deep rather than from the dry edge. */
  bankFillArrivalRadius: number
  /** The carrier's first stop after the fill (point 1590): straight inland
   *  from the fill spot to `inland` metres short of the waterline, reached
   *  within `arrivalRadius`, before he turns for the stand. */
  bankFillExit: { inland: number; arrivalRadius: number }
  /** The settlement edge painted on the ground (design.md §2.6, point 352/488):
   *  where the swept, trodden ground gives way to open land. The band's PLACE is
   *  never configured — it sits at the boundary the leave check reads
   *  (`src/scenes/place/boundary.ts`); only its look is calibratable. */
  placeEdgeBand: {
    /** How wide the give-way reads, in metres (the full ramp, centred on the boundary). */
    widthM: number
    /** How far the outline may meander off the true boundary, in metres. Hard-capped
     *  by `EDGE_BAND_MAX_WANDER_M`: it may look natural, it may not mislead. */
    wanderM: number
    /** Master strength of the whole edge, 0 (invisible) .. 1 (the full per-kind look). */
    strength: number
  }
  /** The blood a kill or a trample soaks into the ground (design.md §19.5,
   *  points 267/323): how big the patch reads and how ragged its outline runs. */
  bloodStain: {
    /** Size factor on every patch's radius (1 = the base ~0.9 m kill patch). */
    sizeScale: number
    /** How far the seeded outline swings off that radius, as a fraction of it:
     *  0 draws a machined circle, 0.25 a clearly ragged one. Hard-capped by
     *  `STAIN_MAX_IRREGULARITY` so the contour can never fold through itself. */
    irregularity: number
  }
  /** Mouse-look sensitivity in the first-person view, radians per pixel. */
  mouseSensitivity: number
  /** Vertical first-person look clamp in DEGREES from the horizon (design.md
   *  §17.5, point 392): how far up and down the view may pitch. Calibratable,
   *  but structurally capped just short of vertical (`PITCH_LIMIT_CEILING_DEG`
   *  in src/systems/lookPitch.ts) so the world can never roll over. */
  lookPitchLimitDeg: number
  /** Single ambience volume: the noise beds (wind/surf/murmur), their gust/swell
   *  modulation and the proximity animal calls are all scaled by it (1 = full). */
  ambienceVolume: number
  /** Relative loudness of footsteps under the master ambience volume (user
   *  request: footsteps twice as loud as the rest). */
  footstepVolume: number
  /** Relative loudness of every NON-footstep ambient sound (beds, calls, the
   *  interaction chime/"ding-dong") under the master ambience volume (user
   *  request: half as loud as before). */
  ambientVolume: number
  /** Per-source multiplier on the birdsong voice (point 153): a debug-editable
   *  slider over the single ambience volume, so the birds can be turned down on
   *  their own. 1 = the design gain, 0 = silent. */
  birdsongVolume: number
  /** The village sound bed (design.md §19.10/§20, point 357): the mortar's
   *  thud (timed to the animated pestle), the goats and the fire's crackle.
   *  Each layer sits under the single ambience volume and carries its own
   *  per-source slider like `birdsongVolume` (1 = design gain, 0 = silent). */
  villageBed: {
    mortarVolume: number
    goatVolume: number
    fireVolume: number
    /** Goat-layer gain at volume 1, before the ambience volume. */
    goatBase: number
    /** Fire-crackle gain right at the fire ring, before the ambience volume. */
    fireBase: number
    /** Distance (m) from the fire at which its crackle has faded to silence,
     *  over the shared §19.1 proximity curve. */
    fireAudible: number
  }
  /** The last stage of the audio graph (design.md §19.1): a fixed transfer
   *  curve between the master gain and the destination, so no coincidence of
   *  buses can leave the mix above full scale. Both values are ESTIMATES
   *  (calibratable, CLAUDE.md §2) chosen from the measured worst case of 1.336:
   *  the mix is identity below `threshold` and bends smoothly towards — never
   *  onto — `ceiling` above it. `threshold` sits just UNDER the everyday single
   *  close voice (0.932), which therefore enters the knee and gives up 0.14 dB
   *  — an order of magnitude below audibility, and the price of a knee with
   *  room to bend: lifting the threshold clear of that voice would leave only
   *  0.018 between it and the ceiling and turn the stage into the hard clipper
   *  it exists to prevent. A lone drum strike (0.249) or footstep is under it
   *  outright. `ceiling` keeps 0.45 dB under full scale, which is where a mix
   *  is mastered to and the most the destination may then be handed.
   *  The village sound bed (point 357), with the fire at its ring, lifts those
   *  measures to 1.359 and 0.954; the single voice then gives up under 0.25 dB
   *  (ambience.test.ts, the headroom cases). */
  mixLimiter: {
    threshold: number
    ceiling: number
  }
  /** The optional meaningless village drum BED (not the message drums). It is
   *  silent by default so it cannot be mistaken for communication; the switch
   *  and every calibration value remain exposed in the debug menu. */
  drumBed: {
    /** Debug audition switch. False is the shipped, silent state. */
    enabled: boolean
    /** Seconds between the eight subdivisions of a bar. */
    stepSeconds: number
    /** Number of varied bars in one phrase before the audible pause. */
    phraseBars: number
    /** Random bounds of the silence after each phrase. */
    phraseGapMinSeconds: number
    phraseGapMaxSeconds: number
    /** Per-village tempo and pitch spread around the values above/below. */
    tempoSpread: number
    pitchSpread: number
    /** Pitch fall and body length of the low, soft bed membrane. */
    pitchStartHz: number
    pitchEndHz: number
    hitSeconds: number
    /** How much one secondary accent moves around the phrase (0..1). */
    accentShift: number
    /** When thinning reaches its maximum, and how much it stretches pauses. */
    thinAfterSeconds: number
    thinMaxGapFactor: number
    /** Layer gains while inside a village and while passing nearby. */
    villageGain: number
    nearbyGain: number
  }
  /** Coastal surf fade (point 153, design.md §19.1): the ocean-surf bed is only
   *  audible near the coast — full within `nearRadius`, silent at/beyond
   *  `cutoff`, smooth between, keyed on the distance to the nearest coast in
   *  degrees. Calibratable by ear at the debug travel speed. */
  surf: {
    nearRadius: number
    cutoff: number
  }
  /** In-game days that pass per world unit traveled on the map. */
  daysPerUnit: number
  /** Provisions consumed per in-game day (1.0 = one day's ration). */
  foodPerDay: number
  /** Days of provisions one purchased food unit grants (design.md §9). */
  foodUnitDays: number
  /** Base terrain time-cost multipliers (more days per unit in rough terrain).
   *  jungle/mountain are the costs with the relieving item carried; water is the
   *  cost while swimming (no canoe). The penalty/speed-up factors below modify
   *  them by whether the relieving item is in the pack (possession-based). */
  terrainCost: {
    desert: number
    savanna: number
    jungle: number
    mountain: number
    water: number
  }
  /** Jungle without a machete is this much slower than with one (design.md §11). */
  junglePenalty: number
  /** Mountain without a rope is this much slower than with one (design.md §11). */
  mountainPenalty: number
  /** A canoe makes water travel this much faster than swimming (design.md §11). */
  canoeSpeedup: number
  /** Carrying the canoe slows land travel by this factor (design.md §11): the
   *  canoe is only relevant by possession, so it is a permanent land handicap. */
  canoeLandPenalty: number
  /** River current drift in degrees/sec at full strength on the centerline; the
   *  flow sweeps the traveller downstream (design.md §11). */
  currentDrift: number
  /** Multiplier on the current's strength close to a waterfall (design.md §11). */
  currentWaterfallBoost: number
  /** Radius (degrees) around a waterfall within which the current is boosted. */
  currentWaterfallRadius: number
  /** Climbing a mountain without a rope in the pack (design.md §7/§11). */
  mountainFall: {
    /** Chance per travelled day of a fall while on a mountain without a rope. */
    chancePerDay: number
    /** Share of falls that wound severely (the rest are light). */
    severeShare: number
    /** Chance a fall also costs one carried equipment item. */
    itemLossChance: number
  }
  /** Radius (world units) around the grave in which digging succeeds. */
  digRadius: number
  /** Radius (world units) around a place marker in which it can be entered. */
  placeEnterRadius: number
  /**
   * How much room the settlement scene gives its inhabitants, as a MULTIPLE of
   * the walkable radius the place scene was first built at (point 1173, user
   * 21.09.2026). It is the ONE handle on the settlement's size: `PLACE_RADIUS`
   * is this factor times that base, and station placement, the children's
   * quarter, the huts and the collision fabric all derive from it.
   *
   * CALIBRATABLE, and both the reason it exists and its CEILING are measured.
   * At 1.0 every teaching voice of the communication slice cleared every other
   * by EXACTLY the hearing radius and no more, and it bought that clearance by
   * shrinking the children's ground to its 4 m floor.
   *
   * The ceiling is `communication.call.reach`: the bank stage moves out with the
   * waterline while the children's quarter stays among the huts, so a round's
   * called words have further to carry the wider the settlement is. Measured at
   * 1.15 a call from the quarter reached the documented spectator stand at 36 m
   * against a 34 m register and was not heard at all. 1.1 is the last value that
   * holds it; going past it is a CALL-REACH decision, not a layout one.
   */
  settlementRoom: number
  /**
   * Walkable room, in metres, the settlement boundary keeps around every scene
   * ground with a performer (children's quarter, bank stage, dig sites, water
   * errand, loom, chief's hut, market, the fishers' fire and mortar, the fixed
   * vignettes; `sceneGrounds.ts`) — `boundary.ts` grows the boundary per
   * bearing until it holds; the layout does not move. CALIBRATABLE (work-order
   * 1252, raised 1273): a ground of radius r fills the reference viewport's
   * width (73.4 deg) from r / sin 36.7 deg, i.e. ~0.67 r past its rim; the
   * widest ground (a bank stage, r 12) needs 8.07 m, the fishers' fire (~4 m)
   * under 3. The edge band (`placeEdgeBand.widthM` 8, centred on the boundary)
   * reaches 4 m (+0.4 wander) inside, but its visible fall is only the last
   * ~1.4 m (measured in polish settlement-edge); inside that the ground reads
   * as the village's own. 8.5 m thus leaves ~7 m before the visible edge and
   * 4.1 m clear of the band's nominal extent. Toward the river the wade limit
   * stays the edge.
   */
  observerMargin: number
  /**
   * Settlement collision radius as a SHARE of `placeEnterRadius` (design.md
   * §11): the bird's-eye traveller cannot walk through a settlement's
   * footprint. Must stay <= 1 so the "Space to enter" prompt always arms at or
   * OUTSIDE the collision boundary — a larger collider would stop the traveller
   * before the enter radius and no place could ever be entered.
   */
  placeCollisionFactor: number
  /** How far (degrees) off the coast the sea stays swimmable (design.md
   *  §11.2); beyond it the open ocean blocks movement even inside bays. */
  oceanSwimMarginDeg: number
  /** Way out of blocked water the traveller already stands in (point 1212). */
  strandedExit: {
    /** Ring spacing of the search for the nearest open spot, world units. */
    searchStep: number
    /** Farthest the search looks, world units. */
    searchRadius: number
    /** Least cosine between an allowed step and the way to the exit. */
    minHeadingCos: number
  }
  /** Random events enabled (design.md §14). */
  randomEventsEnabled: boolean
  /** Per-day base probabilities of the random events (design.md §14). */
  events: {
    animalAttack: number
    robberAttack: number
    crocodile: number
    fever: number
    sunblindness: number
    sandstorm: number
    waterfallSweep: number
    findRemains: number
    /** Minimum days between two rolled events (spam guard). */
    cooldownDays: number
  }
  /** Expedition deadline (design.md §5): total days and staged warnings. */
  deadline: {
    /** TEMPORARY (design.md §5.1): while false the expedition never ends on
     *  time — the calendar stops at 31.12.1895 instead. Flip to true to get
     *  the §5 recall and the §18 successor flow back. */
    enabled: boolean
    days: number
    /** Fractions of the deadline at which the two warnings fire. */
    warning1: number
    warning2: number
    /** Days a successor loses when taking over (design.md §18). */
    successorDayPenalty: number
  }
  /** Health & afflictions (design.md §6); drains/regen in points per in-game day. */
  health: {
    max: number
    /** Regeneration while fed and free of afflictions. */
    regenPerDay: number
    starvationDrain: number
    feverDrain: number
    dehydrationDrain: number
    sunblindDrain: number
    woundLightDrain: number
    woundSevereDrain: number
    /** Natural wound healing while fed (design.md §6): days until a light
     * wound closes on its own, and days until a severe wound subsides to a
     * light one. Medicine remains the instant cure. */
    woundHealLightDays: number
    woundHealSevereDays: number
    /** Days of an empty canteen (thirst) until dehydration sets in (design.md
     * §6); fresh water in reach (river/lake) counts as drinking and resets it. */
    dehydrationOnsetDays: number
    /** Water consumed per travelled day away from fresh water — the base rate
     * off the desert, and the faster desert rate (design.md §6/§11). The
     * canteen fill fraction (0..1) drops by this over canteenCapacity, so a full
     * canteen lasts canteenCapacity / drainPerDay travelled days. */
    canteenDrainPerDay: number
    canteenDesertDrainPerDay: number
    /** Water the canteen holds (units matching the drain rates above). Raising
     * it makes the supply last proportionally longer (design.md §6/§21). */
    canteenCapacity: number
    /** Days outside the desert until sun blindness heals. */
    sunblindRecoveryDays: number
    /** Below this the condition counts as "poor" (vultures, §19). */
    poorThreshold: number
  }
  /** Show hidden objects (grave position) — debug aid, default off. */
  showHiddenObjects: boolean
  /** Carryable item count: equipment + gifts + treasures (design.md §6 camps). */
  inventoryCapacity: number
  /** Standing with the native peoples (design.md §12). */
  reputation: {
    /** Radius in degrees around a friend region's villages with protection. */
    friendProtectRadiusDeg: number
    /** Days between two aid deliveries when close to death (§12). */
    friendAidCooldownDays: number
    /** Provisions level a friend village tops the traveler up to. */
    friendVillageFoodDays: number
  }
  /** Item caches (design.md §6 camps). */
  camps: {
    /** Chance per travelled day that a stocked free camp is looted. */
    lootChancePerDay: number
    /** Radius in degrees for reopening/discovering a camp. */
    campRadiusDeg: number
  }
  /** Bird's-eye follow camera (point 1286): smoothing time constant (s) and
   *  the follow lag (world units) beyond which it snaps instead of sliding. */
  travelCameraFollow: {
    tau: number
    snapDistance: number
    /** Fraction (0..1) of the oblique view's north/south ground-reach
     *  asymmetry the camera compensates by moving south with an unchanged
     *  tilt (design.md §2.1): 0.5 = about half (traveller ≈ 43 % from the
     *  top), 1 = as far south as north (shift ≈ 7.5 units at
     *  the default zoom, traveller ≈ 37 % from the top), 0 = traveller centred. */
    southReachCompensation: number
  }
  /** First-person walk feel inside settlements (design.md §2, point 97). */
  walkFeel: {
    /** Velocity ease time constants (s): ramp up, settle down. */
    accelTau: number
    decelTau: number
    /** Step-phase radians advanced per metre walked (cadence). */
    stepCadence: number
    /** Head-bob amplitudes at full speed (m): vertical, lateral figure-eight. */
    bobAmp: number
    swayAmp: number
    /** Max strafe roll (deg) and its smoothing time constant (s). */
    maxRollDeg: number
    rollTau: number
    /** Barely-visible idle sway when standing (m, < 0.01) and its rate (rad/s). */
    idleSwayAmp: number
    idleSwayRate: number
  }
  /** §2.5 panorama wildlife: distant drifting silhouettes (points 92/94). */
  panoramaWildlife: {
    /** Dry-season shore guarantee (point 135c): minimum drinkers at the
     *  nearest water in the traveller's view once the land has dried. */
    dryShoreMinDrinkers: number
    /** Ring distance beyond the settlement edge: innerRadius + inner..(+spread),
     *  the spread shortened where the §2.5 band leaves less room. */
    ringInner: number
    ringSpread: number
    /** Depth spread an open-plain site keeps (Giza): its walkable radius is
     *  derived from `ringInner + openPlainRingSpread`, not the full spread. */
    openPlainRingSpread: number
    /** Angle (deg) a giraffe subtends at mid-ring distance from the settlement
     *  centre; every species shares the factor this sets (work-order 1285). */
    giraffeTargetDeg: number
    /** True standing height (m, crown/head) per skyline species; only their
     *  ratios matter, the shared factor sets the drawn size. */
    speciesHeight: { elephant: number; giraffe: number; zebra: number; antelope: number }
    /** Safety net only: max subtended angle (deg) of a silhouette. */
    maxApparentAngleDeg: number
    /** Atmospheric-haze mix toward the sky horizon tone (0 base .. 1 sky). */
    hazeMix: number
    /** Pelt-marking contrast kept on the hazed silhouette (0 flat tint .. 1
     *  full pelt contrast) and the band widening (< 1 = fewer, broader bands),
     *  so a skyline zebra still reads striped and a gazelle banded. */
    markContrast: number
    markBandScale: number
    /** Height multiplier of the gazelle's dark flank band on the silhouette. */
    markFlankWiden: number
    /** Feet sink below the visible horizon line so they never appear to float,
     *  in the silhouette's model units (scaled with it). */
    sinkEpsilon: number
    /** Clearance (deg) added around a fixed skyline landmark's footprint: no
     *  drifting silhouette enters that azimuth span, so none crosses the
     *  monument (design.md §2.5, point 102). */
    landmarkMarginDeg: number
    /** Minimum region-typical bird's-eye animals seeded near a settlement so
     *  its vicinity is never empty (point 102). */
    vicinityMinAnimals: number
    /** Radius (world units) around a settlement's leave point within which that
     *  minimum presence is guaranteed (≈ 1.5× the default-zoom view ring). */
    vicinityRadius: number
  }
  /** Neighbours on the first-person horizon (design.md §2.5): a port, village
   *  or monument site within sight of the place stands on its horizon. */
  horizonNeighbours: {
    /** Sight distance in map degrees; symmetric — A sees B iff B sees A. */
    sightDistanceDeg: number
    /** Symbolic compaction of the apparent size: a silhouette of true height
     *  h (m) at map distance D (place units) rises atan(apparentScale·h/D). */
    apparentScale: number
    /** Looming bound: no neighbour rises above this elevation (deg). */
    maxElevationDeg: number
    /** Gap (place units) between the walkable disc's edge and a silhouette's
     *  near side. */
    seatMargin: number
  }
  /** Calf/parent water drama (design.md §19.8, point 122). */
  waterDrama: {
    /** Seconds a strong current may carry an animal before it drowns. */
    drownSeconds: number
    /** Effective flow at/above which self-rescue fails and drowning starts. */
    drownFlowThreshold: number
    /** Seasonal multiplier on the drama current at wetness 0 (dry season). */
    dryFlowFactor: number
    /** Seasonal multiplier on the drama current at wetness 1 (full rains). */
    wetFlowFactor: number
    /** Flood-fed lift of the drama current (point 364): the remote-fed flood
     *  level (0..1, `nileFloodAt`/`okavangoFloodAt`) times this is read on the
     *  same dry..wet ramp as the wetness, and the HIGHER of the two factors
     *  applies — so the Nile's October crest swells a rainless river. */
    floodFlowScale: number
    /** Radius (deg) around the Okavango delta in which its July flood feeds the
     *  drama current (the delta has no authored river; the Nile is gated by its
     *  own channel instead). */
    okavangoFloodRadiusDeg: number
    /** Per-second chance that a swollen current (effective flow at/above
     *  `drownFlowThreshold`) tears a crossing calf off its line (point 364). */
    floodSweepChancePerSecond: number
    /** World units the crest tears a swept calf downstream at once (point 364)
     *  — past the parent's pulling reach, so the wade after it plays out. */
    floodSweepTearUnits: number
    /** Chance per finished gambol bout AT a dry-season lake bank to mire (point 123). */
    mireChancePerBout: number
    /** Local wetness below which a lake bank turns to miring mud. */
    mireDrynessThreshold: number
    /** Seconds a mired calf struggles before the mud releases it (no predator came). */
    mireSeconds: number
  }
  /** How the settlement river's current READS (design.md §11.3, work-order
   *  1280): the speed its pattern and flotsam drift at, and the flotsam mix. */
  riverCurrent: {
    /** Drift speed of the drawn current at a season factor of 1, in m/s. The
     *  season scales it with `waterDrama.dryFlowFactor` / `wetFlowFactor` — the
     *  gameplay current's own factors — so dry 0.6 → 0.78 m/s, wet 1.8 → 2.34. */
    driftBaseSpeed: number
    /** Shares of the drifting flotsam by kind; normalised, so only the ratio
     *  matters. Foam patches carry the old reading, the rest is the debris a
     *  river carries past a village. */
    flotsamMix: { foam: number; leaf: number; grass: number; twig: number }
  }
  /** The straggler: a calf left lame by a survived hunt (design.md §19.8, point 363). */
  straggler: {
    /** Chance a calf that SURVIVED a hunt is left lame (0..1). Kept low. */
    lameChance: number
    /** Speed factor of the lame calf; its staying parent mirrors it (<1). */
    speedFactor: number
    /** Seconds until the limp heals and the pair rejoins the herd. */
    healSeconds: number
    /** Radius (world units) of the herd-mates whose centroid the lame calf limps after. */
    herdRadius: number
  }
  /** The vigil at a calf's carcass (design.md §19.8, point 121). */
  vigil: {
    /** Seconds the bereaved parent holds the vigil before rejoining the herd. */
    seconds: number
    /** Seconds of standing vigil after which the carcass draws a predator to the keeper. */
    predatorDelay: number
  }
  /** The scavenger flocks at carcasses (design.md §19.6). */
  scavenge: {
    /** World units around a flock's current carcass within which a further
     *  carcass joins that flock's queue instead of drawing a second flock
     *  (boundary inclusive). Calibratable/debug-editable. */
    clusterRadius: number
  }
  /** A vulture's visible landing and take-off (design.md §19.6): the kill
   *  flock and the ground scavenger glide down along their approach heading
   *  with slowing forward speed, flare with raised wings just before
   *  touchdown, and leave by a run/flap into the climb (vultureLanding.ts). */
  vultureLanding: {
    /** Seconds from the start of the approach glide to touchdown. */
    landSeconds: number
    /** Last share of the landing window spent in the flare (raised wings). */
    flareFraction: number
    /** Forward speed at touchdown as a share of the speed at the glide's start (0..1). */
    touchdownSpeedRatio: number
    /** Height-over-distance curve exponent (> 1 flattens the glide before touchdown). */
    glideCurve: number
    /** World units from its carcass at which an arriving scavenger flock begins its glide. */
    approachDistance: number
    /** Nose-up pitch (radians) at full flare. */
    flarePitch: number
    /** Wing dihedral (radians) of the raised-wing flare/upstroke pose. */
    flareDihedral: number
    /** Seconds from the first stride of the take-off to joining the flight. */
    takeoffSeconds: number
    /** First share of the take-off window spent running/flapping on the ground. */
    takeoffRunFraction: number
    /** Forward speed at the take-off's start as a share of the speed when it joins the flight (0..1). */
    liftoffSpeedRatio: number
    /** Wing beats per second during the take-off run and climb. */
    flapHz: number
  }
  /** The elephants' mourning vigil (design.md §19.8, point 126): a herd whose
   *  centre passes near the graveyard's bones — or a dead herd-mate — walks
   *  in, lowers its heads over them and holds, then moves on. A vigil, not a
   *  sacrifice: nothing dies of it. */
  mourn: {
    /** Seconds the herd holds at the bones before moving on (the walk-in is granted on top). */
    seconds: number
    /** Radius (world units) around the mourn target that draws a passing herd. */
    radius: number
  }
  /** The parent's defence (design.md §19.8, points 124/125/146): a parent
   *  ATTACKING the predator over its calf resolves three ways (one roll,
   *  parentAttackOutcome in wildlifeBehavior.ts) — taken, or the hunt driven
   *  off at preyWeapon[prey] × predatorFlight[predator] (capped 0.95), or the
   *  predator KILLED outright at max(0, preyWeapon − 0.5) × killFlight
   *  (capped 0.95; always ≤ the drive-off chance). A species missing on
   *  either side never defends. Grief surrenders (vigil, trample-throw,
   *  waterfall plunge, mired calf) never roll at all. Calibratable. */
  parentDefense: {
    /** Per-prey weapon strength, reasoned from the animal's real armament. */
    preyWeapon: Record<string, number>
    /** Per-predator readiness to abandon a contested kill — INVERSE to §14.1's
     *  danger order cheetah < leopard < hyena < lion (src/systems/events.ts);
     *  the crocodile, outside that order, is set on its own. */
    predatorFlight: Record<string, number>
    /** Per-predator fragility under a strong parent's strike (point 146):
     *  the kill factor of the revenge outcome. Kept LOW — being eaten stays
     *  the common ending; the user asked for sometimes, not often. */
    killFlight: Record<string, number>
  }
  /** The crocodile ambush (design.md §19.16, points 130/268/275). */
  crocodile: {
    /** Bank visitors inside this radius of a hidden crocodile trigger the lunge. */
    strikeRadius: number
    /** Broadened ambush reach (point 275): a prey standing at the WATERLINE (its
     *  feet on land) up to this distance from a hidden crocodile is a legal target
     *  even without a formal drink pose, so a wandering grazer stepping to the bank
     *  can be ambushed. Kept small so the croc never snatches a grazer far up the
     *  shore — the ambush stays occasional and never clears the whole bank. */
    ambushBankBand: number
    /** Feed mouth anchor (point 268): the local forward reach along the crocodile's
     *  +z axis at which the seized victim lies — its JAWS end, not its back. Scaled
     *  by the instance size and rotated by the croc's facing to place the victim. */
    mouthOffsetLocal: number
    /** Speed of the lunge burst (units/s) — visible motion, never a teleport. */
    lungeSpeed: number
    /** Speed (units/s) of the DRAG-INTO-WATER leg (point 383): §19.16's kill is
     *  hauled back into the river — the feed never happens on the bank. Fast
     *  enough to read as part of the seizure, slow enough to be seen. */
    dragSpeed: number
    /** Hard deadline on that haul (s, invariant I4): a drag that cannot reach
     *  water settles where it stands rather than pinning the drama forever. */
    dragSeconds: number
    /** Hard cap on the gripped hold (s, point 186): the grip normally ends with the
     *  victim's caught-countdown, but a victim that VANISHES mid-grip (streamed out
     *  in a chunk despawn, taken by another system) would freeze it forever, so the
     *  crocodile releases and submerges after this window no matter what — the §19.8
     *  "every started drama resolves" rule. Above the ~5 s caught window so a normal
     *  kill is never cut short. */
    gripSeconds: number
    /** How far a water death (the crocodile's kill, a waterfall plunge) goes
     *  DOWN under the sheet over its dissolve window (units, point 319): the
     *  river visibly takes the body instead of a carcass shrinking in place. */
    sinkDepth: number
    /** Rest after a DRIVE-OFF (s, point 130 under the broadened waterline
     *  trigger): a crocodile the parent repelled keeps to its water this long
     *  before it may take a new ambush target. Without it the freed victim,
     *  still standing at the bank, is a legal target again the very next frame
     *  and the croc re-seizes it at once — the rescue would read as failed. */
    driveOffRestSeconds: number
    /** Crocodile habitat (point 1670): ocean within this many degrees of a
     *  river's sea mouth counts as estuary — crocodile water for both the
     *  random event and the drawn ambush. */
    estuaryReachDeg: number
  }
  /** Purposeful water crossings (point 192 — the user's water-rule revision:
   *  animals may cross rivers/lakes and flee into them; never the ocean). */
  waterCross: {
    /** Farthest swimmable channel width in world units — a wider water reads
     *  as a barrier and the mover deflects along the bank instead. */
    maxUnits: number
    /** Chance per herd and drink window that its drinkers at the bank cross
     *  the channel there instead of walking back (point 1527). */
    chance: number
    /** Hard resolve deadline in seconds (invariant I4): a crossing that has
     *  not landed by then ends where it stands and the setback grounds it. */
    resolveSeconds: number
    /** Swim-out after a flight: the landing bank must lie at least this
     *  multiple of each threat's trigger ring (traveller shy ring, predator
     *  flee radius) from that threat, so the animal never swims back into the
     *  ring it just fled and re-triggers the flight at the waterline. */
    fleeBankClearance: number
    /** Arrival radius of a swim: within this of its bank target the animal is
     *  set onto the target and the swim ends, so a waterline a hair before the
     *  target can never stall it until the deadline. */
    arriveUnits: number
  }
  /** The scripted hunt (design.md §19.3). */
  hunt: {
    /** Walk-off overtime (point 188): a leaving predator still inside the view
     *  ring after this many seconds retires as soon as it is OFF the rendered
     *  frame — a coast pocket can never pin it pacing forever, while "never
     *  despawns in sight" holds via the frustum projection. */
    leaveOvertimeSeconds: number
    /** The prey remnant a finished feed leaves (point 453), as a fraction of
     *  the prey's full size: the carcass under a feeding predator shrinks no
     *  further, and the remnant takes over at exactly this size. */
    remnantScale: number
    /** A young victim's remnant relative to an adult's (the remnant draws on
     *  the adult body, the carcass it replaces on the smaller calf body). */
    remnantYoungFactor: number
  }
  /** Family rescue drives (design.md §19.8, point 127). */
  family: {
    /** Adrenaline burst: a rescuing parent's speed is its ordinary walk (3)
     *  times this factor — ONE rule for charge, shield, guard and wade.
     *  Grief drives (vigil walk, trample charge, waterfall plunge) are not
     *  rescues and stay off it. */
    rescueBurst: number
    /** Fraction of a herd group raised as calves (design.md §19, point 169):
     *  a group of N gets clamp(round(fraction·N), 1, floor(N/2)) calves, each
     *  linked to its own parent — so the family dramas happen more often.
     *  Calibratable/debug-editable. */
    calfFraction: number
    /** Calf leash (design.md §19.8): a calf may stray this far (world units)
     *  from its parent before the follow yank pulls it back in — wide enough
     *  that the family dramas read spatially. Calibratable/debug-editable. */
    followRadius: number
    /** Play range (design.md §19.8): calves gambol only while within this of
     *  the parent, and the leashed scamper orbits inside it (the outward step
     *  dies at the edge). Scales with the leash. Calibratable/debug-editable. */
    gambolRange: number
    /** Length (seconds) of one gambol hop-bout — how long the young hop
     *  around before a bout ends; the idle gap between bouts stays fixed in
     *  the scene. Calibratable/debug-editable. */
    gambolBoutSeconds: number
    /** Juvenile prey preference (design.md §19.8, point 245): the chance a
     *  fresh hunt seeks a nearby JUVENILE (over a generic grazer) so the family
     *  sacrifice/shield/flight drama plays out on screen. Juveniles are the
     *  preferred prey of EVERY predator; raised well above half.
     *  Calibratable/debug-editable. */
    juvenilePreyBias: number
    /** Crocodile drinking-juvenile bias (design.md §19.16/§19.8, point 245): a
     *  calf/foal drinking at a bank is the STRONGLY preferred lunge target
     *  (weight, ≫ 1 = an adult's), so the §19.8 sacrifice/rescue drama fires
     *  more often. Calibratable/debug-editable. */
    juvenileDrinkCrocBias: number
    /** Crocodile weight of a calf SWIMMING mid-channel on a crossing (design.md
     *  §19.8, point 362): the strongest ambush case — kept above
     *  juvenileDrinkCrocBias so it beats every bank case. Calibratable/debug-editable. */
    midChannelCalfCrocWeight: number
    /** Orphan adoption reach (design.md §19.8/§21.2, point 262): when a
     *  juvenile's parent dies (any cause), the nearest eligible ADULT of its
     *  own kind within this radius (world units) adopts it and becomes its new
     *  parent, so the §19.8 family dramas recur for the new pairing instead of a
     *  one-off orphaning. No adult in range → the young stays parentless until
     *  one roams near. Calibratable/debug-editable. */
    adoptionRadius: number
    /** Escape run (design.md §19.8, point 311): how long (seconds) a calf freed
     *  by its parent's sacrifice runs clear of the predator before it becomes
     *  adoptable again. Without the window the point-262 adoption claimed the
     *  calf the instant the parent fell, so it walked back to its new parent
     *  past the feeding predator instead of escaping. A hard deadline — the
     *  adoption resumes the moment it expires. Calibratable/debug-editable. */
    escapeSeconds: number
    /** Separation window (design.md §19.8/§21.2, point 341): how long (seconds) a
     *  juvenile may stay OUT OF REACH of its parent — farther than followRadius —
     *  before the bond RESOLVES: both links are cleared and the young goes through
     *  the orphan adoption, so it gains a living parent nearby or roams on
     *  parentless instead of walking at a parent it can never reach. The clock
     *  runs only while the calf is genuinely out of reach, so a gambol at the
     *  leash edge never trips it. Zero switches the window off.
     *  Calibratable/debug-editable. */
    reunionSeconds: number
    /** Orphan mourning window (design.md §19.8/§21.2, point 369): how long
     *  (seconds) a juvenile whose parent DIED in front of it stays subdued —
     *  keeping to the spot its parent fell and NOT gambolling — before it plays
     *  again. Only a death opens the window: a bond that merely resolved
     *  administratively (point 341 — the parent was streamed out, or the pair
     *  drifted apart) is not mourned. Fear outranks it: every danger response
     *  takes the frame. Calibratable/debug-editable. */
    mourningSeconds: number
    /** Bereaved parent (design.md §19.8, point 1213): how long (seconds) a parent
     *  whose young a predator just killed adopts no other young. It outlasts the
     *  vigil and the remains, so no adoptee walks up to it at the kill and reads
     *  as the dead young come back to life. Calibratable. */
    bereavedSeconds: number
  }
  /** Elderly animals (design.md §19.18; research docs/fauna-behaviour-1890.md
   *  §3/§5/§10): a small aged minority of the herd adults, slower, never the
   *  winner of a rival fight, and occasionally dying of old age with no outside
   *  cause. Every value is a calibratable estimate, debug-editable (§21.2). */
  elderly: {
    /** Share of a herd group's free adults (neither parent nor calf) spawned
     *  elderly. Kept LOW: senescence is real in the wild but a small visible
     *  minority (research §10.1). */
    fraction: number
    /** An elder's movement speed as a share of the adult's, strictly below 1. */
    speedFactor: number
    /** Natural deaths per elder per game MINUTE of sim time: the hazard that an
     *  idle elder begins dying of old age. Rare by design. */
    deathRatePerMinute: number
    /** Seconds the dying process takes from its first slowdown to the fall
     *  (research §10.6: no field figure exists — a pure game duration). */
    dyingSeconds: number
    /** Share of `dyingSeconds` spent failing on its feet before it goes down;
     *  the rest it lies distressed while the vultures gather. */
    downFraction: number
    /** Floor of the progressive slowdown while still on its feet, so a dying
     *  elephant keeps drifting toward its water. */
    dyingSpeedFloor: number
    /** A dying elephant still short of its water goes down anyway at this
     *  multiple of the failing window — the hard deadline (invariant I4). */
    dyingGraceFactor: number
    /** How far (world units) a dying elephant may be from the §4.4 graveyard
     *  for it to drift there rather than to the nearest water. */
    graveyardReach: number
    /** How far (world units) an ousted elder of a solitary species stands
     *  apart from its group's anchor at spawn. */
    solitaryDistance: number
  }
  /** Intraspecies combat (design.md §19.17, point 264): territorial/dominance
   *  fights WITHIN a species, on the researched species only
   *  (docs/intraspecies-combat-1890.md; the per-species table lives in
   *  `FIGHT_PROFILES`, wildlifeBehavior.ts). Every value here is calibratable
   *  and debug-editable (§21.2). */
  fight: {
    /** Base chance per eligibility check that an idle adult of a fighting
     *  species takes the "wants to fight" disposition — scaled by the
     *  species' own researched rate. Kept LOW: a fight is an occasional
     *  event, not the plains' normal state. */
    dispositionRate: number
    /** Seconds between two disposition checks on one animal — the roll's
     *  cadence, so the rate above reads as "per this many seconds". */
    dispositionInterval: number
    /** How far (world units) an aggressor looks for a same-species opponent. */
    seekRadius: number
    /** Centre distance at which the two bodies meet and the clash starts. */
    contactRadius: number
    /** How far a chased animal must have fled before the aggressor is
     *  satisfied and breaks off — the DRIVE-OFF ending, no kill. */
    driveOffDistance: number
    /** Hard deadline (seconds) on the approach/chase: past it the bout ends in
     *  a peaceful break-off, so a converge that can never meet — a river
     *  between them, a quarry it cannot catch — always resolves (invariant I4). */
    approachSeconds: number
    /** Seconds the visible clash itself lasts before it resolves. */
    clashSeconds: number
    /** Scales the whole clash POSE — the wedge the two bodies splay into, the
     *  wheel about their contact point, the shove and the alternating rear.
     *  One knob rather than five: it decides how violently the bout reads at
     *  the bird's-eye zoom, and 0 collapses it back to two animals standing
     *  nose to nose. Affects the picture only, never an outcome. */
    clashIntensity: number
    /** Speed factor over the ordinary walking pace for the converge run and
     *  the chase — a fight is approached at a charge, not a stroll. */
    approachBurst: number
    /** The fleeing quarry's share of the aggressor's speed. Below 1 so a chase
     *  closes: with the drive-off distance above it decides catch vs drive-off
     *  — a quarry jumped at close range is run down, one with room to run
     *  clears the patch first. */
    quarryFleeFactor: number
    /** Scales every species' researched clash lethality: 1 ships the research's
     *  own rates, 0 turns every fight into a bloodless contest. */
    lethalityScale: number
    /** Seconds an animal is barred from a new fight after one resolved — so a
     *  driven-off pair does not immediately re-engage. */
    cooldownSeconds: number
    /** TEST-ONLY (the point-177 precedent): pins the clash outcome so a staged
     *  verification needs no retry loop. Never set in normal play. */
    forceOutcome?: 'death' | 'submission'
  }
  /** Bird flight escape and aerial predators (design.md §19.19; research
   *  docs/fauna-behaviour-1890.md PART B). Every value is a calibratable game
   *  estimate (research B5: no field rates exist) and debug-editable (§21.2). */
  birdFlight: {
    /** Distance (world units) at which a ground predator or an elephant makes a
     *  flight-capable bird take off (the traveller keeps the player-shy ring). */
    takeoffTrigger: number
    /** Seconds of the burst launch of a small bird (the adult plover). */
    burstTakeoffSeconds: number
    /** Seconds of the flamingo's running take-off — its vulnerable window. */
    runningTakeoffSeconds: number
    /** Ground speed of the flamingo's take-off run. */
    takeoffRunSpeed: number
    /** Flight speed of an escaping bird. */
    flightSpeed: number
    /** Seconds without a threat before an airborne bird settles again. */
    settleSeconds: number
    /** Distance at which a ground predator catches a grounded bird or a
     *  crouching chick (an airborne bird is never reached). */
    groundCatchReach: number
    /** Distance at which a plover chick crouches and freezes. */
    crouchTrigger: number
    /** Aerial hunts started per minute while a takeable bird is in view. */
    aerialHuntRatePerMinute: number
    /** Draw weight of the range-uncertain raptors (Taita, Eleonora's) against
     *  1 for the others. */
    rareRaptorWeight: number
    /** The stoop's HIGH band: height (world units) the stooper enters at. */
    stoopHighY: number
    /** The stoop's LOW band: the prey must fly at or below it for the plunge. */
    stoopLowY: number
    /** Speed of the stoop's plunge. */
    diveSpeed: number
    /** Chance a stoop's strike takes the prey (else it out-climbs or dives to cover). */
    diveCatchChance: number
    /** Speed of the level tail-chase and the low glide. */
    chaseSpeed: number
    /** Chance a chase or low snatch takes the prey. */
    chaseCatchChance: number
    /** Hard deadline (seconds) on an aerial hunt's hunting phases (I4). */
    huntDeadline: number
    /** TEST-ONLY: pins every strike's outcome for a staged verification. */
    forceStrike?: 'catch' | 'miss'
  }
  /** The 3D spring at an open-land river source (design.md §11.3): a welling
   *  dome, a wet pool with ripple rings and a damp apron with an outflow lobe.
   *  Shape values apply when the spring is next built (reload); the animation
   *  values are read every frame. All calibratable, debug-editable. */
  spring: {
    /** Outer apron radius, world units (1 unit = 0.1°); read at the default zoom 0.5. */
    radius: number
    /** Height of the welling dome above the pool, world units. */
    domeHeight: number
    /** Vertical amplitude of the dome's boiling surface, world units. */
    bubbleAmplitude: number
    /** Brightness of the welling centre and the ripple crests (0 = none). */
    glow: number
  }
  /** Rivers (design.md §11.3, point 136). */
  river: {
    /**
     * Widens every river against the strictly-scaled 0.17° base — a deliberate
     * playability-over-scale trade (user decision): canoe navigation on the
     * true width was fiddly. Read at build time (terrain sampling, ribbon
     * geometry, water-edge rules derive from it at init); a debug edit
     * applies on the next reload.
     */
    widthFactor: number
    /**
     * How far up its own course (degrees) a SEA mouth's current slackens to
     * nothing (design.md §11.3, point 316) — the tidal/backwater reach that
     * keeps a mouth from funnelling a swimmer into a coast-locked pocket. Read
     * at build time (the flow index bakes the ramp per segment); a debug edit
     * applies on the next reload.
     */
    mouthSlackDeg: number
    /** Width calibration around the two separate channels at Lake Albert. */
    junction: {
      lakeAlbertNorthernJunction: { lat: number; lon: number }
      narrowRadiusDeg: number
      widthBlendDeg: number
      narrowWidthFactor: number
      lakeContactWidthFactor: number
      lakeContactFadeStart: number
      /** Flat reach and taper around the Lake Albert shore contacts. */
      levelRadiusDeg: number
      levelBlendDeg: number
      levelLatitudeScale: number
      levelLongitudeScale: number
      bedBlendStartWidths: number
      bedBlendEndWidths: number
      murchisonCascadeFootprint: number
    }
  }
  sun: {
    /** Fixed local solar hour the sun is derived at (design.md §2.7). 16 is
     *  load-bearing: at solar noon the tropical sun stands nearly overhead and shadows shrink to stubs, 17 sets the Cape sun in June. */
    hour: number
    /** Elevation floor (degrees) for the SHADOW light only; the visible disc
     *  keeps its true angle. A deliberate divergence against grazing-angle
     *  cascade artefacts; 0 = the light follows the true sun down to 2°. */
    shadowMinElevationDeg: number
  }
  /** Horizon maps (design.md §2.7 "The land shades itself"): the baked horizon
   *  slopes (real geometry, scripts/build-horizon-maps.mjs) as the travel
   *  terrain reads them. Medium and high only (quality key `horizonMaps`). */
  horizonMaps: {
    /** Factor on the baked real-geometry slopes before they meet the sun.
     *  The rendered relief is exaggerated (terrain.ts METERS_TO_UNITS against
     *  geo.ts UNITS_PER_DEGREE, ~15x); matching it keeps the shadow true to
     *  the relief the player sees. 1 = the real Earth's shadows. */
    reliefScale: number
    /** Share of the ground's brightness the sun's direct light supplies, i.e.
     *  how far a fully shadowed texel darkens (0 = no shadow, 1 = black). */
    shadowStrength: number
    /** Half-width (degrees) of the soft shadow edge around the horizon angle,
     *  before the relief term below widens it. */
    shadowSoftnessDeg: number
    /** Extra edge half-width (degrees) per unit of reliefScale: the exaggerated
     *  slope swings by several degrees across one ~5.6 km texel, so a fixed
     *  narrow edge flips texel by texel into stair steps. */
    shadowSoftnessPerRelief: number
    /** Screen pixels one horizon texel may cover before the shadow and sky
     *  occlusion start fading toward 1 (a close zoom magnifies its blocks). */
    closeFadeStartPx: number
    /** Pixels per texel at which both terms have faded out completely. */
    closeFadeEndPx: number
    /** Ambient-light loss of a texel whose surroundings rise 90 degrees all
     *  round; real hollows lose this times sin^2 of their mean horizon. */
    skyOcclusionStrength: number
  }
  /** Rock noise of the settlement's backdrop hills (src/scenes/place/
   *  backdropMaterial.ts): its upper octaves fade by how many noise cycles one
   *  screen pixel spans, so no sub-pixel grain reaches colour or bump and TRAA
   *  has nothing to tremble with. The lowest octave (the banding) stays until
   *  twice the end, i.e. wherever a pixel still resolves it; the fine grain
   *  fades all its octaves on the same thresholds. */
  /** Where the walkable disc meets the panorama backdrop (point 428). */
  backdropSeam: {
    /** Place units past the disc edge over which the backdrop hands the
     *  ground's own albedo, normal and roughness over to its biome relief. */
    blendWidth: number
  }
  backdropRock: {
    /** Cycles per pixel at which an upper octave starts fading out. */
    fadeStartCyclesPerPx: number
    /** Cycles per pixel at which it is gone (0.5 = the Nyquist limit). */
    fadeEndCyclesPerPx: number
  }
  /** First-person eye adaptation (design.md §2.7, render/exposureControl.ts):
   *  the exposure follows the frame's mean luminance inside a bounded range.
   *  Highest quality level, settlement scenes only; the bird's-eye view keeps
   *  the fixed `base`. Field meanings: ExposureParams. */
  exposure: {
    base: number
    min: number
    max: number
    keyLuminance: number
    compensation: number
    sampleCeiling: number
    toBrightSeconds: number
    toDarkSeconds: number
    maxStepSeconds: number
  }
  /** The sun's glare (design.md §2.7): disc gain at the levels that enable it
   *  (quality key `sunDiscGain`) is a preset; these shape the glare star. */
  sunGlare: {
    /** Brightness of the glare star's rays at full sun visibility. */
    starIntensity: number
    /** Ray length as a fraction of the screen height. */
    starLength: number
    /** Lens-flare ghost strength (three/addons LensflareNode over the bloom). */
    ghostIntensity: number
  }
  /** Climate ground haze (point 1556): the baked noise tile replacing the
   *  per-fragment 3D fractal noise. */
  climateHaze: {
    /** Texels per side of the baked R8 noise tile. */
    noiseTextureSize: number
    /** Base-octave noise cells across one tile (world tile = period / 0.13 units). */
    noiseTilePeriod: number
    /** Second (cross) sample's drift in noise cells per second, x and y. */
    crossDriftX: number
    crossDriftY: number
  }
  season: {
    /** Master factor for the seasonal weather look (0 disables, 1 full; design.md §19/§21). */
    weatherStrength: number
    /** How far the Nile's October crest lifts its surface (world units). */
    nileFloodRise: number
    /** How strongly rain darkens/glosses the ground, 0 dry .. 1 full (point 225). */
    wetGroundStrength: number
    /** The overcast grayMix at which the sky dome reads fully heavy (point 354). */
    overcastFullAt: number
  }
  /** Rain on the settlement ground under cover (src/render/shelterWetness.ts):
   *  roofs and tree crowns keep the ground below them drier, never dry. */
  rain: {
    /** How much FULL cover cuts the ground wetness, 0 (none) .. strictly below 1
     *  (wind-blown rain and splash reach under every eave; clamped below 1). */
    shelterStrength: number
    /** Cover a tree crown gives relative to a roof (leaves let rain through). */
    crownCover: number
    /** Half-width (m) of the soft ramp centred on a roof's rim or a crown's edge. */
    edgeSoftM: number
    /** Extra wetness of the drip band just outside the eaves, as a fraction of the
     *  open ground's (0 drops the drip line). */
    dripBoost: number
    /** Where the drip band peaks, metres outside the eave line. */
    dripOffsetM: number
    /** Half-width (m) of the drip band around that peak. */
    dripHalfWidthM: number
    /** Albedo darkening of the built fabric (roofs, walls, wood, cloth) at full soak, 0..1. */
    fabricDarken: number
    /** Roughness reduction of the built fabric at full soak, 0..1 (the wet sheen). */
    fabricGloss: number
    /** Seconds an impact ring/puff lives after its drop arrives. */
    impactLife: number
    /** Radius (m) an impact reaches by the end of its life. */
    impactRadiusM: number
    /** Peak opacity of an impact. */
    impactOpacity: number
    /** Drop visibility looking up into the bright sky, relative to against the ground (0..1). */
    dropSkyVisibility: number
    /** Extra brightness of a drop seen toward the sun (forward glint). */
    dropSunGlint: number
    /** Per-drop brightness spread, 0 (all alike) .. 1. */
    dropVariation: number
    /** World length (m) of a drop streak (its motion blur). */
    dropLengthM: number
    /** Longest projected streak as a fraction of the frame height: a nearer
     *  drop is shortened to it, and fully opaque only where its full length fits. */
    dropMaxFrameFraction: number
    /** Eye distance (m) at and inside which a drop streak is fully faded out. */
    dropNearFadeM: number
    /** Eye distance (m) inside which a streak thins: its projected width never
     *  exceeds the width it has at this distance (no streak reads as a pole). */
    dropWidthCapM: number
    /** Peak opacity of one streak (low: rain reads as many faint threads). */
    dropOpacity: number
    /** Share of the preset's drops drawn at the faintest rain; it climbs to all
     *  of them at full rain (`rainAmount` 1), so light rain stays sparse. */
    dropDensityMinFraction: number
    /** Largest projected impact diameter as a fraction of the frame height,
     *  after the full projection (off-axis position and pitch included). */
    impactMaxFrameFraction: number
    /** View depth (m) a streak's tips or an impact's centre must exceed to be drawn. */
    streakMinDepthM: number
    /** Eye distance (m) at and inside which an impact is fully faded out. */
    impactNearFadeM: number
    /** Eye distance (m) at and beyond which an impact is at full strength. */
    impactNearFullM: number
    /** Linear colour of a ground impact's crown: wet earth, near the ground's own. */
    impactGroundColor: [number, number, number]
  }
  /** Depth of the settlement rain (design.md §19.13, rainLayers.ts): per-layer
   *  values indexed near, mid, far (two layers use near and far). */
  rainDepth: {
    /** Half-width (m) of each layer's column around the eye. */
    layerRadiusM: [number, number, number]
    /** Horizontal eye distance (m) inside which a layer's drops fade out. */
    layerInnerFadeM: [number, number, number]
    /** Fall speed (m/s) of each layer. */
    layerFallSpeed: [number, number, number]
    /** Opacity of each layer relative to the near one. */
    layerOpacity: [number, number, number]
    /** Exposure (s) a streak's length covers: length = relative speed × exposure. */
    exposureS: number
    /** Shortest and longest world streak (m), whatever the camera does. */
    streakMinM: number
    streakMaxM: number
    /** Camera speed (m/s) above which a frame's move counts as a jump, not motion. */
    maxCameraSpeed: number
    /** Time constant (s) the camera velocity eases with. */
    cameraVelocityTauS: number
    /** Soft head and tail of a streak, as fractions of its length. */
    headSoft: number
    tailSoft: number
  }
  /** The rain's damping of the settlement light (design.md §19.13, rainLight.ts),
   *  at full rain, on top of the wetness dim. */
  rainLight: {
    /** Master factor, 0 (off) .. 1. */
    strength: number
    /** Share of the sun's intensity full rain takes away. */
    sunDamp: number
    /** Share of the sky (hemisphere) light full rain takes away. */
    hemiDamp: number
    /** Share of the fog distance full rain takes away (the view closes in). */
    fogRangeCut: number
    /** Extra mix of the fog colour toward the rain gray at full rain. */
    hazeMix: number
  }
  /** The village cooking fire's response to rain (design.md §19.10, point 256). */
  fire: {
    /** How much full rain damps the SHELTERED flame under the cook-shelter (0..1, small: it burns on). */
    shelteredRainDamp: number
    /** How much full rain damps an UNSHELTERED open flame (0..1, large: rain drowns it toward embers). */
    openRainDamp: number
    /** Rain amount (0..1, `rainAmount`) at and above which an indoor-hearth
     *  people's yard fire is out and its fire life is indoors (point 348). */
    indoorRainThreshold: number
    /** Clearance (m) the hearth collider adds around the drawn stone ring (point 348). */
    hearthClearance: number
  }
  /** The thin smoke column over the village fire (design.md §19.10,
   *  src/scenes/place/smokeDust.ts `PlumeTuning`). */
  fireSmoke: {
    height: number
    driftPerM: number
    driftDirDeg: number
    startSize: number
    endSize: number
    opacity: number
    thinning: number
    /** Seconds one puff takes from the hearth to the top of the column. */
    life: number
  }
  /** Dust kicked up at a walker's feet on dry ground (design.md §19.10,
   *  src/scenes/place/smokeDust.ts `DustTuning`). */
  walkerDust: {
    dryBelow: number
    life: number
    size: number
    growth: number
    lift: number
    opacity: number
    spacing: number
  }
  /** The burning of the steppe (design.md §19.8/§19.13): the grass fire's
   *  front, its smoke and the burn scar it leaves (src/scenes/travel/grassFireFront.ts). */
  grassFire: {
    /** Draw the fire at all (debug switch; off is the frame-131 negative control). */
    drawn: boolean
    /** How fast the line walks, world units per second. */
    frontSpeed: number
    /** How far it walks before it burns out. */
    maxFront: number
    /** Half-width of the line at ignition. */
    startHalfWidth: number
    /** Half-width it never exceeds. */
    maxHalfWidth: number
    /** Half-width gained per unit of advance (the fan of a spreading fire). */
    spreadRate: number
    /** How far the centre leads the flanks, as a fraction of the half-width. */
    headLead: number
    /** Cap on that lead, world units (bounds the curvature). */
    maxLead: number
    /** Flame height, world units. */
    flameHeight: number
    /** Depth of the glowing ember band behind the line. */
    emberDepth: number
    /** Width of the scar's soft rim. */
    scarEdgeSoft: number
    /** How far the noise frays the scar's rim, world units. */
    scarJag: number
    /** How dark the scar reads, 0 (none) .. 1 (full soot). */
    scarDarkness: number
    /** How long the scar lingers after the line burns out, seconds. */
    smoulderSeconds: number
    /** One smoke puff's life, seconds. */
    smokeLife: number
    /** How fast a puff rises, world units per second. */
    smokeRise: number
  }
  /** The hold-Ctrl label layer (design.md §17.8). */
  labelOverlay: {
    /** How many labels may stand at once while Ctrl is held — the nearest ones
     *  win, the rest are dropped. It is a READABILITY limit first (a crowded
     *  savanna otherwise turns into a wall of text) and a frame budget second. */
    maxLabels: number
  }
  /** Startup picture liveness (point 337). */
  startup: {
    /** How long the loading picture may stand still, in milliseconds — the
     *  budget the live gate (`scripts/verify/startup.mjs`) binds. It covers the
     *  WHOLE standstill, both the part a blocked main thread causes and the
     *  part a busy renderer causes inside one long animation frame, so a busy
     *  renderer cannot excuse a freeze the player plainly sees. Calibratable:
     *  raise it only with a measurement that says the slower state is
     *  acceptable, never to quieten a regression. */
    pictureFreezeBudgetMs: number
  }
  panoramaCapture: {
    /** Longest painted-frame gap allowed across a settlement ENTER from travel,
     *  the session's first (cold) panorama capture included — the budget
     *  `polish-panorama` binds (point 548b). Calibratable, debug-editable. */
    enterStallBudgetMs: number
  }
  /** Range-limited sun-shadow casters (docs/perf-1524-findings.md): small
   *  static travel casters cast only within `viewReach * zoom` plus their
   *  shadow length at the current sun of the traveller. */
  shadowCasterRange: {
    /** Farthest visible ground from the traveller at zoom 1 (world units). */
    viewReach: number
    /** Height of the tallest ranged caster (world units); its shadow length
     *  at the current sun is added to the radius. */
    casterHeight: number
    /** Cap on that shadow length (world units), for a sun at the horizon. */
    maxShadowReach: number
    /** Extra distance before an in-range caster switches off (no flicker). */
    hysteresis: number
  }
  /** Sun-shadow cascades no visible pixel samples keep their last map
   *  instead of re-rendering (docs/perf-1524-findings.md). */
  shadowCascadeSkip: {
    enabled: boolean
    /** The visible-ground plane sits this far below the traveller's ground
     *  (world units), so lower relief in view stays inside the kept cascades. */
    groundDrop: number
    /** Extra share of a cascade's start kept as margin before it is skipped. */
    safety: number
  }
  /** Travel-view frame-time guards (docs/perf-1523-findings.md). */
  travelFrame: {
    /** A frame interval in the travel view at or above this (ms) is reported by
     *  the dev-mode long-frame detector, with the system that owned most of it. */
    longFrameMs: number
    /** Share of a long frame a single instrumented system must own to be named
     *  its owner; below it the frame is reported as unattributed. */
    ownerShare: number
    /** Budget (ms) for one in-place re-bake of the environment map on a sun step
     *  — the work that replaced the per-step program rebuild. */
    envRebakeBudgetMs: number
  }
  /** Touch / tablet controls (design.md §17.5, point 84). Feel only — the
   *  gameplay speeds and sensitivities are unchanged. */
  touch: {
    /** Virtual-stick travel radius (px) and its resting dead zone (px). */
    stickRadius: number
    stickDeadZone: number
    /** Look-drag gain: multiplies the raw px delta before mouseSensitivity. */
    lookDragFactor: number
    /** Pinch gain: how strongly a finger-spread ratio drives the zoom (1 = raw). */
    pinchFactor: number
  }
  /** Trade economy (design.md §8/§10). */
  economy: {
    /** Base prices of the treasure finds in $ (before regional factors). */
    treasureBase: Record<Material | 'statue', number>
    /** Price multiplier where the material is revered (arbitrage margin). */
    reveredFactor: number
    /** Buy/sell spread on treasures: bazaar bids stay below asking prices. */
    sellSpread: number
    buySpread: number
    /** Haggling variance on a bazaar bid (± fraction). */
    bidVariance: number
    /** Ferry fare: minimum plus per-degree route cost (design.md §10). */
    ferryMinCost: number
    ferryCostPerDeg: number
    /** Passage duration: minimum days plus per-degree days. */
    ferryMinDays: number
    ferryDaysPerDeg: number
    /** Discovery bounties credited on the next port visit (design.md §10). */
    bountyVillage: number
    bountyLandmark: number
    /** Radius in degrees within which a landmark counts as discovered. */
    discoverRadiusDeg: number
    /** Total ivory pieces recoverable at the elephant graveyard (design.md §4.4). */
    graveyardIvory: number
    /** Random ivory yield per dig at the graveyard (uniform, averages ~5). */
    graveyardIvoryPerDig: { min: number; max: number }
    /** Fraction of the buy price the traveler gets back when selling gear. */
    equipmentSellFactor: number
  }
  /** Native-village trade (design.md §9/§10): gifts are the local currency. */
  village: {
    /** Gift-currency buy prices for the baseline goods sold in every village. */
    giftPrices: Partial<Record<EquipmentId | 'food', number>>
    /** Gifts paid to the traveler for one sold piece of gear. */
    sellGifts: number
  }
  /** Village life vignettes (design.md §19.10). */
  villageLife: {
    /** The children's game of tag (work-order 480/351). */
    tag: {
      /** How many children play in a village at full seasonal presence. */
      childCount: number
      /** The chaser's flat-out pace (m/s) at a full reserve. */
      sprintSpeed: number
      /** The runner's top pace as a factor over the chaser's (> 1). */
      runnerBoost: number
      /** Cruise (trot) pace as a fraction of the sprint; at or below it the
       *  reserve refills. */
      trotFactor: number
      /** The deliberate recovery pace, as a fraction of the sprint. */
      recoverFactor: number
      /** The pace a chase never falls below, as a fraction of the sprint. */
      floorFactor: number
      /** Reserve spent per second at the full sprint pace. */
      drainPerSecond: number
      /** Reserve refilled per second at or below the trot. */
      recoverPerSecond: number
      /** Low threshold: at or below it a child breaks off into recovery. */
      breakOff: number
      /** High threshold: at or above it a recovering child presses again. */
      resume: number
      /** A runner sprints while the chaser is this close. */
      pressureDistance: number
      /** A chaser presses only at a target within this reach. */
      chaseReach: number
      /** Inside this distance the chaser presses whatever the gap is doing. */
      commitDistance: number
      /** The small distance a catch happens within. */
      catchDistance: number
      /** How much nearer a candidate must be before the chaser switches to it. */
      targetSwitchMargin: number
      /** The freshly-tagged child's immunity against an instant re-tag. */
      immunitySeconds: number
      /** Backstop: one chaser's tenure before the group breaks off into idling. */
      resolveCapSeconds: number
      /** How long the group idles before starting again. */
      idleSeconds: number
      /** Time constant of the gap-trend ease (the burst cadence). */
      trendTau: number
      /** Gap trend at or below which the chaser opens a burst. */
      trendEnter: number
      /** Gap trend at or above which it breaks the burst off. */
      trendLeave: number
      /** Per-child spread of the RATES and the opening reserve (never a pace). */
      variation: number
      /** Seconds without real movement before a child is nudged free. */
      unstuckSeconds: number
      /** Seconds a child keeps going the same way ROUND an obstacle, so it
       *  follows its edge instead of pacing to and fro at its face. */
      edgeSeconds: number
      /** Dev-mode alarm: a group that could play and has produced neither a
       *  catch nor a fresh round for this long raises `tag-silent`. */
      silenceSeconds: number
      /** Forward lean (rad) at the full sprint. */
      leanAtSprint: number
      /** How fast the drawn body may turn, in rad/s. */
      turnRate: number
      /** Largest angle (rad) between a running child's body and its way
       *  before it sets off: past it, it turns on the spot first. */
      setOffTurn: number
      /** Seconds the freshly caught child stands before it chases (work-order
       *  1176); never longer than `immunitySeconds`. */
      caughtPauseSeconds: number
      /** A caught child's slump on the primitive figure (work-order 1239):
       *  trunk lean and arm roll (rad). */
      caughtSlumpLean: number
      caughtSlumpArmRoll: number
      /** Largest trunk turn (rad) the chaser's gaze takes toward its quarry. */
      gazeTurnMax: number
      /** The catcher's wordless cry: length (s), per-cry pitch spread (±
       *  fraction), reach (m) and level (a factor on the voice peak). */
      crySeconds: number
      cryPitchSpread: number
      cryReach: number
      cryGain: number
      /** Radius of the children's play ground — how far from its middle they
       *  may roam. It is what keeps them a GROUP the player can stand among
       *  (point 481/478), not a scatter across the whole settlement. */
      playRadius: number
    }
    /** The children's game at the river bank (work-order 687): the phases of one
     *  cycle, the stage's own distances and the berth they give the traveller.
     *  The paces, the stamina and the steering are the tag game's above. */
    bankGame: {
      /** The bank round's own catch ring (m): it overrides the tag round's,
       *  which shrank to a hand's reach in work-order 1176. */
      catchDistance: number
      /** Whether a visit finds the group at its rocks, its first cycle opening
       *  at once (work-order 1250); off, a visit opens with a roaming phase. */
      visitOpensAtBank: boolean
      /** How long the group roams its own quarter between two cycles. */
      roamSeconds: number
      /** Per-cycle spread of that length, 0..1 (0 = a metronome). */
      roamSpread: number
      /** Backstop on the walk down to the bank. */
      gatherSeconds: number
      /** Backstop on one run. */
      runSeconds: number
      /** Game-time target for the first crossing past a spectator at mid-stretch. */
      crossingWaitSeconds: number
      /** Visible held-standing pause while the catcher taps ROCK. */
      tapPauseSeconds: number
      /** Backstop for the tapper's short walk into the line. */
      tapReturnSeconds: number
      /** Settling radius for the catchers at their stations. */
      catcherStationDistance: number
      arrivalHoldSeconds: number
      /** Bound on queuing for stone contact, separate from the group's walk backstop. */
      arrivalApproachSeconds: number
      /** Backstop on the walk between two runs. */
      regroupSeconds: number
      /** How long the group walks toward its roaming quarter before roaming again. */
      partSeconds: number
      /** How long caught children stay slumped after the cycle's last run. */
      endPauseSeconds: number
      /** Complete cycles one play session runs back to back before the
       *  children part and roam. */
      seriesCycles: number
      /** Arrival (safe) radius around a rock's centre, outside its collider;
       *  the runner walks on from here before its hand names the stone. */
      reachDistance: number
      /** How far off a rock's centre a child's waiting station stands. */
      standOff: number
      /** Side-by-side spacing of the stations at one rock. */
      stationSpacing: number
      /** Sideways spacing of the runners' lanes across the stretch. */
      laneSpacing: number
      /** How near a catcher must be before a runner bends its line round him. */
      dodgeDistance: number
      /** How far sideways that bend carries the runner's aim at the closest. */
      dodgeReach: number
      /** How fast a roaming child's heading drifts (rad/s). */
      roamTurn: number
      /** How near a playmate ahead bends a roaming child's walk away (m). */
      roamGap: number
      /** How long the climber may make no progress toward the boulder before giving up. */
      roamGoalSeconds: number
      /** How far outside the boulder's own collider the climber stops before it
       *  steps up onto the stone (work-order 1080). */
      climbApproach: number
      /** How long the step up onto the stone takes, and the step back down. */
      climbRiseSeconds: number
      climbSinkSeconds: number
      /** How long the child stands on the stone before coming down. ROCK is
       *  spoken at the top of the rise, so this is the time the player has to
       *  connect the word with what the child is standing on. */
      climbHoldSeconds: number
      /** How high a scattered boulder's top must stand for the FALLBACK search
       *  to take it as the climbed stone when the layout derived none (m); with
       *  none that tall the fallback takes the tallest stone there is. */
      climbableRockTop: number
      /** The most OVERTIME the off-game ROCK guard may hold a cycle for, past
       *  the roaming phase's own length. Beyond it the RIVER call goes out with
       *  that one cycle's boulder unnamed. */
      roamGuardSeconds: number
      /** The pace of every walk that is not a run (m/s). */
      walkPace: number
      /** The EXTRA berth the children give the traveller over a villager. */
      strangerBerth: number
      /** Ordinary gap between two utterances; the first arrival is guaranteed. */
      utteranceGapSeconds: number
      /** Dev-mode alarm (point 589): a round that could speak and has said
       *  nothing for this long raises `bank-speech-silent`. */
      roundSilenceSeconds: number
      /** Where the children's stretch is centred along the bank, in metres
       *  DOWNSTREAM of the settlement's bank normal (negative: upstream;
       *  work-order 1245). */
      stretchCentre: number
      /** How far the children's roaming quarter's centre may lie from the
       *  middle of their bank stretch (work-order 1245), in metres. */
      quarterWithin: number
      /** How far inside the CALL register's reach of the stage's photographing
       *  stand the children's roaming quarter's far rim is sought (m;
       *  work-order 1245). */
      quarterCallMargin: number
    }
    /** The adults' water errands and paired digging, which teach RIVER and DIG
     *  (work-order point 483). */
    adultErrands: {
      /** Seconds between two staged errands. */
      intervalSeconds: number
      /** Random spread of that interval, 0..1 (0 = a metronome). */
      intervalSpread: number
      /** How long a villager stays at the place it was sent to. */
      dwellSeconds: number
      /** How long a bout of visible digging lasts. */
      digSeconds: number
      /** Where a digger stands to work a site: metres from the site centre
       *  (work-order 1125). Both members of a pair stand on this rim, on
       *  opposite bearings, facing each other across the hole. */
      digStandDistance: number
      /** Slack on that stand before a body counts as away from the pit and
       *  stops playing the stroke (work-order 1125). */
      digStandTolerance: number
      /** Backstop: an errand never outlives this, however the walk goes. */
      errandSeconds: number
      /** Seconds of NO headway toward the target after which the errand is let
       *  go for BOTH partners, including one already waiting at his spot. */
      stallSeconds: number
      /** The pace a villager walks at while on an errand (m/s). */
      pace: number
      /** How many errand villagers a village keeps out and about. Read when a
       *  settlement is entered (like the children's count), so an edit takes
       *  effect on the next visit rather than mid-scene. */
      villagerCount: number
      /** How far beyond the upstream end of the children's stretch the water
       *  path lands, in metres along the bank (work-order 1245). */
      waterFootBeyond: number
    }
    /** The fishermen's dugout beside the children's bank game (work-order
     *  1237, two men and a drift net since 1245). Distances in metres along
     *  the bank (s, downstream of the settlement's bank normal) and out from
     *  the waterline. */
    canoe: {
      /** How far out from the waterline the lane lies. */
      laneOut: number
      /** The lane's upstream and downstream ends, as s. */
      laneStart: number
      laneEnd: number
      /** The least distance the range keeps from the children's stretch and
       *  from the adults' water-work sites: a 10 m hearing zone round each
       *  plus the 10 m hearing radius. */
      stretchGapMin: number
      /** Ground speed against the current, and carried with it (m/s). */
      upstreamSpeed: number
      downstreamSpeed: number
      /** The bow swinging out into the current at the upstream end, while the
       *  net is paid out. */
      turnSeconds: number
      /** Both men hauling the net in at the downstream end. */
      haulSeconds: number
      /** Running the bow onto the sand, and pushing back off to the lane. */
      landSeconds: number
      launchSeconds: number
      /** The net man stepping between his seat and the bank, lifting or
       *  setting down the basket, and one fish handed over into it. */
      stepSeconds: number
      liftSeconds: number
      fillSecondsPerFish: number
      /** The net man's hands ashore: their height over the ground (m) while he
       *  holds the basket at the bow, its rim in his hands; and his trunk's lean
       *  added at the bottom of a bend (rad). At the bottom his hands are at the
       *  rim of the basket standing on the ground. */
      basketHoldHeight: number
      netManBendLean: number
      /** The longest a word waits for the settlement's floor before the boat
       *  goes on unspoken (the floor then forgets it). */
      wordWaitSeconds: number
      /** Seconds after a visit opens until the net man's first word: the
       *  dugout is found this far short of the lane's upstream end. */
      firstCallSeconds: number
      /** Fish per haul, drawn per haul, and their length (m). */
      catchMin: number
      catchMax: number
      fishLengthMin: number
      fishLengthMax: number
      /** The drift net's float line: its length trailing behind, its reach
       *  out into the river, and how many floats show it. */
      netLength: number
      netReach: number
      netFloats: number
      /** One paddle stroke against the current, one steering stroke, and one
       *  pull of the net hand over hand. */
      strokeSeconds: number
      steerStrokeSeconds: number
      haulStrokeSeconds: number
      /** The dugout's length and beam. */
      hullLength: number
      hullBeam: number
    }
    /** The fishermen's own fire by the landing (work-order 1245): the carrier,
     *  the griller, the smoking rack and the pounding pair who eat there. */
    fishFire: {
      /** The fire: this far upstream of the landing and inland of the top of
       *  the bank (m). */
      fireBack: number
      fireInland: number
      /** Walking paces (m/s). */
      carrierPace: number
      duoPace: number
      /** Setting down or taking up a basket or a fish. */
      liftSeconds: number
      /** How long before the full basket is set down the carrier is meant to
       *  be back at the bank. */
      carrierLeadSeconds: number
      /** The least time one fish takes to gut. */
      gutMinSecondsPerFish: number
      /** Fish at the carrier's fire at the start, still to be gutted. */
      startFish: number
      /** Fish over the embers at once, and how long each grills. */
      grillSlots: number
      grillSeconds: number
      /** The griller's handling: a fish off the board, a turn, onto the
       *  rack, and the driest into the storage basket. */
      takeSeconds: number
      turnSeconds: number
      laySeconds: number
      packSeconds: number
      /** The fill the rack is kept at. */
      rackFill: number
      /** Smoked fish in the storage basket at the start. */
      storageStart: number
      /** The pounding pair (point 1282): how often they walk to the rack
       *  together (s, with a spread 0..1), how long a fish takes to eat and
       *  one bite, and where their mortar stands — this far back from the
       *  rack toward the village and this far to the side of that bearing. */
      duoIntervalSeconds: number
      duoIntervalSpread: number
      eatSeconds: number
      biteSeconds: number
      duoHomeBack: number
      duoMortarOffset: number
      /** Side by side at the rack: the gap between the two women (m). */
      duoRackGap: number
      /** The wait budget per round, boat and carrier alike (s, averaged). */
      waitBudgetSeconds: number
      /** The fishers' cook-shelter (point 1275): half the post square (m), wide
       *  enough that the grill, its forked posts and the kneeling griller stand
       *  beneath it — the village shelter's 1.35 m would leave him outside. */
      shelterPostR: number
      /** Collision (point 1275): the stand-off added round each drawn prop, and
       *  the body radius of a fisher the traveller cannot walk through. */
      colliderMargin: number
      figureBodyR: number
    }
    /** The weaver's loom (work-order 1157): the station that shows weaving AND
     *  teaches UPSTREAM/DOWNSTREAM a second time, on a walking body instead of
     *  the children's running groups. */
    loom: {
      /** Whether a village lays the loom at all. Off since the user parked the
       *  weaving scene (29.09.2026); the station, its words and its tests stay
       *  in the game so it can be switched back on. */
      placed: boolean
      /** Metres from the weaver's seat to each warp stake — half the stretched
       *  warp. The seat is its MIDPOINT, so both calls send the helper away. */
      warpHalf: number
      /** Metres from the seat at which the helper works when a call sends him
       *  to one end. Inside `warpHalf`, so he is plainly ON the warp. */
      tendStand: number
      /** Seconds of one shuttle pass: across the warp and back again. */
      passSeconds: number
      /** Metres of woven strip one completed pass adds to the cloth. */
      clothPerPass: number
      /** Seconds between two NAMED tendings. The throws themselves say no words;
       *  this is the rate the two direction words fall at. */
      tendIntervalSeconds: number
      /** Random spread of that interval, 0..1 (0 = a metronome). */
      tendIntervalSpread: number
      /** How long the helper works at the end he was sent to. */
      tendDwellSeconds: number
      /** The pace he walks the warp at, in metres per second. */
      helperPace: number
      foldSeconds: number
      weaveSaturation: number
      helperCycleSeconds: number
      stackCap: number
      stackFallback: number
      stackSeedMin: number
      stackSeedMax: number
      beatPeak: number
      beatAttack: number
      beatDuration: number
      beatFrequency: number
    }
    /** Grain pounding at the village mortar (`mortarPounding.ts`): the mortar's
     *  shape, the pestle, the full-body stroke of the two women who pound it
     *  alternately, the grain puff and the thud. Lengths in metres, at the
     *  figure's own scale (a 1.34 m villager). */
    mortar: {
      /** How many women pound the one mortar: 1, or 2 striking alternately. */
      pounders: 1 | 2
      /** Seconds of ONE woman's stroke, impact to impact. */
      strokeSeconds: number
      /** Overall height of the mortar, rim included (waist-high to the figure). */
      height: number
      /** Outer radii: the flared foot, the narrow waist and the rim. */
      footRadius: number
      waistRadius: number
      rimRadius: number
      /** How far the hollowed bowl reaches down from the rim. */
      bowlDepth: number
      /** The grain's surface, this far below the rim. */
      grainBelowRim: number
      /** From the mortar's centre to where each woman stands. */
      standOff: number
      /** Sideways from the centre that each woman's pestle lands, so the two
       *  shafts pass each other instead of meeting in the bowl. */
      strikeOffset: number
      /** The pestle: its length, its radius, and where it is gripped (measured
       *  from its foot). */
      pestleLength: number
      pestleRadius: number
      gripFromFoot: number
      /** Half the gap between the two hands across the shaft. */
      gripHalf: number
      /** At impact the pestle foot goes this far below the grain's surface. */
      impactDepth: number
      /** At the top of the stroke the foot hangs this far above the rim. */
      liftAboveRim: number
      /** Lifted, the foot hangs this far toward her over the opening (none
       *  in the bowl), so the raised shaft stands upright before her face. */
      footDrift: number
      /** The knee dip at impact: the body's height shrinks by this fraction. */
      squatDepth: number
      /** Forward lean of the trunk at impact and at the top (rad). */
      leanImpact: number
      leanTop: number
      /** The grain puff: grains thrown, how long they fly (s), how fast (m/s). */
      puffGrains: number
      puffSeconds: number
      puffSpeed: number
      /** The thud: envelope peak, attack and length (s), lowpass corner (Hz). */
      thudPeak: number
      thudAttack: number
      thudDuration: number
      thudFrequency: number
    }
    /** The glance at the traveller (design.md §19.10): an inhabitant inside
     *  the radius turns its facing toward the player for a few seconds. */
    notice: {
      /** Distance (m) inside which an inhabitant may notice the traveller. */
      radius: number
      /** Seconds an adult's glance holds before it returns to its errand. */
      glanceSeconds: number
      /** A child's glance is this many times an adult's. */
      childFactor: number
      /** Seconds after a glance before the same inhabitant may glance again. */
      cooldownSeconds: number
      /** Most inhabitants of one settlement glancing at the same moment. */
      maxAtOnce: number
      /** Distance (m) a goat shies away from the traveller. */
      goatShyStep: number
      /** Seconds the goat takes for that step. */
      goatShySeconds: number
      /** A child moving faster than this (m/s) is in the chase and stays in it. */
      childMaxSpeed: number
    }
    /** The inhabitants take notice of each other (design.md §19.10): a
     *  meeting, a handover of the head load, and a gathering at the fire. */
    encounters: {
      /** Distance (m) inside which two walking villagers may meet. */
      radius: number
      /** Seconds a meeting holds before both resume their errands. */
      meetSeconds: number
      /** Seconds before the same pair may meet again. */
      pairCooldownSeconds: number
      /** Seconds after any meeting before a walker may meet anyone. */
      walkerRestSeconds: number
      /** Chance (0..1) that a pair coming into range actually meets. */
      meetChance: number
      /** Chance (0..1) that a meeting with exactly one carrier hands the load over. */
      handoverChance: number
      /** Peak forward lean (rad) of the greeting bow. */
      bowLean: number
      /** No meeting where either figure stands this close (m) to a doorway. */
      doorClearance: number
      /** Figures beside the kneeling tender in the fire gathering. */
      gatherCompanions: number
      /** Radius (m) of the gathering's ring around the fire. */
      gatherRing: number
      /** A slot is refused this close (m) to another figure's fixed spot. */
      gatherAvoid: number
    }
    /** The body every inhabitant presents to every other (work-order 578). */
    separation: {
      /** Body radius of a figure drawn at scale 1; a child's is this times its
       *  own scale. Smaller than the mover footprint, like the animals'. */
      bodyRadius: number
      /** Overlap tolerated before anything is corrected (the anti-jitter band). */
      slop: number
      /** Fraction of the remaining overlap taken out per frame (0..1). */
      stiffness: number
      /** Cap on the push speed (m/s). */
      maxSpeed: number
      /** Seconds wedged before the escape nudge is asked for. */
      wedgeSeconds: number
      /** Sweeps a group may take in one frame, so a CHAIN of three or more
       *  figures comes apart in the frame it formed. */
      passes: number
      /** Extra body radius of a figure while it walks: the stride and the arm
       *  swing reach past the torso disc, so two walkers at disc contact still
       *  drew one inside the other. */
      strideMargin: number
    }
  }
  /** Village speech and drums (design.md §13.4, docs/communication-poc-spec.md). */
  communication: {
    /** Constant pause between the atoms of a phrase — spoken and drummed alike. */
    phrasePauseSeconds: number
    /** How far an utterance carries, in place-scene units. */
    hearingRadius: number
    /** Seconds per spoken syllable — the constant pace of every utterance. */
    syllableSeconds: number
    /** Steepness of the hearing falloff; the level at the rim is 1/(1+falloff). */
    talk: { reach: number; loudness: number; falloff: number }
    call: { reach: number; loudness: number; falloff: number }
    /** Visible consequence after the last syllable; calibratable seconds. */
    consequenceSeconds: number
    /** How long an INSTRUCTED body waits after the last syllable before it
     *  starts doing what it was told (work-order 1184). Serves the water errand
     *  and the loom alike; the word's own length is added to it. */
    instructionHoldSeconds: number
    /** Stuck-situation backstop, measured against shipped work in tests. */
    speechHoldSeconds: number
    /** How long the hypothesis stands over a speaker's head, for one atom. */
    labelSeconds: number
    /** Carrier pitch of the LOW syllable `ba`, in Hz (point 587). */
    speechPitchHz: number
    /** Child low carrier; the same shared interval transposes the whole pair. */
    speechChildPitchHz: number
    /** Maximum stereo pan, 0 = mono, 1 = full width (calibratable). */
    speechStereoWidth: number
    /** The HIGH syllable `BA` as a multiple of the low pitch — the interval that
     *  carries the entire language, so it is calibratable on its own. */
    speechPitchInterval: number
    /** Relative level of the village speech on its OWN bus (point 577): the
     *  syllables are the one sound the player must hear, so `ambientVolume`
     *  ("everything else") no longer touches them. */
    speechVolume: number
    /** Envelope peak of ONE chief's drum-message strike, before the ambience
     *  volume under it (`drumMessagePlan`). The message is the PoC's one piece
     *  of long-range speech, so it carries its own level rather than the
     *  meaningless bed's `drumBed.villageGain`. */
    drumMessagePeak: number
    /** The gap between the top of a speaker's DRAWN head and its note's tail
     *  tip, in screen pixels (the note's anchor is the head top itself).
     *  `px` is the lift applied; `minPx`..`maxPx` is the band the rendered gap
     *  must fall in at every camera distance (verification asserts it). */
    labelTipGap: { px: number; minPx: number; maxPx: number }
    /** How an older note stands back while a newer one is shown (speechLabelRecedes). */
    labelRecede: { opacity: number; scale: number }
    /** The note's size on screen (speechBubbleScale): `baseScale` times a
     *  power law through `nearScale` at `nearDistance` and `farScale` at
     *  `farDistance` (camera-to-note, settlement units), held at `farScale`
     *  beyond and capped at `maxScale` up close. Never wider than
     *  `maxViewportWidth` nor taller than `maxViewportHeight` of the viewport. */
    speechBubble: {
      baseScale: number
      nearDistance: number
      farDistance: number
      nearScale: number
      farScale: number
      maxScale: number
      maxViewportWidth: number
      maxViewportHeight: number
    }
    /** How close the traveller must stand to the chief, in settlement units, for
     *  the find from the boulder to be laid in his hands. */
    giveReach: number
    /** How fast the chief crosses between his hut and his drummer, in
     *  settlement units per second (design.md §13.4). */
    chiefWalkSpeed: number
    /** The minute he stands beside the drummer before he walks home — counted
     *  from his arrival and afresh from every drum message. */
    chiefStaySeconds: number
    /** How far beside the drummer he takes his stand, in settlement units. */
    chiefBesideDrummer: number
    /** Clear passage between the hut wall and the chief’s robe at his door. */
    chiefHutGap: number
    /** Least angle, in degrees, between the chief’s hut and the market hut as
     *  seen from the drummer, so his pointing gesture names one hut only. */
    marketBearingFromChief: number
    /** How near the traveller must stand to the chief or to the drummer for the
     *  use key to reach either man. */
    chiefTalkReach: number
  }
}

export const balance: BalanceConfig = {
  hudLabelGapPx: 6,
  travelSpeed: 5.6, // reduced 30% from 8 for a calmer overland pace
  placeWalkSpeed: 10,
  placeStrafeFactor: 0.8,
  // Educated guess (CLAUDE.md §2): 0.30 m is about knee height on a grown body,
  // the step a walker takes without breaking stride. The scatter draws its
  // instance scale from 0.3 to 1.0, so tops run 0.16-0.53 m: everything up to
  // scale ~0.57 becomes ground and the taller half stays an obstacle, while the
  // derived climbing stone (scale 1, top 0.53 m) stays well clear of it.
  placeStepOverTop: 0.3,
  walkerUnstuckSeconds: 4, // an inhabitant wedged this long is teleport-nudged free (point 155)
  walkerUnstuckMinDistance: 0.6, // calibratable: one adult body width out of the pinned position
  unstuck: {
    // Calibratable: half a metre is well under one walking step, so a man who
    // really is wedged never crosses it while a man edging along a wall does;
    // three seconds of holding the key is long enough that ordinary bumping into
    // a hut stays silent. The search reaches across a compound (12 m) in half-
    // metre rings — fine enough to find the slot between two huts.
    stallDistance: 0.5,
    stallSeconds: 3,
    searchRadius: 12,
    searchStep: 0.5,
  },
  // Calibratable: 0.7 m is about mid-thigh on a grown man — the depth at which
  // wading stops being walking. It lands the far edge of the walkable region
  // roughly three metres past the waterline, well inside the drawn shallows.
  bankWadeDepth: 0.7,
  // Calibratable: 0.12 m is ankle-deep on a grown man — far enough in that the
  // water is unmistakably around his feet, shallow enough that he is standing
  // rather than wading. Solved on the profile, it lands the carrier a few
  // centimetres past the drawn waterline.
  bankFillDepth: 0.12,
  // Calibratable: 0.8 s down, 1.6 s under the surface, 0.8 s up. A grown man
  // squats to the water and stands up again at that pace (at 1.4 s for the
  // whole act he dropped in 0.28 s), and the errand's own timing backstops
  // are untouched.
  bankFillSeconds: 3.2,
  // Calibratable (work-order 1117): solved against the dip's own hand, which
  // sits at the surface. 2.2 rad lays the jar base-up with its axis about 35°
  // under level; held near the base and slid 0.15 m up the arm, the mouth's
  // centre stands ~3 cm under the water and the jar's centre ~4 cm above it.
  bankFillJar: { tilt: 2.2, reach: 0.12, lift: 0.15 },
  // Calibratable (work-order 1117): two rings at once, each spreading from the
  // mouth's own size to about a metre across in 0.9 s, so the 1.4 s fill shows
  // a ring born and a ring spreading.
  bankFillRing: { count: 2, period: 0.9, startRadius: 0.16, endRadius: 0.55, opacity: 0.55 },
  // Calibratable (point 1590): a thin, faint ripple just round the two legs,
  // at full strength from 6 cm of water. The surface itself cuts the legs off;
  // the 0.26 m / 0.6 collar of the first try read as a white plate under them.
  bankWadeRing: { radius: 0.2, opacity: 0.28, fullDepth: 0.06 },
  // Calibratable (work-order 1250): at the Bambara village the map's Niger
  // begins 5-29 m past the drawn waterline along the visible bank; 40 m covers
  // that gap with room, and a map river further off is left alone.
  backdropRiverFillReach: 40,
  // Estimated, calibratable: beside the carrier's place on his jar hand's side,
  // clear of his feet and of the plank, within the reach of a tipped jar.
  waterStandPot: { x: -0.62, z: 0.76, height: 0.5, radius: 0.23, mouthRadius: 0.15 },
  // Estimated, calibratable: before his chest, clear of the pot's rim.
  waterJarPourHold: { ahead: 0.4, height: 1.02 },
  // Estimated, calibratable: ~1 s down from the head, ~1.5 s of water, then upright.
  waterJarPourSeconds: 3.4,
  // Estimated, calibratable: past level, so the last of the water runs out.
  waterJarPourTilt: 1.95,
  // Calibratable: stop within 0.3 m of the assigned spot. The generic 1.1 m
  // tolerance let a waiting carrier occupy the sender's approach lane.
  waterStandArrivalRadius: 0.3,
  // Calibratable: the stand's solid body (0.6 m) plus a walker's radius (0.3 m)
  // plus a little, so the carrier stands at the table's edge, not 2.4 m off it.
  waterStandReach: 0.95,
  // Calibratable: the generic 0.3 m stopped him 1.2 m off the stand's centre,
  // three quarters of a metre short of the plank.
  waterStandTableArrivalRadius: 0.1,
  // Calibratable: long enough to read as reaching, lifting and straightening.
  waterJarTakeSeconds: 1.6,
  // Estimated, calibratable: clear of the plank and the jars beside it.
  waterJarRise: 0.18,
  // Calibratable: a lift from the hip to the head reads as one deliberate
  // movement at about a second; 0.35 s (the clips' arm hand-over) read as a pop.
  waterJarLiftSeconds: 1.1,
  // Calibratable: ~1.1 s from the pot to the plank, then released and ~0.7 s to
  // straighten up.
  waterJarPlaceSeconds: 2.2,
  // Calibratable: the straightening half of the take.
  waterJarSettleSeconds: 0.6,
  // Calibratable: keep the entire radius deep enough to dip the mouth and shallow
  // enough to leave the jar's centre above water (riverBank.test.ts).
  bankFillArrivalRadius: 0.05,
  // Calibratable (point 1590): back up to the top of the bank (the plate edge
  // lies BANK_SHORE_HALF = 1.2 m inland of the waterline) before turning for the
  // stand, released within 0.35 m so the step out reads as a step out.
  bankFillExit: { inland: 1.2, arrivalRadius: 0.35 },
  placeEdgeBand: {
    // Calibratable: ~8 m of give-way at a slightly softened 0.8 strength —
    // tuned by the operator in play on 27.08.2026: the wider, gentler ramp
    // reads as trodden ground giving way rather than a stripe. 0.4 m of wander
    // bows the outline visibly; the wander stays bounded by the band's VISIBLE
    // FALL rather than its full width (work-order 581), and a warp that pushed
    // the true boundary out of that fall would mislead.
    widthM: 8,
    wanderM: 0.4,
    strength: 0.8,
  },
  bloodStain: {
    // Calibratable: the base patch keeps the size point 267 shipped, and a
    // quarter of the radius of swing reads as an unmistakably organic outline
    // at the bird's-eye zooms a player can reach without turning into a star.
    sizeScale: 1,
    irregularity: 0.24,
  },
  mouseSensitivity: 0.0011,
  lookPitchLimitDeg: 85, // just short of vertical (point 392); the view never rolls over
  ambienceVolume: 0.1,
  footstepVolume: 2, // footsteps twice as loud as the rest (user request)
  ambientVolume: 0.5, // every other ambient sound half as loud (user request)
  birdsongVolume: 1, // per-source birdsong slider (point 153); 1 = design gain
  villageBed: {
    // Estimates (calibratable, CLAUDE.md §2), judged against the village speech
    // (speechVolume 3 on its own bus) and the drums: the bed sits well under a
    // close voice, so it reads as life around the words, never over them. The
    // two bases are capped by the mix limiter's knee: with the fire at its
    // ring, a single close called voice still gives up under 0.25 dB
    // (ambience.test.ts, the headroom cases).
    mortarVolume: 1, // calibratable
    goatVolume: 1, // calibratable
    fireVolume: 1, // calibratable
    goatBase: 0.4, // calibratable
    fireBase: 0.5, // calibratable
    fireAudible: 14, // calibratable
  },
  mixLimiter: {
    // Estimates (calibratable): a knee with 0.1 of room to bend in, under a
    // ceiling 0.45 dB below full scale. Point 1156.
    threshold: 0.85,
    ceiling: 0.95,
  },
  drumBed: {
    // Message drums bypass this switch. The meaningless ambient bed ships off.
    enabled: false,
    // Two bars establish a phrase, followed by enough silence that the bed
    // cannot read as an endlessly repeated loop. All are calibratable (§2).
    stepSeconds: 0.25,
    phraseBars: 2,
    phraseGapMinSeconds: 1.4,
    phraseGapMaxSeconds: 3,
    // A village keeps its own small, deterministic character for the visit;
    // neither spread is wide enough to turn the bed into message drumming.
    tempoSpread: 0.07,
    pitchSpread: 0.08,
    pitchStartHz: 112,
    pitchEndHz: 48,
    hitSeconds: 0.18,
    accentShift: 0.35,
    // After roughly a minute the pauses are 2.6x their opening length. The
    // bed remains present as place character, but demands progressively less.
    thinAfterSeconds: 60,
    thinMaxGapFactor: 2.6,
    villageGain: 0.42,
    nearbyGain: 0.14,
  },
  surf: { nearRadius: 0.4, cutoff: 3 }, // surf full within 0.4° of the coast, silent beyond 3° (point 153, calibratable)
  daysPerUnit: 0.2,
  foodPerDay: 0, // demo start preset (point 104): no hunger by default; debug-editable
  foodUnitDays: 28, // one purchased food unit lasts four weeks (user calibration)
  terrainCost: {
    desert: 1.2,
    savanna: 1.0,
    jungle: 1.3, // with a machete (cleared path)
    mountain: 1.5, // with a rope (safe, fast)
    water: 2.0, // swimming, without a canoe
  },
  junglePenalty: 2.3, // no machete: 1.3 * 2.3 ≈ 3.0
  mountainPenalty: 1.67, // no rope: 1.5 * 1.67 ≈ 2.5
  canoeSpeedup: 3.0, // with a canoe water travel is 3x faster (user calibration)
  canoeLandPenalty: 2.5, // carrying the canoe: 2.5x slower on ANY land (user calibration: was 1.6, too weak)
  currentDrift: 0.2, // deg/s at full strength (~2 world units/s, ~35% of walking)
  currentWaterfallBoost: 4.0,
  currentWaterfallRadius: 0.5,
  mountainFall: {
    chancePerDay: 0.35,
    severeShare: 0.35,
    itemLossChance: 0.4,
  },
  digRadius: 3,
  placeEnterRadius: 2.5,
  settlementRoom: 1.1,
  observerMargin: 8.5, // calibratable (work-order 1252/1273): room around a watched scene before the boundary
  // 0.6 → a 1.5-unit collider around the marker: it matches the drawn cluster
  // (the port's main house plus annex reaches ~1.3 units past the anchor, the
  // village huts ~1.45) and stays inside the river clearance every place keeps
  // (geo.ts PORT_RIVER_CLEARANCE_DEG = band + 0.15° = 1.5 units), so a canoe
  // passage down the channel is never deflected by a riverside settlement.
  placeCollisionFactor: 0.6,
  oceanSwimMarginDeg: 1.0, // calibratable: swimmable coastal band width in degrees (point 221: narrowed from 1.2 so the traveller cannot wade ~1.18 deg out into deep blue while the ~0.89 deg nearshore stays swimmable)
  strandedExit: { searchStep: 0.5, searchRadius: 20, minHeadingCos: 0.5 }, // calibratable: the report's trap lay under a unit off the beach; cos 0.5 = a 60° cone
  randomEventsEnabled: false, // demo start preset (point 104): events off by default; debug toggle
  // Per-day base probabilities (design.md §14). Reduced by a factor of 5 from
  // the earlier calibration on user request — events should be markedly rarer.
  events: {
    animalAttack: 0.004,
    robberAttack: 0.002,
    crocodile: 0.012,
    fever: 0.0024,
    sunblindness: 0.002,
    sandstorm: 0.0024,
    waterfallSweep: 0.024,
    findRemains: 0.0008,
    cooldownDays: 5,
  },
  deadline: {
    enabled: false, // suspended for now (design.md §5.1) — the date stops at 31.12.1895
    days: 1826, // about five years (design.md §5)
    warning1: 0.6,
    warning2: 0.85,
    successorDayPenalty: 30,
  },
  health: {
    max: 100,
    regenPerDay: 4,
    starvationDrain: 6,
    feverDrain: 8,
    dehydrationDrain: 10,
    sunblindDrain: 3,
    woundLightDrain: 2,
    woundSevereDrain: 7,
    woundHealLightDays: 6, // a light wound closes on its own in about a week (fed)
    woundHealSevereDays: 10, // a severe wound subsides to a light one (fed)
    dehydrationOnsetDays: 0.5,
    canteenDrainPerDay: 0, // demo start preset (point 104): no thirst by default (was 0.9); debug-editable
    canteenDesertDrainPerDay: 0, // demo start preset (point 104): was 3.0; debug-editable
    canteenCapacity: 500, // user calibration: reduced from 2000; at the former 0.9 drain a full canteen lasted 500/0.9 ≈ 555 land days
    sunblindRecoveryDays: 3,
    poorThreshold: 40,
  },
  showHiddenObjects: false,
  inventoryCapacity: 20,
  reputation: {
    friendProtectRadiusDeg: 1.5,
    friendAidCooldownDays: 10,
    friendVillageFoodDays: 21,
  },
  camps: {
    lootChancePerDay: 0.03,
    campRadiusDeg: 0.3,
  },
  travelCameraFollow: {
    tau: 0.13, // calibratable: the former 0.12/frame lerp at 60 fps (-1/(60·ln 0.88))
    snapDistance: 30, // calibratable: far above the walking lag (~0.7), below any jump
    southReachCompensation: 0.5, // calibratable: about half the reach asymmetry (user choice 05.10.2026); 1 = full 1:1
  },
  walkFeel: {
    accelTau: 0.10, // brisk ramp-up, no rubber-banding
    decelTau: 0.06, // settles a touch faster than it starts
    stepCadence: 0.9, // step-phase rad per metre (≈ a stride every ~1.7 m at bob 2x)
    bobAmp: 0.045, // m vertical head bob at full speed
    swayAmp: 0.025, // m lateral figure-eight
    maxRollDeg: 2.5, // strafe lean
    rollTau: 0.09,
    idleSwayAmp: 0.004, // m — well under a centimetre
    idleSwayRate: 0.7,
  },
  panoramaWildlife: {
    dryShoreMinDrinkers: 4, // the dry season VISIBLY gathers life at the water
    ringInner: 40, // calibratable: nearest ring 40 m past the backdrop rim
    ringSpread: 80, // calibratable: ..120 m, so one species varies ~3x in apparent size
    openPlainRingSpread: 45, // calibratable: keeps Giza's walkable radius at 98 m
    giraffeTargetDeg: 1.4, // calibratable: giraffe at mid ring; elephant ~1.07, zebra ~0.54, antelope ~0.47
    speciesHeight: { elephant: 4.2, giraffe: 5.5, zebra: 2.1, antelope: 1.85 }, // calibratable ratios
    maxApparentAngleDeg: 2.5, // safety net; the shared factor stays below it
    hazeMix: 0.55, // lift the flat near-black toward the sky horizon
    markContrast: 0.7, // calibratable: haze-reduced, still clearly visible stripes/flank band
    markBandScale: 0.6, // calibratable: ~4 broad torso bands on a two-degree zebra
    markFlankWiden: 2.5, // calibratable: the flank band spans ~a third of the flank, not one pixel
    sinkEpsilon: 0.12, // calibratable: 0.4 m at the former ~3.3 scale; feet just below the line
    landmarkMarginDeg: 8, // clearance around Giza / Table Mountain
    vicinityMinAnimals: 6, // region-typical animals guaranteed near a settlement
    vicinityRadius: 75, // ≈ 1.5× the default-zoom view ring (VIEW_AT_ZOOM1·0.5)
  },
  horizonNeighbours: {
    sightDistanceDeg: 1.2, // calibratable: Cairo↔Giza (1.08°) and Nubian village↔Abu Simbel (1.15°) in sight, Berbera↔Somali village (1.30°) not
    apparentScale: 1.36, // calibratable: keeps the Giza field over Cairo at its accepted ~11° (point 82)
    maxElevationDeg: 12, // calibratable: §2.5 looming bound
    seatMargin: 6, // calibratable
  },
  waterDrama: {
    drownSeconds: 30, // calibratable: how long the current may carry an animal
    drownFlowThreshold: 0.8, // reached only by a wet-amplified or mid-channel flow
    dryFlowFactor: 0.6, // dry-season rivers run tame — self-rescue always wins
    wetFlowFactor: 1.8, // the rains swell the current past the drown threshold
    floodFlowScale: 0.9, // calibratable: the crest reads ~1.68 — near the full rains, above the drown threshold mid-channel
    floodSweepChancePerSecond: 0.25, // calibratable: ~half the calves crossing a swollen channel for ~3 s are carried off
    floodSweepTearUnits: 4, // calibratable: well clear of the 1.2-unit rescue reach, so the braked wade after the calf is seen
    okavangoFloodRadiusDeg: 2.5, // calibratable: covers the panhandle and the distal fan around the delta site
    mireChancePerBout: 0.35, // per bout ENDING at a dry lake bank — the bank visits are already rare
    mireDrynessThreshold: 0.25, // wetness below this turns the shrinking bank to mud
    mireSeconds: 45, // the mud releases an unfound calf — the drama always resolves
  },
  riverCurrent: {
    driftBaseSpeed: 1.3, // calibratable: m/s at season factor 1 (was a fixed 0.85)
    flotsamMix: { foam: 0.5, leaf: 0.2, grass: 0.15, twig: 0.15 }, // calibratable art shares
  },
  straggler: {
    lameChance: 0.12, // calibratable: low, so a successful defence rarely costs a second price
    speedFactor: 0.45, // calibratable: well under the herd's pace, so the pair visibly falls behind
    healSeconds: 90, // calibratable: the limp always heals — the drama resolves
    herdRadius: 30, // calibratable: about two flee radii, so a post-hunt scatter is still its herd
  },
  vigil: {
    seconds: 60, // calibratable: how long the parent stands vigil before rejoining the herd
    predatorDelay: 12, // calibratable: vigil seconds until the carcass draws a predator to the keeper
  },
  scavenge: {
    clusterRadius: 15, // calibratable: carcasses this close to a flock's target share that one flock
  },
  vultureLanding: {
    landSeconds: 3.6, // calibratable: long enough to read the glide at bird's-eye distance
    flareFraction: 0.25, // calibratable: the flare is the last quarter of the landing
    touchdownSpeedRatio: 0.15, // calibratable: the bird nearly stops in the air before touchdown
    glideCurve: 1.4, // calibratable: >1 flattens the descent into the flare
    approachDistance: 20, // calibratable: glide start distance of an arriving scavenger flock
    flarePitch: 0.55, // calibratable: nose-up radians at full flare
    flareDihedral: 0.7, // calibratable: raised-wing angle of the flare/upstroke geometry
    takeoffSeconds: 2.4, // calibratable: run, flap and climb until the bird joins its flight
    takeoffRunFraction: 0.35, // calibratable: share of the take-off spent running on the ground
    liftoffSpeedRatio: 0.2, // calibratable: the run starts slow and accelerates into the climb
    flapHz: 3, // calibratable: heavy wing beats of a labouring vulture
  },
  mourn: {
    seconds: 30, // calibratable: how long the herd holds at the bones before moving on
    radius: 25, // calibratable: how close a herd's centre must pass for the bones to draw it in
  },
  parentDefense: {
    // Prey side — the weapon is the argument (point 125 grounding pass):
    preyWeapon: {
      giraffe: 1.5, // a cow's kick genuinely kills lions — the user's named case; ×0.5 (lion) = the 0.75 point 124 shipped
      zebra: 1.0, // the kick breaks predator jaws; stallions are recorded maiming pursuers
      wildebeest: 0.7, // horns and bulk: bulls gore and toss the lighter cats
      warthog: 0.7, // tusks: warthogs are documented driving cheetahs off their own kills
      antelope: 0.25, // the generic antelope has no weapon — hooves and luck
      lion: 2.0, // the lioness defending her cubs (point 145c): claws and bulk dominate a lone hyena — ×0.7 (hyena flight) caps defendChance at 0.95, killChance ~0.22
    },
    // Predator side — readiness to abandon, INVERSE to §14.1's tested danger
    // order cheetah < leopard < hyena < lion (src/systems/events.ts):
    predatorFlight: {
      cheetah: 1.0, // the lightest cat famously abandons rather than risk any injury
      leopard: 0.85, // solitary — an injury means starving, so it yields to real resistance
      hyena: 0.7, // bold in the clan, but a lone hunter breaks off under a strong defence
      lion: 0.5, // the apex rarely yields; even the giraffe's kick only sometimes deters it
      crocodile: 0.35, // a locked bite rarely lets go — yet buffalo and elephants are recorded driving crocodiles off a seized victim (point 130)
    },
    // Kill side (point 146) — how fragile the predator is under a genuinely
    // strong parent's strike. The (preyWeapon − 0.5) gate in killChance
    // encodes "a RELATIVELY STRONG parent": the antelope (0.25) kills
    // nothing, by construction. Values kept low (register: sometimes, not
    // often — being eaten stays the common ending).
    killFlight: {
      cheetah: 0.5, // light and famously fragile — a giraffe's or zebra's kick genuinely kills it
      leopard: 0.25, // sturdier than the cheetah; a lucky strike can still break it
      hyena: 0.15, // heavy-boned and thick-necked — a kick rarely does more than drive it off
      lion: 0, // STRUCTURALLY ZERO: nothing kills a lion — §19's drama depends on it staying frightening
      crocodile: 0, // STRUCTURALLY ZERO: no hoof or horn breaks the armoured crocodile — drive-off is the only defence (point 130)
    },
  },
  family: {
    // Calibratable: ordinary walk (3) × 2 = 6 — clearly faster than roaming,
    // yet the shield still meets the hunter (6 > 5.6) and the too-late death
    // stays reachable at its staged distances (point 127's balance guard).
    rescueBurst: 2,
    // Calibratable (point 169): ~a quarter of each herd group is calves, so a
    // group of 8 raises 2 and a group of 4 raises 1 (floor(N/2) caps it so every
    // calf keeps its own distinct parent). Was effectively one calf per group.
    calfFraction: 0.25,
    // Calibratable (point 245: ×1.5 again, from the point-238 5.4 = 3×1.8): the
    // still-wider roam makes the sacrifice/shield/flight dramas read as clearly
    // separate bodies. The rescue burst still closes this gap well inside the
    // caught window — worst gap = gambolRange(18) + the too-late 3.2 ≈ 21.2 <
    // burst-cover 6 units/s × 5 s = 30 (re-asserted in wildlifeBehavior.test.ts).
    followRadius: 8.1,
    // Calibratable (scaled with the leash: point-238 12 = 3×4, ×1.5 = 18): the
    // scamper orbit's outer edge. The leash damping has no cancellation point at
    // any range, so widening it cannot reintroduce the play/follow jitter.
    gambolRange: 18,
    // Calibratable: one hop-bout runs 8 s (was 16 s × 0.25 = 4 s), so the
    // young visibly hop around before settling; the 12 s idle gap is unchanged.
    gambolBoutSeconds: 8,
    // Calibratable (point 245): juveniles are the preferred prey — raised from
    // the earlier 0.6 so the family drama fires more often near the player.
    juvenilePreyBias: 0.85,
    // Calibratable (point 245): a drinking calf is 6× the lunge weight of an
    // adult drinker, so the crocodile ambush overwhelmingly picks the juvenile.
    juvenileDrinkCrocBias: 6,
    // Calibratable (point 362): a calf swimming mid-channel is the crocodile's
    // strongest case — above the drinking-juvenile 6, so it wins every bank pick.
    midChannelCalfCrocWeight: 10,
    // Calibratable (point 262): a bereaved juvenile is taken in by an adult of
    // its kind within this reach. Sized above the calf leash (followRadius 8.1)
    // so a nearby herd-mate — not only the dead parent's immediate neighbour —
    // can adopt, yet local enough that the young joins a genuinely close adult.
    adoptionRadius: 20,
    // Calibratable (point 311): the freed calf's escape leg. Sized so the flight
    // actually carries it clear of the kill — the prey flee runs at up to
    // FLEE_SPEED 5 units/s and eases off with distance, so ~12 s covers the
    // 14-unit flee radius with room to spare — and well above the ~5 s struggle
    // window, so the escape is never cut short by the drama it follows.
    escapeSeconds: 12,
    // Calibratable (point 341): the bond's deadline. Sized well above one whole
    // play cycle — a bout runs 8 s and the idle gap 12 s (20 s), and the follow
    // leg back from the gambol edge (18 units at 4.5 units/s against a walking
    // parent) adds a few more — so a healthy pair, which drops inside the leash
    // once per cycle, never approaches it, while a calf that genuinely cannot
    // reach its parent is re-homed inside a minute of play.
    reunionSeconds: 45,
    // Calibratable (point 369): the orphan's subdued window. Sized above one
    // whole play cycle (an 8 s bout plus the 12 s idle gap) so the calf visibly
    // SKIPS a gambol it would otherwise have played — the picture the point
    // exists for — and in the register of the other §19.8 vigils (the elephants
    // hold 30 s at the bones). It outlives the body itself (a carcass dissolves
    // in ~9 s), so the later part of the watch is held at the spot it fell.
    mourningSeconds: 30,
    // Calibratable (point 1213): above the 60 s vigil plus the kill flock's
    // landing and the remnant's ~10 s dissolve, so the parent has left the kill
    // site or the remains are gone before it may take in another young.
    bereavedSeconds: 90,
  },
  // Elderly animals (design.md §19.18). All calibratable estimates: the
  // research (docs/fauna-behaviour-1890.md §10.6/§10.9) gives no field figure
  // for the fraction's exact size or the length of a natural decline.
  elderly: {
    fraction: 0.08, // about one free adult in twelve — a few elders in view, never a quarter of a herd
    speedFactor: 0.7, // visibly slower (research §3.2), still a walk, not a crawl
    deathRatePerMinute: 0.03, // with ~10 elders in the streamed ring: a natural death every few minutes somewhere
    dyingSeconds: 40, // long enough to read the slowdown, the fall and the gathering flock
    downFraction: 0.6, // 24 s failing on its feet, 16 s down — the flock flies in and gathers over it
    dyingSpeedFloor: 0.3, // the elephant still drifts at 30 % of its elder pace toward its water
    dyingGraceFactor: 3, // an elephant that never reaches water goes down at 3x the failing window
    graveyardReach: 60, // inside this the graveyard, where water-side deaths accumulate, is the goal
    solitaryDistance: 10, // apart from the group, inside the chunk spawn margin (SPAWN_MARGIN 18)
  },
  // Intraspecies combat (point 264). All calibratable; the per-species rates
  // and lethalities they scale come from docs/intraspecies-combat-1890.md.
  fight: {
    // Rare by design, like the other §19 dramas: with the 8 s cadence below an
    // eligible ritual-sparring bull picks a quarrel roughly every few minutes,
    // a zebra stallion less often — an occasional event on the plain, never
    // the herd's normal state.
    dispositionRate: 0.012,
    dispositionInterval: 8,
    seekRadius: 26, // within a herd's own spread — a fight is with a herd-mate, not a stranger across the plain
    contactRadius: 2.2, // the two bodies meet: just over the §19.5 separation radius, so the clash is contact, not overlap
    driveOffDistance: 24, // the quarry is "far enough" — off the aggressor's patch, still on screen
    approachSeconds: 25, // hard deadline (I4): a converge that cannot meet breaks off here
    clashSeconds: 5, // the visible clash — long enough to read as a fight, short enough not to freeze two animals
    clashIntensity: 1, // calibratable: full strength of the clash pose — at the default zoom 0.5 the wedge, the wheel and the rear are what make the bout READ as a fight
    approachBurst: 1.5, // over PREY_WALK_SPEED (3): a charge at 4.5, still under the hunt's 4.6 so a real predator outruns a fighter
    quarryFleeFactor: 0.75, // with the 24-unit drive-off: a chase begun inside ~7.5 units is caught, a wider one ends in the drive-off
    lethalityScale: 1, // ships the researched per-species rates unchanged
    cooldownSeconds: 45, // a settled pair does not re-engage at once
  },
  // Bird flight escape + aerial predators (design.md §19.19). All calibratable
  // estimates; research PART B5 gives no field figure for any of them.
  birdFlight: {
    takeoffTrigger: 9, // a lion/elephant a few body lengths off flushes the flock
    burstTakeoffSeconds: 0.15, // small birds launch in a blink (research B1)
    runningTakeoffSeconds: 1.4, // the flamingo's running start — long enough to read, short enough to mostly escape
    takeoffRunSpeed: 3.5, // a wading run, under the hunt's 4.6 so a close predator still closes in
    flightSpeed: 7, // over every ground predator's pace — airborne is escape
    settleSeconds: 4, // circles off before it comes down again
    groundCatchReach: 1.2, // a body length: the predator must be ON the grounded bird
    crouchTrigger: 8, // the chick freezes before the threat is on it
    aerialHuntRatePerMinute: 0.5, // with prey in view, a raptor stoops every couple of minutes — an occasional event
    rareRaptorWeight: 0.2, // Taita/Eleonora's: rare and localised (research B2.1)
    stoopHighY: 22, // enters well above the frame's birds — reads as "from the sky"
    stoopLowY: 6, // the escaping birds fly at ~1-3 units; anything at or under 6 is in the stoop's band
    diveSpeed: 30, // the plunge is the fastest thing on screen (4x the fleeing bird)
    diveCatchChance: 0.5, // half the stoops connect; the rest out-climb or dive to cover (research B3)
    chaseSpeed: 11, // a dash that outflies the 7-unit escape
    chaseCatchChance: 0.4, // tail-chases fail more often than they succeed
    huntDeadline: 18, // a chase that cannot close breaks off (I4)
  },
  crocodile: {
    strikeRadius: 5, // calibratable: bank visitors inside this of a hidden crocodile trigger the lunge
    ambushBankBand: 4, // calibratable (point 275): a prey at the waterline within this of a hidden croc is a legal target even without drinking — kept < strikeRadius so the ambush stays occasional
    mouthOffsetLocal: 1.15, // calibratable (point 268): local forward reach to the jaws (snout tip ~1.5), so the seized victim lies IN the mouth, gripped
    lungeSpeed: 12, // calibratable: the burst speed of the lunge — fast and short, never a teleport
    dragSpeed: 5, // calibratable (point 383): how fast the catch is hauled back into the water — a visible drag, not a snap
    dragSeconds: 6, // calibratable (point 383): hard deadline on that haul (I4) — far above the ~1 s a bank kill needs
    gripSeconds: 8, // calibratable: hard release cap on the grip (> the ~5 s caught window) so a vanished victim never pins the crocodile (point 186)
    sinkDepth: 1.6, // calibratable (point 319): a water death sinks this far under the sheet over its dissolve window — past a lying body's height, so it is gone before removal
    driveOffRestSeconds: 20, // calibratable: a repelled crocodile keeps to its water this long — long enough for the freed victim to leave the bank, so a rescue is not undone the next frame
    estuaryReachDeg: 0.25, // calibratable (point 1670): ~28 km of brackish estuary off a sea mouth counts as crocodile water; beyond it is open ocean
  },
  waterCross: {
    maxUnits: 6, // calibratable: swimmable channel width (point 192) — the widened rivers span ~2-4 units
    chance: 0.08, // calibratable: chance per herd and 75 s drink window that a herd at its bank crosses (point 1527) — rare, as a crossed herd stops drinking
    resolveSeconds: 25, // calibratable: crossing hard deadline (I4) — a normal swim needs ~3-6 s
    fleeBankClearance: 1.5, // calibratable: swim-out bank clearance as a multiple of the threat ring — 1.5 = the shy flight's exit ring
    arriveUnits: 0.1, // calibratable: swim arrival radius — above one frame's swim step (~0.04 at 60 fps), far below a body length
  },
  hunt: {
    leaveOvertimeSeconds: 45, // calibratable: walk-off overtime before an off-frame retire (point 188) — generous vs the ~20 s a clear walk-off needs
    remnantScale: 0.45, // calibratable: remnant/final-carcass size vs the whole prey (point 453) — 0.35 read as nothing at travel zoom
    remnantYoungFactor: 0.6, // calibratable: calf body vs adult body, so a calf's remnant matches its shrunk carcass (point 453)
  },
  spring: {
    radius: 0.85, // calibratable: reads at zoom 0.5 without dominating the ~1-unit river head
    domeHeight: 0.16, // calibratable: a low upwelling, clearly 3D from the oblique camera
    bubbleAmplitude: 0.045, // calibratable: visible boil, never tearing the dome
    glow: 0.55, // calibratable: bright welling centre, faint ripple crests
  },
  river: {
    widthFactor: 1.6, // wider-than-scale rivers for canoe playability (point 136)
    mouthSlackDeg: 0.6, // calibratable: ~65 km of slack water at a sea mouth (point 316)
    junction: {
      // Calibratable: preserve the strip of land between the inlet and outlet.
      lakeAlbertNorthernJunction: { lat: 2.34, lon: 31.37 },
      narrowRadiusDeg: 0.24,
      widthBlendDeg: 0.36,
      narrowWidthFactor: 0.5,
      lakeContactWidthFactor: 0.5,
      // Calibratable: carry opaque river water to the shoreline before fading the tip.
      lakeContactFadeStart: 0.8,
      // Calibratable: taper sooner to the east to keep the drop at Murchison Falls.
      levelRadiusDeg: 0.26,
      levelBlendDeg: 0.30,
      levelLatitudeScale: 0.68,
      levelLongitudeScale: 1.82,
      bedBlendStartWidths: 0.9,
      bedBlendEndWidths: 1.35,
      // Calibratable: keep the cascade and its plunge pool within the narrow reach.
      murchisonCascadeFootprint: 0.55,
    },
  },
  sun: {
    hour: 16, // 16:00 local solar time, 7°-37° over the map and year; calibratable, debug-editable
    shadowMinElevationDeg: 0, // no extra floor until the grazing end is judged ugly; calibratable, debug-editable
  },
  horizonMaps: {
    reliefScale: 15, // ≈ the rendered relief's exaggeration (1.35 units/km ÷ 10 units/111.32 km); calibratable, debug-editable
    shadowStrength: 0.45, // educated guess: low afternoon sun, strong sky light; calibratable, debug-editable
    shadowSoftnessDeg: 1.5, // ~one texel's worth of soft edge at the low sun; calibratable, debug-editable
    shadowSoftnessPerRelief: 0.2, // educated guess: 1.5° + 0.2·15 = 4.5° half-width; calibratable, debug-editable
    closeFadeStartPx: 24, // educated guess: about one texel's size at the default zoom; calibratable, debug-editable
    closeFadeEndPx: 64, // educated guess: gone well before the closest zoom (~80 px per texel); calibratable, debug-editable
    skyOcclusionStrength: 0.7, // calibratable, debug-editable
  },
  backdropSeam: {
    blendWidth: 24, // educated guess: a gradient over ~24 m reads as terrain, not as an edge; calibratable
  },
  backdropRock: {
    fadeStartCyclesPerPx: 0.2, // educated guess: an octave still reads at five pixels per cycle; calibratable, debug-editable
    fadeEndCyclesPerPx: 0.45, // just under Nyquist, where an octave starts to alias; calibratable, debug-editable
  },
  exposure: {
    base: 1.05, // today's fixed toneMappingExposure (src/App.tsx); calibratable, debug-editable
    min: 0.62, // facing the sun; calibratable, debug-editable
    max: 1.45, // deep lane shade; calibratable, debug-editable
    keyLuminance: 0.55, // educated guess for an average sunlit settlement frame; calibratable, debug-editable
    compensation: 0.6, // partial: the sun still reads brighter than shade; calibratable, debug-editable
    sampleCeiling: 12, // per-texel cap before averaging; calibratable, debug-editable
    toBrightSeconds: 0.35, // the eye adapts to bright light fast; calibratable, debug-editable
    toDarkSeconds: 2.8, // and opens up to the shade slowly; calibratable, debug-editable
    maxStepSeconds: 0.1, // a hitch advances at most this far; calibratable
  },
  sunGlare: {
    starIntensity: 0.7, // calibratable, debug-editable
    starLength: 0.1, // calibratable, debug-editable; 0.22 streaked the rays across the foreground
    ghostIntensity: 0.6, // calibratable, debug-editable
  },
  climateHaze: {
    noiseTextureSize: 384, // ~40 ms one-time bake, 8 texels per finest-octave cycle; calibratable
    noiseTilePeriod: 12, // ~92-unit world tile, about the 95-unit layer quad; calibratable
    crossDriftX: -0.026, // calibratable: with the main sample's +0.03 this morphs about as
    crossDriftY: 0.021, //   fast as the former z sweep (0.05 cells/s); calibratable
  },
  season: {
    weatherStrength: 1, // full seasonal atmosphere; calibratable, debug-editable
    nileFloodRise: 0.55, // the unregulated 1890 flood is dramatic; calibratable
    wetGroundStrength: 1, // rain fully darkens/glosses the ground (point 225); calibratable, debug-editable
    // Rain starts at wetness 0.45 (grayMix 0.34): the dome must read heavy by then. Calibratable.
    overcastFullAt: 0.4,
  },
  rain: {
    // Educated guesses, all calibratable; the mask is baked when the place is
    // built, so an edit lands on the next visit.
    shelterStrength: 0.6, // full cover keeps 40 % of the open ground's wetness — less wet, not dry
    crownCover: 0.75, // a crown intercepts less than thatch
    edgeSoftM: 0.45, // soft edge: a hard dry disc reads worse than uniform wetness
    dripBoost: 0.35, // the runoff band reads a third wetter than the open yard
    dripOffsetM: 0.3,
    dripHalfWidthM: 0.35,
    // Rain touching the world (design.md §19.13): educated guesses, all
    // calibratable; read when the place's materials are built (next visit).
    fabricDarken: 0.22, // "slightly" darker — less than the ground's 0.4
    fabricGloss: 0.5, // thatch 0.95 → ~0.48 soaked: the fire catches it
    impactLife: 0.3,
    // A faint, dark crown, never a bright disc (owner picture check).
    impactRadiusM: 0.08,
    impactOpacity: 0.3,
    dropSkyVisibility: 0.6, // fainter against the bright sky, but still a veil
    dropSunGlint: 1.4,
    dropVariation: 0.45,
    // A near streak read as a post (owner picture check). 0.35 m ≈ the blur of a
    // 22 m/s drop over 1/60 s. At fov 50 / 900 px a streak spans 60 px at
    // d = 0.35 / (2·tan 25° · 60/900) ≈ 5.6 m: nearer it is shortened to 60 px
    // and fades out between dropNearFadeM and that distance (rainTouch.ts).
    dropLengthM: 0.35,
    dropMaxFrameFraction: 60 / 900,
    dropNearFadeM: 1.5,
    dropWidthCapM: 6, // 2 cm wide: ≤ ~3 px at 900 px
    dropOpacity: 0.45,
    dropDensityMinFraction: 0.25,
    impactMaxFrameFraction: 10 / 900, // a 10 px crown at most on a 900 px frame
    streakMinDepthM: 0.15,
    impactNearFadeM: 1,
    impactNearFullM: 3,
    impactGroundColor: [0.09, 0.07, 0.05], // linear: a dark wet-earth tint
  },
  // Rain with depth and weather (design.md §19.13). CALIBRATABLE — educated
  // guesses, read when the rain materials are built (next visit) and per frame.
  rainDepth: {
    // Near / mid / far: the near layer is a tight column of fast drops, the far
    // one a wide curtain of smaller, slower, fainter drops beyond the near ones.
    layerRadiusM: [10, 20, 36],
    layerInnerFadeM: [0, 5, 12],
    layerFallSpeed: [24, 19, 15],
    layerOpacity: [1, 0.75, 0.5],
    exposureS: 0.35 / 22, // a standing eye sees the earlier 0.35 m streak at 22 m/s
    streakMinM: 0.12,
    streakMaxM: 0.6,
    maxCameraSpeed: 8, // above a run; a place change or teleport is clamped to it
    cameraVelocityTauS: 0.12,
    headSoft: 0.15,
    tailSoft: 0.6,
  },
  rainLight: {
    strength: 1,
    sunDamp: 0.5, // with the wetness dim (×0.6) a downpour's sun sits near 30 %
    hemiDamp: 0.3,
    fogRangeCut: 0.45, // the 42–320 m fog closes to ~23–176 m
    hazeMix: 0.3,
  },
  fire: {
    // The cooking fire keeps burning through the rains under its thatch cook-shelter
    // (design.md §19.10, docs/peoples-1890.md §10, point 256): the sheltered flame
    // only dips a touch (steamier), the unsheltered flame is drowned toward embers.
    shelteredRainDamp: 0.25, // calibratable, debug-editable
    openRainDamp: 0.7, // calibratable, debug-editable
    // Point 348: where the people keep the hearth indoors (docs/peoples-1890.md
    // §9.2/§9.6), rain past this amount puts the yard fire out; the faintest
    // drizzle does not. Set below the Zulu village's own wet-season peak (~0.30)
    // and the Maasai's (~0.18), so the screenshot case answers without a forced
    // season. Educated guess, calibratable, debug-editable.
    indoorRainThreshold: 0.15,
    // 1.11 m drawn hearth + 0.19 m = the 1.3 m keep-out the fire always had, so
    // no layout moves; calibratable, debug-editable (applies on the next visit).
    hearthClearance: 0.19,
  },
  fireSmoke: {
    // Educated guesses (§14), all calibratable: a slow, thin column that reads
    // from across the village without hiding it. Drift and opacity are
    // debug-editable; rain thins and shortens it by the fire's own rain factor.
    height: 6,
    driftPerM: 0.35, // calibratable, debug-editable
    driftDirDeg: 60,
    startSize: 0.5,
    endSize: 2.6,
    opacity: 0.32, // calibratable, debug-editable
    thinning: 1.3,
    life: 9,
  },
  walkerDust: {
    // Educated guesses (§14), all calibratable: a small, short-lived puff per
    // stride or so. Dry below a fifth of the wet-ground scale; the debug menu
    // edits the threshold and the opacity.
    dryBelow: 0.15, // calibratable, debug-editable
    life: 0.9,
    size: 0.35,
    growth: 1.6,
    lift: 0.3,
    opacity: 0.35, // calibratable, debug-editable
    spacing: 0.9,
  },
  grassFire: {
    // Educated guesses (§14), all calibratable. The speed and burn-out extent
    // keep the values the fire shipped with (1.4 u/s over 45 u, ~32 s); the
    // line fans from 5 to 11 u half-width and its centre leads the flanks by a
    // third of that, so the bow reads at bird's-eye zoom without a kink.
    drawn: true, // debug-editable
    frontSpeed: 1.4, // debug-editable
    maxFront: 45,
    startHalfWidth: 5,
    maxHalfWidth: 11, // debug-editable
    spreadRate: 0.15,
    headLead: 0.33,
    maxLead: 3.5,
    flameHeight: 1.7,
    emberDepth: 1.6,
    scarEdgeSoft: 1.4,
    scarJag: 1.6,
    scarDarkness: 0.88, // debug-editable
    smoulderSeconds: 90, // the scar lingers, then fades (the old band's 90 s)
    smokeLife: 4.5,
    smokeRise: 2.2,
  },
  labelOverlay: {
    // Educated guess: a herd in the near view holds a dozen-odd animals, and
    // two dozen labels still read as annotation rather than as a page of text.
    maxLabels: 24, // calibratable, debug-editable
  },
  startup: {
    // Measured post-fix on the headless verify lanes (point 337): the worst
    // standstill is the renderer's own device/adapter init at ~1.0 s (WebGPU)
    // and ~2.1 s (WebGL 2), not a shader compile any more. 4 s leaves room for
    // a loaded machine while still catching the defect this guards, which was
    // 21 s of blocked thread and 20 s without a painted frame.
    pictureFreezeBudgetMs: 4000, // calibratable, debug-editable
  },
  panoramaCapture: {
    // Longest frame gap from the leave capture through the enter (point 548).
    // Measured 18.12.2026 on the container host, section runs: WebGPU 5017 and
    // 5050 ms (the cold capture; 4900 after), WebGL 2 5083 and 5483 ms (the
    // settlement mount; capture ~3 s). 6.5 s keeps ~19 % headroom over the worst
    // reading on that host and still catches a growth.
    enterStallBudgetMs: 6500, // calibratable, debug-editable
  },
  shadowCasterRange: {
    // groundReach of the zoom-1 follow camera (42 up, 24 back, fov 50): ~35
    // north of the aim and ~120 to the side at a 32:9 screen — 130 covers it.
    viewReach: 130, // calibratable
    // The tallest settlement marker glyph stands ~3 units; 5 leaves margin.
    casterHeight: 5, // calibratable
    // 5 units at a 3.5° sun: below that the sun has set into the dusk dim.
    maxShadowReach: 80, // calibratable
    hysteresis: 10, // calibratable
  },
  shadowCascadeSkip: {
    enabled: true,
    // The plane is sea level (the lowest travel ground) minus this: at the
    // default zoom the deepest visible ground then lies 36.1 units deep against
    // cascade 1's first sampled depth of 39.9 (fade margin included).
    groundDrop: 2, // calibratable
    safety: 0.05, // calibratable
  },
  travelFrame: {
    // The point-1523 report: ~0.5 s stalls on a strong PC; 100 ms is the brief's
    // reporting line, far above an ordinary frame on any supported machine.
    longFrameMs: 100, // calibratable
    ownerShare: 0.25, // calibratable
    // Measured 0.4-1.4 ms per 128x64 re-bake (dev browser); 4 ms leaves headroom
    // for a loaded CI machine while still catching a return to per-step work.
    envRebakeBudgetMs: 4, // calibratable
  },
  touch: {
    stickRadius: 60, // px from the stick centre to full deflection
    stickDeadZone: 8, // px resting slack
    lookDragFactor: 1, // 1 = drag px maps 1:1 to mouse px through mouseSensitivity
    pinchFactor: 1, // 1 = raw finger-spread ratio drives the zoom
  },
  economy: {
    treasureBase: { gold: 60, silver: 35, emerald: 70, copper: 20, ivory: 45, statue: 150 },
    reveredFactor: 2.2,
    sellSpread: 0.85,
    buySpread: 1.25,
    bidVariance: 0.15,
    ferryMinCost: 15,
    ferryCostPerDeg: 1.2,
    ferryMinDays: 2,
    ferryDaysPerDeg: 0.35,
    bountyVillage: 15,
    bountyLandmark: 25,
    discoverRadiusDeg: 0.5,
    graveyardIvory: 24,
    graveyardIvoryPerDig: { min: 1, max: 9 }, // uniform 1..9 → average 5
    equipmentSellFactor: 0.5,
  },
  village: {
    giftPrices: { food: 1, medicine: 1, machete: 2, shovel: 2, rope: 1, canteen: 1 },
    sellGifts: 1,
  },
  villageLife: {
    // The children's game of tag (design.md §19.10, work-order 480/351).
    // Calibratable starting values (educated guess, CLAUDE.md §2), tuned so a
    // pursuit is decided by a runner running out of steam within a quarter of
    // the backstop cap, never by the cap itself.
    tag: {
      childCount: 5,
      sprintSpeed: 3.4, // a child at a flat run, a little under an adult's sprint
      // Strictly above 1: a FRESH runner must be faster than a fresh chaser (so
      // a catch is never immediate) while a SPENT one sits at the shared floor
      // (so a catch stays reachable) — and the drain follows the pace run, which
      // is why the hunted child is the one that tires first.
      runnerBoost: 1.12,
      trotFactor: 0.5,
      recoverFactor: 0.38,
      floorFactor: 0.34, // winded, never frozen — a still child mid-game reads as a bug
      drainPerSecond: 0.14,
      recoverPerSecond: 0.06,
      breakOff: 0.4, // deliberately above the reserve at which EITHER role's curve meets the trot
      resume: 0.85,
      pressureDistance: 11,
      chaseReach: 14,
      commitDistance: 2,
      // Work-order 1176: the catch is a reaching hand ON the quarry, so the ring
      // is the reach of a child's leaning arm (0.24 m arm, 0.5 rad lean) plus the
      // quarry's trunk and one hand — measured through the drawn chain, the hand
      // touches up to 0.45 m and stands 7 cm off at 0.5. It was 0.8, a touch the
      // arm could never make. Calibratable.
      catchDistance: 0.45,
      targetSwitchMargin: 1.5,
      immunitySeconds: 1.4,
      resolveCapSeconds: 45, // BACKSTOP per chaser tenure, not the mechanism
      idleSeconds: 8,
      trendTau: 0.6,
      trendEnter: 0.02, // a steady chase trends at zero — the burst must still open
      trendLeave: 0.12,
      variation: 0.2,
      unstuckSeconds: 1.5,
      // How long a child keeps to ONE way round what is in front of it (point
      // 648). The commitment normally ends by itself, the moment the child is
      // travelling where it wanted again; this is only the backstop on a side
      // that turned out to be the long way round. At the trot that is some four
      // metres of edge — a hut is round in two — and short enough that a child
      // never circles a whole compound before it thinks again.
      edgeSeconds: 3,
      // The long-run alarm's window (point 589). The longest LEGITIMATE gap
      // between two round events is a tenure that runs to the backstop plus the
      // idle break after it (45 + 8 s); this sits well clear of it, so only a
      // game that has genuinely stopped producing trips it.
      silenceSeconds: 90,
      leanAtSprint: 0.28,
      // ~3.6 rad/s: a body turns a half circle in about a second — quick enough
      // for a chase to read as agile, slow enough that no figure snaps about-face.
      turnRate: 3.6,
      // Calibratable estimate: a running child turns on the spot until its body
      // is within a quarter turn of its way, so it never sprints off sideways or
      // backwards. 45° made children near a waypoint stop for single frames
      // over and over, which slowed the bank round's gather to its backstop.
      setOffTurn: Math.PI / 2,
      // Work-order 1176, calibratable estimates. The caught child's beat of
      // frustration; the tag-back window (1.4 s) covers it plus a first step.
      caughtPauseSeconds: 0.7,
      // Work-order 1239, calibratable estimates. A caught child stands in a
      // frustrated slump instead of squatting: the trunk leans forward (0.48 rad
      // = 28°; 0.40 did not separate from the sprint's 0.28 at 12 m in the
      // bank-run picture) and both arms hang plumb, closer to
      // the body than at rest (0.46). The roll was specified at 0.20, but below
      // about 0.34 the upper arm sinks into the trunk cone at this lean
      // (src/render/figures.test.ts pins the clearance).
      // These two are the PRIMITIVE figure's (low preset, unchanged by user
      // decision 04.10.2026); the specified 0.20 roll is infeasible there, so
      // 0.34 stands. The glTF body's slump is `caughtSlump` below, whose arms
      // hang by the clip (VILLAGER_POSE.caughtSlump, natural-villager-motion
      // step 16).
      caughtSlumpLean: 0.48,
      caughtSlumpArmRoll: 0.34,
      // The chaser looks at its quarry within a modest trunk turn.
      gazeTurnMax: 0.6,
      // One wordless child cry on the catch: a short "ha!", varied a little per
      // cry, heard as far as the talk register carries (10 m).
      crySeconds: 0.22,
      cryPitchSpread: 0.08,
      cryReach: 10,
      cryGain: 0.8,
      // A ground 20 m across: room for a chase to breathe, small enough that the
      // group stays one group a player can stand among and hear (point 481).
      playRadius: 10,
    },
    // The children's game at the bank (work-order 687). Calibratable starting
    // values (educated guess, CLAUDE.md §2), all debug-editable, chosen so a
    // visiting player sees a WHOLE cycle rather than a fragment of one: the
    // roaming phase is of the order of a minute so the RIVER call that opens the
    // cycle is never missed, and every phase that ends on a CONDITION carries a
    // backstop generous enough that it is the condition — not the clock — that
    // normally ends it.
    bankGame: {
      // The pre-1176 ring, kept for the bank round: its catch has no reaching
      // hand and its landed pictures must not change. Calibratable.
      catchDistance: 0.8,
      // A player at the river must not wait out a whole roam for the first word
      // (work-order 1250). A switch, like `loom.placed`.
      visitOpensAtBank: true,
      roamSeconds: 55,
      roamSpread: 0.25,
      // Calibratable backstops: allow a full-stretch walk plus a hut detour.
      // The group normally opens on arrival; these only release a blocked child.
      // Gather previously needed 34.5 s in Mandinka even at a run.
      gatherSeconds: 60,
      runSeconds: 20,
      crossingWaitSeconds: 30,
      // One complete atom lasts 1.2 s. The extra beat lets the player connect
      // the catcher's held indication to ROCK before either side charges.
      tapPauseSeconds: 1.5,
      // Calibratable: a short walk back into the catcher line, clear of the touch spot.
      tapReturnSeconds: 6,
      // Calibratable: 400 s village replays at 0.6 m give regroup ranges of
      // 7.47-12.90 s (Bambara@42), 7.87-8.40 s (Bambara@2972259115), and
      // 7.93-18.62 s (Mandinka@99), with no backstop. At 0.2 m, Bambara@42
      // stalls for 62.05 s: crowd/collider jostle can keep the last 20 cm out
      // of reach. 0.6 m still fits well inside the 1.32 m charge-frame bar
      // (reachDistance * 0.6). Stone queues have their own timeout below.
      catcherStationDistance: 0.6,
      // Calibratable: one ROCK atom plus a beat with the hand resting on the flank.
      arrivalHoldSeconds: 1.5,
      // Calibratable: 14 s bounds occupied stone queues in 400 s village replays
      // at shipped and 8 s roaming, well before the group's walk backstop.
      arrivalApproachSeconds: 14,
      // Calibratable: catchers walk the full stretch after the sides swap.
      regroupSeconds: 60,
      partSeconds: 8,
      endPauseSeconds: 3,
      // Calibratable: one cycle may be too short to watch and the next comes minutes
      // later, so a session plays this many cycles in a row (user 30.09.2026).
      seriesCycles: 1,
      // Arrival/safe radius from the centre, outside the collider and footprint.
      // The runner walks on from here before its hand can name the stone.
      reachDistance: 2.2,
      standOff: 2.6,
      stationSpacing: 1,
      // The swerve that makes a run a game rather than a sweep: it begins while
      // the catcher is still twelve metres away and reaches 4.5 m at the closest.
      // The bend is therefore readable before the catch, while its aim remains
      // inside the twenty-metre stretch rather than turning into an escape.
      laneSpacing: 1.2,
      dodgeDistance: 12,
      dodgeReach: 4.5,
      // A quarter turn a second at the most: a wander that reads as wandering
      // rather than as a figure being blown about.
      roamTurn: 1.4,
      // Calibratable estimate: about two body lengths, so the bend — turned at
      // `turnRate` — is done before the two bodies meet.
      roamGap: 1.6,
      // A reachable stone keeps resetting this watch as the climber gets
      // closer. Thirty seconds without gaining any ground toward it means a
      // hut, pocket or other collider has made the approach impossible.
      roamGoalSeconds: 30,
      // THE CLIMB IS THE PICTURE, so it is paced to be SEEN (work-order 1080).
      // What shipped before was a 0.32 m hop held for 0.35 s while the child
      // stood 2.2 m clear of the stone: measured over five seeds and ten minutes
      // of village time each, the pose was up for 1.83-2.20 s of 600 s, and the
      // user reported the climb as missing from the game.
      //
      // Estimates, calibratable (CLAUDE.md §2 / design.md §14). The approach
      // ends a hand's breadth outside the stone's collider — which already
      // stands 0.35 m proud of the drawn mesh, so the child is close enough that
      // the step up is a step and not a vault — it rises in a little under a
      // second, stands long enough for a player who looks over at the word to
      // find the child and the stone under it, and comes down a touch faster
      // than it went up. At a middling boulder that makes the rise ~1.2 m
      // across and ~0.42 m up in 0.9 s: a walking pace while climbing.
      // Together ~4.5 s per naming at the then 2.8 s hold, five or six namings
      // in ten minutes: still a
      // small part of a roaming phase, so the group keeps wandering and the
      // child-motion floor (25 m per played minute against a measured 102 m) is
      // untouched.
      //
      // AND THE STAND IS LONG ENOUGH TO BE FOUND (work-order 1082). 2.8 s was
      // still the length of a glance: the user reported the climb missing a
      // SECOND time, at shipped values, and the picture that had signed 1080 off
      // was taken with this number forced to 25 s. Seven seconds is the estimate
      // that lets a player who looks over when the word falls turn, find the
      // group and see what the child is standing on before it steps down; the
      // word over its head is derived from this number rather than written down
      // again (`speakBankUtterance`), so the two cannot drift apart. Together
      // ~8.6 s per naming against a cycle of minutes: still a small part of a
      // roaming phase.
      climbApproach: 0.15,
      climbRiseSeconds: 0.9,
      climbHoldSeconds: 7,
      climbSinkSeconds: 0.7,
      // A stone whose top is lower than this is a pebble: a child steps OVER it
      // rather than onto it, and the climb would read as a stumble. HISTORY
      // (before work-order 1082, when the value was 0.20 m): it was then a
      // search FLOOR, measured, because the first cut of it was both floor and
      // preference. At 0.30 m the bar refused the nearest stone in two of four shipped
      // village/seed layouts and sent the climber to one 5 m further off (in
      // bambara-village at seed 2972259115, 6.7 m → 12.0 m); the approach then
      // failed, the guard spent its overtime with the boulder unnamed, and the
      // group's whole trajectory moved enough to push a child's station-walk
      // over the shuffle gate (0.274 % against 0.25 %). The scatter's tops run
      // 0.16-0.53 m, and 0.25 m is a child's step; only the smallest instances
      // are genuinely too low to stand on. At 0.20 m the nearest stone won in
      // every shipped layout, which was what the round wanted: the stone the
      // children were next to anyway.
      //
      // THE COMPETITION IS OVER (work-order 1082), so the floor could be raised
      // where the note above could not raise it: the layout now DERIVES the
      // climbing stone instead of searching for one, and this number governs
      // only the fallback for a fabric that left no room. RE-MEASURED over the
      // 110 shipped village/seed layouts the 0.20 m note was measured on (22
      // villages x 5 seeds): every one of them carries a derived stone, top
      // 0.53 m, 96 of them standing 1.2 m outside the rim of the children's
      // quarter and the rest out to 6.0 m. What the pre-1082 search picked in those same
      // layouts was a stone of 0.20-0.52 m, 5.2-21.7 m from the quarter centre,
      // and 31 of the 110 were below 0.30 m — a pebble. 0.50 m is just under the
      // 0.5296 m a scale-1.0 instance guarantees, so the fallback can no longer
      // take a pebble while a real stone stands in the scatter; below that it
      // takes the tallest the settlement has, exactly as before.
      climbableRockTop: 0.5,
      // AND THE PHASE ITSELF IS BOUNDED, because the watch above is not enough:
      // it resets on ANY gain, so a child creeping toward a stone it can never
      // quite reach neither arrives nor fails, and the roaming phase then has no
      // end at all. Measured under load, the round sat in `roam` for 150 s of
      // its own clock without ever opening a run — a player at the bank watching
      // the children wander and never play.
      //
      // 45 s is the KNEE of the measured curve, not a round number: replayed
      // over nine village/seed layouts at the verification's own shortened roam
      // (122 roaming phases, 113 namings), a 45 s bound keeps 92 % of the
      // namings — and 60 s or 90 s keep 92-93 %, because every remaining one
      // needs 89-206 s. So the overtime past 45 s buys almost no teaching and
      // costs the deliverable: the game itself. What a cut-off cycle loses is
      // the off-game ROCK once; the RIVER call, the runs and the arrivals all
      // still happen.
      roamGuardSeconds: 45,
      // A child's walk, well under the chase's trot — the walks between runs
      // must read as walking, not as more running.
      walkPace: 1.4,
      // ONE EXTRA RADIUS over what a villager's body already claims (spec item
      // 7): the children are shy of the stranger, so they visibly swerve round
      // the traveller rather than brushing past him.
      strangerBerth: 0.3,
      // One atom is four syllables at `communication.syllableSeconds` — 0.3 s —
      // so an atom runs 1.2 s; this leaves a clear breath between two moments
      // that fall together.
      utteranceGapSeconds: 2,
      // The long-run alarm's window (point 589), first set for the situation
      // catalogue the five-word rebuild deleted and now read off the bank
      // round's OWN phases: the longest LEGITIMATE quiet spell runs from the
      // last arrival to the next cycle's RIVER call — endPauseSeconds (3), the
      // walk home (8), plus a
      // roaming phase at its widest spread (55 x 1.25 = 68.75) plus the off-game
      // ROCK guard's whole overtime (45), which is ~125 s, and in that stretch a
      // cycle whose boulder proves unreachable says nothing at all. Roughly
      // half again over that, so only a round that has genuinely stopped speaking trips it.
      roundSilenceSeconds: 180,
      // THE STRETCH MOVED UPSTREAM (work-order 1245, user 30.09.2026),
      // calibratable: with the symmetric ±45 m bank the stretch's upstream reach
      // matches the dugout's downstream one, and its span (21 m) stays inside
      // the upstream plateau with `BANK_STRETCH_PLATEAU_MARGIN` to spare. The
      // spec's ≈ −29 measured one metre short: at −29 the water path beyond the
      // stretch found no clear straight lane in 1 of ~450 river layouts
      // (mandinka-village@1479265250); at −28 with `waterFootBeyond` 8.5, none
      // of 900 (three villages, 2 x 150 seeds).
      stretchCentre: -28,
      // Calibratable (work-order 1245): the quarter lies BESIDE the stage
      // (design.md §13.4) — preferably within 40 m of the stretch's middle,
      // and in any case where its far rim lies within the CALL reach of the
      // stage's photographing stand less a 2 m margin, so its RIVER call is
      // heard there; where no ground keeping every floor is, the nearest one.
      quarterWithin: 40,
      quarterCallMargin: 2,
    },
    // The adults' errands (work-order point 483). Calibratable starting values
    // (educated guess, CLAUDE.md §2): slower than the children's chatter,
    // because each errand is a WALK the player has to be able to follow with his
    // eyes — an utterance every nine seconds leaves the walk it explains alone
    // in the picture, and the dwell is long enough to read as "arrived" without
    // parking a figure at the water for a minute.
    adultErrands: {
      intervalSeconds: 9,
      intervalSpread: 0.35,
      dwellSeconds: 6,
      digSeconds: 9, // several strokes of the digging motion, plainly readable
      // THE WORKING RIM (work-order 1125), calibratable: the drawn mouth's
      // broken ground reaches 1.01 m out (layout `DIG_SITE_RADIUS` 0.9 m, drawn
      // to r x 1.12 in `DigSites`), and a hoe held in both hands adds about
      // 0.64 m of reach. A man standing here has the blade in the hole and his
      // own feet on unbroken ground.
      digStandDistance: 1.65,
      // Arrival slack (0.25 m) plus the shove of a body squeezing past, so a
      // nudged digger keeps working instead of flickering between poses. It
      // stays well inside the 2.4 m approach stand, which is NOT a dig stand.
      digStandTolerance: 0.45,
      // Backstop only: a blocked walk lets go instead of pinning. It has to
      // OUTLAST the longest errand the catalogue can order, or the villager is
      // released halfway and the errand teaches nothing.
      // RE-SIZED FOR THE ROUND TRIP. The water errand is no longer the walk OUT
      // to the bank: one carrier now walks to the stand, on to the water, dips,
      // and walks the whole way BACK to report. Measured over the three river
      // villages at twenty seeds each: the worst stand-to-fill leg is 34.8 m, so
      // the round trip alone is 69.6 m — 55.7 s at this pace — and the carrier's
      // own walk to the stand comes on top, about 84 s of straight line in the
      // worst village. At the old 180 s a walk that took twice its straight line
      // round huts and villagers ran the errand out of time ON THE WAY BACK: the
      // jar was set down but the report was never spoken, which the WebGPU pass
      // of 12.09.2026 caught as "water-back: villager 1 ran out of time with his
      // walk word unspoken". 300 s is 3.6x the measured straight line, and a
      // genuinely stuck villager is still let go by `stallSeconds` below long
      // before it. Calibratable (CLAUDE.md §2).
      // RE-SIZED AGAIN BY WORK-ORDER 1245: the water path moved upstream with the
      // children's stretch, and the worst stand-to-fill leg grew to about 62 m
      // (bambara-village seed 1: 150.6 s of straight round trip, 327 s once
      // doubled for bends and given its dwell and stall). 360 s covers it.
      // RE-SIZED BY POINT 1282: with the centre mortar gone to the river the
      // worst plan is mandinka-village seed 5 (167.2 s straight, 360.4 s with
      // bends, dwell and stall). 375 s covers it.
      errandSeconds: 375,
      // A walk that gets NOWHERE for this long is let go — twenty seconds is
      // many times the longest stretch a legitimate detour round a hut spends
      // without shortening the straight line, and about a nineteenth of the
      // backstop above, which on its own held a blocked villager for twenty staged
      // errands and left the village silent for minutes (point 586).
      stallSeconds: 20,
      pace: 1.25, // an unhurried working walk
      villagerCount: 4,
      // Calibratable (work-order 1245). The landing used to lie about 4.25 m
      // beyond the upstream rock, but at a clearly different BEARING from the
      // centre, since the stretch sat on the normal. Moved upstream, the
      // stretch's upstream rock lies almost on the foot's radial line, so the
      // straight track from the village to the foot runs past the rock unless
      // the foot sits further out: at 4 m no river layout found a clear lane,
      // at 8.5 all 900 measured did, with the fill spot still walkable.
      waterFootBeyond: 8.5,
    },
    // THE VILLAGER'S DUGOUT (work-order 1237). Calibratable starting values
    // (educated guess, CLAUDE.md §2), after the Niger's Bozo/Somono river
    // fishermen of the 1890s: a small fishing pirogue of about 5.5 m, paddled
    // kneeling. It makes about 1.3 m/s through the water; against a dry-season
    // current of about 0.5 m/s that is 0.8 m/s over the ground, kept close in
    // where the current is weakest, while the run back rides the current at
    // about 1.5 m/s with steering strokes only. The lane (block below) keeps
    // 20 m from the children's stretch (10 m hearing zone + 10 m hearing
    // radius), so no standing place hears the SPOKEN words of both; the call
    // carries at the call register (34 m).
    // THE FISHERMEN (work-order 1237, rebuilt by 1245). Calibratable starting
    // values (educated guess, CLAUDE.md §2). The lane runs 7 m out from s = −1
    // to s = +47 (48 m), 20 m clear of the children's stretch (centre −28, down
    // to −17.5) and of the water work (−46.5). Paces: a dugout paddled against
    // the Niger's current near the bank, and carried by it. One round comes to
    // about 139 s (61 s up, 33 s down, the rest turning, hauling, landing and
    // handing the catch over), which the carrier's round is timed against.
    canoe: {
      laneOut: 7,
      laneStart: -1,
      laneEnd: 47,
      stretchGapMin: 20,
      upstreamSpeed: 0.8,
      downstreamSpeed: 1.5,
      turnSeconds: 6,
      haulSeconds: 10,
      landSeconds: 6,
      launchSeconds: 6,
      stepSeconds: 1.5,
      liftSeconds: 0.8,
      fillSecondsPerFish: 0.9,
      // Estimates, calibratable: the basket held about knee to thigh high, and
      // a moderate forward lean, so his head stays above the rim.
      basketHoldHeight: 0.55,
      netManBendLean: 0.15,
      // Well inside the floor's own 240 s hold, so a held word is let go by
      // the boat rather than forced out by the floor.
      wordWaitSeconds: 12,
      // Calibratable (work-order 1250): long enough that the boat is seen
      // under way before the word, short enough that a player walking in from
      // the entrance hears the first DOWNSTREAM within a few seconds.
      firstCallSeconds: 4,
      // A drift net of the middle Niger brings a handful of fish per drift,
      // Nile perch young and tilapia of a hand to a forearm (user 30.09.2026:
      // "recognisable, not stylised").
      catchMin: 4,
      catchMax: 8,
      fishLengthMin: 0.25,
      fishLengthMax: 0.4,
      // The net is set on the hull's shore side (seen from the village): the
      // float line reaches 2 m in toward the bank and trails ~4 m upstream.
      netLength: 4.5,
      netReach: 2,
      netFloats: 10,
      strokeSeconds: 1.3,
      steerStrokeSeconds: 3,
      haulStrokeSeconds: 1.6,
      hullLength: 5.5,
      hullBeam: 0.62,
    },
    // THE FISHERMEN'S FIRE (work-order 1245). Calibratable (CLAUDE.md §2). The
    // carrier's gutting fills his round up to the boat's (`gutSecondsFor`), so
    // with about six fish a round he spends ~20 s on each; the griller keeps
    // four on the embers for 50 s each, far more than the ~6 fish a round
    // bring, so the board never backs up; the pounding pair comes about every
    // three minutes and takes a fish each, which the next laid fish replace.
    fishFire: {
      fireBack: 8,
      fireInland: 6.5,
      carrierPace: 1.25,
      duoPace: 1.1, // calibratable
      liftSeconds: 0.8,
      carrierLeadSeconds: 6,
      gutMinSecondsPerFish: 6,
      startFish: 3,
      grillSlots: 4,
      grillSeconds: 50,
      takeSeconds: 1.2,
      turnSeconds: 1,
      laySeconds: 1.2,
      packSeconds: 1.2,
      rackFill: 8,
      storageStart: 4,
      duoIntervalSeconds: 180, // calibratable
      duoIntervalSpread: 0.3, // calibratable
      eatSeconds: 24, // calibratable
      biteSeconds: 3, // calibratable
      duoHomeBack: 12, // calibratable
      duoMortarOffset: 0.6, // calibratable
      duoRackGap: 0.85, // calibratable
      waitBudgetSeconds: 15,
      shelterPostR: 1.55, // calibratable
      colliderMargin: 0.15, // calibratable
      figureBodyR: 0.28, // calibratable
    },
    // THE LOOM (work-order 1157). Calibratable starting values (CLAUDE.md §2),
    // each stated against what it has to hold:
    //  - 3.2 m of warp either side of the seat makes a 6.4 m stretch. It has to
    //    be long enough that a helper WALKING to one end reads as a direction
    //    rather than a step aside, and short enough to fit the room a village
    //    has left between its huts; the water path's own head sweep works with
    //    the same order of distance.
    //  - The helper works at 2.4 m, well inside the stake, so he stands ON the
    //    warp and not past its end.
    //  - One pass takes 2.6 s: slow enough to follow the shuttle across by eye,
    //    quick enough that half a minute of watching shows real progress.
    //  - 0.11 m of strip per pass fills a 3.2 m side in about 29 passes — 75 s,
    //    so a player who watches sees the cloth grow and, staying longer, sees
    //    it taken off and the warp bare again.
    //  - A named tending every 18 s is "a few times a minute" (item 8): often
    //    enough to catch in passing, rare enough that the speech labels do not
    //    become noise beside the children's.
    loom: {
      placed: false, // weaving parked (user 29.09.2026); true re-enables the station
      warpHalf: 3.2,
      tendStand: 2.4,
      passSeconds: 2.6,
      clothPerPass: 0.11,
      tendIntervalSeconds: 18,
      tendIntervalSpread: 0.35,
      tendDwellSeconds: 5,
      helperPace: 1.25, // the errand walk's own unhurried pace
      // Calibratable scenery and motion; no inventory or trade value.
      foldSeconds: 3.2,
      weaveSaturation: 0.25,
      helperCycleSeconds: 1.1,
      stackCap: 8,
      stackFallback: 3,
      stackSeedMin: 2,
      stackSeedMax: 4,
      beatPeak: 0.65,
      beatAttack: 0.003,
      beatDuration: 0.085,
      beatFrequency: 1800,
    },
    // Calibratable starting values (educated guess, CLAUDE.md §2): an East and
    // West African wooden mortar scaled to the 1.34 m figure — a 1.6 m woman's
    // ~65 cm mortar and ~1.6 m pestle — and a stroke of about one per 1.5 s per
    // woman, so a pair thuds roughly every 0.75 s.
    mortar: {
      pounders: 2, // calibratable
      strokeSeconds: 1.5, // calibratable
      height: 0.54, // calibratable
      footRadius: 0.16, // calibratable
      waistRadius: 0.085, // calibratable
      rimRadius: 0.16, // calibratable
      bowlDepth: 0.17, // calibratable
      grainBelowRim: 0.07, // calibratable
      standOff: 0.42, // calibratable
      strikeOffset: 0.06, // calibratable
      pestleLength: 1.3, // calibratable
      pestleRadius: 0.032, // calibratable
      gripFromFoot: 0.25, // calibratable
      gripHalf: 0.05, // calibratable
      impactDepth: 0.03, // calibratable
      liftAboveRim: 0.18, // calibratable
      footDrift: 0.12, // calibratable
      squatDepth: 0.12, // calibratable
      leanImpact: 0.04, // calibratable
      leanTop: 0, // calibratable
      puffGrains: 12, // calibratable
      puffSeconds: 0.38, // calibratable
      puffSpeed: 0.9, // calibratable
      thudPeak: 1.1, // calibratable
      thudAttack: 0.004, // calibratable
      thudDuration: 0.14, // calibratable
      thudFrequency: 260, // calibratable
    },
    // The body every inhabitant presents to every other (work-order 578).
    // Calibratable starting values (educated guess, CLAUDE.md §2), stated
    // against the values they have to live with:
    //  - 0.24 is 0.8 of the mover footprint (WALKER_RADIUS 0.3), so two adults
    //    stand 0.48 m apart — clear of one another at the torso without the
    //    village shouldering itself all day (the animals' 0.18 for the same
    //    reason). A child is drawn at 0.55, so its pair separates at 0.264 m.
    //  - THE CATCH WINS (point 578.4): the children's catch distance (0.45 m in
    //    tag, 0.8 m in the bank game) is 1.7 to three times the separation two
    //    children settle at, so a chaser is
    //    always well inside its tag before the bodies ever touch.
    //  - THE SLOP is the anti-jitter half, and it is the whole of it: nothing is
    //    corrected inside a centimetre, so a settled pair has nothing left to
    //    trade. The STIFFNESS was the other half and was the bug (point 648):
    //    taking half of the overlap per frame is less than two children running
    //    at each other ADD per frame, so the pass never caught up and the pair
    //    stayed visibly inside one another. At 1 the overlap is gone in the step
    //    it appeared, and nothing rings because the push never overshoots.
    //  - MAX SPEED bounds only the deep spawn stack. 8 m/s is above the fastest
    //    pair that can close (a chaser at 3.4 and a runner at 3.81 = 7.21 m/s),
    //    so it can never again throttle an ordinary crossing, while a stack of
    //    two adults still unwinds over a couple of frames rather than snapping.
    //  - PASSES is the chain half. One sweep resolves a PAIR; pushing the middle
    //    of THREE out of one neighbour presses it back into the other, which was
    //    resolved already, so a cluster kept a residual overlap for ever.
    //    Measured over 600 s of the children's game alone: one sweep left 192–537
    //    overlapping pair-frames (worst 0.07 m of a 0.264 m contact), two left
    //    NONE. The SETTLEMENT holds more than the children, though — the adults,
    //    the porters and the routine walkers share one body set — so its chains
    //    are longer, and two sweeps still left a tenth of a percent of frames
    //    touching in the reported village. Four clears it. It is a CEILING, not a
    //    cost: the sweeping stops the moment one moves nobody, so an ordinary
    //    frame pays for one and only a real cluster pays for more.
    separation: {
      bodyRadius: 0.24,
      slop: 0.01,
      stiffness: 1,
      maxSpeed: 8,
      wedgeSeconds: 1.5,
      passes: 4,
      // Calibratable: two walkers then keep 0.72 m between centres — a stride
      // reaches ~0.35 m fore and aft and the hands about as far to the side.
      // Only the walking adults set it; the children's game is untouched.
      strideMargin: 0.12,
    },
    // The glance at the traveller (design.md §19.10). Calibratable starting
    // values (educated guess, CLAUDE.md §2): the radius a little over a
    // conversation distance, a glance of a few seconds, a cooldown long enough
    // that nobody tracks the player, and a cap so a village never turns in unison.
    notice: {
      radius: 7,
      glanceSeconds: 2.5,
      childFactor: 1.6,
      cooldownSeconds: 14,
      maxAtOnce: 3,
      goatShyStep: 0.6,
      goatShySeconds: 0.8,
      childMaxSpeed: 0.6,
    },
    // The inhabitants take notice of each other (design.md §19.10). Calibratable
    // starting values (educated guess, CLAUDE.md §2): a greeting distance of a
    // couple of metres, a pause of a few seconds, a pair cooldown long enough
    // that two figures never greet in a loop, and a meeting chance well under
    // one so most crossings stay plain passing and the errands keep arriving.
    encounters: {
      radius: 2.2,
      meetSeconds: 4,
      pairCooldownSeconds: 45,
      walkerRestSeconds: 12,
      meetChance: 0.55,
      handoverChance: 0.5,
      bowLean: 0.22,
      doorClearance: 1.6,
      gatherCompanions: 2,
      gatherRing: 1.5,
      gatherAvoid: 0.9,
    },
  },
  communication: {
    // Calibratable starting values (educated guess, CLAUDE.md §2). The pause is
    // long enough to read one atom as finished before the next begins; the
    // radius is a bit over twice the interact radius (4.5), so the children's
    // group and the adults' group are never heard at once from the middle.
    phrasePauseSeconds: 0.9,
    // THE RANGE OF THE WHOLE ACT, not of the voice alone (point 580): a figure
    // gestures only where it is also heard and read, so this one value bounds
    // the utterance, the note over the head AND the arms. Beyond it a villager
    // stands still rather than miming a concept the player gets no word for.
    // The rule lives in src/communication/spokenGesture.ts and follows this
    // value wherever the debug menu sets it.
    hearingRadius: 10,
    // One four-syllable atom takes 1.2 s at this pace (point 686 shortened the
    // word from five syllables to four) — slow enough to count the beats by ear,
    // quick enough that the chief's four-atom message stays short.
    syllableSeconds: 0.3,
    // Conversational reach: 73.5 % at 3 m, 50 % at 5 m, 20 % at the 10 m rim.
    talk: { reach: 10, loudness: 1, falloff: 4 },
    // Rock-to-stand is 22.03 m; Mandinka's roaming RIVER caller reaches 32.64 m
    // in the shipped-layout replay. Keep the whole call audible (calibratable).
    call: { reach: 34, loudness: 1.25, falloff: 4 },
    consequenceSeconds: 2,
    // Calibratable (CLAUDE.md §2), user's default of 22.09.2026: one second
    // between the end of an order and the first step of the man obeying it.
    // Long enough that the word plainly comes FIRST and the act answers it,
    // short enough that the two still read as one exchange. With a four-
    // syllable word at 0.3 s that is a 2.09 s hold, which sits inside the
    // floor's own consequence window (1.2 + `consequenceSeconds`) and inside
    // the note over the speaker's head (`labelSeconds`), so nothing else in the
    // village speaks into the gap and the player can still see what was said
    // when the body answers it.
    // WATER IS SCARCE (point 1182), SO THE COST WAS MEASURED, NOT ASSUMED: over
    // 1200 s of simulated village at four adults, the interval between two
    // deliveries is 63.29 s both with the hold and without it (19 deliveries
    // either way). The errand carries TWO held words, but the catalogue only
    // casts water on its `intervalSeconds` grid, which swallows them; the same
    // harness moves to 80.72 s at a hold of 8 s, so the reading is a real
    // measurement and not a blind spot.
    instructionHoldSeconds: 1,
    speechHoldSeconds: 240,
    // Long enough to read one reading and look back at the speaker, short
    // enough that the scene never carries standing text; a phrase adds one
    // pause per further atom (speechLabelSeconds).
    labelSeconds: 2.6,
    // A low chest voice, and a major sixth above it for `BA` (point 587): wide
    // enough to be unmistakable side by side and over the drums, and NOT an
    // octave, which the ear is prone to confuse with the same note. Both pitches
    // stay in one human speaking range, so the two read as one voice.
    speechPitchHz: 140,
    // Calibratable child register and width; both tones move by the same factor.
    speechChildPitchHz: 210,
    speechStereoWidth: 0.6,
    speechPitchInterval: 1.68,
    // Independent speech bus. Re-measured with child carriers and compensated
    // stereo: the envelope peak was reduced for headroom (speaking.ts), while
    // falloff 4 still lifts speech at 3 m and at the hearing rim.
    // 1.5x its former 2 on the user's instruction of 18.09.2026, 07:50.
    // MEASURED HEADROOM: see the graph test in src/systems/ambience.test.ts.
    speechVolume: 3,
    // 2.5x its former 1.8 on the same instruction — the literal used to sit in
    // drumMessage.ts, where nothing could calibrate it. MEASURED IN THE GRAPH,
    // not in the plan (src/systems/ambience.test.ts): the loudest strike reaches
    // the destination at 0.135 over the 0.114 village floor, so the message on
    // its own clears full scale. The ambient bus and the speech bus meet at the
    // one master, so a strike landing on the two-voice worst case still adds to
    // it — that coincidence is point 1156's, not a reason to lower this value.
    drumMessagePeak: 4.5,
    // Calibratable (CLAUDE.md §2, point 1276): the tail tip ends just above the
    // drawn head. The gap used to be 0.15 m over the actor record — itself
    // 0.11 m over the head sphere — and a metre gap grows on screen as the
    // speaker nears: 65-85 px over a speaker 4 m away. The anchor is the head
    // top now and the gap a fixed screen lift, so it reads the same at every
    // distance: 5 px clears the hair, and the band allows the projection's
    // rounding plus a head bobbing with the walk between frames. The floor is
    // positive: a tip touching the hair (0 px) reads as no gap at all.
    labelTipGap: { px: 5, minPx: 1, maxPx: 16 },
    // Calibratable (CLAUDE.md §2): with two notes up, the older one steps back —
    // dimmed and a little smaller — so the current speaker's note is always the
    // most prominent. Still readable: the player may want to guess at it.
    labelRecede: { opacity: 0.55, scale: 0.85 },
    // Calibratable (CLAUDE.md §2, user-approved 03.10.2026): the note follows
    // felt loudness. The old linear curve spanned only 1.8x and held flat below
    // 3 m while the speaker's own picture grows ~1/d, so a near note read
    // SMALLER beside its speaker. Against those values: near (3 m) x2.25 —
    // nearScale 1.35 -> 3.04 — and far (22 m) /1.25 — farScale 0.75 -> 0.60 —
    // with baseScale 1.4 unchanged; between them a power law,
    // k = ln(3.04/0.60)/ln(22/3) ~ 0.81. Closer than 3 m it keeps growing to a
    // hard cap of 4.0 (reached at ~2.1 m); beyond 22 m it holds at 0.60. The
    // viewport caps — a third of the width, under a third of the height — keep
    // a close-up note from covering the scene whatever its text.
    speechBubble: {
      baseScale: 1.4,
      nearDistance: 3,
      farDistance: 22,
      nearScale: 3.04,
      farScale: 0.6,
      maxScale: 4,
      maxViewportWidth: 0.35,
      maxViewportHeight: 0.3,
    },
    // Calibratable (CLAUDE.md §2): the find is handed over face to face, so the
    // reach is an arm's length plus a step — a little over the 1.6 m the chief
    // stands beside his own door (CHIEF_STAND_OFFSET), and well inside the
    // hearing radius, so a traveller who can give it is always one who can hear
    // the answer.
    giveReach: 2.6,
    // Calibratable (CLAUDE.md §2): an old man's unhurried pace, well under the
    // traveller's own, so the walk across the village reads as a walk and not
    // as a slide — and short enough that the player who pressed the key at the
    // hut is not left waiting for him.
    chiefWalkSpeed: 1.4,
    // THE CALIBRATABLE MINUTE (user 07.09.2026). Long enough to walk over from
    // the hut, listen to the sixteen strikes and ask for them once more;
    // short enough that a player who wanders off finds the village as he left it.
    chiefStaySeconds: 60,
    // Calibratable: one long stride beside the drummer. It clears both drum
    // shells (the further one reaches 0.5 m out) and keeps the two men close
    // enough to stand in one picture from the front.
    chiefBesideDrummer: 1.5,
    // Calibratable: the player’s 0.7 m diameter plus 0.1 m of walking clearance.
    chiefHutGap: 0.8,
    // Calibratable: the market hut stands ~6 m from the drummer and spans about
    // ±29° there; 60° keeps its edge well off the line to the chief’s hut.
    marketBearingFromChief: 60,
    // Calibratable: the same reach the give already uses, so a traveller who
    // can hand the find over is exactly one who can ask for the drums.
    chiefTalkReach: 2.6,
  },
}

// Shop prices in $ (ports only; design.md §9/§10). Educated guesses.
export const prices = {
  food: 5, // one food unit (foodUnitDays of provisions, four weeks by default)
  medicine: 12,
  shovel: 20,
  rope: 15,
  canteen: 10,
  machete: 15,
  rifle: 60,
  canoe: 50,
  // Gift types are derived from the culture/value matrix (design.md §8).
  // OPEN: design.md does not define concrete purchasable gift items; the POC
  // maps gifts onto the matrix materials (gold/silver/emerald/copper/ivory).
  giftGold: 30,
  giftSilver: 12,
  giftEmerald: 28,
  giftCopper: 10,
  giftIvory: 22,
}

// Dev hook for the headless verification (CLAUDE.md §7.2).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).__balance = balance
}

// Fixed by design.md — do not tune.
export const START_MONEY = 250
export const START_YEAR = 1890
/** Start provisions in days (5 weeks, from the checkpoint table example in design.md §18). */
export const START_FOOD_DAYS = 35
/** Start gifts in copper (user decision 18.09.2026, revising the giftless start
 *  of 17.09.2026): villages trade in gifts only, so the expedition can buy there
 *  before it has visited a bazaar. */
export const START_GIFTS = 10

/**
 * Villager dress, the cells the research could not settle (work-order "dress by
 * people, sex, age, season and year"; docs/peoples-1890.md §8.3). Every value is
 * a CALIBRATABLE educated guess: neither the period search nor the second
 * search (GPT-6 Astra, 04.10.2026) found a dated figure for any of them.
 */
export const VILLAGER_DRESS = {
  /** Share of Zulu cold-weather cloaks that are a trade blanket rather than a
   *  greased hide, by game year (linear between the two ends). Mayr's 1907
   *  "Skin-Zulu → Blanket-Zulu" names the direction, no source the rate. */
  zuluBlanketShare: { from: 1890, share: 0.3, to: 1895, shareTo: 0.5 },
  /** The year from which a Baganda man of rank wears a white cotton kanzu over
   *  the bark cloth: the protectorate (1894) favoured cotton (§2.5, MODERN). The
   *  record gives no population-wide date (Astra B44), so it is rank-gated. */
  bagandaCottonFrom: 1894,
  /** Share of San adult women drawn with an infant carried in the mantle
   *  (Passarge: "infants are carried in it", §7.3 San). The share is a
   *  calibratable GUESS: no source gives a number. */
  babySlingShare: 0.3,
} as const

/**
 * The cattle in a kraal people's village pen (work-order 359; docs/peoples-1890.md
 * §8.8, design.md §19.10). Every value is a CALIBRATABLE educated guess: the
 * research gives the direction (80–90 % mortality, a decade to recover, §4.0/§5)
 * but no head count for one homestead, and the shipped pen (r 3.4 m, shared with
 * the goats) sets the ceiling.
 */
export const VILLAGE_CATTLE = {
  /** Head of cattle in the pen in a clean year. */
  fullHerd: 4,
  /** Share of the full herd left per rinderpest phase. `preDamaged` is the
   *  Maasai 1890 kraal thinned by the 1883–87 lung-sickness ("the kraals are
   *  wider than the herds"); `struck` is the emptied ground of the vignette. */
  phaseShare: { clean: 1, preDamaged: 0.5, struck: 0 },
  /** The aftermath: the share in its first year, and what each later year adds
   *  back — the slow regrowth (recovery took ~10 years, §4.0). */
  aftermath: { firstYear: 1893, share: 0.25, perYear: 0.1 },
  /** Body radius one animal presents to the traveller, the goats and the other
   *  cattle: two circles on its long axis, fore and hind (m). */
  bodyCircleRadius: 0.36,
  /** Offset of the fore and hind circle from the body centre along the facing (m). */
  bodyCircleOffset: 0.42,
  /** Radius a cow moves with among the herd (m). */
  moverRadius: 0.45,
  /** Clear gap between the animal's farthest point and the pen fence's
   *  collision panel (m). */
  fenceClearance: 0.08,
  /** Wander amplitude about the grazing anchor (m) — cattle in a kraal mostly stand. */
  wanderAmp: 0.35,
  /** Walking pace cap (m/s) — a slow kraal shuffle. */
  maxSpeed: 0.35,
} as const

/**
 * The bird's-eye herds' walk (work-order 414, design.md §19.5): the settlement
 * gait (`src/render/fauna.ts`) carried onto the travel herds. Every value is a
 * CALIBRATABLE educated guess until the F8 benchmark on the player's own
 * hardware prices the bands (`src/scenes/travel/herdGait.ts`).
 */
export const HERD_GAIT = {
  /** Distance from the traveller (world units) inside which a rigged animal is
   *  drawn with pivoted, swinging legs. */
  articulatedRadius: 60,
  /** Distance inside which an animal beyond the articulated band still carries
   *  the cheaper body-lift cue; beyond it the body is drawn plain. */
  liftRadius: 140,
  /** Ground speed (world units/s) below which an animal counts as standing:
   *  its legs settle to neutral instead of creeping through a stride. */
  standSpeed: 0.05,
  /** Largest per-frame ground step (world units) still read as walking; a
   *  longer jump (respawn, streaming re-seat) is a teleport and moves no leg. */
  maxStep: 3,
} as const

/**
 * Micro-structure of the figures' surfaces (villagers and the traveller, design
 * line 64): the baked cloth / leather / skin maps (scripts/textureFields.mjs)
 * projected triplanar in the body's BIND-POSE space (render/materials.ts
 * `figureMicroColor`/`figureMicroNormal`), so the structure rides the skinned,
 * animated body. Lengths are in FIGURE units (an adult man is
 * VILLAGER_ASSET.stature = 1.34 ≈ 1.75 m, so 1 unit ≈ 1.3 m). Every value is a
 * CALIBRATABLE educated guess read off the eye-height pictures.
 */
export const FIGURE_MICRO = {
  /** Tile edge per kind (512 px per tile): cloth ≈ 0.21 m (a thread ≈ 1.6 mm),
   *  leather ≈ 0.26 m, skin ≈ 0.16 m. */
  tile: { cloth: 0.16, leather: 0.2, skin: 0.12 },
  /** Normal-map tangent deflection per kind (1 = as baked). */
  bump: { cloth: 1.0, leather: 1.0, skin: 1.0 },
  /** How much of the baked albedo structure reaches the tint (0 = flat tint,
   *  1 = as baked); skin is kept faint so a face never reads dirty. */
  albedo: { cloth: 1.0, leather: 0.9, skin: 0.8 },
  /** Frequency (per figure unit) of the low noise that switches between the
   *  two texture scales against visible tiling. */
  breakFreq: 2.2,
  /** Ratio of the second (coarser) texture scale to the first. */
  secondScale: 0.353,
} as const

/**
 * The colours of the Giza plateau's people and of the expedition leader, drawn
 * on the villagers' body (docs/giza-1890.md §4.1). Every value is a
 * CALIBRATABLE guess: the record names the garments, not their colours. The
 * gowns and the old robed figures' tones are kept; the hats are props.
 */
export const GIZA_CAST = {
  guideGown: '#d8cba8',
  cameleerGown: '#b89a63',
  donkeyboyGown: '#9a7b4e',
  touristSuit: '#c9bfa2',
  touristGown: '#3e3a4a', // the dark colours of the Victorian dress
  localSkin: '#7a5232',
  bedouinSkin: '#6e4a2c',
  touristSkin: '#d9b48e',
  sunHelmet: '#e9e1c6',
  ladyHat: '#5a4a3a',
  ladyHatBand: '#8a2a2a',
} as const

/**
 * The Giza dromedary (src/scenes/place/camelModel.ts): coat colours, the
 * proportions of the swept body (m, model faces +z, ground at y = 0) and the
 * standing idle. Every value is a CALIBRATABLE guess from a riding dromedary's
 * build (shoulder ~1.9 m, hump top ~2.1 m); the topmost point must stay under
 * the Ctrl label height 2.4 the plateau gives the camel.
 */
export const CAMEL_MODEL = {
  colour: {
    coat: '#b89468',
    hump: '#bf9c70',
    muzzle: '#8a6a4a',
    ear: '#a5845b',
    pad: '#5e4c3a',
    tailTuft: '#5a4632',
  },
  /** Barrel: centre height, half length, half width, half depth. */
  body: { y: 1.46, halfLen: 0.72, rx: 0.3, ry: 0.32, z: -0.05 },
  /** The single hump: top height, half length along the back, half width. */
  hump: { top: 2.1, halfLen: 0.42, rx: 0.27 },
  /** S-curved neck: springs from the breast, dips forward, rises to the poll. */
  neck: { baseY: 1.6, dipY: 1.4, dipReach: 0.32, pollY: 1.98, pollReach: 0.58, rBase: 0.21, rPoll: 0.1 },
  /** Head: length forward from the poll, drop of the muzzle, half sizes. */
  head: { len: 0.42, drop: 0.07, rx: 0.1, ry: 0.12, muzzleR: 0.075 },
  ear: { len: 0.1, r: 0.03 },
  /** Legs: half track, fore/hind station along z, knee/hock height, the
   *  thigh/forearm and cannon radii, and the wide soft pad. */
  leg: { x: 0.19, foreZ: 0.48, hindZ: -0.6, kneeY: 0.74, rUpper: 0.12, rLower: 0.055, padRx: 0.1, padRz: 0.13, padRy: 0.055 },
  tail: { len: 0.55, r: 0.035 },
  /** Standing idle: a slow neck nod, a head turn and a tail swish (rad, s). */
  idle: { neckPitch: 0.05, neckPeriod: 6.5, headYaw: 0.14, headPeriod: 4.7, tailSwing: 0.22, tailPeriod: 2.3 },
} as const

/**
 * What the Giza plateau's people do (src/scenes/place/gizaActivity.ts): the
 * guides walk their tourists between monument viewpoints, the cameleer leads
 * and tends his camel, the donkey-boy walks his donkey. Paces in m/s, pauses
 * and lags in s and m. Every value is a CALIBRATABLE educated guess
 * (docs/giza-1890.md §4 names the cast, not its timing).
 */
export const GIZA_ACTIVITY = {
  /** Walking pace of each party (m/s): a tourist's stroll, a led camel's
   *  slow step, a donkey's quicker one. */
  pace: { stroll: 0.7, camel: 0.6, donkey: 0.8 },
  /** Stand at a stop (s) by its kind: a monument viewpoint, the cameleer or
   *  donkey-boy seeing to the animal, a passing corner (no stop). */
  pause: { view: 11, tend: 7, pass: 0 },
  /** Per-stop pause spread, as a fraction of the pause (0 … this, fixed per
   *  stop so the parties never fall into step). */
  pauseSpread: 0.5,
  /** How far behind its leader along the way a companion walks (m): a
   *  tourist at the guide's elbow, a mount on its lead rope. */
  lag: { companion: 1.3, mount: 2.4 },
  /** Sideways offset off the way (m): the tourist walks beside, the led
   *  animal a little to the side of the handler's track. */
  side: { companion: 0.8, mount: 0.7 },
  /** How much faster than its party's pace a companion or mount may close on
   *  its place beside the leader (factor): it swings round a corner by
   *  walking, never by a jump. */
  catchUp: 1.6,
  /** How fast a figure turns toward its heading or what it looks at (rad/s). */
  turnRate: 2.2,
  /** Half-length of the way (m) over which a companion's heading turns at a
   *  corner, so its sideways offset swings round instead of jumping. */
  turnWindow: 1.5,
  /** Collision radius of a led animal's body (m); a person keeps the
   *  villagers' walker radius. Bodies keep clear of each other by these. */
  bodyRadius: { camel: 0.9, donkey: 0.55 },
  /** Fixed simulation substep (s): the routine advances in steps of exactly
   *  this length whatever the frame rate, so the same elapsed time gives the
   *  same positions at 5 or 120 FPS. */
  step: 0.05,
  /** Most elapsed time one frame may advance the routine (s). Equal to the
   *  figure's own frame clamp (skinnedFigure.tsx), which measures its stride
   *  speed over at most this much: a longer step would read a frame hitch as
   *  a sprint and throw the walker into a sprinting lean. */
  maxFrame: 0.1,
} as const

/**
 * The walkable Abu Simbel site (design.md §4.4, point 379; research:
 * docs/205-world-accuracy-findings.md §F). Built in a CLIFF frame — `u` along
 * the rock face (+u downstream = north-east), `v` out of it toward the river —
 * that is turned by `yaw` into the site's world frame (+x east, +z south). The
 * real facades face east-south-east; turning them to face south-east (`yaw`
 * π/4, a 30° compression) lets the north-facing arrival (design.md §2.3) see
 * both temples three-quarter-on. The temples stand at REAL size (`scale` 1:
 * colossi ~20 m, Great Temple facade ~38 × 31 m, small temple ~28 × 12 m with
 * ~10 m standing figures); only their ~150 m spacing is compressed to fit the
 * walkable disc. The 1890 sand drift pours from the north and buries the
 * northern colossus to the breast; the second colossus from the south lacks
 * head and torso, which lie at its feet. All values calibratable.
 */
export const ABU_SIMBEL_SITE = {
  radius: 90, // calibratable: walkable disc (m), leaving it exits
  spawn: { x: 25, z: 55 }, // calibratable: arrival, south-east of the facades, facing north
  yaw: Math.PI / 4, // cliff frame → site frame
  scale: 1, // calibratable: fraction of real size the figures are drawn at
  /** The rock the temples are cut into: runs past the disc rim at both ends and
   *  behind, so the walkable ground is the half-disc in front of the face. */
  cliff: { uMin: -130, uMax: 130, depth: 70, height: 34, cheek: 5 },
  great: {
    width: 38, // facade width (m)
    height: 31, // facade height (m)
    colossusHeight: 20, // seated colossus, crown included
    colossusU: [-13.5, -5.5, 5.5, 13.5] as readonly number[], // south → north
    fallen: 1, // index into colossusU: the second from the south
    door: { width: 4, height: 8 },
  },
  small: {
    u: 55, // centre along the face, downstream (real ~150 m, compressed)
    width: 28,
    height: 13,
    statueHeight: 10,
    statueU: [-11.5, -7, -2.5, 2.5, 7, 11.5] as readonly number[],
    door: { width: 2.4, height: 5 },
  },
  /** The 1890 drift: a wedge against the face from `uFrom` north, its crest
   *  height on the face rising along `crest` [u, h] stations, running out to
   *  nothing `reach` metres in front of the face. */
  drift: { uFrom: 3, uTo: 34, reach: 22, crest: [[3, 0.5], [10, 9], [16, 13.5], [34, 17]] as ReadonlyArray<readonly [number, number]> },
  tones: { rock: '#b98552', face: '#c8955f', figure: '#cf9f68', dark: '#2b1e15', sand: '#dcb67a' },
  /** Bird's-eye landmark: the same site build cut to `field` and scaled. */
  field: { uMin: -32, uMax: 78, depth: 22, scale: 0.035 },
} as const

/**
 * Monumental first-person scale of the walkable Giza site (design.md §4.4):
 * the pyramids are drawn at ONE fraction of their real side and height, i.e.
 * on their real ~52° profile (docs/giza-1890.md §1.1). The ceiling is the
 * walkable disc (98 m, `openPlainWalkRadius`): the fixed §2.5 panorama band and
 * the backdrop's "no wall over the camera" seam rule both fail beyond it, and
 * at 0.2 the three masses, plinth and skirt included, already fill its diameter
 * with ~4 m lanes. The Sphinx keeps its 20 m (it already stood above that
 * fraction; shrinking it to 0.2 would undo the monument). The bird's-eye
 * landmark and Cairo skyline do NOT read this. All values calibratable.
 */
export const GIZA_SITE_SCALE = {
  fraction: 0.2, // calibratable: pyramids, one fifth of real
  sphinxFraction: 20 / 73, // calibratable: ~0.27, the Sphinx's existing 20 m
  /** Real dimensions in metres (built height; base side). */
  real: {
    khufu: { side: 230.3, height: 146.5 },
    khafre: { side: 215.3, height: 143.5, bedrock: 10 }, // bedrock: how much higher it stands
    menkaure: { side: 103.4, height: 65.5 },
    sphinxLength: 73,
  },
} as const

/**
 * The Great Sphinx (docs/giza-1890.md §1.3): the tunable estimates the ONE
 * shared definition (src/world/sphinx.ts) reads. The SHAPE of the monument is
 * the definition's; what lives here is every value that is a judgement rather
 * than a record — the head's readability exaggeration, the drift's cover and
 * skirt, the burial-line target, the per-level tessellation, the banding and
 * the tones. Every value is CALIBRATABLE; the unit is the body length (paw tip
 * to tail = 1) unless a field says metres.
 */
export const SPHINX_FORM = {
  /** The emergent head is drawn this much larger than the real proportion
   *  (crown ~0.27 of the length) so the face reads from across the site and as
   *  a raised head in the skyline (calibratable). */
  headScale: 1.45,
  /** The real crown height as a fraction of the body length (~20 m of ~73 m,
   *  docs/giza-1890.md §1.3): the burial line is measured against it, since
   *  the drawn head is enlarged by `headScale`. */
  realCrown: 0.27,
  /** The burial line the drift must hit at the chest front, as a fraction of
   *  the real crown height: "buried to roughly the shoulders/upper chest",
   *  only head, neck, lappets and a little of the chest clear (calibratable;
   *  the record gives no number). */
  burialLineFraction: 0.55,
  /** Allowed deviation of the drawn burial line from that target (fraction of
   *  the real crown height). */
  burialLineTolerance: 0.06,
  drift: {
    /** Sand cover over the top of every buried body part. */
    cover: 0.012,
    /** Horizontal margin of each buried part's cover ellipsoid. */
    margin: 0.02,
    /** Repose slope of the drift's flanks (rise over run): 1.25 ≈ 51°, firm
     *  wind-packed sand. Steeper keeps the swell close to the body. */
    slope: 1.25,
    /** The SKIRT: how far the drift's foot may reach past the buried body's
     *  footprint at most (the bound the tests hold the drawn drift to). */
    skirt: 0.15,
    /** Depth of the drift's floor below the ground, so its foot crosses the
     *  ground at the repose slope and never lies flat on it. */
    sink: 0.03,
    /** Blend radius of the domes' smooth union. */
    blend: 0.012,
    /** How much darker the drift's steepest sand is drawn than its flat top
     *  (vertex shading), so the swell reads from above (calibratable). */
    flankShade: 0.45,
  },
  /** Spacing of the collider capsules laid across the drift's footprint
   *  (0.25 m at the site's 20 m length). */
  colliderStep: 0.0125,
  /** Tessellation per level of detail: ring and row segments of a body or
   *  head part (head parts take `headFactor` more), drift grid cells along the
   *  body, and whether the face carries its painted eye and mouth marks. The
   *  three `site-*` levels are what `sphinxSiteDetail` picks per quality
   *  preset; `landmark` and `skyline` are the distant views (calibratable). */
  lods: {
    'site-full': { rings: 28, rows: 18, headFactor: 1.5, driftCells: 112, faceMarks: true },
    'site-standard': { rings: 20, rows: 12, headFactor: 1.5, driftCells: 72, faceMarks: true },
    'site-reduced': { rings: 12, rows: 8, headFactor: 1.25, driftCells: 40, faceMarks: false },
    // The bird's-eye level draws NO drift (`driftCells: 0`; owner picture
    // check 11.11.2026): an untextured sand mesh cannot match the travel
    // ground's splatted, textured response and read as a pale cream patch, so
    // at travel scale the stone alone carries the figure.
    landmark: { rings: 10, rows: 8, headFactor: 1, driftCells: 0, faceMarks: false },
    skyline: { rings: 6, rows: 4, headFactor: 1, driftCells: 20, faceMarks: false },
  },
  /** TRAVEL-SCALE EMPHASIS (owner verdict 11.11.2026): the bird's-eye landmark
   *  is read from above and far, where the true proportions blur into a pale
   *  lump. The level stays the ONE definition, transformed by these documented
   *  factors (src/world/sphinx.ts `sphinxEmphasis`); a level not listed is
   *  drawn true. `head`: extra scale of the head-and-nemes block about the head
   *  anchor. `pawLift` / `pawReach`: height and forward length of the sand
   *  lobes over the buried forepaws, `pawSpread` their distance from the axis.
   *  `frontBank`: height factor of the front
   *  sand bank (0 = none, so the gap between the paws stays open in plan).
   *  `stoneShade`: the stone tones' multiplier, so the limestone reads darker
   *  than the sand. `flankShade`: the drift's flank shading (calibratable).
   *  Owner verdict 11.11.2026, 11:02 — the stone must carry the read from
   *  above: `revealPaws` draws the two forepaws in stone (lifted, lengthened,
   *  spread and widened by `pawWidth`) instead of raising sand over them, and
   *  `spineWidth` broadens the back ridge so the body line shows. The SKYLINE
   *  is drawn true in proportion, but face-on its head read as a round head
   *  with two hanging lobes: `headBlock` draws the nemes, its wings, lappets
   *  and back as their one derived tapered block (`sphinxHeadBlock`), the
   *  flat-topped trapezoid widening to the shoulders, its foot widened by
   *  `lappetFlare` so the flare survives at the ~45 px the frame gives it,
   *  and `stoneShade` lifts the stone into the pyramids' core tone family
   *  (#c9a76a). The landmark's paws are kept short (`pawReach` 1) so they
   *  stay joined to the chest. */
  emphasis: {
    landmark: {
      head: 1.45,
      pawLift: 1.9,
      pawReach: 1,
      pawSpread: 1.3,
      pawWidth: 1.25,
      revealPaws: true,
      spineWidth: 2.2,
      frontBank: 0,
      stoneShade: 0.66,
      flankShade: 0.3,
    },
    skyline: { stoneShade: 1.38, headBlock: true, lappetFlare: 1.2 },
  },
  /** Walkable site placement (metres, site frame: +x east, +z south). */
  site: { x: 30, z: 20, length: GIZA_SITE_SCALE.real.sphinxLength * GIZA_SITE_SCALE.sphinxFraction },
  /** Bird's-eye landmark and Cairo skyline: body length in the Giza field's
   *  own units and the position east of Khafre (calibratable; the field is a
   *  compressed symbol, so the landmark Sphinx is drawn larger than its true
   *  ratio). The SKYLINE level is sized by the real proportion instead: its
   *  crown stands `skylineCrownRatio` of Khufu's standing height (~20 m head
   *  height against ~138.5 m, docs/giza-1890.md §1.1/§1.3). */
  field: { x: 2.25, z: 0.35, length: 1.25, skylineCrownRatio: 20 / 138.5 },
  /** Horizontal weathered limestone courses at the site (metres). */
  banding: { coursePeriod: 0.9, courseAmplitude: 0.12, nemesPeriod: 0.32, nemesAmplitude: 0.22 },
  tones: {
    limestone: '#b38e59',
    face: '#b8935e',
    nemes: '#ba9660',
    band: '#b08b58',
    sand: '#dcc48a',
    shadowMark: '#6e5434',
  },
} as const

/** The expedition leader of the bird's-eye view: khaki drill, sun helmet and
 *  pack, on the same body (calibratable colours). */
export const TRAVELLER_LOOK = {
  khaki: '#c4ac72',
  skin: '#e8c39a',
  sunHelmet: '#ddd0a8',
  pack: '#7c5a34',
} as const

/**
 * The port porters' head-load walk between a building entrance and the
 * plaza. Every value is a CALIBRATABLE educated guess.
 */
export const PORTER_WALK = {
  /** Steady head-load walking pace (m/s): slower than an unladen walker. */
  pace: 0.95,
  /** Per-porter pace spread added on top (m/s, 0 … this). */
  paceSpread: 0.15,
  /** Half-width of the square around the plaza centre the far end is drawn from (m). */
  plazaHalf: 3.5,
  /** Distance from a building centre toward the plaza where the entrance end starts (m). */
  entranceOffset: 3.2,
  /** Further search along that line for free ground (m). */
  entranceSearch: 4,
  /** Rest at each end of the route (s, min … min + spread). */
  dwell: 1.5,
  dwellSpread: 2.5,
  /** How close counts as arrived at the route's end (m). */
  arriveRadius: 0.35,
  /** How close a corner waypoint counts as passed (m). */
  waypointRadius: 0.6,
  /** How much nearer the leg's end, along the remaining route, counts as
   *  progress (m): a step that only slides or circles is not. Calibratable. */
  progressStep: 0.15,
  /** Share of a turn's stepping (VILLAGER_MOTION.turnStep per radian) the
   *  porter takes off its pace while it turns. The figure picks walk or jog
   *  from the ground its feet cover, turns included: a porter rounding a
   *  corner at full pace measured up to 1.9 m/s and jogged with the load.
   *  At 1 the measured gait stays at the head-load pace. Calibratable. */
  turnEase: 1,
  /** Without progress this long the porter replans from where it stands (s). */
  stallReplan: 1.5,
  /** Without progress this long it is placed on free ground and may turn back (s). */
  stallEscape: 3,
  /** Crate drawn on the head (m): width, height, depth. */
  crate: { width: 0.45, height: 0.32, depth: 0.35 },
  /** Folded-cloth head pad under the crate (m): radius and thickness. */
  pad: { radius: 0.11, height: 0.035 },
} as const

/**
 * How a villager walks, kneels and carries on the head (work-order "walking
 * villagers"). Units are the figure's own (an adult man is FIGURE_STATURE
 * tall), seconds and radians. Every value is a CALIBRATABLE educated guess,
 * read off the pictures, not a measured gait.
 */
export const VILLAGER_MOTION = {
  /** How far the lowest foot point may sit off the ground under it. */
  footGroundTolerance: 0.02,
  /** How far a planted foot may drift along the ground during one stance. */
  stanceSlipTolerance: 0.03,
  /** Hip swing (rad) at the reference pace; the stride scales from it. */
  swingAmp: 0.34,
  /** Pace (figure units per second) the swing amplitude is stated for. */
  referenceSpeed: 1.2,
  /** The stride's span of the amplitude, as factors over `swingAmp`, from a
   *  shuffle to a hurry. */
  ampMin: 0.45,
  ampMax: 1.25,
  /** Below this ground speed a figure is standing, not walking. */
  moveSpeed: 0.08,
  /** Time constant (s) of the measured ground speed's smoothing. */
  speedSmoothing: 0.12,
  /** A ground speed above this is a placement, not a walk (no stride), in
   *  person units per second: a tag child's sprint (3.4 m/s, a runner's
   *  boosted 3.8, at child scale 0.55) is 6.2–6.9 and must stride — at 6 its
   *  legs froze at full run. A placement is a jump of a body width or more in
   *  one frame (18+ at 60 Hz). Calibratable. */
  teleportSpeed: 10,
  /** How fast the walk fades in and out (weight per second, 0 ↔ 1). */
  walkFadeRate: 5,
  /** Swing foot's lift at mid-swing, as a fraction of the leg length. */
  clearance: 0.07,
  /** Arm counter-swing (rad) at a full stride. */
  armSwing: 0.3,
  /** Pelvis and shoulder counter-rotation about the vertical (rad). */
  hipYaw: 0.07,
  shoulderYaw: 0.09,
  /** The elder's walk: shorter stride and smaller swing, as a factor. */
  elderFactor: 0.65,
  /** How fast a work crouch is released and resumed (rad of knee flex / s). */
  crouchRate: 4.5,
  /** Going down to kneel and getting up again (s). */
  kneelSeconds: 0.6,
  /** Head loads: which carrier steadies the load with a hand on its rim, and
   *  which balances it hands-free. docs/peoples-1890.md names no variant, so
   *  this is the guess: a brimming water jar is steadied, a dry basket or
   *  bundle balanced. */
  headLoad: {
    jar: { steady: true },
    basket: { steady: false },
    bundle: { steady: false },
    // The port porter's crate: wide and hard-edged, one hand steadies it.
    crate: { steady: true },
  },
  /** How far up a steadied load the hand grips, as a fraction of its height
   *  (lowered further where the arm cannot reach — never a straight arm). */
  gripFraction: 0.8,
  /** How far a held stance foot may stray from under its hip, as fractions of
   *  the leg length (sideways, fore/aft), before it is dragged along — the
   *  reach a turn or a shove asks of the planted leg. */
  plantSide: 0.3,
  plantFore: 0.5,
  /** The stepping a turn asks for, as ground covered per radian turned
   *  (figure units): a walker turning steps round, it does not pivot on one
   *  held foot. */
  turnStep: 0.4,
  /** How fast a standing figure's feet shuffle back under the hips (figure
   *  units per second). */
  plantSettle: 0.6,
  /** The tightest corner a walker rounds at its pace (m radius), and how fast
   *  it turns nearly on the spot when its way lies far off its heading (rad/s). */
  turnRadius: 0.5,
  spotTurnRate: 3,
  /** The heading error (rad) at which a walker stops to turn; its pace eases
   *  from full (heading on its way) to nothing at this error. */
  turnStopAngle: 1.75,
  /** A walker setting off from a stand gains its pace at this rate (m/s²),
   *  never at once: a body at full pace on its first frame raced the stride,
   *  scaled by the smoothed ground speed, to ~1.8x the walk clip's cadence.
   *  Stopping stays immediate. Calibratable. */
  setOffAccel: 2.75,
  /** A walker whose body got less than this share of the step it took
   *  (held by its turn or blocked) keeps no pace: it sets off on the ramp
   *  again instead of at a pace built up standing. Calibratable. */
  setOffHeldShare: 0.1,
} as const

/**
 * The village task walker's head load taken down and put back BY HAND
 * (src/scenes/place/taskWalkerLoad.ts): seconds of each step of its stop and
 * where the load stands while it works. Every value is a CALIBRATABLE educated
 * guess, read off no picture yet.
 */
export const TASK_LOAD_HANDLING = {
  /** Standing at the target, both hands go up and grip the load on the head. */
  takeSeconds: 0.45,
  /** The load brought down to the ground while the walker kneels down. */
  lowerSeconds: 1.4,
  /** The hands let go of the set-down load (and of the load back on the head). */
  releaseSeconds: 0.35,
  /** Before rising, the hands go down to the load on the ground and grip it. */
  gripSeconds: 0.45,
  /** The load lifted onto the head while the walker rises (never shorter than the kneel). */
  liftSeconds: 1.4,
  /** Where the load stands while the walker works, in its own frame (m):
   *  `side` to its left (+x), `forward` in front of its knees. */
  ground: { side: 0.32, forward: 0.34 },
  /** The palms' gap off the load's side (m). */
  gripClearance: 0.03,
  /** How much faster the load moves out from the body than down, so the
   *  path clears the shoulder instead of cutting through it. */
  outFirst: 1.6,
  /** The share of the way down (and up) over which the load passes from where
   *  it rests into the moving hands, so a grip or release never pulls it
   *  toward hands that stand still. */
  handOver: 0.15,
  /** The trunk's lean (rad) toward a load at the ground. */
  groundLean: 0.4,
  /** How fast each hand's aim corrects the gap between where it was aimed and
   *  where it was drawn (1/s), and the largest correction (m). */
  aimCorrectRate: 6,
  aimCorrectMax: 0.35,
} as const

/**
 * The villager's glTF body as the asset pipeline builds it (work-order "glTF
 * villager body"; scripts/villager/build.mjs reads this block). BUILD-time values:
 * a change takes effect when the pipeline is re-run and the .glb committed.
 * Every value is a CALIBRATABLE educated guess unless noted.
 */
export const VILLAGER_ASSET = {
  /** Crown height of an adult man in figure units (render/figureBody.ts
   *  FIGURE_STATURE: the primitive figure's cone 1 + head) — every caller sizes
   *  and collides a figure by it. Not a guess: the figure contract. */
  stature: 1.34,
  /** Stature against an adult man's, by age and sex (anthropometric means, as
   *  render/figureBody.ts); a child is built to the adult stature and drawn
   *  small by its caller's scale. */
  statureFactor: {
    child: { male: 1, female: 1 },
    youth: { male: 0.98, female: 0.94 },
    adult: { male: 1, female: 0.94 },
    elder: { male: 0.97, female: 0.91 },
  },
  /** MakeHuman's age slider (0 = 1 year, 0.1875 = 11, 0.5 = 25, 1 = 90) for
   *  each age group: a child of about seven, a youth of about sixteen, an adult
   *  of about thirty, an elder of about sixty-five. */
  makeHumanAge: { child: 0.1125, youth: 0.3, adult: 0.54, elder: 0.81 },
  /** The ethnic mix of MakeHuman's macro targets. */
  makeHumanRace: { african: 1, asian: 0, caucasian: 0 },
  /** The women's breast modifier per age group, as the share toward
   *  MakeHuman's max cup (0 = its average, which the macro targets leave flat).
   *  Where most of the roster goes bare above the waist this is what tells a
   *  woman from a man at village distance (as render/figureBody.ts `bust`).
   *  Calibratable, read off the frame sheets and the village frames. */
  breastCup: { child: 0, youth: 0.55, adult: 0.8, elder: 0.75 },
  /** The cap on breastCup the pipeline builds with (scripts/villager/body.py
   *  clamps to it): a stylised bust, never MakeHuman's full cup. Calibratable. */
  breastCupMax: 0.8,
  /** How far a build of ±1 moves MakeHuman's weight slider off its average. */
  buildWeight: 0.3,
  /** Triangles of the decimated body (hands, feet and face kept finer). */
  bodyTriangles: 6000,
  /** The shell regions' body pre-split (scripts/villager/body.py,
   *  docs/garment-merge-r10-1347.md), figure units. Before the cut, edges in a
   *  band of ±band round every cut level are halved while longer than lmax and
   *  their Σ|Δweight| · length exceeds tau, so a cut vertex bends with a fine
   *  surface; reach (degrees) is how far the weight refit turns each bone (about
   *  what the clips turn it); a cut vertex the refit leaves more than snapLimit
   *  off is snapped to its edge's nearer end; the split regression fails the
   *  build above gateLimit outside the kneel clips. Calibratable. */
  bodySplit: {
    band: { y: 0.05, arm: 0.1 },
    lmax: 0.015,
    tau: 0.002,
    rounds: 8,
    reach: { spine: 25, spine1: 25, chest: 25, hips: 25, neck: 25, head: 25, shoulder: 20, thigh: 60, shin: 90, foot: 40, toe: 30, upperArm: 60, forearm: 60, hand: 40 },
    snapLimit: 0.0014,
    gateLimit: 0.003,
  },
  /** How far a garment vertex may lie inside the body in any frame of any clip
   *  at any morph extreme (figure units, ≈ 4 mm) — the penetration report's
   *  tolerance. */
  garmentPenetrationTolerance: 0.003,
  /** How far off the skinned body the dress fit (scripts/villager/fit.py)
   *  keeps every garment vertex in the frames it checks (figure units,
   *  ≈ 3 mm) — the slack the frames between them may use. Calibratable. */
  garmentFitMargin: 0.002,
  /** The most one fit pass moves a garment vertex (figure units): small
   *  steps, so a vertex caught between two body parts does not swing from
   *  one to the other. Calibratable. */
  garmentFitStep: 0.01,
  /** How near a garment's opening (neck, sleeve, hem, a cape's outline) a
   *  covered body or inner-garment vertex stays drawn, only pushed inward,
   *  instead of hidden under the worn garment (scripts/villager/mask.py; figure
   *  units, ≈ 9 cm): skin at an opening stays visible. Calibratable. */
  garmentMaskOpening: 0.07,
  /** How far the game pushes a covered vertex it still draws inward along its
   *  normal while the covering garment is worn (render/villagerGarmentMask.ts;
   *  figure units, ≈ 5 mm). Calibratable. */
  garmentMaskPush: 0.004,
  /** The lining of a flat hip cloth (loin flap, apron, girdle tails; work-order
   *  point 1489, render/villagerFigureBody.ts lineCoveredSkin): the band of the
   *  pelvis — trunk and upper thighs from this far below the hips' head to
   *  this far above it, within this half-width of the midline (fractions of
   *  stature) — takes the cloth's colour, read as the cloth passed between
   *  the legs: genital area and buttocks, not the thighs below. Calibratable. */
  liningFlapBelowHips: 0.09,
  liningFlapAboveHips: 0.06,
  liningFlapHalfWidth: 0.09,
  /** How far (figure units) a trunk point may stand in front of a covering
   *  garment's panel and still count as behind it (the projected lining,
   *  from liningFlapBelowHips under the hips' head up). Calibratable. */
  liningProjectSlack: 0.01,
  /** A shell garment's offset off the skin (scripts/villager/shells.py, render/
   *  villagerShell.ts): base + rank × step along the body normal, figure units
   *  (≈ 4 mm each), times the person's scale at run time. Calibratable. */
  garmentShellBase: 0.003,
  garmentShellStep: 0.003,
  /** Colour factor on a figure's back faces (render/figureDress.ts
   *  figureMaterial): the inside of a hem or sleeve lies in the cloth's own
   *  shade; drawn at full sky light it read as pale blue-grey patches where a
   *  leg passes the hem. The closed body never shows its back. Calibratable. */
  garmentBackShade: 0.5,
  /** The place sun's shadow normal bias (world units, ≈ one shadow texel):
   *  self-shadow acne of the double-sided figure material read as dark
   *  patches on a close white robe, worst on WebGL 2. Calibratable. */
  sunShadowNormalBias: 0.02,
  /** Local fit of the legacy garment builder (scripts/villager/garments.py;
   *  rebuilding public/models/villager.glb applies them). Eases are fractions
   *  of the stature H; blur width in radians; blend reach a share of the way
   *  from the crotch to the hem. Calibratable estimates. */
  garmentFit: {
    /** The short skirt: ease at the girdle, at the hem, and the hem flare. */
    skirtShortEaseTop: 0.004,
    skirtShortEase: 0.008,
    skirtShortFlare: 0.015,
    /** A wrapper tied over the chest: its ease at the top edge. */
    chestWrapEaseTop: 0.005,
    /** A wrapper tied over the chest: its top edge this far under the
     *  shoulder joint (fraction of H; the breast cloth's top, under the
     *  armpits). At chestTop (0.065) the edge mapped onto a woman's upper
     *  breast, ~1 cm over the nipple, and the breasts stood bare above it
     *  (work-order points 1482, 1489). Calibratable. */
    chestWrapTop: 0.045,
    /** A chest wrapper's ring spacing from its top down to the chest bone's
     *  head (fraction of H): the wrapper is cut on the man's body and follows
     *  a woman's breast by its rings alone; 7 cm apart, the cloth between
     *  two rings cut 2-4 cm through the breast. Calibratable. */
    chestWrapBustStep: 0.005,
    /** A chest wrapper on a woman's corners hangs straight down from the
     *  breast this far in front (fraction of H, garments.clear_corners; the
     *  sides and back clear their own section only). 0.05 stood the cloth
     *  off the waist under the bust (work-order point 1482, pass 5); the
     *  section's own slab already keeps it off the inframammary skin.
     *  Calibratable. */
    chestWrapDrape: 0,
    /** A chest wrapper's top edge dips this far (fraction of H) at the sides
     *  under the armpits, smoothly from chestWrapSideFrom to chestWrapSideTo
     *  degrees off the front and back (garments.chest_wrap_column_top): level
     *  all round, the edge ran through the hanging upper arm and the settle
     *  pushed the cloth round the arm into a cushion (work-order point 1482,
     *  pass 5). Calibratable. */
    chestWrapSideDrop: 0.035,
    chestWrapSideFrom: 50,
    chestWrapSideTo: 80,
    /** The long wrapper's weight blur round the ring below the crotch, and how
     *  soon the blend of both thighs is complete (also the flaps' reach). */
    wrapBlurWidth: 1.6,
    wrapBlendReach: 0.3,
    /** The long wrapper's blur width at its hem (rad), blending from
     *  wrapBlurWidth at the crotch: a hem blurred at 1.6 stayed between the
     *  legs and the forward shin stood through its front in a stride (the
     *  pre-1482 hem, blurred 0.9, covered it). Calibratable. */
    wrapHemBlurWidth: 0.9,
    /** A short sleeve's ring: arm radius × scale + ease + step per ring (m). */
    sleeveScale: 1.06,
    sleeveEase: 0.004,
    sleeveEaseStep: 0.002,
    /** A long sleeve (the coat, the gown): where its cuff ends along the
     *  forearm (0 elbow, 1 wrist joint), and its ease from the elbow down (m). */
    longSleeveWrist: 0.92,
    longSleeveEase: 0.007,
    /** The tarboosh: its flat top above the crown (× stature) and the top's
     *  radius as a share of the rim's. */
    tarbooshRise: 0.05,
    tarbooshTopScale: 0.82,
    /** A hugged garment edge (garments.edge_masks: a tube's top ring, a
     *  flap's top at the girdle, a sleeve's cap ring): a vertex standing off
     *  the drawn body by less than this (figure units, ≈ 5 cm) is pulled onto
     *  it; the edge then rides the skin and the clip fit leaves it. */
    edgeHugReach: 0.04,
    /** A flap form's girdle: the band's radial half-thickness (fraction of
     *  stature, ≈ 2.5 mm); its half-height stays 0.008. A round cord of
     *  0.008 stood off the waist as a torus. */
    flapGirdleBand: 0.0015,
    /** A flap form's front flap (garments.front_flap), a trapezoid round the
     *  hips: half-angle at its hem (rad). At π/4 from girdle to hem it was a
     *  flat panel ~±7 cm wide 3-4 cm off the groin, bare beside it from the
     *  front three-quarter. Estimate, calibratable. */
    flapFrontHalfAngle: 0.9,
    /** The front flap's half-angle at the girdle (rad): over the hip bones,
     *  so the groin creases lie under it. Estimate, calibratable. */
    flapFrontHalfAngleTop: 1.2,
    /** The front flap rides both legs alike above the crotch; this share of
     *  that mirror blend is left at its hem. */
    flapHemSymmetry: 0.5,
    /** Round the hips the mirror blend holds within this angle (rad) and
     *  fades out at flapFrontHalfAngleTop: the flap's side edges ride their
     *  own thigh. Estimate, calibratable. */
    flapSymmetryCore: 0.5,
  },
  /** The driven garments' column bones (docs/garment-stage3-plan-1398.md
   *  section 3.5): per leg bone the margin added to its body capsule's
   *  radius, figure units (≈ 5 mm), exported to extras.villager.columns.
   *  Placeholder until the containment test calibrates it. Calibratable. */
  drivenGarments: {
    capsuleMargin: { thigh: 0.004, shin: 0.004, foot: 0.004, toe: 0.004 },
    /** The column driver (render/villagerSkirtDriver.ts, plan sections 3.4 to
     *  3.7; mirrored by scripts/villager/gamepath.py). Angles in degrees,
     *  lengths in pipeline figure units (× the person's scale at run time),
     *  heights relative to the stature H. Calibratable placeholders. */
    driver: {
      /** Outward tilt bound; the ground fallback alone may reach thetaGround. */
      thetaMax: 80,
      thetaGround: 110,
      /** Coarse sample step, the two refinements about the best sample, the bisection resolution. */
      coarseStep: 10,
      refine: [5, 2.5],
      bisect: 0.25,
      /** The ground fallback's candidate step over (thetaMax, thetaGround]. */
      groundStep: 2.5,
      /** Relaxation time constant toward the gravity target (s) and the rate limit (°/s). */
      tau: 0.25,
      omegaMax: 400,
      /** Largest tilt difference between neighbouring columns. */
      neighbourLimit: 60,
      repairRounds: 3,
      /** Stations along a segment, as fractions from its top pivot. */
      stations: [1 / 3, 2 / 3, 1],
      /** Lowest row height over the ground plane. */
      groundClearance: 0.002,
      /** Cloth clearance while no driven form supplies its own (the rank-1 band offset). */
      clearance: 0.006,
      /** Share of the world-down tilt a lower segment hangs toward (revision 2's gravity blend). */
      gravityBlend: 1,
      /** Pelvis profile: crotch below the hips joint, bin height, sample cap and arm-weight cap. */
      crotch: 0.03,
      pelvisBin: 0.02,
      pelvisSamples: 240,
      pelvisArm: 0.2,
      /** The containment test's guard on the pelvis band outside the skinned profile (× the
       *  person's scale): a regression guard, no acceptance threshold (point 1339). Calibratable. */
      pelvisBandTolerance: 0.007,
      /** A frame step above this (s) re-enters solving from the gravity solution. */
      resetDt: 0.25,
      /** A figure moved farther than this in one frame (world units) was placed, not walked: reset. */
      teleport: 1,
    },
  },
  /** Per shell mesh name, a base that replaces garmentShellBase; empty since
   *  the breast cloth returned to its hull-tube builder. Calibratable. */
  garmentShellBaseOverride: {} as Record<string, number>,
  /** How far a body or inner-garment vertex's skin weights may differ from
   *  the covering cloth's (L1: 0 alike, 2 disjoint) and it still counts as
   *  covered: a hand hanging inside a skirt's outline swings out of it and is
   *  never hidden (scripts/villager/mask.py). Calibratable. */
  garmentMaskWeightGap: 1.2,
  /** How far a hidden body vertex may pass through the cloth that hides it
   *  (the penetration report's "cut"): the cloth is drawn where the body
   *  bulges past it, which is what hiding is for, until a limb looks cut off
   *  (figure units, ≈ 2.6 cm). Calibratable. */
  garmentMaskCutTolerance: 0.02,
  /** Every how many poses of the exported clips (and the build pose) the
   *  body's cover mask is checked in, at every body corner, instead of the
   *  build pose alone (scripts/villager/mask.py `motion`; 0: build pose only).
   *  Calibratable. */
  garmentMaskPoseStride: 1,
  /** How near a garment's cloth in the build pose a body vertex not covered
   *  there is still checked over every pose, so skin a garment covers only in
   *  motion is found (figure units, ≈ 10 cm). Calibratable. */
  garmentMaskMotionReach: 0.08,
  /** How deep under a covered body vertex (straight inward) the cover mask
   *  looks for cloth sunk into the body in any pose: such a vertex stays
   *  hidden rather than drawn over that cloth (figure units, ≈ 16 cm: a
   *  kneeling thigh can swallow the cloth 10 cm deep; cloth past a thin limb
   *  found too only keeps a point hidden as in the build pose). Calibratable. */
  garmentMaskSinkReach: 0.12,
  /** How far apart the penetration report samples the cloth between a
   *  garment's vertices (figure units, ≈ 5 cm). Calibratable. */
  garmentFaceSpacing: 0.04,
  /** The longest cloth edge the pipeline leaves in a garment (figure units,
   *  ≈ 4 cm): a longer one is split, so the cloth between two vertices follows
   *  a curved body part instead of cutting it by a chord. Calibratable. */
  garmentEdgeMax: 0.03,
  /** How far outside the drawn body the pipeline settles a garment's
   *  vertices in the build pose at every body corner, innermost layer
   *  (figure units, ≈ 6 mm). Calibratable. */
  garmentSettleClearance: 0.005,
  /** How much farther each layer outward is settled (ornament, hip and head,
   *  torso, shoulder), so an inner garment never settles where an outer one
   *  lies (figure units, ≈ 5 mm). Calibratable. */
  garmentLayerGap: 0.004,
  /** How far an inner garment the build-pose mask leaves uncovered may lie
   *  outside an outer one through its cloth and still be settled under it
   *  (figure units, ≈ 2.6 cm): it is the inner garment drawn over the outer
   *  one; farther off it is another part of the figure. Calibratable. */
  garmentLayerReach: 0.02,
  /** How a settle push spreads over the cloth round the vertex that asked
   *  for it: over this many rings of neighbours, each taking this share of
   *  the ring before (a narrower spread left the cloth lumpy, and its folds
   *  confused the cover mask's inside test). Calibratable. */
  garmentSettleSpreadRings: 5,
  garmentSettleSpreadKeep: 0.7,
  /** Taubin smoothing rounds over the settled cloth between settle passes
   *  (the pushes leave it dented). Calibratable. */
  garmentSettleSmooth: 4,
  /** The clip style (natural-villager-motion step 6; scripts/villager/clips.py
   *  `restyle`), per retargeted clip, rad: the hips' and the chest's MEAN
   *  forward tilt (each keeps its swing; the source walk leans its chest 18°,
   *  the jog 43° with a ±54° twist, the sprint dives 23° at the hips and 52° at
   *  the chest), the chest's twist
   *  against the hips as a share of the source's, the elbow's mean bend (one
   *  offset, so the forearm keeps its swing) held in [elbowMin, elbowMax] —
   *  the source walk bends it 32–41°, the concept asks 15–25° — and the upper
   *  arm brought toward the body; `square` takes a standing clip's
   *  constant turns out and puts its feet side by side. The head keeps its
   *  world turn. Calibratable, read off the clip sheets. */
  clipStyle: {
    walk: { chestTilt: 0.105, elbowMean: 0.35, elbowMin: 0.26, elbowMax: 0.44, armIn: 0.05 },
    jog: { chestTilt: 0.19, chestTwist: 0.25 },
    sprint: { hipsTilt: 0.0, chestTilt: 0.19, chestTwist: 0.37 },
    idle: { square: true, chestTilt: 0.105 },
  },
  /** A run's stance lengthened (scripts/villager/clips.py `restance`): the
   *  source jog keeps each foot down ~11 % of its cycle, so a running child
   *  floats. One smooth retiming plays each stance at 1 − `slow` of its pace
   *  and each flight faster; the hips' rise over their lowest is scaled by
   *  `bounce` (a quicker flight at the old height reads as low gravity), and
   *  a foot the lower hips put under the ground carries there. `flight`
   *  (optional, 1 when absent): the share of the lower foot's height kept
   *  where both feet are off the ground — the trailing heel kicks less high
   *  and the landing foot reaches down sooner (measured 28.10.2026: the jog's
   *  lowest foot rose ~10 cm at mid-flight, a child's flight apex 6.1–6.2 cm
   *  over runFlight.apexMax; 0.7 keeps it at 5.2 cm). Calibratable against
   *  VILLAGER_GLTF.runFlight. */
  gaitStance: {
    jog: { slow: 0.75, bounce: 0.2, flight: 0.7 },
    sprint: { slow: 0.7, bounce: 0.3 },
  } as Record<string, { slow: number; bounce: number; flight?: number }>,
  /** The widest loop seam the clip pipeline closes (rad, the worst bone's
   *  turn between a loop's last frame and its first once cut where they meet
   *  best): beyond it the loop is refused, never smeared over its cycle
   *  (natural-villager-motion step 5). Calibratable. */
  loopSeamMax: 0.35,
  /** The villagers' digging shovel in its own frame (figure units): +y along
   *  the shaft to the handle, the blade at −y with its face toward +z; the
   *  origin is where a one-handed carrier's hand holds it (the primitive
   *  figure's hand). Shared by the game's tool (PlaceLife.tsx) and the clips
   *  the pipeline solves the hands onto. */
  shovel: { top: 0.16, shaftBottom: -0.5, tip: -0.76, shaftRadius: 0.022, bladeWidth: 0.2, bladeThickness: 0.02 },
  /** The authored dig (natural-villager-motion step 7; scripts/villager/
   *  toolclips.py dig_clip). The extra trunk lean the hands may ask for to
   *  reach the shaft is capped at `leanExtraMax` (rad; unbounded it folded
   *  the trunk 0.46–0.74 rad past its keyed lean onto the hands); what they
   *  need beyond it the hips give by sinking `dropPerExtra` figure units per
   *  rad, the knees bending out — their poles `kneeOut` (rad) off straight
   *  ahead. `grip`: where each hand holds the shaft (tool frame, figure
   *  units; the right hand lower, the tool's carry hand) — measured: with the
   *  keyed upper-hand path a lower right hand (−0.06 … −0.12) leaves it short
   *  of the shaft and flips the left elbow, so the hands stay 0.16 apart until
   *  the keys are re-authored. `headOnBlade`: the
   *  share of the head's turn toward the blade. Calibratable, read off the
   *  dig sheets. */
  dig: { leanExtraMax: 0.4, dropPerExtra: 0.5, kneeOut: 0.35, grip: { R: -0.03, L: 0.13 }, headOnBlade: 0.6 },
  /** The hands' shapes (natural-villager-motion step 3; scripts/villager/body.py
   *  hand_shape): per finger the curl (rad) at each of its three joints,
   *  knuckle first, and the thumb's fold across the palm. `grip` closes round
   *  a shaft (the values the closed hand was built with, not a guess);
   *  `point` keeps the index straight and closes the rest; `relax` is the soft
   *  curl of a hand at rest, deeper toward the little finger. Calibratable, read
   *  off verification/villager-body/hands-*.png. */
  handShapes: {
    grip: {
      fingers: { index: [1.15, 1.35, 0.95], middle: [1.15, 1.35, 0.95], ring: [1.15, 1.35, 0.95], pinky: [1.15, 1.35, 0.95] },
      thumb: [0.55, 0.6, 0.5],
    },
    point: {
      fingers: { index: [0.05, 0.05, 0.0], middle: [1.2, 1.4, 0.95], ring: [1.25, 1.4, 0.95], pinky: [1.3, 1.4, 0.95] },
      thumb: [0.5, 0.55, 0.45],
    },
    relax: {
      fingers: { index: [0.18, 0.25, 0.15], middle: [0.26, 0.32, 0.2], ring: [0.32, 0.38, 0.24], pinky: [0.38, 0.44, 0.28] },
      thumb: [0.15, 0.15, 0.1],
    },
  },
} as const

/**
 * How the glTF villager (medium and high presets) is driven at run time
 * (work-order "glTF villager body"). Figure units, seconds. CALIBRATABLE
 * educated guesses, read off the frame sheets.
 */
export const VILLAGER_GLTF = {
  /** The shoulder (clavicle) bone's turn a gait clip keeps, as a share of the
   *  retargeted source's (0: the body file's rest), per clip; the upper arm
   *  keeps its world turn, so the swing is unchanged. Measured 02.11.2026: the
   *  source clips turn the shoulder 30–38° throughout the cycle, carrying the
   *  upper-arm joint 6–7.5 cm back and 2 cm up against the chest; the cap
   *  skinned to the upper arm went with it and stood behind the back as a
   *  hard-cornered slab in side and rear-3/4 views. A clip left out keeps its
   *  shoulders. Calibratable. */
  clipShoulderKeep: { walk: 0, jog: 0, sprint: 0, carry: 0 } as Readonly<Record<string, number>>,
  /** How much of the adult man's build morph a build of ±1 gets, by age. */
  buildByAge: { child: 0.5, youth: 0.8, adult: 1, elder: 0.9 },
  /** The walk turns into the jog around this ground speed, per unit of leg
   *  (figure units per second at the basis body's leg length; a child's
   *  shorter leg reaches it at a lower speed). Set where the walk's stride
   *  reaches strideMax (its natural speed ≈ 0.83 × strideMax²): above it a walk
   *  could only over-reach. Calibratable. */
  jogThreshold: 1.8,
  /** Half-width of the band walk and jog cross-fade over, same units. */
  jogBand: 0.35,
  /** The jog turns into the sprint here, same units: the band's lower edge
   *  (threshold − band) sits above the tag game's top pace — a fresh runner at
   *  `sprintSpeed × runnerBoost` on a child figure (`CHILD_FIGURE_SCALE`) runs
   *  ≈ 7.2–7.5 per unit of leg — so every running villager jogs and the sprint
   *  is the clip of a real dash only (natural-villager-motion step 5).
   *  Calibratable. */
  sprintThreshold: 7.9,
  /** Half-width of the band jog and sprint cross-fade over, same units.
   *  Narrow so the band's top stays below ≈ 8.2 per unit of leg, past which
   *  the pure sprint's held toe slides beyond the no-slide limit at 120 Hz
   *  (male youth, measured 15.10.2026; OPEN: the hold's contact onboarding). */
  sprintBand: 0.25,
  /** How the jog's stride follows its pace (as strideExponent/Min/Max for the
   *  walk and sprint): the jog clip covers a long stride at its natural speed
   *  (≈ 4.5 per unit of leg), so slower jogs shorten it more and keep their
   *  cadence. Calibratable. */
  jogStride: { exponent: 0.8, min: 0.4, max: 1.08 },
  /** The sprint's stride rule, same meaning: its stance lengthened
   *  (VILLAGER_ASSET.gaitStance) lowers its natural speed, and a stride grown
   *  past `max` would carry the planted foot beyond the leg's reach.
   *  Calibratable. */
  sprintStride: { exponent: 0.5, min: 0.75, max: 1.0 },
  /** The runs' stance foot grounded on every build (villagerClipPose.ts
   *  clipGaitPose): through its blended stance the ankle is lowered by the
   *  foot's lowest contact, eased in over `easeIn` of the stance after the
   *  landing and out over `easeOut` before the lift. Replaces the walk share
   *  the runs kept blended in (point 1420), whose stretched stride slid the
   *  planted foot at a fresh runner's dash. Calibratable. */
  runGround: { easeIn: 0.05, easeOut: 0.15 },
  /** Bounds on a running child's flight (the run reads grounded): the share
   *  of the gait cycle with both feet off the ground, and the lowest sole
   *  contact's highest point over it (m, world). Calibratable. */
  runFlight: { airborneMax: 0.4, apexMax: 0.06 },
  /** Body safety net (design.md clothing rule): no vertex of the chest front
   *  or of a child's pelvis midline may peak sharper than this — its offset above
   *  its neighbours' mean along the normal, over their mean edge length. The
   *  asset's breast apex measures ≈ 0.40 (a nipple-like point) against ≈ 0.21
   *  on the men's chest; the clamp only pulls such a point inward, so no dress
   *  layer can newly intersect. Calibratable. */
  trunkPeakSharpnessMax: 0.22,
  /** A gait's stride grows with pace as speed^exponent over its natural
   *  speed (the rest is cadence), bounded so the leg never over-reaches. */
  strideExponent: 0.5,
  strideMin: 0.75,
  strideMax: 1.35,
  /** How far (person units per unit of leg) a held foot may fall behind the
   *  clip's own foot before it lets go and is planted afresh — a teleport or a
   *  shove too long to step through. Calibratable. */
  plantRelease: 0.18,
  /** Share of the gait cycle over which a lifted foot's hold correction
   *  fades back onto the clip's own foot (a shoved or turned foot eases home
   *  in its swing, never jumps). Calibratable. */
  plantFadeCycle: 0.15,
  /** Share of the gait cycle over which a rolling foot's leg blends from
   *  the pose drawn on one pivot into the next pivot's, or off its toes into
   *  the clip's swing (villagerClipPose.ts `LiftOff`). Calibratable. */
  liftOffBlendCycle: 0.15,
  /** How high (multiples of the touch height) a held sole contact rises
   *  before it lets go; its share of the foot's hold fades from `plantFirm` touch up
   *  to here. A heel rolling off over a planted ball carries its own miss,
   *  and dropped within one frame it shifted the held ball by a third of the
   *  difference (0.0044 per 60 Hz frame mid walk↔jog band, measured
   *  15.10.2026). Calibratable. */
  plantLetGo: 2,
  /** How high (person units per unit of leg) the roll may lift a held
   *  foot's lowest held contact off the ground before the hold lets go: in
   *  a sharp curve the outer trailing foot's hold falls behind the hip
   *  before the walk's support ends, and lifted on toward hip height it was
   *  flung up to 0.6 m while still held (0.70 per leg). At 0.3 its let-go
   *  turns at most 29.1 rad/s (25.2 at the slower pace); a straight walk's
   *  toe-off lifts it up to 0.30. Lower, a walk started or resumed in a
   *  2.8 rad/s curve bent its knee faster than the clip (0.2: 1.15x).
   *  Calibratable. */
  plantDragLetGo: 0.3,
  /** Up to which height (multiples of the touch height) a held sole contact
   *  is held firm. At 0.6 a heel caught at the touch height was held at four
   *  fifths while its clip still swung it forward, and snapped onto its hold
   *  once firm (foot 2.8x the clip's fastest turn at 144 Hz, 3.9x at 240 Hz,
   *  measured 25.11.2026). Calibratable. */
  plantFirm: 1,
  /** The walk's heel strike (villagerClipPose.ts `heelBrake`): the clip
   *  still swings its heel forward ~2 m/s as it touches down and the hold
   *  stopped it within a frame. Over `heelBrakeCycle` of the cycle (at most
   *  from the swing's middle), the heel plays its own path re-timed to arrive
   *  with no speed `heelBrakeLead` of the cycle before it touches down on
   *  this body (`heelTouch`), at the spot the clip reaches `heelLandAt` past
   *  that touch. Not taken by then, the re-timing fades out over
   *  `heelBrakeHold`. At 0.12 / 0.0083 / 0.006 the heel comes into its catch
   *  at under 6 % of its swing's pace, straight, turning and in the walk-jog
   *  band (the dead stop 74 %), loses at most 0.39 of it in a 60 Hz frame and
   *  lands within 1.8 cm per leg of the clip's touch; a landing offset of
   *  0.0083 and up lands 2-2.4 cm past it, a lead of 0.005 leaves 8 %; 0.15
   *  and up breaks the stop/resume knee cases of gltfClipLayers.test.ts
   *  (measured 25.11.2026). Calibratable. */
  heelBrakeCycle: 0.12,
  heelBrakeLead: 0.0083,
  heelLandAt: 0.006,
  heelBrakeHold: 0.06,
  /** A heel strike's brake whose start a pace change moved past the foot
   *  between two frames begins where the foot stands, if at least this share
   *  of its length is left to ease the heel to rest (less, the heel would
   *  swing faster than the clip to reach its spot in time); with less left,
   *  a frame that walked from before its start (a hitch) runs it from its
   *  own start. Calibratable. */
  heelBrakeLate: 0.5,
  /** A frame walking more than `heelBrakeHitch` times the last frame's share
   *  of the cycle (and more than `heelBrakeHitchFloor` of the heel strike's
   *  brake) is a hitch (villagerClipPose.ts `heelBrake`): the brake takes
   *  only that much of it, even when the frame crosses the whole brake
   *  window, and runs on its own clock in the following frames. The heel
   *  spends a drawn step at rest before it takes the new hold.
   *  Calibratable. */
  heelBrakeHitch: 2,
  heelBrakeHitchFloor: 0.25,
  /** The heel strike's brake re-times the whole blended heel in the walk-jog
   *  band down to this share of the walk, fading out below it toward the
   *  pure jog (which has no brake: the runs land their heel moving). Re-timed
   *  by the walk's share alone, a heel at the walk's share 0.16 still lost
   *  0.43 of its swing's pace in its catch frame (measured 25.11.2026).
   *  Calibratable. */
  heelBrakeWalk: 0.1,
  /** The turn the heel strike's brake carries its target along
   *  (villagerClipPose.ts `heelBrake`): averaged over this share of the cycle
   *  walked, each frame's turn counted up to `heelBrakeTurnMax` rad a cycle
   *  (2.8 rad/s at a 0.6-per-leg stroll is ~4 rad a cycle). Calibratable. */
  heelBrakeTurnCycle: 0.05,
  /** From this share of the heel strike's brake on, the spot its heel comes
   *  to rest on is kept in the world (villagerClipPose.ts `heelBrake`):
   *  followed to the end, a pace changing then moved the resting heel by the
   *  stride's warp (0.19 of its swing's pace into its catch); kept from the
   *  start, a walk taken up again landed short of its quickening clip and
   *  passed the resume knee bounds (0.26 against 0.25, measured 25.11.2026).
   *  Calibratable. */
  heelBrakeFreeze: 0.8,
  /** The share of the heel strike's brake each foot's first landing after a
   *  start or a resume takes (gltfClipLayers.ts `applyClipLayers`; every
   *  later strike takes it whole). Unbraked, that heel stopped from 2.7-3.2
   *  m/s in one frame. The start's swing off the stand comes in faster
   *  than the clip's, and the brake's re-timed path straightens the gait's
   *  own knee by 0.277 rad a frame into that landing turning +2.8 rad/s
   *  (the walk's own range there 0.276) and the drawn knee by 0.202
   *  straight (0.197): at 0.9 it is 0.194 straight and 0.271 at +2.8, the
   *  heel comes in at 0.12 of its swing's peak pace (unbraked 0.95), loses
   *  at most 0.34 of it in a frame (0.94) and moves under 2 mm on the
   *  ground once down (measured 30.11.2026). Calibratable. */
  startHeelBrake: 0.9,
  /** Steps across the walk-jog band the heel strike reads its touch at
   *  (villagerClipPose.ts `heelTouch`): the touch moves by up to 0.019 of
   *  the cycle between two of the ground's 8 levels. Calibratable. */
  heelTouchLevels: 32,
  heelBrakeTurnMax: 2 * Math.PI,
  /** The stance foot on the ground (villagerClipPose.ts `gaitFootGround`):
   *  the blended gait's stance is read over `groundSamples` phases, at
   *  `groundLevels` steps across each cross-fade band (interpolated between).
   *  Calibratable. */
  groundSamples: 24,
  groundLevels: 8,
  /** The walk's planted foot (villagerClipPose.ts `clipGaitPose`): it lies
   *  flat on the ground (ankle at its rest height, no pitch or roll) over
   *  this share of its blended stance, from loading response to heel-off,
   *  easing in and out over `footFlatBlend` of the stance on either side.
   *  The retargeted walk clip carries its heel 1.5 cm up through mid-stance,
   *  which never read as a planted foot. Weighted by the walk's share (a run
   *  lands on its forefoot). Calibratable. */
  footFlatFrom: 0.12,
  footFlatTo: 0.62,
  footFlatBlend: 0.1,
  /** Where the flat foot hands its pivot from its held heel to its held
   *  ball (share of the stance; the foot lies flat there, so the hand-over
   *  moves nothing). Calibratable. */
  footPivotSwitch: 0.4,
  /** Share of the gait cycle over which a foot that no longer lies flat lets
   *  go of the heading it kept (villagerClipPose.ts). Let go with the flat
   *  share, a foot in a 3.5 rad/s curve swung its stance's turn round at up
   *  to 61 rad/s; at 0.2 at most 23 rad/s, mostly in the air (measured
   *  25.11.2026). 0.15-0.22 keep the start/stop knee cases of
   *  gltfClipLayers.test.ts within their bounds, 0.25 and 0.35 do not.
   *  Calibratable. */
  footHeadingRelease: 0.2,
  /** Share of a rolling foot's pitch its toes lift their tip by while the
   *  foot rolls over its ball (villagerClipPose.ts `heelOff`). Calibratable. */
  toeLift: 0.3,
  /** Share of the gait cycle over which the toes, lying flat at toe-off,
   *  let go of the ground at the fastest (villagerClipPose.ts). Calibratable. */
  toeReleaseCycle: 0.1,
  /** How far (rad) short of leg and foot in one line a rolling foot's
   *  pitch levels off, eased in over twice that, so the roll tends to that
   *  line without its pitch snapping onto it (villagerClipPose.ts `heelOff`).
   *  Calibratable. */
  rollSoftPitch: 0.3,
  /** The most (rad) a rolling foot that keeps its heading pitches on past
   *  its roll to keep the ankle on the leg's reach (villagerClipPose.ts
   *  `heelOff`); beyond it the foot is near upright off its pivot and the
   *  ankle is pulled in instead. Calibratable. */
  rollKeepPitchMax: 0.6,
  /** The band (rad) below G.rollKeepPitchMax over which that further pitch
   *  fades out: dropped whole at the limit, the foot's pitch and ankle
   *  jumped as the pitch asked for crossed it. Calibratable. */
  rollKeepPitchFade: 0.2,
  /** How far (share of its reach circle) a rolling foot's ankle may miss the
   *  leg's reach before the further pitch toward it has faded out
   *  (villagerClipPose.ts `heelOff`). Calibratable. */
  rollKeepMissFade: 0.5,
  /** Share of the cycle over which the walk eases a sole contact onto the
   *  ground after its authored touch and off it before its authored lift
   *  (the retargeted clip lifts its trailing ball and toe early).
   *  Calibratable. */
  supportEase: 0.06,
  /** The walk's share (gaitWeights) from which a walk with no planted foot
   *  standing settles onto its lower sole (a run's flight stays). Calibratable. */
  soleSettleWalk: 0.9,
  /** How far (person units per unit of leg) the lower heel or ball of a walk
   *  may stay above the ground after the leg solve before the walk lowers its
   *  hips onto it (villagerClipPose.ts, a jog's stride coming back to the
   *  walk). Calibratable. */
  walkSoleReach: 0.012,
  /** How far below the ground a flat foot's sole contact model may lie
   *  before the flat ankle is raised (person units per unit of leg): the
   *  contacts scale with the leg, the drawn foot does not quite. Calibratable. */
  flatContactSink: 0.004,
  /** The pelvis under a warped stride (natural-villager-motion steps 5 and 10):
   *  it drops just as far as both legs need to reach their feet, each leg
   *  reaching at most `legReach` of its full length, and at most
   *  `pelvisDropMax` per unit of leg. Calibratable. */
  legReach: 0.995,
  pelvisDropMax: 0.08,
  /** The walk's own pelvis drop (same units): as far as a foot in its
   *  stance needs to reach its planted spot, at most `walkDropMax` — the
   *  double support's low point of a real walk, a few cm, never the runs'
   *  toe-off reach — fading out over the last `walkDropFade` of the stance
   *  (a share of it). Calibratable. */
  walkDropMax: 0.05,
  walkDropFade: 0.3,
  /** Starting or stopping, each foot steps between the stand and the gait
   *  (gltfClipLayers.ts `settleFeet`), lifted at mid-step by this share of
   *  the ground it covers. Calibratable. */
  settleStepLift: 0.35,
  /** Stopping, the share of each step's start and end over which the foot
   *  only rises and sets down, above its spots (below 0.5). Calibratable. */
  settleStepSetDown: 0.15,
  /** Stopping, the share of a leg's length short of its full reach from
   *  which the settling leg's reach eases in (at most, mid-settle; none at
   *  the gait or the stand). Calibratable. */
  settleSoftReach: 0.06,
  /** Stopping, a foot landed on the stand holds its spot while the body
   *  drifts and steps the miss over (lifted as above) over this last share
   *  of the legs' share of the gait. Calibratable. */
  settleRestep: 0.45,
  /** Stopping, the seconds each foot's settling step takes: the legs leave
   *  the gait over two of them however fast the walk itself fades
   *  (`walkFadeRate`), so a step swings about as fast as the walk clip's own
   *  (at 0.1 s a step, the knee snapped). Calibratable. */
  settleStepSeconds: 0.4,
  /** Starting from the stand, how far into its swing the foot that steps
   *  first is as the gait takes the legs (0 its lift-off … 1 its landing;
   *  the other foot then stands short of mid-stance under the body). Calibratable. */
  startSwingShare: 0.65,
  /** Starting, a foot swinging off the stand is lifted by G.settleStepLift
   *  of the stand's miss times the swing's sine to this power (1 lifted the
   *  knee fastest at once, higher skimmed the ground). Calibratable. */
  startLiftPower: 1.5,
  /** A start resumed from a begun stop keeps a foot's soft reach while the
   *  walk weight is short of this share's inverse (released over the last
   *  1/20 of it, point 1586). Calibratable. */
  resumeSoftRelease: 20,
  /** A walk resumed mid-stop releases the stop's held legs over these seconds
   *  (smoothstep; released with the legs' weight, the hold ended by a jump at
   *  full weight: point 1587). Calibratable. */
  resumeHoldSeconds: 0.45,
  /** Starting, the seconds over which a foot still on the stand takes up the
   *  walk clip's roll off its heel once the legs are on the walk (held flat
   *  through the blend, it then left the stand by a jump). Calibratable. */
  startRollSeconds: 0.15,
  /** Standing (the walk weight still 0) while the body moves, as in the
   *  frames before a start's walk weight rises or under a jostle: the
   *  stand's feet stay where they stood, out to this miss (figure units)
   *  and this turn (rad) off the body's own stand, past which they are
   *  carried along; once the body no longer moves they are drawn back onto
   *  its stand at `standHoldSettle` (units/s; the turn in proportion), never
   *  a step. Calibratable. */
  standHoldReach: 0.05,
  standHoldTurn: 0.35,
  standHoldSettle: 0.15,
  /** Seconds a change of activity (walk ↔ dig ↔ carry ↔ kneel) blends over. */
  transitionSeconds: 0.35,
  /** The dig's share from which the left hand is drawn onto the shovel's shaft,
   *  wholly there at 1: below it the hold lies about half a turn from the hand
   *  (3 rad at 0.3, 2.2 at 0.5). Calibratable. */
  shaftTakeFrom: 0.3,
  /** Where the hair is painted on the glTF head, as shares of chin → crown
   *  (brow, and the nape behind the ears) and of the head's depth back → front
   *  (what counts as behind). The body carries no hair mesh. Calibratable. */
  hair: { brow: 0.62, nape: 0.3, back: 0.38 },
} as const

/** The caught child's slump on the glTF body (natural-villager-motion step 16):
 *  trunk lean over the three spine segments, clavicle protraction and drop,
 *  head bow (rad), the weight's shift over one leg (per unit of leg) with the
 *  pelvis's tilt (rad), and the settle in and out (s). */
export interface CaughtSlumpConfig {
  trunk: number
  shoulderForward: number
  shoulderDrop: number
  headBow: number
  weightShift: number
  pelvisTilt: number
  settleSeconds: number
}

/** The tag chaser on the glTF body (natural-villager-motion step 15); see
 *  `VILLAGER_POSE.tagChaser` for the units. */
export interface ChaserBodyConfig {
  leanMax: number
  prepareDistance: number
  prepareElevation: number
  /** The readied arms' bearing off straight ahead, outward (rad). */
  prepareOut: number
  prepareReach: number
  prepareProtraction: number
  prepareSeconds: number
  reachElevation: number
  reachProtraction: number
  /** The least of the straight arm a reaching hand is held out at. */
  reachMin: number
  reachMax: number
}

/** The lining under a chest garment's hem (render/villagerFigureBody.ts
 *  lineCoveredSkin): the front of the trunk this far (fraction of the stature)
 *  below the cloth's own edge is lined too, as the hem stands well off the
 *  body there. Kept out of VILLAGER_ASSET, which keys the pipeline's garment
 *  fit. Calibratable. */
export const VILLAGER_LINING = { chestHem: 0.012 }

/**
 * The glTF villager's runtime pose on top of its clips (natural-villager-motion
 * steps 9–11). Calibratable, read off the runtime sheets.
 */
export const VILLAGER_POSE = {
  /** How a trunk lean or turn (rad) is shared over the three spine segments,
   *  pelvis up; the hips take none (no leg is re-solved under them). Sum 1, no
   *  bone above 0.35 (step 9). */
  leanShares: { spine: 0.35, spine1: 0.33, chest: 0.32 },
  // Natural-villager-motion step 16, calibratable estimates: a brake and
  // settle into a planted hold — `trunk` (rad) over spine/spine1/chest only
  // (hips 0), clavicles `shoulderForward` and `shoulderDrop` (rad, at the ends
  // of `shoulders`), the head bowed `headBow` (rad) by the gaze on the ground
  // ahead; eased in and out over `settleSeconds`. Read at 12 m at the river
  // bank: a bow of 0.35 hardly showed; the head and the shoulders carry it, the
  // trunk stays near upright (at most 0.15).
  // The weight stands on the left leg: the pelvis `weightShift` (figure units
  // per unit of leg) over it and tilted `pelvisTilt` (rad) down to the other
  // side, whose knee softens by it; both feet stay where they stand.
  caughtSlump: { trunk: 0.145, shoulderForward: 0.3, shoulderDrop: 0.12, headBow: 0.65, weightShift: 0.05, pelvisTilt: 0.12, settleSeconds: 0.3 },
  /** The step turn (natural-villager-motion step 12, render/stepTurn.ts):
   *  turning on the spot, one foot after the other is lifted, turned and set
   *  down at the heading the body will have by then, the other standing still.
   *  Calibratable estimates. `seconds` a step takes, shortened (never below
   *  `minSeconds`) so the body turns at most `headingMax` (rad) meanwhile;
   *  `footMax` the most one step turns its foot (rad); `trigger` the miss
   *  (rad, the foot's heading against the body's at the landing) a step sets
   *  out at, above a lingering walker's sway of 0.35; `settle` the miss (rad)
   *  a body still for `stillSeconds` steps out, and `settleReach` the same
   *  for the foot's place (figure units, no less than `standHoldReach`); `lead` how far ahead of a body
   *  turning at 1 rad/s or more the foot is set (rad); `twistMax` the turn
   *  (rad) past which a planted foot turns about its ball; `rateSmoothing`
   *  the turn rate's time constant (s). The lift is `liftShare` of the ground
   *  the foot's ball covers, `liftMin` … `liftMax` (figure units), the toes
   *  hanging by up to `toeDown` (rad), both rising and falling as the step's
   *  sine to `liftPower` (higher keeps the foot low longer); over `setDown` of the step at either
   *  end the foot only rises or sets down. A yaw set at once by more than
   *  `placedTurn` (rad) is a placement: the feet go with the body. Of a
   *  foot's turn off its leg the thigh takes `thighShare`, the shin the rest. */
  stepTurn: {
    seconds: 0.25,
    minSeconds: 0.18,
    headingMax: Math.PI / 4,
    footMax: Math.PI / 2,
    trigger: 0.4,
    settle: 0.12,
    settleReach: 0.051,
    stillSeconds: 0.3,
    lead: 0.17,
    twistMax: 1.05,
    rateSmoothing: 0.05,
    liftShare: 0.35,
    liftMin: 0.012,
    liftMax: 0.03,
    toeDown: 0.25,
    liftPower: 2.5,
    setDown: 0.1,
    placedTurn: Math.PI / 4,
    thighShare: 0.7,
  },
  /** Walking a curve (natural-villager-motion step 12): the spine's roll into
   *  it, `perRate` rad per (rad/s turned · figure unit/s walked), at most `max`
   *  (rad), eased over `seconds`. The inner foot's stride is shortened by
   *  `insideStride` of what its smaller circle asks, to no less than
   *  `insideStrideMin` of the straight one, eased over `strideCycle` of the
   *  cycle walked while that foot swings. Calibratable estimates. */
  curve: { perRate: 0.05, max: 0.105, seconds: 0.15, insideStride: 1, insideStrideMin: 0.6, strideCycle: 0.25 },
  // Natural-villager-motion step 15, calibratable estimates. The run's own
  // lean, capped (rad); inside `prepareDistance` (m, beyond the commit
  // distance, so the pre-aim never delays a grab) one arm blends into a
  // bent-elbow preparation — aimed `prepareElevation` (rad, below the
  // horizontal), its hand at `prepareReach` of the straight arm, the
  // clavicle forward `prepareProtraction` — over `prepareSeconds` (never
  // faster than `VILLAGER_GLTF.transitionSeconds`, the clip's arm hand-over:
  // `readySeconds` in tagGame.ts); the grab
  // then reaches `reachElevation` off the horizontal at shoulder height
  // with the clavicle forward `reachProtraction` (rad), the hand solved onto
  // the quarry's surface up to `reachMax` of the straight arm.
  tagChaser: {
    leanMax: 0.12,
    prepareDistance: 3.2,
    prepareElevation: -0.55,
    prepareOut: 0.1,
    prepareReach: 0.7,
    prepareProtraction: 0.1,
    prepareSeconds: 0.25,
    reachElevation: 0,
    reachProtraction: 0.22,
    reachMin: 0.5,
    reachMax: 1.6,
  },
  /** The gaze (step 9): the head held on a target (by default the horizon
   *  along the heading). `chestYaw`: the chest's share of a turn toward the
   *  target; of the rest the neck takes `neck`, the head the remainder.
   *  Limits relative to the heading (rad): yaw ±`yawMax`, pitch `pitchDown`
   *  below … `pitchUp` above. `seconds`: the damping's time constant.
   *  `headLoad`: the limits' share kept under a head load. `headLead`: how far
   *  at most (rad) the head leads a turn toward the heading it is bound for. */
  gaze: { chestYaw: 0.25, neck: 0.4, yawMax: 1.22, pitchUp: 0.52, pitchDown: 0.7, seconds: 0.18, headLoad: 0.5, headLead: 0.9 },
  /** Point and indication on the skinned body. The arm waits in seconds, then
   *  raises with the gesture blend. Clavicle protraction and elbow bend in rad. */
  point: { gazeLead: 0.15, protraction: 0.1, elbowBend: 0.08 },
  /** The beckon on the skinned body: how far out the hand stands along the
   *  arm's line, as a share of the drawn arm, with the arm held out and with it
   *  drawn in at the top of a scoop; the arm's pitch (rad, -pi/2 level, below
   *  it raised); the hand's pitch at both ends (rad, `HandPose`: the palm-down
   *  scoop); and where the elbow points (chest frame, the left arm's; the
   *  right mirrors x). Calibratable. */
  beckon: { reachOut: 0.92, reachIn: 0.6, arm: -1.9, handOut: 0.45, handIn: -1.1, elbow: [0.45, -1, 0.1] },
  /** The refusal on the skinned body: both hands held up this share of the
   *  drawn arm out at the arms' pitch, the palms forward by the hands' pitch,
   *  the elbows down (all as for the beckon). `yawMax` (rad) is how far round
   *  the palms turn toward somebody off to the side: near 80 deg the far
   *  wrist's turn passes half a circle and the hand flips over. Calibratable. */
  refuse: { reach: 0.72, arm: -2.1, hand: 1.35, elbow: [0.5, -1, 0], yawMax: 1 },
  /** Downward component of the bank tap's elbow pole per unit outward. */
  tapElbowDown: 0.25,
  /** How far out from the flank (m, figure frame) the steadying hand swings
   *  a head load it lifts from the hip, at mid-lift — calibratable: enough to
   *  clear the shoulder, little enough to read as a lift, not a heave. */
  headLiftOut: 0.12,
  /** Seconds an arm eases from what it drew into a head-load lift, and out of
   *  one into its gesture, contact or clips — calibratable: long enough that
   *  a hand given back from the crown to a raised gesture never jumps
   *  (~0.5 m), short enough that the lift still starts at once. */
  headLiftHandOver: 0.7,
  /** The pick-ups (step 17): how much further than its clip the pelvis sinks
   *  at the object (share of the leg), so the knees take the bend before the
   *  back does. Calibratable, read off the runtime sheet: a table's height
   *  asks for soft knees, the ground for a squat. */
  pickUp: { sink: { table: 0.05, ground: 0.12 } },
  /** The carrying poses (step 18), one entry per load, added over the walk and
   *  the stand by the load's eased weight; 1 or 0 leaves the unloaded walk.
   *  Every value a CALIBRATABLE estimate, read off the runtime strip.
   *  `stride`: the step's length as a share of the unloaded one (the cadence
   *  makes up the rest). `bob`, `sway`: the share kept of the pelvis' rise over
   *  its lowest place, and of its way from side to side. A small `bob` keeps the
   *  pelvis low and bends the standing knee: 0.4 read as a crouch.
   *  `trunkSwing`: the share kept of the chest's turning and tilting against
   *  the stand. `lean` (rad, + forward) and `roll` (rad, + to the right): the
   *  trunk against the load. `shoulderLeft`, `shoulderRight` (rad, + up): the
   *  clavicles under it. */
  carry: {
    handJar: { stride: 0.97, bob: 1, sway: 1, trunkSwing: 1, lean: 0, roll: 0.09, shoulderLeft: -0.1, shoulderRight: 0.04 },
    headLoad: { stride: 0.9, bob: 0.75, sway: 0.6, trunkSwing: 0.4, lean: -0.08, roll: 0, shoulderLeft: 0, shoulderRight: 0 },
    shovel: { stride: 1, bob: 1, sway: 1, trunkSwing: 1, lean: 0.05, roll: -0.06, shoulderLeft: -0.04, shoulderRight: 0.1 },
  },
  /** The arm a hand jar hangs from: `swing` the share of the walk's swing it
   *  keeps, `elbow` its bend (rad), `out` how far it hangs out from plumb so
   *  the jar clears the thigh (rad). Calibratable. */
  carryArm: { swing: 0.2, elbow: 0.16, out: 0.1 },
  /** Time constant (s) the lowest place of the pelvis under a load is let up
   *  over, several strides: `carry.bob` damps the rise over it. Calibratable. */
  carryLowSeconds: 4,
  /** The corrective leg solve (step 10): it runs only where the leg's target
   *  misses the clip's own ankle by more than this (person units per unit of
   *  leg). The concept's ~2 mm would leave a held foot up to 2 mm off its hold
   *  against the 1 mm the held-foot test allows; the solve keeps the clip's
   *  own hinge and twist, so it needs no dead zone to keep the clip's leg and
   *  this is 0.5 mm. The knee bends toward the clip's own knee until the leg
   *  is this straight (the knee's offset off the hip–ankle line, person units
   *  per unit of leg), toward straight ahead below it. */
  legCorrectMin: 0.0005,
  /** The posable clavicles (step 11): a pose's protraction (rad, the
   *  shoulder forward) and elevation (rad, up; negative drops it) per side,
   *  added after the clip, clamped to these ranges — the ones the garment
   *  penetration gate measures (scripts/villager/penetration.py, clip
   *  `shoulders`). Calibratable. */
  shoulders: { protractionMax: 0.3, elevationMax: 0.2, dropMax: 0.12 },
  /** The most the distributed trunk may lean (rad, the whole over its three
   *  segments, each its share) to bring a contact into reach. A bend shared
   *  over three pivots carries the shoulder less far than the same angle at
   *  the lowest one: the runtime point subject's hand needed 0.55–0.6 rad
   *  distributed where one joint needed 0.5 (measured 18.10.2026), so the
   *  one-joint CONTACT_LEAN_MAX (0.5) is too short here. Calibratable. */
  contactLeanMax: 1.2,
  /** The knee's offset off the hip–ankle line (person units per unit of leg)
   *  below which the corrective solve bends it toward straight ahead instead of
   *  the clip's own knee (`legCorrectMin`). Calibratable. */
  kneePoleMin: 0.01,
  /** Past the straight arm, the share of its length over which a hand reached
   *  further passes from the arm's own reach onto its target. Calibratable. */
  overReachEase: 0.15,
  /** The largest shortfall (figure units) the lean may make up; a hand further
   *  out than this was a gesture, not a contact, and keeps its direction. */
  contactLeanReach: 0.18,
  /** The least shortfall (figure units) a deeper crouch must make up, short of
   *  reach, to be taken over a shallower one. Calibratable. */
  crouchGainMin: 0.02,
  /** How far above the ground a sole contact takes hold (person units).
   *  Calibratable. */
  plantTouch: 0.02,
  /** The landing foot's step lengths while its pace is taken off, as shares of
   *  its fastest step so far. `dropMax`: how much shorter one step may be than
   *  the last. `brake`: how much shorter each step gets toward the landing,
   *  `brakeOnset` (per `heelBrakeCycle`) how fast that sets in. `touchPace`:
   *  the step left at the touch, for a landing held to a least duration and for
   *  any other. `speedStep`: the change of the ground speed within one frame, as
   *  a share of it, taken as a change of pace. Calibratable. */
  landing: { dropMax: 0.3, brake: 0.25, brakeOnset: 8, touchPace: { timed: 0.24, free: 0.075 }, speedStep: 0.02 },
  /** Where a reached left hand's elbow points by default (chest frame, a
   *  direction; the right arm's mirrors x): out, down and back. Calibratable. */
  elbowDefault: [0.5, -0.4, -1],
  /** A palm's roll on a load: the roll (rad) a steadying hand on a head load
   *  needs, and the share of a roll the forearm takes, the wrist the rest.
   *  Calibratable. */
  palmRoll: { center: 2.5, forearmShare: 0.5 },
  /** An indication: the trunk's lean in (rad), and the share of the gesture's
   *  own length its arm sweeps out to the aim over. Calibratable. */
  indicate: { lean: 0.03, sweep: 0.6 },
  /** The jar fill's course, as shares of its length: where the dip is all the
   *  way down, and where he comes up again. Calibratable. */
  fill: { down: 0.255, up: 0.76 },
} as const

// Dev hook for the headless verification (the village-walk tolerances).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).__villagerMotion = VILLAGER_MOTION
}

/**
 * Frame-rate targets of the Shift+F8 preset diagnosis, judged per scene on the
 * measured per-frame cost (the larger of CPU and GPU time), never on the
 * refresh-capped wall clock. Medium and high are the user's targets of
 * 09.12.2026; low's "mostly above 30, rarely below 20 fps" (Gen-8 PC, point
 * 1632) is read as the two shares below — CALIBRATABLE educated guesses.
 * `maxDropsBelow10` / `maxDropsBelow5` count frames slower than 100 / 200 ms;
 * null means the preset sets no hitch limit.
 */
export const DIAGNOSIS_FPS_TARGETS = {
  low: { aboveFps: 30, minAboveShare: 0.5, belowFps: 20, maxBelowShare: 0.05, maxDropsBelow10: null, maxDropsBelow5: null },
  medium: { aboveFps: 100, minAboveShare: 0.9, belowFps: 60, maxBelowShare: 0.01, maxDropsBelow10: 0, maxDropsBelow5: 0 },
  high: { aboveFps: 60, minAboveShare: 0.9, belowFps: 30, maxBelowShare: 0.01, maxDropsBelow10: 1, maxDropsBelow5: 0 },
} as const satisfies Record<'low' | 'medium' | 'high', {
  aboveFps: number; minAboveShare: number; belowFps: number; maxBelowShare: number
  maxDropsBelow10: number | null; maxDropsBelow5: number | null
}>

/** The fps levels every diagnosis row and summary line reports its frame
 *  shares against: above / below / drops below these frame rates. */
export const DIAGNOSIS_FPS_LEVELS = { above: [100, 60, 30], below: [60, 30, 20], drops: [10, 5] } as const

/**
 * Shift+F8 spike attribution, routes, readiness and the follow-up stage. Every
 * number here is a CALIBRATABLE educated guess; the rules are fixed before a
 * run starts, so the follow-ups a run chooses depend on its readings only.
 */
export const DIAGNOSIS_ANALYSIS = {
  /** Frame-cost lines the report gives the share of frames above, in ms. */
  budgetLinesMs: [10, 16.7, 33.3, 50],
  /** A frame slower than this many ms is a hitch (a drop below 10 fps). */
  hitchMs: 100,
  /** A frame counts as ordinary-slow above the preset's own target frame time. */
  slowFrameMs: { low: 1000 / 30, medium: 1000 / 100, high: 1000 / 60 },
  /** A heap drop of at least this many bytes in one frame is read as a GC. */
  gcDropBytes: 1_000_000,
  /** Uncovered interval time up to this many ms counts as presentation wait
   *  (one 60 Hz refresh); the rest without GC or compile evidence is unattributed. */
  presentationWaitMaxMs: 1000 / 60,
  /** Screening inserts one interleaved baseline after this many lever probes. */
  baselineEvery: 8,
  /** Readiness waits at most this many frames for a route's trigger. */
  triggerFrames: { short: 240, full: 1200 },
  /** Follow-up rules. */
  followUp: {
    /** A lever is promising when it saves at least this share of the baseline cost. */
    promisingShare: 0.05,
    /** And at least this many ms. */
    promisingMs: 0.3,
    /** Longer repeat of a promising lever: this many times the sample frames. */
    longRepeatFactor: 3,
    /** Interaction pairs are formed among this many strongest levers. */
    strongestForPairs: 3,
    /** Two passes of one probe differing by more than this share are noisy. */
    noisyShare: 0.15,
    /** Baselines spread by more than this share of their mean have drifted. */
    driftShare: 0.1,
    /** A route has spikes when this share of its frames is ordinary-slow, or any hitch. */
    spikeShare: 0.05,
    /** Time budget of the whole follow-up stage per preset, ms (short / full). */
    budgetMs: { short: 120_000, full: 45 * 60_000 },
    /** Estimated wall time per follow-up probe until the run has measured one, ms. */
    probeEstimateMs: { short: 1000, full: 18_000 },
  },
  /** Wall-time budget per preset: the follow-up stage gets what screening
   *  leaves of it, so one Low run stays within the earlier ~2.5 h (item B5). */
  runBudgetMs: { short: 4 * 60_000, full: 150 * 60_000 },
  /** The Cairo low levers (item B3). */
  cairoLevers: {
    /** A building mesh outside the batches with at most this many vertices is detail. */
    detailVertexMax: 600,
    /** The share of inhabitants the figure-count probe draws. */
    figureShare: 0.5,
    /** The behaviour probe steps settlement behaviour every this many frames. */
    behaviourInterval: 2,
  },
  /** Scenes the routes visit; a calibratable choice of anchor. */
  routes: {
    rainVillage: 'mongo-village',
    campfireVillage: 'maasai-village',
    /** Minimum live wetness that counts as heavy rain. */
    heavyRainWetness: 0.6,
    /** Fast traversal crosses streaming boundaries at this multiple of the bench speed. */
    traversalSpeedFactor: 3,
    /** Instanced herd animals that must draw for the dense-herd trigger. */
    denseHerdMin: 12,
    /** The seeded Cairo walk: straight stretches of this many frames (min, max)
     *  between turns of `turnFrames` frames. */
    walk: { straightFrames: [40, 90] as const, turnFrames: 20 },
  },
} as const
