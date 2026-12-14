import { InstancedMesh, Mesh } from 'three/webgpu'
import Info from 'three/src/renderers/common/Info.js'
import { expect, it } from 'vitest'
import { captureDiagnosisWork, recordDiagnosisTerrain } from './diagnosisWork'

it('records live instance submissions and peak queued builds across the sample', () => {
  const info = new Info()
  const original = info.update
  const capture = captureDiagnosisWork(info)
  info.update(new InstancedMesh(undefined, undefined, 7), 12, 7)
  recordDiagnosisTerrain(6, true)
  capture.endFrame()
  info.reset()
  info.update(new Mesh(), 12, 1)
  info.update(new InstancedMesh(undefined, undefined, 3), 12, 3)
  recordDiagnosisTerrain(1, true)
  capture.endFrame()
  capture.stop()
  // Groups describe the last sampled frame; unparented meshes fold into '(unnamed)'.
  expect(capture.read(info.render.drawCalls)).toEqual({ draws: 2, instances: 3, buildBacklog: 6, buildFrames: 2,
    groups: { '(unnamed)': { draws: 2, triangles: 4 + 12 } } })
  expect(info.update).toBe(original)
})
