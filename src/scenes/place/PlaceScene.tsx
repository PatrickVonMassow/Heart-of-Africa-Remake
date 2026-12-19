// First-person place view (design.md §2): walkable port, village or monument
// site (Giza) with enterable trade buildings and the chief met outside his hut.
// Building *positions and looks* are procedural per run (design.md §18);
// which buildings exist is fixed per place kind. Visuals: TSL sky dome and
// noise materials, sun shadows, detailed buildings, palms and scatter props.

import { usePlaceFrame } from '../../systems/placeFrame'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { Html as DreiHtml } from '@react-three/drei'
import * as THREE from 'three/webgpu'
import {
  atan,
  float,
  positionWorld,
  smoothstep,
  tan,
  texture as textureNode,
  vec2,
  vertexColor,
} from 'three/tsl'
import { FLORA_COLOR_LIFT, SEASON_TINT_U, seasonFoliagePosition, seasonTintNode, setGroundWetness, setSeasonCollapse, setSeasonTint } from '../../render/seasonTint'
import { useGame } from '../../state/store'
import { PlaceReleaseTracker, pruneDeadBindGroups, releaseRenderLists } from './placeRelease'
import { registerDetachedPlace } from '../../render/residentPlaceResources'
import { lowSceneWarming } from '../../render/lowPipelineWarmup'
import { batchBuildingMeshes } from './buildingBatches'
import { usePlaceAtmosphere } from './placeAtmosphere'
import { usePlaceRenderGroup, usePlaceVisitEffect, usePlaceVisitMemo, usePlaceVisitScope } from './placeVisitScope'
import { FigureCacheContext, releaseFigureCaches, usePlaceFigureCache } from './figureCache'
import {
  useUi,
  effectiveShadows,
  effectiveBatchSettlementBuildings,
  effectiveSimpleTerrain,
  effectiveShadowResolution,
  effectiveFireShadows,
  effectiveRainLightDamping,
  effectiveFireShadowResolution,
  effectiveFireShadowSoft,
  effectivePlaceRiverFlotsam,
  effectiveFaunaBodySegments,
  effectivePlaceRiverSegments,
  effectiveWaterDetailOctaves,
  effectiveFigureLimbSegments,
  effectiveSphinxSiteDetail,
} from '../../state/ui'
import { balance, GIZA_ACTIVITY, GIZA_CAST, START_YEAR, VILLAGER_ASSET } from '../../config/balance'
import { advanceGroundWetness, coldnessAt, effectiveGreenness, effectiveWetness, groundWetnessFactor, harmattanAt, karifAt, RAIN_GRAY, rainAmount, skyOvercastParams, strikeSchedulerStep, sunDimFactor, thunderstormAt, type StrikeSchedulerState } from '../../systems/season'
import { marketPlentyAt } from '../../systems/seasonalLife'
import { fireHasCookShelter, fireShelterResponse, shelteredFireRainFactor, yardFireOut } from '../../systems/cookShelter'
import { withFisheryMovers } from './fisheryColliders'
import { withCattleBodies } from './cattleSpots'
import { CookShelter } from './CookShelter'
import { EhenTents } from './EhenTents'
import { tentForm } from './ehen'
import { flameGeometryLift, HEARTH_STONE_RADIUS, HEARTH_STONE_RING, HEARTH_TOP, VILLAGE_FLAME_HEIGHT, villageFlameScale } from './hearth'
import { useColdCloaks, type ColdDress } from './useColdCloaks'
import { elevationAt } from '../../world/geodata'
import { placeById, type RegionId } from '../../world/geo'
import { sampleTerrain } from '../../world/terrain'
import {
  BACKDROP_HEIGHT,
  BACKDROP_INNER_OFFSET,
  BACKDROP_RINGS,
  BACKDROP_SCALE,
  BACKDROP_SEGS,
  GROUND_DISC_OVERHANG,
  PANORAMA_RADIUS,
  PANORAMA_RING_CLEARANCE,
  backdropRingRadius,
  backdropSurfaceY,
  backdropSeamWeight,
  groundDiscSegments,
  panoramaStandY,
} from './backdrop'
import { BACKDROP_RIVER_Y, backdropRiverFill, barycentricValue, mapWaterAt } from './backdropRiver'
import { computeBackdropNormals, createBackdropMaterial } from './backdropMaterial'
import { mulberry32 } from '../../world/noise'
import {
  consumeTouchLook,
  gamepadLook,
  gamepadMove,
  isKeyDown,
  keyPressSource,
  onKeyPress,
  touchMove,
} from '../../systems/input'
import { SkyDome } from '../../render/sky'
import { useSceneSun } from '../../render/sceneSun'
import { PlaceRain } from './PlaceRain'
import { rainLightDamping, rainSunDampNow } from './rainLight'
import { setSkyOvercast, skyOvercast } from '../../render/skyOvercast'
import { PORT_SKY, VILLAGE_SKY } from '../../render/skyPresets'
import { floraSlotScale, floraSlotSpecies, type FloraSpecies } from './floraSpecies'
import {
  createGroundMaterial,
  createNoisyMaterial,
  createSurfaceMaterial,
  groundSurface,
  type GroundSurface,
} from '../../render/materials'
import { TESSELLATION } from '../../render/figures'
import { FIGURE_STATURE } from '../../render/figureBody'
import { Figure } from './placeFigure'
import { ColdCloaksContext, FigureLookContext, LimbDetailContext } from './placeFigureContext'
import { useFigureLook } from './useFigureLook'
import { buildAcacia, buildBush, buildGrassTuft, buildJungleTree, buildPalm, buildPlayRock, buildRock } from '../../render/flora'
import { createScatterRockMaterial } from '../../render/scatterRockMaterial'
import { buildTableMountain, buildGizaSiteMonuments, buildGizaSiteSphinx } from '../../render/landmarks'
import { HorizonNeighbours } from './HorizonNeighbours'
import { useHorizonNeighbours } from './useHorizonNeighbours'
import { neighbourExclusionSpans } from './horizonNeighbours'
import { createSphinxSiteMaterial } from '../../render/sphinxMaterial'
import { GIZA_AMBIENT, GIZA_PYRAMIDS, GIZA_SPHINX, gizaFigure, isGizaPerson, pyramidMassFootprint, type GizaAmbientRole } from './gizaSite'
import { startGizaActivity, stepGizaActivity, type GizaActivity } from './gizaActivity'
import { LadyHat, SunHelmet } from './castHats'
import {
  buildAntelopeParts,
  buildElephantParts,
  buildGiraffeParts,
  buildZebraParts,
  createSilhouetteFaunaMaterial,
  footBodyOffset,
  footHeight,
  gaitBodyLift,
  gaitPhase,
  gaitRig,
  groundPitch,
  isStance,
  legSwingAngle,
  seatFootOnGround,
  type GoatLeg,
} from '../../render/fauna'
import { AbuSimbelMonuments } from './AbuSimbelMonuments'
import { MONUMENT_GROUND, PORT_GROUND, REGION_PLACE_STYLES, type RegionPlaceStyle } from './regionStyles'
import { PlaceLife } from './PlaceLife'
import { DigSites } from './DigSites'
import { PlaceGroundContext, usePlaceGround } from './PlaceGroundContext'
import { placeGroundHeight, type PlaceGround } from './placeGround'
import type { DigSiteProgress } from './adultWork'
import { SpeechLabels } from './SpeechLabels'
import {
  CHIEF_SPEAKER_ID,
  DRUMMER_SPEAKER_ID,
  chiefStandingPosition,
  chiefMovementColliders,
  chiefWalkState,
  clearChiefStanding,
  resetChiefWalk,
  setChiefAnchor,
  setChiefStanding,
  setChiefWalkState,
} from './chiefPresence'
import { nextChiefAction, type ChiefAction, type ChiefTarget } from './chiefMeeting'
import {
  chiefBesideDrummerSpot,
  chiefTick,
  chiefWalkFacing,
  chiefWalkPosition,
  drummerFacing,
} from './chiefWalk'
import { drummerNamesChief } from './drummerVoice'
import { VILLAGE_SPOTS } from './lifeSpots'
import { forgetSpeechLabel, speechClock, speechUseCandidate } from './speechChannel'
import type { SpeechLabel } from '../../communication/speechLabel'
import { currentDrumMessage } from '../../communication/drumMessage'
import { playThunder, setAmbienceFire } from '../../systems/ambience'
import { createPlacePointerLock, mouseLookApplies, releasePointerLock, restorePointerLockAfterDialogs } from './pointerLock'
import { ActorLabels } from '../ActorLabels'
import { markActor } from '../actorLabelSource'
import { resolveMove, standingClear, PLAYER_RADIUS, CHIEF_BODY_RADIUS } from './collision'
import { UNSTUCK_KEY_CODE, UNSTUCK_KEY_LABEL, escapeOutcome, findFreeSpot, newStallState, stuckHintDue, updateStall } from '../../systems/unstuck'
import { bankDrawnReach, buildBoundaryLut, groundDiscShift, isOutsidePlace, placeBoundaryRadius, type PlaceBounds } from './boundary'
import {
  RIVER_HALF_LENGTH,
  RIVER_REACH,
  buildRiverFloorGeometry,
  buildBankShoreGeometry,
  buildFoamPatchGeometry,
  buildGroundPlateGeometry,
  buildFlotsamGeometry,
  buildRiverFlecks,
  buildRiverSurfaceGeometry,
  createFlotsamMaterial,
  createPlaceRiverMaterial,
  createRiverFoamMaterial,
  FLOTSAM_KINDS,
  FLOTSAM_TONES,
  flotsamScale,
  fleckPosition,
  type FlotsamKind,
} from '../../render/placeRiver'
import { advanceRiverDrift, riverDrift, riverDriftSpeed } from '../../render/waterAppearance'
import { PLAY_ROCK_SEEDS, playRockYaw } from './playRockSurface'
import { bankPlayRocksView, type PlaceRiverBank } from './riverBank'
import { scatterGrassTufts } from './groundScatter'
import { clearEdgeBand, setEdgeBandBoundary, setEdgeBandLook } from '../../render/edgeBand'
import { clearShelterMask, setShelterLook, setShelterMask, SHELTER_MASK_SIZE } from '../../render/shelterWetness'
import { bakeShelterMask, placeShelters } from './shelterMask'
import { FireSmoke, WalkerDust } from './SmokeDust'
import { isLifeFrozen } from './lifeFreeze'
import { Camel } from './Camel'
import { devAssert } from '../../systems/devAssert'
import {
  GUESS_KEY_CODE,
  NO_KEY_PICKS,
  USE_KEY_CODE,
  advanceKeyPicks,
  pressKey,
  type KeyPicks,
  type UseCandidate,
} from './useKeyTarget'
import { buildPathMaskTexture, PATH_MASK_EXTENT } from './pathMaskTexture'
import { layoutForVisit, chiefStandingSpot, interactiveCircleRadius, doorCandidates, fencePanels, isOnLane, PLACE_RADIUS, SPAWN_INSET, VILLAGE_FIRE, type Interactive, type PathDef, type DwellingDef, type FenceDef, type PlaceLayout } from './layout'
import {
  EYE_HEIGHT,
  HUT_CONE,
  HUT_CONE_EAVE,
  HUT_DOME_RADIUS,
  HUT_FINIAL_RADIUS,
  HUT_FINIAL_Y,
  HUT_FLAT_ROOF,
  HUT_STILT_BASE,
  PLACE_CAMERA_NEAR,
  SHED_ROOF,
  SHELTER,
  hutWallHeight,
} from './roofClearance'
import { cylinderArgs, hutWallParts } from './hutDoor'
import { getPanoramaCapture } from '../travel/panoramaCapture'
import {
  silhouetteScale,
  apparentAngleDeg,
  hazeColor,
  luminance,
  panoramaDriftYaw,
  panoramaGaitStep,
  excludedAzimuthSpan,
  isAzimuthExcluded,
  resumeRingWalks,
  ringSpreadWithin,
  sharedSilhouetteFactor,
  stepRingWalk,
  type AzimuthSpan,
  type RingWalk,
} from './panoramaWildlife'
import { placePlayerPosition } from './playerPosition'
import { PlaceDumpGroup } from './PlaceDumpGroup'
import { shownInScene, usePlaceDumpProvider } from './placeDumpRead'
import { bandHeightAt, panoramaBandShown } from '../travel/panoramaMath'
import { placeWalkVelocity } from '../../systems/movement'
import { emitFootstep } from '../../systems/ambience'
import { easeSpeed, easeToward, advanceStepPhase, headBob, strafeRollTarget, idleSway } from '../../systems/walkFeel'
import { PAD_LOOK_RATE, applyPitch, mousePitchDelta, padPitchDelta, placeCameraPose } from '../../systems/lookPitch'
import { getStrings, useStrings } from '../../i18n'

// The sun direction comes from the one scene sun (render/sceneSun.ts): the
// SETTLEMENT's own latitude and the current date (design.md §2.7).

// Dry-season baseline of the settlement lighting; the season dims from here
// (design.md §19.13, point 120g).
const PLACE_SUN_INTENSITY = 2.4
const PLACE_HEMI_INTENSITY = 0.8
// Dry-weather fog planes (m); the rain closes them in (rainLight.ts).
const PLACE_FOG_NEAR = 42
const PLACE_FOG_FAR = 320
// Campfire cube-shadow map (design.md §19.10): the graphics level picks the
// resolution (FirePit); this is only the fallback size when the level supplies
// none. Measured 128/256/512 cost the same (the price is the six cube-face
// render passes, not map fill; docs/perf-276-findings.md).
const FIRE_SHADOW_MAP_SIZE = 256
// Point-light cube faces need a larger bias than the sun's 2D map: the low
// resolution plus near-source geometry (stones centimetres from the flame)
// otherwise stripe the ground with acne.
const FIRE_SHADOW_BIAS = -0.005
// Frame scratch for the seasonal fog tint (no per-frame allocation).
const placeFogColor = new THREE.Color()
const placeRainColor = new THREE.Color(RAIN_GRAY)
const placeHazeColor = new THREE.Color()

/** DOM labels leave with the active view. */
function PlaceHtml(props: React.ComponentProps<typeof DreiHtml>) {
  const { active } = usePlaceVisitScope()
  return active ? <DreiHtml {...props} /> : null
}

/** Display label of an interactive in the current language. */
function interactiveLabel(strings: ReturnType<typeof getStrings>, type: Interactive['type']): string {
  return strings.buildings[type]
}

// --- Shared procedural materials (created once per mount) --------------------

function usePathTexture(paths: PathDef[] | null): THREE.DataTexture | null {
  const texture = useMemo(() => paths ? buildPathMaskTexture(paths) : null, [paths])
  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

function usePlaceMaterials(
  isPort: boolean,
  isMonument: boolean,
  style: RegionPlaceStyle,
  pathTex: THREE.Texture | null,
) {
  // Debug diagnosis (point 111): swap the ground for a plain material to see
  // whether a WebGPU-only black patch comes from the TSL ground node material.
  const flatGround = useUi((s) => s.groundDebugFlat)
  const simple = useUi(effectiveSimpleTerrain)
  const mats = useMemo(() => {
    // Wall/roof materials carry real micro-relief and weathering (design.md
    // §2.6) from the baked tileable maps: fine plaster grain, coarser mud
    // daub, deep anisotropic thatch, wood grain — each with a darkened base
    // course and run-off streaks. Only cloth stays procedural (no baked map).
    const plaster = createSurfaceMaterial('plaster', { base: '#e6d9b4', alt: '#c6b488', weathered: true })
    const plasterDark = createSurfaceMaterial('plaster', { base: '#d3c294', alt: '#ab9668', weathered: true })
    const mud = createSurfaceMaterial('mud', { base: style.hutWall.base, alt: style.hutWall.alt, bump: 1.3, weathered: true })
    // Two-sided: the player standing under an eave looks at the roof's INSIDE,
    // and an open thatch dome or a cone flank has no inner shell (work-order
    // 349) — front-side-only, the roof would vanish from underneath.
    const thatch = createSurfaceMaterial('thatch', { base: style.hutThatch.base, alt: style.hutThatch.alt, bump: 1.5, twoSided: true })
    const wood = createSurfaceMaterial('wood', { base: '#7a5a32', alt: '#573e1f', roughness: 0.85 })
    const cloth = createNoisyMaterial({ base: '#d9cdb0', alt: '#b8ab8a', scale: 1.4, roughness: 0.9, bump: 0.7 })
    const pathOpts = pathTex
      ? { mask: pathTex, color: isPort ? '#bfa070' : style.pathColor, extent: PATH_MASK_EXTENT }
      : undefined
    // The walkable Giza plateau: warm, granular DESERT SAND (matched to the
    // travel desert biome), not the port's pebbled sandy earth (point 273) —
    // the `sand` mode mutes the earth mottling.
    const palette = isMonument ? MONUMENT_GROUND : isPort ? PORT_GROUND : style.ground
    const sand = isMonument
    const ground = flatGround
      ? new THREE.MeshStandardMaterial({ color: palette[0], roughness: 1, metalness: 0 })
      : createGroundMaterial(...palette, pathOpts, { sand, simple })
    // The disc's open-land terms, which the backdrop takes on at the seam
    // (point 428) — the same memoized nodes the ground material is built on.
    const groundOpen = groundSurface(...palette, sand, simple)
    return { plaster, plasterDark, mud, thatch, wood, cloth, ground, groundOpen }
  }, [isPort, isMonument, style, pathTex, flatGround, simple])
  // Seven node materials per settlement (its own wall, thatch and ground
  // colours): a rebuild or leaving the place disposes them, which releases
  // their render objects and pipelines (point 1447).
  useEffect(
    () => () => {
      for (const m of [mats.plaster, mats.plasterDark, mats.mud, mats.thatch, mats.wood, mats.cloth, mats.ground]) m.dispose()
    },
    [mats],
  )
  return mats
}

type PlaceMaterials = ReturnType<typeof usePlaceMaterials>

// --- Scenery pieces -----------------------------------------------------------

function PortBuilding({ item, mats, variant }: { item: Interactive; mats: PlaceMaterials; variant: number }) {
  const t = useStrings()
  // The yaw ships in the layout data: the trade house fronts its lane.
  const rot = item.rot ?? 0
  return (
    <group position={[item.pos[0], 0, item.pos[1]]} rotation={[0, rot, 0]}>
      {/* Walls */}
      <mesh position={[0, 1.6, 0]} castShadow receiveShadow material={variant % 2 ? mats.plaster : mats.plasterDark}>
        <boxGeometry args={[5, 3.2, 4]} />
      </mesh>
      {/* Corner pilasters */}
      {[
        [-2.45, -1.95],
        [2.45, -1.95],
        [-2.45, 1.95],
        [2.45, 1.95],
      ].map(([px, pz], i) => (
        <mesh key={i} position={[px, 1.6, pz]} castShadow material={mats.plasterDark}>
          <boxGeometry args={[0.35, 3.2, 0.35]} />
        </mesh>
      ))}
      {/* Roof slab and parapet */}
      <mesh position={[0, 3.3, 0]} castShadow material={mats.wood}>
        <boxGeometry args={[5.4, 0.2, 4.4]} />
      </mesh>
      {[
        [0, -2.1, 5.4, 0.25],
        [0, 2.1, 5.4, 0.25],
        [-2.6, 0, 0.25, 3.9],
        [2.6, 0, 0.25, 3.9],
      ].map(([px, pz, w, d], i) => (
        <mesh key={`p${i}`} position={[px, 3.55, pz]} castShadow material={variant % 2 ? mats.plaster : mats.plasterDark}>
          <boxGeometry args={[w, 0.3, d]} />
        </mesh>
      ))}
      {/* Door with frame and step */}
      <mesh position={[0, 1.05, 2.02]} material={mats.wood} castShadow>
        <boxGeometry args={[1.3, 2.1, 0.12]} />
      </mesh>
      <mesh position={[0, 1.0, 2.08]}>
        <boxGeometry args={[1.0, 1.9, 0.06]} />
        <meshStandardMaterial color="#3d2c16" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.08, 2.35]} receiveShadow material={mats.plasterDark}>
        <boxGeometry args={[1.6, 0.16, 0.7]} />
      </mesh>
      {/* Windows */}
      {[-1.6, 1.6].map((wx) => (
        <group key={wx} position={[wx, 1.9, 2.01]}>
          <mesh material={mats.wood}>
            <boxGeometry args={[0.75, 0.95, 0.08]} />
          </mesh>
          <mesh position={[0, 0, 0.03]}>
            <boxGeometry args={[0.55, 0.75, 0.06]} />
            <meshStandardMaterial color="#2c2317" roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* Awning over the door on two poles */}
      <mesh position={[0, 2.55, 2.75]} rotation={[0.28, 0, 0]} castShadow>
        <boxGeometry args={[2.1, 0.06, 1.5]} />
        <meshStandardMaterial color={variant % 2 ? '#b6552e' : '#8c6b3a'} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {[-0.9, 0.9].map((px) => (
        <mesh key={px} position={[px, 1.15, 3.4]} castShadow material={mats.wood}>
          <cylinderGeometry args={[0.05, 0.06, 2.3, 6]} />
        </mesh>
      ))}
      {/* Cargo beside the building */}
      <mesh position={[2.9, 0.35, 1.4]} rotation={[0, 0.4, 0]} castShadow material={mats.wood}>
        <boxGeometry args={[0.7, 0.7, 0.7]} />
      </mesh>
      <mesh position={[3.3, 0.3, 0.5]} castShadow>
        <cylinderGeometry args={[0.32, 0.36, 0.75, 10]} />
        <meshStandardMaterial color="#6e4f2a" roughness={0.85} />
      </mesh>
      <PlaceHtml wrapperClass="projected-label" center position={[0, 4.4, 0]} distanceFactor={18}>
        <div className="map-label">{interactiveLabel(t, item.type)}</div>
      </PlaceHtml>
    </group>
  )
}

function VillageHut({
  x,
  z,
  r,
  h,
  label,
  mats,
  style,
  rot,
  chief = false,
}: {
  x: number
  z: number
  r: number
  h: number
  label?: string
  mats: PlaceMaterials
  style: RegionPlaceStyle
  /** Yaw of the door; defaults to facing the place center. */
  rot?: number
  chief?: boolean
}) {
  const facing = rot ?? Math.atan2(x, z) + Math.PI
  // Raised floor in the humid Congo basin (design.md §2 region-typical builds).
  // The roof shapes below take their dimensions from `roofClearance`, which the
  // collider set reads too — reshaping a roof there moves the head-clearance
  // stand-off with it (work-order 349). The parapet ring and label heights are
  // dressing literals outside that contract.
  const base = style.stilts ? HUT_STILT_BASE : 0
  const wallH = hutWallHeight(style.roof, h)
  const coneKind = style.roof === 'tallCone' || style.roof === 'cone' ? style.roof : null
  // Wall with the doorway cut out of it (hutDoor.ts).
  const parts = hutWallParts(r, wallH, base)
  return (
    <group position={[x, 0, z]} rotation={[0, facing, 0]}>
      {style.stilts && (
        <>
          {Array.from({ length: 7 }, (_, i) => {
            const a = (i / 7) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * r * 0.85, base / 2, Math.sin(a) * r * 0.85]} castShadow material={mats.wood}>
                <cylinderGeometry args={[0.09, 0.11, base, 5]} />
              </mesh>
            )
          })}
          <mesh position={[0, base, 0]} castShadow receiveShadow material={mats.wood}>
            <cylinderGeometry args={[r * 1.15, r * 1.15, 0.12, 12]} />
          </mesh>
          {/* Short log ramp up to the door */}
          <mesh position={[0, base / 2, r * 1.15]} rotation={[0.55, 0, 0]} castShadow material={mats.wood}>
            <boxGeometry args={[r * 0.5, 0.08, base * 2.1]} />
          </mesh>
        </>
      )}
      {/* Wall around the doorway, the lintel above it, and the dark inner lining */}
      <mesh position={[0, parts.wall.y, 0]} castShadow receiveShadow material={mats.mud}>
        <cylinderGeometry args={cylinderArgs(parts.wall)} />
      </mesh>
      <mesh position={[0, parts.lintel.y, 0]} castShadow receiveShadow material={mats.mud}>
        <cylinderGeometry args={cylinderArgs(parts.lintel)} />
      </mesh>
      <mesh position={[0, parts.lining.y, 0]}>
        <cylinderGeometry args={cylinderArgs(parts.lining)} />
        <meshStandardMaterial color="#1f150b" roughness={1} side={THREE.BackSide} />
      </mesh>
      {/* Roof per region style */}
      {style.roof === 'flat' ? (
        <>
          <mesh name="hut-roof" position={[0, base + wallH + HUT_FLAT_ROOF.thickness / 2, 0]} castShadow material={mats.thatch}>
            <cylinderGeometry args={[r * HUT_FLAT_ROOF.radius, r * HUT_FLAT_ROOF.radius, HUT_FLAT_ROOF.thickness, 12]} />
          </mesh>
          {/* Parapet ring */}
          <mesh position={[0, base + wallH + 0.28, 0]} castShadow material={mats.mud}>
            <cylinderGeometry args={[r * 1.05, r * 1.05, 0.22, 12, 1, true]} />
          </mesh>
        </>
      ) : style.roof === 'dome' ? (
        // The hemisphere is OPEN at the bottom, so it is only a surface from
        // below because the thatch material draws both sides (work-order 349).
        <mesh name="hut-roof" position={[0, base + wallH, 0]} castShadow material={mats.thatch}>
          <sphereGeometry args={[r * HUT_DOME_RADIUS, ...TESSELLATION.hutDome, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ) : coneKind ? (
        <>
          <mesh name="hut-roof" position={[0, base + wallH + r * HUT_CONE[coneKind].centre, 0]} castShadow material={mats.thatch}>
            <coneGeometry args={[r * HUT_CONE_EAVE, r * HUT_CONE[coneKind].height, TESSELLATION.hutRoof]} />
          </mesh>
          <mesh position={[0, base + wallH + r * HUT_FINIAL_Y[coneKind], 0]} castShadow material={mats.thatch}>
            <sphereGeometry args={[r * HUT_FINIAL_RADIUS, 6, 5]} />
          </mesh>
        </>
      ) : null}
      {/* Door panel, set back behind the opening */}
      <mesh position={[parts.door.x, parts.door.y, parts.door.z]}>
        <boxGeometry args={[parts.door.width, parts.door.height, parts.door.depth]} />
        <meshStandardMaterial color="#332412" roughness={0.95} />
      </mesh>
      {/* Painted band */}
      <mesh position={[0, base + wallH * 0.8, 0]}>
        <cylinderGeometry args={[r * 1.005, r * 1.005, wallH * 0.09, 12, 1, true, parts.lining.thetaStart]} />
        <meshStandardMaterial color={chief ? '#8c2f22' : style.bandColor} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {chief && (
        <>
          {/* Entrance poles with horns */}
          {[-0.7, 0.7].map((px) => (
            <group key={px} position={[px * r, 0, r * 1.25]}>
              <mesh position={[0, 1.1, 0]} castShadow material={mats.wood}>
                <cylinderGeometry args={[0.07, 0.09, 2.2, 6]} />
              </mesh>
              <mesh position={[0, 2.25, 0]} rotation={[0, 0, px < 0 ? 0.5 : -0.5]} castShadow>
                <coneGeometry args={[0.07, 0.5, 5]} />
                <meshStandardMaterial color="#e8ddc8" roughness={0.6} />
              </mesh>
            </group>
          ))}
          {/* Shield by the door */}
          <mesh position={[r * 0.75, 1.0, r * 0.92]} rotation={[0.1, 0, 0]} castShadow>
            <cylinderGeometry args={[0.45, 0.45, 0.08, 12]} />
            <meshStandardMaterial color="#a33b28" roughness={0.85} />
          </mesh>
        </>
      )}
      {label && (
        // Sit the label just above the actual roof peak (dome/flat roofs are
        // much lower than the tall cone the old flat offset was sized for).
        <PlaceHtml
          wrapperClass="projected-label"
          center
          position={[
            0,
            base +
              (style.roof === 'dome'
                ? wallH + r * 1.18
                : style.roof === 'flat'
                  ? wallH + 0.5
                  : wallH + r * (style.roof === 'tallCone' ? 1.9 : 1.2)) +
              0.7,
            0,
          ]}
          distanceFactor={18}
        >
          <div className="map-label">{label}</div>
        </PlaceHtml>
      )}
    </group>
  )
}

