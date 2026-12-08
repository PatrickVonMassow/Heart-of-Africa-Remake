// Stop hook (user mandate 22.07.2026): GUARANTEE the batch assistant notices
// when GitHub CI turns red for a commit it pushed — a red "fast" run went
// unnoticed until the user pointed it out, and that must not recur.
//
// THE UNIT OF JUDGEMENT IS THE PUSHED REF, AND THE DEMAND IS "CONFIRM GREEN"
// (point 387, 30.07.2026). Asking about HEAD alone let 26 red runs on `main`
// and thirteen red branch runs stand unseen for three weeks: the owning
// session's HEAD was green while every push of a delegated agent's branch
// failed. So this observes every ref the repository pushed inside the window —
// named from the local push reflog, never from an API sweep over branches. Main
// and a branch offered back for landing gate on a concluded green run; a branch
// whose author is still declared in flight is only named on stderr (no block,
// no alert), so it does not own the supervisor's turn end. The exemption ends with that declaration. A ref that
// no longer exists is dropped, and terminal answers are cached per sha so the
// common turn costs no API call. The decision logic lives in
// ci-status-guard-core.mjs (pure, Vitest-covered). A feature ref's red that its
// open TASKS.md point charges by run id is reported on stderr, not blocked.
//
// Fail-OPEN above all: CI pending past the wait budget, no run yet, offline,
// non-200, any internal error → allow, so the guard can never freeze a session
// (a missing token only means an unauthenticated request). All
// network/git calls carry short timeouts so turn-end cannot hang. The API call
// uses node:https with agent:false — global fetch (undici) plus process.exit
// crashes libuv on Windows (UV_HANDLE_CLOSING assert), and its keep-alive
// would stall the natural exit. This is the turn-end SECONDARY detector; the
// PRIMARY guaranteed push is the ntfy step inside .github/workflows/ci.yml
// (Layer B), which fires on the gate verdict even with no session running — and
// on a `feat/**` branch it fires where this guard cannot, since that run
// concludes green by design (point 513) and only its verdict knows better.
import { readFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { request } from 'node:https'
import { readJson, writeJsonAtomic } from './dashboard-state.mjs'
import { REPO_ROOT, repoPath } from './repo-paths.mjs'
import {
  acknowledgeCiWaitState,
  blockReason,
  blockingRunIds,
  chargedReportsDue,
  chargedRunIds,
  observedShaEntry,
  observerClassification,
  refBranch,
  ciWaitBackoffMs,
  ciWaitIdentity,
  failedRuns,
  withGateStatuses,
  readAllStatusPages,
  targetBranch,
  waitTarget,
  ciRedAlertMessage,
  notifiedFromState,
  pruneFamine,
  pruneNotifiedRefs,
  pruneShaCache,
  pushedRefsFromReflog,
  refTargets,
  selectCiTargets,
  reconcileCiWait,
  renewCiWait,
  observeCiWait,
  sweepTargets,
  stopMayReleaseWait,
  storedWaitStillHolds,
  launchDetached,
} from './ci-status-guard-core.mjs'
import {
  JOBS_PAGE_SIZE,
  PAGES_WORKFLOW,
  classifyFailureCause,
  failedJobNames,
  jobsComplete,
  moreJobPages,
} from './ci-failure-cause-core.mjs'
import {
  INSPECT_LIMIT,
  blockingDeployments,
  candidateDeployments,
} from './pages-deploy-unblock-core.mjs'
import { ownsLock, probePid, readOwnerLock } from './batch-singleton.mjs'
import { boundaryIsSealed } from './batch-boundary-core.mjs'
import { assessCiWait } from './batch-in-flight-core.mjs'
import { gatherInFlight, worktreeBranch } from './batch-in-flight.mjs'
import { isMainModule } from './is-main.mjs'
import { emitActivity } from './batch-activity-journal.mjs'
import { ACTIVITY_EVENTS } from './batch-activity-journal-core.mjs'

const PAUSE = repoPath('.claude/batch-paused')
const BOUNDARY = repoPath('.claude/batch-boundary.json')
const STATE = repoPath('.claude/ci-status-guard-state.json')
const STATE_LOCK = repoPath('.claude/ci-status-guard-state.lock')
const SELF = repoPath('scripts/ci-status-guard.mjs')
const AUTOSTART = repoPath('scripts/batch-autostart.mjs')
const NTFY_TOPIC_FILE = repoPath('.claude/ntfy-topic')
// The PAT lives OUTSIDE version control; candidates in preference order. Read
// at call time, never logged. Missing token → unauthenticated (public repo,
// lower rate limit) → still works; API failure → fail-open.
const TOKEN_PATHS = [
  repoPath('.secrets/github-token'),
  'C:\\Users\\Patri\\.claude\\projects\\c--Users-Patri-Documents-Developing-hoa\\.secrets\\github-token',
]

const waitSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/** Serialise cache and durable-wait changes made by Stop hooks and the detached
 * observer. The observer performs network I/O outside this lock; only one small
 * read/modify/atomic-write sits inside it. */
function mutateState(mutator, { now = Date.now(), waitMs = 2000 } = {}) {
  const deadline = now + waitMs
  while (true) {
    try {
      mkdirSync(STATE_LOCK)
      break
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
      try {
        if (now - statSync(STATE_LOCK).mtimeMs > 30_000) rmSync(STATE_LOCK, { recursive: true, force: true })
      } catch { /* retry */ }
      if (Date.now() >= deadline) throw new Error('timed out acquiring CI state lock')
      waitSync(5)
    }
  }
  try {
    const current = readJson(STATE) ?? {}
    const next = mutator(current)
    writeJsonAtomic(STATE, next && typeof next === 'object' ? next : current)
    return next
  } finally {
    rmSync(STATE_LOCK, { recursive: true, force: true })
  }
}

/** The wait as stored NOW: an observer that persisted a terminal verdict since
 * the snapshot must not lend its liveness to the stale pending copy. */
function stillPendingWait(wait) {
  const before = readJson(STATE)?.ciWait
  const observerAlive = assessCiWait({ wait: before, probePid }).observerAlive
  return storedWaitStillHolds({ wait, before, after: readJson(STATE)?.ciWait, observerAlive })
}

function startWaitObserver(wait) {
  const assessment = assessCiWait({ wait, probePid })
  if (!assessment.pending || !assessment.repair) return false
  return launchDetached(spawn, process.execPath, [SELF, '--observe', wait.wakeToken], REPO_ROOT)
}

function requestSuccessor(wait) {
  return launchDetached(spawn, process.execPath, [
    AUTOSTART,
    '--immediate',
    '--cause', 'ci-terminal',
    '--wake-token', wait.wakeToken,
    '--ci-result', wait.terminal?.verdict ?? wait.state,
  ], REPO_ROOT)
}

/** Keep the event-driven wake alive through a still-running predecessor. The
 * first request is immediate; later attempts use the same bounded backoff as CI
 * observation. A pause suppresses requests without erasing terminal truth. */
async function wakeSuccessorUntilRecovered(wait) {
  while (true) {
    const current = readJson(STATE)?.ciWait
    if (!current?.terminal || current.wakeToken !== wait.wakeToken) return
    if (!existsSync(PAUSE)) requestSuccessor(current)
    await new Promise((resolve) => setTimeout(resolve, ciWaitBackoffMs(current)))
  }
}

/** Consume terminal wake state only after a successor was actually spawned.
 * Failed/refused launches leave it intact for watchdog recovery. */
export function acknowledgeCiWait(wakeToken, { now = Date.now() } = {}) {
  let acknowledged = false
  mutateState((current) => {
    const result = acknowledgeCiWaitState(current, wakeToken, { now })
    acknowledged = result.acknowledged
    return result.state
  })
  return acknowledged
}

function git(args) {
  return execFileSync('git', args, {
    windowsHide: true,
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 5000,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
}

/** The checked-out branch name, '' when detached or unreadable. */
function currentBranch() {
  try {
    return git(['symbolic-ref', '--quiet', '--short', 'HEAD'])
  } catch {
    return ''
  }
}

/** HEAD counts as pushed once ANY remote-tracking ref contains it (local refs, no
 *  network). Feature branches push to origin/feat/<point>-<slug>, so the old
 *  origin/main-only ancestor check silenced the guard for ALL branch work —
 *  a red branch run would have gone unnoticed until the merge. */
function isPushed(head) {
  try {
    return git(['branch', '-r', '--contains', head]).length > 0
  } catch {
    return false // unknown sha / no remote refs — nothing to check
  }
}

/** "owner/repo" from the origin URL (https or ssh), null when not GitHub. */
function githubRepo() {
  const url = git(['remote', 'get-url', 'origin'])
  const m = url.match(/github\.com[:/](.+?)(?:\.git)?$/)
  return m ? m[1] : null
}

function readFileTrim(path) {
  try {
    const t = readFileSync(path, 'utf8').trim()
    return t || null
  } catch {
    return null
  }
}

function readToken() {
  for (const p of TOKEN_PATHS) {
    const t = readFileTrim(p)
    if (t) return t
  }
  return null
}

/** Minimal HTTPS request: resolves {status, body} or null; never rejects.
 *  agent:false → the socket closes with the response and the loop drains. */
function httpsRequest(url, { method = 'GET', headers = {}, body = null, timeoutMs = 8000 } = {}) {
  return new Promise((resolve) => {
    try {
      const req = request(url, { method, headers, agent: false, timeout: timeoutMs }, (res) => {
        let data = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          if (data.length < 2_000_000) data += chunk
        })
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }))
        res.on('error', () => resolve(null))
      })
      req.on('timeout', () => req.destroy(new Error('timeout')))
      req.on('error', () => resolve(null))
      if (body) req.write(body)
      req.end()
    } catch {
      resolve(null)
    }
  })
}

