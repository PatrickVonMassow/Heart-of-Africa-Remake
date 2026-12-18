// The regression's suite→tier→BACKEND map, as pure functions (point 204).
//
// run-all.mjs is an orchestrator that spawns servers and child processes, so
// its wiring cannot be unit-tested as it stands. The DECISIONS it makes —
// which suites a tier runs, which backend(s) a command covers, and which
// suites a WebGPU pass must skip — are plain data transformations and live
// here, where the Vitest layer pins them (scripts/verify/tiers.test.mjs).
// run-all.mjs imports them; keep scripts/verify/README.md in lockstep.
import { isMainModule } from '../is-main.mjs'
import { USAGE } from '../cli-usage.mjs'

/**
 * The THEME suites `polish` was split into (point 1129). One suite per theme, so
 * a red costs only its own theme's pass; their boot and shared helpers live in
 * scripts/verify/_polish.mjs. Every section kept its name and its checks.
 */
export const POLISH_THEME_SUITES = ['polish-panorama', 'polish-speech', 'polish-settlement', 'polish-children', 'polish-villagers', 'polish-villager-figures']

/**
 * Every browser/data suite of the LARGE tier, in run order. `docs` is a pure
 * Node check that rides along for a single report.
 */
export const DEV_SUITES = [
  'docs', 'board-layout', 'startup', 'world', 'i18n', 'flow', 'health', 'events', 'collision', 'handwriting',
  ...POLISH_THEME_SUITES, 'communication', 'gamepad', 'touch', 'voice', 'settings', 'enrichments', 'wildlife', 'invariants',
  'benchmark', 'report',
]


/**
 * The SMALL everyday gate (point 173): fast, low-flake core coverage — doc/i18n
 * consistency, the board layout, the one E2E core loop, health/events/collision
 * and TTS. A strict subset of DEV_SUITES.
 */
export const SMALL_SUITES = ['docs', 'board-layout', 'i18n', 'flow', 'health', 'events', 'collision', 'voice']

/**
 * WebGL2-ONLY suites (user decision 20.07.2026): headless WebGPU under system
 * Chrome can drive neither touch's CDP touch events nor voice's TTS speak
 * state, and BOTH were verified to render correctly on the WebGL 2 path — so
 * they are never launched on WebGPU, and never false-fail on a harness
 * limitation. Everything else runs on the selected backend.
 *
 * WHERE they run changed with the lane swap (point 571): they are ROUTED to
 * WebGL 2 (`laneFor`) wherever a run picks them, so `voice` stays inside the
 * everyday SMALL gate rather than dropping out of it when that gate moved to
 * WebGPU. They are SKIPPED only where a companion WebGL 2 pass in the SAME
 * command already ran them — the second pass of a both-backends LARGE run.
 */
export const WEBGL_ONLY_SUITES = ['touch', 'voice']

/**
 * The backend an unpinned run uses (point 571, user 09.08.2026). WebGPU is the
 * PLAYER's backend, and every one-backend defect on record showed there while
 * WebGL 2 stayed green (points 210/334/506) — never the other way round. So the
 * everyday lane (the SMALL tier, a bare suite filter) is WebGPU, and WebGL 2 is
 * the REGRESSION lane, run by every unpinned LARGE (a LARGE with VERIFY_GL set
 * runs that one lane only; across a backend-neutral diff the wrapper keeps
 * WebGL 2 from the last receipt, point 1026). Measured on this host, WebGPU is not
 * the slower lane, so the swap costs no run time.
 */
export const DEFAULT_BACKEND = 'webgpu'

/**
 * Suites that need NO dev server: pure Node checks that read the checkout and
 * the board-layout check that renders self-contained HTML in bundled Chromium.
 * Naming them keeps these runs free of a Vite start-up (and lets the baseline
 * classifier run the BASELINE tree's own copy of such a script, since there is
 * no server whose code could differ instead).
 */
export const SERVERLESS_SUITES = ['docs', 'board-layout']

/** Does this suite selection need a dev server at all? */
export function needsDevServer(suites) {
  return (suites ?? []).some((s) => !SERVERLESS_SUITES.includes(s))
}

/** Does this selection need the fast GPU-backend preflight? Pure Node suites,
 *  the serverless board-layout check (bundled Chromium, no dev server) and
 *  build/lint/unit selections do not; every dev-server suite and the production
 *  preview do. Kept pure so the runner cannot silently move the probe onto every command. */
export function needsGpuBackendProbe(suites, { preview = false } = {}) {
  return preview || needsDevServer(suites)
}

