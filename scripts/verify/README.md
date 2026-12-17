# Test architecture (hybrid: Vitest + Playwright)

Shared boot helpers for suites and probes live in `_boot.mjs` (bootGame,
enterTravel, jumpAndEnter) — new scripts use them instead of repeating the
launch/clear/wait boilerplate. Per-point runs are SCOPED (Vitest always,
browser suites by the diff mapping in TASKS.md); when the full chain is
mandatory is stated once, in TASKS.md beside that mapping.

The regression is split in two layers so the bulk runs in **seconds** and can
never flicker on RAF/browser timing, while the handful of things that truly
need a real browser stay in Playwright.

| Layer | Where | Runner | What it covers |
|---|---|---|---|
| **Vitest (jsdom)** | `src/**/*.test.ts[x]`, `scripts/**/*.test.mjs` | `npm run test:unit` | Pure logic, store transitions, and HTML-HUD component classes/text. No browser, no dev server; the whole layer runs in seconds. |
| **Playwright** | `scripts/verify/*.mjs` | `npm test -- <suite>` | Only browser-dependent checks (plus the pure-Node `docs` check that rides along): the R3F/three scene + RAF wildlife, real layout geometry, canvas/WebGL init, pointer-lock, TTS audio, the CLAUDE.md §7.2 acceptance screenshots, and one end-to-end core flow. |

```
npm run test:unit     # fast Vitest layer only (jsdom)
npm run test:watch    # Vitest in watch mode
npm run typecheck:test # tsc over the test files
npm test              # full (LARGE) regression: build + lint + test-types + vitest, then EVERY browser suite + preview
npm run test:small    # build + lint + vitest, then the SMALL everyday browser gate (no preview)
npm run test:large    # == npm test (explicit LARGE)
npm test -- unit      # just the vitest stage, via the full runner
npm test -- flow      # just one named browser suite (dev server managed for you)
```

`npm test` runs, in order: type-check + build → lint → test-types → **vitest
(fail-fast)** → the Playwright browser suites against the dev server → the
production-preview smoke test. The runner itself is `scripts/verify/run-all.mjs`;
`npm test`, `npm run test:small` and `npm run test:large` reach it through the
LOGGED wrapper described next.

### In a WORKTREE, bootstrap the dependencies FIRST (points 569/573/606)

```
node scripts/worktree-bootstrap.mjs      # first command in a new worktree; no-op in the main tree
```

`node_modules/` is git-ignored, so a git worktree — where CLAUDE.md §6 builds
every point — checks out without it and **no gate can start**: npm resolves
`vitest` and `oxlint` from `node_modules/.bin` before a script runs. The
bootstrap derives the main checkout from git's COMMON directory
(`git rev-parse --git-common-dir`, whose parent is the main working tree), and
links its `node_modules` when the two `package-lock.json` files are byte
identical — seconds instead of a per-worktree install. A branch that CHANGED the
lockfile gets a real `npm ci` instead, because linking would silently verify
against the wrong dependency tree. The decision table is pure in
`scripts/worktree-bootstrap-core.mjs`.

Remove such a worktree only with `scripts/worktree-cleanup.mjs`: it DETACHES the
link first. On Windows the link is a junction, which `git worktree remove` and
`rm -rf` follow, deleting the main tree's dependencies.

**Anything a test SPAWNS resolves through `scripts/local-bin.mjs`, never through
`process.cwd()`.** That is the fix behind those points and the rule that keeps
them fixed — see "A spawn that never ran is not a rejection" below.

### The run's output goes to a FILE, the caller reads a digest (point 373 e)

`npm test`, `npm run test:small` and `npm run test:large` run through
`scripts/verify/run-logged.mjs`, which spawns the runner, writes its WHOLE
output to `local/verify-logs/<stamp>-<label>.log` (git-ignored) and lets the
caller read a bounded selection instead of the transcript. The reason is context
cost, not tidiness: a green run prints one line per suite, but a red one echoes
the entire vitest dump or build error — and a background run pays for that again
on **every poll**. Measured on a red unit run (07.08.2026): **476 lines / 30 542
chars → 66 lines / 3 782 chars**, of which only 15 lines arrive while the run
goes (what a poll sees). The digest is BOUNDED — at most `--keep` structured
lines plus a `--tail`-line raw tail — so the factor grows with the size of the
run, and a LARGE regression's transcript is many times a unit run's.

What the caller still sees — the constraint the selection is built around is
that a **failing run stays fully diagnosable**:

- LIVE, while it runs: the runner's own structured lines only — the per-suite
  `PASS/FAIL/SKIP` verdicts, the stage headings, the `ACCOUNTED FOR` / `STRIKE`
  notices, the
  indented `FAIL …` / `ERR: …` echoes (vitest's own ` FAIL  file > case` lines
  wear that shape too). About one line per suite, so a background poll shows
  progress and a red suite names itself the moment it goes red.
- AT THE END: exit code, duration, how much was captured, the log path, the
  FAILING units by name with their first failing checks, and — only on a
  failure — the last ~40 raw lines, which catch a crash stack no pattern names.
- ON DEMAND, never `cat`:

```
node scripts/verify/run-logged.mjs --show <log> --tail 120
node scripts/verify/run-logged.mjs --show <log> --grep "FAIL|ERR:|Error" --max 60
```

Flags the wrapper consumes (everything else is forwarded to `run-all.mjs`
verbatim): `--stream` echoes every raw line (the pre-373 behaviour), `--quiet`
drops the live echo and puts the structured lines in the end digest instead,
`--keep N` / `--tail N` set the two budgets, `--log-file P` picks the log path.
`npm run test:e2e` is the unwrapped runner for when the raw stream is wanted.

Which lines survive is the pure module `scripts/verify/run-digest-core.mjs`,
pinned by `run-digest-core.test.mjs` in the Vitest layer — including the
asymmetry that matters: an indented block continuing a `#` heading is kept (the
quiet-machine report), an indented failure dump following a verdict line is not.

### A run is AWAITED, never polled (point 592)

Measured over six days (09.08.2026): **2857 responses were polls — 10.9 % of the
weighted spend** — and another 1189 were bare idle holders (3.6 %). The longest
unbroken poll chain was **437 responses** for a result that is one word. Polling
every 30 s costs ~45 k weighted **per minute of run time, for the loop alone**,
and a real both-backend LARGE runs **115–121 minutes** (docs/picture-check-cost.md
§7, five runs measured 09.09.2026) — ~5.4 M weighted spent on watching. So the
loop is gone, and three things replace it.

**1. Ask what the run costs before you start it.**

```
node scripts/verify/run-wait.mjs --plan large    # or small, or a suite name
```

It answers from the measured medians of `docs/picture-check-cost.md` §1 (kept in
lockstep by `run-wait-core.test.mjs`, which parses that table back out) and, under
that, from the observed §7 band for this shape of run: how long the run is
expected to take, how long it really took last time, how many frames it owes, and
how to wait. The expectation follows the **§7 band** where one exists, not
the shorter §1 plan (point 1137).

**2. Start it in the background, read ONE receipt (point 1641).** Every browser
suite is launched with Bash `run_in_background`; the harness completion
notification announces the exit, and the session then makes one result call:

```
node scripts/verify/run-wait.mjs --receipt <log>                   # the one result call
node scripts/verify/run-wait.mjs --await [<log>] [--timeout <s>]   # drain path only
```

`--await` stays for draining a run before a handover; it is not the everyday
wait. Neither counts as a poll. Pass the log the run printed at its start
(`full output → <log>`): without it both resolve the newest live run, which
beside an overlapping run or a cache-hit receipt is not the one that was
notified. A cache hit starts no run and prints `already green …, receipt <path>`;
that named receipt is the result. An exit that left no receipt is judged by its exit code and that log,
never by a fresh wait. Hang detection and the wait lease are unchanged.

**A build log with no verify record** (a Blender build ending in `exit <code>`)
is awaited with `run-wait.mjs --await-log <log> [--done '<regex>'] [--timeout <s>]
[--stall <s>]`, never `until grep … ; do sleep; done` (point 1356). It ends DONE
(default marker `^exit `; exit 0, or 1 for a non-zero build code), STALLED (no
log growth for 30 min; exit 5) or TIMEOUT (6 h; exit 3), both calibratable in
`run-wait-core.mjs`. A stall or timeout prints the last write age, log size and
last lines for a diagnosis; it is never retried blindly. Run it in the
background when it may outlast the 10-minute shell cap.

**3. Where a look is genuinely unavoidable, it is COUNTED.**

```
node scripts/verify/run-wait.mjs --status [<log>]
```

The first wait is **0.9 × the measured median**, not 30 s; five looks are the
whole budget. Each `--status` raises the count, says how many are left, and names
the two ways out. The count is printed in the receipt, so the rule is visible in
the transcript rather than remembered.

**Long is not hung (points 1137, 1135).** Past its expectation a run is
*overdue*. It is *hung* only past its **wall-clock ceiling** — its own plan plus
the 45-minute suite ceiling `run-all.mjs` already enforces by KILLING a suite
(`VERIFY_SUITE_TIMEOUT_MS`) — and only when it is ALSO silent, nothing produced
for a whole 15-minute progress lease. Below the ceiling a silent run is STILL RUNNING and ending it is a
HAND decision, never the tool's. The two-hour lease cap remains the absolute
backstop above both. **The ceiling is read from the environment of whoever is
LOOKING**, because the run does not record the timeout it was launched with and
adding that field is the ledger growth the infrastructure freeze forbids — so a
run launched with a raised `VERIFY_SUITE_TIMEOUT_MS` must be inspected from a
shell exporting the same value, or the wait holds it to the house default. Both
readers take it the same way, so the poll and the lease can never disagree.

That silence is judged on the **writer's own mark**: `run-logged.mjs` opens a zero-byte `<log>.progress` once, holds the
descriptor for the run, and moves its mtime from what its child really emitted
and from sampling the newest frame's mtime — by mtime, because a
both-backends run overwrites the same names and a count would stop rising
while the pictures kept coming. The mark is a file of its own so that neither a
reader's bookkeeping can pass for the run's progress nor a reader's
read-modify-write can drop a fresh mark, and the verdict takes the **newest** of
the run's own writings — the mark and the log — so that a marker which stops
being writable cannot outvote a run that is still working. Two things are
deliberately NOT among them. The run RECORD, because `--status` rewrites it when
it counts a poll, and nothing a reader writes is evidence that the run is alive.
And the FRAME DIRECTORY, because `verification/` is shared and carries no run
identity: a reader that folded it in could have any other run's pictures vouch
for the one it is judging. The frames are read by the writer instead, about its
own run, while that run is going. The descriptor is why there is no
fallback: a mark re-created on every stamp had to create a directory entry on
every stamp, and a directory that stops taking new entries mid-run leaves the
log's own descriptor writing on. Held open, that case is gone and nothing but the
child ever writes into the log. What is NOT claimed is that the two can never
fail apart — an explicit timestamp update does not share an ordinary write's
permission checks, so a marker whose ownership changes under a running run can
still refuse the stamp. Then the run is judged by its log alone, which is where
it stood before this point, and the residual is collected in
`docs/backlog.md`. `--await` and `--status` ask the same question and give the same
answer: a run that is still writing is `SLOW`, never `HUNG`. Point 1135 replaced
the old **2.5 × expectation** mark with the ceiling, because a multiple of the
plan could never say it: the §1 plan is measured to be a third to two
thirds of the real cost, so the old 2.5 × mark for a whole `polish` pass fell at
14 minutes against a measured 9.9–61.5, and on 15.09.2026 a run that had already
written 34 of its 21 expected frames was reported hung and ended — with it the
only covering picture run the release was waiting for. That is the measurement
the wall-clock ceiling of point 1135 answers. The frames are the heartbeat that matters here:
`run-all.mjs` captures a suite's output and prints its `PASS`/`FAIL` line only
when the suite ENDS, so it now also prints a `# → <suite>` line before it starts
one. A log standing still at `# → polish` for forty minutes is the suite working —
up to the 45-minute ceiling.

**The suite log (point 460).** `run-all.mjs` keeps each suite's COMPLETE captured
output in `local/verify-logs/<run-stamp>/<suite>-<backend>.log` (one stamp per
runner invocation; cross-browser writes `crossbrowser-engines.log`) and prints
`log: <path>` beside the verdict. A red suite additionally echoes its
`FAIL`/`ERR:` lines and a tail of `VERIFY_FAIL_TAIL` lines (default 12) — for
every failure, not only a crash. Diagnose a red by reading the tail of that
named file, never by re-running the suite. The suites' own stdout stays full,
because the runner parses its counts from it. A suite invoked DIRECTLY
(`node scripts/verify/<suite>.mjs`) prints everything and writes no such log;
the condensed, logged route is the runner's filter form (`npm test -- <suite>`).

