// LAND A FINISHED POINT — the whole chain, one command (point 594).
//
//   node scripts/land-point.mjs 594 --model "<trailer name>"   land it
//   node scripts/land-point.mjs 594 --dry      print the plan, touch nothing
//   node scripts/land-point.mjs 594 --model "…" --serial   force the gate serial (--parallel: parallel)
//   node scripts/land-point.mjs 594 --model "…" --branch feat/594-x   name the branch yourself
//   node scripts/land-point.mjs 594 --model "…" --batch <id> --landing-id <id>   durable batch landing
//
// It runs on `main`, in the MAIN tree, and it does what CLAUDE.md §6 already
// demands by hand: merge (--no-ff), fast gate, tick, archive move, COMMIT AND
// PUSH MAIN, board publish, worktree cleanup — printing ONE summary with a
// verdict per step.
//
// `--model` names the model running the landing, and is required for any real
// run: the tick commit's co-author trailer is model-guard's only evidence of who
// authored it, and the script cannot observe which model is running it. It is validated against the allowlist BEFORE the merge, so a wrong one
// costs nothing.
//
// THE DECISIONS LIVE IN scripts/land-point-core.mjs AND scripts/land-cleanup-core.mjs,
// PINNED BY VITEST. This file is the I/O half: git, npm, the work-order writes, the
// sub-scripts it spawns (machine-load, focus, board-publish, worktree-cleanup,
// audit-check), the journal, metric and declaration writes — plus the deletion
// ordering in deleteLandedBranch. Read the cores for WHY; read this for WHAT runs.
//
// IT STOPS AT THE FIRST RED. There is no --force and no --continue: a chain that
// can be talked past its own failure is a chain that leaves half states, which is
// the failure mode this command exists to remove.
import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants as FS, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { REPO_ROOT } from './repo-paths.mjs'
import { isMainModule } from './is-main.mjs'
import { writeTextAtomic } from './atomic-write.mjs'
import { evaluateTasksArchive } from './tasks-archive-guard-core.mjs'
import { lostPoints } from './carrier-reconcile-core.mjs'
import { ALIASES_PATH, runReconcile, showAtRevision } from './carrier-reconcile.mjs'
import { openFingerprintOfTasks } from './board-currency-core.mjs'
import { evaluateCommitTrailers } from './model-guard-core.mjs'
import { currentLaneState } from './lane-switch.mjs'
import {
  branchDeletionBlocker,
  formatCleanupNotes,
  isAgentWorktree,
  isBaselineCheckoutPath,
  reproveRemoval,
  selectCleanupTargets,
} from './land-cleanup-core.mjs'
import { readDeclaration, worktreeActiveAt, writeDeclaration } from './batch-in-flight.mjs'
import { transitionActiveDeclaration } from './active-work-source.mjs'
import { FOCUS_PATH } from './dashboard-state.mjs'
import { IN_FLIGHT_PATH, probePid, readOwnerLock } from './batch-singleton.mjs'
import { acquireLandingLock, assertLandingReady, recordLandingStage, releaseLandingLock } from './batch-landing-journal.mjs'
import { recordMetricEvent } from './batch-metric-events.mjs'
import {
  GATE_COMMANDS,
  LandingError,
  MERGE_ARGS,
  VERDICT,
  auditNeeded,
  boardPublishNeeded,
  childWords,
  closingRunRecords,
  foldResult,
  formatLandingVerdict,
  gateConcurrency,
  landingExit,
  decideMergeTip,
  markNotReached,
  planLanding,
  resolveBranch,
  runSteps,
  settlementNeeded,
  tickAndArchive,
  tickCommitMessage,
  transitionAccepted,
} from './land-point-core.mjs'

const TASKS = join(REPO_ROOT, 'TASKS.md')
const ARCHIVE = join(REPO_ROOT, 'docs', 'tasks-archive.md')
const BOARD_FILE = join(REPO_ROOT, '.batch-dashboard.html')
const STATE_FILE = join(REPO_ROOT, '.claude', 'dashboard-state.json')

const sh = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true, ...opts }).trim()

const git = (args, opts = {}) => sh('git', args, opts)

const readIf = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '')

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return {}
  }
}

/**
 * `git worktree list --porcelain` → [{ path, branch, head, locked }].
 *
 * THE LOCK IS THE POINT (629). The isolation harness locks an agent's worktree
 * while the agent works in it — `locked claude agent agent-<id> (pid … start …)`
 * — and releases it when the agent exits. That line is the cheapest and most
 * direct answer to "is somebody still in there", and it was available on the day
 * a landing deleted a working agent's tree without ever asking. A bare `locked`
 * with no reason is still a lock; it is named so, never dropped.
 */
export function listWorktrees({ cwd = REPO_ROOT } = {}) {
  const out = git(['worktree', 'list', '--porcelain'], { cwd })
  const trees = []
  let cur = null
  for (const line of out.split('\n')) {
    if (line.startsWith('worktree ')) {
      if (cur) trees.push(cur)
      cur = { path: line.slice('worktree '.length).trim(), branch: '', head: '', locked: null }
    } else if (line.startsWith('HEAD ') && cur) {
      cur.head = line.slice('HEAD '.length).trim()
    } else if (line.startsWith('branch ') && cur) {
      cur.branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '')
    } else if (cur && (line === 'locked' || line.startsWith('locked '))) {
      cur.locked = line.slice('locked'.length).trim() || 'a holder that recorded no reason'
    }
  }
  if (cur) trees.push(cur)
  return trees
}

/**
 * WHAT GIT'S OWN RECORD SAYS THIS CHECKOUT IS — the admin directory its `.git`
 * points at, or null when there is none to read.
 *
 * A LINKED worktree carries a `.git` FILE reading `gitdir: <repo>/.git/worktrees/
 * <name>`; git writes it when it creates the tree, which makes it the closest
 * thing to a creation record that exists (review finding 3). A directory whose
 * `.git` is a real DIRECTORY is a repository of its own that merely sits at that
 * path, and it answers its own path — which the pure rule then refuses.
 */
function linkedGitdirOf(path) {
  const dot = join(path, '.git')
  try {
    if (statSync(dot).isDirectory()) return dot
    const m = readFileSync(dot, 'utf8').match(/^gitdir:\s*(.+)$/m)
    return m ? resolve(path, m[1].trim()) : null
  } catch {
    return null
  }
}

/**
 * Is a rebase, merge, cherry-pick, revert or bisect (also a sequenced
 * `--no-commit` replay) in progress in the checkout
 * whose admin gitdir is `gitdir`? null when it cannot be established.
 */
// A conflicted `cherry-pick`/`revert --no-commit` writes no CHERRY_PICK_HEAD
// (measured 13.11.2026): a multi-commit one leaves `sequencer`, a single one only
// AUTO_MERGE and MERGE_MSG. Any of them keeps the checkout.
const MID_OPERATION_MARKERS = [
  'rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG',
  'sequencer', 'AUTO_MERGE', 'MERGE_MSG',
]
export function midOperationIn(gitdir) {
  if (!gitdir) return null
  for (const marker of MID_OPERATION_MARKERS) {
    try {
      statSync(join(gitdir, marker))
      return true
    } catch (e) {
      if (e?.code !== 'ENOENT') return null
    }
  }
  return false
}

/**
 * THE IDENTITY OF THE `.git` FILE — a device, an inode and two timestamps.
 *
 * Measured 11.08.2026: after `git worktree remove` + `git worktree add` at the
 * SAME path, git's admin gitdir is byte-identical (it reuses the record name once
 * the old one is pruned) and the inode frequently comes back too, because the
 * filesystem had just freed it — so the write time is what separates the two
 * creations. `birthtimeMs` is carried as ONE MORE FIELD and no more: Node may
 * return the ctime where the filesystem has no birth time, and `utimes` can move
 * it on Darwin/FreeBSD. A field the platform cannot answer reports 0, which the
 * comparison reads as "no such proof" rather than as a match.
 */
function gitFileIdentity(path) {
  try {
    const st = statSync(join(path, '.git'))
    return {
      ino: Number(st.ino ?? 0),
      dev: Number(st.dev ?? 0),
      gitMtime: Number(st.mtimeMs ?? 0),
      gitBirth: Number(st.birthtimeMs ?? 0),
    }
  } catch {
    return { ino: 0, dev: 0, gitMtime: 0, gitBirth: 0 }
  }
}

/**
 * DOES THIS PATH EXIST? true / false / null — tri-state (second review, finding 4).
 *
 * `existsSync` answers false for a permission or stat error exactly as it does for
 * genuine absence, and `exists: false` is the ONE verdict that skips every other
 * proof and licenses a removal. So absence must be PROVEN — ENOENT/ENOTDIR — and
 * anything else is "could not be established", which keeps the tree like every
 * other unreadable probe here.
 */
function pathExists(path) {
  try {
    statSync(path)
    return true
  } catch (e) {
    return e && (e.code === 'ENOENT' || e.code === 'ENOTDIR') ? false : null
  }
}