/** The renderer backend a VERIFY_GL value selects (mirrored from _browser.mjs).
 *  UNSET means the everyday lane, DEFAULT_BACKEND; any other value than 'webgpu'
 *  (including an empty string, which a shell writes for `VERIFY_GL=`) is the
 *  WebGL 2 regression lane, so a pinned value is never quietly upgraded. */
export function selectBackend(verifyGl) {
  return String(verifyGl ?? DEFAULT_BACKEND).toLowerCase() === 'webgpu' ? 'webgpu' : 'webgl'
}

/**
 * The backend ONE suite runs on inside a pass on `backend` (point 571). The
 * WebGL2-only suites are routed to WebGL 2 instead of being dropped, so making
 * WebGPU the everyday lane cannot silently take `voice` out of the SMALL gate.
 * run-all.mjs sets VERIFY_GL per suite from this, so each suite's run record
 * names the backend it really opened.
 */
export function laneFor(suite, backend) {
  return WEBGL_ONLY_SUITES.includes(suite) ? 'webgl' : backend
}

/**
 * Split the CLI args into the tier token, the suite-name filter and the flags,
 * and derive the run-shape fields that follow from them:
 *   fullRun          — do the preflight (build + lint + unit): the bare default
 *                      or an explicit tier; a bare suite filter skips it.
 *   isLargeEquivalent — the LARGE tier was named, or nothing at all: the shape
 *                      that covers BOTH backends. A suite filter beside
 *                      `large` still narrows the suites that run.
 *   baseline         — `--baseline` (run-all also honours VERIFY_BASELINE=1,
 *                      through wantsBaseline): the HAND baseline diagnosis;
 *                      since point 1135 the runner only prints the command
 *                      for it. Flags are VALUE-LESS on purpose: a
 *                      `--flag <value>` pair would leave the value looking like
 *                      a suite filter and silently turn a LARGE run into a
 *                      single-suite, single-backend one.
 *   section          — `--section=<name>`: run ONE declared section of the named
 *                      suite (point 566). It carries a value, so it is written
 *                      ATTACHED for exactly the reason above; `--section` bare
 *                      parses as '' and the runner refuses it with the right
 *                      form rather than running the whole suite.
 */
export function parseArgs(argv) {
  const tier = argv.includes('small') ? 'small' : argv.includes('large') ? 'large' : null
  const flags = argv.filter((a) => a.startsWith('-'))
  const filter = argv.filter((a) => a !== 'small' && a !== 'large' && !a.startsWith('-'))
  const sectionFlag = flags.find((f) => f === '--section' || f.startsWith('--section='))
  return {
    tier,
    filter,
    flags,
    section: sectionFlag === undefined ? null : sectionFlag.slice('--section='.length),
    baseline: flags.includes('--baseline'),
    fullRun: tier !== null || filter.length === 0,
    isLargeEquivalent: tier === 'large' || (tier === null && filter.length === 0),
  }
}

/** Filter tokens run-all.mjs reads as a preflight STAGE rather than a suite. */
export const STAGE_SELECTORS = ['build', 'lint', 'unit', 'preview', 'crossbrowser']
/** The flags run-all.mjs reads, each with its value attached (`--x=v`). */
export const RUN_ALL_FLAGS = ['--section', '--baseline', '--on-load']
/** The values `--on-load=` accepts (machine-load-core.mjs ON_LOAD). */
const ON_LOAD_MODES = ['flag', 'defer', 'off', 'proceed']

export const RUN_ALL_USAGE = [
  'Usage: node scripts/verify/run-all.mjs [small|large] [<suite|stage>…] [flags]',
  '  (no selector)       the whole LARGE regression, both backends unless VERIFY_GL is pinned',
  '  small | large       a tier',
  '  <suite>…            only the named suite(s), e.g. `flow`',
  `  <stage>…            only a preflight stage: ${STAGE_SELECTORS.join(', ')}`,
  '  --section=<name>    ONE declared section of ONE suite (`--section=list` names them)',
  '  --on-load=<mode>    machine-load handling: flag (default), defer, proceed, off',
  '  --baseline          print the baseline-classify hint for a red',
  '  --help, -h          this text; nothing runs',
  `Suites: ${DEV_SUITES.join(', ')}`,
].join('\n')

/** `--help` / `-h` anywhere on the command line: print usage, run nothing. */
export function wantsHelp(argv) {
  return Array.isArray(argv) && argv.some((a) => a === '--help' || a === '-h')
}

/**
 * Why run-all.mjs must refuse this command line BEFORE anything is built or
 * booted, or null. An unknown flag used to be ignored (and with no selector
 * left, start a full LARGE run); a selector naming no suite used to intersect
 * to the empty set and report `ALL GREEN — 0 suites run`. Total: never throws.
 */
