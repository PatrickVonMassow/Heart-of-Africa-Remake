// The regression's suite→tier→backend map (point 204). run-all.mjs spawns
// servers and child processes, so its wiring is proven here at the decision
// level instead of by running every suite twice: which suites a tier picks,
// which backend(s) a command covers, and which suites a WebGPU pass skips.
import { readFile } from 'node:fs/promises'
import { describe, it, expect } from 'vitest'
import {
  DEFAULT_BACKEND, DEV_SUITES, POLISH_THEME_SUITES, SMALL_SUITES, WEBGL_ONLY_SUITES,
  RUN_ALL_USAGE, argsRefusal, crossbrowserCheckedNothing, emptyRunRefusal, EXIT_EMPTY_PASS, everyPassEmpty, passEnv, runBackendPlan, wantsHelp,
  laneFor, needsDevServer, needsGpuBackendProbe, parseArgs, planBackends, selectBackend, skippedSuites, suitesFor,
} from './tiers.mjs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ownArgsRefusal, parseRunLoggedArgs } from './run-logged-args.mjs'

describe('tier sets (point 173)', () => {
  it('keeps SMALL a strict, non-empty subset of the LARGE set', () => {
    expect(SMALL_SUITES.length).toBeGreaterThan(0)
    expect(SMALL_SUITES.length).toBeLessThan(DEV_SUITES.length)
    for (const s of SMALL_SUITES) expect(DEV_SUITES).toContain(s)
  })

  it('names every suite once and covers the render suites in LARGE', () => {
    expect(new Set(DEV_SUITES).size).toBe(DEV_SUITES.length)
    // The pixel/screenshot-heavy suites are exactly what the WebGPU pass exists
    // for — they must be in the LARGE set, not only in someone's manual run.
    for (const s of ['enrichments', 'polish-children', 'settings', 'invariants', 'handwriting', 'gamepad', 'startup']) {
      expect(DEV_SUITES).toContain(s)
    }
  })

  it('runs every polish theme suite in LARGE, each once (point 1129)', () => {
    expect(POLISH_THEME_SUITES).toHaveLength(6)
    for (const s of POLISH_THEME_SUITES) expect(DEV_SUITES.filter((d) => d === s)).toHaveLength(1)
    expect(DEV_SUITES).not.toContain('polish')
  })

  it.each(['webgpu', 'webgl'])('runs both villager themes on %s', (backend) => {
    const filter = ['polish-villagers', 'polish-villager-figures']
    expect(suitesFor({ tier: 'large', filter, backend, webglOnlyCovered: backend === 'webgpu' })).toEqual(filter)
    for (const suite of filter) expect(laneFor(suite, backend)).toBe(backend)
  })

  it('keeps the WebGL2-only exception to the two documented suites', () => {
    expect(WEBGL_ONLY_SUITES).toEqual(['touch', 'voice'])
    for (const s of WEBGL_ONLY_SUITES) expect(DEV_SUITES).toContain(s)
  })
})

describe('GPU backend preflight selection', () => {
  it('runs before every browser-backed suite and production preview', () => {
    expect(needsGpuBackendProbe(['startup'])).toBe(true)
    expect(needsGpuBackendProbe(['docs', 'flow'])).toBe(true)
    expect(needsGpuBackendProbe([], { preview: true })).toBe(true)
  })

  it('keeps GPU-independent selections out of the renderer preflight', () => {
    expect(needsGpuBackendProbe(['docs'])).toBe(false)
    expect(needsGpuBackendProbe(['board-layout'])).toBe(false)
    expect(needsGpuBackendProbe([])).toBe(false)
  })

  it('runs the self-contained board layout without starting the game server', () => {
    expect(needsDevServer(['board-layout'])).toBe(false)
    expect(SMALL_SUITES).toContain('board-layout')
  })

  it('is wired before the dev server and browser-suite loop', async () => {
    const source = await readFile('scripts/verify/run-all.mjs', 'utf8')
    const probe = source.indexOf('gpuBackendVerdict(await probeGpuBackends())')
    const server = source.indexOf('const server = needsDevServer(devPick)')
    const suiteLoop = source.indexOf('results.push(runSuiteOnce(s, server.base))')

    expect(probe).toBeGreaterThan(0)
    expect(probe).toBeLessThan(server)
    expect(probe).toBeLessThan(suiteLoop)
  })
})

