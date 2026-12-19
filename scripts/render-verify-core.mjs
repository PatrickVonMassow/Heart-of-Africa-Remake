// Pure decision logic of the render-verify Stop-hook guard
// (render-verify-guard.mjs is the thin I/O wrapper). Kept side-effect-free so
// the Vitest layer can sweep every rule without git/fs
// (scripts/render-verify-core.test.mjs).
//
// The guard exists because on 22.07.2026 the point-210 sea-coast fix was called
// "done" after a WebGL2-only headless check while the user's real backend
// (WebGPU) still showed the stepped coast — the fix never touched the water
// shader's path. Standing rule (user, enforced not reminded): every
// GUI/rendering/shader change must be verified on BOTH renderer backends
// (`VERIFY_GL=webgpu` AND `VERIFY_GL=webgl`), judged by the rendered picture,
// before it is committed/ticked/called done — except a DOM-only src/ui/ change,
// which owes one backend (isBackendSensitivePath). This core decides, from committed
// render-path changes and the mechanically recorded verify runs, whether the
// turn may end. Fail-open is the WRAPPER's job; this core only decides on the
// inputs it is handed and must never throw on partial ones.
//
// A run covers a backend when it is CLEAN (exit 0) or ACCOUNTED FOR (point 550):
// every failing check and console error in it charged to an OPEN work-order
// point. The two are never conflated — see runVerdict.

import { createHash } from 'node:crypto'

import { RED_CHARGES } from './render-verify-charges.mjs'
import { isSectionName } from './section-tag-core.mjs'
import { scopeMandatoryDuty } from './mandatory-duty-core.mjs'

/** Both renderer backends the game ships; each needs a COVERING verify run —
 *  clean or accounted for (runVerdict) — unless the change is DOM-only. */
export const BACKENDS = ['webgpu', 'webgl']

/**
 * The WebGPU FEATURE LEVEL a run came up at (point 505) — 'core', 'compatibility', or
 * null when the question does not apply or cannot be answered.
 *
 * Why a third signal beside the backend: three.js always requests the `compatibility`
 * feature level and then decides by whether the device carries `core-features-and-limits`.
 * A core adapter runs the player's path; a COMPAT adapter runs three's compat branches
 * and loses MSAA, which the player never does. A lane on Dawn's OpenGLES backend reports
 * hardware-like adapter strings and draws a real picture at the compat level, so "WebGPU
 * plus a drawn pixel" no longer distinguishes the two — the same confusion class as a
 * software rasteriser reported as the GPU.
 *
 * `info` is what assertBackend reads off the running renderer:
 *   { isWebGPU, compatibilityMode, coreFeatures }
 * The device feature is authoritative; three's own `compatibilityMode` answers only where
 * the device could not be asked. Anything unreadable answers null, never 'core' — the
 * level is only ever claimed on evidence. Total: never throws on partial input.
 */
export function featureLevelOf(info) {
  if (!info || info.isWebGPU !== true) return null
  if (info.coreFeatures === true) return 'core'
  if (info.coreFeatures === false) return 'compatibility'
  return info.compatibilityMode === true ? 'compatibility' : null
}

/**
 * BROWSER-FREE SUITES THAT NO LONGER EXIST.
 *
 * This classification reads CHANGED PATHS, and a deletion is a change: when
 * point 1135 removed `red-ownership.mjs` and its entry from the live list in one
 * commit, the removal of a module that never opened a page began reading as a
 * render edit, and the guard demanded both-backend picture coverage for it —
 * measured on that point's own branch (cross-vendor review, 17.09.2026).
 *
 * Kept SEPARATE from the live list so the "lists no script that no longer
 * exists" check stays exactly as strict as it was: an entry here is a fact about
 * the past, and its presence is never evidence about the tree.
 */
export const DELETED_NON_RENDER_VERIFY = new Set([
  'red-ownership.mjs', // point 1135: the baseline-pass spawner; it never opened a page
])

/**
 * The scripts under scripts/verify/ that DRIVE NO BROWSER: the orchestrator,
 * the server plumbing, the pure decision cores and the Node-only checks. The
 * harness RUNS the suites, it does not draw, so a change here cannot move a
 * pixel and owes no picture — three such commits on 27.07.2026 each cost a real
 * suite run and a turn before this list existed (docs/picture-check-levers.md
 * §5).
 *
 * A DENYLIST, deliberately, not an allowlist: an unrecognised verify script
 * stays IN the render set, so a NEW browser suite is covered from its first
 * commit and only a new HELPER needs an entry here. render-verify-core.test.mjs
 * re-derives the membership from the directory (a file is in the render set iff
 * it imports playwright or the shared browser/boot helpers) and fails when this
 * list drifts from the files.
 */
export const NON_RENDER_VERIFY = new Set([
  '_server.mjs', // vite start/stop plumbing shared by the runner and the classifier
  'server-stamp.mjs', // which server a suite may photograph (point 574): refusal + checkout stamp; no browser
  'animalShare.mjs', // the animal-vs-water decision layer; enrichments.mjs feeds it pixels
  'backend-lane-core.mjs', // WHICH lanes exist and whether a renderer is software; the check drives the browser
  'baseline-classify-core.mjs',
  'baseline-classify.mjs',
  'benchmark-route.mjs', // phase attribution and verdict from the trace recorded by benchmark.mjs
  'carriedJar.mjs', // the carried-jar projection and pixel verdict; polish-villager-figures.mjs hands it its page
  'device-loss-core.mjs', // the device-loss FAIL rule _browser.mjs arms on every suite page; drives no browser itself
  'childMotionMetric.mjs', // the children's shuffle/rescue verdict over a recorded trace; the polish-* suites and the replay test record it
  'colliderProbe.mjs', // the collider geometry the suites read with; collision.mjs and the polish-* suites hand it their page
  'communicationAudio.mjs', // PCM analysis and WAV encoding; no browser
  'communicationCapture.mjs', // final-output tap; communication.mjs supplies the page
  'communicationDriver.mjs', // normal-input driver; communication.mjs supplies the page
  'communicationTimeline.mjs', // read-only hearing subscription; no browser
  'communicationRouteCore.mjs', // ordered river stations; pure geometry
  'cropLuma.mjs', // how a ground crop's pixels become one reading; the polish-* suites captures them
  'digSitePicture.mjs', // excavation composition and hold checks; the polish-* suites supplies the browser page
  'docs.mjs',
  'drumFrame.mjs', // the live drum capture window; the polish-* suites supplies the browser page
  'eavesColumn.mjs', // the head-clearance verdict over a recorded window; the polish-* suites records it
  'edgeBandReading.mjs', // crop measurements and failure details; the polish-* suites captures the frames
  'edgeBandSettle.mjs', // shot-window settle decisions with injected reads/gaps; the polish-* suites drives the browser
  'errandShutter.mjs', // the fill shot's line test over positions; polish-villagers.mjs reads them
  'garmentOverhead.mjs', // the overhead garment camera's geometry; polish-villager-figures.mjs places the camera
  'walkerShutter.mjs', // the walker frame predicates; polish-villager-figures.mjs evaluates them in its page
  'hop-owners.mjs', // polish-settlement's place-hop report lines; the suite reads the page
  'standOrder.mjs', // the stand-order moment over errand state; polish-villagers.mjs drives the page
  'rimSeam.mjs', // the river-rim band lines on the camera's forward line; polish-villagers.mjs projects them
  'fixedWaits.mjs',
  'footingSeries.mjs', // the slope-footing verdict; the polish-* suites hands it the samples
  'flickerSeries.mjs', // the moving-camera flicker verdict; polish-panorama hands it the frames
  'frameCanvas-core.mjs',
  'frameSubject-core.mjs',
  'gpu-backend-probe-core.mjs', // the host GPU verdict over a CDP/canvas reading; gpu-backend-probe.mjs does the driving
  'frameSubject.mjs', // the frame shutter's decision layer; the suites hand it their page
  'labelFusion.mjs', // the no-fusion bar over a sampled rect series; enrichments.mjs and the polish-* suites sample it
  'ladder-core.mjs', // WHETHER a full pass may start (point 1086); it decides, it draws nothing
  'ladder.mjs', // the ladder's git/ledger/source reads; it opens no page
  'launch-args-core.mjs', // the launcher's PLATFORM policy; _browser.mjs opens the browser
  'liveness.mjs', // main-thread liveness ATTRIBUTION; the suites do the driving
  'load-proof-core.mjs', // the two-kinds gate and lane-skip decision (point 642); _polish.mjs drives the page
  'machine-load-core.mjs',
  'machine-load.mjs',
  'red-ownership-core.mjs', // whether a red holds, read off the charge ledger; it draws nothing
  'report-archive-names.mjs', // the names the F6 archive checks print; report.mjs does the downloading
  'rowStaging.mjs', // when the villager-dress suite stands a row again; polish-villager-figures.mjs drives the page
  'run-all.mjs',
  'panorama-capture-verdict.mjs', // compass + leave-capture verdicts; polish-panorama hands it the pixels
  'sphinxSilhouette.mjs', // the field Sphinx's pixel verdicts; polish-panorama hands it the pixels
  'run-digest-core.mjs', // which of a run's OUTPUT lines the caller reads; it draws nothing
  'suite-log-core.mjs', // a suite's evidence-log path and failure echo (point 460); it draws nothing
  'run-logged-args.mjs', // pure CLI parsing and output-line caps for the logging wrapper
  'run-green-cache.mjs', // receipt lookup; starts no browser
  'large-run-wait.mjs', // process-table admission; starts no browser
  'run-logged.mjs', // the logging wrapper around run-all; it spawns the runner, it does not render
  'run-record.mjs', // the run's own bookkeeping file (point 592); it counts frames, it draws none
  'run-wait-core.mjs', // the poll budget and the receipt's shape; pure arithmetic over a run
  'run-wait.mjs', // AWAITS a run instead of polling it; it opens no page
  'sceneReady-core.mjs', // the scene-readiness verdict; frameSubject.mjs polls the page for it
  'sectionScope.mjs', // a TEXT audit of the suites' section blocks; it opens no page
  'sections.mjs', // WHICH block of a suite a --section run selects; the suite does the driving
  'settingsAnimalCall.mjs', // reads the live report after settings.mjs waits for a wildlife frame
  'settingsGroundDetail.mjs', // reads the ground crop from the frame supplied by settings.mjs
  'settingsSceneLuma.mjs', // the interface-free scene crop; settings.mjs supplies the frame
  'settingsPipelineState.mjs', // read-only program evidence at the TRAA shutter
  'snowMetric.mjs', // the snow-vs-sand pixel verdict; enrichments.mjs feeds it a crop
  'grassFireReading.mjs', // the burning-grass frame-131 pixel verdict; enrichments.mjs feeds it the fire crops
  'speechSampler.mjs', // analyser polling and coverage; voice.mjs owns the browser
  'spawnAssertion.mjs', // a TEXT audit of the test files' spawn assertions; it opens no page
  'stanceSlip.mjs', // the planted-foot verdict over a sample series; the polish-* suites records the samples
  'system-chrome.mjs', // WHERE the lane's browser is on this host; _browser.mjs opens it
  'tagFrameReading.mjs', // the tag frame's readability verdict; the polish-* suites takes the reading
  'textureLeak.mjs', // the texture-delta decision layer; settings.mjs runs it
  'tiers.mjs',
  'ttsCache.mjs',
  'verify-seed.mjs', // builds the seeded URL a suite opens; it never opens one itself
  'vite-reload-signal.mjs', // classifies a console error text; crossbrowser.mjs collects them
])

/**
 * Is this repo path part of the RENDER SET — code whose change can alter the
 * rendered picture on either backend? Covers the scene/render/HUD trees, the
 * renderer entry, TSL shader files, the WORLD-GEOMETRY sources that feed the
 * rendered terrain, and the browser verify suites' own screenshot/measurement
 * code (a suite change can mask a backend bug just as a shader change can cause
 * one). Paths are git-style; backslashes are tolerated.
 */
export function isRenderPath(path) {
  if (typeof path !== 'string' || path === '') return false
  const p = path.replace(/\\/g, '/')
  // A Vitest file is never a render path, wherever it lives: it runs in jsdom,
  // opens no browser and cannot move a pixel. The rule was first written for
  // the files beside the browser suites (below); the guard then demanded a
  // picture for a jsdom test added under src/ui/, which is the same pointless
  // errand one folder over — and an errand-sending guard is one you learn to
  // wave through.
  if (/\.test\.(ts|tsx|mjs|js)$/.test(p)) return false
  if (p.startsWith('src/render/') || p.startsWith('src/scenes/') || p.startsWith('src/ui/')) return true
  // World geometry IS the picture's first draft: the coast contour, the terrain
  // heightfield, the river courses and the landmark coordinates all reach the
  // frame through the renderer without ever mentioning it. The founding case of
  // the whole both-backend rule — the point-210 stepped coast, still stepped on
  // WebGPU after a WebGL2-only "done" — changed src/world/redSea.ts and nothing
  // else, and the guard as first written would not have demanded a picture for
  // it. Measured before widening (docs/picture-check-levers.md §5): the class
  // adds 18 of 1220 first-parent commits, of which 14 the corpus-derived
  // exception list would have missed — every one a visible-geometry change
  // (bicubic DEM sampling, the smoothed coast, levelled lake beds, the moved
  // Meroë field). No exception for the text-only module here: the whole
  // directory is one sentence, and lore.ts has never been touched alone.
  if (p.startsWith('src/world/')) return true
  if (p === 'src/App.tsx') return true // renderer setup / scene switch
  if (p.includes('.tsl.')) return true // TSL shader modules wherever they live
  const suite = p.match(/^scripts\/verify\/([^/]+\.mjs)$/)
  if (suite && !NON_RENDER_VERIFY.has(suite[1]) && !DELETED_NON_RENDER_VERIFY.has(suite[1])) return true
  return false
}

/** Is this red owned by an OPEN point, through its recorded charge or today's ledger? */
export function owned(red, suite, backend, featureLevel, openPoints, ledger = RED_CHARGES) {
  const open = pointSet(openPoints)
  // Reds that never reached the record cannot be owned by anything — in
  // either shape a record may carry the marker (kind, or the legacy key).
  if (isTruncationEntry(red)) return false
  const recorded = Number.isInteger(red?.point) ? red.point : null
  if (recorded !== null && open.has(recorded)) return true
  const now = chargeFor(red, { suite, backend, featureLevel, ledger })
  return !!now && open.has(now.point)
}

