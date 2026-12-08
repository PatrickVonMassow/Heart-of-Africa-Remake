// AWAITING A RUN INSTEAD OF POLLING IT (point 592) — the pure decision half.
//
// WHY: measured over six days (09.08.2026), waiting cost more than any other
// single habit in this project. 2857 responses were poll answers (10.9 % of the
// weighted spend) and another 1189 were bare idle holders (3.6 %); the longest
// unbroken poll chain was 437 responses for a result that is one word. One
// 42-minute LARGE run (the single-pass plan of 09.08.2026; a both-backend LARGE
// measured 115-121 min in September) polled every 30 s costs ~1.9 M weighted for
// the loop alone. Nothing about that loop is work: it re-reads a log that has not
// changed to learn a fact the process will announce by itself.
//
// THE RULE THIS MODULE ENCODES:
//   1. A long run is AWAITED, not polled — either through the harness'
//      completion notification (a background run announces its own exit) or
//      through ONE blocking call with a timeout.
//   2. Where a poll is genuinely unavoidable, the FIRST wait is 0.9 × the
//      suite's MEASURED median runtime, not 30 s. The medians are below and
//      come from docs/picture-check-cost.md §1 — the same table, pinned by
//      run-wait-core.test.mjs so the two cannot drift apart.
//   3. After MAX_POLLS the poll loop is over: the run is awaited blocking, and
//      it is HUNG only once it is past its ceiling AND silent (pollBudget). 13
//      chains of ten or more polls carried 4.9 % of the whole window's spend.
//   4. The count is PRINTED, not remembered. `run-wait.mjs --status` is the one
//      counted poll and the verify wrapper prints the total in its receipt, so
//      the rule is visible in the transcript rather than trusted.
//
// Everything here is data-in / data-out so the Vitest layer can pin it; all
// process work lives elsewhere — the record file and the frame scan in
// run-record.mjs, the blocking wait in run-wait.mjs, the writing in run-logged.mjs.
import { POLISH_THEME_SUITES, laneFor, parseArgs, planBackends, selectBackend, suitesFor } from './tiers.mjs'
import {
  PROGRESS_LEASE_MS, SUITE_CEILING_MS, WAIT_EXPECTATION_FLOOR_MS, WAIT_LEASE_CAP_MS,
} from '../wait-lease-core.mjs'

/**
 * MEASURED median wall clock per suite, in SECONDS, on the WebGL 2 lane —
 * verbatim from docs/picture-check-cost.md §1 ("Per suite: screenshots, bytes,
 * runtime"). Several rest on a single observation, which is why they are a
 * planning figure and never an assertion: they size a WAIT, and a wait that is
 * 20 % short costs one more check, not a wrong verdict.
 *
 * Keep in lockstep with that table — run-wait-core.test.mjs parses the document
 * and fails when a number here no longer matches it.
 *
 * `polish` stays here as the MEASUREMENT it was although no suite of that name
 * runs any more: point 1129 split it into theme suites. UNMEASURED_SUITES names the current themes, whose full
 * runtimes are still unmeasured. Its row is
 * no planning figure for a single theme — a theme is a fraction of that pass.
 */
export const SUITE_RUNTIME_S = Object.freeze({
  enrichments: 951.1,
  polish: 340.9,
  flow: 140.4,
  world: 73.1,
  i18n: 34.4,
  handwriting: 34.9,
  settings: 194.2,
  voice: 120.1,
  collision: 66.5,
  benchmark: 133.8,
  health: 61.8,
  preview: 29.0,
  events: 46.1,
  gamepad: 67.6,
  invariants: 167.0,
  touch: 75.1,
})

/**
 * How many FRAMES a passing run of each suite writes — the same table's shot
 * column. This is the half point 375 could not see: its shutter refuses a frame
 * whose subject is missing, but a frame that was never written AT ALL goes
 * unnoticed by it, and a run that photographed 60 of its 93 frames used to exit
 * 0 unremarked. Awaiting instead of polling is the moment to make the run state one checkable
 * object, so the receipt carries expected-against-written.
 */
export const SUITE_FRAMES = Object.freeze({
  enrichments: 37,
  polish: 21,
  flow: 8,
  world: 8,
  i18n: 5,
  handwriting: 3,
  settings: 3,
  voice: 3,
  collision: 2,
  benchmark: 1,
  health: 1,
  preview: 1,
  events: 0,
  gamepad: 0,
  invariants: 0,
  touch: 0,
})

/**
 * Suites whose RUNTIME the cost measurement never recorded: `docs` opens no
 * browser, `board-layout`, `communication` and `wildlife` were added after the measurement,
 * and `startup`/`report`/`crossbrowser` predate the recording window. They are NAMED
 * rather than silently treated as zero — an estimate that quietly omits a suite
 * is how a wait comes out too short and the poll loop returns.
 */
export const UNMEASURED_SUITES = Object.freeze(['docs', 'board-layout', 'startup', 'report', 'crossbrowser', 'communication', 'wildlife', ...POLISH_THEME_SUITES])

