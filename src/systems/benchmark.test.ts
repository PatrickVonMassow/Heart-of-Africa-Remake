// In-game render benchmark (design.md §21.1, F8, CLAUDE.md §7.1 pt. 20): the
// pure layer — the sweep plan, the fixed-step route, the fixed-timestep clock,
// the statistics, the scene-graph breakdown and the report shaping. The live
// half (F8 driving the real scene) is scripts/verify/benchmark.mjs.

import { describe, it, expect, vi } from 'vitest'
import { balance } from '../config/balance'
import { freshGame, g, useGame, withWorld } from '../test/store'
import { benchEnterPlace } from './benchmarkEntry'
import {
  BENCH_APP,
  BENCH_CONFIGS,
  BENCH_DAY,
  BENCH_DT,
  BENCH_PHASES,
  BENCH_SEED,
  BENCH_ZOOM,
  BENCH_PRESET_LEVELS,
  BENCH_SETTLEMENT_PLACE,
  LOW_CONFIG_NAME,
  PRESET_CONFIG_NAMES,
  benchFilename,
  benchNativePixelRatio,
  benchFrameCounts,
  benchReadyBudget,
  benchStandingReady,
  benchTrisStable,
  benchFrameReady,
  benchReadinessPush,
  benchRemainingMs,
  benchReportJson,
  benchShortMode,
  benchSummaryLines,
  benchTotalFrames,
  buildLowProfile,
  formatDominance,
  formatDuration,
  frameStats,
  headlineNote,
  headlineSeries,
  installFixedClock,
  lowProfileSummaryLines,
  rankSystemsByTriangles,
  sceneTriangleBreakdown,
  sceneTriangleTotals,
  vsyncLikely,
  type BenchReport,
  type BenchRow,
  type BenchSceneNode,
} from './benchmark'
import { DETAIL_LEVELS, QUALITY_PRESETS } from '../config/quality'
import { placeById } from '../world/geo'

describe('benchmark preset passes (point 1524)', () => {
  it('measures every graphics level once under names distinct from the sweep', () => {
    expect([...BENCH_PRESET_LEVELS].sort()).toEqual([...DETAIL_LEVELS].sort())
    const names = BENCH_PRESET_LEVELS.map((l) => PRESET_CONFIG_NAMES[l])
    expect(new Set(names).size).toBe(names.length)
    for (const n of names) expect(BENCH_CONFIGS.some((c) => c.name === n)).toBe(false)
    // The low pass keeps its point-293 name, so its profile stays comparable.
    expect(PRESET_CONFIG_NAMES.low).toBe(LOW_CONFIG_NAME)
  })

  it('renders an uncapped level at R3F\'s native [1, 2] clamp of the display ratio', () => {
    expect(benchNativePixelRatio(1.25)).toBe(1.25)
    expect(benchNativePixelRatio(0.5)).toBe(1)
    expect(benchNativePixelRatio(3)).toBe(2)
    expect(benchNativePixelRatio(undefined)).toBe(1)
  })

  it('keeps the full run with all preset passes and the settlement phase under ~4 min at 60 Hz', () => {
    const total = benchTotalFrames(false, BENCH_CONFIGS.length + BENCH_PRESET_LEVELS.length)
    expect(total / 60).toBeLessThan(240)
  })
})

describe('benchmark sweep plan (design.md §21.1)', () => {
  it('sweeps every lever of the point-276 findings, baseline first', () => {
    expect(BENCH_CONFIGS[0].name).toBe('baseline')
    expect(BENCH_CONFIGS[0].flags).toEqual({})
    const names = BENCH_CONFIGS.map((c) => c.name)
    expect(new Set(names).size).toBe(names.length)
    for (const want of [
      'traa-off',
      'ssao-off',
      'shadows-off',
      'shadow-half',
      'post-off',
      'dpr-1',
      'terrain-refine-off',
      'terrain-cap-84',
      'climate-haze-off',
      'all-off',
    ]) {
      expect(names).toContain(want)
    }
  })

  it('the terrain levers carry the runtime overrides the runner applies', () => {
    const refineOff = BENCH_CONFIGS.find((c) => c.name === 'terrain-refine-off')
    expect(refineOff?.terrain).toEqual({ enabled: false })
    const cap = BENCH_CONFIGS.find((c) => c.name === 'terrain-cap-84')
    expect(cap?.terrain).toEqual({ segmentCap: 84 })
    expect(BENCH_CONFIGS.find((c) => c.name === 'dpr-1')?.pixelRatio).toBe(1)
  })

  it('"climate-haze-off" hides only the ground haze; no other config touches it', () => {
    const hazeOff = BENCH_CONFIGS.find((c) => c.name === 'climate-haze-off')
    expect(hazeOff).toEqual({ name: 'climate-haze-off', flags: {}, climateHaze: false })
    for (const c of BENCH_CONFIGS) if (c !== hazeOff) expect(c.climateHaze).toBeUndefined()
  })

  it('"all-off" is every lever at its cheapest — the floor of the sweep', () => {
    const all = BENCH_CONFIGS.find((c) => c.name === 'all-off')
    expect(all?.flags).toEqual({
      traaEnabled: false,
      ssaoEnabled: false,
      shadowsEnabled: false,
      shadowMapHalf: true,
    })
    expect(all?.pixelRatio).toBe(1)
    expect(all?.terrain).toEqual({ enabled: false })
  })
})

