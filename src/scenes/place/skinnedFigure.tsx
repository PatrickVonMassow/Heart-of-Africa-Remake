// The settlement's villager on a skinned body (code-built, or the glTF body
// once its asset is loaded), dressed from the appearance table (work-order
// "villager dress"; medium and high presets — the low preset keeps the
// primitive figure of placeFigure.tsx).
//
// It takes exactly the primitive figure's props and publishes the same pivots
// (`limbs`), so no vignette changes how it poses a person: the pivots are an
// invisible VIRTUAL primitive rig, and render/figureRig.ts carries what is
// written on them onto the bones (see there for why). The named anchors the
// verification reads — `figure-head`, `hand-left`, `hand-right` — sit on the
// bones, so they report where the drawn body really is.

import { usePlaceFrame } from '../../systems/placeFrame'
import { FIGURE_SETTLE_PRIORITY } from '../../render/cascadeSkip'
import { Fragment, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { ScenePortal } from './scenePortal'
import * as THREE from 'three/webgpu'
import { FIGURE_LIMBS } from '../../render/figures'
import { FigureWarmupEnabled, queueFigureWarmup } from '../../render/figureWarmup'
import { applyFigurePose, restingArmRefs, type FigureLimbs } from '../../render/figurePose'
import { advanceGesture, ELBOW_DEFAULT, gesturePose, type FigurePose, type GestureState } from '../../render/gesture'
import {
  bodyProportions,
  createSkeleton,
  type BodyProportions,
  type BoneName,
} from '../../render/figureBody'
import type { VillagerAsset } from '../../render/villagerAsset'
import { carriesColumnWeight, ColumnDriver, columnRig } from '../../render/villagerSkirtDriver'
import { restBounds } from '../../render/villagerBody'
import { createGltfSkeleton, type GltfPerson } from '../../render/villagerFigureBody'
import { gaitWeights } from '../../render/villagerRig'
import { figureMaterial } from '../../render/figureDress'
import { contactCrouch, contactLean, contactWantsLean, gazeAngles, gazeDirection, gestureArmEuler, hangToward, holdsPosedReach, LEAN_BONES, FOREARM_ROLL_SHARE, leastLean, refineLean, liftReachable, newGaze, nextRelease, palmNormal, palmRollAngle, showHand, palmRollCenter, pointReach, searchDeepBend, solveTwoBone, stepGaze, unsquashHead } from '../../render/figureRig'
import {
  approach,
  armAtRest,
  crouchTarget,
  figureCrownOffset,
  headLoadGrip,
  kneelBlend,
  legDims,
  legExtent,
  restingMotion,
  stepWalk,
  walkPose,
  type HipJoint,
  type HeadLoadShape,
  type WalkMotion,
  type WalkPose,
} from '../../render/figureWalk'
import { VILLAGER_ASSET, VILLAGER_MOTION, VILLAGER_POSE } from '../../config/balance'
import { appearanceFor, skinTone, type AgeGroup, type DressLayer, type Sex } from '../../systems/appearance'
import type { ActorRoleKind } from '../../systems/actorLabels'
import { markActor } from '../actorLabelSource'
import { isLifeFrozen } from './lifeFreeze'
import { easeLiftMotion } from './jarLift'
import { REST_POSE_ARMS, type FigureLook } from './placeFigureContext'
import { cachedFigure, cachedGltfFigure, cachedPerson, FigureCacheContext, holdGeometry, releaseGeometry, type FigureCache } from './figureCache'
import { figureIdentity, type FigureIdentity } from './figureIdentity'
import type { FigureWork } from './placeFigureContext'
import { Shovel } from './shovel'
import { takeHeading } from './headingIntent'
import { applyClipLayers, applyHandShapes, clipLayers, gazeHead, gripShaft, handShapes, hangLoadedArm, leanTrunk, loadAngle, loadShare, newTrunkBase, placeShovel, poseShoulders, shiftWeight, stepClipLayers, takeTrunkBase } from './gltfClipLayers'

/** The figure's whole scene graph, built once per identity and look. */
interface Rig {
  p: BodyProportions
  meshes: THREE.SkinnedMesh[]
  bones: Record<BoneName, THREE.Bone>
  skeleton: THREE.Skeleton
  /** The top of the drawn head, on the head bone: where a head load rests. */
  crown: THREE.Object3D
  hands: [THREE.Object3D, THREE.Object3D]
  /** The glTF body's asset and person, whose clips this figure plays. */
  gltf: { asset: VillagerAsset; person: GltfPerson } | null
  /** The column driver (render/villagerSkirtDriver.ts), only for a body carrying column weight. */
  driver: ColumnDriver | null
}

function buildRig(cache: FigureCache, id: FigureIdentity, look: FigureLook, cloth: string, skin: string, office?: 'chief', dress?: readonly DressLayer[]): Rig {
  const asset = look.villager
  const person = asset ? cachedPerson(asset, id) : null
  const p = person ? person.p : bodyProportions(id.sex, id.age, id.build)
  // `dress`: the dev lineup's forced outfit (dressLineup.tsx), never set in play
  const layers = dress ? dress.map((l) => ({ ...l })) : appearanceFor({
    peopleId: look.peopleId,
    sex: id.sex,
    age: id.age,
    drivers: look.drivers,
    year: look.year,
    cloth,
    palette: look.palette,
    pick: id.pick,
    office,
  })
  const key = `${id.sex}|${id.age}|${id.build}`
  const paint = skinTone(layers, skin)
  const { skeleton, bones } =
    asset && person
      ? (createGltfSkeleton(asset, person.rest) as { skeleton: THREE.Skeleton; bones: Record<BoneName, THREE.Bone> })
      : createSkeleton(p)
  const bound = new THREE.Sphere(new THREE.Vector3(0, p.stature * 0.5, 0), p.stature * 0.85)
  const mesh = (geo: THREE.BufferGeometry, material: THREE.Material, name: string) => {
    const m = new THREE.SkinnedMesh(geo, material)
    m.name = name
    m.castShadow = true
    m.boundingSphere = bound
    return m
  }
  const geo =
    asset && person
      ? cachedGltfFigure(cache, asset, person, layers, key, skin, paint === skin ? null : paint, look.radial)
      : cachedFigure(cache, p, layers, key, skin, paint === skin ? null : paint, look.radial)
  if (!geo.boundingBox) restBounds(geo)
  const body = mesh(geo, figureMaterial(!!(asset && person)), 'figure-body')
  body.add(bones.hips)
  body.bind(skeleton, new THREE.Matrix4())
  const meshes = [body]
  // The anchors the verification and the carried props read.
  const head = new THREE.Object3D()
  head.name = 'figure-head'
  head.position.set(0, p.headHalfH, 0)
  // Scaled so `0.16 × scale` above it is the crown, as on the primitive head.
  head.scale.setScalar(p.headHalfH / 0.16)
  bones.head.add(head)
  const crown = new THREE.Object3D()
  crown.name = 'figure-crown'
  // Both skeletons rest unrotated: the bone's bind place is its world place.
  const headAt = bones.head.getWorldPosition(new THREE.Vector3())
  crown.position.set(0, figureCrownOffset(p, geo, skeleton.bones.indexOf(bones.head), headAt), 0)
  bones.head.add(crown)
  const hand = (side: 'L' | 'R', name: string) => {
    const o = new THREE.Object3D()
    o.name = name
    o.position.set(0, -p.hand * 0.9, 0)
    bones[`hand.${side}`].add(o)
    return o
  }
  return {
    p,
    meshes,
    bones,
    skeleton,
    crown,
    hands: [hand('L', 'hand-left'), hand('R', 'hand-right')],
    gltf: asset && person ? { asset, person } : null,
    // a new rig (a changed form among them) starts its driver from the gravity solution
    driver: asset && person && carriesColumnWeight(asset, geo) ? new ColumnDriver(columnRig(asset, person)) : null,
  }
}

/** Whether a load is carried on the crown: headgear is worn, not carried. */
const carriesHeadLoad = (crown: THREE.Object3D) => crown.children.some((c) => c.visible && !c.userData.headwear)

/** Hips → neck, in order: the glTF body's three-segment spine carries a
 *  `spine1` between `spine` and `chest` the code-built body does not have. */
function trunkChain(b: Record<BoneName, THREE.Bone>): THREE.Bone[] {
  const mid = (b as Partial<Record<string, THREE.Bone>>).spine1
  return mid ? [b.hips, b.spine, mid, b.chest, b.neck] : [b.hips, b.spine, b.chest, b.neck]
}

const _placeTurn = new THREE.Quaternion()
/** Where `o` stands in the body mesh's own space, read off the locals above it:
 *  the bones under the mesh, or the virtual pivots beside it. */
function placeIn(body: THREE.Object3D, o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  out.copy(o.position)
  let n = o.parent
  for (; n && n !== body && n !== body.parent; n = n.parent) out.multiply(n.scale).applyQuaternion(n.quaternion).add(n.position)
  if (n !== body) out.sub(body.position).applyQuaternion(_placeTurn.copy(body.quaternion).invert()).divide(body.scale)
  return out
}

const _s = new THREE.Vector3()
const _t = new THREE.Vector3()
const _e = new THREE.Vector3()
const _w = new THREE.Vector3()
const _pivot = new THREE.Vector3()
const _fwd = new THREE.Vector3()
const _q = new THREE.Quaternion()
/** `from` turned `t` of the way to `to`, along whichever way round lands
 *  nearer `last` (the turn drawn last frame; none: the shorter way) — the
 *  shorter way alone flips sides where the two are half a turn apart. */
function turnWithoutFlip(from: THREE.Quaternion, to: THREE.Quaternion, t: number, last: THREE.Quaternion | null): THREE.Quaternion {
  const short = _turnA.copy(from).slerp(to, t)
  if (!last || t <= 0 || t >= 1) return from.copy(short)
  // the long way: three's slerp always takes the short one, so it is built
  // from the short way's complement
  const long = _turnB.copy(from)
  slerpLong(long, to, t)
  return from.copy(Math.abs(short.dot(last)) >= Math.abs(long.dot(last)) ? short : long)
}

/** Unclamped slerp the long way round, written into `a`. */
function slerpLong(a: THREE.Quaternion, b: THREE.Quaternion, t: number): void {
  const d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w
  // toward `b` in the hemisphere the short way does not take
  const s = d >= 0 ? -1 : 1
  const theta = Math.acos(Math.max(-1, -Math.abs(d)))
  const sin = Math.sin(theta)
  if (sin < 1e-6) return
  const wa = Math.sin((1 - t) * theta) / sin
  const wb = (s * Math.sin(t * theta)) / sin
  a.set(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb, a.w * wa + b.w * wb).normalize()
}
const _turnA = new THREE.Quaternion()
const _turnB = new THREE.Quaternion()

/** The hanging hand a head load is lifted from (headLift). */
const _liftWrist = new THREE.Vector3()
const _liftSide = new THREE.Vector3()
const _liftSwing = new THREE.Quaternion()
const _armTargetTurn = new THREE.Quaternion()
const _armFromTurn = new THREE.Quaternion()
const _armForeTurn = new THREE.Quaternion()
const _armHandTurn = new THREE.Quaternion()
const _armParentTurn = new THREE.Quaternion()
const _identity = new THREE.Quaternion()
const _pole = new THREE.Vector3()
const _euler = new THREE.Euler()
const _here = new THREE.Vector3()
const _scale = new THREE.Vector3()
const _facing = new THREE.Vector3()
const _grip = new THREE.Vector3()
const _gazeAt = new THREE.Vector3()
const _toward = new THREE.Vector3()
const _palm = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)
const _rs = new THREE.Vector3()
const _rv = new THREE.Vector3()
const _rn = new THREE.Vector3()
const _rf = new THREE.Vector3()