/**
 * The use key at the chief's hut, at the chief himself and at his drummer
 * (design.md §12, §13.4). In Bambara the hut sends him OUT and across to the drummer;
 * out there either man sends the message, repeats it while he stands, and calls
 * him back while he walks home; and while he is indoors the drummer names him.
 *
 * It hands NOTHING over — the find from the boulder is an inventory item and is
 * given by using it before him (design.md §6), so the message and the give no
 * longer share one key. `nextChiefAction` decides; this only executes.
 */
function actOnChief(target: ChiefTarget, layout: PlaceLayout | null): void {
  const game = useGame.getState()
  const strings = getStrings()
  switch (nextChiefAction(target, game, chiefWalkState().phase)) {
    case 'step-out':
      game.callChiefOut()
      break
    case 'send-message':
    case 'call-back': {
      // ONE transition for both: beside the drummer it beats the message and
      // begins his minute again, on the way home it turns him round and the
      // drums follow by themselves when he arrives.
      const besideDrummer = chiefWalkState().phase === 'at-drummer'
      game.requestDrumMessage()
      if (!besideDrummer) game.setToast(strings.toasts.chiefCalledBack)
      break
    }
    case 'name-chief': {
      const hut = layout?.interactives.find((it) => it.type === 'chief')
      if (hut) drummerNamesChief(hut.pos)
      break
    }
    case 'no-message':
      // The ordinary meeting also gives the settlement orientation (§17.3).
      game.callChiefOut()
      break
    default:
      break
  }
}

/**
 * The chief, out of his hut and on his feet (design.md §12/§13.4): the use key
 * at his door sends him out and ACROSS to his drummer, where he takes his stand
 * abreast of the man and facing the same way, so the traveller can stand before
 * the pair and see both from the front. He stays his calibratable minute and
 * walks home again; called on that way home he turns round, and the drums beat
 * themselves the moment he is back.
 *
 * The walk itself is pure (chiefWalk.ts) and lives in a module ref, so this
 * moves a figure and writes nothing per frame into the store — only the coarse
 * "he is out" flag flips, once at each end of the trip.
 *
 * He registers himself as the speaker anchor, so what he says stands over HIS
 * head like any other villager's word (design.md §13.4).
 */
function Chief({
  item,
  style,
  dress,
}: {
  item: Interactive
  style: RegionPlaceStyle
  dress: ColdDress | null
}) {
  const groundHeight = usePlaceGround()
  const t = useStrings()
  const group = useRef<THREE.Group>(null)
  // The two ends of his path: the spot beside his own door he has always come
  // out onto, and the stand abreast of the drummer.
  const balanceVersion = useGame((s) => s.balanceVersion)
  const door = useMemo(() => {
    void balanceVersion
    return chiefStandingSpot(item, interactiveCircleRadius('chief', style))
  }, [item, style, balanceVersion])
  // The stand and the timing are read from the CALIBRATABLE values, so a live
  // change in the debug menu has to reach them: without the version the memo
  // holds the stand he was mounted with until he next comes out.
  const beside = useMemo(() => {
    void balanceVersion // read so the rebuild is the dependency it looks like
    return chiefBesideDrummerSpot(balance.communication.chiefBesideDrummer)
  }, [balanceVersion])
  const timing = useMemo(() => {
    void balanceVersion // read so the rebuild is the dependency it looks like
    return {
      speed: balance.communication.chiefWalkSpeed,
      staySeconds: balance.communication.chiefStaySeconds,
      pathLength: Math.hypot(beside[0] - door[0], beside[1] - door[1]),
    }
  }, [door, beside, balanceVersion])
  // Standing, he faces exactly where the drummer faces; back at his own door he
  // faces the open ground rather than his wall.
  const standingFacing = drummerFacing()
  const [x, z] = door
  // The rank cloth: the first of the palette is the notable's (`wearsByRank`),
  // which also gives him the season's wrap where only rank wears one.
  const robe = style.cloth[0]
  const look = useFigureLook(useGame((s) => s.placeId), style.cloth)
  const limbSegments = useUi(effectiveFigureLimbSegments)
  useEffect(() => {
    setChiefAnchor(group.current)
    setChiefStanding(x, z)
    return () => {
      setChiefAnchor(null)
      clearChiefStanding()
      // …and the dev hook below goes with him. A snapshot left standing at
      // 'at-drummer' after the figure is gone would satisfy a suite's wait for
      // his arrival with a man who is no longer in the scene.
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__chief = null
    }
  }, [x, z])
  // His walk, one frame at a time. The clock is the WALL clock — the minute he
  // stands there is a minute the player waits, not an in-game day.
  // His arrival ends whatever his drummer was still saying: the drummer's own
  // word is about the chief, and a note about a man who is now standing beside
  // the speaker is stale — it would also go on holding the use key, which from
  // here belongs to the message (point 588 holds a targeted note against its
  // own expiry).
  const wasWalking = useRef(false)
  usePlaceFrame('place-settlement', () => {
    const step = chiefTick(chiefWalkState(), speechClock(), timing)
    setChiefWalkState(step.walk)
    if (step.walk.phase === 'at-drummer' && wasWalking.current) forgetSpeechLabel(DRUMMER_SPEAKER_ID)
    wasWalking.current = step.walk.phase === 'walking-out'
    if (step.beatDrums) useGame.getState().sendDrumMessage()
    const [px, pz] = chiefWalkPosition(step.walk, door, beside)
    if (step.walk.phase === 'in-hut') clearChiefStanding()
    else setChiefStanding(px, pz)
    const g = group.current
    if (g) {
      g.position.set(px, groundHeight(px, pz), pz)
      g.rotation.y = chiefWalkFacing(step.walk, door, beside, standingFacing)
    }
    // Dev-only hook for the headless verification (CLAUDE.md §7.2): where he is
    // in his round trip, so a suite can WAIT for him to have arrived instead of
    // photographing a man mid-stride.
    if (import.meta.env.DEV) {
      const win = window as unknown as Record<string, unknown>
      // The stand is HANDED OVER, not transcribed into a suite: where the two
      // men are and which way they look is what a shutter needs to frame them
      // from the front, and one description of it cannot drift from the other.
      win.__chief = {
        phase: step.walk.phase,
        stayStartedAt: step.walk.phase === 'at-drummer' ? step.walk.at : null,
        progress: step.walk.progress,
        r: CHIEF_BODY_RADIUS,
        x: px,
        z: pz,
        facing: standingFacing,
        drummer: [VILLAGE_SPOTS.drummer[0], VILLAGE_SPOTS.drummer[1]],
      }
    }
    // Home again: the walk's only write of `chiefOutside`, and it is what takes
    // this figure off the scene until the hut is used afresh (the drums he
    // beats on the way write their own message state).
    if (step.walk.phase === 'in-hut') {
      const game = useGame.getState()
      if (game.placeId && game.chiefOutside[game.placeId]) useGame.setState({ chiefOutside: {} })
    }
  }, -1) // Publish his body before the player resolves movement in either perspective.
  return (
    // NOT marked for the §17.8 Ctrl layer: he carries his own standing label
    // below, and the layer would print the same word twice over one man.
    // Named, so a check can read where the picture really puts him — and so the
    // §13.4 speech dev hook finds his anchor by the speaker id he speaks under.
    <group ref={group} name={CHIEF_SPEAKER_ID} position={[x, groundHeight(x, z), z]} rotation={[0, standingFacing, 0]}>
      {/* The same body every villager is drawn with, at their game scale
          (skinned on medium/high, primitive on low): an elder, set apart by
          his dress of office, not by size. */}
      <LimbDetailContext.Provider value={limbSegments}>
        <ColdCloaksContext.Provider value={dress}>
          <FigureLookContext.Provider value={look}>
            <Figure benchmarkId="chief" cloth={robe} sex="male" age="elder" office="chief" permanentLabel />
          </FigureLookContext.Provider>
        </ColdCloaksContext.Provider>
      </LimbDetailContext.Provider>
      <PlaceHtml wrapperClass="projected-label" center position={[0, FIGURE_STATURE + 0.5, 0]} distanceFactor={14}>
        <div className="map-label">{t.labels.chief}</div>
      </PlaceHtml>
    </group>
  )
}

// --- Non-enterable dwellings and outbuildings (design.md §2 lively settlements) ----

/** Rectangular adobe/plaster house with flat roof; door on local +Z. */
function BoxHouse({ d, mats, variant }: { d: DwellingDef; mats: PlaceMaterials; variant: number }) {
  const w = d.r * 2
  const depth = d.r * 1.75
  const wall = variant % 3 === 0 ? mats.plasterDark : variant % 3 === 1 ? mats.plaster : mats.mud
  return (
    <group position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      <mesh position={[0, d.h / 2, 0]} castShadow receiveShadow material={wall}>
        <boxGeometry args={[w, d.h, depth]} />
      </mesh>
      {/* Flat roof with parapet */}
      <mesh position={[0, d.h + 0.07, 0]} castShadow material={mats.wood}>
        <boxGeometry args={[w + 0.24, 0.14, depth + 0.24]} />
      </mesh>
      {[
        [0, depth / 2, w + 0.24, 0.16],
        [0, -depth / 2, w + 0.24, 0.16],
        [-w / 2, 0, 0.16, depth],
        [w / 2, 0, 0.16, depth],
      ].map(([px, pz, sw, sd], i) => (
        <mesh key={i} position={[px, d.h + 0.26, pz]} castShadow material={wall}>
          <boxGeometry args={[sw, 0.26, sd]} />
        </mesh>
      ))}
      {/* Closed door (not enterable) */}
      <mesh position={[0, 0.8, depth / 2 + 0.02]}>
        <boxGeometry args={[0.85, 1.6, 0.07]} />
        <meshStandardMaterial color="#4a3520" roughness={0.95} />
      </mesh>
      {/* Small windows: ground floor beside the door, upper floor if any */}
      <mesh position={[w * 0.28, 1.35, depth / 2 + 0.02]}>
        <boxGeometry args={[0.4, 0.45, 0.06]} />
        <meshStandardMaterial color="#2c2317" roughness={0.8} />
      </mesh>
      {d.floors > 1 &&
        [-w * 0.24, w * 0.24].map((wx) => (
          <mesh key={wx} position={[wx, d.h - 0.85, depth / 2 + 0.02]}>
            <boxGeometry args={[0.42, 0.5, 0.06]} />
            <meshStandardMaterial color="#2c2317" roughness={0.8} />
          </mesh>
        ))}
      {/* Roof beams poking out of the facade (adobe look) */}
      {[-w * 0.32, 0, w * 0.32].map((wx) => (
        <mesh key={`b${wx}`} position={[wx, d.h - 0.18, depth / 2 + 0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.wood}>
          <cylinderGeometry args={[0.05, 0.05, 0.3, 5]} />
        </mesh>
      ))}
    </group>
  )
}

/** Raised granary: mud body on stilt legs with a thatch cap. */
function Granary({ d, mats }: { d: DwellingDef; mats: PlaceMaterials }) {
  return (
    <group position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      {[
        [-0.5, -0.5],
        [0.5, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.32, lz]} castShadow material={mats.wood}>
          <cylinderGeometry args={[0.07, 0.09, 0.64, 5]} />
        </mesh>
      ))}
      <mesh position={[0, 0.64 + d.h / 2, 0]} castShadow material={mats.mud}>
        <cylinderGeometry args={[d.r, d.r * 1.1, d.h, 10]} />
      </mesh>
      <mesh position={[0, 0.64 + d.h + d.r * 0.42, 0]} castShadow material={mats.thatch}>
        <coneGeometry args={[d.r * 1.35, d.r * 1.05, TESSELLATION.granary]} />
      </mesh>
      {/* Small filling hatch */}
      <mesh position={[0, 0.64 + d.h * 0.75, d.r * 0.95]}>
        <boxGeometry args={[0.35, 0.35, 0.08]} />
        <meshStandardMaterial color="#3d2c16" roughness={0.95} />
      </mesh>
    </group>
  )
}

/** Canvas canopy used by the port market traders. */
function MarketAwning({ d, mats }: { d: DwellingDef; mats: PlaceMaterials }) {
  return (
    <group name="market-awning" position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      <mesh position={[0, d.h / 2, 0]} castShadow material={mats.cloth}>
        <coneGeometry args={[d.r * 1.25, d.h, TESSELLATION.granary]} />
      </mesh>
      <mesh position={[0, d.h + 0.12, 0]} castShadow material={mats.wood}>
        <cylinderGeometry args={[0.03, 0.03, 0.45, 5]} />
      </mesh>
      {/* Dark entrance flap */}
      <mesh position={[0, 0.55, d.r * 0.82]} rotation={[0.22, 0, 0]}>
        <boxGeometry args={[0.55, 1.05, 0.06]} />
        <meshStandardMaterial color="#3a3226" roughness={0.95} />
      </mesh>
    </group>
  )
}

/**
 * San grass shelter (point 1521): a low half-dome of bent sticks under grass,
 * open on its front (+Z) — no wall, no doorway. Its underside is the
 * `shelterRoof` profile the collider set reads (roofClearance.ts).
 */
function GrassShelter({
  x,
  z,
  r,
  h,
  rot,
  label,
  mats,
}: {
  x: number
  z: number
  r: number
  h: number
  rot: number
  label?: string
  mats: PlaceMaterials
}) {
  // Three.js sphere azimuth: z = r·sin(phi), so the gap centred on +Z sits at phi = π/2.
  const phiStart = Math.PI / 2 + SHELTER.open / 2
  const phiLength = Math.PI * 2 - SHELTER.open
  // Bent ribs framing the opening and crossing the dome.
  const ribs = [phiStart, phiStart + phiLength, phiStart + phiLength / 2]
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh name="hut-roof" scale={[1, h / r, 1]} castShadow receiveShadow material={mats.thatch}>
        <sphereGeometry args={[r, 14, 7, phiStart, phiLength, 0, Math.PI / 2]} />
      </mesh>
      {ribs.map((phi, i) => (
        <mesh
          key={i}
          scale={[1, h / r, 1]}
          rotation={[0, Math.PI + phi, 0]}
          castShadow
          material={mats.wood}
        >
          <torusGeometry args={[r * 1.01, 0.035, 4, 12, Math.PI / 2]} />
        </mesh>
      ))}
      {/* Grass bedding on the open floor. */}
      <mesh position={[0, 0.03, r * 0.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mats.thatch}>
        <circleGeometry args={[r * 0.75, 10]} />
      </mesh>
      {label && (
        <PlaceHtml wrapperClass="projected-label" center position={[0, h + 0.7, 0]} distanceFactor={18}>
          <div className="map-label">{label}</div>
        </PlaceHtml>
      )}
    </group>
  )
}