/**
 * Their FRAME counts, which — unlike their runtimes — can be established by
 * reading the suite: `startup` takes exactly one shutter frame
 * (`142-startup-picture-live`, scripts/verify/startup.mjs), `communication`
 * takes 48, `wildlife` one (`362-crossing-turned-back`), and `docs`, `board-layout`, `report` and `crossbrowser` take none. Kept apart from
 * SUITE_RUNTIME_S's
 * table so the lockstep test can hold that table to the document verbatim
 * while these stay counted from the source.
 *
 * Without `startup` here every clean LARGE run reported one frame MORE than it
 * expected, and a permanent false alarm is how a reader learns to skip the one
 * line that would have caught a missing picture.
 *
 * The polish themes are counted from source. For the village split, count
 * the default full pass, including the two saved figure-micro composites.
 * The garment rows are opt-in and the steadying palm shoots two views of
 * whichever hand is engaged.
 */
export const COUNTED_SUITE_FRAMES = Object.freeze({
  docs: 0, 'board-layout': 0, startup: 1, report: 0, crossbrowser: 0, communication: 48, wildlife: 1,
  'polish-panorama': 13, 'polish-speech': 9, 'polish-settlement': 18, 'polish-children': 15, 'polish-villagers': 35,
  'polish-villager-figures': 57,
})

/** When the runtime/shot table was measured — printed with a frames verdict, so
 *  a reader can tell "the table is older than the suites" from "a suite stopped
 *  short". */
const FRAME_TABLE_MEASURED = '09.08.2026'

/**
 * WHAT A WHOLE RUN REALLY TOOK — docs/picture-check-cost.md §7, measured
 * 09.09.2026 over the 35 finished run records of point 1065.
 *
 * WHY THIS SITS BESIDE `SUITE_RUNTIME_S` AND NOT INSIDE IT (point 1083): the
 * per-suite table is the 09.08.2026 baseline the runner PLANS from, and it stays
 * exactly what it measured. What it cannot say is what the assembled run costs
 * end to end — when the bands were measured, the plan it produced for a
 * both-backend LARGE was 80 min 48 s against a real 115.3–120.9, and for a whole
 * `polish` pass (split since) 5 min 41 s against 9.9–61.5. With the plan a third to two thirds short, a 62-minute `polish` run
 * and a fifth two-hour LARGE never read as out of band. So the observed band is
 * PRINTED under the planned expectation, and the reader compares; `waitPlan`
 * also lets a band's high end choose foreground or background and the timeout.
 *
 * THESE ARE OUTLIER BANDS, NEVER TARGETS. A second author held a worktree for
 * part of the window and the host is shared, and §1 already records a 19 %
 * spread from load alone. 118 minutes is inside the band; 200 is not. That is
 * what the figure is for — no guard fails on it.
 */
export const SEPTEMBER_BANDS = Object.freeze({
  measured: '09.09.2026',
  source: 'docs/picture-check-cost.md §7',
  load: 'shared host, a second author on it for part of the window — an outlier band, not a target',
  kinds: Object.freeze({
    large: Object.freeze({
      label: 'LARGE, both backends, ran to the end',
      n: 5,
      lowMin: 115.3,
      highMin: 120.9,
      medianMin: 118.8,
      note: 'eight further LARGE runs aborted early, 0.4–42.1 min (median 4.6)',
    }),
    // Measured on the whole `polish` before point 1129 split it by theme: the
    // shape it describes is now ALL FIVE theme suites in one backend's pass.
    polish: Object.freeze({
      label: 'whole `polish` (now its theme suites together), one backend',
      n: 6,
      lowMin: 9.9,
      highMin: 61.5,
      medianMin: 55.2,
      note: '',
    }),
    section: Object.freeze({
      label: 'one `--section` of a suite, measured on `polish`',
      n: 16,
      lowMin: 0.2,
      highMin: 7.4,
      medianMin: 2.9,
      // The sections were measured inside `polish`; each now lives, unchanged,
      // in one of its theme suites, so a section of any theme is that population.
      measuredOn: POLISH_THEME_SUITES,
      note: 'the plan above quotes the WHOLE suite — the six whole `polish` passes of the same window ran 9.9–61.5 min, median 55.2',
    }),
  }),
})

/**
 * The §7 band this invocation falls in, or null when nothing was measured for
 * its shape. A `--section` run is judged by its FLAG first: it is the cheap rung
 * whatever suite it names, and quoting it the whole suite's time without saying
 * so is exactly what made a section run look as expensive as the pass.
 */
export function observedBand({ isLargeEquivalent = false, passes = 1, section = null, suites = [] } = {}) {
  const kinds = SEPTEMBER_BANDS.kinds
  const list = [...new Set((suites ?? []).map((s) => String(s)))]
  if (section !== null && section !== undefined && String(section) !== '') {
    // The band was measured on `polish` sections alone. Reported for another
    // suite it names the suite it did NOT cover, rather than quoting polish's
    // minutes as if they were enrichments'.
    const elsewhere = list.length === 1 && !kinds.section.measuredOn.includes(list[0]) ? list[0] : ''
    return { key: 'section', ...kinds.section, elsewhere }
  }
  // THE BAND MUST MATCH THE SHAPE THAT WAS MEASURED (Astra, four-eyes round 1).
  // The five LARGE runs were BOTH-backend runs; `VERIFY_GL=webgl npm test` is
  // one pass and roughly half the work, and handing it a 115–121 min band would
  // make a normal run look fast rather than say nothing.
  if (isLargeEquivalent) return passes >= 2 ? { key: 'large', ...kinds.large } : null
  if (list.length === POLISH_THEME_SUITES.length && POLISH_THEME_SUITES.every((s) => list.includes(s))) {
    return { key: 'polish', ...kinds.polish }
  }
  return null
}

