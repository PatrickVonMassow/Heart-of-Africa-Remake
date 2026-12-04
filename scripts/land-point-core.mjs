// THE LANDING CHAIN, as pure decisions (point 594).
//
// WHAT IT IS. Landing a finished point is always the same seven steps — merge the
// feature branch, run the fast gate, tick the work order, move the block into the
// archive, commit the tick and push main, publish the board, clean up — and done
// by hand it was 8-12 turns of the ONE serial session every point passes through, at a median context of 164k.
// Measured over the last window, bookkeeping was 26.0 % of the weighted spend and
// 37.5 % of the machine hours, and 62.3 % of the main session's own cost.
//
// WHY THE DECISIONS ARE PURE AND THE DOING IS NOT. Everything that can go wrong
// here goes wrong QUIETLY: a tick that leaves the point in TASKS.md, an archive
// that gains a duplicate, a publish that reports success on unchanged bytes, a
// gate that ran two of its three steps. So each of those judgments is a function
// with no I/O, pinned in scripts/land-point-core.test.mjs, and the wrapper
// (scripts/land-point.mjs) only performs what these decide.
//
// FAIL LOUD. The chain stops at the FIRST red step and never continues past it —
// `foldResult` below is what makes that structural rather than remembered. Two
// consequences follow, and both are deliberate:
//   - a step that was never reached is reported as not reached (`--`), never as
//     green and never as absent;
//   - the one step that writes two files (tick + archive move) computes BOTH
//     texts before it writes EITHER and writes the archive first, so a crash
//     between the two leaves a duplicate the archive guard names, never a lost
//     point.
// A red step can still leave what came before it standing (a merged branch
// behind a red gate); its repair names that.
//
// IT BYPASSES NO GUARD. Every step here is one the repository already governs,
// and driving it from a script must not hide it from the mechanism that governs
// it. Two places carry that:
//   - `fenceGuardedAction` in scripts/batch-lease-core.mjs names `land-point.mjs`
//     itself, so a session that has lost the batch lease is refused the whole
//     chain the same way it is refused a bare `git merge`;
//   - the tick+archive transition is handed to `evaluateTasksArchive` (the same
//     core the Stop-hook guard uses) BEFORE it is written, so the chain can never
//     INTRODUCE a finding that guard would block on (pre-existing ones are
//     tolerated — see transitionAccepted).

import { MAIN, trailerAddressFor } from './model-lanes.mjs'
import { closingWorkCards, doneCard, nowCard, timedCards } from './board-core.mjs'
import { parsePoints } from './tasks-archive-guard-core.mjs'

/** A landing failure that is the CHAIN's own verdict, not a crash. */
export class LandingError extends Error {
  constructor(message, { step = null, repair = null } = {}) {
    super(message)
    this.name = 'LandingError'
    this.step = step
    this.repair = repair
  }
}

// ── The steps ────────────────────────────────────────────────────────────────

/**
 * The chain, in order. Every adjacency here is load-bearing:
 *
 *   - the GATE runs after the MERGE, because two points that auto-merge cleanly
 *     can still break together (CLAUDE.md §6);
 *   - the PUSH runs after the tick and BEFORE the cleanup, and that ordering is
 *     what keeps the chain from losing work. Until the tick is committed and main
 *     is pushed, the merge commit exists only in a local branch and the tick only
 *     as an uncommitted file edit: a machine loss in that window loses the point
 *     outright, `scripts/batch-boundary.mjs` cannot see a tick that is not in
 *     `git log main -- TASKS.md docs/tasks-archive.md`, and a stray
 *     `git checkout TASKS.md` erases it. Deleting the remote branch before that
 *     push would remove the last remote copy of the work as well;
 *   - the CLEANUP runs LAST, because a branch deleted before the tick is a branch
 *     nobody can go back to when the tick fails.
 */
export const LANDING_STEPS = Object.freeze([
  { id: 'merge', label: 'merge the branch into main (--no-ff)' },
  { id: 'gate', label: 'fast gate (build, lint, unit; audit on a package.json or lockfile change)' },
  { id: 'tick', label: 'tick the point in the work order' },
  { id: 'archive', label: 'move the block into docs/tasks-archive.md' },
  { id: 'push', label: 'commit the tick and push main' },
  { id: 'board', label: 'publish the board' },
  { id: 'cleanup', label: 'delete branch, remote branch and worktree' },
  { id: 'synced', label: 'record the board review at the tick commit (dashboard-guard --synced)' },
])