/** Long harbor warehouse with a wide gate. */
function Warehouse({ d, mats }: { d: DwellingDef; mats: PlaceMaterials }) {
  const w = d.r * 2
  return (
    <group position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      <mesh position={[0, d.h / 2, 0]} castShadow receiveShadow material={mats.plasterDark}>
        <boxGeometry args={[w, d.h, 4.6]} />
      </mesh>
      <mesh position={[0, d.h + 0.08, 0]} castShadow material={mats.wood}>
        <boxGeometry args={[w + 0.3, 0.16, 4.9]} />
      </mesh>
      {/* Wide gate */}
      <mesh position={[0, 1.1, 2.32]}>
        <boxGeometry args={[2.4, 2.2, 0.08]} />
        <meshStandardMaterial color="#4a3520" roughness={0.95} />
      </mesh>
      {[-w * 0.32, w * 0.32].map((wx) => (
        <mesh key={wx} position={[wx, d.h - 0.7, 2.32]}>
          <boxGeometry args={[0.5, 0.45, 0.06]} />
          <meshStandardMaterial color="#2c2317" roughness={0.8} />
        </mesh>
      ))}
      {/* Barrels along the wall */}
      {[-w * 0.28, -w * 0.12, w * 0.2].map((wx, i) => (
        <mesh key={`f${i}`} position={[wx, 0.36, 2.75]} castShadow>
          <cylinderGeometry args={[0.3, 0.34, 0.72, 9]} />
          <meshStandardMaterial color="#6e4f2a" roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}

/** Market stall: poles, cloth roof, counter with goods. */
function Stall({ d, mats, plenty }: { d: DwellingDef; mats: PlaceMaterials; plenty: number }) {
  return (
    <group position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      {[
        [-1.1, -0.8],
        [1.1, -0.8],
        [-1.1, 0.8],
        [1.1, 0.8],
      ].map(([px, pz], i) => (
        <mesh key={i} position={[px, 1.0, pz]} castShadow material={mats.wood}>
          <cylinderGeometry args={[0.05, 0.06, 2.0, 5]} />
        </mesh>
      ))}
      <mesh position={[0, 2.05, 0]} rotation={[0.14, 0, 0]} castShadow material={mats.cloth}>
        <boxGeometry args={[2.6, 0.06, 2.0]} />
      </mesh>
      {/* Counter with goods */}
      <mesh position={[0, 0.55, 0.55]} castShadow material={mats.wood}>
        <boxGeometry args={[2.2, 0.5, 0.7]} />
      </mesh>
      <mesh position={[-0.6, 0.95, 0.55]} castShadow>
        <boxGeometry args={[0.5, 0.3, 0.4]} />
        <meshStandardMaterial color="#8a6a3a" roughness={0.9} />
      </mesh>
      {/* The grain mound shrinks with the granary (point 142): the Sahel's
          hungry season IS the rainy season — thin stalls in the rains, full
          again after the October harvest. Object-level scale, colour/geometry
          untouched. */}
      <mesh position={[0.5, 0.95, 0.55]} scale={[plenty, plenty, plenty]} castShadow>
        <sphereGeometry args={[0.28, ...TESSELLATION.goods, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#a3702e" roughness={0.95} />
      </mesh>
    </group>
  )
}

/** Landmark tower of a major city (design.md §4.1): shaft, gallery, dome. */
function Tower({ d, mats }: { d: DwellingDef; mats: PlaceMaterials }) {
  return (
    <group position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      <mesh position={[0, d.h / 2, 0]} castShadow receiveShadow material={mats.plaster}>
        <cylinderGeometry args={[d.r * 0.75, d.r, d.h, 10]} />
      </mesh>
      {/* Gallery ring */}
      <mesh position={[0, d.h + 0.12, 0]} castShadow material={mats.plasterDark}>
        <cylinderGeometry args={[d.r * 1.05, d.r * 1.05, 0.3, 10]} />
      </mesh>
      {/* Upper stage and dome */}
      <mesh position={[0, d.h + 0.8, 0]} castShadow material={mats.plaster}>
        <cylinderGeometry args={[d.r * 0.55, d.r * 0.62, 1.15, 9]} />
      </mesh>
      <mesh position={[0, d.h + 1.65, 0]} castShadow>
        <sphereGeometry args={[d.r * 0.55, ...TESSELLATION.goods]} />
        <meshStandardMaterial color="#8f9573" roughness={0.5} metalness={0.35} />
      </mesh>
    </group>
  )
}

/**
 * The Djinguereber mosque of Timbuktu (design.md §4.4): the authentic 1327
 * Sudano-Sahelian mud landmark — a buttressed mud body and the pyramidal
 * minaret bristling with toron timbers. Door on local +Z like every
 * rectangular building (the collider is an oriented box).
 */
function Mosque({ d, mats }: { d: DwellingDef; mats: PlaceMaterials }) {
  const torons = useMemo(() => {
    const out: Array<[number, number, number]> = [] // [y, angle, length]
    for (let level = 0; level < 4; level++) {
      for (let i = 0; i < 6; i++) {
        out.push([1.6 + level * 0.75, (i / 6) * Math.PI * 2 + level * 0.3, 0.5 + (i % 2) * 0.15])
      }
    }
    return out
  }, [])
  const w = d.r
  const depth = d.r * 0.8
  return (
    <group position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      {/* Prayer-hall body: a plain mud box. */}
      <mesh position={[0, 1.4, 0]} castShadow receiveShadow material={mats.mud}>
        <boxGeometry args={[w * 2, 2.8, depth * 2]} />
      </mesh>
      {/* Wall buttresses: rounded mud ribs along the long faces. */}
      {[-0.75, -0.25, 0.25, 0.75].map((fx, i) =>
        [-1, 1].map((side) => (
          <mesh key={`${i}-${side}`} position={[fx * w, 1.3, side * depth]} castShadow material={mats.mud}>
            <cylinderGeometry args={[0.22, 0.3, 2.6, 6]} />
          </mesh>
        )),
      )}
      {/* Parapet pinnacles along the roofline. */}
      {[-0.8, -0.4, 0, 0.4, 0.8].map((fx, i) => (
        <mesh key={`p${i}`} position={[fx * w, 3.05, 0]} castShadow material={mats.mud}>
          <coneGeometry args={[0.22, 0.55, 6]} />
        </mesh>
      ))}
      {/* The pyramidal minaret, offset toward the rear corner. */}
      <group position={[-w * 0.45, 0, -depth * 0.35]}>
        <mesh position={[0, d.h / 2 + 0.4, 0]} castShadow receiveShadow material={mats.mud}>
          <cylinderGeometry args={[0.55, 1.5, d.h + 0.8, 8]} />
        </mesh>
        {/* Toron: protruding timber stakes ringing the minaret. */}
        {torons.map(([y, a, len], i) => {
          const rr = 1.5 - (y / (d.h + 0.8)) * 0.9
          return (
            <mesh
              key={i}
              position={[Math.sin(a) * rr, y, Math.cos(a) * rr]}
              rotation={[Math.PI / 2, 0, -a]}
              castShadow
              material={mats.wood}
            >
              <cylinderGeometry args={[0.045, 0.045, len, 4]} />
            </mesh>
          )
        })}
        <mesh position={[0, d.h + 0.9, 0]} castShadow material={mats.mud}>
          <coneGeometry args={[0.5, 0.7, 8]} />
        </mesh>
      </group>
      {/* Door on the front face (+Z), matching the layout's door point. */}
      <mesh position={[0, 0.95, depth + 0.02]} material={mats.wood}>
        <boxGeometry args={[1.1, 1.9, 0.08]} />
      </mesh>
    </group>
  )
}

/** Small utility shed with a slanted roof and a wood pile. */
function Shed({ d, mats }: { d: DwellingDef; mats: PlaceMaterials }) {
  return (
    <group position={[d.x, 0, d.z]} rotation={[0, d.rot, 0]}>
      <mesh position={[0, d.h / 2, 0]} castShadow receiveShadow material={mats.wood}>
        <boxGeometry args={[d.r * 2, d.h, d.r * 1.6]} />
      </mesh>
      {/* Slanted roof; its span and tilt come from `roofClearance`, which sizes
          the shed's stand-off from exactly these numbers (work-order 349). */}
      <mesh name="hut-roof" position={[0, d.h + SHED_ROOF.rise, 0]} rotation={[SHED_ROOF.tilt, 0, 0]} castShadow material={mats.thatch}>
        <boxGeometry args={[d.r * SHED_ROOF.spanX * 2, SHED_ROOF.thickness, d.r * SHED_ROOF.spanZ * 2]} />
      </mesh>
      {/* Wood pile */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          position={[d.r + 0.45, 0.14 + i * 0.17, (i % 2) * 0.1 - 0.05]}
          rotation={[0, 0.2, Math.PI / 2]}
          castShadow
          material={mats.wood}
        >
          <cylinderGeometry args={[0.08, 0.09, 1.1, 5]} />
        </mesh>
      ))}
    </group>
  )
}

/** Dispatch a dwelling to its regional building component. */
function Dwelling({ d, mats, style, variant, plenty }: { d: DwellingDef; mats: PlaceMaterials; style: RegionPlaceStyle; variant: number; plenty: number }) {
  switch (d.kind) {
    case 'hut':
      return <VillageHut x={d.x} z={d.z} r={d.r} h={d.h} rot={d.rot} mats={mats} style={style} />
    case 'box':
      return <BoxHouse d={d} mats={mats} variant={variant} />
    case 'granary':
      return <Granary d={d} mats={mats} />
    case 'tent':
      return <MarketAwning d={d} mats={mats} />
    case 'shelter':
      return <GrassShelter x={d.x} z={d.z} r={d.r} h={d.h} rot={d.rot} mats={mats} />
    case 'warehouse':
      return <Warehouse d={d} mats={mats} />
    case 'stall':
      return <Stall d={d} mats={mats} plenty={plenty} />
    case 'tower':
      return <Tower d={d} mats={mats} />
    case 'mosque':
      return <Mosque d={d} mats={mats} />
    default:
      return <Shed d={d} mats={mats} />
  }
}

/** Instanced fences: thorn-bush kraal rings, woven panels, dry-stone walls. */
function Fences({ fences, mats }: { fences: FenceDef[]; mats: PlaceMaterials }) {
  const bushGeo = useMemo(() => buildBush(), [])
  const panelGeo = useMemo(() => new THREE.BoxGeometry(0.82, 0.95, 0.07), [])
  const stoneGeo = useMemo(() => new THREE.BoxGeometry(0.9, 0.5, 0.34), [])
  const thornMat = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, color: '#a8845a', roughness: 1 }),
    [],
  )
  const stoneMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8d8478', roughness: 1 }), [])

  // The panels come from `fencePanels` — the same run `fenceColliders` reads, so
  // the drawn wall and the blocked band are one description, not two.
  const { thorn, woven, stone } = useMemo(() => {
    const out = { thorn: [] as Array<[number, number, number]>, woven: [] as Array<[number, number, number]>, stone: [] as Array<[number, number, number]> }
    for (const p of fencePanels(fences)) out[p.kind].push([p.x, p.z, p.rot])
    return out
  }, [fences])

  const thornRef = useRef<THREE.InstancedMesh>(null)
  const wovenRef = useRef<THREE.InstancedMesh>(null)
  const stoneRef = useRef<THREE.InstancedMesh>(null)

  useEffect(() => {
    const mtx = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const fill = (mesh: THREE.InstancedMesh | null, list: Array<[number, number, number]>, y: number, scale: (i: number) => THREE.Vector3) => {
      if (!mesh) return
      // A buffer smaller than its run draws NOTHING for the overflow while the
      // collider set stays complete — an invisible wall (work-order 583). The
      // capacities below are sized from these very lists, so this can only fire
      // if that wiring is broken again.
      devAssert(
        list.length <= mesh.instanceMatrix.count,
        'place-instances-truncated',
        () => `${list.length} instances into a buffer of ${mesh.instanceMatrix.count} — the overflow is drawn nowhere`,
      )
      list.forEach(([x, z, rot], i) => {
        quat.setFromAxisAngle(up, rot)
        mtx.compose(new THREE.Vector3(x, y, z), quat, scale(i))
        mesh.setMatrixAt(i, mtx)
      })
      mesh.count = list.length
      mesh.instanceMatrix.needsUpdate = true
    }
    fill(thornRef.current, thorn, 0, (i) => new THREE.Vector3(1.5, 1.3 + ((i * 37) % 10) / 18, 1.5))
    fill(wovenRef.current, woven, 0.48, () => new THREE.Vector3(1, 1, 1))
    fill(stoneRef.current, stone, 0.24, (i) => new THREE.Vector3(1, 0.85 + ((i * 53) % 10) / 25, 1))
  }, [thorn, woven, stone])

  return (
    <>
      {/* Each buffer is sized from its OWN run, never from a guessed ceiling
          (work-order 583): 160 woven slots against the 167 panels the Bambara
          compound asks for left the last seven undrawn and their colliders
          standing in open sand. */}
      <instancedMesh ref={thornRef} args={[bushGeo, thornMat, Math.max(1, thorn.length)]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={wovenRef} args={[panelGeo, mats.thatch, Math.max(1, woven.length)]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={stoneRef} args={[stoneGeo, stoneMat, Math.max(1, stone.length)]} castShadow receiveShadow frustumCulled={false} />
    </>
  )
}

function PlaceFlora({
  slots,
  style,
  material,
  geos,
}: {
  slots: Array<{ x: number; z: number; h: number }>
  style: RegionPlaceStyle
  material: THREE.Material
  geos: Record<FloraSpecies, THREE.BufferGeometry>
}) {
  return (
    <>
      {slots.map((t, i) => {
        const species = floraSlotSpecies(style, i, t.h)
        const s = floraSlotScale(species, t.h)
        return (
          <mesh
            key={i}
            geometry={geos[species]}
            material={material}
            position={[t.x, 0, t.z]}
            rotation={[0, (t.x * 7 + t.z * 13) % 6, 0]}
            scale={[s, s, s]}
            castShadow
          />
        )
      })}
    </>
  )
}

/**
 * Village campfire: stone ring, logs, emissive flame, flickering light — where
 * `sheltered`, under an open-sided thatched COOK-SHELTER (design.md §19.10,
 * point 256); the dome-dweller villages keep an open fire. Period
 * ~1890 sub-Saharan settlements kept the cooking hearth alight through the rains
 * under a roofed cook-shelter / thatch canopy on posts (docs/peoples-1890.md
 * §10), so the fire's burning in rain reads plausibly: under the canopy it burns
 * on (a touch lower/steamier as rain rises), gated by `shelteredFireRainFactor`.
 * `blaze` is the cold-season warming factor (point 142); `rainRef` reads the
 * place's live wetness so the flame dims with the rain each frame.
 */
function FirePit({
  x,
  z,
  blaze,
  rainRef,
  thatchMat,
  sheltered = false,
  out = false,
}: {
  x: number
  z: number
  blaze: number
  rainRef: MutableRefObject<number>
  thatchMat: THREE.Material
  sheltered?: boolean
  /** The yard fire is out: an indoor-hearth people under rain (point 348). */
  out?: boolean
}) {
  const light = useRef<THREE.PointLight>(null)
  const flame = useRef<THREE.Mesh>(null)
  // The cone lifted so its base is local 0: it scales about the base (point 348).
  const flameGeo = useMemo(
    () => new THREE.ConeGeometry(0.3, VILLAGE_FLAME_HEIGHT, 8).translate(0, flameGeometryLift(VILLAGE_FLAME_HEIGHT), 0),
    [],
  )
  useEffect(() => () => flameGeo.dispose(), [flameGeo])
  // Campfire shadows (design.md §19.10, point 289): level-driven — off on low,
  // the 256² variant on medium, the softer 512² variant on high — and also
  // behind the global shadow switch (the fire is one more cast-shadow source).
  // All read DERIVED through the graphics level (point 276).
  const fireShadowsEnabled = useUi(effectiveFireShadows)
  const shadowsEnabled = useUi(effectiveShadows)
  const castFireShadow = fireShadowsEnabled && shadowsEnabled
  // The level's campfire-shadow variant: map resolution (256 medium / 512 high)
  // and soft PCF edges on high. Fall back to the base size when off (unused).
  const fireShadowSize = useUi(effectiveFireShadowResolution) || FIRE_SHADOW_MAP_SIZE
  const fireShadowSoft = useUi(effectiveFireShadowSoft)
  // The village fire for the bug-report dump (placeDump.ts): where it burns
  // and how hard, after the rain.
  usePlaceDumpProvider('village-fire', () => ({
    kind: 'fire',
    state: { blaze, sheltered, out, rainFactor: shelteredFireRainFactor(rainAmount(rainRef.current, balance.season.weatherStrength), sheltered), light: light.current?.intensity ?? null },
    figures: [],
    objects: [{ id: 'village-fire/pit', kind: 'fire-pit', holder: 'ground', pos: { x, y: 0, z } }],
  }))
  // The fire's crackle (point 357) rises as the traveller nears the ring; an
  // out fire, or one the traveller is not standing beside, is silent.
  usePlaceFrame('place-settlement', ({ clock }) => {
    const t = clock.elapsedTime
    setAmbienceFire(
      !out && placePlayerPosition.active ? Math.hypot(x - placePlayerPosition.x, z - placePlayerPosition.z) : Infinity,
    )
    // Under the cook-shelter the fire burns on through the rain — only a touch
    // lower/steamier; an unsheltered fire (the dome-dweller villages) is beaten
    // down by rain (point 256, the two branches of shelteredFireRainFactor).
    const rain = rainAmount(rainRef.current, balance.season.weatherStrength)
    const rainFactor = shelteredFireRainFactor(rain, sheltered)
    // The dev life freeze holds the flicker too: a crop compared across frames
    // must not see the hut wall pulse in the firelight.
    if (light.current && !isLifeFrozen()) {
      // The fire burns harder in the cold months (point 142, the §4.9 "fire
      // image": warming fires, not just cooking fires) — and 120g already made
      // its glow carry further under the season's dimmed sun.
      light.current.intensity = (14 + Math.sin(t * 9) * 2.5 + Math.sin(t * 23.7) * 1.5) * blaze * rainFactor
    }
    if (flame.current) {
      // Rain lowers the flame cone too, so a rainy fire visibly steams down.
      flame.current.scale.set(1, villageFlameScale(rainFactor), 1)
    }
  })
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <cylinderGeometry args={[0.9, 0.9, 0.05, 14]} />
        <meshStandardMaterial color="#3a3128" roughness={1} />
      </mesh>
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * HEARTH_STONE_RING, 0.12, Math.sin(a) * HEARTH_STONE_RING]} castShadow>
            <dodecahedronGeometry args={[HEARTH_STONE_RADIUS, 0]} />
            <meshStandardMaterial color="#79706a" roughness={1} />
          </mesh>
        )
      })}
      {[0.5, -0.6].map((ry, i) => (
        <mesh key={i} position={[0, 0.14, 0]} rotation={[0.08, ry, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.08, 1.1, 6]} />
          <meshStandardMaterial color="#4a3018" roughness={1} />
        </mesh>
      ))}
      {/* The flame stands ON the pit and scales about its base (point 348 (a)):
          the cone is lifted so its base is local 0, the mesh sits at HEARTH_TOP.
          Out in the rain (point 348) the flame and its light are gone: the
          household cooks at the hearth inside the hut; stones and logs stay. */}
      {!out && (
        <mesh ref={flame} name="village-flame" position={[0, HEARTH_TOP, 0]} geometry={flameGeo}>
          <meshStandardMaterial color="#ff9a2e" emissive="#ff6a00" emissiveIntensity={2.4} roughness={0.4} />
        </mesh>
      )}
      {!out && <pointLight
        // Remounted on toggle like the sun light (point 111): flipping
        // castShadow on a mounted light leaves the WebGPU shadow pipeline in a
        // broken state, so the key swap rebuilds the light from scratch. The
        // variant (map size + soft edges) is in the key too, so a level change
        // between medium and high rebuilds the shadow map at the new resolution.
        key={castFireShadow ? `fire-shadowed-${fireShadowSize}-${fireShadowSoft ? 'soft' : 'hard'}` : 'fire-plain'}
        ref={light}
        position={[0, 1.1, 0]}
        color="#ffab4a"
        distance={14}
        decay={2}
        castShadow={castFireShadow}
        shadow-mapSize={[fireShadowSize, fireShadowSize]}
        shadow-radius={fireShadowSoft ? 4 : 1}
        shadow-camera-near={0.2}
        shadow-bias={FIRE_SHADOW_BIAS}
      />}
      {/* The thin smoke column, on the flame's own rain factor (design.md §19.10). */}
      <FireSmoke rainRef={rainRef} sheltered={sheltered} out={out} />
      {sheltered && <CookShelter thatchMat={thatchMat} />}
    </group>
  )
}

/**
 * Invisible first-person body proxy so the PLAYER blocks the campfire light too
 * (design.md §19.10 — the reported case: the player standing between the fire
 * and the lit ground). Draws nothing (color and depth writes off; from inside,
 * the front-side cylinder is backface-culled anyway) but renders into the
 * shadow maps. Mounted only while campfire shadows are enabled, so the default
 * picture stays untouched; while mounted the player also gains a sun shadow,
 * which reads consistent rather than wrong.
 */
function PlayerShadowProxy({ player }: { player: MutableRefObject<{ x: number; z: number; yaw: number }> }) {
  const groundHeight = usePlaceGround()
  const mesh = useRef<THREE.Mesh>(null)
  usePlaceFrame('place-settlement', () => {
    mesh.current?.position.set(player.current.x, groundHeight(player.current.x, player.current.z) + 0.85, player.current.z)
  })
  return (
    <mesh ref={mesh} castShadow>
      <cylinderGeometry args={[0.3, 0.34, 1.7, 10]} />
      <meshBasicMaterial colorWrite={false} depthWrite={false} />
    </mesh>
  )
}

