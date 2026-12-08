// AWAIT A VERIFY RUN — the one command that replaces the poll loop (point 592).
//
// The measurement that produced this: 2857 responses in six days were polls
// (10.9 % of the weighted spend), 1189 more were bare idle holders (3.6 %), and
// the longest unbroken poll chain was 437 responses. A 42-minute LARGE run (the
// single-pass plan of that time; both backends measured 115-121 min in
// September) polled every 30 s spends ~1.9 M weighted on the loop alone — for a result
// that is one word.
//
// USE IT LIKE THIS:
//   node scripts/verify/run-wait.mjs --plan large
//       Before you start anything: what the run is expected to cost, and
//       whether it may be a blocking call at all or has to go to the background
//       and ride on the harness completion notification.
//   node scripts/verify/run-wait.mjs --await [<log>] [--timeout <s>]
//       ONE blocking call. It returns when the run is over and prints the
//       receipt. It counts as no poll, because nobody looked.
//   node scripts/verify/run-wait.mjs --receipt [<log>]
//       The receipt of a finished run, again. Free, and no poll either.
//   node scripts/verify/run-wait.mjs --status [<log>]
//       The one COUNTED poll. Use it only where awaiting is genuinely
//       impossible; it prints how many are left and what to do instead.
//
//   node scripts/verify/run-wait.mjs --await-log <log> [--done '<regex>'] [--timeout <s>] [--stall <s>]
//       A BOUNDED wait on ANY log (point 1356) — a background build with no
//       verify record, e.g. a Blender build ending in `exit <code>`. Replaces
//       `until grep -q "^exit " $LOG; do sleep 20; done`. Ends DONE (default
//       marker `^exit `; exit 0 when the build's code is 0 or absent, else 1),
//       STALLED (no log growth for --stall, default 30 min; exit 5) or TIMEOUT
//       (--timeout, default 6 h; exit 3). A stall or timeout is DIAGNOSED, not
//       re-awaited blindly. Longer than ~10 min: start it as a background call.
//
// With no <log>, --await, --receipt and --status resolve the newest LIVE run in
// the log directory, else the newest run at all — the ordinary case: the session
// has just started one run. With several live runs --await refuses and asks for
// the log; --plan reads no record.
import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { isAbsolute, join, relative } from 'node:path'
import {
  BLOCKING_LIMIT_MS,
  LOG_WAIT_DONE_PATTERN,
  LOG_WAIT_STALL_MS,
  LOG_WAIT_TIMEOUT_MS,
  MAX_POLLS,
  awaitLog,
  backendsFrom,
  buildReceipt,
  formatDuration,
  formatObservedBand,
  formatLogWaitReport,
  formatReceipt,
  hungMarkMs,
  nextWaitMs,
  observedBand,
  planRun,
  pollBudget,
  waitPlan,
} from './run-wait-core.mjs'
import {
  ROOT,
  activeRecordPath,
  countPoll,
  elapsedMs,
  lastProgressAtFor,
  liveRecordPaths,
  logDir,
  readRecord,
  recordPathFor,
  runIsLive,
} from './run-record.mjs'
import { claimWait, finishWait, waitStatus } from '../wait-lease.mjs'
import { PROGRESS_LEASE_MS, runIdFromLog } from '../wait-lease-core.mjs'

/** The high end of a §7 band, in ms — what this SHAPE of run really cost at its
 *  slowest. Null when nothing measured this shape, which leaves the plan alone. */
const bandHighMs = (band) => (Number.isFinite(band?.highMin) ? Math.round(band.highMin * 60_000) : null)

const USAGE = [
  'usage:',
  '  node scripts/verify/run-wait.mjs --plan [large|small|<suite>…]   what it will cost, and how to wait for it',
  '  node scripts/verify/run-wait.mjs --await [<log>] [--timeout <s>] block until it is over, then the receipt',
  '  node scripts/verify/run-wait.mjs --receipt [<log>]               the receipt of a finished run',
  '  node scripts/verify/run-wait.mjs --status [<log>]                ONE counted poll (last resort)',
  "  node scripts/verify/run-wait.mjs --await-log <log> [--done '<regex>'] [--timeout <s>] [--stall <s>]",
  '                                                    bounded wait on any build log: DONE / STALLED / TIMEOUT',
].join('\n')

/** How often the blocking wait looks at the record. Not a poll in the sense
 *  this point is about — no model turn happens, no context is spent; it is the
 *  inside of a single call that is already blocking. */
const TICK_MS = 2000