describe('argument parsing', () => {
  it('reads the bare default as a full LARGE-equivalent run', () => {
    expect(parseArgs([])).toEqual({ tier: null, filter: [], flags: [], section: null, baseline: false, fullRun: true, isLargeEquivalent: true })
  })

  it('reads an explicit tier token, leaving no filter behind', () => {
    expect(parseArgs(['small'])).toEqual({ tier: 'small', filter: [], flags: [], section: null, baseline: false, fullRun: true, isLargeEquivalent: false })
    expect(parseArgs(['large'])).toEqual({ tier: 'large', filter: [], flags: [], section: null, baseline: false, fullRun: true, isLargeEquivalent: true })
  })

  it('reads a bare suite filter as a quick single run (no preflight, not LARGE)', () => {
    const a = parseArgs(['flow', 'polish-children'])
    expect(a).toEqual({ tier: null, filter: ['flow', 'polish-children'], flags: [], section: null, baseline: false, fullRun: false, isLargeEquivalent: false })
  })

  it('reads an explicit `large` WITH a filter as a preflighted both-backends run of that suite', () => {
    const a = parseArgs(['large', 'polish-children'])
    expect(a).toEqual({ tier: 'large', filter: ['polish-children'], flags: [], section: null, baseline: false, fullRun: true, isLargeEquivalent: true })
  })

  it('reads --baseline as a flag, never as a suite filter (point 294)', () => {
    const a = parseArgs(['--baseline'])
    expect(a.baseline).toBe(true)
    // The flag must not look like a filter: a bare `npm test -- --baseline`
    // stays the full LARGE run with its preflight and both backends.
    expect(a.filter).toEqual([])
    expect(a.fullRun).toBe(true)
    expect(a.isLargeEquivalent).toBe(true)
    expect(parseArgs(['large', '--baseline', 'polish-children']).filter).toEqual(['polish-children'])
    expect(parseArgs(['polish-children']).baseline).toBe(false)
  })

  it('reads --section=<name> as a value flag, never as a suite filter (point 566)', () => {
    const a = parseArgs(['enrichments', '--section=crocodile'])
    expect(a.section).toBe('crocodile')
    expect(a.filter).toEqual(['enrichments'])
    // Bare `--section` parses as an EMPTY request, which the runner refuses with
    // the attached form — the value would otherwise have landed in `filter` and
    // silently run a second suite instead.
    expect(parseArgs(['enrichments', '--section']).section).toBe('')
    expect(parseArgs(['enrichments']).section).toBe(null)
  })
})


describe('backend selection (mirrors _browser.mjs)', () => {
  it('makes WEBGPU the everyday lane an unpinned run gets (point 571)', () => {
    expect(DEFAULT_BACKEND).toBe('webgpu')
    expect(selectBackend(undefined)).toBe('webgpu')
    expect(selectBackend('WebGPU')).toBe('webgpu')
  })

  it('keeps a PINNED value exactly as pinned — nothing is upgraded to the default', () => {
    expect(selectBackend('webgl')).toBe('webgl')
    // `VERIFY_GL=` in a shell arrives as '', and an unknown value is not a
    // licence to run the player's lane: both stay on the regression lane.
    expect(selectBackend('')).toBe('webgl')
    expect(selectBackend('nonsense')).toBe('webgl')
  })

  it('mirrors the default of _browser.mjs, the module the suites actually read', async () => {
    const source = await readFile('scripts/verify/_browser.mjs', 'utf8')
    expect(source).toMatch(/process\.env\.VERIFY_GL \?\? 'webgpu'/)
  })
})

