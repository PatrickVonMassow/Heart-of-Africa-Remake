import { describe, expect, it } from 'vitest'
import { summarizeUsageReadings } from './claude-load-core.mjs'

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
