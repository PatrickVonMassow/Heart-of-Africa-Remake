import { QUALITY_KEYS, QUALITY_PRESETS, type DetailLevel, type QualityPreset } from '../config/quality'
import type { BenchPhaseName } from './benchmark'

type Scene = BenchPhaseName | 'Giza' | 'heavy rain' | 'night campfire' | 'grass fire' | 'spring'
type Deferred = 'scene-pending (1657)' | 'unwired' | 'warmup-only'
export type DiagnosisCoverageStatus = 'measured' | 'visual-only' | 'dependency-blocked' | 'no-op' | Deferred
type Definition<K extends keyof QualityPreset> = {
  scene: Scene
  cheaper: QualityPreset[K] | ((value: QualityPreset[K]) => QualityPreset[K])
  cpu?: boolean
  clip?: boolean
  status?: Deferred | 'visual-only'
  reason?: string
  blocked?: (value: QualityPreset) => string | false
}

const savanna = 'savanna-standing'
const desert = 'desert-standing'
const driving = 'savanna-driving'
const cairo = 'settlement-standing'
const pending = 'scene-pending (1657)'
const warmup = 'warmup-only'
const half = (value: number) => value / 2
const fewer = (value: number) => Math.ceil(value / 2)
const skyShade = (value: QualityPreset) => !value.sunShadows && 'Sun shadows are off in this preset'
const fireShade = (value: QualityPreset) => !value.fireShadows && 'Fire shadows are off in this preset'
const sliced = (value: QualityPreset) => !value.terrainBuildSliced && 'The build budget only controls sliced builds'
const primitive = (value: QualityPreset) => value.figureBodySegments === 0 && 'The preset uses primitive figures'

const quality: { [K in keyof QualityPreset]: Definition<K> } = {
  dprCap: { scene: savanna, cheaper: 0.4 },
  simpleSea: { scene: desert, cheaper: true },
  simpleTerrain: { scene: savanna, cheaper: true },
  skyCloudOctaves: { scene: savanna, cheaper: 1 },
  batchSettlementBuildings: { scene: cairo, cheaper: true, cpu: true },
  pipelineWarmupMeshesPerFrame: { scene: cairo, cheaper: fewer, status: warmup },
  pipelineWarmupStableFrames: { scene: cairo, cheaper: fewer, status: warmup },
  pipelineWarmupMaxMs: { scene: cairo, cheaper: half, status: warmup },
  ssao: { scene: cairo, cheaper: false },
  traa: { scene: driving, cheaper: false, clip: true },
  bloom: { scene: cairo, cheaper: false, blocked: (value) => value.sunGlare && 'Disabling bloom would also remove sun glare' },
  sunShadows: { scene: savanna, cheaper: false, clip: true },
  sunShadowResolution: { scene: savanna, cheaper: half, clip: true, blocked: skyShade },
  fireShadows: { scene: 'night campfire', cheaper: false, status: pending },
  fireShadowResolution: { scene: 'night campfire', cheaper: half, status: pending, blocked: fireShade },
  fireShadowSoft: { scene: 'night campfire', cheaper: false, status: pending, blocked: fireShade },
  terrainRefine: { scene: driving, cheaper: false },
  terrainBuildBudgetMs: { scene: driving, cheaper: half, cpu: true, blocked: sliced },
  terrainBuildSliced: { scene: driving, cheaper: false, cpu: true },
  terrainBaseScale: { scene: driving, cheaper: (value) => Math.max(0.25, value * 0.75) },
  floraFogFactor: { scene: savanna, cheaper: (value) => value * 0.75 },
  floraDensity: { scene: savanna, cheaper: half, cpu: true },
  floraMeshScale: { scene: savanna, cheaper: (value) => value * 0.75 },
  floraCastShadow: { scene: savanna, cheaper: false, clip: true, blocked: skyShade },
  weatherIntensity: { scene: 'heavy rain', cheaper: half, status: pending },
  waterCalm: { scene: desert, cheaper: true, status: 'unwired' },
  wildlifeDensity: { scene: savanna, cheaper: half, cpu: true, status: 'unwired' },
  offscreenBehaviourInterval: { scene: savanna, cheaper: (value) => value * 2, cpu: true },
  figureLimbSegments: { scene: cairo, cheaper: (value) => Math.max(3, fewer(value)) },
  placeRiverSegments: { scene: cairo, cheaper: fewer },
  placeRiverFlotsam: { scene: cairo, cheaper: fewer, cpu: true },
  waterDetailOctaves: { scene: cairo, cheaper: 1 },
  faunaBodySegments: { scene: savanna, cheaper: fewer },
  herdGait: { scene: savanna, cheaper: false, cpu: true },
  figureBodySegments: { scene: cairo, cheaper: fewer },
  figureGltfBody: { scene: cairo, cheaper: false, blocked: primitive },
  grassFireFlames: { scene: 'grass fire', cheaper: fewer, status: pending },
  grassFireSmoke: { scene: 'grass fire', cheaper: fewer, status: pending },
  fireSmokePuffs: { scene: 'night campfire', cheaper: fewer, status: pending },
  walkerDustPuffs: { scene: cairo, cheaper: fewer },
  sphinxSiteDetail: { scene: 'Giza', cheaper: 'reduced', status: pending },
  springSegments: { scene: 'spring', cheaper: fewer, status: pending },
  springBubbles: { scene: 'spring', cheaper: 0, status: pending },
  eyeAdaptation: { scene: cairo, cheaper: false },
  sunGlare: { scene: cairo, cheaper: false, blocked: (value) => !value.bloom && 'Sun glare requires bloom' },
  horizonMaps: { scene: savanna, cheaper: false },
  sunDiscGain: { scene: cairo, cheaper: 2, status: 'visual-only', reason: 'Changes the disc brightness only' },
  rainImpacts: { scene: 'heavy rain', cheaper: fewer, status: pending },
  rainLitDrops: { scene: 'heavy rain', cheaper: false, status: pending },
  rainDrops: { scene: 'heavy rain', cheaper: fewer, status: pending },
  rainLayers: { scene: 'heavy rain', cheaper: 1, status: pending },
  rainLightDamping: { scene: 'heavy rain', cheaper: false, status: pending },
}

