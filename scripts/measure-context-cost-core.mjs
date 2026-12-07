// WHAT THE POINT BOUNDARY WAS SUPPOSED TO BUY (point 373, acceptance condition:
// "the point counts as delivered when the rate is measured, not when the mechanism
// runs"). The decision half, pure and Vitest-covered
// (scripts/measure-context-cost-core.test.mjs); the wrapper reads the transcripts.
//
// The claim to test: 80–94 % of the token spend sat above 150k of context because one
// session carried point after point, and at 24/7 that is 1.25 %/h of the weekly quota
// where ~0.6 %/h is what fits. So the numbers that matter are the SHARE of spend from
// large-context turns and the spend PER ACTIVE HOUR — before the boundary went live
// and after.

/**
 * How a turn's billed tokens are weighted into one comparable number. PURE data.
 *
 * These are RATIOS RELATIVE TO AN INPUT TOKEN, not prices: a cache read is cheap, a
 * cache write costs more than a plain input token, an output token costs several. They
 * are the published ratios of the main lane's vendor for its model families and are stated here so
 * a reader can see exactly what the "spend" number means — it is a PROXY, and calling
 * it anything else would be the "measured-not-estimated" mistake this project already
 * made once.
 */
export const COST_WEIGHTS = { input: 1, cacheCreation: 1.25, cacheRead: 0.1, output: 5 }

/** The context size at or above which a turn counts as "large" — the threshold the
 *  original measurement used. */
export const LARGE_CONTEXT_TOKENS = 150_000

/** A gap this long or longer is not work: it separates one active stretch from the next,
 *  so an idle night cannot dilute a per-hour rate into meaninglessness. */
export const IDLE_GAP_MS = 30 * 60 * 1000

/** The four billed counters, under the field names the transcript writes them with. */
export const USAGE_FIELDS = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens']

const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0)

/**
 * What ONE transcript line reports for one counter. PURE.
 *
 * Normally that is the counter itself. The exception is a MODEL FALLBACK: when a
 * response was answered by a second API call under the SAME `message.id`, the final line
 * carries an `iterations` array with one entry per call, and BOTH were billed — while the
 * top-level counter shows only the last of them. Summing the iterations is then the whole
 * bill, and it is what this returns. Measured over this repository's transcripts: 36.764
 * of 49.509 usage lines carry `iterations`, and exactly ONE carries more than one entry.
 */
function lineUsage(usage, field) {
  const iterations = Array.isArray(usage?.iterations) ? usage.iterations : []
  if (iterations.length > 1) return iterations.reduce((a, it) => a + num(it?.[field]), 0)
  return num(usage?.[field])
}

/**
 * The billed usage of ONE API response, folded from the SEVERAL transcript lines the
 * harness wrote it to (one per content block: `thinking`, `text`, `tool_use`, …). PURE.
 *
 * WHY PER-COUNTER MAXIMUM, and not the first line. The lines of one response do NOT all
 * repeat the same usage. `output_tokens` is a STREAMED SNAPSHOT that grows as the
 * response is written (5 → 234 → 234), so taking the first line counts a fraction of what
 * was billed. Measured over 32.697 responses in this repository's transcripts: 13.630 are
 * multi-line and 6.708 of those differ, all but one of them in `output_tokens` alone, and the
 * sequence NEVER falls — first-line folding reported 7,65 M output tokens against 14,09 M
 * actually billed, an undercount of 1,84×.
 *
 * The maximum is taken PER COUNTER, independently, for two reasons: a counter that first
 * appears on a later line is not lost, and no counter is double-counted the way summing
 * the lines would (that inflates the raw total by 38 %). The rule was checked against the
 * raw transcripts rather than assumed: `input_tokens` never varies within a response,
 * `cache_read_input_tokens` varies in one response and rises, and the ONE case where a
 * counter falls is the model fallback `lineUsage` handles above — there the drop is a
 * SECOND billed API call restarting the count, not a snapshot going backwards.
 *
 * Fields that are not counters are carried from the first line unchanged.
 */
export function foldUsage(usages = []) {
  const list = (Array.isArray(usages) ? usages : []).filter(Boolean)
  if (!list.length) return {}
  const folded = { ...list[0] }
  for (const field of USAGE_FIELDS) folded[field] = Math.max(...list.map((u) => lineUsage(u, field)))
  // Keep the lifetime breakdown associated with the selected cache-write count.
  delete folded.cache_creation
  const cacheWrite = list.findLast((u) => lineUsage(u, 'cache_creation_input_tokens') === folded.cache_creation_input_tokens &&
    u.cache_creation != null)
  if (cacheWrite) folded.cache_creation = cacheWrite.cache_creation
  return folded
}

