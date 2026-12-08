// THE BOARD TRANSPORT (point 400, delta D) — the board goes live from a script,
// so EVERY session can publish it, and comes back over plain HTTPS, so a check
// can read the PAGE rather than a record of an attempt.
//
//   node scripts/board-publish.mjs           # push the board live
//   node scripts/board-publish.mjs --check   # fetch the live page and judge it
//   node scripts/board-publish.mjs --url     # print the URLs and exit
//
// WHY A SCRIPT AND NOT A TOOL. The board used to be publishable only through a
// tool the headless successor session (`claude -p`, spawned by the OS launcher)
// does not have. On 28.07.2026 that session edited the board and recorded a
// deferral: in the flagship mode — user away, batch resurrected by the scheduler
// — the board could not be updated AT ALL. A commit and a push it has.
//
// WHERE IT LANDS, AND WHY NOT ON `main`.
//   content : an ORPHAN branch `board` of this repository, ONE commit that is
//             force-updated on every publish. Nothing accumulates — the history
//             is a single object, replaced. `main` is untouched, so a board
//             publish is not a source change: it triggers no CI (which watches
//             `main` and `feat/**`) and no Pages deploy (which rebuilds the game
//             AND every frozen version tag — minutes of runner time for a status
//             card). A publish every few minutes is therefore free.
//   viewer  : public/board/index.html, deployed with the site by the workflow
//             that already runs. It is a SOURCE file, committed once; it fetches
//             the content branch at load. So the reader gets one stable URL
//             while the content behind it moves without a deploy.
//
// THE FLOOR OF "CURRENT". The push itself lands in seconds, but
// raw.githubusercontent serves with `cache-control: max-age=300`. `--check`
// therefore fetches with a cache-buster AND tolerates `LIVE_GRACE_MS` of
// disagreement (board-currency-core): a page that differs while the publish is
// still settling is reported as 'settling', not as an alarm. Only a page that is
// still behind past the grace — or one that cannot be read at all — is a fault.
//
// FAIL LOUD, NOT SILENT. A publish that fails at the fingerprint, the commit or
// the push is PERSISTED (`publishFailed`), which is what the watchdog in
// scripts/batch-autostart.mjs reports when the session itself is wedged and no
// Stop hook will ever run again. The earlier refusals (missing board, broken
// structure, missing cards) exit non-zero without that record.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { writeTextAtomic } from './atomic-write.mjs'
import { withDerivedState } from './board-state.mjs'
import { readOrigins } from './board-origin.mjs'
import { renderCardOrigins } from './board-origin-core.mjs'
import { REPO_ROOT, STATE_PATH, readJson, mergeState } from './dashboard-state.mjs'
import {
  applyBacklogSection,
  normaliseLineEndings,
  projectNowForPublish,
  refreshFooter,
  renderCardCriticalities,
  rotateForPublish,
  unwrapCardHeaderGroups,
  upgradeNowCards,
} from './board-core.mjs'
import { gatherActiveWorkSource, openPointNumbers } from './active-work-source.mjs'
import { BOARD_EDIT_LOCK_PATH, withBoardEditLock } from './board-edit-lock.mjs'
import { currentSetting, settingProblemLine } from './lane-routing.mjs'
import { applyFooterNote } from './lane-routing-core.mjs'
import { structureViolations } from './board-structure-core.mjs'
import { QUEUE_STUB_META, parseTasks } from './dashboard-guard-core.mjs'
import {
  ESTIMATE_CMD,
  QUEUE_DATA_PATH,
  BOARD_CARD_TITLE_MAX,
  TITLE_CMD,
  boardCardBlockers,
  boardTitleReport,
  parseQueueDataFile,
  parseTaskTitles,
} from './board-queue-core.mjs'
import { readTasksAll } from './tasks-source.mjs'
import { applyLivenessBlock } from './board-liveness-core.mjs'
import { measureLiveness } from './board-liveness.mjs'
import { applySlotLine } from './board-slots-core.mjs'
import { fileUnmeasurableFinding, measureSlotLine } from './board-slots.mjs'
import { renderCardDistributions } from './board-distribution-core.mjs'
import { cardPoints, gatherDistributionLines } from './board-distribution.mjs'
import {
  ARCHIVE_CONTENT_URL,
  ARCHIVE_FILE,
  BOARD_CONTENT_URL,
  BOARD_FILE,
  BOARD_PAGE_URL,
  BOARD_REF,
  LIVE_GRACE_MS,
  boardMissingPoints,
  checkSnapshot,
  liveBoardVerdict,
  liveCheckUrl,
  openFingerprintOfTasks,
  pagesFailurePatch,
  pagesPublishPatch,
  stampFileHash,
  stampFingerprint,
} from './board-currency-core.mjs'

