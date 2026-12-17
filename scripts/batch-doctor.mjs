// Batch doctor (user mandate 24.07.2026): after a parallel-session incident the
// OWNER verifies the repo was not corrupted by the concurrent writes, and
// remediates — willing to THROW AWAY suspect work (recoverably: rescue branch +
// named stash) rather than leave a corrupted tree. Every detection and every
// action is appended to .claude/doctor.log for human audit. The work-order files
// (PROTECTED_PATHS) are never stashed: they are secured on a pushed
// rescue/doctor-<time>-<pid> branch, and the run alerts (21.10.2026).
//
// Usage:
//   node scripts/batch-doctor.mjs            # diagnose + safe fixes; exit 2 if --repair is needed
//   node scripts/batch-doctor.mjs --repair   # also execute the repair-level actions of the plan
//   node scripts/batch-doctor.mjs --gate     # additionally run the fast gate (test:unit + build + lint)
//   --session <id>                           # the calling session (else CLAUDE_SESSION_ID)
//
// Exit codes: 0 = consistent, fully remediated, or gate inconclusive under load;
// 1 = gate failed / alert-level findings remain / not a usable checkout;
// 2 = repairs planned but not executed (run with --repair).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync, execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, isAbsolute, join } from 'node:path'
import { carrierEntry } from './findings-core.mjs'
import { carrierPath } from './findings-paths.mjs'
import { runReconcile } from './carrier-reconcile.mjs'
import { WAIT_LEASE_PATH } from './wait-lease-core.mjs'
import { liveRecordPaths } from './verify/run-record.mjs'
import {
  planRemediation,
  declaredRunAlive,
  parsePorcelainZ,
  needsRepair,
  repairActionAllowed,
  GATE_COMMANDS,
  judgeGateRun,
  splitWorktreesByEdit,
  gateKey,
  otherSessionsIn,
  shouldRecordSatisfaction,
  INCONCLUSIVE_VERDICT,
} from './batch-doctor-core.mjs'
import {
  clearStaleGitLocks,
  clearStalePendingSpawn,
  findBoardBehind,
  findStaleGitLocks,
  findStalePendingSpawn,
  findStrayVerifyProcesses,
  findWorktreeTrouble,
  killStrayProcesses,
  pruneWorktrees,
  quarantineStash,
  rescueAndReset,
  rescueProtectedCommit,
  removeOrphanWorktrees,
  republishBoard,
  restoreTasksFromHead,
  tasksRecoverableFromHead,
  tasksTextParses,
} from './batch-doctor-states.mjs'
import {
  readOwnerLock,
  heldByOtherLiveOwner,
  detectParallel,
  readUnhandledAlert,
  markAlertHandled,
  assessOwner,
  bootTimeMs,
  findClaudeAncestor,
  ownerSessionTear,
  probePid,
  transitionOwnerSession,
  LOCK_PATH,
  DOCTOR_STATE_PATH,
  IN_FLIGHT_PATH,
} from './batch-singleton.mjs'
import { readDeclaration, worktreeActiveAt } from './batch-in-flight.mjs'
import { readMachine, listProcesses, repoMarkers } from './verify/machine-load.mjs'
import { COMMON_REPO_ROOT, REPO_ROOT, withoutGitLocalEnvironment } from './repo-paths.mjs'
import { recordDoctorGateMeasurement } from './decision-log-core.mjs'
import { writeJsonAtomic } from './atomic-write.mjs'

// Batch authority state lives in the one checkout every linked worktree shares.
const REPO = COMMON_REPO_ROOT() || fileURLToPath(new URL('..', import.meta.url))
// The checkout this process was invoked from; evidence only, never authority.
const CHECKOUT_ROOT = REPO_ROOT
// The doctor can itself be started from a hook or another Git child. Its
// authority intentionally lives in the common checkout, but inherited GIT_DIR
// must not override that cwd or leak onwards into the nested fast-gate suite.
const REPOSITORY_ENV = withoutGitLocalEnvironment()
const LOG = join(REPO, '.claude', 'doctor.log')
// Switch-off for a closing LARGE (point 1462, user decision 29.10.2026): while
// local/doctor-repair-off exists, --repair runs read-only, so no repair can
// stash the tree or kill the running regression. Point 1467 owns the real fix.
const REPAIR_SWITCHED_OFF = existsSync(join(REPO, 'local', 'doctor-repair-off'))
const repair = process.argv.includes('--repair') && !REPAIR_SWITCHED_OFF
const gate = process.argv.includes('--gate')

