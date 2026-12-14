// Transient UI state: dialogs, the interaction prompt and debug menu, plus the
// graphics level and render flags, look and label preferences, the benchmark
// state and the running drum performance.

import { create } from 'zustand'
import type { UtteranceId } from '../communication/lexicon'
import type { DrumMessageId, DrumMessagePlan } from '../communication/drumMessage'
import type { TreasureId } from '../systems/economy'
import { QUALITY_PRESETS, nextDetailLevel, type DetailLevel, type QualityPreset } from '../config/quality'
import type { DiagnosisRenderOverrides } from '../systems/diagnosisCatalogue'
import { startDetailLevelForAdapter, startQualityFromUrl } from '../config/startQuality'

export type BuildingType = 'shop' | 'weapons' | 'tools' | 'market' | 'bazaar' | 'agency' | 'chief'

/**
 * The modifier the player holds for the name labels of design.md §17.8. Only
 * modifiers are offered: the layer is a HOLD, and a modifier is the one kind of
 * key that can be held without the character doing anything else. SHIFT is the
 * safe one — no browser binds a chord on it. Alt is offered for a player whose
 * keyboard makes it easier to reach, and its option text names the cost: on
 * Windows and Linux a plain Alt press-and-release focuses the browser menu, so
 * it steals the keyboard after every peek (work-order 601).
 */
export type LabelModifier = 'ctrl' | 'shift' | 'alt'

/** The picker's order, so the debug menu and its test cannot drift apart. */
export const LABEL_MODIFIERS: readonly LabelModifier[] = ['ctrl', 'shift', 'alt']

/** Progress of the running in-game benchmark (design.md §21.1, F8). */
interface BenchProgress {
  diagnosis?: boolean
  /** Shift+F8: the graphics preset of the running probe. */
  preset?: DetailLevel
  /** Shift+F8: the whole run's expected wall time, fixed at its start (item B5). */
  expectedMs?: number
  /** Config name, or null while the discarded warm-up pass runs. */
  config: string | null
  configIndex: number
  configCount: number
  /** Route phase id (localized in the overlay). */
  phase: string
  framesDone: number
  framesTotal: number
  remainingMs: number
}

/** A finished benchmark report, ready to download or copy. */
interface BenchReportFile {
  diagnosis?: boolean
  recovered?: boolean
  filename: string
  json: string
  aborted: boolean
  /** Set when the run was declared invalid (a lost GPU device, a phase that
   *  drew nothing) — the report then carries no rows. */
  invalidReason?: string
}

/** Building types trading with the flat goods list (design.md §9). */
export type TradeBuilding = 'shop' | 'weapons' | 'tools' | 'market'

export type Dialog =
  | { kind: 'trade'; building: TradeBuilding }
  | { kind: 'bazaar' }
  | { kind: 'agency' }
  // The chief's drum message, shown after the drums and reopenable at any time
  // from the journal (design.md §13.4, point 486).
  | { kind: 'drumMessage'; message: DrumMessageId }
  // A guess at what a speaker just said, opened with the guess key (E) on him
  // (design.md §13.4, points 588/691). It carries the atoms it was opened FOR,
  // so it outlives the label over the speaker's head.
  | { kind: 'speechGuess'; speakerId: string; atoms: readonly UtteranceId[] }
  // Camp caches (design.md §6): a free camp by id, or a village cache.
  | { kind: 'camp'; scope: 'free'; campId: number }
  | { kind: 'camp'; scope: 'village'; placeId: string }
  | null

