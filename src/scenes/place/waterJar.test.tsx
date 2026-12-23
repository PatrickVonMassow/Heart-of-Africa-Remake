// @vitest-environment node
// The water errand's one jar (natural-villager-motion step 17), traced through
// the whole round on a standing body, owned the way PlaceLife owns it: taken
// off the stand, dipped, lifted onto the head and set down. Its drawn world
// path is bounded frame by frame, every hand-over included, and the body's
// limbs and feet are checked while the pick-up clips drive it.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { advance, createRoot, extend } from '@react-three/fiber'
import { beforeAll, describe, expect, it } from 'vitest'
import { balance } from '../../config/balance'
import { applyFigurePose, type FigureLimbs } from '../../render/figurePose'
import { copyPoseExtras, FILL_DOWN, FILL_UP, fillDip, fillPose, fillSquat, REST_POSE, WORK_LEAN_MAX, type FigurePose } from '../../render/gesture'
import { FIGURE_LIMBS } from '../../render/figures'
import { pickClipTime, pickDepth, pickPhase } from '../../render/pickUp'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import type { AdultCarry } from './adultWork'
import { fillHandReach, fillJarPoint, JAR_HEIGHT } from './fillJar'
import { FrameFirst } from './frameFirst'
import { steadiedLoad } from './headLoads'
import { jarLiftShare, LIFT_SETTLE, placeLiftedJar, stepJarLift, type JarRest } from './jarLift'
import { Figure } from './placeFigure'
import { FigureLookContext, HEAD_CARRY_POSE, type FigureLook, type FigureWork } from './placeFigureContext'
import { handJarTo, jarGripPoint, jarRimPoint, newJarHandOver, setDownPoint, stepWaterJar, type JarPlace } from './waterJar'
import {
  aimFromShoulder, PLACE_DOWN, PLACE_RELEASE, placePose, SPARE_JAR_LOCAL, standJarLocal, standToWorld, TAKE_GRAB, TAKE_REACHED, TAKE_RETURN,
  takePose, toFigureFrame,
} from './waterStand'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const FPS = 60
const PALETTE = ['#3a5a8a', '#8a4a2a', '#c2b090']
const REST: JarRest = {
  position: new THREE.Vector3(0, JAR_HEIGHT / 2, 0),
  quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, 0, 0.1)),
}
/** World jar travel and turn in one 60 fps frame (m, rad), as jarLift.test.tsx. */
const STEP_BAR = 0.05
const TURN_BAR = 0.15

let asset: VillagerAsset
beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

/** The round's acts, back to back (s). */
const ACTS = [
  ['idle', 0.8],
  ['take', balance.waterJarTakeSeconds],
  ['hang', 1],
  ['fill', balance.bankFillSeconds],
  ['full', balance.waterJarLiftSeconds + 1],
  ['place', balance.waterJarPlaceSeconds],
  ['rest', 0.8],
] as const
type Act = (typeof ACTS)[number][0]
const TOTAL = ACTS.reduce((t, [, s]) => t + s, 0)
function actAt(t: number): { act: Act; p: number } {
  let at = t
  for (const [name, s] of ACTS) {
    if (at < s) return { act: name, p: at / s }
    at -= s
  }
  return { act: 'rest', p: 1 }
}

interface Trace {
  act: Act[]
  p: number[]
  place: JarPlace[]
  jar: THREE.Vector3[]
  jarTurn: THREE.Quaternion[]
  jarSize: THREE.Vector3[]
  /** The jar hand's anchor and the point it was given to hold. */
  hand: THREE.Vector3[]
  goal: Array<THREE.Vector3 | null>
  mouth: THREE.Vector3[]
  hips: THREE.Vector3[]
  knees: THREE.Vector3[][]
  ankles: THREE.Vector3[][]
  /** The left elbow. */
  elbow: THREE.Vector3[]
  /** Every limb segment's length. */
  segments: number[][]
  /** How many jars the scene shows. */
  jars: number[]
  head: string[]
  /** The jar's own displacement in the very call that changed its parent. */
  swaps: Array<{ act: Act; place: JarPlace; by: number; turn: number; scale: number }>
  /** The place in the row it is to be set down on. */
  slotAt: THREE.Vector3
}

