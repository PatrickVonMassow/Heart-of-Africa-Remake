import { describe, expect, it } from 'vitest'
import {
  classifyLanding, commandedReview, loadWindow, picturePoint, pointOfCommit, recordedToolset, summarizeCacheWrites, summarizeClasses, summarizeLandedCalls, summarizeUsageReadings,
  transcriptBrowserReceipts, transcriptReviewReceipts,
} from './claude-load-core.mjs'

const since = Date.parse('2026-12-01')
const until = Date.parse('2026-12-08')
const window = { since, until }
const reading = (at, claudeWeeklyPct, openaiReservePct, resetAt = '2026-12-07') => ({
  at, claudeWeeklyPct, openaiReservePct, resetAt,
})

describe('prospective usage readings', () => {
  it('uses the first and last readings in the latest Claude cycle within the window', () => {
    const result = summarizeUsageReadings([
      reading('2026-12-04', 62, 33),
      reading('2026-12-08', 95, 50, '2026-12-14'),
      reading('2026-12-02', 80, 30),
      reading('2026-12-01', 100, 40, '2026-12-07T00:01:00Z'),
      reading('2026-11-30', 100, 40),
    ], window)
    expect(result).toMatchObject({
      count: 3, claudeDropPoints: 38, openaiReserveDropPoints: -3,
      claudeBaseline: { at: since, claudeWeeklyPct: 100 },
      latest: { claudeWeeklyPct: 62, openaiReservePct: 33 },
    })
  })

  it('keeps the reserve separate across a Claude reset', () => {
    const result = summarizeUsageReadings([
      reading('2026-12-06', 5, 33),
      reading('2026-12-07', 96, 29, '2026-12-14'),
    ], window)
    expect(result).toMatchObject({ claudeDropPoints: null, openaiReserveDropPoints: 4 })
  })

  it('starts fresh after a recorded reset even when the timestamps differ by a minute', () => {
    const result = summarizeUsageReadings([
      reading('2026-12-06', 5, 33),
      reading('2026-12-07T00:00:00Z', 100, 29, '2026-12-07T00:01:00Z'),
      reading('2026-12-07T00:00:30Z', 96, 27, '2026-12-07T00:01:00Z'),
    ], window)
    expect(result).toMatchObject({
      claudeBaseline: { claudeWeeklyPct: 100 }, claudeDropPoints: 4, openaiReserveDropPoints: 2,
    })
  })

  it('represents zero or one readings without inventing a drop', () => {
    expect(summarizeUsageReadings([], window)).toMatchObject({ count: 0, latest: null, claudeDropPoints: null })
    expect(summarizeUsageReadings([reading('2026-12-01', 90, 30)], window)).toMatchObject({
      count: 1, claudeDropPoints: null, openaiReserveDropPoints: null,
    })
  })

  it('rejects malformed or duplicate readings', () => {
    const valid = reading('2026-12-01', 90, 30)
    expect(() => summarizeUsageReadings(null, window)).toThrow('JSON array')
    expect(() => summarizeUsageReadings([reading('2026-12-01', 105, 30)], window)).toThrow('index 0')
    expect(() => summarizeUsageReadings([valid, valid], window)).toThrow('distinct')
  })
})

