import { describe, expect, it } from 'vitest'
import { combineProbes, FOLLOW_UP_RULES, planFollowUps, type ScreeningRoute } from './diagnosisFollowUps'
import type { DiagnosisProbe } from './presetDiagnosis'
import { secondRoute } from './diagnosisRoutes'

const probes: Record<string, DiagnosisProbe> = {
  'sky-last': { name: 'sky-last', levers: ['sky-last'] },
  floraDensity: { name: 'floraDensity', quality: { floraDensity: 0.5 }, cpu: true },
  'ssao-half-resolution': { name: 'ssao-half-resolution', render: { ssaoScale: 0.5 } },
  'dpr-0.8': { name: 'dpr-0.8', pixelRatio: 0.8 },
}
const probeOf = (_route: string, name: string) => probes[name]
const quiet: ScreeningRoute = {
  route: 'savanna-standing', baselineCosts: [10, 10.2, 10.1], invalid: [], slowShare: 0, hitches: 0, winner: null,
  levers: [{ probe: 'sky-last', savedMs: 0.05, passCosts: [9.95, 10] }],
}
const options = { short: false, routeNames: ['savanna-standing', 'dense-herd'], secondRoute }

describe('follow-up rules', () => {
  it('plans nothing for a quiet, valid screening', () => {
    expect(planFollowUps('high', [quiet], probeOf, options)).toMatchObject({ planned: [], unmeasured: [] })
  })

  it('names a rule and reason for every follow-up, in the fixed rule order', () => {
    const route: ScreeningRoute = {
      ...quiet, baselineCosts: [10, 12, 10.5], slowShare: 0.2, hitches: 2,
      invalid: [{ probe: 'dpr-0.8', pass: 1, reason: 'readiness-timeout' }],
      levers: [
        { probe: 'sky-last', savedMs: 1.2, passCosts: [8.8, 8.9] },
        { probe: 'floraDensity', savedMs: 2, passCosts: [7, 9] },
        { probe: 'ssao-half-resolution', savedMs: 0.8, passCosts: [9.2, 9.3] },
      ],
      winner: { probe: 'stack-2', levers: ['sky-last'], pixelRatio: 0.8 },
    }
    const { planned, unmeasured } = planFollowUps('high', [route], probeOf, options)
    expect(unmeasured).toEqual([])
    const rules = planned.map(({ rule }) => rule)
    expect(rules).toEqual([...rules].sort((a, b) => FOLLOW_UP_RULES.indexOf(a) - FOLLOW_UP_RULES.indexOf(b)))
    expect(new Set(rules)).toEqual(new Set(FOLLOW_UP_RULES))
    expect(planned.every(({ reason, probe }) => reason.length > 0 && probe.pass === 3)).toBe(true)
    expect(planned.find(({ rule }) => rule === 'promising-repeat')?.probe).toMatchObject({ name: 'floraDensity-long', sampleFactor: 3 })
    expect(planned.filter(({ rule }) => rule === 'interaction-pair')).toHaveLength(12)
    expect(planned.find(({ rule }) => rule === 'spike-detail')?.probe).toMatchObject({ detail: true, kind: 'baseline' })
    expect(planned.find(({ rule }) => rule === 'winner-second-route')).toMatchObject({ route: 'dense-herd',
      probe: { levers: ['sky-last'], pixelRatio: 0.8 } })
    const names = planned.map(({ route: r, probe }) => `${r}/${probe.name}`)
    expect(new Set(names).size).toBe(names.length)
  })

  it('lists what the time budget leaves unmeasured', () => {
    const route: ScreeningRoute = { ...quiet, levers: [
      { probe: 'sky-last', savedMs: 1.2, passCosts: [8.8, 8.9] }, { probe: 'floraDensity', savedMs: 2, passCosts: [8, 8.1] }] }
    const plan = planFollowUps('high', [route], probeOf, { ...options, estimateMsPerProbe: 5 * 60_000 })
    const spent = plan.planned.reduce((total, { probe }) => total + plan.estimateMsPerProbe * (probe.sampleFactor ?? 1), 0)
    expect(spent).toBeLessThanOrEqual(plan.budgetMs)
    expect(plan.planned[0]).toMatchObject({ rule: 'promising-repeat', probe: { name: 'floraDensity-long' } })
    expect(plan.planned.filter(({ rule }) => rule === 'interaction-pair')).toEqual([])
    expect(plan.unmeasured.map(({ probe }) => probe.name)).toEqual([
      'pair-floraDensity+sky-last-none', 'pair-floraDensity+sky-last-a',
      'pair-floraDensity+sky-last-b', 'pair-floraDensity+sky-last-ab',
    ])
    expect(plan.unmeasured.every(({ why }) => why.startsWith('Time budget'))).toBe(true)
  })

  it('reports the winning stack whose second route is outside the short run', () => {
    const route = { ...quiet, winner: { probe: 'sky-last', levers: ['sky-last'], pixelRatio: null } }
    const plan = planFollowUps('high', [route], probeOf, { ...options, short: true, routeNames: ['savanna-standing'] })
    expect(plan.planned).toEqual([])
    expect(plan.unmeasured).toEqual([expect.objectContaining({
      rule: 'winner-second-route', route: 'dense-herd', why: 'Second route is outside this run',
      probe: expect.objectContaining({ name: 'winner-savanna-standing', levers: ['sky-last'] }),
    })])
  })

  it('combines probes of different kinds into one stack', () => {
    expect(combineProbes('x', [probes['sky-last'], probes.floraDensity, probes['ssao-half-resolution'], probes['dpr-0.8']])).toMatchObject({
      levers: ['sky-last'], quality: { floraDensity: 0.5 }, render: { ssaoScale: 0.5 }, pixelRatio: 0.8, cpu: true })
  })
})
