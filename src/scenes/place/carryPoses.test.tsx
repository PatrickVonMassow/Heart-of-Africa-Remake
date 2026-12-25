// @vitest-environment node
// The carrying poses (natural-villager-motion step 18): a jar in the hand, a
// load on the head and a shovel on the shoulder, each on the game's own figure
// mounted through react-three-fiber's reconciler and walked frame by frame.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { advance, createRoot, extend, useFrame } from '@react-three/fiber'
import { beforeAll, describe, expect, it } from 'vitest'
import { applyFigurePose, type FigureLimbs } from '../../render/figurePose'
import { REST_POSE, type FigurePose } from '../../render/gesture'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import { FrameFirst } from './frameFirst'
import { intendHeading } from './headingIntent'
import type { FigureLook, FigureWork } from './placeFigureContext'
import { SkinnedFigure } from './skinnedFigure'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const FRAME = 1 / 60
const PACE = 1.0
const JAR = { bottom: 0.16, top: 0.155, height: 0.32 }
type Load = 'none' | 'hat' | 'handJar' | 'headLoad' | 'basket' | 'shovel'
const LOADS = ['handJar', 'headLoad', 'shovel'] as const

let asset: VillagerAsset
beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

/** One drawn frame, every place in the body's frame (figure units, facing +z). */
interface Drawn {
  at: Record<string, THREE.Vector3>
  turn: Record<string, THREE.Quaternion>
  local: Record<string, THREE.Quaternion>
  hands: [THREE.Vector3, THREE.Vector3]
  crown: THREE.Vector3
  crownTurn: THREE.Quaternion
  load: THREE.Vector3
  /** The balls of the feet, in the world. */
  balls: THREE.Vector3[]
  /** The shovel's shaft: where the hand holds it, and its direction. */
  shaft: { at: THREE.Vector3; along: THREE.Vector3 }
}

interface Run {
  /** The load borne at `t` seconds. */
  load: (t: number) => Load
  seconds?: number
  from?: number
  speed?: (t: number) => number
  /** The head load balanced, no hand steadying it. */
  balanced?: boolean
  /** What the hands do besides. */
  work?: (t: number) => Partial<FigureWork>
  /** Turn rate (rad/s). */
  turn?: (t: number) => number
  /** The heading a turn on the spot is bound for, named to the figure as its caller does. */
  bound?: (t: number) => number
  sex?: 'male' | 'female'
  age?: 'adult' | 'elder' | 'child'
  /** Seconds between the frames drawn (default FRAME). */
  dt?: number
}

/** Walk a figure and record its frames from `from` seconds on. */
async function walk(run: Run): Promise<Drawn[]> {
  const DT = run.dt ?? FRAME
  const look: FigureLook = { peopleId: 'swahili', drivers: { coldness: 0, harmattan: 0, karif: 0 }, year: 1890, palette: ['#3a5a8a'], radial: 16, villager: asset }
  const root = new THREE.Group()
  let t = 0
  function Stage() {
    const poseRef = useRef<FigurePose | null>({ ...REST_POSE })
    const limbs = useRef<FigureLimbs | null>(null)
    const work = useRef<FigureWork>({ dig: false, tool: false })
    const jar = useRef<THREE.Mesh>(null)
    const hat = useRef<THREE.Group>(null)
    const step = () => {
      const now = run.load(t)
      root.rotation.y += (run.turn?.(t) ?? 0) * DT
      if (run.bound) intendHeading(root, run.bound(t), false)
      const v = (run.speed?.(t) ?? PACE) * DT
      root.position.x += Math.sin(root.rotation.y) * v
      root.position.z += Math.cos(root.rotation.y) * v
      work.current.tool = now === 'shovel'
      work.current.grip = now === 'handJar' ? 1 : 0
      Object.assign(work.current, { dig: false, pickUp: null }, run.work?.(t))
      if (jar.current) jar.current.visible = now === 'headLoad' || now === 'basket'
      if (hat.current) hat.current.visible = now === 'hat'
      applyFigurePose(limbs.current, poseRef.current!)
    }
    useFrame(() => applyFigurePose(limbs.current, poseRef.current!))
    return (
      <primitive object={root}>
        <FrameFirst frame={step} />
        <SkinnedFigure
          look={look}
          cloth="#3a5a8a"
          sex={run.sex ?? 'male'}
          age={run.age ?? 'adult'}
          build={0}
          identityKey="carry"
          pose={poseRef}
          limbs={limbs}
          work={work}
          headSteady={run.balanced ? null : JAR}
          headProp={
            <>
              <mesh ref={jar} name="test-load" visible={false} />
              <group ref={hat} visible={false} userData={{ headwear: true }} />
            </>
          }
        />
      </primitive>
    )
  }
  const r3f = createRoot({} as HTMLCanvasElement)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await r3f.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  await act(async () => r3f.render(<Stage />))
  const mesh = root.getObjectByName('figure-body') as THREE.SkinnedMesh
  const bones = mesh.skeleton.bones
  const out: Drawn[] = []
  const steps = Math.round((run.seconds ?? 4) / DT)
  for (let k = 1; k <= steps; k++) {
    t = k * DT
    act(() => advance(t))
    if (t < (run.from ?? 1.5)) continue
    root.updateMatrixWorld(true)
    const inv = root.getWorldQuaternion(new THREE.Quaternion()).invert()
    const at = (o: THREE.Object3D) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
    const turnOf = (o: THREE.Object3D) => inv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion())).normalize()
    const name = (b: THREE.Object3D) => b.name.replace(/^bone-/, '')
    const find = (n: string) => root.getObjectByName(n)!
    out.push({
      at: Object.fromEntries(bones.map((b) => [name(b), at(b)])),
      turn: Object.fromEntries(bones.map((b) => [name(b), turnOf(b)])),
      local: Object.fromEntries(bones.map((b) => [name(b), b.quaternion.clone()])),
      hands: [at(find('hand-left')), at(find('hand-right'))],
      balls: ['L', 'R'].map((s) => find(`bone-toe.${s}`).getWorldPosition(new THREE.Vector3())),
      crown: at(find('figure-crown')),
      crownTurn: turnOf(find('figure-crown')),
      load: at(find('test-load')),
      shaft: { at: at(find('shovel')), along: new THREE.Vector3(0, 1, 0).applyQuaternion(turnOf(find('shovel'))) },
    })
  }
  await act(async () => r3f.unmount())
  return out
}