/**
 * IS THIS TREE'S HEAD ALREADY INSIDE WHAT THE LANDING TAKES? true / false / null.
 *
 * The landing did not create the worktree, so it cannot prove authorship; what it
 * CAN prove is that the commit the tree stands on is contained in what it merged.
 * A tree carrying anything beyond that holds work the landing did not take —
 * which is the state that cost six finished review answers on 11.08.2026.
 *
 * `git merge-base --is-ancestor` answers by exit code: 0 contained, 1 not, and
 * anything else is an error, which must read as "could not be established" rather
 * than as either verdict.
 */
function headContainedIn(head, target, { cwd = REPO_ROOT } = {}) {
  if (!head || !target) return null
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', head, target], {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'ignore'],
    })
    return true
  } catch (e) {
    return e && e.status === 1 ? false : null
  }
}

/**
 * THE LIVENESS EVIDENCE THE CLEANUP DECISION IS TAKEN ON — the I/O half of
 * `land-cleanup-core.mjs`. One record per worktree path.
 *
 * `worktreeActiveAt` dates writer-only Git metadata and working files. Its index
 * and gitdir mtimes are deliberately excluded because this function's following
 * `git status` may refresh them; the observer's own look therefore cannot become
 * cleanup liveness evidence. The status still runs with `--no-optional-locks` to
 * keep the read side non-mutating where Git supports it.
 *
 * SUBMODULES ARE NOT IGNORED (review finding 5). The status ran with
 * `--ignore-submodules=all`, which is a defensible cost saving for a liveness
 * probe and an indefensible one for a DEATH proof: uncommitted work inside a
 * submodule read as `dirty: false` and qualified the tree for deletion. This
 * repository has no submodules, so the saving bought nothing and the blindness
 * was free.
 *
 * ONE KNOWN CONSERVATISM, recorded so it is not later read as a bug: a status that
 * may not refresh the index reports a STAT-dirty file (rewritten with identical
 * content) as modified. That keeps a tree the landing could have removed, which is
 * the direction this whole rule leans.
 *
 * Anything that cannot be established answers null, which the pure rule treats as
 * "not proven dead" — never as "fine to delete".
 */
export function cleanupEvidence(worktrees, { branch, mainRoot = REPO_ROOT, mergeTarget = null, cwd = REPO_ROOT } = {}) {
  const evidence = {}
  for (const w of Array.isArray(worktrees) ? worktrees : []) {
    const path = String(w?.path ?? '')
    // Only a PLAUSIBLE candidate is probed: an agent worktree, or one already on
    // the landed branch. Everything else is refused on ownership alone and its
    // evidence would never be read — probing it would cost a `git status` on every
    // unrelated checkout for nothing.
    const baseline = isBaselineCheckoutPath(path, mainRoot)
    if (!path || (!isAgentWorktree(path, mainRoot) && !baseline && String(w?.branch ?? '') !== String(branch ?? ''))) continue
    const exists = pathExists(path)
    if (exists !== true) {
      // `null` here means the stat FAILED, not that the directory is absent, and
      // the pure rule keeps the tree on it. Only a proven ENOENT licenses the
      // "already gone" removal.
      evidence[path] = {
        exists,
        linkedTo: null,
        headMerged: null,
        dirty: null,
        activeAt: null,
        midOperation: null,
        holderAlive: null,
        ino: 0,
        dev: 0,
        gitMtime: 0,
        gitBirth: 0,
      }
      continue
    }
    const stamp = worktreeActiveAt(path)
    const activeAt = typeof stamp === 'number' ? stamp : typeof stamp?.at === 'number' ? stamp.at : null
    let dirty = null
    try {
      dirty =
        sh('git', ['--no-optional-locks', '-C', path, 'status', '--porcelain'], {
          stdio: ['ignore', 'pipe', 'ignore'],
        }).length > 0
    } catch {
      /* an unreadable checkout answers null — the rule then keeps it */
    }
    const linkedTo = linkedGitdirOf(path)
    evidence[path] = {
      exists: true,
      linkedTo,
      headMerged: headContainedIn(String(w?.head ?? ''), mergeTarget, { cwd }),
      dirty,
      activeAt,
      midOperation: midOperationIn(linkedTo),
      holderAlive: lockHolderAlive(w.locked),
      ...gitFileIdentity(path),
    }
  }
  return evidence
}

/**
 * Is the process named in a worktree lock still running? REPORTED ONLY — a lock
 * whose holder is gone still keeps the tree, because "nobody released it" is not
 * evidence that nobody is there. It changes the sentence the landing prints, so
 * the reader knows whether to unlock it.
 */
function lockHolderAlive(reason) {
  const m = /\bpid\s+(\d+)/i.exec(String(reason ?? ''))
  if (!m) return null
  const probe = probePid(Number(m[1]))
  return probe && typeof probe.exists === 'boolean' ? probe.exists : null
}

/**
 * COPY THE LANDED POINT'S RUN RECORDS INTO THE MAIN CHECKOUT (point 1134).
 *
 * The I/O half of `closingRunRecords`, run inside the merge step, while the
 * branch's worktree still exists — the cleanup step deletes it a few minutes
 * later, and with it every `run.json` that could say what this point cost.
 *
 * IT NEVER FAILS THE LANDING. Every error is swallowed on purpose: this is
 * bookkeeping for a measurement, and a chain that stopped half-merged because a
 * `cp` could not write is exactly the half state the landing exists to avoid.
 *
 * THREE THINGS IT REFUSES TO DO, each because the alternative is worse than not
 * carrying a record at all (Astra, four-eyes pass 1/3):
 * - It reads only REGULAR files. A `*.run.json` that is a FIFO — or a symlink to
 *   one — would block `readFileSync` for ever, and a landing that hangs after the
 *   merge is not a landing that failed safely.
 * - It copies with `COPYFILE_EXCL`, so the never-overwrite rule is enforced by the
 *   WRITE and not merely by the preceding listing. A destination that cannot be
 *   listed answers `existing = []`, and without the flag that unreadable listing
 *   would license replacing a complete record with a truncated one.
 * - It counts what it could NOT carry — a failed copy, an unreadable record, and
 *   equally a DISCOVERY that failed (an unlistable worktree set or logs
 *   directory, a stat that answered anything but "absent") — and returns that
 *   count, so the merge line can tell "nothing to carry" from "the carry failed"
 *   instead of printing the ordinary green either way. An ABSENT logs directory
 *   is not a failure: a point with no browser run has none.
 */
export function carryRunRecords({ branch, cwd = REPO_ROOT, mainRoot = REPO_ROOT } = {}) {
  const dest = join(mainRoot, 'local', 'verify-logs')
  const copied = []
  let failed = 0
  let trees = []
  try {
    trees = listWorktrees({ cwd })
  } catch {
    // The tree list is the only way to FIND the records, so losing it is a
    // discovery failure like any other, not "this point ran nothing".
    return { copied, failed: failed + 1 }
  }
  // A MISSING entry is the ordinary case — a point with no browser run has no
  // logs directory at all. Anything ELSE (permissions, a broken link, an I/O
  // error) means records may exist and were not seen, and a silent skip there
  // prints the ordinary green over a real loss (Astra, confirming pass 1/3).
  //
  // THE PREDICATE IS SIDE-EFFECT FREE, and the caller decides what a verdict
  // costs (Astra, round 4): counting inside it charged ONE unreachable record
  // twice — once for the stat that could not judge it, once for the copy that
  // then failed on the same entry.
  const regularity = (file) => {
    try {
      return lstatSync(file).isFile() ? 'file' : 'other'
    } catch (e) {
      return e && e.code === 'ENOENT' ? 'absent' : 'unreadable'
    }
  }
  for (const w of trees) {
    const path = String(w?.path ?? '')
    if (!path || resolve(path) === resolve(mainRoot) || String(w?.branch ?? '') !== String(branch ?? '')) continue
    const dir = join(path, 'local', 'verify-logs')
    let names = []
    try {
      names = readdirSync(dir)
    } catch (e) {
      if (!(e && e.code === 'ENOENT')) failed += 1
      continue
    }
    // ONLY A REGULAR FILE COUNTS AS "already carried" (Astra, round 3). A
    // directory or a dangling symlink wearing a record's name would otherwise
    // exclude the source silently, and the cleanup would then delete the only
    // real copy while the landing reported nothing lost.
    // Nothing is CHARGED here: an entry this filter drops is charged once, by
    // the copy that then fails on it.
    let existing = []
    try {
      existing = readdirSync(dest).filter((n) => regularity(join(dest, n)) === 'file')
    } catch (e) {
      if (!(e && e.code === 'ENOENT')) failed += 1
      /* the destination is created below */
    }
    const entries = []
    for (const n of names) {
      if (!n.endsWith('.run.json')) continue
      const kind = regularity(join(dir, n))
      if (kind === 'unreadable') failed += 1
      if (kind !== 'file') continue
      try {
        entries.push({ name: n, record: JSON.parse(readFileSync(join(dir, n), 'utf8')) })
      } catch {
        // An unreadable record is not attributable, so it is not carried — but it
        // is COUNTED, because silence here reads as "this point ran nothing".
        failed += 1
      }
    }
    for (const name of closingRunRecords({ entries, branch, existing })) {
      try {
        mkdirSync(dest, { recursive: true })
        copyFileSync(join(dir, name), join(dest, name), FS.COPYFILE_EXCL)
        copied.push(name)
      } catch (e) {
        // EEXIST means somebody carried it between the listing and the copy —
        // which is the outcome this function wanted anyway. It is only that when
        // what stands there is a regular file; anything else occupying the
        // name is a record this landing could not keep, and is counted.
        if (e && e.code === 'EEXIST' && regularity(join(dest, name)) === 'file') continue
        failed += 1
      }
    }
  }
  return { copied, failed }
}