/**
 * WHICH WORK-ORDER POINTS MAY CARRY A CHARGE (point 550). Parsed from the whole
 * work order — TASKS.md plus docs/tasks-archive.md, handed in as one text — into
 * `{ number → 'open' | 'deferred' | 'done' }`.
 *
 * Only an OPEN point is chargeable. A ticked one is not: a red that outlives the
 * point that owned it is a red nobody is working on, which is precisely the
 * blanket exception this mechanism must not become. A DEFERRED point is not
 * chargeable either — deferred means nobody is working on it, so charging to it
 * would park a red indefinitely.
 *
 * `done` WINS over any other reading of the same number, whichever file it came
 * from: the split is guarded elsewhere, and if it ever breaks, the conservative
 * answer (this point is finished, its exceptions have expired) is the safe one.
 * Total: never throws on partial input.
 */
export function pointStatusesFrom(text) {
  const statuses = new Map()
  for (const line of String(text ?? '').split('\n')) {
    const m = /^- \[([ x*~])\] (\d+)\./.exec(line)
    if (!m) continue
    const point = Number(m[2])
    const status = m[1] === 'x' ? 'done' : /\bDEFERRED\b/.test(line) ? 'deferred' : 'open'
    if (statuses.get(point) === 'done') continue
    statuses.set(point, status)
  }
  return statuses
}

/** The chargeable (open, non-deferred) point numbers of a work-order text. */
export function chargeablePoints(text) {
  const out = []
  for (const [point, status] of pointStatusesFrom(text)) if (status === 'open') out.push(point)
  return out
}

/**
 * A LEDGER PATTERN TESTED STATELESSLY (review finding, 28.08.2026). A regex
 * carrying `g` or `y` keeps its `lastIndex` between calls, so the SAME entry
 * matched one red and missed the next, and a record's charge at record time
 * disagreed with the same record re-read afterwards — a silent alternation
 * between accounted for and blocking, decided by call order.
 *
 * The flag is stripped into a fresh regex rather than reset in place: the ledger
 * entry is shared data, and mutating a caller's object here would only move the
 * surprise. The shape test in render-verify-core.test.mjs refuses such a flag in
 * the shipped ledger as well, so this stays a backstop for a hand-passed one.
 *
 * AND A MALFORMED PATTERN MATCHES NOTHING (review finding, 28.08.2026). A
 * `test` function was too weak a shape test: a plain object like
 * `{ global: true, test() {} }` passed it, and the clone branch then built
 * `new RegExp(undefined, '')` — the EMPTY pattern, which matches EVERY name. A
 * broken entry did not charge nothing; it charged everything, which is the
 * exact opposite of the contract `chargeFor` states below.
 *
 * AND THE ENTRY'S OWN `test` IS NEVER CALLED (review finding, 28.08.2026,
 * round 13). Testing through the object the ledger handed in left the ANSWER in
 * that object's gift: anything carrying two strings and a function could return
 * true for every name, or alternate between calls, which is the same
 * call-order-dependent charge the `g`/`y` strip above exists to abolish —
 * reached by a different road. So the pattern is only ever a SOURCE of a regex,
 * never a matcher: a fresh `RegExp` is built from its two strings, minus the
 * stateful flags, and THAT does the testing. A real regex behaves exactly as
 * before (its `source`/`flags` rebuild it identically), a regex from another
 * realm — a worker, a vm context — still counts because nothing is asked of its
 * prototype, and a forged or stateful matcher can now influence only which
 * pattern is compiled, which is all a ledger entry was ever allowed to say.
 *
 * An EMPTY source is refused with it: a real `RegExp` never has one (`new
 * RegExp('').source` is `'(?:)'`), so `{ source: '', flags: '' }` is a
 * malformed entry wearing the match-everything pattern. Total: anything else
 * matches nothing.
 */
function usableRegex(pattern) {
  if (!pattern) return null
  if (typeof pattern.source !== 'string' || typeof pattern.flags !== 'string') return null
  if (pattern.source === '') return null
  try {
    return new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''))
  } catch {
    return null
  }
}

function patternHits(pattern, value) {
  const re = usableRegex(pattern)
  return re === null ? false : re.test(value)
}

/**
 * Was this red's measurement CUT by the record's bound? Records written from
 * this revision carry `detailCut` where length alone would mislead: `true` when
 * the bound cut, `false` for an uncut detail exactly at the bound, absent otherwise.
 * Older records carry nothing, and only one signal survives in them: a detail
 * that ends exactly ON the bound was longer than it, or ended there by
 * coincidence — the record cannot tell which, so it reads as cut.
 *
 * EXACTLY on the bound, never past it. A stored detail can be no longer than
 * the bound, so a longer one is not a record at all but the unbounded parse it
 * was read from — and that text was never cut. Reading it as cut would refuse
 * charges over material the reader can see in full.
 *
 * And the inference reaches ONLY records that predate the field. A writer since
 * this revision settles the ambiguous length itself: a detail that ends on the
 * bound carries `detailCut` either way, so a measurement that merely happened to
 * be 200 characters long is read as the whole measurement it is.
 *
 * Reading an uncut detail as cut costs the narrow charges that did not declare
 * themselves prefix readers (see `mayReadCutDetail`); the red then stays loudly
 * unaccounted and closes the three ordinary ways (fix it, charge it, file it).
 * Reading a cut one as whole is what lets one red's signature quietly excuse
 * another's, which is the one failure mode this table exists to prevent.
 */
export function wasDetailCut(red) {
  const hasOwnMark = red != null && Object.hasOwn(red, 'detailCut')
  if (hasOwnMark && red.detailCut === true) return true
  // ONLY A LITERAL `false` PROVES THE OTHER DIRECTION (cross-vendor review,
  // do-not-merge on ae9a500c). Treating any present value as
  // "not cut" let a malformed durable record — `detailCut: null` in a
  // hand-edited or half-written state file — walk past the length inference and
  // answer a signature belonging to a different red. A field nobody can read is
  // not evidence, so it falls back to the inference like a record that carries
  // none at all.
  // The boolean must also BELONG TO THE RECORD. Looking through its prototype
  // lets an inherited `false` overrule the conservative legacy inference: a
  // cut-at-the-bound record can then answer an end-anchored signature as if its
  // measurement were whole. Durable JSON records have own data properties;
  // anything inherited is not evidence written by the recorder.
  if (hasOwnMark && red.detailCut === false) return false
  return text(red?.detail).length === MAX_RED_DETAIL_LEN
}

/**
 * MAY THIS ENTRY'S SIGNATURE BE READ AGAINST A MEASUREMENT THE BOUND CUT?
 *
 * Only if the ENTRY SAYS SO. Three rounds went the other way — reading the
 * pattern, then reading its match, then asking the pattern whether it would
 * still match if the text went on — and every one of them was refused with a
 * counterexample, the last being `/^(?=A{200}$)|^A{200}.$/`, which asserts the
 * end in one alternative and swallows the probe character in the other
 * (cross-vendor review). The lesson is the one the section-tag
 * reader (section-tag-core.mjs) learned: recovering intent from TEXT
 * proves SYNTAX, not PROVENANCE. A regex cannot be interrogated about what its
 * author meant, and no finite probe closes a pattern written to defeat it.
 *
 * So the question moves to where the provenance is — the ledger entry, written
 * and reviewed by people who know which red they measured. An entry that reads
 * only the FRONT of a measurement says so with `detailReadsPrefix`, in the same
 * commit that states in its `why` how far the signature reaches and why the
 * tail cannot matter. Everything else is refused on a cut record, which is the
 * safe direction: a red loudly unaccounted closes the three ordinary ways,
 * while a signature that quietly excuses the wrong red is the one failure mode
 * this table exists to prevent.
 */
function mayReadCutDetail(charge) {
  return charge?.detailReadsPrefix === true
}

/**
 * The ledger entry that owns this red, or null. `red` is one entry of the run
 * record's `reds` — `{ name, key, kind }` plus the `detail` the record keeps
 * (point 734) as the recorder wrote it — and `suite` / `backend` are the run's
 * own, so a charge scoped to one lane cannot excuse the other. The same call
 * answers both readings: the recorder's, while the run is written, and
 * `owned()`'s, when a later ledger is asked whether it owns a red already on
 * disk. Total: a malformed entry matches nothing rather than throwing.
 */
export function chargeFor(red, options) {
  const { suite = '', backend = '', featureLevel = null, ledger = RED_CHARGES } = options ?? {}
  const name = text(red?.name)
  const detail = text(red?.detail)
  if (!name) return null
  // A truncation entry stands for lines NOBODY captured, in either record shape
  // — the `truncated` kind, or the legacy marker whose kind is 'check' under the
  // stable key. What was never read can be owned by nothing, however broad a
  // ledger regex is (round-5 hardening, 19.08.2026).
  if (isTruncationEntry(red)) return null
  for (const charge of Array.isArray(ledger) ? ledger : []) {
    try {
      if (!charge || !Number.isInteger(charge.point)) continue
      if (charge.suite && charge.suite !== suite) continue
      if (charge.backend && charge.backend !== backend) continue
      // A charge may scope to ONE WebGPU feature level (point 505): the
      // compatibility lane loses MSAA, so a red that is that lane's own fault
      // must not be excused on the core adapter the player runs. An entry that
      // names a level and a run that never recorded one do not match — an
      // unrecorded level is not evidence of the lane (review, 19.08.2026).
      if (charge.featureLevel && charge.featureLevel !== featureLevel) continue
      // A kind-scoped charge matches ONLY a red that CARRIES that kind. Every
      // red written since point 550 does; one that carries none is not evidence
      // of the kind the charge was scoped to, so it stays unmatched — the
      // strict direction. (`red?.kind && …` here let a kindless record slip
      // through a console charge — round-5 review, 19.08.2026.)
      if (charge.kind && red?.kind !== charge.kind) continue
      if (!patternHits(charge.match, name)) continue
      // Some checks have more than one red cause behind the same stable label.
      // Such a charge must name the measured signature in the detail instead
      // of swallowing every future failure of that check.
      //
      // AND A MEASUREMENT THAT VARIED WITHIN THE RUN CANNOT BE SIGNED FOR
      // (review finding, 28.08.2026). The record holds ONE entry per check key,
      // so a check that failed twice with two different measurements keeps only
      // the first. If a signature matched that one, the other observation —
      // which nothing owns — would vanish behind the charge. The recorder marks
      // such a red instead, and here the narrow charge simply refuses it: it
      // stays loudly uncharged and closes the three ordinary ways. A broad
      // `match` entry is unaffected, because it never claimed to read a
      // measurement in the first place.
      // The recorder has already separated its generated section tag while the
      // live gate supplied provenance. This reader sees only the durable
      // measurement. An old record has no section field and keeps its old detail
      // verbatim — including any tag-shaped tail — so it stays loudly uncharged
      // instead of being guessed into an owner.
      //
      // AND A SIGNATURE MAY NOT READ THE END OF A MEASUREMENT THE RECORD CUT
      // OFF (cross-vendor review, do-not-merge on 3e6ffd2). The
      // record keeps the first MAX_RED_DETAIL_LEN characters, and a `detailMatch`
      // anchored at both ends therefore matches `<cut>` out of `<cut><more>` —
      // satisfying a signature written for a DIFFERENT, genuinely shorter red,
      // whose whole measurement the longer one merely begins with. The trailing
      // anchor says "this is where the measurement ends" about text where
      // nothing ended. Same shape as the section tag and the same answer: the
      // reader does not guess, it refuses, and the red stays loudly uncharged.
      //
      // AND THE ENTRY DECIDES, NOT THE READER (cross-vendor review,
      // three refusals). An entry whose signature reads only the FRONT of the
      // measurement declares `detailReadsPrefix` and keeps charging; every other
      // one is refused here. Refusing ALL of them instead would withdraw the
      // point-698 crossing charge, whose own measurement runs past the bound in
      // every real record — so the declaration is what keeps a real, measured
      // charge alive without letting the reader guess on anybody's behalf.
      const measured = detail
      if (charge.detailMatch && red?.detailVaried === true) continue
      if (charge.detailMatch && !patternHits(charge.detailMatch, measured)) continue
      // A CUT MEASUREMENT ANSWERS ONLY AN ENTRY THAT DECLARED IT READS THE FRONT.
      if (charge.detailMatch && wasDetailCut(red) && !mayReadCutDetail(charge)) continue
      return charge
    } catch {
      /* a broken ledger entry charges nothing — the red stays unaccounted */
    }
  }
  return null
}

/**
 * MARK THE REDS WHOSE MEASUREMENT VARIED WITHIN ONE RUN (review finding,
 * 28.08.2026). The capture keeps ONE line per result identity — the first — so a
 * check that failed twice printing two different measurements reaches the
 * record as a single red carrying the first one. A `detailMatch` signature that
 * happened to match that first reading would then own the whole key, and the
 * second, unowned observation would be gone without anybody deciding anything.
 *
 * The collapse itself is deliberate and stays: it is what BOUNDS the capture at
 * all, since a per-frame error whose text carries a counter mints a new distinct
 * line every frame. So the capture keeps the first measurement AND the fact that
 * it was not the only one, and the narrow charge refuses such a red.
 *
 * `variedKeys` is what the TAP measured — the identities it saw print a second,
 * DIFFERENT line — because the buffer is bounded by identity and the second
 * reading no longer exists downstream. Entries are `<kind>:<key>`, the form the
 * tap writes. Total: unreadable input marks nothing.
 */
export function markVariedDetails(reds, variedKeys) {
  const varied = variedKeys instanceof Set ? variedKeys : new Set(Array.isArray(variedKeys) ? variedKeys : [])
  if (varied.size === 0) return Array.isArray(reds) ? reds : []
  return (Array.isArray(reds) ? reds : []).map((red) => {
    const kind = red?.kind === 'console' ? 'console' : 'check'
    return varied.has(`${kind}:${text(red?.key)}`) ? { ...red, detailVaried: true } : red
  })
}

/** Every red of a run, each with the point it is charged to (null: nothing owns
 *  it). Written into the run record at record time, so the record itself names
 *  what was charged and a later ledger edit cannot bless a run after the fact. */