function forDisplay(path) {
  const rel = relative(ROOT, path)
  return rel && !rel.startsWith('..') ? rel.replace(/\\/g, '/') : path
}

/**
 * The record this invocation is about: the named log's, or the newest one.
 *
 * With no argument the answer is the newest LIVE run, not merely the newest: a
 * quick suite that finished beside a running LARGE must not become "the run"
 * (four-eyes finding 2). When SEVERAL runs are live the answer is `ambiguous`
 * instead of a guess (point 1048, union entry U13) — a wait that silently picks
 * one of two concurrent runs cannot be distinguished from a wait on the wrong
 * one, which is how a session ends up waiting for something that is already
 * over.
 */
function resolveRecord(logArg) {
  if (logArg) {
    const path = recordPathFor(isAbsolute(logArg) ? logArg : join(ROOT, logArg))
    return { path, record: readRecord(path), ambiguous: [] }
  }
  const live = liveRecordPaths(logDir())
  if (live.length > 1) {
    return { path: live[0].path, record: live[0].record, ambiguous: live }
  }
  const path = activeRecordPath(logDir())
  return { path, record: path ? readRecord(path) : null, ambiguous: [] }
}

/** Who is waiting. The lease is keyed by it, so an unknown session still gets a
 *  stable key rather than colliding with every other unknown caller. */
function sessionId() {
  return process.env.CLAUDE_SESSION_ID || process.env.HOA_SESSION_ID || `pid-${process.ppid}`
}

/** The refusal U13 asks for: name the run, here are the ones that are live. */
function refuseAmbiguous(live) {
  console.log(
    `${live.length} verify runs are live at once, so "the run" is not a well-defined answer. Name the one you ` +
      'mean — an automated wait passes the run token that started it:',
  )
  for (const { record } of live) {
    console.log(`  ${runIdFromLog(record.log ?? '')}  ${record.command ?? '?'} (pid ${record.pid ?? '?'})`)
    console.log(`     node scripts/verify/run-wait.mjs --await ${record.log ?? ''}`)
  }
  return 2
}

/**
 * The exit code a CALLER gets. A run whose wrapper was killed leaves no exit
 * code at all, and answering 0 for it would report success for a run that
 * proved nothing (four-eyes finding 3) — an unknown outcome is a failure.
 */
function exitOf(record) {
  return Number.isFinite(record?.exitCode) ? record.exitCode : 1
}

function noRecord(path) {
  console.log(
    `no verify run record${path ? ` at ${forDisplay(path)}` : ` in ${forDisplay(logDir())}`}. A run started through ` +
      '`npm test` / `npm run test:small` / `npm run test:large` writes one beside its log; a suite started by hand ' +
      'does not. Start it through the wrapper (scripts/verify/run-logged.mjs) and this command can await it.',
  )
  return 2
}

/** The receipt as the record carries it, or one rebuilt from what is known. */
function receiptOf(record) {
  if (record?.receipt) return record.receipt
  return buildReceipt({
    command: record?.command ?? '',
    tier: record?.tier ?? null,
    suites: record?.suites ?? [],
    backends: backendsFrom({ lines: [], verifyGl: record?.verifyGl, fallback: record?.backends }),
    head: record?.head ?? null,
    branch: record?.branch ?? null,
    logPath: record?.log ?? '',
    exitCode: record?.exitCode ?? null,
    startedAt: record?.startedAt ?? null,
    finishedAt: record?.finishedAt ?? null,
    polls: record?.polls ?? 0,
  })
}

// Terse green receipt unless --verbose (point 1640); a red receipt is always full.
const VERBOSE = process.argv.includes('--verbose')

function printReceipt(record) {
  for (const line of formatReceipt(receiptOf(record), { verbose: VERBOSE })) console.log(line)
}

