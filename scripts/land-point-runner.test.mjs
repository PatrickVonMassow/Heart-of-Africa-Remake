// IS THE GATE RUNNER ACTUALLY ASYNCHRONOUS? (point 594, rider c)
//
// This one case exists because everything around it was already green while the
// feature did not work. `gateConcurrency` decided "parallel", the summary printed
// "parallel", `runSteps` scheduled with `Promise.all` — and the gate ran strictly
// one step after the other, because the runner underneath wrapped a SYNCHRONOUS
// `execFileSync` in a `new Promise(...)` executor. The executor body runs the
// moment the promise is constructed, so `map` over it completes each command
// before the next promise exists.
//
// No decision test can catch that, and neither can a scheduler test with a fake
// runner: the defect lives in the runner, and the only property that separates a
// real async runner from a synchronous one is that IT RETURNS BEFORE THE CHILD
// EXITS. So that is what is measured, against a child slow enough that a
// synchronous implementation could not possibly beat the bar.
//
// The margins are deliberately wide (a 400 ms child, a 150 ms bar). Load can only
// make the CHILD slower, which widens the gap rather than narrowing it — the
// failure mode of this test is a machine so loaded that spawning a process takes
// 150 ms, which is not a state any gate verdict would survive anyway.
//
// The second half of this file measures the OTHER property no decision test can
// reach: does the cleanup's evidence gathering read a real git checkout the way
// `land-cleanup-core.mjs` assumes — the lock line, the dirtiness, and above all
// WITHOUT its own look becoming the evidence (point 629).
import { execFile, execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { delimiter, join, resolve } from 'node:path'
import { afterAll, describe, it, expect } from 'vitest'
import {
  carryRunRecords,
  cleanupEvidence,
  deleteLandedBranch,
  listWorktrees,
  localBranchExists,
  midOperationIn,
  reproveOne,
  runCommand,
  selectCleanup,
  settleActiveWork,
  resolveMergeTip,
} from './land-point.mjs'
import { childWords, LEDGER_TICK_DIAGNOSTIC, tickAndArchive } from './land-point-core.mjs'
import { MAIN } from './model-lanes.mjs'
import { toClosingWork, toDone } from './board-core.mjs'
import { openStateStore } from './batch-state.mjs'
import { acquireLandingLock, readLanding, recordLandingStage } from './batch-landing-journal.mjs'
import { gatherActiveWorkSource } from './active-work-source.mjs'
import { DISPOSITION, branchDeletionBlocker, judgeCleanupTarget } from './land-cleanup-core.mjs'

// Root ignores permission bits (cloud clones run as root), so a chmod cannot
// make the real read or write path fail in-process; those cases skip there.
const permissionBitsIgnored = process.getuid?.() === 0

/** A child that takes a measurable, deterministic amount of time. */
const slowChild = (ms) => ({ cmd: process.execPath, args: ['-e', `setTimeout(() => {}, ${ms})`], id: 'slow' })

describe('the gate runner', () => {
  it('RETURNS before the child exits — the property execFileSync cannot have', async () => {
    const started = Date.now()
    const pending = runCommand(slowChild(400))
    const returnedAfter = Date.now() - started
    expect(returnedAfter).toBeLessThan(150)

    const result = await pending
    expect(Date.now() - started).toBeGreaterThanOrEqual(350)
    expect(result).toMatchObject({ id: 'slow', ok: true })
  })

  it('overlaps two children instead of adding their durations', async () => {
    const started = Date.now()
    const both = await Promise.all([runCommand(slowChild(400)), runCommand(slowChild(400))])
    const elapsed = Date.now() - started
    expect(both.every((r) => r.ok)).toBe(true)
    // Serial would be >= 800 ms; concurrent is one child plus spawn overhead.
    expect(elapsed).toBeLessThan(700)
  })

  it('reports a failing command instead of throwing, and keeps its last output', async () => {
    const r = await runCommand({
      cmd: process.execPath,
      args: ['-e', 'console.error("boom"); process.exit(3)'],
      id: 'lint',
    })
    expect(r).toMatchObject({ id: 'lint', ok: false })
    expect(r.output).toContain('boom')
  })

  it('reports a command that does not exist rather than crashing the chain', async () => {
    const r = await runCommand({ cmd: 'definitely-not-a-real-binary-594', args: [], id: 'build' })
    expect(r.ok).toBe(false)
  })

  it('truncates a chatty failure to its last lines', async () => {
    const r = await runCommand({
      cmd: process.execPath,
      args: ['-e', 'for (let i = 0; i < 200; i++) console.log("line " + i); process.exitCode = 1'],
      id: 'unit',
      maxOutputLines: 5,
    })
    expect(r.ok).toBe(false)
    expect(r.output.split('\n').length).toBeLessThanOrEqual(5)
    expect(r.output).toContain('line 199')
  })
})

// ---------------------------------------------------------------------------
// A THROWAWAY REPOSITORY, because this is the half that touches the filesystem.
const roots = []
const git = (args, cwd) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })

/** A repo with `main`, a landed branch and two agent worktrees on it. */
function scene() {
  const root = mkdtempSync(join(tmpdir(), 'land-cleanup-'))
  roots.push(root)
  git(['init', '--initial-branch=main', '-q', '.'], root)
  git(['config', 'user.email', 't@example.com'], root)
  git(['config', 'user.name', 'T'], root)
  writeFileSync(join(root, 'a.txt'), 'a\n')
  git(['add', '.'], root)
  git(['commit', '-q', '-m', 'first'], root)
  mkdirSync(join(root, '.claude', 'worktrees'), { recursive: true })
  const own = join(root, '.claude', 'worktrees', 'agent-own')
  const other = join(root, '.claude', 'worktrees', 'agent-other')
  git(['worktree', 'add', '-q', '-b', 'feat/608-x', own], root)
  git(['worktree', 'add', '-q', '-b', 'feat/590-y', other], root)
  return { root, own, other }
}

afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true })
})


/** The landing's own question, asked the way `main()` asks it after the merge. */
const select = (root, over = {}) =>
  selectCleanup({ branch: 'feat/608-x', since: Date.now(), mergeTarget: 'main', cwd: root, mainRoot: root, ...over })

describe('the cleanup evidence, against a real checkout', () => {
  it("reads git's lock line, and the pure rule then keeps that worktree", () => {
    const { root, own } = scene()
    git(['worktree', 'lock', '--reason', 'claude agent agent-own (pid 999999 start 1)', own], root)
    const listed = listWorktrees({ cwd: root }).find((w) => w.path === own)
    expect(listed.locked).toContain('claude agent agent-own')

    const sel = select(root)
    expect(sel.remove).toEqual([])
    expect(sel.reported.map((r) => r.disposition)).toContain(DISPOSITION.live)
    expect(sel.branch.delete).toBe(false)
  })

  it("removes the landed point's own quiet worktree — and NEVER the other agent's", () => {
    const { root, own, other } = scene()
    // The other agent is mid-work: an uncommitted file, exactly what was lost.
    writeFileSync(join(other, 'in-progress.txt'), 'not committed yet\n')
    const sel = select(root)
    expect(sel.remove).toEqual([own])
    expect(sel.remove).not.toContain(other)
    // The expectation carries a real identity, read off the real tree.
    expect(sel.expected[own]).toMatchObject({ branch: 'feat/608-x' })
    expect(sel.expected[own].head).toMatch(/^[0-9a-f]{40}$/)
    expect(sel.expected[own].gitLink).toContain('.git/worktrees/agent-own')
    expect(sel.expected[own].gitMtime).toBeGreaterThan(0)
  })

  it('sees uncommitted work in the landed tree itself and keeps it', () => {
    const { root, own } = scene()
    writeFileSync(join(own, 'unpushed.txt'), 'work\n')
    const sel = select(root)
    expect(sel.remove).toEqual([])
    expect(sel.reported[0].reason).toMatch(/uncommitted/)
    expect(sel.branch.delete).toBe(false)
    expect(own).toBeTruthy()
  })

  it('keeps a tree holding a commit the landing did not take', () => {
    const { root, own } = scene()
    writeFileSync(join(own, 'more.txt'), 'more\n')
    git(['add', '.'], own)
    git(['commit', '-q', '-m', 'work the landing has not merged'], own)
    const sel = select(root)
    expect(sel.remove).toEqual([])
    expect(sel.reported[0].reason).toMatch(/not contained in what was merged/)
  })

  it('lets an idle baseline checkout pass, and keeps the branch while a no-commit cherry-pick is stopped in it', () => {
    const { root, own } = scene()
    const first = git(['rev-parse', 'HEAD'], root).trim()
    // Two commits on a side branch, both touching a.txt, and a main commit that conflicts with them.
    git(['checkout', '-q', '-b', 'side'], root)
    for (const v of ['b', 'c']) {
      writeFileSync(join(root, 'a.txt'), `${v}\n`)
      git(['commit', '-q', '-am', v], root)
    }
    git(['checkout', '-q', 'main'], root)
    const baseline = join(root, 'local', 'verify-baseline', first.slice(0, 12))
    git(['worktree', 'add', '-q', '--detach', baseline, first], root)
    expect(select(root).branch.delete).toBe(true)

    // `side` (b -> c) onto a.txt = 'a' conflicts at once; no commit happens,
    // so HEAD stays exactly on the sha the name records.
    const conflicted = (picks) => {
      try {
        git(['cherry-pick', '--no-commit', ...picks], baseline)
      } catch (e) {
        expect(String(e.stderr)).toMatch(/conflict/i)
        expect(git(['status', '--porcelain'], baseline)).toMatch(/^UU a\.txt/m)
        expect(git(['rev-parse', 'HEAD'], baseline).trim()).toBe(first)
        return
      }
      throw new Error('the replay did not stop on a conflict')
    }
    conflicted(['side'])
    expect(select(root).branch.delete).toBe(false)
    git(['reset', '-q', '--hard'], baseline)
    git(['cherry-pick', '--quit'], baseline)
    expect(select(root).branch.delete).toBe(true)
    conflicted(['side', 'side~1'])
    const linked = cleanupEvidence([{ path: baseline, branch: '', head: first }], {
      branch: 'feat/608-x',
      mainRoot: root,
      mergeTarget: 'main',
      cwd: root,
    })[baseline]
    expect(existsSync(join(linked.linkedTo, 'sequencer'))).toBe(true)
    expect(existsSync(join(linked.linkedTo, 'CHERRY_PICK_HEAD'))).toBe(false)
    expect(linked.midOperation).toBe(true)
    expect(select(root).branch.delete).toBe(false)
    expect(own).toBeTruthy()
  })

  it('keeps a directory in the isolation folder that git never registered', () => {
    const { root } = scene()
    // A stray checkout at an agent-shaped path: git lists nothing there, so the
    // landing never selects it — and if it ever did, the record check refuses it.
    const stray = join(root, '.claude', 'worktrees', 'agent-stray')
    mkdirSync(stray, { recursive: true })
    writeFileSync(join(stray, 'x.txt'), 'x\n')
    const ev = cleanupEvidence([{ path: stray, branch: 'feat/608-x', head: '' }], {
      branch: 'feat/608-x',
      mainRoot: root,
      mergeTarget: 'main',
      cwd: root,
    })
    expect(ev[stray].linkedTo).toBeNull()
    expect(select(root).remove).not.toContain(stray)
  })

  it('probes only the plausible candidates, never every checkout in the repository', () => {
    const { root, other } = scene()
    const ev = cleanupEvidence(listWorktrees({ cwd: root }), { branch: 'feat/608-x', mainRoot: root, cwd: root })
    expect(ev[root]).toBeUndefined() // the main checkout is never a candidate
    expect(ev[other]).toBeDefined() // an agent tree is, so it can be judged and named
  })
})