const log = (m) => {
  const line = `[${new Date().toISOString()}] ${m}`
  console.log(line)
  try {
    writeFileSync(LOG, `${line}\n`, { flag: 'a' })
  } catch {
    /* console already has it */
  }
}

const git = (args, opts = {}) =>
  execFileSync('git', args, {
    windowsHide: true,
    cwd: REPO,
    encoding: 'utf8',
    env: REPOSITORY_ENV,
    timeout: opts.timeout ?? 30000,
    stdio: ['ignore', 'pipe', 'pipe'],
  })[opts.raw ? 'toString' : 'trim']()

// --- Gather the state ----------------------------------------------------------

log(`doctor run starting (repair=${repair}, gate=${gate})`)
if (REPAIR_SWITCHED_OFF) log('repair SWITCHED OFF by local/doctor-repair-off — repair-level actions are only reported')

let branch = ''
try {
  branch = git(['rev-parse', '--abbrev-ref', 'HEAD'])
} catch (e) {
  log(`FATAL: not a usable git checkout (${e && e.message})`)
  process.exit(1)
}

try {
  git(['fetch', 'origin', 'main'], { timeout: 60000 })
} catch {
  log('warn: git fetch failed (offline?) — divergence is judged against the last known origin/main')
}

let mergeInProgress = false
try {
  const p = git(['rev-parse', '--git-path', 'MERGE_HEAD'])
  mergeInProgress = existsSync(isAbsolute(p) ? p : join(REPO, p))
} catch {
  /* unknown — leave false */
}

// THE WAIT REGISTRY IS MACHINE STATE, NOT AUTHOR WORK. `.claude/wait-leases.json`
// is written by the wait mechanism itself while a suite runs and cleared when it
// ends; no author ever edits it. Counting it as an unattributable change made the
// doctor plan a quarantine for the lease of the very run the owner was waiting on,
// and `pendingRepair` then blocked every Stop of that session — measured 20.09.2026
// during the point 1094 picture run. The frames a LIVE verify run writes into
// `verification/` are the same machine state: stashing them mid-run destroys the
// run's picture evidence (measured 26.09.2026 during the closing LARGE, and
// 18.09.2026 for a run declared through `batch-in-flight`). The decision is
// `quarantineScope` in the core; either live source protects the frames.
let liveVerifyRun = false
try {
  liveVerifyRun = liveRecordPaths().length > 0
} catch {
  /* unreadable run records: count the frames as ordinary changes */
}
let declaredVerifyRun = false
try {
  declaredVerifyRun = declaredRunAlive({ declaration: readDeclaration(IN_FLIGHT_PATH), probePid })
} catch {
  /* unreadable declaration: it protects nothing */
}
const verificationWriterLive = liveVerifyRun || declaredVerifyRun
let dirtyFiles = []
let statusReadable = true
try {
  // Raw -z output: untrimmed status columns, unquoted paths, renames as two fields.
  dirtyFiles = parsePorcelainZ(git(['status', '--porcelain=v1', '-z'], { raw: true })).filter((f) => f !== WAIT_LEASE_PATH)
} catch (e) {
  // FAIL CLOSED: an unreadable status is an UNKNOWN dirty set, never an empty one.
  statusReadable = false
  log(`ALERT: git status could not be read (${(e && e.message) || e}) — no destructive repair runs this time`)
}

let conflictMarkers = false
try {
  // Grep the tracked tree for real marker lines.
  const hits = git(['grep', '-l', '-E', '^(<{7}|>{7}|={7})( |$)', '--', ':!*.md'])
  conflictMarkers = hits.length > 0
  if (conflictMarkers) log(`conflict markers found in: ${hits.replace(/\n/g, ', ')}`)
} catch {
  conflictMarkers = false // git grep exits 1 on no match
}

let divergence = { ahead: 0, behind: 0 }
try {
  const counts = git(['rev-list', '--left-right', '--count', 'origin/main...main']).split(/\s+/)
  divergence = { behind: Number(counts[0]) || 0, ahead: Number(counts[1]) || 0 }
} catch {
  log('warn: could not compute main/origin divergence')
}

