// @vitest-environment node
// THE RUNTIME-POSE EXPORTER (natural villager motion, concept step 1): the
// glTF villager posed by the game's OWN code — SkinnedFigure mounted through
// react-three-fiber's reconciler, its frame callback driven frame by frame —
// for eleven subjects (walk, turn, run, dig, pick-up, point, port-city chaser,
// river-bank caught child, and the Western suit, gown and drill walking). A stage component plays the caller's part the way
// PlaceLife.tsx does (it moves, turns and squashes the figure's group and
// writes the pose after the figure's own frame), using the same exported pose
// functions. Nothing here changes a pose: it records one.
//
// Per recorded frame: the figure group's root transform INCLUDING its scale
// (the jar fill's y-squash), the chain down to the skeleton, every bone's local
// translation, rotation and scale, the active morph weights, every bone's
// world matrix (what the Python round-trip check must reproduce,
// scripts/villager/gamepath.py) and the shovel's world matrix.
//
// With VILLAGER_RUNTIME_POSES=<path> the export is written there as JSON
// (scripts/villager/build.mjs runs this file before the sheets and the
// penetration step); without it only the checks below run.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { act, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { advance, createRoot, extend, useFrame } from '@react-three/fiber'
import { beforeAll, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { appearanceFor, type AgeGroup, type Sex } from '../systems/appearance'
import { applyFigurePose, type FigureLimbs } from './figurePose'
import { palmNormal } from './figureRig'
import { CHILD_FIGURE_SCALE } from './figures'
import {
  advanceGesture,
  digPose,
  fillPose,
  FILL_DOWN,
  FILL_UP,
  gestureEnvelope,
  gesturePose,
  REST_POSE,
  restGesture,
  startGesture,
  TOUCH_LEAN,
  type ArmSide,
  type FigurePose,
  type GestureState,
} from './gesture'
import { pickPhase } from './pickUp'
import { parseVillager, type VillagerAsset } from './villagerAsset'
import { ROUND_TRIP_SEQUENCES, runSequence } from './villagerSkirtDriverSequences'
import { garmentMeshName, gltfLayerGeometry, gltfPerson, gltfShellParts, isShellLayer } from './villagerFigureBody'
import { tidy } from './figureBody'
import { applyGarmentMask } from './villagerGarmentMask'
import type { DressLayer } from '../systems/appearance'
import { figureIdentity } from '../scenes/place/figureIdentity'
import type { FigureLook, FigureWork } from '../scenes/place/placeFigureContext'
import { easeDigWeight, mixDigPose } from '../scenes/place/shovelHold'
import { intendHeading } from '../scenes/place/headingIntent'
import { SkinnedFigure } from '../scenes/place/skinnedFigure'
import { bankFigurePose, easeWeight, grabAim, newTagBodyWeights, steerGrab, tagFigurePose, type GrabAim, type TagBodyWeights } from '../scenes/place/tagGame'
import { VILLAGER_ASSET, VILLAGER_MOTION, VILLAGER_POSE } from '../config/balance'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const DT = 1 / 60
const TAG = balance.villageLife.tag
const PALETTE = ['#3a5a8a', '#8a4a2a', '#c2b090']

/** What a stage's caller writes each frame (PlaceLife.tsx's part). */
interface Caller {
  root: THREE.Group
  pose: FigurePose
  gesture: GestureState
  work: FigureWork
  squat: { current: number }
  /** Seconds since the subject began. */
  t: number
  mem: Record<string, number | string | null>
  /** The glTF body's tag weights and level grab (natural-villager-motion steps 15/16). */
  body: { weights: TagBodyWeights; aim: GrabAim | null }
}

interface Subject {
  id: string
  title: string
  sex: Sex
  age: AgeGroup
  scale: number
  peopleId: string
  /** Seconds simulated, and the window [from, to] recorded as `frames` frames. */
  seconds: number
  from: number
  to: number
  frames: number
  /** Sheet cameras: 'side', 'front' or an azimuth in degrees. */
  views: Array<'side' | 'front' | number>
  elevation?: number
  /** Hand the caller's gesture to the figure's own `gesture` prop (no pose):
   *  the conversation pairs' path. Only for checks outside the export. */
  selfGesture?: boolean
  /** When the caller writes the pose in the frame ending at `t`: before the
   *  figure's own frame callback, after it (the default, as PlaceLife does), or
   *  not at all. Only for checks outside the export. */
  writes?: (t: number) => 'early' | 'late' | null
  /** What it carries (natural-villager-motion step 18). */
  load?: 'handJar' | 'headLoad' | 'shovel'
  drive: (c: Caller, dt: number) => void
}

const yawStep = (from: number, to: number, rate: number, dt: number) => from + Math.max(-rate * dt, Math.min(rate * dt, to - from))

/** The fourteen subjects. Paces and timings: see each `drive`. */
const SUBJECTS: Subject[] = [
  {
    // a villager walking straight ahead at 1.0 units/s (~1.3 m/s)
    id: 'walk',
    title: 'walk: adult man, 1.0 u/s',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    seconds: 2.7,
    from: 1.5,
    to: 2.6,
    frames: 12,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 1.0 * dt
      c.pose = REST_POSE
    },
  },
  {
    // standing, then a quarter turn to the left at the tag round's turn rate
    id: 'turn',
    title: 'turn: adult man, 90° standing turn',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    seconds: 1.6,
    from: 0.2,
    to: 1.5,
    frames: 12,
    views: ['front', 35],
    elevation: 25,
    drive: (c, dt) => {
      if (c.t > 0.3) {
        c.root.rotation.y = yawStep(c.root.rotation.y, Math.PI / 2, TAG.turnRate, dt)
        intendHeading(c.root, Math.PI / 2, false)
      }
      c.pose = REST_POSE
    },
  },
  {
    // a run at 3.0 units/s (the sprint clip's band)
    id: 'run',
    title: 'run: adult man, 3.0 u/s',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    seconds: 2.4,
    from: 1.5,
    to: 2.2,
    frames: 10,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 3.0 * dt
      c.pose = REST_POSE
    },
  },
  {
    // digging on the spot (PlaceLife: work.dig, the dig pose eased in by easeDigWeight)
    id: 'dig',
    title: 'dig: adult man, one 2.4 s stroke',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    seconds: 3.4,
    from: 0.9,
    to: 3.3,
    frames: 12,
    views: ['side', 35],
    drive: (c, dt) => {
      c.work.dig = true
      c.work.tool = true
      const k = easeDigWeight((c.mem.digK as number) ?? 0, true, dt)
      c.mem.digK = k
      c.mem.dug = ((c.mem.dug as number) ?? 0) + dt
      c.pose = mixDigPose(gesturePose(c.gesture), digPose(c.mem.dug as number, 0), k)
    },
  },
  {
    // the jar fill at the water (adultWork 'fill', PlaceLife: fillPose + the ground pick-up
    // clip; the hand's world point is PlaceLife's own and waterJar.test.tsx's to judge)
    id: 'pickup',
    title: 'pick-up: adult woman, jar fill',
    sex: 'female',
    age: 'adult',
    scale: 1,
    peopleId: 'baganda',
    seconds: 0.2 + balance.bankFillSeconds + 0.2,
    from: 0.1,
    to: 0.2 + balance.bankFillSeconds + 0.1,
    frames: 12,
    views: ['side', 35],
    drive: (c) => {
      const p = c.t < 0.2 ? null : Math.min(1, (c.t - 0.2) / balance.bankFillSeconds)
      c.work.tool = false
      c.pose = p === null ? REST_POSE : fillPose(p)
      c.work.pickUp = p === null ? null : { kind: 'ground', phase: pickPhase(p, FILL_DOWN, FILL_UP) }
    },
  },
  {
    // a pointing gesture to the figure's left, a little raised
    id: 'point',
    title: 'point: adult man, bearing 0.6 rad',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    seconds: 2.4,
    from: 0.2,
    to: 2.3,
    frames: 16,
    views: ['front', 35],
    drive: (c, dt) => {
      if (c.t >= 0.2 && c.mem.started === undefined) {
        c.gesture = startGesture('point', { bearing: 0.6, elevation: 0.15 })
        c.mem.started = 1
      } else c.gesture = advanceGesture(c.gesture, dt)
      c.pose = gesturePose(c.gesture)
    },
  },
  {
    // the port-city tag chaser: a child at the sprint speed closing on a quarry
    // running ahead and a little to the left; inside the prepare distance the
    // readied arm, inside the commit distance the grab (steerGrab/grabAim, and
    // the glTF body's level grab) as PlaceLife steers it, up to the catch distance
    id: 'chaser',
    title: 'chaser: port-city tag, child at 3.4 u/s',
    sex: 'male',
    age: 'child',
    scale: CHILD_FIGURE_SCALE,
    peopleId: 'swahili',
    seconds: 2.5,
    from: 0.8,
    to: 2.45,
    frames: 12,
    views: ['side', 35],
    drive: (c, dt) => {
      const speed = TAG.sprintSpeed
      c.root.position.z += speed * dt
      const q = { x: 0.35, z: 3.2 + 2.3 * c.t }
      const me = { x: c.root.position.x, z: c.root.position.z, facing: c.root.rotation.y }
      const lean = ((c.mem.lean as number) ?? 0) + (TAG.leanAtSprint - ((c.mem.lean as number) ?? 0)) * Math.min(1, dt * 4)
      c.mem.lean = lean
      c.gesture = advanceGesture(c.gesture, dt)
      const gap = Math.hypot(q.x - me.x, q.z - me.z)
      const limit = TAG.gazeTurnMax
      const gaze = Math.max(-limit, Math.min(limit, Math.atan2(q.x - me.x, q.z - me.z) - me.facing))
      const w = c.body.weights
      const CH = VILLAGER_POSE.tagChaser
      if (gap <= TAG.commitDistance && gap > TAG.catchDistance) {
        const aim = grabAim(me, q, Math.max(lean, TOUCH_LEAN), CHILD_FIGURE_SCALE, TAG.gazeTurnMax, (c.mem.side as ArmSide | null) ?? null)
        c.mem.side = aim.side
        c.mem.turn = aim.turn
        c.body.aim = grabAim(me, q, Math.min(lean, CH.leanMax), CHILD_FIGURE_SCALE, TAG.gazeTurnMax, w.side, { elevation: CH.reachElevation, reachMin: CH.reachMin, reachMax: CH.reachMax })
        w.side = c.body.aim.side
        c.gesture = steerGrab(c.gesture, aim)
      } else c.gesture = steerGrab(c.gesture, null)
      if (c.gesture.kind !== 'touch') c.body.aim = null
      w.prepare = easeWeight(w.prepare, gap <= CH.prepareDistance, CH.prepareSeconds, dt)
      w.reach = easeWeight(w.reach, !!c.body.aim, CH.prepareSeconds, dt)
      const bearing = Math.atan2(q.x - me.x, q.z - me.z) - me.facing
      if (w.prepare <= 0 && w.reach <= 0 && !c.body.aim) w.side = null
      else w.side ??= bearing >= 0 ? 'left' : 'right'
      const reach = c.gesture.kind === 'touch' ? gestureEnvelope(c.gesture) : 0
      const turn = ((c.mem.turn as number) ?? 0) * reach + gaze * (1 - reach)
      c.pose = tagFigurePose('chaser', gesturePose(c.gesture), gestureEnvelope(c.gesture), lean, turn, TAG, { weights: w, aim: c.body.aim, bearing })
    },
  },
  {
    // a river-bank round's caught child (bankFigurePose, slumped from 0.4 s on,
    // the glTF body's hold eased in), standing
    id: 'caught',
    title: 'caught child: river-bank round',
    sex: 'female',
    age: 'child',
    scale: CHILD_FIGURE_SCALE,
    peopleId: 'baganda',
    seconds: 1.6,
    from: 0.2,
    to: 1.5,
    frames: 10,
    views: ['side', 'front'],
    drive: (c, dt) => {
      const w = c.body.weights
      w.slump = easeWeight(w.slump, c.t >= 0.4, VILLAGER_POSE.caughtSlump.settleSeconds, dt)
      c.pose = bankFigurePose(c.t >= 0.4, gesturePose(c.gesture), 0, TAG, w.slump)
    },
  },  {
    // the Western suit (coat, long trousers, shoes) walking, as at Giza
    id: 'suit',
    title: 'suit: Giza tourist man, 1.0 u/s',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'european',
    seconds: 2.7,
    from: 1.5,
    to: 2.6,
    frames: 8,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 1.0 * dt
      c.pose = REST_POSE
    },
  },
  {
    // the Western gown and shoes walking, as at Giza
    id: 'gown',
    title: 'gown: Giza tourist woman, 1.0 u/s',
    sex: 'female',
    age: 'adult',
    scale: 1,
    peopleId: 'european',
    seconds: 2.7,
    from: 1.5,
    to: 2.6,
    frames: 8,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 1.0 * dt
      c.pose = REST_POSE
    },
  },
  {
    // the khaki drill and boots walking (the traveller)
    id: 'drill',
    title: 'drill: expedition leader, 1.0 u/s',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'expedition',
    seconds: 2.7,
    from: 1.5,
    to: 2.6,
    frames: 8,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 1.0 * dt
      c.pose = REST_POSE
    },
  },
  {
    // a jar hanging from the left hand (the jar itself is not drawn)
    id: 'carryjar',
    title: 'carry: adult man, jar in the left hand, 1.0 u/s',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    load: 'handJar',
    seconds: 2.7,
    from: 1.5,
    to: 2.6,
    frames: 8,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 1.0 * dt
      c.pose = REST_POSE
    },
  },
  {
    // a jar on the crown, steadied by the left hand (the jar itself is not drawn)
    id: 'carryhead',
    title: 'carry: adult woman, steadied head load, 1.0 u/s',
    sex: 'female',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    load: 'headLoad',
    seconds: 2.7,
    from: 1.5,
    to: 2.6,
    frames: 8,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 1.0 * dt
      c.pose = REST_POSE
    },
  },
  {
    // the shovel over the right shoulder
    id: 'carryshovel',
    title: 'carry: adult man, shovel on the shoulder, 1.0 u/s',
    sex: 'male',
    age: 'adult',
    scale: 1,
    peopleId: 'swahili',
    load: 'shovel',
    seconds: 2.7,
    from: 1.5,
    to: 2.6,
    frames: 8,
    views: ['side', 'front'],
    drive: (c, dt) => {
      c.root.position.z += 1.0 * dt
      c.pose = REST_POSE
    },
  },
]

