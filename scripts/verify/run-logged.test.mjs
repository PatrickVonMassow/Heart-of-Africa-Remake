// The things about the logging wrapper that a pure test cannot cover: that
// its READING mode never becomes a RUNNING mode, and that a DEFAULT launch
// re-execs itself so the record writer's argv names its log. Written the
// first way, the `--show` branch printed its window and then fell through
// into the spawn — so asking a question about a finished log started a full
// LARGE regression behind the answer. These cases pin the exit paths.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { lastProgressAtFor, logDir } from './run-record.mjs'
import { parseActivityJournal } from '../batch-activity-journal-core.mjs'
import { commandNamesRun } from '../batch-in-flight.mjs'
import { ORDINARY_OUTPUT_BUDGET } from '../tool-output-budget-core.mjs'
import { developmentRunRefusal, echoesLive, MAX_SELECTED_LINES, parseRunLoggedArgs } from './run-logged-args.mjs'

const WRAPPER = join(dirname(fileURLToPath(import.meta.url)), 'run-logged.mjs')

function runShow(args, logDir) {
  return spawnSync(process.execPath, [WRAPPER, ...args], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 20_000,
    env: { ...process.env, VERIFY_LOG_DIR: logDir, VERIFY_NO_WAIT: '1' },
  })
}