let tasksParses = true
try {
  tasksParses = tasksTextParses(readFileSync(join(REPO, 'TASKS.md'), 'utf8'))
} catch {
  tasksParses = false
}

const owner = readOwnerLock()
const sessionFlagAt = process.argv.indexOf('--session')
const argvSessionId = sessionFlagAt >= 0 && process.argv[sessionFlagAt + 1] && !process.argv[sessionFlagAt + 1].startsWith('--')
  ? process.argv[sessionFlagAt + 1]
  : ''
const environmentSessionId = process.env.CLAUDE_SESSION_ID ?? ''
const sessionAssertionAgrees = !(argvSessionId && environmentSessionId && argvSessionId !== environmentSessionId)
const activeSessionId = sessionAssertionAgrees ? (argvSessionId || environmentSessionId) : ''
const readerSid = activeSessionId || owner?.sessionId || ''
const ownerAncestor = activeSessionId ? findClaudeAncestor() : null
const tornOwnerSession = ownerSessionTear({ sessionId: activeSessionId, lock: owner, ancestor: ownerAncestor })
const parallelNow = detectParallel(owner?.sessionId ?? '')
const rawAlert = readUnhandledAlert()
// AN ALERT MUST NAME SOMEONE ELSE (point 431, third half). The alert is a file:
// written by whoever noticed, read back later — and twice on 29.07.2026 the
// session it named was the session reading it. One that names nobody but the
// reader is not evidence of a second writer.
const alertOthers = otherSessionsIn({ alert: rawAlert, readerSid, ownerSid: owner?.sessionId ?? '' })
const alert = rawAlert && alertOthers.length > 0 ? rawAlert : null
if (rawAlert && !alert) {
  log(`parallel alert IGNORED: it names only this session (${readerSid || 'unknown'}) — an alert that cannot name another session is not evidence of one`)
}
const parallelDetected = parallelNow.length > 0 || !!alert
// The owner's tree: not a cloud clone (CLAUDE_CODE_REMOTE, as in the context
// fence), no conflicting session assertion, and not a session another live owner
// holds the batch lock against. No id at all stays the owner's: the launcher, the
// emergency path and the progress guard's own instruction call without one.
const ownerTree =
  process.env.CLAUDE_CODE_REMOTE !== 'true' &&
  sessionAssertionAgrees &&
  !(activeSessionId && heldByOtherLiveOwner(activeSessionId))
const parallelSids = [...new Set([...parallelNow.map((p) => p.sid), ...alertOthers])]

// --- THE TORN STATES A KILL LEAVES BEHIND (point 443) ---------------------------
// A kill during a critical action leaves more behind than a half merge, and until
// 30.07.2026 the doctor could not see any of it. Each gather is wrapped fail-open:
// one unreadable state must never cost the diagnosis of the others.
const nowMs = Date.now()

const gather = (what, fn, fallback) => {
  try {
    return fn()
  } catch (e) {
    log(`warn: could not read ${what} (${(e && e.message) || e}) — that state is not judged this run`)
    return fallback
  }
}

// TRUE is the safe fallback here, not false: `ownerAlive` GATES the process sweep,
// so an unreadable owner state must suppress the kill, never license it.
const ownerAlive = gather(
  'the owner liveness',
  () => (owner ? assessOwner(owner, { now: nowMs, bootTime: bootTimeMs(), probe: owner.pid ? probePid(owner.pid) : null }).alive : false),
  true,
)
const gitDir = gather('the git directory', () => git(['rev-parse', '--absolute-git-dir']), '')
const staleGitLocks = gather('the git lock files', () => findStaleGitLocks({ gitDir, now: nowMs }), [])
const worktrees = gather('the worktree list', () => findWorktreeTrouble({ repo: REPO, git, now: nowMs }), {})
const strays = gather(
  'the process table',
  () => findStrayVerifyProcesses({ processes: listProcesses(), pid: process.pid, repoMarker: repoMarkers(REPO) }),
  [],
)
const tasksRecoverable = tasksParses ? false : gather('HEAD:TASKS.md', () => tasksRecoverableFromHead({ git }), false)
const stalePendingSpawn = gather('the batch lock', () => findStalePendingSpawn({ lockPath: LOCK_PATH, now: nowMs, probe: probePid }), null)
const boardBehind = gather('the board publish record', () => findBoardBehind({ repo: REPO }), null)
const privateBatchLockPath =
  CHECKOUT_ROOT && CHECKOUT_ROOT !== REPO ? join(CHECKOUT_ROOT, '.claude', 'batch-lock.json') : ''