export function chargeReds(reds, options) {
  const { suite = '', backend = '', featureLevel = null, ledger = RED_CHARGES } = options ?? {}
  return (Array.isArray(reds) ? reds : []).map((red) => {
    // THE RECORD IS WHAT IS CHARGED, AND THE RECORD KEEPS THE MEASUREMENT
    // (point 734). Both halves of that sentence answer the same defect.
    //
    // The record used to keep name/key/kind/point and DROP the detail, so a
    // `detailMatch` charge — the narrowest kind the ledger has — could only ever
    // fire at record time: re-read afterwards, `chargeFor` saw an empty detail
    // and refused, which made the retroactive reading `owned()` performs a
    // guaranteed miss for exactly the entries scoped most carefully (measured
    // 28.08.2026: all 17 recorded reds carried key/kind/name/point and no
    // detail). Keeping the detail is what lets a ledger entry written TODAY own
    // a red recorded YESTERDAY, which is the retroactivity this point promises.
    //
    // And the charge is evaluated against the STORED shape, not against the
    // parse it came from: name and detail are bounded here, so charging the
    // unbounded parse could stamp a point that the stored red can never
    // reproduce. What was matched is exactly what was kept.
    const stored = {
      name: text(red?.name).slice(0, MAX_RED_NAME_LEN),
      key: red?.key ?? '',
      kind: red?.kind === 'console' ? 'console' : 'check',
      point: null,
    }
    // Absent rather than empty: a red that printed no measurement adds no field,
    // so records of reds that never had one keep the shape they always had.
    const printed = text(red?.detail)
    const detail = printed.slice(0, MAX_RED_DETAIL_LEN)
    if (detail) stored.detail = detail
    // Provenance is optional for compatibility with every existing record. Only
    // a name the generator itself accepts is allowed into the durable shape.
    if (isSectionName(red?.section)) stored.section = red.section
    // WRITTEN HERE, WHERE THE CUT IS OBSERVED, because afterwards nothing but
    // the length is left to read — and the length is ambiguous at exactly one
    // place: a measurement that ends ON the bound looks the same whether the
    // bound took something or the text simply ended there. So the field is
    // written whenever it settles that question — `true` when the bound cut, and
    // `false` for the one uncut length that would otherwise be misread (see
    // `wasDetailCut`; cross-vendor review, do-not-merge on
    // b3e5200e, which named the false positive). Everywhere else it stays
    // absent, so an ordinary record keeps the shape it always had.
    if (printed.length > MAX_RED_DETAIL_LEN) stored.detailCut = true
    else if (printed.length === MAX_RED_DETAIL_LEN) stored.detailCut = false
    // Kept on the record, because the reading has to survive to the re-read:
    // otherwise `owned()` would charge afterwards exactly the red the recorder
    // refused to charge.
    if (red?.detailVaried === true) stored.detailVaried = true
    const charge = chargeFor(stored, { suite, backend, featureLevel, ledger })
    stored.point = charge ? charge.point : null
    return stored
  })
}

/**
 * THE ENV VAR THAT MARKS A RETRY (point 640). run-all.mjs sets it on the RETRY
 * child only, carrying what the FIRST attempt failed on; the recorder stamps the
 * record SUSPECT from it. Same principle as the section flag: the runner knows a
 * run is a retry, the suite cannot, and a suite must not be able to forget it.
 */
export const RETRY_ENV = 'VERIFY_RETRY_AFTER'

/** What the variable carries: the first attempt's failing reds as `<kind>\t<name>`
 *  lines (formatSuspectEnv), plus one truncated-kind line for any overflow. A retry that has no names to give (a crash, a wall-timeout
 *  kill) still says SOMETHING — the run is a retry either way, and an empty value
 *  would read as "not a retry". Bounded, because it travels in an environment. */
export const SUSPECT_UNNAMED = 'the first attempt failed without naming a check'
const MAX_SUSPECT_NAMES = 8
/** The kind of the entry that stands for the reds the marker could not carry.
 *  Deliberately outside the two kinds a charge may name, so nothing can own it:
 *  what was never carried cannot be charged, and must keep the run blocked. */
export const TRUNCATED_KIND = 'truncated'
const MAX_SUSPECT_NAME_LEN = 200
/** How much of a red's printed name and measurement the record keeps. The
 *  record is a durable file that every later judgment re-reads, so both are
 *  bounded — and a `detailMatch` signature therefore has to sit inside the
 *  first MAX_RED_DETAIL_LEN characters of the printed detail. That is not a
 *  hidden trap: `chargeReds` charges the TRUNCATED text, so a signature past
 *  the bound matches at record time no more than it does afterwards.
 *
 *  What the bound MAY NOT do is make a cut measurement look whole. A
 *  `detailMatch` anchored at both ends lets `<cut>` out of `<cut><more>`
 *  satisfy a signature written for a genuinely shorter red — a different red,
 *  quietly excused. A cut red is marked at the cut (`detailCut`) and refuses
 *  every narrow charge that has not declared `detailReadsPrefix`; see
 *  `wasDetailCut`. */
const MAX_RED_NAME_LEN = 200
const MAX_RED_DETAIL_LEN = 200

/** A value as text, or '' — `String(x)` itself throws on an object whose
 *  toString does, and these two must be total on whatever a suite printed. */
function text(value) {
  try {
    return String(value ?? '')
  } catch {
    return ''
  }
}

/** A value as a finite number, or null — `Number(x)` itself THROWS on a symbol,
 *  and every record here is read off disk. Total, and it keeps "unreadable"
 *  DISTINCT from 0: collapsing both to zero made two records with no timestamp
 *  read as the same run (review finding, 19.08.2026). */
function finite(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  // A NUMERIC STRING is readable; nothing else is. `Number()` turns null, ''
  // and false into 0, which made two records with NO timestamp read as the
  // same run and an `exit: null` read as a clean pass (review, 19.08.2026).
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** The same, with 0 where nothing is readable — for the places a missing number
 *  genuinely means none (a line count, an ordering key). */
function number(value) {
  return finite(value) ?? 0
}

/** A run's exit code, with 1 where none can be read. Unreadable means FAILED,
 *  never 0: a record whose exit cannot be parsed must not read as a clean pass. */
function exitOf(run) {
  return finite(run?.exit) ?? 1
}

/**
 * THE TIMESTAMP A RUN CAN BE NAMED BY, or null (point 734). One reading in one
 * place for NAMING a run (freshness asks when a run STARTED and reads
 * `startedAt` first — see sawCodeSince), because two naming readings
 * disagreeing is how a run stops being closable: the
 * signature route keyed on `at` alone while the re-recording route already fell
 * back to `startedAt`, so a record whose `at` is unreadable could be signed for —
 * the CLI even reported success — and the closure then matched nothing.
 *
 * Null stays null and is never folded to 0: a record with NO readable stamp
 * cannot be named at all, and pretending otherwise let one signature close a
 * different run (review, 19.08.2026).
 */
export function runStamp(run) {
  return finite(run?.at) ?? finite(run?.startedAt)
}

/** The same reading as a SORTABLE number: a record nobody dated ranks below
 *  every dated one rather than at the epoch, where it used to tie with them. */
function stampRank(run) {
  return runStamp(run) ?? -Infinity
}

/** A chargeable-point set built from whatever a caller handed in. `[...x]` THROWS
 *  on a truthy non-iterable, and this runs inside the gate's decision: an
 *  exception here reaches the wrapper, which fails OPEN and allows the turn the
 *  gate meant to stop. Total; an unreadable set charges nothing, which is the
 *  strict direction. */
function pointSet(openPoints) {
  try {
    if (Array.isArray(openPoints)) return new Set(openPoints)
    if (!openPoints) return new Set()
    return new Set([...openPoints])
  } catch {
    return new Set()
  }
}

/** A timestamp as an ISO string, or a plain readable fallback: `toISOString()`
 *  THROWS on a finite but out-of-range number, and it is called while BUILDING A
 *  BLOCK MESSAGE — a throw there costs the gate its verdict (the wrapper would
 *  fail open and allow the very turn it meant to stop). Total. */
function isoOf(at) {
  // A RUN WITH NO MEASURED STAMP IS SAID TO HAVE NONE (review finding,
  // 28.08.2026, round 13). `number(null)` is 0, so an undated record was
  // reported as `1970-01-01T00:00:00.000Z` — a time nobody ever measured,
  // stated in the same breath as the ones that were, and a reader who went
  // looking for that run's log found nothing at that hour. The CLI's `isoText`
  // has said `undated` since the sixth round; this is the same rule inside the
  // decision, where the block message is built.
  if (at === null || at === undefined || at === '') return 'undated'
  try {
    const iso = new Date(number(at)).toISOString()
    return iso
  } catch {
    return `t=${text(at)}`
  }
}

/**
 * Format the first attempt's reds for the env var: one per line, each written
 * `<kind>\t<name>`.
 *
 * The KIND travels with the name because the ledger charges by kind (a charge
 * written for a console error must not be answered by a failing check of the
 * same wording, nor the reverse) — a marker that carried names alone would hand
 * every red back as a `check` and charge it as one. Total: never throws.
 */
export function formatSuspectEnv(reds) {
  const all = (Array.isArray(reds) ? reds : [])
    .map((r) => ({ name: (text(r?.name) || text(r)).trim().slice(0, MAX_SUSPECT_NAME_LEN), kind: r?.kind }))
    .filter((r) => r.name)
  const list = all.slice(0, MAX_SUSPECT_NAMES).map((r) => `${r.kind === 'console' ? 'console' : 'check'}\t${r.name}`)
  // A first attempt with more reds than the marker can carry says SO, as one
  // more red — a truncation nobody is told about is a red that quietly stops
  // blocking once the eight that fitted are charged. Its KIND, below, is what
  // keeps any ledger entry from owning it: what is missing cannot be charged.
  if (all.length > MAX_SUSPECT_NAMES) {
    // Its own KIND, not a check: a truncation is not a red anybody can own, and
    // a ledger entry with a broad enough regex would otherwise charge it away
    // together with the eight that fitted.
    list.push(`${TRUNCATED_KIND}\t${all.length - MAX_SUSPECT_NAMES} further red(s) of the first attempt were NOT carried`)
  }
  return (list.length ? list : [`check\t${SUSPECT_UNNAMED}`]).join('\n')
}

/** Read it back as reds — `[{ name, kind }]`. `[]` means "this run is not a
 *  retry": an unset or blank value must never mark an ordinary run suspect (a
 *  stale export would else condemn every run in the shell). A line without a
 *  kind is a `check`, which is what an older marker wrote. Total. */
export function parseSuspectReds(value) {
  const out = []
  for (const line of text(value).split('\n')) {
    const [head, ...rest] = line.split('\t')
    const kind =
      rest.length && (head === 'console' || head === 'check' || head === TRUNCATED_KIND) ? head : 'check'
    const name = (rest.length ? rest.join('\t') : head).trim()
    if (!name) continue
    out.push({ name, kind })
    // One more than the marker carries: the "further red(s) … NOT carried" line
    // is itself one of them and must never be the entry dropped here.
    if (out.length >= MAX_SUSPECT_NAMES + 1) break
  }
  return out
}

/** What the FIRST attempt of a suspect run failed on, as reds. The record holds
 *  `{ name, kind }` entries; a record written by an older recorder holds bare
 *  names, which read as checks. Total. */
export function suspectRedsOf(run) {
  const list = Array.isArray(run?.suspectOf) ? run.suspectOf : []
  const out = []
  for (const entry of list) {
    const name = text(entry?.name) || text(entry)
    if (!name.trim()) continue
    const kind = entry?.kind === 'console' || entry?.kind === TRUNCATED_KIND ? entry.kind : 'check'
    out.push({ name: name.trim(), kind })
  }
  // One more than the marker carries: the last may be the "further red(s) … NOT
  // carried" entry, which is the one that must never be dropped.
  return out.slice(0, MAX_SUSPECT_NAMES + 1)
}

/**
 * DID THE CAPTURE CAP EAT THIS RUN'S REDS (point 734)? Two readings, because the
 * records outlive the field: the recorder now says `truncated: true` outright,
 * and a record written before it did carries the synthetic red under the stable
 * key `capture-truncated`. Either one means the same thing — the run printed
 * more result lines than the buffer holds, so what the record lists is a
 * FRAGMENT of its red set and not the set.
 *
 * Deliberately reads the run's OWN reds only. A SUSPECT run's `suspectOf` marker
 * can carry its own truncation note ("further red(s) … were NOT carried"), but
 * that is the retry marker running out of room — the first attempt has a full
 * record of its own, and mistaking the two would excuse a run whose reds ARE all
 * on file. Total: never throws on a malformed record.
 */
export function isIncompleteRecording(run) {
  if (!run || typeof run !== 'object') return false
  if (run.truncated === true) return true
  const reds = Array.isArray(run.reds) ? run.reds : []
  return reds.some(isTruncationEntry)
}

/** The name form the recorder gave that entry, and nothing else did. */
const TRUNCATION_NAME = /^\d+\s+further result line\(s\) exceeded the capture cap\b/

/**
 * The synthetic entry that STANDS FOR the lines the cap ate — not a red anybody
 * observed, and the one entry a sign-off closes.
 *
 * THE LEGACY KEY IS NOT ENOUGH ON ITS OWN (review finding, 28.08.2026).
 * `capture-truncated` is an identity the PARSER CAN REACH: `checkKey` lowercases
 * and collapses a printed check label, so a suite printing `FAIL  Capture
 * truncated` — or anything else keying to that text — would hand a genuinely
 * observed red the marker's identity. Such a red is dropped from the residual
 * and closed by an incomplete signature, i.e. laundered by the next
 * re-recording or sign-off. So the legacy key counts only together with the
 * marker's OWN name form, which the recorder wrote and a check label does not
 * have. The `truncated` KIND needs no such guard: it sits outside the two kinds
 * a record may store (`chargeReds` writes 'check' or 'console'), so nothing a
 * parse produces can carry it. Total.
 */
function isTruncationEntry(red) {
  if (red?.kind === TRUNCATED_KIND) return true
  return red?.key === 'capture-truncated' && TRUNCATION_NAME.test(text(red?.name))
}

/**
 * WHAT A LIFTED TRUNCATION LEAVES BEHIND — the run judged by ORDINARY semantics,
 * as if it had never truncated (review, 19.08.2026). Reading `r.reds` alone here
 * lost a whole class: a SUSPECT run that exited 0 usually carries no reds of its
 * own (the exception is below), because its real failure is the FIRST attempt's,
 * held in `suspectOf`. So a
 * truncated run that also passed on the retry dropped its first attempt's reds
 * the moment the truncation was lifted, and left the list silently.
 *
 * The synthetic truncation entry is removed — it stands for what nobody
 * recorded, which is exactly the part that was closed. The SUSPECT marker's own
 * overflow note is NOT that entry (it means the retry marker ran out of room,
 * and the first attempt has a full record of its own), so it survives here and
 * stays unowned, as it does in the ordinary path. Total.
 */
function residualOf(run) {
  const own = (Array.isArray(run?.reds) ? run.reds : []).filter((red) => !isTruncationEntry(red))
  if (run?.suspect === true && exitOf(run) === 0) {
    // A SUSPECT RECORD MAY STILL CARRY REDS OF ITS OWN (review finding,
    // 28.08.2026, round 17). The premise above — a run that exited 0 recorded
    // nothing — holds for an ORDINARY retry and fails for the one record that
    // reached CRASH_LINE while its process still ended 0: that record keeps
    // every red it printed before dying, and substituting the first attempt's
    // marker for them threw those observations away. Both are real, so both are
    // returned, the first attempt first and this record's own after it, with a
    // name already named not repeated.
    const first = suspectRedsOf(run)
    // BY IDENTITY, NOT BY NAME ALONE (review finding, 28.08.2026, round 18): a
    // check and a console error printing the same text are two observations, and
    // a name-only set discarded the second of them.
    const named = new Set(first.map(redKeyOf))
    return { status: 'suspect', reds: [...first, ...own.filter((red) => !named.has(redKeyOf(red)))] }
  }
  return { status: 'red', reds: own }
}

/** WHAT A LOST RECORDING IS CALLED, in one sentence with its measured count.
 *  Shared, because a crashed run that ALSO truncated must name the lost
 *  recording in the same words the incomplete class uses (review finding,
 *  28.08.2026, round 17) — a deferral that named the crash and the reds it got
 *  out, but not the lines nobody read, still understated what it waved. */
function incompleteSentence(run) {
  const dropped = droppedLinesOf(run)
  return (
    `the capture cap dropped ${dropped > 0 ? `${dropped} ` : ''}result line(s) — this run's reds ` +
    'were NOT all recorded, so nothing in it can be explained'
  )
}

/** How many result lines the cap swallowed, as the record knows it — the number
 *  the new field carries, or the one the old synthetic red states in its text.
 *  0 when the record carries neither or the count cannot be read. */
export function droppedLinesOf(run) {
  // `Number(x)` THROWS on a symbol, and these records come off disk and out of a
  // suite's exit handler — total means total (review finding, 19.08.2026).
  const n = number(run?.droppedLines)
  if (n > 0) return Math.trunc(n)
  const reds = Array.isArray(run?.reds) ? run.reds : []
  for (const red of reds) {
    if (!isTruncationEntry(red)) continue
    const m = /^(\d+)\s+further result line/.exec(text(red?.name))
    if (m) return Number(m[1])
  }
  return 0
}

/** A value as canonical JSON text — object keys sorted recursively, so the same
 *  record read twice off disk canonicalises identically whatever a writer's key
 *  order was. Non-JSON leaves (symbols, functions) read as null — as
 *  JSON.stringify does inside arrays; it would drop them as object properties,
 *  which this keeps as null. */
function canonicalText(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(canonicalText).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalText(value[k])}`).join(',')}}`
}

