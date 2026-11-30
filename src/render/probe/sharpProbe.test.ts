// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { it } from 'vitest'
import { AGE_GROUPS, SEXES } from '../../systems/appearance'
import { parseVillager, type VillagerAsset } from '../villagerAsset'
import { clipGaitPose, newClipGait, stepClipGait } from '../villagerClipPose'
import { gltfPerson } from '../villagerFigureBody'
import { contactPoints, forwardKinematics, newPose, newWorld } from '../villagerRig'

it('probe', async () => {
  const buf = readFileSync(resolve(__dirname, '../../../public/models/villager.glb'))
  const asset: VillagerAsset = await parseVillager(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
  const n = asset.bones.length
  const rows: string[] = []
  for (const yawRate of (process.env.YRS ?? '3.5,-3.5').split(',').map(Number)) for (const sex of SEXES) for (const age of AGE_GROUPS) {
    const f = gltfPerson(asset, sex, age, 0).frame
    for (const perLeg of [1.0, 1.4]) {
      const speed = perLeg * f.legScale * f.scale
      for (const hz of [30, 60, 144]) {
        const dt = 1 / hz
        const g = newClipGait(); const pose = newPose(n); const world = newWorld(n)
        let x = 0, z = 0, yaw = 0
        let worst = { y: 0, info: '' }
        let fired = 0; const was = [false, false]
        for (let k = 0; k * dt < 4; k++) {
          yaw += yawRate * dt; x += Math.sin(yaw) * speed * dt; z += Math.cos(yaw) * speed * dt
          stepClipGait(g, asset, f, speed * dt, speed)
          clipGaitPose(g, asset, f, speed, { x, z, yaw, unit: 1 }, pose)
          forwardKinematics(asset, f.rest0, pose, world)
          const c = contactPoints(asset, world, f.legScale)
          ;(['L', 'R'] as const).forEach((s, i) => {
            if (g.outreached[i] && !was[i]) fired++
            was[i] = g.outreached[i]
            const h = g.held[i]
            for (const kk of ['heel', 'ball', 'tip'] as const) {
              if (!h[kk]) continue
              const y = c[s][kk].y * f.scale
              if (y > worst.y) worst = { y, info: `k=${k} ph=${g.phase.toFixed(3)} ${s} ${kk} held=${['heel','ball','tip'].filter(q=>h[q as 'heel']).join('+')} keep=${g.headingKeep[i].toFixed(2)} lift.on=${g.lift[i].on} to=${g.lift[i].to} left=${g.lift[i].left.toFixed(2)} ys=${(['heel','ball','tip'] as const).map(q=>c[s][q].y.toFixed(3)).join('/')}` }
            }
          })
        }
        if (worst.y > 0.05 || fired) rows.push(`fired=${fired} ${yawRate} ${sex} ${age} ${perLeg} ${hz}Hz maxY=${worst.y.toFixed(3)} ${worst.info}`)
      }
    }
  }
  console.log(rows.join('\n') || 'none')
}, 600000)