/** Actions runs for the sha with its `ci/gate (branch)` commit statuses attached
 * (a soft `feat/**` run concludes success even when its gate is red; the
 * classifier folds the gate in for the target's own branch); null on any
 * failure or incomplete read of either (the caller fails open and says so). */
async function fetchRuns(repo, headSha) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hoa-ci-status-guard',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  const token = readToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await httpsRequest(
    `https://api.github.com/repos/${repo}/actions/runs?head_sha=${headSha}&per_page=20`,
    { headers },
  )
  if (!res || res.status !== 200) return null
  let runs
  let totalCount = null
  try {
    const data = JSON.parse(res.body)
    runs = Array.isArray(data?.workflow_runs) ? data.workflow_runs : null
    totalCount = Number.isSafeInteger(data?.total_count) ? data.total_count : null
  } catch {
    return null
  }
  if (!runs) return null
  // Every page, or none: a red gate on an unread page must not pass as green.
  const statuses = await readAllStatusPages(async (page) => {
    const statusRes = await httpsRequest(
      `https://api.github.com/repos/${repo}/commits/${headSha}/statuses?per_page=100&page=${page}`,
      { headers },
    )
    if (!statusRes || statusRes.status !== 200) return null
    try {
      const list = JSON.parse(statusRes.body)
      return Array.isArray(list) ? list : null
    } catch {
      return null
    }
  })
  if (!statuses) return null
  // `totalCount` lets the Stop release see a run on an unread page.
  return Object.assign(withGateStatuses(runs, statuses), { totalCount })
}