type ArmAngles = { pitch: number; yaw: number; roll: number }

/** The villager on the skinned body (code-built or glTF): the primitive
 *  figure's props, posed through its virtual pivots (see the file header). */
export function SkinnedFigure({
  look,
  cloth,
  skin = '#5c3317',
  scale = 1,
  kneel = false,
  legs = false,
  role = 'villager',
  gesture,
  pose,
  limbs,
  squat,
  handProp,
  headProp,
  headSteady,
  headLift,
  kneeling,
  sex,
  age,
  identityKey,
  work,
  office,
  permanentLabel,
  ownedByPlayer,
  dress,
  build,
}: {
  look: FigureLook
  cloth: string
  skin?: string
  scale?: number
  kneel?: boolean
  legs?: boolean
  role?: ActorRoleKind
  gesture?: RefObject<GestureState>
  pose?: RefObject<FigurePose | null>
  limbs?: RefObject<FigureLimbs | null>
  /** The primitive's caller-driven gait; this body measures its own walk. */
  gait?: RefObject<number>
  squat?: RefObject<number>
  handProp?: ReactNode
  /** A load carried on the head, mounted on the crown (it rides the head's bob). */
  headProp?: ReactNode
  /** Set when a hand steadies that load: its radius and height for the grip. */
  headSteady?: HeadLoadShape | null
  /** How far a head load being lifted up has come (0: in the hand, 1: on the
   *  head; absent: on the head): the steadying hand rises from where its arm
   *  hangs to the rim by this share, carrying the load up rather than
   *  snapping onto it (the water carrier's jar, jarLift.ts). */
  headLift?: RefObject<number>
  /** Kneels while true: down and up again as a short transition. */
  kneeling?: RefObject<boolean>
  sex?: Sex
  age?: AgeGroup
  /** The outer Figure's id, stable across a detail-level switch. */
  identityKey?: string
  /** The hands' work: the glTF body digs and carries its shovel by its clips. */
  work?: RefObject<FigureWork>
  /** An office whose dress this body wears (`appearanceFor`). */
  office?: 'chief'
  /** Carries a standing label of its own: the Ctrl layer does not name it twice. */
  permanentLabel?: boolean
  /** The player's own figure (the bird's-eye traveller): never named by the Ctrl layer. */
  ownedByPlayer?: boolean
  /** DEV lineup only (dressLineup.tsx): a forced outfit in place of `appearanceFor`. */
  dress?: readonly DressLayer[]
  /** DEV lineup only: a forced build (−1 slight .. +1 stout). */
  build?: number
}) {
  const ownKey = useId()
  const key = identityKey ?? ownKey
  const id = useMemo(() => {
    const own = figureIdentity(key, scale, sex, age)
    return build === undefined ? own : { ...own, build }
  }, [key, scale, sex, age, build])
  const cache = useContext(FigureCacheContext)
  const rig = useMemo(() => buildRig(cache, id, look, cloth, skin, office, dress), [cache, id, look, cloth, skin, office, dress])
  const warmupEnabled = useContext(FigureWarmupEnabled)
  const warmupScene = useThree((s) => s.scene)
  // The skeleton (and its bone texture) is this figure's own; the geometry is
  // shared through the caches, its GPU side held while any figure draws it.
  // A layout effect: the hold lands in the commit that mounts the figure, so a
  // cache clear in that commit defers to it (disposeAfterCommit).
  useLayoutEffect(() => {
    const geos = rig.meshes.map((m) => m.geometry)
    geos.forEach(holdGeometry)
    const cancelWarmup = warmupEnabled ? queueFigureWarmup(warmupScene, rig.meshes) : undefined
    return () => {
      cancelWarmup?.()
      geos.forEach(releaseGeometry)
      rig.skeleton.dispose()
    }
  }, [rig, warmupEnabled, warmupScene])
  const L = FIGURE_LIMBS
  // THE VIRTUAL PRIMITIVE RIG the poses are written onto — the primitive
  // figure's pivots exactly (placeFigure.tsx), drawing nothing.
  // A kneeling one keeps the former squashed pivots: every kneeling contact
  // (the loom, the paddle, the gutting) was solved through them, and this rig
  // is never drawn — the drawn body kneels by its bones. A figure that kneels
  // down and gets up (`kneeling`) moves its pivots with its own kneel.
  const virtualAt = (k: number) => {
    const bodyH = 1 - 0.45 * k
    return { bodyH, squash: 1 - 0.25 * k, hipY: legs ? bodyH * L.hipY * (1 - k) : 0, armLen: bodyH * L.armLength }
  }
  const { bodyH, squash: virtualSquash, hipY, armLen } = virtualAt(kneel ? 1 : 0)
  const virtualRoot = useRef<THREE.Group>(null)
  const virtualK = useRef(kneel ? 1 : 0)
  const outer = useRef<THREE.Group>(null)
  const trunk = useRef<THREE.Group>(null)
  const arms = useRef<Array<THREE.Group | null>>([])
  const virtualHands = useRef<Array<THREE.Object3D | null>>([])
  // A pose reach just given up (work-order 1405): the arm stays solved at its
  // last reach while the clips take it back, so the release never snaps.
  const releasing = useRef<[number | null, number | null]>([null, null])
  const lastReach = useRef<[number | null, number | null]>([null, null])
  // the pose's arm angles on the reach's last frame: a later change is a new gesture
  const releasedAt = useRef<[ArmAngles | null, ArmAngles | null]>([null, null])
  // Keep the previous frame's drawn arm separate from the current frame's
  // passes. A retarget can change which arm owns the jar after the first pass.
  const armFrames = useMemo(() => Array.from({ length: 2 }, () => ({
    frame: -1,
    arms: [0, 1].map(() => ({
      upper: new THREE.Quaternion(),
      fore: new THREE.Quaternion(),
      hand: new THREE.Quaternion(),
      anchor: new THREE.Quaternion(),
      pointWeight: 0,
      pointProtraction: 0,
    })),
  })), [])
  const armFrame = useRef({ n: 0, seconds: 0 })
  // An arm that arrived as a tap keeps the tap's elbow pole until it is no longer a contact.
  const tapPole = useRef<[boolean, boolean]>([false, false])
  const liftingArm = useRef(-1)
  const liftFrom = useRef<{ upper: THREE.Quaternion; fore: THREE.Quaternion; hand: THREE.Quaternion } | null>(null)
  const steadyingArm = useRef(-1)
  const liftHandOver = useRef<Array<{ upper: THREE.Quaternion; fore: THREE.Quaternion; hand: THREE.Quaternion; pointWeight: number; pointProtraction: number; startedAt: number } | null>>([null, null])
  const liftAnchorFrom = useRef(new THREE.Quaternion())
  const armRef = useMemo(() => restingArmRefs(arms.current, REST_POSE_ARMS), [])
  const owned = !!(pose && limbs)
  const dims = useMemo(() => legDims(rig.p), [rig])
  const motion = useRef<WalkMotion>(restingMotion(kneel))
  // The pose this figure shows of its own gesture (no caller owns it): the hands read its shape.
  const ownShown = useRef<FigurePose | null>(null)
  // THE glTF BODY'S CLIPS (work-order "villager glTF body: animation, dress
  // and tool"): the gait, the dig and the shovel carry, layered over the
  // code-built pose by weights that blend in and out — never a cut.
  const clips = useMemo(() => (rig.gltf ? clipLayers(rig.gltf.asset) : null), [rig])
  const shovel = useRef<THREE.Group>(null)
  // The gaze (natural-villager-motion step 9): what the head looks at, damped
  // frame by frame toward what the pose wants; tighter under a head load.
  const gaze = useRef(newGaze())
  /** How far off its facing (rad) the heading it turns to lies, as far as the head leads (headingIntent.ts). */
  const leadYaw = useRef(0)
  // the column driver's frame: its dt and a count, so a second retarget in one frame re-solves it
  const columnFrame = useRef({ n: 0, dt: 0, at: null as THREE.Vector3 | null })
  const gazeTight = useRef(1)
  // THE LEGS AND HIPS from the walk, the work crouch and the kneel — one
  // function, so the frame callback and an owning caller's retarget both
  // leave the stride in place. Returns the walk for the arms and shoulders.
  const poseLegs = useMemo(() => {
    const b = rig.bones
    return (): WalkPose => {
      const m = motion.current
      const walk = walkPose(dims, m.phase, m.reach, m.weight, id.age, m.crouch, [m.plants[0].offset, m.plants[1].offset])
      let hip = walk.hipHeight
      let legsNow = walk.legs
      let yaw = walk.hipYaw
      if (m.kneel > 0) {
        const folded = walk.legs.map((l) => kneelBlend(dims, l, m.kneel))
        hip = Math.max(folded[0].hipHeight, folded[1].hipHeight)
        legsNow = [folded[0].legs, folded[1].legs]
        yaw *= 1 - m.kneel
      }
      b.hips.position.y = hip
      b.hips.rotation.set(0, yaw, 0)
      ;(['L', 'R'] as const).forEach((s, i) => {
        // The hips' turn undone first, then the leg's sideways tilt, then its
        // swing; the foot kept flat under both.
        const roll = legsNow[i].roll ?? 0
        b[`thigh.${s}`].rotation.set(legsNow[i].thigh, -yaw, roll, 'YZX')
        b[`shin.${s}`].rotation.set(legsNow[i].shin, 0, 0)
        b[`foot.${s}`].rotation.set(legsNow[i].foot, 0, -roll)
      })
      return { ...walk, hipYaw: yaw, chestYaw: walk.chestYaw * (1 - m.kneel) }
    }
  }, [rig, dims, id.age])

  // Carry the virtual pose onto the bones. Called by `applyFigurePose` in the
  // frame the pose is written, and by this figure's own frame for the rest.
  //
  // ONE POSE PIPELINE on the glTF body (natural-villager-motion step 8), in a
  // fixed order: the code's legs (stance, crouch, kneel) and the arms it
  // gestures with → the clips as the base (idle, gait, carry, dig: trunk, neck,
  // head, clavicles and the arms they own) and the posed clavicles → the
  // contact's crouch target, tried on that body → the additive deltas (the
  // pose's lean and turn, the elder's stoop) → the hand contacts and the steadying
  // hand, solved on that final body → the shovel, the hand shapes, the head's
  // squat correction last. The gait's leg solve and pelvis drop run inside the
  // gait layer; nothing after it moves the pelvis or a leg (the trunk deltas
  // hang above the hips), so it is the last pass that moves the pelvis.
  const retarget = useMemo(() => {
    const b = rig.bones
    const p = rig.p
    const gb = b as unknown as Record<string, THREE.Bone>
    const trunkBase = newTrunkBase()
    const armBase = [0, 1].map(() => [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()])
    return () => {
      const vTrunk = trunk.current
      const root = b.hips.parent?.parent
      if (!vTrunk || !root) return
      const m = motion.current
      const kneelNow = kneel || !!kneeling?.current
      const gltf = rig.gltf && clips ? rig.gltf : null
      // the pose's optional parts, the glTF body's own where it has one
      const shownNow = pose?.current ?? ownShown.current
      const extras = shownNow?.body ?? shownNow
      const point = extras?.point
      const pointSide = point ? (point.side === 'left' ? 0 : 1) : -1
      const loadShown = rig.crown.children.some((c) => c.visible)
      const liftNow = Math.min(1, Math.max(0, headLift?.current ?? 1))
      const liftingLoad = !!headSteady && liftNow < 1 && loadShown
      const pointArm = point && point.weight > 0 && !(liftingLoad && pointSide === 0) ? pointSide : -1
      // the part of the pose's turn that is the gaze's, not the trunk's own
      const gazeTurn = extras?.gaze?.turn ?? 0
      // An arm is a CONTACT only where the pose put it somewhere: an arm the
      // pose leaves hanging at rest has nothing to reach — it swings with the
      // walk. (Every hanging arm used to count, and the primitive's hand at its
      // knee drove the body into a full crouch to reach it: the "seated"
      // walkers of the report.)
      // A pose that names a hand reach for the side takes that arm whatever its
      // angle (the tag chaser's readied arm from its first frame on, so the
      // clip lets go of it while the arm comes up).
      const reachOfPose = (i: number) => (i === 0 ? extras?.reach?.left : extras?.reach?.right)
      for (const i of [0, 1] as const) {
        const k = reachOfPose(i)
        const v = arms.current[i]
        if (k !== undefined) releasedAt.current[i] = v ? { pitch: v.rotation.x, yaw: v.rotation.y, roll: v.rotation.z } : null
        // an arriving touch takes the arm over from a reach easing back
        const arrive = !!(i === 0 ? extras?.arrive?.left : extras?.arrive?.right)
        if (i === pointSide) {
          releasing.current[i] = null
          lastReach.current[i] = null
          continue
        }
        releasing.current[i] = nextRelease({ releasing: releasing.current[i], reach: k, lastReach: lastReach.current[i], arrive, clipsOn: !!(gltf && clips) })
        lastReach.current[i] = k ?? null
      }
      const reachFor = (i: number) => reachOfPose(i) ?? releasing.current[i] ?? undefined
      const contactArm = [0, 1].map((i) => {
        const v = arms.current[i]
        // the arm a pick-up leaves free is its clip's
        if (clips?.pick && work?.current?.pickUp && reachFor(i) === undefined) return false
        // a self-driven gesture (the `gesture` prop alone) is shown as well
        if (!shownNow || !v || !virtualHands.current[i]) return false
        if (reachFor(i) !== undefined) return true
        const rest = REST_POSE_ARMS[i]
        return !armAtRest({ pitch: v.rotation.x, yaw: v.rotation.y, roll: v.rotation.z }, rest)
      })
      // A HEAD LOAD ON ITS WAY UP (headLift) is lifted by the hand it starts
      // from — the hand prop's, rig.hands[0], the left — whatever that arm's
      // pose would have it do: it is the steadying arm for the lift, never a
      // contact (else the right would steady while the load rose from the left).
      if (liftingLoad) contactArm[0] = false
      const contact = contactArm[0] || contactArm[1]
      // the contacts that stand at their pose from the first frame (a touch)
      const arrives = [0, 1].map((i) => contactArm[i] && !!(i === 0 ? extras?.arrive?.left : extras?.arrive?.right))
      const arriving = arrives[0] || arrives[1]
      for (const i of [0, 1] as const) tapPole.current[i] = contactArm[i] && (arrives[i] || tapPole.current[i])
      const standHip = (c: number) => dims.ankle + legExtent(dims, dims.flex + c)
      // THE TRUNK. On the code-built body the code writes it: the pose's lean
      // and turn at the hips, the elder's stoop at the chest. On the glTF body
      // the clips are its base and the same deltas are added on top of them
      // (`trunkBase`, taken once the clips are on; at rest until then).
      for (const n of LEAN_BONES) trunkBase[n].identity()
      let digShare = 0
      // the trunk against a carried load (step 18), once the layers are on
      const load = { lean: 0, roll: 0 }
      // the share of the gaze's reach and a curve's roll kept under a head load
      const headLoadKeep = () => 1 + (VILLAGER_POSE.gaze.headLoad - 1) * (clips ? loadShare(clips, 'headLoad') : 0)
      // the pick-up clips fold the trunk themselves: the pose's own lean goes
      // with their share, what a contact still lacks is leaned on top
      const pickShare = gltf && clips ? clips.pick : 0
      const writeTrunk = (extra: number, hipYaw: number, chestYaw: number) => {
        if (gltf) {
          // every lean distributed over the three spine segments on top of the
          // clips (step 9): the pose's, the elder's stoop, the contact's, and
          // the chest's share of a gaze turned off the trunk's own; they give
          // way to the dig, which leans by its own clip
          const k = 1 - digShare
          const own = vTrunk.rotation.y - gazeTurn
          const turn = own + VILLAGER_POSE.gaze.chestYaw * (gaze.current.yaw - own)
          // (a curve's roll by half under a head load, by its eased weight)
          leanTrunk(gb, trunkBase, (vTrunk.rotation.x * (1 - pickShare) + p.stoop + extra) * k + load.lean, turn * k, (clips?.curve ?? 0) * k * headLoadKeep() + load.roll)
        } else {
          b.spine.rotation.set(vTrunk.rotation.x + extra, vTrunk.rotation.y - hipYaw, 0)
          b.chest.rotation.set(p.stoop, chestYaw, 0)
          b.neck.rotation.set(-p.stoop * 0.45, 0, 0)
        }
      }
      writeTrunk(0, 0, 0)
      b.head.quaternion.identity()
      root.updateWorldMatrix(true, true)
      // THE SOLVE RUNS IN THE BODY MESH'S OWN SPACE, not in world space: a
      // caller may squash the figure non-uniformly (the pounding squat), and a
      // bone quaternion cannot undo a world-space shear. Inside the body every
      // transform is rigid, so lengths and directions there are the bones' own;
      // the virtual hand, brought into the same space, is the primitive's
      // contact with the squash taken out, and rendering puts it back.
      const body = rig.meshes[0]
      // (off the locals, up to the body and no further: a pose reads places
      // hundreds of times while it searches, and the bones' world matrices are
      // only brought up once it stands)
      const loc = (o: THREE.Object3D, out: THREE.Vector3) => placeIn(body, o, out)
      const qIn = (o: THREE.Object3D, out: THREE.Quaternion) => {
        const chain: THREE.Object3D[] = []
        for (let n: THREE.Object3D | null = o; n && n !== body; n = n.parent) chain.push(n)
        out.identity()
        for (let k = chain.length - 1; k >= 0; k--) out.multiply(chain[k].quaternion)
        return out
      }
      // A contact the hands cannot quite reach is reached by leaning in.
      const reachOf = (s: 'L' | 'R') =>
        loc(b[`forearm.${s}`], _e).distanceTo(loc(b[`upperArm.${s}`], _s)) +
        loc(b[`hand.${s}`], _w).distanceTo(_e) +
        loc(rig.hands[s === 'L' ? 0 : 1], _t).distanceTo(_w)
      // Where a contact hand is solved to (natural-villager-motion step 15).
      // Without a pose reach for the side: the virtual hand. With one, `k`
      // (1 included — the curve is continuous through it): up to 1 the hand
      // stands k of the DRAWN arm out from the drawn shoulder along the pose's
      // arm direction (a bent, readied arm — the virtual rig's proportions are
      // not the drawn child's); past 1 it is the world point the pose names,
      // k of the primitive arm out from its shoulder (the quarry's surface),
      // blended over k 1 … 1.15 so the reach never jumps.
      const handTarget = (s: 'L' | 'R', i: number, vh: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 => {
        const k = reachFor(i)
        const pivot = arms.current[i]
        if (k === undefined || !pivot) return loc(vh, out)
        aimedTarget(s, pivot, vh, k, out)
        // a pose that puts the hand on a point in the world (a jar's rim)
        const at = i === 0 ? extras?.reach?.at?.left : extras?.reach?.at?.right
        return at ? out.lerp(body.worldToLocal(new THREE.Vector3().fromArray(at.point)), at.weight) : out
      }
      const aimedTarget = (s: 'L' | 'R', pivot: THREE.Object3D, vh: THREE.Object3D, k: number, out: THREE.Vector3) => {
        loc(pivot, _rv)
        loc(vh, _rf)
        const far = _rf.clone().sub(_rv).multiplyScalar(k).add(_rv)
        _rf.sub(_rv).normalize()
        // the drawn arm's reach, measured with this function's own scratch
        // vectors (the callers hold theirs across this call)
        const sh = loc(b[`upperArm.${s}`], new THREE.Vector3())
        const el = loc(b[`forearm.${s}`], new THREE.Vector3())
        const wr = loc(b[`hand.${s}`], new THREE.Vector3())
        const len = sh.distanceTo(el) + el.distanceTo(wr) + wr.distanceTo(loc(rig.hands[s === 'L' ? 0 : 1], new THREE.Vector3()))
        _rs.copy(sh)
        _rn.copy(_rs).addScaledVector(_rf, len * Math.min(1, k))
        const t = Math.max(0, Math.min(1, (k - 1) / VILLAGER_POSE.overReachEase))
        return out.copy(_rn).lerp(far, t * t * (3 - 2 * t))
      }
      let hipYaw = 0
      let chestYaw = 0
      const leanIn = () => {
        writeTrunk(0, hipYaw, chestYaw)
        loc(b.spine, _pivot)
        _fwd.set(0, 0, 1).applyQuaternion(qIn(b.spine, _q)).setY(0).normalize()
        let lean = 0
        // a contact short of reach that the one-pivot lean cannot make up
        // (a full squat's dip to the water at the feet) is still searched
        // through the glTF trunk's distributed bend below, which goes further;
        // not under a steadied head load, which a deep bend would tip off
        let wants = false
        ;(['L', 'R'] as const).forEach((s, i) => {
          const vh = virtualHands.current[i]
          if (!vh || !contactArm[i]) return
          const reach = reachOf(s)
          loc(b[`upperArm.${s}`], _s)
          handTarget(s, i, vh, _t)
          lean = Math.max(lean, contactLean(_s, _t, reach * 0.995, _pivot, _fwd))
          wants ||= contactWantsLean(_s, _t, reach * 0.995, _pivot, _fwd)
        })
        // a pose's reach that may lunge (the tag catch's last stride) leans in
        // as far as it takes when a lean reaches its target; any other pose
        // with its own reach leans by its own lean alone (the run's, step 15)
        // (a share of it while a blend eases the lunge in or out)
        const lunge = Math.min(1, Math.max(0, Number(extras?.reach?.lunge ?? 0)))
        const grab = lunge > 0
        // a hand put on a point in the world: the lean that brings the point
        // itself within reach, by the hold's own weight and without steps (the
        // way there runs along the arm's full length, never a lean's reach)
        const points = extras?.reach?.at
        const atPoint = !!points
        const atWeight = Math.max(points?.left?.weight ?? 0, points?.right?.weight ?? 0)
        if (extras?.reach && !grab) lean = 0
        // a reach being given back takes its lean with it as the clips take the arm
        const given = extras?.reach ? 1 : Math.min(1, ...[0, 1].map((i) => (contactArm[i] && releasing.current[i] !== null ? 1 - (clips?.arms[i] ?? 0) : 1)))
        const steadying = !!headSteady && rig.crown.children.some((c) => c.visible)
        // a released reach easing back into the clips is still the pose's
        // reach: a bend that only comes nearer would swing what the hand carries
        const posedReach = holdsPosedReach(!!extras?.reach, releasing.current)
        // (a dig holding the trunk whole takes no lean: nothing to search)
        if (digShare < 1 && searchDeepBend({ lean, wants, posedReach, grab, steadying }) && gltf) {
          // the glTF trunk bends over three segments, not about one pivot:
          // the lean is searched again through the distributed chain, the
          // least (in the same steps) that brings every contact within reach,
          // else (without a pose's reach) the one that brings them nearest
          const leans: number[] = []
          for (let l = 0.05; l <= VILLAGER_POSE.contactLeanMax + 1e-9; l += 0.05) leans.push(l)
          const shortfall = (l: number) => {
            writeTrunk(l, hipYaw, chestYaw)
            let short = -Infinity
            ;(['L', 'R'] as const).forEach((s, i) => {
              const vh = virtualHands.current[i]
              if (!vh || !contactArm[i]) return
              const at = i === 0 ? points?.left : points?.right
              if (atPoint && !at) return
              const reach = reachOf(s) * 0.995
              const to = at ? body.worldToLocal(_t.fromArray(at.point)) : handTarget(s, i, vh, _t)
              short = Math.max(short, loc(b[`upperArm.${s}`], _s).distanceTo(to) - reach)
            })
            return short
          }
          lean = leastLean(leans, shortfall, !posedReach || atPoint)
          if (atPoint && lean > 0) lean = refineLean(lean - 0.05, lean, shortfall) * atWeight
          if (extras?.reach && !atPoint) lean *= lunge
          lean *= given
          writeTrunk(lean, hipYaw, chestYaw)
        } else if (lean > 0) {
          if (extras?.reach && !atPoint) lean *= lunge
          lean *= given
          writeTrunk(lean, hipYaw, chestYaw)
        }
      }
      const walk = poseLegs()
      let reshift: (() => void) | null = null
      // the code walk's counter-turn of the trunk is the code-built body's:
      // the glTF body's gait clip carries its own (and its stray −hipYaw goes)
      hipYaw = gltf ? 0 : walk.hipYaw
      chestYaw = gltf ? 0 : walk.chestYaw
      writeTrunk(0, hipYaw, chestYaw)
      // THE STEADYING HAND on a head load: the first free arm, left before right.
      const steadyArm = headSteady && loadShown && m.kneel < 0.5 ? ([0, 1].find((i) => !contactArm[i] && i !== pointArm) ?? -1) : -1
      // Take the previous frame before writing the new pose. The clavicle and
      // finger shape follow the same hand-over as the arm bones.
      const lifting = headSteady && steadyArm >= 0 && liftNow < 1 ? steadyArm : -1
      const frame = armFrame.current.n
      const drawn = armFrames[frame % 2]
      const previous = armFrames[(frame + 1) % 2]
      const lastArm = frame > 0 && previous.frame === frame - 1 ? previous.arms : null
      drawn.frame = frame
      const handOver = (k: number) => {
        if (k < 0 || !lastArm) return
        const { upper, fore, hand, pointWeight, pointProtraction } = lastArm[k]
        const from = { upper: upper.clone(), fore: fore.clone(), hand: hand.clone(), pointWeight, pointProtraction, startedAt: armFrame.current.seconds }
        liftHandOver.current[k] = from
        return from
      }
      if (lifting !== liftingArm.current) {
        handOver(liftingArm.current)
        liftFrom.current = handOver(lifting) ?? null
        const from = lifting >= 0 ? lastArm?.[lifting] : undefined
        if (lifting >= 0) {
          const anchor = lifting === 0 ? rig.hands[0] : rig.hands[1]
          liftAnchorFrom.current.copy(from?.anchor ?? anchor.quaternion)
        }
        liftingArm.current = lifting
      }
      if (steadyArm !== steadyingArm.current) {
        if (steadyArm >= 0 && steadyingArm.current >= 0) {
          handOver(steadyingArm.current)
          handOver(steadyArm)
        } else if (steadyArm >= 0) {
          // taken up again while the hand still comes down: from where it is
          if (liftHandOver.current[steadyArm]) handOver(steadyArm)
        } else if (!contactArm[steadyingArm.current] && steadyingArm.current !== pointArm) {
          // the load put down or dropped: the hand comes down from it (a
          // contact or a point takes the arm its own way)
          handOver(steadyingArm.current)
        }
        steadyingArm.current = steadyArm
      }
      const handOverShare = (startedAt: number) => Math.min(1, (armFrame.current.seconds - startedAt) / Math.max(1e-6, VILLAGER_POSE.headLiftHandOver))
      const shoulders = extras?.shoulders
      for (const i of [0, 1] as const) {
        const active = point && i === pointSide
        const liftOwnsPoint = liftingLoad && i === 0
        const protraction = (i === 0 ? shoulders?.left : shoulders?.right)?.protraction ?? 0
        const toWeight = active && !liftOwnsPoint ? point.weight : 0
        const toProtraction = active && !liftOwnsPoint ? protraction : 0
        const from = liftHandOver.current[i]
        const share = from ? easeLiftMotion(handOverShare(from.startedAt)) : 1
        drawn.arms[i].pointWeight = from ? THREE.MathUtils.lerp(from.pointWeight, toWeight, share) : toWeight
        drawn.arms[i].pointProtraction = from ? THREE.MathUtils.lerp(from.pointProtraction, toProtraction, share) : toProtraction
      }
      // THE ARMS THE CODE GESTURES WITH (and every arm's fallback): the pose's
      // direction carried onto the bones.
      ;(['L', 'R'] as const).forEach((s, i) => {
        const vPivot = arms.current[i]
        if (vPivot) {
          // A hanging arm hangs by gravity, not with the stooped chest (whose
          // forward bend swings an arm fixed to it BACK by the same angle); a
          // free one swings against its leg.
          const hang = Math.abs(vPivot.rotation.x) < 0.3 ? -p.stoop : 0
          const swing = contactArm[i] ? 0 : walk.arms[i]
          b[`upperArm.${s}`].quaternion.setFromEuler(gestureArmEuler({ pitch: vPivot.rotation.x + hang + swing, yaw: vPivot.rotation.y, roll: vPivot.rotation.z }, _euler))
          b[`forearm.${s}`].rotation.set(-0.2 - Math.max(0, -swing) * 0.6, 0, 0)
        }
        b[`hand.${s}`].quaternion.identity()
      })
      // THE CLIPS AS THE BASE, then the additive deltas on top of them.
      if (gltf && clips) {
        const free = ([0, 1] as const).map((i) => {
          const v = arms.current[i]
          // a releasing arm is the clips' again while its solve fades out
          if (releasing.current[i] !== null && reachOfPose(i) === undefined) return i !== steadyArm
          // the arm a pick-up leaves free is its clip's, whatever the pose hangs it at
          if (clips.pick && work?.current?.pickUp && reachFor(i) === undefined) return i !== steadyArm
          return !contactArm[i] && i !== steadyArm && (!v || armAtRest({ pitch: v.rotation.x, yaw: v.rotation.y, roll: v.rotation.z }, REST_POSE_ARMS[i]))
        }) as [boolean, boolean]
        // The release ends at the steadying hand, or once the clips hold the
        // arm whole and the pose has moved it since (a new gesture) or hangs it.
        for (const i of [0, 1] as const) {
          const v = arms.current[i]
          const at = releasedAt.current[i]
          const moved = !v || !at || Math.max(Math.abs(v.rotation.x - at.pitch), Math.abs(v.rotation.y - at.yaw), Math.abs(v.rotation.z - at.roll)) > 1e-3
          const hangs = !!v && armAtRest({ pitch: v.rotation.x, yaw: v.rotation.y, roll: v.rotation.z }, REST_POSE_ARMS[i])
          if (i === steadyArm || (clips.arms[i] >= 1 && (moved || hangs))) {
            // given back whole: a hanging arm is no contact from this frame on
            if (hangs && releasing.current[i] !== null && reachOfPose(i) === undefined) contactArm[i] = false
            releasing.current[i] = null
          }
        }
        // An arm the pose stands at its contact from the first frame (a touch,
        // FigurePose.arrive) is the code's at once: eased over the transition
        // its hand swung in from the clips' arm while the word was falling.
        for (const i of [0, 1] as const) if (arrives[i]) clips.arms[i] = 0
        applyClipLayers(gltf.asset, gltf.person, gb, clips, m, free)
        const unshiftedSpine = gb.spine.quaternion.clone()
        shiftWeight(gb, extras?.stance, dims.thigh + dims.shin)
        // the legs posed anew lose the weight shift: taken off whole, then put on again
        reshift = () => {
          gb.spine.quaternion.copy(unshiftedSpine)
          // the clip layers solve the feet onto their plants again; what
          // else they write stays as it was posed
          const kept = Object.entries(gb).filter(([n]) => !/^(hips|thigh|shin|foot|toe)/.test(n)).map(([, bone]) => [bone, bone.quaternion.clone()] as const)
          poseLegs()
          applyClipLayers(gltf.asset, gltf.person, gb, clips, m, free)
          for (const [bone, q] of kept) bone.quaternion.copy(q)
          shiftWeight(gb, extras?.stance, dims.thigh + dims.shin)
          trunkBase.spine.copy(gb.spine.quaternion)
        }
        takeTrunkBase(gb, trunkBase)
        digShare = clips.dig
        load.lean = loadAngle(clips, 'lean')
        load.roll = loadAngle(clips, 'roll')
        const bearing = [loadAngle(clips, 'shoulderLeft'), loadAngle(clips, 'shoulderRight')]
        if (point || bearing[0] || bearing[1] || drawn.arms[0].pointProtraction || drawn.arms[1].pointProtraction) {
          const shoulder = (i: 0 | 1) => {
            const posed = i === 0 ? shoulders?.left : shoulders?.right
            const protraction = i === pointSide ? 0 : posed?.protraction ?? 0
            return { protraction: protraction + drawn.arms[i].pointProtraction, elevation: (posed?.elevation ?? 0) + bearing[i] }
          }
          poseShoulders(gb, { left: shoulder(0), right: shoulder(1) })
        } else poseShoulders(gb, shoulders)
        writeTrunk(0, 0, 0)
        hangLoadedArm(gb, clips)
      }
      ;(['L', 'R'] as const).forEach((s, i) => {
        armBase[i][0].copy(b[`upperArm.${s}`].quaternion)
        armBase[i][1].copy(b[`forearm.${s}`].quaternion)
        armBase[i][2].copy(b[`hand.${s}`].quaternion)
      })
      // THE CONTACT'S CROUCH, chosen on the established body (the clips, the
      // dig's share and the posed clavicles already on).
      if (contact && !kneelNow && pickShare <= 0 && Math.abs(m.speed) <= VILLAGER_MOTION.moveSpeed) {
        // Every pose is solved from STANDING height: a contact's crouch is
        // found afresh each time, never inherited, so a held contact cannot
        // alternate between crouched and standing. Each crouch is tried WITH
        // its own lean (a low contact takes both: bent knees and a bent back).
        const shortOf = () =>
          Math.max(
            ...(['L', 'R'] as const).map((s, i) => {
              const vh = virtualHands.current[i]
              return vh && contactArm[i] ? loc(b[`upperArm.${s}`], _s).distanceTo(handTarget(s, i, vh, _t)) - reachOf(s) * 0.995 : -1
            }),
          )
        const hipY = b.hips.position.y
        const tryAt = (cc: number) => {
          b.hips.position.y = standHip(cc)
          leanIn()
          return shortOf()
        }
        m.crouchTarget = crouchTarget(m.speed, contactCrouch(tryAt))
        // the tries leave the body as it was
        b.hips.position.y = hipY
        // a contact that stands from its first frame (FigurePose.arrive) is
        // crouched for at once too, not over the crouch rate
        if (arriving && m.crouch !== m.crouchTarget) {
          m.crouch = m.crouchTarget
          if (reshift) reshift()
          else poseLegs()
        }
        writeTrunk(0, hipYaw, chestYaw)
      } else {
        // Never a crouch on the move: released before the walk, resumed after.
        m.crouchTarget = 0
      }
      if (contact) leanIn()
      // THE GAZE on the final trunk (step 9): the head held on what the figure
      // looks at — a hand in a contact, else the horizon along the heading
      // (turned with the pose's own turn) — damped in the frame callback, and
      // given way to the dig, whose head follows the blade by its clip.
      if (gltf && clips) {
        const g = gaze.current
        // (a reach already given back is nothing to look at)
        const reaching = [0, 1].filter((i) => contactArm[i] && virtualHands.current[i] && !(releasing.current[i] !== null && reachOfPose(i) === undefined))
        const wanted = extras?.gaze
        if (point?.target && wanted) {
          const a = gazeAngles(body.worldToLocal(_gazeAt.fromArray(point.target)).sub(loc(b.head, _t)))
          const share = point.targetGazeShare ?? 1
          const turn = a.yaw - point.bearing
          g.wantYaw = wanted.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * share
          g.wantPitch = wanted.pitch + (a.pitch - point.elevation) * share
        } else if (wanted) {
          // the pose names what the head looks at (the quarry, the ground ahead)
          g.wantYaw = wanted.yaw
          g.wantPitch = wanted.pitch
        } else if (reaching.length) {
          _gazeAt.set(0, 0, 0)
          for (const i of reaching) _gazeAt.add(extras?.reach?.at ? handTarget(i === 0 ? 'L' : 'R', i, virtualHands.current[i]!, _t) : loc(virtualHands.current[i]!, _t))
          _gazeAt.divideScalar(reaching.length).sub(loc(b.head, _t))
          const a = gazeAngles(_gazeAt)
          g.wantYaw = a.yaw
          g.wantPitch = a.pitch
        } else {
          // nothing to look at: the way ahead, or where a turn is bound for
          g.wantYaw = vTrunk.rotation.y + leadYaw.current
          g.wantPitch = 0
        }
        // (tightened with a load's way up, never at once: a head turned to the
        // hand would snap to the narrower limits)
        gazeTight.current = headLoadKeep()
        gazeHead(gb, g.yaw, g.pitch, 1 - clips.dig, loadShare(clips, 'headLoad'))
      }
      // THE HANDS ON THE FINAL BODY: each contact and the steadying hand.
      let steadyShown = 0
      // how much of each solved hand the clips drew over (the prop anchor follows it)
      const clipShown = [0, 0]
      ;(['L', 'R'] as const).forEach((s, i) => {
        const up = b[`upperArm.${s}`]
        const fore = b[`forearm.${s}`]
        const hand = b[`hand.${s}`]
        const vh = virtualHands.current[i]
        const chestQ = () => qIn(b.chest, new THREE.Quaternion())
        const solveTo = (target: THREE.Vector3, pole: THREE.Vector3, clampToReach = false) => {
          const a = loc(fore, _e).distanceTo(loc(up, _s))
          const reach = reachOf(s)
          if (clampToReach) liftReachable(target, _s, a, reach - a, pole)
          const sol = solveTwoBone(_s, target, a, reach - a, pole)
          if (!sol.reached) return false
          // the arm's own parent (the clavicle on the glTF body, else the chest)
          const pq = qIn(up.parent ?? b.chest, new THREE.Quaternion())
          up.quaternion.copy(hangToward(sol.upper, pq))
          fore.quaternion.copy(hangToward(sol.fore, qIn(up, new THREE.Quaternion())))
          b[`hand.${s}`].quaternion.identity()
          return true
        }
        // Blend full turns in body space. The target's bone lengths and axial
        // roll survive the blend, and the previous frame picks the turn branch.
        const blendArm = (from: NonNullable<typeof liftFrom.current>, weight: number) => {
          const foreTo = qIn(fore, _armForeTurn)
          const handTo = qIn(hand, _armHandTurn)
          const last = lastArm?.[i] ?? from
          const blend = (bone: THREE.Bone, start: THREE.Quaternion, goal: THREE.Quaternion, before: THREE.Quaternion) => {
            const turn = turnWithoutFlip(_armFromTurn.copy(start), goal, weight, before)
            bone.quaternion.copy(qIn(bone.parent ?? b.chest, _armParentTurn).invert().multiply(turn))
          }
          blend(up, from.upper, qIn(up, _armTargetTurn), last.upper)
          blend(fore, from.fore, foreTo, last.fore)
          blend(hand, from.hand, handTo, last.hand)
        }
        let done = false
        // a load still on its way up (headLift): the hand carries it from where
        // the arm hangs to the rim along a path of its own, at the lift's pace
        const lift = i === steadyArm ? Math.min(1, Math.max(0, headLift?.current ?? 1)) : 1
        if (i === steadyArm && headSteady) {
          // A hand on the rim: the grip found in the crown's own frame (the
          // load tilts with the head), brought into the body's.
          rig.crown.updateWorldMatrix(true, false)
          const sh = rig.crown.worldToLocal(up.getWorldPosition(_grip))
          const g = headLoadGrip({ x: sh.x, y: sh.y, z: sh.z }, i === 0 ? 1 : -1, headSteady, reachOf(s))
          body.worldToLocal(rig.crown.localToWorld(_grip.set(g.x, g.y, g.z)))
          _pole.set(i === 0 ? 1 : -1, -0.3, 0.2).applyQuaternion(chestQ())
          // Hold the arm that starts the lift, even if it mounted partway up.
          if (lift < 1 && !liftFrom.current) {
            liftFrom.current = { upper: qIn(up, new THREE.Quaternion()), fore: qIn(fore, new THREE.Quaternion()), hand: qIn(hand, new THREE.Quaternion()) }
          }
          done = solveTo(_grip, _pole, lift < 1)
          // the palm on the load, not the back of the hand: the wrist rolled
          // toward the load's axis at the grip's height
          let roll = 0
          if (done) {
            body.worldToLocal(rig.crown.localToWorld(_toward.set(0, g.y, 0))).sub(_grip)
            const side = i === 0 ? 1 : -1
            // taken near the roll this pose needs, so the split never crosses its cut
            roll = palmRollAngle(qIn(fore, _q), palmNormal(rig.gltf ? 'gltf' : 'code', side, _palm), _toward, palmRollCenter(side))
            // the forearm rolls about its own axis (the hand stays put), the wrist the rest
            fore.quaternion.multiply(_q.setFromAxisAngle(_up, roll * FOREARM_ROLL_SHARE))
            b[`hand.${s}`].quaternion.setFromAxisAngle(_up, roll * (1 - FOREARM_ROLL_SHARE))
          }
          // Lift toward the solved rim pose. Interpolating a wrist target
          // through the elbow pole can swing the whole arm around the reach.
          if (done && lift < 1 && liftFrom.current) blendArm(liftFrom.current, lift)
        } else if (contactArm[i] && vh) {
          // (reachOf uses _t as scratch: measured before the target is)
          const r = reachOf(s) * 0.999
          handTarget(s, i, vh, _t)
          // a pose's own reach past the arm (a grab easing out before its
          // lunge) holds the arm straight toward it rather than dropping to the
          // unsolved fallback, so the hand runs on through k = 1 (the lean
          // search above still sees the full target)
          if (reachFor(i) !== undefined) {
            loc(up, _s)
            if (_t.distanceTo(_s) > r) _t.sub(_s).setLength(r).add(_s)
          }
          const elbow = i === 0 ? extras?.elbow?.left : extras?.elbow?.right
          if (elbow) _pole.set(elbow[0], elbow[1], elbow[2]).applyQuaternion(chestQ())
          else if (tapPole.current[i]) {
            // The tap keeps its elbow on the same side while the torso leans
            // into the virtual hand contact. Its pole is in the body's frame.
            _pole.set(s === 'L' ? 1 : -1, -VILLAGER_POSE.tapElbowDown, 0)
          } else _pole.set(s === 'L' ? ELBOW_DEFAULT[0] : -ELBOW_DEFAULT[0], ELBOW_DEFAULT[1], ELBOW_DEFAULT[2]).applyQuaternion(chestQ())
          done = solveTo(_t.clone(), _pole)
          const held = i === 0 ? extras?.hands?.left : extras?.hands?.right
          if (done && held) showHand(fore.quaternion, hand.quaternion, qIn(fore, _q), palmNormal(rig.gltf ? 'gltf' : 'code', i === 0 ? 1 : -1, _palm), held)
        } else if (point && i === pointArm) {
          const a = loc(fore, _e).distanceTo(loc(up, _s))
          const reach = reachOf(s)
          let { bearing, elevation } = point
          if (point.target) {
            // Take the ray from the shoulder the final torso actually drew.
            const aim = gazeAngles(body.worldToLocal(_t.fromArray(point.target)).sub(_s))
            bearing = aim.yaw
            elevation = aim.pitch
          }
          bearing *= point.sweep
          elevation *= point.sweep
          gazeDirection(bearing, elevation, _t).multiplyScalar(pointReach(a, reach - a, VILLAGER_POSE.point.elbowBend)).add(_s)
          // A lateral pole stays off the point's axis even at steep elevations.
          const side = i === 0 ? 1 : -1
          _pole.set(side * Math.cos(bearing), -1, -side * Math.sin(bearing))
          done = solveTo(_t.clone(), _pole)
        }
        // while the clips still own part of the arm (taken or given back), the
        // solve blends with what they left, never a snap
        // The lift and its hand-over already ease in the new pose. Fading
        // from the clips a second time makes the hand-over's destination swing
        // through a different pose as the clip weight falls.
        const over = liftHandOver.current[i]
        const handOverShareNow = over ? handOverShare(over.startedAt) : 1
        const armShare = i === pointArm && point ? 1 - point.weight : handOverShareNow < 1 ? 0 : clips?.arms[i] ?? 0
        const share = lift >= 1 ? Math.max(clips?.dig ?? 0, armShare) : 0
        if (done) clipShown[i] = share
        if (done && share > 0) {
          up.quaternion.slerp(armBase[i][0], share)
          fore.quaternion.slerp(armBase[i][1], share)
          hand.quaternion.slerp(armBase[i][2], share)
        }
        let handOverWeight = 1
        if (over) {
          if (handOverShareNow >= 1) liftHandOver.current[i] = null
          else {
            handOverWeight = easeLiftMotion(handOverShareNow)
            blendArm(over, handOverWeight)
          }
        }
        if (done && lift > 0 && lift < 1) {
          // Swing the chain out from the flank for clearance, keeping the
          // arm's bend and the grip's turn as the jar rises.
          const wrist = loc(hand, _liftWrist).sub(loc(up, _s))
          const side = _liftSide.copy(wrist)
          side.x += (i === 0 ? 1 : -1) * VILLAGER_POSE.headLiftOut * Math.sin(Math.PI * lift)
          const swing = _liftSwing.setFromUnitVectors(wrist.normalize(), side.normalize())
          const handTurn = qIn(hand, _armHandTurn)
          const parent = qIn(up.parent ?? b.chest, _armParentTurn)
          up.quaternion.premultiply(_armFromTurn.copy(parent).invert().multiply(swing).multiply(parent))
          hand.quaternion.copy(qIn(fore, _armParentTurn).invert().multiply(handTurn))
        }
        const d = drawn.arms[i]
        qIn(up, d.upper)
        qIn(fore, d.fore)
        qIn(hand, d.hand)
        if (i === steadyArm) steadyShown = done ? (1 - share) * lift * handOverWeight : 0
      })
      // Dev: the steadying hand as drawn (which arm, how much of its solve
      // shows past the clips), for the verification's head-load frames.
      if (import.meta.env.DEV && outer.current) {
        outer.current.userData.steady = {
          arm: steadyArm < 0 ? null : steadyArm === 0 ? 'left' : 'right',
          weight: steadyShown,
          // each arm's hand-over share (null: none runs)
          handOver: liftHandOver.current.map((o) => (o ? handOverShare(o.startedAt) : null)),
          load: !!headSteady && loadShown,
          contact: [contactArm[0], contactArm[1]],
        }
      }
      if (gltf && clips) {
        placeShovel(gltf.asset, gltf.person, clips, shovel.current)
        gripShaft(gltf.asset, gltf.person, gb, clips, shovel.current)
        const ph = extras?.pointHand
        applyHandShapes(rig.meshes[0], handShapes(clips, [
          pointSide === 0 ? drawn.arms[0].pointWeight : Math.max(drawn.arms[0].pointWeight, ph?.left ?? 0),
          pointSide === 1 ? drawn.arms[1].pointWeight : Math.max(drawn.arms[1].pointWeight, ph?.right ?? 0),
        ], [extras?.hands?.left?.weight ?? 0, extras?.hands?.right?.weight ?? 0]))
      }
      // The head's squat correction depends on the chain just posed, and
      // composes with the head's own turn: last, so an owning caller's
      // retarget never leaves a stale one.
      unsquashHead(b.head, trunkChain(b), squat?.current ?? 1)
      b.hips.updateWorldMatrix(false, true)
      // A carried prop hangs from the hand anchor and was posed for the
      // primitive's hand frame: on a contact the anchor takes the virtual
      // hand's orientation (the jar tips as designed), otherwise the bone's.
      ;([0, 1] as const).forEach((i) => {
        const anchor = rig.hands[i]
        const vh = virtualHands.current[i]
        if (contactArm[i] && vh && anchor.parent) {
          const parentQ = anchor.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
          anchor.quaternion.copy(parentQ.multiply(vh.getWorldQuaternion(new THREE.Quaternion())))
          // as much the bone's as the clips drew the hand (a reach given back or
          // taken anew), so neither end of the hand-over swings what hangs there
          if (clipShown[i] > 0) anchor.quaternion.slerp(_q.identity(), clipShown[i])
        } else if (i === steadyArm && liftNow < 1) {
          // a lift from a hand that held its prop in a contact's turn: that turn
          // given back to the bone's with the lift, so the load never swings
          // round in the frame the lift takes the arm
          // (from the turn it held when the lift began: a function of the share alone)
          anchor.quaternion.slerpQuaternions(liftAnchorFrom.current, _identity, liftNow)
        } else anchor.quaternion.identity()
        drawn.arms[i].anchor.copy(anchor.quaternion)
        anchor.updateWorldMatrix(false, true)
      })
      // THE COLUMNS last: after every writer of the hips and the legs
      if (rig.driver) rig.driver.stepFrame(rig.skeleton.bones, columnFrame.current.dt, columnFrame.current.n)
    }
  }, [rig, dims, armFrames, pose, squat, poseLegs, headSteady, headLift, kneel, kneeling, clips, work])

  // ONE EVALUATION A FRAME, whoever writes the pose and whenever: a caller that
  // asks before the figure's own frame callback leaves the bones to that
  // callback, one that asks after it poses them itself, and a frame in which
  // nobody asked is posed after every caller has had its turn. Every caller
  // writes a figure at most once a frame; a second write would pose it again,
  // because it carries a newer pose and the last one written is the one drawn.
  const ownFrame = useRef(-1)
  const askedFrame = useRef(-1)
  const posedFrame = useRef(-1)
  const retargetPosed = useMemo(() => () => {
    if (ownFrame.current !== armFrame.current.n) {
      askedFrame.current = armFrame.current.n
      return
    }
    posedFrame.current = armFrame.current.n
    retarget()
  }, [retarget])

  // Publish the virtual pivots to the caller that owns the pose.
  const selfLimbs = useRef<FigureLimbs>({ arms: arms.current, trunk: null, retarget, skinned: true })
  useEffect(() => {
    selfLimbs.current.retarget = retarget
    if (!limbs) return
    limbs.current = { arms: arms.current, trunk: trunk.current, retarget: retargetPosed, skinned: true }
    return () => {
      limbs.current = null
    }
  }, [limbs, retarget, retargetPosed])

  // PlaceLife applies the errand pose before the figure's own frame callback.
  // Both retargets need the same clock and previous drawn arm.
  usePlaceFrame('place-figures', (_, dt) => {
    armFrame.current.n++
    armFrame.current.seconds += Math.min(dt, 0.1)
  }, -1)

  usePlaceFrame('place-figures', (_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    // the unclamped step: a long gap re-enters the column solve (driver resetDt)
    columnFrame.current.n++
    columnFrame.current.dt = rawDt
    const m = motion.current
    // THE FIGURE'S OWN GROUND SPEED, measured where it is drawn: every walker
    // gets its stride from how fast it really goes, whoever moves it.
    const g = outer.current
    // The dev life freeze holds a stride where it is, for the camera.
    if (g && dt > 0 && !isLifeFrozen()) {
      g.updateWorldMatrix(true, false)
      g.getWorldPosition(_here)
      // a figure placed rather than walked re-enters the column solve from its gravity solution
      const cf = columnFrame.current
      if (rig.driver && cf.at && cf.at.distanceTo(_here) > VILLAGER_ASSET.drivenGarments.driver.teleport) rig.driver.reset()
      ;(cf.at ??= new THREE.Vector3()).copy(_here)
      const unit = g.getWorldScale(_scale).x || 1
      g.getWorldDirection(_facing)
      // The hips' place and each thigh's offset in the hips' frame:
      // `stepWalk` carries the offsets through the pelvis turn of the pose it
      // is about to draw (`hipJointAt`) — the bones still hold last frame's
      // turn, so their drawn positions would be a frame stale.
      const hips = rig.bones.hips.position
      const joints = (['L', 'R'] as const).map((side) => {
        const t = rig.bones[`thigh.${side}`].position
        return { hips: { x: hips.x, z: hips.z }, thigh: { x: t.x, z: t.z } }
      }) as [HipJoint, HipJoint]
      const body = { x: _here.x, z: _here.z, yaw: Math.atan2(_facing.x, _facing.z), unit }
      // the heading its caller turns it to; a standing glTF body steps its
      // turn itself (render/stepTurn.ts), a walking one walks it round
      const bound = takeHeading(g)
      const lead = bound ? Math.atan2(Math.sin(bound.yaw - body.yaw), Math.cos(bound.yaw - body.yaw)) : 0
      leadYaw.current = Math.max(-VILLAGER_POSE.gaze.headLead, Math.min(VILLAGER_POSE.gaze.headLead, lead))
      const stepsTurn = !!rig.gltf && (m.weight <= 0 || bound?.walking === false)
      const walked = stepWalk(m, body, dt, dims, id.age, kneel || !!kneeling?.current, joints, stepsTurn ? 0 : undefined)
      if (rig.gltf && clips) stepClipLayers(rig.gltf.asset, rig.gltf.person, clips, walked, m.speed, body, work?.current ?? null, dt, carriesHeadLoad(rig.crown) ? Math.min(1, Math.max(0, headLift?.current ?? 1)) : 0)
      // Dev: the walk the village-walk verification reads beside the bones,
      // and the glTF body's gait shares at that speed (walk/jog/sprint), so
      // it can pick a figure that really walks.
      if (import.meta.env.DEV) {
        g.userData.walk = m
        g.userData.stepTurn = rig.gltf && clips ? clips.turn : null
        const f = rig.gltf?.person.frame
        g.userData.gait = f ? gaitWeights(m.speed / f.scale, f.legScale) : null
        // the clips' clocks, for the dress lineup's frozen clip time
        const cl = rig.gltf?.asset.clips
        g.userData.clipClock =
          cl && clips
            ? { gait: clips.gait.phase, idle: cl.idle ? (clips.idleT % cl.idle.duration) / cl.idle.duration : 0, dig: clips.dig, weight: m.weight, speed: m.speed }
            : null
      }
      m.crouch = approach(m.crouch, m.crouchTarget, VILLAGER_MOTION.crouchRate, dt)
      // The kneel the bug-report dump reads, in every build (placeDumpRead.ts).
      g.userData.dumpKneel = m.kneel
      const actor = g.userData.actor as { height: number } | undefined
      if (actor) actor.height = 1.45 - 0.45 * m.kneel // the label over the drawn crown
    }
    if (m.kneel !== virtualK.current && virtualRoot.current) {
      virtualK.current = m.kneel
      const v = virtualAt(m.kneel)
      virtualRoot.current.scale.set(1, v.squash, 1)
      trunk.current?.position.setY(v.hipY)
      ;[0, 1].forEach((i) => {
        arms.current[i]?.position.set((i === 0 ? 1 : -1) * v.bodyH * L.shoulderX, v.bodyH * L.shoulderY - v.hipY, 0)
        virtualHands.current[i]?.position.setY(-v.armLen)
      })
    }
    if (!isLifeFrozen()) stepGaze(gaze.current, dt, VILLAGER_POSE.gaze, gazeTight.current)
    let shown = pose?.current ?? null
    if (!shown && gesture?.current) {
      gesture.current = advanceGesture(gesture.current, dt)
      shown = gesturePose(gesture.current)
    }
    ownShown.current = owned ? null : shown
    ownFrame.current = armFrame.current.n
    if (shown && !owned) {
      selfLimbs.current.trunk = trunk.current
      applyFigurePose(selfLimbs.current, shown) // retargets
      posedFrame.current = armFrame.current.n
    } else if (!limbs || askedFrame.current === armFrame.current.n) {
      posedFrame.current = armFrame.current.n
      retarget()
    }
  })

  usePlaceFrame('place-figures', () => {
    if (posedFrame.current === armFrame.current.n) return
    posedFrame.current = armFrame.current.n
    retarget()
  }, FIGURE_SETTLE_PRIORITY)

  return (
    <group ref={outer} name="inhabitant" scale={scale} userData={markActor({ kind: role, height: bodyH + 0.45, permanentLabel, ownedByPlayer })}>
      {rig.meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      {/* The virtual primitive rig — pivots only, nothing drawn. */}
      <group ref={virtualRoot} scale={[1, virtualSquash, 1]} visible={false}>
        <group ref={trunk} name="figure-trunk" position={[0, hipY, 0]}>
          {[0, 1].map((i) => (
            <group key={i} position={[(i === 0 ? 1 : -1) * bodyH * L.shoulderX, bodyH * L.shoulderY - hipY, 0]} ref={armRef[i]}>
              <object3D
                position={[0, -armLen, 0]}
                ref={(el) => {
                  virtualHands.current[i] = el
                }}
              />
            </group>
          ))}
        </group>
      </group>
      {/* Keyed by skeleton: a rebuilt rig remounts the props on its new bones. */}
      <Fragment key={rig.skeleton.uuid}>
        {/* ScenePortal, not R3F's createPortal: 9.6.1 never drops a portal's
            store subscription, which kept every figure ever drawn (scenePortal.tsx). */}
        {handProp && <ScenePortal container={rig.hands[0]}>{handProp}</ScenePortal>}
        {rig.gltf && (
          <ScenePortal container={rig.bones['hand.R']}>
            <group ref={shovel} visible={false} name="digging-tool">
              <Shovel />
            </group>
          </ScenePortal>
        )}
        {headProp && <ScenePortal container={rig.crown}>{headProp}</ScenePortal>}
      </Fragment>
    </group>
  )
}