export const STEP_IDS = Object.freeze(LANDING_STEPS.map((s) => s.id))

/** A step's human label, or the id for one this table does not know. */
export const stepLabel = (id) => LANDING_STEPS.find((s) => s.id === id)?.label ?? String(id)

/** The verdicts a step can carry. `skipped` is a RESULT, not an absence. */
export const VERDICT = Object.freeze({
  ok: 'ok',
  skipped: 'skipped',
  failed: 'failed',
  notReached: 'not-reached',
})

/**
 * The `-c` pairs register, for this merge only, the append-only merge driver
 * `.gitattributes` names for the mechanism review ledger.
 *
 * NOT A FAST-FORWARD, and the reason is not the obvious one. A fast-forward
 * leaves no merge commit, and `git log --first-parent main` is the only calendar
 * measurement this project has — every fast-forwarded point would silently vanish
 * from it and from the CI guard's ref accounting. The case where a fast-forward
 * would apply is also the case that costs nothing today, and the gate after the
 * merge is mandatory either way, so nothing is traded away for it.
 */
export const MERGE_ARGS = Object.freeze([
  '-c',
  'merge.hoaMechanismLedger.name=append-only mechanism review ledger',
  '-c',
  'merge.hoaMechanismLedger.driver=node scripts/mechanism-review-merge.mjs %O %A %B %P',
  'merge',
  '--no-ff',
  '--no-edit',
])

// ── The commit that makes the tick durable ───────────────────────────────────

/**
 * The message for the tick commit, trailer included.
 *
 * THE MODEL CANNOT BE GUESSED, so it is demanded. That trailer is the only
 * machine-readable evidence `scripts/model-guard.mjs` has of which model authored
 * a commit, and a script that filled in a plausible name would defeat exactly the
 * tripwire that caught three defective deliveries on 24.07.2026. The landing
 * session knows its own model and nothing else in the repository does, so it
 * passes `--model`; an absent or unparseable one fails the chain BEFORE the merge
 * rather than after it.
 *
 * The subject describes the CHANGE and names no point number, per the project's
 * commit convention; the point is identified in the body, where the work order
 * itself already carries it.
 */
export function tickCommitMessage({ number, model } = {}) {
  const name = String(model ?? '').trim()
  if (!name) {
    throw new LandingError('no authoring model given for the tick commit', {
      step: 'push',
      repair: `pass --model "${MAIN.trailerName}" (the model running this landing) — the trailer is model-guard's only evidence`,
    })
  }
  return [
    'Move the finished point out of the open work order',
    '',
    `Point ${number} is verified and merged; its block moves verbatim into`,
    'docs/tasks-archive.md so TASKS.md keeps only the open work.',
    '',
    `Co-Authored-By: ${name} <${trailerAddressFor(name)}>`,
    '',
  ].join('\n')
}

// ── Which branch, and which worktree ─────────────────────────────────────────

/**
 * The branch for a point: `feat/<N>-<slug>`. Matched on the NUMBER between the
 * prefix and the first hyphen, so `feat/59-x` is never taken for point 594 and
 * `feat/594-a` never for point 59.
 *
 * Ambiguity is an error rather than a pick: two branches for one point means
 * someone re-cut it, and guessing which one holds the work is exactly the kind of
 * silent wrong answer this chain must not give.
 */
export function resolveBranch({ branches = [], number } = {}) {
  const n = Number(number)
  const hits = pointBranches(branches, n)
  if (hits.length === 1) return hits[0]
  if (hits.length === 0) {
    throw new LandingError(`no branch matches feat/${n}-* — nothing to land`, {
      step: 'merge',
      repair: 'check the branch name, or pass --branch <name> explicitly',
    })
  }
  throw new LandingError(`${hits.length} branches match feat/${n}-*: ${hits.join(', ')}`, {
    step: 'merge',
    repair: 'delete the stale one, or pass --branch <name> explicitly',
  })
}

export function pointBranches(branches, number) {
  const re = new RegExp(`^feat/${Number(number)}(?:-|$)`)
  return (Array.isArray(branches) ? branches : []).map(String).filter((branch) => re.test(branch))
}