describe('the WebGL2-only suites keep a real lane (point 571)', () => {
  it('routes touch/voice to WebGL 2 on a WebGPU pass, and leaves the rest alone', () => {
    for (const s of WEBGL_ONLY_SUITES) {
      expect(laneFor(s, 'webgpu')).toBe('webgl')
      expect(laneFor(s, 'webgl')).toBe('webgl')
    }
    for (const s of ['polish-children', 'flow', 'collision']) {
      expect(laneFor(s, 'webgpu')).toBe('webgpu')
      expect(laneFor(s, 'webgl')).toBe('webgl')
    }
  })

  it('keeps voice IN the everyday SMALL gate now that the gate runs on WebGPU', () => {
    const small = suitesFor({ tier: 'small', backend: DEFAULT_BACKEND })
    expect(small).toContain('voice')
    expect(skippedSuites({ tier: 'small', backend: DEFAULT_BACKEND })).toEqual([])
    // …and it runs there on WebGL 2, the only lane that can drive it.
    expect(laneFor('voice', DEFAULT_BACKEND)).toBe('webgl')
  })

  it('never resolves a named WebGL2-only suite to NOTHING', () => {
    for (const s of WEBGL_ONLY_SUITES) {
      const picked = suitesFor({ tier: null, filter: [s], backend: DEFAULT_BACKEND })
      expect(picked).toEqual([s])
      expect(laneFor(picked[0], DEFAULT_BACKEND)).toBe('webgl')
    }
  })

  it('drops them ONLY where a companion WebGL 2 pass already ran them', () => {
    const opts = { tier: 'large', backend: 'webgpu', webglOnlyCovered: true }
    expect(suitesFor(opts)).toEqual(DEV_SUITES.filter((s) => !WEBGL_ONLY_SUITES.includes(s)))
    expect(skippedSuites(opts)).toEqual(['touch', 'voice'])
    // The WebGL 2 pass of the same command drops nothing.
    expect(skippedSuites({ tier: 'large', backend: 'webgl', webglOnlyCovered: false })).toEqual([])
  })
})

describe('suite selection per tier and backend', () => {
  it('runs the whole LARGE set on WebGL 2', () => {
    expect(suitesFor({ tier: null, backend: 'webgl' })).toEqual(DEV_SUITES)
    expect(suitesFor({ tier: 'large', backend: 'webgl' })).toEqual(DEV_SUITES)
  })

  it('drops exactly touch/voice on the SECOND (WebGPU) pass of a both-backends run', () => {
    const webgpu = suitesFor({ tier: 'large', backend: 'webgpu', webglOnlyCovered: true })
    expect(webgpu).not.toContain('touch')
    expect(webgpu).not.toContain('voice')
    expect(webgpu).toEqual(DEV_SUITES.filter((s) => !WEBGL_ONLY_SUITES.includes(s)))
    expect(skippedSuites({ tier: 'large', backend: 'webgpu', webglOnlyCovered: true })).toEqual(['touch', 'voice'])
    // Nothing is silently dropped on the WebGL 2 pass.
    expect(skippedSuites({ tier: 'large', backend: 'webgl' })).toEqual([])
    // …nor on a STANDALONE WebGPU run, which has no companion pass to lean on:
    // there they stay in the set and laneFor puts them on WebGL 2 (point 571).
    expect(suitesFor({ tier: 'large', backend: 'webgpu' })).toEqual(DEV_SUITES)
    expect(skippedSuites({ tier: 'large', backend: 'webgpu' })).toEqual([])
  })

  it('runs the SMALL gate on its own set, in LARGE order', () => {
    expect(suitesFor({ tier: 'small', backend: 'webgl' })).toEqual(
      DEV_SUITES.filter((s) => SMALL_SUITES.includes(s)),
    )
  })

  it('honours a suite filter and ignores unknown names', () => {
    expect(suitesFor({ tier: null, filter: ['polish-children', 'flow'], backend: 'webgl' })).toEqual(['flow', 'polish-children'])
    expect(suitesFor({ tier: null, filter: ['build', 'lint', 'unit'], backend: 'webgl' })).toEqual([])
    // A filtered WebGPU run KEEPS the WebGL2-only suite it named — it runs it on
    // WebGL 2 (laneFor). Dropping it would answer `npm test -- voice` with nothing.
    expect(suitesFor({ tier: null, filter: ['flow', 'voice'], backend: 'webgpu' })).toEqual(['flow', 'voice'])
  })
})

