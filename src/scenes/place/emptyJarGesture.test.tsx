// @vitest-environment node
// A water carrier with the EMPTY jar in hand who says his water word
// (PlaceLife's speakWork: an indication from the arm on the aim's side): at
// the common 0.3 s blend the jar arm whipped the jar ~0.08 m in one frame as
// the gesture began. Traced on the glTF and the primitive body, walking and
// standing, owned the way PlaceLife owns it (the gesture advanced, its pose
// applied in the owner's frame), its per-frame displacement is bounded
// through the whole gesture, rise and settle.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { advance, createRoot, extend, useFrame } from '@react-three/fiber'
import { beforeAll, describe, expect, it } from 'vitest'
import { applyFigurePose, type FigureLimbs } from '../../render/figurePose'
import { advanceGesture, copyPoseExtras, GESTURE_DURATIONS, gesturePose, heldJarBlend, REST_POSE, restGesture, startGesture, type ArmSide, type FigurePose, type GestureState } from '../../render/gesture'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import { Figure } from './placeFigure'
import { FigureLookContext, type FigureLook } from './placeFigureContext'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const FPS = 60
const PALETTE = ['#3a5a8a', '#8a4a2a', '#c2b090']
/** The frame the gesture starts, the carrier walking on. */
const START = 60
/** Through the whole indication and a little past its end. */
const FRAMES = START + Math.ceil(GESTURE_DURATIONS.indicate * FPS) + 20
/** 0.05 m in a 60 fps frame is 3 m/s, a walking arm's swing at most (as in
 *  rackWorkerSteady). The finding measured ~0.074 m at the gesture's start. */
const STEP_BAR = 0.05

let asset: VillagerAsset
beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

async function trace(opts: { body: 'gltf' | 'primitive'; side: ArmSide; walk: boolean }): Promise<THREE.Vector3[]> {
  const look: FigureLook | null =
    opts.body === 'gltf' ? { peopleId: 'bambara', drivers: { coldness: 0, harmattan: 0, karif: 0 }, year: 1890, palette: PALETTE, radial: 16, villager: asset } : null
  const group = new THREE.Group()
  let frame = 0
  const jar: { current: THREE.Object3D | null } = { current: null }
  const gesture: { current: GestureState } = { current: restGesture() }
  function Stage() {
    const pose = useRef<FigurePose | null>({ left: { ...REST_POSE.left }, right: { ...REST_POSE.right }, lean: 0, turn: 0 })
    const limbs = useRef<FigureLimbs | null>(null)
    useFrame((_, dt) => {
      if (opts.walk) group.position.z += 1.1 * dt
      // as PlaceLife's speakWork: the indication from the arm on the aim's side,
      // the jar arm's blend asked for because the empty jar is in hand
      if (frame === START) {
        gesture.current = startGesture('indicate', {
          bearing: opts.side === 'left' ? 0.5 : -0.5, elevation: -0.25, side: opts.side, blend: heldJarBlend(opts.side, true),
        })
      }
      else gesture.current = advanceGesture(gesture.current, dt)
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
  const out: THREE.Vector3[] = []
  for (frame = 0; frame < FRAMES; frame++) {
    act(() => advance((frame + 1) / FPS))
    group.updateMatrixWorld(true)
    out.push(group.worldToLocal(jar.current!.getWorldPosition(new THREE.Vector3())))
  }
  await act(async () => root.unmount())
  return out
}

/** The largest per-frame step of the jar from just before the gesture on. */
const largestStep = (path: THREE.Vector3[]) => Math.max(...path.slice(START - 10).map((p, k) => p.distanceTo(path[START - 11 + k])))

describe('the empty water jar through a gesture start', () => {
  for (const body of ['gltf', 'primitive'] as const) {
    for (const side of ['left', 'right'] as const) {
      for (const walk of [true, false]) {
        it(`${body} body, ${walk ? 'walking' : 'standing'}, indicating with the ${side} arm: the jar stays with the hand`, async () => {
          const path = await trace({ body, side, walk })
          // the gesture did run, and the jar's arm (left) did carry it up
          if (side === 'left') expect(path[START + 40].distanceTo(path[START - 1])).toBeGreaterThan(0.2)
          expect(largestStep(path)).toBeLessThan(STEP_BAR)
        }, 120_000)
      }
    }
  }
})
