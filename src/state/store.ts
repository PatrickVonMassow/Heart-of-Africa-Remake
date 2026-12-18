// Central game state (zustand). Holds the run seed, player resources, journal,
// travel position, place state and win condition.

import { gameRandom } from '../systems/gameRandom'
import type { DigSiteProgress } from '../scenes/place/adultWork'
import { create } from 'zustand'
import { balance, prices, START_FOOD_DAYS, START_GIFTS, START_MONEY, START_YEAR } from '../config/balance'
import { startPlaceFromUrl } from '../config/startPlace'
import { placeSituationAt, situationChanged } from '../systems/placeSituation'
import { firstArrivalEntry, returnArrivalEntry } from '../journal/arrival'
import { clampDay, dayOfMonthJump, dayOfYearJump } from '../systems/season'
import type { LatLon, Material, RegionId } from '../world/geo'
import { KNOWN_FROM_START_PLACES, PLACES, REGION_VALUES, latLonToWorld, placeById, regionAt, worldToLatLon } from '../world/geo'
import { isBlocked, sampleTerrain } from '../world/terrain'
import { addLoomCloth, initialLoomCloth } from '../systems/loomCloth'
import { mulberry32 } from '../world/noise'
import { WATERFALLS } from '../world/data/landmarks'
import { lakeDistance, riverDistance } from '../world/geoIndex'
import { rollEvent, resolveEvent, type EventContext, type EventKind, type EventOutcome } from '../systems/events'
import { REGION_PREDATORS } from '../scenes/travel/wildlifeBehavior'
import { movementPenalty, slideAlongBlocked } from '../systems/movement'
import { findFreeSpot } from '../systems/unstuck'
import { devAssert } from '../systems/devAssert'
import { currentDriftDegPerSecond, waterTravelCost } from '../systems/current'
import {
  KNOWN_FROM_START_LANDMARKS,
  LANDMARK_POINTS, TREASURE_IDS, ferryCost, ferryDays, generateTreasureSites, treasureBid, treasureBuyPrice,
  type TreasureId, type TreasureSite,
} from '../systems/economy'
import { ELEPHANT_GRAVEYARD } from '../world/data/landmarks'
import {
  deserializeMemory, emptyMemory, observePhrase, observeUtterance, serializeMemory,
  setHypothesis, type CommunicationMemory,
} from '../communication/heard'
import { rollVocabulary, SHIPPED_VOCABULARY } from '../communication/vocabulary'
import type { Phrase, UtteranceId, Vocabulary } from '../communication/lexicon'
import { currentDrumMessage, drumMessagePhrase, drumMessagePlan, type DrumMessageId } from '../communication/drumMessage'
import { playDrumMessage } from '../systems/ambience'
import { ROCK_VILLAGE_ID, isAtCommunicationRock } from '../world/communicationRock'
import { chiefWalkState, resetChiefWalk, setChiefWalkState, withinGiveReach } from '../scenes/place/chiefPresence'
import { chiefCalled, chiefStepsOut } from '../scenes/place/chiefWalk'
import { speechClock } from '../scenes/place/speechChannel'
import { resolveFormUse, type FormId, type SocketId } from '../world/forms'
import type { SketchId } from '../journal/sketches'
import { getStrings, type TextRef } from '../i18n'
import { stripVoiceMarkup } from '../journal/voiceMarkup'
import { useUi } from './ui'

/**
 * The three stages of the thing buried at the landmark boulder (point 487).
 * A one-way sequence: buried → carried → given.
 */
type RockArtefactState = 'buried' | 'carried' | 'given'

export type EquipmentId =
  | 'shovel'
  | 'rope'
  | 'machete'
  | 'rifle'
  | 'medicine'
  | 'canteen'
  | 'canoe'

export const EQUIPMENT_IDS: EquipmentId[] = ['shovel', 'rope', 'machete', 'rifle', 'medicine', 'canteen', 'canoe']

/** Item kinds movable between the pack and a camp cache (design.md §6). */
export type ItemKind = 'equipment' | 'gift' | 'treasure'

/** Contents of a camp cache (design.md §6). */
export interface ItemBag {
  equipment: Partial<Record<EquipmentId, number>>
  gifts: Partial<Record<Material, number>>
  treasures: Partial<Record<TreasureId, number>>
}

export function emptyBag(): ItemBag {
  return { equipment: {}, gifts: {}, treasures: {} }
}

export function bagItemCount(bag: ItemBag): number {
  const sum = (r: Partial<Record<string, number>>) => Object.values(r).reduce<number>((a, b) => a + (b ?? 0), 0)
  return sum(bag.equipment) + sum(bag.gifts) + sum(bag.treasures)
}

/** A free camp pitched in the open (design.md §6): X on the map, lootable. */
interface FreeCamp {
  id: number
  lat: number
  lon: number
  items: ItemBag
  /** Looted camps reveal their fate when the traveler returns. */
  looted: boolean
}

export interface JournalEntry {
  id: number
  /** In-game day index the entry was written. */
  day: number
  title: TextRef
  text: TextRef
  kind: 'event' | 'hint' | 'info'
  /** Optional hand-sketch illustration (design.md §19). */
  sketch?: SketchId
  /** Wound level of the writing hand at the time (design.md §16). */
  wounds?: 0 | 1 | 2
}

type GameMode = 'travel' | 'place'

/** Afflictions (design.md §6): alter controls/vision and drain health. */
export interface Afflictions {
  fever: boolean
  dehydration: boolean
  sunblind: boolean
  /** 0 = none, 1 = light, 2 = severe. */
  wounds: 0 | 1 | 2
}

export type DeathCause = 'starvation' | 'fever' | 'dehydration' | 'sunblind' | 'wounds' | 'eaten'

/** Coarse condition for display and the vulture signal (design.md §6/§19). */
export function healthState(health: number): 'healthy' | 'weakened' | 'poor' {
  if (health < balance.health.poorThreshold) return 'poor'
  return health < 75 ? 'weakened' : 'healthy'
}

export interface GameState {
  seed: number
  mode: GameMode
  placeId: string | null
  /**
   * Was the CURRENT place entered out of the bird's-eye travel scene
   * (design.md §2.5)? Only then does a travel panorama capture belong to this
   * visit: the capture is a module singleton keyed by place+seed that survives
   * the scene switch, so a DIRECT enter (place→place, ferry, snapshot) would
   * otherwise re-use a stale band captured earlier in the run. False on a
   * direct enter and while travelling — the place scene then falls back to the
   * geometry backdrop, as §2.5 requires.
   */
  enteredFromTravel: boolean
  /** Travel position in world units. */
  pos: { x: number; z: number }
  /** In-game days since 1 January of START_YEAR (fractional). */
  day: number
  money: number
  /** Provisions in days. */
  foodDays: number
  gifts: Record<Material, number>
  equipment: Partial<Record<EquipmentId, number>>
  /** Treasure finds carried along (design.md §8). */
  treasures: Record<TreasureId, number>
  /** Buried treasure caches, procedural per run (design.md §18). */
  treasureSites: TreasureSite[]
  /** Ivory pieces still recoverable at the elephant graveyard (§4.4). */
  graveyardIvoryLeft: number
  /** Standing bazaar quotes per treasure at the current port, so re-offering
   * after a decline shows the same price (design.md §10); cleared on leaving. */
  bazaarQuotes: Partial<Record<TreasureId, number>>
  /** Discoveries awaiting their bounty at the next port visit (§10). */
  pendingBounties: Array<{ kind: 'village' | 'landmark'; id: string }>
  landmarksSeen: string[]
  /** Villages that already reacted to a visibly carried valuable (§8). */
  valuableShown: Record<string, boolean>
  /** Settlements whose buildings are highlighted once the chief has been
   *  called out (callChiefOut, §17). */
  orientationGiven: Record<string, boolean>
  journal: JournalEntry[]
  journalOpen: boolean
  /** Region-wide assignment, fixed for the entire run and saved by value. */
  vocabulary: Vocabulary
  /** What the player has HEARD of a people's speech, and the readings he wrote
   *  for it (design.md §13.4, docs/communication-poc-spec.md). The journal's
   *  observation section renders it; the game never interprets a note. */
  communication: CommunicationMemory
  /** Per drum message (the errand and the answer): true once the chief's drums
   *  have beaten it out in full (design.md §13.4, point 486). It never goes
   *  back: the message display stays reopenable for the rest of the run, so
   *  forgetting it locks nobody out. */
  drumMessageHeard: Record<DrumMessageId, boolean>
  /** The buried thing at the foot of the landmark boulder (point 487): it lies
   *  BURIED until the shovel reaches it at the spot the renderer draws, is
   *  CARRIED from there, and is GIVEN once it lies in the chief's hands — which
   *  is what solves the communication puzzle. It never goes back a stage. */
  rockArtefact: RockArtefactState
  /** The FORMS in the pack (src/world/forms.ts): shapes that fit a socket
   *  somewhere in the world. They ride OUTSIDE the pack capacity and cannot be
   *  traded, like the buried thing before them — a full pack must never strand
   *  an errand — and fitting one does not spend it, so a second visit to a lock
   *  is never a dead end. */
  carriedForms: FormId[]
  /** The sockets already opened. A spent socket answers like a wrong place, and
   *  it is world state like any other: it goes into the saved game. */
  spentSockets: SocketId[]
  /** Health points (design.md §6); 0 = death of the character. */
  health: number
  afflictions: Afflictions
  /** Days of desert-free travel left until sun blindness heals. */
  sunblindRecovery: number
  /** Accumulated days of thirst (no canteen reserve, away from fresh water)
   *  until dehydration (§6). */
  dryDays: number
  /** Days accumulated toward the current wound stage healing on its own
   *  (design.md §6): while fed, a severe wound subsides to a light one and a
   *  light wound closes — medicine stays the instant cure. */
  woundHealDays: number
  /** Canteen water level 0..1 (design.md §6); only meaningful with a canteen. */
  canteenFill: number
  /** Days until the next random event may roll (design.md §14 spam guard). */
  eventCooldown: number
  /** Deadline warning stage already announced (design.md §5): 0, 1 or 2. */
  deadlineWarned: number
  /** Set when the expedition is lost (design.md §15/§18). */
  defeat: 'death' | 'deadline' | null
  deathCause: DeathCause | null
  /** Region the player is currently in (travel mode). */
  region: RegionId
  visitedRegions: RegionId[]
  visitedPlaces: string[]
  /** Places whose FIRST-ENTRY journal entry has been written (design.md §16,
   *  point 394). Deliberately NOT visitedPlaces, which doubles as the §17.2
   *  discovery set and therefore holds the known-from-start ports and Giza
   *  from the outset — they would never count as newly entered. */
  enteredPlaces: string[]
  /** The situation last JOURNALED per place (points 170/394): a re-entry whose
   *  situation differs from the stored one emits a return entry describing the
   *  change, then updates this. A place with no modelled situation reports a
   *  constant key and so never changes or re-fires (systems/placeSituation). */
  placeSituations: Record<string, string>
  /** Finished strips beside each loom, retained across visits and saves. */
  placeLoomCloth: Record<string, number>
  recordLoomCloth: (placeId: string, finished: number) => void
  /** Excavation work survives leaving and re-entering its village. */
  villageDigProgress: Record<string, DigSiteProgress[]>
  recordVillageDig: (placeId: string, progress: readonly DigSiteProgress[]) => void
  /** Villages whose chief is out of his hut right now (design.md §12/§13.4):
   *  the use key at his door sends him out and across to his drummer, and he
   *  stays out until he has walked home again. It is the COARSE half of his
   *  state — where he is on that walk is scene furniture (chiefPresence.ts) —
   *  and it is cleared on entering a settlement, so a village left and
   *  re-entered always has him indoors. */
  chiefOutside: Record<string, boolean>
  /** Explored map cells for the self-drawing map (design.md §19). */
  explored: Record<string, true>
  /** "Honored Friend" standing per region (design.md §12).
   *  OPEN: no producer left since the gift/goodwill state retired (point 1052).
   *  Its camp, aid and HUD consumers stand untouched and wait for the
   *  observation model that is to bestow it. */
  honoredFriend: Partial<Record<RegionId, boolean>>
  /** Day of the last near-death aid delivery (§12), for the cooldown. */
  lastFriendAidDay: number
  /** Free camps pitched in the open (design.md §6): lootable item caches. */
  freeCamps: FreeCamp[]
  /** Safe village caches per village id (design.md §6, needs Honored Friend). */
  villageCamps: Record<string, ItemBag>
  /** Per region: the village whose people knows the location hint (§13.3). */
  knowingVillages: Record<RegionId, string>
  graveLatLon: LatLon
  victory: boolean
  /** Short-lived HUD message. */
  toast: string | null
  foodWarned: boolean
  foodOutWarned: boolean
  /** Movement-penalty types already announced in the journal (design.md §11):
   *  each is journaled once, then only the status-bar hint carries it. */
  penaltyJournaled: { jungle: boolean; water: boolean; mountain: boolean; canoeOnLand: boolean }
  /** First-time danger warnings already given (design.md §14): each danger
   *  situation is announced once with advice on how to protect against it. */
  dangerWarned: { unarmed: boolean; desert: boolean; water: boolean; wetland: boolean }
  hasCheckpoint: boolean
  /** Bumped by the debug menu when mutating the balance object. */
  balanceVersion: number