**The receipt.** `run-logged.mjs` writes a RUN RECORD beside the log
(`<log>.run.json`) before it spawns anything and closes it with a structured
receipt: exit code, the backend(s) read off the run's own banners, the suites,
the `git HEAD` it ran on, the log path, the failing names **uncut** (each with
the `section` it came from where the suite declared one), the polls,
and **frames expected against frames written**. That last pair is the half point
375 cannot see — its shutter refuses a frame whose subject is missing, but a
frame that was never written at all is silent, and a run that photographs 60 of
its 94 frames exits 0 today. The expectation is a measured **floor** (the table
of 09.08.2026 plus `startup`'s one frame, which the recorder never logged), so
*fewer* is the alarm and *more* only means suites have gained frames since.

The **backend** in the receipt is the lane each suite really opened, not the pass
it sat in: `laneFor` routes `touch`/`voice` to WebGL 2 inside a WebGPU gate, so
an unpinned `npm test -- voice` reports WebGL 2 and a SMALL run reports both.

**The wait is still visible.** Point 402 (b) demanded polling because a silently
waiting session was indistinguishable from a dead one. That is now the hook's
job, not a model turn's: duty (8) of `scripts/lock-heartbeat-hook.mjs` writes the
`batch-in-flight` declaration while a run is provably going — same file, same
shape, same evidence `batch-progress-guard` re-probes at every turn end — and
withdraws it the moment the run is over, so the guard blocks a stop again exactly
when the result becomes the session's next action. The decision is pure in
`scripts/wait-marker-core.mjs`; it never overwrites a declaration a person wrote,
never fires for a non-owner or a paused batch, and refuses a run whose log has
gone quiet (that is a wedge, not a wait).

### Host bring-up and fast GPU preflight (points 475/732)

The browser suites need a browser, and `npm install` does not put one there. One
documented command installs what it can and reports the rest, on every platform:

```
npm run verify:bringup          # install what is missing, then report
npm run verify:bringup -- --check   # report only, install nothing
```

**No suite ever installs implicitly** — a regression that quietly downloads
~180 MB mid-run is a surprise, not a convenience — so a fresh machine runs this
once to install. The command's probe is also safe to repeat: it opens a bare
localhost canvas in each exact verification browser, without starting the app.

| Lane | Needs | Where it comes from |
|---|---|---|
| WebGL 2 (`VERIFY_GL=webgl`) | Playwright's **bundled** Chromium | `npm run verify:bringup` installs it (`playwright install chromium`). |
| WebGPU (`VERIFY_GL=webgpu`) | A **system Chrome/Chromium** (point 184) | A package manager, so it needs root: `npx playwright install --with-deps chrome` on Linux (a distro `chromium` serves it too), `npx playwright install chrome` on Windows/macOS. The bring-up reports its absence with the command; it cannot install it for you. |

**The report and the launch name the same browser.** On Linux the bring-up PROBES
(`google-chrome`, `chromium`, `/opt/google/chrome/chrome`, `/snap/bin/chromium`, …)
and the lane launches the path it found, as Playwright's `executablePath`. Handing
the path over is what makes the report honest: the `chrome` CHANNEL resolves, inside
playwright-core's registry, to `/opt/google/chrome/chrome` and its beta/dev/canary
siblings and **nothing else**, so a chromium-only host used to be reported "present"
and then die on Playwright's generic channel error. Windows and macOS are not probed
for a path and keep the historical `channel:'chrome'` launch byte for byte.

**A binary is not a backend.** The 19.08.2026 outage had both browsers installed,
so the old bring-up exited 0, but Chrome's own Graphics Feature Status said
`(gl=none,angle=none)`, `webgl=disabled_off`, `webgpu=disabled_off`; bare canvases
returned neither a WebGL 2 context nor a WebGPU adapter. `verify:bringup` now queries
that status through CDP `SystemInfo.getInfo` and makes one of three pure-tested
verdicts: PRESENT (both APIs on a named hardware renderer), DEGRADED (one missing,
software, or unnamed), or ABSENT (neither exists). ABSENT explicitly names the
host/browser GPU layer, before app startup; PRESENT says a later `window.__renderer`
timeout belongs to app startup instead. It fails in seconds, before the 180-second
suite wait. `run-all.mjs` executes the same probe automatically before any Chromium
suite or production preview and exits before starting Vite on a red verdict; pure
Node selections such as `docs`, `build`, `lint`, and `unit` stay GPU-independent.

The **graphics stack is chosen by platform** (`launch-args-core.mjs`, swept by
`launch-args-core.test.mjs`): Windows keeps `--use-angle=d3d11` exactly as it always
had it, macOS `metal`, and Linux gets `--use-angle=gl-egl` with `GALLIUM_DRIVER=d3d12`
in the browser's environment. That pair is what reaches the GPU behind `/dev/dxg`
in the WSL container — `ANGLE (Microsoft Corporation, D3D12 (NVIDIA GeForce RTX
4070 Ti), OpenGL 4.6)` — measured at 170 renderer calls per second against the 22.7
of the SwiftShader lane it replaced (point 493; the `flow` suite went from red and
unfinished after ten minutes to green in 58 seconds). Both halves are load-bearing:
without `libgl1`/`libegl1` ANGLE has no driver to open, and without the Gallium pin
Mesa 25 serves llvmpipe while every interface still looks healthy. `VERIFY_ANGLE`
and `VERIFY_GALLIUM` override either without touching the code (`VERIFY_GALLIUM=none`
sets nothing at all). Linux additionally launches with `--no-sandbox`,
`--ignore-gpu-blocklist` and `--disable-dev-shm-usage`, which container images need;
Windows and macOS keep their argument list unchanged.

The **WebGPU lane rides the same GL chain** on Linux, through Dawn's OpenGLES
backend: `--use-gl=angle --use-angle=gl-egl --use-webgpu-adapter=opengles
--force-webgpu-compat` (point 505). Vulkan is a dead end here — the only Vulkan
device is Dozen, whose `fullDrawIndexUint32 = false` Dawn's Vulkan backend
refuses, so it falls back to its bundled SwiftShader and no flag reaches into
that (`docs/host-environment.md`). The GLES path bypasses Vulkan entirely and
draws on the 4070 Ti: 103.7 renderer calls per second against the software
lane's 15.3, 487 KB frames against 29 KB.

Where the GL chain is absent the lane keeps the SOFTWARE flags —
`--use-angle=swiftshader --enable-features=Vulkan --use-vulkan=swiftshader`, all
three — because Dawn's GLES backend would have nothing to open. `hasHardwareGlChain`
(`system-chrome.mjs`) decides, and the two sets never mix: with the stacks left to
disagree the lane reports an adapter, initialises `isWebGPUBackend` and paints
NOTHING (`Instance dropped in popErrorScope`, a black canvas behind a live HUD).
`backend-lane-check.mjs` prints the GL chain beside the adapter on this lane —
Chrome hands an unprivileged page an all-empty `GPUAdapterInfo`, so the adapter
string alone could never label a software rasteriser as one.

**The FEATURE LEVEL is the third signal**, beside backend and drawn pixel. three.js
always requests `compatibility` and then decides by `core-features-and-limits`: the
GLES adapter carries none, so three sets `compatibilityMode`, drops MSAA and runs
compat branches the player never enters. `assertBackend` reads the level and hands it
to the run recorder (`featureLevel` in each record; `render-verify-guard.mjs status`
prints it), and `coveringRun(runs, backend, since, {featureLevel:'core'})` refuses a
compat run — and a record written before the level existed. Without it the gate would
book compat as coverage of the player's path, the same confusion class as software
reported as hardware. Unasked, the gate still judges by backend alone: on a host whose
only WebGPU adapter is compat, demanding core would block every render change with no
way to clear it.

Without a system Chrome the **WebGPU lane fails LOUD** — `WebGPU backend
unavailable on this host` — and stops. It is never quietly served by WebGL 2, and
because nothing launches, no run record is written, so `render-verify-guard` cannot
mistake the attempt for WebGPU coverage: a WebGL 2 picture says nothing about the
WebGPU one (point 210).

### The fast layer's timeout is generous, not tight (point 398)

`vitest.config.ts` sets `testTimeout: 20_000` (and the same for `hookTimeout`).
Vitest's default is 5000 ms, and that bar could not survive this project's own
steady state: on 28.07.2026 `npm run test:unit` went red on `main` twice within
ten minutes while delegated agents were building — 2 failures, then 5 — and
every single one was `Test timed out in 5000ms`, not one an assertion. Run
alone on the same commit the same files passed (`src/render/water.test.ts` in
1.55 s, the `crocodileIdleYaw` case in 2.27 s). The cause was the MARGIN: the
slowest honest cases here do real work — a git probe, a heavy constructor, a
child process — at 1.5–2.3 s of a 5 s budget, so any load at all doubles them
past it. The consequence was not a cosmetic red: `pre-push-gate` blocked the
push, and its retry did not save it, because the load reading was taken after
the step, when the machine already read quiet again (that half is fixed too —
see the push-gate section below, where the opening reading and `worseLoad`
live). These are deterministic pure-logic and jsdom tests: a case that passes in
2 s and one that HANGS are orders of magnitude apart, so the generous ceiling
costs nothing on a green run and still fails a real hang. It is not proof against
every load: under several parallel Vitest runs single cases have still crossed
20 s.

It is not a licence to get slow. `slowTestThreshold` is pinned at 1000 ms, so
every case over a second is still printed with its duration and a test growing
from 2 s to 15 s stays visible instead of hiding inside the larger budget. A
single case that legitimately needs longer gets **its own** explicit timeout
(third argument to `it`) — the floor is not raised a second time. All three
values, and a deliberately hanging case that must still be failed rather than
stall the suite, are pinned by `src/test/vitestConfig.test.ts`.

### Keep development runs narrow (point 1104)

`run-logged.mjs` refuses multiple named suites without a section by default unless
the command explicitly names `small` or `large`. During development, use one suite,
or `npm test -- polish-villagers --section=adult-errands`. The section name attaches to
`--section=`; `adult-errands --section=` is refused before starting a run.
For a covering proof, use e.g. `npm test -- polish-settlement settings enrichments collision
--no-ladder "final covering proof"`. This admits the multi-suite run with one shared
dev server and records the reason in its run record. The reason must be nonblank.

For the same HEAD, suite and section, the wrapper returns the last green
receipt in `local/verify-logs/`: `already green N min ago, receipt <path>`.
Backend, verification environment and additional runner flags must match too.
An exit-zero receipt with recorded failures is not green. An uncommitted tree cannot
reuse a HEAD-only receipt. `--again` requests a fresh run. Reuse never creates
coverage: a section receipt remains partial, and a full suite needs its own
unfiltered receipt.

**Re-judged LARGE receipts (user 28.09.2026).** While a run goes, every suite
record is also appended to the run's own uncapped sink
(`<log>.suites.jsonl`, named by `HOA_RUN_SUITE_SINK`); at close a LARGE copies
them into its run record (`suiteRuns`). The render-verify state keeps fewer
runs than one LARGE writes, so it cannot serve. When an unfiltered LARGE is
launched on a clean tree, `rejudgeLarge` (`run-green-cache.mjs`) looks for a
finished clean-tree LARGE receipt whose HEAD is an ancestor of this HEAD and
whose diff to it is **render-neutral**: every path is outside the render set
(`isRenderPath`) and is `scripts/render-verify-charges.mjs`, a `*.md` file, a
`scripts/**/*.test.mjs` file or screenshot/board material. Any other path —
`src/`, `public/`, package or lockfile, vite/runner config, a verify suite,
anything unknown — is not neutral, and the run starts in full.
Such a receipt is re-judged **per backend**. Each expected browser suite needs
exactly one record that passes run-all's completeness test. It must not be a
retry pass. Its reds must all be owned by an open point under **today's** charge
ledger. A missing or incomplete record ("the run record is incomplete, so no
charge may be accepted") is never re-judged, and that backend reruns. A receipt
where build, lint, unit or a serverless suite failed is never re-judged. Receipts
written before `suiteRuns` existed are never re-judged.
The wrapper prints `re-judged receipt <path> covers <backend> on this HEAD —
neutral diff <old>..<head>` and runs only what is left. If one backend is
missing, it runs pinned (`VERIFY_GL=<backend>`). If both are covered but a
`*.md` changed, the `docs` suite runs fresh. If nothing is left, nothing runs.
`--again` always runs fresh.

**The WebGL 2 pass across a backend-neutral diff (point 1026).** The WebGL 2
backend alone may also stand across a diff that is not neutral but
**backend-neutral** (`isBackendNeutralPath`): every non-neutral path fails
`isBackendSensitivePath` (the predicate that also decides the picture check's
second backend), lies under `src/`, `scripts/`, `docs/`, `.claude/` or
`verification/`, and is not verify-harness code. Package or lockfile, build
config, `public/`, a verify script and any unknown path keep the pass. WebGPU
always runs fresh then (pinned), and the wrapper prints `SKIP webgl pass: …
backend-neutral diff <old>..<head> (… not closing evidence, --again runs it)`.
Every one-backend defect on record showed on WebGPU while WebGL 2 stayed green
(points 210/334/506); the residual risk is a WebGL-2-only defect in a
backend-neutral path. Such a skip is **not closing evidence**: the closing's
two LARGE runs use `--again` whenever the wrapper prints it.

**Closing evidence for a re-judged LARGE.** `closing-guard` stays text-only. The
`large-regression` (or `regression-after-cleanup`) evidence names both receipt
paths and the neutral range, e.g. `LARGE both backends on <head>: re-judged
receipt local/verify-logs/<a>.run.json (webgl, neutral diff <old>..<head>) +
fresh receipt local/verify-logs/<b>.run.json (webgpu)`.

Before launching a suite, the wrapper waits for a live LARGE wrapper in any
worktree. It prints one line with that process's pid and command and resumes
when the process exits. LARGE children (including nested baseline passes) do
not wait on their enclosing run. Simultaneous LARGE launches are ordered to
avoid mutual waiting. `--again` does not bypass this; the operator escape is
`VERIFY_NO_WAIT=1`. The process table is the mechanism, with no shared ledger.

A running LARGE's structured `CANDIDATE REAL FAILURE` verdict ends its declared
in-flight wait immediately. The owner evaluates the red and its relationship
to the diff; neither the lease clock nor continuing suite output justifies
waiting past that signal. This does not kill the runner or classify the red.

### Regression tiers (point 173)

A `feat/` point lands after the CHEAP GATE and its picture — `tsc`, lint, build,
unit, `audit-check.mjs` on a lockfile change, its own cheapest covering rung
(its `--section` block, or the whole suite where that suite declares none) and
the two-backend picture judgement — and nothing else blocks that merge. The
**both-backend LARGE runs once per bundle and at closing**, on `main`, after the
last merge; "The full regression is the BUNDLE's gate" below is the whole rule,
its measurement and its falsification criterion. The tiers:

| Tier | Command | Backend | Browser suites | Preview | What it really costs |
|------|---------|---------|----------------|---------|----------------------|
| **SMALL** (everyday gate) | `npm run test:small` | WebGPU (`voice` routed to WebGL 2) | `docs, board-layout, i18n, flow, health, events, collision, voice` — fast, low-flake, core coverage (doc/board/i18n consistency, the one E2E core loop, health/events/collision, TTS) | no | planned 7m 49s; not separately re-measured in September |
| **LARGE** (default) | `npm test` / `npm run test:large` | WebGL 2, then WebGPU | **all 26** — SMALL plus the heavier scene/geometry/screenshot suites (`world, handwriting`, the six `polish-*` theme suites, `communication, gamepad, touch, settings, invariants`), `startup` (the point-337 loading-picture freeze budget), `benchmark` (the in-game F8 measurement run), `report` (the F6 bug-report archive, whose PNG member is decoded and checked for real scene content) and `enrichments` (the wildlife/atmosphere staging, which carries the rotating family flakes) | yes | planned 80m 48s, **measured 115–121 min** (n=5, 09.09.2026) |

**Read the price before you start one.** `node scripts/verify/run-wait.mjs --plan
large` prints the planned expectation AND the observed band under it. The plan
sums §1's July per-suite medians and is a third short of the real thing; the band
is docs/picture-check-cost.md §7. It is a band to recognise an OUTLIER by — the
machine is shared and a second author was on it for part of the measured window —
so 118 minutes is inside it and 200 is not. Nothing fails on the band.

The band is printed only for the shape it was measured on: the five runs were
BOTH-backend, so a pinned `VERIFY_GL=webgl npm test` gets its planned expectation
and no band at all. An unknown price is reported as unknown.

Both tiers run the same Vitest + build + lint preflight. SMALL is a strict subset
of `DEV_SUITES`; keep it that way. New heavy or flaky browser scenarios join
LARGE only (they must not slow or flake the everyday gate).

The suite→tier→backend map itself is a **pure module**: `scripts/verify/tiers.mjs`
holds `DEV_SUITES` / `SMALL_SUITES` / `WEBGL_ONLY_SUITES` / `DEFAULT_BACKEND` and
the arg, suite, lane and backend-plan functions `run-all.mjs` drives, and
`scripts/verify/tiers.test.mjs` pins them in the Vitest layer (the subset rule,
the WebGPU default, the touch/voice lane, and that a bare LARGE run plans
WebGL 2 → WebGPU while a pinned `VERIFY_GL` / SMALL / a bare suite filter stays
single-backend). Change the map in `tiers.mjs` and this README together — never
only in the runner.

`scripts/verify/textureLeak.mjs` is the second such pure module: the verdict and
the per-kind survivor breakdown of the TRAA-toggle render-target gate in
`settings.mjs`, pinned by `scripts/verify/textureLeak.test.mjs`. Its lesson is
worth generalising (point 334): **a browser reading is only evidence at a steady
state.** The gate compared two raw `renderer.info.memory.textures` samples taken
600 ms after a toggle — but a rebuilt post pipeline allocates its render targets
only on the next RENDERED frame, and a headless page nothing forces to paint
falls to zero rAF ticks for seconds (36 frames per 600 ms while screenshots
flow, 0-2 once they stop). Sampling that dip as the baseline made a fully
disposed-and-rebuilt pipeline look like a +14 leak on WebGPU only. Any check
that samples a lazily allocated resource must force a frame and poll until the
reading repeats.

That reading is now a STANDING invariant, not one gate (point 295):
`src/render/renderLeak.ts` is armed in every DEV session before the first frame
and files each settled `renderer.info.memory` reading under a signature of the
levers that legitimately change the resident set — scene mode and settlement,
detail level, TRAA/SSAO/bloom, sun and fire shadows. A RETURN to a signature that
costs more render targets than before is a `console.error` through `devAssert`
(so every suite's console-error gate fails on it) plus an entry in
`window.__renderLeak.state()`. Two calibrations from the measurement, both worth
knowing before touching it: the first settled reading after entering a
settlement lands while the place is still building (Cairo: 18 render targets
where its steady state is 22), so a signature spends its first TWO readings
forming a high-water baseline; and the texture half is deliberately coarse with
a ratcheting baseline, because terrain, flora and settlement materials keep
streaming in — the render-target half carries the strictness. The bound and
settle logic is pure (`src/render/renderLeak.test.ts`); the live half is in
`settings.mjs`, which walks the transitions three times, asserts nothing trips,
then leaks six real render targets and asserts that it does. One thing to know
while WORKING on the pipeline: editing `src/render/Effects.tsx` to add or drop a
pass legitimately changes the resident set under an unchanged signature, so the
next transition reports a leak until the page is reloaded — `window
.__renderLeak.reset()` in the console clears the recorded baselines without one.

`scripts/verify/liveness.mjs` is the third: the main-thread block attribution
behind `voice.mjs`'s TTS cold-load gate, pinned by
`scripts/verify/liveness.test.mjs`. Its lesson is the point-334 one from the
other side (point 304): **a stalled picture is not a stalled thread, and the
system under test is not automatically to blame.** The gate used to measure the
raw gap between `requestAnimationFrame` timestamps and charge the TTS cold load
for it. On a quiet machine that read ~15 000 ms — and reproduced unchanged with
the TTS worker stubbed out entirely: it is the startup frame awaiting the
scene's shader-program links (`GLES2Implementation::GetProgramiv` →
`CommandBufferProxyImpl::WaitForGetOffset` in a CDP trace), one ANIMATION FRAME
spanning 15 s while a 50 ms `setInterval` kept ticking with a 63 ms worst gap —
the main thread was never blocked. So liveness is measured on a timer train
(no compositor involved) and each stall is attributed: the part covered by the
page's own frame callbacks is the renderer's and is reported, the rest is what
the gate binds. `VOICE_STALL_SELFTEST=5000` injects a real 5 s main-thread busy
loop into the cold-load window to prove the gate still bites.

`startup.mjs` (point 337) is the other side of that same coin, and it uses the
same module for the opposite verdict. The startup shader compile that point 304
correctly *excused* is itself the defect — a frozen picture is a frozen picture
however free the thread is — so this suite measures both trains from document
start and gates their MAXIMUM against the balance value
`balance.startup.pictureFreezeBudgetMs`, reporting the attribution split
instead of subtracting it. That matters because the defect has two different
shapes: on WebGL 2 it blocked the thread for 21 s inside two animation frames,
on WebGPU the thread stayed free (worst stall 1.0 s) while nothing was painted
for 12.4 s. `STARTUP_STALL_SELFTEST=1` restores the old blocking path through
the dev hook `__asyncPipelinesOff` and asserts the gate goes red — 17.5 s
(WebGL 2) and 6.7 s unpainted (WebGPU) against 2.7 s and 1.4 s with the fix on,
re-measured 27.07.2026 on a quiet machine. The attributed block stayed at
0.3-0.5 s throughout, which is exactly the number that must NOT be the one
gated; the full table is in `docs/acceptance-evidence.md` §14.

Its measurement window closes on the picture, never on a clock. A fixed tail is
a wall-clock guess of the very quantity being measured: on a slower machine it
ends mid-stall and under-reports the standstill the gate exists to catch. So the
window closes on `pictureSettled` (`liveness.mjs`) — a trailing stretch in which
the tick train never gapped and frames kept being painted, required to reach
BOTH edges of that stretch so the quiet tail of a freeze that just ended cannot
pass for a live picture. The predicate is pure and unit-tested
(`liveness.test.mjs`), including the case that it survives being stringified
into the page, which is how the suite runs it where the sample trains live.

The same run found that the suite's "neutral" first-gesture key had stopped
being neutral: F8 starts the in-game render benchmark (point 277), which swept
ten graphics configs inside the measurement. A verification's filler inputs need
re-checking whenever the game binds a new key.

`scripts/verify/animalShare.mjs` is the fourth: the decision layer of the
lurking-crocodile check in `enrichments.mjs` (design.md §19.16), pinned by
`animalShare.test.mjs`. Its lesson (point 382) is about what a pixel check is
allowed to compare against: **judge a picture by something IN the picture, never
by a hand-set number.** The check asked whether a lunging crocodile reads as an
ANIMAL rather than as water, and answered it with an absolute channel delta
between two rect means against a threshold of 45 — so it decided on the second
decimal of a colour average, read 44.2 and 44.6 in one evening on a quiet
machine, and 37.5-45.7 across fifteen frames on both backends — landing on the
passing side of its own 45 exactly once. The picture was never in
doubt; a mean over the rect dilutes the body with the water beside it, and the
dilution moves with the projection. The replacement measures the share of a rect
whose colour sits further from that frame's OWN water colour than a fixed
multiple of the water's OWN spread: scale every colour distance by any factor
and the share does not move, so brightness, exposure, backend and zoom cannot
flip the verdict. The criterion is written once and the check FEEDS IT THE
HIDDEN FRAME, asserting it still says no — a threshold that only ever sees
today's good picture has no proven teeth.

Its second lesson is about staging. Half the spread was not the measure at all:
the traveller drifts downstream for a wall-clock-dependent stretch after the
jump, and the staging's water-cell search starts from wherever he ended up, so
one run sampled the falls' foam as its water reference and another the "Unknown
waterfall" map label as its water. **A check that stages a scene must pin what
the scene depends on before anything can move it** — the drift freeze moved to
the jump, and three separate sessions then staged the identical cell and rect.

### Running ONE section of a suite (point 566)

```
npm test -- enrichments --section=crocodile-hidden   # one block, not the pass
node scripts/verify/run-all.mjs enrichments --section=nope   # names every section
```

Repairing a single check used to cost a whole suite pass. Measured 08.08.2026 on
point 342: the feature took 22 minutes, the remaining four and a half hours were
verification — and two of the three repair commits repaired the CHECK, not the
game. Each replayed `enrichments` whole (251 checks, >17 min on the WebGL 2
lane), then again on the second backend.

A name filter on `check()` buys nothing here: the suites are linear scripts —
boot, jump, wait for herds, assert, jump on — and the cost is the navigation, the
waits and the screenshots, not the assertion. So the skippable unit is a
**section**: a named block that owns the setup it needs plus its checks. The
`// --- … ---` comments were already those boundaries; `section('<slug>')` in
front of each turns one into a declaration.

**WHAT THE RUNG COSTS, measured 09.09.2026 (docs/picture-check-cost.md §7).**
Sixteen `polish --section=<name>` runs took **0.2–7.4 min, median 2.9** together
0.8 h; the six WHOLE `polish` passes in the same window took **9.9–61.5 min,
median 55.2**, together 4.5 h. That is the same localised finding for **about a
nineteenth of the time** on the medians. Both figures are `polish` alone —
nothing timed another suite's sections, so `--plan` prints the WHOLE suite's
expectation and says which suite the band did not cover rather than scaling a
fraction nobody measured.

That is the price, not a new rule: a `--section` run is stamped PARTIAL by
`sections.mjs` and `runVerdict` refuses it as coverage whatever its exit code, so
the repair loop is cheap and the acceptance run stays whole.

### The ladder is ENFORCED where runs start (point 1086)

```
npm test -- polish-settlement                       # refused while its file carries an edit
npm test -- polish-settlement --section=town-plan   # the rung — never refused
npm test -- polish-settlement                       # admitted once that rung is green
npm test -- polish-settlement --no-ladder "<why>"   # the escape, recorded with the run
```

Point 595 wrote the ladder down, so it was climbed by whoever remembered it.
Measured 09.09.2026 on point 1065: one session used the FULL pass as its
debugging loop — four runs, roughly 2.5 machine-hours, for a defect two section
runs then found in four minutes. Nothing refused any of it, while
`render-verify-guard`, which accepts only a full covering run, said "not
verified" after every edit and was read as the next command.

So both entrypoints ask `ladder-core.mjs` before they spawn anything, and
**refuse a full browser pass while the files that suite covers carry edits — or
a merge — newer than the newest GREEN narrower run of the same material.**
`run-logged.mjs` asks it, and so does `run-all.mjs`, which this document
documents as an ordinary command and which for a while answered to nothing at
all: the mechanism was missing from the command the house actually uses. The
question is asked ONCE per run — the wrapper marks the child environment, so the
escape it consumes is never overruled below. The coverage question is answered by the
work order's own diff→suite mapping, so it moves with TASKS.md and not with a
list here. The refusal prints the section commands to run instead; the picture
gate's own refusal now says the covering run is what the point owes at its END.

Two halves the night of 10.09.2026 added, because a rung that lies is worse than
no rung:

- **A merge ages the rung exactly as an edit does.** Two merges landed at ~23:35
  after the last green `adult-errands` rung, that rung was never re-climbed, and
  the pass at 01:13 failed on exactly its material.
- **A rung whose subject is cast rarely must measure what the suite measures.**
  Alone, `adult-errands` always saw enough errands; inside the pass it saw ONE,
  fetch phase 33 of about 2000 ticks. Either the section sizes its window so both
  runs measure the same thing, or it declares `nonPredictive('<check>', '<why>')`
  beside the check — the narrow PASS then says so on its own line, and the ladder
  never counts that rung as climbed. It does not refuse the pass either:
  enforcing a rung that lies buys false confidence instead of time, so the ladder
  steps aside and the waiver is recorded with the run. **A non-predictive reading
  REPORTS but does not set the exit code** — that half is point 1127's, already
  shipped: the declaration reaches the count, so the check no longer reds the
  very pass it declared itself meaningless in, and it keeps its full force
  standalone. Referred to here, never re-built.

#### A rung that saw nothing gives no all-clear (point 1136)

`nonPredictive` above is the FALLBACK, and it was the wrong first answer: it
declares, once and for all, that a reading cannot be trusted, and then nothing
ever measures whether it could. The cheaper and provable way is to **create the
rare situation and say how often it was really reached**:

1. **The check creates its own subject.** `adult-errands` no longer waits for
   the village to send a water carrier — one errand runs at a time and it waits
   its turn behind two digging situations, which is why a fixed window saw many
   alone and ONE inside the pass. `window.__placeCastErrand('water-out')` puts
   the village's OWN casting queue back on the water whenever no carrier is out.
   It stages nothing: whether the situation is castable, who is free, where the
   two of them stand and every phase afterwards stay the game's, so a casting
   that stopped working still goes red. A separate check proves the creation
   reached its subject, rather than leaving every reading below it quietly at
   zero.
2. **The subject count decides a THIRD verdict.** A subject-dependent check
   hands `{ subjects, minimum, what }` to `check()` beside its assertion. Below
   the named minimum the line reads `NOT-COVERING`: counted as neither a pass
   nor a failure, in a narrow run exactly as in the whole suite, because a
   non-measurement is a non-measurement in both. The observed reading is printed
   beside the count and decides nothing — the question stays OPEN. Above the
   minimum the check decides normally and still prints what it saw, so nobody
   has to take a green on trust. `coverageVerdict` in `sections.mjs` is the pure
   decision; the run names every open question again beside its verdict, and
   `run-all.mjs` and the digest carry those lines out like the PARTIAL banner.
3. **Where creation is impossible**, the section gets the tick and seed budget
   of the full run so rung and suite measure the same thing — and if the rung
   then costs more than it is worth, it is deleted without replacement and the
   check stays the bundle's business. `nonPredictive` remains for that case.

This is an EVALUATION, not a guard, and its scope is the measured
subject-dependent checks — it is not spread over every suite. One fixed scenario
does not replace natural variance either, which is why the broad closing run
stays as it was.

Everything fails OPEN. A ladder that cannot read the tree (no `main` to compare
against, an unreadable ledger, a missing mapping) lets the run start and says so.
On `main` only uncommitted work counts as an edit, which keeps a fresh clone and
CI free.

- `scripts/verify/sections.mjs` is the pure module (pinned by `sections.test.mjs`):
  `listSections` reads the declarations out of the suite SOURCE — no hand-kept
  list to drift — and `resolveSelection` decides what a request means.
- The runner validates the name **before** it builds or boots anything and
  refuses an unknown one naming every section that exists. A typo must never boot
  a browser, assert nothing and exit 0.
- Every `PASS`/`FAIL` line carries `[--section=<slug>]`, appended after the
  detail so the check's NAME (and with it the red ledger and the baseline
  classifier) is unchanged — a failing check thus prints the argument that
  re-runs it alone.
- **The recorder takes that tag back off, and keeps it (point 1018).**
  `separateResultSection` splits the printed line at tap time into the
  MEASUREMENT and the section that produced the tag, and the red is stored with
  `section` as its OWN field. A `RED_CHARGES` entry therefore matches the
  measurement alone, and no reader recovers a name out of durable text: the split
  is made from the gate's live value, so a value merely SHAPED like a tag — any
  other section's name, or a bracket a check printed itself — stays in the
  measurement, and a check that prints a tag shape of its own keeps it because
  only the FINAL suffix comes off. THE ONE CASE THAT REMAINS is a kept line the
  suite never tagged — an `ERR:` line, which no printer appends to — whose own
  text ends in exactly the live section's ` [--section=<slug>]`: the separation
  reads the live gate, not the printer, so it takes that suffix off a line
  nothing appended it to. Contrived, but reachable, and named rather than
  papered over. A record written before that change carries no `section` and
  keeps its old detail.
- **A `--section` run is PARTIAL and is never coverage.** The run recorder stamps
  `partial` on the record from `VERIFY_SECTION`, and `runVerdict` refuses it
  whatever the exit code, so `render-verify-guard` cannot be cleared by one. This
  is the repair loop; acceptance and closing runs stay whole-suite.
- **A selected section that never EXECUTED fails the run.** `listSections` reads
  the source as text, so a name surviving only inside a comment (or behind a
  branch nothing reaches) would otherwise boot a browser, assert nothing and
  exit 0. The suite checks `sections.unrun()` at its end and fails on it: a green
  that proves nothing is the one outcome that would make this mechanism
  dangerous.
- Sectioning a further suite is additive: wrap each block in
  `if (section('<slug>')) { … }` and give each block the jump/wait it inherited
  from the one before. A suite that declares none keeps working unchanged and
  refuses `--section` with that reason.
- **Which suites are sectioned (point 595 finished what 566 began).** Every
  browser suite is, except two that are ONE measurement each and would gain a
  single section naming the whole file: `startup` (one liveness window across the
  whole load) and `benchmark` (one F8 sweep, which every check afterwards reads
  out of the same report). `docs` drives no browser at all. `invariants` is
  sectioned by ROUTE STOP, and its declarations therefore SELECT a stop rather
  than wrap a block — the two invariants are judged over the driven route at the
  end, so a partial run judges them over the stops that ran.
- **A partial run must not damage the runs after it.** `voice` records the TTS
  asset cache (point 88) and seals it as COMPLETE at the end; one section asks
  for a fraction of the assets, so the seal is skipped on a partial run
  (`sections.partial`) — otherwise the cheap rung would make every later STRICT
  run abort on a gap it created itself. A suite that WRITES a shared artefact
  owes the same check.
- **A section is a BLOCK SCOPE, so anything two of them share lives ABOVE
  them.** A helper declared inside one block is invisible to the next, and
  nothing says so until the browser run reaches the call: `pinFamily`, declared
  in `calf-predation-drama` and used from `coastal-walk-off`, aborted the whole
  `enrichments` pass after 176 of 251 checks — 27 minutes to find. That class is
  now caught in the FAST layer: `.oxlintrc.json` arms `no-undef` over
  `scripts/**/*.mjs` (with the browser AND node global sets, since these files
  carry `page.evaluate` callbacks), so `npm run lint` refuses it in a tenth of a
  second, and `scope.test.mjs` keeps the rule armed by running the real config
  over a fixture of exactly that shape.
- **The delegation brief ROUTES a render point here (point 595).** The rung
  existed and was unused: checked 09.08.2026, `--section` appeared in this file
  and in `tiers.mjs` and nowhere else — in no brief, no agent prompt, no rule
  text — and not one recorded render-verify run was partial. So
  `scripts/point-brief-core.mjs` carries the VERIFICATION LADDER in the brief of
  every point whose spec can move a picture: section → suite → whole set while
  repairing, the full fast gate and the cheapest covering rung as the proof
  ("What finishes a `feat/` point" below), the both-backend picture proof once, on `main`-merged-into-the-branch, with the verified
  `git HEAD` reported. It is a building block of the brief, not a paragraph
  somebody has to remember.
- **And the brief NAMES the check set, with its sections (point 598).** The same
  brief carries a generated ORIENTATION: the paths the spec itself names with
  each file's own header line, what lives in their directories, and — read from
  the work order's own `Diff → browser-suite mapping` paragraph — an ITERATION
  CHECK SET of suite/`--section` pairs, one per covering suite, with the
  whole-suite final proof stated separately beneath it so the cheap rung can
  never be read as the acceptance. The set follows the CURRENT DIFF where the
  branch already has one and the spec's prospective paths before that, and says
  which of the two it used. All of it is read from the tree at generation time
  (`readTree` and `currentDiffPaths` in `scripts/point-brief.mjs`), so it cannot
  go stale, and all of it is framed as a HINT: the spec decides what changes,
  the block only says where to look. An unknown name lists the real ones, so
  `--section=list` is the way to see a suite's blocks without booting anything.
- **The one recurring defect is a section that does NOT own its setup**: it
  reads a scene the block before it staged, so it passes in the whole run and
  fails standalone. Where blocks genuinely share one staging they belong in ONE
  section; where they do not, the section repeats the jump itself. Prove it by
  running every section alone once and diffing its checks against the whole
  run's — that sweep is how `calf-jitter` and `elephant-trampling` were caught.
- **`polish` is split by THEME (point 1129).** Its sections live in six suites —
  `polish-panorama` (Giza skyline, panorama wildlife and footing, port skylines,
  travel capture, Sphinx, Giza site), `polish-speech` (speech notes, guessing,
  Ctrl labels, chief and drummer, the given artefact), `polish-settlement` (town
  plan, orientation, season, fabric, dress, fire shadows, edge, stone step,
  eaves), `polish-children` (tag, catch, motion, bank round, boulder),
  `polish-villagers` (gestures, canoe, mute shore, wedged adults, encounters,
  former well, doorway, stations, loom, errands), and `polish-villager-figures`
  (carried water jar, water stand, steadying palm, pounding, dress, walk,
  figure micro-structure, and opt-in garment inventory and acceptance). Both
  village themes run on WebGPU and WebGL 2. Each has its own wall timeout.
  Every section kept its name, its checks and its frames. The boot, the frame shutter,
  the console-error gate and the shared helpers (`check`,
  `nextFrames`, `stepUntil`, `goToPlace`) and `probeSilhouetteFooting` live in
  `_polish.mjs`, whose top-level await boots the page; each theme calls
  `finishPolishSuite()` last. An edit to `_polish.mjs` is prologue for all six
  themes. All six together are the whole former `polish`, and need
  `--no-ladder "<why>"` as any multi-suite run does.

### A red repeats its OWN rung, never the whole proof (point 1126)

```
npm test -- polish-settlement                       # refused while its last whole run is red
npm test -- polish-settlement --section=town-plan   # the block that red named — the rung
npm test -- polish-settlement                       # admitted once that block is green again
```

The rule above ages a rung by EDITS and merges. That leaves the case measured on
14.09.2026 wide open: a whole pass goes red, nothing is edited, the ladder
answers FREE, and the whole proof starts again. On that one day the repository
spent **599 minutes of verification wall clock in 28 runs**, practically all of
it on one point — five two-backend LARGE runs, two of which ran 159 and 208
minutes to exit 1, while every red check had PRINTED the block that re-runs it
in a median of 2.9.

So the last WHOLE run of a suite has to have its red blocks re-run green before
another whole pass may start (`unrepairedReds` in `ladder-core.mjs`, from the
render-verify ledger's own `reds[].section`). The refusal prints those
`--section` commands. **It fails open wherever it could not name one** — a
crashed or non-terminal run, a red carrying no block (a console error, an
unsectioned suite), a red already CHARGED to an open work-order point, which no
green rung could ever clear — because a refusal an author cannot answer by
working costs more than the run it saved. `--no-ladder "<why>"` waives it and
records what it waived.

### The diagnosis runs on the block, the PROOF stays whole (points 1126, 1135)

Two mechanisms re-asked a red's one question — transient, or defect? — and both
asked it by replaying the whole suite. Inside the last LARGE run of 14.09.2026
`polish` ran FOUR times at ~28 min each: first pass, flake retry, two baseline
passes on the merge base.

**Point 1135 deleted three of those four.** The flake retry is gone entirely and
the baseline passes no longer run inside a pass at all — the classification is a
lookup in the charge ledger (below). What remains of this section is the HAND
diagnosis, and it is still narrowed to the block:

- **The baseline classification** (point 294), run BY HAND when a red is
  genuinely in doubt, runs each of its passes on the blocks the red checks
  named rather than on the suite. Its died-early yardstick (point 418) is
  re-measured on the same blocks, and answers "unknown" rather than wrong when
  the failures arrived as bare `--failed` names with no output to count.

`narrowDiagnosis` in `sections.mjs` decides it, and **refuses the narrowing
wherever the narrow reading would not be the suite's**: a red that names no
block, a check the suite declares NON-PREDICTIVE (point 1086), or a red spread
over half the blocks, where paying the boot prologue that often costs more than
the one pass. This narrows what is ASKED, never what is CREDITED — a `--section`
run is PARTIAL, and the covering proof stays whole and unfiltered.

### The full regression is the BUNDLE's gate, not the feature's (point 1134)

**What finishes a `feat/` point.** The cheap gate plus the picture — and the
list is exhaustive, so that nobody has to guess what blocks a merge:

| The gate | When |
|---|---|
| `npm run typecheck:test` / `tsc` | always |
| `npm run lint` | always |
| `npm run build` | always |
| `npm run test:unit` | always |
| `node scripts/audit-check.mjs` | only when the lockfile changed |
| the point's own CHEAPEST COVERING rung | always — its `--section` block, or the whole suite where that suite declares no sections (`startup` and `benchmark` refuse `--section`, and `docs` drives no browser, so the suite itself IS their cheapest rung) |
| the two-backend PICTURE judgement | always for a change that can move the picture |

**Only that gate blocks the merge.** The both-backend LARGE is not part of it.

**Why.** Measured over 01.09.–15.09.2026: **40** merged `feat/` branches, **103**
recorded verification runs, **49** of them carrying FAIL lines or a non-zero
exit — and **not one clean case** of "a feature broke standing functionality and
only the full regression found it". The 49 reds were pre-existing (point 1065
spent 23 full LARGE runs / 16.2 machine-hours without a single red touching its
own work), load or flake (1072 printed `REAL REGRESSION (green on baseline, red
now)` and was 3 of 3 green on a quiet machine), test defects (1126, 1127,
`run-wait` calling healthy runs hung), or the single branch suspicion 1056, whose
trail led to a latent defect reported on 07.09. and landed as point 1131. The one
escape onto `main` in the whole window was a type-check error, caught by `tsc` —
the cheapest gate there is.

**Where the LARGE runs instead.** Once per bundle, **on `main`, after the last
merge**. The bundle tree IS `main`: no integration tree and no test tree is built
for it — that would be exactly the workflow abstraction CLAUDE.md §2 forbids, and
it would also cost the merge a second time. A temporarily red `main` is covered
by CLAUDE.md §7.2 and by there being exactly one owner.

**Where the bundle boundary is.** A prose trigger, deliberately no automatism. A
bundle closes as soon as ONE of these holds:

- three to five finished points,
- three days, or the end of a day,
- a point touches a core area,
- a demo or a release is due.

There is **no minimum bundle size**: a single finished point may keep its own
closing run, and no finished branch waits for an unfinished large bundle.

**What is NOT bundled.**

- **Core touches** — the tick loop, the scheduler, the save format, the
  renderer/backend binding. This is a prose list, and it grows only after an
  actual core red, never on suspicion.
- **Branches touching the same suite or subsystem**: where one branch's red would make the other's result
  unreadable, the shared run buys a cheaper answer nobody can attribute. Run them
  separately and say why. A diff argument may add a single further case.

**Every merge re-climbs the rung.** After every merge of `main` into the branch,
every conflict resolution and every further change, the affected rung is climbed
AGAIN, and `tsc` runs on the ACTUALLY merged state; an older branch green does
not count. The bundle run starts only once every intended merge has happened.

**The picture stays with its point.** The two-backend picture judgement is made
per point, on its own branch, before the merge. It is never shared, bundled,
moved into the bundle run, or replaced by a bundle picture — point 1126's "never
one PICTURE" is unchanged by this point. A picture is a judgement about what a
change LOOKS like, and a bundled tree cannot say which change produced a frame.

**A red bundle run rolls nothing back.** A merged point stays merged. The red is
attributed under CLAUDE.md §7.2 or filed as its own point, and it is **never**
charged to "the bundle" — a bundle owns nothing and closes nothing. Attribution
runs over the diff, the section rung, and `git bisect` across `main`'s merge
commits; never over a second tree. An interaction with no single owner gets an
integration point that NAMES its participants. "Never over a second tree" is
about not BUILDING one to hold the bundle: `baseline-classify.mjs` below still
re-runs a red's own blocks in its detached read-only baseline checkout, and a
bundle red asked by hand names the merge commit it measures against (`--ref`)
rather than a merge base, which on `main` would resolve to the commit under
test.

**The lead figure is wall clock per point**, read once per bundle from the
`run.json` files rather than estimated: the target profile is point 1112
(regression exactly once, zero side effects), the counter-profile is point 1056
(599 min in 28 runs). Machine time and wall clock stay separate numbers.

**FALSIFICATION.** This rule falls back to "per feature" the moment ONE clean
case appears: a branch broke standing functionality and only the full regression
found it. Re-measure after 40 further merges.

**And the measurement limit is passed on with the rule**, because a number that
outlives its caveat is how one window's reading becomes a house rule nobody can
argue with: "zero cases" is the result of ONE window, 103 runs are not an
independent sample, 49 red runs are not 49 defects, and points 1065 and 1131
travel along as counter-evidence.

**The closing run record survives the worktree.** A branch's `run.json` files
live in its own git-ignored `local/verify-logs/`, so they used to die with the
worktree the landing removes — which is why the measurement above had to be
reconstructed by hand. `scripts/land-point.mjs` now COPIES the landed point's own
run records into the main checkout's `local/verify-logs/` inside the existing
merge step. It is a `cp`, not a ledger: nothing reads it but the next person
measuring.

## A spawn that never ran is not a rejection (points 573/606)

Two rules, both from one defect. `scope.test.mjs` resolved its linter as
`resolve(process.cwd(), 'node_modules/.bin/oxlint')`, which does not exist in a
worktree — and the suite lied in **both** directions: its ACCEPT cases went red
for the environment (five per worktree run, which teaches the pool to discount
red), while its REJECT cases stayed **green**, because a spawn that never started
exits non-zero exactly like a tool that ran and refused. A lint rule the suite
exists to keep armed could have rotted away unnoticed.

1. **Resolve through `scripts/local-bin.mjs`**, never through `process.cwd()`.
   `findLocalBin(name)` walks up from the checkout, then reaches the MAIN working
   tree via git's common directory (a worktree outside the main checkout has no
   ancestor holding `node_modules`), then falls back to PATH; nothing found is
   REPORTED by `describeMissing` — the tool and every directory searched — not
   guessed. Where a red would only mean "this machine has no linter", the case
   SKIPS with that reason printed: a red must mean a defect.
