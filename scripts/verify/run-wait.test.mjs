// The awaiting CLI (point 592). The exit paths are what matters here — a mode
// that silently fell through into another would be the same class of bug the
// `--show` cases of run-logged.test.mjs were written for.
import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { COUNTED_SUITE_FRAMES, SUITE_FRAMES } from './run-wait-core.mjs'
import { POLISH_THEME_SUITES } from './tiers.mjs'

// The measured `polish` row gave way to its five counted theme suites (point 1129).
const POLISH_FRAMES = POLISH_THEME_SUITES.reduce((n, s) => n + COUNTED_SUITE_FRAMES[s], 0)

const HERE = dirname(fileURLToPath(import.meta.url))
const CLI = join(HERE, 'run-wait.mjs')

/** Every invocation keeps its wait lease and its journal in a throwaway
 *  directory: a unit run must not write into the live batch's registry, and
 *  two fixtures must not inherit each other's lease. */
/** The house suite ceiling, pinned for the child so no fixture reads the shell. */
const CEILING_MS = 45 * 60_000

function run(args, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hoa-runwait-env-'))
  return spawnSync(process.execPath, [CLI, ...args], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 30_000,
    env: {
      ...process.env,
      HOA_WAIT_LEASE_PATH: join(dir, 'wait-leases.json'),
      HOA_ACTIVITY_JOURNAL_PATH: join(dir, 'activity.jsonl'),
      VERIFY_SUITE_TIMEOUT_MS: String(CEILING_MS),
      ...env,
    },
  })
}

/** A log path plus its record, in a throwaway directory. */
function fixture(record) {
  const dir = mkdtempSync(join(tmpdir(), 'hoa-runwait-'))
  const log = join(dir, 'run.log')
  writeFileSync(log, 'PASS  docs  10 pass\n')
  writeFileSync(`${log}.run.json`, JSON.stringify(record))
  return { dir, log }
}

const finished = {
  command: 'verify small',
  tier: 'small',
  suites: ['docs', 'i18n'],
  startedAt: 1_000,
  finishedAt: 2_000,
  status: 'finished',
  exitCode: 0,
  polls: 0,
  receipt: {
    command: 'verify small',
    suites: ['docs', 'i18n'],
    backends: ['WebGPU'],
    head: 'abc1234',
    branch: 'main',
    logPath: 'local/verify-logs/run.log',
    exitCode: 0,
    durationMs: 1000,
    polls: 0,
    failing: [],
    frames: { status: 'ok', expected: 19, written: 19, message: 'frames: 19/19' },
  },
}

describe('--plan: the decision that belongs BEFORE the run', () => {
  it('sends a LARGE run to the background and names the notification', () => {
    const res = run(['--plan', 'large'])
    expect(res.status).toBe(0)
    expect(res.stdout).toMatch(/BACKGROUND/)
    expect(res.stdout).toMatch(/notification/)
    expect(res.stdout).toContain(`${94 - SUITE_FRAMES.polish + POLISH_FRAMES + COUNTED_SUITE_FRAMES.communication + COUNTED_SUITE_FRAMES.wildlife} expected`)
  })

  it('sends a single measured suite to the background too — no foreground branch is left', () => {
    const res = run(['--plan', 'world'])
    expect(res.status).toBe(0)
    expect(res.stdout).toMatch(/BACKGROUND \(Bash run_in_background\)/)
    expect(res.stdout).not.toMatch(/FOREGROUND/)
    expect(res.stdout).toContain('node scripts/verify/run-wait.mjs --receipt <log>')
  })
})

