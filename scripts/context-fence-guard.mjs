#!/usr/bin/env node
// THE CONTEXT FENCE (point 700) — thin fail-OPEN I/O wrapper around the pure
// admission arithmetic (context-budget-core.mjs, via context-budget.mjs), which
// takes its call classification from context-fence-core.mjs.
//
// REGISTRATION (.claude/settings.json is a protected path — the main session
// wires it): one entry under `PreToolUse`, beside board-first-guard's. The
// matcher carries `Task` because AGENT_TOOLS classifies it as a spawn — the
// two must agree, or the fence never sees the very call it denies (Sol review
// of d0aebb6, finding 4) — and `Read`, the largest p90 kind, so a read books
// its debit into the level the handover brake judges (point 1204 (c)); a test
// pins this registration:
//
//   { "matcher": "Edit|Write|MultiEdit|NotebookEdit|Agent|Task|Bash|PowerShell|Read",
//     "hooks": [{ "type": "command",
//                 "command": "node \"$CLAUDE_PROJECT_DIR/scripts/context-fence-guard.mjs\"" }] }
//
// Modes:
//   1. PreToolUse HOOK: reads the tool call on stdin, MEASURES the session's
//      context from its own transcript (the payload's transcript_path, else
//      located by session id) and asks whether THIS call's measured p90 cost
//      still fits below the ceiling after pending debits and the handover
//      reserve. Reads (the Read tool and shell reads) are admitted and booked
//      like every other growing call, never refused at the handover mark;
//      Grep/Glob are not in the matcher; only the enumerated bounded controls
//      are exempt. Any internal error → ALLOW.
//   2. `--status`: the current measurement and what a starting call would get.
//
// OBSERVATION MODE IS THE DEFAULT (point 758, user 20.08.2026). The fence is
// DISARMED: it still measures, still classifies, and RECORDS every call it
// would have refused to `.claude/context-fence-observations.jsonl` — but it
// refuses nothing. The switch is the single named value
// `CONTEXT_FENCE_MODE_DEFAULT` in context-watermark-core.mjs ('observe' |
// 'armed'), overridable per session with `HOA_CONTEXT_FENCE_MODE`. It is a
// MODE and not a threshold pushed out of reach on purpose: `--status` prints
// the mode first and says in words that a disarmed fence refuses nothing, so
// nobody can mistake it for an armed one that happens never to fire.
//
// THE HANDOVER BRAKE (point 1204) is judged here too, FIRST and independent of
// the mode above: at/past the handover watermark (reading + pending debit) a
// START (classifyFenceCall) is denied with `fenceRefusal`, which names the
// boundary. It is armed only while the launcher can start the successor; with a
// dead/unknown launcher record it stays at observe, records, and `--status`
// says so. Subagents are not bound (their gate is the step in flight).
//
// WHO IT BINDS: every session class. `agent_id` on the real hook payload marks
// a subagent; without it, lock equality distinguishes the batch owner from an
// attended main window. The arithmetic is shared. Only the remedy differs: a
// subagent returns what it has, the owner takes its existing boundary, and an
// attended window asks for `/clear`. A paused batch still passes.
//
// THE DENY REPEATS, deliberately (unlike board-first's once-per-turn nudge):
// repeating the suite start is exactly what the measured session of 17.08.2026
// did for another hour. It cannot trap: the allowed set contains the whole
// exit (finish, board, boundary, end).
import { appendFileSync, existsSync, readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { REPO_ROOT } from './repo-paths.mjs'
import { readOwnerLock } from './batch-singleton.mjs'
import { fenceMode, gatherWatermark, triggerTokens } from './context-watermark.mjs'
import { CONTEXT_CEILING_TOKENS, ceilingAdmissionVerdict, watermarkDecision } from './context-watermark-core.mjs'
import {
  classifyFenceCall,
  handoverBrakeDecision,
  handoverRefusal,
  resolveThroughAncestors,
} from './context-fence-core.mjs'
import { contextBudgetRefusal } from './context-budget-core.mjs'
import { admitContextCall, inspectContextCall } from './context-budget.mjs'
import { readSeries } from './context-incidents.mjs'
import { summarizeSeries } from './context-incidents-core.mjs'
import { FOCUS_PATH, readJson } from './dashboard-state.mjs'
import { classifyContextSession, contextSessionIdentity } from './session-context-ceiling-core.mjs'

const PAUSE = resolve(REPO_ROOT, '.claude', 'batch-paused')

/** WHERE OBSERVATION MODE WRITES (point 758). Git-ignored like every other
 *  .claude runtime record — these are THIS machine's session readings. One
 *  JSON object per line, appended; nothing reads it automatically. It is
 *  DELIBERATELY not `.claude/context-incidents.jsonl`: that series records
 *  BOUNDARY overshoots (point 742, plus the seeded startup readings) and mixing a second record kind into it
 *  would corrupt exactly the reading point 747 needs. */
const OBSERVATIONS = resolve(REPO_ROOT, '.claude', 'context-fence-observations.jsonl')

/**
 * Record one call the fence WOULD have refused. Best-effort by construction:
 * a guard that threw while recording would trap the session, which is the one
 * thing this fence must never do, so every failure is swallowed.
 */
function recordObservation(record) {
  try {
    appendFileSync(OBSERVATIONS, `${JSON.stringify(record)}\n`)
  } catch {
    /* the measurement is worth more than the record; never trap the session */
  }
}

/** The handover state for the same reading, independent of admission. */
const handoverStateOf = (tokens) =>
  watermarkDecision({ reading: tokens === null ? null : { tokens }, watermark: triggerTokens() })

const currentPoint = () => {
  const point = readJson(FOCUS_PATH)?.point
  return Number.isInteger(point) && point > 0 ? point : null
}

const costSeries = () => summarizeSeries(readSeries().records)

// The verify-prefix rule judges SYMLINK spellings on their resolved target
// (Sol round 4: `verify-link -> scripts/verify` passed the lexical rule while
// running the fenced work). The guard injects the real resolver so the pure
// core never touches the disk. A LEAF that does not exist yet is resolved
// through its longest EXISTING ancestor (Sol round 5): a compound command
// that creates `verify-link/new.mjs` and runs it in the same call must not
// escape the resolved judgment because realpath threw on the unborn leaf.
// A path that resolves nowhere answers null and is judged on its lexical
// shape — never an automatic accept. That lexical fallback holds for a
// resolver FAILURE (EACCES) too, and it is INTENDED (Sol round 5 read it as
// a fail-open breach): an outside target SPELLED under scripts/verify is
// then denied — the false-DENY direction, one refusal against an escape
// hatch. Fail-open means a guard BUG must not trap the session, not that
// every refusal must be avoidable.
// THE CLAIM IS BOUNDED (ruled at Sol round 6): resolution sees through links
// that ALREADY EXIST for ordinary reasons; it does not defeat a session that
// CONSTRUCTS an escape in the guarded command itself (`ln -s scripts/verify
// late-link && node late-link/world.mjs` — the link is unborn when judged,
// and the copy-based variant needs no link at all). The fence binds a
// cooperating session against its own watermark; it is not a sandbox. The one
// cheap catch — an `ln -s` whose link target lies under scripts/verify counts
// as starting a verify run (a hard link does not) — lives in the core; the rest of the class is pinned as the intended
// limit (see resolveThroughAncestors in context-fence-core.mjs).
// KNOWN, BOUNDED LIMIT: paths resolve relative to REPO_ROOT. A `cd` earlier
// in the same command changes the base a relative word really resolves
// against, so a symlink reached only through that cd is missed; fixing it
// would mean tracking cd state through the classifier — a second code path
// for a miss bounded to relative spellings behind a cd, which the lexical
// rule still judges.
const resolveRealPath = (p) => resolveThroughAncestors(resolve(REPO_ROOT, p), { realpath: realpathSync })

/** Can a successor start? The boundary's own launcher probe, loaded lazily so
 *  the common below-the-mark call never pays for it. Any failure → 'unknown',
 *  which keeps the brake at observe (fail-open). */
async function probeLauncher() {
  try {
    const { probeLauncherState } = await import('./batch-boundary.mjs')
    return probeLauncherState()
  } catch {
    return 'unknown'
  }
}

/** The handover brake for one call. The launcher is probed only when a refusal
 *  is actually in question. */
async function judgeHandover({ tokens, pendingDebit, start, sessionClass }) {
  const input = { tokens, pendingDebit, watermark: triggerTokens(), start, sessionClass }
  const first = handoverBrakeDecision({ ...input, launcher: 'armed' })
  if (!first.refused) return first
  return handoverBrakeDecision({ ...input, launcher: await probeLauncher() })
}

const brakeModeLine = (launcher) =>
  launcher === 'armed'
    ? 'handover brake: ARMED — at/past the handover watermark a START (agent, suite, new point, authoring) is REFUSED; ' +
      'finishing, reads and the boundary stay allowed.'
    : `handover brake: OBSERVE — the launcher reads "${launcher}", so no successor could start; ` +
      'STARTs past the handover watermark are recorded, NOT refused, until the launcher is armed ' +
      '(`node scripts/batch-launcher.mjs --status`).'

// ---- CLI: --status --------------------------------------------------------
if (process.argv.includes('--status')) {
  const argv = process.argv.slice(2)
  const tIdx = argv.indexOf('--transcript')
  const sid = readOwnerLock()?.sessionId ?? ''
  const mode = fenceMode()
  const wm = gatherWatermark({
    transcriptPath: tIdx >= 0 ? argv[tIdx + 1] ?? '' : '',
    sid,
  })
  const handover = handoverStateOf(wm.tokens)
  const reading = wm.tokens === null ? null : { tokens: wm.tokens, at: wm.readingAt }
  const launcher = await probeLauncher()
  const admission = inspectContextCall({
    sessionId: sid,
    reading,
    series: costSeries(),
    toolName: 'Agent',
    toolInput: {},
    resolvePath: resolveRealPath,
  })
  // The hook judges the handover brake BEFORE admission; the verdict below
  // must say what the hook would do, so it includes the brake.
  const agentStart = classifyFenceCall({ toolName: 'Agent' })
  const brake = handoverBrakeDecision({
    tokens: wm.tokens,
    pendingDebit: admission.ledger.pendingDebit,
    watermark: triggerTokens(),
    start: agentStart,
    launcher,
  })
  console.log(
    JSON.stringify(
      {
        ownerSessionId: sid || null,
        mode,
        armed: mode === 'armed',
        ...wm,
        ceiling: CONTEXT_CEILING_TOKENS,
        pendingDebit: admission.ledger.pendingDebit,
        projectedCost: admission.decision.projectedCost,
        remainingAfterCall: admission.decision.remainingAfterCall,
        handoverWatermark: handover.watermark,
        handoverState: handover.state,
        handoverBrake: launcher === 'armed' ? 'armed' : 'observe',
        launcher,
      },
      null,
      2,
    ),
  )
  // THE MODE IS SAID IN WORDS, not left to be inferred from a threshold: a
  // disabled gate must be visible as disabled (point 758).
  console.log(
    mode === 'armed'
      ? `\nfence mode: ARMED — a call that cannot fit below the ${CONTEXT_CEILING_TOKENS}-token ceiling is REFUSED.`
      : `\nfence mode: OBSERVE — THE CEILING ADMISSION IS DISARMED and refuses NOTHING (the handover brake below is separate). It measures against the ` +
          `${CONTEXT_CEILING_TOKENS}-token ceiling and records what it would have refused to ` +
          `.claude/context-fence-observations.jsonl. Dormant on purpose — reason and arming condition beside CONTEXT_FENCE_MODE_DEFAULT; ` +
          `HOA_CONTEXT_FENCE_MODE=armed arms this session alone.`,
  )
  console.log(
    `\nHANDOVER stays in force in BOTH modes: the boundary fires at ${handover.watermark} tokens ` +
      `(currently ${handover.state}).`,
  )
  console.log(brakeModeLine(launcher))
  const ceiling = ceilingAdmissionVerdict({ mode, fits: admission.decision.fits })
  const ceilingDenies = ceiling.deny
  const observedNotes = [
    brake.observed ? 'handover brake OBSERVED — an armed launcher would DENY' : null,
    ceiling.observed ? 'ceiling OBSERVED — an armed fence would DENY' : null,
  ].filter(Boolean)
  // A paused batch passes every call in hook mode, so the status says allow too.
  const paused = existsSync(PAUSE)
  const verdict = paused
    ? 'allow (the batch is paused — the hook passes every call)'
    : brake.refused
      ? 'DENY (handover brake)'
      : ceilingDenies
        ? 'DENY'
        : observedNotes.length ? `allow (${observedNotes.join('; ')})` : 'allow'
  console.log(`verdict for an AGENT call: ${verdict}`)
  if (!paused && brake.refused) console.log(handoverRefusal({ brake, start: agentStart }))
  else if (!paused && ceilingDenies) {
    console.log(contextBudgetRefusal({ decision: admission.decision, reading, sessionId: sid, point: currentPoint() }))
  }
  process.exit(0)
}

// ---- PreToolUse hook mode -------------------------------------------------
try {
  let raw = ''
  try {
    raw = readFileSync(0, 'utf8')
  } catch {
    process.exit(0) // no stdin → nothing to guard
  }
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    process.exit(0)
  }
  if (!payload) process.exit(0)
  if (existsSync(PAUSE)) process.exit(0)
  // A cloud session (CLAUDE_CODE_REMOTE) is a commissioned delegate in its own
  // clone: it takes no boundary and no launcher can succeed it, so the fence
  // stands down there (it refused the point-1398 plan write on 02.11.2026).
  if (process.env.CLAUDE_CODE_REMOTE === 'true') process.exit(0)
  const sid = payload.session_id || ''
  if (!sid) process.exit(0)
  const lock = readOwnerLock()
  const sessionClass = classifyContextSession({
    agentId: payload.agent_id,
    sessionId: sid,
    ownerSessionId: lock?.sessionId,
  })
  const contextSessionId = contextSessionIdentity({ agentId: payload.agent_id, sessionId: sid })
  // THE MEASUREMENT AND LEDGER BOOKING HAPPEN IN BOTH MODES — that is what
  // observation mode IS. The boundary's handover state is read beside them.
  const mode = fenceMode()
  const wm = gatherWatermark({
    transcriptPath: payload.transcript_path || '',
    sid,
  })
  const input = payload.tool_input ?? {}
  const reading = wm.tokens === null ? null : { tokens: wm.tokens, at: wm.readingAt }
  const point = currentPoint()
  const start = classifyFenceCall({
    toolName: payload.tool_name,
    command: input.command,
    filePath: input.file_path ?? input.notebook_path,
    resolvePath: resolveRealPath,
  })
  // THE HANDOVER BRAKE, before admission: a refused call never runs, so it
  // must not be booked as a pending debit either.
  if (start.starts && reading) {
    const pendingDebit = inspectContextCall({
      sessionId: contextSessionId,
      reading,
      series: costSeries(),
      toolName: payload.tool_name,
      toolInput: input,
      resolvePath: resolveRealPath,
    }).ledger.pendingDebit
    const brake = await judgeHandover({ tokens: wm.tokens, pendingDebit, start, sessionClass })
    if (brake.refused || brake.observed) {
      recordObservation({
        at: new Date().toISOString(),
        sessionId: sid,
        contextSessionId,
        sessionClass,
        brake: 'handover',
        mode: brake.mode,
        launcher: brake.launcher,
        refused: brake.refused,
        tokens: wm.tokens,
        level: brake.level,
        handoverWatermark: brake.watermark,
        what: start.what,
        tool: payload.tool_name ?? null,
        toolUseId: payload.tool_use_id ?? payload.toolUseId ?? null,
      })
    }
    if (brake.refused) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: handoverRefusal({ brake, start, sessionClass }),
          },
        }),
      )
      process.exit(0)
    }
    if (brake.observed) process.stderr.write(`CONTEXT FENCE: ${brakeModeLine(brake.launcher)}\n`)
  }
  const verdict = admitContextCall({
    sessionId: contextSessionId,
    sessionClass,
    point,
    reading,
    series: costSeries(),
    mode,
    toolName: payload.tool_name,
    toolInput: input,
    toolUseId: payload.tool_use_id ?? payload.toolUseId,
    caller: {
      toolName: payload.tool_name ?? null,
      command: input.command ?? null,
      filePath: input.file_path ?? input.notebook_path ?? null,
    },
    resolvePath: resolveRealPath,
  })
  if (verdict.decision.alert) {
    process.stderr.write(
      'CONTEXT FENCE FAIL-OPEN: NO CONTEXT READING COULD BE TAKEN; this call is allowed, and the Stop-chain alert remains the backstop.\n',
    )
  }
  if (verdict.observed) {
    const handover = handoverStateOf(wm.tokens)
    recordObservation({
      at: new Date().toISOString(),
      sessionId: sid,
      contextSessionId,
      sessionClass,
      mode,
      refused: verdict.block,
      permitted: verdict.permitted,
      tokens: wm.tokens,
      ceiling: CONTEXT_CEILING_TOKENS,
      pendingDebit: verdict.decision.pendingDebit,
      projectedCost: verdict.decision.projectedCost,
      remainingAfterCall: verdict.decision.remainingAfterCall,
      callKind: verdict.decision.kind,
      unknownTypeCost: verdict.decision.unknownTypeCost,
      unknownTypeCostFirings: verdict.ledger.unknownTypeCostFirings,
      handoverWatermark: handover.watermark,
      handoverState: handover.state,
      tool: payload.tool_name ?? null,
      toolUseId: payload.tool_use_id ?? payload.toolUseId ?? null,
    })
  }
  if (verdict.block) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: contextBudgetRefusal({
            decision: verdict.decision,
            reading,
            sessionId: contextSessionId,
            point,
            sessionClass,
          }),
        },
      }),
    )
  }
  process.exit(0)
} catch (error) {
  try {
    process.stderr.write(`CONTEXT FENCE FAIL-OPEN: ${error?.message ?? error}\n`)
  } catch {
    /* even the loud fail-open must never trap the session */
  }
  process.exit(0) // fail-open: never trap the session on a guard bug
}