interface UiState {
  dialog: Dialog
  /** Interaction prompt shown at the bottom of the screen (a localized
   *  key hint). */
  prompt: string | null
  /**
   * True while the guess key (E) has a word to act on where the player stands
   * (design.md §13.4, work-order point 1139). The highlighted note carries its
   * invitation from this alone: the guess key no longer competes with the use
   * key, so a door at the player's feet does not silence the word over the
   * speaker's head. False outside a settlement and wherever no word is in reach.
   */
  guessKeyArmed: boolean
  /** The settlement (place id) whose enter radius the traveller is within in the
   *  bird's-eye view (design.md §2.3): the "Space to enter" hint shows and the
   *  marker's name-label is hidden while set. null when clear of every settlement. */
  enterPlaceId: string | null
  debugOpen: boolean
  /**
   * The ids of the OPEN debug-menu groups (design.md §21.3). Every group starts
   * collapsed; an opened one stays open across closing and reopening the menu
   * until toggled shut, so a calibration pass does not re-open the same group
   * after every F1.
   */
  debugGroupsOpen: string[]
  /** Self-drawing exploration map (design.md §19). */
  mapOpen: boolean
  /** True when the renderer fell back from WebGPU to WebGL 2 (CLAUDE.md §3). */
  webglFallback: boolean
  /** The fallback notice stays until the player dismisses it. */
  webglWarningDismissed: boolean
  /** True when the device offers neither WebGPU nor WebGL 2, so the world
   *  cannot be drawn (src/render/renderSupport.ts). */
  rendererUnavailable: boolean
  /** The no-renderer notice stays until the player dismisses it. */
  rendererUnavailableDismissed: boolean
  /** True once the GPU device was lost mid-session (src/render/gpuHealth.ts):
   *  the renderer draws nothing more, so the player is told. */
  deviceLost: boolean
  /** The device-lost notice stays until the player dismisses it. */
  deviceLostDismissed: boolean
  /** Frame counter (FPS) in the screen corner; toggled in the debug menu. */
  fpsVisible: boolean
  /**
   * DEBUG ONLY (user 09.08.2026): show the CONCEPT behind each utterance over
   * the speaker's head — `RIVER`, `UPSTREAM`, … — instead of the syllables and
   * the player's own guess. It is the one view the player must never have, and
   * exactly the one a developer needs to see whether a situation staged the
   * concept it meant to. Off by default; nothing but the debug menu sets it.
   */
  speechConceptLabels: boolean
  /**
   * Temporal anti-aliasing (design.md §2.7), default on since the manual
   * WebGPU check (CLAUDE.md §7.1 pt. 32) passed; when off, AA falls back
   * to the render pass' MSAA.
   */
  traaEnabled: boolean
  /** Debug: force the season wetness (0 dry .. 1 wet); null = derived from the date (design.md §21). */
  seasonWetnessOverride: number | null
  /**
   * Inverted vertical look (design.md §17.5/§21.3, point 392), DEFAULT ON:
   * pushing the mouse (or the right stick) FORWARD looks DOWN, pulling back
   * looks UP — the flight-stick convention the user chose. The debug-menu
   * checkbox turns it off; the horizontal look never changes with it.
   */
  invertLook: boolean
  /**
   * The key held to name what acts on screen (design.md §17.8), REBINDABLE
   * (work-order 601). Ctrl is the shipped default — it is what §17.8 states and
   * what the player already knows — but outside fullscreen no page can keep
   * Ctrl+W from closing the tab, so a player in a window can move the layer
   * onto Shift, which no browser claims.
   */
  labelModifier: LabelModifier
  /**
   * Debug unlock (design.md §21): allow zooming *out* beyond the default
   * camera distance. Zooming in is always available.
   */
  wheelZoomEnabled: boolean
  /**
   * Do not disturb (design.md §16/§21, F2): new journal entries neither
   * open the journal nor auto-narrate; they stay readable on manual open.
   */
  journalDnd: boolean
  /** Current bird's-eye zoom factor scaling the base camera offset (the game
   *  starts at DEFAULT_TRAVEL_ZOOM). */
  travelZoom: number
  /**
   * Touch/tablet layer active (design.md §17.5, point 84): armed once by the
   * first real touch (deliberate-input guard in input.ts) — never by user-agent
   * sniffing — so a desktop with no touch events stays pixel-identical. Mounts
   * the on-screen controls and applies the touch render overrides
   * (activateTouch).
   */
  touchActive: boolean
  /**
   * Graphics quality level — low / medium / high (design.md §21, F9 / point 276
   * part B), DEFAULT 'medium'. Each level maps through QUALITY_PRESETS
   * (src/config/quality.ts) to a value for every quality-relevant render lever;
   * every consumer reads its EFFECTIVE value through the selectors below
   * (`effectiveSsao` etc.), which combine the level's preset with the individual
   * debug flags. Unlike `activateTouch`, changing the level NEVER writes those
   * debug flags — they stay available to override within a level for tuning. The
   * lever PRIORITY follows the real-hardware benchmark (point 277,
   * docs/perf-277-user-hardware.md): fill-rate first (dpr, post), geometry last.
   */
  detailLevel: DetailLevel
  /** Who set `detailLevel` (point 1562): the plain default, the `?quality=`
   *  link, the player (F9 / debug picker), or the first-start adapter pick.
   *  Only 'default' lets the adapter pick run; a player's choice is never
   *  overridden. */
  detailLevelSource: 'default' | 'url' | 'player' | 'auto'
  /** Screen-space ambient occlusion allow-flag (design.md §2.7): a suppressor
   *  over the level's preset (a level with SSAO on can be tuned off here). */
  ssaoEnabled: boolean
  /** Extra half-size shadow-map override (touch preset / debug): halves the
   *  level's sun-shadow resolution again on top of the preset. */
  shadowMapHalf: boolean
  /** Directional sun shadows (design.md §2.7/§21); a debug switch to turn cast
   *  shadows off entirely (default on). */
  shadowsEnabled: boolean
  /** Campfire-shadow allow-flag (design.md §19.10, point 289): a suppressor over
   *  the level's preset. Default ON — medium/high enable campfire shadows, and a
   *  player can tune them off here; low never casts them regardless. */
  fireShadowsEnabled: boolean
  /** Allow-flag for a level's device-pixel-ratio cap BELOW 1 (LOW's primary
   *  fill-rate lever): off clamps the cap back to 1, for A/B tuning within the
   *  level. Default ON. */
  subOneDprEnabled: boolean
  /** Runtime terrain calibration via the development UI store. Null uses the preset. */
  terrainBaseScaleOverride: number | null
  /** Allow-flag for a level's flora density cut (floraDensity < 1): off draws
   *  the full dressing within the level, for A/B tuning. Default ON. */
  floraThinningEnabled: boolean
  /** Allow-flag for a level's off-screen wildlife behaviour throttle: off steps
   *  every animal every frame within the level, for A/B tuning. Default ON. */
  offscreenThrottleEnabled: boolean
  /** Debug diagnosis (point 111): render the settlement ground with a plain
   *  material (no TSL surface structure/normal) to isolate a WebGPU-only black
   *  patch. Default off. */
  groundDebugFlat: boolean
  /** Debug diagnosis (point 175): the dry-season flora deformation (crown
   *  bare-branch collapse + ground-flora sprout). Default on; toggling it off
   *  keeps the flora at its full shape (the season colour stays) to isolate
   *  whether that per-instance vertex deformation causes a WebGPU-only jump. */
  seasonCollapseEnabled: boolean
  /** F6 state-dump popup (design.md §21.1): the full game state for bug reports. */
  stateDumpOpen: boolean
  /** Live in-game benchmark (design.md §21.1, F8); null while none runs. */
  diagnosisQuality: Partial<QualityPreset> | null
  diagnosisRender: DiagnosisRenderOverrides | null
  benchProgress: BenchProgress | null
  /** Finished benchmark report awaiting download/copy; null when none. */
  benchReport: BenchReportFile | null
  /** Shift+F8: the preset selection window ahead of a diagnosis run is open. */
  diagnosisPicker: boolean
  /** Esc during a run raises this; the runner polls it and unwinds. */
  benchAbort: boolean
  /**
   * The chief's drums beating his message out (design.md §13.4, point 486), on
   * the WALL clock: what the player hears and watches, not in-game days. The
   * drummer figure animates from the exact `plan` sent to WebAudio and the
   * message display opens at `endsAt`; null while no message is being sent.
   * Transient scene furniture — what the message TAUGHT lives in the game state
   * and is saved there.
   */
  drumPerformance: { startedAt: number; endsAt: number; plan: DrumMessagePlan } | null
  /** A give waits for the running message instead of interrupting it. */
  deferredDrumAnswer: boolean
  /** Open bazaar bid awaiting accept/decline (design.md §10). */
  bazaarBid: { treasure: TreasureId; amount: number } | null
  setBazaarBid: (bid: { treasure: TreasureId; amount: number } | null) => void
  /** The chief sends this exact plan: sound and hands share its strike times. */
  startDrumMessage: (plan: DrumMessagePlan, now?: number) => void
  /** The drums have finished (or the settlement was left) — clears the beating. */
  clearDrumMessage: () => void
  setDialog: (d: Dialog) => void
  setPrompt: (p: string | null) => void
  setGuessKeyArmed: (armed: boolean) => void
  setEnterPlaceId: (id: string | null) => void
  toggleDebug: () => void
  /** Open/close one debug-menu group by id (design.md §21.3). */
  toggleDebugGroup: (id: string) => void
  toggleMap: () => void
  setWebglFallback: (fallback: boolean) => void
  dismissWebglWarning: () => void
  setRendererUnavailable: (unavailable: boolean) => void
  dismissRendererUnavailable: () => void
  setDeviceLost: (lost: boolean) => void
  dismissDeviceLost: () => void
  setFpsVisible: (visible: boolean) => void
  setSpeechConceptLabels: (on: boolean) => void
  setTraaEnabled: (enabled: boolean) => void
  setSeasonWetnessOverride: (wetness: number | null) => void
  setInvertLook: (invert: boolean) => void
  setLabelModifier: (modifier: LabelModifier) => void
  setWheelZoomEnabled: (enabled: boolean) => void
  setTravelZoom: (zoom: number) => void
  setJournalDnd: (dnd: boolean) => void
  /** Arm the touch layer and apply the mobile quality preset (once). */
  activateTouch: () => void
  /** Set the graphics quality level directly (debug-menu picker). Reads DERIVED
   *  through the effective* selectors; never clobbers the individual debug flags. */
  setDetailLevel: (level: DetailLevel) => void
  /** Step the graphics level one DOWN, wrapping the bottom to the top (F9):
   *  medium → low → high → medium. */
  cycleDetailLevel: () => void
  /** First start only: pick LOW for a weak adapter (point 1562). A no-op once
   *  the level came from the URL, the player, or an earlier pick, and for an
   *  unreadable adapter (which leaves a later remount free to decide). */
  pickStartDetailLevel: (adapter: string, dpr: number, probed?: string) => void
  setSsaoEnabled: (enabled: boolean) => void
  setShadowMapHalf: (half: boolean) => void
  setShadowsEnabled: (enabled: boolean) => void
  setFireShadowsEnabled: (enabled: boolean) => void
  setSubOneDprEnabled: (enabled: boolean) => void
  setFloraThinningEnabled: (enabled: boolean) => void
  setOffscreenThrottleEnabled: (enabled: boolean) => void
  setGroundDebugFlat: (flat: boolean) => void
  setSeasonCollapseEnabled: (enabled: boolean) => void
  toggleStateDump: () => void
  setBenchProgress: (progress: BenchProgress | null) => void
  setBenchReport: (report: BenchReportFile | null) => void
  setDiagnosisPicker: (open: boolean) => void
  requestBenchAbort: () => void
  clearBenchAbort: () => void
}

