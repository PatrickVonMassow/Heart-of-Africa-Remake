import { DIAGNOSIS_ANALYSIS } from '../config/balance'
import { BENCH_PHASES, BENCH_SEED, type BenchPhase } from './benchmark'
import type { DiagnosisPreset } from './presetDiagnosis'

/** Routes the Shift+F8 diagnosis adds to the four F8 phases (Sol A5, A6). */
export const DIAGNOSIS_ROUTE_NAMES = ['dense-herd', 'streaming-traversal', 'first-person-glare', 'heavy-rain',
  'night-campfire', 'grass-fire', 'giza', 'spring', 'settlement-walking'] as const
export type DiagnosisRouteName = typeof DIAGNOSIS_ROUTE_NAMES[number]

/** A condition the scene must show before a route's row may be sampled. */
export type DiagnosisTrigger =
  | { kind: 'node'; name: string; minInstances?: number }
  | { kind: 'wetness'; min: number }
  | { kind: 'first-person' }
  | { kind: 'grass-fire'; node: string }

export interface DiagnosisRoute extends BenchPhase {
  /** Route seed: the world seed this route jumps with, so its scene repeats exactly. */
  seed: number
  /** The day a route needs, chosen from the climate by the runner when not fixed. */
  day?: 'wettest' | 'driest'
  /** Where the anchor comes from when it is not a fixed coordinate. */
  anchor?: 'spring'
  /** Travel speed as a multiple of the bench speed while driving. */
  speedFactor?: number
  /** A first-person walk: re-entered for every probe, steered by `walkSteering`. */
  walk?: boolean
  triggers: readonly DiagnosisTrigger[]
  /** 'all' screens every lever; 'scene' only the catalogue levers whose active scene this is. */
  screening: 'all' | 'scene'
  /** Short run: the levers that stay out of this route because the run screens them elsewhere. */
  thinned?: { earlier: readonly DiagnosisRoute[]; presets: readonly DiagnosisPreset[] }
}

const { routes } = DIAGNOSIS_ANALYSIS
const savanna = BENCH_PHASES[0]
const cairo = BENCH_PHASES[3]
const seeded = (index: number) => BENCH_SEED + 101 * (index + 1)

/** Short routes of the four F8 phases keep the shared F8 seed and screen every lever. */
const basePhases: DiagnosisRoute[] = BENCH_PHASES.map((phase) => ({
  ...phase, seed: BENCH_SEED, screening: 'all',
  triggers: phase.placeId ? [{ kind: 'node', name: 'ground-disc' }] : [{ kind: 'node', name: 'travel-terrain' }],
}))

/**
 * Trigger routes. Each one exists for a spike source or for the catalogue
 * levers whose active scene it is; a route whose trigger never appears is
 * reported invalid, never sampled as if it had.
 */
export const DIAGNOSIS_TRIGGER_ROUTES: readonly DiagnosisRoute[] = [
  { name: 'dense-herd', lat: savanna.lat, lon: savanna.lon, drive: false, seed: seeded(0), screening: 'scene',
    triggers: [{ kind: 'node', name: 'travel-herd-batches', minInstances: routes.denseHerdMin }] },
  { name: 'streaming-traversal', lat: savanna.lat, lon: savanna.lon, drive: true, seed: seeded(1), screening: 'scene',
    speedFactor: routes.traversalSpeedFactor, triggers: [{ kind: 'node', name: 'travel-terrain' }] },
  // OPEN: the place camera cannot be aimed by the runner; the route samples
  // first-person exposure and records whether the sun is on screen.
  { name: 'first-person-glare', lat: cairo.lat, lon: cairo.lon, drive: false, placeId: cairo.placeId, seed: seeded(2),
    screening: 'scene', triggers: [{ kind: 'first-person' }, { kind: 'node', name: 'ground-disc' }] },
  { name: 'heavy-rain', lat: 0, lon: 0, drive: false, placeId: routes.rainVillage, seed: seeded(3), day: 'wettest',
    screening: 'scene', triggers: [{ kind: 'wetness', min: routes.heavyRainWetness }, { kind: 'node', name: 'place-rain' }] },
  // OPEN: the game has no night (one sun per day, sceneSun.ts); the campfire
  // route samples the village fire with its moving figures in daylight.
  { name: 'night-campfire', lat: 0, lon: 0, drive: false, placeId: routes.campfireVillage, seed: seeded(4), day: 'driest',
    screening: 'scene', triggers: [{ kind: 'node', name: 'village-fire-smoke' }] },
  { name: 'grass-fire', lat: savanna.lat, lon: savanna.lon, drive: false, seed: seeded(5), day: 'driest', screening: 'scene',
    triggers: [{ kind: 'grass-fire', node: 'grass-fire-flames' }] },
  { name: 'giza', lat: 0, lon: 0, drive: false, placeId: 'giza', seed: seeded(6), screening: 'scene',
    triggers: [{ kind: 'node', name: 'ground-disc' }] },
  { name: 'spring', lat: 0, lon: 0, drive: false, anchor: 'spring', seed: seeded(7), screening: 'scene',
    triggers: [{ kind: 'node', name: 'river-spring-body' }] },
  // The seeded walk through Cairo: the hand-measured hitches came while walking.
  { name: 'settlement-walking', lat: cairo.lat, lon: cairo.lon, drive: true, walk: true, placeId: cairo.placeId,
    seed: seeded(8), screening: 'scene', triggers: [{ kind: 'node', name: 'ground-disc' }] },
]