/** Seeded ground scatter: grass tufts (walkable) plus the layout's solid rocks. */
function GroundScatter({
  placeId,
  seed,
  isPort,
  grassFactor = 1,
  rocks,
  radius,
  bank,
}: {
  placeId: string
  seed: number
  isPort: boolean
  grassFactor?: number
  rocks: Array<[number, number, number]>
  radius: number
  bank: PlaceRiverBank | null
}) {
  // The scatter itself is pure (groundScatter.ts), so the rule it keeps — no
  // tuft on the shore, work-order 585 — is pinned in the unit layer.
  const tufts = useMemo(
    () => scatterGrassTufts({ placeId, seed, isPort, grassFactor, radius, bank }),
    [placeId, seed, isPort, grassFactor, radius, bank],
  )

  const tuftGeo = useMemo(() => buildGrassTuft(), [])
  const rockGeo = useMemo(() => buildRock(), [])
  // Grass tufts follow the season (point 143). The boulders have their own
  // material that reads the vertex colour once (point 1164, scatterRockMaterial.ts).
  const material = useMemo(() => {
    const m = new THREE.MeshStandardNodeMaterial()
    m.vertexColors = true
    m.roughness = 0.95
    m.colorNode = seasonTintNode(vertexColor().rgb)
    m.positionNode = seasonFoliagePosition() // baked attribute, point 144 retry
    return m
  }, [])
  const rockMaterial = useMemo(() => createScatterRockMaterial(), [])
  useEffect(() => () => rockMaterial.dispose(), [rockMaterial])
  const tuftMesh = useRef<THREE.InstancedMesh>(null)
  const rockMesh = useRef<THREE.InstancedMesh>(null)

  useEffect(() => {
    const mtx = new THREE.Matrix4()
    const quat = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    tufts.forEach(([x, z, s], i) => {
      quat.setFromAxisAngle(up, x * 3 + z)
      mtx.compose(new THREE.Vector3(x, 0, z), quat, new THREE.Vector3(s, s, s))
      tuftMesh.current?.setMatrixAt(i, mtx)
    })
    rocks.forEach(([x, z, s], i) => {
      quat.setFromAxisAngle(up, z * 5 + x)
      mtx.compose(new THREE.Vector3(x, 0, z), quat, new THREE.Vector3(s, s, s))
      rockMesh.current?.setMatrixAt(i, mtx)
    })
    if (tuftMesh.current) {
      devAssert(
        tufts.length <= tuftMesh.current.instanceMatrix.count,
        'place-instances-truncated',
        () => `${tufts.length} grass tufts into a buffer of ${tuftMesh.current?.instanceMatrix.count}`,
      )
      tuftMesh.current.count = tufts.length
      tuftMesh.current.instanceMatrix.needsUpdate = true
    }
    if (rockMesh.current) {
      devAssert(
        rocks.length <= rockMesh.current.instanceMatrix.count,
        'place-instances-truncated',
        () => `${rocks.length} boulders into a buffer of ${rockMesh.current?.instanceMatrix.count}`,
      )
      rockMesh.current.count = rocks.length
      rockMesh.current.instanceMatrix.needsUpdate = true
    }
  }, [tufts, rocks])

  return (
    <>
      {/* Sized from the runs themselves, for the reason work-order 583 found in
          the fences: a fixed ceiling below the run draws the overflow nowhere. */}
      <instancedMesh ref={tuftMesh} args={[tuftGeo, material, Math.max(1, tufts.length)]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={rockMesh} args={[rockGeo, rockMaterial, Math.max(1, rocks.length)]} castShadow receiveShadow frustumCulled={false} />
    </>
  )
}

/**
 * The two PLAY ROCKS of the children's bank game (work-order 687): the run-to
 * targets at the upstream and downstream ends of their stretch.
 *
 * These are higher-detail variants of the scattered weathered rock: enough
 * triangles and seeded surface variation to survive their much larger scale,
 * with a broad flat base instead of an upright block balanced on a tip. The
 * cheap detail-0 geometry remains on the many small dressing stones.
 *
 * Positions and radius are the layout's, so the drawn block and its collider are
 * one object (points 129/378).
 */
function PlayRocks({ rocks }: { rocks: PlaceLayout['playRocks'] }) {
  const geos = useMemo(() => PLAY_ROCK_SEEDS.map((seed) => buildPlayRock(seed)), [])
  if (!rocks) return null
  return (
    <>
      {/* Yaw varies the silhouette while preserving the mesh's broad base. Seed
          and yaw come from `playRockSurface`, which is where the children's
          round measures the flank it reaches for: one rock, not two. */}
      {[rocks.upstream, rocks.downstream].map((p, i) => (
        <mesh
          key={i}
          geometry={geos[i]}
          position={[p.x, 0, p.z]}
          rotation={[0, playRockYaw(p), 0]}
          scale={rocks.scale}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial vertexColors roughness={0.95} />
        </mesh>
      ))}
    </>
  )
}

// --- Distant panorama wildlife (design.md §2) -----------------------------------

// Fixed NATURAL skyline landmarks per settlement (point 102): each excludes an
// azimuth arc on the panorama ring so no drifting silhouette crosses it. Built
// neighbours (Cairo's Giza field, and Cairo seen from Giza) are not rows here:
// they follow the general sight rule (./HorizonNeighbours, design.md §2.5),
// which supplies its own arcs. Table Mountain is a natural massif, not a
// settlement or monument neighbour, so it keeps its row. The in-town Timbuktu
// mosque is NOT here (a horizon silhouette behind town buildings is a normal
// depth relationship, not a crossing). Position/scaleX mirror
// <TableMountainSkyline> below.
const PLACE_SKYLINES: Record<string, Array<{ build: () => THREE.BufferGeometry; x: number; z: number; scaleX: number }>> = {
  capetown: [{ build: buildTableMountain, x: 0, z: -118, scaleX: 1 }],
}

/** Excluded azimuth spans on the panorama ring for a settlement's skyline
 *  landmarks (empty when it has none). The footprint half-width is measured from
 *  the built geometry's x-extent (scaled), so the table only holds placement. */
function skylineExclusionSpans(placeId: string): AzimuthSpan[] {
  const rows = PLACE_SKYLINES[placeId]
  if (!rows) return []
  const marginRad = (balance.panoramaWildlife.landmarkMarginDeg * Math.PI) / 180
  return rows.map((r) => {
    const g = r.build()
    g.computeBoundingBox()
    const bb = g.boundingBox
    const halfWidthWorld = bb ? ((bb.max.x - bb.min.x) * r.scaleX) / 2 : 20
    g.dispose()
    return excludedAzimuthSpan(r.x, r.z, halfWidthWorld, marginRad)
  })
}

// Region-typical large fauna for the panorama silhouettes — a subset of what the
// bird's-eye sim shows in each region so the two views agree (point 102, part c):
// the arid north carries only antelope, the plains east/south the full herd mix,
// the wooded west/centre a narrower range. Every entry is a species the
// bird's-eye view also spawns in that region.
// Built SPLIT into body and pivoted legs (point 255): the silhouettes walk the
// horizon on their own legs — at this range a body-level bob moves barely a
// pixel, so only a real leg swing stops the glide.
type FaunaParts = { body: THREE.BufferGeometry; legs: GoatLeg[] }
type PanoramaSpecies = 'elephant' | 'giraffe' | 'zebra' | 'antelope'
const PANORAMA_BUILDS: Record<PanoramaSpecies, (bodySegments: number) => FaunaParts> = {
  elephant: () => buildElephantParts(),
  giraffe: () => buildGiraffeParts(),
  zebra: buildZebraParts,
  antelope: buildAntelopeParts,
}
const PANORAMA_FAUNA: Record<RegionId, PanoramaSpecies[]> = {
  north: ['antelope'],
  west: ['zebra', 'antelope'],
  central: ['elephant', 'antelope'],
  east: ['elephant', 'giraffe', 'zebra', 'antelope'],
  south: ['elephant', 'giraffe', 'zebra', 'antelope'],
}

/**
 * The travel panorama capture that belongs to THIS visit (design.md §2.5).
 * The capture is a module singleton keyed by place+seed which deliberately
 * survives the scene switch — so it can outlive its visit and still match a
 * later place+seed. The store's `enteredFromTravel` is the missing freshness
 * signal: only an enter out of the bird's-eye view captured this horizon, so a
 * direct place→place enter, a ferry passage and a resumed snapshot fall back to
 * the geometry backdrop rather than showing a stale band (point 99).
 * One rule, used by every consumer of the capture — and it runs through
 * `panoramaBandShown`, whose kind map is total over `PlaceKind` (point 335), so
 * no place kind can reach the band around the gates. A capture only EXISTS once
 * the trigger's completeness gate passed, so its presence carries that half.
 */
function useFreshPanoramaCapture(placeId: string, seed: number) {
  return usePlaceVisitMemo(() => {
    const { enteredFromTravel } = useGame.getState()
    const capture = getPanoramaCapture(placeId, seed)
    return panoramaBandShown(placeById(placeId).kind, enteredFromTravel, capture !== null) ? capture : null
  }, [placeId, seed])
}

/**
 * Far-off animals drifting through the surroundings panorama: dark, slightly
 * oversized silhouettes on the backdrop ring so they read at person scale.
 */
function PanoramaWildlife({
  region,
  placeId,
  seed,
  innerRadius,
  bounds,
  lat,
  lon,
  skyHorizon,
  neighbourSpans,
}: {
  region: RegionId
  placeId: string
  seed: number
  innerRadius: number
  /** Azimuth arcs of the horizon neighbours (./HorizonNeighbours). */
  neighbourSpans: readonly AzimuthSpan[]
  /** Where the backdrop's rim is pushed out with the drawn disc (work-order
   *  1237), so a silhouette's footing reads the surface actually built. */
  bounds: PlaceBounds
  lat: number
  lon: number
  /** Sky horizon tone the far silhouettes haze toward (atmospheric perspective). */
  skyHorizon: string
}) {
  const centerH = useMemo(() => sampleTerrain(lat, lon, seed).height, [lat, lon, seed])
  // The backdrop's rim at a point's own bearing — the one the mesh was built on.
  const rimAt = useCallback(
    (x: number, z: number) => innerRadius + groundDiscShift(bounds, Math.atan2(z, x)),
    [innerRadius, bounds],
  )
  // Water as the backdrop draws it — the map's, and the settlement's river
  // carried on (work-order 1250) — so no silhouette stands in it.
  const wetAt = useMemo(() => {
    const map = mapWaterAt(lat, lon, seed)
    const river = backdropRiverFill(bounds.bank ?? null, map, drawnRiverAlong(bounds))
    return (x: number, z: number) => river(x, z) || map(x, z)
  }, [lat, lon, seed, bounds])
  // Region-typical species aligned to the bird's-eye pool (point 102, part c).
  // Built at the detail level's body tessellation (the detailed ungulates).
  const bodySegments = useUi(effectiveFaunaBodySegments)
  const builds = useMemo(() => PANORAMA_FAUNA[region].map((sp) => PANORAMA_BUILDS[sp](bodySegments)), [region, bodySegments])
  useEffect(
    () => () =>
      builds.forEach((p) => {
        p.body.dispose()
        p.legs.forEach((l) => l.geo.dispose())
      }),
    [builds],
  )
  // Azimuth arcs of this settlement's skyline landmarks: a silhouette drifting
  // into one is hidden so it never crosses the monument (point 102, part a).
  const exclusionSpans = useMemo(() => [...skylineExclusionSpans(placeId), ...neighbourSpans], [placeId, neighbourSpans])
  // World height of each mesh, for the apparent-size clamp (point 94).
  // Each species' gait read off its OWN legs (point 300): a long-legged giraffe
  // takes long, slow strides, a zebra shorter, quicker ones — the single shared
  // cadence over-drove every one of them and they skated along the horizon.
  const rigs = useMemo(() => builds.map((p) => gaitRig(p.legs)), [builds])
  const geoHeights = useMemo(
    () => builds.map((p) => {
      p.body.computeBoundingBox()
      const b = p.body.boundingBox
      // The legs reach the ground at y = 0, so the body's top IS the height.
      return b ? b.max.y : 2
    }),
    [builds],
  )
  const baseRgb = useMemo(() => {
    const c = new THREE.Color('#4d4639')
    return [c.r, c.g, c.b] as [number, number, number]
  }, [])
  const skyRgb = useMemo(() => {
    const c = new THREE.Color(skyHorizon)
    return [c.r, c.g, c.b] as [number, number, number]
  }, [skyHorizon])
  const pw = balance.panoramaWildlife
  const items = useMemo(() => {
    let hash = 0
    for (const c of placeId) hash = (hash * 31 + c.charCodeAt(0)) | 0
    const rand = mulberry32(((seed ^ hash) + 0x5eed) >>> 0)
    // Pushed far out (point 94) and sized by ONE factor for every species
    // (work-order 1285): a giraffe at mid ring subtends giraffeTargetDeg, the
    // others their true height ratio of it, and a farther ring draws smaller.
    // maxApparentAngleDeg only nets an outlier. The colour hazes toward the
    // sky (stronger for farther rings) so it reads as distance, not a blob.
    const spread = ringSpreadWithin(innerRadius, pw.ringInner, pw.ringSpread, PANORAMA_RADIUS - PANORAMA_RING_CLEARANCE)
    const midRing = innerRadius + pw.ringInner + spread / 2
    const factor = sharedSilhouetteFactor(pw.speciesHeight.giraffe, midRing, pw.giraffeTargetDeg)
    return Array.from({ length: 5 }, (_, i) => {
      const radius = innerRadius + pw.ringInner + rand() * spread
      const gi = i % builds.length
      const species = PANORAMA_FAUNA[region][gi]
      const scale = silhouetteScale(geoHeights[gi], radius, pw.maxApparentAngleDeg, (factor * pw.speciesHeight[species]) / geoHeights[gi])
      // Farther rings haze a touch more (ringInner..ringInner+spread → +0..0.15).
      const hazeMix = Math.min(1, pw.hazeMix + (spread > 0 ? ((radius - innerRadius - pw.ringInner) / spread) * 0.15 : 0))
      const rgb = hazeColor(baseRgb, skyRgb, hazeMix)
      return {
        // Stable identity across a re-tessellation (the walk state's key).
        key: `${placeId}:${seed}:${species}:${i}`,
        angle: rand() * Math.PI * 2,
        radius,
        scale,
        drift: (rand() < 0.5 ? -1 : 1) * (0.004 + rand() * 0.006),
        parts: builds[gi],
        species,
        rig: rigs[gi],
        // The hazed tint carries the species' pelt marking at a reduced
        // contrast (work-order 1284), so the skyline zebra reads striped.
        material: createSilhouetteFaunaMaterial(new THREE.Color(rgb[0], rgb[1], rgb[2]), pw.markContrast, pw.markBandScale, pw.markFlankWiden),
        worldHeight: geoHeights[gi] * scale,
        apparentDeg: apparentAngleDeg(geoHeights[gi] * scale, radius),
        midRing,
        hazeLum: luminance(rgb),
        phase: rand() * Math.PI * 2,
      }
    })
  }, [placeId, seed, innerRadius, builds, rigs, geoHeights, baseRgb, skyRgb, pw, region])
  useEffect(
    () => () => items.forEach((it) => it.material.dispose()),
    [items],
  )
  // Where each silhouette walks its ring now, and which way: it starts on the
  // nearest dry ground and turns back at the water (work-order 1250). Null
  // where its whole ring is water — that one is never shown. A rebuild of
  // `items` (a quality change re-tessellates the bodies) resumes each walk by
  // key instead of teleporting the animal back to its seeded start.
  const walkMemory = useRef(new Map<string, RingWalk>())
  const walks = useMemo(() => {
    const next = resumeRingWalks(
      items.map((it) => ({
        key: it.key,
        angle: it.angle,
        drift: it.drift,
        wet: (a: number) => wetAt(Math.cos(a) * it.radius, Math.sin(a) * it.radius),
      })),
      walkMemory.current,
    )
    walkMemory.current = new Map(next.flatMap((w, i) => (w ? [[items[i].key, w] as const] : [])))
    return next
  }, [items, wetAt])
  const refs = useRef<Array<THREE.Group | null>>([])
  // Per-silhouette leg-pivot groups, so the stride swings them about the hips.
  const legRefs = useRef<Array<Array<THREE.Group | null>>>([])
  // Scratch vector for the DEV foot probe — never allocated per frame.
  const footProbe = useMemo(() => new THREE.Vector3(), [])

  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placePanoramaWildlife = items.length
    // Excluded skyline azimuth spans (point 102) for the polish assertion.
    w.__placeSkylineExclusion = exclusionSpans.map((s) => ({ center: s.center, half: s.half }))
    // Stage a walker at a ring angle it could walk to (work-order 1285's
    // four-species frame); refused on water, where it never stands.
    w.__placePanoramaWildlifeAim = (index: number, angle: number) => {
      const walk = walks[index]
      if (!walk || walk.wet(angle)) return false
      walk.angle = angle
      return true
    }
    return () => {
      delete w.__placePanoramaWildlife
      delete w.__placePanoramaWildlifeInfo
      delete w.__placeSkylineExclusion
      delete w.__placePanoramaWildlifeAim
    }
  }, [items, walks, exclusionSpans])

  usePlaceFrame('place-settlement', ({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    items.forEach((it, i) => {
      const g = refs.current[i]
      if (!g) return
      const walk = walks[i]
      if (!walk) {
        g.visible = false
        return
      }
      const stepped = stepRingWalk(walk.angle, walk.drift, dt, walk.wet)
      walk.gait += panoramaGaitStep(walk.angle, stepped.angle, it.radius, it.scale)
      walk.angle = stepped.angle
      walk.drift = stepped.drift
      const a = walk.angle
      // Azimuth on the ring; hide a silhouette that has drifted into a skyline
      // landmark's arc so it never crosses the monument (point 102, part a).
      const azimuth = Math.atan2(Math.sin(a), Math.cos(a))
      const hidden = isAzimuthExcluded(azimuth, exclusionSpans)
      g.visible = !hidden
      const x = Math.cos(a) * it.radius
      const z = Math.sin(a) * it.radius
      // Point 286: face where it MOVES along the ring tangent (derived from the
      // velocity), so a silhouette can never walk backward — the former
      // `−a + (drift>0 ? π : 0)` was exactly π off and moonwalked every one.
      const yaw = panoramaDriftYaw(a, walk.drift)
      // Point 181: the feet go on the ground the frame DRAWS under them — the
      // higher of this spot's relief and the ground line over the town's disc
      // edge, seen from the live camera — never the hard EYE_HEIGHT horizon at
      // infinity, which left them hanging over the captured band's content.
      // Point 300: sampled under the animal's OWN front and back hips rather
      // than once under its centre, so a body on a dune lies along the slope
      // instead of holding a level plane. That fit is the body's POSE; what
      // actually plants the feet is the per-foot seating in the leg loop below.
      const half = (it.rig.wheelbase * it.scale) / 2
      const fx = Math.sin(yaw) * half
      const fz = Math.cos(yaw) * half
      const camX = camera.position.x
      const camZ = camera.position.z
      const frontY = panoramaStandY(x + fx, z + fz, lat, lon, seed, centerH, rimAt(x + fx, z + fz), camX, camZ, EYE_HEIGHT)
      const backY = panoramaStandY(x - fx, z - fz, lat, lon, seed, centerH, rimAt(x - fx, z - fz), camX, camZ, EYE_HEIGHT)
      // The sink is in the animal's own units, so every species sinks alike.
      const sink = pw.sinkEpsilon * it.scale
      const groundY = (frontY + backY) / 2 - sink
      const pitch = groundPitch(frontY, backY, it.rig.wheelbase * it.scale)
      // Point 255 (3): the silhouettes used to GLIDE — their only motion was a
      // wall-clock bob. The stride rides the ground they cover along the ring,
      // through the same distance-driven gait phase the settlement goats walk
      // on, so a faster-drifting animal steps faster and a stalled one stands
      // still. Point 286: the ENLARGED silhouettes (scale ~3) over-drove that
      // phase at the raw world-arc rate — a run-in-place flail over a body whose
      // apparent horizon motion is a fraction of a degree per second — so the
      // arc is expressed in the silhouette's OWN rendered frame (÷ scale), which
      // makes the leg cadence consistent with the rendered body's slow crawl.
      // Point 300: at this species' OWN cadence, so one stride carries the body
      // exactly as far as the planted foot sweeps — no skating — and the body
      // dips onto the stance leg (the walk's real rise and fall, in the
      // silhouette's frame, hence × scale) instead of the old cosmetic bob.
      // The distance is the one the body actually moved (capped frames included).
      const phase = gaitPhase(walk.gait, it.rig.cadence) + it.phase
      const lift = gaitBodyLift(phase, it.rig.legLength) * it.scale
      const y = groundY + lift
      if (import.meta.env.DEV) {
        const w = window as unknown as Record<string, unknown>
        const info = (w.__placePanoramaWildlifeInfo ?? (w.__placePanoramaWildlifeInfo = {})) as Record<string, unknown>
        // y vs the ground line it stands on; the apparent size and the hazed
        // luminance for the point-92/94 live gates; azimuth/visible for the
        // point-102 skyline-exclusion gate; x/z/height for the point-181 gate,
        // which ray-probes the surface drawn behind the feet. `yaw` + x/z prove
        // the point-286 forward-only walk (displacement projects positively onto
        // the facing). `gait`/`gaitSpeed`/`cadence` prove the point-255/286/300
        // stride live: the phase advances in step with the SCALE-NORMALISED
        // ground each silhouette covers, at its OWN leg's cadence — so the
        // phase's RATE ÷ (speed × cadence) is 1 for every one of them, whatever species
        // it is, while a wall-clock bob would advance them all alike regardless
        // of speed. `drop`/`pitch`/`frontY`/`backY` carry the point-300 footing:
        // how far the body dipped onto its stance leg and how it lies on the
        // slope under its own wheelbase — and `stretch` (below) the reach the
        // tracked leg needed on top of that fit to stand on its own ground.
        info[i] = { species: it.species, y, visibleY: groundY, apparentDeg: it.apparentDeg, hazeLum: it.hazeLum, azimuth, visible: !hidden, x, z, yaw, radius: it.radius, midRing: it.midRing, worldHeight: it.worldHeight, gait: phase, gaitSpeed: Math.abs(it.radius * it.drift) / (it.scale > 0 ? it.scale : 1), cadence: it.rig.cadence, stride: it.rig.stride * it.scale, drop: -lift, pitch, frontY, backY, stance: isStance(phase + it.parts.legs[0].phaseOffset) }
      }
      g.position.set(x, y, z)
      // Lie on the ground slope in the body's own frame (YXZ: yaw first, so x
      // is the walking pitch). Point 300: this is the ONLY pitch now — the old
      // cosmetic fore/aft nod rocked the body about its feet and so lifted the
      // planted one off the ground.
      g.rotation.order = 'YXZ'
      g.rotation.y = yaw
      g.rotation.x = pitch
      // The stride itself: diagonal legs swing in antiphase about their hips —
      // and each foot is then seated on the ground drawn under ITS OWN spot
      // (point 300). The body pitch above is a two-sample fit over the
      // wheelbase, but the compressed backdrop relief is not locally linear and
      // a foot's ground spot lies up to half a stride outside that span, so the
      // fit alone left feet hanging (measured: 23 % of stance frames over the
      // 5 %-of-body-height gate). One terrain sample per foot — the same query
      // the backdrop mesh itself is built from — pins each planted foot to its
      // ground and lets each swinging one ride its own clearance above it.
      const legs = legRefs.current[i]
      if (legs) {
        for (let li = 0; li < it.parts.legs.length; li++) {
          const lg = legs[li]
          if (!lg) continue
          const leg = it.parts.legs[li]
          const swing = legSwingAngle(phase, leg.phaseOffset)
          const off = footBodyOffset(leg.hip, swing, it.rig.legLength, yaw, pitch, it.scale)
          // Where this foot BELONGS: on its own ground, plus the clearance the
          // gait gives it (exactly zero through stance, so a planted foot
          // touches), and re-aimed rather than merely lowered so its ground spot
          // does not move — a foot dragged fore/aft would be skating again.
          const standY =
            panoramaStandY(x + off[0], z + off[2], lat, lon, seed, centerH, rimAt(x + off[0], z + off[2]), camX, camZ, EYE_HEIGHT) -
            sink
          const targetY = standY + footHeight(phase, leg.phaseOffset, it.rig.legLength) * it.scale
          const seat = seatFootOnGround(swing, it.rig.legLength, targetY - (y + off[1]), pitch, it.scale)
          lg.rotation.x = seat.angle
          lg.scale.y = seat.stretch
        }
        if (import.meta.env.DEV) {
          // The live no-skate probe (point 300) reads leg 0's foot straight out
          // of the rendered leg group, so it tracks what is DRAWN.
          const lg = legs[0]
          const w = window as unknown as Record<string, unknown>
          const info = (w.__placePanoramaWildlifeInfo ?? {}) as Record<string, Record<string, unknown>>
          if (lg && info[i]) {
            // Read through the leg group's OWN matrix, so the seating (its
            // angle and its telescoping reach, `scale.y`) is included exactly as
            // the renderer applies it.
            const foot = footProbe.set(0, -it.rig.legLength, 0)
            lg.updateWorldMatrix(true, false)
            lg.localToWorld(foot)
            info[i].foot = { x: foot.x, y: foot.y, z: foot.z }
            info[i].stretch = lg.scale.y
            // How far the foot sits off the ground DRAWN under it — the
            // point-300 slope gate: a planted foot on a dune must touch, not
            // hover over, the incline it stands on.
            info[i].footGap =
              foot.y -
              (panoramaStandY(foot.x, foot.z, lat, lon, seed, centerH, rimAt(foot.x, foot.z), camX, camZ, EYE_HEIGHT) -
                sink)
          }
        }
      }
    })
  })

  return (
    <>
      {items.map((it, i) => (
        <group
          key={i}
          scale={it.scale}
          ref={(el) => {
            refs.current[i] = el
          }}
        >
          <mesh name="panorama-silhouette" geometry={it.parts.body} material={it.material} />
          {it.parts.legs.map((leg, li) => (
            <group
              key={li}
              position={leg.hip}
              ref={(el) => {
                if (!legRefs.current[i]) legRefs.current[i] = []
                legRefs.current[i][li] = el
              }}
            >
              <mesh name="panorama-silhouette" geometry={leg.geo} material={it.material} />
            </group>
          ))}
        </group>
      ))}
    </>
  )
}