// Default bird's-eye zoom (design.md §21.4): the game starts here, and without
// the debug unlock this is also the furthest the wheel can zoom out — only the
// unlock opens the wider range. Zooming in (down to 0.125) is always available.
export const DEFAULT_TRAVEL_ZOOM = 0.5

// Seeded from ?quality= so the first frame already renders at the linked level (point 347)
const urlDetailLevel = typeof window !== 'undefined' ? startQualityFromUrl(window.location.search) : null

export const useUi = create<UiState>()((set) => ({
  dialog: null,
  prompt: null,
  guessKeyArmed: false,
  enterPlaceId: null,
  debugOpen: false,
  debugGroupsOpen: [],
  mapOpen: false,
  webglFallback: false,
  webglWarningDismissed: false,
  rendererUnavailable: false,
  rendererUnavailableDismissed: false,
  deviceLost: false,
  deviceLostDismissed: false,
  fpsVisible: true,
  speechConceptLabels: false,
  traaEnabled: true,
  seasonWetnessOverride: null,
  invertLook: true, // inverted vertical look is the shipped default (point 392)
  labelModifier: 'ctrl', // design.md §17.8 states Ctrl; the rebind is the escape hatch
  wheelZoomEnabled: false,
  journalDnd: false,
  travelZoom: DEFAULT_TRAVEL_ZOOM,
  touchActive: false,
  detailLevel: urlDetailLevel ?? 'medium',
  detailLevelSource: urlDetailLevel ? 'url' : 'default',
  ssaoEnabled: true,
  shadowMapHalf: false,
  shadowsEnabled: true,
  fireShadowsEnabled: true,
  subOneDprEnabled: true,
  terrainBaseScaleOverride: null,
  floraThinningEnabled: true,
  offscreenThrottleEnabled: true,
  groundDebugFlat: false,
  seasonCollapseEnabled: true,
  stateDumpOpen: false,
  diagnosisQuality: null,
  diagnosisRender: null,
  benchProgress: null,
  benchReport: null,
  diagnosisPicker: false,
  benchAbort: false,
  bazaarBid: null,
  drumPerformance: null,
  deferredDrumAnswer: false,
  setBazaarBid: (bazaarBid) => set({ bazaarBid }),
  // A message already being beaten out is never restarted — asking twice while
  // the drums sound would double the strikes over one another.
  startDrumMessage: (plan, now) =>
    set((s) => {
      if (s.drumPerformance) return s
      const startedAt = now ?? (typeof performance === 'undefined' ? Date.now() : performance.now())
      return {
        drumPerformance: {
          startedAt,
          endsAt: startedAt + Math.max(0, plan.duration) * 1000,
          plan,
        },
      }
    }),
  clearDrumMessage: () => set({ drumPerformance: null, deferredDrumAnswer: false }),
  // Closing or switching a dialog always discards a pending bazaar bid.
  setDialog: (dialog) => set({ dialog, bazaarBid: null }),
  setPrompt: (prompt) => set({ prompt }),
  setGuessKeyArmed: (guessKeyArmed) => set({ guessKeyArmed }),
  setEnterPlaceId: (enterPlaceId) => set({ enterPlaceId }),
  toggleDebug: () => set((s) => ({ debugOpen: !s.debugOpen })),
  toggleDebugGroup: (id) =>
    set((s) => ({
      debugGroupsOpen: s.debugGroupsOpen.includes(id)
        ? s.debugGroupsOpen.filter((g) => g !== id)
        : [...s.debugGroupsOpen, id],
    })),
  toggleMap: () => set((s) => ({ mapOpen: !s.mapOpen })),
  setWebglFallback: (webglFallback) => set({ webglFallback }),
  dismissWebglWarning: () => set({ webglWarningDismissed: true }),
  setRendererUnavailable: (rendererUnavailable) => set({ rendererUnavailable }),
  dismissRendererUnavailable: () => set({ rendererUnavailableDismissed: true }),
  setDeviceLost: (deviceLost) => set({ deviceLost }),
  dismissDeviceLost: () => set({ deviceLostDismissed: true }),
  setFpsVisible: (fpsVisible) => set({ fpsVisible }),
  setSpeechConceptLabels: (speechConceptLabels) => set({ speechConceptLabels }),
  setTraaEnabled: (traaEnabled) => set({ traaEnabled }),
  setSeasonWetnessOverride: (seasonWetnessOverride) => set({ seasonWetnessOverride }),
  setInvertLook: (invertLook) => set({ invertLook }),
  setLabelModifier: (labelModifier) => set({ labelModifier }),
  // Disabling the unlock clamps any zoom-out back to the default distance;
  // a zoomed-in view is kept.
  setWheelZoomEnabled: (wheelZoomEnabled) =>
    set((s) => ({ wheelZoomEnabled, travelZoom: wheelZoomEnabled ? s.travelZoom : Math.min(DEFAULT_TRAVEL_ZOOM, s.travelZoom) })),
  // Zooming in is always available; zooming out beyond the default distance
  // requires the debug unlock (design.md §21). The unlocked range reaches far
  // enough to take in the whole continent.
  setTravelZoom: (travelZoom) =>
    set((s) => ({ travelZoom: Math.min(s.wheelZoomEnabled ? 16 : DEFAULT_TRAVEL_ZOOM, Math.max(0.125, travelZoom)) })),
  setJournalDnd: (journalDnd) => set({ journalDnd }),
  // First touch arms the layer and applies the touch render overrides: TRAA off
  // (back to the render pass' MSAA), SSAO off, half-size shadow maps, campfire
  // shadows off. The graphics level itself is unchanged. Each stays
  // individually re-enablable in the debug menu. Idempotent — later touches are
  // a no-op so a debug re-enable is not clobbered.
  activateTouch: () =>
    set((s) =>
      s.touchActive
        ? s
        : { touchActive: true, traaEnabled: false, ssaoEnabled: false, shadowMapHalf: true, fireShadowsEnabled: false },
    ),
  // The graphics level is read DERIVED (the effective* selectors below), so —
  // unlike activateTouch — changing it writes ONLY the level and never touches
  // the player's individual debug flags, which stay available to tune within a
  // level. The F9 cycle steps DOWN (medium → low → high → medium).
  setDetailLevel: (detailLevel) => set({ detailLevel, detailLevelSource: 'player' }),
  cycleDetailLevel: () => set((s) => ({ detailLevel: nextDetailLevel(s.detailLevel), detailLevelSource: 'player' })),
  pickStartDetailLevel: (adapter, dpr, probed = '') =>
    set((s) =>
      s.detailLevelSource === 'default' && s.benchProgress === null && adapter !== 'unknown' && adapter !== ''
        ? { detailLevel: startDetailLevelForAdapter(adapter, dpr, probed), detailLevelSource: 'auto' }
        : {},
    ),
  setSsaoEnabled: (ssaoEnabled) => set({ ssaoEnabled }),
  setShadowMapHalf: (shadowMapHalf) => set({ shadowMapHalf }),
  setShadowsEnabled: (shadowsEnabled) => set({ shadowsEnabled }),
  setFireShadowsEnabled: (fireShadowsEnabled) => set({ fireShadowsEnabled }),
  setSubOneDprEnabled: (subOneDprEnabled) => set({ subOneDprEnabled }),
  setFloraThinningEnabled: (floraThinningEnabled) => set({ floraThinningEnabled }),
  setOffscreenThrottleEnabled: (offscreenThrottleEnabled) => set({ offscreenThrottleEnabled }),
  setGroundDebugFlat: (groundDebugFlat) => set({ groundDebugFlat }),
  setSeasonCollapseEnabled: (seasonCollapseEnabled) => set({ seasonCollapseEnabled }),
  toggleStateDump: () => set((s) => ({ stateDumpOpen: !s.stateDumpOpen })),
  setBenchProgress: (benchProgress) => set({ benchProgress }),
  setBenchReport: (benchReport) => set({ benchReport }),
  setDiagnosisPicker: (diagnosisPicker) => set({ diagnosisPicker }),
  requestBenchAbort: () => set({ benchAbort: true }),
  clearBenchAbort: () => set({ benchAbort: false }),
}))

