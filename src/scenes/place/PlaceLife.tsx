// Ambient life in places (design.md §19 "village and market life", §2 bustle):
// villagers cooking and weaving, playing children and goats in villages;
// porters and traders in the wealthier ports. Inhabitants interact with each
// other and with the props: pairs stand in conversation, a fire tender stokes
// the fire, food is fetched from the huts and cooked over it, grain is
// pounded in a mortar, a drummer waits for the chief's message, and water is
// carried from the well where the village has one (point 1092).
// Mostly animation: the few game effects it causes (heard words through
// hearUtterance, the loom's cloth record) go through the store.

import { usePlaceFrame } from '../../systems/placeFrame'
import { gameRandom } from '../../systems/gameRandom'
import { usePlaceVisitEffect, usePlaceVisitMemo, usePlaceVisitScope } from './placeVisitScope'
import { useVisitPresence } from './useVisitPresence'
import { usePlaceGround } from './PlaceGroundContext'
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three/webgpu'
import { mulberry32 } from '../../world/noise'
import {
  buildGoatParts,
  createFaunaMaterial,
  faceVelocity,
  footPlantPose,
  gaitBodyLift,
  gaitCadence,
  gaitPhase,
  gaitRig,
  isStance,
  legSwingAngle,
  restingPhase,
  type FootPlant,
} from '../../render/fauna'
import { CHILD_FIGURE_SCALE, FIGURE_LIMBS, TESSELLATION } from '../../render/figures'
import { RIVER_WATER_TONES, WATER_METALNESS } from '../../render/waterAppearance'
import { applyFigurePose, type FigureLimbs } from '../../render/figurePose'
import {
  advanceGesture,
  aimAt,
  digPose,
  fillDip,
  fillPose,
  fillSquat,
  copyPoseExtras,
  FILL_CARRY_SIDE,
  FILL_DOWN,
  FILL_UP,
  gestureArm,
  INDICATE_LEAN,
  WORK_LEAN_MAX,
  gestureEnvelope,
  gesturePose,
  isGesturing,
  REST_POSE,
  restGesture,
  startGesture,
  TOUCH_LEAN,
  type ArmSide,
  type FigurePose,
  type GestureKind,
  type GestureState,
  type ReachPoint,
} from '../../render/gesture'
import { effectiveFaunaBodySegments, effectiveFigureLimbSegments, useUi } from '../../state/ui'
import { useFigureLook } from './useFigureLook'
import { useColdCloaks } from './useColdCloaks'
import { devAssert } from '../../systems/devAssert'
import { markActor } from '../actorLabelSource'
import { useGame } from '../../state/store'
import { PORTER_WALK, TASK_LOAD_HANDLING, VILLAGER_MOTION, VILLAGER_POSE, balance } from '../../config/balance'
import { intendHeading } from './headingIntent'
import { planPorterRoutes, reconcilePorters, stepPorter, walkableStep, type PorterState } from './porterWalk'
import { climbBoulder } from './looseRocks'
import type { RegionPlaceStyle } from './regionStyles'
import {
  bowLean,
  createEncounterBoard,
  facingYaw,
  gatheringSlots,
  meetingOf,
  meetingProgress,
  stepEncounters,
  turnYawToward,
  type EncounterBoard,
  type EncounterEvent,
  type EncounterWalker,
  type EncounterWorld,
} from './encounters'
import { escapeToFree, nudgeWhere, PLAYER_RADIUS, resolveMove, spawnPointFree, standingClear, tryNudgeToFree, WALKER_RADIUS, type CircleCollider, type Collider } from './collision'
import { utteranceOf } from '../../communication/lexicon'
import { insidePlace, type ObservedGround } from './boundary'
import { playRockFlank } from './playRockSurface'
import { BANK_WATER_DROP, bankFillExit, standsOnGroundPlate, type PlaceRiverBank } from './riverBank'
import { JAR_HEIGHT, fillHandReach, fillRings, wadeRing } from './fillJar'
import { LIFT_SETTLE, jarLiftShare, placeLiftedJar, stepJarLift, type JarRest } from './jarLift'
import {
  PLACE_DOWN, PLACE_RELEASE, SPARE_JAR_LOCAL, TAKE_REACHED, TAKE_RETURN,
  aimFromShoulder, fromFigureFrame, placePose, potWater, pourPose, pourStream, POUR_RIGHTING, POUR_TIPPED, STAND_PLANK_WIDTH, toFigureFrame, standToWorld, standYaw, takePose,
} from './waterStand'
import { jarGripPoint, jarRimPoint, newJarHandOver, pouredJar, pourPoints, setDownPoint, stepWaterJar } from './waterJar'
import { pickPhase } from '../../render/pickUp'
import { workSpan, workStop, type StopMode } from './taskWalkerStop'
import {
  correctAim, gripPoints, handlingPose, LOAD_GROUND, loadHandling, loadPlacement,
  PRIMITIVE_BUNDLE_GROUND, primitiveBundlePlacement, type LoadHandling, type V3,
} from './taskWalkerLoad'
import { approach, keptPace, setOffSpeed, steerHeading, walkStepLength, wayHeading } from '../../render/figureWalk'
import { TASK_BUNDLE, TASK_JAR, WALKER_BASKET, steadiedLoad, taskLoadShape, type TaskLoad } from './headLoads'
import { RiverFishery, type FisheryFireEnv } from './RiverFishery'
import { Pounder } from './Pounder'
import { isLifeFrozen } from './lifeFreeze'
import { useDustFeet } from './dustFeet'
import { figureSnapshot, loadsUnder, objectSnapshot, shownInScene, usePlaceDumpProvider, usePlaceLifeSource } from './placeDumpRead'
import type { PlaceLifeInhabitant, PlaceLifeTagRole } from '../../systems/placeLifeDump'
import { PlaceDumpGroup } from './PlaceDumpGroup'
import type { PlaceFigureSnapshot, PlaceObjectSnapshot } from '../../systems/placeDump'
import { advancePlaceRoute, buildPlaceNavGrid, findPlaceRoute, navClearBetween, navRestrict, type NavPoint } from './routing'
import { separateChildren } from './childSeparation'
import {
  chaserGaze,
  createTagGame,
  easeHandover,
  easeWeight,
  grabAim,
  grabDue,
  handGapToBody,
  handOverArm,
  holdBearing,
  newTagBodyWeights,
  prepareDue,
  readySeconds,
  quarryBearing,
  stepTagGame,
  steerGrab,
  tagBody,
  tagFigurePose,
  bankFigurePose,
  takeCries,
  type GrabAim,
  type TagBodyWeights,
  type TagChild,
} from './tagGame'
import {
  bankChildTouching,
  bankChildBodyLift,
  createBankGame,
  openVisitAtBank,
  otherEnd,
  rockAt,
  stationAt,
  stepBankGame,
  bankVoiceRegister,
  type BankChild,
  type BankEnd,
  type BankStage,
  bankLabelSeconds,
  type BankUtterance,
  type BankWorld,
} from './bankGame'
import { FrameFirst } from './frameFirst'
import {
  ADULT_SITUATIONS,
  carryOf,
  clearTask,
  createAdultWork,
  digProgressOf,
  digBout,
  digPhaseOf,
  drawnDigClock,
  isDigging,
  PRIMITIVE_DIG_STROKE,
  goalOf,
  stepAdultWork,
  taskOf,
  waterErrandSpots,
  type AdultCarry,
  type AdultSituationId,
  type AdultWorkGeography,
  type AdultWorkView,
  type DigSite,
  type DigSiteProgress,
  type ErrandPoint,
  type SpokenWord,
  WORK_ARRIVE_RADIUS,
  workArrivalRadius,
} from './adultWork'
import { gestureIfHeard, speechReach } from '../../communication/spokenGesture'
import { speechBearing } from './speechBearing'
import { SpeechFloor } from '../../communication/speechFloor'
import { conceptSpeech, cryPlan, registerOptions } from '../../communication/speaking'
import { speechLabelSeconds } from '../../communication/speechLabel'
import { playLoomBeat, playSpeech, playTagCry } from '../../systems/ambience'
import { speakOverhead, speechClock } from './speechChannel'
import { placePlayerPosition } from './playerPosition'
import { bearingTo, createNoticeBoard, glanceActive, glanceYaw, noticeStep, placeNoticeBoard, settleYaw, shyWeight } from './noticeGlance'
import { animalAnchors, animalBodies, animalScene, liveFigureColliders, setAnimalFigures, stepAnimal, turnToward, ANIMAL_TURN_RATE } from './animalSpots'
import {
  createInhabitantSet,
  groundOccupied,
  separateBody,
  stepRoundBodies,
  type InhabitantBody,
} from './inhabitantBodies'
import {
  drumHeadY,
  drummerPoseAt,
  DRUMMER_LEAN,
  HIGH_DRUM,
  LOW_DRUM,
  type DrumGeometry,
} from './drummerPose'
import { errandStandingSpot, PORT_TALKERS, portTraderSpots, talkerStances, type TalkerStance, VILLAGE_SPOTS, villageAdultStations, villageHasWell, type PlayGround } from './lifeSpots'
import type { PlaceLayout } from './layout'
import { HELPER_SIDE_OFFSET, WARP_STAKE_RADIUS, WEAVER_SIDE_OFFSET, type LoomStation } from './loom'
import {
  createLoomWork,
  loomPicture,
  loomPose,
  loomHelperPose,
  SHUTTLE_THROW,
  stepLoomWork,
  type LoomDirection,
} from './loomWork'
import { initialLoomCloth } from '../../systems/loomCloth'
import { FOLDED_STRIP, LOOM_BUILD, loomClothTransform, loomStackPosition, loomWeaveColor } from './loomVisual'
import { drummerFacing } from './chiefWalk'
import { chiefStandingPosition, DRUMMER_SPEAKER_ID } from './chiefPresence'
import { fisheryLiveColliders } from './fisheryColliders'
import { cattleLiveColliders } from './cattleSpots'
import { KraalCattle } from './KraalCattle'
import { queuedDrummerVoice, setDrummerVoice } from './drummerVoice'
import { buildWedgeCarve } from './wedgeCarve'
import { figureStance, unplacedInhabitant, type PlaceSpot } from './placement'
import { Figure } from './placeFigure'
import { Shovel } from './shovel'
import { PRIMITIVE_CARRY_TILT, easeDigWeight, mixDigPose, primitiveToolTilt } from './shovelHold'
import type { FigureWork } from './placeFigureContext'
import { DressLineup } from './dressLineup'
import {
  ColdCloaksContext,
  FigureLookContext,
  HEAD_CARRY_POSE,
  InhabitantBodiesContext,
  LimbDetailContext,
  SpeechFloorContext,
  useInhabitantBodies,
  useStandingBodies,
  useStandingBody,
} from './placeFigureContext'

/** Collision radius of inhabitants (WALKER_RADIUS; the player's own is PLAYER_RADIUS). */
const NPC_RADIUS = WALKER_RADIUS


/** Kneeling cook with a three-stick pot beside the village fire. */
function Cook({ x, z, cloth }: { x: number; z: number; cloth: string }) {
  const groundHeight = usePlaceGround()
  // A body the passers-by go round (point 578).
  useStandingBody(x, z)
  return (
    <group position={[x, groundHeight(x, z), z]} rotation={[0, Math.PI / 3, 0]}>
      <Figure benchmarkId="cook" cloth={cloth} kneel sex="female" age="adult" />
      {/* Tripod with pot over the embers */}
      <group position={[0.85, 0, -0.4]}>
        {[0, 1, 2].map((i) => {
          const a = (i / 3) * Math.PI * 2
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * 0.22, 0.35, Math.sin(a) * 0.22]}
              rotation={[Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]}
              castShadow
            >
              <cylinderGeometry args={[0.02, 0.02, 0.75, 4]} />
              <meshStandardMaterial color="#4a3018" roughness={0.95} />
            </mesh>
          )
        })}
        <mesh position={[0, 0.42, 0]} castShadow>
          <sphereGeometry args={[0.17, ...TESSELLATION.goods, 0, Math.PI * 2, 0, Math.PI / 1.6]} />
          <meshStandardMaterial color="#2c2622" roughness={0.7} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * THE WEAVER AT HER LOOM (work-order 1157), and the station's second job.
 *
 * The reported defect was a figure standing beside a loom with both arms
 * hanging — the one village adult station with no motion at all. What replaces
 * it is not only motion: the loom is also the SECOND place UPSTREAM and
 * DOWNSTREAM can be learned, beside the children's bank game, and everything
 * here serves that.
 *
 *  - THE WARP LIES ON THE RIVER'S AXIS, stretched between two stakes parallel
 *    to the bank. The axis comes from the layout (`./loom`), which derived it
 *    from the bank itself — never from a heading written here.
 *  - SHE SITS AT ITS MIDDLE, so both of her calls send the helper AWAY. From an
 *    end one call would be "toward me", and the pair could be learned as
 *    come/go.
 *  - THE HANDS RIDE THE TOOL. Both arms are written every frame from the same
 *    cycle the cloth grows on (`loomPose`), the pounder's own mechanism.
 *  - THE HELPER CARRIES THE MEANING. She names a direction and does not point;
 *    he walks that way along the warp and works there.
 *
 * The cycle is frame-time driven, so it stops with the scene.
 */
function Loom({
  placeId,
  station,
  cloth,
  weave,
  childBodies,
}: {
  placeId: string
  station: LoomStation
  cloth: string
  weave: string
  /** The children's live bodies: a word waits rather than arriving in their
   *  ear, exactly as the diggers' and carriers' words do (work-order 688). */
  childBodies: RefObject<readonly InhabitantBody[]>
}) {
  const groundHeight = usePlaceGround()
  const camera = useThree((state) => state.camera)
  const floor = useContext(SpeechFloorContext)
  const cfg = balance.villageLife.loom
  const dyedWeave = useMemo(() => loomWeaveColor(weave), [weave])

  // Both bodies are ones the passers-by go round (point 578). The whole LENGTH
  // of the warp is a collider in the layout, so nothing here has to repeat it.
  useStandingBody(station.weaver.x, station.weaver.z)
  // He is a vignette figure on an errand of his own: he pushes the passers-by
  // aside and never gives way himself, and this component writes where he is.
  const helperBody = useInhabitantBodies(1, {
    fixed: true,
    x: station.helperHome.x,
    z: station.helperHome.z,
  })

  // The loom's own frame: local +Z runs DOWNSTREAM along the warp, and local +X
  // is across it. Which way across the water lies is read off the station
  // rather than assumed, because a mirrored bank would swap it.
  const yaw = Math.atan2(station.fx, station.fz)
  const waterSide = station.ax * station.fz - station.az * station.fx >= 0 ? 1 : -1

  const rand = usePlaceVisitMemo(() => mulberry32((Math.round(station.seat.x * 128) ^ Math.round(station.seat.z * 977)) >>> 0), [station])
  const work = useMemo(() => createLoomWork(cfg, rand), [cfg, rand])
  const pose = useRef<FigurePose | null>(loomPose(loomPicture(work)))
  // His own mutable pose, born at rest: a null here is never written, and the
  // frame below would skip him for good (GPT-6 Astra review, pass 5).
  const helperPose = useRef<FigurePose | null>({ left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 })
  const helperGait = useRef(0)
  // Both poses are OWNED here: written and applied in the same frame, so the
  // hands never trail the shuttle by one frame (the Kids pattern, work-order 1065).
  const weaverLimbs = useRef<FigureLimbs | null>(null)
  const helperLimbs = useRef<FigureLimbs | null>(null)
  const group = useRef<THREE.Group>(null)
  const weaverGroup = useRef<THREE.Group>(null)
  const clothMesh = useRef<THREE.Mesh>(null)
  const shuttle = useRef<THREE.Mesh>(null)
  const carriedBundle = useRef<THREE.Group>(null)
  const endBundles = useRef<Array<THREE.Group | null>>([])
  const stackMeshes = useRef<Array<THREE.Mesh | null>>([])
  const helper = useRef<THREE.Group>(null)
  const cadence = useMemo(() => gaitCadence(FIGURE_LIMBS.hipY), [])
  const walked = useRef(0)
  // Where his stride settles when he stops — the Kids' mechanism, so a helper
  // tending the warp or waiting at her side stands on both feet rather than
  // frozen mid-stride (GPT-6 Astra review, second round).
  const gaitOffset = useRef(0)

  const childrenHear = useCallback(
    (x: number, z: number) => {
      const ear = balance.communication.hearingRadius
      for (const kid of childBodies.current) {
        if (kid.active && Math.hypot(kid.x - x, kid.z - z) <= ear) return true
      }
      return false
    },
    [childBodies],
  )

  usePlaceFrame('place-behaviour', (_, rawDt) => {
    if (isLifeFrozen()) return
    const dt = Math.min(rawDt, 0.1)
    const before = work.errand ? work.errand.at : 0
    const said = stepLoomWork(
      work,
      {
        // A settlement whose warp lies on no river has no upstream to name.
        vocabulary: useGame.getState().vocabulary,
        teaches: station.onRiverAxis,
        helper: true,
        seat: station.weaver,
        childrenHear,
        floor: floor ?? undefined,
      },
      dt,
      cfg,
      rand,
    )
    const picture = loomPicture(work)
    const game = useGame.getState()
    if (work.finished > 0) game.recordLoomCloth(placeId, work.finished)
    const stacked = useGame.getState().placeLoomCloth[placeId] ?? initialLoomCloth(game.seed, placeId)
    for (let i = 0; i < stackMeshes.current.length; i++) {
      const mesh = stackMeshes.current[i]
      if (mesh) mesh.visible = i < stacked
    }
    if (work.beats > 0) {
      const at = station.weaver
      const distance = placePlayerPosition.active
        ? Math.hypot(at.x - placePlayerPosition.x, at.z - placePlayerPosition.z)
        : Infinity
      playLoomBeat(distance, speechBearing(camera, at))
    }
    if (carriedBundle.current) carriedBundle.current.visible = picture.helperCarrying
    for (const [i, direction] of (['UPSTREAM', 'DOWNSTREAM'] as const).entries()) {
      const bundle = endBundles.current[i]
      if (bundle) {
        bundle.visible = picture.bundles[direction] > 0
        bundle.scale.y = picture.bundles[direction]
      }
    }

    // THE WEAVER. Her arms and trunk come from the cycle, so the cloth can
    // never change beside hands that are not working it.
    const p = pose.current
    if (p) {
      const next = loomPose(picture)
      Object.assign(p.left, next.left)
      Object.assign(p.right, next.right)
      p.lean = next.lean
      p.turn = next.turn
      copyPoseExtras(p, next)
      applyFigurePose(weaverLimbs.current, p)
    }

    // The station's own clock, published on the group: a check that has to wait
    // for HALF A PASS waits for this rather than for a second of the wall
    // clock, which is neither the same thing nor allowed in a suite.
    if (group.current) group.current.userData.loom = { pass: work.pass, passes: work.passes, fold: work.fold, stacked, bundles: picture.bundles }

    // THE CLOTH grows along the warp from her seat and is taken off at the
    // stake. Scaled rather than rebuilt: one box, one number per frame.
    if (clothMesh.current) {
      const shown = loomClothTransform(picture, stacked, waterSide)
      clothMesh.current.scale.set(...shown.scale)
      clothMesh.current.position.set(...shown.position)
      clothMesh.current.visible = shown.visible
    }
    if (shuttle.current) {
      shuttle.current.visible = picture.fold === null
      shuttle.current.position.x = picture.shuttle * SHUTTLE_THROW
      shuttle.current.position.y = LOOM_BUILD.warpY + 0.035 + picture.beat * 0.01
    }

    // THE HELPER walks the warp to the end she named and works there. He is
    // drawn in the loom's own frame, so his walk IS the warp's direction.
    const moved = Math.abs(picture.helperAt - before)
    walked.current += moved
    const stride = gaitPhase(walked.current, cadence)
    if (moved <= 1e-6) gaitOffset.current = restingPhase(stride + gaitOffset.current, dt) - stride
    const phase = stride + gaitOffset.current
    helperGait.current = phase
    if (helper.current) {
      if (import.meta.env.DEV) helper.current.userData.errand = work.errand ? { toward: work.errand.toward, phase: work.errand.phase } : null
      // On the ground; the figure drops onto its own stance leg.
      helper.current.position.set(waterSide * HELPER_SIDE_OFFSET, 0, picture.helperAt)
      // Walking, he faces the way he is going — which is the word. Working or
      // home, he faces the warp he is tending.
      const walking = work.errand !== null && work.errand.phase !== 'work' && moved > 1e-6
      helper.current.rotation.y = walking
        ? (picture.helperAt > before ? 0 : Math.PI)
        : -waterSide * Math.PI / 2
    }
    const hp = helperPose.current
    if (hp) {
      const next = loomHelperPose(picture)
      Object.assign(hp.left, next.left)
      Object.assign(hp.right, next.right)
      hp.lean = next.lean
      hp.turn = next.turn
      copyPoseExtras(hp, next)
      applyFigurePose(helperLimbs.current, hp)
    }
    // The body he presents to the rest of the village follows him.
    const body = helperBody[0]
    if (body) {
      body.x = station.helperHome.x + station.fx * picture.helperAt
      body.z = station.helperHome.z + station.fz * picture.helperAt
      body.active = true
    }

    // The reading stands over HER head: she is the one who said it, and the
    // player has to be able to tell the speaker from the body that answers.
    if (said) speakLoomCall(camera, station, said, weaverGroup.current)
  })

  const half = cfg.warpHalf
  return (
    <group
      ref={group}
      name="village-loom"
      position={[station.seat.x, groundHeight(station.seat.x, station.seat.z), station.seat.z]}
      rotation={[0, yaw, 0]}
    >
      {/* The two stakes the warp is stretched between, one upstream, one down. */}
      {[-half, half].map((pz) => (
        <mesh key={pz} position={[0, LOOM_BUILD.stakeHeight / 2, pz]} castShadow>
          <cylinderGeometry args={[WARP_STAKE_RADIUS * 0.8, WARP_STAKE_RADIUS, LOOM_BUILD.stakeHeight, 5]} />
          <meshStandardMaterial color="#5f4526" roughness={0.95} />
        </mesh>
      ))}
      {/* The stretched warp itself: the long threads, running with the river. */}
      <mesh position={[0, LOOM_BUILD.warpY, 0]} castShadow>
        <boxGeometry args={[LOOM_BUILD.stripWidth, LOOM_BUILD.threadThickness, half * 2]} />
        <meshStandardMaterial color="#d8c9a6" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* The half-finished cloth, growing from her seat along the warp. The
          box is a unit deep and SCALED each frame, so its length is one
          number rather than a rebuilt geometry. */}
      <mesh ref={clothMesh} name="village-loom-cloth" position={[0, LOOM_BUILD.warpY + 0.006, 0]} castShadow>
        <boxGeometry args={[LOOM_BUILD.stripWidth * 1.06, LOOM_BUILD.clothThickness, 1]} />
        <meshStandardMaterial color={dyedWeave} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* The small frame of heddles she sits under — the one part of the old
          standing loom that stays. */}
      {[-LOOM_BUILD.heddleX, LOOM_BUILD.heddleX].map((px) => (
        <mesh key={px} position={[px, LOOM_BUILD.heddleY / 2, 0]} castShadow>
          <cylinderGeometry args={[LOOM_BUILD.heddleRadius, LOOM_BUILD.heddleRadius, LOOM_BUILD.heddleY, 5]} />
          <meshStandardMaterial color="#5f4526" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, LOOM_BUILD.heddleY, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[LOOM_BUILD.heddleRadius * 0.8, LOOM_BUILD.heddleRadius * 0.8, LOOM_BUILD.heddleX * 2, 5]} />
        <meshStandardMaterial color="#5f4526" roughness={0.95} />
      </mesh>
      {/* The shuttle, riding across the warp in her hand's own rhythm. */}
      <mesh ref={shuttle} name="village-loom-shuttle" position={[0, LOOM_BUILD.warpY + 0.035, 0.03]} castShadow>
        <boxGeometry args={LOOM_BUILD.shuttle} />
        <meshStandardMaterial color="#352316" roughness={0.9} />
      </mesh>
      {/* Completed, folded strips. Each is one reported take-off, with seeded history. */}
      <group name="village-loom-finished-cloth">
        {Array.from({ length: cfg.stackCap }, (_, i) => (
          <mesh key={i} ref={(mesh) => { stackMeshes.current[i] = mesh }} position={loomStackPosition(i, waterSide)} castShadow>
            <boxGeometry args={[LOOM_BUILD.stripWidth, FOLDED_STRIP.thickness * 0.9, FOLDED_STRIP.length]} />
            <meshStandardMaterial color={dyedWeave} roughness={0.95} />
          </mesh>
        ))}
      </group>
      {/* Bundles remain where the direction sent him, beside that end's threads. */}
      {[-1, 1].map((sign, i) => (
        <group key={sign} ref={(bundle) => { endBundles.current[i] = bundle }} name={`village-loom-bundle-${sign < 0 ? 'upstream' : 'downstream'}`} position={[waterSide * 0.14, 0, sign * cfg.tendStand]} visible={false}>
          <LoomYarnBundle color={weave} />
        </group>
      ))}
      {/* The weaver, beside the warp at its middle, facing across it. */}
      <group ref={weaverGroup} name="village-weaver-body" position={[-waterSide * WEAVER_SIDE_OFFSET, 0, 0]} rotation={[0, waterSide * Math.PI / 2, 0]}>
        <Figure benchmarkId="loom/weaver" cloth={cloth} kneel pose={pose} limbs={weaverLimbs} />
      </group>
      {/* Her helper, on the water side of the threads. */}
      <group ref={helper} name="village-loom-helper" position={[waterSide * HELPER_SIDE_OFFSET, 0, 0]}>
        <Figure benchmarkId="loom/helper" cloth={weave} legs pose={helperPose} limbs={helperLimbs} gait={helperGait} handProp={
          <group ref={carriedBundle} name="village-loom-carried-bundle" visible={false}>
            <LoomYarnBundle color={weave} />
          </group>
        } />
      </group>
    </group>
  )
}

/** A wound hank with a pale tie, readable both in his hand and at the warp end. */
function LoomYarnBundle({ color }: { color: string }) {
  return (
    <group>
      <mesh position={[0, 0.065, 0]} castShadow>
        <boxGeometry args={[0.16, 0.13, 0.28]} />
        <meshStandardMaterial color={color} roughness={1} />
      </mesh>
      <mesh position={[0, 0.065, 0]}>
        <boxGeometry args={[0.17, 0.14, 0.035]} />
        <meshStandardMaterial color="#e4d4ab" roughness={1} />
      </mesh>
    </group>
  )
}

/**
 * THE WEAVER NAMES A DIRECTION (work-order 1157 item 7). One atom, through the
 * same §13.4 hearing gate as every other village voice, with the reading over
 * her head where the player can read it.
 *
 * SHE DOES NOT POINT AND DOES NOT MIME, which is why no gesture is raised here:
 * the meaning is carried by the helper's body walking that way along the warp.
 * An arm thrown after the word would offer a second reading — "over there" —
 * and that is the reading the whole station exists to prune.
 */
function speakLoomCall(
  camera: THREE.Camera,
  station: LoomStation,
  direction: LoomDirection,
  anchor: THREE.Group | null,
): void {
  const at = station.weaver
  const distance = placePlayerPosition.active
    ? Math.hypot(at.x - placePlayerPosition.x, at.z - placePlayerPosition.z)
    : Infinity
  const { utterance, plan } = conceptSpeech(direction, useGame.getState().vocabulary, distance, { bearing: speechBearing(camera, at) })
  playSpeech(plan)
  if (speechReach(distance).audible) {
    useGame.getState().hearUtterance(utterance)
    if (anchor) {
      speakOverhead('village-weaver', [utterance], anchor, { floor: true, seconds: speechLabelSeconds(1) })
    }
  }
}

/** Height factor of a child figure against a grown one. */
const KID_SCALE = CHILD_FIGURE_SCALE

/** The catch frame as the drawn hands show it (work-order 1176, dev read-back). */
interface TagCatchShot {
  clock: number
  catcher: number
  caught: number
  hand: string
  x: number
  y: number
  z: number
  /** The hand's surface off the caught child's trunk; ≤ 0 is on or in it. */
  gap: number
  handRadius: number
  catcherAt: { x: number; z: number }
  caughtAt: { x: number; z: number }
}

/** A frame late in the caught child's beat (work-order 1176, dev read-back). */
interface TagBeatShot {
  clock: number
  caught: number
  runner: number
  caughtAt: { x: number; z: number }
  runnerAt: { x: number; z: number } | null
  apart: number | null
  caughtPace: number
  runnerPace: number | null
  body: string
}

/** The world positions of a figure's two drawn hands, read off the scene graph. */
function worldHands(g: THREE.Object3D): Array<{ hand: string; x: number; y: number; z: number }> {
  const hands: Array<{ hand: string; x: number; y: number; z: number }> = []
  g.updateWorldMatrix(true, true)
  g.traverse((o) => {
    if (o.name !== 'hand-left' && o.name !== 'hand-right') return
    const w = new THREE.Vector3()
    o.getWorldPosition(w)
    hands.push({ hand: o.name, x: w.x, y: w.y, z: w.z })
  })
  return hands
}

/**
 * Speaks one moment of the children's bank game (work-order 687): the atom
 * through the §13.4 hearing curve, the reading over the speaker's head and the
 * gesture on its own arms, aimed at what the moment named — the water, a rock,
 * the bank or the boulder. The DISTANCE decides all three as one decision
 * (point 580), exactly as it does for every other village voice: an utterance
 * the player could not hear teaches him nothing however plainly he saw the arm.
 */