describe('both-backends LARGE wiring (point 204b)', () => {
  it('plans WebGL 2 first (full) then WebGPU (no preflight) for a bare LARGE run', () => {
    for (const argv of [[], ['large']]) {
      const { isLargeEquivalent } = parseArgs(argv)
      expect(planBackends({ isLargeEquivalent, verifyGl: undefined })).toEqual([
        { backend: 'webgl', skipPreflight: false, webglOnlyCovered: false },
        { backend: 'webgpu', skipPreflight: true, webglOnlyCovered: true },
      ])
    }
  })

  it('stays single-backend when VERIFY_GL is pinned (the per-backend clear command)', () => {
    const { isLargeEquivalent } = parseArgs(['large'])
    expect(planBackends({ isLargeEquivalent, verifyGl: 'webgpu' })).toEqual([])
    expect(planBackends({ isLargeEquivalent, verifyGl: 'webgl' })).toEqual([])
  })

  it('stays single-backend for the SMALL tier and a bare suite filter', () => {
    expect(planBackends({ ...parseArgs(['small']), verifyGl: undefined })).toEqual([])
    expect(planBackends({ ...parseArgs(['flow']), verifyGl: undefined })).toEqual([])
  })

  it('runs an explicitly-LARGE single suite on both backends (`npm test -- large polish-children`)', () => {
    const a = parseArgs(['large', 'polish-children'])
    expect(planBackends({ ...a, verifyGl: undefined }).map((p) => p.backend)).toEqual(['webgl', 'webgpu'])
    for (const p of planBackends({ ...a, verifyGl: undefined })) {
      expect(suitesFor({ tier: a.tier, filter: a.filter, backend: p.backend })).toEqual(['polish-children'])
    }
  })

  it('never recurses: a re-invoked pass plans no further passes', () => {
    const { isLargeEquivalent } = parseArgs([])
    expect(planBackends({ isLargeEquivalent, verifyGl: undefined, ranBoth: true })).toEqual([])
  })

  it('covers every render suite on BOTH backends across the planned passes', () => {
    const { tier, isLargeEquivalent } = parseArgs([])
    const plan = planBackends({ isLargeEquivalent, verifyGl: undefined })
    const perBackend = plan.map((p) => suitesFor({ tier, backend: p.backend, webglOnlyCovered: p.webglOnlyCovered }))
    const renderSuites = DEV_SUITES.filter((s) => !WEBGL_ONLY_SUITES.includes(s) && s !== 'docs')
    for (const s of renderSuites) for (const run of perBackend) expect(run).toContain(s)
    // The WebGL2-only pair is covered EXACTLY ONCE, on WebGL 2 — never zero times.
    for (const s of WEBGL_ONLY_SUITES) {
      const lanes = plan
        .filter((p, i) => perBackend[i].includes(s))
        .map((p) => laneFor(s, p.backend))
      expect(lanes).toEqual(['webgl'])
    }
  })

  it('sends the everyday commands to WebGPU while LARGE keeps both lanes (point 571)', () => {
    // The everyday gate and a per-point suite pick: one pass, on the player's backend.
    for (const argv of [['small'], ['polish-children'], ['flow', 'collision']]) {
      const a = parseArgs(argv)
      expect(planBackends({ ...a, verifyGl: undefined })).toEqual([])
      expect(selectBackend(process.env.VERIFY_GL_UNSET_FOR_TEST)).toBe('webgpu')
    }
    // LARGE is unchanged: still the regression lane FIRST, then the player's.
    const large = planBackends({ ...parseArgs(['large']), verifyGl: undefined })
    expect(large.map((p) => p.backend)).toEqual(['webgl', 'webgpu'])
  })
})