describe('--await: one blocking call, and no poll counted', () => {
  it('accepts --verbose before the mode and prints the full receipt', () => {
    const { log } = fixture(finished)
    const res = run(['--verbose', '--await', log])
    expect(res.status).toBe(0)
    expect(res.stdout).toMatch(/polls: {3}0 \(never polled\)/)
  })

  it('returns the receipt at once when the run is already over', () => {
    const { log } = fixture(finished)
    const res = run(['--await', log])
    expect(res.status).toBe(0)
    expect(res.stdout).toMatch(/already over/)
    expect(res.stdout).toMatch(/verify receipt/)
    expect(res.stdout).toMatch(/frames: 19\/19/)
    expect(res.stdout).not.toMatch(/polls \d/) // terse green receipt names polls only when there were some
  })

  it('hands back the run’s own exit code, so a red run is red here too', () => {
    const { log } = fixture({ ...finished, exitCode: 1, receipt: { ...finished.receipt, exitCode: 1 } })
    expect(run(['--await', log]).status).toBe(1)
  })

  it('FAILS for a run whose wrapper was killed — an unknown outcome is not a pass', () => {
    // status stayed 'running', the pid is gone, no exit code was ever written.
    // Answering 0 here would report success for a run that proved nothing.
    const { log } = fixture({ ...finished, status: 'running', pid: 4_194_303, exitCode: null, receipt: null })
    const res = run(['--await', log])
    expect(res.status).toBe(1)
    expect(res.stdout).toMatch(/pid-gone/)
    expect(run(['--receipt', log]).status).toBe(1)
    expect(run(['--status', log]).status).toBe(1)
  })

  it('gives up with instructions rather than looping when its budget is spent', () => {
    const { log } = fixture({ ...finished, status: 'running', pid: process.pid, startedAt: Date.now() })
    const res = run(['--await', log, '--timeout', '1'])
    expect(res.status).toBe(3)
    expect(res.stdout).toMatch(/STILL RUNNING/)
    expect(res.stdout).toMatch(/Do NOT start a poll loop/)
  })

  // Point 1048, union entries U11 to U13: the wait is an owned, bounded,
  // unambiguous object, because the incident of 03.09.2026 had none of the three.
  it('refuses a SECOND wait of this session for the same run instead of stacking one', () => {
    const { dir, log } = fixture({ ...finished, status: 'running', pid: process.pid, startedAt: Date.now() })
    const lease = join(dir, 'wait-leases.json')
    // A live waiter of this session: pid alive, run still running.
    writeFileSync(lease, JSON.stringify({
      v: 1,
      leases: [{
        sessionId: 'fixture-session',
        runId: 'run',
        pid: process.pid,
        startedAt: Date.now(),
        recordPath: `${log}.run.json`,
      }],
    }))
    const res = run(['--await', log, '--timeout', '1'], {
      HOA_WAIT_LEASE_PATH: lease,
      CLAUDE_SESSION_ID: 'fixture-session',
    })
    expect(res.status).toBe(4)
    expect(res.stdout).toMatch(/ALREADY holds a wait/)
    expect(res.stdout).toMatch(/stacked ten shells/)
  })

  it('releases its lease when the wait returns, so the next wait is not refused', () => {
    const { dir, log } = fixture({ ...finished, status: 'running', pid: process.pid, startedAt: Date.now() })
    const lease = join(dir, 'wait-leases.json')
    const env = { HOA_WAIT_LEASE_PATH: lease, CLAUDE_SESSION_ID: 'fixture-session' }
    expect(run(['--await', log, '--timeout', '1'], env).status).toBe(3)
    expect(JSON.parse(readFileSync(lease, 'utf8')).leases).toEqual([])
    expect(run(['--await', log, '--timeout', '1'], env).status).toBe(3)
  })

  it('calls the wait HUNG past its wall-clock ceiling once the run has gone SILENT', () => {
    // Older than the progress lease, so its silence is what the verdict rests on.
    // Past the ceiling too: the plan plus one 45-minute suite ceiling (point 1135).
    const startedAt = Date.now() - 90 * 60_000
    const { log } = fixture({
      ...finished,
      status: 'running',
      pid: process.pid,
      expectedRuntimeMs: 60_000,
      startedAt,
    })
    // The run's own files carry its last sign of life, so the fixture ages them
    // past the progress lease: that is what "silent" means here.
    const stale = new Date(startedAt)
    for (const path of [log, `${log}.run.json`]) utimesSync(path, stale, stale)
    const res = run(['--await', log, '--timeout', '1'])
    expect(res.status).toBe(5)
    expect(res.stdout).toMatch(/HUNG/)
    expect(res.stdout).toMatch(/emergency lane/)
  })

  // POINT 1137 — the picture gate's blockade in one case. A `polish` pass is
  // planned at 5 min 41 s and measured at 9.9-61.5, so a healthy run crosses
  // 2.5x its estimate long before it is done; on 15.09.2026 one that had already
  // written 34 frames was reported HUNG and ended, and the release stood still
  // behind it. A run that is still writing is SLOW.
  it('does NOT call a run hung while it is still stamping its mark', () => {
    // PAST THE CEILING, so silence is the only thing left that could condemn it
    // (cross-vendor review round 4): at 40 minutes against a 46-minute ceiling
    // the clock alone already spared this run, and the test proved nothing about
    // the progress mark it is named for.
    const startedAt = Date.now() - 90 * 60_000
    const { log } = fixture({
      ...finished,
      status: 'running',
      pid: process.pid,
      expectedRuntimeMs: 60_000,
      startedAt,
    })
    const stale = new Date(startedAt)
    for (const path of [log, `${log}.run.json`]) utimesSync(path, stale, stale)
    // The run itself said something a moment ago — its frame sampling stamped
    // the mark — while its log has been quiet for the whole suite.
    writeFileSync(`${log}.progress`, '')
    const res = run(['--await', log, '--timeout', '1'])
    expect(res.status).toBe(3)
    expect(res.stdout).not.toMatch(/HUNG/)
    expect(res.stdout).toMatch(/STILL WORKING/)
  })

  // ASTRA REVIEW ROUND 1, end to end: the counted poll reads the WRITER's mark out
  // of the record, so counting the poll cannot manufacture the life it reports.
  it('the counted poll calls a still-writing run SLOW, not hung', () => {
    const startedAt = Date.now() - 90 * 60_000
    const { log } = fixture({
      ...finished,
      status: 'running',
      pid: process.pid,
      expectedRuntimeMs: 60_000,
      startedAt,
    })
    writeFileSync(`${log}.progress`, '')
    const res = run(['--status', log])
    expect(res.stdout).toMatch(/SLOW, not hung/)
    expect(res.status).toBe(0)
  })

  it('the counted poll still says HUNG once the writer\'s mark has gone stale', () => {
    const startedAt = Date.now() - 90 * 60_000
    const { log } = fixture({
      ...finished,
      status: 'running',
      pid: process.pid,
      expectedRuntimeMs: 60_000,
      startedAt,
    })
    const stale = new Date(startedAt)
    writeFileSync(`${log}.progress`, '')
    utimesSync(`${log}.progress`, stale, stale)
    const res = run(['--status', log])
    expect(res.stdout).toMatch(/HUNG/)
    expect(res.status).toBe(4)
  })

  it('refuses to guess which of two live runs it is waiting for', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runwait-two-'))
    for (const name of ['2026-09-03T00-10-00-000-large', '2026-09-03T00-40-00-000-docs']) {
      const log = join(dir, `${name}.log`)
      writeFileSync(log, 'running\n')
      writeFileSync(`${log}.run.json`, JSON.stringify({
        ...finished, log, status: 'running', pid: process.pid, startedAt: Date.now(), receipt: null,
      }))
    }
    const res = run(['--await'], { VERIFY_LOG_DIR: dir, HOA_REPO_ROOT: '/' })
    expect(res.status).toBe(2)
    expect(res.stdout).toMatch(/2 verify runs are live at once/)
    expect(res.stdout).toMatch(/2026-09-03T00-10-00-000-large/)
    expect(res.stdout).toMatch(/2026-09-03T00-40-00-000-docs/)
  })
})