describe('benchmark route (the three point-276 states, then the settlement)', () => {
  it('visits dense savanna, empty desert, the savanna drive and the settlement, in order', () => {
    expect(BENCH_PHASES.map((p) => p.name)).toEqual(['savanna-standing', 'desert-standing', 'savanna-driving', 'settlement-standing'])
    // The same anchors scripts/perf-bench.mjs measures, so both agree.
    expect(BENCH_PHASES[0]).toMatchObject({ lat: -2.5, lon: 34.0, drive: false })
    expect(BENCH_PHASES[1]).toMatchObject({ lat: 23.0, lon: 15.0, drive: false })
    expect(BENCH_PHASES[2]).toMatchObject({ lat: -2.5, lon: 34.0, drive: true })
    // Only the settlement phase enters a place; the travel phases stay outside.
    expect(BENCH_PHASES.slice(0, 3).every((p) => p.placeId === undefined)).toBe(true)
  })

  it('stands inside a port city, at its own map position, entered last from the bird\'s-eye view (point 1561)', () => {
    const settlement = BENCH_PHASES.find((p) => p.name === 'settlement-standing')
    expect(settlement?.placeId).toBe(BENCH_SETTLEMENT_PLACE)
    const place = placeById(BENCH_SETTLEMENT_PLACE)
    expect(place.kind).toBe('port')
    expect(settlement).toMatchObject({ lat: place.lat, lon: place.lon, drive: false })
    expect(BENCH_PHASES.at(-1)).toBe(settlement)
  })

  it('pins the deterministic run state (seed, date, reachable zoom, timestep)', () => {
    expect(BENCH_SEED).toBeGreaterThan(0)
    expect(BENCH_DAY).toBe(181) // 1 July 1890 — a fixed season for every config
    expect(BENCH_ZOOM).toBe(0.5) // the reachable default, never a debug wide zoom
    expect(BENCH_DT).toBeCloseTo(1 / 60, 10)
  })

  it('runs a FIXED frame count per phase; short mode only shrinks it', () => {
    const full = benchFrameCounts(false)
    const short = benchFrameCounts(true)
    expect(short.sample).toBeLessThan(full.sample)
    expect(short.settle).toBeLessThan(full.settle)
    for (const c of [full, short]) {
      expect(c.settle).toBeGreaterThan(0)
      expect(c.sample).toBeGreaterThan(0)
    }
  })

  it('counts the discarded warm-up pass into the total, and stays under ~4 min at 60 Hz', () => {
    const c = benchFrameCounts(false)
    const total = benchTotalFrames(false)
    expect(total).toBe((BENCH_CONFIGS.length + 1) * BENCH_PHASES.length * (c.settle + c.sample))
    expect(total / 60).toBeLessThan(240)
    expect(benchTotalFrames(true)).toBeLessThan(total)
  })

  it('reads the short-mode query parameter', () => {
    expect(benchShortMode('?bench=short')).toBe(true)
    expect(benchShortMode('?lang=de&bench=short')).toBe(true)
    expect(benchShortMode('?bench=short&lang=de')).toBe(true)
    expect(benchShortMode('')).toBe(false)
    expect(benchShortMode('?bench=long')).toBe(false)
    expect(benchShortMode('?nobench=short')).toBe(false)
  })
})

