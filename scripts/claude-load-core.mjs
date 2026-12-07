// Pure aggregation for the Claude load report. The CLI supplies the existing records.
import { turnCost } from './measure-context-cost-core.mjs'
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

export const CACHE_TTL_MS = 60 * 60 * 1000

/** Compare available tool names as a set. Missing manifests supply no evidence. */
export function recordedToolset(tools) {
  if (!Array.isArray(tools) || tools.some((tool) => typeof tool?.name !== 'string')) return null
  return JSON.stringify([...new Set(tools.map((tool) => tool.name))].sort())
}

export function summarizeCacheWrites(turns, { since, until, ttlMs = CACHE_TTL_MS }) {
  const tokens = { sessionStart: 0, modelSwitch: 0, pause: 0, toolsetChange: 0, unattributed: 0 }
  const previousBySession = new Map()
  for (const turn of [...turns].sort((a, b) => a.at - b.at)) {
    if (turn.at >= until) break
    const previous = previousBySession.get(turn.session)
    previousBySession.set(turn.session, turn)
    if (turn.at < since) continue
    const written = turn.usage?.cache_creation_input_tokens ?? 0
    if (!written) continue

    let cause = 'unattributed'
    if (!previous) cause = 'sessionStart'
    else if (turn.model && previous.model && turn.model !== previous.model) cause = 'modelSwitch'
    else if (turn.at - previous.at > ttlMs) cause = 'pause'
    else if (turn.toolset != null && previous.toolset != null && turn.toolset !== previous.toolset) cause = 'toolsetChange'
    tokens[cause] += written
  }
  const total = Object.values(tokens).reduce((sum, value) => sum + value, 0)
  return {
    ttlMs,
    total,
    causes: Object.fromEntries(Object.entries(tokens).map(([cause, value]) => [
      cause, { tokens: value, share: total ? value / total : null },
    ])),
  }
}

export function summarizeCalls(turns) {
  let context = 0
  let cacheRead = 0
  let cacheWrite = 0
  let output = 0
  for (const { usage = {} } of turns) {
    context += turnCost(usage).contextTokens
    cacheRead += usage.cache_read_input_tokens ?? 0
    cacheWrite += usage.cache_creation_input_tokens ?? 0
    output += usage.output_tokens ?? 0
  }
  return { calls: turns.length, meanContext: turns.length ? context / turns.length : null, cacheRead, cacheWrite, output }
}

/** Successful review receipts identify the candidate that actually received a verdict. */
export function transcriptReviewReceipts(content) {
  const receipts = []
  for (const match of content.matchAll(/^recorded: ([a-f0-9]{7}) "[^\r\n]*" reviewed by [^\r\n]+? → (merge-with-fixes|do-not-merge|merge) \(review\)\r?$/gm)) {
    receipts.push({ commit: match[1], verdict: match[2] })
  }
  return receipts
}

export function pointOfCommit(prefix, candidates) {
  const matches = [...candidates].filter(([commit]) => commit.startsWith(prefix))
  return matches.length === 1 ? matches[0][1] : null
}

export function summarizeLandedCalls({ landed, turns, reviews }) {
  const turnsByPoint = new Map(landed.map(({ point }) => [point, []]))
  for (const turn of turns) {
    const calls = turnsByPoint.get(turn.point)
    if (calls && turn.scope === 'top-level') calls.push(turn)
  }

  return landed.map(({ point, landedAt, ...landing }) => {
    const calls = turnsByPoint.get(point).filter((turn) => turn.at <= landedAt)
    const observed = reviews.filter((row) => row.point === point && row.at <= landedAt)
    const reworked = new Set(observed.filter((row) => row.verdict !== 'merge').map((row) => row.commit))
    return {
      point, landedAt, ...landing,
      ...summarizeCalls(calls),
      reviewReceipts: new Set(observed.map((row) => row.commit)).size,
      observedReworkRounds: reworked.size,
    }
  })
}