describe('a command line that would run nothing or the wrong thing is refused (point 622)', () => {
  it('refuses an unknown flag and names the ones that exist', () => {
    const msg = argsRefusal(['flow', '--bogus'])
    expect(msg).toMatch(/unknown flag\(s\): --bogus/)
    expect(msg).toMatch(/--baseline, --section=<name>, --on-load=</)
  })

  it('refuses a filter token naming no suite and lists the suites', () => {
    const msg = argsRefusal(['helth'])
    expect(msg).toMatch(/"helth"/)
    for (const s of DEV_SUITES) expect(msg).toContain(s)
    // The unsplit zsh shape of point 1192.
    expect(argsRefusal(['polish --section=village-loom'])).toMatch(/nothing would run/)
  })

  it('still parses the known flags, tiers, suites and stages', () => {
    expect(argsRefusal([])).toBeNull()
    expect(argsRefusal(['large'])).toBeNull()
    expect(argsRefusal(['small', '--on-load=defer'])).toBeNull()
    expect(argsRefusal(['flow', '--baseline'])).toBeNull()
    expect(argsRefusal(['enrichments', '--section=list'])).toBeNull()
    expect(argsRefusal(['unit', 'lint', 'preview'])).toBeNull()
    // Review round 1: a malformed spelling is refused, not quietly ignored.
    expect(argsRefusal(['--baseline=true'])).toMatch(/unknown flag/)
    expect(argsRefusal(['flow', '--on-load=sometimes'])).toMatch(/unknown flag/)
    expect(argsRefusal(['flow', '--section', 'x'])).toMatch(/--section=<name>/)
    expect(argsRefusal(['helth', '--section='])).toMatch(/--section=<name>/)
    // run-logged's own flags never reach run-all.
    const { own, forward } = parseRunLoggedArgs(['flow', '--quiet', '--again', '--keep', '50'])
    expect(own.quiet).toBe(true)
    expect(own.keep).toBe(50)
    expect(argsRefusal(forward)).toBeNull()
    // A numeric option does not swallow a following flag.
    expect(parseRunLoggedArgs(['flow', '--keep', '--bogus']).forward).toEqual(['flow', '--bogus'])
    expect(wantsHelp(parseRunLoggedArgs(['flow', '--tail', '--help']).forward)).toBe(true)
  })

  it('recognises --help and -h', () => {
    expect(wantsHelp(['--help'])).toBe(true)
    expect(wantsHelp(['flow', '-h'])).toBe(true)
    expect(wantsHelp(['flow'])).toBe(false)
    expect(RUN_ALL_USAGE).toMatch(/--section=<name>/)
  })

  it('never calls a run that ran nothing green', () => {
    expect(emptyRunRefusal({ ran: 0, filter: ['helth'] })).toMatch(/NOTHING RAN.*"helth"/)
    expect(emptyRunRefusal({ ran: 3, filter: [] })).toBeNull()
    // Review round 3: an empty pass is never 0; only the parent may accept it, and
    // a run whose EVERY pass was empty fails (`large voice` leaves only WebGPU empty).
    expect(EXIT_EMPTY_PASS).not.toBe(0)
    expect(everyPassEmpty([0, EXIT_EMPTY_PASS])).toBe(false)
    expect(everyPassEmpty([EXIT_EMPTY_PASS, EXIT_EMPTY_PASS])).toBe(true)
  })

  it('review round 2: env, duplicate section, swallowed selectors, backend wiring', () => {
    // Only the WebGPU pass the parent planned may end empty — never a hand-set env.
    const [webgl, webgpu] = planBackends({ ...parseArgs(['large', 'voice']), verifyGl: undefined })
    expect(passEnv(webgl)).toMatchObject({ VERIFY_GL: 'webgl', RVA_RAN_BOTH: '1' })
    expect(passEnv(webgl).RVA_SKIP_PREFLIGHT).toBeUndefined()
    expect(passEnv(webgpu)).toMatchObject({ VERIFY_GL: 'webgpu', RVA_SKIP_PREFLIGHT: '1', RVA_WEBGL_COVERED: '1' })
    // A second --section is refused, not silently dropped.
    expect(argsRefusal(['enrichments', '--section=a', '--section=b'])).toMatch(/more than once/)
    // A numeric option takes only a number; a selector after it stays a selector.
    expect(parseRunLoggedArgs(['--keep', 'flow']).forward).toEqual(['flow'])
    expect(parseRunLoggedArgs(['--tail', '30', 'flow']).own.tail).toBe(30)
    // --grep / --max on a run would swallow the selector: refused unless --show.
    const grep = parseRunLoggedArgs(['--grep', 'flow'])
    expect(grep.forward).toEqual([])
    expect(ownArgsRefusal(grep)).toMatch(/--grep only read a log/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--max', '10', 'flow']))).toMatch(/--max/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--max', '400', 'flow']))).toMatch(/--max/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--show', 'x.log', '--grep', 'FAIL']))).toBeNull()
    expect(ownArgsRefusal(parseRunLoggedArgs(['flow', '--quiet']))).toBeNull()
    // Round 3: a missing value is refused, never a silent default (that empties the selection).
    for (const bad of [['--keep'], ['--tail'], ['--show'], ['--log-file', '--bogus'], ['--grep']]) {
      expect(ownArgsRefusal(parseRunLoggedArgs(bad))).toMatch(/malformed/)
    }
    // `--grep -h` is a pattern, not a help request.
    const dashGrep = parseRunLoggedArgs(['--show', 'x.log', '--grep', '-h'])
    expect(dashGrep.own.grep).toBe('-h')
    expect(wantsHelp(dashGrep.forward)).toBe(false)
  })

  it('review round 4: the parent judges its passes; --show refuses an empty path and run arguments', () => {
    // The parent's real sequence, its spawn replaced by a status table.
    const plan = planBackends({ ...parseArgs(['large', 'voice']), verifyGl: undefined })
    const judge = (statuses) => {
      const seen = []
      const exit = runBackendPlan(plan, (pass) => (seen.push(pass.backend), statuses[seen.length - 1]),
        { notHeld: 2, filter: ['voice'], log: () => {} })
      return { exit, seen }
    }
    expect(judge([0, EXIT_EMPTY_PASS])).toEqual({ exit: 0, seen: ['webgl', 'webgpu'] })
    expect(judge([EXIT_EMPTY_PASS, EXIT_EMPTY_PASS]).exit).toBe(1)
    expect(judge([2, 0])).toEqual({ exit: 2, seen: ['webgl', 'webgpu'] })
    expect(judge([1, 0])).toEqual({ exit: 1, seen: ['webgl'] })
    // An empty path is no path, and `--show` takes no selector or run flag.
    expect(ownArgsRefusal(parseRunLoggedArgs(['--show', '']))).toMatch(/malformed.*--show needs a path/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--log-file', '']))).toMatch(/malformed.*--log-file needs a path/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--show', 'x.log', 'flow']))).toMatch(/--show only reads a log.*flow/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--show', 'x.log', '--tail']))).toMatch(/malformed/)
  })

  it('review round 5: a skipped requested suite, a bare --no-ladder, run options beside --show', () => {
    // Preflight ran, but the one named suite was skipped on this backend: not green.
    expect(emptyRunRefusal({ ran: 3, filter: ['voice'], picked: [] })).toMatch(/NOTHING REQUESTED RAN/)
    expect(emptyRunRefusal({ ran: 3, filter: ['voice', 'flow'], picked: ['flow'] })).toBeNull()
    expect(emptyRunRefusal({ ran: 3, filter: ['voice', 'build'], picked: [] })).toBeNull()
    // Round 6: a mixed selection whose every item was skipped is not green either.
    expect(emptyRunRefusal({ ran: 3, filter: ['voice', 'crossbrowser'], picked: [], crossSkipped: true }))
      .toMatch(/NOTHING REQUESTED RAN/)
    expect(emptyRunRefusal({ ran: 3, filter: ['voice', 'build'], picked: [], skipPreflight: true }))
      .toMatch(/NOTHING REQUESTED RAN/)
    expect(emptyRunRefusal({ ran: 3, filter: ['voice', 'crossbrowser'], picked: [] })).toBeNull()
    expect(ownArgsRefusal(parseRunLoggedArgs(['--show', 'a.log', '--show', 'b.log']))).toMatch(/more than once/)
    expect(emptyRunRefusal({ ran: 3, filter: [], picked: [] })).toBeNull()
    // Round 7: crossbrowser exiting clean with every engine skipped checked nothing.
    expect(crossbrowserCheckedNothing({ ok: true, pass: 0, fail: 0 })).toBe(true)
    expect(crossbrowserCheckedNothing({ ok: true, pass: 4, fail: 0 })).toBe(false)
    expect(crossbrowserCheckedNothing({ ok: false, pass: 0, fail: 0 })).toBe(false)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--no-ladder', '--again']))).toMatch(/malformed.*--no-ladder needs a reason/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['flow', 'polish', '--no-ladder', 'covering proof']))).toBeNull()
    expect(ownArgsRefusal(parseRunLoggedArgs(['--show', 'x.log', '--again', '--log-file', 'y.log'])))
      .toMatch(/--show only reads a log.*--again --log-file/)
    expect(ownArgsRefusal(parseRunLoggedArgs(['--show', 'x.log', '--tail', '30', '--grep', 'FAIL']))).toBeNull()
  })

  // The real entrypoints, end to end: each answers before the ladder, a log or a build.
  const script = (name) => fileURLToPath(new URL(`./${name}`, import.meta.url))
  const run = (name, args) => spawnSync(process.execPath, [script(name), ...args], { encoding: 'utf8', timeout: 20_000, windowsHide: true })

  it('run-all.mjs: an empty backend pass never exits 0, even with a hand-set pass env (round 3)', () => {
    const env = { ...process.env, RVA_RAN_BOTH: '1', RVA_SKIP_PREFLIGHT: '1', RVA_WEBGL_COVERED: '1', RVA_LADDER_ASKED: '1', VERIFY_GL: 'webgpu' }
    const pass = spawnSync(process.execPath, [script('run-all.mjs'), 'large', 'build', '--on-load=off'], { encoding: 'utf8', timeout: 20_000, env, windowsHide: true })
    expect(pass.status).toBe(EXIT_EMPTY_PASS)
    expect(pass.stdout).not.toMatch(/ALL GREEN/)
  })

  it('run-all.mjs: a typo exits non-zero naming the suites; --help exits 0 with usage', () => {
    const typo = run('run-all.mjs', ['helth'])
    expect(typo.status).toBe(1)
    expect(typo.stdout).toMatch(/no suite or stage named "helth"/)
    const help = run('run-all.mjs', ['--help'])
    expect(help.status).toBe(0)
    expect(help.stdout).toMatch(/^Usage: node scripts\/verify\/run-all\.mjs/)
  })

  it('run-logged.mjs: --help prints both usages and runs nothing; a typo is refused', () => {
    for (const spelling of ['--help', '-h']) {
      const help = run('run-logged.mjs', [spelling])
      expect(help.status).toBe(0)
      // Both usage blocks, by their own headers (round 6).
      expect(help.stdout).toMatch(/^Usage: node scripts\/verify\/run-logged\.mjs/m)
      expect(help.stdout).toMatch(/^Usage: node scripts\/verify\/run-all\.mjs/m)
      expect(help.stdout).not.toMatch(/ALL GREEN|SUITE\(S\) FAILED|=====/)
    }
    const typo = run('run-logged.mjs', ['helth'])
    expect(typo.status).toBe(1)
    expect(typo.stdout).toMatch(/"helth"/)
    // Round 4: `--show` with a stray selector is refused at the real entrypoint.
    const show = run('run-logged.mjs', ['--show', 'x.log', 'flow'])
    expect(show.status).toBe(1)
    expect(show.stdout).toMatch(/--show only reads a log/)
  }, 30_000)
})