  // Actions
  moveTravel: (dirX: number, dirZ: number, dt: number) => void
  /** Passive river-current drift, applied every travel frame (design.md §11). */
  driftCurrent: (dt: number) => void
  enterPlace: (id: string) => void
  leavePlace: () => void
  buy: (good: EquipmentId | 'food' | Material) => void
  /** Sell a piece of gear for the settlement's currency (money in a port,
   * gifts in a village; design.md §9/§10). */
  sellItem: (id: EquipmentId) => void
  /** Bazaar (design.md §10): offer a treasure — the merchant names a bid. */
  offerTreasure: (treasure: TreasureId) => void
  acceptBid: () => void
  declineBid: () => void
  buyTreasure: (treasure: TreasureId) => void
  /** Travel agency (design.md §10): passage to another port city. */
  bookFerry: (destId: string) => void
  /** Present a carried valuable to a village — provokes the §8 reaction. */
  presentValuable: (treasure: TreasureId) => void
  /** Pitch a camp in the open, or reopen the one nearby (design.md §6). */
  pitchOrOpenCamp: () => void
  /** Open the village cache — requires "Honored Friend" (design.md §6). */
  openVillageCamp: () => void
  /** Move one item from the pack into the open camp dialog's cache. */
  campStore: (kind: ItemKind, id: string) => void
  /** Take one item back out of the cache (capacity permitting). */
  campTake: (kind: ItemKind, id: string) => void
  dig: () => void
  /** Press a carried form against whatever the traveller is standing at
   *  (src/world/forms.ts). Answers in his own voice where nothing fits. */
  useCarriedForm: () => void
  /** Health per travelled day; exposed for the event engine and tests. */
  tickHealth: (dayDelta: number, terrain: string, lat: number, lon: number) => void
  /** Random events per travelled day (design.md §14). */
  tickEvents: (dayDelta: number, terrain: string, lat: number, lon: number) => void
  /** Debug/testing (design.md §21): fire one event immediately. */
  debugTriggerEvent: (kind: EventKind) => void
  /** Deadline check per travelled day (design.md §5). */
  tickDeadline: (day: number) => void
  applyEventOutcome: (outcome: EventOutcome) => void
  /** Resolve a fall while climbing a mountain without a rope (design.md §11). */
  applyMountainFall: () => void
  debugTriggerMountainFall: () => void
  /** Walking into a wandering predator triggers its attack (design.md §14/§19):
   *  every bird's-eye predator (lion, cheetah, leopard, hyena) and the
   *  crocodile, not only the lion. */
  predatorContact: (predator: 'lion' | 'cheetah' | 'leopard' | 'hyena' | 'crocodile') => void
  useMedicine: () => void
  /** A successor continues from the last checkpoint (design.md §18). */
  successorTakeOver: () => boolean
  /** Debug/testing: set an affliction directly (events trigger them in play). */
  debugSetAffliction: (kind: keyof Afflictions, value: boolean | 0 | 1 | 2) => void
  addEntry: (title: TextRef, text: TextRef, kind?: JournalEntry['kind'], sketch?: SketchId) => void
  setJournalOpen: (open: boolean) => void
  /** Record one utterance as heard on the current day (design.md §13.4). */
  hearUtterance: (utterance: UtteranceId) => void
  /** Record a spoken phrase — each of its atoms on its own (§13.4). */
  hearPhrase: (phrase: Phrase) => void
  /** Write the player's own reading of a heard utterance; '' clears it. */
  setUtteranceHypothesis: (utterance: UtteranceId, text: string) => void
  /** The chief's drums have finished (point 486): every concept of the message
   *  enters the heard memory and the chronicle records that it was sent. */
  receiveDrumMessage: (message?: DrumMessageId) => void
  /** Request the current message through the chief's existing walk. */
  requestDrumMessage: () => void
  /** Beat the current message once he is beside the drummer. */
  sendDrumMessage: () => void
  /** The performance's last beat: record it and release a waiting answer. */
  finishDrumMessage: () => void
  /** Lay the find from the boulder in the chief's hands: the hand-over that
   *  solves the puzzle. It is an ACT ON THE ITEM (design.md §6) — the player
   *  uses it in the inventory bar while the chief stands before him in the
   *  open, within `balance.communication.giveReach`; used anywhere else it says
   *  why in a toast and the find stays in the pack. He acknowledges it in his
   *  own tongue, which enters the heard memory like any other phrase he
   *  speaks. */
  handArtefactToChief: () => void
  /** The use key at the chief's hut: in the drum-message village the chief
   *  leaves it and walks over to his drummer (design.md §12/§13.4); any other
   *  village's chief only marks the buildings and says he has no message.
   *  Everything he has to say is said out there,
   *  on the drums — there is no audience indoors, and the hut answers nothing
   *  while he is already outside. */
  callChiefOut: () => void
  setToast: (msg: string | null) => void
  saveCheckpoint: () => void
  /** Load a port-visit snapshot; the latest without an index (design.md §18). */
  loadCheckpoint: (index?: number) => boolean
  newGame: () => void
  bumpBalance: () => void
  debugSet: (patch: Partial<Pick<GameState, 'money' | 'foodDays' | 'day' | 'health'>>) => void
  debugAddGift: (material: Material) => void
  debugAddEquipment: (item: EquipmentId) => void
  debugAddTreasure: (treasure: TreasureId) => void
  /** Debug (design.md §21): set the total gift count directly. */
  debugSetGiftTotal: (total: number) => void
  /** Debug (design.md §21, F3): full loadout — all gear/gifts/treasures,
   * money/food maxed, full health, no afflictions; capacity raised to fit. */
  debugFullLoadout: () => void
  /** Debug (design.md §21, F4): toggle the canoe in and out of the pack. */
  debugToggleCanoe: () => void
  debugJumpTo: (lat: number, lon: number) => void
  /** Debug (design.md §21.3): jump to an ENTERABLE place and enter it — the
   *  traveller lands inside it in the first-person view, through the ordinary
   *  entry path. The bird's-eye position is set too, so leaving puts him where
   *  he would have been. */
  debugJumpToPlace: (id: string) => void
  /** Debug: jump the calendar to a month (1..12) of the CURRENT in-game year (design.md §21.1). */
  debugJumpToMonth: (month: number) => void
  /** Debug: jump one year forward (+1) or back (-1) inside 1890..1895 (design.md §21.1). */
  debugJumpYear: (delta: number) => void
}

// v2: entries are language-neutral TextRefs only (plain-string journal
// entries from pre-localization v1 checkpoints are no longer supported).
const LEGACY_CHECKPOINT_KEY = 'hoa-checkpoint-v2'
// Full save system (design.md §18): one snapshot per port visit, listed in
// the tabular load menu. A single legacy snapshot migrates as one entry.
const CHECKPOINTS_KEY = 'hoa-checkpoints-v1'
/** Kept port-visit snapshots (placeholder cap protecting localStorage). */
const MAX_CHECKPOINTS = 25

/** Snapshot list from storage; migrates the legacy single-slot key. */
function readCheckpoints(): Array<Record<string, unknown>> {
  try {
    const raw = localStorage.getItem(CHECKPOINTS_KEY)
    if (raw) return JSON.parse(raw)
    const legacy = localStorage.getItem(LEGACY_CHECKPOINT_KEY)
    if (legacy) return [JSON.parse(legacy)]
  } catch {
    // Unreadable storage counts as no checkpoints.
  }
  return []
}

/** Row data for the load menu (design.md §18 table). */
export interface CheckpointMeta {
  index: number
  placeId: string
  day: number
  money: number
  foodDays: number
  gifts: number
  health: number
}

export function listCheckpoints(): CheckpointMeta[] {
  return readCheckpoints().map((snap, index) => ({
    index,
    placeId: (snap.placeId as string) ?? 'cairo',
    day: (snap.day as number) ?? 0,
    money: (snap.money as number) ?? 0,
    foodDays: (snap.foodDays as number) ?? 0,
    gifts: totalGifts((snap.gifts as Record<Material, number>) ?? { gold: 0, silver: 0, emerald: 0, copper: 0, ivory: 0 }),
    health: (snap.health as number) ?? balance.health.max,
  }))
}

/** Cell size of the exploration grid for the self-drawing map (design.md §19). */
export const EXPLORE_CELL_DEG = 0.5

export function exploreCellKey(lat: number, lon: number): string {
  return `${Math.floor(lon / EXPLORE_CELL_DEG)}|${Math.floor(lat / EXPLORE_CELL_DEG)}`
}

/**
 * Mark the 3×3 cells around a position as explored (the traveller's sight
 * radius). Returns a new map when something changed, else null.
 */
function withExplored(
  explored: Record<string, true>,
  lat: number,
  lon: number,
): Record<string, true> | null {
  const cx = Math.floor(lon / EXPLORE_CELL_DEG)
  const cy = Math.floor(lat / EXPLORE_CELL_DEG)
  let out: Record<string, true> | null = null
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const key = `${cx + dx}|${cy + dy}`
      if (!explored[key]) {
        out ??= { ...explored }
        out[key] = true
      }
    }
  }
  return out
}

// Sketch shown with the "new region" journal entry (design.md §19).
const REGION_SKETCHES: Record<RegionId, SketchId> = {
  north: 'palm',
  west: 'acacia',
  central: 'bird',
  east: 'mountain',
  south: 'antelope',
}

/**
 * Per region, one people knows the location hint (design.md §13.3); the
 * knowing village is picked per run from the region's villages.
 */
function pickKnowingVillages(seed: number): Record<RegionId, string> {
  const rand = mulberry32((seed ^ 0x517a7e) >>> 0)
  const out = {} as Record<RegionId, string>
  for (const region of ['north', 'west', 'central', 'east', 'south'] as RegionId[]) {
    const villages = PLACES.filter((p) => p.kind === 'village' && p.region === region)
    out[region] = villages[Math.floor(rand() * villages.length)].id
  }
  return out
}

/** Place the grave procedurally per run: desert or savanna north of the
 *  Nubian village. */
function generateGrave(seed: number): LatLon {
  const rand = mulberry32(seed ^ 0x9e3779b9)
  for (let i = 0; i < 200; i++) {
    const lat = 24 + rand() * 3.5
    const lon = 29 + rand() * 4
    // Round to 0.1° first so the hint coordinates match exactly, and judge the
    // ROUNDED spot: rounding can carry a dry draw onto the Nile (seed 42).
    const r = { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 }
    const t = sampleTerrain(r.lat, r.lon, seed)
    if (t.type === 'desert' || t.type === 'savanna') return r
  }
  return { lat: 25.5, lon: 30.5 } // fallback, always desert
}

/** The place the run opens in: Cairo per design.md, unless a debug `?start=`
 *  names another (src/config/startPlace.ts — the default is never changed). */
function startPlaceId(): string {
  if (typeof window === 'undefined') return 'cairo'
  return startPlaceFromUrl(window.location.search) ?? 'cairo'
}

/** Exported for the fast layer alone: the start place is a PARAMETER now, and a
 *  test must be able to build the opening state for a place other than Cairo
 *  without driving `window.location`. Nothing in the game calls it with an
 *  argument — the run resolves its own place through `startPlaceId`. */
export function startState(seed: number, placeId: string = startPlaceId()) {
  const start = placeById(placeId)
  const pos = latLonToWorld(start.lat, start.lon)
  return {
    seed,
    mode: 'place' as GameMode,
    placeId,
    // The run opens inside its start place without a travel scene ever having
    // captured its horizon — the geometry backdrop stands (design.md §2.5).
    enteredFromTravel: false,
    pos,
    day: 0,
    money: START_MONEY,
    foodDays: START_FOOD_DAYS,
    // Start gifts are copper trinkets (START_GIFTS, user decision 18.09.2026):
    // villages trade in gifts only, so a giftless start locked every village buy.
    gifts: { gold: 0, silver: 0, emerald: 0, copper: START_GIFTS, ivory: 0 } as Record<Material, number>,
    // The expedition sets out with a rifle, a full canteen, a rope and a machete
    // (user decisions 18.09.2026 and 25.09.2026); the canoe is bought in a port,
    // shovel and medicine in a port or a village. Money/start place stay the design.md fixed values.
    equipment: { shovel: 0, rope: 1, machete: 1, rifle: 1, medicine: 0, canteen: 1 } as Partial<Record<EquipmentId, number>>,
    treasures: { gold: 0, silver: 0, emerald: 0, copper: 0, ivory: 0, statue: 0 } as Record<TreasureId, number>,
    treasureSites: generateTreasureSites(seed),
    graveyardIvoryLeft: balance.economy.graveyardIvory,
    bazaarQuotes: {},
    pendingBounties: [] as Array<{ kind: 'village' | 'landmark'; id: string }>,
    // The pyramids of Giza were known to every ~1890 explorer (design.md §17.2,
    // point 338): the known-from-start landmarks start SEEN, so they earn no
    // discovery bounty and write no first-sighting entry.
    landmarksSeen: [...KNOWN_FROM_START_LANDMARKS] as string[],
    valuableShown: {} as Record<string, boolean>,
    orientationGiven: {} as Record<string, boolean>,
    journal: [
      { id: 1, day: 0, title: { key: 'journal.titles.departure' }, text: { key: 'journal.start' }, kind: 'event' as const, sketch: 'harbor' as SketchId },
    ],
    journalOpen: true,
    vocabulary: rollVocabulary(seed),
    communication: emptyMemory(),
    drumMessageHeard: { errand: false, answer: false },
    rockArtefact: 'buried' as RockArtefactState,
    carriedForms: [] as FormId[],
    spentSockets: [] as SocketId[],
    health: balance.health.max,
    afflictions: { fever: false, dehydration: false, sunblind: false, wounds: 0 as const },
    sunblindRecovery: 0,
    dryDays: 0,
    woundHealDays: 0,
    canteenFill: 1,
    eventCooldown: 0,
    deadlineWarned: 0,
    defeat: null,
    deathCause: null as DeathCause | null,
    region: start.region,
    visitedRegions: [start.region],
    // The ten port cities and the Giza monument are famous ~1890 places known
    // from the start (KNOWN_FROM_START_PLACES, design.md §3.2/§17.2, point 288):
    // they begin DISCOVERED, so their map labels name them at once and returning
    // to them earns no bounty. Cairo (the default start) is one of them; ordinary villages stay discovery-gated. The place
    // the run OPENS in is always discovered, whichever it is — standing in a
    // settlement whose own name is still hidden is a state no play can produce.
    visitedPlaces: [...new Set([...KNOWN_FROM_START_PLACES, placeId])],
    // Nothing has been ARRIVED at yet (point 394). The start place is
    // deliberately not seeded: the run opens inside it without an arrival ever
    // happening, so the first walk back in writes that place's own vignette.
    enteredPlaces: [] as string[],
    placeSituations: {} as Record<string, string>,
    placeLoomCloth: {} as Record<string, number>,
    explored: withExplored({}, start.lat, start.lon) ?? {},
    chiefOutside: {} as Record<string, boolean>,
    honoredFriend: {} as Partial<Record<RegionId, boolean>>,
    lastFriendAidDay: -9999,
    freeCamps: [] as FreeCamp[],
    villageCamps: {} as Record<string, ItemBag>,
    villageDigProgress: {} as Record<string, DigSiteProgress[]>,
    knowingVillages: pickKnowingVillages(seed),
    graveLatLon: generateGrave(seed),
    victory: false,
    toast: null,
    foodWarned: false,
    foodOutWarned: false,
    penaltyJournaled: { jungle: false, water: false, mountain: false, canoeOnLand: false },
    dangerWarned: { unarmed: false, desert: false, water: false, wetland: false },
    balanceVersion: 0,
  }
}

