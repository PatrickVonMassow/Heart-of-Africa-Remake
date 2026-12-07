// Pure aggregation for the Claude load report. The CLI supplies the existing records.
const dateMs = (value) => typeof value === 'string' ? Date.parse(value) : NaN
const percentage = (value) => Number.isFinite(value) && value >= 0 && value <= 100

/** Compare the latest two manual readings in the report window, in percentage points. */
export function summarizeUsageReadings(readings, { since, until }) {
  if (!Array.isArray(readings)) throw new Error('usage readings must be a JSON array')
  const rows = readings.map((reading, index) => {
    const at = dateMs(reading?.at)
    const resetAt = dateMs(reading?.resetAt)
    if (!Number.isFinite(at) || !Number.isFinite(resetAt) || resetAt <= at ||
      !percentage(reading.claudeWeeklyPct) || !percentage(reading.openaiReservePct)) {
      throw new Error(`invalid usage reading at index ${index}: expected at, the next resetAt, and both percentages (0–100)`)
    }
    return { at, resetAt, claudeWeeklyPct: reading.claudeWeeklyPct, openaiReservePct: reading.openaiReservePct }
  }).sort((a, b) => a.at - b.at)
  if (rows.some((row, index) => row.at === rows[index - 1]?.at)) {
    throw new Error('usage reading timestamps must be distinct')
  }

  const inWindow = rows.filter((row) => row.at >= since && row.at < until)
  const latest = inWindow.at(-1) ?? null
  const previous = inWindow.at(-2) ?? null
  const sameWeek = previous && latest.resetAt === previous.resetAt
  return {
    count: inWindow.length,
    previous,
    latest,
    claudeDropPoints: sameWeek ? previous.claudeWeeklyPct - latest.claudeWeeklyPct : null,
    openaiReserveDropPoints: previous ? previous.openaiReservePct - latest.openaiReservePct : null,
  }
}