describe('cache-write attribution', () => {
  const hour = 60 * 60 * 1000
  const fiveMinutes = 5 * 60 * 1000
  const turn = (offset, usage, model, toolset, session = 'one') => ({
    at: since + offset,
    usage: { cache_creation_input_tokens: usage, cache_creation: { ephemeral_1h_input_tokens: usage } },
    model, toolset, session,
  })
  const stable = recordedToolset([{ name: 'Read' }, { name: 'Bash' }])
  const changed = recordedToolset([{ name: 'Read' }])

  it('uses the preceding call across the window boundary and attributes each token once', () => {
    const report = summarizeCacheWrites([
      turn(3 * hour, 40, 'b', changed),
      turn(-1, 100, 'a', stable),
      turn(1, 10, 'b', stable),
      turn(2, 20, 'b', stable, 'two'),
      turn(1 + hour, 5, 'b', changed),
      turn(2 + hour, 25, 'b', null),
      turn(until - since, 200, 'a', stable),
    ], window)
    expect(report.total).toBe(100)
    expect(report.causes).toEqual({
      sessionStart: { tokens: 20, share: 0.2 },
      modelSwitch: { tokens: 10, share: 0.1 },
      pause: { tokens: 40, share: 0.4 },
      toolsetChange: { tokens: 5, share: 0.05 },
      unattributed: { tokens: 25, share: 0.25 },
    })
  })

  it('uses zero-write predecessors and separate lifetimes within one write', () => {
    const mixed = (offset, toolset) => ({
      ...turn(offset, 10, 'a', toolset),
      usage: { cache_creation_input_tokens: 10, cache_creation: { ephemeral_5m_input_tokens: 2, ephemeral_1h_input_tokens: 3 } },
    })
    const report = summarizeCacheWrites([
      turn(0, 0, 'a', stable), turn(hour, 0, 'a', stable),
      mixed(hour + fiveMinutes, stable), mixed(hour + 2 * fiveMinutes + 1, changed),
      mixed(3 * hour, changed), { ...turn(5 * hour, 7, 'a', changed), usage: { cache_creation_input_tokens: 7 } },
    ], window)
    expect(report.total).toBe(37)
    expect(report.writtenByTtl).toEqual({ fiveMinutes: 6, oneHour: 9, unknown: 22 })
    expect(report.causes.pause.tokens).toBe(7)
    expect(report.causes.toolsetChange.tokens).toBe(8)
    expect(report.causes.unattributed.tokens).toBe(22)
    expect(summarizeCacheWrites([], window).causes.pause.share).toBeNull()
  })

  it('leaves inconsistent lifetime counters unknown', () => {
    const inconsistent = turn(2 * hour, 4)
    inconsistent.usage.cache_creation.ephemeral_5m_input_tokens = 1
    const report = summarizeCacheWrites([turn(0, 0), inconsistent], window)
    expect(report.writtenByTtl.unknown).toBe(4)
    expect(report.causes.unattributed.tokens).toBe(4)
  })

  it('canonicalizes recorded manifests and leaves missing manifests unknown', () => {
    expect(recordedToolset([{ name: 'Bash' }, { name: 'Read' }, { name: 'Read' }])).toBe(stable)
    expect(recordedToolset([])).toBe('[]')
    expect(recordedToolset(undefined)).toBeNull()
  })
})

describe('landed point transcript metrics', () => {
  it('counts main-session calls through landing, keeping missing context explicit', () => {
    const usage = { input_tokens: 4, cache_creation_input_tokens: 2, cache_read_input_tokens: 10, output_tokens: 7 }
    const call = (point, at, scope) => ({ point, at, scope, usage })
    const review = (point, commit, verdict, at = 2) => ({ point, commit, verdict, at })
    expect(summarizeLandedCalls({
      landed: [{ point: 1, landedAt: 4 }, { point: 2, landedAt: 6 }],
      turns: [call(1, 3, 'top-level'), call(1, 3, 'subagent'), call(1, 4, 'top-level'), call(1, 5, 'top-level')],
      reviews: [
        review(1, 'a', 'merge-with-fixes'),
        review(1, 'a', 'merge-with-fixes'),
        review(1, 'b', 'merge'),
        review(1, 'c', 'do-not-merge', 5),
      ],
    })).toEqual([
      { point: 1, landedAt: 4, calls: 2, meanContext: 16, cacheRead: 20, cacheWrite: 4, output: 14, contextGrowth: 0, observedReworkRounds: 1, reviewReceipts: 2 },
      { point: 2, landedAt: 6, calls: 0, meanContext: null, cacheRead: 0, cacheWrite: 0, output: 0, contextGrowth: null, observedReworkRounds: 0, reviewReceipts: 0 },
    ])
  })

  it('requires actual review receipts and rejects ambiguous commit prefixes', () => {
    expect(transcriptReviewReceipts([
      'command --verdict do-not-merge',
      'recorded: abcdefa "Fix the tests" reviewed by Reviewer → merge-with-fixes (review)',
      'recorded: abcdefb "Fix the build" reviewed by Reviewer → merge (examination)',
    ].join('\n'))).toEqual([{ commit: 'abcdefa', verdict: 'merge-with-fixes' }])
    const candidates = new Map([['abcdefaa', 1], ['abcdefab', 2], ['abcdefbb', 3]])
    expect(pointOfCommit('abcdefa', candidates)).toBeNull()
    expect(pointOfCommit('abcdefb', candidates)).toBe(3)
  })
})