const deferredReasons = {
  'scene-pending (1657)': 'The active route arrives with point 1657',
  unwired: 'The quality setting has no runtime consumer',
  'warmup-only': 'Only affects cold warmup, measured with point 1657',
}

export interface DiagnosisCoverage {
  probe: string
  scene: Scene
  status: DiagnosisCoverageStatus
  reason?: string
  baseline: QualityPreset[keyof QualityPreset] | 'species batch'
  cheaper: QualityPreset[keyof QualityPreset] | 'species batch'
  cpu?: boolean
  clip?: boolean
  comparison?: 'smaller-batches'
  quality?: Partial<QualityPreset>
  render?: DiagnosisRenderOverrides
}

export interface DiagnosisRenderOverrides {
  ssaoScale?: number
  bloomScale?: number
  sunShadowInterval?: number
  sunCascades?: number
  splitBatches?: { group: string; size: number }
}

function qualityCoverage<K extends keyof QualityPreset>(preset: QualityPreset, key: K): DiagnosisCoverage {
  const { scene, cheaper, cpu, clip, status, reason, blocked } = quality[key]
  const baseline = preset[key]
  const candidate = typeof cheaper === 'function' ? cheaper(baseline) : cheaper
  const entry = { probe: key, scene, baseline, cheaper: candidate, cpu, clip, quality: { [key]: candidate } }
  if (status && status !== 'visual-only') return { ...entry, status, reason: deferredReasons[status] }
  if (Object.is(baseline, candidate)) return { ...entry, status: 'no-op', reason: 'The preset already uses this value' }
  const dependency = blocked?.(preset)
  if (dependency) return { ...entry, status: 'dependency-blocked', reason: dependency }
  return { ...entry, status: status ?? 'measured', reason }
}

export function diagnosisQualityCoverage(preset: DetailLevel): DiagnosisCoverage[] {
  return QUALITY_KEYS.map((key) => qualityCoverage(QUALITY_PRESETS[preset], key))
}

/** Changes to the active passes that have no persistent graphics setting. */
export function diagnosisPassCoverage(preset: DetailLevel): DiagnosisCoverage[] {
  const values = QUALITY_PRESETS[preset]
  const passes = [
    { probe: 'ssao-half-resolution', scene: cairo, baseline: 1, cheaper: 0.5,
      enabled: values.ssao, render: { ssaoScale: 0.5 } },
    { probe: 'bloom-half-resolution', scene: cairo, baseline: 0.5, cheaper: 0.25,
      enabled: values.bloom, render: { bloomScale: 0.25 } },
    { probe: 'sun-shadows-every-other-frame', scene: driving, baseline: 1, cheaper: 2,
      enabled: values.sunShadows, cpu: true, clip: true, render: { sunShadowInterval: 2 } },
    { probe: 'sun-shadows-two-cascades', scene: savanna, baseline: 3, cheaper: 2,
      enabled: values.sunShadows, clip: true, render: { sunCascades: 2 } },
  ] as const
  return passes.map(({ enabled, ...pass }) => enabled ? { ...pass, status: 'measured' }
    : { ...pass, status: 'dependency-blocked', reason: 'The pass is off in this preset' })
}

/** The preset already batches both paths. Run a second arm with smaller
 * batches to price the optimization without changing the instances drawn. */
export const diagnosisBatchCoverage: readonly DiagnosisCoverage[] = [
  { probe: 'figure-instancing', scene: savanna, status: 'measured', cpu: true,
    baseline: 'species batch', cheaper: 'species batch', comparison: 'smaller-batches',
    render: { splitBatches: { group: 'travel-herd-batches', size: 1 } } },
  { probe: 'dressing-instancing', scene: savanna, status: 'measured', cpu: true,
    baseline: 'species batch', cheaper: 'species batch', comparison: 'smaller-batches',
    // Keep this arm usable on WebGL 2. Eight-instance batches produced more
    // than 1,500 draws and exhausted readiness before the measurement.
    render: { splitBatches: { group: 'travel-flora-batches', size: 64 } } },
]