export function argsRefusal(argv) {
  const { filter, flags, section } = parseArgs(Array.isArray(argv) ? argv : [])
  // Exact spellings only: `--baseline=true` would pass a name check and then do nothing.
  const known = (f) => f === '--baseline' || f === '--section' || f.startsWith('--section=') ||
    ON_LOAD_MODES.some((m) => f === `--on-load=${m}`)
  const unknownFlags = flags.filter((f) => !known(f))
  if (unknownFlags.length) {
    return `unknown flag(s): ${unknownFlags.join(' ')} — run-all.mjs reads --baseline, --section=<name>, ` +
      `--on-load=<${ON_LOAD_MODES.join('|')}>; --help prints the usage`
  }
  // One section per run: parseArgs reads the first, so a second would be silently dropped.
  if (flags.filter((f) => f === '--section' || f.startsWith('--section=')).length > 1) {
    return '--section given more than once — a run takes ONE section: `--section=<name>`'
  }
  // Refused here, before the ladder: a bare `--section x` would leave `x` looking like a suite.
  if (section === '') return '--section needs a section NAME attached to it: `--section=<name>`'
  const unknown = filter.filter((t) => !DEV_SUITES.includes(t) && !STAGE_SELECTORS.includes(t))
  if (unknown.length) {
    return `no suite or stage named ${unknown.map((t) => JSON.stringify(t)).join(', ')} — nothing would run.\n` +
      `Suites: ${DEV_SUITES.join(', ')}\nStages: ${STAGE_SELECTORS.join(', ')}\nTiers: small, large`
  }
  return null
}

/**
 * Exit status of a both-backend PASS that ran nothing. Never 0: only the parent,
 * which saw the sibling pass run, may accept it (`large voice` leaves the WebGPU
 * pass empty), so a hand-set pass env can never turn an empty run green.
 */
export const EXIT_EMPTY_PASS = 3

/** The parent's verdict over its passes' exit statuses: every pass empty = nothing ran. */
export function everyPassEmpty(statuses) {
  return statuses.length > 0 && statuses.every((s) => s === EXIT_EMPTY_PASS)
}

/**
 * A finished run that ran NOTHING it was asked for is a failure, never ALL GREEN.
 * With a filter, every named item must be judged: a suite runs only if it is in
 * `picked` (the set after backend skips), a preflight stage only without
 * `skipPreflight`, `crossbrowser` only without `crossSkipped`. A selection whose
 * every item was skipped proved nothing, even if the tier's preflight ran
 * (review rounds 5 and 6: `small voice crossbrowser` on a covered WebGPU pass).
 */
export function emptyRunRefusal({ ran, filter = [], picked = null, skipPreflight = false, crossSkipped = false }) {
  const what = filter.length ? `the selection ${JSON.stringify(filter.join(' '))}` : 'the selection'
  if (ran === 0) return `NOTHING RAN — 0 suites run is a failure verdict: ${what} matched no suite or stage`
  if (!picked || filter.length === 0) return null
  const runs = (t) => DEV_SUITES.includes(t) ? picked.includes(t)
    : t === 'crossbrowser' ? !crossSkipped
    : STAGE_SELECTORS.includes(t) ? !skipPreflight
    : false
  if (filter.some(runs)) return null
  return `NOTHING REQUESTED RAN — every item ${what} named was skipped on this backend; the rest proves nothing`
}

/**
 * A clean crossbrowser exit with zero PASS and zero FAIL lines checked nothing:
 * every engine was missing and skipped (review round 7). Its pass is graceful,
 * but a selection naming crossbrowser must treat it as skipped, not as run.
 */
export function crossbrowserCheckedNothing({ ok, pass, fail }) {
  return ok && pass + fail === 0
}

/** The tier's set, or the explicit filter intersected with the known suites. */
function chosenSuites(tier, filter) {
  return filter.length ? DEV_SUITES.filter((s) => filter.includes(s)) : tier === 'small' ? SMALL_SUITES : DEV_SUITES
}

/**
 * The suites this invocation runs, in run order. `webglOnlyCovered` says a
 * companion WebGL 2 pass in the SAME command already ran the WebGL2-only suites
 * — true only for the WebGPU pass of a both-backends LARGE run, where running
 * them again would just repeat that pass. Everywhere else they stay in the set
 * and `laneFor` puts them on WebGL 2.
 */