/** `html` with every card's derived distribution line; unchanged (and said why) when it cannot be gathered. */
function withDistributions(html) {
  try {
    const lines = gatherDistributionLines(cardPoints(html))
    return renderCardDistributions(html, (point) => lines.get(point) ?? null)
  } catch (e) {
    console.error(`board-publish: distribution lines not refreshed (${e.message})`)
    return html
  }
}

/** SHA-256 of the repo board bytes a publish attests — the same digest dashboard-state uses. */
const sha256 = (text) => createHash('sha256').update(Buffer.from(text)).digest('hex')

/** No fetch in this repository waits for ever; a hung socket must not hang a CLI. */
const FETCH_TIMEOUT_MS = 15000

/**
 * A timed fetch whose timer is CLEARED again.
 *
 * `AbortSignal.timeout` leaves a libuv handle alive that a following
 * `process.exit` tears down mid-close: on Windows that aborts the process with
 * `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` and exit code 127 —
 * observed on the very first `--check`, where it turned an honest "the board is
 * unreachable" (exit 1) into a crash. An explicit controller with a cleared
 * timeout leaves nothing behind.
 */
async function fetchWithTimeout(url, ms = FETCH_TIMEOUT_MS) {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(new Error(`timed out after ${ms} ms`)), ms)
  try {
    return await fetch(url, { cache: 'no-store', signal: ac.signal })
  } finally {
    clearTimeout(timer)
  }
}

// Terse by default (point 1640): success is one line; --verbose restores the detail.
const VERBOSE = process.argv.includes('--verbose')
const args = process.argv.slice(2).filter((a) => a !== '--verbose')
const lockedByCaller = args.length === 1 && args[0] === '--locked'

/**
 * `--locked` says "my parent already holds the board-edit lock, do not take it
 * again". That was taken on the caller's word (ninth cross-vendor round), so
 * anyone could publish straight past the board-edit-lock serialization.
 * The claim is CHECKED now, and the check is one nobody outside can satisfy:
 * the live lock's recorded pid has to be this process's PARENT. A shell that
 * types the flag has a shell for a parent and is refused.
 */
function parentHoldsBoardEditLock() {
  try {
    const lock = JSON.parse(readFileSync(BOARD_EDIT_LOCK_PATH, 'utf8'))
    if (!lock || typeof lock !== 'object') return false
    if (Number(lock.pid) !== process.ppid) return false
    const until = Number(lock.leaseUntil)
    return !Number.isFinite(until) || until > Date.now()
  } catch {
    return false
  }
}
const git = (a, opts = {}) =>
  execFileSync('git', a, { windowsHide: true, cwd: REPO_ROOT, encoding: 'utf8', ...opts }).trim()

if (args.includes('--url')) {
  console.log(`board page   : ${BOARD_PAGE_URL}`)
  console.log(`board content: ${BOARD_CONTENT_URL}`)
  console.log(`archive      : ${ARCHIVE_CONTENT_URL}`)
  process.exit(0)
}

const state = readJson(STATE_PATH) ?? {}
const boardFile = resolve(REPO_ROOT, state.dashboardPath ?? '.batch-dashboard.html')
const archiveFile = resolve(REPO_ROOT, '.batch-dashboard-archive.html')

