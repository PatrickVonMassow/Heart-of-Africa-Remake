// Contract for the game's language files (design.md §17: English default,
// German, easily extensible). Every player-visible string after boot lives
// here (the two bilingual boot/failure lines in main.tsx come before any
// dictionary loads); every dictionary must implement this interface, so adding
// or changing a text in only one language fails the build.

import type { DeathCause, EquipmentId } from '../state/store'
import type { TreasureId } from '../systems/economy'
import type { Material, RegionId } from '../world/geo'
import type { BuildingType } from '../state/ui'
import type { SketchId } from '../journal/sketches'
import type { FormId } from '../world/forms'
import type { FindId } from '../world/finds'
import type { ActorKind } from '../systems/actorLabels'

import type { AttributionCause } from '../systems/diagnosisAttribution'
import type { FollowUpRule } from '../systems/diagnosisFollowUps'

/**
 * Grammatical gender of a noun. German inflects the hold-key layer's qualifier by
 * it — "Toter Elefant", "Tote Giraffe", "Totes Zebra" — which is why every
 * actor noun carries its gender instead of the label being pasted together at
 * the render site (design.md §17.8). English ignores it.
 */
export type Gender = 'm' | 'f' | 'n'

/** One actor noun with what its language needs in order to inflect it. */
interface ActorNoun {
  /** Nominative singular, as the label shows it alone. */
  noun: string
  gender: Gender
  /** The young's OWN word, where the game distinguishes an age at all —
   *  German compounds it ("Giraffen-Jungtier"), English names the calf. */
  young?: string
}

/** Params for journal text templates (values are ids or numbers). */
export type TextParams = Record<string, string | number>

/** Map-point kinds an undiscovered label can name (point 318). */
type UnknownPlaceKind =
  | 'port'
  | 'monument'
  | 'village'
  | 'mountain'
  | 'waterfall'
  | 'lake'
  | 'cultural'
  | 'natural'
  | 'site'

export interface Strings {
  /** BCP-47-ish tag, e.g. "de", "en". */
  lang: string
  /** Language name shown in the debug menu selector. */
  languageName: string

  months: string[]
  /** Full in-game date, e.g. "3. Januar 1890" / "January 3, 1890". */
  formatDate(day: number, startYear: number): string
  /** Compact DD.MM.YYYY for the status bar (design.md §17.1). */
  formatDateShort(day: number, startYear: number): string
  /** Coordinate line for the status bar. */
  formatLatLon(lat: number, lon: number): string
  /** Locale decimal formatting with one fraction digit. */
  formatDecimal(value: number): string

  regions: Record<RegionId, string>
  /** Animal names used in event entries (design.md §14). */
  animals: { lion: string; cheetah: string; leopard: string; hyena: string; snake: string; crocodile: string }
  /**
   * The "hold the label key and see what acts" layer (design.md §17.8; the key
   * is rebindable, Ctrl by default). The composition
   * is a pure function of (kind, age, state, language) in
   * `systems/actorLabels.ts` — these are its parts, never a finished string.
   */
  actors: {
    kinds: Record<ActorKind, ActorNoun>
    /** Qualifier for a grown animal of a kind that also has young. */
    adult: Record<Gender, string>
    /** Qualifier for a carcass. */
    dead: Record<Gender, string>
    /** Gender of the young form's head noun (German "das Jungtier"). */
    youngGender: Gender
  }
  places: Record<string, string>
  peoples: Record<string, string>
  landmarks: Record<string, string>
  /**
   * Placeholders for a map point that is still UNDISCOVERED (design.md §17.2).
   * Kind-aware instead of a bare "?" (point 318): the traveller can tell a
   * village from a mountain without being told which one it is. `site` is the
   * deliberately NEUTRAL term for a point whose kind would itself be a spoiler
   * — the elephant graveyard names no elephants before it is found.
   */
  unknownPlaces: Record<UnknownPlaceKind, string>
  equipment: Record<EquipmentId, string>
  gifts: Record<Material, string>
  /** Treasure finds/valuables (design.md §8). */
  treasures: Record<TreasureId, string>
  /** Carried FORMS — shapes that fit a socket somewhere in the world. There is
   *  no item picture in this game, so the name and the journal carry the thing:
   *  it must say what it is well enough that a player can put it and a spoken
   *  direction together by himself. */
  forms: Record<FormId, string>
  /** Quest FINDS carried in the inventory bar (design.md §6): dug up on an
   *  errand and handed over by being USED before the person they are meant for.
   *  The name is all the player has of the thing, so it must say what he is
   *  carrying without saying more than he has seen. */
  finds: Record<FindId, string>
  buildings: Record<BuildingType, string>
  sketches: Record<SketchId, string>

  status: {
    date: string
    cash: string
    provisions: string
    provisionsWeeks(weeks: string): string
    gifts: string
    region: string
  }

