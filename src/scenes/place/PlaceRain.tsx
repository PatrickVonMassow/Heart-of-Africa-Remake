// Rain inside a settlement (design.md §19.13, point 143). The travel scene's
// rain field is calibrated for the bird's-eye camera — a wide column of
// TILTED streaks, because a plumb streak seen from above is nearly edge-on. At
// eye height none of that holds: the player looks horizontally, so the streaks
// must be near-VERTICAL, and the column is tight around the head rather than
// the travel field's 55-unit radius. So this is its own field, not a reused one.
//
// Driven by the place's own wetness (rainAmount), which is 0 in Cairo and every
// hyper-arid coordinate — so a port in the desert never rains, with no special
// case. Not a module singleton: the place scene rebuilds its materials each
// visit anyway (unlike the travel scene, point 96), so a per-mount material is
// consistent here.
//
// The rain touches the world: each drop owns a fixed world x/z (tiled by the
// column, rainTouch.ts) whose arrival surface the CPU samples ONCE per wrap into
// an instanced attribute, so a drop ends on the ground or the water under it,
// never in mid-air. Its impact replays the same fall in the shader — no CPU
// spawn. One path for WebGPU and WebGL 2: attributes and uniforms only.
//
// Depth (rainLayers.ts): the drops are shared among the preset's layers at
// different distances and fall speeds, and each streak's length and slant
// follow the drop's velocity relative to the camera, eased from frame to frame.
//
// OPEN: a drop still falls THROUGH a roof to the floor (only its impact is
// withheld there); ending it on the roof needs a roof-height sampler.

import { usePlaceVisitEffect, usePlaceVisitScope } from './placeVisitScope'
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { balance } from '../../config/balance'
import { useSceneSun } from '../../render/sceneSun'
import { effectiveRainDrops, effectiveRainImpacts, effectiveRainLayers, effectiveRainLitDrops, useUi } from '../../state/ui'
import { rainAmount, sunDimFactor } from '../../systems/season'
import { PlaceGroundContext } from './PlaceGroundContext'
import { buildRainMaterials, createRainUniforms } from './rainMaterials'
import { cameraVelocity, easeVelocity, layeredDropBases, layeredPeriods, rainLayerSpecs, streakVector, type Vec3 } from './rainLayers'
import { shelterCoverAt } from '../../render/shelterWetness'
import { createRainSpotState, dropArrival, impactFlag, rainDropCount, stepRainSpots } from './rainTouch'

/** Seconds over which a rolling refresh re-reads every arrival (dig spoil grows
 *  slowly under the rain); spread over the frames, never one spike. */
const ARRIVAL_REFRESH_S = 2