const privateBatchLock = privateBatchLockPath && existsSync(privateBatchLockPath)
  ? { path: privateBatchLockPath }
  : null

log(
  `state: branch=${branch} mergeInProgress=${mergeInProgress} dirty=${dirtyFiles.length} ` +
    `conflictMarkers=${conflictMarkers} divergence=+${divergence.ahead}/-${divergence.behind} ` +
    `tasksParses=${tasksParses} parallelNow=${parallelNow.length} unhandledAlert=${alert ? 'yes' : 'no'} ownerTree=${ownerTree}`,
)
log(
  `torn states: gitLocks=${staleGitLocks.length} worktreePrune=${!!worktrees.pruneNeeded} ` +
    `orphanWorktrees=${(worktrees.orphanDirs ?? []).length} strayProcesses=${strays.length} ` +
    `tasksRecoverable=${tasksRecoverable} stalePendingSpawn=${stalePendingSpawn ? 'yes' : 'no'} ` +
    `boardBehind=${boardBehind ? 'yes' : 'no'} ownerAlive=${ownerAlive}`,
)
if (privateBatchLock) log(`TORN: worktree-private batch lock found at ${privateBatchLock.path}; it is not authority`)
if (!sessionAssertionAgrees) log('TORN-ID REPAIR REFUSED: --session and CLAUDE_SESSION_ID name different sessions')
if (tornOwnerSession.torn) {
  log(`TORN: this process owns the lock, but it records session ${tornOwnerSession.recordedSessionId} instead of ${activeSessionId}`)
}

// --- Plan + execute ------------------------------------------------------------

const plan = planRemediation({
  branch,
  mergeInProgress,
  dirtyFiles,
  verificationWriterLive,
  conflictMarkers,
  divergence,
  tasksParses,
  parallelDetected,
  staleGitLocks,
  worktrees,
  strayProcesses: strays,
  tasksRecoverable,
  stalePendingSpawn,
  boardBehind,
  ownerAlive,
  privateBatchLock,
  tornOwnerSession: tornOwnerSession.torn ? tornOwnerSession : null,
  ownerTree,
})

if (plan.length === 0) log('repo state CONSISTENT — no remediation needed')
for (const a of plan) log(`planned [${a.level}] ${a.action}: ${a.reason}`)