  /** Health query and affliction names (design.md §6/§17). */
  health: {
    states: { healthy: string; weakened: string; poor: string }
    fever: string
    dehydration: string
    sunblind: string
    woundsLight: string
    woundsSevere: string
    /** Toast for the health query (H), e.g. "I feel weakened (fever)." */
    report(state: string, afflictions: string[]): string
  }

  hud: {
    cursorModeLocked: string
    cursorModeUnlocked: string
    journalToggle: string
    campToggle: string
    mapToggle: string
    /** Tooltip for a click-to-use item (medicine/shovel, and a carried form while travelling). */
    useTooltip: string
    /** Tooltip for a passive item whose effect follows possession. */
    passiveTooltip: string
    /** Tooltip for the canteen fill reading. */
    canteenTooltip: string
    /** Tooltip for presenting a valuable to a village. */
    presentTooltip: string
    /** Tooltip for a carried quest find: it is given by being used before the
     *  person it is meant for (design.md §6). */
    findTooltip: string
    /** Shown when the renderer fell back from WebGPU to WebGL 2. */
    webglFallback: string
    webglFallbackDismiss: string
    /** Shown when the device offers neither WebGPU nor WebGL 2. */
    rendererUnavailable: string
    /** Shown when the GPU device was lost mid-session: the picture stopped. */
    deviceLost: string
    /** Frame counter label, e.g. "62 FPS". */
    fps(fps: number): string
    /** FPS counter while the GPU device is lost: nothing is drawn any more. */
    fpsStopped: string
    /** Label/tooltip for the bottom-left health bar (design.md §17.1). */
    healthBar: string
    /** Reason shown while a terrain slowdown is active (design.md §11). */
    movementPenalty: { jungle: string; water: string; mountain: string; canoeOnLand: string }
    /** Accessible labels for the on-screen touch controls (design.md §17.5). */
    touch: { moveStick: string; lookArea: string }
  }

  prompts: {
    interact(label: string): string
    /** Near a pitched camp (design.md §6). */
    openCamp: string
    /** Within a settlement's enter radius (design.md §2.3): press the use key
     *  (Space) to enter. `name` is the settlement's localized name. */
    enterPlace(name: string): string
  }

  labels: {
    /** Use-key prompt at a chief with nothing of his own to send (§12). */
    speakToChief: string
    /** Use-key prompt at the chief or his drummer, before the drums have spoken. */
    askForDrumMessage: string
    /** The same key once the message has been heard: it beats it out again. */
    repeatDrumMessage: string
    repeatDrumAnswer: string
    /** Use-key prompt at the chief or his drummer while he walks home (§13.4). */
    callChiefBack: string
    /** Use-key prompt at the drummer while the chief is in his hut (§13.4). */
    askDrummer: string
    /** Standing label over the chief himself, once he is outside (§12). */
    chief: string
    graveDebug: string
    /** Marker label of a pitched free camp (design.md §6). */
    camp: string
  }

  journalPanel: {
    title: string
    close: string
    readAloud: string
    stopReading: string
    voiceLoading: string
    voiceError: string
    /** Tab holding the written diary entries (point 579). */
    entries: string
    /** Tab holding the observation section (design.md §13.4): the utterances
     *  the player has heard, kept apart from the written entries. */
    observations: string
    /** Line under the heading explaining that the notes are his own. */
    observationsHint: string
    /** Label/placeholder of one utterance's free-text hypothesis field. */
    hypothesis: string
    /** Accessible label of that field, naming the utterance it belongs to. */
    hypothesisFor(utterance: string): string
    /** Day the utterance was first heard, shown beside it. Used for an
     *  utterance whose place of first hearing is unknown (point 579). */
    firstHeard(date: string): string
    /** The same, naming the settlement it was first heard in (point 579). */
    firstHeardIn(date: string, place: string): string
    /** Button that reopens the chief's drum message (point 486). */
    reopenDrumMessage: string
    reopenDrumAnswer: string
  }

  /** Guessing a meaning where it is spoken (design.md §13.4, points 588/691):
   *  the invitation under the highlighted speaker's note, and the dialog the
   *  guess key opens on it. */
  speechGuess: {
    /** Invitation under the note of the speaker the guess key would take. It
     *  names the guess key (E), never a click — there is no click path. Never in upper case — it is
     *  spoken to the player, not shouted at him. */
    invite: string
    title: string
    /** Line above the fields: the reading is his own and nothing checks it. */
    hint: string
    /** Accessible label of one utterance's field, naming its syllables. */
    readingFor(utterance: string): string
    /** Placeholder in an empty field. */
    notePlaceholder: string
    save: string
    cancel: string
  }