/**
 * THE IDENTITY A CLOSURE NAMES A RUN BY (point 734, round-5 review): a hash of
 * the record's WHOLE canonical content, as hex text. A stamp was not an identity
 * — the matcher keyed on `runStamp`, which falls back `at` → `startedAt`, so a
 * closure written for `{at: 100}` also closed a DIFFERENT run `{startedAt: 100}`
 * of the same suite, and two parallel runs sharing a millisecond were not
 * separable at all. Content is: the hash is taken over the record's whole
 * canonical text, so no field a writer controls can be changed without the
 * identity moving with it.
 *
 * WHY THE DIGEST IS CRYPTOGRAPHIC (review finding, 28.08.2026, round 13). The
 * first version reduced unbounded text to 64 bits of FNV — chosen to keep this
 * core arithmetic-only — and `signedClosureFor` treats identity equality as the
 * binding (beside suite, backend and written evidence) that closes a record. Two properties are therefore
 * load-bearing, and 64 non-cryptographic bits had neither: a collision must not
 * be reachable by accident (birthday reach ~2^32 records, which is a bound
 * nobody should have to argue about), and it must not be reachable on purpose —
 * FNV is trivially invertible, so a writer who controls any field of a record
 * can steer it onto another record's identity and have that one's signature
 * close it.
 *
 * SHA-256 truncated to 128 bits answers both by construction, and costs one
 * Node built-in import in a file that already imports three project modules and runs only
 * under Node (the Stop hook and Vitest; `scripts/verify/_browser.mjs` imports it
 * beside Playwright, never into a page). No stored closure predates this — the
 * identity moved before any was written to `.claude/render-verify-state.json` —
 * so nothing is invalidated by the change.
 *
 * WHAT THE IDENTITY STILL DOES NOT DO, unchanged: a signature never makes a run
 * cover a backend, and it never touches a red the run recorded. The decision and
 * its full residual are recorded at the signing site in render-verify-guard.mjs.
 *
 * Null for a non-record; never throws (the wrapper's fail-open depends on it).
 */
export function runIdentity(run) {
  if (!run || typeof run !== 'object') return null
  try {
    return createHash('sha256').update(canonicalText(run), 'utf8').digest('hex').slice(0, 32)
  } catch {
    return null
  }
}

/**
 * THE CLOSURE THAT AN INCOMPLETE RECORDING HAS AND A RED DOES NOT (point 734).
 * A red closes by its CAUSE — fixed, charged, or filed as a point (point 640) —
 * and all three need to know WHAT the red was. A truncated run cannot supply
 * that by construction, so those three routes are shut and the only exit left
 * was the hand-written `--defer`: the very waiver the charge ledger exists to
 * abolish. Most records that carry it are the ones written before the line cap
 * was removed — but the class is not legacy: a run past the recorder's stated
 * budgets (MAX_RED_IDENTITIES and the two character limits) is recorded
 * incomplete on purpose, which is the loud half of this point's final state and
 * needs exactly this way out.
 *
 * So the incompleteness gets its own closure, which is not a waiver, and the
 * limits are what make that true:
 *   - it is signed for ONE RECORD by its content identity (`run: runIdentity`),
 *     so a signature can neither close a second, different run that shares a
 *     stamp nor be pre-written for a future one;
 *   - it carries WRITTEN EVIDENCE, and a closure without any closes nothing;
 *   - it NEVER makes the run cover a backend: runVerdict still answers
 *     `incomplete`, so the backend still needs a real covering run;
 *   - and it closes ONLY THE PART NOBODY CAN KNOW. The reds the run DID record
 *     were really observed, so they keep blocking exactly as any other red and
 *     close by the three ways of point 640. That is the difference between this
 *     and the waiver it replaces (review finding, 19.08.2026): flooding a suite's
 *     output on purpose hides nothing, because every red that reached the record
 *     still stands.
 */
export function incompleteClosureFor(run, closures) {
  return signedClosureFor(run, closures)
}

/**
 * THE CLOSURE THAT A CRASHED RUN HAS AND A RED DOES NOT (point 734, sixth
 * round). A crash is the one verdict no ledger can ever reach: `runVerdict`
 * returns `charges: []` for it, deliberately — a run that died rather than
 * reported judged no picture, so THE CRASH ITSELF is nothing anyone can charge,
 * fix or file — which says nothing about the reds the run printed before it
 * died, and those close the three ordinary ways (see afterCrashClosure).
 * Point 640's three closings all need a red's identity, and a crash has none to
 * give; before this, a crashed run inside the window could only leave through
 * the hand `--defer`, which is the waiver this whole point exists to abolish.
 *
 * So the crash gets the SAME signed route the broken recording has, with the
 * same limits — one record by content identity, written evidence, never
 * coverage — and it stops at the SAME line: it closes the crash sentence, and
 * every red the run got out before it died stays standing, to be fixed, charged
 * or filed like any other observation (review finding, 28.08.2026, which
 * corrected the earlier "it closes the whole record"). The gate does not READ
 * those reds while the crash is open — only the crash sentence blocks, and no
 * charge may lift it — but not reading them is not erasing them. The signature
 * states exactly "we read the kept log; the run died; there is no report here
 * to judge", which is a disposition and not a pass: `runVerdict` still answers
 * `red` with the crash sentence, and the backend still needs a real covering
 * run.
 *
 * Kept as its own list (`crashClosures` beside `incompleteClosures`) rather
 * than one shared pool, so a signature written for the one class can never be
 * read as the other's — a crashed run that ALSO truncated stays refused by the
 * incomplete draft (a crash outranks the truncation, round-5 review) and is
 * signed as what it is: a crash.
 */
export function crashClosureFor(run, closures) {
  return signedClosureFor(run, closures)
}

/** Whether a raw `crashed: true` record really says the process died.
 *
 * Records written from this revision onward carry `terminalVerdict` explicitly
 * and mark Node's definitive uncaught-exception path with `crashSource`. Older
 * records predate both fields. For those only, the durable evidence already in
 * the record decides: a non-zero run that asserted its backend and recorded at
 * least one red reached its own failure report, so a stack-shaped validation
 * line on stderr does not turn it into a crash retroactively. Accepted legacy
 * residual: such a run could have printed that red and then died without an
 * uncaught-exception marker; old records cannot distinguish that sequence, and
 * the specified trade is to trust their durable reported-red evidence. */
export function isCrashedRun(run) {
  if (!run || typeof run !== 'object' || run.crashed !== true) return false
  if (run.crashSource === 'uncaught-exception') return true

  const hasTerminalField = Object.prototype.hasOwnProperty.call(run, 'terminalVerdict')
  const reported =
    exitOf(run) !== 0 &&
    run.asserted === true &&
    Array.isArray(run.reds) &&
    run.reds.length > 0 &&
    (run.terminalVerdict === true || !hasTerminalField)
  return !reported
}

/**
 * THE RECORD AS IT IS JUDGED ONCE ITS CRASH IS SIGNED OFF (review finding,
 * 28.08.2026). The signature closes the CRASH READING and nothing else, so what
 * the record positively holds — a lost recording, the reds it printed before it
 * died — is judged exactly as it would be in a run that never crashed. Without
 * this, a run that crashed AND truncated was stuck: the crash outranks the
 * truncation, so `openIncompleteRuns` (render-verify-guard.mjs) never offered it the `--incomplete`
 * route, and its lost lines could be reached by no signature at all.
 *
 * Returns the run itself where there is nothing to lift, so a caller may
 * compare by reference. The COPY is for judging only — never hand it to a
 * closure lookup, whose identity is the record's real content.
 */
export function afterCrashClosure(run, crashClosures) {
  if (!isCrashedRun(run)) return run
  return crashClosureFor(run, crashClosures) ? { ...run, crashed: false } : run
}

/** The shared binding rules of both signed closures. Total; null closes nothing. */
function signedClosureFor(run, closures) {
  if (!run || typeof run !== 'object') return null
  const id = runIdentity(run)
  if (id === null) return null
  for (const c of Array.isArray(closures) ? closures : []) {
    try {
      if (!c || c.backend !== run.backend || c.suite !== run.suite) continue
      // THE SIGNATURE BINDS BY CONTENT, never by a stamp: `runStamp` equality
      // let one closure hit both a run named by `at` and a different one named
      // only by `startedAt` (round-5 review, 19.08.2026). A closure that names
      // no identity closes nothing — the strict direction.
      if (typeof c.run !== 'string' || c.run === '' || c.run !== id) continue
      // The evidence IS the mechanism: an entry that carries none is a silent
      // waiver wearing a closure's shape, so it closes nothing.
      if (!text(c.evidence).trim()) continue
      return c
    } catch {
      /* a malformed closure closes nothing — the run keeps blocking */
    }
  }
  return null
}

/**
 * WHAT ONE RECORDED RUN IS WORTH (point 550). Six verdicts, and the difference
 * between the first two must stay visible everywhere it is reported:
 *
 *   clean     — exit 0: the suite reported no failure. (Reds a crashed exit-0
 *               run printed are judged apart, in unexplainedRuns.)
 *   accounted — the run failed, but EVERY red in it (failing check and console
 *               error alike) is charged to an OPEN work-order point named in the
 *               record. It proves the picture on that backend as far as this
 *               change is concerned, and it is never called a pass.
 *   red       — anything else: a red charged to nothing, a red charged to a point
 *               that is finished or deferred, a failure the run never reported
 *               (a crash may print no FAIL line for what killed it), or a run
 *               that ended in a crash.
 *   partial   — a `--section` run (point 566): one named block of the suite ran,
 *               so the record says nothing about the rest. Judged FIRST, before
 *               the exit code, because its exit code is exactly what must not
 *               clear the gate.
 *   incomplete— THE RECORDING LOST REDS (point 734): the run printed more
 *               result lines than the recorder keeps (its identity and length
 *               budgets), so its red list is a fragment and no reader can say
 *               what it found. Judged before the exit code, like partial, because
 *               an exit 0 whose result lines were dropped is exactly a pass nobody
 *               read. The LOST part has nothing to explain: it closes by a real
 *               re-recording or its own signed route (incompleteClosureFor), never
 *               by the three ways of point 640, which all need the red's identity;
 *               the reds the run DID record keep blocking like any other.
 *   suspect   — it PASSED ON THE RETRY (point 640): the first attempt of the same
 *               suite failed, and nothing about the second run explains why. "It
 *               worked the next time" is consistent with a fixed defect, a rare
 *               one, a timing race and an idle machine — it distinguishes none of
 *               them, so it proves nothing and covers nothing. Judged before the
 *               exit code for the same reason as partial: the exit 0 is exactly
 *               what must not clear the gate. The way OUT is a cause: fix it, or
 *               charge the red to the open point that owns it, or file it as one.
 *
 * A retry that failed AGAIN is not judged here — its own reds are, below: two
 * failures are evidence, and a red every one of whose checks a known open point
 * owns stays ACCOUNTED FOR whether it was a retry or not.
 *
 * `openPoints` is the chargeable set (chargeablePoints); omitted, NOTHING is
 * chargeable and only a clean run covers — the strict default, so a caller that
 * has not read the work order can never widen the gate by accident.
 */