/** `--plan`: the decision that belongs BEFORE the run, not after it. */
function doPlan(argv) {
  const plan = planRun({ argv, verifyGl: process.env.VERIFY_GL })
  const how = waitPlan({ expectedMs: plan.expectedMs, observedHighMs: bandHighMs(plan.observedBand) })
  console.log(`# plan: ${plan.suites.length} suite(s) over ${plan.passes.length} backend pass(es) — ${plan.backends.join(' + ')}`)
  console.log(`  suites:   ${plan.suites.join(', ') || '(none)'}`)
  console.log(`  expected: ${formatDuration(plan.expectedMs)} (measured medians, docs/picture-check-cost.md §1)`)
  // THE PRICE, NOT ONLY THE PLAN (point 1083). The expectation above sums the
  // 09.08.2026 per-suite medians; the band below is what this shape of run really
  // took in September, so a run that is running long reads as running long.
  for (const line of formatObservedBand(plan.observedBand)) console.log(line)
  console.log(`  frames:   ${plan.expectedFrames} expected`)
  if (plan.unmeasured.length > 0) {
    console.log(`  runtime never measured for (so not in the time above): ${plan.unmeasured.join(', ')}`)
  }
  if (plan.framesUnmeasured?.length > 0) console.log(`  frame count unknown for: ${plan.framesUnmeasured.join(', ')}`)
  console.log(`  HOW TO WAIT: ${how.message}`)
  if (how.shape === 'blocking') {
    console.log(`  first look after ${formatDuration(nextWaitMs({ polls: 0, expectedMs: plan.expectedMs }))} if you must look at all.`)
  }
  return 0
}

/**
 * `--await`: ONE blocking call. Returns the run's own exit code.
 *
 * It also HOLDS THE WAIT LEASE for as long as it blocks (point 1048, union
 * entries U11 and U12). Two things follow, and they are what the incident of
 * 03.09.2026 lacked: a second wait for this same run from this same session is
 * refused rather than started, and a wait that runs past the run's own estimate
 * is journalled and — past the hung mark — asks the emergency core to recover
 * the batch, instead of exiting 3 with advice nobody was awake to read.
 */
async function doAwait(logArg, timeoutS) {
  const { path, record, ambiguous } = resolveRecord(logArg)
  if (ambiguous.length > 1) return refuseAmbiguous(ambiguous)
  if (!record) return noRecord(path)
  const live = runIsLive(record)
  if (!live.live) {
    const fresh = readRecord(path) ?? record
    console.log(`# the run is already over (${live.reason}) — no waiting was needed.`)
    printReceipt(fresh)
    return exitOf(fresh)
  }
  const session = sessionId()
  const runId = runIdFromLog(record.log ?? path)
  const claim = claimWait({
    sessionId: session,
    runId,
    logPath: record.log ?? null,
    recordPath: path,
    subject: record.command ?? runId,
    expectedRuntimeMs: record.expectedRuntimeMs ?? 0,
  })
  if (claim.verdict === 'attach') {
    console.log(
      `# this session ALREADY holds a wait for ${runId} (pid ${claim.lease.pid}). A second waiter is exactly what ` +
        'stacked ten shells on 03.09.2026, so this call does not start one. Let the wait that is running return, ' +
        `then read \`node scripts/verify/run-wait.mjs --receipt ${forDisplay(record.log ?? '')}\`.`,
    )
    return 4
  }
  for (const retired of claim.terminated ?? []) {
    console.log(`# retired the earlier wait of this session: pid ${retired.pid} — ${retired.outcome}`)
  }
  const budget = Number.isFinite(timeoutS) && timeoutS > 0
    ? timeoutS * 1000
    : (waitPlan({
      expectedMs: record.expectedRuntimeMs ?? null,
      observedHighMs: bandHighMs(observedBand({
        isLargeEquivalent: String(record.tier ?? '') === 'large' || (record.tier === null && (record.args ?? []).length === 0),
        passes: (record.backends ?? []).length || 1,
        suites: record.suites ?? [],
      })),
    }).timeoutMs ?? BLOCKING_LIMIT_MS)
  console.log(
    `# awaiting ${record.command ?? 'the run'} (pid ${record.pid ?? '?'}) — expected ` +
      `${formatDuration(record.expectedRuntimeMs ?? null)}, giving it ${formatDuration(budget)}. Nothing is being polled.`,
  )
  const deadline = Date.now() + budget
  let current = record
  try {
    while (Date.now() < deadline) {
      await delay(TICK_MS)
      current = readRecord(path) ?? current
      if (!runIsLive(current).live) {
        printReceipt(current)
        return exitOf(current)
      }
    }
  } finally {
    // The lease belongs to THIS blocking call. Whether the run ended, the budget
    // ran out or the wait threw, the lease goes with it — a lease outliving its
    // waiter is the stale marker this point exists to remove. (A killed process
    // runs no finally; its lease is left to the registry's reaping.)
    finishWait({ sessionId: session, runId, cause: 'await-returned' })
  }
  const waited = elapsedMs(current) ?? budget
  // The crossing is now EVIDENCE, not advice: the registry journals it once and
  // says whether this run has passed its hung mark.
  //
  // WHAT THE RUN ITSELF SAYS COMES FIRST (point 1137). This used to hand the
  // registry the run's own START time as its "last progress", which made every
  // long run look silent since the second it began; the registry now probes the
  // lease's run for progress, and this call's own fallback reads the writer's
  // progress mark and the log (`lastProgressAtFor`). A run that has written something within the progress lease is
  // SLOW — the word for it is the STILL RUNNING line below, not HUNG.
  const status = waitStatus()
  const progressAt = lastProgressAtFor({ logPath: current?.log ?? null, recordPath: path })
  const silent = progressAt === null || Date.now() - progressAt >= PROGRESS_LEASE_MS
  // THE SAME WALL-CLOCK CEILING THE LEASE USES (point 1135): the run's own plan
  // plus one suite ceiling, never a multiple of an estimate the house measures
  // low. Below it a silent run is STILL RUNNING, and ending it is a hand call.
  const ceiling = hungMarkMs(Number.isFinite(current?.expectedRuntimeMs) ? current.expectedRuntimeMs : null)
  const hung = status.hung.some((lease) => lease.runId === runId) || (silent && waited > ceiling)
  console.log(
    `STILL RUNNING after ${formatDuration(waited)} — this call's ${formatDuration(budget)} is spent, the run is not. ` +
      'Do NOT start a poll loop: let the background run\'s completion notification announce the exit, then read ' +
      `\`node scripts/verify/run-wait.mjs --receipt ${forDisplay(record.log ?? '')}\`.`,
  )
  if (hung) {
    console.log(
      `HUNG — ${formatDuration(waited)} is past this run's ceiling of ${formatDuration(ceiling)} (its plan plus one ` +
        `suite ceiling, floored and capped as the lease is) AND it has written nothing for ${formatDuration(PROGRESS_LEASE_MS)}. The wait has been recorded ` +
        'as hung and the batch emergency lane will treat it as a standstill; end the run BY HAND rather than waiting again.',
    )
    return 5
  }
  if (progressAt !== null) {
    console.log(
      `# STILL WORKING — last sign of life ${formatDuration(Date.now() - progressAt)} ago (its progress mark or ` +
        'its log). Long is not hung: wait again rather than ending it.',
    )
  }
  return 3
}

