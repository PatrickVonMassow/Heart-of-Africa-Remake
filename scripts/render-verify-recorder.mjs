// Mechanical evidence that a verify suite REALLY ran on a given renderer
// backend (point 210's lesson: the sea-coast fix was called done after a
// WebGL2-only check while the user's WebGPU picture was still broken). Armed by
// scripts/verify/_browser.mjs the moment a suite launches its browser; on
// process exit it appends a run record — backend, suite name, exit code,
// whether assertBackend confirmed the backend, and the screenshots the run
// actually wrote — to .claude/render-verify-state.json. The Stop-hook
// render-verify-guard.mjs judges dual-backend coverage from these records, so
// "I ran it" can never be a hollow claim: the record only exists when the suite
// process itself wrote it.
//
// Every record names the TREE it was taken on (point 595): the `git HEAD` the
// suite armed against and whether the checkout was dirty. That is what makes
// "the full proof ran on the exact merge candidate" checkable rather than
// claimed — evidence only, judged by nothing here.
//
// A `--section` run is recorded PARTIAL (point 566): it exercised one named
// block of the suite, so runVerdict refuses the record as coverage whatever its
// exit code. The flag comes from the env the runner set, never from the suite —
// a suite cannot forget to declare its own partiality.
//
// A run that is the RETRY of a failed attempt is recorded SUSPECT (point 640),
// whatever its exit code: runVerdict then refuses it as coverage, because "it
// passed the second time" explains nothing. Like the section flag, it comes from
// the env the runner set — the suite cannot know it is a retry, and must not be
// able to forget it.
//
// A RED run is recorded with its REDS (point 550): every failing check and
// console error it printed, each charged to the open work-order point that owns
// it (scripts/render-verify-charges.mjs) or to nothing. That is what lets the
// guard accept a run whose reds all belong to other points while still recording
// it as ACCOUNTED FOR rather than as a pass — see runVerdict in
// render-verify-core.mjs. Charging happens HERE, at record time, so the record
// says what was charged and no later ledger edit can bless a finished run.
//
// Observe-only and total: every step is wrapped so the bookkeeping can NEVER
// fail a verify suite.
import { basename, join, resolve } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { spawnSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { recordRun } from './render-verify-state.mjs'
import { consoleErrorChecks, failedChecks, parseCheckLines } from './verify/baseline-classify-core.mjs'
import { SECTION_ENV, resultSection, sectionGateWasBuilt } from './verify/sections.mjs'
import { isSectionName, sectionTag } from './section-tag-core.mjs'
import { RETRY_ENV, chargeReds, markVariedDetails, parseSuspectReds } from './render-verify-core.mjs'

// Resolved from this module's own location where that is possible, with a
// working-directory fallback: under the test runner `import.meta.url` is not
// always a file: URL, and a module that throws at IMPORT time takes its whole
// consumer down (tasks-source.mjs carries the same guard for the same reason).
const SCREENSHOT_DIR = (() => {
  try {
    return fileURLToPath(new URL('../verification', import.meta.url))
  } catch {
    return resolve(process.cwd(), 'verification')
  }
})()

/** The checkout the suite is running out of — a git WORKTREE is one of its own,
 *  and its HEAD is the tree that was verified. Derived the same way as the
 *  screenshot directory rather than imported, so this file asks nothing of a
 *  module a test may have replaced. */
const CHECKOUT_DIR = (() => {
  try {
    return fileURLToPath(new URL('..', import.meta.url))
  } catch {
    return process.cwd()
  }
})()

/** Result lines worth keeping for the red accounting (point 550): a suite's own
 *  `FAIL  <name> — <detail>`, the `ERR: <text>` console-error lines, and the
 *  `console errors: <texts>` summary where it carries texts rather than a count.
 *  PASS lines are dropped — nothing downstream reads them, and a suite prints
 *  thousands. baseline-classify-core.mjs then parses exactly what it parses in
 *  the triage lane, so the two can never drift into different readings of a red. */
const KEPT_LINE = /^(?:FAIL\s{2,}|ERR:|console errors:|CONSOLE ERRORS:)/

/**
 * THE CAP ON RED LINES IS A STATED BUDGET, NOT A SILENT ONE (point 734). The
 * old 400-line cap existed
 * because a page error that repeats per frame prints one `ERR:` line per
 * OCCURRENCE — but a run that hit it was HALF-RECORDED: a fragment of its red
 * set plus a truncation marker, which no closing of point 640 can reach (all
 * three need the red's identity), so the run was unclosable by construction and
 * blocked the render set until a hand-written --defer.
 *
 * MEASURED 19.08.2026 (re-taken for this fix; scripts/verify/README.md carries
 * the full numbers): the red SET is small — the worst run on record printed 521
 * result lines but only 33 DISTINCT ones, every recorded run holds at most 19
 * parsed reds, and every non-cascade log carries ≤ 12 result lines. What ran
 * away in every measured log was REPETITION, not the set (why that is no bound
 * on logs not yet seen follows below).
 *
 * SO THE BUFFER IS BOUNDED BY THE RED'S IDENTITY, NOT BY THE LINE (review
 * finding, 28.08.2026). Keeping each distinct LINE was not a bound at all: a
 * per-frame error whose text carries a counter prints a NEW distinct line every
 * frame, so the buffer grew without limit — and an exhausted process dies,
 * which turns a run full of observed reds into a crash record that a signature
 * can then close. Keeping each distinct KEY is the real bound: the key is what
 * `failedChecks` de-duplicates by anyway, so no verdict changes, and the count
 * is bounded by the suite's own checks.
 *
 * The first line of each key is kept, because it carries the measurement a
 * charge may read. A LATER line of the same key that differs is not kept — and
 * not forgotten either: its key is recorded as VARIED, which makes a narrow
 * `detailMatch` charge refuse the red rather than own it on the one reading it
 * happened to match.
 *
 * AND THE IDENTITY IS NOT A BOUND BY ITSELF (review finding, 28.08.2026, round
 * 13). "Bounded by the suite's checks and its distinct console errors" is true
 * of the checks, whose labels are written in the suite's source and are
 * therefore finite — and NOT true of the console errors, which carry whatever
 * text the page produced. The parser folds counters and URLs away, which
 * answers the per-frame counter the old line cap was built for; it cannot fold
 * away a UUID, a hash, a generated path or a stack address, and each of those
 * mints a fresh identity every time it prints. The measured numbers below are
 * evidence about the logs that exist, never a bound on the ones that do not.
 *
 * SO THE BOUND IS AN EXPLICIT CEILING, AND EXCEEDING IT IS LOUD. Up to
 * MAX_RED_IDENTITIES distinct reds the run is recorded in full; past it the
 * buffer stops growing and the record says INCOMPLETE RECORDING, with the count
 * of the lines it refused. That is this point's own final state taken at its
 * word: a run either records its reds completely, or FAILS LOUDLY as an
 * incomplete recording — never half-records itself. The class therefore stays
 * alive for new records too, which is what gives it a signed way out
 * (the sign-off CLI in render-verify-guard.mjs, judged by render-verify-core.mjs)
 * instead of a hand-written deferral.
 */

/**
 * How many DISTINCT reds one run may record before its recording is declared
 * incomplete. Set against the measurement, not against taste: every recorded run
 * holds at most 19 parsed reds, the worst log on record printed 521 result lines
 * carrying 33 distinct ones, and every non-cascade log carries at most 12. The
 * ceiling is fifteen times that worst distinct set, so no run this project has
 * ever produced comes near it, while a page erroring with fresh text per frame
 * is stopped with a bounded record instead of a dead process — an exhausted
 * process dies, and a crash record is precisely what turns a run full of
 * observed reds into one a signature can close without anybody reading them.
 *
 * The kept set never exceeds it. A line carrying several new identities is
 * weighed whole and refused whole, because a line kept PART-WAY would store
 * reds the record cannot account for — and a refusal is loud, so nothing is
 * lost quietly either way.
 */
export const MAX_RED_IDENTITIES = 500

/**
 * AND THE SAME QUESTION ABOUT TEXT (review finding, 28.08.2026, round 14). A
 * ceiling on IDENTITIES bounds how many reds a run can record and nothing about
 * how long its lines are: a `console errors: [...]` summary repeating ONE error
 * a million times brings a single identity, so it was kept whole — and the
 * retained string, the partial-line buffer it arrived in and the parse over it
 * all grew with the page's output rather than with its red set.
 *
 * So the capture carries two character budgets beside the identity ceiling, and
 * all three are refused the same LOUD way: a line that does not fit is counted
 * and the run is recorded incomplete. The numbers sit far above any measured run
 * — the worst log on record holds 521 result lines, and a result line is a check
 * label with a measurement — while bounding the tap's memory at a few megabytes.
 *
 * MAX_LINE_CHARS is judged BEFORE the line is parsed, so it is the one budget
 * that also applies to a repetition: telling repetition apart means parsing the
 * very line whose size is the problem, and a result line of this length is
 * pathological however often its content has been seen.
 */
export const MAX_CAPTURE_CHARS = 4 * 1024 * 1024
export const MAX_LINE_CHARS = 64 * 1024

/** How many BYTES of one write are decoded at a time. A window, so an enormous
 *  Buffer never becomes an enormous string before a budget has looked at it —
 *  and wide enough that an ordinary write is decoded in one pass. */
export const DECODE_WINDOW_BYTES = 64 * 1024

/** The newline `lines.join('\n')` will put BEFORE this line (review finding,
 *  28.08.2026, round 17). The budget bounds the buffer the parser is handed, and
 *  that buffer is the joined text — counting the line alone let a set of lines
 *  each just under the ceiling exceed it by one character per line. */
const separatorFor = (kept) => (kept > 0 ? 1 : 0)

/** How much of an OVERLONG line is copied to decide what it is. Both probes —
 *  `KEPT_LINE` and `CRASH_LINE` — are anchored at the line's start, so this
 *  prefix answers them and the rest of the line is never materialised — except
 *  a stack frame whose `:line:col` lies past it, which is undecidable and
 *  refused (see the tap). */
const LINE_PROBE_CHARS = 4096

/** Stderr that says the process did not end on its own terms — a stack frame or
 *  a bare `…Error:` headline. A run that CRASHED explains nothing about the
 *  picture, however many of its reds are charged, so it never counts as
 *  accounted for. A false positive makes the gate stricter by refusing a run
 *  that reported; a false negative makes it looser and, on exit 0, could let a
 *  crash count as clean picture coverage. */
const CRASH_LINE = /^\s+at .+:\d+:\d+|^(?:Uncaught\s+)?\w*Error(?::|\b)/

/** A suite's own terminal failure report. Unlike a stack-looking stderr line,
 * this is emitted on the suite's normal path immediately before its explicit
 * non-zero exit. `console errors:` is the form used by world and enrichments;
 * the other forms cover the remaining browser-suite reporters. The tap arms
 * this verdict from STDOUT ONLY: stderr is validation/crash evidence, and must
 * never be allowed to manufacture the normal-path report that clears it. */
export const TERMINAL_VERDICT_LINE = /^(?:console errors:|CONSOLE ERRORS:|FAILURES:\s*\d+\b|(?:report:\s*)?\d+\s+(?:CROSS-BROWSER\/MOBILE\s+)?CHECK\(S\) FAILED\b)/

/** Where a stack frame BEGINS. `CRASH_LINE` can only confirm one from its
 *  trailing `:line:column`, which an overlong line puts past the probe — so this
 *  is what says "this might be a crash frame and I cannot tell", the one stderr
 *  shape a cut line must not be quiet about. */
const CRASH_FRAME_START = /^\s+at \S/

/**
 * A kept result line's REDS, each as the identity the accounting downstream
 * uses (`<kind>:<key>`, the form `markVariedDetails` reads) and the observation
 * it printed under it. Null when the parser cannot read the line, which then
 * stands for itself — exactly the old behaviour. Total.
 *
 * ALL of them, never the first (review finding, 28.08.2026). A `console errors:
 * <texts>` summary line carries SEVERAL reds, and keying the whole line by its
 * FIRST parsed error collapsed two such lines that happened to share it: the
 * second line was dropped from the buffer, so the reds only IT carried never
 * reached `failedChecks()` and disappeared without being fixed, charged or
 * filed. The buffer keeps a line for the identities it BRINGS — the parts are
 * asked one by one, and their combination is never a key of its own (round 13).
 */
function resultParts(line) {
  try {
    const parsed = [...parseCheckLines(line), ...consoleErrorChecks(line)]
    if (parsed.length === 0 || parsed.some((p) => !p?.key)) return null
    // The measurement is what the RECORD would keep for this red — its name and
    // its detail — so "it printed differently the second time" is asked of
    // exactly the two fields a charge can read.
    return parsed.map((p) => ({ id: `${p.kind}:${p.key}`, seen: `${p.name}\u0000${p.detail ?? ''}` }))
  } catch {
    return null
  }
}

/** Separate recorder metadata while its provenance still exists. `section` is
 * the live gate value, not a name recovered from `line`; without that value the
 * text is returned byte-for-byte and an old record remains an old record. */
export function separateResultSection(line, section) {
  const printed = typeof line === 'string' ? line : ''
  if (!isSectionName(section)) return { line: printed, section: null }
  const emitted = sectionTag(section)
  if (!printed.endsWith(emitted)) return { line: printed, section: null }
  return { line: printed.slice(0, -emitted.length), section }
}

/** Parse the bounded capture and restore the per-red provenance retained beside
 * it. De-duplication remains `failedChecks`' first-observation rule. */
export function capturedReds(state) {
  const lines = Array.isArray(state?.lines) ? state.lines : []
  const sections = state?.sectionByRed instanceof Map ? state.sectionByRed : new Map()
  const parsed = failedChecks(lines.join('\n')).map((red) => {
    const kind = red?.kind === 'console' ? 'console' : 'check'
    const section = sections.get(`${kind}:${red?.key ?? ''}`)
    return isSectionName(section) ? { ...red, section } : red
  })
  return markVariedDetails(parsed, state?.variedKeys)
}

let armed = null

/**
 * Tap the run's OWN output for its result lines. The stream is tapped rather
 * than `console`, because a crash is printed by NODE ITSELF straight to stderr
 * and never passes through console.error — and that is the case the accounting
 * must not mistake for a reported failure.
 *
 * Observe-only and total: the original write is ALWAYS called with the original
 * arguments and its return value passed straight back, and a throw in the
 * collector can never reach the suite. Installed at browser launch, so a red
 * printed before that (there is none today) would not be seen — which errs
 * toward blocking, not toward clearing.
 */
export function tapOutput(state, streams = [[process.stdout, false], [process.stderr, true]], sectionNow = () => null) {
  const pending = new Map()
  // Each result IDENTITY is kept ONCE, in first-seen order — the first line
  // that CARRIES it, which holds the measurement a charge may match on. The
  // identity is the parser's own (`failedChecks` de-duplicates by it anyway),
  // so collapsing here changes no verdict.
  //
  // KEYED BY THE IDENTITIES, NOT BY THEIR COMBINATION (review finding,
  // 28.08.2026, round 13). Keying a line by its parts JOINED bounded nothing:
  // `[A,B]`, `[A,C]`, `[B,C]` are three distinct composites over three identities,
  // so a suite whose summary lines vary their grouping minted new keys without
  // ever printing a new red — combinatorially many of them. A line now earns its
  // place only by carrying an identity nothing kept yet; a line whose reds are
  // all already represented is dropped as the pure repetition it is, and the
  // parse downstream still finds those reds inside the lines that WERE kept.
  const keptIds = new Set()
  // The lines the parser could not read at all. They stand for themselves, so
  // they get their own slots — under the same ceiling, since an unparseable
  // result line is exactly the kind that can carry changing text.
  const keptRaw = new Set()
  // The text already kept, against MAX_CAPTURE_CHARS.
  let keptChars = 0
  // Streams whose PENDING remainder outgrew MAX_LINE_CHARS: the middle of that
  // line is gone, so the line is refused when its newline finally arrives
  // rather than parsed as if it were whole.
  const overlong = new Set()
  // A VARIED MEASUREMENT IS A FACT ABOUT ONE RED, NOT ABOUT A LINE (review
  // finding, 28.08.2026). Marking the LINE's composite key missed the case the
  // whole mechanism exists for: `[A(reading 1), B]` followed by `[A(reading 2),
  // C]` are two DIFFERENT composite keys, so both lines are kept and nothing
  // was ever compared — yet `failedChecks` still de-duplicates A by its own key
  // and keeps only reading 1, so reading 2 was lost silently and a narrow
  // charge could then own A on the reading that happened to survive. (The
  // composite key also matched nothing downstream, where `markVariedDetails`
  // asks per red identity.) So the first observation of each PARSED identity is
  // remembered, and a later, different one marks that identity. Bounded the
  // same way the buffer is: one entry per distinct red.
  const firstSeenOfPart = new Map()
  /** Streams whose decoder had to substitute for bytes it never received. The
   *  mark is charged by the result line it lands in and cleared by any line. */
  const substituted = new Set()
  const refuse = () => {
    state.droppedLines = (Number.isFinite(state.droppedLines) ? state.droppedLines : 0) + 1
  }
  /**
   * One completed line, already known to be within MAX_LINE_CHARS. Returns
   * nothing; every budget past the line's own size is decided here.
   */
  const handle = (isErr, line, stream = null) => {
    if (isErr && CRASH_LINE.test(line)) state.crashed = true
    if (!isErr && TERMINAL_VERDICT_LINE.test(line)) state.terminalVerdict = true
    // A SUBSTITUTED CHARACTER COSTS THE ACCOUNTING ONLY INSIDE A RESULT LINE
    // (review finding, 28.08.2026, round 30). The mark is cleared by the line it
    // belongs to either way: it stands for one line's loss, never for the run's.
    const renamed = stream !== null && substituted.delete(stream)
    if (!KEPT_LINE.test(line)) return
    if (renamed) refuse()
    // The recorder asks the live gate before the line becomes durable. It then
    // removes only the exact suffix that gate's generator emitted. A
    // section-shaped MEASUREMENT survives: if the suite appended a real tag too,
    // only the final, provenance-backed suffix is removed.
    const separated = separateResultSection(line, sectionNow())
    const recordedLine = separated.line
    // THE PARSE OF ONE LINE IS BOUNDED BY THE LINE (review finding, 28.08.2026,
    // round 20, which read the identity budget as arriving too late). It does
    // arrive after the parse, and the parse cannot run away: `handle` is reached
    // only for a line already within MAX_LINE_CHARS, so a summary carrying five
    // hundred small errors is bounded by 64 Ki of text, not by their number. The
    // identity budget bounds what is REMEMBERED across a whole run, which is the
    // quantity that grows without limit; the per-line budget is what bounds the
    // transient, and it is asked first.
    const parts = resultParts(recordedLine)
    // What this line would ADD, counted as IDENTITIES and not as parts (review
    // finding, 28.08.2026, round 14). A summary that prints the same red five
    // hundred times carries five hundred parts and exactly one new identity;
    // counting the parts made such a line exceed the ceiling and marked an
    // ordinary repeated-error run incomplete, which is a FALSE truncation — and
    // a false truncation blocks the render set, the very failure this point
    // exists to end.
    const fresh =
      parts === null
        ? (keptRaw.has(recordedLine) ? [] : [recordedLine])
        : [...new Set(parts.map((p) => p.id).filter((id) => !keptIds.has(id)))]
    // THE BUDGETS ARE DECIDED BEFORE ANYTHING IS REMEMBERED (review finding,
    // 28.08.2026, round 14). The varied-measurement map used to be filled
    // first, so a REFUSED line could fill it to the brim without a single line
    // being kept — and then a later, kept red found no room in it, so its
    // second, different reading was dropped as repetition with nothing marking
    // it, and a narrow charge could own that red on the one reading that
    // survived. Exactly the silent loss the mark exists to prevent.
    //
    // AND THEY ARE ASKED OF WHAT THE LINE WOULD ADD, NOT OF THE BUFFER BEFORE
    // IT. Testing "is the buffer full yet" and then adding every fresh identity
    // the line carried was no ceiling at all: ONE summary line could take the
    // buffer — and `record.reds` with it — arbitrarily far past the limit
    // without marking the run incomplete. A line is weighed WHOLE: kept only if
    // all of its fresh identities and its text fit, refused as one if they do
    // not. Refusing part-way is not on offer, because the record would then
    // hold reds it cannot account for; refusing whole is LOUD, which is the
    // contract — the record says how many lines it refused, `runVerdict`
    // answers `incomplete`, and the signed way out of render-verify-core.mjs
    // disposes of it.
    //
    // Only of a line that would be KEPT, though: one bringing nothing new is
    // dropped as repetition, and counting that would be a false truncation.
    if (
      fresh.length > 0 &&
      (keptIds.size + keptRaw.size + fresh.length > MAX_RED_IDENTITIES ||
        keptChars + recordedLine.length + separatorFor(state.lines.length) > MAX_CAPTURE_CHARS)
    ) {
      refuse()
      return
    }
    // A line that is kept, or dropped as pure repetition, still has its
    // measurement read: repetition is exactly where a second, DIFFERENT reading
    // of an already-kept red shows up.
    for (const part of parts ?? []) {
      const seen = firstSeenOfPart.get(part.id)
      // The map only ever learns identities that were KEPT, so it is bounded by
      // the ceiling itself; the size guard stays as a backstop.
      if (seen === undefined) {
        if (firstSeenOfPart.size < MAX_RED_IDENTITIES) firstSeenOfPart.set(part.id, part.seen)
      }
      // The SAME red printed with a DIFFERENT measurement. The record can hold
      // only one, so the difference is remembered as a fact about that red: a
      // narrow charge then refuses it instead of owning it on the single reading
      // that survived.
      else if (seen !== part.seen && state.variedKeys instanceof Set) state.variedKeys.add(part.id)
    }
    if (fresh.length === 0) return
    if (parts === null) keptRaw.add(recordedLine)
    else {
      for (const id of fresh) keptIds.add(id)
      if (separated.section && state.sectionByRed instanceof Map) {
        for (const id of fresh) state.sectionByRed.set(id, separated.section)
      }
    }
    keptChars += recordedLine.length + separatorFor(state.lines.length)
    state.lines.push(recordedLine)
  }
  /**
   * SCANNED, NOT SPLIT (review finding, 28.08.2026, round 16). Building
   * `(pending + chunk).split('\n')` materialised the WHOLE write and every line
   * in it before any budget was consulted, so one enormous write — or one write
   * carrying millions of short lines — exhausted the process before it could
   * produce the closable incomplete record this point is about. The chunk is now
   * walked newline by newline, and nothing beyond one line is ever held.
   *
   * AN OVERLONG LINE IS NEVER MATERIALISED AT ALL. Both probes — is this a
   * result line, is this a crash frame — are ANCHORED at the line's start, so a
   * bounded prefix answers them, and a line past MAX_LINE_CHARS is refused from
   * that prefix without the rest of it ever being copied.
   *
   * A LINE THAT NEVER ENDS IS NOT BUFFERED FOREVER either: the remainder is
   * capped at MAX_LINE_CHARS, and the line whose middle was cut is refused when
   * its newline finally arrives rather than parsed as if it had come whole. The
   * refusal is therefore the same however the process chunked its writes.
   */
  const take = (stream, isErr, chunk) => {
    let carry = pending.get(stream) ?? ''
    let from = 0
    for (;;) {
      const nl = chunk.indexOf('\n', from)
      if (nl === -1) break
      // True only for the line that carries the cut remainder: the flag is
      // cleared by the first line to complete after it.
      const damaged = overlong.delete(stream)
      const segment = nl - from
      if (damaged || carry.length + segment > MAX_LINE_CHARS) {
        // BOUNDED BY THE PROBE BUDGET, NOT BY THE CARRY (review finding,
        // 28.08.2026, round 17). A pending line already at MAX_LINE_CHARS,
        // completed by a later chunk, built a head of MAX_LINE_CHARS +
        // LINE_PROBE_CHARS — past the very cap the branch exists to enforce.
        // Both probes are anchored at the line's start, so the first
        // LINE_PROBE_CHARS answer them and nothing beyond is ever copied.
        const head =
          carry.length >= LINE_PROBE_CHARS
            ? carry.slice(0, LINE_PROBE_CHARS)
            : carry + chunk.slice(from, from + Math.min(segment, LINE_PROBE_CHARS - carry.length))
        // THE OVERLONG LINE CLEARS THE SUBSTITUTION MARK TOO (review finding,
        // 28.08.2026, whole-range pass 4). Only `handle` cleared it, and this
        // branch never reaches `handle` — so an incomplete character in an
        // overlong CHATTER line left the mark armed, and the next ordinary
        // result line was charged for a loss that was not its own. A false
        // truncation, which is the failure this point exists to end.
        substituted.delete(stream)
        if (isErr && CRASH_LINE.test(head)) state.crashed = true
        if (KEPT_LINE.test(head)) refuse()
        // AND AN OVERLONG STDERR LINE THE PROBE COULD NOT DECIDE IS A LOST LINE
        // (review findings, 28.08.2026, rounds 23, 24 and 29). `CRASH_LINE`'s
        // stack-frame alternative needs the trailing `:line:column`, which a
        // pathological path pushes past the probe — so a line that BEGINS like a
        // stack frame and is too long to keep can be neither confirmed a crash
        // nor ruled out, and it used to leave the run with no closure route at
        // all. It is recorded as what it is: a result the recording lost.
        //
        // Only that line, though (round 29, correcting round 24's wider reading).
        // A head that fully matches `CRASH_LINE` is DECIDED — the crash is
        // marked, whatever the exit code, and nothing about the accounting was
        // lost. And ordinary stderr chatter is decided too: it is neither a
        // result line nor a crash frame, so cutting it costs the accounting
        // nothing, and calling a green run incomplete over it would be the false
        // truncation this point exists to end.
        else if (isErr && CRASH_FRAME_START.test(head) && !CRASH_LINE.test(head)) refuse()
      } else {
        handle(isErr, carry + chunk.slice(from, nl), stream)
      }
      carry = ''
      from = nl + 1
    }
    if (from < chunk.length) {
      // NOT ONE CHARACTER PAST THE CAP (review finding, 28.08.2026, round 20).
      // The old reading copied `room + 1` and then trimmed, so the buffer really
      // did hold MAX_LINE_CHARS + 1 for an instant — past the budget this branch
      // exists to enforce. What is left of the chunk is already known from its
      // LENGTH, so the overflow is decided by arithmetic and nothing beyond the
      // cap is ever copied.
      const room = MAX_LINE_CHARS - carry.length
      const rest = chunk.length - from
      if (room > 0) carry += chunk.slice(from, from + Math.min(rest, room))
      if (rest > room) overlong.add(stream)
    }
    pending.set(stream, carry)
  }
  const isErrOf = new Map(streams)
  /**
   * A BYTE CHUNK IS DECODED IN BOUNDED WINDOWS (review finding, 28.08.2026,
   * round 18). `chunk.toString('utf8')` built the WHOLE write as a fresh string
   * before any budget was consulted, so one enormous Buffer could exhaust the
   * process without ever producing the closable incomplete record this point is
   * about — the same failure the line-by-line scan fixed for strings, through
   * the other door. A string chunk needs no such treatment: `take` walks it and
   * never copies beyond one line.
   *
   * The decoder is PER STREAM and kept, because a multi-byte character split
   * across two writes — or across two windows of one write — must reassemble.
   * Decoding each chunk on its own turned such a character into U+FFFD.
   */
  const decoders = new Map()
  /**
   * BYTES HELD BACK ARE RELEASED BEFORE A STRING OVERTAKES THEM (review finding,
   * 28.08.2026, round 20). A Buffer write ending mid-character leaves those
   * bytes in the decoder; a STRING write then went straight to `take`, so the
   * string completed the line WITHOUT the half character and the decoder's tail
   * arrived afterwards as text of its own — a stored red silently renamed, with
   * nothing marking the recording. Closing the decoder first puts the two back
   * in the order the process wrote them; the half character cannot be recovered
   * and is marked, exactly as it is at the flush.
   */
  const drainDecoder = (stream, isErr) => {
    const decoder = decoders.get(stream)
    if (!decoder) return
    decoders.delete(stream)
    const rest = decoder.end()
    if (!rest) return
    // AND THE SUBSTITUTION IS RECORDED AS THE LOSS IT IS — IF IT LANDS IN A
    // RESULT LINE (review findings, 28.08.2026, rounds 26 and 30). `end()`
    // returns text only when bytes were held back for a character that never
    // completed, and what it returns stands in their place, so a final `FAIL` or
    // `ERR:` could be stored under an identity the suite never printed while the
    // record read complete. Round 26 marked it outright, and round 30 measured
    // what that costs: a dangling byte in ordinary CHATTER then turned a sound
    // run into an incomplete recording, which is the false truncation this point
    // exists to end. So the substitution is REMEMBERED here and charged by
    // `handle`, which is where a line is known to be a result line at all.
    substituted.add(stream)
    take(stream, isErr, rest)
  }
  const decoderFor = (stream) => {
    let decoder = decoders.get(stream)
    if (!decoder) {
      decoder = new StringDecoder('utf8')
      decoders.set(stream, decoder)
    }
    return decoder
  }
  const feedBytes = (stream, isErr, view) => {
    // EVERY VIEW IS READ AS BYTES (review finding, 28.08.2026, round 19). A
    // `DataView` has no `subarray` and fell through to `toString`, which yields
    // "[object DataView]" — a whole write reduced to one meaningless line, past
    // every budget and without marking the run. And a view of wider elements
    // measures its `length` in ELEMENTS, so the window walked twice or four
    // times the bytes it advertises. One Uint8Array over the same memory answers
    // both: no copy, byte indices, and `byteLength` is the real size.
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
    const decoder = decoderFor(stream)
    for (let i = 0; i < bytes.byteLength; i += DECODE_WINDOW_BYTES) {
      const piece = decoder.write(bytes.subarray(i, Math.min(i + DECODE_WINDOW_BYTES, bytes.byteLength)))
      // A MALFORMED BYTE SEQUENCE IS NOT MARKED HERE, and the reason is measured
      // (review findings, 28.08.2026, rounds 27 and 28). `write()` substitutes
      // U+FFFD for bytes it cannot decode, so a result line arriving as bytes
      // could be stored under an identity the suite never printed — the same
      // silent rename the incomplete TAIL is marked for at `end()`. Round 27
      // marked it by counting substitutions against the EF BF BD the window
      // itself carried, and round 28 measured what that costs: a LEGITIMATE
      // U+FFFD split across two windows or two writes is emitted in the later
      // piece, whose bytes no longer carry the sequence, so the count reports a
      // substitution that never happened and the run is called incomplete for
      // nothing. A FALSE truncation blocks the render set, which is the failure
      // this whole point exists to end — so it is not made here. The remaining
      // rename is POINT 996, which owns deciding it where the decision can be
      // exact.
      if (piece) take(stream, isErr, piece)
    }
  }
  for (const [stream, isErr] of streams) {
    const original = stream.write.bind(stream)
    stream.write = (chunk, ...rest) => {
      try {
        // `ArrayBuffer.isView`, never `instanceof Uint8Array`: the tap runs in
        // whatever realm the suite brought, and a Buffer minted in another one
        // fails the instance test while being exactly the thing to decode. It
        // did fail, measured under the jsdom environment, and every split
        // character came out as U+FFFD.
        if (typeof chunk === 'string') {
          drainDecoder(stream, isErr)
          take(stream, isErr, chunk)
        } else if (ArrayBuffer.isView(chunk)) feedBytes(stream, isErr, chunk)
        else if (chunk != null) {
          drainDecoder(stream, isErr)
          take(stream, isErr, chunk.toString?.('utf8') ?? '')
        }
      } catch {
        /* never let the bookkeeping disturb the suite's own output */
      }
      return original(chunk, ...rest)
    }
  }
  /** The last line of a stream carries no newline when a process dies mid-write;
   *  flushing at exit is what makes that line readable at all. */
  return () => {
    // THE DECODER IS CLOSED FIRST (review finding, 28.08.2026, round 19). Bytes
    // held back for a character the last write cut in half live in the decoder,
    // not in `pending` — flushing the pending text without them dropped the tail
    // of the final line, which is exactly the line a dying process leaves.
    for (const [stream, decoder] of decoders) {
      const rest = decoder.end()
      if (!rest) continue
      // The same at the flush: a character the last write cut in half is a lost
      // RESULT — charged by `handle`, and only where the line is one (review
      // findings, 28.08.2026, rounds 26 and 30).
      substituted.add(stream)
      take(stream, isErrOf.get(stream) === true, rest)
    }
    decoders.clear()
    for (const stream of [...pending.keys()]) {
      if (!pending.get(stream)) continue
      // The appended newline turns the remainder into a whole line for `take`,
      // which then clears it.
      take(stream, isErrOf.get(stream) === true, '\n')
    }
  }
}

/**
 * THE TREE THAT WAS VERIFIED (point 595): the commit the suite ran against, and
 * whether anything was modified on top of it.
 *
 * WHY IT BELONGS IN THE RECORD. The ladder's final rung says the full proof runs
 * ONCE, on the exact merge candidate — `main` merged INTO the branch, the tree
 * that will land — and names "the recorded `git HEAD` of that run" as the
 * evidence that the verified tree IS the merged one. Until now the record named
 * backend, suite, exit code and screenshots, but not the code: two runs of one
 * suite on two different trees were indistinguishable in it, so the claim had
 * nothing behind it.
 *
 * EVIDENCE, NOT A GATE HERE. The recorder refuses nothing on these fields; the
 * guard reads `head` for ancestry and render-tree matching (coverageForHead),
 * and a reader can check the claim after the fact. A DIRTY tree is
 * recorded as such rather than being refused, because a dirty checkout is
 * ordinary while repairing — what must not happen is a dirty run passing as a
 * proof of the committed tree, and naming it is what prevents that.
 *
 * Read ONCE, when the suite arms, not at exit: a run that took twenty minutes
 * should name the tree it started on, and a `git` that is missing or slow must
 * never delay a suite's exit handler. Unreadable answers null — never a guess.
 */
function verifiedTree() {
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: CHECKOUT_DIR, encoding: 'utf8', windowsHide: true, timeout: 5000 })
    return r.status === 0 ? String(r.stdout ?? '').trim() : null
  }
  try {
    const head = git('rev-parse', 'HEAD')
    const status = git('status', '--porcelain')
    // The working tree itself: the ledger is repository-wide, so a branch run
    // from a linked worktree must stay distinguishable from a main run.
    const checkout = git('rev-parse', '--show-toplevel')
    return { head: head || null, dirty: status === null ? null : status.length > 0, checkout: checkout || null }
  } catch {
    return { head: null, dirty: null, checkout: null }
  }
}