let alertsRemain = !statusReadable
// FAIL CLOSED (21.10.2026): until the protected work-order files are secured on
// a pushed rescue branch, no action that could overwrite them runs.
let protectedSecured = !plan.some((a) => a.action === 'rescue-protected-commit')
let protectedRescued = false
for (const a of plan) {
  if (a.level === 'alert') {
    alertsRemain = true
    if (a.action === 'alert-protected-paths') log(`ALERT: ${a.reason}`)
    continue
  }
  if (a.level === 'repair' && !repair) continue
  const gateVerdict = repairActionAllowed({ action: a.action, statusReadable, protectedSecured })
  if (!gateVerdict.allowed) {
    log(`REFUSED ${a.action}: ${gateVerdict.reason} — the tree stays as it is; fix by hand`)
    alertsRemain = true
    continue
  }
  try {
    if (a.action === 'rescue-protected-commit') {
      protectedRescued = true
      const r = rescueProtectedCommit({ repo: REPO, paths: a.targets ?? [] })
      const where = `${r.branch}${r.reused ? ' (same bytes as an earlier rescue — reused)' : ''}`
      if (r.pushed) {
        protectedSecured = true
        log(`EXECUTED rescue-protected-commit: ${r.files.join(', ')} committed to "${where}" @${r.commit.slice(0, 12)} and pushed — NOT stashed, still in the working tree`)
      } else {
        log(`FAILED rescue-protected-commit push: "${where}" exists only locally (${r.pushError ?? 'no push'}) — nothing that could overwrite ${r.files.join(', ')} runs`)
      }
      alertsRemain = true
      fileDoctorFinding(
        `batch-doctor secured unattributed work-order changes on ${r.branch}`,
        `${r.files.join(', ')} were dirty during a repair window (parallel session, divergence or a torn merge) and may carry user orders. ` +
          `They were NOT stashed: committed to ${r.branch} @${r.commit.slice(0, 12)} (${r.pushed ? 'pushed' : 'NOT pushed'}) and left in the working tree. ` +
          'Compare with main (git diff main ' + r.branch + ' -- TASKS.md), carry genuine content in, commit and push.',
      )
    } else if (a.action === 'abort-merge') {
      git(['merge', '--abort'])
      log('EXECUTED abort-merge: half-done merge aborted, pre-merge state restored')
    } else if (a.action === 'quarantine-stash') {
      const name = `doctor-quarantine-${new Date().toISOString().replace(/[:.]/g, '-')}`
      const { created } = quarantineStash({ git, name, excludeVerification: a.excludeVerification })
      if (created) log(`EXECUTED quarantine-stash: uncommitted concurrent edits moved to stash "${name}" (git stash list to inspect, git stash pop to restore)`)
      else log('EXECUTED quarantine-stash: nothing eligible was dirty any more — no stash created')
      if (a.excludeVerification) log('kept verification/ out of the stash: a live verification run is writing it')
    } else if (a.action === 'rescue-and-reset') {
      if (branch !== 'main') {
        log(`SKIPPED rescue-and-reset: checkout is on "${branch}", not main — resolve the branch state first`)
        alertsRemain = true
        continue
      }
      const rescue = `rescue/parallel-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`
      rescueAndReset({ git, rescue })
      log(`EXECUTED rescue-and-reset: local main preserved on "${rescue}", main hard-reset to origin/main. DISCARDED from main (recoverable on the rescue branch): the diverged local commits.`)
    } else if (a.action === 'fast-forward') {
      git(['merge', '--ff-only', 'origin/main'])
      log('EXECUTED fast-forward: local main fast-forwarded to origin/main')
    } else if (a.action === 'clear-stale-git-locks') {
      // (a) — and FIRST in the plan, so everything above could write at all.
      const removed = clearStaleGitLocks(staleGitLocks)
      log(`EXECUTED clear-stale-git-locks: removed ${removed.length} stale lock file(s) (${removed.join(', ')})`)
    } else if (a.action === 'prune-worktrees') {
      pruneWorktrees(git)
      log("EXECUTED prune-worktrees: git's record of vanished worktrees cleared")
    } else if (a.action === 'remove-orphan-worktrees') {
      const { removed, refused } = removeOrphanWorktrees(worktrees.orphanDirs ?? [], { git })
      log(`EXECUTED remove-orphan-worktrees: removed ${removed.length} orphan worktree director(y/ies) (${removed.join(', ') || 'none'})`)
      for (const r of refused) {
        // A target that judges REGISTERED at execute time is a live worktree, not
        // debris — refusing it is the finding, not a failure of the run.
        log(`REFUSED remove-orphan-worktrees for ${r.path}: ${r.reason}`)
        alertsRemain = true
      }
    } else if (a.action === 'kill-stray-verify-processes') {
      const { killed, failed } = killStrayProcesses(strays)
      log(`EXECUTED kill-stray-verify-processes: ended ${killed.length} leftover process(es) of an aborted verification (pid ${killed.join(', ') || 'none'})`)
      for (const f of failed) {
        log(`FAILED to end pid ${f.pid} (${f.reason}) — it could not be signalled; end it by hand`)
        alertsRemain = true
      }
    } else if (a.action === 'restore-tasks-from-head') {
      const r = restoreTasksFromHead({ repo: REPO, git, now: nowMs })
      log(
        r.restored
          ? `EXECUTED restore-tasks-from-head: TASKS.md restored from HEAD; the damaged bytes are kept at ${r.backup ?? '(the file was missing)'}`
          : "SKIPPED restore-tasks-from-head: the working copy parses again, or HEAD's copy does not parse — nothing restored",
      )
    } else if (a.action === 'clear-stale-pending-lock') {
      // Re-read at execute time: a launcher tick or a returning session can win
      // the lock between the gather and here, and deleting a LIVE reservation is
      // how two sessions end up in one batch.
      const r = clearStalePendingSpawn({ lockPath: LOCK_PATH, now: Date.now(), probe: probePid, expect: stalePendingSpawn })
      log(
        r.removed
          ? `EXECUTED clear-stale-pending-lock: the pending-spawn lock of ${r.reason} was removed — the next tick may spawn again`
          : `SKIPPED clear-stale-pending-lock: ${r.reason} — nothing was removed`,
      )
    } else if (a.action === 'republish-board') {
      republishBoard({ repo: REPO })
      log('EXECUTED republish-board: scripts/board-publish.mjs re-ran — the reader sees the current board again')
    } else if (a.action === 'repair-owner-session-id') {
      const transitioned = transitionOwnerSession(activeSessionId, {
        lock: owner,
        ancestor: ownerAncestor,
        lockPath: LOCK_PATH,
      })
      if (!transitioned.transitioned) throw new Error(`owner session transition refused (${transitioned.reason})`)
      log(
        `EXECUTED repair-owner-session-id: ${transitioned.sessionIdBefore} -> ${activeSessionId} through ` +
          'transitionOwnerSession (generation and process incarnation rechecked; lifecycle recorded)',
      )
    }
  } catch (e) {
    log(`FAILED ${a.action}: ${e && e.message} — fix by hand`)
    alertsRemain = true
  }
}