// WHICH WORKTREES THE CLEANUP MAY REMOVE lives in scripts/land-cleanup-core.mjs
// (point 629). A branch match alone used to decide it, and on 11.08.2026 that
// deleted the worktree of an agent still working on another point, uncommitted
// work included. The decision now demands PROVEN ownership and PROVEN death, and
// it was moved out rather than grown here, because it is a rule about the pool
// rather than a step of the chain.

// ── Rider (a): the audit runs on a lockfile change ───────────────────────────

/** The files that can move `npm audit`'s verdict. */
export const AUDIT_TRIGGER_FILES = Object.freeze(['package-lock.json', 'package.json'])

/**
 * Does this landing need the dependency audit?
 *
 * The verdict of `npm audit` is a function of the resolved dependency TREE, which
 * is `package-lock.json`. So on a landing that did not touch it, running the audit
 * re-derives a fact already known — it is the SAME fact, not a proxy for it.
 * `package.json` is included because the two normally move together, and a
 * manifest edited now with its lock regenerated later is the one case where the
 * lockfile alone would look quiet.
 *
 * WHAT THIS DOES NOT WEAKEN, and a reviewer should check it: an advisory
 * published upstream against an UNCHANGED tree does move the verdict, and this
 * condition would not see it. That case is covered elsewhere and deliberately
 * left there — the pre-push gate runs the audit on EVERY push
 * (`LIGHT_GATE` in scripts/pre-push-gate-core.mjs) and CI runs it on every run.
 * This condition governs the landing chain only.
 */
export function auditNeeded({ changedFiles = [] } = {}) {
  const files = (Array.isArray(changedFiles) ? changedFiles : []).map((f) =>
    String(f ?? '').replace(/\\/g, '/'),
  )
  const hit = files.find((f) => AUDIT_TRIGGER_FILES.some((t) => f === t || f.endsWith(`/${t}`)))
  if (hit) return { run: true, reason: `${hit} changed — the dependency tree moved` }
  return { run: false, reason: 'no lockfile change — the dependency tree is the one this was last audited on' }
}

// ── Rider (b): an unchanged board is not republished ─────────────────────────

/**
 * Should the board be published?
 *
 * A publish is a force-push of an orphan commit plus a state write; on unchanged
 * content it produces a byte-identical object and tells the reader nothing new.
 *
 * BOTH inputs have to be unchanged, and missing the second one would be the
 * subtle bug: the board document can be byte-identical while the OPEN-POINT SET
 * moved (a tick changes the set without necessarily changing a rendered card), and
 * `board-first-guard` reads `publishDue` off exactly that fingerprint. Skipping
 * there would arm a guard that then blocks the next turn — the block loop this
 * whole area exists to avoid.
 *
 * A recorded failure or a standing `publishDue` also forces the publish: both mean
 * the live page is NOT what the record claims, and the record is the only thing an
 * unchanged-content check could otherwise trust.
 */
export function boardPublishNeeded({ fileHash = null, fingerprint = null, state = {} } = {}) {
  const s = state && typeof state === 'object' ? state : {}
  if (s.publishFailed) return { run: true, reason: 'the last publish failed — the live page is unknown' }
  if (s.publishDue) return { run: true, reason: 'a publish is due (the open-point set moved)' }
  if (!fileHash) return { run: true, reason: 'the board file could not be hashed — publish rather than assume' }
  if (s.pagesPublishedHash !== fileHash) return { run: true, reason: 'the board content changed' }
  if (fingerprint && s.publishedFingerprint && s.publishedFingerprint !== fingerprint) {
    return { run: true, reason: 'the open-point set changed since the last publish' }
  }
  if (fingerprint && !s.publishedFingerprint) {
    return { run: true, reason: 'no fingerprint was ever recorded for the live page' }
  }
  return { run: false, reason: 'content and open-point set unchanged since the last publish' }
}

// ── Rider (c): the fast gate runs concurrently, under an interlock ───────────

/** The gate's steps. `audit` is conditional (see `auditNeeded`). */
export const GATE_COMMANDS = Object.freeze({
  build: ['npm', 'run', 'build'],
  lint: ['npm', 'run', 'lint'],
  unit: ['npm', 'run', 'test:unit'],
  audit: ['node', 'scripts/audit-check.mjs'],
})