/** Dispatch the one failed-jobs re-run selected by the pure classifier. A 201
 * is GitHub's acknowledgement; every other result leaves the outage fail-soft
 * but does not invent a wait that nobody dispatched. */
async function dispatchFailedJobsRerun(repo, runId) {
  if (!runId) return false
  const token = readToken()
  if (!token) return false
  const res = await httpsRequest(
    `https://api.github.com/repos/${repo}/actions/runs/${runId}/rerun-failed-jobs`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'hoa-ci-status-guard',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    },
  )
  return res?.status === 201
}

/**
 * PROOF, not assumption: did anything under `.github/workflows/` change between
 * the last run of this workflow that GitHub carried to a verdict and HEAD?
 *
 * A red that executed no step of ours reads as somebody else's outage — but a
 * workflow file with a `uses:` reference that resolves nowhere, or a `runs-on`
 * label no runner matches, dies in exactly the same shape and IS ours (four-eyes
 * review, 06.08.2026). Only this comparison tells them apart, so the classifier
 * demands it before it will excuse a red.
 *
 * Returns true ONLY when the answer is a proven no. Anything unclear — no
 * earlier run to compare against, a sha git does not have, a git error — returns
 * false, and the guard keeps blocking. Undecided must never read as excused.
 */
async function workflowsUntouchedSince(repo, runs, runClassification, head) {
  try {
    const run = (Array.isArray(runs) ? runs : []).find((r) => String(r?.id) === String(runClassification?.runId))
    // The workflow's OWN file is normally the only one that can have broken it,
    // and scoping to it keeps an unrelated workflow edit from making every other
    // workflow a suspect. The exception is a REUSABLE workflow: `uses:
    // ./.github/workflows/x.yml` kills the caller before any step, and the
    // breakage is in the callee (review S2). None exists here today — so the
    // scope widens to the directory only if one appears, which cannot go
    // unnoticed the way a silent hole would.
    const path = String(run?.path ?? '')
    const workflowId = run?.workflow_id
    if (!path.startsWith('.github/workflows/') || !workflowId) return false
    const scope = callsAReusableWorkflow(path) ? '.github/workflows' : path

    // The baseline is the last commit GitHub carried this workflow to a GREEN
    // verdict on: everything since is what could have broken the file. A shallow
    // HEAD~1 would "prove" nothing — the edit is usually further back.
    // The newest green sha we actually HAVE. `ci.yml` also runs on pull_request,
    // so the newest green can sit on a fork commit this clone never fetched —
    // taking only the first would throw away a usable baseline (review S3).
    const green = (await fetchLastGreenShas(repo, workflowId)).find((sha) => {
      try {
        git(['cat-file', '-e', `${sha}^{commit}`])
        return true
      } catch {
        return false
      }
    })
    if (!green) return false
    // Two-dot diff: this compares the FILE CONTENT at both commits, so it holds
    // across rebases and across branches — "byte-identical to a file that ran
    // green" is the proof, ancestry is not.
    return git(['diff', '--name-only', `${green}..${head}`, '--', scope]).length === 0
  } catch {
    return false // undecided → keep blocking
  }
}

/** Does this workflow call another workflow of ours? Unreadable → true, so the
 *  scope widens rather than narrows on doubt. */
function callsAReusableWorkflow(path) {
  try {
    return /uses:\s*\.\/\.github\/workflows\//.test(readFileSync(repoPath(path), 'utf8'))
  } catch {
    return true
  }
}

/** The head shas of the newest SUCCESSFUL runs of one workflow; [] on any doubt. */
async function fetchLastGreenShas(repo, workflowId) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hoa-ci-status-guard',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  const token = readToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await httpsRequest(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflowId}/runs?status=success&per_page=5`,
    { headers },
  )
  if (!res || res.status !== 200) return []
  try {
    const list = JSON.parse(res.body)?.workflow_runs
    if (!Array.isArray(list)) return []
    return list.map((r) => r?.head_sha).filter((s) => typeof s === 'string' && s)
  } catch {
    return []
  }
}