// --- Optional fast gate --------------------------------------------------------

let gateFailed = false
let gateInconclusive = false
if (gate) {
  const results = []
  for (const cmd of GATE_COMMANDS) {
    // The machine is read PER COMMAND, not once for the run: a gate that started
    // beside a delegated agent's build and finished after it drained must not
    // charge the quiet half with the noisy half's verdict.
    const load = await readMachine()
    const { live, idle } = splitWorktreesByEdit({ worktrees: datedAgentWorktrees(), now: Date.now() })
    let failed = false
    try {
      log(`gate: running ${cmd} …`)
      execSync(cmd, { windowsHide: true, cwd: REPO, env: REPOSITORY_ENV, stdio: 'pipe', timeout: 15 * 60 * 1000 })
      log(`gate: ${cmd} PASSED`)
    } catch {
      failed = true
    }
    results.push({
      cmd,
      failed,
      level: load.level,
      reasons: load.reasons,
      unmeasuredOnly: load.unmeasuredOnly ?? null,
      cpuBusyFraction: load.cpuBusyFraction ?? null,
      agentWorktrees: live,
      idleWorktrees: idle,
    })
  }
  // EVIDENCE FIRST in the log: a reader must see which red is evidence before
  // the one that is not.
  const verdict = judgeGateRun(results)
  for (const line of verdict.lines) log(line)
  gateFailed = verdict.broken
  gateInconclusive = verdict.inconclusive
}

/** Registered worktrees under a `worktrees/` directory, other than the main
 *  checkout, each dated by its newest writer edit (point 455): only a recent
 *  edit makes one LIVE load; a parked branch is debris (splitWorktreesByEdit). */
function datedAgentWorktrees() {
  try {
    return git(['worktree', 'list', '--porcelain'])
      .split(/\r?\n/)
      .filter((l) => l.startsWith('worktree '))
      .map((l) => l.slice(9).trim())
      .slice(1)
      .filter((p) => /[\\/]worktrees[\\/]/.test(p))
      .map((path) => ({ path, at: worktreeActiveAt(path)?.at ?? null }))
  } catch {
    return []
  }
}

// --- Carrier reconciliation (21.10.2026) ----------------------------------------
// EVERY run, read-only and clean-tree runs included: each carrier tick must name
// a point origin/main holds. A mismatch — or a reconciliation that cannot run —
// is a RED finding and the verdict can never be "consistent".
const reconciled = runReconcile({ root: REPO, fetch: false })
for (const line of reconciled.lines) log(line)
const reconcileRed = !reconciled.ok

// --- Verdict -------------------------------------------------------------------