2. **Establish that the process RAN before reading its exit code.** `didRun()`
   takes a spawn result and an optional `expect` shape for the tool's OUTPUT
   (never its NAME — the shell says `oxlint: not found` too), and `NOT_RUN()`
   words the failure identically everywhere. Any "it rejected" assertion goes
   through a helper that checks the run FIRST, so a missing binary reports itself
   instead of being counted as a verdict.

`scripts/verify/spawn-assertion-gate.test.mjs` keeps rule 2 from coming back: it
reads the test files, and a negative exit-code assertion about a spawned process
that nothing in its case establishes as having RUN turns it red. It is a pure
gate in the fast layer — the same build as the frame-subject gate, not another
Stop hook. Satisfy it by asserting something POSITIVE about that spawn's output
(`toContain` on its stdout/stderr) or by going through `didRun`; a `.not.toContain`
proves nothing, because empty output satisfies it.

## Is the machine QUIET? — before the run (point 296)

A timing verdict taken under load is not evidence. On 27.07.2026 that cost three
invalid runs and one wrong conclusion: `enrichments` was run while a full unit
run and two agents shared the machine, reported two failures, reported a
DIFFERENT one on the retry, and was called "a real failure, not a flake" — the
same suite was green on a quiet machine in exactly those checks. The same day, a
unit run produced four `Test timed out in 5000ms` failures in tests that pass in
582 ms alone; the cause was a dev server from an earlier verify run that nobody
had shut down.

