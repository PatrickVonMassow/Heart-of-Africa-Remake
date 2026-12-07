// Claude load report: invoked through `node scripts/measure-task-cost.mjs --since <iso> --until <iso> [--phase <label>] [--json] [--usage-readings <file>]`; see docs/claude-load-baseline.md.
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import { commonRepoPath } from './repo-paths.mjs'
import { listTranscripts, transcriptDir } from './measure-context-cost.mjs'
import { assignPoints, selectLandedPoints } from './measure-point-cost-core.mjs'
import { classifyVerificationToolCall, foldResponseLines, taskOfBranch } from './measure-task-cost-core.mjs'
import {
  browserRunEvidence,
  classifyLanding,
  commandedReview,
  loadWindow,
  picturePoint,
  pointOfCommit,
  recordedToolset,
  summarizeCacheWrites,
  summarizeCalls,
  summarizeClasses,
  summarizeLandedCalls,
  summarizeUsageReadings,
  transcriptBrowserReceipts,
  transcriptReviewReceipts,
} from './claude-load-core.mjs'

const optionNames = ['claude-load', 'since', 'until', 'phase', 'usage-readings']
export const wantsClaudeLoad = (args) => args.some((arg) => optionNames.some((name) =>
  arg === `--${name}` || arg.startsWith(`--${name}=`)))

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

function fingerprintFiles(digests) {
  const entries = [...digests.keys()].sort().map((name) => [name, digests.get(name)])
  return { files: entries.length, sha256: sha256(JSON.stringify(entries)) }
}

async function readFileEvidence({ path, rel, scope }, { since, until }, preWindowStarts) {
  const calls = []
  const preceding = new Map()
  const toolsets = new Map()
  const requestShapes = new Map()
  const reviews = []
  const browserChecks = []
  const pictures = new Map()
  const reviewCommands = new Map()
  const hash = createHash('sha256')
  const input = createReadStream(path)
  input.on('data', (bytes) => hash.update(bytes))
  const lines = createInterface({ input, crlfDelay: Infinity })
  for await (const line of lines) {
    if (!/"(?:usage|api-request(?:-shape)?|tool_result)"/.test(line)) continue
    let row
    try {
      row = JSON.parse(line)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      continue
    }
    const at = Date.parse(row?.timestamp ?? '')
    if (!Number.isFinite(at) || at >= until) continue

    if (row.type === 'api-request-shape') {
      toolsets.set(row.shapeHash, recordedToolset(row.shape?.tools))
    } else if (row.type === 'api-request') {
      requestShapes.set(row.id, row.shapeHash)
    } else if (row.type === 'assistant' && row.message?.usage && row.message.model !== '<synthetic>') {
      const sessionBase = row.sessionId ?? rel.replace(/\.jsonl$/, '')
      const session = row.agentId ? `${sessionBase}/agent-${row.agentId}` : scope === 'subagent' ? rel : sessionBase
      const id = row.message.id ?? row.requestId ?? `${rel}:${row.uuid ?? at}`
      const { usage, model } = row.message
      const call = {
        id, at, session, usage, model, request: row.requestRef,
        scope: row.agentId ? 'subagent' : scope, file: rel, branch: row.gitBranch ?? '', cwd: row.cwd ?? '',
      }
      if (at >= since) {
        call.tools = (Array.isArray(row.message.content) ? row.message.content : [])
          .filter((block) => block?.type === 'tool_use')
          .map(({ id: toolId, name, input }) => ({ id: toolId, name, input }))
        for (const tool of call.tools) {
          if (!tool.id) continue
          if (classifyVerificationToolCall(tool) === 'eyes') {
            const point = picturePoint({ ...call, path: tool.input?.file_path })
            if (point != null) pictures.set(tool.id, { point })
          } else if (tool.name === 'Bash') {
            const review = commandedReview(tool.input?.command)
            if (review) reviewCommands.set(tool.id, review)
          }
        }
        calls.push(call)
      } else {
        preWindowStarts.set(id, Math.min(at, preWindowStarts.get(id) ?? Infinity))
        const previous = preceding.get(session)
        if (!previous || (previous[0].id !== id && previous[0].at <= at)) preceding.set(session, [call])
        else if (previous[0].id === id) previous.push(call)
      }
    } else if (row.type === 'user' && (at >= since || line.includes('── verify receipt ──')) &&
        Array.isArray(row.message?.content)) {
      for (const block of row.message.content) {
        if (block?.type !== 'tool_result') continue
        if (!block.is_error && Array.isArray(block.content)) {
          const picture = pictures.get(block.tool_use_id)
          if (picture && block.content.some((part) => part?.type === 'image')) picture.at = at
        }
        const content = typeof block.content === 'string' ? block.content :
          Array.isArray(block.content) ? block.content.filter((part) => part?.type === 'text').map((part) => part.text).join('\n') : ''
        // A follow-up shell command can make a compound call fail after it has
        // printed a completed receipt. The receipt carries its own outcome.
        if (at >= since && content.includes('recorded: ')) {
          const review = reviewCommands.get(block.tool_use_id)
          for (const receipt of transcriptReviewReceipts(content)) {
            const point = review?.commit.startsWith(receipt.commit) ? review.point : null
            reviews.push({ ...receipt, point, at })
          }
        }
        if (content.includes('── verify receipt ──')) {
          for (const receipt of transcriptBrowserReceipts(content)) browserChecks.push({ ...receipt, at })
        }
      }
    }
  }

  for (const previous of preceding.values()) calls.push(...previous)
  for (const call of calls) call.toolset = toolsets.get(requestShapes.get(call.request)) ?? null
  return { calls, reviews, browserChecks, sha256: hash.digest('hex'), pictures: [...pictures.values()].filter((picture) => picture.at != null) }
}