/** The band as the two lines `--plan` prints under its expectation. */
export function formatObservedBand(band) {
  if (!band) return []
  const range = `${band.lowMin.toFixed(1)}–${band.highMin.toFixed(1)} min (median ${band.medianMin.toFixed(1)})`
  const lines = [`  observed: ${range} over ${band.n} run(s), ${band.label} — ${SEPTEMBER_BANDS.measured}, ${SEPTEMBER_BANDS.source}`]
  if (band.elsewhere) {
    lines.push(`            NOT measured on \`${band.elsewhere}\` — nothing timed that suite's sections, so this band says nothing about them`)
  }
  if (band.note) lines.push(`            ${band.note}`)
  lines.push(`            ${SEPTEMBER_BANDS.load}`)
  return lines
}

/** The first wait is 0.9 × the planned median: long enough that a run on its
 *  plan is almost over, short enough that it is not idling past the end. Whole
 *  passes run well past the plan (SEPTEMBER_BANDS), which the later waits and
 *  `waitPlan`'s observed band cover. */
export const FIRST_WAIT_FRACTION = 0.9

/** Every wait after the first, as a fraction of the expected runtime. */
const FOLLOW_WAIT_FRACTION = 0.1

/** No wait shorter than this — a one-second re-check is a poll with a new name. */
export const MIN_WAIT_MS = 10_000

/** After this many counted polls the loop is over: await the run blocking (it is
 *  hung only past its ceiling and silent — see pollBudget). */
export const MAX_POLLS = 5

/*
 * THE WALL-CLOCK CEILING, NOT A MULTIPLE OF AN ESTIMATE (point 1135).
 *
 * The hung mark used to be 2.5x the `--plan` estimate, and the project has
 * MEASURED that estimate to be a third to two thirds of the real cost: the plan
 * for a whole `polish` pass is 5 min 41 s against a measured 9.9-61.5 min, so
 * the mark fell at 14 minutes and every healthy pass crossed it. On 15.09.2026
 * a `polish` run that had already written 34 of its 21 expected frames was
 * reported HUNG at 17 min 28 s and ended, and with it the only covering picture
 * run the release was waiting for.
 *
 * A wrong estimate must not decide it. The ceiling is the one the runner itself
 * enforces — `VERIFY_SUITE_TIMEOUT_MS` in run-all.mjs, 45 minutes unless that
 * variable overrides it, at which a suite is KILLED (SUITE_CEILING_MS in
 * wait-lease-core.mjs) — added to whatever this run was planned to cost. Past its
 * plan by a whole suite ceiling AND silent for a progress lease, a run has
 * outlived the mechanism that would have ended it; below that it is SLOW, and
 * ending it is a HAND decision, never this tool's.
 */

/**
 * Past this wall-clock mark a run that has also been SILENT for a progress lease
 * is HUNG, not slow: its own plan plus one whole suite ceiling, bounded exactly
 * as the lease bounds it.
 *
 * ONE CALCULATION, TWO READERS. The counted poll and the lease used to compute
 * this mark separately, and at the edges they disagreed: with the ceiling raised
 * to two hours the lease called a silent run hung at 120 minutes while `--status`
 * still answered `poll` at 121, and a negative override could put the poll's mark
 * BEFORE the run's own estimate (cross-vendor review, 17.09.2026). The cap and
 * the non-negative clamp come from the lease, so the two cannot drift apart.
 */
export const hungMarkMs = (expectedMs = null, ceilingMs = SUITE_CEILING_MS) => {
  // The floor too: an UNMEASURED run is not one with a plan of zero, and the
  // lease has always read it that way.
  const expected = Math.max(Number.isFinite(expectedMs) && expectedMs > 0 ? expectedMs : 0, WAIT_EXPECTATION_FLOOR_MS)
  const ceiling = Math.max(0, Number.isFinite(ceilingMs) ? ceilingMs : 0)
  return Math.min(expected + ceiling, WAIT_LEASE_CAP_MS)
}

/**
 * The longest blocking call this module PLANS (an explicit `--timeout` given to
 * run-wait.mjs is taken as asked). The harness caps a shell call at 600 s, so anything longer than this CANNOT be a blocking call and
 * must ride on the background run's completion notification instead. Kept just
 * under the cap so the call reports its own timeout rather than being killed.
 */
export const BLOCKING_LIMIT_MS = 590_000

/** Milliseconds a suite is expected to take, or null when it was never measured. */
export function suiteRuntimeMs(suite) {
  const s = SUITE_RUNTIME_S[String(suite ?? '')]
  return Number.isFinite(s) ? Math.round(s * 1000) : null
}

/** Frames a passing run of this suite writes, or null when nothing establishes it. */
export function suiteFrames(suite) {
  const key = String(suite ?? '')
  const n = SUITE_FRAMES[key] ?? COUNTED_SUITE_FRAMES[key]
  return Number.isFinite(n) ? n : null
}

