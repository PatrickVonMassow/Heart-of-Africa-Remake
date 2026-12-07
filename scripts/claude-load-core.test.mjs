import { describe, expect, it } from 'vitest'
import { CACHE_TTL_MS, recordedToolset, summarizeCacheWrites, summarizeUsageReadings } from './claude-load-core.mjs'

const since = Date.parse('2026-12-01')
const until = Date.parse('2026-12-08')
const window = { since, until }
const reading = (at, claudeWeeklyPct, openaiReservePct, resetAt = '2026-12-07') => ({
  at, claudeWeeklyPct, openaiReservePct, resetAt,
})

describe('prospective usage readings', () => {
  it('uses the latest two readings in chronological order within the window', () => {
    const result = summarizeUsageReadings([
      reading('2026-12-04', 62, 33),
      reading('2026-12-08', 95, 50, '2026-12-14'),
      reading('2026-12-02', 80, 30),
      reading('2026-12-01', 100, 40),
      reading('2026-11-30', 100, 40),
    ], window)
    expect(result).toMatchObject({
      count: 3, claudeDropPoints: 18, openaiReserveDropPoints: -3,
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
  const turn = (offset, usage, model, toolset, session = 'one') => ({
    at: since + offset, usage: { cache_creation_input_tokens: usage }, model, toolset, session,
  })
  const stable = recordedToolset([{ name: 'Read' }, { name: 'Bash' }])
  const changed = recordedToolset([{ name: 'Read' }])

  it('uses the preceding call across the window boundary and attributes each token once', () => {
    const report = summarizeCacheWrites([
      turn(3 * CACHE_TTL_MS, 40, 'b', changed),
      turn(-1, 100, 'a', stable),
      turn(1, 10, 'b', stable),
      turn(2, 20, 'b', stable, 'two'),
      turn(1 + CACHE_TTL_MS, 5, 'b', changed),
      turn(2 + CACHE_TTL_MS, 25, 'b', null),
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

  it('uses zero-write calls as predecessors and supports an overridden TTL', () => {
    const report = summarizeCacheWrites([turn(0, 0), turn(5, 0), turn(12, 1)], { ...window, ttlMs: 6 })
    expect(report.causes.pause.tokens).toBe(1)
    expect(summarizeCacheWrites([], window).causes.pause.share).toBeNull()
  })

  it('canonicalizes recorded manifests and leaves missing manifests unknown', () => {
    expect(recordedToolset([{ name: 'Bash' }, { name: 'Read' }, { name: 'Read' }])).toBe(stable)
    expect(recordedToolset([])).toBe('[]')
    expect(recordedToolset(undefined)).toBeNull()
  })
})