// The unit reporter can print a diff and stack after the actionable message.
export const LEDGER_TICK_DIAGNOSTIC = 'Re-charge the red-run ledger before ticking'

/**
 * Stray kinds that force the gate SERIAL.
 *
 * `verify-run` and `automation-browser` are the interlock the point demands: a
 * browser suite in flight is a timing verdict being taken, and three gate steps
 * fired beside it manufacture exactly the load `scripts/verify/machine-load.mjs`
 * exists to warn about. `unit-run` is here for a narrower reason — our own gate
 * runs vitest, and a second vitest on the same box is what produced four
 * "Test timed out in 5000ms" failures in tests that pass in 582 ms alone.
 */
export const SERIALISING_STRAYS = Object.freeze(['verify-run', 'automation-browser', 'unit-run'])

/**
 * Run the gate's steps, either genuinely concurrently or strictly one after the
 * other. `run` is injected and MUST be asynchronous — this is the half of the
 * mechanism that a "were the functions called?" test cannot judge.
 *
 * THE TRAP THIS SITS IN. The first version wrapped a SYNCHRONOUS `execFileSync`
 * in a `new Promise(...)` executor. The executor body runs immediately, so
 * `ids.map(run)` ran each command to completion before the next promise was even
 * created: the mode was chosen correctly, reported correctly, tested correctly —
 * and both branches were serial. `gateConcurrency` being right proved nothing.
 * So `runSteps` is tested on its OUTCOME (do the steps overlap?) rather than on
 * the decision it was handed.
 *
 * PARALLEL AWAITS ALL OF THEM even after one has failed. That is the one place
 * the chain deliberately does not stop early: three results cost the same wall
 * clock as one, and a session that fixes one red only to meet the next has spent
 * a whole landing to learn it.
 */
export async function runSteps({ ids = [], mode = 'serial', run } = {}) {
  const list = Array.isArray(ids) ? ids : []
  if (typeof run !== 'function') throw new LandingError('runSteps needs a runner', { step: 'gate' })
  if (mode === 'parallel') return Promise.all(list.map((id) => run(id)))
  const out = []
  for (const id of list) out.push(await run(id))
  return out
}

/**
 * Parallel or serial, and why.
 *
 * SERIAL IS THE SAFE SIDE, so every uncertainty resolves to it: an unreadable
 * process table, an unknown machine. An explicit --serial or --parallel is obeyed
 * as given. The gain here is machine
 * hours (gates are 21.0 of them per window; 30-60 % of that is 2.9-5.8 % of all
 * machine hours), and the token effect is ~0.33 % — so this is worth nothing at
 * all if it costs one ambiguous red.
 */
export function gateConcurrency({ strays = [], probeOk = true, force = null } = {}) {
  if (force === 'serial') return { mode: 'serial', reason: 'forced serial (--serial)', blockers: [] }
  if (force === 'parallel') return { mode: 'parallel', reason: 'forced parallel (--parallel)', blockers: [] }
  if (probeOk !== true) {
    return { mode: 'serial', reason: 'the machine could not be probed — serial is the safe side', blockers: [] }
  }
  const blockers = (Array.isArray(strays) ? strays : []).filter(
    (s) => s && SERIALISING_STRAYS.includes(String(s.kind)),
  )
  if (blockers.length) {
    const kinds = [...new Set(blockers.map((b) => String(b.kind)))].join(', ')
    return { mode: 'serial', reason: `another run holds this machine (${kinds})`, blockers }
  }
  return { mode: 'parallel', reason: 'the machine is free of competing runs', blockers: [] }
}

// ── The landed point's run records (point 1134) ──────────────────────────────

/**
 * WHICH OF A BRANCH'S RUN RECORDS THE LANDING CARRIES INTO THE MAIN CHECKOUT.
 *
 * `local/verify-logs/` is git-ignored and therefore PER WORKTREE: a branch's
 * `run.json` records die with the worktree the landing removes minutes later.
 * That is the named measurement limit behind point 1134 — the 01.09.-15.09.
 * window it argues from had to be reconstructed by hand, because the runs that
 * would have answered it had already been deleted with their trees.
 *
 * So the landing copies them. It is a `cp` and nothing else: no ledger field, no
 * reader, no schema — the only consumer is the next person who measures what a
 * point cost. Which is also why the rule is this blunt: a record whose own
 * `branch` field names the landed branch belongs to this point.
 *
 * A name already present in the destination is SKIPPED rather than overwritten.
 * The stamped names are unique per run, so a collision means the record is
 * already carried, and re-copying it could only replace a complete record with a
 * truncated one.
 *
 * TOTAL, AND LITERALLY SO (Astra, four-eyes pass 1/3). It reads only fields that
 * are ALREADY strings, because `String(value)` is not total: a record whose JSON
 * happens to be `{"branch": {"toString": null}}` makes the coercion THROW, and an
 * exception raised here reaches the landing's merge handler AFTER git has merged
 * — which would report a failed merge over a completed one. A name or a branch
 * field that is not a string is simply not a match.
 */
