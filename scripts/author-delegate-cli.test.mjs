import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AUTHORING_COMMISSION_KIND, AUTHORING_FRAMINGS, SCARCE_ESCALATION_ROUNDS } from './author-routing-core.mjs'
import { AUTHOR_ROLES, uncommittedSummary } from './author-delegate-core.mjs'
import { commitsSince, ledgerSnapshot, pushBranch, recordAuthoringCommission, restoreLedger, uncommittedNumstat } from './author-delegate.mjs'
import { writeState as writeSwitchState } from './lane-switch-core.mjs'
import { CROSS, MAIN, SCARCE, trailerFor } from './model-lanes.mjs'

const root = resolve(process.cwd())
const script = resolve(root, 'scripts', 'author-delegate.mjs')
const point = '999991'
const dirs = []

function ledger(rows) {
  const dir = mkdtempSync(join(tmpdir(), 'hoa-author-rounds-'))
  dirs.push(dir)
  const path = join(dir, 'reviews.jsonl')
  writeFileSync(path, rows.map((row) => JSON.stringify({ sha: 'a'.repeat(40), ...row })).join('\n'))
  return path
}

function switchFile() {
  const dir = mkdtempSync(join(tmpdir(), 'hoa-author-switch-'))
  dirs.push(dir)
  const path = join(dir, 'lane-switch.json')
  writeFileSync(path, JSON.stringify({ lanes: { scarce: writeSwitchState('off', { why: 'test decision', by: 'test', now: 1 }) } }))
  return path
}

// The live cloud switch would reroute mid-difficulty work (point 1438); an absent state file keeps it local.
function noCloudFile() {
  const dir = mkdtempSync(join(tmpdir(), 'hoa-author-cloud-'))
  dirs.push(dir)
  return join(dir, 'cloud-switch.json')
}

function route(records, extra = []) {
  return spawnSync(process.execPath, [script, '--routing', '--point', point, ...extra], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, AUTHOR_REVIEW_RECORDS_FILE: records, LANE_SWITCH_FILE: switchFile(), CLOUD_SWITCH_FILE: noCloudFile() },
  })
}

function examine(records) {
  const cwd = mkdtempSync(join(tmpdir(), 'hoa-author-examination-'))
  dirs.push(cwd)
  return spawnSync(process.execPath, [script, '--point', '727'], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    // Examination intentionally runs before an authoring worktree exists, so
    // it gives the management checkout explicitly instead of asking the live
    // script's source path to override its cwd.
    env: { ...process.env, HOA_REPO_ROOT: root, AUTHOR_REVIEW_RECORDS_FILE: records, LANE_SWITCH_FILE: switchFile(), CLOUD_SWITCH_FILE: noCloudFile() },
  })
}

/** One git call in a temp checkout; loud, because a silent setup failure would
 *  make the assertions below pass for the wrong reason. */