// --- Landscape backdrop --------------------------------------------------------

/**
 * Table Mountain behind Cape Town (design.md §4.4 Part C): the flat-topped
 * massif with its flanking peaks as a fixed skyline feature north of the
 * town, in front of the generic DEM backdrop. Height and distance keep its
 * elevation angle well under the §2.5 looming bound (~11° from the centre).
 */
function TableMountainSkyline({ placeId }: { placeId: string }) {
  const show = placeId === 'capetown'
  const geometry = useMemo(() => (show ? buildTableMountain() : null), [show])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), [])
  useEffect(() => () => geometry?.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV || !show) return
    const w = window as unknown as Record<string, unknown>
    w.__placeSkyline = 'table-mountain'
    return () => {
      delete w.__placeSkyline
    }
  }, [show])
  if (!geometry) return null
  return <mesh geometry={geometry} material={material} position={[0, -1.5, -118]} scale={[1, 1.3, 1]} />
}

/**
 * Real-surroundings panorama (design.md §2.5, point 81): the 360° horizon
 * band captured from the travel scene at this settlement's position on
 * entry, shown as a cylinder around the town — mountains, water courses and
 * dressing appear where they actually lie, direction-true. Fades into the
 * sky at its top and into the backdrop ground at its bottom; without a
 * capture (snapshot load, ferry arrival) the geometry backdrop alone stands.
 * Its radius lives in ./backdrop — the walkable disc is sized against it
 * (point 390), so the two must read from one constant.
 */
function TravelPanorama({ placeId, seed }: { placeId: string; seed: number }) {
  const capture = useFreshPanoramaCapture(placeId, seed)?.texture
  const material = useMemo(() => {
    if (!capture) return null
    const m = new THREE.MeshBasicNodeMaterial()
    m.transparent = true
    m.side = THREE.BackSide
    m.depthWrite = false
    m.fog = false
    // Direction-true UV from the world position around the town centre
    // (panoramaMath.directionToU, same math): the capture is four 90°
    // perspective shots, so WITHIN a sector the pixel column is linear in
    // tan(angle from the sector centre) — mapped exactly, no warping.
    const H = bandHeightAt(PANORAMA_RADIUS)
    // The band is DIRECTION-TRUE (panoramaMath): the fragment's own bearing
    // picks its column. It used to sample the MIRRORED column, for a mirror
    // that was calibrated against a band drawn but wrongly cut, every sector
    // covering the full width (point 545) — with the capture cut per sector
    // again, the mirror is what flips the horizon east-west.
    const alpha = atan(positionWorld.x, positionWorld.z.negate())
    const kSector = alpha.div(Math.PI / 2).round()
    const localT = tan(alpha.sub(kSector.mul(Math.PI / 2)))
    const u = kSector.add(localT.add(1).mul(0.5)).mul(0.25).add(1).fract()
    const v = positionWorld.y.sub(EYE_HEIGHT - H / 2).div(H)
    // The render-target texture reads with v flipped on this pipeline (the
    // near-field Nile appeared as a blue dome overhead until inverted).
    const band = textureNode(capture, vec2(u, v.oneMinus()))
    m.colorNode = band.rgb
    // Blend: the band's own alpha carves the sky out (alpha-0 capture clear);
    // the bottom fades into the backdrop ground, a soft top guard remains.
    m.opacityNode = band.a
      .mul(smoothstep(float(0.02), float(0.22), v))
      .mul(smoothstep(float(0.8), float(1.0), v).oneMinus())
      .mul(0.96)
    return m
  }, [capture])
  const geometry = useMemo(() => {
    if (!capture) return null
    const H = bandHeightAt(PANORAMA_RADIUS)
    return new THREE.CylinderGeometry(PANORAMA_RADIUS, PANORAMA_RADIUS, H, 96, 1, true)
  }, [capture])
  useEffect(() => () => geometry?.dispose(), [geometry])
  useEffect(() => () => material?.dispose(), [material])
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placePanoramaActive = !!capture
    return () => {
      delete w.__placePanoramaActive
    }
  }, [capture])
  if (!geometry || !material) return null
  return <mesh name="panorama-band" geometry={geometry} material={material} position={[0, EYE_HEIGHT, 0]} />
}

/** How far the drawn river runs upstream and downstream of the bank normal —
 *  one answer for the drawn water and the backdrop that continues it. */
function drawnRiverAlong(bounds: PlaceBounds): { up: number; down: number } {
  const reach = bankDrawnReach(bounds, bounds.radius + GROUND_DISC_OVERHANG)
  return { up: Math.max(RIVER_HALF_LENGTH, reach.up), down: Math.max(RIVER_HALF_LENGTH, reach.down) }
}

/**
 * Panorama of the real surroundings (design.md §2): an annulus heightfield
 * sampled from the actual travel terrain around the place's map position, so
 * the first-person view shows the mountains, river courses, lakes and the
 * coast that lie there in the bird's-eye view. Rendered as distant scenery
 * in biome colors; heights are exaggerated to read at person scale.
 */
function LandscapeBackdrop({
  lat,
  lon,
  seed,
  innerRadius,
  bank,
  bounds,
  ground,
}: {
  lat: number
  lon: number
  seed: number
  innerRadius: number
  bank: PlaceRiverBank | null
  /** The walkable bounds: where the drawn disc is pushed out (downstream of a
   *  bank, work-order 1237) the rim moves out with it. */
  bounds: PlaceBounds
  /** The walkable disc's open-land terms, taken on at the seam (point 428). */
  ground: GroundSurface
}) {
  const geometry = useMemo(() => {
    const centerH = sampleTerrain(lat, lon, seed).height
    const positions: number[] = []
    const colors: number[] = []
    const water: number[] = []
    const seam: number[] = []
    const indices: number[] = []
    // Each column's rim follows the drawn disc at its own bearing: tucked under
    // the plate and feathered up to it at the plate's edge, wherever that is.
    const rims = Array.from({ length: BACKDROP_SEGS }, (_, si) =>
      innerRadius + groundDiscShift(bounds, (si / BACKDROP_SEGS) * Math.PI * 2))
    // The settlement's own river, carried on where the map's lies further out
    // (work-order 1250): map land there lay on the drawn water as a band.
    const riverFill = backdropRiverFill(bank, mapWaterAt(lat, lon, seed), drawnRiverAlong(bounds))
    for (let ri = 0; ri < BACKDROP_RINGS; ri++) {
      for (let si = 0; si < BACKDROP_SEGS; si++) {
        const a = (si / BACKDROP_SEGS) * Math.PI * 2
        const r0 = rims[si]
        // Logarithmic ring spacing with a ring pinned on the ground-disc edge.
        const r = backdropRingRadius(ri, r0)
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        const smp = sampleTerrain(lat - z * BACKDROP_SCALE, lon + x * BACKDROP_SCALE, seed)
        // ONE shape formula (backdrop.ts): the rim tucks under the ground disc
        // and feathers up to its plane (point 236), a mountainous surround is
        // capped to a distant range, and the fall is clamped at that same plane
        // so the horizon can never tear open (point 381). Shared with
        // backdropHeightAt so mesh, sampler and silhouette footing agree.
        const river = riverFill(x, z)
        const surface = backdropSurfaceY(r, r0, (smp.height - centerH) * BACKDROP_HEIGHT)
        // The settlement's river lies just under the drawn water, never above it.
        const y = river ? Math.min(surface, BACKDROP_RIVER_Y) : surface
        positions.push(x, y, z)
        colors.push(smp.color[0], smp.color[1], smp.color[2])
        // River and lake water carries the ONE water appearance instead of the
        // rock shading (work-order 525) — the same source the drawn surface at
        // the bank reads, so the two meet with no seam at the plate's rim.
        water.push(smp.type === 'water' || river ? 1 : 0)
        // The walkable ground's own shading at the disc edge (point 428).
        seam.push(backdropSeamWeight(r, r0))
      }
    }
    for (let ri = 0; ri < BACKDROP_RINGS - 1; ri++) {
      for (let si = 0; si < BACKDROP_SEGS; si++) {
        const a = ri * BACKDROP_SEGS + si
        const b = ri * BACKDROP_SEGS + ((si + 1) % BACKDROP_SEGS)
        const c = a + BACKDROP_SEGS
        const d = b + BACKDROP_SEGS
        indices.push(a, c, b, b, c, d)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3))
    geo.setAttribute('waterMask', new THREE.BufferAttribute(new Float32Array(water), 1))
    geo.setAttribute('seam', new THREE.BufferAttribute(new Float32Array(seam), 1))
    geo.setIndex(indices)
    // Smooth interpolated vertex normals — the backdrop ridge must never
    // shade as hard flat facets (createBackdropMaterial keeps flat shading off)
    // — and the tucked rim kept out of the edge ring's normal (point 428).
    computeBackdropNormals(geo, BACKDROP_SEGS)
    return geo
  }, [lat, lon, seed, innerRadius, bounds, bank])
  const waterOctaves = useUi(effectiveWaterDetailOctaves)
  const backdrop = useMemo(() => createBackdropMaterial(waterOctaves, ground), [waterOctaves, ground])
  const material = backdrop.material
  // The bank frame the panorama measures its water in — a uniform, not a build
  // constant, so walking into another settlement never re-links the shader.
  useEffect(() => {
    backdrop.flow.value.set(bank?.fx ?? 0, bank?.fz ?? 1, bank?.nx ?? 1, bank?.nz ?? 0)
    backdrop.waterline.value = bank?.distance ?? 0
  }, [backdrop, bank])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  // Dev hook for the headless verification (CLAUDE.md §7.2). Reports the vertex
  // count and the steepest elevation angle any backdrop vertex subtends from the
  // eye-height camera at the centre — bounded so mountains never loom overhead.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const pos = geometry.attributes.position
    let maxElevationDeg = 0
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const horiz = Math.hypot(x, z) || 1
      const deg = (Math.atan2(y - EYE_HEIGHT, horiz) * 180) / Math.PI
      if (deg > maxElevationDeg) maxElevationDeg = deg
    }
    const w = window as unknown as Record<string, unknown>
    w.__placeBackdrop = pos.count
    w.__placeBackdropInfo = { count: pos.count, maxElevationDeg }
    return () => {
      delete w.__placeBackdrop
      delete w.__placeBackdropInfo
    }
  }, [geometry])

  // Named so the §7.2 ray probe can tell the three horizon surfaces apart
  // (point 381): walkable disc, geometry backdrop, captured band.
  return <mesh name="landscape-backdrop" geometry={geometry} material={material} receiveShadow />
}

// --- The river the settlement stands on (work-order 482) ----------------------

/** This frame's wetness at the settlement, as the place scene computed it — read
 *  by the river's dev hook to report the drift speed (frame scratch). */
const placeWetnessNow = { value: 0 }

/**
 * The bank, the water and the foam riding it — real geometry on the
 * settlement's own ground, on the side the bird's-eye view puts the river
 * (`riverBank.ts` derives both from the one course).
 *
 * The foam patches are the reading that makes the current LEGIBLE and, being
 * real positions rather than a shader effect, the one a verification can
 * measure: their drift is the phase advanced by the frame time, so what the
 * player sees moving downstream is exactly what a check can prove moves
 * downstream.
 */
function PlaceRiver({
  bank,
  bounds,
  discEdge,
  groundMaterial,
}: {
  bank: PlaceRiverBank
  /** The settlement's walkable bounds, which the downstream reach is read from. */
  bounds: PlaceBounds
  discEdge: number
  groundMaterial: THREE.Material
}) {
  const segments = useUi(effectivePlaceRiverSegments)
  const flotsamCount = useUi(effectivePlaceRiverFlotsam)
  const waterOctaves = useUi(effectiveWaterDetailOctaves)
  const water = useMemo(() => createPlaceRiverMaterial(waterOctaves), [waterOctaves])
  // The shore runs on, upstream and downstream alike, as far as the widened
  // lobe's shifted disc does (work-order 1237, symmetric since 1245), and the
  // water with it.
  const reach = useMemo(() => bankDrawnReach(bounds, discEdge), [bounds, discEdge])
  const surface = useMemo(
    () => buildRiverSurfaceGeometry(bank, Math.max(RIVER_HALF_LENGTH, reach.up), segments, Math.max(RIVER_HALF_LENGTH, reach.down)),
    [bank, segments, reach],
  )
  const shore = useMemo(() => buildBankShoreGeometry(bank, reach.up, reach.down), [bank, reach])
  // The opaque underside of the transparent water (work-order 1250).
  const floor = useMemo(
    () => buildRiverFloorGeometry(bank, Math.max(RIVER_HALF_LENGTH, reach.up), Math.max(RIVER_HALF_LENGTH, reach.down)),
    [bank, reach],
  )
  const flecks = useMemo(() => buildRiverFlecks(flotsamCount), [flotsamCount])
  // One instanced mesh per kind; `slots[i]` is item i's instance in its kind's.
  const byKind = useMemo(() => {
    const counts: Record<FlotsamKind, number> = { foam: 0, leaf: 0, grass: 0, twig: 0 }
    const slots = flecks.map((f) => counts[f.kind]++)
    return { counts, slots }
  }, [flecks])
  const foamGeometry = useMemo(() => buildFoamPatchGeometry(), [])
  const debrisGeometry = useMemo(
    () => ({ leaf: buildFlotsamGeometry('leaf'), grass: buildFlotsamGeometry('grass'), twig: buildFlotsamGeometry('twig') }),
    [],
  )
  // Module singletons like the water's, so they are never disposed here.
  const foamMaterial = createRiverFoamMaterial()
  const debrisMaterial = createFlotsamMaterial()
  useEffect(() => () => surface.dispose(), [surface])
  useEffect(() => () => shore.dispose(), [shore])
  useEffect(() => () => floor.dispose(), [floor])
  useEffect(() => () => foamGeometry.dispose(), [foamGeometry])
  useEffect(() => () => Object.values(debrisGeometry).forEach((g) => g.dispose()), [debrisGeometry])

  const meshRefs = useRef<Partial<Record<FlotsamKind, THREE.InstancedMesh | null>>>({})
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const positions = useRef<Array<{ kind: FlotsamKind; x: number; y: number; z: number }>>([])
  // The phase the flotsam was last placed at (dev hook: must equal `drift`).
  const positionsDrift = useRef(0)

  // Each item takes a tone of its kind, by index — set once per item set.
  useLayoutEffect(() => {
    const tint = new THREE.Color()
    flecks.forEach((f, i) => {
      if (f.kind === 'foam') return
      const mesh = meshRefs.current[f.kind]
      if (!mesh) return
      const tones = FLOTSAM_TONES[f.kind]
      mesh.setColorAt(byKind.slots[i], tint.set(tones[i % tones.length]))
    })
    for (const k of FLOTSAM_KINDS) {
      const mesh = meshRefs.current[k]
      if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }, [flecks, byKind])

  usePlaceFrame('place-settlement', () => {
    // The ONE drift phase the water's shader reads too (advanced once per frame
    // by the place scene), so flotsam and pattern cannot run apart.
    const phase = riverDrift.value
    const heading = Math.atan2(bank.fx, bank.fz)
    const now: Array<{ kind: FlotsamKind; x: number; y: number; z: number }> = []
    for (let i = 0; i < flecks.length; i++) {
      const f = flecks[i]
      const p = fleckPosition(bank, f, phase)
      now.push({ kind: f.kind, ...p })
      const mesh = meshRefs.current[f.kind]
      if (!mesh) continue
      dummy.position.set(p.x, p.y, p.z)
      // Foam lies drawn out along the current; debris turns slowly as it rides.
      dummy.rotation.y = f.kind === 'foam' ? heading : heading + f.yaw0 + f.spin * phase
      const [sx, sy, sz] = flotsamScale(f.kind, f.size)
      dummy.scale.set(sx, sy, sz)
      dummy.updateMatrix()
      mesh.setMatrixAt(byKind.slots[i], dummy.matrix)
    }
    positions.current = now
    positionsDrift.current = phase
    for (const k of FLOTSAM_KINDS) {
      const mesh = meshRefs.current[k]
      if (mesh) mesh.instanceMatrix.needsUpdate = true
    }
  })

  // Dev hook for the headless verification (CLAUDE.md §7.2): where the water
  // is, which way it runs, where its flotsam (foam, leaves, grass, twigs)
  // floats right now, and the drift phase that carries it.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeRiver = () => ({
      riverId: bank.riverId,
      normal: { x: bank.nx, z: bank.nz },
      downstream: { x: bank.fx, z: bank.fz },
      distance: bank.distance,
      /** How far past the waterline the drawn surface runs (m) — where it hands
       *  over to the §2.5 panorama's water along the bank. */
      reach: RIVER_REACH,
      walkEdge: bank.walkEdge,
      bank: bank.bank,
      upstream: bank.upstream,
      downstream_point: bank.downstream,
      flecks: positions.current.map((p) => ({ ...p })),
      /** The shared drift phase (m) and the speed it advances at right now. */
      drift: riverDrift.value,
      /** The phase the flecks above were placed at — equal to `drift` once the
       *  frame's flotsam has run. */
      flecksDrift: positionsDrift.current,
      driftSpeed: riverDriftSpeed(placeWetnessNow.value),
    })
    return () => {
      delete w.__placeRiver
    }
  }, [bank])

  return (
    <>
      <mesh name="place-river-shore" geometry={shore} material={groundMaterial} receiveShadow />
      <mesh name="place-river-floor" geometry={floor} material={groundMaterial} />
      <mesh name="place-river" geometry={surface} material={water} />
      <instancedMesh
        name="place-river-foam"
        ref={(m: THREE.InstancedMesh | null) => { meshRefs.current.foam = m }}
        args={[foamGeometry, foamMaterial, Math.max(1, byKind.counts.foam)]}
        count={byKind.counts.foam}
        frustumCulled={false}
      />
      {(['leaf', 'grass', 'twig'] as const).map((k) => (
        <instancedMesh
          key={`${k}-${byKind.counts[k]}`}
          name={`place-river-${k}`}
          ref={(m: THREE.InstancedMesh | null) => { meshRefs.current[k] = m }}
          args={[debrisGeometry[k], debrisMaterial, Math.max(1, byKind.counts[k])]}
          count={byKind.counts[k]}
          frustumCulled={false}
        />
      ))}
    </>
  )
}

// --- Giza monument site (design.md §4.4, point 273) ---------------------------

/**
 * The three great pyramids at the walkable Giza site, as giant collidable
 * masses the traveller walks around (the collision comes from gizaSite.ts;
 * this is the visible geometry). One merged, vertex-colored mesh carrying the
 * ~1890 casing cues — Khufu's blunt top, Khafre's pale cap, Menkaure's granite
 * skirt. The Sphinx is its own mesh below.
 */