  /** The chief's drum message and its reopenable display (design.md §13.4,
   *  docs/communication-poc-spec.md, point 486). */
  drumMessage: {
    answerTitle: string
    answerHint: string
    title: string
    /** Line above the concepts: the readings are the player's own, and editable. */
    hint: string
    /** Accessible label of one concept's reading field, naming its syllables. */
    readingFor(utterance: string): string
    /** Placeholder in a concept's reading field. */
    notePlaceholder: string
    close: string
  }

  mapOverlay: {
    title: string
    /** Continent name shown in the map's title cartouche. */
    continent: string
    /** Cartouche subtitle line, in the style of a period atlas plate. */
    subtitle: string
    /** Scale-bar caption (period atlases print "English Miles"). */
    scaleMiles: string
    explored(region: string, percent: number): string
    /** Header of the settlement plan the map shows while inside a place. */
    plan(place: string): string
    close: string
  }

  /** Tabular load menu of all port visits (design.md §18). */
  loadMenu: {
    title: string
    port: string
    health: string
    resume: string
    back: string
  }

  /** F6 bug report (design.md §21.1): picture, state and description in one zip. */
  stateDump: {
    title: string
    /** Save the JSON as a .json file. */
    download: string
    /** Save picture + state + description as one .zip (the primary action). */
    downloadReport: string
    /** Copy the JSON to the clipboard. */
    copy: string
    /** Toast confirming the JSON went to the clipboard. */
    copied: string
    close: string
    /** Label above the free-text field for what went wrong. */
    descriptionLabel: string
    /** Placeholder inside that field. */
    descriptionPlaceholder: string
    /** One line under the field naming what the archive will contain. */
    contents: string
    /** Toast after the archive was handed to the browser. */
    saved: string
    /** Section headings and notes of the description file inside the archive. */
    report: {
      heading: string
      description: string
      noDescription: string
      environment: string
      reproduction: string
      files: string
      pictureNote: string
      pictureMissing: string
      stateNote: string
      wildlifeNote: string
      placeLifeNote: string
      overlayNote: string
      duplicateNote: string
    }
  }

  /** In-game render benchmark (design.md §21.1, F8). */
  benchmark: {
    title: string
    diagnosisTitle: string
    diagnosisMedia: string
    diagnosisMediaFailed: string
    diagnosisResult: string
    diagnosisCheckpoint: string
    diagnosisNoCheckpoint: string
    diagnosisInterrupted: { text: string; resume: string; discard: string; discardFailed: string }
    diagnosisProbe: (name: string, index: number, count: number) => string
    /** Line naming the preset the running diagnosis probe measures. */
    diagnosisPreset: (preset: string) => string
    /** Expected wall time of the whole diagnosis on the slow reference PC (item B5). */
    diagnosisExpected: (time: string) => string
    /** Shift+F8 selection window: which presets one diagnosis run covers. */
    diagnosisPicker: {
      title: string
      intro: string
      presets: { low: string; medium: string; high: string }
      start: string
      cancel: string
    }
    /** Line naming the running config, e.g. "Setting 3/10: ssao-off". */
    config: (name: string, index: number, count: number) => string
    /** The discarded warm-up pass ahead of the sweep. */
    warmup: string
    /** Line naming the measured route section. */
    phase: (name: string) => string
    /** The route sections (CLAUDE.md §7.1 pt. 20): three travel scenes and
     *  the settlement. */
    phases: {
      savannaStanding: string
      desertStanding: string
      savannaDriving: string
      settlementStanding: string
      denseHerd: string
      streamingTraversal: string
      firstPersonGlare: string
      heavyRain: string
      nightCampfire: string
      grassFire: string
      giza: string
      spring: string
      settlementWalking: string
    }
    diagnosisAnalysis: {
      causes: Record<AttributionCause, string>
      rules: Record<FollowUpRule, string>
      reasons: Record<FollowUpRule, (args: readonly string[]) => string>
      none: string
      over: (share: string, line: number) => string
      budget: (phase: string, shares: string, hitches: string, causes: string, unattributed: string, overhead: string) => string
      hitches: (preset: string, count: number, unknown: number, neutral: number, visible: number) => string
      readiness: (preset: string, firstUse: number, invalid: number) => string
      followUps: (preset: string, planned: number, measured: number, unmeasured: number) => string
      followUp: (rule: string, route: string, probe: string, detail: string) => string
      unmeasured: (rule: string, route: string, probe: string, detail: string) => string
      budgetSpent: (minutes: number) => string
      routeExcluded: string
      interaction: (route: string, pair: string, ms: string, additive: boolean) => string
      drift: (preset: string, reference: string, dimensionsChanged: boolean) => string
      /** Per-phase frame attribution lines (Shift+F8 item B2). */
      groups: (phase: string, frameMs: string, groups: string) => string
      cpu: (phase: string, gameSystems: string, renderSubmit: string, systems: string) => string
      gpu: (phase: string, passes: string) => string
      uploads: (phase: string, groups: string, sources: string) => string
      uploadKinds: Record<'instance-matrix' | 'geometry', string>
      uncovered: (phase: string, gc: string, compile: string, presentation: string, unattributed: string, hitches: string) => string
      gapCauses: (preset: string, causes: string) => string
      gapCauseNames: Record<'cpu' | 'gpu' | 'pipeline-compile' | 'presentation' | 'indeterminate', string>
      /** Cairo lever ranking against the route's own baseline (item B3). */
      cairoLevers: (route: string, baselineMs: string, levers: string) => string
    }
    /** Estimated time left, `m:ss`. */
    remaining: (time: string) => string
    /** How to abort (Esc), with the promise that everything is restored. */
    abortHint: string
    doneTitle: string
    /** Shown instead of the result when the run was aborted. */
    abortedNote: string
    /** The run was declared invalid (lost GPU device, frames that drew
     *  nothing); `reason` is the report's English reason string. */
    invalidNote(reason: string): string
    /** Which of the three measured series is the trustworthy result here. */
    headline: {
      /** Real GPU timestamps were measured — the headline number. */
      gpu: string
      /** No GPU timestamps AND a vsync-capped wall clock: only the CPU column
       *  carries information, and pure GPU cost is not measured at all. */
      cpu: (reason: string) => string
      /** No GPU timestamps, but the wall clock is not capped. */
      wall: string
    }
    /** Save the report as a .json file. */
    download: string
    copy: string
    /** Toast confirming the report went to the clipboard. */
    copied: string
    close: string
    /** Toast when the renderer is not ready yet. */
    unavailable: string
    /** Toast when the run failed. */
    failed: (message: string) => string
    /** The point-293 LOW-preset cost ranking shown in the result panel: which
     *  systems still dominate the frame at the low graphics level. */
    lowProfile: {
      /** Heading for the low-level cost ranking. */
      title: string
      /** "At the low graphics level the frame is dominated by: <list>." */
      dominatedBy: (list: string) => string
    }
  }