// --- Effective render levers (design.md §21, F9 / point 276 part B) ----------
// Every render consumer reads its effective value through one of these
// selectors, which combine the current level's preset (QUALITY_PRESETS) with the
// individual debug allow-flags. The preset decides the level's baseline; the
// allow-flags (ssao/traa/shadows/fire, all default ON) are suppressors that let
// a player tune a feature OFF within a level without the level clobbering them.
// So a fresh install at 'medium' reads exactly the medium preset, and 'low'/
// 'high' shift every lever together.

/** The quality preset for the current graphics level. */
const qualityValue = <K extends keyof QualityPreset>(s: UiState, key: K): QualityPreset[K] => {
  const override = s.diagnosisQuality?.[key]
  return override === undefined ? QUALITY_PRESETS[s.detailLevel][key] : override
}

/** Device-pixel-ratio cap for the current level; null keeps the native ratio. A
 *  cap below 1 holds only while its allow-flag is on (off clamps it to 1). */
export const effectiveDprCap = (s: UiState): number | null => {
  const cap = qualityValue(s, 'dprCap')
  return cap !== null && cap < 1 && !s.subOneDprEnabled ? 1 : cap
}
/** SSAO renders when the level allows it AND the player has not tuned it off. */
export const effectiveSsao = (s: UiState): boolean => qualityValue(s, 'ssao') && s.ssaoEnabled
/** TRAA renders when the level allows it AND the player has not tuned it off. */
export const effectiveTraa = (s: UiState): boolean => qualityValue(s, 'traa') && s.traaEnabled
/** Bloom renders when the level allows it (no player-facing bloom flag). */
export const effectiveBloom = (s: UiState): boolean => qualityValue(s, 'bloom')
/** Sun shadows cast when the level allows it AND the player has not tuned them off. */
export const effectiveShadows = (s: UiState): boolean => qualityValue(s, 'sunShadows') && s.shadowsEnabled
/** Sun shadow-map resolution: the level's value, halved once more if the touch/
 *  debug half-map override is set (floored so it never reaches 0). */