describe('run-logged argument budgets', () => {
  it('consumes --again instead of forwarding it to run-all', () => {
    expect(parseRunLoggedArgs(['polish', '--again'])).toMatchObject({
      own: { again: true }, forward: ['polish'],
    })
  })

  it('refuses a development multi-suite call before making a log', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runlogged-refusal-'))
    try {
      const result = runShow(['polish-speech', 'settings', 'enrichments', 'collision'], dir)
      expect(result.status).toBe(1)
      expect(result.stdout).toContain('--section=adult-errands')
      expect(result.stdout).toContain('--no-ladder "<why>"')
      expect(readdirSync(dir)).toEqual([])
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  it('accepts tier commands and rejects the positional empty-section typo', () => {
    for (const args of [[], ['small'], ['large', 'polish', 'settings'], ['polish'], ['polish', '--section=adult-errands']]) {
      expect(developmentRunRefusal(args)).toBeNull()
    }
    expect(developmentRunRefusal(['polish', 'adult-errands', '--section='])).toContain('--section=adult-errands')
  })

  it('admits a covering multi-suite proof with a reason consumed by the wrapper', () => {
    const suites = ['polish', 'settings', 'enrichments', 'collision']
    const { own, forward } = parseRunLoggedArgs([...suites, '--no-ladder', 'final covering proof'])
    expect(forward).toEqual(suites)
    expect(own.noLadder).toBe('final covering proof')
    expect(developmentRunRefusal(forward, own)).toBeNull()
  })

  it.each([[], ['--no-ladder'], ['--no-ladder', ''], ['--no-ladder', '   '], ['--no-ladder', '--quiet']])(
    'keeps the multi-suite refusal without a nonblank reason: %j', (...escape) => {
      const { own, forward } = parseRunLoggedArgs(['polish', 'settings', ...escape])
      expect(developmentRunRefusal(forward, own)).toContain('--no-ladder "<why>"')
    },
  )

  it('does not waive an empty section with the covering-proof escape', () => {
    const { own, forward } = parseRunLoggedArgs([
      'polish', 'adult-errands', '--section=', '--no-ladder', 'final covering proof',
    ])
    expect(developmentRunRefusal(forward, own)).toContain('--section=adult-errands')
  })

  it('clamps both selective reads and verify digest lines before output is assembled', () => {
    const parsed = parseRunLoggedArgs([
      '--tail',
      '999999',
      '--max',
      '999999',
      '--keep',
      '999999',
      'world',
    ])
    expect(parsed.own).toMatchObject({
      tail: MAX_SELECTED_LINES,
      max: MAX_SELECTED_LINES,
      keep: MAX_SELECTED_LINES,
    })
    expect(parsed.forward).toEqual(['world'])
  })
})

describe('run-logged terse output (point 1640)', () => {
  it('echoes only failures live unless --verbose', () => {
    expect(echoesLive('result', 'PASS  world  12 pass')).toBe(false)
    expect(echoesLive('heading', '# lint')).toBe(false)
    expect(echoesLive('result', 'FAIL  world  1 failed')).toBe(true)
    expect(echoesLive('echo', '   FAIL  a check')).toBe(true)
    expect(echoesLive(null, 'noise', { verbose: true })).toBe(false)
    expect(echoesLive('result', 'PASS  world  12 pass', { verbose: true })).toBe(true)
  })

  it('parses --verbose as its own flag, not a forwarded one', () => {
    const parsed = parseRunLoggedArgs(['world', '--verbose'])
    expect(parsed.own.verbose).toBe(true)
    expect(parsed.forward).toEqual(['world'])
  })
})

describe('run-logged --show', () => {
  it('reads a bounded window and starts NOTHING', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runlogged-'))
    const logFile = join(dir, 'sample.log')
    writeFileSync(logFile, ['# heading', 'PASS  docs         7 pass', 'noise', 'ALL GREEN — 1 suites run'].join('\n'))
    const res = runShow(['--show', logFile, '--tail', '2'], dir)
    expect(res.status).toBe(0)
    expect(res.stdout).toContain('ALL GREEN — 1 suites run')
    expect(res.stdout).toContain('(2 not shown)')
    // A run would have written a NEW log into VERIFY_LOG_DIR. Only the fixture is there.
    expect(readdirSync(dir)).toEqual(['sample.log'])
  })

  it('filters with --grep before it tails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runlogged-'))
    const logFile = join(dir, 'red.log')
    writeFileSync(logFile, ['PASS  docs  ok', 'FAIL  world  broke', 'noise', 'FAIL  flow  broke'].join('\n'))
    const res = runShow(['--show', logFile, '--grep', 'FAIL', '--tail', '1'], dir)
    expect(res.status).toBe(0)
    expect(res.stdout).toContain('FAIL  flow  broke')
    expect(res.stdout).not.toContain('FAIL  world')
    expect(readdirSync(dir)).toEqual(['red.log'])
  })

  it('reports a missing log with a non-zero exit, and still starts nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runlogged-'))
    const res = runShow(['--show', join(dir, 'absent.log')], dir)
    expect(res.status).toBe(1)
    expect(res.stdout).toContain('no such log')
    expect(readdirSync(dir)).toEqual([])
  })

  it('keeps an oversized line and caller-raised max inside the absolute output budget', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runlogged-'))
    const logFile = join(dir, 'huge.log')
    writeFileSync(logFile, `HEAD ${'x'.repeat(40_000)} TAIL`)
    const res = runShow(['--show', logFile, '--tail', '999999', '--max', '999999'], dir)
    expect(res.status).toBe(0)
    expect(res.stdout.length).toBeLessThanOrEqual(ORDINARY_OUTPUT_BUDGET)
    expect(res.stdout).toContain('HEAD')
    expect(res.stdout).toContain('TAIL')
    expect(res.stdout).toContain('OMITTED')
    expect(res.stdout).toContain('--tail 120')
    expect(readdirSync(dir)).toEqual(['huge.log'])
  })

  it('bounds an invalid selective query error instead of leaking an exception stack on stderr', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runlogged-'))
    const logFile = join(dir, 'sample.log')
    writeFileSync(logFile, 'one\ntwo\n')
    const res = runShow(['--show', logFile, '--grep', '['], dir)
    expect(res.status).toBe(1)
    expect(res.stderr).toBe('')
    expect(res.stdout).toContain('could not select a log window')
    expect(res.stdout.length).toBeLessThanOrEqual(ORDINARY_OUTPUT_BUDGET)
    expect(readdirSync(dir)).toEqual(['sample.log'])
  })
})