const range = (xs: number[]) => Math.max(...xs) - Math.min(...xs)
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
/** How far (rad) a turn's own up tips forward and to the figure's right. */
const tip = (q: THREE.Quaternion) => {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
  return { fore: Math.atan2(up.z, up.y), right: -Math.atan2(up.x, up.y) }
}
/** The hand's way fore and aft of its own shoulder. */
const swing = (frames: Drawn[], i: 0 | 1) => range(frames.map((f) => f.hands[i].z - f.at[`upperArm.${i === 0 ? 'L' : 'R'}`].z))

/** How far (rad) the chest turns and tips to and fro. */
const chestSwing = (frames: Drawn[]) => {
  const e = frames.map((f) => new THREE.Euler().setFromQuaternion(f.turn.chest, 'YXZ'))
  return Math.hypot(range(e.map((x) => x.x)), range(e.map((x) => x.y)), range(e.map((x) => x.z)))
}
/** Whether the ball of foot `i` rests on the ground, at its lowest over `frames`. */
const onGround = (frames: Drawn[], i: number) => {
  const low = Math.min(...frames.map((f) => f.balls[i].y)) + 0.003
  return (f: Drawn) => f.balls[i].y <= low
}
/** The farthest the ball of a foot gets over the ground from where it came down. */
const creep = (frames: Drawn[]) => {
  let [worst, stood] = [0, 0]
  for (const i of [0, 1]) {
    const stands = onGround(frames, i)
    let from: THREE.Vector3 | null = null
    for (const f of frames) {
      if (!stands(f)) { from = null; continue }
      const { balls } = f
      from ??= balls[i]
      stood++
      worst = Math.max(worst, Math.hypot(balls[i].x - from.x, balls[i].z - from.z))
    }
  }
  return { worst, stood }
}
/** The biggest turn (rad) any joint takes, and way (figure units) the pelvis goes, in one frame. */
const jump = (frames: Drawn[]) => {
  let turn = 0
  let pelvis = 0
  frames.slice(1).forEach((f, k) => {
    for (const n of Object.keys(f.local)) if (!/^(skirt|col)/i.test(n)) turn = Math.max(turn, f.local[n].angleTo(frames[k].local[n]))
    pelvis = Math.max(pelvis, f.at.hips.distanceTo(frames[k].at.hips))
  })
  return { turn, pelvis }
}
const steady = (load: Load, more: Partial<Run> = {}) => walk({ load: () => load, balanced: load === 'basket' || load === 'hat', ...more })
/** One after the other: `advance` steps every mounted root. */
const each = async (loads: Load[], more: Partial<Run> = {}) => {
  const out: Drawn[][] = []
  for (const l of loads) out.push(await steady(l, more))
  return out
}