/** The jar a head load is steadied by (m). */
const HEAD_JAR = { bottom: 0.16, top: 0.155, height: 0.32 }

let asset: VillagerAsset

beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

const trs = (o: THREE.Object3D) => ({ p: o.position.toArray(), q: o.quaternion.toArray(), s: o.scale.toArray() })

interface Recorded {
  t: number
  root: ReturnType<typeof trs>
  /** Local transforms from the root down to the skeleton: the figure's own group, the skinned mesh. */
  chain: Array<ReturnType<typeof trs> & { name: string }>
  bones: Array<ReturnType<typeof trs>>
  world: number[][]
  /** The person's baked morphs, and the live (hand) morphs the mesh draws, by name. */
  morph: { influences: Record<string, number>; mesh: Record<string, number> }
  tool: { visible: boolean; matrix: number[] } | null
  /** The crown a head load rides on. */
  crown: number[]
}

/** Mount one subject's figure through the game's reconciler and run it, recording its window. */
async function play(s: Subject, everyStep?: (chain: THREE.Object3D[]) => void, step = DT) {
  const id = figureIdentity(s.id, s.scale, s.sex, s.age)
  const look: FigureLook = {
    peopleId: s.peopleId,
    drivers: { coldness: 0, harmattan: 0, karif: 0 },
    year: 1890,
    palette: PALETTE,
    radial: 16,
    villager: asset,
  }
  const person = gltfPerson(asset, id.sex, id.age, id.build)
  const garments = appearanceFor({ peopleId: s.peopleId, sex: id.sex, age: id.age, drivers: look.drivers, year: look.year, cloth: PALETTE[0], palette: PALETTE, pick: id.pick })
    .filter((l) => isShellLayer(asset, l) || gltfLayerGeometry(asset, person, l))
    .map(garmentMeshName)
  const caller: Caller = {
    root: new THREE.Group(),
    pose: REST_POSE,
    gesture: restGesture(),
    work: { dig: false, tool: s.load === 'shovel', grip: s.load === 'handJar' ? 1 : 0 },
    squat: { current: 1 },
    t: 0,
    mem: {},
    body: { weights: newTagBodyWeights(), aim: null },
  }
  function Stage() {
    const pose = useRef<FigurePose | null>({ ...REST_POSE })
    const limbs = useRef<FigureLimbs | null>(null)
    const work = useRef<FigureWork>(caller.work)
    const gesture = useRef<GestureState>(restGesture())
    useFrame(() => {
      if (s.writes?.(caller.t) === 'early') applyFigurePose(limbs.current, pose.current!)
    }, -0.5)
    // the caller's frame runs after the figure's (a parent's useFrame subscribes
    // after its children's), as PlaceLife's does
    useFrame((_, dt) => {
      s.drive(caller, dt)
      if (s.selfGesture) {
        // the figure advances its own gesture: handed over once, as started
        if (caller.mem.started && !caller.mem.handed) {
          gesture.current = caller.gesture
          caller.mem.handed = 1
        }
        return
      }
      pose.current = { ...caller.pose }
      if (!s.writes || s.writes(caller.t) === 'late') applyFigurePose(limbs.current, pose.current)
    })
    return (
      <primitive object={caller.root}>
        <SkinnedFigure headSteady={s.load === 'headLoad' ? HEAD_JAR : undefined} headProp={s.load === 'headLoad' ? <mesh /> : undefined} look={look} cloth={PALETTE[0]} scale={s.scale} sex={s.sex} age={s.age} identityKey={s.id} pose={s.selfGesture ? undefined : pose} limbs={s.selfGesture ? undefined : limbs} gesture={s.selfGesture ? gesture : undefined} squat={caller.squat} work={work} />
      </primitive>
    )
  }
  const root = createRoot({} as HTMLCanvasElement)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  await act(async () => root.render(<Stage />))
  const mesh = caller.root.getObjectByName('figure-body') as THREE.SkinnedMesh
  const tool = caller.root.getObjectByName('digging-tool') ?? null
  const chainNodes: THREE.Object3D[] = []
  for (let o: THREE.Object3D | null = mesh; o && o !== caller.root; o = o.parent) chainNodes.unshift(o)
  const bones = mesh.skeleton.bones
  const want = Array.from({ length: s.frames }, (_, k) => s.from + ((s.to - s.from) * k) / (s.frames - 1))
  const frames: Recorded[] = []
  const steps = Math.round(s.seconds / step)
  for (let k = 1; k <= steps; k++) {
    caller.t = k * step
    act(() => advance(k * step))
    everyStep?.([caller.root, ...chainNodes])
    const due = want.findIndex((w) => Math.abs(w - caller.t) < step / 2 + 1e-9 && !frames.some((f) => f.t === w))
    if (due < 0 || frames.length > due) continue
    caller.root.updateMatrixWorld(true)
    frames.push({
      t: want[due],
      root: trs(caller.root),
      chain: chainNodes.map((o) => ({ name: o.name || o.type, ...trs(o) })),
      bones: bones.map(trs),
      world: bones.map((b) => b.matrixWorld.toArray()),
      morph: {
        influences: { ...person.frame.influences },
        mesh: Object.fromEntries(Object.entries(mesh.morphTargetDictionary ?? {}).map(([n, i]) => [n, mesh.morphTargetInfluences?.[i] ?? 0])),
      },
      tool: tool ? { visible: tool.visible, matrix: tool.matrixWorld.toArray() } : null,
      crown: caller.root.getObjectByName('figure-crown')!.matrixWorld.toArray(),
    })
  }
  await act(async () => root.unmount())
  return {
    id: s.id,
    title: s.title,
    views: s.views,
    elevation: s.elevation ?? 0,
    identity: { sex: id.sex, age: id.age, build: id.build, scale: s.scale },
    person: { scale: person.frame.scale, sole: person.frame.sole, rest: Array.from(person.rest) },
    garments,
    frames,
  }
}