const git = (cwd, ...args) => {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true })
  if (res.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${res.stderr}`)
  return (res.stdout ?? '').trim()
}

/** A real, committed checkout — the index is what these cases are about. */
const gitRepo = () => {
  const dir = mkdtempSync(join(tmpdir(), 'hoa-ledger-index-'))
  dirs.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.email', 'test@example.invalid')
  git(dir, 'config', 'user.name', 'Test')
  writeFileSync(join(dir, 'seed.txt'), 'seed\n')
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'seed')
  return dir
}

describe('commitsSince', () => {
  it('reads a hook-valid Rescue paragraph even when Git does not classify it as a trailer', () => {
    const repo = gitRepo()
    const base = git(repo, 'rev-parse', 'HEAD')
    writeFileSync(join(repo, 'work.txt'), 'checkpoint\n')
    git(repo, 'add', 'work.txt')
    git(
      repo,
      'commit',
      '-q',
      '-m',
      'Checkpoint the parser [skip ci]',
      '-m',
      'Rescue: the author is still testing',
      '-m',
      `Co-Authored-By: ${trailerFor('cross')}`,
    )

    expect(commitsSince(base, { cwd: repo })).toEqual([
      {
        sha: git(repo, 'rev-parse', 'HEAD'),
        subject: 'Checkpoint the parser [skip ci]',
        rescue: 'the author is still testing',
        trailers: trailerFor('cross'),
      },
    ])
  })
})

describe('uncommittedNumstat', () => {
  it('measures the final tracked tree and untracked text and binary files', () => {
    const repo = gitRepo()
    writeFileSync(join(repo, 'seed.txt'), 'seed\nnext\n')
    git(repo, 'add', 'seed.txt')
    writeFileSync(join(repo, 'seed.txt'), 'seed\nnext\nthird\n')
    writeFileSync(join(repo, 'new.txt'), 'one\ntwo')
    writeFileSync(join(repo, 'image.bin'), Buffer.from([0, 1, 2]))

    const dirty = git(repo, 'status', '--porcelain')
    expect(uncommittedSummary({ dirty, numstat: uncommittedNumstat({ cwd: repo }) })).toEqual({
      changedPaths: 3,
      measuredPaths: 3,
      binaryPaths: 1,
      insertions: 4,
      deletions: 0,
    })
  })

  it('counts every file inside a wholly untracked directory', () => {
    const repo = gitRepo()
    mkdirSync(join(repo, 'new-module'))
    writeFileSync(join(repo, 'new-module', 'index.mjs'), 'export const answer = 42\n')
    writeFileSync(join(repo, 'new-module', 'index.test.mjs'), 'it("answers", () => {})\n')

    const dirty = git(repo, 'status', '--porcelain', '-uall')
    expect(uncommittedSummary({ dirty, numstat: uncommittedNumstat({ cwd: repo }) })).toEqual({
      changedPaths: 2,
      measuredPaths: 2,
      binaryPaths: 0,
      insertions: 2,
      deletions: 0,
    })
  })
})

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true })
})

describe('author-delegate records a commission before dispatch', () => {
  it('appends and durably commits the exact point, round and framing once', () => {
    const events = []
    const input = {
      records: [],
      point,
      round: 3,
      framing: AUTHORING_FRAMINGS[0],
      sha: 'b'.repeat(40),
      now: 1_787_130_000_000,
      append: (record) => events.push(['append', record]),
      commit: (record) => events.push(['commit', record]),
    }
    const first = recordAuthoringCommission(input)
    expect(first.written).toBe(true)
    expect(first.record).toMatchObject({
      kind: AUTHORING_COMMISSION_KIND,
      point: Number(point),
      round: 3,
      authorFraming: AUTHORING_FRAMINGS[0],
      sha: 'b'.repeat(40),
      model: CROSS.displayName,
    })
    expect(events.map(([event]) => event)).toEqual(['append', 'commit'])

    const retry = recordAuthoringCommission({ ...input, records: [first.record] })
    expect(retry).toEqual({ written: false, record: first.record })
    expect(events.map(([event]) => event)).toEqual(['append', 'commit'])
  })

  it('records the commissioned lane model while keeping the cross lane as the default', () => {
    const events = []
    const scarce = recordAuthoringCommission({
      records: [],
      point,
      round: 5,
      framing: AUTHORING_FRAMINGS[0],
      sha: 'f'.repeat(40),
      model: SCARCE.retired[0],
      now: 1_787_130_000_000,
      append: (record) => events.push(record),
      commit: () => {},
    })
    expect(scarce.record.model).toBe(SCARCE.retired[0])
    expect(events[0]).toMatchObject({ model: SCARCE.retired[0] })

    const cross = recordAuthoringCommission({
      records: [],
      point,
      round: 0,
      sha: 'a'.repeat(40),
      now: 1_787_130_000_000,
      append: () => {},
      commit: () => {},
    })
    expect(cross.record.model).toBe(CROSS.displayName)
  })

  it('refuses to reuse one round under a different lane model', () => {
    expect(() =>
      recordAuthoringCommission({
        records: [{ kind: AUTHORING_COMMISSION_KIND, point: Number(point), round: 5, authorFraming: '', model: SCARCE.retired[0] }],
        point,
        round: 5,
        sha: 'a'.repeat(40),
      }),
    ).toThrow(/different lane model/)
  })

  it('leaves the ledger byte-identical when the commit that seals the append fails', () => {
    // THE HALF-STATE THE RECORD EXISTS TO PREVENT (point 780). A commission that
    // aborts before the authoring starts must not leave a line claiming it ran:
    // two governing rules count rounds out of this append-only file.
    const dir = mkdtempSync(join(tmpdir(), 'hoa-commission-rollback-'))
    dirs.push(dir)
    const ledger = join(dir, 'mechanism-reviews.jsonl')
    const priorLine = `${JSON.stringify({ sha: 'a'.repeat(40), kind: 'note' })}\n`
    writeFileSync(ledger, priorLine)
    const before = readFileSync(ledger)

    const input = {
      records: [],
      point,
      round: 0,
      framing: AUTHORING_FRAMINGS[0],
      sha: 'b'.repeat(40),
      now: 1_787_130_000_000,
      append: (record) => appendFileSync(ledger, `${JSON.stringify(record)}\n`),
      commit: () => {
        throw new Error('git add -- … is outside repository')
      },
      rollback: () => writeFileSync(ledger, before),
    }
    expect(() => recordAuthoringCommission(input)).toThrow(/outside repository/)
    expect(readFileSync(ledger)).toEqual(before)
    expect(readFileSync(ledger, 'utf8')).toBe(priorLine)

    // …and the SAME commission succeeds once the commit can run, so the rollback
    // undoes the append rather than poisoning the round.
    const sealed = recordAuthoringCommission({ ...input, commit: () => {}, rollback: () => {} })
    expect(sealed.written).toBe(true)
    expect(readFileSync(ledger, 'utf8').trim().split('\n')).toHaveLength(2)
  })

  it('undoes a PART-WAY append too, not only a failing commit', () => {
    // Finding 3 of the cross-vendor review: the append sat outside the try, so a
    // write that died half-way left a fragment in the append-only ledger and
    // never reached the undo at all.
    const undone = []
    expect(() =>
      recordAuthoringCommission({
        records: [],
        point,
        round: 0,
        framing: AUTHORING_FRAMINGS[0],
        sha: 'b'.repeat(40),
        now: 1_787_130_000_000,
        append: () => {
          throw new Error('ENOSPC half a line')
        },
        commit: () => undone.push('commit'),
        rollback: () => undone.push('rollback'),
      }),
    ).toThrow(/ENOSPC/)
    expect(undone).toEqual(['rollback'])
  })

  it('reports the failed undo BESIDE the failure that caused it', () => {
    expect(() =>
      recordAuthoringCommission({
        records: [],
        point,
        round: 0,
        framing: AUTHORING_FRAMINGS[0],
        sha: 'b'.repeat(40),
        now: 1_787_130_000_000,
        append: () => {},
        commit: () => {
          throw new Error('is outside repository')
        },
        rollback: () => {
          throw new Error('read-only file system')
        },
      }),
    ).toThrow(/is outside repository[\s\S]*could not be restored[\s\S]*read-only file system/)
  })

  it('restores the working tree AND the index with the production undo', () => {
    // FINDING 4 OF THE CROSS-VENDOR REVIEW: the case above injects its own undo,
    // so it can never see the half that actually bit — `git add` had already
    // STAGED the appended line, and a working-tree-only restore left it there
    // for the next commit in that worktree to carry. This drives the REAL pair
    // against a REAL index.
    const repo = gitRepo()
    const ledger = join(repo, '.claude', 'mechanism-reviews.jsonl')
    mkdirSync(dirname(ledger), { recursive: true })
    const priorLine = `${JSON.stringify({ sha: 'a'.repeat(40), kind: 'note' })}\n`
    writeFileSync(ledger, priorLine)
    git(repo, 'add', '--', ledger)
    git(repo, 'commit', '-q', '-m', 'ledger')

    const before = ledgerSnapshot(ledger, { cwd: repo })
    expect(before.staged).toMatch(/mechanism-reviews\.jsonl$/)

    appendFileSync(ledger, `${JSON.stringify({ sha: 'b'.repeat(40), kind: 'authoring-commission' })}\n`)
    git(repo, 'add', '--', ledger)
    expect(git(repo, 'diff', '--cached', '--name-only')).toContain('mechanism-reviews.jsonl')

    restoreLedger(before)
    expect(readFileSync(ledger, 'utf8')).toBe(priorLine)
    expect(git(repo, 'diff', '--cached', '--name-only')).toBe('')
    expect(git(repo, 'status', '--porcelain')).toBe('')
  })

  it('leaves neither file nor index behind when the ledger did not exist before', () => {
    const repo = gitRepo()
    const ledger = join(repo, '.claude', 'mechanism-reviews.jsonl')
    mkdirSync(dirname(ledger), { recursive: true })

    const before = ledgerSnapshot(ledger, { cwd: repo })
    expect(before.bytes).toBe(null)
    expect(before.staged).toBe('')

    writeFileSync(ledger, `${JSON.stringify({ sha: 'c'.repeat(40) })}\n`)
    git(repo, 'add', '--', ledger)
    expect(git(repo, 'diff', '--cached', '--name-only')).toContain('mechanism-reviews.jsonl')

    restoreLedger(before)
    expect(existsSync(ledger)).toBe(false)
    expect(git(repo, 'diff', '--cached', '--name-only')).toBe('')
    expect(git(repo, 'status', '--porcelain')).toBe('')
  })

  it('unstages by the name git really holds, in a checkout whose path ends in a space', () => {
    // Round 2 of the cross-vendor review: the undo asked for the toplevel
    // through a helper that TRIMS, so in such a checkout it computed a
    // different name and left the staged ledger behind.
    const outer = mkdtempSync(join(tmpdir(), 'hoa-ledger-space-'))
    dirs.push(outer)
    const repo = join(outer, 'checkout ')
    mkdirSync(repo, { recursive: true })
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'config', 'user.email', 'test@example.invalid')
    git(repo, 'config', 'user.name', 'Test')
    writeFileSync(join(repo, 'seed.txt'), 'seed\n')
    git(repo, 'add', '-A')
    git(repo, 'commit', '-q', '-m', 'seed')

    const ledger = join(repo, '.claude', 'mechanism-reviews.jsonl')
    mkdirSync(dirname(ledger), { recursive: true })
    const before = ledgerSnapshot(ledger, { cwd: repo })
    expect(before.bytes).toBe(null)

    writeFileSync(ledger, `${JSON.stringify({ sha: 'e'.repeat(40) })}\n`)
    git(repo, 'add', '--', ledger)
    expect(git(repo, 'diff', '--cached', '--name-only')).toContain('mechanism-reviews.jsonl')

    restoreLedger(before)
    expect(existsSync(ledger)).toBe(false)
    expect(git(repo, 'diff', '--cached', '--name-only')).toBe('')
  })

  it('refuses the transaction when the ledger cannot be read at all', () => {
    // …rather than calling it absent and letting the undo delete it. A
    // directory in the ledger's place is an unreadable file that is NOT missing.
    const repo = gitRepo()
    const ledger = join(repo, '.claude', 'mechanism-reviews.jsonl')
    mkdirSync(ledger, { recursive: true })
    expect(() => ledgerSnapshot(ledger, { cwd: repo })).toThrow(/cannot read the ledger/)
  })

  it('refuses to rewrite the framing already recorded for a round', () => {
    const prior = {
      kind: AUTHORING_COMMISSION_KIND,
      point: Number(point),
      round: 3,
      authorFraming: AUTHORING_FRAMINGS[0],
    }
    expect(() =>
      recordAuthoringCommission({
        records: [prior],
        point,
        round: 3,
        framing: AUTHORING_FRAMINGS[1],
        sha: 'b'.repeat(40),
      }),
    ).toThrow(/different framing/)
  })
})

describe('author-delegate routing reads unsuccessful rounds from the review ledger', () => {
  it('reports zero and uses the ordinary lane when the point has no review record', () => {
    const result = route(ledger([]))
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`point ${point} → cross`)
    expect(result.stdout).toContain('review record: 0 unsuccessful round(s)')
  })

  it('derives N non-passing reviews and holds the lane while the switch refuses the scarce lane', () => {
    const rows = Array.from({ length: SCARCE_ESCALATION_ROUNDS }, (_, round) => ({
      point: Number(point),
      mode: 'review',
      verdict: 'do-not-merge',
      ...(round > 1 ? { authorFraming: AUTHORING_FRAMINGS[round % AUTHORING_FRAMINGS.length] } : {}),
    }))
    rows.splice(SCARCE_ESCALATION_ROUNDS - 1, 0, {
      point: Number(point),
      mode: 'review',
      verdict: 'merge',
      specExamination: 'sound',
      evidence: 'the specification is coherent and the difficulty is real',
    })
    rows.unshift({ point: Number(point), mode: 'review', verdict: 'merge' })
    const result = route(ledger(rows))
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`point ${point} → cross`)
    expect(result.stdout).toContain('node scripts/lane-switch.mjs --status')
    expect(result.stdout).toContain(
      `review record: ${SCARCE_ESCALATION_ROUNDS} unsuccessful round(s); ${SCARCE_ESCALATION_ROUNDS} fresh attempt(s)`,
    )
    expect(result.stdout).toContain(`round 2: framing — ${AUTHORING_FRAMINGS[0]}`)
    expect(result.stdout).toContain('spec examination: sound')
  })

  it('reports an unframed later review as a repeat and does not advance the lane', () => {
    const rows = []
    for (let round = 0; round < SCARCE_ESCALATION_ROUNDS; round += 1) {
      if (round > 1) {
        rows.push({ point: Number(point), kind: AUTHORING_COMMISSION_KIND, round, authorFraming: '' })
      }
      rows.push({ point: Number(point), mode: 'review', verdict: 'do-not-merge' })
    }
    const result = route(ledger(rows))
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`point ${point} → cross`)
    expect(result.stdout).toContain(`${SCARCE_ESCALATION_ROUNDS} unsuccessful round(s); 2 fresh attempt(s)`)
    expect(result.stdout).toContain('REPEAT — no author framing was recorded')
  })

  it('keeps all reviews from before commission receipts in the round count', () => {
    const rows = Array.from({ length: 11 }, () => ({
      point: Number(point),
      mode: 'review',
      verdict: 'do-not-merge',
    }))
    const result = route(ledger(rows))
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`point ${point} → cross`)
    expect(result.stdout).toContain('11 unsuccessful round(s); 11 fresh attempt(s)')
  })

  it('accepts an explicit numeric override for history outside the ledger', () => {
    const result = route(ledger([]), ['--rounds', String(SCARCE_ESCALATION_ROUNDS)])
    expect(result.status, result.stderr).toBe(0)
    // The override still carries the count; only the lane change is withheld.
    expect(result.stdout).toContain(`point ${point} → cross`)
    expect(result.stdout).toContain('node scripts/lane-switch.mjs --status')
  })

  it('turns the override immediately before the threshold into the examination step', () => {
    const result = route(ledger([]), ['--rounds', String(SCARCE_ESCALATION_ROUNDS - 1)])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('next step: spec-examination')
    expect(result.stdout).toContain(`threshold of ${SCARCE_ESCALATION_ROUNDS}`)
  })

  it('rejects a numeric spelling that cannot be represented as an integer', () => {
    const result = route(ledger([]), ['--rounds', '9'.repeat(400)])
    expect(result.status).toBe(2)
    expect(result.stderr).toContain('--rounds needs a non-negative integer')
  })
})

describe('author-delegate examination does not require an authoring worktree', () => {
  it('prints the read-only examination packet before branch and worktree readiness', () => {
    const records = ledger(
      Array.from({ length: SCARCE_ESCALATION_ROUNDS - 1 }, () => ({
        point: 727,
        mode: 'review',
        verdict: 'do-not-merge',
      })),
    )
    const result = examine(records)
    expect(result.status, result.stderr).toBe(4)
    expect(result.stdout).toContain('SPEC EXAMINATION REQUIRED')
    expect(result.stdout).toContain('SPEC EXAMINATION FOR WORK-ORDER POINT 727')
    expect(result.stderr).not.toContain('refusing to start')
  })
})

describe('pushBranch and the fast gate', () => {
  /** A repo whose `origin` is a real bare remote, with a pre-push hook that
   *  records that it ran and then REFUSES — the cheap stand-in for the fast
   *  gate, which on 04.09.2026 took 3 min 20 s and so was SIGKILLed at the 60 s
   *  bound on every one of six checkpoint pushes. */
  const repoWithRefusingHook = () => {
    const remote = mkdtempSync(join(tmpdir(), 'hoa-push-remote-'))
    dirs.push(remote)
    git(remote, 'init', '-q', '--bare', '-b', 'main')
    const repo = gitRepo()
    git(repo, 'remote', 'add', 'origin', remote)
    const ran = join(repo, 'hook-ran.txt')
    const hooks = join(repo, '.git', 'hooks')
    mkdirSync(hooks, { recursive: true })
    writeFileSync(join(hooks, 'pre-push'), `#!/bin/sh\necho ran >> ${JSON.stringify(ran)}\nexit 1\n`, { mode: 0o755 })
    return { repo, remote, ran }
  }

  it('bypasses the pre-push gate for a checkpoint push, so the checkpoint reaches the remote', () => {
    const { repo, remote, ran } = repoWithRefusingHook()

    expect(pushBranch('main', { cwd: repo, verify: false }).ok).toBe(true)
    expect(existsSync(ran)).toBe(false)
    expect(git(remote, 'rev-parse', 'main')).toBe(git(repo, 'rev-parse', 'HEAD'))
  })

  it('still runs the gate on the final push, so a red one keeps the branch off the remote', () => {
    const { repo, ran } = repoWithRefusingHook()

    expect(pushBranch('main', { cwd: repo }).ok).toBe(false)
    expect(readFileSync(ran, 'utf8')).toContain('ran')
  })
})