describe('fixed-timestep clock (the determinism device)', () => {
  // A stand-in for THREE.Clock, whose getElapsedTime() advances via getDelta()
  // — the very behaviour the fixed clock has to neutralise.
  const makeClock = () => ({
    elapsedTime: 0,
    getDelta(): number {
      this.elapsedTime += 0.037
      return 0.037
    },
    getElapsedTime(): number {
      this.getDelta()
      return this.elapsedTime
    },
  })

  it('hands every frame the same dt however long it really took', () => {
    const clock = makeClock()
    const restore = installFixedClock(clock, 1 / 60)
    const deltas = [clock.getDelta(), clock.getDelta(), clock.getDelta()]
    expect(deltas).toEqual([1 / 60, 1 / 60, 1 / 60])
    restore()
  })

  it('advances the elapsed time once per frame — readers never move it', () => {
    const clock = makeClock()
    const restore = installFixedClock(clock, 1 / 60)
    clock.getDelta()
    // Many systems read clock.elapsedTime / getElapsedTime() per frame; none
    // of those reads may advance the simulation.
    for (let i = 0; i < 20; i++) expect(clock.getElapsedTime()).toBeCloseTo(1 / 60, 10)
    expect(clock.elapsedTime).toBeCloseTo(1 / 60, 10)
    clock.getDelta()
    expect(clock.getElapsedTime()).toBeCloseTo(2 / 60, 10)
    restore()
  })

  it('two runs of the same frame count reach the identical simulated time', () => {
    const run = (): number => {
      const clock = makeClock()
      const restore = installFixedClock(clock, 1 / 60)
      for (let i = 0; i < 150; i++) clock.getDelta()
      const t = clock.getElapsedTime()
      restore()
      return t
    }
    expect(run()).toBe(run())
    expect(run()).toBeCloseTo(150 / 60, 10)
  })

  it('restores the original clock methods and time', () => {
    const clock = makeClock()
    const originalDelta = clock.getDelta
    const originalElapsed = clock.getElapsedTime
    clock.elapsedTime = 4.2
    const restore = installFixedClock(clock, 1 / 60)
    clock.getDelta()
    restore()
    expect(clock.getDelta).toBe(originalDelta)
    expect(clock.getElapsedTime).toBe(originalElapsed)
    expect(clock.elapsedTime).toBe(4.2)
  })

  it('replays shader time alongside the frame clock and restores the renderer timer', () => {
    const clock = makeClock()
    const update = vi.fn()
    const shaderClock = { update, time: 23, deltaTime: 0.1 }
    const restore = installFixedClock(clock, 1 / 60, shaderClock)
    clock.getDelta()
    shaderClock.update()
    expect(shaderClock.time).toBe(clock.elapsedTime)
    expect(shaderClock.deltaTime).toBe(1 / 60)
    clock.elapsedTime = 0
    shaderClock.update()
    expect(shaderClock.time).toBe(0)
    expect(update).toHaveBeenCalledTimes(2)
    restore()
    expect(shaderClock).toEqual({ update, time: 23, deltaTime: 0.1 })
  })
})

describe('frame statistics', () => {
  it('reports median, p95, p99, max and the implied fps', () => {
    const samples = Array.from({ length: 100 }, (_, i) => i + 1) // 1..100 ms
    const s = frameStats(samples)
    expect(s.n).toBe(100)
    expect(s.median).toBe(51)
    expect(s.p95).toBe(96)
    expect(s.p99).toBe(100)
    expect(s.max).toBe(100)
    expect(s.fps).toBeCloseTo(1000 / 51, 6)
  })

  it('is order-independent and survives an empty sample', () => {
    expect(frameStats([9, 1, 5]).median).toBe(frameStats([5, 9, 1]).median)
    expect(frameStats([])).toEqual({ n: 0, median: 0, p95: 0, p99: 0, max: 0, fps: 0 })
  })

  it('flags a vsync-capped sample so the analysis is not misread', () => {
    expect(vsyncLikely(frameStats(Array(50).fill(16.7)))).toBe(true)
    expect(vsyncLikely(frameStats(Array(50).fill(8.33)))).toBe(true)
    expect(vsyncLikely(frameStats(Array(50).fill(24)))).toBe(false)
    expect(vsyncLikely(frameStats([]))).toBe(false)
  })
})

