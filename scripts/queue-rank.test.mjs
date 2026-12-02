// The APPEND GATE's I/O half (point 590): what `scripts/queue-rank.mjs` makes of
// the git states the rank record can be in.
//
// WHY THIS FILE EXISTS (cross-vendor review, ninth pass). The pure layer was
// covered by handing `recordProvenanceFrom` finished booleans, which proves the
// DECISION and nothing about the discovery that produces it — whether an unmerged
// `ls-files --stage` line is read as an entry, whether an intent-to-add stub is
// rejected, whether a committed deletion finds the commit that removed it. The
// git runner is injected, so those output SHAPES are driven here without a
// repository, and the answers are asserted against what the CLI would do.
import { describe, it, expect } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { ACTION_FLAGS, chosenAction, recordProvenance } from './queue-rank.mjs'

const PATH = '.claude/queue-rank.json'
const GOOD = JSON.stringify({ ranked: {}, settled: { at: 't', points: [1, 2] } })
const OK = (stdout = '') => ({ status: 0, stdout, stderr: '' })
const FAIL = { status: 1, stdout: '', stderr: 'no' }

/** A git that answers from a table of `join(' ')`-keyed prefixes; anything not
 *  listed fails, the way git does for an object it does not have. */
const fakeGit =
  (table) =>
  (args) => {
    const key = args.join(' ')
    for (const [prefix, answer] of Object.entries(table)) if (key.startsWith(prefix)) return answer
    return FAIL
  }

describe('the git state the rank record is missing in', () => {
  it('restores from HEAD where HEAD holds a readable copy', () => {
    expect(
      recordProvenance(
        PATH,
        fakeGit({ [`cat-file -e HEAD:${PATH}`]: OK(), [`cat-file -p HEAD:${PATH}`]: OK(GOOD), 'rev-list': OK('') }),
      ),
    ).toEqual({ tracked: true, restore: `git checkout HEAD -- ${PATH}` })
  })

  it('prefers the STAGED copy where both are readable — HEAD can be the staler one', () => {
    // HEAD remembers [1, 2]; the narrowed [1] is staged after 2 closed; 2
    // reopens and the working copy is lost. Restoring HEAD would put 2 back into
    // the baseline and the reopen would never be asked about.
    const out = recordProvenance(
      PATH,
      fakeGit({
        [`cat-file -e HEAD:${PATH}`]: OK(),
        [`cat-file -p HEAD:${PATH}`]: OK(GOOD),
        'ls-files --stage': OK(`100644 bbbbbbb 0\t${PATH}`),
        [`cat-file -p :0:${PATH}`]: OK(JSON.stringify({ ranked: {}, settled: { at: 't', points: [1] } })),
        'rev-list': OK(''),
      }),
    )
    expect(out).toEqual({ tracked: true, restore: `git checkout -- ${PATH}` })
  })

  it('does not name HEAD when HEAD holds the damage itself', () => {
    // Restoring torn bytes hands the caller from one refusal into the next, so
    // the search falls through — here to the commit before the removal.
    const out = recordProvenance(
      PATH,
      fakeGit({
        [`cat-file -e HEAD:${PATH}`]: OK(),
        [`cat-file -p HEAD:${PATH}`]: OK('{"ranked":{'),
        'rev-list': OK('abc1234'),
        [`cat-file -p abc1234^:${PATH}`]: OK(GOOD),
      }),
    )
    expect(out).toEqual({ tracked: true, restore: `git checkout abc1234^ -- ${PATH}` })
  })

  it('reads an UNMERGED index entry as carried, and never as a restore', () => {
    // `ls-files` succeeding proves an entry, not a usable one: stages 1/2/3 are
    // the sides of a conflict. Reading it as "never carried" would hand the
    // removal route back.
    const out = recordProvenance(
      PATH,
      fakeGit({ 'ls-files --stage': OK(`100644 aaaaaaa 2\t${PATH}`), 'rev-list': OK('') }),
    )
    expect(out.tracked).toBe(true)
    expect(out.restore).toBe('')
  })

  it('rejects an intent-to-add stub, whose blob is empty', () => {
    // `git add -N` leaves a stage-0 entry holding the empty blob; restoring it
    // would write a zero-byte record, which the parser reads as TORN.
    const out = recordProvenance(
      PATH,
      fakeGit({ 'ls-files --stage': OK(`100644 e69de29 0\t${PATH}`), [`cat-file -p :0:${PATH}`]: OK(''), 'rev-list': OK('') }),
    )
    expect(out.tracked).toBe(true)
    expect(out.restore).toBe('')
  })

  it('restores from a readable stage-0 entry that was never committed', () => {
    const out = recordProvenance(
      PATH,
      fakeGit({
        'ls-files --stage': OK(`100644 bbbbbbb 0\t${PATH}`),
        [`cat-file -p :0:${PATH}`]: OK(GOOD),
        'rev-list': OK(''),
      }),
    )
    expect(out).toEqual({ tracked: true, restore: `git checkout -- ${PATH}` })
  })

  it('finds the commit that removed a committed record', () => {
    const out = recordProvenance(
      PATH,
      fakeGit({ 'rev-list': OK('deadbeefdeadbeefdeadbeefdeadbeefdeadbeef'), 'cat-file -p deadbeef': OK(GOOD) }),
    )
    expect(out).toEqual({
      tracked: true,
      restore: `git checkout deadbeefdeadbeefdeadbeefdeadbeefdeadbeef^ -- ${PATH}`,
    })
  })

  it('reports NOT carried only where git knows nothing of the path', () => {
    // The one state arming exists for. Every other answer refuses it.
    expect(recordProvenance(PATH, fakeGit({ 'rev-list': OK('') }))).toEqual({
      tracked: false,
      restore: `git checkout HEAD -- ${PATH}`,
    })
  })

  it('fails CLOSED where git answers nothing usable at all, and names no remedy', () => {
    // Not installed, not a repository, a broken index: refusing wrongly costs a
    // message, allowing wrongly is the hole. But nothing was ESTABLISHED here, so
    // no restore is printed either — a command nobody checked is how a refusal
    // walks the caller into the next one.
    const nothing = { tracked: true, restore: '' }
    expect(recordProvenance(PATH, () => FAIL)).toEqual(nothing)
    expect(
      recordProvenance(PATH, () => {
        throw new Error('git exploded')
      }),
    ).toEqual(nothing)
  })
})