export function runVerdict(run, options) {
  const { openPoints = null } = options ?? {}
  if (!run || typeof run !== 'object') {
    return { status: 'red', covers: false, charges: [], unaccounted: [] }
  }
  // A `--section` run (point 566) exercised ONE named block of the suite. It is
  // the repair loop's instrument, not evidence about the picture the rest of the
  // suite draws — so it never covers a backend, however clean it exited.
  if (run.partial === true) {
    const which = typeof run.section === 'string' && run.section ? `"${run.section}"` : 'one section'
    return {
      status: 'partial',
      covers: false,
      charges: [],
      unaccounted: [{ name: `the run covered only section ${which} of the suite (--section)`, point: null }],
    }
  }
  // A CRASH OUTRANKS EVERY OTHER READING. A run that died rather than reported
  // judged no picture, and nothing may explain it away — not a charge, not a
  // later green, and not the incomplete-recording sign-off either: judged BELOW
  // truncation, a crashed run that also flooded its output could be lifted by one
  // signature (review, 19.08.2026). Only `partial` still comes first, because a
  // --section probe is nobody's evidence in either direction.
  if (isCrashedRun(run)) {
    return {
      status: 'red',
      covers: false,
      charges: [],
      unaccounted: [{ name: 'the run ended in a crash, not in its own report', point: null }],
    }
  }
  // Judged before the exit code and before the reds, because BOTH are unreadable
  // here: the red list is a fragment of the run's red set, and an exit 0 that
  // dropped result lines is a pass nobody read.
  if (isIncompleteRecording(run)) {
    return {
      status: 'incomplete',
      covers: false,
      charges: [],
      unaccounted: [{ name: incompleteSentence(run), point: null }],
    }
  }
  if (run.suspect === true && exitOf(run) === 0) {
    const names = suspectRedsOf(run).map((r) => r.name)
    const which = names.length ? names.map((n) => `"${n}"`).join('; ') : SUSPECT_UNNAMED
    return {
      status: 'suspect',
      covers: false,
      charges: [],
      unaccounted: [
        {
          name: `it passed only on the RETRY — the first attempt failed on ${which}, and nothing here says why`,
          point: null,
        },
      ],
    }
  }
  if (exitOf(run) === 0) return { status: 'clean', covers: true, charges: [], unaccounted: [] }
  const reds = Array.isArray(run.reds) ? run.reds : []
  if (reds.length === 0) {
    return {
      status: 'red',
      covers: false,
      charges: [],
      unaccounted: [{ name: 'the run failed without reporting a single red', point: null }],
    }
  }
  const open = pointSet(openPoints)
  const charges = []
  const unaccounted = []
  for (const red of reds) {
    const name = text(red?.name) || '(unnamed red)'
    const point = Number.isInteger(red?.point) ? red.point : null
    if (point === null) unaccounted.push({ name, point: null })
    else if (!open.has(point)) unaccounted.push({ name, point })
    else charges.push({ name, point })
  }
  if (unaccounted.length > 0) return { status: 'red', covers: false, charges, unaccounted }
  return { status: 'accounted', covers: true, charges, unaccounted: [] }
}

/**
 * Can a change to this path render DIFFERENTLY on the two backends? Only such a
 * change needs the expensive dual-backend picture, and picture inspection is the
 * costliest thing this project does (user 26.07.2026).
 *
 * The exemption is deliberately NARROW: everything in the render set stays
 * dual-backend except the DOM. The HUD, the dialogs, the map and journal
 * overlays under src/ui/ are HTML — the browser draws them identically whichever
 * renderer holds the canvas, so a second run inspects the same pixels twice. A
 * change there still owes ONE covering run: it can break the picture, just not
 * per backend.
 *
 * Everything else stays dual, including the pure geometry/behaviour modules
 * under src/scenes/ and the world-geometry sources under src/world/. That is not
 * caution for its own sake — the flora jitter of point 175 (a per-instance
 * attribute racing its re-upload) and the texture-count dip of point 334 both
 * appeared on ONE backend from code that looks backend-neutral, and src/world/
 * carries the strongest witness of all: point 210's coast was cut in redSea.ts,
 * looked right on WebGL 2, and was still stepped on WebGPU. A file needs no
 * renderer API in it to render differently on the two backends. A cleverer rule
 * would have missed every one of them.
 */
export function isBackendSensitivePath(path) {
  if (!isRenderPath(path)) return false
  return !String(path).replace(/\\/g, '/').startsWith('src/ui/')
}

// The exemption's premise — that src/ui/ holds no 3-D code — is not asserted
// here but pinned by src/ui/domOnly.test.ts, which fails the moment a file
// there imports three.js. A path rule alone would have aged silently.
//
// KNOWN LIMIT (four-eyes review, 26.07.2026): a few HUD elements render
// backend-CONDITIONAL text — the WebGL2 fallback notice, the debug backend row,
// the benchmark's headline series. Their pixels do not differ per backend, but
// their CONTENT does, and a single run may satisfy this gate on the backend
// whose branch the change does not exercise. When a diff touches such a branch,
// run the backend it describes; the guard cannot tell branches apart.

/**
 * DID THIS RUN SEE THE CODE AS IT NOW STANDS? Judged on when it STARTED, not on
 * when it finished (four-eyes, 11.08.2026): a suite loads the page at its
 * beginning, so a run that began before the last edit and ended after it tested
 * the OLD code either way — counting it by its end would let it cover a fix it
 * never loaded, and let a pre-fix failure condemn one. `at` stands in for a
 * record that carries no start. Total.
 */
function sawCodeSince(run, since) {
  const from = Number.isFinite(since) ? since : 0
  // No edit time known (or none at all): the freshness question does not apply,
  // and the guard's fail-open posture says accept rather than invent a window.
  if (from <= 0) return true
  const when = finite(run?.startedAt) ?? finite(run?.at)
  return when !== null && when >= from
}

/**
 * The most recent COVERING run of `backend` — or null. Covering means clean
 * (exit 0) or, with `openPoints` handed in, ACCOUNTED FOR: every red charged to
 * an open point (runVerdict). A crashed/unexplained failure proves nothing about
 * the picture. Fresh means the run saw the code as it now stands: judged by its
 * START against `since` (sawCodeSince), or, where `matchesTree` is supplied, by
 * whether its recorded tree matches.
 *
 * `featureLevel` narrows the query to runs recorded AT that level (point 505): asked for
 * 'core', a compat run — and a record from before the level was written at all — counts
 * for nothing, because an unrecorded level is not evidence of the player's path. Omitted,
 * the query is level-agnostic and the answer is exactly what it always was; the guard
 * itself asks that way, so a compat lane still proves the WebGPU picture rather than
 * blocking every render change on a host that has no core adapter.
 *
 * Only a run that CONFIRMED its backend (`asserted: true`) covers: a run that
 * exited 0 without reaching assertBackend carries no backend signal.
 */
export function coveringRun(runs, backend, since, options) {
  const { featureLevel = null, openPoints = null, matchesTree = null } = options ?? {}
  if (!Array.isArray(runs)) return null
  let best = null
  for (const r of runs) {
    if (!r || r.backend !== backend) continue
    if (!runVerdict(r, { openPoints }).covers) continue
    // A run that never reached assertBackend confirmed neither its backend nor
    // its feature level, so its exit code alone proves nothing (point 510).
    if (r.asserted !== true) continue
    if (featureLevel && r.featureLevel !== featureLevel) continue
    if (matchesTree ? !matchesTree(r) : !sawCodeSince(r, since)) continue
    // RANKED BY THE STAMP A RUN CAN BE NAMED BY (review finding, 28.08.2026,
    // round 14). `number(r.at)` is 0 for a record dated only by `startedAt`, so
    // such a run lost to every older one and the gate read the wrong "latest".
    if (!best || stampRank(r) > stampRank(best)) best = r
  }
  return best
}

/**
 * EVERY RUN THAT FAILED AND WAS NEVER EXPLAINED (point 640) — in the window, or
 * older and not yet shown gone — an unaccounted red, or a pass that only came on
 * the retry.
 *
 * This is what stops the fourth closing. Refusing the retry's own record was
 * only half of it: the gate reads the most recent COVERING run, so running the
 * same code again until it comes up green cleared it just as well — which is
 * the very argument the point forbids. A red therefore stays in force until
 * something explains it: a fix (a render edit after the red, then the red's own
 * suite covering on its backend — see WHAT COUNTS AS FIXED), a CHARGE to the open point that owns it, a point of its own, or
 * the loud deferral valve.
 *
 * PARTIAL (`--section`) runs are excluded in BOTH directions: they are not
 * evidence about the picture, so they neither cover a backend nor condemn one.
 * That is also what lets the throttle probe reproduce a red eight times over
 * without blocking anybody's turn.
 *
 * WHAT COUNTS AS FIXED, and what does not (four-eyes, 11.08.2026). Route (1) is
 * not "an edit happened": it is the red's OWN suite, on its OWN backend, coming
 * up covering on code that postdates it. An unrelated edit plus a green run of
 * another suite therefore proves nothing, and neither does a green run with no
 * edit at all — with nothing newer than the red, no run can resolve it.
 *
 * KNOWN LIMIT, stated rather than hidden: a fix confined OUTSIDE the render set
 * moves no window, so route (1) cannot be demonstrated for it; that fix names
 * itself in `--defer "<the cause, and where it was fixed>"`, which signs for the
 * red rather than closing it. And a deliberate no-op render edit followed by a
 * green run of the reddened suite will still release it — an evader can always
 * do that, as they can always `--defer`; the rule is aimed at the honest "it
 * passed three times since".
 *
 * THE CHARGE IS READ AS IT STANDS NOW, not as it stood when the run was recorded
 * (four-eyes finding, 11.08.2026). The recorder stamps the charge at record time
 * so no later ledger edit can BLESS a finished run, and that stays: a run still
 * only COVERS on what it was charged then. But "is this red still an open
 * question?" is the opposite question — charging it, or filing the point that
 * owns it and charging it there, IS closing way (2) and way (3), and a rule that
 * could only be satisfied by editing a render file would have left those two
 * routes nominal.
 *
 * COVERING IS READ AS IT WAS RECORDED — ONE RULE, EVERY CALLER (review finding,
 * 28.08.2026). The two readings above are different QUESTIONS, not two moods of
 * the same one, and each has exactly one answer here:
 *   - `owned()` — "does an open point own this red?" — reads today's ledger,
 *     and it is the only reading that does.
 *   - `runVerdict(...).covers` — "did this run verify the picture?" — reads the
 *     charge the record carries and NOTHING else. `coveringRun` never handed it
 *     a ledger; `shownGone` and `reRecorded` did, and the argument was silently
 *     dead, so the mechanism read as if a ledger edit could make a past run
 *     cover a backend. It cannot, and now it does not say it can.
 * The consequence is stated rather than hidden: a run whose reds only became
 * owned AFTER it was recorded neither covers a backend nor retakes a lost
 * reading — but its reds stop blocking through `owned()`, which is the route
 * point 640 gives them. Coverage is a claim about pixels somebody looked at,
 * and no edit to a ledger file makes anybody look.
 *
 * Total: never throws on partial input.
 */