/** `stopAt`: the errand is dropped at this second, whatever the act. */
async function round(body: 'gltf' | 'primitive', stopAt = Infinity, slot = 0): Promise<Trace> {
  const gltf = body === 'gltf'
  const look: FigureLook | null = gltf ? { peopleId: 'bambara', drivers: { coldness: 0, harmattan: 0, karif: 0 }, year: 1890, palette: PALETTE, radial: 16, villager: asset } : null
  const stand = new THREE.Group()
  const home = new THREE.Group()
  const scene = new THREE.Group()
  scene.add(stand, home)
  const jar = new THREE.Group()
  const mouth = new THREE.Object3D()
  mouth.position.y = JAR_HEIGHT / 2
  jar.add(mouth)
  home.add(jar)
  const mounts: { head: THREE.Object3D | null; hand: THREE.Object3D | null } = { head: null, hand: null }
  const me = { x: 0.3, z: 1.1, yaw: Math.PI + 0.2 }
  // the stand in front of him, its front toward him
  const at = { x: me.x + Math.sin(me.yaw) * balance.waterStandReach, z: me.z + Math.cos(me.yaw) * balance.waterStandReach }
  home.position.set(at.x, 0, at.z)
  home.rotation.y = me.yaw + Math.PI
  const spare = standToWorld(at, home.rotation.y, SPARE_JAR_LOCAL)
  const state = newJarHandOver()
  const work = { current: { dig: false, tool: false } as FigureWork }
  const share = { current: 1 }
  const lift = { seconds: null as number | null, carry: 'none' as AdultCarry }
  let t = 0
  let place: JarPlace = 'stand'
  const swaps: Trace['swaps'] = []
  let goal: THREE.Vector3 | null = null
  function Stage() {
    const pose = useRef<FigurePose | null>({ left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 })
    const limbs = useRef<FigureLimbs | null>(null)
    const group = useRef<THREE.Group | null>(null)
    const step = (dt: number) => {
      const dropped = t >= stopAt
      const { act: act0, p } = actAt(t)
      const act = dropped ? 'rest' : act0
      const taking = act === 'take' ? p : null
      const filling = act === 'fill' ? p : null
      const placing = act === 'place' ? p : null
      const carry: AdultCarry =
        act === 'hang' || act === 'fill' || (taking !== null && taking >= TAKE_GRAB) ? 'emptyJar'
          : act === 'full' || (placing !== null && placing < PLACE_RELEASE) ? 'fullJar' : 'none'
      lift.seconds = stepJarLift(lift.seconds, carry, lift.carry, dt)
      lift.carry = carry
      share.current = jarLiftShare(lift.seconds)
      const held = carry !== 'none'
      const holder = jar.parent
      const was = jar.getWorldPosition(new THREE.Vector3())
      const wasTurned = jar.getWorldQuaternion(new THREE.Quaternion()).normalize()
      const wasSized = jar.getWorldScale(new THREE.Vector3())
      place = stepWaterJar({ jar, home, hollow: null, water: null }, state, held ? { villager: 0, handMount: mounts.hand, headMount: mounts.head, carry, filling, placing, slot } : null, dt, !dropped && act === 'place')
      if (jar.parent !== holder) swaps.push({ act, place, by: jar.getWorldPosition(new THREE.Vector3()).distanceTo(was), turn: jar.getWorldQuaternion(new THREE.Quaternion()).normalize().angleTo(wasTurned), scale: jar.getWorldScale(new THREE.Vector3()).distanceTo(wasSized) })
      if (mounts.head) mounts.head.visible = place === 'crown'
      const w = work.current
      w.pickUp = null
      w.grip = place === 'hand' ? 1 : 0
      const joint = group.current?.getObjectByName('bone-upperArm.L')
      const shoulder = joint ? group.current!.worldToLocal(joint.getWorldPosition(new THREE.Vector3())).toArray() : [FIGURE_LIMBS.shoulderX, FIGURE_LIMBS.shoulderY, 0] as [number, number, number]
      const aim = (q: readonly [number, number, number]) => aimFromShoulder(shoulder, toFigureFrame(me, { x: q[0], y: q[1], z: q[2] }), WORK_LEAN_MAX)
      let shown: FigurePose = carry === 'fullJar' ? HEAD_CARRY_POSE.current : REST_POSE
      if (taking !== null) {
        const grip = jarGripPoint(spare, me.yaw)
        shown = takePose(taking, aim(grip), grip)
        w.pickUp = { kind: 'table', phase: pickPhase(taking, TAKE_REACHED, TAKE_RETURN) }
      } else if (placing !== null) {
        const q = place === 'down' ? setDownPoint(jar, state, me, placing) : jarRimPoint(standToWorld(at, home.rotation.y, standJarLocal(slot)), me)
        shown = placePose(placing, aim(q), q)
        w.pickUp = { kind: 'table', phase: pickPhase(placing, PLACE_DOWN, PLACE_RELEASE) }
      } else if (filling !== null) {
        shown = fillPose(filling)
        if (gltf) {
          const h = fillHandReach(filling)
          const c = Math.cos(me.yaw), s = Math.sin(me.yaw)
          shown.reach = { left: 1, lunge: fillDip(filling), at: { left: { point: [me.x + h[0] * c + h[2] * s, h[1], me.z - h[0] * s + h[2] * c], weight: fillDip(filling) } } }
        }
        w.pickUp = { kind: 'ground', phase: pickPhase(filling, FILL_DOWN, FILL_UP) }
      }
      const reach = shown.reach?.at?.left
      goal = reach && reach.weight >= 1 ? new THREE.Vector3(...reach.point) : null
      const into = pose.current!
      Object.assign(into, { left: { ...shown.left }, right: { ...shown.right }, lean: shown.lean, turn: shown.turn })
      copyPoseExtras(into, shown)
      applyFigurePose(limbs.current, into)
      group.current?.scale.set(1, filling === null || gltf ? 1 : fillSquat(filling), 1)
    }
    // after the figure's own frame, as PlaceLife has it
    const lifted = () => {
      if (place === 'crown' && mounts.hand) placeLiftedJar(jar, mounts.hand, share.current, REST, gltf ? LIFT_SETTLE : 0)
    }
    return (
      <primitive object={scene}>
        <FrameFirst frame={step} />
        <FigureLookContext.Provider value={look}>
          <group ref={group} position={[me.x, 0, me.z]} rotation={[0, me.yaw, 0]}>
            <Figure cloth={PALETTE[0]} sex="male" age="adult" pose={pose} limbs={limbs} work={work} legs
              headSteady={steadiedLoad('jar', { bottom: 0.16, top: 0.155, height: JAR_HEIGHT })}
              headLift={share}
              headProp={<group ref={(el) => { mounts.head = el }} visible={false} />}
              handProp={<group ref={(el) => { mounts.hand = el }} />} />
          </group>
        </FigureLookContext.Provider>
        <FrameFirst frame={lifted} />
      </primitive>
    )
  }
  const root = createRoot({} as HTMLCanvasElement)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  await act(async () => root.render(<Stage />))
  const out: Trace = { act: [], p: [], place: [], jar: [], jarTurn: [], jarSize: [], hand: [], goal: [], mouth: [], hips: [], knees: [], ankles: [], elbow: [], swaps, segments: [], jars: [], head: [], slotAt: new THREE.Vector3().copy(standToWorld(at, home.rotation.y, standJarLocal(slot))) }
  const frames = Math.round(TOTAL * FPS)
  const here = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
  for (let f = 0; f < frames; f++) {
    t = f / FPS
    act(() => advance((f + 1) / FPS))
    scene.updateMatrixWorld(true)
    const a = actAt(t)
    out.act.push(a.act)
    out.p.push(a.p)
    out.place.push(place)
    out.jar.push(here(jar))
    out.jarSize.push(jar.getWorldScale(new THREE.Vector3()))
    out.jarTurn.push(jar.getWorldQuaternion(new THREE.Quaternion()).normalize())
    out.mouth.push(here(mouth))
    out.hand.push(here(mounts.hand!.parent!))
    out.goal.push(goal)
    out.head.push(new THREE.Euler().setFromQuaternion(mounts.head!.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').toArray().slice(0, 3).map((v) => (v as number).toFixed(2)).join())
    let jars = 0
    scene.traverse((o) => { if (o === jar) jars++ })
    out.jars.push(jars)
    const bone = (n: string) => scene.getObjectByName(`bone-${n}`)
    if (bone('hips')) {
      out.hips.push(here(bone('hips')!))
      out.elbow.push(here(bone('forearm.L')!))
      out.knees.push(['L', 'R'].map((s) => here(bone(`shin.${s}`)!)))
      out.ankles.push(['L', 'R'].map((s) => here(bone(`foot.${s}`)!)))
      out.segments.push(['L', 'R'].flatMap((s) => [['upperArm', 'forearm'], ['forearm', 'hand'], ['thigh', 'shin'], ['shin', 'foot']].map(([x, y]) => here(bone(`${x}.${s}`)!).distanceTo(here(bone(`${y}.${s}`)!)))))
    }
  }
  await act(async () => root.unmount())
  return out
}

/** Frames whose step is the jar given back to the stand's edge: the next empty one. */
const isReturn = (r: Trace, f: number) => r.place[f] === 'stand' && r.place[f - 1] !== 'stand'

describe.each(['gltf', 'primitive'] as const)('one jar round the errand (%s)', (body) => {
  it('never jumps or spins, at a hand-over or between them', async () => {
    const r = await round(body)
    expect(new Set(r.jars)).toEqual(new Set([1]))
    expect(r.place.filter((p, f) => f === 0 || p !== r.place[f - 1])).toEqual(['stand', 'hand', 'crown', 'down', 'stand'])
    // the grasp itself moves nothing: what the frame still shows is the hand's own motion
    const grasp = r.swaps[0]
    expect(grasp).toMatchObject({ act: 'take', place: 'hand' })
    expect(grasp.by).toBeLessThan(1e-6)
    expect(grasp.turn).toBeLessThan(1e-5)
    expect(grasp.scale).toBeLessThan(1e-6)
    // its size never changes on the glTF body; the primitive's squash takes the held jar along, without a pop
    if (body === 'gltf') expect(Math.max(...r.jarSize.map((v) => v.distanceTo(r.jarSize[0])))).toBeLessThan(1e-6)
    expect(Math.max(...r.jarSize.slice(1).map((v, f) => v.distanceTo(r.jarSize[f])))).toBeLessThan(0.02)
    let step = { by: 0, at: '' }
    let turn = { by: 0, at: '' }
    for (let f = 1; f < r.jar.length; f++) {
      if (isReturn(r, f)) continue
      const label = `${r.act[f]} ${r.p[f].toFixed(2)} ${r.place[f]}`
      const d = r.jar[f].distanceTo(r.jar[f - 1])
      if (d > step.by) step = { by: d, at: label }
      const a = r.jarTurn[f].angleTo(r.jarTurn[f - 1])
      if (a > turn.by) turn = { by: a, at: label }
    }
    expect(step.by, step.at).toBeLessThan(STEP_BAR)
    expect(turn.by, turn.at).toBeLessThan(TURN_BAR)
    // released standing in its place in the row, where the stand's own jar shows
    const last = r.place.lastIndexOf('down')
    expect(r.jar[last].distanceTo(r.slotAt)).toBeLessThan(0.005)
  }, 60_000)
})

describe('the glTF body picks up by its joints', () => {
  it.each([0, 1])('has the hand on the jar at the grasp, in the dip and through the set-down (place %i)', async (slot) => {
    const r = await round('gltf', Infinity, slot)
    let worst = { by: 0, at: '' }
    r.goal.forEach((g, f) => {
      if (!g || (r.act[f] === 'place' && r.p[f] < 0.02)) return
      const by = g.distanceTo(r.hand[f])
      if (by > worst.by) worst = { by, at: `${r.act[f]} ${r.p[f].toFixed(2)}` }
    })
    expect(worst.by, worst.at).toBeLessThan(0.02)
  }, 60_000)

  it('raises the jar clear of the plank before drawing it in', async () => {
    const r = await round('gltf')
    const from = r.jar[0]
    const take = r.jar.filter((_, f) => r.act[f] === 'take' && r.place[f] === 'hand')
    const out = (j: { x: number; z: number }) => Math.hypot(j.x - from.x, j.z - from.z)
    // up first: from the first noticeable pull in, it already hangs clear (past
    // the plank it may sink again to where the arm carries it)
    const drawn = take.filter((j) => out(j) > 0.03 && out(j) < 0.2)
    expect(drawn.length).toBeGreaterThan(0)
    // a frame that hangs clear comes before the first one drawn in
    const clear = take.findIndex((j) => j.y - from.y > 0.05)
    expect(clear).toBeGreaterThanOrEqual(0)
    expect(clear).toBeLessThan(take.findIndex((j) => out(j) > 0.03))
    expect(Math.min(...drawn.map((j) => j.y - from.y))).toBeGreaterThan(0.05)
    expect(Math.max(...take.map((j) => j.y - from.y))).toBeGreaterThan(0.1)
    // never into the plank while its base is still over where it stood
    const over = take.filter((j) => out(j) < 0.13)
    expect(over.length).toBeGreaterThan(0)
    expect(Math.min(...over.map((j) => j.y - from.y))).toBeGreaterThan(-0.005)
  }, 30000)
  it('keeps every limb segment its length and the feet where they stand', async () => {
    const r = await round('gltf')
    const from = r.act.indexOf('take')
    for (let f = from; f < r.segments.length; f++) {
      r.segments[f].forEach((len, k) => expect(Math.abs(len - r.segments[from][k]), `segment ${k}, ${r.act[f]} ${r.p[f].toFixed(2)}`).toBeLessThan(1e-4))
      r.ankles[f].forEach((a, k) => expect(a.distanceTo(r.ankles[f - 1][k]), `foot ${k}, ${r.act[f]} ${r.p[f].toFixed(2)}`).toBeLessThan(0.004))
    }
    // and the carrying arm never flips under the solves that hand it on
    let elbow = { by: 0, at: '' }
    for (let f = 1; f < r.elbow.length; f++) {
      const by = r.elbow[f].distanceTo(r.elbow[f - 1])
      if (by > elbow.by) elbow = { by, at: `${r.act[f]} ${r.p[f].toFixed(2)}` }
    }
    expect(elbow.by, elbow.at).toBeLessThan(STEP_BAR)
    // he goes down for the water by his joints, and stands up again
    const stood = r.hips[from].y
    const low = Math.min(...r.hips.filter((_, f) => r.act[f] === 'fill').map((h) => h.y))
    expect(low / stood).toBeLessThan(0.9)
    expect(r.hips[r.hips.length - 1].y).toBeCloseTo(stood, 2)
  }, 60_000)

  it('dips the jar’s mouth where the fill has it at the water', async () => {
    const r = await round('gltf')
    const f = r.act.findIndex((a, k) => a === 'fill' && r.p[k] >= 0.5)
    expect(Math.abs(r.mouth[f].y - fillJarPoint(0.5, JAR_HEIGHT / 2)[1])).toBeLessThan(0.03)
  }, 60_000)

  it.each([
    ['before the grasp', 0.8 + balance.waterJarTakeSeconds * (TAKE_GRAB - 0.08)],
    ['after it', 0.8 + balance.waterJarTakeSeconds * (TAKE_GRAB + 0.08)],
  ])('dropped %s, stands up again without a jump and leaves the jar on the stand', async (_, stop) => {
    const r = await round('gltf', stop)
    const from = Math.floor(stop * FPS) - 5
    for (let f = from; f < from + 60; f++) {
      expect(r.hips[f].distanceTo(r.hips[f - 1])).toBeLessThan(0.02)
      r.ankles[f].forEach((a, k) => expect(a.distanceTo(r.ankles[f - 1][k])).toBeLessThan(0.004))
      r.knees[f].forEach((a, k) => expect(a.distanceTo(r.knees[f - 1][k]), `knee, frame ${f - from}`).toBeLessThan(0.02))
    }
    expect(Math.max(...r.jarSize.map((v) => v.distanceTo(r.jarSize[0])))).toBeLessThan(1e-6)
    // the jar through its whole return, turn and place, to the end of the trace
    for (let f = from; f < r.jar.length; f++) {
      expect(r.jar[f].distanceTo(r.jar[f - 1]), `jar, frame ${f - from}`).toBeLessThan(STEP_BAR)
      expect(r.jarTurn[f].angleTo(r.jarTurn[f - 1]), `jar's turn, frame ${f - from}`).toBeLessThan(TURN_BAR)
    }
    expect(r.place[r.place.length - 1]).toBe('stand')
    expect(r.jar[r.jar.length - 1].distanceTo(r.jar[0])).toBeLessThan(1e-9)
    expect(r.jarTurn[r.jarTurn.length - 1].angleTo(r.jarTurn[0])).toBeLessThan(1e-6)
    expect(r.hips[r.hips.length - 1].y).toBeCloseTo(r.hips[0].y, 2)
  }, 60_000)
})

describe('a hand-over', () => {
  it('keeps the jar exactly where it stands under a turned and moved holder', () => {
    const a = new THREE.Group()
    const b = new THREE.Group()
    a.position.set(1, 2, 3)
    a.rotation.set(0.4, 1.1, -0.3)
    b.position.set(-2, 0.5, 1)
    b.rotation.set(-1.2, 0.2, 0.9)
    const jar = new THREE.Group()
    jar.position.set(0.1, -0.12, 0.04)
    jar.rotation.set(0.2, 0, 0.12)
    a.add(jar)
    const before = jar.getWorldPosition(new THREE.Vector3())
    const turned = jar.getWorldQuaternion(new THREE.Quaternion())
    const state = newJarHandOver()
    expect(handJarTo(jar, b, state)).toBe(true)
    expect(handJarTo(jar, b, state)).toBe(false)
    expect(jar.getWorldPosition(new THREE.Vector3()).distanceTo(before)).toBeLessThan(1e-9)
    expect(jar.getWorldQuaternion(new THREE.Quaternion()).angleTo(turned)).toBeLessThan(1e-6)
  })
})

describe('the pick-up’s clock', () => {
  it('runs the clip down to the hold, holds it there and brings it up to the end', () => {
    const clip = { duration: 2.25, phases: { hold: 1.08, up: 1.21 } }
    expect(pickClipTime(clip, pickPhase(0, 0.4, 0.6))).toBe(0)
    expect(pickClipTime(clip, pickPhase(0.4, 0.4, 0.6))).toBeCloseTo(1.08, 9)
    expect(pickClipTime(clip, pickPhase(0.6, 0.4, 0.6))).toBeCloseTo(1.21, 9)
    expect(pickClipTime(clip, pickPhase(1, 0.4, 0.6))).toBeCloseTo(2.25, 9)
    expect([0, 1, 1.5, 2, 3].map(pickDepth)).toEqual([0, 1, 1, 1, 0])
    let last = 0
    for (let k = 0; k <= 100; k++) {
      const at = pickClipTime(clip, pickPhase(k / 100, 0.4, 0.6))
      expect(at).toBeGreaterThanOrEqual(last)
      last = at
    }
  })
})