/** The Cairo routes that screen the Cairo low levers. */
export const CAIRO_ROUTES: readonly string[] = ['settlement-standing', 'settlement-walking']

/**
 * The steering of a seeded walk, one entry per frame: -1 turns left, 1 right,
 * 0 walks straight. Turns last `turnFrames` and are spaced by seeded straight
 * stretches, so every probe of a route walks the identical path. Pure.
 */
export function walkSteering(seed: number, frames: number): Array<-1 | 0 | 1> {
  const { straightFrames, turnFrames } = routes.walk
  let state = seed >>> 0 || 1
  const next = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 0x1_0000_0000
  }
  const out: Array<-1 | 0 | 1> = []
  while (out.length < frames) {
    const straight = straightFrames[0] + Math.floor(next() * (straightFrames[1] - straightFrames[0] + 1))
    for (let i = 0; i < straight && out.length < frames; i++) out.push(0)
    const turn: -1 | 1 = next() < 0.5 ? -1 : 1
    for (let i = 0; i < turnFrames && out.length < frames; i++) out.push(turn)
  }
  return out
}

/** Routes of a short run: the four phases plus two cheap trigger routes. */
const SHORT_TRIGGER_ROUTES: readonly DiagnosisRouteName[] = ['giza', 'streaming-traversal', 'settlement-walking']

/** The routes of one run, in run order. An explicit list (verification) overrides the mode. */
export function diagnosisRoutePlan(short: boolean, only?: readonly string[]): DiagnosisRoute[] {
  const all = [...basePhases, ...DIAGNOSIS_TRIGGER_ROUTES]
  if (only?.length) return all.filter((route) => only.includes(route.name))
  return short ? [...basePhases, ...DIAGNOSIS_TRIGGER_ROUTES.filter((route) => SHORT_TRIGGER_ROUTES.includes(route.name as DiagnosisRouteName))] : all
}

export function isTriggerRoute(phase: BenchPhase): boolean {
  return (phase as Partial<DiagnosisRoute>).screening === 'scene'
}

/** A route by name, or the F8 phase as a route. */
export function diagnosisRoute(name: string): DiagnosisRoute | undefined {
  return [...basePhases, ...DIAGNOSIS_TRIGGER_ROUTES].find((route) => route.name === name)
}

/** The day of a climate-chosen route: the wettest or driest day of the bench year at its anchor. */
export function routeDay(kind: 'wettest' | 'driest', wetness: (day: number) => number, fromDay: number, days = 365): number {
  let best = fromDay
  let bestWet = wetness(fromDay)
  for (let day = fromDay + 1; day < fromDay + days; day++) {
    const wet = wetness(day)
    if (kind === 'wettest' ? wet > bestWet : wet < bestWet) {
      best = day
      bestWet = wet
    }
  }
  return best
}

export interface TriggerReading {
  nodes: ReadonlyMap<string, { visible: boolean; instances: number }>
  wetness: number
  firstPerson: boolean
}

/** Triggers still missing, empty once the route's scene shows what it was chosen for. */
export function missingTriggers(triggers: readonly DiagnosisTrigger[], reading: TriggerReading): string[] {
  return triggers.flatMap((trigger) => {
    switch (trigger.kind) {
      case 'node': {
        const node = reading.nodes.get(trigger.name)
        if (!node?.visible) return [`${trigger.name} not drawn`]
        return trigger.minInstances !== undefined && node.instances < trigger.minInstances
          ? [`${trigger.name} draws ${node.instances} of ${trigger.minInstances} instances`] : []
      }
      case 'grass-fire': return reading.nodes.get(trigger.node)?.visible ? [] : ['grass fire not burning']
      case 'wetness': return reading.wetness >= trigger.min ? [] : [`wetness ${reading.wetness.toFixed(2)} below ${trigger.min}`]
      case 'first-person': return reading.firstPerson ? [] : ['not in first person']
    }
  })
}

/** The second route a winning stack is checked on (item 8). */
export function secondRoute(route: string): string {
  const pairs: Record<string, string> = {
    'savanna-standing': 'dense-herd', 'dense-herd': 'savanna-standing',
    'savanna-driving': 'streaming-traversal', 'streaming-traversal': 'savanna-driving',
    'settlement-standing': 'first-person-glare', 'first-person-glare': 'settlement-standing',
    'desert-standing': 'savanna-standing', giza: 'settlement-standing', 'settlement-walking': 'settlement-standing',
  }
  return pairs[route] ?? 'savanna-standing'
}

/**
 * The routes a run measures: those fixed in its recovery, else the four F8
 * phases. A thinned run screens every lever on its first route; a later route
 * keeps its baselines and the levers no earlier route of its kind (travel or
 * place) offers, at the last selected preset that offers them.
 */
export function diagnosisRunRoutes(
  recovery: { routes?: readonly string[]; thinned?: boolean; presets?: readonly DiagnosisPreset[] },
): DiagnosisRoute[] {
  const routes = recovery.routes ? diagnosisRoutePlan(false, recovery.routes) : basePhases
  if (!recovery.thinned) return routes
  return routes.map((route, i) => i === 0 ? route : { ...route, thinned: {
    earlier: routes.slice(0, i).filter((other) => !other.placeId === !route.placeId), presets: recovery.presets ?? [],
  } })
}