function speakBankUtterance(
  camera: THREE.Camera,
  said: BankUtterance,
  speaker: TagChild | undefined,
  anchor: THREE.Group | null,
  gesture: RefObject<GestureState> | undefined,
): void {
  if (!speaker || !gesture) return
  const distance = placePlayerPosition.active
    ? Math.hypot(speaker.x - placePlayerPosition.x, speaker.z - placePlayerPosition.z)
    : Infinity
  const options = registerOptions(bankVoiceRegister(said.moment))
  const reach = speechReach(distance, options.radius)
  const { utterance, plan } = conceptSpeech(said.concept, useGame.getState().vocabulary, distance, { bearing: speechBearing(camera, speaker), voice: 'child', ...options })
  playSpeech(plan)
  if (reach.audible) {
    useGame.getState().hearUtterance(utterance)
    if (anchor) {
      // THE NOTE LASTS AS LONG AS THE MOMENT DOES (work-order 1082). A word said
      // in passing is gone in `labelSeconds`, but the boulder's ROCK belongs to
      // the picture of a child standing on a stone: it is READ OFF that moment's
      // own hold rather than written down a second time in the balance file, so
      // lengthening the stand can never leave the child up there wordless.
      const seconds = bankLabelSeconds(said, speechLabelSeconds(1))
      speakOverhead(`kid-${said.speaker}`, [utterance], anchor, { floor: true, seconds, reach: options.radius })
    }
  }
  // A TOUCH BRINGS ITS OWN ARM. Its hand has to land on a drawn flank, and the
  // round solved that through the leaning trunk the renderer draws; re-deriving
  // the angles here from a world point through an upright shoulder puts the hand
  // centimetres off, which is the whole tolerance a contact has (work-order
  // 1065). Every other moment aims at what it names, exactly as before.
  const arm =
    said.arm ??
    aimAt(
      { x: speaker.x, z: speaker.z, yaw: speaker.facing },
      said.aim,
      // …plus whatever the speaker is STANDING ON (work-order 1080). `aimAt`
      // reads the shoulder as a world height and the aim as a world point, so a
      // child up on the boulder reported at ground level would point half a
      // metre over the stone it is naming.
      KID_SCALE * FIGURE_LIMBS.shoulderY + ((speaker as BankChild).lift ?? 0),
    )
  gesture.current = gestureIfHeard(distance, said.gesture, {
    ...arm,
    ...(said.hold ? { duration: said.hold } : {}),
    phase: said.speaker * 1.1,
  }, options.radius)
}

/**
 * The children's game of tag (design.md §19.10, point 480/351). One of them is
 * IT and chases the others; whoever is caught becomes the new IT. The behaviour
 * itself is the pure `tagGame` module — this component only feeds it the
 * settlement and draws the result.
 *
 * They RUN, so they carry legs (point 479; the walking loom helper does too):
 * the swing rides the DISTANCE each child covers at the cadence its own
 * short legs dictate, exactly as the fauna and the §2.5 silhouettes do — a
 * stopped child's legs are still, and the body dips onto the stance leg instead
 * of riding a wall-clock bob. The sprint therefore reads three ways at once: the
 * LEG CADENCE, the SPEED, and the POSTURE — a forward lean while running flat
 * out, upright and near-still while recovering, which is the reading that
 * survives at any distance the cadence no longer resolves at.
 *
 * A bank village stages its bank round here; ports and bankless villages
 * stage wordless tag (the catcher's one "ha" cry is no word). Only a bank round
 * can emit an utterance.
 */
function Kids({
  x,
  z,
  playRadius,
  count,
  seed,
  cloth,
  colliders,
  radius,
  stage,
  bank,
  observed,
  childBodies,
}: {
  x: number
  z: number
  /** How far from (x, z) the tag group may roam — its own play ground (point
   *  481). The bank round walks the whole settlement instead. */
  playRadius: number
  count: number
  seed: number
  cloth: string[]
  colliders: Collider[]
  radius: number
  /** The children's BANK STAGE (work-order 687): the two play rocks, the water,
   *  an ordinary boulder and their own quarter. Given one, the group plays the
   *  bank game; without one — a village with no river — it keeps the tag round
   *  the port cities inherit in their own point. */
  stage: BankStage | null
  /** The settlement's river bank, where it has one: what makes its walkable
   *  region a lobe rather than a circle, and where the shore begins. */
  bank: PlaceRiverBank | null
  /** Scene grounds the boundary keeps observer room around (work-order 1252). */
  observed?: readonly ObservedGround[]
  /** Where the settlement can find the children (work-order 688). The adults'
   *  own work reads it to keep DIG out of a passing child's ear; the bodies are
   *  the live ones this component moves, so nothing is copied per frame. */
  childBodies: RefObject<readonly InhabitantBody[]>
}) {
  const { visit } = usePlaceVisitScope()
  const groundHeight = usePlaceGround()
  const camera = useThree((state) => state.camera)
  const refs = useRef<Array<THREE.Group | null>>([])
  // The world leg length these children walk on, and the cadence it dictates.
  const legLength = FIGURE_LIMBS.hipY * KID_SCALE
  const cadence = useMemo(() => gaitCadence(legLength), [legLength])

  // The body each child presents to every other inhabitant (point 578), and the
  // whole settlement's registry — claimed BEFORE the world below, because the
  // chase steers by both (point 657).
  const speechFloor = useContext(SpeechFloorContext)
  const bodySet = useContext(InhabitantBodiesContext)
  const bodies = useInhabitantBodies(count, { scale: KID_SCALE })
  // Which bodies are the game's own playmates, for the world's occupied rules.
  const kidIndex = useMemo(() => new Set(bodies), [bodies])
  // ... and the same bodies published to the settlement, so the adults' work can
  // hold a word while one of them walks past (work-order 688).
  useEffect(() => {
    childBodies.current = bodies
    return () => {
      childBodies.current = []
    }
  }, [bodies, childBodies])

  // The settlement as the chase sees it: ONE predicate for the colliders, the
  // fire ring (a collider like any other), the walkable rim and, in the tag
  // round, the PLAY GROUND and the wedge carve — so a child can never end a step
  // where a walker may not stand, and a tag group never wanders out into the
  // adults' earshot (point 481.4; the bank round roams the whole settlement,
  // below) — and beside
  // it the OTHER INHABITANTS' BODIES as ground the chase walks round (point
  // 657): without that, a child whose way crossed an adult standing in the
  // ground read it as open, walked into the body, and the separation pushed it
  // straight back out — walking on the spot, the user's own report.
  const world = useMemo<BankWorld>(() => {
    const rim = Math.max(1, radius - NPC_RADIUS * 2)
    // The ground between two boundaries that pinch below a passage is not
    // offered to the chase at all (point 657): the reported village carried a
    // dead-end slot between two hut clearances and a corridor a
    // rim-straddling hut closes to nothing, and every live red window of the
    // measurement sat in one of the two — evaders pacing the pinch, groups
    // herding into the corridor. See `buildWedgeCarve`.
    // THE BANK ROUND WALKS THE WHOLE SETTLEMENT (work-order 687): its quarter is
    // where the group ROAMS, not a wall it is kept behind — the cycle takes it
    // down to the water and back. The tag round keeps its bounded ground.
    const region = stage ? { x: 0, z: 0, radius: rim } : { x, z, radius: playRadius }
    // ...AND ONLY THE TAG ROUND IS KEPT OUT OF THEM. The carve answers the
    // CHASE's failure (point 657): a fixed target behind a pinch herded the
    // group into a dead-end slot and it walked on the spot there. The bank round
    // has no such steering — it roams on a drifting heading, runs an open lane
    // and otherwise walks a PLANNED way across the village — and for that walk
    // the carve is a wall in the wrong place: measured at the verification's own
    // seed, the only route from the children's quarter to the bank runs through
    // one carved wedge, so the group stood in a pocket for the whole gather and
    // never came down to the water. The child-motion gate judges this round in
    // the bambara village and stays green without it.
    const carve = stage ? () => false : buildWedgeCarve(colliders, NPC_RADIUS, region)
    // AND THE SETTLEMENT IS NOT A CIRCLE WHERE IT STANDS ON A RIVER. A village
    // with a bank grows a lobe out to the water (`boundary.ts`), and the two
    // play rocks stand ON that lobe: measured on all three river villages they
    // sit 32.5 m from the middle while the plain walkable radius is 28 and the
    // children's own rim 27.4. Held to the circle, the group could not reach its
    // own stage at all — the gather timed out at the rim, the run opened with
    // everybody bunched four metres short of the stones, the catcher swept the
    // lot in seconds and the cycle ended without a single child on the bank.
    // That is the round the traveller frame photographed empty. So the bank
    // round walks the SAME shape the player does — inset by its own footprint —
    // and is kept off the shore, which is ground that slopes into the water.
    const bounds = { radius, bank, observed }
    const onGround = stage
      ? (px: number, pz: number) =>
          insidePlace(bounds, px, pz, NPC_RADIUS * 2) && standsOnGroundPlate(bank, px, pz, NPC_RADIUS)
      : (px: number, pz: number) =>
          Math.hypot(px, pz) <= rim && Math.hypot(px - region.x, pz - region.z) <= region.radius
    const blocked = (px: number, pz: number) =>
      !onGround(px, pz) || !standingClear(colliders, px, pz, NPC_RADIUS) || carve(px, pz)
    // THE WAY ROUND THE VILLAGE, for the one long walk the round has (work-order
    // 687): the RIVER call sends the group from its own quarter down to the
    // bank, and where the quarter lies across the built ground from the water
    // that is forty metres past huts, fences and compounds — the mandinka
    // village, where a locally steering group pressed into the first wall and
    // never reached the stage at all. The same grid the adults' errands cross
    // the village by, built from the same boundary and the same colliders the
    // step above obeys, so a route can never lead where the step is refused.
    // Only a settlement that plays the bank round pays for it.
    const nav = stage ? buildPlaceNavGrid(bounds, colliders, NPC_RADIUS) : null
    // AND NARROWED BY THE STEP'S OWN PREDICATE — the SAME `onGround`, not a
    // second expression that happens to agree today (points 129/378). What it
    // actually adds is the shore: the grid reads the boundary and the colliders,
    // so the bank lobe it calls walkable runs on down the sloping shore into the
    // water. The boundary half is already implied — `buildPlaceNavGrid` tests it
    // at `margin + slack`, strictly stronger than the `margin` here — and
    // passing it costs nothing while making the invariant one predicate deep
    // instead of two that must be kept in step. `routing.test.ts` asserts it:
    // every cell the planner calls free is ground the step accepts.
    //
    // The wedge carve is deliberately NOT part of this — measured over five
    // layouts of the bambara village it disconnects the bank from the village on
    // three of them — and with a stage it is switched off altogether (above).
    if (nav) navRestrict(nav, onGround)
    return {
      radius: region.radius,
      centerX: region.x,
      centerZ: region.z,
      childRadius: NPC_RADIUS,
      blocked,
      lineBlocked: nav
        ? (ax: number, az: number, bx: number, bz: number) => !navClearBetween(nav, ax, az, bx, bz)
        : undefined,
      route: nav ? (from: NavPoint, to: NavPoint) => findPlaceRoute(nav, from, to) : undefined,
      // WHICH BODIES ARE A CHILD'S WALLS: everybody OUTSIDE the game — adults,
      // porters, errand walkers, the standing and slow-crossing figures the
      // measured red windows coincided with — and NEVER a playmate. Both
      // alternatives were measured and rejected (12.08.2026): playmates as
      // mutual walls degraded the game itself (maasai worst child 0.48 %
      // against the 0.25 % gate — two movers re-decide against each other
      // every frame and dance in place), and a one-sided yield read 0.70 % on
      // bambara. Child-child contact stays the separation pass's job, which
      // held it at 0.00-0.03 % on every shipped village.
      occupied: (_self, _partner, px, pz) =>
        groundOccupied(
          bodySet,
          px,
          pz,
          balance.villageLife.separation,
          // The child's OWN body radius, so the line is the pair's contact.
          balance.villageLife.separation.bodyRadius * KID_SCALE,
          (b) => kidIndex.has(b),
        ),
      // The escape lands on ground the GAME calls free, not merely out of the
      // huts: a collider-only nudge teleported a child clean out of its own play
      // ground once the ground moved in among the buildings (point 524), and the
      // `tag-inside` invariant then fired every frame. Roomy ground first (an
      // escape direction, not a slot), any free spot inside the ground second.
      nudge: (px, pz) => {
        const roomy = nudgeWhere(
          px,
          pz,
          (ax, az) => !blocked(ax, az) && spawnPointFree(colliders, ax, az, NPC_RADIUS),
        )
        const r = roomy.found ? roomy : nudgeWhere(px, pz, (ax, az) => !blocked(ax, az))
        return { x: r.pos[0], z: r.pos[1], found: r.found }
      },
    }
  }, [colliders, radius, x, z, playRadius, bodySet, kidIndex, stage, bank, observed])

  // Each visit spawns one game on validated ground inside its own quarter.
  const round = usePlaceVisitMemo(() => {
    const rand = mulberry32((seed + 5171) >>> 0)
    const spots = Array.from({ length: count }, (_, i) => {
      const a = (i / Math.max(1, count)) * Math.PI * 2
      const spot = world.nudge(x + Math.cos(a) * 2.4, z + Math.sin(a) * 2.4)
      return { x: spot.x, z: spot.z }
    })
    if (stage) {
      const bank = createBankGame(spots, rand, { ...balance.villageLife.tag, ...balance.villageLife.bankGame })
      // The group is found at its rocks, not in a silent roam (work-order 1250).
      if (balance.villageLife.bankGame.visitOpensAtBank) openVisitAtBank(bank, stage, balance.villageLife.bankGame, world)
      return { bank, game: null, children: bank.children as TagChild[], rand }
    }
    const game = createTagGame(spots, rand, balance.villageLife.tag)
    return {
      bank: null,
      game,
      children: game.children,
      rand,
    }
    // `world` carries the collider set, so it is the only dependency needed for it.
  }, [x, z, count, seed, world, stage])
  const game = round.game
  const children = round.children

  const gestures = useRef<Array<RefObject<GestureState>>>([])
  if (gestures.current.length !== count) {
    gestures.current = Array.from(
      { length: count },
      (_, i) => gestures.current[i] ?? { current: restGesture() },
    )
  }

  // Each child's drawn facing while it glances at the traveller (§19.10).
  const childYaws = useRef<number[]>([])
  const childSettling = useRef<boolean[]>([])
  // One gait phase ref per child, handed to its Figure.
  const gaits = useRef<Array<RefObject<number>>>([])
  if (gaits.current.length !== count) {
    gaits.current = Array.from({ length: count }, (_, i) => gaits.current[i] ?? { current: 0 })
  }
  // ...and one PHASE OFFSET per child, which is how a stopped child plants its
  // feet without the walk it resumes snapping back (work-order 1065). The walked
  // distance keeps running the gait; the offset absorbs the settling, so it is
  // still there when the child sets off again and the cycle simply carries on.
  const gaitOffsets = useRef<number[]>([])
  if (gaitOffsets.current.length !== count) {
    gaitOffsets.current = Array.from({ length: count }, (_, i) => gaitOffsets.current[i] ?? 0)
  }
  // THE WORD'S OWN FRAME (work-order 1065). Where the DRAWN hand stood in the
  // very frame the tap was uttered — captured here rather than sampled from
  // outside, because a sampler reading every second frame catches that one
  // frame only by luck, and the check then went red or green at random on the
  // same code.
  const tapOpening = useRef<{
    tapper: number
    end: BankEnd
    clock: number
    x: number
    y: number
    z: number
    drawnPitch: number
    writtenPitch: number
    /** How far the word had to carry, in metres, or null with no traveller in
     *  the place. A gesture reaches exactly as far as the voice (point 580), so
     *  a tap spoken beyond the hearing radius is deliberately ARMLESS — without
     *  this number a check measuring its hand reads a resting arm and blames
     *  the touch (work-order 1065). */
    heardFrom: number | null
  } | null>(null)
  // Dev-only shutter latch: retain an actual charge boundary, without staging bodies.
  const chargeCapture = useRef({ armed: false, held: false })
  const arrivalOpenings = useRef<Array<typeof tapOpening.current>>([])
  const poses = useRef<Array<RefObject<FigurePose | null>>>([])
  if (poses.current.length !== count) {
    poses.current = Array.from(
      { length: count },
      (_, i) =>
        poses.current[i] ?? {
          current: { left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 },
        },
    )
  }
  // These children's poses are written HERE, so their pivots are written here
  // too — a pose left for the figure's own callback is drawn a frame late, and
  // the tap has to be on the stone in the frame the word falls (work-order
  // 1065).
  const limbs = useRef<Array<RefObject<FigureLimbs | null>>>([])
  if (limbs.current.length !== count) {
    limbs.current = Array.from({ length: count }, (_, i) => limbs.current[i] ?? { current: null })
  }
  // THE TAG ROUND'S READING (work-order 1176): which arm each child's grab
  // reaches with (kept, so the arm never flickers between sides), the trunk turn
  // that grab was aimed through (held while the hand fades), the catch count the
  // last frame saw, and the pitch roll of the catcher's cry.
  const grabSides = useRef<Array<ArmSide | null>>([])
  const grabTurns = useRef<number[]>([])
  // The glTF body's own (natural-villager-motion steps 15/16): each child's
  // eased slump and readied arm, and its level grab while the hand is out.
  const bodyWeights = useRef<TagBodyWeights[]>([])
  const bodyAims = useRef<Array<GrabAim | null>>([])
  const seenTags = useRef(0)
  const cryRand = usePlaceVisitMemo(() => mulberry32((seed + 9127) >>> 0), [seed])
  // Dev-only shutter on the catch (work-order 1176): `catch` holds the very
  // frame the hand lands, `beat` a frame late in the caught child's stand.
  const catchCapture = useRef<{ armed: 'catch' | 'beat' | null; held: boolean; pending: boolean }>({
    armed: null,
    held: false,
    pending: false,
  })
  const catchShot = useRef<TagCatchShot | null>(null)
  const beatShot = useRef<TagBeatShot | null>(null)

  useLayoutEffect(() => {
    for (const gesture of gestures.current) gesture.current = restGesture()
    for (const gait of gaits.current) gait.current = 0
    for (const pose of poses.current) {
      pose.current = { left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 }
    }
    childYaws.current = []
    childSettling.current = []
    gaitOffsets.current.fill(0)
    grabSides.current = []
    grabTurns.current = []
    bodyWeights.current = []
    bodyAims.current = []
    seenTags.current = 0
    tapOpening.current = null
    arrivalOpenings.current = []
    chargeCapture.current = { armed: false, held: false }
    catchCapture.current = { armed: null, held: false, pending: false }
    catchShot.current = null
    beatShot.current = null
  }, [visit])

  usePlaceFrame('place-behaviour', (_, rawDt) => {
    if (isLifeFrozen()) return
    if (import.meta.env.DEV && (chargeCapture.current.held || catchCapture.current.held)) return
    const dt = Math.min(rawDt, 0.1)
    const beforeSteering = children.map(({ x, z, nudges }) => ({ x, z, nudges }))
    let spoken: BankUtterance | null = null
    world.floor = speechFloor ?? undefined
    if (round.bank) {
      // THE TRAVELLER IS AN OBSTACLE, NEVER A STOP (work-order 687 item 7): the
      // children steer round him — with one extra radius over a villager's body,
      // because they are shy of the stranger — and the game goes on.
      world.stranger = placePlayerPosition.active
        ? { x: placePlayerPosition.x, z: placePlayerPosition.z, radius: PLAYER_RADIUS }
        : null
      const wasReturning = round.bank.returnFor !== null
      spoken = stepBankGame(
        round.bank,
        dt,
        { ...balance.villageLife.tag, ...balance.villageLife.bankGame },
        stage!,
        world,
        round.rand,
      )
      if (import.meta.env.DEV && chargeCapture.current.armed && wasReturning &&
          round.bank.returnFor === null && round.bank.children.filter((c) => c.role === 'catcher').length >= 2) {
        chargeCapture.current.held = true
      }
    } else if (game) {
      stepTagGame(game, dt, balance.villageLife.tag, world)
    }
    separateChildren(bodySet, bodies, children, beforeSteering, dt, world, round.bank)
    // BOTH CLOCKS TICK ONCE A FRAME, AND THE GESTURE'S TICK COMES FIRST
    // (work-order 1065). The gestures used to be advanced in the pose loop
    // BELOW, after the word had already started one — so a gesture issued with
    // an utterance lost a whole dt to the very frame that began it, while
    // `bankGame` subtracts the tap's hold only from the next frame on. The
    // gesture then ran one frame ahead of its own hold for the rest of it, and
    // the arm was measured swinging back out 0.01 s before the hold ended, 10.6
    // cm off the stone with ROCK still falling. Advancing here means the new
    // utterance's gesture is only READ below, never advanced in its own frame:
    // the fade-out begins exactly at the hold's end.
    for (const gesture of gestures.current) gesture.current = advanceGesture(gesture.current, dt)
    if (spoken) {
      speakBankUtterance(camera, spoken, children[spoken.speaker], refs.current[spoken.speaker], gestures.current[spoken.speaker])
    }
    // A catch this frame: the tag count only ever grows within one game, so a
    // fresh game (its count back at zero) is never mistaken for one.
    const caughtNow = !!game && game.tags > seenTags.current
    if (game) seenTags.current = game.tags
    const tagCfg = balance.villageLife.tag
    // THE CATCHER'S CRY (work-order 1176): one wordless `ha` in the child
    // register for each catch, never the caught child's. Nothing is heard into
    // the memory and nothing is shown — sound only — and a cry that would fall
    // into an exchange holding the floor is dropped, not deferred.
    if (game && game.cries.length > 0) {
      const held = (c: TagChild) => !!speechFloor?.holdsFloor({ x: c.x, z: c.z, register: 'talk' })
      for (const i of takeCries(game, held)) {
        const kid = children[i]
        const distance = placePlayerPosition.active
          ? Math.hypot(kid.x - placePlayerPosition.x, kid.z - placePlayerPosition.z)
          : Infinity
        playTagCry(
          cryPlan(distance, {
            bearing: speechBearing(camera, kid),
            reach: tagCfg.cryReach,
            gain: tagCfg.cryGain,
            seconds: tagCfg.crySeconds,
            pitchSpread: tagCfg.cryPitchSpread,
            roll: cryRand(),
          }),
        )
      }
    }
    // THE WORD'S OWN FRAME (work-order 1065). The tap is captured below, once
    // this frame's pose has been written AND applied — that is the picture the
    // player sees the word fall over, and the frame the whole claim rests on.
    const openedTouch = import.meta.env.DEV && spoken && spoken.gesture === 'touch' ? spoken.speaker : -1
    children.forEach((c, i) => {
      const g = refs.current[i]
      if (!g) return
      // A CHILD THAT STANDS STANDS ON BOTH FEET (work-order 1065). While it is
      // held, the offset is moved so the drawn phase reaches the neutral stance;
      // the dip that phase carried is what put the tapping hand 7 cm off its
      // stone, because the reach is solved at a height the body lift then took
      // away.
      const walking = gaitPhase(c.walked, cadence)
      if (c.held) {
        gaitOffsets.current[i] = restingPhase(walking + gaitOffsets.current[i], dt) - walking
      }
      const phase = walking + gaitOffsets.current[i]
      gaits.current[i].current = phase
      // THE HEIGHT IS THE GAME'S, NOT THE VIEW'S (work-order 1080). What stood
      // here was a constant 0.32 m switched on by a flag — a child hovering
      // beside a stone rather than standing on one. The climb now carries its
      // own lift in metres, taken from the boulder the child is actually on, and
      // this only draws it.
      // The stride's own drop onto the stance leg is the figure's (placeFigure /
      // skinnedFigure): the group stands on the ground, plus any climb.
      const lift = round.bank ? bankChildBodyLift(c as BankChild, 0, bankChildTouching(round.bank, i)) : 0
      g.position.set(c.x, groundHeight(c.x, c.z) + lift, c.z)
      // A TAGGED CHILD IS OUT OF PLAY (work-order 687 item 3, redrawn in 1239):
      // it stands at full height in the caught slump — trunk leaned forward,
      // arms hanging plumb — rather than the former squat, which read as a fall
      // or a bow. Written in the pose below rather than as a prop, because the
      // state changes inside the frame loop and a re-render per tag would be
      // the wrong tool.
      const slumped = (c as BankChild).slumped === true
      // The eased FACING, not the raw travel heading: the body turns into a new
      // direction rather than snapping about-face inside one frame. A child
      // that stands may stare a moment longer at the traveller (design.md
      // §19.10) on the game's own turn rate; one caught, up on a stone or
      // speaking is exempt, and a running one keeps running.
      const stare = noticeStep(placeNoticeBoard, `child:${i}`, c, placePlayerPosition,
        { child: true, exempt: slumped || lift > 0 || isGesturing(gestures.current[i].current) }, balance.villageLife.notice, dt)
      // A glance cut off by an exemption eases back on the same rate (settleYaw).
      const childTurn = balance.villageLife.tag.turnRate * dt
      let drawn: number
      if (glanceActive(stare)) {
        drawn = glanceYaw(stare, childYaws.current[i] ?? c.facing, c, placePlayerPosition, childTurn, c.facing)
        childSettling.current[i] = true
      } else {
        const settled = settleYaw(childYaws.current[i], c.facing, childSettling.current[i] === true, childTurn)
        drawn = settled.yaw
        childSettling.current[i] = settled.easing
      }
      childYaws.current[i] = drawn
      g.rotation.y = drawn
      intendHeading(g, glanceActive(stare) && stare.glance > 0 ? bearingTo(c, placePlayerPosition) : c.heading, c.pace > 0)
      const pose = poses.current[i].current
      if (!pose) return
      // The chase's posture and the speaker's arms on ONE body: the gesture owns
      // the arms and the shake, the run owns the lean. Writing the pose (rather
      // than handing the Figure its gesture ref) is what lets the two combine —
      // a figure with a pose ignores its gesture, so the pose must carry it.
      // Only READ here: this frame's advance already ran above, before the
      // word could start a new gesture (work-order 1065).
      const gesture = gestures.current[i]
      const weights = (bodyWeights.current[i] ??= newTagBodyWeights())
      if (game) {
        // THE TAG ROUND READS AT A GLANCE (work-order 1176). The chaser reaches
        // for its quarry from the commit distance in, re-aimed every frame; on
        // the catch frame the catcher's hand is aimed once more at the child it
        // caught and let go from there. Everyone else lets a grab fade.
        const quarry =
          i === game.chaser && grabDue(game, tagCfg)
            ? children[game.target]
            : caughtNow && i === game.immune && gesture.current.kind === 'touch'
              ? children[game.chaser]
              : null
        if (quarry) {
          const aim = grabAim(
            { x: c.x, z: c.z, facing: c.facing },
            quarry,
            // The lean the pose below draws while the hand is out.
            Math.max(c.lean, TOUCH_LEAN),
            KID_SCALE,
            tagCfg.gazeTurnMax,
            grabSides.current[i] ?? null,
          )
          grabSides.current[i] = aim.side
          grabTurns.current[i] = aim.turn
          // the glTF body's own grab: level at its shoulder, through the run's
          // own capped lean, onto the quarry's surface (step 15)
          const level = grabAim(
            { x: c.x, z: c.z, facing: c.facing },
            quarry,
            Math.min(c.lean, VILLAGER_POSE.tagChaser.leanMax),
            KID_SCALE,
            tagCfg.gazeTurnMax,
            weights.side,
            { elevation: VILLAGER_POSE.tagChaser.reachElevation, reachMax: VILLAGER_POSE.tagChaser.reachMax },
          )
          bodyAims.current[i] = level
          handOverArm(weights, level.side, pose.body)
          gesture.current = steerGrab(gesture.current, aim)
          if (i !== game.chaser) gesture.current = steerGrab(gesture.current, null)
        } else {
          gesture.current = steerGrab(gesture.current, null)
        }
        if (gesture.current.kind !== 'touch') {
          grabSides.current[i] = null
          bodyAims.current[i] = null
        }
        const reach = gesture.current.kind === 'touch' ? gestureEnvelope(gesture.current) : 0
        const gaze = i === game.chaser ? chaserGaze(game, tagCfg) : 0
        const turn = (grabTurns.current[i] ?? 0) * reach + gaze * (1 - reach)
        // the glTF body's readied arm and caught hold, eased (steps 15/16)
        weights.prepare = easeWeight(weights.prepare, i === game.chaser && prepareDue(game, tagCfg), readySeconds(), dt)
        weights.reach = easeWeight(weights.reach, !!bodyAims.current[i], VILLAGER_POSE.tagChaser.prepareSeconds, dt)
        weights.slump = easeWeight(weights.slump, tagBody(game, i) === 'caught', VILLAGER_POSE.caughtSlump.settleSeconds, dt)
        easeHandover(weights, dt)
        const bearing = quarry
          ? Math.atan2(Math.sin(Math.atan2(quarry.x - c.x, quarry.z - c.z) - c.facing), Math.cos(Math.atan2(quarry.x - c.x, quarry.z - c.z) - c.facing))
          : quarryBearing(game, i)
        holdBearing(weights, bearing)
        if (weights.prepare <= 0 && weights.reach <= 0 && !bodyAims.current[i]) weights.side = null
        else weights.side ??= bearing >= 0 ? 'left' : 'right'
        const drawn = tagFigurePose(tagBody(game, i), gesturePose(gesture.current), gestureEnvelope(gesture.current), c.lean, turn, tagCfg, {
          weights,
          aim: bodyAims.current[i] ?? null,
          bearing,
        })
        pose.left = drawn.left
        pose.right = drawn.right
        pose.turn = drawn.turn
        copyPoseExtras(pose, drawn)
        pose.lean = drawn.lean
      } else {
        weights.slump = easeWeight(weights.slump, slumped, VILLAGER_POSE.caughtSlump.settleSeconds, dt)
        const drawn = bankFigurePose(slumped, gesturePose(gesture.current), c.lean, tagCfg, weights.slump)
        pose.left = drawn.left
        pose.right = drawn.right
        pose.turn = drawn.turn
        copyPoseExtras(pose, drawn)
        pose.lean = drawn.lean
      }
      applyFigurePose(limbs.current[i]?.current ?? null, pose)
      // THE CATCH FRAME, read off the drawn hands (work-order 1176, the same
      // read-back as the tap's): the catcher's hand against the caught child.
      if (import.meta.env.DEV && game && caughtNow && i === game.immune) {
        const caught = children[game.chaser]
        const hands = worldHands(g)
        const ground = groundHeight(caught.x, caught.z)
        const best = hands
          .map((h) => ({ ...h, gap: handGapToBody([h.x, h.y, h.z], caught, KID_SCALE, ground) }))
          .sort((a, b) => a.gap - b.gap)[0]
        catchShot.current = best
          ? {
              clock: game.clock,
              catcher: i,
              caught: game.chaser,
              hand: best.hand,
              x: best.x,
              y: best.y,
              z: best.z,
              gap: best.gap,
              handRadius: FIGURE_LIMBS.handRadius * KID_SCALE,
              catcherAt: { x: c.x, z: c.z },
              caughtAt: { x: caught.x, z: caught.z },
            }
          : null
      }
      if (i === openedTouch) {
        g.updateWorldMatrix(true, true)
        const hands: Array<{ x: number; y: number; z: number; pitch: number }> = []
        g.traverse((o) => {
          if (o.name !== 'hand-left' && o.name !== 'hand-right') return
          const w = new THREE.Vector3()
          o.getWorldPosition(w)
          hands.push({ x: w.x, y: w.y, z: w.z, pitch: o.parent ? o.parent.rotation.x : 0 })
        })
        // The RAISED hand is the one doing the touching; the other hangs.
        const best = hands.sort((a, b) => b.y - a.y)[0]
        const opening: typeof tapOpening.current = best
          ? {
              tapper: i,
              end: Math.hypot(spoken!.aim.x - stage!.upstream.x, spoken!.aim.z - stage!.upstream.z) < 0.01
                ? 'upstream' : 'downstream',
              clock: round.bank!.clock,
              x: best.x,
              y: best.y,
              z: best.z,
              drawnPitch: best.pitch,
              writtenPitch: pose.left.pitch,
              heardFrom: placePlayerPosition.active
                ? Math.hypot(c.x - placePlayerPosition.x, c.z - placePlayerPosition.z)
                : null,
            }
          : null
        if (spoken?.moment === 'arrival') arrivalOpenings.current[i] = opening
        else tapOpening.current = opening
      }
    })
    // The dev shutter (work-order 1176): hold the catch frame itself, or a
    // frame late in the caught child's beat, once it has been drawn.
    if (import.meta.env.DEV && game && catchCapture.current.armed) {
      const cap = catchCapture.current
      if (cap.armed === 'catch' && caughtNow && catchShot.current) cap.held = true
      if (cap.armed === 'beat') {
        if (caughtNow) cap.pending = true
        const pause = Math.min(tagCfg.caughtPauseSeconds, tagCfg.immunitySeconds)
        if (cap.pending && game.pauseFor > 0 && game.pauseFor <= pause * 0.35) {
          const caught = children[game.chaser]
          const runner = game.immune >= 0 ? children[game.immune] : null
          beatShot.current = {
            clock: game.clock,
            caught: game.chaser,
            runner: game.immune,
            caughtAt: { x: caught.x, z: caught.z },
            runnerAt: runner ? { x: runner.x, z: runner.z } : null,
            apart: runner ? Math.hypot(runner.x - caught.x, runner.z - caught.z) : null,
            caughtPace: caught.pace,
            runnerPace: runner ? runner.pace : null,
            body: tagBody(game, game.chaser),
          }
          cap.held = true
        }
      }
    }
  })

  // The children for the bug report's `placeLife` section, in every build: the
  // same round `__placeTag` reports, read through a channel that ships.
  usePlaceLifeSource('kids', () => {
    const bank = round.bank
    const quarries = new Set(bank ? bank.children.filter((c) => c.role === 'catcher').map((c) => c.quarry) : [])
    const roleOf = (i: number): PlaceLifeTagRole => {
      if (bank) return bank.children[i]?.role === 'catcher' ? 'chaser' : quarries.has(i) ? 'target' : 'free'
      return i === game!.chaser ? 'chaser' : i === game!.target ? 'target' : 'free'
    }
    const inhabitants: PlaceLifeInhabitant[] = children.map((c, i) => {
      const bc = c as BankChild
      const pose = bank
        ? bc.slumped ? 'slumped' : bc.climb && bc.climb !== 'none' ? `climb:${bc.climb}` : bc.role
        : tagBody(game!, i)
      return {
        id: `kids/${i}`,
        kind: 'child',
        x: c.x,
        z: c.z,
        // The commanded pace along the heading.
        velocity: { x: Math.sin(c.heading) * c.pace, z: Math.cos(c.heading) * c.pace },
        yaw: c.facing,
        pose,
        child: {
          tagRole: roleOf(i),
          pinned: c.pinned > 0,
          pinnedSeconds: c.pinned,
          noProgressSeconds: c.anchorFor,
          nudges: c.nudges,
          carried: c.carried,
          held: c.held,
          ...(bank ? { bankRole: bc.role } : {}),
        },
      }
    })
    return {
      inhabitants,
      tag: {
        round: bank ? 'bank' : 'tag',
        playing: bank ? bank.playing : game!.playing,
        chaser: bank ? bank.children.findIndex((c) => c.role === 'catcher') : game!.chaser,
        target: bank ? (bank.children.find((c) => c.role === 'catcher')?.quarry ?? -1) : game!.target,
        tags: bank ? bank.tags : game!.tags,
        chaserFor: bank ? bank.phaseFor : game!.chaserFor,
        phase: bank ? bank.phase : null,
      },
      ...(stage
        ? {
            geography: {
              bank: { x: stage.water.x, z: stage.water.z },
              upstream: { x: stage.upstream.x, z: stage.upstream.z },
              downstream: { x: stage.downstream.x, z: stage.downstream.z },
              teachingStone: { ...stage.boulder },
            },
          }
        : {}),
    }
  })

  // Dev hook for the headless verification (CLAUDE.md §7.2): the live game.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    const bank = round.bank
    w.__placeHoldCharge = (armed: boolean) => { chargeCapture.current = { armed, held: false } }
    // The catch shutter (work-order 1176): `catch`, `beat`, or null to release.
    w.__placeHoldCatch = (armed: 'catch' | 'beat' | null) => {
      catchCapture.current = { armed, held: false, pending: false }
    }
    // Where each drawn hand of child `i` stands, in the world and in the
    // child's own body frame (body heights: +z forward, +y up) — the catcher's
    // forward arms are read off these pivots, not assumed (work-order 1176).
    w.__placeTagHands = (i: number) => {
      const g = refs.current[i]
      if (!g) return null
      g.updateWorldMatrix(true, true)
      return worldHands(g).map((h) => {
        // The outer group is unscaled (metres); the figure inside it is drawn at
        // the child's scale, so body heights are metres over that scale.
        const local = g.worldToLocal(new THREE.Vector3(h.x, h.y, h.z)).divideScalar(KID_SCALE)
        return { ...h, local: { x: local.x, y: local.y, z: local.z } }
      })
    }
    // ONE HOOK FOR BOTH ROUNDS. The live child-motion check reads this shape,
    // and it must not have to know which game a settlement plays: the bank round
    // reports its own catcher, quarry, tags and clocks under the same names.
    w.__placeTag = () => ({
      playing: bank ? bank.playing : game!.playing,
      chaser: bank ? bank.children.findIndex((c) => c.role === 'catcher') : game!.chaser,
      target: bank
        ? (bank.children.find((c) => c.role === 'catcher')?.quarry ?? -1)
        : game!.target,
      tags: bank ? bank.tags : game!.tags,
      chaserFor: bank ? bank.phaseFor : game!.chaserFor,
      /** The bank round's own phase, for a check that wants to know what it is
       *  looking at; null in the tag round. */
      phase: bank ? bank.phase : null,
      // How far the round has come and whether a word waits for the floor, so
      // a silent round names whether it is stalled or only muted.
      cycles: bank ? bank.cycles : null,
      runs: bank ? bank.runs : null,
      pendingWords: bank ? bank.pending.map((u) => u.concept) : null,
      chargeHeld: chargeCapture.current.held,
      // The tag round's catch reading (work-order 1176); null in the bank round.
      pauseFor: game ? game.pauseFor : null,
      // Where the glTF chaser readies its arm and where it commits to the grab
      // (natural-villager-motion step 15), so a check can read either window.
      prepareDistance: VILLAGER_POSE.tagChaser.prepareDistance,
      commitDistance: balance.villageLife.tag.commitDistance,
      immune: game ? game.immune : null,
      catchHeld: catchCapture.current.held,
      catchShot: catchShot.current,
      beatShot: beatShot.current,
      catcherLine: bank && stage ? {
        rock: rockAt(stage, otherEnd(bank.from)),
        tapper: bank.tapper,
        children: bank.children.flatMap((c, i) => c.role === 'catcher' ? [{
          index: i, x: c.x, z: c.z,
          station: stationAt(stage, otherEnd(bank.from), bank.children.slice(0, i).filter((kid) => kid.role === 'catcher').length, balance.villageLife.bankGame),
        }] : []),
      } : null,
      /** The direction this run was announced in (work-order 1073), so a check
       *  can WAIT for the call it means to photograph instead of shooting the
       *  stretch and hoping. Null between runs, and in the tag round. The word
       *  itself travels with it: a check that only knows SOME child spoke
       *  cannot tell the taught direction from any other utterance in the
       *  round, and would pass on the wrong one. */
      direction: bank ? bank.direction : null,
      announcedWord: bank && bank.direction ? utteranceOf(bank.direction, useGame.getState().vocabulary) : null,
      // The game's OWN clock: the verification samples an interval of GAME,
      // never a count of frames, which buy different amounts of it per machine.
      clock: bank ? bank.clock : game!.clock,
      // Of that clock, the part actually PLAYED (point 656) — the game's own
      // count, so a check need not decide from a sampled flag which side of a
      // round's first frame an interval falls on.
      playedClock: bank ? bank.playedClock : game!.playedClock,
      // The radius a child's BODY occupies, so a live check can judge an overlap
      // against the real figure rather than against a guessed one (point 648).
      bodyRadius: balance.villageLife.separation.bodyRadius * KID_SCALE,
      children: children.map((c, i) => ({
        x: c.x,
        z: c.z,
        heading: c.heading,
        reserve: c.reserve,
        effort: c.effort,
        press: c.press,
        pace: c.pace,
        pinned: c.pinned,
        // How often the settlement had to pick this child up and set it down on
        // free ground (point 656). A live check needs it: the teleport is what
        // ENDS a snag, so without the count the correction reads as the child
        // having walked out of the pocket by itself.
        nudges: c.nudges,
        // And how far it was carried doing so (point 656). Nothing outside the
        // game can work this out: one frame vector holds the child's walking and
        // the settlement's correction added together, and `walked` is a scalar
        // that cannot say which way the legs went.
        carried: c.carried,
        // Standing because it was TOLD to (point 481), not because it stalled —
        // the difference between an obeyed stillness and the reported snag.
        held: c.held,
        // Where it is in the climb onto the off-game boulder, and how high its
        // feet stand (work-order 1080) — so a picture check can WAIT for the
        // frame in which a child is up on the stone rather than shooting the
        // roaming quarter and hoping.
        climb: (c as BankChild).climb ?? 'none',
        lift: (c as BankChild).lift ?? 0,
        // Caught in the bank round and standing out the run in the slump, so a
        // picture check can aim at a caught child rather than at any held one.
        // Null in the tag round.
        slumped: bank ? (c as BankChild).slumped : null,
        walked: c.walked,
        // And how much of that walking happened while the round was ON — the
        // settlement's own counter, for the same reason (point 656).
        walkedWhilePlaying: c.walkedWhilePlaying,
        // The arm this child is speaking WITH (work-order 1073). A call is three
        // things at one distance — sound, reading and arm — and the frame from
        // the spectator's stand has to prove the arm, not just the note; nothing
        // outside the game can read a live gesture off the drawn pose.
        gesture: ((g) => g && { kind: g.kind, t: g.t, duration: g.duration, bearing: g.bearing })(gestures.current[i]?.current),
        // How the body reads in the tag round (work-order 1176; null in the bank
        // round), and the trunk turn it is drawn with.
        body: game ? tagBody(game, i) : null,
        facing: c.facing,
        turn: poses.current[i]?.current?.turn ?? 0,
        // The glTF body's eased tag weights (natural-villager-motion steps
        // 15/16): how far the readied arm, the reach and the caught hold are in.
        bodyWeights: bodyWeights.current[i] ? { ...bodyWeights.current[i] } : null,
      })),
      /** The stone the off-game ROCK is climbed and spoken at, with the size the
       *  climb is played against (work-order 1080). Published rather than
       *  re-derived by the check, so the picture is judged against the boulder
       *  the settlement actually chose. Null where this round has no stage. */
      boulder: stage ? { ...stage.boulder } : null,
    })
    // WHAT THE PICTURE DOES WITH THE TAPPING HAND (work-order 1065). Read off
    // the SCENE GRAPH — the drawn hand's own world position — and compared with
    // the drawn stone's flank at that height, so the live check measures the
    // contact the player sees rather than the one the round solved for.
    const readTouchHand = (moment: 'tap' | 'arrival', speaker?: number) => {
      if (!bank || !stage) return null
      const opening = moment === 'tap' ? tapOpening.current : speaker !== undefined
        ? arrivalOpenings.current[speaker] ?? null
        : arrivalOpenings.current.reduce((latest, entry) =>
          entry && (!latest || entry.clock > latest.clock) ? entry : latest, null)
      const i = moment === 'arrival' ? opening?.tapper ?? -1 : bank.tapper
      const g = refs.current[i]
      if (i < 0 || !g) return null
      const end = moment === 'arrival' && opening ? opening.end : otherEnd(bank.from)
      const rock = rockAt(stage, end)
      const hands: Array<{ hand: string; x: number; y: number; z: number; radius: number; flank: number; gap: number }> = []
      g.updateWorldMatrix(true, true)
      g.traverse((o) => {
        if (o.name !== 'hand-left' && o.name !== 'hand-right') return
        const p = new THREE.Vector3()
        o.getWorldPosition(p)
        const bearing = Math.atan2(p.x - rock.x, p.z - rock.z)
        const radius = Math.hypot(p.x - rock.x, p.z - rock.z)
        const flank = stage.flank(end, bearing, p.y)
        hands.push({
          hand: o.name,
          x: p.x,
          y: p.y,
          z: p.z,
          radius,
          flank,
          gap: radius - flank - FIGURE_LIMBS.handRadius * KID_SCALE,
        })
      })
      // The hand that is ON the stone is the one nearest its flank; the other is
      // hanging at the child's side.
      const best = hands.sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0] ?? null
      if (!best) return null
      // WHAT WAS WRITTEN against what is DRAWN. The pose is written and applied
      // to the pivots by this component's frame callback; a reading
      // that finds the touch pose already written while the drawn hand is still
      // out at the child's side is a frame of render lag, not a hand that never
      // arrived (work-order 1065).
      const written = poses.current[i]?.current ?? null
      const openingGap = opening
        ? (() => {
            const b = Math.atan2(opening.x - rock.x, opening.z - rock.z)
            const r = Math.hypot(opening.x - rock.x, opening.z - rock.z)
            return r - stage.flank(end, b, opening.y) - FIGURE_LIMBS.handRadius * KID_SCALE
          })()
        : null
      return {
            ...best,
            tapper: i,
            phase: bank.phase,
            // The tap's own HOLD, so a reading can be told apart from one taken
            // after it: the word falls while `tapFor` is still running in the
            // run phase, and the touch gesture outlives that moment by design.
            tapFor: bank.tapFor,
            arrivalFor: bank.children[i].arrival?.holdFor ?? 0,
            clock: bank.clock,
            end,
            rock: { x: rock.x, z: rock.z },
            // WHICH SIDE THE REACH HANGS OFF. The touching hand is the LEFT one
            // and the child faces the stone, so from the wrong flank the body
            // stands in front of its own contact — the same miss the dip shot
            // had. The picture check picks its side from this offset rather
            // than assuming one (work-order 1065).
            body: (() => {
              const b = new THREE.Vector3()
              g.getWorldPosition(b)
              return { x: b.x, z: b.z }
            })(),
            gesture: gestures.current[i]?.current?.kind ?? null,
            // Seconds the gesture has been running, so the swing can be placed
            // on its own clock rather than on the hold's.
            gestureAge: gestures.current[i]?.current?.t ?? null,
            written: written
              ? { leftPitch: written.left.pitch, rightPitch: written.right.pitch, lean: written.lean }
              : null,
            // The word's own frame, measured when it fell rather than sampled
            // for afterwards.
            opening: opening ? { ...opening, gap: openingGap } : null,
            // The shoulder rotations the figure is REALLY drawn with this
            // frame, read off the hand meshes' own pivots.
            drawn: (() => {
              const arms: Array<{ name: string; pitch: number }> = []
              g.traverse((o) => {
                if (o.name !== 'hand-left' && o.name !== 'hand-right') return
                if (o.parent) arms.push({ name: o.name, pitch: o.parent.rotation.x })
              })
              return arms
            })(),
      }
    }

    w.__placeTapHand = () => readTouchHand('tap')
    w.__placeArrivalHand = (speaker?: number) => readTouchHand('arrival', speaker)

    return () => {
      delete w.__placeHoldCharge
      chargeCapture.current = { armed: false, held: false }
      delete w.__placeHoldCatch
      catchCapture.current = { armed: null, held: false, pending: false }
      delete w.__placeTagHands
      delete w.__placeTag
      delete w.__placeTapHand
      delete w.__placeArrivalHand
    }
  }, [round, game, children, stage])

  return (
    <>
      {children.map((c, i) => (
        <group
          key={i}
          // Born on its play spot (point 509), not at the settlement origin the
          // frame callback would only move it off from.
          position={figureStance(c)}
          ref={(el) => {
            refs.current[i] = el
          }}
        >
          <Figure
            benchmarkId={`kids/${i}`}
            cloth={cloth[i % cloth.length]}
            scale={KID_SCALE}
            legs
            role="child"
            gait={gaits.current[i]}
            pose={poses.current[i]}
            limbs={limbs.current[i]}
          />
        </group>
      ))}
    </>
  )
}

