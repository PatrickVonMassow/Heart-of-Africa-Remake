import type { BenchRow } from './benchmark'
import { diagnosisBaseline, isDiagnosisBaseline } from './presetDiagnosis'

type SceneReading = Pick<BenchRow, 'config' | 'phase' | 'diagnosisPreset' | 'sceneTriangles' | 'triangles' | 'drawCalls'>

function configuration(row: SceneReading): string {
  return row.diagnosisPreset && isDiagnosisBaseline(row.config)
    ? diagnosisBaseline(row.diagnosisPreset)
    : row.config.replace(/-long$/, '')
}

/** Compare to the first accepted reading of this configuration on this route. */
export function diagnosisSceneMismatch(rows: readonly SceneReading[], reading: SceneReading): string | null {
  const config = configuration(reading)
  const first = rows.find((row) => row.phase === reading.phase && row.diagnosisPreset === reading.diagnosisPreset &&
    configuration(row) === config)
  if (!first) return null

  const expected = first.sceneTriangles
  const actual = reading.sceneTriangles
  const group = Object.keys(expected).find((key) => expected[key].tris !== actual[key]?.tris ||
    expected[key].meshes !== actual[key]?.meshes) ?? Object.keys(actual).find((key) => !Object.hasOwn(expected, key))
  if (group === undefined && first.triangles === reading.triangles && first.drawCalls === reading.drawCalls) return null
  const groupDifference = group === undefined ? '' :
    `; sceneTriangles[${group}] ${expected[group]?.tris ?? 0} → ${actual[group]?.tris ?? 0} triangles, ${expected[group]?.meshes ?? 0} → ${actual[group]?.meshes ?? 0} meshes`
  return `${reading.config} differed from ${first.config} in ${reading.phase}: ${first.triangles} → ${reading.triangles} rendered triangles, ${first.drawCalls} → ${reading.drawCalls} draw calls${groupDifference}`
}