export function suitesFor({ tier, filter = [], backend = DEFAULT_BACKEND, webglOnlyCovered = false }) {
  const drop = backend === 'webgpu' && webglOnlyCovered
  return chosenSuites(tier, filter).filter((s) => !(drop && WEBGL_ONLY_SUITES.includes(s)))
}

/** The suites this invocation drops (logged as an explicit SKIP, never a silent gap). */
export function skippedSuites({ tier, filter = [], backend = DEFAULT_BACKEND, webglOnlyCovered = false }) {
  const drop = backend === 'webgpu' && webglOnlyCovered
  return chosenSuites(tier, filter).filter((s) => drop && WEBGL_ONLY_SUITES.includes(s))
}

/**
 * Which backend pass(es) a command covers — the point-204(b) both-backends
 * wiring. A LARGE-equivalent run with NO pinned VERIFY_GL re-invokes itself
 * twice: the full LARGE on WebGL 2 (preflight + preview), then the render
 * suites on WebGPU (the backend-agnostic build/lint/unit preflight and the prod
 * preview were already proven, so they are skipped). A pinned VERIFY_GL, the
 * SMALL tier and a bare single-suite filter each stay a single-backend pass —
 * on the everyday lane, DEFAULT_BACKEND, unless VERIFY_GL says otherwise.
 *
 * `webglOnlyCovered` marks the pass whose companion already ran touch/voice, so
 * only that one drops them (see suitesFor).
 *
 * Returns [] when this process should just run itself on `selectBackend(verifyGl)`.
 */
export function planBackends({ isLargeEquivalent, verifyGl, ranBoth = false }) {
  if (!isLargeEquivalent || verifyGl !== undefined || ranBoth) return []
  return [
    { backend: 'webgl', skipPreflight: false, webglOnlyCovered: false },
    { backend: 'webgpu', skipPreflight: true, webglOnlyCovered: true },
  ]
}

/**
 * The both-backend parent's sequence over its planned passes (run-all.mjs):
 * `runPass(pass)` returns the pass's exit status. A red that HOLDS stops the
 * sequence; a red charged elsewhere (`notHeld`) runs on and fails at the END
 * (point 1135); a pass that ran nothing (EXIT_EMPTY_PASS) is judged only here —
 * every pass empty is a failure (point 622). Returns the run's exit status.
 */
export function runBackendPlan(plan, runPass, { notHeld: exitNotHeld, filter = [], log = console.log }) {
  const notHeld = []
  const statuses = []
  for (const [i, pass] of plan.entries()) {
    const label = pass.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2'
    const shape = pass.skipPreflight ? 'render suites; preflight/preview already proven' : 'full, with preflight'
    log(`\n===== LARGE regression — backend ${i + 1}/${plan.length}: ${label} (${shape}) =====`)
    const status = runPass(pass)
    statuses.push(status)
    if (status === EXIT_EMPTY_PASS) continue
    if (status === exitNotHeld) {
      notHeld.push(label)
      log(
        `\nThe ${label} pass is RED, and its own accounting charges every red elsewhere — regression verdict unchanged. ` +
          'Continuing to the remaining backend(s); this run fails at its END (point 1135).',
      )
      continue
    }
    if (status !== 0) {
      log(`\nLARGE FAILED on the ${label} backend — a red that HOLDS; not proceeding to the remaining backend(s).`)
      return status
    }
  }
  if (everyPassEmpty(statuses)) {
    log(`\n${emptyRunRefusal({ ran: 0, filter })}`)
    return 1
  }
  if (notHeld.length > 0) {
    log(`\nLARGE FAILED AT ITS END — red on ${notHeld.join(' and ')}, every red charged elsewhere. Every planned backend ran; none was skipped.`)
    return exitNotHeld
  }
  return 0
}

/** The env a planned backend pass is re-invoked with (run-all.mjs). */
export function passEnv(pass) {
  return {
    RVA_RAN_BOTH: '1',
    VERIFY_GL: pass.backend,
    ...(pass.skipPreflight ? { RVA_SKIP_PREFLIGHT: '1' } : {}),
    ...(pass.webglOnlyCovered ? { RVA_WEBGL_COVERED: '1' } : {}),
  }
}

/** The map and how to run it — printed when this module is started directly:
 *  the shared usage entry (scripts/cli-usage.mjs) plus the live suite lists. */
export const TIERS_USAGE = [
  USAGE.tiers,
  `       SMALL: ${SMALL_SUITES.join(', ')}`,
  `       LARGE: ${DEV_SUITES.join(', ')}`,
  `       WebGL-2-only (routed there): ${WEBGL_ONLY_SUITES.join(', ')}`,
].join('\n')

if (isMainModule(import.meta.url)) console.log(TIERS_USAGE)