/**
 * Nearest village whose region holds "Honored Friend" (design.md §12);
 * null when none lies within the protection radius.
 */
function nearestFriendVillage(
  lat: number,
  lon: number,
  honoredFriend: Partial<Record<RegionId, boolean>>,
): (typeof PLACES)[number] | null {
  let best: (typeof PLACES)[number] | null = null
  let bestDist = balance.reputation.friendProtectRadiusDeg
  for (const p of PLACES) {
    if (p.kind !== 'village' || !honoredFriend[p.region]) continue
    const d = Math.hypot(p.lat - lat, p.lon - lon)
    if (d <= bestDist) {
      best = p
      bestDist = d
    }
  }
  return best
}

/** Event context from the current situation (design.md §14). */
function buildEventContext(
  s: Pick<GameState, 'equipment' | 'honoredFriend'>,
  terrain: string,
  lat: number,
  lon: number,
): EventContext {
  const inWater = terrain === 'water' || terrain === 'ocean'
  const nearWaterfall = WATERFALLS.some((w) => Math.hypot(w.lat - lat, w.lon - lon) < 0.35)
  const wetland = terrain === 'jungle' || riverDistance(lat, lon, 0.2) < 0.12
  const protectedByFriends = nearestFriendVillage(lat, lon, s.honoredFriend) !== null
  // The current region's predator roster (point 208 A3): the event system fires
  // a predator attack only where that species actually roams.
  const regionPredators = REGION_PREDATORS[regionAt(lat, lon)] ?? []
  return { terrain, lat, lon, inWater, nearWaterfall, wetland, protectedByFriends, regionPredators, equipment: s.equipment }
}

let nextEntryId = 2

function newSeed(): number {
  // Dev-only deterministic seed via ?seed=<n> for reproducible layout tests.
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    const p = new URLSearchParams(window.location.search).get('seed')
    if (p !== null && /^\d+$/.test(p)) return Number(p) >>> 0
  }
  return Math.floor(gameRandom() * 0xffffffff)
}

/**
 * Whose chief sends the drum message (design.md §13.4, point 486): the village
 * of the communication slice, the one the landmark boulder stands upstream of.
 * Another people's chief has no message about that rock and sends none.
 */
export const DRUM_MESSAGE_VILLAGE = ROCK_VILLAGE_ID

/**
 * The shape the chief pays with, handed over without a word (design.md §13.3:
 * a token of goodwill passed from one people to the next, never a looted
 * thing). Its NAME and the journal entry carry it — there is no item picture in
 * this game — and it is the only half of his answer that says what to do; the
 * words say only where.
 */
export const CHIEF_REWARD_FORM: FormId = 'rock-relief'

/**
 * The settlement an utterance heard right now belongs to: the place the player
 * stands in, and nothing while he is out on the map. The journal names it
 * beside the day it was first heard (design.md §13.4).
 */
function heardIn(s: Pick<GameState, 'mode' | 'placeId'>): string | undefined {
  return s.mode === 'place' && s.placeId ? s.placeId : undefined
}

/** Carried item count against the inventory capacity (design.md §6). */
export function usedInventory(
  s: Pick<GameState, 'equipment' | 'gifts' | 'treasures'>,
): number {
  const eq = Object.values(s.equipment).reduce((a, b) => a + (b ?? 0), 0)
  const gi = Object.values(s.gifts).reduce((a, b) => a + b, 0)
  const tr = Object.values(s.treasures).reduce((a, b) => a + b, 0)
  return eq + gi + tr
}

/** Journal title/body/toast keys for each movement-penalty type (design.md §11). */
type PenaltyToast = 'penaltyJungle' | 'penaltyWater' | 'mountainNoRopeWarn' | 'penaltyCanoeLand'
const PENALTY_JOURNAL: Record<'jungle' | 'water' | 'mountain' | 'canoeOnLand', { title: string; body: string; toast: PenaltyToast }> = {
  jungle: { title: 'journal.titles.penaltyJungle', body: 'journal.penaltyJungle', toast: 'penaltyJungle' },
  water: { title: 'journal.titles.penaltyWater', body: 'journal.penaltyWater', toast: 'penaltyWater' },
  mountain: { title: 'journal.titles.mountainClimb', body: 'journal.mountainNoRope', toast: 'mountainNoRopeWarn' },
  canoeOnLand: { title: 'journal.titles.penaltyCanoeLand', body: 'journal.penaltyCanoeLand', toast: 'penaltyCanoeLand' },
}

// First-time danger warnings (design.md §14): the first time the traveller
// meets a danger situation, the journal warns of it and how to guard against
// it. Each fires once (dangerWarned travels with the checkpoint).
type DangerKey = 'unarmed' | 'desert' | 'water' | 'wetland'
const DANGER_JOURNAL: Record<DangerKey, { title: string; body: string }> = {
  unarmed: { title: 'journal.titles.dangerUnarmed', body: 'journal.dangerUnarmed' },
  desert: { title: 'journal.titles.dangerDesert', body: 'journal.dangerDesert' },
  water: { title: 'journal.titles.dangerWater', body: 'journal.dangerWater' },
  wetland: { title: 'journal.titles.dangerWetland', body: 'journal.dangerWetland' },
}