/** The jobs of one run, so the failing JOB can say which side the fault sits on
 *  (ci-failure-cause-core). null on any failure — the classifier then reports
 *  `unknown` for the Pages workflow and keeps the old wording elsewhere.
 *
 *  PAGINATED, and null on a list that cannot be PROVEN complete (four-eyes
 *  residual (b), 06.08.2026). The old call read the first 30 jobs of a run and
 *  handed them over as if they were all of them — and the classifier's central
 *  rule is "EVERY failed job ran nothing of ours", which a truncated list can
 *  satisfy while a failed job one page on ran our code. That would WAIVE a red
 *  that is genuinely ours. A partial list is therefore not a smaller truth but
 *  no answer, and `null` sends the classifier back to its blocking reading. */
async function fetchJobs(repo, runId) {
  if (!runId) return null
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hoa-ci-status-guard',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  const token = readToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const jobs = []
  let totalCount = null
  let page = 1
  for (;;) {
    const res = await httpsRequest(
      `https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs?per_page=${JOBS_PAGE_SIZE}&page=${page}`,
      { headers },
    )
    if (!res || res.status !== 200) return null
    try {
      const data = JSON.parse(res.body)
      if (!Array.isArray(data?.jobs)) return null
      jobs.push(...data.jobs)
      totalCount = Number(data.total_count)
    } catch {
      return null
    }
    if (!moreJobPages({ fetched: jobs.length, totalCount, page, perPage: JOBS_PAGE_SIZE })) break
    page += 1
  }
  return jobsComplete({ fetched: jobs.length, totalCount }) ? jobs : null
}

/** Read-only proof of which Pages deployments can still be holding the queue.
 * `[]` is returned only when the complete probe proves there is no blocker;
 * null means the API could not decide, and keeps the conservative old refusal. */
async function fetchPagesBlockers(repo) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hoa-ci-status-guard',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  const token = readToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const listed = await httpsRequest(
    `https://api.github.com/repos/${repo}/deployments?environment=github-pages&per_page=${INSPECT_LIMIT}`,
    { headers },
  )
  if (!listed || listed.status !== 200) return null
  let candidates
  try {
    candidates = candidateDeployments(JSON.parse(listed.body))
  } catch {
    return null
  }
  const inspected = []
  for (const candidate of candidates) {
    const res = await httpsRequest(
      `https://api.github.com/repos/${repo}/pages/deployments/${candidate.sha}`,
      { headers },
    )
    if (!res) return null
    if (res.status === 404) {
      inspected.push({ ...candidate, status: 'not_found' })
      continue
    }
    if (res.status !== 200) return null
    try {
      inspected.push({ ...candidate, status: JSON.parse(res.body)?.status ?? '' })
    } catch {
      return null
    }
  }
  return blockingDeployments(inspected)
}

/** ntfy push, same channel as scripts/notify.mjs but via node:https (see top).
 *  Silent no-op without a configured topic; failures never break the guard. */
async function notifyCiRed(message) {
  const topic = readFileTrim(NTFY_TOPIC_FILE)
  if (!topic) return
  await httpsRequest(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: 'POST',
    headers: { Title: 'HoA batch: CI red', Priority: 'high', Tags: 'rotating_light' },
    body: String(message).slice(0, 3500),
  })
}

/** Every remote-tracking ref that still EXISTS, short form ("origin/main").
 *  A ref that has been deleted is thereby dropped from the sweep instead of
 *  being reported forever (point 387). */
function remoteRefNames() {
  try {
    return git(['for-each-ref', '--format=%(refname:short)', 'refs/remotes/'])
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  } catch {
    return []
  }
}

/** How many reflog entries the push scan reads. BOUNDED BY CONSTRUCTION, which
 *  is point 387's cost rule: the walk may not grow with repository age, and a
 *  raised timeout is not a fix for a check that walks real git history.
 *  Sized so the CAP cannot bite before the 24 h window does: a commit writes
 *  three or four entries across HEAD, its branch and the remote ref, and the 500
 *  newest here span about 26 h — barely over the window, and less than that on a
 *  busy night with three parallel agents. 2000 keeps a roughly four-fold margin,
 *  at the same one git process (four-eyes finding 2). */
const REFLOG_ENTRIES = 2000

/** The push reflog, newest first — ONE git process, no network.
 *  The common turn end costs a handful of local git processes (rev-parse,
 *  branch -r --contains, this reflog read, for-each-ref, remote get-url, plus
 *  one probe per declared in-flight worktree), measured at about 31 ms for the first four; a red adds
 *  cat-file/diff. The process count does not scale with the number of
 *  branches, the size of the ledger or repository age. */
function pushReflog() {
  try {
    return git([
      'reflog',
      '--date=unix',
      '--format=%gD%x09%H%x09%gs',
      '--all',
      '-n',
      String(REFLOG_ENTRIES),
    ])
  } catch {
    return '' // no reflog (fresh clone) — HEAD alone is then the sweep
  }
}