// THE DISPATCHER (cross-vendor review, fifth pass). The command grew from one
// action to four, and the flag tests were written one pair at a time — so an
// invocation naming two of them did one and dropped the other silently, and a
// repeated flag answered for the first point while the second stood unanswered.
// Both look exactly like success.
describe('which action an invocation is', () => {
  it('names the single action it was given', () => {
    for (const flag of ACTION_FLAGS) expect(chosenAction([flag, '60', '--why', 'w'])).toBe(flag)
  })
  it('reads NO flag at all as the STATUS question, not as an error', () => {
    expect(chosenAction([])).toBe('')
    expect(chosenAction(undefined)).toBe('')
    expect(chosenAction(['--status'])).toBe('--status')
  })
  it('refuses two actions instead of doing one of them', () => {
    expect(() => chosenAction(['--ranked', '60', '--ahead', '61', '--why', 'w'])).toThrow(
      /--ranked and --ahead are different decisions/,
    )
    expect(() => chosenAction(['--seed-boundary', '--ahead', '60', '--why', 'w'])).toThrow(
      /different decisions/,
    )
    // …and the READ is an action too: left out, it chose the write and dropped
    // the status the caller had also asked for, without a word.
    expect(() => chosenAction(['--status', '--ahead', '60', '--why', 'w'])).toThrow(/different decisions/)
  })
  it('refuses a repeated flag, whose later occurrences nothing would read', () => {
    expect(() => chosenAction(['--ahead', '60', '--ahead', '61', '--why', 'w'])).toThrow(
      /--ahead was given 2 times/,
    )
    expect(() => chosenAction(['--ranked', '60', '--why', 'a', '--why', 'b'])).toThrow(/--why was given 2 times/)
    expect(() => chosenAction(['--ranked', '60', '--origin', 'user', '--origin', 'machine'])).toThrow(
      /--origin was given 2 times/,
    )
  })
})

const cli = resolve(import.meta.dirname, 'queue-rank.mjs')