describe('which series is the trustworthy result', () => {
  it('GPU timestamps always win — they answer the geometry question', () => {
    // The point-276 regression is GEOMETRY: a config 40 % more expensive on
    // the GPU moves NEITHER a capped wall clock NOR the CPU time.
    expect(headlineSeries(true, true)).toBe('gpu')
    expect(headlineSeries(true, false)).toBe('gpu')
  })

  it('without GPU times a capped wall clock is worthless, so the CPU leads', () => {
    expect(headlineSeries(false, true)).toBe('cpu')
  })

  it('without GPU times an UNCAPPED wall clock is the end-to-end number', () => {
    expect(headlineSeries(false, false)).toBe('wall')
  })

  it('the note names the missing feature and warns that GPU cost is unmeasured', () => {
    const note = headlineNote('cpu', 'WebGL 2 backend has no timestamp queries')
    expect(note).toContain('WebGL 2 backend has no timestamp queries')
    expect(note).toMatch(/NOT measured/)
    expect(headlineNote('gpu', '')).toMatch(/vsync/)
    expect(headlineNote('wall', '')).toMatch(/end to end/)
  })
})

describe('scene-graph triangle breakdown', () => {
  const mesh = (name: string | undefined, verts: number, extra: Partial<BenchSceneNode> = {}): BenchSceneNode => ({
    name,
    isMesh: true,
    geometry: { attributes: { position: { count: verts } } },
    ...extra,
  })

  it('sums triangles per named system, instances multiplied', () => {
    const root: BenchSceneNode = {
      name: 'root',
      children: [
        { name: 'flora', children: [mesh(undefined, 30, { isInstancedMesh: true, count: 10 })] },
        { name: 'wildlife', children: [mesh(undefined, 30), mesh(undefined, 60)] },
      ],
    }
    const out = sceneTriangleBreakdown(root)
    expect(out.flora).toEqual({ tris: 100, meshes: 1 })
    expect(out.wildlife).toEqual({ tris: 30, meshes: 2 })
    expect(sceneTriangleTotals(root)).toEqual({ tris: 130, meshes: 3 })
  })

  it('prefers the index count and folds per-chunk names into one system row', () => {
    const root: BenchSceneNode = {
      children: [
        {
          name: 'terrain-chunk-3,7',
          children: [mesh(undefined, 999, { geometry: { index: { count: 300 }, attributes: { position: { count: 999 } } } })],
        },
        {
          name: 'terrain-chunk-4,7',
          children: [mesh(undefined, 999, { geometry: { index: { count: 300 }, attributes: { position: { count: 999 } } } })],
        },
      ],
    }
    const out = sceneTriangleBreakdown(root)
    expect(Object.keys(out)).toHaveLength(1)
    expect(Object.values(out)[0]).toEqual({ tris: 200, meshes: 2 })
  })

  it('skips invisible subtrees — they cost nothing', () => {
    const root: BenchSceneNode = {
      children: [
        { name: 'hidden', visible: false, children: [mesh(undefined, 300)] },
        { name: 'shown', children: [mesh(undefined, 300)] },
      ],
    }
    const out = sceneTriangleBreakdown(root)
    expect(out.hidden).toBeUndefined()
    expect(out.shown.tris).toBe(100)
  })

  it('falls back to the material for unnamed streamed geometry', () => {
    const root: BenchSceneNode = {
      children: [mesh(undefined, 300, { material: { name: 'water' } })],
    }
    expect(sceneTriangleBreakdown(root)['(unnamed) water']).toEqual({ tris: 100, meshes: 1 })
  })
})