/** Judge ONE red sha: every failed run on it, each classified for WHERE its
 *  fault lies, so an outage cannot be mistaken for our own breakage (points
 *  526/528). Returns the chosen classification, whether every red is
 *  unactionable, the famine clocks to keep, the judged workflows, the
 *  re-run wait a failed-jobs dispatch started (`rerunWait`) and the actionable
 *  reds' run ids (`blockingRunIds`). */
async function judgeRed(repo, { sha, branch = '', runs, classification, famine, now, rerunWait = null, allowRerun = true }) {
  const reds = failedRuns(runs, sha, { branch })
  const judged = []
  const stillFamished = {}
  let dispatchedWait = null
  for (const red of reds.length > 0 ? reds : [classification]) {
    const jobs = await fetchJobs(repo, red.runId)
    const failed = failedJobNames(jobs)
    const pagesBlockers =
      red.workflowName === PAGES_WORKFLOW && failed.length > 0 && failed.every((name) => name === 'deploy')
        ? await fetchPagesBlockers(repo)
        : null
    const rerunKey = `${red.runId}:${red.runAttempt ?? 1}`
    const alreadyDispatched = rerunWait?.rerunKey === rerunKey
    const cause = classifyFailureCause({
      workflowName: red.workflowName,
      runStatus: 'completed',
      runAttempt: red.runAttempt,
      conclusion: red.conclusion,
      jobs,
      alreadyDispatched,
      pagesBlockers,
      workflowsUntouched: await workflowsUntouchedSince(repo, runs, red, sha),
      famineSince: Number(famine[red.workflowName]) || 0,
      now,
    })
    if (cause.neverStarted === true) {
      const accepted = alreadyDispatched || (allowRerun && cause.rerunFailedJobs === true && await dispatchFailedJobsRerun(repo, red.runId))
      if (accepted && !dispatchedWait) {
        dispatchedWait = {
          ...red,
          state: 'pending',
          conclusion: null,
          runAttempt: (red.runAttempt ?? 1) + 1,
          rerunKey,
        }
      }
    }
    if (cause.actionable === false) stillFamished[red.workflowName] = Number(famine[red.workflowName]) || now
    judged.push({ ...red, ...cause })
  }
  return {
    // The one that decides: the first red something can be done about, else the
    // first — which is then, by construction, an unactionable one.
    classification: judged.find((c) => c.actionable !== false) ?? judged[0],
    standDown: judged.every((c) => c.actionable === false),
    stillFamished,
    rerunWait: dispatchedWait,
    // Every workflow this call actually judged, so the sweep can CLEAR the
    // waiver clock of one that is no longer dying the famine way.
    judgedWorkflows: judged.map((c) => c.workflowName),
    // The reds something can be done about; a charge must cover all of them.
    // An id-less one stays as null, so it can never be charged away.
    blockingRunIds: judged.filter((c) => c.actionable !== false).map((c) => (c.runId == null ? null : String(c.runId))),
  }
}

/** The wrapper's own CI gathering, shared with guard-preflight. `readOnly` still
 * asks GitHub — that network verdict is the point — but bypasses the terminal
 * cache and performs no state write or ntfy alert. */
