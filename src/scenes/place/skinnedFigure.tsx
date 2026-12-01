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

import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { ScenePortal } from './scenePortal'
import * as THREE from 'three/webgpu'
import { FIGURE_LIMBS } from '../../render/figures'
import { applyFigurePose, restingArmRefs, type FigureLimbs } from '../../render/figurePose'
import { advanceGesture, ELBOW_DEFAULT, gesturePose, type FigurePose, type GestureState } from '../../render/gesture'
import {
  bodyProportions,
  buildBodyGeometry,
  createSkeleton,
  type BodyProportions,
  type BoneName,
} from '../../render/figureBody'
import type { VillagerAsset } from '../../render/villagerAsset'
import { carriesColumnWeight, ColumnDriver, columnRig } from '../../render/villagerSkirtDriver'
import { restBounds } from '../../render/villagerBody'
import { createGltfSkeleton, gltfFigureGeometry, gltfLayerGeometry, gltfPerson, type GltfPerson } from '../../render/villagerFigureBody'
import { gaitWeights } from '../../render/villagerRig'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildLayerGeometry, figureMaterial } from '../../render/figureDress'
import { contactCrouch, contactLean, contactWantsLean, gazeAngles, gestureArmEuler, hangToward, holdsPosedReach, LEAN_BONES, FOREARM_ROLL_SHARE, leastLean, liftReachable, newGaze, nextRelease, palmNormal, palmRollAngle, palmRollCenter, searchDeepBend, solveTwoBone, stepGaze, unsquashHead } from '../../render/figureRig'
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
import { REST_POSE_ARMS, type FigureLook } from './placeFigureContext'
import { figureIdentity, type FigureIdentity } from './figureIdentity'
import type { FigureWork } from './placeFigureContext'
import { Shovel } from './shovel'
import { applyClipLayers, applyHandShapes, clipLayers, gazeHead, gripShaft, handShapes, leanTrunk, newTrunkBase, placeShovel, poseShoulders, stepClipLayers, takeTrunkBase } from './gltfClipLayers'

// ---- geometry caches: one build per distinct body and layer -----------------

const bodyCache = new Map<string, THREE.BufferGeometry>()
const layerCache = new Map<string, THREE.BufferGeometry | null>()
const figureCache = new Map<string, THREE.BufferGeometry>()

function cachedBody(p: BodyProportions, key: string, skin: string, paint: string | null, radial: number) {
  const k = `${key}|${skin}|${paint}|${radial}`
  let g = bodyCache.get(k)
  if (!g) {
    g = buildBodyGeometry(p, { skin, paint }, radial)
    bodyCache.set(k, g)
  }
  return g
}

const layerKey = (l: DressLayer, key: string, radial: number) =>
  `${key}|${radial}|${l.form}|${l.wear}|${l.material}|${l.colour}|${l.colour2}|${l.pattern}`

function cachedLayer(l: DressLayer, p: BodyProportions, key: string, radial: number) {
  const k = layerKey(l, key, radial)
  if (!layerCache.has(k)) layerCache.set(k, buildLayerGeometry(l, p, radial))
  return layerCache.get(k) ?? null
}

/** Body and every dress layer as ONE geometry: a villager is one draw. */
function cachedFigure(p: BodyProportions, layers: DressLayer[], key: string, skin: string, paint: string | null, radial: number) {
  const k = `${key}|${skin}|${paint}|${radial}|${layers.map((l) => layerKey(l, '', radial)).join('/')}`
  let g = figureCache.get(k)
  if (!g) {
    const parts = [cachedBody(p, key, skin, paint, radial)]
    for (const l of layers) {
      const lg = cachedLayer(l, p, key, radial)
      if (lg) parts.push(lg)
    }
    g = parts.length === 1 ? parts[0] : mergeGeometries(parts, false)
    g.computeBoundingSphere()
    figureCache.set(k, g)
  }
  return g
}

// ---- the glTF body (work-order "glTF villager body"; medium and high) --------

const personCache = new Map<string, GltfPerson>()
const gltfFigureCache = new Map<string, THREE.BufferGeometry>()

function cachedPerson(asset: VillagerAsset, id: FigureIdentity): GltfPerson {
  const k = `${id.sex}|${id.age}|${id.build}`
  let person = personCache.get(k)
  if (!person) {
    const t0 = performance.now()
    person = gltfPerson(asset, id.sex, id.age, id.build)
    personCache.set(k, person)
    // read by the verification's per-village cost record
    performance.measure?.('villager-gltf-person', { start: t0, end: performance.now() })
  }
  return person
}