/** A forced shell layer (the round trip reads geometry, never its colour). */
const shellLayer = (name: string): DressLayer => {
  const [, form, wear] = name.split('-')
  const slot = form.startsWith('trousers') ? 'hip' : 'ornament'
  return { slot, form, wear, material: 'cotton', colour: '#888888', colour2: null, pattern: 'plain', source: { guess: 'round trip' } } as DressLayer
}

/** The shells' round trip (scripts/villager/gamepath.py shell_round_trip): the
 *  composed rest body (morphs, hang, scale, stylisePeaks) with its normals and
 *  scale, and every worn shell as the game builds it, for the seam outfits. */
const SHELL_OUTFITS: Array<{ sex: Sex; age: AgeGroup; worn: string[] }> = [
  { sex: 'female', age: 'adult', worn: ['g-trousers-waist', 'g-neckBeads-neck', 'g-neckBeads-chest', 'g-waistBeads-waist'] },
  { sex: 'female', age: 'adult', worn: ['g-neckBeads-neck', 'g-neckBeads-chest'] },
  { sex: 'male', age: 'child', worn: ['g-waistBeads-waist', 'g-trousers-waist'] },
  // the Western suit and the expedition drill (Giza tourists, the traveller)
  { sex: 'male', age: 'adult', worn: ['g-trousersLong-waist', 'g-shoes-feet'] },
  { sex: 'male', age: 'adult', worn: ['g-trousersLong-waist', 'g-boots-feet'] },
]

/** The held pointing arm aims at the gesture's bearing 0.6 and elevation 0.15
 *  (it ran at -0.75 rad, 43 degrees low): upper arm and forearm alike, shoulder
 *  to hand, in the figure's own frame (point 1579). */
function expectHeldPointAim(rec: Awaited<ReturnType<typeof play>>) {
  const bone = (n: string) => asset.bones.indexOf(n)
  const at = (m: number[]) => new THREE.Vector3(m[12], m[13], m[14])
  const held = rec.frames.filter((f) => f.t >= 0.7 && f.t <= 1.9)
  expect(held.length).toBeGreaterThan(3)
  const elevOf = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))
  for (const f of held) {
    const sh = at(f.world[bone('upperArm.L')])
    const el = at(f.world[bone('forearm.L')])
    const wr = at(f.world[bone('hand.L')])
    const tag = `${rec.id} t=${f.t.toFixed(2)}`
    for (const [a, b] of [[sh, el], [el, wr], [sh, wr]] as const) expect(Math.abs(elevOf(a, b) - 0.15), tag).toBeLessThan((5 * Math.PI) / 180)
    expect(Math.abs(Math.atan2(wr.x - sh.x, wr.z - sh.z) - 0.6), tag).toBeLessThan((6 * Math.PI) / 180)
    // an aimed arm is no contact the trunk leans toward: the spine stays near upright
    const sp = at(f.world[bone('spine')])
    const ch = at(f.world[bone('chest')])
    expect(elevOf(sp, ch), tag).toBeGreaterThan(Math.PI / 2 - 0.2)
  }
}