export async function gatherCiStatusInputs({ sessionId = '', readOnly = false } = {}) {
  if (existsSync(PAUSE)) return { applicable: false, why: 'the batch is paused' }
  // A COMMITTED BOUNDARY IS TERMINAL (point 1048, union entry U17). Measured
  // 03.09.2026, 17:45–17:47: after `batch-boundary --commit` the boundary
  // refuses every tool call — the wait this guard prescribes included — while
  // this guard refused every turn end until the pushed ref's CI concluded. The
  // session could neither work nor stop and emitted identical farewells until a
  // person intervened. Two guards may not jointly demand and forbid one action,
  // and between the two the boundary is the one that must win: it is the state
  // in which the session's only remaining legal act is to end.
  //
  // The obligation is TRANSFERRED, not dropped. The successor is started with
  // the terminal handoff, which already names the pending or red run — this very
  // session was woken that way — so the pushed ref is still watched, by somebody
  // who can act on it.
  if (boundaryIsSealed({ marker: readJson(BOUNDARY), sid: sessionId, now: Date.now() })) {
    return {
      applicable: false,
      cause: 'committed-boundary',
      why:
        'this session committed its batch boundary, which refuses every tool call including the wait ' +
        'this guard would prescribe. The CI obligation passes to the successor through the terminal ' +
        'handoff instead of trapping a session that may only end.',
    }
  }
  // Batch duty: only the lock holder owes it — before any git, network or CI work.
  if (!ownsLock(sessionId).mine) {
    return {
      applicable: false,
      why: 'this session does not hold the batch lock',
      cause: 'not-lock-owner',
    }
  }

  const repo = githubRepo()
  if (!repo) {
    return {
      applicable: false,
      cause: 'not-judged',
      why:
        'the GitHub repository could not be resolved. Action: repair the `origin` remote, then run ' +
        '`node scripts/ci-status-guard.mjs` in this turn.',
    }
  }

  const now = Date.now()
  const head = git(['rev-parse', 'HEAD'])
  const state = readJson(STATE) ?? {}
  // WHEN each workflow was first seen dying the famine way, so the outage waiver
  // can expire. Kept per workflow name, not per sha: the very failure mode is one
  // workflow dying identically across commit after commit.
  const famine = pruneFamine(state.famine, now)
  const cache = readOnly ? {} : pruneShaCache(state.shas, now)
  const existingRefs = remoteRefNames()
  const notified = pruneNotifiedRefs(notifiedFromState(state), existingRefs)

  // The declaration is assessed through the same liveness probes as the wait
  // guard. A stale file does not exempt a branch; a live worktree-only
  // declaration still resolves to the branch it is authoring.
  let liveAuthorBranches = []
  try {
    const inFlight = gatherInFlight(sessionId, { now, includeSlots: false })
    if (inFlight.live) {
      for (const item of inFlight.declaration?.evidence ?? []) {
        if (item?.kind === 'branch' && item.ref) liveAuthorBranches.push(item.ref)
        if (item?.kind === 'worktree' && item.path) {
          const branch = worktreeBranch(item.path)
          if (branch) liveAuthorBranches.push(branch)
        }
      }
    }
  } catch {
    // Unknown liveness is not permission to skip a landing gate.
    liveAuthorBranches = []
  }

  // EVERY REF THIS REPOSITORY PUSHED, not just HEAD (point 387). The list comes
  // from the local push reflog: a delegated agent's branch push lands in the
  // shared reflog, so the owning session sees the work it is responsible for
  // without asking the API about a single branch it did not push.
  const targets = selectCiTargets({
    targets: refTargets({
      pushed: pushedRefsFromReflog(pushReflog(), { now }),
      existingRefs,
      headSha: head,
      headPushed: isPushed(head),
      headBranch: currentBranch(),
    }),
    liveAuthorBranches,
  })
  const reported = targets.filter((target) => target.disposition === 'report')
  if (!readOnly && reported.length > 0) {
    console.error(
      `ci-status-guard reports without blocking while the author is declared in flight: ${reported
        .map((target) => `${target.ref} ${String(target.sha).slice(0, 7)}`)
        .join('; ')}`,
    )
  }
  if (targets.length === 0) {
    if (!readOnly) startWaitObserver(state.ciWait)
    return { applicable: true, inputs: { decision: null, failedOpen: [] } }
  }

  // Unreadable TASKS.md → nothing charged, so every red still blocks.
  let tasksText = ''
  try {
    tasksText = readFileSync(repoPath('TASKS.md'), 'utf8')
  } catch {
    /* fail-safe */
  }
  const swept = await sweepTargets({
    chargedRuns: (branch) => chargedRunIds(tasksText, branch),
    targets,
    cache,
    notified,
    famine,
    now,
    fetchRuns: (sha) => fetchRuns(repo, sha),
    judgeRed: (args) => judgeRed(repo, { ...args, rerunWait: state.ciWait, allowRerun: !readOnly }),
    notify: readOnly
      ? async () => {}
      : ({ target, classification, standDown }) =>
          notifyCiRed(ciRedAlertMessage({ target, classification, standDown })),
  })

  // Charged reds are reported once per session (`chargedReport` in the state).
  let chargedDue = swept.charged ?? []
  let observed = false
  if (!readOnly) {
    const persisted = mutateState((current) => {
      const report = chargedReportsDue(current.chargedReport, sessionId, swept.charged)
      chargedDue = report.due
      const observations = (swept.observations ?? []).filter((item) => item?.target?.disposition !== 'report')
      const prior = current.ciWait ?? null
      const nextWait = reconcileCiWait(prior, observations, { now, makeWakeToken: randomUUID })
      const staleAgainstTerminal = prior?.terminal && observations.some((item) =>
        ciWaitIdentity(item) === prior.identity && item?.classification?.state === 'pending')
      return {
        ...current,
        famine: swept.famine,
        shas: staleAgainstTerminal ? current.shas : swept.cache,
        notifiedRefs: swept.notified,
        notifiedAt: now,
        ciWait: nextWait,
        chargedReport: report.next,
      }
    })
    const durableWait = persisted?.ciWait ?? null

    const owner = readOwnerLock()
    for (const observation of (swept.observations ?? []).filter((item) => item?.target?.disposition !== 'report')) {
      const observedState = observation.classification?.state
      const event = observedState === 'pending'
        ? (observation.previousState === 'pending' ? ACTIVITY_EVENTS.CI_WAIT_OBSERVATION : ACTIVITY_EVENTS.CI_WAIT_START)
        : ACTIVITY_EVENTS.CI_WAIT_FINISH
      const ownsWait = ciWaitIdentity(observation) === durableWait?.identity
      emitActivity({
        event,
        at: observation.observedAt,
        session: sessionId || null,
        pid: owner?.sessionId === sessionId ? owner.pid ?? null : process.pid,
        pidStartedAt: owner?.sessionId === sessionId
          ? owner.pidStartedAt ?? null
          : Date.now() - Math.round(process.uptime() * 1000),
        generation: owner?.sessionId === sessionId ? owner.fence ?? null : null,
        cause: `github-actions-${observedState}`,
        evidence: {
          id: `ci:${observation.target?.ref ?? 'unknown'}:${observation.target?.sha ?? 'unknown'}`,
          ref: observation.target?.ref ?? null,
          sha: observation.target?.sha ?? null,
          workflow: observation.classification?.workflowName ?? null,
          runId: observation.classification?.runId ?? null,
          firstObservationAt: ownsWait ? durableWait.firstObservationAt : observation.observedAt,
          lastObservationAt: observation.observedAt,
          deadline: ownsWait ? durableWait.deadline : null,
          wakeToken: ownsWait ? durableWait.wakeToken : null,
          leaseUntil: observedState === 'pending' ? observation.observedAt + 2 * 60_000 : null,
          terminal: observedState === 'pending' ? null : { state: observedState, verdict: observation.verdict },
        },
      })
    }
    startWaitObserver(durableWait)
    // Measured, never assumed: a just-spawned observer counts on the next Stop.
    observed = stopMayReleaseWait({
      waitOnly: swept.waitOnly === true,
      durableWait,
      observerAlive: assessCiWait({ wait: durableWait, probePid }).observerAlive,
      observations: swept.observations ?? [],
      failedOpen: swept.failedOpen,
      skipped: swept.skipped ?? [],
    }) && stillPendingWait(durableWait)
  }

  if (!readOnly && chargedDue.length > 0) {
    console.error(
      `ci-status-guard reported, charged to point ${chargedDue
        .map((c) => `${/^feat\/(\d+)-/.exec(refBranch(c.ref))?.[1] ?? '?'}: ${c.ref} ${String(c.sha).slice(0, 7)} run ${c.runId}`)
        .join('; ')}`,
    )
  }

  // A fail-open SAYS why (point 387): a silently swallowed API error is
  // indistinguishable from a green, which is the confusion this point ends.
  if (swept.failedOpen.length > 0) {
    if (!readOnly) {
      console.error(`ci-status-guard allowed the stop without a verdict for: ${swept.failedOpen.join('; ')}`)
    }
    if (!swept.decision) {
      return {
        applicable: false,
        cause: 'not-judged',
        why:
          `${swept.failedOpen.join('; ')}. Action: restore GitHub/API access and run ` +
          '`node scripts/ci-status-guard.mjs` again in this turn.',
      }
    }
  }
  // `observed` (stopMayReleaseWait): a pure wait held by a live observer needs
  // no turn-end poll; the observer wakes a successor and a red then blocks.
  return {
    applicable: true,
    inputs: { decision: swept.decision, observed, failedOpen: swept.failedOpen },
  }
}

