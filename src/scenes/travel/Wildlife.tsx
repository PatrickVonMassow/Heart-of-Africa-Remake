// Ambient wildlife for the travel view (design.md §19): herds as scenery
// (elephants, giraffes, zebra, wildebeest, antelope, warthog, flamingos at the
// lakes, plovers, bank crocodiles, a lioness with her cub), a predator hunt
// (lion, cheetah, leopard or hyena taking prey from its food web), and
// vultures circling the player when the expedition is in poor condition. The
// animals interact with one another: wandering elephants trample smaller
// animals underfoot (dead over a red stain) and herds mourn their dead, prey
// flee an active predator, crocodiles ambush at the waterline, same-species
// rivals fight, grass fires and rinderpest take their toll, and vultures
// gather above a kill. Herds raise young: calves gambol, get hunted (with the
// parent's defence or sacrifice) and fall into water (with the parent's rescue
// and the waterfalls' toll); kills leave remnants that the circling flock
// descends on and finishes (the ground scavenger serves only carcasses without
// a flock, e.g. trampled ones), animals keep body spacing and never stray into
// the open ocean. Gameplay effects: walking into an active hunt predator or a
// crocodile attacks the player (§14, §19.3), and drawn animal bodies block the
// traveller's movement.

import { gameRandom } from '../../systems/gameRandom'
import { benchmarkSceneRevision } from '../../state/benchmarkScene'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTimedFrame } from '../../render/useTimedFrame'
import * as THREE from 'three/webgpu'
import { healthState, useGame } from '../../state/store'
import { effectiveFaunaBodySegments, effectiveGrassFireFlames, effectiveHerdGait, effectiveGrassFireSmoke, effectiveOffscreenBehaviourInterval, useUi } from '../../state/ui'
import { behaviourStepDue, isAmbientForThrottle } from './offscreenThrottle'
import {
  advanceHerdGait,
  buildHerdParts,
  composeLegMatrix,
  herdBodyLift,
  herdGaitBand,
  isRiggedHerdSpecies,
  RIGGED_HERD_SPECIES,
  type HerdGaitCarrier,
  type RiggedHerdSpecies,
} from './herdGait'
import { gaitRig } from '../../render/fauna'
import type { GoatLeg } from '../../render/faunaGeometry'
import { setAmbienceAnimals, playTrampleCrunch, proximityGain, trampleCrunchFires } from '../../systems/ambience'
import { devAssert } from '../../systems/devAssert'
import {
  nearestStagingSpot,
  setWildlifeDramaTrigger,
  type DebugEventFailure,
  type WildlifeDramaKind,
} from '../../systems/debugEvents'
import { setWildlifeDumpSource } from '../../systems/wildlifeDump'
import { setAnimalCollider, collidableAnimalsNear } from './wildlifeCollision'
import { registerActorSource, type LabelledActor } from '../actorLabelSource'
import { pushFlockActors, pushHerdActors, pushHuntActor } from './wildlifeActorSource'
import {
  recordDrawnBody,
  drawnCollisionCircle,
  BODY_RADIUS,
  SPECIES,
  type DrawnBody,
  type Species,
} from './animalBodies'
import { isOnScreen } from './frameVisibility'
import { latLonToWorld, regionAt, PLACES, UNITS_PER_DEGREE, worldToLatLon, type RegionId } from '../../world/geo'
import { RIVER_WIDTH_DEG, sampleTerrain } from '../../world/terrain'
import { renderedSheetY, waterSurfaceY } from './waterSurface'
import { drinkWalkDistance, crocodileNeedsReanchor } from './waterEdgeRules'
import { abortChaseIntoLeave, leaveHeading } from './chaseAbort'
import { climateZoneAt, CURRENT_WEATHER } from '../../systems/season'
import { dramaCurrent, lakeDistance, riverDistance, riverIdAt } from '../../world/geoIndex'
import { hashChunk, mulberry32 } from '../../world/noise'
import { balance } from '../../config/balance'
import {
  blockHeading,
  guardEngagement,
  griefTarget,
  frontInterceptTarget,
  elephantWouldTrample,
  deflectAroundCircle,
  fleesFromPlayer,
  fleeWaterStep,
  chaseFleeStep,
  swimBrakedPace,
  chaseSwimEscaped,
  feedFlank,
  safeBankTarget,
  calfWaterCause,
  calfFollowAcrossWater,
  crossingTarget,
  crossingStep,
  crossingYieldsToFlight,
  waterBetween,
  type BankThreat,
  waterDramaOwns,
  waterExit,
  FLIGHT_GRACE_SECONDS,
  resolveFleeTarget,
  type DramaState,
  flightStep,
  segPointDist,
  gambolState,
  leashedGambolDir,
  separationPush,
  edgeSeparationPush,
  turnToward,
  committedFleeHeading,
  FLEE_COMMIT_MARGIN,
  crocodileTargetWeight,
  crocodileChannelPrey,
  channelEndingBank,
  channelReturnExpired,
  channelReturnPace,
  channelReturnStep,
  familyCrossing,
  type ChannelReturn,
  prefersJuvenilePrey,
  killFlockActive,
  assignFlockClusters,
  pickOffscreenLandAnchor,
  calvesForGroup,
  deflectedStep,
  escapeCorridorHeading,
  calfFleeStep,
  type FlightState,
  channelDriftStep,
  ambientSavannaSpecies,
  claimedByAnotherDrama,
  drinkBankCrossing,
  herdCrossingRoll,
  drinkCatchment,
  mireFate,
  mireRoll,
  lamenessRoll,
  lamePaceFactor,
  lameFate,
  herdCentroid,
  REGION_PREDATORS,
  parentAttackOutcome,
  findAdopter,
  adoptionHeld,
  severFamilyLinks,
  tickFamilySeparation,
  tickEscapeRun,
  orphanMourns,
  tickMourning,
  calfMayPlay,
  juvenileAnchor,
  isPredatorSpecies,
  REGION_PREY,
  pickHuntSpecies,
  type PredatorKind,
  type PreyKind,
  vicinitySeedBounds,
  vicinityAttemptSeed,
  dramaFlowFactor,
  seasonFlowFactor,
  floodSweepsCrossingCalf,
  floodTearStep,
  shouldMourn,
  mournDeadline,
  elephantStepAllowed,
  rescueSpeed,
  sheetAnchorY,
  drinkPoseBodyY,
  clashBodyY,
  wadeSpeed,
  waderStandY,
  PREY_WALK_SPEED,
  landedBirdYPosed,
  landedBirdClearancePosed,
  landedBirdLowestDepth,
  birdExtentOffsets,
  CROCODILE_REGIONS,
  crocodileAllowedAt,
  crocodileLungeReady,
  crocodileAmbushResting,
  crocodileWaterlinePrey,
  crocodileHaulStep,
  crocodileFeedPairValid,
  crocodileFeedPose,
  crocodileIdleYaw,
  crocodileGripExpired,
  crocodileHoldsCatch,
  grassFireEligible,
  ploverShouldLure,
  ploverLureHeading,
  ploverLureResolve,
  ploverTaken,
  vigilBlocksLanding,
  vigilDrawReady,
  offscreenRingSpawn,
  keepStreamedAnimal,
  retainedSpawnChunks,
  waterStruggleFate,
  groundedBodyY,
  groundFollowY,
  FIGHTING_SPECIES,
  pickFightOpponent,
  fightApproach,
  fightApproachOutcome,
  fightPairBroken,
  clashOver,
  clashPose,
  dyingDeadline,
  dyingDownRoll,
  dyingDrawsFlock,
  dyingFailSeconds,
  dyingSlowdown,
  elderSpeedFactor,
  elderTurnsSolitary,
  huntPredatorElderly,
  dyingSuspended,
  elephantDyingTarget,
  fightInitiates,
  fightResolveAged,
  hasElderVariant,
  herdPaceFactor,
  isInDrama,
  isElderRoll,
  naturalDeathStarts,
  solitarySpot,
  stepDying,
  type DyingStage,
  type DyingState,
  AERIAL_PREDATORS,
  aerialCanTake,
  aerialHuntStep,
  birdAirStep,
  birdEscapeMode,
  chickShouldCrouch,
  fleeHeading,
  groundPredatorCanReach,
  isAirborne,
  pickAerialPredator,
  startAerialHunt,
  type AerialHunt,
  type AerialHuntCfg,
  type AerialPredatorId,
  type BirdAirState,
} from './wildlifeBehavior'
import { ELEPHANT_GRAVEYARD, WATERFALLS } from '../../world/data/landmarks'
import { rinderpestCarrionActive, rinderpestPhaseAtDay } from '../../systems/rinderpest'
import { START_YEAR } from '../../config/balance'
import {
  buildAntelope,
  buildAntelopeCalf,
  buildCheetah,
  buildElephant,
  buildCrocodile,
  buildFlamingo,
  buildPlover,
  buildPloverChick,
  buildGiraffe,
  buildHyena,
  buildLeopard,
  buildLion,
  buildLionCub,
  buildVulture,
  buildVultureLanded,
  buildRaptor,
  RAPTOR_PLUMAGE,
  buildWarthog,
  buildWarthogCalf,
  buildWildebeest,
  buildWildebeestCalf,
  buildZebra,
  buildZebraCalf,
  createCrocodileMaterial,
  createFaunaMaterial,
  DEFAULT_FAUNA_BODY_SEGMENTS,
  crocodileBodyY,
  ELDER_BUILDERS,
} from '../../render/fauna'
import { VULTURE_SHAPE } from '../../render/vultureShape'
import { birdLandStep, flockLandProgress, makeBirdLandState, type BirdLandPose, type BirdLandState, type Vec3 } from './vultureLanding'
import { setGroundStains } from '../../render/groundStains'
import { fireHalfWidth, fireHash, fireLocal, flameSlot, frontAlong, frontPoint, smokeFade, smokePhase } from './grassFireFront'
import { setBurnScar, type BurnScarLook } from './burnScarNode'
import { FIRE_FLAME_FADE_U, FIRE_FLAME_MAX, FIRE_SMOKE_MAX, fireFlameGeo, fireFlameMat, fireSmokeFade, fireSmokeGeo, fireSmokeMat } from './grassFireMaterials'
import {
  feedCarcassScale,
  feedRemnant,
  handVigilToRemains,
  listIndexOf,
  remnantDrawable,
  genericFeedEnds,
  victimFeedEnds,
  killFlockLands,
  killFlockRemnant,
  markKilled,
  releaseBereavedParent,
  stepCaught,
} from './youngKill'
import {
  carcassShrinkUnfed,
  crocVictimState,
  isSinkingBody,
  lungeHolds,
  releaseCrocVictim,
  releaseOrphanedCrocVictims,
  sinkKill,
  sinkOffset,
} from './crocAftermath'
import {
  assertVisibleDeath,
  huntHoldsCatch,
  recordDeathCause,
  type DeathCause,
} from './deathCause'

/**
 * The §19.8 drama flow factor at a point (point 364): local wetness OR the
 * remote-fed flood there, whichever swells the current more
 * (wildlifeBehavior.dramaFlowFactor). Every water-drama site reads this.
 */
function flowFactorAt(lat: number, lon: number): number {
  return dramaFlowFactor(
    CURRENT_WEATHER.wetness, riverIdAt(lat, lon), lat, lon, useGame.getState().day, START_YEAR, balance.waterDrama,
  )
}

/** flowFactorAt for a world position. */
function flowFactorAtWorld(x: number, z: number): number {
  const l = worldToLatLon(x, z)
  return flowFactorAt(l.lat, l.lon)
}

const CHUNK_SIZE = 24

/** The actor of a death (point 326): the killer's position, 'here' for an
 *  environment cause the body is in, or null when nothing is there. */
type DeathActor = { x: number; z: number } | 'here' | null
function actorDistance(a: { x: number; z: number }, actor: DeathActor): number | null {
  if (actor === null) return null
  if (actor === 'here') return 0
  return Math.hypot(actor.x - a.x, actor.z - a.z)
}

// The predator kinds are herd species too (point 146): a predator KILLED by
// an avenging parent becomes an ordinary carcass in the herd lists, so the
// existing scavenger/cull/render machinery works a dead hyena exactly like a
// dead zebra. The only live predators spawned here are the lioness-and-cub
// families (point 145c, seeded into herds.lion by spawnChunk); the one live
// hunter stays the scripted <LionHunt>.
const MAX_INSTANCES: Record<Species, number> = {
  elephant: 60,
  giraffe: 60,
  zebra: 120,
  wildebeest: 120,
  antelope: 120,
  warthog: 80,
  flamingo: 140,
  crocodile: 12,
  plover: 24,
  // Lion slots hold a lioness-and-cub family (point 145c) plus revenge
  // carcasses (point 146); the other predators hold only carcasses — kills are
  // rare and dissolve/cull quickly, so a handful of instances suffices.
  lion: 12,
  cheetah: 6,
  leopard: 6,
  hyena: 6,
}
/** Slots above MAX_INSTANCES that only hunt remnants may take (point 453):
 *  herd spawns stop at MAX_INSTANCES, so a full herd list still draws the
 *  scrap the kill flock serves instead of clamping it out of the picture. */
const REMNANT_HEADROOM = 2
const herdCapacity = (sp: Species) => MAX_INSTANCES[sp] + REMNANT_HEADROOM
/** Juveniles render through their own baby-schema geometry (design.md §19) in
 *  a separate instanced mesh per species; a calibratable fraction of each herd
 *  group (calvesForGroup, point 169) keeps the counts small. Flamingos raise no
 *  young; the plover joins for its chicks, the lion for its cub (the
 *  lioness-vs-hyena drama, point 145c), the other predators hold carcasses only. */
const CALF_SPECIES = ['elephant', 'giraffe', 'zebra', 'wildebeest', 'antelope', 'warthog', 'plover', 'lion'] as const
// Per-species calf render budget. Raised for point 169 (a fraction of each herd
// group is now calves, so several groups in view can hold more than the old
// one-per-group), still a small buffer.
const MAX_CALF_INSTANCES = 48
/** Elders render through their aged build (design.md §19.18) in a separate
 *  instanced mesh per species, like the calves. Only the species with a live
 *  herd population carry herd elders; no ambient adult cat population exists
 *  (herds.lion holds the §19.8 lioness-and-cub family and revenge carcasses),
 *  so the ousted old cat male appears as the hunt's lone hunter instead
 *  (LionHuntState.elderly, huntPredatorElderly). The hyena gets no elder. */
const ELDER_RENDER_SPECIES = ['elephant', 'giraffe', 'zebra', 'wildebeest', 'antelope', 'warthog'] as const
type ElderRenderSpecies = (typeof ELDER_RENDER_SPECIES)[number]
const isElderRenderSpecies = (sp: string): sp is ElderRenderSpecies =>
  (ELDER_RENDER_SPECIES as readonly string[]).includes(sp)
// A low fraction of the adults (balance.elderly.fraction), so a small buffer.
const MAX_ELDER_INSTANCES = 24
/** How close a dying elephant must come to its target to count as arrived. */
const DYING_ARRIVE_DIST = 3
/** Height over the downed animal at which its gathering flock circles. */
const DYING_FLOCK_CIRCLE_Y = 3.2
/** A failing grazer's stagger (units/s) before the elder and slowdown factors:
 *  a few body lengths over the whole decline, so it stays where it was seen. */
const DYING_WALK_SPEED = 0.8

interface Animal extends HerdGaitCarrier {
  x: number
  z: number
  y: number
  rot: number
  scale: number
  /** Per-animal phase for the grazing shuffle. */
  phase: number
  /** Dead at (x,z) by any cause — trampled, taken, slain, drowned, plague
   *  carrion or a fight loss (design.md §19). */
  dead?: boolean
  /** What killed it (point 326): every death records its cause, and the
   *  dev-assert checks the cause's actor is there at the moment of death. */
  deathCause?: DeathCause
  /** Shore point this animal periodically walks to and drinks at. */
  drink?: { tx: number; tz: number }
  /** Current heading for roaming elephants (radians; set lazily). */
  heading?: number
  /** Herd id shared by elephants placed together, so a herd moves as one. */
  herd?: number
  /** Chunk key this animal is currently attributed to (for streaming despawn);
   *  re-homed to the live cell under its feet when its birth chunk despawns. */
  chunk?: string
  /** IMMUTABLE birth chunk key (point 278): unlike `chunk`, never re-homed, so
   *  the streaming keeps the birth chunk's key alive while the animal lives and
   *  a returning respawn cannot duplicate it. */
  origin?: string
  /** Seconds of carcass left, removed at 0 (design.md §19): set when a
   *  scavenger lands, or directly at death by takeAnimal/slayPredator. */
  dissolve?: number
  /** A juvenile that keeps close to its parent and nurses (design.md §19). */
  young?: boolean
  /** The young's parent (object identity survives array sort/filter). */
  parent?: Animal
  /** The parent's calf/foal, guarded against predators (design.md §19). */
  child?: Animal
  /** Seconds this juvenile has been OUT OF REACH of its parent (design.md §19.8,
   *  point 341): accumulated while it stands farther away than the follow radius,
   *  reset the moment it is back inside. At balance.family.reunionSeconds the bond
   *  RESOLVES — links cleared, the young handed to the orphan adoption — so a walk
   *  toward a parent it can never reach always has an ending. */
  separated?: number
  /** Shore animals that also wade in and bathe, not just drink (design.md §19). */
  bathe?: boolean
  /** Persisted flee/dodge heading, turned toward its target at a bounded rate so
   *  the facing never snaps between flanking threats (design.md §19). Shared by
   *  the elephant dodge AND the player-shy flight — ONE held heading, so the
   *  two threats can never fight each other into an oscillation. */
  dodgeHeading?: number
  /** Flight state of a flight-capable bird (design.md §19.19): undefined on
   *  the ground, then the take-off and the airborne climb/settle — an airborne
   *  bird is out of every ground hunter's and elephant's reach. */
  air?: BirdAirState
  /** A plover chick crouched and frozen before a near threat (§19.19). */
  crouch?: boolean
  /** Sticky escape-corridor heading for a hunted calf boxed against the sea
   *  (point 226): held while the direct flight dead-ends at a concave coast
   *  pocket so the shore run cannot flip-flop; cleared by the step itself the
   *  moment the direct flight opens again. */
  fleeCorridor?: number
  /** Blended amplitude of the idle shuffle render offset: behaviours fade it
   *  instead of switching it — a hard on/off popped the rendered position at
   *  every behaviour transition (design.md §19). */
  wobAmp?: number
  /** Play lock after a bout ended out of range: no new bout until the calf is
   *  well inside the range again (hysteresis against play/follow ping-pong). */
  playLock?: boolean
  /** Bout detour applied after hitting the sea mid-bout: the scamper bends
   *  along the bank for the rest of the bout instead of vibrating against it. */
  boutDetour?: number
  /** Seconds of struggle left while a predator eats this calf (design.md §19):
   *  during the window the calf is alive and wriggling (no stain/shrink yet), and
   *  a parent may still save it. */
  caught?: number
  /** No-scavenger marker: this carcass is disposed of by its own drama (the
   *  hunt predator eats it, the river takes a waterfall victim, any takeAnimal
   *  death), so the ground scavenger never double-feeds on it. */
  lionFed?: boolean
  /** Seconds this calf has been struggling in open water (design.md §19). */
  inWater?: number
  /** Marker: the swollen current tore this calf off a family crossing
   *  (point 364); cleared once it is back on the bank. Read by the live check. */
  floodSwept?: boolean
  /** Seconds a rescuing parent has been wading in open water (point 122) —
   *  its own field, NOT inWater: that one carries calf-only pose/behaviour
   *  couplings (facing freeze, dodge exemption, render struggle). */
  wadeTime?: number
  /** Seconds a calf has been MIRED in a dry-season lake bank (point 123):
   *  it struggles in place, cannot free itself, and the mud releases it
   *  only after balance.waterDrama.mireSeconds — unless a predator ends it. */
  mired?: number
  /** Seconds a calf has been LAME after surviving a hunt (point 363): it limps
   *  after its herd at balance.straggler.speedFactor, its parent stays beside
   *  it, and the limp heals after balance.straggler.healSeconds. */
  lame?: number
  /** This calf is currently inside a gambol bout (per-bout mire roll). */
  bouted?: boolean
  /** Seeded by the dry-shore guarantee (point 135) — counted by tag. */
  shoreSeed?: boolean
  /** Land point to walk back to after a water rescue (where the calf fell in). */
  rescueEntry?: { x: number; z: number }
  /** The parent reached its calf in the water: both walk back to the
   *  rescueEntry until they stand on land again (design.md §19). */
  rescued?: boolean
  /** Where this parent's calf went over a waterfall: the parent plunges after
   *  it and dies there (design.md §19). */
  plungeTo?: { x: number; z: number }
  /** Where this parent's calf was trampled: the parent throws itself before the
   *  elephant's feet and is trampled too (design.md §19). Tracks the elephant's
   *  live position, not the death spot — it charges the moving feet. Grief, not
   *  a rescue: nobody is saved, both die. */
  trampleTo?: { x: number; z: number }
  /** Seconds of grief left (design.md §19): the charge above always resolves —
   *  it clears at 0 (or when no elephant is left) so a parent can never be
   *  stuck chasing a target that cannot trample it. */
  grief?: number
  /** Seconds left of a freed calf's ESCAPE run (design.md §19.8, point 311):
   *  set when a parent's sacrifice frees this young, counted down every frame
   *  and cleared at zero. While it runs the point-262 adoption keeps off, so
   *  the calf actually flees the predator instead of being re-parented in the
   *  same frame and walking back past it. A hard deadline (invariant I4). */
  escape?: number
  /** The vigil at a calf's carcass (design.md §19.8, point 121): set when a
   *  predator finished the calf and this parent was alive but too far away to
   *  charge. It walks to the kill site, stands over the carcass, keeps the
   *  vultures off, and NEVER flees (a deliberate user decision) — a predator
   *  that reaches it takes it through the existing hunt path. time accumulates
   *  until balance.vigil.seconds or until the carcass is gone; then the field
   *  clears and the parent simply rejoins the herd. */
  vigil?: { x: number; z: number; carcass: Animal; time: number }
  /** Seconds left in which this parent, whose young a predator just killed,
   *  adopts no other young (point 1213; balance.family.bereavedSeconds). */
  bereaved?: number
  /** The orphan's mourning window (design.md §19.8, point 369): seconds left in
   *  which a juvenile whose parent DIED keeps to the body and does NOT gambol —
   *  the same standing-by-a-body watch the §19.8 vigil holds, applied to a
   *  juvenile at its parent. Counted down every frame and cleared at zero, so
   *  the demeanour always resolves back to play (invariant I4). Only a DEATH
   *  arms it: a bond that merely resolved administratively (point 341) leaves
   *  nothing to grieve. Fear outranks it — the flight, hunt and seizure branches
   *  all sit ABOVE the family follow, so a grieving calf never stands still for
   *  a predator, and the field is deliberately kept out of `dramaStateOf` so the
   *  player-shy bolt keeps firing too. */
  mourn?: number
  /** Where its parent fell (point 369): the watch's anchor, held as a POINT and
   *  never a reference — the carcass is removed long before the window ends, and
   *  nothing may survive holding a body that is gone (point 341). */
  mournAt?: { x: number; z: number }
  /** Closest lion-to-calf approach seen by this guarding parent (point 191):
   *  feeds guardEngagement's release-on-recede, so a PASSING hunt is guarded
   *  only while it closes in — never leapfrog-followed to the kill. */
  guardMinD?: number
  /** Swept-and-grounded at least once (point 203(A)): the anchoring assert only
   *  judges animals the ground sweep has seen — a staged injection with a
   *  hard-coded y is corrected on its first sweep visit, not flagged. */
  grounded?: boolean
  /** The transform the render loop last composed for this animal (point 378):
   *  written from the instance matrix itself, read by the collider so the
   *  circle sits where the body is DRAWN. Never read back by the simulation —
   *  the render offsets must not accumulate into the behaviour position (the
   *  point-383 write-back lesson). */
  drawn?: DrawnBody
  /** Consecutive anchoring-assert visits this animal has been buried/floating
   *  (point 200): the tripwire fires only at 2+, tolerating a 1-frame transient. */
  floatStrike?: number
  /** A purposeful river/lake crossing (point 192): the far-bank target and the
   *  time spent. Exempt from the water setback while it lasts; swims at the
   *  seasonal wade speed with a lowered body; cleared on landing (or by the
   *  resolve deadline — every started move ends, invariant I4). */
  crossing?: { tx: number; tz: number; time: number }
  /** The swim back to a calf seized mid-channel (design.md §19.8, point 362):
   *  the steered heading (capped turn) and the time spent, bounded by the
   *  crossing deadline. Cleared once the calf's seizure has resolved. */
  channelReturn?: ChannelReturn
  /** Crossing time already spent when a mid-channel drama cut the crossing
   *  short (point 362): the return and the swim for the bank keep counting
   *  against the SAME deadline instead of starting a fresh one (I4). */
  crossingSpent?: number
  /** Sim time of this animal's last flight step (point 312): while recent, a
   *  flight that took it onto river/lake water keeps swimming and the
   *  backstop leaves it alone; once it lapses the swim-to-bank takes over. */
  fleeAt?: number
  /** A calf swam during its chase or its flight from the traveller (design.md
   *  §19.5), holding the spot where it was first seen on the water (for the
   *  hunted calf, the entry-bank spot it stepped in from): for the hunted
   *  calf, landing across the water from that spot ends the chase (far
   *  bank), landing back on the entry bank does not. Once the chase or flight
   *  is over it swims out to the safe bank (safeBankTarget). Cleared once it
   *  stands on land. */
  chaseSwim?: { x: number; z: number }
  /** A calf holding its bank across the water from a parent that stands in a
   *  threat ring (calfFollowAcrossWater): no play bout starts meanwhile — its
   *  leash would pull the calf into the river toward the parent, a fall-in
   *  every bout while the traveller stays. */
  waterHold?: boolean
  /** The crocodile ambush (design.md §19.16, point 130), per-crocodile state:
   *  absent = hidden at its spot; set = lunging at / gripping a victim or
   *  slinking back home. Its own state — the scripted LION hunt is never
   *  touched by an ambush. */
  lunge?: {
    victim: Animal | null
    timer: number
    homeX: number
    homeZ: number
    gripped: boolean
    /** The DRAG-INTO-WATER leg (point 383): seized, but still being hauled off
     *  the bank back into the channel. `gripped` — the feeding hold — only
     *  begins once crocodile and catch are both on water. */
    dragging?: boolean
    /** Where the catch was SEIZED — the bank spot the drag started from (point
     *  383). The body itself ends up in the river, so a keeper's vigil stands
     *  here, at the waterline, rather than out in the channel. */
    seizeX?: number
    seizeZ?: number
    retreat?: boolean
    /** The victim was SWIMMING a crossing when seized (point 362): the
     *  mid-channel ambush — its endings resolve on a bank, never a vigil. */
    midChannel?: boolean
    /** A parent taken ALONGSIDE the catch (the too-late ending, point 319): the
     *  crocodile owns this body too, hauls it into the water beside the catch
     *  and holds it until it has sunk — never a body sinking on the bank alone. */
    alongside?: Animal
  }
  /** Elapsed time a DRIVEN-OFF crocodile's rest expires at (point 130 under the
   *  broadened waterline trigger): while it holds, this crocodile takes no new
   *  ambush target, so a repelled ambusher truly withdraws instead of re-seizing
   *  the calf standing where it was just rescued. */
  ambushRestUntil?: number
  /** A hidden crocodile's FIXED rest heading (point 257): captured once when it
   *  settles to waiting, the anchor its subtle idle yaw oscillates about. Held
   *  absolute so the sway can never accumulate into a rotation; cleared when the
   *  croc lunges so the post-attack slink-home heading re-anchors it. */
  restYaw?: number
  /** Spawned dead as rinderpest toll (point 133) — lets the verify count the
   *  plague's own carrion apart from ordinary hunt/trample deaths. */
  plague?: true
  /** Caught by the grass-fire line (point 145a): seconds of struggle left
   *  before the fire takes it. */
  fireTrapped?: number
  /** The ground-nester's nest spot (point 145b) — the fixed point it guards
   *  and returns to. */
  nest?: { x: number; z: number }
  /** The running broken-wing act (point 145b). */
  lure?: { timer: number; heading: number; returning: boolean }
  /** Seconds until the plover will act again (point 145b): after a lure it
   *  sits alert at the nest instead of looping the act at a standing threat. */
  lureCooldown?: number
  /** Which ambusher seized this animal (point 130): routes the shared caught
   *  countdown and the parent's charge to the crocodile instead of the lion
   *  hunt, and the kill sinks (the river takes the body) instead of staining. */
  caughtBy?: 'crocodile'
  /** Current playful-hop height (0..1) while a calf gambols (design.md §19);
   *  kept as state so the verification can observe the play. */
  hop?: number
  /** Removed from the herd arrays (culled/consumed): releases any scavenger
   *  flight still bound to this carcass — a ghost target would otherwise stay
   *  "valid" forever and pin the vulture to an empty spot. */
  gone?: boolean
  /** Prey scrap a finished hunt left behind (design.md §19.6): consumed by
   *  the kill-circling flock already overhead, never by the ground
   *  scavenger — the user-visible rule is that no NEW vulture flies in for
   *  a kill the flock has been circling all along. */
  remnant?: boolean
  /** Persistent rendered facing (radians), steered toward each frame's desired
   *  heading at a capped turn rate: the visible orientation can never snap —
   *  not between two flanking threats, not when a flight starts or ends, not
   *  on any behavior change (design.md §19). */
  face?: number
  /** Seconds left of the defence-strike pose (design.md §19.8, points
   *  124/125): set for EVERY successful defence, whatever the species and
   *  weapon — the parent rears and strikes out at the departing predator,
   *  then settles. The field keeps its 124 name. */
  kick?: number
  /** The running intraspecies fight (design.md §19.17, point 264): set on BOTH
   *  animals of a pair the moment one takes the other on, cleared on every
   *  ending — the clash's resolution, the drive-off, or the hard deadline — so
   *  a fighter is never left engaged with nobody (invariant I4). `aggressor`
   *  marks the one that WANTED it; the quarry of a one-sided fight carries the
   *  same record with `aggressor: false` and flees. */
  fight?: {
    foe: Animal
    /** 'converge' — both want it and run at each other; 'hunt' — the aggressor
     *  chases and the other flees; 'clash' — in contact, fighting. */
    mode: 'converge' | 'hunt' | 'clash'
    aggressor: boolean
    /** Where the bout began — the aggressor's patch. The drive-off measures the
     *  quarry's distance from HERE, not from the shrinking gap, so both the
     *  catch and the break-off are genuinely reachable endings. */
    ox: number
    oz: number
    /** Sim-seconds since the bout began (the approach deadline's clock). */
    time: number
    /** Sim-seconds spent in the clash itself. */
    clash: number
  }
  /** Sim-seconds until this animal may seek (or be sought for) a fight again:
   *  counted down every frame, so a settled pair does not re-engage at once. */
  fightCooldown?: number
  /** Sim-seconds until this animal's next "wants to fight" roll — the
   *  disposition's cadence, so the rate is per interval and not per frame. */
  fightRollAt?: number
  /** The pitch the clash pose rendered this frame (negative = reared, positive
   *  = head down and boring in). Written only in the clash render branch and
   *  never read by the sim: it lets the verification hold its shutter for the
   *  moment the two are in OPPOSITE postures, so the evidence frame shows the
   *  fight at its most legible instead of whichever instant it happened to
   *  catch. */
  clashPitch?: number
  /** DEV-ONLY (point 268): the last rendered world (x,z) of a crocodile's
   *  seized victim — its jaws anchor — so the enrichments check can read the
   *  jaws placement back without a render-matrix probe. Set only in the
   *  caught-by-crocodile render branch; never read by the sim. */
  jawAnchor?: [number, number]
  /** An elderly adult (design.md §19.18): drawn through the aged build,
   *  slower, never the winner of a rival fight, and liable to die of old age. */
  elderly?: boolean
  /** Dying of old age (design.md §19.18): the stepped decline (stepDying) and,
   *  for a moving animal, the heading it drifts on. Cleared only by death. */
  dying?: DyingState & { heading?: number; stage?: DyingStage }
  /** The off-screen behaviour throttle's held pose (point 310): the matrix of
   *  this animal's last full step and the frame it was written in. */
  heldPose?: Float32Array
  heldPoseFrame?: number
}

/**
 * Shared hunt state (module scope; the predator is any PredatorKind): the herds
 * react to it — prey animals flee from an active predator, vultures gather
 * over the kill.
 */
interface LionHuntState {
  mode: 'idle' | 'chase' | 'feed' | 'leave'
  lx: number
  lz: number
  px: number
  pz: number
  timer: number
  /** Per-hunt weave phase (chase) / walk-off direction (leave). */
  heading: number
  /** Predator's current facing while pursuing (turn-rate limited). */
  lionHeading: number
  /** Prey's current flee heading (weaving). */
  preyHeading: number
  /** Predator running this hunt (chosen per hunt by region). */
  predator: PredatorKind
  /** Species being hunted (chosen per hunt from the predator's food web). */
  prey: PreyKind
  /** Region where this hunt began — the one its cast was picked for. */
  startRegion: RegionId
  /** A hunted/eaten herd calf (then its sacrificed parent) when the hunt targets
   *  a family (design.md §19); null for a generic scripted-prey hunt. When set,
   *  this real herd animal is the visible victim and the scripted prey mesh hides. */
  victim: Animal | null
  /** True for the whole lifetime of a calf hunt (chase→feed→leave), so the
   *  scripted prey mesh stays hidden and no hunt stain grows — the herds draw
   *  the victim instead. */
  victimHunt: boolean
  /** Sticky escape-corridor course of the leave phase (point 188); undefined
   *  until picked, re-derived only when the held corridor closes. */
  leaveHeading?: number
  /** Sim-seconds spent in the leave phase (point 188): past the calibratable
   *  overtime a still-ringbound predator retires the moment it is off-frame. */
  leaveT?: number
  /** Debug-menu forced hunt (design.md §21.3, point 258): consumed by the next
   *  idle frame, which skips the cooldown and the ambient dice and stages the
   *  named hunt at this spot. `generic` runs a scripted-prey hunt there, `calf`
   *  takes a nearby herd calf, `cub` a lion cub (always a hyena's hunt). */
  force?: { x: number; z: number; kind: 'generic' | 'calf' | 'cub'; elderly?: boolean }
  /** The hunter is an ousted old cat male hunting alone (design.md §19.18):
   *  drawn through its aged build, at the elder's reduced pace. Rolled per
   *  ambient hunt; a forced hunt takes `force.elderly` (default: not old). */
  elderly?: boolean
}
const INITIAL_LION_STATE: LionHuntState = {
  mode: 'idle', lx: 0, lz: 0, px: 0, pz: 0, timer: 0, heading: 0, lionHeading: 0, preyHeading: 0,
  predator: 'lion', prey: 'zebra', startRegion: 'east', victim: null, victimHunt: false,
  leaveHeading: undefined, leaveT: undefined, force: undefined, elderly: undefined,
}
const LION_STATE = { ...INITIAL_LION_STATE }

/** The COMPLETE co-active drama/hunt state of one animal (point 252), fed to
 *  the flee arbitration. One builder — never a hand-picked subset at a call
 *  site — so no §19.8 drama can slip past the player-shy gate through an
 *  incomplete object (the earlier sites omitted vigil/kick/plunge/trample/
 *  defending; structurally unreachable while familyHeld suppresses the dodge
 *  block, but the arbitration must not depend on that ordering). `defending`
 *  derives from the child-in-peril relations the §19.8 rescue drives key on. */
function dramaStateOf(a: Animal, isHunted: boolean): DramaState {
  return {
    caught: a.caught,
    fireTrapped: a.fireTrapped,
    inWater: a.inWater,
    rescued: a.rescued,
    mired: a.mired,
    crossing: a.crossing,
    vigil: a.vigil,
    kick: a.kick,
    plungeTo: a.plungeTo,
    trampleTo: a.trampleTo,
    defending:
      a.child !== undefined && !a.child.dead &&
      (a.child.caught !== undefined || a.child.inWater !== undefined || a.child.mired !== undefined ||
        LION_STATE.victim === a.child),
    fighting: a.fight !== undefined,
    dying: a.dying,
    isLionVictim: a === LION_STATE.victim,
    isHunted,
  }
}

/** Open the orphan's mourning window (design.md §19.8, point 369): a juvenile
 *  whose parent has just DIED keeps to the spot it fell for
 *  balance.family.mourningSeconds and does not gambol, then plays again. Two
 *  callers, and between them they cover every death: the SACRIFICE, which frees
 *  the calf and cuts the bond a few lines BEFORE the parent dies (so the sweep
 *  below could never see it), and the orphan sweep in the family pass, which
 *  catches every other cause — the hunt, the crocodile, the trample, a drowning.
 *  Deliberately NOT armed on an administrative ending (a streamed-out parent, the
 *  point-341 separation): the calf watched nothing happen. */
const mournOrphan = (young: Animal | null | undefined, body: { x: number; z: number }) => {
  if (!young || young.dead || young.young !== true) return
  young.mourn = balance.family.mourningSeconds
  young.mournAt = { x: body.x, z: body.z }
}

/** Pointer to the herds of the mounted <Herds>, so <LionHunt> can pick a nearby
 *  calf to hunt (both live in this module). Set each frame by <Herds>, cleared on
 *  unmount. */
let ACTIVE_HERDS: Record<Species, Animal[]> | null = null

/** Frame stamp of the herd draw pass the collider must match (point 378): only
 *  an animal DRAWN in that pass carries a collision circle, so a body the frame
 *  never rendered (capped out, streamed away) leaves no phantom collider. */
let ACTIVE_DRAW_FRAME = 0

/** Base render scale per prey species (warthog small, wildebeest sturdy). The
 *  giraffe geometry is already giraffe-sized (~3.6 units tall, fauna.ts), so
 *  its factor stays close to the ambient herds' 0.9 spawn base — it reads much larger
 *  than a zebra through the build, not the scale. */
const PREY_SCALE: Record<PreyKind, number> = { zebra: 1, wildebeest: 1.05, antelope: 0.85, warthog: 0.62, giraffe: 0.95 }

/** Render scale per predator (cheetah/leopard lithe, hyena mid, lion large). */
const PREDATOR_SCALE: Record<PredatorKind, number> = { lion: 1, cheetah: 0.9, leopard: 0.92, hyena: 0.88 }

/** The hunter's chase speed: an old cat male runs at the elder's pace (§19.18). */
const huntPredatorSpeed = () => HUNT_LION_SPEED * elderSpeedFactor(LION_STATE.elderly, balance.elderly.speedFactor)

/** Distance (world units) at which walking into the hunt predator triggers an attack. */
const LION_CONTACT_RADIUS = 2

/** Predator hunt (design.md §19): speeds, the prey's evasive weave, predator turn rate. */
const HUNT_PREY_SPEED = 4.6
const HUNT_LION_SPEED = 5.6
const HUNT_LION_TURN = 3.0
const HUNT_WEAVE_FREQ = 2.2
const HUNT_WEAVE_AMP = 1.0
const HUNT_LION_APPROACH = 15
/** After the meal the predator trots off and leaves the stage only well beyond
 *  the zoom-aware view ring — it never despawns in sight (design.md §19); a
 *  chase that strays ends past the same ring. */
const HUNT_LEAVE_SPEED = 4.5
const HUNT_OFFSTAGE_MARGIN = 30

/** Species that flee from a hunting or feeding predator (any kind). */
const FLEES_LION: Record<Species, boolean> = {
  elephant: false, giraffe: true, zebra: true, wildebeest: true, antelope: true, warthog: true, flamingo: false,
  crocodile: false, // the ambusher fears nothing on its water (point 130)
  plover: false, // the ground-nester's answer to threat is the lure, not flight (point 145b)
  // The lioness defends her cub rather than fleeing (point 145c); the other
  // predator lists hold only revenge carcasses (point 146) — nothing to flee.
  lion: false, cheetah: false, leopard: false, hyena: false,
}
// The clash pose lives in wildlifeBehavior.ts (`clashPose`/`CLASH_POSE`) — the
// geometry the picture depends on is pure and unit-tested there.
const TRAMPLE_RADIUS = 1.5
const FLEE_RADIUS = 14
/** Base swim speed of a purposeful crossing (point 192) — slower than the walk,
 *  further braked by the seasonal flow via wadeSpeed. */
const CROSS_SWIM_SPEED = 2.6

/** Start a purposeful crossing toward a far bank (design.md §19.8, point 362):
 *  a parent takes its free calf along on a parallel line at its flank — one
 *  family crossing, not two — and a calf alone never starts one. Returns the
 *  number of animals that entered the water. */
function startFamilyCrossing(
  a: Animal,
  target: { tx: number; tz: number },
  terrainTypeAt: (x: number, z: number) => string,
): number {
  const plan = familyCrossing(a, target, terrainTypeAt, CROSS_SWIM_SPEED * balance.waterCross.resolveSeconds)
  for (const p of plan) {
    p.animal.crossing = { tx: p.tx, tz: p.tz, time: 0 }
    p.animal.drink = undefined
  }
  return plan.length
}
/** Speed (units/sec) at which prey run from an active predator; the flee
 *  accumulates into the animal's position so it never teleports (design.md §19). */
const FLEE_SPEED = 5
const MAX_STAINS = 60
/** Base radius (world units) of the blood patch a kill or a trample soaks into
 *  the ground (design.md §19.5) — the radius the old decal disc had. The
 *  calibratable `balance.bloodStain.sizeScale` scales it at upload. */
const STAIN_RADIUS = 0.9
/** Radius of the scripted hunt's stain at full spread; it grows into this while
 *  the predator feeds. */
const HUNT_STAIN_RADIUS = 1.1
/** The scripted hunt's own ground stain (point 267): module state, because it is
 *  <Herds> that uploads every stain to the terrain material each frame. */
const HUNT_STAIN = { active: false, x: 0, z: 0, r: 0 }
/** Elephant herd roaming (design.md §19): a slow amble that only ever moves
 *  forward, turning in gentle arcs. Herd-mates keep together (cohesion); they
 *  do not hunt prey — a smaller animal is only trampled if it happens to be in
 *  the herd's path and dodges too late. */
const ELEPHANT_SPEED = 1.5
const ELEPHANT_TURN = 0.55 // gentle steering only (no sharp turns / strafing)
const ELEPHANT_HERD_ARC = 0.3 // amplitude of the herd heading's slow S-curve
const ELEPHANT_COHESION = 6 // steer back toward the herd beyond this radius
/** The mourning vigil (design.md §19.8, point 126): a herd drawn to the
 *  graveyard's bones — or a dead herd-mate — walks in on its gentle arcs,
 *  halts a staggered step short of the target and lowers its heads, then
 *  moves on (window and draw radius in balance.mourn). */
const MOURN_STAND_DIST = 2.5 // a mourner halts this close to the bones (staggered per animal)
const MOURN_TOUCH_DIST = 5 // within this of the target the head lowers to the bones
const GRAVEYARD_POS = latLonToWorld(ELEPHANT_GRAVEYARD.lat, ELEPHANT_GRAVEYARD.lon)
/** The ground scavenger's landed-bird clearance this frame (point 128),
 *  written by the Wildlife frame and folded into the Vultures component's
 *  `clearance` dev hook so the verify metric covers BOTH vulture systems. */
const SCAV_CLEARANCE = { v: Infinity }

/**
 * Draw one vulture in its landing glide or take-off (design.md §19.6, point
 * 328) from the shared per-bird machine's world pose: the raised-wing geometry
 * in the flare and on each upstroke, nose up in the flare, turning into its
 * standing facing `groundYaw` as it flares (and out of it as it runs off), so
 * touchdown snaps neither height nor heading. The point-128/217 rule holds
 * through the whole transition: the bird never dips below its own ground plus
 * the posed lowest point. Returns that clearance for the verify metric.
 */
function drawTransitionBird(bird: THREE.Object3D, pose: BirdLandPose, g: Vec3, groundYaw: number, seed: number): number {
  const vl = balance.vultureLanding
  const pool = getWildlifeMeshes()
  ;(bird as THREE.Mesh).geometry = pose.flare > 0 || pose.wingsUp ? pool.vultureFlareGeo : pool.vultureGeo
  const landing = pose.phase === 'landing'
  const pitch = landing ? -vl.flarePitch * pose.flare : -0.2
  let dh = groundYaw - pose.yaw
  while (dh > Math.PI) dh -= Math.PI * 2
  while (dh < -Math.PI) dh += Math.PI * 2
  const run = Math.max(1e-3, vl.takeoffRunFraction)
  const toGround = landing ? pose.flare : 1 - Math.min(1, pose.progress / run)
  const yaw = pose.yaw + dh * toGround
  let bg = 0
  for (const [ox, oz] of birdExtentOffsets(yaw, VULTURE_SCALE)) {
    const ll = worldToLatLon(pose.x + ox, pose.z + oz)
    bg = Math.max(bg, sampleTerrain(ll.lat, ll.lon, seed).height)
  }
  const depth = Math.max(landedBirdLowestDepth(pitch, 0, VULTURE_SCALE), landedBirdLowestDepth(-pitch, 0, VULTURE_SCALE))
  const y = Math.max(pose.y, bg + depth + 0.06)
  bird.position.set(pose.x - g.x, y - g.y, pose.z - g.z)
  bird.rotation.order = 'YXZ' // body pitch about the bird's own wing axis
  bird.rotation.set(pitch, yaw, 0)
  bird.scale.setScalar(VULTURE_SCALE)
  return y - depth - bg
}

/** The burning of the steppe (design.md §19.8/§19.13, point 145a): in the
 *  cured dry-season grass of the Sahel and congo-north belts the inhabitants
 *  fire the land — Dybowski watched it at the game's own latitude, Park saw
 *  the lines of fire from the Gambia. A fire line walks downwind leaving a
 *  blackened band; a calf standing in its path is caught by the line, and
 *  the parent goes in after it — a SURRENDER of the point-134 family (grief
 *  pace, never the rescue burst, no defence roll). The fire never touches
 *  the traveller (any player effect would be a §14 design decision). */
const INITIAL_FIRE_STATE = {
  mode: 'idle' as 'idle' | 'burning' | 'smoulder',
  x: 0,
  z: 0,
  heading: 0,
  front: 2,
  timer: 90, // first ignition chance ~a minute and a half in
  victim: null as Animal | null,
  keeper: null as Animal | null,
}
const FIRE_STATE = { ...INITIAL_FIRE_STATE }
/** Light the fire line at (x, z) walking along `heading`. Module scope (point
 *  258): the DEV-only `window.__wildlife.igniteFire` hook and the SHIPPED
 *  debug-menu trigger light exactly the same fire — the deployed build has no
 *  window hook, so the ignition entry point cannot live inside one. */
function igniteFireAt(x: number, z: number, heading: number): void {
  FIRE_STATE.mode = 'burning'
  FIRE_STATE.x = x
  FIRE_STATE.z = z
  FIRE_STATE.heading = heading
  FIRE_STATE.front = 2
  FIRE_STATE.victim = null
  FIRE_STATE.keeper = null
}
// The line's speed, extent, shape and scar live in balance.grassFire; the
// geometry in grassFireFront.ts, the drawing in burnScarNode.ts (the scar and
// ember edge on the ground) and grassFireMaterials.ts (flames, smoke).
const FIRE_COOLDOWN_SECONDS = 300
const FIRE_TRAP_SECONDS = 3
// GRIEF, not a rescue (point 134): the parent walks into the fire after its
// calf — its own pace, off the rescue burst, and it never rolls a defence.
const FIRE_PLUNGE_SPEED = 5.5
/** How long after burn-out the ember edge keeps glowing, seconds. */
const FIRE_EMBER_AFTERGLOW = 8
// Scratch for the single fire slot. setBurnScar copies these values into uniforms.
const FIRE_SCAR_LOOK: BurnScarLook = {
  scarStrength: 0,
  emberStrength: 0,
  edgeSoft: 0,
  jag: 0,
  darkness: 0,
  emberDepth: 0,
}
/** Prey dodge an elephant only when it comes this close, and a touch slower
 *  than the elephant, so a head-on herd still tramples them now and then. */
const PREY_PANIC_RADIUS = 3.2
const PREY_PANIC_SPEED = 1.35
/** Max turn rate (rad/s) for a prey's dodge/flee facing: responsive enough to
 *  dart aside, capped so the heading can never snap between two threats. */
const PREY_DODGE_TURN = 8
/** Universal cap (rad/s) on every animal's rendered facing (design.md §19):
 *  each frame's desired heading only steers the persistent facing, so no
 *  behavior boundary can flip the body around within a frame. */
const FACE_TURN = 7
/** A dodge disengages only well past its trigger ring (hysteresis), so an
 *  elephant tailing its prey cannot flap the dodge on and off at the ring. */
const PREY_PANIC_EXIT = 1.5
/** Player shyness (design.md §19): weak/prey animals and any juvenile flee the
 *  traveller's bird's-eye figure inside this ring (hysteresis via
 *  PREY_PANIC_EXIT, exactly like the elephant dodge), running slower than the
 *  default travel speed so the traveller can still overtake them. The flee is
 *  cosmetic — the collision resolution stays consequence-free (blocked at the
 *  body edge, no damage, no event) and the §19.3 walk-into-a-predator attack
 *  is untouched. Birds take to the air instead of running. */
const PLAYER_SHY_RADIUS = 6
const PLAYER_SHY_SPEED = 4.2
const BIRD_FLY_LIFT = 2.6 // world units of climb at full flight
// The airborne bird's blended climb and settle rates (lift fraction per
// second) — the former shy-flight ramp, kept so the flight never pops.
const BIRD_CLIMB_RATE = 1.5
const BIRD_DESCEND_RATE = 0.8

// Aerial predators (design.md §19.19). The fixed motion constants of the
// scripted hunt; the calibratable ones come from balance.birdFlight.
const RAPTOR_CRUISE_SPEED = 14 // the stooper's set-up flight and the departure
const RAPTOR_STRIKE_REACH = 0.8
const RAPTOR_SETUP_SECONDS = 1.5 // seen circling high before the plunge
const RAPTOR_FEED_SECONDS = 6
const RAPTOR_LEAVE_SECONDS = 14 // hard cap on the departure (I4); it usually leaves the frame first
const RAPTOR_RENDER_SCALE = 1.6
const RAPTOR_SPAWN_OUT = 12 // spawn step beyond the view, as the scavenger flock's
/** The adult plover's flight height on its way home (render: the lure return). */
const PLOVER_FLIGHT_Y = 1.2

function aerialHuntCfg(): AerialHuntCfg {
  const bf = balance.birdFlight
  return {
    highY: bf.stoopHighY,
    lowY: bf.stoopLowY,
    cruiseSpeed: RAPTOR_CRUISE_SPEED,
    diveSpeed: bf.diveSpeed,
    chaseSpeed: bf.chaseSpeed,
    strikeReach: RAPTOR_STRIKE_REACH,
    setupSeconds: RAPTOR_SETUP_SECONDS,
    diveCatchChance: bf.diveCatchChance,
    chaseCatchChance: bf.chaseCatchChance,
    deadline: bf.huntDeadline,
    feedSeconds: RAPTOR_FEED_SECONDS,
    leaveSeconds: RAPTOR_LEAVE_SECONDS,
  }
}

/** A prey bird's flight height above its ground (0 on the ground). */
function birdFlightY(a: Animal): number {
  if (!isAirborne(a.air)) return 0
  return a.lure?.returning ? PLOVER_FLIGHT_Y : (a.air?.lift ?? 0) * BIRD_FLY_LIFT
}

/** The raptor geometries, built once on first use. */
let raptorGeoCache: Map<AerialPredatorId, THREE.BufferGeometry> | null = null
function raptorGeo(id: AerialPredatorId): THREE.BufferGeometry {
  if (!raptorGeoCache) raptorGeoCache = new Map()
  let g = raptorGeoCache.get(id)
  if (!g) {
    g = buildRaptor(RAPTOR_PLUMAGE[id])
    raptorGeoCache.set(id, g)
  }
  return g
}

/** The one running aerial hunt (design.md §19.19) — a singleton like the
 *  scripted lion hunt. `force` (dev hook / staged verification) starts one on
 *  the next frame, optionally with a named raptor. */
const RAPTOR_STATE: {
  hunt: AerialHunt | null
  prey: Animal | null
  force?: AerialPredatorId | true
  /** Every phase the current/last hunt passed through (verification). */
  phases: string[]
  /** The current/last hunt's outcome, kept past its despawn (verification). */
  outcome?: AerialHunt['outcome']
  /** Whether the struck bird was airborne at the strike (read by the live check). */
  strikeAirborne?: boolean
} = { hunt: null, prey: null, phases: [] }
/** Family life (design.md §19): a calf keeps within the calibratable leash
 *  radius of its parent (balance.family.followRadius, read fresh per frame so
 *  the debug edit applies live), and a parent moves between an approaching
 *  predator and its calf to guard it, standing off a short distance in front
 *  of the young. */
const YOUNG_FOLLOW_SPEED = 4.5
/** The straggler's roll (design.md §19.8, point 363): a calf that SURVIVED a
 *  hunt aimed at it may be left lame. Deterministic per event, hashed from
 *  phase and position like the defence roll. */
function lameAfterHunt(calf: Animal) {
  if (calf.dead || !calf.young) return
  // fract(sin·43758) spreads near-uniformly on [0, 1); |sin| alone would skew the chance low.
  const h = Math.sin(calf.phase * 91.3 + calf.x * 57.1 + calf.z * 211.9) * 43758.5453
  const roll = h - Math.floor(h)
  if (lamenessRoll(true, balance.straggler.lameChance, roll)) calf.lame = 0
}
const GUARD_RADIUS = 12
const GUARD_STANDOFF = 2.2
/** Calf predation (design.md §19): while the hunt runs, the parent does not
 *  flee — it holds itself between hunter and calf (PARENT_BLOCK_OFFSET), a
 *  living shield on the escape line; a hunter that reaches the blocking parent
 *  (PARENT_TAKE_DIST) meets the defence roll — driven off, killed, or it takes
 *  the parent in the calf's place and the calf escapes uncaught. If the parent
 *  cannot reach its station in time and the calf is caught, it does not die at
 *  once — it struggles for CAUGHT_DURATION seconds first (no stain/shrink
 *  yet), while the parent charges the predator; reaching it
 *  (PARENT_SACRIFICE_DIST) it rolls the same defence, and if taken the calf
 *  escapes, while a parent that only got close (PARENT_TOO_LATE_DIST) by the
 *  time the window ends is eaten alongside the calf. */
const CAUGHT_DURATION = 5
// Rotating throttle for the 203(A) anchoring asserts (~1/13 of animals per frame).
let ASSERT_TICK = 0
// The juvenile hunt bias (point 245) is the calibratable balance.family.juvenilePreyBias.
const CALF_HUNT_SEEK = 45 // radius around the player within which a huntable calf is picked
const CALF_CATCH_DIST = 0.9 // the predator catches the chased calf within this
/** The hunted calf bolts instead of standing at its parent, but slower than its
 *  hunter, so it is visibly run down in the open (design.md §19). */
const CALF_FLEE_SPEED = 3.8
/** Inside this radius the predator pounces straight at the calf, bypassing its
 *  turn-rate limit: with speed 5.6 and turn 3 the minimum turning circle is
 *  ~1.9 — wider than the catch distance — so a near-stationary (nursing) calf
 *  could otherwise be orbited forever and never caught. */
const CALF_POUNCE_RADIUS = 3
const PARENT_SACRIFICE_DIST = 1.3 // parent reaches the predator → sacrifices itself
const PARENT_TOO_LATE_DIST = 3.2 // parent only this close when the window ends → both eaten
/** The vigil (point 121): the bereaved parent holds this close to the carcass. */
const VIGIL_HOLD_DIST = 1.5
/** The blocking station sits this far from the hunted calf toward the hunter —
 *  beyond the catch reach (CALF_CATCH_DIST), so a closing hunter meets the
 *  shield first. The rescue burst carries the shield faster than the calf's
 *  flee (so it holds the moving station) and faster than the hunter (so the
 *  hunter meets the shield), and the hunter takes a blocking parent within
 *  PARENT_TAKE_DIST. All four rescue drives — charge, shield, guard, wade —
 *  run at the ONE burst-derived speed (point 127): rescueSpeed(
 *  balance.family.rescueBurst), computed fresh each frame so the debug edit
 *  applies live. */
const PARENT_BLOCK_OFFSET = 1.8
const PARENT_TAKE_DIST = 1.0
/** Species whose calves a predator hunt can target (design.md §19). The
 *  giraffe joined with point 124 — its calves are run down by the LION only
 *  (the food web gates the predator pick), and its parent's charge may end in
 *  the kick instead of the sacrifice. */
const CALF_HUNT_SPECIES = ['zebra', 'wildebeest', 'antelope', 'warthog', 'giraffe'] as const
/** Species whose parent can defend its young through the SHARED resolution core
 *  (caught countdown → charge/shield → drive-off/kill/taken, and the vigil) —
 *  the grazers PLUS the lion (point 145c): a lioness defends her cub against a
 *  hyena hunt exactly through that one path. The lion is deliberately NOT a
 *  CALF_HUNT_SPECIES, so the prey-behaviour loops (gambol into water, flee, the
 *  grazer vicinity seed, the food-web hunt pick) never touch it — only the
 *  resolution core reaches the lioness, invoking the one parentAttackOutcome
 *  matrix against the one LION_STATE hunt (predator = hyena). No second hunt
 *  state (the points 121(f)/130/146 architecture line). */
const FAMILY_DEFEND_SPECIES = [...CALF_HUNT_SPECIES, 'lion'] as const
/** Duration of the rendered defence strike (design.md §19.8, points 124/125):
 *  any parent that drove the hunt off rears and strikes before settling. */
const PARENT_KICK_SECONDS = 0.8

/** Distance from the nearest LIVE vigil-keeper to the given carcass point, or
 *  Infinity with none (point 121) — a dead keeper guards nothing. Feeds
 *  vigilBlocksLanding for both vulture landing gates (kill flock, scavenger). */
function nearestVigilKeeperDist(herds: Record<Species, Animal[]>, x: number, z: number): number {
  let best = Infinity
  for (const sp of CALF_HUNT_SPECIES) {
    for (const a of herds[sp]) {
      if (a.dead || a.vigil === undefined) continue
      const d = Math.hypot(a.x - x, a.z - z)
      if (d < best) best = d
    }
  }
  return best
}
/** Calf play and water accidents (design.md §19): calves gambol on a per-calf
 *  cycle; a calf that ends up on open water struggles there, its parent wades
 *  in and pulls it back to land, and near a waterfall the current takes any of
 *  them over the falls — a calf that goes over is followed by its plunging
 *  parent, which dies with it. */
// Bout length and play range are calibratable (balance.family.gambolBoutSeconds
// / .gambolRange, read fresh per frame); only the idle gap between bouts and
// the hop speed stay fixed here.
const GAMBOL_IDLE_SECONDS = 12 // gap between play bouts
const GAMBOL_SPEED = 2.2
const CALF_DRIFT_DEG = 0.06 // deg/s downstream drift of a struggling calf
const RESCUE_REACH = 1.2 // parent this close pulls the calf out
const RETURN_SPEED = PREY_WALK_SPEED // walking back to the rescue entry — the ordinary walk the burst is measured against
const FALLS_DEATH_RADIUS_DEG = 0.2 // in water this close to a fall = swept over
// GRIEF, not a rescue (point 127): the plunge after a swept-over calf cannot
// save it — it stays on its own speed, off the rescue burst.
const PLUNGE_SPEED = 5.5 // a parent rushing after its swept-over calf
const PLUNGE_REACH = 1
const STRUGGLE_SELF_RESCUE = 25 // s after which an unaided calf clambers out
// GRIEF, not a rescue (point 127): the calf is already dead — this charge
// saves nobody and stays on its own speed, off the rescue burst. So does the
// point-121 vigil walk (YOUNG_FOLLOW_SPEED in the vigil pre-pass).
const TRAMPLE_GRIEF_SPEED = 6.5 // a parent rushing the elephant that trampled its calf
// Grief window; an unresolved charge clears here (the I4 "every drama resolves"
// backstop). Widened from 12 s (point 261): the elephant is now a solid body the
// grieving parent must ROUTE AROUND to reach the front-intercept point instead
// of clipping straight through its legs, which lengthens the path — so the
// deadline is doubled to comfortably cover circling the body (~π·bodyRadius at
// TRAMPLE_GRIEF_SPEED, plus the chase after a walking elephant) before it fires.
const TRAMPLE_GRIEF_SECONDS = 24
// How far ahead of the elephant (along its heading) the grieving parent aims
// (point 259): it must reach the elephant's FRONT to be crushed, so the moving
// elephant travels toward it (the trampleKills direction condition). Kept BELOW
// TRAMPLE_RADIUS (1.5) so a parent standing on the front point is already inside
// the trample reach AND ahead of the feet — reaching a flank or the rear does
// not kill, the parent keeps steering to get in front, and the
// TRAMPLE_GRIEF_SECONDS deadline still resolves the grief regardless.
const GRIEF_FRONT_REACH = 1
// OPEN (design.md §19, CLAUDE.md §7.1 pt.12): tree-climbing-to-flee (e.g. a
// light animal escaping up a kopje/tree) and further new species/birds beyond
// the current roster and the added calves are not yet implemented.

/** Wildlife streaming (design.md §19): animals are kept alive while they may be
 *  on screen and only despawned well beyond the view. The view radius scales
 *  with the bird's-eye zoom; the spawn chunk range is clamped for performance. */
const VIEW_AT_ZOOM1 = 100
const SPAWN_MARGIN = 18
const DESPAWN_MARGIN = 60
const SPAWN_RANGE_MIN = 4
// A radius that exceeds the frustum out to the F3-report wide zoom (~2.2x): the
// range grid must cover the spawn radius so no herd is missing inside the
// rendered frame at a wide zoom (point 195; the point-171 flora fix, applied to
// wildlife). Beyond this cap animals are sub-pixel and the far sheet takes over.
const SPAWN_COVER_RADIUS_MAX = 288
const SPAWN_RANGE_MAX = Math.ceil(SPAWN_COVER_RADIUS_MAX / CHUNK_SIZE)
/** Scavenging (design.md §19): a trampled/other-death carcass draws its own
 *  vulture flock (point 251) that flies in, lands and consumes it, dissolving
 *  it like a lion kill. */
const CARCASS_DISSOLVE_SECONDS = 9
/** Point 319's shrink bookkeeping (dev assert "shrinking carcass has no
 *  feeder"): every feeder (landed scavenger flock, feeding predator, kill
 *  flock at a remnant) registers the carcass it worked; the Herds frame checks
 *  each dead body's dissolve against its last value and clears the set. Shared
 *  module state because the feeders run in three components' frames; dev
 *  builds only, so production retains no fed carcass. */
const SHRINK_FED = new Set<object>()
const SHRINK_PREV = new WeakMap<object, number>()
/** A feeding predator stands this far from its victim, on the side it came
 *  from (feedFlank) — the old fixed +x/+z flank's own distance. */
const FEED_FLANK_DIST = Math.hypot(0.7, 0.25)
/** Fast glide: the flights start beyond the view ring (design.md §19), so the
 *  birds must cover real distance to arrive while their reason still holds. */
const VULTURE_SCAVENGE_SPEED = 16
/** Render scale of every vulture: the geometry is built true to size (point 1498). */
const VULTURE_SCALE = VULTURE_SHAPE.renderScale
const VULTURE_FLY_SPEED = 16

/** Drift boost of the current close to a fall (mirrors the traveller's drift
 *  §11 but with local, decorative constants). */
const FALLS_DRIFT_BOOST = 4
const FALLS_DRIFT_RADIUS_DEG = 0.5

/** Grid cell size for the runtime separation pass (≥ 2·max body radius). */
const SEPARATION_CELL = 4
// Body separation acts as a bounded force (units/s), not a per-frame teleport:
// clamped corrections cannot vibrate against the behaviours' own steps.
const SEPARATION_MAX_SPEED = 2.2

/**
 * The hold-Ctrl label layer's view of the herds (design.md §17.8): the streamed
 * animals this scene currently holds, handed to the pure source rule
 * (wildlifeActorSource.ts), which decides what the frame really drew and which
 * of them is concealed.
 */
function pushWildlifeActors(out: LabelledActor[]): void {
  const herds = ACTIVE_HERDS
  if (herds === null) return
  pushHerdActors(herds, ACTIVE_DRAW_FRAME, out)
}

/**
 * Live animals near a point as collision circles `[x, z, radius]` (design.md
 * §19): the bird's-eye traveller collides with animals instead of walking
 * through them. Reads the streamed herds shared each frame via ACTIVE_HERDS;
 * carcasses are passable. The Wildlife component registers this with
 * `setAnimalCollider` so the movement loop can call it (see wildlifeCollision).
 *
 * The circle comes from the transform the RENDERER composed for that instance
 * (point 378), never from the behaviour position: the drawn body carries the
 * render offsets — the idle shuffle (up to ~1.1 units, more than a grazer's
 * whole body), the drink/bathe slide to the bank (measured up to 8.9 units),
 * the caught struggle, the crocodile's ambush placement — and a collider built
 * from `a.x`/`a.z` therefore sat BESIDE the animal: the traveller walked
 * through the drawn body and was blocked on empty ground next to it (the user's
 * report). An animal the last pass did not draw contributes nothing, so an
 * unrendered body leaves no phantom collider either (the point-129 rule).
 */
function nearAnimalObstacles(px: number, pz: number, radius: number): Array<[number, number, number]> {
  const herds = ACTIVE_HERDS
  if (!herds) return []
  const out: Array<[number, number, number]> = []
  for (const sp of SPECIES) {
    const br = BODY_RADIUS[sp]
    for (const a of herds[sp]) {
      const circle = drawnCollisionCircle(a, br, ACTIVE_DRAW_FRAME)
      if (circle === null) continue
      const [cx, cz, r] = circle
      if (Math.abs(cx - px) < radius + r && Math.abs(cz - pz) < radius + r) out.push(circle)
    }
  }
  return out
}

// Wildlife placement salts the seed so it decorrelates from the terrain
// scatter that shares hashChunk (design.md §19).
const hash = (cx: number, cz: number, i: number, seed: number): number => hashChunk(cx, cz, i, seed ^ 0xa51ce5)

/** Distance (degrees) to the nearest waterfall (design.md §4.4/§19). */
function fallsDistanceDeg(lat: number, lon: number): number {
  let best = Infinity
  for (const wf of WATERFALLS) {
    const d = Math.hypot(lat - wf.lat, lon - wf.lon)
    if (d < best) best = d
  }
  return best
}

/** Nearest land spot around a water point (probing rings outward): the walk-
 *  back target of a rescue when the fall-in point was never seen on land.
 *  Two passes: proper dry land first, then any non-water cell regardless of
 *  height — the widened river mouths (point 136) carve broad low aprons
 *  where nothing clears the dry bar for many units, and a low coast cell is
 *  still better than leaving an animal standing in the open sea. */
function findLandNear(x: number, z: number, seed: number): { x: number; z: number } {
  for (const minHeight of [0.05, -Infinity]) {
    for (let r = 1; r <= 14; r += 1.5) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2
        const nx = x + Math.cos(ang) * r
        const nz = z + Math.sin(ang) * r
        const ll = worldToLatLon(nx, nz)
        const t = sampleTerrain(ll.lat, ll.lon, seed)
        if (t.type !== 'water' && t.type !== 'ocean' && t.height > minHeight) return { x: nx, z: nz }
      }
    }
  }
  return { x, z } // mid-lake with no bank in reach — hold position
}

/** Inward water normal at (x, z): a unit vector pointing toward nearby
 *  impassable water (river/lake/ocean), or null when no water is close
 *  (design.md §19.5, point 222). A cheap 8-point ring sample, called only when a
 *  separation push is about to shove an animal toward water — the pinned-at-edge
 *  pair then parts along the shore tangent instead of being reverted by the
 *  water setback every frame. */
function waterNormalAt(x: number, z: number, seed: number): [number, number] | null {
  let nx = 0
  let nz = 0
  let hits = 0
  const r = 2.5
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2
    const ll = worldToLatLon(x + Math.cos(ang) * r, z + Math.sin(ang) * r)
    const t = sampleTerrain(ll.lat, ll.lon, seed).type
    if (t === 'water' || t === 'ocean') {
      nx += Math.cos(ang)
      nz += Math.sin(ang)
      hits++
    }
  }
  if (hits === 0) return null
  const m = Math.hypot(nx, nz)
  if (m < 1e-6) return null
  return [nx / m, nz / m]
}

/** Nearest river/lake WATER cell to (x, z) — the inverse of findLandNear, for
 *  re-anchoring a beached crocodile back onto its home water (design.md §19.16,
 *  point 242). Skips the ocean (never a crocodile's home); returns null when no
 *  river/lake water is within reach so the caller can hold position rather than
 *  teleport the croc across dry land. */
function findWaterNear(x: number, z: number, seed: number): { x: number; z: number } | null {
  for (let r = 1; r <= 14; r += 1.5) {
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2
      const nx = x + Math.cos(ang) * r
      const nz = z + Math.sin(ang) * r
      const ll = worldToLatLon(nx, nz)
      if (sampleTerrain(ll.lat, ll.lon, seed).type === 'water') return { x: nx, z: nz }
    }
  }
  return null
}

/** Region prey pool at a world point (point 124): a victim hunt may only
 *  target a species the region's own pool holds — the region-fit gate for the
 *  calf pick, matching the fit the generic hunt applies via REGION_PREY. */
function regionPreyAt(x: number, z: number): PreyKind[] {
  const ll = worldToLatLon(x, z)
  return REGION_PREY[regionAt(ll.lat, ll.lon)] ?? REGION_PREY.east
}

/** A predator does not strip its kill bare (design.md §19): when it walks off,
 *  a small remnant of the prey stays behind at the site — a carcass scrap the
 *  kill-circling flock then descends on and finishes. It takes over from the
 *  carcass at the carcass's own final size and yaw (point 453), and is only
 *  laid when the herd mesh will draw it — otherwise there is no remnant and
 *  the kill flock leaves with the predator. */
function spawnRemnant(
  sp: Species,
  at: { x: number; z: number; rot: number; young?: boolean },
  seed: number,
): Animal | null {
  const herds = ACTIVE_HERDS
  if (!herds) return null
  if (!remnantDrawable(herds[sp].length, herdCapacity(sp))) return null
  const ll = worldToLatLon(at.x, at.z)
  const base = (PREY_SCALE as Partial<Record<Species, number>>)[sp] ?? 1
  const remnant: Animal = {
    x: at.x,
    z: at.z,
    y: Math.max(0.02, sampleTerrain(ll.lat, ll.lon, seed).height),
    rot: at.rot,
    scale: base * balance.hunt.remnantScale * (at.young ? balance.hunt.remnantYoungFactor : 1),
    phase: 0,
    dead: true,
    deathCause: 'remnant',
    remnant: true,
  }
  herds[sp].push(remnant)
  return remnant
}

function emptyHerds(): Record<Species, Animal[]> {
  return {
    elephant: [], giraffe: [], zebra: [], wildebeest: [], antelope: [], warthog: [], flamingo: [], crocodile: [], plover: [],
    lion: [], cheetah: [], leopard: [], hyena: [],
  }
}

const MAASAI_VILLAGE = PLACES.find((p) => p.id === 'maasai-village')

/** Populate one chunk's deterministic herd/flock into the shared herd arrays,
 *  tagging each animal with its chunk key so it can be streamed out later. */
function spawnChunk(herds: Record<Species, Animal[]>, ccx: number, ccz: number, seed: number, day: number): void {
  const key = `${ccx},${ccz}`
  const roll = hash(ccx, ccz, 0, seed)
  const ax = (ccx + hash(ccx, ccz, 1, seed)) * CHUNK_SIZE
  const az = (ccz + hash(ccx, ccz, 2, seed)) * CHUNK_SIZE
  const ll = worldToLatLon(ax, az)
  const anchor = sampleTerrain(ll.lat, ll.lon, seed)

  // Flamingo flocks gather at lake shores regardless of biome roll.
  const lakeD = lakeDistance(ll.lat, ll.lon, 1)
  if (lakeD < 0.42 && roll < 0.7) {
    placeGroup(herds.flamingo, ccx, ccz, ax, az, 8 + Math.floor(roll * 10), 3.5, seed, 1.4, BODY_RADIUS.flamingo, true, undefined, key)
    return
  }

  // Crocodiles lie in the rivers and lakes themselves (design.md §19.16,
  // point 130): a water anchor in crocodile country seeds one or two hidden
  // ambushers ON water cells — never on land, never in the ocean.
  if (anchor.type === 'water' && roll < 0.5) {
    const region = regionAt(ll.lat, ll.lon)
    if ((CROCODILE_REGIONS as readonly string[]).includes(region)) {
      const n = 1 + Math.floor(hash(ccx, ccz, 3, seed) * 2)
      for (let i = 0; i < n; i++) {
        if (herds.crocodile.length >= MAX_INSTANCES.crocodile) break
        const x = ax + (hash(ccx, ccz, 30 + i * 2, seed) - 0.5) * 8
        const z = az + (hash(ccx, ccz, 31 + i * 2, seed) - 0.5) * 8
        const cll = worldToLatLon(x, z)
        const ct = sampleTerrain(cll.lat, cll.lon, seed)
        if (!crocodileAllowedAt(ct.type, cll.lat, cll.lon)) continue
        // Anchor to the RENDERED water sheet, not the carved bed (point 187 —
        // the point-152 class): the hidden pose offsets from a.y so only the eye
        // knobs break the surface; anchored to the bed the whole crocodile sat
        // ~SURFACE_LIFT below the ribbon (deeper on lakes). renderedSheetY, not
        // waterSurfaceY (point 274): the canoe-float height carries a local-bed
        // floor that on a cross-sloping bank stands up to ~0.22 ABOVE the drawn
        // ribbon row — a croc anchored there rode its waterline proud of the
        // visible sheet, body exposed. Fallbacks: the float height, then bed +
        // 0.3 (the river SURFACE_LIFT) should both miss on an edge texel.
        const cws = renderedSheetY(cll.lat, cll.lon, seed) ?? waterSurfaceY(cll.lat, cll.lon, seed, ct.height)
        herds.crocodile.push({
          x, z, y: cws ?? ct.height + 0.3, rot: hash(ccx, ccz, 34 + i, seed) * Math.PI * 2,
          scale: 0.9 + hash(ccx, ccz, 35 + i, seed) * 0.3, phase: hash(ccx, ccz, 36 + i, seed), chunk: key,
        })
      }
    }
    return
  }

  // The rinderpest carrion (design.md §16/§19.15, point 133): while
  // Maasailand stands STRUCK (1891-92), the plague's wildlife toll lies on
  // ANY land chunk within the struck radius (widened for point 168) — not only
  // savanna: dead wildebeest and antelope the vultures and scavengers then
  // work like any carcass. Date-dependent by design: the same chunk in 1890
  // spawns living herds instead. The Maasai village sits by Kilimanjaro/Meru,
  // so gating on a savanna ANCHOR left the standard-zoom player at the rocky
  // village with nothing (few savanna chunks stream in the small view ring);
  // the wide-zoom check saw plenty only because it streamed far-out savanna.
  // roll < 0.5 keeps living herds on the OTHER near-village chunks (so the
  // family dramas still stage), and the branch fires only at struck dates, so
  // ordinary play (and every check that ends at 1890) is untouched.
  if (
    anchor.type !== 'ocean' &&
    anchor.type !== 'water' &&
    anchor.height > 0.05 &&
    roll < 0.5 &&
    MAASAI_VILLAGE
  ) {
    const distDeg = Math.hypot(ll.lat - MAASAI_VILLAGE.lat, ll.lon - MAASAI_VILLAGE.lon)
    const phase = rinderpestPhaseAtDay('maasai', day, START_YEAR)
    if (rinderpestCarrionActive(phase, distDeg)) {
      const sp2: Species = hash(ccx, ccz, 40, seed) < 0.6 ? 'wildebeest' : 'antelope'
      const n = 1 + Math.floor(hash(ccx, ccz, 41, seed) * 3)
      for (let i = 0; i < n && herds[sp2].length < MAX_INSTANCES[sp2]; i++) {
        const x = ax + (hash(ccx, ccz, 42 + i * 2, seed) - 0.5) * 10
        const z = az + (hash(ccx, ccz, 43 + i * 2, seed) - 0.5) * 10
        const cll = worldToLatLon(x, z)
        const ct = sampleTerrain(cll.lat, cll.lon, seed)
        if (ct.type === 'ocean' || ct.type === 'water' || ct.height <= 0.05) continue
        herds[sp2].push({
          x, z, y: Math.max(0.02, ct.height), rot: hash(ccx, ccz, 46 + i, seed) * Math.PI * 2,
          scale: 0.9 + hash(ccx, ccz, 47 + i, seed) * 0.2, phase: hash(ccx, ccz, 48 + i, seed), chunk: key,
          dead: true,
          deathCause: 'plague',
          plague: true,
        })
      }
      return
    }
  }

  // Ground-nesting plovers (design.md §19.8, point 145b): a nest on open
  // savanna — the parent at its fixed nest spot with two chicks beside it.
  if (anchor.type === 'savanna' && roll >= 0.68 && roll < 0.72) {
    if (herds.plover.length + 3 <= MAX_INSTANCES.plover) {
      const parent: Animal = {
        x: ax, z: az, y: Math.max(0.02, anchor.height), rot: hash(ccx, ccz, 50, seed) * Math.PI * 2,
        scale: 1, phase: hash(ccx, ccz, 51, seed), chunk: key,
        nest: { x: ax, z: az },
      }
      herds.plover.push(parent)
      for (let i = 0; i < 2; i++) {
        const chick: Animal = {
          x: ax + (hash(ccx, ccz, 52 + i, seed) - 0.5) * 0.8,
          z: az + (hash(ccx, ccz, 54 + i, seed) - 0.5) * 0.8,
          y: Math.max(0.02, anchor.height), rot: hash(ccx, ccz, 56 + i, seed) * Math.PI * 2,
          scale: 0.9, phase: hash(ccx, ccz, 58 + i, seed), chunk: key,
          young: true, parent,
        }
        herds.plover.push(chick)
      }
    }
    return
  }

  // A lioness with her cub (design.md §19.8, point 145c): the apex predator
  // read from the other side — a mother. Seeded on open savanna only where a
  // hyena hunt is possible (REGION_PREDATORS holds the hyena — the eastern and
  // southern plains), so the drawn threat is always region-true. The lioness
  // carries .child; the cub is her defended young — the shared resolution core
  // (FAMILY_DEFEND_SPECIES) runs the hyena hunt, shield and sacrifice on them.
  if (anchor.type === 'savanna' && roll >= 0.72 && roll < 0.735) {
    const region = regionAt(ll.lat, ll.lon)
    if (REGION_PREDATORS[region]?.includes('hyena') && herds.lion.length + 2 <= MAX_INSTANCES.lion) {
      const lioness: Animal = {
        x: ax, z: az, y: Math.max(0.02, anchor.height), rot: hash(ccx, ccz, 60, seed) * Math.PI * 2,
        scale: 1, phase: hash(ccx, ccz, 61, seed), chunk: key,
      }
      const cub: Animal = {
        x: ax + (hash(ccx, ccz, 62, seed) - 0.5) * 1.6,
        z: az + (hash(ccx, ccz, 63, seed) - 0.5) * 1.6,
        y: Math.max(0.02, anchor.height), rot: hash(ccx, ccz, 64, seed) * Math.PI * 2,
        scale: 0.55, phase: hash(ccx, ccz, 65, seed), chunk: key,
        young: true, parent: lioness,
      }
      lioness.child = cub
      herds.lion.push(lioness, cub)
    }
    return
  }

  let species: Species | null = null
  let count = 0
  if (anchor.type === 'savanna') {
    // The ambient grazer herd is drawn from the region's own pool (point 208
    // A2): the old fixed roll bands placed giraffe/zebra/wildebeest on ANY
    // savanna, contradicting the hunt/vicinity rules that region-gate them.
    species = ambientSavannaSpecies(regionAt(ll.lat, ll.lon), roll)
    if (species) count = species === 'elephant' ? 5 : species === 'giraffe' ? 3 : species === 'warthog' ? 4 : 7
  } else if (anchor.type === 'jungle') {
    if (roll < 0.06) {
      species = 'elephant'
      count = 3
    }
  } else if (anchor.type === 'desert') {
    if (roll < 0.05) {
      species = 'antelope'
      count = 4
    }
  }
  if (!species) return
  // Elephants placed together share a herd id (stable per chunk) so they move
  // as one; other species roam/graze individually.
  const herdId = species === 'elephant' ? ccx * 1000003 + ccz : undefined
  placeGroup(herds[species], ccx, ccz, ax, az, count, 7, seed, species === 'elephant' ? 1 : 0.9, BODY_RADIUS[species], false, herdId, key, species)
}

function placeGroup(
  list: Animal[],
  ccx: number,
  ccz: number,
  ax: number,
  az: number,
  count: number,
  spread: number,
  seed: number,
  baseScale: number,
  bodyRadius: number,
  shoreline: boolean,
  herdId?: number,
  chunkKey?: string,
  species?: Species,
) {
  const placedStart = list.length
  for (let i = 0; i < count; i++) {
    const r1 = hash(ccx, ccz, 10 + i * 3, seed)
    const r2 = hash(ccx, ccz, 11 + i * 3, seed)
    const r3 = hash(ccx, ccz, 12 + i * 3, seed)
    let x = ax + (r1 - 0.5) * spread * 2
    let z = az + (r2 - 0.5) * spread * 2
    const sc = baseScale * (0.85 + r3 * 0.3)
    // Spawn spacing (design.md §19): part the newcomer from already-placed
    // herd-mates before the terrain check, so no two animals of one group spawn
    // inside one another. Deterministic — only hash-derived positions feed in.
    for (let iter = 0; iter < 4; iter++) {
      const neighbors: Array<[number, number, number]> = []
      for (let j = placedStart; j < list.length; j++) {
        const b = list[j]
        neighbors.push([b.x, b.z, bodyRadius * (sc + b.scale)])
      }
      const [dx, dz] = separationPush(x, z, neighbors)
      if (dx === 0 && dz === 0) break
      x += dx * 2 // only the newcomer moves, so take the full correction
      z += dz * 2
    }
    const ll = worldToLatLon(x, z)
    const s = sampleTerrain(ll.lat, ll.lon, seed)
    if (shoreline) {
      // Flamingos stand in shallow water or on the bank.
      if (s.type !== 'water' && s.height > 0.6) continue
    } else if (s.type === 'ocean' || s.type === 'water' || s.height <= 0.05) {
      continue
    }
    const animal: Animal = {
      x,
      z,
      // A shoreline wader stands in ITS OWN shallow water (point 196): legs in
      // the rendered sheet, clamped to the local bed — the flat 0.02 buried
      // whole flocks on elevated lakes and floated them over low banks.
      y: shoreline
        ? s.type === 'water'
          ? waderStandY(s.height, waterSurfaceY(ll.lat, ll.lon, seed, s.height))
          : Math.max(0.02, s.height)
        : Math.max(0.02, s.height),
      rot: r3 * Math.PI * 2,
      scale: sc,
      phase: r1 * Math.PI * 2,
      ...(herdId !== undefined ? { herd: herdId } : {}),
      ...(chunkKey !== undefined ? { chunk: chunkKey } : {}),
    }
    // Animals near water periodically walk to the shore and drink
    // (design.md §19); the shore point follows the water-distance gradient.
    if (!shoreline) {
      // The dry season widens the catchment (design.md §19.13, point 120e):
      // as the land dries, animals walk to the water from farther out, so the
      // remaining rivers and lakes visibly gather the wildlife. The traveller's
      // local weather is the spawn's proxy — chunks spawn near the traveller.
      const dryness =
        (1 - CURRENT_WEATHER.wetness) * Math.min(1, Math.max(0, balance.season.weatherStrength))
      // Width-derived (point 135c): the fixed 0.35 base was a hidden
      // 0.17+0.18 of the scale-true river width — the 136 widening ate the
      // drinking belt and starved the dry-season gathering.
      const catchment = drinkCatchment(RIVER_WIDTH_DEG, dryness)
      // The dry-season catchment can exceed the default 3x3 bucket reach
      // (~0.45deg); only then widen the water-distance search to 5x5 (range 2,
      // ~0.9deg) and the query radius, so the gradient does not COLLAPSE for
      // animals 0.45-0.70 from water — both probes would otherwise read the
      // saturated 0.45 and gLat=gLon=0, and they never walk to the bank
      // (point 176). The wet season keeps the cheaper range 1.
      const wideWater = catchment > 0.45
      const qr = wideWater ? 2 : 1
      const qd = wideWater ? catchment + 0.06 : 0.5
      const rd = riverDistance(ll.lat, ll.lon, qd, qr)
      const ld = lakeDistance(ll.lat, ll.lon, qd, qr)
      const wd = Math.min(ld, rd)
      if (wd > 0.02 && wd < catchment) {
        const e = 0.03
        const gLat =
          Math.min(lakeDistance(ll.lat + e, ll.lon, qd, qr), riverDistance(ll.lat + e, ll.lon, qd, qr)) -
          Math.min(lakeDistance(ll.lat - e, ll.lon, qd, qr), riverDistance(ll.lat - e, ll.lon, qd, qr))
        const gLon =
          Math.min(lakeDistance(ll.lat, ll.lon + e, qd, qr), riverDistance(ll.lat, ll.lon + e, qd, qr)) -
          Math.min(lakeDistance(ll.lat, ll.lon - e, qd, qr), riverDistance(ll.lat, ll.lon - e, qd, qr))
        const gl = Math.hypot(gLat, gLon)
        if (gl > 1e-4) {
          // Walk down the gradient only to the BANK, never into the channel;
          // a bather's target wades a small step past it into the shallow
          // edge (waterEdgeRules, design.md §19).
          const bathe = hash(ccx, ccz, 40 + i, seed) < 0.4
          const walk = drinkWalkDistance(rd, ld, bathe)
          const shoreLat = ll.lat - (gLat / gl) * walk
          const shoreLon = ll.lon - (gLon / gl) * walk
          const w = latLonToWorld(shoreLat, shoreLon)
          animal.drink = { tx: w.x, tz: w.z }
          if (bathe) animal.bathe = true
        }
      }
    }
    list.push(animal)
  }
  // Family life (design.md §19): a herd of at least three (calvesForGroup) raises juveniles that
  // keep close to a parent and nurse; the parent guards them against predators.
  // A calibratable fraction of the group are calves now (point 169), each linked
  // to its OWN distinct parent — the LAST k placed become calves of the FIRST k
  // placed, and k ≤ floor(n/2) keeps those index ranges from overlapping (so a
  // parent is never its own calf and the .child relation stays 1:1). Flamingos
  // (shoreline flocks) are excluded. Counted over the animals actually placed
  // (water spots are skipped above), so the links never reach into an earlier
  // group's animals.
  if (!shoreline) {
    const n = list.length - placedStart
    const k = calvesForGroup(n, balance.family.calfFraction)
    for (let i = 0; i < k; i++) {
      const parent = list[placedStart + i]
      const calf = list[list.length - 1 - i]
      if (parent && calf && parent !== calf) {
        calf.young = true
        calf.parent = parent
        calf.scale *= 0.55 // a small juvenile
        parent.child = calf
      }
    }
    // Elderly adults (design.md §19.18, point 265): a calibratable small
    // fraction of the FREE adults — neither parent nor calf, the middle of the
    // placed range — is old, on its own deterministic roll. Of the grazers an
    // ousted elder stands apart from its group (research §3.1); an old
    // elephant keeps its place in the herd. Only the streamed chunk spawn
    // passes `species` (placed beyond the view by SPAWN_MARGIN, which the
    // solitary distance stays inside), so no guarantee-seeded group gains an
    // animal that could step into the frame.
    if (species && hasElderVariant(species)) {
      for (let i = k; i < n - k; i++) {
        const a = list[placedStart + i]
        if (!a || a.young || a.child) continue
        if (!isElderRoll(hash(ccx, ccz, 90 + i, seed), balance.elderly.fraction)) continue
        a.elderly = true
        if (!elderTurnsSolitary(species)) continue
        const spot = solitarySpot(ax, az, a.x, a.z, balance.elderly.solitaryDistance, hash(ccx, ccz, 91 + i, seed) * Math.PI * 2)
        const sll = worldToLatLon(spot.x, spot.z)
        const st = sampleTerrain(sll.lat, sll.lon, seed)
        if (st.type === 'ocean' || st.type === 'water' || st.height <= 0.05) continue // keeps its place
        a.x = spot.x
        a.z = spot.z
        a.y = Math.max(0.02, st.height)
        // Its shore walk was measured from the group spot it left.
        a.drink = undefined
        a.bathe = undefined
      }
    }
  }
}

// Per-place seeding-attempt counter (point 102): advances once per frame in
// which that place's vicinity needed a top-up, so every attempt draws a fresh
// candidate set via vicinityAttemptSeed — a deferring frame (all bearings
// on-screen or wet) never re-tests the same frozen candidates forever.
const vicinitySeedAttempt = new Map<string, number>()
/**
 * Keep the bird's-eye vicinity of every settlement from reading empty (point
 * 102, design.md §2.5): after the normal chunk spawn, guarantee a minimum
 * presence of region-typical grazers within `vicinityRadius` of each nearby
 * settlement by seeding ONE deterministic herd — but ONLY when the normal spawn
 * produced fewer than the minimum (never additive on an already-populated
 * vicinity). Seeded animals are ordinary herd animals: seed-deterministic
 * placement, the region's own species pool, normal chunk membership (tagged
 * with the settlement's chunk, then culled by where they stand like every
 * streamed animal) and the existing spacing/capacity
 * rules. A clearance keeps them off the leave point so the player never
 * materialises inside a herd.
 */
function seedSettlementVicinity(
  herds: Record<Species, Animal[]>,
  pos: { x: number; z: number },
  seed: number,
  spawnedChunks: Set<string>,
): void {
  const min = balance.panoramaWildlife.vicinityMinAnimals
  const radius = balance.panoramaWildlife.vicinityRadius
  const CLEARANCE = 14 // world units clear of the leave point
  const SPREAD = 6
  // Count/place against a margin-shrunk ring (point 135a): edge loiterers
  // no longer satisfy the guarantee, and seeds land well inside, so the
  // count holds from the player's leave point and across wander time.
  const bounds = vicinitySeedBounds(radius, CLEARANCE, SPREAD, 10)
  for (const place of PLACES) {
    const w = latLonToWorld(place.lat, place.lon)
    if (Math.hypot(w.x - pos.x, w.z - pos.z) > radius + SPAWN_MARGIN) continue
    // Tag seeded animals with the settlement's own chunk; only seed once that
    // chunk is live (else they'd be culled at once).
    const scx = Math.floor(w.x / CHUNK_SIZE)
    const scz = Math.floor(w.z / CHUNK_SIZE)
    const chunkKey = `${scx},${scz}`
    if (!spawnedChunks.has(chunkKey)) continue
    const region = regionAt(place.lat, place.lon)
    const pool = REGION_PREY[region]
    if (!pool || pool.length === 0) continue
    // Count region-typical grazers already within the radius.
    let count = 0
    for (const sp of pool) {
      for (const a of herds[sp]) if (!a.dead && Math.hypot(a.x - w.x, a.z - w.z) <= bounds.countRadius) count++
    }
    if (count >= min) continue
    const deficit = min - count
    // Deterministic placement from the settlement id + world seed + attempt
    // index: the attempt stride makes each frame's draw EXPLORE fresh ring
    // bearings (see vicinityAttemptSeed) instead of re-testing one frozen set —
    // the old fixed seed let an idle player's static camera pin a deferring
    // draw (or a member offset on wet/low ground) in place forever, stalling
    // the guarantee one animal short (point 249).
    let h = 0
    for (const c of place.id) h = (h * 31 + c.charCodeAt(0)) | 0
    const attempt = vicinitySeedAttempt.get(place.id) ?? 0
    vicinitySeedAttempt.set(place.id, attempt + 1)
    const rand = mulberry32(vicinityAttemptSeed(seed, h, attempt))
    // Rotate through the pool from a deterministic start until a species has
    // instance capacity left (point 135a): picking ONE and giving up at its
    // cap silently starved the guarantee once the test scenarios had filled
    // that herd — the vicinity stayed one animal short.
    let species: (typeof pool)[number] | null = null
    const start = Math.floor(rand() * pool.length)
    for (let sIdx = 0; sIdx < pool.length; sIdx++) {
      const cand = pool[(start + sIdx) % pool.length]
      if (herds[cand].length + deficit <= MAX_INSTANCES[cand]) {
        species = cand
        break
      }
    }
    if (!species) continue
    // Deterministic offset candidates inside the ring, past the clearance — a
    // coastal port may face water on some bearings. Pick one OUTSIDE the frame
    // (points 165/183) so the seeded group never pops into view; the vicinity
    // radius reaches past the frame at the default zoom, so an off-screen land
    // spot almost always exists. When none does (near water, all off-screen
    // candidates are river/lake), DEFER — the null below skips this settlement
    // this frame and the moving camera exposes off-screen land next frame —
    // rather than popping a herd into view (point 183, the user's Nile report).
    const candidates: Array<readonly [number, number]> = []
    for (let k = 0; k < 14; k++) {
      const dir = rand() * Math.PI * 2
      const dist = bounds.distMin + rand() * Math.max(1, bounds.distMax - bounds.distMin)
      candidates.push([w.x + Math.cos(dir) * dist, w.z + Math.sin(dir) * dist])
    }
    const anchor = pickOffscreenLandAnchor(
      candidates,
      (x, z) => {
        const ll = worldToLatLon(x, z)
        const s = sampleTerrain(ll.lat, ll.lon, seed)
        return s.type !== 'ocean' && s.type !== 'water' && s.height > 0.05
      },
      isOnScreen,
    )
    if (!anchor) continue
    const ax = anchor[0]
    const az = anchor[1]
    // The scatter cloud, not just the anchor, must clear the frame (point 195):
    // members land within ±SPREAD, so a member near the edge could pop in. Defer
    // unless the whole SPREAD disc around the anchor is off-screen.
    let discClear = true
    for (let e = 0; e < 8; e++) {
      const ea = (e * Math.PI) / 4
      if (isOnScreen(ax + Math.cos(ea) * SPREAD, az + Math.sin(ea) * SPREAD)) {
        discClear = false
        break
      }
    }
    if (!discClear) continue
    placeGroup(herds[species], scx, scz, ax, az, deficit, SPREAD, seed, 0.9, BODY_RADIUS[species], false, undefined, chunkKey)
  }
}

/**
 * The dry season gathers life at the remaining water (point 120e, hardened by
 * 135c): once the traveller's local land has dried, the nearest OFF-screen
 * bank within RANGE is topped up to `dryShoreMinDrinkers` shore animals —
 * counted as drink-holders or seeder-tagged animals, not all of which hold a
 * drink target. The chunk spawn provides them where its hashes happen to fall
 * near a bank; where they fall short, this tops the shore up. Placement
 * derives from the seed, the bank and the traveller's chunk; the group is
 * tagged to that chunk so it streams out normally. Finds no bank → seeds
 * nothing.
 */
let shoreSeedClock = 999 // seconds since the last upkeep; start due
function seedDryShoreDrinkers(
  herds: Record<Species, Animal[]>,
  pos: { x: number; z: number },
  seed: number,
  spawnedChunks: Set<string>,
  dt: number,
): void {
  // Throttled by TIME, not frames: the guarantee needs seconds-scale upkeep
  // (per-frame re-seeding ballooned the herds, point 135) — and a frame
  // counter stretched past the verification window whenever the frame rate
  // dropped under full-regression load.
  shoreSeedClock += dt
  if (shoreSeedClock < 2) return
  shoreSeedClock = 0
  const dryness =
    (1 - CURRENT_WEATHER.wetness) * Math.min(1, Math.max(0, balance.season.weatherStrength))
  if (dryness < 0.6) return
  const min = balance.panoramaWildlife.dryShoreMinDrinkers
  const RANGE = 40 // world units around the traveller
  // Find the nearest river/lake bank cell in range (coarse ring probe).
  const pll = worldToLatLon(pos.x, pos.z)
  let bank: { x: number; z: number } | null = null
  let bd = Infinity
  for (let r = 4; r <= RANGE && !bank; r += 4) {
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2
      const lat = pll.lat + (Math.cos(ang) * r) / UNITS_PER_DEGREE
      const lon = pll.lon + (Math.sin(ang) * r) / UNITS_PER_DEGREE
      const wd = Math.min(riverDistance(lat, lon, 0.5), lakeDistance(lat, lon, 0.5))
      if (wd < RIVER_WIDTH_DEG + 0.1 && wd > RIVER_WIDTH_DEG + 0.01) {
        const t = sampleTerrain(lat, lon, seed)
        // No dry-height bar (the findLandNear lesson, point 136): the widened
        // rivers carve low aprons where nothing clears 0.05 for units around
        // the bank — a LOW bank is still a bank the animals can stand on.
        if (t.type !== 'water' && t.type !== 'ocean') {
          const w = latLonToWorld(lat, lon)
          // Only a bank whose drinking group would land OFF the rendered frame
          // (point 184, Pillar 1: the invariant harness caught the dry-shore seeder
          // popping a drinking herd into view near water — the point-183 class, a
          // DIFFERENT seeder). Seed at the nearest OFF-screen bank so the drinkers
          // drift in; the moving camera exposes one next upkeep, and the ordinary
          // chunk spawn still bases the shore. isOnScreen defaults off-screen with no
          // travel camera, so a camera-less context still seeds normally.
          if (isOnScreen(w.x + 1, w.z + 1)) continue
          const d = Math.hypot(w.x - pos.x, w.z - pos.z)
          if (d < bd) {
            bd = d
            bank = { x: w.x, z: w.z }
          }
        }
      }
    }
  }
  if (!bank) return // no qualifying off-screen bank in reach — nothing to gather at
  // Count at the BANK, and count the seeder's own animals by tag whether or
  // not their spawn roll handed them a drink walk: counting player-centred
  // drink-holders re-seeded EVERY frame while the placed group wandered or
  // missed its drink target — the herd ballooned to hundreds (point 135).
  let count = 0
  for (const sp of SPECIES) {
    for (const a of herds[sp]) {
      if (a.dead) continue
      if (!a.drink && !a.shoreSeed) continue
      if (Math.hypot(a.x - bank.x, a.z - bank.z) <= RANGE) count++
    }
  }
  if (count >= min) return
  const region = regionAt(pll.lat, pll.lon)
  const pool = REGION_PREY[region]
  if (!pool || pool.length === 0) return
  const rand = mulberry32(((seed ^ Math.round(bank.x * 7 + bank.z * 13)) + 0x77) >>> 0)
  const deficit = min - count
  // Rotate through the pool from a deterministic start until a species has
  // instance capacity left (the point-135a rotation the vicinity seeder
  // already runs): picking ONE and giving up at its cap starved the
  // guarantee whenever the fixed seed's pick happened to be a full herd —
  // the measured dryDrinkers 2/4 runs.
  let species: (typeof pool)[number] | null = null
  const start = Math.floor(rand() * pool.length)
  for (let sIdx = 0; sIdx < pool.length; sIdx++) {
    const cand = pool[(start + sIdx) % pool.length]
    if (herds[cand].length + deficit <= MAX_INSTANCES[cand]) {
      species = cand
      break
    }
  }
  if (!species) return
  const cx = Math.floor(pos.x / CHUNK_SIZE)
  const cz = Math.floor(pos.z / CHUNK_SIZE)
  const key = `${cx},${cz}`
  if (!spawnedChunks.has(key)) return
  // Place the group at a fixed (+1, +1) offset from the bank cell, spread 2.5:
  // the spawn path then hands each member that passes its water-distance
  // gate a drink target at this shore, with body spacing intact at spawn.
  // Tag the seeded so the count above sees them even after they wander or
  // never received a drink target.
  const before = herds[species].length
  placeGroup(herds[species], cx, cz, bank.x + 1, bank.z + 1, deficit, 2.5, seed, 0.9, BODY_RADIUS[species], false, undefined, key)
  for (let i = before; i < herds[species].length; i++) herds[species][i].shoreSeed = true
}

// The wildlife InstancedMeshes are MODULE singletons (point 96): fresh
// InstancedMesh objects per mount create fresh internal instance-matrix
// buffer nodes, whose generated uniform names differ — every travel remount
// then produced byte-new shader sources for the whole herd set and the
// renderer re-linked them synchronously after leavePlace().
interface WildlifeMeshPool {
  adult: Record<Species, THREE.InstancedMesh>
  calf: Record<(typeof CALF_SPECIES)[number], THREE.InstancedMesh>
  elder: Record<ElderRenderSpecies, THREE.InstancedMesh>
  material: THREE.MeshStandardNodeMaterial
  /** STRIKING crocodiles' mesh (point 274): same geometry as the hidden pool
   *  mesh but the ordinary OPAQUE fauna material — the two croc poses draw
   *  through two meshes instead of a per-instance waterline attribute (which
   *  never bound on WebGL2; see CROCODILE_FADE_BAND in fauna.ts). */
  crocStrike: THREE.InstancedMesh
  vultureGeo: THREE.BufferGeometry
  /** The folded pose of a vulture on the ground (point 1498). */
  vultureLandedGeo: THREE.BufferGeometry
  /** Raised wings: the landing flare and the take-off upstroke (point 328). */
  vultureFlareGeo: THREE.BufferGeometry
  /** The body tessellation the detailed ungulates are currently built at. */
  bodySegments: number
  /** The walking herds (work-order 414): per rigged species a body-only mesh
   *  and one instanced mesh per pivoted leg, from the settlement part builders.
   *  Only adults inside the articulated band draw here; everyone else keeps
   *  the merged body in `adult`. */
  gait: Record<RiggedHerdSpecies, HerdGaitPool>
}
interface HerdGaitPool {
  body: THREE.InstancedMesh
  legs: THREE.InstancedMesh[]
  legDefs: GoatLeg[]
  legLength: number
  cadence: number
}
function buildHerdGaitPool(sp: RiggedHerdSpecies, material: THREE.MeshStandardNodeMaterial, capacity: number): HerdGaitPool {
  const parts = buildHerdParts(sp)
  const rig = gaitRig(parts.legs)
  const mk = (geo: THREE.BufferGeometry) => {
    const m = new THREE.InstancedMesh(geo, material, capacity)
    m.castShadow = true
    m.frustumCulled = false
    m.count = 0
    m.visible = false
    return m
  }
  return { body: mk(parts.body), legs: parts.legs.map((l) => mk(l.geo)), legDefs: parts.legs, legLength: rig.legLength, cadence: rig.cadence }
}
let wildlifeMeshCache: WildlifeMeshPool | null = null
/** Scratch for the walking herds' leg matrices (work-order 414). */
const LEG_MTX = new THREE.Matrix4()
function getWildlifeMeshes(): WildlifeMeshPool {
  if (wildlifeMeshCache) return wildlifeMeshCache
  const geometries: Record<Species, THREE.BufferGeometry> = {
    elephant: buildElephant(),
    giraffe: buildGiraffe(),
    zebra: buildZebra(),
    wildebeest: buildWildebeest(),
    antelope: buildAntelope(),
    warthog: buildWarthog(),
    flamingo: buildFlamingo(),
    crocodile: buildCrocodile(),
    plover: buildPlover(),
    // Predator meshes draw revenge carcasses (point 146) and the live
    // lioness-and-cub family (point 145c).
    lion: buildLion(),
    cheetah: buildCheetah(),
    leopard: buildLeopard(),
    hyena: buildHyena(),
  }
  const calfGeometries: Record<(typeof CALF_SPECIES)[number], THREE.BufferGeometry> = {
    elephant: buildElephant(true),
    giraffe: buildGiraffe(true),
    zebra: buildZebraCalf(),
    plover: buildPloverChick(),
    wildebeest: buildWildebeestCalf(),
    antelope: buildAntelopeCalf(),
    warthog: buildWarthogCalf(),
    lion: buildLionCub(),
  }
  // Shared smooth-shaded fauna material (point 214): flat shading would fold
  // the rounded bodies back into hard polygon panels.
  const material = createFaunaMaterial()
  // The HIDDEN crocodile draws through its own material (points 246/274): same
  // fauna look plus the submersion fade below the CONSTANT geometry-local
  // waterline, so a hidden croc's body is cut out under the alpha-blended
  // water sheets instead of reading through them. Module singleton like
  // everything here.
  const crocMaterial = createCrocodileMaterial()
  const adult = {} as Record<Species, THREE.InstancedMesh>
  for (const sp of SPECIES) {
    const m = new THREE.InstancedMesh(geometries[sp], sp === 'crocodile' ? crocMaterial : material, herdCapacity(sp))
    // No croc cast shadow (point 246): a submerged body threw a crisp shadow
    // onto the river bed, which read through the ~0.9-alpha sheet exactly like
    // the body itself. The flat-on-the-water croc loses nothing visible.
    m.castShadow = sp !== 'crocodile'
    m.frustumCulled = false
    m.count = 0
    m.visible = false // shown once the herd update gives it animals
    adult[sp] = m
  }
  // STRIKING crocodiles ride fully out of the water and draw through the
  // ordinary opaque fauna material on their own mesh (point 274) — the pose
  // split replaces the per-instance waterline attribute, which never reached
  // the WebGL2 shader (the "hidden" body rendered exactly like the strike) and
  // whose WebGPU binding the point-175 crown-collapse jitter already indicted.
  const crocStrike = new THREE.InstancedMesh(geometries.crocodile, material, MAX_INSTANCES.crocodile)
  crocStrike.castShadow = false
  crocStrike.frustumCulled = false
  crocStrike.count = 0
  crocStrike.visible = false
  const calf = {} as Record<(typeof CALF_SPECIES)[number], THREE.InstancedMesh>
  for (const sp of CALF_SPECIES) {
    const m = new THREE.InstancedMesh(calfGeometries[sp], material, MAX_CALF_INSTANCES)
    m.castShadow = true
    m.frustumCulled = false
    m.count = 0
    m.visible = false
    calf[sp] = m
  }
  const elder = {} as Record<ElderRenderSpecies, THREE.InstancedMesh>
  for (const sp of ELDER_RENDER_SPECIES) {
    const m = new THREE.InstancedMesh(ELDER_BUILDERS[sp](), material, MAX_ELDER_INSTANCES)
    m.castShadow = true
    m.frustumCulled = false
    m.count = 0
    m.visible = false
    elder[sp] = m
  }
  const gait = {} as Record<RiggedHerdSpecies, HerdGaitPool>
  for (const sp of RIGGED_HERD_SPECIES) gait[sp] = buildHerdGaitPool(sp, material, herdCapacity(sp))
  wildlifeMeshCache = { adult, calf, elder, material, crocStrike, vultureGeo: buildVulture(), vultureLandedGeo: buildVultureLanded(), vultureFlareGeo: buildVulture(balance.vultureLanding.flareDihedral), bodySegments: DEFAULT_FAUNA_BODY_SEGMENTS, gait }
  return wildlifeMeshCache
}

/** Rebuild the detailed ungulates (zebra, antelope and their young) at the
 *  detail level's body tessellation (`faunaBodySegments`) and swap them into
 *  the pooled instanced meshes in place — the instances keep their matrices.
 *  The one-off hunt actors keep the default build. */
function applyFaunaBodySegments(segments: number): void {
  const pool = getWildlifeMeshes()
  if (pool.bodySegments === segments) return
  pool.bodySegments = segments
  const swap = (mesh: THREE.InstancedMesh, geo: THREE.BufferGeometry) => {
    const old = mesh.geometry
    mesh.geometry = geo
    old.dispose()
  }
  swap(pool.adult.zebra, buildZebra(segments))
  swap(pool.adult.antelope, buildAntelope(segments))
  swap(pool.calf.zebra, buildZebraCalf(segments))
  swap(pool.calf.antelope, buildAntelopeCalf(segments))
  swap(pool.elder.zebra, ELDER_BUILDERS.zebra(segments))
  swap(pool.elder.antelope, ELDER_BUILDERS.antelope(segments))
  // The walking bodies follow the same tessellation (work-order 414).
  for (const sp of ['zebra', 'antelope'] as const) {
    const parts = buildHerdParts(sp, segments)
    const g = pool.gait[sp]
    swap(g.body, parts.body)
    parts.legs.forEach((l, k) => swap(g.legs[k], l.geo))
    g.legDefs = parts.legs
  }
}

// Lion-hunt predator/prey geometries, module-cached for the same reason: the
// scripted hunt remounts with the travel scene and must not rebuild (and,
// under dispose={null}, leak) its geometry set per place visit.
interface HuntGeos {
  predator: Record<PredatorKind, THREE.BufferGeometry>
  /** The aged builds of the cats whose old male hunts alone (§19.18). */
  elderPredator: Record<'lion' | 'cheetah' | 'leopard', THREE.BufferGeometry>
  prey: Record<PreyKind, THREE.BufferGeometry>
}
let huntGeoCache: HuntGeos | null = null
function getHuntGeos(): HuntGeos {
  if (huntGeoCache) return huntGeoCache
  huntGeoCache = {
    predator: { lion: buildLion(), cheetah: buildCheetah(), leopard: buildLeopard(), hyena: buildHyena() },
    elderPredator: { lion: ELDER_BUILDERS.lion(), cheetah: ELDER_BUILDERS.cheetah(), leopard: ELDER_BUILDERS.leopard() },
    prey: {
      zebra: buildZebra(),
      wildebeest: buildWildebeest(),
      antelope: buildAntelope(),
      warthog: buildWarthog(),
      giraffe: buildGiraffe(),
    },
  }
  return huntGeoCache
}

/** Instanced herds: streaming, the herd simulation (roaming, drinking,
 *  family life, dramas, fights, scavenging) and its instanced rendering. */
function Herds() {
  const seed = useGame((s) => s.seed)
  const pool = getWildlifeMeshes()
  const meshRefs = useRef<Partial<Record<Species, THREE.InstancedMesh>>>(pool.adult)
  const herdsRef = useRef<Record<Species, Animal[]> | null>(null)
  // Accumulated SIM time (sum of the clamped dt) and frame count, exposed for the
  // verification (point 177): the sim advances in clamped dt (max 0.1/frame), so
  // under headless load wall-time outruns sim-time — drama checks that budget in
  // sim-time via these stay deterministic where a wall-clock budget would flake.
  const simTimeRef = useRef(0)
  const frameCountRef = useRef(0)
  // Chunks currently populated in herdsRef (streaming key set).
  const spawnedChunks = useRef(new Set<string>())
  // Shared per-herd roaming state (heading + arc phase), keyed by herd id.
  // `mourn` is the running vigil at the bones (point 126) with its hard
  // deadline; `mourned` the per-visit latch cleared once the herd has left
  // the draw radius. Both die with the entry when the herd streams out.
  const herdState = useRef(
    new Map<number, { heading: number; phase: number; mourn?: { x: number; z: number; until: number }; mourned?: boolean }>(),
  )
  // Rotating index of the water backstop sweep (open sea AND river/lake
  // water outside the scripted dramas, design.md §19).
  const waterSweep = useRef(0)
  // Scavenger vultures that fly to and consume non-lion carcasses. Each flock's
  // x/z and mode live in a FlightState so it flies in from — and departs to —
  // off the rendered frame instead of popping (design.md §19, point 178). A POOL
  // of independent flocks (point 251): each eligible carcass draws and OWNS its
  // own flock, so several carcasses draw several concurrent flocks rather than
  // one global set of vultures hopping from the finished carcass to the next.
  // hop: flying from an eaten carcass to the next one of its cluster (design.md §19.6).
  // queue: the rest of its claimed cluster, persisted so the claim survives a hop.
  type ScavFlock = FlightState & { y: number; landed: boolean; target: Animal | null; queue: Animal[]; hop?: boolean; birds: BirdLandState[] }
  const scavengeGroups = useRef<(THREE.Group | null)[]>([])
  const raptorMesh = useRef<THREE.Mesh>(null)
  const makeScavFlock = (): ScavFlock => ({ mode: 'idle', x: 0, z: 0, y: 14, landed: false, target: null, queue: [], birds: [makeBirdLandState(), makeBirdLandState(), makeBirdLandState()] })
  // scavenger.current is flock 0 — the dev hook (window.__wildlife.scavenger)
  // and the single-carcass verify checks read/reset it; scavengers.current[0]
  // is the same object so both views stay in sync.
  const scavenger = useRef<ScavFlock>(makeScavFlock())
  const scavengers = useRef<ScavFlock[]>([scavenger.current, makeScavFlock(), makeScavFlock()])

  // Juveniles keep their own baby-schema build (design.md §19) — geometries,
  // materials and meshes all live in the module pool (point 96).
  const calfMeshRefs = useRef<Partial<Record<Species, THREE.InstancedMesh>>>(pool.calf)
  const material = pool.material
  // The detail level's body tessellation of the detailed ungulates.
  const faunaBodySegments = useUi(effectiveFaunaBodySegments)
  useEffect(() => applyFaunaBodySegments(faunaBodySegments), [faunaBodySegments])
  const vultureGeo = pool.vultureGeo

  useEffect(() => {
    herdsRef.current = emptyHerds()
    spawnedChunks.current.clear()
    herdState.current.clear()
    for (const f of scavengers.current) { f.target = null; f.queue = [] }
    // The ground-tint slots are module state (point 267) and outlive a remount:
    // clear them so no blood from the last run shows on the first frame.
    stains.current.length = 0
    HUNT_STAIN.active = false
    RAPTOR_STATE.hunt = null
    RAPTOR_STATE.prey = null
    setGroundStains([], 0, 0)
    if (benchmarkSceneRevision() !== 0) {
      Object.assign(LION_STATE, INITIAL_LION_STATE)
      Object.assign(FIRE_STATE, INITIAL_FIRE_STATE)
      RAPTOR_STATE.force = undefined
      RAPTOR_STATE.phases = []
      RAPTOR_STATE.outcome = undefined
      RAPTOR_STATE.strikeAirborne = undefined
      shoreSeedClock = 999
      ACTIVE_DRAW_FRAME = 0
    }
  }, [seed])

  const mtx = useMemo(() => new THREE.Matrix4(), [])
  const quat = useMemo(() => new THREE.Quaternion(), [])
  const euler = useMemo(() => new THREE.Euler(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const vpos = useMemo(() => new THREE.Vector3(), [])
  const vscl = useMemo(() => new THREE.Vector3(), [])
  const fireFlames = useRef<THREE.InstancedMesh>(null)
  const fireSmoke = useRef<THREE.InstancedMesh>(null)
  const grassFireFlames = useUi(effectiveGrassFireFlames)
  const grassFireSmoke = useUi(effectiveGrassFireSmoke)
  // A stain is a patch of GROUND the terrain material tints red (point 267,
  // render/groundStains.ts) — no mesh of its own, so it follows the relief
  // exactly. It used to be a disc laid into the local slope plane, which on a
  // slope still let the rising ground poke a hole through the middle. `r` is the
  // patch's base radius; the drawn outline wanders around it on its own seeded
  // contour (point 323). `y` is the ground height at the spot, kept for the
  // verification's projection only.
  const stains = useRef<Array<{ x: number; y: number; z: number; r: number }>>([])
  /** Scratch list (herd stains + the scripted hunt's) uploaded each frame. */
  const stainUpload = useRef<Array<{ x: number; z: number; r: number }>>([])
  // Stable per seed (point 258): the debug event trigger registers it in an
  // effect, so a fresh closure per render would re-register every time.
  const pushStain = useCallback((x: number, z: number) => {
    if (stains.current.length >= MAX_STAINS) return
    const ll = worldToLatLon(x, z)
    const y = Math.max(0.02, sampleTerrain(ll.lat, ll.lon, seed).height)
    stains.current.push({ x, y, z, r: STAIN_RADIUS })
  }, [seed])

  // The one death the §19.8 dramas share (Closing pass): the resolution
  // logic grew by accretion across eight sites — this is its single
  // spelling. sink: a water victim sinks (no scavenger lands on open
  // water); stain: a land kill marks the ground.
  // Every death names its cause and the actor that dealt it (point 326):
  // `actor` is the killer's position, 'here' for an environment cause the
  // body is in (the river, the falls, the flame line), null for none — the
  // dev-assert then reports a death without a visible cause.
  const takeAnimal = (
    a: Animal,
    cause: DeathCause,
    actor: DeathActor,
    opts: { sink?: boolean; stain?: boolean } = {},
  ) => {
    if (opts.sink) sinkKill(a, CARCASS_DISSOLVE_SECONDS, cause)
    else markKilled(a, CARCASS_DISSOLVE_SECONDS, cause)
    if (opts.stain) pushStain(a.x, a.z)
    if (import.meta.env.DEV) assertVisibleDeath(a, actorDistance(a, actor), cause)
  }

  // Revenge (design.md §19.8, point 146): a strong parent's strike kills a
  // weak predator outright. The predator drops where it stands as an ORDINARY
  // herd carcass — lionFed stays false so the ground scavenger works it like
  // any trampled grazer (no stain: the kick breaks, it does not open a kill).
  const slayPredator = (kind: PredatorKind, x: number, z: number, rot: number, slayer: { x: number; z: number }) => {
    const h = herdsRef.current
    if (!h) return
    const ll = worldToLatLon(x, z)
    if (import.meta.env.DEV) assertVisibleDeath({ x, z, deathCause: 'revenge' }, actorDistance({ x, z }, slayer), kind)
    h[kind].push({
      x,
      z,
      y: Math.max(0.02, sampleTerrain(ll.lat, ll.lon, seed).height),
      rot,
      scale: PREDATOR_SCALE[kind],
      phase: 0,
      dead: true,
      deathCause: 'revenge',
      dissolve: CARCASS_DISSOLVE_SECONDS,
      lionFed: false,
      chunk: `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`,
    })
  }

  // Dev hook for the headless verification (CLAUDE.md §7.2). `restock` empties
  // every herd in place AND forgets the spawned chunks, so the next frame
  // re-streams the area deterministically — the harness needs it after a test
  // has emptied herd arrays (a bare array clear leaves the chunk keys behind
  // and the area would stay barren until the player travelled far away).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    const restock = () => {
      const h = herdsRef.current
      if (h) for (const sp of SPECIES) h[sp].length = 0
      spawnedChunks.current.clear()
      herdState.current.clear()
      for (const f of scavengers.current) { f.target = null; f.queue = [] }
    }
    // meshRefs + colliders (point 378): the verification reads the ADULT instance
    // matrices themselves and the circles the movement loop really collides
    // against, so the two can be checked against each other.
    // waterDrama: the exact numbers the §19.8 drown rule decides on at a spot —
    // the wetness that has REACHED the wildlife system (CURRENT_WEATHER, not the
    // debug override), the drama current there and the effective flow against
    // the drown threshold. A staged water-drama check asserts this reading
    // instead of assuming a forced season arrived (point 502).
    w.__wildlife = { herdsRef, stains, spawnedChunks, scavenger, scavengers, scavengeGroups, restock, meshRefs, calfMeshRefs, elderMeshes: pool.elder, gaitMeshes: pool.gait, herdState,
      colliders: (x: number, z: number, r: number) => collidableAnimalsNear(x, z, r), fire: FIRE_STATE,
      // Stage a family crossing (point 362) — the live check seeds the herd's swim.
      startCrossing: (a: Animal, tx: number, tz: number) =>
        startFamilyCrossing(a, { tx, tz }, (x, z) => { const l = worldToLatLon(x, z); return sampleTerrain(l.lat, l.lon, useGame.getState().seed).type }), lion: LION_STATE, raptor: RAPTOR_STATE, igniteFire: igniteFireAt, groundAt: (x: number, z: number) => { const l = worldToLatLon(x, z); return Math.max(0.02, sampleTerrain(l.lat, l.lon, useGame.getState().seed).height) }, simTime: () => simTimeRef.current, frames: () => frameCountRef.current,
      waterDrama: (lat: number, lon: number) => {
        const bw = balance.waterDrama
        const wetness = CURRENT_WEATHER.wetness
        const strength = dramaCurrent(lat, lon).strength
        const season = flowFactorAt(lat, lon)
        const dir = dramaCurrent(lat, lon)
        return { wetness, strength, season, effective: strength * season, drownThreshold: bw.drownFlowThreshold, dirLat: dir.dirLat, dirLon: dir.dirLon }
      } }
    return () => {
      delete w.__wildlife
    }
  }, [])

  // Debug-menu event trigger (design.md §21.3, point 258). The §19.8/§19.16
  // dramas are RARE BY DESIGN — the grass fire attempts ignition once per five
  // minutes, a crocodile waits for a drinker — so the menu stages the picked
  // one at the traveller. Registered UNCONDITIONALLY, unlike the DEV-only
  // window hooks above: the deployed build has no `window.__wildlife`, and the
  // trigger must work there. Every entry locates the ground its drama needs
  // (savanna, a river bank, a herd calf) and reports the MISSING precondition
  // instead of failing silently — the caller turns it into a localized toast.
  useEffect(() => {
    const terrainAt = (x: number, z: number) => {
      const ll = worldToLatLon(x, z)
      return sampleTerrain(ll.lat, ll.lon, seed)
    }
    const savannaNear = (x: number, z: number) =>
      nearestStagingSpot(x, z, (sx, sz) => terrainAt(sx, sz).type === 'savanna', {
        maxRadius: 90,
        ringStep: 6,
        // Beyond the traveller's own step so the staged drama has room to run.
        minRadius: 18,
      })
    const waterNear = (x: number, z: number) =>
      nearestStagingSpot(x, z, (sx, sz) => terrainAt(sx, sz).type === 'water', {
        maxRadius: 60,
        ringStep: 3,
      })
    /** Nearest herd animal free to take a staged drama: alive, not already
     *  owned by another one, and (for the family dramas) a juvenile with a
     *  living parent. */
    const pickAnimal = (opts: {
      young: boolean
      radius: number
      species?: readonly Species[]
    }): Animal | null => {
      const h = herdsRef.current
      if (!h) return null
      const p = useGame.getState().pos
      let best: Animal | null = null
      let bd = opts.radius
      for (const sp of opts.species ?? CALF_HUNT_SPECIES) {
        for (const a of h[sp]) {
          if (a.dead || (a.young === true) !== opts.young) continue
          if (opts.young && (!a.parent || a.parent.dead)) continue
          if (a.vigil !== undefined || a.crossing !== undefined) continue
          if (claimedByAnotherDrama({ ...a, isLionVictim: a === LION_STATE.victim })) continue
          const d = Math.hypot(a.x - p.x, a.z - p.z)
          if (d < bd) {
            bd = d
            best = a
          }
        }
      }
      return best
    }
    /** Re-arm the single global hunt on the picked spot (the §19.8 claim rule:
     *  a hunt is claimed from idle only, so the force is consumed there). */
    const forceHunt = (x: number, z: number, kind: 'generic' | 'calf' | 'cub') => {
      LION_STATE.mode = 'idle'
      LION_STATE.timer = 0
      LION_STATE.victim = null
      LION_STATE.victimHunt = false
      LION_STATE.elderly = false
      LION_STATE.force = { x, z, kind }
    }

    const trigger = (kind: WildlifeDramaKind): DebugEventFailure | null => {
      const h = herdsRef.current
      if (!h) return 'noScene'
      const p = useGame.getState().pos
      switch (kind) {
        case 'grassFire': {
          const spot = savannaNear(p.x, p.z)
          if (!spot) return 'noSavanna'
          // The line walks TOWARD the traveller, so it is seen coming.
          igniteFireAt(spot.x, spot.z, Math.atan2(p.x - spot.x, p.z - spot.z))
          return null
        }
        case 'huntGeneric': {
          const spot = savannaNear(p.x, p.z)
          if (!spot) return 'noSavanna'
          forceHunt(spot.x, spot.z, 'generic')
          return null
        }
        case 'huntCalf': {
          const calf = pickAnimal({ young: true, radius: CALF_HUNT_SEEK })
          if (!calf) return 'noCalf'
          forceHunt(calf.x, calf.z, 'calf')
          return null
        }
        case 'lionCubDefence': {
          const cub = pickAnimal({ young: true, radius: CALF_HUNT_SEEK, species: ['lion'] })
          if (!cub) return 'noCub'
          forceHunt(cub.x, cub.z, 'cub')
          return null
        }
        case 'crocodileAmbush': {
          const water = waterNear(p.x, p.z)
          if (!water) return 'noWater'
          const victim =
            pickAnimal({ young: true, radius: 70 }) ?? pickAnimal({ young: false, radius: 70 })
          if (!victim) return 'noPrey'
          // The victim takes its drink at the nearest bank of that water; the
          // ambusher lies on the water itself and lunges through the ORDINARY
          // §19.16 burst — no second attack path.
          const bank = findLandNear(water.x, water.z, seed)
          victim.x = bank.x
          victim.z = bank.z
          victim.y = Math.max(0.02, terrainAt(bank.x, bank.z).height)
          victim.drink = { tx: bank.x, tz: bank.z }
          const wll = worldToLatLon(water.x, water.z)
          const wt = sampleTerrain(wll.lat, wll.lon, seed)
          if (h.crocodile.length >= MAX_INSTANCES.crocodile) h.crocodile.shift()
          h.crocodile.push({
            x: water.x,
            z: water.z,
            // The drawn sheet, never the carved bed (point 274): anchored low
            // the hidden body would sit under the ribbon instead of in it.
            y:
              renderedSheetY(wll.lat, wll.lon, seed) ??
              waterSurfaceY(wll.lat, wll.lon, seed, wt.height) ??
              wt.height + 0.3,
            rot: Math.atan2(bank.x - water.x, bank.z - water.z),
            scale: 1,
            phase: 0.2,
            lunge: { victim, timer: 0, homeX: water.x, homeZ: water.z, gripped: false },
          })
          return null
        }
        case 'calfDrowning': {
          const water = waterNear(p.x, p.z)
          if (!water) return 'noWater'
          const calf = pickAnimal({ young: true, radius: CALF_HUNT_SEEK })
          if (!calf) return 'noCalf'
          // Set onto open water: the §19.8 water drama picks it up on the next
          // frame (struggle, drift, the parent wading in) — the same entry the
          // gambol bout takes when a calf plays into the river.
          calf.drink = undefined
          calf.bouted = undefined
          calf.hop = undefined
          calf.rescueEntry = findLandNear(water.x, water.z, seed)
          calf.x = water.x
          calf.z = water.z
          return null
        }
        case 'calfMired': {
          const calf = pickAnimal({ young: true, radius: CALF_HUNT_SEEK })
          if (!calf) return 'noCalf'
          calf.drink = undefined
          calf.mired = 0
          return null
        }
        case 'elephantTrample': {
          const victim =
            pickAnimal({ young: true, radius: CALF_HUNT_SEEK }) ??
            pickAnimal({ young: false, radius: CALF_HUNT_SEEK })
          if (!victim) return 'noPrey'
          // Bear an elephant down on the victim from just inside trample range
          // and HEADED at it: the point-259 direction condition kills only
          // while the elephant moves toward its victim, so a parked one would
          // (correctly) trample nothing. A calf victim takes its parent with
          // it through the §19.8 grief-trample.
          if (h.elephant.length >= MAX_INSTANCES.elephant) h.elephant.shift()
          const ex = victim.x + 0.7
          const ez = victim.z
          const heading = Math.atan2(victim.x - ex, victim.z - ez)
          h.elephant.push({
            x: ex,
            z: ez,
            y: Math.max(0.02, terrainAt(ex, ez).height),
            rot: heading,
            heading,
            scale: 1,
            phase: 0,
          })
          return null
        }
        case 'elephantMourning': {
          // The vigil generalised over a dead herd-mate (point 126): a herd of
          // at least two takes one loss and the rest gather over the body.
          let herdId: number | undefined
          let victim: Animal | null = null
          let bd = 90
          for (const e of h.elephant) {
            if (e.dead || e.herd === undefined) continue
            const mates = h.elephant.filter((m) => !m.dead && m.herd === e.herd).length
            if (mates < 2) continue
            const d = Math.hypot(e.x - p.x, e.z - p.z)
            if (d < bd) {
              bd = d
              victim = e
              herdId = e.herd
            }
          }
          if (!victim || herdId === undefined) return 'noElephant'
          victim.dead = true
          recordDeathCause(victim, 'staged') // a debug-menu death (§21.3): no actor owed
          victim.lionFed = true // the herd keeps its own — no vulture over it
          pushStain(victim.x, victim.z)
          const st = herdState.current.get(herdId)
          if (st) {
            st.mourn = undefined
            st.mourned = undefined // let the herd be drawn in again at once
          }
          return null
        }
        case 'intraspeciesFight': {
          // Two free ADULTS of one fighting species, nearest pair to the
          // traveller (design.md §19.17, point 264). The pair is only PAIRED
          // here — every step after this is the ordinary drive: they converge,
          // clash and resolve through the same pre-pass an unstaged fight runs.
          let best: [Animal, Animal] | null = null
          let bd = Infinity
          for (const sp of FIGHTING_SPECIES) {
            const list = h[sp as Species] ?? []
            const free = list.filter(
              (c) =>
                !c.dead && c.young !== true && c.fight === undefined && c.vigil === undefined &&
                (c.child === undefined || c.child.dead === true) &&
                !claimedByAnotherDrama({ ...c, isLionVictim: c === LION_STATE.victim }),
            )
            for (let i = 0; i < free.length; i++) {
              for (let j = i + 1; j < free.length; j++) {
                // Both must be near the traveller AND near each other, or the
                // staged clash would happen off-screen.
                const d = Math.max(
                  Math.hypot(free[i].x - p.x, free[i].z - p.z),
                  Math.hypot(free[j].x - p.x, free[j].z - p.z),
                )
                if (d < bd && Math.hypot(free[i].x - free[j].x, free[i].z - free[j].z) <= balance.fight.seekRadius) {
                  bd = d
                  best = [free[i], free[j]]
                }
              }
            }
          }
          if (!best) return 'noFightPair'
          const [one, two] = best
          one.drink = undefined
          two.drink = undefined
          one.fightCooldown = undefined
          two.fightCooldown = undefined
          // BOTH want it: the staged bout takes path (a), the converge — the
          // picture the point exists for, and the one that always reaches the
          // clash rather than possibly ending in a drive-off.
          const bout = { mode: 'converge' as const, ox: one.x, oz: one.z, time: 0, clash: 0 }
          one.fight = { foe: two, aggressor: true, ...bout }
          two.fight = { foe: one, aggressor: false, ...bout }
          return null
        }
        case 'vultureFlock': {
          const carrion = pickAnimal({ young: false, radius: 60 })
          if (!carrion) return 'noPrey'
          // A NON-lion carcass (lionFed stays false): the ground scavengers
          // fly in for it exactly as they do for a trampled animal.
          carrion.dead = true
          recordDeathCause(carrion, 'staged') // a debug-menu carcass (§21.3): no actor owed
          carrion.lionFed = false
          carrion.drink = undefined
          pushStain(carrion.x, carrion.z)
          return null
        }
      }
    }
    setWildlifeDramaTrigger(trigger)
    return () => setWildlifeDramaTrigger(null)
    // pushStain is rebuilt per render; re-registering the trigger is cheap and
    // keeps it bound to the current seed's terrain sampling.
  }, [seed, pushStain])

  // Drop the shared herd pointer when this scene unmounts so a stale reference
  // never outlives it (design.md §19).
  useEffect(() => () => { ACTIVE_HERDS = null }, [])

  // Let the travel movement loop collide the player with the streamed animals
  // (design.md §19), cleared on unmount so no stale query survives the scene.
  useEffect(() => {
    setAnimalCollider(nearAnimalObstacles)
    return () => setAnimalCollider(null)
  }, [])

  // Let the hold-Ctrl layer name the herds and the feeding scavengers
  // (design.md §17.8); dropped on unmount so no stale herd is named.
  useEffect(
    () =>
      registerActorSource((out) => {
        pushWildlifeActors(out)
        for (const g of scavengeGroups.current) pushFlockActors(g, out)
      }),
    [],
  )

  // Let the F6 bug report READ the wildlife (point 454). Registered
  // unconditionally like the drama trigger above — F6 ships in the delivered
  // build, which has no `window.__wildlife`. The source only hands the live
  // records over; the bounding and the shaping happen in systems/wildlifeDump,
  // on the keypress, never in a frame. Cleared on unmount so a dump taken in a
  // settlement can never read a stale herd.
  useEffect(() => {
    setWildlifeDumpSource(() => ({
      herds: herdsRef.current,
      flocks: scavengers.current,
      hunt: LION_STATE,
    }))
    return () => setWildlifeDumpSource(null)
  }, [])

  useTimedFrame('wildlife', ({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.1)
    // Accumulate the SIM clock (point 177): drama verifications budget in these
    // sim-seconds so they stay deterministic when headless load drops the fps.
    simTimeRef.current += dt
    frameCountRef.current++
    // Ground-follow for a mover (point 283): re-derive the standing height at the
    // animal's CURRENT position through the SAME clamp the renderer draws, so a
    // drive that moves a.x/a.z can never leave the body sunk under fresh, higher
    // ground (the buried-warthog assert). Water cells are left untouched — those
    // occupants ride their own drama/sheet rules. Used by the grief charge; the
    // other drives re-ground inline.
    const groundFollow = (a: Animal) => {
      const y = groundFollowY(
        a.x,
        a.z,
        (x, z) => {
          const ll = worldToLatLon(x, z)
          return sampleTerrain(ll.lat, ll.lon, seed)
        },
      )
      if (y !== null) a.y = y
    }
    // Raw terrain type at a world point — the water probe the flight steps
    // (fleeWaterStep/chaseFleeStep) test each step with (point 192).
    const terrainTypeAtWorld = (nx: number, nz: number) => {
      const ll = worldToLatLon(nx, nz)
      return sampleTerrain(ll.lat, ll.lon, seed).type
    }
    // Per position (point 364): the flood swells the Nile and the Okavango only.
    const swimPaceAt = (x: number, z: number) => wadeSpeed(CROSS_SWIM_SPEED, flowFactorAtWorld(x, z))
    // Stamp the flight and set the body height at the new spot (returns the
    // terrain type there): chest-deep on the sheet in water, grounded on land.
    const settleFlight = (a: Animal, wader: boolean): string => {
      a.fleeAt = simTimeRef.current
      const gfl = worldToLatLon(a.x, a.z)
      const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
      if (gft.type === 'water') {
        const ws = waterSurfaceY(gfl.lat, gfl.lon, seed, gft.height)
        a.y = wader ? waderStandY(gft.height, ws) : sheetAnchorY(ws, gft.height, 0.32)
      } else if (gft.type !== 'ocean') a.y = groundedBodyY(gft.height)
      return gft.type
    }
    // One flight step for every flight source (design.md §19.5, point 312):
    // deflected at the OCEAN edge only, so a flight meeting a river or lake
    // goes in and swims — chest-deep, at the braked swim pace — instead of
    // pressing against the waterline or skating along the bank. settleFlight
    // stamps fleeAt (so the backstop leaves the swimmer alone until its flight
    // ends) and sets the body height; returns the step. A wader stands on the
    // sheet.
    const fleeMove = (a: Animal, heading: number, speed: number, wader = false) => {
      // An elder runs at its calibratable reduced pace (design.md §19.18).
      const aged = speed * elderSpeedFactor(a.elderly, balance.elderly.speedFactor)
      const fromType = terrainTypeAtWorld(a.x, a.z)
      const pace = wader || fromType !== 'water' ? aged : swimBrakedPace(aged, fromType, swimPaceAt(a.x, a.z))
      const step = fleeWaterStep(a.x, a.z, heading, pace * dt, terrainTypeAtWorld, 0.8)
      a.x = step.x
      a.z = step.z
      settleFlight(a, wader)
      return step
    }
    // The hunted calf's flight (design.md §19.5): the same ocean-only rule,
    // routed through calfFleeStep's away-from-the-hunter fan. A step that
    // lands in river/lake water marks the swim (chaseSwim) — the far-bank
    // resolution and the swim-out after the chase read it.
    const chaseFleeMove = (a: Animal, hunterX: number, hunterZ: number, speed: number) => {
      const fromType = terrainTypeAtWorld(a.x, a.z)
      const fromX = a.x
      const fromZ = a.z
      const pace = fromType === 'water' ? swimBrakedPace(speed, fromType, swimPaceAt(a.x, a.z)) : speed
      const step = chaseFleeStep(a.x, a.z, hunterX, hunterZ, pace * dt, terrainTypeAtWorld, 0.8, a.fleeCorridor)
      a.fleeCorridor = step.corridor
      a.x = step.x
      a.z = step.z
      // Entering the water notes the entry bank spot, so only a landing across
      // the water counts as the far bank.
      if (settleFlight(a, false) === 'water' && (fromType !== 'water' || !a.chaseSwim)) {
        a.chaseSwim = { x: fromX, z: fromZ }
      }
      return step
    }
    // The one burst-derived speed of all four rescue drives (point 127),
    // read fresh so a debug edit of balance.family.rescueBurst applies live.
    const RESCUE_SPEED = rescueSpeed(balance.family.rescueBurst)
    // The calf leash and play bout (design.md §19.8, §21.2) — read fresh each
    // frame so the debug edits apply live. Lengthening the bout lengthens the
    // play; the idle gap between bouts stays the fixed GAMBOL_IDLE_SECONDS.
    const YOUNG_FOLLOW_RADIUS = balance.family.followRadius
    const GAMBOL_RANGE = balance.family.gambolRange
    const GAMBOL_PERIOD = balance.family.gambolBoutSeconds + GAMBOL_IDLE_SECONDS
    const GAMBOL_ACTIVE = balance.family.gambolBoutSeconds / GAMBOL_PERIOD
    const pos = useGame.getState().pos
    const cx = Math.floor(pos.x / CHUNK_SIZE)
    const cz = Math.floor(pos.z / CHUNK_SIZE)
    // The rings a swim-out bank keeps clear of (the water-edge flee fix): the
    // traveller for a species that shies from it, an active predator for one
    // that flees it, each widened by the calibratable clearance — so a swim
    // lands outside the ring it fled wherever a bank in reach allows, rather
    // than re-triggering that flight at the waterline (with every bank in reach
    // threatened, the landing farthest outside the rings). The chosen bank becomes the crossing target and is held.
    const bankClear = balance.waterCross.fleeBankClearance
    const bankThreatsFor = (sp: Species, young: boolean): BankThreat[] => {
      const out: BankThreat[] = []
      if (fleesFromPlayer(sp, young, balance.parentDefense.preyWeapon))
        out.push({ x: pos.x, z: pos.z, r: PLAYER_SHY_RADIUS * bankClear })
      const predatorAbout = LION_STATE.mode === 'chase' || LION_STATE.mode === 'feed' || LION_STATE.mode === 'leave'
      if (predatorAbout && FLEES_LION[sp]) out.push({ x: LION_STATE.lx, z: LION_STATE.lz, r: FLEE_RADIUS * bankClear })
      return out
    }
    // The end of a mid-channel drama (point 362): an animal it left in the
    // water swims for the NEAREST bank — no vigil, no fall-in struggle — and
    // the crossing deadline grounds it if it cannot land (I4).
    const swimToChannelBank = (b: Animal) => {
      const bank = channelEndingBank(b.x, b.z, terrainTypeAtWorld, CROSS_SWIM_SPEED * balance.waterCross.resolveSeconds)
      const land = bank ?? (() => { const l = findLandNear(b.x, b.z, seed); return { tx: l.x, tz: l.z } })()
      const spent = Math.max(b.channelReturn?.time ?? 0, b.crossingSpent ?? 0)
      b.crossingSpent = undefined
      if (land.tx !== b.x || land.tz !== b.z) b.crossing = { tx: land.tx, tz: land.tz, time: spent }
    }
    const swimOutBank = (a: Animal, sp: Species) =>
      safeBankTarget(
        a.x,
        a.z,
        terrainTypeAtWorld,
        CROSS_SWIM_SPEED * balance.waterCross.resolveSeconds,
        bankThreatsFor(sp, !!a.young),
      )

    // Stream wildlife by chunk (design.md §19): keep every animal that may be on
    // screen alive — the kept radius scales with the bird's-eye zoom — and only
    // despawn chunks well beyond the view. Dead carcasses dissolve on screen and
    // are never chunk-despawned.
    if (herdsRef.current === null) herdsRef.current = emptyHerds()
    const herds = herdsRef.current
    ACTIVE_HERDS = herds // let <LionHunt> pick a calf to hunt from these herds
    const zoom = useUi.getState().travelZoom
    const viewR = VIEW_AT_ZOOM1 * zoom
    const spawnR = viewR + SPAWN_MARGIN
    const despawnR = viewR + DESPAWN_MARGIN
    const range = Math.max(SPAWN_RANGE_MIN, Math.min(SPAWN_RANGE_MAX, Math.ceil(spawnR / CHUNK_SIZE)))
    for (let dz = -range; dz <= range; dz++) {
      for (let dx = -range; dx <= range; dx++) {
        const ccx = cx + dx
        const ccz = cz + dz
        const key = `${ccx},${ccz}`
        if (spawnedChunks.current.has(key)) continue
        const chx = (ccx + 0.5) * CHUNK_SIZE
        const chz = (ccz + 0.5) * CHUNK_SIZE
        if (Math.hypot(chx - pos.x, chz - pos.z) > spawnR) continue
        spawnChunk(herds, ccx, ccz, seed, useGame.getState().day)
        spawnedChunks.current.add(key)
      }
    }
    // Chunk keys now beyond the despawn ring (by distance). A key is only
    // FREED once nothing that was born there still lives (point 278, below).
    const beyondDespawn = (key: string): boolean => {
      const comma = key.indexOf(',')
      const kx = Number(key.slice(0, comma))
      const kz = Number(key.slice(comma + 1))
      const chx = (kx + 0.5) * CHUNK_SIZE
      const chz = (kz + 0.5) * CHUNK_SIZE
      return Math.hypot(chx - pos.x, chz - pos.z) > despawnR
    }
    // Cull the herds EVERY frame, not only on a frame that deleted a chunk
    // (point 282): the cull decision depends on `isOnScreen`, which changes
    // over frames as the camera EASES to its target (0.12/frame, TravelScene)
    // — independent of chunk deletions. After a large jump the stranded
    // animals are kept by the on-screen backstop while the camera still looks
    // at the old spot, and re-evaluated the frame they fall off-screen. The
    // pass is cheap: the in-live-chunk common case early-returns keep:true on
    // a Set lookup.
    //
    // Cull each animal by where it STANDS, never only by its birth chunk
    // (roamers/fleers drift chunks away from their spawn): keepStreamedAnimal
    // re-homes a drifted animal into the live chunk under its feet and
    // backstops with the rendered frame.
    //
    // The immutable birth chunk is pinned in `origin` at the first re-home, and
    // any chunk key whose animals are still alive is retained, so a return
    // never re-seeds a second deterministic copy (point 278,
    // retainedSpawnChunks).
    //
    // The animal cull uses the IN-RANGE set (a spawned key still within the
    // despawn ring) — a chunk RETAINED only for its origin
    // (point 278) is beyond the ring and must NOT keep an animal alive here, or
    // a legitimate despawn would stall. The retention lives only in the rebuilt
    // spawned-chunk set below, which the RESPAWN reads.
    const liveChunkHas = (key: string) => spawnedChunks.current.has(key) && !beyondDespawn(key)
    for (const sp of SPECIES) {
      herds[sp] = herds[sp].filter((a) => {
        const v = keepStreamedAnimal(a, liveChunkHas, CHUNK_SIZE, pos.x, pos.z, despawnR, isOnScreen)
        if (v.rehomeTo !== undefined) {
          if (a.origin === undefined) a.origin = a.chunk // birth chunk, pre-re-home
          a.chunk = v.rehomeTo
        }
        // A removed animal leaves NO family link behind (point 341): this cull is
        // where the §19.8 phantom was born — a calf kept its streamed-out parent
        // (not dead, so the follow branch and the orphan adoption both accepted
        // it) and walked to a frozen position to nurse at nothing. Severing both
        // sides hands it to the adoption pass below in this very frame.
        if (!v.keep) severFamilyLinks(a)
        return v.keep
      })
    }
    // Rebuild the spawned-chunk set: drop a chunk beyond the ring ONLY when no
    // living animal still originates there, so returning re-seeds nothing that
    // is already present (point 278 — the count converges at a fixed anchor).
    const living: Array<{ dead?: boolean; origin?: string; chunk?: string }> = []
    for (const sp of SPECIES) for (const a of herds[sp]) living.push(a)
    spawnedChunks.current = retainedSpawnChunks(spawnedChunks.current, living, beyondDespawn)
    // A crocodile streamed out by the view ring mid-drama (point 319) can never
    // finish its kill: its still-struggling victim is freed ALIVE here, in the
    // very frame of the cull, instead of counting down into a sink with no
    // crocodile there — the reported "prey dissolving on its own".
    for (const sp of CALF_HUNT_SPECIES) releaseOrphanedCrocVictims(herds[sp], herds.crocodile)
    for (const hid of [...herdState.current.keys()]) {
      if (!herds.elephant.some((a) => a.herd === hid)) herdState.current.delete(hid)
    }
    stains.current = stains.current.filter((st) => Math.hypot(st.x - pos.x, st.z - pos.z) <= despawnR)
    // Never leave a settlement's bird's-eye vicinity empty (point 102): top the
    // region-typical presence up to the minimum where the chunk spawn fell short.
    seedSettlementVicinity(herds, pos, seed, spawnedChunks.current)
    seedDryShoreDrinkers(herds, pos, seed, spawnedChunks.current, dt)
    // Render nearest-first so the visible cap keeps the animals closest to the
    // player when a chunk range holds more than an instanced mesh can show.
    for (const sp of SPECIES) {
      if (herds[sp].length > MAX_INSTANCES[sp]) {
        herds[sp].sort(
          (a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z),
        )
      }
    }

    // Frame-start positions for the elephant body collider (design.md §19.5,
    // point 261): every non-elephant animal's step this frame is later swept
    // against the elephants' bodies so it slides AROUND them rather than through.
    // Snapshotted here, before any drive moves an animal, so the sweep sees the
    // whole frame's displacement (no tunnelling through the ~2.6 m-wide body).
    const stepFrom = new Map<Animal, [number, number]>()
    for (const sp of SPECIES) {
      if (sp === 'elephant') continue
      for (const a of herds[sp]) stepFrom.set(a, [a.x, a.z])
    }

    // Calf predation resolution (design.md §19), over the FULL herd lists — not
    // just the rendered slice — so a caught calf's struggle countdown and its
    // parent's rescue charge always resolve, even when a herd exceeds the
    // instance cap and the family straddles the rendered boundary. The render
    // loop below only poses these animals; the state transitions happen here.
    // FAMILY_DEFEND_SPECIES, not CALF_HUNT_SPECIES: the lioness reaches this
    // shared core for her cub (point 145c) without joining the prey loops.
    for (const sp of FAMILY_DEFEND_SPECIES) {
      for (const a of herds[sp]) {
        if (a.dead) continue
        // A calf's drama owns its parent (point 312(d)): a swim for a bank
        // yields the moment the calf is seized, in the water or mired, so the
        // rescue drive — not the swim — moves the parent.
        // The return to a calf seized mid-channel (point 362) lives only while
        // that seizure does; once it has given up at the crossing deadline the
        // parent's swim for the bank is no longer cut short here.
        if (a.channelReturn !== undefined && !(a.child && !a.child.dead && a.child.caught !== undefined))
          a.channelReturn = undefined
        const returnGaveUp = channelReturnExpired(a.channelReturn, balance.waterCross.resolveSeconds)
        if (
          a.crossing !== undefined && a.child && !a.child.dead && !returnGaveUp &&
          (a.child.caught !== undefined || a.child.inWater !== undefined || a.child.mired !== undefined)
        ) {
          a.crossingSpent = a.crossing.time
          a.crossing = undefined
        }
        // The defence kick's pose window runs down here so it always resolves
        // (point 124) — the render loop below only draws it.
        if (a.kick !== undefined) {
          a.kick -= dt
          if (a.kick <= 0) a.kick = undefined
        }
        if (
          a.caught !== undefined && a.caught > 0 && a.caughtBy !== 'crocodile' &&
          !huntHoldsCatch(
            LION_STATE.mode !== 'idle', Math.hypot(LION_STATE.lx - a.x, LION_STATE.lz - a.z),
          )
        ) {
          // A land catch whose hunter has gone (the hunt reset or moved to
          // another body, point 326) is released ALIVE: no predator is there to
          // finish it, so it may not drop dead on its own (the land twin of
          // the crocodile's point-319 release).
          a.caught = undefined
        } else if (a.caught !== undefined && a.caught > 0) {
          // Caught calf: count down the struggle. Unrescued, the kill completes —
          // and a parent that charged in but only got close (too late) is taken
          // alongside it: both are eaten (§19).
          if (stepCaught(a, dt)) {
            // A crocodile drags its kill under — the river takes the body
            // (design.md §19.16); land predators leave the stained carcass.
            const croc = a.caughtBy === 'crocodile'
            const seized = croc
              ? herds.crocodile.find((k) => !k.dead && k.lunge?.victim === a)
              : undefined
            // The crocodile's actor point is its JAWS, where the catch rides
            // (haulCatch), not its body centre a mouth-length behind.
            const killer: DeathActor = croc
              ? seized ? { x: a.x, z: a.z } : null
              : LION_STATE.mode !== 'idle' ? { x: LION_STATE.lx, z: LION_STATE.lz } : null
            takeAnimal(a, croc ? 'crocodile' : 'predator', killer, croc ? { sink: true } : { stain: true })
            const par = a.parent
            // The vigil (design.md §19.8, point 121): a parent that stayed
            // clear of the kill does not resume grazing — it walks to the
            // carcass and stands over it (behaviour in the vigil pre-pass),
            // released from the dead young and bereaved (point 1213), so no
            // adoption hands it a living young at the kill.
            // A CROCODILE kill has been hauled into the river (point 383), so
            // the keeper stands at the WATERLINE its calf was seized from —
            // never out in the channel over a body the river has taken.
            // Mid-channel (point 362) there is no vigil: the water has the body,
            // so a too-late parent makes the nearest bank and rejoins its herd.
            const midChannel = seized?.lunge?.midChannel === true
            const fate = releaseBereavedParent(a, {
              tooLateDist: PARENT_TOO_LATE_DIST,
              bereavedSeconds: balance.family.bereavedSeconds,
              vigilAt: { x: seized?.lunge?.seizeX ?? a.x, z: seized?.lunge?.seizeZ ?? a.z },
              vigil: !midChannel,
            })
            if (fate === 'bank' && par) {
              swimToChannelBank(par)
              par.channelReturn = undefined
            }
            if (fate === 'taken' && par) {
              takeAnimal(par, croc ? 'crocodile' : 'predator', killer, croc ? { sink: true } : { stain: true })
              // The crocodile takes the too-late parent as well (point 319): it
              // owns that body too and hauls it under beside the catch, so it
              // never sinks on the bank with no crocodile at it.
              if (seized?.lunge) seized.lunge.alongside = par
            }
          }
        } else if (a.child && !a.child.dead && a.child.caught !== undefined && a.child.caught > 0 && !returnGaveUp) {
          // A calf of ours is being eaten: charge the predator (at the calf). On
          // contact the defence roll decides — drive the predator off or kill it
          // and live, or be taken in the calf's place so it rises and escapes
          // (§19); a mired calf stays held.
          const calf = a.child
          // Seized mid-channel (point 362): the parent turns round — against
          // its herd's direction — through the capped turn (§19.5), at the
          // rescue burst braked by the seasonal flow in the water (point 122),
          // and the crossing deadline bounds the return (I4).
          const channelCroc = calf.caughtBy === 'crocodile'
            ? herds.crocodile.find((k) => k.lunge?.victim === calf && k.lunge.midChannel === true)
            : undefined
          let gaveUp = false
          if (channelCroc) {
            const r = (a.channelReturn ??= { time: a.crossingSpent ?? 0, heading: a.face ?? a.rot })
            const flow = flowFactorAtWorld(a.x, a.z)
            const pace = channelReturnPace(terrainTypeAtWorld(a.x, a.z) === 'water', RESCUE_SPEED, flow)
            const st = channelReturnStep(a.x, a.z, r, calf.x, calf.z, dt, FACE_TURN, pace, balance.waterCross.resolveSeconds)
            r.time = st.time
            r.heading = st.heading
            if (st.expired) {
              gaveUp = true
              swimToChannelBank(a)
            } else {
              a.x = st.x
              a.z = st.z
            }
          } else {
            const toX0 = calf.x - a.x
            const toZ0 = calf.z - a.z
            const d0 = Math.hypot(toX0, toZ0) || 1
            a.x += (toX0 / d0) * RESCUE_SPEED * dt
            a.z += (toZ0 / d0) * RESCUE_SPEED * dt
          }
          const d = gaveUp ? Infinity : Math.hypot(calf.x - a.x, calf.z - a.z) || 1
          { // ground-follow (point 203(A)): a mover carries its own standing height
            const gfl = worldToLatLon(a.x, a.z)
            const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
            // The charge follows the calf into the shallows where a crocodile has
            // hauled it (point 383): over water it rides the sheet chest-deep,
            // like a crossing swimmer, instead of keeping its bank height.
            if (gft.type === 'water')
              a.y = sheetAnchorY(waterSurfaceY(gfl.lat, gfl.lon, seed, gft.height), gft.height, 0.32)
            else if (gft.type !== 'ocean') a.y = groundedBodyY(gft.height)
          }
          if (d < PARENT_SACRIFICE_DIST) {
            // The defence roll (design.md §19.8, points 124/125/146): ONE
            // roll resolves the charging parent's attack three ways — its
            // weapon against THIS hunter's readiness to yield (driveOff) or
            // fragility (kill). Deterministic per event (hashed from phase
            // and position, like the mire roll — not Math.random, unlike the
            // hunt timer and the fight rolls). A MIRED calf never rolls (point 123): the charge into
            // the mud is a SURRENDER, not an attack — the point-125 line —
            // so it stays chance-zero by construction.
            const roll = Math.abs(Math.sin(a.phase * 127.1 + a.x * 311.7 + a.z * 74.7)) % 1
            const outcome =
              calf.mired === undefined
                ? parentAttackOutcome(sp, calf.caughtBy ?? LION_STATE.predator, roll, balance.parentDefense)
                : 'taken'
            if (outcome !== 'taken') {
              // Driven off or killed: the calf is freed and rises, the parent
              // LIVES unwounded, strikes (the kick pose below) and simply
              // resumes herd behaviour — an attacker never stands vigil.
              calf.caught = undefined
              a.kick = PARENT_KICK_SECONDS
              lameAfterHunt(calf) // the straggler (point 363)
              if (channelCroc) {
                // Driven off mid-channel (point 362): both swim for the nearest bank.
                swimToChannelBank(calf)
                swimToChannelBank(a)
                a.channelReturn = undefined
              }
              if (calf.caughtBy === 'crocodile') {
                // Driven off the seized calf (point 130): the crocodile lets
                // go and slinks back to its water. Kill is structurally
                // impossible (killFlight.crocodile = 0) — nothing breaks the
                // armoured ambusher.
                const cc = herds.crocodile.find((k) => k.lunge && k.lunge.victim === calf)
                if (cc && cc.lunge) {
                  cc.lunge.retreat = true
                  // And it stays off the bank for a while: the freed victim is
                  // standing right there, so without this rest the broadened
                  // waterline trigger would hand it straight back.
                  cc.ambushRestUntil = clock.elapsedTime + balance.crocodile.driveOffRestSeconds
                }
                calf.caughtBy = undefined
              } else if (LION_STATE.victim === calf) {
                LION_STATE.victim = null
                if (outcome === 'kill') {
                  // Revenge (point 146): the strike kills the predator where
                  // it fed — at the carcass flank. The hunt ends AT this
                  // resolution point (the point-121 claim rule allows that):
                  // straight to idle, which hides the scripted predator mesh
                  // — the carcass pushed into the herds replaces it in place,
                  // so nothing pops. No walk-off: the predator is dead.
                  slayPredator(LION_STATE.predator, LION_STATE.lx, LION_STATE.lz, Math.atan2(LION_STATE.px - LION_STATE.lx, LION_STATE.pz - LION_STATE.lz), a)
                  LION_STATE.victimHunt = false
                  LION_STATE.mode = 'idle'
                  LION_STATE.timer = 30 + gameRandom() * 30
                } else {
                  LION_STATE.mode = 'leave'
                  LION_STATE.heading = leaveHeading(LION_STATE.lx, LION_STATE.lz, pos.x, pos.z)
                  LION_STATE.leaveHeading = undefined // fresh corridor pick (point 188)
                  LION_STATE.leaveT = 0
                  // The feeding predator already stands at the carcass flank
                  // (feedFlank) — the walk-off starts where it is drawn.
                }
              }
            } else {
              // A MIRED calf cannot rise and flee (point 123): the parent's
              // charge still costs its life, but the mud holds the calf for
              // the predator — at the waterhole both are taken, through the
              // existing caught countdown (no new kill path).
              if (calf.mired === undefined) {
                calf.caught = undefined // freed — it rises and flees on its own
                calf.parent = undefined
                a.child = undefined
                // The escape run (point 311): the §19.8 ending owns the calf
                // until it is clear, so the point-262 adoption may not claim it
                // this frame — a re-parented calf walks back to its new parent
                // past the feeding predator instead of fleeing.
                calf.escape = balance.family.escapeSeconds
                // Spared mid-channel (point 362): it swims out, never a fall-in.
                if (channelCroc) swimToChannelBank(calf)
                // …and it grieves what it just watched (point 369): the parent
                // dies below, so the sweep in the family pass — which reads a
                // DEAD parent through a link this branch has already cut — can
                // never see this ending. Armed here, at the death itself.
                mournOrphan(calf, a)
              }
              if (calf.caughtBy === 'crocodile') {
                // The sacrifice at the waterline (point 130): the crocodile
                // takes the charging parent under in the calf's place.
                const cc = herds.crocodile.find((k) => k.lunge && k.lunge.victim === calf)
                takeAnimal(a, 'crocodile', cc ? { x: calf.x, z: calf.z } : null, { sink: true }) // the jaws hold the calf
                if (cc && cc.lunge) {
                  // The parent is taken IN the calf's place (point 319): the
                  // crocodile's catch becomes the parent's body, which it hauls
                  // and holds until it has sunk — it no longer swims off and
                  // leaves the parent dissolving at the bank on its own.
                  cc.lunge.victim = a
                  // And it stays off the bank for a while: the spared calf
                  // still stands right there, so without this rest the
                  // broadened waterline trigger would hand it straight back.
                  cc.ambushRestUntil = clock.elapsedTime + balance.crocodile.driveOffRestSeconds
                }
                calf.caughtBy = undefined
              } else {
                takeAnimal(a, 'predator', LION_STATE.mode !== 'idle' ? { x: LION_STATE.lx, z: LION_STATE.lz } : null, { stain: true })
                if (LION_STATE.victim === calf) LION_STATE.victim = a // the predator feeds on the parent now
              }
            }
          }
        } else if (
          a.child &&
          !a.child.dead &&
          a.child.caught === undefined &&
          a.child.mired === undefined && // the mire (point 123) never shields:
          // the mud holds the calf, the hunt reaches it, and the parent's
          // charge after the catch costs its life beside it.
          LION_STATE.mode === 'chase' &&
          LION_STATE.victim === a.child
        ) {
          // Our calf is being run down (design.md §19): the parent does not flee
          // with it — it holds itself between the hunter and its young, a living
          // shield on the escape line. A hunter that reaches the blocking parent
          // meets the defence roll: it is driven off or killed with the family
          // intact, or it takes the parent in the calf's place and the calf
          // escapes uncaught.
          const calf = a.child
          const h = blockHeading(a.x, a.z, calf.x, calf.z, LION_STATE.lx, LION_STATE.lz, PARENT_BLOCK_OFFSET)
          if (h !== null) {
            // The station run is a flight step (design.md §19.5): deflected at
            // the ocean only, into a river/lake after its calf at the swim pace,
            // riding the sheet there (point 283's re-ground on land).
            fleeMove(a, h, RESCUE_SPEED)
          } else a.fleeAt = simTimeRef.current // on station (maybe mid-river): still the chase's, not the backstop's
          // SWEPT (point 179): the hunter's last MOVE SEGMENT vs the interposing
          // parent, not its current point — a big clamped-dt step must not carry
          // it THROUGH the living shield without registering contact. The segment
          // is reconstructed from the lion's heading + speed (robust — no stored
          // prev-position that a directly-staged hunt could leave stale, which
          // fired the take a frame too early before the calf could flee).
          const lmv = huntPredatorSpeed() * dt
          const lpx = LION_STATE.lx - Math.sin(LION_STATE.lionHeading) * lmv
          const lpz = LION_STATE.lz - Math.cos(LION_STATE.lionHeading) * lmv
          if (segPointDist(lpx, lpz, LION_STATE.lx, LION_STATE.lz, a.x, a.z) < PARENT_TAKE_DIST) {
            // The defence roll (design.md §19.8, points 124/125/146), same
            // rule as the charge above: the shield ATTACKS on contact, so it
            // rolls (the point-125 line) — the hunter that reaches it may be
            // kicked off, or killed outright. Deterministic per event.
            const roll = Math.abs(Math.sin(a.phase * 127.1 + a.x * 311.7 + a.z * 74.7)) % 1
            const outcome = parentAttackOutcome(sp, LION_STATE.predator, roll, balance.parentDefense)
            if (outcome !== 'taken') {
              // Driven off or killed mid-chase: the family stays whole, the
              // parent lives unwounded and the hunt ends at this resolution
              // point (the point-121 claim rule).
              a.kick = PARENT_KICK_SECONDS
              LION_STATE.victim = null
              lameAfterHunt(calf) // the straggler (point 363)
              if (outcome === 'kill') {
                // Revenge (point 146): the hunter drops where it stands and
                // becomes an ordinary herd carcass; straight to idle hides
                // the scripted mesh in the same frame — no walk-off.
                slayPredator(LION_STATE.predator, LION_STATE.lx, LION_STATE.lz, LION_STATE.lionHeading, a)
                LION_STATE.victimHunt = false
                LION_STATE.mode = 'idle'
                LION_STATE.timer = 30 + gameRandom() * 30
              } else {
                LION_STATE.mode = 'leave'
                LION_STATE.heading = leaveHeading(LION_STATE.lx, LION_STATE.lz, pos.x, pos.z)
                LION_STATE.leaveHeading = undefined // fresh corridor pick (point 188)
                LION_STATE.leaveT = 0
              }
            } else {
              calf.parent = undefined // freed — it keeps fleeing on its own
              a.child = undefined
              calf.escape = balance.family.escapeSeconds // the escape run owns it (point 311)
              mournOrphan(calf, a) // …and grieves the shield that fell for it (point 369)
              takeAnimal(a, 'predator', { x: LION_STATE.lx, z: LION_STATE.lz }, { stain: true })
              LION_STATE.victim = a // the hunt closes out feeding on the parent
            }
          }
        }
      }
    }

    // Calf water drama (design.md §19), over the FULL lists like the predation
    // above: a calf that ends up on open water (usually mid-gambol at a shore)
    // struggles there and drifts with the current; its parent wades in, pulls
    // it out and both walk back to the bank. In water close to a waterfall any
    // of them is swept over and dies — and a calf that goes over is followed
    // by its plunging parent, which dies with it.
    for (const sp of CALF_HUNT_SPECIES) {
      for (const a of herds[sp]) {
        if (a.dead) {
          // A waterfall/water victim sinks away on its own — no scavenger
          // lands on open water.
          if (a.inWater !== undefined && a.dissolve !== undefined && a.dissolve > 0) a.dissolve -= dt
          continue
        }
        if (a.young) {
          // The straggler's limp always heals (point 363, the point-118 lesson).
          if (a.lame !== undefined) {
            a.lame += dt
            if (lameFate(a.lame, balance.straggler.healSeconds) === 'healed') a.lame = undefined
            else devAssert(a.lame < balance.straggler.healSeconds + 1, 'lame-window-bounded', () => `${sp} lame=${a.lame}`)
          }
          const isChaseVictim = LION_STATE.mode === 'chase' && LION_STATE.victim === a
          // The drying waterhole (point 123): a mired calf struggles in
          // place — no drift, no self-rescue — until a predator ends it or
          // the mud releases it after the calibratable window (the drama
          // always resolves, the point-118 lesson).
          if (a.mired !== undefined && a.caught === undefined) {
            a.mired += dt
            if (mireFate(a.mired, balance.waterDrama.mireSeconds) === 'released') {
              a.mired = undefined
            }
          }
          // A calf that swam in its chase or its flight (design.md §19.5) is no
          // fall-in: once the chase or flight is over it swims for the nearest
          // bank clear of what it fled where one is in reach, else the least
          // threatened (safeBankTarget — the plain nearest bank
          // was the traveller's own, and the calf shuttled back into the shy
          // ring) under the 312 no-lingering rule (the crossing mover,
          // deadline-bounded — I4) rather than starting the §19.8 struggle.
          const fleeing = a.dodgeHeading !== undefined
          if (a.chaseSwim && !isChaseVictim && a.caught === undefined && !fleeing) {
            const cty = terrainTypeAtWorld(a.x, a.z)
            if (cty !== 'water') a.chaseSwim = undefined
            else if (a.crossing === undefined) {
              const bank = swimOutBank(a, sp)
              const land = bank ? { x: bank.tx, z: bank.tz } : findLandNear(a.x, a.z, seed)
              a.crossing = { tx: land.x, tz: land.z, time: 0 }
            }
          }
          if (a.inWater === undefined && !a.rescued && a.caught === undefined && !isChaseVictim && !a.chaseSwim) {
            const ll = worldToLatLon(a.x, a.z)
            const ter = sampleTerrain(ll.lat, ll.lon, seed)
            const inFlight =
              fleeing || (a.fleeAt !== undefined && simTimeRef.current - a.fleeAt < FLIGHT_GRACE_SECONDS)
            // The crest takes the calf (point 364): a family crossing in a
            // swollen current may lose the calf to the CURRENT — it leaves its
            // line and becomes the ordinary struggling calf, so the drift, the
            // parent's braked wade downstream and the point-122 drowning window
            // run unchanged. Deterministic per frame, hashed like the lame roll.
            if (ter.type === 'water' && a.crossing !== undefined && !inFlight && a.parent && !a.parent.dead) {
              const bw = balance.waterDrama
              const factor = flowFactorAt(ll.lat, ll.lon)
              // Only the remote flood's crest sweeps; rain alone keeps the
              // older drift and drowning roads.
              const crest = factor > seasonFlowFactor(CURRENT_WEATHER.wetness, bw.dryFlowFactor, bw.wetFlowFactor)
              const fl = dramaCurrent(ll.lat, ll.lon)
              const h = Math.sin(a.phase * 77.7 + simTimeRef.current * 13.1 + a.x * 3.3) * 43758.5453
              if (crest && floodSweepsCrossingCalf(
                fl.strength * factor, bw.drownFlowThreshold, bw.floodSweepChancePerSecond, dt, h - Math.floor(h),
              )) {
                // Torn away at once: beside its parent the calf would be
                // pulled out the same frame and the crest never seen. A tear
                // the bank cuts short inside that reach is no sweep.
                const torn = floodTearStep(a.x, a.z, fl.dirLon, -fl.dirLat, bw.floodSweepTearUnits, (wx, wz) => {
                  const w = worldToLatLon(wx, wz)
                  return sampleTerrain(w.lat, w.lon, seed).type === 'water'
                })
                if (Math.hypot(torn.x - a.parent.x, torn.z - a.parent.z) > RESCUE_REACH) {
                  a.crossing = undefined
                  a.floodSwept = true
                  a.x = torn.x
                  a.z = torn.z
                }
              }
            }
            const cause =
              ter.type === 'water'
                ? calfWaterCause({ inFlight, crossing: a.crossing !== undefined, chaseSwim: false })
                : null
            // A flight that carried the calf in marks the swim; the hand-off
            // above sends it to a bank once the flight is over.
            if (cause === 'swim' && inFlight && a.crossing === undefined) a.chaseSwim = { x: a.x, z: a.z }
            if (cause === 'fall-in') {
              // Fell in: start to struggle. A staged fall (the debug trigger)
              // already carries its entry point; otherwise probe for the
              // nearest bank.
              a.inWater = 0
              a.hop = undefined
              // Struggle AT the rendered sheet (point 196): the pose dips from
              // a.y, and the carved bed sits far below the surface mid-channel.
              a.y = sheetAnchorY(waterSurfaceY(ll.lat, ll.lon, seed, ter.height), ter.height, 0.05)
              if (!a.rescueEntry) a.rescueEntry = findLandNear(a.x, a.z, seed)
            }
          }
          if (a.inWater !== undefined && !a.rescued) {
            a.inWater += dt
            const ll = worldToLatLon(a.x, a.z)
            const fd = fallsDistanceDeg(ll.lat, ll.lon)
            if (fd < FALLS_DEATH_RADIUS_DEG) {
              // Swept over the fall: the calf dies, its parent plunges after it.
              takeAnimal(a, 'waterfall', 'here') // the river takes it — it sinks, nothing scavenges
              const par = a.parent
              a.parent = undefined
              if (par && !par.dead) {
                par.plungeTo = { x: a.x, z: a.z }
                par.child = undefined
              }
              continue
            }
            // Drift downstream, harder near a fall (§11-style current) and
            // harder in the rains: the wet season swells the whole drama
            // current (point 122, calibratable in balance.waterDrama).
            const bw = balance.waterDrama
            const season = flowFactorAt(ll.lat, ll.lon)
            // dramaCurrent, not riverFlow: the sea-mouth slack is the
            // traveller's rule (point 316) and killed the drowning on the last
            // reach of every sea-bound river (geoIndex.dramaCurrent).
            const flow = dramaCurrent(ll.lat, ll.lon)
            if (flow.strength > 0) {
              const boost =
                fd < FALLS_DRIFT_RADIUS_DEG ? 1 + (FALLS_DRIFT_BOOST - 1) * (1 - fd / FALLS_DRIFT_RADIUS_DEG) : 1
              const stepDeg = flow.strength * season * CALF_DRIFT_DEG * boost * dt
              // The drift follows the CHANNEL (channelDriftStep): the raw
              // segment tangent cut every bend and beached the calf, where
              // the current dies and neither rescue nor drowning resolves.
              const moved = channelDriftStep(
                a.x,
                a.z,
                flow.dirLon * stepDeg * UNITS_PER_DEGREE,
                -flow.dirLat * stepDeg * UNITS_PER_DEGREE,
                (wx, wz) => {
                  const w = worldToLatLon(wx, wz)
                  return sampleTerrain(w.lat, w.lon, seed).type === 'water'
                },
              )
              a.x = moved.x
              a.z = moved.z
              const nll = worldToLatLon(a.x, a.z)
              const nh = sampleTerrain(nll.lat, nll.lon, seed).height
              a.y = sheetAnchorY(waterSurfaceY(nll.lat, nll.lon, seed, nh), nh, 0.05)
            }
            // Calm water lets an unaided calf clamber out exhausted; a swollen
            // current holds it under until it drowns (design.md §19.8).
            const fate = waterStruggleFate(
              flow.strength * season,
              a.inWater,
              STRUGGLE_SELF_RESCUE,
              bw.drownSeconds,
              bw.drownFlowThreshold,
            )
            if (fate === 'drowned') {
              takeAnimal(a, 'drowning', 'here') // the river takes it — it sinks, nothing scavenges
              const par = a.parent
              a.parent = undefined
              if (par) par.child = undefined
              continue
            }
            if (fate === 'self-rescue') a.rescued = true
          }
          if (a.rescued) {
            // Pulled out (or clambering out): walk back to the entry bank.
            const entry = a.rescueEntry ?? (a.rescueEntry = findLandNear(a.x, a.z, seed))
            const dx = entry.x - a.x
            const dz = entry.z - a.z
            const d = Math.hypot(dx, dz)
            if (d > 0.3) {
              a.x += (dx / d) * RETURN_SPEED * dt
              a.z += (dz / d) * RETURN_SPEED * dt
            }
            const ll = worldToLatLon(a.x, a.z)
            const ter = sampleTerrain(ll.lat, ll.lon, seed)
            // Wade out chest-deep ON the sheet (point 196), never along the bed.
            if (ter.type === 'water') a.y = sheetAnchorY(waterSurfaceY(ll.lat, ll.lon, seed, ter.height), ter.height, 0.32)
            if (ter.type !== 'water' || d <= 0.3) {
              // Back on the bank: shake off and rejoin the herd.
              a.inWater = undefined
              a.rescued = undefined
              a.rescueEntry = undefined
              a.floodSwept = undefined
              a.y = Math.max(0.02, ter.height)
            }
          }
        } else if (a.plungeTo) {
          // Our calf went over the fall: plunge after it (design.md §19).
          // A SURRENDER, not an attack (point 125): the plunge never rolls
          // the defence — the parent gives itself to the water.
          const dx = a.plungeTo.x - a.x
          const dz = a.plungeTo.z - a.z
          const d = Math.hypot(dx, dz) || 1
          a.x += (dx / d) * PLUNGE_SPEED * dt
          a.z += (dz / d) * PLUNGE_SPEED * dt
          if (d < PLUNGE_REACH) {
            takeAnimal(a, 'waterfall', 'here', { sink: true }) // sinks in the plunge pool like its calf
          }
        } else if (a.child && !a.child.dead && a.child.inWater !== undefined) {
          const calf = a.child
          if (!calf.rescued) {
            // Wade in toward the struggling calf and pull it out on reach.
            const dx = calf.x - a.x
            const dz = calf.z - a.z
            const d = Math.hypot(dx, dz)
            if (d > RESCUE_REACH) {
              // The swollen current brakes the wader (points 122/127): in the
              // water the burst is divided by the season flow factor, so the
              // rains' drowning drama survives the sprint. On the bank the
              // parent runs the full burst.
              const pll = worldToLatLon(a.x, a.z)
              const wspd =
                sampleTerrain(pll.lat, pll.lon, seed).type === 'water'
                  ? wadeSpeed(RESCUE_SPEED, flowFactorAt(pll.lat, pll.lon))
                  : RESCUE_SPEED
              a.x += (dx / d) * wspd * dt
              a.z += (dz / d) * wspd * dt
            } else {
              calf.rescued = true
              if (!calf.rescueEntry) calf.rescueEntry = findLandNear(calf.x, calf.z, seed)
            }
            // The rescuer is at the river's mercy too: wading close to a fall
            // it is swept over and dies, and the calf struggles on alone —
            // and a parent that stays too long in a swollen current drowns
            // beside its calf (point 122).
            const ll = worldToLatLon(a.x, a.z)
            const ter = sampleTerrain(ll.lat, ll.lon, seed)
            if (ter.type === 'water') {
              // Chest-deep on the rendered sheet (point 196), like a crossing.
              a.y = sheetAnchorY(waterSurfaceY(ll.lat, ll.lon, seed, ter.height), ter.height, 0.32)
              a.wadeTime = (a.wadeTime ?? 0) + dt
              const bw = balance.waterDrama
              const season = flowFactorAt(ll.lat, ll.lon)
              const wadeFlow = dramaCurrent(ll.lat, ll.lon) // same drama current as the calf's
              const swept = fallsDistanceDeg(ll.lat, ll.lon) < FALLS_DEATH_RADIUS_DEG
              const drowned =
                waterStruggleFate(
                  wadeFlow.strength * season,
                  a.wadeTime,
                  Infinity, // a wading parent never "self-rescues" — it leaves by escort
                  bw.drownSeconds,
                  bw.drownFlowThreshold,
                ) === 'drowned'
              if (swept || drowned) {
                takeAnimal(a, swept ? 'waterfall' : 'drowning', 'here', { sink: true })
                calf.parent = undefined
                a.child = undefined
              }
            } else {
              a.wadeTime = undefined
              // Ground-follow (point 203(A)): the land approach carries its own
              // standing height — the sweep skips rescue parents entirely.
              if (ter.type !== 'ocean') a.y = Math.max(0.02, ter.height)
            }
          } else if (calf.rescueEntry) {
            // Escort the pulled-out calf back to the bank. The wade is over —
            // the drown clock must not carry into the next drama (point 122).
            a.wadeTime = undefined
            const dx = calf.rescueEntry.x - a.x
            const dz = calf.rescueEntry.z - a.z
            const d = Math.hypot(dx, dz)
            if (d > 1) {
              a.x += (dx / d) * RETURN_SPEED * dt
              a.z += (dz / d) * RETURN_SPEED * dt
              // Ground-follow (point 203(A)): the escort too is sweep-skipped.
              const ell = worldToLatLon(a.x, a.z)
              const ett = sampleTerrain(ell.lat, ell.lon, seed)
              if (ett.type !== 'water' && ett.type !== 'ocean') a.y = Math.max(0.02, ett.height)
            }
          }
        }
      }
    }

    // Trample grief (design.md §19), over the FULL lists like the dramas above:
    // a parent whose calf was trampled charges the nearest elephant's feet and
    // lets itself be trampled too. It runs at the LIVE elephant, not the death
    // spot — the herd walks on. No kill here: the trample check in the render
    // loop takes the arriving parent, which is the whole point (one code path).
    // A SURRENDER, not an attack (point 125): the grief charge never rolls
    // the defence — it goes under the feet by choice (points 119/134).
    // Scans every non-elephant species; only a parent whose calf was
    // trampled carries trampleTo.
    for (const sp of SPECIES) {
      if (sp === 'elephant') continue
      for (const a of herds[sp]) {
        if (a.dead || a.trampleTo === undefined) continue
        // The grief ALWAYS resolves: with no elephant left to trample it (all
        // dead or streamed out), or once the window runs out, the parent stops
        // and rejoins the herd — never a drive that cannot end.
        const target = griefTarget(a.x, a.z, herds.elephant)
        a.grief = (a.grief ?? 0) - dt
        if (target === null || a.grief <= 0) {
          a.trampleTo = undefined
          a.grief = undefined
          continue
        }
        // Aim at the elephant's FRONT (point 259): only a touch from ahead —
        // where the moving elephant is travelling toward the parent — triggers
        // the trample (the trampleKills direction condition in the render loop).
        // A parent that only reaches the flank/rear is not crushed and keeps
        // re-aiming; the grief window (deadline above) still always resolves it.
        const front = frontInterceptTarget(target.x, target.z, target.heading, GRIEF_FRONT_REACH)
        a.trampleTo = front
        const dx = front.x - a.x
        const dz = front.z - a.z
        const d = Math.hypot(dx, dz) || 1
        a.x += (dx / d) * TRAMPLE_GRIEF_SPEED * dt
        a.z += (dz / d) * TRAMPLE_GRIEF_SPEED * dt
        groundFollow(a) // point 283: the grief charge renders at a.y — re-ground it after the step
      }
    }

    // The vigil (design.md §19.8, point 121), over the FULL lists like the
    // dramas above: the bereaved parent walks to its calf's carcass and holds
    // there. It ALWAYS resolves (the point-118 lesson): once the carcass is
    // gone/dissolved or the window runs out, the field clears and the parent
    // simply resumes normal behaviour — never a drive with no exit.
    // A SURRENDER, not an attack (point 125): a keeper seized by the drawn
    // predator (121 (f)) stands and is taken — it never rolls the defence.
    for (const sp of CALF_HUNT_SPECIES) {
      for (const a of herds[sp]) {
        if (a.dead || a.vigil === undefined) continue
        const v = a.vigil
        v.time += dt
        const carcassGone =
          v.carcass.gone === true || (v.carcass.dissolve !== undefined && v.carcass.dissolve <= 0)
        if (v.time > balance.vigil.seconds || carcassGone) {
          a.vigil = undefined
          continue
        }
        const dx = v.x - a.x
        const dz = v.z - a.z
        const d = Math.hypot(dx, dz)
        if (d > VIGIL_HOLD_DIST) {
          a.x += (dx / d) * YOUNG_FOLLOW_SPEED * dt
          a.z += (dz / d) * YOUNG_FOLLOW_SPEED * dt
          { // ground-follow (point 203(A)): a mover carries its standing height
            const gfl = worldToLatLon(a.x, a.z)
            const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
            if (gft.type !== 'water' && gft.type !== 'ocean') a.y = groundedBodyY(gft.height)
          }
        }
      }
    }

    // Orphan adoption (design.md §19.8, point 262): a juvenile whose parent has
    // died — by ANY cause resolved above (predator sacrifice, crocodile, trample
    // grief, drowning) or streamed out from under it — is taken in by the nearest
    // eligible ADULT of its own kind within balance.family.adoptionRadius, which
    // becomes its new parent. The §19.8 family dramas (defence/shield/sacrifice,
    // the grief-trample, the water rescue) then recur for the new pairing instead
    // of a one-off orphaning. Runs every frame over the full lists, so it also
    // acts as the re-check clause: an orphan with no adult in range yet is picked
    // up the moment a herd-mate roams within reach. The candidate pool is the
    // young's OWN single-species herd, and findAdopter caps it to live,
    // non-predator, childless adults — so re-linking never dangles a parent
    // reference, clobbers another calf's parent, or links a predator/self/dead.
    // ORDERING (point 311): a §19.8 ending already running on a young resolves
    // BEFORE the adoption may claim it — `findAdopter` refuses a CAUGHT calf
    // (an adopted-mid-struggle calf handed a passing herd-mate the parent role
    // and sent it charging to its death for a calf it had just met) and one
    // still running its escape after its parent's sacrifice (without which the
    // freed calf was re-parented in the same frame and walked back past the
    // kill instead of fleeing). The escape window is a hard deadline counted
    // down here for EVERY species (predator cubs included, so the field can
    // never linger unticked), and the adoption resumes the moment it expires:
    // point 262's guarantee is deferred, not dropped.
    // SEPARATION (point 341): the bond gets the same hard deadline. A juvenile
    // out of reach of its LIVING parent — farther than the follow radius — for
    // longer than balance.family.reunionSeconds has the bond RESOLVED here:
    // both links cleared and the young handed straight to the adoption below, so
    // a walk toward a parent it can never reach always ends. The clock runs only
    // while the calf is genuinely out of reach (a gambol at the leash edge or a
    // short flight resets it) and freezes inside a running §19.8 ending, whose
    // own deadline resolves first. The just-released parent is barred from that
    // frame's adoption, so the calf is not handed back to the very adult it
    // spent the whole window failing to reach — from the NEXT frame on it is an
    // ordinary candidate again, so a pair that merely drifted apart re-forms.
    // Predator cubs stay out of BOTH passes: they can never be
    // adopted, so releasing a cub from a living lioness — one long hunt away
    // from its side — would end that pairing for good. Their phantom case is
    // already covered by the cull severing the pair above.
    {
      const ADOPTION_RADIUS = balance.family.adoptionRadius
      const REUNION_SECONDS = balance.family.reunionSeconds
      for (const sp of SPECIES) {
        // Predators never adopt (a lion cub whose lioness died stays orphaned);
        // the pool is thus homogeneous and non-predator, so findAdopter's
        // same-species/predator gates hold by construction.
        const predatorHerd = isPredatorSpecies(sp)
        for (const a of herds[sp]) {
          if (a.escape !== undefined) a.escape = tickEscapeRun(a.escape, dt)
          if (a.bereaved !== undefined) a.bereaved = tickEscapeRun(a.bereaved, dt) // point 1213
          // The orphan's mourning window (point 369) runs on its OWN clock: it
          // is counted down here for EVERY animal — predator cubs included, so
          // the field can never linger unticked — and neither the adoption below
          // nor a danger response pauses it. At zero the watch is packed away
          // and the young plays again (invariant I4: it always resolves).
          if (a.mourn !== undefined) {
            a.mourn = tickMourning(a.mourn, dt)
            if (a.mourn === undefined) a.mournAt = undefined
          }
          if (predatorHerd) continue
          if (a.dead || a.young !== true) continue
          let released: Animal | null = null
          if (a.parent && !a.parent.dead) {
            const sep = tickFamilySeparation(
              a.separated,
              Math.hypot(a.parent.x - a.x, a.parent.z - a.z),
              YOUNG_FOLLOW_RADIUS,
              dt,
              REUNION_SECONDS,
              adoptionHeld(a),
            )
            a.separated = sep.separated
            if (!sep.resolve) continue // still has a living parent within reach of reuniting
            released = a.parent
            severFamilyLinks(a)
          } else {
            a.separated = undefined // no living parent to be separated from
            // The orphan's mourning window (design.md §19.8, point 369): a
            // parent that DIED in the world — by any cause that leaves the link
            // standing (the hunt, the crocodile, the trample, a drowning) — is
            // grieved before the calf plays again. The two sacrifice sites cut
            // the bond themselves and arm it at the death instead, so nothing is
            // counted twice. Severing here is the point-341 rule applied to a
            // body: no juvenile keeps a parent that is gone, and the adoption
            // below then picks it up as an ordinary orphan — subdued, but
            // following its new parent.
            if (orphanMourns(a.parent)) {
              mournOrphan(a, a.parent as Animal)
              severFamilyLinks(a)
            }
          }
          const adopter = findAdopter(a, herds[sp], ADOPTION_RADIUS, { exclude: released })
          if (adopter) {
            a.parent = adopter
            adopter.child = a
          }
        }
      }
    }

    // Intraspecies combat (design.md §19.17, point 264), over the FULL herd
    // lists like the dramas above so a bout that straddles the instance cap
    // still resolves. A NEW drama state on the shared core, not a second
    // chase: it reuses the same claim-from-idle rule, deflected steps that
    // refuse all water (wetOrSea — fights never swim), the same carcass system and the same hard-deadline
    // discipline as the §19.8 dramas and the §19.16 ambush.
    //
    // WHICH species fight is the research's answer, not the code's
    // (docs/intraspecies-combat-1890.md): FIGHT_PROFILES carries a row per
    // rendered animal, and only its `live` fighters are seeded here. The
    // research's "adult MALES" cue has no sex model to key on, so the low
    // disposition rate stands in for the male fraction; juveniles are excluded
    // outright (they are the protected young of §19.8) and so is a parent with
    // a living calf — a bull that ran off to fight would drag its calf's leash
    // across the plain, and §19.8 owns that actor.
    {
      const fb = balance.fight
      const fightSpeed = PREY_WALK_SPEED * fb.approachBurst
      const wetOrSea = (x: number, z: number) => {
        const ll = worldToLatLon(x, z)
        const ty = sampleTerrain(ll.lat, ll.lon, seed).type
        return ty === 'ocean' || ty === 'water'
      }
      // Move an animal one fight step and carry its standing height with it
      // (point 203(A)) — never onto water (point 312: an animal neither spawns
      // in it nor lingers in it, and a fight must not park two bodies in a river).
      const fightStep = (sp: string, a: Animal, x: number, z: number) => {
        a.x = x
        a.z = z
        const ll = worldToLatLon(a.x, a.z)
        const gt = sampleTerrain(ll.lat, ll.lon, seed)
        // deflectedStep/calfFleeStep refuse a wet step by construction; the
        // assert is the tripwire that keeps it so, judged on the step actually
        // taken rather than on a body that may have been streamed in at a bank.
        devAssert(
          gt.type !== 'water' && gt.type !== 'ocean',
          'fight-in-water',
          () => `${sp} fighter stepped onto ${gt.type} at ${a.x.toFixed(1)},${a.z.toFixed(1)}`,
        )
        if (gt.type !== 'water' && gt.type !== 'ocean') a.y = groundedBodyY(gt.height)
      }
      /** Every ending of a bout runs through here: both sides are released and
       *  put on cooldown, so no animal is ever left engaged with nobody. */
      const endFight = (a: Animal) => {
        const foe = a.fight?.foe
        a.fight = undefined
        a.fightCooldown = fb.cooldownSeconds
        a.fightRollAt = fb.dispositionInterval
        if (foe && foe.fight?.foe === a) {
          foe.fight = undefined
          foe.fightCooldown = fb.cooldownSeconds
          foe.fightRollAt = fb.dispositionInterval
        }
      }
      /** Free to be pulled into a fight this frame? The §19.8/§19.16 claim rule
       *  (research §4.1): an animal any other drama owns is spoken for. */
      const fightEligible = (a: Animal) =>
        !a.dead &&
        a.young !== true &&
        a.fight === undefined &&
        (a.fightCooldown ?? 0) <= 0 &&
        a.drink === undefined &&
        (a.child === undefined || a.child.dead === true) &&
        a.vigil === undefined &&
        a.kick === undefined &&
        a.plungeTo === undefined &&
        a.trampleTo === undefined &&
        a.lure === undefined &&
        a.dying === undefined &&
        !claimedByAnotherDrama({ ...a, isLionVictim: a === LION_STATE.victim })
      for (const sp of FIGHTING_SPECIES) {
        const list = herds[sp as Species]
        if (!list) continue
        for (const a of list) {
          if (a.fightCooldown !== undefined) {
            a.fightCooldown -= dt
            if (a.fightCooldown <= 0) a.fightCooldown = undefined
          }
          const bout = a.fight
          if (bout === undefined) continue
          const foe = bout.foe
          // THE PAIR IS CHECKED FROM BOTH SIDES, before anything is driven
          // (point 341's lesson): this animal itself may have died or been
          // claimed since the bout began — an elephant trampled it, a hunt took
          // it — and its opponent may have left the world (culled, killed,
          // streamed out). Either way the bout ENDS and BOTH are released; a
          // quarry left holding a body that is gone would keep the drama flag,
          // and with it the fight pose and the no-flight, for good.
          if (fightPairBroken(a, foe)) {
            endFight(a) // releases the foe too while it still holds this pair
            continue
          }
          // Only the AGGRESSOR drives the pair from here — the quarry's flight is
          // stepped from this same branch, so the bout advances exactly once.
          if (!bout.aggressor) continue
          bout.time += dt
          if (bout.mode === 'clash') {
            bout.clash += dt
            if (!clashOver(bout.clash, fb.clashSeconds)) continue
            // The resolution (point 264): one size-weighted roll picks the
            // loser, the species' researched lethality decides whether the loss
            // is fatal. A fatal one drops an ORDINARY carcass — lionFed stays
            // false, so the ground scavengers and the §19.6 vultures work it
            // exactly like a trampled grazer; no bespoke body path. A dead
            // parent is picked up by the orphan pass above on the next frame.
            // An elder always loses to a younger adult (design.md §19.18).
            const res = fightResolveAged(
              sp, { size: a.scale, elderly: a.elderly }, { size: foe.scale, elderly: foe.elderly },
              gameRandom(), gameRandom(), fb,
            )
            const loser = res.loser === 'a' ? a : foe
            const winner = loser === a ? foe : a
            endFight(a)
            if (res.lethal) {
              loser.dead = true
              recordDeathCause(loser, 'fight')
              if (import.meta.env.DEV) assertVisibleDeath(loser, actorDistance(loser, winner), sp)
              loser.lionFed = false
              loser.dissolve = CARCASS_DISSOLVE_SECONDS
              loser.drink = undefined
              pushStain(loser.x, loser.z)
            } else {
              // Submission: the loser yields and withdraws, unhurt — the
              // ritualised Tier B ending the research insists on.
              loser.dodgeHeading = Math.atan2(loser.x - winner.x, loser.z - winner.z)
            }
            continue
          }
          const gap = Math.hypot(foe.x - a.x, foe.z - a.z)
          const fromOrigin = Math.hypot(foe.x - bout.ox, foe.z - bout.oz)
          const outcome = fightApproachOutcome(bout.mode, gap, fromOrigin, bout.time, fb)
          if (outcome === 'driveOff') {
            // The aggressor is satisfied (or the deadline expired): it breaks
            // off, nobody dies. The quarry keeps the heading it fled on.
            endFight(a)
            continue
          }
          if (outcome === 'clash') {
            bout.mode = 'clash'
            bout.clash = 0
            if (foe.fight) {
              foe.fight.mode = 'clash'
              foe.fight.clash = 0
            }
            continue
          }
          // Still approaching: the aggressor charges its opponent, deflecting
          // around river, lake and ocean water alike (wetOrSea).
          const toFoe = Math.atan2(foe.x - a.x, foe.z - a.z)
          const step = deflectedStep(a.x, a.z, toFoe, fightSpeed * dt, wetOrSea, 0.9)
          if (step.moved) fightStep(sp, a, step.x, step.z)
          a.face = toFoe
          if (bout.mode === 'converge') {
            // Both want it: the opponent runs at the aggressor in turn.
            const toSelf = Math.atan2(a.x - foe.x, a.z - foe.z)
            const fs = deflectedStep(foe.x, foe.z, toSelf, fightSpeed * dt, wetOrSea, 0.9)
            if (fs.moved) fightStep(sp, foe, fs.x, fs.z)
            foe.face = toSelf
          } else {
            // One-sided: the quarry flees, slower, on the corridor flight
            // (calfFleeStep, point 226) with the water-refusing wetOrSea
            // predicate — unlike a hunted calf's chaseFleeStep, it never swims.
            // An elder quarry flees at its reduced pace (design.md §19.18).
            const fl = calfFleeStep(
              foe.x, foe.z, a.x, a.z,
              fightSpeed * fb.quarryFleeFactor * elderSpeedFactor(foe.elderly, balance.elderly.speedFactor) * dt,
              wetOrSea, 0.8, foe.fleeCorridor,
            )
            foe.fleeCorridor = fl.corridor
            if (fl.moved) fightStep(sp, foe, fl.x, fl.z)
            foe.face = fl.heading
          }
          // Invariant I4 (point 186): no bout outlives its own deadlines. The
          // slack covers one frame of overshoot on each clock.
          devAssert(
            bout.time <= fb.approachSeconds + fb.clashSeconds + 2,
            'fight-bout-bounded',
            () => `${sp} bout=${bout.time.toFixed(1)}s mode=${bout.mode} gap=${gap.toFixed(1)}`,
          )
          // A bout is always MUTUAL (point 264): both sides hold the same pair,
          // so no animal can be left engaged with an opponent that has moved on.
          devAssert(
            foe.fight?.foe === a && foe.fight.aggressor !== bout.aggressor,
            'fight-pair-symmetric',
            () => `${sp} half-engaged: foe.fight=${foe.fight ? 'set' : 'none'}`,
          )
        }
        // Seed fresh bouts LAST, so an animal released this frame does not
        // re-engage in the same one. The roll runs on its own cadence, not per
        // frame, so the rate reads as "per dispositionInterval seconds".
        for (const a of list) {
          a.fightRollAt = (a.fightRollAt ?? fb.dispositionInterval) - dt
          if (a.fightRollAt > 0) continue
          a.fightRollAt = fb.dispositionInterval
          if (!fightEligible(a)) continue
          // An elder never starts a fight (design.md §19.18).
          if (!fightInitiates(sp, a.elderly, gameRandom(), fb.dispositionRate)) continue
          const foe = pickFightOpponent(
            a.x, a.z,
            list.filter((c) => c !== a && fightEligible(c)),
            fb.seekRadius,
          )
          if (!foe) continue
          // Path (a) vs (b) (point 264): the opponent's own disposition decides
          // whether the two run AT each other or one chases the other.
          // An elder opponent never wants it: the bout becomes a HUNT and the
          // elder flees the impending conflict (design.md §19.18).
          const mode = fightApproach(true, fightInitiates(sp, foe.elderly, gameRandom(), fb.dispositionRate))
          const bout = { ox: a.x, oz: a.z, time: 0, clash: 0 }
          a.fight = { foe, mode, aggressor: true, ...bout }
          foe.fight = { foe: a, mode, aggressor: false, ...bout }
        }
      }
    }

    // Natural death of old age (design.md §19.18, point 265; research
    // docs/fauna-behaviour-1890.md §4/§5). An IDLE elder occasionally begins
    // to die with no outside cause, at the calibratable rate. The decline is
    // the pure stepDying: it FAILS on its feet, slowing progressively (a
    // grazer staggers on; an elephant leaves its herd and drifts to water or
    // the §4.4 graveyard, walked by the elephant loop below), goes DOWN — the
    // moment the ordinary per-carcass vulture flock is drawn to gather over it
    // (the scavenging pass) — and then DIES into the ordinary carcass system,
    // which the same flock then consumes. No second body path, no new flock.
    {
      const be = balance.elderly
      const timing = { seconds: be.dyingSeconds, downFraction: be.downFraction, graceFactor: be.dyingGraceFactor }
      const failSeconds = dyingFailSeconds(timing)
      const wetOrSea = (x: number, z: number) => {
        const ll = worldToLatLon(x, z)
        const ty = sampleTerrain(ll.lat, ll.lon, seed).type
        return ty === 'ocean' || ty === 'water'
      }
      for (const sp of ELDER_RENDER_SPECIES) {
        for (const a of herds[sp]) {
          if (a.dead || a.elderly !== true) continue
          if (a.dying === undefined) {
            // Only an idle elder begins: one a drama holds keeps that drama, and
            // a guardian of a living (adopted) young keeps its charge.
            if (isInDrama(dramaStateOf(a, false)) || (a.child !== undefined && a.child.dead !== true)) continue
            if (!naturalDeathStarts(gameRandom(), be.deathRatePerMinute, dt)) continue
            a.dying = { elapsed: 0 }
            a.drink = undefined
            a.bathe = undefined
            a.dodgeHeading = undefined
          }
          const dy = a.dying
          // A predator's catch, the water or the fire took the failing animal
          // over: that drama decides its end, the decline waits.
          if (dyingSuspended(a, a === LION_STATE.victim)) continue
          if (dy.target === undefined) {
            dy.target = sp === 'elephant'
              ? elephantDyingTarget(a.x, a.z, findWaterNear(a.x, a.z, seed), GRAVEYARD_POS, be.graveyardReach)
              : null
            if (dy.target === null) dy.arrived = true
          }
          const stage = stepDying(dy, dt, dy.arrived === true, timing)
          dy.stage = stage
          // Invariant I4: every natural death resolves within its deadline.
          devAssert(
            dy.elapsed <= dyingDeadline(timing) + 2,
            'dying-bounded',
            () => `${sp} dying ${dy.elapsed.toFixed(1)}s stage=${stage} arrived=${dy.arrived === true}`,
          )
          if (stage === 'dead') {
            // The body is its own visible cause: the decline was depicted.
            a.dead = true
            recordDeathCause(a, 'old-age')
            if (import.meta.env.DEV) assertVisibleDeath(a, actorDistance(a, 'here'), sp)
            a.lionFed = false
            if (sp === 'elephant' && a.heading !== undefined) a.rot = a.heading // the carcass lies as it walked
            a.dying = undefined
            continue
          }
          // The elephant loop walks a dying elephant; a downed animal lies still.
          if (sp === 'elephant' || stage !== 'failing') continue
          if (dy.heading === undefined) dy.heading = a.rot
          const pace =
            DYING_WALK_SPEED *
            elderSpeedFactor(true, be.speedFactor) *
            dyingSlowdown(dy.elapsed, failSeconds, be.dyingSpeedFloor)
          const step = deflectedStep(a.x, a.z, dy.heading, pace * dt, wetOrSea, 0.9)
          if (step.moved) {
            a.x = step.x
            a.z = step.z
            dy.heading = step.heading
            const ll = worldToLatLon(a.x, a.z)
            const gt = sampleTerrain(ll.lat, ll.lon, seed)
            if (gt.type !== 'water' && gt.type !== 'ocean') a.y = groundedBodyY(gt.height)
          }
        }
      }
    }

    // Animal-animal collision (design.md §19): live animals never stand in or
    // walk through one another — every overlapping pair parts, each member
    // moving toward its own half of the overlap at most SEPARATION_MAX_SPEED
    // per second (a spatial grid keeps the pass O(n·k)). Exempt are the scripted dramas that need contact (a caught
    // or in-water calf, a charging/plunging parent) and the elephant×smaller-
    // prey pair, where walking over a too-slow animal IS the designed trample.
    {
      const inDrama = (b: Animal): boolean =>
        b.dead ||
        b.caught !== undefined ||
        b.inWater !== undefined ||
        b.mired !== undefined ||
        b.rescued !== undefined ||
        b.plungeTo !== undefined ||
        b.trampleTo !== undefined ||
        b.vigil !== undefined ||
        b.crossing !== undefined ||
        b.fireTrapped !== undefined ||
        // A fight NEEDS contact (point 264): the separation push would shove
        // the two apart every frame and the clash could never close.
        b.fight !== undefined ||
        // A parent wading to a calf in the water is mid-drama too (point 197):
        // the backstop already exempts a child-inWater/mired parent, so the
        // collision push matches it.
        (b.child !== undefined && !b.child.dead &&
          (b.child.caught !== undefined || b.child.mired !== undefined || b.child.inWater !== undefined)) ||
        // The active chase victim and its blocking parent sprint on exact
        // lines; herd-mates shoving them every frame trembled the hunt.
        (LION_STATE.mode === 'chase' &&
          (LION_STATE.victim === b || (b.child !== undefined && LION_STATE.victim === b.child)))
      const grid = new Map<string, Array<{ a: Animal; sp: Species }>>()
      for (const sp of SPECIES) {
        for (const a of herds[sp]) {
          if (inDrama(a)) continue
          const key = `${Math.floor(a.x / SEPARATION_CELL)},${Math.floor(a.z / SEPARATION_CELL)}`
          let cellList = grid.get(key)
          if (!cellList) {
            cellList = []
            grid.set(key, cellList)
          }
          cellList.push({ a, sp })
        }
      }
      const neighbors: Array<[number, number, number]> = []
      for (const sp of SPECIES) {
        for (const a of herds[sp]) {
          if (inDrama(a)) continue
          const ra = BODY_RADIUS[sp] * a.scale
          const gx = Math.floor(a.x / SEPARATION_CELL)
          const gz = Math.floor(a.z / SEPARATION_CELL)
          neighbors.length = 0
          for (let dz2 = -1; dz2 <= 1; dz2++) {
            for (let dx2 = -1; dx2 <= 1; dx2++) {
              const cellList = grid.get(`${gx + dx2},${gz + dz2}`)
              if (!cellList) continue
              for (const n of cellList) {
                if (n.a === a) continue
                // A calf plays and nurses right beside its parent — never part
                // the pair, or they jitter as separation fights play/follow.
                if (a.child === n.a || a.parent === n.a) continue
                // Trample pairs stay unseparated (design.md §19).
                if ((sp === 'elephant') !== (n.sp === 'elephant')) continue
                neighbors.push([n.a.x, n.a.z, ra + BODY_RADIUS[n.sp] * n.a.scale])
              }
            }
          }
          if (neighbors.length === 0) continue
          let [dx, dz] = separationPush(a.x, a.z, neighbors)
          // Pinned-at-a-water-edge resolve (point 222): if the raw push would
          // shove this animal toward impassable water, the water setback reverts
          // it every frame and the pair never parts — resolve along the shore
          // tangent instead. The water-dwellers (flamingo wader, crocodile) are
          // exempt; they belong at the water. Cheap: the ring sample runs only
          // when a non-zero push actually points at water.
          if ((dx !== 0 || dz !== 0) && sp !== 'flamingo' && sp !== 'crocodile') {
            const m0 = Math.hypot(dx, dz)
            const reach = ra + 0.6
            const pll = worldToLatLon(a.x + (dx / m0) * reach, a.z + (dz / m0) * reach)
            const pt = sampleTerrain(pll.lat, pll.lon, seed).type
            if (pt === 'water' || pt === 'ocean') {
              const wn = waterNormalAt(a.x, a.z, seed)
              if (wn) [dx, dz] = edgeSeparationPush(a.x, a.z, neighbors, wn)
            }
          }
          if (dx !== 0 || dz !== 0) {
            // Clamp the correction to a walking pace: the full geometric
            // half-overlap per frame acted as a teleport that the behaviours
            // reversed next frame — a push-pull vibration wherever animals
            // bunch (dodging an elephant, playing calves). As a bounded
            // force the pair still parts within moments, just smoothly.
            const m = Math.hypot(dx, dz)
            const cap = SEPARATION_MAX_SPEED * dt
            const k = m > cap ? cap / m : 1
            a.x += dx * k
            a.z += dz * k
            // Ground-follow (point 203(A)): the pushes are small but continuous
            // — at a crowded bank slope (the dry-season gathering) they drifted
            // an animal off its cached standing height until it stood in the
            // earth. Land only; water occupants are owned by their dramas.
            const gfl = worldToLatLon(a.x, a.z)
            const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
            if (gft.type !== 'water' && gft.type !== 'ocean') a.y = groundedBodyY(gft.height)
          }
        }
      }
    }

    // The §19.5 water backstop: a rotating slice of the herds is checked each
    // frame (full coverage every few frames). Anyone on an OCEAN cell is set
    // back to the nearest land at once — the sea is the world's edge. Anyone
    // resting on river/lake water (not in a drama, not in flight) swims for
    // the NEAREST bank under its own power (point 312); only with no bank in
    // swim reach is it set back onto land.
    {
      const phase = waterSweep.current++ % 7
      for (const sp of SPECIES) {
        // Flamingos are shoreline waders and the crocodile's home IS the
        // water (design.md §19.16) — both stand exempt.
        if (sp === 'flamingo' || sp === 'crocodile') continue
        const list = herds[sp]
        for (let i = phase; i < list.length; i += 7) {
          const a = list[i]
          // In-game invariants (point 207(i)) — piggyback on the sweep slice so
          // the swept herds (flamingos and crocodiles are skipped above) are
          // asserted every few frames at no extra pass: positions stay finite,
          // and crossings and caught windows respect their deadlines (the I4
          // rule made loud — a silent violation now fails ANY suite).
          devAssert(
            Number.isFinite(a.x) && Number.isFinite(a.z) && Number.isFinite(a.y),
            'animal-position-finite',
            () => `${sp} at ${a.x},${a.z},${a.y}`,
          )
          if (a.crossing !== undefined)
            devAssert(
              a.crossing.time <= balance.waterCross.resolveSeconds + 2,
              'crossing-deadline',
              () => `${sp} crossing for ${a.crossing?.time.toFixed(1)}s`,
            )
          if (a.caught !== undefined)
            devAssert(a.caught <= CAUGHT_DURATION + 2, 'caught-window-bounded', () => `${sp} caught=${a.caught}`)
          // A running water drama owns its actor (point 312(d), keyed on the
          // drama STATE): struggle, rescue, plunge, a purposeful crossing or
          // swim-out, a caught victim at the waterline (point 197), and a
          // parent wading to or charging for its calf (point 383) — no
          // leave-the-water rule may pull any of them out. The collision
          // push's `inDrama` covers this list and additionally exempts fire,
          // fight and active-chase actors.
          const owned = waterDramaOwns({
            dead: a.dead,
            inWater: a.inWater,
            mired: a.mired,
            rescued: a.rescued,
            plungeTo: a.plungeTo,
            trampleTo: a.trampleTo,
            vigil: a.vigil,
            crossing: a.crossing,
            caught: a.caught,
            childInDrama:
              !!a.child && !a.child.dead &&
              (a.child.inWater !== undefined || a.child.mired !== undefined || a.child.caught !== undefined),
          })
          if (owned) continue
          const ll = worldToLatLon(a.x, a.z)
          const terSample = sampleTerrain(ll.lat, ll.lon, seed)
          const ter = terSample.type
          // Ground re-anchor (the first catch of the 203(A) tripwire): drifting
          // movers (separation pushes, cohesion, dodges) kept their SPAWN
          // height while the ground under them changed — on a slope they stood
          // up to half a body in the earth. Set the standing height onto the
          // current ground (the sweep already sampled it).
          if (ter !== 'ocean' && ter !== 'water') {
            a.y = groundedBodyY(terSample.height)
            a.grounded = true // seen by the sweep at least once (203(A) gate)
          }
          const inFlight = a.fleeAt !== undefined && simTimeRef.current - a.fleeAt < FLIGHT_GRACE_SECONDS
          const exit = waterExit(ter, false, inFlight)
          // The nearest bank clear of what it fled, else the least threatened
          // (safeBankTarget): the plain
          // nearest one was often the traveller's own, and the animal swam
          // back into the shy ring and bolted into the water again.
          const bank = exit === 'swim-to-bank' ? swimOutBank(a, sp) : null
          if (bank) {
            // Shy, not barred: turn for that bank and swim out — the
            // crossing mover carries it (chest-deep, deadline-bounded, I4).
            a.crossing = { tx: bank.tx, tz: bank.tz, time: 0 }
            a.dodgeHeading = undefined
          } else if (exit !== 'none') {
            // The ocean — or no bank within swim reach, which the I4 deadline
            // would ground anyway — sets the animal back onto land at once.
            const back = findLandNear(a.x, a.z, seed)
            a.x = back.x
            a.z = back.z
            const l2 = worldToLatLon(a.x, a.z)
            a.y = groundedBodyY(sampleTerrain(l2.lat, l2.lon, seed).height)
            // Clear the dodge heading: after the land teleport the escape
            // direction must re-engage exactly (re-seeding it from the old
            // facing sent the prey RUNNING at the threat until the turn cap
            // caught up). The RENDERED facing stays smooth regardless — it
            // is turn-capped separately (FACE_TURN).
            a.dodgeHeading = undefined
          }
        }
      }
    }

    // The crocodile ambush (design.md §19.16, point 130): hidden in its
    // water, it lunges only at a bank visitor inside the strike radius,
    // grips its victim through the EXISTING §19.8 struggle window (a parent
    // has those seconds to save it) and the kill sinks — the river takes the
    // body. Per-crocodile state; the single scripted lion hunt is untouched.
    // A gripping croc that holds a caught victim registers itself here so the
    // render can draw the victim AT the croc's mouth (point 268), not on its
    // back — a pure render lookup that never touches the drama resolution.
    const crocByVictim = new Map<Animal, Animal>()
    {
      const bc = balance.crocodile
      // The one water probe the drag leg and its invariant share (point 383):
      // a crocodile's home is a water cell and nothing else (crocodileAllowedAt).
      const isWaterAt = (x: number, z: number): boolean => {
        const ll = worldToLatLon(x, z)
        return crocodileAllowedAt(sampleTerrain(ll.lat, ll.lon, seed).type, ll.lat, ll.lon)
      }
      // Re-seat a crocodile that just moved onto the DRAWN water sheet at its
      // new spot (the same derivation the resting re-anchor uses — never the
      // canoe-float surface, whose local-bed floor stands proud of the ribbon).
      const seatOnWater = (c: Animal) => {
        const wll = worldToLatLon(c.x, c.z)
        const wt = sampleTerrain(wll.lat, wll.lon, seed)
        c.y = renderedSheetY(wll.lat, wll.lon, seed) ?? waterSurfaceY(wll.lat, wll.lon, seed, wt.height) ?? wt.height + 0.3
      }
      // One step of the haul/hold, and the catch carried with it (point 383):
      // the crocodile owns the pair's placement from the seizure until the
      // carcass is gone, so the two can never end up on opposite sides of the
      // shoreline — the reported picture. The catch rides the JAWS throughout
      // (point 268) and at the crocodile's own waterline, so a dead one dissolves
      // in the river beside it rather than on the sand where it fell.
      const haulCatch = (c: Animal, v: Animal) => {
        const hold = crocodileHaulStep(
          c.x, c.z, c.rot, c.scale, c.lunge!.homeX, c.lunge!.homeZ,
          bc.mouthOffsetLocal, bc.dragSpeed, dt, isWaterAt,
        )
        c.x = hold.x
        c.z = hold.z
        c.rot = hold.rot
        v.x = hold.victimX
        v.z = hold.victimZ
        v.y = c.y
        // The parent taken alongside (point 319) is dragged to lie beside the
        // catch at the jaws — a visible haul at the drag pace, never a snap.
        const al = c.lunge!.alongside
        if (al && al.gone !== true) {
          const ax = hold.victimX + Math.cos(c.rot) * 0.6 * c.scale - al.x
          const az = hold.victimZ - Math.sin(c.rot) * 0.6 * c.scale - al.z
          const ad = Math.hypot(ax, az)
          const st = Math.min(ad, bc.dragSpeed * dt)
          if (ad > 1e-6) {
            al.x += (ax / ad) * st
            al.z += (az / ad) * st
          }
          if (isWaterAt(al.x, al.z)) al.y = c.y
        }
        return hold
      }
      for (const c of herds.crocodile) {
        if (c.dead) continue
        // Keep every RESTING crocodile ON water (design.md §19.16, point 242): a
        // mask edit (the point-218 river widening) can leave a once-water spawn
        // cell reading as bank/sand, beaching the ambusher flat and fully exposed.
        // A hidden croc off water re-anchors to the nearest river/lake cell and
        // re-seats on that water surface (so the submerge pose sinks it correctly);
        // a lunging/gripping croc is left to its working attack, never relocated.
        if (!c.lunge) {
          const cll = worldToLatLon(c.x, c.z)
          if (crocodileNeedsReanchor(sampleTerrain(cll.lat, cll.lon, seed).type, cll.lat, cll.lon)) {
            const w = findWaterNear(c.x, c.z, seed)
            if (w) {
              c.x = w.x
              c.z = w.z
              // The drawn sheet, never the canoe-float height (point 274 — see
              // the spawn anchor): the float's local-bed floor can stand proud
              // of the visible ribbon and expose the hidden body.
              seatOnWater(c)
            }
          }
        }
        if (!c.lunge) {
          // A crocodile still resting off a DRIVE-OFF takes no target at all, so
          // the victim it just released is not seized back the next frame.
          if (!crocodileAmbushResting(clock.elapsedTime, c.ambushRestUntil)) {
          // Hidden: wait for a prey standing at the waterline inside the reach.
          // Two ways in (point 275 broadens the point-130 trigger, which fired
          // only on a formal drink pose and so read as inert whenever no drinker
          // was in its narrow window):
          //  (1) a bank DRINKER genuinely standing in its drink cycle — the
          //      original, still the surest catch;
          //  (2) ANY prey that has come to the WATERLINE — its own cell not
          //      river/lake water (so it is at the bank, not crossing) — within
          //      the calibratable ambush band of the croc.
          // A JUVENILE, drinking or not, stays the strongly-preferred target (point 245),
          // so the §19.8 sacrifice/rescue drama fires more often — score every
          // eligible prey by crocodileTargetWeight (young ≫ adult) and take the
          // best (nearer breaks a same-weight tie), rather than the first found.
          let bestVictim: Animal | null = null
          let bestScore = -Infinity
          let bestMidChannel = false
          for (const sp of CALF_HUNT_SPECIES) {
            for (const a of herds[sp]) {
              // Skip any animal already owned by another drama or otherwise
              // ineligible (point 197, the 194 seam pattern): the lion's chase
              // victim (§19.16 — the two systems never claim one animal), a
              // fleeing/dodging/crossing/vigil/fire-trapped animal. The croc waits
              // for prey genuinely at the bank; it never chases across open land.
              // A crossing CALF stays in reach (point 362): the mid-channel case.
              const swimmingCalf = a.crossing !== undefined && a.young === true
              if (
                a.dead || a.dodgeHeading !== undefined || a.vigil !== undefined ||
                (a.crossing !== undefined && !swimmingCalf) || a.fireTrapped !== undefined ||
                claimedByAnotherDrama({ ...a, isLionVictim: a === LION_STATE.victim, crossing: undefined })
              )
                continue
              let eligible = false
              let d = Infinity
              let midChannel = false
              if (swimmingCalf) {
                // (3) The calf SWIMMING a crossing (design.md §19.8, point 362):
                // the crocodile's deadliest case — on the water, inside the reach.
                const dSelf = Math.hypot(a.x - c.x, a.z - c.z)
                const cll = worldToLatLon(a.x, a.z)
                const wet = sampleTerrain(cll.lat, cll.lon, seed).type === 'water'
                if (crocodileChannelPrey(dSelf, true, true, wet, bc.strikeRadius)) {
                  eligible = true
                  midChannel = true
                  d = dSelf
                }
              } else if (a.drink) {
                // (1) The formal drinker: eligible only while its drink cycle has
                // it rendered standing at the water (the stale-target guard).
                const cycle = ((clock.elapsedTime + a.phase * 40) % 75) / 75
                const atBank = cycle > 0.1 && cycle < 0.4 // rendered standing at the water
                d = Math.hypot(a.drink.tx - c.x, a.drink.tz - c.z)
                eligible = crocodileLungeReady(d, atBank, bc.strikeRadius)
              }
              // A crossing calf is prey only in the water (point 362): on its
              // walk to the waterline it is no bank-stander, as no crossing was.
              if (!eligible && !swimmingCalf) {
                // (2) The broadened waterline catch (point 275): a prey standing
                // on LAND within the ambush band of the croc is at the bank and
                // catchable even without a drink pose. Sample its own cell so an
                // animal mid-channel (on water) is excluded — only a bank-stander.
                const dSelf = Math.hypot(a.x - c.x, a.z - c.z)
                if (dSelf <= Math.min(bc.strikeRadius, bc.ambushBankBand)) {
                  const all = worldToLatLon(a.x, a.z)
                  const onLand = sampleTerrain(all.lat, all.lon, seed).type !== 'water'
                  if (crocodileWaterlinePrey(dSelf, onLand, bc.strikeRadius, bc.ambushBankBand)) {
                    eligible = true
                    d = dSelf
                  }
                }
              }
              if (!eligible) continue
              // Weight dominates (gap ≥ 1); the tiny distance term only breaks
              // ties between two same-age prey, so a juvenile always wins.
              const score =
                crocodileTargetWeight(
                  a.young === true, balance.family.juvenileDrinkCrocBias, midChannel, balance.family.midChannelCalfCrocWeight,
                ) - d * 1e-3
              if (score > bestScore) {
                bestScore = score
                bestVictim = a
                bestMidChannel = midChannel
              }
            }
          }
          if (bestVictim) c.lunge = { victim: bestVictim, timer: 0, homeX: c.x, homeZ: c.z, gripped: false, midChannel: bestMidChannel }
          }
        } else if (
          c.lunge.retreat ||
          c.lunge.victim === null ||
          c.lunge.victim.gone === true ||
          // Gripping (or still hauling the catch in, point 383): slink home only
          // once the catch is fully RESOLVED — the croc stays coupled to its
          // victim through the struggle AND the sink that follows the kill (point
          // 250: no swimming away while the prey still dissolves on its own).
          // Mid-burst (nothing seized yet): a victim that died or vanished before
          // contact ends the run.
          (c.lunge.gripped || c.lunge.dragging
            ? !crocodileHoldsCatch(true, c.lunge.victim.caught, c.lunge.victim.dead === true, c.lunge.victim.dissolve) &&
              !(c.lunge.alongside !== undefined && c.lunge.alongside.gone !== true &&
                crocodileHoldsCatch(true, undefined, c.lunge.alongside.dead === true, c.lunge.alongside.dissolve))
            : c.lunge.victim.dead)
        ) {
          // Meal taken, victim freed or moment passed: slink back and submerge.
          const dx = c.lunge.homeX - c.x
          const dz = c.lunge.homeZ - c.z
          const d = Math.hypot(dx, dz)
          if (d < 0.3) c.lunge = undefined
          else {
            c.x += (dx / d) * Math.min(d, bc.lungeSpeed * 0.3 * dt)
            c.z += (dz / d) * Math.min(d, bc.lungeSpeed * 0.3 * dt)
            c.rot = Math.atan2(dx, dz)
          }
        } else if (!c.lunge.gripped && !c.lunge.dragging) {
          // The burst: fast, short and visible — never a teleport.
          c.lunge.timer += dt
          const v = c.lunge.victim
          const tx = v.drink ? v.drink.tx : v.x
          const tz = v.drink ? v.drink.tz : v.z
          const dx = tx - c.x
          const dz = tz - c.z
          const d = Math.hypot(dx, dz)
          if (c.lunge.timer > 4) {
            c.lunge.retreat = true // the moment passed — back under
          } else if (d < 0.9) {
            // Seized AT the waterline: the victim struggles through the shared
            // window while a parent may still charge in and save it — but the
            // ambusher does not eat it on the beach. The seizure hands straight
            // over to the DRAG-INTO-WATER leg (point 383): §19.16's kill goes
            // back into the river, and only there does the feeding grip begin.
            v.x = tx
            v.z = tz
            v.drink = undefined
            // Seized mid-swim (point 362): the crossing ends in the jaws.
            if (v.crossing !== undefined) v.crossingSpent = v.crossing.time
            v.crossing = undefined
            v.caught = CAUGHT_DURATION
            v.caughtBy = 'crocodile'
            c.lunge.dragging = true
            c.lunge.seizeX = tx
            c.lunge.seizeZ = tz
            c.lunge.timer = 0 // the haul's own clock (its I4 deadline)
          } else {
            c.x += (dx / d) * bc.lungeSpeed * dt
            c.z += (dz / d) * bc.lungeSpeed * dt
            c.rot = Math.atan2(dx, dz)
          }
        } else if (c.lunge.dragging) {
          // THE DRAG INTO THE WATER (design.md §19.16, point 383): the ambusher
          // hauls its catch off the bank and back into its channel before it
          // feeds. The catch rides the jaws the whole way; the parent's rescue
          // window runs on unchanged (its charge simply follows the calf to the
          // water). Bounded by dragSeconds (I4): a haul that cannot reach water
          // settles rather than pinning the drama.
          c.lunge.timer += dt
          const v = c.lunge.victim
          devAssert(c.lunge.timer <= bc.dragSeconds + 2, 'croc-drag-bounded', () => `drag ${c.lunge?.timer.toFixed(1)}s`)
          const hauled = haulCatch(c, v)
          crocByVictim.set(v, c)
          if (!hauled.dragging || c.lunge.timer > bc.dragSeconds) {
            // In the water — or the haul timed out, possibly still stranded: seat
            // the body on the sheet, hand the catch its waterline, and start the
            // feeding grip (and its own point-186 deadline) here.
            seatOnWater(c)
            v.y = c.y
            c.lunge.dragging = false
            c.lunge.gripped = true
            c.lunge.timer = 0
          }
        } else {
          // Feeding, normally in the water (design.md §19.16, points 250/383; a
          // timed-out haul can start it stranded) — two coupled
          // phases, the croc holding its victim throughout, so the prey's removal
          // is the croc's own feed:
          //  (1) STRUGGLE (caught still counting): hold the thrashing victim at
          //      the jaws. The point-186 hard deadline releases a VANISHED
          //      victim whose countdown froze (streamed out in a chunk despawn,
          //      taken by another system) so the drama can never pin the croc —
          //      the §19.8 "every started drama resolves" rule (invariant I4).
          //  (2) SINK (the kill resolved, caught cleared, the body dissolving in
          //      the water): the croc keeps it under through the dissolve
          //      (design.md §19.16 — the river keeps the body, no bank carcass);
          //      the retreat branch above releases the croc only once the body is
          //      gone. The dissolve is self-bounded (CARCASS_DISSOLVE_SECONDS), so
          //      the grip deadline is not applied here (it would cut the croc loose
          //      mid-sink and re-decouple the carcass — the point-250 bug).
          // The PAIR's placement is the croc's, in BOTH phases (point 383): the
          // catch is carried at its jaws on the water beside it, never the
          // crocodile pulled to the victim. Re-run every frame, so a water mask that
          // moves under them (the calibratable river width is debug-editable)
          // simply resumes the haul instead of stranding the meal on land.
          const v = c.lunge.victim
          // (Kept inside the feeding phase rather than flipping back to the drag
          // phase: the grip's own deadline must keep running, so a flapping mask
          // can never restart it and pin the croc.)
          const hold = haulCatch(c, v)
          if (v.caught !== undefined) {
            c.lunge.timer += dt
            // Point 207(i): the grip deadline is a hard invariant — a timer past
            // it (while still struggling) means the release below failed.
            devAssert(c.lunge.timer <= bc.gripSeconds + 2, 'croc-grip-bounded', () => `grip ${c.lunge?.timer.toFixed(1)}s`)
            if (crocodileGripExpired(c.lunge.timer, bc.gripSeconds)) {
              // The deadline is a RELEASE (point 319): the victim is freed
              // ALIVE, never left counting down into a kill — and a sink —
              // after the crocodile has let go and swum home.
              c.lunge.retreat = true
              releaseCrocVictim(v)
              c.ambushRestUntil = clock.elapsedTime + bc.driveOffRestSeconds
            }
            // The victim renders AT the jaws (point 268): register this croc as
            // its holder so the render draws it where the sim just placed it.
            else crocByVictim.set(v, c)
          }
          // Point 383 as an in-game invariant: a settled feed has BOTH bodies on
          // water, the carcass within a body length of the croc. A violation is
          // exactly the reported picture and fails any suite through the assert
          // channel. Skipped while the haul still runs — that is the fix working —
          // and where the world itself cannot satisfy the rule (a puddle narrower
          // than the crocodile), which is the placement's limit, not a defect.
          if (!hold.dragging && !hold.stranded)
            devAssert(
              crocodileFeedPairValid(c.x, c.z, v.x, v.z, c.scale, isWaterAt),
              'croc-feeds-in-water',
              () => `croc ${c.x.toFixed(1)},${c.z.toFixed(1)} catch ${v.x.toFixed(1)},${v.z.toFixed(1)}`,
            )
        }
      }
    }

    // The burning of the steppe (design.md §19.8/§19.13, point 145a).
    {
      const f = FIRE_STATE
      if (f.mode === 'idle') {
        f.timer -= dt
        if (f.timer <= 0) {
          f.timer = FIRE_COOLDOWN_SECONDS
          // Ignite 45 units from the traveller at a position-hashed bearing
          // (any direction) where the pure gate allows: cured
          // savanna grass in a fire zone, dry season only.
          const ang = hash(Math.round(pos.x), Math.round(pos.z), 5, seed) * Math.PI * 2
          const ix = pos.x + Math.sin(ang) * 45
          const iz = pos.z + Math.cos(ang) * 45
          const ill = worldToLatLon(ix, iz)
          const ter = sampleTerrain(ill.lat, ill.lon, seed)
          const zone = climateZoneAt(ill.lat, ill.lon, ter.elevation)
          if (ter.type === 'savanna' && grassFireEligible(zone, CURRENT_WEATHER.wetness)) {
            f.mode = 'burning'
            f.x = ix
            f.z = iz
            f.heading = hash(Math.round(ix), Math.round(iz), 6, seed) * Math.PI * 2
            f.front = 2
            f.victim = null
            f.keeper = null
          }
        }
      } else if (f.mode === 'burning') {
        const gf = balance.grassFire
        f.front += gf.frontSpeed * dt
        if (!f.victim) {
          // A calf standing just ahead of the line is caught by it.
          outer: for (const sp of CALF_HUNT_SPECIES) {
            for (const a of herds[sp]) {
              // The fire never claims a calf another drama already owns (point
              // 197, the 194 seam): the lion's chase victim, a crossing calf.
              if (a.dead || !a.young || claimedByAnotherDrama({ ...a, isLionVictim: a === LION_STATE.victim }))
                continue
              // Caught where the CURVED line stands across its own width.
              const { along, across } = fireLocal(f, a.x, a.z)
              const lineAt = frontAlong(across, f.front, gf)
              if (Math.abs(across) < fireHalfWidth(f.front, gf) && along > lineAt - 1 && along < lineAt + 2.5) {
                a.fireTrapped = FIRE_TRAP_SECONDS
                f.victim = a
                const par = a.parent
                if (par && !par.dead) f.keeper = par
                break outer
              }
            }
          }
        }
        if (f.victim && !f.victim.dead && f.victim.fireTrapped !== undefined) {
          f.victim.fireTrapped -= dt
          if (f.victim.fireTrapped <= 0) {
            f.victim.fireTrapped = undefined
            takeAnimal(f.victim, 'fire', 'here', { stain: true }) // the burn mark where it fell
          }
        }
        // The parent goes in after it — surrender, alive or already lost.
        if (f.keeper && !f.keeper.dead && f.victim) {
          const dx = f.victim.x - f.keeper.x
          const dz = f.victim.z - f.keeper.z
          const d = Math.hypot(dx, dz) || 1
          f.keeper.x += (dx / d) * FIRE_PLUNGE_SPEED * dt
          f.keeper.z += (dz / d) * FIRE_PLUNGE_SPEED * dt
          if (d < 1.2) {
            takeAnimal(f.keeper, 'fire', 'here', { stain: true })
            f.keeper = null
          }
        }
        if (f.front >= gf.maxFront) {
          // The line burns out: the drama ALWAYS resolves (point 118) — a
          // still-struggling calf is released singed, an unarrived keeper's
          // grief passes and it rejoins its herd.
          if (f.victim && !f.victim.dead && f.victim.fireTrapped !== undefined) f.victim.fireTrapped = undefined
          f.victim = null
          f.keeper = null
          f.mode = 'smoulder'
          f.timer = gf.smoulderSeconds
        }
      } else {
        f.timer -= dt
        if (f.timer <= 0) {
          f.mode = 'idle'
          f.timer = FIRE_COOLDOWN_SECONDS
        }
      }
      // Draw the line (design.md §19.8/§19.13): the burn scar and the glowing
      // ember edge are terms of the ground shader (burnScarNode.ts); flame
      // tongues stand along the curved line and smoke rises behind it. The
      // debug switch `balance.grassFire.drawn` draws none of it — the frame-131
      // negative control — while the drama itself runs on unchanged.
      const gf = balance.grassFire
      const drawn = gf.drawn && f.mode !== 'idle'
      const burning = drawn && f.mode === 'burning'
      const sinceOut = f.mode === 'smoulder' ? gf.smoulderSeconds - f.timer : 0
      // The scar holds while the fire burns and through the first 60 % of
      // the smoulder, then fades out over the rest.
      FIRE_SCAR_LOOK.scarStrength = !drawn ? 0 : burning ? 1 : Math.min(1, f.timer / Math.max(1e-3, gf.smoulderSeconds * 0.4))
      FIRE_SCAR_LOOK.emberStrength = !drawn ? 0 : burning ? 1 : Math.max(0, 1 - sinceOut / FIRE_EMBER_AFTERGLOW)
      FIRE_SCAR_LOOK.edgeSoft = gf.scarEdgeSoft
      FIRE_SCAR_LOOK.jag = gf.scarJag
      FIRE_SCAR_LOOK.darkness = gf.scarDarkness
      FIRE_SCAR_LOOK.emberDepth = gf.emberDepth
      setBurnScar(f, gf, FIRE_SCAR_LOOK)
      const flames = fireFlames.current
      if (flames) {
        flames.visible = burning
        if (burning) {
          const n = Math.min(FIRE_FLAME_MAX, grassFireFlames)
          // Flames shrink as the line nears its burn-out, so it dies down
          // rather than vanishing at full height.
          const life = Math.min(1, (gf.maxFront - f.front) / 6 + 0.25)
          FIRE_FLAME_FADE_U.value = Math.min(1, life + 0.2)
          for (let i = 0; i < n; i++) {
            // A fixed slot on the line per tongue, set slightly behind it so
            // the white-gold ember edge stays the leading pixels.
            const pt = frontPoint(f, flameSlot(i, n), gf)
            const back = 0.25 + fireHash(i, 1.3) * 0.6
            const x = pt.x - Math.sin(f.heading) * back
            const z = pt.z - Math.cos(f.heading) * back
            const ll2 = worldToLatLon(x, z)
            const g = Math.max(0.02, sampleTerrain(ll2.lat, ll2.lon, seed).height)
            const h = gf.flameHeight * (0.7 + fireHash(i, 5.9) * 0.6) * life
            vpos.set(x, g - 0.05, z)
            vscl.set(h * 0.75, h, 1)
            mtx.compose(vpos, camera.quaternion, vscl)
            flames.setMatrixAt(i, mtx)
          }
          flames.count = n
          flames.instanceMatrix.needsUpdate = true
        }
      }
      const smoke = fireSmoke.current
      if (smoke) {
        // Smoke rises behind the line while it burns, and thins out over the
        // ember afterglow once it is out.
        const thin = burning ? 1 : Math.max(0, 1 - sinceOut / FIRE_EMBER_AFTERGLOW)
        smoke.visible = drawn && thin > 0
        if (smoke.visible) {
          const n = Math.min(FIRE_SMOKE_MAX, grassFireSmoke)
          const t = simTimeRef.current
          for (let i = 0; i < n; i++) {
            const { age, cycle } = smokePhase(i, t, gf.smokeLife)
            // Each cycle a puff starts from a new hashed spot on the line,
            // drifts back over the scar and rises, swelling as it goes.
            const pt = frontPoint(f, fireHash(i, cycle) * 2 - 1, gf)
            const drift = 0.8 + age * gf.smokeLife * 0.9
            const x = pt.x - Math.sin(f.heading) * drift
            const z = pt.z - Math.cos(f.heading) * drift
            const ll2 = worldToLatLon(x, z)
            const g = Math.max(0.02, sampleTerrain(ll2.lat, ll2.lon, seed).height)
            const size = 1.6 + age * 3.2
            vpos.set(x, g + gf.flameHeight * 0.7 + age * gf.smokeLife * gf.smokeRise, z)
            vscl.set(size, size, 1)
            mtx.compose(vpos, camera.quaternion, vscl)
            smoke.setMatrixAt(i, mtx)
            fireSmokeFade.setX(i, smokeFade(age) * thin)
          }
          smoke.count = n
          smoke.instanceMatrix.needsUpdate = true
          fireSmokeFade.needsUpdate = true
        }
      }
    }

    // The broken-wing lure (design.md §19.8, point 145b): a threat close to
    // a plover's nest starts the act — the bird drags itself conspicuously
    // away in front of the threat, wing trailed as if broken; past the safe
    // distance (or when the act has run its time) it recovers and flies
    // home. The one sacrifice that is a lie — and near a predator the lie
    // sometimes fails at the recovery moment.
    // The ground predators on the field this frame (design.md §19.19): the
    // running hunt's predator and every live adult of the seeded predator
    // families. LION_STATE is the one running hunt of any kind (lion, cheetah,
    // leopard or hyena); the lion family is the only standing predator herd.
    // A flight-capable bird takes off before them; a crouching chick
    // or a bird still on the ground is all they can reach.
    const groundPredatorPos: Array<[number, number]> = []
    if (LION_STATE.mode === 'chase' || LION_STATE.mode === 'feed' || LION_STATE.mode === 'leave')
      groundPredatorPos.push([LION_STATE.lx, LION_STATE.lz])
    for (const l of herds.lion) if (!l.dead && !l.young) groundPredatorPos.push([l.x, l.z])
    {
      const lionActive2 = LION_STATE.mode === 'chase' || LION_STATE.mode === 'feed'
      const bf = balance.birdFlight
      for (const a of herds.plover) {
        if (a.dead) continue
        if (a.young) {
          // The chick cannot fly (research B1): it crouches and freezes before
          // a near threat — and a ground predator that walks onto it takes it.
          let dPred = Infinity
          let gx = 0
          let gz = 0
          for (const [px2, pz2] of groundPredatorPos) {
            const d = Math.hypot(px2 - a.x, pz2 - a.z)
            if (d < dPred) {
              dPred = d
              gx = px2
              gz = pz2
            }
          }
          const dThreat = Math.min(dPred, Math.hypot(pos.x - a.x, pos.z - a.z))
          a.crouch = chickShouldCrouch(dThreat, bf.crouchTrigger) ? true : undefined
          if (a.crouch && groundPredatorCanReach(a.air, dPred, bf.groundCatchReach)) {
            takeAnimal(a, 'predator', { x: gx, z: gz }, { stain: true })
            a.crouch = undefined
          }
          continue
        }
        if (!a.nest) continue
        const dPlayerNest = Math.hypot(pos.x - a.nest.x, pos.z - a.nest.z)
        const dLionNest = lionActive2 ? Math.hypot(LION_STATE.lx - a.nest.x, LION_STATE.lz - a.nest.z) : Infinity
        const threatIsLion = dLionNest < dPlayerNest
        const tx2 = threatIsLion ? LION_STATE.lx : pos.x
        const tz2 = threatIsLion ? LION_STATE.lz : pos.z
        const dThreatNest = Math.min(dPlayerNest, dLionNest)
        if (!a.lure) {
          // The act does not loop at a standing threat: after a lure the
          // bird sits alert at its nest through a cooldown.
          if (a.lureCooldown !== undefined) {
            a.lureCooldown -= dt
            if (a.lureCooldown <= 0) a.lureCooldown = undefined
          } else if (ploverShouldLure(dThreatNest)) {
            const side = a.phase < 0.5 ? 1 : -1
            a.lure = { timer: 0, heading: ploverLureHeading(a.nest.x, a.nest.z, tx2, tz2, side), returning: false }
          }
          continue
        }
        a.lure.timer += dt
        if (!a.lure.returning) {
          // The conspicuous drag: slow, weaving, wing trailed (render pose).
          a.x += Math.sin(a.lure.heading + Math.sin(clock.elapsedTime * 6 + a.phase * 9) * 0.5) * 1.3 * dt
          a.z += Math.cos(a.lure.heading + Math.sin(clock.elapsedTime * 6 + a.phase * 9) * 0.5) * 1.3 * dt
          a.rot = a.lure.heading
          if (ploverLureResolve(a.lure.timer, dThreatNest) === 'return') {
            // The recovery moment: near a predator the lie sometimes fails.
            const dPred = lionActive2 ? Math.hypot(LION_STATE.lx - a.x, LION_STATE.lz - a.z) : Infinity
            const roll = Math.abs(Math.sin(a.phase * 127.1 + a.x * 311.7 + a.z * 74.7)) % 1
            if (ploverTaken(roll, dPred < 3)) {
              takeAnimal(a, 'predator', { x: LION_STATE.lx, z: LION_STATE.lz }, { stain: true })
              a.lure = undefined
              continue
            }
            a.lure.returning = true
            // The recovered adult flies home (research B1): airborne, out of
            // the ground hunters' reach — and a target for a raptor.
            a.air = { phase: 'air', t: 0, lift: 1 }
          }
        } else {
          // Fly home in a low arc; the act is over when it lands at the nest.
          const dx = a.nest.x - a.x
          const dz = a.nest.z - a.z
          const d = Math.hypot(dx, dz)
          if (d < 0.4) {
            a.lure = undefined
            a.air = undefined
            a.lureCooldown = 25
          } else {
            a.x += (dx / d) * 6 * dt
            a.z += (dz / d) * 6 * dt
            a.rot = Math.atan2(dx, dz)
          }
        }
      }
    }

    // Walking into a crocodile routes through the EXISTING §14.2 event
    // (rifle only from the canoe, machete wherever the rifle does not) exactly like the
    // wandering-predator contact — no new attack path (point 130 (e)).
    {
      for (const c of herds.crocodile) {
        if (c.dead) continue
        if (Math.hypot(c.x - pos.x, c.z - pos.z) < 1.6) {
          useGame.getState().predatorContact('crocodile')
          break
        }
      }
    }

    // Proximity animal calls for the ambience (design.md §19): report the
    // nearest live animal of each voice group so their sounds rise as the
    // player draws near, all under the single ambience volume.
    {
      const near = { elephant: 0, lion: 0, grazer: 0, flock: 0 }
      const consider = (dx: number, dz: number, key: keyof typeof near) => {
        near[key] = Math.max(near[key], proximityGain(Math.hypot(dx, dz)))
      }
      for (const a of herds.elephant) if (!a.dead) consider(a.x - pos.x, a.z - pos.z, 'elephant')
      for (const sp of ['zebra', 'wildebeest', 'antelope', 'warthog', 'giraffe'] as const)
        for (const a of herds[sp]) if (!a.dead) consider(a.x - pos.x, a.z - pos.z, 'grazer')
      for (const a of herds.flamingo) if (!a.dead) consider(a.x - pos.x, a.z - pos.z, 'flock')
      if (LION_STATE.mode === 'chase' || LION_STATE.mode === 'feed')
        consider(LION_STATE.lx - pos.x, LION_STATE.lz - pos.z, 'lion')
      setAmbienceAnimals(near)
    }

    ASSERT_TICK = (ASSERT_TICK + 1) % 13
    const t = clock.elapsedTime
    // Point 193: 'leave' counts as ACTIVE for the prey — the walking-off
    // predator is still a visible lion on the field, and prey grazing calmly
    // beside it read as a broken standoff (the user report: predator and prey
    // standing idle next to each other). Herds part around the leave path and
    // calves hold their play until it is truly gone.
    const lionActive =
      LION_STATE.mode === 'chase' || LION_STATE.mode === 'feed' || LION_STATE.mode === 'leave'

    // Elephants roam as herds (design.md §19): each herd shares a heading that
    // curves in slow arcs; its members keep together (cohesion) and only ever
    // move forward. They do not hunt — a smaller animal is trampled only if it
    // is in the herd's path and dodges too late. First aggregate each live
    // herd's centre and advance its shared heading.
    const herdCentre = new Map<number, { cx: number; cz: number; heading: number; pace: number }>()
    {
      // A dying elephant has left its herd's drive (design.md §19.18): it is
      // neither counted into the centre nor pacing the herd.
      const sum = new Map<number, { sx: number; sz: number; n: number; members: Animal[] }>()
      for (const a of herds.elephant) {
        if (a.dead || a.herd === undefined || a.dying !== undefined) continue
        const agg = sum.get(a.herd) ?? { sx: 0, sz: 0, n: 0, members: [] }
        agg.sx += a.x
        agg.sz += a.z
        agg.n++
        agg.members.push(a)
        sum.set(a.herd, agg)
      }
      for (const [hid, agg] of sum) {
        const ccx = agg.sx / agg.n
        const ccz = agg.sz / agg.n
        // The herd walks at its slowest living member's pace — an old elephant
        // keeps its place rather than falling behind (research §3.1).
        const pace = herdPaceFactor(agg.members, balance.elderly.speedFactor)
        let st = herdState.current.get(hid)
        if (!st) {
          st = { heading: hash(hid, 0, 7, seed) * Math.PI * 2, phase: hash(hid, 0, 8, seed) * Math.PI * 2 }
          herdState.current.set(hid, st)
        }
        // The mourning vigil (design.md §19.8, point 126): the nearest mourn
        // target is the graveyard's bones or a dead herd-mate — generic over
        // the target; no path kills an elephant today, but the drowning/mire
        // dramas may later. A herd whose centre comes inside the draw radius
        // is drawn in once per visit (the `mourned` latch clears only after
        // it has left the radius), and the vigil's deadline grants the
        // walk-in on top of the hold window, so it ALWAYS resolves — never a
        // herd pinned at the bones (point-118 lesson). A vigil, not a
        // sacrifice: nothing dies of it.
        const bm = balance.mourn
        let tgX = GRAVEYARD_POS.x
        let tgZ = GRAVEYARD_POS.z
        let tgD = Math.hypot(tgX - ccx, tgZ - ccz)
        for (const m of herds.elephant) {
          if (!m.dead || m.herd !== hid) continue
          const d = Math.hypot(m.x - ccx, m.z - ccz)
          if (d < tgD) {
            tgD = d
            tgX = m.x
            tgZ = m.z
          }
        }
        // The vigil window runs on the SIM clock, like the `dt`-driven drama
        // timers (grief, keeper vigil, caught countdowns): the herd
        // WALKS at sim speed, so a wall-clock deadline expires mid-walk-in
        // whenever frames run long (the dt clamp lets sim time fall behind wall
        // time) and the herd would release before it ever held at the bones —
        // the measured point-126 miss under load, and the same degradation a
        // player on a weak machine would see.
        if (st.mourn && simTimeRef.current >= st.mourn.until) {
          st.mourn = undefined
          st.mourned = true // vigil over — move on; not again until the herd has left the radius
        }
        if (!st.mourn && shouldMourn(tgD, bm.radius, st.mourned === true)) {
          st.mourn = { x: tgX, z: tgZ, until: mournDeadline(simTimeRef.current, tgD, bm.seconds, ELEPHANT_SPEED * pace) }
        }
        if (st.mourned && tgD > bm.radius) st.mourned = undefined
        if (st.mourn) {
          // Steer the shared heading toward the bones through the same gentle
          // turn cap as the roam — an arc into the site, never a snap.
          const toX = st.mourn.x - ccx
          const toZ = st.mourn.z - ccz
          if (Math.hypot(toX, toZ) > 1) st.heading = turnToward(st.heading, Math.atan2(toX, toZ), ELEPHANT_TURN * dt)
        } else {
          st.heading += Math.sin(t * 0.08 + st.phase) * ELEPHANT_HERD_ARC * dt
          // Steer the herd away from ground it cannot cross (ahead of its
          // centre) — but only while it STANDS on its own biome: a herd whose
          // vigil ended amid the graveyard's foreign ground sees foreign land
          // in every direction, and this steer would spin the heading forever
          // (members walking tiny circles, the herd pinned — the measured
          // released:false). Standing on foreign ground the escape rule of
          // elephantStepAllowed lets the members walk, so the roam heading
          // simply carries the herd out.
          const cll = worldToLatLon(ccx, ccz)
          const ct = sampleTerrain(cll.lat, cll.lon, seed).type
          const fll = worldToLatLon(ccx + Math.sin(st.heading) * 9, ccz + Math.cos(st.heading) * 9)
          const ft = sampleTerrain(fll.lat, fll.lon, seed).type
          if ((ct === 'savanna' || ct === 'jungle') && ft !== 'savanna' && ft !== 'jungle')
            st.heading += ELEPHANT_TURN * 2 * dt
        }
        herdCentre.set(hid, { cx: ccx, cz: ccz, heading: st.heading, pace })
      }
    }
    // The traveller as a threat source for the player-shy flight (design.md
    // §19): fed into the SAME fleeHeading/held-heading machinery as the
    // elephant dodge — never a second oscillation-prone path.
    const playerThreat: Array<readonly [number, number]> = [[pos.x, pos.z]]
    // Staged §19.16 bank victim (point 247): a crocodile's current lunge
    // target, or a drinker whose bank spot lies inside any live crocodile's
    // strike radius (the same distance the lunge trigger measures) — drinkers
    // the narrowed player-shy exemption holds at their stand whatever their age
    // (adult drinkers keep theirs too, drinkExemptFromPlayerShy).
    const stagedBankVictim = (a: Animal): boolean => {
      if (a.drink === undefined) return false
      const strike = balance.crocodile.strikeRadius
      for (const c of herds.crocodile) {
        if (c.lunge !== undefined && c.lunge.victim === a) return true
        if (!c.dead && Math.hypot(a.drink.tx - c.x, a.drink.tz - c.z) <= strike) return true
      }
      return false
    }
    const elephantPos: Array<[number, number]> = []
    // Parallel to elephantPos: this frame's movement vector per elephant (0,0
    // when it held). Drives the trample DIRECTION condition (trampleKills,
    // point 259) — a standing elephant tramples nothing.
    const elephantVel: Array<[number, number]> = []
    // This frame's movement vector per elephant, keyed by the animal, so the
    // point-261 body collider can read the SAME velocity the trample uses and
    // EXEMPT an animal this elephant would trample this step (point 263).
    const elephantVelMap = new Map<Animal, [number, number]>()
    {
      const list = herds.elephant
      // The SAME bound as the draw loop below (herdCapacity, point 453's
      // remnant headroom included): every living elephant that is drawn must
      // have stepped and pushed its position, or the draw reads past the end of
      // elephantPos. With MAX_INSTANCES here, a living elephant at index 60/61
      // (behind dead remnants) was drawn but never stepped — the per-frame
      // "undefined is not iterable" throw that aborted the frame loop once the
      // continent zoom streamed in a big herd population.
      const n = Math.min(list.length, herdCapacity('elephant'))
      for (let i = 0; i < n; i++) {
        const a = list[i]
        if (a.dead) continue
        const ex0 = a.x
        const ez0 = a.z
        if (a.heading === undefined) a.heading = a.rot
        // A dying elephant (design.md §19.18) leaves the herd's drive and drifts
        // alone, slowing, to its water or the graveyard (research §4.2) — the
        // decline itself is stepped in the natural-death pass above. Down, it
        // lies still. Over any land, like a mourner; never into the water.
        if (a.dying !== undefined) {
          const dy = a.dying
          const tg = dy.target
          if (dy.stage === 'failing' && tg && dy.arrived !== true) {
            const toX = tg.x - a.x
            const toZ = tg.z - a.z
            if (Math.hypot(toX, toZ) <= DYING_ARRIVE_DIST) {
              dy.arrived = true
            } else {
              a.heading = turnToward(a.heading, Math.atan2(toX, toZ), ELEPHANT_TURN * dt)
              const be = balance.elderly
              const spd =
                ELEPHANT_SPEED *
                elderSpeedFactor(true, be.speedFactor) *
                dyingSlowdown(dy.elapsed, dyingFailSeconds({ seconds: be.dyingSeconds, downFraction: be.downFraction, graceFactor: be.dyingGraceFactor }), be.dyingSpeedFloor)
              const nx = a.x + Math.sin(a.heading) * spd * dt
              const nz = a.z + Math.cos(a.heading) * spd * dt
              const nll = worldToLatLon(nx, nz)
              const nter = sampleTerrain(nll.lat, nll.lon, seed)
              if (elephantStepAllowed(nter.type, true)) {
                a.x = nx
                a.z = nz
                a.y = Math.max(0.02, nter.height)
              } else if (tg.kind === 'water' && (nter.type === 'water' || nter.type === 'ocean')) {
                dy.arrived = true // at the water's edge: this is where it dies
              }
            }
          }
          elephantPos.push([a.x, a.z])
          elephantVel.push([a.x - ex0, a.z - ez0])
          elephantVelMap.set(a, [a.x - ex0, a.z - ez0])
          continue
        }
        const info = a.herd !== undefined ? herdCentre.get(a.herd) : undefined
        // The herd's pace (its slowest living member); a lone elephant its own.
        const herdSpeed = ELEPHANT_SPEED * (info?.pace ?? elderSpeedFactor(a.elderly, balance.elderly.speedFactor))
        const mournInfo = a.herd !== undefined ? herdState.current.get(a.herd)?.mourn : undefined
        // Follow the herd heading; steer back toward the centre if drifting off.
        let desired = a.heading
        let mournHold = false
        if (mournInfo) {
          // The mourning vigil (point 126): each elephant walks to the bones
          // on its own arc — the same gentle turn cap as the roam, applied
          // below, so the approach never snaps — and halts a staggered step
          // short of them (the herd rings the site instead of piling onto one
          // point), still turning softly to face the bones while it holds.
          const toTx = mournInfo.x - a.x
          const toTz = mournInfo.z - a.z
          const dT = Math.hypot(toTx, toTz)
          if (dT > 1e-3) desired = Math.atan2(toTx, toTz)
          mournHold = dT <= MOURN_STAND_DIST + a.phase * 0.25
        } else if (info) {
          const toCx = info.cx - a.x
          const toCz = info.cz - a.z
          desired = Math.hypot(toCx, toCz) > ELEPHANT_COHESION ? Math.atan2(toCx, toCz) : info.heading
        } else {
          desired = a.heading + Math.sin(t * 0.1 + a.phase * 5) * 0.4
        }
        // If the ground just ahead cannot be crossed, deflect along it
        // (deflectedStep), falling back to a redirect toward the herd (or a
        // turn) when boxed in — but still turn only gently.
        // The ground the elephant itself stands on: standing on foreign land
        // (e.g. the graveyard's dry ground after a vigil) unlocks any land
        // step, so the herd can always walk free (point 126).
        const standLL = worldToLatLon(a.x, a.z)
        const standT = sampleTerrain(standLL.lat, standLL.lon, seed).type
        const aheadLL = worldToLatLon(a.x + Math.sin(a.heading) * 6, a.z + Math.cos(a.heading) * 6)
        const aheadT = sampleTerrain(aheadLL.lat, aheadLL.lon, seed).type
        if (!elephantStepAllowed(aheadT, mournInfo !== undefined, standT)) {
          // The ground ahead is uncrossable (a shore/water edge). DEFLECT ALONG it
          // to the nearest crossable heading (point 180) instead of only turning
          // toward the herd centre: at a lake shore the centre sits AT the crowded
          // water's edge, so that turn gave no tangential escape and the members
          // wedged — separation shoves some onto a water cell, the backstop snaps
          // them straight back to the same bank, cohesion re-crowds them. deflected-
          // Step sweeps +/-90 deg for a heading whose step AND lookahead are dry.
          const blockedStep = (bx: number, bz: number): boolean => {
            const bll = worldToLatLon(bx, bz)
            return !elephantStepAllowed(sampleTerrain(bll.lat, bll.lon, seed).type, mournInfo !== undefined, standT)
          }
          const def = deflectedStep(a.x, a.z, a.heading, herdSpeed * dt, blockedStep, 6)
          if (def.moved) {
            desired = def.heading
          } else {
            // Fully boxed in — keep the herd redirect / turn until a way opens.
            // (info being this animal itself: atan2(0,0) would pin `desired` at
            // heading 0 (+Z) forever, freezing it at a border, so keep turning instead.)
            const dcx = info ? info.cx - a.x : 0
            const dcz = info ? info.cz - a.z : 0
            desired = info && Math.hypot(dcx, dcz) > 0.5 ? Math.atan2(dcx, dcz) : a.heading + Math.PI * 0.6
          }
        }
        let dh = desired - a.heading
        while (dh > Math.PI) dh -= Math.PI * 2
        while (dh < -Math.PI) dh += Math.PI * 2
        // Gentle arc only — clamp the per-frame turn (never a sharp turn).
        a.heading += Math.max(-ELEPHANT_TURN * dt, Math.min(ELEPHANT_TURN * dt, dh))
        // An arrived mourner stands at the bones (point 126) — no step, only
        // the soft turn above; the vigil's deadline moves it on again.
        if (!mournHold) {
          const nx = a.x + Math.sin(a.heading) * herdSpeed * dt
          const nz = a.z + Math.cos(a.heading) * herdSpeed * dt
          const ll = worldToLatLon(nx, nz)
          const ter = sampleTerrain(ll.lat, ll.lon, seed)
          if (elephantStepAllowed(ter.type, mournInfo !== undefined, standT)) {
            a.x = nx
            a.z = nz
            a.y = Math.max(0.02, ter.height)
          }
          // Else hold position this frame and keep turning gently next frame.
        }
        elephantPos.push([a.x, a.z])
        elephantVel.push([a.x - ex0, a.z - ez0])
        elephantVelMap.set(a, [a.x - ex0, a.z - ez0])
      }
    }

    // Elephant body collider (design.md §19.5, point 261): an elephant is a
    // SOLID obstacle to every OTHER animal's locomotion. Each non-elephant
    // animal's step so far this frame (frame-start → now; moves made later in
    // the frame — crossing, gambol, follow, flight — are not swept) is swept around every
    // live elephant body so it slides AROUND the body instead of walking through
    // it — the grief parent must ROUTE AROUND the body to reach the front
    // (points 259/261), and no animal clips an elephant in general. The collider
    // radius is the elephant body radius alone (no self radius added), so a
    // deflected animal rests AT the body edge — still inside the wider
    // TRAMPLE_RADIUS (1.5 > 1.3 × the spawn scale's 1.15 maximum), so the designed §19.5 trample and the
    // grief-crush at the front are never blocked. The elephant's own movement
    // (its trample step) is never deflected here — only the other animals'.
    // A trample the elephant is ABOUT to make is EXEMPT (point 263): an animal
    // this elephant would trample this step (in range AND moving toward it) is
    // NOT slid around the body, or the lateral deflection would rotate the
    // elephant→victim vector perpendicular to the elephant's velocity and the
    // point-259 directional trample could never fire — so the elephant would
    // catch nothing, no stain would be laid and the §19.8 calf-trample grief
    // chain could not start. Each body carries this frame's elephant velocity.
    {
      const bodies: Array<[number, number, number, number, number]> = []
      for (const e of herds.elephant) {
        if (e.dead) continue
        const v = elephantVelMap.get(e) ?? [0, 0]
        bodies.push([e.x, e.z, BODY_RADIUS.elephant * e.scale, v[0], v[1]])
      }
      if (bodies.length > 0) {
        for (const sp of SPECIES) {
          if (sp === 'elephant') continue
          for (const a of herds[sp]) {
            if (a.dead) continue
            const from = stepFrom.get(a)
            if (from === undefined) continue
            let nx = a.x
            let nz = a.z
            // deflectAroundCircle returns the step unchanged when it never
            // touches a body, so a far grazer is untouched; only a step that
            // would enter a body is slid to its edge (never a dead stop) —
            // UNLESS this elephant is about to trample the animal (point 263),
            // in which case the step lands and the trample catches it.
            for (const [ex, ez, r, evx, evz] of bodies) {
              if (elephantWouldTrample(evx, evz, ex, ez, nx, nz, TRAMPLE_RADIUS)) continue
              ;[nx, nz] = deflectAroundCircle(from[0], from[1], nx, nz, ex, ez, r)
            }
            if (nx !== a.x || nz !== a.z) {
              a.x = nx
              a.z = nz
              // Ground-follow (point 203(A)): carry the standing height onto the
              // slid spot; land only, water occupants are owned by their dramas.
              const gfl = worldToLatLon(a.x, a.z)
              const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
              if (gft.type !== 'water' && gft.type !== 'ocean') a.y = groundedBodyY(gft.height)
            }
          }
        }
      }
    }

    // Scavenging (design.md §19): a carcass that was not eaten by the hunt
    // predator (e.g. trampled) draws its own vulture flock (point 251) that
    // flies in, lands and consumes it — the carcass shrinks away as a hunt
    // kill does, then is removed. The birds never pop in or out of the
    // picture: they spawn off the rendered frame (isOnScreen), fly in, and
    // after the meal fly off and despawn off-frame again (design.md §19).
    {
      // Every eligible carcass (not a lion's own kill, not a hunt remnant, not
      // vigil-guarded) is a candidate — collected once, then handed out to the
      // flock POOL so each carcass owns its own flock (point 251).
      const eligible: Animal[] = []
      for (const sp of SPECIES) {
        for (const a of herds[sp]) {
          // An elder DOWN in its natural death draws its flock now, before it
          // dies (design.md §19.18; research §4.4): the flock keys on the
          // downed animal, gathers over it, and lands only once it is dead —
          // the same flock, carcass-owned from then on (point 251).
          if (!a.dead && a.dying?.stage !== undefined && dyingDrawsFlock(a.dying.stage)) {
            eligible.push(a)
            continue
          }
          if (!a.dead || a.lionFed) continue // the on-scene predator eats its own kill
          if (a.remnant) continue // hunt scraps belong to the circling kill flock
          if (a.gone) continue
          if (a.dissolve !== undefined && a.dissolve <= 0) continue
          // The vigil (point 121): never commit to a guarded carcass.
          if (vigilBlocksLanding(nearestVigilKeeperDist(herds, a.x, a.z))) continue
          eligible.push(a)
        }
      }
      const flocks = scavengers.current
      // Ownership (point 251 + the §19.6 cluster claim): a flock keeps its
      // carcass; carcasses within the cluster radius of it queue for that same
      // flock, which moves on to the next and flies off only once its cluster
      // is done; a distant carcass draws its own free idle flock.
      const nextClaims = assignFlockClusters(
        flocks.map((f) => ({ target: f.target, queue: f.queue, available: f.mode === 'idle' })),
        eligible,
        (a) => Math.hypot(a.x - pos.x, a.z - pos.z),
        { separation: (a, b) => Math.hypot(a.x - b.x, a.z - b.z), radius: balance.scavenge.clusterRadius },
      )
      SCAV_CLEARANCE.v = Infinity
      for (let si = 0; si < flocks.length; si++) {
        const sc = flocks[si]
        const prevTarget = sc.target
        sc.target = nextClaims[si].target
        sc.queue = nextClaims[si].queue
        // Moving on within its cluster: the arrived flock lifts off and flies
        // the short hop to the next carcass instead of snapping onto it.
        if (sc.target !== null && prevTarget !== null && sc.target !== prevTarget && sc.mode === 'active') {
          sc.mode = 'in'
          sc.hop = true
        }
        const sg = scavengeGroups.current[si]
        const target = sc.target
        flightStep(
          sc,
          target !== null,
          target ? target.x : sc.x,
          target ? target.z : sc.z,
          pos.x,
          pos.z,
          viewR,
          VULTURE_SCAVENGE_SPEED,
          dt,
          0.6,
          (x, z) => !isOnScreen(x, z), // spawn OFF the rendered frame, fly in (point 178)
        )
        const vl = balance.vultureLanding
        // The landing approach (design.md §19.6, point 328): within the
        // approach distance of its carcass the arriving flock settles over it
        // and each bird glides down from where it flies, flares and stands —
        // never a snap from flight to standing. A cluster hop's lift-off runs
        // to the end first: the approach waits until every bird is airborne,
        // or a still-standing flock would switch back and slide along.
        if (
          target !== null &&
          target.dead === true &&
          sc.mode === 'in' &&
          Math.hypot(target.x - sc.x, target.z - sc.z) <= vl.approachDistance &&
          sc.birds.every((b) => b.phase === 'air')
        ) {
          sc.mode = 'active'
        }
        // Only on a body: over a still-living downed elder the flock gathers.
        const wantGround = sc.mode === 'active' && target !== null && target.dead === true
        if (sc.mode !== 'in') sc.hop = false
        if (!sg) {
          sc.landed = wantGround
          continue
        }
        sg.visible = sc.mode !== 'idle'
        if (sc.mode === 'idle') {
          sc.landed = false
          for (let i = 0; i < sc.birds.length; i++) sc.birds[i] = makeBirdLandState()
          continue
        }
        if (wantGround && target) {
          sc.x = target.x
          sc.z = target.z
          // Group origin ON the carcass ground (point 185) — exactly the kill
          // flock's killGroundY. The shared landedBirdY rule below lifts each
          // bird to its OWN sampled ground and adds the posed clearance; the
          // birds' own landing glide carries them down from the sky (a downed
          // elder's gathered flock included, design.md §19.18).
          const scll = worldToLatLon(sc.x, sc.z)
          sc.y = Math.max(0, sampleTerrain(scll.lat, scll.lon, seed).height)
        } else if (target && sc.mode === 'active') {
          // Gathered over a downed, still-living elder (design.md §19.18):
          // circling low over the body, following it, until it dies.
          sc.x = target.x
          sc.z = target.z
          sc.y = target.y + DYING_FLOCK_CIRCLE_Y
        } else if (target && sc.mode === 'in') {
          // Glide down toward the carcass as the approach closes — over a
          // still-living elder no lower than the gathering circle.
          const d = Math.hypot(target.x - sc.x, target.z - sc.z)
          const glideY = target.y + 0.4 + Math.min(1, d / 40) * 13
          // A cluster hop rises from the ground no faster than a climb-away.
          sc.y = sc.hop ? Math.min(glideY, sc.y + 6 * dt) : glideY
          if (!target.dead) sc.y = Math.max(sc.y, target.y + DYING_FLOCK_CIRCLE_Y)
        } else {
          sc.y = Math.min(14, sc.y + 6 * dt) // climbing away
        }
        sg.position.set(sc.x, sc.y, sc.z)
        const G: Vec3 = { x: sc.x, y: sc.y, z: sc.z }
        sg.children.forEach((bird, i) => {
          const st = sc.birds[i] ?? (sc.birds[i] = makeBirdLandState())
          const ph = (i / sg.children.length) * Math.PI * 2 + si // per-flock phase offset
          const a2 = t * 0.6 + ph
          const air: Vec3 = { x: G.x + Math.cos(a2) * 2.4, y: G.y + 1.6 + i * 0.6, z: G.z + Math.sin(a2) * 2.4 }
          let ground = air
          let pitch = 0
          let bg = 0
          let hop = 0
          let bx = 0
          let bz = 0
          if (wantGround || st.phase === 'landing' || st.phase === 'ground') {
            const r = 0.5 + i * 0.35
            bx = Math.cos(ph) * r
            bz = Math.sin(ph) * r
            // The shared landed-bird rule (points 128 + 202 + 217): positive-only
            // lift onto the HIGHEST ground under the bird's EXTENTS (wing tips +
            // pecking head, not just the centre), clearance from the POSED lowest
            // point — head AND the spread WING TIPS under the pitch/yaw pose (a
            // wing tip on the yaw's low side swings deeper than the head; point
            // 217's reported wing-through-ground clip).
            pitch = 0.45 + Math.abs(Math.sin(t * 4 + ph)) * 0.3
            for (const [ox, oz] of birdExtentOffsets(ph, VULTURE_SCALE)) {
              const bll = worldToLatLon(sc.x + bx + ox, sc.z + bz + oz)
              bg = Math.max(bg, sampleTerrain(bll.lat, bll.lon, seed).height)
            }
            hop = Math.abs(Math.sin(t * 3 + ph)) * 0.1
            ground = { x: G.x + bx, y: G.y + landedBirdYPosed(sc.y, bg, hop, pitch, ph, VULTURE_SCALE), z: G.z + bz }
          }
          const pose = birdLandStep(st, wantGround, air, ground, dt, vl)
          if (pose.phase === 'ground') {
            // Wings folded on the ground (point 1498), heads pecking down.
            ;(bird as THREE.Mesh).geometry = pool.vultureLandedGeo
            bird.position.set(bx, ground.y - G.y, bz)
            SCAV_CLEARANCE.v = Math.min(SCAV_CLEARANCE.v, landedBirdClearancePosed(sc.y, bg, hop, pitch, ph, VULTURE_SCALE))
            bird.rotation.order = 'XYZ'
            bird.rotation.set(pitch, ph, 0)
            bird.scale.setScalar(VULTURE_SCALE)
          } else if (pose.phase === 'air') {
            ;(bird as THREE.Mesh).geometry = vultureGeo
            bird.position.set(air.x - G.x, air.y - G.y, air.z - G.z)
            bird.rotation.order = 'XYZ'
            bird.rotation.set(0, -a2 - Math.PI / 2, 0.2)
            bird.scale.setScalar(VULTURE_SCALE)
          } else {
            SCAV_CLEARANCE.v = Math.min(SCAV_CLEARANCE.v, drawTransitionBird(bird, pose, G, ph, seed))
          }
        })
        // Only standing birds eat: the carcass shrinks once the flock is down.
        sc.landed = wantGround && sc.birds.every((b) => b.phase === 'ground')
        if (sc.landed && target) {
          if (target.dissolve === undefined) target.dissolve = CARCASS_DISSOLVE_SECONDS
          target.dissolve -= dt
          if (import.meta.env.DEV) SHRINK_FED.add(target) // the landed flock is this shrink's actor (point 319)
        }
      }
    }

    // Aerial predators (design.md §19.19; research PART B2-B4): with a
    // takeable bird on screen a region-true raptor occasionally hunts it —
    // the stoop guild by the scripted descend-and-strike (enters HIGH,
    // plunges, strikes), the chase/low guilds by an air-catch tail-chase or
    // low snatch. A catch is an ordinary predator kill (the carcass machinery);
    // every hunt resolves by its hard deadlines (I4).
    {
      const R = RAPTOR_STATE
      const bf = balance.birdFlight
      const cfg = aerialHuntCfg()
      if (R.hunt === null && (R.force !== undefined || gameRandom() < (bf.aerialHuntRatePerMinute / 60) * dt)) {
        const forced = R.force
        R.force = undefined
        // The prey: the nearest on-screen flamingo or homing plover, airborne
        // ones first (the stoop and the chase need an airborne bird).
        let best: Animal | null = null
        let bestScore = Infinity
        for (const list of [herds.flamingo, herds.plover]) {
          for (const b of list) {
            if (b.dead || b.young) continue
            const airborne = isAirborne(b.air)
            if (!airborne && list === herds.plover) continue
            if (!isOnScreen(b.x, b.z)) continue
            const score = Math.hypot(b.x - pos.x, b.z - pos.z) + (airborne ? 0 : 1000)
            if (score < bestScore) {
              bestScore = score
              best = b
            }
          }
        }
        if (best) {
          const bll = worldToLatLon(best.x, best.z)
          const large = herds.flamingo.includes(best)
          const id = forced !== undefined && forced !== true
            ? forced
            : pickAerialPredator(regionAt(bll.lat, bll.lon), gameRandom(), large, bf.rareRaptorWeight)
          if (id && aerialCanTake(AERIAL_PREDATORS[id].guild, isAirborne(best.air))) {
            // Enter from beyond the frame on the prey's far side from the
            // traveller, never popping into view (the point-178 discipline).
            let dx = best.x - pos.x
            let dz = best.z - pos.z
            const d = Math.hypot(dx, dz) || 1
            dx /= d
            dz /= d
            let out = viewR + RAPTOR_SPAWN_OUT
            for (let k = 0; k < 12 && isOnScreen(pos.x + dx * out, pos.z + dz * out); k++) out += RAPTOR_SPAWN_OUT
            R.hunt = startAerialHunt(id, pos.x + dx * out, pos.z + dz * out, birdFlightY(best), cfg)
            R.prey = best
            R.phases = [R.hunt.phase]
            R.outcome = undefined
            R.strikeAirborne = undefined
          }
        }
      }
      const h = R.hunt
      const mesh = raptorMesh.current
      if (h) {
        const prey = R.prey
        const live =
          prey !== null && !prey.dead && (herds.flamingo.includes(prey) || herds.plover.includes(prey))
        const forcedRoll = bf.forceStrike === 'catch' ? 0 : bf.forceStrike === 'miss' ? 0.999 : undefined
        const ev = aerialHuntStep(
          h,
          live ? { x: prey.x, z: prey.z, y: birdFlightY(prey), airborne: isAirborne(prey.air) } : null,
          dt,
          cfg,
          forcedRoll ?? gameRandom(),
        )
        if (R.phases[R.phases.length - 1] !== h.phase) R.phases.push(h.phase)
        if (h.outcome) R.outcome = h.outcome
        if (ev === 'caught' && live) {
          // The struck bird drops as an ordinary predator kill; the raptor
          // comes down onto it and feeds.
          R.strikeAirborne = isAirborne(prey.air)
          prey.air = undefined
          prey.lure = undefined
          h.x = prey.x
          h.z = prey.z
          takeAnimal(prey, 'predator', { x: h.x, z: h.z })
        }
        // Feeding: the raptor eats the small kill down within its feed window.
        if (h.phase === 'feed' && prey && prey.dead && prey.dissolve !== undefined && prey.dissolve > 0) {
          prey.dissolve = Math.max(0, prey.dissolve - dt * (CARCASS_DISSOLVE_SECONDS / RAPTOR_FEED_SECONDS))
          if (import.meta.env.DEV) SHRINK_FED.add(prey) // the feeding raptor is this shrink's actor (point 319)
        }
        // The departure ends once the raptor is off the frame (or at its cap).
        if (ev === 'done' || (h.phase === 'leave' && h.phaseT > 1 && !isOnScreen(h.x, h.z))) {
          R.hunt = null
          R.prey = null
        }
      }
      if (mesh) {
        const cur = R.hunt
        mesh.visible = cur !== null
        if (cur) {
          if (mesh.geometry !== raptorGeo(cur.id)) mesh.geometry = raptorGeo(cur.id)
          const rll = worldToLatLon(cur.x, cur.z)
          const g = Math.max(0, sampleTerrain(rll.lat, rll.lon, seed).height)
          const flap = cur.phase === 'feed' ? 0 : Math.sin(t * 9) * 0.06
          mesh.position.set(cur.x, g + cur.y + 0.15, cur.z)
          mesh.rotation.order = 'YXZ'
          // The stoop tucks its wings and points its beak down the plunge.
          const diving = cur.phase === 'dive'
          mesh.rotation.set(diving ? 1.1 : cur.phase === 'leave' ? -0.25 : 0, cur.heading, diving ? 0 : flap * 3)
          const sc = AERIAL_PREDATORS[cur.id].scale * RAPTOR_RENDER_SCALE
          mesh.scale.set(sc * (diving ? 0.45 : 1), sc, sc)
        }
      }
    }

    // Frame stamp of THIS draw pass (point 378): every instance written below
    // carries it, and the collider accepts only circles stamped with it.
    const drawFrame = frameCountRef.current
    ACTIVE_DRAW_FRAME = drawFrame
    // Off-screen behaviour throttle (point 310, offscreenThrottle.ts): 1 on
    // medium/high, so everyone steps every frame there.
    const offscreenInterval = effectiveOffscreenBehaviourInterval(useUi.getState())
    // The herd walk (work-order 414): the level decides, the distance band
    // from the traveller refines inside it (herdGait.ts).
    const herdWalkOn = effectiveHerdGait(useUi.getState())
    for (const sp of SPECIES) {
      const mesh = meshRefs.current[sp]
      if (!mesh) continue
      const list = herds[sp]
      const n = Math.min(list.length, herdCapacity(sp))
      // Juveniles divert into their own baby-schema instanced mesh (design.md
      // §19); adults and calves keep separate instance counters.
      const calfMesh = calfMeshRefs.current[sp]
      let aIdx = 0
      let cIdx = 0
      // Striking crocodiles divert into the opaque-material strike mesh (point
      // 274 — the pose split that replaced the per-instance waterline).
      let sIdx = 0
      let crocStrikeThis = false
      // Elders divert into their aged-build mesh (design.md §19.18) — alive,
      // dying and as a carcass alike, so the body that falls is the old one.
      const elderMesh = isElderRenderSpecies(sp) ? pool.elder[sp] : undefined
      let oIdx = 0
      // A walking adult of a rigged species inside the articulated band draws
      // as body + pivoted legs (work-order 414) instead of the merged body.
      const gaitPool = isRiggedHerdSpecies(sp) ? pool.gait[sp] : undefined
      let gIdx = 0
      const write = (a: Animal, legPhase?: number) => {
        if (a.young && calfMesh) {
          // Over the calf budget: this juvenile is NOT drawn this frame, so it
          // must not be stamped either — an undrawn body may never leave a
          // collider behind (point 378/129).
          if (cIdx >= MAX_CALF_INSTANCES) return
          calfMesh.setMatrixAt(cIdx++, mtx)
        } else if (a.elderly && elderMesh) {
          // Over the elder budget: not drawn, so not stamped (point 378).
          if (oIdx >= MAX_ELDER_INSTANCES) return
          elderMesh.setMatrixAt(oIdx++, mtx)
        } else if (crocStrikeThis) {
          pool.crocStrike.setMatrixAt(sIdx++, mtx)
        } else if (legPhase !== undefined && gaitPool) {
          gaitPool.body.setMatrixAt(gIdx, mtx)
          for (let k = 0; k < gaitPool.legs.length; k++) {
            gaitPool.legs[k].setMatrixAt(gIdx, composeLegMatrix(LEG_MTX, mtx, gaitPool.legDefs[k], legPhase))
          }
          gIdx++
        } else {
          mesh.setMatrixAt(aIdx++, mtx)
        }
        // Point 378: the collider's single source is the matrix just written.
        recordDrawnBody(a, mtx.elements, drawFrame)
      }
      let eIdx = 0
      for (let i = 0; i < n; i++) {
        const a = list[i]
        crocStrikeThis = false
        if (a.dead) {
          // Trampled: lies on its side where it was caught, over a stain; once
          // a scavenger lands the carcass shrinks away (design.md §19).
          // A water death (the crocodile's kill, a plunge) does not shrink: it
          // SINKS under the sheet over the same window (point 319, §19.16 — the
          // river keeps the body). Shrinking is reserved for a fed carcass.
          const sinking = isSinkingBody(a)
          const df = sinking || a.dissolve === undefined ? 1 : Math.max(0, a.dissolve / CARCASS_DISSOLVE_SECONDS)
          const sinkY = sinking ? sinkOffset(a.dissolve, CARCASS_DISSOLVE_SECONDS, balance.crocodile.sinkDepth * a.scale) : 0
          euler.set(0, a.rot, Math.PI / 2.15)
          quat.setFromEuler(euler)
          vpos.set(a.x, groundedBodyY(a.y) - sinkY, a.z)
          vscl.setScalar(a.scale * df)
          mtx.compose(vpos, quat, vscl)
          write(a)
          continue
        }
        // An off-screen animal in no drama holds its last full-step pose between
        // its throttled steps (point 310): the matrix is re-written (so it keeps
        // its instance slot and its collider stamp), the behaviour is not run.
        // Drama animals and every on-screen one step every frame.
        if (
          offscreenInterval > 1 &&
          a.heldPose !== undefined &&
          a.heldPoseFrame !== undefined &&
          drawFrame - a.heldPoseFrame < offscreenInterval &&
          !behaviourStepDue(
            isOnScreen(a.x, a.z),
            isAmbientForThrottle(sp, a, a === LION_STATE.victim),
            offscreenInterval,
            drawFrame,
            a.phase,
          )
        ) {
          mtx.fromArray(a.heldPose)
          write(a)
          continue
        }
        const wob = Math.sin(t * 0.25 + a.phase)
        let px: number
        let pz: number
        // The idle shuffle is a render offset ADDED after the behaviours with
        // a BLENDED amplitude (wobTarget per behaviour): switching it on/off
        // per branch popped the rendered position at every behaviour change.
        let wobTarget = sp === 'elephant' ? 0 : 0.8
        if (sp === 'elephant') {
          ;[px, pz] = elephantPos[eIdx++]
        } else {
          px = a.x
          pz = a.z
        }
        // Desired heading this frame; the branches below overwrite it. An
        // elephant faces its line of travel (it walks its own heading), all
        // others idle at their resting orientation with a slow shuffle.
        const idleYaw = sp === 'elephant' ? (a.heading ?? a.rot) : a.rot + wob * 0.4
        let yaw = idleYaw
        let pitch = 0
        let bodyY = a.y
        // The crocodile (design.md §19.16, points 130/242/250): sunk to the eye
        // knobs — the armoured back UNDER the water sheet — while hidden, slinking
        // home, or dragging a kill under as it sinks; riding fully out only during
        // the live STRIKE at prey. bodyY comes from the shared crocodileBodyY so
        // the submerge depth stays tied to the mesh (the old inline 0.24 left the
        // back riding above the water — the exposed prop the user hit, point 242).
        if (sp === 'crocodile') {
          wobTarget = 0
          const hidden = a.lunge === undefined
          const striking = a.lunge !== undefined && !a.lunge.retreat && !(a.lunge.victim?.dead ?? false)
          // Pose split (point 274): a submerged croc (every pose except the
          // live strike — exactly the crocodileBodyY flag) draws through the
          // fading hidden-croc material on THIS mesh; the live STRIKE diverts
          // into the opaque strike mesh via write() so the burst shows the
          // whole body. The submerge fade is a constant local waterline in the
          // material — size-free because the body origin submerges by the same
          // local depth · scale, so the fade line lands on the sheet for every
          // croc size.
          crocStrikeThis = striking
          // Subtle idle life (point 242) only while fully at rest: a slow float
          // bob and a few-degree yaw sway so a hidden croc never reads as a frozen
          // prop. The sway is a BOUNDED oscillation about a FIXED rest heading
          // (point 257) — captured once here, never the live `a.rot`: with yaw set
          // to `a.rot + sway` the facing-steer below wrote the swayed heading back
          // into a.rot, so the sway summed frame over frame into a full-circle
          // rotation (the reported "croc slowly spins"). Anchoring to restYaw keeps
          // it an absolute value that returns to centre; a hidden croc WAITS, it
          // does not roam (§19.16). The bob/sway are dropped mid-attack or mid-sink.
          if (hidden) {
            if (a.restYaw === undefined) a.restYaw = a.rot
            yaw = crocodileIdleYaw(a.restYaw, t, a.phase)
            bodyY = crocodileBodyY(a.y, true, a.scale) + Math.sin(t * 0.5 + a.phase * 6.283) * 0.008
          } else {
            a.restYaw = undefined
            yaw = a.rot
            bodyY = crocodileBodyY(a.y, !striking, a.scale)
            // Feeding (design.md §19.16, point 268): while the croc GRIPS a caught
            // victim it animates as EATING — the death-roll head thrash and a gulp
            // bob — so the meal reads as eating rather than a body resting on the
            // croc. Driven off the grip timer (reset to 0 at the seize), so the
            // motion runs through the whole struggle+consume window. A drive-off /
            // sink leaves the croc still (retreat clears the gripped hold).
            const feeding = a.lunge?.gripped === true && (a.lunge.victim?.caught !== undefined)
            if (feeding) {
              const fp = crocodileFeedPose(a.lunge!.timer, a.phase)
              yaw += fp.rollYaw
              pitch += fp.pitch
              bodyY += fp.bobY
            }
          }
        }
        // The broken-wing act (point 145b): the luring plover drops low with a
        // pitched body (no roll) and drags along; the return flight lifts it in
        // a low arc.
        if (sp === 'plover' && a.lure) {
          wobTarget = 0
          yaw = a.rot
          if (a.lure.returning) {
            bodyY = a.y + 1.2 + Math.sin(clock.elapsedTime * 4 + a.phase) * 0.2
          } else {
            pitch = 0.25
            bodyY = a.y + 0.02
          }
        }
        // The mourning vigil (design.md §19.8, point 126): an elephant
        // standing at the bones lowers its head to them — the same head-down
        // pitch the drink pose uses, with a slow searching sway of the touch.
        if (sp === 'elephant' && a.herd !== undefined) {
          const mst = herdState.current.get(a.herd)?.mourn
          if (mst && Math.hypot(mst.x - a.x, mst.z - a.z) < MOURN_TOUCH_DIST) {
            pitch = 0.42 + Math.sin(t * 0.6 + a.phase) * 0.06
          }
        }
        // Periodic drinking (design.md §19): walk to the shore point, lower
        // the head at the water, walk back. Bathers wade further in and dip
        // their body (a splashing wallow) instead of only lowering the head.
        if (a.drink && sp !== 'elephant') {
          const cycle = ((t + a.phase * 40) % 75) / 75
          if (cycle < 0.5) {
            wobTarget = 0.2
            const k = cycle < 0.12 ? cycle / 0.12 : cycle < 0.38 ? 1 : (0.5 - cycle) / 0.12
            // The target itself sits at the bank (a bather's a step into the
            // shallow edge) — never overshoot toward the channel.
            const toX = a.drink.tx - px
            const toZ = a.drink.tz - pz
            px += toX * k
            pz += toZ * k
            // Stand on the ground under the RENDERED spot (point 196): bodyY
            // kept the spawn-spot ground, so a lower/higher bank floated or
            // buried the drinker — and an endpoint lerp buried it under any
            // ridge on the way, so sample per frame. Over the water's edge a
            // bather rides the sheet chest-deep.
            {
              const dll = worldToLatLon(px, pz)
              const dter = sampleTerrain(dll.lat, dll.lon, seed)
              bodyY = drinkPoseBodyY(
                dter.type,
                dter.height,
                dter.type === 'water' ? waterSurfaceY(dll.lat, dll.lon, seed, dter.height) : null,
              )
            }
            if (k > 0.04) yaw = Math.atan2(toX, toZ) + (cycle >= 0.38 ? Math.PI : 0)
            if (cycle >= 0.12 && cycle < 0.38) {
              if (a.bathe) bodyY += Math.sin(t * 3 + a.phase) * 0.05 // wallow/splash
              else pitch = 0.42 + Math.sin(t * 1.4 + a.phase) * 0.08
              // The herd crosses on its own (design.md §19.5/§19.8, point 1527):
              // at the bank its herd's roll for this drink window may send it
              // across — from the bank spot it stands on, taking its calf along.
              const groupKey = a.origin ?? a.chunk
              if (
                groupKey !== undefined && !a.young && !a.dead && !lionActive &&
                a.dodgeHeading === undefined && a.vigil === undefined &&
                !claimedByAnotherDrama({ ...a, isLionVictim: a === LION_STATE.victim })
              ) {
                const far = drinkBankCrossing(
                  herdCrossingRoll(`${groupKey}:${sp}`, Math.floor(t / 75)), balance.waterCross.chance,
                  a.x, a.z, a.drink.tx, a.drink.tz, balance.waterCross.maxUnits, terrainTypeAtWorld,
                )
                if (far) {
                  a.x = a.drink.tx
                  a.z = a.drink.tz
                  a.bathe = undefined
                  startFamilyCrossing(a, far, terrainTypeAtWorld)
                }
              }
            }
          }
        }
        // Family life (design.md §19): a calf keeps close to its parent and
        // nurses; when a hunt runs a calf down the parent shields it — holding
        // itself between hunter and young to be taken in its place — and a
        // caught calf struggles for a few seconds during which the parent's
        // charge can still save it; otherwise a parent stands between an
        // approaching predator and its calf to defend it. These override the
        // flee/dodge below.
        // A crouching plover chick (design.md §19.19) freezes in place, flat
        // to the ground: it neither follows its parent nor flees.
        let familyHeld = a.crouch === true
        if (familyHeld) {
          px = a.x
          pz = a.z
          wobTarget = 0
          yaw = a.rot
          bodyY = a.y - 0.03 * a.scale
        }
        if (sp !== 'elephant' && !familyHeld) {
          // Where this juvenile keeps (design.md §19.8, points 341/369): its
          // LIVING parent — the adoptive one once the point-262 adoption found
          // it — or, for an orphan still inside its mourning window, the spot
          // its parent fell. `null` for an ordinary parentless juvenile, which
          // roams with the herd exactly as before. Read ONCE, above the chain,
          // so the follow branch and the mourner's watch are one behaviour.
          const keep = a.young === true ? juvenileAnchor(a) : null
          // FEAR OUTRANKS GRIEF (point 369). An orphan standing WATCH at the body
          // yields the whole frame to a danger response — a hunt running nearby,
          // or an elephant inside the dart ring — and falls back to the ordinary
          // prey behaviour it had as a parentless juvenile: it flees. Only the
          // watch yields; a calf with a LIVING parent keeps the family's own hold
          // exactly as before (the herd around it is its shield). Without this a
          // 30-second window could have held a calf beside a carcass while a
          // predator walked in — a worse picture than a cheerful one.
          const atBody = keep !== null && keep === a.mournAt
          const fearYields =
            atBody &&
            (lionActive ||
              elephantPos.some(([ex, ez]) => Math.hypot(ex - a.x, ez - a.z) < PREY_PANIC_RADIUS * PREY_PANIC_EXIT))
          // A swim is no drama (design.md §19.5 (c)): a traveller inside the
          // shy ring ends a crossing or swim-out, and the flight below — the
          // calf's shy bolt or the adult block — takes the frame, into the
          // water where the escape leads there. The crossing branch sets
          // familyHeld and used to hold both off for its whole deadline.
          if (
            a.crossing !== undefined &&
            crossingYieldsToFlight(
              a.x,
              a.z,
              {
                species: sp,
                isJuvenile: !!a.young,
                preyWeapon: balance.parentDefense.preyWeapon,
                drama: dramaStateOf(a, false),
                drinking: a.drink !== undefined,
                stagedBankVictim: stagedBankVictim(a),
              },
              playerThreat,
              PLAYER_SHY_RADIUS,
            )
          )
            a.crossing = undefined
          if ((a.caught !== undefined && a.caught > 0) || a.fireTrapped !== undefined) {
            // Caught by a predator (resolved in the full-list pre-pass above)
            // — or by the grass-fire line (point 145a), same thrash:
            // thrash in place — no stain or shrink yet — while a parent may
            // still reach the predator and save it (§19). Not young-gated:
            // an ADULT can be caught too — the seized vigil-keeper (point 121
            // (f)) or a crocodile's waterline catch — and thrashes like any
            // taken prey.
            // Point 268: a crocodile's catch lies AT ITS JAWS. The SIM places it
            // there — at the jaws of the crocodile that holds it, on the water it
            // hauled the catch into (point 383) — so the render simply thrashes
            // it around that spot. It recomputed the mouth anchor here until
            // point 383; sim and render owning the same placement separately is
            // precisely how the pair drifted onto opposite sides of the shoreline.
            // Land prey (lion/fire) is unchanged.
            const holdingCroc = a.caughtBy === 'crocodile' ? crocByVictim.get(a) : undefined
            if (holdingCroc) {
              px = a.x + Math.sin(t * 13 + a.phase) * 0.1
              pz = a.z + Math.cos(t * 11 + a.phase) * 0.1
              bodyY = holdingCroc.y + 0.05 // riding at the croc's waterline, gripped
              a.jawAnchor = [px, pz] // dev observability (point 268)
            } else {
              px = a.x + Math.sin(t * 13 + a.phase) * 0.14
              pz = a.z + Math.cos(t * 11 + a.phase) * 0.14
            }
            yaw = a.rot + Math.sin(t * 16 + a.phase) * 0.7
            pitch = Math.PI / 2.3 // thrown on its side, thrashing
            familyHeld = true
          } else if (a.crossing !== undefined) {
            // A swim for a bank (point 192's crossing, and point 312's swim-out
            // to the nearest unthreatened bank, or the least threatened one when
            // every bank in reach is threatened, `safeBankTarget`): straight for the target at the seasonal
            // wade speed, chest-deep ON the rendered surface; landing — or the
            // resolve deadline (invariant I4) — ends it.
            // (crossingStep: an arrival within balance.waterCross.arriveUnits
            // ends it too, so a target just past the waterline never stalls it.)
            const c = a.crossing
            const cdx = c.tx - a.x
            const cdz = c.tz - a.z
            const cs = crossingStep(
              a.x, a.z, c, dt, swimPaceAt(a.x, a.z),
              (x, z) => { const t = terrainTypeAtWorld(x, z); return t !== 'water' && t !== 'ocean' },
              balance.waterCross.resolveSeconds, balance.waterCross.arriveUnits,
            )
            c.time = cs.time
            a.x = cs.x
            a.z = cs.z
            const cll2 = worldToLatLon(a.x, a.z)
            const ct2 = sampleTerrain(cll2.lat, cll2.lon, seed)
            const onLand = ct2.type !== 'water' && ct2.type !== 'ocean'
            if (cs.end !== null) {
              a.crossing = undefined
              if (!onLand) {
                // The deadline grounds a swimmer still on the water at the
                // nearest land (I4) — nothing swims forever, and no second
                // swim is started behind it.
                const back = findLandNear(a.x, a.z, seed)
                a.x = back.x
                a.z = back.z
                const bl = worldToLatLon(a.x, a.z)
                a.y = groundedBodyY(sampleTerrain(bl.lat, bl.lon, seed).height)
              } else a.y = Math.max(0.02, ct2.height)
            } else if (!onLand) {
              const ws2 = waterSurfaceY(cll2.lat, cll2.lon, seed, ct2.height)
              a.y = sheetAnchorY(ws2, ct2.height, 0.32) // chest-deep on the sheet
            } else {
              a.y = Math.max(0.02, ct2.height) // wading out over the bank
            }
            px = a.x
            pz = a.z
            bodyY = a.y // the height just derived for THIS spot (see the kick branch)
            yaw = cdx !== 0 || cdz !== 0 ? Math.atan2(cdx, cdz) : (a.face ?? a.rot)
            pitch = 0.08
            familyHeld = true
          } else if (a.kick !== undefined) {
            // The defence strike (design.md §19.8, points 124/125): every
            // parent that drove the hunt off stands its ground, tail to the
            // retreating predator, and throws its hind legs up in a brief
            // strike — front dips (positive pitch), rear flies, then settles.
            px = a.x
            pz = a.z
            // Render at the sim spot: resync bodyY to the maintained sim height.
            // A drink cycle this frame set bodyY to the low bank; a family branch
            // that discards the drink slide (rendering back at a.x,a.z) must reset
            // it, else the parent renders sunk under its own inland ground — the
            // buried-drinker the point-200 anchoring tripwire caught.
            bodyY = a.y
            yaw = Math.atan2(a.x - LION_STATE.lx, a.z - LION_STATE.lz)
            const strike = Math.min(1, Math.max(0, 1 - a.kick / PARENT_KICK_SECONDS))
            pitch = 0.55 * Math.sin(Math.PI * strike)
            familyHeld = true
          } else if (a.child && !a.child.dead && a.child.caught !== undefined && a.child.caught > 0) {
            // Charging the predator eating our calf (movement in the pre-pass):
            // face the calf while rushing in. The mid-channel return (point 362)
            // faces its STEERED heading, so the reversal draws as a turning arc.
            px = a.x
            pz = a.z
            bodyY = a.y // resync off any drink slide (see the kick branch)
            yaw = a.channelReturn ? a.channelReturn.heading : Math.atan2(a.child.x - a.x, a.child.z - a.z)
            pitch = 0
            familyHeld = true
          } else if (a.young && a.inWater !== undefined && !a.rescued) {
            // Struggling in open water (design.md §19): low in the water,
            // thrashing — movement (drift) happens in the water pre-pass.
            px = a.x + Math.sin(t * 9 + a.phase) * 0.12
            pz = a.z + Math.cos(t * 8 + a.phase) * 0.12
            yaw = a.rot + Math.sin(t * 10 + a.phase) * 0.6
            bodyY = a.y - 0.3 + Math.sin(t * 5 + a.phase) * 0.06
            pitch = 0.25
            familyHeld = true
          } else if (a.young && a.rescued) {
            // Pulled out: walking back to the bank beside the parent.
            px = a.x
            pz = a.z
            if (a.rescueEntry) yaw = Math.atan2(a.rescueEntry.x - a.x, a.rescueEntry.z - a.z)
            pitch = 0
            familyHeld = true
          } else if (a.plungeTo) {
            // Rushing after its swept-over calf (movement in the pre-pass).
            px = a.x
            pz = a.z
            bodyY = a.y // resync off any drink slide (see the kick branch)
            yaw = Math.atan2(a.plungeTo.x - a.x, a.plungeTo.z - a.z)
            pitch = 0
            familyHeld = true
          } else if (a.trampleTo) {
            // Charging the elephant that trampled its calf (movement in the
            // pre-pass). familyHeld is load-bearing here: it suppresses the
            // elephant dodge below, so the parent runs INTO the feet it means
            // to die under instead of darting aside like ordinary prey.
            px = a.x
            pz = a.z
            bodyY = a.y // resync off any drink slide (see the kick branch)
            yaw = Math.atan2(a.trampleTo.x - a.x, a.trampleTo.z - a.z)
            pitch = 0
            familyHeld = true
          } else if (a.fight) {
            // Intraspecies combat (design.md §19.17, point 264): movement is the
            // pre-pass's; this only POSES the bout. Approaching or fleeing, the
            // body faces its line of travel; in the CLASH the two stand nose to
            // nose and shove — a rhythmic lunge into the opponent with the head
            // rearing and dipping, which from the bird's-eye view reads as two
            // animals going at each other rather than two standing still.
            // familyHeld is load-bearing exactly as in the branches above: a
            // fighter neither shies from the traveller nor darts aside (its
            // drama outranks both, §19), and `isInDrama` says the same.
            const foe = a.fight.foe
            const toFoe = Math.atan2(foe.x - a.x, foe.z - a.z)
            px = a.x
            pz = a.z
            bodyY = a.y // resync off any drink slide (see the kick branch)
            if (a.fight.mode === 'clash') {
              // The pose geometry is pure (clashPose, wildlifeBehavior.ts) and
              // unit-tested. BOTH sides read the AGGRESSOR's phase, so the two
              // interlock — one rears while the other drives — instead of
              // drifting into the same posture by accident.
              const cp = clashPose(
                t, a.fight.aggressor ? a.phase : foe.phase, a.fight.aggressor === true,
                toFoe, balance.fight.clashIntensity,
              )
              yaw = cp.yaw
              a.face = cp.yaw
              // A RENDER offset only — never written back to a.x/a.z, so the
              // lunges cannot accumulate into a drift (the point-383 lesson).
              px += cp.dx
              pz += cp.dz
              pitch = cp.pitch
              a.clashPitch = cp.pitch
              // Rise with the pitch so the down-tilted end keeps its feet on the
              // ground: a rearing animal stands on its hind legs, it does not
              // drive them through the turf. Measured from the ground under the
              // RENDERED spot (point 565): on a slope the lunge offset buried it.
              {
                const cll = worldToLatLon(px, pz)
                const cter = sampleTerrain(cll.lat, cll.lon, seed)
                bodyY = clashBodyY(cter.type, cter.height, a.y, cp.lift)
              }
            } else {
              yaw = a.face ?? (a.fight.aggressor ? toFoe : Math.atan2(a.x - foe.x, a.z - foe.z))
              pitch = 0
            }
            wobTarget = 0
            familyHeld = true
          } else if (a.vigil) {
            // The vigil (point 121): stand over the fallen calf, facing it
            // (movement in the pre-pass). familyHeld is load-bearing and the
            // no-flight is a DELIBERATE user decision (design.md §19.8): the
            // keeper never flees the predator the carcass draws and never
            // dodges an elephant — one that reaches it takes it through the
            // existing hunt path, a sacrifice at the spot where its young fell.
            px = a.x
            pz = a.z
            bodyY = a.y // resync off any drink slide (see the kick branch)
            yaw = Math.atan2(a.vigil.x - a.x, a.vigil.z - a.z)
            pitch = -0.15 // head lowered over the carcass
            familyHeld = true
          } else if (a.young && a.mired !== undefined) {
            // Mired at the drying waterhole (point 123): it struggles in
            // PLACE — a small shudder, no ground covered, no escape.
            px = a.x
            pz = a.z
            bodyY = a.y + Math.abs(Math.sin(t * 7 + a.phase)) * 0.06
            yaw = a.face ?? a.rot
            pitch = 0.2 // head straining up out of the mud
            familyHeld = true
          } else if (
            a.young && a.lame !== undefined && a.caught === undefined && a.inWater === undefined &&
            LION_STATE.victim !== a
          ) {
            // The straggler (design.md §19.8, point 363): the lame calf limps
            // after its herd-mates' centroid at the calibratable lame pace, so
            // a herd that drew away (a post-hunt flight) leaves the pair behind
            // in the open. A hunt that targets it falls through to the ordinary
            // chase grammar above (LION_STATE.victim). No mate in reach: it stands.
            const sr = balance.straggler
            const goal = herdCentroid(herds[sp], a.x, a.z, sr.herdRadius, (m) => m === a || m === a.parent || !!(m as Animal).young)
            const dxl = goal ? goal.x - a.x : 0
            const dzl = goal ? goal.z - a.z : 0
            const dl = Math.hypot(dxl, dzl)
            if (goal && dl > YOUNG_FOLLOW_RADIUS) {
              const pace = YOUNG_FOLLOW_SPEED * lamePaceFactor(true, sr.speedFactor) * dt
              const nx = a.x + (dxl / dl) * pace
              const nz = a.z + (dzl / dl) * pace
              const ntype = terrainTypeAtWorld(nx, nz)
              // It limps on land only: water ahead holds it (no fall-in path).
              if (ntype !== 'water' && ntype !== 'ocean') {
                a.x = nx
                a.z = nz
                const gfl = worldToLatLon(a.x, a.z)
                a.y = groundedBodyY(sampleTerrain(gfl.lat, gfl.lon, seed).height)
              }
              yaw = Math.atan2(dxl, dzl)
            } else yaw = a.face ?? a.rot
            px = a.x
            pz = a.z
            // The limp: an uneven hitch on every other step.
            bodyY = a.y - Math.max(0, Math.sin(t * 6 + a.phase)) * 0.05
            pitch = 0.08
            familyHeld = true
          } else if (
            a.child && !a.child.dead &&
            (a.child.mired !== undefined ||
              // The straggler's stay-behind (point 363) IS the mire watch: the
              // parent keeps beside its lame calf at the calf's own pace, until
              // a hunt for the calf hands it to the ordinary shield below.
              (a.child.lame !== undefined && LION_STATE.victim !== a.child))
          ) {
            // The mire watch (point 123): the parent walks to its mired calf and
            // STANDS beside it while the herd moves on — and does not flee
            // the predator the last water draws (familyHeld suppresses the
            // dodge below, like the trample grief).
            const dxm = a.child.x - a.x
            const dzm = a.child.z - a.z
            const dm = Math.hypot(dxm, dzm)
            if (dm > 1.6) {
              a.x += (dxm / dm) * YOUNG_FOLLOW_SPEED * dt
              a.z += (dzm / dm) * YOUNG_FOLLOW_SPEED * dt
              { // ground-follow (point 203(A))
                const gfl = worldToLatLon(a.x, a.z)
                const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
                if (gft.type !== 'water' && gft.type !== 'ocean') a.y = groundedBodyY(gft.height)
              }
            }
            px = a.x
            pz = a.z
            bodyY = a.y // resync off any drink slide (see the kick branch)
            yaw = Math.atan2(dxm, dzm)
            pitch = -0.15 // head down toward the stuck calf
            familyHeld = true
          } else if (a.child && !a.child.dead && a.child.inWater !== undefined) {
            // Wading to (or escorting) the calf in the water (pre-pass moves).
            px = a.x
            pz = a.z
            // In the water a.y already rides the sheet chest-deep (point 196)
            // — an extra dip here read the wader half a body too low. Resync
            // bodyY to it so a drink slide this frame can't leave the parent
            // sunk at its inland bank height (see the kick branch).
            bodyY = a.y
            yaw = Math.atan2(a.child.x - a.x, a.child.z - a.z)
            pitch = 0.15
            familyHeld = true
          } else if (a.young && LION_STATE.mode === 'chase' && LION_STATE.victim === a) {
            // This calf is the one being run down (design.md §19): it bolts
            // instead of standing at its parent, but slower than its hunter, so
            // the chase is visible in the open before the catch.
            // Flight is water-shy, not water-barred (design.md §19.5): a river
            // or lake ahead is swum straight (swim pace, on the sheet); only
            // the OCEAN edge still turns it through calfFleeStep's fan and the
            // point-226 sticky escape corridor, and a genuine sea dead-end
            // stands (moved:false) for the catch to resolve (§19.8).
            const fleeStep = chaseFleeMove(a, LION_STATE.lx, LION_STATE.lz, CALF_FLEE_SPEED)
            bodyY = a.y
            px = a.x
            pz = a.z
            yaw = fleeStep.heading
            pitch = 0
            familyHeld = true
          } else if (a.child && !a.child.dead && LION_STATE.mode === 'chase' && LION_STATE.victim === a.child) {
            // Our calf is being run down: the parent holds itself between the
            // hunter and its young (movement in the pre-pass) so the hunter
            // takes it in the calf's place (§19).
            px = a.x
            pz = a.z
            bodyY = a.y // resync off any drink slide (see the kick branch)
            const h = blockHeading(a.x, a.z, a.child.x, a.child.z, LION_STATE.lx, LION_STATE.lz, PARENT_BLOCK_OFFSET)
            if (h !== null) {
              // Running to hold the station: face the run direction (snap, so the
              // body never lags behind and appears to run backwards).
              yaw = h
              a.face = h
            } else {
              // On station: face the hunter down, keeping the arrival facing.
              yaw = a.face ?? Math.atan2(LION_STATE.lx - a.x, LION_STATE.lz - a.z)
            }
            pitch = 0
            familyHeld = true
          } else if (a.young && keep && !fearYields) {
            // Follow, play and nurse around whatever this young keeps to — the
            // living parent, or the body of the one that just died (point 369).
            // The mourner reaches this branch DELIBERATELY: every danger response
            // sits ABOVE it (seized, hunted, crossing, in the water) and the
            // player-shy bolt below owns the frame before the watch does, so a
            // grieving calf never stands still for a predator. What grief changes
            // here is only the demeanour: the gambol gate stays shut.
            const toX = keep.x - a.x
            const toZ = keep.z - a.z
            const d = Math.hypot(toX, toZ)
            // Player shyness (design.md §19): ANY juvenile — even of a stout
            // species whose adults stand their ground — bolts from the nearby
            // traveller before play/follow resume, through the SAME held dodge
            // heading as the adult flight (turnToward under the dodge's own
            // hysteresis ring and turn cap — no second oscillation-prone
            // path). The dramas above own their claims; the arbitration is
            // the ONE shared resolver (point 252) with the FULL drama state —
            // a hunted calf takes its chase-victim branch above, so this
            // follow branch is reached only by a free calf, but the resolver's
            // gate keeps the invariant explicit and ordering-independent.
            // A following calf never darts from elephants here (the herd is its
            // shield, and the §19.8 trample drama needs it catchable), so the
            // elephant threat list stays empty in this branch. The drink exemption is NARROWED
            // (point 247): only the staged §19.16 bank victims keep their
            // stand — a plain drinking juvenile bolts like any calf.
            const shyRing = a.dodgeHeading === undefined ? PLAYER_SHY_RADIUS : PLAYER_SHY_RADIUS * PREY_PANIC_EXIT
            const shyPick = resolveFleeTarget(
              a.x,
              a.z,
              {
                species: sp,
                isJuvenile: true,
                preyWeapon: balance.parentDefense.preyWeapon,
                drama: dramaStateOf(a, false),
                drinking: a.drink !== undefined,
                stagedBankVictim: stagedBankVictim(a),
              },
              [],
              playerThreat,
              0,
              shyRing,
            )
            if (shyPick !== null) {
              a.hop = undefined
              a.boutDetour = undefined
              a.dodgeHeading =
                a.dodgeHeading === undefined
                  ? shyPick.heading
                  : turnToward(a.dodgeHeading, shyPick.heading, PREY_DODGE_TURN * dt)
              // Flight is unrestricted by river/lake water (point 312): a
              // traveller driving the calf at a bank sends it in, not along.
              fleeMove(a, a.dodgeHeading, PLAYER_SHY_SPEED)
              bodyY = a.y
              px = a.x
              pz = a.z
              wobTarget = 0
              yaw = a.dodgeHeading
              pitch = 0
            } else {
              if (a.dodgeHeading !== undefined) {
                // Shy flight over: keep facing where it ended, like the dodge.
                a.rot = a.dodgeHeading
                a.dodgeHeading = undefined
              }
              // Play-lock hysteresis: a bout that ended out of range (a parent
              // that walked off) does not restart at the boundary — only well
              // inside it — so play and follow never alternate per frame.
              if (a.playLock && d < GAMBOL_RANGE * 0.6) a.playLock = undefined
              if (!a.playLock && d > GAMBOL_RANGE) a.playLock = true
              // The bank hold, decided before play at ANY distance: water
              // between the calf and a parent standing in a threat ring holds
              // it on its own bank (calfFollowAcrossWater) — a gambol toward
              // that parent would carry it back into the river.
              {
                const threats = bankThreatsFor(sp, true)
                a.waterHold =
                  threats.length > 0 &&
                  calfFollowAcrossWater(keep.x, keep.z, threats) === 'hold' &&
                  waterBetween(a.x, a.z, keep.x, keep.z, terrainTypeAtWorld)
                    ? true
                    : undefined
              }
              // Grief silences the play (point 369): for the whole mourning
              // window the calf does not break into a gambol bout — the picture
              // that used to say nothing had happened.
              const canPlay = calfMayPlay(
                !lionActive && !a.playLock && !a.waterHold && (CALF_HUNT_SPECIES as readonly string[]).includes(sp),
                a,
              )
              const bout = canPlay ? gambolState(t, a.phase, GAMBOL_PERIOD, GAMBOL_ACTIVE) : null
              // The drying waterhole (design.md §19.8, point 123): a bout that
              // ENDS at a lake bank whose season has dried to mud may stick the
              // calf — one roll per bout, hashed from the calf's phase and the
              // bout cycle so it is deterministic per (calf, bout).
              if (!bout && a.bouted) {
                a.bouted = undefined
                const bw = balance.waterDrama
                const llm = worldToLatLon(a.x, a.z)
                const bankD = lakeDistance(llm.lat, llm.lon, 0.2)
                const cycle = Math.floor(t / GAMBOL_PERIOD)
                const roll = Math.abs(Math.sin(a.phase * 127.1 + cycle * 311.7)) % 1
                if (
                  mireRoll(bankD, 0.06, CURRENT_WEATHER.wetness, bw.mireDrynessThreshold, bw.mireChancePerBout, roll)
                ) {
                  a.mired = 0
                  a.hop = undefined
                }
              }
              if (bout) {
                a.bouted = true
                // Playful gambolling (design.md §19): scampering hops around the
                // parent, LEASHED — a homeward pull grows toward the range edge
                // so the scamper orbits the parent instead of crossing the
                // boundary (crossing switched play/follow per frame: trembling).
                // The step is real, so a bout at the shore can still carry the
                // calf into the water — the accident the rescue drama hangs on.
                const heading = bout.heading + (a.boutDetour ?? 0)
                const [sx, sz] = leashedGambolDir(heading, toX, toZ, d, GAMBOL_RANGE)
                const beforeX = a.x
                const beforeZ = a.z
                a.x += sx * GAMBOL_SPEED * dt
                a.z += sz * GAMBOL_SPEED * dt
                const llp = worldToLatLon(a.x, a.z)
                const terp = sampleTerrain(llp.lat, llp.lon, seed)
                if (terp.type === 'water') {
                  // Hopped off the bank: remember the entry for the rescue.
                  a.rescueEntry = { x: beforeX, z: beforeZ }
                } else if (terp.type === 'ocean' || terp.height <= 0.02) {
                  // Never gambol into the open sea: bend the rest of the bout
                  // along the bank instead of vibrating in place against it.
                  a.x = beforeX
                  a.z = beforeZ
                  a.boutDetour = ((a.boutDetour ?? 0) + Math.PI / 2) % (Math.PI * 2)
                } else {
                  a.y = Math.max(0.02, terp.height)
                }
                a.hop = bout.hop
                px = a.x
                pz = a.z
                bodyY = a.y + bout.hop * 0.35
                // Face the actual step, not the raw bout heading; a radially
                // pinned calf ([0,0] step) keeps its facing instead of snapping.
                if (Math.hypot(sx, sz) > 0.05) yaw = Math.atan2(sx, sz)
                else yaw = a.face ?? a.rot
                pitch = 0
              } else if (d > YOUNG_FOLLOW_RADIUS) {
                a.hop = undefined
                a.boutDetour = undefined
                const fx = a.x + (toX / d) * YOUNG_FOLLOW_SPEED * dt
                const fz = a.z + (toZ / d) * YOUNG_FOLLOW_SPEED * dt
                // Water between the calf and the one it keeps to (the water-edge
                // flee fix): it swims across (§19.5 — a juvenile returning to its
                // parent crosses on the flight's freedom), never walks in as a
                // §19.8 fall-in; while the parent stands inside a ring the calf
                // fled across the water it holds its own bank instead.
                const wetHere = terrainTypeAtWorld(a.x, a.z) === 'water'
                const wetAhead = terrainTypeAtWorld(fx, fz) === 'water'
                const across = wetHere || wetAhead ? calfFollowAcrossWater(keep.x, keep.z, bankThreatsFor(sp, true)) : null
                if (across === null) {
                  a.x = fx
                  a.z = fz
                } else if (across === 'swim') {
                  // The far bank on the line to the parent, probed from the water.
                  const far = crossingTarget(
                    wetHere ? a.x : fx, wetHere ? a.z : fz, Math.atan2(toX, toZ),
                    CROSS_SWIM_SPEED * balance.waterCross.resolveSeconds, terrainTypeAtWorld, 0.5,
                  )
                  const bank = far ?? (wetHere ? swimOutBank(a, sp) : null)
                  if (bank) a.crossing = { tx: bank.tx, tz: bank.tz, time: 0 }
                } else if (wetHere) {
                  const bank = swimOutBank(a, sp)
                  if (bank) a.crossing = { tx: bank.tx, tz: bank.tz, time: 0 }
                }
                bodyY = a.y // resync off any drink slide (see the kick branch); the ground-follow refines it on land
                { // ground-follow (point 203(A)) — THE main calf mover: every
                  // background calf tails its drifting parent through this step,
                  // and without the height update they sank into every slope
                  // (the tripwire's persistent young=true burials).
                  const gfl = worldToLatLon(a.x, a.z)
                  const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
                  if (gft.type !== 'water' && gft.type !== 'ocean') bodyY = a.y = groundedBodyY(gft.height)
                }
                px = a.x
                pz = a.z
                yaw = Math.atan2(toX, toZ)
              } else {
                a.hop = undefined
                a.boutDetour = undefined
                // At a living parent it nurses; at the spot its parent fell it
                // holds the §19.8 vigil's lowered head instead (point 369).
                pitch = keep === a.mournAt ? -0.15 : -0.22
              }
            }
            familyHeld = true
          } else if (a.child && !a.child.dead && LION_STATE.mode !== 'chase') {
            // No active chase: clear the guard's closest-approach memory so the
            // NEXT hunt starts fresh (a stale low min would mute the guard).
            if (a.guardMinD !== undefined) a.guardMinD = undefined
          } else if (a.child && !a.child.dead && LION_STATE.mode === 'chase') {
            // A parent guards its calf only against a HUNTING (chasing) lion that
            // comes near — not a lion FEEDING on other prey nearby (point 118): a
            // feeder is no approaching threat, and treating it as one made the
            // parent orbit the feeding lion forever (calf never hunted, so never
            // caught or saved). When the lion only feeds, this branch is skipped
            // and the family flees it below like any other prey. The station is
            // the same living-shield point as the chase shield (blockHeading with
            // GUARD_STANDOFF), whose hold-zone stops the parent re-chasing every
            // micro-move of the lion (the old per-frame retarget oscillated).
            const calf = a.child
            // Release-on-recede (point 191): the passive radius gate kept the
            // parent stationed lion-side while the hunt merely PASSED — and the
            // calf follows its parent, so the pair leapfrogged after the hunter
            // to the kill. Guard only while the lion CLOSES on this calf.
            const gd = Math.hypot(LION_STATE.lx - calf.x, LION_STATE.lz - calf.z)
            const eng = guardEngagement(gd, a.guardMinD ?? null, GUARD_RADIUS)
            a.guardMinD = eng.minSeen ?? undefined
            if (eng.engaged) {
              // Resync off any drink slide (point 565): the guard renders at the
              // sim spot, and a parent that stood on station kept the low bank
              // height of this frame's drink slide — buried inland under its own
              // ground, the drink=true child=true firing of the anchoring tripwire.
              bodyY = a.y
              const h = blockHeading(a.x, a.z, calf.x, calf.z, LION_STATE.lx, LION_STATE.lz, GUARD_STANDOFF)
              if (h !== null) {
                a.x += Math.sin(h) * RESCUE_SPEED * dt
                a.z += Math.cos(h) * RESCUE_SPEED * dt
                { // ground-follow (point 203(A)): a mover carries its own standing height
                  const gfl = worldToLatLon(a.x, a.z)
                  const gft = sampleTerrain(gfl.lat, gfl.lon, seed)
                  if (gft.type !== 'water' && gft.type !== 'ocean') bodyY = a.y = groundedBodyY(gft.height)
                }
                yaw = h
              } else {
                yaw = Math.atan2(LION_STATE.lx - a.x, LION_STATE.lz - a.z) // on station: face it down
              }
              px = a.x
              pz = a.z
              pitch = 0
              familyHeld = true
            }
          }
        }
        // Every drama/play/follow/guard behaviour moves deliberately: the idle
        // shuffle fades out for them (blended below, never switched).
        if (familyHeld) wobTarget = 0
        // Grazing dips on the open grassland.
        if (pitch === 0 && (sp === 'zebra' || sp === 'antelope' || sp === 'wildebeest' || sp === 'warthog')) {
          const g = Math.sin(t * 0.35 + a.phase * 3)
          if (g > 0.65) pitch = (g - 0.65) * 0.9
        }
        // Prey flees from an active predator (design.md §19): it runs away
        // smoothly, accumulating into its own position, so it never teleports
        // when the hunt begins or snaps back when it ends.
        let fleeingLion = false // set once the flee actually fires this frame
        if (!familyHeld && lionActive && FLEES_LION[sp] && sp !== 'elephant' && a.dying?.stage !== 'down') {
          const dx = a.x - LION_STATE.lx
          const dz = a.z - LION_STATE.lz
          const d = Math.hypot(dx, dz)
          if (d < FLEE_RADIUS && d > 0.01) {
            fleeingLion = true
            const urgency = (FLEE_RADIUS - d) / FLEE_RADIUS
            // Unrestricted flight (point 312): a river or lake in the escape
            // line is swum, not skirted — predators do not follow into the
            // deep; only the ocean edge deflects the step along the shore.
            const fleeH = Math.atan2(dx, dz)
            const fleeStep = fleeMove(a, fleeH, FLEE_SPEED * urgency)
            bodyY = a.y
            px = a.x
            pz = a.z
            wobTarget = 0.3
            yaw = fleeStep.moved ? fleeStep.heading : fleeH // face the escape line
            pitch = 0
          }
        }
        // Dodge an approaching elephant, but only at the last moment (design.md
        // §19): the prey darts away just before it is reached and a touch
        // slower than the herd, so a head-on elephant still catches some. Flee
        // the summed repulsion of ALL nearby elephants (not just the nearest)
        // and turn toward it at a bounded rate, so the facing never flip-flops
        // ~90° between two flanking herd-mates (no oscillation, design.md §19).
        // The SAME block also carries the player shyness (design.md §19): a
        // weak/prey adult — or an orphaned juvenile that fell out of the family
        // branch — flees the traveller through the identical held heading
        // (fleesFromPlayer gates who; elephants are excluded from the whole
        // block). Both threats feed ONE dodgeHeading;
        // the close-range elephant dart takes strict priority (an equal-weight
        // blend of two opposing headings would have a cancellation point — the
        // exact degeneracy the leash damping teaches to avoid), and the
        // capped turnToward smooths any hand-over between the two sources.
        if (
          !familyHeld && sp !== 'elephant' && sp !== 'flamingo' &&
          (FLEES_LION[sp] || fleesFromPlayer(sp, !!a.young, balance.parentDefense.preyWeapon))
        ) {
          // Hysteresis: once dodging, only disengage well past the trigger
          // ring — a tailing elephant (or the traveller) cannot flap the dodge
          // on and off at the ring.
          const engaged = a.dodgeHeading !== undefined
          const ring = engaged ? PREY_PANIC_RADIUS * PREY_PANIC_EXIT : PREY_PANIC_RADIUS
          const shyRing = engaged ? PLAYER_SHY_RADIUS * PREY_PANIC_EXIT : PLAYER_SHY_RADIUS
          // THE arbitration point (point 252): family-held dramas never get
          // here; resolveFleeTarget then ranks the elephant dart first, and a
          // drama or predator flee (the block above, fed in as
          // drama.isHunted) silences the player-shy flee. A prey actively
          // fleeing the lion or the hunt's designated victim keeps fleeing
          // the LION, not the traveller — so the hunt/drama always resolves
          // rather than stalling when the player wanders near — while the
          // elephant dart stays live even then. The drink exemption is
          // NARROWED (point 247): staged §19.16 bank victims and adult
          // drinkers keep their stand/errand, a plain drinking juvenile
          // bolts. Both sources feed ONE dodgeHeading under the capped
          // turnToward, so a hand-over between them turns smoothly and never
          // flip-flops (the point-237 steady-escape rule ACROSS sources).
          const pick = resolveFleeTarget(
            a.x,
            a.z,
            {
              species: sp,
              isJuvenile: !!a.young,
              preyWeapon: balance.parentDefense.preyWeapon,
              drama: dramaStateOf(a, fleeingLion),
              drinking: a.drink !== undefined,
              stagedBankVictim: stagedBankVictim(a),
            },
            // A downed dying elder can no longer dart (design.md §19.18).
            FLEES_LION[sp] && a.dying?.stage !== 'down' ? elephantPos : [],
            playerThreat,
            ring,
            shyRing,
          )
          if (pick !== null) {
            // Steady escape for a JUVENILE (point 237): a calf ringed by a herd
            // sees the summed-repulsion pick flip ~180° between two comparably-
            // good escapes frame to frame; committing to the held heading until
            // a fresh pick diverges past FLEE_COMMIT_MARGIN keeps ONE direction
            // (the escapeCorridorHeading/calfFleeStep sticky-corridor discipline),
            // while the capped turnToward still smooths a genuine switch. Adults
            // already read steady off the summed pick, so the commit is calf-only.
            const fleeTarget = a.young
              ? committedFleeHeading(a.dodgeHeading, pick.heading, FLEE_COMMIT_MARGIN)
              : pick.heading
            a.dodgeHeading =
              a.dodgeHeading === undefined ? pick.heading : turnToward(a.dodgeHeading, fleeTarget, PREY_DODGE_TURN * dt)
            // The elephant dart stays deliberately slower than the herd (the
            // trample must remain possible); a pure player flight runs.
            const spd = pick.source === 'elephant' ? PREY_PANIC_SPEED : PLAYER_SHY_SPEED
            // Unrestricted flight (point 312): the dart and the shy flight go
            // INTO a river or lake in their way and swim it — the herd does
            // not follow into the deep; only the ocean edge deflects. (The
            // flamingo wader flies off in its own block below, §19.19.)
            fleeMove(a, a.dodgeHeading, spd)
            bodyY = a.y
            px = a.x
            pz = a.z
            wobTarget = 0
            yaw = a.dodgeHeading
            pitch = 0
          } else if (a.dodgeHeading !== undefined) {
            // Disengaged: keep facing where the dart ended instead of turning
            // back to the pre-flight orientation (design.md §19).
            a.rot = a.dodgeHeading
            a.dodgeHeading = undefined
          }
        }
        // Birds fly off (design.md §19.19; research PART B1): the flamingo takes
        // off before the traveller (the player-shy ring), a ground predator or
        // an elephant (the take-off trigger). Its running take-off is the
        // vulnerable window — still on the ground, still reachable; once
        // airborne it climbs away out of every ground hunter's reach, and after
        // the threat is gone it settles — blended, never a pop.
        if (sp === 'flamingo' && !familyHeld && birdEscapeMode(sp, !!a.young) === 'running') {
          const bf = balance.birdFlight
          let dGround = Infinity
          let dPred = Infinity
          let predX = 0
          let predZ = 0
          for (const [gx, gz] of groundPredatorPos) {
            const d = Math.hypot(gx - a.x, gz - a.z)
            if (d < dPred) {
              dPred = d
              predX = gx
              predZ = gz
            }
          }
          dGround = dPred
          for (const [ex, ez] of elephantPos) dGround = Math.min(dGround, Math.hypot(ex - a.x, ez - a.z))
          // Surprised late (research B1): a ground predator ON a bird still on
          // the ground or in its take-off run takes it; an airborne one is safe.
          if (groundPredatorCanReach(a.air, dPred, bf.groundCatchReach)) {
            a.air = undefined
            takeAnimal(a, 'predator', { x: predX, z: predZ }, { stain: true })
            i--
            continue
          }
          const engaged = a.air !== undefined
          const shyRing = engaged ? PLAYER_SHY_RADIUS * PREY_PANIC_EXIT : PLAYER_SHY_RADIUS
          const trigger = engaged ? bf.takeoffTrigger * PREY_PANIC_EXIT : bf.takeoffTrigger
          const dPlayer = Math.hypot(pos.x - a.x, pos.z - a.z)
          const threatened = dGround < trigger || dPlayer < shyRing
          a.air = birdAirStep(a.air, threatened, dt, {
            takeoffSeconds: bf.runningTakeoffSeconds,
            settleSeconds: bf.settleSeconds,
            climbRate: BIRD_CLIMB_RATE,
            descendRate: BIRD_DESCEND_RATE,
          })
          if (a.air !== undefined) {
            const away = fleeHeading(a.x, a.z, [...groundPredatorPos, ...elephantPos, ...playerThreat], Math.max(trigger, shyRing) * 1.5)
            if (away !== null) a.dodgeHeading = a.dodgeHeading === undefined ? away : turnToward(a.dodgeHeading, away, PREY_DODGE_TURN * dt)
            if (a.dodgeHeading === undefined) a.dodgeHeading = a.rot
            const spd = a.air.phase === 'takeoff' ? bf.takeoffRunSpeed : bf.flightSpeed * Math.max(0.3, a.air.lift)
            fleeMove(a, a.dodgeHeading, spd, true)
            bodyY = a.y + a.air.lift * BIRD_FLY_LIFT
            px = a.x
            pz = a.z
            wobTarget = 0
            yaw = a.dodgeHeading
            pitch = 0
          } else if (a.dodgeHeading !== undefined) {
            a.rot = a.dodgeHeading
            a.dodgeHeading = undefined
          }
        }
        // Dying of old age (design.md §19.18): a failing elder hangs its head
        // and faces its slow drift; a downed one rolls onto its side and lies
        // there, breathing, while the flock gathers over it.
        // A drama that took the dying animal over (dyingSuspended) owns its
        // pose and position: the caught, swept or burning animal is drawn by it.
        let roll = 0
        if (a.dying !== undefined && !dyingSuspended(a, a === LION_STATE.victim)) {
          wobTarget = 0
          px = a.x
          pz = a.z
          const dy = a.dying
          if (dy.stage === 'down' && dy.downSince !== undefined) {
            yaw = a.face ?? yaw
            pitch = 0
            roll = dyingDownRoll(dy.elapsed - dy.downSince)
            bodyY = groundedBodyY(a.y) + Math.sin(t * 1.4 + a.phase) * 0.012 * a.scale
          } else {
            if (sp !== 'elephant' && dy.heading !== undefined) yaw = dy.heading
            pitch = 0.1
          }
        }
        // The LOGICAL render spot (point 196): the anchoring assert judges the
        // body here, BEFORE the cosmetic shuffle below — for an idle animal
        // that is its anchor, for a drinker the slid bank spot, never the
        // sub-unit shuffle wobble (which on a slope would sample ~0.9 higher
        // ground and false-fire a burial the player never sees).
        const anchorX = px
        const anchorZ = pz
        // Apply the blended idle-shuffle offset (never a hard on/off switch:
        // the amplitude fades between the behaviours' targets over ~0.4 s).
        if (sp !== 'elephant') {
          const cur = a.wobAmp ?? wobTarget
          const amp = cur + (wobTarget - cur) * Math.min(1, dt * 2.5)
          a.wobAmp = amp
          px += wob * amp
          pz += Math.cos(t * 0.2 + a.phase) * amp
        }
        // Under an elephant: trampled, stays dead on the ground. Checked on
        // the SIM position — the idle-shuffle render offset is cosmetic and
        // must never carry an animal under a trample. (Dead animals never reach
        // here: the loop head renders them and continues.)
        // An airborne bird is out of the elephant's reach (design.md §19.19).
        if (sp !== 'elephant' && !isAirborne(a.air)) {
          for (let ei = 0; ei < elephantPos.length; ei++) {
            const [ex, ez] = elephantPos[ei]
            const [evx, evz] = elephantVel[ei]
            // A trample kills only when the elephant is MOVING toward the
            // animal (point 259): a standing elephant a grazer bumps into, or
            // a hit from behind its heading of travel, leaves it unharmed —
            // the §19.5 body-separation parts that overlap instead. Only an
            // elephant driving into/over the animal crushes it.
            if (elephantWouldTrample(evx, evz, ex, ez, a.x, a.z, TRAMPLE_RADIUS)) {
              a.dead = true
              recordDeathCause(a, 'trample')
              if (import.meta.env.DEV) assertVisibleDeath(a, actorDistance(a, { x: ex, z: ez }), sp)
              pushStain(a.x, a.z)
              // A trampled CALF takes its parent with it (design.md §19): the
              // parent throws itself before the elephant's feet and is
              // trampled by this same check on arrival. Grief, not a rescue —
              // mirrors the waterfall plunge, where nobody is saved either.
              const par = a.parent
              if (a.young && par && !par.dead) {
                par.trampleTo = { x: ex, z: ez }
                par.grief = TRAMPLE_GRIEF_SECONDS
                par.child = undefined
                a.parent = undefined
              }
              break
            }
          }
          // The trample crunch (design.md §19.1/§19.5, point 260): one short
          // CRACK/CRUNCH at the victim's world position the frame it is crushed
          // — the ordinary trample above AND the parent grief-trample (the
          // charging parent is trampled by this same check on arrival). An EDGE,
          // not a level: gated on the alive->dead transition so it fires exactly
          // once per kill and never per frame while the carcass lies here (a
          // carcass never re-enters this scan). Positional —
          // the shared §19.1 proximity fade makes a near trample loud, a far one
          // faint (via the single ambience volume, one audio path).
          if (trampleCrunchFires(false, !!a.dead)) {
            playTrampleCrunch(Math.hypot(a.x - pos.x, a.z - pos.z))
          }
          if (a.dead) {
            i-- // re-render this animal in its dead pose immediately
            continue
          }
        }
        // Steer the persistent facing toward this frame's desired heading —
        // a behaviour change turns the body at FACE_TURN (design.md §19),
        // except the branches that set a.face directly (the shield run, the
        // clash pose). The deliberate fast wiggles (a caught calf's thrash, the
        // in-water struggle) pass through unfiltered, and any directional behavior
        // updates the resting orientation so ending it never yanks the animal
        // back toward its spawn-time facing.
        const thrashing =
          (a.caught !== undefined && a.caught > 0) ||
          (a.inWater !== undefined && !a.rescued) ||
          a.mired !== undefined
        const face = thrashing ? yaw : turnToward(a.face ?? yaw, yaw, FACE_TURN * dt)
        a.face = face
        // A crocodile mid-ambush owns its own facing (points 257/383): the burst,
        // the haul and the feeding hold all set `a.rot` in the sim, and the feed
        // pose's death-roll is a RELATIVE overlay on it. Writing the rendered
        // facing back would feed that overlay in frame after frame — the point-257
        // accumulation — and since the catch is placed AT the jaws, the wrench
        // would swing the pair over the shoreline: measured, ~12 % of a feed's
        // frames had one of the two on land.
        const crocOwnsFacing = sp === 'crocodile' && a.lunge !== undefined
        if (sp !== 'elephant' && !thrashing && !crocOwnsFacing && yaw !== idleYaw) a.rot = face
        // The walk (work-order 414): the stride advances with the ground the
        // LOGICAL spot covered (anchor, before the cosmetic shuffle wobble, so a
        // grazing animal stands rather than walking on the spot) — never with
        // the clock. Calves have no rig of their own and keep
        // the merged body; elders take the body-lift cue on the adult rig.
        let legPhase: number | undefined
        if (gaitPool) {
          const canStep = !thrashing && !a.dying && a.inWater === undefined && !isAirborne(a.air)
          const gp = advanceHerdGait(a, anchorX, anchorZ, a.scale, gaitPool.cadence, dt, canStep)
          const band = a.young ? 'none' : herdGaitBand(Math.hypot(px - pos.x, pz - pos.z), herdWalkOn)
          if (band !== 'none') {
            bodyY += herdBodyLift(gp, gaitPool.legLength, a.scale)
            if (band === 'articulated' && !a.elderly) legPhase = gp
          }
        }
        vpos.set(px, bodyY, pz)
        if (pitch !== 0 || roll !== 0) {
          euler.set(pitch, face, roll, 'YXZ')
          quat.setFromEuler(euler)
        } else {
          quat.setFromAxisAngle(up, face)
        }
        vscl.setScalar(a.scale)
        mtx.compose(vpos, quat, vscl)
        // ANCHORING invariant (point 203(A), throttled ~1/13): the rendered
        // body must neither sink under its own ground nor float high over it.
        // Water occupants (dramas, crossings, the §19.16 crocodile, waders)
        // ride the water rules instead and are skipped. Tolerances are generous
        // — this is a tripwire for the buried/floating CLASS (187/190/202/185),
        // not a pixel gate; a violation fails any suite via the assert channel.
        // (Judged at the logical render spot anchorX/anchorZ — px/pz before
        // the cosmetic shuffle: the drink slide renders away from the anchor
        // and — since point 196 — carries the bank target's own height, so
        // drinkers are asserted like everyone else; bathers are excluded
        // outright (!a.bathe). The
        // drama locks mirror the WATER-SWEEP's exemptions exactly: those
        // animals are never re-anchored there, so asserting them would flag
        // the dramas' own scripted poses, not a real burial.)
        if ((aIdx + ASSERT_TICK) % 13 === 0 && a.grounded === true && sp !== 'crocodile' && sp !== 'flamingo' &&
            a.crossing === undefined && a.inWater === undefined && a.caught === undefined && a.mired === undefined &&
            !a.bathe && !a.vigil && !a.rescued && !a.plungeTo && !a.trampleTo &&
            a.fireTrapped === undefined && LION_STATE.victim !== a) {
          // A bather wades a step past the bank and sits chest-deep in the
          // shallow (point 196) — a water occupant like the drama poses, below
          // the bank ground the assert would sample. The head-dip drinker
          // (feet on the bank, !a.bathe) stays policed.
          const gll = worldToLatLon(anchorX, anchorZ)
          const gt = sampleTerrain(gll.lat, gll.lon, seed)
          if (gt.type !== 'water' && gt.type !== 'ocean') {
            const ground = Math.max(0, gt.height)
            const buried = bodyY < ground - 0.75 * a.scale
            const floating = bodyY > ground + 2.5 * a.scale
            // Two-strike tolerance (point 200): a one-FRAME anchoring transient
            // at a state transition (spawn, drink-cycle start, shore-seed) is
            // imperceptible at 60 fps but the per-frame sample catches it — fire
            // only when the SAME animal violates on 2+ consecutive assert-visits
            // (~13 frames apart), so a persistent float still fails loudly while
            // a single-frame transition does not (kept the closing 3x flake-free).
            a.floatStrike = buried || floating ? (a.floatStrike ?? 0) + 1 : 0
            const persistent = a.floatStrike >= 2
            devAssert(
              !(persistent && buried),
              'animal-buried',
              () =>
                `${sp} bodyY=${bodyY.toFixed(2)} ground=${ground.toFixed(2)} y=${a.y.toFixed(2)} ` +
                `young=${!!a.young} bathe=${!!a.bathe} drink=${!!a.drink} dodge=${a.dodgeHeading !== undefined} hop=${a.hop !== undefined} ` +
                `chunk=${a.chunk ?? 'none'} shoreSeed=${!!a.shoreSeed} parent=${!!a.parent} child=${!!a.child} ` +
                `dPlayer=${Math.hypot(a.x - pos.x, a.z - pos.z).toFixed(0)}`,
            )
            devAssert(!(persistent && floating), 'animal-floating', () => `${sp} bodyY=${bodyY.toFixed(2)} ground=${ground.toFixed(2)}`)
          }
        }
        if (offscreenInterval > 1) {
          a.heldPose ??= new Float32Array(16)
          mtx.toArray(a.heldPose)
          a.heldPoseFrame = drawFrame
        }
        write(a, legPhase)
      }
      mesh.count = aIdx
      // An empty pool still costs a draw per pass and cascade (point 1524).
      mesh.visible = aIdx > 0
      mesh.instanceMatrix.needsUpdate = true
      if (sp === 'crocodile') {
        // The strike mesh (point 274): whatever diverted out of the hidden pool.
        pool.crocStrike.count = sIdx
        pool.crocStrike.visible = sIdx > 0
        pool.crocStrike.instanceMatrix.needsUpdate = true
      }
      if (gaitPool) {
        gaitPool.body.count = gIdx
        gaitPool.body.visible = gIdx > 0
        gaitPool.body.instanceMatrix.needsUpdate = true
        for (const leg of gaitPool.legs) {
          leg.count = gIdx
          leg.visible = gIdx > 0
          leg.instanceMatrix.needsUpdate = true
        }
      }
      if (calfMesh) {
        calfMesh.count = cIdx
        calfMesh.visible = cIdx > 0
        calfMesh.instanceMatrix.needsUpdate = true
      }
      if (elderMesh) {
        elderMesh.count = oIdx
        elderMesh.visible = oIdx > 0
        elderMesh.instanceMatrix.needsUpdate = true
      }
    }

    // Blood stains under kills of every kind (design.md §19.5, point 267): the
    // ground itself is tinted red over the patch, so it hugs the relief and
    // nothing can poke through it. <Herds> owns the upload for BOTH sources —
    // its own kill/trample stains and the scripted hunt's — since the terrain
    // material reads one shared set of slots.
    const patches = stainUpload.current
    patches.length = 0
    for (const st of stains.current) patches.push(st)
    if (HUNT_STAIN.active) patches.push(HUNT_STAIN)
    // Size and outline swing come from the balance config each frame (point
    // 323), so a debug edit reshapes the patches already on the ground.
    setGroundStains(patches, pos.x, pos.z, balance.bloodStain)

    // Remove carcasses a scavenger has fully consumed, and cull any left beyond
    // the despawn ring: an unseen carcass the flocks have not finished is
    // dropped silently rather than lingering forever (this bounds the herd
    // arrays — otherwise trample kills accumulate without limit and eventually
    // stall the frame loop).
    for (const sp of SPECIES) {
      const list = herds[sp]
      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i]
        if (!a.dead) continue
        const consumed = a.dissolve !== undefined && a.dissolve <= 0
        const farOffScreen = Math.hypot(a.x - pos.x, a.z - pos.z) > despawnR
        if (consumed || farOffScreen) {
          a.gone = true // releases a scavenger flight bound to this carcass
          severFamilyLinks(a) // no survivor holds a removed animal (point 341)
          list.splice(i, 1)
        }
      }
    }

    // Point 319 as in-game invariants (dev only), so every session detects the
    // reported picture: (1) a carcass whose dissolve went down since the last
    // check, that is not sinking and that no feeder worked meanwhile, is
    // shrinking with no visible actor; (2) a crocodile victim is struggling in
    // a live crocodile's hold, sinking, or alive — never detached.
    if (import.meta.env.DEV) {
      const lunges = herds.crocodile.filter((c) => !c.dead && c.lunge).map((c) => c.lunge)
      for (const sp of SPECIES) {
        for (const a of herds[sp]) {
          if (a.dead) {
            // Every body names what killed it (point 326): a death path that
            // forgets its cause reports itself here, whatever drama it is.
            devAssert(
              a.deathCause !== undefined,
              'death-without-visible-cause',
              () => `${sp} at ${a.x.toFixed(1)},${a.z.toFixed(1)} lies dead with no recorded cause`,
            )
            const prev = SHRINK_PREV.get(a)
            devAssert(
              !carcassShrinkUnfed(prev, a.dissolve, isSinkingBody(a), SHRINK_FED.has(a)),
              'carcass-shrink-has-feeder',
              () => `${sp} at ${a.x.toFixed(1)},${a.z.toFixed(1)} dissolve ${prev?.toFixed(2)} -> ${a.dissolve?.toFixed(2)}`,
            )
            if (a.dissolve !== undefined) SHRINK_PREV.set(a, a.dissolve)
          }
          if (a.caughtBy === 'crocodile') {
            const held = lunges.some((l) => lungeHolds(l, a))
            devAssert(
              crocVictimState(a, held) !== 'detached',
              'croc-victim-detached',
              () => `${sp} at ${a.x.toFixed(1)},${a.z.toFixed(1)} dead ${a.dead === true} caught ${a.caught?.toFixed(2)} inWater ${a.inWater !== undefined}`,
            )
          }
        }
      }
      SHRINK_FED.clear()
    }
  })

  return (
    <>
      {SPECIES.map((sp) => (
        <primitive key={sp} object={pool.adult[sp]} dispose={null} />
      ))}
      {RIGGED_HERD_SPECIES.map((sp) => (
        <group key={`${sp}-gait`}>
          <primitive object={pool.gait[sp].body} dispose={null} />
          {pool.gait[sp].legs.map((leg, k) => (
            <primitive key={k} object={leg} dispose={null} />
          ))}
        </group>
      ))}
      {CALF_SPECIES.map((sp) => (
        <primitive key={`${sp}-calf`} object={pool.calf[sp]} dispose={null} />
      ))}
      {ELDER_RENDER_SPECIES.map((sp) => (
        <primitive key={`${sp}-elder`} object={pool.elder[sp]} dispose={null} />
      ))}
      <primitive object={pool.crocStrike} dispose={null} />
      <mesh ref={raptorMesh} material={material} visible={false} frustumCulled={false} dispose={null} />
      <instancedMesh ref={fireFlames} userData={{ diagnosisTrigger: 'grass-fire-flames' }} args={[fireFlameGeo, fireFlameMat, FIRE_FLAME_MAX]} visible={false} frustumCulled={false} renderOrder={3} />
      <instancedMesh ref={fireSmoke} args={[fireSmokeGeo, fireSmokeMat, FIRE_SMOKE_MAX]} visible={false} frustumCulled={false} renderOrder={4} />
      {scavengers.current.map((_, si) => (
        <group
          key={si}
          ref={(el) => {
            scavengeGroups.current[si] = el
          }}
          visible={false}
        >
          {[0, 1, 2].map((i) => (
            <mesh key={i} geometry={vultureGeo} material={material} dispose={null} />
          ))}
        </group>
      ))}
    </>
  )
}

/**
 * The predator hunt (design.md §19): near grazing herds a region-appropriate
 * predator (lion, cheetah, leopard or hyena) occasionally chases one grazer
 * from its food web — or a real herd calf (a victim hunt, incl. the hyena
 * after a lion cub); after the catch it visibly feeds on the carcass —
 * lowered, tearing head movements while the prey shrinks away over a red,
 * spreading stain. Once the carcass is gone the predator leaves a small prey
 * remnant for the scavenger and trots off away from the traveller; a hunt
 * that is driven off, loses its catch or gives up walks off without feeding.
 * The leaving predator despawns beyond the zoom-aware view ring, or after the
 * leave overtime once it is off the rendered frame. Every active predator
 * attacks the player on contact (§14); the lion is the apex (highest fatal
 * risk).
 */
function LionHunt() {
  const seed = useGame((s) => s.seed)
  const lion = useRef<THREE.Group>(null)
  const predatorMesh = useRef<THREE.Mesh>(null)
  const prey = useRef<THREE.Group>(null)
  const preyMesh = useRef<THREE.Mesh>(null)
  // Module-shared state so the herds and vultures can react to the hunt.
  const state = useRef(LION_STATE)

  // Predator/prey meshes swapped per hunt so different hunters roam the
  // plains and take varied game — geometries and material from the module
  // pool (point 96): with the travel scene's dispose={null} a per-mount
  // useMemo would leak a fresh geometry set on every place visit.
  const { predator: predatorGeo, elderPredator: elderPredatorGeo, prey: preyGeo } = getHuntGeos()
  const material = getWildlifeMeshes().material

  // Dev hook for the headless verification (CLAUDE.md §7.2). `stain` is the
  // hunt's ground-tint patch (point 267), not a mesh: active/centre/radius.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__lionHunt = { state: state.current, lion, prey, stain: HUNT_STAIN, predatorMesh }
    return () => {
      delete w.__lionHunt
    }
  }, [])

  // The hunt's own two figures name themselves under Ctrl (design.md §17.8,
  // point 600): the herd source walks ACTIVE_HERDS, and these two are drawn
  // from this component's groups instead — which is why an ATTACKING predator
  // stood unlabelled. Both are named in every phase they are drawn in: the
  // predator through chase, feed and walk-off, the prey as a fleeing animal
  // while the chase runs and as a carcass once the feeding starts.
  useEffect(
    () =>
      registerActorSource((out) => {
        const s = state.current
        pushHuntActor(lion.current, s.predator, PREDATOR_SCALE[s.predator], false, out)
        pushHuntActor(prey.current, s.prey, PREY_SCALE[s.prey], s.mode === 'feed', out)
      }),
    [],
  )

  const FEED_DURATION = 20

  useTimedFrame('wildlife', ({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    const s = state.current
    const pos = useGame.getState().pos
    // The predator leaves the stage — and a strayed chase ends — only well
    // beyond the visible surroundings, however far the zoom reaches (§19).
    const offstageR = VIEW_AT_ZOOM1 * useUi.getState().travelZoom + HUNT_OFFSTAGE_MARGIN
    const terrainAt = (x: number, z: number) => {
      const ll = worldToLatLon(x, z)
      return sampleTerrain(ll.lat, ll.lon, seed).type
    }
    // The seasonal swim pace, the same the herds' flights use (fleeMove).
    const huntSwimPace = (x: number, z: number) => wadeSpeed(CROSS_SWIM_SPEED, flowFactorAtWorld(x, z))

    // Close the distance to the near flank at a walk, including after a
    // defence switches the hunter to the parent's body.
    const approachFeedFlank = () => {
      const flank = feedFlank(s.px, s.pz, s.lx, s.lz, FEED_FLANK_DIST)
      const dx = flank.x - s.lx
      const dz = flank.z - s.lz
      const distance = Math.hypot(dx, dz)
      if (distance < 1e-6) return true
      const pace = swimBrakedPace(HUNT_LEAVE_SPEED, terrainAt(s.lx, s.lz), huntSwimPace(s.lx, s.lz))
      const step = pace * dt
      if (distance <= step) {
        s.lx = flank.x
        s.lz = flank.z
        return true
      }
      s.lionHeading = Math.atan2(dx, dz)
      s.lx += (dx / distance) * step
      s.lz += (dz / distance) * step
      return false
    }
    let atFeedFlank = false

    if (s.mode === 'idle') {
      // Idle clears any stale calf-hunt bookkeeping so a re-armed hunt starts clean.
      s.victim = null
      s.victimHunt = false
      const herds = ACTIVE_HERDS
      // The carcass draws a predator to the vigil-keeper (design.md §19.8,
      // point 121 (f)): the vigil must SUMMON its ending, so the standing
      // sacrifice reliably plays out instead of quietly expiring. POINT 121
      // OWNS THE LION_STATE-CLAIM RULE: the single global hunt is claimed
      // ONLY from idle — this path runs from idle alone, so a running hunt
      // is never clobbered and a draw simply waits for the next idle window.
      // It does, however, PREEMPT the idle cooldown timer below: the
      // post-hunt cooldown (30-60 s) would outlast the vigil window, and the
      // draw is a scripted guarantee, not a hope on the ambient dice.
      // The hunted species (point 124): recorded with the victim pick so the
      // predator is drawn from the food web that actually takes it, and
      // s.prey reports the victim's kind for the region/web fit checks (a
      // lion-cub hunt records no species; its s.prey is a cosmetic pick).
      let victimSpecies: PreyKind | null = null
      let vigilKeeper: Animal | null = null
      // The debug menu's forced hunt (design.md §21.3, point 258): consumed
      // here, it preempts the cooldown and the ambient dice so the picked
      // drama stages at once — the ordinary paths below are untouched.
      const force = s.force
      s.force = undefined
      if (!force && herds) {
        let bd = CALF_HUNT_SEEK
        for (const csp of CALF_HUNT_SPECIES) {
          for (const k of herds[csp]) {
            if (k.dead || k.caught !== undefined || k.vigil === undefined) continue
            if (!vigilDrawReady(k.vigil.time, balance.vigil.predatorDelay)) continue
            const kd = Math.hypot(k.x - pos.x, k.z - pos.z)
            if (kd < bd) {
              bd = kd
              vigilKeeper = k
              victimSpecies = csp
            }
          }
        }
      }
      if (!vigilKeeper && !force) {
        s.timer -= dt
        if (s.timer > 0) return
      }
      // Sometimes the hunt targets a calf near the PLAYER instead of a generic
      // grazer, so the family drama (struggle → parent charge → sacrifice) plays
      // out on screen rather than far off (design.md §19). Searching around the
      // player — not a random far spawn spot — is what keeps it visible.
      let px: number
      let pz: number
      let ll: { lat: number; lon: number }
      let calf: Animal | null = null
      // A lion cub as the victim (point 145c): the predator is forced to hyena
      // below, and the lioness defends through the shared core — not a
      // food-web pick (a lion is no grazer, so victimSpecies stays null).
      let cubHunt = false
      // The drying waterhole draws the predators (point 123): a MIRED calf
      // in seek range is always the hunt's target — the pair at the last
      // water is genuinely found, not left to the calf-hunt dice.
      if (!vigilKeeper && !force && herds) {
        let bd = CALF_HUNT_SEEK
        for (const csp of CALF_HUNT_SPECIES) {
          for (const c of herds[csp]) {
            if (!c.young || c.dead || c.caught !== undefined || c.mired === undefined || !c.parent || c.parent.dead)
              continue
            if (c.fireTrapped !== undefined) continue // the fire already claims it (point 197)
            if (!regionPreyAt(c.x, c.z).includes(csp)) continue // region fit (point 124)
            const cd = Math.hypot(c.x - pos.x, c.z - pos.z)
            if (cd < bd) {
              bd = cd
              calf = c
              victimSpecies = csp
            }
          }
        }
      }
      if (
        !vigilKeeper && !calf && herds &&
        (force ? force.kind === 'calf' : prefersJuvenilePrey(gameRandom(), balance.family.juvenilePreyBias))
      ) {
        let bd = CALF_HUNT_SEEK
        for (const csp of CALF_HUNT_SPECIES) {
          for (const c of herds[csp]) {
            if (!c.young || c.dead || c.caught !== undefined || c.inWater !== undefined || !c.parent || c.parent.dead)
              continue
            if (c.fireTrapped !== undefined || c.crossing !== undefined) continue // owned by the fire / a crossing (point 197)
            if (!regionPreyAt(c.x, c.z).includes(csp)) continue // region fit (point 124)
            const cd = Math.hypot(c.x - pos.x, c.z - pos.z)
            if (cd < bd) {
              bd = cd
              calf = c
              victimSpecies = csp
            }
          }
        }
      }
      // A hyena hunts a lion cub (design.md §19.8, point 145c). The lion family
      // is outside the food-web prey pools, so it is sought directly here; the
      // lioness (its .parent) defends through the same shared core. Found only
      // when no grazer calf was — the drama is a rare apex-family scene.
      if (
        !vigilKeeper && !calf && herds &&
        (force ? force.kind === 'cub' : prefersJuvenilePrey(gameRandom(), balance.family.juvenilePreyBias))
      ) {
        let bd = CALF_HUNT_SEEK
        for (const c of herds.lion) {
          if (!c.young || c.dead || c.caught !== undefined || !c.parent || c.parent.dead) continue
          const cd = Math.hypot(c.x - pos.x, c.z - pos.z)
          if (cd < bd) {
            bd = cd
            calf = c
            cubHunt = true
          }
        }
      }
      if (vigilKeeper) {
        // The drawn hunt takes the standing keeper itself: the existing
        // victim chase closes on it (it never flees — familyHeld) and the
        // existing catch/caught-countdown kill it; no second kill path.
        px = vigilKeeper.x
        pz = vigilKeeper.z
        ll = worldToLatLon(px, pz)
        s.victim = vigilKeeper
        s.victimHunt = true
      } else if (calf) {
        px = calf.x
        pz = calf.z
        ll = worldToLatLon(px, pz)
        s.victim = calf
        s.victimHunt = true
      } else if (force) {
        // Forced generic hunt (point 258): the debug trigger already located a
        // savanna spot near the traveller, so neither the biome retry nor the
        // off-frame rule applies — the picked drama must fire, not roll again.
        px = force.x
        pz = force.z
        ll = worldToLatLon(px, pz)
      } else {
        // Generic hunt: a random savanna spot beyond the frame (point 195). The
        // spot must be OFF the rendered frame so the scripted prey mesh is never
        // seen popping into existence — the chase then enters view as the camera
        // moves, the way you come across a real hunt.
        const ang = gameRandom() * Math.PI * 2
        const dist = 25 + gameRandom() * 20
        px = pos.x + Math.cos(ang) * dist
        pz = pos.z + Math.sin(ang) * dist
        ll = worldToLatLon(px, pz)
        if (sampleTerrain(ll.lat, ll.lon, seed).type !== 'savanna' || isOnScreen(px, pz)) {
          s.timer = 4
          return
        }
      }
      s.px = px
      s.pz = pz
      // Pick a region-appropriate predator, then prey from its food web that the
      // region actually holds (design.md §19): predator → grazer → grassland.
      // The cast belongs to the region where the hunt BEGINS (point 1063): the
      // chase may carry it across a border, so the start region is kept.
      s.startRegion = regionAt(ll.lat, ll.lon)
      const cast = pickHuntSpecies(s.startRegion, victimSpecies, gameRandom)
      s.predator = cast.predator
      s.prey = cast.prey
      // The lion-cub hunt is always a hyena's (point 145c): the lioness would
      // rout any lighter cat, so only the bold hyena makes the threat read —
      // and it only spawns where hyenas roam. The scripted prey mesh stays
      // hidden through the victim hunt, so s.prey's value is cosmetic here.
      if (cubHunt) s.predator = 'hyena'
      // An ousted old cat male hunts alone (design.md §19.18): ambient hunts
      // roll it on the elderly share; a forced hunt is old only when asked.
      s.elderly = force
        ? force.elderly === true && huntPredatorElderly(s.predator, cubHunt, 0, 1)
        : huntPredatorElderly(s.predator, cubHunt, gameRandom(), balance.elderly.fraction)
      if (predatorMesh.current) {
        const p = s.predator
        predatorMesh.current.geometry = s.elderly && p !== 'hyena' ? elderPredatorGeo[p] : predatorGeo[p]
        predatorMesh.current.scale.setScalar(PREDATOR_SCALE[s.predator])
      }
      if (preyMesh.current) {
        preyMesh.current.geometry = preyGeo[s.prey]
        preyMesh.current.scale.setScalar(PREY_SCALE[s.prey])
      }
      if (vigilKeeper) {
        // The drawn predator arrives by the vulture standard (point 121 (f)):
        // it spawns beyond the zoom-aware view ring — inside the offstage
        // abort ring — and visibly WALKS in to the keeper, never popping
        // into sight or finding the carcass already claimed.
        const spawn = offscreenRingSpawn(
          px, pz,
          VIEW_AT_ZOOM1 * useUi.getState().travelZoom + 2, offstageR - 2, gameRandom(),
          (x, z) => !isOnScreen(x, z),
        )
        s.lx = spawn.x
        s.lz = spawn.z
      } else {
        // The predator spawns OFF the rendered frame and runs in (point 195):
        // the old raw approach put it HUNT_LION_APPROACH from the spot in a
        // random direction, so beside an on-screen calf it popped into view.
        // Nearest off-screen point on a ring out to the abort radius, so the
        // chase still starts as close as the frustum allows.
        const spawn = offscreenRingSpawn(
          px, pz, HUNT_LION_APPROACH, offstageR - 2, gameRandom(), (x, z) => !isOnScreen(x, z),
        )
        s.lx = spawn.x
        s.lz = spawn.z
      }
      s.heading = gameRandom() * Math.PI * 2 // per-hunt weave phase
      s.lionHeading = Math.atan2(s.px - s.lx, s.pz - s.lz)
      s.preyHeading = s.lionHeading
      s.mode = 'chase'
    } else if (s.mode === 'chase') {
      const v = s.victim
      const settling = v && (v.dead || v.caught !== undefined)
      if (v) {
        if (v.gone || (v.dissolve !== undefined && v.dissolve <= 0) || v.caughtBy === 'crocodile' || isSinkingBody(v)) {
          abortChaseIntoLeave(s, pos.x, pos.z)
        } else if (settling) {
          // A trample can kill the calf while the hunter is still far away.
          // Keep the existing hunter on its approach until it reaches the body.
          s.px = v.x
          s.pz = v.z
          atFeedFlank = approachFeedFlank()
          if (atFeedFlank) {
            s.mode = 'feed'
            s.timer = 30
          }
        } else if (v.chaseSwim && chaseSwimEscaped(v.chaseSwim, v.x, v.z, terrainAt)) {
          // Far bank reached (design.md §19.5): the calf swam and stands on
          // land again — it got away across the water and the hunter gives up
          // into the ordinary walk-off. The hunt resolves; nothing re-chases.
          v.chaseSwim = undefined
          lameAfterHunt(v) // the straggler (point 363): the chase broke off
          abortChaseIntoLeave(s, pos.x, pos.z)
        } else {
          s.px = v.x
          s.pz = v.z
        }
      } else {
        // Generic hunt: the prey flees the lion but weaves left and right to try
        // to shake it (design.md §19); the lion pursues with a limited turn rate,
        // so sharp cuts throw it wide, though it is faster and closes in.
        const away = Math.atan2(s.px - s.lx, s.pz - s.lz)
        s.preyHeading = away + Math.sin(t * HUNT_WEAVE_FREQ + s.heading) * HUNT_WEAVE_AMP
        const nx = s.px + Math.sin(s.preyHeading) * HUNT_PREY_SPEED * dt
        const nz = s.pz + Math.cos(s.preyHeading) * HUNT_PREY_SPEED * dt
        // The prey balks at the open sea instead of fleeing into it (design.md
        // §19) — the hunter then takes it at the waterline.
        const nll = worldToLatLon(nx, nz)
        if (sampleTerrain(nll.lat, nll.lon, seed).type !== 'ocean') {
          s.px = nx
          s.pz = nz
        }
      }
      if (s.mode === 'chase' && !settling) {
        const toX = s.px - s.lx
        const toZ = s.pz - s.lz
        const d = Math.hypot(toX, toZ)
        if (v && d < CALF_POUNCE_RADIUS) {
          // Pounce: lunge straight at the calf. The turn-rate limit's minimum
          // circle (~1.9) is wider than the catch distance, so a slow calf could
          // otherwise be orbited forever and never caught.
          s.lionHeading = Math.atan2(toX, toZ)
        } else {
          let dh = Math.atan2(toX, toZ) - s.lionHeading
          while (dh > Math.PI) dh -= Math.PI * 2
          while (dh < -Math.PI) dh += Math.PI * 2
          s.lionHeading += Math.max(-HUNT_LION_TURN * dt, Math.min(HUNT_LION_TURN * dt, dh))
        }
        const lx0 = s.lx
        const lz0 = s.lz
        // The hunter follows into a river/lake at the braked swim pace, as a
        // swimming calf quarry does (design.md §19.5; the generic scripted prey
        // runs unbraked), so the water is a real escape: a close
        // pursuer still catches, a distant one sees it reach the far bank.
        const lionPace = swimBrakedPace(huntPredatorSpeed(), terrainAt(s.lx, s.lz), huntSwimPace(s.lx, s.lz))
        s.lx += Math.sin(s.lionHeading) * lionPace * dt
        s.lz += Math.cos(s.lionHeading) * lionPace * dt
        // SWEPT catch (point 179): test the lion's MOVE SEGMENT against the prey,
        // not the pre-move point distance `d` — a big clamped-dt step or a
        // tangential pass would otherwise carry the lion THROUGH the calf without
        // ever sampling within the catch radius (the user report: it ran through
        // parent and calf and ate nobody).
        if (segPointDist(lx0, lz0, s.lx, s.lz, s.px, s.pz) < (v ? CALF_CATCH_DIST : 0.6)) {
          // Caught: a calf begins its struggle (the herds run the outcome); a
          // generic grazer is felled at once.
          if (v && v.caught === undefined && !v.dead) {
            v.caught = CAUGHT_DURATION
            // A seized vigil-keeper's watch is over (point 121 (f)): clearing
            // the field hands its pose to the caught thrash and lets the kill
            // flock reclaim the calf's remains it was standing off.
            v.vigil = undefined
          }
          s.mode = 'feed'
          s.timer = v ? 30 : FEED_DURATION
        }
      }
      if (s.mode === 'chase' || s.mode === 'feed') {
        // Abort when the hunt strays beyond the visible surroundings — never
        // inside the view, so the animals do not vanish in sight (§19).
        if (Math.hypot(s.lx - pos.x, s.lz - pos.z) > offstageR) {
          s.mode = 'idle'
          s.timer = 10
          s.elderly = false // the stage is empty: no old hunter lingers into the next
        }
      }
    } else if (s.mode === 'feed') {
      const v = s.victim
      if (v) {
        // Feeding on a caught calf (or the parent that sacrificed itself): the
        // herds run the 5s struggle and its resolution, then shrink the carcass
        // via its dissolve timer; keep the predator on the victim and move on once
        // it is consumed (design.md §19).
        s.timer -= dt
        s.px = v.x
        s.pz = v.z
        const herdsNow = ACTIVE_HERDS
        const vIdx = herdsNow ? listIndexOf(SPECIES.map((sp) => herdsNow[sp]), v) : -1
        atFeedFlank = vIdx >= 0 && !v.gone && approachFeedFlank()
        if (v.dead && atFeedFlank) {
          if (v.dissolve === undefined) v.dissolve = CARCASS_DISSOLVE_SECONDS
          v.dissolve -= dt
          if (import.meta.env.DEV) SHRINK_FED.add(v) // the feeding predator is this shrink's actor (point 319)
        }
        // The feed never outlives its carcass (point 453): it ends when the
        // body has left the herds (culled, removed), when it has shrunk to the
        // remnant's size, or on the timer — never feeding over empty ground.
        if (victimFeedEnds(v, vIdx >= 0, s.timer, CARCASS_DISSOLVE_SECONDS, balance.hunt.remnantScale)) {
          // A remnant stays behind only when a kill was actually eaten and its
          // body is still here — a feed that timed out over a rescued calf
          // leaves nothing (§19). The remnant replaces the shrunk body in
          // place: same species, spot and yaw; the body is consumed now.
          if (v.dead && atFeedFlank) {
            v.dissolve = 0
            const remains = spawnRemnant(SPECIES[vIdx], { x: v.x, z: v.z, rot: v.rot, young: v.young }, seed)
            // The vigil follows the remains (point 121 (f)): the keeper's
            // carcass anchor is handed from the consumed victim (dissolve
            // just hit 0 this frame — atomically before any gone-check can
            // observe it) to the scrap the predator leaves, otherwise the
            // vigil ended ~9 s in, long before the next idle window could
            // draw a predator. The remains persist under the keeper because
            // the flock may not land while it stands (§19.6 gate), so the
            // (e) resolve rule is unchanged: remains gone or window over.
            const keeperHerds = ACTIVE_HERDS
            if (remains && keeperHerds) handVigilToRemains(CALF_HUNT_SPECIES.map((csp) => keeperHerds[csp]), v, remains)
          }
          s.mode = 'leave'
          s.heading = leaveHeading(s.px, s.pz, pos.x, pos.z)
          s.leaveHeading = undefined // fresh corridor pick per leave (point 188)
          s.leaveT = 0
          s.victim = null
        }
      } else {
        atFeedFlank = approachFeedFlank()
        s.timer -= dt
        if (genericFeedEnds(s.timer)) {
          // Carcass eaten down to the scrap: the lion moves on and the remnant
          // takes over in place, at the carcass's final size and yaw (§19).
          spawnRemnant(s.prey, { x: s.px, z: s.pz, rot: Math.atan2(s.px - s.lx, s.pz - s.lz) }, seed)
          s.mode = 'leave'
          s.heading = leaveHeading(s.px, s.pz, pos.x, pos.z)
          s.leaveHeading = undefined // fresh corridor pick per leave (point 188)
          s.leaveT = 0 // reset the overtime clock — the victim branch does too
        }
      }
    } else {
      // Moving on: trot straight away from the traveller and leave the stage
      // only well beyond the visible surroundings (zoom-aware) — the predator
      // never despawns in sight (design.md §19). The walk-off obeys the same
      // land constraint as every animal: at a coast it deflects along the
      // shoreline instead of trotting into the open ocean (point 83).
      // The escape course always strives AWAY FROM THE TRAVELLER; the coast
      // deflection applies per STEP only. A persisted deflected heading let a
      // shoreline hold the predator tangentially inside the view ring
      // forever.
      const oceanAt = (nx: number, nz: number) => {
        const ll = worldToLatLon(nx, nz)
        return sampleTerrain(ll.lat, ll.lon, seed).type === 'ocean'
      }
      // Sticky escape corridor (point 188): the every-frame radial re-aim
      // shuttled the predator at a coast pocket — the radial points seaward,
      // the per-step deflection along the beach, and the turn cap dragged the
      // course back each frame. Pick the heading with the longest clear LAND
      // corridor (outward-biased) and HOLD it; re-derive only when the held
      // corridor closes just ahead.
      const radial = leaveHeading(s.lx, s.lz, pos.x, pos.z)
      const aheadBlocked = (h: number, d: number) => oceanAt(s.lx + Math.sin(h) * d, s.lz + Math.cos(h) * d)
      if (s.leaveHeading === undefined || aheadBlocked(s.leaveHeading, 1.2) || aheadBlocked(s.leaveHeading, 2.4)) {
        s.leaveHeading = escapeCorridorHeading(s.lx, s.lz, radial, oceanAt)
      }
      s.heading = turnToward(s.heading, s.leaveHeading, 1.8 * dt)
      if (oceanAt(s.lx, s.lz)) {
        // Standing IN water (a stale or scripted mishap): wade toward the
        // nearest dry probe first; the land rule takes over on the shore.
        for (let k = 0; k < 12; k++) {
          const h = s.heading + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (Math.PI / 6)
          if (!oceanAt(s.lx + Math.sin(h) * 1.2, s.lz + Math.cos(h) * 1.2)) {
            s.heading = h
            break
          }
        }
        s.lx += Math.sin(s.heading) * HUNT_LEAVE_SPEED * dt
        s.lz += Math.cos(s.heading) * HUNT_LEAVE_SPEED * dt
      } else {
        let leaveStep = deflectedStep(s.lx, s.lz, s.heading, HUNT_LEAVE_SPEED * dt, oceanAt, 0.8)
        // Boxed in on a spit: walk back inland this frame rather than swim.
        if (!leaveStep.moved) leaveStep = deflectedStep(s.lx, s.lz, s.heading + Math.PI, HUNT_LEAVE_SPEED * dt, oceanAt, 0.8)
        s.lx = leaveStep.x
        s.lz = leaveStep.z
        if (leaveStep.moved) s.heading = leaveStep.heading
      }
      // Overtime backstop (point 188 — the audit found leave was the ONE drama
      // with no deadline): past the calibratable overtime a predator still
      // inside the ring retires the moment its spot is OFF the rendered frame,
      // so a coast pocket can never pin it forever while §19's "never despawns
      // in sight" still holds via the projection (never a radius).
      s.leaveT = (s.leaveT ?? 0) + dt
      const leaveOvertime = s.leaveT > balance.hunt.leaveOvertimeSeconds && !isOnScreen(s.lx, s.lz)
      if (Math.hypot(s.lx - pos.x, s.lz - pos.z) > offstageR || leaveOvertime) {
        s.mode = 'idle'
        s.timer = 30 + gameRandom() * 30
        s.elderly = false // the stage is empty: no old hunter lingers into the next
        s.leaveHeading = undefined
        s.leaveT = 0
      }
    }

    const active = s.mode !== 'idle'
    const feeding = s.mode === 'feed'

    // Touching a wandering predator triggers its attack (design.md §14/§19):
    // when the player walks into the active predator, fire the event
    // (rate-limited by the store). Every predator attacks on contact now — the
    // lion remains the apex (highest fatal risk), the others less dangerous.
    if (active) {
      const predX = s.lx // a feeder stands at its flank (feedFlank)
      const predZ = s.lz
      if (Math.hypot(predX - pos.x, predZ - pos.z) < LION_CONTACT_RADIUS) {
        useGame.getState().predatorContact(s.predator)
      }
    }

    if (lion.current) {
      lion.current.visible = active
      if (active) {
        const ll = worldToLatLon(s.lx, s.lz)
        const lt = sampleTerrain(ll.lat, ll.lon, seed)
        const ground = Math.max(0.02, lt.height)
        // In a river/lake (design.md §19.5): chest-deep on the rendered sheet,
        // like every swimmer, never on the river bed — feeding at a body it
        // reached in the water included.
        const swimY =
          lt.type === 'water' ? sheetAnchorY(waterSurfaceY(ll.lat, ll.lon, seed, lt.height), lt.height, 0.32) : ground
        if (feeding && atFeedFlank) {
          // Feeding (design.md §19): stand at the carcass flank on the side it
          // came from (feedFlank), facing the body, head down, rhythmic
          // tearing dips instead of the chase pose.
          lion.current.position.set(s.lx, swimY, s.lz)
          lion.current.rotation.y = Math.atan2(s.px - s.lx, s.pz - s.lz)
          lion.current.rotation.x = 0.32 + Math.sin(t * 3.2) * 0.16
        } else {
          lion.current.position.set(s.lx, swimY, s.lz)
          // Face the direction of travel (weaving pursuit / walk-off).
          lion.current.rotation.y = s.mode === 'leave' ? s.heading : s.lionHeading
          lion.current.rotation.x = 0
        }
      }
    }
    if (prey.current) {
      // The carcass shrinks away while the predator feeds; once it is gone
      // (leave phase) the scripted mesh hides and only the spawnRemnant scrap
      // stays for the scavengers. In a calf hunt the victim is
      // a real herd animal drawn by <Herds>, so the scripted mesh stays hidden.
      prey.current.visible = (s.mode === 'chase' || feeding) && !s.victimHunt
      if (prey.current.visible) {
        const ll = worldToLatLon(s.px, s.pz)
        prey.current.position.set(s.px, Math.max(0.02, sampleTerrain(ll.lat, ll.lon, seed).height), s.pz)
        prey.current.rotation.y = feeding ? Math.atan2(s.px - s.lx, s.pz - s.lz) : s.preyHeading
        // Fallen on its side once caught.
        prey.current.rotation.z = feeding ? Math.PI / 2.2 : 0
        // Never below the remnant's size (point 453): while the predator feeds,
        // a recognisable body lies under it; the remnant continues it as is.
        const eaten = feeding ? Math.min(1, (FEED_DURATION - s.timer) / FEED_DURATION) : 0
        prey.current.scale.setScalar(feedCarcassScale(eaten, balance.hunt.remnantScale))
      }
    }
    // The red stain stays behind while the lion walks off. A calf kill's stain
    // is laid by <Herds> at the victim, so the scripted one stays off. It is a
    // ground tint (point 267): only its centre and radius are set here, and
    // <Herds> uploads it with its own patches.
    HUNT_STAIN.active = (feeding || s.mode === 'leave') && !s.victimHunt
    if (HUNT_STAIN.active) {
      HUNT_STAIN.x = s.px
      HUNT_STAIN.z = s.pz
      // The stain spreads while the lion feeds.
      const spread = feeding ? Math.min(1, (FEED_DURATION - s.timer) / 6) : 1
      HUNT_STAIN.r = HUNT_STAIN_RADIUS * (0.4 + spread * 0.9)
    }
  })

  return (
    <>
      <group ref={lion} visible={false}>
        <mesh ref={predatorMesh} geometry={predatorGeo.lion} material={material} castShadow dispose={null} />
      </group>
      <group ref={prey} visible={false}>
        <mesh ref={preyMesh} geometry={preyGeo.zebra} material={material} castShadow dispose={null} />
      </group>
    </>
  )
}

/**
 * Vultures circling the player as a warning sign of poor condition
 * (design.md §19), bound to the health system of design.md §6.
 */
function Vultures() {
  const group = useRef<THREE.Group>(null)
  const killGroup = useRef<THREE.Group>(null)
  // Flight states so neither flock ever pops in or out of the picture: they
  // spawn off the rendered frame, fly in, and when their reason passes fly off
  // and despawn only off-frame beyond the view ring (design.md §19).
  const playerFlight = useRef<FlightState>({ mode: 'idle', x: 0, z: 0 })
  const killFlight = useRef<FlightState>({ mode: 'idle', x: 0, z: 0 })
  /** Derived each frame: 0 = circling overhead, 1 = landed on the remnant and feeding. */
  const killDescend = useRef(0)
  /** The kill flock's per-bird landing machines (point 328). */
  const killBirds = useRef<BirdLandState[]>([makeBirdLandState(), makeBirdLandState(), makeBirdLandState()])
  /** Dev/verify: this frame's minimum landed-bird clearance above ground. */
  const clearance = useRef(Infinity)
  // Geometry/material from the module pool (point 96): no per-mount rebuild,
  // no leak under the travel scene's dispose={null}.
  const geo = getWildlifeMeshes().vultureGeo
  const landedGeo = getWildlifeMeshes().vultureLandedGeo
  const material = getWildlifeMeshes().material

  // Dev hook for the headless verification (CLAUDE.md §7.2).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__vultures = { player: group, kill: killGroup, playerFlight, killFlight, killDescend, clearance }
    return () => {
      delete w.__vultures
    }
  }, [])

  // The circling flocks name themselves under Ctrl too (design.md §17.8).
  useEffect(
    () =>
      registerActorSource((out) => {
        pushFlockActors(group.current, out)
        pushFlockActors(killGroup.current, out)
      }),
    [],
  )

  const circle = (g: THREE.Group, t: number, baseR: number, height: number) => {
    g.children.forEach((bird, i) => {
      const phase = (i / g.children.length) * Math.PI * 2
      const a = t * 0.45 + phase
      const r = baseR + i * 0.9
      bird.position.set(Math.cos(a) * r, height + Math.sin(t * 0.8 + phase) * 0.6, Math.sin(a) * r)
      bird.rotation.y = -a - Math.PI / 2
      bird.rotation.z = 0.25 // banking into the circle
      ;(bird as THREE.Mesh).geometry = geo
      bird.scale.setScalar(VULTURE_SCALE)
    })
  }

  useTimedFrame('wildlife', ({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const s = useGame.getState()
    const t = clock.elapsedTime
    const viewR = VIEW_AT_ZOOM1 * useUi.getState().travelZoom
    if (group.current) {
      const poor = healthState(s.health) === 'poor' && s.mode === 'travel'
      const f = playerFlight.current
      flightStep(f, poor, s.pos.x, s.pos.z, s.pos.x, s.pos.z, viewR, VULTURE_FLY_SPEED, dt, 2, (x, z) => !isOnScreen(x, z))
      if (f.mode === 'active') {
        // Track the traveller while circling overhead.
        f.x += (s.pos.x - f.x) * Math.min(1, dt * 2)
        f.z += (s.pos.z - f.z) * Math.min(1, dt * 2)
      }
      group.current.visible = f.mode !== 'idle'
      if (f.mode !== 'idle') {
        // Circle relative to the local ground — over high terrain a y=0 base
        // pulled the flock into (or under) the relief.
        const gll = worldToLatLon(f.x, f.z)
        group.current.position.set(f.x, Math.max(0, sampleTerrain(gll.lat, gll.lon, s.seed).height), f.z)
        circle(group.current, t, 4.5, 5.5)
      }
    }
    // Vultures also gather above a lion kill (design.md §19) — and once the
    // predator has moved on, the SAME flock descends onto the remnant and
    // finishes it: the birds that circled the kill take the scrap, no new
    // scavenger flies in for it.
    if (killGroup.current) {
      const herdsNow = ACTIVE_HERDS
      const remnant: Animal | null = herdsNow ? killFlockRemnant(SPECIES.map((sp) => herdsNow[sp])) : null
      // The flock lands as soon as the predator has cleared the site — not
      // only after its whole walk-off despawned (user report: too late).
      // lx/lz is the predator's actual position — during the walk-off px/pz
      // stays at the kill site and would keep the distance at zero forever.
      const toRemnant =
        remnant !== null &&
        // The vigil (point 121): while a live keeper stands over the kill site
        // the flock does NOT land — it keeps circling until the vigil ends.
        killFlockLands(
          LION_STATE.mode,
          LION_STATE.lx,
          LION_STATE.lz,
          remnant,
          herdsNow ? nearestVigilKeeperDist(herdsNow, remnant.x, remnant.z) : Infinity,
        )
      const f = killFlight.current
      flightStep(
        f,
        // Present while the predator FEEDS, and afterwards only if a real kill
        // left a scrap (point 162): a drive-off sends the hunt to 'leave' with no
        // remnant, and the old `mode === 'leave'` keying flew the flock in over a
        // kill that never happened. The feed->leave descent rides on the remnant,
        // not on 'leave', so it is unchanged. killFlockActive is pure-tested.
        killFlockActive(LION_STATE.mode, remnant !== null),
        toRemnant && remnant ? remnant.x : LION_STATE.px,
        toRemnant && remnant ? remnant.z : LION_STATE.pz,
        s.pos.x,
        s.pos.z,
        viewR,
        VULTURE_FLY_SPEED,
        dt,
        2,
        (x, z) => !isOnScreen(x, z), // spawn OFF the rendered frame, fly in (point 178)
      )
      const consuming =
        toRemnant &&
        remnant !== null &&
        f.mode === 'active' &&
        Math.hypot(f.x - remnant.x, f.z - remnant.z) < 2.2
      const vl = balance.vultureLanding
      const states = killBirds.current
      if (consuming && remnant) {
        f.x += (remnant.x - f.x) * Math.min(1, dt * 3)
        f.z += (remnant.z - f.z) * Math.min(1, dt * 3)
        // Only birds standing on the scrap eat; it dissolves like a scavenged carcass.
        feedRemnant(remnant, dt, states.every((b) => b.phase === 'ground'), CARCASS_DISSOLVE_SECONDS)
        if (import.meta.env.DEV) SHRINK_FED.add(remnant) // the kill flock is the scrap's actor (point 319)
      }
      killGroup.current.visible = f.mode !== 'idle'
      // The clearance metric covers BOTH vulture systems (point 128): the
      // kill flock measured below, the ground scavenger folded in from the
      // Wildlife frame via SCAV_CLEARANCE.
      let killMinClear = Infinity
      clearance.current = SCAV_CLEARANCE.v
      if (f.mode === 'idle') {
        for (let i = 0; i < states.length; i++) states[i] = makeBirdLandState()
      } else {
        const kll = worldToLatLon(f.x, f.z)
        const killGroundY = Math.max(0, sampleTerrain(kll.lat, kll.lon, s.seed).height)
        killGroup.current.position.set(f.x, killGroundY, f.z)
        const G: Vec3 = { x: f.x, y: killGroundY, z: f.z }
        // The circling flock lands on the scrap by the shared landing machine
        // (design.md §19.6, point 328): each bird glides down from its place in
        // the circle along its own approach heading, slowing, flares with raised
        // wings and stands; when the meal or the reason ends it runs and flaps
        // back up into the circle.
        const g = killGroup.current
        g.children.forEach((bird, i) => {
          const st = states[i] ?? (states[i] = makeBirdLandState())
          const phase = (i / g.children.length) * Math.PI * 2
          const a = t * 1.15 * 0.45 + phase
          const r = 3.2 + i * 0.9
          const air: Vec3 = {
            x: G.x + Math.cos(a) * r,
            y: G.y + 4.6 + Math.sin(t * 1.15 * 0.8 + phase) * 0.6,
            z: G.z + Math.sin(a) * r,
          }
          let ground = air
          let kPitch = 0
          let bg = 0
          let hop = 0
          let lx = 0
          let lz = 0
          if (consuming || st.phase === 'landing' || st.phase === 'ground') {
            const lr = 0.5 + i * 0.35
            lx = Math.cos(phase) * lr
            lz = Math.sin(phase) * lr
            // The shared landed-bird rule (points 128 + 202 + 217): positive-only
            // lift onto the highest ground under the bird's EXTENTS, with the
            // clearance derived from the POSED lowest point — head AND the spread
            // WING TIPS under the pitch/yaw pose (a low-side wing tip dips deeper
            // than the head; point 217).
            kPitch = 0.6 + Math.sin(t * 4 + phase) * 0.3
            for (const [ox, oz] of birdExtentOffsets(phase, VULTURE_SCALE)) {
              const bll = worldToLatLon(f.x + lx + ox, f.z + lz + oz)
              bg = Math.max(bg, sampleTerrain(bll.lat, bll.lon, s.seed).height)
            }
            hop = Math.abs(Math.sin(t * 3 + phase)) * 0.12
            ground = { x: G.x + lx, y: G.y + landedBirdYPosed(killGroundY, bg, hop, kPitch, phase, VULTURE_SCALE), z: G.z + lz }
          }
          const pose = birdLandStep(st, consuming, air, ground, dt, vl)
          if (pose.phase === 'ground') {
            // Wings folded on the ground (point 1498), pecking down.
            ;(bird as THREE.Mesh).geometry = landedGeo
            bird.position.set(lx, ground.y - G.y, lz)
            killMinClear = Math.min(killMinClear, landedBirdClearancePosed(killGroundY, bg, hop, kPitch, phase, VULTURE_SCALE))
            bird.rotation.order = 'XYZ'
            bird.rotation.set(kPitch, phase, 0)
            bird.scale.setScalar(VULTURE_SCALE)
          } else if (pose.phase === 'air') {
            ;(bird as THREE.Mesh).geometry = geo
            bird.position.set(air.x - G.x, air.y - G.y, air.z - G.z)
            bird.rotation.order = 'XYZ'
            bird.rotation.set(0, -a - Math.PI / 2, 0.25) // banking into the circle
            bird.scale.setScalar(VULTURE_SCALE)
          } else {
            killMinClear = Math.min(killMinClear, drawTransitionBird(bird, pose, G, phase, s.seed))
          }
        })
        clearance.current = Math.min(killMinClear, SCAV_CLEARANCE.v)
      }
      // Dev/verify: 0 = all circling, 1 = all standing on the scrap.
      killDescend.current = flockLandProgress(states, vl)
    }
  })

  return (
    <>
      <group ref={group} visible={false}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={geo} material={material} dispose={null} />
        ))}
      </group>
      <group ref={killGroup} visible={false}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={geo} material={material} dispose={null} />
        ))}
      </group>
    </>
  )
}

export function Wildlife() {
  return (
    <>
      <group name="travel-herd-batches"><Herds /></group>
      <LionHunt />
      <Vultures />
    </>
  )
}