describe('the probe must not become its own evidence', () => {
  it('a SECOND pass still reads the tree as quiet — remove --no-optional-locks and this fails', async () => {
    // THE CLAIM, AND WHY IT TAKES TWO PASSES. `worktreeActiveAt` dates the git
    // metadata, `index` included; a plain `git status` REFRESHES that index and
    // moves its mtime. One pass cannot see it — the freshness is read before the
    // status runs — so the first version of this case would have passed with the
    // flag removed (review finding 7). Production takes the selection at least
    // twice, and it is the SECOND pass that inherits the damage: the first pass's
    // status would have stamped the index, and every tree would then read as
    // "written after the landing began" and never be cleaned up again.
    const { root, own } = scene()
    // Make the index racily stale, which is what provokes the refresh: rewrite a
    // tracked file with identical content so its stat info no longer matches.
    await new Promise((r) => setTimeout(r, 1100))
    writeFileSync(join(own, 'a.txt'), 'a\n')

    // `since` is taken from the FILESYSTEM, not from the clock: a file's mtime
    // carries sub-millisecond precision while `Date.now()` truncates to whole
    // milliseconds, so a wall-clock baseline can land BEFORE the write that
    // precedes it and fail this case for a reason it is not testing. The index
    // rewrite this case is actually about happens later still, during the first
    // pass, so nothing about the discrimination is weakened.
    const since = Math.max(Date.now(), statSync(join(own, 'a.txt')).mtimeMs)
    const trees = listWorktrees({ cwd: root })
    const probe = () => cleanupEvidence(trees, { branch: 'feat/608-x', mainRoot: root, mergeTarget: 'main', cwd: root })
    const first = probe()
    const second = probe()

    // MEASURED against both spellings (11.08.2026): with the flag the index mtime
    // does not move and both passes answer the same instant; without it the first
    // pass's status rewrites the index and the second reads a time AFTER the
    // landing began. Both assertions below go red on its removal.
    expect(second[own].activeAt).toBeTypeOf('number')
    expect(second[own].activeAt).toBeLessThanOrEqual(since)
    expect(second[own].activeAt).toBe(first[own].activeAt)
  })

  it('keeps a tree holding uncommitted work, against a real repository', () => {
    // The property that matters: uncommitted work is the one state nothing can
    // rescue, so a tree holding it is never removed. `land-cleanup-core` pins the
    // pure rule; this asks a REAL git the same question.
    //
    // IT USED TO ASK A DIFFERENT ONE, AND THAT IS WHY IT BROKE. The case rewrote a
    // tracked file with IDENTICAL content and asserted the tree was kept, on the
    // premise that the file is then "stat-dirty" and reported as modified. It is
    // not: git compares the CONTENT once the stat differs and reports the file
    // clean — `--no-optional-locks` only stops it writing the refreshed index back.
    // The case passed here and failed on the CI runner (11.08.2026, runs
    // 31517313867 and 31518095810), and forcing the mtime did not save it, because
    // the premise was wrong rather than the timing. So it now writes DIFFERENT
    // content, which is genuinely uncommitted work, and asserts the precondition
    // rather than trusting it.
    const { root, own } = scene()
    writeFileSync(join(own, 'a.txt'), 'work that was never committed\n')
    expect(git(['status', '--porcelain'], own).trim()).not.toBe('')

    const sel = select(root)
    expect(sel.remove).not.toContain(own)
  })
})

describe('the branch deletion is a SEQUENCE, not two independent commands', () => {
  const SHA = '1234567890abcdef1234567890abcdef12345678'
  /** A git that records every call, answers rev-parse, and fails what it is told to. */
  const recorder = (failing = [], { sha = SHA, error = 'git said no' } = {}) => {
    const calls = []
    const run = (args) => {
      calls.push(args.join(' '))
      if (failing.some((f) => args.join(' ').includes(f))) throw new Error(error)
      return args[0] === 'rev-parse' ? sha : ''
    }
    return { calls, run }
  }

  it('NEVER deletes the remote when the local deletion failed', () => {
    // Second review, finding 3. The local `branch -d` fails precisely BECAUSE a
    // worktree still has the branch checked out — and the remote deletion used to
    // run anyway, taking the branch out from under the tree that was kept.
    const { calls, run } = recorder(['branch -d'])
    const r = deleteLandedBranch({ branch: 'feat/608-x', git: run })
    expect(r).toMatchObject({ local: 'failed', remote: 'skipped' })
    expect(calls.some((c) => c.includes('push origin'))).toBe(false)
    expect(r.problems.join('\n')).toMatch(/remote branch: NOT deleted/)
  })

  it('deletes the remote only after the local one succeeded, under a LEASE on the merged sha', () => {
    // Sixth review, finding 3: a plain `--delete` is unconditional, so anything
    // pushed to the branch between the snapshot and the command was deleted with
    // it. `--force-with-lease=<ref>:<sha>` makes the deletion a compare-and-swap at
    // the server — measured against a throwaway remote: a stale lease is rejected
    // and the branch survives.
    const { calls, run } = recorder()
    expect(deleteLandedBranch({ branch: 'feat/608-x', git: run })).toMatchObject({ local: 'ok', remote: 'ok', sha: SHA })
    expect(calls).toEqual([
      'rev-parse --verify --quiet refs/heads/feat/608-x',
      'branch -d feat/608-x',
      `push origin --force-with-lease=refs/heads/feat/608-x:${SHA} --delete feat/608-x`,
    ])
    // The sha is READ BEFORE the local deletion — afterwards the ref is gone and no
    // lease could be formed at all.
    expect(calls.indexOf('rev-parse --verify --quiet refs/heads/feat/608-x')).toBeLessThan(calls.indexOf('branch -d feat/608-x'))
  })

  it('keeps both refs when the local branch tip could not be read', () => {
    const { calls, run } = recorder([], { sha: '' })
    const r = deleteLandedBranch({ branch: 'feat/608-x', git: run })
    expect(r).toMatchObject({ local: 'failed', remote: 'skipped' })
    expect(calls).toEqual(['rev-parse --verify --quiet refs/heads/feat/608-x'])
  })

  it('names a REJECTED lease for what it is — somebody pushed to that branch', () => {
    const { run } = recorder(['push origin'], { error: '! [rejected] (delete) -> feat/608-x (stale info)' })
    const r = deleteLandedBranch({ branch: 'feat/608-x', git: run })
    expect(r).toMatchObject({ local: 'ok', remote: 'failed' })
    expect(r.problems.join('\n')).toMatch(/has moved off 12345678 since the landing merged it/)
    expect(r.problems.join('\n')).toMatch(/left standing on purpose/)
  })

  it('reports a remote failure without pretending the local one failed too', () => {
    const { run } = recorder(['push origin'])
    const r = deleteLandedBranch({ branch: 'feat/608-x', git: run })
    expect(r).toMatchObject({ local: 'ok', remote: 'failed' })
    expect(r.problems).toHaveLength(1)
  })

  it('touches neither when the branch is blocked', () => {
    const { calls, run } = recorder()
    const r = deleteLandedBranch({ branch: 'feat/608-x', blocked: 'a worktree was kept', git: run })
    expect(r).toMatchObject({ local: 'skipped', remote: 'skipped', problems: [] })
    expect(calls).toEqual([])
  })

  it('SKIPS the remote when the state changed between the two commands', () => {
    // Whole-branch review, finding 6: the two deletions are two commands, and a
    // live tree that recreates the local branch after `branch -d` — or one that
    // appears in that instant — would keep its local branch and lose its remote.
    const { calls, run } = recorder()
    const r = deleteLandedBranch({
      branch: 'feat/608-x',
      git: run,
      recheck: () => 'the local branch exists again',
    })
    expect(r).toMatchObject({ local: 'ok', remote: 'skipped', problems: [] })
    expect(r.note).toMatch(/remote branch feat\/608-x was NOT deleted/)
    expect(calls).toEqual(['rev-parse --verify --quiet refs/heads/feat/608-x', 'branch -d feat/608-x'])
  })

  it('a recheck that THROWS blocks the remote too — an unanswerable question is not permission', () => {
    const { calls, run } = recorder()
    const r = deleteLandedBranch({
      branch: 'feat/608-x',
      git: run,
      recheck: () => {
        throw new Error('git is unreachable')
      },
    })
    expect(r).toMatchObject({ local: 'ok', remote: 'skipped' })
    expect(r.note).toMatch(/could not be re-read/)
    expect(calls).toEqual(['rev-parse --verify --quiet refs/heads/feat/608-x', 'branch -d feat/608-x'])
  })

  it('runs the recheck AFTER the local deletion and before the remote one, and deletes when it is clear', () => {
    const { calls, run } = recorder()
    const r = deleteLandedBranch({
      branch: 'feat/608-x',
      git: run,
      recheck: () => {
        calls.push('recheck')
        return ''
      },
    })
    expect(r).toMatchObject({ local: 'ok', remote: 'ok' })
    expect(calls).toEqual([
      'rev-parse --verify --quiet refs/heads/feat/608-x',
      'branch -d feat/608-x',
      'recheck',
      `push origin --force-with-lease=refs/heads/feat/608-x:${SHA} --delete feat/608-x`,
    ])
  })

  it('never asks the recheck when the deletion was blocked outright', () => {
    let asked = false
    const { run } = recorder()
    deleteLandedBranch({
      branch: 'feat/608-x',
      blocked: 'a worktree was kept',
      git: run,
      recheck: () => {
        asked = true
        return ''
      },
    })
    expect(asked).toBe(false)
  })
})