export const effectiveShadowResolution = (s: UiState): number =>
  Math.max(256, Math.round(qualityValue(s, 'sunShadowResolution') / (s.shadowMapHalf ? 2 : 1)))
/** Campfire shadows (point 289) cast when the level allows it AND the player has
 *  not tuned them off. */
export const effectiveFireShadows = (s: UiState): boolean => qualityValue(s, 'fireShadows') && s.fireShadowsEnabled
/** Campfire cube-shadow map resolution for the current level (0 on a level
 *  without campfire shadows; the fireShadowsEnabled flag gates
 *  effectiveFireShadows, not this). */
export const effectiveFireShadowResolution = (s: UiState): number => qualityValue(s, 'fireShadowResolution')
/** Soft (PCF) campfire shadows — the costlier high-only variant. */
export const effectiveFireShadowSoft = (s: UiState): boolean => qualityValue(s, 'fireShadowSoft')
export const effectiveSimpleSea = (s: UiState): boolean => qualityValue(s, 'simpleSea')
export const effectiveSimpleTerrain = (s: UiState): boolean => qualityValue(s, 'simpleTerrain')
export const effectiveBatchSettlementBuildings = (s: UiState): boolean => qualityValue(s, 'batchSettlementBuildings')
export const effectiveSkyCloudOctaves = (s: UiState): number => qualityValue(s, 'skyCloudOctaves')