function readBrowserChecks(dir, window, digests) {
  let files
  try {
    files = readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const checks = []
  for (const file of files) {
    if (!file.isFile() || !file.name.endsWith('.run.json')) continue
    try {
      const bytes = readFileSync(join(dir, file.name))
      digests.set(file.name, sha256(bytes))
      const check = browserRunEvidence(JSON.parse(bytes.toString('utf8')), window)
      if (check) checks.push(check)
    } catch (error) {
      // A partial or concurrently removed record supplies no completed receipt.
      if (!(error instanceof SyntaxError) && error.code !== 'ENOENT') throw error
    }
  }
  return checks
}

export async function collectClaudeLoad({ dir, merges, window, readings, verificationDir }) {
  const landed = selectLandedPoints(merges.filter((merge) => merge.mergedAt >= window.since && merge.mergedAt < window.until), Infinity)
  const mergeBySha = new Map(merges.map((merge) => [merge.sha, merge]))
  const candidates = new Map()
  for (const { point, sha } of landed) {
    for (const commit of mergeBySha.get(sha)?.commits ?? []) {
      if (!candidates.has(commit)) candidates.set(commit, point)
      else if (candidates.get(commit) !== point) candidates.set(commit, null)
    }
  }
  const sources = listTranscripts(dir)
  const transcriptDigests = new Map()
  const browserDigests = new Map()
  const preWindowStarts = new Map()
  const calls = []
  const reviews = []
  const browserChecks = verificationDir ? readBrowserChecks(verificationDir, window, browserDigests) : []
  const pictures = []
  for (const source of sources) {
    const evidence = await readFileEvidence(source, window, preWindowStarts)
    transcriptDigests.set(source.rel, evidence.sha256)
    calls.push(...evidence.calls)
    reviews.push(...evidence.reviews)
    browserChecks.push(...evidence.browserChecks)
    pictures.push(...evidence.pictures)
  }

  // The predecessor rows omit earlier responses. Retain their starts so a later
  // block cannot bring an already-started response into the window.
  for (const call of calls) call.at = Math.min(call.at, preWindowStarts.get(call.id) ?? Infinity)
  const folded = foldResponseLines(calls)
  const inWindow = folded.filter((call) => call.at >= window.since && call.at < window.until)
  const turns = assignPoints(inWindow.filter((call) => call.scope === 'top-level').map((call) => {
    // Landing takes a positional point number, which assignPoints' shared rules
    // otherwise only recognize in branches, paths and named point arguments.
    const landingCommands = call.tools.filter(({ name }) => name === 'Bash')
      .map(({ input }) => input?.command?.match(/\bnode\s+(?:\.\/)?scripts\/land-point\.mjs\s+(\d+)\b/)?.[1])
      .filter(Boolean)
    return { ...call, evidenceText: landingCommands.map((point) => `WORK-ORDER POINT ${point}`).join('\n') }
  }), landed.map(({ point }) => point))
  const renderChecks = [
    ...browserChecks.map((check) => {
      const commitPoint = pointOfCommit(check.commit, candidates)
      const branchPoint = taskOfBranch(check.branch)
      return { ...check, point: branchPoint == null || branchPoint === commitPoint ? commitPoint : null }
    }),
    ...pictures,
  ]
  const rows = summarizeLandedCalls({
    landed: landed.map((landing) => ({ ...landing, kind: classifyLanding(landing, renderChecks) })),
    turns,
    reviews: reviews.map((review) => {
      const commitPoint = pointOfCommit(review.commit, candidates)
      const point = commitPoint == null || review.point == null || commitPoint === review.point
        ? commitPoint ?? review.point
        : null
      return { ...review, point }
    }),
  })
  const stats = summarizeCalls(turns)
  return {
    ...window,
    transcripts: sources.length,
    inputs: {
      transcripts: fingerprintFiles(transcriptDigests),
      browserRunRecords: fingerprintFiles(browserDigests),
      mergeHistorySha256: sha256(JSON.stringify(merges)),
      usageReadingsSha256: sha256(JSON.stringify(readings)),
    },
    mainSession: stats,
    otherClaudeCalls: inWindow.length - stats.calls,
    unmatchedMainCalls: stats.calls - rows.reduce((sum, row) => sum + row.calls, 0),
    cacheWrites: summarizeCacheWrites(folded.filter((call) => call.scope === 'top-level'), window),
    classes: summarizeClasses(rows),
    landed: rows,
    usageReadings: summarizeUsageReadings(readings, window),
  }
}

function readUsageReadings(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw new Error(`cannot read usage readings at ${path}: ${error.message}`, { cause: error })
  }
}