describe('--status: the ONE counted poll', () => {
  it('counts, and says how many are left', () => {
    const { log } = fixture({ ...finished, status: 'running', pid: process.pid, startedAt: Date.now(), expectedRuntimeMs: 60_000 })
    const first = run(['--status', log])
    expect(first.status).toBe(0)
    expect(first.stdout).toMatch(/POLLS {4}1 of 5/)
    const second = run(['--status', log])
    expect(second.stdout).toMatch(/POLLS {4}2 of 5/)
  })

  it('refuses a sixth look and names the two ways out', () => {
    const { log } = fixture({ ...finished, status: 'running', pid: process.pid, startedAt: Date.now(), polls: 3, expectedRuntimeMs: 600_000 })
    expect(run(['--status', log]).stdout).toMatch(/LAST one/)
    const spent = run(['--status', log])
    expect(spent.stdout).toMatch(/POLL BUDGET SPENT \(5\/5\)/)
    expect(spent.stdout).toMatch(/--await/)
  })

  it('calls a SILENT run hung past its wall-clock ceiling, with a non-zero exit', () => {
    const startedAt = Date.now() - 90 * 60_000
    const { log } = fixture({
      ...finished,
      status: 'running',
      pid: process.pid,
      startedAt,
      expectedRuntimeMs: 60_000,
    })
    const stale = new Date(startedAt)
    writeFileSync(`${log}.progress`, '')
    utimesSync(`${log}.progress`, stale, stale)
    const res = run(['--status', log])
    expect(res.status).toBe(4)
    expect(res.stdout).toMatch(/HUNG/)
  })

  it('does NOT count a poll against a run that is already finished', () => {
    const { log } = fixture(finished)
    const res = run(['--status', log])
    expect(res.stdout).toMatch(/not counted as a poll/)
    expect(res.stdout).not.toMatch(/polls \d/)
  })
})