/** Walking pace of a DEV-steered goat (m/s), a calm grazing walk. */
const GOAT_STEER_SPEED = 0.8

/** Goats drifting around, grazing — inside the pen when one exists. Each goat
 *  walks with a real gait (design.md §19, points 228/300): its legs swing about
 *  their hips on a phase driven by the DISTANCE it covers, at the cadence its own
 *  leg length dictates, so the planted foot stays put on the ground while the
 *  body travels over it (no skating, still legs at rest); the body dips with each
 *  footfall so the standing foot really touches, and it turns toward its
 *  velocity at a bounded rate (fast, but never a snap). The body rides the
 *  sampled settlement ground height but takes no slope pitch — the panorama
 *  silhouettes, which walk real relief, carry that half. */
function Goats({ seed, count, pen, colliders }: { seed: number; count: number; pen: PenDef | null; colliders: Collider[] }) {
  const groundHeight = usePlaceGround()
  // Built at the detail level's body tessellation; a level change rebuilds it.
  const bodySegments = useUi(effectiveFaunaBodySegments)
  const parts = useMemo(() => buildGoatParts(bodySegments), [bodySegments])
  useEffect(
    () => () => {
      parts.body.dispose()
      parts.legs.forEach((l) => l.geo.dispose())
    },
    [parts],
  )
  // The gait read off this rig's own legs (point 300): stride length, cadence.
  const rig = useMemo(() => gaitRig(parts.legs), [parts])
  // The shared smooth-shaded fauna material (point 214) — the goats stand at
  // first-person range, where flat shading would read as hard panels.
  const material = useMemo(() => createFaunaMaterial(), [])
  // Grazing spots validated against the collider set, and one body per animal so
  // the herd is an obstacle to itself (point 413) — both in `animalSpots`, where
  // the fast test layer can pin them.
  const anchors = useMemo(() => animalAnchors(seed, count, pen, colliders), [seed, count, pen, colliders])
  const bodies = useMemo(() => animalBodies(anchors), [anchors])
  const scene = useMemo(() => animalScene(colliders, bodies), [colliders, bodies])
  // The live figures the herd steps round (point 1419): the villagers in the
  // shared body registry, the chief, the fishers and the traveller. Rebuilt into
  // the scene every frame from reused circles.
  const bodySet = useContext(InhabitantBodiesContext)
  const figures = useMemo<Collider[]>(() => [], [])
  const figurePool = useMemo<CircleCollider[]>(() => [], [])
  const extraMovers = useMemo<Collider[]>(() => [], [])
  const refs = useRef<Array<THREE.Group | null>>([])
  // DEV capture steer per goat (see `__placeGoatSteer` below); null = graze.
  const steer = useRef<Array<{ x: number; z: number } | null>>([])
  // Per-goat shy weight (0 … 1) for the step away from the traveller (§19.10).
  const shy = useRef<number[]>([])
  // The herd's own board: a goat shying is not a villager's glance, so it
  // takes nothing from the settlement's cap on figures turning at once.
  const herdNotice = useMemo(() => createNoticeBoard(), [])
  // Per-goat leg-pivot groups (four each) and gait state (last position, walked
  // distance, held facing and each stance's world contact) so the swing rides
  // distance, the body faces travel and a planted foot does not follow either.
  const legRefs = useRef<Array<Array<THREE.Group | null>>>([])
  const gait = useRef<Array<{ x: number; z: number; dist: number; yaw: number; plants: Array<FootPlant | null> }>>([])
  // Scratch vector for the DEV foot probe below — never allocated per frame.
  const footProbe = useMemo(() => new THREE.Vector3(), [])
  // Scratch vectors for aiming a straight leg from its moving hip to the held
  // world contact. All four legs share them sequentially inside one frame.
  const legDown = useMemo(() => new THREE.Vector3(0, -1, 0), [])
  const legDirection = useMemo(() => new THREE.Vector3(), [])
  if (gait.current.length !== anchors.length) {
    gait.current = anchors.map((a) => ({
      x: a.x,
      z: a.z,
      dist: 0,
      yaw: 0,
      plants: parts.legs.map(() => null),
    }))
  }
  usePlaceFrame('place-behaviour', ({ clock }, rawDt) => {
    if (isLifeFrozen()) return
    const t = clock.elapsedTime
    const dt = Math.min(rawDt, 0.1)
    extraMovers.length = 0
    if (chiefStandingPosition.active) extraMovers.push(chiefStandingPosition)
    for (const c of fisheryLiveColliders) extraMovers.push(c)
    for (const c of cattleLiveColliders) extraMovers.push(c)
    liveFigureColliders(
      figures,
      figurePool,
      bodySet.bodies,
      balance.villageLife.separation.bodyRadius,
      extraMovers,
      placePlayerPosition,
      PLAYER_RADIUS,
    )
    setAnimalFigures(scene, colliders, bodies, figures)
    // Publish every animal's last position into the scene before anyone moves,
    // so each of them resolves against where the others actually stand.
    for (let i = 0; i < bodies.length; i++) {
      const s = gait.current[i]
      if (!s) continue
      bodies[i].x = s.x
      bodies[i].z = s.z
    }
    refs.current.forEach((g, i) => {
      const a = anchors[i]
      const s = gait.current[i]
      if (!g || !a || !s) return
      const wob = Math.sin(t * 0.2 + a.phase)
      // A DEV steer (point 1419's capture) replaces the wobble target by a
      // walk toward a fixed spot at grazing pace; the collision is untouched.
      const goal = steer.current[i]
      let tx = a.x + wob * a.amp
      let tz = a.z + Math.cos(t * 0.17 + a.phase) * a.amp
      if (goal) {
        const gd = Math.hypot(goal.x - s.x, goal.z - s.z)
        const reach = Math.min(gd, GOAT_STEER_SPEED * dt)
        tx = gd > 1e-6 ? s.x + ((goal.x - s.x) / gd) * reach : s.x
        tz = gd > 1e-6 ? s.z + ((goal.z - s.z) / gd) * reach : s.z
      }
      // Swept from the position this animal actually holds (point 413): the old
      // position-only test resolved the raw wobble point, so the moment that
      // point crossed the ridge between two post circles the goat was pushed
      // out on the FAR side of the fence.
      // THE GOAT SHIES A STEP AWAY from a traveller who comes close (design.md
      // §19.10): the grazing target is offset away from the player, eased so
      // the step rides the ordinary swept goat stepping and its capped turn.
      const shyCfg = balance.villageLife.notice
      const shyNotice = noticeStep(herdNotice, `goat:${i}`, s, placePlayerPosition, { exempt: !!goal }, shyCfg, dt)
      const w = shy.current[i] = shyWeight(shy.current[i] ?? 0, shyNotice.glance > 0, shyCfg, dt)
      tx += shyNotice.awayX * shyCfg.goatShyStep * w
      tz += shyNotice.awayZ * shyCfg.goatShyStep * w
      const [px, pz] = stepAnimal(scene, bodies, i, tx, tz, s.x, s.z)
      const vx = px - s.x
      const vz = pz - s.z
      // The body swings round toward its travel direction at a bounded rate
      // (point 413). Snapping straight to the raw per-frame velocity made an
      // animal that met a fence — or, now, another animal — flip 180 degrees
      // between two frames, which is the "changes direction abruptly" half of
      // the report; a goat pivots fast, but not instantly.
      s.yaw = turnToward(s.yaw, faceVelocity(vx, vz, s.yaw), ANIMAL_TURN_RATE * dt)
      s.dist += Math.hypot(vx, vz)
      s.x = px
      s.z = pz
      // Swing the legs on the distance-driven phase at this rig's own cadence,
      // and drop the body onto the stance leg. Distance matching supplies the
      // natural touchdown and lift-off pose; the world-space planting below is
      // what holds that contact while collision response translates the body
      // sideways or its bounded facing turns over the stance.
      const phase = gaitPhase(s.dist, rig.cadence)
      const lift = gaitBodyLift(phase, rig.legLength)
      g.position.set(px, groundHeight(px, pz) + lift, pz)
      g.rotation.y = s.yaw
      const legs = legRefs.current[i]
      if (legs) {
        for (let li = 0; li < parts.legs.length; li++) {
          const lg = legs[li]
          if (!lg) continue
          const leg = parts.legs[li]
          const legPhase = phase + leg.phaseOffset
          const swing = legSwingAngle(phase, leg.phaseOffset)
          const planting = footPlantPose(
            s.plants[li],
            isStance(legPhase),
            { x: px, y: lift, z: pz, yaw: s.yaw },
            leg.hip,
            swing,
            rig.legLength,
          )
          s.plants[li] = planting.contact
          // Every frame draws the pose footPlantPose returned: planted frames
          // aim at the held world contact, swing frames reproduce the
          // procedural gait exactly (pinned in fauna.test.ts), and the
          // over-extension release frame keeps the leg at its reach limit
          // toward the lost contact instead of snapping to the gait pose in
          // the middle of a stance (point 697).
          legDirection.set(...planting.direction)
          lg.quaternion.setFromUnitVectors(legDown, legDirection)
          lg.scale.set(1, planting.stretch, 1)
        }
      }
      if (import.meta.env.DEV) {
        // The live no-skate probe (point 300) tracks one foot through its stance:
        // its world spot must hold while the body advances and turns. The foot is
        // read straight from the rendered leg group, so the probe reports what is
        // DRAWN; the stance flag reports whether that drawn foot is a HELD plant,
        // so an over-extension hand-over — contact released at the reach limit
        // and captured afresh, point 697 — breaks the measured interval exactly
        // like an ordinary swing does instead of being scored as one planted
        // foot jumping. A rig that released every frame could not hide there:
        // it would starve the judgment's interval count and fail its gate.
        const lg = legRefs.current[i]?.[0]
        if (lg) {
          const foot = footProbe.set(0, -rig.legLength, 0)
          lg.updateWorldMatrix(true, false)
          lg.localToWorld(foot)
          const w = window as unknown as Record<string, unknown>
          const info = (w.__placeGoatGait ?? (w.__placeGoatGait = {})) as Record<string, unknown>
          info[i] = {
            x: px,
            z: pz,
            dist: s.dist,
            phase,
            stride: rig.stride,
            yaw: s.yaw,
            stance: s.plants[0] !== null,
            foot: { x: foot.x, y: foot.y, z: foot.z },
          }
        }
      }
    })
  })
  // DEV hook for the headless capture (point 1419): set goat `i` down at
  // `from` (when given) and walk it toward `to`; `to` null hands it back to
  // its grazing wobble.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeGoatSteer = (i: number, to: { x: number; z: number } | null, from?: { x: number; z: number }) => {
      const s = gait.current[i]
      if (!s) return false
      if (from) {
        s.x = from.x
        s.z = from.z
      }
      steer.current[i] = to
      return true
    }
    return () => {
      delete w.__placeGoatGait
      delete w.__placeGoatSteer
    }
  }, [])
  return (
    <>
      {anchors.map((a, i) => (
        <group
          key={i}
          // Born on its grazing spot (point 509).
          position={figureStance(a)}
          ref={(el) => {
            refs.current[i] = el
          }}
          userData={markActor({ kind: 'goat', height: 0.9 })}
        >
          <mesh geometry={parts.body} material={material} castShadow />
          {parts.legs.map((leg, li) => (
            <group
              key={li}
              position={leg.hip}
              ref={(el) => {
                ;(legRefs.current[i] ??= [])[li] = el
              }}
            >
              <mesh geometry={leg.geo} material={material} castShadow />
            </group>
          ))}
        </group>
      ))}
    </>
  )
}