const gltfLayerCache = new Map<string, THREE.BufferGeometry | null>()

/** One dress layer on a person's glTF body: the pipeline's garment
 *  (render/villagerFigureBody.ts gltfLayerGeometry), shared, never mutated. */
function cachedGltfLayer(asset: VillagerAsset, person: GltfPerson, l: DressLayer, key: string, radial: number) {
  const k = layerKey(l, `gltf|${key}`, radial)
  if (!gltfLayerCache.has(k)) gltfLayerCache.set(k, gltfLayerGeometry(asset, person, l))
  return gltfLayerCache.get(k) ?? null
}

/** The glTF body painted (skin, scalp) with every dress layer, as ONE geometry
 *  skinned to the asset's bones. The layers are the pipeline's garments,
 *  fitted to every clip and measured (scripts/villager/, penetration report),
 *  with the cover mask of the worn ones; no code-built layer. */
function cachedGltfFigure(asset: VillagerAsset, person: GltfPerson, layers: DressLayer[], key: string, skin: string, paint: string | null, radial: number) {
  const k = `gltf|${key}|${skin}|${paint}|${radial}|${layers.map((l) => layerKey(l, '', radial)).join('/')}`
  let g = gltfFigureCache.get(k)
  if (!g) {
    const t0 = performance.now()
    g = gltfFigureGeometry(asset, person, layers, skin, paint, radial, (l) => cachedGltfLayer(asset, person, l, key, radial))
    gltfFigureCache.set(k, g)
    performance.measure?.('villager-gltf-figure', { start: t0, end: performance.now() })
  }
  return g
}

// ---- GPU release of the shared geometries ------------------------------------
// The caches above keep the CPU geometry for the session; its GPU side (vertex
// buffers and, for the glTF body's live hand morphs, three's per-geometry morph
// DataArrayTexture) is freed when the last mounted figure drawing it goes, so
// leaving a settlement releases what its villagers held instead of keeping every
// distinct figure ever drawn resident. A geometry drawn again re-uploads.

const geometryUsers = new Map<THREE.BufferGeometry, number>()
/** Geometries the caches dropped while a figure still drew them: no later
 *  figure can reach them, so their last release may free the GPU side. */
const orphaned = new WeakSet<THREE.BufferGeometry>()

function holdGeometry(g: THREE.BufferGeometry): void {
  geometryUsers.set(g, (geometryUsers.get(g) ?? 0) + 1)
}

/** Free an unreachable geometry once the current commit is done: a figure of an
 *  incoming settlement rendered in the same commit took it from the caches
 *  before they were cleared and holds it in its layout effect, after this
 *  commit's unmounts — then it stays orphaned and goes on that last release. */
function disposeAfterCommit(g: THREE.BufferGeometry): void {
  queueMicrotask(() => {
    if (geometryUsers.has(g)) orphaned.add(g)
    else g.dispose()
  })
}

function releaseGeometry(g: THREE.BufferGeometry): void {
  const n = (geometryUsers.get(g) ?? 1) - 1
  if (n > 0) {
    geometryUsers.set(g, n)
    return
  }
  geometryUsers.delete(g)
  // No dispose here (point 1566): three/webgpu shares node-builder state, and
  // with it the morph DataArrayTexture, between render objects of one material
  // and geometry. A mid-visit dispose freed that texture and its dispose
  // listener; the next figure drawing the cached geometry re-uploaded a texture
  // nothing freed again (measured: +5..+13 per village). The place sweep
  // (placeRelease.ts) disposes every drawn geometry on leave instead; a
  // geometry no cache holds any more (the bird's-eye traveller, outside that
  // sweep) is unreachable for a redraw and is freed here.
  if (orphaned.has(g)) disposeAfterCommit(g)
}

/** Forget every cached figure geometry and person (point 1447). The caches are
 *  keyed per person, dress layer and village palette, so across a journey they
 *  only grew (~120 MB of heap per village). Called when a settlement scene
 *  unmounts: a dropped geometry no figure draws is disposed (a second dispose
 *  after the place sweep is a no-op); one still drawn is freed on its last
 *  release. Returns the entries dropped. */
