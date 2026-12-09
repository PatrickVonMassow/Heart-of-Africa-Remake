// Region-dependent climate optics for the travel view (design.md §19):
// desert heat haze, humid jungle mist, clear highland air. Implemented as a
// smoothly interpolated scene fog plus low ground haze layers whose color and
// opacity follow the current region. Visual, apart from the thunder it
// schedules and the shared weather state it writes (CURRENT_WEATHER, the flora
// fog far, the ground soak).

import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { useTimedFrame } from '../../render/useTimedFrame'
import * as THREE from 'three/webgpu'
import { float, hash, instanceIndex, max, mix, positionLocal, positionWorld, smoothstep, texture, time, uniform, uv, vec2, vec3 } from 'three/tsl'
import { demTexel } from '../../render/demElevation'
import { getHazeNoiseTexture } from '../../render/hazeNoise'
import { balance, START_YEAR } from '../../config/balance'
import { useGame } from '../../state/store'
import { useUi, effectiveWeatherIntensity } from '../../state/ui'
import { setSkyHarmattan, setSkyOvercast } from '../../render/skyOvercast'
import { setGroundWetness } from '../../render/seasonTint'
import { setHail } from '../../render/seasonalSnow'
import { FLORA_FOG } from './floraStreaming'
import { smoothedWetnessAt } from '../../render/seasonField'
import {
  advanceGroundWetness,
  CURRENT_WEATHER,
  groundWetnessFactor,
  HARMATTAN_PALE,
  hailAt,
  harmattanAt,
  harmattanSkyParams,
  RAIN_GRAY,
  rainAmount,
  seasonFogParams,
  skyOvercastParams,
  thunderstormAt,
  thunderDelaySeconds,
  strikeSchedulerStep,
  type StrikeSchedulerState,
} from '../../systems/season'
import { playThunder } from '../../systems/ambience'
import { elevationAt } from '../../world/geodata'
import type { RegionId } from '../../world/geo'

interface FogPreset {
  color: string
  near: number
  far: number
  /** Ground haze opacity (heat shimmer / mist). */
  haze: number
  hazeColor: string
  hazeHeight: number
}

// Stylized climate per region (design.md §3/§19). The east/south presets keep
// long sight lines ("klare Luft im Hochland"), the Congo basin sits in damp
// mist, the Sahara in warm dust.
// Haze opacities kept low: the layers read as fine drifting dust — at higher
// values their large noise features read as gray cloud blobs over the map.
const FOG_PRESETS: Record<RegionId, FogPreset> = {
  north: { color: '#e2d6ba', near: 70, far: 200, haze: 0.09, hazeColor: '#f4e2b6', hazeHeight: 1.1 },
  west: { color: '#d5dfe2', near: 90, far: 250, haze: 0.04, hazeColor: '#eee6c8', hazeHeight: 1.3 },
  central: { color: '#d1e0d2', near: 55, far: 165, haze: 0.12, hazeColor: '#e2efdc', hazeHeight: 2.2 },
  east: { color: '#d2e2ee', near: 130, far: 330, haze: 0, hazeColor: '#ffffff', hazeHeight: 1.5 },
  south: { color: '#d5dde4', near: 105, far: 280, haze: 0, hazeColor: '#ffffff', hazeHeight: 1.5 },
}

// Three layers (point 1542, was five): each layer is a full-coverage
// transparent pass, the desert's main pixel cost. The per-layer opacity is
// raised by 5/3 so the stacked density matches the former five layers to
// first order (equal-alpha stacking: 37.6 % vs 38.6 % at the desert's 0.09,
// 47.2 % vs 48.8 % at the central mist's 0.12).
const HAZE_LAYERS = 3
const HAZE_LAYER_GAIN = 5 / HAZE_LAYERS