/** Porters carrying crates on the head between a port building's entrance
 *  and the plaza, along walkable routes at a steady head-load pace. */
function Porters({
  seed,
  stops,
  cloth,
  colliders,
  radius,
  bank,
  observed,
  count = 3,
}: {
  seed: number
  stops: Array<[number, number]>
  cloth: string[]
  colliders: Collider[]
  radius: number
  bank: PlaceRiverBank | null
  observed?: readonly ObservedGround[]
  count?: number
}) {
  const groundHeight = usePlaceGround()
  const nav = useMemo(
    () => buildPlaceNavGrid({ radius, bank, observed }, colliders, NPC_RADIUS),
    [radius, bank, observed, colliders],
  )
  const routes = useMemo(
    () => planPorterRoutes(nav, stops, mulberry32((seed + 4711) >>> 0), count),
    [nav, stops, seed, count],
  )
  // Reset whenever the routes are another plan, not only another count.
  const crew = usePlaceVisitMemo(() => reconcilePorters(null, routes, seed), [routes, seed])
  const states = useRef<PorterState[]>(crew.states)
  states.current = crew.states
  const refs = useRef<Array<THREE.Group | null>>([])
  // The porters for the bug report's `placeLife` section, in every build.
  usePlaceLifeSource('porters', () => ({
    inhabitants: states.current.map((p, i): PlaceLifeInhabitant => {
      const r = routes[i]
      const goal = p.leg === 0 ? r?.plaza : r?.entrance
      return {
        id: `porters/${i}`,
        kind: 'porter',
        x: p.x,
        z: p.z,
        velocity: { x: p.vx, z: p.vz },
        yaw: p.yaw,
        pose: p.pause > 0 ? 'pause' : 'carry',
        errand: {
          situation: 'porter',
          phase: p.leg === 0 ? 'to-plaza' : 'to-entrance',
          target: goal ? { x: goal.x, z: goal.z } : null,
          arrived: p.pause > 0,
          dwellRemaining: p.pause > 0 ? p.pause : null,
        },
      }
    }),
  }))
  // The body each porter presents to the other inhabitants (point 578).
  const bodySet = useContext(InhabitantBodiesContext)
  const bodies = useInhabitantBodies(routes.length)
  const separationWorld = useMemo(
    () => ({ blocked: (px: number, pz: number) => !standingClear(colliders, px, pz, NPC_RADIUS) }),
    [colliders],
  )
  const walkRand = usePlaceVisitMemo(() => mulberry32((seed + 4713) >>> 0), [seed])
  usePlaceFrame('place-behaviour', (_, rawDt) => {
    if (isLifeFrozen()) return
    const dt = Math.min(rawDt, 0.1)
    states.current.forEach((p, i) => {
      const g = refs.current[i]
      const r = routes[i]
      if (!g || !r) return
      const b = bodies[i]
      stepPorter(p, r, {
        grid: nav,
        // Point 657: another inhabitant on the way is walked ROUND.
        move: (fx, fz, tx, tz) => {
          const want = b
            ? stepRoundBodies(bodySet, b, fx, fz, tx, tz, balance.villageLife.separation, separationWorld.blocked)
            : { x: tx, z: tz }
          return resolveMove(colliders, want.x, want.z, NPC_RADIUS, [fx, fz])
        },
        free: (x, z) => escapeToFree(colliders, x, z, NPC_RADIUS, nav, [r.entrance.x, r.entrance.z]).pos,
      }, dt, walkRand)
      if (b) {
        // Dwelling at either end, it stands; otherwise it walks.
        b.striding = p.pause <= 0
        b.x = p.x
        b.z = p.z
        separateBody(bodySet, b, dt, balance.villageLife.separation, separationWorld)
        // The shove too stays on walkable ground.
        ;[p.x, p.z] = walkableStep(nav, p.x, p.z, b.x, b.z)
        b.x = p.x
        b.z = p.z
      }
      devAssert(p.stalled <= PORTER_WALK.stallEscape + 0.5, 'porter-grinding',
        () => `porters/${i} without progress for ${p.stalled.toFixed(1)} s at ${p.x.toFixed(2)}/${p.z.toFixed(2)}`)
      g.position.set(p.x, groundHeight(p.x, p.z), p.z)
      g.rotation.y = p.yaw
      // Dev: the seconds this porter has lived, the clock its standstill is judged by.
      if (import.meta.env.DEV) g.userData.lived = ((g.userData.lived as number | undefined) ?? 0) + dt
      const way = p.way[0]
      if (p.pause <= 0 && way) intendHeading(g, Math.atan2(way.x - p.x, way.z - p.z), true)
    })
  }, -1)
  const crate = PORTER_WALK.crate
  const pad = PORTER_WALK.pad
  return (
    <>
      {routes.map((r, i) => (
        <group
          key={i}
          // Born at its route end (point 509), never at the settlement origin.
          position={figureStance(states.current[i] ?? r.entrance)}
          ref={(el) => {
            refs.current[i] = el
          }}
        >
          {/* The crate rests on a folded-cloth pad on the crown, one hand steadying it. */}
          <Figure
            benchmarkId={`porters/${i}`}
            cloth={cloth[i % cloth.length]}
            role="porter"
            headSteady={steadiedLoad('crate', { bottom: crate.width / 2, top: crate.width / 2, height: pad.height + crate.height })}
            headProp={
              <>
                <mesh name="porter-head-pad" position={[0, pad.height / 2, 0]} castShadow>
                  <cylinderGeometry args={[pad.radius, pad.radius, pad.height, 10]} />
                  <meshStandardMaterial color="#b9a27a" roughness={0.95} />
                </mesh>
                <mesh name="porter-crate" position={[0, pad.height + crate.height / 2, 0]} castShadow>
                  <boxGeometry args={[crate.width, crate.height, crate.depth]} />
                  <meshStandardMaterial color="#7a5a32" roughness={0.9} />
                </mesh>
              </>
            }
          />
        </group>
      ))}
    </>
  )
}


/** Widest bearing a figure points at. Beyond it the arm would reach back over
 *  its own shoulder at something the speaker is not even facing. */
const TALKER_POINT_ARC = 1.2

/**
 * The aim the next gesture of a conversing pair takes, in the speaker's OWN
 * frame: an open bearing off to the side for a direction, and for everything
 * else something REAL — the settlement's middle (fire, well, lanes) when the
 * speaker is facing it, otherwise the partner it is turned toward. A figure
 * never points over its own shoulder at what it cannot see.
 */
function talkerAim(
  stances: readonly TalkerStance[],
  kind: GestureKind,
  who: number,
): { bearing: number; elevation: number } {
  const me = stances[who]
  const partner = stances[1 - who]
  const shoulderY = FIGURE_LIMBS.shoulderY
  if (kind === 'indicate') return { bearing: who === 0 ? 1.15 : -1.15, elevation: 0.05 }
  if (kind === 'point') {
    const middle = aimAt(me, { x: 0, y: 0.4, z: 0 }, shoulderY)
    if (Math.abs(middle.bearing) <= TALKER_POINT_ARC) return middle
    // The middle lies behind this speaker: point at the person in front of it.
    return aimAt(me, { x: partner.x, y: shoulderY * 0.7, z: partner.z }, shoulderY)
  }
  return aimAt(me, { x: partner.x, y: shoulderY, z: partner.z }, shoulderY)
}

/**
 * Two inhabitants standing together in conversation (point 479): they face
 * each other and say nothing the player cannot read.
 *
 * THEIR ROOTS STAND STILL. The pair used to swivel ±10° on the spot and hop
 * 3 cm off the ground in turn. The skinned body measures its own root
 * (`stepWalk` in skinnedFigure.tsx), read that swivel as a turn on the spot
 * and kept stepping and bending its legs to follow it: the restless fidget of
 * the 21.10.2026 report. The idle clip already breathes and settles the trunk,
 * neck and head; that is the calm life a standing listener shows.
 *
 * THEY NO LONGER GESTURE ON THEIR OWN (point 580). The pair used to cycle the
 * four gestures as ambient dressing, with no utterance behind any of them — the
 * mute pantomime the user reported from the picture ("they gesture, but I see
 * no texts over their heads"), and at ANY distance, since nothing it did could
 * ever be heard. Those four gestures are the very ones the teaching situations
 * use, so an ambient pair performing them showed the player concepts with no
 * word attached to them. Gesturing now
 * belongs to the figures that SPEAK: the children's situations and the adults'
 * errands, which drive the same `gesture` refs through the hearing gate
 * (`src/communication/spokenGesture.ts`).
 *
 * The dev hook below still drives the pair's arms directly — it is the rig the
 * headless verification poses the four gestures on (point 479), and it never
 * runs outside a dev build. design.md §19.10 now describes the pair as standing
 * "in quiet conversation".
 */
function Talkers({ x, z, cloth }: { x: number; z: number; cloth: string[] }) {
  const groundHeight = usePlaceGround()
  const gestureA = useRef<GestureState>(restGesture())
  const gestureB = useRef<GestureState>(restGesture())

  // The two stand a metre apart facing each other, so figure A looks along
  // world +x and figure B along −x. Their aims are computed in each one's own
  // frame from that facing.
  const stances = useMemo<TalkerStance[]>(() => talkerStances(x, z), [x, z])
  // Two bodies the passers-by go round (point 578); the pair stands a metre
  // apart, well clear of the separation distance, so it never pushes itself.
  useStandingBodies(stances)

  // THE GLANCE AT THE TRAVELLER (design.md §19.10): each of the pair may turn
  // toward a passing player on the spot, at the villagers' capped turn rate,
  // and back to its partner afterwards.
  const pairRefs = useRef<Array<THREE.Group | null>>([null, null])
  const pairYaws = useRef<number[]>(stances.map((st) => st.yaw))
  usePlaceFrame('place-behaviour', (_, rawDt) => {
    if (isLifeFrozen()) return
    const dt = Math.min(rawDt, 0.1)
    stances.forEach((st, k) => {
      const e = noticeStep(placeNoticeBoard, `talker:${x},${z}:${k}`, st, placePlayerPosition, {}, balance.villageLife.notice, dt)
      pairYaws.current[k] = glanceYaw(e, pairYaws.current[k] ?? st.yaw, st, placePlayerPosition, VILLAGER_MOTION.spotTurnRate * dt, st.yaw)
      const g = pairRefs.current[k]
      if (g) g.rotation.y = pairYaws.current[k]
      intendHeading(g, e.glance > 0 ? bearingTo(st, placePlayerPosition) : st.yaw, false)
    })
  })

  // Dev hook for the headless verification (CLAUDE.md §7.2): the live gesture
  // state and the pose it draws, plus a way to hold one pose for a screenshot.
  // It is the ONLY thing that poses this pair — in a real run the two stand and
  // talk, and every gesture in the settlement belongs to a figure being heard.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    const read = () =>
      [gestureA.current, gestureB.current].map((g) => ({
        kind: g.kind,
        t: g.t,
        duration: g.duration,
        bearing: g.bearing,
        pose: gesturePose(g),
      }))
    w.__placeGestures = read
    w.__placeForceGesture = (who: number, kind: GestureKind, seconds?: number) => {
      const aim = talkerAim(stances, kind, who)
      const next = startGesture(kind, { ...aim, duration: seconds, phase: who * 1.7 })
      if (who === 0) gestureA.current = next
      else gestureB.current = next
    }
    w.__placeTalkers = stances
    w.__placeTalkerYaws = () => [...pairYaws.current]
    // the pair's drawn groups: their feet and step turns, read by the turn check
    w.__placeTalkerFigures = () => pairRefs.current
    return () => {
      delete w.__placeTalkerYaws
      delete w.__placeTalkerFigures
      delete w.__placeGestures
      delete w.__placeForceGesture
      delete w.__placeTalkers
    }
  }, [stances])

  return (
    <group position={[x, groundHeight(x, z), z]}>
      <group ref={(g) => { pairRefs.current[0] = g }} position={[stances[0].x - x, 0, stances[0].z - z]} rotation={[0, stances[0].yaw, 0]}>
        {/* The conversing pair: the notable elder and a young man (work-order
            "villager dress": the pair the age-readability judgement compares). */}
        <Figure benchmarkId="talkers/elder" cloth={cloth[0]} gesture={gestureA} sex="male" age="elder" />
      </group>
      <group ref={(g) => { pairRefs.current[1] = g }} position={[stances[1].x - x, 0, stances[1].z - z]} rotation={[0, stances[1].yaw, 0]}>
        <Figure benchmarkId="talkers/youth" cloth={cloth[1 % cloth.length]} gesture={gestureB} sex="male" age="youth" />
      </group>
    </group>
  )
}

/** One of the drummer's drums, drawn from its own geometry so the stroke the
 *  hand beats and the drum the picture shows can never describe different
 *  drums (work-order point 576). */
function Drum({ drum, headRef }: { drum: DrumGeometry; headRef: RefObject<THREE.Mesh | null> }) {
  return (
    <group position={[drum.x, 0, drum.z]}>
      <mesh position={[0, drum.shellHeight / 2, 0]} castShadow>
        <cylinderGeometry args={[drum.shellRadius[0], drum.shellRadius[1], drum.shellHeight, 9]} />
        <meshStandardMaterial color="#8a5a30" roughness={0.9} />
      </mesh>
      <mesh ref={headRef} position={[0, drum.headY, 0]} castShadow>
        <cylinderGeometry args={[drum.headRadius, drum.headRadius, drum.headThickness, 9]} />
        <meshStandardMaterial color="#cbb391" roughness={0.85} />
      </mesh>
    </group>
  )
}

/**
 * The drummer's OWN word (design.md §13.4): asked while the chief is in his
 * hut, he points his arm at that hut and names the man — CHIEF, one atom of the
 * same tonal language, through the same hearing gate as every other village
 * voice. Out of earshot he neither speaks nor mimes; the player who could not
 * have heard the word is not shown the arm that goes with it.
 */
function speakChiefWord(
  camera: THREE.Camera,
  drummer: { x: number; z: number; yaw: number },
  hut: readonly [number, number],
  anchor: THREE.Group | null,
  gesture: RefObject<GestureState>,
): void {
  const distance = placePlayerPosition.active
    ? Math.hypot(drummer.x - placePlayerPosition.x, drummer.z - placePlayerPosition.z)
    : Infinity
  const { utterance, plan } = conceptSpeech('CHIEF', useGame.getState().vocabulary, distance, { bearing: speechBearing(camera, drummer) })
  playSpeech(plan)
  if (speechReach(distance).audible) {
    useGame.getState().hearUtterance(utterance)
    if (anchor) {
      speakOverhead(DRUMMER_SPEAKER_ID, [utterance], anchor, { floor: true, seconds: speechLabelSeconds(1) })
    }
  }
  // The arm is aimed at the hut's DOOR height rather than its ridge: a man
  // points at the man inside, not at the roof.
  gesture.current = gestureIfHeard(distance, 'point', {
    ...aimAt({ x: drummer.x, z: drummer.z, yaw: drummer.yaw }, { x: hut[0], y: 1.6, z: hut[1] }, FIGURE_LIMBS.shoulderY),
  })
}

/**
 * Drummer at his pair of drums — the audible village drums made visible, and
 * the voice the chief's message goes out on (design.md §13.4, point 486).
 *
 * The LARGE low drum speaks `ba` and stands to his RIGHT, the SMALL high one
 * speaks `BA` and stands to his LEFT — and neither side is stated twice: each
 * drum's stroke reads its hand off the drum's OWN placement (`drummerPose.ts`),
 * so the hand that falls is always the one standing over the drum that sounds,
 * and that drum's head dips under it. While no message is going out his arms
 * rest — or carry the gesture of a word he is speaking — and both drum heads
 * stay still.
 *
 * Both the falling hand and the sounding beat come from the ONE plan
 * (src/communication/drumMessage.ts) the ambience engine plays, so the picture
 * and the sound can never tell different messages.
 */
function Drummer({ x, z, cloth }: { x: number; z: number; cloth: string }) {
  const groundHeight = usePlaceGround()
  const camera = useThree((state) => state.camera)
  // A body the passers-by go round (point 578).
  useStandingBody(x, z)
  const pose = useRef<FigurePose | null>({ left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: DRUMMER_LEAN, turn: 0 })
  const lowHead = useRef<THREE.Mesh>(null)
  const highHead = useRef<THREE.Mesh>(null)
  const group = useRef<THREE.Group>(null)
  const gesture = useRef<GestureState>(restGesture())
  const yaw = drummerFacing([x, z])
  const floor = useContext(SpeechFloorContext)
  const voice = useMemo(() => floor ? queuedDrummerVoice(floor, { x, z, register: 'talk' },
    (hut) => speakChiefWord(camera, { x, z, yaw }, hut, group.current, gesture)) : null, [floor, camera, x, z, yaw])
  // His voice, for the use key that is read in PlaceScene (drummerVoice.ts).
  usePlaceVisitEffect(() => {
    setDrummerVoice(voice?.voice ?? null)
    return () => { setDrummerVoice(null); voice?.dispose() }
  }, [voice])
  usePlaceFrame('place-behaviour', (_, rawDt) => {
    if (isLifeFrozen()) return
    const p = pose.current
    if (!p) return
    const beating = useUi.getState().drumPerformance
    voice?.step(!!beating)
    const elapsed = beating ? (speechClock() * 1000 - beating.startedAt) / 1000 : 0
    const frame = drummerPoseAt(beating?.plan ?? null, elapsed)
    gesture.current = advanceGesture(gesture.current, Math.min(rawDt, 0.1))
    // The message outranks the word: while the drums are going out his hands
    // belong to them, so a gesture can never take an arm off a beating drum.
    const shown = !beating && isGesturing(gesture.current) ? gesturePose(gesture.current) : frame.pose
    Object.assign(p.left, shown.left)
    Object.assign(p.right, shown.right)
    p.lean = shown.lean
    p.turn = shown.turn
    copyPoseExtras(p, shown)
    if (lowHead.current) lowHead.current.position.y = drumHeadY(LOW_DRUM, frame.lowSwing)
    if (highHead.current) highHead.current.position.y = drumHeadY(HIGH_DRUM, frame.highSwing)
  })
  return (
    <group ref={group} name={DRUMMER_SPEAKER_ID} position={[x, groundHeight(x, z), z]} rotation={[0, yaw, 0]}>
      <Figure benchmarkId="drummer" cloth={cloth} pose={pose} sex="male" age="youth" />
      {/* The large low drum (`ba`) and the small high one (`BA`) — each on the
          side its own x puts it, which is the side its hand is read from. */}
      <Drum drum={LOW_DRUM} headRef={lowHead} />
      <Drum drum={HIGH_DRUM} headRef={highHead} />
    </group>
  )
}

/** Fire tender kneeling at the fire pit, stoking the embers with a stick. */
function FireTender({ x, z, cloth }: { x: number; z: number; cloth: string }) {
  const groundHeight = usePlaceGround()
  // A body the passers-by go round (point 578).
  useStandingBody(x, z)
  const stick = useRef<THREE.Mesh>(null)
  usePlaceFrame('place-behaviour', ({ clock }) => {
    if (isLifeFrozen()) return
    if (stick.current) stick.current.rotation.x = 0.85 + Math.sin(clock.elapsedTime * 1.6) * 0.12
  })
  return (
    <group position={[x, groundHeight(x, z), z]} rotation={[0, Math.atan2(-3.5 - x, 2.5 - z), 0]}>
      <Figure benchmarkId="fire/tender" cloth={cloth} kneel />
      <mesh ref={stick} position={[0.2, 0.5, 0.35]} castShadow>
        <cylinderGeometry args={[0.025, 0.03, 1.15, 4]} />
        <meshStandardMaterial color="#4a3018" roughness={0.95} />
      </mesh>
    </group>
  )
}

/**
 * The fire gathering (design.md §19.10): more than the lone tender at the fire —
 * companions standing round it beside the kneeling tender, facing the flames.
 * Their places come from `gatheringSlots` (encounters.ts): on free ground, clear
 * of the tender, the cook, the bundle-carrier's stop and every doorway, so the
 * gathering never stands in a collider or blocks an entrance. Fewer stand where
 * the ground is crowded.
 */
function FireGathering({
  fire,
  tender,
  avoid,
  doorways,
  colliders,
  cloth,
}: {
  fire: [number, number]
  tender: [number, number]
  avoid: ReadonlyArray<readonly [number, number]>
  doorways: ReadonlyArray<readonly [number, number]>
  colliders: Collider[]
  cloth: string[]
}) {
  const groundHeight = usePlaceGround()
  const tuning = balance.villageLife.encounters
  const slots = useMemo(
    () =>
      gatheringSlots(fire, tuning.gatherCompanions, {
        ring: tuning.gatherRing,
        avoid: [tender, ...avoid],
        avoidRadius: tuning.gatherAvoid,
        standClear: (px, pz) =>
          standingClear(colliders, px, pz, NPC_RADIUS) && doorways.every(([dx, dz]) => Math.hypot(px - dx, pz - dz) >= tuning.doorClearance),
        startAngle: Math.atan2(tender[0] - fire[0], tender[1] - fire[1]),
      }),
    [fire, tender, avoid, doorways, colliders, tuning],
  )
  // Bodies the passers-by go round (point 578).
  useStandingBodies(slots)
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeFireGathering = { fire, tender, slots }
    return () => {
      delete w.__placeFireGathering
    }
  }, [fire, tender, slots])
  return (
    <>
      {slots.map((sl, k) => (
        <group key={k} position={[sl.x, groundHeight(sl.x, sl.z), sl.z]} rotation={[0, sl.yaw, 0]}>
          <Figure benchmarkId={`fire/gathering/${k}`} cloth={cloth[(k + 3) % cloth.length]} age={k === 1 ? 'elder' : 'adult'} sex={k === 0 ? 'female' : 'male'} />
        </group>
      ))}
    </>
  )
}

/** Village well: stone ring with a wooden frame and bucket. Named so a scene
 *  check can tell the prop's presence from its absence (point 1092). */
function Well({ x, z }: { x: number; z: number }) {
  return (
    <group name="village-well" position={[x, 0, z]}>
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.55, 0.18, Math.sin(a) * 0.55]} castShadow>
            <dodecahedronGeometry args={[0.19, 0]} />
            <meshStandardMaterial color="#8d8478" roughness={1} />
          </mesh>
        )
      })}
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 0.08, 12]} />
        <meshStandardMaterial color="#28516b" roughness={0.3} />
      </mesh>
      {[-0.6, 0.6].map((px) => (
        <mesh key={px} position={[px, 0.75, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.06, 1.5, 5]} />
          <meshStandardMaterial color="#5f4526" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 1.45, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 1.3, 5]} />
        <meshStandardMaterial color="#5f4526" roughness={0.95} />
      </mesh>
      {/* Bucket hanging under the crossbar */}
      <mesh position={[0, 0.95, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.09, 0.18, 7]} />
        <meshStandardMaterial color="#6e4f2a" roughness={0.9} />
      </mesh>
    </group>
  )
}

/**
 * Task loop (design.md §19): an inhabitant steps out of its dwelling,
 * carries something to a fixed target (food bundle to the fire, jar to the
 * well), kneels there working, and returns home. Door segments skip
 * collision like the Walkers.
 */
