// Pure decision logic for the CI-status Stop hook (ci-status-guard.mjs).
// Classifies the GitHub Actions runs for every pushed ref (`refTargets`,
// `sweepTargets`) and decides block/notify. WHERE a red's cause lies — this
// repository or GitHub's side — is decided next door in ci-failure-cause-core.mjs
// and shapes the message blockReason writes. A red on a feature ref whose OPEN
// point in TASKS.md names its run id (`chargedRunIds`) is reported, not blocked;
// main is never exempt. No I/O; the synchronous helpers never
// throw, while `sweepTargets` rejects only when an injected callback does —
// Vitest-covered in
// ci-status-guard-core.test.mjs. Accepts both the `gh run list --json` field
// names (databaseId/headSha/workflowName/url) and the REST API's
// (id/head_sha/name/html_url), since the wrapper feeds the REST shape today
// and gh's shape if that CLI ever gets installed.

const FAILED_CONCLUSIONS = new Set(['failure', 'cancelled', 'timed_out', 'startup_failure'])
const OK_CONCLUSIONS = new Set(['success', 'neutral', 'skipped'])

function runSha(r) {
  return String((r && (r.headSha ?? r.head_sha)) ?? '')
}
function runId(r) {
  return (r && (r.databaseId ?? r.id)) ?? null
}
function runName(r) {
  return String((r && (r.workflowName ?? r.name)) ?? 'workflow')
}
function runUrl(r) {
  return String((r && (r.url ?? r.html_url)) ?? '')
}
function runAttempt(r) {
  const value = Number(r && (r.runAttempt ?? r.run_attempt))
  return Number.isSafeInteger(value) && value > 0 ? value : 1
}

/** The commit-status context ci-gate-verdict posts on a soft `feat/**` run. */
export const GATE_STATUS_CONTEXT = 'ci/gate (branch)'

/** The run's web page — what a commit status's `target_url` names. The REST
 *  shape carries BOTH `url` (the API endpoint) and `html_url`; gh's `url` is
 *  the web page. So html_url wins here, unlike `runUrl`. */
