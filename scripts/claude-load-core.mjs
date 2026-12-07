// Pure aggregation for the Claude load report. The CLI supplies the existing records.
import { turnCost } from './measure-context-cost-core.mjs'
import { taskOfBranch } from './measure-task-cost-core.mjs'
const dateMs = (value) => typeof value === 'string' ? Date.parse(value) : NaN
const percentage = (value) => Number.isFinite(value) && value >= 0 && value <= 100

const RESET_TOLERANCE_MS = 60 * 1000

/** Measure Claude from the first reading in the latest observed cycle. */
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
  let claudeBaseline = null
  for (let index = inWindow.length - 2; index >= 0; index--) {
    const row = inWindow[index]
    // Allow small differences in transcription without spanning a recorded reset.
    if (row.resetAt <= latest.at || Math.abs(row.resetAt - latest.resetAt) > RESET_TOLERANCE_MS) break
    claudeBaseline = row
  }
  return {
    count: inWindow.length,
    previous,
    latest,
    claudeBaseline,
    claudeDropPoints: claudeBaseline ? claudeBaseline.claudeWeeklyPct - latest.claudeWeeklyPct : null,
    openaiReserveDropPoints: previous ? previous.openaiReservePct - latest.openaiReservePct : null,
  }
}

const FIVE_MINUTES_MS = 5 * 60 * 1000
const ONE_HOUR_MS = 60 * 60 * 1000

/** Compare available tool names as a set. Missing manifests supply no evidence. */
export function recordedToolset(tools) {
  if (!Array.isArray(tools) || tools.some((tool) => typeof tool?.name !== 'string')) return null
  return JSON.stringify([...new Set(tools.map((tool) => tool.name))].sort())
}

function cacheWriteLifetimes(usage, written) {
  const five = usage.cache_creation?.ephemeral_5m_input_tokens ?? 0
  const hour = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0
  if (!Number.isSafeInteger(five) || !Number.isSafeInteger(hour) || five < 0 || hour < 0 || five + hour > written) {
    return { fiveMinutes: 0, oneHour: 0, unknown: written }
  }
  return { fiveMinutes: five, oneHour: hour, unknown: written - five - hour }
}