So `run-all.mjs` reads the machine ONCE, before the preflight, through the pure
module `machine-load-core.mjs` (probe in `machine-load.mjs`, pinned by
`machine-load.test.mjs`). Three things are read: the CPU busy DELTA over a short
window, the GPU engine utilisation, and the process table — for another verify or
vitest run, a build, a vite dev/preview server, or an automation browser. The
run's own process tree is excluded; **a sibling is not**, because a second agent
under the same session is exactly the load worth seeing. Each leftover is reported
once per process TREE (raw, one dev server counts as two and one headless browser
as five), ours first, with the `taskkill`/`kill` line that ends it.

**The GPU is read because it is what these suites actually compete for (point
386).** The process table deliberately ignores a person's ordinary browser — right
for CPU work, wrong for the device the render suites draw with. A video is decoded
and composited on the GPU while the CPU stays near idle, and on the evening of
27.07.2026 the probe reported "QUIET, CPU 4 %" during exactly such a session and
was believed. On Windows the per-adapter engine counters (the ones the task
manager's GPU graph is drawn from) are readable without a new dependency: the
per-process rows of one engine are summed, the engines are then MAXed rather than
summed, and the pid never leaves the parsing function. The report says a number
and its consequence — `GPU 44 % — a video or another 3-D application is using the
device` — and nothing about which application it is or what the person has open.
The bar sits lower than the CPU's (20 % / 55 % against 35 % / 70 %) because a GPU
is a serialised device: another client's steady fifth is queue time our frames
wait behind. Where no such counter exists the probe SAYS so and the machine is
`unknown` — never quiet on an unmeasured device.

| Level | When | Effect on a pick containing `settings, enrichments, polish-*, startup, voice, benchmark` |
|---|---|---|
| `quiet` | CPU below 35 %, GPU below 20 %, nothing of ours running | run; its verdict is evidence |
| `busy` | CPU ≥ 35 %, GPU ≥ 20 %, or ANY leftover — an idle dev server counts, its damage is invisible to a CPU reading | run + FLAG (default), or defer |
| `loaded` | CPU ≥ 70 %, GPU ≥ 55 %, or a competing verify/vitest run | run + FLAG (default), or defer |
| `unknown` | the probe could not read the machine, or the GPU counter was unavailable | run; reported as unproven, never as quiet |

The label at the END of the run is asymmetric, and that asymmetry is the content:
**load produces false REDS, not false greens.** A green under load still counts —
under GPU load too; the new signal labels, it never blocks and never voids a green. A
red from a timing-sensitive suite under load is `UNDER LOAD — NOT AUTHORITATIVE`
and prints the command to re-run it alone. A failure with no red suite (a broken
build, a lint finding) is left unlabelled — load did not cause it, and a label
printed where it does not belong stops being read.

**This project's own leftovers HALT the run (point 567).** A verify suite, Vite
server or automation browser from ANY checkout — the main tree or a registered
worktree, matched by command line or working directory — stops the run before
its first frame (exit 4), naming the pids and the kill command.
`--on-load=proceed` runs anyway and marks the result `TAKEN UNDER KNOWN LOAD`.
`batch-doctor --repair` sweeps the same leftovers from every checkout.

```
node scripts/verify/machine-load.mjs         # ask first: exit 0 quiet, 2 not quiet
node scripts/verify/machine-load.mjs --json  # same, machine-readable
npm test -- large --on-load=defer            # skip the run instead of flagging it
npm test -- flow --on-load=proceed           # run beside own leftovers, result marked
VERIFY_ON_LOAD=off npm test                  # switch the check off entirely
VERIFY_LOAD_FORCE=loaded npm test -- docs    # self-test the wiring on a quiet machine
```

This is the half that acts BEFORE a run; "Triaging a RED run" further down reads
a red AFTER it — one phenomenon from two ends.

### The PUSH GATE asks the same question (point 389)

The pre-push gate predates this rule and used to consult nothing, so it measured
the machine as much as the code: on 28.07.2026 `npm run test:unit` passed standing
alone, three times, while the same command inside `pre-push-gate.mjs` went red and
refused the push, on a machine the probe called "UNDER LOAD, CPU 45 % across 16
cores" because two delegated agents were working.

It now applies the asymmetry the suites apply. On a RED it reads the level through
this probe; if the machine is not quiet it re-runs THAT step ONCE and uses the
second result. Nothing else moves — a red on a quiet machine still blocks
immediately, a step that fails twice blocks whatever the machine says, and there
is no skip, no warn-instead-of-block and no bypass. Every retry PRINTS what is
being re-run and why, and the verdict line carries it too (`unit was re-run once
after a red taken under load` / `unit was red on BOTH runs — the re-run did not
clear it, so it blocks.`),
because a silent retry would hide a real intermittent defect. The decision is pure
in `pre-push-gate-core.mjs` and pinned in `pre-push-gate-core.test.mjs`.

**Where the reading is taken, and what it costs.** The probe is a SNAPSHOT, and a
red produced while a neighbour was building can be followed a second later by a
quiet reading. So on the FULL gate a reading is also taken BEFORE the first step
and the WORSE of the two decides (`worseLoad`) — a machine seen busy at either end
was not quiet while the step ran. On the LIGHT gate it is not: measured
28.07.2026, the probe costs 2.6 s while `lint` runs in 0.5 s and `audit` in 1.6 s,
so a pre-reading would more than double a feature-branch push (agents push per
commit) to catch a spike that cannot hide inside a half-second run. `build` and
`unit` are the minute-long steps a whole storm fits inside, and there the same
2.6 s is noise. A green push pays for no probe at all on the light gate, and one
on the full gate; the re-run itself is timed and printed, so its cost is measured
rather than assumed. An unreadable probe reports `unknown`, which buys a re-run —
never quiet, never a certified red. A level the wrapper does not recognise is said
out LOUD and treated the same way: a silently drifted `--json` contract would turn
"a quiet red blocks immediately" into "every red buys a retry" on every machine
with nothing red to notice it, so the shape is pinned by a test that runs the CLI
with `VERIFY_LOAD_FORCE=busy` (asynchronously — a `spawnSync` inside a vitest
worker starves its own `onTaskUpdate` RPC and reddens the whole run).

### The gate also counts HOW MUCH ran (point 404)

A red run is not the only broken run. On 28.07.2026 one unit run reported **3546
passing tests while 34 test FILES had failed to load**; the run an hour earlier
had **4214 tests over 153 files**. A damaged dependency tree — a platform package
missing its entry file — makes whole suites unloadable, and an unloadable suite
does not fail: it VANISHES from the totals, so the report reads *greener* than a
red run. The same night the tree was destroyed outright (`node_modules` in the
main tree went empty when stale worktrees were removed, and the build failed with
"tsc is not recognized") — the same failure class, one step louder. Nothing in the
chain compared the number of EXECUTED files with the last known state, so every
gate waved it through; it was noticed only because a review agent could not start
the tests either and said so.

So the gate now captures the unit step's output as well as printing it, reads its
`Test Files` / `Tests` summary, and compares the file count with the **last green
run's own count** — never a hard-coded number, which would rot with every added
suite. The baseline lives in `.claude/pre-push-gate-state.json` (git-ignored, per
CHECKOUT: each worktree keeps its own baseline). Both numbers appear in the
gate's own line — `unit ran 153 files / 4214 tests` — so the size of the evidence
base is visible on a green push too, not only when it blocks.

#### The discriminator is on DISK, not in the memory

The first version of this gate blocked **once** and recorded the lower count as
it blocked, telling the pusher to run it again. That waves through exactly the
failure it exists to catch: a damaged tree drops 153 files to 119, push #1
blocks and records 119, push #2 — the tree *still* damaged, 34 suites still
invisible — passes, because 119 === 119. Nothing distinguished "understood and
deliberate" from "retried without fixing", and in this repository most pushes
come from autonomous agents whose natural reaction to a red gate is `npm ci` and
another push (four-eyes finding, verified at the extreme: a shrink to zero
recorded a baseline of zero, and the next zero-file run passed).

So the executed count is compared with the **checkout** first. A suite genuinely
DELETED leaves the tree; a suite that could not LOAD is still lying in it. The
gate walks the roots of vitest's own include globs (`src/`, `scripts/` — mirrored
in `TEST_FILE_PATTERNS` and pinned identical to `vitest.config.ts` by a test) and
counts the files present; `node_modules` is never descended, because the one
moment this number matters is the moment that directory is the broken thing.

| This run | Verdict |
|---|---|
| more files than the last green run | passes, baseline advances |
| the same | passes |
| fewer files, and **just as many on disk** | passes — the suites are gone from the tree; the baseline follows the deletion down, no second push needed |
| **files on disk that did NOT run** | **blocks**, naming the difference — regardless of the baseline, and records nothing |
| fewer files, tree **not countable** | **blocks** — it is unknown whether they were deleted or failed to load; records nothing |
| no baseline recorded | passes and records — *unless* files on disk did not run, which is how a fresh clone off an already-damaged tree is stopped from recording a poisoned-low first baseline |
| summary unreadable | passes, compares nothing, records nothing |
| the unit step itself was red | already blocked; its count is not taken as a baseline |

A block is therefore **not** cleared by re-running: it is cleared by repairing the
tree, or by pushing once with `HOA_ACCEPT_TEST_FILE_DROP=1`, the deliberate,
named second escape hatch — recorded in the state file as an `acknowledgedDrop`
block (`from`, `onDisk`, `at`, and `from: null` where there was no baseline at
all) so a waved-through drop stays auditable rather than looking like an ordinary
green. The state file is written through `scripts/atomic-write.mjs`, so a torn
write cannot garble the JSON into "no baseline at all".

The comparison, the glob translation, the parse (colour escapes and all) and the
state shape are pure in `pre-push-gate-core.mjs` and pinned in
`pre-push-gate-core.test.mjs`, which also greps the wrapper to prove it actually
asks the question; a garbled summary yields nulls and never throws.

#### When a green run exits non-zero

The parse is also what lets the gate recognise a runner that **died** rather than
a test that failed: a complete summary naming no failure, beside a non-zero exit.
Measured three times on 28.07.2026 — every test passing, exit 1, on a
`[vitest-worker]: Timeout calling "onTaskUpdate"` under constant load from
parallel agents. It still blocks (a run that could not finish proved nothing),
but the verdict now names what was *observed* instead of asserting a cause. The
old line "failed TWICE — the load was not the cause" was simply false: the load
never went away between the two runs.

### The COMMIT-MSG hook: a rescue must not start CI (point 408)

The third versioned hook (`scripts/git-hooks/commit-msg`, wired by the same
`npm install` as the other two) runs `commit-scope-guard.mjs --message` — the
message half of the guard whose file half runs at `pre-commit`. It exists
because of one night on `feat/300-gait-matches-speed`: a delegated agent was
killed mid-build, its uncommitted work was committed and pushed at once
(durability first — nothing may stay only local), CI ran on that half-finished
state, went red, and mailed the repository owner. The follow-up commit was
green and `main` was never red; the whole cost was one failure mail for a state
nobody claimed was finished.