describe('LOW-preset cost profile (point 293)', () => {
  const lowRow = (phase: BenchRow['phase'], sceneTriangles: BenchRow['sceneTriangles']): BenchRow => ({
    config: LOW_CONFIG_NAME,
    phase,
    frame: frameStats([16, 17, 18]),
    cpu: frameStats([3, 4, 5]),
    gpu: frameStats([6, 7, 8]),
    vsyncLikely: false,
    drawCalls: 210,
    triangles: 120000,
    sceneTriangles,
  })

  it('ranks the systems of a breakdown most-expensive-first by triangle share', () => {
    const ranked = rankSystemsByTriangles({
      flora: { tris: 300, meshes: 12 },
      terrain: { tris: 420, meshes: 169 },
      wildlife: { tris: 120, meshes: 8 },
    })
    expect(ranked.map((e) => e.system)).toEqual(['terrain', 'flora', 'wildlife'])
    expect(ranked[0]).toMatchObject({ tris: 420, meshes: 169 })
    // Shares sum to 1 and read as the expected percentages.
    expect(ranked.reduce((s, e) => s + e.pct, 0)).toBeCloseTo(1, 10)
    expect(Math.round(ranked[0].pct * 100)).toBe(50) // 420 / 840
  })

  it('breaks ties by name so the order is deterministic, and survives an empty scene', () => {
    const ranked = rankSystemsByTriangles({ b: { tris: 100, meshes: 1 }, a: { tris: 100, meshes: 1 } })
    expect(ranked.map((e) => e.system)).toEqual(['a', 'b'])
    expect(rankSystemsByTriangles({})).toEqual([])
  })

  it('builds the profile from the low rows, choosing the densest phase for the dominance line', () => {
    // The savanna phase is denser than the desert one, so it heads the digest.
    const rows: BenchRow[] = [
      { config: 'baseline', phase: 'savanna-standing' } as unknown as BenchRow,
      lowRow('savanna-standing', {
        terrain: { tris: 5000, meshes: 169 },
        flora: { tris: 3000, meshes: 12 },
        wildlife: { tris: 2000, meshes: 8 },
      }),
      lowRow('desert-standing', { terrain: { tris: 1000, meshes: 169 } }),
    ]
    const profile = buildLowProfile(rows, 2)
    expect(profile).not.toBeNull()
    // Only the LOW_CONFIG_NAME rows are profiled — the baseline row is ignored.
    expect(profile?.phases.map((p) => p.phase)).toEqual(['savanna-standing', 'desert-standing'])
    // The applied low preset is echoed into the report.
    expect(profile?.preset).toEqual(QUALITY_PRESETS.low)
    // The densest phase heads the dominance line, capped by topN.
    expect(profile?.headlinePhase).toBe('savanna-standing')
    expect(profile?.dominant).toHaveLength(2)
    expect(profile?.dominant[0]).toMatchObject({ system: 'terrain', tris: 5000 })
    expect(profile?.phases[0].totalTris).toBe(10000)
    expect(Math.round((profile?.dominant[0].pct ?? 0) * 100)).toBe(50) // 5000 / 10000
  })

  it('returns null when no low-preset rows are present', () => {
    expect(buildLowProfile([{ config: 'baseline' } as unknown as BenchRow])).toBeNull()
    expect(buildLowProfile([])).toBeNull()
  })

  it('formats the dominance line as "system pct %" pieces', () => {
    expect(
      formatDominance([
        { system: 'terrain', tris: 5000, meshes: 1, pct: 0.5 },
        { system: 'flora', tris: 3000, meshes: 1, pct: 0.3 },
      ]),
    ).toBe('terrain 50 %, flora 30 %')
  })

  it('emits a readable low-profile digest naming the dominant systems', () => {
    const profile = buildLowProfile([
      lowRow('savanna-standing', {
        terrain: { tris: 5000, meshes: 169 },
        flora: { tris: 3000, meshes: 12 },
      }),
    ])!
    const lines = lowProfileSummaryLines(profile)
    expect(lines.some((l) => l.includes('LOW PRESET PROFILE'))).toBe(true)
    const dominated = lines.find((l) => l.includes('dominated by'))
    expect(dominated).toContain('terrain 63 %') // 5000 / 8000
    expect(dominated).toContain('flora 38 %') // 3000 / 8000
    // The per-system rows are present under the phase.
    expect(lines.some((l) => l.includes('terrain') && l.includes('5000'))).toBe(true)
  })

  it('the report digest appends the low-profile section when a profile is present', () => {
    const report: BenchReport = {
      app: BENCH_APP,
      kind: 'render-benchmark',
      short: true,
      seed: BENCH_SEED,
      day: BENCH_DAY,
      dt: BENCH_DT,
      frames: benchFrameCounts(true),
      env: {
        userAgent: 'test-agent',
        backend: 'webgpu',
        adapter: 'Test Adapter',
        viewport: { width: 1440, height: 900 },
        devicePixelRatio: 2,
        build: 'production',
        commit: 'abc1234',
        startedAt: '2026-07-24T10:00:00.000Z',
      },
      gpuTiming: { available: true, reason: '' },
      headline: 'gpu',
      rows: [lowRow('savanna-standing', { terrain: { tris: 5000, meshes: 1 }, flora: { tris: 3000, meshes: 1 } })],
      lowProfile: buildLowProfile([
        lowRow('savanna-standing', { terrain: { tris: 5000, meshes: 1 }, flora: { tris: 3000, meshes: 1 } }),
      ]),
      durationMs: 100,
      aborted: false,
    }
    const withProfile = benchSummaryLines(report)
    expect(withProfile.some((l) => l.includes('LOW PRESET PROFILE'))).toBe(true)
    expect(withProfile.some((l) => l.includes('dominated by'))).toBe(true)
  })
})