/** Near-ring terrain refinement (point 209) for the current level. */
export const effectiveTerrainRefine = (s: UiState): boolean => qualityValue(s, 'terrainRefine')
/** Per-frame terrain chunk build budget (ms) for the current level. */
export const effectiveTerrainBuildBudgetMs = (s: UiState): number => qualityValue(s, 'terrainBuildBudgetMs')
/** Whether terrain chunk builds are sliced across frames at the current level. */
export const effectiveTerrainBuildSliced = (s: UiState): boolean => qualityValue(s, 'terrainBuildSliced')
/** Base terrain segment scale for the current level or its development override. */
export const effectiveTerrainBaseScale = (s: UiState): number => {
  const scale = s.terrainBaseScaleOverride
  return scale !== null && Number.isFinite(scale) ? Math.min(1, Math.max(0.25, scale)) : qualityValue(s, 'terrainBaseScale')
}
/** Flora fog-radius factor for the current level (<1 tightens the spawn circle). */
export const effectiveFloraFogFactor = (s: UiState): number => qualityValue(s, 'floraFogFactor')
/** Flora/dressing density factor for the current level (1 = full); the
 *  allow-flag off draws the full dressing. */
export const effectiveFloraDensity = (s: UiState): number =>
  s.floraThinningEnabled ? qualityValue(s, 'floraDensity') : 1
