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
import { VILLAGER_POSE } from '../../config/balance'
import { LEAN_BONES, palmNormal } from '../../render/figureRig'
import { parseVillager, type VillagerAsset } from '../../render/villagerAsset'
import type { FigureLook, FigureWork } from './placeFigureContext'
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
  /** Each spine segment's forward pitch off the vertical (rad), pelvis up. */
  spine: number[]
  /** The hand and forearm orientations of both arms. */
  turns: THREE.Quaternion[]
  /** The hands' live finger shapes, as drawn (morph name to weight). */
  fingers: Record<string, number>
  /** The face's pitch (rad, + up) and yaw off the heading. */
  facePitch: number
  faceYaw: number
  /** Joint places in the figure's frame (m). */
  at: Record<string, THREE.Vector3>
  /** The left and right hands' fingers and palm, as directions in that frame. */
  hands: Array<{ fingers: THREE.Vector3; palm: THREE.Vector3 }>
}

/** The drawn figure's frames, once the gesture is open (`from` 0: from its start). */
async function drawn(kind: GestureKind | null, age: 'elder' | 'adult' = 'elder', { bearing = 0, work, from = 40, until = 72 }: { bearing?: number; work?: FigureWork; from?: number; until?: number } = {}): Promise<Frame[]> {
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
    const hands = useRef<FigureWork>(work ?? { dig: false, tool: false })
    const gesture = useRef<GestureState>(kind ? startGesture(kind, { bearing }) : restGesture())
    return (
      <primitive object={group}>
        <SkinnedFigure look={look} cloth={PALETTE[0]} sex="male" age={age} identityKey="gesture-probe" gesture={gesture} work={hands} />
      </primitive>
    )
  }
  const root = createRoot({} as HTMLCanvasElement)
  const gl = { render() {}, setSize() {}, setPixelRatio() {}, domElement: {} }
  await root.configure({ gl: gl as never, frameloop: 'never', size: { width: 1, height: 1, top: 0, left: 0 } })
  await act(async () => root.render(<Stage />))
  const frames: Frame[] = []
  for (let f = 1; f <= until; f++) {
    act(() => advance(f / 60))
    if (f < from) continue
    group.updateMatrixWorld(true)
    const mesh = group.getObjectByName('figure-body') as THREE.SkinnedMesh
    const bone = (n: string) => mesh.skeleton.bones[asset.bones.indexOf(n)]
    const at: Frame['at'] = {}
    for (const n of ['hips', 'neck', 'head', 'upperArm.L', 'hand.L', 'upperArm.R', 'hand.R']) at[n] = group.worldToLocal(bone(n).getWorldPosition(new THREE.Vector3()))
    const upright = (n: string) => new THREE.Vector3(0, 1, 0).applyQuaternion(bone(n).getWorldQuaternion(new THREE.Quaternion()))
    const spine = LEAN_BONES.map((n) => Math.atan2(upright(n).z, upright(n).y))
    const turns = ['forearm.L', 'hand.L', 'forearm.R', 'hand.R'].map((n) => bone(n).getWorldQuaternion(new THREE.Quaternion()))
    const fingers = Object.fromEntries(Object.entries(mesh.morphTargetDictionary ?? {}).map(([n, i]) => [n, mesh.morphTargetInfluences![i]]))
    const line = at.neck.clone().sub(at.hips)
    const face = new THREE.Vector3(0, 0, 1).applyQuaternion(bone('head').getWorldQuaternion(new THREE.Quaternion()))
    const hands = (['L', 'R'] as const).map((s) => {
      const q = bone(`hand.${s}`).getWorldQuaternion(new THREE.Quaternion())
      return { fingers: new THREE.Vector3(0, -1, 0).applyQuaternion(q), palm: palmNormal('gltf', s === 'L' ? 1 : -1).applyQuaternion(q) }
    })
    frames.push({ trunk: Math.atan2(line.z, line.y), spine, turns, fingers, facePitch: Math.asin(face.y), faceYaw: Math.atan2(face.x, face.z), at, hands })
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
    const still = await drawn(null)
    const frames = await drawn(kind)
    // the whole line and every spine segment under it, forward and backward
    const reads = [(f: Frame) => f.trunk, ...LEAN_BONES.map((_, i) => (f: Frame) => f.spine[i])]
    for (const read of reads) {
      expect(most(frames, read)).toBeLessThan(most(still, read) + LEAN_OVER_STAND)
      expect(-most(frames, (f) => -read(f))).toBeGreaterThan(-most(still, (f) => -read(f)) - LEAN_OVER_STAND)
    }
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
    // the open hand is drawn open, the hanging one softly curled
    for (const f of frames) expect([f.fingers['relax.L'], f.fingers['grip.L'], f.fingers['point.L']]).toEqual([0, 0, 0])
    for (const f of frames) expect(f.fingers['relax.R']).toBeGreaterThan(0.9)
    for (let i = 1; i < frames.length; i++) expect(frames[i].hands[0].palm.angleTo(frames[i - 1].hands[0].palm)).toBeLessThan(0.3)
  }, 60_000)

  it('the refusing hands both stand above the shoulders, palms to the person refused', async () => {
    for (const f of await drawn('refuse')) {
      for (const s of ['L', 'R']) expect(f.at[`hand.${s}`].y).toBeGreaterThan(f.at[`upperArm.${s}`].y)
      for (const side of ['L', 'R']) for (const shape of ['relax', 'grip', 'point']) expect(f.fingers[`${shape}.${side}`]).toBe(0)
      for (const h of f.hands) {
        expect(h.palm.z).toBeGreaterThan(0.8)
        expect(h.fingers.y).toBeGreaterThan(0.8)
      }
    }
  }, 60_000)

  it.each([-1.5, -0.7, 0.7, 1.5])('a refusal at bearing %s shows both palms on that side, as far round as they turn', async (bearing) => {
    const yaw = Math.sign(bearing) * Math.min(Math.abs(bearing), VILLAGER_POSE.refuse.yawMax)
    for (const f of await drawn('refuse', 'elder', { bearing })) for (const h of f.hands) {
      expect(Math.abs(Math.atan2(h.palm.x, h.palm.z) - yaw)).toBeLessThan(0.15)
      expect(Math.hypot(h.palm.x, h.palm.z)).toBeGreaterThan(0.9)
      expect(h.fingers.y).toBeGreaterThan(0.8)
    }
  }, 60_000)

  it.each(['beckon', 'refuse'] as const)('%s: neither hand flips over, wherever the person addressed stands', async (kind) => {
    // measured: at most 0.32 rad in a frame; past 80 deg an unbounded refusal's
    // far hand flipped by up to 3.14
    for (const degrees of [-180, -120, -80, 80, 120, 180]) {
      const frames = await drawn(kind, 'elder', { bearing: (degrees * Math.PI) / 180, from: 2, until: 200 })
      for (let i = 1; i < frames.length; i++) frames[i].turns.forEach((q, k) => expect(q.angleTo(frames[i - 1].turns[k])).toBeLessThan(0.45))
    }
  }, 120_000)

  it('a digging hand keeps its grip: no gesture, no open hand', async () => {
    const frames = await drawn(null, 'adult', { work: { dig: true, tool: true }, from: 100, until: 130 })
    for (const f of frames) for (const s of ['L', 'R']) {
      expect(f.fingers[`grip.${s}`]).toBeGreaterThan(0.9)
      expect(f.fingers[`relax.${s}`]).toBeLessThan(0.1)
    }
  }, 60_000)

  it('a figure carrying its tool keeps the right hand closed on it', async () => {
    const frames = await drawn(null, 'adult', { work: { dig: false, tool: true }, from: 100, until: 130 })
    for (const f of frames) {
      expect(f.fingers['grip.R']).toBeGreaterThan(0.9)
      expect(f.fingers['relax.L']).toBeGreaterThan(0.9)
    }
  }, 60_000)
})