/**
 * What a run of these suites is expected to cost, and which of them nobody has
 * measured. `passes` is the number of backend passes the command plans: the
 * second pass of a both-backends LARGE run repeats the render suites, so its
 * time adds while its FRAMES do not (they overwrite the same files).
 */
export function expectedRuntimeMs(suites = [], { passes = 1 } = {}) {
  const list = [...new Set((suites ?? []).map((s) => String(s)))]
  let ms = 0
  const unmeasured = []
  for (const s of list) {
    const one = suiteRuntimeMs(s)
    if (one === null) unmeasured.push(s)
    else ms += one
  }
  return { ms: ms * Math.max(1, passes), unmeasured, measured: list.length - unmeasured.length }
}

/**
 * How many DISTINCT frame files a run of these suites should leave behind.
 * Distinct, not written: a both-backends run photographs the same names twice,
 * so counting writes would demand 182 files where 93 exist.
 */
export function expectedFrames(suites = []) {
  const list = [...new Set((suites ?? []).map((s) => String(s)))]
  let frames = 0
  const unmeasured = []
  for (const s of list) {
    const one = suiteFrames(s)
    if (one === null) unmeasured.push(s)
    else frames += one
  }
  return { frames, unmeasured }
}

/**
 * WHAT THIS INVOCATION WILL ACTUALLY RUN, and what that is expected to cost.
 *
 * The suite→tier→backend map is `tiers.mjs` and stays the single source of it:
 * a receipt that listed a different suite set from the one the runner drives
 * would be a second truth, and this project has paid for those. `argv` is the
 * runner's own argument list, `verifyGl` the pinned backend (undefined means
 * unpinned, which is what makes a LARGE run cover both).
 *
 * Time adds per PASS (the second backend pass repeats the render suites);
 * frames do NOT (it overwrites the same files), so they are counted over the
 * union.
 */
export function planRun({ argv = [], verifyGl } = {}) {
  const { tier, filter, fullRun, isLargeEquivalent, section } = parseArgs(argv)
  const plan = planBackends({ isLargeEquivalent, verifyGl, ranBoth: false })
  const passes =
    plan.length > 0
      ? plan.map((p) => ({
          backend: p.backend,
          skipPreflight: p.skipPreflight,
          suites: suitesFor({ tier, filter, backend: p.backend, webglOnlyCovered: p.webglOnlyCovered }),
        }))
      : [
          {
            backend: selectBackend(verifyGl),
            skipPreflight: false,
            suites: suitesFor({ tier, filter, backend: selectBackend(verifyGl) }),
          },
        ]
  // The prod-preview smoke is not one of the DEV suites: it runs on the LARGE/
  // default tier only, and only on a pass that did not skip the preflight.
  const wantsPreview = (fullRun && tier !== 'small') || filter.includes('preview')
  let ms = 0
  const unmeasured = new Set()
  for (const pass of passes) {
    const withPreview = wantsPreview && !pass.skipPreflight ? [...pass.suites, 'preview'] : pass.suites
    const cost = expectedRuntimeMs(withPreview)
    ms += cost.ms
    for (const u of cost.unmeasured) unmeasured.add(u)
  }
  const union = [...new Set(passes.flatMap((p) => p.suites))]
  if (wantsPreview) union.push('preview')
  const frames = expectedFrames(union)
  // THE LANE, NOT THE PASS (four-eyes finding 4). A pass's nominal backend is
  // not what every suite in it opens: `laneFor` routes the WebGL2-only suites
  // (touch, voice) to WebGL 2 inside a WebGPU gate, so an unpinned `npm test --
  // voice` runs on WebGL 2 while its pass is called `webgpu`. Reporting the pass
  // would put a backend in the receipt that no suite ever opened.
  const lanes = []
  for (const pass of passes) {
    for (const suite of pass.suites) {
      const lane = laneFor(suite, pass.backend)
      if (!lanes.includes(lane)) lanes.push(lane)
    }
    if (pass.suites.length === 0 && !lanes.includes(pass.backend)) lanes.push(pass.backend)
  }
  return {
    tier,
    filter,
    section,
    isLargeEquivalent,
    passes,
    backends: lanes,
    suites: union,
    expectedMs: ms,
    expectedFrames: frames.frames,
    framesUnmeasured: frames.unmeasured,
    unmeasured: [...unmeasured],
    // The measured band this shape of run really fell in (point 1083). null
    // where nothing was measured for it — an unknown band is reported as
    // unknown and never as "inside".
    observedBand: observedBand({ isLargeEquivalent, passes: passes.length, section, suites: union }),
  }
}

/**
 * How long to wait BEFORE looking again — the whole point of the measured
 * medians. The first wait consumes 0.9 of the expected runtime (minus whatever
 * has already elapsed), every later one a tenth of it. Never below MIN_WAIT_MS —
 * which wins even over a smaller blocking budget — and otherwise never past what
 * is left of that budget.
 */
export function nextWaitMs({ polls = 0, expectedMs = null, elapsedMs = 0, limitMs = BLOCKING_LIMIT_MS } = {}) {
  const expected = Number.isFinite(expectedMs) && expectedMs > 0 ? expectedMs : null
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0
  let want
  if (expected === null) want = MIN_WAIT_MS
  else if (polls <= 0) want = Math.round(expected * FIRST_WAIT_FRACTION) - elapsed
  else want = Math.round(expected * FOLLOW_WAIT_FRACTION)
  return Math.max(MIN_WAIT_MS, Math.min(want, limitMs))
}