function runHtmlUrl(r) {
  return String((r && (r.html_url ?? r.url)) ?? '')
}
function runBranch(r) {
  return String((r && (r.headBranch ?? r.head_branch)) ?? '')
}
/** `origin/feat/x` → `feat/x`: the branch a pushed ref target names. */
export function refBranch(ref) {
  return String(ref ?? '').replace(/^refs\/heads\//, '').replace(/^(refs\/remotes\/)?origin\//, '')
}
/** The branch a target (or a wait) is judged as: the HEAD fallback carries its
 *  real branch in `branch`, since its ref is the bare word HEAD. */
export function targetBranch(target) {
  return String(target?.branch || refBranch(target?.ref))
}
/** A wait's target for a renewal or alert: keeps the HEAD fallback's branch,
 *  which a bare `{ ref, sha }` would drop (review P2, 13.10.2026). */
export function waitTarget(wait) {
  return { ref: wait?.ref, sha: wait?.sha, ...(wait?.branch ? { branch: String(wait.branch) } : {}) }
}

/**
 * Attach each run's `ci/gate (branch)` commit status to it as `gate`.
 *
 * WHY (12.10.2026, run 38277768235): a `feat/**` push runs every CI step with
 * `continue-on-error`, so a red gate CONCLUDES `success` and only the commit
 * status says `failure`. Reading conclusions alone reported that branch green.
 * A status is matched to its run by `target_url` (the run's html_url); `statuses`
 * is GitHub's newest-first list, so the first status per run is its verdict.
 * Attaching changes no verdict: `foldGate` does that, for the target's branch.
 */
export function withGateStatuses(runs, statuses) {
  if (!Array.isArray(runs) || !Array.isArray(statuses) || statuses.length === 0) return runs
  const verdict = new Map()
  for (const s of statuses) {
    if (String(s?.context ?? '') !== GATE_STATUS_CONTEXT) continue
    const url = String(s?.target_url ?? '')
    if (url && !verdict.has(url)) verdict.set(url, s)
  }
  return runs.map((r) => {
    const s = verdict.get(runHtmlUrl(r))
    return s ? { ...r, gate: { state: String(s.state ?? ''), description: String(s.description ?? '') } } : r
  })
}

/**
 * A completed, ok-concluded run whose attached gate is `failure`/`error` becomes
 * `failure` — but ONLY a run of the TARGET's own branch. One sha can carry runs
 * of several refs (a feature branch created at main's tip), and `refTargets`
 * gives that sha to main: a red feature gate must not paint main red. Without a
 * branch nothing is folded, so main and every caller that names none read as
 * before.
 */
function foldGate(runs, branch) {
  if (!Array.isArray(runs) || !branch) return runs
  return runs.map((r) => {
    if (!['failure', 'error'].includes(String(r?.gate?.state ?? ''))) return r
    if (runBranch(r) !== branch) return r
    if (String(r?.status ?? '') !== 'completed' || !OK_CONCLUSIONS.has(String(r?.conclusion ?? ''))) return r
    return { ...r, conclusion: 'failure' }
  })
}

/** The runs as the TARGET sees them: statuses attached (when given) and the
 *  target branch's red gates folded in. */
function gatedRuns(runs, { statuses = null, branch = '' } = {}) {
  return foldGate(withGateStatuses(runs, statuses), branch)
}

/**
 * After the cancellation reduction: a target whose OWN branch carries a red gate
 * is judged by its own branch's runs only, so another branch's newer run of the
 * same workflow on the same sha cannot supersede that red (review 13.10.2026).
 * Without a red gate on the target branch nothing changes — main never posts
 * one, so main reads exactly as before.
 */
function scopeToBranch(runs, branch) {
  if (!branch) return runs
  const own = runs.filter((r) => runBranch(r) === branch)
  return own.some((r) => r?.gate && String(r.conclusion ?? '') === 'failure') ? own : runs
}

/**
 * Read EVERY page of a commit's statuses (`fetchPage(n)` → array or null), or
 * null when the read is incomplete: a red gate on an unread page must never
 * let the run pass as green (four-eyes review 13.10.2026).
 */
export async function readAllStatusPages(fetchPage, { perPage = 100, maxPages = 10 } = {}) {
  const all = []
  for (let page = 1; page <= maxPages; page++) {
    const batch = await fetchPage(page)
    if (!Array.isArray(batch)) return null
    all.push(...batch)
    if (batch.length < perPage) return all
  }
  return null // more pages than the cap: incomplete, so unreadable
}

/**
 * The runs for ONE workflow at ONE sha, reduced to the single run that carries
 * the verdict — with SUPERSEDED CANCELLATIONS DROPPED FIRST.
 *
 * WHY (21.08.2026, measured on this batch): the same commit is run under more
 * than one ref. Creating `feat/<point>` at main's tip pushes main's sha a second
 * time, GitHub starts a second "CI" run for it, and the author's first commit
 * then cancels that run through `concurrency: cancel-in-progress`. That
 * cancellation is NEWER than main's own concluded run, so "newest id wins" let
 * it bury a green main — the guard reported origin/main RED against a sha whose
 * own CI run had succeeded, and demanded a fixing push that no code could
 * supply. It reproduces at EVERY point, because branching off main is the
 * routine first act of one.
 *
 * A cancellation carries NO information about the code: the run was stopped, it
 * did not judge. So it counts only when it is the ONLY verdict that workflow
 * reached on that commit — a genuinely cancelled lone run still demands
 * attention. The moment another run of the same workflow on the same sha
 * CONCLUDED, that conclusion is the evidence and the cancellation is noise.
 *
 * Note this never turns a red green: `failure`, `timed_out` and
 * `startup_failure` are untouched, and dropping a cancellation only ever
 * uncovers the verdict standing behind it — which may itself be red.
 */
function verdictRuns(runs, headSha) {
  const mine = runs.filter((r) => runSha(r) === headSha)
  const concluded = new Set()
  for (const r of mine) {
    if (String(r?.status ?? '') !== 'completed') continue
    if (String(r?.conclusion ?? '') === 'cancelled') continue
    concluded.add(runName(r))
  }
  return mine.filter(
    (r) => !(String(r?.conclusion ?? '') === 'cancelled' && concluded.has(runName(r))),
  )
}

/** Newest run per workflow name, from an already sha-filtered list. */
function newestPerWorkflowFrom(runs) {
  const newest = new Map()
  for (const r of runs) {
    const key = runName(r)
    const prev = newest.get(key)
    if (!prev || Number(runId(r) ?? 0) > Number(runId(prev) ?? 0)) newest.set(key, r)
  }
  return newest
}

/**
 * Classify the CI state for `headSha` from a list of workflow runs.
 * Per workflow only the NEWEST run counts (a green re-run supersedes its red
 * predecessor), after `verdictRuns` has dropped superseded cancellations — the
 * same reduction `failedRuns` and `recoveredWorkflows` use. Across workflows:
 * any red → 'failed'; else any unfinished → 'pending'; else any green →
 * 'success'; else 'none' (fail-open). `gate` (optional): `{ statuses, branch }`
 * — the commit statuses for `headSha` and the TARGET's branch (`gatedRuns`).
 * @returns {{state:'failed'|'pending'|'success'|'none', runId?, workflowName?, conclusion?, runAttempt?, url?}}
 */
export function classifyRuns(runs, headSha, gate = {}) {
  try {
    if (!Array.isArray(runs) || !headSha) return { state: 'none' }
    const mine = scopeToBranch(verdictRuns(gatedRuns(runs, gate), headSha), gate?.branch)
    if (mine.length === 0) return { state: 'none' }

    const newestPerWorkflow = newestPerWorkflowFrom(mine)

    let pending = null
    let success = null
    for (const r of newestPerWorkflow.values()) {
      const status = String(r?.status ?? '')
      const conclusion = String(r?.conclusion ?? '')
      if (status !== 'completed') {
        pending = r // queued / in_progress / waiting — CI still deciding
        continue
      }
      if (FAILED_CONCLUSIONS.has(conclusion)) {
        return {
          state: 'failed',
          runId: runId(r),
          workflowName: runName(r),
          conclusion,
          runAttempt: runAttempt(r),
          url: runUrl(r),
        }
      }
      if (OK_CONCLUSIONS.has(conclusion)) success = r
      // unknown conclusion (stale, action_required, …) → counts as nothing (fail-open)
    }
    // Counted over the raw runs: same-named workflows must not fold into one.
    const pendingCount = mine.filter((r) => String(r?.status ?? '') !== 'completed').length
    if (pending) return { state: 'pending', runId: runId(pending), workflowName: runName(pending), pendingCount }
    if (success) return { state: 'success', runId: runId(success), workflowName: runName(success) }
    return { state: 'none' }
  } catch {
    return { state: 'none' } // pure fail-open — a guard bug never blocks
  }
}

/**
 * EVERY failed run on this head, newest per workflow, in the same shape
 * `classifyRuns` returns for the one it picks.
 *
 * WHY (four-eyes review, 06.08.2026): `classifyRuns` names ONE red, and which
 * one is API list order. That was harmless while every red blocked. It stopped
 * being harmless when a red GitHub caused may waive the block: a famine-shaped
 * watchdog run created a second later would then excuse a genuinely red CI run
 * standing on the same commit. The waiver must be judged against ALL of them.
 */
export function failedRuns(runs, headSha, gate = {}) {
  try {
    if (!Array.isArray(runs) || !headSha) return []
    const newestPerWorkflow = newestPerWorkflowFrom(scopeToBranch(verdictRuns(gatedRuns(runs, gate), headSha), gate?.branch))
    return [...newestPerWorkflow.values()]
      .filter((r) => String(r?.status ?? '') === 'completed' && FAILED_CONCLUSIONS.has(String(r?.conclusion ?? '')))
      .map((r) => ({
        state: 'failed',
        runId: runId(r),
        workflowName: runName(r),
        conclusion: String(r?.conclusion ?? ''),
        runAttempt: runAttempt(r),
        url: runUrl(r),
      }))
  } catch {
    return []
  }
}

/**
 * The first workflow whose NEWEST run on this head has not completed, in the
 * shape `classifyRuns` gives a pending one; null when every workflow finished.
 * A charged red must not release the turn while a sibling is still running
 * (review 15.10.2026): `classifyRuns` names the red and hides that wait.
 */
export function unfinishedRun(runs, headSha, gate = {}) {
  try {
    if (!Array.isArray(runs) || !headSha) return null
    const newestPerWorkflow = newestPerWorkflowFrom(scopeToBranch(verdictRuns(gatedRuns(runs, gate), headSha), gate?.branch))
    for (const r of newestPerWorkflow.values()) {
      if (String(r?.status ?? '') !== 'completed') return { state: 'pending', runId: runId(r), workflowName: runName(r) }
    }
    return null
  } catch {
    return null
  }
}

/**
 * The workflows whose NEWEST run on this head completed with a conclusion that
 * is not a failure (an unknown conclusion counts too) — i.e. the ones whose
 * waiver clock no longer applies.
 *
 * WHY (four-eyes review 06.08.2026, finding 1): the outage waiver's clock is
 * kept per workflow, and the guard returns early on a head that is not red —
 * so without this the clock would survive the recovery. The next genuine famine
 * for that workflow would then read as an already-expired waiver and escalate at
 * once, with an absurd age, in the FALSE-ALARM direction.
 */
export function recoveredWorkflows(runs, headSha, gate = {}) {
  try {
    if (!Array.isArray(runs) || !headSha) return []
    const newestPerWorkflow = newestPerWorkflowFrom(scopeToBranch(verdictRuns(gatedRuns(runs, gate), headSha), gate?.branch))
    return [...newestPerWorkflow.entries()]
      .filter(([, r]) => String(r?.status ?? '') === 'completed' && !FAILED_CONCLUSIONS.has(String(r?.conclusion ?? '')))
      .map(([name]) => name)
  } catch {
    return []
  }
}

// ---------------------------------------------------------------------------
// CONFIRM GREEN, not "notice red" (point 387, 30.07.2026).
//
// The guard used to ask about `git rev-parse HEAD` alone. Through the night of
// 30.07. the owning session's HEAD was `main` and green while every push of a
// delegated agent's branch failed CI: thirteen "Run failed" mails, and the one
// session that could have fixed it never learned. Those refs must stay visible,
// but an actively authored branch is not the supervisor's turn-end gate. Main
// and branches handed back as landing candidates are.
//
// So the unit of judgement is the PUSHED REF, and the demand is not "notice a
// red" but "confirm the run for that exact sha CONCLUDED green" — which closes
// the whole class regardless of cause, platform differences included, where
// merely noticing red closes only the cases someone happens to look at.
//
// CHEAPNESS IS PART OF THE SPEC: the overwhelmingly common turn pushes nothing
// and must cost next to nothing. The ref list therefore comes from the local
// reflog of pushes (a handful of local git calls in the wrapper, no per-branch
// API sweep), and every answer that can never change again is cached per sha
// for the push window, so a repeat turn asks GitHub nothing at all.
// ---------------------------------------------------------------------------

/** How far back a push still counts as this session's outstanding work. */
export const PUSH_WINDOW_MS = 24 * 60 * 60 * 1000
/** How long a pushed sha may show NO run before we accept that none will come
 *  (a commit no workflow covers — a `board` push, a worktree branch, a
 *  `[skip ci]` commit). */
export const RUN_GRACE_MS = 3 * 60 * 1000
/** How long an unfinished run is waited for before the wait fails OPEN. A wait
 *  without a ceiling would trap a session behind a queue that never drains. */
export const WAIT_BUDGET_MS = 30 * 60 * 1000
/** Minimum spacing between two API calls for the same non-terminal sha, so a
 *  blocked or waiting session re-asks about once a minute, not once a turn. */
export const RECHECK_MS = 60 * 1000
/** The durable observer starts quickly, then backs off to a bounded interval.
 *  The 900-second launcher tick is recovery only; it is never this clock. */
const CI_WAIT_BACKOFF_MIN_MS = 15 * 1000
const CI_WAIT_BACKOFF_MAX_MS = 90 * 1000
/** Schema version for the renewable wait stored beside the sha cache. */
const CI_WAIT_VERSION = 1
/** How old an outage-waiver clock (its first sighting) may grow before it is
 *  forgotten — the clock is never refreshed while the famine lasts. */
export const FAMINE_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** Stable identity of one workflow run. GitHub keeps the run id across a
 * failed-jobs re-run; that is deliberately one wait while `run_attempt` moves. */
export function ciWaitIdentity({ target, classification } = {}) {
  const ref = typeof target?.ref === 'string' ? target.ref : ''
  const sha = typeof target?.sha === 'string' ? target.sha : ''
  const workflow = typeof classification?.workflowName === 'string' ? classification.workflowName : ''
  const run = classification?.runId
  if (!ref || !sha || !workflow || (typeof run !== 'number' && typeof run !== 'string')) return null
  return `${ref}:${sha}:${workflow}:${String(run)}`
}

/**
 * Create or renew the durable observation of an unfinished workflow run.
 *
 * The wake token and current-attempt deadline never move on a repeat Stop:
 * replacing the token would orphan the already-running observer, and replacing
 * the deadline would silently extend one attempt forever. A failed-jobs re-run
 * is a new attempt, however, so it gets a fresh budget without replacing the
 * observer. Last observation and observation count always move. Token creation
 * stays injected so this module remains deterministic under a fake clock.
 */
export function renewCiWait(previous, observation, {
  now = Date.now(),
  makeWakeToken = () => '',
  waitBudgetMs = WAIT_BUDGET_MS,
} = {}) {
  try {
    const identity = ciWaitIdentity(observation)
    if (!identity || observation?.classification?.state !== 'pending' || !Number.isFinite(Number(now))) return null
    const same = previous?.v === CI_WAIT_VERSION && previous?.identity === identity && previous?.state === 'pending' && previous?.terminal == null
    const runAttempt = observation.classification.runAttempt ?? previous?.runAttempt ?? 1
    const rerunKey = observation.classification.rerunKey ?? previous?.rerunKey ?? null
    const newAttempt = same && (
      (observation.classification.rerunKey != null && observation.classification.rerunKey !== previous?.rerunKey) ||
      (Number.isFinite(Number(observation.classification.runAttempt)) &&
        Number.isFinite(Number(previous?.runAttempt)) &&
        Number(observation.classification.runAttempt) > Number(previous.runAttempt))
    )
    const firstObservationAt = same && Number.isFinite(previous.firstObservationAt)
      ? previous.firstObservationAt
      : Number.isFinite(observation?.observedAt)
        ? observation.observedAt
        : Number(now)
    const observedBudgetStart = Number.isFinite(observation?.firstSeenAt) ? observation.firstSeenAt : firstObservationAt
    const budgetStartedAt = newAttempt
      ? (Number.isFinite(observation?.observedAt) ? observation.observedAt : Number(now))
      : same && Number.isFinite(previous?.budgetStartedAt)
        ? previous.budgetStartedAt
        : observedBudgetStart
    const wakeToken = same && typeof previous.wakeToken === 'string' && previous.wakeToken
      ? previous.wakeToken
      : String(makeWakeToken() ?? '')
    if (!wakeToken) return null
    return {
      v: CI_WAIT_VERSION,
      identity,
      state: 'pending',
      ref: observation.target.ref,
      ...(observation.target.branch ? { branch: String(observation.target.branch) } : {}),
      sha: observation.target.sha,
      workflow: observation.classification.workflowName,
      runId: observation.classification.runId,
      runAttempt,
      rerunKey,
      firstObservationAt,
      budgetStartedAt,
      lastObservationAt: Number(now),
      deadline: same && !newAttempt && Number.isFinite(previous.deadline)
        ? previous.deadline
        : budgetStartedAt + waitBudgetMs,
      wakeToken,
      observations: same && Number.isSafeInteger(previous.observations) ? previous.observations + 1 : 1,
      observer: same && previous.observer && typeof previous.observer === 'object'
        ? { ...previous.observer }
        : null,
      terminal: null,
    }
  } catch {
    return null
  }
}

/** Persist one observer result. Pending renews the observation without changing
 * identity/deadline/token; terminal keeps the full wait visible for the guarded
 * successor request. Unknown/API-failure results leave the durable truth alone. */
export function observeCiWait(wait, classification, { now = Date.now() } = {}) {
  try {
    if (wait?.v !== CI_WAIT_VERSION || wait?.state !== 'pending' || !wait?.wakeToken) return wait ?? null
    const state = String(classification?.state ?? '')
    if (state === 'pending') {
      return {
        ...wait,
        lastObservationAt: Number(now),
        observations: Number.isSafeInteger(wait.observations) ? wait.observations + 1 : 1,
      }
    }
    if (state !== 'success' && state !== 'failed') return wait
    const verdict = state === 'success' ? 'green' : 'red'
    return {
      ...wait,
      state,
      lastObservationAt: Number(now),
      observations: Number.isSafeInteger(wait.observations) ? wait.observations + 1 : 1,
      observer: null,
      terminal: {
        state,
        verdict,
        observedAt: Number(now),
        conclusion: classification?.conclusion ?? null,
        url: classification?.url ?? null,
      },
    }
  } catch {
    return wait ?? null
  }
}

/** Reconcile one completed sweep with the durable wait under the state lock.
 * Terminal written by a concurrent observer outranks a stale pending response;
 * a genuinely new run identity can still begin the next wait. */
/**
 * Whether the Stop hook may let the turn end on a pure CI wait. Only when a
 * measured-live observer holds the durable wait and every still-pending
 * observed run IS that wait: an unrelated wake token, a second pending ref or
 * workflow, or a failed observer launch keeps the block (cross-vendor review 08.12.2026).
 */
/** Launch a detached child; its asynchronous `error` is swallowed so a failed
 * launch never crashes the Stop hook. False when spawn throws synchronously. */
export function launchDetached(spawnFn, command, args, cwd) {
  try {
    const child = spawnFn(command, args, { cwd, detached: true, windowsHide: true, stdio: 'ignore' })
    child.on('error', () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}

/** True only when GitHub reports exactly one run for the sha, all of it read,
 * and that run has not finished: no sibling, branch-scoped-away, unread-page or
 * oddly concluded run can then hide beside the wait. */
const UNFINISHED_STATUSES = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested'])
export function soleUnfinishedRun(runs) {
  return Array.isArray(runs) && runs.length === 1 && runs.totalCount === 1 &&
    UNFINISHED_STATUSES.has(String(runs[0]?.status ?? ''))
}

/** The stored wait, read before and after the observer's liveness probe, is
 * still the very wait the sweep matched: same state, token and run identity on
 * both reads, so no terminal verdict or renewal slipped in during the probe. */
export function storedWaitStillHolds({ wait, before, after, observerAlive }) {
  const same = (stored) => stored?.state === 'pending' && Boolean(wait?.wakeToken) &&
    stored?.wakeToken === wait.wakeToken && Boolean(wait?.identity) && stored?.identity === wait.identity
  return observerAlive === true && same(before) && same(after)
}

export function stopMayReleaseWait({ waitOnly, durableWait, observerAlive, observations = [], failedOpen = [], skipped = [] } = {}) {
  if (waitOnly !== true || observerAlive !== true) return false
  if (durableWait?.state !== 'pending' || !durableWait?.wakeToken || !durableWait?.identity) return false
  // Deliberately coarse: EVERY observation of the sweep must be this one wait
  // with exactly one unfinished run, and nothing failed open; any other ref,
  // red, waived red or sibling run keeps the block. Report-only refs count
  // too, a ref skipped on a cached answer is unobserved, and a cached pending
  // count may predate the raw-run count, so only fresh observations release.
  if ((failedOpen ?? []).length > 0 || (skipped ?? []).length > 0 || observations.length === 0) return false
  return observations.every((item) => item?.cached !== true && item?.soleRun === true &&
    item?.classification?.state === 'pending' &&
    item.classification.pendingCount === 1 && ciWaitIdentity(item) === durableWait.identity)
}

export function reconcileCiWait(previous, observations = [], options = {}) {
  try {
    const list = Array.isArray(observations) ? observations : []
    const matching = previous?.identity
      ? list.find((item) => ciWaitIdentity(item) === previous.identity)
      : null
    if (matching?.classification?.state === 'pending') {
      return previous?.state === 'pending'
        ? renewCiWait(previous, matching, options) ?? previous
        : previous ?? null
    }
    if (matching) return observeCiWait(previous, matching.classification, options)
    if (previous?.state === 'pending') return previous
    const pending = list.find((item) => item?.classification?.state === 'pending')
    return pending ? renewCiWait(null, pending, options) : previous ?? null
  } catch {
    return previous ?? null
  }
}

/** Archive the terminal wait only for the successor carrying its wake token. */
export function acknowledgeCiWaitState(state, wakeToken, { now = Date.now() } = {}) {
  try {
    const current = state && typeof state === 'object' ? state : {}
    const wait = current.ciWait
    if (!wait?.terminal || typeof wakeToken !== 'string' || wait.wakeToken !== wakeToken) {
      return { state: current, acknowledged: false }
    }
    return {
      acknowledged: true,
      state: {
        ...current,
        lastCiWait: { ...wait, recoveredAt: now },
        ciWait: null,
      },
    }
  } catch {
    return { state: state && typeof state === 'object' ? state : {}, acknowledged: false }
  }
}

/** Exponential bounded backoff for the detached observer. The deadline is not
 * consulted: it releases the interaction, never the observation. */
export function ciWaitBackoffMs(wait, {
  minMs = CI_WAIT_BACKOFF_MIN_MS,
  maxMs = CI_WAIT_BACKOFF_MAX_MS,
} = {}) {
  const count = Number.isSafeInteger(wait?.observations) && wait.observations > 0 ? wait.observations : 1
  return Math.min(Math.max(1, Number(maxMs) || CI_WAIT_BACKOFF_MAX_MS), Math.max(1, Number(minMs) || CI_WAIT_BACKOFF_MIN_MS) * (2 ** Math.min(count - 1, 6)))
}

/** `%gD` under `--date=unix`: `refs/remotes/origin/x@{1786125241}`. */
const REFLOG_LINE = /^(.+)@\{(\d+)\}\t([0-9a-f]{7,40})\t(.*)$/

/**
 * The refs THIS repository pushed, newest push per ref, from
 * `git reflog --date=unix --format='%gD%x09%H%x09%gs' --all`.
 *
 * A push is the only reflog message that proves WE sent it — a fetch writes
 * "fetch:" and would hand us every branch anyone else moved. Entries outside the
 * window are dropped, so the list is bounded by recent activity rather than by
 * repository age.
 */
export function pushedRefsFromReflog(text, { now = Date.now(), windowMs = PUSH_WINDOW_MS } = {}) {
  try {
    const newest = new Map()
    for (const line of String(text ?? '').split(/\r?\n/)) {
      const m = REFLOG_LINE.exec(line)
      if (!m) continue
      const [, selector, ts, sha, message] = m
      if (!selector.startsWith('refs/remotes/')) continue
      if (!/^update by push\b/.test(message)) continue
      const at = Number(ts) * 1000
      if (!Number.isFinite(at) || at <= 0 || now - at > windowMs) continue
      const ref = selector.slice('refs/remotes/'.length)
      const prev = newest.get(ref)
      if (!prev || at > prev.at) newest.set(ref, { ref, sha, at })
    }
    return [...newest.values()].sort((a, b) => b.at - a.at)
  } catch {
    return []
  }
}

/**
 * The shas to ask GitHub about, in the order they matter: HEAD's own first when
 * it has a push reflog entry, then the remaining pushes newest first; a HEAD
 * pushed only from elsewhere is appended last.
 *
 * A ref that no longer exists is DROPPED — a branch deleted after its merge must
 * not be reported forever. A sha reached under two names is asked about once.
 * HEAD is included when it is pushed but carries no push reflog entry of ours
 * (pushed from another clone), which keeps the guard's old guarantee intact.
 */
export function refTargets({ pushed = [], existingRefs = [], headSha = '', headPushed = false, headBranch = '' } = {}) {
  try {
    const exists = new Set(existingRefs)
    const seenShas = new Map()
    const live = []
    for (const p of [...pushed].sort((a, b) => Number(b?.at ?? 0) - Number(a?.at ?? 0))) {
      if (!p?.ref || !p?.sha || !exists.has(p.ref)) continue
      const previous = seenShas.get(p.sha)
      if (previous !== undefined) {
        // Main always gates. When creating a feature branch pushes main's tip
        // under a second ref, SHA de-duplication must not discard that fact in
        // favour of the newer feature-ref reflog entry.
        if (p.ref === 'origin/main' && live[previous]?.ref !== 'origin/main') {
          live[previous] = { ref: p.ref, sha: p.sha, at: Number(p.at) || 0 }
        }
        continue
      }
      seenShas.set(p.sha, live.length)
      live.push({ ref: p.ref, sha: p.sha, at: Number(p.at) || 0 })
    }
    // HEAD's own sha leads: it is what the session is standing on.
    live.sort((a, b) => (a.sha === headSha ? -1 : 0) - (b.sha === headSha ? -1 : 0))
    if (headPushed && headSha && !seenShas.has(headSha)) {
      // The bare word HEAD names no branch a run carries, so the gate could not
      // be folded in; the real branch travels beside it (review 13.10.2026).
      live.push({ ref: 'HEAD', sha: headSha, at: 0, ...(headBranch ? { branch: String(headBranch) } : {}) })
    }
    return live
  } catch {
    return []
  }
}

const branchName = (ref) => String(ref ?? '').trim().replace(/^refs\/remotes\//, '').replace(/^refs\/heads\//, '').replace(/^origin\//, '')

/**
 * Decide which pushed refs own the supervisor's turn end.
 *
 * Main and every branch no longer covered by a live author declaration gate.
 * A declared author branch remains visible but report-only until that exact
 * declaration ends. HEAD is conservative because its branch identity was lost
 * before this pure layer received it.
 */
export function selectCiTargets({ targets = [], liveAuthorBranches = [] } = {}) {
  try {
    const authored = new Set((Array.isArray(liveAuthorBranches) ? liveAuthorBranches : []).map(branchName).filter(Boolean))
    return (Array.isArray(targets) ? targets : []).map((target) => {
      const branch = branchName(target?.ref)
      const reportOnly = branch !== 'main' && branch !== 'HEAD' && authored.has(branch)
      return { ...target, disposition: reportOnly ? 'report' : 'gate' }
    })
  } catch {
    // A selection bug may never exempt a ref from the gate.
    return (Array.isArray(targets) ? targets : []).map((target) => ({ ...target, disposition: 'gate' }))
  }
}

/**
 * The cached answer for a sha, or null when GitHub must be asked again.
 * `success`/`nocheck` are terminal — the run for a sha concluded once and for
 * all, so they are not re-asked while cached (`pruneShaCache` drops them past
 * the push window). `pending`/`failed` are NOT: a re-run turns a
 * red green and an unfinished run finishes, so they only mute the API for
 * RECHECK_MS, which is what keeps a blocked session from hammering it.
 */
export function cachedAnswer(entry, now = Date.now(), recheckMs = RECHECK_MS) {
  try {
    const state = String(entry?.state ?? '')
    if (state === 'success' || state === 'nocheck') return state
    if (state === 'pending' || state === 'failed') {
      return now - Number(entry?.checkedAt ?? 0) < recheckMs ? state : null
    }
    return null
  } catch {
    return null
  }
}

/**
 * What a classified run state means for a pushed sha.
 *   red      — block, and say which ref.
 *   green    — landed; cache it and never ask again.
 *   wait     — the run has not concluded; NOT a pass.
 *   gave-up  — waited past the budget; fail OPEN with a stated reason.
 *   nocheck  — no run appeared within the grace; no workflow covers this COMMIT
 *              (a board push, a worktree branch, a `[skip ci]` rescue commit).
 *   pass     — no run yet, still inside the grace: allow, but do NOT cache, so
 *              the run that appears a second later is still judged next turn.
 */
export function refVerdict({ state, at = 0, now = Date.now(), graceMs = RUN_GRACE_MS, waitBudgetMs = WAIT_BUDGET_MS } = {}) {
  const age = now - (Number(at) || 0)
  if (state === 'failed') return 'red'
  if (state === 'success') return 'green'
  if (state === 'pending') return age > waitBudgetMs ? 'gave-up' : 'wait'
  return age > graceMs ? 'nocheck' : 'pass'
}

/** Drop cache entries older than the push window — a sha that far back is no
 *  longer a reflog target (a still-pushed HEAD is simply asked again), so
 *  keeping it only grows the file. */
export function pruneShaCache(cache, now = Date.now(), windowMs = PUSH_WINDOW_MS) {
  const out = {}
  try {
    for (const [sha, entry] of Object.entries(cache ?? {})) {
      const seen = Number(entry?.firstSeenAt ?? entry?.checkedAt ?? 0)
      if (seen > 0 && now - seen <= windowMs) out[sha] = entry
    }
  } catch {
    /* fail-open: a broken cache is an empty cache, never a thrown guard */
  }
  return out
}

/** Keep only the alert bookkeeping of refs that still exist, so a deleted branch
 *  does not sit in the state file forever. An EMPTY ref list means the git call
 *  failed, not that every branch is gone — pruning on it would drop the dedup
 *  and re-alert a red already reported, so it prunes nothing. */
export function pruneNotifiedRefs(notified, existingRefs = []) {
  let all = {}
  try {
    all = { ...(notified ?? {}) }
  } catch {
    return {} // an unreadable state file is an empty one — nothing to keep
  }
  try {
    if (!Array.isArray(existingRefs) || existingRefs.length === 0) return all
    const keep = new Set([...existingRefs, 'HEAD'])
    const out = {}
    for (const [ref, key] of Object.entries(all)) if (keep.has(ref)) out[ref] = key
    return out
  } catch {
    // Fail-open here means KEEPING the bookkeeping: dropping it would re-alert a
    // red already reported, which is what the empty-list branch above refuses.
    return all
  }
}

/** Drop outage-waiver clocks older than the window. A workflow whose ref was
 *  deleted before it ever recovered would otherwise keep its clock forever, and
 *  the next genuine famine would inherit it as already expired — the
 *  false-alarm direction (four-eyes residual (c)). */
export function pruneFamine(famine, now = Date.now(), ttlMs = FAMINE_TTL_MS) {
  const out = {}
  try {
    for (const [name, since] of Object.entries(famine ?? {})) {
      if (Number(since) > 0 && now - Number(since) <= ttlMs) out[name] = Number(since)
    }
  } catch {
    /* fail-open */
  }
  return out
}

/**
 * The per-ref alert bookkeeping, migrating the single-sha form the file used
 * while the guard watched HEAD alone. Keyed 'HEAD' on the way in, so a red that
 * was already alerted may alert once more under its ref's real name — once ever,
 * at the upgrade, which is cheaper than dropping the dedup entirely.
 */
export function notifiedFromState(state) {
  try {
    if (state?.notifiedRefs && typeof state.notifiedRefs === 'object') return { ...state.notifiedRefs }
    return state?.notifiedSha ? { HEAD: String(state.notifiedSha) } : {}
  } catch {
    return {}
  }
}

/**
 * The run ids charged to the OPEN point that owns `branch` (`feat/<N>-…`): every
 * `run <8+ digits>` inside that point's `- [ ] N.` block of the TASKS.md text, up
 * to the next column-0 `- [` line. main, HEAD and any non-feat branch → empty.
 *
 * WHY (15.10.2026, run 38591097319): a parked point's deterministic red cannot be
 * re-run green and is fixed only by doing that point, so blocking on it burned
 * every unrelated turn end for the whole push window. The TASKS.md charge note is
 * the evidence; no ledger of its own.
 */
export function chargedRunIds(tasksText, branch) {
  const ids = new Set()
  try {
    const m = /^feat\/(\d+)-/.exec(String(branch ?? ''))
    if (!m) return ids
    const lines = String(tasksText ?? '').split(/\r?\n/)
    const start = lines.findIndex((line) => line.startsWith(`- [ ] ${m[1]}.`))
    if (start < 0) {
      // A closed point merged into another: an open point's line naming both
      // the branch and the run charges it.
      let open = false
      for (const line of lines) {
        if (line.startsWith('- [')) open = line.startsWith('- [ ] ')
        if (open && line.includes(String(branch)))
          for (const hit of line.matchAll(/\brun (\d{8,})\b/g)) ids.add(hit[1])
      }
      return ids
    }
    for (let i = start; i < lines.length; i++) {
      if (i > start && lines[i].startsWith('- [')) break
      for (const hit of lines[i].matchAll(/\brun (\d{8,})\b/g)) ids.add(hit[1])
    }
  } catch {
    /* fail-safe: nothing charged, so the red still blocks */
  }
  return ids
}

/** True when EVERY blocking red run id on `branch` is charged to its owning
 *  open point; an empty list, or any red without an id, exempts nothing. main
 *  is never exempt, whatever the injected source says. */
export function isCharged(chargedRuns, branch, runIds) {
  const ids = Array.isArray(runIds) ? runIds : []
  if (!branch || branch === 'main' || ids.length === 0) return false
  if (ids.some((id) => id == null || String(id) === '')) return false
  try {
    const charged = chargedRuns(branch)
    return ids.every((id) => Boolean(charged?.has(String(id))))
  } catch {
    return false
  }
}

/** The run ids that make a red sha block: `judged.blockingRunIds` when the judge
 *  names them, else every failed run on the sha (`failedRuns`), else the chosen
 *  one. A red without an id stays as `null`, which `isCharged` never exempts.
 *  Over-inclusion only withholds an exemption, never grants one. */
export function blockingRunIds({ judged, runs, sha, branch, chosen } = {}) {
  const asId = (id) => (id == null ? null : String(id))
  try {
    if (Array.isArray(judged?.blockingRunIds) && judged.blockingRunIds.length > 0) {
      return judged.blockingRunIds.map(asId)
    }
    const all = failedRuns(runs, sha, { branch }).map((r) => asId(r.runId))
    if (all.length > 0) return all
    return [asId(chosen?.runId)]
  } catch {
    return [asId(chosen?.runId)]
  }
}

/** The run ids a cached failed entry blocks on (`runIds`, else its `runId`).
 *  An entry judged under another branch, or under none, yields nothing: its
 *  ids say nothing about this branch's reds (review 15.10.2026). */
function entryRunIds(entry, branch) {
  if (!entry?.branch || entry.branch !== branch) return []
  if (Array.isArray(entry?.runIds)) return entry.runIds
  return entry?.runId != null ? [entry.runId] : []
}

/** The sha-cache entry the durable observer writes once its wait concludes.
 *  A red keeps its run ids, so a charge applies at once and not only after
 *  the entry expires (review 15.10.2026). */
export function observedShaEntry({ wait, classification, reason = null, runIds = [], runs = null, observedAt }) {
  const failed = classification?.state === 'failed'
  return {
    state: classification?.state,
    firstSeenAt: wait?.firstObservationAt,
    checkedAt: observedAt,
    branch: targetBranch(wait),
    ...(reason ? { reason } : {}),
    ...(failed ? {
      runId: classification.runId ?? null,
      runIds: (runIds ?? []).map((id) => (id == null ? null : String(id))),
      // Settled only with runs that show no other workflow still running.
      settled: Array.isArray(runs) && !unfinishedRun(runs, wait?.sha, { branch: targetBranch(wait) }),
    } : {}),
  }
}

/**
 * The classification the durable observer acts on: `classifyRuns`, except that
 * a red charged to the branch's open point (`chargedRuns`) beside a workflow
 * still running yields that workflow as pending, so the wait is renewed as
 * usual and not finished on the charged red (review 15.10.2026).
 */
export function observerClassification(runs, sha, { branch, chargedRuns = () => new Set() } = {}) {
  const classification = classifyRuns(runs, sha, { branch })
  if (classification.state !== 'failed') return classification
  const sibling = unfinishedRun(runs, sha, { branch })
  if (!sibling) return classification
  const runIds = blockingRunIds({ runs, sha, branch, chosen: classification })
  return isCharged(chargedRuns, branch, runIds) ? sibling : classification
}

/**
 * The charged reds not yet reported in `sessionId`, and the report state to
 * keep (`{ session, keys }` in the guard's state file). A new session starts
 * empty, so each session hears about a charge once.
 */
export function chargedReportsDue(prior, sessionId, charged = []) {
  const session = String(sessionId ?? '')
  const seen = new Set(prior?.session === session && Array.isArray(prior?.keys) ? prior.keys : [])
  const due = []
  for (const c of charged ?? []) {
    const key = `${c.ref}@${c.sha}`
    if (seen.has(key)) continue
    seen.add(key)
    due.push(c)
  }
  return { due, next: { session, keys: [...seen] } }
}

/**
 * THE SWEEP: judge every pushed target and return the turn-end decision.
 *
 * All I/O is INJECTED (`fetchRuns`, `judgeRed`, `notify`), so the whole
 * confirm-green rule — what is asked, what is cached, what blocks, what notifies
 * and what fails open — is decided here and covered by Vitest without a network
 * or a repository. The wrapper only supplies the GitHub API and ntfy.
 *
 * `chargedRuns(branch) => Set<string>` names the run ids charged to the branch's
 * open point (`chargedRunIds`); such a red lands in `charged` instead of blocking.
 *
 * @returns {{decision: string|null, cache, notified, famine, failedOpen: string[], charged: object[], observations: object[], dirty: boolean}}
 */
export async function sweepTargets({
  targets = [],
  cache = {},
  notified = {},
  famine = {},
  now = Date.now(),
  fetchRuns,
  judgeRed,
  notify,
  chargedRuns = () => new Set(),
} = {}) {
  const nextCache = { ...cache }
  const nextNotified = { ...notified }
  const nextFamine = { ...famine }
  const failedOpen = []
  const charged = []
  const observations = []
  // Refs passed over on a cached non-green answer: no fresh observation exists.
  const skipped = []
  // The waiver clocks this sweep touched, applied once at the end so the order
  // of the targets cannot decide them.
  const judgedNames = new Set()
  const famishedNames = new Map()
  let block = null // the first red something can be done about
  let waiting = null // the first run that has not concluded
  let dirty = false

  for (const target of targets) {
    const gates = target?.disposition !== 'report'
    // A sha's green is a green FOR ONE BRANCH: the same sha judged under another
    // branch (main moved on, so a feature ref now owns it) must be asked again,
    // or the cached main green would skip that branch's red gate.
    const entry = nextCache[target.sha]?.state === 'success' && nextCache[target.sha]?.branch !== targetBranch(target)
      ? undefined
      : nextCache[target.sha]
    const cached = cachedAnswer(entry, now)
    // A sha whose run CONCLUDED green (or that no workflow covers) is not asked
    // about again while cached — this is what keeps the repeat turn free.
    if (cached === 'success' || cached === 'nocheck') continue
    // A cached red exempts only with the evidence that every other workflow on
    // the sha had finished (`settled`); without it the sha is asked again, so a
    // sibling still running then is waited for (review 15.10.2026).
    let recheck = false
    if (cached === 'failed') {
      if (gates && entry.reason) {
        const ids = entryRunIds(entry, targetBranch(target))
        if (!isCharged(chargedRuns, targetBranch(target), ids)) block ??= entry.reason
        else if (entry.settled === true) charged.push({ ref: target.ref, sha: target.sha, runId: ids.map(String).join(',') })
        else recheck = true
      }
      if (!recheck) {
        skipped.push(target.ref)
        continue
      }
    }
    if (cached === 'pending') {
      // The BUDGET outranks the cache: a wait recorded a minute ago must not
      // keep blocking once the ceiling has passed in the meantime (four-eyes
      // residual (b), 07.08.2026). Past it the entry still mutes the API, it just no longer
      // holds the turn.
      const waitStartedAt = Number(entry.budgetStartedAt) || Number(entry.firstSeenAt) || now
      if (refVerdict({ state: 'pending', at: waitStartedAt, now }) === 'wait') {
        if (gates) waiting ??= entry.reason
        observations.push({
          target,
          classification: {
            state: 'pending', runId: entry.runId ?? null, workflowName: entry.workflowName ?? null,
            pendingCount: entry.pendingCount ?? null,
          },
          firstSeenAt: waitStartedAt,
          observedAt: now,
          previousState: entry.state,
          verdict: 'wait',
          cached: true,
        })
      } else skipped.push(target.ref)
      continue
    }

    // A re-run is a new attempt on the SAME sha. Its explicit budget origin
    // therefore outranks the reflog time of the original push on every recheck.
    const rerunBudgetStartedAt = Number(entry?.budgetStartedAt) || 0
    const at = rerunBudgetStartedAt || Number(target.at) || Number(entry?.firstSeenAt) || now
    const keepRerunBudget = rerunBudgetStartedAt > 0 ? { budgetStartedAt: rerunBudgetStartedAt } : {}
    const runs = await fetchRuns(target.sha)
    if (!runs) {
      // Offline / rate-limited / API error → fail OPEN, with the reason STATED
      // rather than swallowed: a silent fail-open is indistinguishable from a
      // green, and that confusion is what this point exists to end.
      failedOpen.push(`${target.ref} ${String(target.sha).slice(0, 7)}: GitHub Actions could not be read`)
      continue
    }
    const gate = { branch: targetBranch(target) }
    const classification = classifyRuns(runs, target.sha, gate)
    const verdict = refVerdict({ state: classification.state, at, now })
    observations.push({
      target, classification, firstSeenAt: at, observedAt: now, previousState: entry?.state ?? null, verdict,
      soleRun: soleUnfinishedRun(runs),
    })
    dirty = true

    if (verdict === 'green') {
      // THE WAIVER CLOCK IS CLEARED ON THE WAY OUT: a stale timestamp would make
      // the NEXT famine for that workflow read as an already-expired waiver and
      // escalate on its first sighting.
      for (const name of recoveredWorkflows(runs, target.sha, gate)) delete nextFamine[name]
      nextCache[target.sha] = { state: 'success', firstSeenAt: at, checkedAt: now, branch: gate.branch }
      continue
    }
    if (verdict === 'gave-up') {
      // Waited past the budget: allow the stop and SAY so — but keep asking. The
      // answer is cached as unfinished, not as final, so the run that concludes
      // an hour later is still judged (four-eyes finding 3): the runner famine
      // that motivated this guard is exactly the case that takes that long.
      failedOpen.push(`${target.ref} ${String(target.sha).slice(0, 7)}: its run never concluded — waited past the budget`)
      nextCache[target.sha] = { state: 'pending', firstSeenAt: at, checkedAt: now, ...keepRerunBudget }
      continue
    }
    if (verdict === 'nocheck') {
      // No run appeared within the grace, so no workflow covers THIS COMMIT —
      // a `board` push, a worktree branch, or a rescue commit marked `[skip ci]`.
      // Remembered per SHA and never per ref: a ref written off for a week would
      // silently pass the red of the very next commit on it, and a `[skip ci]`
      // rescue push is the routine way onto that path (four-eyes 07.08.2026,
      // finding 1).
      nextCache[target.sha] = { state: 'nocheck', firstSeenAt: at, checkedAt: now }
      continue
    }
    if (verdict === 'wait') {
      const reason = waitReason(target, classification)
      if (gates) waiting ??= reason
      nextCache[target.sha] = {
        state: 'pending', firstSeenAt: at, checkedAt: now, reason,
        runId: classification.runId ?? null, workflowName: classification.workflowName ?? null,
        pendingCount: classification.pendingCount ?? null,
        ...keepRerunBudget,
      }
      continue
    }
    if (verdict === 'pass') {
      // No run YET, still inside the grace: allow, but cache nothing conclusive,
      // so the run that appears a second later is still judged next turn.
      nextCache[target.sha] = { state: 'seen', firstSeenAt: at, checkedAt: now }
      continue
    }

    // RED. WHERE the fault lies decides the remedy: a red the repository cannot
    // fix must not demand a fixing push (point 526), and EVERY failed run on the
    // sha is judged, not just the one classifyRuns names (four-eyes 06.08.2026).
    const judged = await judgeRed({
      sha: target.sha,
      runs,
      branch: gate.branch,
      // What this sweep has learned so far included, so a second red target on
      // the same workflow still sees the EARLIEST famine timestamp.
      famine: { ...nextFamine, ...Object.fromEntries(famishedNames) },
      classification,
      now,
    })
    const { classification: chosen, standDown, stillFamished, judgedWorkflows, rerunWait } = judged
    // The waiver clock follows the verdict in BOTH directions: a workflow judged
    // unactionable keeps (or starts) its clock, one judged actionable loses it.
    // Only adding would leave a stale clock behind, so the next genuine famine
    // would read as an already-expired waiver and escalate at once — the
    // false-alarm direction (four-eyes finding 4). Collected across the WHOLE
    // sweep and applied at the end, so which target ran first cannot decide the
    // clock of a workflow that is red on two of them (residual (c)).
    for (const name of judgedWorkflows ?? []) judgedNames.add(name)
    for (const [name, since] of Object.entries(stillFamished ?? {})) famishedNames.set(name, since)

    // A stood-down red gets a REPEATED alert, not one ever (four-eyes S1): in a
    // runner famine no step runs, so ci.yml's own `if: failure()` alert never
    // fires either. Dedup per (ref, sha) alone would leave a permanently broken
    // main pinging exactly once and never blocking.
    const alertKey = standDown
      ? `${target.sha}:${chosen.runId}:${new Date(now).toISOString().slice(0, 13)}`
      : target.sha
    if (gates && shouldNotify(chosen.state, nextNotified[target.ref], alertKey)) {
      await notify({ target, classification: chosen, standDown })
      nextNotified[target.ref] = alertKey
    }

    // A red with NOTHING to do is reported, not sat on (point 528): holding the
    // turn end over GitHub's own outage clears nothing and stops the batch.
    const reason = standDown ? null : blockReason(chosen, target.sha, target.ref)
    if (standDown && rerunWait?.state === 'pending') {
      const wait = waitReason(target, rerunWait)
      if (gates) waiting ??= wait
      // Dispatch happened NOW; neither the original push nor the original
      // attempt's queue time may consume the new attempt's wait budget.
      Object.assign(observations.at(-1), { classification: rerunWait, firstSeenAt: now, verdict: 'wait' })
      nextCache[target.sha] = {
        state: 'pending', firstSeenAt: now, budgetStartedAt: now, checkedAt: now, reason: wait,
        runId: rerunWait.runId ?? null, workflowName: rerunWait.workflowName ?? null,
      }
      continue
    }
    // The exemption needs EVERY blocking red on the sha charged, not just the
    // chosen one (review 15.10.2026): a charged A must not hide an uncharged B.
    const runIds = blockingRunIds({ judged, runs, sha: target.sha, branch: gate.branch, chosen })
    const exempt = Boolean(gates && reason) && isCharged(chargedRuns, gate.branch, runIds)
    // A charged red is no settled exemption while another workflow on the sha is
    // still running: that one is waited for as usual and nothing is cached as
    // failed, so the next sweep judges the sha again (review 15.10.2026).
    const sibling = exempt ? unfinishedRun(runs, target.sha, gate) : null
    if (sibling) {
      const siblingVerdict = refVerdict({ state: 'pending', at, now })
      // Past the budget too, the observation stays the sibling's pending one, so
      // reconciliation still opens a durable wait (review 15.10.2026).
      Object.assign(observations.at(-1), { classification: sibling, verdict: siblingVerdict })
      if (siblingVerdict === 'wait') {
        const wait = waitReason(target, sibling)
        waiting ??= wait
        nextCache[target.sha] = {
          state: 'pending', firstSeenAt: at, checkedAt: now, reason: wait,
          runId: sibling.runId ?? null, workflowName: sibling.workflowName ?? null,
          ...keepRerunBudget,
        }
      } else {
        failedOpen.push(`${target.ref} ${String(target.sha).slice(0, 7)}: its run never concluded — waited past the budget`)
        nextCache[target.sha] = { state: 'pending', firstSeenAt: at, checkedAt: now, ...keepRerunBudget }
      }
      continue
    }
    nextCache[target.sha] = {
      state: 'failed', firstSeenAt: at, checkedAt: now, reason, runId: chosen.runId ?? null, runIds, branch: gate.branch,
      settled: !unfinishedRun(runs, target.sha, gate),
    }
    if (exempt) charged.push({ ref: target.ref, sha: target.sha, runId: runIds.join(',') })
    else if (gates && reason) block ??= reason
  }

  // A workflow still dying the famine way KEEPS its clock; one this sweep judged
  // and did not find famished loses it. Applied here, not per target.
  for (const name of judgedNames) if (!famishedNames.has(name)) delete nextFamine[name]
  for (const [name, since] of famishedNames) nextFamine[name] = since

  return {
    decision: block ?? waiting ?? null,
    // True when the only reason to hold the turn is a run still deciding: a red
    // or an uncharged failure always sets `block` and never yields `waitOnly`.
    waitOnly: !block && Boolean(waiting),
    cache: nextCache,
    notified: nextNotified,
    famine: nextFamine,
    failedOpen,
    charged,
    observations,
    skipped,
    dirty,
  }
}

/** The wait message: honest about what is missing and what clears it. */
function waitReason(target, classification) {
  const t = target ?? {}
  const c = classification ?? {}
  return (
    `GitHub CI has NOT yet concluded for the pushed ref ${t.ref ?? '?'} ` +
    `(${String(t.sha ?? '').slice(0, 7)}): workflow "${c.workflowName ?? '?'}" run ${c.runId ?? '?'} ` +
    `is still running. A push is not landed until its run is GREEN, and an unfinished ` +
    `run is a wait, not a pass. Sleep about 90 s, then end the turn again — this clears ` +
    `by itself once the run concludes green, fails open after ${Math.round(WAIT_BUDGET_MS / 60000)} ` +
    `minutes, and an explicit user stop recorded with \`node scripts/batch-pause.mjs --user-stop "<reason>"\` ` +
    `clears it too.`
  )
}

/** The ntfy text for a red pushed ref. Unactionable reds normally stay terse;
 * one carrying `alertDetail` (a time-bound condition the alert itself must name,
 * because the turn is deliberately allowed to continue) or `escalate` also gets
 * its detail and remedy. */
export function ciRedAlertMessage({ target = {}, classification = {}, standDown = false } = {}) {
  const c = classification
  return (
    `CI failed for pushed ${target.ref ?? '?'} ${String(target.sha ?? '').slice(0, 7)}: ` +
    `"${c.workflowName ?? '?'}" run ${c.runId ?? '?'} (${c.conclusion ?? '?'}, cause: ${c.cause ?? 'unknown'}` +
    `${standDown ? ', nothing in the repository can clear it' : ''}). ${c.url ?? ''}` +
    (c.escalate || c.alertDetail ? ` ${c.detail ?? ''}. ${c.remedy ?? ''}` : '')
  )
}

/** Push once per alert key and ref (the state file remembers the last key per
 *  ref). The caller's key is the sha, or sha:run:hour for a stood-down red,
 *  which re-alerts hourly by design. */
export function shouldNotify(state, alreadyNotifiedKey, alertKey) {
  return state === 'failed' && Boolean(alertKey) && alreadyNotifiedKey !== alertKey
}

/** The Stop-block reason: name the run, WHERE the fault lies, and the way out.
 *  `classification.cause` comes from ci-failure-cause-core (the wrapper adds it
 *  once it has read the run's jobs); without it the message reads exactly as
 *  before — a repository fault, fixed by a push.
 *  `refName` NAMES the pushed ref (point 387): "main is green" was true on the
 *  night thirteen branch runs failed, so a message that says only "HEAD" points
 *  the reader at the wrong commit. */
export function blockReason(classification, headSha, refName = 'HEAD') {
  const sha7 = String(headSha ?? '').slice(0, 7)
  const c = classification ?? {}
  const where = refName && refName !== 'HEAD' ? `ref ${refName}` : 'HEAD'
  const head =
    `GitHub CI is RED for the pushed ${where} ${sha7}: workflow "${c.workflowName ?? '?'}" ` +
    `run ${c.runId ?? '?'} concluded "${c.conclusion ?? '?'}"${c.url ? ` — ${c.url}` : ''}. `
  const trail = `(With gh installed: gh run view ${c.runId ?? '<id>'} --log-failed.) `

  if (c.cause === 'external' || c.cause === 'unknown') {
    const outside =
      c.cause === 'external'
        ? 'THIS RED IS NOT IN THE REPOSITORY — no fixing push exists for it: '
        : 'The side this red sits on could not be determined: '
    return (
      head +
      outside +
      `${c.detail ?? ''}. ${c.remedy ?? ''} ${trail}` +
      `Once that run is green this clears by itself; an explicit user stop recorded with ` +
      `\`node scripts/batch-pause.mjs --user-stop "<reason>"\` also clears it.`
    )
  }

  return (
    head +
    (c.detail ? `${c.detail}. ` : '') +
    `Reproduce the fast gate locally (npm run build && npm run lint && ` +
    `node scripts/audit-check.mjs && npm run test:unit), fix the cause, commit and push — ` +
    `CI green is part of done. ${trail}` +
    `Only a fixing push, a green re-run (or an explicit user stop recorded with ` +
    `\`node scripts/batch-pause.mjs --user-stop "<reason>"\`) clears this.`
  )
}