/** One turn's weighted spend, and the context it ran in. PURE. */
export function turnCost(usage = {}) {
  const input = num(usage.input_tokens)
  const cacheCreation = num(usage.cache_creation_input_tokens)
  const cacheRead = num(usage.cache_read_input_tokens)
  const output = num(usage.output_tokens)
  return {
    contextTokens: input + cacheCreation + cacheRead,
    weighted:
      input * COST_WEIGHTS.input +
      cacheCreation * COST_WEIGHTS.cacheCreation +
      cacheRead * COST_WEIGHTS.cacheRead +
      output * COST_WEIGHTS.output,
  }
}

/**
 * The ACTIVE hours a list of timestamps spans. PURE.
 *
 * Sum of the stretches between consecutive turns, counting a gap only while it is
 * shorter than `idleGapMs`. A single turn spans no time, which is the honest answer.
 */
export function activeMs(timestamps = [], { idleGapMs = IDLE_GAP_MS } = {}) {
  const ts = [...(Array.isArray(timestamps) ? timestamps : [])].filter((t) => Number.isFinite(t)).sort((a, b) => a - b)
  let total = 0
  for (let i = 1; i < ts.length; i++) {
    const gap = ts[i] - ts[i - 1]
    if (gap > 0 && gap < idleGapMs) total += gap
  }
  return total
}

/**
 * THE VERDICT over a set of turns. PURE.
 *
 * `turns` is [{ at, usage }]. `boundaryAt` splits BEFORE from AFTER — the moment the
 * boundary mechanism first fired, not a calendar guess.
 *
 * Returns { before, after, ratio } where each side is
 * { turns, weighted, activeHours, weightedPerHour, largeShare }.
 */
export function measureCost({ turns = [], boundaryAt = 0, largeContext = LARGE_CONTEXT_TOKENS, idleGapMs } = {}) {
  const side = () => ({ turns: 0, weighted: 0, weightedLarge: 0, stamps: [] })
  const before = side()
  const after = side()
  for (const t of Array.isArray(turns) ? turns : []) {
    if (!Number.isFinite(t?.at)) continue
    const { contextTokens, weighted } = turnCost(t.usage)
    if (weighted <= 0) continue
    const s = t.at >= boundaryAt ? after : before
    s.turns += 1
    s.weighted += weighted
    if (contextTokens >= largeContext) s.weightedLarge += weighted
    s.stamps.push(t.at)
  }
  const finish = (s) => {
    const hours = activeMs(s.stamps, { idleGapMs }) / 3_600_000
    return {
      turns: s.turns,
      weighted: Math.round(s.weighted),
      activeHours: +hours.toFixed(2),
      weightedPerHour: hours > 0 ? Math.round(s.weighted / hours) : null,
      largeShare: s.weighted > 0 ? +(s.weightedLarge / s.weighted).toFixed(4) : null,
    }
  }
  const b = finish(before)
  const a = finish(after)
  return {
    before: b,
    after: a,
    ratio: b.weightedPerHour && a.weightedPerHour ? +(a.weightedPerHour / b.weightedPerHour).toFixed(3) : null,
  }
}

/**
 * WHY the rate came out where it did: how far each SESSION's context climbed. PURE.
 *
 * The rate alone cannot say whether the boundary is being taken too late or not at
 * all, and "1.11 %/h, still over the ceiling" without a cause is not an actionable
 * finding. `turns` is [{ at, session, usage }].
 *
 * Returns { before, after }, each { sessions, medianPeak, p90Peak, medianTurns,
 * overLarge } — `overLarge` being the share of sessions whose context ever crossed the
 * threshold at all.
 */