  toasts: {
    oceanBlocked: string
    /** Warning when starting to climb a mountain without a rope (design.md §11). */
    mountainNoRopeWarn: string
    /** First-time movement-penalty warnings for jungle/water/canoe (design.md §11). */
    penaltyJungle: string
    penaltyWater: string
    penaltyCanoeLand: string
    /** A valuable was already presented to this village (design.md §8). */
    valuableAlreadyShown: string
    boughtFood: string
    bought(name: string): string
    notEnoughMoney: string
    digNoShovel: string
    /** The shovel was used inside a settlement, where he will not dig. */
    digInSettlement: string
    /** The shovel was used on a river, lake or sea cell. */
    digInWater: string
    /** A carried form fits nothing where the traveller stands — his own voice,
     *  never silence: a wrong or a spent place is how he learns the rule. */
    formNoFit: string
    /** A carried form was used inside a settlement: sockets stand outside. */
    formInSettlement: string
    /** Gear that works by possession alone answers a press instead of acting:
     *  what it does by itself out in the open, that it is doing it right now,
     *  and why it has no business inside a settlement (design.md §17.1). */
    rifleReady: string
    rifleInSettlement: string
    ropeReady: string
    ropeInUse: string
    ropeInSettlement: string
    macheteReady: string
    macheteInUse: string
    macheteInSettlement: string
    canoeReady: string
    canoeInUse: string
    canoeInSettlement: string
    /** The canteen drinks and refills on its own, in both views. */
    canteenReady: string
    /** A treasure was presented where nobody can look at it (design.md §8):
     *  out in the open, at a bazaar that only trades, or before villagers whose
     *  region neither reveres nor rejects the material. */
    valuableNobodyHere: string
    valuableBazaar: string
    /** …and the monument site, where no one stands but the stones. */
    valuableNobodyAtMonument: string
    valuableIndifferent: string
    /** The dummy success of this proof of concept: a form has found its socket
     *  and the PoC's puzzle is solved. */
    pocSolved: string
    /** The chief leaves his hut and walks over to his drummer (§12/§13.4). */
    chiefStepsOut: string
    /** He was called back on his way home and turns round (§13.4). */
    chiefCalledBack: string
    /** This chief has no drum message of his own to send (§13.4). */
    chiefNoMessage: string
    /** The find was used where nobody can take it: no chief out in the open, or
     *  too far from him. The find stays in the pack. */
    findNeedsChief: string
    /** The chief has sent for his drummer; the message is being beaten out. */
    drumsSending: string
    journalDndOn: string
    journalDndOff: string
    /** F9 graphics quality level, named per level (design.md §21, point 276). */
    graphicsLevel: { low: string; medium: string; high: string }
    /** Debug F3: full loadout granted. */
    debugLoadout: string
    /** Debug F4: canoe added/removed. */
    debugCanoeOn: string
    debugCanoeOff: string
    noMedicine: string
    medicineNotNeeded: string
    /** Inventory capacity reached (design.md §6). */
    inventoryFull: string
    /** A landmark discovery registered for the bounty (design.md §10). */
    discovered(name: string): string
    sold(name: string, amount: number): string
    /** Sold a piece of gear for gifts in a village (design.md §9). */
    soldForGifts(name: string, count: number): string
    /** Not enough gifts to pay in a village (gifts are the local currency). */
    notEnoughGifts: string
    /** The bazaar refuses a regionally rejected material (design.md §10). */
    bazaarRejected(name: string): string
    graveyardEmpty: string
    /** Camps (design.md §6). */
    campPitched: string
    campNeedsFriend: string
    /** Position query (design.md §17), e.g. via P or the gamepad. */
    positionReport(coords: string, region: string): string
    /** The escape from a wedge (design.md §17.5): the hint that names the key,
     *  and the three honest outcomes of a press — he was carried clear, he was
     *  standing free already, or nothing within reach was free (work-order 610).
     *  Only the first may claim a rescue. */
    stuckHint(key: string): string
    unstuckFreed: string
    unstuckAlreadyFree: string
    unstuckNoRoom: string
  }