export function unexplainedRuns(runs, since, options) {
  const { openPoints = null, ledger = RED_CHARGES, incompleteClosures = null, crashClosures = null } = options ?? {}
  const from = Number.isFinite(since) ? since : 0
  const all = Array.isArray(runs) ? runs : []
  /**
   * Was this red DEMONSTRATED GONE? Only its own suite on its own backend can
   * say so, and only on code that came after it: a covering run of that pair
   * which started after the last render edit, where that edit itself came after
   * the red. The edit alone used to be enough — so an unrelated render change
   * plus a green run of ANY suite dropped the red, which is the fourth closing
   * wearing a fix's clothes (four-eyes, 11.08.2026). Repetition still proves
   * nothing: with no edit after the red, `from` cannot postdate it and no run
   * can resolve it.
   */
  const shownGone = (r) => {
    const when = finite(r?.startedAt) ?? finite(r?.at)
    if (when === null || from <= when) return false
    // A red of a retired suite can no longer be re-run under its own name: it
    // is shown gone once EVERY suite that took over its checks covers.
    const successors = Object.hasOwn(RETIRED_SUITE_SUCCESSORS, r?.suite) ? RETIRED_SUITE_SUCCESSORS[r.suite] : null
    if (successors) return successors.every((suite) => coveredAfterFix({ ...r, suite }))
    return coveredAfterFix(r)
  }
  const coveredAfterFix = (r) =>
    all.some(
      (later) =>
        later &&
        later.partial !== true &&
        later.backend === r.backend &&
        later.suite === r.suite &&
        sawCodeSince(later, from) &&
        // NO LEDGER HERE, DELIBERATELY — see COVERING IS READ AS IT WAS
        // RECORDED above. This asks whether a run VERIFIED the picture, and
        // that is not a claim a text edit may create.
        runVerdict(later, { openPoints }).covers,
    )
  /**
   * WAS THE LOST MEASUREMENT TAKEN AGAIN (point 734)? A covering run of the SAME
   * suite on the SAME backend, later than this one and on code since the last
   * render edit. Deliberately NOT the rule for a red — a red is an observation
   * and no later green un-observes it — but the LOST part of a truncated
   * recording observed nothing to keep: it is a reading that was lost, and a
   * reading is redone (the reds it did record are judged apart).
   */
  const reRecorded = (r) => {
    // WITHOUT A READABLE TIMESTAMP, NOTHING CAN BE SHOWN TO BE LATER. Folding an
    // unreadable `at` to 0 let any dated covering run "re-record" an undated
    // truncation (review, 19.08.2026).
    const when = runStamp(r)
    if (when === null) return false
    return all.some((later) => {
      if (!later || later === r || later.partial === true) return false
      if (later.backend !== r.backend || later.suite !== r.suite) return false
      const laterAt = runStamp(later)
      if (laterAt === null || laterAt <= when) return false
      // NO LEDGER HERE EITHER, for the same reason: the lost reading is retaken
      // by a run that COVERED, not by one a later ledger edit would now excuse.
      return sawCodeSince(later, from) && runVerdict(later, { openPoints }).covers
    })
  }
  const open = pointSet(openPoints)
  const out = []
  for (const r of Array.isArray(runs) ? runs : []) {
    if (!r || typeof r !== 'object') continue
    // THE STAMP STAYS MISSING WHERE IT WAS NEVER MEASURED (review finding,
    // 28.08.2026, round 13). Folding it to 0 made every undated record claim
    // 1970 in the block message, and — worse — made all the undated records of
    // one suite and backend EQUAL, so the lookup below picked whichever came
    // first and could report another run's residual as this one's.
    const at = runStamp(r)
    // The identity is what a reader of this list matches an entry back to its
    // record by. It is the record's whole content, so two entries are the same
    // entry only when the runs really are the same run.
    const id = runIdentity(r)

    // A red is carried until its own suite is shown covering (clean or
    // accounted for) on newer code. Runs
    // that saw the current code are judged directly; older ones only leave the
    // list once that demonstration exists.
    if (!sawCodeSince(r, from) && shownGone(r)) continue
    // THE EFFECTIVE READING. A signed crash stops being the crash sentence and
    // becomes whatever the record still holds — an incomplete recording, its
    // own reds, or nothing.
    const effective = afterCrashClosure(r, crashClosures)
    const signedCrash = effective !== r
    const verdict = runVerdict(effective, { openPoints })
    const blocking =
      verdict.status === 'red' || verdict.status === 'suspect' || verdict.status === 'incomplete'
    // A SIGNED CRASH IS JUDGED BY ITS RESIDUAL, NEVER BY THE EXIT CODE (review
    // finding, 28.08.2026). `runVerdict` answers `clean` on exit 0 BEFORE it
    // looks at the reds — right for an ordinary run, and an erasure here: a
    // record that reached CRASH_LINE while its process still ended 0 keeps
    // every red it printed, and taking the clean-exit branch dropped the whole
    // record, which is exactly what the crash-residual rule exists to prevent.
    // So the post-crash reading asks the residual DIRECTLY instead of borrowing
    // that precedence. The clean-exit branch keeps its own job untouched: an
    // unsigned run, and a signed one with nothing left in it, still leave here.
    const postCrash = blocking || !signedCrash ? null : residualOf(effective)
    if (!blocking && (postCrash === null || postCrash.reds.length === 0)) continue
    const suite = typeof r.suite === 'string' && r.suite ? r.suite : 'unknown'
    const backend = typeof r.backend === 'string' ? r.backend : 'unknown'
    // The WebGPU feature level this run really came up at, so a charge scoped to
    // the compatibility lane cannot excuse the core adapter the player runs.
    const level = r.featureLevel === 'core' || r.featureLevel === 'compatibility' ? r.featureLevel : null
    // A CRASHED RUN IS ITS OWN CLASS TOO (point 734, sixth round), judged here
    // in runVerdict's own precedence — above the truncation, below the partial
    // probe. Reported apart from the reds, because calling it an "unexplained
    // red" sends the reader hunting a defect the run never reported; and lifted
    // by exactly ONE thing, the signed crash closure. Not by the ledger (a
    // crash carries no charge at any time), not by a later green of the same
    // suite (the recorded rounds pinned that a crash inside the window is not
    // talked away by the runs that followed it — the way out is the explicit,
    // evidenced signature or the deferral, never silence).
    if (isCrashedRun(r) && !signedCrash) {
      // THE CRASH SENTENCE BLOCKS; THE REDS PRINTED BEFORE THE CRASH ARE CARRIED
      // BESIDE IT (review finding, 28.08.2026). `unaccounted` stays the crash
      // alone — it is the one thing the reader is told to dispose of, and naming
      // a check there would send them hunting the defect the crash paragraph
      // forbids. But `reds` is what a DEFERRAL enumerates as its waved-through
      // cost, and reading only the crash sentence there understated that cost by
      // every check the suite had already printed FAIL for before it died. Those
      // observations are real, they leave with the deferral, and a bypass whose
      // cost is invisible is one nobody weighs. Read through `residualOf` so the
      // synthetic truncation marker — which stands for what nobody recorded — is
      // not quoted as a red anybody could act on.
      //
      // AND THE LOST RECORDING BESIDE THEM, where the run truncated as well
      // (review finding, 28.08.2026, round 17): `residualOf` strips the
      // truncation marker, so without this the deferral named the crash and the
      // reds the run got out, and said nothing about the lines nobody read.
      // A NAMELESS RED IS STILL A RED (review finding, 28.08.2026, round 22).
      // Dropping the entries whose name is empty took them out of the count as
      // well, so a deferral over a crashed run understated what it waved by
      // exactly the reds nobody could name — and the ordinary path has called
      // such a red "(unnamed red)" all along.
      const printedBeforeCrash = residualOf(r).reds.map((red) => ({
        ...red,
        name: text(red?.name) || '(unnamed red)',
      }))
      // AND THEY ARE REPORTED UNFILTERED BY THE LEDGER, deliberately (review
      // finding, 28.08.2026, rounds 19 and 22, which read the missing `owned`
      // filter as an inconsistency with the two paths beside it). A charge is
      // exactly what a crashed run cannot carry — `runVerdict` answers
      // `charges: []` for it at any time — so a red printed before the crash has
      // no owner while the crash stands, and a deferral that carried it away
      // really did carry an unowned red away. Filtering here would report it as
      // accounted for by a charge that never applied. Once the crash is SIGNED
      // the ledger reaches those reds again, and the residual path below filters
      // them there.
      //
      // ROUND 22 SHARPENED THE OBJECTION — the same red is filtered as owned
      // once the crash is signed, so the two readings disagree. They do, and the
      // difference is the SIGNATURE, which is the whole mechanism: a deferral
      // does not sign anything. It carries the record past the gate with its
      // crash still open, and while that crash is open no charge reaches any red
      // in it. Saying otherwise would make the deferral cheaper on paper than it
      // is in fact, which is the one thing this list exists to prevent.
      //
      // The two CLASS sentences speak about this record; the reds speak for
      // themselves. So the sentences are keyed per record and the reds are not.
      const crashClass = [
        ...verdict.unaccounted.map((u) => ({ name: u.name, kind: 'crashed' })),
        ...(isIncompleteRecording(r) ? [{ name: incompleteSentence(r), kind: TRUNCATED_KIND }] : []),
      ]
      out.push({
        backend,
        suite,
        at,
        id,
        status: 'crashed',
        unaccounted: verdict.unaccounted,
        reds: [...crashClass, ...printedBeforeCrash].map((x) => text(x?.name)),
        redKeys: [
          ...crashClass.map((x) => recordKeyOf(x, id)),
          ...printedBeforeCrash.map(redKeyOf),
        ],
      })
      continue
    }
    // SIGNED — AND THE SIGNATURE CLOSES THE CRASH, NEVER A RED THE RUN GOT OUT
    // BEFORE IT DIED, AND NEVER A RECORDING THAT WAS ALSO LOST (review
    // findings, 28.08.2026). The closure used to drop the WHOLE record on the
    // argument that a crashed run's reds "have never blocked on their own".
    // True of the mechanism, and the wrong conclusion: a check the suite printed
    // FAIL for was really observed, and point 640 gives that observation three
    // closings, none of which is "the process died afterwards". So the record
    // falls through to the ordinary branches below and is judged as any run
    // would be — with ONE thing subtracted, right here: a signed crash that
    // recorded no red AND lost no output is closed. "It failed without
    // reporting a single red" is only the crash restated, and the crash is
    // exactly what was signed for; leaving it in would have made the signature
    // unable to close anything. A crash that ALSO truncated is not that case,
    // however empty its red list: it lost lines, which is a second thing to
    // dispose of, and the `isIncompleteRecording` guard below keeps it owing
    // the second signature.
    if (signedCrash && !isIncompleteRecording(r) && residualOf(r).reds.length === 0) continue
    // AN INCOMPLETE RECORDING IS ITS OWN CLASS (point 734), reported apart from
    // the reds so the guard can name it as what it is. Two things lift it, and
    // NEITHER is the ledger — a charge needs the red's identity, and the lost
    // part has none to give:
    if (verdict.status === 'incomplete') {
      // TWO ROUTES LIFT THE TRUNCATION, AND NEITHER LIFTS A RED.
      //
      // (1) A REAL RE-RECORDING: a COVERING run of the same suite on the same
      // backend, later than this one and on code since the last render edit.
      // That is not the fourth closing point 640 forbids, and the difference is
      // the whole reason this class exists — a RED is an observation no later
      // green un-observes, while a truncation is a MEASUREMENT THAT WAS LOST,
      // and a lost measurement is answered by taking it again. Without this the
      // advertised "re-run the suite" remedy did nothing inside the current
      // window, which left the signature as the only exit (review, 19.08.2026).
      //
      // (2) The SIGNED CLOSURE, for a recording that cannot be redone.
      //
      // Both stop at the SAME line: they close what nobody could record, never
      // what the run did record. Letting the re-run skip the accounting below
      // would have laundered every red in the truncated run — the same hole the
      // signature had, through the other door (review, 19.08.2026).
      const lifted = reRecorded(r) || incompleteClosureFor(r, incompleteClosures)
      if (!lifted) {
        // THE REDS THE RUN DID RECORD ARE NAMED BESIDE THE LOST ONES (review
        // finding, 28.08.2026, round 17) — the same line the crash branch above
        // holds. `unaccounted` stays the one sentence a reader must dispose of,
        // because the lost part is what blocks and nothing in the record can
        // explain it. But a DEFERRAL waves the whole record through, and
        // reporting only that sentence hid every red the run really printed and
        // nobody owns. Charged ones stay out: a red an open point already owns
        // was never part of the bypass.
        const stillOpen = residualOf(r).reds.filter((red) => !owned(red, suite, backend, level, open, ledger))
        // The lost-recording sentence speaks about THIS record — two truncated
        // records of the same suite print it identically and each owes its own
        // disposition — so it is keyed per record; the reds it kept are not.
        const lost = verdict.unaccounted.map((u) => ({ name: u.name, kind: TRUNCATED_KIND }))
        out.push({
          backend,
          suite,
          at,
          id,
          status: 'incomplete',
          droppedLines: droppedLinesOf(r),
          unaccounted: verdict.unaccounted,
          reds: [...lost, ...stillOpen].map((x) => text(x?.name)),
          redKeys: [...lost.map((x) => recordKeyOf(x, id)), ...stillOpen.map(redKeyOf)],
        })
        continue
      }
      // LIFTED — but only the unknowable part. What the run DID record was
      // really observed, so it is judged here exactly like any other red:
      // charged reds are accounted for, an unowned one keeps blocking and closes
      // the three ordinary ways. This is what stops either route being a waiver:
      // a flood cannot bury a red that reached the file. And the residual is read
      // by the run's OWN class — a truncated run that also passed on the RETRY
      // keeps its first attempt's reds, which reading `r.reds` had thrown away.
      const residual = residualOf(r)
      const unowned = residual.reds.filter((red) => !owned(red, suite, backend, level, open, ledger))
      if (unowned.length === 0) continue
      out.push({
        backend,
        suite,
        at,
        id,
        status: residual.status,
        unaccounted: unowned.map((red) => ({
          name: text(red?.name) || '(unnamed red)',
          point: Number.isInteger(red?.point) ? red.point : null,
        })),
        // A NAMELESS RED KEEPS ITS PLACE HERE TOO (review finding, 28.08.2026,
        // round 23): dropping it took it out of the deferral's count, and the
        // rest of the gate has called such a red "(unnamed red)" all along.
        reds: unowned.map((red) => text(red?.name) || '(unnamed red)'),
        redKeys: unowned.map(redKeyOf),
      })
      continue
    }
    // Red and suspect runs reach this point, and so does a signed crash's
    // residual (postCrash); an open crash took its own branch above, where the
    // ledger can never touch it.
    let unowned = null
    // The post-crash residual where there is one — the reds the record still
    // holds, read by the run's own class — and otherwise the verdict's own.
    // A SUSPECT RECORD IS READ THROUGH `residualOf` TOO (review finding,
    // 28.08.2026, round 17): it returns the first attempt's reds AND any this
    // record kept of its own, which is the same list for an ordinary retry and
    // the whole difference for one that reached CRASH_LINE while exiting 0.
    const observed = postCrash
      ? postCrash.reds
      : verdict.status === 'suspect'
        ? residualOf(r).reds
        : Array.isArray(r.reds)
          ? r.reds
          : []
    if (observed.length > 0) {
      // Only the reds NOBODY owns are still open. Counting the whole run's
      // reds would report a charged one as waved through beside its
      // unexplained neighbour.
      unowned = observed.filter((red) => !owned(red, suite, backend, level, open, ledger))
      if (unowned.length === 0) continue
    }
    // The individual reds, NOT the one sentence runVerdict writes about them: a
    // suspect run's whole first attempt is summarised into a single unaccounted
    // entry, and a caller counting those would report two reds as one.
    // (A non-null postCrash with no reds left the loop above, so it needs no
    // branch here.)
    const open_ = unowned ?? (verdict.status === 'suspect' ? residualOf(r).reds : verdict.unaccounted)
    // EVERY ENTRY, NAMED OR NOT (review finding, 28.08.2026, round 23). The
    // filter dropped the unnamed ones outright, so a run carrying a named and an
    // unnamed red reported one waved cost instead of two — and several unnamed
    // ones collapsed into the single fallback below.
    const names = open_.map((x) => text(x?.name) || '(unnamed red)')
    // What is REPORTED is what is still open — never the verdict's own list,
    // which still holds the reds a charge has since taken over: quoting one of
    // those as the blocker would name the wrong red and count one too many.
    const stillOpen = open_
      .map((x) => ({ name: text(x?.name) || '(unnamed red)', point: Number.isInteger(x?.point) ? x.point : null }))
    out.push({
      backend,
      suite,
      at,
      id,
      // The residual's own class where the crash was signed off: `clean` is a
      // reading of the exit code, never of what the record still holds.
      status: postCrash ? postCrash.status : verdict.status,
      unaccounted: stillOpen.length > 0 ? stillOpen : verdict.unaccounted,
      reds: names.length > 0 ? names : ['(unnamed red)'],
      redKeys: names.length > 0 ? open_.map(redKeyOf) : [redKeyOf({ name: '(unnamed red)' })],
    })
  }
  // Undated records sort LAST rather than to the epoch: they cannot be placed
  // among the measured ones, and pretending they are the oldest put them at the
  // head of every message.
  return out.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity))
}

