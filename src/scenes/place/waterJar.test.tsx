// @vitest-environment node
// The water errand's one jar (natural-villager-motion step 17), traced through
// the whole round on a standing body, owned the way PlaceLife owns it: taken
// off the stand, dipped, lifted onto the head, emptied into the storage pot and set down. Its drawn world
// path is bounded frame by frame, every hand-over included, and the body's
// limbs and feet are checked while the pick-up clips drive it.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { advance, createRoot, extend } from '@react-three/fiber'
import { beforeAll, describe, expect, it } from 'vitest'
import { balance, VILLAGER_MOTION } from '../../config/balance'
import { applyFigurePose, type FigureLimbs } from '../../render/figurePose'
import { copyPoseExtras, FILL_DOWN, FILL_UP, fillDip, fillPose, fillSquat, REST_POSE, WORK_LEAN_MAX, type FigurePose } from '../../render/gesture'
import { FIGURE_LIMBS } from '../../render/figures'
import { pickClipTime, pickDepth, pickPhase } from '../../render/pickUp'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import type { AdultCarry } from './adultWork'
import { turnToward } from './animalSpots'
import { fillHandReach, fillJarPoint, JAR_HEIGHT } from './fillJar'
import { FrameFirst } from './frameFirst'
import { steadiedLoad } from './headLoads'
import { jarLiftShare, LIFT_SETTLE, placeLiftedJar, stepJarLift, type JarRest } from './jarLift'
import { Figure } from './placeFigure'
import { FigureLookContext, HEAD_CARRY_POSE, type FigureLook, type FigureWork } from './placeFigureContext'
import { handJarTo, jarGripPoint, jarRimPoint, newJarHandOver, pourPoints, setDownPoint, stepWaterJar, type JarPlace } from './waterJar'
import {
  aimFromShoulder, PLACE_DOWN, PLACE_RELEASE, placePose, POUR_EMPTY, POUR_OVER, POUR_RIGHTING, POUR_STREAM, POUR_TIPPED, pourPose, potWater, SPARE_JAR_LOCAL, standToWorld, TAKE_GRAB, TAKE_REACHED, TAKE_RETURN,
  takePose, toFigureFrame,
} from './waterStand'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const FPS = 60
const PALETTE = ['#3a5a8a', '#8a4a2a', '#c2b090']
const REST: JarRest = {
  position: new THREE.Vector3(0, JAR_HEIGHT / 2, 0),
  quaternion: new THREE.Quaternion(),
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
  ['pour', balance.waterJarPourSeconds],
  ['place', balance.waterJarPlaceSeconds],
  ['rest', 0.8],
] as const
type Act = (typeof ACTS)[number][0]
const TOTAL = ACTS.reduce((t, [, s]) => t + s, 0)
function actAt(t: number): { act: Act; p: number } {
  let at = t % TOTAL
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
  /** The share of its water the jar is drawn with; null while it is drawn empty. */
  level: Array<number | null>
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
  /** Which way he faces. */
  yaw: number[]
  /** The middle of the storage pot's mouth. */
  pot: THREE.Vector3
  /** The free hand's own miss of the jar's foot (m), where it holds it. */
  under: Array<number | null>
}

/** `stopAt`: the errand is dropped at this second, whatever the act;
 *  `rounds`: the errand run that often, back to back. */
