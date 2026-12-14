import { describe, expect, it } from 'vitest'
import { diagnosisSceneMismatch } from './diagnosisSceneRepeat'

const baseline = {
  config: 'medium-baseline', phase: 'settlement-standing' as const, diagnosisPreset: 'medium' as const,
  drawCalls: 200, triangles: 900,
  sceneTriangles: { ground: { tris: 400, meshes: 1 }, people: { tris: 500, meshes: 8 } },
}

describe('diagnosis scene repeats', () => {
  it.each(['i1', 'middle', 'end', 'drift'])('compares the %s baseline to the same phase and preset', (suffix) => {
    const reading = { ...baseline, config: `${baseline.config}-${suffix}` }
    expect(diagnosisSceneMismatch([baseline], reading)).toBeNull()
    expect(diagnosisSceneMismatch([baseline], { ...reading, drawCalls: 201 })).toContain('200 → 201 draw calls')
    expect(diagnosisSceneMismatch([baseline], { ...reading, phase: 'savanna-standing', drawCalls: 201 })).toBeNull()
    expect(diagnosisSceneMismatch([baseline], { ...reading, diagnosisPreset: 'low', drawCalls: 201 })).toBeNull()
  })

  it('detects changed scene inventory even when the submitted counts agree', () => {
    const reading = { ...baseline, sceneTriangles: { ...baseline.sceneTriangles, people: { tris: 499, meshes: 8 } } }
    expect(diagnosisSceneMismatch([baseline], reading)).toContain('sceneTriangles[people] 500 → 499 triangles')
    expect(diagnosisSceneMismatch([baseline], {
      ...baseline, sceneTriangles: { people: baseline.sceneTriangles.people },
    })).toContain('sceneTriangles[ground]')
  })

  it('compares the same lever in screening and long follow-up', () => {
    const lever = { ...baseline, config: 'sunShadows' }
    expect(diagnosisSceneMismatch([lever], { ...lever, config: 'sunShadows-long', triangles: 901 }))
      .toContain('900 → 901 rendered triangles')
  })
})