export function TaskWalker({
  home,
  target,
  cloth,
  carry,
  colliders,
  startDelay,
  dumpId,
}: {
  home: HomeDef
  target: [number, number]
  cloth: string
  carry: TaskLoad
  colliders: Collider[]
  startDelay: number
  /** Its id in the bug report's `placeLife` section. */
  dumpId: string
}) {
  const groundHeight = usePlaceGround()
  const look = useContext(FigureLookContext)
  const primitiveBundle = !look && carry === 'bundle'
  // ONE body that walks, kneels at its work and gets up again (work-order
  // "walking villagers", from point 350): never two figures swapped by
  // visibility, which made the kneel a pop between a standing and a squashed one.
  const walker = useRef<THREE.Group>(null)
  const kneels = useRef(false)
  const load = useRef<THREE.Group>(null)
  const state = useRef({
    mode: 'inside' as 'inside' | 'go' | 'back' | StopMode,
    seg: 0,
    x: home.x,
    z: home.z,
    yaw: 0,
    timer: startDelay,
    /** This stop's kneeling time (`workSpan`). */
    span: 0,
    /** Its body's pace now (m/s), gained setting off (`setOffSpeed`). */
    pace: 0,
  })

  // This walker for the bug report's `placeLife` section, in every build.
  usePlaceLifeSource(dumpId, () => {
    const s = state.current
    const walking = s.mode === 'go' || s.mode === 'back'
    const atStop = !walking && s.mode !== 'inside'
    return {
      inhabitants: [{
        id: dumpId,
        kind: 'errand-walker',
        x: s.x,
        z: s.z,
        // The walking speed (1.2 m/s in the frame) along the facing.
        velocity: walking ? { x: Math.sin(s.yaw) * 1.2, z: Math.cos(s.yaw) * 1.2 } : { x: 0, z: 0 },
        yaw: s.yaw,
        pose: s.mode,
        errand: {
          situation: carry,
          phase: s.mode,
          target: s.mode === 'back' ? { x: home.x, z: home.z } : s.mode === 'inside' ? null : { x: target[0], z: target[1] },
          arrived: atStop,
          dwellRemaining: atStop ? s.timer : null,
        },
      }],
    }
  })
  // The load in its hands (taskWalkerLoad.ts): its own pose, the kneel as the
  // body draws it, and each hand's aim correction toward the drawn arm.
  const pose = useRef<FigurePose>({ left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 })
  const kneelK = useRef(0)
  const aimFix = useRef<[V3, V3]>([{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }])
  const handle = useMemo(() => {
    const inv = new THREE.Matrix4()
    const m = new THREE.Matrix4()
    const hp = new THREE.Vector3()
    const hq = new THREE.Quaternion()
    const hs = new THREE.Vector3()
    const v = new THREE.Vector3()
    const upright = new THREE.Quaternion()
    const toV3 = (o: THREE.Vector3): V3 => ({ x: o.x, y: o.y, z: o.z })
    // Places the load and writes the arms for this frame. On the walk it rides
    // the crown untouched; in the stop it goes where the hands take it.
    return (stand: THREE.Group, h: LoadHandling, dt: number, groundY = 0) => {
      const g = load.current
      const p = pose.current
      if (!g) return
      if (h.down === 0 && h.hold === 0 && h.reach === 0) {
        g.position.set(0, 0, 0)
        g.quaternion.identity()
        g.scale.setScalar(1)
        handlingPose(p, h, [hp, hp], kneelK.current)
        for (const f of aimFix.current) f.x = f.y = f.z = 0
        return
      }
      stand.updateMatrixWorld(true)
      const crown = stand.getObjectByName('figure-crown')
      if (!crown) return
      inv.copy(stand.matrixWorld).invert()
      // the crown as last drawn, in the walker's own frame
      m.multiplyMatrices(inv, crown.matrixWorld).decompose(hp, hq, hs)
      const drawn = (['hand-left', 'hand-right'] as const).map((n) => {
        const o = stand.getObjectByName(n)
        return o ? toV3(stand.worldToLocal(o.getWorldPosition(v))) : null
      })
      const hands = drawn[0] && drawn[1] ? ([drawn[0], drawn[1]] as [V3, V3]) : null
      const placed = primitiveBundle
        ? primitiveBundlePlacement(h, hp, groundY)
        : loadPlacement(h, hp, hands, carry, groundY)
      const aims = gripPoints(placed.planned, carry).map((t, i) => {
        const fix = (aimFix.current[i] = correctAim(aimFix.current[i], t, drawn[i], h.reach, dt))
        return { x: t.x + fix.x, y: t.y + fix.y, z: t.z + fix.z }
      }) as [V3, V3]
      handlingPose(p, h, aims, kneelK.current)
      // its transform in the walker's frame, brought into the crown's
      hq.slerp(upright, placed.tilt)
      hs.lerp(v.set(1, 1, 1), placed.tilt)
      m.compose(hp.set(placed.base.x, placed.base.y, placed.base.z), hq, hs)
      inv.copy(crown.matrixWorld).invert().multiply(stand.matrixWorld).multiply(m)
      inv.decompose(g.position, g.quaternion, g.scale)
    }
  }, [carry, primitiveBundle])
  // The body it presents to the other inhabitants (point 578) — only while it is
  // out of its dwelling.
  const bodySet = useContext(InhabitantBodiesContext)
  const [body] = useInhabitantBodies(1)
  const separationWorld = useMemo(
    () => ({ blocked: (px: number, pz: number) => !standingClear(colliders, px, pz, NPC_RADIUS) }),
    [colliders],
  )

  // Before the figure's own frame, as the walkers' below: its stride reads this step.
  usePlaceFrame('place-behaviour', (_, rawDt) => {
    if (isLifeFrozen()) return
    const dt = Math.min(rawDt, 0.1)
    const s = state.current
    const stand = walker.current
    if (!stand) return
    if (body) {
      body.active = s.mode !== 'inside'
      // Walking out or back; it stops for the load handling.
      body.striding = s.mode === 'go' || s.mode === 'back'
      body.x = s.x
      body.z = s.z
    }

    const route =
      s.mode === 'back'
        ? [target, home.door, [home.x, home.z] as [number, number]]
        : [[home.x, home.z] as [number, number], home.door, target]

    if (s.mode === 'inside') {
      s.pace = 0
      stand.visible = false
      kneels.current = false
      // The body follows the state while it is at home (point 509): it may not
      // keep the identity transform that would park it at the settlement
      // origin until its first outing writes one.
      stand.position.set(s.x, groundHeight(s.x, s.z), s.z)
      s.timer -= dt
      if (s.timer <= 0) {
        s.mode = 'go'
        s.seg = 0
        s.x = home.x
        s.z = home.z
      }
      return
    }
    if (s.mode === 'take' || s.mode === 'work' || s.mode === 'rise' || s.mode === 'settle') {
      // Stops where it is: takes the load off its head with both hands, kneels
      // and sets it down beside it, works, grips it again and rises with it
      // onto its head — the figure folding down and standing up on its own
      // short transition, held on the spot until the hands let go on the head.
      // The load is never hidden: it is always where the hands have it.
      s.pace = 0
      const next = workStop(s.mode, s.timer, dt, s.span)
      kneels.current = next.kneels
      s.mode = next.mode
      s.timer = next.timer
      if (next.mode === 'back') s.seg = 0
      kneelK.current = approach(kneelK.current, next.kneels ? 1 : 0, 1 / VILLAGER_MOTION.kneelSeconds, dt)
      stand.position.set(s.x, groundHeight(s.x, s.z), s.z)
      stand.rotation.y = s.yaw
      // the terrain under the ground spot beside it, relative to its feet
      const c = Math.cos(s.yaw)
      const n = Math.sin(s.yaw)
      const ground = primitiveBundle ? PRIMITIVE_BUNDLE_GROUND : LOAD_GROUND
      const gx = s.x + ground.x * c + ground.z * n
      const gz = s.z - ground.x * n + ground.z * c
      handle(stand, loadHandling(s.mode, s.timer, s.span), dt, groundHeight(gx, gz) - groundHeight(s.x, s.z))
      return
    }

    stand.visible = true
    kneels.current = false
    kneelK.current = 0
    handle(stand, loadHandling(s.mode, s.timer, s.span), dt)
    const tgt = route[s.seg + 1]
    if (!tgt) {
      if (s.mode === 'go') {
        s.mode = 'take'
        s.span = workSpan(5 + gameRandom() * 5)
        s.timer = TASK_LOAD_HANDLING.takeSeconds
      } else {
        s.mode = 'inside'
        s.timer = 10 + gameRandom() * 16
      }
      return
    }
    const dx = tgt[0] - s.x
    const dz = tgt[1] - s.z
    const d = Math.hypot(dx, dz)
    const speed = 1.2
    s.pace = setOffSpeed(s.pace, speed, dt)
    const step = s.pace * dt
    // The home leg (center ↔ door) passes through the own dwelling.
    const throughDoor = s.mode === 'go' ? s.seg === 0 : s.seg === route.length - 2
    if (d <= step + (throughDoor ? 0.08 : 0.3)) {
      s.seg++
    } else if (throughDoor) {
      // Turned toward the way, never snapped (a planted foot rides a snap).
      // at the pace its body has: setting off, no tighter than VILLAGER_MOTION.turnRadius
      const turn = steerHeading(s.yaw, Math.atan2(dx, dz), s.pace, dt)
      intendHeading(stand, Math.atan2(dx, dz), true)
      s.yaw = turn.yaw
      s.x += Math.sin(s.yaw) * step * turn.pace
      s.z += Math.cos(s.yaw) * step * turn.pace
      s.pace = keptPace(s.pace, step * turn.pace, step)
    } else {
      // Point 657: another inhabitant on the way is walked round, not walked
      // into.
      const want = body
        ? stepRoundBodies(bodySet, body, s.x, s.z, s.x + (dx / d) * step, s.z + (dz / d) * step, balance.villageLife.separation, separationWorld.blocked)
        : { x: s.x + (dx / d) * step, z: s.z + (dz / d) * step }
      const [tx, tz] = resolveMove(colliders, want.x, want.z, NPC_RADIUS, [s.x, s.z])
      if (Math.hypot(tx - s.x, tz - s.z) < step * 0.25) s.seg++ // blocked: skip ahead
      const way = wayHeading(s.x, s.z, tx, tz, dx, dz, step)
      // at the pace its body has: setting off, no tighter than VILLAGER_MOTION.turnRadius
      const turn = steerHeading(s.yaw, way, s.pace, dt)
      intendHeading(stand, way, true)
      s.yaw = turn.yaw
      const [fromX, fromZ] = [s.x, s.z]
      ;[s.x, s.z] = resolveMove(colliders, s.x + Math.sin(s.yaw) * step * turn.pace, s.z + Math.cos(s.yaw) * step * turn.pace, NPC_RADIUS, [s.x, s.z])
      // held by its turn or blocked, it sets off on the ramp again
      s.pace = keptPace(s.pace, Math.hypot(s.x - fromX, s.z - fromZ), step)
      // Point 578: pushed clear of the other inhabitants where the step left it.
      // The door leg is left out — it runs through its own hut, where every
      // direction is blocked anyway.
      if (body) {
        body.x = s.x
        body.z = s.z
        separateBody(bodySet, body, dt, balance.villageLife.separation, separationWorld)
        s.x = body.x
        s.z = body.z
      }
    }
    stand.position.set(s.x, groundHeight(s.x, s.z), s.z)
    stand.rotation.y = s.yaw
  }, -1)

  return (
    <group ref={walker} name="village-task-walker" visible={false} position={figureStance(home)}>
      <Figure
        benchmarkId={`task/${dumpId}`}
        cloth={cloth}
        kneeling={kneels}
        pose={pose}
        headSteady={steadiedLoad(carry, taskLoadShape(carry))}
        headProp={
          <group ref={load} name="task-walker-load">
            {carry === 'bundle' ? (
              <mesh position={[0, TASK_BUNDLE.height / 2, 0]} castShadow>
                <boxGeometry args={[TASK_BUNDLE.width, TASK_BUNDLE.height, TASK_BUNDLE.depth]} />
                <meshStandardMaterial color="#a3702e" roughness={0.95} />
              </mesh>
            ) : (
              <mesh position={[0, TASK_JAR.height / 2, 0]} castShadow>
                <cylinderGeometry args={[TASK_JAR.top, TASK_JAR.bottom, TASK_JAR.height, 8]} />
                <meshStandardMaterial color="#8a5a30" roughness={0.9} />
              </mesh>
            )}
          </group>
        }
      />
    </group>
  )
}

interface HomeDef {
  x: number
  z: number
  door: [number, number]
}

type PenDef = NonNullable<PlaceLayout['pen']>

interface WalkerState {
  mode: 'inside' | 'walk'
  route: Array<[number, number]>
  seg: number
  pause: number
  timer: number
  x: number
  z: number
  yaw: number
  /** Seconds of blocked movement; skips the waypoint when it grows. */
  stuck: number
  /** Seconds physically pinned (no real movement while walking); triggers the
   *  teleport-nudge to free ground when it exceeds the calibratable window
   *  (point 155). */
  pinned: number
  /** Errand points reached so far (design.md §19.10: the meetings must not
   *  keep the errands from arriving). */
  arrivals: number
  /** Its body's pace now (m/s), gained setting off (`setOffSpeed`). */
  pace: number
}

/**
 * Inhabitants with a simple daily routine (design.md §2 lively settlements):
 * they step out of their dwelling through its entrance door, walk the paths
 * to an errand point, linger, walk back, press against the door and slip
 * inside, where they stay until the next outing. On the two door segments
 * (home center ↔ door) collision is skipped — the door is the one deliberate
 * opening in the otherwise impenetrable building (design.md §2).
 */
export function Walkers({
  seed,
  homes,
  errands,
  cloth,
  count,
  colliders,
  radius,
  bank,
  observed,
  dumpId = 'walkers',
}: {
  /** Its vignette id in the bug-report dump. */
  dumpId?: string
  seed: number
  homes: HomeDef[]
  errands: Array<[number, number]>
  cloth: string[]
  count: number
  colliders: Collider[]
  radius: number
  bank: PlaceRiverBank | null
  /** Scene grounds the boundary keeps observer room around (work-order 1252). */
  observed?: readonly ObservedGround[]
}) {
  const { visit } = usePlaceVisitScope()
  const groundHeight = usePlaceGround()
  // Used only to place a wedged body; ordinary walker routes stay unchanged.
  const nav = useMemo(
    () => buildPlaceNavGrid({ radius, bank, observed }, colliders, NPC_RADIUS),
    [radius, bank, observed, colliders],
  )
  const defs = useMemo(() => {
    const rand = mulberry32((seed + 60601) >>> 0)
    const n = Math.min(count, homes.length)
    return Array.from({ length: n }, (_, i) => ({
      home: homes[Math.floor(rand() * homes.length)],
      cloth: cloth[i % cloth.length],
      speed: 1.05 + rand() * 0.5,
      startDelay: 1 + rand() * 9,
      carries: rand() < 0.4,
    }))
  }, [seed, homes, cloth, count])

  const states = useRef<WalkerState[]>([])
  const initialStates = useCallback(() => defs.map((d) => ({
    mode: 'inside' as const,
    route: [],
    seg: 0,
    pause: 0,
    timer: d.startDelay,
    x: d.home.x,
    z: d.home.z,
    yaw: 0,
    stuck: 0,
    pinned: 0,
    arrivals: 0,
    pace: 0,
  })), [defs])
  if (states.current.length !== defs.length) states.current = initialStates()
  const refs = useRef<Array<THREE.Group | null>>([])
  // THE INHABITANTS TAKE NOTICE OF EACH OTHER (design.md §19.10, encounters.ts):
  // who carries the basket NOW (a meeting may hand it over), the meeting board,
  // each walker's greeting bow, and the encounter log the dev hook exposes.
  const loads = useRef<boolean[]>([])
  if (loads.current.length !== defs.length) loads.current = defs.map((d) => d.carries)
  const baskets = useRef<Array<THREE.Object3D | null>>([])
  const board = useRef<EncounterBoard>(createEncounterBoard())
  const bows = useRef<Array<{ current: FigurePose | null }>>([])
  if (bows.current.length !== defs.length) bows.current = defs.map(() => ({ current: null }))
  // Each entry carries the render clock `t` AND `sim`, the life clock the
  // meeting window really runs on: the capped frame step summed over unfrozen
  // frames. The render clock also runs through a frozen shutter and past the
  // 0.1 s step cap on a slow lane, so a span read off `t` overstates a window.
  const encounterLog = useRef<Array<EncounterEvent & { t: number; sim: number }>>([])
  const lifeClock = useRef(0)
  const encounterWorld = useMemo<EncounterWorld>(
    () => ({ standClear: (px, pz) => standingClear(colliders, px, pz, NPC_RADIUS), doorways: homes.map((h) => h.door) }),
    [colliders, homes],
  )
  // Their steps raise dust on dry ground (design.md §19.10, SmokeDust.tsx).
  useDustFeet(() => states.current)

  // The body each walker presents to every other inhabitant (point 578) — it
  // counts only while the walker is actually out: one asleep in its hut must not
  // block the lane above it.
  const bodySet = useContext(InhabitantBodiesContext)
  const bodies = useInhabitantBodies(defs.length)
  const separationWorld = useMemo(
    () => ({
      blocked: (px: number, pz: number) => !standingClear(colliders, px, pz, NPC_RADIUS),
      nudge: (px: number, pz: number) => {
        const free = tryNudgeToFree(colliders, px, pz, NPC_RADIUS)
        return { x: free.pos[0], z: free.pos[1], found: free.found }
      },
    }),
    [colliders],
  )

  // The walkers for the bug-report dump (placeDump.ts): where each is in its
  // round and the load on its head.
  usePlaceDumpProvider(dumpId, () => {
    const figures: PlaceFigureSnapshot[] = []
    const objects: PlaceObjectSnapshot[] = []
    states.current.forEach((st, i) => {
      const g = refs.current[i]
      if (!g) return
      const id = `${dumpId}/${i}`
      figures.push(figureSnapshot(g, {
        id,
        role: 'walker',
        phase: st.mode,
        action: meetingOf(board.current, i) ? 'meet' : st.pause > 0 ? 'pause' : st.mode === 'inside' ? null : 'walk',
        extra: { carries: loads.current[i] ?? false, meeting: meetingOf(board.current, i) !== null, seg: st.seg, route: st.route.length, timer: st.timer, stuck: st.stuck },
      }))
      objects.push(...loadsUnder(g, id))
    })
    return { kind: 'walkers', figures, objects }
  })

  // The walkers for the bug report's `placeLife` section, in every build.
  usePlaceLifeSource(dumpId, () => ({
    inhabitants: states.current.map((st, i): PlaceLifeInhabitant => {
      const end = st.route.length > 0 ? st.route[st.route.length - 1] : null
      const sp = st.mode === 'walk' && st.pause <= 0 ? defs[i]?.speed ?? 0 : 0
      return {
        id: `${dumpId}/${i}`,
        kind: 'errand-walker',
        x: st.x,
        z: st.z,
        // The commanded walking speed along the facing.
        velocity: { x: Math.sin(st.yaw) * sp, z: Math.cos(st.yaw) * sp },
        yaw: st.yaw,
        pose: st.mode === 'inside' ? 'inside' : meetingOf(board.current, i) ? 'meet' : st.pause > 0 ? 'pause' : 'walk',
        errand: {
          situation: 'round',
          phase: st.mode,
          target: st.mode === 'walk' && end ? { x: end[0], z: end[1] } : null,
          arrived: st.pause > 0,
          dwellRemaining: st.pause > 0 ? st.pause : null,
        },
      }
    }),
  }))

  // Dev hook for the headless verification (CLAUDE.md §7.2).
  const heldWalker = useRef<number | null>(null)
  useLayoutEffect(() => {
    states.current = initialStates()
    loads.current = defs.map((d) => d.carries)
    board.current = createEncounterBoard()
    for (const bow of bows.current) bow.current = null
    encounterLog.current = []
    lifeClock.current = 0
    heldWalker.current = null
    for (const body of bodies) body.active = false
  }, [visit, initialStates, defs, bodies])
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeWalkers = {
      states: states.current,
      homes: defs.map((d) => d.home),
      // Who carries the basket NOW, after any handover (design.md §19.10).
      loads: () => [...loads.current],
      // The meetings in progress, the pair cooldowns and the encounter log
      // (meet / handover / part, each with the clock time), so a live check can
      // see a pair meet, face each other, part, and the errands still arrive.
      encounters: () => ({
        meetings: board.current.meetings.map((m) => ({ ...m, progress: meetingProgress(m) })),
        pairCooldown: Object.fromEntries(board.current.pairCooldown),
        rest: Object.fromEntries(board.current.rest),
        log: [...encounterLog.current],
        lifeClock: lifeClock.current,
        arrivals: states.current.map((s) => s.arrivals),
        // Each meeting party's heading error to its partner (rad, 0 = facing).
        facingError: (who: number) => {
          const m = meetingOf(board.current, who)
          const me = states.current[who]
          const other = m ? states.current[m.a === who ? m.b : m.a] : null
          if (!m || !me || !other) return null
          const d = me.yaw - facingYaw(me, other)
          return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))
        },
      }),
      // Each walker's cruise pace (world units per second), so the walk probe
      // can tell a walker at pace from one still easing up to it.
      speeds: defs.map((d) => d.speed),
      // The drawn group, for the walk's foot and stride measurements.
      group: (who: number) => refs.current[who] ?? null,
      // Read the rendered body independently of the surface it should ride.
      sample: (who: number) => {
        const s = states.current[who]
        const g = refs.current[who]
        return s && g ? {
          x: s.x, z: s.z, mode: s.mode, pause: s.pause,
          groundHeight: groundHeight(s.x, s.z),
          drawn: { x: g.position.x, y: g.position.y, z: g.position.z, visible: g.visible },
          held: heldWalker.current === who,
        } : null
      },
      hold: (who: number | null) => { heldWalker.current = who },
    }
    return () => {
      delete w.__placeWalkers
    }
  }, [defs, groundHeight])

  // Priority −1: the walkers move before any figure reads its own ground speed
  // (React subscribes the child figures first), so a stride is solved against
  // this frame's step, not the last one's — a frame late, a planted foot rides
  // forward with the body.
  usePlaceFrame('place-behaviour', ({ clock }, rawDt) => {
    if (isLifeFrozen()) return
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    /** Point 578: this walker's body, pushed clear of the other inhabitants
     *  where its own step left it. Skipped on the door segments, which pass
     *  through the walker's own hut — every direction is blocked in there, and a
     *  wedge escape would teleport it out of its own doorway. */
    const settleBody = (i: number, s: WalkerState, separate: boolean, striding = false) => {
      const b = bodies[i]
      if (!b) return
      b.active = s.mode !== 'inside'
      b.striding = striding
      if (!b.active) return
      const sep = balance.villageLife.separation
      b.x = s.x
      b.z = s.z
      if (!separate) return
      separateBody(bodySet, b, dt, sep, separationWorld)
      s.x = b.x
      s.z = b.z
    }
    // The encounters (design.md §19.10): only a walker out on a lane — not
    // indoors, not lingering at its errand, not on a door segment — may meet.
    const tuning = balance.villageLife.encounters
    lifeClock.current += dt
    const view: EncounterWalker[] = states.current.map((s, i) => ({
      x: s.x,
      z: s.z,
      carries: loads.current[i] ?? false,
      available:
        s.mode === 'walk' && s.pause <= 0 && s.seg >= 1 && s.seg <= s.route.length - 3 &&
        !(import.meta.env.DEV && heldWalker.current === i),
    }))
    for (const e of stepEncounters(board.current, view, loads.current, encounterWorld, tuning, dt, gameRandom)) {
      encounterLog.current.push({ ...e, t, sim: lifeClock.current })
      if (encounterLog.current.length > 64) encounterLog.current.shift()
    }
    // The basket is drawn on whoever carries it now: one carrier, never two or none.
    baskets.current.forEach((m, i) => {
      if (m) m.visible = loads.current[i] ?? false
    })
    defs.forEach((def, i) => {
      const s = states.current[i]
      const g = refs.current[i]
      if (!s || !g) return
      // Freeze the observed walking transform through the asynchronous shutter.
      if (import.meta.env.DEV && heldWalker.current === i) return

      if (s.mode === 'inside') {
        s.pace = 0
        settleBody(i, s, false)
        // Invisible while at home; step out through the door when done. The
        // transform follows the state HERE too (point 509): this branch used to
        // return without writing it, so a walker that had not been out yet kept
        // the identity transform — a figure standing at the settlement origin
        // for its whole first stay indoors, and several of them on one spot.
        g.visible = false
        g.position.set(s.x, groundHeight(s.x, s.z), s.z)
        s.timer -= dt
        if (s.timer <= 0) {
          const e = errands.length > 0 ? errands[Math.floor(gameRandom() * errands.length)] : ([0, 2] as [number, number])
          // Route via a plaza-side midpoint, so walkers follow the lanes.
          const mid: [number, number] = [e[0] * 0.4 + (gameRandom() - 0.5) * 2.5, e[1] * 0.4 + 1 + (gameRandom() - 0.5) * 2.5]
          // Start and end inside the dwelling: out through the door, back
          // in through the door (design.md §2).
          const inside: [number, number] = [def.home.x, def.home.z]
          s.route = [inside, def.home.door, mid, [e[0], e[1]], mid, def.home.door, inside]
          s.seg = 0
          s.pause = 0
          s.x = inside[0]
          s.z = inside[1]
          s.mode = 'walk'
        }
        return
      }

      g.visible = true
      const bow = bows.current[i]
      const meeting = meetingOf(board.current, i)
      if (meeting) {
        // A MEETING: stopped, turned toward the partner at the villagers' spot
        // turn rate, the greeting carried by the facing, a brief bow and the
        // pause itself. Standing still is no wedge: the unstuck clocks hold.
        const other = states.current[meeting.a === i ? meeting.b : meeting.a]
        s.pace = 0
        settleBody(i, s, true)
        if (other) {
          s.yaw = turnYawToward(s.yaw, facingYaw(s, other), VILLAGER_MOTION.spotTurnRate * dt)
          intendHeading(g, facingYaw(s, other), false)
        }
        const lean = bowLean(meeting, tuning.bowLean)
        if (bow) bow.current = lean > 0 ? { ...REST_POSE, lean } : null
        s.pinned = 0
        s.stuck = 0
        g.position.set(s.x, groundHeight(s.x, s.z), s.z)
        g.rotation.y = s.yaw
        return
      }
      if (bow) bow.current = null
      if (s.pause > 0) {
        // Linger at the errand: slight idle sway, no bob.
        s.pause -= dt
        s.pace = 0
        settleBody(i, s, true)
        g.position.set(s.x, groundHeight(s.x, s.z), s.z)
        g.rotation.y = s.yaw + Math.sin(t * 0.6 + i) * 0.35
        intendHeading(g, g.rotation.y, false)
        return
      }

      const target = s.route[s.seg + 1]
      if (!target) {
        // Fully inside the dwelling: disappear until the next outing.
        s.mode = 'inside'
        s.timer = 7 + gameRandom() * 14
        return
      }
      const oldX = s.x
      const oldZ = s.z
      const dx = target[0] - s.x
      const dz = target[1] - s.z
      const d = Math.hypot(dx, dz)
      // setting off from a stand, the body gains its pace (a full pace on the
      // first frame raced the stride far past the walk clip's cadence)
      s.pace = setOffSpeed(s.pace, def.speed, dt)
      const step = s.pace * dt
      // Door segments (home center ↔ door) pass through the own dwelling:
      // no collision there, the walker slips through the entrance door.
      const throughDoor = s.seg === 0 || s.seg === s.route.length - 2
      let turning = false
      if (d <= step + (throughDoor ? 0.08 : 0.35)) {
        // Close enough (the exact point may sit inside a collider).
        s.seg++
        s.stuck = 0
        if (s.seg === 3) {
          s.pause = 2.5 + gameRandom() * 4 // linger at the errand
          s.arrivals++
        }
      } else if (throughDoor) {
        // Turned toward the way, never snapped (a planted foot rides a snap).
        // at the pace its body has: setting off, no tighter than VILLAGER_MOTION.turnRadius
        const turn = steerHeading(s.yaw, Math.atan2(dx, dz), s.pace, dt)
        intendHeading(g, Math.atan2(dx, dz), true)
        s.yaw = turn.yaw
        s.x += Math.sin(s.yaw) * step * turn.pace
        s.z += Math.cos(s.yaw) * step * turn.pace
        s.pace = keptPace(s.pace, step * turn.pace, step)
        turning = turn.pace < 0.3
      } else {
        // Solid objects block inhabitants too; slide along and skip the
        // waypoint if blocked for too long (design.md §2 collision) — and
        // another inhabitant's body is walked ROUND like one (point 657).
        const b657 = bodies[i]
        const want = b657
          ? stepRoundBodies(bodySet, b657, s.x, s.z, s.x + (dx / d) * step, s.z + (dz / d) * step, balance.villageLife.separation, separationWorld.blocked)
          : { x: s.x + (dx / d) * step, z: s.z + (dz / d) * step }
        const [tx, tz] = resolveMove(colliders, want.x, want.z, NPC_RADIUS, [s.x, s.z])
        const moved = Math.hypot(tx - s.x, tz - s.z)
        // The body turns toward where it can really go and steps along its
        // heading: a snapped turn swings a planted foot across the ground.
        // at the pace its body has: setting off, no tighter than VILLAGER_MOTION.turnRadius
        const way = wayHeading(s.x, s.z, tx, tz, dx, dz, step)
        const turn = steerHeading(s.yaw, way, s.pace, dt)
        intendHeading(g, way, true)
        s.yaw = turn.yaw
        ;[s.x, s.z] = resolveMove(colliders, s.x + Math.sin(s.yaw) * step * turn.pace, s.z + Math.cos(s.yaw) * step * turn.pace, NPC_RADIUS, [s.x, s.z])
        // held by its turn or blocked, it sets off on the ramp again
        s.pace = keptPace(s.pace, Math.hypot(s.x - oldX, s.z - oldZ), step)
        turning = turn.pace < 0.3
        if (moved < step * 0.3) {
          s.stuck += dt
          if (s.stuck > 1.4) {
            s.seg++
            s.stuck = 0
          }
        } else {
          s.stuck = 0
        }
      }
      // Belt-and-braces unstuck (point 155): the waypoint-skip above frees most
      // blocks, but a walker wedged in a pocket keeps cycling waypoints while
      // physically pinned. When it has not actually moved for the calibratable
      // window, place it on free ground — inhabitants only, never the player.
      // Turning nearly on the spot is not being wedged: the pinned clock holds.
      if (turning) s.pinned -= dt
      if (Math.hypot(s.x - oldX, s.z - oldZ) < step * 0.1) {
        s.pinned += dt
        if (s.pinned > balance.walkerUnstuckSeconds) {
          const escape = escapeToFree(colliders, s.x, s.z, NPC_RADIUS, nav, def.home.door)
          s.x = escape.pos[0]
          s.z = escape.pos[1]
          // Retire an unreachable errand only after placing the body.
          if (escape.rung === 'grid' || escape.rung === 'home') s.seg++
          s.pinned = 0
          s.stuck = 0
        }
      } else {
        s.pinned = 0
      }
      settleBody(i, s, !throughDoor, true)
      // On the ground: the body's own stride carries the rise and fall.
      g.position.set(s.x, groundHeight(s.x, s.z), s.z)
      g.rotation.y = s.yaw
    })
  }, -1)

  return (
    <>
      {defs.map((def, i) => (
        <group
          key={i}
          visible={false}
          // Born inside its own dwelling (point 509) — where it actually is
          // while it is at home, and never at the settlement origin.
          position={figureStance(def.home)}
          ref={(el) => {
            refs.current[i] = el
          }}
        >
          {/* Some carry a basket on the head, resting on the crown. Every walker
              has one mounted and the frame loop shows it on whoever carries it
              now, so a handover moves the one basket (design.md §19.10); the
              steadying hand follows the shown load. */}
          <Figure
            benchmarkId={`${dumpId}/${i}`}
            cloth={def.cloth}
            pose={bows.current[i]}
            headSteady={steadiedLoad('basket', { ...WALKER_BASKET })}
            headProp={
              <mesh
                ref={(el) => {
                  baskets.current[i] = el
                }}
                name="head-basket"
                visible={loads.current[i] ?? false}
                position={[0, WALKER_BASKET.height / 2, 0]}
                castShadow
              >
                <cylinderGeometry args={[WALKER_BASKET.top, WALKER_BASKET.bottom, WALKER_BASKET.height, 8]} />
                <meshStandardMaterial color="#a3702e" roughness={0.95} />
              </mesh>
            }
          />
        </group>
      ))}
    </>
  )
}

/** How near a waypoint of a route counts as passed. Wider than a stride, so a
 *  figure sliding along a wall beside the waypoint still ticks it off instead of
 *  circling it. */
const WAYPOINT_RADIUS = 1.2

/**
 * The adults at their errands teach RIVER and DIG. The scheduler is the pure
 * `adultWork` module; here it is given the
 * live village, and what comes back is spoken (through the §13.4 hearing curve),
 * shown over the speaker's head, gestured with the point-479 arms and CARRIED
 * OUT — the water carrier walks the path, while a would-be digger collects a
 * partner and the two walk to and work one excavation.
 *
 * These are villagers who stay OUT (unlike `Walkers`, who spend most of their
 * cycle inside a hut): an errand nobody is there to be given teaches nothing.
 * Between errands they stroll to the same named places on their own, which is
 * what keeps the situations that need someone already standing somewhere — the
 * call back from the water, the second digger — castable rather than theoretical.
 */
