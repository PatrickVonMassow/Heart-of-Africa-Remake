// @vitest-environment node
// A water carrier with the EMPTY jar in hand who says his water word: the
// gesture comes from workWordGesture, the function PlaceLife's speakWork takes
// it from (an indication from the arm on the target's side, the jar arm's
// blend chosen from what the speaker carries). At the common 0.3 s blend the
// jar arm whipped the jar ~0.08 m in one frame as the gesture rose. Traced on
// the glTF and the primitive body, standing and walking (the glTF gait clip
// swinging the arms into the gesture's start), owned the way PlaceLife owns it
// (the gesture advanced, its pose applied in the owner's frame). Measured in
// the body's own frame, so the walk's travel is not counted but its swing is.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { advance, createRoot, extend, useFrame } from '@react-three/fiber'
import { beforeAll, describe, expect, it } from 'vitest'
import { applyFigurePose, type FigureLimbs } from '../../render/figurePose'
import { advanceGesture, copyPoseExtras, GESTURE_DURATIONS, gesturePose, REST_POSE, restGesture, startGesture, type ArmSide, type FigurePose, type GestureState } from '../../render/gesture'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import { workWordGesture, type AdultCarry, type AdultWorkState } from './adultWork'
import { Figure } from './placeFigure'
import { FigureLookContext, type FigureLook } from './placeFigureContext'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const FPS = 60
const PALETTE = ['#3a5a8a', '#8a4a2a', '#c2b090']
/** The frame the word falls, the carrier walking on. */
const START = 60
/** Through the whole indication and a little past its end. */
const FRAMES = START + Math.ceil(GESTURE_DURATIONS.indicate * FPS) + 20
/** 0.05 m in a 60 fps frame is 3 m/s, a walking arm's swing at most (as in
 *  rackWorkerSteady). The finding measured ~0.074 m at the gesture's start. */
const STEP_BAR = 0.05
/** How much faster the jar may go in the gesture's first three frames than just
 *  before it (m per frame): the hand-over from the clips' arm to the code's
 *  set the hand off at ~0.02 m a frame at once. */
const ONSET_BAR = 0.015
/** Where the water lies, in the speaker's frame: 1.5 m off at 30° to a side,
 *  on the ground. */
const target = (side: ArmSide): [number, number, number] => [(side === 'left' ? 1 : -1) * 0.75, 0, 1.3]
const shoulderOf = (side: ArmSide): [number, number, number] => [(side === 'left' ? 1 : -1) * 0.18, 1.3, 0]

let asset: VillagerAsset
beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

interface Trace {
  /** The jar, in the body's frame. */
  jar: THREE.Vector3[]
  /** The gesturing side's hand anchor, in the body's frame. */
  hand: THREE.Vector3[]
}

async function trace(opts: { body: 'gltf' | 'primitive'; side: ArmSide; walk: boolean; carry?: AdultCarry }): Promise<Trace> {
  const look: FigureLook | null =
    opts.body === 'gltf' ? { peopleId: 'bambara', drivers: { coldness: 0, harmattan: 0, karif: 0 }, year: 1890, palette: PALETTE, radial: 16, villager: asset } : null
  const work = { tasks: [{ carry: opts.carry ?? 'emptyJar' }] } as unknown as AdultWorkState
  const group = new THREE.Group()
  let frame = 0
  const jar: { current: THREE.Object3D | null } = { current: null }
  const gesture: { current: GestureState } = { current: restGesture() }
  function Stage() {
    const pose = useRef<FigurePose | null>({ left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 })
    const limbs = useRef<FigureLimbs | null>(null)
    useFrame((_, dt) => {
      if (opts.walk) group.position.z += 1.1 * dt
      if (frame === START) {
        const { kind, aim } = workWordGesture(work, { speaker: 0 }, target(opts.side), shoulderOf)
        gesture.current = startGesture(kind, aim)
      } else gesture.current = advanceGesture(gesture.current, dt)
      const shown = gesturePose(gesture.current)
      const p = pose.current!
      p.left = shown.left
      p.right = shown.right
      p.lean = shown.lean
      p.turn = shown.turn
      copyPoseExtras(p, shown)
      applyFigurePose(limbs.current, p)
    })
    return (
      <primitive object={group}>
        <FigureLookContext.Provider value={look}>
          <Figure cloth={PALETTE[0]} sex="male" age="adult" pose={pose} limbs={limbs} legs
            handProp={<group ref={(el) => { jar.current = el }} position={[0, -0.12, 0.04]} rotation={[0, 0, 0.12]}><mesh><cylinderGeometry args={[0.155, 0.16, 0.32, 8]} /></mesh></group>} />
        </FigureLookContext.Provider>
      </primitive>
    )
  }
  const root = createRoot({} as HTMLCanvasElement)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  await act(async () => root.render(<Stage />))
  const out: Trace = { jar: [], hand: [] }
  const local = (o: THREE.Object3D) => group.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
  for (frame = 0; frame < FRAMES; frame++) {
    act(() => advance((frame + 1) / FPS))
    group.updateMatrixWorld(true)
    out.jar.push(local(jar.current!))
    const hand = group.getObjectByName(opts.side === 'left' ? 'hand-left' : 'hand-right')
    expect(hand, 'the hand anchor').toBeTruthy()
    out.hand.push(local(hand!))
  }
  await act(async () => root.unmount())
  return out
}

/** Per-frame steps from `from` on. */
const steps = (path: THREE.Vector3[], from: number) => path.slice(from).map((p, k) => p.distanceTo(path[from + k - 1]))

describe('the empty water jar through a gesture start', () => {
  for (const body of ['gltf', 'primitive'] as const) {
    for (const side of ['left', 'right'] as const) {
      for (const walk of [true, false]) {
        it(`${body} body, ${walk ? 'walking' : 'standing'}, indicating with the ${side} arm: the jar stays with the hand`, async () => {
          const t = await trace({ body, side, walk })
          // the gesturing arm did rise (whichever hand it is)
          expect(t.hand[START + 40].distanceTo(t.hand[START - 1])).toBeGreaterThan(0.2)
          // walking, the gait clip swings the arms right into the word
          if (walk && body === 'gltf') expect(Math.min(...steps(t.jar, START - 10).slice(0, 10))).toBeGreaterThan(0.005)
          const s = steps(t.jar, START - 10)
          expect(Math.max(...s)).toBeLessThan(STEP_BAR)
          // and the hand-over into the gesture sets the jar off without a kick
          const before = Math.max(...s.slice(0, 10))
          expect(Math.max(...s.slice(10, 14)) - before).toBeLessThan(ONSET_BAR)
        }, 120_000)
      }
    }
  }

  it('the jar arm rises over the jar blend only while the empty jar is in that hand', () => {
    const at = (carry: AdultCarry, side: ArmSide) =>
      workWordGesture({ tasks: [{ carry }] } as unknown as AdultWorkState, { speaker: 0 }, target(side), shoulderOf).aim.blend
    expect(at('emptyJar', 'left')).toBeGreaterThan(0.3)
    expect(at('emptyJar', 'right')).toBeUndefined()
    expect(at('fullJar', 'left')).toBeUndefined()
    expect(at('none', 'left')).toBeUndefined()
  })
})