  dialogs: {
    tradeGreeting: string
    /** Trader greeting in a native village (gifts as currency, design.md §9). */
    tradeGreetingVillage: string
    cash: string
    /** Gifts on hand, the currency label in a village trade dialog. */
    giftsHeld: string
    /** A price expressed in gifts, e.g. "2 gifts". */
    priceGifts(n: number): string
    /** Sell section header and button (design.md §9). */
    sellHeader: string
    sell: string
    buy: string
    leave: string
    foodItem: string
    gift(name: string): string
    stock(n: number): string
    /** Bazaar (design.md §10): bid flow on offered treasures. */
    bazaarGreeting: string
    bazaarSell: string
    bazaarBuy: string
    offer: string
    bid(name: string, amount: number): string
    accept: string
    decline: string
    /** Travel agency (design.md §10): ferry passages between ports. */
    agencyGreeting: string
    passage(dest: string, days: number): string
    book: string
    /** Camp caches (design.md §6). */
    campTitle: string
    villageCampTitle: string
    campHint: string
    villageCampHint: string
    campPack: string
    campContents: string
    campEmpty: string
    campStore: string
    campTake: string
  }

  overlays: {
    title: string
    victoryText(days: number): string
    /** Report about the explorer's remains (design.md §15). */
    remainsReport(cause: string, days: number): string
    deathCauses: Record<DeathCause, string>
    deadlineExpired(days: number): string
    /** Button: a successor takes over from the last checkpoint (§18). */
    successor: string
    newExpedition: string
    checkpointFound: string
    loadCheckpoint: string
  }