function ErrandVillagers({
  seed,
  placeId,
  cloth,
  colliders,
  closedPen,
  radius,
  bank,
  observed,
  geography,
  playGround,
  playRocks,
  count,
  childBodies,
  onDigProgress,
}: {
  seed: number
  placeId: string
  cloth: string[]
  colliders: Collider[]
  closedPen?: CircleCollider
  radius: number
  /** The settlement's river bank (work-order 482) — part of the walkable shape
   *  these villagers keep to, since the errands send them out onto it. */
  bank: PlaceRiverBank | null
  /** Scene grounds the boundary keeps observer room around (work-order 1252). */
  observed?: readonly ObservedGround[]
  geography: AdultWorkGeography
  playGround: PlayGround | null
  playRocks: { upstream: ErrandPoint; downstream: ErrandPoint } | null
  count: number
  /** The children's live bodies (work-order 688) — see `AdultWorkView.childrenHear`. */
  childBodies: RefObject<readonly InhabitantBody[]>
  onDigProgress: (progress: readonly DigSiteProgress[]) => void
}) {
  const groundHeight = usePlaceGround()
  const camera = useThree((state) => state.camera)
  const { visit } = usePlaceVisitScope()
  const refs = useRef<Array<THREE.Group | null>>([])
  /** The errand's ONE travelling jar (waterJar.ts), its home at the stand, and
   *  each villager's mounts for it: in the hand, and on the crown. */
  const waterJar = useRef<THREE.Object3D | null>(null)
  const jarHome = useRef<THREE.Object3D | null>(null)
  const headMounts = useRef<Array<THREE.Object3D | null>>([])
  const handMounts = useRef<Array<THREE.Object3D | null>>([])
  const jarHandOver = useRef(newJarHandOver())
  /** The water falling from its lip into the storage pot (work-order 1695). */
  const pourWater = useRef<THREE.Mesh | null>(null)
  /** The water running out along the jar's inside, from its level to the lip. */
  const pourRun = useRef<THREE.Mesh | null>(null)
  /** The jar's insides: what is shown of it empty, and full. */
  const jarHollow = useRef<THREE.Object3D | null>(null)
  const jarWater = useRef<THREE.Object3D | null>(null)
  /** Its mouth, where the fill's ring is centred (work-order 1117). */
  const jarMouth = useRef<THREE.Object3D | null>(null)
  /** The fill's rings on the water, and whether they are up (read by the probe). */
  const fillRingMeshes = useRef<Array<THREE.Mesh | null>>([])
  const fillRingShown = useRef(false)
  /** One ring per villager at the surface round its legs while it stands in
   *  the shallows (point 1590). */
  const wadeRingMeshes = useRef<Array<THREE.Mesh | null>>([])
  const digTools = useRef<Array<THREE.Object3D | null>>([])
  /** What each figure's hands are doing, for the glTF body's clips. */
  const works = useRef<Array<RefObject<FigureWork>>>([])
  /** The glTF body draws (and holds) its own shovel; the hand prop is for the
   *  primitive and the code-built bodies. */
  const figureLook = useContext(FigureLookContext)
  const villagerAsset = figureLook?.villager ?? null
  const gltfBody = !!villagerAsset
  /** The skinned body (glTF or code-built) steadies a head load with a hand,
   *  so its hand carries the full jar up (jarLift.ts); the primitive does not. */
  const steadyingBody = !!figureLook
  /** The stroke the dig progress counts strikes on: the drawn body's own —
   *  the glTF dig clip's period and blade contact, the primitive's otherwise —
   *  so each counted strike (the earth thrown) is a strike the player sees. */
  const digStroke = useMemo(() => {
    const dig = villagerAsset?.clips.dig
    return dig ? { seconds: dig.duration, strikeAt: dig.strike ?? 0 } : PRIMITIVE_DIG_STROKE
  }, [villagerAsset])
  /** A villager PINNED into the fill, by index and progress — the dev route the
   *  verification poses one by. The errand's own fill phase drives the live dip;
   *  this only overrides which man is held and how far along it is. Null
   *  outside a forced frame, which is every real run. */
  const forcedFill = useRef<{
    who: number
    progress: number
    facing: number | null
    /** Where EVERY villager stood when the pin was taken, by index. */
    anchors: Array<{ x: number; z: number }>
  } | null>(null)
  /** Each villager's live y-squash, so his own Figure can keep his head round
   *  through it. Written by the frame loop below, read by the Figure. */
  const squats = useRef<Array<{ current: number }>>([])
  /** Each carrier's lift of the filled jar onto his head (jarLift.ts): its
   *  clock and the carry it saw last frame, and the share his Figure's
   *  steadying hand rises by. */
  const jarLifts = useRef<Array<{ seconds: number | null; carry: AdultCarry }>>([])
  const liftShares = useRef<Array<{ current: number }>>([])
  const rim = Math.max(1, radius - NPC_RADIUS * 2)

  /** Every place a villager may stroll to of its own accord: the head of the
   *  water path and the work sites.
   *
   *  THE FOOT IS NOT AMONG THEM (work-order 688 item 6). It stands on the bank,
   *  inside the children's stage, and an adult loitering there crowds the round
   *  even while he says nothing. Only the water CARRIER goes down, and he goes on
   *  a task and comes back up — which is also what makes him the man the next
   *  situation casts as the one arriving with a full jar. */
  const namedPlaces = useMemo(() => {
    const out: ErrandPoint[] = []
    if (geography.waterHead) out.push(geography.waterHead)
    for (const d of geography.digSites) out.push({ x: d.x, z: d.z })
    return out
  }, [geography])

  const { people, spawnAnchors, work, rand } = usePlaceVisitMemo(() => {
    const r = mulberry32((seed + 30011) >>> 0)
    const spawn = Array.from({ length: count }, (_, i) => {
      const a = (i / Math.max(1, count)) * Math.PI * 2
      const [x, z] = errandStandingSpot(colliders, Math.cos(a) * 7, Math.sin(a) * 7, closedPen)
      return { x, z, free: true }
    })
    return {
      people: spawn,
      // Keep the resolved spawn independently of the positions the frame loop moves.
      spawnAnchors: spawn.map(({ x, z }) => ({ x, z })),
      work: createAdultWork(count, balance.villageLife.adultErrands, useGame.getState().villageDigProgress[placeId]),
      rand: r,
    }
  }, [seed, count, colliders, closedPen, placeId])


  // The settlement's free ground, sampled once per visit (work-order 482/483).
  // An errand sends a villager clear across the village — out to the river bank,
  // which lies past the huts and the compound fences — and a straight-line
  // seeker presses into the first fence on the way and never arrives. This is
  // what it walks around them by; it is built from the same boundary and the
  // same colliders the movement below obeys, so a route can never lead where
  // the step is then refused.
  const nav = useMemo(
    () => buildPlaceNavGrid({ radius, bank, observed }, colliders, NPC_RADIUS),
    [radius, bank, observed, colliders],
  )

  // Per-villager scene state: where it is strolling on its own, how long it has
  // been standing, how long it has dug, and the waypoints it is following round
  // the building fabric.
  const idle = useRef<
    Array<{
      target: ErrandPoint | null
      pause: number
      dug: number
      /** Seconds the dig pose is still held after the rim test last passed
       *  (a shove across the rim's edge must not flicker the stroke). */
      digHold: number
      /** The dig's share of the pose (0 … 1), eased in and out with the bout. */
      digK: number
      stuck: number
      route: NavPoint[] | null
      routeTo: NavPoint | null
      replan: number
      /** Its body's pace now (m/s), gained setting off (`setOffSpeed`). */
      pace: number
    }>
  >([])
  const initializeIdle = useCallback(() => Array.from({ length: count }, (_, i) => ({
    target: null,
    pause: 1 + i * 0.7,
    dug: 0,
    digHold: 0,
    digK: 0,
    stuck: 0,
    route: null,
    routeTo: null,
    replan: 0,
    pace: 0,
  })), [count])
  if (idle.current.length !== count) idle.current = initializeIdle()
  const gestures = useRef<Array<RefObject<GestureState>>>([])
  if (gestures.current.length !== count) {
    gestures.current = Array.from(
      { length: count },
      (_, i) => gestures.current[i] ?? { current: restGesture() },
    )
  }
  const poses = useRef<Array<RefObject<FigurePose | null>>>([])
  if (poses.current.length !== count) {
    poses.current = Array.from(
      { length: count },
      (_, i) =>
        poses.current[i] ?? {
          current: { left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 },
        },
    )
  }
  // Written here, so applied here — see the children at the bank (work-order
  // 1065): a pose applied by the figure itself is drawn a frame late.
  const limbs = useRef<Array<RefObject<FigureLimbs | null>>>([])
  if (limbs.current.length !== count) {
    limbs.current = Array.from({ length: count }, (_, i) => limbs.current[i] ?? { current: null })
  }
  const yaws = useRef<number[]>([])
  if (yaws.current.length !== count) {
    yaws.current = Array.from({ length: count }, (_, i) => yaws.current[i] ?? 0)
  }
  // The heading a speaker still turns toward on the spot, or null.
  const faceTo = useRef<Array<number | null>>([])
  // Dev: each body's yaw as last drawn, and the worst turn beyond the bounded
  // rate one game frame drew (point 1404) — measured in the frame, with its dt.
  const drawnYaw = useRef<Array<number | null>>([])
  const turnWorst = useRef({ over: 0, swing: 0, dt: 0, who: -1 })

  // May a body stand here? The settlement boundary and the collider set
  // together — the same question this component's own step asks. The work
  // module is handed it so the second digger's place beside a dig site is a
  // REAL one; picking his bearing without asking sent him into a hut, where he
  // never arrived while the joined situation counted as shown.
  useLayoutEffect(() => {
    idle.current = initializeIdle()
    for (const gesture of gestures.current) gesture.current = restGesture()
    for (const pose of poses.current) {
      pose.current = { left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 }
    }
    for (const squat of squats.current) squat.current = 0
    jarLifts.current = []
    for (const share of liftShares.current) share.current = 0
    yaws.current.fill(0)
    faceTo.current = []
    drawnYaw.current = []
    forcedFill.current = null
    fillRingShown.current = false
    turnWorst.current = { over: 0, swing: 0, dt: 0, who: -1 }
  }, [visit, initializeIdle])

  const standable = useMemo(
    () => (px: number, pz: number) =>
      insidePlace({ radius, bank, observed }, px, pz, NPC_RADIUS * 2) &&
      standingClear(colliders, px, pz, NPC_RADIUS),
    [colliders, radius, bank, observed],
  )

  // Would a child hear a word spoken here? The radius is the settlement's own
  // hearing radius, read at the call so a debug edit takes effect at once, and
  // an inactive body — a figure that is out of the picture — hears nothing.
  const childrenHear = useCallback(
    (x: number, z: number) => {
      const ear = balance.communication.hearingRadius
      const kids = childBodies.current
      for (const kid of kids) {
        if (!kid.active) continue
        if (Math.hypot(kid.x - x, kid.z - z) <= ear) return true
      }
      return false
    },
    [childBodies],
  )

  // An invitation is spoken wherever the partner happened to be standing when
  // cast. Keep that anchor far enough from every fixed children's place that
  // even the initiator's arrival tolerance cannot put the word in its earshot.
  const invitationClear = useCallback(
    (x: number, z: number) => {
      const margin = balance.communication.hearingRadius + WORK_ARRIVE_RADIUS
      if (playGround && Math.hypot(x - playGround.x, z - playGround.z) - playGround.radius <= margin) return false
      if (geography.waterFoot && Math.hypot(x - geography.waterFoot.x, z - geography.waterFoot.z) <= margin) return false
      if (playRocks) {
        if (Math.hypot(x - playRocks.upstream.x, z - playRocks.upstream.z) <= margin) return false
        if (Math.hypot(x - playRocks.downstream.x, z - playRocks.downstream.z) <= margin) return false
      }
      return true
    },
    [geography, playGround, playRocks],
  )
  const speechFloor = useContext(SpeechFloorContext)
  const vocabulary = useGame((s) => s.vocabulary)
  // The stand's plank turns its front, where the empty jar waits, to the
  // water carrier's own working spot (work-order 1405).
  const standSpot = useMemo(
    () => waterErrandSpots({ standable }, geography)?.carrierSpot ?? geography.waterFoot,
    [geography, standable],
  )
  const standFacing = geography.waterStand ? standYaw(geography.waterStand, standSpot) : 0
  const view = useMemo<AdultWorkView>(
    () => ({ vocabulary, villagers: people, geography, standable, invitationClear, childrenHear, floor: speechFloor ?? undefined }),
    [vocabulary, people, geography, standable, invitationClear, childrenHear, speechFloor],
  )

  // The body each villager presents to every other inhabitant (point 578): two
  // of them sent to neighbouring spots used to end up in one body.
  const bodySet = useContext(InhabitantBodiesContext)
  const bodies = useInhabitantBodies(count)
  const separationWorld = useMemo(
    () => ({
      blocked: (px: number, pz: number) => !standable(px, pz),
      nudge: (px: number, pz: number) => {
        const free = tryNudgeToFree(colliders, px, pz, NPC_RADIUS)
        return { x: free.pos[0], z: free.pos[1], found: free.found }
      },
    }),
    [colliders, standable],
  )

  /** Villager `i`'s carrying-arm aim at a world point, from the shoulder he
   *  drew last, through the trunk's lean at full reach. */
  const armAimAt = (i: number, me: { x: number; z: number }, at: readonly [number, number, number], side: ArmSide = FILL_CARRY_SIDE) =>
    aimFromShoulder(
      drawnShoulder(refs.current[i], limbs.current[i]?.current, side),
      toFigureFrame({ x: me.x, z: me.z, yaw: yaws.current[i] }, { x: at[0], y: at[1] - groundHeight(me.x, me.z), z: at[2] }),
      WORK_LEAN_MAX,
    )

  // Run as this component's first child (FrameFirst): after the children's
  // frame, so the step's hearing guard reads where they stand this frame, and
  // before the figures', so they draw this frame's work clock and step.
  const errandFrame = (rawDt: number) => {
    if (isLifeFrozen()) return
    const dt = Math.min(rawDt, 0.1)
    const cfg = { ...balance.villageLife.adultErrands, digStroke }
    // The errands step first: the strokes drawn below run on the work clock
    // as this step leaves it, so the progress published with it never leads
    // the strike shown.
    stepAdultWork(work, view, dt, cfg, rand)
    onDigProgress(digProgressOf(work, geography.digSites.length))
    // THE TRAVELLING JAR's holder this frame: the pinned man, else whoever
    // carries it, else the stand (one water errand runs at a time).
    const jar = waterJar.current
    const home = jarHome.current
    const jarWho = forcedFill.current?.who ?? people.findIndex((_, k) => ['emptyJar', 'fullJar'].includes(carryOf(work, k)))
    // The empty jar stands on the plank's front edge until a carrier takes it
    // up (work-order 1405); it is back there once he has emptied it into the pot.
    const stand = geography.waterStand
    const spareAt = stand ? standToWorld(stand, standFacing, SPARE_JAR_LOCAL) : null
    if (home) home.visible = !!stand || jarWho >= 0
    const jarProp = jar && home ? { jar, home, hollow: jarHollow.current, water: jarWater.current } : null
    if (jarProp && jarWho < 0) stepWaterJar(jarProp, jarHandOver.current, null, dt)
    let falling: ReturnType<typeof pourStream> = null

    // The first filling carrier's ring: its fill progress and the mouth's spot.
    let ringFill: number | null = null
    let ringX = 0
    let ringZ = 0
    for (let i = 0; i < people.length; i++) {
      const me = people[i]
      const task = taskOf(work, i)
      me.free = !task
      const state = idle.current[i]
      // Where this villager is headed: what it was told, or its own stroll.
      let goal: ErrandPoint | null = null
      let walking = false
      if (task) {
        // `goalOf`, not the task's own place: a water carrier is walked to the
        // head of the path first, where his word falls, and only then to the
        // water.
        goal = task.arrived ? null : goalOf(task)
      } else {
        if (state.pause > 0) {
          state.pause -= dt
        } else if (!state.target) {
          // Half the strolls go to a place the adults work, so the situations
          // that need someone already standing somewhere — above all the carrier
          // coming back up from the water — stay castable rather than theoretical.
          const pick = rand()
          if (pick < 0.55 && namedPlaces.length > 0) {
            state.target = namedPlaces[Math.floor(rand() * namedPlaces.length) % namedPlaces.length]
          } else {
            const a = rand() * Math.PI * 2
            const d = 4 + rand() * Math.max(1, rim - 6)
            const [x, z] = errandStandingSpot(colliders, Math.cos(a) * d, Math.sin(a) * d, closedPen)
            state.target = { x, z }
          }
        } else {
          goal = state.target
        }
      }

      if (!goal) {
        state.route = null
        state.routeTo = null
        state.pace = 0
      }
      if (goal) {
        const dx = goal.x - me.x
        const dz = goal.z - me.z
        const d = Math.hypot(dx, dz)
        const arriveAt = task ? workArrivalRadius(task) : 0.9
        if (d <= arriveAt) {
          // standing: the next walk sets off from a stand again
          state.pace = 0
          if (!task) {
            state.target = null
            state.pause = 3 + rand() * 6
          }
          state.route = null
          state.routeTo = null
          state.stuck = 0
        } else {
          walking = true
          // WHERE THE NEXT STEP GOES: at the goal while the line to it is open,
          // and otherwise at the next waypoint of a route round whatever stands
          // in between. Planning is asked for only when the straight line is
          // actually blocked, and at most once a second per villager, so the
          // ordinary walk across an open village costs nothing at all.
          state.replan -= dt
          if (state.routeTo && (state.routeTo.x !== goal.x || state.routeTo.z !== goal.z)) {
            state.route = null
            state.routeTo = null
          }
          if (!state.route && state.replan <= 0 && !navClearBetween(nav, me.x, me.z, goal.x, goal.z)) {
            state.route = findPlaceRoute(nav, me, goal)
            state.routeTo = { x: goal.x, z: goal.z }
            state.replan = 1
          }
          let aim: ErrandPoint = goal
          if (state.route) {
            advancePlaceRoute(nav, me, state.route, WAYPOINT_RADIUS)
            // Back on the open line: drop the route and walk at the goal again,
            // so the figure never trudges a detour it has already got past.
            if (navClearBetween(nav, me.x, me.z, goal.x, goal.z)) {
              state.route = null
              state.routeTo = null
            } else aim = state.route[0]
          }
          const ax = aim.x - me.x
          const az = aim.z - me.z
          const ad = Math.hypot(ax, az) || 1
          // Land on the turn instead of oscillating across it when the next
          // exact goal is standable but falls in a blocked navigation cell.
          state.pace = setOffSpeed(state.pace, Math.max(0, cfg.pace), dt)
          const step = walkStepLength(ad, state.pace, dt)
          // Point 657: a child (or anyone else) standing on the straight line is
          // walked ROUND — these strolls cross the children's play ground, and a
          // walker that discovered a body only by pressing on it is what the
          // children then could not get past.
          const b657 = bodies[i]
          const direct = { x: me.x + (ax / ad) * step, z: me.z + (az / ad) * step }
          const want = b657
            ? stepRoundBodies(bodySet, b657, me.x, me.z, direct.x, direct.z, balance.villageLife.separation, separationWorld.blocked)
            : direct
          const wantX = want.x
          const wantZ = want.z
          // The WALKABLE SHAPE, not a circle of its own (work-order 482): the
          // errands send a villager out onto the bank lobe, and a circular rim
          // would have frozen it at the plain radius short of the water.
          const inside = insidePlace({ radius, bank, observed }, wantX, wantZ, NPC_RADIUS * 2)
          const [tx, tz] = inside
            ? resolveMove(colliders, wantX, wantZ, NPC_RADIUS, [me.x, me.z])
            : [me.x, me.z]
          // Facing where it WALKS (on a route the waypoint, not the destination
          // behind the huts) — TURNED toward it, never snapped: a new waypoint or
          // a fresh stroll used to swing the body round between two frames. A
          // way far off its heading slows it nearly to a stand while it turns.
          // The step stays the way round bodies and walls, only shortened by
          // that pace, so the turn never walks it into a body it routes round.
          // at the pace its body has: setting off, no tighter than VILLAGER_MOTION.turnRadius
          const way = wayHeading(me.x, me.z, tx, tz, ax, az, step)
          const turn = steerHeading(yaws.current[i], way, state.pace, dt)
          intendHeading(refs.current[i], way, true)
          yaws.current[i] = turn.yaw
          faceTo.current[i] = null
          const sx = me.x + (tx - me.x) * turn.pace
          const sz = me.z + (tz - me.z) * turn.pace
          const [nx, nz] = turn.pace < 1 ? resolveMove(colliders, sx, sz, NPC_RADIUS, [me.x, me.z]) : [tx, tz]
          const moved = Math.hypot(nx - me.x, nz - me.z)
          me.x = nx
          me.z = nz
          // held by its turn or blocked, it sets off on the ramp again
          state.pace = keptPace(state.pace, moved, step)
          // Use the same escape ladder as the household walkers. A body turning
          // nearly on the spot is not stuck.
          if (moved < step * 0.25 && turn.pace >= 0.3) {
            state.stuck += dt
            if (state.stuck > balance.walkerUnstuckSeconds) {
              const anchor = spawnAnchors[i]
              const escape = escapeToFree(colliders, me.x, me.z, NPC_RADIUS, nav, [anchor.x, anchor.z])
              me.x = escape.pos[0]
              me.z = escape.pos[1]
              // A route planned from where it no longer stands is worthless.
              state.route = null
              state.routeTo = null
              if (escape.rung === 'grid' || escape.rung === 'home') {
                if (task) clearTask(work, i)
                else state.target = null
              }
              state.stuck = 0
            }
          } else if (moved >= step * 0.25) {
            state.stuck = 0
          }
        }
      }

      // THE BODY (point 578), resolved where this villager's own step left it,
      // against every other inhabitant of the settlement.
      const body = bodies[i]
      if (body) {
        const sep = balance.villageLife.separation
        body.striding = walking
        body.x = me.x
        body.z = me.z
        separateBody(bodySet, body, dt, sep, separationWorld)
        me.x = body.x
        me.z = body.z
      }

      // THE VILLAGE HOLDS STILL FOR THE PHOTOGRAPH (work-order 1085). The pin
      // held one man's POSE and left every errand running underneath it, so he
      // strolled on while bent double and the camera, aimed at where he stood
      // when he was pinned, photographed an empty bank — which is what the
      // WebGL 2 lane produced on 11.09.2026 while the check reported 18 pass,
      // 0 fail. The faster lane simply walked him further between the pin and
      // the shutter. Pinning HIM alone is not enough either: the frame is judged
      // on a silhouette, and a neighbour who keeps walking arrives behind him
      // and overlaps it. So while the dev route holds a fill, every villager
      // stands on the mark he had when it was taken — the clearance measured at
      // the pin is then the clearance at the shutter, on either lane. Restored
      // AFTER the separation, so no body can push anybody off his mark.
      const held = forcedFill.current?.anchors[i]
      if (held) {
        me.x = held.x
        me.z = held.z
        if (body) {
          body.x = held.x
          body.z = held.z
        }
      }
      const pinned = forcedFill.current?.who === i ? forcedFill.current : null
      // THE LIVE DIP, not only the photographed one. `filling` came from the dev
      // route alone, so the fill pose existed for the camera and never for a
      // player: in the game the carrier stood UPRIGHT at the water for
      // `bankFillSeconds` and then simply had a full jar on his head — the very
      // thing the user could not read on 06.09.2026, and the act this point owes.
      // The errand's own phase drives it now; the dev route only overrides which
      // man is held and how far along his dip is.
      const dipping = task && task.arrived && task.phase === 'fill'
        ? Math.min(1, task.dug / balance.bankFillSeconds)
        : null
      // THE TAKE (work-order 1405): at the table, reaching for the empty jar.
      const taking = task && task.arrived && task.phase === 'take'
        ? Math.min(1, task.dug / balance.waterJarTakeSeconds)
        : null
      // THE POUR (work-order 1695): from his head over the storage pot.
      const pouring = task && task.arrived && task.phase === 'pour'
        ? Math.min(1, task.dug / balance.waterJarPourSeconds)
        : null
      // THE SET-DOWN: from the pot onto the stand.
      const placing = task && task.arrived && task.phase === 'place'
        ? Math.min(1, task.dug / balance.waterJarPlaceSeconds)
        : null

      // WHAT HE IS CARRYING, and what that does to his body: jars keep their
      // established positions; the digging tool lives in the hand pivot so the
      // shaft rides the stroke instead of swinging beside an empty-handed man.
      const carry = carryOf(work, i)
      // THE FULL JAR IS LIFTED, not swapped (jarLift.ts): from the hand at the
      // hip onto the head, on the skinned body with the steadying hand rising
      // with it; the primitive, which balances its load hands-free, raises it
      // over the same eased lift without a hand under it.
      const lift = (jarLifts.current[i] ??= { seconds: null, carry })
      lift.seconds = stepJarLift(lift.seconds, carry, lift.carry, dt)
      lift.carry = carry
      const liftShare = (liftShares.current[i] ??= { current: 1 })
      liftShare.current = jarLiftShare(lift.seconds)
      const headMount = headMounts.current[i] ?? null
      const handMount = handMounts.current[i] ?? null
      const holdsJar = jarWho === i
      const digTool = digTools.current[i]
      const figureWork = (works.current[i] ??= { current: { dig: false, tool: false } }).current
      figureWork.tool = carry === 'digTool'
      figureWork.dig = false
      figureWork.pickUp = null
      figureWork.grip = 0
      if (digTool) digTool.rotation.x = PRIMITIVE_CARRY_TILT
      if (digTool) digTool.visible = carry === 'digTool' && !gltfBody
      const filling = pinned ? pinned.progress : dipping
      // THE JAR CHANGES HANDS (waterJar.ts): the plank's until his hand has
      // closed on it, the hand's down to the river, the crown's on the way
      // back, the stand's own frame's as he pours it out and sets it down.
      const jarAt = holdsJar && jarProp
        ? stepWaterJar(jarProp, jarHandOver.current, { villager: i, handMount, headMount, carry, filling, pouring, placing }, dt)
        : null
      const onCrown = jarAt === 'crown'
      if (headMount) headMount.visible = onCrown
      let rimAt: [number, number, number] | null = null
      if (jarAt === 'hand') figureWork.grip = 1
      if (jarAt === 'down' && jar) {
        rimAt = setDownPoint(jar, { x: me.x, z: me.z, yaw: yaws.current[i] }, placing ?? 0)
      } else if (placing !== null && spareAt) {
        // let go: the hand comes away from the jar in its place on the plank
        rimAt = jarRimPoint(spareAt, { x: me.x, z: me.z, yaw: yaws.current[i] })
      }
      const poured = jarAt === 'pour' && jar && pouring !== null ? pourPoints(jar, jarHandOver.current, pouring) : null
      if (poured && pouring !== null && stand) {
        const pot = potWater(stand, standSpot)
        faceTo.current[i] = Math.atan2(pot.x - me.x, pot.z - me.z)
        falling = pourStream(pouring, POUR_DROP)
      }
      if (placing !== null && stand) faceTo.current[i] = Math.atan2(stand.x - me.x, stand.z - me.z)
      if (taking !== null && spareAt) faceTo.current[i] = Math.atan2(spareAt.x - me.x, spareAt.z - me.z)

      // The pose: a take from the stand wins over everything, then a fill, then
      // digging, then the gesture, then the load on the head, then rest.
      const pose = poses.current[i].current
      const gesture = gestures.current[i]
      gesture.current = advanceGesture(gesture.current, dt)
      if (taking !== null && spareAt) {
        state.dug = 0
        state.digK = 0
        if (digTool) digTool.visible = false
        figureWork.tool = false
        // The carrying arm reaches for the jar's rim from its own drawn
        // shoulder, through the trunk's lean at full reach.
        const grip = jarGripPoint(spareAt, yaws.current[i])
        const reach = takePose(taking, armAimAt(i, me, grip), grip)
        figureWork.pickUp = { kind: 'table', phase: pickPhase(taking, TAKE_REACHED, TAKE_RETURN) }
        if (taking >= TAKE_REACHED) figureWork.grip = 1
        if (pose) {
          pose.left = reach.left
          pose.right = reach.right
          pose.lean = reach.lean
          pose.turn = reach.turn
          copyPoseExtras(pose, reach)
        }
      } else if (pouring !== null && poured) {
        state.dug = 0
        state.digK = 0
        const { hold, under } = poured
        const tipping = pourPose(pouring, armAimAt(i, me, hold), hold, armAimAt(i, me, under, FILL_CARRY_SIDE === 'left' ? 'right' : 'left'), under)
        figureWork.pickUp = { kind: 'table', phase: pickPhase(pouring, POUR_TIPPED, POUR_RIGHTING) }
        if (pose) {
          pose.left = tipping.left
          pose.right = tipping.right
          pose.lean = tipping.lean
          pose.turn = tipping.turn
          copyPoseExtras(pose, tipping)
        }
      } else if (placing !== null && rimAt) {
        state.dug = 0
        state.digK = 0
        const set = placePose(placing, armAimAt(i, me, rimAt), rimAt)
        figureWork.pickUp = { kind: 'table', phase: pickPhase(placing, PLACE_DOWN, PLACE_RELEASE) }
        if (pose) {
          pose.left = set.left
          pose.right = set.right
          pose.lean = set.lean
          pose.turn = set.turn
          copyPoseExtras(pose, set)
        }
      } else if (filling !== null) {
        state.dug = 0
        state.digK = 0
        // The jar rides the dipping hand of its own accord — it hangs inside the
        // arm pivot — so the fill needs only the body that takes it down
        // (design.md §13.4): the glTF body's own bend at the water, the
        // others' y-squash below.
        figureWork.pickUp = { kind: 'ground', phase: pickPhase(filling, FILL_DOWN, FILL_UP) }
        if (digTool) digTool.visible = false
        figureWork.tool = false
        const dip = fillPose(filling)
        if (gltfBody) {
          const down = fillDip(filling)
          const [x, y, z] = fromFigureFrame({ x: me.x, z: me.z, yaw: yaws.current[i] }, fillHandReach(filling))
          const hand: ReachPoint = { point: [x, y + groundHeight(me.x, me.z), z], weight: down }
          dip.reach = { left: 1, lunge: down, at: { left: hand } }
        }
        if (pose) {
          pose.left = dip.left
          pose.right = dip.right
          pose.lean = dip.lean
          pose.turn = dip.turn
          copyPoseExtras(pose, dip)
        }
      } else {
        // THE STROKE HOLDS THROUGH A SHOVE (the dig flicker): a body pushed a
        // hand's breadth across the rim's edge by its partner or a passer-by
        // used to drop the dig pose for that frame, reset the stroke and swing
        // its facing to its walking yaw — a flicker every time. `digBout` keeps
        // the bout for VILLAGER_GLTF.transitionSeconds past the last frame on
        // the rim, and the stroke's clock runs on through it.
        const digging = digBout(state, isDigging(work, i, view), !!task && task.phase === 'dig' && task.arrived, dt)
        // The dig comes and goes as a blend (easeDigWeight): the arms, the
        // trunk and the shovel's turn along the arm together, the stroke's
        // clock held where it stopped while it fades; it restarts from the top
        // once gone.
        state.digK = easeDigWeight(state.digK, digging, dt)
        // the drawn stroke on the work's clock, for both bodies: it advances
        // only while the hole deepens, so it freezes through a hold or a fade,
        // and the strike the progress counts is the one drawn
        const ended = work.digEnded[i]
        state.dug = drawnDigClock(state.dug, task, digging || state.digK > 0, ended)
        if ((task && task.phase === 'dig') || ended !== undefined) figureWork.digT = state.dug + digPhaseOf(i)
        if (digging) {
          figureWork.dig = true
          const siteIndex = task?.siteIndex
          const site = siteIndex === null || siteIndex === undefined ? null : geography.digSites[siteIndex]
          // turned to the pit on the spot, not swung round in one frame: the
          // pit is its one aim, so a word's aim never adds a second turn
          if (site) faceTo.current[i] = Math.atan2(site.x - me.x, site.z - me.z)
        }
        // the shaft along the digging arm: the stroke drives the blade into the pit
        if (digTool) digTool.rotation.x = primitiveToolTilt(state.digK)
        const base = carry === 'fullJar' && !isGesturing(gesture.current) ? HEAD_CARRY_POSE.current : gesturePose(gesture.current)
        const shown = state.digK > 0 ? mixDigPose(base, digPose(state.dug, digPhaseOf(i)), state.digK) : base
        if (pose) {
          pose.left = shown.left
          pose.right = shown.right
          pose.lean = shown.lean
          pose.turn = shown.turn
          copyPoseExtras(pose, shown)
        }
      }
      if (pose) applyFigurePose(limbs.current[i]?.current ?? null, pose)

      const g = refs.current[i]
      if (g) {
        // On the ground: the body's own stride carries the rise and fall.
        g.position.set(me.x, groundHeight(me.x, me.z), me.z)
        const facing = forcedFill.current?.who === i ? forcedFill.current.facing : null
        const aim = faceTo.current[i]
        // The glance (design.md §19.10): only a figure with no aim of its own
        // this frame — a fill, a take, a dig or a word aims it and is exempt.
        const busy = facing !== null || (aim !== null && aim !== undefined) || filling !== null || taking !== null || pouring !== null || placing !== null || figureWork.dig
        const notice = noticeStep(placeNoticeBoard, `errand:${i}`, me, placePlayerPosition, { exempt: busy }, balance.villageLife.notice, dt)
        if (facing !== null) yaws.current[i] = facing
        else if (!busy && glanceActive(notice)) {
          const back = notice.rest ?? yaws.current[i]
          yaws.current[i] = glanceYaw(notice, yaws.current[i], me, placePlayerPosition, VILLAGER_MOTION.spotTurnRate * dt)
          intendHeading(g, notice.glance > 0 ? bearingTo(me, placePlayerPosition) : back, false)
        }
        else if (aim !== null && aim !== undefined) {
          yaws.current[i] = turnToward(yaws.current[i], aim, VILLAGER_MOTION.spotTurnRate * dt)
          intendHeading(g, aim, false)
          if (yaws.current[i] === aim) faceTo.current[i] = null
        }
        if (import.meta.env.DEV) {
          const was = drawnYaw.current[i]
          const now = yaws.current[i]
          if (was !== null && was !== undefined && facing === null) {
            const swing = Math.abs(Math.atan2(Math.sin(now - was), Math.cos(now - was)))
            const over = swing - Math.max(cfg.pace / VILLAGER_MOTION.turnRadius, VILLAGER_MOTION.spotTurnRate) * dt
            if (over > turnWorst.current.over) turnWorst.current = { over, swing, dt, who: i }
          }
          drawnYaw.current[i] = now
        }
        g.rotation.y = yaws.current[i]
        // THE SINK, which is half of what makes a fill read as fetching rather
        // than as falling: a y-squash on the figure's own group (work-order
        // 1085); the glTF body bends its joints instead (its pick-up clip).
        const squash = filling === null || gltfBody ? 1 : fillSquat(filling)
        g.scale.set(1, squash, 1)
        const squatRef = squats.current[i]
        if (squatRef) squatRef.current = squash
      }
      const mouth = holdsJar ? jarMouth.current : null
      if (filling !== null && ringFill === null && mouth) {
        mouth.updateWorldMatrix(true, false)
        const at = mouth.getWorldPosition(new THREE.Vector3())
        ringFill = filling
        ringX = at.x
        ringZ = at.z
      }
    }

    const water = pourWater.current
    if (water) {
      water.visible = falling !== null
      if (falling) {
        pouredJar(1, _pourAt, _pourTurn, _pourLip)
        water.position.set(_pourLip.x, _pourLip.y - (falling.top + falling.bottom) / 2, _pourLip.z)
        water.scale.set(1, falling.bottom - falling.top, 1)
      }
    }
    const run = pourRun.current
    if (run) {
      // from the sinking level up to the lip, for as long as he holds water
      run.visible = falling !== null && falling.top === 0
      const level = (jarWater.current?.scale.y ?? 1) * (JAR_HEIGHT / 2 - JAR_WATER_DROP)
      run.scale.y = JAR_HEIGHT / 2 - level + 0.01
      run.position.y = (JAR_HEIGHT / 2 + level) / 2
      run.position.z = JAR_RIM_R - 0.012 - (JAR_HEIGHT / 2 - run.position.y) * JAR_TAPER
    }

    // THE SURFACE ANSWERS THE DIP (work-order 1117, design.md §13.4): rings
    // spread from the jar's mouth on the water for exactly as long as a fill runs.
    const rings = fillRings(ringFill)
    fillRingShown.current = rings !== null
    fillRingMeshes.current.forEach((mesh, k) => {
      if (!mesh) return
      const ring = rings?.[k]
      mesh.visible = !!ring && ring.opacity > 0
      if (!ring) return
      mesh.position.set(ringX, -BANK_WATER_DROP + FILL_RING_LIFT, ringZ)
      mesh.scale.setScalar(ring.radius)
      ;(mesh.material as THREE.MeshBasicMaterial).opacity = ring.opacity
    })

    // A villager standing in the shallows shows the waterline at its legs
    // (point 1590): the near-opaque surface alone read as standing ON it.
    wadeRingMeshes.current.forEach((mesh, i) => {
      const p = people[i]
      if (!mesh) return
      const ring = p ? wadeRing(-BANK_WATER_DROP - groundHeight(p.x, p.z)) : null
      mesh.visible = !!ring
      if (!ring || !p) return
      mesh.position.set(p.x, -BANK_WATER_DROP + FILL_RING_LIFT, p.z)
      mesh.scale.setScalar(ring.radius)
      ;(mesh.material as THREE.MeshBasicMaterial).opacity = ring.opacity
    })

    for (const said of work.emitted) {
      // The speaker turns to what he is talking about as he says it: a word
      // thrown over a shoulder at nothing reads as nothing at all. The word and
      // its gesture take the new yaw now; the body turns to it on the spot from
      // the next frame, never swung round in one.
      const speaker = people[said.speaker]
      if (speaker) {
        const aim = Math.atan2(said.aim.x - speaker.x, said.aim.z - speaker.z)
        faceTo.current[said.speaker] = aim
        const lift = groundHeight(speaker.x, speaker.z)
        const figure = refs.current[said.speaker]
        const arms = limbs.current[said.speaker]?.current
        speakWork(camera, said, speaker, aim, figure, gestures.current[said.speaker], (side) => drawnShoulder(figure, arms, side), lift)
      }
    }
  }

  // The errands for the bug-report dump (placeDump.ts), in every build: each
  // villager's task and carry, the jars on heads, in hands and on the stand,
  // and the dig sites' progress.
  usePlaceDumpProvider('errands', () => {
    const figures: PlaceFigureSnapshot[] = []
    const objects: PlaceObjectSnapshot[] = []
    people.forEach((p, i) => {
      const g = refs.current[i]
      if (!g) return
      const id = `errands/${i}`
      const task = taskOf(work, i)
      figures.push(figureSnapshot(g, {
        id,
        role: 'villager',
        phase: task ? task.phase : p.free ? 'free' : 'idle',
        action: task ? task.situation : null,
        extra: {
          carry: carryOf(work, i),
          digging: isDigging(work, i, view),
          ...(task ? { siteIndex: task.siteIndex, target: { x: task.x, z: task.z }, arrived: task.arrived, partner: task.partner, progress: task.dug } : {}),
        },
      }))
      objects.push(...loadsUnder(g, id))
    })
    const spare = waterJar.current
    if (spare && spare.parent === jarHome.current && shownInScene(spare)) {
      objects.push(objectSnapshot(spare, { id: 'errands/stand-jar/spare', kind: jarWater.current?.visible ? 'jar-full' : 'jar-empty', holder: 'water-stand' }))
    }
    const dug = digProgressOf(work, geography.digSites.length)
    return {
      kind: 'errand-villagers',
      state: {
        staged: { ...work.staged },
        waterStand: geography.waterStand,
        digSites: geography.digSites.map((d, k) => ({ ...d, ...dug[k] })),
      },
      figures,
      objects,
    }
  })

  // The adults for the bug report's `placeLife` section, in every build: each
  // villager's errand and the scheduler `__placeErrands` reports.
  usePlaceLifeSource('errands', () => {
    const inhabitants: PlaceLifeInhabitant[] = people.map((p, i) => {
      const task = taskOf(work, i)
      const yaw = yaws.current[i] ?? 0
      // The drawn body's own measured ground speed, where the figure keeps one.
      let speed: number | null = null
      refs.current[i]?.traverse((o) => {
        if (speed === null && o.userData.walk) speed = (o.userData.walk as { speed: number }).speed
      })
      const dwell = dwellOf(task)
      return {
        id: `errands/${i}`,
        kind: 'adult',
        x: p.x,
        z: p.z,
        velocity: speed === null ? null : { x: Math.sin(yaw) * speed, z: Math.cos(yaw) * speed },
        yaw,
        pose: isDigging(work, i, view) ? 'dig' : task ? task.phase : p.free ? 'free' : 'idle',
        errand: {
          situation: task ? task.situation : null,
          phase: task ? task.phase : null,
          target: task ? { x: task.x, z: task.z } : null,
          arrived: task ? task.arrived : false,
          dwellRemaining: dwell,
        },
      }
    })
    const dug = digProgressOf(work, geography.digSites.length)
    return {
      inhabitants,
      errands: {
        staged: { ...work.staged } as Record<string, number>,
        last: work.last ? { id: work.last.id, concept: work.last.concept, speaker: work.last.speaker, age: work.last.age } : null,
        silenceSeconds: work.last ? work.last.age : work.clock,
        nextCastIn: work.next,
      },
      geography: {
        waterHead: geography.waterHead,
        waterFoot: geography.waterFoot,
        waterStand: geography.waterStand,
        digSites: geography.digSites.map((d, k) => ({ ...d, ...dug[k] })),
      },
    }
  })

  // Dev hook for the headless verification (CLAUDE.md §7.2): what the adults
  // have said this visit, and what each of them is doing about it.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeErrands = () => ({
      staged: { ...work.staged },
      last: work.last ? { ...work.last } : null,
      /** The storage pot's mouth (world), and whether water falls into it. */
      waterPot: geography.waterStand ? potWater(geography.waterStand, standSpot) : null,
      pourFalling: pourWater.current?.visible ?? false,
      standArrivalRadius: balance.waterStandArrivalRadius,
      /** The fill ring as drawn (work-order 1117): up, and where the water is. */
      fillRing: {
        shown: fillRingShown.current,
        visible: fillRingMeshes.current.filter((m) => m?.visible).length,
        surfaceY: -BANK_WATER_DROP,
      },
      geography: {
        waterHead: geography.waterHead,
        waterFoot: geography.waterFoot,
        waterFill: geography.waterFill,
        waterExit: geography.waterExit ?? null,
        waterStand: geography.waterStand,
        digSites: geography.digSites.map((d) => ({ ...d })),
      },
      digProgress: digProgressOf(work, geography.digSites.length),
      /** The worst turn past the bounded rate any frame drew (point 1404). */
      turnWorst: { ...turnWorst.current },
      resetTurnWorst: () => {
        turnWorst.current = { over: 0, swing: 0, dt: 0, who: -1 }
      },
      villagers: people.map((p, i) => {
        const task = taskOf(work, i)
        // WHAT IS ACTUALLY DRAWN, not what the pose intended (work-order 1085):
        // the squash on the figure's own group and the world height its carrying
        // hand reached. A fill is judged by the body that arrived at the water,
        // and re-deriving either from the pose would prove only that the maths
        // agrees with itself.
        const g = refs.current[i]
        let handY = null
        let headAspect = null
        let mouthY = null
        let hipsShare: number | null = null
        let gait: { walk: number; jog: number; sprint: number } | null = null
        let speed: number | null = null
        if (g) {
          g.updateWorldMatrix(true, true)
          g.traverse((o) => {
            if (o.name === 'hand-left') handY = o.getWorldPosition(new THREE.Vector3()).y
            // the pelvis over the feet, as a share of its height in the bind pose
            if (o instanceof THREE.SkinnedMesh && hipsShare === null) {
              const k = o.skeleton.bones.findIndex((b) => b.name === 'bone-hips')
              if (k >= 0) {
                const bind = o.skeleton.boneInverses[k].clone().invert().elements[13] * o.getWorldScale(new THREE.Vector3()).y
                hipsShare = (o.skeleton.bones[k].getWorldPosition(new THREE.Vector3()).y - g.position.y) / bind
              }
            }
            if (o.name === 'jar-mouth') mouthY = o.getWorldPosition(new THREE.Vector3()).y
            // the gait the body is drawn in, at its own measured ground speed
            if (o.userData.gait && !gait) gait = o.userData.gait
            if (o.userData.walk && speed === null) speed = (o.userData.walk as { speed: number }).speed
            // THE HEAD AS DRAWN, in world extents: a squat shortens a man, it does
            // not deflate his skull, so the ratio of the head's world height to its
            // world width must stay 1 through the sink (work-order 1085).
            if (o.name === 'figure-head') {
              // HOW TALL THE DRAWN HEAD IS AGAINST HOW WIDE, off its world matrix.
              // A sphere of radius r maps to an ellipsoid whose world half-extent
              // along an axis is r times that row's length, so equal rows ARE a
              // round head — squash, lean and counter-rotation all included.
              // `Box3.setFromObject` answers a different question and was measured
              // giving 0.73 for a head this says is 1.000: it transforms the
              // GEOMETRY'S BOX, whose corners swing out under the head's own
              // counter-rotation. The box is not the sphere.
              const e = o.matrixWorld.elements
              const rowLen = (a: number, b: number, c: number) => Math.hypot(e[a], e[b], e[c])
              const wide = rowLen(0, 4, 8)
              headAspect = wide > 1e-6 ? rowLen(1, 5, 9) / wide : null
            }
          })
        }
        return {
          x: p.x,
          z: p.z,
          free: p.free,
          digging: isDigging(work, i, view),
          filling: forcedFill.current?.who === i
            ? forcedFill.current.progress
            : task && task.arrived && task.phase === 'fill'
              ? Math.min(1, task.dug / balance.bankFillSeconds)
              : null,
          yaw: yaws.current[i] ?? 0,
          drawn: { squatY: g ? g.scale.y : null, hipsShare, handY, headAspect, mouthY, feetY: g ? g.position.y : null, groundY: groundHeight(p.x, p.z), wadeRing: wadeRingMeshes.current[i]?.visible ?? null, gait, speed },
          carry: carryOf(work, i),
          // how far a full jar has come up from his hand onto his head (jarLift.ts)
          lift: liftShares.current[i]?.current ?? 1,
          work: task
            ? { situation: task.situation, phase: task.phase, siteIndex: task.siteIndex, x: task.x, z: task.z, arrived: task.arrived,
                partner: task.partner, owes: !!task.owes, hushed: !!task.hushed, withheld: !!task.withheld,
                pending: task.pendingWord?.concept ?? null, childrenHear: view.childrenHear(p.x, p.z),
                // The take at the stand and where he stands for it (work-order 1405).
                taking: task.arrived && task.phase === 'take' ? Math.min(1, task.dug / balance.waterJarTakeSeconds) : null,
                pouring: task.arrived && task.phase === 'pour' ? Math.min(1, task.dug / balance.waterJarPourSeconds) : null,
                placing: task.arrived && task.phase === 'place' ? Math.min(1, task.dug / balance.waterJarPlaceSeconds) : null,
                tableSpot: task.tableSpot ?? null, dwellRemaining: dwellOf(task) }
            : null,
          gesture: gestures.current[i] ? { ...gestures.current[i].current } : null,
        }
      }),
    })
    // PUTS THE VILLAGE'S OWN CASTING QUEUE ON ONE SITUATION (work-order 1136).
    // The water errand is held by ONE carrier at a time and waits its turn in a
    // fair round-robin behind the two digging situations, so a fixed sample
    // window can miss it entirely: measured 10.09.2026, the `adult-errands`
    // rung saw MANY errands run alone and exactly ONE inside the full pass, and
    // the twelve green climbs before it had measured nothing.
    //
    // This does NOT stage the errand. It moves the cursor to the named
    // situation and lets the next step cast NOW; whether the situation is
    // castable at all, who is free to take it, where the two of them stand and
    // every phase afterwards stay the game's own. A hook that assembled the
    // tasks itself would be a drill recreating the aftermath, and would stay
    // green over a casting that no longer works.
    w.__placeCastErrand = (id: AdultSituationId) => {
      const at = ADULT_SITUATIONS.indexOf(id)
      if (at < 0) return false
      work.cursor = at
      work.next = 0
      return true
    }
    // Pins one villager into the fill pose at a given progress, or releases him
    // with `null`, overriding the live dip the errand's fill phase drives. This
    // exists so the POSE the design decided on can be photographed on the
    // figure it belongs to, at a chosen moment (work-order 1085).
    w.__placeForceFill = (who: number | null, progress = 0.5, facing: number | null = null) => {
      forcedFill.current =
        who === null
          ? null
          : { who, progress, facing, anchors: people.map((p) => ({ x: p.x, z: p.z })) }
    }
    return () => {
      delete w.__placeErrands
      delete w.__placeCastErrand
      delete w.__placeForceFill
    }
  }, [work, people, geography, view, groundHeight])
  // The full jar on its way up, where the hand has brought it: after the
  // figures' own frames, which move the hand and the crown once more.
  const liftedJarFrame = () => {
    const jar = waterJar.current
    const who = headMounts.current.findIndex((m) => !!m && m === jar?.parent)
    const hand = handMounts.current[who]
    if (jar && hand) placeLiftedJar(jar, hand, liftShares.current[who]?.current ?? 1, HEAD_JAR_REST, steadyingBody ? LIFT_SETTLE : 0)
  }

  return (
    <>
      <FrameFirst frame={errandFrame} />
      {people.map((p, i) => (
        <group
          key={i}
          // A render can reapply this position between frame updates. Use the
          // same ground height as the frame, including at the wading fill spot.
          position={figureStance(p, groundHeight(p.x, p.z))}
          ref={(el) => {
            refs.current[i] = el
          }}
        >
          {/* The water carrier's open jar (Jar, below; the task walkers still
              carry a closed one). The EMPTY one hangs in his hand, inside the
              arm pivot, so it goes where the hand goes. */}
          <Figure
            benchmarkId={`adults/${i}`}
            cloth={cloth[i % cloth.length]}
            pose={poses.current[i]}
            limbs={limbs.current[i]}
            work={(works.current[i] ??= { current: { dig: false, tool: false } })}
            squat={(squats.current[i] ??= { current: 1 })}
            headSteady={steadiedLoad('jar', { bottom: JAR_WAIST_R, top: JAR_RIM_R, height: JAR_HEIGHT })}
            headLift={(liftShares.current[i] ??= { current: 1 })}
            headProp={
              <group
                name="head-jar-mount"
                visible={false}
                ref={(el) => {
                  headMounts.current[i] = el
                }}
              />
            }
            handProp={
              <>
                <group
                  name="hand-jar-mount"
                  userData={{ villager: i }}
                  ref={(el) => {
                    handMounts.current[i] = el
                  }}
                />
                <group
                  name="digging-tool"
                  ref={(el) => {
                    digTools.current[i] = el
                  }}
                  visible={false}
                  rotation={[PRIMITIVE_CARRY_TILT, 0, 0]}
                >
                  <Shovel />
                </group>
              </>
            }
          />
        </group>
      ))}
      <FrameFirst frame={liftedJarFrame} />
      {geography.waterStand && (
        <WaterStand
          x={geography.waterStand.x}
          z={geography.waterStand.z}
          yaw={standFacing}
        />
      )}
      {/* The errand's one travelling jar, open and empty or full; the frame
          loop hands it from the stand to the hand, the crown, the pot and back. */}
      <group ref={jarHome} position={[geography.waterStand?.x ?? 0, 0, geography.waterStand?.z ?? 0]} rotation={[0, standFacing, 0]}>
        <group ref={waterJar} name="stand-jar-empty">
          <JarBody />
          <group ref={jarHollow}>
            <JarHollow />
          </group>
          <group ref={jarWater} visible={false}>
            <JarWater />
          </group>
          <mesh ref={pourRun} name="pour-run" visible={false} rotation={[JAR_TAPER, Math.PI, 0]}>
            <planeGeometry args={[POUR_WATER_R * 2.4, 1]} />
            <PourWaterMaterial />
          </mesh>
          <object3D name="jar-mouth" position={[0, JAR_HEIGHT / 2, 0]} ref={jarMouth} />
        </group>
        <mesh name="pour-water" ref={pourWater} visible={false}>
          <latheGeometry args={[POUR_PROFILE, 10]} />
          <PourWaterMaterial />
        </mesh>
      </group>
      {Array.from({ length: balance.bankFillRing.count }, (_, k) => (
        <mesh
          key={`fill-ring-${k}`}
          name="fill-ring"
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
          ref={(el) => {
            fillRingMeshes.current[k] = el
          }}
        >
          {/* Unit ring, scaled to the ring's radius by the frame loop. */}
          <ringGeometry args={[1 - FILL_RING_WIDTH, 1, 40]} />
          <meshBasicMaterial color={FILL_RING_COLOR} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
      {people.map((_, i) => (
        <mesh
          key={`wade-ring-${i}`}
          name="wade-ring"
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
          ref={(el) => {
            wadeRingMeshes.current[i] = el
          }}
        >
          {/* Unit collar, scaled to the ring's radius by the frame loop. */}
          <ringGeometry args={[WADE_RING_INNER, 1, 32]} />
          <meshBasicMaterial color={FILL_RING_COLOR} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </>
  )
}

// --- The water carrier's jar (work-order 1087) -----------------------------
//
// BOTH JARS ARE THE SAME VESSEL, and it is OPEN. It used to be one closed opaque
// cylinder in both states, and the full one was the empty one moved onto the
// head: the user (06.09.2026) could see no water in it and therefore could not
// tell that water was being fetched. The mouth is open now, and what stands
// inside it is what tells the two apart at a glance — a dark hollow in the empty
// one, the river's own tone at the rim in the full one.
//
// The mouth is kept nearly as wide as the body (rim 0.155 against the 0.16
// waist). A head-carried jar sits near the player's own eye height, so its
// mouth is seen at a shallow angle; a wider mouth is a wider ellipse, which is
// what makes the reading survive the distance the player watches from.
const JAR_RIM_R = 0.155
/** The full jar's rest on the carrier's crown: upright, its brim-full water
 *  level with it (the meniscus proud of the rim is what shows the water from a
 *  standing eye). It leaned 9 degrees ahead and 6 aside before, water and all. */
const HEAD_JAR_REST: JarRest = {
  position: new THREE.Vector3(0, JAR_HEIGHT / 2, 0),
  quaternion: new THREE.Quaternion(),
}
const JAR_WAIST_R = 0.16
/** The falling water's radius at the lip, and how far it falls from there into
 *  the storage pot's neck (m). */
const POUR_WATER_R = 0.032
const POUR_DROP = 0.18
/** The falling water's outline over a unit fall: rounded over the lip, then
 *  drawn thinner as it falls. */
const POUR_PROFILE = [[0.55, -0.5], [0.62, -0.1], [0.8, 0.25], [0.95, 0.42], [0.8, 0.52], [0.45, 0.57], [0, 0.58]]
  .map(([r, y]) => new THREE.Vector2(r * POUR_WATER_R, y))
/** How far the jar's wall narrows toward its foot (rad). */
const JAR_TAPER = (0.155 - 0.13) / JAR_HEIGHT
const _pourAt = new THREE.Vector3()
const _pourLip = new THREE.Vector3()
const _pourTurn = new THREE.Quaternion()
const JAR_BASE_R = 0.13
/** The fill ring's band width as a fraction of its radius, its lift over the
 *  surface against z-fighting (m), and its colour: the river's own foam. */
const FILL_RING_WIDTH = 0.16
/** The wade ripple's inner edge as a fraction of its radius (art constant):
 *  a band about 3 cm wide, a line on the water rather than a disc. */
const WADE_RING_INNER = 0.85
const FILL_RING_LIFT = 0.012
const FILL_RING_COLOR = RIVER_WATER_TONES.foam
/** How far below the rim the water stands in a full jar: brim-full. */
const JAR_WATER_DROP = 0.03
/** How flat the meniscus is against the hemisphere its geometry starts from.
 *  A FULL hemisphere of the rim's radius stands 0.117 m over a jar 0.32 m tall —
 *  a ball on a pot, not water in it, and not the "shallow dome standing slightly
 *  proud of the rim" its own drawing describes. Flattened to 0.65 of that
 *  (about 9.6 cm tall, from 3 cm below the rim) it clears the rim by about
 *  6.5 cm — judged at the picture: 3 cm left a stripe too thin to read at the distance a player watches from,
 *  and the full hemisphere read as a ball sitting on a pot. */
const JAR_MENISCUS_FLATTEN = 0.65
/** How far below the rim the dark hollow of an EMPTY jar sits: a shadow well down. */
const JAR_HOLLOW_DROP = 0.13

/** The open vessel, without what is in it. */
function JarBody() {
  return (
    <>
      <mesh castShadow>
        <cylinderGeometry args={[JAR_RIM_R, JAR_WAIST_R, JAR_HEIGHT, 14, 1, true]} />
        {/* Double-sided: the inner wall is half of what an open mouth reads as. */}
        <meshStandardMaterial color="#8a5a30" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* The base, so the vessel is a jar and not a tube. */}
      <mesh position={[0, -JAR_HEIGHT / 2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[JAR_BASE_R, 14]} />
        <meshStandardMaterial color="#6b4423" roughness={1} side={THREE.DoubleSide} />
      </mesh>
    </>
  )
}

/** The jar's water as it runs out and falls. */
function PourWaterMaterial() {
  return (
    <meshStandardMaterial
      color={RIVER_WATER_TONES.sheen}
      roughness={0.14}
      metalness={WATER_METALNESS}
      emissive={RIVER_WATER_TONES.deep}
      emissiveIntensity={0.35}
      side={THREE.DoubleSide}
    />
  )
}

/** The dark inside of an empty jar. */
function JarHollow() {
  return (
    <mesh position={[0, JAR_HEIGHT / 2 - JAR_HOLLOW_DROP, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[JAR_WAIST_R - 0.02, 14]} />
      <meshStandardMaterial color="#241a12" roughness={1} side={THREE.DoubleSide} />
    </mesh>
  )
}

/**
 * The water in a full jar: a shallow DOME standing slightly proud of the rim,
 * not a flat disc in it. A head-carried jar's mouth sits at about 1.66 m and
 * the player's eye at about 1.6 m, so a disc inside the rim is nearly edge-on
 * from a standing eye and reads as
 * nothing. A meniscus breaks the rim line and shows as a bright cap.
 */
function JarWater() {
  return (
    <>
      <mesh position={[0, JAR_HEIGHT / 2 - JAR_WATER_DROP, 0]} scale={[1, JAR_MENISCUS_FLATTEN, 1]}>
        <sphereGeometry args={[JAR_RIM_R - 0.008, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color={RIVER_WATER_TONES.sheen}
          roughness={0.14}
          metalness={WATER_METALNESS}
          emissive={RIVER_WATER_TONES.deep}
          emissiveIntensity={0.35}
        />
      </mesh>
      {/* The river's own sheen, glossy like the water it came from, with a
          little light of its own so the disc still reads in the shade of the
          carrier's own head. */}
      <mesh position={[0, JAR_HEIGHT / 2 - JAR_WATER_DROP, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[JAR_RIM_R - 0.012, 14]} />
        <meshStandardMaterial
          color={RIVER_WATER_TONES.sheen}
          roughness={0.14}
          metalness={WATER_METALNESS}
          emissive={RIVER_WATER_TONES.deep}
          emissiveIntensity={0.35}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  )
}

/**
 * Where a villager's shoulder on `side` is DRAWN, in metres in his own group's
 * frame (work-order 1405): the glTF body's `upperArm` bone, else the
 * primitive figure's arm pivot. Every body has its own build, so an aim solved
 * from an assumed shoulder misses a jar a metre off by the difference.
 */
function drawnShoulder(
  figure: THREE.Object3D | null,
  limbs: FigureLimbs | null | undefined,
  side: ArmSide,
): [number, number, number] {
  const fallback: [number, number, number] = [(side === 'left' ? 1 : -1) * FIGURE_LIMBS.shoulderX, FIGURE_LIMBS.shoulderY, 0]
  if (!figure) return fallback
  const joint = figure.getObjectByName(side === 'left' ? 'bone-upperArm.L' : 'bone-upperArm.R') ?? limbs?.arms[side === 'left' ? 0 : 1]
  if (!joint) return fallback
  figure.updateWorldMatrix(true, false)
  joint.updateWorldMatrix(true, false)
  const at = figure.worldToLocal(joint.getWorldPosition(new THREE.Vector3()))
  return [at.x, at.y, at.z]
}

/**
 * THE VILLAGE WATER STAND (work-order 1087): a low platform beside the fire
 * with the village's ONE water jar on it, and the storage pot its water goes
 * into standing in front (work-order 1695). It is what gives the errand's
 * return leg a destination. The jar itself is the errand's own prop.
 */
function WaterStand({ x, z, yaw }: {
  x: number
  z: number
  /** Its front, where the jar stands, toward the carrier's place (waterStand.ts). */
  yaw: number
}) {
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {/* Four short posts and a plank top — the same worn timber the village's
          other frames are built from. */}
      {[
        [-0.34, -0.34],
        [0.34, -0.34],
        [-0.34, 0.34],
        [0.34, 0.34],
      ].map(([px, pz]) => (
        <mesh key={`${px},${pz}`} position={[px, 0.16, pz]} castShadow>
          <cylinderGeometry args={[0.05, 0.06, 0.32, 5]} />
          <meshStandardMaterial color="#5f4526" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[STAND_PLANK_WIDTH, 0.07, 0.92]} />
        <meshStandardMaterial color="#6b5433" roughness={0.92} />
      </mesh>
      <StoragePot />
    </group>
  )
}

/** The big clay pot the fetched water is poured into. Dark inside: it shows no
 *  water level, so it needs no consumer (work-order 1695). */
function StoragePot() {
  const { x, z, height, radius, mouthRadius } = balance.waterStandPot
  const profile = useMemo(() => {
    const neck = mouthRadius * 0.86
    return [
      [radius * 0.5, 0], [radius * 0.8, 0.1], [radius * 0.97, 0.26], [radius, 0.42], [radius * 0.9, 0.62],
      [neck + (radius - neck) * 0.3, 0.8], [neck, 0.89], [mouthRadius, 1], [mouthRadius - 0.02, 1], [neck - 0.02, 0.88],
    ].map(([r, h]) => new THREE.Vector2(r, h * height))
  }, [height, radius, mouthRadius])
  return (
    <group name="storage-pot" position={[x, 0, z]}>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[profile, 24]} />
        <meshStandardMaterial color="#7d4a2c" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, height * 0.88, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[mouthRadius * 0.86, 24]} />
        <meshStandardMaterial color="#1a120c" roughness={1} />
      </mesh>
    </group>
  )
}

/**
 * Speaks one word of the adults' work (work-order 688): the single atom through
 * the §13.4 hearing curve, the reading over the speaker's head, and the gesture
 * on his own arms, aimed at the water, the invited adult, or the excavation.
 *
 * The DISTANCE decides all three, exactly as it does for the children (point
 * 580): what the player could not hear teaches him nothing however plainly he
 * saw the work, so beyond the hearing radius the villager's arms stay down.
 *
 * The first DIG beckons to its listener; the second indicates the excavation.
 * Their repeated word and unchanged pair distinguish the invitation from a
 * generic "come" reading.
 */
function speakWork(
  camera: THREE.Camera,
  said: SpokenWord,
  speaker: { x: number; z: number },
  yaw: number,
  anchor: THREE.Group | null,
  gesture: RefObject<GestureState>,
  shoulderOf: (side: ArmSide) => [number, number, number],
  /** The ground under the speaker, so the aim is taken from his own shoulder. */
  lift: number,
): void {
  const distance = placePlayerPosition.active
    ? Math.hypot(speaker.x - placePlayerPosition.x, speaker.z - placePlayerPosition.z)
    : Infinity
  if (import.meta.env.DEV) {
    // Why a spoken work word did or did not raise its note, for the checks.
    const w = window as unknown as { __workSpeech?: unknown[] }
    w.__workSpeech = [...(w.__workSpeech ?? []).slice(-7), { speaker: said.speaker, purpose: said.purpose,
      at: performance.now() / 1000, distance, audible: speechReach(distance).audible, anchor: !!anchor, gesture: !!gesture }]
  }
  const { utterance, plan } = conceptSpeech(said.concept, useGame.getState().vocabulary, distance, { bearing: speechBearing(camera, speaker) })
  playSpeech(plan)
  if (speechReach(distance).audible) {
    useGame.getState().hearUtterance(utterance)
    if (anchor) {
      speakOverhead(`villager-${said.speaker}`, [utterance], anchor, { floor: true, seconds: speechLabelSeconds(1) })
    }
  }
  // FROM THE ARM'S OWN SHOULDER (work-order 1405): measured from the body's
  // centre, a point at a jar a metre off ran parallel past it.
  const target = toFigureFrame({ x: speaker.x, z: speaker.z, yaw }, { ...said.aim, y: said.aim.y - lift })
  const side = gestureArm(Math.atan2(target[0], target[2]))
  gesture.current = gestureIfHeard(distance, said.purpose === 'invitation' ? 'beckon' : 'indicate', {
    ...aimFromShoulder(shoulderOf(side), target, INDICATE_LEAN),
    side,
    target: [said.aim.x, said.aim.y, said.aim.z],
    phase: said.speaker * 1.1, // no two villagers beat in lockstep
  })
}

/** Standing traders on the plaza that slowly look around. */
function Traders({ seed, cloth }: { seed: number; cloth: string[] }) {
  const groundHeight = usePlaceGround()
  const spots = useMemo(() => portTraderSpots(seed), [seed])
  const refs = useRef<Array<THREE.Group | null>>([])
  // Bodies the passers-by go round (point 578).
  useStandingBodies(spots)
  usePlaceFrame('place-behaviour', ({ clock }) => {
    if (isLifeFrozen()) return
    const t = clock.elapsedTime
    refs.current.forEach((g, i) => {
      const s = spots[i]
      if (!g || !s) return
      g.rotation.y = Math.sin(t * 0.4 + s.phase) * 0.8
    })
  })
  return (
    <>
      {spots.map((s, i) => (
        <group
          key={i}
          position={[s.x, groundHeight(s.x, s.z), s.z]}
          ref={(el) => {
            refs.current[i] = el
          }}
        >
          <Figure benchmarkId={`traders/${i}`} cloth={cloth[(i + 1) % cloth.length]} role="trader" />
        </group>
      ))}
    </>
  )
}

/**
 * The dev-mode watch of point 509.3: NO inhabitant may stand at a transform no
 * placement ever wrote. It reads the drawn scene rather than any one vignette's
 * state, so it catches the next occurrence wherever it is born — a new vignette
 * that forgets to place its figures is reported by any run, headless or manual,
 * instead of by a passing observation.
 *
 * The world position is what it judges, because the figure group itself always
 * sits at its parent's origin: the parent IS the placement. Sampled about once
 * a second — a transform nothing wrote does not heal between frames, and a full
 * scene traverse per frame would cost the settlement real time.
 */
function useUnplacedInhabitantWatch(placeId: string, anchors: readonly PlaceSpot[]): void {
  const scene = useThree((s) => s.scene)
  const probe = useMemo(() => new THREE.Vector3(), [])
  const nextCheck = useRef(0)
  usePlaceFrame('place-behaviour', ({ clock }) => {
    if (!import.meta.env.DEV) return
    if (clock.elapsedTime < nextCheck.current) return
    nextCheck.current = clock.elapsedTime + 1
    let unplaced = 0
    scene.traverse((o) => {
      if (o.name !== 'inhabitant') return
      o.getWorldPosition(probe)
      if (unplacedInhabitant(probe, anchors)) unplaced++
    })
    devAssert(
      unplaced === 0,
      'inhabitant-unplaced',
      () =>
        `${placeId}: ${unplaced} inhabitant(s) stand at the settlement origin — ` +
        'a transform no placement ever wrote',
    )
  })
}

export function PlaceLife({
  kind,
  size = 1,
  seed,
  placeId,
  style,
  buildings,
  firePos,
  homes,
  errands,
  digSites,
  bank,
  waterPath,
  waterStand,
  playRocks,
  playGround,
  loom,
  rocks,
  climbRock,
  pen,
  colliders,
  radius,
  observed,
  onDigProgress,
  fisheryFire,
  fireOut = false,
}: {
  kind: 'port' | 'village'
  /** Settlement size (design.md §4.1): big cities show more bustle. */
  size?: number
  seed: number
  placeId: string
  style: RegionPlaceStyle
  buildings: Array<[number, number]>
  firePos: [number, number]
  homes: HomeDef[]
  errands: Array<[number, number]>
  /** The ground work the adults teach DIG at (point 483/688). */
  digSites: DigSite[]
  /** The walkable river bank, where the settlement stands on a river
   *  (work-order 482): the ground the children's stage stands on, and part of
   *  the walkable shape the errands, walkers and navigation grid use. */
  bank: PlaceRiverBank | null
  /** The village's water path (work-order 688): its head in the village, where
   *  the carriers speak, its foot at the river, where neither does, and the
   *  fill spot in the water where the jar is dipped (work-order 1087). */
  waterPath: { head: { x: number; z: number }; foot: { x: number; z: number }; fill: { x: number; z: number } } | null
  /** The village water stand (work-order 1087): where the errand is ordered and
   *  where the filled jars are set down. */
  waterStand: { x: number; z: number } | null
  /** The two play rocks of the children's bank game (work-order 687), and the
   *  settlement's loose boulders — one of which a child climbs and names while
   *  the group roams, so ROCK is heard at a stone that is no part of the game. */
  playRocks: {
    upstream: { x: number; z: number }
    downstream: { x: number; z: number }
    /** The instance scale they are drawn at — the children's round measures the
     *  flank it reaches for through it (work-order 1065). */
    scale: number
  } | null
  /** The children's roaming quarter, decided by the layout (work-order 688) so
   *  the adults' work sites can be placed clear of it. */
  playGround: PlayGround | null
  /** The weaver's loom (work-order 1157): the seat at the middle of a warp
   *  stretched on the river's own axis, and the two stakes it runs between.
   *  Null where the plan left the station no room, and in every port. */
  loom: LoomStation | null
  rocks: Array<[number, number, number]>
  /** Which of those boulders the layout derived for the climb (work-order 1082),
   *  or null where it left no room and the round must search for one. */
  climbRock: [number, number, number] | null
  pen: PenDef | null
  colliders: Collider[]
  /** The settlement's walkable radius, for navigation and movement (point 480);
   *  the children's tag ground is `playGround`. */
  radius: number
  /** Scene grounds the boundary keeps observer room around (work-order 1252). */
  observed?: readonly ObservedGround[]
  /** Publishes strike-quantized progress to the site meshes in PlaceScene. */
  onDigProgress: (progress: readonly DigSiteProgress[]) => void
  /** The fishers' fire's thatch, rain and people (point 1275). */
  fisheryFire?: FisheryFireEnv
  /** The yard fire is out under rain (point 348): its cook, tender and the
   *  bundle-carrier are inside, at the hearth in the hut, until it is relit. */
  fireOut?: boolean
}) {
  const { visit } = usePlaceVisitScope()
  const speechTime = useRef(0)
  useLayoutEffect(() => {
    speechTime.current = 0
  }, [visit])
  usePlaceFrame('place-behaviour', (_, dt) => { speechTime.current += Math.min(dt, 0.1) })
  const speechFloor = usePlaceVisitMemo(() => new SpeechFloor(() => placePlayerPosition, () => speechTime.current, placeId, () => !!useUi.getState().drumPerformance), [placeId])
  let hash = 0
  for (const c of placeId) hash = (hash * 31 + c.charCodeAt(0)) | 0
  const localSeed = (seed ^ hash) >>> 0

  // THE SETTLEMENT'S INHABITANT BODIES (work-order point 578). One set per
  // settlement, shared by every life vignette below: the defect was that no
  // villager was in any set the others resolved against, so children and adults
  // alike walked into one another and stayed there as one tangle of limbs. Every
  // vignette claims its slots from it and gives them back when it goes.
  const inhabitantBodies = useMemo(() => createInhabitantSet(), [])
  // WHERE THE CHILDREN ARE, for the one part of the settlement that has to know
  // (work-order 688): the adults' work holds a word rather than say it into a
  // passing child's ear. `Kids` publishes the bodies it already moves and
  // `ErrandVillagers` reads them, so nothing is copied and nothing is stale.
  const childBodies = useRef<readonly InhabitantBody[]>([])

  // Dev hook for the headless verification and for diagnosing motion defects
  // (point 657): the whole body registry, so a live trace can say WHAT stood
  // where a figure pressed. Dev-only, like `__placeTag`.
  usePlaceVisitEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeBodies = () =>
      inhabitantBodies.bodies.map((b) => ({
        x: b.x,
        z: b.z,
        scale: b.scale,
        active: b.active,
        fixed: b.fixed,
      }))
    return () => {
      delete w.__placeBodies
    }
  }, [inhabitantBodies])

  // The cold-weather dress of §19.13, from THIS settlement's own place and the
  // date — like the settlement's weather, and for the same reason. Almost every
  // people has none: see the evidence notes in systems/dress.ts.
  const cloaks = useColdCloaks(placeId, style.cloth)

  // The limb tessellation of the current graphics level (point 479). Read ONCE
  // here, not per figure: a settlement mounts a couple of dozen of them.
  const limbSegments = useUi(effectiveFigureLimbSegments)

  // The skinned, dressed villagers' look (work-order "villager dress"); null
  // on the low preset, which keeps the primitive figure.
  const figureLook = useFigureLook(placeId, style.cloth)

  // Whether this village has a well at all (point 1092) — the same answer the
  // layout's colliders and keep-clear spots are built from, so the drawn prop
  // and the reserved ground cannot disagree.
  const hasWell = villageHasWell(placeId)

  // Seasonal presence (point 142, "the young men are gone"): the adult walkers
  // thin in a people's away season — the Maasai at the dry-season highland
  // camps (PERIOD), the Tuareg on the autumn caravan, the Sahel farmers out at
  // the field huts in the rains — while the home vignettes REMAIN
  // (the research's shape: "a camp of women, children and elders"). The children
  // thin WITH the camp but never vanish (point 480): the group that plays tag is
  // smaller in the away season, so the player count genuinely changes with the
  // calendar, and at one child the game falls back to ordinary idling rather
  // than having a child chase itself. Sedentary peoples never thin. Read once
  // per visit, like the dress: time does not advance inside a settlement.
  const presence = useVisitPresence(placeId)

  // How many children play here today. Fixed for the visit, like the presence
  // it scales with, and never below one.
  const kidCount = Math.max(1, Math.round(balance.villageLife.tag.childCount * presence))

  // The places the adults WORK (work-order 688). Every one of them is the
  // layout's own, so a villager works exactly where the scene draws the work. A
  // settlement with no river carries no water path, and its adults then teach
  // only DIG rather than point at water that is not there.
  const workGeography = useMemo<AdultWorkGeography>(
    () => ({
      waterHead: waterPath ? { x: waterPath.head.x, z: waterPath.head.z } : null,
      waterFoot: waterPath ? { x: waterPath.foot.x, z: waterPath.foot.z } : null,
      waterFill: waterPath ? { x: waterPath.fill.x, z: waterPath.fill.z } : null,
      waterExit: waterPath && bank ? bankFillExit(bank, waterPath.fill) : null,
      waterStand: waterStand ? { x: waterStand.x, z: waterStand.z } : null,
      digSites,
    }),
    [waterPath, waterStand, digSites, bank],
  )

  // WHERE they play comes from the LAYOUT (work-order 688): far enough from
  // every adult vignette that the §13.4 hearing range separates the two groups
  // (point 481.4) and against the village's own walls, so the chase is watched
  // with the settlement behind it (point 524). It moved out of this component
  // because the adults' dig sites are placed CLEAR of it, and a quarter derived
  // once there and once here would be two quarters (points 129/378). The
  // balanceVersion subscription re-renders this component on a live balance
  // change, since its render reads balance values (child count, climb
  // threshold, fallback play radius).
  useGame((s) => s.balanceVersion)
  // A VILLAGE WITHOUT A QUARTER IS NOT A PASS. The separation assert below
  // accepts `!playGround` outright, so on its own the one state that switches
  // the bank stage off entirely went by as success (GPT-5.6 Sol, first
  // cross-vendor round, C1): a bankless settlement's chase drops onto an
  // origin-centred disc with no clearance, and a bank village mounts no
  // children at all. The fallback stays — a malformed layout must not take the
  // scene down — but this assert says so.
  devAssert(
    !!playGround,
    'tag-play-ground-missing',
    () =>
      `${placeId}: a settlement with no children's quarter — the chase falls back to the origin ` +
      `and the bank stage is switched off (a bank village then mounts no children)`,
  )
  // Point 524.2: a ground that had to give up its separation leaves two teaching
  // voices inside one earshot. Nothing in the shipped villages reaches this, so
  // it is armed as an assert rather than answered by a second mechanism.
  devAssert(
    !playGround || playGround.clearance >= balance.communication.hearingRadius,
    'tag-play-ground-unseparated',
    () =>
      `${placeId}: the play ground clears the adults by only ${playGround?.clearance.toFixed(1)} m ` +
      `(fabric ${playGround?.fabric.toFixed(2)}) — the playground must clear its own adult vignettes`,
  )

  // THE CHILDREN'S STAGE (work-order 687): the two play rocks, the water the
  // opening call points at, an ordinary village boulder that is no part of the
  // game, and the quarter the group roams in between cycles. A settlement
  // without a bank carries no stage, and its children keep the tag round.
  const bankStage = useMemo<BankStage | null>(() => {
    if (kind !== 'village' || !bank || !playRocks || !playGround) return null
    // The nearest loose boulder to the children's own quarter — the one they
    // would plausibly be standing at anyway. It is the guard that keeps ROCK
    // from meaning only a game target. A missing stone is a malformed bank
    // stage, reported below; it must never select a different game.
    //
    // A STONE THAT CAN BE STOOD ON (work-order 1080), AND ONE PLACED TO BE
    // CLIMBED (work-order 1082). The layout derives it — just off the rim of the
    // children's own quarter, at the top of the scatter's size range — and the
    // round is handed that one; climbBoulder's own search stays as the fallback
    // for a fabric that left no room, taking the nearest climbable stone or, failing
    // that, the tallest the settlement has, rather than dropping the whole
    // off-game ROCK: a low step still reads as getting up onto a rock, an
    // unreachable guard reads as nothing at all.
    const boulder = climbBoulder(rocks, playGround, balance.villageLife.bankGame.climbableRockTop, climbRock)
    if (!boulder) return null
    return {
      upstream: playRocks.upstream,
      downstream: playRocks.downstream,
      // The stone as the picture draws it, so the tapping child's hand is solved
      // against the flank the player sees (work-order 1065).
      flank: playRockFlank(playRocks),
      // The waterline straight out from the settlement's middle, which is what
      // the drawn river is: the call points at the water, not at a bank stop.
      water: { x: bank.nx * bank.distance, z: bank.nz * bank.distance },
      boulder,
      roam: { x: playGround.x, z: playGround.z, radius: playGround.radius },
    }
  }, [kind, bank, playRocks, rocks, climbRock, playGround])

  devAssert(kind !== 'village' || !bank || !!bankStage, 'bank-game-stage-missing',
    () => `${placeId}: a village bank has no complete children's game stage`)

  // Every settlement always carries a play ground (`layout.ts` builds one for every
  // settlement of that kind); the fallback keeps a malformed layout from taking
  // the whole scene down, and the assert above is what reports it.
  const ground = playGround ?? {
    x: 0,
    z: 0,
    radius: balance.villageLife.tag.playRadius,
    clearance: 0,
    openness: 1,
    fabric: 1,
  }

  // The spots this settlement hands out to its homes, adult stations, errands
  // and buildings (point 509; the children's ground and the loom are not
  // listed): what tells an inhabitant
  // standing at the middle of a village apart from one that was never placed —
  // a settlement whose own layout puts a figure at its origin is not reported.
  const placementAnchors = useMemo<PlaceSpot[]>(() => {
    const out: PlaceSpot[] = homes.map((h) => ({ x: h.x, z: h.z }))
    for (const [ax, az] of villageAdultStations(firePos, placeId)) out.push({ x: ax, z: az })
    for (const [ex, ez] of errands) out.push({ x: ex, z: ez })
    for (const [bx, bz] of buildings) out.push({ x: bx, z: bz })
    return out
  }, [homes, firePos, errands, buildings, placeId])
  useUnplacedInhabitantWatch(placeId, placementAnchors)
  // The fire gathering's fixed neighbours (design.md §19.10): the kneeling
  // tender it forms round, the cook, the bundle-carrier's stop, the adults'
  // stations and the standing vignettes nearby, and every doorway.
  const gatherTender = useMemo<[number, number]>(() => [firePos[0] - 1.3, firePos[1] - 0.7], [firePos])
  const gatherAvoid = useMemo<Array<readonly [number, number]>>(
    () => [
      [firePos[0] + 1.2, firePos[1] + 1.0],
      [firePos[0] + 0.7, firePos[1] + 1.8],
      ...villageAdultStations(firePos, placeId),
      VILLAGE_SPOTS.talkers,
      VILLAGE_SPOTS.pounder,
      VILLAGE_SPOTS.drummer,
    ],
    [firePos, placeId],
  )
  const gatherDoorways = useMemo(() => homes.map((h) => h.door), [homes])
  // The glance at the traveller (design.md §19.10): one board per settlement,
  // so its cap counts every inhabitant of this place and nobody of the last one.
  usePlaceVisitEffect(() => {
    placeNoticeBoard.entries.clear()
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__placeNotice = () => [...placeNoticeBoard.entries].map(([id, e]) => ({ id, glance: e.glance, cooldown: e.cooldown, returning: e.rest !== null }))
    return () => { delete w.__placeNotice }
  }, [placeId])

  if (kind === 'port') {
    return (
      <ColdCloaksContext.Provider value={cloaks}>
        <LimbDetailContext.Provider value={limbSegments}>
      <FigureLookContext.Provider value={figureLook}>
          <InhabitantBodiesContext.Provider value={inhabitantBodies}>
          <SpeechFloorContext.Provider value={speechFloor}>
            <PlaceDumpGroup id="kids" kind="kids">
              <Kids
                childBodies={childBodies}
                x={ground.x}
                z={ground.z}
                playRadius={ground.radius}
                count={kidCount}
                seed={localSeed}
                cloth={style.cloth}
                colliders={colliders}
                radius={radius}
                stage={null}
                bank={bank}
                observed={observed}
              />
            </PlaceDumpGroup>
            <PlaceDumpGroup id="porters" kind="porters">
              <Porters seed={localSeed} stops={buildings} cloth={style.cloth} colliders={colliders} radius={radius} bank={bank} observed={observed} count={1 + size} />
            </PlaceDumpGroup>
            <PlaceDumpGroup id="traders" kind="traders">
              <Traders seed={localSeed} cloth={style.cloth} />
            </PlaceDumpGroup>
            <PlaceDumpGroup id="talkers" kind="talkers">
              <Talkers x={PORT_TALKERS[0]} z={PORT_TALKERS[1]} cloth={style.cloth} />
            </PlaceDumpGroup>
            <Walkers seed={localSeed} homes={homes} errands={errands} cloth={style.cloth} count={2 + size * 2} colliders={colliders} radius={radius} bank={bank} observed={observed} />
            <DressLineup cloth={style.cloth} />
          </SpeechFloorContext.Provider>
        </InhabitantBodiesContext.Provider>
        </FigureLookContext.Provider>
      </LimbDetailContext.Provider>
      </ColdCloaksContext.Provider>
    )
  }
  return (
    <ColdCloaksContext.Provider value={cloaks}>
      <LimbDetailContext.Provider value={limbSegments}>
      <FigureLookContext.Provider value={figureLook}>
        <InhabitantBodiesContext.Provider value={inhabitantBodies}>
          <SpeechFloorContext.Provider value={speechFloor}>
          {!fireOut && (
            <PlaceDumpGroup id="cook" kind="cook">
              <Cook x={firePos[0] + 1.2} z={firePos[1] + 1.0} cloth={style.cloth[0]} />
            </PlaceDumpGroup>
          )}
          <DressLineup cloth={style.cloth} />
          {loom && (
            <PlaceDumpGroup id="loom" kind="loom">
              <Loom
                key={`loom-${placeId}`}
                placeId={placeId}
                station={loom}
                cloth={style.cloth[1 % style.cloth.length]}
                weave={style.bandColor}
                childBodies={childBodies}
              />
            </PlaceDumpGroup>
          )}
          {(!bank || bankStage) && (
            <PlaceDumpGroup id="kids" kind="kids">
              <Kids
                childBodies={childBodies}
                x={ground.x}
                z={ground.z}
                playRadius={ground.radius}
                count={kidCount}
                seed={localSeed}
                cloth={style.cloth}
                colliders={colliders}
                radius={radius}
                stage={bankStage}
                bank={bank}
                observed={observed}
              />
            </PlaceDumpGroup>
          )}
          {/* Adults teach RIVER and DIG through water errands and paired digging. */}
          <ErrandVillagers
            placeId={placeId}
            childBodies={childBodies}
            seed={localSeed}
            cloth={style.cloth}
            colliders={colliders}
            closedPen={pen?.closed ? pen : undefined}
            radius={radius}
            bank={bank}
            observed={observed}
            geography={workGeography}
            playGround={playGround}
            playRocks={playRocks}
            onDigProgress={onDigProgress}
            count={Math.max(1, Math.round(balance.villageLife.adultErrands.villagerCount * presence))}
          />
          {/* The fisherman's dugout beside the children's bank game (work-order 1237). */}
          {bank && <RiverFishery key={`fishery-${placeId}`} bank={bank} cloth={[2, 0, 1, 3, 4].map((k) => style.cloth[k % style.cloth.length])} seed={localSeed} fireEnv={fisheryFire} />}
          <PlaceDumpGroup id="goats" kind="goats">
            <Goats seed={localSeed} count={pen ? 4 : 3} pen={pen} colliders={colliders} />
          </PlaceDumpGroup>
          {/* The kraal herd, sized by the rinderpest phase of the visit date (point 359). */}
          {pen && (
            <PlaceDumpGroup id="cattle" kind="cattle">
              <KraalCattle seed={localSeed} placeId={placeId} pen={pen} colliders={colliders} />
            </PlaceDumpGroup>
          )}
          <Walkers seed={localSeed} homes={homes} errands={errands} cloth={style.cloth} count={Math.max(1, Math.round(5 * presence))} colliders={colliders} radius={radius} bank={bank} observed={observed} />
          {/* Inhabitant/prop interactions (design.md §19). */}
          {!fireOut && (
            <PlaceDumpGroup id="fire-tender" kind="fire-tender">
              <FireTender x={firePos[0] - 1.3} z={firePos[1] - 0.7} cloth={style.cloth[2 % style.cloth.length]} />
            </PlaceDumpGroup>
          )}
          {!fireOut && (
            <PlaceDumpGroup id="fire-gathering" kind="fire-gathering">
              <FireGathering
                fire={firePos}
                tender={gatherTender}
                avoid={gatherAvoid}
                doorways={gatherDoorways}
                colliders={colliders}
                cloth={style.cloth}
              />
            </PlaceDumpGroup>
          )}
          <PlaceDumpGroup id="talkers" kind="talkers">
            <Talkers x={VILLAGE_SPOTS.talkers[0]} z={VILLAGE_SPOTS.talkers[1]} cloth={style.cloth} />
          </PlaceDumpGroup>
          {/* A riverside village's pair pounds by the fishers' fire (RiverFishery, point 1282). */}
          {!bank && <Pounder x={VILLAGE_SPOTS.pounder[0]} z={VILLAGE_SPOTS.pounder[1]} cloth={[style.cloth[0], style.cloth[3 % style.cloth.length]]} />}
          <PlaceDumpGroup id="drummer" kind="drummer">
            <Drummer x={VILLAGE_SPOTS.drummer[0]} z={VILLAGE_SPOTS.drummer[1]} cloth={style.cloth[1 % style.cloth.length]} />
          </PlaceDumpGroup>
          {hasWell && <Well x={VILLAGE_SPOTS.well[0]} z={VILLAGE_SPOTS.well[1]} />}
          {homes.length > 0 && !fireOut && (
            <PlaceDumpGroup id="task-walker-bundle" kind="task-walker-bundle">
              <TaskWalker
                home={homes[0]}
                target={[firePos[0] + 0.7, firePos[1] + 1.8]}
                cloth={style.cloth[0]}
                carry="bundle"
                colliders={colliders}
                startDelay={4}
                dumpId="task-walker-bundle"
              />
            </PlaceDumpGroup>
          )}
          {/* The jar carrier belongs to the well. Where there is none, every jar
              journey is the errand adults' on the water path (point 1087) and
              no silent third carrier walks beside the teaching. */}
          {hasWell && homes.length > 1 && (
            <PlaceDumpGroup id="task-walker-jar" kind="task-walker-jar">
              <TaskWalker
                home={homes[1]}
                target={[VILLAGE_SPOTS.well[0] - 1.1, VILLAGE_SPOTS.well[1]]}
                cloth={style.cloth[1 % style.cloth.length]}
                carry="jar"
                colliders={colliders}
                startDelay={9}
                dumpId="task-walker-jar"
              />
            </PlaceDumpGroup>
          )}
        </SpeechFloorContext.Provider>
        </InhabitantBodiesContext.Provider>
      </FigureLookContext.Provider>
      </LimbDetailContext.Provider>
    </ColdCloaksContext.Provider>
  )
}

/** Seconds an arrived errand still stays at its stop; null while walking or for a phase without a timed stay. */
function dwellOf(task: ReturnType<typeof taskOf>): number | null {
  if (!task || !task.arrived) return null
  const left = task.phase === 'dig' ? balance.villageLife.adultErrands.digSeconds - task.dug
    : task.phase === 'fill' ? balance.bankFillSeconds - task.dug
      : task.phase === 'take' ? balance.waterJarTakeSeconds - task.dug
        : task.phase === 'pour' ? balance.waterJarPourSeconds - task.dug
          : task.phase === 'place' ? balance.waterJarPlaceSeconds - task.dug
            : null
  return left === null ? null : Math.max(0, left)
}