async function round(body: 'gltf' | 'primitive', stopAt = Infinity, rounds = 1): Promise<Trace> {
  const gltf = body === 'gltf'
  const look: FigureLook | null = gltf ? { peopleId: 'bambara', drivers: { coldness: 0, harmattan: 0, karif: 0 }, year: 1890, palette: PALETTE, radial: 16, villager: asset } : null
  const stand = new THREE.Group()
  const home = new THREE.Group()
  const scene = new THREE.Group()
  scene.add(stand, home)
  const jar = new THREE.Group()
  const mouth = new THREE.Object3D()
  mouth.position.y = JAR_HEIGHT / 2
  // its two looks, as PlaceLife draws them: the empty hollow, or the water in it
  const hollow = new THREE.Object3D()
  const water = new THREE.Object3D()
  water.visible = false
  jar.add(mouth, hollow, water)
  home.add(jar)
  const mounts: { head: THREE.Object3D | null; hand: THREE.Object3D | null; right: THREE.Object3D | null } = { head: null, hand: null, right: null }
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
  let goalRight: THREE.Vector3 | null = null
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
      const pouring = act === 'pour' ? p : null
      const placing = act === 'place' ? p : null
      // turned to the pot for the pour, to the plank again after it (PlaceLife's faceTo)
      const pot = potWater(at, { x: me.x, z: me.z })
      const faces = pouring !== null ? Math.atan2(pot.x - me.x, pot.z - me.z) : Math.atan2(at.x - me.x, at.z - me.z)
      me.yaw = turnToward(me.yaw, faces, VILLAGER_MOTION.spotTurnRate * dt)
      const carry: AdultCarry =
        act === 'hang' || act === 'fill' || (pouring !== null && pouring >= POUR_EMPTY) || (placing !== null && placing < PLACE_RELEASE) || (taking !== null && taking >= TAKE_GRAB) ? 'emptyJar'
          : act === 'full' || pouring !== null ? 'fullJar' : 'none'
      lift.seconds = stepJarLift(lift.seconds, carry, lift.carry, dt)
      lift.carry = carry
      share.current = jarLiftShare(lift.seconds)
      const held = carry !== 'none'
      const holder = jar.parent
      const was = jar.getWorldPosition(new THREE.Vector3())
      const wasTurned = jar.getWorldQuaternion(new THREE.Quaternion()).normalize()
      const wasSized = jar.getWorldScale(new THREE.Vector3())
      place = stepWaterJar({ jar, home, hollow, water }, state, held ? { villager: 0, handMount: mounts.hand, headMount: mounts.head, carry, filling, pouring, placing } : null, dt)
      if (jar.parent !== holder) swaps.push({ act, place, by: jar.getWorldPosition(new THREE.Vector3()).distanceTo(was), turn: jar.getWorldQuaternion(new THREE.Quaternion()).normalize().angleTo(wasTurned), scale: jar.getWorldScale(new THREE.Vector3()).distanceTo(wasSized) })
      if (mounts.head) mounts.head.visible = place === 'crown'
      const w = work.current
      w.pickUp = null
      w.grip = place === 'hand' ? 1 : 0
      const joint = group.current?.getObjectByName('bone-upperArm.L')
      const shoulder = joint ? group.current!.worldToLocal(joint.getWorldPosition(new THREE.Vector3())).toArray() : [FIGURE_LIMBS.shoulderX, FIGURE_LIMBS.shoulderY, 0] as [number, number, number]
      const aim = (q: readonly [number, number, number], from = shoulder) => aimFromShoulder(from, toFigureFrame(me, { x: q[0], y: q[1], z: q[2] }), WORK_LEAN_MAX)
      let shown: FigurePose = carry === 'fullJar' ? HEAD_CARRY_POSE.current : REST_POSE
      if (taking !== null) {
        const grip = jarGripPoint(spare, me.yaw)
        shown = takePose(taking, aim(grip), grip)
        w.pickUp = { kind: 'table', phase: pickPhase(taking, TAKE_REACHED, TAKE_RETURN) }
      } else if (pouring !== null) {
        const { hold, under } = pourPoints(jar, state, pouring)
        const right = group.current?.getObjectByName('bone-upperArm.R')
        const other = right ? group.current!.worldToLocal(right.getWorldPosition(new THREE.Vector3())).toArray() : [-FIGURE_LIMBS.shoulderX, FIGURE_LIMBS.shoulderY, 0] as [number, number, number]
        shown = pourPose(pouring, aim(hold), hold, aim(under, other), under)
        w.pickUp = { kind: 'table', phase: pickPhase(pouring, POUR_TIPPED, POUR_RIGHTING) }
      } else if (placing !== null) {
        const q = place === 'down' ? setDownPoint(jar, me, placing) : jarRimPoint(spare, me)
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
      const second = shown.reach?.at?.right
      goalRight = second && second.weight >= 1 ? new THREE.Vector3(...second.point) : null
      goal = reach && reach.weight >= 1 ? new THREE.Vector3(...reach.point) : null
      const into = pose.current!
      Object.assign(into, { left: { ...shown.left }, right: { ...shown.right }, lean: shown.lean, turn: shown.turn })
      copyPoseExtras(into, shown)
      applyFigurePose(limbs.current, into)
      if (group.current) group.current.rotation.y = me.yaw
      mounts.right = group.current?.getObjectByName('hand-right') ?? null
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
  const out: Trace = { act: [], p: [], place: [], jar: [], jarTurn: [], jarSize: [], level: [], hand: [], goal: [], mouth: [], hips: [], knees: [], ankles: [], elbow: [], swaps, segments: [], jars: [], head: [], slotAt: new THREE.Vector3().copy(spare), pot: new THREE.Vector3().copy(potWater(at, { x: me.x, z: me.z })), under: [], yaw: [] }
  const frames = Math.round(TOTAL * rounds * FPS)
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
    expect(hollow.visible, `${a.act} ${a.p.toFixed(2)}: one look at a time`).toBe(!water.visible)
    out.level.push(water.visible ? water.scale.y : null)
    out.mouth.push(here(mouth))
    out.hand.push(here(mounts.hand!.parent!))
    out.goal.push(goal)
    out.yaw.push(me.yaw)
    out.under.push(goalRight && mounts.right ? here(mounts.right).distanceTo(goalRight) : null)
    out.head.push(new THREE.Euler().setFromQuaternion(mounts.head!.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').toArray().slice(0, 3).map((v) => (v as number).toFixed(2)).join())
    let jars = 0
    scene.traverse((o) => { if (o === jar || /^(stand|carried)-jar-/.test(o.name)) jars++ })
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

describe.each(['gltf', 'primitive'] as const)('one jar round the errand (%s)', (body) => {
  it('never jumps or spins, at a hand-over or between them', async () => {
    const r = await round(body)
    expect(new Set(r.jars)).toEqual(new Set([1]))
    expect(r.place.filter((p, f) => f === 0 || p !== r.place[f - 1])).toEqual(['stand', 'hand', 'crown', 'pour', 'down', 'stand'])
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
      const label = `${r.act[f]} ${r.p[f].toFixed(2)} ${r.place[f]}`
      const d = r.jar[f].distanceTo(r.jar[f - 1])
      if (d > step.by) step = { by: d, at: label }
      const a = r.jarTurn[f].angleTo(r.jarTurn[f - 1])
      if (a > turn.by) turn = { by: a, at: label }
    }
    expect(step.by, step.at).toBeLessThan(STEP_BAR)
    expect(turn.by, turn.at).toBeLessThan(TURN_BAR)
    // released standing in its place on the plank
    const last = r.place.lastIndexOf('down')
    expect(r.jar[last].distanceTo(r.slotAt)).toBeLessThan(0.005)
  }, 60_000)
})

/** How far the second round's jar may differ from the first's (m, rad): he
 *  starts it still easing out of the first (measured 0.005 and 0.004), and a
 *  jump would show far above a frame's own turn of 0.03. */
const ROUND_BAR = 0.01

describe('the round over and over', () => {
  it('starts every round from the same stand, with the one jar and nothing else on it', async () => {
    const r = await round('gltf', Infinity, 2)
    const second = Math.round(TOTAL * FPS)
    expect(new Set(r.jars)).toEqual(new Set([1]))
    expect(r.place[0]).toBe('stand')
    expect(r.place[second]).toBe('stand')
    expect(r.jar[second].distanceTo(r.jar[0])).toBeLessThan(1e-9)
    expect(r.jarTurn[second].angleTo(r.jarTurn[0])).toBeLessThan(1e-6)
    expect(r.jarSize[second].distanceTo(r.jarSize[0])).toBeLessThan(1e-6)
    // empty on the plank at the start of both, full from the dip on, drained over the pot
    expect([r.level[0], r.level[second]]).toEqual([null, null])
    r.act.forEach((a, f) => {
      const label = `${a} ${r.p[f].toFixed(2)}`
      if (a === 'full' || (a === 'fill' && r.p[f] >= 0.5)) expect(r.level[f], label).toBe(1)
      else if (a !== 'pour' || r.p[f] >= POUR_EMPTY) expect(r.level[f], label).toBeNull()
      else if (r.act[f - 1] === 'pour') expect(r.level[f], label).toBeLessThanOrEqual(r.level[f - 1]!)
    })
    for (const from of [0, second]) {
      const poured = r.level.slice(from, from + second).filter((l, k) => r.act[from + k] === 'pour' && l !== null) as number[]
      expect(poured[0]).toBe(1)
      expect(poured[poured.length - 1]).toBeLessThan(0.15)
    }
    // and runs the same way: the jar's path of one is the other's
    for (let f = 0; f < second; f++) {
      expect(r.place[f + second], `frame ${f}`).toBe(r.place[f])
      expect(r.level[f + second] ?? -1, `frame ${f}`).toBeCloseTo(r.level[f] ?? -1, 9)
      expect(r.jar[f + second].distanceTo(r.jar[f]), `place, frame ${f}`).toBeLessThan(ROUND_BAR)
      expect(r.jarTurn[f + second].angleTo(r.jarTurn[f]), `turn, frame ${f}`).toBeLessThan(ROUND_BAR)
      expect(r.jarSize[f + second].distanceTo(r.jarSize[f]), `size, frame ${f}`).toBeLessThan(1e-6)
    }
    // never lost, never made: it is always somewhere it could have come from
    for (let f = 1; f < r.jar.length; f++) expect(r.jar[f].distanceTo(r.jar[f - 1]), `${r.act[f]} ${r.p[f].toFixed(2)}`).toBeLessThan(STEP_BAR)
  }, 60_000)

  it('pours over the storage pot: lip above its mouth, foot clear of it, both hands on the jar', async () => {
    const r = await round('gltf')
    const { height, radius, mouthRadius } = balance.waterStandPot
    let under = 0
    r.act.forEach((a, f) => {
      if (a !== 'pour' && a !== 'place') return
      const label = `${a} ${r.p[f].toFixed(2)}`
      const turned = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(r.jarTurn[f]).add(r.jar[f])
      // the jar's outline, never inside the pot's body
      let lip = turned(0, JAR_HEIGHT / 2, 0)
      for (const [y, rim] of [[JAR_HEIGHT / 2, 0.155], [0, 0.16], [-JAR_HEIGHT / 2, 0.13]]) {
        for (let k = 0; k < 16; k++) {
          const q = turned(Math.cos(k * Math.PI / 8) * rim, y, Math.sin(k * Math.PI / 8) * rim)
          if (y === JAR_HEIGHT / 2 && q.y < lip.y) lip = q
          if (q.y < height) expect(Math.hypot(q.x - r.pot.x, q.z - r.pot.z), `${label} at ${y}`).toBeGreaterThan(radius)
        }
      }
      if (a === 'pour' && r.p[f] >= POUR_STREAM && r.p[f] <= POUR_EMPTY) {
        expect(Math.hypot(lip.x - r.pot.x, lip.z - r.pot.z), label).toBeLessThan(mouthRadius * 0.86)
        expect(lip.y - height, label).toBeGreaterThan(0)
        expect(lip.y - height, label).toBeLessThan(0.4)
      }
      if (r.under[f] !== null) under = Math.max(under, r.under[f]!)
    })
    expect(r.under.some((v) => v !== null)).toBe(true)
    expect(under).toBeLessThan(0.02)
    expect(POUR_OVER).toBeLessThan(POUR_STREAM)
  }, 60_000)
})

describe('the glTF body picks up by its joints', () => {
  it('has the hand on the jar at the grasp, in the dip and through the pour and the set-down', async () => {
    const r = await round('gltf')
    let worst = { by: 0, at: '' }
    r.goal.forEach((g, f) => {
      if (!g || (r.act[f] === 'pour' && r.p[f] < 0.02)) return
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
      // (turning to the pot and back he steps round, and stands again right after)
      const round = Math.abs(r.yaw[f] - r.yaw[Math.max(0, f - Math.round(0.6 * FPS))]) > 1e-6
      r.ankles[f].forEach((a, k) => expect(a.distanceTo(r.ankles[f - 1][k]), `foot ${k}, ${r.act[f]} ${r.p[f].toFixed(2)}`).toBeLessThan(round ? STEP_BAR : 0.004))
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

it('stands unstretched on the plank after a carrier with a stretched figure is gone mid-dip', () => {
  const home = new THREE.Group()
  const hand = new THREE.Group()
  hand.scale.set(1, 0.6, 1)
  const jar = new THREE.Object3D()
  home.add(jar)
  const state = newJarHandOver()
  const prop = { jar, home, hollow: null, water: null }
  handJarTo(jar, hand, state)
  jar.scale.setScalar(1)
  state.held = true
  stepWaterJar(prop, state, null, 0.05)
  expect(jar.parent).toBe(home)
  expect(jar.getWorldScale(new THREE.Vector3()).toArray()).toEqual([1, 1, 1])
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
