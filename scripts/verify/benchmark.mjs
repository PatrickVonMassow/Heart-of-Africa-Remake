// Headless verification for the in-game render benchmark (design.md §21.1,
// F8; CLAUDE.md §7.1 pt. 20): the browser-only half. The sweep plan, the
// fixed-timestep clock, the statistics and the report shaping are pure-tested
// in src/systems/benchmark.test.ts; the F8 binding and the localized overlay
// in src/ui/BenchmarkOverlay.test.tsx. What needs a real browser is the RUN:
// F8 in the `?bench=short` mode must drive the live scene through every config
// of the route, publish one report row per config × phase (with the GPU series
// measured on WebGPU and honestly flagged unavailable on the WebGL 2 lane), put
// the progress modal up while it runs — and afterwards leave the game as it was,
// Math.random included (the run installs a seeded PRNG over it, and a leaked
// one would silently derandomise every later session).
import { launchVerifyBrowser, assertBackend } from './_browser.mjs'
import { frameShutter, waitForSceneReady } from './frameSubject.mjs'
import { fileURLToPath } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import { readdirSync, readFileSync } from 'node:fs'
import { isWallCap, unmeasuredLine } from './load-proof-core.mjs'
import { FIXED_ROUTE_BUDGET_MS, formatBenchmarkTimings, judgeBenchmarkRoute } from './benchmark-route.mjs'
import { verifiedBase } from './server-stamp.mjs'
import { sectionGate } from './sections.mjs'

