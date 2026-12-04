// UI store (design.md §10/§16/§21). Pure zustand transitions: the bird's-eye
// zoom clamp/unlock, dialog handling with the bazaar-bid discard, and the
// toggles. No browser needed.
import { describe, it, expect, beforeEach } from 'vitest'
import {
  useUi,
  LABEL_MODIFIERS,
  DEFAULT_TRAVEL_ZOOM,
  effectiveDprCap,
  effectiveSsao,
  effectiveTraa,
  effectiveBloom,
  effectiveShadows,
  effectiveShadowResolution,
  effectiveFireShadows,
  effectiveFireShadowResolution,
  effectiveFireShadowSoft,
  effectiveTerrainRefine,
  effectiveTerrainBaseScale,
  effectiveFloraFogFactor,
  effectiveFloraDensity,
  effectiveFloraMeshScale,
  effectiveOffscreenBehaviourInterval,
  effectiveFloraCastShadow,
  effectiveWeatherIntensity,
  effectiveSunDiscGain,
  BIRDSEYE_SUN_DISC_GAIN,
} from './ui'
import { QUALITY_PRESETS } from '../config/quality'

const u = () => useUi.getState()

beforeEach(() => {
  useUi.setState({
    dialog: null, prompt: null, debugOpen: false, mapOpen: false,
    webglFallback: false, webglWarningDismissed: false, fpsVisible: true,
    wheelZoomEnabled: false, journalDnd: false, travelZoom: DEFAULT_TRAVEL_ZOOM, bazaarBid: null,
    traaEnabled: true, touchActive: false, detailLevel: 'medium', ssaoEnabled: true, shadowMapHalf: false,
    shadowsEnabled: true, fireShadowsEnabled: true, groundDebugFlat: false, seasonCollapseEnabled: true,
    invertLook: true, subOneDprEnabled: true, terrainBaseScaleOverride: null, floraThinningEnabled: true, offscreenThrottleEnabled: true,
  })
})

describe('vertical look inversion (design.md §17.5, point 392)', () => {
  it('ships INVERTED and is toggled from there, not flipped elsewhere', () => {
    expect(useUi.getInitialState().invertLook).toBe(true) // the store's own default
    expect(u().invertLook).toBe(true)
    u().setInvertLook(false)
    expect(u().invertLook).toBe(false)
    u().setInvertLook(true)
    expect(u().invertLook).toBe(true)
  })
})

describe('the hold key for the name labels (design.md §17.8, work-order 601)', () => {
  it('ships on Ctrl and takes each of the offered modifiers', () => {
    expect(useUi.getInitialState().labelModifier).toBe('ctrl') // what §17.8 states
    expect(LABEL_MODIFIERS).toEqual(['ctrl', 'shift', 'alt'])
    for (const m of LABEL_MODIFIERS) {
      u().setLabelModifier(m)
      expect(u().labelModifier).toBe(m)
    }
    u().setLabelModifier('ctrl')
  })
})

describe('travel zoom (design.md §21)', () => {
  it('zooms in freely but clamps zoom-out to the default without the unlock', () => {
    u().setTravelZoom(0.3)
    expect(u().travelZoom).toBe(0.3) // zoom-in always allowed
    u().setTravelZoom(3)
    expect(u().travelZoom).toBe(DEFAULT_TRAVEL_ZOOM) // zoom-out beyond default blocked
    u().setTravelZoom(0.2)
    expect(u().travelZoom).toBe(0.2) // zoom-in below the default stays unclamped
    u().setTravelZoom(0.1)
    expect(u().travelZoom).toBe(0.125) // hard minimum (design.md §21.4)
  })

  it('the debug unlock allows zoom-out far enough to take in the continent', () => {
    u().setWheelZoomEnabled(true)
    u().setTravelZoom(3)
    expect(u().travelZoom).toBe(3)
    u().setTravelZoom(99)
    expect(u().travelZoom).toBe(16) // hard maximum — whole-continent view
  })

  it('disabling the unlock clamps a wide view back but keeps a zoomed-in one', () => {
    u().setWheelZoomEnabled(true)
    u().setTravelZoom(3)
    u().setWheelZoomEnabled(false)
    expect(u().travelZoom).toBe(DEFAULT_TRAVEL_ZOOM)

    u().setWheelZoomEnabled(true)
    u().setTravelZoom(0.3)
    u().setWheelZoomEnabled(false)
    expect(u().travelZoom).toBe(0.3)
  })
})