/** The run ids charged to `branch`'s open point; unreadable TASKS.md → none. */
function readChargedRuns(branch) {
  try {
    return chargedRunIds(readFileSync(repoPath('TASKS.md'), 'utf8'), branch)
  } catch {
    return new Set()
  }
}

/** Claim and run the renewable observer. Its ownership is stored on the wait,
 * not in process memory, so a duplicate spawn loses harmlessly and a launcher
 * restart can replace a dead observer without replacing the wake token. */
async function observeDurableWait(wakeToken) {
  if (typeof wakeToken !== 'string' || !wakeToken) return
  const startedAt = probePid(process.pid)?.startedAt ?? Date.now() - Math.round(process.uptime() * 1000)
  let claimed = false
  mutateState((current) => {
    const wait = current.ciWait
    const assessment = assessCiWait({ wait, probePid })
    if (!assessment.pending || wait.wakeToken !== wakeToken) return current
    if (assessment.observerAlive && wait.observer?.pid !== process.pid) return current
    claimed = true
    return { ...current, ciWait: { ...wait, observer: { pid: process.pid, startedAt } } }
  })
  if (!claimed) return

  let repo
  try { repo = githubRepo() } catch { return }
  if (!repo) return

  while (true) {
    const snapshot = readJson(STATE) ?? {}
    const wait = snapshot.ciWait
    if (wait?.state !== 'pending' || wait?.wakeToken !== wakeToken || wait?.observer?.pid !== process.pid) return

    const runs = await fetchRuns(repo, wait.sha)
    if (!runs) {
      await new Promise((resolve) => setTimeout(resolve, ciWaitBackoffMs(wait)))
      continue
    }
    let classification = observerClassification(runs, wait.sha, { branch: targetBranch(wait), chargedRuns: readChargedRuns })
    const observedAt = Date.now()
    if (classification.state === 'pending') {
      const observation = {
        target: waitTarget(wait),
        classification,
        firstSeenAt: wait.firstObservationAt,
        observedAt,
      }
      let renewed = null
      mutateState((current) => {
        if (current.ciWait?.wakeToken !== wakeToken || current.ciWait?.state !== 'pending') return current
        const sameRun = ciWaitIdentity(observation) === current.ciWait.identity
        renewed = renewCiWait(sameRun ? current.ciWait : null, observation, {
          now: observedAt,
          // A different run identity does not change the observer's obligation.
          makeWakeToken: () => wakeToken,
        }) ?? current.ciWait
        if (!sameRun) {
          renewed = {
            ...renewed,
            firstObservationAt: current.ciWait.firstObservationAt,
            deadline: current.ciWait.deadline,
          }
        }
        renewed = { ...renewed, observer: { pid: process.pid, startedAt } }
        return { ...current, ciWait: renewed }
      })
      if (!renewed) return
      emitActivity({
        event: ACTIVITY_EVENTS.CI_WAIT_OBSERVATION,
        at: observedAt,
        pid: process.pid,
        pidStartedAt: startedAt,
        cause: 'github-actions-pending-observer',
        evidence: {
          id: `ci:${renewed.ref}:${renewed.sha}`,
          ref: renewed.ref,
          sha: renewed.sha,
          workflow: renewed.workflow,
          runId: renewed.runId,
          firstObservationAt: renewed.firstObservationAt,
          lastObservationAt: renewed.lastObservationAt,
          deadline: renewed.deadline,
          wakeToken,
          leaseUntil: observedAt + ciWaitBackoffMs(renewed) + 5_000,
          terminal: null,
        },
      })
      await new Promise((resolve) => setTimeout(resolve, ciWaitBackoffMs(renewed)))
      continue
    }
    if (classification.state !== 'success' && classification.state !== 'failed') {
      await new Promise((resolve) => setTimeout(resolve, ciWaitBackoffMs(wait)))
      continue
    }

    let standDown = false
    let famine = snapshot.famine ?? {}
    let judgedRed = null
    if (classification.state === 'failed') {
      try {
        const judged = await judgeRed(repo, {
          sha: wait.sha,
          branch: targetBranch(wait),
          runs,
          classification,
          famine,
          now: observedAt,
          rerunWait: wait,
        })
        judgedRed = judged
        classification = judged.classification ?? classification
        standDown = judged.standDown === true
        famine = { ...famine, ...(judged.stillFamished ?? {}) }
        if (standDown && judged.rerunWait?.state === 'pending') {
          classification = judged.rerunWait
        }
      } catch { /* an undecidable red remains a repository repair path */ }
      if (classification.state === 'pending') {
        await new Promise((resolve) => setTimeout(resolve, ciWaitBackoffMs(wait)))
        continue
      }
      await notifyCiRed(ciRedAlertMessage({ target: waitTarget(wait), classification, standDown }))
    }

    let finished = null
    mutateState((current) => {
      if (current.ciWait?.wakeToken !== wakeToken || current.ciWait?.state !== 'pending') return current
      finished = observeCiWait(current.ciWait, classification, { now: observedAt })
      const reason = classification.state === 'failed' && !standDown
        ? blockReason(classification, wait.sha, wait.ref)
        : null
      return {
        ...current,
        famine,
        shas: {
          ...(current.shas ?? {}),
          [wait.sha]: observedShaEntry({
            wait,
            classification,
            reason,
            runIds: classification.state === 'failed'
              ? blockingRunIds({ judged: judgedRed, runs, sha: wait.sha, branch: targetBranch(wait), chosen: classification })
              : [],
            runs,
            observedAt,
          }),
        },
        notifiedRefs: classification.state === 'failed'
          ? { ...(current.notifiedRefs ?? {}), [wait.ref]: wait.sha }
          : current.notifiedRefs,
        notifiedAt: observedAt,
        ciWait: finished,
      }
    })
    if (!finished) return
    emitActivity({
      event: ACTIVITY_EVENTS.CI_WAIT_FINISH,
      at: observedAt,
      pid: process.pid,
      pidStartedAt: startedAt,
      cause: `github-actions-${classification.state}-observer`,
      evidence: {
        id: `ci:${finished.ref}:${finished.sha}`,
        ref: finished.ref,
        sha: finished.sha,
        workflow: finished.workflow,
        runId: finished.runId,
        firstObservationAt: finished.firstObservationAt,
        lastObservationAt: finished.lastObservationAt,
        deadline: finished.deadline,
        wakeToken,
        leaseUntil: null,
        terminal: finished.terminal,
      },
    })
    await wakeSuccessorUntilRecovered(finished)
    return
  }
}

async function main() {
  let sessionId = ''
  try {
    sessionId = JSON.parse(readFileSync(0, 'utf8')).session_id || ''
  } catch {
    /* no/non-JSON stdin (manual run) — CI state is global truth, not session-local */
  }
  const gathered = await gatherCiStatusInputs({ sessionId })
  const inputs = gathered.applicable ? gathered.inputs : null
  // Stop hook only: the preflight still refuses governed actions while CI runs.
  const decision = inputs?.observed ? null : inputs?.decision
  if (decision) process.stdout.write(JSON.stringify({ decision: 'block', reason: decision }))
}

if (isMainModule(import.meta.url) && process.argv[2] === '--observe') {
  observeDurableWait(process.argv[3]).catch((e) => {
    console.error(`ci-status observer error: ${e && e.message}`)
  })
} else if (isMainModule(import.meta.url)) {
  // No process.exit after awaits (libuv teardown race on Windows) — print the
  // decision and let the loop drain; any error allows the stop (fail-open).
  main().catch((e) => {
    console.error(`ci-status-guard error (allowing stop): ${e && e.message}`)
  })
}