/**
 * THE POLL BUDGET. `running:false` ends it; past the wall-clock hung mark — the
 * run's own plan plus one suite ceiling — a SILENT run is hung rather than slow;
 * at MAX_POLLS the poll loop is over either way, without calling the run hung. Returns
 * the verdict and the sentence that says what to do instead — the message is
 * part of the decision because a budget nobody is told about is a counter.
 */
export function pollBudget({
  polls = 0,
  running = true,
  expectedMs = null,
  elapsedMs = null,
  maxPolls = MAX_POLLS,
  silentForMs = null,
  silenceMs = PROGRESS_LEASE_MS,
} = {}) {
  const count = Number.isFinite(polls) && polls > 0 ? Math.floor(polls) : 0
  const expected = Number.isFinite(expectedMs) && expectedMs > 0 ? expectedMs : null
  const elapsed = Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : null
  const remaining = Math.max(0, maxPolls - count)
  if (!running) {
    return { verdict: 'finished', polls: count, remaining, message: 'the run is over — read its receipt, do not poll again.' }
  }
  // THE COUNTED POLL ASKS THE SAME QUESTION AS THE WAIT (point 1137, Astra review
  // round 1). This path used to reach `hung` on the clock alone and tell the
  // caller to kill the run — the very verdict the wait stopped giving — so a
  // healthy `polish` looked at with `--status` was condemned anyway. Silence is
  // the second condition here too; a run that is still writing is SLOW.
  const silent = Number.isFinite(silentForMs) ? silentForMs >= silenceMs : true
  const ceiling = hungMarkMs(expected)
  const pastCeiling = elapsed !== null && elapsed > ceiling
  if (silent && pastCeiling) {
    return {
      verdict: 'hung',
      polls: count,
      remaining,
      message:
        `HUNG: ${formatDuration(elapsed)} elapsed, past the ceiling of ${formatDuration(ceiling)} ` +
        `(its plan${expected === null ? ' (none)' : ` of ${formatDuration(expected)}`} plus one suite ceiling of ` +
        `${formatDuration(SUITE_CEILING_MS)}, floored and capped as the lease is), and nothing written for ${formatDuration(silentForMs ?? silenceMs)}. ` +
        "Read the log's tail and end it by hand.",
    }
  }
  if (!silent && pastCeiling) {
    return {
      verdict: 'slow',
      polls: count,
      remaining,
      message:
        `SLOW, not hung: ${formatDuration(elapsed)} elapsed, past the ceiling of ${formatDuration(ceiling)}, but it ` +
        `wrote something ${formatDuration(silentForMs ?? 0)} ago. Await it (\`--await\`) rather than ending it.`,
    }
  }
  if (remaining === 0) {
    return {
      verdict: 'exhausted',
      polls: count,
      remaining,
      message:
        `POLL BUDGET SPENT (${count}/${maxPolls}). Stop looking: either await it blocking ` +
        '(`node scripts/verify/run-wait.mjs --await`) or, once it is past its ceiling and silent (hung), end it by hand. ' +
        'Another poll buys nothing.',
    }
  }
  return {
    verdict: 'poll',
    polls: count,
    remaining,
    message:
      `poll ${count}/${maxPolls}${remaining === 1 ? ' — this is the LAST one' : ''}; ` +
      `next look in ${formatDuration(nextWaitMs({ polls: count, expectedMs: expected, elapsedMs: elapsed ?? 0 }))}, ` +
      'or stop looking and await it blocking.',
  }
}

/**
 * SHOULD THIS RUN BE AWAITED IN THE FOREGROUND, OR RIDE ON THE NOTIFICATION?
 * The one question a caller has to answer BEFORE it starts the run, and the
 * reason a LARGE run (about two hours on both backends) cannot simply be blocked on: the harness caps a
 * shell call at 600 s, so past BLOCKING_LIMIT_MS the completion notification of
 * a background run is the only mechanism that carries.
 */
