// DECLARING WORK THAT IS IN FLIGHT (point 388, fifth live finding 28.07.2026) —
// the IO half. The decision logic is pure in scripts/batch-in-flight-core.mjs;
// this module reads/writes the marker, runs the probes that PROVE the declared
// work is still running, and does the side writes that go with it (activity
// events, the commissioning record, the lease extension, transfer/adoption
// records, the board heartbeat). CLI:
//
//   node scripts/batch-in-flight.mjs --waiting-on "<what>" [--point N] [--pid N]…
//                                    [--branch REF]… [--worktree PATH]… [--log PATH]…
//                                    [--slots-free "<why>"]
//                                    [--durable-batch ID --durable-point ID
//                                     --durable-attempt ID [--transferable]]
//   node scripts/batch-in-flight.mjs --status   what the Stop hook would decide
//   node scripts/batch-in-flight.mjs --clear    the wait is over
//   node scripts/batch-in-flight.mjs --agent-check [--worktree PATH]… [--branch REF]…
//                                    [--log PATH]…
//                                    may this delegated agent be REPLACED? Exit 0
//                                    yes, exit 1 no. Run it IMMEDIATELY before
//                                    the respawn (point 434 (5)).
//   node scripts/batch-in-flight.mjs --handover-check   may the boundary transfer it
//   node scripts/batch-in-flight.mjs --adopt            the successor takes it over
//
// Declaring is DELIBERATE and verified up front, exactly like taking a boundary:
// the command refuses unless a batch lock owner exists (the declaration is
// written under that owner's session id) and every piece of evidence checks out
// at the moment it is written, so the session learns at the declaration rather
// than at a blocked turn end.
//
// It does NOT hand the batch over: a waiting session is still the working
// session, and the launcher must keep seeing a live owner. On the lock it only
// extends the lease for the wait (`--waiting-on`) and drops that `declaredWait`
// again (`--clear`). Otherwise `batch-progress-guard` stops demanding work the
// session cannot do while it waits — and it stops the moment the evidence stops
// checking out, or the declaration ages out.
import { readFileSync, rmSync, statSync, existsSync, renameSync, linkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { REPO_ROOT } from './repo-paths.mjs'
import { writeJsonAtomic } from './atomic-write.mjs'
import {
  readOwnerLock,
  readBoundaryMarker,
  resolveOwnership,
  probePid,
  ourClaudeProcess,
  statePathsFor,
  extendLease,
  clearDeclaredWait,
  LOCK_PATH,
  IN_FLIGHT_PATH,
} from './batch-singleton.mjs'
import { BOUNDARY_FRESH_MS, markerPhase } from './batch-boundary-core.mjs'
import { DECLARED_WAIT_LEASE_MS } from './batch-lease-core.mjs'
import {
  adoptionAssessment,
  agentOutputVerdict,
  assessInFlight,
  assessTransfer,
  checkEvidence,
  combineWorktreeStamps,
  writerGitMetadataAt,
  worktreeStamp,
  describeInFlight,
  markTransferred,
  porcelainPaths,
  registeredFeatureWorktrees,
  respawnDecision,
  selfReferentialEvidence,
  slotReasonDecision,
  slotsRemedy,
  statusVerdict,
  transferBlockMessage,
  closingFreezeActive,
  declaredAgentProbe,
  declarationWriterAlive,
  standDownBoundaryDecision,
  successorAgentOrientation,
  declaredAgentCount,
  evidencePoint,
  openPointNumbers,
  openPointSpecs,
  waitEtaRefusal,
  openBranchSlots,
  pointOfBranch,
  withRecordedEvidencePoint,
  unattributableEvidenceAlerts,
  parseCommissionRecord,
  COMMISSION_RECORD_PATH,
  IN_FLIGHT_MAX_AGE_MS,
  POOL_CAP,
  RESPAWN_GRACE_MS,
} from './batch-in-flight-core.mjs'
import { readTasksOpen, TASKS_PATH } from './tasks-source.mjs'
import { durableBlock } from './batch-adoption-core.mjs'
import { boardFilePath, FOCUS_PATH, readJson } from './dashboard-state.mjs'
import { berlinMinutes } from './dashboard-guard.mjs'
import { emitActivity } from './batch-activity-journal.mjs'
import { ACTIVITY_EVENTS } from './batch-activity-journal-core.mjs'

/**
 * The point a delegated activity event belongs to — READ, never re-derived
 * (sixth cross-vendor round). This used to run its own regex over the ref or
 * path, so a declaration that recorded 713 could emit its start and finish
 * events under a different number, or under none at all when the evidence
 * named no digits. The mapping is written down at every write path; the exit
 * and the journal both read that one record.
 */
function delegatedPoint(declaration) {
  const evidence = declaration?.evidence ?? []
  // THE EVENT NAMES THE STRAND IT FIRES ON (eighth cross-vendor round), AND
  // ONLY WHEN THE STRANDS AGREE (ninth): `emitDelegated` fires on branch and
  // worktree evidence, so a pid or log item — which carries the OWNER's focus
  // point — must never decide the event's point just by standing first. The
  // strands are the only items asked, and they have to answer with ONE point:
  // an unnumbered strand beside a numbered one, or two strands naming
  // different points, is an attribution nobody recorded, and guessing it
  // stamps a delegate's start and finish under a number it never worked. The
  // ordinary shape — one branch plus its own worktree — names one point and is
  // unaffected.
  const strands = evidence.filter((item) => item?.kind === 'branch' || item?.kind === 'worktree')
  if (strands.length === 0) return null
  const points = new Set(
    strands.map((item) => (Number.isInteger(item?.point) && item.point > 0 ? item.point : null)),
  )
  return points.size === 1 ? [...points][0] : null
}

function emitDelegated(event, declaration, { at = Date.now(), result = null } = {}) {
  const evidence = Array.isArray(declaration?.evidence) ? declaration.evidence : []
  if (!evidence.some((item) => item?.kind === 'branch' || item?.kind === 'worktree')) return false
  const lock = readOwnerLock()
  return emitActivity({
    event,
    at,
    session: declaration.sessionId ?? lock?.sessionId ?? null,
    point: delegatedPoint(declaration),
    pid: declaration.pid ?? lock?.pid ?? null,
    pidStartedAt: declaration.pidStartedAt ?? lock?.pidStartedAt ?? null,
    generation: lock?.fence ?? null,
    cause: 'declared-agent-work',
    evidence: {
      id: `delegated:${declaration.sessionId ?? 'unknown'}:${declaration.at ?? 'unknown'}`,
      waitingOn: declaration.waitingOn ?? null,
      items: evidence,
      startedAt: declaration.at ?? null,
      leaseUntil: (declaration.at ?? at) + maxAgeMs(),
      result,
    },
  })
}

/** The calibratable maximum age, HOA_IN_FLIGHT_MAX_MIN in minutes. Reading it
 *  here (not in the core) keeps the decision function pure and testable. */
export function maxAgeMs(env = process.env) {
  const raw = Number(env.HOA_IN_FLIGHT_MAX_MIN)
  return Number.isFinite(raw) && raw > 0 ? raw * 60 * 1000 : IN_FLIGHT_MAX_AGE_MS
}

/** The declaration, parsed; null when absent or unreadable. A read only —
 *  clearing a dead one is `reapDeadDeclaration`'s job. */
export function readDeclaration(path = IN_FLIGHT_PATH) {
  try {
    const d = JSON.parse(readFileSync(path, 'utf8'))
    return d && typeof d === 'object' ? d : null
  } catch {
    return null
  }
}

/**
 * A DEAD DECLARATION IS TOMBSTONED ON SIGHT (point 1048, union entry U2).
 *
 * Measured 02./03.09.2026: this file named a pid dead since the afternoon and
 * kept "a verification is running" plausible all night; measured again
 * 04.09.2026, the marker in this checkout still named pid 1761118, gone for
 * hours. A declaration is a claim about what a RUNNING session is doing, so once
 * its writer is provably gone the claim has no subject — and leaving the file in
 * place means the next reader inherits the same lie.
 *
 * Only a writer that is demonstrably gone or demonstrably somebody else clears
 * it: no pid, no probe, an unreadable start time all leave the file exactly as
 * it is, because the cost of a wrong clear is a killed wait and the cost of a
 * missed one is a re-read.
 *
 * Any declaration carrying `transfer` is exempt. An un-adopted one names its
 * predecessor's pid ON PURPOSE, and that predecessor is expected to be gone;
 * reaping it would delete the successor's inheritance. An adopted one keeps
 * `transfer` (and so the exemption) although its pid is now the adopter's.
 *
 * Returns what it did.
 *
 * Separate from `readDeclaration` on purpose: a READ must stay a read, and the
 * many callers that only want to look at the paperwork must not delete it as a
 * side effect. This runs once at the start of a CLI invocation, which is where
 * the question "is anything actually in flight" is being asked.
 *
 * @returns {{reaped: boolean, reason: string, pid: number|null}}
 */
export function reapDeadDeclaration(path = IN_FLIGHT_PATH, { probe = probePid } = {}) {
  const d = readDeclaration(path)
  if (!d) return { reaped: false, reason: 'no-declaration', pid: null }
  if (d.transfer) return { reaped: false, reason: 'transferred', pid: null }
  const writer = declarationWriterAlive({ declaration: d, probePid: probe })
  if (!writer.known || writer.alive) return { reaped: false, reason: writer.reason, pid: writer.pid }
  clearDeclaration(path)
  return { reaped: true, reason: writer.reason, pid: writer.pid }
}

export function writeDeclaration(declaration, path = IN_FLIGHT_PATH) {
  writeJsonAtomic(path, declaration)
}

export function clearDeclaration(path = IN_FLIGHT_PATH) {
  try {
    rmSync(path, { force: true })
    return true
  } catch {
    return false
  }
}

/**
 * Remove the declaration only when it is waiting on `waitingOn` (point 1308).
 * A non-matching declaration is never touched. A matching one is renamed aside
 * and judged again, so the compare covers exactly the copy that is removed; a
 * copy replaced in between is linked back unless a newer one took its place,
 * and a copy that cannot be removed is linked back and reported.
 * Residuals, accepted without a lock (CLAUDE.md §2 freeze, docs/backlog.md): a
 * declaration written between the first read and the rename is out of sight
 * until its link-back, and a persistently unremovable aside copy stays behind,
 * named in the returned error; nothing reads `.clear-*` files.
 * @returns {{cleared: boolean, prior: object|null, error?: string}}
 */
export function clearDeclarationIf(waitingOn, path = IN_FLIGHT_PATH, { afterAside = () => {}, remove = (p) => rmSync(p) } = {}) {
  const words = (e) => String(e?.message ?? e)
  // Absence is null; an unreadable or unparsable declaration is an error, never a mismatch.
  const load = (p) => {
    try {
      return { d: JSON.parse(readFileSync(p, 'utf8')) }
    } catch (e) {
      return e?.code === 'ENOENT' ? { d: null } : { error: `${p} unreadable: ${words(e)}` }
    }
  }
  const first = load(path)
  if (first.error) return { cleared: false, prior: null, error: first.error }
  const seen = first.d
  if (seen?.waitingOn !== waitingOn) return { cleared: false, prior: seen }
  const aside = `${path}.clear-${process.pid}-${Date.now()}`
  try {
    renameSync(path, aside)
  } catch (e) {
    return e?.code === 'ENOENT' ? { cleared: false, prior: null } : { cleared: false, prior: seen, error: words(e) }
  }
  afterAside() // test seam: a writer racing the compare
  const second = load(aside)
  const prior = second.d ?? null
  const putBack = () => {
    try {
      linkSync(aside, path)
    } catch (e) {
      if (e?.code !== 'EEXIST') return `could not restore ${path}: ${words(e)} (copy kept at ${aside})`
    }
    try {
      rmSync(aside, { force: true })
    } catch (e) {
      return `left ${aside} behind: ${words(e)}`
    }
    return null
  }
  if (second.error) {
    const restore = putBack()
    return { cleared: false, prior: null, error: `${second.error}${restore ? `; ${restore}` : ''}` }
  }
  if (prior?.waitingOn === waitingOn) {
    try {
      remove(aside)
      return { cleared: true, prior }
    } catch (e) {
      const restore = putBack()
      return { cleared: false, prior, error: `could not remove it: ${words(e)}${restore ? `; ${restore}` : ''}` }
    }
  }
  const restore = putBack()
  return restore ? { cleared: false, prior, error: restore } : { cleared: false, prior }
}

/**
 * Stamp one newly-declared evidence item with the point the board projects.
 *
 * A DECLARED point wins over the branch name, and a contradiction between them
 * is REFUSED (sixth cross-vendor round): `--point 713 --branch feat/999-work`
 * silently recorded 999, while the CLI's own message told the caller to put
 * `--point` before the item. A branch name is a GUESS about which point the
 * work belongs to; `--point` is a STATEMENT of it, and where the two disagree
 * only the declaring human knows which was meant.
 *
 * The OWNER FOCUS is not such a statement, so it keeps yielding to the name:
 * that is how one session declares several strands at once — the focus names
 * the session's own point, and each delegated branch or worktree names its own.
 * `declared` is what tells the two sources apart.
 */
export function tagEvidencePoint(
  item,
  { currentPoint = null, declared = false, worktreeRef = null, phase = 'authoring' } = {},
) {
  const raw = Number(currentPoint)
  const stated = Number.isInteger(raw) && raw > 0 ? raw : null
  const named = item?.ref ?? worktreeRef ?? null
  const derived = pointOfBranch(named)
  if (declared && stated != null && derived != null && derived !== stated) {
    throw new Error(
      `the declared point ${stated} and "${named}" — which names point ${derived} — disagree. ` +
        'Declare one point for this item: drop the --point, or name evidence that belongs to it.',
    )
  }
  return { ...item, point: declared ? stated ?? derived : derived ?? stated, phase }
}

// --- The probes ----------------------------------------------------------------

/**
 * WHEN did this branch last receive a commit? Epoch ms, or null when the ref does
 * not resolve. Existence was not enough (four-eyes review): many `feat/*` and
 * `worktree-agent-*` branches live in this repository, so "the branch is there"
 * is true of work that finished days ago. Any git failure answers null — evidence
 * that cannot be established never counts as established. execFile, never a shell
 * (a `^` in a revision is eaten by cmd.exe).
 */
export function refTipAt(ref, { cwd = REPO_ROOT } = {}) {
  const name = String(ref ?? '').trim()
  if (!name || /[\s~^:?*[\]\\]/.test(name)) return null
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%ct', `${name}^{commit}`], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 8000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const secs = Number(out)
    return Number.isFinite(secs) && secs > 0 ? secs * 1000 : null
  } catch {
    return null
  }
}