// THE CAPABILITY THE REMOTE DELETION NOW RESTS ON, measured rather than assumed:
// git's `--force-with-lease` makes a DELETION a compare-and-swap at the server. If
// a future git ever stopped honouring it on a delete, this fails here rather than
// silently taking a branch somebody pushed to (sixth review, finding 3).
describe('the remote deletion is a compare-and-swap, against a real remote', () => {
  /** A repo whose landed branch is merged into main and pushed to a bare remote. */
  function remoteScene() {
    const root = mkdtempSync(join(tmpdir(), 'land-remote-'))
    roots.push(root)
    const remote = join(root, 'remote.git')
    const work = join(root, 'work')
    git(['init', '-q', '--bare', remote], root)
    git(['init', '-q', '--initial-branch=main', 'work'], root)
    git(['config', 'user.email', 't@example.com'], work)
    git(['config', 'user.name', 'T'], work)
    writeFileSync(join(work, 'a.txt'), 'a\n')
    git(['add', '.'], work)
    git(['commit', '-q', '-m', 'first'], work)
    git(['remote', 'add', 'origin', remote], work)
    git(['checkout', '-q', '-b', 'feat/608-x'], work)
    writeFileSync(join(work, 'b.txt'), 'b\n')
    git(['add', '.'], work)
    git(['commit', '-q', '-m', 'the point'], work)
    git(['push', '-q', 'origin', 'feat/608-x'], work)
    git(['checkout', '-q', 'main'], work)
    git(['merge', '-q', '--no-ff', '-m', 'land it', 'feat/608-x'], work)
    const run = (args) => git(args, work)
    const remoteHeads = () => git(['for-each-ref', '--format=%(refname)', 'refs/heads'], remote)
    return { root, work, remote, run, remoteHeads }
  }

  it('deletes the remote branch when the lease still names what was merged', () => {
    const { run, remoteHeads } = remoteScene()
    const r = deleteLandedBranch({ branch: 'feat/608-x', git: run })
    expect(r).toMatchObject({ local: 'ok', remote: 'ok' })
    expect(r.sha).toMatch(/^[0-9a-f]{40}$/)
    expect(remoteHeads()).not.toContain('feat/608-x')
  })

  it('REFUSES to delete a remote branch somebody pushed to since the landing merged it', () => {
    const { work, run, remoteHeads } = remoteScene()
    // An agent commits and pushes to its branch after the landing took its snapshot.
    git(['checkout', '-q', '-b', 'late'], work)
    writeFileSync(join(work, 'c.txt'), 'work the landing never took\n')
    git(['add', '.'], work)
    git(['commit', '-q', '-m', 'pushed after the merge'], work)
    git(['push', '-q', '--force', 'origin', 'late:feat/608-x'], work)
    git(['checkout', '-q', 'main'], work)

    const r = deleteLandedBranch({ branch: 'feat/608-x', git: run })
    expect(r).toMatchObject({ local: 'ok', remote: 'failed' })
    expect(r.problems.join('\n')).toMatch(/has moved off/)
    // The branch — and the commit only it points at — is STILL on the remote.
    expect(remoteHeads()).toContain('feat/608-x')
  })

  it('retries the remote deletion after the local branch is gone, requiring the remote tip on origin/main', () => {
    const { run, remoteHeads } = remoteScene()
    const branch = 'feat/608-x'
    const remoteSha = run(['rev-parse', branch]).trim()
    run(['push', '-q', 'origin', 'main'])
    run(['branch', '-d', branch])
    const confirmedMain = run(['rev-parse', 'origin/main']).trim()
    const unmerged = deleteLandedBranch({ branch, confirmedMain: run(['rev-parse', 'HEAD^']).trim(), remoteSha, git: run })
    expect(unmerged).toMatchObject({ local: 'skipped', remote: 'skipped' })
    expect(unmerged.note).toMatch(/not proven to be on origin\/main/)
    expect(remoteHeads()).toContain(branch)
    expect(deleteLandedBranch({ branch, confirmedMain, remoteSha, git: run }))
      .toMatchObject({ local: 'skipped', remote: 'ok' })
    expect(remoteHeads()).not.toContain(branch)
  })
})

describe('the branch blocker is read at the moment of deletion, not from the plan', () => {
  it('a worktree that appears AFTER the selection blocks BOTH branch deletions', () => {
    // The plan is taken minutes before the deletion. A checkout that appears in
    // between — DETACHED above all, which reports no branch at all — was invisible
    // to it, and the branch went out from under it.
    const { root, own } = scene()
    const planned = select(root)
    expect(branchDeletionBlocker({ selection: planned })).toBe('')

    // A manual checkout appears, detached on the landed branch's commit.
    const late = join(root, 'local', 'rebasing')
    mkdirSync(join(root, 'local'), { recursive: true })
    git(['worktree', 'add', '-q', '--detach', late, 'feat/608-x'], root)

    const now = select(root)
    expect(branchDeletionBlocker({ selection: now })).toMatch(/rebasing/)
    // …while the landed point's OWN dead tree is still removable: the branch is
    // what is kept, not the cleanup.
    expect(now.remove).toEqual([own])
  })

  it('reads the local branch back, and an unanswerable question reads as PRESENT', () => {
    const { root } = scene()
    expect(localBranchExists('feat/608-x', { cwd: root })).toBe(true)
    expect(localBranchExists('feat/there-is-no-such-branch', { cwd: root })).toBe(false)
    // Not a repository at all: git fails with something other than exit 1, and the
    // answer is "present", which BLOCKS the remote deletion.
    expect(localBranchExists('feat/608-x', { cwd: tmpdir() })).toBe(true)
  })
})

describe('existence is a tri-state, because absence licenses a removal', () => {
  it('a path that is genuinely absent reads as absent', () => {
    const { root } = scene()
    const gone = join(root, '.claude', 'worktrees', 'agent-never-existed')
    const ev = cleanupEvidence([{ path: gone, branch: 'feat/608-x', head: '' }], {
      branch: 'feat/608-x',
      mainRoot: root,
      mergeTarget: 'main',
      cwd: root,
    })
    expect(ev[gone].exists).toBe(false)
  })

  it('a stat that FAILS for any other reason is not absence — and the tree is kept', () => {
    // Second review, finding 4: `existsSync` cannot tell "not there" from "could
    // not look", and `exists: false` is the one verdict that skips every other
    // proof. A path UNDER a regular file makes the stat fail with ENOTDIR, which
    // IS absence; a permission failure is not, and that is what this pins through
    // the pure rule: only a proven `false` reaches `remove`.
    expect(judgeCleanupTarget({
      worktree: { path: `${'/repo'}/.claude/worktrees/agent-a`, branch: 'feat/1-x' },
      branch: 'feat/1-x',
      mainRoot: '/repo',
      evidence: { exists: null },
      since: Date.now(),
    })).toMatchObject({ disposition: 'unproven' })
  })
})

describe('the re-proof at the moment of deletion', () => {
  it('passes for the tree that was selected', () => {
    const { root, own } = scene()
    const r = reproveOne({
      path: own,
      expected: { branch: 'feat/608-x' },
      since: Date.now(),
      mergeTarget: 'main',
      cwd: root,
      mainRoot: root,
    })
    expect(r.ok).toBe(true)
  })

  it('refuses once the tree is locked after the selection was taken', () => {
    const { root, own } = scene()
    git(['worktree', 'lock', '--reason', 'claude agent agent-own (pid 999999 start 1)', own], root)
    const r = reproveOne({
      path: own,
      expected: { branch: 'feat/608-x' },
      since: Date.now(),
      mergeTarget: 'main',
      cwd: root,
      mainRoot: root,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/git-locked/)
  })

  it('refuses a path git no longer lists', () => {
    const { root } = scene()
    const r = reproveOne({
      path: join(root, '.claude', 'worktrees', 'agent-vanished'),
      expected: { branch: 'feat/608-x' },
      since: Date.now(),
      mergeTarget: 'main',
      cwd: root,
      mainRoot: root,
    })
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/no longer lists/)
  })
})