export function waitPlan({ expectedMs = null, limitMs = BLOCKING_LIMIT_MS, observedHighMs = null } = {}) {
  // FOREGROUND OR BACKGROUND IS DECIDED ON WHAT THE RUN REALLY COSTS (point
  // 1137). The §1 plan is the sum of the 09.08.2026 per-suite medians and is measured to
  // be a third to two thirds of the assembled run: on that figure alone a whole
  // `polish` pass reads as 5 min 41 s and is advised into a 9-minute blocking
  // call, while six measured passes took 9.9-61.5 min. The advice was therefore
  // wrong for nearly every polish run, and its timeout returned STILL RUNNING —
  // which is the moment a healthy run starts to look broken. Where §7 has
  // measured this SHAPE of run, its high end decides; the printed expectation
  // stays the plan, because that is what it is.
  const observed = Number.isFinite(observedHighMs) && observedHighMs > 0 ? observedHighMs : null
  const planned = Number.isFinite(expectedMs) && expectedMs > 0 ? expectedMs : null
  const expected = observed !== null && planned !== null ? Math.max(observed, planned) : (planned ?? observed)
  if (expected === null) {
    return {
      shape: 'background',
      expectedMs: null,
      message:
        'nothing measured for this selection — launch it in the BACKGROUND and let the completion ' +
        'notification carry it; do not invent a poll interval.',
    }
  }
  if (expected <= limitMs) {
    return {
      shape: 'blocking',
      expectedMs: expected,
      timeoutMs: Math.min(limitMs, Math.round(expected * 1.5) + 30_000),
      message:
        `expected ${formatDuration(expected)} — run it in the FOREGROUND as ONE blocking call ` +
        `(timeout ${formatDuration(Math.min(limitMs, Math.round(expected * 1.5) + 30_000))}). No polling.`,
    }
  }
  return {
    shape: 'background',
    expectedMs: expected,
    timeoutMs: limitMs,
    message:
      `expected ${formatDuration(expected)} — longer than the ${formatDuration(limitMs)} a single blocking call ` +
      'may take, so launch it in the BACKGROUND and let the harness completion notification announce the exit. ' +
      'Then read the receipt (`node scripts/verify/run-wait.mjs --receipt`).',
  }
}

/** `4m 12s`, `38s` — the same shape run-digest-core.mjs prints durations in. */
export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '?'
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

/** `===== LARGE regression — backend 1/2: WebGL 2 (…) =====` */
const BACKEND_BANNER = /^={3,}\s*LARGE regression\s+—\s+backend\s+\d+\/\d+:\s*(WebGPU|WebGL 2)/

const BACKEND_LABEL = Object.freeze({ webgpu: 'WebGPU', webgl: 'WebGL 2' })

/**
 * WHICH BACKEND(S) DID THIS RUN ACTUALLY COVER? Read from the run's own banners
 * where it printed them (a both-backends LARGE re-invokes itself once per pass),
 * from VERIFY_GL otherwise, and failing both from the plan's lane list
 * (`fallback`) — the planned, not the observed, coverage. Only when none of these
 * names a backend is the answer an empty list.
 */
export function backendsFrom({ lines = [], verifyGl = null, fallback = null } = {}) {
  const seen = []
  for (const raw of lines ?? []) {
    const m = BACKEND_BANNER.exec(String(raw ?? ''))
    if (m && !seen.includes(m[1])) seen.push(m[1])
  }
  if (seen.length > 0) return seen
  const pinned = String(verifyGl ?? '').trim().toLowerCase()
  if (pinned === 'webgpu' || pinned === 'webgl') return [BACKEND_LABEL[pinned]]
  // The fallback is the PLAN's lane list (`planRun().backends`), which may hold
  // both — a WebGPU gate containing `voice` really opens WebGL 2 for it. A bare
  // string is accepted too, for a caller that knows only one.
  const labels = []
  for (const raw of Array.isArray(fallback) ? fallback : [fallback]) {
    const fb = String(raw ?? '').trim().toLowerCase()
    if ((fb === 'webgpu' || fb === 'webgl') && !labels.includes(BACKEND_LABEL[fb])) labels.push(BACKEND_LABEL[fb])
  }
  return labels
}

/**
 * DID THE RUN WRITE THE PICTURES IT OWES? `expected` is null wherever the suite
 * selection contains something unmeasured — an unknown expectation is reported
 * as unknown and never as satisfied.
 */
export function framesVerdict({ expected = null, written = null } = {}) {
  const exp = Number.isFinite(expected) ? expected : null
  const got = Number.isFinite(written) ? written : null
  if (exp === null || got === null) {
    const why = exp === null ? 'no measured expectation' : 'no count of written frames'
    return { status: 'unknown', expected: exp, written: got, message: `frames: not comparable (${why})` }
  }
  if (got === exp) return { status: 'ok', expected: exp, written: got, message: `frames: ${got}/${exp}` }
  if (got < exp) {
    return {
      status: 'short',
      expected: exp,
      written: got,
      message:
        `frames: ${got}/${exp} — ${exp - got} FRAME(S) MISSING. The shutter refuses a mis-aimed frame ` +
        '(point 375) but a frame never written at all is silent; find which suite stopped short.',
    }
  }
  // NOT an alarm. The expectation is a measured FLOOR from one day, and suites
  // have gained frames since; a receipt that cried wolf on every clean run would
  // teach its reader to skip the one line that catches a missing picture.
  return {
    status: 'extra',
    expected: exp,
    written: got,
    message: `frames: ${got} written, ${exp} expected — more than the ${FRAME_TABLE_MEASURED} table, which is a floor, not a ceiling.`,
  }
}

/**
 * THE COMPLETION RECEIPT — a structured object, not prose. Every field is one a
 * reader of a finished run has to have: what it exited with, which backend and
 * which suites it covered, the commit it ran on, where the whole output is, the
 * failing units UNCUT (a truncated failure list is how a second run gets
 * started), and the frames expected against the frames written.
 */