/** `--status`: the one COUNTED poll, and it says what it costs. */
function doStatus(logArg) {
  const { path, record } = resolveRecord(logArg)
  if (!record) return noRecord(path)
  const live = runIsLive(record)
  if (!live.live) {
    const fresh = readRecord(path) ?? record
    console.log(`# finished (${live.reason}) — not counted as a poll.`)
    printReceipt(fresh)
    return exitOf(fresh)
  }
  const counted = countPoll(path) ?? record
  // COUNTING THE POLL MUST NOT MANUFACTURE THE PROGRESS IT THEN READS (Astra
  // review rounds 1 and 2): `countPoll` rewrites the record, so progress is read
  // from the writer's own marker FILE and the log, which nothing but the run
  // writes — never from the record.
  const progressAt = lastProgressAtFor({ logPath: counted.log ?? null, recordPath: path })
  const verdict = pollBudget({
    polls: counted.polls,
    running: true,
    expectedMs: counted.expectedRuntimeMs ?? null,
    elapsedMs: elapsedMs(counted),
    silentForMs: progressAt === null ? null : Math.max(0, Date.now() - progressAt),
  })
  console.log(
    `RUNNING  ${counted.command ?? '?'} — ${formatDuration(elapsedMs(counted))} elapsed of an expected ` +
      `${formatDuration(counted.expectedRuntimeMs ?? null)} (log ${forDisplay(counted.log ?? '')})`,
  )
  console.log(`POLLS    ${counted.polls} of ${MAX_POLLS} — ${verdict.message}`)
  return verdict.verdict === 'hung' ? 4 : 0
}

/** `--receipt`: free, and never a poll. */
function doReceipt(logArg) {
  const { path, record } = resolveRecord(logArg)
  if (!record) return noRecord(path)
  if (runIsLive(record).live) {
    console.log('# the run is NOT over — this is the receipt of a run in progress, and it is incomplete.')
  }
  printReceipt(record)
  return exitOf(record)
}

/** The value after `--flag`, or null when the flag is absent; a flag without
 *  its operand is refused rather than read as absent. */
function flagValue(args, flag) {
  const i = args.indexOf(flag)
  if (i < 0) return null
  if (i + 1 >= args.length || args[i + 1].startsWith('--')) throw new Error(`${flag} needs a value`)
  return args[i + 1]
}