export function closingRunRecords({ entries = [], branch, existing = [] } = {}) {
  const want = typeof branch === 'string' ? branch : ''
  if (!want) return []
  const have = new Set((Array.isArray(existing) ? existing : []).filter((n) => typeof n === 'string'))
  const out = []
  for (const e of Array.isArray(entries) ? entries : []) {
    const name = e?.name
    if (typeof name !== 'string' || !name.endsWith('.run.json') || have.has(name)) continue
    if (e?.record?.branch !== want) continue
    out.push(name)
  }
  return [...new Set(out)].sort()
}

// ── The tick and the archive move, as one transition ─────────────────────────

/** Where a point's block ends: the next point, or the next `##` section. */
const BLOCK_END = /^(?:- \[[ x]\] \d+\.|## )/

/**
 * Cut point N out of the open work order and produce the archived form.
 *
 * Returns { tasks, archive, block } — the two FULL texts to write, plus the block
 * that moved, so the caller can show it. Nothing is written here.
 *
 * VERBATIM MEANS VERBATIM: only the checkbox changes. The body is carried across
 * byte for byte, because the archive is machine-read (dashboard integrity, card
 * topics, sync, the brief) under the same numbering, and a reflowed block is a
 * silently different spec.
 */
export function tickAndArchive({ tasksText = '', archiveText = '', number } = {}) {
  const n = Number(number)
  if (!Number.isInteger(n) || n <= 0) throw new LandingError(`not a point number: ${number}`, { step: 'tick' })

  const lines = String(tasksText).split('\n')
  const head = new RegExp(`^- \\[( |x)\\] ${n}\\.`)
  const starts = lines.map((l, i) => (head.test(l) ? i : -1)).filter((i) => i >= 0)

  if (starts.length === 0) {
    throw new LandingError(`point ${n} is not in TASKS.md`, {
      step: 'tick',
      repair: `already landed? check docs/tasks-archive.md for "- [x] ${n}."`,
    })
  }
  if (starts.length > 1) {
    throw new LandingError(`point ${n} appears ${starts.length} times in TASKS.md`, {
      step: 'tick',
      repair: 'resolve the duplicate by hand — the chain will not guess which block is the spec',
    })
  }
  if (new RegExp(`^- \\[[ x]\\] ${n}\\.`, 'm').test(String(archiveText))) {
    throw new LandingError(`point ${n} is already in docs/tasks-archive.md`, {
      step: 'archive',
      repair: 'a previous landing moved it — remove the block still sitting in TASKS.md',
    })
  }

  const start = starts[0]
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (BLOCK_END.test(lines[i])) {
      end = i
      break
    }
  }

  // The block, with trailing blank lines dropped: they belong to the SEPARATION
  // between blocks, not to the block, and carrying them would grow one blank line
  // per landing at the archive's tail.
  const raw = lines.slice(start, end)
  while (raw.length && raw[raw.length - 1].trim() === '') raw.pop()
  if (raw[0].startsWith('- [x]')) {
    throw new LandingError(`point ${n} is already ticked in TASKS.md`, {
      step: 'tick',
      repair: 'move the block to docs/tasks-archive.md — tasks-archive-guard is already blocking on it',
    })
  }
  const block = [raw[0].replace('- [ ]', '- [x]'), ...raw.slice(1)].join('\n')

  const remaining = [...lines.slice(0, start), ...lines.slice(end)]
  const tasks = remaining.join('\n')

  const base = String(archiveText).replace(/\s*$/, '')
  const archive = `${base}\n\n${block}\n`

  return { tasks, archive, block }
}

/** A finding's identity for comparison: its rule and the points it names. */
const findingKey = (f) => `${f?.rule ?? '?'}:${[...(f?.points ?? [])].sort((a, b) => a - b).join(',')}`

