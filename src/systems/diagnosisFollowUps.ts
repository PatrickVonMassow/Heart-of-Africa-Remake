import { DIAGNOSIS_ANALYSIS } from '../config/balance'
import { interactionBlock } from './diagnosisDesign'
import type { DiagnosisProbe } from './presetDiagnosis'

/**
 * The second stage of the Shift+F8 diagnosis (item 8). The screening pass
 * always runs completely; these rules, fixed before the run, then choose the
 * follow-ups from its readings. Every follow-up names its rule and reason, and
 * whatever the time budget cannot take is listed as unmeasured.
 */
export type FollowUpRule = 'invalid-rerun' | 'baseline-drift' | 'noisy-repeat' | 'promising-repeat' |
  'interaction-pair' | 'spike-detail' | 'winner-second-route'

/** Fixed rule order: a rule earlier in the list is served first when the budget is short. */
export const FOLLOW_UP_RULES: readonly FollowUpRule[] = ['invalid-rerun', 'baseline-drift', 'noisy-repeat',
  'promising-repeat', 'interaction-pair', 'spike-detail', 'winner-second-route']

/** The screening readings of one route that the rules look at. */
export interface ScreeningRoute {
  route: string
  /** Median cost (ms) of each baseline reading, in run order. */
  baselineCosts: readonly number[]
  levers: ReadonlyArray<{ probe: string; savedMs: number | null; passCosts: readonly number[] }>
  invalid: ReadonlyArray<{ probe: string; pass: number; reason: string }>
  slowShare: number
  hitches: number
  winner: { probe: string; levers: readonly string[]; pixelRatio: number | null } | null
}

export interface FollowUp {
  rule: FollowUpRule
  route: string
  reason: string
  reasonArgs?: readonly string[]
  probe: DiagnosisProbe
}

export interface FollowUpPlan {
  planned: FollowUp[]
  unmeasured: Array<FollowUp & { why: string; exclusion?: 'budget' | 'route' }>
  budgetMs: number
  estimateMsPerProbe: number
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0
}
const ms = (value: number) => `${value.toFixed(2)} ms`
const FOLLOW_UP_PASS = 3

/** Combine several screening probes into one (a pair arm or a winning stack). */
export function combineProbes(name: string, probes: readonly DiagnosisProbe[]): DiagnosisProbe {
  const levers = probes.flatMap((probe) => probe.levers ?? [])
  const pixelRatios = probes.flatMap((probe) => probe.pixelRatio === undefined ? [] : [probe.pixelRatio])
  const quality = Object.assign({}, ...probes.map((probe) => probe.quality ?? {}))
  const render = Object.assign({}, ...probes.map((probe) => probe.render ?? {}))
  return {
    name, pass: FOLLOW_UP_PASS,
    ...(levers.length ? { levers } : {}),
    ...(pixelRatios.length ? { pixelRatio: Math.min(...pixelRatios) } : {}),
    ...(Object.keys(quality).length ? { quality } : {}),
    ...(Object.keys(render).length ? { render } : {}),
    ...(probes.some((probe) => probe.fogOff) ? { fogOff: true } : {}),
    ...(probes.some((probe) => probe.reducedLighting) ? { reducedLighting: true } : {}),
    ...(probes.some((probe) => probe.canvasPostOff) ? { canvasPostOff: true } : {}),
    ...(probes.some((probe) => probe.hide) ? { hide: probes.find((probe) => probe.hide)?.hide } : {}),
    ...(probes.some((probe) => probe.cpu) ? { cpu: true } : {}),
  }
}