export function buildReceipt({
  command = '',
  tier = null,
  suites = [],
  backends = [],
  head = null,
  branch = null,
  logPath = '',
  exitCode = null,
  startedAt = null,
  finishedAt = null,
  durationMs = null,
  polls = 0,
  failing = [],
  framesExpected = null,
  framesWritten = null,
} = {}) {
  const duration = Number.isFinite(durationMs)
    ? durationMs
    : Number.isFinite(startedAt) && Number.isFinite(finishedAt)
      ? finishedAt - startedAt
      : null
  return {
    command,
    tier,
    suites: [...(suites ?? [])],
    backends: [...(backends ?? [])],
    head,
    branch,
    logPath,
    exitCode,
    green: exitCode === 0 && (failing ?? []).length === 0,
    startedAt,
    finishedAt,
    durationMs: duration,
    polls: Number.isFinite(polls) && polls > 0 ? Math.floor(polls) : 0,
    failing: (failing ?? []).map((f) => ({ name: String(f?.name ?? '?'), details: [...(f?.details ?? [])].map(String) })),
    frames: framesVerdict({ expected: framesExpected, written: framesWritten }),
  }
}

/**
 * The receipt as lines. Deliberately about ten of them on a green run — the
 * point of awaiting instead of polling is that the ONE thing that reaches the
 * session is this, and a reader must not have to open the log to learn whether
 * the run passed, what it covered, or which commit it covered it on.
 *
 * The failing block is the exception to every bound in this project's output
 * discipline: the names go out UNCUT. A digest that hides half a failure list
 * costs a whole rerun.
 */
export function formatReceipt(receipt, { verbose = false } = {}) {
  const r = receipt ?? {}
  const out = []
  const verdict = r.exitCode === 0 ? 'GREEN' : 'RED'
  // Terse green (point 1640): one line with suite, backend, revision, verdict
  // and log; a frame count off the table still prints. Red, or green with a
  // failing list, stays uncut below.
  if (verdict === 'GREEN' && !verbose && (r.failing ?? []).length === 0) {
    const framesOk = r.frames?.status === 'ok'
    return [
      `── verify receipt ── ${r.command || 'verify run'} ── GREEN` +
        `${r.durationMs === null || r.durationMs === undefined ? '' : ` ${formatDuration(r.durationMs)}`}` +
        ` · ${r.suites?.length ? r.suites.join(', ') : '(no suites)'}${r.tier ? ` [tier ${r.tier}]` : ''}` +
        ` · ${r.backends?.length ? r.backends.join(' + ') : 'backend UNKNOWN'}` +
        ` · ${r.head ?? 'unknown'}${r.branch ? ` (${r.branch})` : ''}` +
        ` · ${framesOk ? r.frames.message : (r.frames?.message ?? 'frames: unknown')}` +
        `${(r.polls ?? 0) > 0 ? ` · polls ${r.polls}` : ''}` +
        ` · ${r.logPath || '(no log file)'}`,
    ]
  }
  out.push(
    `── verify receipt ── ${r.command || 'verify run'} ── ${verdict} (exit ${r.exitCode ?? '?'})` +
      `${r.durationMs === null || r.durationMs === undefined ? '' : ` after ${formatDuration(r.durationMs)}`}`,
  )
  out.push(`   suites:  ${r.suites?.length ? r.suites.join(', ') : '(none recorded)'}${r.tier ? ` [tier ${r.tier}]` : ''}`)
  out.push(`   backend: ${r.backends?.length ? r.backends.join(' + ') : 'UNKNOWN — the run printed none and VERIFY_GL was unset'}`)
  out.push(`   HEAD:    ${r.head ?? 'unknown'}${r.branch ? ` (${r.branch})` : ''}`)
  out.push(`   log:     ${r.logPath || '(no log file)'}`)
  out.push(`   ${r.frames?.message ?? 'frames: unknown'}`)
  out.push(`   polls:   ${r.polls ?? 0}${(r.polls ?? 0) === 0 ? ' (never polled)' : ` of ${MAX_POLLS}`}`)
  if ((r.failing ?? []).length === 0) {
    out.push('   failing: none')
  } else {
    out.push(`   failing (${r.failing.length}), uncut:`)
    for (const f of r.failing) {
      out.push(`     ${f.name}`)
      for (const d of f.details) out.push(`       ${d}`)
    }
  }
  return out
}

/*
 * A BOUNDED WAIT ON AN ARBITRARY LOG (point 1356) — for a background build that
 * writes no verify record, e.g. a Blender build whose log ends with `exit <code>`.
 *
 * WHY: the owner awaited such builds with `until grep -q "^exit " $LOG; do sleep
 * 20; done`. On 14.10.2026 a build log stayed silent for 3 h 36 min while ten
 * Blender processes ran; nobody could tell slow from hung, and a real hang would
 * have held the batch forever. The wait now ends one of three ways: DONE (the
 * marker line appeared), STALLED (the log has not grown for the stall threshold)
 * or TIMEOUT (the whole budget is spent). A stall or timeout is a report for the
 * owner to DIAGNOSE (is the process alive, busy, waiting on input?) — never a
 * reason to start the same wait again blindly.
 */

/** Default budget of a whole log wait. Calibratable: the longest measured build
 *  (14.10.2026) ran ~4 h. */
export const LOG_WAIT_TIMEOUT_MS = 6 * 60 * 60_000

/** Default stall threshold: no log write (growth or a newer mtime) for this long
 *  is reported. Calibratable
 *  guess — short enough that a hang surfaces in under an hour, long enough that
 *  a slow build step that writes nothing for minutes is not called stalled. */