describe('comparable landings', () => {
  it('recognizes completed receipts with actual suites and a candidate', () => {
    const receipt = (verdict, suites, head) => [
      `── verify receipt ── verify settlement ── ${verdict}`,
      `   suites:  ${suites}`,
      '   backend: WebGPU',
      `   HEAD:    ${head}`,
    ].join('\n')
    expect(transcriptBrowserReceipts([
      receipt('GREEN (exit 0) after 55s', 'settlement', 'abcdefa (feat/1-example)'),
      receipt('RED (exit 1)', 'settlement', 'abcdefb'),
      receipt('GREEN (exit 0)', '(none recorded)', 'abcdefc'),
      receipt('GREEN (exit 0)', 'settlement', 'unknown'),
    ].join('\n'))).toEqual([{ commit: 'abcdefa', branch: 'feat/1-example' }, { commit: 'abcdefb', branch: '' }])
  })

  it('uses only evidence for the same point through landing', () => {
    const checks = [{ point: 1, at: 2 }, { point: 2, at: 3 }]
    expect(classifyLanding({ point: 1, landedAt: 2 }, checks)).toBe('render')
    expect(classifyLanding({ point: 2, landedAt: 2 }, checks)).toBe('infra/doc')
  })

  it('reports the overall and per-class mean and midpoint median with sample sizes', () => {
    const rows = [
      { kind: 'render', calls: 5, meanContext: 100, reviewReceipts: 1 },
      { kind: 'render', calls: 1, meanContext: 200, reviewReceipts: 0 },
      { kind: 'infra/doc', calls: 0, meanContext: null, reviewReceipts: 1 },
    ]
    expect(summarizeClasses(rows)).toMatchObject({
      overall: { points: 3, withCalls: 2, withReviewReceipts: 2, calls: { n: 3, median: 1, mean: 2 } },
      render: { points: 2, calls: { n: 2, median: 3, mean: 3 } },
      'infra/doc': { points: 1, meanContext: { n: 0, median: null, mean: null } },
    })
  })
})

it('measures growth within a point and session, without spanning handovers or intervening work', () => {
  const call = (point, at, context, session = 'a') => ({
    point, at, scope: 'top-level', session, usage: { input_tokens: context },
  })
  const rows = summarizeLandedCalls({
    landed: [{ point: 1, landedAt: 9 }, { point: 2, landedAt: 9 }],
    turns: [
      call(1, 1, 100), call(1, 2, 140), call(2, 3, 150), call(1, 4, 400),
      call(1, 5, 80, 'b'), call(1, 6, 70, 'b'), call(1, 10, 2000, 'b'),
    ],
    reviews: [],
  })
  expect(rows.map((row) => row.contextGrowth)).toEqual([40, null])
  expect(summarizeClasses(rows).overall.contextGrowth).toEqual({ n: 1, median: 40, mean: 40 })
})

it('defaults to seven days ending at the chosen cutoff and labels independent phases', () => {
  expect(loadWindow({}, until)).toEqual({ since, until, phase: 'baseline' })
  expect(loadWindow({ until: '2026-12-08', phase: ' Sol-driven suites ' }, 0)).toEqual({
    since, until, phase: 'Sol-driven suites',
  })
  expect(() => loadWindow({ since: '2026-12-08', until: '2026-12-08' })).toThrow('--since before --until')
  expect(() => loadWindow({ until: 'invalid' })).toThrow('valid')
  expect(() => loadWindow({ phase: ' ' })).toThrow('phase label')
})

it('requires direct point evidence on picture reads and refuses conflicting evidence', () => {
  expect(picturePoint({ branch: 'main', cwd: '/repo', path: '/tmp/generic.png' })).toBeNull()
  expect(picturePoint({ branch: 'main', cwd: '/repo', path: '/repo/verification/42-frame.png' })).toBe(42)
  expect(picturePoint({ branch: 'main', cwd: '/repo/.claude/worktrees/point-42', path: '/tmp/generic.png' })).toBe(42)
  expect(picturePoint({ branch: 'feat/43-other', cwd: '/repo', path: '/repo/verification/42-frame.png' })).toBeNull()
})

it('extracts an explicit point only from a review command naming the candidate', () => {
  expect(commandedReview('cd /repo && node scripts/mechanism-review.mjs --record abcdefa --point 42'))
    .toEqual({ commit: 'abcdefa', point: 42 })
  expect(commandedReview('node scripts/mechanism-review.mjs --record abcdefa && echo --point 42')).toBeNull()
})