/** Run the CLI and inspect both the worktree and Git in a throwaway repository. */
function runRank(tasks, before, args, { rejectCommit = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'queue-rank-'))
  const rankPath = join(root, PATH)
  const git = (...args) => {
    const out = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true })
    expect(out.status, out.stderr).toBe(0)
    return out.stdout.trim()
  }
  try {
    mkdirSync(join(root, '.claude'))
    if (before !== null) writeFileSync(rankPath, before)
    writeFileSync(join(root, 'TASKS.md'), tasks)
    git('init', '-q')
    git('config', 'user.name', 'Queue rank test')
    git('config', 'user.email', 'queue-rank@test.local')
    git('config', 'commit.gpgsign', 'false')
    git('config', 'core.hooksPath', '.git/hooks')
    git('add', '--all')
    git('commit', '-qm', 'Initial work order')
    const initialHead = git('rev-parse', 'HEAD')
    writeFileSync(join(root, 'TASKS.md'), tasks + '\n')
    git('add', '--', 'TASKS.md')
    if (rejectCommit) {
      writeFileSync(join(root, '.git/hooks/pre-commit'), '#!/bin/sh\necho "test commit refusal" >&2\nexit 1\n', { mode: 0o755 })
    }
    const out = spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, HOA_REPO_ROOT: root },
    })
    const after = existsSync(rankPath) ? readFileSync(rankPath, 'utf8') : null
    return {
      out,
      unchanged: after === before,
      record: JSON.parse(after),
      rankStatus: git('status', '--porcelain', '--', PATH),
      staged: git('diff', '--cached', '--name-only'),
      committed: git('diff', '--name-only', initialHead, 'HEAD'),
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

describe('`--ranked` refuses a split of a priority point (point 1551)', () => {
  const at = '2026-11-19T00:00:00.000Z'
  const run = (tasks, ranked, args) =>
    runRank(tasks, `${JSON.stringify({ ranked, settled: { at, points: [1542, 1543] } }, null, 2)}\n`, args)

  const order = (...rest) => `# Work order\n\n## Open\n\n- [ ] 1542. Parent.\n- [ ] 1543. Backlog.\n${rest.join('\n')}\n`
  const child = '- [ ] 1549. Part B.\nSplit from 1542 Part B.'
  const parentAhead = { 1542: { at, why: 'user order', origin: 'user', place: 'ahead' } }
  const rankLast = ['--ranked', '1549', '--why', 'host lacks timestamp queries']

  it('exits non-zero with the remedy and writes nothing', () => {
    const { out, unchanged } = run(order(child), parentAhead, rankLast)
    expect(out.status).not.toBe(0)
    expect(out.stderr).toMatch(/split from priority point 1542/)
    expect(out.stderr).toMatch(/--ahead 1549/)
    expect(unchanged).toBe(true)
  })

  it('still records `last` for a split of a `last`-ranked parent', () => {
    const { out, record, rankStatus, staged, committed } = run(order(child), { 1542: { at, why: 'last', place: 'last' } }, rankLast)
    expect(out.status).toBe(0)
    expect(record.ranked[1549].place).toBe('last')
    expect(rankStatus).toBe('')
    expect(staged).toBe('TASKS.md')
    expect(committed).toBe(PATH)
  })

  it('`--status` names the split remedy, not the `--ranked` one', () => {
    const ranked = { ...parentAhead, 1549: { at, why: 'host lacks timestamp queries', place: 'last' } }
    const { out } = run(order(child, '- [ ] 1550. Plain append.'), ranked, ['--status'])
    expect(out.status).toBe(1)
    expect(out.stdout).toMatch(/2 placement decision\(s\) pending: 1549, 1550/)
    expect(out.stdout).toMatch(/SPLIT OF A PRIORITY POINT: point 1549 is split from priority point 1542/)
    expect(out.stdout).toMatch(/--ahead 1549/)
    expect(out.stdout).toMatch(/ {2}1550 stand last because/)
    expect(out.stdout).toMatch(/MOVE the point’s block inside TASKS\.md/)
    expect(out.stdout).toMatch(/record that last is right: node scripts\/queue-rank\.mjs --ranked <N>/)
    expect(out.stdout).not.toMatch(/1549, 1550 stand last because|1549 stand last because/)
  })

  it('ranking another point leaves a held split out of the baseline', () => {
    const ranked = { ...parentAhead, 1549: { at, why: 'host lacks timestamp queries', place: 'last' } }
    const { out, record } = run(order(child, '- [ ] 1550. Plain append.'), ranked, [
      '--ranked',
      '1550',
      '--why',
      'nothing waits on it',
    ])
    expect(out.status).toBe(0)
    expect(record.ranked[1550].place).toBe('last')
    // The baseline never grows while a question stands (settleRecord).
    expect(record.settled.points).toEqual([1542, 1543])
  })

  it('`--ahead` reports the record, and a placement still pending', () => {
    const { out, record, rankStatus, committed } = run(order(child), parentAhead, ['--ahead', '1549', '--why', 'split from 1542'])
    expect(out.status).toBe(0)
    expect(record.ranked[1549].place).toBe('ahead')
    expect(rankStatus).toBe('')
    expect(committed).toBe(PATH)
    expect(out.stdout).toMatch(/recorded that point 1549 belongs BEFORE the release/)
    expect(out.stdout).toMatch(/PLACEMENT STILL PENDING: point 1549/)
  })
})

describe('arming the queue rank record', () => {
  const tasks = '# Work order\n\n## Open\n\n- [ ] 2. First.\n- [ ] 174. Release.\n'

  it.each([
    ['--seed', 'settled', [2, 174]],
    ['--seed-boundary', 'boundary', [2]],
  ])('%s commits a new record before reporting success', (action, field, points) => {
    const { out, record, rankStatus, staged, committed } = runRank(tasks, null, [action, '--why', 'initial order'])
    expect(out.status, out.stderr).toBe(0)
    expect(record[field].points).toEqual(points)
    expect(rankStatus).toBe('')
    expect(staged).toBe('TASKS.md')
    expect(committed).toBe(PATH)
  })

  it.each([null, GOOD])('restores the original rank bytes and index on commit refusal (%s)', (before) => {
    const { out, unchanged, rankStatus, staged, committed } = runRank(
      tasks, before, ['--seed-boundary', '--why', 'initial order'], { rejectCommit: true },
    )
    expect(out.status).toBe(1)
    expect(out.stderr).toContain(`could not commit ${PATH}`)
    expect(out.stderr).toContain('test commit refusal')
    expect(unchanged).toBe(true)
    expect(rankStatus).toBe('')
    expect(staged).toBe('TASKS.md')
    expect(committed).toBe('')
  })
})