describe('run-logged default launch — the run-identity re-exec (point 700, Sol round 4)', () => {
  it("re-execs itself so the record writer's argv names the log path", () => {
    // VERIFY_LOG_DIR is shared-root-relative (run-record.mjs logDir);
    // local/ is git-ignored, so the fixture leaves no stray file behind.
    const relDir = join('local', `runlogged-reexec-${process.pid}`)
    const dir = logDir({ VERIFY_LOG_DIR: relDir })
    try {
      // An unknown --section dies inside run-all BEFORE anything is built or
      // booted (point 566) — the cheapest real run there is: the wrapper still
      // re-execs, writes its record and closes it with the child's exit code.
      const res = spawnSync(process.execPath, [WRAPPER, 'world', '--section=__no_such_section__'], {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 60_000,
        env: { ...process.env, VERIFY_NO_WAIT: '1', VERIFY_LOG_DIR: relDir, HOA_ACTIVITY_JOURNAL_PATH: join(dir, 'activity.jsonl') },
      })
      expect(res.status, res.stderr).toBe(1) // the shim forwards the child's exit code
      expect(res.stdout).toContain('── tool error digest ── run-logged verify digest')
      const recordName = readdirSync(dir).find((n) => n.endsWith('.run.json'))
      expect(recordName, `log dir held ${readdirSync(dir).join(', ')}`).toBeTruthy()
      const record = JSON.parse(readFileSync(join(dir, recordName), 'utf8'))
      expect(record.status).toBe('finished')
      expect(record.exitCode).toBe(1)
      const journal = parseActivityJournal(readFileSync(join(dir, 'activity.jsonl'), 'utf8'))
      expect(journal.rejected).toEqual([])
      expect(journal.records.map((event) => event.event)).toEqual([
        'verification-start',
        'verification-finish',
      ])
      expect(journal.records).toEqual(journal.records.map(() => expect.objectContaining({
        pid: record.pid,
        cause: 'named-verification-run',
        evidence: expect.objectContaining({
          id: join(dir, recordName),
          recordPath: join(dir, recordName),
          startedAt: record.startedAt,
        }),
      })))
      // The writer's own probed argv (/proc, recorded as evidence) carries the
      // log path it recorded…
      expect(String(record.cmdline)).toContain('--log-file')
      expect(String(record.cmdline)).toContain(record.log)
      // …which is exactly the identity the transfer probe demands — while the
      // identical bare invocation (a recycled pid re-running the default
      // command line) is NOT this run.
      expect(commandNamesRun(record.cmdline, { logPaths: [record.log] })).toBe(true)
      expect(commandNamesRun(`node ${WRAPPER} world --section=__no_such_section__`, { logPaths: [record.log] })).toBe(
        false,
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it(
    'reproduces a signal-killed child instead of flattening it to exit 1 (Sol round 5)',
    async () => {
      if (process.platform === 'win32') return // POSIX signal semantics
      const relDir = join('local', `runlogged-signal-${process.pid}`)
      const dir = logDir({ VERIFY_LOG_DIR: relDir })
      try {
        const shim = spawn(process.execPath, [WRAPPER, 'world', '--section=__no_such_section__'], {
          windowsHide: true,
          stdio: 'ignore',
          env: { ...process.env, VERIFY_NO_WAIT: '1', VERIFY_LOG_DIR: relDir, HOA_ACTIVITY_JOURNAL_PATH: join(dir, 'activity.jsonl') },
        })
        const closed = new Promise((resolvePromise) =>
          shim.on('close', (code, signal) => resolvePromise({ code, signal })),
        )
        // Poll on the CONDITION, not a wall clock: the record is written by
        // the re-exec'd child BEFORE it spawns the runner, so the pid inside
        // it is alive the moment the file exists.
        const deadline = Date.now() + 30_000
        let childPid = null
        while (childPid === null && Date.now() < deadline) {
          try {
            const name = readdirSync(dir).find((n) => n.endsWith('.run.json'))
            if (name) childPid = JSON.parse(readFileSync(join(dir, name), 'utf8')).pid ?? null
          } catch {
            /* not written yet */
          }
          if (childPid === null) await new Promise((r) => setTimeout(r, 10))
        }
        expect(childPid, 'the run record never appeared').toBeTruthy()
        // SIGKILL cannot be forwarded or caught — the child dies BY SIGNAL.
        process.kill(childPid, 'SIGKILL')
        const { code, signal } = await closed
        // The shim reproduces the termination: killed by the same signal,
        // never recorded as an ordinary exit-1 failed run.
        expect(signal).toBe('SIGKILL')
        expect(code).toBe(null)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
    60_000,
  )
})

// ASTRA REVIEW ROUNDS 6 TO 9 — the mark is opened ONCE and held, so it cannot
// start failing halfway through a run while the log carries on. A directory that
// will take no new entry is exactly that case.
describe('the progress mark survives a directory that takes no new file', () => {
  it('keeps moving its mark, and leaves the log uncorrupted', () => {
    const relDir = join('local', `runlogged-markhold-${process.pid}`)
    const dir = logDir({ VERIFY_LOG_DIR: relDir })
    const relLog = join(dir, 'markhold.log')
    try {
      mkdirSync(dir, { recursive: true })
      const res = spawnSync(process.execPath, [WRAPPER, 'world', '--section=__no_such_section__', '--log-file', relLog], {
        windowsHide: true,
        encoding: 'utf8',
        timeout: 60_000,
        env: { ...process.env, VERIFY_NO_WAIT: '1', VERIFY_LOG_DIR: relDir, HOA_ACTIVITY_JOURNAL_PATH: join(dir, 'activity.jsonl') },
      })
      expect(res.status, res.stderr).toBe(1)
      // WHAT THIS LEVEL CAN SHOW, and what it leaves to the unit contract
      // (Astra coverage pass): here, that a real wrapper run opens the mark
      // BESIDE its log, that the reader resolves the run's progress to that
      // mark, and that nothing of the writer's own reaches the log — the whole
      // reason the held descriptor replaced a fallback that wrote into it. That
      // the mark keeps MOVING, and keeps moving when the directory will take no
      // new entry, is `openProgressMark`'s own test in run-record.test.mjs: it
      // needs a run longer than the writer's one-minute throttle, which this
      // deliberately instant failure is not.
      expect(readdirSync(dir)).toContain('markhold.log.progress')
      expect(readFileSync(relLog, 'utf8')).not.toContain('sign of life')
      const markAt = statSync(`${relLog}.progress`).mtimeMs
      const logAt = statSync(relLog).mtimeMs
      // The newest of the run's own two writings, and nothing else.
      expect(lastProgressAtFor({ logPath: relLog })).toBe(Math.max(markAt, logAt))
      const record = JSON.parse(readFileSync(join(dir, readdirSync(dir).find((n) => n.endsWith('.run.json'))), 'utf8'))
      expect(markAt).toBeGreaterThanOrEqual(record.startedAt - 1000)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('the ladder escape carries a REASON', () => {
  it('reads the reason that follows it', () => {
    const { own, forward } = parseRunLoggedArgs(['polish', '--no-ladder', 'no section covers a boot path'])
    expect(own.noLadder).toBe('no section covers a boot path')
    expect(forward).toEqual(['polish'])
  })

  it('does not swallow the NEXT OPTION as its reason', () => {
    // `--no-ladder --quiet` used to waive the ladder with "--quiet" recorded as
    // the explanation — an explanation nobody wrote, which is the one thing the
    // reason exists to prevent. An empty reason leaves the refusal standing.
    const { own, forward } = parseRunLoggedArgs(['polish', '--no-ladder', '--quiet'])
    expect(own.noLadder).toBe('')
    expect(own.quiet).toBe(true)
    expect(forward).toEqual(['polish'])
  })

  it('is empty when it ends the command line', () => {
    expect(parseRunLoggedArgs(['polish', '--no-ladder']).own.noLadder).toBe('')
  })
})