  debug: {
    title: string
    /** Filter row at the top of the menu (design.md §21.3): its label, the
     *  field's hint and the note shown when nothing matches. */
    filter: string
    filterHint: string
    filterEmpty: string
    /** Names of the collapsible control groups (design.md §21.3). */
    groups: {
      movement: string
      travel: string
      survival: string
      wildlife: string
      settlement: string
      weather: string
      economy: string
      events: string
      graphics: string
      jump: string
      tools: string
    }
    /** Read-only display of the active render backend (WebGPU/WebGL 2). */
    renderer: string
    language: string
    travelSpeed: string
    walkSpeed: string
    strafeFactor: string
    walkerUnstuck: string
    placeCollisionFactor: string
    startupFreezeBudget: string
    enterStallBudget: string
    /** Cap on the name labels of the hold layer (design.md §17.8). */
    labelOverlayMax: string
    mouseSensitivity: string
    lookPitchLimit: string
    /** The escape from a wedge (work-order 604). */
    unstuckStallDistance: string
    unstuckStallSeconds: string
    unstuckSearchRadius: string
    unstuckSearchStep: string
    invertLook: string
    /** The rebindable hold key of design.md §17.8 (work-order 601) and its options. */
    labelModifier: string
    labelModifierCtrl: string
    labelModifierShift: string
    labelModifierAlt: string
    ambienceVolume: string
    footstepVolume: string
    ambientVolume: string
    birdsongVolume: string
    mortarVolume: string
    goatVolume: string
    fireVolume: string
    speechVolume: string
    drumBedEnabled: string
    drumBedStep: string
    drumBedPhraseBars: string
    drumBedGapMin: string
    drumBedGapMax: string
    drumBedTempoSpread: string
    drumBedPitchSpread: string
    drumBedPitchStart: string
    drumBedPitchEnd: string
    drumBedHitSeconds: string
    drumBedAccentShift: string
    drumBedThinAfter: string
    drumBedThinFactor: string
    drumBedVillageGain: string
    drumBedNearbyGain: string
    surfNearRadius: string
    surfCutoff: string
    /** Village speech: pace, phrase pause and how far an utterance carries (§13.4). */
    speechSyllable: string
    speechPhrasePause: string
    speechHearingRadius: string
    talkReach: string
    callReach: string
    talkLoudness: string
    callLoudness: string
    callFalloff: string
    speechConsequence: string
    speechInstructionHold: string
    speechHold: string
    speechHearingFalloff: string
    speechLabelSeconds: string
    speechPitch: string
    speechChildPitch: string
    speechStereoWidth: string
    speechPitchInterval: string
    speechLabelHeadroom: string
    speechConceptLabels: string
    /** The children's game of tag (design.md §19.10, point 480/351). */
    tagChildCount: string
    tagSprintSpeed: string
    tagRunnerBoost: string
    tagTrotFactor: string
    tagRecoverFactor: string
    tagFloorFactor: string
    tagDrain: string
    tagRecover: string
    tagBreakOff: string
    tagResume: string
    tagPressure: string
    tagReach: string
    tagCommit: string
    tagCatch: string
    tagSwitchMargin: string
    tagImmunity: string
    tagResolveCap: string
    tagIdle: string
    tagTrendTau: string
    tagTrendEnter: string
    tagTrendLeave: string
    tagVariation: string
    tagUnstuck: string
    tagEdge: string
    tagSilence: string
    tagLean: string
    tagTurnRate: string
    tagCaughtPause: string
    tagCaughtSlumpLean: string
    tagCaughtSlumpArmRoll: string
    tagGazeTurn: string
    tagCrySeconds: string
    tagCryPitchSpread: string
    tagCryReach: string
    tagCryGain: string
    bankCatch: string
    tagPlayRadius: string
    bankVisitOpensAtBank: string
    bankRoam: string
    bankRoamSpread: string
    bankGather: string
    bankRun: string
    bankTapPause: string
    bankRegroup: string
    bankPart: string
    bankEndPause: string
    bankReach: string
    bankStandOff: string
    bankSpacing: string
    bankLaneSpacing: string
    bankDodgeDistance: string
    bankDodgeReach: string
    bankRoamTurn: string
    bankRoamGoal: string
    bankRoamGuard: string
    bankWalkPace: string
    bankStrangerBerth: string
    bankUtteranceGap: string
    bankSilence: string
    adultErrandInterval: string
    adultErrandSpread: string
    adultErrandDwell: string
    adultErrandDig: string
    adultErrandLife: string
    adultErrandStall: string
    adultErrandPace: string
    adultErrandCount: string
    separationRadius: string
    separationSlop: string
    separationStiffness: string
    separationSpeed: string
    separationWedge: string
    separationPasses: string
    noticeRadius: string
    noticeGlance: string
    noticeChildFactor: string
    noticeCooldown: string
    noticeMaxAtOnce: string
    noticeGoatStep: string
    noticeGoatSeconds: string
    noticeWalkerSpeed: string
    foodPerDay: string
    canteenDrain: string
    canteenDesertDrain: string
    canteenCapacity: string
    /** Natural wound-healing durations (design.md §6/§21). */
    woundHealLight: string
    woundHealSevere: string
    daysPerUnit: string
    canoeSpeedup: string
    junglePenalty: string
    riverWidthFactor: string
    riverMouthSlackDeg: string
    springRadius: string
    springDomeHeight: string
    springBubbleAmplitude: string
    springGlow: string
    drownSeconds: string
    wetFlowFactor: string
    floodFlowScale: string
    floodSweepChance: string
    stragglerLameChance: string
    stragglerSpeedFactor: string
    stragglerHealSeconds: string
    vigilPredatorDelay: string
    vultureClusterRadius: string
    rescueBurst: string
    calfFraction: string
    calfFollowRadius: string
    calfGambolRange: string
    calfGambolBout: string
    crocStrikeRadius: string
    crocAmbushBankBand: string
    crocMouthOffset: string
    juvenilePreyBias: string
    juvenileDrinkCrocBias: string
    midChannelCalfCrocWeight: string
    calfAdoptionRadius: string
    calfEscapeSeconds: string
    calfReunionSeconds: string
    calfMourningSeconds: string
    /** Intraspecies combat (design.md §19.17, point 264). */
    fightDispositionRate: string
    fightDispositionInterval: string
    fightSeekRadius: string
    fightContactRadius: string
    fightDriveOffDistance: string
    fightApproachSeconds: string
    fightClashSeconds: string
    fightClashIntensity: string
    fightApproachBurst: string
    fightQuarryFleeFactor: string
    fightLethalityScale: string
    fightCooldownSeconds: string
    /** Elderly animals (design.md §19.18). */
    elderFraction: string
    elderSpeedFactor: string
    elderDeathRate: string
    elderDyingSeconds: string
    /** Bird flight escape and aerial predators (design.md §19.19). */
    birdTakeoffTrigger: string
    birdRunningTakeoff: string
    birdGroundCatchReach: string
    aerialHuntRate: string
    stoopHighY: string
    stoopLowY: string
    stoopDiveSpeed: string
    stoopCatchChance: string
    aerialChaseSpeed: string
    aerialChaseCatchChance: string
    benchmarkStart: string
    crocDragSpeed: string
    crocDragSeconds: string
    crocGripSeconds: string
    crocDriveOffRest: string
    crocEstuaryReach: string
    huntLeaveOvertime: string
    waterCrossMax: string
    waterCrossChance: string
    seasonStrength: string
    wetGroundStrength: string
    fireShelteredRainDamp: string
    fireOpenRainDamp: string
    fireIndoorRainThreshold: string
    fireHearthClearance: string
    fireSmokeDrift: string
    fireSmokeOpacity: string
    walkerDustDryBelow: string
    walkerDustOpacity: string
    sunHour: string
    sunShadowFloor: string
    sunDirection: string
    exposureMin: string
    exposureMax: string
    exposureKey: string
    exposureCompensation: string
    exposureToBright: string
    exposureToDark: string
    glareStar: string
    glareStarLength: string
    glareGhosts: string
    edgeBandWidth: string
    edgeBandWander: string
    edgeBandStrength: string
    bankWadeDepth: string
    horizonSight: string
    horizonSize: string
    bloodStainSize: string
    bloodStainIrregularity: string
    grassFireDrawn: string
    grassFireSpeed: string
    grassFireWidth: string
    grassFireScarDarkness: string
    season: string
    seasonAuto: string
    seasonDry: string
    seasonMid: string
    seasonWet: string
    mountainPenalty: string
    foodUnitDays: string
    oceanSwimMargin: string
    digRadius: string
    randomEvents: string
    triggerEvent: string
    eventNames: Record<string, string>
    /** Label of the event-trigger dropdown (design.md §21.3, point 258). */
    stageEvent: string
    /** optgroup labels of the event-trigger dropdown. */
    stageGroups: {
      wildlife: string
      random: string
      hazards: string
    }
    /** Names of the stageable §19.8/§19.16 wildlife dramas. */
    dramaNames: Record<string, string>
    /** Names of the stageable §11 traveller hazards. */
    hazardNames: Record<string, string>
    /** Toasts for a trigger whose precondition cannot be met near the traveller. */
    stageFailures: Record<string, string>
    showHidden: string
    fpsCounter: string
    /** TRAA toggle (design.md §2.7/§21), default on; the low level disables TRAA regardless. */
    traa: string
    /** SSAO toggle (design.md §2.7); off in the touch quality preset (point 84). */
    ssao: string
    /** Half-size shadow maps toggle; on in the touch quality preset (point 84). */
    shadowMapHalf: string
    shadows: string
    /** Graphics quality level picker + option labels (design.md §21, F9 /
     *  point 276). */
    detailLevel: string
    detailLow: string
    detailMedium: string
    detailHigh: string
    /** Campfire cube-shadow toggle (design.md §19.10). */
    fireShadows: string
    flatGround: string
    /** Debug toggle for the dry-season flora deformation (point 175), default on. */
    foliageCollapse: string
    health: string
    wheelZoom: string
    journalDnd: string
    cash: string
    foodDays: string
    jumpTo: string
    /** optgroup labels of the jump-to dropdown (design.md §21.3). */
    jumpGroups: {
      ports: string
      villages: string
      monuments: string
      mountains: string
      waterfalls: string
      lakes: string
      cultural: string
      natural: string
      other: string
    }
    /** Placeholder entry of the debug dropdowns. */
    choose: string
    grave: string
    addEquipment: string
    addGift: string
    addTreasure: string
    giftsTotal: string
    inventoryCapacity: string
  }