function shellRoundTrip() {
  if (!asset.shells) return []
  return SHELL_OUTFITS.map((o) => {
    const person = gltfPerson(asset, o.sex, o.age, 0)
    const bodyPart = applyGarmentMask(tidy(person.geometry.clone()), person.cover, asset.garmentMask, [], 0)
    const parts = gltfShellParts(asset, person, o.worn.map(shellLayer), bodyPart, [])
    const flat = (a: THREE.BufferAttribute) => Array.from(a.array as ArrayLike<number>)
    return {
      ...o,
      scale: person.frame.scale,
      body: { pos: flat(person.geometry.getAttribute('position') as THREE.BufferAttribute), normal: flat(person.geometry.getAttribute('normal') as THREE.BufferAttribute) },
      shells: Object.fromEntries(
        parts.map((p) => [garmentMeshName(p.l), { pos: flat(p.geometry.getAttribute('position') as THREE.BufferAttribute), src: Array.from(p.built.src), index: Array.from(p.built.index), rim: Array.from(p.built.rim) }]),
      ),
    }
  })
}

/** The column driver's round trip (scripts/villager/gamepath.py column_round_trip):
 *  per fixed-dt sequence the rig and config the game solved with, and every
 *  frame's dt and bone locals (the columns as the driver wrote them). No driven
 *  garment is worn: the columns are posed, unweighted. */
function columnRoundTrip() {
  if (!asset.columns) return []
  return ROUND_TRIP_SEQUENCES.map((s) => {
    const frames: Array<{ dt: number; bones: Array<ReturnType<typeof trs>> }> = []
    const d = runSequence(asset, s, (f) => frames.push({ dt: f.dt, bones: f.bones.map(trs) }))
    return { id: s.id, rig: d.rig, config: d.cfg, counters: { ...d.counters }, frames }
  })
}

