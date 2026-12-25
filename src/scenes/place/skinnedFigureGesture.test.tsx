// @vitest-environment node
// A stooped elder who beckons or refuses keeps the trunk the age gives him and
// the face toward the person addressed: neither gesture is a hand contact the
// trunk bends for.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, useRef } from 'react'
import * as THREE from 'three/webgpu'
import { advance, createRoot, extend } from '@react-three/fiber'
import { beforeAll, describe, expect, it } from 'vitest'
import { restGesture, startGesture, type GestureKind, type GestureState } from '../../render/gesture'
import { palmNormal } from '../../render/figureRig'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import type { FigureLook } from './placeFigureContext'
import { SkinnedFigure } from './skinnedFigure'

extend(THREE as unknown as Parameters<typeof extend>[0])
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const PALETTE = ['#3a5a8a', '#8a4a2a', '#c2b090']
let asset: VillagerAsset

beforeAll(async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  asset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
})

interface Frame {
  /** The hips–neck line off the vertical (rad, + forward). */
  trunk: number
  /** The face's pitch (rad, + up) and yaw off the heading. */
  facePitch: number
  faceYaw: number
  /** Joint places in the figure's frame (m). */
  at: Record<string, THREE.Vector3>
  /** The left and right hands' fingers and palm, as directions in that frame. */
  hands: Array<{ fingers: THREE.Vector3; palm: THREE.Vector3 }>
}

/** Every frame of one second of the drawn figure, once the gesture is open. */
async function drawn(kind: GestureKind | null, age: 'elder' | 'adult' = 'elder'): Promise<Frame[]> {
  const look: FigureLook = {
    peopleId: 'maasai',
    drivers: { coldness: 0, harmattan: 0, karif: 0 },
    year: 1890,
    palette: PALETTE,
    radial: 16,
    villager: asset,
  }
  const group = new THREE.Group()
  function Stage() {
    const gesture = useRef<GestureState>(kind ? startGesture(kind) : restGesture())
    return (
      <primitive object={group}>
        <SkinnedFigure look={look} cloth={PALETTE[0]} sex="male" age={age} identityKey="gesture-probe" gesture={gesture} />
      </primitive>
    )
  }
  const root = createRoot({} as HTMLCanvasElement)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  await act(async () => root.render(<Stage />))
  const frames: Frame[] = []
  for (let f = 1; f <= 72; f++) {
    act(() => advance(f / 60))
    if (f < 40) continue
    group.updateMatrixWorld(true)
    const mesh = group.getObjectByName('figure-body') as THREE.SkinnedMesh
    const bone = (n: string) => mesh.skeleton.bones[asset.bones.indexOf(n)]
    const at: Frame['at'] = {}
    for (const n of ['hips', 'neck', 'head', 'upperArm.L', 'hand.L', 'upperArm.R', 'hand.R']) at[n] = group.worldToLocal(bone(n).getWorldPosition(new THREE.Vector3()))
    const line = at.neck.clone().sub(at.hips)
    const face = new THREE.Vector3(0, 0, 1).applyQuaternion(bone('head').getWorldQuaternion(new THREE.Quaternion()))
    const hands = (['L', 'R'] as const).map((s) => {
      const q = bone(`hand.${s}`).getWorldQuaternion(new THREE.Quaternion())
      return { fingers: new THREE.Vector3(0, -1, 0).applyQuaternion(q), palm: palmNormal('gltf', s === 'L' ? 1 : -1).applyQuaternion(q) }
    })
    frames.push({ trunk: Math.atan2(line.z, line.y), facePitch: Math.asin(face.y), faceYaw: Math.atan2(face.x, face.z), at, hands })
  }
  await act(async () => root.unmount())
  return frames
}

const most = (frames: Frame[], read: (f: Frame) => number) => Math.max(...frames.map(read))

describe('a stooped elder calls and refuses upright', () => {
  // the gesture's own lean is 0.09 (beckon) and -0.05 (refuse); measured with
  // the hands counted as contacts: 1.30 and 0.78 against a stand at 0.47
  const LEAN_OVER_STAND = 0.12

  it.each(['beckon', 'refuse'] as const)('%s: the trunk keeps to the stoop and the face to the person addressed', async (kind) => {
    const stand = most(await drawn(null), (f) => f.trunk)
    const frames = await drawn(kind)
    expect(most(frames, (f) => f.trunk)).toBeLessThan(stand + LEAN_OVER_STAND)
    expect(most(frames, (f) => Math.abs(f.facePitch))).toBeLessThan(0.1)
    expect(most(frames, (f) => Math.abs(f.faceYaw))).toBeLessThan(0.1)
  }, 60_000)

  it('the beckoning hand comes in from an outstretched arm and never hangs', async () => {
    const frames = await drawn('beckon')
    const out = frames.map((f) => f.at['hand.L'].z - f.at['upperArm.L'].z)
    expect(Math.max(...out) - Math.min(...out)).toBeGreaterThan(0.08)
    for (const f of frames) expect(f.at['hand.L'].y).toBeGreaterThan(f.at['upperArm.L'].y - 0.15)
    // the open hand scoops from fingers raised to fingers down, without a flip
    const lift = frames.map((f) => f.hands[0].fingers.y)
    expect(Math.max(...lift)).toBeGreaterThan(0.3)
    expect(Math.min(...lift)).toBeLessThan(-0.7)
    for (let i = 1; i < frames.length; i++) expect(frames[i].hands[0].palm.angleTo(frames[i - 1].hands[0].palm)).toBeLessThan(0.3)
  }, 60_000)

  it('the refusing hands both stand above the shoulders, palms to the person refused', async () => {
    for (const f of await drawn('refuse')) {
      for (const s of ['L', 'R']) expect(f.at[`hand.${s}`].y).toBeGreaterThan(f.at[`upperArm.${s}`].y)
      for (const h of f.hands) {
        expect(h.palm.z).toBeGreaterThan(0.8)
        expect(h.fingers.y).toBeGreaterThan(0.8)
      }
    }
  }, 60_000)
})