describe('report shaping', () => {
  const report = (gpu = true): BenchReport => ({
    app: BENCH_APP,
    kind: 'render-benchmark',
    short: true,
    seed: BENCH_SEED,
    day: BENCH_DAY,
    dt: BENCH_DT,
    frames: benchFrameCounts(true),
    env: {
      userAgent: 'test-agent',
      backend: 'webgpu',
      adapter: 'Test Adapter',
      viewport: { width: 1440, height: 900 },
      devicePixelRatio: 2,
      build: 'production',
      commit: 'abc1234',
      startedAt: '2026-07-24T10:00:00.000Z',
    },
    gpuTiming: gpu ? { available: true, reason: '' } : { available: false, reason: 'WebGL 2 backend has no timestamp queries' },
    headline: headlineSeries(gpu, !gpu),
    rows: [
      {
        config: 'baseline',
        phase: 'savanna-standing',
        frame: frameStats([8, 9, 10]),
        cpu: frameStats([3, 4, 5]),
        gpu: gpu ? frameStats([6, 6.5, 7]) : null,
        vsyncLikely: !gpu,
        drawCalls: 412,
        triangles: 1234567,
        sceneTriangles: { terrain: { tris: 847076, meshes: 169 } },
      },
    ],
    lowProfile: null,
    durationMs: 12345,
    aborted: false,
  })

  it('prints the measured pixel ratio per row, a dash for an older report', () => {
    const r = report()
    expect(benchSummaryLines(r).at(-1)).toMatch(/—$/)
    r.rows[0].pixelRatio = 1.25
    expect(benchSummaryLines(r).at(-1)).toMatch(/1\.25$/)
    expect(benchSummaryLines(r)[4]).toMatch(/dpr$/)
  })

  it('names the file with the date and the backend', () => {
    expect(benchFilename('webgpu', new Date(2026, 6, 24))).toBe('hoa-bench-2026-07-24-webgpu.json')
    expect(benchFilename('webgl2', new Date(2026, 0, 3))).toBe('hoa-bench-2026-01-03-webgl2.json')
    expect(benchFilename('', new Date(2026, 0, 3))).toBe('hoa-bench-2026-01-03-unknown.json')
  })

  it('writes a human-readable digest naming the environment and every row', () => {
    const lines = benchSummaryLines(report())
    expect(lines[0]).toContain('render benchmark')
    expect(lines[1]).toContain('webgpu')
    expect(lines[1]).toContain('1440x900')
    expect(lines[1]).toContain('abc1234')
    expect(lines[2]).toContain('seed')
    // The series to read comes BEFORE the table, not as a footnote.
    expect(lines[3]).toContain('HEADLINE: gpu')
    expect(lines[4]).toContain('gpu')
    expect(lines.some((l) => l.includes('baseline') && l.includes('savanna-standing'))).toBe(true)
    expect(lines).toHaveLength(6) // 3 header lines + headline + table head + one row
  })

  it('lists the settlement row beside the travel phases, column-aligned (point 1561)', () => {
    const r = report()
    const travel = r.rows[0]
    r.rows.push({ ...travel, phase: 'settlement-standing', place: BENCH_SETTLEMENT_PLACE, frame: frameStats([200, 200, 200]) })
    const lines = benchSummaryLines(r)
    const travelLine = lines.find((l) => l.includes('savanna-standing')) ?? ''
    const settlementLine = lines.find((l) => l.includes('settlement-standing')) ?? ''
    expect(settlementLine).toMatch(/^baseline\s+settlement-standing\s+5\.0\s/)
    // The longest phase name keeps a gap, so every column stays aligned.
    expect(settlementLine.length).toBe(travelLine.length)
    expect(lines[4].indexOf('fps') + 3).toBe(settlementLine.indexOf('5.0') + 3)
    // The JSON keeps the row's place as the evidence it stood in the settlement.
    const parsed = JSON.parse(benchReportJson(r)) as BenchReport
    expect(parsed.rows.map((row) => row.phase)).toEqual(['savanna-standing', 'settlement-standing'])
    expect(parsed.rows[1].place).toBe('cairo')
  })

  it('prints the GPU column where it exists and a dash where it does not', () => {
    const withGpu = benchSummaryLines(report()).at(-1) ?? ''
    expect(withGpu).toContain('6.50') // the gpu median of [6, 6.5, 7]
    const withoutGpu = benchSummaryLines(report(false))
    expect(withoutGpu[3]).toContain('HEADLINE: cpu')
    expect(withoutGpu[3]).toContain('WebGL 2 backend has no timestamp queries')
    expect(withoutGpu.at(-1)).toContain('—')
    expect(withoutGpu.at(-1)).toContain('[vsync-capped]')
  })

  it('is valid JSON that leads with the digest and states the GPU availability', () => {
    const json = benchReportJson(report())
    const parsed = JSON.parse(json) as {
      summary: string[]
      rows: Array<{ gpu: unknown }>
      gpuTiming: { available: boolean }
      headline: string
    }
    expect(Object.keys(parsed)[0]).toBe('summary')
    expect(parsed.summary.length).toBeGreaterThan(3)
    expect(parsed.rows).toHaveLength(1)
    expect(parsed.gpuTiming.available).toBe(true)
    expect(parsed.headline).toBe('gpu')
    expect(parsed.rows[0].gpu).not.toBeNull()

    // Unavailable is FLAGGED, never fabricated.
    const none = JSON.parse(benchReportJson(report(false))) as {
      rows: Array<{ gpu: unknown }>
      gpuTiming: { available: boolean; reason: string }
      headline: string
    }
    expect(none.gpuTiming).toEqual({ available: false, reason: 'WebGL 2 backend has no timestamp queries' })
    expect(none.headline).toBe('cpu')
    expect(none.rows[0].gpu).toBeNull()
  })

  it('carries the per-pass GPU breakdown per row and in the digest (point 1549)', () => {
    const r = report()
    r.gpuPassTiming = { available: true, reason: '' }
    r.rows[0].gpuPasses = {
      frames: 2,
      emptyFrames: 0,
      passes: [
        { pass: 'ShadowMap', order: 1, frames: 2, median: 2, mean: 2 },
        { pass: 'output', order: 2, frames: 2, median: 4.5, mean: 4.5 },
      ],
    }
    const lines = benchSummaryLines(r)
    const head = lines.findIndex((l) => l.startsWith('GPU PASS BREAKDOWN'))
    // After the sweep table, one line per row.
    expect(head).toBe(7)
    expect(lines[head + 1]).toBe('  baseline / savanna-standing: ShadowMap 2.00 | output 4.50')
    const parsed = JSON.parse(benchReportJson(r)) as {
      gpuPassTiming: { available: boolean }
      rows: Array<{ gpuPasses: { frames: number; passes: Array<{ pass: string }> } }>
    }
    expect(parsed.gpuPassTiming.available).toBe(true)
    expect(parsed.rows[0].gpuPasses.frames).toBe(2)
    expect(parsed.rows[0].gpuPasses.passes.map((p) => p.pass)).toEqual(['ShadowMap', 'output'])
  })

  it('states an unavailable breakdown with its reason and no row fakes one', () => {
    const r = report(false)
    r.gpuPassTiming = { available: false, reason: 'WebGL 2 backend has no timestamp queries' }
    r.rows[0].gpuPasses = null
    expect(benchSummaryLines(r).at(-1)).toBe('GPU PASS BREAKDOWN: unavailable — WebGL 2 backend has no timestamp queries')
    const parsed = JSON.parse(benchReportJson(r)) as { rows: Array<{ gpuPasses: unknown }> }
    expect(parsed.rows[0].gpuPasses).toBeNull()
  })

  it('estimates the remaining time from the pace so far', () => {
    expect(benchRemainingMs(100, 300, 1000)).toBe(2000)
    expect(benchRemainingMs(0, 300, 0)).toBe(0)
    expect(benchRemainingMs(300, 300, 5000)).toBe(0)
  })

  it('formats a duration as m:ss', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(9000)).toBe('0:09')
    expect(formatDuration(125000)).toBe('2:05')
  })
})