function GizaMonuments() {
  const geometry = useMemo(() => buildGizaSiteMonuments(), [])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

/**
 * The Great Sphinx at the walkable site (design.md §4.4, docs/giza-1890.md
 * §1.3): the shared definition at the level the quality preset picks
 * (`sphinxSiteDetail` — the named reduced mesh on low), buried to the
 * shoulders in its drift, under the TSL material that bands the limestone
 * courses and the nemes stripes. Its collider is the same definition's
 * footprint (gizaSite.ts).
 */
function GizaSphinx() {
  const detail = useUi(effectiveSphinxSiteDetail)
  const geometry = useMemo(() => buildGizaSiteSphinx(detail), [detail])
  const material = useMemo(() => createSphinxSiteMaterial(), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    geometry.computeBoundingBox()
    const bb = geometry.boundingBox
    w.__placeMonuments = {
      pyramids: GIZA_PYRAMIDS.length,
      // Each pyramid's drawn half-extent and apex, for the scale stagings.
      pyramidSites: GIZA_PYRAMIDS.map((p) => ({ id: p.id, x: p.x, z: p.z, foot: pyramidMassFootprint(p), apex: p.ground + p.standing * p.height })),
      sphinxDetail: detail,
      sphinx: { x: GIZA_SPHINX.x, z: GIZA_SPHINX.z, length: GIZA_SPHINX.length },
      sphinxTriangles: geometry.index ? geometry.index.count / 3 : 0,
      // The drift's foot runs below the ground, so the mesh reaches under it.
      sphinxBuried: bb ? bb.min.y < 0 : false,
      maxY: bb ? bb.max.y : 0,
    }
    return () => {
      delete w.__placeMonuments
    }
  }, [geometry, detail])
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

/** A standing donkey (the donkey-boys' mounts): smaller, grey, long ears. */
function Donkey() {
  const grey = '#9c968c'
  return (
    <group>
      <mesh position={[0, 0.78, 0]} castShadow>
        <boxGeometry args={[0.95, 0.42, 0.4]} />
        <meshStandardMaterial color={grey} roughness={0.95} />
      </mesh>
      <mesh position={[0.5, 1.0, 0]} rotation={[0, 0, -0.6]} castShadow>
        <cylinderGeometry args={[0.09, 0.12, 0.55, 7]} />
        <meshStandardMaterial color={grey} roughness={0.95} />
      </mesh>
      <mesh position={[0.66, 1.24, 0]} castShadow>
        <boxGeometry args={[0.28, 0.2, 0.18]} />
        <meshStandardMaterial color={grey} roughness={0.95} />
      </mesh>
      {[-0.09, 0.09].map((ez) => (
        <mesh key={ez} position={[0.6, 1.42, ez]} rotation={[0, 0, 0.2]} castShadow>
          <coneGeometry args={[0.05, 0.22, 5]} />
          <meshStandardMaterial color={grey} roughness={0.95} />
        </mesh>
      ))}
      {(
        [
          [0.35, 0.16],
          [0.35, -0.16],
          [-0.35, 0.16],
          [-0.35, -0.16],
        ] as const
      ).map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.32, lz]} castShadow>
          <cylinderGeometry args={[0.06, 0.05, 0.66, 6]} />
          <meshStandardMaterial color="#6f6a61" roughness={0.95} />
        </mesh>
      ))}
    </group>
  )
}

/**
 * The sparse Thomas-Cook-era ambient life at the Giza plateau (docs/
 * giza-1890.md §4): a handful of robed guides/dragomen, a Bedouin cameleer,
 * a donkey-boy, a few 1890s tourists, and their camels and donkeys — no throng.
 * They start on the layout's validated ambient anchors (free of the
 * monuments), paired with GIZA_AMBIENT's roles, and go about their business
 * (gizaActivity.ts): guides walk their tourists between monument viewpoints,
 * the cameleer leads and tends his camel, the donkey-boy walks his donkey. The
 * villagers' Figure strides from its own movement (figureWalk); no mechanics.
 */
function GizaAmbient({ anchors, placeId }: { placeId: string; anchors: Array<{ x: number; z: number; role: GizaAmbientRole; sex?: 'female' | 'male'; dragoman?: boolean }> }) {
  const groundHeight = usePlaceGround()
  const refs = useRef<Array<THREE.Group | null>>([])
  const activity = usePlaceVisitMemo<GizaActivity>(startGizaActivity, [])
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    // Dev: the live poses, for the proof frames that stage the figures.
    const w = window as unknown as Record<string, unknown>
    w.__gizaActivity = () => activity.poses.map((p, i) => ({ ...p, role: GIZA_AMBIENT[i]?.role }))
    return () => {
      delete w.__gizaActivity
    }
  }, [activity])
  // The plateau's people wear their cast's dress on the villagers' body
  // (docs/giza-1890.md §4.1); null on the low preset, which keeps the
  // primitive figure. One look per cast, read once per visit.
  const looks = {
    egyptian: useFigureLook(placeId, GIZA_PALETTE, 'egyptian'),
    dragoman: useFigureLook(placeId, GIZA_PALETTE, 'dragoman'),
    bedouin: useFigureLook(placeId, GIZA_PALETTE, 'bedouin'),
    european: useFigureLook(placeId, GIZA_PALETTE, 'european'),
    expedition: null,
  }
  const limbSegments = useUi(effectiveFigureLimbSegments)
  usePlaceFrame('place-settlement', (_, delta) => {
    const state = activity
    // The dev life freeze holds them like every inhabitant (lifeFreeze.ts).
    // The routine consumes the elapsed time in fixed substeps, bounded like
    // the figure's own stride measure (maxFrame), so a hitch is no sprint.
    if (!isLifeFrozen()) stepGizaActivity(state, Math.min(delta, GIZA_ACTIVITY.maxFrame))
    anchors.forEach((a, i) => {
      const g = refs.current[i]
      const p = state.poses[i]
      if (!g || !p) return
      g.position.set(p.x, groundHeight(p.x, p.z), p.z)
      // A person faces +z at yaw 0; the camel and donkey models face +x.
      g.rotation.y = isGizaPerson(a.role) ? p.yaw : p.yaw - Math.PI / 2
    })
  })
  const figureFor = (a: { role: GizaAmbientRole; sex?: 'female' | 'male'; dragoman?: boolean }, i: number) => {
    // The swept dromedary (Camel.tsx); the index staggers each camel's idle.
    if (a.role === 'camel') return <Camel phase={i * 1.7} />
    if (a.role === 'donkey') return <Donkey />
    if (!isGizaPerson(a.role)) return null
    const spec = gizaFigure(a.role, a.sex, a.dragoman)
    const hat =
      spec.hat === 'sunHelmet' ? (
        <SunHelmet colour={GIZA_CAST.sunHelmet} />
      ) : spec.hat === 'ladyHat' ? (
        <LadyHat colour={GIZA_CAST.ladyHat} band={GIZA_CAST.ladyHatBand} />
      ) : undefined
    // The villagers' own Figure at their stature: named under Ctrl by its role.
    return (
      <FigureLookContext.Provider value={looks[spec.cast]}>
        <Figure benchmarkId={`giza/${i}`} cloth={spec.cloth} skin={spec.skin} sex={spec.sex} age={spec.age} role={a.role} headProp={hat} />
      </FigureLookContext.Provider>
    )
  }
  return (
    <LimbDetailContext.Provider value={limbSegments}>
      {anchors.map((a, i) => (
        <group
          key={i}
          position={[a.x, 0, a.z]}
          ref={(el) => {
            refs.current[i] = el
          }}
          // The mounts name themselves under Ctrl like any other inhabitant
          // (design.md §17.8); a person's Figure carries its own mark.
          userData={isGizaPerson(a.role) ? undefined : markActor({ kind: a.role, height: a.role === 'camel' ? 2.4 : 2.0 })}
        >
          {figureFor(a, i)}
        </group>
      ))}
    </LimbDetailContext.Provider>
  )
}

/** The plateau's cloth palette: the cast's own colours (no rank among them). */
const GIZA_PALETTE: readonly string[] = [GIZA_CAST.guideGown, GIZA_CAST.cameleerGown, GIZA_CAST.donkeyboyGown, GIZA_CAST.touristSuit, GIZA_CAST.touristGown]

// --- Scene --------------------------------------------------------------------

/** Everything the two settlement keys can mean where the player stands
 *  (work-order points 691/1139). */
type UseAction =
  | { kind: 'interactive'; interactive: Interactive }
  | { kind: 'speech'; label: SpeechLabel }
  | { kind: 'chief'; target: ChiefTarget; action: ChiefAction }

/**
 * ONE candidate list for both settlement keys (work-order point 691): the
 * functional doors and the utterance over the nearest speaker's head, each with
 * its own reach, all measured on the ground plane in place units against the
 * LIVE player position, plus the drummer and the standing chief while the key
 * means something at them. `pickForKeyPress` (useKeyTarget) splits it along the
 * key that acts on each kind (point 1139) and decides which candidate THAT key
 * means — so a key's highlight, its hint and what it does can never describe
 * three different things.
 */
function settlementUseCandidates(layout: PlaceLayout | null, x: number, z: number): UseCandidate<UseAction>[] {
  const game = useGame.getState()
  const phase = chiefWalkState().phase
  const out: UseCandidate<UseAction>[] = doorCandidates(layout, x, z)
    // The chief's own door leaves the list while he is out of it: the key there
    // does nothing then, and a prompt for a key that does nothing is a lie.
    .filter((c) => c.payload.type !== 'chief' || nextChiefAction('hut', game, phase) !== 'none')
    .map((c) => ({
      key: c.key,
      distance: c.distance,
      range: c.range,
      payload: { kind: 'interactive', interactive: c.payload },
    }))
  // The two men the message goes through (design.md §13.4). Each joins the list
  // only while the key really means something at him, so a candidate the player
  // is offered is always a candidate that answers.
  const reach = balance.communication.chiefTalkReach
  const men: Array<[ChiefTarget, number, number]> = [
    ['drummer', VILLAGE_SPOTS.drummer[0], VILLAGE_SPOTS.drummer[1]],
  ]
  if (chiefStandingPosition.active) {
    men.push(['chief', chiefStandingPosition.x, chiefStandingPosition.z])
  }
  for (const [target, mx, mz] of men) {
    const action = nextChiefAction(target, game, phase)
    if (action === 'none') continue
    out.push({
      key: `chief:${target}`,
      distance: Math.hypot(x - mx, z - mz),
      range: reach,
      payload: { kind: 'chief', target, action },
    })
  }
  const speech = speechUseCandidate()
  if (speech) {
    out.push({
      key: speech.key,
      distance: speech.distance,
      range: speech.range,
      payload: { kind: 'speech', label: speech.payload },
    })
  }
  return out
}

/** What the bottom prompt calls the key at the chief or at his drummer. */
function chiefPromptLabel(strings: ReturnType<typeof getStrings>, action: ChiefAction): string {
  switch (action) {
    case 'send-message':
      return currentDrumMessage(useGame.getState()) === 'answer'
        ? strings.labels.repeatDrumAnswer
        : useGame.getState().drumMessageHeard.errand
        ? strings.labels.repeatDrumMessage
        : strings.labels.askForDrumMessage
    case 'call-back':
      return strings.labels.callChiefBack
    case 'name-chief':
      return strings.labels.askDrummer
    default:
      return strings.labels.speakToChief
  }
}