describe('the runtime-pose exporter', () => {
  it('aims a self-driven point (the gesture prop alone) as the posed one', async () => {
    const point = SUBJECTS.find((x) => x.id === 'point')!
    expectHeldPointAim(await play({ ...point, id: 'point-self', selfGesture: true }))
  }, 60_000)

  it.each([
    { age: 'adult', sex: 'male', scale: 1, side: 'L', sign: 1 },
    { age: 'child', sex: 'female', scale: 0.55, side: 'R', sign: -1 },
  ] as const)('aims the $age figure at targets across its body with the same arm', async ({ age, sex, scale, side, sign }) => {
    const point = SUBJECTS.find((x) => x.id === 'point')!
    const targetAt = (t: number): [number, number, number] => [sign * (0.8 - Math.max(0, t - 0.6) * 1.7), (0.9 + 0.6 * Math.sin(t * 11)) * scale, 1.25]
    const stage = {
      ...point, id: `crossing-point-${age}`, age, sex, scale, seconds: 1.6, from: 0.1, to: 1.55, frames: 88,
    }
    const rec = await play({
      ...stage,
      drive: (c, dt) => {
        if (c.t < 0.2) return
        const target = targetAt(c.t)
        if (c.gesture.kind === null) c.gesture = startGesture('point', { bearing: sign * 0.6, duration: 3 })
        else c.gesture = advanceGesture(c.gesture, dt)
        c.gesture = { ...c.gesture, bearing: Math.atan2(target[0], target[2]), target }
        c.pose = gesturePose(c.gesture)
      },
    })
    const idle = await play({ ...stage, drive: () => {} })
    const bone = (name: string) => asset.bones.indexOf(name)
    const at = (f: Recorded, name: string) => new THREE.Vector3().fromArray(f.world[bone(name)], 12)
    const yaw = (f: Recorded, name: string) => {
      const m = f.world[bone(name)]
      return Math.atan2(m[8], m[10])
    }
    const before = rec.frames[0]
    const looking = rec.frames.find((f) => f.t >= 0.31)!
    const hand = (f: Recorded) => at(f, `hand.${side}`)
    expect(sign * (yaw(looking, 'head') - yaw(before, 'head'))).toBeGreaterThan(0.1)
    expect(hand(looking).distanceTo(hand(before))).toBeLessThan(0.02 * scale)
    // Measure the held line from the actual shoulder across the final torso.
    const held = rec.frames.filter((f) => f.t >= 0.7)
    expect(held.length).toBeGreaterThan(10)
    for (const f of held) {
      const shoulder = at(f, `upperArm.${side}`)
      const elbow = at(f, `forearm.${side}`)
      const wrist = hand(f)
      const target = new THREE.Vector3(...targetAt(f.t))
      expect(wrist.clone().sub(shoulder).angleTo(target.sub(shoulder))).toBeLessThan(0.022)
      expect(wrist.clone().sub(elbow).angleTo(elbow.sub(shoulder))).toBeLessThan(0.1)
      expect(f.morph.mesh[`point.${side}`]).toBe(1)
      expect(f.morph.mesh[`point.${side === 'L' ? 'R' : 'L'}`]).toBe(0)
      for (const foot of ['foot.L', 'foot.R']) expect(at(f, foot).distanceTo(at(before, foot))).toBeLessThan(0.001)
    }
    const settled = rec.frames.find((f) => f.t >= 0.7)!
    const baseline = idle.frames.find((f) => f.t === settled.t)!
    const chest = yaw(settled, 'chest') - yaw(baseline, 'chest')
    const head = yaw(settled, 'head') - yaw(baseline, 'head')
    expect(chest / head).toBeCloseTo(0.25, 1)
    const localTurn = (f: Recorded, name: string) => new THREE.Quaternion(...f.bones[bone(name)].q)
    expect(localTurn(settled, `shoulder.${side}`).angleTo(localTurn(baseline, `shoulder.${side}`))).toBeCloseTo(0.1, 3)
    // The turn is a protraction: it carries the shoulder joint forward in the chest's own frame.
    const jointAhead = (f: Recorded) =>
      at(f, `upperArm.${side}`).applyMatrix4(new THREE.Matrix4().fromArray(f.world[bone('chest')]).invert()).z
    expect(jointAhead(settled) - jointAhead(baseline)).toBeGreaterThan(0.003)
    const free = side === 'L' ? 'R' : 'L'
    expect(localTurn(settled, `upperArm.${free}`).angleTo(localTurn(baseline, `upperArm.${free}`))).toBeLessThan(1e-5)
  }, 60_000)

  it('lets the caught bow take over the gaze of a named point during the blend', async () => {
    const point = SUBJECTS.find((x) => x.id === 'point')!
    // The named spot is much higher than the directional aim, so applying its
    // full correction during the caught blend would keep the head raised.
    const gesture = { ...startGesture('indicate', { bearing: 0.5, elevation: -0.65, target: [0.6, 2.5, 1.4] }), t: 1.8 }
    const { frames } = await play({
      ...point, id: 'caught-from-targeted-point', seconds: 2.1, from: 0.6, to: 2.1, frames: 16,
      drive: (c) => {
        const slump = c.t < 0.7 ? 0 : c.t < 1.4 ? 0.5 : 1
        c.pose = bankFigurePose(slump > 0, gesturePose(gesture), 0, TAG, slump)
      },
    })
    const verticalLook = (t: number) => {
      const m = frames.find((f) => Math.abs(f.t - t) < 1e-6)!.world[asset.bones.indexOf('head')]
      return m[9] / Math.hypot(m[8], m[9], m[10])
    }
    expect(verticalLook(0.6) - verticalLook(1.3)).toBeGreaterThan(0.15)
    expect(verticalLook(1.3) - verticalLook(2.1)).toBeGreaterThan(0.15)
  }, 60_000)

  /** A bone's heading and its spot in the world, off a recorded frame. */
  const drawnYaw = (f: Recorded, name: string) => {
    const m = f.world[asset.bones.indexOf(name)]
    return Math.atan2(m[8], m[10])
  }
  const drawnAt = (f: Recorded, name: string) => new THREE.Vector3().fromArray(f.world[asset.bones.indexOf(name)], 12)
  const rootYaw = (f: Recorded) => 2 * Math.atan2(f.root.q[1], f.root.q[3])
  const off = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

  it('turns on the spot with the head ahead of the body, and the drawn body round in the end', async () => {
    const turn = SUBJECTS.find((x) => x.id === 'turn')!
    for (const sign of [1, -1]) {
      const { frames } = await play({
        ...turn, id: `turn-led-${sign}`, seconds: 3.5, from: 0.2, to: 3.4, frames: 97,
        drive: (c, dt) => {
          if (c.t > 0.3) {
            c.root.rotation.y = yawStep(c.root.rotation.y, (sign * Math.PI) / 2, VILLAGER_MOTION.spotTurnRate * dt, 1)
            intendHeading(c.root, (sign * Math.PI) / 2, false)
          }
          c.pose = REST_POSE
        },
      })
      const rest = off(drawnYaw(frames[0], 'head'), rootYaw(frames[0]))
      const lead = (f: Recorded) => sign * off(drawnYaw(f, 'head') - rest, rootYaw(f))
      const during = frames.filter((f) => Math.abs(rootYaw(f)) > 0.2 && Math.abs(rootYaw(f)) < 1.2)
      expect(during.length).toBeGreaterThan(3)
      for (const f of during) expect(lead(f), `t=${f.t.toFixed(2)}`).toBeGreaterThan(0.1)
      // stepped, on the drawn feet: each foot rises while the other stays where it stands
      for (const [foot, other] of [['foot.L', 'foot.R'], ['foot.R', 'foot.L']]) {
        const ground = drawnAt(frames[0], foot).y
        const up = frames.flatMap((f, k) => (k > 0 && drawnAt(f, foot).y > ground + 0.01 && drawnAt(frames[k - 1], foot).y > ground + 0.01 ? [k] : []))
        expect(up.length, `${foot} in the air`).toBeGreaterThan(2)
        for (const k of up) expect(drawnAt(frames[k], other).distanceTo(drawnAt(frames[k - 1], other)), `${other} t=${frames[k].t.toFixed(2)}`).toBeLessThan(0.002)
      }
      const end = frames.at(-1)!
      expect(Math.abs(rootYaw(end))).toBeCloseTo(Math.PI / 2, 3)
      expect(Math.abs(lead(end))).toBeLessThan(0.05)
      expect(Math.abs(off(drawnYaw(end, 'hips') - drawnYaw(frames[0], 'hips'), rootYaw(end)))).toBeLessThan(0.05)
    }
  }, 60_000)

  it('leans the drawn chest into each bend of an S-curve, the head ahead of the turn', async () => {
    const walk = SUBJECTS.find((x) => x.id === 'walk')!
    const RATE = 0.9
    // left for two seconds, then right for two
    const bend = (t: number) => (t < 1 ? 0 : t < 3 ? RATE : -RATE)
    const run = (curved: boolean) =>
      play({
        ...walk, id: 's-curve', seconds: 5, from: 1, to: 5, frames: 121,
        drive: (c, dt) => {
          const w = curved ? bend(c.t) : 0
          c.root.rotation.y += w * dt
          c.root.position.x += Math.sin(c.root.rotation.y) * 1.2 * dt
          c.root.position.z += Math.cos(c.root.rotation.y) * 1.2 * dt
          intendHeading(c.root, c.root.rotation.y + w * 0.5, true)
          c.pose = REST_POSE
        },
      })
    const [curve, straight] = [await run(true), await run(false)]
    // the chest's up axis toward the body's left, and the head's heading off the body's
    const roll = (f: Recorded) => {
      const m = f.world[asset.bones.indexOf('chest')]
      const y = rootYaw(f)
      return Math.asin((m[4] * Math.cos(y) - m[6] * Math.sin(y)) / Math.hypot(m[4], m[5], m[6]))
    }
    const head = (f: Recorded) => off(drawnYaw(f, 'head'), rootYaw(f))
    // over whole strides, against the same walk straight on: the gait's own sway drops out
    const mean = (of: (f: Recorded) => number, from: number, to: number) => {
      const in_ = curve.frames.map((f, k) => [f, straight.frames[k]] as const).filter(([f]) => f.t >= from && f.t <= to)
      return in_.reduce((a, [f, s]) => a + of(f) - of(s), 0) / in_.length
    }
    for (const [from, to, sign] of [[1.6, 3, 1], [3.6, 5, -1]] as const) {
      expect(sign * mean(roll, from, to), `roll from ${from} s`).toBeGreaterThan(0.02)
      expect(sign * mean(head, from, to), `head from ${from} s`).toBeGreaterThan(0.15)
    }
  }, 60_000)

  it('keeps the weight on one leg as a low contact arrives and crouches it at once', async () => {
    const caught = SUBJECTS.find((x) => x.id === 'caught')!
    const { weightShift, pelvisTilt } = VILLAGER_POSE.caughtSlump
    const run = (stance: FigurePose['stance']) =>
      play({
        ...caught, id: 'arriving', seconds: 1.2, from: 0.4, to: 1.2, frames: 49,
        drive: (c) => {
          c.pose = c.t < 0.5 ? { ...REST_POSE, stance } : { ...REST_POSE, stance, left: { pitch: -0.5, yaw: 0, roll: 0 }, lean: TOUCH_LEAN, arrive: { left: true } }
        },
      })
    const [shifted, even] = [await run({ shift: weightShift, tilt: pelvisTilt }), await run(undefined)]
    const hipsY = (f: Recorded) => drawnAt(f, 'hips').y
    // the contact does crouch the body, else this proves nothing
    expect(hipsY(even.frames[0]) - Math.min(...even.frames.map(hipsY))).toBeGreaterThan(0.005)
    // and at once: lower in the contact's first frame already, in either stand
    for (const { frames } of [shifted, even]) {
      const first = frames.findIndex((f) => f.t >= 0.5)
      expect(hipsY(frames[first - 1]) - hipsY(frames[first])).toBeGreaterThan(0.005)
    }
    const aside = shifted.frames.map((f, k) => drawnAt(f, 'hips').x - drawnAt(even.frames[k], 'hips').x)
    for (const [k, f] of shifted.frames.entries()) {
      expect(Math.abs(aside[k] - aside[0]), `hips t=${f.t.toFixed(2)}`).toBeLessThan(0.002)
      for (const foot of ['foot.L', 'foot.R']) expect(drawnAt(f, foot).distanceTo(drawnAt(shifted.frames[0], foot)), `${foot} t=${f.t.toFixed(2)}`).toBeLessThan(0.001)
    }
    expect(aside[0]).toBeGreaterThan(0.005)
  }, 60_000)

  it('keeps the standing foot of a turn where it is as a low contact arrives in mid-turn', async () => {
    const turn = SUBJECTS.find((x) => x.id === 'turn')!
    const { frames } = await play({
      ...turn, id: 'arriving-in-turn', seconds: 1.4, from: 0.2, to: 1.4, frames: 73,
      drive: (c, dt) => {
        if (c.t > 0.3) c.root.rotation.y = yawStep(c.root.rotation.y, Math.PI, VILLAGER_MOTION.spotTurnRate * dt, 1)
        c.pose = c.t < 0.7 ? REST_POSE : { ...REST_POSE, left: { pitch: -0.5, yaw: 0, roll: 0 }, lean: TOUCH_LEAN, arrive: { left: true } }
      },
    })
    const first = frames.findIndex((f) => f.t >= 0.7)
    expect(drawnAt(frames[first - 1], 'hips').y - Math.min(...frames.slice(first).map((f) => drawnAt(f, 'hips').y))).toBeGreaterThan(0.005)
    // in every frame one foot stands: the same spot as the frame before (the caller turns the body after
    // the figure's own frame, so a frame that begins or ends the turn carries both feet by that one frame's turn)
    const spun = frames.map((f, k) => (k > 0 ? Math.atan2(Math.sin(rootYaw(f) - rootYaw(frames[k - 1])), Math.cos(rootYaw(f) - rootYaw(frames[k - 1]))) : 0))
    for (let k = 1; k < frames.length; k++) {
      const still = ['foot.L', 'foot.R'].map((foot) => drawnAt(frames[k], foot).distanceTo(drawnAt(frames[k - 1], foot)))
      expect(Math.min(...still), `t=${frames[k].t.toFixed(2)}`).toBeLessThan(Math.abs(spun[k] - spun[k - 1]) > 1e-3 ? 0.005 : 0.002)
    }
  }, 60_000)

  // The same acts drawn at 30, 60 and 120 frames a second. An act on the spot is
  // the same at the same instant, but for the frame its driver runs behind.
  const joints = (f: Recorded) => f.world.map((m) => [m[12] - f.root.p[0], m[13], m[14] - f.root.p[2]])
  // each bone's drawn turn beside its place: a terminal joint turned wrong moves no joint
  const turns = (f: Recorded) => f.world.map((m) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(new THREE.Matrix4().fromArray(m))))
  const widest = (a: THREE.Quaternion[], b: THREE.Quaternion[]) => Math.max(...a.map((q, i) => q.angleTo(b[i])))
  const farthest = (a: number[][], b: number[][]) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1], p[2] - b[i][2])))

  /** World turns at the middle sample of each act, 120 Hz (recorded 26.12.2026). */
  const ENDS = ['hand.L', 'hand.R', 'foot.L', 'foot.R', 'head']
  const END_TURNS: Record<string, Array<[number, number, number, number]>> = {
    turn: [[-0.0485, 0.7353, 0.2527, 0.627], [-0.2342, 0.6594, 0.1373, 0.7011], [0.0866, 0.6217, -0.0694, 0.7753], [0, 0.7071, 0, 0.7071], [0.0304, 0.7655, 0.0255, 0.6422]],
    dig: [[0.6261, 0.5706, 0.3538, -0.3965], [0.6193, -0.5661, -0.253, -0.4816], [0.0379, 0.0004, -0.0098, 0.9992], [0.0379, -0.0004, 0.0098, 0.9992], [0.3865, -0.0729, -0.0011, 0.9194]],
    pickup: [[0.463, -0.0179, 0.0472, 0.8849], [0.2669, -0.0769, -0.1375, 0.9508], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0.2328, 0.9725]],
    point: [[-0.6504, 0.0135, 0.4037, 0.6433], [-0.2376, 0.029, -0.0683, 0.9685], [0, 0, 0, 1], [0, 0, 0, 1], [-0.0539, 0.2978, 0.0783, 0.9499]],
    caught: [[-0.1538, -0.0544, 0.0227, 0.9863], [-0.2053, 0.0496, 0.0431, 0.9765], [0, 0, 0, 1], [0, 0, 0, 1], [0.2727, -0.0073, 0.0258, 0.9617]],
  }

  it('draws an act on the spot the same at 30, 60 and 120 Hz', async () => {
    for (const id of ['turn', 'dig', 'pickup', 'point', 'caught']) {
      const s = SUBJECTS.find((x) => x.id === id)!
      const from = Math.ceil(s.from * 30) / 30
      const frames = Math.floor((s.to - from) * 10 + 1e-9) + 1
      const at = async (hz: number) => (await play({ ...s, from, to: from + (frames - 1) / 10, frames }, undefined, 1 / hz)).frames.map((f) => ({ joints: joints(f), turns: turns(f) }))
      const ref = await at(120)
      expect(ref).toHaveLength(frames)
      // the ends of the chains as they were judged by eye: a turn wrong at every rate shows only here
      const drawn = ref[frames >> 1].turns
      ENDS.forEach((b, i) => expect(drawn[asset.bones.indexOf(b)].angleTo(new THREE.Quaternion(...END_TURNS[id][i]).normalize()), `turn of ${b} in ${id}`).toBeLessThan(0.01))
      // measured 26.12.2026: 0.019 (the turn) and 0.058 (the pick-up); in rad 0.102 and 0.314 (the pick-up)
      for (const [hz, most, mostTurn] of [[60, 0.025, 0.11], [30, 0.065, 0.33]]) {
        const got = await at(hz)
        expect(got).toHaveLength(frames)
        got.forEach((f, k) => {
          expect(farthest(f.joints, ref[k].joints), `${id} at ${hz} Hz, sample ${k}`).toBeLessThan(most)
          expect(widest(f.turns, ref[k].turns), `turn of ${id} at ${hz} Hz, sample ${k}`).toBeLessThan(mostTurn)
        })
      }
    }
  }, 120_000)

  // A gait set off in one frame starts its cycle by up to 0.12 s apart, by the
  // rate; from there on the cycle runs at the same pace (no drift over 4 s) and
  // draws the same path.
  it('draws a gait the same at 30, 60 and 120 Hz, but for where its cycle began', async () => {
    const HZ = 120
    for (const pace of [1, 2, 3]) {
      const s = SUBJECTS.find((x) => x.id === 'walk')!
      const at = async (hz: number, every: number) =>
        (await play({ ...s, id: `pace-${pace}`, seconds: 5.5, from: every, to: 5.4, frames: Math.round(5.4 / every), drive: (c, dt) => { c.root.position.z += pace * dt; c.pose = REST_POSE } }, undefined, 1 / hz)).frames.map(joints)
      const ref = await at(HZ, 1 / HZ)
      expect(ref).toHaveLength(5.4 * HZ)
      for (const hz of [60, 30]) {
        const got = await at(hz, 0.1)
        expect(got).toHaveLength(54)
        // the shift (reference frames) at which half a second from `t0` fits best
        const fit = (t0: number) => {
          let best = { shift: 0, worst: Infinity }
          for (let shift = -18; shift <= 18; shift++) {
            let worst = 0
            for (let k = 0; k < 6; k++) worst = Math.max(worst, farthest(got[Math.round(t0 * 10) + k - 1], ref[Math.round((t0 + k / 10) * HZ) - 1 - shift]))
            if (worst < best.worst) best = { shift, worst }
          }
          return best
        }
        const [early, late] = [fit(0.8), fit(4.6)]
        expect(Math.abs(late.shift - early.shift), `drift at ${pace} u/s, ${hz} Hz`).toBeLessThanOrEqual(1)
        // measured 26.12.2026: at most 0.058 (a swinging toe at 1 u/s, 30 Hz)
        for (const f of [early, late]) expect(f.worst, `path at ${pace} u/s, ${hz} Hz`).toBeLessThan(0.065)
        // and every sample between the two windows, on the shift they agree on
        for (let k = 8; k <= 51; k++) {
          const near = [early.shift, late.shift].map((shift) => farthest(got[k - 1], ref[Math.round((k / 10) * HZ) - 1 - shift]))
          expect(Math.min(...near), `path at ${pace} u/s, ${hz} Hz, ${k / 10} s`).toBeLessThan(0.065)
        }
      }
    }
  }, 240_000)

  // The cost guard of the animation: the matrices a frame composes for one
  // figure. Refreshing the skeleton for every try of the contact search took a
  // digging villager to 69 007 a frame; posed twice a frame, to 380.
  it('poses a figure its caller owns once a frame, without a matrix pass per try', async () => {
    const proto = THREE.Object3D.prototype
    const real = proto.updateMatrix
    let composed = 0
    proto.updateMatrix = function () {
      composed++
      real.call(this)
    }
    try {
      const s = SUBJECTS.find((x) => x.id === 'dig')!
      const each: number[] = []
      let before = 0
      await play({ ...s, id: 'dig-cost' }, () => {
        if (each.length === 0) before = Math.min(before, composed)
        each.push(composed - before)
        before = composed
      })
      // every frame, the first included; measured 26.12.2026: 197 on average, 258 at most
      expect(Math.max(...each)).toBeLessThan(300)
      expect(each.reduce((a, b) => a + b) / each.length).toBeLessThan(260)
    } finally {
      proto.updateMatrix = real
    }
  })

  it('poses a figure once in every frame, whenever its caller starts, stops or shifts its writing', async () => {
    const proto = THREE.Object3D.prototype
    const real = proto.updateMatrix
    const s = SUBJECTS.find((x) => x.id === 'walk')!
    const run = async (writes: Subject['writes']) => {
      let composed = 0
      let before = 0
      const each: number[] = []
      proto.updateMatrix = function () {
        composed++
        real.call(this)
      }
      try {
        const { frames } = await play({ ...s, id: 'written', from: DT, to: 2.5, frames: 150, seconds: 2.5, writes }, () => {
          each.push(composed - before)
          before = composed
        })
        return { frames, each }
      } finally {
        proto.updateMatrix = real
      }
    }
    const steady = await run(() => 'late')
    // The reference itself evaluates in every frame, the first included.
    // Measured 27.12.2026: at least 180 matrices; 61 to 71 with the evaluation skipped.
    steady.each.forEach((n, k) => expect(n, `the reference's work in frame ${k + 1}`).toBeGreaterThan(120))
    const patterns: Record<string, NonNullable<Subject['writes']>> = {
      'starts late': (t) => (t < 1.5 ? null : 'late'),
      'stops': (t) => (t < 1.5 ? 'late' : null),
      'every other frame': (t) => (Math.round(t / DT) % 2 ? 'late' : null),
      'late, then early': (t) => (t < 1.5 ? 'late' : 'early'),
      'early, then late': (t) => (t < 1.5 ? 'early' : 'late'),
    }
    for (const [name, writes] of Object.entries(patterns)) {
      const got = await run(writes)
      got.frames.forEach((f, k) => {
        const err = Math.max(...f.world.flatMap((m, i) => m.map((x, e) => Math.abs(x - steady.frames[k].world[i][e]))))
        expect(err, `${name}: the pose drawn at ${f.t.toFixed(3)} s`).toBeLessThan(1e-6)
        // the work of one evaluation: neither skipped nor done twice, the mount frame included
        const work = got.each[k] / steady.each[k]
        expect(work, `${name}: the work at ${f.t.toFixed(3)} s`).toBeLessThan(1.3)
        expect(work, `${name}: the work at ${f.t.toFixed(3)} s`).toBeGreaterThan(0.7)
      })
    }
  }, 60_000)

  it('records all fourteen subjects through the game\'s own figure, and the export is complete', async () => {
    const out: Awaited<ReturnType<typeof play>>[] = []
    // the pick-up's scales on every simulated step, not only the exported ones
    const chainScales: number[][][] = []
    for (const s of SUBJECTS) out.push(await play(s, s.id === 'pickup' ? (chain) => chainScales.push(chain.map((o) => o.scale.toArray())) : undefined))
    expect(out.map((s) => s.id)).toEqual(['walk', 'turn', 'run', 'dig', 'pickup', 'point', 'chaser', 'caught', 'suit', 'gown', 'drill', 'carryjar', 'carryhead', 'carryshovel'])
    for (const s of out) {
      const spec = SUBJECTS.find((x) => x.id === s.id)!
      expect(s.frames.length, s.id).toBe(spec.frames)
      for (const f of s.frames) {
        expect(f.bones.length).toBe(asset.bones.length)
        // the locals reproduce three's world matrices (the export misses no transform)
        const m = new THREE.Matrix4().compose(new THREE.Vector3(...f.root.p), new THREE.Quaternion(...f.root.q), new THREE.Vector3(...f.root.s))
        for (const c of f.chain) m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...c.p), new THREE.Quaternion(...c.q), new THREE.Vector3(...c.s)))
        const world: THREE.Matrix4[] = []
        const depth = (i: number): number => (asset.parents[i] < 0 ? 0 : 1 + depth(asset.parents[i]))
        const order = asset.bones.map((_, i) => i).sort((a, b) => depth(a) - depth(b))
        order.forEach((i) => {
          const par = asset.parents[i]
          const b = f.bones[i]
          const local = new THREE.Matrix4().compose(new THREE.Vector3(...b.p), new THREE.Quaternion(...b.q), new THREE.Vector3(...b.s))
          world[i] = (par < 0 ? m.clone() : world[par].clone()).multiply(local)
          // the whole matrix: a wrong leaf rotation or scale keeps the joint's position
          const want = f.world[i]
          const err = Math.max(...world[i].elements.map((x, k) => Math.abs(x - want[k])))
          expect(err).toBeLessThan(1e-6)
        })
      }
    }
    // the subjects are what they say: the pick-up sinks at the hips under an unsquashed group, the dig shows the shovel,
    // the walkers travel, the turn turns
    const by = (id: string) => out.find((s) => s.id === id)!
    expect(by('pickup').frames.every((f) => f.root.s[1] === 1)).toBe(true)
    // (nor squashed by any group between it and the skinned mesh)
    expect(chainScales.length).toBeGreaterThan(by('pickup').frames.length)
    for (const scales of chainScales) {
      expect(scales).toEqual(chainScales[0])
      for (const s of scales) expect(s[1] / s[0]).toBeCloseTo(1, 6)
    }
    const hipsY = by('pickup').frames.map((f) => f.world[asset.bones.indexOf('hips')][13])
    expect(Math.min(...hipsY)).toBeLessThan(0.85 * Math.max(...hipsY))
    // the free arm hangs from the folded trunk, never thrown up behind it
    const heightOf = (f: (typeof out)[number]['frames'][number], bone: string) => f.world[asset.bones.indexOf(bone)][13]
    for (const f of by('pickup').frames) expect(heightOf(f, 'hand.R')).toBeLessThan(heightOf(f, 'upperArm.R'))
    expect(by('dig').frames.some((f) => f.tool?.visible)).toBe(true)
    // each carrier bears its load: the steadying hand up at it, the shovel shown, the jar's hand hanging
    for (const f of by('carryhead').frames) expect(heightOf(f, 'hand.L')).toBeGreaterThan(heightOf(f, 'head'))
    for (const f of by('carryjar').frames) expect(heightOf(f, 'hand.L')).toBeLessThan(heightOf(f, 'hips'))
    expect(by('carryshovel').frames.every((f) => f.tool?.visible)).toBe(true)
    const placeOf = (f: (typeof out)[number]['frames'][number], bone: string) => new THREE.Vector3().fromArray(f.world[asset.bones.indexOf(bone)], 12)
    // the steadying wrist at the jar's own left wall, below its rim: neither behind it, in it nor off it
    for (const f of by('carryhead').frames) {
      const wrist = placeOf(f, 'hand.L').applyMatrix4(new THREE.Matrix4().fromArray(f.crown).invert())
      expect(wrist.x).toBeGreaterThan(HEAD_JAR.bottom + 0.01)
      expect(wrist.x).toBeLessThan(HEAD_JAR.bottom + 0.055)
      expect(Math.abs(wrist.z)).toBeLessThan(0.03)
      // (the hand reaches up from the wrist, onto the wall)
      expect(wrist.y).toBeGreaterThan(-0.08)
      expect(wrist.y).toBeLessThan(0)
      // the palm to the wall and the fingers up along it: the hand bone runs along its own −y
      const inCrown = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().fromArray(f.crown).invert().multiply(new THREE.Matrix4().fromArray(f.world[asset.bones.indexOf('hand.L')])))
      const facing = palmNormal('gltf', 1).applyQuaternion(inCrown)
      const fingers = new THREE.Vector3(0, -0.08, 0).applyQuaternion(inCrown).add(wrist)
      expect(facing.x).toBeLessThan(-0.8)
      expect(Math.hypot(fingers.x, fingers.z)).toBeGreaterThan(HEAD_JAR.bottom)
      expect(Math.hypot(fingers.x, fingers.z)).toBeLessThan(HEAD_JAR.bottom + 0.03)
      // (on the wall itself: the jar stands on the crown, the fingers over its foot, the heel of the hand under it)
      expect(fingers.y).toBeGreaterThan(0.01)
      expect(fingers.y).toBeLessThan(HEAD_JAR.height)
      expect(fingers.y).toBeGreaterThan(wrist.y + 0.05)
    }
    // the shaft (the tool's own +y) in the right hand and over the right shoulder, the hand before it
    for (const f of by('carryshovel').frames) {
      const inTool = new THREE.Matrix4().fromArray(f.tool!.matrix).invert()
      const [hand, shoulder] = ['hand.R', 'upperArm.R'].map((n) => placeOf(f, n).applyMatrix4(inTool))
      expect(Math.hypot(hand.x, hand.z)).toBeLessThan(0.09)
      expect(Math.hypot(shoulder.x, shoulder.z)).toBeLessThan(0.08)
      // both between the ends of the shaft as it is drawn
      for (const p of [hand, shoulder]) {
        expect(p.y).toBeLessThan(VILLAGER_ASSET.shovel.top)
        expect(p.y).toBeGreaterThan(VILLAGER_ASSET.shovel.shaftBottom)
      }
      expect(placeOf(f, 'hand.R').z).toBeGreaterThan(placeOf(f, 'upperArm.R').z)
    }
    const yaw = (q: number[]) => 2 * Math.atan2(q[1], q[3])
    expect(yaw(by('turn').frames.at(-1)!.root.q)).toBeGreaterThan(1.5)
    // the Western subjects wear their shells, so the runtime report measures them
    expect(by('suit').garments).toEqual(expect.arrayContaining(['g-trousersLong-waist', 'g-shoes-feet']))
    expect(by('gown').garments).toEqual(expect.arrayContaining(['g-shoes-feet']))
    expect(by('drill').garments).toEqual(expect.arrayContaining(['g-trousersLong-waist', 'g-boots-feet']))
    for (const id of ['walk', 'run', 'chaser']) expect(by(id).frames.at(-1)!.root.p[2] - by(id).frames[0].root.p[2]).toBeGreaterThan(0.5)
    // natural-villager-motion steps 15/16 on the COMPOSED body: the caught
    // child, once settled, stands planted (no foot drift, no squash) with the
    // head bowed; the chaser's face is on its quarry
    const bone = (n: string) => asset.bones.indexOf(n)
    const at = (m: number[]) => new THREE.Vector3(m[12], m[13], m[14])
    const face = (m: number[]) => new THREE.Vector3(m[8], m[9], m[10]).normalize()
    const settled = by('caught').frames.filter((f) => f.t >= 0.4 + VILLAGER_POSE.caughtSlump.settleSeconds + 0.2)
    expect(settled.length).toBeGreaterThan(2)
    for (const foot of ['foot.L', 'foot.R']) {
      // (from the stand before the catch on: through the settle into the hold)
      const p0 = at(by('caught').frames[0].world[bone(foot)])
      for (const f of by('caught').frames) expect(at(f.world[bone(foot)]).distanceTo(p0), foot).toBeLessThan(0.001)
    }
    for (const f of settled) {
      expect(f.root.s).toEqual([1, 1, 1])
      expect(face(f.world[bone('head')]).y).toBeLessThan(-Math.sin(0.2))
    }
    // its weight over the left leg, the right knee softened
    const knee = (f: (typeof settled)[number], side: 'L' | 'R') => {
      // the bend between the drawn thigh and shin
      const [h, k, a] = ['thigh', 'shin', 'foot'].map((n) => at(f.world[bone(`${n}.${side}`)]))
      return k.clone().sub(h).angleTo(a.sub(k))
    }
    expect(knee(settled[0], 'R')).toBeGreaterThan(knee(settled[0], 'L') + 0.2)
    const before = by('caught').frames.find((f) => f.t < 0.4)!
    expect(face(before.world[bone('head')]).y).toBeGreaterThan(-Math.sin(0.15))
    // the child chaser at 3.4 u/s and the caught child stay at a child's
    // standing height: no squat (their hips sat at 0.50-0.65 of it in the
    // frozen walk and the CROUCH_MAX fallback). The reference is the caught
    // child standing before its slump, carried to each body's own scale.
    const hipsOf = (id: string) => by(id).frames.map((fr) => at(fr.world[bone('hips')]).y - fr.root.p[1])
    const caughtStanding = by('caught').frames.find((f) => f.t < 0.4)!
    const childStanding = (id: string) => ((at(caughtStanding.world[bone('hips')]).y - caughtStanding.root.p[1]) * by(id).person.scale) / by('caught').person.scale
    expect(Math.min(...hipsOf('chaser')) / childStanding('chaser')).toBeGreaterThan(0.75)
    expect(Math.min(...hipsOf('caught')) / childStanding('caught')).toBeGreaterThan(0.95)
    // a pointing adult never squats as the gesture arm lowers (its hips sat at
    // 0.51 of standing height at t=2.11 s): a gesture arm is no crouch contact.
    // The reference is its own first frame, the gesture just begun.
    const pointHips = hipsOf('point')
    for (const [k, h] of pointHips.entries()) expect(h / pointHips[0], `point t=${by('point').frames[k].t.toFixed(2)}`).toBeGreaterThanOrEqual(0.85)
    // the held pointing arm aims at the gesture's bearing and elevation (it ran
    // at -0.75 rad, 43 degrees below the target): upper arm and forearm alike,
    // shoulder to hand, in the figure's own frame (point 1579)
    expectHeldPointAim(by('point'))
    // the chaser strides at its sprint (its legs froze above the old teleport speed)
    const feet = by('chaser').frames.map((fr) => at(fr.world[bone('foot.L')]).z - fr.root.p[2])
    expect(Math.max(...feet) - Math.min(...feet)).toBeGreaterThan(0.05)
    // (where the bearing turns slowly: the gaze is damped, 0.18 s)
    for (const fr of by('chaser').frames.filter((x) => x.t >= 1 && x.t <= 1.8)) {
      const head = at(fr.world[bone('head')])
      const want = Math.atan2(0.35 - head.x, 3.2 + 2.3 * fr.t - head.z)
      const f = face(fr.world[bone('head')])
      expect(Math.abs(Math.atan2(f.x, f.z) - want), `chaser t=${fr.t.toFixed(2)}`).toBeLessThan((5 * Math.PI) / 180)
    }
    const path = process.env.VILLAGER_RUNTIME_POSES
    if (path) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, JSON.stringify({ version: 1, bones: asset.bones, parents: asset.parents, dt: DT, subjects: out, shells: shellRoundTrip(), columns: columnRoundTrip() }))
    }
  }, 120_000)
})