// Rain field (design.md §19 seasons, point 120c): thin falling streaks in a
// column around the traveller. MODULE singletons like the fog (point 96): a
// fresh material per mount would re-link travel programs on every re-entry.
const RAIN_COUNT = 900
const RAIN_RADIUS = 55
const RAIN_HEIGHT = 42
const RAIN_FALL_SPEED = 26
let rainSingleton: { material: THREE.MeshBasicNodeMaterial; opacityU: { value: number }; hailU: { value: number } } | null = null
function getRain() {
  if (rainSingleton) return rainSingleton
  const opacityU = uniform(0)
  const hailU = uniform(0)
  const m = new THREE.MeshBasicNodeMaterial()
  m.transparent = true
  m.depthWrite = false
  m.side = THREE.DoubleSide
  m.fog = false
  // Per-instance placement from the instance index alone — no matrices, no CPU
  // per-frame work: a hashed xz offset inside the column and a fall phase that
  // wraps over the column height.
  const i = instanceIndex.toFloat()
  const rx = hash(i.mul(3).add(1)).sub(0.5).mul(RAIN_RADIUS * 2)
  const rz = hash(i.mul(3).add(2)).sub(0.5).mul(RAIN_RADIUS * 2)
  const phase = hash(i.mul(3))
  const fall = phase.mul(RAIN_HEIGHT).sub(time.mul(RAIN_FALL_SPEED)).mod(RAIN_HEIGHT)
  m.positionNode = positionLocal.add(vec3(rx, fall, rz))
  // Hail whitens the falling streaks (point 141b); their shape stays a streak.
  m.colorNode = mix(vec3(0.62, 0.68, 0.75), vec3(0.95, 0.96, 0.98), hailU)
  // Fade toward the column edge so no square silhouette shows, and thin the
  // streaks with the rain amount.
  const edge = max(rx.abs(), rz.abs()).div(RAIN_RADIUS)
  m.opacityNode = opacityU.mul(smoothstep(float(1), float(0.55), edge)).mul(0.75)
  rainSingleton = { material: m, opacityU, hailU }
  return rainSingleton
}
let rainGeometrySingleton: THREE.PlaneGeometry | null = null
function getRainGeometry() {
  // A slim vertical quad; the second, 90°-rotated instance set crosses it so
  // the streaks read from every camera yaw.
  rainGeometrySingleton ??= new THREE.PlaneGeometry(0.06, 1.35)
  return rainGeometrySingleton
}

// MODULE singletons (point 96): scene.fog participates in every material's
// pipeline cache key, so a fresh Fog instance per mount would invalidate and
// re-link the whole travel program set on re-entry after a place visit.
// The flora streaming sizes its spawn circle by the season-free
// `FLORA_FOG.far`, not by this lerped fog (point 171).
const TRAVEL_FOG = new THREE.Fog('#cfe0ea', 95, 260)
const TRAVEL_BACKGROUND = new THREE.Color('#cfe0ea')

/** Benchmark lever (point 1542): false hides the ground haze layers. */
let hazeEnabled = true
export function setClimateHazeEnabled(enabled: boolean): void {
  hazeEnabled = enabled
}

export function getClimateHazeEnabled(): boolean {
  return hazeEnabled
}