const pendingRepair = needsRepair(plan) && !repair
const measurementClean = gate && !pendingRepair && !gateFailed && !gateInconclusive && !alertsRemain && !reconcileRed
if (gate) recordGateMeasurement(measurementClean)
// A RESCUE KEEPS THE ALERT ALIVE (21.10.2026): the run that quarantined five
// user orders also marked the triggering alert handled, so the run two seconds
// later read CONSISTENT. Until the protected files are committed by a person,
// every run sees the incident again.
// Outside the owner's tree nothing was repaired, so the owner's next run must
// still see the alert (point 1481).
if (!ownerTree) {
  log("parallel alert left as it is: this checkout is not the owner's tree")
} else if (!pendingRepair && !gateFailed && statusReadable && !protectedRescued && !plan.some((a) => a.action === 'alert-protected-paths')) {
  markAlertHandled()
  log('parallel alert marked handled')
} else if (protectedRescued || plan.some((a) => a.action === 'alert-protected-paths')) {
  log('parallel alert kept UNHANDLED: unattributed work-order changes are rescued, not resolved')
}
// THE DEMAND IS SATISFIED BY A STATE, NOT BY A TURN (point 431, second half).
// The hook fired this gate every turn while the other session merely existed,
// at ~3 minutes of unit tests each time. What is judged is THIS head beside
// THESE sessions; recording the pair holds the demand until one of them moves.
// Only a run that actually ran the gate to a judgeable green may record it —
// `shouldRecordSatisfaction` decides, so an inconclusive red cannot buy a pass.
if (shouldRecordSatisfaction({ gateRan: gate, broken: gateFailed, inconclusive: gateInconclusive, pendingRepair, alertsRemain, reconcileRed })) {
  recordGateSatisfied()
}
if (pendingRepair) {
  log('VERDICT: repairs planned but NOT executed — rerun with --repair to execute them (all actions are logged)')
  process.exit(2)
}
if (gateFailed || alertsRemain || reconcileRed) {
  log(
    reconcileRed
      ? 'VERDICT: RED — the carrier reconciliation found ticked user orders that are not proven on origin/main (see above); fix before continuing the batch'
      : 'VERDICT: findings remain (gate failure or alert-level issues) — fix before continuing the batch',
  )
  process.exit(1)
}
if (gateInconclusive) {
  log(INCONCLUSIVE_VERDICT)
  process.exit(0)
}
log('VERDICT: consistent — the batch may continue')
process.exit(0)

/** File the rescue as a carrier finding: the owner's inbox that a Stop guard holds it to. */
function fileDoctorFinding(title, detail) {
  try {
    const path = carrierPath()
    mkdirSync(dirname(path), { recursive: true })
    const entry = carrierEntry({ at: new Date().toISOString(), session: 'batch-doctor', title, detail })
    const text = existsSync(path) ? readFileSync(path, 'utf8') : ''
    const gap = text === '' || text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n'
    writeFileSync(path, `${gap}${entry}\n\n`, { flag: 'a' })
    log(`finding filed in the carrier: ${title}`)
  } catch (e) {
    log(`warn: the rescue could not be filed in the carrier (${e && e.message}) — this log line is the record`)
  }
}

function recordGateSatisfied() {
  try {
    // The SAME file markAlertHandled writes, so the two records stay coherent.
    const statePath = DOCTOR_STATE_PATH
    const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {}
    const head = (() => {
      try {
        return git(['rev-parse', 'HEAD'])
      } catch {
        return ''
      }
    })()
    if (!head) return
    writeFileSync(statePath, `${JSON.stringify({ ...state, satisfiedGate: gateKey({ head, parallelSids }) }, null, 2)}\n`)
    log(`gate demand satisfied for HEAD ${head.slice(0, 8)} beside [${parallelSids.join(', ') || 'no other session'}]`)
  } catch (e) {
    log(`warn: could not record the gate satisfaction (${e && e.message}) — the demand simply stays live`)
  }
}

function recordGateMeasurement(clean) {
  try {
    const statePath = DOCTOR_STATE_PATH
    const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {}
    const detail = clean
      ? `repo state CONSISTENT; ${GATE_COMMANDS.join(', ')} passed`
      : gateInconclusive
        ? 'the gate was inconclusive under machine load'
        : 'the doctor or at least one fast gate reported findings'
    const measured = recordDoctorGateMeasurement(state, { at: Date.now(), clean, detail })
    writeJsonAtomic(statePath, measured)
    log(`decision measurement batch-doctor-gate ${clean ? 'CLEAN' : 'DIRTY'} — ${detail}`)
  } catch (e) {
    log(`warn: could not record the doctor measurement (${e && e.message}) — every decision simply stays live`)
  }
}