/** THE KEY ONE RED IS COUNTED BY when a deferral says what it waved (review
 *  finding, 28.08.2026, round 17). The name alone collapsed two different reds
 *  that happen to print the same text — a failing check and a console error of
 *  that name are two observations, and counting them as one understates the
 *  bypass. The kind is part of the identity wherever the record carries one. */
function redKeyOf(red) {
  const kind = text(red?.kind) || 'red'
  // THE STORED KEY IS PART OF THE IDENTITY (review finding, 28.08.2026, round
  // 20) — with the parser's own derivation standing in where a record carries
  // none, because a retry marker names its first attempt without one. Deriving
  // it rather than leaving it blank is what keeps the retry pair collapsing to
  // ONE red: the first attempt's stored key and the marker's derived key are the
  // same string, so the pair is still one failure and not two.
  const key = text(red?.key) || derivedRedKey(text(red?.name))
  // AND THE DETAIL IS DELIBERATELY OUT OF IT (review finding, 28.08.2026, round
  // 21, which read its absence as collapsing two different failures into one).
  // Within ONE record a kind+key appears exactly once — the tap keeps one line
  // per identity and marks a second, different reading with `detailVaried` — so
  // there is nothing to collapse there. ACROSS records, the same check failing
  // twice with two measurements is one failure the list names once, and that is
  // the very collapse the retry pair needs: the marker naming a first attempt
  // carries no detail at all, so a detail in the key would report every real
  // retry as two waved reds instead of one.
  return `${kind}|${key}|${text(red?.name)}`
}

/** `checkKey`'s derivation, kept HERE rather than imported (round 20). This
 *  module may not reach into `scripts/verify/`: the guard harness copies the
 *  top-level scripts alone, because copying that directory would pull in the
 *  browser suites — so an import there makes every guard unspawnable. The two
 *  are held together by a Vitest case that asks both. */
export function derivedRedKey(name) {
  return String(name).replace(/\s+/g, ' ').trim().toLowerCase().replace(/\d+(?:[.,]\d+)?/g, '#')
}

/** The key for a sentence that speaks about ONE RECORD rather than about a red —
 *  the crash sentence, the lost-recording sentence (review finding, 28.08.2026,
 *  round 18). Two crashed records of the same suite print the identical
 *  sentence, and each is its own thing to dispose of, so each is counted: the
 *  record's identity is part of the key. A RED is deliberately keyed WITHOUT it,
 *  because a real retry leaves two records of the one failure and counting both
 *  would report one red as two. */
function recordKeyOf(entry, id) {
  return `${redKeyOf(entry)}|record ${id}`
}

/** The most recent run of `backend` since `since`, covering or not — what the
 *  block message reads to say WHY the last attempt did not count. */
export function latestRun(runs, backend, since) {
  if (!Array.isArray(runs)) return null
  let best = null
  for (const r of runs) {
    if (!r || r.backend !== backend) continue
    // The same freshness reading the rest of the file uses: a run that BEGAN
    // before the edit tested the old code, so quoting its red as "why the last
    // attempt did not count" would point at the wrong code.
    if (!sawCodeSince(r, since)) continue
    if (!best || stampRank(r) > stampRank(best)) best = r
  }
  return best
}

/**
 * The verified baseline sha for `branch` (feature-branch workflow): the
 * per-branch `clearedHeads[branch]` entry when one exists, else the legacy
 * scalar `clearedHead` — which may sit on ANOTHER branch after a `git switch`;
 * the wrapper diffs from `git merge-base(baseline, HEAD)` so a cross-branch
 * scalar can never produce a reversed diff that re-arms the gate on a mere
 * branch switch. Null when the state holds no baseline at all (the wrapper
 * then bootstraps at the current HEAD). Total: never throws.
 */
export function baselineFor(state, branch) {
  try {
    const map = state && state.clearedHeads
    if (map && typeof map === 'object' && branch && typeof map[branch] === 'string' && map[branch]) {
      return map[branch]
    }
    const legacy = state && state.clearedHead
    return typeof legacy === 'string' && legacy ? legacy : null
  } catch {
    return null
  }
}

/**
 * A concrete suite name for the block message.
 *
 * The old rule was "whatever ran last, else `enrichments`", which ignored the
 * change entirely and ratcheted: one `enrichments` run made the project's most
 * expensive suite (37 frames, 60,687 reviewing tokens, 951 s) the standing
 * suggestion for every later, unrelated change. Point 361 measured that price
 * and replayed the cheaper candidates against the historical picture-caught
 * bugs; a GENERAL path→suite map was rejected there — the flora jitter and the
 * invisible season both turn on src/scenes/travel/TravelScene.tsx, whose frames
 * live in `world` AND `enrichments` AND `polish`, so a map that routes it
 * correctly routes it everywhere and saves nothing (docs/picture-check-levers.md
 * §3.4).
 *
 * The one narrowing that survived the replay is the DOM-only class. When EVERY
 * changed render path is under src/ui/, the change is HTML — the class this
 * file already trusts enough to drop the second backend (isBackendSensitivePath)
 * and that src/ui/domOnly.test.ts keeps free of three.js. `flow` covers the HUD
 * and the end-to-end flow in 8 frames: 10,672 tokens and 140 s, i.e. 5.7× the
 * tokens and 6.8× the wall clock off that class. No corpus row contradicts it —
 * none of the eight historical picture-caught bugs replayed there
 * (docs/picture-check-levers.md) is a src/ui/-only change.
 *
 * Anything else keeps the old behaviour exactly.
 */
/** Suite names old records still carry that no longer run: `polish` was split by
 *  theme in point 1129. Kept local — the isolated guard harness cannot import
 *  scripts/verify/. */
const RETIRED_SUITE_SUCCESSORS = {
  polish: ['polish-panorama', 'polish-speech', 'polish-settlement', 'polish-children', 'polish-villagers', 'polish-villager-figures'],
}
const RETIRED_SUITES = Object.keys(RETIRED_SUITE_SUCCESSORS)

export function suggestSuite(runs, changedRenderPaths) {
  if (
    Array.isArray(changedRenderPaths) &&
    changedRenderPaths.length > 0 &&
    changedRenderPaths.every((p) => isRenderPath(p) && !isBackendSensitivePath(p))
  ) {
    return 'flow'
  }
  if (Array.isArray(runs)) {
    for (let i = runs.length - 1; i >= 0; i--) {
      const s = runs[i] && runs[i].suite
      if (typeof s === 'string' && s !== '' && s !== 'unknown' && !RETIRED_SUITES.includes(s)) return s
    }
  }
  return 'enrichments'
}

/** The block-message paragraph that names incomplete recordings AS such — used
 *  by BOTH branches of evaluate() (point 734, round-5 finding 3): with backend
 *  coverage still missing, the message read only each backend's LATEST run, so
 *  an older unclosed incomplete recording plus a later genuine red reported as
 *  the red alone and the broken recording stayed invisible until the red was
 *  fixed — one blocker wearing the other's message. */
function incompleteRecordingParagraph(incomplete) {
  const named = incomplete
    .slice(0, 3)
    .map(
      (u) =>
        `${u.backend}/${u.suite} @${isoOf(u.at)}` +
        (u.droppedLines > 0 ? ` (${u.droppedLines} line(s) dropped)` : ''),
    )
    .join(' | ')
  return (
    `INCOMPLETE RECORDING — NOT AN UNEXPLAINED RED: ${incomplete.length} recorded run(s) printed more ` +
    `result lines than the capture buffer holds — ${named}${incomplete.length > 3 ? ', …' : ''}. Do NOT ` +
    'hunt a defect in them: what they list is a FRAGMENT of their red set, so the three closings of ' +
    'point 640 cannot apply — all three need the red\'s identity, and the lost part has none. RE-RUN the ' +
    'suite to get a real recording; where that is impossible, sign the recording off as broken: ' +
    'node scripts/render-verify-guard.mjs --incomplete "<backend>/<suite>" --evidence "<why it cannot ' +
    'be re-recorded>". That closure signs off the LOST PART of the recording — never the picture, and ' +
    'never a red the run did record, which keeps blocking until it is fixed, charged or filed. The ' +
    'backend still needs a covering run, and a signed-off recording is never counted as a green.'
  )
}

/** The block-message paragraph that names crashed runs AS crashes (point 734,
 *  sixth round): the gate used to report one as an unexplained red, which sends
 *  the reader hunting a defect the run never reported — a crashed run judged no
 *  picture, the crash itself holds nothing to explain (the reds printed before
 *  it are judged as reds), and its way out is its own. */
function crashedRunParagraph(crashed) {
  const named = crashed
    .slice(0, 3)
    .map((u) => `${u.backend}/${u.suite} @${isoOf(u.at)}`)
    .join(' | ')
  return (
    `CRASHED RUN — NOT AN UNEXPLAINED RED, AND NEVER A JUDGED PICTURE: ${crashed.length} recorded ` +
    `run(s) died rather than reported — ${named}${crashed.length > 3 ? ', …' : ''}. Do NOT hunt a ` +
    'defect in them and do NOT charge them: the crash itself carries no red anybody can own, so the ' +
    'three closings of point 640 cannot reach it. RE-RUN the suite for a real judgment of the ' +
    'picture — but the re-run does NOT remove this record: a crash is an observed failure, and no ' +
    'later green un-observes it, exactly as with a red. THIS RECORD leaves the list two ways: its ' +
    'CAUSE is named and fixed (the render edit moves the window past it and its own suite then comes ' +
    'up covering), or you READ the kept log (local/verify-logs/, point 460) and sign the record off ' +
    'as unreadable: node scripts/render-verify-guard.mjs --crashed "<backend>/<suite>" --evidence ' +
    '"<what the log shows>". That signature closes the CRASH, never the picture and never a red the ' +
    'run printed before it died — the run still covers no backend, and a signed-off crash is never ' +
    'a pass.'
  )
}

const ALLOW = { decision: 'allow' }

/**
 * A pending picture check is real work: it runs a browser suite, and may run an
 * eight-attempt throttle probe. Once the context boundary is committed this
 * session may not begin either. Keep the original block as the successor's
 * debt, but turn it into the same explicit handoff used by the other mandatory
 * Stop duties.
 */
function scopeRenderVerification(block, { fence = null, sessionId = '' } = {}) {
  const scoped = scopeMandatoryDuty({
    owed: block?.decision === 'block',
    fence,
    guardId: 'render-verify-guard',
    sessionId,
    duty: 'the pending render verification and any diagnostic reruns it requires',
  })
  return scoped.deferred
    ? { decision: 'defer', deferred: true, reason: scoped.message, debt: block }
    : block
}

/** How many waved-through reds one deferral record keeps. A bound, because the
 *  state file is read on every turn — never a silent one: the count that goes
 *  with it is the real number. */
const MAX_WAVED = 20

/**
 * Decide whether the turn may end. Inputs (all optional — missing data errs
 * fail-open, matching the wrapper's contract):
 *   head               current git HEAD
 *   clearedHead        HEAD of the last cleared state — verified on the backends
 *                      the change owed (one for DOM-only), deferred, or reached
 *                      with no render change
 *   changedRenderPaths render-set paths in the clearedHead..HEAD diff
 *   latestChangeAt     max mtime (ms) of those files — without `matchesTree`, a
 *                      run that started before it cannot have seen the final code
 *   runs               recorded verify runs (render-verify-recorder.mjs)
 *   matchesTree        optional (run) => boolean: freshness by recorded tree
 *   deferral           { head, reason, at } — the loud escape valve, current HEAD only
 *   openPoints         the chargeable work-order points (chargeablePoints); without
 *                      them only a clean exit-0 run covers (point 550)
 *   ledger, incompleteClosures, crashClosures   what unexplainedRuns reads
 *   fence, sessionId   the context fence that may hand the duty on
 *
 * Returns { decision:'allow', clear?, deferred?, accounted?, waved?, wavedCount? },
 * { decision:'block', reason }, or { decision:'defer', deferred, reason, debt }
 * when the fence hands a block on. `clear` tells the wrapper to advance the
 * verified baseline to `head`; `accounted` lists the runs that covered a backend
 * on ACCOUNTED-FOR reds rather than on a clean pass, so the wrapper can record
 * and report the difference; `waved` names what a deferral waved through.
 */