The fix is a commit-message convention, not a workflow change. A RESCUE commit
carries `[skip ci]` in its **subject**, which GitHub Actions honours for push
events, and a `Rescue: <what was interrupted>` trailer:

```
Keep the interrupted gait work [skip ci]

Rescue: agent killed mid-build; the next commit finishes and runs CI.
```

**Both halves or neither** — that is the whole design. A rescue trailer without
the marker still starts a CI run on a half-finished state, so it is refused
naming the marker; a bare
`[skip ci]` silently skips a real gate, so it is refused naming the trailer —
and with it every other spelling GitHub honours, anywhere in the message:
`[ci skip]`, `[no ci]`, `[skip actions]`, `[actions skip]`, and the unbracketed
`skip-checks: true` trailer that reads like nothing at all. Only the SUBJECT
marker satisfies the rescue half, because that is the placement the convention
states and the one a log line shows. An ordinary message is untouched, and a garbled or
unreadable one blocks nothing: the decision is `evaluateCommitMessage` in
`commit-scope-guard-core.mjs`, pure, fail-open and pinned in
`commit-scope-guard-core.test.mjs`, which also drives the guard over a rejected
and an accepted message so the wiring is proven by running it.

Durability is untouched: the commit still exists, still pushes, still survives
the session. Only the run is skipped — and the NEXT commit on that branch, the
one that finishes the work, carries neither marker nor trailer and runs CI
normally.

The timed cross-lane authoring applies that distinction mechanically. Every
author-written checkpoint and the pre-run commission receipt use the rescue
pair, so its two-minute pushes start no disposable CI chain. Only after the
author process exits cleanly, leaves a clean tree and reports `test:unit`, build
and lint green does the wrapper add one unskipped completion commit. A killed or
malformed run gets no completion commit; its pushed history therefore claims
only recoverable work, never readiness to land.

The convention is unchanged by point 513, only its reason has narrowed: a branch
run mails nobody now, so what the marker still buys is that a half-finished state
raises no alert, no red commit status and no entry to triage at all. Both halves
are still refused without each other.

### CONFIRM GREEN, not "notice red" (`ci-status-guard`, point 387)

On `main` the pre-push gate runs the same unit suite CI runs (a branch push runs
only lint and audit locally, see "Where a CI failure is announced"), so it
catches everything **except what differs by platform** — and that is exactly what went wrong on
30.07.2026. A negative control reproduced a Windows incident (git's removal
following a junction into its target) and asserted it on every platform, so it
failed every hosted Ubuntu run and passed on the machine that wrote it. A second
cause the same night was cost: the mechanism gate's containment probe spawned one
git process per (pending commit, ledger record) **pair**, 26–38 s past its own
budget. Both mailed the repository owner and nobody in the session learned:
`ci-status-guard` asked GitHub about `git rev-parse HEAD` alone, the owning
session's HEAD was `main` and green, and thirteen red branch runs stood unseen.
Measured across the last 100 runs that night: 53 red, 26 of them on `main`,
spread over three weeks.

Two rules came out of it, and both are enforced rather than remembered:

**A test whose subject is OS behaviour asserts PER PLATFORM, never by skipping.**
A skip would mean the assertion silently says nothing on the platform that
actually runs it; the fix asserts the damage where the damage exists and the
platform's own behaviour elsewhere.

**A check inside the unit layer that walks REAL git history is bounded by
CONSTRUCTION, not by a raised timeout,** states its worst case in a comment and
stays inside it. The containment probe's budget had already been raised once; the
second raise would have hidden it again. It is now `attachCoverage` in
`mechanism-review-guard.mjs` — `1 + R` git calls, R being the records on this
branch, and zero when nothing mechanism-shaped is pending — pinned by call COUNT,
not wall clock, in `mechanism-review-guard.test.mjs`.

And the guard itself changed target. The unit of judgement is now the **pushed
ref**, and a push does not count as landed until the run for that exact sha has
**concluded green** — which closes the whole class regardless of cause, platform
differences included, where merely noticing red closes only the cases someone
happens to look at. Concretely (`ci-status-guard-core.mjs`, pure and pinned in
`ci-status-guard-core.test.mjs`):

- **Every ref this repository pushed** is observed, not just HEAD. `main` always
  gates, and a feature branch gates once its author hands it back as a landing
  candidate — though a branch run concludes green since point 513, so there the
  guard waits for the run but cannot see a failed gate (next section). While that exact branch has a live in-flight declaration it is
  reported without blocking the supervisor; removal of the declaration restores
  the gate immediately, including from a fresh cached verdict.