export function planFollowUps(
  preset: string,
  routes: readonly ScreeningRoute[],
  probeOf: (route: string, name: string) => DiagnosisProbe | undefined,
  options: { short: boolean; estimateMsPerProbe?: number; budgetMs?: number; routeNames: readonly string[]; secondRoute: (route: string) => string },
): FollowUpPlan {
  const rules = DIAGNOSIS_ANALYSIS.followUp
  const budgetMs = options.budgetMs ?? (options.short ? rules.budgetMs.short : rules.budgetMs.full)
  const estimateMsPerProbe = options.estimateMsPerProbe ?? (options.short ? rules.probeEstimateMs.short : rules.probeEstimateMs.full)
  const all: FollowUp[] = []
  const outsideRoutes: FollowUpPlan['unmeasured'] = []
  const blocks = new Map<FollowUp, FollowUp[]>()
  const add = (rule: FollowUpRule, route: string, reason: string, probe: DiagnosisProbe, reasonArgs: readonly string[]) => {
    // One follow-up per route and probe name: the recovery key of a pass must stay unique.
    if (all.some((item) => item.route === route && item.probe.name === probe.name)) return
    all.push({ rule, route, reason, reasonArgs, probe: { ...probe, pass: FOLLOW_UP_PASS } })
  }
  const baselineOf = (route: ScreeningRoute) => median(route.baselineCosts)

  for (const route of routes) {
    for (const row of route.invalid) {
      const probe = probeOf(route.route, row.probe)
      if (probe) add('invalid-rerun', route.route, `Screening row was invalid (${row.reason})`, { ...probe, pass: FOLLOW_UP_PASS }, [row.reason])
    }
  }
  for (const route of routes) {
    const base = baselineOf(route)
    const spread = route.baselineCosts.length > 1 ? Math.max(...route.baselineCosts) - Math.min(...route.baselineCosts) : 0
    if (base > 0 && spread / base > rules.driftShare) {
      add('baseline-drift', route.route, `Baselines spread ${ms(spread)} (${(spread / base * 100).toFixed(0)} % of ${ms(base)})`,
        { name: `${preset}-baseline-drift`, kind: 'baseline', pass: FOLLOW_UP_PASS },
        [ms(spread), (spread / base * 100).toFixed(0), ms(base)])
    }
  }
  for (const route of routes) {
    for (const lever of route.levers) {
      if (lever.passCosts.length < 2) continue
      const m = median(lever.passCosts)
      const spread = Math.max(...lever.passCosts) - Math.min(...lever.passCosts)
      const probe = probeOf(route.route, lever.probe)
      if (probe && m > 0 && spread / m > rules.noisyShare) {
        add('noisy-repeat', route.route, `Passes differ by ${ms(spread)} (${(spread / m * 100).toFixed(0)} %)`, { ...probe, pass: FOLLOW_UP_PASS },
          [ms(spread), (spread / m * 100).toFixed(0)])
      }
    }
  }
  const strongest = new Map<string, Array<{ probe: string; savedMs: number }>>()
  for (const route of routes) {
    const base = baselineOf(route)
    const promising = route.levers.flatMap((lever) => lever.savedMs !== null && lever.savedMs >= rules.promisingMs &&
      base > 0 && lever.savedMs / base >= rules.promisingShare ? [{ probe: lever.probe, savedMs: lever.savedMs }] : [])
      .sort((a, b) => b.savedMs - a.savedMs)
    strongest.set(route.route, promising.slice(0, rules.strongestForPairs))
    for (const lever of promising) {
      const probe = probeOf(route.route, lever.probe)
      if (probe) {
        add('promising-repeat', route.route, `Saves ${ms(lever.savedMs)} of ${ms(base)}: repeated ${rules.longRepeatFactor}x longer`,
          { ...probe, name: `${probe.name}-long`, pass: FOLLOW_UP_PASS, sampleFactor: rules.longRepeatFactor },
          [ms(lever.savedMs), ms(base), String(rules.longRepeatFactor)])
      }
    }
  }
  for (const route of routes) {
    const top = strongest.get(route.route) ?? []
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) {
      const a = probeOf(route.route, top[i].probe)
      const b = probeOf(route.route, top[j].probe)
      if (!a || !b) continue
      const block = interactionBlock(a.name, b.name)
      const reason = `2x2 block of the strongest levers ${a.name} and ${b.name}`
      const reasonArgs = [a.name, b.name]
      const firstArm = all.length
      add('interaction-pair', route.route, reason, { name: `${block.pair}-none`, pass: FOLLOW_UP_PASS }, reasonArgs)
      add('interaction-pair', route.route, reason, combineProbes(block.arms[0].name, [a]), reasonArgs)
      add('interaction-pair', route.route, reason, combineProbes(block.arms[1].name, [b]), reasonArgs)
      add('interaction-pair', route.route, reason, combineProbes(block.arms[2].name, [a, b]), reasonArgs)
      const arms = all.slice(firstArm)
      blocks.set(arms[0], arms)
    }
  }
  for (const route of routes) {
    if (route.hitches > 0 || route.slowShare > rules.spikeShare) {
      add('spike-detail', route.route,
        `${route.hitches} hitches, ${(route.slowShare * 100).toFixed(1)} % slow frames: per-system timing switched on`,
        { name: `${preset}-baseline-detail`, kind: 'baseline', pass: FOLLOW_UP_PASS, detail: true },
        [String(route.hitches), (route.slowShare * 100).toFixed(1)])
    }
  }
  for (const route of routes) {
    const winner = route.winner
    if (!winner || (winner.levers.length === 0 && winner.pixelRatio === null)) continue
    const second = options.secondRoute(route.route)
    const parts = winner.levers.flatMap((lever) => {
      const probe = probeOf(route.route, lever) ?? probeOf(second, lever)
      return probe ? [probe] : []
    })
    const stack = combineProbes(`winner-${route.route}`, parts)
    const reason = `Winning stack of ${route.route} (${winner.probe}) checked on a second route`
    const probe = winner.pixelRatio === null ? stack : { ...stack, pixelRatio: winner.pixelRatio }
    const reasonArgs = [route.route, winner.probe]
    if (options.routeNames.includes(second)) add('winner-second-route', second, reason, probe, reasonArgs)
    else outsideRoutes.push({ rule: 'winner-second-route', route: second, reason, reasonArgs, probe, why: 'Second route is outside this run', exclusion: 'route' })
  }

  const ordered = FOLLOW_UP_RULES.flatMap((rule) => all.filter((item) => item.rule === rule))
  const planned: FollowUp[] = []
  const unmeasured: FollowUpPlan['unmeasured'] = []
  let spent = 0
  for (const item of ordered) {
    const group = item.rule === 'interaction-pair' ? blocks.get(item) : [item]
    if (!group) continue
    const cost = group.reduce((sum, arm) => sum + estimateMsPerProbe * (arm.probe.sampleFactor ?? 1), 0)
    if (spent + cost <= budgetMs) {
      planned.push(...group)
      spent += cost
    } else {
      unmeasured.push(...group.map((arm) => ({ ...arm, exclusion: 'budget' as const, why: `Time budget of ${Math.round(budgetMs / 60_000)} min spent` })))
    }
  }
  return { planned, unmeasured: [...unmeasured, ...outsideRoutes], budgetMs, estimateMsPerProbe }
}