export function evaluate(input) {
  const {
    head = '',
    clearedHead = '',
    changedRenderPaths = [],
    latestChangeAt = 0,
    runs = [],
    matchesTree = null,
    deferral = null,
    openPoints = null,
    ledger = RED_CHARGES,
    incompleteClosures = null,
    crashClosures = null,
    fence = null,
    sessionId = '',
  } = input ?? {}

  // Garbage where the path list should be: fail open, but do NOT advance the
  // baseline (the next healthy evaluation still sees the full window).
  if (!Array.isArray(changedRenderPaths)) return ALLOW

  // No render change since the verified baseline: nothing to enforce. Advance
  // the baseline when HEAD moved so diff windows stay short.
  if (changedRenderPaths.length === 0) {
    return { decision: 'allow', clear: !!head && head !== clearedHead }
  }

  const since = Number.isFinite(latestChangeAt) ? latestChangeAt : 0
  const opts = { openPoints, ledger, incompleteClosures, crashClosures, matchesTree }
  // coveringRun and runVerdict read only these two; the rest is unexplainedRuns'.
  const coverOpts = { openPoints, matchesTree }
  // Two backends only where the two backends can DIFFER; otherwise one covering
  // run is the whole proof, and the second is a picture inspection bought for
  // nothing (user 26.07.2026).
  const dual = changedRenderPaths.some(isBackendSensitivePath)

  // A RED IS NOT CLOSED BY THE RUNS THAT FOLLOWED IT (point 640). Refusing the
  // retry's own record was only half the job: the gate reads the most recent
  // COVERING run, so re-running the same code until it came up green cleared it
  // just as well — "it passed three times since" wearing a mechanism's clothes.
  // So an unexplained failure holds the gate whatever came after, and the way
  // out is a CAUSE: fix it (a render edit, then its own suite covering on the
  // new code),
  // charge it to the open point that owns it, file it as a point, or record the
  // loud deferral.
  const unexplained = unexplainedRuns(runs, since, opts)

  // The loud escape valve: an explicit deferral covers the CURRENT head only —
  // any further commit reopens the gate. It is judged AFTER the reds are read,
  // so what it waves through is named in the result: a bypass whose cost is
  // invisible is one nobody weighs (four-eyes finding, 11.08.2026). The wrapper
  // prints and records that list beside the deferral's own reason.
  if (deferral && head && deferral.head === head) {
    // EVERY red, not one per run: a run with three unexplained reds waved three
    // reds through, and a record naming the first would understate exactly what
    // the reader is being asked to accept.
    // ONE ENTRY PER RED, not per record: a real retry leaves TWO records of the
    // same failure — the first attempt's red one and the retry's SUSPECT one,
    // which carries the same check names — and counting both would report one
    // failure as two.
    // AND ONE RED IS ITS KIND AND ITS NAME (review finding, 28.08.2026, round
    // 17). Keyed by the name alone, a failing check and a console error printing
    // the same text collapsed into one waved entry and one count — two
    // observations reported as one, which is the understatement this list exists
    // to prevent. `redKeys` carries the kind wherever the record has one.
    const waved = []
    const seen = new Set()
    let wavedCount = 0
    for (const u of unexplained) {
      for (let i = 0; i < u.reds.length; i++) {
        const name = u.reds[i]
        const key = `${u.backend}|${u.suite}|${u.redKeys?.[i] ?? name}`
        if (seen.has(key)) continue
        seen.add(key)
        wavedCount++
        if (waved.length < MAX_WAVED) waved.push({ backend: u.backend, suite: u.suite, status: u.status, name })
      }
    }
    // The LIST is bounded; the COUNT is not. A record that showed twenty where
    // twenty-one were waved would understate the very thing it exists to state.
    return wavedCount > 0
      ? { decision: 'allow', clear: true, deferred: true, waved, wavedCount }
      : { decision: 'allow', clear: true, deferred: true }
  }

  const covering = new Map(BACKENDS.map((b) => [b, coveringRun(runs, b, since, coverOpts)]))
  const missing = dual
    ? BACKENDS.filter((b) => !covering.get(b))
    : BACKENDS.some((b) => covering.get(b))
      ? []
      : [BACKENDS[0]]

  // Coverage exists, but something in the window failed and was never explained.
  // (Where a backend is missing too, the message below says so with the same
  // three ways out — this one is for the case the old gate waved through.)
  if (missing.length === 0 && unexplained.length > 0) {
    // THE THREE FAMILIES ARE NAMED APART (point 734). An incomplete recording —
    // and a crash — sent the reader hunting for a defect that was never
    // captured, because the gate called each an unexplained red; the LOST part
    // of the one and the crash itself of the other hold nothing to explain (the
    // reds they did print are judged as reds), and each has its own way out.
    const incomplete = unexplained.filter((u) => u.status === 'incomplete')
    const crashed = unexplained.filter((u) => u.status === 'crashed')
    const reds = unexplained.filter((u) => u.status !== 'incomplete' && u.status !== 'crashed')
    const parts = []
    if (reds.length > 0) {
      const named = reds
        .slice(0, 3)
        .map((u) => {
          const what = u.status === 'suspect' ? 'passed only on the RETRY' : `${u.unaccounted.length} unaccounted red(s)`
          const first = u.unaccounted[0]?.name
          return `${u.backend}/${u.suite}: ${what}${first ? ` — "${first}"` : ''}`
        })
        .join(' | ')
      parts.push(
        `UNEXPLAINED RED NOT YET SHOWN GONE: ${reds.length} recorded run(s) failed and nothing ` +
          `says why — ${named}${reds.length > 3 ? ', …' : ''}. A LATER GREEN DOES NOT CLOSE IT (point 640): ` +
          'three greens are consistent with a fixed defect, a rare one, a timing race and an idle machine alike. ' +
          'A red closes in exactly THREE ways: (1) its CAUSE is named and FIXED — the fix edits the code, and ' +
          'the red\'s own suite then comes up covering on its backend; (2) it is CHARGED in scripts/render-verify-charges.mjs to the OPEN ' +
          'point that owns it — the charge counts at once, no re-run needed; (3) it becomes an OPEN ' +
          'point of its own, charged there. Is it load? MEASURE it: ' +
          `node scripts/throttle-probe.mjs ${reds[0].suite} --section=<name> --runs 8. If the cause lies ` +
          'outside the render set (a fixed helper, a dead dev server), say so loudly instead: ' +
          'node scripts/render-verify-guard.mjs --defer "<reason>".',
      )
    }
    if (crashed.length > 0) parts.push(crashedRunParagraph(crashed))
    if (incomplete.length > 0) parts.push(incompleteRecordingParagraph(incomplete))
    return scopeRenderVerification({ decision: 'block', reason: parts.join(' ') }, { fence, sessionId })
  }

  if (missing.length === 0) {
    // An ACCOUNTED-FOR run is never reported as a clean pass: name every red it
    // carried and the point it was charged to, so the record keeps the difference.
    const accounted = []
    for (const b of BACKENDS) {
      const run = covering.get(b)
      if (!run) continue
      const verdict = runVerdict(run, coverOpts)
      if (verdict.status !== 'accounted') continue
      accounted.push({ backend: b, suite: run.suite ?? 'unknown', at: runStamp(run), charges: verdict.charges })
    }
    return accounted.length > 0
      ? { decision: 'allow', clear: true, accounted }
      : { decision: 'allow', clear: true }
  }

  // EVERY unclosed incomplete recording in the window, named AS one whatever
  // else is blocking (round-5 finding 3): reading only each backend's LATEST
  // run reported an older broken recording as invisible behind a later genuine
  // red, which violates the rule that the guard says WHICH it is. The crashed
  // class gets the same visibility for the same reason (sixth round).
  const incompleteInWindow = unexplained.filter((u) => u.status === 'incomplete')
  const crashedInWindow = unexplained.filter((u) => u.status === 'crashed')

  // WHY the last attempt on a missing backend did not count — the actionable
  // half of the block message: an unaccounted red is either a real finding, or a
  // known one whose point is missing from the charge ledger.
  const whyNot = []
  for (const b of missing) {
    const run = latestRun(runs, b, since)
    if (!run) continue
    const verdict = runVerdict(run, coverOpts)
    if (verdict.unaccounted.length === 0) continue
    // WHAT IS REALLY STILL BLOCKING THIS RUN — the entry unexplainedRuns wrote,
    // not the raw verdict. A truncated run whose truncation has been lifted can
    // still be blocked by a red it DID record, and quoting the verdict there
    // named the truncation and advised a second signature, which resolves
    // nothing (review, 19.08.2026).
    const suiteName = run.suite ?? 'unknown'
    // MATCHED BY THE RECORD'S IDENTITY, NOT BY ITS STAMP (review finding,
    // 28.08.2026, round 13). Two runs of one suite and backend that both lack a
    // readable stamp folded to the same 0 and were indistinguishable here, so
    // this could hand the reader a DIFFERENT run's residual under the name of
    // the one it was explaining. The identity is the whole record.
    const runId = runIdentity(run)
    const reported = unexplained.find(
      (u) => u.backend === b && u.suite === suiteName && u.id !== null && u.id === runId,
    )
    // A crashed run is named by its own paragraph below while it still blocks;
    // signed off, it simply leaves the backend uncovered — quoting its synthetic
    // "unaccounted red" here sent the reader hunting a defect the run never
    // reported (sixth round; the same rule the incomplete class already has).
    if (isCrashedRun(run) && verdict.status === 'red') {
      if (!reported) {
        whyNot.push(
          `${b}: the last run (${suiteName}) CRASHED, but that record is already signed off as ` +
            'unreadable, so it neither blocks nor proves anything. This backend simply has no covering run yet.',
        )
        continue
      }
      // Still an OPEN crash — or a signed one whose record ALSO truncated, which
      // the incomplete paragraph names below (review finding, 28.08.2026, round
      // 20: falling through there labelled the lost-recording sentence an
      // "UNACCOUNTED red", repeated it in that paragraph and offered the three
      // red closings, none of which can reach a line nobody recorded). Either
      // way its own paragraph says it, and repeating it here would only bury the
      // other backends.
      if (reported.status === 'crashed' || reported.status === 'incomplete') continue
      // SIGNED, AND A RED IT PRINTED BEFORE IT DIED STILL STANDS (review
      // finding, 28.08.2026, round 19). This `continue` was unconditional, so
      // the one thing really blocking the backend went unnamed: the crash
      // paragraph had stopped applying, the crash sentence must not be quoted,
      // and nothing was left to say. It falls through now and reports THAT red,
      // exactly as the incomplete branch beside it does.
    }
    if (verdict.status === 'incomplete') {
      // Still an open incomplete recording: the paragraph below names it as its
      // own class, so saying it here again would only bury the other backends.
      if (reported && reported.status === 'incomplete') continue
      // Its truncation is already answered (re-recorded or signed off) and no
      // residual red blocks — the backend simply has no covering run yet.
      if (!reported) {
        whyNot.push(
          `${b}: the last run (${suiteName}) recorded INCOMPLETELY, but its truncation is already ` +
            'answered, so it neither blocks nor proves anything. This backend simply has no covering run yet.',
        )
        continue
      }
      // Lifted, but a red the run DID record still stands — fall through and
      // report THAT red, never the truncation (a second signature resolves
      // nothing).
    }
    // ONLY the two record classes read the reported entry — the truncation whose
    // residual red still stands, and the signed crash whose residual red still
    // stands. Every other family's verdict sentence is the one to print (a
    // suspect run's entry carries the first attempt's raw check names, not the
    // sentence about them).
    const open_ =
      reported && (verdict.status === 'incomplete' || isCrashedRun(run))
        ? reported.unaccounted
        : verdict.unaccounted
    const named = open_
      .slice(0, 3)
      .map((u) => (u.point === null ? `"${u.name}" (charged to nothing)` : `"${u.name}" (point ${u.point} is not open)`))
      .join('; ')
    whyNot.push(
      `${b}: the last run (${suiteName}) failed with ${open_.length} ` +
        `UNACCOUNTED red(s) — ${named}${open_.length > 3 ? ', …' : ''}`,
    )
  }

  const shown =
    changedRenderPaths.slice(0, 6).join(', ') + (changedRenderPaths.length > 6 ? ', …' : '')
  const suite = suggestSuite(runs, changedRenderPaths)
  const cmds = missing
    .map((b) => `VERIFY_GL=${b} node scripts/verify/run-all.mjs ${suite}`)
    .join('  AND  ')
  const label = missing.length === 2 ? 'EITHER BACKEND' : missing[0].toUpperCase()
  return scopeRenderVerification({
    decision: 'block',
    reason:
      `RENDER CHANGE NOT VERIFIED ON ${label}: commits since ${String(clearedHead).slice(0, 7)} ` +
      `touch render path(s) [${shown}], but no COVERING verify-suite run — clean, or red with ` +
      'EVERY red charged to an open work-order point — on ' +
      missing.join(' or ') +
      ' is recorded since the last render-file edit. Standing rule (enforced — the point-210 ' +
      'coast fix read "done" on WebGL2 while the WebGPU picture was still stepped): every ' +
      'GUI/rendering/shader fix is judged by the rendered PICTURE before it counts as done — ' +
      (dual
        ? 'and on BOTH backends, because this change can render differently on each. '
        : 'here ONE backend suffices — either one; the command names WebGPU as the default: the ' +
          'change is DOM-only, and the browser draws the HUD identically whichever renderer holds ' +
          'the canvas. ') +
      `Run: ${cmds} (pick the suite whose screenshots show the changed view — ` +
      'every run is recorded automatically by the suite itself), then INSPECT the frames' +
      (dual ? ' of both backends. ' : '. ') +
      // THIS REFUSAL NAMES THE FINISH, NOT THE NEXT STEP (point 1086). It
      // accepts only a full covering run, so while a fix is still being made it
      // says "not verified" after every edit — and on 09.09.2026 that was read
      // as the next command and answered with four full passes, 2.5 machine-
      // hours, for a defect two section runs then found in four minutes.
      'WHILE YOU ARE STILL FIXING, DO NOT RUN THIS YET: the covering run is what the point owes at ' +
      'its END. Climb the ladder first — `npm test -- <suite> --section=<name>` costs about two ' +
      'minutes against the pass\'s thirty, and `--section=list` prints a suite\'s real names ' +
      'without booting a browser. The run starter enforces that order and prints the narrower ' +
      'command itself (scripts/verify/ladder-core.mjs). ' +
      (whyNot.length
        ? `WHY THE LAST ATTEMPT DID NOT COUNT — ${whyNot.join(' | ')}. A RED CLOSES IN EXACTLY ` +
          'THREE WAYS (point 640): (1) its CAUSE is named and fixed; (2) it is CHARGED in ' +
          'scripts/render-verify-charges.mjs to the OPEN point that owns it — the red stops blocking, ' +
          'though a run recorded before the charge still covers nothing, and a new run counts as ' +
          'ACCOUNTED FOR (never as a pass); (3) it becomes an OPEN point of its own. ' +
          'Running it again until it passes is none of them. To ask whether it is load rather ' +
          'than argue it: node scripts/throttle-probe.mjs <suite> --section=<name> --runs 8. '
        : '') +
      'ONLY if one backend genuinely cannot be judged headless (e.g. a washed-out ' +
      'WebGPU frame — that is a FINDING, not a pass), or the cause lies outside the render set, ' +
      'record a loud deferral: ' +
      'node scripts/render-verify-guard.mjs --defer "<reason>".' +
      // Named in THIS branch too: a crash and an incomplete recording must
      // never hide behind a missing backend or a later red (round-5 finding 3;
      // the crashed class since the sixth round).
      (crashedInWindow.length > 0 ? ` ${crashedRunParagraph(crashedInWindow)}` : '') +
      (incompleteInWindow.length > 0 ? ` ${incompleteRecordingParagraph(incompleteInWindow)}` : ''),
  }, { fence, sessionId })
}