describe('the carrying poses on the walking figure (natural-villager-motion step 18)', () => {
  it('each load bears down its own way, the unloaded walk and a hat leaving the body as it was', async () => {
    const [none, hat, jar, head, shovel] = await each(['none', 'hat', 'handJar', 'headLoad', 'shovel'])
    none.forEach((f, k) => {
      expect(f.crown.distanceTo(hat[k].crown)).toBeLessThan(0.002)
      for (const n of Object.keys(f.at)) expect(f.at[n].distanceTo(hat[k].at[n]), n).toBeLessThan(0.002)
    })
    const lean = (f: Drawn[]) => ({ fore: mean(f.map((x) => tip(x.turn.chest).fore)), right: mean(f.map((x) => tip(x.turn.chest).right)) })
    const [n, j, h, s] = [none, jar, head, shovel].map(lean)
    // away from the jar in the left hand; away from the shovel on the right shoulder, and into its weight; upright under the head load
    expect(j.right - n.right).toBeGreaterThan(0.06)
    expect(s.right - n.right).toBeLessThan(-0.04)
    expect(s.fore - n.fore).toBeGreaterThan(0.03)
    expect(h.fore).toBeLessThan(n.fore - 0.02)
    // restrained: none tips further than about 7 degrees off the unloaded walk
    for (const l of [j, h, s]) expect(Math.hypot(l.fore - n.fore, l.right - n.right)).toBeLessThan(0.12)
  })

  it('the free arm keeps its swing, the jar\'s arm hangs near plumb', async () => {
    const none = await steady('none')
    const free = { handJar: [1], headLoad: [1], basket: [0, 1], shovel: [0] } as const
    for (const l of ['handJar', 'headLoad', 'basket', 'shovel'] as const) {
      const f = await steady(l)
      for (const i of free[l]) expect(swing(f, i), `${l}, arm ${i}`).toBeGreaterThan(0.9 * swing(none, i))
      if (l !== 'handJar') continue
      expect(swing(f, 0)).toBeLessThan(0.35 * swing(none, 0))
      for (const x of f) {
        const down = x.hands[0].clone().sub(x.at['upperArm.L']).normalize()
        expect(down.angleTo(new THREE.Vector3(0, -1, 0))).toBeLessThan(0.3)
        // slightly bent, never locked straight
        const elbow = x.at['upperArm.L'].clone().sub(x.at['forearm.L']).angleTo(x.at['hand.L'].clone().sub(x.at['forearm.L']))
        expect(Math.PI - elbow).toBeGreaterThan(0.08)
        expect(Math.PI - elbow).toBeLessThan(0.5)
      }
    }
  })

  it('a head load rides calmer than a bare head, on every person and pace, and stays on the crown', async () => {
    for (const who of [{}, { sex: 'female' }, { age: 'elder' }, { sex: 'female', age: 'child' }] as Partial<Run>[]) {
      for (const pace of [0.7, 1.0, 1.4]) {
        const where = `${JSON.stringify(who)} at ${pace}`
        const [bare, head] = await each(['none', 'headLoad'], { ...who, speed: () => pace })
        // (up and down less is kept back: a pelvis held low walks in a crouch)
        for (const [axis, kept] of [['x', 0.75], ['y', who.age === 'elder' ? 0.92 : 0.83]] as const) expect(range(head.map((f) => f.crown[axis])), `${where}, ${axis}`).toBeLessThan(kept * range(bare.map((f) => f.crown[axis])))
        // the pelvis and the chest themselves, not the head making up for them
        for (const axis of ['x', 'y'] as const) expect(range(head.map((f) => f.at.hips[axis])), `${where}, pelvis ${axis}`).toBeLessThan(0.85 * range(bare.map((f) => f.at.hips[axis])))
        expect(chestSwing(head), `${where}, chest`).toBeLessThan(0.7 * chestSwing(bare))
        for (const f of head) {
          expect(f.load.distanceTo(f.crown), where).toBeLessThan(1e-6)
          expect(new THREE.Vector3(0, 1, 0).applyQuaternion(f.crownTurn).angleTo(new THREE.Vector3(0, 1, 0)), where).toBeLessThan(0.1)
        }
      }
    }
  }, 60000)

  it('a standing porter keeps the crown level through the idle and a turn on the spot', async () => {
    const rate = 1.5
    const [from, to] = [6, 6 + 1.6 / rate]
    const crown = async (l: Load) => {
      const f = await steady(l, { seconds: 15, speed: () => 0, turn: (t) => (t > from && t < to ? rate : 0), bound: (t) => (t > from - 0.5 ? 1.6 : 0) })
      return Math.max(...f.map((x) => new THREE.Vector3(0, 1, 0).applyQuaternion(x.crownTurn).angleTo(new THREE.Vector3(0, 1, 0))))
    }
    const [bare, head] = [await crown('none'), await crown('headLoad')]
    expect(head, `bare head ${bare.toFixed(3)}`).toBeLessThan(0.05)
  }, 60000)

  it('a porter does not walk in a crouch: the standing knee bends little more than unloaded', async () => {
    for (const who of [{}, { sex: 'female' }, { age: 'elder' }] as Partial<Run>[]) {
      for (const pace of [0.7, 1.0, 1.4]) {
        const [bare, head] = await each(['none', 'headLoad'], { ...who, speed: () => pace })
        /** The bend (rad) of the knee over a foot on the ground, its median over the walk. */
        const bend = (f: Drawn[]) => {
          const bends = [0, 1].flatMap((i) => {
            const s = i === 0 ? 'L' : 'R'
            return f.filter(onGround(f, i)).map((x) => {
              const k = x.at[`shin.${s}`]
              return Math.PI - x.at[`thigh.${s}`].clone().sub(k).angleTo(x.at[`foot.${s}`].clone().sub(k))
            })
          }).sort((a, b) => a - b)
          // most frames have a foot on the ground to read
          const [left, right] = [onGround(f, 0), onGround(f, 1)]
          expect(f.filter((x) => left(x) || right(x)).length).toBeGreaterThan(f.length / 2)
          return bends[bends.length >> 1]
        }
        // measured: 0.18 to 0.28 as built, 0.34 to 0.51 with the crouching rise of 0.4
        expect(bend(head) - bend(bare), `${JSON.stringify(who)} at ${pace}: ${bend(head).toFixed(3)} against ${bend(bare).toFixed(3)}`).toBeLessThan(0.3)
      }
    }
  }, 60000)

  it.each(['male', 'female'] as const)('the steadying hand of a %s holds the load through strides, turns and changes of pace', async (sex) => {
    const f = await steady('headLoad', { sex, seconds: 7, speed: (t) => (t < 3 ? 1.0 : t < 4 ? 1.4 : t < 5.5 ? 0.6 : 0), turn: (t) => (t > 2 && t < 5 ? 0.9 * Math.sin(t * 3) : 0) })
    const grips = f.map((x) => {
      const hand = x.at['hand.L'].clone().sub(x.crown).applyQuaternion(x.crownTurn.clone().invert())
      return { out: Math.hypot(hand.x, hand.z), up: hand.y }
    })
    // the wrist beside the wall, its hand on it, at a height of the load
    for (const g of grips) {
      expect(g.up).toBeGreaterThan(-0.12)
      expect(g.up).toBeLessThan(JAR.height)
    }
    expect(range(grips.map((g) => g.out))).toBeLessThan(0.03)
    const hold = f.map((x) => {
      const hand = x.hands[0].clone().sub(x.crown).applyQuaternion(x.crownTurn.clone().invert())
      return { out: Math.hypot(hand.x, hand.z), up: hand.y }
    })
    // the palm on the wall: at its radius, between its foot and its rim
    for (const h of hold) {
      expect(Math.abs(h.out - JAR.bottom)).toBeLessThan(0.03)
      expect(h.up).toBeGreaterThan(0)
      expect(h.up).toBeLessThan(JAR.height)
    }
  })

  it('the shovel stays in the hand and on the shoulder through strides, turns and changes of pace', async () => {
    const f = await steady('shovel', { seconds: 7, speed: (t) => (t < 3 ? 1.0 : t < 4 ? 1.4 : t < 5.5 ? 0.6 : 0), turn: (t) => (t > 2 && t < 5 ? 0.9 * Math.sin(t * 3) : 0) })
    /** How far a place lies off the shaft's line. */
    const off = (x: Drawn, p: THREE.Vector3) => p.clone().sub(x.shaft.at).cross(x.shaft.along).length()
    const [grip, shoulder, head] = [f.map((x) => off(x, x.hands[1])), f.map((x) => off(x, x.at['upperArm.R'])), f.map((x) => off(x, x.at.head))]
    // the grip and the shoulder's rest are rigid: neither the turns nor the pace move them
    for (const v of [grip, shoulder]) expect(range(v)).toBeLessThan(0.002)
    expect(Math.max(...grip)).toBeLessThan(0.05)
    // and along the shaft: the hand at its own place on it, not beyond an end
    const along = f.map((x) => x.hands[1].clone().sub(x.shaft.at).dot(x.shaft.along))
    expect(range(along)).toBeLessThan(0.002)
    expect(Math.max(...along.map(Math.abs))).toBeLessThan(0.08)
    expect(Math.max(...shoulder)).toBeLessThan(0.08)
    // the shaft passes beside the head, never through it
    expect(Math.min(...head)).toBeGreaterThan(0.12)
  }, 60000)

  it('no limb changes its length and nothing snaps as a load is taken, borne and put down again, walking or standing', async () => {
    const walking = await steady('none', { seconds: 6 })
    const standing = await steady('none', { seconds: 6, speed: () => 0 })
    for (const pace of [1.0, 0]) for (const l of LOADS) {
      // (a joint's quickest turn is judged by the walk's; the feet by the same pace unloaded)
      const bare = pace ? walking : standing
      // taken, put down before it is wholly borne, taken again, carried, put down
      const on = (t: number) => (t > 2 && t < 2.15) || (t > 2.6 && t < 4.2)
      const f = await walk({ load: (t) => (on(t) ? l : 'none'), seconds: 6, speed: () => pace })
      const where = `${l} at ${pace}`
      const [now, was] = [jump(f), jump(walking)]
      expect(now.turn, where).toBeLessThan(Math.max(0.25, was.turn * 1.25))
      expect(now.pelvis, where).toBeLessThan(was.pelvis * 1.25 + 0.002)
      expect(creep(f).stood, where).toBeGreaterThan(60)
      expect(creep(f).worst, where).toBeLessThan(creep(bare).worst + 0.002)
      for (const s of ['L', 'R']) for (const [a, b] of [['upperArm', 'forearm'], ['forearm', 'hand'], ['thigh', 'shin'], ['shin', 'foot']])
        expect(range(f.map((x) => x.at[`${a}.${s}`].distanceTo(x.at[`${b}.${s}`]))), `${where}, ${a}.${s}`).toBeLessThan(1e-5)
      // put down for good, the body walks as if it had carried nothing
      const last = (x: Drawn[]) => mean(x.slice(-60).map((y) => tip(y.turn.chest).right))
      expect(Math.abs(last(f) - (pace ? last(bare) : 0)), where).toBeLessThan(0.02)
    }
  }, 60000)

  it('the trailing leg is not thrown up behind on long frames', async () => {
    const back = async (dt: number, v: number) => {
      const frames = await walk({ load: () => 'shovel', dt, seconds: 12, speed: () => v })
      return Math.max(...frames.flatMap((d) => (['L', 'R'] as const).map((s) => {
        const a = d.at[`thigh.${s}`], b = d.at[`shin.${s}`]
        return (Math.atan2(a.z - b.z, a.y - b.y) * 180) / Math.PI
      })))
    }
    // 0.1 s is the longest frame the game steps; at 60 fps a brisk walk swings
    // the thigh about 40 degrees back
    const out: string[] = []
    for (const v of [1, 1.25, 1.6]) for (const dt of [FRAME, 0.05, 0.1]) out.push(`${v} ${dt.toFixed(3)} ${(await back(dt, v)).toFixed(1)}`)
    for (const row of out) expect(Number(row.split(' ')[2]), out.join(' | ')).toBeLessThan(50)
  }, 120000)

  it('a dig or a pick-up begun and ended under a load snaps nothing', async () => {
    const during = (t: number) => t > 2 && t < 3.5
    const works: Record<string, (t: number) => Partial<FigureWork>> = {
      dig: (t) => ({ dig: during(t) }),
      pickUp: (t) => (during(t) ? { pickUp: { kind: 'table', phase: (t - 2) / 1.5 } } : {}),
    }
    for (const [what, work] of Object.entries(works)) {
      const still = { seconds: 6, speed: () => 0, work }
      const bare = await steady('none', still)
      const alone = jump(bare)
      const lowest = (x: Drawn[]) => Math.min(...x.flatMap((y) => y.hands.map((h) => h.y)))
      /** Each hand's farthest way, during the work, from where it hung as the work began. */
      const reached = (x: Drawn[]) => {
        const [a, b] = [2, 3.5].map((s) => Math.round((s - 1.5) / FRAME))
        return [0, 1].map((i) => x.slice(a, b).map((y) => y.hands[i].clone().sub(x[a].hands[i])).reduce((p, q) => (q.length() > p.length() ? q : p)))
      }
      const folded = (x: Drawn[]) => Math.max(...x.map((y) => tip(y.turn.chest).fore)) - tip(x[0].turn.chest).fore
      for (const l of LOADS) {
        // (an errand adult bears one thing: the jar on the head or the shovel)
        if (what === 'dig' && l === 'headLoad') continue
        const f = await steady(l, still)
        const now = jump(f)
        // the work is done, not suppressed by the load
        // (the left hand works; under a head load it stays at the load, and the right one is free)
        const working = l === 'headLoad' ? 1 : 0
        const [way, bareWay] = [reached(f)[working], reached(bare)[working]]
        const share = way.length() / bareWay.length()
        // (the same way in every frame the bare hand is well on it, from a hand that hangs a little
        // elsewhere under a load: 0.57 rad at most, the dig under the hand jar)
        const [a, b] = [2, 3.5].map((s) => Math.round((s - 1.5) / FRAME))
        let [most, held] = [0, 0]
        for (let k = a; k < b; k++) {
          const [w, bw] = [f, bare].map((x) => x[k].hands[working].clone().sub(x[a].hands[working]))
          if (bw.length() < bareWay.length() / 2) continue
          held++
          most = Math.max(most, w.angleTo(bw))
        }
        expect(held, `${what} under ${l}: frames compared`).toBeGreaterThan(20)
        expect(most, `${what} under ${l}: the working hand's direction on the way`).toBeLessThan(0.65)
        expect(share, `${what} under ${l}: the working hand's way`).toBeGreaterThan(0.85)
        expect(share, `${what} under ${l}: the working hand's way`).toBeLessThan(1.15)
        if (l === 'headLoad') expect(range(f.map((x) => x.hands[0].distanceTo(x.load))), `${what}: the steadying hand at the load`).toBeLessThan(0.02)
        expect(Math.abs(lowest(f) - lowest(bare)), `${what} under ${l}`).toBeLessThan(0.08)
        expect(folded(f), `${what} under ${l}`).toBeGreaterThan(0.8 * folded(bare))
        expect(folded(f), `${what} under ${l}`).toBeLessThan(1.3 * folded(bare))
        expect(now.turn, `${what} under ${l}`).toBeLessThan(Math.max(0.25, alone.turn * 1.25))
        expect(now.pelvis, `${what} under ${l}`).toBeLessThan(alone.pelvis * 1.25 + 0.002)
      }
    }
  }, 60000)

  it('a head load taken or dropped in mid-curve rolls the trunk over by degrees', async () => {
    const curve = { seconds: 5, turn: (t: number) => (t > 1 ? 1.2 : 0) }
    const step = (f: Drawn[]) => Math.max(...f.slice(1).map((x, k) => Math.abs(tip(x.turn.chest).right - tip(f[k].turn.chest).right)))
    const bare = await steady('none', curve)
    const f = await walk({ ...curve, load: (t) => (t > 2.5 && t < 3.5 ? 'headLoad' : 'none') })
    expect(step(f)).toBeLessThan(step(bare) + 0.01)
    // the load does take from the roll, and gives it back
    // (the curve's own share of the roll: half the difference to the same walk curving the other way)
    const other = { ...curve, turn: (t: number) => -curve.turn(t) }
    const bareOther = await steady('none', other)
    const fOther = await walk({ ...other, load: (t) => (t > 2.5 && t < 3.5 ? 'headLoad' : 'none') })
    const roll = (x: Drawn[], y: Drawn[], from: number, to: number) => {
      const [a, b] = [from, to].map((t) => Math.round((t - 1.5) / FRAME))
      return mean(x.slice(a, b).map((d, k) => (tip(d.turn.chest).right - tip(y[a + k].turn.chest).right) / 2))
    }
    const share = ([[1.9, 2.4], [2.9, 3.5], [4.2, 5]] as const).map(([a, b]) => roll(f, fOther, a, b) / roll(bare, bareOther, a, b))
    // (yaw rising is a left turn: into it, the trunk rolls to the left)
    expect(roll(bare, bareOther, 1.9, 5)).toBeLessThan(-0.04)
    expect(share[0]).toBeCloseTo(1, 2)
    expect(share[1]).toBeGreaterThan(0.4)
    expect(share[1]).toBeLessThan(0.6)
    expect(share[2]).toBeCloseTo(1, 2)
  }, 60000)
})