export function releaseFigureCaches(): number {
  const maps: Map<string, unknown>[] = [bodyCache, layerCache, figureCache, personCache, gltfFigureCache, gltfLayerCache]
  let n = 0
  for (const m of maps) {
    n += m.size
    for (const v of m.values()) {
      if (!(v instanceof THREE.BufferGeometry)) continue
      // Unused now and unreachable after the clear: free it; still drawn: free
      // it on its last release.
      if (geometryUsers.has(v)) orphaned.add(v)
      else disposeAfterCommit(v)
    }
    m.clear()
  }
  return n
}

/** Entries held by the figure caches (verification and tests). */
export function figureCacheSize(): number {
  return bodyCache.size + layerCache.size + figureCache.size + personCache.size + gltfFigureCache.size + gltfLayerCache.size
}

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

function buildRig(id: FigureIdentity, look: FigureLook, cloth: string, skin: string, office?: 'chief', dress?: readonly DressLayer[]): Rig {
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
      ? cachedGltfFigure(asset, person, layers, key, skin, paint === skin ? null : paint, look.radial)
      : cachedFigure(p, layers, key, skin, paint === skin ? null : paint, look.radial)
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

/** Hips → neck, in order: the glTF body's three-segment spine carries a
 *  `spine1` between `spine` and `chest` the code-built body does not have. */
function trunkChain(b: Record<BoneName, THREE.Bone>): THREE.Bone[] {
  const mid = (b as Partial<Record<string, THREE.Bone>>).spine1
  return mid ? [b.hips, b.spine, mid, b.chest, b.neck] : [b.hips, b.spine, b.chest, b.neck]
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
  if (!last) return from.copy(short)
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
const _liftFrom = new THREE.Vector3()
const _liftHand = new THREE.Quaternion()
const _liftTo = new THREE.Vector3()
/** An arm's hand-over into or out of a lift (headLift): shoulder, elbow, wrist, hand. */
const _ovS = new THREE.Vector3()
const _ovE = new THREE.Vector3()
const _ovW = new THREE.Vector3()
const _ovQ = new THREE.Quaternion()
/** An arm bone's full turn eased through a hand-over (its axial roll too). */
const _btWant = new THREE.Quaternion()
const _btAxis = new THREE.Vector3()
const _btDir = new THREE.Vector3()
const _btQ = new THREE.Quaternion()
const _btSwing = new THREE.Quaternion()
const _boneAxis = new THREE.Vector3(0, -1, 0)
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
  const rig = useMemo(() => buildRig(id, look, cloth, skin, office, dress), [id, look, cloth, skin, office, dress])
  // The skeleton (and its bone texture) is this figure's own; the geometry is
  // shared through the caches, its GPU side held while any figure draws it.
  // A layout effect: the hold lands in the commit that mounts the figure, so a
  // cache clear in that commit defers to it (disposeAfterCommit).
  useLayoutEffect(() => {
    const geos = rig.meshes.map((m) => m.geometry)
    geos.forEach(holdGeometry)
    return () => {
      geos.forEach(releaseGeometry)
      rig.skeleton.dispose()
    }
  }, [rig])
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
  /** The lifting hand's turn last frame (headLift), so its turn from hang to
   *  grip keeps to one way round instead of flipping where the two are
   *  half a turn apart; null when no lift runs. */
  const liftTurn = useRef<THREE.Quaternion | null>(null)
  /** Each arm as drawn last frame, in the body's frame: its elbow and wrist
   *  from the shoulder and its bones' full turns; the arm that was lifting a
   *  head load then (−1: none) and the steadying arm then (−1: none); and
   *  each arm's hand-over from what it drew into a lift or out of one, or
   *  into steadying from another arm (headLift): the shape it eases from, how
   *  long it has eased and the frame (columnFrame.n) it last eased in, so a
   *  frame retargeted twice eases once. */
  const drawnArm = useRef(([0, 1] as const).map(() => ({ elbow: new THREE.Vector3(), wrist: new THREE.Vector3(), upper: new THREE.Quaternion(), fore: new THREE.Quaternion(), hand: new THREE.Quaternion(), drawn: false })))
  const liftingArm = useRef(-1)
  const steadyingArm = useRef(-1)
  const liftHandOver = useRef<Array<{ elbow: THREE.Vector3; wrist: THREE.Vector3; upper: THREE.Quaternion; fore: THREE.Quaternion; hand: THREE.Quaternion; seconds: number; frame: number } | null>>([null, null])
  /** The jar hand's prop anchor's turn when its lift began: the lift gives it
   *  back to the bone's by the lift's share alone (never from a turn already
   *  eased this frame). */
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
        releasing.current[i] = nextRelease({ releasing: releasing.current[i], reach: k, lastReach: lastReach.current[i], arrive, clipsOn: !!(gltf && clips) })
        lastReach.current[i] = k ?? null
      }
      const reachFor = (i: number) => reachOfPose(i) ?? releasing.current[i] ?? undefined
      const contactArm = [0, 1].map((i) => {
        const v = arms.current[i]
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
      if (headSteady && (headLift?.current ?? 1) < 1 && rig.crown.children.some((c) => c.visible)) contactArm[0] = false
      // A GESTURE arm (the pointing hand of a point or an indication) is aimed,
      // not placed: it never counts for the crouch, or the primitive's straight
      // arm, longer than the drawn reach, squats the body as it lowers (point 1395).
      const pointHand = extras?.pointHand ?? shownNow?.pointHand
      const crouchArm = contactArm.map((c, i) => c && ((i === 0 ? pointHand?.left : pointHand?.right) ?? 0) <= 0)
      const contact = contactArm[0] || contactArm[1]
      // the contacts that stand at their pose from the first frame (a touch)
      const arrives = [0, 1].map((i) => contactArm[i] && !!(i === 0 ? extras?.arrive?.left : extras?.arrive?.right))
      const arriving = arrives[0] || arrives[1]
      const standHip = (c: number) => dims.ankle + legExtent(dims, dims.flex + c)
      // THE TRUNK. On the code-built body the code writes it: the pose's lean
      // and turn at the hips, the elder's stoop at the chest. On the glTF body
      // the clips are its base and the same deltas are added on top of them
      // (`trunkBase`, taken once the clips are on; at rest until then).
      for (const n of LEAN_BONES) trunkBase[n].identity()
      let digShare = 0
      const writeTrunk = (extra: number, hipYaw: number, chestYaw: number) => {
        if (gltf) {
          // every lean distributed over the three spine segments on top of the
          // clips (step 9): the pose's, the elder's stoop, the contact's, and
          // the chest's share of a gaze turned off the trunk's own; they give
          // way to the dig, which leans by its own clip
          const k = 1 - digShare
          const own = vTrunk.rotation.y - gazeTurn
          const turn = own + VILLAGER_POSE.gaze.chestYaw * (gaze.current.yaw - own)
          leanTrunk(gb, trunkBase, (vTrunk.rotation.x + p.stoop + extra) * k, turn * k)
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
      const loc = (o: THREE.Object3D, out: THREE.Vector3) => body.worldToLocal(o.getWorldPosition(out))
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
      // A GESTURE arm without a pose reach (a point, an indication) is aimed:
      // the drawn arm along the pose's direction at k = 1, faded in by the
      // pointing weight — the virtual hand lies on the primitive's longer arm,
      // out of the drawn reach, and its fallback aimed 43° low (point 1579).
      const aimedWeight = (i: number) => (reachFor(i) === undefined ? ((i === 0 ? pointHand?.left : pointHand?.right) ?? 0) : 0)
      const handTarget = (s: 'L' | 'R', i: number, vh: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 => {
        const k = reachFor(i)
        const pivot = arms.current[i]
        const aimed = aimedWeight(i)
        if (aimed > 0 && pivot) return aimedTarget(s, pivot, vh, 1, out).lerp(loc(vh, _rf), 1 - Math.min(1, aimed))
        if (k === undefined || !pivot) return loc(vh, out)
        return aimedTarget(s, pivot, vh, k, out)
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
        const t = Math.max(0, Math.min(1, (k - 1) / 0.15))
        return out.copy(_rn).lerp(far, t * t * (3 - 2 * t))
      }
      let hipYaw = 0
      let chestYaw = 0
      const leanIn = () => {
        writeTrunk(0, hipYaw, chestYaw)
        b.hips.updateWorldMatrix(false, true)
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
          // an aimed gesture arm is no contact to lean toward
          if (!vh || !contactArm[i] || aimedWeight(i) > 0) return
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
        if (extras?.reach && !grab) lean = 0
        const steadying = !!headSteady && rig.crown.children.some((c) => c.visible)
        // a released reach easing back into the clips is still the pose's
        // reach: a bend that only comes nearer would swing what the hand carries
        const posedReach = holdsPosedReach(!!extras?.reach, releasing.current)
        if (searchDeepBend({ lean, wants, posedReach, grab, steadying }) && gltf) {
          // the glTF trunk bends over three segments, not about one pivot:
          // the lean is searched again through the distributed chain, the
          // least (in the same steps) that brings every contact within reach,
          // else (without a pose's reach) the one that brings them nearest
          const leans: number[] = []
          for (let l = 0.05; l <= VILLAGER_POSE.contactLeanMax + 1e-9; l += 0.05) leans.push(l)
          lean = leastLean(leans, (l) => {
            writeTrunk(l, hipYaw, chestYaw)
            b.hips.updateWorldMatrix(false, true)
            let short = -Infinity
            ;(['L', 'R'] as const).forEach((s, i) => {
              const vh = virtualHands.current[i]
              if (!vh || !contactArm[i] || aimedWeight(i) > 0) return
              short = Math.max(short, loc(b[`upperArm.${s}`], _s).distanceTo(handTarget(s, i, vh, _t)) - reachOf(s) * 0.995)
            })
            return short
          }, !posedReach)
          if (extras?.reach) lean *= lunge
          writeTrunk(lean, hipYaw, chestYaw)
          b.hips.updateWorldMatrix(false, true)
        } else if (lean > 0) {
          if (extras?.reach) lean *= lunge
          writeTrunk(lean, hipYaw, chestYaw)
          b.spine.updateWorldMatrix(false, true)
        }
      }
      const walk = poseLegs()
      // the code walk's counter-turn of the trunk is the code-built body's:
      // the glTF body's gait clip carries its own (and its stray −hipYaw goes)
      hipYaw = gltf ? 0 : walk.hipYaw
      chestYaw = gltf ? 0 : walk.chestYaw
      writeTrunk(0, hipYaw, chestYaw)
      b.hips.updateWorldMatrix(false, true)
      // THE STEADYING HAND on a head load: the first free arm, left before right.
      const loadShown = rig.crown.children.some((c) => c.visible)
      const liftNow = Math.min(1, Math.max(0, headLift?.current ?? 1))
      const steadyArm = headSteady && loadShown && m.kneel < 0.5 ? (!contactArm[0] ? 0 : !contactArm[1] ? 1 : -1) : -1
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
          return !contactArm[i] && i !== steadyArm && (!v || armAtRest({ pitch: v.rotation.x, yaw: v.rotation.y, roll: v.rotation.z }, REST_POSE_ARMS[i]))
        }) as [boolean, boolean]
        // The release ends at the steadying hand, or once the clips hold the
        // arm whole and the pose has moved it since (a new gesture, or rest).
        for (const i of [0, 1] as const) {
          const v = arms.current[i]
          const at = releasedAt.current[i]
          const moved = !v || !at || Math.max(Math.abs(v.rotation.x - at.pitch), Math.abs(v.rotation.y - at.yaw), Math.abs(v.rotation.z - at.roll)) > 1e-3
          if (i === steadyArm || (clips.arms[i] >= 1 && moved)) releasing.current[i] = null
        }
        // An arm the pose stands at its contact from the first frame (a touch,
        // FigurePose.arrive) is the code's at once: eased over the transition
        // its hand swung in from the clips' arm while the word was falling.
        for (const i of [0, 1] as const) if (arrives[i]) clips.arms[i] = 0
        applyClipLayers(gltf.asset, gltf.person, gb, clips, m, free)
        takeTrunkBase(gb, trunkBase)
        digShare = clips.dig
        poseShoulders(gb, extras?.shoulders)
        writeTrunk(0, 0, 0)
        ;(['L', 'R'] as const).forEach((s, i) => {
          armBase[i][0].copy(b[`upperArm.${s}`].quaternion)
          armBase[i][1].copy(b[`forearm.${s}`].quaternion)
          armBase[i][2].copy(b[`hand.${s}`].quaternion)
        })
      }
      b.hips.updateWorldMatrix(false, true)
      // THE CONTACT'S CROUCH, chosen on the established body (the clips, the
      // dig's share and the posed clavicles already on).
      if ((crouchArm[0] || crouchArm[1]) && !kneelNow && Math.abs(m.speed) <= VILLAGER_MOTION.moveSpeed) {
        // Every pose is solved from STANDING height: a contact's crouch is
        // found afresh each time, never inherited, so a held contact cannot
        // alternate between crouched and standing. Each crouch is tried WITH
        // its own lean (a low contact takes both: bent knees and a bent back).
        const shortOf = () =>
          Math.max(
            ...(['L', 'R'] as const).map((s, i) => {
              const vh = virtualHands.current[i]
              return vh && crouchArm[i] ? loc(b[`upperArm.${s}`], _s).distanceTo(handTarget(s, i, vh, _t)) - reachOf(s) * 0.995 : -1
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
          poseLegs()
        }
        writeTrunk(0, hipYaw, chestYaw)
        b.hips.updateWorldMatrix(false, true)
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
        const reaching = [0, 1].filter((i) => contactArm[i] && virtualHands.current[i])
        const wanted = extras?.gaze
        if (wanted) {
          // the pose names what the head looks at (the quarry, the ground ahead)
          g.wantYaw = wanted.yaw
          g.wantPitch = wanted.pitch
        } else if (reaching.length) {
          _gazeAt.set(0, 0, 0)
          for (const i of reaching) _gazeAt.add(loc(virtualHands.current[i]!, _t))
          _gazeAt.divideScalar(reaching.length).sub(loc(b.head, _t))
          const a = gazeAngles(_gazeAt)
          g.wantYaw = a.yaw
          g.wantPitch = a.pitch
        } else {
          g.wantYaw = vTrunk.rotation.y
          g.wantPitch = 0
        }
        gazeTight.current = loadShown ? VILLAGER_POSE.gaze.headLoad : 1
        b.hips.updateWorldMatrix(false, true)
        gazeHead(gb, g.yaw, g.pitch, 1 - clips.dig)
      }
      // THE HANDS ON THE FINAL BODY: each contact and the steadying hand.
      let steadyShown = 0
      // An arm taken into a lift or given back from one (to its gesture, its
      // contact or its clips) eases from what it drew over
      // VILLAGER_POSE.headLiftHandOver, never a snap at either end of the lift.
      // The steadying hand passed from one arm to the other (the jar arm given
      // back to its gesture once the jar is up) eases the new one in the same way.
      const lifting = headSteady && steadyArm >= 0 && liftNow < 1 ? steadyArm : -1
      const handOver = (k: number) => {
        const d = k >= 0 ? drawnArm.current[k] : null
        if (d?.drawn) liftHandOver.current[k] = { elbow: d.elbow.clone(), wrist: d.wrist.clone(), upper: d.upper.clone(), fore: d.fore.clone(), hand: d.hand.clone(), seconds: 0, frame: -1 }
      }
      if (lifting !== liftingArm.current) {
        handOver(liftingArm.current)
        handOver(lifting)
        // (the anchor still holds its last drawn turn)
        if (lifting >= 0) liftAnchorFrom.current.copy(rig.hands[lifting].quaternion)
        liftingArm.current = lifting
      }
      if (steadyArm !== steadyingArm.current) {
        if (steadyArm >= 0 && steadyingArm.current >= 0) {
          handOver(steadyingArm.current)
          handOver(steadyArm)
        }
        steadyingArm.current = steadyArm
      }
      // how much of each solved hand the clips drew over (the prop anchor follows it)
      const clipShown = [0, 0]
      ;(['L', 'R'] as const).forEach((s, i) => {
        const up = b[`upperArm.${s}`]
        const fore = b[`forearm.${s}`]
        const vh = virtualHands.current[i]
        const chestQ = () => qIn(b.chest, new THREE.Quaternion())
        // `wrist`: the target is the wrist's (the hand bone's), not the palm's
        const solveTo = (target: THREE.Vector3, pole: THREE.Vector3, wrist = false) => {
          const a = loc(fore, _e).distanceTo(loc(up, _s))
          const reach = wrist ? a + loc(b[`hand.${s}`], _w).distanceTo(_e) : reachOf(s)
          loc(up, _s)
          // a wrist target is brought within the arm's reach, both limits (one
          // on the shoulder itself set out toward the elbow's side), so it is
          // always solved
          if (wrist) liftReachable(target, _s, a, reach - a, pole)
          const sol = solveTwoBone(_s, target, a, reach - a, pole)
          if (!sol.reached) return false
          // the arm's own parent (the clavicle on the glTF body, else the chest)
          const pq = qIn(up.parent ?? b.chest, new THREE.Quaternion())
          up.quaternion.copy(hangToward(sol.upper, pq))
          up.updateWorldMatrix(false, true)
          fore.quaternion.copy(hangToward(sol.fore, qIn(up, new THREE.Quaternion())))
          b[`hand.${s}`].quaternion.identity()
          return true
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
          // a lift starts from the hand as it hangs: its wrist and its turn
          if (lift < 1) {
            loc(b[`hand.${s}`], _liftFrom)
            qIn(b[`hand.${s}`], _liftHand)
          }
          done = solveTo(_grip, _pole)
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
          if (done && lift < 1) {
            // LIFTING: the wrist on its way from where it hung to where the grip
            // has it, out from the flank mid-way so the load clears the body,
            // and the hand turning from its hang to its grip with it — so what
            // it carries rises with the lift and never swings round
            const turned = qIn(b[`hand.${s}`], new THREE.Quaternion())
            loc(b[`hand.${s}`], _liftTo)
            _liftTo.lerpVectors(_liftFrom, _liftTo, lift)
            _liftTo.x += (i === 0 ? 1 : -1) * VILLAGER_POSE.headLiftOut * Math.sin(Math.PI * lift)
            // (always solved: solveTo brings a wrist target within the arm's reach)
            done = solveTo(_liftTo, _pole, true)
            if (done) {
              fore.quaternion.multiply(_q.setFromAxisAngle(_up, lift * roll * FOREARM_ROLL_SHARE))
              const was = liftTurn.current
              turnWithoutFlip(_liftHand, turned, lift, was)
              liftTurn.current = (was ?? new THREE.Quaternion()).copy(_liftHand)
              b[`hand.${s}`].quaternion.copy(qIn(fore, _q).invert().multiply(_liftHand))
            }
          }
          if (lift >= 1) liftTurn.current = null
        } else if (contactArm[i] && vh) {
          // (reachOf uses _t as scratch: measured before the target is)
          const r = reachOf(s) * 0.999
          handTarget(s, i, vh, _t)
          // a pose's own reach past the arm (a grab easing out before its
          // lunge) holds the arm straight toward it rather than dropping to the
          // unsolved fallback, so the hand runs on through k = 1 (the lean
          // search above still sees the full target)
          if (reachFor(i) !== undefined || aimedWeight(i) > 0) {
            loc(up, _s)
            if (_t.distanceTo(_s) > r) _t.sub(_s).setLength(r).add(_s)
          }
          const elbow = i === 0 ? extras?.elbow?.left : extras?.elbow?.right
          if (elbow) _pole.set(elbow[0], elbow[1], elbow[2]).applyQuaternion(chestQ())
          else _pole.set(s === 'L' ? ELBOW_DEFAULT[0] : -ELBOW_DEFAULT[0], ELBOW_DEFAULT[1], ELBOW_DEFAULT[2]).applyQuaternion(chestQ())
          done = solveTo(_t.clone(), _pole)
        }
        // while the clips still own part of the arm (taken or given back), the
        // solve blends with what they left, never a snap
        // (a load on its way up is the lift's alone: the arm runs from where it
        // hung to the rim at the lift's own pace, not the clips' hand-over)
        const share = gltf && clips && lift >= 1 ? Math.max(clips.dig, clips.arms[i]) : 0
        if (done) clipShown[i] = share
        if (done && share > 0) {
          up.quaternion.slerp(armBase[i][0], share)
          fore.quaternion.slerp(armBase[i][1], share)
          b[`hand.${s}`].quaternion.slerp(armBase[i][2], share)
        }
        const over = liftHandOver.current[i]
        const hand = b[`hand.${s}`]
        if (over) {
          // the wrist and the elbow on straight ways from where they were drawn
          // to where this frame has them, and the hand's turn with them — the
          // shortest way, not each joint's own turn summed. Its clock runs once
          // a frame, however often the frame is retargeted.
          if (over.frame !== columnFrame.current.n) {
            over.frame = columnFrame.current.n
            over.seconds += Math.min(0.1, columnFrame.current.dt)
          }
          const t = Math.min(1, over.seconds / Math.max(1e-6, VILLAGER_POSE.headLiftHandOver))
          const w = t * t * (3 - 2 * t)
          const sh = loc(up, _ovS)
          const elbow = loc(fore, _ovE).sub(sh).lerp(over.elbow, 1 - w)
          const wrist = loc(hand, _ovW).sub(sh).lerp(over.wrist, 1 - w).add(sh)
          const turn = qIn(hand, _ovQ).slerp(over.hand, 1 - w)
          const upTo = qIn(up, new THREE.Quaternion())
          const foreTo = qIn(fore, new THREE.Quaternion())
          // (always solved: solveTo brings a wrist target within the arm's reach)
          if (solveTo(wrist, elbow, true)) {
            // each bone's own roll eased with it too: the solve points the bones
            // and drops their roll about themselves, so the full turns are eased
            // and then swung onto the solved directions — continuous into the
            // drawn arm at the start and into this frame's at the end
            const ease = (bone: THREE.Bone, from: THREE.Quaternion, to: THREE.Quaternion) => {
              _btWant.slerpQuaternions(from, to, w)
              _btAxis.copy(_boneAxis).applyQuaternion(_btWant)
              _btDir.copy(_boneAxis).applyQuaternion(qIn(bone, _btQ))
              _btWant.premultiply(_btSwing.setFromUnitVectors(_btAxis, _btDir))
              bone.quaternion.copy(qIn(bone.parent ?? b.chest, _btQ).invert().multiply(_btWant))
              bone.updateWorldMatrix(false, true)
            }
            ease(up, over.upper, upTo)
            ease(fore, over.fore, foreTo)
            hand.quaternion.copy(qIn(fore, _q).invert().multiply(turn))
          }
          if (t >= 1) liftHandOver.current[i] = null
        }
        const d = drawnArm.current[i]
        const sh = loc(up, _ovS)
        loc(fore, d.elbow).sub(sh)
        loc(hand, d.wrist).sub(sh)
        qIn(up, d.upper)
        qIn(fore, d.fore)
        qIn(hand, d.hand)
        d.drawn = true
        if (i === steadyArm) steadyShown = done ? (1 - share) * lift : 0
      })
      // Dev: the steadying hand as drawn (which arm, how much of its solve
      // shows past the clips), for the verification's head-load frames.
      if (import.meta.env.DEV && outer.current) {
        outer.current.userData.steady = {
          arm: steadyArm < 0 ? null : steadyArm === 0 ? 'left' : 'right',
          weight: steadyShown,
          // each arm's hand-over share (null: none runs)
          handOver: liftHandOver.current.map((o) => (o ? Math.min(1, o.seconds / Math.max(1e-6, VILLAGER_POSE.headLiftHandOver)) : null)),
          load: !!headSteady && loadShown,
          contact: [contactArm[0], contactArm[1]],
        }
      }
      if (gltf && clips) {
        placeShovel(gltf.asset, gltf.person, clips, shovel.current)
        gripShaft(gltf.asset, gltf.person, gb, clips, shovel.current)
        const ph = extras?.pointHand
        applyHandShapes(rig.meshes[0], handShapes(clips, ph ? [ph.left, ph.right] : [0, 0]))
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
        anchor.updateWorldMatrix(false, true)
      })
      // THE COLUMNS last: after every writer of the hips and the legs
      if (rig.driver) rig.driver.stepFrame(rig.skeleton.bones, columnFrame.current.dt, columnFrame.current.n)
    }
  }, [rig, dims, pose, squat, poseLegs, headSteady, headLift, kneel, kneeling, clips])

  // Publish the virtual pivots to the caller that owns the pose.
  const selfLimbs = useRef<FigureLimbs>({ arms: arms.current, trunk: null, retarget, skinned: true })
  useEffect(() => {
    selfLimbs.current.retarget = retarget
    if (!limbs) return
    limbs.current = { arms: arms.current, trunk: trunk.current, retarget, skinned: true }
    return () => {
      limbs.current = null
    }
  }, [limbs, retarget])

  useFrame((_, rawDt) => {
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
      const walked = stepWalk(m, body, dt, dims, id.age, kneel || !!kneeling?.current, joints)
      if (rig.gltf && clips) stepClipLayers(rig.gltf.asset, rig.gltf.person, clips, walked, m.speed, body, work?.current ?? null, dt)
      // Dev: the walk the village-walk verification reads beside the bones,
      // and the glTF body's gait shares at that speed (walk/jog/sprint), so
      // it can pick a figure that really walks.
      if (import.meta.env.DEV) {
        g.userData.walk = m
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
    if (shown && !owned) {
      selfLimbs.current.trunk = trunk.current
      applyFigurePose(selfLimbs.current, shown) // retargets
    } else {
      retarget()
    }
  })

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