export const useGame = create<GameState>()((set, get) => ({
  ...startState(newSeed()),
  hasCheckpoint: typeof localStorage !== 'undefined' && readCheckpoints().length > 0,

  addEntry: (title, text, kind = 'event', sketch) => {
    set((s) => ({
      // The wound level colors the writing hand and leaves blood traces on
      // the entry (design.md §16).
      journal: [...s.journal, { id: ++nextEntryId, day: Math.floor(s.day), title, text, kind, sketch, wounds: s.afflictions.wounds }],
      // Do not disturb (design.md §16): entries appear silently; the journal
      // only opens automatically while the option is off.
      journalOpen: useUi.getState().journalDnd ? s.journalOpen : true,
    }))
  },

  setJournalOpen: (open) => set({ journalOpen: open }),
  setToast: (msg) => set({ toast: msg }),

  // Communication observations (design.md §13.4). The memory functions return
  // the SAME object when nothing changes, so a re-heard utterance triggers no
  // render and the journal list stays stable.
  hearUtterance: (utterance) =>
    set((s) => {
      const next = observeUtterance(s.communication, utterance, Math.floor(s.day), heardIn(s))
      return next === s.communication ? {} : { communication: next }
    }),

  hearPhrase: (phrase) =>
    set((s) => {
      const next = observePhrase(s.communication, phrase, Math.floor(s.day), heardIn(s))
      return next === s.communication ? {} : { communication: next }
    }),

  setUtteranceHypothesis: (utterance, text) =>
    set((s) => {
      const next = setHypothesis(s.communication, utterance, text)
      return next === s.communication ? {} : { communication: next }
    }),

  // The chief's drum message (point 486). Its concepts are the SPOKEN ones, so
  // they are recorded exactly like a villager's phrase: each atom on its own,
  // keeping the day and the note of an earlier hearing. The chronicle entry is
  // written once — hearing the drums a second time adds no second page.
  receiveDrumMessage: (message = 'errand') => {
    const s = get()
    const heard = observePhrase(s.communication, drumMessagePhrase(s.vocabulary, message), Math.floor(s.day), heardIn(s))
    set({ communication: heard, drumMessageHeard: { ...s.drumMessageHeard, [message]: true } })
    if (s.drumMessageHeard[message]) return
    get().addEntry(
      { key: message === 'answer' ? 'journal.titles.drumAnswer' : 'journal.titles.drumMessage' },
      { key: message === 'answer' ? 'journal.drumAnswer' : 'journal.drumMessage' },
      'hint',
      'face',
    )
  },

  requestDrumMessage: () => {
    const walk = chiefWalkState()
    const step = chiefCalled(walk, speechClock())
    // A give on the outward walk must also speak on arrival; the use key has
    // no action in that phase, but giving remains legal throughout the walk.
    setChiefWalkState(walk.phase === 'walking-out' ? { ...walk, drumOnArrival: true } : step.walk)
    if (step.beatDrums) get().sendDrumMessage()
  },

  sendDrumMessage: () => {
    const s = get()
    if (s.mode !== 'place' || s.placeId !== DRUM_MESSAGE_VILLAGE) {
      set({ toast: getStrings().toasts.chiefNoMessage })
      return
    }
    const message = currentDrumMessage(s)
    const running = useUi.getState().drumPerformance
    if (running) {
      if (message === 'answer' && running.plan.message !== 'answer') {
        useUi.setState({ deferredDrumAnswer: true })
      }
      return
    }
    const plan = drumMessagePlan(s.vocabulary, message)
    // The minute restarts when the message actually begins, including a
    // deferred answer, and both sound and hands receive this very plan.
    setChiefWalkState(chiefCalled(chiefWalkState(), speechClock()).walk)
    useUi.getState().startDrumMessage(plan)
    playDrumMessage(plan)
    set({ toast: getStrings().toasts.drumsSending })
  },

  finishDrumMessage: () => {
    const { drumPerformance, deferredDrumAnswer } = useUi.getState()
    if (!drumPerformance) return
    get().receiveDrumMessage(drumPerformance.plan.message)
    useUi.getState().clearDrumMessage()
    if (deferredDrumAnswer) get().requestDrumMessage()
  },

  callChiefOut: () => {
    const s = get()
    if (s.mode !== 'place' || !s.placeId) return
    const place = placeById(s.placeId)
    if (place.kind !== 'village') return
    // Meeting the head man still marks the buildings (§17.3), but only
    // Bambara's chief leads the traveller to a drum message.
    if (place.id !== DRUM_MESSAGE_VILLAGE) {
      set({
        orientationGiven: { ...s.orientationGiven, [place.id]: true },
        toast: getStrings().toasts.chiefNoMessage,
      })
      return
    }
    if (s.chiefOutside[place.id]) return
    // The walk itself is scene furniture; the store owns only that he is out.
    setChiefWalkState(chiefStepsOut(chiefWalkState(), speechClock()))
    set({
      chiefOutside: { ...s.chiefOutside, [place.id]: true },
      toast: getStrings().toasts.chiefStepsOut,
    })
    // Standing before the village's own head man is what orients the traveller
    // in the settlement (design.md §17): from now on the enterable buildings
    // are marked here.
    if (!s.orientationGiven[place.id]) {
      set({ orientationGiven: { ...get().orientationGiven, [place.id]: true } })
      get().addEntry(
        { key: 'journal.titles.chiefWalk' },
        { key: 'journal.chiefWalk' },
      )
    }
  },

  handArtefactToChief: () => {
    const s = get()
    // Nothing in hand, nothing to give: the bar shows the find only while it is
    // carried, so this is a no-op rather than a refusal the player can read.
    if (s.rockArtefact !== 'carried') return
    // Using it is the whole act. It goes into the hands of a chief who really
    // stands there — this village's chief, out in the open, within reach of the
    // traveller — and nowhere else; everywhere else the find simply stays.
    const beforeTheChief =
      s.mode === 'place' &&
      s.placeId === DRUM_MESSAGE_VILLAGE &&
      s.chiefOutside[s.placeId] === true &&
      withinGiveReach()
    if (!beforeTheChief) {
      set({ toast: getStrings().toasts.findNeedsChief })
      return
    }
    // What he pays with: a direction in words, and — wordlessly — the clay
    // impression. The impression is the other half of the sentence, so it is
    // handed over in the same move and recorded in the same journal entry.
    set({
      rockArtefact: 'given',
      carriedForms: s.carriedForms.includes(CHIEF_REWARD_FORM)
        ? s.carriedForms
        : [...s.carriedForms, CHIEF_REWARD_FORM],
    })
    get().addEntry(
      { key: 'journal.titles.artefactGiven' },
      { key: 'journal.artefactGiven' },
      'event',
      'face',
    )
    get().requestDrumMessage()
  },

  moveTravel: (dirX, dirZ, dt) => {
    const s = get()
    if (s.mode !== 'travel' || s.victory || s.defeat) return
    let len = Math.hypot(dirX, dirZ)
    if (len === 0) return
    const cur = worldToLatLon(s.pos.x, s.pos.z)
    const here = sampleTerrain(cur.lat, cur.lon, s.seed)

    // Afflicted steering (design.md §6): fever delirium turns movement
    // temporarily uncontrolled, dehydration makes the traveller drift.
    if (s.afflictions.fever) {
      const a = (gameRandom() - 0.5) * Math.PI * 1.4
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      ;[dirX, dirZ] = [dirX * cos - dirZ * sin, dirX * sin + dirZ * cos]
    } else if (s.afflictions.dehydration) {
      const a = (gameRandom() - 0.5) * Math.PI * 0.5
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      ;[dirX, dirZ] = [dirX * cos - dirZ * sin, dirX * sin + dirZ * cos]
    }
    len = Math.hypot(dirX, dirZ)

    // Terrain time-cost factor depends on terrain and inventory (design.md §11):
    // the relieving items act by possession, not by being held in hand.
    const tc = balance.terrainCost
    const hasCanoe = (s.equipment.canoe ?? 0) > 0
    let cost: number
    switch (here.type) {
      case 'desert':
        cost = tc.desert
        break
      case 'jungle':
        cost = (s.equipment.machete ?? 0) > 0 ? tc.jungle : tc.jungle * balance.junglePenalty
        break
      case 'mountain':
        cost = (s.equipment.rope ?? 0) > 0 ? tc.mountain : tc.mountain * balance.mountainPenalty
        break
      case 'water':
      // Enclosed sea water (design.md §11) is swum/crossed like inland water.
      case 'ocean':
        cost = waterTravelCost(hasCanoe)
        break
      default: // savanna and the like
        cost = tc.savanna
    }
    // Carrying the canoe is dead weight on ANY land (design.md §11): a
    // multiplicative penalty on top of the terrain cost — desert, savanna,
    // jungle and mountain alike. Water is exempt (there the canoe speeds up).
    if (hasCanoe && here.type !== 'water' && here.type !== 'ocean') cost *= balance.canoeLandPenalty

    let speed = balance.travelSpeed / Math.max(0.25, cost)
    if (s.afflictions.dehydration) speed *= 0.7 // §11: dehydration slows the traveller on any terrain
    const step = speed * dt
    const nx = s.pos.x + (dirX / len) * step
    const nz = s.pos.z + (dirZ / len) * step
    let next = worldToLatLon(nx, nz)
    let nextT = sampleTerrain(next.lat, next.lon, s.seed)
    let tx = nx
    let tz = nz
    const blockedAt = (px: number, pz: number) => travelBlockedAt(px, pz, s.seed)
    // Already standing in blocked water (point 1212: a wading animal's collision
    // push once left him there): a step headed toward the nearest open spot is
    // allowed, so the border can hold him out but never hold him in. "Toward"
    // means within the balance cone AND actually closer, so he can neither creep
    // sideways along a closed sea nor overshoot the exit with a long step.
    const exit = isBlocked(here.type, cur.lat, cur.lon)
      ? findFreeSpot(s.pos.x, s.pos.z, {
          step: balance.strandedExit.searchStep,
          maxRadius: balance.strandedExit.searchRadius,
          accept: (px, pz) => !blockedAt(px, pz),
          fallback: [s.pos.x, s.pos.z],
        })
      : null
    devAssert(exit === null || exit.found, 'travel-stranded', () => `no open spot within ${balance.strandedExit.searchRadius} of ${s.pos.x.toFixed(2)}/${s.pos.z.toFixed(2)}`)
    let towardExit = false
    if (exit?.found === true) {
      const ex = exit.pos[0] - s.pos.x
      const ez = exit.pos[1] - s.pos.z
      const d = Math.hypot(ex, ez)
      towardExit =
        d > 0 &&
        ((nx - s.pos.x) * ex + (nz - s.pos.z) * ez) / (d * step) >= balance.strandedExit.minHeadingCos &&
        Math.hypot(exit.pos[0] - nx, exit.pos[1] - nz) < d // a long step must not overshoot past the exit
    }
    if (!towardExit && isBlocked(nextT.type, next.lat, next.lon)) {
      // SLIDE along the boundary rather than stopping dead (point 316): a
      // swimmer pushed against the ocean by the river current had no lateral
      // escape and was stuck for good in the delta's mouth notch. Only a
      // genuine dead end — every direction in the fan blocked — still reports
      // the blocked notice.
      const slid = slideAlongBlocked(s.pos.x, s.pos.z, nx - s.pos.x, nz - s.pos.z, blockedAt)
      if (!slid) {
        set({ toast: getStrings().toasts.oceanBlocked })
        return
      }
      tx = slid.x
      tz = slid.z
      next = worldToLatLon(tx, tz)
      nextT = sampleTerrain(next.lat, next.lon, s.seed)
    }
    // Movement-penalty warning (design.md §11): the first time a missing item
    // slows the traveller — a machete in the jungle, a canoe in water, a rope
    // in the mountains — or a carried canoe drags on land, announce it once in
    // the journal (with a toast); after
    // that the standing status-bar hint carries it silently.
    const penalty = movementPenalty(nextT.type, s.equipment)
    if (penalty && !s.penaltyJournaled[penalty]) {
      const j = PENALTY_JOURNAL[penalty]
      set({
        penaltyJournaled: { ...s.penaltyJournaled, [penalty]: true },
        toast: getStrings().toasts[j.toast],
      })
      get().addEntry({ key: j.title }, { key: j.body })
    }

    // First-time danger warnings (design.md §14): the first travel without a
    // rifle, the first desert, water and fever-prone jungle each warn once and
    // advise the protecting item. Kept separate from the mobility penalty above
    // (attack/health danger vs. slowdown).
    const warn = (key: DangerKey) => {
      const d = DANGER_JOURNAL[key]
      set((st) => ({ dangerWarned: { ...st.dangerWarned, [key]: true } }))
      get().addEntry({ key: d.title }, { key: d.body })
    }
    if (!s.dangerWarned.unarmed && (s.equipment.rifle ?? 0) <= 0) warn('unarmed')
    if (!s.dangerWarned.desert && nextT.type === 'desert') warn('desert')
    if (!s.dangerWarned.water && (nextT.type === 'water' || nextT.type === 'ocean')) {
      // The crocodile warning acknowledges a canoe already in the pack instead
      // of advising the traveller to use what they are already using (§14).
      if ((s.equipment.canoe ?? 0) > 0) {
        set((st) => ({ dangerWarned: { ...st.dangerWarned, water: true } }))
        get().addEntry({ key: DANGER_JOURNAL.water.title }, { key: 'journal.dangerWaterCanoe' })
      } else {
        warn('water')
      }
    }
    // The 'wetland' warning covers the fever-prone jungle.
    if (!s.dangerWarned.wetland && nextT.type === 'jungle') warn('wetland')

    const dayDelta = step * balance.daysPerUnit * cost
    const foodDelta = dayDelta * balance.foodPerDay
    const newFood = Math.max(0, s.foodDays - foodDelta)
    const newDay = clampDay(s.day + dayDelta, START_YEAR)

    const patch: Partial<GameState> = { pos: { x: tx, z: tz }, day: newDay, foodDays: newFood }

    const newRegion = regionAt(next.lat, next.lon)
    if (newRegion !== s.region) patch.region = newRegion
    const ex = withExplored(s.explored, next.lat, next.lon)
    if (ex) patch.explored = ex
    set(patch)

    // Fall risk while climbing a mountain without a rope (design.md §7/§11):
    // a light or severe wound, and possibly the loss of a carried item. Gated
    // like the other random hazards so the deterministic suites stay stable.
    if (
      balance.randomEventsEnabled &&
      nextT.type === 'mountain' &&
      (s.equipment.rope ?? 0) <= 0 &&
      gameRandom() < balance.mountainFall.chancePerDay * dayDelta
    ) {
      get().applyMountainFall()
    }

    if (!s.visitedRegions.includes(newRegion)) {
      set((st) => ({ visitedRegions: [...st.visitedRegions, newRegion] }))
      get().addEntry(
        { key: 'journal.titles.region', params: { region: newRegion } },
        { key: 'journal.regionEntry', params: { region: newRegion } },
        'event',
        REGION_SKETCHES[newRegion],
      )
    }
    if (!s.foodWarned && newFood < 7 && newFood > 0) {
      set({ foodWarned: true })
      get().addEntry({ key: 'journal.titles.foodLow' }, { key: 'journal.foodLow' })
    }
    if (!s.foodOutWarned && newFood === 0) {
      set({ foodOutWarned: true })
      get().addEntry({ key: 'journal.titles.foodOut' }, { key: 'journal.foodOut' })
    }

    // Free camps (design.md §6): a stocked camp risks being looted while
    // time passes; returning to a looted camp reveals the loss.
    if (s.freeCamps.length > 0) {
      let camps = get().freeCamps
      let changed = false
      camps = camps.map((c) => {
        if (!c.looted && bagItemCount(c.items) > 0 && gameRandom() < balance.camps.lootChancePerDay * dayDelta) {
          changed = true
          return { ...c, looted: true, items: emptyBag() }
        }
        return c
      })
      const found = camps.find(
        (c) => c.looted && Math.hypot(c.lat - next.lat, c.lon - next.lon) <= balance.camps.campRadiusDeg,
      )
      if (found) {
        camps = camps.filter((c) => c.id !== found.id)
        changed = true
        get().addEntry({ key: 'journal.titles.campLooted' }, { key: 'journal.campLooted' })
      }
      if (changed) set({ freeCamps: camps })
    }

    // Discovery bounty (design.md §10): sighting a landmark registers the
    // discovery; the money is credited on the next port visit. The journal
    // announces every discovery (design.md §16), flavored by its kind.
    for (const lm of LANDMARK_POINTS) {
      if (Math.hypot(lm.lat - next.lat, lm.lon - next.lon) > balance.economy.discoverRadiusDeg) continue
      if (get().landmarksSeen.includes(lm.id)) continue
      set((st) => ({
        landmarksSeen: [...st.landmarksSeen, lm.id],
        pendingBounties: [...st.pendingBounties, { kind: 'landmark' as const, id: lm.id }],
        toast: getStrings().toasts.discovered(getStrings().landmarks[lm.id]),
      }))
      get().addEntry(
        { key: 'journal.titles.landmarkDiscovered', params: { landmark: lm.id, kind: lm.kind } },
        { key: 'journal.landmarkDiscovered', params: { landmark: lm.id, kind: lm.kind } },
      )
    }

    get().tickHealth(dayDelta, here.type, next.lat, next.lon)
    get().tickEvents(dayDelta, here.type, next.lat, next.lon)
    get().tickDeadline(newDay)
  },

  driftCurrent: (dt) => {
    const s = get()
    if (s.mode !== 'travel' || s.victory || s.defeat) return
    const ll = worldToLatLon(s.pos.x, s.pos.z)
    const ter = sampleTerrain(ll.lat, ll.lon, s.seed)
    // The current only sweeps while the traveller is on the water (design.md §11).
    if (ter.type !== 'water' && ter.type !== 'ocean') return
    // Without a canoe the traveller is far more at the current's mercy; a canoe
    // rides it under control (design.md §11). One shared formula with the
    // sea-mouth escapability sweep (systems/current.ts, point 316).
    const hasCanoe = (s.equipment.canoe ?? 0) > 0
    const drift = currentDriftDegPerSecond(ll.lat, ll.lon, hasCanoe)
    if (drift.lat === 0 && drift.lon === 0) return
    const step = Math.min(dt, 0.1)
    let nlat = ll.lat + drift.lat * step
    let nlon = ll.lon + drift.lon * step
    let nt = sampleTerrain(nlat, nlon, s.seed)
    if (isBlocked(nt.type, nlat, nlon)) {
      // The current never sweeps INTO blocked open ocean — but it must not stop
      // dead against it either (point 316): a drift pinned head-on at the coast
      // used to freeze while the traveller stood in a mouth pocket. The same
      // resolve the overland move uses lets it run ALONG the boundary instead,
      // and only a genuinely enclosed direction fan cancels the drift outright.
      const from = latLonToWorld(ll.lat, ll.lon)
      const to = latLonToWorld(nlat, nlon)
      const slid = slideAlongBlocked(from.x, from.z, to.x - from.x, to.z - from.z, (px, pz) => {
        const p = worldToLatLon(px, pz)
        return isBlocked(sampleTerrain(p.lat, p.lon, s.seed).type, p.lat, p.lon)
      })
      if (!slid) return
      const ln = worldToLatLon(slid.x, slid.z)
      nlat = ln.lat
      nlon = ln.lon
      nt = sampleTerrain(nlat, nlon, s.seed)
    }
    const nw = latLonToWorld(nlat, nlon)
    // Being swept covers ground, so time and provisions advance too (design.md
    // §11): otherwise the current would move the traveller for free. The cost
    // matches water travel over the drifted distance.
    const driftDist = Math.hypot(nw.x - s.pos.x, nw.z - s.pos.z)
    const cost = waterTravelCost(hasCanoe)
    const dayDelta = driftDist * balance.daysPerUnit * cost
    const newDay = clampDay(s.day + dayDelta, START_YEAR)
    set({
      pos: { x: nw.x, z: nw.z },
      day: newDay,
      foodDays: Math.max(0, s.foodDays - dayDelta * balance.foodPerDay),
    })
    // Passing time still drains/regenerates health and counts toward the
    // deadline while drifting (thirst resets on fresh water only — tickHealth's
    // canDrink; the sea never quenches).
    get().tickHealth(dayDelta, nt.type, nlat, nlon)
    get().tickDeadline(newDay)
  },

  /**
   * Multi-year deadline (design.md §5): staged warnings, defeat on expiry.
   */
  tickDeadline: (day: number) => {
    const s = get()
    if (s.defeat || s.victory) return
    const dl = balance.deadline
    // TEMPORARY (design.md §5.1): with the deadline suspended the expedition
    // never ends on time — no recall, and no staged warnings for a limit that
    // is not enforced. The calendar's ceiling (clampDay) stops time instead.
    if (!dl.enabled) return
    if (day >= dl.days) {
      set({ defeat: 'deadline', journalOpen: false })
      return
    }
    if (s.deadlineWarned < 2 && day >= dl.days * dl.warning2) {
      set({ deadlineWarned: 2 })
      get().addEntry({ key: 'journal.titles.deadline2' }, { key: 'journal.deadline2' })
    } else if (s.deadlineWarned < 1 && day >= dl.days * dl.warning1) {
      set({ deadlineWarned: 1 })
      get().addEntry({ key: 'journal.titles.deadline1' }, { key: 'journal.deadline1' })
    }
  },

  successorTakeOver: () => {
    if (!get().loadCheckpoint()) return false
    const s = get()
    // Clamp the resumed date at the calendar ceiling like every other
    // day-advancing path (§5.1, point 24): a successor taking over near the end
    // of the game window must not push the day past 31.12.1895.
    const day = clampDay(s.day + balance.deadline.successorDayPenalty, START_YEAR)
    // Warnings already passed at the resumed date stay silent.
    const dl = balance.deadline
    const warned = day >= dl.days * dl.warning2 ? 2 : day >= dl.days * dl.warning1 ? 1 : 0
    set({ day, deadlineWarned: warned })
    get().addEntry({ key: 'journal.titles.successor' }, { key: 'journal.successor' })
    return true
  },

  tickEvents: (dayDelta, terrain, lat, lon) => {
    const s = get()
    if (s.defeat || s.victory || !balance.randomEventsEnabled) return
    if (s.eventCooldown > 0) {
      set({ eventCooldown: s.eventCooldown - dayDelta })
      return
    }
    const ctx = buildEventContext(s, terrain, lat, lon)
    const outcome = rollEvent(ctx, dayDelta, gameRandom)
    if (!outcome) return
    set({ eventCooldown: balance.events.cooldownDays * (0.75 + gameRandom() * 0.5) })
    get().applyEventOutcome(outcome)
  },

  /** Apply a resolved event to the state and report it (design.md §16). */
  applyEventOutcome: (o: EventOutcome) => {
    const s = get()
    const animal =
      o.kind === 'lionAttack' ? 'lion'
      : o.kind === 'cheetahAttack' ? 'cheetah'
      : o.kind === 'leopardAttack' ? 'leopard'
      : o.kind === 'hyenaAttack' ? 'hyena'
      : o.kind === 'snakeBite' ? 'snake'
      : 'crocodile'
    switch (o.kind) {
      case 'lionAttack':
      case 'cheetahAttack':
      case 'leopardAttack':
      case 'hyenaAttack':
      case 'snakeBite':
      case 'crocodileAttack': {
        if (o.result === 'fatal') {
          set({ health: 0, defeat: 'death', deathCause: 'eaten', journalOpen: false })
          return
        }
        if (o.result === 'light') {
          // A fresh wound restarts the natural-healing clock (design.md §6).
          set({ afflictions: { ...s.afflictions, wounds: Math.max(s.afflictions.wounds, 1) as 0 | 1 | 2 }, woundHealDays: 0 })
        } else if (o.result === 'severe') {
          set({ afflictions: { ...s.afflictions, wounds: 2 }, woundHealDays: 0 })
        }
        if (o.rescued) {
          // Natives of the friend region rushed to help (design.md §12).
          const cur = worldToLatLon(s.pos.x, s.pos.z)
          const village = nearestFriendVillage(cur.lat, cur.lon, s.honoredFriend)
          get().addEntry(
            { key: 'journal.titles.rescue' },
            { key: 'journal.friendRescue', params: { animal, people: village?.peopleId ?? '', result: o.result } },
          )
          return
        }
        get().addEntry(
          { key: 'journal.titles.attack' },
          { key: 'journal.animalAttack', params: { animal, result: o.result } },
        )
        return
      }
      case 'robberAttack': {
        if (o.result === 'robbed') {
          set({ money: Math.max(0, s.money - (o.money ?? 0)) })
          if (gameRandom() < 0.4) {
            set({ afflictions: { ...s.afflictions, wounds: Math.max(s.afflictions.wounds, 1) as 0 | 1 | 2 }, woundHealDays: 0 })
          }
        }
        if (o.rescued) {
          const cur = worldToLatLon(s.pos.x, s.pos.z)
          const village = nearestFriendVillage(cur.lat, cur.lon, s.honoredFriend)
          get().addEntry(
            { key: 'journal.titles.rescue' },
            { key: 'journal.friendRescueRobbers', params: { people: village?.peopleId ?? '' } },
          )
          return
        }
        get().addEntry(
          { key: 'journal.titles.robbery' },
          { key: 'journal.robbery', params: { result: o.result, money: o.money ?? 0 } },
        )
        return
      }
      case 'fever': {
        if (s.afflictions.fever) return
        set({ afflictions: { ...s.afflictions, fever: true } })
        get().addEntry({ key: 'journal.titles.fever' }, { key: 'journal.feverOn' })
        return
      }
      case 'sunblindness': {
        if (s.afflictions.sunblind) return
        set({
          afflictions: { ...s.afflictions, sunblind: true },
          sunblindRecovery: balance.health.sunblindRecoveryDays,
        })
        get().addEntry({ key: 'journal.titles.sunblind' }, { key: 'journal.sunblindOn' })
        return
      }
      case 'sandstorm': {
        set({ day: clampDay(s.day + (o.daysLost ?? 0.5), START_YEAR) })
        get().addEntry({ key: 'journal.titles.sandstorm' }, { key: 'journal.sandstorm' })
        return
      }
      case 'waterfallSweep': {
        // Swept over the falls (design.md §11/§14): injuries and the loss
        // of a large part of the inventory.
        const gifts = { ...s.gifts }
        for (const k of Object.keys(gifts) as (keyof typeof gifts)[]) gifts[k] = Math.floor(gifts[k] / 2)
        const equipment = { ...s.equipment }
        const droppable = (Object.keys(equipment) as EquipmentId[]).filter((e) => e !== 'shovel' && (equipment[e] ?? 0) > 0)
        if (droppable.length > 0) {
          const drop = droppable[Math.floor(gameRandom() * droppable.length)]
          equipment[drop] = (equipment[drop] ?? 1) - 1
        }
        set({
          gifts,
          equipment,
          foodDays: s.foodDays * 0.7,
          afflictions: { ...s.afflictions, wounds: gameRandom() < 0.5 ? 2 : Math.max(s.afflictions.wounds, 1) as 0 | 1 | 2 },
          woundHealDays: 0,
        })
        get().addEntry({ key: 'journal.titles.sweptAway' }, { key: 'journal.sweptAway' })
        return
      }
      case 'findRemains': {
        set({ money: s.money + (o.money ?? 0) })
        get().addEntry(
          { key: 'journal.titles.discovery' },
          { key: 'journal.findRemains', params: { money: o.money ?? 0 } },
        )
        return
      }
    }
  },

  applyMountainFall: () => {
    const s = get()
    const severe = gameRandom() < balance.mountainFall.severeShare
    const wounds = (severe ? 2 : Math.max(s.afflictions.wounds, 1)) as 0 | 1 | 2
    // A fall may tear a carried item loose (not the shovel — the goal tool).
    const equipment = { ...s.equipment }
    let lostItem = false
    if (gameRandom() < balance.mountainFall.itemLossChance) {
      const droppable = (Object.keys(equipment) as EquipmentId[]).filter(
        (e) => e !== 'shovel' && (equipment[e] ?? 0) > 0,
      )
      if (droppable.length > 0) {
        const drop = droppable[Math.floor(gameRandom() * droppable.length)]
        equipment[drop] = (equipment[drop] ?? 1) - 1
        lostItem = true
      }
    }
    set({ afflictions: { ...s.afflictions, wounds }, equipment, woundHealDays: 0 })
    get().addEntry(
      { key: 'journal.titles.mountainFall' },
      { key: lostItem ? 'journal.mountainFallItem' : 'journal.mountainFall' },
    )
  },

  debugTriggerMountainFall: () => {
    if (get().defeat || get().victory) return
    get().applyMountainFall()
  },

  predatorContact: (predator) => {
    const s = get()
    // Touching a wandering predator counts as its attack (design.md §14/§19),
    // rate-limited by the shared event cooldown and suppressed with the
    // random-event system. Every predator attacks on contact, not just the lion.
    if (s.defeat || s.victory || !balance.randomEventsEnabled || s.eventCooldown > 0) return
    const kind: EventKind =
      predator === 'cheetah' ? 'cheetahAttack'
      : predator === 'leopard' ? 'leopardAttack'
      : predator === 'hyena' ? 'hyenaAttack'
      : predator === 'crocodile' ? 'crocodileAttack' // §14.2 rules: machete always, rifle only from the canoe
      : 'lionAttack'
    const cur = worldToLatLon(s.pos.x, s.pos.z)
    const here = sampleTerrain(cur.lat, cur.lon, s.seed)
    const ctx = buildEventContext(s, here.type, cur.lat, cur.lon)
    set({ eventCooldown: balance.events.cooldownDays * (0.75 + gameRandom() * 0.5) })
    get().applyEventOutcome(resolveEvent(kind, ctx, gameRandom))
  },

  debugTriggerEvent: (kind) => {
    const s = get()
    if (s.defeat || s.victory) return
    const cur = worldToLatLon(s.pos.x, s.pos.z)
    const here = sampleTerrain(cur.lat, cur.lon, s.seed)
    const ctx = buildEventContext(s, here.type, cur.lat, cur.lon)
    get().applyEventOutcome(resolveEvent(kind, ctx, gameRandom))
  },

  /**
   * Health per travelled day (design.md §6): dehydration follows from
   * sustained travel away from fresh water once the canteen (if any) is
   * empty, afflictions and starvation drain
   * health, sun blindness heals only outside the desert, and at zero
   * health the expedition is lost (§15).
   */
  tickHealth: (dayDelta: number, terrain: string, lat: number, lon: number) => {
    const s = get()
    if (s.defeat) return
    const hb = balance.health
    const a = { ...s.afflictions }

    // Water (§6/§11): fresh water in reach — travelling on water or along a
    // river or lake shore — counts as drinking, refilling the canteen and
    // resetting thirst. Away from it the canteen drains (slowly off the desert,
    // fast in it); once the reserve is empty, thirst builds up over sustained
    // travel before the dehydration affliction sets in, so bank flicker never
    // toggles it. Without a canteen there is no reserve, so thirst builds
    // whenever fresh water is out of reach.
    const hasCanteen = (s.equipment.canteen ?? 0) > 0
    // Only FRESH water quenches (point 208 A4): salt water is not drinkable, so
    // the sea — even the swimmable coastal band — never refills the canteen or
    // cures desert thirst (design.md §6.1). Swimming stays allowed; it just does
    // not quench.
    const canDrink =
      terrain === 'water' ||
      riverDistance(lat, lon, 0.25) < 0.08 ||
      lakeDistance(lat, lon, 0.25) < 0.08
    let canteenFill = s.canteenFill
    let dryDays = s.dryDays
    if (canDrink) {
      canteenFill = 1
      dryDays = 0
    } else {
      if (hasCanteen) {
        const perDay = terrain === 'desert' ? hb.canteenDesertDrainPerDay : hb.canteenDrainPerDay
        const drainRate = perDay / hb.canteenCapacity // fraction of a full canteen per day
        canteenFill = Math.max(0, canteenFill - drainRate * dayDelta)
      }
      const reserve = hasCanteen ? canteenFill : 0
      dryDays = reserve <= 0 ? s.dryDays + dayDelta : 0
    }
    const dehydrated = dryDays >= hb.dehydrationOnsetDays
    if (dehydrated && !a.dehydration) {
      a.dehydration = true
      get().addEntry({ key: 'journal.titles.dehydration' }, { key: 'journal.dehydrationOn' })
    } else if (!dehydrated && a.dehydration) {
      a.dehydration = false
      get().addEntry({ key: 'journal.titles.recovery' }, { key: 'journal.dehydrationOver' })
    }

    // Sun blindness heals only outside the desert (§6).
    let sunblindRecovery = s.sunblindRecovery
    if (a.sunblind && terrain !== 'desert') {
      sunblindRecovery -= dayDelta
      if (sunblindRecovery <= 0) {
        a.sunblind = false
        get().addEntry({ key: 'journal.titles.recovery' }, { key: 'journal.sunblindOver' })
      }
    }

    // Natural wound healing (design.md §6): while fed, a severe wound
    // subsides to a light one and a light wound closes on its own — recovery
    // without medicine is possible, medicine stays the instant cure.
    let woundHealDays = s.woundHealDays
    if (a.wounds > 0 && s.foodDays > 0) {
      woundHealDays += dayDelta
      const stageDays = a.wounds === 2 ? hb.woundHealSevereDays : hb.woundHealLightDays
      if (woundHealDays >= stageDays) {
        woundHealDays = 0
        a.wounds = (a.wounds - 1) as 0 | 1 | 2
        get().addEntry(
          { key: 'journal.titles.recovery' },
          { key: a.wounds === 0 ? 'journal.woundHealed' : 'journal.woundEased' },
        )
      }
    } else if (a.wounds === 0) {
      woundHealDays = 0
    }

    let drain = 0
    if (s.foodDays <= 0) drain += hb.starvationDrain
    if (a.fever) drain += hb.feverDrain
    if (a.dehydration) drain += hb.dehydrationDrain
    if (a.sunblind) drain += hb.sunblindDrain
    if (a.wounds === 1) drain += hb.woundLightDrain
    if (a.wounds === 2) drain += hb.woundSevereDrain

    let health = s.health
    if (drain > 0) {
      health = Math.max(0, health - drain * dayDelta)
    } else if (s.foodDays > 0) {
      health = Math.min(hb.max, health + hb.regenPerDay * dayDelta)
    }

    const wasPoor = healthState(s.health) === 'poor'
    set({ health, afflictions: a, sunblindRecovery, dryDays, canteenFill, woundHealDays })
    if (!wasPoor && healthState(health) === 'poor' && health > 0) {
      get().addEntry({ key: 'journal.titles.healthPoor' }, { key: 'journal.healthPoor' })
    }

    // Close to death near a friend region's villages (design.md §12): the
    // inhabitants hurry over with food and tend the traveller (fever and
    // wounds cured).
    if (health > 0 && healthState(health) === 'poor') {
      const rep = balance.reputation
      if (s.day - s.lastFriendAidDay >= rep.friendAidCooldownDays) {
        const cur = worldToLatLon(s.pos.x, s.pos.z)
        const village = nearestFriendVillage(cur.lat, cur.lon, s.honoredFriend)
        if (village) {
          set((st) => ({
            lastFriendAidDay: st.day,
            foodDays: Math.max(st.foodDays, 7),
            afflictions: { ...st.afflictions, fever: false, wounds: 0 },
          }))
          get().addEntry(
            { key: 'journal.titles.rescue' },
            { key: 'journal.friendAid', params: { people: village.peopleId ?? village.id } },
          )
          return
        }
      }
    }

    if (health <= 0) {
      const cause: DeathCause = a.wounds === 2 ? 'wounds'
        : a.fever ? 'fever'
        : a.dehydration ? 'dehydration'
        : a.sunblind ? 'sunblind'
        : s.foodDays <= 0 ? 'starvation'
        : 'wounds'
      // Death (design.md §15): no more entries — the remains report takes
      // over in the defeat overlay.
      set({ defeat: 'death', deathCause: cause, journalOpen: false })
    }
  },

  useMedicine: () => {
    const s = get()
    if (s.defeat || s.victory) return
    const strings = getStrings()
    if (!s.equipment.medicine || s.equipment.medicine <= 0) {
      set({ toast: strings.toasts.noMedicine })
      return
    }
    if (!s.afflictions.fever && s.afflictions.wounds === 0) {
      set({ toast: strings.toasts.medicineNotNeeded })
      return
    }
    set({
      equipment: { ...s.equipment, medicine: s.equipment.medicine - 1 },
      afflictions: { ...s.afflictions, fever: false, wounds: 0 },
    })
    get().addEntry({ key: 'journal.titles.recovery' }, { key: 'journal.medicineUsed' })
  },

  debugSetAffliction: (kind, value) => {
    const s = get()
    const a = { ...s.afflictions, [kind]: value } as Afflictions
    const patch: Partial<GameState> = { afflictions: a }
    if (kind === 'sunblind' && value === true) patch.sunblindRecovery = balance.health.sunblindRecoveryDays
    set(patch)
  },

  recordLoomCloth: (id, finished) => {
    if (!Number.isSafeInteger(finished) || finished <= 0) return
    const s = get()
    if (s.mode !== 'place' || s.placeId !== id || placeById(id).kind !== 'village') return
    const current = s.placeLoomCloth[id] ?? initialLoomCloth(s.seed, id)
    set({ placeLoomCloth: { ...s.placeLoomCloth, [id]: addLoomCloth(current, finished) } })
  },

  enterPlace: (id) => {
    const s = get()
    const place = placeById(id)
    const first = !s.visitedPlaces.includes(id)
    // Arrival journaling (design.md §16, point 394): the FIRST entry into any
    // walkable scene writes that place's own entry, a later one writes only
    // when the modelled situation moved. Read before the state is replaced.
    const firstEntry = !s.enteredPlaces.includes(id)
    const situation = placeSituationAt(place, s.day, START_YEAR)
    const storedSituation = s.placeSituations[id]
    // A settlement entered always has its chief indoors (design.md §13.4): the
    // walk is scene furniture and starts over, and the coarse flag with it. It
    // stands HERE, past every read that can throw and against the set that
    // clears the flag, so the two halves of him never part company.
    resetChiefWalk()
    useUi.getState().clearDrumMessage()
    set({
      mode: 'place',
      placeId: id,
      chiefOutside: {},
      // §2.5: only an enter OUT of the bird's-eye view has a fresh panorama
      // capture of this settlement's horizon. A place→place enter, a ferry
      // passage and a resumed snapshot all start from inside a place — they
      // fall back to the geometry backdrop instead of a stale earlier band.
      enteredFromTravel: s.mode !== 'place',
      // Place membership defines the region shown/used while inside (§4.5).
      // Every current place already sits in its declared region (place.region
      // === regionAt); this stays authoritative if a future place is off-band.
      region: place.region,
      visitedPlaces: first ? [...s.visitedPlaces, id] : s.visitedPlaces,
      enteredPlaces: firstEntry ? [...s.enteredPlaces, id] : s.enteredPlaces,
      // The situation just journaled — compared against on the next entry.
      placeSituations: { ...s.placeSituations, [id]: situation },
      placeLoomCloth: place.kind === 'village' && s.placeLoomCloth[id] === undefined
        ? { ...s.placeLoomCloth, [id]: initialLoomCloth(s.seed, id) }
        : s.placeLoomCloth,
      // A first-visited village is itself a bounty-worthy discovery (§10).
      pendingBounties:
        first && place.kind === 'village'
          ? [...s.pendingBounties, { kind: 'village' as const, id }]
          : s.pendingBounties,
      // Fresh port, fresh bazaar quotes (design.md §10).
      bazaarQuotes: {},
      toast: null,
    })
    if (place.kind === 'port') {
      // Discovery bounties are paid out on reaching a port (design.md §10).
      const pending = get().pendingBounties
      if (pending.length > 0) {
        const e = balance.economy
        const amount = pending.reduce(
          (sum, b) => sum + (b.kind === 'village' ? e.bountyVillage : e.bountyLandmark),
          0,
        )
        // Pass the discovered ids (comma-joined, by kind) so the journal can
        // name exactly which discoveries earned the transfer (design.md §10).
        const villages = pending.filter((b) => b.kind === 'village').map((b) => b.id).join(',')
        const landmarks = pending.filter((b) => b.kind === 'landmark').map((b) => b.id).join(',')
        set((st) => ({ money: st.money + amount, pendingBounties: [] }))
        get().addEntry(
          { key: 'journal.titles.bounty' },
          { key: 'journal.bounty', params: { amount, count: pending.length, villages, landmarks } },
        )
      }
    }
    // Every walkable place is journaled on its first entry (design.md §16,
    // point 394) — a port, a village and a monument share nothing but the fact
    // of arrival, so each writes its OWN text. On a later entry only a CHANGED
    // situation earns an entry: the rinderpest phase of a village (point 170),
    // the Nile flood at Giza, Berbera's fair season. A place whose situation is
    // unchanged (or was never journaled, as in a legacy save) stays silent, so
    // the entry never spams; a port still writes its arrival entry.
    if (firstEntry) {
      const entry = firstArrivalEntry(place, situation)
      get().addEntry(entry.title, entry.text, 'event', entry.sketch)
    } else if (situationChanged(storedSituation, situation)) {
      const entry = returnArrivalEntry(place, storedSituation as string, situation)
      get().addEntry(entry.title, entry.text, 'event', entry.sketch)
    } else if (place.kind === 'port') {
      get().addEntry(
        { key: 'journal.titles.arrival', params: { place: id } },
        { key: 'journal.portArrival', params: { place: id } },
        'event',
        'harbor',
      )
    }
    // The port checkpoint is taken AFTER the arrival entry (design.md §18), so
    // a successor resuming from it finds that arrival in his journal — saving
    // first left the entry outside its own snapshot.
    if (place.kind === 'port') get().saveCheckpoint()
    // Honored Friend (design.md §12): food and medicine free of charge in
    // every village of the region — granted when needed.
    if (place.kind === 'village' && s.honoredFriend[place.region]) {
      const rep = balance.reputation
      const st = get()
      const needsFood = st.foodDays < rep.friendVillageFoodDays
      const needsMedicine = (st.equipment.medicine ?? 0) === 0 && usedInventory(st) < balance.inventoryCapacity
      if (needsFood || needsMedicine) {
        set({
          foodDays: Math.max(st.foodDays, rep.friendVillageFoodDays),
          equipment: needsMedicine ? { ...st.equipment, medicine: 1 } : st.equipment,
        })
        get().addEntry(
          { key: 'journal.titles.friendSupplies' },
          { key: 'journal.friendSupplies', params: { people: place.peopleId ?? id } },
        )
      }
    }
  },

  /** Present a carried valuable to the villagers (design.md §8): once per
   *  village; a revered or rejected valuable's reaction goes into the journal,
   *  an indifferent one is a toast. */
  presentValuable: (treasure) => {
    const s = get()
    if ((s.treasures[treasure] ?? 0) <= 0) return
    const strings = getStrings()
    const place = s.mode === 'place' && s.placeId ? placeById(s.placeId) : null
    // Showing a treasure needs somebody who looks at it: nobody is out on the
    // map, a bazaar only puts a price on it, and the monument site is as empty
    // of onlookers as the open country around it.
    if (!place) {
      set({ toast: strings.toasts.valuableNobodyHere })
      return
    }
    if (place.kind === 'port') {
      set({ toast: strings.toasts.valuableBazaar })
      return
    }
    if (place.kind !== 'village') {
      set({ toast: strings.toasts.valuableNobodyAtMonument })
      return
    }
    const id = place.id
    if (s.valuableShown[id]) {
      set({ toast: strings.toasts.valuableAlreadyShown })
      return
    }
    const values = REGION_VALUES[place.region]
    const material = treasure === 'statue' ? null : treasure
    set((st) => ({ valuableShown: { ...st.valuableShown, [id]: true } }))
    if (material && values.rejected.includes(material)) {
      get().addEntry(
        { key: 'journal.titles.valuableReaction' },
        { key: 'journal.valuableRejected', params: { people: place.peopleId ?? id, treasure } },
      )
    } else if (!material || values.revered.includes(material)) {
      get().addEntry(
        { key: 'journal.titles.valuableReaction' },
        { key: 'journal.valuableRevered', params: { people: place.peopleId ?? id, treasure } },
      )
    } else {
      // Neither revered nor rejected here: the showing still counts, but the
      // reaction is a shrug — a toast, not a journal entry.
      set({ toast: strings.toasts.valuableIndifferent })
    }
  },

  leavePlace: () => {
    const s = get()
    if (!s.placeId) return
    const place = placeById(s.placeId)
    const p = latLonToWorld(place.lat, place.lon)
    // Exit just past the enter radius so the "Space to enter" hint does not
    // reappear the instant the traveller lands back on the map (design.md §2.3):
    // re-entry is now a deliberate Space press, so no debounce is needed — only
    // this clean exit offset. Bazaar quotes are per-port, so they expire on
    // leaving (design.md §10).
    set({
      mode: 'travel',
      placeId: null,
      enteredFromTravel: false,
      pos: { x: p.x, z: p.z + balance.placeEnterRadius + 0.5 },
      bazaarQuotes: {},
    })
  },

  buy: (good) => {
    const s = get()
    const place = s.placeId ? placeById(s.placeId) : null
    // Native villages trade in gifts, ports in money (design.md §9/§10).
    if (place?.kind === 'village') {
      const g = good as EquipmentId | 'food'
      const price = giftPriceOfGood(g)
      if (totalGifts(s.gifts) < price) {
        set({ toast: getStrings().toasts.notEnoughGifts })
        return
      }
      if (g !== 'food' && usedInventory(s) >= balance.inventoryCapacity) {
        set({ toast: getStrings().toasts.inventoryFull })
        return
      }
      const gifts = spendGifts(s.gifts, price)
      if (g === 'food') {
        set({ gifts, foodDays: s.foodDays + balance.foodUnitDays, toast: getStrings().toasts.boughtFood })
      } else {
        set({
          gifts,
          equipment: { ...s.equipment, [g]: (s.equipment[g] ?? 0) + 1 },
          toast: getStrings().toasts.bought(getStrings().equipment[g]),
        })
      }
      return
    }
    const price = priceOfGood(good)
    if (price === undefined || s.money < price) {
      set({ toast: getStrings().toasts.notEnoughMoney })
      return
    }
    // Inventory capacity (design.md §6): provisions travel outside the pack.
    if (good !== 'food' && usedInventory(s) >= balance.inventoryCapacity) {
      set({ toast: getStrings().toasts.inventoryFull })
      return
    }
    if (good === 'food') {
      set({ money: s.money - price, foodDays: s.foodDays + balance.foodUnitDays, toast: getStrings().toasts.boughtFood })
    } else if (good === 'gold' || good === 'silver' || good === 'emerald' || good === 'copper' || good === 'ivory') {
      const m = good as Material
      set({
        money: s.money - price,
        gifts: { ...s.gifts, [m]: s.gifts[m] + 1 },
        toast: getStrings().toasts.bought(getStrings().gifts[m]),
      })
    } else {
      const e = good as EquipmentId
      set({
        money: s.money - price,
        equipment: { ...s.equipment, [e]: (s.equipment[e] ?? 0) + 1 },
        toast: getStrings().toasts.bought(getStrings().equipment[e]),
      })
    }
  },

  sellItem: (id) => {
    const s = get()
    const place = s.placeId ? placeById(s.placeId) : null
    if (!place || (s.equipment[id] ?? 0) <= 0) return
    const nextCount = (s.equipment[id] ?? 0) - 1
    const equipment = { ...s.equipment, [id]: nextCount }
    if (place.kind === 'village') {
      // Villages pay in gifts of the material they value (design.md §9).
      const mat = REGION_VALUES[place.region].revered[0]
      const count = balance.village.sellGifts
      set({
        equipment,
        gifts: { ...s.gifts, [mat]: s.gifts[mat] + count },
        toast: getStrings().toasts.soldForGifts(getStrings().equipment[id], count),
      })
    } else {
      const amount = Math.max(1, Math.floor(priceOfGood(id) * balance.economy.equipmentSellFactor))
      set({
        equipment,
        money: s.money + amount,
        toast: getStrings().toasts.sold(getStrings().equipment[id], amount),
      })
    }
  },

  offerTreasure: (treasure) => {
    const s = get()
    if (!s.placeId || s.treasures[treasure] <= 0) return
    const region = placeById(s.placeId).region
    // Re-offering the same treasure at this port shows the standing quote, not
    // a freshly rolled one (design.md §10). The quote is cleared on leaving.
    const cached = s.bazaarQuotes[treasure]
    if (cached !== undefined) {
      useUi.getState().setBazaarBid({ treasure, amount: cached })
      return
    }
    const bid = treasureBid(treasure, region, gameRandom)
    if (bid === null) {
      // Does not fit the regional value profile — refused (design.md §10).
      useUi.getState().setBazaarBid(null)
      set({ toast: getStrings().toasts.bazaarRejected(getStrings().treasures[treasure]) })
      return
    }
    set({ bazaarQuotes: { ...s.bazaarQuotes, [treasure]: bid } })
    useUi.getState().setBazaarBid({ treasure, amount: bid })
  },

  acceptBid: () => {
    const s = get()
    const bid = useUi.getState().bazaarBid
    if (!bid || s.treasures[bid.treasure] <= 0) return
    useUi.getState().setBazaarBid(null)
    set({
      money: s.money + bid.amount,
      treasures: { ...s.treasures, [bid.treasure]: s.treasures[bid.treasure] - 1 },
      toast: getStrings().toasts.sold(getStrings().treasures[bid.treasure], bid.amount),
    })
  },

  declineBid: () => useUi.getState().setBazaarBid(null),

  buyTreasure: (treasure) => {
    const s = get()
    if (!s.placeId) return
    const price = treasureBuyPrice(treasure, placeById(s.placeId).region)
    if (price === null) return
    if (s.money < price) {
      set({ toast: getStrings().toasts.notEnoughMoney })
      return
    }
    if (usedInventory(s) >= balance.inventoryCapacity) {
      set({ toast: getStrings().toasts.inventoryFull })
      return
    }
    set({
      money: s.money - price,
      treasures: { ...s.treasures, [treasure]: s.treasures[treasure] + 1 },
      toast: getStrings().toasts.bought(getStrings().treasures[treasure]),
    })
  },

  bookFerry: (destId) => {
    const s = get()
    if (!s.placeId || s.defeat || s.victory) return
    const from = placeById(s.placeId)
    const dest = placeById(destId)
    if (from.kind !== 'port' || dest.kind !== 'port' || from.id === dest.id) return
    const cost = ferryCost(from, dest)
    if (s.money < cost) {
      set({ toast: getStrings().toasts.notEnoughMoney })
      return
    }
    const days = ferryDays(from, dest)
    const p = latLonToWorld(dest.lat, dest.lon)
    // Passage fare includes board; provisions are not consumed (placeholder).
    set({ money: s.money - cost, day: clampDay(s.day + days, START_YEAR), pos: p })
    useUi.getState().setDialog(null)
    get().addEntry(
      { key: 'journal.titles.ferry' },
      { key: 'journal.ferry', params: { from: from.id, to: dest.id, days } },
      'event',
      'harbor',
    )
    get().enterPlace(dest.id)
    get().tickDeadline(get().day)
  },

  pitchOrOpenCamp: () => {
    const s = get()
    if (s.mode !== 'travel' || s.defeat || s.victory) return
    const cur = worldToLatLon(s.pos.x, s.pos.z)
    const near = s.freeCamps.find(
      (c) => !c.looted && Math.hypot(c.lat - cur.lat, c.lon - cur.lon) <= balance.camps.campRadiusDeg,
    )
    if (near) {
      useUi.getState().setDialog({ kind: 'camp', scope: 'free', campId: near.id })
      return
    }
    const id = s.freeCamps.reduce((m, c) => Math.max(m, c.id), 0) + 1
    set({
      freeCamps: [...s.freeCamps, { id, lat: cur.lat, lon: cur.lon, items: emptyBag(), looted: false }],
      toast: getStrings().toasts.campPitched,
    })
    useUi.getState().setDialog({ kind: 'camp', scope: 'free', campId: id })
  },

  openVillageCamp: () => {
    const s = get()
    if (s.mode !== 'place' || !s.placeId) return
    const place = placeById(s.placeId)
    if (place.kind !== 'village') return
    // The safe village cache is a privilege of the Honored Friend (§6/§12).
    if (!s.honoredFriend[place.region]) {
      set({ toast: getStrings().toasts.campNeedsFriend })
      return
    }
    useUi.getState().setDialog({ kind: 'camp', scope: 'village', placeId: place.id })
  },

  campStore: (kind, id) => {
    const s = get()
    const dialog = useUi.getState().dialog
    if (!dialog || dialog.kind !== 'camp') return
    const bag = campBagOf(s, dialog)
    if (!bag) return
    // Deduct one item from the pack into the camp cache.
    if (kind === 'equipment') {
      const e = id as EquipmentId
      if ((s.equipment[e] ?? 0) <= 0) return
      set({ equipment: { ...s.equipment, [e]: (s.equipment[e] ?? 0) - 1 } })
    } else if (kind === 'gift') {
      const m = id as Material
      if (s.gifts[m] <= 0) return
      set({ gifts: { ...s.gifts, [m]: s.gifts[m] - 1 } })
    } else {
      const t = id as TreasureId
      if (s.treasures[t] <= 0) return
      set({ treasures: { ...s.treasures, [t]: s.treasures[t] - 1 } })
    }
    writeCampBag(get, set, dialog, addToBag(bag, kind, id, 1))
  },

  campTake: (kind, id) => {
    const s = get()
    const dialog = useUi.getState().dialog
    if (!dialog || dialog.kind !== 'camp') return
    const bag = campBagOf(s, dialog)
    if (!bag || bagCount(bag, kind, id) <= 0) return
    if (usedInventory(s) >= balance.inventoryCapacity) {
      set({ toast: getStrings().toasts.inventoryFull })
      return
    }
    if (kind === 'equipment') {
      const e = id as EquipmentId
      set({ equipment: { ...s.equipment, [e]: (s.equipment[e] ?? 0) + 1 } })
    } else if (kind === 'gift') {
      const m = id as Material
      set({ gifts: { ...s.gifts, [m]: s.gifts[m] + 1 } })
    } else {
      const t = id as TreasureId
      set({ treasures: { ...s.treasures, [t]: s.treasures[t] + 1 } })
    }
    writeCampBag(get, set, dialog, addToBag(bag, kind, id, -1))
  },

  dig: () => {
    const s = get()
    if (s.victory) return
    // Inside a settlement the shovel answers instead of acting: the ground
    // there belongs to the people living on it.
    if (s.mode !== 'travel') {
      set({ toast: getStrings().toasts.digInSettlement })
      return
    }
    if ((s.equipment.shovel ?? 0) <= 0) {
      set({ toast: getStrings().toasts.digNoShovel })
      return
    }
    // No excavation while swimming: river, lake and sea ground cannot be dug.
    const here = worldToLatLon(s.pos.x, s.pos.z)
    const ground = sampleTerrain(here.lat, here.lon, s.seed).type
    if (ground === 'water' || ground === 'ocean') {
      set({ toast: getStrings().toasts.digInWater })
      return
    }
    const g = latLonToWorld(s.graveLatLon.lat, s.graveLatLon.lon)
    const d = Math.hypot(s.pos.x - g.x, s.pos.z - g.z)
    if (d <= balance.digRadius) {
      set({ victory: true })
      get().addEntry({ key: 'journal.titles.victory' }, { key: 'journal.victory', params: { day: s.day } }, 'event', 'grave')
      return
    }
    const cur = here
    const digDeg = balance.digRadius / 10 // world units → degrees

    // Ivory at the elephant graveyard (design.md §4.4), a limited supply. Each
    // dig frees a random haul (uniform min..max, averaging ~5), capped by what
    // remains in the ground and by the free inventory space.
    if (Math.hypot(cur.lat - ELEPHANT_GRAVEYARD.lat, cur.lon - ELEPHANT_GRAVEYARD.lon) <= digDeg) {
      if (s.graveyardIvoryLeft <= 0) {
        set({ toast: getStrings().toasts.graveyardEmpty })
        return
      }
      const space = balance.inventoryCapacity - usedInventory(s)
      if (space <= 0) {
        set({ toast: getStrings().toasts.inventoryFull })
        return
      }
      const dig = balance.economy.graveyardIvoryPerDig
      const rolled = dig.min + Math.floor(gameRandom() * (dig.max - dig.min + 1))
      const count = Math.max(1, Math.min(rolled, s.graveyardIvoryLeft, space))
      set({
        graveyardIvoryLeft: s.graveyardIvoryLeft - count,
        treasures: { ...s.treasures, ivory: s.treasures.ivory + count },
      })
      get().addEntry({ key: 'journal.titles.treasure', params: {} }, { key: 'journal.ivoryFound', params: { count } }, 'event')
      return
    }

    // The thing buried at the landmark boulder (point 487) — the end of the
    // chief's drum errand. The spot is read from the SAME function the renderer
    // draws the block from, so digging where the picture shows the rock is the
    // only place it can be found. Once it is out of the ground the spot behaves
    // like any other emptied ground and falls through to "nothing".
    // It rides outside the inventory capacity on purpose: it is a puzzle token,
    // not tradeable goods, and a full pack must never strand the errand.
    if (s.rockArtefact === 'buried' && isAtCommunicationRock(cur.lat, cur.lon, s.seed, digDeg)) {
      set({ rockArtefact: 'carried' })
      get().addEntry(
        { key: 'journal.titles.rockArtefact' },
        { key: 'journal.rockArtefact' },
        'event',
      )
      return
    }

    // Buried treasure caches (design.md §8/§18).
    const siteIndex = s.treasureSites.findIndex(
      (site) => !site.dug && Math.hypot(cur.lat - site.lat, cur.lon - site.lon) <= digDeg,
    )
    if (siteIndex >= 0) {
      const site = s.treasureSites[siteIndex]
      if (usedInventory(s) >= balance.inventoryCapacity) {
        set({ toast: getStrings().toasts.inventoryFull })
        return
      }
      set({
        treasureSites: s.treasureSites.map((x, i) => (i === siteIndex ? { ...x, dug: true } : x)),
        treasures: { ...s.treasures, [site.treasure]: s.treasures[site.treasure] + 1 },
      })
      get().addEntry(
        { key: 'journal.titles.treasure', params: { treasure: site.treasure } },
        { key: 'journal.treasureFound', params: { treasure: site.treasure } },
        'event',
      )
      return
    }

    // Journal texts carry voice markup; strip it for the plain toast.
    set({ toast: stripVoiceMarkup(getStrings().journal.digNothing) })
  },

  // Pressing a carried FORM against the ground the traveller stands on
  // (src/world/forms.ts owns the rules; this only carries them into the world).
  //
  // The reach is the one the digging uses: a lock and a buried thing are the
  // same kind of "right here" for a traveller on the bird's-eye map, and a
  // second radius would be a second thing to calibrate.
  //
  // A miss ANSWERS. A wrong place and a spent one give the same sentence in the
  // traveller's own voice, because silence would teach him nothing and he must
  // be able to carry the rule to the next lock.
  useCarriedForm: () => {
    const s = get()
    if (s.victory || s.defeat) return
    // Nothing in the pack to press against anything: not a miss, a non-action.
    if (s.carriedForms.length === 0) return
    // Every socket stands out in the open, so a settlement gets an answer.
    if (s.mode !== 'travel') {
      set({ toast: getStrings().toasts.formInSettlement })
      return
    }
    const cur = worldToLatLon(s.pos.x, s.pos.z)
    const use = resolveFormUse({
      lat: cur.lat,
      lon: cur.lon,
      radiusDeg: balance.digRadius / 10, // world units → degrees
      carriedForms: s.carriedForms,
      spentSockets: s.spentSockets,
    })
    if (use.kind !== 'fits') {
      set({ toast: getStrings().toasts.formNoFit })
      return
    }
    // The socket is spent, the form is NOT: it stays in the pack, so coming
    // back here is never a dead end.
    set({
      spentSockets: [...s.spentSockets, use.socket.id],
      toast: getStrings().toasts.pocSolved,
    })
    get().addEntry({ key: 'journal.titles.mouldFitted' }, { key: 'journal.mouldFitted' }, 'event')
  },

  recordVillageDig: (placeId, progress) => set((s) => {
    const before = s.villageDigProgress[placeId]
    if (before?.length === progress.length && progress.every((p, i) =>
      p.dug === before[i].dug && p.strikes === before[i].strikes && !!p.completed === !!before[i].completed)) return s
    return { villageDigProgress: { ...s.villageDigProgress, [placeId]: progress.map((p) => ({ ...p })) } }
  }),

  saveCheckpoint: () => {
    const s = get()
    const snapshot = {
      seed: s.seed, placeId: s.placeId, pos: s.pos, day: s.day, money: s.money,
      foodDays: s.foodDays, gifts: s.gifts, equipment: s.equipment,
      journal: s.journal, region: s.region, visitedRegions: s.visitedRegions,
      health: s.health, afflictions: s.afflictions, sunblindRecovery: s.sunblindRecovery,
      dryDays: s.dryDays, canteenFill: s.canteenFill, woundHealDays: s.woundHealDays,
      visitedPlaces: s.visitedPlaces, enteredPlaces: s.enteredPlaces, placeSituations: s.placeSituations, placeLoomCloth: s.placeLoomCloth,
      knowingVillages: s.knowingVillages,
      graveLatLon: s.graveLatLon, foodWarned: s.foodWarned, foodOutWarned: s.foodOutWarned,
      penaltyJournaled: s.penaltyJournaled,
      dangerWarned: s.dangerWarned,
      deadlineWarned: s.deadlineWarned,
      explored: s.explored,
      treasures: s.treasures, treasureSites: s.treasureSites, graveyardIvoryLeft: s.graveyardIvoryLeft,
      pendingBounties: s.pendingBounties, landmarksSeen: s.landmarksSeen, valuableShown: s.valuableShown,
      orientationGiven: s.orientationGiven,
      honoredFriend: s.honoredFriend, lastFriendAidDay: s.lastFriendAidDay,
      freeCamps: s.freeCamps, villageCamps: s.villageCamps,
      villageDigProgress: s.villageDigProgress,
      vocabulary: s.vocabulary,
      communication: serializeMemory(s.communication),
      drumMessageHeard: s.drumMessageHeard,
      rockArtefact: s.rockArtefact, carriedForms: s.carriedForms, spentSockets: s.spentSockets,
      nextEntryId,
    }
    try {
      // One snapshot per port visit (design.md §18); the oldest fall away
      // once the placeholder cap is reached.
      const snaps = readCheckpoints()
      snaps.push(snapshot)
      if (snaps.length > MAX_CHECKPOINTS) snaps.splice(0, snaps.length - MAX_CHECKPOINTS)
      localStorage.setItem(CHECKPOINTS_KEY, JSON.stringify(snaps))
      set({ hasCheckpoint: true })
    } catch {
      // Storage unavailable (e.g. private mode) — checkpoint silently skipped.
    }
  },

  loadCheckpoint: (index?: number) => {
    try {
      const snaps = readCheckpoints()
      if (snaps.length === 0) return false
      // Without an index the latest snapshot loads (successor, design.md §18).
      const snap = snaps[index ?? snaps.length - 1] as Partial<GameState> & { nextEntryId?: number }
      if (!snap) return false
      nextEntryId = snap.nextEntryId ?? 1000
      // Legacy saves may carry the removed 'map' equipment item (point 93) —
      // strip it so loading never fails and the bag/capacity read correctly.
      const { map: _legacyMap, ...cleanEquipment } = (snap.equipment ?? {}) as Record<string, number>
      set({
        ...snap,
        equipment: cleanEquipment,
        villageDigProgress: snap.villageDigProgress ?? {},
        placeLoomCloth: snap.placeLoomCloth ?? {},
        explored: snap.explored ?? {},
        // The ten ports are known from the start (point 288): a legacy save from
        // before this rule migrates by marking them discovered, so their labels
        // never regress to a kind placeholder on load.
        visitedPlaces: Array.from(new Set([...KNOWN_FROM_START_PLACES, ...(snap.visitedPlaces ?? [])])),
        // Point 170's per-village phases became the per-place situations of
        // point 394; a save from either generation loads, and one from before
        // both starts empty.
        placeSituations:
          snap.placeSituations ??
          ((snap as { villagePhases?: Record<string, string> }).villagePhases || {}),
        // A legacy save knows only visitedPlaces. Its VILLAGES were genuinely
        // entered, so they keep their first entry; the known-from-start ports
        // and Giza sit in that list from the outset without ever having been
        // walked into, so they are dropped and earn their arrival on the next
        // visit rather than losing it forever.
        enteredPlaces:
          snap.enteredPlaces ??
          ((snap.visitedPlaces ?? []) as string[]).filter((p) => !KNOWN_FROM_START_PLACES.includes(p)),
        health: snap.health ?? balance.health.max,
        penaltyJournaled: snap.penaltyJournaled ?? { jungle: false, water: false, mountain: false, canoeOnLand: false },
        dangerWarned: snap.dangerWarned ?? { unarmed: false, desert: false, water: false, wetland: false },
        deadlineWarned: snap.deadlineWarned ?? 0,
        knowingVillages: snap.knowingVillages ?? pickKnowingVillages(snap.seed ?? 0),
        afflictions: snap.afflictions ?? { fever: false, dehydration: false, sunblind: false, wounds: 0 },
        sunblindRecovery: snap.sunblindRecovery ?? 0,
        dryDays: snap.dryDays ?? 0,
        woundHealDays: snap.woundHealDays ?? 0,
        canteenFill: snap.canteenFill ?? 1,
        treasures: snap.treasures ?? { gold: 0, silver: 0, emerald: 0, copper: 0, ivory: 0, statue: 0 },
        treasureSites: snap.treasureSites ?? generateTreasureSites(snap.seed ?? 0),
        graveyardIvoryLeft: snap.graveyardIvoryLeft ?? balance.economy.graveyardIvory,
        pendingBounties: snap.pendingBounties ?? [],
        // The Giza plateau is known from the start (point 338) — a legacy save
        // from before that rule migrates by marking it seen, exactly as the
        // known-from-start PLACES migrate above.
        landmarksSeen: Array.from(new Set([...KNOWN_FROM_START_LANDMARKS, ...(snap.landmarksSeen ?? [])])),
        valuableShown: snap.valuableShown ?? {},
        orientationGiven: snap.orientationGiven ?? {},
        // A resumed run finds the chief in his hut, like any other arrival in a
        // settlement (design.md §13.4): where he is on his walk is scene
        // furniture and was never saved.
        chiefOutside: {},
        honoredFriend: snap.honoredFriend ?? {},
        lastFriendAidDay: snap.lastFriendAidDay ?? -9999,
        freeCamps: snap.freeCamps ?? [],
        villageCamps: snap.villageCamps ?? {},
        // Heard utterances and their notes (design.md §13.4). deserializeMemory
        // is tolerant, so a snapshot from before this system yields an empty
        // memory rather than a broken one.
        // Old notes were written against the shipped mapping. Deriving from
        // the seed here would silently attach those notes to different meanings.
        vocabulary: snap.vocabulary ?? { ...SHIPPED_VOCABULARY },
        communication: deserializeMemory(snap.communication),
        // A snapshot from before the drums existed simply never heard them.
        drumMessageHeard: { errand: snap.drumMessageHeard?.errand === true, answer: snap.drumMessageHeard?.answer === true },
        // A snapshot from before the boulder was dug simply leaves it buried.
        rockArtefact: snap.rockArtefact ?? 'buried',
        // A save written before the forms existed carried neither, and a
        // traveller in it has opened nothing and holds nothing. One such save
        // with the artefact already GIVEN can never receive the impression —
        // accepted, not migrated: old saves are irrelevant in the PoC (user
        // decision), so the dead end is named here, not built around.
        carriedForms: snap.carriedForms ?? [],
        spentSockets: snap.spentSockets ?? [],
        defeat: null,
        deathCause: null,
        mode: 'place',
        // A resumed snapshot never comes out of the travel scene (§2.5).
        enteredFromTravel: false,
        victory: false,
        toast: null,
        journalOpen: false,
      })
      // The flag above was cleared, so the WALK starts over with it (design.md
      // §13.4): clearing one half alone strands the other, and either way round
      // the hut key then answers with nothing for the rest of the session. It
      // runs AFTER the state is in place, so a snapshot that throws half way
      // through leaves both halves as they were rather than one of them.
      resetChiefWalk()
      useUi.getState().clearDrumMessage()
      return true
    } catch {
      return false
    }
  },

  newGame: () => {
    nextEntryId = 2
    // The start state carries an empty `chiefOutside`, so the WALK starts over
    // with it (design.md §13.4): the two halves of the chief's state may never
    // be cleared apart, or the hut key answers a phase nobody can see.
    resetChiefWalk()
    useUi.getState().clearDrumMessage()
    set({ ...startState(newSeed()) })
  },

  bumpBalance: () => set((s) => ({ balanceVersion: s.balanceVersion + 1 })),

  debugSet: (patch) => set(patch),

  debugAddGift: (material) => {
    raiseCapacityIfNeeded(get())
    set((s) => ({ gifts: { ...s.gifts, [material]: s.gifts[material] + 1 } }))
  },

  debugAddEquipment: (item) => {
    raiseCapacityIfNeeded(get())
    set((s) => ({ equipment: { ...s.equipment, [item]: (s.equipment[item] ?? 0) + 1 } }))
  },

  debugAddTreasure: (treasure) => {
    raiseCapacityIfNeeded(get())
    set((s) => ({ treasures: { ...s.treasures, [treasure]: s.treasures[treasure] + 1 } }))
  },

  debugFullLoadout: () => {
    const s = get()
    // All equipment and treasures, gifts and provisions to 100000, full
    // health and no afflictions (design.md §21, F3).
    const equipment: Partial<Record<EquipmentId, number>> = {}
    for (const e of EQUIPMENT_IDS) equipment[e] = 1
    const per = 20000
    const gifts: Record<Material, number> = { gold: per, silver: per, emerald: per, copper: per, ivory: per }
    const treasures = { ...s.treasures }
    for (const tr of TREASURE_IDS) treasures[tr] = Math.max(1, treasures[tr] ?? 0)
    const used = usedInventory({ equipment, gifts, treasures })
    if (balance.inventoryCapacity < used) balance.inventoryCapacity = used
    set({
      money: 100000,
      foodDays: 100000,
      health: balance.health.max,
      afflictions: { fever: false, dehydration: false, sunblind: false, wounds: 0 },
      sunblindRecovery: 0,
      dryDays: 0,
      woundHealDays: 0,
      canteenFill: 1, // F3 also tops up the canteen (design.md §21)
      equipment,
      gifts,
      treasures,
      toast: getStrings().toasts.debugLoadout,
    })
    // F3 also sets the fast test-traversal speed (design.md §21.1, point 154);
    // bumpBalance below refreshes the debug-menu field to the new value.
    balance.travelSpeed = 25
    get().bumpBalance()
  },

  debugToggleCanoe: () => {
    const s = get()
    if ((s.equipment.canoe ?? 0) > 0) {
      set({
        equipment: { ...s.equipment, canoe: 0 },
        toast: getStrings().toasts.debugCanoeOff,
      })
    } else {
      raiseCapacityIfNeeded(s)
      set({ equipment: { ...s.equipment, canoe: 1 }, toast: getStrings().toasts.debugCanoeOn })
    }
  },

  debugSetGiftTotal: (total) => {
    const s = get()
    const target = Math.max(0, Math.round(total))
    let diff = target - totalGifts(s.gifts)
    const gifts = { ...s.gifts }
    // Top up with neutral copper trinkets; drain from any stocked material.
    if (diff > 0) {
      gifts.copper += diff
    } else {
      for (const m of Object.keys(gifts) as Material[]) {
        const take = Math.min(gifts[m], -diff)
        gifts[m] -= take
        diff += take
        if (diff >= 0) break
      }
    }
    set({ gifts })
  },

  debugJumpTo: (lat, lon) => {
    const p = latLonToWorld(lat, lon)
    const ex = withExplored(get().explored, lat, lon)
    set({ mode: 'travel', placeId: null, enteredFromTravel: false, pos: p, region: regionAt(lat, lon), ...(ex ? { explored: ex } : {}) })
  },
  debugJumpToPlace: (id) => {
    // The bird's-eye position is set FIRST (so leaving the place puts the
    // traveller where the jump landed him, and the arrival is not read as a
    // place→place move), then the ordinary entry runs: discovery, the arrival
    // journal and the port checkpoint all happen as they do on a walked-in
    // entry. A jump to the centre would otherwise strand
    // him inside the settlement collider with no automatic entry left to fire
    // (point 244) — the one-way collider lets him walk out, entering is what
    // the jump is FOR.
    const place = placeById(id)
    get().debugJumpTo(place.lat, place.lon)
    get().enterPlace(id)
  },
  debugJumpYear: (delta) => {
    set({ day: dayOfYearJump(get().day, delta, START_YEAR) })
  },
  debugJumpToMonth: (month) => {
    // Keeps the YEAR (and thus the expedition's progress) and moves only the
    // month, so the seasons can be stepped through without ending the run:
    // the deadline is not touched and no day-driven system is ticked.
    set({ day: dayOfMonthJump(get().day, month, START_YEAR) })
  },
}))