/**
 * List, probe, decide — the whole cleanup selection, taken FRESH.
 *
 * It runs at several points, and none of them is redundant: once for the PLAN (so
 * `--dry` shows what would be removed and what would be left standing), once at
 * the START of the cleanup step, and again before each branch deletion; each path
 * is re-proven by reproveOne in the moment before it is handed to the deleting
 * command.
 *
 * `mergeTarget` is what the landing takes: the BRANCH before the merge (what it is
 * about to absorb) and `HEAD` of main after it (what it did absorb). Asking against
 * main afterwards is the stricter of the two — an agent that commits to the branch
 * AFTER the merge moves the branch ref with it, and only main stays still.
 */
export function selectCleanup({ branch, since, mergeTarget = null, cwd = REPO_ROOT, mainRoot = REPO_ROOT } = {}) {
  const trees = listWorktrees({ cwd })
  return selectCleanupTargets({
    worktrees: trees,
    branch,
    mainRoot,
    evidence: cleanupEvidence(trees, { branch, mainRoot, mergeTarget, cwd }),
    since,
  })
}

/**
 * THE RE-PROOF, IMMEDIATELY BEFORE ONE PATH IS DELETED (review finding 2).
 *
 * The selection above is a SNAPSHOT, and minutes pass between it and the removal;
 * in that window a worktree can be locked, written into, or replaced at the same
 * path. So the tree in front of the deletion is listed and probed AGAIN, alone,
 * and judged against the expectation the selection handed over. The remaining
 * window — between this answer and the `rm` inside the deleting command — is
 * closed by `worktree-cleanup.mjs --expect <identity>`, which re-proves it a third
 * time inside the process that actually deletes.
 */
export function reproveOne({ path, expected, since, mergeTarget = null, cwd = REPO_ROOT, mainRoot = REPO_ROOT } = {}) {
  const trees = listWorktrees({ cwd })
  const worktree = trees.find((w) => resolve(String(w.path)) === resolve(String(path))) ?? null
  const evidence = cleanupEvidence(worktree ? [worktree] : [], {
    branch: expected?.branch,
    mainRoot,
    mergeTarget,
    cwd,
  })
  return reproveRemoval({ path, expected, worktree, evidence: evidence[String(worktree?.path ?? '')] ?? null, mainRoot, since })
}

/**
 * THE BY-HAND REPAIR, AND WHY IT MUST NOT UNDO THE MECHANISM (ninth review,
 * finding 1). This line prints exactly when a tree was KEPT or a removal REFUSED
 * — i.e. when something may still stand on this branch — and the line that stood
 * here (`git branch -D`, then a bare `git push origin --delete`) told the operator
 * to force through both deletions that `deleteLandedBranch` exists to make
 * conditional. A repair hint is read at the worst moment and pasted, so it repeats
 * the CONDITIONAL commands: clear the named blocker first, then `-d`, which git
 * refuses for a checked-out or unmerged branch, and the remote under the SAME
 * lease, chained with `&&` so it cannot run after a failed local deletion.
 *
 * Exported so a test pins it; the string is the whole mechanism at this step.
 */
export function branchRepairHint(branch) {
  const b = String(branch ?? '').trim()
  if (!b) return 'clear what the keep-reasons above name, then delete the branch by hand'
  return (
    `clear what the keep-reasons above name (e.g. node scripts/worktree-cleanup.mjs <path>), then: ` +
    `SHA=$(git rev-parse ${b}) && git branch -d ${b} && ` +
    `git push origin --force-with-lease=refs/heads/${b}:"$SHA" --delete ${b}`
  )
}

/**
 * DELETE THE LANDED BRANCH — local FIRST, remote ONLY IF THE LOCAL ONE SUCCEEDED.
 *
 * THE SEQUENCE IS THE POINT (second review, finding 3). The two deletions used to
 * run independently: a `git branch -d` that failed — and the reason it fails is
 * precisely that a worktree still has that branch checked out — only appended to a
 * problem list, and the `git push origin --delete` right after it went ahead and
 * removed the remote anyway. The tree that was deliberately kept was then standing
 * on a branch whose remote had been deleted underneath it, which is the same class
 * of loss this whole point is about, one level up.
 *
 * `blocked` is the reason not to delete at all (a kept worktree, a refused or
 * failed removal); it skips both. Exported and taking an injected `runGit` so the
 * ORDER can be pinned by a test rather than by reading.
 *
 * AND EACH DELETION IS GATED BY THE STRONGEST THING AVAILABLE TO IT — a snapshot
 * is used NOWHERE as the last word (sixth review, finding 3). Measured on git
 * 2.39.5, in this order of strength:
 *
 *   THE REMOTE: `git push --force-with-lease=refs/heads/<b>:<sha> --delete <b>` is
 *   a real COMPARE-AND-SWAP, and it is what runs here. Verified against a throwaway
 *   remote: with the lease naming a sha the remote has moved off, the deletion is
 *   REJECTED (`! [rejected] (delete) -> <b> (stale info)`, exit 1) and the branch
 *   survives; with a matching lease it deletes. The check happens at the server, at
 *   the instant of the update, so NO window exists between our read and the delete:
 *   anything pushed to that branch after the local tip read just before the delete
 *   (which `git branch -d` has just proven merged) makes the deletion fail.
 *   This is what closes the "somebody pushed since the snapshot" race outright,
 *   rather than narrowing it.
 *
 *   THE LOCAL: `git branch -d` carries git's own two refusals, both taken inside the
 *   deleting process. Verified: it refuses a branch a worktree has CHECKED OUT
 *   (`Cannot delete branch '<b>' checked out at '<path>'`), and it refuses one that
 *   is NOT FULLY MERGED — `-d`, never `-D`, so the ref cannot vanish while it
 *   carries commits `main` does not have.
 *
 *   THE RESIDUAL, AND WHY IT IS ACCEPTABLE HERE. One case no primitive can see: a
 *   worktree DETACHED on that branch's commit. Verified in the same probe — with the
 *   tree detached, `branch -d` deletes without complaint, because a detached HEAD
 *   holds no reference to the branch and there is nothing for git to check. That is
 *   what `recheck` and the fresh selection are for, and they remain a snapshot. What
 *   the residual costs is bounded and is NOT this file's failure class: nothing is
 *   deleted from the working tree, no commit becomes unreachable (the tree's own
 *   HEAD and reflog hold them), and the loss is a NAME. So the sha is carried out
 *   and printed, and restoring it is `git branch <b> <sha>` — one command, against
 *   the destroyed-work class this cleanup exists to prevent, which cannot be
 *   reached from here at all.
 *
 * `recheck` runs BETWEEN the two deletions and any reason it returns skips the
 * remote one. A recheck that throws blocks too: an unanswerable question is not
 * permission.
 */