/**
 * May this transition be written?
 *
 * Judged by the guard that GOVERNS the split (`evaluateTasksArchive`, the same
 * core the Stop hook uses), handed in as verdicts rather than imported, so this
 * module does not depend on the guard core.
 *
 * IT COMPARES BEFORE WITH AFTER, and that is not a softening. The guard judges the
 * whole work order, so it also reports things this landing did not cause — an
 * unrelated gap in the numbering, a point someone else stranded. Blocking on those
 * would make every landing impossible until an unrelated repair happened, which is
 * how a gate stops being run at all. What may never pass is a finding this
 * transition INTRODUCES, and that is exactly the set computed here.
 *
 * FAILS CLOSED on a missing "after" verdict: no verdict is not a pass.
 */
export function transitionAccepted({ before = null, after = null, verdict = null, lost = [] } = {}) {
  const post = after ?? verdict
  if (!post || typeof post !== 'object') {
    return { ok: false, findings: [{ rule: 'no-verdict', detail: 'the archive guard returned nothing to judge' }], preexisting: [] }
  }
  const postFindings = Array.isArray(post.findings) ? post.findings : []
  const priorKeys = new Set(
    (before && Array.isArray(before.findings) ? before.findings : []).map(findingKey),
  )
  const introduced = postFindings.filter((f) => !priorKeys.has(findingKey(f)))
  const preexisting = postFindings.filter((f) => priorKeys.has(findingKey(f)))
  // A TICK MOVES ONE POINT AND LOSES NONE (21.10.2026): any point of the union of
  // TASKS.md and the archive that the transition removes is refused, whatever
  // the archive guard says (`lostPoints` in carrier-reconcile-core.mjs).
  const lostPoints = (Array.isArray(lost) ? lost : []).filter((n) => Number.isInteger(n))
  if (lostPoints.length) {
    introduced.push({ rule: 'point-lost', detail: `the transition removes point(s) ${lostPoints.join(', ')} from TASKS.md and the archive` })
  }
  return { ok: introduced.length === 0, findings: introduced, preexisting }
}

// ── The plan, and the summary ────────────────────────────────────────────────

/**
 * The chain as a list of planned steps: { id, label, run, reason }.
 *
 * A step that will be SKIPPED says so here, before anything runs, so `--dry`
 * shows the plan as known at that moment; the real run re-judges the board and
 * cleanup decisions when it reaches them.
 */
export function planLanding({ number, branch, audit, board, gate, worktrees = [], tip = null, completed = {} } = {}) {
  const steps = LANDING_STEPS.map((s) => ({ id: s.id, label: s.label, run: true, reason: '' }))
  const at = (id) => steps.find((s) => s.id === id)

  at('merge').reason = tip?.sha
    ? `${branch} @ ${tip.sha.slice(0, 8)} -> main, --no-ff${tip.note ? ` (${tip.note})` : ''}`
    : `${branch} -> main, --no-ff`
  at('gate').reason = gate?.mode
    ? `${gate.mode}${audit?.run ? ' + audit' : ''} — ${gate.reason}`
    : 'build, lint, unit'
  at('tick').reason = `point ${number}`
  at('archive').reason = 'docs/tasks-archive.md'
  at('push').reason = 'commit the tick, push main — nothing may be deleted before this'

  const b = at('board')
  b.run = board?.run !== false
  b.reason = board?.reason ?? ''

  at('cleanup').reason = worktrees.length ? `branch + ${worktrees.length} worktree(s)` : 'branch (no worktree to remove)'

  for (const [id, reason] of Object.entries(completed)) Object.assign(at(id), { run: false, reason })
  return { number: Number(number), branch, steps, audit, gate, board }
}

export function pointArchived({ number, tasksText, archiveText }) {
  const n = Number(number)
  const entries = parsePoints(archiveText).filter((point) => point.n === n)
  return entries.length === 1 && entries[0].done && !parsePoints(tasksText).some((point) => point.n === n)
}

export function landingBoardHasCard({ number, board, archive }) {
  if (doneCard(board, number) || timedCards(archive, { archive: true }).some((card) => card.point === String(number))) return true
  // An unpublished board has no Now section to parse.
  return Boolean(board) && closingWorkCards(nowCard(board, number)).length > 0
}