describe('author-delegate --lane: one command for every authoring lane', () => {
  function laneFixture(state = 'on', routing = { setting: 'prefer-cross' }) {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-author-lane-cli-'))
    dirs.push(dir)
    const records = join(dir, 'reviews.jsonl')
    const laneSwitch = join(dir, 'lane-switch.json')
    const findings = join(dir, 'findings.md')
    const laneRouting = join(dir, 'lane-routing.json')
    writeFileSync(laneRouting, JSON.stringify(routing))
    writeFileSync(records, '')
    writeFileSync(laneSwitch, JSON.stringify({ lanes: { scarce: writeSwitchState(state, { why: 'test decision', by: 'test', now: 1 }) } }))
    writeFileSync(findings, 'F1 | scripts/a.mjs | retain the invariant\n')
    return { records, laneSwitch, findings, laneRouting }
  }

  function runLane(args, state = 'on', routing) {
    const files = laneFixture(state, routing)
    return spawnSync(process.execPath, [script, ...args.map((arg) => (arg === '<findings>' ? files.findings : arg))], {
      cwd: root,
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, AUTHOR_REVIEW_RECORDS_FILE: files.records, LANE_SWITCH_FILE: files.laneSwitch, LANE_ROUTING_FILE: files.laneRouting, CLOUD_SWITCH_FILE: noCloudFile() },
    })
  }

  it('prints the lane-aware usage in runtime help', () => {
    const result = runLane(['--lane', 'scarce', '--help'])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('usage: node scripts/author-delegate.mjs [--lane <cross|scarce>] --point <N>')
    // The literal usage (harvested into the command index) names exactly the authoring lanes.
    expect(result.stdout).toContain(`[--lane <${AUTHOR_ROLES.join('|')}>]`)
    expect(result.stdout).toContain(`${SCARCE.displayName} AUTHORS the point`)
    expect(result.stdout).toContain('local/<point>-scarce-author.log')
  })

  it('refuses a lane with no authoring path', () => {
    const result = runLane(['--lane', 'main', '--point', '1', '--dry-run'])
    expect(result.status).toBe(2)
    expect(result.stderr).toContain('the main lane has no authoring path here')
  })

  it('names the serving command in the shared routing report', () => {
    const result = runLane(['--routing', '--point', '834', '--rounds', String(SCARCE_ESCALATION_ROUNDS)])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`point 834 → scarce (${SCARCE.displayName})`)
    expect(result.stdout).toContain('commission: node scripts/author-delegate.mjs --lane scarce --point 834')
  })

  it('redirects a cross-lane dry-run to the scarce lane instead of refusing it', () => {
    const result = runLane(['--lane', 'cross', '--point', '834', '--rounds', String(SCARCE_ESCALATION_ROUNDS), '--dry-run'])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stderr).toContain('node scripts/author-delegate.mjs --lane scarce --point 834')
    expect(result.stderr).not.toContain(`not to ${CROSS.displayName}`)
  })

  it('takes the lane the routing decides when none is named', () => {
    const result = runLane(['--point', '999991', '--rounds', String(SCARCE_ESCALATION_ROUNDS), '--findings', '<findings>', '--dry-run'])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stderr).toContain(`lane verdict for point 999991: scarce (${SCARCE.displayName})`)
    expect(result.stdout).toContain(`claude -p <the prompt> --model ${SCARCE.modelId} --output-format json`)
  })

  it('prints a no-fallback scarce-lane commission with the correct prompt and reviewer', () => {
    const result = runLane([
      '--lane',
      'scarce',
      '--point',
      '999991',
      '--rounds',
      String(SCARCE_ESCALATION_ROUNDS),
      '--findings',
      '<findings>',
      '--dry-run',
    ])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`claude -p <the prompt> --model ${SCARCE.modelId} --output-format json`)
    expect(result.stdout).not.toContain('--fallback-model')
    expect(result.stdout).toContain(`as ${SCARCE.displayName}`)
    expect(result.stdout).toContain(`Co-Authored-By: ${trailerFor('scarce')}`)
    expect(result.stdout).toContain(`A session on ${CROSS.displayName} then REVIEWS`)
    expect(result.stdout).toContain('Do NOT push, do NOT merge')
  })

  it('prints the cross-lane codex commission with the record\'s reasoning effort', () => {
    const result = runLane(['--lane', 'cross', '--point', '999991', '--findings', '<findings>', '--dry-run', '--anyway'])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(`codex exec --color never --dangerously-bypass-approvals-and-sandbox -m ${CROSS.modelId} -c model_reasoning_effort=${CROSS.reasoningEffort}`)
    expect(result.stdout).toContain(`Co-Authored-By: ${trailerFor('cross')}`)
  })

  it('commissions offload work only in the tool-enabled cross-lane prompt', () => {
    const args = ['--point', '999991', '--findings', '<findings>', '--dry-run', '--anyway']
    const cross = ['--lane', 'cross', ...args]
    const offload = runLane(cross, 'on', { setting: 'offload' })
    expect(offload.status, offload.stderr).toBe(0)
    expect(offload.stdout).toContain('Run the covering browser tier suites')
    expect(offload.stdout).toContain('Collect test, CI and picture evidence paths and prepare the board update text.')
    expect(offload.stdout).toContain('When a run is red, diagnose it.')
    expect(offload.stdout).toContain('The main chain keeps the bundle LARGE on main, the picture verdict, landing and board publication.')
    expect(offload.stdout).toContain(`A session on ${MAIN.displayName} then REVIEWS`)
    expect(offload.stdout).not.toContain('suites are NOT yours to run')

    const outage = { outage: 'unreachable', since: Date.now(), probeAt: Date.now() + 600_000 }
    for (const [command, routing] of [
      [cross, { setting: 'prefer-cross' }],
      [cross, { setting: 'offload', fallback: outage }],
      [['--lane', 'scarce', ...args], { setting: 'offload' }],
    ]) {
      const result = runLane(command, 'on', routing)
      expect(result.status, result.stderr).toBe(0)
      expect(result.stdout).toContain('suites are NOT yours to run')
      expect(result.stdout).not.toContain('Collect test, CI and picture evidence paths')
    }
  })

  it('does not let --anyway bypass the shared lane switch', () => {
    const result = runLane(
      ['--lane', 'scarce', '--point', '999991', '--rounds', String(SCARCE_ESCALATION_ROUNDS), '--findings', '<findings>', '--anyway', '--dry-run'],
      'off',
    )
    expect(result.status).toBe(3)
    expect(result.stderr).toContain(`${SCARCE.displayName} is switched off`)
  })
})