/** Seconds from a flag as ms, or the default; a bad value is refused, not guessed. */
function secondsFlag(args, flag, fallbackMs) {
  const raw = flagValue(args, flag)
  if (raw === null) return fallbackMs
  const s = Number(raw)
  if (!Number.isFinite(s) || s <= 0) throw new Error(`${flag} needs a positive number of seconds, got "${raw}"`)
  return Math.round(s * 1000)
}

/** How much of a log's END each look reads: the done marker and the report's
 *  last lines live there, and a multi-GB build log is not re-read every tick. */
const LOG_TAIL_BYTES = 256 * 1024

function readTail(path, size) {
  // One byte before the window says whether the window starts on a line boundary.
  const cut = size > LOG_TAIL_BYTES
  const start = cut ? size - LOG_TAIL_BYTES - 1 : 0
  const buf = Buffer.alloc(size - start)
  const fd = openSync(path, 'r')
  try {
    readSync(fd, buf, 0, buf.length, start)
  } finally {
    closeSync(fd)
  }
  if (!cut) return buf.toString('utf8')
  // A window starting mid-line drops that fragment, so it never passes for a
  // whole done line; with no newline at all the whole window is one fragment.
  if (buf[0] === 0x0a) return buf.subarray(1).toString('utf8')
  const nl = buf.indexOf(0x0a)
  return nl < 0 ? '' : buf.subarray(nl + 1).toString('utf8')
}

/** `--await-log`: a bounded wait on an arbitrary log (point 1356). */
async function doAwaitLog(args) {
  const logArg = args.find((a, i) => !a.startsWith('--') && !['--done', '--timeout', '--stall', '--tick'].includes(args[i - 1]))
  if (!logArg) {
    console.log(USAGE)
    return 2
  }
  const logPath = isAbsolute(logArg) ? logArg : join(process.cwd(), logArg)
  const doneRe = new RegExp(flagValue(args, '--done') ?? LOG_WAIT_DONE_PATTERN)
  const timeoutMs = secondsFlag(args, '--timeout', LOG_WAIT_TIMEOUT_MS)
  const stallMs = secondsFlag(args, '--stall', LOG_WAIT_STALL_MS)
  // `--tick` is for tests; the default looks every 5 s inside the one call.
  const tickMs = secondsFlag(args, '--tick', undefined)
  const result = await awaitLog({
    readLog: () => {
      if (!existsSync(logPath)) return null
      const st = statSync(logPath)
      return { size: st.size, mtimeMs: st.mtimeMs, text: readTail(logPath, st.size) }
    },
    now: () => Date.now(),
    sleep: (ms) => delay(ms),
    doneRe,
    timeoutMs,
    stallMs,
    ...(tickMs === undefined ? {} : { tickMs }),
  })
  for (const line of formatLogWaitReport(result, { logPath: forDisplay(logPath) })) console.log(line)
  if (result.state === 'stalled') return 5
  if (result.state === 'timeout') return 3
  return result.exitCode === null || result.exitCode === 0 ? 0 : 1
}

async function main(argv) {
  const mode = argv[0]
  const rest = argv.slice(1)
  if (mode === '--await-log') return doAwaitLog(rest)
  const timeoutIndex = rest.indexOf('--timeout')
  const timeoutS = timeoutIndex >= 0 ? Number(rest[timeoutIndex + 1]) : null
  const positional = rest.filter((a, i) => !a.startsWith('--') && !(timeoutIndex >= 0 && i === timeoutIndex + 1))
  // `--section` is the one FLAG the plan must see (point 1083): it decides
  // whether the run is the cheap repair rung or the whole pass, and stripping it
  // with the rest of the flags made a section plan quote the whole suite's time
  // without ever saying that is what it was doing.
  if (mode === '--plan') return doPlan([...positional, ...rest.filter((a) => a === '--section' || a.startsWith('--section='))])
  if (mode === '--await') return doAwait(positional[0] ?? null, timeoutS)
  if (mode === '--status') return doStatus(positional[0] ?? null)
  if (mode === '--receipt') return doReceipt(positional[0] ?? null)
  console.log(USAGE)
  return mode === undefined || mode === '--help' ? 0 : 2
}

main(process.argv.slice(2).filter((a) => a !== '--verbose')).then(
  (code) => {
    process.exitCode = code
  },
  (err) => {
    console.log(`run-wait: ${err?.message ?? err}`)
    process.exitCode = 1
  },
)