/** Baseline goods every settlement offers for sale (design.md §9). */
export const VILLAGE_TRADE_GOODS: Array<EquipmentId | 'food'> = [
  'food', 'medicine', 'machete', 'shovel', 'rope', 'canteen',
]

/** Gift-currency price of a good in a native village (design.md §9/§10). */
export function giftPriceOfGood(good: EquipmentId | 'food'): number {
  return balance.village.giftPrices[good] ?? 1
}

/** Spend a number of gifts, cheapest material first, returning the new bag. */
function spendGifts(gifts: Record<Material, number>, n: number): Record<Material, number> {
  const order: Material[] = ['copper', 'silver', 'ivory', 'emerald', 'gold']
  const next = { ...gifts }
  let left = n
  for (const m of order) {
    const take = Math.min(next[m] ?? 0, left)
    next[m] -= take
    left -= take
    if (left <= 0) break
  }
  return next
}

/**
 * Whether a camp can be pitched here (design.md §6.3, point 93): always in the
 * open bird's-eye world, in a settlement only inside a village whose region
 * holds "Honored Friend" (nothing grants it yet — see honoredFriend's OPEN),
 * never in a port. One predicate for BOTH the camp
 * button's visibility and the C-shortcut, so they agree.
 */
export function canCampHere(
  s: Pick<GameState, 'mode' | 'placeId' | 'honoredFriend'>,
): boolean {
  if (s.mode === 'travel') return true
  if (s.mode === 'place' && s.placeId) {
    const p = placeById(s.placeId)
    return p.kind === 'village' && !!s.honoredFriend[p.region]
  }
  return false
}