export const LOG_WAIT_STALL_MS = 30 * 60_000

/** How often the log is looked at inside the one blocking call (no model turn). */
export const LOG_WAIT_TICK_MS = 5000

/** The default done marker: the line the build wrappers append last. */
export const LOG_WAIT_DONE_PATTERN = '^exit '

/** The exit code on a done line (`exit 1`, `exit=0`), or null when it carries none. */
export function exitCodeOfDoneLine(line) {
  const m = /\bexit\b\s*[=:]?\s*(-?\d+)/.exec(line ?? '')
  return m ? Number(m[1]) : null
}

/** The last line of `text` the done pattern matches, or null. */
export function findDoneLine(text, doneRe) {
  const lines = String(text ?? '').split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i--) {
    doneRe.lastIndex = 0
    if (doneRe.test(lines[i])) return lines[i]
  }
  return null
}

/**
 * ONE DECISION of the log wait, pure. `lastWriteAt` is when the log last grew
 * (or its mtime); a log that never appeared counts as silent since `startedAt`.
 * DONE wins over STALLED wins over TIMEOUT, so a marker that arrived on the last
 * tick is still a success and a silent log is named stalled, not merely slow.
 */
export function logWaitStep({ startedAt, now, lastWriteAt = null, doneLine = null, timeoutMs, stallMs }) {
  const waitedMs = Math.max(0, now - startedAt)
  const silentMs = Math.max(0, now - (Number.isFinite(lastWriteAt) ? lastWriteAt : startedAt))
  if (doneLine !== null) return { state: 'done', exitCode: exitCodeOfDoneLine(doneLine), waitedMs, silentMs }
  if (silentMs >= stallMs) return { state: 'stalled', waitedMs, silentMs }
  if (waitedMs >= timeoutMs) return { state: 'timeout', waitedMs, silentMs }
  return { state: 'waiting', waitedMs, silentMs }
}

/**
 * The whole bounded wait, with every effect injected so the Vitest layer can run
 * it on a fake clock. `readLog()` returns `{ size, mtimeMs?, text }` or null (no
 * log yet); `sleep(ms)` waits. Returns the final step plus what the report needs.
 */
export async function awaitLog({
  readLog,
  now,
  sleep,
  doneRe = new RegExp(LOG_WAIT_DONE_PATTERN, 'm'),
  timeoutMs = LOG_WAIT_TIMEOUT_MS,
  stallMs = LOG_WAIT_STALL_MS,
  tickMs = LOG_WAIT_TICK_MS,
}) {
  const startedAt = now()
  let lastSize = null
  let lastWriteAt = null
  for (;;) {
    const log = readLog()
    const t = now()
    if (log) {
      if (lastSize === null || log.size !== lastSize) {
        // First sight: trust the file's own mtime (silence before the wait counts);
        // later growth is dated by when it was seen.
        lastWriteAt = lastSize === null && Number.isFinite(log.mtimeMs) ? log.mtimeMs : t
        lastSize = log.size
      } else if (Number.isFinite(log.mtimeMs) && log.mtimeMs > lastWriteAt) {
        lastWriteAt = log.mtimeMs
      }
    }
    const step = logWaitStep({
      startedAt,
      now: t,
      lastWriteAt,
      doneLine: log ? findDoneLine(log.text, doneRe) : null,
      timeoutMs,
      stallMs,
    })
    if (step.state !== 'waiting') {
      return { ...step, size: log ? log.size : null, text: log ? log.text : '', timeoutMs, stallMs }
    }
    const left = Math.min(timeoutMs - step.waitedMs, stallMs - step.silentMs)
    await sleep(Math.max(1, Math.min(tickMs, left)))
  }
}

/** The report of a finished log wait: what happened, and for a stall or timeout
 *  what the owner diagnoses next instead of waiting again. */
export function formatLogWaitReport(result, { logPath = '?', tailLines = 10 } = {}) {
  const tail = String(result.text ?? '').replace(/\s+$/, '').split(/\r?\n/).slice(-tailLines)
  const size = result.size === null ? 'missing' : `${result.size} bytes`
  const out = []
  if (result.state === 'done') {
    out.push(
      `DONE     ${logPath} after ${formatDuration(result.waitedMs)} — ` +
        (result.exitCode === null ? 'done marker found (no exit code on it)' : `exit ${result.exitCode}`),
    )
    return out
  }
  const head =
    result.state === 'stalled'
      ? `STALLED  ${logPath} — no log growth for ${formatDuration(result.silentMs)} (stall threshold ${formatDuration(result.stallMs)})`
      : `TIMEOUT  ${logPath} — no done marker after ${formatDuration(result.waitedMs)} (budget ${formatDuration(result.timeoutMs)})`
  out.push(head)
  out.push(`   waited ${formatDuration(result.waitedMs)}, last write ${formatDuration(result.silentMs)} ago, log ${size}`)
  out.push(`   last ${tail.length} line(s):`)
  for (const l of tail) out.push(`     ${l}`)
  out.push(
    '   DIAGNOSE, do not re-run this wait blindly: is the build process alive and busy (ps / CPU), blocked on input, ' +
      'or gone? Report the finding on the board, then either end the build by hand or await again with a reason.',
  )
  return out
}