/** Travel flora mesh scale for the current level. */
export const effectiveFloraMeshScale = (s: UiState): number => qualityValue(s, 'floraMeshScale')
/** Whether ground flora casts sun shadows at the current level. */
export const effectiveFloraCastShadow = (s: UiState): boolean => qualityValue(s, 'floraCastShadow')
/** Atmospheric haze/rain intensity factor for the current level (1 = full). */
export const effectiveWeatherIntensity = (s: UiState): number => qualityValue(s, 'weatherIntensity')
/** Frames between behaviour steps of an off-screen ambient animal (1 = every
 *  frame); the allow-flag off steps everyone every frame. */
export const effectiveOffscreenBehaviourInterval = (s: UiState): number =>
  s.offscreenThrottleEnabled ? qualityValue(s, 'offscreenBehaviourInterval') : 1
/** Radial segments of the villager figures' limb primitives (point 479). */
export const effectiveFigureLimbSegments = (s: UiState): number => qualityValue(s, 'figureLimbSegments')
/** Segments along the current of a settlement river's surface (work-order 482). */
export const effectivePlaceRiverSegments = (s: UiState): number => qualityValue(s, 'placeRiverSegments')
/** How many items of flotsam ride that current (work-orders 482, 1280). */
export const effectivePlaceRiverFlotsam = (s: UiState): number => qualityValue(s, 'placeRiverFlotsam')
export const effectiveSpringSegments = (s: UiState): number => qualityValue(s, 'springSegments')
export const effectiveSpringBubbles = (s: UiState): number => qualityValue(s, 'springBubbles')
/** Octaves of the one water detail field both halves of a settlement river read
 *  (work-order 525). */