/** Price lookup against the central config (config/balance.ts). */
export function priceOfGood(good: EquipmentId | 'food' | Material): number {
  switch (good) {
    case 'food': return prices.food
    case 'medicine': return prices.medicine
    case 'shovel': return prices.shovel
    case 'rope': return prices.rope
    case 'canteen': return prices.canteen
    case 'machete': return prices.machete
    case 'rifle': return prices.rifle
    case 'canoe': return prices.canoe
    case 'gold': return prices.giftGold
    case 'silver': return prices.giftSilver
    case 'emerald': return prices.giftEmerald
    case 'copper': return prices.giftCopper
    case 'ivory': return prices.giftIvory
  }
}

/** Whether a travel position lies in water the traveller may not enter. */
export function travelBlockedAt(x: number, z: number, seed: number): boolean {
  const ll = worldToLatLon(x, z)
  return isBlocked(sampleTerrain(ll.lat, ll.lon, seed).type, ll.lat, ll.lon)
}

// Dev-only hooks for the headless Playwright verification (CLAUDE.md §7.2).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).__game = useGame
  ;(window as unknown as Record<string, unknown>).__travelBlocked = travelBlockedAt
}


/** Total gift count across all materials (status bar, trading, checkpoints). */
export function totalGifts(gifts: Record<Material, number>): number {
  return Object.values(gifts).reduce((a, b) => a + b, 0)
}