describe('dialogs and bazaar bid (design.md §10)', () => {
  it('opening/closing a dialog discards a pending bazaar bid', () => {
    u().setBazaarBid({ treasure: 'gold', amount: 120 })
    expect(u().bazaarBid).not.toBeNull()
    u().setDialog({ kind: 'agency' })
    expect(u().bazaarBid).toBeNull()
    u().setBazaarBid({ treasure: 'silver', amount: 30 })
    u().setDialog(null)
    expect(u().bazaarBid).toBeNull()
  })
})

describe('toggles and flags', () => {
  it('toggles debug, map and dnd', () => {
    u().toggleDebug()
    expect(u().debugOpen).toBe(true)
    u().toggleMap()
    expect(u().mapOpen).toBe(true)
    u().setJournalDnd(true)
    expect(u().journalDnd).toBe(true)
  })

  it('dismisses the WebGL-fallback warning permanently', () => {
    u().setWebglFallback(true)
    u().dismissWebglWarning()
    expect(u().webglFallback).toBe(true)
    expect(u().webglWarningDismissed).toBe(true)
  })
})

describe('touch layer + mobile quality preset (design.md §17.5, point 84)', () => {
  it('activateTouch arms the layer and drops to the mobile preset', () => {
    expect(u().touchActive).toBe(false)
    u().activateTouch()
    expect(u().touchActive).toBe(true)
    expect(u().traaEnabled).toBe(false) // back to render-pass MSAA
    expect(u().ssaoEnabled).toBe(false)
    expect(u().shadowMapHalf).toBe(true)
    expect(u().fireShadowsEnabled).toBe(false) // touch suppresses campfire shadows
  })

  it('keeps low terrain and flora geometry when the touch flags activate', () => {
    u().setDetailLevel('low')
    u().activateTouch()
    expect(effectiveTerrainBaseScale(u())).toBe(QUALITY_PRESETS.low.terrainBaseScale)
    expect(effectiveFloraMeshScale(u())).toBe(QUALITY_PRESETS.low.floraMeshScale)
  })

  it('is idempotent — a later touch does not clobber a debug re-enable', () => {
    u().activateTouch()
    // The player re-enables SSAO in the debug menu.
    u().setSsaoEnabled(true)
    u().activateTouch() // another touchstart
    expect(u().ssaoEnabled).toBe(true) // not reset by the second activation
    expect(u().touchActive).toBe(true)
  })

  it('each preset flag stays individually settable', () => {
    u().setSsaoEnabled(false)
    expect(u().ssaoEnabled).toBe(false)
    u().setShadowMapHalf(true)
    expect(u().shadowMapHalf).toBe(true)
    expect(u().shadowsEnabled).toBe(true) // default on
    u().setShadowsEnabled(false)
    expect(u().shadowsEnabled).toBe(false)
    expect(u().groundDebugFlat).toBe(false) // default off
    u().setGroundDebugFlat(true)
    expect(u().groundDebugFlat).toBe(true)
    expect(u().seasonCollapseEnabled).toBe(true) // default on (point 175 diagnostic)
    u().setSeasonCollapseEnabled(false)
    expect(u().seasonCollapseEnabled).toBe(false)
    // Campfire-shadow allow-flag (design.md §19.10, point 289): ON by default —
    // medium/high enable campfire shadows through the level preset.
    expect(u().fireShadowsEnabled).toBe(true)
    u().setFireShadowsEnabled(false)
    expect(u().fireShadowsEnabled).toBe(false)
  })
})