/** Screenshot files written since the run started — the "it rendered" evidence. */
function screenshotsSince(startedAt) {
  const names = []
  try {
    for (const f of readdirSync(SCREENSHOT_DIR)) {
      if (!f.endsWith('.png')) continue
      try {
        if (statSync(join(SCREENSHOT_DIR, f)).mtimeMs >= startedAt) names.push(f)
      } catch {
        /* racing writer — skip this file */
      }
    }
  } catch {
    /* no screenshot dir — a non-screenshot suite */
  }
  return names
}

/** Arm the once-per-process exit recorder. Called from launchVerifyBrowser. */
export function armRunRecorder(backend) {
  try {
    if (armed) return
    armed = {
      backend,
      suite: basename(String(process.argv[1] ?? 'unknown'), '.mjs'),
      // The ONE section this run was narrowed to (point 566), read from the env
      // the runner sets rather than from the suite: a suite cannot forget to
      // declare its own partiality, and the flag is what makes runVerdict refuse
      // the record as coverage. Empty/unset means the suite ran whole.
      section: String(process.env[SECTION_ENV] ?? '').trim() || null,
      // The tree this run verified (point 595) — read here, at arming time.
      tree: verifiedTree(),
      // What the FIRST attempt of this suite failed on, when this run is a retry
      // (point 640). Empty means "not a retry" — the runner blanks the variable
      // for a first attempt, so a stale export cannot condemn an ordinary run.
      suspectOf: parseSuspectReds(process.env[RETRY_ENV]),
      startedAt: Date.now(),
      asserted: false,
      // The WebGPU feature level the run really came up at, filled in by
      // markBackendAsserted (point 505). null until then — and null it stays for the
      // WebGL 2 lane, where the question does not apply.
      featureLevel: null,
      // The run's own result lines and whether it died rather than reported
      // (point 550) — the raw material of the red accounting below.
      lines: [],
      // The keys whose measurement did NOT hold still within this run.
      variedKeys: new Set(),
      // The live gate's section for each retained red. Kept beside the text so
      // no durable reader ever has to infer provenance from a tag-shaped tail.
      sectionByRed: new Map(),
      // Result lines the recording refused — past a budget, overlong, with
      // substituted characters, or an undecidable crash frame — so a run with
      // any is recorded INCOMPLETE.
      droppedLines: 0,
      crashed: false,
      // Set only by the suite's own terminal reporter, never by stderr. This
      // separates a caught validation stack printed during a completed red run
      // from Node's uncaught-exception death path below.
      terminalVerdict: false,
      uncaught: false,
    }
    const flush = tapOutput(armed, undefined, resultSection)
    // THE REAL CRASH PATH (four-eyes finding F1). Node prints an uncaught
    // exception — an unhandled rejection at a top-level await included, i.e.
    // exactly a Playwright timeout in a suite that does not catch it — from C++
    // straight to fd 2, AFTER the exit handlers have run. It never passes
    // through the tapped process.stderr.write, so the stderr probe alone left
    // `crashed` false and a half-judged run accounted for. `uncaughtExceptionMonitor`
    // is the observe-only hook for exactly this: it fires before the process
    // dies and changes no behaviour (unlike an 'uncaughtException' or
    // 'unhandledRejection' listener, which would SUPPRESS the crash).
    process.on('uncaughtExceptionMonitor', () => {
      armed.crashed = true
      armed.uncaught = true
    })
    process.on('exit', (code) => {
      try {
        const shots = screenshotsSince(armed.startedAt)
        const exit = code ?? 0
        // A suite that consulted NO section gate ran WHOLE, whatever the
        // environment said — a stale exported VERIFY_SECTION, or a suite not
        // sectioned yet. The record still says partial, which errs toward
        // refusing coverage rather than granting it, but the mismatch is said
        // out loud so nobody hunts a suite that "only ran one section".
        if (armed.section && !sectionGateWasBuilt()) {
          console.log(
            `NOTE  ${armed.suite} consulted no section gate, so it ran WHOLE — but ${SECTION_ENV}=${armed.section} is set, so this run is recorded PARTIAL and proves no coverage. Unset it.`,
          )
        }
        // THE TAIL LINE IS READ WHATEVER THE EXIT CODE (review, 19.08.2026).
        // A stream's last line carries no newline when the process dies
        // mid-write; flushed here, before anything is judged, so the red
        // accounting below reads the complete capture — an unterminated last
        // `FAIL` is a red like any other.
        try {
          flush()
        } catch {
          /* never fail a suite over the bookkeeping */
        }
        // A green run has nothing to account for; a red one — and one that
        // crashed or lost output, whatever its exit — is charged HERE, at record time, against the ledger as it stood
        // when the run happened. A later ledger edit therefore cannot bless a
        // run after the fact — it takes a fresh run, which is the point.
        // PARSED FOR A RUN THAT LOST OUTPUT TOO, not only for a failing one
        // (review finding, 28.08.2026, round 25). A run that hit a budget and
        // still exited 0 has result lines in the buffer, and skipping the parse
        // threw them away before the record was written — so the reds it DID
        // capture could never be charged, filed or blocked on afterwards, which
        // is the half-recording this point forbids through the other door.
        //
        // An ordinary exit-0 run is untouched: it dropped nothing, so nothing in
        // it went unread, and reading its tolerated console lines as reds would
        // redden every run the suite itself passed.
        let reds = []
        if (exit !== 0 || armed.crashed || armed.droppedLines > 0) {
          try {
            // The keys the TAP saw print two different measurements — the buffer
            // keeps only the first, so a narrow charge must not own the red on
            // that one reading (review, 28.08.2026).
            reds = chargeReds(capturedReds(armed), {
              suite: armed.suite,
              backend: armed.backend,
              // The WebGPU feature level this run really came up at, so a charge
              // written for the compatibility lane cannot excuse the core
              // adapter the player runs (point 505 + review, 19.08.2026).
              featureLevel: armed.featureLevel,
            })
          } catch {
            /* unparseable output — no red is charged, so the run stays red */
          }
        }
        // A stack-shaped stderr line is only a crash CANDIDATE. Suites can and
        // do print WebGPU validation errors while continuing to their own
        // terminal report. Once that report exists, the backend was asserted
        // and the red set was recorded, the run reported a failure; it did not
        // die. An uncaught exception remains definitive even if the suite had
        // printed earlier verdicts.
        const reportedFailure =
          exit !== 0 && armed.terminalVerdict === true && armed.asserted === true && reds.length > 0
        const crashed = armed.uncaught === true || (armed.crashed === true && !reportedFailure)
        recordRun({
          backend: armed.backend,
          suite: armed.suite,
          // Named even when unreadable (null), so a record can never be mistaken
          // for one taken on a tree nobody wrote down.
          head: armed.tree.head,
          dirty: armed.tree.dirty,
          checkout: armed.tree.checkout,
          startedAt: armed.startedAt,
          at: Date.now(),
          exit,
          asserted: armed.asserted,
          featureLevel: armed.featureLevel,
          screenshotCount: shots.length,
          screenshots: shots.slice(0, 12),
          ...(armed.section ? { partial: true, section: armed.section } : {}),
          ...(armed.suspectOf.length ? { suspect: true, suspectOf: armed.suspectOf } : {}),
          // EVERY red the ceiling allowed (point 734): the capture keeps one
          // entry per DISTINCT red identity and the parser de-duplicates by key,
          // so this list is the run's red SET — never its chatter. A cap that
          // silently discarded observed reds is the half-recording the point
          // forbids; the ceiling below says so out loud instead.
          // EVERY RED A LOST RECORDING KEPT, whatever its exit code (review
          // finding, 28.08.2026, round 25). A budget-hit run that still exited 0
          // wrote only `truncated`/`droppedLines`, so once its lost part was
          // signed off the reds it DID capture were gone — unchargeable,
          // unfileable, blocking nothing. An ordinary exit-0 run reaches this
          // line with an empty list and is written exactly as before.
          //
          ...(reds.length > 0 ? { reds } : {}),
          // THE OBSERVATION IS INDEPENDENT OF THE EXIT CODE. A crash that
          // nevertheless exits 0 is still a crash, and this flag is what sends
          // it through the signed crash disposition instead of letting it
          // count as clean picture coverage. Non-zero runs keep their existing
          // explicit boolean; ordinary exit-0 runs keep omitting the field.
          ...(exit !== 0 || crashed
            ? {
                crashed,
                // Explicit on new non-zero records so readers need the legacy
                // inference only for records written before this field existed.
                terminalVerdict: armed.terminalVerdict === true,
                ...(armed.uncaught === true ? { crashSource: 'uncaught-exception' } : {}),
              }
            : {}),
          // A RUN THAT HIT A BUDGET IS AN INCOMPLETE RECORDING, and says how
          // much it refused — `runVerdict` then answers `incomplete`, and a
          // covering re-recording or the signed closure disposes of the lost
          // part.
          //
          // WHATEVER ITS EXIT CODE (review finding, 28.08.2026, round 17,
          // overturning the round-16 carve-out). Round 16 exempted an exit-0 run
          // on the argument that "the lines it refused were never evidence the
          // accounting reads", and that argument is measurably false: `refuse()`
          // is reached from a line matching `KEPT_LINE` — a suite's own `FAIL`,
          // an `ERR:`, a `console errors:` summary — or from an overlong stderr
          // line that may be a crash frame. Ordinary chatter never reaches a
          // budget, so an exit-0 run is marked incomplete only when it printed
          // result lines (tolerated console output included) or an undecidable
          // crash frame past the budgets. What the
          // carve-out really exempted was the opposite case — a process that
          // ended 0 while its output carried result lines nobody read — and
          // that run then counted as picture COVERAGE, which is the worst thing
          // an unread recording can be mistaken for.
          ...(armed.droppedLines > 0 ? { droppedLines: armed.droppedLines, truncated: true } : {}),
        })
      } catch {
        /* never fail a suite over the bookkeeping */
      }
    })
  } catch {
    /* fail-open: recording is evidence, not a gate */
  }
}

/** Called by assertBackend on success — the backend was CONFIRMED, not assumed, and at
 *  the feature level it names ('core' | 'compatibility' | null; point 505). The level is
 *  recorded rather than judged here: `coveringRun(runs, backend, since, {featureLevel})`
 *  is where a reader asks for the player's core path specifically. */
export function markBackendAsserted(featureLevel = null) {
  if (!armed) return
  armed.asserted = true
  armed.featureLevel = featureLevel === 'core' || featureLevel === 'compatibility' ? featureLevel : null
}