/**
 * Steps a retry has already reached, independently of any batch journal.
 * Call only after pointArchived confirms the tick locally or on origin/main.
 */
export function completedLandingSteps({ pushed, boardReached, cleanupReached } = {}) {
  if (pushed && boardReached && cleanupReached) {
    throw new LandingError('the point is already fully landed', { step: 'resume' })
  }
  const completed = {
    merge: 'the point is already ticked and archived locally',
    tick: 'already ticked',
    archive: 'already archived',
  }
  if (pushed) {
    completed.gate = 'no main push to retry'
    completed.push = 'the tick is already on origin/main'
    if (boardReached) completed.board = 'the published board already carries the point card'
    if (cleanupReached) completed.cleanup = 'the worktree and both branches are already gone'
  }
  return completed
}

/**
 * WHICH COMMIT THE MERGE TAKES (point 1514). On 13.11.2026 a landing merged the
 * LOCAL tip of a branch while origin held the reviewed fix on top of it; every
 * step went green and main lacked the reviewed commit. So the merge tip is
 * decided against the freshly fetched remote branch:
 *   - origin equal, absent, or behind (unpushed local work): the local tip;
 *   - origin ahead: fast-forward the local branch to the remote tip first;
 *   - diverged: refuse, naming both shas.
 * `remoteContainsLocal` / `localContainsRemote` are the two `merge-base
 * --is-ancestor` answers.
 */
export function decideMergeTip({ branch, local, remote = null, remoteContainsLocal = false, localContainsRemote = false } = {}) {
  const short = (sha) => String(sha).slice(0, 8)
  if (!local) return { ok: false, reason: `${branch}: no local branch to merge` }
  if (!remote) return { ok: true, action: 'local', sha: local, note: 'origin has no such branch' }
  if (local === remote) return { ok: true, action: 'local', sha: local, note: '' }
  if (remoteContainsLocal) {
    return { ok: true, action: 'fast-forward', sha: remote, from: local, note: `fast-forwarded from local ${short(local)} to origin` }
  }
  if (localContainsRemote) return { ok: true, action: 'local', sha: local, note: `ahead of origin ${short(remote)}, unpushed` }
  return {
    ok: false,
    reason: `${branch} has diverged: local ${short(local)}, origin ${short(remote)} — refusing to land either one blind`,
    repair: `reconcile ${branch} with origin/${branch} in its worktree, push, review the result, then re-run`,
  }
}

/**
 * Fold a finished step into the results, and say whether the chain continues.
 *
 * This is the structural half of "fails LOUD at the first red step and never
 * continues past it": there is no path through this function that yields
 * `continue: true` after a failure.
 */
export function foldResult(results, { id, verdict, detail = '' } = {}) {
  const out = [...(Array.isArray(results) ? results : []), { id, verdict, detail }]
  return { results: out, continue: verdict !== VERDICT.failed }
}

/** Every step of the plan that never ran, marked as such rather than omitted. */
export function markNotReached({ plan, results = [] } = {}) {
  const done = new Set(results.map((r) => r.id))
  const rest = (plan?.steps ?? [])
    .filter((s) => !done.has(s.id))
    .map((s) => ({ id: s.id, verdict: VERDICT.notReached, detail: 'the chain stopped before this step' }))
  return [...results, ...rest]
}

const MARK = {
  [VERDICT.ok]: 'OK  ',
  [VERDICT.skipped]: 'SKIP',
  [VERDICT.failed]: 'FAIL',
  [VERDICT.notReached]: '--  ',
}

/**
 * THE ONE SUMMARY, as lines. One line per step with its verdict, then the overall
 * verdict, then — on a failure — the repair.
 *
 * It is the whole point of the command that this is what the session reads
 * instead of one tool output per step, so it says everything a reader needs and nothing
 * they would have to scroll: no command output, no timings, no diff.
 */
