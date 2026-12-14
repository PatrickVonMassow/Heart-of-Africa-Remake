import { BoxGeometry, Group, InstancedMesh, MeshBasicMaterial, Scene } from 'three/webgpu'
import { readTriggers } from './diagnosisRouteSetup'
import { describe, expect, it } from 'vitest'
import { diagnosisPhasePlan } from './presetDiagnosis'
import { DIAGNOSIS_ROUTE_NAMES, diagnosisRoute, diagnosisRoutePlan, missingTriggers, routeDay, secondRoute, walkSteering } from './diagnosisRoutes'

describe('diagnosis route plan', () => {
  it('runs the four phases and every trigger route, each with its own seed', () => {
    const full = diagnosisRoutePlan(false)
    expect(full.map(({ name }) => name)).toEqual(['savanna-standing', 'desert-standing', 'savanna-driving',
      'settlement-standing', ...DIAGNOSIS_ROUTE_NAMES])
    const seeds = full.filter(({ screening }) => screening === 'scene').map(({ seed }) => seed)
    expect(new Set(seeds).size).toBe(seeds.length)
    expect(full.every(({ triggers }) => triggers.length > 0)).toBe(true)
    expect(diagnosisRoutePlan(true).length).toBeLessThan(full.length)
    expect(diagnosisRoutePlan(true, ['giza']).map(({ name }) => name)).toEqual(['giza'])
  })

  it('screens only the levers whose active scene a trigger route is', () => {
    const rain = diagnosisPhasePlan(diagnosisRoute('heavy-rain')!, 'high').map(({ name }) => name)
    expect(rain).toEqual(expect.arrayContaining(['high-baseline', 'rainDrops', 'rainLayers', 'high-baseline-middle']))
    expect(rain).not.toContain('hide-terrain')
    expect(diagnosisPhasePlan(diagnosisRoute('spring')!, 'high').map(({ name }) => name)).toContain('springSegments')
  })

  it('reports missing triggers instead of sampling without them', () => {
    const reading = { nodes: new Map([['travel-herd-batches', { visible: true, instances: 4 }]]), wetness: 0.2, firstPerson: false }
    expect(missingTriggers(diagnosisRoute('dense-herd')!.triggers, reading)).toEqual(['travel-herd-batches draws 4 of 12 instances'])
    expect(missingTriggers(diagnosisRoute('heavy-rain')!.triggers, reading)).toEqual(['wetness 0.20 below 0.6', 'place-rain not drawn'])
    expect(missingTriggers(diagnosisRoute('grass-fire')!.triggers, reading)).toEqual(['grass fire not burning'])
    expect(missingTriggers(diagnosisRoute('first-person-glare')!.triggers, { ...reading, firstPerson: true,
      nodes: new Map([['ground-disc', { visible: true, instances: 0 }]]) })).toEqual([])
  })

  it('walks Cairo on a seeded path that every probe repeats', () => {
    const walk = diagnosisRoute('settlement-walking')!
    expect(walk).toMatchObject({ placeId: 'cairo', drive: true, walk: true })
    expect(diagnosisRoutePlan(true).map(({ name }) => name)).toContain('settlement-walking')
    const path = walkSteering(walk.seed, 400)
    expect(path).toHaveLength(400)
    expect(walkSteering(walk.seed, 400)).toEqual(path)
    expect(path.slice(0, 40).every((turn) => turn === 0)).toBe(true)
    expect(path.some((turn) => turn !== 0)).toBe(true)
    expect(walkSteering(walk.seed + 1, 400)).not.toEqual(path)
  })

  it('chooses the wettest or driest day deterministically and pairs second routes', () => {
    const wet = (day: number) => Math.sin(day / 365 * Math.PI)
    expect(routeDay('wettest', wet, 0)).toBe(182)
    expect(routeDay('driest', wet, 0)).toBe(0)
    expect(secondRoute('savanna-driving')).toBe('streaming-traversal')
    expect(secondRoute('heavy-rain')).toBe('savanna-standing')
  })
})

it('reads visible grass fire from mesh metadata without changing its name', () => {
  const scene = new Scene()
  const parent = new Group()
  const flames = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1)
  flames.userData.diagnosisTrigger = 'grass-fire-flames'
  parent.add(flames)
  scene.add(parent)
  const route = diagnosisRoute('grass-fire')!
  expect(flames.name).toBe('')
  expect(missingTriggers(route.triggers, readTriggers(scene, route, false))).toEqual([])
  parent.visible = false
  expect(missingTriggers(route.triggers, readTriggers(scene, route, false))).toEqual(['grass fire not burning'])
})