const iso = (at) => new Date(at).toISOString()
const format = (value) => value == null ? 'n/a' : value.toLocaleString('en-US', { maximumFractionDigits: 2 })

function printReport(report) {
  console.log(`Claude load — ${report.phase}`)
  console.log(`Window [${iso(report.since)}, ${iso(report.until)})`)
  console.log(`Transcript files scanned: ${report.transcripts}`)
  console.log(`Main session: ${Object.entries(report.mainSession).map(([metric, value]) => `${metric} ${format(value)}`).join(' · ')}`)
  console.log(`Main-session calls outside landed work: ${format(report.unmatchedMainCalls)}. Other Claude calls: ${format(report.otherClaudeCalls)}.`)
  console.log('\nPer landed point, median / mean (sample size)')
  for (const [kind, { points, withCalls, withReviewReceipts, ...metrics }] of Object.entries(report.classes)) {
    console.log(`  ${kind} — ${points} landed, ${withCalls} with main-session calls, ${withReviewReceipts} with review receipts`)
    for (const [metric, values] of Object.entries(metrics)) {
      console.log(`    ${metric}: ${format(values.median)} / ${format(values.mean)} (n=${values.n})`)
    }
  }
  const { fiveMinutes, oneHour, unknown } = report.cacheWrites.writtenByTtl
  console.log(`\nMain-session cache writes (recorded TTL tokens: 5 min ${format(fiveMinutes)}, 1 hour ${format(oneHour)}, unknown ${format(unknown)})`)
  for (const [cause, { tokens, share }] of Object.entries(report.cacheWrites.causes)) {
    console.log(`  ${cause}: ${format(tokens)} (${share == null ? 'n/a' : `${format(share * 100)}%`})`)
  }
  const { previous, latest, claudeBaseline, claudeDropPoints, openaiReserveDropPoints } = report.usageReadings
  if (!latest) {
    console.log('\nPlan quota: no readings')
    return
  }
  const drop = (value) => value == null ? 'n/a' : `${format(value)} percentage points`
  console.log(`\nPlan quota at ${iso(latest.at)}`)
  console.log(`  Claude weekly remaining: ${format(latest.claudeWeeklyPct)}%, resets ${iso(latest.resetAt)}, drop ${drop(claudeDropPoints)}${claudeBaseline ? ` since ${iso(claudeBaseline.at)}` : ''}`)
  console.log(`  Cross-lane reserve: ${format(latest.openaiReservePct)}%, drop ${drop(openaiReserveDropPoints)}${previous ? ` since ${iso(previous.at)}` : ''}`)
}

export async function runClaudeLoad(args, {
  readMerges,
  readingsPath = commonRepoPath('local', 'usage-readings.json'),
  verificationDir = commonRepoPath('local', 'verify-logs'),
}) {
  const { values } = parseArgs({
    args,
    options: {
      'claude-load': { type: 'boolean' },
      since: { type: 'string' },
      until: { type: 'string' },
      phase: { type: 'string' },
      'usage-readings': { type: 'string' },
      json: { type: 'boolean' },
    },
  })
  const window = loadWindow(values)
  const readings = readUsageReadings(values['usage-readings'] ?? readingsPath)
  const merges = readMerges({ since: iso(window.since), until: iso(window.until), includeCommits: true })
  const report = await collectClaudeLoad({ dir: transcriptDir(), merges, window, readings, verificationDir })
  if (values.json) console.log(JSON.stringify(report, null, 2))
  else printReport(report)
}