export function Climate() {
  const scene = useThree((s) => s.scene)
  const hazeGroup = useRef<THREE.Group>(null)
  const rainGroup = useRef<THREE.Group>(null)
  const rain = getRain()

  // Imperative fog so near/far/color can be lerped smoothly per frame.
  useEffect(() => {
    TRAVEL_FOG.color.set('#cfe0ea')
    TRAVEL_FOG.near = 95
    TRAVEL_FOG.far = 260
    scene.fog = TRAVEL_FOG
    scene.background = TRAVEL_BACKGROUND
    return () => {
      scene.fog = null
      scene.background = null
    }
  }, [scene])

  const haze = useMemo(() => {
    const opacityU = uniform(0)
    const colorU = uniform(new THREE.Color('#f4e2b6'))
    const m = new THREE.MeshBasicNodeMaterial()
    m.transparent = true
    m.depthWrite = false
    m.side = THREE.DoubleSide
    m.fog = false
    // Fine-grained dust streaks: a lower frequency turns the noise features
    // into ~20-unit patches that read as gray cloud blobs over the terrain.
    // Point 1556: the former per-fragment 3-octave 3D MaterialX fractal noise
    // (x/y scroll +0.03, z sweep 0.05 cells/s) is baked once into a tiling
    // texture of the same noise (render/hazeNoise.ts). Two reads of independent
    // slices (R, G) drift against each other in place of the z sweep; their
    // centred sum is scaled by 1/sqrt(2) so the noise variance — and with it
    // n*n, the opacity — stays.
    const cfg = balance.climateHaze
    const noiseTex = getHazeNoiseTexture(cfg.noiseTextureSize, cfg.noiseTilePeriod)
    const p = positionWorld.xz.mul(0.13)
    const a = texture(noiseTex, p.add(time.mul(0.03)).div(cfg.noiseTilePeriod)).r
    const b = texture(
      noiseTex,
      p.add(vec2(time.mul(cfg.crossDriftX), time.mul(cfg.crossDriftY))).add(vec2(5.3, 2.9)).div(cfg.noiseTilePeriod),
    ).g
    const n = a.add(b).sub(1).mul(Math.SQRT1_2).add(0.5)
    // Square (Chebyshev) fade toward the quad edges, wide enough that no rotated-square
    // silhouette of the layer quad ever shows.
    const edge = max(uv().x.sub(0.5).abs(), uv().y.sub(0.5).abs())
    const edgeFade = smoothstep(0.48, 0.2, edge)
    // Ground dust belongs over dry ground: over open water the pale veils
    // read as gray cloud blobs on the dark sea (and as milky drifting
    // patches on the Nile), so the haze fades out across the shoreline and
    // over rivers/lakes. Elevation alone cannot exclude rivers — their
    // carved valleys lie above sea level — hence the baked inland-water
    // channel of the shared DEM texture.
    const lon = positionWorld.x.div(10)
    const lat = positionWorld.z.negate().div(10)
    // One fetch serves both channels (R elevation, G inland water).
    const dem = demTexel(lon, lat)
    const overLand = smoothstep(float(-6), float(6), dem.r).mul(dem.g.oneMinus())
    m.colorNode = colorU
    m.opacityNode = n.mul(n).mul(opacityU).mul(HAZE_LAYER_GAIN).mul(edgeFade).mul(overLand)
    return { material: m, opacityU, colorU }
  }, [])

  const targetColor = useMemo(() => new THREE.Color(), [])
  const rainColor = useMemo(() => new THREE.Color(), [])
  const dustColor = useMemo(() => new THREE.Color(), [])
  const hazeTarget = useMemo(() => new THREE.Color(), [])
  /** This frame's effective season wetness, for the dev hook. */
  const wetness = useRef(0)
  /** Accumulated ground soak (point 225): rises while it rains, decays when dry. */
  const groundWet = useRef(0)
  /** Lightning flash (0..1) and its strike scheduler on the render clock (point 166). */
  const flashRef = useRef(0)
  const strikeState = useRef<StrikeSchedulerState>({ nextAt: 0, count: 0, lastOpenAt: 0 })
  /** Peak flash since the last reset — the verify probe reads THIS (a flash lasts
   *  only a few updates at the headless clamped dt, so a per-frame poll races the
   *  decay). */
  const flashPeakRef = useRef(0)

  // Dev hook for the headless verification (CLAUDE.md §7.2).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__climate = {
      fog: () => {
        const f = scene.fog as THREE.Fog | null
        return f ? { near: f.near, far: f.far } : null
      },
      hazeOpacity: () => haze.opacityU.value as number,
      // The benchmark lever and its effect on the drawn group (point 1542).
      hazeEnabled: () => hazeEnabled,
      hazeShown: () => hazeGroup.current?.visible ?? false,
      seasonWetness: () => wetness.current,
      groundWet: () => groundWet.current,
      rainOpacity: () => rain.opacityU.value,
      dust: () => CURRENT_WEATHER.dust,
      hail: () => rain.hailU.value,
      flash: () => flashRef.current,
      flashPeak: () => flashPeakRef.current,
      resetFlashPeak: () => {
        flashPeakRef.current = 0
      },
      strikes: () => strikeState.current.count,
      // Fire a strike NOW (verify hook): the same flash + delayed thunder a real
      // storm strike produces — lets the live check prove the runtime wiring
      // deterministically, without the fragile positioning onto a natural storm
      // cell. The GATE (only fires inside a storm) is pure-tested separately.
      forceStrike: (strength = 0.8) => {
        flashRef.current = strength
        if (strength > flashPeakRef.current) flashPeakRef.current = strength
        playThunder(thunderDelaySeconds(strikeState.current.count), strength)
        strikeState.current.count++
      },
      thunderstorm: () => {
        const s = useGame.getState()
        return thunderstormAt(s.day, -s.pos.z / 10, s.pos.x / 10, START_YEAR, elevationAt(-s.pos.z / 10, s.pos.x / 10))
      },
    }
    return () => {
      delete w.__climate
    }
  }, [scene, haze, rain])

  useTimedFrame('climate', ({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const k = Math.min(1, dt * 0.8) // slow blend across region borders
    const s = useGame.getState()
    const preset = FOG_PRESETS[s.region]
    // No haze in the debug-only zoom range (design.md §21): beyond the default
    // camera distance the fog recedes to the horizon and the ground haze fades
    // out, so a zoomed-out view — up to the whole continent — stays clear.
    // The haze ramp is tight (gone by ~1.25x): already slightly widened views
    // read the dust veils as floating gray clouds over the map.
    const zoom = useUi.getState().travelZoom
    const clearView = Math.min(1, Math.max(0, (zoom - 1) / 0.6))
    const hazeClear = Math.min(1, Math.max(0, (zoom - 1) / 0.25))
    // The flora's season-free spawn far (point 175): the region base far extended
    // only by the zoom's clearView, NOT the season. Constant at a steady zoom, so
    // the flora no longer rebuilds several times a second on the season's per-frame
    // fog drift — the trigger of the WebGPU crown jitter. See FLORA_FOG.
    FLORA_FOG.far = preset.far + (12000 - preset.far) * clearView

    // Season (design.md §19, point 120): the wet season closes the sight lines
    // and grays the light toward overcast — derived from the in-game date and
    // the traveller's place (lat/lon/elevation), or forced by the debug
    // selector. The zoomed-out debug view stays season-free like it stays
    // haze-free: clearView already lerps the fog to the horizon regardless.
    const lon = s.pos.x / 10
    const lat = -s.pos.z / 10
    // Point 167: the traversal weather samples the SPATIALLY-SMOOTHED wetness
    // (the same blurred zone-weight field the greenness uses), so rain/fog/dim
    // ramp across a climate-zone border instead of snapping on within a stride.
    // The discrete effectiveWetness (one climateZoneAt zone) stepped at borders.
    const wet = smoothedWetnessAt(
      s.day, lat, lon, START_YEAR,
      useUi.getState().seasonWetnessOverride,
    )
    wetness.current = wet
    CURRENT_WEATHER.wetness = wet
    // The harmattan (point 140): the Sahel's dry-season dust pall. Its own
    // driver beside the wetness — the dust season IS the dry season, so the
    // two never fire together at one place.
    const dust = harmattanAt(s.day, lat, lon, START_YEAR)
    CURRENT_WEATHER.dust = dust
    const fogSeason = seasonFogParams(wet, balance.season.weatherStrength)
    const pall = harmattanSkyParams(dust, balance.season.weatherStrength)

    // The dome grays with the fog, and stays season-free in the debug zoom for
    // the same reason the haze does.
    const sky = skyOvercastParams(wet, balance.season.weatherStrength)
    setSkyOvercast(sky.grayMix * (1 - clearView), sky.cloudBoost * (1 - clearView))
    setSkyHarmattan(pall.paleMix * (1 - clearView))

    // Rain follows the traveller and fades out in the debug zoom, like the
    // haze: a zoomed-out map view full of streaks would read as noise.
    // Hail (point 141b): rare, deterministic, only inside a heavy storm. The
    // pellets ride the rain field (whitened, via hailU) and the ground takes a
    // brief white dusting around the storm cell.
    const hail = hailAt(s.day, lat, lon, START_YEAR, elevationAt(lat, lon)) *
      Math.min(1, Math.max(0, balance.season.weatherStrength))
    setHail(hail * (1 - hazeClear), s.pos.x, s.pos.z)
    rain.hailU.value += (hail - rain.hailU.value) * k

    // Thunderstorm (design.md §19.13, point 166): inside a heavy storm, lightning
    // FLASHES fire on the render clock, each scheduling its THUNDER 1-4 s later so
    // the pair reads as weather, never a silent flash. The flash brightens the
    // scene via CURRENT_WEATHER.flash (read by the sun light and the sky dome) and
    // decays in about half a second at 60 fps. Hidden in the debug zoom-out like
    // the rest of the weather.
    // The scheduler step is the shared pure strikeSchedulerStep: it re-arms after
    // every bolt and survives the gate's per-day/per-cell flicker while the
    // traveller drives (the "thunder only once" fix — see STRIKE_HOLD_SECONDS in
    // systems/season.ts).
    const stormStrength =
      thunderstormAt(s.day, lat, lon, START_YEAR, elevationAt(lat, lon)) *
      Math.min(1, Math.max(0, balance.season.weatherStrength)) *
      (1 - hazeClear)
    const boltDelay = strikeSchedulerStep(strikeState.current, stormStrength, clock.elapsedTime)
    if (boltDelay !== null) {
      flashRef.current = stormStrength // the bolt
      if (stormStrength > flashPeakRef.current) flashPeakRef.current = stormStrength
      playThunder(boltDelay, stormStrength)
    }
    flashRef.current *= Math.max(0, 1 - dt * 7) // fast decay (~0.6 s at 60 fps)
    if (flashRef.current < 0.01) flashRef.current = 0
    CURRENT_WEATHER.flash = flashRef.current
    // The low graphics level (point 276) thins the haze/rain pall so fewer
    // full-screen fragments are shaded; medium/high pass 1 (unchanged). Only the
    // DISPLAYED weather scales — the real rain (groundWet, season) is untouched.
    const weatherIntensity = effectiveWeatherIntensity(useUi.getState())
    const rainReal = rainAmount(wet, balance.season.weatherStrength)
    const rainTarget = rainReal * (1 - hazeClear) * weatherIntensity
    rain.opacityU.value += (rainTarget - rain.opacityU.value) * k

    // Wet ground (design.md §19.13, point 225): the ground darkens and glosses
    // as it rains — more the harder AND the longer. The soak accumulates from
    // the REAL rain (zoom-independent), and only the DISPLAYED wetness fades in
    // the debug zoom-out (clearView), like the rest of the weather look.
    groundWet.current = advanceGroundWetness(groundWet.current, rainReal, dt)
    const wetGround = groundWetnessFactor(rainReal, groundWet.current, balance.season.wetGroundStrength)
    setGroundWetness(wetGround * (1 - clearView))
    const rg = rainGroup.current
    if (rg) {
      rg.visible = rain.opacityU.value > 0.01
      if (rg.visible) rg.position.set(s.pos.x, 0, s.pos.z)
    }

    const fog = scene.fog as THREE.Fog | null
    if (fog) {
      targetColor.set(preset.color)
      rainColor.set(RAIN_GRAY)
      targetColor.lerp(rainColor, fogSeason.grayMix * (1 - clearView))
      // The dust pall whitens the fog and closes the sight lines harder than
      // the rain does ("a milky pall that masks distant views", <=1km haze).
      dustColor.set(HARMATTAN_PALE)
      targetColor.lerp(dustColor, pall.paleMix * (1 - clearView))
      fog.color.lerp(targetColor, k)
      const range = fogSeason.rangeFactor * pall.rangeFactor
      const nearT = preset.near * range + (6000 - preset.near * range) * clearView
      const farT = preset.far * range + (12000 - preset.far * range) * clearView
      fog.near += (nearT - fog.near) * k
      fog.far += (farT - fog.far) * k
      if (scene.background instanceof THREE.Color) scene.background.lerp(targetColor, k)
    }

    // Ground haze follows the player; layers drift slowly against each other.
    const g = hazeGroup.current
    if (g) {
      hazeTarget.set(preset.hazeColor)
      haze.colorU.value.lerp(hazeTarget, k)
      haze.opacityU.value += (preset.haze * (1 - hazeClear) * weatherIntensity - haze.opacityU.value) * k
      g.visible = hazeEnabled && haze.opacityU.value > 0.01
      if (g.visible) {
        const t = clock.elapsedTime
        g.position.set(s.pos.x, 0, s.pos.z)
        g.children.forEach((layer, i) => {
          layer.position.set(
            Math.sin(t * 0.03 + i * 2.1) * 14,
            preset.hazeHeight + i * 1.0,
            Math.cos(t * 0.024 + i * 1.7) * 14,
          )
        })
      }
    }
  })

  return (
    <>
      <group ref={hazeGroup} visible={false}>
        {Array.from({ length: HAZE_LAYERS }, (_, i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, i * 1.3]} material={haze.material} renderOrder={5}>
            <planeGeometry args={[95, 95]} />
          </mesh>
        ))}
      </group>
      <group ref={rainGroup} visible={false}>
        {/* Tilted like wind-driven rain — and the lean turns face area toward
            the high bird's-eye camera, where a plumb streak is nearly edge-on
            and invisible. */}
        {[0, Math.PI / 2].map((ry) => (
          <instancedMesh
            key={ry}
            args={[getRainGeometry(), rain.material, RAIN_COUNT]}
            rotation={[0.38, ry, 0]}
            renderOrder={6}
            frustumCulled={false}
          />
        ))}
      </group>
    </>
  )
}