// THE ORIGIN LINE (when a point was filed, by whom) under every numbered card's
// description, on the board and the archive alike. Derived once per publish and
// fail-soft: a publish is never blocked by it.
let originsCache = null
function withOrigins(html) {
  try {
    originsCache ??= readOrigins()
    return renderCardOrigins(html, originsCache.originFor)
  } catch (e) {
    console.error(`board-publish: origin lines not rendered (${e.message})`)
    return html
  }
}
const tasksPath = resolve(REPO_ROOT, 'TASKS.md')

/** The fingerprint the live page is expected to carry (null when unreadable). */
function expectedFingerprint() {
  try {
    return openFingerprintOfTasks(readFileSync(tasksPath, 'utf8'))
  } catch {
    return null
  }
}

// ---- --check: judge the LIVE page ----------------------------------------
// This is the acceptance test of the whole point: it asks the URL, not the
// state file. An unreadable page is never 'current' — a green check over an
// unread board is the one outcome this must not be able to produce.
if (args.includes('--check')) {
  // The open-point set alone misses a stale status line or "Stand" time, so the
  // local board's file hash is compared beside it. State and file are read as
  // ONE snapshot after the fetch, so a publish finishing meanwhile keeps its grace.
  const snapshot = () =>
    checkSnapshot({
      readState: () => readJson(STATE_PATH),
      readBoardHash: () => {
        const st = readJson(STATE_PATH) ?? {}
        return sha256(readFileSync(resolve(REPO_ROOT, st.dashboardPath ?? '.batch-dashboard.html'), 'utf8'))
      },
    })
  let liveHtml = null
  let fetchError = null
  // An unreadable local board can never be judged current: refuse before the
  // network is touched at all.
  if (snapshot().fileHash) {
    try {
      const res = await fetchWithTimeout(liveCheckUrl(BOARD_CONTENT_URL))
      // The body is consumed either way, so no socket is left half-read.
      const body = await res.text()
      if (!res.ok) fetchError = `HTTP ${res.status} ${res.statusText}`
      else liveHtml = body
    } catch (e) {
      fetchError = (e && e.message) || 'fetch failed'
    }
  }
  // The work order is read after the fetch too: a set changed meanwhile must not
  // let an old page match an old fingerprint.
  const expected = expectedFingerprint()
  const { fileHash: expectedFile, publishedFile, publishedAt } = snapshot()
  const v = expectedFile
    ? liveBoardVerdict({
        liveHtml,
        fetchError,
        expected,
        publishedAt,
        graceMs: LIVE_GRACE_MS,
        expectedFile,
        publishedFile,
      })
    : { verdict: 'unknown', live: null, reason: `the local board could not be read (${boardFile})` }
  console.log(`live board : ${BOARD_CONTENT_URL}`)
  console.log(`viewer     : ${BOARD_PAGE_URL}`)
  console.log(`work order : ${expected ?? '<unreadable>'}`)
  console.log(`live page  : ${v.live ?? '<none>'}`)
  console.log(`local file : ${expectedFile ? expectedFile.slice(0, 16) : '<unreadable>'}`)
  console.log(`verdict    : ${v.verdict.toUpperCase()}${v.reason ? ` — ${v.reason}` : ''}`)
  // 'settling' and 'unknown' are not faults: the first is the deploy/CDN floor
  // this check exists to tolerate, the second says honestly that there was
  // nothing to compare against.
  //
  // exitCode, NOT process.exit: exiting here would tear down undici's keep-alive
  // socket mid-close, and on Windows that aborts the process with
  // `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` and code 127 — the
  // very first `--check` did exactly that, turning an honest "the board is
  // unreachable" (exit 1) into a crash a caller cannot read. The sockets are
  // unref'd, so the process ends by itself once the loop drains.
  // An unreadable LOCAL board is a failed check, not an honest 'unknown'.
  process.exitCode = v.verdict === 'behind' || v.verdict === 'unreachable' || !expectedFile ? 1 : 0
} else {
  if (args.length > 0 && !lockedByCaller) {
    console.error('usage: node scripts/board-publish.mjs [--check | --url] [--verbose]')
    process.exit(1)
  }
  if (lockedByCaller) {
    if (!parentHoldsBoardEditLock()) {
      console.error(
        'board-publish: --locked claims the caller holds the board edit lock, and this process is not ' +
          'its child. Run node scripts/board-publish.mjs without the flag — it takes the lock itself.',
      )
      process.exit(1)
    }
    publish()
  }
  else {
    try {
      // The lock-owning parent stays alive while the publishing child runs.
      // `publish()` has deliberate `process.exit(1)` failure paths; running it
      // in the owner process would skip the lock's finally/release and leave a
      // live-pid lock wedged for the rest of this process.
      withBoardEditLock(() => execFileSync(process.execPath, [process.argv[1], '--locked'], {
        windowsHide: true,
        cwd: REPO_ROOT,
        stdio: 'inherit',
      }))
    } catch (error) {
      if (Number.isInteger(error?.status)) process.exitCode = error.status || 1
      else {
        console.error(`board-publish FAILED — serialized publish could not run: ${error?.message ?? error}`)
        process.exitCode = 1
      }
    }
  }
}