export function sessionProfile({ turns = [], boundaryAt = 0, largeContext = LARGE_CONTEXT_TOKENS } = {}) {
  const sides = { before: new Map(), after: new Map() }
  for (const t of Array.isArray(turns) ? turns : []) {
    if (!Number.isFinite(t?.at) || !t?.session) continue
    const { contextTokens } = turnCost(t.usage)
    if (contextTokens <= 0) continue
    const map = t.at >= boundaryAt ? sides.after : sides.before
    const cur = map.get(t.session) ?? { peak: 0, turns: 0 }
    cur.peak = Math.max(cur.peak, contextTokens)
    cur.turns += 1
    map.set(t.session, cur)
  }
  const quantile = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : null)
  const finish = (map) => {
    const rows = [...map.values()]
    const peaks = rows.map((r) => r.peak).sort((a, b) => a - b)
    const counts = rows.map((r) => r.turns).sort((a, b) => a - b)
    return {
      sessions: rows.length,
      medianPeak: quantile(peaks, 0.5),
      p90Peak: quantile(peaks, 0.9),
      medianTurns: quantile(counts, 0.5),
      overLarge: rows.length ? +(peaks.filter((p) => p >= largeContext).length / rows.length).toFixed(3) : null,
    }
  }
  return { before: finish(sides.before), after: finish(sides.after) }
}

/**
 * The %/h the "after" side corresponds to, given the anchor the point states. PURE.
 *
 * The absolute figure cannot be re-derived from a transcript — the weekly quota is not
 * in it — so the honest move is to carry the anchor forward by the MEASURED ratio and
 * say so. `anchorRatePerHour` is the 1.25 %/h the point names for the pre-boundary
 * loop; `fits` is the ~0.6 %/h ceiling it must come under.
 */
export function derivedRate({ ratio, anchorRatePerHour = 1.25, fits = 0.6 } = {}) {
  if (!(Number.isFinite(ratio) && ratio > 0)) return { rate: null, underCeiling: null }
  const rate = +(anchorRatePerHour * ratio).toFixed(3)
  return { rate, underCeiling: rate <= fits }
}

// ---------------------------------------------------------------------------
// WHERE THE TRANSCRIPTS ARE (07.08.2026). The folder used to be a hard-coded
// Windows-derived slug, and on the Linux container that directory simply does not
// exist: the script found no file, reported 0 turns and `n/a` for every figure, and
// exited 0 — a MISS that reads exactly like a measurement. So the folder is derived
// from the checkout instead, and a run that finds no transcript anywhere FAILS LOUD
// rather than printing an empty table.
//
// Both halves are pure: `transcriptCandidates` is string work, and
// `resolveTranscriptDir` takes the "does this hold a transcript?" probe as an
// argument, so the filesystem stays in the wrapper.

/**
 * Claude Code's per-project folder name: every non-alphanumeric character of the
 * project path becomes a dash and a leading drive letter is lowercased
 * (`C:\Users\…\hoa` → `c--Users-…-hoa`, `/workspace/hoa` → `-workspace-hoa`). PURE.
 */
export function projectSlug(path = '') {
  const munged = String(path).replace(/[^A-Za-z0-9]/g, '-')
  return munged.charAt(0).toLowerCase() + munged.slice(1)
}

/**
 * The main checkout behind a path that may be a git worktree of it — a worktree lives
 * at `<repo>/.claude/worktrees/<name>`, and its session transcripts are written under
 * the MAIN checkout's project key. Null when the path is not a worktree. PURE.
 *
 * The same derivation trap once rewrote the retrospective as empty from a worktree
 * (scripts/retro-sources.mjs carries that note); here it would silently halve the
 * measured spend.
 */
export function mainCheckoutOf(root = '') {
  const m = String(root).replace(/\\/g, '/').match(/^(.*?)\/\.claude\/worktrees\/[^/]+\/?$/)
  return m ? m[1] : null
}

/** The historical hard-coded folder, kept as a LAST candidate so a run on the Windows
 *  host from a differently-placed checkout still finds its transcripts. */
export const LEGACY_TRANSCRIPT_SLUG = 'c--Users-Patri-Documents-Developing-hoa'

/**
 * Transcript-folder candidates for a checkout, most specific first. PURE — the path
 * `join` is the caller's, so this needs no path module and no filesystem.
 *
 * The slug is offered as derived and, when it ends in a dash, also without it, because
 * the harness does not strip one: a repo root carrying a trailing separator produces `-workspace-hoa-`,
 * and that directory really does exist next to `-workspace-hoa` on this machine.
 * Which of the two holds transcripts is decided by looking, not by guessing.
 */
export function transcriptCandidates({ repoRoot = '', projectsDir = '', join = (a, b) => `${a}/${b}` } = {}) {
  const slugs = []
  for (const root of [repoRoot, mainCheckoutOf(repoRoot)]) {
    if (!root) continue
    const slug = projectSlug(root)
    slugs.push(slug)
    if (slug.endsWith('-')) slugs.push(slug.replace(/-+$/, ''))
  }
  slugs.push(LEGACY_TRANSCRIPT_SLUG)
  const seen = new Set()
  return slugs.filter((s) => s && !seen.has(s) && seen.add(s)).map((s) => join(projectsDir, s))
}