const BASE = await verifiedBase()
const OUT = fileURLToPath(new URL('../../verification/', import.meta.url))
const sections = sectionGate()
const { section } = sections
if (sections.banner()) console.log(sections.banner())
let failures = 0
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${sections.tag()}${detail ? ' — ' + detail : ''}`)
  if (!ok) failures++
}

/** Resident memory of the running Chrome GPU processes in MiB; null where /proc has none. */
const gpuProcessMiB = () => {
  try {
    const sizes = readdirSync('/proc').filter((pid) => /^\d+$/.test(pid)).flatMap((pid) => {
      try {
        if (!readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=gpu-process')) return []
        return [Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0) / 1024]
      } catch { return [] }
    })
    return sizes.length ? Math.round(sizes.reduce((sum, size) => sum + size, 0)) : null
  } catch { return null }
}

const browser = await launchVerifyBrowser()
// A dpr > 1 viewport (the user's notebook runs at 1.25), so a capped preset
// row measurably differs from a native one (point 1541).
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.25 })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push(String(e)))

// Boot without the URL autostart so F8 owns the start and the before snapshot.
await page.goto(BASE)
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => window.__game && window.__ui && window.__renderer, null, { timeout: 60000 })
const { isWebGPU } = await assertBackend(page)
await page.waitForTimeout(3000)
await page.evaluate(() => {
  window.__game.getState().setJournalOpen(false)
  window.__game.getState().leavePlace()
})
await page.waitForFunction(() => window.__rivers, null, { timeout: 60000 })

if (section('fixed-route')) {
  // Deliberately NON-default settings, so "restored afterwards" means restored to
  // what the player had — not merely reset to the defaults the benchmark uses.
  const BEFORE = await page.evaluate(() => {
    const ui = window.__ui.getState()
    // Exercise sun-shadow restoration even on adapters that start at Low.
    ui.setDetailLevel('medium')
    ui.setShadowsEnabled(true)
    ui.setSsaoEnabled(false)
    ui.setWheelZoomEnabled(true)
    ui.setTravelZoom(1.5)
    ui.setJournalDnd(false)
    window.__ui.setState({ terrainBaseScaleOverride: 0.8 })
    window.__balance.travelSpeed = 7.25
    window.__origRandom = Math.random
    const s = window.__ui.getState()
    const g = window.__game.getState()
    return {
      detailLevel: s.detailLevel,
      ssaoEnabled: s.ssaoEnabled,
      traaEnabled: s.traaEnabled,
      shadowsEnabled: s.shadowsEnabled,
      shadowMapHalf: s.shadowMapHalf,
      terrainBaseScaleOverride: s.terrainBaseScaleOverride,
      travelZoom: s.travelZoom,
      journalDnd: s.journalDnd,
      travelSpeed: window.__balance.travelSpeed,
      randomEvents: window.__balance.randomEventsEnabled,
      deadline: window.__balance.deadline.enabled,
      seed: g.seed,
      day: g.day,
    }
  })

  // --- F8 starts the run, the modal comes up -----------------------------------
  await page.evaluate(async () => {
    const { captureBenchmarkPhaseTimings } = await import('/src/systems/benchmarkRun.ts')
    const { benchProgress, benchReport } = window.__ui.getState()
    if (benchProgress !== null || benchReport !== null) throw new Error('benchmark already started before F8')
    const capture = captureBenchmarkPhaseTimings()
    let reportAt = null
    let aborted = false
    const unsubscribe = window.__ui.subscribe((state, previous) => {
      if (state.benchReport === null || state.benchReport === previous.benchReport) return
      reportAt = performance.now()
      aborted = state.benchReport.aborted
    })
    window.__readBenchRoute = () => {
      unsubscribe()
      capture.stop()
      delete window.__readBenchRoute
      return { phases: capture.phases, startedAt, reportAt, aborted, observedAt: performance.now() }
    }
    // The HUD reads autostart at mount. The runner reads the short frame counts
    // at F8, so set the short mode after the game has mounted.
    const url = new URL(location.href)
    url.searchParams.set('bench', 'short')
    history.replaceState(history.state, '', url)
    const startedAt = performance.now()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8' }))
  })
  // The controller bounds the waits. Publication is judged on the page clock,
  // from F8, even if a Playwright poll observes the report later.
  const routeDeadline = performance.now() + FIXED_ROUTE_BUDGET_MS
  const routeLeft = () => Math.max(1, routeDeadline - performance.now())
  await page.waitForFunction(() => window.__ui.getState().benchProgress !== null, null, { timeout: 60000 })
  const modalUp = await page.locator('.bench-progress').count()
  check('the progress modal is up while the benchmark runs', modalUp === 1, `${modalUp} modal(s)`)
  const progressNames = await page.evaluate(() => {
    const p = window.__ui.getState().benchProgress
    return { phase: p.phase, total: p.framesTotal }
  })
  check(
    'the progress names the route phase and the fixed total frame count',
    typeof progressNames.phase === 'string' && progressNames.total > 0,
    JSON.stringify(progressNames),
  )

  // --- the sweep finishes with one row per config × phase ----------------------
  const wallCapToNull = (err) => {
    if (!isWallCap(err)) throw err
    return null
  }
  // The climate-haze-off lever, live (point 1542): its desert phase must draw no
  // haze, and the next config ('all-off', haze on) must draw it again. The
  // desert is the only route phase with haze, so both samples are taken there.
  // One poll reads config, phase and haze together, so a sample never comes from
  // a later phase; `want` waits within the phase, `{ missed }` once it has ended.
  const hazeIn = (config, wantShown) =>
    page
      .waitForFunction(
        ({ c, want }) => {
          const s = window.__ui.getState()
          const p = s.benchProgress
          if (p && p.config === c && p.phase === 'desert-standing') {
            window.__hazePhaseSeen = c
            const shown = window.__climate.hazeShown()
            return want === null || shown === want ? { enabled: window.__climate.hazeEnabled(), shown } : null
          }
          return window.__hazePhaseSeen === c || s.benchReport !== null ? { missed: true } : null
        },
        { c: config, want: wantShown },
        { timeout: routeLeft(), polling: 50 },
      )
      .then((h) => h.jsonValue(), wallCapToNull)
  // Each sample is judged as soon as it returns, so a later timeout cannot
  // suppress an observed failure.
  const hazeOff = await hazeIn('climate-haze-off', null)
  if (hazeOff) {
    check('climate-haze-off hides the ground haze in its desert phase', hazeOff.enabled === false && hazeOff.shown === false, JSON.stringify(hazeOff))
  }
  const hazeBack = hazeOff ? await hazeIn('all-off', true) : null
  if (hazeBack) {
    check('the next config draws the ground haze again in its desert phase', hazeBack.shown === true, JSON.stringify(hazeBack))
  }
  await page.waitForFunction(() => window.__ui.getState().benchReport !== null, null, { timeout: routeLeft() }).catch(wallCapToNull)
  const trace = await page.evaluate(() => window.__readBenchRoute())
  const route = judgeBenchmarkRoute(trace, FIXED_ROUTE_BUDGET_MS, progressNames.total)
  for (const line of formatBenchmarkTimings(route, FIXED_ROUTE_BUDGET_MS)) console.log(line)
  const routeName = 'the fixed-frame benchmark route completes and reports'
  if (route.verdict === 'unmeasured') console.log(unmeasuredLine(routeName, route.reason))
  else {
    const duration = `${route.elapsedMs.toFixed(0)} ms of a ${FIXED_ROUTE_BUDGET_MS} ms budget`
    const detail = trace.aborted ? 'the run reported an abort' : [duration, route.reason].filter(Boolean).join(' — ')
    check(routeName, route.done, detail)
  }
  if (!route.done) {
    check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
    await browser.close()
    if (failures > 0) console.log(`${failures} CHECK(S) FAILED`)
    if (route.verdict === 'unmeasured') console.log('unmeasured checks: 1 (report checks did not run; not both-backend coverage)')
    process.exit(failures === 0 ? 0 : 1)
  }
  if (hazeOff === null || hazeBack === null) check('both desert haze observations were captured', false)
  const result = await page.evaluate(() => {
    const file = window.__ui.getState().benchReport
    return { filename: file.filename, aborted: file.aborted, report: JSON.parse(file.json) }
  })
  const report = result.report
  const reportDir = new URL('../../local/verify-benchmark/', import.meta.url)
  await mkdir(reportDir, { recursive: true })
  const reportPath = fileURLToPath(new URL(`${report.env.commit}-${report.env.backend}.json`, reportDir))
  await writeFile(reportPath, JSON.stringify(report, null, 2))
  console.log(`BENCHMARK REPORT ${reportPath}`)
  // The EXPECTED sweep comes from the shipped plan, never from the rows it judges:
  // a config missing from both the rows and the digest must still fail.
  const sweep = await page.evaluate(async () => {
    const m = await import('/src/systems/benchmark.ts')
    return {
      configs: [...m.BENCH_CONFIGS.map((c) => c.name), ...m.BENCH_PRESET_LEVELS.map((l) => m.PRESET_CONFIG_NAMES[l])],
      phases: m.BENCH_PHASES.map((p) => p.name),
    }
  })
  const configs = sweep.configs
  const phases = sweep.phases
  const timedPhases = route.rows.filter((row) => row.complete).length
  const expectedTimings = (configs.length + 1) * phases.length
  check('the timing trace covers every phase including warm-up', timedPhases === expectedTimings, `${timedPhases}/${expectedTimings} phases timed`)
  check('the run completed without an abort', result.aborted === false)
  check(
    'the complete sweep reports no failed phases',
    Array.isArray(report.issues) && report.issues.every((issue) => issue.status === 'warning'),
    JSON.stringify(report.issues),
  )
  check(
    'one report row per config and phase',
    report.rows.length === configs.length * phases.length && configs.length >= 10 && phases.length === 4,
    `${report.rows.length} rows, ${configs.length} configs, ${phases.length} phases`,
  )
  // Point 1561: the settlement phase stands INSIDE the port city for every
  // config, the presets included — judged by the state the row recorded at the
  // end of its sample, not by the phase name.
  const settlementRows = report.rows.filter((r) => r.phase === 'settlement-standing')
  check(
    'every config, the low preset included, has a settlement row measured inside Cairo',
    settlementRows.length === configs.length && configs.includes('low-preset') &&
      settlementRows.every((r) => r.place === 'cairo') &&
      report.rows.filter((r) => r.phase !== 'settlement-standing').every((r) => r.place === null),
    `${settlementRows.length}/${configs.length} rows, places ${JSON.stringify([...new Set(report.rows.map((r) => r.place))])}`,
  )
  // Exactly ONE row and ONE digest line per (config, phase): a remount race or a
  // doubled phase would add a row the count check above could balance away.
  const pairKeys = report.rows.map((r) => `${r.config}|${r.phase}`)
  const digestKeys = report.summary
    .map((l) => l.match(/^(\S+)\s+(savanna-standing|desert-standing|savanna-driving|settlement-standing)\s/))
    .filter(Boolean)
    .map((m) => `${m[1]}|${m[2]}`)
  const pairsOnce = (keys) => configs.every((c) => phases.every((ph) => keys.filter((k) => k === `${c}|${ph}`).length === 1))
  check(
    'one row and one digest line per (config, phase), the settlement included',
    new Set(pairKeys).size === pairKeys.length && pairsOnce(pairKeys) && pairsOnce(digestKeys) && digestKeys.length === pairKeys.length,
    `${pairKeys.length} rows, ${new Set(pairKeys).size} distinct, ${digestKeys.length} digest lines`,
  )
  // The silent later entry: no journal entry, no money, and the readiness wait
  // reached a standing scene for every settlement row (no cap hit).
  check(
    'every settlement entry added no journal entry and paid nothing',
    settlementRows.every((r) => r.entryCost?.journal === 0 && r.entryCost?.money === 0),
    JSON.stringify([...new Set(settlementRows.map((r) => JSON.stringify(r.entryCost ?? null)))]),
  )
  check(
    'every settlement row was sampled after its scene stood (no readiness timeout)',
    settlementRows.every((r) => r.readyTimeout === false),
    `${settlementRows.filter((r) => r.readyTimeout !== false).length} row(s) flagged`,
  )
  check(
    'every row carries frame-time statistics, draw calls and triangles',
    report.rows.every((r) => r.frame.n > 0 && r.frame.median >= 0 && r.cpu.n > 0 && r.drawCalls > 0 && r.triangles > 0),
    JSON.stringify(report.rows[0]?.frame ?? null),
  )
  check(
    'every row carries a scene-graph triangle breakdown',
    report.rows.every((r) => Object.keys(r.sceneTriangles).length > 0),
  )
  // GPU time is the series that answers the geometry question under vsync — it
  // must be MEASURED where the backend can (WebGPU + timestamp-query) and
  // FLAGGED, never fabricated, where it cannot (the WebGL 2 lane).
  const gpuRows = report.rows.filter((r) => r.gpu !== null)
  if (report.env.backend === 'webgl2') {
    check(
      'WebGL 2: GPU timing is flagged unavailable with a reason, and no row fakes one',
      report.gpuTiming.available === false && report.gpuTiming.reason.length > 0 && gpuRows.length === 0,
      `${report.gpuTiming.reason} / ${gpuRows.length} rows with gpu`,
    )
  } else {
    check(
      'WebGPU: real GPU timestamps were measured for every row',
      report.gpuTiming.available === true && gpuRows.length === report.rows.length && gpuRows.every((r) => r.gpu.n > 0 && r.gpu.median > 0),
      `${gpuRows.length}/${report.rows.length} rows, reason "${report.gpuTiming.reason}"`,
    )
  }
  // Point 1549: the per-pass GPU split follows the same honesty rule — present
  // per row where the pool resolved passes, otherwise flagged with a reason.
  const passRows = report.rows.filter((r) => r.gpuPasses != null)
  if (report.gpuTiming.available === true) {
    // Real whole-frame timestamps exist, so the split MUST exist too — an
    // "unavailable" here is a broken capture, not an honest flag.
    check(
      'WebGPU: the per-pass breakdown is measured wherever GPU timestamps are',
      report.gpuPassTiming?.available === true && passRows.length === gpuRows.length,
      `${passRows.length}/${gpuRows.length} rows, reason "${report.gpuPassTiming?.reason}"`,
    )
    // Totals and passes cover the SAME frames (a stale resolve records neither).
    check(
      'WebGPU: every breakdown covers exactly the frames of its GPU series',
      passRows.every((r) => r.gpu !== null && r.gpuPasses.frames === r.gpu.n && r.gpuPasses.passes.length > 0),
      passRows.filter((r) => r.gpu === null || r.gpuPasses.frames !== r.gpu.n).slice(0, 3).map((r) => `${r.config}/${r.phase} ${r.gpuPasses.frames} vs ${r.gpu?.n}`).join(' | '),
    )
    // Matching counts alone pass a capture whose frames resolved a total but no
    // pass; every measured frame must carry its passes, and the scene pass must
    // run in every one of them.
    const sceneFrames = (r) => r.gpuPasses.passes.find((p) => p.pass === 'output')?.frames ?? 0
    const holes = passRows.filter((r) => r.gpuPasses.emptyFrames !== 0 || sceneFrames(r) !== r.gpuPasses.frames)
    check(
      'WebGPU: every measured frame resolved its passes, the scene pass included',
      holes.length === 0,
      holes.slice(0, 3).map((r) => `${r.config}/${r.phase} empty ${r.gpuPasses.emptyFrames}, output ${sceneFrames(r)}/${r.gpuPasses.frames}`).join(' | '),
    )
    // Every pass is named after its target, never the generic call fallback.
    const generic = passRows.flatMap((r) => r.gpuPasses.passes.filter((p) => /^pass \d+$/.test(p.pass)).map((p) => `${r.config}/${r.phase} ${p.pass}`))
    check('WebGPU: every pass carries its render-target label', generic.length === 0, generic.slice(0, 3).join(' | '))
    // The real order: with sun shadows on, a shadow map is submitted before the
    // scene pass that samples it (the call index once reversed this).
    const baseRows = passRows.filter((r) => r.config === 'baseline')
    const shadowFirst = (r) => {
      const shadow = r.gpuPasses.passes.find((p) => p.pass.startsWith('ShadowMap'))
      const scene = r.gpuPasses.passes.find((p) => p.pass === 'output')
      return !!shadow && !!scene && shadow.order < scene.order
    }
    check(
      'WebGPU: the baseline rows submit a shadow map before the scene pass',
      baseRows.length === phases.length && baseRows.every(shadowFirst),
      baseRows.map((r) => `${r.phase}: ${r.gpuPasses.passes.map((p) => p.pass).join(' > ')}`).join(' | '),
    )
  } else {
    check(
      'the per-pass GPU breakdown is flagged unavailable with a reason, and no row fakes one',
      report.gpuPassTiming?.available === false && report.gpuPassTiming.reason.length > 0 && passRows.length === 0 &&
        report.summary.some((l) => l.startsWith('GPU PASS BREAKDOWN: unavailable')),
      `${report.gpuPassTiming?.reason} / ${passRows.length} rows with passes`,
    )
  }
  // The levers must BITE, judged by the real signal (the rendered geometry), not
  // by the config object agreeing with itself: a mis-named override key once left
  // point 209's refinement fully on while the report claimed it off.
  const desertRow = (config) => report.rows.find((r) => r.config === config && r.phase === 'desert-standing')
  const baseDesert = desertRow('baseline')
  const heaviest = Object.entries(baseDesert?.sceneTriangles ?? {}).sort((a, b) => b[1].tris - a[1].tris)[0]
  const terrainTris = (row) => row?.sceneTriangles?.[heaviest?.[0]]?.tris ?? 0
  for (const config of ['terrain-refine-off', 'terrain-cap-84']) {
    const cut = terrainTris(baseDesert) - terrainTris(desertRow(config))
    check(
      `the ${config} lever really cuts the terrain geometry`,
      cut > 0,
      `${terrainTris(baseDesert)} -> ${terrainTris(desertRow(config))} (${heaviest?.[0]})`,
    )
  }
  // The config after a settlement phase (point 1561): terrain-refine-off follows
  // dpr-1's Cairo row, and TravelScene's remount rewrites the refine setting —
  // its FIRST phase, savanna-standing, must already show the cut.
  const savannaRow = (config) => report.rows.find((r) => r.config === config && r.phase === 'savanna-standing')
  // Both rows must carry the terrain group: a missing or renamed group would
  // otherwise pass as a cut.
  // The group is named, not inferred from the largest one.
  const savannaTerrain = (row) => row?.sceneTriangles?.['travel-terrain']?.tris
  const [savBase, savCut] = [savannaTerrain(savannaRow('baseline')), savannaTerrain(savannaRow('terrain-refine-off'))]
  check(
    'terrain-refine-off also cuts the savanna terrain right after the settlement',
    typeof savBase === 'number' && typeof savCut === 'number' && savBase - savCut > 0,
    `${savBase} -> ${savCut} (travel-terrain)`,
  )

  check(
    'the report names the series to read, consistent with the GPU availability',
    ['gpu', 'cpu', 'wall'].includes(report.headline) && (report.headline === 'gpu') === report.gpuTiming.available,
    `headline ${report.headline}, gpu ${report.gpuTiming.available}`,
  )
  check(
    'the digest states the headline series before the table',
    report.summary.some((l) => l.startsWith('HEADLINE:')),
  )
  check(
    'the result panel names the trustworthy series to the player',
    (await page.locator('.bench-headline').count()) === 1,
  )
  check(
    'the report names the environment (backend, viewport, build)',
    ['webgpu', 'webgl2'].includes(report.env.backend) &&
      report.env.viewport.width === 1440 &&
      typeof report.env.userAgent === 'string' &&
      typeof report.env.commit === 'string',
    `${report.env.backend} ${report.env.adapter}`,
  )
  check(
    'the file is named with the date and the backend',
    /^hoa-bench-\d{4}-\d{2}-\d{2}-(webgpu|webgl2)\.json$/.test(result.filename),
    result.filename,
  )
  // --- point 1524: every graphics level measured, each row naming its pixel ratio
  for (const name of ['high-preset', 'medium-preset']) {
    const n = report.rows.filter((r) => r.config === name).length
    check(`the sweep includes the ${name} pass (one row per phase)`, n === phases.length, `${n} ${name} rows`)
  }
  // Point 1541: low caps at 0.5, medium at one pixel per CSS pixel, high keeps the native 1.25.
  const presetRatios = (name) => JSON.stringify([...new Set(report.rows.filter((r) => r.config === name).map((r) => r.pixelRatio))])
  check(
    'the low/medium/high preset rows render at pixel ratio 0.50 / 1.00 / the native 1.25',
    presetRatios('low-preset') === '[0.5]' && presetRatios('medium-preset') === '[1]' && presetRatios('high-preset') === '[1.25]',
    `low ${presetRatios('low-preset')}, medium ${presetRatios('medium-preset')}, high ${presetRatios('high-preset')}`,
  )
  check(
    'every row records the pixel ratio it was measured at',
    report.rows.every((r) => typeof r.pixelRatio === 'number' && r.pixelRatio > 0),
    JSON.stringify([...new Set(report.rows.map((r) => r.pixelRatio))]),
  )
  // --- point 293: the LOW-preset per-system cost ranking -----------------------
  const low = report.lowProfile
  const lowRows = report.rows.filter((r) => r.config === 'low-preset')
  check(
    'the sweep includes the low-preset profiling pass (one row per phase)',
    lowRows.length === phases.length,
    `${lowRows.length} low-preset rows`,
  )
  const diagnosticRows = report.rows.filter((row) => Array.isArray(row.frameDiagnostics))
  check(
    'frame diagnostics cover exactly the three low-preset travel rows',
    diagnosticRows.length === 3 && diagnosticRows.every((row) => row.config === 'low-preset' && row.place === null),
    diagnosticRows.map((row) => `${row.config}/${row.phase}`).join(', '),
  )
  for (const row of diagnosticRows) {
    const frames = row.frameDiagnostics
    const intervals = frames.slice(0, -1).map((frame) => frame.frameMs)
    const isTime = (ms) => Number.isFinite(ms) && ms >= 0
    check(
      `LOW ${row.phase}: frame diagnostics preserve sample order, wall intervals, CPU phases and upload bytes`,
      frames.length === report.frames.sample && frames.at(-1)?.frameMs === null &&
        intervals.length === row.frame.n && intervals.every((ms) => isTime(ms) && ms > 0) &&
        Math.max(...intervals) === row.frame.max &&
        frames.every((frame, i) => {
          const { updateMs, sceneMs, postMs } = frame.cpuPhases ?? {}
          const { terrain, dressing } = frame.uploadBytes ?? {}
          return frame.frame === i + 1 && [updateMs, sceneMs, postMs].every(isTime) &&
            Math.abs(updateMs + sceneMs + postMs - frame.cpuMs) < 0.001 &&
            [terrain, dressing].every((bytes) => Number.isSafeInteger(bytes) && bytes >= 0)
        }),
      `${frames.length} frames, longest interval ${Math.max(...intervals)} ms`,
    )
    const resolved = frames.filter((frame) => Array.isArray(frame.gpuPasses))
    check(
      `LOW ${row.phase}: GPU pass samples are aligned with the diagnostic frames`,
      report.env.backend === 'webgl2' || report.gpuTiming.available !== true || report.gpuPassTiming?.available !== true
        ? frames.every((frame) => frame.gpuPasses === null)
        : resolved.length === frames.length && resolved.length === row.gpuPasses?.frames &&
          resolved.every(({ gpuPasses }) => gpuPasses.some(({ pass }) => pass === 'output') &&
            gpuPasses.every(({ call, ms }, i) => call === i + 1 && isTime(ms))),
      `${resolved.length}/${frames.length} frames with pass timings`,
    )
  }

  // Reference: e503fac, local/sehrLangsamerPC2.json, full WebGPU run. The
  // named groups are the scene inventory, so the geometry budget can also be
  // checked in the short route and on WebGL without a timing comparison.
  const oldLowTerrain = 352832
  const oldLowDressing = {
    'savanna-standing': 460432,
    'desert-standing': 49992,
    'savanna-driving': 464074,
  }
  const savannaBudget = (oldLowTerrain + oldLowDressing['savanna-standing']) / 2
  for (const [phase, oldDressing] of Object.entries(oldLowDressing)) {
    const groups = lowRows.find((row) => row.phase === phase)?.sceneTriangles
    const terrain = groups?.['travel-terrain']?.tris
    const dressing = groups?.['travel-dressing']?.tris
    const budget = Math.min(savannaBudget, (oldLowTerrain + oldDressing) / 2)
    check(
      `LOW ${phase}: terrain and dressing each drop by at least 25% and together fit the half-geometry budget`,
      groups?.['travel-terrain']?.meshes === 169 && terrain > 0 && dressing > 0 &&
        terrain <= oldLowTerrain * 0.75 && dressing <= oldDressing * 0.75 &&
        terrain + dressing <= budget,
      `terrain ${oldLowTerrain} -> ${terrain} (${groups?.['travel-terrain']?.meshes}/169 chunks); ` +
        `dressing ${oldDressing} -> ${dressing}; total ${terrain + dressing} / ${budget}`,
    )
  }
  check(
    'the report carries a low-preset cost profile with a ranked phase for every low row',
    !!low && Array.isArray(low.phases) && low.phases.length === lowRows.length && typeof low.headlinePhase === 'string',
    low ? `${low.phases.length} phases, headline ${low.headlinePhase}` : 'no lowProfile',
  )
  check(
    'every low-profile phase ranks its systems most-expensive-first with valid shares',
    !!low &&
      low.phases.every((p) => {
        const r = p.ranking
        const sortedDesc = r.every((e, i) => i === 0 || r[i - 1].tris >= e.tris)
        const shares = r.reduce((s, e) => s + e.pct, 0)
        return r.length > 0 && sortedDesc && Math.abs(shares - 1) < 1e-6
      }),
    low ? JSON.stringify(low.phases.map((p) => p.ranking.slice(0, 3).map((e) => `${e.system} ${Math.round(e.pct * 100)}%`))) : 'no lowProfile',
  )
  check(
    'the low profile names the dominant remaining systems for the digest',
    !!low && Array.isArray(low.dominant) && low.dominant.length > 0 && low.dominant.every((e) => typeof e.system === 'string' && e.pct >= 0),
    low ? low.dominant.map((e) => `${e.system} ${Math.round(e.pct * 100)}%`).join(', ') : 'no lowProfile',
  )
  check(
    'the digest states the low-preset dominance line',
    report.summary.some((l) => l.includes('dominated by')),
  )
  // The GPU series on the low rows follows the same honesty rule as the sweep:
  // measured on WebGPU, flagged (null) with a reason on the WebGL 2 lane.
  if (report.env.backend === 'webgl2') {
    check(
      'WebGL 2: the low-preset rows flag GPU time unavailable, none fabricated',
      lowRows.every((r) => r.gpu === null) && low?.phases.every((p) => p.gpu === null),
      `${lowRows.filter((r) => r.gpu !== null).length} low rows with gpu`,
    )
  } else {
    check(
      'WebGPU: real GPU timestamps were measured for the low-preset rows too',
      lowRows.every((r) => r.gpu !== null && r.gpu.median > 0) && !!low && low.phases.every((p) => p.gpu !== null),
      `${lowRows.filter((r) => r.gpu !== null).length}/${lowRows.length} low rows with gpu`,
    )
  }
  check(
    'the result panel surfaces the low-level cost ranking to the player',
    (await page.locator('.bench-low-dominant').count()) === 1,
  )

  check('the report leads with a human-readable digest', Array.isArray(report.summary) && report.summary.length > 3)
  check(
    'the run was deterministic by construction (fixed seed, date, timestep)',
    report.seed > 0 && report.day === 181 && Math.abs(report.dt - 1 / 60) < 1e-9,
    `seed ${report.seed}, day ${report.day}, dt ${report.dt}`,
  )

  // Point 375: the frame is named after the report panel, so the panel must be
  // the thing on screen when it is written.
  await frameShutter(page, OUT)('136-benchmark-report', { element: '.bench-report', label: 'the benchmark result panel' })

  // --- everything restored -----------------------------------------------------
  const after = await page.evaluate(() => {
    const s = window.__ui.getState()
    const g = window.__game.getState()
    return {
      detailLevel: s.detailLevel,
      ssaoEnabled: s.ssaoEnabled,
      traaEnabled: s.traaEnabled,
      shadowsEnabled: s.shadowsEnabled,
      shadowMapHalf: s.shadowMapHalf,
      terrainBaseScaleOverride: s.terrainBaseScaleOverride,
      travelZoom: s.travelZoom,
      journalDnd: s.journalDnd,
      travelSpeed: window.__balance.travelSpeed,
      randomEvents: window.__balance.randomEventsEnabled,
      deadline: window.__balance.deadline.enabled,
      seed: g.seed,
      day: g.day,
      randomRestored: Math.random === window.__origRandom,
      progressCleared: s.benchProgress === null,
    }
  })
  // The in-game day is a float the drift can nudge by a hair after the restore,
  // so numbers compare with a tolerance; everything else is exact.
  const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-3 : a === b)
  for (const key of Object.keys(BEFORE)) {
    check(`restored: ${key}`, same(after[key], BEFORE[key]), `${BEFORE[key]} -> ${after[key]}`)
  }
  check('Math.random is the original function again', after.randomRestored === true)
  check('the progress state is cleared once the report is up', after.progressCleared === true)

  // --- Esc closes the report ---------------------------------------------------
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })))
  await page.waitForTimeout(300)
  check('Esc closes the result panel', (await page.locator('.bench-report').count()) === 0)

  // An Esc abort DURING the haze-off pass still restores the lever (point 1542):
  // the cleanup runs in the run's finally block, not after the last config.
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8' })))
  await page.waitForFunction(
    () => window.__ui.getState().benchProgress?.config === 'climate-haze-off',
    null,
    { timeout: FIXED_ROUTE_BUDGET_MS, polling: 50 },
  )
  // Config, lever and Esc in one browser call, so the abort lands inside the
  // haze-off pass; the report must then say it was aborted, not completed.
  const abortedAt = await page.evaluate(() => {
    const at = { config: window.__ui.getState().benchProgress?.config, enabled: window.__climate.hazeEnabled() }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    return at
  })
  await page.waitForFunction(() => window.__ui.getState().benchReport !== null, null, { timeout: 60000 })
  const abortedAfter = await page.evaluate(() => ({
    aborted: window.__ui.getState().benchReport.aborted,
    issues: JSON.parse(window.__ui.getState().benchReport.json).issues,
    enabled: window.__climate.hazeEnabled(),
  }))
  check(
    'an abort during climate-haze-off re-enables the ground haze',
    abortedAt.config === 'climate-haze-off' && abortedAt.enabled === false && abortedAfter.aborted === true && abortedAfter.enabled === true,
    `during ${JSON.stringify(abortedAt)}, after ${JSON.stringify(abortedAfter)}`,
  )
  check('the abort reason and position are in the downloadable report', abortedAfter.issues?.some((issue) =>
    issue.status === 'aborted' && issue.reason === 'Esc pressed' && issue.config === abortedAt.config &&
    issue.phase && issue.stage && Number.isFinite(issue.lastGoodFrameMs) && issue.deviceLost === null,
  ), JSON.stringify(abortedAfter.issues))
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })))
  await frameShutter(page, OUT)(`1659-benchmark-restored-travel-${report.env.backend}`, {
    world: { lat: 30.05, lon: 31.55 }, scene: 'travel',
    label: 'Cairo and the Egyptian desert after closing the aborted F8 report',
  })
  const cascades = await page.evaluate(() => {
    const sun = window.__sunLight
    return sun?.shadow.shadowNode.lights.map(({ parent, target }) =>
      sun.parent !== null && parent === sun.parent && target.parent === sun.parent) ?? []
  })
  check('the restored travel scene owns all three sun shadow cascades and their targets',
    cascades.length === 3 && cascades.every(Boolean), JSON.stringify(cascades))

  // Preserve the fixed-route report's numbers in the evidence log.
  console.log(report.summary.join('\n'))
}

// The seeded Cairo walk on the low preset (point 1659 B1-B3): every row is
// attributed per group, system, pass and upload source, the Cairo levers are
// ranked against the walk's own baseline, and the run restores Cairo at Low.
if (section('cairo-low')) {
  const backend = isWebGPU ? 'webgpu' : 'webgl'
  await page.evaluate(() => {
    const ui = window.__ui.getState()
    ui.setDetailLevel('low')
    const g = window.__game.getState()
    if (g.mode !== 'place') g.enterPlace('cairo')
  })
  await page.waitForFunction(() => window.__game.getState().placeId === 'cairo', null, { timeout: 30000 })
  const cairoReady = await waitForSceneReady(page)
  check('Cairo finished drawing at Low before the diagnosis', !cairoReady.timedOut, cairoReady.reason ?? '')
  await page.evaluate(async () => {
    const { placePlayerPosition } = await import('/src/scenes/place/playerPosition.ts')
    window.__cairoWalk = {}
    window.__diagnosisFrame = ({ phase, probe, stage }, frame) => {
      if (phase !== 'settlement-walking' || probe !== 'low-baseline' || stage !== 'sample') return
      const walk = window.__cairoWalk
      walk.first ??= { x: placePlayerPosition.x, z: placePlayerPosition.z, frame }
      walk.last = { x: placePlayerPosition.x, z: placePlayerPosition.z, frame }
    }
    const { startBenchmark } = await import('/src/systems/benchmarkRun.ts')
    void startBenchmark({ diagnosis: true, short: true, presets: ['low'], routes: ['settlement-walking'] })
  })
  // The progress panel names the expected run time from the first frame (B5).
  await page.waitForSelector('.bench-progress .bench-expected', { timeout: 60000 })
  const expected = await page.locator('.bench-progress .bench-expected').textContent()
  check('the progress panel shows the expected run time up front', /Expected run time .*about \d+:\d\d/.test(expected ?? ''), expected ?? '')
  await page.waitForFunction(() => window.__ui.getState().benchReport?.diagnosis === true, null,
    { timeout: 1500000, polling: 1000 })
  const raw = await page.evaluate(() => window.__ui.getState().benchReport.json)
  const report = JSON.parse(raw)
  check(`the Cairo walk diagnosis completes at Low on ${backend}`, report.status === 'completed' &&
    report.env.backend === (isWebGPU ? 'webgpu' : 'webgl2') &&
    JSON.stringify(report.recovery.routes) === JSON.stringify(['settlement-walking']), JSON.stringify(report.abort))
  const walk = await page.evaluate(() => window.__cairoWalk)
  check('the walk baseline moves the traveller through Cairo while it samples', walk?.first && walk.last &&
    Math.hypot(walk.last.x - walk.first.x, walk.last.z - walk.first.z) > 0.05, JSON.stringify(walk))
  const rows = report.rows.filter((row) => row.phase === 'settlement-walking')
  check('every walk row samples Cairo after readiness', rows.length > 0 &&
    rows.every((row) => row.place === 'cairo' && row.readyTimeout === false))
  const analysis = report.sections[0].analysis
  const block = analysis.phaseAttribution.find(({ phase }) => phase === 'settlement-walking')
  check('the walk baseline attributes draws and triangles to the Cairo groups',
    ['buildings', 'figures'].every((group) => block?.groups.some((g) => g.group === group && g.draws > 0 && g.triangles > 0)),
    JSON.stringify(block?.groups))
  check('the walk baseline splits CPU per game system and render submission',
    ['place-behaviour', 'place-figures', 'place-player'].every((system) => block?.cpu.systems.some((s) => s.system === system)) &&
    Number.isFinite(block?.cpu.renderSubmitMs), JSON.stringify(block?.cpu))
  check('the walk baseline names its uploads by group and source', block?.uploads &&
    Object.values(block.uploads.bytesPerFrame).every(Number.isFinite), JSON.stringify(block?.uploads))
  check('the uncovered interval is split by its evidence', block &&
    ['gcHeapMs', 'pipelineCompileMs', 'presentationWaitMs', 'unattributedMs'].every((key) => block.uncovered[key] >= 0),
    JSON.stringify(block?.uncovered))
  check('GPU time is split per pass where passes are timed', !report.gpuPassTiming.available || block?.gpuPasses.length > 0)
  const ranking = analysis.cairoLevers.find(({ route }) => route === 'settlement-walking')
  check('the Cairo levers are ranked against the walk baseline', ranking && ['cairo-figures-50pct', 'cairo-behaviour-every-2',
    'cairo-labels-off', 'cairo-building-detail-off', 'cairo-batching-off', 'lighting-reduced']
    .every((probe) => ranking.levers.some((lever) => lever.probe === probe && Number.isFinite(lever.savedMs))),
  JSON.stringify(ranking?.levers.map(({ probe, savedMs }) => [probe, savedMs])))
  check('the report summary carries the Cairo ranking and the attribution lines',
    report.summary.some((line) => line.includes('Cairo levers ranked')) &&
    report.summary.some((line) => line.includes('not covered by CPU or GPU')))
  const output = new URL('../../local/verify-diagnosis/', import.meta.url)
  await mkdir(output, { recursive: true })
  const reportPath = fileURLToPath(new URL(`${report.env.commit}-${backend}-cairo-low.json`, output))
  await writeFile(reportPath, raw)
  console.log(`DIAGNOSIS CAIRO LOW REPORT ${reportPath}`)
  console.log(report.summary.join('\n'))
  await page.locator('.bench-report button', { hasText: /^Close$/ }).click()
  check('the run restores the player’s Low preset in Cairo', await page.evaluate(() =>
    window.__ui.getState().detailLevel === 'low' && window.__game.getState().placeId === 'cairo'))
  await frameShutter(page, OUT)(`1659-cairo-low-${backend}`, {
    element: 'canvas', sceneReady: true, label: 'Cairo on the low preset after the seeded walk diagnosis',
  })
}

// Exercise the real key binding and selection window, and put the two faults
// inside the live route. Low and medium run in ONE diagnosis (point 1653).
if (section('preset-diagnosis')) {
  const beforeLevel = await page.evaluate(() => window.__ui.getState().detailLevel)
  const selected = ['low', 'medium']
  // The unthinned short plan took over 60 min on WebGPU (28.12.2026); the thinned
  // one screens each lever once per kind of route (`diagnosisRunRoutes`).
  const diagnosisBudget = 7200000
  const downloaded = page.waitForEvent('download', { timeout: diagnosisBudget })
  void downloaded.catch(() => {})
  await page.evaluate((injectLongFrame) => {
    const url = new URL(location.href)
    url.searchParams.set('lowDiagnosis', 'short')
    history.replaceState(history.state, '', url)
    if (injectLongFrame) window.__diagnosisFrame = ({ preset, phase, probe, stage }, frame) => {
      if (preset !== 'low' || phase !== 'savanna-standing' || probe !== 'low-baseline' || stage !== 'sample' || frame !== 1) return
      delete window.__diagnosisFrame
      const end = performance.now() + 25000
      while (performance.now() < end) { /* deliberate 25 s animation frame */ }
    }
    window.__diagnosisProbeError = ({ phase, probe }) => {
      if (phase !== 'savanna-standing' || probe !== 'hide-sea') return
      delete window.__diagnosisProbeError
      throw new Error('injected diagnosis probe failure')
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8', shiftKey: true }))
  }, isWebGPU)
  await page.waitForSelector('.bench-picker', { timeout: 10000 })
  for (const preset of ['low', 'medium', 'high']) {
    const box = page.locator(`.bench-picker input[name="${preset}"]`)
    if ((await box.isChecked()) !== selected.includes(preset)) await box.click()
  }
  await frameShutter(page, OUT)(`1653-preset-picker-${isWebGPU ? 'webgpu' : 'webgl'}`, {
    element: '.bench-picker', label: 'the Shift+F8 preset selection window with low and medium checked',
  })
  check('Shift+F8 opens the preset selection without starting a run',
    await page.evaluate(() => window.__ui.getState().benchProgress === null))
  await page.locator('.bench-picker-start').click()
  await page.waitForFunction(() => window.__ui.getState().benchProgress?.diagnosis === true, null, { timeout: 60000 })
  check('starting the selection shows diagnosis progress', (await page.locator('.bench-progress').count()) === 1)
  // A lost device ends the suite at once: these lines say how far the run came.
  const runStarted = Date.now()
  const progressLog = setInterval(async () => {
    const state = await page.evaluate(() => {
      const p = window.__ui.getState().benchProgress
      return p && { preset: p.preset, phase: p.phase, probe: p.config, index: p.configIndex, count: p.configCount,
        heapMiB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) }
    }).catch(() => null)
    console.log(`diagnosis progress ${Math.round((Date.now() - runStarted) / 1000)} s, GPU process ${gpuProcessMiB()} MiB: ${JSON.stringify(state)}`)
  }, 20000)
  await page.waitForFunction(() => window.__ui.getState().benchProgress?.preset === 'medium', null, { timeout: diagnosisBudget })
  await frameShutter(page, OUT)(`1653-preset-progress-${isWebGPU ? 'webgpu' : 'webgl'}`, {
    // A running diagnosis resets the scene for every probe, usually every 2-5 s
    // (measured on WebGPU), so its counts never hold still for a quiet window.
    // The frame still demands drawn geometry and no compiling pipeline.
    element: '.bench-progress', settle: false, label: 'the diagnosis progress overlay naming the medium preset',
  })
  const presetLine = await page.evaluate(() => document.querySelector('.bench-progress .bench-preset')?.textContent ?? null)
  check('the diagnosis progress names the medium preset', presetLine === 'Preset: Medium', String(presetLine))
  await page.waitForFunction(() => window.__ui.getState().benchReport?.diagnosis === true, null, { timeout: diagnosisBudget })
  clearInterval(progressLog)
  const { diagnosis, saved, detailLevel, gpuTimestamps } = await page.evaluate(async () => {
    const state = window.__ui.getState()
    const { loadDiagnosis } = await import('/src/systems/diagnosisCheckpoint.ts')
    return {
      diagnosis: JSON.parse(state.benchReport.json),
      saved: (await loadDiagnosis())?.report === state.benchReport.json,
      detailLevel: state.detailLevel,
      gpuTimestamps: window.__renderer.backend.isWebGPUBackend === true && window.__renderer.hasFeature('timestamp-query'),
    }
  })
  check('preset diagnosis completes both selected presets in short mode', diagnosis.kind === 'preset-diagnosis' &&
    diagnosis.status === 'completed' && diagnosis.short === true &&
    JSON.stringify(diagnosis.presets) === JSON.stringify(selected) &&
    JSON.stringify(diagnosis.sections.map((item) => item.preset)) === JSON.stringify(selected),
  JSON.stringify({ presets: diagnosis.presets, abort: diagnosis.abort }))
  check('preset diagnosis states every preset section in fps', selected.every((preset) =>
    diagnosis.summary.some((line) => line.startsWith(`${preset} preset · target`)) &&
    diagnosis.summary.some((line) => line.includes(`${preset} baseline ·`) && line.includes('fps'))),
  diagnosis.summary.slice(0, 12).join(' | '))
  if (isWebGPU) check('preset diagnosis records the 25 s frame gap as CPU work',
    diagnosis.gaps.some((gap) => gap.probe === 'low-baseline' && gap.stage === 'sample' &&
      gap.ms >= 25000 && gap.cpuMs >= 25000 && gap.attribution?.cause === 'cpu'))
  const errored = diagnosis.sections[0].phases[0].completeness.find((entry) => entry.probe === 'hide-sea' && entry.pass === 1)
  check('preset diagnosis records the thrown setup error and retries the probe at phase end',
    errored?.status === 'retried' && errored.attempts.some((attempt) => attempt.stage === 'setup' &&
      attempt.status === 'errored' && attempt.reason === 'injected diagnosis probe failure'),
  JSON.stringify(errored))
  for (const section of diagnosis.sections) for (const phase of section.plan) {
    const { preset } = section
    const rows = diagnosis.rows.filter((row) => row.phase === phase.phase && row.diagnosisPreset === preset)
    const result = section.phases.find((item) => item.phase === phase.phase)
    const unmeasured = result?.completeness.filter((item) => !['measured', 'retried', 'visual-only'].includes(item.status)) ?? []
    check(`${preset} diagnosis measures every planned probe in ${phase.phase}`, unmeasured.length === 0 &&
      phase.probes.every((probe) => probe.visualOnly
        ? rows.every((row) => row.config !== probe.name)
        : rows.some((row) => row.config === probe.name && row.diagnosisPass === probe.pass)),
    unmeasured.length ? JSON.stringify(unmeasured.slice(0, 3)) : `${rows.length}/${phase.probes.length} rows`)
    const baseline = rows.find((row) => row.config === `${preset}-baseline`)
    const empty = rows.find((row) => row.config === 'empty-scene')
    const dpr = rows.find((row) => row.config === 'dpr-0.4')
    const followUps = diagnosis.recovery.followUps?.[preset]?.planned ?? []
    const wrongSample = rows.find((row) => {
      const probe = row.diagnosisPass === 3
        ? followUps.find((item) => item.route === phase.phase && item.probe.name === row.config)?.probe
        : phase.probes.find((probe) => probe.name === row.config && probe.pass === row.diagnosisPass)
      return !probe || row.frame.n !== diagnosis.frames.sample * (probe.sampleFactor ?? 1) - 1 ||
        row.frame.fps <= 0 || !Number.isFinite(row.cpu.median) || row.place !== phase.place
    })
    const expectedBaselines = phase.probes.filter((probe) => probe.kind === 'baseline')
    check(`${preset} diagnosis renders the planned baselines and floor controls in ${phase.phase}`,
      expectedBaselines.length > 0 && result?.drift.readings.length === expectedBaselines.length &&
        expectedBaselines.every((probe) => result.drift.readings.some((row) => row.config === probe.name)) &&
        (preset !== 'low' || baseline?.pixelRatio === 0.5) && baseline !== undefined &&
        (!phase.probes.some((probe) => probe.name === 'dpr-0.4') || dpr?.pixelRatio === 0.4) &&
        (!phase.probes.some((probe) => probe.name === 'empty-scene') || empty?.triangles < baseline.triangles) &&
        wrongSample === undefined,
    JSON.stringify({ baselines: result?.drift.readings.length, plannedBaselines: expectedBaselines.length,
      baselineDpr: baseline?.pixelRatio, dpr: dpr?.pixelRatio, baselineTriangles: baseline?.triangles,
      emptyTriangles: empty?.triangles, wrongSample: wrongSample?.config }))

    const plannedStacks = phase.probes.filter((probe) => probe.kind === 'ladder').length
    check(`${preset} diagnosis measures the positive-saving ladder planned in ${phase.phase}`,
      result?.ladder.length === plannedStacks && result.ladder.every((entry) => entry.fps > 0) &&
      (gpuTimestamps || plannedStacks === 0))
  }
  const media = diagnosis.recovery.media ?? []
  const medium = diagnosis.sections.find(({ preset }) => preset === 'medium')
  for (const name of ['figure-instancing', 'dressing-instancing', 'floraDensity', 'offscreenBehaviourInterval',
    'terrainBuildBudgetMs', 'terrainBuildSliced', 'sun-shadows-every-other-frame', 'batchSettlementBuildings']) {
    const phase = medium.phases.find(({ rankedSingleLevers }) =>
      rankedSingleLevers.some(({ probe }) => probe === name))
    const plan = medium.plan.find(({ phase: route }) => route === phase?.phase)
    const baselineCount = plan?.probes.filter(({ kind }) => kind === 'baseline').length
    const comparison = phase?.rankedSingleLevers.find(({ probe }) => probe === name)?.cpuComparison
    check(`medium CPU A/B records both arms for ${name}`, comparison?.baseline?.length === baselineCount &&
      comparison.variant.length === 2 && [...comparison.baseline, ...comparison.variant].every(
        ({ draws, instances, buildBacklog }) => draws > 0 && Number.isInteger(instances) &&
          (name.startsWith('terrainBuild') ? Number.isInteger(buildBacklog) : true),
      ), JSON.stringify(comparison))
  }
  check('medium coverage shows both measured variants and quality dependencies',
    medium.coverage.some(({ probe, status }) => probe === 'bloom-half-resolution' && status === 'measured') &&
    medium.coverage.some(({ probe, status }) => probe === 'ssao' && status === 'no-op') &&
    medium.coverage.some(({ probe, status }) => probe === 'wildlifeDensity' && status === 'unwired'))
  for (const section of diagnosis.sections) for (const phase of section.plan) {
    const pictures = media.filter((entry) => entry.preset === section.preset && entry.phase === phase.phase)
    const expected = new Map(phase.probes.map(({ name, clip }) => [name, clip ? 'clip' : 'still']))
    const missing = [...expected].filter(([name, kind]) =>
      pictures.filter((entry) => entry.probe === name && entry.kind === kind && entry.file).length !== 1)
    check(`${section.preset} diagnosis captures one picture per probe in ${phase.phase}`, missing.length === 0,
      missing.length ? JSON.stringify(pictures.filter(({ error }) => error).slice(0, 3)) : `${pictures.length} pictures`)
  }
  check('preset diagnosis saves its report and restores the original detail level', saved && detailLevel === beforeLevel)
  const download = await downloaded
  check('preset diagnosis downloads the completed JSON automatically', download.suggestedFilename().startsWith('hoa-preset-diagnosis-'))
  const backend = isWebGPU ? 'webgpu' : 'webgl'
  const evidenceDir = new URL('../../local/verify-diagnosis/', import.meta.url)
  await mkdir(evidenceDir, { recursive: true })
  const evidence = fileURLToPath(new URL(`${diagnosis.env.commit}-${backend}.json`, evidenceDir))
  await download.saveAs(evidence)
  console.log(`DIAGNOSIS REPORT ${evidence}`)
  if (media.some(({ file }) => file)) {
    const mediaDownload = page.waitForEvent('download', { timeout: 60000 })
    await page.locator('.bench-media').click()
    const archive = await mediaDownload
    const mediaEvidence = fileURLToPath(new URL(`${diagnosis.env.commit}-${backend}-media.zip`, evidenceDir))
    await archive.saveAs(mediaEvidence)
    console.log(`DIAGNOSIS MEDIA ${mediaEvidence}`)
    const { unzipSync } = await import('three/addons/libs/fflate.module.js')
    const { readFile } = await import('node:fs/promises')
    const entries = unzipSync(await readFile(mediaEvidence))
    const invalid = media.filter(({ file, kind }) => {
      const bytes = entries[file]
      return !bytes || (kind === 'still' ? bytes[0] !== 0x89 || bytes[1] !== 0x50 : bytes[0] !== 0x1a || bytes[1] !== 0x45)
    })
    check('the exported archive contains a PNG or WebM for each captured probe', invalid.length === 0,
      invalid.length ? JSON.stringify(invalid.slice(0, 3)) : `${Object.keys(entries).length} files`)
  }
  console.log(diagnosis.summary.join('\n'))
  await frameShutter(page, OUT)(`1656-preset-diagnosis-report-${backend}`, {
    element: '.bench-report', label: 'the completed two-preset diagnosis report panel',
  })
  const reportUrl = new URL(page.url())
  reportUrl.searchParams.set('lowDiagnosis', 'report')
  await page.goto(reportUrl.href)
  await page.waitForFunction(() => window.__ui?.getState().benchReport?.recovered === true, null, { timeout: 60000 })
  check('preset diagnosis report opens after navigation',
    await page.evaluate(() => JSON.parse(window.__ui.getState().benchReport.json).status === 'completed'))
}

if (section('same-scene-repeats')) {
  const backend = isWebGPU ? 'webgpu' : 'webgl'
  const output = new URL('../../local/verify-diagnosis/', import.meta.url)
  await mkdir(output, { recursive: true })
  for (const phase of ['savanna-standing', 'settlement-standing']) {
    const intervening = await page.evaluate(async (phase) => {
      const { startBenchmark } = await import('/src/systems/benchmarkRun.ts')
      const { diagnosisRoute } = await import('/src/systems/diagnosisRoutes.ts')
      const { diagnosisPhasePlan } = await import('/src/systems/presetDiagnosis.ts')
      const plan = diagnosisPhasePlan(diagnosisRoute(phase), 'medium')
      const firstLever = plan.find(({ kind }) => kind === 'single').name
      let secondRepeat = false
      window.__diagnosisProbeError = ({ probe }) => {
        if (secondRepeat && probe !== 'medium-baseline-i2') {
          delete window.__diagnosisProbeError
          window.__ui.getState().requestBenchAbort()
          return
        }
        if (probe === 'medium-baseline-i2') secondRepeat = true
        if (probe !== firstLever && !probe.startsWith('medium-baseline')) {
          throw new Error('Probe omitted from the short scene-repeat fixture')
        }
      }
      void startBenchmark({ diagnosis: true, short: true, presets: ['medium'], routes: [phase] })
      return firstLever
    }, phase)
    try {
      await page.waitForFunction(() => window.__ui.getState().benchReport?.diagnosis === true, null,
        { timeout: 360000, polling: 500 })
    } catch (error) {
      const progress = await page.evaluate(() => window.__ui?.getState().benchProgress)
      check(`${phase} short diagnosis publishes a report`, false, JSON.stringify(progress))
      throw error
    }
    const raw = await page.evaluate(() => window.__ui.getState().benchReport.json)
    const report = JSON.parse(raw)
    const reportPath = fileURLToPath(new URL(`${report.env.commit}-${backend}-same-scene-${phase}.json`, output))
    await writeFile(reportPath, raw)
    console.log(`SAME-SCENE REPORT ${reportPath} (${report.durationMs} ms)`)
    const baselines = report.rows.filter((row) => row.phase === phase && /^medium-baseline(?:$|-)/.test(row.config))
    const mismatches = (report.recovery.invalidRows ?? []).filter((row) => /^medium-baseline(?:$|-)/.test(row.probe))
    const first = baselines[0]
    check(`${phase} baseline repeats agree on scene triangles and draw calls`,
      report.abort?.reason === 'escape' &&
      report.rows.some(({ config }) => config === intervening) &&
      ['medium-baseline', 'medium-baseline-i1', 'medium-baseline-i2'].every((name) =>
        baselines.some(({ config }) => config === name)) &&
      Object.keys(first?.sceneTriangles ?? {}).length > 0 && mismatches.length === 0 &&
      baselines.every(({ sceneTriangles, triangles, drawCalls }) => triangles === first.triangles &&
        drawCalls === first.drawCalls && JSON.stringify(Object.entries(sceneTriangles).sort()) ===
        JSON.stringify(Object.entries(first.sceneTriangles).sort())),
      JSON.stringify({ counts: baselines.map(({ config, triangles, drawCalls }) => ({ config, triangles, drawCalls })), mismatches }))
    await frameShutter(page, OUT)(`1661-benchmark-${phase}-${backend}`, {
      element: '.bench-report', label: `the short diagnosis report for ${phase}`,
    })
  }
}

// Exercise the real render and export path before the longer regression's
// multi-preset route. Escape at the middle baseline: the screening order is
// shuffled, so only then are all savanna pass-1 probes and pictures captured.
if (section('diagnosis-pictures')) {
  const backend = isWebGPU ? 'webgpu' : 'webgl'
  await page.evaluate(async () => {
    window.__diagnosisFrame = ({ phase, probe, stage }) => {
      if (phase !== 'savanna-standing' || probe !== 'medium-baseline-middle' || stage !== 'settle') return
      delete window.__diagnosisFrame
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    }
    const { startBenchmark } = await import('/src/systems/benchmarkRun.ts')
    void startBenchmark({ diagnosis: true, short: true, presets: ['medium'] })
  })
  await page.waitForFunction(() => window.__ui.getState().benchReport?.diagnosis === true, null,
    { timeout: 300000, polling: 500 })
  const raw = await page.evaluate(() => window.__ui.getState().benchReport.json)
  const report = JSON.parse(raw)
  check('short picture run stops at the requested probe', report.abort?.reason === 'escape' &&
    report.abort.probe === 'medium-baseline-middle', JSON.stringify(report.abort))
  const media = report.recovery.media ?? []
  for (const [probe, kind] of [['medium-baseline', 'still'], ['floraDensity', 'still'],
    ['sunShadows', 'clip'], ['sunShadowResolution', 'clip'], ['figure-instancing', 'still'], ['dressing-instancing', 'still']]) {
    const row = report.rows.find(({ config }) => config === probe)
    const images = media.filter((entry) => entry.probe === probe)
    check(`short diagnosis measures and captures ${probe}`, row?.frame.n === report.frames.sample - 1 &&
      images.length === 1 && images[0].kind === kind && !!images[0].file,
      JSON.stringify({ images, attempts: report.recovery.attempts.filter((entry) => entry.probe === probe) }))
  }
  const baseline = report.rows.find(({ config }) => config === 'medium-baseline')?.diagnosisWork
  for (const name of ['figure-instancing', 'dressing-instancing']) {
    const work = report.rows.find(({ config }) => config === name)?.diagnosisWork
    check(`smaller batches submit more draws for ${name}`, work?.draws > baseline?.draws &&
      Number.isInteger(work?.instances) && work.instances > 0, JSON.stringify({ baseline, work }))
  }
  const { writeFile, readFile } = await import('node:fs/promises')
  const output = new URL('../../local/verify-diagnosis/', import.meta.url)
  await mkdir(output, { recursive: true })
  const reportPath = fileURLToPath(new URL(`${report.env.commit}-${backend}-picture-sample.json`, output))
  await writeFile(reportPath, raw)
  console.log(`DIAGNOSIS PICTURE REPORT ${reportPath}`)
  if (media.some(({ file }) => file)) {
    const downloaded = page.waitForEvent('download', { timeout: 60000 })
    await page.locator('.bench-media').click()
    const archive = fileURLToPath(new URL(`${report.env.commit}-${backend}-picture-sample.zip`, output))
    await (await downloaded).saveAs(archive)
    const { unzipSync } = await import('three/addons/libs/fflate.module.js')
    const files = unzipSync(await readFile(archive))
    check('picture ZIP delivers the captured PNG and WebM files',
      media.filter(({ file }) => file).every(({ file, kind }) =>
        kind === 'still' ? files[file]?.[0] === 0x89 && files[file]?.[1] === 0x50
          : files[file]?.[0] === 0x1a && files[file]?.[1] === 0x45))
    console.log(`DIAGNOSIS PICTURE MEDIA ${archive}`)
  }
  await frameShutter(page, OUT)(`1656-diagnosis-picture-sample-${backend}`, {
    element: '.bench-report', label: 'the medium diagnosis report stopped after the savanna picture sample',
  })
}

// A shortened diagnosis over one F8 phase and one trigger route: attribution,
// budget shares, readiness and cold costs, environment log and the rule-fixed
// follow-up stage all land in the report (point 1653 items 4-8).
if (section('diagnosis-attribution')) {
  const backend = isWebGPU ? 'webgpu' : 'webgl'
  // Start inside Cairo: the run must restore a place scene, not only the map.
  await page.evaluate(() => { const g = window.__game.getState(); if (g.mode !== 'place') g.enterPlace('cairo') })
  await page.waitForFunction(() => window.__game.getState().placeId === 'cairo', null, { timeout: 30000 })
  const cairoReady = await waitForSceneReady(page)
  check('Cairo finished drawing before the diagnosis', !cairoReady.timedOut, cairoReady.reason ?? '')
  await page.evaluate(async () => {
    const { startBenchmark } = await import('/src/systems/benchmarkRun.ts')
    window.__diagnosisFrame = ({ phase, probe, stage }, frame) => {
      if (stage !== 'sample' || phase !== 'savanna-standing' ||
        !/^medium-baseline(?:-i\d+|-middle|-end)?$/.test(probe)) return
      // Make savings qualify even on a vsync-capped adapter. One distinctly
      // longer interval also exercises the live hitch recorder.
      const duration = probe === 'medium-baseline' && frame === 2 ? 850 : 65
      const end = performance.now() + duration
      while (performance.now() < end) { /* deliberate baseline CPU workload */ }
    }
    void startBenchmark({ diagnosis: true, short: true, presets: ['medium'], routes: ['savanna-standing', 'giza'] })
  })
  await page.waitForFunction(() => window.__ui.getState().benchReport?.diagnosis === true, null,
    { timeout: 900000, polling: 1000 })
  const raw = await page.evaluate(() => window.__ui.getState().benchReport.json)
  const report = JSON.parse(raw)
  check(`shortened diagnosis completes over the F8 phase and the Giza route on ${backend}`, report.status === 'completed' &&
    report.env.backend === (isWebGPU ? 'webgpu' : 'webgl2') &&
    JSON.stringify(report.recovery.routes) === JSON.stringify(['savanna-standing', 'giza']), JSON.stringify(report.abort))
  const analysis = report.sections[0].analysis
  const giza = report.rows.filter((row) => row.phase === 'giza')
  check('the Giza route samples the monument place after its trigger', giza.length > 0 &&
    giza.every((row) => row.place === 'giza' && row.readyTimeout === false),
    JSON.stringify(analysis.invalidRows.slice(0, 3)))
  const sampledBeforeReady = report.rows.filter((row) => row.readyTimeout !== false ||
    report.recovery.attempts.findLast((attempt) => attempt.preset === row.diagnosisPreset && attempt.phase === row.phase &&
      attempt.probe === row.config && attempt.pass === row.diagnosisPass)?.status !== 'measured')
  check('every sampled row passed route readiness', report.rows.length > 0 && sampledBeforeReady.length === 0,
    JSON.stringify(sampledBeforeReady.map(({ phase, config, diagnosisPass }) => ({ phase, config, diagnosisPass }))))
  const budgetLines = ['10', '16.7', '33.3', '50']
  check('every sampled row carries attribution and budget shares', report.rows.length > 0 &&
    report.rows.every(({ analysis: a }) => a && budgetLines.every((line, i) => {
      const share = a.shares.over[line]
      return Number.isFinite(share) && share >= 0 && share <= (i === 0 ? 1 : a.shares.over[budgetLines[i - 1]])
    }) &&
      Number.isFinite(a.shares.hitchesPerMinute) && a.attribution.frames >= report.frames.sample - 2 &&
      a.attribution.overheadMedianMs >= 0 && a.attribution.unattributedShare >= 0),
  JSON.stringify(report.rows[0]?.analysis))
  check('slow frames name their GPU time where passes are timed', !report.gpuPassTiming.available ||
    report.rows.every(({ analysis: a }) => a.attribution.slowFrames === 0 || a.attribution.meanMs.gpu !== null))
  check('cold costs are recorded apart, first use per route', analysis.coldCosts.some((c) => c.phase === 'giza' && c.firstUse) &&
    analysis.coldCosts.every((c) => c.readinessMs >= 0 && Number.isInteger(c.pipelineBuilds)), JSON.stringify(analysis.coldCosts.slice(0, 2)))
  const baselineKeys = report.rows.filter(({ config, diagnosisPreset }) => config.startsWith(`${diagnosisPreset}-baseline`))
    .map(({ phase, config, diagnosisPass }) => `${phase}/${config}/${diagnosisPass}`)
  const environmentKeys = analysis.environment.samples.map(({ phase, probe, pass }) => `${phase}/${probe}/${pass}`)
  check('the environment is logged at every baseline', baselineKeys.length > 0 &&
    JSON.stringify(baselineKeys.sort()) === JSON.stringify(environmentKeys.sort()) &&
    analysis.environment.samples.every((e) => e.canvas.width > 0 && e.cpuReferenceMs > 0),
  JSON.stringify({ baselineKeys, environmentKeys }))
  const followUps = analysis.followUps
  check('qualifying savings produce a measured longer repeat', followUps?.planned.some(({ rule, route, reason, measured }) =>
    rule === 'promising-repeat' && route === 'savanna-standing' && reason && measured),
  JSON.stringify(followUps?.planned.slice(0, 3)))
  check('the selected winning stack reports its missing second route', followUps?.unmeasured.some(({ rule, route, probe, reason, why }) =>
    rule === 'winner-second-route' && route === 'dense-herd' && probe === 'winner-savanna-standing' && reason &&
    why === 'Second route is outside this run'), JSON.stringify(followUps?.unmeasured.slice(-3)))
  check('the injected baseline hitch identifies CPU work and its fix class', analysis.hitches.some((hitch) =>
    hitch.source === 'frame-gap' && hitch.phase === 'savanna-standing' && hitch.probe === 'medium-baseline' &&
    hitch.ms >= 850 && hitch.cause === 'CPU work' && hitch.fix === 'spread-frame-work' && hitch.invisibleFix === true),
  JSON.stringify(analysis.hitches.filter(({ probe }) => probe === 'medium-baseline').slice(0, 6)))
  const output = new URL('../../local/verify-diagnosis/', import.meta.url)
  await mkdir(output, { recursive: true })
  const reportPath = fileURLToPath(new URL(`${report.env.commit}-${backend}-attribution.json`, output))
  await writeFile(reportPath, raw)
  console.log(`DIAGNOSIS ATTRIBUTION REPORT ${reportPath}`)
  console.log(report.summary.join('\n'))
  await frameShutter(page, OUT)(`1657-diagnosis-attribution-report-${backend}`, {
    element: '.bench-report', label: 'the shortened medium diagnosis report over savanna and Giza with attribution',
  })
  // The run restores the starting place; its ground must draw again after the report closes.
  await page.locator('.bench-report button', { hasText: /^Close$/ }).click()
  // The frame shutter waits for the restored scene to finish drawing.
  await frameShutter(page, OUT)(`1657-diagnosis-restored-place-${backend}`, {
    element: 'canvas', sceneReady: true, label: 'Cairo with its ground after the diagnosis report closes',
  })
}

// A diagnosis recorded on WebGPU, found by a start without WebGPU: Esc ends the
// wait and the game must be drawn on the fallback instead of staying black.
if (section('diagnosis-abort-restart')) {
  const backend = isWebGPU ? 'webgpu' : 'webgl'
  await page.evaluate(() => {
    const url = new URL(location.href)
    url.searchParams.set('lowDiagnosis', 'short')
    history.replaceState(history.state, '', url)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8', shiftKey: true }))
  })
  await page.locator('.bench-picker-start').click()
  const key = await page.waitForFunction(() => Object.keys(localStorage).find((name) => {
    try { return JSON.parse(localStorage.getItem(name))?.checkpoint?.status === 'running' } catch { return false }
  }), null, { timeout: 120000 }).then((handle) => handle.jsonValue())
  // An ordinary start leaves the interrupted run alone and only reports it.
  await page.reload()
  const notice = page.locator('.diagnosis-interrupted')
  await notice.waitFor({ timeout: 120000 })
  await page.waitForFunction(() => window.__renderer?.info.frame > 5 && window.__renderer.info.render.triangles > 1000, null, { timeout: 120000 })
  check('an ordinary start draws the game and only reports the interrupted diagnosis',
    await page.evaluate(() => window.__ui.getState().benchProgress === null))
  await frameShutter(page, OUT)(`1701-diagnosis-interrupted-notice-${backend}`, {
    element: '.diagnosis-interrupted', sceneReady: true, label: 'the interrupted diagnosis notice over the started game',
  })
  check('the interrupted diagnosis stays idle and stored while the game runs', await page.evaluate((name) =>
    window.__ui.getState().benchProgress === null && JSON.parse(localStorage.getItem(name)).checkpoint.status === 'running', key))
  await page.addInitScript((name) => {
    const snapshot = JSON.parse(localStorage.getItem(name) ?? 'null')
    if (snapshot?.checkpoint.status === 'running') {
      snapshot.checkpoint.metrics.env.backend = 'webgpu'
      localStorage.setItem(name, JSON.stringify(snapshot))
    }
    if (navigator.gpu) Object.defineProperty(navigator.gpu, 'requestAdapter', { value: async () => null })
  }, key)
  // The diagnosis reloads the page itself, as after a device loss.
  await Promise.all([
    page.waitForEvent('load', { timeout: 120000 }),
    page.evaluate(async () => {
      const { adoptDiagnosis, loadDiagnosis, reloadForDiagnosis } = await import('/src/systems/diagnosisCheckpoint.ts')
      adoptDiagnosis((await loadDiagnosis()).checkpoint)
      setTimeout(reloadForDiagnosis)
    }),
  ])
  await page.waitForFunction(() => window.__ui?.getState().benchProgress?.diagnosis === true, null, { timeout: 60000 })
  check('the diagnosis waits for WebGPU without a renderer', await page.evaluate(() => !window.__renderer))
  check('the start consumed the diagnosis reload intent', await page.evaluate(async () => {
    const { DIAGNOSIS_RELOAD_KEY } = await import('/src/systems/diagnosisCheckpoint.ts')
    return sessionStorage.getItem(DIAGNOSIS_RELOAD_KEY) === null
  }))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__ui.getState().benchReport?.aborted === true, null, { timeout: 60000 })
  await page.locator('.bench-report button', { hasText: /^Close$/ }).click()
  const drawn = await page.waitForFunction(() => {
    const renderer = window.__renderer
    return renderer && !renderer.backend.isWebGPUBackend && renderer.info.frame > 5 && renderer.info.render.triangles > 1000
  }, null, { timeout: 120000 }).then(() => true, () => false)
  check('after Esc the game is drawn on the WebGL 2 fallback', drawn)
  await frameShutter(page, OUT)(`1700-diagnosis-abort-restart-${backend}`, {
    element: 'canvas', sceneReady: true, label: 'the game scene drawn after the waiting diagnosis was aborted',
  })
}

check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