export function deleteLandedBranch({ branch, blocked = '', recheck = null, confirmedMain = '', remoteSha, git: runGit = git } = {}) {
  if (blocked) return { local: 'skipped', remote: 'skipped', problems: [], note: '', sha: '' }
  // READ FIRST, DELETE SECOND: after `branch -d` the ref is gone and the lease for
  // the remote deletion could no longer be formed.
  let sha = ''
  try {
    sha = String(runGit(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { stdio: ['ignore', 'pipe', 'pipe'] }) ?? '').trim()
    if (!sha) throw new Error('empty local branch tip')
  } catch (e) {
    if (e?.status !== 1) {
      return { local: 'failed', remote: 'skipped', problems: ['the local branch tip could not be established'], note: '', sha }
    }
  }

  const contains = (candidate) => {
    try {
      runGit(['merge-base', '--is-ancestor', candidate, confirmedMain], { stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  }
  if (sha) {
    try {
      if (confirmedMain && !contains(sha)) throw new Error(`${sha.slice(0, 8)} is not proven to be on origin/main`)
      runGit(['branch', '-d', branch], { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      return {
        local: 'failed',
        remote: 'skipped',
        note: '',
        sha,
        problems: [
          `local branch: ${(e && (e.stderr || e.message)) || e}`.split('\n')[0],
          `remote branch: NOT deleted — the local deletion failed, and the usual cause is a worktree still standing on ${branch}`,
        ],
      }
    }
  }
  const local = sha ? 'ok' : 'skipped'
  if (remoteSha === null) return { local, remote: 'skipped', problems: [], note: '', sha }
  let stop = ''
  if (typeof recheck === 'function') {
    try {
      stop = String(recheck() ?? '')
    } catch (e) {
      stop = `the state could not be re-read before the remote deletion: ${`${(e && e.message) || e}`.split('\n')[0]}`
    }
  }
  // If the previous attempt deleted the local branch, use the measured remote
  // tip only after proving that it is reachable on the confirmed main commit.
  const lease = sha || remoteSha
  if (!stop && !sha && (!lease || !confirmedMain || !contains(lease))) {
    stop = 'the remote branch tip is not proven to be on origin/main'
  }
  if (stop) {
    return {
      local,
      remote: 'skipped',
      problems: [],
      sha,
      note: `the remote branch ${branch} was NOT deleted — ${stop}`,
    }
  }
  try {
    // COMPARE-AND-SWAP, not a plain delete: the server refuses if origin/<branch>
    // is no longer the commit the landing merged.
    runGit(['push', 'origin', `--force-with-lease=refs/heads/${branch}:${lease}`, '--delete', branch], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (e) {
    const said = `${(e && (e.stderr || e.message)) || e}`
    const stale = /stale info|force-with-lease|rejected/i.test(said)
    return {
      local,
      remote: 'failed',
      note: '',
      sha,
      problems: [
        stale
          ? `remote branch: NOT deleted — origin/${branch} has moved off ${lease.slice(0, 8)} since the landing merged it, so somebody pushed to it; the remote branch is left standing on purpose`
          : `remote branch: ${said}`.split('\n')[0],
      ],
    }
  }
  return { local, remote: 'ok', problems: [], note: '', sha }
}

/**
 * DOES THIS LOCAL BRANCH EXIST RIGHT NOW? Asked between the two deletions.
 *
 * `rev-parse --verify --quiet` exits 1 for a ref that is not there, and that exit
 * code is the ONLY thing read as absence: any other failure means the question
 * could not be answered, which reads as PRESENT and blocks the remote deletion,
 * like every other unproven fact in this cleanup.
 */
/**
 * Points the merge dropped: in the pre-merge union of TASKS.md + archive, absent
 * from the merged one (21.10.2026). PURE given its texts.
 */
export function postMergeLoss({ preMerge, tasksText = '', archiveText = '' } = {}) {
  return lostPoints({
    beforeTasks: preMerge?.tasks ?? '',
    beforeArchive: preMerge?.archive ?? '',
    afterTasks: tasksText,
    afterArchive: archiveText,
  })
}

/**
 * THE POST-MERGE GATE (21.10.2026, hardened after review 22.10.2026). Decides
 * whether the merged work order may go on to the gate, the tick and the push.
 *
 * The BASELINE is durable: the pre-merge texts of THIS run AND origin/main —
 * a retry after a rejected merge sees "already merged" locally, so only the
 * published work order still holds what the merge dropped. Blocked when
 *   - any point of either baseline is missing from the merged union, or
 *   - pushing the merged work order would turn a carrier tick red that is not
 *     red today, or the reconciliation cannot run (fail closed).
 * On a block the merge THIS run made is rolled back (`reset --keep`), so local
 * main never carries a rejected merge into the next attempt.
 */
export function postMergeGate({ preMerge, root = REPO_ROOT, carrierPaths = null, reconcile = runReconcile, gitRun = null } = {}) {
  // A work order and its archive run to megabytes: the default 1 MB buffer would
  // fail the read, and a failed read must never pass for an empty baseline.
  const raw = gitRun ?? ((args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }))
  const run = (args) => String(raw(args)).trim()
  const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : '')
  const after = { tasks: read('TASKS.md'), archive: read('docs/tasks-archive.md'), aliases: read(ALIASES_PATH) }
  let baseline
  try {
    baseline = { tasks: showAtRevision(raw, 'origin/main', 'TASKS.md'), archive: showAtRevision(raw, 'origin/main', 'docs/tasks-archive.md') }
  } catch (e) {
    const why = `${(e && (e.stderr || e.message)) || e}`.trim().split('\n')[0]
    return { blocked: true, lost: [], introduced: [], rolledBack: rollBack(), message: `post-merge reconciliation: the origin/main baseline could not be read (${why}) — refusing to land blind` }
  }
  const lost = [
    ...new Set([
      ...postMergeLoss({ preMerge, tasksText: after.tasks, archiveText: after.archive }),
      ...postMergeLoss({ preMerge: baseline, tasksText: after.tasks, archiveText: after.archive }),
    ]),
  ].sort((a, b) => a - b)
  const today = reconcile({ root, carrierPaths })
  const pushed = reconcile({ root, carrierPaths, override: after })
  const redToday = new Set((today.result?.red ?? []).map((r) => `${r.source}|${r.point}`))
  const introduced = (pushed.result?.red ?? []).filter((r) => !redToday.has(`${r.source}|${r.point}`)).map((r) => r.point)
  const unrunnable = !today.ran || !pushed.ran
  const reasons = []
  if (lost.length) reasons.push(`the merge drops point(s) ${lost.join(', ')} from the work order`)
  if (introduced.length) reasons.push(`pushing it would leave queued user order(s) ${[...new Set(introduced)].join(', ')} unproven`)
  if (unrunnable) reasons.push(`the carrier reconciliation could not run (${today.error ?? pushed.error})`)
  if (!reasons.length) return { blocked: false, lost, introduced, rolledBack: false, message: '' }
  return { blocked: true, lost, introduced, rolledBack: rollBack(), message: `post-merge reconciliation: ${reasons.join('; ')}` }

  /** Undo the merge THIS run made, so local main never carries a rejected merge. */
  function rollBack() {
    try {
      const head = run(['rev-parse', 'HEAD'])
      const parent = run(['rev-parse', '-q', '--verify', 'HEAD^1'])
      if (preMerge?.sha && head !== preMerge.sha && parent === preMerge.sha) {
        run(['reset', '--keep', preMerge.sha])
        return true
      }
    } catch {
      /* not rolled back: the repair text says how */
    }
    return false
  }
}

/** Print the carrier reconciliation as a RED FINDING when it is not green; never throws. */
export function reportCarrierReconciliation(when, { run = runReconcile, say = (l) => console.error(l) } = {}) {
  const outcome = run({ root: REPO_ROOT, fetch: false })
  if (outcome.ok) return outcome
  say(`land-point (${when}): RED FINDING — carrier reconciliation is not green:`)
  for (const line of outcome.lines) say(`  ${line}`)
  return outcome
}

/**
 * Fetch the point's branch and settle which commit the merge takes (point 1514):
 * `decideMergeTip` decides, this performs. A fast-forward moves the branch in the
 * worktree that has it checked out (`merge --ff-only`, so git refuses rather than
 * overwrite work there) or, with none, as a compare-and-swap `update-ref`. A
 * failed fetch refuses — the remote cannot be ruled out ahead. `apply: false`
 * (the dry plan) decides without moving anything.
 */
export function resolveMergeTip({ branch, apply = true, cwd = REPO_ROOT } = {}) {
  const run = (args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const sha = (ref) => {
    try {
      return run(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])
    } catch {
      return null
    }
  }
  const contains = (ancestor, descendant) => {
    try {
      run(['merge-base', '--is-ancestor', ancestor, descendant])
      return true
    } catch {
      return false
    }
  }
  // The dry plan writes no ref: it asks origin for the tip and fetches only its
  // objects (`--refmap=` keeps the remote-tracking ref; no FETCH_HEAD, no tags).
  let remote = null
  try {
    remote = run(['ls-remote', 'origin', `refs/heads/${branch}`]).split(/\s/)[0] || null
    if (remote && apply) run(['fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`])
    else if (remote) run(['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--refmap=', 'origin', `refs/heads/${branch}`])
  } catch (e) {
    const why = String(e.stderr ?? e.message)
    return { ok: false, reason: `fetching origin/${branch} failed: ${why.trim().split('\n')[0]}`, repair: 'restore access to origin, then re-run' }
  }
  const local = sha(`refs/heads/${branch}`)
  const tip = decideMergeTip({
    branch,
    local,
    remote,
    remoteContainsLocal: Boolean(local && remote) && contains(local, remote),
    localContainsRemote: Boolean(local && remote) && contains(remote, local),
  })
  if (!tip.ok || tip.action !== 'fast-forward' || !apply) return tip
  const tree = listWorktrees({ cwd }).find((w) => w.branch === branch)
  try {
    if (tree) execFileSync('git', ['merge', '--ff-only', '--quiet', tip.sha], { cwd: tree.path, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    else run(['update-ref', `refs/heads/${branch}`, tip.sha, tip.from])
  } catch (e) {
    return {
      ok: false,
      reason: `${branch}: origin ${tip.sha.slice(0, 8)} is ahead of local ${tip.from.slice(0, 8)} and the fast-forward failed (${String(e.stderr ?? e.message).trim().split('\n')[0]})`,
      repair: `fast-forward ${branch} to origin/${branch}${tree ? ` in ${tree.path}` : ''}, then re-run`,
    }
  }
  return sha(`refs/heads/${branch}`) === tip.sha ? tip : { ok: false, reason: `${branch} did not arrive at origin ${tip.sha.slice(0, 8)} after the fast-forward`, repair: 'inspect the branch, then re-run' }
}

export function localBranchExists(branch, { cwd = REPO_ROOT } = {}) {
  try {
    git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    return true
  } catch (e) {
    return !(e && e.status === 1)
  }
}

/**
 * Should the board be published — decided against the work order the tick
 * PRODUCES, never the one it replaces.
 *
 * THE INPUT IS THE WHOLE POINT. Every landing moves the open-point set by
 * definition, so a fingerprint taken from the pre-tick TASKS.md is stale before
 * the step it decides even runs: the skip would then fire exactly when it must
 * not, the live page would fall behind, `publishDue` would arm, and
 * `board-first-guard` would deny the next turn's first state-changing call — the
 * block loop the second input exists to prevent. `boardPublishNeeded` was right;
 * it was being fed the wrong text.
 */
function boardDecision(postTickTasks) {
  const bytes = readIf(BOARD_FILE)
  return boardPublishNeeded({
    fileHash: bytes ? createHash('sha256').update(Buffer.from(bytes)).digest('hex') : null,
    fingerprint: openFingerprintOfTasks(postTickTasks),
    state: readJson(STATE_FILE),
  })
}

/** The closing card's reason: the duties a landed point still owes. */
export const closingCardReason = (number) =>
  `Punkt ${number} ist gelandet; offen sind das Aufräumen von Branch und Worktree und die Batch-Grenze.`

/** The single command that writes the closing card by hand — named by a failed write. */
export const closingCardCommand = (number) => `node scripts/board.mjs closing ${number} "${closingCardReason(number)}"`

/**
 * THE CLOSING CARD, WRITTEN BY THE LANDING (point 1308, U6 b). The tick has
 * closed the point, so the now-section owes the reader "this point's closing
 * duties are running" — the card `board.mjs closing` writes and the boundary's
 * `done <N> --none` later replaces. Writing it here, before the publish, saves
 * the session the call the board gate would otherwise demand next.
 *
 * NEVER STOPS THE CHAIN: a refused or failing write is reported (`ok: false`,
 * the manual command in `detail`) and the publish runs with today's derived
 * card, exactly as it did before this step existed. `run` is the seam a test
 * drives instead of the real board.
 */
export function writeClosingCard({ number, run = sh } = {}) {
  try {
    run('node', [join('scripts', 'board.mjs'), 'closing', String(number), closingCardReason(number)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15000,
      killSignal: 'SIGKILL',
    })
    return { ok: true, detail: `closing card for ${number} written` }
  } catch (e) {
    return {
      ok: false,
      detail: `closing card NOT written (${childWords(e)}) — write it by hand: ${closingCardCommand(number)}`,
    }
  }
}

/** The audit the session would otherwise run by hand after a landing. */
export const SYNCED_COMMAND = 'node scripts/dashboard-guard.mjs --synced .batch-dashboard.html'

/**
 * THE LANDING REVIEWS ITS OWN HEAD MOVE (point 1308, U8). The tick commit moves
 * HEAD, and dashboard-guard then reports the board OUT OF DATE until a
 * `--synced` names the new HEAD — a refusal the next turn paid for every time.
 * The landing runs that audit itself, after the publish (board-publish already
 * rotated the archive), so the reviewed HEAD is the tick commit. `--prepped` is
 * NOT run: it records a judgment only the session can make.
 *
 * NEVER STOPS THE CHAIN: a refusal comes back with dashboard-guard's own words
 * unchanged, and the landing reports it red as a last step — the landing itself
 * is complete, which is today's state after a landing. `run` is the test seam.
 */
export function attestLandedBoard({ run = sh } = {}) {
  try {
    const out = run('node', [join('scripts', 'dashboard-guard.mjs'), '--synced', '.batch-dashboard.html'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15000,
      killSignal: 'SIGKILL',
    })
    return { ok: true, detail: String(out ?? '').trim().split('\n')[0] || 'board reviewed at the tick commit' }
  } catch (e) {
    const why = e?.code === 'ETIMEDOUT' ? 'timed out after 15 s' : childWords(e)
    return { ok: false, detail: `${why} — do it the old way: ${SYNCED_COMMAND}` }
  }
}

/**
 * SETTLE THE NOW-CARD — before the board is published, never after (point 1091).
 *
 * The tick has just closed this point, so the owner focus and any in-flight
 * evidence that still name it describe work that no longer exists. The
 * publisher derives its now-section from exactly that source and refuses a
 * board it cannot render truthfully; measured on 10.09.2026 the refusal stopped
 * the chain at `board` and `cleanup` never ran, leaving the branch, the remote
 * branch and the worktree standing.
 *
 * So the state is corrected here rather than the refusal softened there: the
 * declaration is written FIRST (in-process, restorable) and the focus store
 * follows through `focus.mjs`, which is the same order and the same pair of
 * writes `board.mjs`'s shared transition uses. Both writes are idempotent — a
 * second run finds nothing left to name — and a landing whose source never
 * named the point does nothing at all.
 */
export function settleActiveWork({
  number,
  focusPath = FOCUS_PATH,
  declarationPath = IN_FLIGHT_PATH,
  // The focus store is owned by `focus.mjs` — it writes the record AND carries
  // the same value into the declaration — so the landing calls it rather than
  // writing that file itself. It is a seam only so a test can drive the whole
  // settlement against temporary files instead of the session's own focus.
  setFocus = (note) =>
    sh('node', [join('scripts', 'focus.mjs'), 'set', '-', note], { stdio: ['ignore', 'pipe', 'pipe'] }),
} = {}) {
  const declaration = readDeclaration(declarationPath)
  // A transition with no exit only MIGRATES: each evidence item gains the point
  // the read side resolves anyway, so the decision below sees the SAME
  // attribution the publisher is about to make. Nothing is written yet.
  const migrated = declaration ? transitionActiveDeclaration(declaration, {}) : null
  const evidencePoints = Array.isArray(migrated?.evidence)
    ? migrated.evidence.map((item) => (item && typeof item === 'object' ? item.point : null))
    : []
  const focus = readJson(focusPath)
  const decision = settlementNeeded({
    number,
    focusPoint: focus && Object.hasOwn(focus, 'point') ? focus.point : null,
    evidencePoints,
  })
  if (!decision.settle) return { ...decision, settled: false }

  // WHAT IS STILL OWED WHEN A WRITE FAILS — never more than that (Astra, pass 1
  // of the cross-vendor review of this point). The first draft's repair hint
  // said `focus.mjs set -` unconditionally, so a settlement that failed while
  // the focus named ANOTHER, still-open point told the operator to clear that
  // point's focus — undoing the very decision this function had just taken
  // correctly. The hint is therefore built from the decision and from how far
  // the writes actually got.
  let declarationSettled = !decision.evidenceNames
  const stillOwed = () => {
    const steps = []
    if (!declarationSettled) {
      steps.push(
        `the in-flight declaration still names ${number} (node scripts/batch-in-flight.mjs --status shows it)`,
      )
    }
    if (decision.focusNames) steps.push(`node scripts/focus.mjs set - "point ${number}: completed"`)
    else steps.push('LEAVE THE OWNER FOCUS ALONE — it names other, still-open work')
    return `${steps.join('; ')}; then node scripts/board-publish.mjs — the point itself has landed`
  }

  try {
    if (migrated) {
      writeDeclaration(
        transitionActiveDeclaration(migrated, {
          exitPoint: Number(number),
          focusPoint: decision.focusNames ? null : (migrated.focusPoint ?? null),
        }),
        declarationPath,
      )
      declarationSettled = true
    }
    if (decision.focusNames) setFocus(`point ${number}: completed`)
  } catch (cause) {
    cause.repair = stillOwed()
    throw cause
  }
  return { ...decision, settled: true }
}

/**
 * The machine probe, as data.
 *
 * `level: 'unknown'` is the probe's own word for "I could not read this machine"
 * — never mistaken for quiet by its own contract — so it reads here exactly like
 * a probe that crashed: not ok, and the gate falls back to serial. The probe
 * exits non-zero on a busy machine, which is a VERDICT and not an error, so its
 * output is captured rather than its exit code trusted.
 */
function probeMachine() {
  let raw = ''
  try {
    raw = sh('node', [join('scripts', 'verify', 'machine-load.mjs'), '--json'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch (e) {
    raw = `${(e && e.stdout) || ''}`
  }
  try {
    const data = JSON.parse(raw)
    const strays = Array.isArray(data?.strays) ? data.strays : []
    return { probeOk: data?.level !== 'unknown' && data?.level !== undefined, strays }
  } catch {
    return { probeOk: false, strays: [] }
  }
}

/**
 * Run ONE command without blocking the event loop, and never throw.
 *
 * `execFile`, not `execFileSync`, and that distinction is the whole of rider (c).
 * A synchronous call inside a Promise executor cannot overlap with anything: the
 * executor body runs to completion the moment the promise is constructed, so
 * `map` over it is serial no matter what `Promise.all` is told afterwards. The
 * property that proves this function is the right one is that it RETURNS before
 * the child exits, which is what its test measures.
 *
 * Exported so that test can reach it: the scheduling is pure and pinned in the
 * core, but "is the runner actually asynchronous" can only be asked of the runner.
 */
export function runCommand({ cmd, args = [], id = cmd, maxOutputLines = 12 } = {}) {
  return new Promise((res) => {
    execFile(cmd, args, { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true }, (err, stdout, stderr) => {
      if (!err) return res({ id, ok: true, output: '' })
      const out = `${stdout || ''}\n${stderr || ''}`.trim()
      res({ id, ok: false, output: out.split('\n').slice(-maxOutputLines).join('\n') })
    })
  })
}

/** The gate, scheduled by the core and run by the async runner above. */
const runGate = (ids, mode) =>
  runSteps({
    ids,
    mode,
    run: (id) => {
      const [cmd, ...args] = GATE_COMMANDS[id]
      return runCommand({ cmd, args, id })
    },
  })

async function main(argv) {
  const args = argv.slice(2)
  const number = Number(args.find((a) => /^\d+$/.test(a)))
  const dry = args.includes('--dry')
  const force = args.includes('--serial') ? 'serial' : args.includes('--parallel') ? 'parallel' : null
  const namedBranch = args[args.indexOf('--branch') + 1]
  const branchArg = args.includes('--branch') ? namedBranch : null
  const model = args.includes('--model') ? args[args.indexOf('--model') + 1] : ''
  const batchId = args.includes('--batch') ? args[args.indexOf('--batch') + 1] : null
  const landingId = args.includes('--landing-id') ? args[args.indexOf('--landing-id') + 1] : null

  if (!Number.isInteger(number) || number <= 0) {
    console.error(
      'usage: node scripts/land-point.mjs <point> --model "<authoring model>"\n' +
        '                                   [--dry] [--serial|--parallel] [--branch <name>]\n' +
        '                                   [--batch <id> --landing-id <id>]',
    )
    return 2
  }

  // THE AUTHORING MODEL, CHECKED BEFORE ANYTHING MOVES. The tick commit carries
  // it, model-guard reads it, and a landing that discovered the problem after the
  // merge would have to be unwound. `--dry` is exempt: it commits nothing.
  if (!dry) {
    let message = ''
    try {
      message = tickCommitMessage({ number, model })
    } catch (e) {
      console.error(`land-point: ${e.message}`)
      if (e.repair) console.error(`  repair: ${e.repair}`)
      return 2
    }
    const fableState = currentLaneState()
    if (!fableState.ok) {
      console.error(`land-point: ${fableState.problem}`)
      return 2
    }
    const trailers = evaluateCommitTrailers(message, fableState)
    if (trailers.block) {
      console.error(
        `land-point: --model "${model}" is not an allowed authoring model (CLAUDE.md §6).\n` +
          `  The serving chain is derived by node scripts/lane-switch.mjs --status; name the model actually running this landing.`,
      )
      return 2
    }
  }

  // WHERE IT MAY RUN. The tick is main-only (CLAUDE.md §6) and the merge target is
  // main, so a chain started anywhere else would either fail late or write the
  // work order on a feature branch. Refuse up front, by name.
  if (resolve(process.cwd()) !== resolve(REPO_ROOT)) {
    console.error(`land-point: run this from the MAIN tree (${REPO_ROOT}), not from a worktree.`)
    return 2
  }
  const head = git(['rev-parse', '--abbrev-ref', 'HEAD'])
  if (head !== 'main') {
    console.error(`land-point: HEAD is on "${head}" — check out main first. The tick is main-only.`)
    return 2
  }
  const dirty = git(['status', '--porcelain'])
  if (dirty) {
    console.error('land-point: the working tree is dirty. Commit or stash first — a merge on top of\n' +
      'uncommitted work is exactly the half state this command exists to avoid.\n' + dirty)
    return 2
  }

  let plan
  let branch
  let cleanup
  let gate
  let audit
  let board
  let landingClaimant = null
  let tip
  // WHEN THE LANDING BEGAN. A working file written into a worktree AFTER this
  // instant means somebody is in there right now, whatever else the evidence says.
  const since = Date.now()
  try {
    const branches = git(['for-each-ref', '--format=%(refname:short)', 'refs/heads']).split('\n')
    branch = branchArg || resolveBranch({ branches, number })
    tip = resolveMergeTip({ branch, apply: !dry })
    if (!tip.ok) throw new LandingError(tip.reason, { step: 'merge', repair: tip.repair ?? null })
    if (batchId && !dry) {
      const owner = readOwnerLock()
      if (!landingId || !owner?.sessionId || !Number.isInteger(owner.fence)) {
        throw new LandingError('durable landing requires --landing-id and the live batch-lock owner', { step: 'merge', repair: 'reconcile the batch lock and name the prepared landing transaction' })
      }
      landingClaimant = { landingId, sessionId: owner.sessionId, fence: owner.fence, stage: 'picture-webgl2' }
      const held = acquireLandingLock({ repoDir: REPO_ROOT, batchId, claimant: landingClaimant })
      if (!held.ok) throw new LandingError(held.reason, { step: 'merge', repair: 'recover or finish the standing landing transaction before another landing' })
      const ready = assertLandingReady({ repoDir: REPO_ROOT, batchId, branchSha: git(['rev-parse', branch]), targetSha: git(['rev-parse', 'HEAD']), fence: owner.fence })
      if (!ready.ok) throw new LandingError(ready.reason, { step: 'merge', repair: ready.rework ? 'restart review evidence on the current candidate and target' : 'complete the staged landing evidence' })
    }
    // BEFORE the merge the landing has taken nothing yet, so what it is about to
    // absorb is the BRANCH; afterwards the cleanup step asks against main instead.
    cleanup = selectCleanup({ branch, since, mergeTarget: branch })

    // What the merge will bring in decides whether the audit runs (rider a).
    const changed = git(['diff', '--name-only', `main...${tip.sha}`]).split('\n').filter(Boolean)
    audit = auditNeeded({ changedFiles: changed })

    const probe = probeMachine()
    gate = gateConcurrency({ ...probe, force })

    // THE TICK IS COMPUTED HERE, BEFORE THE MERGE, for two reasons. It validates
    // the point (a number that is not in TASKS.md, or already archived, fails
    // while nothing has moved yet), and it yields the POST-tick work order the
    // board decision has to be taken against — see `boardDecision` below.
    const preview = tickAndArchive({
      tasksText: readIf(TASKS),
      archiveText: readIf(ARCHIVE),
      number,
    })
    board = boardDecision(preview.tasks)

    plan = planLanding({ number, branch, audit, board, gate, worktrees: cleanup.remove, tip })
  } catch (e) {
    if (e instanceof LandingError) {
      console.error(`land-point: ${e.message}`)
      if (e.repair) console.error(`  repair: ${e.repair}`)
      return 1
    }
    throw e
  }

  if (dry) {
    console.log(`landing plan for point ${number} (${branch}) — DRY, nothing was touched`)
    for (const s of plan.steps) {
      console.log(`  ${s.run ? 'RUN ' : 'SKIP'} ${s.id.padEnd(8)} ${s.label}${s.reason ? ` — ${s.reason}` : ''}`)
    }
    for (const line of formatCleanupNotes(cleanup)) console.log(line)
    return 0
  }

  let results = []
  let error = null
  const step = (id, verdict, detail) => {
    const folded = foldResult(results, { id, verdict, detail })
    results = folded.results
    return folded.continue
  }

  // The work order BEFORE the merge: the post-merge reconciliation compares the
  // merged union of TASKS.md + archive against it (21.10.2026).
  const preMerge = { tasks: readIf(TASKS), archive: readIf(ARCHIVE), sha: '' }
  try {
    preMerge.sha = git(['rev-parse', 'HEAD']).trim()
  } catch {
    /* reported through the repair text as unknown */
  }
  try {
    // 1. MERGE. --no-ff always (see MERGE_ARGS in the core for why).
    try {
      if (git(['rev-parse', `refs/heads/${branch}`]) !== tip.sha) throw new Error(`${branch} moved off the planned ${tip.sha.slice(0, 8)} before the merge`)
      // The planned sha, not the mutable branch name: what was audited is what lands.
      const mergeArgs = batchId
        ? [...MERGE_ARGS.filter((arg) => arg !== '--no-edit'), tip.sha, '-m', `Merge branch '${branch}'\n\nPublication-Id: ${landingId}`]
        : [...MERGE_ARGS, '-m', `Merge branch '${branch}'`, tip.sha]
      git(mergeArgs, { stdio: ['ignore', 'pipe', 'pipe'] })
      if (batchId) {
        const recorded = recordLandingStage({ repoDir: REPO_ROOT, batchId, stage: 'merge', evidence: { at: Date.now(), mergeSha: git(['rev-parse', 'HEAD']), publicationId: landingId } })
        if (!recorded.ok) throw new Error(`landing journal refused merge evidence: ${recorded.reason}`)
      }
      // The branch's run records outlive its worktree only if they are copied
      // now — the cleanup step below deletes the tree they live in (point 1134).
      // It is bookkeeping, so it gets its OWN catch: an exception escaping into
      // the handler below would abort-and-report a merge that already succeeded.
      let carried = { copied: [], failed: 0 }
      try {
        carried = carryRunRecords({ branch })
      } catch (e) {
        carried = { copied: [], failed: 0, error: `${(e && e.message) || e}`.split('\n')[0] }
      }
      const kept = carried.copied.length ? ` · ${carried.copied.length} run record(s) kept` : ''
      const lost = carried.failed || carried.error ? ` · ${carried.failed || 1} run record(s) NOT kept` : ''
      step('merge', VERDICT.ok, `${branch} -> main${kept}${lost}`)
    } catch (e) {
      // A conflicted merge is ABORTED, not left in the index: a half-merged main
      // is the worst half state this chain could leave, and the session that has
      // to resolve it should start from a clean tree.
      try {
        git(['merge', '--abort'], { stdio: 'ignore' })
      } catch {
        /* nothing to abort */
      }
      error = new LandingError('the merge failed', {
        step: 'merge',
        repair: 'merge by hand, resolve the conflict CAREFULLY, re-run the relevant regression, then re-run this command',
      })
      step('merge', VERDICT.failed, `${(e && (e.stderr || e.message)) || e}`.split('\n')[0])
      throw error
    }

    // 1b. POST-MERGE RECONCILIATION (21.10.2026). A stale branch copy of TASKS.md
    // or a bad conflict resolution can drop points main gained; nothing is pushed
    // yet, so this is where the loss is still free to stop. The carrier's ticks are
    // checked too — a red there is printed as a finding, the landing's own loss blocks.
    const verdictAfterMerge = postMergeGate({ preMerge })
    if (verdictAfterMerge.blocked) {
      error = new LandingError(verdictAfterMerge.message, {
        step: 'gate',
        repair: verdictAfterMerge.rolledBack
          ? `nothing was pushed and local main is back on ${preMerge.sha.slice(0, 12)} — bring ${branch} up to date with main WITHOUT deleting those points, then re-run`
          : `nothing was pushed — reset local main to origin/main (git reset --keep origin/main), bring ${branch} up to date WITHOUT deleting those points, then re-run`,
      })
      step('gate', VERDICT.failed, verdictAfterMerge.message)
      throw error
    }
    reportCarrierReconciliation('post-merge')

    // 2. FAST GATE.
    const gateSteps = ['build', 'lint', 'unit', ...(audit.run ? ['audit'] : [])]
    const gateResults = await runGate(gateSteps, gate.mode)
    const red = gateResults.filter((r) => !r.ok)
    if (red.length) {
      for (const r of red) console.error(`\n--- ${r.id} ---\n${r.output}`)
      error = new LandingError('the fast gate is red', {
        step: 'gate',
        repair: `fix ${red.map((r) => r.id).join(', ')}, then re-run — main already carries the merge, so the re-run finds it done and reaches the gate again`,
      })
      step('gate', VERDICT.failed, `${gate.mode}: ${red.map((r) => r.id).join(', ')} red`)
      throw error
    }
    step('gate', VERDICT.ok, `${gate.mode}: ${gateSteps.join(', ')} green${audit.run ? '' : ` (audit skipped — ${audit.reason})`}`)

    // 3+4. TICK AND ARCHIVE MOVE — ONE transition, two files.
    const tasksText = readIf(TASKS)
    const archiveText = readIf(ARCHIVE)
    const moved = tickAndArchive({ tasksText, archiveText, number })

    // The guard that governs the split judges the RESULT before it is written, so
    // the chain can never INTRODUCE a state tasks-archive-guard would block. The
    // before-verdict is taken too: a finding the work order already carried is not
    // this landing's to answer for, and blocking on it would stall every landing
    // behind an unrelated repair.
    const accepted = transitionAccepted({
      before: evaluateTasksArchive({ tasksText, archiveText }),
      after: evaluateTasksArchive({ tasksText: moved.tasks, archiveText: moved.archive }),
      lost: lostPoints({ beforeTasks: tasksText, beforeArchive: archiveText, afterTasks: moved.tasks, afterArchive: moved.archive }),
    })
    if (accepted.preexisting?.length) {
      console.error(
        `land-point: the work order already carries ${accepted.preexisting.length} archive finding(s) ` +
          `this landing did not cause: ${accepted.preexisting.map((f) => f.rule).join(', ')}`,
      )
    }
    if (!accepted.ok) {
      error = new LandingError('the tick would leave a state tasks-archive-guard blocks', {
        step: 'tick',
        repair: accepted.findings.map((f) => `${f.rule}: ${f.detail}`).join('; '),
      })
      step('tick', VERDICT.failed, accepted.findings.map((f) => f.rule).join(', '))
      throw error
    }

    // ARCHIVE FIRST, then the removal. A crash between the two leaves a DUPLICATE
    // (which tasks-archive-guard names, and whose repair is one deletion) rather
    // than a LOST point (which nothing would name at all).
    writeTextAtomic(ARCHIVE, moved.archive)
    writeTextAtomic(TASKS, moved.tasks)
    // Recorded in PLAN order, which is not the write order above: the summary is
    // read by a human against the plan, while the writes are ordered by which
    // half-state is survivable. Both have happened by the time either is reported.
    step('tick', VERDICT.ok, `point ${number} ticked and removed from TASKS.md`)
    step('archive', VERDICT.ok, `${moved.block.split('\n').length} lines moved`)

    // 5. COMMIT THE TICK AND PUSH MAIN. Until this lands, the merge commit exists
    // only locally and the tick only as an uncommitted edit — the one window in
    // which a machine loss loses the point outright, and the reason nothing may
    // be deleted before it. The push runs the pre-push gate, which re-runs the
    // full gate on main; that duplication is the price of not bypassing a guard,
    // and it is what the manual chain paid too.
    try {
      git(['add', '--', 'TASKS.md', 'docs/tasks-archive.md'])
      git(['commit', '-m', tickCommitMessage({ number, model })], { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      error = new LandingError('the tick could not be committed', {
        step: 'push',
        repair: 'commit TASKS.md + docs/tasks-archive.md by hand and push main — the tick is written but NOT durable',
      })
      step('push', VERDICT.failed, childWords(e))
      throw error
    }
    try {
      git(['push', 'origin', 'main'], { stdio: ['ignore', 'pipe', 'pipe'] })
      step('push', VERDICT.ok, 'tick committed, main pushed')
      reportCarrierReconciliation('after push')
      if (batchId) {
        const recorded = recordLandingStage({ repoDir: REPO_ROOT, batchId, stage: 'bookkeeping', evidence: { at: Date.now(), complete: true, commitSha: git(['rev-parse', 'HEAD']) } })
        if (!recorded.ok) throw new Error(`landing journal refused bookkeeping evidence: ${recorded.reason}`)
      }
    } catch (e) {
      error = new LandingError('main could not be pushed', {
        step: 'push',
        // NOT "re-run this command" either (measured 11.09.2026 on point 1065): the tick has
        // already landed, so a re-run dies at the tick step with "not in TASKS.md" — and the two
        // steps AFTER the push never ran, so they are owed by hand.
        repair:
          'git push origin main — the tick IS committed locally, and the feature branch is still intact. '
          + 'Then finish what this chain never reached, BY HAND, because a re-run dies at the tick: the now-card '
          + 'settlement and node scripts/board-publish.mjs, under --batch the landing journal stages, then '
          + 'node scripts/worktree-cleanup.mjs <worktree> and delete the branch locally and on the remote.',
      })
      step('push', VERDICT.failed, childWords(e))
      throw error
    }

    // 6a. SETTLE THE NOW-CARD (point 1091) — before the publish, and OUTSIDE
    // its decision: the tick has just closed this point, so a source still
    // naming it is wrong whether or not THIS landing ships the bytes, and
    // leaving it wrong only moves the publisher's refusal to whoever comes next.
    let settled = { settled: false, reason: '' }
    try {
      settled = settleActiveWork({ number })
    } catch (e) {
      error = new LandingError('the now-card could not be settled before the board publish', {
        step: 'board',
        // The settlement knows WHICH store it was correcting and how far it
        // got, so it carries its own repair; the generic one is only for a
        // failure that never reached that decision.
        repair:
          e?.repair ??
          `node scripts/board-publish.mjs names the source that is still wrong — correct THAT one; ` +
            'the point itself has landed',
      })
      step('board', VERDICT.failed, childWords(e))
      throw error
    }
    const settleNote = settled.settled ? ' (now-card settled first)' : ''

    // 6b. THE CLOSING CARD (point 1308, U6 b) — written before the publish so
    // the page goes out naming this point's closing duties. A failed write
    // changes nothing of today's chain: the publish runs with the derived card,
    // the cleanup runs, and only then is the missing card reported red as the
    // last step, its repair the one manual command.
    const closing = writeClosingCard({ number })
    const closingNote = closing.ok ? `; ${closing.detail}` : ''

    // 6c. BOARD PUBLISH (rider b: skipped when nothing changed). Re-decided here
    // against the state as it now stands on disk: the plan's decision was taken
    // against the same POST-tick work order, but the board file and the recorded
    // publish state may have moved since — a publish is cheap, a stale page is
    // a blocked next turn.
    board = boardDecision(moved.tasks)
    if (board.run) {
      try {
        sh('node', [join('scripts', 'board-publish.mjs')], { stdio: ['ignore', 'pipe', 'pipe'] })
        step('board', VERDICT.ok, `${board.reason}${settleNote}${closingNote}`)
      } catch (e) {
        error = new LandingError('the board publish failed', {
          step: 'board',
          // NOT "re-run this command": the tick has landed, so a re-run dies at
          // the tick step with "not in TASKS.md". The publisher is the repair.
          repair: 'node scripts/board-publish.mjs — the point itself has landed; the board and the branch/worktree '
            + 'cleanup are behind (node scripts/worktree-cleanup.mjs <worktree>, then delete the branch)',
        })
        step('board', VERDICT.failed, childWords(e))
        throw error
      }
    } else {
      step('board', VERDICT.skipped, `${board.reason}${settleNote}${closingNote}`)
    }
    if (batchId) {
      const boardHash = createHash('sha256').update(readIf(BOARD_FILE)).digest('hex')
      const boardRecorded = recordLandingStage({ repoDir: REPO_ROOT, batchId, stage: 'board', evidence: { at: Date.now(), published: true, boardHash } })
      if (!boardRecorded.ok) throw new LandingError(`landing journal refused board evidence: ${boardRecorded.reason}`, { step: 'board' })
      const landed = recordLandingStage({ repoDir: REPO_ROOT, batchId, stage: 'landed', evidence: { at: Date.now(), mergeSha: git(['rev-parse', 'HEAD^']) } })
      if (!landed.ok) throw new LandingError(`landing journal refused terminal evidence: ${landed.reason}`, { step: 'board' })
      const landingMetric = await recordMetricEvent({
        repoDir: REPO_ROOT, batchId, sessionId: landingClaimant.sessionId, fence: landingClaimant.fence, eventId: `landing-${landingId}`,
        event: {
          kind: 'landing', at: landed.transaction.stages.landed.at,
          pointId: landed.transaction.pointId,
          landingId: landed.transaction.landingId,
          startedAt: landed.transaction.stages.candidate.at,
          landedAt: landed.transaction.stages.landed.at,
        },
      })
      if (!landingMetric.ok) throw new LandingError(`landing metric failed: ${landingMetric.reason}`, { step: 'board' })
      const released = releaseLandingLock({ repoDir: REPO_ROOT, batchId, claimant: landingClaimant })
      if (!released.ok) throw new LandingError(`landing completed but its lock remains: ${released.reason}`, { step: 'board' })
    }

    // 7. CLEANUP: worktrees first (a tree holding the branch blocks its deletion),
    // then the local branch, then the remote.
    //
    // THE SELECTION IS TAKEN AGAIN, HERE (point 629). Everything above took
    // minutes, and this is the step that deletes; a decision made before the merge
    // would be acting on what the pool looked like then. Only what is PROVEN to be
    // this point's own DEAD worktree is removed, and what is left standing is said
    // out loud rather than silently skipped.
    cleanup = selectCleanup({ branch, since, mergeTarget: 'HEAD' })
    const problems = []
    const refused = []
    for (const path of cleanup.remove) {
      // AND AGAIN, FOR THIS ONE PATH, NOW. The list above was taken a moment ago,
      // but "a moment" is where the whole failure class lives; a tree locked,
      // written into or replaced since is refused here rather than deleted.
      const again = reproveOne({ path, expected: cleanup.expected[path], since, mergeTarget: 'HEAD' })
      if (!again.ok) {
        refused.push(`  KEPT ${path} — ${again.reason}`)
        continue
      }
      try {
        // The full identity travels INTO the deleting process, which takes git's
        // worktree LOCK and proves it a third time with the tree in its hands.
        sh('node', [join('scripts', 'worktree-cleanup.mjs'), path, '--expect', JSON.stringify(cleanup.expected[path])], {
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      } catch (e) {
        problems.push(`worktree ${path}: ${(e && (e.stderr || e.message)) || e}`.split('\n')[0])
      }
    }
    // A KEPT WORKTREE KEEPS ITS BRANCH, and so does one that could not be removed:
    // git refuses `branch -d` on a branch a worktree has checked out, and a REMOTE
    // deletion that ran while the local one failed would delete the branch the
    // retained tree is standing on — so deleteLandedBranch skips the remote then.
    //
    // AND THE STATE IS READ AGAIN HERE (whole-branch review, finding 6). `cleanup`
    // was taken before the removals ran; a checkout that appeared since — a
    // DETACHED one above all, which reports no branch at all — was invisible to it,
    // and the branch would have gone out from under it. So the worktrees are listed
    // again for this decision, and once more between the local deletion and the
    // remote one, where a live tree can recreate the local branch.
    const atDeletion = selectCleanup({ branch, since, mergeTarget: 'HEAD' })
    const branchBlocked = branchDeletionBlocker({
      selection: atDeletion,
      refused: refused.length,
      failed: problems.length,
    })
    const branchResult = deleteLandedBranch({
      branch,
      blocked: branchBlocked,
      recheck: () =>
        branchDeletionBlocker({
          selection: selectCleanup({ branch, since, mergeTarget: 'HEAD' }),
          recreated: localBranchExists(branch),
        }),
    })
    problems.push(...branchResult.problems)
    if (refused.length) {
      console.log('land-point: the cleanup refused these at the moment of deletion — they changed under it:')
      for (const line of refused) console.log(line)
    }
    if (branchResult.note) console.log(`land-point: ${branchResult.note}`)
    // THE SHA THE BRANCH STOOD ON, PRINTED. The one case no git primitive can see
    // is a worktree DETACHED on that commit, and what it loses is the NAME — so the
    // name is one command away for as long as this line is in the log.
    if (branchResult.local === 'ok' && branchResult.sha) {
      console.log(`land-point: deleted branch ${branch} (was ${branchResult.sha}) — restore it with: git branch ${branch} ${branchResult.sha}`)
    }
    // The kept TREES come from the selection the removals ran against; the branch
    // line carries the blocker taken at the deletion, so the reason printed is the
    // one that actually decided and it is never printed twice.
    for (const line of formatCleanupNotes({ ...cleanup, branch: { delete: !branchBlocked, reason: branchBlocked } })) {
      console.log(line)
    }
    if (problems.length) {
      // The point IS on main, ticked and archived, yet the step is reported FAILED:
      // debris is reported loudly, because `branch-hygiene-guard` is the backstop
      // and a silent leftover is what filled the repository on 28.07.2026.
      step('cleanup', VERDICT.failed, problems.join(' | '))
      error = new LandingError('the point landed, but its branch/worktree could not be removed', {
        step: 'cleanup',
        repair: branchRepairHint(branch),
      })
      throw error
    }
    const kept = cleanup.reported.length + refused.length
    step(
      'cleanup',
      VERDICT.ok,
      `${branchBlocked ? 'branch KEPT' : branchResult.remote === 'ok' ? 'branch' : 'branch (remote KEPT)'}${
        cleanup.remove.length - refused.length > 0 ? ` + ${cleanup.remove.length - refused.length} worktree(s)` : ''
      }${kept ? `, ${kept} kept on purpose` : ''}`,
    )
    // 8. THE BOARD AUDIT (point 1308, U8) — the tick moved HEAD, so the landing
    // records the review of the board it published. Last, so a refusal costs
    // nothing of today's chain.
    const attested = attestLandedBoard()
    if (attested.ok) step('synced', VERDICT.ok, attested.detail)
    else step('synced', VERDICT.failed, attested.detail)
    if (!closing.ok || !attested.ok) {
      if (!closing.ok) step('closing', VERDICT.failed, closing.detail)
      error = new LandingError('the point landed and was cleaned up, but the board bookkeeping is behind', {
        step: closing.ok ? 'synced' : 'closing',
        // The card written by hand publishes the board again (board.mjs does), so
        // the review recorded above covers the old board: attest after it too.
        repair: closing.ok ? SYNCED_COMMAND : `${closingCardCommand(number)}, then ${SYNCED_COMMAND}`,
      })
      throw error
    }
  } catch (e) {
    if (!(e instanceof LandingError)) {
      error = new LandingError(`${(e && e.message) || e}`, { step: 'unknown' })
      results = [...results, { id: 'unknown', verdict: VERDICT.failed, detail: error.message }]
    }
  }

  const full = markNotReached({ plan, results })
  console.log(formatLandingVerdict({ number, branch, results: full, error }).join('\n'))
  if (error) console.error(`\nland-point: ${error.message}`)
  // WHAT IT DID AND DID NOT DO, stated so the reader never has to assume. The
  // first version of this epilogue listed only the picture verify and the
  // boundary, which read as "everything else is handled" while the tick was in
  // fact left uncommitted — the omission was the bug's cover.
  console.log(
    (error
      ? '\nDONE BY THIS COMMAND: only the steps marked OK above.\n'
      : '\nDONE BY THIS COMMAND: the merge, the gate, the tick, the archive move, the tick\n' +
        'COMMIT and the push of main, the now-card settlement, the closing card, the board\n' +
        'publish, the branch/worktree cleanup and the board audit (--synced at the tick).\n') +
      'NOT DONE: the picture verification on both backends (it belongs BEFORE the merge,\n' +
      'on the branch), and the point boundary — two-phase (point 675):\n' +
      `  node scripts/batch-boundary.mjs --prepare ${number}   (then its bookkeeping)\n` +
      `  node scripts/batch-boundary.mjs --commit ${number}    (the LAST repository action)\n` +
      'and end the session.',
  )
  return landingExit(full)
}

if (isMainModule(import.meta.url)) {
  main(process.argv).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`land-point: ${(e && e.stack) || e}`)
      process.exit(1)
    },
  )
}
