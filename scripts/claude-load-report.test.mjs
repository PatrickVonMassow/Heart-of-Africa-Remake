import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { runClaudeLoad, wantsClaudeLoad } from './claude-load-report.mjs'
import { withoutGitLocalEnvironment } from './repo-paths.mjs'

const since = Date.parse('2026-12-01')
const until = Date.parse('2026-12-08')
const first = 'abcdefa'.padEnd(40, '0')
const second = 'abcdefb'.padEnd(40, '0')
const entryPoint = resolve('scripts/measure-task-cost.mjs')

function fixtureGit(cwd) {
  const env = withoutGitLocalEnvironment()
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', windowsHide: true })
  git('init', '-q', '--template=', '-b', 'main')
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '-q', '--allow-empty', '-m', 'Fixture')
  return git
}

function commandReport(cwd, args) {
  const output = execFileSync(process.execPath, [entryPoint, ...args, '--json'], {
    cwd, env: { ...withoutGitLocalEnvironment(), HOA_REPO_ROOT: cwd }, encoding: 'utf8', windowsHide: true,
  })
  return JSON.parse(output)
}

function withTranscripts(run) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-claude-load-'))
    vi.stubEnv('MEASURE_TRANSCRIPTS_DIR', dir)
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const record = (at, row) => ({ timestamp: new Date(since + at).toISOString(), sessionId: 'session', ...row })
    const assistant = (id, offset, cache, requestRef, content = []) => record(offset, {
      type: 'assistant', gitBranch: 'feat/42-test', requestRef,
      message: {
        id, model: 'claude-test', content,
        usage: { input_tokens: 10, cache_creation_input_tokens: cache, cache_creation: { ephemeral_5m_input_tokens: cache } },
      },
    })
    const shape = (offset, hash, name) => record(offset, {
      type: 'api-request-shape', shapeHash: hash, shape: { tools: [{ name }] },
    })
    const request = (offset, id, hash) => record(offset, { type: 'api-request', id, shapeHash: hash })
    const rows = [
      shape(-30, 'old', 'Read'), request(-25, 'old-request', 'old'), assistant('prewindow', -20, 2, 'old-request'),
      shape(1, 'new', 'Bash'), request(2, 'new-request', 'new'),
      assistant('one', 3, 5, 'new-request'), assistant('one', 4, 9, 'new-request'),
      record(5, { type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: [
        '── verify receipt ── verify settlement ── GREEN (exit 0)',
        '   suites:  settlement',
        '   backend: WebGPU',
        '   HEAD:    abcdefa (feat/42-test)',
        'recorded: abcdefa "Try the fix" reviewed by Reviewer → merge-with-fixes (review)',
        'recorded: abcdefb "Finish the fix" reviewed by Reviewer → merge (review)',
      ].join('\n') }] } }),
      assistant('two', 6, 8, 'new-request'),
      assistant('three', 9, 0, 'new-request'),
    ]
    writeFileSync(join(dir, 'fixture.jsonl'), rows.map((row) => JSON.stringify(row)).join('\n'))
    const readMerges = vi.fn(() => [
      { sha: 'merge1', subject: "Merge branch 'feat/42-test'", mergedAt: since + 8, commits: [first, second] },
      { sha: 'merge2', subject: "Merge branch 'feat/43-other'", mergedAt: until, commits: [] },
    ])
    try {
      await run({ repoRoot: dir, readMerges, log, readingsPath: join(dir, 'usage-readings.json'), verificationDir: join(dir, 'verify-logs') })
    } finally {
      log.mockRestore()
      vi.unstubAllEnvs()
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

describe('Claude load command', () => {
  const args = ['--since=2026-12-01', '--until', '2026-12-08', '--phase', 'Sol-driven suites']

  it('keeps the existing report flags on the existing path', () => {
    expect(wantsClaudeLoad(['--git-since', '2026-12-01', '--json'])).toBe(false)
    expect(wantsClaudeLoad(args)).toBe(true)
  })

  it('runs through the task-cost script entry point with isolated git and local inputs', withTranscripts(({ repoRoot }) => {
    fixtureGit(repoRoot)
    expect(commandReport(repoRoot, ['--since=2999-12-01', '--until=2999-12-08'])).toMatchObject({
      phase: 'baseline', mainSession: { calls: 0 }, landed: [],
    })
  }))

  it('uses shared readings from a linked worktree and honors an explicit path', withTranscripts(({ repoRoot }) => {
    const git = fixtureGit(repoRoot)
    const worktree = join(repoRoot, 'worktree')
    git('worktree', 'add', '-q', '--detach', worktree, 'main')
    mkdirSync(join(repoRoot, 'local'))
    mkdirSync(join(worktree, 'local'))
    writeFileSync(join(worktree, 'local', 'usage-readings.json'), 'invalid')
    const reading = { at: '2026-12-02', claudeWeeklyPct: 90, openaiReservePct: 40, resetAt: '2026-12-09' }
    writeFileSync(join(repoRoot, 'local', 'usage-readings.json'), JSON.stringify([reading]))
    writeFileSync(join(worktree, 'override.json'), JSON.stringify([{ ...reading, claudeWeeklyPct: 70 }]))

    expect(commandReport(worktree, args).usageReadings).toMatchObject({ count: 1, latest: { claudeWeeklyPct: 90 } })
    expect(commandReport(worktree, [...args, '--usage-readings', 'override.json']).usageReadings)
      .toMatchObject({ count: 1, latest: { claudeWeeklyPct: 70 } })
  }))

  it('joins real transcript row shapes to landed commits and prints missing readings', withTranscripts(async (io) => {
    await runClaudeLoad([...args, '--json'], io)
    const report = JSON.parse(io.log.mock.calls[0][0])
    expect(io.readMerges).toHaveBeenCalledWith({
      since: '2026-12-01T00:00:00.000Z', until: '2026-12-08T00:00:00.000Z', includeCommits: true,
    })
    expect(report).toMatchObject({
      since, until, phase: 'Sol-driven suites',
      mainSession: { calls: 3, cacheWrite: 17 },
      unmatchedMainCalls: 1,
      cacheWrites: {
        writtenByTtl: { fiveMinutes: 17, oneHour: 0, unknown: 0 },
        causes: { toolsetChange: { tokens: 9 }, unattributed: { tokens: 8 } },
      },
      landed: [{ point: 42, kind: 'render', calls: 2, observedReworkRounds: 1, reviewReceipts: 2, contextGrowth: -1 }],
      usageReadings: { count: 0 },
    })
    await runClaudeLoad(args, io)
    expect(io.log).toHaveBeenCalledWith('\nPlan quota: no readings')
  }))

  it('excludes a response that started before the window even when another response intervenes', withTranscripts(async (io) => {
    const row = (at, id, model, cacheWrites, content) => ({
      type: 'assistant', timestamp: new Date(at).toISOString(), sessionId: 'session', gitBranch: 'feat/42-test',
      message: { id, model, usage: { cache_creation_input_tokens: cacheWrites }, content },
    })
    const rows = [
      row(since - 2, 'straddles', 'old', 2),
      row(since - 1, 'predecessor', 'current', 0),
      row(since, 'straddles', 'old', 9, [{ type: 'tool_use', id: 'tool', name: 'Bash' }]),
      row(since + 1, 'inside', 'current', 4),
      row(until, 'cutoff', 'other', 20),
    ]
    writeFileSync(join(io.repoRoot, 'fixture.jsonl'), rows.map((item) => JSON.stringify(item)).join('\n'))
    await runClaudeLoad([...args, '--json'], io)
    expect(JSON.parse(io.log.mock.lastCall[0])).toMatchObject({
      mainSession: { calls: 1, cacheWrite: 4 },
      landed: [{ point: 42, calls: 1 }],
      cacheWrites: { total: 4, causes: { modelSwitch: { tokens: 0 }, unattributed: { tokens: 4 } } },
    })
  }))

  it('uses existing browser records to classify work verified outside Claude', withTranscripts(async (io) => {
    const verificationDir = join(io.repoRoot, 'run-records')
    mkdirSync(verificationDir)
    const head = 'fedcba9'.padEnd(40, '0')
    const run = { status: 'finished', exitCode: 0, suites: ['benchmark'], head, branch: 'feat/44-record', finishedAt: since - 1 }
    writeFileSync(join(verificationDir, 'completed.run.json'), JSON.stringify(run))
    const pending = 'fedcbaa'.padEnd(40, '0')
    writeFileSync(join(verificationDir, 'pending.run.json'), JSON.stringify({
      ...run, head: pending, branch: 'feat/45-pending', status: 'running',
    }))
    const readMerges = () => [
      { sha: 'merge1', subject: "Merge branch 'feat/44-record'", mergedAt: since + 9, commits: [head] },
      { sha: 'merge2', subject: "Merge branch 'feat/45-pending'", mergedAt: since + 8, commits: [pending] },
    ]
    await runClaudeLoad([...args, '--json'], { ...io, readMerges, verificationDir })
    expect(JSON.parse(io.log.mock.calls[0][0]).landed).toMatchObject([
      { point: 44, kind: 'render', calls: 0 },
      { point: 45, kind: 'infra/doc', calls: 0 },
    ])
  }))

  it('fingerprints the bytes actually read, even when a change leaves the figures intact', withTranscripts(async (io) => {
    mkdirSync(io.verificationDir)
    const record = join(io.verificationDir, 'ignored.run.json')
    writeFileSync(record, '{}')
    const readReport = async () => {
      await runClaudeLoad([...args, '--json'], io)
      return JSON.parse(io.log.mock.lastCall[0])
    }

    const original = await readReport()
    expect(await readReport()).toEqual(original)
    expect(original.inputs.transcripts).toEqual({ files: 1, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) })
    expect(original.inputs.browserRunRecords).toEqual({ files: 1, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) })

    writeFileSync(record, '{}\n')
    const changedRecord = await readReport()
    expect(changedRecord.inputs.browserRunRecords.sha256).not.toBe(original.inputs.browserRunRecords.sha256)
    expect(changedRecord.inputs.transcripts).toEqual(original.inputs.transcripts)
    writeFileSync(join(io.repoRoot, 'fixture.jsonl'), '\n', { flag: 'a' })
    const changedTranscript = await readReport()
    expect(changedTranscript.inputs.transcripts.sha256).not.toBe(original.inputs.transcripts.sha256)
    expect(changedTranscript.inputs.browserRunRecords).toEqual(changedRecord.inputs.browserRunRecords)
    expect(changedTranscript.mainSession).toEqual(original.mainSession)
    expect(changedTranscript.landed).toEqual(original.landed)
  }))

  it('reads the optional file and prints both drops separately', withTranscripts(async (io) => {
    const path = join(io.repoRoot, 'manual-readings.json')
    writeFileSync(path, JSON.stringify([
      { at: '2026-12-02', claudeWeeklyPct: 90, openaiReservePct: 40, resetAt: '2026-12-09' },
      { at: '2026-12-07', claudeWeeklyPct: 50, openaiReservePct: 36, resetAt: '2026-12-09' },
    ]))
    await runClaudeLoad([...args, '--usage-readings', path], io)
    expect(io.log).toHaveBeenCalledWith(expect.stringContaining('drop 40 percentage points since 2026-12-02T00:00:00.000Z'))
    expect(io.log).toHaveBeenCalledWith('  Cross-lane reserve: 36%, drop 4 percentage points since 2026-12-02T00:00:00.000Z')
  }))
})