  /**
   * Journal entry templates, addressed by key from stored TextRefs so that
   * entries re-render in the currently selected language. Bodies carry the
   * emotional voice markup (src/journal/voiceMarkup.ts, design.md §15) in
   * every language; it is stripped for display and drives the read-aloud.
   */
  journal: {
    titles: {
      departure: string
      region(p: TextParams): string
      arrival(p: TextParams): string
      /** Re-entering a port whose situation changed (design.md §16, pt. 394). */
      portReturn(p: TextParams): string
      village(p: TextParams): string
      villageReturn(p: TextParams): string
      /** Arrival at a walkable monument site, and a changed return (§16). */
      monument(p: TextParams): string
      monumentReturn(p: TextParams): string
      chiefWalk: string
      /** The chief's drum message (design.md §13.4, point 486). */
      drumMessage: string
      drumAnswer: string
      /** Dug up at the foot of the landmark boulder (point 487). */
      rockArtefact: string
      /** The artefact laid in the chief's hands, and what he pays for it. */
      artefactGiven: string
      /** The clay impression pressed into the rock it was taken from. */
      mouldFitted: string
      victory: string
      foodLow: string
      foodOut: string
      dehydration: string
      recovery: string
      healthPoor: string
      attack: string
      robbery: string
      fever: string
      sunblind: string
      sandstorm: string
      sweptAway: string
      /** Warning entry on climbing a mountain without a rope (design.md §11). */
      mountainClimb: string
      /** First-time movement-penalty warnings (design.md §11). */
      penaltyJungle: string
      penaltyWater: string
      penaltyCanoeLand: string
      /** First-time danger warnings with protection advice (design.md §14). */
      dangerUnarmed: string
      dangerDesert: string
      dangerWater: string
      dangerWetland: string
      /** A fall while climbing without a rope (design.md §11). */
      mountainFall: string
      /** Sighting a landmark for the first time (design.md §10/§16):
       *  a kind-specific heading naming the landmark ("A Discovery" was
       *  too generic, user feedback). */
      landmarkDiscovered(p: TextParams): string
      discovery: string
      deadline1: string
      deadline2: string
      successor: string
      /** Digging a find: names the treasure, or the graveyard-ivory case. */
      treasure(p: TextParams): string
      bounty: string
      ferry: string
      valuableReaction: string
      rescue: string
      friendSupplies: string
      campLooted: string
    }
    start: string
    regionEntry(p: TextParams): string
    /** A port re-entry whose situation has not changed: the checkpoint notice (design.md §18). */
    portArrival(p: TextParams): string
    /**
     * Arrival texts of the walkable places (design.md §16, point 394). Each
     * place has its own — what the traveller sees on arriving at THAT place in
     * ~1890 — and the return variants describe ONLY what has changed since the
     * place was last journaled, chosen by its `../systems/placeSituation` key.
     */
    portFirstVisit(p: TextParams): string
    portReturn(p: TextParams): string
    monumentFirstVisit(p: TextParams): string
    monumentReturn(p: TextParams): string
    villageFirstVisit(p: TextParams): string
    villageReturn(p: TextParams): string
    /** The chief leaves his hut and the traveller takes his walk as an invitation. */
    chiefWalk: string
    /** The chief's drums beat his message out (design.md §13.4, point 486). */
    drumMessage: string
    drumAnswer: string
    /** The dig at the boulder the drum message sends the traveller to (point 487). */
    rockArtefact: string
    /** Handing the artefact to the chief: two words back, and a thing of clay
     *  handed over without a word. */
    artefactGiven: string
    /** The clay impression fitted where it belongs — the end of the errand. */
    mouldFitted: string
    digNothing: string
    victory(p: TextParams): string
    foodLow: string
    foodOut: string
    dehydrationOn: string
    dehydrationOver: string
    sunblindOver: string
    /** Natural wound healing without medicine (design.md §6). */
    woundHealed: string
    woundEased: string
    medicineUsed: string
    healthPoor: string
    animalAttack(p: TextParams): string
    robbery(p: TextParams): string
    feverOn: string
    sunblindOn: string
    sandstorm: string
    sweptAway: string
    /** Climbing a mountain without a rope: warning and the fall (design.md §11). */
    mountainNoRope: string
    /** First-time movement-penalty warnings for jungle/water/canoe (design.md §11). */
    penaltyJungle: string
    penaltyWater: string
    penaltyCanoeLand: string
    /** First-time danger warnings with protection advice (design.md §14). */
    dangerUnarmed: string
    dangerDesert: string
    dangerWater: string
    /** Water-warning variant when a canoe is already in the pack: it
     *  acknowledges the protection instead of advising it (design.md §14). */
    dangerWaterCanoe: string
    dangerWetland: string
    mountainFall: string
    mountainFallItem: string
    /** First sighting of a landmark (design.md §10/§16): the journal announces
     *  the discovery, flavored by its kind (mountain, falls, lake, grave,
     *  pyramids and the other monument kinds). */
    landmarkDiscovered(p: TextParams): string
    findRemains(p: TextParams): string
    deadline1: string
    deadline2: string
    successor: string
    /** A buried treasure cache dug up (design.md §8/§18). */
    treasureFound(p: TextParams): string
    /** Ivory recovered at the elephant graveyard, a random haul (design.md §4.4). */
    ivoryFound(p: TextParams): string
    /** Discovery bounties credited at a port (design.md §10). */
    bounty(p: TextParams): string
    /** Ferry passage between two ports (design.md §10). */
    ferry(p: TextParams): string
    /** Reactions to a visibly carried valuable (design.md §8). */
    valuableRevered(p: TextParams): string
    valuableRejected(p: TextParams): string
    /** "Honored Friend" (design.md §12): rescues, aid, supplies. */
    friendRescue(p: TextParams): string
    friendRescueRobbers(p: TextParams): string
    friendAid(p: TextParams): string
    friendSupplies(p: TextParams): string
    /** A looted free camp, discovered on return (design.md §6). */
    campLooted: string
  }
}