describe('graphics quality level (design.md §21, F9 / point 276 part B)', () => {
  it('defaults to medium and reads that preset through every effective selector', () => {
    expect(u().detailLevel).toBe('medium')
    const m = QUALITY_PRESETS.medium
    expect(effectiveDprCap(u())).toBe(m.dprCap) // 1 → capped at one pixel per CSS pixel
    expect(effectiveSsao(u())).toBe(false) // SSAO only in high
    expect(effectiveTraa(u())).toBe(true)
    expect(effectiveBloom(u())).toBe(true)
    expect(effectiveShadows(u())).toBe(true)
    expect(effectiveShadowResolution(u())).toBe(m.sunShadowResolution) // 2048
    expect(effectiveFireShadows(u())).toBe(true) // medium enables campfire shadows
    expect(effectiveFireShadowResolution(u())).toBe(256)
    expect(effectiveFireShadowSoft(u())).toBe(false)
    expect(effectiveTerrainRefine(u())).toBe(true)
    expect(effectiveFloraFogFactor(u())).toBe(1)
    expect(effectiveFloraCastShadow(u())).toBe(true)
    expect(effectiveWeatherIntensity(u())).toBe(1)
  })

  it('low is the frugal floor: dpr below 1, all post off, no shadows at all, tight flora', () => {
    u().setDetailLevel('low')
    expect(effectiveDprCap(u())).toBe(QUALITY_PRESETS.low.dprCap)
    expect(effectiveDprCap(u())!).toBeLessThan(1)
    expect(effectiveSsao(u())).toBe(false)
    expect(effectiveTraa(u())).toBe(false)
    expect(effectiveBloom(u())).toBe(false)
    // Point 305 (M1-Pro tuning): no sun shadows on low — the shadow passes were
    // the benchmark's biggest remaining GPU/draw-call lever after dpr + post.
    expect(effectiveShadows(u())).toBe(false)
    expect(effectiveShadowResolution(u())).toBe(1024) // moot while shadows are off
    expect(effectiveFireShadows(u())).toBe(false)
    expect(effectiveTerrainRefine(u())).toBe(false)
    expect(effectiveFloraFogFactor(u())).toBeLessThan(1)
    expect(effectiveFloraCastShadow(u())).toBe(false)
    expect(effectiveWeatherIntensity(u())).toBeLessThan(1)
  })

  it('uses the preset terrain grids and clamps a numeric debug override', () => {
    expect(effectiveTerrainBaseScale(u())).toBe(1)
    u().setDetailLevel('high')
    expect(effectiveTerrainBaseScale(u())).toBe(1)
    u().setDetailLevel('low')
    expect(effectiveTerrainBaseScale(u())).toBe(QUALITY_PRESETS.low.terrainBaseScale)
    useUi.setState({ terrainBaseScaleOverride: 0.75 })
    expect(effectiveTerrainBaseScale(u())).toBe(0.75)
    useUi.setState({ terrainBaseScaleOverride: 0 })
    expect(effectiveTerrainBaseScale(u())).toBe(0.25)
    useUi.setState({ terrainBaseScaleOverride: 2 })
    expect(effectiveTerrainBaseScale(u())).toBe(1)
    useUi.setState({ terrainBaseScaleOverride: NaN })
    expect(effectiveTerrainBaseScale(u())).toBe(QUALITY_PRESETS.low.terrainBaseScale)
  })

  it('the sub-1 dpr cap is debug-tunable within LOW: its allow-flag clamps it back to 1', () => {
    u().setDetailLevel('low')
    u().setSubOneDprEnabled(false)
    expect(effectiveDprCap(u())).toBe(1)
    u().setSubOneDprEnabled(true)
    expect(effectiveDprCap(u())).toBe(QUALITY_PRESETS.low.dprCap)
    // A native-ratio level is never touched by the flag.
    u().setDetailLevel('high')
    u().setSubOneDprEnabled(false)
    expect(effectiveDprCap(u())).toBeNull()
  })

  it('reduces flora meshes only on low', () => {
    expect(effectiveFloraMeshScale(u())).toBe(1)
    u().setDetailLevel('high')
    expect(effectiveFloraMeshScale(u())).toBe(1)
    u().setDetailLevel('low')
    expect(effectiveFloraMeshScale(u())).toBe(QUALITY_PRESETS.low.floraMeshScale)
  })

  it('the flora density reads the level and is debug-tunable within it', () => {
    expect(effectiveFloraDensity(u())).toBe(1) // medium: full dressing
    u().setDetailLevel('low')
    expect(effectiveFloraDensity(u())).toBe(QUALITY_PRESETS.low.floraDensity)
    expect(effectiveFloraDensity(u())).toBeLessThan(1)
    u().setFloraThinningEnabled(false)
    expect(effectiveFloraDensity(u())).toBe(1)
  })

  it('the off-screen wildlife throttle reads the level and is debug-tunable within it', () => {
    expect(effectiveOffscreenBehaviourInterval(u())).toBe(1) // medium: every frame
    u().setDetailLevel('low')
    expect(effectiveOffscreenBehaviourInterval(u())).toBe(QUALITY_PRESETS.low.offscreenBehaviourInterval)
    u().setOffscreenThrottleEnabled(false)
    expect(effectiveOffscreenBehaviourInterval(u())).toBe(1)
  })

  it('the touch preset stays a SUBSET of low: on LOW it changes no effective lever', () => {
    u().setDetailLevel('low')
    const before = {
      dpr: effectiveDprCap(u()), ssao: effectiveSsao(u()), traa: effectiveTraa(u()),
      shadows: effectiveShadows(u()), fire: effectiveFireShadows(u()), flora: effectiveFloraFogFactor(u()),
    }
    u().activateTouch()
    expect({
      dpr: effectiveDprCap(u()), ssao: effectiveSsao(u()), traa: effectiveTraa(u()),
      shadows: effectiveShadows(u()), fire: effectiveFireShadows(u()), flora: effectiveFloraFogFactor(u()),
    }).toEqual(before)
  })

  it('high is the richest: SSAO on, 4096 shadows, the soft campfire variant', () => {
    u().setDetailLevel('high')
    expect(effectiveSsao(u())).toBe(true)
    expect(effectiveShadowResolution(u())).toBe(4096)
    expect(effectiveFireShadows(u())).toBe(true)
    expect(effectiveFireShadowResolution(u())).toBe(512)
    expect(effectiveFireShadowSoft(u())).toBe(true)
  })

  it('cycleDetailLevel steps DOWN and wraps: medium → low → high → medium', () => {
    expect(u().detailLevel).toBe('medium')
    u().cycleDetailLevel()
    expect(u().detailLevel).toBe('low')
    u().cycleDetailLevel()
    expect(u().detailLevel).toBe('high')
    u().cycleDetailLevel()
    expect(u().detailLevel).toBe('medium')
  })

  it('the allow-flags suppress a feature WITHIN a level without the level clobbering them', () => {
    // At high, SSAO/shadows/fire are on; the player tunes SSAO off for testing.
    u().setDetailLevel('high')
    u().setSsaoEnabled(false)
    expect(effectiveSsao(u())).toBe(false) // suppressed
    expect(u().ssaoEnabled).toBe(false) // the flag holds
    // Switching level does NOT rewrite the flag (unlike activateTouch).
    u().setDetailLevel('medium')
    expect(u().ssaoEnabled).toBe(false) // untouched by the level change
    u().setDetailLevel('high')
    expect(effectiveSsao(u())).toBe(false) // the player's suppression still holds
  })

  it('the half-map override halves the level shadow resolution again (floored)', () => {
    u().setDetailLevel('medium')
    u().setShadowMapHalf(true)
    expect(effectiveShadowResolution(u())).toBe(1024) // 2048 / 2 — the touch look
    u().setDetailLevel('high')
    expect(effectiveShadowResolution(u())).toBe(2048) // 4096 / 2
  })

  it('the touch preset stays a SUBSET of low without switching the level', () => {
    // Touch drops SSAO/TRAA/fire off and shadow maps to half, all at the default
    // medium level — never regressed by the quality-level system.
    u().activateTouch()
    expect(u().detailLevel).toBe('medium') // the level itself is untouched
    expect(effectiveSsao(u())).toBe(false)
    expect(effectiveTraa(u())).toBe(false)
    expect(effectiveFireShadows(u())).toBe(false)
    expect(effectiveShadowResolution(u())).toBe(1024) // half of medium's 2048
    expect(effectiveBloom(u())).toBe(true) // touch keeps bloom, as before
  })
})

describe('speechConceptLabels (the debug view on the speech labels)', () => {
  it('is OFF by default — it hands the player the answer the mechanic asks him to work out', () => {
    expect(useUi.getState().speechConceptLabels).toBe(false)
  })

  it('toggles both ways', () => {
    useUi.getState().setSpeechConceptLabels(true)
    expect(useUi.getState().speechConceptLabels).toBe(true)
    useUi.getState().setSpeechConceptLabels(false)
    expect(useUi.getState().speechConceptLabels).toBe(false)
  })
})

describe('the sun-disc gain (design.md §2.7, point 344)', () => {
  it('raises the disc at high in the first-person view only; the bird\'s-eye view keeps the old gain', () => {
    for (const level of ['low', 'medium', 'high'] as const) {
      useUi.getState().setDetailLevel(level)
      expect(effectiveSunDiscGain(useUi.getState(), true)).toBe(QUALITY_PRESETS[level].sunDiscGain)
      expect(effectiveSunDiscGain(useUi.getState(), false)).toBe(BIRDSEYE_SUN_DISC_GAIN)
    }
    expect(QUALITY_PRESETS.high.sunDiscGain).toBeGreaterThan(BIRDSEYE_SUN_DISC_GAIN)
  })
})