/**
 * The first candidate that actually HOLDS a transcript, or a throw naming every path
 * tried. PURE: the `hasTranscripts` probe is injected.
 *
 * Existence is deliberately NOT the test. An empty, stale project folder exists on
 * this machine, and accepting it would reproduce the very failure this replaces — a
 * silent zero presented as a result.
 */
export function resolveTranscriptDir(candidates = [], hasTranscripts = () => false) {
  for (const dir of candidates) {
    if (dir && hasTranscripts(dir)) return dir
  }
  throw new Error(
    'measure-context-cost: no transcripts found. Tried:\n' +
      (candidates.length ? candidates.map((d) => `  ${d}`).join('\n') : '  (no candidates)') +
      '\nPoint the tool at the right folder with MEASURE_TRANSCRIPTS_DIR=<dir>.',
  )
}

// ---------------------------------------------------------------------------
// THE SCOPE OF THE COUNT (08.08.2026). The tool used to read only the TOP-LEVEL
// `*.jsonl` of the project folder, and on this host that is a minority of the
// transcripts: the rest are DELEGATED-AGENT transcripts under `<session>/subagents/`.
// Their spend bills against the same weekly quota, so the top-level figure is a FLOOR,
// not the rate.
//
// Both are reported, side by side, because they answer different questions:
//   topLevel — what the 30.07.2026 anchor (1.11 %/h) was measured on, so the two stay
//              comparable across the change;
//   full     — the honest total, and the scope the point's verdict is read off.
// Neither replaces the other, and the report has to make plain which is which.

/** The two scopes, in reporting order, with the words the report uses for them. */
export const SCOPE_ORDER = ['topLevel', 'full']
export const SCOPE_LABELS = {
  topLevel: 'top-level only',
  full: 'full (incl. subagents)',
}
export const SCOPE_NOTES = {
  topLevel: 'comparable with the 30.07.2026 anchor — this is what that figure was measured on',
  full: "the honest total — the point's verdict is read off THIS scope",
}

/**
 * Which scope a transcript belongs to, from its path RELATIVE to the project folder.
 * PURE — no filesystem, so the walk stays in the wrapper.
 *
 * A file directly in the folder is a session transcript (`top-level`); anything nested
 * — in practice `<session>/subagents/agent-*.jsonl` — is a delegated agent's.
 */
export function transcriptScope(relPath = '') {
  const norm = String(relPath).replace(/\\/g, '/').replace(/^\.?\//, '')
  return norm.includes('/') ? 'subagent' : 'top-level'
}

/**
 * The turn list per scope. PURE. `turns` is [{ at, usage, session, scope }] where
 * `scope` is what `transcriptScope` returned for the file the turn was read from.
 *
 * `full` is every turn and `topLevel` the subset from the folder's own transcripts, so
 * `full` is a SUPERSET by construction — the full count can never come out below the
 * top-level one, whatever the input.
 */
export function scopedTurns(turns = []) {
  const all = (Array.isArray(turns) ? turns : []).filter(Boolean)
  return { topLevel: all.filter((t) => t.scope !== 'subagent'), full: all }
}

/**
 * THE VERDICT in BOTH scopes. PURE — `measureCost`, `derivedRate` and `sessionProfile`
 * applied once per scope, so a scope is never a differently-computed number.
 *
 * Returns { topLevel, full }, each { turnsRead, subagentTurns, before, after, ratio,
 * rate, underCeiling, sessions }.
 */
export function measureScopes({
  turns = [],
  boundaryAt = 0,
  anchorRatePerHour,
  fits,
  largeContext = LARGE_CONTEXT_TOKENS,
  idleGapMs,
} = {}) {
  const sets = scopedTurns(turns)
  const out = {}
  for (const scope of SCOPE_ORDER) {
    const set = sets[scope]
    const cost = measureCost({ turns: set, boundaryAt, largeContext, idleGapMs })
    out[scope] = {
      turnsRead: set.length,
      subagentTurns: set.filter((t) => t.scope === 'subagent').length,
      ...cost,
      ...derivedRate({ ratio: cost.ratio, anchorRatePerHour, fits }),
      sessions: sessionProfile({ turns: set, boundaryAt, largeContext }),
    }
  }
  return out
}