// --- Camp cache helpers (design.md §6) --------------------------------------

type CampDialogRef =
  | { kind: 'camp'; scope: 'free'; campId: number }
  | { kind: 'camp'; scope: 'village'; placeId: string }

function campBagOf(
  s: Pick<GameState, 'freeCamps' | 'villageCamps'>,
  dialog: CampDialogRef,
): ItemBag | null {
  if (dialog.scope === 'free') return s.freeCamps.find((c) => c.id === dialog.campId)?.items ?? null
  return s.villageCamps[dialog.placeId] ?? emptyBag()
}

function bagCount(bag: ItemBag, kind: ItemKind, id: string): number {
  if (kind === 'equipment') return bag.equipment[id as EquipmentId] ?? 0
  if (kind === 'gift') return bag.gifts[id as Material] ?? 0
  return bag.treasures[id as TreasureId] ?? 0
}

function addToBag(bag: ItemBag, kind: ItemKind, id: string, delta: number): ItemBag {
  const next: ItemBag = { equipment: { ...bag.equipment }, gifts: { ...bag.gifts }, treasures: { ...bag.treasures } }
  if (kind === 'equipment') {
    const e = id as EquipmentId
    next.equipment[e] = Math.max(0, (next.equipment[e] ?? 0) + delta)
  } else if (kind === 'gift') {
    const m = id as Material
    next.gifts[m] = Math.max(0, (next.gifts[m] ?? 0) + delta)
  } else {
    const t = id as TreasureId
    next.treasures[t] = Math.max(0, (next.treasures[t] ?? 0) + delta)
  }
  return next
}

function writeCampBag(
  get: () => GameState,
  set: (p: Partial<GameState>) => void,
  dialog: CampDialogRef,
  bag: ItemBag,
): void {
  if (dialog.scope === 'free') {
    set({ freeCamps: get().freeCamps.map((c) => (c.id === dialog.campId ? { ...c, items: bag } : c)) })
  } else {
    set({ villageCamps: { ...get().villageCamps, [dialog.placeId]: bag } })
  }
}

/**
 * Debug adds bypass the capacity; if the pack would overfill, the capacity
 * grows automatically to match (design.md §21).
 */
function raiseCapacityIfNeeded(s: Pick<GameState, 'equipment' | 'gifts' | 'treasures'>): void {
  const used = usedInventory(s)
  if (used >= balance.inventoryCapacity) {
    balance.inventoryCapacity = used + 1
    useGame.getState().bumpBalance()
  }
}