export function PlaceRain({ wetness }: { wetness: React.MutableRefObject<number> }) {
  const { visit } = usePlaceVisitScope()
  const ground = useContext(PlaceGroundContext)
  const sun = useSceneSun()
  const lit = useUi(effectiveRainLitDrops)
  // The preset's drop count at full rain; fewer are drawn in lighter rain.
  const count = Math.max(1, Math.round(useUi(effectiveRainDrops)))
  const impacts = Math.min(count, Math.max(0, useUi(effectiveRainImpacts)))
  const group = useRef<THREE.Group>(null)
  const dropMesh = useRef<THREE.InstancedMesh>(null)
  const impactMesh = useRef<THREE.InstancedMesh>(null)
  const state = useRef(createRainSpotState(0))
  const entered = useRef(false)
  const layers = useUi(effectiveRainLayers)
  const camPrev = useRef<Vec3 | null>(null)
  const camVel = useRef<Vec3>([0, 0, 0])

  const specs = useMemo(() => rainLayerSpecs(layers), [layers])
  const bases = useMemo(() => layeredDropBases(count, specs), [count, specs])
  const periods = useMemo(() => layeredPeriods(count, specs), [count, specs])
  const uniforms = useMemo(createRainUniforms, [])
  // `spots`: per-drop world spot (x, arrival y, z, water flag), shared by drops and impacts.
  const { spots, dropMaterial, dropGeometry, impactMaterial, impactGeometry } = useMemo(
    () => buildRainMaterials(uniforms, lit, count, specs),
    [lit, uniforms, count, specs],
  )

  useEffect(
    () => () => {
      dropMaterial.dispose()
      dropGeometry.dispose()
      impactMaterial.dispose()
      impactGeometry.dispose()
    },
    [dropMaterial, dropGeometry, impactMaterial, impactGeometry],
  )

  // Dev-only hook for the headless verification (CLAUDE.md §7.2): the live
  // layer set and each layer's streak length at the current camera velocity.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeRain = () => {
      const D = balance.rainDepth
      return {
        layers: specs.length,
        presetLayers: layers,
        fallSpeeds: specs.map((l) => l.fallSpeed),
        radii: specs.map((l) => l.radiusM),
        streakLengths: specs.map((l) => streakVector(l.fallSpeed, camVel.current, D.exposureS, D.streakMinM, D.streakMaxM).length),
        camVel: [...camVel.current],
        opacity: uniforms.opacity.value,
      }
    }
    return () => {
      delete w.__placeRain
    }
  }, [specs, uniforms, layers])

  // A new ground record (place change, dig layout) or a fresh spot buffer
  // re-samples every arrival.
  useLayoutEffect(() => {
    state.current = createRainSpotState(count)
    entered.current = false
    camPrev.current = null
    camVel.current = [0, 0, 0]
  }, [ground, spots, count, periods, visit])
  const sample = useMemo(
    () => (x: number, z: number) => {
      const arrival = dropArrival(ground, x, z)
      return { y: arrival.y, flag: impactFlag(arrival, shelterCoverAt(x, z)) }
    },
    [ground],
  )

  useFrame(({ camera }, dt) => {
    const target = rainAmount(wetness.current, balance.season.weatherStrength)
    // Entering a place in rain shows the rain at once; only a change while
    // here eases in.
    if (!entered.current) uniforms.opacity.value = target
    entered.current = true
    uniforms.opacity.value += (target - uniforms.opacity.value) * Math.min(1, dt * 1.5)
    const on = uniforms.opacity.value > 0.01
    if (group.current) group.current.visible = on
    // The camera's velocity, tracked even while dry so the first wet frame has
    // it; a paused frame or a jump never stretches a drop (rainLayers.ts).
    const pos: Vec3 = [camera.position.x, camera.position.y, camera.position.z]
    const D = balance.rainDepth
    const raw = camPrev.current ? cameraVelocity(camPrev.current, pos, dt, D.maxCameraSpeed) : ([0, 0, 0] as Vec3)
    camPrev.current = pos
    camVel.current = easeVelocity(camVel.current, raw, dt, D.cameraVelocityTauS)
    uniforms.camVel.value.set(camVel.current[0], camVel.current[1], camVel.current[2])
    // Off, the sampled arrivals stay valid (a new ground resets them).
    if (!on) return
    uniforms.eye.value.set(camera.position.x, camera.position.z)
    uniforms.sun.value.set(sun.light[0], sun.light[1], sun.light[2]).normalize()
    uniforms.light.value = sunDimFactor(wetness.current, balance.season.weatherStrength)
    if (camera instanceof THREE.PerspectiveCamera) {
      uniforms.tanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      uniforms.aspect.value = camera.aspect
    }
    // Density follows the rain: the drawn prefix of the (uniformly scattered)
    // drops grows with the rain amount; impacts stay within it.
    const drawn = rainDropCount(count, uniforms.opacity.value, balance.rain.dropDensityMinFraction)
    if (dropMesh.current) dropMesh.current.count = drawn
    if (impactMesh.current) impactMesh.current.count = Math.min(impacts, drawn)
    // Arrivals: sampled when a drop wraps to a new tile, plus a rolling refresh.
    const st = state.current
    if (st.tiles.length < drawn * 2) return // the reset effect has not run yet
    const a = spots.array as Float32Array
    const dirty = stepRainSpots(st, a, bases, drawn, camera.position.x, camera.position.z, periods, dt, ARRIVAL_REFRESH_S, sample)
    if (dirty) spots.needsUpdate = true
  })

  return (
    <group ref={group} name="place-rain">
      <instancedMesh ref={dropMesh} args={[dropGeometry, dropMaterial, count]} frustumCulled={false} />
      {impacts > 0 && (
        <instancedMesh
          key={impacts}
          ref={impactMesh}
          name="place-rain-impacts"
          args={[impactGeometry, impactMaterial, impacts]}
          frustumCulled={false}
        />
      )}
    </group>
  )
}