export function summarizeCacheWrites(turns, { since, until }) {
  const tokens = { sessionStart: 0, modelSwitch: 0, pause: 0, toolsetChange: 0, unattributed: 0 }
  const writtenByTtl = { fiveMinutes: 0, oneHour: 0, unknown: 0 }
  const previousBySession = new Map()
  for (const turn of [...turns].sort((a, b) => a.at - b.at)) {
    if (turn.at >= until) break
    const previous = previousBySession.get(turn.session)
    previousBySession.set(turn.session, turn)
    if (turn.at < since) continue
    const written = turn.usage?.cache_creation_input_tokens ?? 0
    if (!written) continue

    const lifetimes = cacheWriteLifetimes(turn.usage, written)
    for (const key of Object.keys(writtenByTtl)) writtenByTtl[key] += lifetimes[key]
    if (!previous) {
      tokens.sessionStart += written
    } else if (turn.model && previous.model && turn.model !== previous.model) {
      tokens.modelSwitch += written
    } else {
      const gap = turn.at - previous.at
      const expired = (gap > FIVE_MINUTES_MS ? lifetimes.fiveMinutes : 0) +
        (gap > ONE_HOUR_MS ? lifetimes.oneHour : 0)
      tokens.pause += expired
      const toolsetChanged = turn.toolset != null && previous.toolset != null && turn.toolset !== previous.toolset
      tokens[toolsetChanged ? 'toolsetChange' : 'unattributed'] += written - expired
    }
  }
  const total = Object.values(tokens).reduce((sum, value) => sum + value, 0)
  return {
    writtenByTtl,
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

  const growth = contextGrowthByPoint(turns, new Map(landed.map(({ point, landedAt }) => [point, landedAt])))
  return landed.map(({ point, landedAt, ...landing }) => {
    const calls = turnsByPoint.get(point).filter((turn) => turn.at <= landedAt)
    const observed = reviews.filter((row) => row.point === point && row.at <= landedAt)
    const reworked = new Set(observed.filter((row) => row.verdict !== 'merge').map((row) => row.commit))
    return {
      point, landedAt, ...landing,
      ...summarizeCalls(calls),
      contextGrowth: growth.get(point) ?? null,
      reviewReceipts: new Set(observed.map((row) => row.commit)).size,
      observedReworkRounds: reworked.size,
    }
  })
}

/** Only completed browser receipts with both a suite and a candidate identify a landing. */
export function transcriptBrowserReceipts(content) {
  return [...content.matchAll(
    /^── verify receipt ── [^\r\n]* ── (?:GREEN|RED) \(exit \d+\)[^\r\n]*\r?\n +suites: +(?!\s*\()[^\r\n]+\r?\n +backend:[^\r\n]*\r?\n +HEAD: +([a-f0-9]{7,40})(?: \(([^)]+)\))?\r?$/gm,
  )].map((match) => ({ commit: match[1], branch: match[2] ?? '' }))
}

/** Convert an existing browser run record to the same evidence as a transcript receipt. */
export function browserRunEvidence(run, { until }) {
  if (run?.status !== 'finished' || !Number.isInteger(run.exitCode) || !Array.isArray(run.suites) ||
      !run.suites.length || !/^[a-f0-9]{7,40}$/.test(run.head ?? '') ||
      !Number.isFinite(run.finishedAt) || run.finishedAt >= until) return null
  return { commit: run.head, branch: run.branch ?? '', at: run.finishedAt }
}

/** Render evidence needs a point in the worktree metadata or in a verification frame path. */
export function picturePoint({ branch, cwd, path }) {
  const branchPoint = taskOfBranch(branch)
  const worktreePoint = cwd.replaceAll('\\', '/').match(/(?:^|\/)worktrees\/point-(\d+)(?:\/|$)/)?.[1]
  const framePoint = String(path ?? '').replaceAll('\\', '/').match(/(?:^|\/)verification\/(\d+)[-_]/)?.[1]
  const points = new Set([branchPoint, worktreePoint, framePoint].filter((point) => point != null).map(Number))
  return points.size === 1 ? [...points][0] : null
}

/** A confirmed receipt can name a discarded candidate via an explicit review command. */
export function commandedReview(command = '') {
  const invocation = String(command).match(/\bnode\s+(?:\.\/)?scripts\/mechanism-review\.mjs\s+([^;&|\r\n]*)/)
  const commit = invocation?.[1].match(/(?:^|\s)--record\s+([a-f0-9]{7,40})(?=\s|$)/)?.[1]
  const point = invocation?.[1].match(/(?:^|\s)--point\s+(\d+)(?=\s|$)/)?.[1]
  return commit && point ? { commit, point: Number(point) } : null
}

export function classifyLanding({ point, landedAt }, renderChecks) {
  return renderChecks.some((check) => check.point === point && check.at <= landedAt) ? 'render' : 'infra/doc'
}

const medianAndMean = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  const n = sorted.length
  if (!n) return { n, median: null, mean: null }
  return {
    n,
    median: (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2,
    mean: sorted.reduce((sum, value) => sum + value, 0) / n,
  }
}

export function summarizeClasses(rows) {
  return Object.fromEntries(['overall', 'render', 'infra/doc'].map((kind) => {
    const group = kind === 'overall' ? rows : rows.filter((row) => row.kind === kind)
    const metrics = ['calls', 'meanContext', 'cacheRead', 'cacheWrite', 'output', 'observedReworkRounds', 'contextGrowth']
    return [kind, {
      points: group.length,
      withCalls: group.filter((row) => row.calls > 0).length,
      withReviewReceipts: group.filter((row) => row.reviewReceipts > 0).length,
      ...Object.fromEntries(metrics.map((metric) => [
        metric, medianAndMean(group.map((row) => row[metric])),
      ])),
    }]
  }))
}

/** Largest observed first-to-last context change across a point's main-session episodes. */
function contextGrowthByPoint(turns, landingTimes) {
  const growth = new Map()
  const episodes = new Map()
  const finish = (episode) => {
    if (episode?.calls >= 2) {
      const delta = episode.last - episode.first
      growth.set(episode.point, Math.max(growth.get(episode.point) ?? -Infinity, delta))
    }
  }
  for (const turn of [...turns].sort((a, b) => a.at - b.at)) {
    if (turn.scope !== 'top-level') continue
    const episode = episodes.get(turn.session)
    const landedAt = landingTimes.get(turn.point)
    if (landedAt == null || turn.at > landedAt) {
      finish(episode)
      episodes.delete(turn.session)
      continue
    }
    const context = turnCost(turn.usage).contextTokens
    if (episode?.point === turn.point) {
      episode.last = context
      episode.calls += 1
    } else {
      finish(episode)
      episodes.set(turn.session, { point: turn.point, first: context, last: context, calls: 1 })
    }
  }
  for (const episode of episodes.values()) finish(episode)
  return growth
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function loadWindow({ since, until, phase }, now = Date.now()) {
  const end = until === undefined ? now : dateMs(until)
  const start = since === undefined ? end - WEEK_MS : dateMs(since)
  const label = phase === undefined ? 'baseline' : phase.trim()
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
    throw new Error('expected valid --since and --until dates with --since before --until')
  }
  if (!label || /[\r\n]/.test(label)) throw new Error('expected a nonempty single-line --phase label')
  return { since: start, until: end, phase: label }
}