/**
 * WHICH `feat/*` BRANCHES STAND OPEN (point 712)? `{ readable, branches }`, each
 * branch `{ ref, tipAt, tip, behind }`.
 *
 * "Open" is "not contained in `main`" — a merged branch is debris that
 * `branch-hygiene-guard` sweeps, not a slot somebody is holding. Local and
 * remote spellings are both asked for and folded into one by the pure core, so a
 * branch pushed but not checked out here still counts.
 *
 * The behind-count costs one `rev-list` per branch and is only asked for where
 * the refusal will print it; the Stop-hook path needs the COUNT alone. Any git
 * failure answers `readable: false` — a branch list nobody could read is not
 * evidence of anything, and the decision fails open on it.
 *
 * `heldPoints` (open or actively worked point numbers): a branch whose tip git
 * calls merged still holds a slot when its point is among them. A freshly cut
 * branch sits at its main cut point, and cloud commits not fetched yet leave
 * the origin-tracking ref there too; neither frees the slot (12.11.2026).
 */
export function openFeatBranches({
  cwd = REPO_ROOT,
  base = 'main',
  behind = false,
  behindProbe = commitsBehind,
  heldPoints = [],
} = {}) {
  const listRefs = (filter) =>
    execFileSync(
      'git',
      [
        'for-each-ref',
        filter,
        base,
        '--format=%(refname:short)\t%(committerdate:unix)\t%(objectname)',
        'refs/heads/feat',
        'refs/remotes/origin/feat',
      ],
      { windowsHide: true, cwd, encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] },
    )
  const held = new Set([...(heldPoints ?? [])].map(Number).filter((n) => Number.isInteger(n) && n > 0))
  const lines = []
  try {
    lines.push(...listRefs('--no-merged').split(/\r?\n/))
    if (held.size > 0) {
      for (const line of listRefs('--merged').split(/\r?\n/)) {
        const ref = line.split('\t')[0]?.trim() ?? ''
        if (held.has(pointOfBranch(ref.replace(/^origin\//, '')))) lines.push(line)
      }
    }
  } catch {
    return { readable: false, branches: [] }
  }
  const branches = []
  for (const line of lines) {
    const [ref, stamp, tip] = line.split('\t')
    if (!ref || !ref.trim()) continue
    const secs = Number(stamp)
    const behindCount = behind ? behindProbe(ref.trim(), { cwd, base }) : null
    // A requested behind-count is part of the census contract, not optional
    // decoration. If one rev-list fails, returning `readable: true` would permit
    // a refusal whose required branch detail cannot be printed.
    if (behind && !Number.isFinite(behindCount)) return { readable: false, branches: [] }
    branches.push({
      ref: ref.trim(),
      tipAt: Number.isFinite(secs) && secs > 0 ? secs * 1000 : null,
      // The TIP is what a park is measured against — the committer date is only
      // the fallback, and it is a second coarse and forgeable by a rebase.
      tip: String(tip ?? '').trim(),
      behind: behindCount,
    })
  }
  return { readable: true, branches }
}

/** The commit a branch points at right now, or '' where git cannot say. It is
 *  the baseline a park is recorded with. */
export function branchTip(ref, { cwd = REPO_ROOT } = {}) {
  const name = String(ref ?? '').trim()
  if (!name || /[\s~^:?*[\]\\]/.test(name)) return ''
  try {
    return execFileSync('git', ['rev-parse', '--verify', '--quiet', `${name}^{commit}`], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 8000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

/** Where the commissioning record lives, resolved once. */
const COMMISSION_RECORD_FILE = resolve(REPO_ROOT, COMMISSION_RECORD_PATH)

/** The recorded overrides and parks. A missing file is an EMPTY record, not a
 *  torn one — nothing recorded yet is the ordinary state.
 *
 *  A file that EXISTS and cannot be read is torn, though, and saying otherwise
 *  is how a recorded override silently stops excusing its point (Sol, review of
 *  3078d166): the two states looked identical, so a permissions fault or a
 *  half-written file produced a refusal instead of the fail-open the rest of the
 *  chain takes. `torn` is what the guard fails open on. */
export function readCommissionRecord(path = COMMISSION_RECORD_FILE) {
  try {
    return parseCommissionRecord(readFileSync(path, 'utf8'))
  } catch (e) {
    return e && e.code === 'ENOENT' ? parseCommissionRecord('') : { overrides: {}, parked: {}, torn: true }
  }
}

/** Store it back. Atomic, like every other state file this batch keeps. */
export function writeCommissionRecord(record, path = COMMISSION_RECORD_FILE) {
  writeJsonAtomic(path, { overrides: record?.overrides ?? {}, parked: record?.parked ?? {} })
}

/** How many commits `base` holds that this branch does not — the cost of not
 *  landing it. Null where git cannot say. */
function commitsBehind(ref, { cwd = REPO_ROOT, base = 'main' } = {}) {
  const name = String(ref ?? '').trim()
  if (!name || /[\s~^:?*[\]\\]/.test(name)) return null
  try {
    const out = execFileSync('git', ['rev-list', '--count', `${name}..${base}`], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 8000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const n = Number(out)
    return Number.isFinite(n) && n >= 0 ? n : null
  } catch {
    return null
  }
}

const stampOf = (p) => {
  try {
    return statSync(p).mtimeMs
  } catch {
    return null
  }
}

/**
 * WHEN was a WORKING FILE in this checkout last written? Epoch ms, or null when
 * git cannot answer. This is the half the git metadata cannot see: an agent
 * editing source for twenty minutes runs no git command at all.
 *
 * `git status --porcelain -z` names exactly the paths that are dirty or new —
 * cheaper than walking a checkout, and it already respects `.gitignore`, so
 * `node_modules/` and `dist/` never enter. Three flags carry weight:
 *   · `--no-optional-locks` keeps the observation read-side where Git supports
 *     that promise. A Git that nevertheless refreshes the index still cannot
 *     become the evidence: `worktreeActiveAt` excludes both the index and the
 *     gitdir mtime from its writer-only metadata half.
 *   · `--untracked-files=all` is stated rather than assumed, and it is ALL rather
 *     than `normal` for a measured reason (four-eyes review, findings 5 and its
 *     re-check): a global or repo `status.showUntrackedFiles=no` would otherwise
 *     hide exactly the case this probe exists for, and under `-unormal` a wholly
 *     NEW directory collapses to one entry — `?? newmod/` — whose DIRECTORY mtime
 *     does not move when an existing child inside it is edited. An agent that
 *     creates `src/newthing/` and then works inside it for twenty minutes would
 *     read `quiet` all over again. `-uall` names the files themselves.
 *   · `--ignore-submodules=all`, because a submodule's own dirtiness is not this
 *     checkout's work and would cost a recursive status.
 *
 * `porcelainPaths`' default limit bounds the stats, not the newest-wins
 * comparison; `git status` sorts by PATH, so a checkout dirtier than the limit can miss the newest file and fall
 * back to the git metadata. That is the safe direction (it can only under-report
 * freshness), and an agent worktree does not reach it.
 *
 * A failed `git status` answers null — evidence that cannot be established never
 * counts as established, the same rule `refTipAt` follows. A path that cannot be
 * stat'ed is skipped; the newest of the rest still answers.
 */
export function worktreeFilesActiveAt(root, { excludePaths = [] } = {}) {
  const dir = String(root ?? '').trim()
  if (!dir) return null
  let out = ''
  try {
    out = execFileSync(
      'git',
      [
        '--no-optional-locks',
        '-C',
        dir,
        'status',
        '--porcelain',
        '-z',
        '--untracked-files=all',
        '--ignore-submodules=all',
        '--',
        '.',
        // A ready pathspec (leading `:`) passes verbatim; a bare path is literal.
        ...excludePaths.map((path) => (path.startsWith(':') ? path : `:(top,literal,exclude)${path}`)),
      ],
      {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 15000,
        maxBuffer: 8 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
  } catch {
    return null
  }
  let newest = null
  for (const rel of porcelainPaths(out)) {
    // `-uall` names files, never a collapsed `dir/`; a path gone since the
    // status call is skipped.
    const at = stampOf(resolve(dir, rel))
    if (typeof at === 'number' && (newest === null || at > newest)) newest = at
  }
  return newest
}

/**
 * WHEN did this worktree last MOVE? `{ at, source }`, or null when the path is
 * not a checkout (or is gone).
 *
 * TWO SOURCES, AND THE VERDICT SAYS WHICH ONE ANSWERED (point 434 (5b)):
 *   · GIT METADATA — a worktree's `.git` is a FILE pointing at
 *     `…/.git/worktrees/<name>`; only HEAD and COMMIT_EDITMSG are dated. A commit
 *     or checkout/ref move writes them; an observer's `git status` may rewrite
 *     `index` and the gitdir mtime, so neither reader-writable path is eligible.
 *   · WORKING FILES — the newest dirty/new path (see `worktreeFilesActiveAt`).
 * These are shared by the in-flight declaration's `worktree` evidence, the
 * delegated-agent/registered-writer verdict, and every progress or cleanup reader
 * of this probe; none can turn its own observation into an `alive` stamp.
 */
export function worktreeActiveAt(path, { excludePaths = [] } = {}) {
  const root = String(path ?? '').trim()
  if (!root) return null
  let gitdir = null
  const dot = join(root, '.git')
  try {
    const st = statSync(dot)
    if (st.isDirectory()) gitdir = dot
    else {
      const m = readFileSync(dot, 'utf8').match(/^gitdir:\s*(.+)$/m)
      gitdir = m ? resolve(root, m[1].trim()) : null
    }
  } catch {
    return null // no checkout there any more
  }
  if (!gitdir) return null
  const gitAt = writerGitMetadataAt({
    headAt: stampOf(join(gitdir, 'HEAD')),
    commitEditAt: stampOf(join(gitdir, 'COMMIT_EDITMSG')),
  })
  return combineWorktreeStamps({ gitAt, filesAt: worktreeFilesActiveAt(root, { excludePaths }) })
}

export function mtimeOf(path) {
  try {
    return statSync(String(path)).mtimeMs
  } catch {
    return null
  }
}

/**
 * THE FULL SYMBOLIC NAME GIT GIVES THIS REF — `refs/heads/main` for `main` and
 * for `heads/main`, `HEAD` for `@`, `refs/remotes/origin/main` for `origin/main`.
 * Null when git cannot resolve it (an unknown ref, a revision expression like
 * `main@{0}` that has no symbolic name, or no git at all).
 *
 * The refusal list can only compare NAMES, and a name has more spellings than any
 * string rule can enumerate: the second four-eyes review (28.07.2026, finding B)
 * declared `--branch @` and `--branch heads/main` live and both sailed past it,
 * then probed eternally fresh. Git is the only authority on what a ref names, so
 * the declared ref is resolved through it and the RESOLVED name is what gets
 * refused and stored. An unresolvable ref falls back to what was typed, where the
 * string rules in `normRef` still apply and the up-front evidence check then fails
 * it as a branch that does not exist.
 */
export function resolveRefName(ref, { cwd = REPO_ROOT } = {}) {
  const name = String(ref ?? '').trim()
  // Never hand git something it would read as an option (`--help` opens a pager).
  if (!name || name.startsWith('-') || /[\s~^:?*[\]\\]/.test(name)) return null
  try {
    const out = execFileSync('git', ['rev-parse', '--symbolic-full-name', name], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 8000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return out || null
  } catch {
    return null
  }
}

/** An absolute path for what was typed. An empty value stays empty, so it keeps
 *  failing as "no path" instead of quietly becoming the working directory. */
export function absPath(value) {
  const raw = String(value ?? '').trim()
  return raw ? resolve(raw) : raw
}

/** The branch this checkout has checked out, or null when it cannot be read (a
 *  detached HEAD, or no git at all). Only used to REFUSE naming it as evidence,
 *  so an unreadable answer refuses nothing extra. */
function currentBranchOf({ cwd = REPO_ROOT } = {}) {
  try {
    const out = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 8000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return out && out !== 'HEAD' ? out : null
  } catch {
    return null
  }
}

/** Only the runner's own verdict line (`FAIL (twice, SAME check) … CANDIDATE
 * REAL FAILURE`, matched as a whole log line) in a still-running LARGE run ends
 * the wait. A quoted error, first-attempt failure or a completed/stale run is
 * not this signal. */
export function runFailureOf(logPath, { read = (path) => readFileSync(path, 'utf8') } = {}) {
  try {
    const log = absPath(logPath)
    const record = JSON.parse(read(`${log}.run.json`))
    const large = record.tier === 'large' || (record.tier == null &&
      Array.isArray(record.args) && record.args.every((arg) => typeof arg === 'string' && arg.startsWith('-')))
    if (record.status !== 'running' || !large) return null
    return read(log).match(/^FAIL \(twice, SAME check\)\s+\S+ — CANDIDATE REAL FAILURE\s*$/m)?.[0].trim() ?? null
  } catch {
    return null
  }
}

// The FULL probe, not the cheap one: `cheapProbePid` answers existence only (and
// true on EPERM), so a reused pid would keep a declaration alive on a stranger's
// process. The start time is what makes a pid an identity.
const probes = { probePid, refTipAt, worktreeActiveAt, mtimeOf, runFailureOf }

/** The path whose existence DECLARES a CLOSING FREEZE (CLAUDE.md §9) by hand: while a
 *  closing run is under way no agent work may land, so empty pool slots are correct.
 *  It is the override, not the primary signal — see `closingFreeze()`. */
const CLOSING_FREEZE_PATH = resolve(REPO_ROOT, '.claude', 'closing-freeze')
/** Where `closing-guard` keeps its per-commit checklist. THIS is the signal a closing
 *  is really running, because it is written as a side effect of doing the closing. */
const CLOSING_STATE_PATH = resolve(REPO_ROOT, '.claude', 'closing-state.json')
const PAUSE_PATH = resolve(REPO_ROOT, '.claude', 'batch-paused')

/**
 * IS A CLOSING FREEZE UNDER WAY? The decision is pure (`closingFreezeActive`); this
 * reads the two facts it needs. A hand-placed marker file counts, and so does a
 * closing checklist recorded for the CURRENT HEAD — the latter is what makes the
 * recognition reachable at all, since nothing in this repository ever writes the
 * marker. Unreadable either way answers "no freeze", the direction that keeps the
 * nudge alive rather than silencing it on a failed read.
 */
export function closingFreeze({ cwd = REPO_ROOT, statePath = CLOSING_STATE_PATH } = {}) {
  let closingState = null
  try {
    closingState = JSON.parse(readFileSync(statePath, 'utf8'))
  } catch {
    /* no closing has ever been recorded here */
  }
  let head = ''
  try {
    head = execFileSync('git', ['rev-parse', 'HEAD'], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    /* not a repo — then the state cannot be keyed to this HEAD either */
  }
  return closingFreezeActive({ marker: existsSync(CLOSING_FREEZE_PATH), closingState, head })
}

/** The branch checked out in a declared WORKTREE, or null.
 *
 *  Without this the whole slot check would go dark in the commonest shape there is:
 *  an agent declared with `--worktree` alone names no ref, `runningBranchFiles` came
 *  back empty, and an empty running-file set is deliberately read as "the overlap
 *  question cannot be answered" — no demand, ever. The worktree KNOWS its branch, so
 *  it is asked. */
export function worktreeBranch(path, { cwd = REPO_ROOT } = {}) {
  try {
    const ref = execFileSync('git', ['-C', String(path), 'symbolic-ref', '--quiet', 'HEAD'], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return ref || null
  } catch {
    return null // detached HEAD, gone worktree, not a repo
  }
}

/** The files the running agent branches touch, against `main`. Best effort: an
 *  unreadable git yields an EMPTY set, and an empty running set can only make more
 *  points look independent — so the fallback is checked at the decision, where an
 *  unknown state must never produce a demand. */
export function runningBranchFiles(evidence = [], { cwd = REPO_ROOT } = {}) {
  const refs = new Set()
  for (const e of evidence ?? []) {
    if (e?.kind === 'branch' && e.ref) refs.add(String(e.ref))
    // A worktree is evidence of a branch too — see `worktreeBranch`.
    if (e?.kind === 'worktree' && e.path) {
      const ref = worktreeBranch(e.path, { cwd })
      if (ref) refs.add(ref)
    }
  }
  const files = new Set()
  for (const ref of refs) {
    try {
      const out = execFileSync('git', ['diff', '--name-only', `main...${ref}`], {
        windowsHide: true,
        cwd,
        encoding: 'utf8',
        timeout: 15000,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      for (const line of out.split(/\r?\n/)) if (line.trim()) files.add(line.trim())
    } catch {
      /* unknown ref / not a repo — this branch contributes nothing */
    }
  }
  return [...files]
}

/**
 * The points whose branch holds a slot even where git calls it merged: every
 * open point of the work order and the declaration's actively worked ones
 * (focus point and evidence points). Shared by the slot demand, the board's
 * slot line and the commissioning refusal, so all three count the same pool.
 */
export function heldSlotPoints(tasksText, declaration = null) {
  const held = openPointNumbers(tasksText)
  const focus = Number(declaration?.focusPoint)
  if (Number.isInteger(focus) && focus > 0) held.add(focus)
  for (const item of Array.isArray(declaration?.evidence) ? declaration.evidence : []) {
    const point = evidencePoint(item)
    if (point != null) held.add(point)
  }
  return held
}

/**
 * DOES THIS WAIT OWE A REASON FOR ITS IDLE POOL SLOTS (point 427)? The decision is
 * pure (`slotReasonDecision`); this gathers its facts. Anything unreadable ends
 * as "no demand" — the lower bound on the pool is worth a nudge, never a wedge.
 */
export function gatherSlots(
  declaration,
  { cwd = REPO_ROOT, tasksPath = TASKS_PATH, recordProbe = readCommissionRecord } = {},
) {
  try {
    const record = recordProbe()
    // The parks are occupancy input. A torn record is not an empty set of
    // parks; carry the unreadable state into the same pure decision that carries
    // an unreadable branch census, so the status report and refusal path agree.
    if (record?.torn === true) return slotReasonDecision({ recordReadable: false })
    const evidence = Array.isArray(declaration?.evidence) ? declaration.evidence : []
    const running = runningBranchFiles(evidence, { cwd })
    // No readable running-file set means the overlap question cannot be answered, and
    // an unanswerable question is not a reason to demand anything.
    if (running.length === 0) return { needsReason: false, slotsFree: 0, agents: 0, candidates: [], why: 'overlap-unknown' }
    // What OCCUPIES a slot is the open branch (point 712). The demand and the
    // commissioning refusal must read the same occupancy, or they trap the
    // session between them: nine branches open and one agent running would
    // otherwise demand a fourth point that the refusal denies.
    //
    // AND THE UNREADABLE CASE IS CARRIED, not dropped. Throwing `readable` away
    // fed an EMPTY branch list into the decision, so a git that could not be
    // questioned looked exactly like a repository with no open branch and could
    // demand work for slots nobody had counted (Sol, review of 91d88f9a).
    const tasksOpen = readTasksOpen(tasksPath)
    const branchProbe = openFeatBranches({ cwd, heldPoints: heldSlotPoints(tasksOpen, declaration) })
    return slotReasonDecision({
      agents: declaredAgentCount(evidence),
      openBranches: openBranchSlots({
        branches: branchProbe.branches,
        parked: record.parked,
      }).count,
      branchesReadable: branchProbe.readable,
      recordReadable: record?.torn !== true,
      openPoints: openPointSpecs(tasksOpen),
      runningFiles: running,
      reason: declaration?.slotsFree ?? '',
      paused: existsSync(PAUSE_PATH),
      closingFreeze: closingFreeze({ cwd }).active,
      cap: POOL_CAP,
    })
  } catch {
    return { needsReason: false, slotsFree: 0, agents: 0, candidates: [], why: 'ungatherable' }
  }
}

/**
 * Everything the Stop hook needs, gathered. Returns the core's assessment plus
 * the declaration it judged. Cheap in the common case: with no marker on disk it
 * returns before any probe runs, so an ordinary turn end pays nothing for this.
 */
export function gatherInFlight(
  sid,
  { now = Date.now(), lockPath = LOCK_PATH, env = process.env, includeSlots = true } = {},
) {
  const path = statePathsFor(lockPath).inFlightPath
  const declaration = readDeclaration(path)
  if (!declaration) {
    return { declaration: null, live: false, reason: 'no-declaration', summary: '', items: [], slots: null }
  }
  // The ancestor walk is only needed when the session id no longer matches (a
  // context compaction) — it is the expensive probe, so it stays behind that.
  const ancestor = declaration.sessionId === sid ? null : ourClaudeProcess(sid, { lockPath })
  const assessment = assessInFlight({
    declaration,
    sid,
    ancestor,
    now,
    maxAgeMs: maxAgeMs(env),
    ...probes,
  })
  // Only worth asking for a wait that would otherwise be allowed: a declaration that
  // is not live blocks anyway, and paying for the census (git calls, file reads) to explain a block nobody is
  // getting would be waste on the Stop hook's path. Callers that only need declaration
  // liveness can omit the slot census too; that census walks the work order and branch
  // diffs, none of which changes whether the declaration itself is live.
  const slots = assessment.live && includeSlots ? gatherSlots(declaration) : null
  return { declaration, ...assessment, slots }
}

/**
 * MAY A DELEGATED AGENT BE REPLACED (point 434 (5))? The decision is pure
 * (`agentOutputVerdict` + `respawnDecision`); this only runs the same
 * probes the declaration uses, so "is it still working" is answered from ONE
 * body of evidence rather than from two that can disagree.
 *
 * It is deliberately cheap and side-effect free, because its whole value lies in
 * being run AGAIN in the seconds before the spawn: on 30.07.2026 the branch tip
 * moved one minute before the replacement was started.
 */
export function checkAgentOutput(
  {
    worktree = null,
    branch = null,
    log = null,
    pids = [],
    now = Date.now(),
    graceMs,
    worktreeProbe = worktreeActiveAt,
    branchProbe = refTipAt,
    logProbe = mtimeOf,
    pidProbe = probePid,
  } = {},
) {
  const many = (value) => (Array.isArray(value) ? value : value ? [value] : [])
  const newestNumber = (values) => {
    const nums = values.filter((value) => typeof value === 'number' && Number.isFinite(value))
    return nums.length ? Math.max(...nums) : null
  }
  const worktreeStamps = many(worktree).map((path) => worktreeStamp(worktreeProbe(path))).filter(Boolean)
  const newestWorktree = worktreeStamps.reduce((newest, stamp) => (!newest || stamp.at > newest.at ? stamp : newest), null)
  const processEvidence = many(pids).map((item) => checkEvidence(item, { now, probePid: pidProbe }))
  const output = agentOutputVerdict({
    worktreeAt: newestWorktree,
    branchTipAt: newestNumber(many(branch).map((ref) => branchProbe(ref))),
    logAt: newestNumber(many(log).map((path) => logProbe(path))),
    processEvidence,
    now,
    ...(Number.isFinite(graceMs) && graceMs > 0 ? { graceMs } : {}),
  })
  return { output, ...respawnDecision({ output }) }
}

/** Measure every OPEN feat/* checkout Git currently registers through the same
 * branch/worktree grace decision as `--agent-check`. The owner's declared agent
 * is marked recognised on every successor path: durable agents survive an owner
 * crash as well as a clean boundary. Every other recently moving checkout is an
 * independent writer veto. */
export function registeredFeatureWriters({
  cwd = REPO_ROOT,
  now = Date.now(),
  declaration = null,
  exec = execFileSync,
  check = checkAgentOutput,
  openProbe = openFeatBranches,
  pidProbe = probePid,
} = {}) {
  let trees
  try {
    const porcelain = exec('git', ['worktree', 'list', '--porcelain'], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    trees = registeredFeatureWorktrees(porcelain)
  } catch {
    return { readable: false, writers: [], reason: 'git-worktree-register-unreadable' }
  }
  const open = openProbe({ cwd })
  if (!open.readable) return { readable: false, writers: [], reason: 'open-feature-branches-unreadable' }
  const openRefs = new Set(open.branches.map((item) => item.ref).filter((ref) => ref.startsWith('feat/')))
  const declared = declaredAgentProbe(declaration)
  const declaredBranches = new Set(declared.branches.map((ref) => String(ref).replace(/^refs\/heads\//, '')))
  const declaredPaths = new Set(declared.worktrees.map((path) => resolve(String(path))))
  const registeredBranchesByPoint = new Map()
  for (const tree of trees) {
    const point = pointOfBranch(tree.branch)
    if (point === null) continue
    const branches = registeredBranchesByPoint.get(point) ?? new Set()
    branches.add(tree.branch)
    registeredBranchesByPoint.set(point, branches)
  }
  const writers = trees
    .filter((tree) => openRefs.has(tree.branch))
    .map((tree) => {
      const recognized = declaredBranches.has(tree.branch) || declaredPaths.has(resolve(tree.path))
      // A declaration may carry several delegated strands. PID evidence is
      // attributed by its recorded point, independently of whether the partial
      // declaration also names a branch/worktree. It is safe to attach only
      // when one registered feature branch names that point: otherwise one dead
      // child could refute a live sibling branch for the same point.
      const point = pointOfBranch(tree.branch)
      const pids = point !== null && registeredBranchesByPoint.get(point)?.size === 1
        ? declared.pids.filter((item) => evidencePoint(item) === point)
        : []
      const measured = check({
        worktree: tree.path, branch: tree.branch, pids, now, pidProbe,
        // A detached verification can write for hours after its author leaves.
        // Exclude its output before the dirty-path limit so it neither proves a
        // writer alive nor crowds source edits out of the measurement. Keep the
        // shared probe's default intact: declared runs still need that progress.
        // Top-level `.claude/` files are session bookkeeping (guard state, queue
        // rank) that observers rewrite after the author has gone; its authored
        // subdirectories (agents/, skills/, hooks/, commands/) stay measured.
        worktreeProbe: (path) => worktreeActiveAt(path, {
          excludePaths: ['verification/', 'local/verify-logs/', 'test-results/', 'playwright-report/',
            ':(top,glob,exclude).claude/*', '.claude/context-fence-ledgers/'],
        }),
      })
      return {
        branch: tree.branch,
        worktree: tree.path,
        recognized,
        output: measured.output ?? null,
        reason: measured.reason ?? null,
        detail: measured.detail ?? null,
      }
    })
  if (writers.some((writer) => writer.output?.verdict === 'unmeasurable')) {
    return { readable: false, writers, reason: 'registered-feature-output-unmeasurable' }
  }
  return { readable: true, writers, reason: 'measured' }
}

const commandValue = (value) => JSON.stringify(String(value))

/** The exact combined `--agent-check` command for one declaration. */
export function declaredAgentCheckCommand(declaration) {
  const probe = declaredAgentProbe(declaration)
  const args = [
    ...probe.worktrees.flatMap((value) => ['--worktree', commandValue(value)]),
    ...probe.branches.flatMap((value) => ['--branch', commandValue(value)]),
    ...probe.logs.flatMap((value) => ['--log', commandValue(value)]),
  ]
  return args.length ? `node scripts/batch-in-flight.mjs --agent-check ${args.join(' ')}` : ''
}

/**
 * The declaration is the source of truth for `--agent-check`. Explicit output
 * addresses remain useful for one-off checks, but they augment the recorded
 * addresses instead of replacing them. A recorded pid comes along only when
 * every explicit address is already in that declaration: one combined verdict
 * cannot truthfully apply agent A's pid refutation to foreign agent B output.
 * We drop pids for that mixed probe instead of splitting the printed verdict,
 * because its purpose is to answer all named output with one replacement
 * decision; separate verdicts could again call one quiet address dead while
 * another address in the same requested probe is moving.
 */
export function agentCheckDeclaration(declaration, { worktrees = [], branches = [], logs = [] } = {}) {
  const base = declaration && typeof declaration === 'object' ? declaration : {}
  const recordedEvidence = Array.isArray(base.evidence) ? base.evidence : []
  const key = (item) => {
    if (item?.kind === 'worktree' || item?.kind === 'log') return `${item.kind}:${String(item.path ?? '').trim()}`
    if (item?.kind === 'branch') return `branch:${String(item.ref ?? '').trim()}`
    return null
  }
  const explicitEvidence = [
    ...worktrees.map((path) => ({ kind: 'worktree', path })),
    ...branches.map((ref) => ({ kind: 'branch', ref })),
    ...logs.map((path) => ({ kind: 'log', path })),
  ]
  const recordedAddresses = new Set(recordedEvidence.map(key).filter(Boolean))
  const hasForeignAddress = explicitEvidence.some((item) => !recordedAddresses.has(key(item)))
  const evidence = recordedEvidence.filter((item) => !hasForeignAddress || item?.kind !== 'pid')
  const seen = new Set(evidence.map(key).filter(Boolean))
  const add = (item) => {
    const identity = key(item)
    if (!identity || seen.has(identity)) return
    seen.add(identity)
    evidence.push(item)
  }
  for (const item of explicitEvidence) add(item)
  return { ...base, evidence }
}

/** Ask every declared child output through the same verdict as `--agent-check`. */
export function checkDeclaredAgentOutput(declaration, opts = {}) {
  const probe = declaredAgentProbe(declaration)
  const command = declaredAgentCheckCommand(declaration)
  if (!probe.agent) return { checked: false, command, output: null, respawn: false, reason: 'no-declared-agent', detail: '' }
  return {
    checked: true,
    command,
    ...checkAgentOutput({
      worktree: probe.worktrees,
      branch: probe.branches,
      log: probe.logs,
      pids: probe.pids,
      ...opts,
    }),
  }
}

// --- The transferable adoption record (point 675, defeat 2) ---------------------

/** Local and remote-tracking tip of a branch: { ref, localSha, remoteSha }, or
 *  null for an unusable name. `origin/<branch>` is the honest reading of
 *  "committed AND PUSHED" without a network round trip: a worktree push updates
 *  it in the shared git dir, and a branch never pushed simply has none. */
function checkpointOf(ref, { cwd = REPO_ROOT } = {}) {
  const name = String(ref ?? '')
    .trim()
    .replace(/^refs\/heads\//, '')
  if (!name || name.startsWith('-') || /[\s~^:?*[\]\\]/.test(name)) return null
  const sha = (rev) => {
    try {
      return (
        execFileSync('git', ['rev-parse', `${rev}^{commit}`], {
          windowsHide: true,
          cwd,
          encoding: 'utf8',
          timeout: 8000,
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim() || null
      )
    } catch {
      return null
    }
  }
  return { ref: name, localSha: sha(`refs/heads/${name}`) ?? sha(name), remoteSha: sha(`refs/remotes/origin/${name}`) }
}

/** Is `ancestorSha` contained in `sha`? Used at adoption: a branch that moved
 *  FORWARD from its recorded checkpoint is still the handed-over work. */
export function isAncestor(ancestorSha, sha, { cwd = REPO_ROOT } = {}) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', String(ancestorSha), String(sha)], {
      windowsHide: true,
      cwd,
      timeout: 8000,
      stdio: ['ignore', 'ignore', 'ignore'],
    })
    return true
  } catch {
    return false
  }
}

/** The full command line of `pid`, or null when it cannot be read. Linux/WSL
 *  reads /proc (NUL-separated argv); Windows asks CIM. Null means UNKNOWN,
 *  never "not it" — the caller decides what unknown identity is worth.
 *  MIRRORED by `selfCommandLine` in scripts/verify/run-record.mjs (the record
 *  writer's own reading, kept as evidence beside the pid): the two must
 *  present a process identically or the recorded evidence stops matching
 *  what a live probe would see — change them together. A static
 *  import either way is off the table: scripts/verify/ is deliberately absent
 *  from the temp copies the spawned guard tests run in (see runRecordFor). */
export function processCommandOf(pid) {
  const n = Number(pid)
  if (!Number.isInteger(n) || n <= 0) return null
  if (process.platform !== 'win32') {
    try {
      const raw = readFileSync(`/proc/${n}/cmdline`, 'utf8')
      const cmd = raw.split('\0').filter(Boolean).join(' ').trim()
      return cmd || null
    } catch {
      return null
    }
  }
  try {
    const out = execFileSync(
      'powershell',
      ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${n}").CommandLine`],
      { windowsHide: true, encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim()
    return out || null
  } catch {
    return null
  }
}

/**
 * Does this command line say it IS the process a run record describes? PURE,
 * so the identity rule is pinned without a process table.
 *
 * A wrapper NAME identifies only the program, never the RUN: a recycled pid
 * running `run-logged.mjs polish` satisfied a record for `world`, and `node
 * unrelated.mjs run-logged.mjs` passed because every argv word was scanned
 * (Sol round 3, finding 2). Identity is therefore the RECORD's own, in two
 * gates:
 *   1. Cheap first gate: the INVOKED script must be run-logged.mjs — the
 *      first non-flag word after the interpreter, or the program word itself
 *      when the script runs directly. A process merely HANDED the name as a
 *      later argument is not the wrapper. Program names are CASE-FOLDED here
 *      (a Windows spelling is still the program).
 *   2. The RECORDED LOG PATH must stand as the VALUE of `--log-file` —
 *      detached (`--log-file <path>`) or attached (`--log-file=<path>`).
 *      Every RUNNING wrapper's argv carries it there: a `--log-file` launch
 *      by hand, the default launch by RE-EXEC (run-logged.mjs). Anywhere
 *      else in argv the path is an OPERAND, not the run — `run-logged.mjs
 *      --show <log>` is a READER of the recorded log, and gate 1 alone only
 *      proves "some run-logged.mjs process" (Sol round 5; a plain
 *      any-word scan stood here and read the reader as alive). A verbatim
 *      command-line equality stood here even earlier and was an accepted
 *      break (Sol round 4): a bare default argv is not an identity.
 *      The path compare is CASE-SENSITIVE: on POSIX `x.log` and `X.log` are
 *      two files, and folding them conflated two runs (Sol round 5). Only
 *      separators are normalised (`\` → `/`), matching the record's own
 *      display form.
 * ARGV BOUNDARIES: the probed command line is read space-joined from /proc,
 * so a log path CONTAINING whitespace has no recoverable spelling here. Such
 * a candidate DENIES outright rather than being matched piecewise (Sol round
 * 5) — the repo's own log paths carry no spaces, and the false-DENY side is
 * the rule this whole function follows: one refused transfer and a re-run,
 * never a mis-read identity.
 * A caller that can supply NO identity gets false, never a lenient true: the
 * false-DENY side costs one refused transfer and a re-run, while a stranger
 * process adopted as the run costs a receipt that never arrives.
 */
export function commandNamesRun(command, { logPaths = [] } = {}) {
  const words = String(command ?? '')
    .replace(/\\/g, '/')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return false
  const isScript = (w) => {
    const l = w.toLowerCase()
    return l === 'run-logged.mjs' || l.endsWith('/run-logged.mjs')
  }
  const w0 = words[0].toLowerCase()
  const prog = w0.slice(w0.lastIndexOf('/') + 1).replace(/\.(exe|cmd|bat)$/, '')
  if (['node', 'nodejs', 'bun', 'deno', 'tsx'].includes(prog)) {
    // The invoked script is the first non-flag word. A detached interpreter
    // flag value (`node -r esm run-logged.mjs`) would misread here — that
    // launch shape does not exist for the wrapper, and the miss DENIES.
    const invoked = words.slice(1).find((w) => !w.startsWith('-'))
    if (!invoked || !isScript(invoked)) return false
  } else if (!isScript(words[0])) {
    return false
  }
  const candidates = (Array.isArray(logPaths) ? logPaths : [logPaths])
    .map((p) => String(p ?? '').replace(/\\/g, '/').trim())
    .filter(Boolean)
  if (candidates.length === 0 || candidates.some((c) => /\s/.test(c))) return false
  for (let i = 0; i < words.length; i++) {
    if (words[i] === '--log-file' && words[i + 1] !== undefined && candidates.includes(words[i + 1])) return true
    if (words[i].startsWith('--log-file=') && candidates.includes(words[i].slice('--log-file='.length))) return true
  }
  return false
}

/**
 * THE RUN RECORD BESIDE A DECLARED LOG (point 700), reduced to what a successor
 * needs to adopt the run: what it is (suites, backends), what it covers (HEAD),
 * what proves it (pid, log) and where its receipt lands (`recordPath` — the
 * same file, stamped `finished` with the receipt by run-logged.mjs). Null when
 * no record can be read: a bare log proves nothing and stays non-transferable.
 * `read` is injectable so the reduction is pinned without a disk.
 *
 * The `<log>.run.json` pairing repeats run-record.mjs's `recordPathFor` rather
 * than importing it: scripts/verify/ is deliberately absent from the temp
 * copies the spawned guard tests run in, and batch-progress-guard imports this
 * module — a static import would take every one of those guards down.
 *
 * `alive` and `hasReceipt` ride along because the transfer bar demands them
 * (Sol review of d0aebb6, finding 2): the pid is PROBED here, not believed,
 * and the receipt's existence is read off the record itself.
 *
 * EXISTENCE IS NOT IDENTITY (Sol review of 534c2ba): a signal-0 probe alone
 * would read a RECYCLED pid — any stranger process that inherited the number
 * after the wrapper died — as a live run, and the successor would await a
 * receipt that never arrives. Identity is judged on the process's COMMAND
 * LINE against the RECORD's own LOG PATH standing as the `--log-file` VALUE
 * (`commandNamesRun`, Sol rounds 3/5): every RUNNING wrapper's argv carries
 * it there — a `--log-file` launch by hand, the default launch by RE-EXEC
 * (run-logged.mjs) — while a `--show` READER of the same log does not, and
 * must not read as the run. NOT a verbatim command-line
 * equality: that stood here and broke (Sol round 4) — a recycled pid
 * re-running the identical bare default invocation compared equal, and an
 * unrelated run read as alive. A probe that cannot show the recorded path —
 * a record from before the re-exec existed among them — reads NOT alive:
 * the false-deny side, one re-run, never a stranger adopted as the run.
 * DELIBERATELY NOT a start-time compare: the measured 04.08.2026 incident
 * (findings carrier) showed the derived start time DRIFTS against a recorded
 * one in this WSL2 container, growing with process age (~3 s at 30 min), and
 * a fixed-tolerance equality declared LIVE batch owners "pid-reused" and
 * double-spawned sessions. The probe's start time is at most corroboration
 * and never the discriminator here. An unreadable command line answers
 * UNKNOWN (null), which the transfer bar refuses as not-live.
 */
export function runRecordFor(logPath, { read, probe = probePid, commandOf = processCommandOf } = {}) {
  try {
    const declared = absPath(logPath)
    if (!declared) return null
    const path = `${declared}.run.json`
    const readOne = read ?? ((p) => JSON.parse(readFileSync(p, 'utf8')))
    const r = readOne(path)
    if (!r || typeof r !== 'object') return null
    const pid = typeof r.pid === 'number' ? r.pid : null
    let alive = null
    if (pid !== null && pid > 0) {
      try {
        if (probe(pid).exists !== true) {
          alive = false
        } else {
          const cmd = commandOf(pid)
          alive =
            cmd == null
              ? null
              : commandNamesRun(cmd, {
                  logPaths: [typeof r.log === 'string' ? r.log : '', declared],
                })
        }
      } catch {
        alive = null // an unprobeable pid is UNKNOWN, which the bar reads as not-live
      }
    }
    return {
      recordPath: path,
      suites: Array.isArray(r.suites) ? r.suites : [],
      backends: Array.isArray(r.backends) ? r.backends : [],
      head: typeof r.head === 'string' ? r.head : null,
      pid,
      alive,
      log: typeof r.log === 'string' ? r.log : null,
      status: typeof r.status === 'string' ? r.status : null,
      hasReceipt: r.receipt != null && typeof r.receipt === 'object',
    }
  } catch {
    return null
  }
}

/** The short HEAD of this checkout, or null — what a handed-over run must
 *  cover. Any git failure answers null, which the transfer bar refuses as
 *  unverifiable rather than waving through. */
export function currentHeadOf({ cwd = REPO_ROOT } = {}) {
  try {
    const out = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      windowsHide: true,
      cwd,
      encoding: 'utf8',
      timeout: 8000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return out || null
  } catch {
    return null
  }
}

/** The declaration's evidence, annotated with checkpoints for `assessTransfer`. */
function transferItems(declaration, { cwd = REPO_ROOT } = {}) {
  const out = []
  for (const e of Array.isArray(declaration?.evidence) ? declaration.evidence : []) {
    if (e?.kind === 'branch') {
      out.push({ kind: 'branch', describe: `branch ${e.ref}`, checkpoint: checkpointOf(e.ref, { cwd }) })
    } else if (e?.kind === 'worktree') {
      const ref = worktreeBranch(e.path, { cwd })
      out.push({
        kind: 'worktree',
        describe: `worktree ${e.path}`,
        checkpoint: ref ? checkpointOf(ref, { cwd }) : null,
      })
    } else if (e?.kind === 'log') {
      // A declared run is adoptable through its run record (point 700).
      out.push({ kind: 'log', describe: `log ${e.path}`, checkpoint: null, run: runRecordFor(e.path) })
    } else {
      out.push({ kind: String(e?.kind ?? ''), describe: `${e?.kind ?? '?'} ${e?.pid ?? e?.path ?? ''}`.trim(), checkpoint: null })
    }
  }
  return out
}

/**
 * MAY THE BOUNDARY HAND THIS SESSION'S IN-FLIGHT WORK TO A SUCCESSOR (point 675,
 * defeat 2)? Judged at `--prepare` AND at `--commit`. Returns
 * { blocked, message?, note, commit? } — `commit()` marks the declaration
 * TRANSFERRED and returns the checkpoint summary; it exists only when nothing
 * blocks. Fail direction: an unreadable declaration blocks nothing (it is the
 * guard's ordinary business), but a READABLE one with unverifiable checkpoints
 * blocks — a successor cannot adopt what cannot be verified.
 */
export function gatherHandoverTransfer(sid, { cwd = REPO_ROOT, lockPath = LOCK_PATH, now = Date.now() } = {}) {
  const path = statePathsFor(lockPath).inFlightPath
  const declaration = readDeclaration(path)
  if (!declaration) return { blocked: false, note: '', commit: null }
  const summarise = (checkpoints, runs) =>
    [
      ...(checkpoints ?? []).map((c) => `${c.ref ?? '?'}@${String(c.sha).slice(0, 8)}`),
      // A handed-over RUN is named by what it is and where its receipt lands
      // (point 700), so the successor's first command is a read, not a restart.
      ...(runs ?? []).map(
        (r) =>
          `run ${(r.suites ?? []).join('+') || '?'}${(r.backends ?? []).length ? `@${r.backends.join('/')}` : ''} ` +
          `(receipt ${r.recordPath})`,
      ),
    ].join(', ') || 'no checkpoints'
  // IDEMPOTENT (Sol review of 807c2bf, finding 6): a declaration already
  // transferred and not yet adopted is not re-judged and not re-transferred —
  // the record awaiting adoption IS the handover's state, and `commit` only
  // repeats its summary.
  if (declaration.transfer && !declaration.adopted) {
    return {
      blocked: false,
      note: `a transferred declaration already awaits adoption (${summarise(declaration.transfer.checkpoints, declaration.transfer.runs)})`,
      commit: () => summarise(declaration.transfer.checkpoints, declaration.transfer.runs),
    }
  }
  // SESSION-BOUND (same finding): a declaration this owner cannot be resolved
  // to is not its to transfer — and it must not BLOCK this owner's handover
  // either. It is left untouched and named; the successor's --adopt refuses
  // an untransferred record, so nothing is silently inherited.
  const lock = readOwnerLock(lockPath)
  const owner = resolveOwnership({
    lock: declaration,
    sessionId: sid,
    ancestor:
      lock && typeof lock.pid === 'number' && lock.pid > 0
        ? { pid: lock.pid, startedAt: lock.pidStartedAt ?? null }
        : null,
  })
  if (!owner.mine) {
    return {
      blocked: false,
      note: `a foreign in-flight declaration (session ${declaration.sessionId ?? '?'}) was left untouched — not this session's to transfer`,
      commit: null,
    }
  }
  const assessment = assessTransfer({ items: transferItems(declaration, { cwd }), headNow: currentHeadOf({ cwd }) })
  if (!assessment.transferable) {
    return { blocked: true, message: transferBlockMessage(assessment), note: '', commit: null }
  }
  const summary = summarise(assessment.checkpoints, assessment.runs)
  return {
    blocked: false,
    note: `the declared in-flight work is transferable (${summary})`,
    commit: () => {
      writeDeclaration(
        markTransferred({
          declaration,
          bySid: sid,
          now,
          checkpoints: assessment.checkpoints,
          runs: assessment.runs,
          // The transfer is a write, so it migrates (sixth cross-review): a
          // legacy item leaves with its resolved point RECORDED.
          worktreeRef: (p) => worktreeBranch(p, { cwd }),
        }),
        path,
      )
      return summary
    },
  }
}

/**
 * TURN A NON-OWNER STOP INTO THE OLD OWNER'S BOUNDARY (point 716).
 *
 * The pure decision distinguishes a plain stand-down from a live/unknown child.
 * This wrapper asks the existing agent-output verdict and the existing transfer
 * gatherer, then commits only the declaration that still names `sid`. A failed
 * or uncheckpointed transfer is returned as a block: ending the parent there is
 * the work-loss path this boundary closes.
 */
export function gatherStandDownBoundary(
  sid,
  { cwd = REPO_ROOT, lockPath = LOCK_PATH, now = Date.now(), agentProbes = {} } = {},
) {
  const path = statePathsFor(lockPath).inFlightPath
  const declaration = readDeclaration(path)
  if (!declaration && existsSync(path)) {
    return {
      action: 'block',
      reason: 'declaration-unreadable',
      declaration: null,
      agentCheck: { reason: 'output-unmeasurable', detail: 'the in-flight declaration could not be read' },
      command: 'node scripts/batch-in-flight.mjs --status',
      message: 'the in-flight declaration exists but could not be read',
    }
  }
  const agentCheck = checkDeclaredAgentOutput(declaration, { now, ...agentProbes })
  const transfer = gatherHandoverTransfer(sid, { cwd, lockPath, now })
  const decision = standDownBoundaryDecision({
    sid,
    declaration,
    agentCheck,
    transfer: { available: typeof transfer.commit === 'function', blocked: transfer.blocked === true },
  })
  if (decision.action !== 'transfer') {
    return { ...decision, declaration, agentCheck, command: agentCheck.command, message: transfer.message ?? '' }
  }
  try {
    const summary = transfer.commit()
    return {
      action: 'transferred',
      reason: decision.reason,
      declaration: readDeclaration(path),
      agentCheck,
      command: agentCheck.command,
      summary,
      message: '',
    }
  } catch (error) {
    return {
      action: 'block',
      reason: 'transfer-write-failed',
      declaration,
      agentCheck,
      command: agentCheck.command,
      message: String(error?.message ?? error),
    }
  }
}

/** Child-aware orientation for a session that now owns the batch. */
export function gatherSuccessorAgentOrientation(sid, { lockPath = LOCK_PATH, now = Date.now(), agentProbes = {} } = {}) {
  const path = statePathsFor(lockPath).inFlightPath
  const declaration = readDeclaration(path)
  if (!declaration && existsSync(path)) {
    return (
      'PREDECESSOR CHILD STATE UNKNOWN: the in-flight declaration exists but could not be read. The lock does not ' +
      'answer for children, so do not call an agent dead. Inspect `node scripts/batch-in-flight.mjs --status`, then ' +
      'probe each named worktree/branch with `node scripts/batch-in-flight.mjs --agent-check`.'
    )
  }
  const agentCheck = checkDeclaredAgentOutput(declaration, { now, ...agentProbes })
  return successorAgentOrientation({ declaration, sid, agentCheck, command: agentCheck.command })
}

/**
 * MAY THIS SESSION ADOPT THIS TRANSFERRED RECORD (Sol final round, finding 2)?
 * PURE over its inputs. Null = yes; otherwise { reason, alert }.
 *
 * THE TRANSFERRER IS NEVER THE ADOPTER. A session that COMMITTED the boundary
 * handed its running work to the successor; adopting it back would stamp the
 * record `adopted`, re-open `--clear`, and leave the session working after its
 * own handover — the whole defect point 675 exists to close. The refusal
 * therefore hangs on the TRANSFER STAMP (`transfer.by`), which does not expire:
 * hanging it on the committed marker alone left the defect open twice over —
 * BOUNDARY_FRESH_MS later, and whenever the marker is withdrawn or lost. The
 * marker is still read, but only to say WHICH refusal this is, since a session
 * still under its own fresh commit needs a different way forward from one whose
 * boundary is long gone.
 *
 * The way forward is never adoption: under a live commit, withdraw the boundary
 * (`batch-boundary.mjs --clear`); past it, the record is mutable again, so real
 * resumed work is RE-DECLARED (`--waiting-on …`) or `--clear`ed — an honest
 * record of this session's own wait, not the fiction that a successor took over.
 */
export function selfAdoptionRefusal({ declaration, marker, sid, now = Date.now() } = {}) {
  if (!declaration?.transfer) return null
  const by = typeof declaration.transfer.by === 'string' ? declaration.transfer.by : ''
  const mine = Boolean(sid) && by === sid
  const sealed =
    markerPhase(marker) === 'committed' &&
    marker.sessionId === sid &&
    typeof marker.at === 'number' &&
    now - marker.at < BOUNDARY_FRESH_MS
  if (mine && sealed) {
    return {
      reason: 'own-commit',
      alert:
        'this session COMMITTED the boundary that transferred this record — it belongs to the successor. ' +
        'To take the work back, withdraw the boundary first (`node scripts/batch-boundary.mjs --clear`); ' +
        'the declaration then becomes mutable again without adoption.',
    }
  }
  if (mine) {
    return {
      reason: 'own-transfer',
      alert:
        'this session TRANSFERRED this record at its boundary commit — adoption is the SUCCESSOR\'s verb, and a ' +
        'marker that has since expired or been withdrawn does not hand the work back. If this session genuinely ' +
        'resumed the work, RE-DECLARE it as its own wait (`node scripts/batch-in-flight.mjs --waiting-on "…" ' +
        '--branch <ref>`), or `--clear` it if it is finished — do not record a handover that never happened.',
    }
  }
  // A SEALED BOUNDARY ADOPTS NOTHING, whoever transferred the record (Sol's
  // review of fa11223d): adoption writes the declaration under this session's
  // identity, which is declaring a wait — exactly what `sealedCommitRefusal`
  // denies behind a committed marker. The wording must not claim this session
  // transferred it, though, because here it did not.
  if (sealed) {
    return {
      reason: 'sealed-commit',
      alert:
        `this session's boundary is COMMITTED, so it may adopt nothing behind that seal — the record (transferred by ` +
        `${by || 'an unnamed session'}) is the SUCCESSOR's to take. If this session is genuinely working on, withdraw ` +
        'the boundary first (`node scripts/batch-boundary.mjs --clear`) and adopt then.',
    }
  }
  return null
}

/**
 * THE SUCCESSOR ADOPTS a transferred declaration (M4/M7): evidence is re-probed,
 * what expired is DROPPED AND NAMED, a contradicted or empty record REFUSES with
 * its alerts — never a silent unblock. On success the declaration is rewritten
 * under the adopting session's own identity, so every existing probe
 * (`gatherInFlight`, the launcher) keeps working on it unchanged.
 */
export function adoptTransferred(
  sid,
  { cwd = REPO_ROOT, lockPath = LOCK_PATH, now = Date.now(), probeSet = probes } = {},
) {
  const path = statePathsFor(lockPath).inFlightPath
  const declaration = readDeclaration(path)
  if (!declaration || !declaration.transfer) return { adopted: false, reason: 'no-transferred-declaration', alerts: [] }
  const self = selfAdoptionRefusal({ declaration, marker: readBoundaryMarker(lockPath), sid, now })
  if (self) return { adopted: false, reason: self.reason, alerts: [self.alert] }
  const evidence = Array.isArray(declaration.evidence) ? declaration.evidence : []
  const items = evidence.map((e) => checkEvidence(e, { now, ...probeSet }))
  const checkpointStates = (declaration.transfer.checkpoints ?? []).map((c) => {
    const cp = c?.ref ? checkpointOf(c.ref, { cwd }) : null
    return {
      ref: c?.ref ?? null,
      recordedSha: c?.sha,
      localSha: cp?.localSha ?? null,
      ancestor: cp?.localSha && c?.sha ? isAncestor(c.sha, cp.localSha, { cwd }) : false,
    }
  })
  const assessment = adoptionAssessment({ items, checkpointStates })
  if (!assessment.adopt) return { adopted: false, reason: 'refused', alerts: assessment.alerts }
  const lock = readOwnerLock(lockPath)
  // Adoption is a WRITE, so it migrates: a legacy item that still resolves
  // gets its point RECORDED here, and the legacy form does not survive the
  // handover (fifth cross-vendor round — the assignment is written down,
  // never re-guessed at the exit).
  const worktreeRef = (p) => worktreeBranch(p, { cwd })
  const keptEvidence = evidence
    .filter((_, i) => items[i]?.ok === true)
    .map((e) => withRecordedEvidencePoint(e, { worktreeRef }))
  // A kept item that stays unattributable after the migration REFUSES the
  // adoption BEFORE anything is written (seventh cross-review): the sixth
  // round only said it out loud beside `adopted: true`, so the CLI printed
  // ADOPTED and exited 0 while the read side discarded the whole record one
  // look later. Nothing is stripped here either — the item may be the only
  // trace of running work, so a human attributes or clears it, exactly as
  // the alert says.
  const unattributable = unattributableEvidenceAlerts(keptEvidence, {
    worktreeRef,
    declarationPhase: declaration.phase,
  })
  if (unattributable.length > 0) {
    return {
      adopted: false,
      reason: 'unattributable-evidence',
      alerts: [...assessment.alerts, ...unattributable],
    }
  }
  const adopted = {
    ...declaration,
    sessionId: sid,
    pid: typeof lock?.pid === 'number' ? lock.pid : null,
    pidStartedAt: typeof lock?.pidStartedAt === 'number' ? lock.pidStartedAt : null,
    at: now,
    evidence: keptEvidence,
    adopted: { from: declaration.transfer.by || declaration.sessionId || null, at: now },
  }
  writeDeclaration(adopted, path)
  emitDelegated(ACTIVITY_EVENTS.DELEGATED_START, adopted, { at: now })
  return {
    adopted: true,
    reason: 'adopted',
    alerts: assessment.alerts,
    kept: assessment.kept.length,
    dropped: assessment.dropped.length,
  }
}

/**
 * MAY A NEW WAIT BE DECLARED AT ALL (Sol re-review of cd6faaa, finding 2)?
 * `batch-in-flight` sits in the closing set, so nothing denies its calls after
 * a commit — but `--waiting-on` after `--commit` would declare NEW work behind
 * a sealed marker: work the commit never transferred, running beside a
 * successor the launcher is about to spawn. Refused while a fresh COMMITTED
 * marker names this session; `batch-boundary.mjs --clear` is the way back.
 * Injectable and pure over its inputs. Null = allowed.
 */
export function sealedCommitRefusal({ marker, sid, now = Date.now() } = {}) {
  if (markerPhase(marker) !== 'committed') return null
  if (!sid || marker.sessionId !== sid) return null
  if (!(typeof marker.at === 'number' && now - marker.at < BOUNDARY_FRESH_MS)) return null
  return (
    'THE BOUNDARY IS COMMITTED — `batch-boundary.mjs --commit` was this session\'s last repository action, so ' +
    'a NEW wait cannot be declared behind it: that work would never have been transferred and would run beside ' +
    'the successor. Either leave the work to the successor, or withdraw the boundary FIRST ' +
    '(`node scripts/batch-boundary.mjs --clear`) and declare the wait then. Nothing recorded.'
  )
}

/**
 * MAY THIS DECLARATION BE MUTATED AT ALL (Sol review of 807c2bf, finding 4)?
 * `batch-in-flight` sits in the CLOSING SET, so the sealed-boundary deny never
 * fires on it — but a TRANSFERRED, un-adopted declaration under a live
 * committed marker is the SUCCESSOR'S adoption record, and `--clear` or a fresh
 * `--waiting-on` would strand the very work the handover promised. Injectable
 * and pure over its inputs, so the Vitest layer pins it. Null = mutation
 * allowed; otherwise the refusal message.
 */
export function transferredMutationRefusal({ declaration, marker, now = Date.now() } = {}) {
  if (!declaration || !declaration.transfer || declaration.adopted) return null
  if (markerPhase(marker) !== 'committed') return null
  if (!(typeof marker.at === 'number' && now - marker.at < BOUNDARY_FRESH_MS)) return null
  return (
    'THE DECLARATION IS TRANSFERRED under a committed boundary — it is the successor\'s adoption record now, ' +
    'so clearing or overwriting it here would strand the work the handover promised. The successor takes it ' +
    'with `node scripts/batch-in-flight.mjs --adopt`. If this session genuinely resumes work, withdraw the ' +
    'boundary FIRST (`node scripts/batch-boundary.mjs --clear`) — then the declaration is yours again. ' +
    'Nothing changed.'
  )
}

// --- CLI -----------------------------------------------------------------------

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, '/')}`).href

if (isMain) {
  // Terse by default (point 1640): success prints one line; --verbose restores the detail.
  const verbose = process.argv.includes('--verbose')
  const argv = process.argv.slice(2).filter((a) => a !== '--verbose')
  // A DEAD SESSION'S PAPERWORK GOES FIRST (point 1048, union entry U2). Measured
  // 02./03.09.2026: this file named a pid dead since the afternoon and kept "a
  // verification is running" plausible all night. Every command below asks some
  // form of "what is in flight", so the answer must not start from a claim whose
  // author is gone. It says so out loud — a silent clear would be the same
  // blindness pointing the other way.
  const reaped = reapDeadDeclaration()
  if (reaped.reaped) {
    console.error(
      `batch-in-flight: cleared a declaration whose writing session is gone (pid ${reaped.pid}, ${reaped.reason}). ` +
        'Work it named (a durable agent, say) may still be running; check it before relying on its absence.',
    )
  }
  const sid = readOwnerLock()?.sessionId ?? ''
  const fail = (msg) => {
    console.error(msg)
    process.exit(1)
  }
  const usage =
    'usage: node scripts/batch-in-flight.mjs --waiting-on "<what>" [--point N] [--pid N] [--branch REF] ' +
    '[--worktree PATH] [--log PATH] [--slots-free "<why the free pool slots stay free>"] ' +
    '[--durable-batch ID --durable-point ID --durable-attempt ID [--transferable]] | --status | --clear [--if-waiting-on "<what>"] | ' +
    '--agent-check [--worktree PATH]… [--branch REF]… [--log PATH]… | --handover-check | --adopt  [--verbose]'

  if (argv[0] === '--handover-check') {
    // May the boundary hand the declared work to a successor (point 675)?
    // Judges what `batch-boundary.mjs --prepare/--commit` enforces without
    // writing the transfer (the dead-declaration reap above still applies).
    const t = gatherHandoverTransfer(sid)
    if (t.blocked) {
      console.error(t.message)
      process.exit(1)
    }
    console.log(
      t.note
        ? `NOT BLOCKED — ${t.note}. A boundary commit marks this session's transferable declaration ` +
            'transferred; the successor adopts it with `node scripts/batch-in-flight.mjs --adopt`.'
        : 'nothing is declared in flight — the handover is unconstrained.',
    )
    process.exit(0)
  } else if (argv[0] === '--adopt') {
    if (!sid) fail('no batch lock owner — only the session that owns the batch lock may adopt. Nothing adopted.')
    const a = adoptTransferred(sid)
    for (const alert of a.alerts) console.error(`ALERT: ${alert}`)
    if (!a.adopted) {
      // The self-adoption refusals carry their OWN way forward in the alert
      // above; repeating the generic "re-declare with --waiting-on" here would
      // contradict it under a live committed marker, where `sealedCommitRefusal`
      // denies exactly that.
      if (a.reason === 'own-commit' || a.reason === 'own-transfer' || a.reason === 'sealed-commit') {
        fail('ADOPTION REFUSED — this record is not this session\'s to adopt; see the alert above for the way forward.')
      }
      if (a.reason === 'unattributable-evidence') {
        fail(
          'ADOPTION REFUSED — the transferred declaration carries live evidence that resolves to NO point ' +
            '(named above), and adopting it would only move the refusal to the next read. LOOK at each named ' +
            'item yourself; then clear the record (`node scripts/batch-in-flight.mjs --clear`, withdrawing the ' +
            'boundary first if it refuses) and RE-DECLARE what is really running with its point ' +
            '(`--waiting-on "…" --point N …`). Nothing was adopted, nothing written.',
        )
      }
      fail(
        a.reason === 'no-transferred-declaration'
          ? 'no transferred declaration exists — nothing to adopt.'
          : 'ADOPTION REFUSED — the transferred declaration no longer describes live, verifiable work (see the ' +
              'alerts above). Do NOT treat this as a green light: LOOK at each named worktree/branch yourself, ' +
              'then either re-declare what is really running (`--waiting-on …`) or, if the work is finished or ' +
              'gone, act on it and `--clear`.',
      )
    }
    console.log(
      `ADOPTED the transferred declaration (${a.kept} evidence item(s) kept, ${a.dropped} dropped and named ` +
        'above). This session now waits on that work under the ordinary rules: act the moment it lands, ' +
        're-declare or --clear as it changes.',
    )
    process.exit(0)
  } else if (argv[0] === '--agent-check') {
    const opts = (name) =>
      argv.flatMap((value, i) => (value === name && i + 1 < argv.length ? [argv[i + 1]] : []))
    const worktrees = opts('--worktree')
    const branches = opts('--branch')
    const logs = opts('--log')
    const declaration = agentCheckDeclaration(readDeclaration(), { worktrees, branches, logs })
    const recorded = declaredAgentProbe(declaration)
    if (!recorded.agent) {
      fail(
        'nothing to check. Record what the agent produces in the in-flight declaration, or name its worktree ' +
          '(--worktree PATH) and/or branch (--branch REF); --log PATH may ride along but never decides.\n' +
          usage,
      )
    }
    const r = checkDeclaredAgentOutput(declaration)
    console.log(
      JSON.stringify(
        {
          worktrees: recorded.worktrees,
          branches: recorded.branches,
          logs: recorded.logs,
          pids: recorded.pids.map(({ pid, startedAt, label }) => ({ pid, startedAt, ...(label ? { label } : {}) })),
          graceMs: RESPAWN_GRACE_MS,
          ...r,
        },
        null,
        2,
      ),
    )
    if (r.respawn) {
      console.log(
        `\nA REPLACEMENT IS PERMITTED: ${r.detail} (judged on ${r.judgedOn}). Re-run this exact command in the ` +
          'seconds before you spawn — an agent that commits in between must not be shot by a stale reading.',
      )
      process.exit(0)
    }
    console.log(
      r.reason === 'agent-alive'
        ? `\nDO NOT REPLACE THIS AGENT: ${r.detail} (judged on ${r.judgedOn}). It is working. On 30.07.2026 an ` +
            'agent was declared dead after 59 silent LOG minutes while its worktree had committed four minutes ' +
            'earlier, and the successor rebuilt two finished points.'
        : `\nDO NOT REPLACE THIS AGENT YET: ${r.detail}. Its OUTPUT could not be measured, and silence is not ` +
            'evidence of death — find the worktree or the branch and ask again, or look at the agent itself.',
    )
    process.exit(1)
  } else if (argv[0] === '--clear') {
    // `--if-waiting-on <name>` (point 1308, Sol reviews of 28df442 and 8659f41):
    // compare and removal act on one renamed-aside copy, so a waiting command
    // clears only its own declaration even when another replaces it meanwhile.
    const onlyIf = argv[1] === '--if-waiting-on' ? String(argv[2] ?? '') : null
    let prior
    if (onlyIf !== null) {
      const peek = readDeclaration()
      const refusal = transferredMutationRefusal({ declaration: peek, marker: readBoundaryMarker() })
      if (refusal) fail(refusal)
      const r = clearDeclarationIf(onlyIf)
      if (r.error) fail(`in-flight declaration NOT cleared: ${r.error}`)
      if (!r.cleared) {
        console.log(`in-flight declaration left as it is — it is not "${onlyIf}".`)
        process.exit(0)
      }
      prior = r.prior
    } else {
      prior = readDeclaration()
      const refusal = transferredMutationRefusal({ declaration: prior, marker: readBoundaryMarker() })
      if (refusal) fail(refusal)
      if (!clearDeclaration()) fail(`in-flight declaration NOT cleared: ${IN_FLIGHT_PATH} could not be removed`)
    }
    // …and the lease extension the declaration bought (point 556). The lock must
    // not go on carrying a `declaredWait` whose declaration is gone: the marker is
    // what makes the window conditional, and a conditional window with nothing left
    // to condition it on is just a stale field. The lease ITSELF is left where it
    // stands — pulling it back would shorten a window the owner is entitled to.
    clearDeclaredWait(sid)
    emitDelegated(ACTIVITY_EVENTS.DELEGATED_FINISH, prior, { result: 'cleared' })
    console.log('in-flight declaration cleared — the ordinary "do not stop the batch" rule applies again.')
  } else if (argv[0] === '--status' || argv.length === 0) {
    const g = gatherInFlight(sid)
    if (verbose) console.log(JSON.stringify({ ownerSessionId: sid || null, maxAgeMs: maxAgeMs(), ...g }, null, 2))
    // The verdict is decided in the pure core, not by an `if` here: since point 427
    // a declaration can be perfectly live and STILL block, and this command promises
    // what the hook would decide.
    const verdict = statusVerdict(g)
    if (verdict.verdict === 'none') console.log(verbose ? `\nNothing declared.\n${usage}` : 'Nothing declared.')
    else if (verdict.verdict === 'allowed') {
      console.log(`${verbose ? '\n' : ''}A stop would be ALLOWED — waiting on ${describeInFlight(g, g.declaration)}`)
    } else if (verdict.why === 'slots-free') {
      console.log(
        `\nA stop would be BLOCKED. The wait itself checks out (${describeInFlight(g, g.declaration)}), but the ` +
          `agent pool runs below its cap and nothing says why.\n\n${slotsRemedy({ slots: g.slots ?? {}, cap: POOL_CAP })}`,
      )
    } else console.log(`\nA stop would be BLOCKED (${verdict.why}).`)
    // A blocked verdict always carries its full diagnosis, terse or not.
    if (!verbose && verdict.verdict !== 'none' && verdict.verdict !== 'allowed') {
      console.log(JSON.stringify({ ownerSessionId: sid || null, maxAgeMs: maxAgeMs(), ...g }, null, 2))
    }
  } else if (argv[0] === '--waiting-on') {
    const waitingOn = String(argv[1] ?? '').trim()
    if (!waitingOn) fail(`--waiting-on needs a description of the wait.\n${usage}`)
    const marker = readBoundaryMarker()
    const transferRefusal = transferredMutationRefusal({ declaration: readDeclaration(), marker })
    if (transferRefusal) fail(transferRefusal)
    const commitRefusal = sealedCommitRefusal({ marker, sid })
    if (commitRefusal) fail(commitRefusal)
    const evidence = []
    let slotsFreeReason = ''
    const focus = readJson(FOCUS_PATH)
    const ownerFocusPoint = Number.isInteger(focus?.point) && focus.point > 0 ? focus.point : null
    let currentPoint = ownerFocusPoint
    let pointDeclared = false
    // The durable-lane adoption record (point 834, union M17): stable batch,
    // point and attempt identities plus an explicit transferable flag. The
    // block is all-or-nothing; batch-adoption-core refuses half of one.
    const durableFields = {}
    let transferableFlag = null
    // A refused ATTRIBUTION is a refused declaration, not a stack trace: the
    // stamping throws when the declared point and the named branch disagree,
    // and the caller gets the same one-line refusal every other bad option
    // gets, with nothing written.
    try {
      for (let i = 2; i < argv.length; i += 2) {
        const flag = argv[i]
        if (flag === '--transferable') {
          // A bare flag: it consumes no value, so step back by one.
          transferableFlag = true
          i -= 1
          continue
        }
        const value = argv[i + 1]
        if (value === undefined) fail(`${flag} needs a value.\n${usage}`)
        if (flag === '--point') {
          const point = Number(value)
          if (!Number.isInteger(point) || point <= 0) fail(`--point needs a positive work-order point, got "${value}".\n${usage}`)
          currentPoint = point
          pointDeclared = true
          continue
        }
        if (flag === '--durable-batch' || flag === '--durable-point' || flag === '--durable-attempt') {
          durableFields[flag.slice('--durable-'.length)] = String(value).trim()
          continue
        }
        if (flag === '--slots-free') {
          // Point 427: not evidence, a REASON. It answers "why do the free pool slots
          // stay free", and the guard demands it only when they demonstrably could not.
          slotsFreeReason = String(value).trim()
          if (!slotsFreeReason) fail(`--slots-free needs a reason for the idle pool slots.\n${usage}`)
          continue
        }
        if (flag === '--pid') {
          // The start time is recorded WITH the pid, so a later probe can tell the
          // same process from a stranger that inherited the number.
          const pid = Number(value)
          const probe = Number.isInteger(pid) && pid > 0 ? probePid(pid) : { exists: false, startedAt: null }
          if (probe.exists === true && typeof probe.startedAt !== 'number') {
            fail(
              `the start time of pid ${pid} could not be established, so a reused pid could later pass as this ` +
                'process. Declare something else instead (--log <the file the run writes to> is the closest ' +
                'equivalent). Nothing recorded.',
            )
          }
          evidence.push(tagEvidencePoint({ kind: 'pid', pid, startedAt: probe.startedAt }, { currentPoint, declared: pointDeclared, phase: 'verification' }))
        }
        // WHAT IS STORED IS WHAT THE LAUNCHER WILL PROBE (second four-eyes review,
        // 28.07.2026, finding B). Both of the following used to be recorded raw:
        //   - a REF, so `@`, `heads/main` and `main@{0}` — every one of them a
        //     spelling of something eternally fresh — walked past the refusal below
        //     and then answered "still moving" forever. Git resolves it, git's
        //     answer is what gets refused, and git's answer is what gets stored.
        //   - a PATH, which `normPath` only cleans up and never RESOLVES, so
        //     `--worktree .` from the repo root, `<root>/.` and `<root>/../hoa` all
        //     named the checkout itself without being recognised as it. And a
        //     relative path is meaningless to the launcher anyway: it probes from
        //     its own cwd, not from the one the declaration was written in.
        else if (flag === '--branch') {
          const ref = resolveRefName(value) ?? value
          evidence.push(tagEvidencePoint({ kind: 'branch', ref }, { currentPoint, declared: pointDeclared }))
        }
        else if (flag === '--worktree') {
          const path = absPath(value)
          const ref = worktreeBranch(path)
          evidence.push(tagEvidencePoint({ kind: 'worktree', path }, { currentPoint, declared: pointDeclared, worktreeRef: ref }))
        }
        else if (flag === '--log') {
          evidence.push(tagEvidencePoint({ kind: 'log', path: absPath(value) }, { currentPoint, declared: pointDeclared, phase: 'verification' }))
        }
        else fail(`unknown option "${flag}".\n${usage}`)
      }
    } catch (e) {
      fail(`${e.message}\nNothing recorded.`)
    }
    const untagged = evidence.filter((item) => !Number.isInteger(item.point) || item.point <= 0)
    if (untagged.length) {
      fail(
        `${untagged.length} evidence item(s) name no point, so the board could not derive which now-card they ` +
          'require. Declare the owner focus first (`node scripts/focus.mjs set <N> "<what>"`) or put `--point <N>` ' +
          'before the item. Nothing recorded.',
      )
    }
    // Evidence that cannot go quiet is refused HERE (four-eyes review
    // 28.07.2026): the repo root, `main` and this checkout's own branch move on
    // the session's own work, which is not the work being waited for. Such a declaration would hold indefinitely AND
    // silence the launcher's silent-owner report, leaving the session less
    // observed than declaring nothing.
    const selfReferential = selfReferentialEvidence({
      evidence,
      repoRoot: REPO_ROOT,
      currentBranch: currentBranchOf(),
    })
    if (selfReferential.length > 0) {
      fail(
        'this evidence cannot go quiet, so it proves nothing:\n' +
          selfReferential.map((p) => `  --${p.kind} ${p.value} — ${p.why}`).join('\n') +
          '\nName what the DELEGATED work touches instead: the agent\'s own feat/… branch, its own worktree ' +
          'path, the pid of the background run, or the log file that run writes to. Nothing recorded.',
      )
    }
    if (evidence.length === 0) {
      fail(
        'no EVIDENCE given. A declaration is only honoured while a probe can confirm the work is still ' +
          'RUNNING — not merely that it once existed — so it must name at least one of: --pid <background ' +
          'process, alive and the same process>, --branch <agent branch, committed to recently>, --worktree ' +
          `<agent worktree, git-active recently>, --log <file the run is still writing to>.\n${usage}`,
      )
    }
    const lock = readOwnerLock()
    if (!sid || !lock) {
      fail(
        'no batch lock owner — only the session that owns .claude/batch-lock.json waits on behalf of the ' +
          'batch. Nothing recorded.',
      )
    }
    // The all-or-nothing durable block: its process identity is the declared
    // --pid evidence, because a successor adopts by pid AND start time (M17) —
    // naming an attempt without its process would leave exactly the guess this
    // record exists to remove.
    let durable = null
    if (transferableFlag !== null || Object.keys(durableFields).length > 0) {
      const pidEvidence = evidence.find((e) => e.kind === 'pid')
      if (!pidEvidence) {
        fail(
          'a durable adoption record identifies its worker process: declare --pid <worker pid> beside ' +
            '--durable-batch/--durable-point/--durable-attempt. Nothing recorded.',
        )
      }
      const built = durableBlock({
        batchId: durableFields.batch,
        pointId: durableFields.point,
        attemptId: durableFields.attempt,
        pid: pidEvidence.pid,
        pidStartedAt: pidEvidence.startedAt,
        transferable: transferableFlag === true,
      })
      if (!built.ok) fail(`${built.reason}. Nothing recorded.`)
      durable = built.durable
    }
    const now = Date.now()
    const declaration = {
      v: 1,
      sessionId: sid,
      // The lock's process identity, so a context compaction that mints a new
      // session id does not orphan the declaration (resolveOwnership, point 388).
      pid: typeof lock.pid === 'number' ? lock.pid : null,
      pidStartedAt: typeof lock.pidStartedAt === 'number' ? lock.pidStartedAt : null,
      at: now,
      waitingOn,
      focusPoint: ownerFocusPoint,
      evidence,
      // Empty string when not given, so the decision sees "no reason" rather than
      // an absent field it has to interpret (point 427).
      slotsFree: slotsFreeReason,
      // Present only where a daemon-owned run was declared adoptable (point
      // 834). Nothing reads it yet.
      ...(durable ? { durable } : {}),
    }
    // Verify NOW, so a typo is caught here and not at a turn end that then blocks
    // with a reason nobody expected.
    const check = assessInFlight({ declaration, sid, now, maxAgeMs: maxAgeMs(), ...probes })
    if (!check.live) {
      fail(
        `the evidence does not check out (${check.reason}): ${check.summary || 'nothing verifiable'}. ` +
          'Nothing recorded — a declaration is only worth as much as what proves it.',
      )
    }
    // THE CAP AS A TARGET (point 427) is switched off in `slotReasonDecision`
    // (point 1452), so this refusal no longer fires; left inert rather than
    // rebuilt.
    const slots = gatherSlots(declaration)
    if (slots.needsReason) fail(`${slotsRemedy({ slots, cap: POOL_CAP })}\nNothing recorded.`)
    // THE BOARD'S PROMISE MUST NOT AGE UNDER THIS WAIT (point 661): a wait is
    // this session's licence to produce no turn end for up to `maxAgeMs()`, so
    // the `now-eta-past` audit would sleep that long. Refuse the wait while
    // a current-work "~HH:MM" already lies in the past — every re-declaration
    // then bounds the staleness. FAIL-OPEN on an unreadable or absent board
    // (html null → no refusal): a broken board must not trap the session.
    const boardHtml = (() => {
      try {
        return readFileSync(boardFilePath(), 'utf8')
      } catch {
        return null
      }
    })()
    const etaRefusal = waitEtaRefusal({ html: boardHtml, nowMinutes: berlinMinutes() })
    if (etaRefusal) fail(etaRefusal)
    writeDeclaration(declaration)
    emitDelegated(ACTIVITY_EVENTS.DELEGATED_START, declaration, { at: now })
    // THE DECLARATION EXTENDS THE LEASE (point 556). This is the answer to the incident of
    // 08.08.2026: the house rule tells a session waiting on an agent or a long
    // verification to stay inside ONE long-blocking call, and from in there it can
    // renew nothing — its own lease ages to expiry precisely while it is most
    // productive. A renewal at call start cannot fix that, because it buys one
    // window whatever it does; only saying IN ADVANCE that the wait will be long
    // can. It is honest, not a blank cheque: the extension records itself on the
    // lock, and the launcher ends it early the moment this declaration's own
    // evidence stops advancing (`declaredWaitStale`).
    const leaseHours = Math.round(DECLARED_WAIT_LEASE_MS / 3600_000)
    const extended = extendLease(sid, now + DECLARED_WAIT_LEASE_MS, { declaredWait: true, now })
    const mins = Math.round(maxAgeMs() / 60000)
    if (!verbose) {
      console.log(
        `waiting on ${waitingOn} — recorded: ${check.summary}; expires in ${mins} min` +
          (extended ? `, lease extended ${leaseHours} h.` : '. NOTE: lease NOT extended — check batch-doctor.'),
      )
    } else console.log(
      extended
        ? `the batch lease is extended to cover this wait (${leaseHours} h), so one blocking call may run past ` +
            'the ordinary window without the launcher taking the batch. The launcher ends the extension early ' +
            'the moment the evidence below stops advancing.'
        : 'NOTE: the batch lease could NOT be extended for this wait — a blocking call longer than the ordinary ' +
            'window may lose the batch. Check `node scripts/batch-doctor.mjs`.',
    )
    if (verbose) console.log(
      `waiting on ${waitingOn} — recorded: ${check.summary}. The turn may now end while this holds. It ` +
        `expires in ${mins} min and stops holding the MOMENT any of it stops checking out (a dead or replaced ` +
        'process, a branch or worktree that has gone quiet, a silent log — none of them may merely EXIST, all ' +
        'must still be moving), so re-declare after every change and clear it with --clear when the ' +
        'wait is over. The batch lock stays HELD: no successor is spawned, this session is still the batch.',
    )
    // A declared wait is visible to the launcher but left no trace on the board.
    // OPTIONAL bookkeeping, imported lazily and swallowed whole: this command
    // must still run where the board stack is absent — the CLI fixtures build a
    // minimal repo — and a board that cannot follow must never fail the work.
    await import('./board-heartbeat.mjs')
      .then((m) => m.heartbeat({ trigger: m.TRIGGERS.IN_FLIGHT, detail: `Wartestellung: ${waitingOn}` }))
      .catch(() => {})
  } else {
    fail(`unknown option "${argv[0]}".\n${usage}`)
  }
}