- **The list comes from the local push reflog** (`update by push` entries only —
  a fetch is somebody else's branch), never from an API sweep over branches.
  Four local git calls per turn end, ~30 ms measured, none of them growing with
  the number of branches or with repository age.
- **An unfinished run is a WAIT, not a pass** — and the wait has a ceiling
  (`WAIT_BUDGET_MS`), past which the guard fails open and says so, because a wait
  without a ceiling would trap a session behind a queue that never drains. It
  keeps asking after the ceiling, though: a run that concludes red an hour later
  — the runner-famine shape — is still judged. The ceiling outranks the answer
  cache, so a wait recorded a minute ago cannot hold the turn past it.
- **The common turn costs nothing.** A concluded green — and a commit no
  workflow covers, such as a `board` push or a `[skip ci]` rescue commit — is
  cached **per sha** and never asked about again; a red or an unfinished run is
  re-asked at most once a minute. Never per REF: a ref written off would silently
  pass the red of the very next commit on it, and the rescue push is the routine
  way onto that path.
- **A deleted ref is dropped** rather than reported forever, and the ntfy alert
  goes out once per (ref, sha).
- **Fail-open, with the reason STATED.** Offline, rate-limited or unreadable →
  the stop is allowed and the guard writes which ref it could not judge, because
  a silently swallowed API error is indistinguishable from a green.

### Where a CI failure is announced (point 513)

A red run on `main` mails the repository owner, as it always did. A red run on a
`feat/**` branch does **not** — and the absence of that mail says nothing about
the branch. Read this before concluding a branch is green.

Two deliberate rules collided here. A branch push runs the LIGHT local gate
(lint + audit; the full gate per intermediate commit costs more than a red branch
is worth), while CI runs the FULL gate on every branch push — so an agent
committing mid-work produced red runs, and each one mailed the owner. There is no
repository-side switch for that mail: GitHub sends it for the run's failure
CONCLUSION. So the routine `feat/**` push has no such conclusion any more. Every
step of the job carries `continue-on-error` for that one case, and the run ends
green whatever the gate found (`.github/workflows/ci.yml`; the decision is pure
in `ci-gate-verdict-core.mjs`, the writing in `ci-gate-verdict.mjs`, both pinned
step by step in `ci-gate-verdict-core.test.mjs`).

The verdict is therefore carried by four other things, and a branch failure is
found in them:

- the **ntfy topic** — the alert names the failed gate steps and says that no mail
  follows. On a branch run this alert IS the notification, and it needs the repo
  secret `NTFY_TOPIC` (the value of the local `.claude/ntfy-topic`). Measured
  08.08.2026: the secret is NOT set, so the step logs "NTFY_TOPIC secret not set"
  and no alert goes anywhere — until it is set, the commit status below is the
  only signal that leaves the run page.
- the **commit status** on the pushed sha (`ci/gate (branch)`): a red ✗ beside the
  commit, and one API field for anything that asks later. Commit statuses notify
  nobody, which is why they are usable here.
- the **run summary**, which states in words that the green tick is not a green
  gate, and lists every step's outcome.
- the `::error` **annotations** on the run page.

What stays exactly as it was: `main` (hard steps, red run, mail — it is the branch
the deploy builds from), a manual `workflow_dispatch` and a pull request on any
branch (a deliberate ask keeps its honest red), and the rescue convention above —
a `[skip ci]` commit still produces no run at all.

One consequence to know: `ci-status-guard` judges the run CONCLUSION, so it no
longer blocks a turn on a branch gate failure — a red branch is expressly normal
now. The gate that still stands in front of a branch push is the local pre-push
gate.

## Triaging a RED run (point 294)

A red is now read, not asserted, against three things below: the charge ledger
(`scripts/render-verify-charges.mjs`), a hand retry, and the by-hand baseline
classification (pure in `baseline-classify-core.mjs`, pinned by
`baseline-classify.test.mjs`).

**ONE PASS PER SUITE (point 1135, user order 15.09.2026).** A LARGE runs each
suite exactly once per backend pass. There is no automatic flake retry and no automatic baseline
pass. Measured inside one LARGE of 14.09.2026: the 28-minute `polish` ran four
times — first pass, flake retry, two baseline passes — and this deletes three of
the four. The saving is paid whatever cadence the regression settles on, which is
why the user put this point first of three.

**1. The charge ledger IS the classified baseline.** `scripts/render-verify-charges.mjs`
holds one entry per known-red check, each naming the OPEN work-order point that
owns it and carrying, in its own `why`, the date and the run it was measured on.
A red the ledger names is **charged elsewhere** and says nothing about the change
under test; a red it does not name **HOLDS**. That is the whole classification,
and it costs no machine minutes — which is why the extra passes could go without
weakening the gate.

Every red run ends with the `POINT REDS` line:

```
POINT REDS DO NOT HOLD — charged elsewhere: "point 603 — first-person ground shows micro-detail (edge energy)"
  — own or unresolved: none; regression verdict unchanged
```

A suite whose reds are ALL charged also prints `ACCOUNTED FOR <suite> — every red
is charged to open point(s) <N, …>; suite stays red`, and the closing line repeats
those points, so the price of the open defects is read on every run. **A charge is
not a pass**: the suite stays RED, the record stays ACCOUNTED FOR, and the run
exits non-zero. An incomplete, crashed or missing run record is `ownership
unresolved` and holds — never a green.

**No blanket standing exemption.** An entry is a named defect with a live owner,
not a permanent excuse. A run that sees a charged check **PASS** prints

```
STRIKE  settings     "<check>" PASSED here but is still charged to open point 603
        — strike that entry from scripts/render-verify-charges.mjs (point 1135)
```

and the bundle's LARGE is where that bookkeeping is done. A charge also dies with
its point: the moment the owning point is ticked, its entries stop clearing
anything. Confirmed flakes move INTO the ledger as their own entry rather than
being re-rolled by a retry every pass.

**RUNS ARE SERIALIZED: while a LARGE runs, nothing else does.** One LARGE owns
the machine — no second suite, no `--section` run, no other worktree's pass
beside it. This is a HOUSE RULE, written here and nowhere else: there is no
lockfile and no guard for it (point 1135), because a timing verdict taken while
something else was on the machine is not evidence, and the load report at the top
of every run already says so out loud. The one mechanical help is point 1104's
admission check in `run-logged.mjs`, which finds a live LARGE in the process
table and WAITS instead of starting beside it; `VERIFY_NO_WAIT=1` is the named
escape for an operator who knows the found run is finished work.

**2. A HAND retry is still allowed, and is still SUSPECT.** Re-running the
SMALLEST affected check as diagnosis is fine — CLAUDE.md §7.2 is unchanged by
this point: a retry is SUSPECT and covers nothing. What is gone is the runner
doing it for you, on every red, of every pass.

**3. The baseline classification — BY HAND, never inside a pass.**

`baseline-classify.mjs` still measures a red against the pre-change tree. Nothing
calls it automatically any more; it is asked for by name when a red is genuinely
in doubt.

```
node scripts/verify/baseline-classify.mjs enrichments          # one suite, on demand
node scripts/verify/baseline-classify.mjs polish-children --ref HEAD~1  # against a named commit
```

It re-runs the failing checks' blocks — the whole suite where `narrowDiagnosis`
refuses the narrowing (above) — against the pre-change baseline (the merge-base with
`main` by default) in a REUSED detached worktree under the git-ignored
`local/verify-baseline/<sha>` — no second `npm install`: Node resolves
`node_modules` up the ancestor directories, and the checkout lives inside the
repo. At most two baselines are kept. Each currently failing check comes back as
**SUSPECT — green on baseline, red now; UNCONFIRMED** (point 1135: a suspicion,
never a finding — the baseline and the candidate are measured in separate runs,
so the two readings are not of the same thing, and the label says so. It is
settled by three narrow `--section` rungs of the affected block on a QUIET
machine under equal starting conditions — three runs of the whole affected suite
where that suite declares no sections — never by another full regression),
**PRE-EXISTING / STALE ASSUMPTION**
(already red there — the 24.07. SSAO ground-edge and proximity-fade cases),
**UNSTABLE ON BASELINE** (it flaked there too, so the baseline decides nothing —
which is why the baseline runs twice by default, `--runs n`),
**INCONCLUSIVE** (the baseline reached the end and simply never had that check —
it is newer than the baseline), or **NOT CLASSIFIED — THE BASELINE RUN DIED**.

**The lane's own failure modes (point 418).** A baseline pass can end without
answering anything, and that must never read as a verdict:

| what happened | how it reads | where the evidence is |
| --- | --- | --- |
| the baseline pass produced no output at all (crash, timeout, the server never came up) | `the baseline run did not produce a result — NOT classified` | the kept log |
| the baseline pass ended EARLY — it printed **no FAIL line at all** and exited non-zero (or was killed), having either reached fewer checks than the current run or simply exited non-zero; an exit code of 0 is never a death, whatever it counted | `*** THE BASELINE LANE DIED: run N ended after X of the current run's Y checks … last check reached: "…"`, and every unreached check verdicts **baseline-died**, not inconclusive | the kept log + the last 12 output lines printed inline |
| the baseline pass REPORTED failures but still reached fewer checks | a `NOTE:` caveat **after** the verdicts — they stand | the kept log |
| the baseline pass ran to the end | the ordinary four verdicts above | — |

On 29.07.2026 two baseline passes of `enrichments` each stopped after 55 of 243
checks with exit 1 and zero failures, and the three reds all came back
"INCONCLUSIVE — the check did not run on the baseline". A lane that dies at a
quarter of the suite costs the full runtime and answers nothing, so it is now
LOUD — but only where the run reported NOTHING. A baseline that printed FAIL
lines did its job, so a shortfall there is a caveat, never an annulment: the
serverless suites run the baseline's OWN script copy, and a change that adds
checks leaves a legitimately red baseline permanently shorter. It KEEPS its
evidence either way: every run's stdout+stderr is written to
`local/verify-baseline-logs/<suite>-baseline-<sha>-run<n>.log` (and
`<suite>-current.log`) before anything is judged — a sibling of the checkouts, so
the retention prune can never delete it. The yardstick is the current run's check
count, which this command measures itself by running the suite in THIS tree
first; `--current-checks <n>` supplies it for a caller that already has the
number, and `--failed`/`--current-out` hand over the failing checks the same way.
Since point 1135 the runner is not such a caller: nothing passes them
automatically any more. A current run that names no failing check but ends
non-zero — a crash, a wall-timeout kill — is NOT a clean tree and exits 1 rather
than reporting one. With `--strict`, a died or resultless baseline exits 1 like a
SUSPECT check — it produced no triage at all.

It runs the CURRENT check against the BASELINE app, so only the product differs
— and it prints what can bend that reading: a suite file that changed since the
baseline, moved dependencies or shared boot helpers, and the backend the
comparison ran on (`VERIFY_GL` is honoured; a WebGPU red must be classified on
WebGPU). It refuses when the baseline resolves to the current commit, and it
fails soft: a triage aid must never turn a readable red into a crashed run. The
suite result stays the gate — `--strict` is there for a caller that wants a
non-zero exit on a SUSPECT check or a died or resultless baseline.

`docs` is a pure-Node suite and `board-layout` renders self-contained board HTML
in bundled Chromium, so neither needs the game server on either side
(`SERVERLESS_SUITES` in `tiers.mjs`). The baseline runs the baseline tree's OWN
copy of either one.

## What a fix must PROVE (point 589)

Twelve defects shipped in ONE mechanic whose twelve points had all been accepted
as finished, and the gate reported green throughout. The cause was not too few
tests: the tests checked the MECHANISM and not the RESULT. `speechProbe` counted
the syllables a source PLANNED, so it could not hear the same tone multiplied by
zero further down the bus; the label tests checked the visibility rule and the
presence in the DOM, not whether the note stood at the speaker's head; the
catch-game tests checked the game logic, not whether two children occupied one
point in space. That is the "green against a proxy" failure CLAUDE.md §7.2 warns
about — the rule existed, this area did not follow it. Two rules bind every fix
from here:

**1. Per fix, ONE assertion at the level the player experiences it.** SOUND is
judged at the END of the chain — the level that actually reaches the output, not
the level a source planned. POSITION is judged in WORLD space — do two bodies
overlap, does the note sit within a hand's breadth of the head — not by the rule
that was supposed to place it. A fix whose assertion can only reach the mechanism
NAMES IN ITS COMMIT why the result is not assertable; that is a permitted
outcome, silently asserting the proxy instead is not. The worked example is
`playSpeech` (`src/systems/ambience.ts`): it asserts the level that actually
LEAVES the graph — peak × speech bus × master — against the player's own slider,
because point 577's tone was planned at a perfect level and multiplied by zero
one node further down, with every plan-level measurement green.

**2. One PLAY ACCEPTANCE per package.** A package of play-session fixes is not
finished by its suites. The parts were each accepted and the COMPOSITION never
was — nobody ever stood in the village as a player, with sound, for two minutes.
So the MERGED result is entered as a player — the scene, the sound, two minutes —
and what was SEEN and HEARD is recorded with the merge.

And for anything time-dependent, neither rule reaches far enough: see the
long-run alarm below.

## Adding tests for a new feature (do this every time)

Every new feature must get a test on **one or both** layers — pick by what the
test observes:

- **Vitest** (`src/**/*.test.ts[x]`) for anything that can be asserted without a
  real browser: pure functions, `balance` values, `useGame`/`useUi` store
  actions + state, and the **HTML HUD** components via React Testing Library
  (render the component, assert classes/text). The store graph is three-free, so
  it imports directly in jsdom; terrain-dependent logic loads the real DEM once
  via `src/test/store.ts` → `setupGeodata()`. Follow `src/state/store.travel.test.ts`
  (store) and `src/ui/StatusBar.test.tsx` (component) as templates.
- **Playwright** (`scripts/verify/*.mjs`) only for what jsdom cannot do: the
  three.js scene / RAF wildlife, real layout geometry (`getBoundingClientRect`,
  scroll, z-order), canvas/WebGL init, `user-select` CSS, pointer-lock, gamepad
  input, TTS audio, and the §7.2 acceptance screenshots.

Never add a store/logic/HUD-text assert to Playwright when it can live in
Vitest — that is exactly the coupling this split removed.

### A system that must KEEP PRODUCING carries a long-run alarm (point 589)

Twelve defects shipped in one mechanic whose twelve points had all passed their
gates, and one of them — the adults falling permanently silent after minutes —
was out of reach of every suite by construction: a suite simulates seconds. So
the running game measures it. `watchProducer` (`src/systems/devAssert.ts`) is the
existing assert channel's LONG-RUN family: a producer that has emitted nothing
for longer than its own specified window raises the ordinary `console.error`,
which every suite's console gate fails on and every manual session shows. Wired
so far: `tag-silent` (the children's play at the chase — a catch or a fresh
round) and `bank-speech-silent` (what the children say at the bank round, which
is the round that speaks since the five-word rebuild). `window.__longRun` reports
every watch live. `errands-silent` and `child-speech-silent` went with the
situation catalogues they watched: a watch on a producer that can no longer
produce is worse than none, because it reads as covered.

Two rules keep it worth having: it judges the OUTPUT (an utterance staged, a
round played), never the timer that was supposed to produce one; and a producer
that is legitimately quiet — nobody to speak to, nothing to speak about, a group
of one — is not judged at all. Each window is a `balance` value, debug-editable,
and each is covered in the fast layer both ways: a stalled producer trips it, a
healthy one stays silent through half an hour of simulated play.

When a new system must keep producing, add a watch rather than a test that hopes
to be looking at the right second.

## Old → new coverage map

Every assert removed from Playwright has an equivalent (or stricter) Vitest
check that is green, except the two marked in italics below. The seven scripts below were **deleted** because every one
of their asserts moved to Vitest.

| Deleted script | New home (Vitest) |
|---|---|
| `economy.mjs` | `src/systems/economy.test.ts` (pure pricing/ferry/sites), `src/state/store.economy.test.ts` (bazaar/ferry/bounty/dig/capacity/trade), `src/ui/Dialogs.test.tsx` (village gifts-not-$), `src/ui/JournalPanel.test.tsx` (bounty telegraphic transfer) |
| `reputation.mjs` | `src/state/store.reputation.test.ts` (gifts/expulsion/friend) |
| `camps.mjs` | `src/state/store.camps.test.ts` (pitch/store/take/loot/village-cache). *Map X-marker drawing (canvas) is dropped; the underlying `freeCamps` state is covered.* |
| `hints.mjs` | `src/state/store.hints.test.ts` (knowing villages, gift→hint→decode either order, triangulation, gift-lore), `src/i18n/i18n.test.ts` (in-world words in the dictionaries). *The rendered in-world word is now shown only in the journal screenshots.* |
| `expedition.mjs` | `src/state/store.expedition.test.ts` (staged warnings/expiry/successor), `src/ui/Hud.test.tsx` (deadline-recalled overlay, no successor button) |
| `checkpoint.mjs` | `src/state/store.saveload.test.ts`, `src/ui/Hud.test.tsx` (load-menu table) |
| `saveload.mjs` | `src/state/store.saveload.test.ts` (per-port snapshots/restore/successor/migration), `src/ui/Hud.test.tsx` (load-menu columns + health word) |

The scripts below were **trimmed** to their browser-only remainder; their
ported asserts now live in Vitest:

| Trimmed script | Kept (browser-only) | Moved to Vitest |
|---|---|---|
| `startup.mjs` | the loading picture's freeze budget: tick train + painted-frame gaps from document start, attributed via `liveness.mjs`, gated on `balance.startup.pictureFreezeBudgetMs`; screenshot 142 | `src/render/asyncPipelines.test.ts`, `src/ui/DebugMenu.test.tsx` (the budget field), `scripts/verify/liveness.test.mjs` |
| `world.mjs` | 8 bird's-eye screenshots + console gate | `src/world/world.test.ts` (counts, terrain-on-land, hydrology) |
| `i18n.mjs` | 5 localization screenshots + console gate | `src/i18n/i18n.test.ts`, `src/ui/{StatusBar,JournalPanel,Dialogs,DebugMenu}.test.tsx` |
| `health.mjs` | vultures at poor condition (RAF) + console gate | `src/state/store.health.test.ts`, `src/ui/Hud.test.tsx` (veil, defeat) |
| `events.mjs` | touch-a-lion / touch-a-hyena contact (RAF scene) | `src/systems/events.test.ts`, `src/state/store.events.test.ts` |
| `wildlife.mjs` | seeded family crossing turned back by the crocodile (point 362): recorded positions + one screenshot, one backend | `src/scenes/travel/wildlifeBehavior.test.ts` |
| `settings.mjs` | eye-height, in-scene walk measures, `user-select` CSS, lion-feed, ambience/proximity audio, village speech really scheduling audio (§13.4: near vs. out of earshot vs. phrase) and the live sub-bus gains behind it (point 577: the syllables survive `ambientVolume` 0, and only their own slider silences them), Tab focus, TRAA pipeline toggle (rebuild + non-black frame + leak gate, WebGL 2 path), the DEV render-resource leak invariant across scene switches / detail levels / effect toggles incl. a forced real leak (point 295), the keyboard-lock WIRING (work-order 601: the shipped bundle asks for the lock at the fullscreen + pointer-lock transition and gives it back with either or a hidden tab) | `src/config/balance.test.ts`, `src/systems/keyboardGuard.test.ts` (the chord set and the lock's state machine), `src/systems/movement.test.ts`, `src/systems/ambience.test.ts` (the speech scheduling and its bus routing), `src/communication/speaking.test.ts` (pace, pause, attenuation, hearing), `src/state/store.debug.test.ts`, `src/ui/DebugMenu.test.tsx` (incl. the TRAA checkbox) |
| `enrichments.mjs` | all wildlife/RAF, drei map/region labels, river/graveyard scene, layout geometry, real WheelEvent, screenshots | `src/systems/movement.test.ts`, `src/state/store.*.test.ts`, `src/ui/{StatusBar,Hud,DebugMenu}.test.tsx` |
| `voice.mjs` | movement-while-journal-open (scene), TTS read-aloud (assets from the local `.cache/tts/` record-and-replay cache — first run records from the CDNs, later runs are strictly offline; delete the dir to re-prime), the cold-load main-thread liveness gate (see `liveness.mjs`), screenshots | `src/journal/voiceMarkup.test.ts`, `src/i18n/i18n.test.ts`, `src/ui/JournalPanel.test.tsx`, `scripts/verify/liveness.test.mjs` |
| `touch.mjs` | touch/tablet layer (`hasTouch` context, real CDP touch): guard mounts the overlay on first touch + mobile quality preset, virtual-stick walk, right-half look drag, tappable prompt, two-finger pinch zoom | `src/systems/touchInput.test.ts`, `src/state/ui.test.ts`, `src/ui/Hud.test.tsx` (touch absence/presence), `src/ui/DebugMenu.test.tsx` (SSAO/shadow checkboxes) |

### The `polish-*` suites: the checks that need a POPULATION, not an instant

Four of its checks measure something that only happens SOMETIMES, so each is a
SERIES over the walk rather than one sampled frame, and each fails loudly when
its own subject never occurred:

- **Slope footing (points 300/412).** "Every planted panorama foot touches the
  ground drawn under it" used to run at `maasai-village` and read ONE instant.
  It passed — while reporting `slope over the wheelbase [0.00, 0.00, 0.00,
  0.00]` and `pitch [0.000 x4]`: the silhouettes there stand on the flat
  disc-horizon line, so the seating the check exists to prove was a NO-OP in the
  measured frame. It now samples ~30 frames, COUNTS the samples that stood on
  genuinely sloped ground (rise over the animal's own wheelbase ≥
  `MIN_WHEELBASE_SLOPE`), judges only those, and FAILS when that count is zero.
  The decision is the pure module `footingSeries.mjs`, pinned by
  `footingSeries.test.mjs` in the Vitest layer. The place is chosen because the
  slope is measurably there, not assumed: `pedi-village` puts every stance
  sample on a slope, `sidama-village` and `capetown` a smaller share, while
  `maasai-village` and `berber-village` measure 0.000 across 150 samples. The
  check walks that list and names in its verdict which place supplied the
  population; running out of places is a failure, never a quiet pass.
- **Settlement animals (point 413).** No goat may stand inside a fence, hut or
  prop, and none inside another goat — sampled over 20 reads of the herd, with
  the deepest penetration and the closest pair reported, plus the frame
  `143-village-goat-separation`.
- **Detailed animal models (work-order 1284, `polish-panorama --section=animal-models`).**
  Picture evidence only: per treated species one settlement frame
  (`1284-zebra-settlement`, `1284-antelope-settlement` — the panorama
  silhouettes, found by the species the dev probe names — and
  `1284-goat-settlement` at close range) and one bird's-eye frame at zoom 0.5
  (`1284-zebra-birdseye-zoom05`, `1284-antelope-birdseye-zoom05`, a small herd
  staged beside the player). The goat lives only in settlements. The geometry
  and marking invariants are pinned in `src/render/faunaUngulates.test.ts`.
- **Villager gestures (point 479).** The four poses — beckon, point, refuse,
  indicate — are photographed at conversational distance from a standpoint the
  suite RAY-PROBES clear first (a camera dropped on a fixed bearing lands inside
  a hut in a dense settlement and would photograph a wall), each forced through
  the dev hook `__placeForceGesture` and awaited on the GESTURE's own clock, not
  the wall clock. Then the standing conversation is sampled over 60 reads: since
  point 580 the pair must be QUIET — it used to cycle the four gestures as
  ambient dressing with no utterance behind them, a mute pantomime at any
  distance — so no live gesture may appear, none may run past its own duration,
  the two never gesture over each other, and a figure that is not speaking stands
  exactly at rest. The state machine itself is pure
  (`src/render/gesture.test.ts`), and so is the rule that binds a gesture to the
  range its utterance carries (`src/communication/spokenGesture.test.ts`); only
  the poses the renderer actually DRAWS need the browser.
- **The hypothesis over the speaker's head (point 485).** The label's lifetime
  and its binding to the note are pure Vitest; the browser owes only the
  ATTACHMENT, which no unit test can see. A named inhabitant is made to speak a
  heard utterance, and the rendered label's DOM box is compared with that
  figure's own projected anchor — read in the SAME evaluate, over 8 frames, so
  no frame passes between deciding and measuring. The delivered bug was a label
  parked at the scene origin, which this misses by hundreds of pixels. Plus the
  frame `146-speech-hypothesis-label`.

Kept largely intact (already browser-only): `flow.mjs` (the one E2E core loop +
buy-price layout geometry), `collision.mjs`, `gamepad.mjs`, `polish.mjs` (split by theme since point 1129),
`handwriting.mjs` (the writing animation is timing/DOM-sensitive and stays
here; consumes the `.cache/tts/` replay cache because adding an entry
auto-narrates — voice.mjs owns and primes that cache), `docs.mjs` (pure Node
doc-structure check, the one exception to browser-only), `preview.mjs`
(production build acceptance). The suites added since (`startup`,
`board-layout`, `communication`, `invariants`, `benchmark`, `report`, …) were
written in Playwright from the start; `tiers.mjs` lists them all.

## Backend assertion coverage (point 204)

Every browser suite launches through `launchVerifyBrowser()` and calls
`assertBackend(page)` right after the renderer initialises (`window.__renderer`):
a run launched with `VERIFY_GL=webgpu` that SILENTLY fell back to WebGL 2 (or a
`webgl` run that came up on WebGPU) fails LOUD instead of giving false
confidence. Covered: benchmark, collision, enrichments, events, flow, gamepad,
communication, handwriting, health, i18n, invariants, the six polish-* themes, report, settings,
startup, touch, voice, world — every suite in the tier map except `docs` and
`board-layout`, which the table below exempts together with `preview`. `visualsweep`
asserts the backend too, but it rides in no tier: it is the on-demand capture
sweep (point 203 C), it renders no pass/fail verdict, and it runs only when
somebody asks for it.
The same call records the WebGPU **feature level** the run came up at (point 505,
above): on the container's GLES lane that is `compatibility`, on a core adapter
`core`, and on the WebGL 2 lane it does not apply.

Three suites carry no assertion, each for a structural reason:

| Suite | Why no `assertBackend` |
|---|---|
| `docs` | Pure Node doc-structure check — it never opens a browser. |
| `board-layout` | Opens Chromium, but renders `.batch-dashboard.html` rather than the game, so the dev-only `window.__renderer` the assertion reads never exists. |
| `preview` | Runs the PRODUCTION build, where `window.__renderer` is dev-only and does not exist. In a LARGE run it rides the WebGL 2 pass only (the WebGPU pass skips the preview). |

A full LARGE run (`npm test` / `npm run test:large`, no `VERIFY_GL` pinned) now
covers BOTH backends automatically (point 204b): run-all runs the whole LARGE on
WebGL 2 (with the build/lint/unit preflight + prod preview), then re-runs the
render browser suites on WebGPU (system Chrome) with the backend-agnostic
preflight/preview skipped (`RVA_SKIP_PREFLIGHT`). An explicit `VERIFY_GL=…` (the
render-verify gate's per-backend clear command), the SMALL tier, or a bare
single-suite filter stays a single-backend pass. The WebGL 2 pass runs first; a
failure there stops before WebGPU.

### Which lane runs WITHOUT being asked (point 571, user 09.08.2026)

**The everyday lane is WebGPU; WebGL 2 is the regression lane.** With no
`VERIFY_GL` pinned, `npm run test:small` and a bare suite filter
(`npm test -- polish-children`) come up on WebGPU — the PLAYER's backend. WebGL 2 is what
every LARGE run covers: run it once per bundle and before every closing.

The evidence for the direction: the work order records **no** defect that showed
on WebGL 2 alone. Every one-backend defect ran the other way — point 334 (the
TRAA render-target leak, WebGPU only, while the same suite was 39/39 green on
WebGL 2), point 506 (the goat-stance check, red in both WebGPU runs, green on
WebGL 2) and point 210, where a coast fix read "done" on WebGL 2 while the WebGPU
picture was still stepped. Cost does not argue against it either: measured
09.08.2026 on this host, `polish` took 14.5 / 14.2 min on WebGL 2 and 13.1 /
14.4 min on WebGPU — the WebGPU lane, then still software (point 505 later moved it onto the
hardware GLES chain), was not the slower one.

Two things the swap deliberately does **not** change:

- **`touch` and `voice` keep their WebGL 2 lane, inside the everyday gate.**
  Headless WebGPU drives neither the CDP touch events nor the TTS speak state, so
  they are **routed** to WebGL 2 (`laneFor` in `tiers.mjs`; run-all pins
  `VERIFY_GL` per suite) rather than dropped. `voice` therefore stays in the SMALL
  gate exactly as before, and `npm test -- touch` runs the suite instead of
  resolving to nothing. They are SKIPPED in one place only: the WebGPU pass of a
  both-backends LARGE run, whose companion WebGL 2 pass already ran them
  (`RVA_WEBGL_COVERED`) — logged as a `SKIP` line, never a silent gap. A routed
  suite prints a `LANE` line for the same reason.
- **`render-verify-guard` still demands BOTH pictures.** A change on a
  backend-sensitive path (`isBackendSensitivePath` in
  `scripts/render-verify-core.mjs`) is cleared only by a recorded run per backend,
  as before. What this point changed is which lane runs *without being asked*, not
  what a render merge must prove.

**The residual, stated rather than assumed away:** a regression that is visible
**only** on WebGL 2 now surfaces at the next LARGE run instead of at the next
point. That is the accepted price, and the evidence above — no such defect on
record, ever — is why it is acceptable.

Per-backend commands (what the render-verify gate uses to clear a GUI change on
both backends):

```
VERIFY_GL=webgl  node scripts/verify/run-all.mjs polish-speech   # WebGL 2 pass of one suite
VERIFY_GL=webgpu node scripts/verify/run-all.mjs polish-speech   # WebGPU pass of one suite
npm test -- large polish-speech                                  # the same suite on BOTH, preflighted
```

### A run whose reds are ACCOUNTED FOR still counts (point 550)

The gate used to count an exit-0 run and nothing else, and on 07.08.2026
`polish` could not exit 0 for reasons belonging to OTHER points: the
render-target assert of point 546 fired as a console error on both backends
(fixed and ticked 08.08.2026 — its entry left the ledger with the tick, which is
the expiry working as designed), and the goat-stance check reds on the then-software
WebGPU lane (point 506). Every change
under `scripts/verify/` — a pure comment diff included — could then be cleared
only by a hand-written `--defer`, and a gate overridden by hand routinely stops
being a gate.

So a run covers a backend when it is **clean** (exit 0) **or accounted for**:
every failing check and console error in it charged to an **open** work-order
point. The mechanics:

- the recorder taps the run's own `FAIL  …` / `ERR: …` lines, parses them with
  `baseline-classify-core.mjs` (the same reading the triage lane uses) and writes
  them into the run record, each with the point it was charged to and — for a
  suite that declares sections — the `section` it came from as a separate field
  (point 1018), so the charge reads the measurement and never the printed tag;
- the ledger is `scripts/render-verify-charges.mjs` — data only, one entry per
  known red, scoped by suite/backend/kind and carrying a dated reason;
- `runVerdict` in `render-verify-core.mjs` decides, and keeps `clean` and
  `accounted` apart everywhere they are reported: the clearance is recorded as
  `clearedVia: 'accounted-for'` with its charges, `status` prints them, and the
  Stop hook says so out loud.

What still does **not** clear: a red charged to nothing (that is a FINDING, file
it — a ledger entry is not where an unfiled red goes), a red charged to a point
that is ticked or deferred (the exception expires with the point that owned it),
a run that failed without reporting a single red, and a run that CRASHED rather
than reported — `uncaughtExceptionMonitor` catches that, because node prints an
uncaught exception straight to fd 2 where no tapped stream write can see it.
`--defer` stays for what genuinely cannot be judged headless.

### A red line is never dropped quietly — the cap is a stated budget (point 734)

The recorder used to cap its capture at 400 result lines and its record at 60
reds. A run past either cap was HALF-RECORDED — a fragment of its red set plus
a truncation marker — and unclosable by construction: all three closings of
point 640 need the red's identity, and the lost part had none. It blocked every
later render change until somebody hand-wrote a `--defer`, i.e. exactly the
waiver the charge ledger exists to abolish; the sign-off machinery built to
patch that kept minting new laundering paths through five review rounds.

**The measurement that decided it** (re-taken 19.08.2026 from every stored
artefact — 94 of 178 suite logs in `local/` carrying result lines, plus the
full 40-run state window): a real red SET is small. The worst run on record, a
WebGPU validation cascade in `webgpu/settings`, printed **521 result lines but
only 33 distinct ones** and parsed to **18/19 recorded reds**; no record has
ever held more than 19 reds, and every non-cascade log carries **≤ 12 result
lines**. What was unbounded in every measured run is REPETITION — one page
error printed once per frame — never the set. (That the set is bounded holds for
the checks only; console-error identities are not bounded by themselves — see
the explicit ceiling below.) (The earlier reading, "red lines are exactly the unbounded
ones, so they cannot go uncapped", conflated occurrences with identities.)

So the spec's option "the cap stops applying to RED lines" was chosen — for the
range every measured run lives in. The tap keeps a line only when it brings a
result IDENTITY nothing has kept yet — so the first occurrence of each red is
retained, with the detail a `detailMatch` charge reads, and a line whose reds
are all already represented is dropped. (Not "one line per identity": a line
introducing `B` is kept even though it also carries the already-kept `A`, so `A`
may appear on several kept lines. What is bounded is the identity SET, not the
line count.) The parser de-duplicates by that same key anyway, so collapsing
here changes no verdict. The record then stores the whole red set of a run that
refused no result line: every red it observed keeps its identity and stays
closable the three ordinary ways of point 640, whatever the flood around it. A
run that DID refuse one is a different thing, and the next paragraph says what.

**As far as its budgets reach, and no further** (round 18). That guarantee holds
for a run in which no result line was refused, which is every run this project
has produced — and the three budgets below exist precisely because a run can
exceed them. When one is reached the line is refused WHOLE, so a red carried only
by that line has no recorded identity and none of the three ordinary closings can
reach it. That run is not a red set with a hole in it: it is an INCOMPLETE
RECORDING, a class of its own with its own signed way out, and the count of
refused lines is what says so.

**The bound is the identity, not the line** (review finding, 28.08.2026). The
first version of this kept each distinct LINE, which is no bound at all: a
per-frame error whose text carries a counter — `renderTargets grew back … 19 ->
22`, then `20 -> 23` — prints a NEW distinct line every frame, so the buffer
grew without limit, and an exhausted process dies. That failure mode is the
worst one available here: a run full of observed reds becomes a crash record,
and a crash has a signature that closes it. Keying by the parsed identity (the
console normalisation folds counters, hex runs and URLs away) collapses that
flood onto one red.

**And a line's parts are never a key of their own** (round 13). The identity was
briefly the parts JOINED, which is a key over COMBINATIONS: `[A,B]`, `[A,C]`,
`[B,C]` are three keys over the same three reds, and every further grouping mints another, so a suite that varies how it groups its
`console errors:` summary lines mints combinatorially many keys without printing
a new red. A line now earns its slot by carrying an identity nothing kept yet;
one whose reds are all already represented is dropped as the repetition it is,
and the parse still finds those reds inside the lines that were kept.

**The identity is not a bound by itself, so there is an explicit ceiling**
(review finding, 28.08.2026, round 13). "Bounded by the suite's checks and its
distinct console errors" is true of the checks — their labels are written in the
suite's source and are finite — and NOT true of the console errors, which carry
whatever text the page produced. The normalisation folds counters, hex runs and
URLs away, which is exactly the per-frame case the old line cap existed for; it
cannot fold away a generated word, a symbol name or a message assembled from
changing data, and each of those mints a fresh identity every print. The
measurements above are evidence about the logs that exist. They are not a bound
on the ones that do not, and this document previously read them as one.

So the bound is stated rather than hoped for: `MAX_RED_IDENTITIES` (500 in
`scripts/render-verify-recorder.mjs`) distinct reds per run — more than
twenty-six times the largest red set ever recorded (19), and fifteen times the
33 distinct result LINES of the worst log, which is the other number above and
not the same one. No run this project has produced comes near it. Past it the buffer stops growing and **the run is recorded as an INCOMPLETE
RECORDING**, carrying the count of the lines it refused. A line is weighed
WHOLE against the ceiling — a `console errors:` summary carries as many reds as
the page printed, and asking whether the buffer was full BEFORE adding all of
them let one such line take the record arbitrarily far past the limit without
marking anything (round 14). A line whose fresh identities do not all fit is
refused as one, which is loud; keeping it part-way would store reds the record
cannot account for. What is weighed are its IDENTITIES, not its parts: a summary
that prints the same red five hundred times brings exactly one, and counting the
parts turned an ordinary repeated-error run into a FALSE incomplete recording —
which blocks the render set in precisely the way this point exists to end. And
the ceiling is decided before anything is remembered, so a refused line cannot
fill the varied-measurement map and leave a later, kept red unwatched.

**And an identity ceiling is not a memory bound** (round 14). A summary
repeating ONE error a million times brings a single identity, so it fit — and
the retained string then grew with the page's output rather than with its red
set, which is the exhausted process the ceiling exists to prevent. Two more
budgets sit beside it and are refused the same loud way: `MAX_CAPTURE_CHARS`
(4 Mi UTF-16 code units of kept text in total — what `String.length` counts, so
it bounds what the tap RETAINS and promises no byte figure at all: an engine may
store the same string one byte per character or two, and its UTF-8 form is
different again depending on the script it is written in — it counts the JOINED
text, newlines included, because the joined text is what the parser is handed)
and `MAX_LINE_CHARS` (64 Ki code units for one line, which
also caps the tap's partial-line buffer — a line whose middle had to be dropped
is refused when its newline arrives, never parsed as a stump). The identity
ceiling and the total budget are asked only of a line that would be KEPT: one
bringing nothing new is dropped as repetition, because counting that would be a
false truncation. The PER-LINE limit is the exception, asked of every result
line and asked BEFORE it is parsed (round 15) — telling repetition apart means
parsing exactly the line whose size is the problem, and asking afterwards
allocated the memory the limit exists to prevent. The chunk is scanned newline
by newline rather than split (round 16), and an overlong line is judged from a
bounded prefix — both probes are anchored at the line's start — so it is refused
without ever being copied whole. It also makes the refusal
independent of how the process chunked its writes, which otherwise decided
whether the same output was a truncation. That is the spec's
OTHER option, applied where the first one runs out: a run either records its
reds completely, or fails loudly as an incomplete recording — it never
half-records itself and calls the result a red set. The incomplete class
therefore stays reachable for new records too, which is what gives such a run a
signed way out (`--incomplete`) instead of the hand-written `--defer` this
point exists to abolish.

A dropped result line marks the recording whatever the exit code said (round
17, overturning round 16's carve-out for an exit-0 run). That carve-out rested
on reading a refused line as chatter the accounting never wanted, and the tap
says otherwise: a line is refused only when it matches `KEPT_LINE` — a suite's
own `FAIL`, an `ERR:`, a `console errors:` summary. Ordinary output never
reaches a budget, so a genuinely green run cannot be marked by this rule; it
prints no result line to drop. What the carve-out really exempted was the
opposite case — a process that ended 0 while its own output carried result lines
nobody read — and that run then counted as picture COVERAGE, which is the worst
thing an unread recording can be taken for.

### The record keeps the MEASUREMENT, so a charge can be applied afterwards

A stored red used to be `name`/`key`/`kind`/`point` and nothing else. That was
enough for a `match` charge, which reads the name — and never enough for a
`detailMatch` charge, which reads the printed measurement: re-read from disk the
detail was always empty, so the ledger's narrowest instrument could only ever
fire while a run was being written. Measured 28.08.2026: all 17 reds in the
state window carried key/kind/name/point and no detail, so the entry scoped to
the point-694 children signature reached none of them.

The record now keeps the detail too, bounded at 200 characters, and `chargeReds`
evaluates the charge against the STORED red rather than against the unbounded
parse — so what was matched is exactly what was kept, and a signature past the
bound matches at record time no more than it does afterwards. Reds recorded
before this repair carry no detail and stay out of a `detailMatch` entry's
reach; that information was never written down and nothing can recover it.

**A cut measurement answers only an entry that declared it reads the front.**
The record keeps the first 200 characters, and an anchored `detailMatch` is
claiming "and this is where the measurement ends" — which a cut record cannot
say. The same kept prefix belongs both to the red the signature was written for
and to a longer one whose tail nobody kept, so the anchored entry would quietly
excuse the wrong red. A record written since carries `detailCut` where the cut
happened; an older one is read as cut when its detail ends exactly ON the bound,
and as whole when it is longer, because a stored detail can never exceed the
bound and a longer one is the unbounded parse.

The reader does not try to tell a safe signature from a dangerous one. Three
attempts did — reading the pattern source, reading where its match ended, asking
whether it would still match if the text went on — and a cross-vendor round
broke each with a shape built for it, the last being
`/^(?=A{200}$)|^A{200}.$/`, which asserts the end in one branch and swallows the
probe character in the other. It is the same lesson the section tag taught in
the same words: recovering intent from TEXT proves syntax, not provenance. So
the judgement sits where the provenance is — an entry that reads only the front
of a measurement says `detailReadsPrefix: true` and states in its own `why` how
far its signature reaches and why the missing tail cannot matter. Both point-698
crossing entries do; every other narrow entry is refused on a cut record, which
is the safe direction.

**A measurement that varied inside one run cannot be signed for.** The record
holds one entry per check key, so a check that failed twice printing two
different measurements keeps the first — and a signature matching that one
would have owned the key while the second, unowned observation disappeared. The
collapse stays (keeping every distinct detail re-opens exactly the unbounded
growth the cap removal ended: a per-frame error whose text carries a counter
mints a new detail every frame), so the recorder marks such a red instead and
the narrow charge refuses it. Loudly uncharged beats quietly excused; a broad
`match` entry is unaffected, because it never claimed to read a measurement.

### Owning and covering are two questions, and each has ONE answer

- **Does an open point own this red?** Read the ledger AS IT STANDS NOW.
  Charging a red, or filing the point that owns it and charging it there, is how
  point 640's ways (2) and (3) are taken, and a rule that could only be
  satisfied by editing a render file would leave both nominal.
- **Did this run verify the picture?** Read the charge the RECORD carries, and
  nothing else. No ledger edit makes a finished run cover a backend, and none
  retakes a lost reading: coverage is a claim about pixels somebody looked at.

The second rule now holds for every caller. `unexplainedRuns` used to hand
`runVerdict` a ledger through two of its helpers, which the function never read
— a dead argument that described a mechanism nobody had built (review finding,
28.08.2026). The consequence is stated rather than hidden: a run whose reds only
became owned after it was recorded neither covers a backend nor re-records a
truncation, while its reds stop blocking through the first rule.

### The records written before that fix, and the `incomplete` class

Records already on file (the two truncated `webgpu/settings` runs of
13.08.2026) still carry the truncation marker, and for THEM — as for a new record that
refused a result line (above) — the incomplete-recording class applies: `runVerdict` answers `incomplete` — a class of its
own, covering nothing — and the guard names it apart from an unexplained red
in EVERY branch of its block message, so nobody hunts a defect that was never
captured. Two things CLOSE it, and neither is the ledger (a charge needs the
red's identity, and the lost part has none). The loud `--defer` remains what
it is everywhere else — the hand waiver that carries a whole record past the
gate, this class included, and names in the state file every red it waved; it
closes nothing and is not one of the two (round 23, which read the list as
claiming otherwise):

1. **A real re-recording** — a COVERING run of the same suite on the same
   backend, later than the broken one and on code since the last render edit.
   A red is an observation no later green un-observes; a truncation is a
   MEASUREMENT THAT WAS LOST, and a lost measurement is answered by taking it
   again. This is the first answer, always.
2. **A signed closure**, for a recording that genuinely cannot be redone:

   ```
   node scripts/render-verify-guard.mjs --incomplete "<backend>/<suite>" [--at <iso|ms>] [--run <id>] --evidence "<why>"
   ```

   It binds ONE record by its CONTENT identity (`runIdentity`, a hash of the
   record's whole canonical content — a stamp was not an identity: it fell
   back `at` → `startedAt`, so one signature could close a second run sharing
   a millisecond, and a record with no readable stamp was closable by nothing
   at all). `--at` and `--run` only narrow the selection; ambiguity is refused
   with each candidate's `--run` id rather than resolved. It demands written
   evidence, and a closure carrying none closes nothing; it is only OFFERED
   where it would lift something — a truncated run that CRASHED stays red and
   a truncated `--section` probe stays partial; it clears no backend — the run
   stays `incomplete`, never a green; and it closes **only the part nobody can
   know**: every red the run DID record keeps blocking and closes the three
   ordinary ways, and for a run that also passed on the RETRY those reds are
   the FIRST attempt's, held in `suspectOf`. Stated residual, unchanged: the
   closure cannot tell an unavoidable overflow from output flooded on purpose
   — but it can never bury a red that reached the record, and for every run
   recorded since the fix that refused no result line, ALL of them did.

### A crashed run has the same named way out (point 734, sixth round)

A new record is a CRASH when `crashSource: 'uncaught-exception'` says Node
really died (even after an earlier report), or when an armed stderr crash
candidate never completes the suite's reporting path. A non-zero run instead
counts as a REPORTED RED when its backend was asserted, at least one red was
recorded, and stdout reached the suite's own terminal report line; stack-shaped
validation chatter inside that completed run does not make it a crash.

Records from before this distinction have no `terminalVerdict` field. For those
records the durable evidence already present decides: a non-zero run with an
asserted backend and recorded reds is read as reported; without that evidence,
its recorded crash remains a crash. The `crashSource` marker is NOT relaxed by
record age — it is read first, for every record, so a legacy run that carries
Node's definitive uncaught-exception marker stays a crash whatever else it
recorded.

STATED RESIDUAL, because this document states it rather than assuming it away
(cross-vendor finding, the scarce lane, 31.08.2026): the legacy reading has only two
of the three legs the new definition uses — it cannot ask whether stdout
reached the suite's own terminal report line, because old records did not store
it. A legacy run that asserted its backend, printed its first red and THEN
died without an uncaught-exception marker is therefore read as reported — the
asserted backend is required, and without it the recorded crash stands — and
its reds become chargeable, where the same run recorded today would be a crash
and charge nothing. The trade is deliberate: old records cannot distinguish that sequence,
and trusting their durable reported-red evidence lets the RUN still clear as
accounted-for, instead of standing as a crash, which `runVerdict` can never
clear. It does not touch the reds themselves: one the run printed blocks
either way and closes the three ordinary ways either way, as the crash
paragraph below spells out. It applies to no run recorded from this revision onward.

A CRASH is the one verdict no ledger can ever reach: `runVerdict` returns no
charges for it, deliberately — a run that died rather than reported judged no
picture, so THE CRASH ITSELF is nothing anyone can fix, charge or file, and
extending `RED_CHARGES` reclassifies it not at all. That is the DISPOSITION of
the crash, and it says nothing about the reds the run printed BEFORE it died:
those were really observed, they keep blocking, and they close the three
ordinary ways — exactly as the paragraph below spells out. Eight of the
recorded 13.–19.08.2026 runs were exactly this shape WHEN THEY WERE COUNTED,
before the legacy reading above existed; the count is a dated measurement, not
a standing property, and the legacy reading may move some of them to reported
reds. Re-measure it before quoting it. Their only exit inside that window was the
hand `--defer`. The guard now names a crash as its own class — **not** an
"unexplained red" to hunt — in the status view and in every branch of its
block message, and gives it the same signed route:

```
node scripts/render-verify-guard.mjs --crashed "<backend>/<suite>" [--at <iso|ms>] [--run <id>] --evidence "<what the kept log shows>"
```

Same binding rules as `--incomplete` (one record by content identity, written
evidence, ambiguity refused), and the closure stops at exactly the same line:
it closes the CRASH, never a red the run got out before it died. That is not
where it started — the branch used to drop the whole record on the argument
that a crashed run's fragmentary reds "never blocked on their own". True of the
mechanism and the wrong conclusion (review finding, 28.08.2026): a check the
suite printed FAIL for was really observed, and point 640 gives that
observation three closings, of which "the process died afterwards" is not one.
So a signed crash now stops the crash sentence and leaves any recorded red
standing, to be fixed, charged or filed like any other. It only ever ADDS
blockers, and a crashed run that printed nothing behaves as it always did.

The signature states exactly "we read the kept log (`local/verify-logs/`, point
460); the run died; there is no report here to judge", which is a disposition
and never coverage: `runVerdict` still answers red, the backend still needs a
real covering run, and a signed-off crash is never a pass. The two closure
families live in separate lists (`crashClosures` beside `incompleteClosures`),
so neither signature can ever serve the other — a run that crashed AND
truncated is refused by the `--incomplete` draft (a crash outranks the
truncation) and is signed as what it is: a crash.

**A re-run does not remove a crashed record**, and the guard no longer says it
does (same review finding — the message advertised a remedy the code does not
implement). A crash is an observed failure and no later green un-observes it,
exactly as with a red: the record leaves the list when its CAUSE is named and
fixed — the render edit moves the window past it and its own suite then comes
up covering — or through the signature, or through the loud deferral. Never
through silence, and never through repetition.

**A run that crashed AND truncated needs BOTH signatures.** The crash outranks
the truncation, so while the crash is open the record is not offered the
`--incomplete` route at all — and it used to be excluded from that route
forever, because the raw record still says `crashed` after the crash is signed
(review finding, 28.08.2026). Its lost lines could then be reached by no
signature at all. A signed crash is now judged as what the record still holds:
the lost recording becomes an incomplete recording with its own route, and any
red the run printed before it died stands. A signed crash that recorded nothing
AND lost nothing is closed by that one signature alone, because "it failed
without reporting a red" is only the crash restated — but a run that also
truncated has lost output whether or not it printed a red, so it owes the
second signature exactly like any other, and one is not enough for it.

**What a DEFERRAL pays for is the whole record, so it names the whole record**
(round 17). The waved-through list used to read only the one sentence each class
blocks with — the crash sentence, the lost-recording sentence — so a deferral
over a crashed or truncated run carried away every red the run really printed
with nothing naming them, and a bypass whose cost is invisible is one nobody
weighs. The blocking sentence is unchanged, because it is the one thing a reader
must dispose of; the COST beside it now names that sentence, the lost recording
where the run also truncated, and every printed red no open point owns. One red
is its kind and its name there: a failing check and a console error printing the
same text are two observations, and counting them as one understated the bypass.

**And `--status` reads the classification the gate reads** (round 17). Its
per-backend line called every unaccounted entry of the last run an "unaccounted
red" — the crash and lost-recording sentences included, the two classes this
point exists to tell apart — and it consulted no signature, so a record already
signed off was still reported as an open red for as long as it stayed the last
run. Both readings come from `unexplainedRuns`, which is what actually blocks.
An open crash carries no red anybody can own, and a red the run printed before
it died still closes the three ordinary ways.

**And a flag is not a value.** `--evidence --run <id>` used to yield the literal
`--run` as the written evidence, which the draft — handed a non-empty string —
signed the record on. The argument reading is now its own exported function
(`closureArgs`) with its own cases, because it was the one door in this CLI that
no test went through.

## The world seed is pinned AT THE LAUNCHER (points 549/557)

The game draws its settlement layouts from one run seed, random unless the
DEV-only `?seed=<n>` pins it. Unseeded, a suite walks a different world every
attempt: `polish` gave eight attempts and no two the same verdict, its two reds
on `zulu village hut` naming two DIFFERENT huts through the same picker. So the
lane pins the seed — every check still decides on the picture the game draws, on
the SAME world each time, which is what makes a verdict repeatable at all.

**One route, no per-suite plumbing.** `applySeedRoute` (`verify-seed.mjs`) is
applied where the browser is OPENED — `_browser.mjs` (`launchVerifyBrowser`),
`_boot.mjs` (`bootGame`) and `crossbrowser.mjs`'s per-engine launch — and wraps
`page.goto`, so whatever URL the runner hands a suite arrives seeded. A suite
therefore inherits the pin by opening a browser and cannot fall out of it.

That shape is the point-557 repair: the pin used to sit at a call site.
`collision.mjs` wrote `?seed=42` into its DEFAULT url, which
`process.env.BASE_URL ?? …` discards the moment `run-all` passes a port — so it
had been running unseeded for weeks while its comment claimed determinism. **A
dead pin is worse than no pin**: when such a suite rotates, the log says the
layout was fixed and the reader rules the layout out first. `verify-seed.test.mjs`
now fails on that wiring — on a `seed=` literal in a suite, on a suite that opens
a browser outside the route, and on a launcher that stops applying it.

**Every run says which world it walks**, in the suite's own output:

```
# world seed 42 — pinned at the launcher (point 549); VERIFY_SEED=random sweeps another world
# world seed NOT APPLIED — preview: the production build reads no ?seed …
```

`UNSEEDED_SUITES` in `verify-seed.mjs` names the deliberate exemptions with their
reason; `preview` is the only one (the prod build carries no dev hook, so it
cannot be pinned at all). Being listed there is a claim that PRINTS.

**The cost, and how it is covered (decided with point 557).** A lane pinned to
one seed only ever photographs ONE world, so a layout defect that needs a
different seed goes unseen. The everyday gate keeps the pin — a repeatable
verdict is what a gate is for — and the other worlds are covered by an occasional
SWEEP:

```
VERIFY_SEED=random npm run test:large     # draws a seed, prints it, runs on it
VERIFY_SEED=1234567 npm run test:large    # reproduce exactly what the sweep found
```

The seed is drawn in Node, not left to the game, precisely so the run can name
it: a red from a sweep is reproduced by pinning the number it printed. Run the
sweep at each closing cycle (§7.2) and with the bundle's LARGE whenever the
bundle changed settlement layout code;
an unrecognised `VERIFY_SEED` value throws rather than quietly running pinned.
**Accepted residual:** between two sweeps a seed-specific layout defect can sit
unnoticed. That is deliberate — the alternative, a rotating seed on the daily
gate, buys breadth by giving up the repeatable verdict point 549 was created to
restore.

## Screenshots are NOT comparable between runs (point 361)

The frames these suites write cannot be diffed against a stored baseline, and
this is measured, not suspected. `node scripts/picture-stability.mjs <suite>`
runs a suite twice on identical code and reports how far each frame moved:
`world` on WebGL 2 moved **every one of its eight frames** between 11 % and 98 %
of pixels, in a different rank order each time, while the smallest real defect
in the project's historical picture-caught bugs moved 0.75 %. One pair had
captured different views of different places — the capture races the camera
settle under load, and the suite passes either way because its assertions never
look at the frame.

Consequences for anyone extending this directory:

- **A screenshot is documentation, not an assertion.** Assert on the DOM, on
  `window.__camera` projections or on numeric probes; never on a stored image.
- **No golden-image gate, no cross-backend pixel diff, no diff-derived crop**
  until the probe reports STABLE. The rejected levers and the case that killed
  each are in `docs/picture-check-levers.md` §3.4; what the check costs is in
  `docs/picture-check-cost.md`.
- **A new frame should wait for the picture it names.** Poll the app's own state
  until the view has settled rather than a fixed wait (see `fixedWaits.mjs`);
  that is also the first work any future determinism effort has to do.
- **Measure a BUILT scene, and say so (point 499).** `_browser.mjs` carries two
  helpers for exactly this, and anything reading pixels or a settling value should
  use them: `waitForSceneBuilt(page)` waits for the renderer's triangle count to
  pass a floor and stop GROWING for 5 s, and `waitForReadingStable(page, readFn)`
  watches EVERY number a reading carries — the ones the check asserts, not one
  proxy beside them — and reports whether it truly settled, with `requireChange`
  for a value pushed into the scene that needs a moment to take hold. Both return
  their verdict rather than a bare value, so a suite can FAIL with "the scene never
  finished" instead of measuring an empty frame. Traced on the container host: the
  first-person scene is black at 3 s, sits still at 33 346 triangles from 9 s to
  13 s, and only reaches its final 83 037 at 24.6 s. Six checks across four suites
  were reporting product failures against pictures and readings that had not
  formed — a black frame reads as "no ground detail", an unrendered probe pair as
  "no fire shadow", a half-lerped season as "the preset is wrong".

## A frame must show what its name claims (point 375)

The consequence above has teeth now. Two runs of `world` on identical code
photographed different places — `12-worldmodel-lake-victoria` caught the settled
lake once and a mid-travel landscape the other time — and both exited 0. So the
check moved to the SHUTTER: `frameShutter(page, OUT)` returns
`shot(name, declaration)`, and before the PNG is written the declared subject is
projected through the LIVE camera (`__camera.onScreen`/`ndc` in the bird's-eye
view, the place camera's own matrices inside a settlement), never against an
assumed radius. A subject that is not in the picture FAILS the suite, naming the
frame, what it claimed and what was found instead — and the file is not written.

| Declaration | Subject | Checked by |
|---|---|---|
| `{ world: { lat, lon } }` or `{ world: { x, z } }` | a place, a landmark, a live thing in the scene | projected to NDC through `__camera`; the camera must also have SETTLED (`settle: false` for a deliberately moving frame) |
| `{ local: { x, z, y? } }` | a building, prop or silhouette inside a settlement | projected through `__placeCamera`'s own matrices |
| `{ place: '<id>' }` | the interior of that settlement | the game stands in it |
| `{ element: '<selector>' }` | a HUD/overlay/dialog frame | EVERY match is examined; one of them must be shown and inside the viewport (`locator:` also shoots that element) |
| `{ general: '<why>' }` | a deliberate general view | nothing — but the REASON is mandatory, so a missing subject check is never an oversight |

`scene: 'travel' \| 'place'` is implied by the first three and may be added to
any of them. The judgement, the message and the declaration rules are pure
(`frameSubject-core.mjs`, pinned by `frameSubject.test.mjs`); only the probe, the
settle poll and the write live in `frameSubject.mjs`. The same test file carries
the GATE: a `page.screenshot({ path })` anywhere in this directory outside the
shutter fails the unit layer, so a new frame cannot skip its declaration. (A
screenshot WITHOUT a path is a pixel probe and declares no subject — it is a
measurement, not evidence; `shot()` returns the buffer for the few frames that
are both.)

**Every capture carries the harness budget (point 492).** The write and the
pathless pixel probe are one budget from one place — `CAPTURE_BUDGET_MS` in
`frameSubject.mjs`, 120 s, with the reason written beside it. A probe therefore
goes through `capturePixels(page, '<site>', { clip?, locator? })` rather than
`page.screenshot(...)`: on a GPU-less host under suite load Playwright's silent
30 s default is exceeded exactly as the writes' was, and the suite then dies far
from the check it was running. An exceeded budget names the harness and the site
instead of surfacing as a bare Playwright timeout, and the second gate in
`frameSubject.test.mjs` (`findUnbudgetedCaptures`) fails the unit layer on a raw
`.screenshot(` left anywhere in this directory.

`FRAME_SUBJECT_SELFTEST=1 node scripts/verify/world.mjs` proves the gate still
bites — it stands the traveller in Cairo, claims Lake Victoria, and requires the
capture to be refused and no file written.

### …and the picture must be DRAWN when it is taken (point 489)

Proving the aim is not enough: a subject projects into an empty grey frame
exactly as well as into a finished one. Measured on the Linux container host, the
travel scene climbs from 99 draw calls / 5.5k triangles at 5 s to 222 / 745k at
30 s, and two suites photographed that gap and exited 0 — `world` a 47 kB blank
village, `collision` an empty `52-collision-port-wall.png`. Neither waited on the
clock alone; `world` waited on a healthy frame RATE, which an EMPTY scene reaches
fastest of all.

So the shutter also waits for the scene to be DRAWN, for every frame whose
subject lives in it. How much it waits for is the frame's own declaration
(`sceneReadyMode`): an `element` frame waits for nothing (its subject is DOM); a
frame taken deliberately in motion (`settle: false` — the crocodile's lunge, the
fire line) waits only until there IS a picture, because a quiet window would
photograph the aftermath; everything else waits for the scene to stand still.
`sceneReady: true|false` overrides either way. The condition is the renderer's own PER-FRAME
counters — `info.render.drawCalls` and `info.render.triangles`, never the
cumulative `info.render.calls`, which climbs on a finished scene as fast as on a
building one — standing still within 10 % over a trailing 5 s window, above a
floor of 20 000 triangles. Judged on the SPREAD, not on growth: a falling count
is a region unloading after a jump, which is no more a finished picture. The
tolerance is relative because a finished scene never stands perfectly still —
wildlife and culling moved the counts by 1-7 % in every settled state measured,
against 20-98 % while building.

The wait is polled, never a fixed sleep, and a scene that does not settle inside
`timeoutMs` (120 s) REFUSES the frame loudly instead of writing half a picture.
The verdict is pure (`sceneReady-core.mjs`, pinned by `sceneReady.test.mjs`
including its timeout path); the in-page sampler and the poll live in
`frameSubject.mjs`. A page with no `window.__renderer` at all (the production
preview) cannot be judged and is not held up — the frame is written with that
said in its log line. The live proof runs in `world.mjs`: the first world frame
is taken straight out of the scene switch, with nothing waiting in between, and
its own byte count is asserted against the blank picture (measured here: 37-48 kB
empty, 1008 kB drawn).

**Its first finding, and what it was (27.07.2026).** `polish`'s
`93-orientation-highlight` was refused on a quiet machine, twice: no
`.building-highlight` was inside the viewport. The §17.3 feature was sound — the
gift is accepted and both markers render — the FRAME was simply never aimed.
`probeSilhouetteFooting` borrows the camera to walk the player onto every
panorama silhouette's bearing and used to hand back only x/z, so the yaw stayed
on the last silhouette and every frame after it inherited that aim; measured
live, the markers then projected to ndc (26.2, 12.6) and (1.62, 1.63). The probe
now restores the whole pose, and the frame aims itself at the marked building.
Read it as the model case: when the shutter refuses, ask FIRST whether the frame
was ever pointed at its subject. Do NOT resolve a refusal by redeclaring the
frame `general` — a check that reports its own subject as optional is the
failure this mechanism exists to prevent.

## Continuous communication expedition

`VERIFY_GL=webgpu npm test -- communication --section=continuous-route` runs
one entry-to-fit expedition; repeat with `VERIFY_GL=webgl` for message-first.
The suite asserts its actual backend and uses ordinary input after its recorded
pre-entry setup. Its named frames, stereo WAV windows, audio JSON receipts,
route video and English/German journal text share a unique run prefix under
`verification/`. See [the route and artifact guide](../../docs/communication-playthrough.md#runnable-continuous-harness-authored-not-browser-executed).

## Verification rules extracted from the per-turn policy

Exercise features at states a player can reach. In bird's-eye view the ordinary
zoom range is 0.125–0.5 (default 0.5); use a debug-wide zoom only when testing
that control. Decide visibility by projecting the subject into the rendered
frame (`__camera.onScreen`/`ndc`), never from a guessed radius, fog distance, or
other proxy. A proxy can pass while the pixels remain wrong.

Every frame declares its subject at the shutter: `world` for a place or
landmark, `local`/`place` for settlement content, `element` for an interface target,
or `general` with a reason. `frameSubject.mjs` refuses a frame that does not show
the named subject, and the unit layer refuses screenshot writes outside the
shutter.

Every browser suite launches through `launchVerifyBrowser()` and calls
`assertBackend` after `window.__renderer` appears. WebGPU is the ordinary and
SMALL lane; LARGE runs the full WebGL 2 regression and then the WebGPU render
suites. `touch` and `voice` route to WebGL 2 because headless WebGPU cannot drive
them. `docs`, `board-layout` and `preview` are exempt: the first is pure Node, the
second renders the published board rather than the game, and the third
intentionally lacks the dev-only renderer probe. The accepted residual
is explicit: a WebGL-2-only regression can surface at the next LARGE.

A red closes only through a named fix, a charge to the owning open point via
`scripts/render-verify-charges.mjs`, or a newly filed point. Passing on retry is
SUSPECT and covers nothing; `--defer` waives one record but does not close it.
To test a load hypothesis, use `scripts/throttle-probe.mjs` rather than inferring
it from a later green.

## Headless limitations

WebGPU IS drivable headless — but only through a **system Chrome/Chromium**
(on Linux the probed binary via `executablePath`, elsewhere `channel: 'chrome'`,
with `--headless=new` on a localhost page, which `_browser.mjs` selects for
`VERIFY_GL=webgpu`); Playwright's *bundled* Chromium has no WebGPU
adapter and silently falls back, which is exactly what `assertBackend` now makes
loud. Two suites stay WebGL2-only (`touch`, `voice`): headless WebGPU under
system Chrome drives neither the CDP touch events nor the TTS speak state, and
both were verified to render correctly on the WebGL 2 path. They are ROUTED to
that lane wherever a run picks them (point 571 above), so making WebGPU the
everyday lane did not take them out of the everyday gate.

Two documented backend differences (the first a fixed WebGPU shader bug, the
second a headless-only artifact):

- **Ground black-patch class (point 111).** `pow(negative, y)` is `NaN` on
  WGSL/WebGPU but returns a value on GLSL/WebGL 2, so a shader that fed a
  possibly-negative base into `pow` (the ground's Worley `oneMinus().pow(3)`)
  blackened only on WebGPU. The fix clamps the base; the class is a reminder that
  a clean WebGL 2 run does not prove WebGPU shader math.

- **~15 s rAF stall in the built app (point 105) — headless-only artifact.** The
  `vite preview`/production bundle showed a ~15 s requestAnimationFrame gap
  ~14.5 s after boot on a fresh headless profile (TTS-independent; dev was clean).
  The user confirmed on real Chromium/WebGPU (deployed page, fresh tab, ~30 s
  idle) that **no freeze occurs on real hardware**, so it is an artifact of the
  headless WebGL 2 fallback path (compositor/GPU-process timing), not a bug.
  Closed 15.07.2026; nothing to fix.