export function formatLandingVerdict({ number, branch, results = [], error = null } = {}) {
  const rows = Array.isArray(results) ? results : []
  const failed = rows.find((r) => r.verdict === VERDICT.failed)
  const lines = [`landing point ${number} (${branch ?? '?'})`]
  for (const r of rows) {
    const mark = MARK[r.verdict] ?? '?   '
    lines.push(`  ${mark} ${r.id.padEnd(8)} ${stepLabel(r.id)}${r.detail ? ` — ${r.detail}` : ''}`)
  }
  if (failed) {
    lines.push(`LANDING FAILED at "${failed.id}" — nothing past it ran; its repair names what it left behind.`)
    const repair = error?.repair
    if (repair) lines.push(`  repair: ${repair}`)
  } else if (rows.length && rows.every((r) => r.verdict === VERDICT.ok || r.verdict === VERDICT.skipped)) {
    lines.push(`LANDED. Point ${number} is on main, ticked and archived; the cleanup line says what it removed.`)
  } else {
    lines.push('LANDING INCOMPLETE — see the marks above.')
  }
  return lines
}

/** 0 when every step is ok or skipped, 1 otherwise. */
export function landingExit(results = []) {
  const rows = Array.isArray(results) ? results : []
  if (!rows.length) return 1
  return rows.every((r) => r.verdict === VERDICT.ok || r.verdict === VERDICT.skipped) ? 0 : 1
}

/**
 * The failing child's OWN WORDS, reduced to one verdict line.
 *
 * MEASURED 10.09.2026, landing point 1088: the board step printed
 * `FAIL board    publish the board` with nothing after the label, while the
 * publisher had said exactly what was wrong. Two reasons, and both are fixed
 * here rather than at each call site that shared the bug:
 *
 *   - `String(stream).split('\n').slice(-1)[0]` takes the LAST element, and a
 *     stream that ends in a newline — every well-behaved one does — makes that
 *     element the EMPTY STRING. The more the child said, the less the verdict
 *     carried.
 *   - Only `stderr` was read. A child may name its cause on either stream, and
 *     a landing that STOPS must say why regardless of where the words were
 *     written.
 *
 * The refusal line is preferred when the child named one, because that is the
 * line carrying the cause; otherwise the first thing it said is closer to the
 * cause than the last (a stack trace's last line is a frame, its first is the
 * message). Nothing here is invented: every returned string is text the child
 * itself produced, the error's own message when it produced none, or the fixed
 * fallback when there is neither.
 */
export function childWords(error, { fallback = 'no output from the failing command' } = {}) {
  const text = (stream) =>
    typeof stream === 'string' ? stream : Buffer.isBuffer(stream) ? stream.toString('utf8') : ''
  const lines = [...text(error?.stderr).split(/\r?\n/), ...text(error?.stdout).split(/\r?\n/)]
    .map((line) => line.trim())
    .filter(Boolean)
  const named = lines.find((line) => /\b(REFUSED|FAILED|DENIED|ABORTED)\b/.test(line) || /^(error|fatal):/i.test(line))
  const message = String(error?.message ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean)
  return named || lines[0] || message || fallback
}

/**
 * Does the active-work source STILL name the point the tick has just closed?
 *
 * THE ORDER WAS THE BUG (point 1091, measured 10.09.2026). `land-point` ticks
 * the point and then publishes the board, and the publisher derives its
 * now-section from the active-work source — owner focus plus in-flight
 * evidence. That source still named the point the same command had just closed,
 * so the publisher rightly refused ("the owner focus names point 1088, which is
 * not open"), the chain stopped at `board`, and `cleanup` never ran: branch,
 * remote branch and worktree were left standing against CLAUDE.md §6's "the
 * merge ends the branch".
 *
 * The publisher is not softened — a board naming closed work as current IS
 * false. The landing settles the now-card first, so the state the publisher
 * reads is renderable by the time it reads it.
 */
export function settlementNeeded({ number, focusPoint = null, evidencePoints = [] } = {}) {
  const point = Number(number)
  if (!Number.isInteger(point) || point <= 0) {
    return { settle: false, focusNames: false, evidenceNames: false, reason: 'no point number to settle' }
  }
  const focusNames = Number(focusPoint) === point
  const evidenceNames = (Array.isArray(evidencePoints) ? evidencePoints : []).some(
    (candidate) => Number(candidate) === point,
  )
  const named = [focusNames ? 'the owner focus' : '', evidenceNames ? 'the in-flight evidence' : '']
    .filter(Boolean)
    .join(' and ')
  return {
    settle: focusNames || evidenceNames,
    focusNames,
    evidenceNames,
    reason: named
      ? `${named} still names ${point}, which the tick has just closed`
      : `the active-work source no longer names ${point}`,
  }
}