// ---- publish --------------------------------------------------------------
// A function, not top-level code, so the `--locked` child path above can call it
// under the parent's lock while `--check` ends by setting an exit CODE. Nothing
// in here awaits, so hoisting it costs the straight-line reading nothing.
function publish() {
if (!existsSync(boardFile)) {
  console.error(`board-publish: repo board not found: ${boardFile}`)
  process.exit(1)
}

const fail = (reason) => {
  mergeState(pagesFailurePatch({ reason, state: readJson(STATE_PATH) }))
  console.error(`board-publish FAILED — ${reason}`)
  console.error('The failure is recorded; the launcher watchdog reports it if no session retries.')
  process.exit(1)
}

  const original = readFileSync(boardFile, 'utf8')
  const tasksText = readFileSync(tasksPath, 'utf8')
  const { open } = parseTasks(tasksText)
  // THE DECISION LOG MIGRATES ON THE PUBLISH PATH (user order 22.09.2026): an
  // idempotent pass that adds the fifth section and moves the records into it,
  // so the structure gate below never meets a four-section board it could not publish.
  // It ROTATES too, archive first: a first publish moving more records than the
  // cap would otherwise go out with an oversized log.
  let repoBytes = unwrapCardHeaderGroups(rotateForPublish({
    board: original,
    archive: existsSync(archiveFile) ? readFileSync(archiveFile, 'utf8') : null,
    writeArchive: (html) => writeTextAtomic(archiveFile, html),
  }))

  // A newly projected stub keeps its point's name and queue prose (user
  // 05.10.2026). The queue data only NAMES a stub, so an unreadable file
  // degrades to the next rung instead of refusing the publish.
  let queueData = null
  try {
    const queuePath = resolve(REPO_ROOT, QUEUE_DATA_PATH)
    queueData = existsSync(queuePath) ? parseQueueDataFile(readFileSync(queuePath, 'utf8')) : null
  } catch {
    queueData = null
  }
  const activeWork = gatherActiveWorkSource({ tasksText })
  try {
    repoBytes = projectNowForPublish(repoBytes, activeWork, {
      knownPoints: openPointNumbers(tasksText),
      queueData,
      titles: parseTaskTitles(tasksText),
    }).html
  } catch (e) {
    console.error(`board-publish REFUSED — the derived now-section could not be rendered (${e.message}).`)
    console.error('No publication beats a knowingly false board. Reconcile the active-work source and retry publish.')
    process.exit(1)
  }

// The footer's date and open-point count are derived, not typed — same parse as
// the audit, so the two cannot disagree. The same block applies the Sol note,
// the chip upgrade, the derived state and the criticalities; a failure in any
// of them is logged as "footer not refreshed".
let footerRefreshed = false
try {
  // LF-NORMALISED HERE TOO (point 439). This is the last write before the bytes
  // go out, so whatever wrote the file before — a hand edit in Windows text mode
  // included — the published board and the local one agree on their newlines,
  // and the archive rotation can still find its section next time.
  // …and the SOL ROUTING note beside it (point 654): while the share switch is off its
  // default, the board says so, so nobody wonders why a diagnosis came back in another
  // voice. At the default it says nothing, and a stale note is removed rather than left
  // standing — `refreshFooter` keeps every segment it does not own, this one included.
  const share = currentSetting()
  if (share.problem) console.error(settingProblemLine(share, 'board-publish'))
  // UPGRADED HERE TOO (point 655). The naming gate below demands the numbered chip
  // strictly, and the board is one living file whose cards may still carry their
  // number inside the title. `board.mjs` lifts them on every edit; doing it here
  // too means a board that was last written by an older version can still be
  // published — a strict gate must never be reachable without a way out.
  // THE BATCH'S OWN STATE IS DERIVED HERE TOO (point 749). The board edit derives
  // it as well, but a publish can be the only thing that runs — the watchdog
  // republishes, the launcher checks the live page — and the whole promise of the
  // derived card is that a condition which has passed stops being shown without
  // anybody remembering to remove it. Deriving on the last write before the bytes
  // go out is what makes that true for the page the user actually reads.
  const refreshed = normaliseLineEndings(
    withOrigins(renderCardCriticalities(
      withDerivedState(
        upgradeNowCards(applyFooterNote(refreshFooter(repoBytes, { openCount: open.length }), share)),
      ),
      readTasksAll(),
    )),
  )
  repoBytes = refreshed
  footerRefreshed = true
} catch (e) {
  // A publish must never be blocked by the footer; the audit still catches a
  // stale one, and saying why beats failing silently.
  console.error(`board-publish: footer not refreshed (${e.message})`)
}
// THE SLOT LINE (user order 11.11.2026): beside "Woran ich gerade arbeite", why
// fewer than POOL_CAP points are worked in parallel, measured now. An
// unmeasurable reason is shown as such and filed as a finding, once.
try {
  const slots = measureSlotLine({ tasksText, allTasksText: readTasksAll(), activePoints: activeWork.points })
  repoBytes = applySlotLine(repoBytes, slots.text)
  if (slots.unmeasurable) {
    try {
      fileUnmeasurableFinding(slots.text)
    } catch (e) {
      console.error(`board-publish: slot finding not filed (${e.message})`)
    }
  }
} catch (e) {
  // A failed measurement is itself the unmeasurable state: shown and filed, never stale.
  const text = 'Slotbelegung nicht messbar: Grund nicht messbar (Messung fehlgeschlagen)'
  console.error(`board-publish: slot measurement failed (${e.message})`)
  repoBytes = applySlotLine(repoBytes, text)
  try {
    fileUnmeasurableFinding(text)
  } catch (f) {
    console.error(`board-publish: slot finding not filed (${f.message})`)
  }
}
// THE "VERTEILUNG" LINE (user request 24.10.2026): who built and reviewed each
// card's point, and where, derived from trailers and the review ledger.
repoBytes = withDistributions(repoBytes)
// THE BACKLOG SECTION (user order 19.11.2026): rendered from docs/backlog.md
// directly below Erledigt. An unreadable backlog shows the unknown count; a
// board the insertion cannot place is published without it and says why.
try {
  let backlogText = null
  try {
    backlogText = readFileSync(resolve(REPO_ROOT, 'docs', 'backlog.md'), 'utf8')
  } catch {
    backlogText = null
  }
  repoBytes = applyBacklogSection(repoBytes, backlogText)
} catch (e) {
  console.error(`board-publish: backlog section not rendered (${e.message})`)
}

if (repoBytes !== original) {
  // Atomic (point 443, four-eyes F3) — and this one writes the very file the
  // next lines read, hash and push to the public page.
  writeTextAtomic(boardFile, repoBytes)
  if (VERBOSE && repoBytes.includes('data-state="stub"') && !original.includes('data-state="stub"')) {
    console.log('current-work section reconciled to the active-work record')
  }
  if (VERBOSE && footerRefreshed) console.log(`footer refreshed: ${open.length} open point(s)`)
  if (VERBOSE && upgradeNowCards(original) !== original) console.log('current-work card(s) lifted into the numbered chip')
}

// ONE read of the board from here on: the gates below, the bytes that go out and
// the hash that is recorded must all be the SAME bytes, or a gate passes on one
// version while another is published.
repoBytes = readFileSync(boardFile, 'utf8')

// STRUCTURE BEFORE PUBLISH: a malformed board must not be publishable at all.
// The gate sits before the bytes leave, exactly as in dashboard-publish.mjs —
// a board broken by an edit reached the reader three times in one evening.
const broken = structureViolations(repoBytes)
if (broken.length) {
  console.error(`board-publish REFUSED — the board is structurally broken (${broken.length}):`)
  for (const v of broken) console.error(`  [${v.code}] ${v.msg}`)
  console.error('Repair the markup first, with scripts/board.mjs rather than text replacement.')
  process.exit(1)
}

const fingerprint = expectedFingerprint()
if (!fingerprint) fail('the work order could not be read, so the page would carry no fingerprint')

// THE STAMP MUST NOT LIE. The fingerprint says "this board shows these points",
// so a board that is MISSING one may not carry it: it would go live stamped
// current and both `--check` and the watchdog would then be green over exactly
// the missing-card staleness of 28.07.2026. This is invariant (4) of the Stop
// audit, applied EARLIER — a board that could never be attested must not be
// publishable either, the same reasoning the structure gate above rests on. No
// deadlock: editing the board is never blocked by any gate, and the deny that
// asks for a publish fires at most once per turn.
const uncovered = boardMissingPoints(repoBytes, open)
if (uncovered.length) {
  console.error(`board-publish REFUSED — the board does not show open point(s) ${uncovered.join(', ')}.`)
  console.error('Publishing it would stamp a fingerprint claiming it does, and the watchdog would')
  console.error('then report the board as current while the reader is missing work.')
  // NAME A REMEDY THAT WORKS (four-eyes NEW-1). `board.mjs queue <N>` MOVES a
  // current-work card back to the queue and throws when there is none — and the
  // case that lands here is exactly a freshly appended point with no card
  // anywhere. The generator is what serves it.
  console.error('Give each of them a card: node scripts/board-queue.mjs   (rebuilds the queue')
  console.error('from the work order; a point with no prose yet gets a stub, which the check')
  console.error('below still refuses). Write the prose with: node scripts/board-queue.mjs set <N> "<text>".')
  process.exit(1)
}

// A QUEUE CARD NEEDS A SHORT TITLE AND A BODY (user 19.10.2026): a card whose
// description landed in its title shows a run-on headline over the generator's
// stub. Only cards rendered for open points count.
const blockers = boardCardBlockers(repoBytes, open)
if (blockers.bodyless.length || blockers.overlong.length) {
  console.error('board-publish REFUSED — queue card(s) for open points lack a short title or a body:')
  if (blockers.bodyless.length) {
    console.error(`  no body (only the stub): ${blockers.bodyless.join(', ')} — node scripts/board-queue.mjs set <N> --text-stdin`)
  }
  if (blockers.overlong.length) {
    console.error(
      `  title over ${BOARD_CARD_TITLE_MAX} characters: ${blockers.overlong.join(', ')} — ` +
        `shorten it (${TITLE_CMD}) and move the rest into the body`,
    )
  }
  console.error('Then rebuild the queue (node scripts/board-queue.mjs) and publish again.')
  process.exit(1)
}

// THE PUBLISH SAYS WHAT THE READER WILL SEE (point 439). A card whose title is
// still the work order's own headline reaches the German board in ENGLISH and in
// CAPITALS, and one carrying the named "no estimate yet" marker shows no
// expected duration — both pass every gate, which is why the first came back a
// second time. Reported, never refused: the board must stay publishable, the
// session must simply not be able to publish these unknowingly.
try {
  const report = boardTitleReport(repoBytes, parseTaskTitles(tasksText))
  if (report.untranslated.length && !VERBOSE) {
    console.error(`board-publish: ${report.untranslated.length} card(s) carry an English title (--verbose lists them)`)
  } else if (report.untranslated.length) {
    console.error(`board-publish: point(s) ${report.untranslated.join(', ')} still carry the ENGLISH work-order`)
    console.error(`  headline as their card title. Give them German ones: ${TITLE_CMD}`)
  }
  if (report.unestimated.length) {
    console.error(`board-publish: point(s) ${report.unestimated.join(', ')} have no estimate — their card shows`)
    console.error(`  "${QUEUE_STUB_META}" instead of an expected duration. Set one: ${ESTIMATE_CMD}`)
  }
} catch (e) {
  console.error(`board-publish: the card-title report could not be built (${e.message})`)
}

// The fingerprint is stamped on the way OUT, never into the repo file: the repo
// bytes are what every publish record attests, and moving them under that record
// would make the board look stale on every publish.
let published = stampFileHash(stampFingerprint(repoBytes, fingerprint), sha256(repoBytes))
// THE LIVENESS AND PROGRESS LINES are measured HERE, on the way out, like the
// fingerprint: they change on every publish, so writing them into the repo file
// would move the bytes every publish record attests. No session writes them —
// the publish path reads lock, focus stamp, pause, launcher log, focus branch
// and verify runs itself, so the page is right even when no session runs.
let focusHead = null
try {
  const measured = measureLiveness()
  published = applyLivenessBlock(published, measured.block)
  focusHead = measured.focusHead
} catch (e) {
  console.error(`board-publish: liveness line not measured (${e.message})`)
}
const archive = existsSync(archiveFile)
  ? withOrigins(withDistributions(renderCardCriticalities(readFileSync(archiveFile, 'utf8'), readTasksAll())))
  : null

// A tree built with plumbing: no checkout, no index, no branch switch. This
// step leaves the working tree untouched — the publisher must be safe to call in
// the middle of any other work, including from a worktree.
let commit = null
try {
  // `hash-object --stdin -w` writes the object straight from memory: no temp
  // file, and nothing that could be left behind on a failure path.
  const hashBlob = (content) => git(['hash-object', '-w', '--stdin'], { input: content })
  const entries = [`100644 blob ${hashBlob(published)}\t${BOARD_FILE}`]
  if (archive !== null) entries.push(`100644 blob ${hashBlob(archive)}\t${ARCHIVE_FILE}`)
  const tree = git(['mktree'], { input: `${entries.join('\n')}\n` })
  // NO PARENT — one orphan commit, force-pushed. The branch never grows: each
  // publish replaces its one reachable commit (the superseded objects are left
  // to the object store's own gc) instead of a history nobody reads.
  const who = {
    GIT_AUTHOR_NAME: 'hoa-board',
    GIT_AUTHOR_EMAIL: 'board@localhost',
    GIT_COMMITTER_NAME: 'hoa-board',
    GIT_COMMITTER_EMAIL: 'board@localhost',
  }
  commit = git(['commit-tree', tree, '-m', `board ${new Date().toISOString()} (${fingerprint})`], {
    env: { ...process.env, ...who },
  })
} catch (e) {
  fail(`could not build the board commit: ${(e && e.message) || e}`)
}

try {
  git(['push', '--force', 'origin', `${commit}:${BOARD_REF}`], { stdio: ['ignore', 'pipe', 'pipe'] })
} catch (e) {
  fail(`the push to ${BOARD_REF} was rejected: ${(e && (e.stderr || e.message)) || e}`)
}

// Hash the repo bytes this publish sent out (before the outbound fingerprint and
// liveness stamps), not a fourth read of the file: an edit landing during the
// push would otherwise be attested as live while the OLD bytes went out
// (four-eyes finding 5).
mergeState(pagesPublishPatch({ fileHash: sha256(repoBytes), fingerprint, focusHead }))
console.log(`board PUBLISHED (${fingerprint}) — commit ${commit.slice(0, 12)} on ${BOARD_REF}`)
if (VERBOSE) {
  console.log(`  live in seconds, cached up to ${Math.round(LIVE_GRACE_MS / 60000)} min: ${BOARD_PAGE_URL}`)
  console.log('  verify the live content: node scripts/board-publish.mjs --check')
}
}
