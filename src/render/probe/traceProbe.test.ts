// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { it } from 'vitest'
import { parseVillager, type VillagerAsset } from '../villagerAsset'
import { clipGaitPose, newClipGait, stepClipGait } from '../villagerClipPose'
import { gltfPerson } from '../villagerFigureBody'
import { contactPoints, forwardKinematics, newPose, newWorld } from '../villagerRig'

it('trace', async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  const asset: VillagerAsset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
  const n = asset.bones.length
  const yawRate = Number(process.env.YR ?? 3.5), perLeg = Number(process.env.PL ?? 1.4), hz = Number(process.env.HZ ?? 30)
  const f = gltfPerson(asset, (process.env.SEX ?? 'male') as 'male', (process.env.AGE ?? 'elder') as 'elder', 0).frame
  const speed = perLeg * f.legScale * f.scale
  const dt = 1 / hz
  const g = newClipGait(); const pose = newPose(n); const world = newWorld(n)
  let x = 0, z = 0, yaw = 0
  const k0 = Number(process.env.K0 ?? 85), k1 = Number(process.env.K1 ?? 100)
  const side = process.env.SIDE === 'L' ? 0 : 1
  const s = side ? 'R' : 'L'
  const thigh = asset.bones.indexOf(`thigh.${s}`)
  const rows: string[] = []
  for (let k = 0; k <= k1; k++) {
    yaw += yawRate * dt; x += Math.sin(yaw) * speed * dt; z += Math.cos(yaw) * speed * dt
    stepClipGait(g, asset, f, speed * dt, speed)
    clipGaitPose(g, asset, f, speed, { x, z, yaw, unit: 1 }, pose)
    forwardKinematics(asset, f.rest0, pose, world)
    const c = contactPoints(asset, world, f.legScale)[s]
    if (k < k0) continue
    const h = g.held[side]
    const hp = world.p[thigh]
    const hx = x + (hp.x * Math.cos(yaw) + hp.z * Math.sin(yaw)) * f.scale, hzz = z + (-hp.x * Math.sin(yaw) + hp.z * Math.cos(yaw)) * f.scale
    const dist = h.tip ? Math.hypot(h.tip.x - hx, h.tip.z - hzz).toFixed(3) : '-'
    rows.push(`k=${k} ph=${g.phase.toFixed(3)} held=${(['heel','ball','tip'] as const).filter(q=>h[q]).join('+')||'-'} ys=${(['heel','ball','tip'] as const).map(q=>c[q].y.toFixed(3)).join('/')} hipY=${hp.y.toFixed(3)} hipToTipXZ=${dist} keep=${g.headingKeep[side].toFixed(2)} lift=${g.lift[side].on}>${g.lift[side].to} ${g.lift[side].left.toFixed(2)} toes=${g.lift[side].toes.toFixed(2)} planted=${g.planted[side]}`)
  }
  console.log(rows.join('\n'))
}, 600000)