// THE LANDING STOPPED ONE STEP BEFORE ITS OWN CLEANUP (point 1091).
//
// Measured landing point 1088 on 10.09.2026: the tick closed the point, the
// board publish then read an active-work source that STILL named it, the
// publisher refused — and the verdict line said "FAIL board publish the board"
// with nothing after it, so the operator had to re-run the publisher by hand to
// learn why. Both halves are measured here against the real thing: the
// publisher's OWN source function decides whether the state is renderable, and
// a REAL failing child produces the error whose words the verdict must carry.
describe('the board step names what stopped it', () => {
  it("carries a child's refusal even when the child wrote it on STDOUT", () => {
    let caught = null
    try {
      execFileSync(process.execPath, ['-e', 'console.log("board-publish REFUSED — no now-section."); process.exit(1)'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (e) {
      caught = e
    }
    expect(caught).not.toBeNull()
    expect(childWords(caught)).toBe('board-publish REFUSED — no now-section.')
  })

  it('is not silenced by the trailing newline every well-behaved stream ends with', () => {
    let caught = null
    try {
      execFileSync(process.execPath, ['-e', 'console.error("fatal: it broke"); process.exit(1)'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (e) {
      caught = e
    }
    // The old line was `String(e.stderr).split('\n').slice(-1)[0]` — the empty
    // string after the final newline, which is exactly what the operator saw.
    expect(String(caught.stderr).split('\n').slice(-1)[0]).toBe('')
    expect(childWords(caught)).toBe('fatal: it broke')
  })

  it('falls back to the error itself when the child said nothing at all', () => {
    expect(childWords({ message: 'spawn ENOENT', stderr: '', stdout: '' })).toBe('spawn ENOENT')
    expect(childWords(null)).toMatch(/no output/)
  })
})

describe('the landing settles the now-card before it publishes', () => {
  const TASKS_AFTER_TICK = '- [x] 1088. done.\n- [ ] 1091. still open.\n'
  const settleScene = () => {
    const root = mkdtempSync(join(tmpdir(), 'land-settle-'))
    roots.push(root)
    return {
      dir: root,
      focusPath: join(root, 'current-focus.json'),
      declarationPath: join(root, 'in-flight.json'),
    }
  }

  it('REPRODUCES the refusal: the focus still names the point the tick just closed', () => {
    const { focusPath, declarationPath } = settleScene()
    writeFileSync(focusPath, JSON.stringify({ point: 1088, note: 'point 1088: current work' }))
    const before = gatherActiveWorkSource({ tasksText: TASKS_AFTER_TICK, declarationPath, focusPath })
    expect(before.ok).toBe(false)
    expect(before.errors.join('; ')).toMatch(/the owner focus names point 1088, which is not open/)
  })

  it('leaves a source the publisher can render — and says which store it corrected', () => {
    const { focusPath, declarationPath } = settleScene()
    writeFileSync(focusPath, JSON.stringify({ point: 1088, note: 'point 1088: current work' }))
    const notes = []
    const result = settleActiveWork({
      number: 1088,
      focusPath,
      declarationPath,
      // Stand in for `focus.mjs set -`, which owns the real record; the file it
      // would write is written here so the publisher's source can be read back.
      setFocus: (note) => {
        notes.push(note)
        writeFileSync(focusPath, JSON.stringify({ point: null, note }))
      },
    })
    expect(result.settled).toBe(true)
    expect(result.focusNames).toBe(true)
    expect(result.reason).toMatch(/the owner focus still names 1088/)
    expect(notes).toEqual(['point 1088: completed'])
    expect(gatherActiveWorkSource({ tasksText: TASKS_AFTER_TICK, declarationPath, focusPath }).ok).toBe(true)
  })

  it("drops the closed point's in-flight evidence too, keeping every other strand", () => {
    const { focusPath, declarationPath } = settleScene()
    writeFileSync(focusPath, JSON.stringify({ point: 1091, note: 'point 1091: current work' }))
    writeFileSync(
      declarationPath,
      JSON.stringify({
        focusPoint: 1091,
        evidence: [
          { point: 1088, phase: 'authoring', ref: 'feat/1088-x' },
          { point: 1091, phase: 'authoring', ref: 'feat/1091-y' },
        ],
      }),
    )
    const result = settleActiveWork({
      number: 1088,
      focusPath,
      declarationPath,
      setFocus: () => {
        throw new Error('the focus does not name 1088, so it must not be rewritten')
      },
    })
    expect(result.settled).toBe(true)
    expect(result.focusNames).toBe(false)
    expect(result.evidenceNames).toBe(true)
    const written = JSON.parse(readFileSync(declarationPath, 'utf8'))
    expect(written.evidence.map((item) => item.point)).toEqual([1091])
    expect(written.focusPoint).toBe(1091)
    expect(gatherActiveWorkSource({ tasksText: TASKS_AFTER_TICK, declarationPath, focusPath }).ok).toBe(true)
  })

  // THE TWO STORES, IN THE ORDER THAT MATTERS (Astra, cross-vendor review of
  // this point). The cases above touch one store each, so reversing the write
  // order would still have passed them. This one holds both, reads the
  // declaration from INSIDE the focus write to prove which landed first, and
  // keeps a LEGACY evidence item that carries no recorded point at all.
  it('writes the declaration BEFORE the focus, and keeps every other strand', () => {
    const { focusPath, declarationPath } = settleScene()
    writeFileSync(focusPath, JSON.stringify({ point: 1088, note: 'point 1088: current work' }))
    writeFileSync(
      declarationPath,
      JSON.stringify({
        focusPoint: 1088,
        evidence: [
          { point: 1088, phase: 'authoring', kind: 'branch', ref: 'feat/1088-x' },
          { phase: 'authoring', kind: 'branch', ref: 'feat/1091-y' },
        ],
      }),
    )
    let seenAtFocusWrite = null
    const result = settleActiveWork({
      number: 1088,
      focusPath,
      declarationPath,
      setFocus: (note) => {
        seenAtFocusWrite = JSON.parse(readFileSync(declarationPath, 'utf8'))
        writeFileSync(focusPath, JSON.stringify({ point: null, note }))
      },
    })
    expect(result.settled).toBe(true)
    expect(result.focusNames).toBe(true)
    expect(result.evidenceNames).toBe(true)
    // The declaration was already correct when the focus was written: 1088 gone,
    // the legacy strand migrated to its recorded point rather than dropped.
    expect(seenAtFocusWrite.evidence.map((item) => item.point)).toEqual([1091])
    expect(seenAtFocusWrite.focusPoint).toBe(null)
    expect(gatherActiveWorkSource({ tasksText: TASKS_AFTER_TICK, declarationPath, focusPath }).ok).toBe(true)
    // AND a second pass over the source it just settled is a no-op — the real
    // idempotence, not the trivial one over a source that never needed it.
    const again = settleActiveWork({
      number: 1088,
      focusPath,
      declarationPath,
      setFocus: () => {
        throw new Error('already settled, so nothing may be written again')
      },
    })
    expect(again.settled).toBe(false)
  })

  it('a failed focus write says what is still owed — and a retry finishes it', () => {
    const { focusPath, declarationPath } = settleScene()
    writeFileSync(focusPath, JSON.stringify({ point: 1088, note: 'point 1088: current work' }))
    // EVIDENCE FOR 1088 IS THE POINT OF THIS SETUP (Astra, confirming pass): with an
    // empty list `declarationSettled` starts true, so dropping the assignment after
    // the successful declaration write would have passed unnoticed.
    writeFileSync(
      declarationPath,
      JSON.stringify({
        focusPoint: 1088,
        evidence: [
          { point: 1088, phase: 'authoring' },
          { point: 1091, phase: 'authoring' },
        ],
      }),
    )
    let thrown = null
    try {
      settleActiveWork({
        number: 1088,
        focusPath,
        declarationPath,
        setFocus: () => {
          throw new Error('focus.mjs exited 1')
        },
      })
    } catch (e) {
      thrown = e
    }
    expect(thrown).not.toBeNull()
    expect(thrown.repair).toMatch(/focus\.mjs set - "point 1088: completed"/)
    // The declaration DID land, so the repair must not send the operator after it —
    // and the write it made must survive the focus failure rather than be rolled back.
    expect(thrown.repair).not.toMatch(/declaration still names/)
    expect(JSON.parse(readFileSync(declarationPath, 'utf8')).evidence.map((i) => i.point)).toEqual([1091])
    const retried = settleActiveWork({
      number: 1088,
      focusPath,
      declarationPath,
      setFocus: (note) => writeFileSync(focusPath, JSON.stringify({ point: null, note })),
    })
    expect(retried.settled).toBe(true)
    expect(gatherActiveWorkSource({ tasksText: TASKS_AFTER_TICK, declarationPath, focusPath }).ok).toBe(true)
  })

  it.skipIf(permissionBitsIgnored)("NEVER tells the operator to clear a focus that names another point's work", () => {
    const { focusPath, declarationPath, dir } = settleScene()
    // The focus names 1091, which is still open; only the evidence names 1088.
    writeFileSync(focusPath, JSON.stringify({ point: 1091, note: 'point 1091: current work' }))
    writeFileSync(
      declarationPath,
      JSON.stringify({ focusPoint: 1091, evidence: [{ point: 1088, phase: 'authoring' }] }),
    )
    // THE WRITE HAS TO ACTUALLY FAIL (Astra, confirming pass). The first draft of
    // this case succeeded, so it never looked at `repair` at all and would have
    // passed with the unconditional focus-clear hint restored. A read-only
    // directory fails the REAL write path rather than a stubbed one.
    let thrown = null
    chmodSync(dir, 0o500)
    try {
      settleActiveWork({
        number: 1088,
        focusPath,
        declarationPath,
        setFocus: () => {
          throw new Error('the focus must never be touched here')
        },
      })
    } catch (e) {
      thrown = e
    } finally {
      chmodSync(dir, 0o700)
    }
    expect(thrown).not.toBeNull()
    expect(thrown.repair).toMatch(/the in-flight declaration still names 1088/)
    expect(thrown.repair).toMatch(/LEAVE THE OWNER FOCUS ALONE/)
    // The whole finding in one assertion: no remedy that would clear 1091's focus.
    expect(thrown.repair).not.toMatch(/focus\.mjs set -/)
    expect(JSON.parse(readFileSync(focusPath, 'utf8')).point).toBe(1091)
  })

  it('does nothing at all when the source never named the point — and is idempotent', () => {
    const { focusPath, declarationPath } = settleScene()
    writeFileSync(focusPath, JSON.stringify({ point: 1091, note: 'point 1091: current work' }))
    const refuse = () => {
      throw new Error('nothing to settle, so nothing may be written')
    }
    const first = settleActiveWork({ number: 1088, focusPath, declarationPath, setFocus: refuse })
    expect(first.settled).toBe(false)
    expect(first.reason).toMatch(/no longer names 1088/)
    // A second pass over an already-settled source is the same answer, which is
    // what makes the by-hand repair and the automatic one safe to combine.
    expect(settleActiveWork({ number: 1088, focusPath, declarationPath, setFocus: refuse }).settled).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// THE RECORDS THAT USED TO DIE WITH THE WORKTREE (point 1134).
describe('carryRunRecords', () => {
  const writeRecord = (dir, name, branch) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, name), JSON.stringify({ branch, command: 'verify docs', exitCode: 0 }))
  }

  it("copies the landed branch's run records into the main checkout", () => {
    const { root, own, other } = scene()
    writeRecord(join(own, 'local', 'verify-logs'), 'stamp-docs.log.run.json', 'feat/608-x')
    writeRecord(join(own, 'local', 'verify-logs'), 'stamp-polish.log.run.json', 'feat/608-x')
    // Another point's tree is not this landing's business …
    writeRecord(join(other, 'local', 'verify-logs'), 'stamp-world.log.run.json', 'feat/590-y')
    // … and neither is a record the branch did not produce.
    writeRecord(join(own, 'local', 'verify-logs'), 'stamp-main.log.run.json', 'main')

    const out = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
    expect(out.copied.sort()).toEqual(['stamp-docs.log.run.json', 'stamp-polish.log.run.json'])
    expect(out.failed).toBe(0)
    const dest = join(root, 'local', 'verify-logs')
    expect(JSON.parse(readFileSync(join(dest, 'stamp-docs.log.run.json'), 'utf8')).branch).toBe('feat/608-x')
    expect(() => readFileSync(join(dest, 'stamp-world.log.run.json'), 'utf8')).toThrow()
    expect(() => readFileSync(join(dest, 'stamp-main.log.run.json'), 'utf8')).toThrow()
  })

  it('is idempotent, and never throws when there is nothing to carry', () => {
    const { root, own } = scene()
    writeRecord(join(own, 'local', 'verify-logs'), 'stamp-docs.log.run.json', 'feat/608-x')
    expect(carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root }).copied).toEqual([
      'stamp-docs.log.run.json',
    ])
    // A second landing pass finds the record already there and leaves it alone.
    const again = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
    expect(again.copied).toEqual([])
    expect(again.failed).toBe(0)
    // A branch with no worktree, and a tree with no logs, are both a quiet no-op:
    // this is bookkeeping, and it may never be the reason a landing goes red.
    expect(carryRunRecords({ branch: 'feat/does-not-exist', cwd: root, mainRoot: root }).copied).toEqual([])
    expect(carryRunRecords({ branch: 'feat/590-y', cwd: root, mainRoot: root }).copied).toEqual([])
    expect(carryRunRecords({ cwd: root, mainRoot: root }).copied).toEqual([])
  })

  // Astra, four-eyes pass 1/3: the listing is not the guarantee, the WRITE is.
  it('never replaces a record the destination already holds, even if it cannot list it', () => {
    const { root, own } = scene()
    const dest = join(root, 'local', 'verify-logs')
    writeRecord(join(own, 'local', 'verify-logs'), 'stamp-docs.log.run.json', 'feat/608-x')
    mkdirSync(dest, { recursive: true })
    writeFileSync(join(dest, 'stamp-docs.log.run.json'), 'THE COMPLETE ONE')
    // The listing is made unreadable, which is exactly the case where a
    // listing-only rule would license the overwrite.
    chmodSync(dest, 0o300)
    try {
      const out = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
      expect(out.copied).toEqual([])
    } finally {
      chmodSync(dest, 0o700)
    }
    expect(readFileSync(join(dest, 'stamp-docs.log.run.json'), 'utf8')).toBe('THE COMPLETE ONE')
  })

  it('counts what it could not carry instead of reporting the ordinary green', () => {
    const { root, own } = scene()
    const logs = join(own, 'local', 'verify-logs')
    writeRecord(logs, 'stamp-docs.log.run.json', 'feat/608-x')
    writeFileSync(join(logs, 'stamp-broken.log.run.json'), '{ not json')
    const out = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
    expect(out.copied).toEqual(['stamp-docs.log.run.json'])
    expect(out.failed).toBe(1)
  })

  // A FIFO named like a record would block readFileSync FOR EVER, and a landing
  // that hangs after the merge is worse than one that carried nothing. The
  // fixture here is a DIRECTORY rather than a FIFO on purpose (Astra, confirming
  // pass 1/3): it is portable, and — decisively — removing the regular-file
  // guard makes this case FAIL instead of HANG, which a FIFO fixture cannot do.
  it('does not read a record-shaped entry that is not a regular file', () => {
    const { root, own } = scene()
    const logs = join(own, 'local', 'verify-logs')
    writeRecord(logs, 'stamp-docs.log.run.json', 'feat/608-x')
    mkdirSync(join(logs, 'stamp-dir.log.run.json'), { recursive: true })
    const out = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
    expect(out.copied).toEqual(['stamp-docs.log.run.json'])
    // Without the guard the directory is READ, which throws EISDIR and would be
    // counted as an unreadable record instead of being passed over entirely.
    expect(out.failed).toBe(0)
  })

  // Astra, round 3: the destination listing answers NAMES, not records.
  it('does not read a directory in the destination as a record it already kept', () => {
    const { root, own } = scene()
    const dest = join(root, 'local', 'verify-logs')
    writeRecord(join(own, 'local', 'verify-logs'), 'stamp-docs.log.run.json', 'feat/608-x')
    mkdirSync(join(dest, 'stamp-docs.log.run.json'), { recursive: true })
    const out = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
    // Nothing was kept — and the landing SAYS so, instead of printing the
    // ordinary green while the cleanup removes the only real copy.
    expect(out.copied).toEqual([])
    expect(out.failed).toBe(1)
  })

  // Astra, round 4: a predicate with a side effect charged ONE unreachable
  // record twice — once for the stat that could not judge it, once for the copy
  // that then failed on the same entry.
  it.skipIf(permissionBitsIgnored)('counts an unreachable destination entry exactly once', () => {
    const { root, own } = scene()
    const dest = join(root, 'local', 'verify-logs')
    writeRecord(join(own, 'local', 'verify-logs'), 'stamp-docs.log.run.json', 'feat/608-x')
    mkdirSync(dest, { recursive: true })
    writeFileSync(join(dest, 'stamp-docs.log.run.json'), 'THE COMPLETE ONE')
    // Readable but not searchable: readdir answers, every lstat of a child does not.
    chmodSync(dest, 0o600)
    try {
      const out = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
      expect(out.copied).toEqual([])
      expect(out.failed).toBe(1)
    } finally {
      chmodSync(dest, 0o700)
    }
    expect(readFileSync(join(dest, 'stamp-docs.log.run.json'), 'utf8')).toBe('THE COMPLETE ONE')
  })

  // Astra, confirming pass 1/3: an unreadable SOURCE is not "nothing to carry".
  it.skipIf(permissionBitsIgnored)('counts a discovery that failed, and not a logs directory that is simply absent', () => {
    const { root, own } = scene()
    const logs = join(own, 'local', 'verify-logs')
    writeRecord(logs, 'stamp-docs.log.run.json', 'feat/608-x')
    chmodSync(logs, 0o300)
    try {
      const blind = carryRunRecords({ branch: 'feat/608-x', cwd: root, mainRoot: root })
      expect(blind.copied).toEqual([])
      expect(blind.failed).toBe(1)
    } finally {
      chmodSync(logs, 0o700)
    }
    // …while a tree that simply never ran a suite stays a quiet, honest zero.
    const quiet = carryRunRecords({ branch: 'feat/590-y', cwd: root, mainRoot: root })
    expect(quiet.copied).toEqual([])
    expect(quiet.failed).toBe(0)
  })
})

// POINT 1308 (U6 b): the landing writes the `closing <N>` card before its
// publish. The write never stops the chain; a failure names the one command.
describe('the closing card written by the landing', () => {
  it('calls board.mjs closing with the point and the owed duties, killed by SIGKILL on a hang', async () => {
    const { writeClosingCard, closingCardReason } = await import('./land-point.mjs')
    const calls = []
    const r = writeClosingCard({ number: 544, run: (cmd, args, opts) => calls.push({ cmd, args, opts }) })
    expect(r.ok).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].args.slice(1)).toEqual(['closing', '544', closingCardReason(544)])
    expect(calls[0].opts).toEqual(expect.objectContaining({ timeout: 15000, killSignal: 'SIGKILL' }))
  })

  it('reports a refused write with the exact manual command, and throws nothing', async () => {
    const { writeClosingCard, closingCardCommand } = await import('./land-point.mjs')
    const r = writeClosingCard({
      number: 544,
      run: () => {
        const e = new Error('Command failed')
        e.stderr = 'board: no German subject for point 544 stands anywhere on the board'
        throw e
      },
    })
    expect(r.ok).toBe(false)
    expect(r.detail).toContain('no German subject for point 544')
    expect(r.detail).toContain(closingCardCommand(544))
    expect(closingCardCommand(544)).toMatch(/^node scripts\/board\.mjs closing 544 "/)
  })

  it('the card it writes survives the publish projection once the point is closed', async () => {
    const { closingCardReason } = await import('./land-point.mjs')
    const { toClosingWork, projectNowForPublish, closingWorkCards } = await import('./board-core.mjs')
    const bare =
      '<main>\n<details class="sect"><summary><h2>Woran ich gerade arbeite</h2></summary>\n</details>\n' +
      '<details class="sect"><summary><h2>Von dir zu klären</h2></summary>\n</details>\n' +
      '<details class="sect"><summary><h2>Warteschlange</h2></summary>\n</details>\n' +
      '<details class="sect"><summary><h2>Erledigt</h2></summary>\n</details>\n</main>\n'
    const html = toClosingWork(bare, 544, { subject: 'Die dritte Kartenart', reason: closingCardReason(544), stamp: '23:40' })
    for (const focusPoint of [null, 544]) {
      const published = projectNowForPublish(html, { ok: true, points: [], focusPoint }, { knownPoints: [] }).html
      expect(closingWorkCards(published)).toHaveLength(1)
      expect(published).toContain(closingCardReason(544))
    }
  })
})

// POINT 1308 (U8): the landing records the board review at the tick commit, so
// the next turn does not meet dashboard-guard's OUT OF DATE refusal.
describe('the board audit run by the landing', () => {
  it('runs dashboard-guard --synced on the board, SIGKILL on a hang, and never --prepped', async () => {
    const { attestLandedBoard } = await import('./land-point.mjs')
    const calls = []
    const r = attestLandedBoard({
      run: (cmd, args, opts) => {
        calls.push({ cmd, args, opts })
        return 'dashboard registered at HEAD abc1234: .batch-dashboard.html\nfocus confirmed by the review'
      },
    })
    expect(r).toEqual({ ok: true, detail: 'dashboard registered at HEAD abc1234: .batch-dashboard.html' })
    expect(calls).toHaveLength(1)
    expect(calls[0].args).toEqual([join('scripts', 'dashboard-guard.mjs'), '--synced', '.batch-dashboard.html'])
    expect(calls[0].opts).toEqual(expect.objectContaining({ timeout: 15000, killSignal: 'SIGKILL' }))
    expect(JSON.stringify(calls)).not.toContain('--prepped')
  })

  it('hands a refusal back in dashboard-guard\'s own words, plus the old command', async () => {
    const { attestLandedBoard, SYNCED_COMMAND } = await import('./land-point.mjs')
    const refusal = 'dashboard-guard --synced REFUSED — this board was never published:'
    const r = attestLandedBoard({
      run: () => {
        const e = new Error('Command failed')
        e.stderr = refusal
        throw e
      },
    })
    expect(r.ok).toBe(false)
    expect(r.detail).toBe(`${refusal} — do it the old way: ${SYNCED_COMMAND}`)
  })

  it('names a hang as a timeout', async () => {
    const { attestLandedBoard } = await import('./land-point.mjs')
    const r = attestLandedBoard({
      run: () => {
        const e = new Error('spawnSync node ETIMEDOUT')
        e.code = 'ETIMEDOUT'
        throw e
      },
    })
    expect(r.detail).toMatch(/^timed out after 15 s — do it the old way: node scripts\/dashboard-guard\.mjs --synced/)
  })
})

describe('midOperationIn (point 1513)', () => {
  it('reports a stopped rebase, merge, cherry-pick, revert or bisect; nothing else; unknown as null', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mid-op-'))
    try {
      expect(midOperationIn(dir)).toBe(false)
      for (const marker of ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG', 'sequencer', 'AUTO_MERGE', 'MERGE_MSG']) {
        const gitdir = mkdtempSync(join(dir, 'g-'))
        writeFileSync(join(gitdir, marker), '')
        expect(midOperationIn(gitdir)).toBe(true)
      }
      expect(midOperationIn(null)).toBe(null)
      writeFileSync(join(dir, 'file'), '')
      expect(midOperationIn(join(dir, 'file'))).toBe(null)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

// Point 1514: before its merge the landing fetches the branch and lands the
// pushed tip — measured against a real bare remote.
describe('resolveMergeTip against a real remote', () => {
  function tipScene() {
    const root = mkdtempSync(join(tmpdir(), 'land-tip-'))
    roots.push(root)
    const remote = join(root, 'remote.git')
    const work = join(root, 'work')
    const other = join(root, 'other')
    git(['init', '-q', '--bare', remote], root)
    git(['init', '-q', '--initial-branch=main', 'work'], root)
    for (const [k, v] of [['user.email', 't@example.com'], ['user.name', 'T']]) git(['config', k, v], work)
    writeFileSync(join(work, 'a.txt'), 'a\n')
    git(['add', '.'], work)
    git(['commit', '-q', '-m', 'first'], work)
    git(['remote', 'add', 'origin', remote], work)
    git(['push', '-q', 'origin', 'main'], work)
    git(['branch', 'feat/1514-x'], work)
    git(['push', '-q', 'origin', 'feat/1514-x'], work)
    git(['clone', '-q', remote, other], root)
    for (const [k, v] of [['user.email', 't@example.com'], ['user.name', 'T']]) git(['config', k, v], other)
    git(['checkout', '-q', 'feat/1514-x'], other)
    const commitIn = (dir, file) => {
      writeFileSync(join(dir, file), `${file}\n`)
      git(['add', '.'], dir)
      git(['commit', '-q', '-m', file], dir)
      return git(['rev-parse', 'HEAD'], dir).trim()
    }
    const localTip = () => git(['rev-parse', 'refs/heads/feat/1514-x'], work).trim()
    return { root, work, other, commitIn, localTip }
  }

  it('fast-forwards a branch with no worktree to the pushed remote tip', () => {
    const { work, other, commitIn, localTip } = tipScene()
    const reviewed = commitIn(other, 'fix.txt')
    git(['push', '-q', 'origin', 'feat/1514-x'], other)
    const t = resolveMergeTip({ branch: 'feat/1514-x', cwd: work })
    expect(t).toMatchObject({ ok: true, action: 'fast-forward', sha: reviewed })
    expect(localTip()).toBe(reviewed)
  })

  it('fast-forwards inside the worktree that has the branch checked out', () => {
    const { root, work, other, commitIn, localTip } = tipScene()
    const tree = join(root, 'tree')
    git(['worktree', 'add', '-q', tree, 'feat/1514-x'], work)
    const reviewed = commitIn(other, 'fix.txt')
    git(['push', '-q', 'origin', 'feat/1514-x'], other)
    expect(resolveMergeTip({ branch: 'feat/1514-x', cwd: work })).toMatchObject({ ok: true, sha: reviewed })
    expect(localTip()).toBe(reviewed)
    expect(existsSync(join(tree, 'fix.txt'))).toBe(true)
  })

  it('the dry plan names the remote tip but moves nothing', () => {
    const { work, other, commitIn, localTip } = tipScene()
    const before = localTip()
    const reviewed = commitIn(other, 'fix.txt')
    git(['tag', 'v-dry', reviewed], other)
    git(['push', '-q', 'origin', 'feat/1514-x', 'v-dry'], other)
    const tracking = () => git(['rev-parse', 'refs/remotes/origin/feat/1514-x'], work).trim()
    const trackingBefore = tracking()
    expect(resolveMergeTip({ branch: 'feat/1514-x', cwd: work, apply: false })).toMatchObject({ ok: true, action: 'fast-forward', sha: reviewed })
    expect(localTip()).toBe(before)
    expect(tracking()).toBe(trackingBefore)
    expect(existsSync(join(work, '.git', 'FETCH_HEAD'))).toBe(false)
    expect(git(['tag', '--list'], work).trim()).toBe('')
  })

  it('refuses a branch that has diverged from origin, naming both shas', () => {
    const { work, other, commitIn, localTip } = tipScene()
    git(['checkout', '-q', 'feat/1514-x'], work)
    const local = commitIn(work, 'local.txt')
    git(['checkout', '-q', 'main'], work)
    const pushed = commitIn(other, 'fix.txt')
    git(['push', '-q', 'origin', 'feat/1514-x'], other)
    const t = resolveMergeTip({ branch: 'feat/1514-x', cwd: work })
    expect(t.ok).toBe(false)
    expect(t.reason).toContain(local.slice(0, 8))
    expect(t.reason).toContain(pushed.slice(0, 8))
    expect(localTip()).toBe(local)
  })

  it('keeps the local tip when origin does not have the branch', () => {
    const { work, localTip } = tipScene()
    git(['branch', 'feat/1514-local'], work)
    expect(resolveMergeTip({ branch: 'feat/1514-local', cwd: work })).toMatchObject({ ok: true, action: 'local', sha: localTip() })
  })

  it('refuses when origin cannot be reached', () => {
    const { work } = tipScene()
    git(['remote', 'set-url', 'origin', join(work, 'no-such-remote.git')], work)
    expect(resolveMergeTip({ branch: 'feat/1514-x', cwd: work })).toMatchObject({ ok: false, reason: expect.stringMatching(/fetching origin/) })
  })

  it('keeps the local tip when origin has not moved', () => {
    const { work, localTip } = tipScene()
    expect(resolveMergeTip({ branch: 'feat/1514-x', cwd: work })).toMatchObject({ ok: true, action: 'local', sha: localTip() })
  })
})

describe('resuming the landing command against origin', () => {
  const branch = 'feat/47-resume'
  const tasksText = '- [ ] 47. Open point.\n\n- [ ] 48. Next point.\n'
  const archiveText = '# Archive\n'
  const emptyBoard = ['Woran ich gerade arbeite', 'Von dir zu klären', 'Warteschlange', 'Erledigt']
    .map((heading) => '<details class="sect">\n<summary><h2>' + heading + '</h2></summary>\n</details>\n').join('')
  const closingBoard = toClosingWork(emptyBoard, 47, { subject: 'Betreff', reason: 'Abschlussarbeiten', stamp: '11:00' })

  function landingScene({ worktree = false } = {}) {
    const root = mkdtempSync(join(tmpdir(), 'land-resume-'))
    roots.push(root)
    const remote = join(root, 'remote.git')
    const work = join(root, 'main')
    git(['init', '-q', '--bare', remote], root)
    git(['init', '-q', '--initial-branch=main', work], root)
    const run = (args) => git(args, work).trim()
    const write = (path, content) => writeFileSync(join(work, path), content)
    run(['config', 'user.email', 'test@example.com'])
    run(['config', 'user.name', 'Landing test'])
    run(['remote', 'add', 'origin', remote])
    for (const dir of ['bin', 'docs', 'scripts/verify', '.claude/worktrees']) mkdirSync(join(work, dir), { recursive: true })
    write('.gitignore', '/bin/\n/scripts/\n/.claude/\n/.batch-dashboard*\n/events\n')
    write('TASKS.md', tasksText)
    write('docs/tasks-archive.md', archiveText)
    run(['add', '.'])
    run(['commit', '-qm', 'Open work order'])
    run(['push', '-q', 'origin', 'main'])
    const base = run(['rev-parse', 'HEAD'])
    run(['checkout', '-qb', branch])
    write('feature.txt', 'finished work\n')
    run(['add', 'feature.txt'])
    run(['commit', '-qm', 'Finish feature'])
    run(['push', '-q', 'origin', branch])
    run(['checkout', '-q', 'main'])
    const pointTree = join(work, '.claude', 'worktrees', 'point-47')
    if (worktree) run(['worktree', 'add', '-q', pointTree, branch])

    const record = "import { appendFileSync } from 'node:fs'; const log = (event) => appendFileSync('events', event + '\\n');\n"
    const stub = (path, body) => write('scripts/' + path, record + body)
    stub('verify/machine-load.mjs', 'console.log(JSON.stringify({ level: "quiet" }))')
    stub('audit-check.mjs', 'log("audit")')
    stub('board.mjs', `import { writeFileSync } from 'node:fs'; log("closing"); if (process.env.FAIL_CLOSING) process.exit(1); writeFileSync('.batch-dashboard.html', ${JSON.stringify(closingBoard)})`)
    const publish = `import { execFileSync } from 'node:child_process';
const git = (args, input) => execFileSync('git', args, { input, encoding: 'utf8' }).trim()
const blob = git(['hash-object', '-w', '.batch-dashboard.html'])
const tree = git(['mktree'], '100644 blob ' + blob + '\\tboard.html\\n')
const commit = git(['commit-tree', tree, '-m', 'Publish board'])
git(['push', '-q', '--force', 'origin', commit + ':refs/heads/board'])`
    stub('board-publish.mjs', `log("board"); if (process.env.FAIL_BOARD) process.exit(1); ${publish}`)
    stub('dashboard-guard.mjs', 'log("synced"); if (process.env.FAIL_SYNCED) { console.error("erledigt-missing"); process.exit(1) }')
    stub('worktree-cleanup.mjs', 'import { execFileSync } from "node:child_process"; log("worktree"); execFileSync("git", ["worktree", "remove", process.argv[2]])')
    write('bin/npm', '#!/bin/sh\nprintf "%s\\n" "$2" >> events\n[ "$2" != "$FAIL_GATE" ]\n')
    chmodSync(join(work, 'bin', 'npm'), 0o755)
    write('.batch-dashboard.html', emptyBoard)
    write('.claude/lanes.json', JSON.stringify({ state: 'off', reason: 'test fixture', setBy: 'test', changedAt: Date.now() }))
    write('events', '')
    const command = (extra, overrides, point) => {
      write('events', '')
      const args = [resolve('scripts/land-point.mjs'), String(point), '--serial', ...extra]
      const options = { cwd: work, encoding: 'utf8', env: { ...process.env, HOA_REPO_ROOT: work, LANE_SWITCH_FILE: join(work, '.claude', 'lanes.json'), PATH: join(work, 'bin') + delimiter + process.env.PATH, ...overrides } }
      return { args, options }
    }
    const cli = (extra = [], overrides = {}, point = 47) => {
      const { args, options } = command(extra, overrides, point)
      try {
        return { status: 0, output: execFileSync(process.execPath, args, { ...options, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }) }
      } catch (e) {
        return { status: e.status, output: String(e.stdout) + String(e.stderr) }
      }
    }
    const cliAsync = (extra) => {
      const { args, options } = command(extra, {}, 47)
      return new Promise((done) => {
        execFile(process.execPath, args, { ...options, windowsHide: true }, (e, stdout, stderr) => {
          done({ status: e?.code ?? 0, output: stdout + stderr })
        })
      })
    }
    const events = () => readFileSync(join(work, 'events'), 'utf8').trim().split('\n').filter(Boolean)
    const heads = () => git(['for-each-ref', '--format=%(refname:short)', 'refs/heads'], remote).trim().split('\n')
    const originMain = () => git(['rev-parse', 'main'], remote).trim()
    const tick = ({ commit = true } = {}) => {
      run(['merge', '-q', '--no-ff', '-m', 'Merge feature', branch])
      const moved = tickAndArchive({ number: 47, tasksText, archiveText })
      write('TASKS.md', moved.tasks)
      write('docs/tasks-archive.md', moved.archive)
      if (commit) run(['commit', '-qam', 'Archive the point'])
      return run(['rev-parse', 'HEAD'])
    }
    return { base, cli, cliAsync, events, heads, originMain, pointTree, run, tick, work, write }
  }

  function prepareBatch(f, stages = {}) {
    const options = { repoDir: f.work, batchId: 'batch' }
    const store = openStateStore(options)
    const claimant = { landingId: 'landing', sessionId: 'owner', fence: 1, stage: 'picture-webgl2' }
    const candidateSha = f.run(['rev-parse', branch])
    f.write('.claude/batch-lock.json', JSON.stringify({ ...claimant, claimedAt: 1 }))
    const transaction = {
      v: 1, batchId: options.batchId, pointId: '47', branch,
      landingId: claimant.landingId, fence: claimant.fence,
      candidateSha, targetSha: f.base, baseSha: f.base,
      stage: Object.keys(stages).at(-1) ?? 'picture-webgl2',
      stages: { candidate: { at: 1 }, ...stages },
    }
    writeFileSync(join(store.dir, 'landing.json'), JSON.stringify(transaction))
    expect(acquireLandingLock({ ...options, claimant }).ok).toBe(true)
    return { options, store, args: ['--batch', options.batchId, '--landing-id', claimant.landingId] }
  }

  it('stops before the tick when the unit gate refuses the landing point', () => {
    const f = landingScene()
    const diagnostic = `${LEDGER_TICK_DIAGNOSTIC}. Point 47, /failing check/`
    f.write('bin/npm', `#!/bin/sh
printf '%s\\n' "$2" >> events
if [ "$2" = test:unit ] && [ "$HOA_LANDING_POINT" = "$BOOKED_POINT" ]; then
  printf '%s\\n' '${diagnostic}' >&2
  printf '%s\\n' ${Array(16).fill('stack').join(' ')} >&2
  exit 1
fi
`)
    const args = ['--model', MAIN.trailerName]
    const blocked = f.cli(args, { BOOKED_POINT: '47' })
    expect(blocked.status, blocked.output).toBe(1)
    expect(blocked.output).toMatch(/FAIL\s+gate.*unit red/)
    expect(blocked.output).toContain(diagnostic)
    expect(f.events()).toEqual(['build', 'lint', 'test:unit'])
    expect(readFileSync(join(f.work, 'TASKS.md'), 'utf8')).toBe(tasksText)
    expect(readFileSync(join(f.work, 'docs/tasks-archive.md'), 'utf8')).toBe(archiveText)
    expect(f.originMain()).toBe(f.base)

    const unbooked = f.cli(args, { BOOKED_POINT: '48' })
    expect(unbooked.status, unbooked.output).toBe(0)
    expect(unbooked.output).toMatch(/OK\s+tick/)
    expect(f.originMain()).toBe(f.run(['rev-parse', 'HEAD']))
    expect(f.run(['show', 'HEAD:docs/tasks-archive.md'])).toContain('- [x] 47.')
  })

  it('records the new merge on a second landing after post-merge reconciliation rolls back the first', () => {
    const f = landingScene()
    const batch = prepareBatch(f)
    const args = [...batch.args, '--model', MAIN.trailerName]
    // The feature ref is still fetchable, but reconciliation cannot read its baseline.
    f.run(['update-ref', '-d', 'refs/remotes/origin/main'])
    const first = f.cli(args, { GIT_COMMITTER_DATE: '2026-12-01T11:00:00Z' })
    expect(first.status, first.output).toBe(1)
    expect(first.output).toMatch(/FAIL\s+gate.*origin\/main baseline could not be read/)
    const rejectedMerge = f.run(['rev-parse', 'ORIG_HEAD'])
    expect(f.run(['rev-parse', `${rejectedMerge}^1`])).toBe(f.base)
    expect(f.run(['rev-parse', 'HEAD'])).toBe(f.base)
    expect(f.originMain()).toBe(f.base)
    expect(readLanding(batch.options).stages.merge).toBeUndefined()

    f.run(['update-ref', 'refs/remotes/origin/main', f.base])
    f.run(['config', 'remote.origin.pushurl', join(f.work, 'unreachable')])
    const second = f.cli(args, { GIT_COMMITTER_DATE: '2026-12-01T11:01:00Z' })
    expect(second.status, second.output).toBe(1)
    expect(second.output).toMatch(/FAIL\s+push/)
    expect(f.run(['show', 'HEAD:docs/tasks-archive.md'])).toContain('- [x] 47.')
    const acceptedMerge = f.run(['rev-parse', 'HEAD^1'])
    expect(acceptedMerge).not.toBe(rejectedMerge)
    expect(readLanding(batch.options).stages.merge.mergeSha).toBe(acceptedMerge)
  })

  it('refuses to merge again when the journal records a merge that was reset', () => {
    const f = landingScene({ worktree: true })
    f.run(['merge', '-q', '--no-ff', '-m', 'Merge feature', branch])
    const mergeSha = f.run(['rev-parse', 'HEAD'])
    const { args, options } = prepareBatch(f, { merge: { at: 2, mergeSha, publicationId: 'landing' } })
    f.run(['reset', '--keep', f.base])

    const result = f.cli([...args, '--model', MAIN.trailerName])
    expect(result.status, result.output).toBe(1)
    expect(result.output).toContain(`the landing journal already records merge ${mergeSha}; refusing to merge again`)
    expect(result.output).toContain('repair: reconcile the recorded merge with local main and origin/main before retrying')
    expect(f.run(['rev-parse', 'HEAD'])).toBe(f.base)
    expect(f.originMain()).toBe(f.base)
    expect(readLanding(options)).toMatchObject({ stage: 'merge', stages: { merge: { mergeSha } } })
    expect(f.events()).toEqual([])
    expect(f.heads()).toEqual([branch, 'main'])
    expect(existsSync(f.pointTree)).toBe(true)
  })

  it('reports a bookkeeping lookup failure after a confirmed push', () => {
    const f = landingScene({ worktree: true })
    const tick = f.tick()
    const mergeSha = f.run(['rev-parse', 'HEAD^1'])
    const { args, options } = prepareBatch(f, { merge: { at: 2, mergeSha, publicationId: 'landing' } })
    f.write('bin/git', `#!/bin/sh
export PATH="${'$'}{PATH#*:}"
if [ "$1" = log ] && [ "$7" = "${mergeSha}..${tick}" ]; then
  case "$(git ls-remote --refs origin refs/heads/main)" in
    "${tick}"[[:space:]]refs/heads/main)
      printf '%s\\n' 'tick lookup' >> events
      printf '%s\\n' 'bookkeeping tick lookup failed' >&2
      exit 1
      ;;
  esac
fi
exec git "$@"
`)
    chmodSync(join(f.work, 'bin', 'git'), 0o755)

    const result = f.cli(args)
    expect(result.status, result.output).toBe(1)
    expect(f.originMain()).toBe(tick)
    expect(result.output).toMatch(/OK\s+push /)
    expect(result.output).toMatch(/FAIL\s+bookkeeping.*bookkeeping tick lookup failed/)
    expect(f.events()).toEqual(['build', 'lint', 'test:unit', 'audit', 'tick lookup'])
    expect(readLanding(options).stage).toBe('merge')
    expect(f.run(['rev-parse', '--symbolic-full-name', `refs/heads/${branch}`])).toBe(`refs/heads/${branch}`)
    expect(f.heads()).toEqual([branch, 'main'])
    expect(existsSync(f.pointTree)).toBe(true)
  })

  it('refuses bookkeeping when the archive tick has no commit after the journaled merge', () => {
    const f = landingScene({ worktree: true })
    f.tick({ commit: false })
    f.run(['commit', '-qa', '--amend', '--no-edit'])
    const mergeSha = f.run(['rev-parse', 'HEAD'])
    f.run(['push', '-q', 'origin', 'main'])
    const { args, options } = prepareBatch(f, { merge: { at: 2, mergeSha, publicationId: 'landing' } })

    const result = f.cli(args)
    expect(result.status, result.output).toBe(1)
    expect(result.output).toMatch(/SKIP\s+push /)
    expect(result.output).toMatch(/FAIL\s+bookkeeping.*no tick commit for point 47 was found after the journaled merge/)
    expect(readLanding(options).stage).toBe('merge')
    expect(readLanding(options).stages.bookkeeping).toBeUndefined()
    expect(f.originMain()).toBe(mergeSha)
    expect(f.events()).toEqual([])
    expect(f.heads()).toEqual([branch, 'main'])
    expect(existsSync(f.pointTree)).toBe(true)
  })

  it('re-gates the committed tick after a rejected push before publishing or cleaning up', () => {
    const f = landingScene({ worktree: true })
    // Observe the actual Git invocation on the same timeline as audit and board.
    f.write('bin/git', `#!/bin/sh
if [ "$1" = push ]; then
  case "$3" in
    *:refs/heads/main) printf '%s\\n' push >> events ;;
  esac
fi
export PATH="${'$'}{PATH#*:}"
exec git "$@"
`)
    chmodSync(join(f.work, 'bin', 'git'), 0o755)
    execFileSync(process.execPath, ['scripts/board-publish.mjs'], { cwd: f.work, windowsHide: true })
    const boardRef = () => f.run(['ls-remote', '--refs', 'origin', 'refs/heads/board'])
    const originalBoard = boardRef()
    expect(originalBoard).toContain('refs/heads/board')

    f.run(['config', 'remote.origin.pushurl', join(f.work, 'unreachable')])
    const first = f.cli(['--model', MAIN.trailerName])
    expect(first.status, first.output).toBe(1)
    expect(first.output).toMatch(/FAIL\s+push/)
    expect(f.events()).toEqual(['build', 'lint', 'test:unit', 'push'])
    const tick = f.run(['rev-parse', 'HEAD'])
    expect(f.run(['show', 'HEAD:docs/tasks-archive.md'])).toContain('- [x] 47.')
    expect(f.originMain()).toBe(f.base)
    expect(existsSync(f.pointTree)).toBe(true)
    f.run(['config', '--unset', 'remote.origin.pushurl'])

    const redGate = f.cli([], { FAIL_GATE: 'build' })
    expect(redGate.status, redGate.output).toBe(1)
    expect(redGate.output).toMatch(/FAIL\s+gate/)
    expect(f.events()).toEqual(['build', 'lint', 'test:unit', 'audit'])
    expect(f.originMain()).toBe(f.base)
    expect(boardRef()).toBe(originalBoard)
    expect(f.heads()).toContain(branch)
    expect(f.run(['branch', '--list', branch])).toContain(branch)
    expect(existsSync(f.pointTree)).toBe(true)

    const resumed = f.cli()
    expect(resumed.output).toMatch(/SKIP\s+tick/)
    expect(resumed.status, resumed.output).toBe(0)
    expect(f.events()).toEqual(['build', 'lint', 'test:unit', 'audit', 'push', 'closing', 'board', 'worktree', 'synced'])
    expect(f.originMain()).toBe(tick)
    expect(f.run(['rev-parse', 'HEAD'])).toBe(tick)
    expect(f.heads()).toEqual(['board', 'main'])
    expect(existsSync(f.pointTree)).toBe(false)
    expect(f.run(['branch', '--list', branch])).toBe('')
    const fullyLanded = f.cli()
    expect(fullyLanded.status, fullyLanded.output).toBe(1)
    expect(fullyLanded.output).toContain('already fully landed')
    expect(f.events()).toEqual([])
  })

  it('retries a failed publish from the standing local card without re-gating or pushing main', () => {
    const f = landingScene()
    const tick = f.tick()
    f.run(['push', '-q', 'origin', 'main'])
    const first = f.cli([], { FAIL_BOARD: 'yes' })
    expect(first.status, first.output).toBe(1)
    expect(first.output).toMatch(/FAIL\s+board/)
    expect(f.events()).toEqual(['closing', 'board'])
    expect(f.heads()).toEqual([branch, 'main'])
    const resumed = f.cli([], { FAIL_SYNCED: 'yes' })
    expect(resumed.status).toBe(1)
    expect(resumed.output).toMatch(/FAIL\s+synced.*erledigt-missing/)
    expect(f.events()).toEqual(['board', 'synced'])
    expect(f.originMain()).toBe(tick)
    expect(f.heads()).toEqual(['board', 'main'])
    const fullyLanded = f.cli()
    expect(fullyLanded.status, fullyLanded.output).toBe(1)
    expect(fullyLanded.output).toContain('already fully landed')
  })

  it('resumes when only the live main ref still has the tick', () => {
    const f = landingScene()
    const tick = f.tick()
    f.run(['push', '-q', 'origin', 'main'])
    f.run(['reset', '--keep', f.base])
    // Both the local branch and its tracking ref are stale at invocation.
    f.run(['update-ref', 'refs/remotes/origin/main', f.base])
    const dry = f.cli(['--dry'])
    expect(dry.status, dry.output).toBe(0)
    expect(dry.output).toContain('fast-forward local main')
    expect(f.run(['rev-parse', 'HEAD'])).toBe(f.base)
    const resumed = f.cli()
    expect(resumed.status, resumed.output).toBe(0)
    expect(f.events()).toEqual(['closing', 'board', 'synced'])
    expect(f.run(['rev-parse', 'HEAD'])).toBe(tick)
    expect(f.heads()).toEqual(['board', 'main'])
  })

  it('finishes a closing card after cleanup already removed the feature refs', () => {
    const f = landingScene()
    const tick = f.tick()
    f.run(['push', '-q', 'origin', 'main'])
    const first = f.cli([], { FAIL_CLOSING: 'yes' })
    expect(first.status, first.output).toBe(1)
    expect(first.output).toMatch(/FAIL\s+closing/)
    expect(f.events()).toEqual(['closing', 'board', 'synced'])
    expect(f.heads()).toEqual(['board', 'main'])
    const resumed = f.cli()
    expect(resumed.status, resumed.output).toBe(0)
    expect(f.events()).toEqual(['closing', 'board', 'synced'])
    expect(f.originMain()).toBe(tick)
  })

  it('finishes a remote-only cleanup with an Erledigt card already published by the boundary', () => {
    const f = landingScene()
    const tick = f.tick()
    f.run(['push', '-q', 'origin', 'main'])
    f.write('.batch-dashboard.html', toDone(closingBoard, 47, { text: 'Abgeschlossen.', end: '11:15' }))
    execFileSync(process.execPath, ['scripts/board-publish.mjs'], { cwd: f.work, windowsHide: true })
    f.run(['branch', '-d', branch])
    const resumed = f.cli()
    expect(resumed.status, resumed.output).toBe(0)
    expect(resumed.output).toMatch(/SKIP\s+board/)
    expect(f.events()).toEqual(['synced'])
    expect(f.originMain()).toBe(tick)
    expect(f.heads()).toEqual(['board', 'main'])
    const unknown = f.cli(['--model', MAIN.trailerName], {}, 470)
    expect(unknown.status, unknown.output).toBe(1)
    expect(unknown.output).toContain('point 470 is not in TASKS.md')
  })

  it('commits an interrupted tick after checking its exact worktree and index state', () => {
    const f = landingScene()
    f.tick({ commit: false })
    f.run(['add', 'TASKS.md'])
    const resumed = f.cli(['--model', MAIN.trailerName])
    expect(resumed.status, resumed.output).toBe(0)
    expect(f.events()).toEqual(['build', 'lint', 'test:unit', 'audit', 'closing', 'board', 'synced'])
    expect(f.originMain()).toBe(f.run(['rev-parse', 'HEAD']))
    expect(f.run(['status', '--porcelain'])).toBe('')
  })

  it('fills missing batch bookkeeping once and verifies the board independently of its journal stage', async () => {
    const f = landingScene()
    const tick = f.tick()
    const mergeSha = f.run(['rev-parse', 'HEAD^'])
    f.run(['commit', '-q', '--allow-empty', '-m', 'An independent follow-up'])
    f.run(['push', '-q', 'origin', 'main'])

    const { options, store, args } = prepareBatch(f, { merge: { at: 2, mergeSha, publicationId: 'landing' } })
    const failed = f.cli(args, { FAIL_BOARD: 'yes' })
    expect(failed.status, failed.output).toBe(1)
    expect(failed.output).toMatch(/FAIL\s+board/)
    const bookkeeping = readLanding(options).stages.bookkeeping
    expect(bookkeeping).toMatchObject({ complete: true, commitSha: tick })
    const board = { at: 3, published: true, boardHash: 'a'.repeat(64) }
    expect(recordLandingStage({ ...options, stage: 'board', evidence: board }).ok).toBe(true)

    const metrics = []
    const server = createServer((connection) => {
      connection.once('data', (data) => {
        metrics.push(JSON.parse(data.toString()))
        connection.end('{"ok":true}\n')
      })
    })
    await new Promise((ready, fail) => server.once('error', fail).listen(join(store.dir, 'control.sock'), ready))
    try {
      const resumed = await f.cliAsync(args)
      expect(resumed.status, resumed.output).toBe(0)
      expect(f.events()).toEqual(['board', 'synced'])
      expect(readLanding(options)).toMatchObject({ stage: 'landed', stages: { bookkeeping, board, landed: { mergeSha } } })
      expect(metrics).toMatchObject([{ cmd: 'record-metric', payload: { eventId: 'landing-landing' } }])
      expect(existsSync(join(store.dir, 'landing.lock'))).toBe(false)
    } finally {
      await new Promise((closed) => server.close(closed))
    }
  })
})