export function PlaceScene({ placeId, seed }: { placeId: string; seed: number }) {
  const { active, day } = usePlaceVisitScope()
  const place = placeById(placeId)
  const sun = useSceneSun(place.lat, active ? undefined : day)
  const camera = useThree((s) => s.camera)
  const r3fScene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const group = usePlaceRenderGroup()
  const release = useMemo(() => new PlaceReleaseTracker(() => r3fScene), [r3fScene])
  usePlaceFrame('place-settlement', () => release.frame())
  useLayoutEffect(() => {
    if (active) return release.attach(gl)
    const detached = group?.current
    if (import.meta.env.DEV && detached) {
      return registerDetachedPlace(gl, () => release.residentResources(gl, detached))
    }
  }, [active, group, release, gl])
  // A return to travel suspends draw tracking. Eviction releases everything
  // this place drew, including draws from earlier visits to the same slot.
  useLayoutEffect(() => () => {
    release.leave()
    releaseFigureCaches()
    releaseRenderLists(gl)
    pruneDeadBindGroups(gl)
  }, [release, gl])
  const detail = useUi((s) => s.detailLevel)
  const figureCache = usePlaceFigureCache(JSON.stringify([placeId, seed, detail]))
  const orientationGiven = useGame((s) => s.orientationGiven)
  const chiefOutside = useGame((s) => s.chiefOutside)
  const setPrompt = useUi((s) => s.setPrompt)
  const setDialog = useUi((s) => s.setDialog)
  const [digProgress, setDigProgress] = useState<readonly DigSiteProgress[]>(() =>
    placeId ? useGame.getState().villageDigProgress[placeId] ?? [] : [])

  // The camera is shared across scenes: the travel view widens its near plane
  // in the debug zoom range (depth precision at continental distances), and a
  // first-person scene inheriting near=4 clips every wall the player
  // approaches. Own the near plane here.
  // The value is shared with `roofClearance`, which sizes the head clearance
  // under a roof from exactly this near plane (work-order 349).
  usePlaceVisitEffect(() => {
    if (camera.near !== PLACE_CAMERA_NEAR) {
      camera.near = PLACE_CAMERA_NEAR
      camera.updateProjectionMatrix()
    }
  }, [camera])

  // Rebuilt when a balance value changes too: the river bank's wade limit is
  // calibratable (`balance.bankWadeDepth`, work-order 584), and the debug menu is
  // the tool it is calibrated with — so the walkable region has to follow it
  // while the game runs. The build is pure in (placeId, seed) otherwise, so a
  // rebuild returns the same settlement.
  const balanceVersion = useGame((s) => s.balanceVersion)
  const layout = useMemo(
    () => placeId ? layoutForVisit(placeId, seed, balanceVersion) : null,
    [placeId, seed, balanceVersion],
  )
  const buildings = useMemo(() => layout?.interactives.map((it) => it.pos) ?? [], [layout])
  const homes = useMemo(() => layout?.dwellings
    .filter((d) => d.kind === 'hut' || d.kind === 'box')
    .map((d) => ({ x: d.x, z: d.z, door: d.door })) ?? [], [layout])
  // Neighbours within sight on the horizon (design.md §2.5) and the arcs they
  // keep clear of drifting wildlife.
  const horizonNeighbours = useHorizonNeighbours(place, seed, layout)
  const neighbourSpans = useMemo(
    () => neighbourExclusionSpans(horizonNeighbours.map((n) => n.seat), balance.panoramaWildlife.landmarkMarginDeg),
    [horizonNeighbours],
  )
  const ground = useMemo<PlaceGround>(() => ({
    bank: layout?.bank ?? null,
    sites: layout?.digSites ?? [],
    progress: placeId ? useGame.getState().villageDigProgress[placeId] ?? [] : [],
    rocks: layout?.rocks ?? [],
  }), [layout, placeId])
  const shownProgress = useRef(ground.progress)
  useEffect(() => {
    shownProgress.current = ground.progress
    setDigProgress(ground.progress)
  }, [ground])
  const onDigProgress = useCallback((progress: readonly DigSiteProgress[]) => {
    ground.progress = progress
    // Feet read live growth every frame; durable state and meshes advance on
    // strikes or completion, without waking the whole store during each stroke.
    if (!progress.some((p, i) => p.strikes !== (shownProgress.current[i]?.strikes ?? 0)
      || !!p.completed !== !!shownProgress.current[i]?.completed)) return
    if (placeId && useGame.getState().seed === seed && useGame.getState().placeId === placeId) {
      useGame.getState().recordVillageDig(placeId, progress)
    }
    shownProgress.current = progress
    setDigProgress(progress)
  }, [ground, placeId, seed])
  // The settlement edge on the ground (design.md §2.6, point 352/488): the band
  // is pointed at the boundary the leave check reads, sampled over the full
  // turn — it never carries a radius of its own.
  const boundaryLut = useMemo(() => layout && buildBoundaryLut(layout), [layout])
  usePlaceVisitEffect(() => {
    if (!boundaryLut) return
    setEdgeBandBoundary(boundaryLut)
    return clearEdgeBand
  }, [boundaryLut])
  // The drawn ground: the walkable plate, cut off at the top of the river bank
  // where the settlement has one (work-order 482) — read from the same module
  // the boundary comes from, so the ground can never end short of where the
  // player may walk.
  const groundPlate = useMemo(() => {
    if (!layout) return null
    const edge = layout.radius + GROUND_DISC_OVERHANG
    return buildGroundPlateGeometry(layout, edge, groundDiscSegments(edge))
  }, [layout])
  useEffect(() => {
    if (!groundPlate) return
    return () => groundPlate.dispose()
  }, [groundPlate])
  const isPort = place?.kind === 'port'
  const isMonument = place?.kind === 'monument'
  const isGiza = place?.id === 'giza'
  const isVillage = place?.kind === 'village'
  // The monument plateau takes the port's sandy treatment — sky, light, flora
  // and scatter (design.md §4.4) — not a village's; its ground material stays
  // its own desert sand (usePlaceMaterials).
  const sandy = isPort || isMonument
  const style = REGION_PLACE_STYLES[place?.region ?? 'west']
  // Sheltered ground stays less wet: the cover of the roofs (eaves included) and
  // tree crowns is baked ONCE per layout into the ground's shelter mask — they
  // never move — and the ground material reads it at one texture lookup.
  const shelter = useMemo(() => {
    if (!layout || !place) return null
    const shelters = placeShelters(
      layout,
      style,
      place.kind,
      fireHasCookShelter(place.peopleId),
      sandy ? REGION_PLACE_STYLES.north : style,
    )
    return bakeShelterMask(shelters.roofs, shelters.crowns, layout.radius + GROUND_DISC_OVERHANG, SHELTER_MASK_SIZE, balance.rain)
  }, [layout, place, style, sandy])
  usePlaceVisitEffect(() => {
    if (!shelter) return
    setShelterMask(shelter)
    return clearShelterMask
  }, [shelter])
  // The settlement's cold-weather dress (§19.13). Shared with PlaceLife so the
  // chief and the villagers dress for the same season.
  const dress = useColdCloaks(placeId, style.cloth)
  // The warming-fire season (point 142): the village fire burns harder when
  // the place's own season is cold or dust-chilled — the same drivers the
  // dress reads, and read once per visit for the same reason.
  const fireBlaze = useMemo(() => {
    if (!placeId) return 1
    const place = placeById(placeId)
    const visitDay = day ?? useGame.getState().day
    const el = elevationAt(place.lat, place.lon)
    const chill = Math.max(
      coldnessAt(visitDay, place.lat, place.lon, START_YEAR, el),
      harmattanAt(visitDay, place.lat, place.lon, START_YEAR),
      karifAt(visitDay, place.lat, place.lon, START_YEAR, el),
    )
    return 1 + 0.5 * Math.min(1, chill)
  }, [placeId, day])
  // The market's season (point 142, §3.1): the stalls' food goods thin in the
  // hungry season — which for the Sahel farmers is the RAINS.
  const marketPlenty = useMemo(() => {
    if (!placeId) return 1
    const place = placeById(placeId)
    if (!place.peopleId) return 1
    return marketPlentyAt(place.peopleId, day ?? useGame.getState().day, START_YEAR)
  }, [placeId, day])
  const pathTex = usePathTexture(layout?.paths ?? null)
  const mats = usePlaceMaterials(sandy, isMonument, style, pathTex)
  const floraGeos = useMemo<Record<FloraSpecies, THREE.BufferGeometry>>(
    () => ({ palm: buildPalm(true), acacia: buildAcacia(), jungle: buildJungleTree(), bush: buildBush() }),
    [],
  )
  const floraMaterial = useMemo(() => {
    // A node material so the settlement's trees and bushes follow the season
    // (design.md §19.13, point 143), with the same tint the travel flora uses.
    const m = new THREE.MeshStandardNodeMaterial()
    m.vertexColors = true
    m.roughness = 0.9
    // Same brightness lift as the travel flora (point 206): without it the
    // settlement trees read as near-black silhouettes at eye height too.
    m.colorNode = seasonTintNode(vertexColor().rgb).mul(FLORA_COLOR_LIFT)
    m.positionNode = seasonFoliagePosition() // baked attribute, point 144 retry
    return m
  }, [])

  // yaw 0 faces -Z (toward the place center from the southern spawn point);
  // pitch 0 is the horizon (design.md §17.5, point 392: + looks up).
  const player = useRef({ x: 0, z: 18, yaw: 0, pitch: 0 })
  // Walk feel (design.md §2, point 97): body-relative eased velocity (which
  // the movement integrates), the step-phase accumulator and the smoothed
  // camera roll.
  const walk = useRef({ velF: 0, velS: 0, phase: 0, roll: 0 })
  /** Stall watch (work-order 604): holding a movement key without getting
   *  anywhere raises the hint that names the escape key — it never frees him. */
  const stall = useRef(newStallState(0, 0))
  const sunRef = useRef<THREE.DirectionalLight>(null)
  const shadowsEnabled = useUi(effectiveShadows)
  // Live check (enrichments --section=solar-sun): the light that casts the
  // settlement's shadows, compared against the dome's sun at eye height.
  usePlaceVisitEffect(() => {
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__sunLight = sunRef.current
  }, [shadowsEnabled])
  const hemiRef = useRef<THREE.HemisphereLight>(null)
  /** This frame's season wetness at the settlement, for the dev hook. */
  const placeWetness = useRef(0)
  /** Accumulated ground soak (point 225): rises while it rains, decays when dry. */
  const placeGroundWet = useRef(0)
  // The yard fire put out by rain where the people keep the hearth indoors
  // (design.md §19.10, point 348): React state, flipped only when the decision
  // changes, so the fire's vignette can move indoors and come back.
  const [yardFireIsOut, setYardFireIsOut] = useState(false)
  const yardFireOutRef = useRef(false)
  /** Lightning flash (0..1) and its strike scheduler at the settlement (point 166).
   *  The dimmed light BASE is tracked separately from the flash so the additive
   *  burst is not amplified by the slow season lerp. */
  const placeFlash = useRef(0)
  const placeStrike = useRef<StrikeSchedulerState>({ nextAt: 0, count: 0, lastOpenAt: 0 })
  const placeSunBase = useRef(PLACE_SUN_INTENSITY)
  const placeHemiBase = useRef(PLACE_HEMI_INTENSITY)
  // Leaving the settlement hands the eye adaptation back its dry key.
  usePlaceVisitEffect(() => () => {
    rainSunDampNow.value = 1
    setAmbienceFire(Infinity)
  }, [])
  /** The rain's eased fog-range multiplier (rainLight.ts), 1 when dry. */
  const placeFogRange = useRef(1)
  const sky = sandy ? PORT_SKY : VILLAGE_SKY
  usePlaceAtmosphere(r3fScene, sky.horizon, PLACE_FOG_NEAR, PLACE_FOG_FAR)
  usePlaceVisitEffect(() => {
    placeFogRange.current = 1
    placeWetness.current = 0
    placeGroundWet.current = 0
    placeFlash.current = 0
    placeStrike.current = { nextAt: 0, count: 0, lastOpenAt: 0 }
    placeSunBase.current = PLACE_SUN_INTENSITY
    placeHemiBase.current = PLACE_HEMI_INTENSITY
    yardFireOutRef.current = false
    setYardFireIsOut(false)
  }, [])
  // The graphics level (point 276) drives the sun shadow-map resolution (low
  // 1024 / medium 2048 / high 4096, and the half override halves it again) and
  // whether shadows cast at all; the campfire shadows (point 289) are likewise
  // level-driven — all read derived so the player's own flags are untouched.
  const shadowSize = useUi(effectiveShadowResolution)
  const fireShadowsEnabled = useUi(effectiveFireShadows)
  useEffect(() => {
    const map = sunRef.current?.shadow.map
    if (map) {
      map.dispose()
      sunRef.current!.shadow.map = null as unknown as typeof map
    }
  }, [shadowSize])

  // Every entry spawns just inside the southern edge and reloads durable dig progress.
  usePlaceVisitEffect(() => {
    player.current = { x: layout?.spawnX ?? 0, z: layout?.spawnZ ?? PLACE_RADIUS - SPAWN_INSET, yaw: 0, pitch: 0 }
    walk.current = { velF: 0, velS: 0, phase: 0, roll: 0 }
    stall.current = newStallState(player.current.x, player.current.z)
    keyPicks.current = NO_KEY_PICKS
    const savedProgress = useGame.getState().villageDigProgress[placeId] ?? []
    ground.progress = savedProgress
    shownProgress.current = savedProgress
    setDigProgress(savedProgress)
    // Seed the shared position for the town-plan map marker (point 89).
    placePlayerPosition.x = player.current.x
    placePlayerPosition.z = player.current.z
    placePlayerPosition.active = true
    return () => {
      placePlayerPosition.active = false
    }
  }, [placeId])

  // Dev-only hooks for the headless Playwright verification (CLAUDE.md §7.2).
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placePlayer = player.current
    w.__placeLayout = layout
    // The walkable boundary per bearing (`atan2(z, x)`), read from the one
    // source: it is no circle, so a suite aiming at the edge must not use
    // `radius` (work-order 1252).
    w.__placeBoundaryRadius = (angle: number) => (layout ? placeBoundaryRadius(layout, angle) : null)
    // WHERE TO STAND TO PHOTOGRAPH BOTH PLAY ROCKS. Handed over rather than
    // transcribed into the suite: the collision suite used to place its camera
    // on the stretch's own axis, which puts the far rock exactly behind the near
    // one, and its shutter then gated the near one alone (GPT-5.6 Sol, first
    // cross-vendor round, D3). One description of the stand, read by the suite
    // and by `bankStage.test.ts` alike.
    w.__bankStageView = () => (layout?.playRocks ? bankPlayRocksView(layout.playRocks) : null)
    // The village's fixed life stations, handed over rather than transcribed
    // into a suite: the drummer's spot is where the chief's whole errand ends.
    w.__placeSpots = VILLAGE_SPOTS
    // Send the chief home the way a settlement entered does (design.md §13.4).
    // Handed over rather than transcribed: the coarse store flag is only half
    // the state, and a suite that clears it alone leaves the walk stranded
    // beside the drummer, where the hut key answers with nothing.
    w.__chiefHome = () => {
      resetChiefWalk()
      useGame.setState({ chiefOutside: {} })
    }
    w.__placeColliders = layout?.colliders
    w.__placeCamera = camera
    w.__placeScene = r3fScene
    // Ray probe for the §2.5 silhouette gate: what surface does the frame
    // actually draw at a world point, and how far away is it? Excludes the
    // silhouettes themselves so a float reports the surface BEHIND them.
    // `from` replaces the camera as the ray origin (a straight-down probe of a
    // point the camera's sight line cannot reach).
    w.__placeRayHit = (x: number, y: number, z: number, from?: [number, number, number]) => {
      const target = new THREE.Vector3(x, y, z)
      const origin = from ? new THREE.Vector3(...from) : camera.position.clone()
      const dir = target.clone().sub(origin).normalize()
      const rc = new THREE.Raycaster(origin, dir, 0.1, 4000)
      const hits = rc.intersectObject(r3fScene, true)
      // The raycaster also strikes meshes under a hidden group (the stowed paddle,
      // work-order 1448), so a surface counts only when it and its ancestors show.
      const hit = hits.find((h) => h.object.name !== 'panorama-silhouette' && shownInScene(h.object))
      // Behind the transparent water: the first surface a sight line meets once
      // it has passed under the drawn river (work-order 1250) — null for none.
      const behind = hit?.object.name === 'place-river'
        ? hits.find((h) => h.distance > hit.distance && h.object.name !== 'place-river' && h.object.name !== 'place-river-foam' &&
          h.object.name !== 'panorama-silhouette' && shownInScene(h.object))
        : undefined
      // Whether the surface hit is drawn as WATER: the backdrop's own mask at
      // the hit face (work-order 1250 — map land lay on the river as a band).
      // Interpolated at the hit point within its face, as the GPU draws it.
      const geom = hit?.face ? (hit.object as THREE.Mesh).geometry : undefined
      const mask = geom?.getAttribute('waterMask')
      const pos = geom?.getAttribute('position')
      const vert = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, k: number) =>
        [at.getX(k), at.getY(k), at.getZ(k)] as const
      const local = hit && mask ? hit.object.worldToLocal(hit.point.clone()) : undefined
      const hitWater = !hit
        ? null
        : hit.object.name === 'place-river'
          ? 1
          : mask && pos && hit.face && local
            ? barycentricValue([local.x, local.y, local.z], vert(pos, hit.face.a), vert(pos, hit.face.b), vert(pos, hit.face.c),
              mask.getX(hit.face.a), mask.getX(hit.face.b), mask.getX(hit.face.c))
            : 0
      return {
        targetDistance: target.distanceTo(origin),
        hitDistance: hit ? hit.distance : null,
        hitName: hit ? hit.object.name || (hit.object as THREE.Mesh).geometry?.type || 'mesh' : null,
        // Which object, exactly: a check can ask whether the first surface
        // belongs to its subject instead of guessing from the distance.
        hitUuid: hit ? hit.object.uuid : null,
        hitWater,
        behindName: behind === undefined ? undefined : behind ? behind.object.name || 'mesh' : null,
        behindDistance: behind ? behind.distance : null,
      }
    }
    w.__placeSeason = () => ({
      wetness: placeWetness.current,
      sun: sunRef.current?.intensity ?? 0,
      hemi: hemiRef.current?.intensity ?? 0,
      // The eased intensities without the lightning flash on top.
      sunBase: placeSunBase.current,
      hemiBase: placeHemiBase.current,
      sky: skyOvercast(),
      rain: rainAmount(placeWetness.current, balance.season.weatherStrength),
      tint: SEASON_TINT_U.value,
      groundWet: placeGroundWet.current,
      fireBlaze,
      // The cook-fire's rain shelter (point 256): whether this village keeps its
      // fire under a cook-shelter canopy, and the resulting rain-damping factor.
      fireSheltered: fireShelterResponse(place?.peopleId, 0).sheltered,
      fireRainFactor: fireShelterResponse(place?.peopleId, rainAmount(placeWetness.current, balance.season.weatherStrength)).rainFactor,
      // Point 348: the indoor-hearth people's yard fire is out under rain.
      fireOut: yardFireOutRef.current,
      fire: VILLAGE_FIRE,
      // The rain's light damping (rainLight.ts) and the fog it closes in.
      rainLight: rainLightDamping(
        rainAmount(placeWetness.current, balance.season.weatherStrength),
        effectiveRainLightDamping(useUi.getState()),
      ),
      // The rendered fog's own distances, null when no fog is attached.
      fogNear: r3fScene.fog instanceof THREE.Fog ? r3fScene.fog.near : null,
      fogFar: r3fScene.fog instanceof THREE.Fog ? r3fScene.fog.far : null,
    })
    return () => {
      delete w.__placeSeason
      delete w.__placePlayer
      delete w.__placeLayout
      delete w.__bankStageView
      delete w.__placeSpots
      delete w.__chiefHome
      delete w.__placeColliders
      delete w.__placeCamera
      delete w.__placeScene
      delete w.__placeRayHit
    }
  }, [layout, camera, r3fScene, fireBlaze, place])

  // Focus + mouse-look. On entering a settlement any lingering HUD button is
  // blurred so keyboard input goes straight to the game without an extra click
  // (design.md §2/§17.5), and mouse-look is engaged straight away: the walk-in
  // keypress carries the user activation pointer lock needs, so it is requested
  // on entry. A dialog releases the lock (so its buttons stay clickable) and
  // Escape releases it too; where a browser refuses the un-clicked request, a
  // deliberate canvas click remains as the fallback.
  usePlaceVisitEffect(() => {
    const el = gl.domElement
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    // The rules of who owns the cursor — the overlay and dialog exceptions, and
    // the deliberate skip under browser automation — live in ./pointerLock.
    const lock = createPlacePointerLock(el)
    const grab = lock.request
    grab() // engage immediately on entry (activation from the walk-in keypress)
    const onClick = () => grab()
    // Dialog-close and canvas clicks start bounded recovery; a pending return
    // can also use the next real movement key if the browser needs activation.
    const offDialog = restorePointerLockAfterDialogs(el, grab)
    // The FIRST movement after the lock returns is dropped: the browser reports
    // the jump from wherever the cursor sat as a movement, and the view would
    // swing round the moment the dialog closes.
    let settling = false
    const onLockChange = () => {
      if (document.pointerLockElement === el) settling = true
    }
    document.addEventListener('pointerlockchange', onLockChange)
    const onMove = (e: MouseEvent) => {
      // A modal dialog freezes looking as it cuts walking input (design.md §16.1):
      // without the lock there is no look anyway, but under automation the raw
      // movement below would still turn the head.
      if (useUi.getState().dialog || lowSceneWarming(r3fScene)) return
      if (settling) {
        settling = false
        return
      }
      // Under automation we deliberately skip the real pointer lock (above), so
      // apply mouse-look from the raw movement instead — the verify suites still
      // drive and assert first-person yaw, without the OS cursor being grabbed.
      const ui = useUi.getState()
      if (mouseLookApplies(document.pointerLockElement === el, navigator.webdriver,
        useGame.getState().journalOpen || ui.debugOpen || ui.mapOpen)) {
        player.current.yaw -= e.movementX * balance.mouseSensitivity
        // Vertical look (design.md §17.5, point 392) at the SAME sensitivity,
        // inverted by default (mouse forward = look down) and clamped short of
        // vertical. The inversion is read live so the debug checkbox takes
        // effect without re-binding the listener.
        player.current.pitch = applyPitch(
          player.current.pitch,
          mousePitchDelta(e.movementY, balance.mouseSensitivity, useUi.getState().invertLook),
          balance.lookPitchLimitDeg,
        )
      }
    }
    el.addEventListener('click', onClick)
    window.addEventListener('mousemove', onMove)
    return () => {
      el.removeEventListener('click', onClick)
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('pointerlockchange', onLockChange)
      offDialog()
      lock.dispose()
      if (document.pointerLockElement === el) document.exitPointerLock()
    }
  }, [gl, r3fScene])

  // Functional buildings are entered with the Space use key while standing at
  // their door (design.md §2.3).
  const openBuilding = (near: Interactive) => {
    const game = useGame.getState()
    // A building's modal opens over the (non-modal) journal — close the book so
    // the dialog is unobstructed (design.md §16/§17).
    if (game.journalOpen) game.setJournalOpen(false)
    if (near.type === 'chief') {
      // The chief is met OUTSIDE his hut, never in a window (design.md §12).
      actOnChief('hut', layoutRef.current)
    } else if (near.type === 'bazaar' || near.type === 'agency') {
      setDialog({ kind: near.type })
      releasePointerLock()
    } else {
      setDialog({ kind: 'trade', building: near.type })
      releasePointerLock()
    }
  }

  // The guess at what a speaker just said, opened by the guess key E on the
  // keyboard and by the pad's shared use button (work-order points 691/1139;
  // it replaced a left click on the canvas). The dialog keeps the utterance it
  // was opened for, so it survives
  // the label it came from, and the pointer goes back to the player or no key
  // reaches its field.
  const openSpeechGuess = (label: SpeechLabel) => {
    const game = useGame.getState()
    if (game.journalOpen) game.setJournalOpen(false)
    releasePointerLock()
    setDialog({ kind: 'speechGuess', speakerId: label.speakerId, atoms: [...label.atoms] })
  }

  // The two settlement keys (design.md §2.3/§13.4/§17.5): SPACE USES — the
  // functional building at whose door the traveller stands, the chief called out
  // of his hut — and E GUESSES at the utterance over a speaker's head. Each acts
  // on the nearest candidate of its own kind still in its own reach. Refs keep
  // the two openers stable for the one-shot subscriptions.
  const openBuildingRef = useRef(openBuilding)
  openBuildingRef.current = openBuilding
  const openSpeechGuessRef = useRef(openSpeechGuess)
  openSpeechGuessRef.current = openSpeechGuess
  // The standing pick, so a tie holds it rather than flickering between two
  // things a step apart (TARGET_HOLD). The frame loop keeps it; the key press
  // re-decides against the LIVE position with the same held key, so the prompt
  // the player read and the thing SPACE does are one and the same. The guess key
  // needs no such hold: the speech channel offers at most ONE word at a time and
  // decides that choice itself (speechTarget.ts), so there is no tie to keep.
  // The PAD carries a pick of its OWN beside it (review of 16.09.2026): it
  // decides over the whole list, the use key's pick has never seen a word, and
  // lending one to the other would let a door take a word the pad was holding a
  // hand's breadth away — the flicker TARGET_HOLD exists to stop. A press writes
  // only the history of the input it came from; `pressKey` owns that rule.
  const keyPicks = useRef<KeyPicks>(NO_KEY_PICKS)
  // The handler's effect only re-subscribes on setPrompt, so read the CURRENT
  // layout through a ref. The handlers are registered for each active visit.
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  // The escape from a wedge (work-order 604): U frees the traveller wherever the
  // game takes input in a settlement, needs no prior state — a man who merely
  // FEELS stuck may press it — and costs nothing: no day, no provisions, no
  // health, no journal entry. It repairs a defect of ours.
  usePlaceVisitEffect(() => {
    const off = onKeyPress(UNSTUCK_KEY_CODE, () => {
      if (useUi.getState().dialog) return
      const l = layoutRef.current
      if (!l) return
      const p = player.current
      const { pos, found } = findFreeSpot(p.x, p.z, {
        step: balance.unstuck.searchStep,
        maxRadius: balance.unstuck.searchRadius,
        // Free ground here is the full rule: no collider touches his footprint
        // (the dugout and the walking fishers included, as for his walking),
        // and the spot lies inside the settlement, on the drawn ground.
        accept: (x, z) => standingClear(withCattleBodies(withFisheryMovers(chiefMovementColliders(l.colliders))), x, z, PLAYER_RADIUS) && !isOutsidePlace(l, x, z),
        // A POINT inside a collider is a wall between him and a candidate, so he
        // is never set down on the far side of something he could not walk through.
        blocked: (x, z) => !standingClear(l.colliders, x, z, 0),
        // Free by construction: the place's own entry point (design.md §2.3).
        fallback: [l.spawnX ?? 0, l.spawnZ],
      })
      // Say what happened, never more (work-order 610): a search that carried
      // him nowhere may not report a rescue. Here the fallback is the entry
      // point, so a failed search still MOVES him — that is a rescue; standing
      // free already is not.
      const outcome = escapeOutcome(p.x, p.z, { pos, found })
      const t = getStrings().toasts
      if (outcome === 'freed') {
        p.x = pos[0]
        p.z = pos[1]
        placePlayerPosition.x = p.x
        placePlayerPosition.z = p.z
        // Stop dead where he lands: carrying the velocity that pressed him into the
        // wedge would walk him straight back in.
        walk.current.velF = 0
        walk.current.velS = 0
        stall.current = newStallState(p.x, p.z)
      }
      useGame
        .getState()
        .setToast(
          outcome === 'freed' ? t.unstuckFreed : outcome === 'alreadyFree' ? t.unstuckAlreadyFree : t.unstuckNoRoom,
        )
    })
    return off
  }, [])

  usePlaceVisitEffect(() => {
    const off = onKeyPress(USE_KEY_CODE, (e) => {
      if (useUi.getState().dialog) return
      // Select against the LIVE player position, not the last rendered frame's
      // pick: a synchronous keydown after a teleport/fast step used to act on
      // the frame-lagged candidate and open the previously-near building.
      const p = player.current
      const all = settlementUseCandidates(layoutRef.current, p.x, p.z)
      // A real key press — and a tapped prompt, which names SPACE and must do
      // what it names — uses only; the PAD keeps both meanings (design.md §17.5)
      // and decides on its own standing pick.
      const { winner, picks } = pressKey(all, 'use', keyPressSource(e), keyPicks.current)
      keyPicks.current = picks
      if (!winner) return
      if (winner.payload.kind === 'speech') {
        openSpeechGuessRef.current(winner.payload.label)
        return
      }
      if (winner.payload.kind === 'interactive') openBuildingRef.current(winner.payload.interactive)
      else actOnChief(winner.payload.target, layoutRef.current)
    }, { preventDefault: true })
    return () => {
      off()
      setPrompt(null)
    }
  }, [setPrompt])

  // The guess key (E, design.md §13.4, work-order point 1139): it means the word
  // over the targeted speaker's head and nothing else, so the hut at the
  // player's feet can no longer take it away from him — nor he from the hut.
  usePlaceVisitEffect(() => {
    const off = onKeyPress(GUESS_KEY_CODE, (e) => {
      if (useUi.getState().dialog) return
      const p = player.current
      const all = settlementUseCandidates(layoutRef.current, p.x, p.z)
      const { winner } = pressKey(all, 'guess', keyPressSource(e), keyPicks.current)
      if (winner?.payload.kind !== 'speech') return
      openSpeechGuessRef.current(winner.payload.label)
    }, { preventDefault: true })
    return () => {
      off()
      useUi.getState().setGuessKeyArmed(false)
    }
  }, [])

  // The current's drift: advanced ONCE per frame at priority -1, before the
  // river places its flotsam (default priority), so instances, shader and the
  // dev hook share this frame's phase. Speed from the wetness published below
  // (it changes per game day, so last frame's value is exact enough).
  usePlaceFrame('place-settlement', (_, rawDt) => {
    if (place) advanceRiverDrift(rawDt, placeWetnessNow.value)
  }, -1)

  usePlaceFrame('place-player', ({ clock, scene }, rawDt) => {
    if (!layout) return
    const dt = Math.min(rawDt, 0.1)
    const p = player.current
    const w = walk.current
    const wf = balance.walkFeel

    // Season inside the settlement (design.md §19.13, point 120g). The wetness
    // is computed from THIS place's own coordinates, not carried in from the
    // travel scene: the travel Climate component does not run here, so its
    // CURRENT_WEATHER would be a stale reading of wherever the traveller last
    // stood. Overcast dims the sun and the sky light — and the §19.10 fire glow
    // is a fixed point light, so it carries visibly further for it.
    if (place) {
      // The edge band's look, driven per frame like the season tint so a debug
      // edit lands live (the band's PLACE comes from the boundary effect above).
      setEdgeBandLook(place.kind, balance.placeEdgeBand)
      setShelterLook(balance.rain)
      const wet = effectiveWetness(
        useGame.getState().day, place.lat, place.lon, START_YEAR,
        elevationAt(place.lat, place.lon), useUi.getState().seasonWetnessOverride,
      )
      placeWetness.current = wet
      placeWetnessNow.value = wet
      // Wet ground (design.md §19.13, point 225): the settlement ground darkens
      // and glosses as it rains — more the harder AND the longer — through the
      // shared GROUND_WET_U uniform, exactly like the travel terrain.
      const placeRain = rainAmount(wet, balance.season.weatherStrength)
      const fireOut = place.kind === 'village' && yardFireOut(place.peopleId, placeRain)
      if (fireOut !== yardFireOutRef.current) {
        yardFireOutRef.current = fireOut
        setYardFireIsOut(fireOut)
      }
      placeGroundWet.current = advanceGroundWetness(placeGroundWet.current, placeRain, dt)
      setGroundWetness(groundWetnessFactor(placeRain, placeGroundWet.current, balance.season.wetGroundStrength))
      const dim = sunDimFactor(wet, balance.season.weatherStrength)
      // The rain itself damps the light on top of the wetness dim (rainLight.ts):
      // sun and sky light, a thicker haze, a shorter view. It changes the LIGHTS
      // and the FOG only — the dome's overcast below (point 354) stays as it is,
      // and the dome draws fog-free, so the closer fog never grays it again.
      const damp = rainLightDamping(placeRain, effectiveRainLightDamping(useUi.getState()))
      rainSunDampNow.value = damp.sun
      // Thunderstorm at THIS settlement (design.md §19.13, point 166): the same
      // gate as the bird's-eye, at the place's own coordinates — lightning flashes
      // brighten the sun/sky and each schedules its thunder 1-4 s later.
      const stormStrength =
        thunderstormAt(useGame.getState().day, place.lat, place.lon, START_YEAR, elevationAt(place.lat, place.lon)) *
        Math.min(1, Math.max(0, balance.season.weatherStrength))
      // Shared pure scheduler (point 166): re-arms after every bolt and holds
      // through the gate's per-day flicker (the "thunder only once" fix).
      const boltDelay = strikeSchedulerStep(placeStrike.current, stormStrength, clock.elapsedTime)
      if (boltDelay !== null) {
        placeFlash.current = stormStrength
        playThunder(boltDelay, stormStrength)
      }
      placeFlash.current *= Math.max(0, 1 - dt * 7)
      if (placeFlash.current < 0.01) placeFlash.current = 0
      const sky = skyOvercastParams(wet, balance.season.weatherStrength)
      setSkyOvercast(sky.grayMix, sky.cloudBoost)
      // The ground and flora bleach/green with the season, driven from THIS
      // place's greenness — relative-per-zone like the travel scene, so a
      // savanna village bleaches fully while the desert and the basin stay put.
      const green = effectiveGreenness(
        useGame.getState().day, place.lat, place.lon, START_YEAR,
        elevationAt(place.lat, place.lon), useUi.getState().seasonWetnessOverride,
      )
      setSeasonTint(green, balance.season.weatherStrength)
      // Debug gate (point 175): live-toggles the dry-season flora deformation.
      setSeasonCollapse(useUi.getState().seasonCollapseEnabled)
      const k = Math.min(1, dt * 0.8)
      // The fog carries the overcast onto the §2.5 backdrop, which is otherwise
      // lit by the preset alone and would stay sunny behind a rained-out village.
      const fog = scene.fog as THREE.Fog | null
      if (fog) {
        placeFogColor.set(sandy ? PORT_SKY.horizon : VILLAGE_SKY.horizon)
        placeFogColor.lerp(placeRainColor, sky.grayMix)
        // The rain's haze grays the fog a step further; the backdrop keeps the
        // overcast tone alone.
        placeHazeColor.copy(placeFogColor).lerp(placeRainColor, damp.hazeMix)
        fog.color.lerp(placeHazeColor, k)
        if (scene.background instanceof THREE.Color) scene.background.lerp(placeFogColor, k)
        placeFogRange.current += (damp.fogRange - placeFogRange.current) * k
        fog.near = PLACE_FOG_NEAR * placeFogRange.current
        fog.far = PLACE_FOG_FAR * placeFogRange.current
      }
      // The dimmed base lerps with the season; the lightning flash is a fast
      // additive burst on top of it (kept out of the lerp so it is not amplified).
      placeSunBase.current += (PLACE_SUN_INTENSITY * dim * damp.sun - placeSunBase.current) * k
      placeHemiBase.current += (PLACE_HEMI_INTENSITY * dim * damp.hemi - placeHemiBase.current) * k
      if (sunRef.current) sunRef.current.intensity = placeSunBase.current + placeFlash.current * PLACE_SUN_INTENSITY * 2
      if (hemiRef.current) hemiRef.current.intensity = placeHemiBase.current + placeFlash.current * PLACE_HEMI_INTENSITY * 2
    }

    // Target body-relative velocity from the input (0 while no input / modal).
    let tf = 0
    let ts = 0
    // The open journal (even while narrating) no longer freezes walking
    // (design.md §16); only a modal dialog blocks it.
    if (!useUi.getState().dialog && !lowSceneWarming(scene)) {
      // Q/E-free tank controls: WASD + arrows; ←/→ turn, A/D strafe.
      if (isKeyDown('ArrowLeft')) p.yaw += 2.2 * dt
      if (isKeyDown('ArrowRight')) p.yaw -= 2.2 * dt
      // Gamepad right stick turns the view (design.md §17). Its VERTICAL axis
      // pitches it through the same clamped state as the mouse (point 392) —
      // the engagement guard in gamepadLook keeps idle axis drift out of both.
      const look = gamepadLook()
      if (look.x !== 0) p.yaw -= look.x * PAD_LOOK_RATE * dt
      if (look.y !== 0) {
        p.pitch = applyPitch(p.pitch, padPitchDelta(look.y, dt, useUi.getState().invertLook), balance.lookPitchLimitDeg)
      }
      // Touch look-drag turns the view through the same sensitivity as the
      // mouse (design.md §17.5, point 84): the accumulated horizontal drag px
      // maps 1:1 to mouse px, so touch turns as far as the mouse does (yaw
      // only; a touch drag does not pitch).
      const touchLook = consumeTouchLook()
      if (touchLook.dx !== 0) p.yaw -= touchLook.dx * balance.mouseSensitivity
      let forward = 0
      let strafe = 0
      if (isKeyDown('KeyW') || isKeyDown('ArrowUp')) forward += 1
      if (isKeyDown('KeyS') || isKeyDown('ArrowDown')) forward -= 1
      if (isKeyDown('KeyA')) strafe -= 1
      if (isKeyDown('KeyD')) strafe += 1
      // Gamepad left stick / touch virtual stick walk/strafe (design.md §17).
      const stick = gamepadMove()
      forward += stick.y
      strafe += stick.x
      const tstick = touchMove()
      forward += tstick.y
      strafe += tstick.x
      if (forward !== 0 || strafe !== 0) {
        // Strafing and walking backward are slower than walking forward
        // (design.md §2, placeWalkVelocity).
        ;[tf, ts] = placeWalkVelocity(forward, strafe, balance.placeWalkSpeed, balance.placeStrafeFactor)
      }
    }

    // Inertia (point 97a): ease the body-relative velocity toward the target,
    // then step the position by it. Sliding along a wall can't build up speed —
    // the velocity is bounded by the walk speed and only the position resolves.
    w.velF = easeSpeed(w.velF, tf, wf.accelTau, wf.decelTau, dt)
    w.velS = easeSpeed(w.velS, ts, wf.accelTau, wf.decelTau, dt)
    // Snap the tail to a clean stop so a standing camera sits at exactly
    // EYE_HEIGHT above its footing (no perpetual sub-millimetre bob from
    // residual velocity).
    if (tf === 0 && Math.abs(w.velF) < 1e-3) w.velF = 0
    if (ts === 0 && Math.abs(w.velS) < 1e-3) w.velS = 0
    // Resolve even at rest: the chief can walk into a stationary traveller.
    // Sweep from the previous feet so a long input frame cannot cross his body.
    const sin = Math.sin(p.yaw)
    const cos = Math.cos(p.yaw)
    const dx = (-sin * w.velF + cos * w.velS) * dt
    const dz = (-cos * w.velF - sin * w.velS) * dt
    const [rx, rz] = resolveMove(
      withCattleBodies(withFisheryMovers(chiefMovementColliders(layout.colliders))), p.x + dx, p.z + dz, PLAYER_RADIUS, [p.x, p.z],
    )
    p.x = rx
    p.z = rz
    // Dev-only hook for the headless verification (CLAUDE.md §7.2): how often the
    // traveller's movement has actually been RESOLVED. A suite that holds a key
    // needs that number and not the browser's own animation callbacks, which keep
    // ticking when this scene does not — counting those would let a stalled scene
    // pass for a man who was stopped by something. Monotonic while the game runs.
    if (import.meta.env.DEV) {
      const win = window as unknown as Record<string, number>
      win.__placeResolves = (win.__placeResolves ?? 0) + 1
    }

    // Stall watch (work-order 604): holding a movement input while the position
    // does not advance is what being wedged looks like. It only INFORMS — the
    // toast names the key — because freeing a man who is leaning against a wall
    // on purpose would teleport him for nothing.
    {
      const before = stall.current.stuck
      const moving = tf !== 0 || ts !== 0
      stall.current = updateStall(stall.current, p.x, p.z, moving, dt, balance.unstuck)
      const strings = getStrings()
      if (stuckHintDue(stall.current.stuck, before, moving, useGame.getState().toast !== null)) {
        useGame.getState().setToast(strings.toasts.stuckHint(UNSTUCK_KEY_LABEL))
      } else if (!stall.current.stuck && before) {
        // He moved again: the hint goes with the wedge it described.
        const g = useGame.getState()
        if (g.toast === strings.toasts.stuckHint(UNSTUCK_KEY_LABEL)) g.setToast(null)
      }
    }

    // Walking beyond the settlement's edge leaves it (design.md §2 "Switching"):
    // no exit key, purely position-based — the LOGICAL position, not the bobbed
    // camera. THE boundary source (point 488): the ground band the player sees
    // is driven from the same function, so the painted edge cannot lie.
    if (isOutsidePlace(layout, p.x, p.z)) {
      useGame.getState().leavePlace()
      return
    }

    // Step phase + footsteps (point 97b/c): advance by the eased walk speed
    // (not the collision-resolved displacement); on each
    // half-stride crossing play a footstep whose timbre depends on the surface
    // underfoot (a lane reads as a firm path, off it as soft ground).
    const speed = Math.hypot(w.velF, w.velS)
    const step = advanceStepPhase(w.phase, speed, wf.stepCadence, dt)
    w.phase = step.phase
    let lastSurface: 'ground' | 'stone' | null = null
    if (step.footstep && speed > 0.5) {
      lastSurface = isOnLane(p.x, p.z, layout.paths) ? 'stone' : 'ground'
      emitFootstep(lastSurface)
    }

    // Head bob, strafe roll and idle sway (point 97b/d/e) — CAMERA ONLY: the
    // logical p.x/p.z used for interaction/door/leave above are untouched.
    const speedFrac = speed / balance.placeWalkSpeed
    const bob = headBob(w.phase, speedFrac, wf.bobAmp, wf.swayAmp)
    w.roll = easeToward(
      w.roll,
      strafeRollTarget(w.velS, balance.placeWalkSpeed * balance.placeStrafeFactor, (wf.maxRollDeg * Math.PI) / 180),
      wf.rollTau,
      dt,
    )
    // A barely-visible idle sway keeps the camera alive at rest, fading out as
    // soon as the walk bob takes over.
    const idle = idleSway(clock.elapsedTime, wf.idleSwayAmp, wf.idleSwayRate) * (1 - Math.min(1, speedFrac * 3))
    // One fixed composition order (point 392): the bob stays a POSITION offset
    // on the yaw's right axis, the look a YXZ rotation — so pitching the view
    // never swings the head and the horizon never tilts with it.
    // The same surface carries every figure: the bank slopes down into the
    // shallows and worked earth rises smoothly above the village plateau.
    const footing = placeGroundHeight(ground, p.x, p.z)
    // DEV only: a verify suite lifts the camera above the eye (metres) for a
    // steep overhead garment frame; no player path sets it.
    const lift = import.meta.env.DEV ? Number((window as unknown as Record<string, unknown>).__placeCameraLift) || 0 : 0
    const pose = placeCameraPose(p.x, p.z, EYE_HEIGHT + footing + lift, p.yaw, p.pitch, w.roll, bob.dy, bob.dx + idle)
    camera.position.set(pose.position[0], pose.position[1], pose.position[2])
    camera.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2], 'YXZ')
    // Share the live LOGICAL position so the town-plan map marker can track it.
    placePlayerPosition.x = p.x
    placePlayerPosition.z = p.z

    if (import.meta.env.DEV) {
      const win = window as unknown as Record<string, unknown>
      const wfh = (win.__walkFeel ?? (win.__walkFeel = {})) as Record<string, unknown>
      wfh.phase = w.phase
      wfh.bobY = bob.dy
      wfh.roll = w.roll
      wfh.speed = speed
      wfh.cameraY = EYE_HEIGHT + footing + bob.dy
      wfh.footing = footing
      if (lastSurface) wfh.lastFootstepSurface = lastSurface
    }

    // What the two settlement keys would act on (design.md §2.3/§13.4,
    // work-order points 691/1139): ONE candidate list — the functional door the
    // traveller stands at, the chief, and the utterance over the nearest
    // speaker's head — split along the key that acts on each kind, and the
    // nearest candidate of a key still in its own reach wins THAT key. Door
    // proximity only ARMS the use key + shows the prompt; entry is the discrete
    // Space press (which reselects against the live position through the same
    // helper), never walking in.
    const frame = advanceKeyPicks(settlementUseCandidates(layout, p.x, p.z), keyPicks.current)
    keyPicks.current = frame.picks
    const winner = frame.use
    const strings = getStrings()
    // At the chief's hut the key names the HUT while he is inside it; once he
    // is out, the hut leaves the list and the prompt names what the key would
    // do at him (design.md §12, below).
    const near = winner?.payload.kind === 'interactive' ? winner.payload.interactive : null
    // Each key carries its OWN hint (point 1139): the bottom prompt names what
    // SPACE would use, the highlighted note invites E, and at the chief's hut
    // with a word spoken beside it both stand at once — which is the whole point
    // of the two keys. At the chief and at his drummer the prompt names what the
    // key would DO — ask, repeat, call him back — because the same key at the
    // same man means all three at different points of his round trip.
    const prompt = near
      ? strings.prompts.interact(interactiveLabel(strings, near.type))
      : winner?.payload.kind === 'chief'
        ? strings.prompts.interact(chiefPromptLabel(strings, winner.payload.action))
        : null
    const uiNow = useUi.getState()
    if (uiNow.prompt !== prompt) setPrompt(prompt)
    // The note's own invitation, armed by the guess key's own reach alone.
    const guessArmed = frame.guess !== null
    if (uiNow.guessKeyArmed !== guessArmed) uiNow.setGuessKeyArmed(guessArmed)
  })

  const batchBuildings = useUi(effectiveBatchSettlementBuildings)
  const interactiveBuildings = useRef<THREE.Group>(null)
  const dwellingBuildings = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    if (!batchBuildings || !interactiveBuildings.current || !dwellingBuildings.current) return
    const shared = new Set([mats.plaster, mats.plasterDark, mats.mud, mats.thatch, mats.wood, mats.cloth])
    const releaseInteractive = batchBuildingMeshes(interactiveBuildings.current, shared)
    const releaseDwellings = batchBuildingMeshes(dwellingBuildings.current, shared)
    return () => {
      releaseInteractive()
      releaseDwellings()
    }
  }, [batchBuildings, layout, place, groundPlate, mats, marketPlenty])

  if (!place || !layout || !groundPlate) return null
  const hasEhen = tentForm(place) === 'ehen'

  return (
    <FigureCacheContext value={figureCache}><PlaceGroundContext.Provider value={ground}>
      <group userData={{ diagnosisGroup: 'sky' }}>
        <SkyDome preset={sky} sunDirection={sun.disc} radius={400} />
      </group>
      <PlaceRain wetness={placeWetness} sunDirection={sun.light} />
      <hemisphereLight ref={hemiRef} args={[sandy ? '#cfe2ee' : '#d8e2c2', '#8f7a55', PLACE_HEMI_INTENSITY]} />
      <directionalLight
        // Remount the light when shadows toggle so the shadow map is rebuilt from
        // scratch: flipping castShadow in place left the WebGPU shadow pipeline in
        // a broken state (the whole ground turned black on re-enable, point 111
        // side-finding).
        key={shadowsEnabled ? 'sun-shadowed' : 'sun-plain'}
        ref={sunRef}
        position={[sun.light[0] * 60, sun.light[1] * 60, sun.light[2] * 60]}
        color="#fff1d8"
        intensity={PLACE_SUN_INTENSITY}
        castShadow={shadowsEnabled}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
        shadow-camera-near={5}
        shadow-camera-far={160}
        shadow-bias={-0.0004}
        shadow-normalBias={VILLAGER_ASSET.sunShadowNormalBias}
      />

      {/* Real-surroundings panorama behind the settlement (design.md §2) */}
      <LandscapeBackdrop lat={place.lat} lon={place.lon} seed={seed} innerRadius={layout.radius + BACKDROP_INNER_OFFSET} bank={layout.bank ?? null} bounds={layout} ground={mats.groundOpen} />
      <TravelPanorama placeId={place.id} seed={seed} />
      <TableMountainSkyline placeId={place.id} />
      <HorizonNeighbours items={horizonNeighbours} place={place} seed={seed} layout={layout} />
      <PanoramaWildlife region={place.region} placeId={place.id} seed={seed} innerRadius={layout.radius + BACKDROP_INNER_OFFSET} bounds={layout} lat={place.lat} lon={place.lon} skyHorizon={sky.horizon} neighbourSpans={neighbourSpans} />

      {/* Ground plate with procedural mottling. Many segments, not 48: a
          48-gon around a 74 m plateau puts 9.7 m straight chords on the ground
          line, and from a few metres away that reads as the hard straight edge
          of point 381 — while its 0.16 m inset also uncovered the backdrop's
          tucked rim ramp as a scalloped hairline. The count follows the plate's
          own edge (point 390 widened Giza's), so the chord never grows. It is a
          fan rather than a circle because a river bank cuts it straight
          (work-order 482); with no bank it is the same disc as before. */}
      <mesh name="ground-disc" geometry={groundPlate} material={mats.ground} receiveShadow />

      {/* The river the settlement stands on (work-order 482): the shore, the
          water and the foam that shows which way it runs. */}
      {layout.bank && (
        <PlaceRiver
          bank={layout.bank}
          bounds={layout}
          discEdge={layout.radius + GROUND_DISC_OVERHANG}
          groundMaterial={mats.ground}
        />
      )}

      <group ref={interactiveBuildings} userData={{ diagnosisGroup: 'buildings' }}>
        {layout.interactives.map((it, i) => {
          if (isPort) return <PortBuilding key={i} item={it} mats={mats} variant={i} />
          // A shelter camp's chief and trade spot: larger grass shelters, open
          // toward the place centre like the huts' doors.
          if (it.shelter)
            return (
              <GrassShelter
                key={i}
                x={it.pos[0]}
                z={it.pos[1]}
                r={SHELTER.r * SHELTER.interactiveScale}
                h={SHELTER.h * SHELTER.interactiveScale}
                rot={Math.atan2(it.pos[0], it.pos[1]) + Math.PI}
                label={it.type === 'market' ? getStrings().buildings.market : interactiveLabel(getStrings(), 'chief')}
                mats={mats}
              />
            )
          // Village trading post: a plain hut labelled as the market.
          if (it.type === 'market')
            return <VillageHut key={i} x={it.pos[0]} z={it.pos[1]} r={2.6} h={2.8} label={getStrings().buildings.market} mats={mats} style={style} />
          // Chief hut: larger village hut with regalia.
          return (
            <VillageHut key={i} x={it.pos[0]} z={it.pos[1]} r={3} h={3} label={interactiveLabel(getStrings(), 'chief')} mats={mats} style={style} chief />
          )
        })}
      </group>

      {/* The chief himself, once the use key has brought him out (design.md
          §12): he walks across to his drummer, stays his minute and walks home;
          back in the hut he leaves the scene until the hut is used afresh. */}
      {active && isVillage && chiefOutside[place.id] && (
        <PlaceDumpGroup id="chief" kind="chief">
          {layout.interactives
            .filter((it) => it.type === 'chief')
            .map((it, i) => <Chief key={`chief-${i}`} item={it} style={style} dress={dress} />)}
        </PlaceDumpGroup>
      )}

      {/* Orientation after meeting the chief (design.md §17): every interactive
          building, the chief's hut included, carries a pulsing marker. */}
      {active && orientationGiven[place.id] &&
        layout.interactives.map((it, i) => (
          <PlaceHtml key={`hl-${i}`} center position={[it.pos[0], isPort ? 5.4 : 5.6, it.pos[1]]} distanceFactor={40}>
            <div className="building-highlight">▼</div>
          </PlaceHtml>
        ))}

      {/* Non-enterable dwellings and outbuildings (design.md §2 lively settlements) */}
      <group ref={dwellingBuildings} userData={{ diagnosisGroup: 'buildings' }}>
        {hasEhen && <EhenTents dwellings={layout.dwellings} />}
        {layout.dwellings.map((d, i) =>
          d.kind === 'tent' && hasEhen ? null : (
            <Dwelling key={i} d={d} mats={mats} style={style} variant={i} plenty={marketPlenty} />
          ),
        )}

        <Fences fences={layout.fences} mats={mats} />
      </group>

      {/* The walkable Giza plateau (design.md §4.4, point 273): the three great
          pyramids and the buried Sphinx as giant collidable monuments, and the
          sparse Thomas-Cook-era ambient life around them. */}
      {isGiza && <GizaMonuments />}
      {isGiza && <GizaSphinx />}
      {/* The rock temples of Abu Simbel (point 379, abuSimbelSite.ts). */}
      {place.id === 'abu-simbel' && <AbuSimbelMonuments />}
      {isGiza && (
        <PlaceDumpGroup id="giza-ambient" kind="giza-ambient">
          <GizaAmbient
            placeId={place.id}
            anchors={layout.errands.map(([x, z], i) => ({ x, z, role: GIZA_AMBIENT[i]?.role ?? 'tourist', sex: GIZA_AMBIENT[i]?.sex, dragoman: GIZA_AMBIENT[i]?.dragoman }))}
          />
        </PlaceDumpGroup>
      )}

      {isVillage && (
        <FirePit
          x={VILLAGE_FIRE[0]}
          z={VILLAGE_FIRE[1]}
          blaze={fireBlaze}
          rainRef={placeWetness}
          thatchMat={mats.thatch}
          sheltered={fireHasCookShelter(place.peopleId)}
          out={yardFireIsOut}
        />
      )}
      {/* The player's own occluder body, only while campfire shadows are on
          (design.md §19.10) — absent, the light passes straight through the
          viewer standing between the fire and the ground. */}
      {isVillage && fireShadowsEnabled && shadowsEnabled && <PlayerShadowProxy player={player} />}

      <group userData={{ diagnosisGroup: 'dressing' }}>
        <PlaceFlora slots={layout.flora} style={sandy ? REGION_PLACE_STYLES.north : style} material={floraMaterial} geos={floraGeos} />

        <GroundScatter placeId={place.id} seed={seed} isPort={sandy} grassFactor={style.grass} rocks={layout.rocks} radius={layout.radius} bank={layout.bank} />
      </group>

      {/* The two rocks the children's bank game runs between (work-order 687):
          one word calls at both — a class of thing, not the name of one boulder. */}
      <PlayRocks rocks={layout.playRocks} />

      {/* The ground work the adults teach DIG at (work-order point 483). */}
      <DigSites sites={layout.digSites} progress={digProgress} />

      {/* Ambient settlement life — ports and villages only; a monument has its
          own sparse crowd (above) and no bustle/hints. */}
      {/* Dust at a walker's feet on dry ground (design.md §19.10). */}
      {(isPort || isVillage) && <WalkerDust />}
      {(isPort || isVillage) && (
        <group userData={{ diagnosisGroup: 'figures' }}>
          <PlaceLife
            kind={isPort ? 'port' : 'village'}
            size={place.size ?? 1}
            seed={seed}
            placeId={place.id}
            style={style}
            buildings={buildings}
            playRocks={layout.playRocks}
            playGround={layout.playGround}
            loom={layout.loom}
            rocks={layout.rocks}
            climbRock={layout.climbRock}
            firePos={VILLAGE_FIRE}
            homes={homes}
            errands={layout.errands}
            digSites={layout.digSites}
            bank={layout.bank}
            waterPath={layout.waterPath}
            waterStand={layout.waterStand}
            pen={layout.pen}
            colliders={layout.colliders}
            radius={layout.radius}
            observed={layout.observed}
            onDigProgress={onDigProgress}
            fisheryFire={{ thatchMat: mats.thatch, rainRef: placeWetness, peopleId: place.peopleId }}
            fireOut={yardFireIsOut}
          />
        </group>
      )}

      {/* The hypothesis over a speaker's head (design.md §13.4): mounted once,
          empty until a figure speaks. */}
      {active && <SpeechLabels />}

      {/* Names the inhabitants, their animals and the usable objects while Ctrl
          is held (design.md §17.8). */}
      {active && <ActorLabels />}
    </PlaceGroundContext.Provider></FigureCacheContext>
  )
}