describe('settlement readiness and the later-entry path (point 1561)', () => {
  withWorld()
  it('waits for a held, non-zero triangle count before sampling a settlement', () => {
    const { stableFrames, tolerance } = benchReadyBudget(false)
    // The short-mode WebGL 2 baseline row measured 3019 triangles mid-build.
    const building = [0, 0, 3019, 3019, 40000, 76000, 120000, 153000]
    expect(benchTrisStable(building, stableFrames, tolerance)).toBe(false)
    const standing = [...building, ...Array.from({ length: stableFrames }, (_, i) => 153000 + (i % 2) * 500)]
    expect(benchTrisStable(standing, stableFrames, tolerance)).toBe(true)
    expect(benchTrisStable(Array(stableFrames).fill(0), stableFrames, tolerance)).toBe(false)
    expect(benchTrisStable([153000, 153000, 3019, 153000], 4, tolerance)).toBe(false)
  })

  it('counts stability only over frames drawn with a warm pipeline set', () => {
    const { stableFrames, tolerance } = benchReadyBudget(true)
    // WebGL 2 first entry: flat 6031 triangles while pipelines still compile.
    let h: number[] = []
    for (let i = 0; i < stableFrames * 3; i++) h = benchReadinessPush(h, 6031, false)
    expect(benchTrisStable(h, stableFrames, tolerance)).toBe(false)
    h = benchReadinessPush(h, 254000, true)
    expect(h).toEqual([254000])
    for (let i = 1; i < stableFrames; i++) h = benchReadinessPush(h, 254000, true)
    expect(benchTrisStable(h, stableFrames, tolerance)).toBe(true)
    expect(benchReadinessPush(h, 254000, false)).toEqual([])
  })

  it('counts no readiness frame while the outgoing travel scene is still mounted', () => {
    const { stableFrames, tolerance } = benchReadyBudget(true)
    const idle = { pending: 0, queued: 0 }
    let h: number[] = []
    // Stable travel triangles with idle pipelines must not open the gate.
    for (let i = 0; i < stableFrames * 3; i++) h = benchReadinessPush(h, 1668873, benchFrameReady(true, idle))
    expect(benchTrisStable(h, stableFrames, tolerance)).toBe(false)
    for (let i = 0; i < stableFrames; i++) h = benchReadinessPush(h, 718139, benchFrameReady(false, idle))
    expect(benchTrisStable(h, stableFrames, tolerance)).toBe(true)
    expect(benchFrameReady(false, { pending: 1, queued: 0 })).toBe(false)
    expect(benchFrameReady(false, { pending: 0, queued: 2 })).toBe(false)
    expect(benchFrameReady(false, null)).toBe(true)
  })

  it('caps the readiness wait, the short run tighter than the full one', () => {
    const full = benchReadyBudget(false)
    const short = benchReadyBudget(true)
    expect(short.maxFrames).toBeLessThan(full.maxFrames)
    for (const b of [full, short]) expect(b.maxFrames).toBeGreaterThan(b.stableFrames)
  })

  it('enters Cairo silently: no journal entry, no bounty, no money, no checkpoint', () => {
    freshGame()
    balance.randomEventsEnabled = false
    g().leavePlace()
    useGame.setState({ pendingBounties: [{ kind: 'landmark', id: 'giza' }] })
    localStorage.clear()
    for (let pass = 0; pass < 2; pass++) {
      const journal = g().journal.length
      const money = g().money
      expect(benchEnterPlace(BENCH_SETTLEMENT_PLACE)).toEqual({ journal: 0, money: 0 })
      expect(g().mode).toBe('place')
      expect(g().placeId).toBe(BENCH_SETTLEMENT_PLACE)
      expect({ journal: g().journal.length, money: g().money }).toEqual({ journal, money })
      expect(g().pendingBounties).toEqual([])
      expect(localStorage.length).toBe(0)
      g().leavePlace()
    }
    // The ordinary re-entry the stubs suppress: a port writes both.
    g().enterPlace(BENCH_SETTLEMENT_PLACE)
    expect(localStorage.length).toBeGreaterThan(0)
    balance.randomEventsEnabled = true
  })
})

describe('benchStandingReady', () => {
  it('readies an empty probe on warm frames although it draws no triangles', () => {
    expect(benchStandingReady([0, 0, 0, 0, 0, 0], 6, true, 6, 0.02)).toBe(true)
    expect(benchStandingReady([0, 0, 0], 3, true, 6, 0.02)).toBe(false)
  })
  it('keeps the triangle-stability rule for a probe that draws geometry', () => {
    expect(benchStandingReady([0, 0, 0, 0, 0, 0], 6, false, 6, 0.02)).toBe(false)
    expect(benchStandingReady([500, 500, 500, 500, 500, 500], 6, false, 6, 0.02)).toBe(true)
  })
})