describe('--receipt and the failure modes', () => {
  it('reprints a finished receipt for free', () => {
    const { log } = fixture(finished)
    const res = run(['--receipt', log])
    expect(res.stdout).toMatch(/verify receipt/)
    expect(res.stdout).not.toMatch(/counted as a poll/)
  })

  it('says a receipt is INCOMPLETE while the run is still going', () => {
    const { log } = fixture({ ...finished, status: 'running', pid: process.pid })
    expect(run(['--receipt', log]).stdout).toMatch(/NOT over/)
  })

  it('explains itself when there is no record at all, and never pretends', () => {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-runwait-'))
    const res = run(['--await', join(dir, 'nothing.log')])
    expect(res.status).toBe(2)
    expect(res.stdout).toMatch(/no verify run record/)
  })

  it('prints usage for an unknown mode instead of doing something', () => {
    const res = run(['--nonsense'])
    expect(res.status).toBe(2)
    expect(res.stdout).toMatch(/usage:/)
  })
})

// `--await-log` (point 1356): a bounded wait on a build log with no verify record.
describe('run-wait --await-log', () => {
  function buildLog(text, ageMs = 0) {
    const dir = mkdtempSync(join(tmpdir(), 'hoa-awaitlog-'))
    const log = join(dir, 'build.log')
    writeFileSync(log, text)
    if (ageMs) {
      const t = (Date.now() - ageMs) / 1000
      utimesSync(log, t, t)
    }
    return log
  }

  it('a never-finishing silent log ends STALLED within the bound, exit 5, with a diagnosis report', () => {
    const log = buildLog('blender: step 4/9\n')
    const t0 = Date.now()
    const r = run(['--await-log', log, '--stall', '1', '--timeout', '20', '--tick', '0.1'])
    expect(Date.now() - t0).toBeLessThan(10_000)
    expect(r.status).toBe(5)
    expect(r.stdout).toMatch(/^STALLED /m)
    expect(r.stdout).toContain('blender: step 4/9')
    expect(r.stdout).toMatch(/DIAGNOSE/)
  })

  it('a done marker returns the build outcome: exit 0 stays 0, exit 1 becomes 1', () => {
    const ok = run(['--await-log', buildLog('work\nexit 0\n'), '--tick', '0.1'])
    expect(ok.status).toBe(0)
    expect(ok.stdout).toMatch(/^DONE .* exit 0$/m)
    const bad = run(['--await-log', buildLog('work\nexit 1\n'), '--tick', '0.1'])
    expect(bad.status).toBe(1)
    expect(bad.stdout).toMatch(/exit 1$/m)
  })

  it('a timeout ends the wait with exit 3', () => {
    const r = run(['--await-log', buildLog('working\n'), '--stall', '60', '--timeout', '0.5', '--tick', '0.1'])
    expect(r.status).toBe(3)
    expect(r.stdout).toMatch(/^TIMEOUT /m)
  })

  it('refuses a bad threshold and a missing log argument', () => {
    expect(run(['--await-log', buildLog('x\n'), '--stall', 'abc']).status).toBe(1)
    expect(run(['--await-log']).status).toBe(2)
    for (const flag of ['--timeout', '--stall', '--done']) {
      expect(run(['--await-log', buildLog('exit 0\n'), flag]).status).toBe(1)
    }
  })

  // The tail window is the last 256 KiB; each case puts its start at `exit 0`.
  const WINDOW = 256 * 1024
  const wait = (text) => run(['--await-log', buildLog(text), '--stall', '60', '--timeout', '0.5', '--tick', '0.1'])

  it('a done marker inside a line cut by the tail window is not taken for a done line', () => {
    const r = wait(`prefix exit 0\n${'x'.repeat(WINDOW - 7)}`)
    expect(r.status).toBe(3)
    expect(r.stdout).toMatch(/^TIMEOUT /m)
  })

  it('a cut window with no newline at all is one fragment, not a done line', () => {
    expect(wait(`prefix exit 0${' '.repeat(WINDOW - 6)}`).status).toBe(3)
  })

  it('a window starting exactly on a line boundary keeps its whole done line', () => {
    const r = wait(`prefix\nexit 0\n${'x'.repeat(WINDOW - 7)}`)
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/^DONE /m)
  })
})