export const effectiveWaterDetailOctaves = (s: UiState): number => qualityValue(s, 'waterDetailOctaves')
/** Radial segments of the detailed ungulates' swept bodies (work-order 1284). */
export const effectiveFaunaBodySegments = (s: UiState): number => qualityValue(s, 'faunaBodySegments')
/** Whether the bird's-eye herds walk on pivoted legs (work-order 414). */
export const effectiveHerdGait = (s: UiState): boolean => qualityValue(s, 'herdGait')
/** The Great Sphinx's site mesh level for the current preset. */
export const effectiveSphinxSiteDetail = (s: UiState) => qualityValue(s, 'sphinxSiteDetail')
/** The villagers' skinned-body resolution; 0 = the primitive figure (work-order "villager dress"). */
export const effectiveFigureBodySegments = (s: UiState): number => qualityValue(s, 'figureBodySegments')
/** Whether the villagers' skinned body is the glTF one (work-order "glTF villager body"). */
export const effectiveFigureGltfBody = (s: UiState): boolean => qualityValue(s, 'figureGltfBody')
/** Flame billboards and smoke puffs of the grass fire (design.md §19.8/§19.13). */
export const effectiveGrassFireFlames = (s: UiState): number => qualityValue(s, 'grassFireFlames')
export const effectiveGrassFireSmoke = (s: UiState): number => qualityValue(s, 'grassFireSmoke')
/** Smoke billboards over the village fire and the walker-dust pool (design.md §19.10). */
export const effectiveFireSmokePuffs = (s: UiState): number => qualityValue(s, 'fireSmokePuffs')
export const effectiveWalkerDustPuffs = (s: UiState): number => qualityValue(s, 'walkerDustPuffs')
/** Settlement rain impacts and lit drops (design.md §19.13). */
export const effectiveRainImpacts = (s: UiState): number => qualityValue(s, 'rainImpacts')
export const effectiveRainLitDrops = (s: UiState): boolean => qualityValue(s, 'rainLitDrops')
export const effectiveRainDrops = (s: UiState): number => qualityValue(s, 'rainDrops')
export const effectiveRainLayers = (s: UiState): number => qualityValue(s, 'rainLayers')
export const effectiveRainLightDamping = (s: UiState): boolean => qualityValue(s, 'rainLightDamping')
/** First-person eye adaptation at this level (design.md §2.7); the consumer
 *  additionally limits it to the settlement scene. */
export const effectiveEyeAdaptation = (s: UiState): boolean => qualityValue(s, 'eyeAdaptation')
/** Sun glare at this level: it is built on the bloom, so it needs bloom too. */
/** Horizon maps (design.md §2.7): fetched and applied only where this holds. */
export const effectiveHorizonMaps = (s: UiState): boolean => qualityValue(s, 'horizonMaps')
export const effectiveSunGlare = (s: UiState): boolean => qualityValue(s, 'sunGlare') && qualityValue(s, 'bloom')
/** The sun disc's gain before point 344; the bird's-eye view keeps it at every level. */
export const BIRDSEYE_SUN_DISC_GAIN = 3
/** Sky-dome sun-disc gain at this level; the raised gain feeds the glare and
 *  so applies in the first-person view only (design.md §2.7). */
export const effectiveSunDiscGain = (s: UiState, firstPerson: boolean): number =>
  firstPerson ? qualityValue(s, 'sunDiscGain') : BIRDSEYE_SUN_DISC_GAIN

// Dev hook for the headless verification (CLAUDE.md §7.2).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).__ui = useUi
}
