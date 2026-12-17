# TASKS — sequential feature batch

The OPEN work order. A ticked point moves, verbatim and with its number, into
`docs/tasks-archive.md`; `tasks-archive-guard` blocks a tick left behind here.
States are `[ ]` open and `[x]` done — nothing in between.

**Where the rules live.** The build, the test tiers, the branch/merge workflow
and the closing cycle are in CLAUDE.md (§5, §6, §7.2, §9), not here. The WORKING
ORDER is the order of the open points IN THIS FILE; the dashboard's Warteschlange
is derived from it (`board-queue.mjs`) and `queue-order-guard` keeps them in
sync — a second place for one fact is the drift this project keeps paying for.

This file and every entry in it are written in English. Point titles use sentence case rather than full uppercase;
acronyms and individual emphasised words may stay capitalised. Commit messages never reference the point number.

**A point may state its acceptance condition machine-readably**, because prose
alone let a point be ticked for feeling finished. A body line beginning `PROOF:`
names a command; the tick is refused until it has run at the CURRENT HEAD
(`node scripts/point-proof-guard.mjs --ran <N> --evidence "<result>"`; `--status`
lists what is outstanding). Opt-in, EVERY such line demanded, and one inside a
code span or quotes — as here — is prose, not a demand.

## Regression command

```sh
npm run test:unit   # fast layer (jsdom) — always
npm run test:small  # + the everyday browser gate
npm test            # LARGE: build → lint → vitest → every suite → preview
```

Per point: build + lint + audit + the whole Vitest layer, plus the browser suites
the diff touches. LARGE runs once per BUNDLE and before every closing, plus inside
the bundle that touches a scene core (TravelScene/Wildlife/PlaceScene, the
renderer/post pipeline, store.ts) and whenever a flake retry failed twice.

Diff → browser-suite mapping: `src/i18n/` → i18n · store/systems logic → Vitest
only (flow if the core loop is touched) · `src/scenes/place/` → collision,
polish, settings · `src/scenes/travel/` → enrichments, events, health ·
`src/render/` → settings, enrichments, polish · `src/ui/` → i18n, enrichments,
settings, flow · journal/TTS → voice, handwriting · `src/world/` → world,
enrichments · `scripts/verify/X.mjs` → X itself · `*.md` → docs. When unsure,
include the suite.

Flake policy: if exactly ONE suite fails on a check from this list — its only
home — rerun that suite standalone once; green counts and is noted in the tick,
red twice is a real investigation. The list: the movement 0.00 m read, the bathe
probability, TTS timing, the calf-sacrifice behaviour window, frame-starved
screenshot probes, the spawn body-spacing settle window. WATCHDOG: if this
scoping ever lets through a bug a full run would have caught, report it to the
user at once and the policy is reconsidered.

**Every point adds a test on the appropriate layer** — Vitest for anything
assertable without a browser, a browser suite only for the
scene/RAF/geometry/CSS/audio/screenshot cases (`scripts/verify/README.md`).

On failure after correction attempts: STOP, report, do not build on a broken base.
Tests are never weakened; a red run is fixed in the production code.

**Where doc updates go (user 26.07.2026):** CLAUDE.md §7.1 states WHAT must hold,
`docs/acceptance-evidence.md` proves it under the same number. A changed or added
behaviour updates BOTH in one commit; a point that only adds a test touches the
evidence alone. Older specs saying "CLAUDE.md §7.1" mean both halves.

## Work packages (bundles)

Open points are worked in BUNDLES: one branch, one verification, one regression
round, a commit per member point. `docs/work-packages.md` is the table — which
point sits where, what stays unbundled, in what order. Every open point appears
there exactly once; a new point joins a bundle when appended.

## Checklist

THE ORDER OF THIS RELEASE (user 12.08.2026, stated repeatedly and forgotten as often):
everything that touches the COMMUNICATION MECHANIC comes FIRST — the mechanic itself, the
proof text that signs it off, and the bugs that keep the user from ever reaching it in play —
then point 633 (the closing run), then point 174 (the tag). A newly appended point of that
kind is MOVED to the front in the same turn that files it; leaving it where append-and-defer
put it is the mistake this line exists to stop.


- [ ] 1673. Four-eyes triage of queue and backlog: delete obsolete points, merge overlapping ones, reorder with game before infrastructure as a soft rule
  User order 17.12.2026, given in chat to a session that did not hold the batch. The queue holds 177 open points plus the backlog; many are old and some may be obsolete or overlapping. The order is placed at the head of the queue so that later work runs on a cleaned, sensibly ordered queue.
  FINAL STATE (four-eyes queue and backlog triage, placed at the HEAD of the queue):
  1. OBSOLETE: every open point in TASKS.md and every entry in docs/backlog.md is judged obsolete or still valid. An obsolete one is deleted (point: moved to docs/tasks-archive.md as closed-obsolete with a one-line reason; backlog entry: removed with its reason recorded in the closing commit). Obsolete means e.g. already delivered elsewhere, replaced by a later point or decision, its subject no longer existing, or contradicting design.md/CLAUDE.md as they stand now.
  2. MERGE: among the survivors, points or backlog entries that should sensibly be one piece of work (same mechanism, same files, same defect class, one depends on the other being done in the same change) are merged into one; the merged text keeps every distinct requirement of its sources and names the merged numbers.
  3. ORDER: the remaining points are put into a sensible work order. Game tasks tend to come before infrastructure tasks, but this is NOT a hard rule: an infrastructure task may come earlier whenever there is a good reason for it. The user's two examples are only examples, not a closed list: it clearly speeds up working the queue and its effort pays for itself quickly, or it clearly reduces token consumption. Each infrastructure task placed ahead of game tasks names its reason in the evidence.
  4. FOUR EYES (CLAUDE.md section 6, divergent work): two models judge blind-parallel from identical inputs (obsolete list, merge list, proposed order, each with a one-line reason per item); a third model merges and counts ids through scripts/blind-merge.mjs; cross-vendor pairs preferred, a weaker same-model fallback recorded as such. Only the merged result is applied.
  5. EVIDENCE: the point records counts before and after (open points, backlog entries), the list of deletions and merges with reasons, and the new order's head with its rationale.
  VERIFIABLE: scripts/tasks-source.mjs and the board read the new order; every deleted or merged number appears in the record with its reason; no open requirement is lost in a merge.
  Source: user request of 17.12.2026 09:33 UTC via the findings carrier (session unknown); approved: "Ja, übergib den Auftrag."
  Bundle: Chat & Tafel.

- [ ] 1660. Cairo playable on the low preset on the Intel Gen 8 PC: Low retune and F8 acceptance AWAITING-CONFIRMATION(2026-12-14; user-input: Shift+F8-Diagnoselauf auf dem Intel-Gen-8-PC mit Chrome und WebGPU auf dem aktuellen main-Build mit Punkt 1659, hand back: die gespeicherte Diagnose-Berichtsdatei, where: in den Chat oder nach local/, safe prepared state: Punkt 1659 ist seit 14.12. 19:09 auf main, 1660 ändert Low erst nach dem Bericht)
  Split from point 1659 (10.12.2026): part C of the user's three-run sequence; it starts only after point 1659 has landed and the user has delivered the Shift+F8 report from that build.
  Blocked on: the user's Shift+F8 run on the Intel Gen 8 PC (WebGPU) with point 1659's build.
  Final state:
  1. After the user's Shift+F8 run: change the Low preset values only on measured causes from that report, each change named with its measured saving.
  2. Acceptance = the user's F8 run on the same PC: all four phases complete without abort; Low mostly above 30 fps and rarely below 20 fps in the three travel phases; Cairo mostly above 20 fps without hitches above 500 ms (Cairo target confirmed by the user 10.12.2026 09:25 UTC: "Ja, das passt so. Damit ist die Rückfrage beantwortet und die Entscheidungskarte kann weg.").
  Source: point 1659 (user request of 10.12.2026 09:21 UTC, session 18d8ca7b).
  Criticality: high — user order, queue front after 1659.
  Bundle: Steuerung & Performance.

- [ ] 622. A verify run that ran nothing reports green, and an unknown flag runs
  EVERYTHING (found 10.08.2026 while verifying point 592; bundle Prüfkosten).
  Two shapes of the same hole in `scripts/verify/tiers.mjs`' `parseArgs`, both
  reproduced today: `node scripts/verify/run-logged.mjs --help` sorted `--help`
  into `flags`, left `filter` empty and therefore started a FULL both-backends
  LARGE run (killed after it had booted); `node scripts/verify/run-all.mjs helth`
  intersected a typo'd suite name to the EMPTY set and printed `ALL GREEN — 0
  suites run` in under a second. The second is the dangerous one — it is a green
  verdict for a run that proved nothing, the failure class points 375 and 574
  exist for; the first only burns 42 minutes.
  FINAL STATE:
  1. An argument the runner does not know is REFUSED before anything is built or
     booted — an unknown flag and a filter token naming no suite each exit
     non-zero within a tenth of a second and name what does exist. The
     `--section` path's early validation in `run-all.mjs` is the model and the
     place to join.
  2. `--help` / `-h` prints the usage of `run-all.mjs` and of
     `scripts/verify/run-logged.mjs` and exits 0 WITHOUT running anything.
  3. A run whose chosen suite set is EMPTY is never GREEN: it exits non-zero and
     names the filter that matched nothing. "0 suites run" is a failure verdict.
  4. `scripts/verify/tiers.test.mjs` pins all three in the fast layer, including
     that a KNOWN flag (`--baseline`, `--section=…`, `--quiet`) still parses.
  VERIFIABLE: `node scripts/verify/run-all.mjs helth` exits non-zero naming the
  suites, `node scripts/verify/run-logged.mjs --help` prints usage and runs
  nothing, `npm run test:unit` green.
  Criticality: medium — it touches the argument path of every regression command,
  so a mistake there silences the whole gate; the other model's mechanism review
  applies.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U15): Handle help and invalid selections before boot, and fail a run that selects zero suites.
  Merged from point 1192 (verbatim):
    - [ ] 1192. A verification run that ran no suite is RED, never GREEN.
      PROBLEM. `npm test -- 'polish --section=village-loom'` (the suite and flag as ONE argument,
      as an unsplit zsh variable passes them) printed `ALL GREEN — 0 suites run` and a GREEN
      receipt with `suites: (none recorded)`, frames 0/0 (23.09.2026, 1174 worktree,
      `local/verify-logs/2026-09-23T05-51-19-866-polish_--section_village-loom.log`). Such a
      receipt can stand in for a ladder rung or a point's suite evidence: a false approval.
      FINAL STATE: `scripts/verify/run-all.mjs` exits non-zero with a named cause when the
      selected suite list is empty or an argument names no known suite; the receipt says RED.
      A unit test calls the real selection with an unknown/merged argument and asserts the red.
      Criticality: medium — permits a false approval (CLAUDE.md §2 finding intake).
      Refs: scripts/verify/run-all.mjs:717, scripts/verify/tiers.mjs (`parseArgs`, `suitesFor`).
      Bundle: Modell & Wächter
  Merged from backlog entry (verbatim):
    ## `run-logged.mjs --help` starts a full LARGE run instead of printing help (measured 10.09.2026)
    Non-blocking, collected — and the third relative of the two entries above, all of them a run paid
    for by something other than the work it was meant to cover. `scripts/verify/run-logged.mjs` treats
    every argument as a suite selector and has no help branch, so `node scripts/verify/run-logged.mjs
    --help` does not print usage: it launches the default LARGE regression — build, lint, the whole
    unit suite, then both browser lanes — under the command name `verify --help`.
    It is not a one-off. The run store holds five such records: `local/verify-logs` in the main tree
    carries `verify --help` runs from 07.09., 08.09. and 09.09., the point-1065 worktree carries one
    from 09.09., and this session started a sixth at 11:43 UTC while looking for the launch command
    and killed it by hand a minute later. Each accident costs up to a two-hour run on a shared machine
    and leaves a junk receipt that `run-wait --status` will happily report as the last run — the
    09.09. one still reads `verify --help — RED` there, which is the shape of a real red.
    The fix is a few lines: recognise `--help`/`-h` before the suite parse and print the usage block
    `run-wait.mjs` already prints. Nobody needs to do it today; whoever next touches that file can.
    It is also not confined to that one file. Two more of the same shape were measured the same day,
    both of them by a session that was only looking for a usage line: `node scripts/verify/run-all.mjs
    --help` opened the LARGE regression and had passed build, lint and the type-check before it was
    killed by hand, and `node scripts/retro-refresh.mjs --help` silently RAN the refresh and rewrote
    the retrospective's timestamp. Neither refuses an unknown flag; both treat it as ordinary input.
    Whoever takes the fix should recognise `--help`/`-h` in all three.
  Merged from backlog entry (verbatim):
    ## `--help` startet auf den beiden schwersten Einstiegen einen vollen Prüflauf (16.09.2026)
    Beim Bearbeiten von Punkt 1137 selbst aufgelaufen: `node
    scripts/verify/run-logged.mjs --help` und `node scripts/verify/run-all.mjs
    --help` geben keine Hilfe aus, sondern starten die volle LARGE-Regression über
    beide Grafikwege — gemessen rund zwei Stunden. `parseArgs` in
    `scripts/verify/tiers.mjs` sammelt jedes `-`-Argument nur in `flags` ein; damit
    bleibt `filter` leer und `tier` null, und genau das ist die Signatur des
    vollen Laufs (`fullRun`, `isLargeEquivalent`). `run-logged.mjs` reicht alles
    weiter, was es nicht selbst verbraucht, also auch `--help`.
    Verschärfend ist die Uneinheitlichkeit: `scripts/verify/run-wait.mjs --help`
    gibt eine ordentliche Hilfe aus. Wer sie dort lernt, probiert sie beim Nachbarn.
    Wirkung am 16.09.2026: ein ungewollter LARGE-Lauf, der dem echten Lauf desselben
    Punktes die Maschine streitig machte und dessen Ruhe-Annahme entwertete. Weil
    der Aufruf in `head -40` lief, wäre er zusätzlich mitten im Lauf über ein
    geschlossenes Rohr gestorben.
    Nicht als Punkt eingereiht: kein Spielerimpakt, keine Datenfrage, keine
    Blockade, und der Lauf wird korrekt aufgezeichnet — es gibt keine falsche
    Freigabe. Der billige Weg wäre eine Zeile in beiden Einstiegen, die `--help`
    und `-h` vor jeder Arbeit abfängt und die Nutzungszeile druckt, die in
    `run-logged.mjs` bereits im Kopfkommentar steht.
    WIEDERHOLUNG AM 17.09.2026, und zwar genau auf dem hier beschriebenen Weg: Die
    Nachfolgesitzung kannte `run-wait.mjs --help`, probierte es beim Nachbarn
    `run-all.mjs` und startete einen vollen Lauf, den sie nach rund 40 Sekunden
    abbrach. Zweimal in zwölf Stunden, von zwei verschiedenen Sitzungen, ist keine
    Unachtsamkeit mehr, sondern die vorhergesagte Wirkung. Der Eintrag wird nicht
    verdoppelt; die Lehre steht jetzt zusätzlich im Gedächtnis, wo sie vor dem
    Aufruf gelesen wird, statt nur hier, wo sie danach gefunden wird.

- [ ] 1668. The seeded tomb can lie in the Nile, and a dig from the water can win
  The world plausibility audit (point 205, `docs/audits/205-world-plausibility.md` section D) reproduced it: seed 42 rounds the generated tomb onto the Nile at 25.7° N, 32.9° E, and the excavation action is accepted while the expedition swims there (`src/state/store.ts` generation and dig, `src/scenes/travel/TravelScene.tsx` use key, `src/world/terrain.ts`).
  Final state: tomb generation validates the ROUNDED candidate on dry land (re-drawing otherwise), and the normal excavation action is refused on water/ocean cells.
  Verifiable: a Vitest case for seed 42 and a sweep of seeds asserting every generated tomb lies on land; a unit case refusing a dig in water.
  Source: point 205 audit, 16.12.2026.
  Bundle: unbundled.

- [ ] 1670. The crocodile random event can strike on the open ocean
  `src/state/store.ts` sets `inWater = terrain === 'water' || terrain === 'ocean'`, and the `crocodileAttack` chance in `src/systems/events.ts` only requires `inWater`, while the drawn crocodile ambush in `src/scenes/travel/wildlifeBehavior.ts` excludes the ocean. Two rules for one animal disagree, and the event one is wrong for a freshwater/estuarine animal (audit `docs/audits/205-world-plausibility.md` section D).
  Final state: one shared, coordinate-aware crocodile-habitat predicate governs both the event and the ambush: rivers, lakes and coastal estuaries yes, open ocean no.
  Verifiable: Vitest cases for freshwater, coastal ocean and offshore contexts on both paths.
  Source: point 205 audit, 16.12.2026.
  Bundle: Tierverhalten.

- [ ] 1669. The White Nile bypasses Lake Albert
  The river line runs east of the Lake Albert polygon without touching it, although Baker (The Albert N'yanza, 1866, ch. XXI) attests the Victoria Nile entering and the White Nile leaving the lake at its northern end (`src/world/data/rivers.ts`, `src/world/data/lakes.ts`; audit `docs/audits/205-world-plausibility.md` section D).
  Final state: the river graph has an inlet into and an outlet from Lake Albert at the attested northern end; travel and drawn flow stay continuous across the junction.
  Verifiable: a Vitest geometry case asserting both river contacts with the lake polygon; picture check of the junction on both backends.
  Source: point 205 audit, 16.12.2026.
  Bundle: Wetter & Wasser.

- [ ] 1672. The Bandiagara landmark lacks the village at the foot of the cliff its own clue describes
  The clue journal text (`src/i18n/en.ts` fit entry) speaks of the settlement at the cliff foot, but the cliff builder in `src/render/landmarks.ts` draws only cliff granaries and burial places; the Dogon villages of the escarpment lie on the talus below (UNESCO World Heritage List 516).
  Final state: a small occupied cluster stands beside the talus, clear of the socket in `src/world/forms.ts`, visibly distinct from the cliff granaries and burial places.
  Verifiable: picture check on both backends; a unit case asserting the cluster does not overlap the socket.
  Source: point 205 audit, 16.12.2026.
  Bundle: Siedlungsgeometrie.

- [ ] 1472. Continuous route's downstream step finds no route from a water standpoint near Bandiagara
  Source: v0.3.1 closing LARGE on aed84aa2f, WebGPU (`local/verify-logs/2026-10-30T06-59-46-060-large.log`,
  30.10.2026): communication `continuous-route` "continuous route at 8-downstream-destination: No
  traversable route" — the traveller stood at lat 14.5628 / lon -3.8854 on terrain "water" (target
  x -34, z -141, toast "Discovered: Bandiagara"). The section alone on the same head (09:58 run) passed
  step 8, so it does not reproduce on every run.
  Final state:
  - The cause is measured: how the traveller came to stand on a water cell at the step-8 start (route
    overshoot, river crossing, spawn) and whether a player can reach the same state.
  - If a player can: the route or the movement keeps the traveller off untraversable water, with a unit
    test; otherwise the test's standpoint is corrected with that reason. Green in a whole communication
    run on WebGL 2 and WebGPU; its charge in scripts/render-verify-charges.mjs is struck.
  Tests: Vitest for a movement/route fix; the existing Playwright step.
  Bundle: Testinfrastruktur.
  Criticality: medium - possibly a player stuck on water; until measured, a false red costs a full LARGE.

- [ ] 1671. The Kilwa Great Mosque landmark shows a straight lintel instead of its coral-stone vaulting
  `src/render/landmarks.ts` draws the Kilwa ruin as a lone straight span; the Great Mosque of Kilwa Kisiwani is a coral-masonry building with domes and vaults (UNESCO World Heritage List 144), ruined by 1890.
  Final state: the landmark shows a broken coral-masonry arch/vault silhouette instead of the lintel, kept conservative where the 1890 roof state is not evidenced.
  Verifiable: picture check of the landmark on both backends; existing landmark geometry tests stay green.
  Source: point 205 audit, 16.12.2026.
  Bundle: Siedlungsgeometrie.

- [ ] 1497. LOW geometry lever for the travel terrain (split from point 310, 10.11.2026)
  Source: point 310's cloud author (handover 799bbdd, 10.11.2026) named every travel system for F8
  and recomputed the constant unnamed 425,118-triangle group at LOW (docs/bench/310-projection.md):
  `travel-terrain` 352,832 tris (83 %), `travel-sea` 64,800 (15 %), the river ribbon at most 5,876
  (1.4 %). Point 310's lever (c) assumed the group was river water; a coarser ribbon would remove at
  most ~2,900 triangles, so (c) was not built there and is split off here with the corrected target.
  Final state:
  - A calibratable LOW geometry lever for the terrain chunks (e.g. fewer segments per ring at LOW,
    in `src/config/quality.ts` with entries in all three QUALITY_PRESETS levels, debug-tunable,
    read through the effective-selector pattern); the touch preset stays a subset of low.
  - Every §11.3 invariant keeps passing at LOW: rivers lie in their carved beds, never buried, one
    continuous ribbon (enrichments `rivers` and `water-stability` sections), no seam between chunks.
  - The removed triangles are computed against the 310 projection table, and a before/after F8 run
    of the three bench phases at LOW confirms the relative drop.
  Tests: a Vitest case per new preset key; the enrichments river sections and a LOW picture on both
  backends.
  Bundle: Steuerung & Performance.

- [ ] 1500. LOW detail: every collidable tree keeps its body under the density lever
  Finding 11.11.2026 (render-verify-guard): recorded enrichments runs before 11.11.2026 04:05 on both backends (webgpu and webgl) each carry the red 'LOW: collidable trees draw in full under the density lever' (scripts/verify/enrichments.mjs, LOW preset block); no open point owns it, the LOW preset point was settled in e16d89fe1. Player impact: under the LOW detail level a collidable plant (acacia, jungle, palm, baobab, kopje) of the full fill can be missing from the thinned fill, so the traveller collides with a tree that is not drawn.
  Final state: under LOW every collidable plant of the full fill is drawn in the thinned fill on the same ground (thinned count equals full count, none missing); only the small dressing (bush, rock, termite, deadtree, papyrus) is thinned.
  Test: Vitest on the density-lever fill (collidable species exempt from thinning); `npm test -- enrichments` LOW section green on both backends with the 310-low-savanna picture.
  Bundle: Steuerung & Performance.

- [ ] 1564. The FPS counter keeps reading 60 FPS after the GPU device is lost
  Measured 20.11.2026 (point 507 probe, CDP Browser.crashGpuProcess, both backends): after the loss
  three's render() returns early, the picture is black and the device-lost notice shows, yet the
  corner counter still reads "60 FPS" — the empty-frame rate the benchmark now refuses to report.
  Player impact: a dead picture is labelled as running smoothly.
  Final state: while `isDeviceLost()` the counter shows that drawing stopped instead of a rate.
  Test: Vitest (HUD counter with a simulated lost device).
  Source: finding of the 507 session, 20.11.2026 23:00.
  Bundle: Steuerung & Performance.

- [ ] 285. Hunt accumulation bugs and memory leaks — a repeatable Fable analysis
  (user 24.07.2026, learning from point 278: a fixed anchor drew ever more animals
  because streamed wildlife re-seeded on every return without releasing the
  re-homed originals — an UNBOUNDED growth that a normal test never caught because
  it only checks one moment, not a trend). Establish a proactive, REPEATABLE method
  — like point 205 is for world plausibility — that finds this whole bug class
  before the user does. Use MODEL DIVERSITY: a thorough FABLE analysis (different
  eyes than the Opus authors, per the audit rule), delivered in TWO prongs.
  PRONG A — CODE REVIEW for the leak/accumulation classes: resources created but
  never disposed (three.js geometries/materials/textures/render targets, instanced
  buffers — `renderer.info.memory` should be flat at a fixed state); growing
  collections never pruned (module-level Map/Set/array caches, the `refineCache`/
  `chunkLatestKey`/`spawnedChunks`-style maps, event/subscription registries);
  streaming or respawn that re-adds without truncating the previous fill (the 278
  class — re-seed keyed on distance while a re-homed entity outlives its key);
  React effects whose cleanup is missing or wrong (listeners, RAF, timers,
  observers); per-frame allocations that feed GC pressure. Produce a findings list,
  each with the file/line and the mechanism.
  PRONG B — RUNTIME TESTS that catch a TREND, not a moment: a reusable probe/harness
  (build on `scripts/perf-breakdown.mjs` + the point-277 count probes) that drives
  the real game over TIME — repeated jumps/round-trips between anchors, long driving,
  repeated place enter/leave (scene mount/unmount) cycles — and asserts that the
  measured quantities CONVERGE rather than grow: scene-graph triangle/mesh counts
  per system, `renderer.info.memory.geometries`/`.textures`, `performance.memory`
  JS heap (Chromium), instanced counts, and listener counts. A monotonic rise beyond
  a small tolerance over N cycles is a finding. Make it a script that can be re-run
  each release (a `scripts/verify/leaks.mjs` or a documented harness), on BOTH
  backends where the metric is backend-relevant.
  DELIVERABLE: the findings (evidence = the growth curve per finding), ranked by
  severity; propose fixes. Land the clear, self-contained fixes as their own atomic
  commits/points; file the larger ones as follow-up TASKS points. VERIFY each fix
  the point-278 way — a pure convergence test that FAILS on the old behaviour and a
  live trend check. DOCS: record the method and the run recipe (design.md where a
  system changes, plus a short `docs/leak-hunt.md` or a section in
  `docs/perf-276-findings.md`). This is analysis-first: diagnose and propose before
  changing load-bearing streaming/render code. Budget the fan-out (per the
  workflows-token-budget rule) — scope Prong A inline first, then run Prong B's
  harness. Implementation-ready.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U3): Use the recurring leak audit and round-trip harness to measure whether WebGL pipelines and WebGPU textures plateau over repeated visits.
  Merged from point 1570 (verbatim):
    - [ ] 1570. WebGL 2 pipeline count still drifts per settlement hop
      Final state: on WebGL 2, consecutive settlement hops (`render-place-hop-leak` chain, `src/render/renderLeak.ts`) hold the renderer's cached pipeline count at a bounded level like WebGPU does (the cause named: which programs or render-object variants WebGL 2 keeps per visit); the hop judge's pipelines leg is then armed on WebGL 2 too (`judgePlaceHop(..., judgePipelines)`, today WebGPU only).
      Observed problem: `polish-settlement`, WebGL 2, feat/1447 e79992b5f, 21.11.2026 22:14 UTC: places settle at 190-270 pipelines (WebGPU ~40-104), net growth over a 39-hop chain 129 -> 188 (bound 120 calibrated on WebGPU); same-place readings rise slowly (zulu-village 194 -> 257, bemba-village 192 -> 269 over ~30 hops, ~2 per hop). The WebGPU chain stays within the bound. Plain hops do NOT drift on WebGL 2 (probes 21.11.2026 23:20/23:28, worktree point-1447 `local/hop-probe-keys.mjs`, VERIFY_GL=webgl: zulu<->bemba 7 hops 65-87, cairo/tangier/bemba/maasai/zulu 12 hops 76-84); the growth comes from what polish-settlement does inside a visit (bisect its sections with the hop invariant on WebGL 2). Split 21.11.2026 from point 1447, whose pipelines bound is WebGPU-judged and WebGL-2-reported.
      Source: split from point 1447 (point did not converge on both backends); reproducible player impact on the WebGL 2 fallback (CLAUDE.md §2 finding intake). Related: 1447, 1566, 285.
      Bundle: Session- & Repo-Hygiene.
  Merged from point 1654 (verbatim):
    - [ ] 1654. WebGPU render textures grow by 20 after the first place visit
      Observed: full run VERIFY_GL=webgpu run-all communication on main 7b7a679 (10.12.2026 ~00:00): 11 pass, 1 fail at
      9-fit-and-journal: [ASSERT] render-texture-return-leak — textures after place visit 1: 62 -> 82 (+20, allowed +8).
      Log local/1646-full-webgpu.out. Not caused by 1646 (verify harness only).
      Final state: the cause is named (a real texture leak on returning from a place, or an allowance that does not
      match a legitimate one-time cache) and fixed on its side; `npm test -- communication --section=continuous-route`
      passes twice in a row on WebGPU, then the whole communication suite on both backends.
      Verifiable: Vitest for any pure disposal logic; the continuous-route section on WebGPU.
      Related: 1578 (render-pipeline-leak assertion on the first place visit) — check for a shared cause first.
      Source: agent finding of 09.12.2026 23:02 UTC via the findings carrier.
      Bundle: Testinfrastruktur.

- [ ] 733. The loading picture freezes about twice as long as its own budget allows (measured
  19.08.2026, 13:50 and 13:51, the first two runs after point 732 brought the picture lane back).
  MEASURED, twice, on `feat/732-verify-gpu-backend` at b2f6f5f5, backend WebGPU, frame written
  1/1: the `startup` suite's assertion "the loading picture never freezes longer than the balance
  budget (4000 ms, design.md §21.2)" fails with a worst standstill of 7632 / 8167 / 7833 / 7801 ms
  across the two runs' two sections — roughly 2x the budget. The breakdown is the same every time:
  blocked thread ~3.3 s, inside ONE animation frame ~2.3 s, unpainted ~7.8 s.
  IT IS NOT LOAD, and that was checked rather than assumed: the four readings sit within 7 % of
  each other across two runs at load average 3.1–4.7, where a load artefact scatters. It is also
  not new breakage — it is newly VISIBLE: the lane could not run on this host at all until 732, so
  this assertion had never been evaluated here.
  WHAT IS NOT YET KNOWN, and is the first half of the work: whether the freeze belongs to the APP
  (startup work on the main thread) or to the BACKEND the lane now uses. Point 732 restored the
  picture through ANGLE's surfaceless EGL route, and the WebGPU lane rides a COMPATIBILITY adapter
  there; a compat adapter's shader compilation could plausibly own the 2.3 s inside one frame. The
  two are distinguished by MEASUREMENT before anything is changed — the same run on the WebGL 2
  lane, and against the deployed build the user actually plays, decides which it is. Naming the
  wrong half here would rebuild the wrong thing.
  FINAL STATE:
  - THE CAUSE IS NAMED with a measurement that separates app from backend, and the answer is
    written down where the next reader finds it — including the case "the budget is right and the
    app is too slow" and the case "this backend cannot meet a budget written for another one",
    which have different remedies.
  - THE STANDSTILL COMES UNDER THE §21.2 BUDGET on the lane the player uses, or the budget is
    re-derived FROM A MEASUREMENT on the backends we actually ship and design.md §21.2 moves with
    it in the same commit. The budget is not simply raised to whatever the current number is: it
    is a promise to the player about the loading picture, so a raise needs the reason a player
    would accept.
  - THE 2.3 s INSIDE ONE ANIMATION FRAME is accounted for by name. A single frame holding the main
    thread that long is the sharpest clue in the reading and the most likely single cause.
  VERIFIABLE: `node scripts/verify/run-logged.mjs --suites startup` green on BOTH backends, and
  the measurement that separated app from backend recorded with its numbers, so a later regression
  can be compared against it rather than re-argued.
  QUEUE RANK: behind point 174, at the end of the order (user 07.09.2026, 21:38, ruling on the
  question why this point stood before the release: the long first load "war ja anscheinend schon
  lange so, dann kann es ruhig auch noch für diesen Release so bleiben"). It stood between the
  communication mechanic and the closing 633 for one mechanical reason — the `startup` suite is
  red and 633 drives a full LARGE — and that reason does not hold: the red is CHARGED to this
  point in `scripts/render-verify-charges.mjs`, and CLAUDE.md §7.2 closes a red that is charged to
  its owning point. What the closing owes instead is written into point 633, including the case
  where the freeze shows outside this charge's `webgpu`/`compatibility` lane.
  Criticality: medium — it fails no player-visible correctness rule and the game does start, but
  it is a §21.2 promise the build currently breaks by 2x, and it keeps the `startup` suite red,
  which is the suite every other run is judged beside.
  Bundle: Session- & Repo-Hygiene.

- [ ] 1522. Settings suite: animal proximity call stays silent and ?quality=HIGH never builds the scene
  Measured 15.11.2026 on a quiet machine, WebGPU, identically on main dcf4949c7 and feat/357 6a1071735: `npm test -- settings --section=animal-calls` fails "a nearby animal raises its proximity call" with every level 0 ({"started":true,"baseline":0,"near":0,"prox":0,...}); `--section=quality-url` fails "?quality=HIGH opens at high on the first frame" because the scene reports triangles 0 / built false after 120 s, although level and shadows read high.
  Player impact: a nearby animal may make no sound; a session opened with ?quality=HIGH may never show its world.
  Final state: both sections pass on WebGPU on main; if either is a test-harness fault rather than a product defect, the check is repaired and the cause recorded.
  Test: the two named settings sections green on WebGPU, plus a Vitest case for the cause if it lies in browserless code.
  Source: classification of the settings reds of the 357 session, 15.11.2026.
  Bundle: unbundled.

- [ ] 618. A modified key still does two things at once outside the calendar row
  (four-eyes finding on point 601, 10.08.2026, recorded with its merge verdict). Point 601
  closed this defect class for the calendar keys: a chord the game hands back to the browser
  must not ALSO run the game's own handler, or one press does two things and the game's half
  is silent. The reviewer found the class survives in three places 601 did not reach, all of
  them pre-existing.
  FINAL STATE:
  1. `onTab` in `src/ui/Hud.tsx` goes through the same modifier check as every other
     handler instead of bypassing `onKeyPress`. Today a windowed Ctrl+Tab switches the
     browser tab AND toggles the journal; Ctrl+Tab is not one of the three reserved chords
     the prevention path can swallow, so standing the handler down is the only cure.
  2. Meta counts as a modifier wherever Ctrl and Alt already do. On macOS the game acts on
     Cmd+G (dig), Cmd+C (pitch camp) and Cmd+M (map) while the browser or the OS runs its
     own command on the same press — the same one-press-two-things the point closed, and
     the comment in `src/systems/keyboardGuard.ts` claiming nothing a page does reaches
     these is true only of Cmd+W/T/N.
  3. The four YEAR-key registrations get the same test cover the month keys have. Removing
     their opt-in currently passes the suite, although Ctrl+NumpadAdd is a browser zoom the
     game deliberately hands back.
  VERIFIABLE: Vitest — Ctrl+Tab leaves the journal closed and the event unprevented, so the
  browser keeps its chord, while a plain Tab still toggles it; each of the Meta-modified
  game keys leaves its action untaken; and each of the four year keys is pinned in both
  directions, so removing an opt-in reds the suite.
  Criticality: medium — it takes no session down the way Ctrl+W did, but every instance is
  a silent state change the player did not ask for and cannot see the cause of.

- [ ] 699. An actor label is drawn through the landmark label behind it (seen 17.08.2026 in the
  hold-Ctrl evidence frame `verification/147-ctrl-actor-labels.png`, on WebGL 2 and WebGPU
  alike, while judging the picture of the Ctrl layer's declutter). The declutter that point 628
  delivered keeps ACTOR labels apart from one another, and the picture proves it does. It does
  not know the OTHER label layer: the italic world labels of the discovery-gated map naming
  (`§17.2`). In the frame, the box `Adult giraffe` sits on top of `Unknown landmark` and cuts
  its last letters away — the same thing the player reported about two villagers, one layer
  further out. A zoomed crop is at `local/699-actor-over-landmark-label.png`.
  FINAL STATE:
  - The declutter reasons over EVERY drawn label box, not only the actor ones: a world label and
    an actor label that would overlap are separated by the same rule that separates two actor
    labels, and neither is drawn through the other.
  - Where they cannot both be placed, the ACTOR label yields — a world label names a place the
    player is navigating by, and it is the rarer of the two; a villager's name may wait a metre.
    If the measurement contradicts that ranking, say so and rank the other way, but rank it.
  - The measurement covers it: the sampled fusion check point 628 built (`scripts/verify/
    labelFusion.mjs`) takes the world labels into its rect set, so this defect fails a check
    rather than needing an eye. It must be shown to FAIL on today's code before it passes.
  VERIFIABLE: the fusion check extended and shown red on the current frame, green after; plus
  the picture — frame 147 with no box cutting into another, judged on both backends.
  Criticality: low — both labels stay half-readable and nothing is misnamed; it is the same
  visual untidiness one layer out, found while proving the layer below it correct.
  Bundle: Chat & Tafel.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U20): Test Ctrl decluttering and speech-note layout in crowded views, with separate assertions for overlap, tail ownership and viewport clipping.
  Merged from point 1270 (verbatim):
    - [ ] 1270. The two-close-speakers shot finds no pair whose tails sit on their own anchors on WebGL 2
      Source: measured 02.10.2026 ~18:40 in the WebGL 2 covering run of point 1129 on 001ef76f1
      (`polish-speech`, section `speech-owner`, log
      `local/verify-logs/2026-10-02T16-39-56-622-polish-panorama-polish-speech-polish-settlement-polish-children-polish-villagers.log`);
      the check came with point 1238 and was last red during its own development on 29.09.2026;
      the section alone was green on the same head 27 min later, which does not close it.
      THE RED. "two close speakers are shot unobstructed, each tail on its own speaker's anchor, the
      older note receded and neither targeted (point 1238)": 16 pairs 1.2-4 m apart were tried; sight
      was clear (0.97-0.99) but every attempt read `tails false`, and one was rejected at the shutter.
      Final state:
      - The cause is measured over repeated `--section=speech-owner` runs on WebGL 2 on a quiet
        machine (which pairs, what each tail anchor read); a staging that gives up while an honest
        pair exists is fixed in the staging, and a real tail-anchor defect is fixed in the speech
        labels, with no check weakened.
      - `polish-speech --section=speech-owner` green on WebGPU and WebGL 2; its frame picture-checked.
      Tests: the existing Playwright section; no new mechanism.
      Bundle: Testinfrastruktur.
      Criticality: low — no player impact measured; it blocks the green of `polish-speech` on WebGL 2.
  Merged from point 1466 (verbatim):
    - [ ] 1466. Ctrl actor labels fuse over most frames in a whole polish-speech run on WebGL 2
      Source: measured 29.10.2026 07:29 by point 1465 on feat/1465-polish-speech-webgpu-reds 56d0a9ae6,
      whole `polish-speech` on WebGL 2 (log `local/verify-logs/2026-10-29T06-29-04-941-polish-speech.log`).
      THE RED. "no two Ctrl labels fuse in the village crowd (point 628)": 50/90 frames held a pair fused
      beyond 6 px (allowed 13), 22 at the 18 px unreadable bar, deepest 19 px ["Child"×"Child" 30×19 px],
      16-19 labels in the sample. A SUSTAINED fusion, not the single-frame shape point 1010's charge owns.
      `--section=ctrl-actor-labels` alone was green on WebGL 2 on the same head minutes later (9/0), which
      does not close it; the WebGPU whole run of the same head had no such red.
      Final state:
      - The cause is measured: what the preceding sections leave behind (children's run state, crowd
        density, camera) that makes two child labels sit in each other over half the sample; a real
        label-placement defect is fixed in the labels, a staging leftover in the suite, no check weakened.
      - Whole `polish-speech` on WebGL 2 shows the check green; the charge in
        scripts/render-verify-charges.mjs is struck.
      Tests: the existing Playwright check; no new mechanism.
      Bundle: Testinfrastruktur.
      Criticality: low - WebGL 2 only, whole-suite only; a player may see two child Ctrl labels overlap.
  Merged from backlog entry (verbatim):
    ## Speech bubble crosses the viewport edge (30.09.2026)
    In the 1245 upstream-word frame (boat stand) the net man's head sits at the left picture edge and
    his bubble runs out of the viewport: readable on WebGPU, a few pixels clipped on WebGL 2
    ("a-BA-BA", "…ess meaning"). The bubble is not clamped to the viewport; the frame passes its checks.

- [ ] 698. The children cross the traveller's line too rarely for the picture the bank round
  PROMISES (measured 17.08.2026 on `feat/687-roam-bound-fixes`; the user decided the same day to
  land the round as it stands and calibrate the density here). The round's acceptance is that the
  children play PAST the traveller, and the check that claimed it counted a crossing over the
  WHOLE simulation — roaming, gathering, running, regrouping alike — so drift while roaming
  satisfied it. Counted only while the round is actually RUNNING, three of four measured cases
  show NO child crossing at all inside the old 200 s window; over 600 s the four cases reach
  2/3/1/4 of four children, with the FIRST crossing at 251 s, 81 s, 447 s and 228 s of game time
  (bambara@42, bambara@2972259115, nubian@42, mandinka@99). A player standing at the stretch's
  middle therefore waits minutes for the thing the round exists to show. The mechanic is sound —
  this is density, not correctness, which is why it is deferred rather than blocking.
  FINAL STATE:
  - A traveller standing at the middle of the stretch sees a child pass him within a SHORT,
    stated wait — set the target as a balance value and name it here when it is chosen (a first
    guess: a crossing within ~30 s in the median case, every case under a minute).
  - It is reached through the round's OWN calibratable numbers (run length, the pause between
    runs, how the catcher picks its target, where the group re-forms) — all of them balance
    values the debug menu already edits. No new mechanism, and the round's rules do not change.
  - The measurement is the phase-coupled one: crossings counted ONLY while the round runs. The
    figures above are the baseline this point improves on, and the new figures replace them in
    the test's comment when it lands.
  ALSO OPEN, FOUND IN THE SAME MEASUREMENT: at three of the four seeds every run ended as a full
  three-tag sweep — zero arrivals, zero regroup phases — so the arrival `ROCK` call and the
  multi-run cycle effectively never play there. Judge whether the dodge is doing its job before
  calibrating the density, because a round that always ends in a sweep is also a round whose
  length is decided by something other than the numbers above.
  VERIFIABLE: the phase-coupled Vitest measurement over the same four cases, asserting the chosen
  target rather than "greater than zero"; plus the browser section's traveller check, which must
  see a child pass inside its window rather than at the end of a long one.
  Criticality: medium — nothing is broken, but the round's whole purpose is a picture the player
  currently has to wait minutes for.
  Author lane: astra.
  Why the lane: the communication mechanic is authored by Astra (user 08.09.2026); the
  rendered picture, the browser suites and the landing stay in the main session.
  Bundle: Dorfleben.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U19): Use timed bank-round replays to verify crossings through the middle and catcher regrouping before a charge.
  Merged from point 1046 (verbatim):
    - [ ] 1046. The children's bank round hardly ever carries anyone past the middle of the
      stretch (measured 02.09.2026 while answering the cross-vendor findings of point 688).
      The replay in `tagShuffle.test.ts` used to walk adult bodies to the water's FOOT, which
      stands on the children's own stage — a place the shipped scene pointedly refuses as a
      stroll target. A grown man crossing the round shoves children over the middle of the
      stretch, and a good share of the "the stretch was run" events were his doing. With the
      replay driving the shipped choreography instead, measured at `12b17c25a`, the event is
      rare: bambara-village@42 needs 1711 s of play and 13 runs before its first crossing;
      the other three cases fall at 175 s, 290 s and 358 s. The middle of the stretch is
      exactly where the browser section plants the traveller, so "the children run PAST him"
      is a thing the player rarely gets to see at all.
      Final state:
      - A round that reaches its stage ends at a rock often enough that a watching player sees
        the stretch actually run, rather than a chase that peters out in a tag short of it.
      - The number that says so is measured and stated, not assumed: the replay's first
        crossing falls inside a window a player would plausibly watch.
      Test: Vitest over the bank round — the first run-phase crossing of the stretch's middle
      falls within the stated window at every swept village and seed.
      Criticality: medium — the round is the whole of what the children teach, and its most
      legible moment is the one that hardly happens.
      Refs: src/scenes/place/bankGame.ts, src/scenes/place/tagShuffle.test.ts (the bank-round
      replay and `BANK_ROUND_WINDOW`)
      Bundle: Dorfleben.
  Merged from point 1553 (verbatim):
    - [ ] 1553. A bank-game catcher is not back in line when the charge starts
      Measured 19.11.2026: WebGPU `polish-children --section=children-bank-game` on feat/1164 7ba7344cc
      (only change a scatter-rock material; log local/verify-logs/2026-11-19T15-11-36-540-polish-children.log)
      red "the charge starts with every catcher back in one line before its rock": child 4 at -45.65/-7.19
      against its station -50.07/-1.24 (about 7.5 m off). The same section on main bb81bc0a9 ran green
      (log 2026-11-19T15-47-17-013), so the red is intermittent and owned by no point.
      Player impact: a child can still be running back across the bank while the others already charge
      the rock, which breaks the line the game is about.
      Final state: the charge waits until every catcher stands within its station tolerance (or the
      intermittent cause — fixture timing or product — is named and fixed); its charge in
      scripts/render-verify-charges.mjs dies with this point.
      Test: Vitest for the charge-start condition (no charge while a catcher is outside its station
      tolerance), mutation-checked.
      Picture check: polish-children --section=children-bank-game on WebGPU, green, the line frame showing
      every catcher in line.
      Source: finding of the 1164 session, 19.11.2026 16:30.
      Bundle: Dorfleben.

- [ ] 694. The children's accepted WebGL 2 composition needs a home that survives a tick
  (found 14.08.2026 by the cross-vendor review of point 666 — Claude Opus 5 on the Sol-authored
  branch — and verified against the mechanism itself, not argued). Point 666 answered the
  player-visible standstill with a behaviour fix and settled its REMAINING WebGL 2 red by its
  option (b): a charge in `scripts/render-verify-charges.mjs` naming the composition
  (`no child walks without getting anywhere`, worst child 3, 1.29 m walked inside 0.32 m, an
  expected live rate of one run in ten), narrowed to that backend and that measured detail.
  THAT ACCEPTANCE CANNOT SURVIVE ITS OWN POINT'S TICK, and the ledger says so in its own header:
  "The moment the owning point is ticked, its entries stop clearing anything" — pinned by
  `render-verify-core.test.mjs` ("charges only points the work order still holds OPEN"). MEASURED
  on the branch before the landing: point 666 chargeable while open, NOT chargeable once ticked,
  so `npm run test:unit` would have gone red on main the moment 666 was ticked and the accepted
  red would have been uncovered from that same moment — the state point 666 was filed to prevent
  (point 640). The charge was therefore re-pointed HERE at 666's landing, and this point owns the
  composition until it has a durable answer.
  AND THE SCOPE IT INHERITED IS ALREADY TOO NARROW, MEASURED THE SAME NIGHT (14.08.2026, 03:58,
  the `polish` re-run on main, c71d6780, WebGPU): `no child walks without getting anywhere` red
  at 0.29 % of the judged time — worst child 1 at 22.2 s, 1.42 m walked inside 0.31 m, 3 of 4664
  one-second windows, and 0.00 % in the 0.5 s bursts. That is the SAME composition, on the OTHER
  backend, at a DIFFERENT measurement, so the inherited entry — scoped to WebGL 2 and to the
  exact string "1.29 m walked inside 0.32 m" — covers neither. What the evidence does and does
  NOT say about the point-666 fix (sharpened by the cross-vendor review, 14.08.2026): point 666
  measured this same composition at 0.31 % on a live-cadence replay seed BEFORE that fix existed,
  so the composition PREDATES it and today's 0.29 % is of the same magnitude — but one prior
  severity value is not a band, no post-fix incidence RATE was measured, and this point may
  therefore not assume the fix left the rate untouched. Measuring that rate is part of the work.
  AND THE VEHICLE IT INHERITS ONLY WORKS FORWARD (measured 14.08.2026, 04:36, through the real
  parser and the real recorder path, pinned by a Vitest case): a suite prints `FAIL <name> —
  <detail>`, `failedChecks` parses the detail out, and `chargeReds` reads it and STAMPS the owner
  — so a `detailMatch` entry does fire while a run is being recorded. What the record then keeps
  is name/key/kind/point; the detail is DROPPED, and 0 of 99 recorded reds carry one. So the
  ledger's own promise — "it is CHARGED to the OPEN point that owns it; the charge counts at
  once, no re-run needed", and "THE CHARGE IS READ AS IT STANDS NOW, not as it stood when the run
  was recorded" — holds for a plain `match` and NOT for a `detailMatch`: a red that is already
  recorded can never be charged afterwards. That is why the WebGPU red above stayed unexplained
  after its entry was written, and why closing it needed a deferral plus a re-run rather than the
  charge the mechanism advertises. Fail-safe in direction (an unmatched red stays loudly
  uncharged, never blessed), and it is the FIRST thing this point repairs: a measurement must be
  chargeable AFTER the fact — the record carries what the rule reads — before any acceptance is
  written on top of it. TWO
  CONSEQUENCES BIND THE ANSWER BELOW: the acceptance is BACKEND-INDEPENDENT (the artefact is
  about the one-second window meeting a live dt cadence, not about a renderer), and an
  acceptance keyed to an exact measured number CANNOT work for a stochastic artefact — every
  run mints a new signature, so the entry would never match twice. What may be accepted is a
  SHAPE (a marginal exceedance of the gate by a single event), never a check-wide blanket: the
  defect this check was built for reads 1.5 %, 22 % and 99 %, orders of magnitude away.
  FINAL STATE, one of two, decided by measurement and not by preference:
  (a) THE MEASURE IS SHARPENED so a single legitimate event can no longer read as pacing — the
      one-second window is the suspect, the GATE stays untouched at 0.25 %, and the recorded
      PRE-CURE traces are re-read to prove the sharpened measure still goes RED on the defect it
      was built for. That proof is mandatory: a measure that no longer sees the original bug is
      worse than the red it silences. The charge entry leaves the ledger with the sharpening.
  (b) THE ACCEPTANCE IS MADE PERMANENT AND EXPLICIT — a vehicle for a known, justified,
      permanently accepted red, the way `scripts/audit-check.mjs`'s ALLOW map carries an
      advisory with no upstream fix: SEPARATE from the charge ledger, which is temporary by
      construction and expires with its point, and carrying the evidence, the measured rate and
      a dated justification. It stays as NARROW as the evidence allows — this backend, this
      check, this measured signature — so every other red of the same check stays unaccounted.
      The charge entry moves into that vehicle and leaves the ledger.
  VERIFIABLE: for (a), the sharpened measure re-read over BOTH the recorded pre-cure traces (must
  go red) and the post-cure traces on both backends (must go green); for (b), the permanent entry
  plus Vitest cases pinning that a red NOT of that signature is still uncovered AND that the entry
  does not expire with any point's tick — the failure this point exists to answer.
  Criticality: medium — no player sees it; what is at stake is that the release branch's last
  children red closes by a NAMED cause instead of by a retry (point 640).
  Bundle: Dorfleben.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U18): Replay the child-motion failures across frame cadences and retain the separate open-stand verdict in the same full-suite check.
  Merged from point 1434 (verbatim):
    - [ ] 1434. Two unowned WebGL 2 reds in the children suite: a standpoint in the open, and a child walking without getting anywhere
      Final state: the full WebGL 2 polish-children run on main is free of both reds, or each is traced to a named cause and fixed: (a) "the children are photographed from a standpoint in the open" (2 of 5 in the clear, maasai-village); (b) "no child walks without getting anywhere" (worst child 0 at 1.47 % of its own judged time, group 0.29 %, 18 of 5875 1 s windows). Read the log first and decide per red whether it is product or picture fixture; a fixture cause is fixed in scripts/verify, a product cause in the children's paths. Its charges in scripts/render-verify-charges.mjs die with this point.
      Observed problem: both reds came up on the full WebGL 2 run on main ac714e5cf after point 1424 landed (log local/verify-logs/2026-10-23T10-51-21-476-polish-children.log), owned by no point; the predecessor session deferred them with the order to file them as a point (render-verify-guard deferral at fcbf6a1).
      Source: render-verify-guard of 23.10.2026, deferral of the 1424 landing session.
      Bundle: Dorfleben.
  Merged from point 1576 (verbatim):
    - [ ] 1576. Maasai tag round shuffles a child under uneven frame cadence
      Final state: the tag round in maasai-village keeps every child covering ground under an uneven frame cadence: a browserless replay at seed 2972259115 (and the six bambara-problem seeds' maasai layouts) over 60 s with dt jittered between 1/60 and 4/60 s reads the worst child below `CHILD_MOTION.shareGate` for every jitter seed swept; the cause in the catch steering (`src/scenes/place/tagGame.ts`) is named and repaired, not the gate; the `1576/polish-children` render charges are then struck.
      Observed problem: 23.11.2026, replay of `maasai-village` seed 2972259115 for 60 s with dt=(lo + rand*span)/60, 12 jitter seeds per (lo,span) in {1,2}x{3,6}: worst child 0.42 %, 0.59 % and 0.39 % against the 0.25 % gate in 3 of 48 runs; identical numbers on main be47d1311 (pre-existing); fixed cadences 60/45/30/20 fps read 0.00 %; cairo reads 0.00 % throughout. It is the WebGL 2 `polish-children --section=children-motion` red on feat/1169 6aa8d136b (local/verify-logs/2026-11-23T02-39-57-646-polish-children.log: worst child 0 at 0.42 %, group 0.08 %), the transient earlier charged to 1068/1169.
      Test: Vitest case in `src/scenes/place/tagShuffle.test.ts` replaying maasai-village under a jittered cadence (one of the red jitter seeds), mutation-checked.
      Source: main-session diagnosis 23.11.2026 while landing 1169 (split: the 1169 fix is the bank round's seed axis; maasai plays the tag round). Reproducible player impact (CLAUDE.md §2 finding intake). Related: 1169, 1068, 690.
      Bundle: Dorfleben.
  Merged from backlog entry (verbatim):
    ## Ein Hafenkind trat einmal auf der Stelle — und nur einmal (21.09.2026)
    Beim Landen von Punkt 690 las der `children-motion`-Abschnitt auf WebGL 2 in Kairo das
    schlechteste Kind mit 2,80 % seiner beurteilten Zeit (Gruppe 0,56 %, 43 von 5880
    Ein-Sekunden-Fenstern) gegen das Tor von 0,25 %. Das ist genau die Sorte Meldung, die
    Punkt 690 fürchtet — »ein Kind steckt im Hafen fest« —, und deshalb wurde ihr
    nachgegangen, statt sie zu wiederholen, bis sie grün war.
    Nachgemessen wurde sie nicht: der reine Nachlauf desselben Spiels — sechs Weltzahlen mal
    60/30/14 Bilder je Sekunde, also achtzehn Wiederholungen je Ort — setzt Kairos
    schlechtestes Kind auf 0,056 %, nicht schlechter als die Dörfer (bambara 0,154 %, maasai
    0,112 %). Der zweite WebGL-2-Lauf desselben Abschnitts an derselben Fassung war grün, der
    WebGPU-Lauf ebenfalls. Die Hafenbühne trägt den Tritt also nicht mit sich.
    Was bleibt, ist der bekannte, seltene Zufallstritt der Punkte 1068/1081/1169 — auf einer
    Maschine, deren Ruhe dieser Wirt nicht messen kann (kein GPU-Zähler). Nicht eingereiht:
    kein reproduzierbarer Spielerimpakt, und die Ursache hat bereits drei offene Punkte. Was
    diese Landung dagegen dauerhaft hinterlässt: das Tor läuft jetzt auch über den Hafen und
    das banklose Dorf, und jedes `children-motion`-Urteil nennt die Siedlung, in der es
    gefällt wurde.

- [ ] 1435. WebGL 2 water stand reds: the recorded water errand runs past its window, and the empty jar moves too fast in his first steps
  Final state: polish-villagers --section=water-stand-table is green on WebGL 2 as it is on WebGPU, or each red is traced to a named cause and fixed: (a) "one whole water errand was recorded" timed out (villager 1, 4052 frames in 240 s), which pulls "he sets the full jar down standing at the table" and "his report points at the water he set down" red with it; (b) "the empty jar is taken up from the plank" with the fastest move in his first steps 6.66 m/s (frame 230, 0.296 m in 45 ms, body turned 0.121 rad) against the 6 m/s carry-walk bound. Decide per red whether it is product (the jar pops as he turns off the table, or the carrier stalls on the way) or fixture (wall-clock window, frame pacing); a fixture cause is fixed in scripts/verify, a product cause in the water errand or the carried-prop hand-off. Its charges in scripts/render-verify-charges.mjs die with this point.
  Observed problem: the WebGL 2 section run on feat/1405-water-carrier-table 98049d22b (log local/verify-logs/2026-10-23T16-40-45-147-polish-villagers.log) after the WebGPU run at the same head was green; both WebGL 2 frames (take, report) show the user's three goals met. Split from 1405 so the user's report could land.
  Source: picture check of the 1405 landing session, 23.10.2026.
  Also on WebGPU (measured 25.10.2026): red (b) is red in the full WebGPU polish-villagers run on feat/1446 957968566 (log local/verify-logs/2026-10-25T07-06-50-791-polish-villagers.log: first steps 7.67 m/s, frame 124, 0.375 m in 49 ms, body not turned) and in the full WebGPU runs of 23.10. and 25.10.2026 03:40; the section run alone stays green there. Charged to this point for WebGPU too.
  Also on WebGPU (measured 25.10.2026): "his report points at the water he set down" red with 5 held frames (needs > 5; aim 0.071 m off, within 0.1) in the section run on feat/1432 f70d504a7 (log local/verify-logs/2026-10-25T14-50*-polish-villagers.log); green at e792c98b1 the run before with the same app code — the held-frame count depends on the frame rate inside the gesture window.
  Also on WebGPU (measured 26.10.2026): "the empty jar is taken up from the plank" reds with a third cause — the jar is lifted 0.24-0.28 m off the plank before it is in his hand (plank-to-hand gap <= 0.009 m) — in the full runs on feat/1415 d3201e61c (logs local/verify-logs/2026-10-26T05-52-03-752 and 06-39-00-663) and on its merge-base d034d5550 (local/verify-baseline-logs/polish-villagers-baseline-d034d55502aa-run1.log); the same lift (0.24 m) and "his report points at the water he set down" with the aim 0.102 m off (14 held frames) reddened the full WebGL 2 run on feat/1415 (log local/verify-logs/2026-10-26T09-01-27-566). Charged to this point on both backends.
  Also on WebGPU (measured 26.10.2026): "his report points at the water he set down" red with 9 held frames and the aim 0.137 m off (bound 0.1) in the section run on feat/1417 9bb6e1736, whose diff touches only the fishery (log local/verify-logs/2026-10-26T17-10-17-924-polish-villagers.log); the aim charge now covers both backends.
  Bundle: Dorfleben.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U47): Trace pairing, forced release, progress and jar handoff through a whole water errand.
  Merged from point 1612 (verbatim):
    - [ ] 1612. Bambara water-back errand: fix the lost carrier once a forced-release trace exists
      Source: split from point 1473 (02.12.2026). Seen once: communication `continuous-route`, WebGPU,
      30.10.2026 (`local/verify-logs/2026-10-30T09-58-38-857-communication.log`): `adult-atom-lost —
      bambara-village: water-back pair 2/3/walk: forced after 239.96s; overrun situation water-out pair
      3/2 (speaker blocked)`; not reproduced 02.12.2026.
      Precondition: a recorded occurrence carrying the trace point 1473 adds to the message. Until one
      exists this point waits; do not guess a fix.
      Final state: the cause is named from that trace; the errand completes or releases inside its bound
      with that cause fixed, with a Vitest case reproducing the traced state; the assert stays loud.
      Green in a whole communication run on both backends.
      Criticality: medium - a villager stuck on an errand is player-visible.
      Bundle: Dorfleben.
  Merged from backlog entry (verbatim):
    ## Das Wasserpaar findet im ersten Anlauf nicht zusammen (14.09.2026)
    Der Abschnittslauf `polish --section=adult-errands` auf WebGL 2 färbte im ERSTEN
    Anlauf rot und im zweiten grün (SUSPECT, deckt damit nichts):
        FAIL  a village adult is really filling his jar, clear of the others
              — no carrier reached the fill phase in 180 s
        ERR:  [ASSERT] adult-pair-never-met — water-back: villager 1 expired still
              on his way to the walk word; the pair never assembled
    Dieselbe Zusicherung feuert auch in den Unit-Tests (`tagShuffle.test.ts`) als
    stderr-Zeile, dort gleich zweimal in der Grabvariante (`dig-first`, `dig-second`)
    und einmal als `way-out-missing` in mandinka-village — ohne den Test rot zu
    machen. Das ist genau die Deadlock-Klasse, die Punkt 1073 repariert hat; sie ist
    seltener geworden, aber nicht verschwunden.
    Gegenmessung derselben Stunde: der ganze Durchgang fuhr die Erwachsenenarbeit
    danach zweimal ohne diesen Roten — WebGPU 268/0/0 im ersten Anlauf, WebGL 2
    267/1/0 mit einem fremden, verbuchten Roten. Ein Punkt wird daraus deshalb NICHT:
    nicht reproduzierbar, kein Spielerimpakt gemessen, keine stehende Blockade.
    Wenn er wiederkommt, ist das hier die zweite Messung — dann gehört er in einen
    eigenen Punkt mit `node scripts/throttle-probe.mjs polish --section=adult-errands
    --backend webgl --runs 8` als erster Messung.
  Merged from backlog entry (verbatim):
    ## Die Fehlerquote des Wasserauftrags ist nicht gemessen (15.09.2026)
    Aus dem Code des 1131-Zweigs abgeleitet, kein Sweep gefahren: Die Blockade am
    Wasserstand trifft einen Teil der Aufträge, nicht alle — sie hängt daran, wo der
    Sender bei der Vergabe zufällig steht, nicht an der Lage der beiden Standplätze
    zueinander. Wie groß dieser Teil ist, steht nicht fest. Der Wiederholungs-
    Harnisch aus `72dc3907c` kann die Quote über einen Seed- und Startpositions-
    Sweep der Baseline liefern.
    Wirkung: keine — die Reparatur von Punkt 1131 hebt die Blockade unabhängig von
    ihrer Häufigkeit auf, und die Quote beträfe allein die Nachbetrachtung. Nicht
    als Punkt eingereiht: kein Spielerimpakt, keine Datenfrage, kein Blocker; die
    Messung kostet einen ruhigen Rechner für einen Sweep, den niemand braucht,
    solange der Rundgang gelingt. Der billige Weg wäre, die Quote beim nächsten
    ohnehin fälligen Baseline-Lauf mitzuzählen.

- [ ] 1383. Natural villager motion d: turning, point and reach, pick-up, carry, calibration sweep
  Queue position: directly after point 1343.
  Source: split from point 1343 on 19.10.2026 (owner decision under the standing split rule): its author delivered concept steps 15 and 16 only.
  Spec: docs/natural-villager-motion-concept.md steps 12, 14, 17, 18, 19 and step 20's remaining evidence; the concept's §7 kneel-clip item belongs with step 17. Calibration input: the caught-child hold (`VILLAGER_POSE.caughtSlump`) reads only faintly at the river bank's 10-14 m spectator distance.
  Carried from point 1343: concept step 16's softened knee and weight shift on the caught child (a per-leg pose on the standing legs) is built here.
  Final state: point 1316's final state 5 for walk, turn on the spot and in motion, run, dig, pick up, point, carry and reach, as the concept's steps specify them.
  Verifiable: each step's *Verified* list in the concept; penetration gate and full-ramp no-slide test green; before/after strip of walk, turn, run, dig, pick-up, point and carry; picture check in a port city and a village on both backends, judged by looking; cross-vendor code review record.
  Bundle: Dorfleben.
  Criticality: high - every villager, both backends.

- [ ] 1397. Village walk: planted-stance and foot-slide checks red on WebGL 2 only
  Queue position: with point 1396 (Dorfleben), after the planted-soles work of point 1330.
  Source: finding 20.10.2026 14:43 from the point-1347 inventory run: `polish-villagers --section=village-walk` red on WebGL 2 (planted-stance and foot-slide checks) and green on WebGPU on feat/1347-garment-rebuild, whose game code equals main 12e60bb30. Not investigated; may share a cause with 1330 or 1396.
  Final state: the village-walk planted-stance and foot-slide checks are green on both backends, or the WebGL 2 difference is named and fixed at its cause.
  Verifiable: `polish-villagers --section=village-walk` green on WebGL 2 and WebGPU; a Vitest on the layer the fix touches.
  Criticality: medium - a red regression lane on the fallback backend.
  Bundle: Dorfleben.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U46): Cover resumed starts, stop holds, heel strike, swing and stance in one villager gait investigation, with a WebGL 2 walk regression case.
  Merged from point 1588 (verbatim):
    - [ ] 1588. Villager knee steps when a resumed start is stopped again during its hold
      Source: finding 25.11.2026 from point 1587 and its cross review: stopped again 0.15 s or 0.35 s into a resumed start (resume case of gltfClipLayers.test.ts with stopAgainAt), the knee steps 0.33-0.39 rad a frame against the clip's 0.20-0.23, measured alike on main before 1587. The stop during the hold reuses the first stop's heldLegs/heldHips/heldPhase, and the cut-short handoff sets anchor 1, which blocks a second resume (both as on main).
      Final state: a resumed start stopped again during its hold keeps the knee within the clip's per-frame range, and a walk can resume a second time after such a stop.
      Verifiable: the stop-during-hold case of gltfClipLayers.test.ts bounded by the clip's 240 Hz range instead of its 0.4 regression bound; a second-resume case that begins a resumed start.
      Criticality: low - a knee step when a hesitating villager stops again at once.
      Bundle: Dorfleben.
  Merged from point 1589 (verbatim):
    - [ ] 1589. Villager knee steps at a resumed start's first landing while the stop's hold is still released
      Source: split from point 1587 on 25.11.2026: in the resume case of gltfClipLayers.test.ts (turning 0, resumed after 0.40 s, +28 frames) the first foot's landing steps the knee 0.215 rad against the clip's 0.197, the hold still at 0.167 (whether hold or the heel strike of point 1423 is yet to measure: the gait must be read inside applyClipLayers, before the hold slerp); no resumeHoldSeconds between 0.30 and 0.80 clears it without breaking the take-over or the waiting stand foot's case.
      Final state: a resumed start's first landing steps the knee no faster than the clip's range while the hold is still being released.
      Verifiable: the resume case of gltfClipLayers.test.ts without its RESUME_LANDING_BOUND exception, bounded by the clip's 240 Hz range.
      Criticality: low - a one-degree knee excess in one frame of the first stride after a hesitation.
      Bundle: Dorfleben.
  Merged from point 1600 (verbatim):
    - [ ] 1600. Resumed villager's first foot landing slides under the fading stop hold
      Source: split from point 1594 on 30.11.2026 (cross review of 582f474ba, GPT-6.2 Sol, do-not-merge; measured by the 1594 author, present on main and at brake share 0): on a resume the first foot lands while the stop's hold still fades (hold 0.06-0.17), and the drawn heel slides 9-31 cm at up to 4.3 m/s over 6-8 frames. Cause is the fading hold, not the heel brake; point 1589 covers only the knee.
      Final state: a foot that lands while the stop's hold still fades stays planted (no slide beyond the 4 mm bound of the other first landings), with the stop/resume knee bounds unchanged.
      Verifiable: gltfClipLayers.test.ts resume cases measure the planted displacement of every first landing, including those under the fading hold, without the current OPEN exclusion; a moving capture on both backends.
      Criticality: medium - visible foot skate when a villager sets off again.
      Bundle: Dorfleben.
  Merged from point 1603 (verbatim):
    - [ ] 1603. Villager heel nearly stops for one frame mid-swing after a pace step
      Source: agent finding of 01.12.2026 while answering review pass 1 of point 1598: reading the pace-step skip in villagerClipPose.test.ts at near rest (<= 0.10 of peak, as beforeTouchLoss) instead of exact 0 turns 'the heel strike brakes through a pace changing mid-swing' red: 144 Hz, steps 1.00-1.98 per leg every 1.37 s, foot 0, lift-off 373, touchdown 454, frame 399 heel pace 0.636 -> 0.056 -> 0.131 of its swing peak (stop 0.58 > 0.15).
      Final state: a pace step mid-swing no longer drops the swinging heel below 0.10 of its swing peak for a frame; the skipped-frame read in heelStrikeRun uses near rest (OPEN comment there removed).
      Verifiable: villagerClipPose.test.ts near-rest pace-step read green at its bounds, plus a creep-to-0.05 mutation case that fails; a moving capture on both backends.
      Criticality: low - a one-frame hitch of the swinging foot, barely visible.
      Bundle: Dorfleben.
  Merged from point 1604 (verbatim):
    - [ ] 1604. Heel-strike checks still miss five second-order swing and stance cases
      Source: split from point 1598 on 01.12.2026 (cross review of 935d541, GPT-6.2 Sol, merge-with-fixes on both passes; test reach only, product code unchanged): (1) villagerClipPose.test.ts:554 clip-relative drop lets a 0.45 -> 0 dead stop pass at 60/144 Hz when the reference clip loses 0.06 on the same frame, and the raw pre-touchdown bound runs only at 30 Hz; (2) its skipped-frame read catches only an exact stop, so a 0.75 -> 0.06 snap inside the skipped frames passes at 144 Hz (overlaps point 1603); (3) `stanceDrift` breaks on `!read && !heelHeld`, so one heel-released frame with the held ball above the ground cutoff hides any later slide after re-hold; (4) gltfClipLayers.test.ts:1108 compares a braked run-end `openStance` against an unbraked reference that excludes run-end stances, so equal 6 mm drift in both can falsely fail; (5) gltfClipLayers.test.ts:1246 checks the partial score from `heelStrikes` but never runs the mutation through `strikes().add()` and `check()`.
      Final state: each of the five cases is read: the two drops and the re-hold slide fail their mutation case, the run-end comparison uses a like-for-like reference, and the partial-read mutation runs through the final gate.
      Verifiable: villagerClipPose.test.ts and gltfClipLayers.test.ts reject a mutation per case; both files green at their current bounds.
      Criticality: low - test reach only, no player-visible change.
      Bundle: Dorfleben.

- [ ] 1581. Close the cross-vendor review objections on the villager stride gap
  Source: cross-vendor review of landed point 1396 (GPT-6.2 Sol, 24.11.2026, merge-with-fixes, receipts 661cc5af0b457abb and 5456d0320f7dac51; range 414fc39..ff515de).
  Final state:
  - `striding` is published before steering (`PlaceLife.tsx` porter/errand steps and `tagShuffleHarness.ts` errand paths), so a stand-to-walk step near another body already steers with the stride radius.
  - Mixed adult–child spacing is either intended and stated in `balance.ts` with a test, or the stride margin no longer reaches the children's game.
  - `villagerSeparation.test.ts` covers walker–stationary and stationary–stationary pairs and asserts the encounters it names (walkers reach the crossing; a porter–errand pair meets).
  - The polish-villagers stride-gap check refuses an empty scan and uses the pair's actual radii; the WebGL 2 kneel charge in `render-verify-charges.mjs` requires the zero-kneeler census it cites.
  Verifiable: the extended Vitest cases red on the old code where they test behaviour; village-walk section green on both backends.
  Criticality: low - review findings; the steering-order one is a small visible gap overlap on start-up.
  Bundle: Dorfleben.

- [ ] 1599. glTF villager torso lurches forward in one frame during a beckon
  Source: finding 30.11.2026 16:07 UTC from the point-1593 author (feat/1593-empty-jar-gesture-start 0801151f8): about 14 frames into a beckon on the glTF body the upper body bends forward in a single step, so a held item moves 0.2-0.3 m in one frame whichever arm beckons; the raised beckon arm is read as a reach.
  Final state: a beckon on the glTF body bends the torso continuously; nothing held moves more than the per-frame bound of the empty-jar gesture test.
  Verifiable: a Vitest bounds the torso and held-item per-frame displacement through a beckon; a moving capture of the dig invitation on both backends.
  Criticality: medium - visible torso pop on the dig invitation.
  Bundle: Dorfleben.

- [ ] 1517. The fleeing adult at the reported Niger bank sometimes flips its heading once
  Measured 13.11.2026 (covering enrichments run for point 328 on main 2876db78a, WebGPU, log local/verify-logs/2026-11-13T19-18-53-221-enrichments.log): 'at the reported bank the fleeing adult enters the water once, flees once, never as a fall-in, and never flips or zigzags its heading' failed with flips 1, restarts 1, entries 1, the flip at d 1.84 around t 5.3 s with the lion idle. The section alone on the same sha passed 5/5 directly after — intermittent.
  Player impact: a fleeing animal at a river bank visibly turns back once mid-flight.
  Final state: the cause is measured (`node scripts/throttle-probe.mjs enrichments --section=water-edge-flee --runs 8` first, to separate load from logic) and fixed in game; the check stays as strict.
  Test: `npm test -- enrichments --section=water-edge-flee` green on WebGPU and WebGL 2 across a throttle probe, plus a Vitest case if the cause lies in the pure flee helpers; the charge in scripts/render-verify-charges.mjs dies with this point.
  Source: finding of the 343 session, 13.11.2026 20:47.
  Bundle: Tierverhalten.

- [ ] 725. The goat's release frame may still teleport the foot, and the test measures around it
  (GPT-5.6 Sol, 19.08.2026, in a review round spent as point 684's demanded real over-limit run —
  so this is a REVIEW VERDICT on landed code, not a play-session observation, and it is UNVERIFIED:
  nobody has reproduced it). The verdict on commit 9c9425a, the goat foot-planting work of point
  697, reads: `src/render/fauna.ts` clears `contact` on release but returns only a clamped release
  pose, so on the next still-in-stance frame `previous === null` recaptures the procedural endpoint
  and reproduces the same ~0.46-leg one-frame jump the change set out to remove — one frame later.
  It names the test as measuring around it: the case in `src/render/fauna.test.ts` asserts that the
  fresh pose reaches its new contact but never compares it against the PRECEDING release-frame
  position, and `stance: pose.contact !== null` keeps that very frame out of `judgeStanceSlip`, so
  the suite goes green over the jump rather than over its absence. That is the "looks-wrong-but-
  passes" shape our own rules warn about, which is why it is filed rather than dropped.
  FINAL STATE:
  - THE MEASUREMENT DECIDES THE POINT, and it comes first: the foot position is sampled across the
    release frame and the two frames around it, on a real animation, and the frame-to-frame
    distance is compared against the same threshold `judgeStanceSlip` uses. The number is recorded
    in the point's closing note whichever way it falls — a point closed by "no jump was measured"
    is a legitimate close, and the recorded number is what makes it one.
  - IF THE JUMP IS REAL, the release frame carries the foot from its held contact to the
    procedural endpoint over the frames the gait allows, so no single frame moves it further than
    the walk itself does.
  - THE MEASUREMENT WINDOW COVERS THE RELEASE FRAME EITHER WAY. Whatever the first step measures,
    a frame excluded from `judgeStanceSlip` is a frame no invariant watches: the release frame
    enters the judged set, so a future regression there fails a suite instead of passing one.
  THIS POINT OWNS WHAT THE GOAT-STANCE RED MEANS, AND MEASURES IT BEFORE ANYONE EXCUSES IT
  (20.08.2026). Point 642 carries — folded in from the withdrawn point 506 — the rule that a
  check whose subject is a RATE declares the throughput it needs and SKIPS below it, and it names
  `polish`'s goat planted foot as a member of that class (1 usable stance interval where it needs
  3). Read beside the verdict above, the two say opposite things about one red: a lane that
  cannot answer the check, or a product defect the check measures around. 506's own premise is
  already gone — re-measured 20.08.2026, `node scripts/verify/backend-lane-check.mjs` shows BOTH
  lanes hardware-backed on the same GPU, WebGPU at compatibility rather than core level, so there
  is no software lane left to blame — but that reading says nothing about what causes this red,
  and no third measurement exists. THE MEASUREMENT: the release-frame sampling above is run on
  the hardware lane, and the same run records how many usable stance intervals `polish` actually
  gets there. Both numbers go into the closing note whichever way they fall. Until they exist the
  check is neither excused as lane-limited nor charged as a defect, and 642 may not classify it.
  VERIFIABLE: Vitest over the pure pose logic — a sampled sequence across a release frame whose
  per-frame displacement stays within the gait's own step, and a synthetic sequence carrying an
  injected jump on exactly the release frame that FAILS, proving the window now covers it.
  Criticality: medium — it is one frame of one animal, but a test that measures around the very
  frame it was written for hides the next regression as reliably as this one.
  Bundle: Tierverhalten.

- [ ] 1236. The calf crossing fix leaves two wildlife reds on WebGL 2
  MEASURED 01.10.2026 ~12:19, whole `enrichments` on WebGPU (HEAD 933352068 of point 1249, suite-only change): `channel-crossing` red there too with the same `{"staged":true,"sawOnWater":false,"sawLowY":false,"landed":true}` — not WebGL-2-only.
  MEASURED 29.09.2026 ~14:33, full `VERIFY_GL=webgl node scripts/verify/run-all.mjs enrichments` on main after the 1234 landing (machine flagged UNDER LOAD, so timing verdicts are not authoritative; WebGPU full run: only the charged `72-water-victoria-falls` red). Reds:
  (1) `calf-crossing-flee` arrival variant: `{"start":{"terrain":"water","dP":1.25},"crossingEndedAt":0.08,"maxDP":1.4,"atEnd":{"toTarget":0.094,"terrain":"mountain"}}`. The traveller was never moved outside the ring (dP stays ~1.3 instead of 12), and the calf ends 0.094 from its target rather than on it.
  (2) `channel-crossing` (point 192): `{"staged":true,"sawOnWater":false,"sawLowY":false,"landed":true}`. The purposeful crossing lands without ever swimming; suspect the 1234 arrival snap (`waterCross.arriveUnits`) or the shy-ring interruption of a crossing.
  FINAL STATE: both causes are named and fixed (or (2) is shown to be load and not 1234, by a quiet re-run); `npm test -- enrichments --section=calf-crossing-flee` and `--section=channel-crossing` are green on both backends; the unrelated `dressing-growth` red of the same run is charged or filed on its own.
  Bundle: Tierverhalten.
  Criticality: medium.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U44): Share calf-river staging across the suites while separately proving shield behaviour, crossing arrival and the forced return to a bank.
  Merged from point 1449 (verbatim):
    - [ ] 1449. Two unowned calf-in-river reds in the enrichments suite on WebGPU
      Final state: `npm test -- enrichments --section=calf-crossing-flee` and `--section=calf-shield-river` are green on WebGPU on a quiet machine, or each red is charged to its owning open point with the cause named: "the calf inside the traveller shy ring flees, into the river where its escape leads, its swim never taken for a fall-in" (measured `fallIn: true` at t 5.05 s, `chaseSwim: false`, `bouted: false`) and "a calf that swims the river ahead of its shield reaches the far bank and the hunt gives up (calf-in-water)" (measured: parent killed in the water at frame 34, the lion feeds and leaves, the calf alive on the savanna bank — the shield-ahead swim never staged). The stale charge of "every predator fits the region and period" to point 1013 is removed (it passed). The WebGL 2 run of both sections is recorded.
      Observed problem: full enrichments run on WebGPU, 26.10.2026 03:21-03:42, main 64bed6b45, machine quiet UNVERIFIED: 314 pass, 5 fail; three charged (938, 1236 twice), these two owned by no open point. Both stem from the calf-shield-river work landed with point 1297. Log: local/enrichments-webgpu-run.log.
      Source: findings carrier 26.10.2026 02:43 (enrichments run); a red closes only when fixed, charged or filed (CLAUDE.md §7.2).
      Bundle: Tierverhalten.
      Evidence 30.10.2026 23:44 (feat/642 724533d16, WebGPU, quiet unverified): `--section=calf-crossing-flee` ran the shy-ring flee check GREEN; its one red there is charged to 1236. One pass, not yet the final state.
  Merged from point 1528 (verbatim):
    - [ ] 1528. WebGL 2: a driven-off crossing pair is not on a bank at the crossing deadline
      Measured 16.11.2026: `VERIFY_GL=webgl npm test -- wildlife` on main 36e83d5: 5 pass, 2 fail — "every ending resolves on a bank within the crossing deadline" and "the forced drive-off leaves parent and calf alive, both on a bank" fail with survivorsOnBank=false, survivors=2, parentAlive=true; WebGPU at the same HEAD 7/7 green. Likely a frame-rate dependent return or landing in point 362's channel return.
      Player impact: a parent and its calf can be left swimming past the crossing deadline.
      Final state: the driven-off pair reaches a bank within the crossing deadline at WebGL 2 frame rates; the cause is named (frame-rate dependence in the return step or the check's budget).
      Test: a Vitest case stepping the channel return at a low frame rate, plus the two wildlife sections green on WebGL 2 and WebGPU.
      Source: finding of the 362 session, 16.11.2026 04:00.
      Bundle: Tierverhalten.
  Merged from point 1539 (verbatim):
    - [ ] 1539. The calf-shield-river staging flakes on main and on branches alike
      Measured 18.11.2026 on a quiet WebGPU host, `--section=calf-shield-river` alternated between main
      d0a27cfc3 and feat/1063 93502b805: 5 of 7 green on each. Reds on main: calf-in-water ('a calf that swims
      the river ahead of its shield reaches the far bank and the hunt gives up') and calf-at-far-bank ('the
      lion reaches the shielding parent first …', 'the feeding lion is drawn at the body it reached …');
      logs local/verify-logs/2026-11-18T09-41-59-263 and 09-44-31-961. The same calf-in-water red stood in the
      full enrichments run 2026-11-18T09-00-34-933.
      Player impact: none directly; the section turns roughly every third enrichments run red without an owner.
      Final state: the cause is named by measurement (an unseeded random draw in the staging, or a chase whose
      timing depends on frame pacing), the staging is made deterministic or the check reads the outcome it
      means, and the section passes over at least six quiet runs on both backends. The charges in
      scripts/render-verify-charges.mjs die with this point.
      Test: Playwright enrichments --section=calf-shield-river on both backends, six runs each.
      Source: finding of the 1063 session, 18.11.2026 10:51.
      Bundle: Tierverhalten.
  Merged from point 1636 (verbatim):
    - [ ] 1636. Full enrichments run: calf-crossing-flee arrival variant ends on a mountain cell
      MEASURED 07.12.2026 20:38 on WebGPU, full `enrichments` on main d65bb9e: "with the traveller outside every ring the archived crossing arrives" fails — crossingEndedAt 0.18, atEnd toTarget 0.264, terrain mountain, dH 12.92 [--section=calf-crossing-flee].
      Measure first: the section alone on WebGPU (order dependence like 1635?), then attribute to a product or check defect.
      Final state: green on both backends, or charged to an owning open point with the cause named.
      Tests: `enrichments --section=calf-crossing-flee` on both backends.
      Source: agent finding of 07.12.2026 19:38 UTC via the findings carrier.
      Bundle: Testinfrastruktur.

- [ ] 1625. An aborted calf hunt leaves no blood stain
  A calf hunt aborted without a kill (swim escape across water, or a crocodile stealing the chase victim) must leave no blood stain.

  Cause: abortChaseIntoLeave (src/scenes/travel/chaseAbort.ts) resets victimHunt to false; in mode 'leave' the scripted-hunt stain gate in src/scenes/travel/Wildlife.tsx (HUNT_STAIN.active = (feeding || s.mode === 'leave') && !s.victimHunt) then lights the kill stain at s.px/s.pz, i.e. under the living calf that escaped.

  Fix: the scripted stain grows only after a kill of the scripted prey; an aborted calf chase walks off without it. Keep the crocodile steal's existing sink behaviour.

  Test (Vitest): after abortChaseIntoLeave on a calf chase the stain stays inactive for the whole leave phase; a generic scripted-prey kill still leaves its stain.

  Evidence: user bug report 03.12.2026, seed 3111111061, pos 196.75/-39.87, leopard vs warthog calf; dump shows hunt mode 'leave', victim null, calf alive at preyAt, 0 carcasses; picture shows the red stain at the bank where parent and calf stand.
  Source: user request of 03.12.2026 18:59 UTC via the findings carrier (session unknown).
  Bundle: Tierverhalten.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U54): Verify a calf chase ends when it cannot close and that an uninjured escape leaves no blood stain.
  Merged from point 1626 (verbatim):
    - [ ] 1626. A predator chase visibly closes on its prey or ends
      A predator chase must visibly close on its prey, or end.

      Findings (src/scenes/travel/Wildlife.tsx):
      - In water both the hunter (swimBrakedPace(huntPredatorSpeed(), ...)) and the fleeing calf (chaseFleeMove -> swimBrakedPace(CALF_FLEE_SPEED, ...)) are capped to the same swim pace, so the gap stays constant: the chase reads as two animals walking in step.
      - An elderly hunter (balance.elderly.speedFactor 0.7) runs 5.6 * 0.7 = 3.92 against the calf's 3.8 on land: it practically never closes.

      Fix:
      - When the prey takes to the water and the hunter is not already within pounce reach, the hunter gives up into the ordinary walk-off (the water stays a real escape, design.md §19.5) instead of swimming behind at equal pace.
      - The elderly hunter's chase speed gets a floor clearly above CALF_FLEE_SPEED (calibratable, in src/config/balance.ts), so an old hunter still visibly gains, only more slowly.

      Tests (Vitest): water entry beyond pounce reach aborts into leave; an elderly hunter's chase speed exceeds the calf flee speed by the configured margin.

      Evidence: user bug report 03.12.2026, seed 3111111061 (leopard vs warthog calf at a river bend): "the prey could never be caught because it was as fast as the hunter".
      Source: user request of 03.12.2026 18:59 UTC via the findings carrier (session unknown).
      Bundle: Tierverhalten.

- [ ] 1515. The bird flight escape section fails: the peregrine never stoops and the flushed flamingos leave the frame
  Measured 13.11.2026 (covering enrichments run for point 1508 on main 8d18bc787, WebGPU, log local/verify-logs/2026-11-13T12-10-39-535-enrichments.log): the whole pass failed 'a forced peregrine enters high, stoops on a flying bird, strikes, and the hunt resolves (design.md §19.19)' with outcome lost, preyDead false, strikeAirborne null. `--section=bird-flight-escape` alone on a quiet machine (log local/verify-logs/2026-11-13T12-39-04-346-enrichments.log) failed all three checks of the section: the flamingos took off 6/6 but escaped to a spread of 56.4 with airborne 0 and onScreen 0 in the take-off frame, and the forced peregrine never started its stoop. No open point owns design.md §19.19.
  Player impact: the staged flush scatters the flock out of the frame instead of a flying flock, and a forced peregrine hunt never resolves; the covering run of point 1508 is held red by it.
  Final state: the cause is measured in game and fixed; `npm test -- enrichments --section=bird-flight-escape` is green on WebGPU and WebGL 2 on a quiet machine, and the take-off frame and the stoop frame (verification/269-raptor-stoop.png) are picture-checked on both backends.
  Test: the section on both backends, plus a Vitest case if the cause lies in the pure bird-flight helpers; the 'check' charge of scripts/render-verify-charges.mjs for the three check titles dies with this point.
  Source: finding of the 1508 session, 13.11.2026 13:15.
  Measured again 13.11.2026: the whole enrichments pass on feat/1508-covering-enrichments 18d2abc41 ran all three checks green on WebGPU (log 2026-11-13T14-07-33-209) and WebGL 2 (log 2026-11-13T14-34-07-098); their charge was struck. The section run above stays the open evidence.
  Bundle: Tierverhalten.

- [ ] 322. Staged-event failures are easy to miss (user 25.07.2026: staging "calf
  mired at waterfall" appeared to do nothing; the user later suspected an unseen
  error message). Make every debug stage/trigger outcome UNMISSABLE: a persistent,
  clearly styled result banner — success names what was staged and where, failure
  names the missing precondition in plain language ("no waterfall within reach —
  jump to a waterfall first") — staying until dismissed or superseded, both
  languages. Also RE-CHECK the mired-at-waterfall staging itself against a
  realistic debug session: if its precondition search radius is too small, widen it
  or teleport-stage like the other dramas. VERIFIABLE: pure test of the
  outcome→message mapping (every stageable event has success AND failure text in
  both languages, no silent path); settings.mjs live-checks the banner on an unmet
  precondition and a successful stage; both languages.

- [ ] 1228. The fire tender faces the fire.
  PROBLEM, found by closing 633's blind cleanup (docs/blind-633/decisions/c09.json U4844):
  `PlaceLife.tsx` turns the fire tender toward the hard-coded point (-3.5, 2.5) instead of the fire
  at `firePos` (he stands at firePos − (1.3, 0.7)).
  FINAL STATE: his rotation aims at `firePos` in every village.
  Criticality: low — visible in villages whose fire is off that point.
  Test: unit assertion on the heading for a moved fire; picture in such a village on both backends.
  Refs: src/scenes/place/PlaceLife.tsx.
  Bundle: Dorfleben.

- [ ] 1479. Villager far shoulder keeps a flat, corner-topped outline in walk rear-3/4 views
  Source: split from point 1478, owner picture check 02.11.2026 of feat/1478-shoulder-slab dd4538115 (garment-acceptance, cairo, 3 m, WebGPU and WebGL 2 identical): rows trousers-walk-man-rear34 and trousers-walk-child-rear34 show the far shoulder with a flat top edge and a near-right-angled outer corner. Frames: local/1478-after/1347-accept-trousers-walk-{man,child}-rear34-cairo-3m{,-webgl2}.png; before-frames local/1478-before/. The gait clips' shoulder turn is already 0 (VILLAGER_GLTF.clipShoulderKeep), so the clip swing is not the cause.
  FINAL STATE: the far shoulder of a walking man and child reads as a rounded shoulder at 3 m in rear-3/4 views on both backends; the cause (body mesh silhouette at the shoulder cap, skin weights, or shading) is named in the commit.
  Test: Vitest for the cause's layer; picture check of the two named garment-acceptance rows on both backends.
  Criticality: low - a corner on the far shoulder outline at close range from behind.
  Bundle: Dorfleben.

- [ ] 1665. Walking settlement figures show a translucent rectangle around their legs
  Observed: point 1629 picture check, Cairo standing, both backends (16.12.2026). A walking villager near the
  camera carries a visible rectangular patch around the lower legs: light on WebGPU (woman with basket,
  shadows on), dark on WebGL 2 (man in white, shadows off). Present with shadows off and on, so not the shadow
  map; likely a dust or contact quad drawn as a visible billboard.
  Impact: player-visible on every walking figure close to the camera in a settlement.
  Measure first: name the object that draws the patch (scene-graph probe at the figure's feet) before changing code.
  Final state: no rectangular patch around a walking figure's legs on either backend; dust and contact
  darkening, where intended, fade out without a hard edge.
  Verifiable: picture check of a near walking figure in Cairo on WebGPU and WebGL 2.
  Source: agent finding of 16.12.2026 05:29 UTC via the findings carrier.
  Bundle: Dorfleben.

- [ ] 1540. The painted hut band sits buried inside the mud wall
  Found 18.11.2026 by the cross-vendor review of 1167 (receipt f52ee17aa9a0db80): VillageHut's painted
  band is a cylinder at 1.005·r, but the tapered wall's radius across the band's height is
  1.0093–1.0147·r, so the band (style.bandColor; red on the chief hut) lies inside the wall and does not
  show. Predates 1167.
  Player impact: every village hut lacks its regional painted band, the chief hut its red marking.
  Final state: the band's radii follow the wall taper at its upper and lower edge plus a small outward
  offset, in the hut's one builder (src/scenes/place/hutDoor.ts / VillageHut), so every hut kind follows.
  Test: Vitest — the band's radius exceeds the wall radius at both of its edges, at several hut radii,
  mutation-checked.
  Picture check: polish-villagers --section=hut-doorway on BOTH backends, the band visible on the wall.
  Source: finding of the 1167 session, 18.11.2026 15:29.
  Bundle: Siedlungsgeometrie.

- [ ] 1534. Smooth the stair-stepped yellow sand band in the Giza backdrop foreland
  Split from point 1532 on 17.11.2026. In the user's backlit Giza report picture (seed 2226741265, giza, 15.01.1890 14:00, high, WebGPU) a bright yellow sand band at left and the foreland just above the ground disc carry dark/light horizontal streaks with stair-stepped edges (crop: local/1532-band.png, frame verification/1532-backdrop-backlit.png on feat/1532). Not yet measured which input carries it: the backdrop heightfield's per-vertex biome colour (48x320 polar grid, so a biome edge steps along the segments), ring-to-ring height alternation lit by the backlight, or the steepness mix on near-flat facets.
  Player impact: a hard-edged striped band sits between the walkable ground and the panorama hills.
  Final state: the band's cause is named by measurement (switching colour, steepness and normal terms off at the report spot) and fixed; the band's edges read smooth at the report spot.
  Test: Vitest for any changed colour or height blending; a Playwright frame at the report's spot on both backends, picture-checked.
  Also: where the near backdrop hill crosses the far hill, the overlap edge reads as a stair-stepped dark silhouette line (verification/1532-backdrop-backlit.png, x~720-850 y~400-465, both backends); geometry/silhouette aliasing, not rock noise. Measure and fix it in the same pass.
  Source: point 1532 side finding, user report 16.11.2026.
  Bundle: Siedlungsgeometrie.

- [ ] 1655. Civil twilight leaves the land lit like day
  Observed: Rosetta (31.42N 30.43E), day 0, sun.hour 17.25, sun elevation between -2 and -8 deg (section
  `enrichments --section=low-preset-levers`, WebGPU, build 1e81815d1): on Low AND Medium the sand is as bright
  as at hour 16; only the sea darkens slightly. Medium also shows stars in the far dark sea at hour 16.
  Player impact: dusk and night lighting do not reach the terrain.
  Final state: at civil twilight the terrain darkens together with the sea and sky on every preset; no stars
  over the sea in daylight.
  Verifiable: Vitest for any pure light-level logic; picture check of the Rosetta day/dusk pair on both backends.
  Source: agent finding of 10.12.2026 01:36 UTC via the findings carrier (point 1632 picture check).
  Bundle: Sonne & Himmel.

- [ ] 927. The F6 bug report hands the user an archive WITHOUT the picture. MEASURED
  26.08.2026 on `main` (f14cf8e9) with `node scripts/verify/baseline-classify.mjs report --ref
  main`: three checks of the report suite fail — "the archive holds picture, state, overlay and
  description" (the zip holds only `.json`, `-overlay.json` and `.txt`), "member `<stem>.png` is
  present" and "the archive carries a screenshot — no PNG member". Red in BOTH baseline runs,
  and red again in the point-595 proof run on its merge candidate. It is NOT point 595's: the
  archive block is byte-identical between `main` and that branch apart from the section
  wrapper's indentation.
  THIS IS A PRODUCT DEFECT, NOT A TEST DEFECT, and it is the worse half of the two reds found
  that night: the picture is the whole reason the report exists, and the report is the channel
  the user hands bug reports over on. Every archive taken since the regression is worth less
  than it looks.
  IT IS A WEBGPU-ONLY DEFECT, measured the same night: the identical tree run on the WebGL 2
  lane passes the report suite whole, 33 checks, with all four members present. Only the WebGPU
  lane loses the picture — and WebGPU is the everyday lane the player gets, so the defect sits
  on the path that matters, while the green lane is the control proving the assembly itself is
  sound. That narrows the cause to the canvas readback: a WebGPU canvas read outside the
  rendered tick, or without the backbuffer preserved, yields an empty or failing capture where
  WebGL 2 still hands one out.
  THE SECOND HALF OF THE POINT IS THE SILENCE, and it is the half that let this run unnoticed:
  the assembly DROPS the member instead of failing, so a picture-less archive looks exactly like
  a good one. An archive that cannot carry its picture must say so, in the UI, at the moment it
  is written.
  VERIFIABLE: `npm test -- report` green whole-suite on WebGPU and WebGL 2 with all four
  members present; a Vitest case that the assembly REFUSES to hand out an archive whose picture
  is missing rather than shipping three members quietly; plus lint, build, `npm run test:unit`.
  Criticality: high — a silently picture-less bug report is a broken channel to the user, and it
  degraded unnoticed.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U26): Make the F6 archive carry its picture, bounded lead-up trace, drawn state and observed events under one capture contract.
  Merged from point 1627 (verbatim):
    - [ ] 1627. Bug report records the last seconds before the trigger without running cost
      The bug report (src/systems/wildlifeDump.ts and the report builder) carries the last seconds before the trigger, not only the state at the trigger. The player always triggers AFTER noticing something; the report of 03.12.2026 (seed 3111111061, false blood stain under an escaped calf) lost exactly those seconds.

      1. Event log, always on: a fixed-size ring buffer (allocated once, entries overwritten in place — no per-event allocation, so no garbage-collection hitches) of the last ~120 s of sim time across all systems: hunt/drama mode changes with reason (kill / swim escape / crocodile steal / offstage abort), catches, deaths with cause, escapes, stain/burn patch starts, random events, health and affliction changes, place enter/leave, journal entries, player inputs. Each entry: sim time, kind, position, ids.
      2. Wildlife detail in the dump: hunt elderly flag, startRegion, timer, current hunter speed, last mode-change reason; per animal the drama flags (lame, chaseSwim, inWater, rescued, caughtBy, deathCause, fleeing, parent/child ids).
      3. Picture history, OFF by default: a debug-menu switch records a small low-resolution frame series of the last 10-15 s (about 2 frames/s) into the report. Never on by default on any preset.

      Budget (binding, the goal of point 1623: playable without hitches on very slow PCs): the report's running cost appears as its own CPU phase in the F8 benchmark report; on the low preset with the picture history off it is not measurable against the baseline.

      Order: after points 1623 and 1624.

      Tests: Vitest — ring buffer wraps without allocation growth; a staged aborted calf chase yields the abort reason and the event sequence in the dump. Playwright benchmark on WebGPU for the running-cost budget.
      Source: user request of 03.12.2026 19:08 UTC via the findings carrier (session unknown).
      Bundle: Testinfrastruktur.
  Merged from point 1628 (verbatim):
    - [ ] 1628. Bug report carries what was drawn and what the game noticed
      The bug report also carries what was DRAWN and what the game itself NOTICED — computed only at the trigger, zero running cost.

      1. Camera: position, target, zoom, view direction, so the screenshot maps to world coordinates.
      2. Drawn objects near the traveller (bounded radius and caps, omitted counts stated): ground patches (stains, burns) with centre, radius, source and age; markers, effects, instanced animal slots including hidden ones; each with the system that owns it. The false blood stain of 03.12.2026 was render-only and invisible in the state dump.
      3. Noticed by the game: the last console warnings/errors and every invariant check hit (devAssert, e.g. death-without-visible-cause), recorded also in the production build into a small fixed-size buffer.
      4. Balance values changed through the debug menu, as a diff against src/config/balance.ts.

      The txt summary names the new parts. Read-only: building the report changes no game state.

      Tests: Vitest for each new section (bounds, omitted counts, devAssert capture in production mode, balance diff).
      Source: user request of 03.12.2026 19:08 UTC via the findings carrier (session unknown).
      Bundle: Testinfrastruktur.

- [ ] 1569. Board-claim guard and request-drain gate deadlock each other
  Final state: with the idle card standing and pending user requests, the session can drain the requests (TASKS append, commit) without a hand edit of .batch-dashboard.html; either the board-claim guard lets the drain mutations through or `board.mjs now <N>` no longer requires the drain first.
  Observed problem: 21.11.2026 13:52, session 6baf3b27: with the idle card standing and two pending user requests naming 1447, `board.mjs now <N>` refused (requests must be drained first) while the board-claim PreToolUse guard refused every Bash mutation needed to drain them (TASKS append). Escaped only by editing .batch-dashboard.html with the Edit tool.
  Spec: Switch off whichever of the two refusals is redundant in that state (CLAUDE.md §2 infrastructure freeze: switch off an obstructing rule, do not rebuild it).
  Test: Vitest case reproducing the state (idle card + pending request): the drain mutation is allowed.
  Source: agent finding of 21.11.2026 13:16 UTC via the findings carrier (session unknown); real blockade (CLAUDE.md §2).
  Bundle: Session- & Repo-Hygiene.

- [ ] 1467. batch-doctor quarantine-stash aborts a live LARGE run
  Source: findings carrier 29.10.2026 19:04. At 19:02 `batch-doctor --repair` stashed the owner's
  uncommitted `.claude/closing-state.json` while the second closing LARGE on bcf9224ed was in its
  unit stage; the repository-integrity teardown failed with "own index changed" and the LARGE
  aborted red after 8m41s although all 18367 unit tests passed
  (`local/verify-logs/2026-10-29T18-54-19-533-large.log`). The doctor had seen the live run (it kept
  `verification/` out of the stash) and stashed anyway.
  Final state:
  - While a verify run is live, the doctor performs no index-mutating repair; it reports the dirty
    file instead. `.claude/closing-state.json` is not treated as an unattributable concurrent edit.
  Tests: a Vitest case in the doctor's test file for the live-run case.
  Bundle: Testinfrastruktur.
  Criticality: medium - a false red costs a full LARGE (2-3 h) and can stall a closing.

- [ ] 1074. A long verify run dies with the session that started it (measured twice on
  07.09.2026 in the point-1070 worktree; bundle Testinfrastruktur). `run-logged.mjs` stays in
  the STARTING SESSION'S process group, so a handover or a session end kills it mid-suite.
  The 19:05 regression was cut at 19:25:34 UTC — the same second the previous session handed
  the batch lock over (in-flight transfer stamp 1788809129134 = 19:25:29); the 18:25 run died
  the same way after `flow`. Neither was a product failure: both records read `exitCode 1`
  with `failing: []`, the log truncated mid-list, 51 of 76 and 14 of 76 frames written.
  THE COST IS PAID TWICE OVER: a truncated pass covers no backend, and a retry is SUSPECT and
  covers nothing (CLAUDE.md §7.2), so the ~20 minutes are not merely lost — the point could
  not land until the suites were run again. THE LESSON ALREADY EXISTS one file over: after ten
  sessions died mid-gate, TASKS.md:1054 tells the owner to run `land-point.mjs` under
  `setsid`. The verify runs never got it, and every caller is expected to remember.
  THIS IS THE COUNTERPART OF 567, NOT A DUPLICATE: 567 is the run that OUTLIVES its killed
  session and competes with its successor for the machine; this is the run that DIES with a
  session that ended normally. Fixing this one makes 567's stray case more common by
  construction, so 567's reaping is what keeps it safe — they are read together.
  FINAL STATE:
  1. `run-logged.mjs` detaches itself into its own process group, so a run survives the
     session that started it and no caller has to remember `setsid`. Removing the footgun is
     the whole change; it adds no guard, no ledger field and no flag anybody must pass.
  2. A run that is still alive when its starting session ends is reported as RUNNING rather
     than as a red: the sidecar keeps `status: "running"` and no `exitCode` is invented for
     it, so nothing later reads a survivor as a failure.
  3. A truncated pass is never silently a red. When a run ends without a terminal verdict and
     records no failing suite, its receipt says so in those words — "killed, not failed" —
     and names the last suite that reported, so the successor re-runs the REMAINDER instead
     of re-running everything or, worse, believing the product broke.
  VERIFIABLE: pure Vitest — a run started under the runner reports a process group id
  different from its parent's; a sidecar whose process is still alive classifies as running,
  not as exit 1; and a record with `exitCode 1`, an empty `failing` list and a frame count
  below the expectation classifies as KILLED with the last reporting suite named, while a
  record with the same exit code and a non-empty `failing` list stays a red.
  Criticality: medium, frequency HIGH — every context boundary and every handover can take a
  running suite with it, and the batch hands over on a fixed watermark.
  Refs: TASKS.md point 567 (the reaping counterpart), TASKS.md:1054 (the same lesson already
  drawn for the landing gate), scripts/verify/run-logged.mjs, scripts/verify/run-wait.mjs,
  memory `detach-long-running-landings`.
  Bundle: Testinfrastruktur — it edits `scripts/verify/run-logged.mjs` and the run sidecar
  that 1062 does not touch, so it may run beside the rest of the bundle; it is read together
  with 567, whose stray reaping is what makes a surviving run safe, and never worked beside it.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U34): Prove a long run survives owner exit, is adopted, shows on the board and yields a receipt.
  Merged from point 1123 (verbatim):
    - [ ] 1123. When the batch owner dies mid-verification its run keeps going and nobody harvests the
      receipt (measured 14.09.2026).
      When the batch owner dies mid-verification, its run keeps going and NOBODY
      harvests the receipt. Close that gap.

      Measured 14.09.2026: owner 65f2ab12 (pid 739806) went `pid-dead` between
      10:07:31 and 10:12:35 with its two-backend LARGE for point 1056 still running.
      The successor took the lock and found run-all.mjs (pids 744989/745004) and a
      chrome-headless burning CPU in .claude/worktrees/point-1056, all green so far,
      with no process left that was waiting on the log.

      Two defects, one point:

      1. NO HARVESTER. A run whose waiter died is invisible: nothing declares the
         wait, nothing reads the receipt, nothing charges a red to its point. The
         next owner has to notice the stray processes by hand (`ps` for run-all.mjs
         plus chrome-headless) to even learn a run exists. Make the successor ADOPT a
         live run it finds — the wait-lease already models "this run belongs to a
         session", so the reconciliation that names a missing worker should also name
         an ownerless RUN and re-attach a waiter to it.

      2. THE CLAIM PATH PROMISES SOMETHING IT DOES NOT DELIVER. The text printed by
         `scripts/batch-claim.mjs` says the owner "releases the lock at the first
         CLEAN moment — never mid-merge, never with a delegated agent still building
         or a verification running, so nothing it is doing gets cut in half". Here
         the lock came free by `pid-dead` with a verification running, and the
         ledger records no `handover` and no boundary row for that session. Either
         make the wording conditional on an actual clean release, or say plainly that
         a dead owner frees the lock in whatever state it was in. The operator plans
         around that sentence — the successor nearly committed to main on the
         strength of it, which would have killed the orphaned LARGE at its unit stage
         for the third time (01.09., 08.09., see the quiet-machine memory).

      3. A KILLED RUN AND A SELF-EXIT LOOK THE SAME IN THE RECORD. Measured
         14.09.2026 on the aborted LARGE of point 1056
         (local/verify-logs/2026-09-14T07-41-21-135-large.log, 09:41-12:20): it stops
         inside the automatic baseline classification before its fourth red suite and
         never prints its own closing line. The receipt says exit 1, which proves
         nothing - `scripts/verify/run-logged.mjs` flattens a signalled child to
         `code === null ? 1 : code`, and the only place that names the signal is the
         digest field `command: <cmd> (killed by SIGxxx)`, which goes to the
         orderer's terminal and NOT into the `.run.json` record. Once the waiting
         session is gone, kill and self-exit can no longer be told apart - so the six
         red suites of that run cannot be classified at all, and each of them costs
         the next session a re-run to rule out. Cheap remedy: write the signal (or
         `exitedNormally`) into the record, not only into the digest.

      4. A RUN ON A FEATURE BRANCH CAN NEVER BE HANDED OVER. Measured 14.09.2026 at
         the context watermark, with the two-backend LARGE for point 1056 running:
         `scripts/batch-in-flight-core.mjs` tests a declared run with
         `sameHead(run.head, headNow)`, where `headNow` is the MAIN tree's HEAD while
         the run carries the HEAD of the worktree it runs in. The two agree only when
         main and the branch stand on the same commit — that is, essentially never
         while a point is in progress. The handover is refused with "its run covers
         HEAD <branch>, not the <main> being handed over" however well the run is
         evidenced, and none of the four offered ways out applies: a test run has no
         CHECKPOINT, RE-DECLARE with `--branch`/`--worktree` does not touch the
         comparison, ABANDON throws away hours of machine, and DRAIN forces the
         session to keep running above the watermark — which is exactly what the
         watermark exists to prevent. So the two guards contradict each other by
         construction. Cheap remedy: compare against the HEAD of the worktree the run
         runs in (or the branch the declaration names), not against the main HEAD.
      Criticality: high — a real blockade with a measured cost, plus a false-approval risk: the claim text
      promises a clean release that a pid-dead owner does not deliver.
      Refs: scripts/batch-claim.mjs, scripts/batch-in-flight.mjs, scripts/verify/run-wait.mjs,
      scripts/verify/run-all.mjs, scripts/verify/run-logged.mjs
      Bundle: Session- & Repo-Hygiene
  Merged from backlog entry (verbatim):
    ## Die Lastmessung starb mit der Sitzung, die sie gestartet hatte
    Gemessen 18.09.2026. `scripts/throttle-probe.mjs polish --section=children-motion
    --runs 8` lief seit 07:04 als übergebener Lauf der Vorgängersitzung. Er hing ohne
    `setsid` an deren Shell (PID 1971198 unter zsh 1971197 unter der Sitzung 1501826).
    Als diese Sitzung endete, endete auch die Sonde — nach vier von acht Läufen.
    Die vier vorhandenen Läufe liegen unter
    `local/throttle-probe/polish-children-motion-2026-09-18T05-04-42-790Z/` und sind
    alle grün (`8 pass, 0 fail, exit 0`). Der fünfte Lauf (05:31:28Z) reddete mit null
    Bildern, während mein eigenes main-Push-Tor die Maschine belegte — derselbe Fehler,
    den §3.267 der Retrospektive beschreibt. Ein Urteil trägt die Messung damit nicht:
    vier Grün sind weder eine Bestätigung noch eine Entlastung des Rot, das Punkt 1068
    gehört.
    Nicht als eigener Punkt eingereiht: Punkt 1133 behebt genau diese Todesklasse für
    beauftragte Läufe und wird gerade geschrieben; die offene Messung selbst gehört
    Punkt 1068. Festgehalten ist hier nur, dass ein Messlauf dieselbe Kopplung hat wie
    ein Autorenlauf — wer die Sonde das nächste Mal startet, koppelt sie ab, und er
    fasst die Maschine währenddessen nicht an.
    - **A charged red printed with its section tag is only half accounted for.** Measured
      18.09.2026 on a whole `flow` pass at `ddb5e7e32`: the run record strips the generated
      section tag into its own field, so its red is keyed `# starting gifts`, while
      `failedChecks(out)` keeps the tag and keys the same red
      `# starting gifts [--section=core-loop]`. The ledger entry matches BOTH names — the
      charge itself is fine — but the printed key is absent from `recordedKeys`, so
      `run-all.mjs` (~L388) builds it a second row and reports "charged for one reading of
      this check but not for every one this run produced". `allOwned` is then false for a pass
      whose every red has an owner. Non-blocking: `render-verify-guard` was clean for point
      1146's merge with exactly this state. Same shape for every section-tagged charge in the
      ledger (point 1119's `polish` entry among them).
    - **Ein deckender Bildlauf verliert seinen Beleg an die nächste Diagnose-Sprosse** (gemessen
      18.09.2026). `scripts/render-verify-core.mjs` liest den JÜNGSTEN Lauf je Grafiklinie, nicht den
      jüngsten DECKENDEN: Acht Abschnittsläufe einer Drossel-Sonde haben den halbstündigen deckenden
      Lauf, der unmittelbar davor grün stand, als Beleg gelöscht, und der teure Lauf musste ein
      zweites Mal fahren. Die Reihenfolge-Regel dagegen steht in der Rückschau (§3.290: erst
      diagnostizieren, dann beweisen); der Lesefehler selbst wartet hier, weil er nur eine
      Wiederholung kostet und nichts Falsches durchlässt (Infrastruktur-Freeze 01.09.2026).
    - **Die WebGL-2-Aufnahme des `speech-guess`-Abschnitts zeigt keine Siedlung** (gemessen
      18.09.2026 auf diesem Rechner, auf `feat/1158` UND als Kontrolle auf unverändertem `main`).
      Dasselbe Bild: unter WebGPU steht das Massai-Dorf da — Hütten, Feuer, Bewohner, Gelände —,
      unter WebGL 2 ist die Fläche leer und trägt nur Statusleiste, Kompatibilitätshinweis, den
      Rate-Dialog und die untere HUD-Zeile. Die FPS-Anzeige liest 1 FPS auf dem Zweig und 0 FPS
      auf `main`, die Szene erreicht auf der ANGLE-Kette dieses Rechners also womöglich schlicht
      ihr erstes gezeichnetes Bild nicht, statt defekt leer zu sein. Der Abschnitt bleibt dabei
      GRÜN: seine Prüfungen lesen das DOM, nie das Bild. Nicht als Punkt eingereiht, weil die
      regulären Both-Backend-LARGE-Läufe auf WebGL 2 sonst brauchbare Bilder liefern — spräche das
      Gegenteil, wäre es ein Auslieferungsfehler der Fallback-Linie und gehörte sofort nach vorn.
      Festgehalten ist: die WebGL-2-Aufnahme DIESES Abschnitts taugt derzeit nicht als Bildbeleg,
      und wer sie das nächste Mal braucht, prüft zuerst, ob die Szene überhaupt gezeichnet war.
    - **Die Anfängeranleitung steht exakt auf ihrer Obergrenze und hat für die Lehre vom
      18.09.2026 keinen Platz** (gemessen an diesem Tag): 700 Zeilen und 6847 Wörter sind das
      Budget, und die Datei liegt genau darauf — jeder neue Fallstrick, auch ein auf sechs Zeilen
      gekürzter, reißt beide Grenzen. Die Lehre selbst ist vollständig in der Retrospektive
      festgehalten (§3.291: eine Reparatur, die auf einer nie gemessenen Browser-Konstante ruht,
      und ein nur vom Nutzer beurteilbarer Fehler, der auf einen plausiblen Mechanismus hin
      abgehakt wurde). Was hier wartet, ist der redaktionelle Durchgang, den der Wächter selbst
      verlangt: einen bestehenden Eintrag in die Retrospektive hinüberkürzen, damit ein Platz
      frei wird. Nicht als Punkt eingereiht, weil nichts Falsches im Bestand steht — es fehlt
      nur eine Ergänzung.
    - **Der Worktree von Punkt 834 überlebt seinen Abschluss und verfälscht die Lastmessung**
      (gemessen 18.09.2026, 22:13): `docs/tasks-archive.md` führt 834 als abgeschlossen, doch
      `.claude/worktrees/point-834` und `feat/834-durable-authoring-lane` bestehen weiter — mit
      122 Commits, die nicht in `main` sind. Nach CLAUDE.md §6 beendet der Merge den Branch;
      hier ist er weder entfernt noch offensichtlich gemergt, und ob der Punkt über einen
      anderen Branch geschlossen wurde oder hier ungemergte Arbeit liegt, ist ungeprüft.
      Gemessene Folge, nicht nur Kosmetik: `batch-doctor` zählt die vier vorhandenen Worktrees
      (1049, 834, 847, 901) als laufende Agenten und hat sein Tor deshalb am selben Abend als
      INCONCLUSIVE gemeldet, statt den Zustand von `main` zu beurteilen. Für 1049, 847 und 901
      ist diese Zählung richtig — die Punkte sind offen, die Branches geparkt; nur 834 ist
      falsch. Nicht als Punkt eingereiht, weil nichts am Spiel dranhängt und die Sperre sich von
      selbst löst, sobald die Maschine ruhig ist. Wer es aufräumt, prüft ZUERST, wohin die 122
      Commits gehören — ein blindes `worktree-cleanup` verwirft sie.
    - **Der Tafel-Wächter und sein eigener Stop-Hook widersprechen sich im Übergabezustand**
      (gemessen 18.09.2026, 22:22-22:25, viermal hintereinander): `node
      scripts/dashboard-guard.mjs` endet mit 0 und schweigt, `--synced .batch-dashboard.html`
      quittiert „dashboard registered at HEAD 7c0cad4" samt Integritätsschnappschüssen für 411
      Karten — und der Stop-Hook desselben Wächters meldet im selben Zug BATCH DASHBOARD NOT
      REGISTERED. Unterschied zum Normalfall: die Tafel steht im Übergabezustand, also ohne
      Now-Karte, und `focus.mjs show` meldet `declared focus : -` bei `pivot check: clear`.
      Verdacht, ungeprüft und als Verdacht notiert: der Stop-Pfad verlangt eine Fokus-NUMMER,
      die es in diesem Zustand per Konstruktion nicht gibt, während der CLI-Pfad das leere Feld
      annimmt. Nicht als Punkt eingereiht: es blockiert nichts, und unter dem
      Infrastruktur-Einfrieren wird kein Wächter umgebaut, nur weil er im Weg steht. Warum es
      trotzdem hier steht: eine Falschmeldung, die von einem echten Tafel-Fehler nicht zu
      unterscheiden ist, stumpft den Wächter ab — und ein abgestumpfter Wächter ist schlimmer
      als keiner.
    - **Die Browser-Prüfung des Steuerungshinweises übt ihren Resize-Beobachter nicht**
      (Kreuz-Prüfung GPT-6 Astra, 19.09.2026, zu Punkt 1160): Jede Messung im Abschnitt
      `hud-bottom-row` schaltet den Touch-Schalter um und baut den Hinweis damit neu auf —
      *nachdem* Inventarbreite und Ansichtsgröße schon verändert sind. Die Platzierung steht
      deshalb jedes Mal aus der ersten Layout-Messung fest, und die Prüfungen blieben grün,
      wenn man `ResizeObserver` und den `resize`-Zuhörer aus `Hud.tsx` ersatzlos entfernte.
      Was fehlt, sind Prüfungen, die den Hinweis MONTIERT lassen, während sich Gruppenbreite,
      Ansichtsgröße, Sprache und Sperrzustand ändern. Nicht als Punkt eingereiht: reine
      Testabdeckung, kein Spielerimpakt — das Verhalten selbst ist auf beiden Backends am Bild
      belegt (`verification/1160-steering-hint-centred.png`). Wer es aufgreift, prüft zuerst,
      ob der Touch-Umschalter überhaupt nötig bleibt, sobald die Automatik-Maske steht.
  Merged from backlog entry (verbatim):
    ## The handover card claims nothing is running while an adopted run runs (12.09.2026)
    `scripts/batch-boundary-core.mjs` ends every boundary card with "Hier läuft nichts weiter.",
    whether or not the handover passes transferable in-flight work on. Measured at 23:22 on
    12.09.2026: the context watermark handed over while the LARGE two-backend regression for
    point 1087 (pid 441803) was in its WebGPU pass, declared transferable, and adopted by the
    successor — so the board told the user nothing was running while two hours of regression ran
    on. The session appended the true state as its own paragraph rather than touching the
    sanctioned wording. Non-blocking under the infrastructure freeze: nobody is misdirected into
    an action by it, the card's own purpose (naming WHY the handover happens) is intact, and the
    fix is one sentence in a card generator, not a mechanism.

- [ ] 909. The test type-check has been red on main for a week, and no gate that runs says
  so. MEASURED 25.08.2026 on main at 745fb37b: `npx tsc -p tsconfig.vitest.json --noEmit`
  fails with three errors. `src/render/fauna.test.ts(803)` is a real type error — the loop
  initialiser `firstBody = { x: 0, z: 0, yaw: 0 }` lacks the `y` that commit 6cf23dea added
  to `FootPlantBodyPose`, so the inferred type no longer satisfies `footPlantPose`. The
  other two are TS7016 for `.ts` tests importing project `.mjs` with no declarations
  (`fauna.test.ts` → `scripts/verify/stanceSlip.mjs`, arrived 17.08.2026;
  `fableEscalationDoc.test.ts` → `scripts/author-routing-core.mjs`, arrived 19.08.2026).
  `tsconfig.vitest.json` extends `tsconfig.app.json` and re-includes the tests with
  `exclude: []` but sets no `allowJs`, so a `.ts` test importing a `.mjs` script is an
  error by construction.
  WHY IT WAS INVISIBLE, and this is the larger half: `test-types` runs ONLY in the local
  verify runner (`scripts/verify/run-all.mjs:379`). The GitHub workflow does not run it, so
  CI reported GREEN on main throughout; the landing fast gate (build, lint, unit) does not
  run it either, so no landing was ever stopped. A gate nothing routinely runs is not a
  gate, and a week is how long that took to notice.
  FINAL STATE: `tsc -p tsconfig.vitest.json --noEmit` is green on main, and a gate that
  actually runs would have caught it — either CI runs `test-types`, or the landing gate
  does, and whichever is chosen is the one the red is proven against.
  VERIFIABLE: the type-check green on main; a deliberately reintroduced type error in a
  test file measured RED by the chosen gate, not merely by a manual `tsc`; `npm run
  test:unit`, lint, build.
  Criticality: medium — it breaks no shipped behaviour, but it is a dark gate, and the
  three errors it hid are the evidence of what a dark gate costs.
  Bundle: Session- & Repo-Hygiene.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U23): Give the existing test type check one routine gate and confirm how it classifies a known failing commit.
  Merged from point 948 (verbatim):
    - [ ] 948. A red vitest type-check reached `main` and blocked every tier for every point (measured
      26.08.2026, 17:39, on `main` fe9ee0dc). `tsc -p tsconfig.vitest.json` failed with three errors:
      two implicit-any `.mjs` imports in `fableEscalationDoc.test.ts` and `fauna.test.ts`, and one
      `FootPlantBodyPose` call missing `y`. The verify tier stops at `test-types`, so NO point could
      reach its suites until 928faee1 repaired it. The repair is landed; the CLASS is not. The open
      question is how the landing gates of the points that introduced those imports and that call
      reported green — either they never ran the vitest tier, or the type-check was skipped for them.
      FINAL STATE:
      - THE GATE'S OWN RECORD ANSWERS IT. For each of the three offending commits it is established
        from the recorded run whether `test-types` ran, was skipped, or was never reached, and the
        finding names which of the three it was. A gate whose record cannot answer that question is
        itself the defect.
      - THE HOLE THAT LET IT THROUGH IS CLOSED, wherever the answer puts it: a tier that reports green
        while `test-types` did not run, a landing that accepts such a record, or a skip path that no
        longer has a reason to exist.
      VERIFIABLE: Vitest over the tier's own reporting — a run in which `test-types` did not execute
      cannot produce a green verdict, and the record it writes names the omission. Plus the historical
      proof: the three commits are classified from their stored records, not from a re-run.
      Criticality: high — it is a repository-wide stop, it hit every point at once, and the mechanism
      that should have caught it reported green.
      Bundle: Testinfrastruktur.

- [ ] 1111. Two cases in `scripts/mechanism-review-guard.test.mjs` run 19.4 s against a 20 s
  timeout, so the fast gate fails whenever the machine is not idle.
  MEASURED 11.09.2026 during the landing of point 1106. The landing stopped at its gate with
  "seeds the anchor from the one shape that carries the flag AND the baseline — Test timed out
  in 20000ms". Re-run ALONE on the same head the file is green, and the timings say why: that
  case takes 19396 ms and its sibling "stands down for every caller but the measuring read"
  takes 19453 ms, both against the 20000 ms default. The headroom is about 600 ms — three per
  cent. Load average at the failing run was 10.3, with a `batch-doctor` gate building beside
  it; on a quiet machine the identical landing went green through every step.
  IT IS NOT A FLAKE TO RETRY. `batch-doctor` reached the same verdict independently in the
  same window: its own unit gate "FAILED but the verdict is INCONCLUSIVE (load)". A test whose
  pass depends on what else the machine is doing is not evidence either way, and CLAUDE.md
  §7.2 says a retry is SUSPECT and covers nothing — so every landing that meets this pays a
  full gate to learn nothing, and the honest reading costs a separate isolated run.
  Final state:
  - Neither case depends on wall-clock headroom. Find what takes nineteen seconds inside a
    guard UNIT test first — a real subprocess or a wait the test does not need — and remove
    it, rather than raising the timeout, which only moves the cliff.
  - If the work is genuinely that long, it is not a unit test: it gets its own timeout with
    the measured reason written beside it, so the next reader knows the number is deliberate.
  - The gate stops being decidable by machine load: the same head gives the same verdict busy
    or idle.
  Test. Vitest: the two cases keep their assertions and run in a fraction of their present
  time; the file's slowest case is recorded in its header so a regression is visible.
  Refs: scripts/mechanism-review-guard.test.mjs (the two cases named above),
  scripts/land-point.mjs (the fast gate that stopped), scripts/batch-doctor.mjs (the
  independent load verdict), CLAUDE.md §7.2.
  Criticality: HIGH — it blocked a finished, reviewed point from landing and cost a full gate
  run, and it will do so again on any busy machine.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U35): Measure the unit gate under load, fixture the live-history cases and diagnose the place-scene cases separately in the same pass.
  Merged from point 1171 (verbatim):
    - [ ] 1171. A bank-game unit test runs into its 20-second timeout on CI and blocks every main
      push (measured 21.09.2026 while landing the charge for point 1068's WebGPU sighting).
      WHAT FAILED: CI run 35580966090 for `origin/main` 54033d9f0 concluded "failure" on the
      `fast` job's unit stage — `src/scenes/place/bankGame.test.ts:1229`, "offers every play-rock
      ROCK with a solved touch at the speaker`s own spot over a Bambara cycle", `Error: Test timed
      out in 20000ms`. Everything else was green: 511 of 512 test files, 16,147 tests, 11 skipped.
      The whole unit layer took 1148 s there.
      THAT IT IS NOT THE COMMIT'S CONTENT IS MEASURED, NOT ASSUMED. The branch commit eaa481567,
      which contains 54033d9f0 in full, ran the SAME workflow one minute later and went GREEN. The
      red commit itself touches `scripts/render-verify-charges.mjs`, its test and `TASKS.md` — not
      one line of `bankGame`. So the red is a property of the run, not of the diff under it.
      WHAT IT COSTS, and why this is a point rather than a backlog line: `ci-status-guard` blocks
      every turn until a fixing push, so an unowned red on main stops the whole batch. It stopped
      this one.
      WHAT IS NOT MEASURED, named rather than assumed: how close the test runs to its 20 s on a
      quiet local machine; whether CI exceeds it reproducibly or only under load; and whether the
      combinatorial breadth of the case ("every play-rock", a whole Bambara cycle) is what makes it
      the one case in the layer that can hit a per-test bound.
      Final state: the test's cost is measured on a quiet host and on CI, and EITHER the case is
      made cheap enough to sit well inside the bound, OR the bound is raised for it with the
      measurement that justifies the number. A raised bound with no measurement behind it does not
      close this point.
      Test: `npx vitest run src/scenes/place/bankGame.test.ts` timed on a quiet host, the figure
      printed; then the same case green over three consecutive CI runs.
      Criticality: medium — no player loses anything, but it blocks the push gate every batch pays
      at, and an unowned red on main is exactly what the red policy forbids.
      Refs: src/scenes/place/bankGame.test.ts:1229, src/scenes/place/bankGame.ts, CI run
      35580966090
      Bundle: Session- & Repo-Hygiene.
  Merged from point 1225 (verbatim):
    - [ ] 1225. The place-scene unit tests pass in a full unit run under load.
      PROBLEM, measured 27.09.2026 by the closing cleanup's chunk authors (branches feat/633-cleanup-c01
      77fae9a1b, -c02 f77a6e33a, -c03 06843b44a, none touching src/): the full `npm run test:unit`
      went red on 20-second timeouts in src/scenes/place/layout.test.ts (3 tests) and bankGame.test.ts
      ("calls ROCK once with nobody arriving…") at machine load ~10-12; alone both files pass (669/669),
      and bankGame failed 1 of 3 isolated runs. The mandatory unit gate turns red at random.
      FINAL STATE: the cause is measured (slow setup, real-timer wait, or order dependence) and fixed so
      both files pass inside their timeout in a full run under parallel load; bankGame is deterministic.
      Criticality: medium — a random red blocks landings and invites a retry, which covers nothing.
      Test: three consecutive full unit runs with both files green; bankGame alone 10/10.
      Refs: src/scenes/place/layout.test.ts, src/scenes/place/bankGame.test.ts.
      Bundle: Testinfrastruktur.
  Merged from backlog entry (verbatim):
    ## The guard's own unit file sits close enough to the per-test cap to red under load (measured 10.09.2026)
    Non-blocking, collected — and a near relative of the entry above. `scripts/mechanism-review-guard.test.mjs`
    runs 65 cases in 34.0 s on a quiet machine, which puts its slowest single case within reach of the
    20 s per-test timeout. On 10.09.2026 a covering LARGE run and a `batch-doctor --gate` overlapped —
    both run the whole unit suite — and the LARGE died 5m 23s in on exactly that file, with
    `bootstrapBase > seeds the anchor from the one shape that carries the flag AND the baseline` timing
    out. Nothing was wrong with the product: the same file passed in the doctor's own gate and in a
    standalone `vitest run` of all 465 files the same hour.
    The run diagnosed itself correctly ("UNDER LOAD — the unit stage failed on a machine whose quiet
    could not be verified"), so no mechanism is missing. What is collected here is the MARGIN: a unit
    file this near the cap converts any contention into a red that costs a whole two-hour run, and it is
    the second time in two days that one run has been paid for by another starting beside it. Whoever
    next touches that file can buy the margin back by splitting its slowest case; nobody needs to.
  Merged from backlog entry (verbatim):
    ## A unit test spends twenty seconds reading the live review history (14.09.2026)
    `scripts/mechanism-review-guard.test.mjs` has two cases that scan the REAL review
    history through `gatherMechanismReviewInputs`. Measured 14.09.2026 in isolation:
    23.34 s and 20.60 s. Point 1073's second author raised both to a 60 s per-case
    budget so the unit gate stays green, which is the right unblocking move and was
    accepted in review.
    The cost grows with the history, so the budget will be raised again. The test asks
    a question about the guard, not about the archive: a fixture history would answer
    it in milliseconds and would not drift. Non-blocking — noted so the next raise is
    recognised as the third one, not the first.

- [ ] 647. A full-suite red on the 629 branch whose test nobody can name (11.08.2026, 18:03,
  on `feat/629-cleanup-spares-live-worktrees`). One test in a full `npm run test:unit` run
  failed; the run's output was truncated before the name was read, and no vitest report
  artifact is kept in the repository, so the test cannot be recovered from the run. It is
  filed rather than explained, because point 640 forbids the other closings: the same test
  set had been green four minutes earlier and has been green 5/5 since, and that covers
  nothing.
  THE ONE CANDIDATE, RECORDED AS A HYPOTHESIS AND NOT AS A CAUSE. In that same window the
  author found and fixed a genuine sub-millisecond `mtime` vs `Date.now()` race in a test he
  had just written (`f5a6feb8`, the index-refresh case). It is the only nondeterminism known
  to have been introduced in that window, so it is the first thing to test — but nothing ties
  it to the red beyond the coincidence of timing.
  FINAL STATE, TWO HALVES. (a) The red is named: either the candidate above is confirmed by
  reproducing a failure with the pre-`f5a6feb8` test and showing it absent after, or another
  cause is found; if neither is reachable, this point closes by RECORDING that the run is
  unrecoverable and naming what was changed so it cannot happen again. (b) The reason it is
  unrecoverable is removed: a full unit run keeps a machine-readable report of which tests
  failed (vitest's own reporter into a git-ignored path is enough), so the next red of this
  kind is answerable from the record instead of from memory. Half (b) is what makes half (a)
  the last time this question is unanswerable.
  VERIFIABLE: for (b), a deliberately failing test leaves its NAME in the report file and a
  green run leaves a report with no failures — pinned by a Vitest case over whatever pure
  part the wiring has, plus one real run. For (a), whichever of the two closings applies,
  recorded with its evidence.
  Criticality: medium — the red is on a branch, not on `main`, and the fast gate still stands
  between it and a landing; what makes it worth a point is that it could not be ANSWERED,
  which is the condition points 455, 640 and 643 all exist to end. Bundle: Testinfrastruktur.

- [ ] 851. Re-running a cancelled CI run cancels the newer commit's run on the same branch.
  MEASURED 23.08.2026, 06:4x. `scripts/ci-failure-cause-core.mjs` tells the session that a
  cancellation can only be cleared by re-running the workflow — "No push in this repository can
  clear a cancellation — re-run the workflow and confirm it goes green" — and omits what that
  costs. `.github/workflows/ci.yml` uses concurrency group `ci-${{ github.ref }}` with
  `cancel-in-progress: true`, so re-running an OLDER sha's run on `main` joins the same group as
  the run for the branch tip and CANCELS it. Today that turned one cancellation into two:
  re-running 32617308480 (d0626dcc) cancelled the in-progress 32618119861 (f86464b9), which then
  needed its own re-run.
  FINAL STATE: the repair advice names the tip's run rather than the stale one, because the tip's
  verdict is the one the batch actually needs; where it still advises a re-run of an older run it
  says to do so only while no run for that ref is in progress, and to re-run the tip afterwards.
  VERIFIABLE: unit cases over the cause reporter — a cancelled older run while a newer run for the
  same ref is in progress yields advice that names the NEWER run and does not order an immediate
  re-run of the older one; a cancelled run that IS the tip yields the plain re-run advice
  unchanged.
  Criticality: low — no product behaviour; the cost is a self-inflicted second cancellation and
  the batch time spent clearing it.
  Bundle: Session- & Repo-Hygiene.

- [ ] 1101. A runner-only script answers "CI gate passed" to a question nobody asked
  (measured 11.09.2026).
  IT PERMITS A FALSE APPROVAL, which is the one class the infrastructure freeze keeps open.
  `scripts/ci-gate-verdict.mjs` runs INSIDE the GitHub runner after the gate steps, reads
  `GATE_EVENT`, `GATE_REF` and `GATE_OUTCOMES` from the environment, and always exits 0 by
  design. Called by hand — `node scripts/ci-gate-verdict.mjs --ref feat/1065-teaching-hands-touch
  --wait` — it ignores both flags, evaluates an EMPTY outcome set, prints "CI gate passed." and
  exits 0. This session did exactly that twice on 11.09.2026 and reported a green CI both times
  while measuring nothing at all; the branch's real run was still in progress, as the Stop
  guard said in the same minute. Nothing was actually shipped on that false green — the main
  push ran the full local gate and `gh run list` later showed CI success for 7ff2437a6 — but
  the script said "passed" for a ref it never looked at.
  Final state:
  - Called outside a runner, or with an argument it does not define, the script REFUSES: it
    names the one legitimate caller (the workflow step) and the command that answers the
    question a human is actually asking about a ref's CI. No verdict is printed on an empty
    environment.
  - Inside the runner nothing changes, exit 0 included — the point does not touch the gate's
    own behaviour.
  - Whatever the correct hand-call is (`gh run list --branch <ref>`, or the guard that already
    watches pushed refs) is named in the refusal, so the next session does not have to find it.
  Test. Vitest: an argv carrying an unknown flag refuses; an empty gate environment refuses;
  the recorded runner environment still produces today's verdict text and exit code.
  Refs: scripts/ci-gate-verdict.mjs, scripts/ci-gate-verdict-core.mjs, scripts/ci-status-guard.mjs.
  Criticality: high — a script that prints a pass for a question it never evaluated is a false
  approval, and it was believed twice within one hour of being called.
  Bundle: Session- & Repo-Hygiene.

- [ ] 1120. The baseline classification reads the branch under load and the baseline after it, so
  a load artefact is promoted to a REAL REGRESSION (measured 13.09.2026 on
  `feat/1072-village-speaks-with-direction`, WebGL 2 lane, in the mechanism point 1089 built).
  WHAT WAS MEASURED: the LARGE run reported `the dry settlement season reading settles before it
  is read` red after 60496 ms. The automatic classification then ran the merge-base
  `734be2f35bff` twice, found that check green in both runs, and printed REAL REGRESSION (green
  on baseline, red now) — the one verdict that holds a finished branch. It is not the branch's.
  Re-run once the LARGE run had left the host, same branch, same backend, same section
  (`VERIFY_GL=webgl node scripts/verify/run-all.mjs polish --section=settlement-season`): GREEN
  three times out of three, 9 pass / 0 fail each. The branch diff cannot reach the check at all —
  its only two touches to the verification machinery are registrations (`speechSampler.mjs` into
  `NON_RENDER_VERIFY` and into `fixed-wait-baseline.json`).
  WHY IT HAPPENS: the baseline runs AFTER the branch run, on a machine the branch run has
  meanwhile stopped loading. That run's own banner recorded `MACHINE STATE UNKNOWN` for the
  branch pass. So "green on baseline, red now" can mean nothing more than "quieter now", and the
  two sides are not comparable. The check is load-fragile in the way open point 642 describes: it
  waits with `requireChange: true` for the reading to MOVE inside a 60 s window, and 60496 ms is
  the full timeout — no movement was ever observed. That is the class of point 1119, one check
  further along the same suite.
  FINAL STATE: the classification can tell "the branch broke it" from "the branch's own run
  loaded the machine". Either both sides are read under comparable load — the baseline taken
  while the host is as busy as the branch read was, or both taken on a quiet host — or the
  verdict names the load it could not rule out. A classification that cannot read the machine
  may report UNRESOLVED; it may not assert REAL REGRESSION.
  EVIDENCE: a red that today's mechanism calls REAL REGRESSION, whose check then passes
  repeatedly on the quiet machine, is not reported as the branch's.
  Refs: scripts/verify/baseline-classify.mjs, scripts/verify/machine-load.mjs,
  scripts/verify/_browser.mjs (waitForReadingStable), scripts/verify/polish.mjs
  (~1410-1435), point 1089, point 642, point 1119.
  It edits `scripts/verify/baseline-classify.mjs`, the mechanism point 1089 built and 1114 and
  1115 were filed by, so it is worked after 1089 and never beside it.
  Bundle: Testinfrastruktur.

- [ ] 968. A render path that can never cover itself keeps the picture gate shut. MEASURED
  27.08.2026, 10:26-10:35: `scripts/render-verify-core.mjs` counts every `scripts/verify/*.mjs`
  outside its `NON_RENDER_VERIFY` list as a render path, so point 963's edit to
  `scripts/verify/board-layout.mjs` reopened the picture gate for BOTH backends, on top of the
  game-render paths that a clean full `polish` pass on WebGPU (06:35) and WebGL 2 (06:57) had
  already covered. But board-layout cannot answer that gate at all: it draws no game view, it
  launches `chromium` directly instead of going through `scripts/verify/_browser.mjs`, so it never
  arms `render-verify-recorder.mjs`, and it never records a screenshot — it measures
  `getBoundingClientRect()` over the published board. I ran it green on both backends (66 pass each,
  0 fail, 0 console errors); neither run was recorded and neither covered anything. The gate could
  then only be answered by re-running an unrelated ~46-minute `polish` pass or by a deferral.
  FINAL STATE: a browser suite that renders no game view and selects no GL backend is not a render
  path, so editing it never opens the picture gate; and no suite can be classified as a render path
  while being structurally unable to record a covering run — the two facts are decided by one rule
  rather than by two lists that can drift apart.
  VERIFIABLE: Vitest over the classifier — `scripts/verify/board-layout.mjs` is not a render path;
  a suite that goes through `_browser.mjs` still is; and a case that asserts every path the
  classifier calls a render path is reachable by a run the recorder can actually write.
  MEASURED AGAIN 27.08.2026, 17:50 while landing point 969, which shows the cost is recurring and
  not a one-off: the same edit to the same suite reopened the gate, green runs on WebGPU AND
  WebGL 2 at the same HEAD (132 checks each) covered nothing, and the only way past was a logged
  deferral — the second one this file has needed in a day. That is the failure mode: the loud
  escape becomes the routine route and stops being read. It also cost a duplicate point (972),
  written before the bundle check found this one — the fourth time that has happened.
  Criticality: med — it does not lose work, but it blocks the picture gate behind a run that has
  nothing to do with the change, which is how deferrals get written for the wrong reason.
  Bundle: Testinfrastruktur.

- [ ] 1044. A crashed suite's stack is swallowed before any log can keep it, so the sign-off
  the picture gate asks for cannot be given.
  `render-verify-guard --crashed` asks for "what the kept log shows — the death". Twice now a
  landing has stalled on exactly that: four crashed records on 29.08.2026 (the reason point 1016
  was filed, which recorded the kept log as a FILTERED view and declined to sign) and six on
  02.09.2026, all with `crashSource: uncaught-exception` and no death visible anywhere.
  MEASURED 02.09.2026, both halves:
  - `run-logged.mjs` is NOT the filter. Its `consume()` calls `log.write(text)` on every raw
    chunk, so the kept log holds the whole stream it is handed; only the CONSOLE echo is
    selected. The 29.08.2026 reading was wrong about which layer loses the line.
  - `run-all.mjs` IS the filter. `runSuite` spawns each suite with `encoding: 'utf8'` rather
    than `stdio: 'inherit'` and echoes only lines matching `/^FAIL|ERR:/`; the twelve-line tail
    that would carry the stack is echoed ONLY when the suite exits non-zero with NO FAIL line
    (`scripts/verify/run-all.mjs:207-213`). A suite that prints a FAIL and THEN dies therefore
    loses its stack before run-logged ever sees it — which is the whole recurring case.
  - THE DEATH ITSELF, measured by running `world.mjs` and `enrichments.mjs` outside `run-all`
    against a dev server: it is the SHUTTER'S OWN THROW — `Error: frame NN-…: its subject is not
    in the rendered picture`, thrown at `captureFrame` (`scripts/verify/frameSubject.mjs:261`)
    and awaited uncaught in the suite, so Node's uncaught-exception path fires and the terminal
    reporter never runs. The record then holds exactly the red the throw carried, and that red
    is charged like any other. The same two aborts explain the recurring "N frames missing"
    receipt note: both suites stop short of their frame lists.
  Final state:
  - The tail is echoed whenever the suite exits non-zero, not only when it printed no FAIL, so
    a crash that follows a red is diagnosable from the kept log alone.
  - A crash that IS a frame-subject throw says so where the guard reads it, rather than
    presenting as an unexplained death that needs a hand-written sign-off every time.
  Test: a fixture suite that prints a FAIL and then throws; the kept log must contain the throw.
  Criticality: medium — it does not touch the game, but it has now blocked two landings and the
  only way through is to re-measure the death by hand, which is half an hour each time.
  Refs: scripts/verify/run-all.mjs, scripts/verify/run-logged.mjs, scripts/render-verify-recorder.mjs
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U33): Finish crash evidence at the recorder and guard boundary, including the frame-subject cause and the later thematic-suite crashes. Reuse the runner's raw logs.
  Merged from point 1177 (verbatim):
    - [ ] 1177. Every full polish run is recorded as died of an uncaught exception after its own
      report, so no full polish pass has counted as a covering picture run since 21.09.2026 (owner
      finding 22.09.2026, while landing 1157).
      Bundle: Testinfrastruktur
      MEASURED in `.claude/render-verify-state.json`: the six full polish runs recorded since
      21.09.2026 15:43Z — 6c778f8 and 46c7120 on `main` (WebGPU and WebGL 2), 4fa7427, 9259d6d,
      3a82cc1 and 02eec84 on `feat/1157-weaver-loom` — all carry `crashed: true`,
      `crashSource: uncaught-exception`, `terminalVerdict: false`, although every one of them printed
      its own terminal line (`FAIL polish 234 pass, 1 fail` and the like) and its reds were classified
      against the charges. A `--section` run of the same suite never carries the marker. The recorder
      (`scripts/render-verify-recorder.mjs`, `uncaughtExceptionMonitor`) is doing what it says: Node
      really printed an uncaught exception in the polish process, after the report — but NOTHING
      KEEPS THAT EXCEPTION: the kept log (`local/verify-logs/*.log`) holds the runner's summary lines
      only, `.log.progress` is empty, and the suite's own stdout/stderr is not written anywhere. So the
      cause cannot be read from any run that has happened, and `render-verify-guard` refuses every
      full run as "incomplete — no charge may be accepted", which makes its covering-run demand
      unsatisfiable through polish.
      Final state: the exception is FOUND AND FIXED — the most likely seat is a section's teardown or
      a top-level `await` that rejects after the terminal reporter has printed (a Playwright timeout
      in a `finally`, or a dangling wait on a page already closed) — and, independently of the
      fix, the runner KEEPS the child's stderr tail (the last 200 lines) beside the log, so the
      next crash of this kind names itself. A full polish run then records `crashed: false` with a
      terminal verdict, and a charged red counts as accounted for.
      Test: a unit test on the recorder proves that a suite which prints its terminal line and then
      rejects a top-level promise is recorded with the exception text kept; and one full polish pass
      on WebGPU recorded without the crash marker is the evidence for the fix.
      Criticality: high — no player impact, but every picture proof of a landed point is silently
      refused, so the render guard either blocks every landing or is deferred around, which is the
      false-approval path CLAUDE.md §2 names.
      Refs: `scripts/render-verify-recorder.mjs` (armed.uncaught, line ~737), `scripts/verify/run-logged.mjs`,
      `scripts/verify/polish.mjs`, the six run records above; deferred around once on 22.09.2026 for
      point 1157 (`render-verify-guard --defer`).
      Further evidence (finding 26.10.2026): five polish-villagers runs on feat/1415 d3201e61c/e8e50941d (WebGPU 05:00, 05:22, 07:24; WebGL 2 08:24, 08:41) ended crashSource uncaught-exception after 0-38 screenshots, each log stopping at '# → polish-villagers running' with no thrown message kept.

- [ ] 991. A run record has no identity of its own, so indistinguishable records share one
  signature. MEASURED 28.08.2026, rounds 11 and 12 of point 734, which refused the argument that
  two real runs always differ in their millisecond stamps and asked for a mechanism.
  `runIdentity` in `scripts/render-verify-core.mjs` hashes the record's whole canonical CONTENT
  (the round-5 decision) into 64 non-cryptographic bits, and `signedClosureDraft` in
  `scripts/render-verify-guard.mjs` de-duplicates the open runs by it and signs `open[0]`. Two
  records are therefore one identity in TWO ways: byte-identical content — one run written twice,
  or two runs that really happened in the same millisecond on both stamps with the same head,
  exit, screenshot list and reds — and a hash collision between records that differ.
  WHAT IT COSTS: no coverage — a signed closure never makes a run cover a backend — so the worst
  case is one evidence sentence disposing of two records that were not the same measurement. It
  was decided on 28.08.2026 to keep CONTENT and state both residuals at the site, because a
  record-time id reaches no record already on disk and the fallback would reintroduce the two
  disagreeing identities the fifth round removed.
  FINAL STATE: the recorder writes a unique `runId` at record time; `runIdentity` prefers it and
  falls back to the content hash for a record written without one; the closure route names one
  and only one record either way, and the CLI's `--run <id>` keeps working for both shapes.
  VERIFIABLE: Vitest — two records identical in every other field but carrying different `runId`
  values are two open runs the draft refuses to sign blind and offers by id; a record without a
  `runId` still closes by its content hash; an existing closure on file still matches the record
  it was written for.
  Criticality: low — it costs no coverage and both families it serves are legacy classes.
  Bundle: Session- & Repo-Hygiene.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U28): Give each run a distinct receipt identity and handle malformed result records at ingestion.
  Merged from point 996 (verbatim):
    - [ ] 996. A result line arriving as malformed bytes is stored under a name the suite never
      printed, and the record still reads complete. MEASURED 28.08.2026 by the twenty-seventh and
      twenty-eighth cross-vendor rounds of point 734. The tap decodes byte writes through a
      `StringDecoder` (`feedBytes` in `scripts/render-verify-recorder.mjs`), which substitutes U+FFFD
      for any sequence it cannot read — there and then, not at `end()`. A `FAIL` or `ERR:` line
      carrying such a sequence therefore reaches `record.reds` under an identity nothing can match a
      charge or a closure to, while `truncated` stays unset and the run counts as a complete recording.
      Point 734 marks the other half — the INCOMPLETE tail `end()` surfaces — because that one is
      exact.
      WHY IT IS ITS OWN POINT AND NOT A LINE IN 734: marking this needs telling a SUBSTITUTED U+FFFD
      from one the suite legitimately printed. Round 27 counted substitutions against the EF BF BD the
      decoded window itself carried, and round 28 measured what that costs — a legitimate U+FFFD split
      across two decode windows or two writes is emitted in the later piece, whose bytes no longer
      carry the sequence, so the count reports a substitution that never happened and calls a sound run
      INCOMPLETE. A false truncation blocks the render set, which is the failure point 734 exists to
      end, so the marking was withdrawn and the reason pinned by a Vitest case.
      FINAL STATE: the tap can say whether a decode really substituted — a fatal `TextDecoder` in
      streaming mode, a decoder that reports it, or a per-stream accounting that survives a split — and
      a result line that was substituted marks the run as an incomplete recording, while a line that
      merely PRINTS U+FFFD marks nothing.
      VERIFIABLE: Vitest over the real tap — malformed bytes inside a result line set `droppedLines`,
      a legitimate U+FFFD split across two writes does not, and neither does one delivered whole.
      Criticality: low — it needs a suite to emit malformed UTF-8, which none has; it is filed because
      the silent rename is exactly what point 734 forbids everywhere else.
      Bundle: Session- & Repo-Hygiene.

- [ ] 620. A frame passes its checks while showing nothing at all (measured 10.08.2026
  while landing point 588; bundle Testinfrastruktur). `VERIFY_GL=webgl node
  scripts/verify/run-all.mjs polish --section=speech-guess` passes all 11 checks and writes
  `148-speech-guess-invitation.png` / `149-speech-guess-dialog.png` showing the note and the
  dialog over PURE BLACK — no village, no sky. It is neither the host nor the change: the
  `villager-gestures` section on the SAME tree and the SAME backend draws the settlement in
  full, and `speech-guess` on WebGPU draws it in full. The section stages itself onto
  whichever object named `inhabitant` `scene.traverse` finds FIRST and teleports the player
  four units beside it; on the slower WebGL 2 lane (1–2 FPS) that pick is taken before the
  scene has settled, so the camera lands where it sees nothing. The frame-subject shutter
  (point 375) passed it, correctly by its own rule: the label's anchor DOES project into the
  frame. The subject was present; the world behind it was not.
  FINAL STATE:
  1. The `speech-guess` section stages only once the scene has SETTLED — the same
     "triangle count still moving" settle the worldmodel frames already use — and picks its
     figure deterministically rather than by traverse order, so the frame is the same
     picture on either backend.
  2. The shutter learns the second half of point 375's promise: a frame whose subject is in
     view but whose PICTURE is empty is refused, naming what it found. "Empty" is judged by
     the scene the frame claims (a `local`/`place` frame must have the settlement drawn),
     not by a pixel threshold — point 361 rejected pixel metrics as a gate, and this is a
     question about the scene graph, which the page can answer directly.
  VERIFIABLE: the section's two frames show the settlement on BOTH backends; a unit case
  over the shutter's pure core refuses a frame whose declared subject projects into an
  otherwise undrawn scene and accepts the same frame once the scene is drawn.
  Criticality: medium — nothing the player sees is broken, but a real regression in that
  view is invisible on the WebGL 2 lane for as long as this stands, which is the exact harm
  the picture check exists to prevent.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U14): Require a drawn scene and the intended subject state at the shutter, including on cold section starts.
  Merged from point 1647 (verbatim):
    - [ ] 1647. Handwriting frame 81 accepts a finished entry and, on WebGL 2, an undrawn scene
      MEASURED 08.12.2026, `handwriting --section=entry-written`: on WebGPU (main d6c35b8eb and feat/519 alike) the `81-handwriting` shutter fires on a fully written entry with no `.writing-hand` visible (FPS 0-2), although the shot is aimed at `.journal .entry.writing` — a possible false approval of criterion 29's "visibly written by a hand" evidence; the 60 ms reveal interval (src/ui/JournalPanel.tsx:227) outlasts the short foodLow entry on a slow shutter. On WebGL 2 (feat/519 11e2f9bf2) the same frame shows the Cairo scene blank grey with only building labels, 2 FPS: the shutter fires before the scene has drawn.
      Final state: the frame-81 shutter requires a visible `.writing-hand` mid-entry and a drawn scene behind the journal; otherwise the check is red.
      Tests: `handwriting --section=entry-written` on both backends; frame 81 judged on both.
      Source: two agent findings of 08.12.2026 19:12 UTC via the findings carrier.
      Bundle: Testinfrastruktur.
  Merged from backlog entry (verbatim):
    ## A verification frame passed with nothing drawn in it (measured 08.09.2026)
    The 07.09.2026 22:21 picture run refreshed `verification/52-collision-port-wall.png` and drew it
    BLACK: the HUD over an empty screen, 23 KB against 644 KB, with no scene at all. The collision
    suite reported `PASS 40 pass, 0 fail` over it, so the shutter's subject declaration accepted a
    frame in which nothing had been rendered — the check that is supposed to refuse a mis-aimed frame
    cannot see an unrendered one. The frame was restored from `main` before the 1070 branch landed, so
    nothing black is in the repository; the cause is unfixed and unexplained. Two questions are open:
    why that ONE frame came out black while every other frame of the same run drew, and what a subject
    declaration has to say about the rendered pixels for an empty picture to be refused. No player
    impact and no blockade — the restore was one command — so it is recorded here rather than made a
    point, in the class point 514 §5 already describes for black frames on this lane.
  Merged from backlog entry (verbatim):
    ## The `settlement-fabric` frames shoot before the scene has drawn (11.09.2026)
    Measured while investigating point 1103, which this finding voided. The two
    frames of `polish`'s `settlement-fabric` section — `101-street-village-plan` and
    `102-cairo-lane-plan` (`scripts/verify/polish.mjs:1743-1766`) — are taken about
    800 ms after `enterPlace`, with no scene-readiness wait: `waitForTimeout(400)`,
    `toggleMap()`, `waitForTimeout(400)`. Their declared subject is the DOM overlay
    `.map-place-plan`, and the check beside them reads `window.__placeLayout`, so
    both pass regardless of what the 3D scene behind the overlay has managed to
    draw. Neighbouring sections settle for 2500 ms before their shutter.
    The consequence is not a failing check but a MISLEADING PICTURE: on a slow host
    the frame keeps whatever the lane rendered in those 800 ms, which was sky and
    haze in the three WebGL 2 copies on file and a completely empty image at 0 FPS
    in the WebGPU run of 11.09.2026 20:01
    (`local/verify-logs/2026-09-11T20-01-23-301-polish.log`). Read as evidence about
    the SCENE, those frames say whatever the host's frame rate said that minute.
    That is exactly how point 1103 came to be filed as a HIGH-criticality
    player-visible WebGL 2 defect: two such frames were read against each other, and
    the labels — DOM elements drawn from layout data, present on both lanes from the
    first millisecond — made the comparison look controlled.
    No player impact, so it is collected here rather than made a point. Whoever picks
    it up decides between settling the scene before the shutter (as the neighbouring
    sections do) and declaring these two frames as OVERLAY-only evidence, so that
    nobody reads the background as a statement about rendering. The second is the
    cheaper honest fix.
  Merged from backlog entry (verbatim):
    ## Ein `--section`-Lauf überschreibt die Vollpass-Bilder mit Kaltstart-Bildern (21.09.2026)
    `npm test -- polish --section=speech-guess` schrieb `verification/148-speech-guess-invitation.png`
    neu: 62.900 Bytes, leeres blassgrünes Feld, keine Hütten, keine Berge, kein Feuer, HUD-Zähler
    „1 FPS". Der auf main eingecheckte Stand desselben Bildes, auf DEMSELBEN Backend (WebGL 2,
    gleicher Kompatibilitätshinweis im Bild), ist 624.037 Bytes und zeigt das volle Maasai-Dorf
    bei 52 FPS. Es ist also kein Backend-Unterschied, sondern ein Kaltstart: der Abschnittslauf
    öffnet den Verschluss, bevor die Szene steht, während der Vollpass die Blöcke davor als
    Aufwärmung hat. Die Prüfung selbst bleibt grün, weil ihr erklärtes Subjekt — die Sprechnotiz —
    im Bild ist; nichts meldet den Verlust. `verification/` ist in git verfolgt, also ersetzt ein
    `git add -A` nach einem Abschnittslauf gute Vollpass-Bilder durch Kaltstart-Bilder, und der
    nächste Bildvergleich steht auf dem verschlechterten Stand. Hier waren 76 Dateien betroffen;
    alle wurden mit `git restore verification/` verworfen, bevor gelandet wurde. Nicht als Punkt
    eingereiht: kein Spielerimpakt, und die billigste Abhilfe — ein Abschnittslauf schreibt seine
    Bilder gar nicht erst in den verfolgten Ordner — ist Infrastruktur unter Einfriergebot. Bis
    dahin gilt die Handregel: nach einem `--section`-Lauf nie `verification/` mitcommitten.

- [ ] 626. The boulder's proof proves the wrong thing (four-eyes review by GPT-5.6 Sol of
  the landed point 585, 11.08.2026; two findings re-verified against the tree before
  filing). 585 stood the landmark erratic on the ground and was landed on a green picture
  — but its evidence does not hold what it claims, and a second defect class it fixed is
  untested:
  1. THE SEAT CHECK IS SELF-REFERENTIAL. `scripts/verify/world.mjs:154-174` calls the
     block "seated" when `r.y` equals `r.groundY` — both read from the SAME site object.
     That proves the SCENE COPIED the site's number, never that the block stands on the
     DRAWN terrain. It is exactly the proxy this project forbids (CLAUDE.md §7.2: judge by
     the rendered result, never by an assumed value). The check must read the height of the
     drawn mesh under the block's footprint — the vertices the bird's-eye mesh was built
     from — and compare THAT with the drawn base.
  2. A NEW TEST ASSERTS AGAINST AN OCEAN. `src/scenes/place/groundScatter.test.ts` never
     calls `setupGeodata()`, so its world is water everywhere — the trap 585's own report
     named for two other files, reproduced in the file it added. It loads the dataset, or
     it proves nothing about the shore rule.
  3. AND THE PLACEMENT STILL HAS EDGES the review named and nobody has refuted: the
     footprint is probed at 25 discrete points, so a wet or blocked sliver between them
     survives; an exhausted search returns the village coordinate WITHOUT proving it dry;
     and the all-water seed 4242 is returned wet with `communicationRock.test.ts:207-232`
     blessing it. Either each is genuinely unreachable in play — then the test says so in
     one line — or the search fails LOUDLY instead of returning a spot it cannot vouch for.
  VERIFIABLE: the seat check FAILS when the scene is made to draw the block a metre above
  its site (a deliberate regression, reverted), which the current check cannot detect;
  `groundScatter.test.ts` green with the geodata loaded; and a stated verdict per edge in 3.
  Criticality: HIGH — this is the landmark the communication goal is dug up at, and the
  check that was supposed to protect it does not.

- [ ] 1574. Landing chain does not expire a landed point's render charge
  Final state: `node scripts/land-point.mjs <N>` removes point N's entry from `scripts/render-verify-charges.mjs` in its tick commit (or the unit test 'charges only points the work order still holds OPEN' tolerates a charge of the point being ticked), so a landing of a point with a charge entry pushes green without a hand repair.
  Observed problem: land-point 1566 (22.11.2026 20:58) failed at push: the pre-push unit gate's 'charges only points the work order still holds OPEN' test went red because `scripts/render-verify-charges.mjs` still held the 1566 entry; repaired by hand in 34b8d1f1f, board and cleanup then done by hand. Every landing of a charged point repeats this red push.
  Test: Vitest case: ticking a charged point leaves no charge for it and the open-points test stays green.
  Source: agent finding of 22.11.2026 20:21 UTC via the findings carrier; real blockade of the landing chain (CLAUDE.md §2 finding intake). Related: 1566.
  Bundle: Session- & Repo-Hygiene.

- [ ] 917. A closed point's branch and worktree outlived its merge, and the guard that should
  see it stood down instead. MEASURED 25.08.2026 on `main` at `8f158f91`: point 834 stands in
  `docs/tasks-archive.md`, so it is closed — yet `/workspace/hoa/.claude/worktrees/point-834`
  is still a registered worktree and `feat/834-durable-authoring-lane` is 122 commits ahead of
  `main`, i.e. it is NOT an ancestor of `main`. CLAUDE.md §6 is explicit that the merge ends the
  branch: local branch, remote branch and worktree all go.
  WHICH OF THE TWO IT IS MATTERS. Either the point landed through a different branch and those
  122 commits are spent rubbish holding a worktree open, or closed work is sitting outside
  `main` and the archive entry is a lie. Nothing may be deleted before that is decided.
  NOT THE SAME THING, and deliberately out of scope: the other eight worktrees (581, 595/598,
  686, 687 twice, 713, 734, 752, 847) belong to points still OPEN in `TASKS.md`. That is parked
  work, not a hygiene fault, and this point does not touch it.
  THE BACKSTOP DID NOT MEASURE. `node scripts/branch-hygiene-guard.mjs --status` answered only
  "steht zurück — another live session owns the batch lock" and reported no state at all. A
  stand-down is right for ACTING on another owner's tree; refusing to REPORT means the one
  command built to find this class of leftover cannot be used to find it.
  FINAL STATE: point 834's branch is decided on evidence — its content is either shown to be
  contained in `main` and branch plus worktree are removed with `scripts/worktree-cleanup.mjs`,
  or the gap is named and filed as its own point. And `branch-hygiene-guard --status` reports
  the measured state even under another owner's lock, marking clearly that it will not act.
  VERIFIABLE: Vitest over the guard's pure decision — a status request under a foreign live lock
  yields a full report with `mayAct: false`, while an ACTING request under the same lock still
  stands down; plus a case that a worktree whose point is archived and whose branch is not an
  ancestor of `main` is reported as a leftover, and one whose point is still open is not.
  MEASURED AGAIN 25.08.2026, at the landing of point 885 — and it names the likely cause of the
  whole pile: `land-point.mjs` refused to remove `/workspace/hoa/.claude/worktrees/point-885` and
  its branch, reporting "not a direct `agent-<id>` child of `.claude/worktrees/` — the harness did
  not create it". The worktree was standing on exactly the branch that had just been merged. Both
  had to be removed by hand with `scripts/worktree-cleanup.mjs` and `git branch -d/--delete`.
  Seven of the ten survivors are named `point-<N>` or `point-<N>-<slug>`, so a session that does
  not happen to name its worktree the way the harness would have gets no cleanup at all — while
  CLAUDE.md §6 states that the merge ends the branch and names no condition on its name. The
  guard's own load probe then counts every survivor as a live agent worktree, which is why the
  batch doctor keeps calling a red `test:unit` inconclusive on an otherwise idle host.
  ALSO IN FINAL STATE: cleanup removes the worktree standing on the merged branch whatever it is
  called, and refuses only what is genuinely not this point's — the detached baseline checkouts
  under `local/verify-baseline/` stay untouched.
  Criticality: med — no player-visible defect, but it is the one command that answers whether
  closed work is really in `main`.
  Bundle: Modell & Wächter.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U25): Use one branch-state exercise for read-only reporting under a foreign lock, fresh remote ancestry and protection of a live author during takeover.
  Merged from point 1483 (verbatim):
    - [ ] 1483. Branch-hygiene guard tells us to delete a remote branch that still carries unmerged commits
      Source: Stop hook 03.11.2026 05:16 (owner session): branch-hygiene-guard listed origin/feat/1344-children-hand-contacts as "bereits in origin/main enthalten" with `git push origin --delete`, but `git cherry origin/main origin/feat/1344-children-hand-contacts` shows 2 unmerged commits (33671ebad, 43fd6e0d3) of open point 1344; only the stale local branch (c5dd0003a) was merged. Following the instruction deletes real work.
      FINAL STATE: the guard judges every remote branch by its own tip against origin/main and never lists a branch with unmerged commits for deletion.
      Test: Vitest for the guard core with a local branch merged and its remote ahead by one commit.
      Criticality: high - a deletion instruction that loses pushed work (data risk, CLAUDE.md §2 intake).
      Bundle: Session- & Repo-Hygiene.
  Merged from point 1484 (verbatim):
    - [ ] 1484. Agent liveness check permits replacing a live author on an unfetched remote ref
      Source: batch session 03.11.2026 13:53: `node scripts/batch-in-flight.mjs --agent-check --branch refs/remotes/origin/feat/1482-garment-driven-builder` printed "only a 27 min old commit ... A REPLACEMENT IS PERMITTED" from the stale local ref; origin held a 1 min old commit of the live cloud author session_019XD8QtXYcNHmCuQry2keV1. A duplicate author was started and stopped before its checkout.
      FINAL STATE: the agent check fetches a remote branch ref before judging it (or refuses replacement and says the ref is unfetched when the fetch fails).
      Test: Vitest for the check core with a remote ref whose fetched tip is newer than the local tracking ref.
      Criticality: high - a possible false approval to replace a working agent (CLAUDE.md §2 intake).
      Bundle: Session- & Repo-Hygiene.

- [ ] 824. A killed authoring run strands uncommitted work that nothing drains, and the handover
  reports it as still running (measured 21.08.2026, 20:0x). The dispatching session died and took
  its delegated GPT-5.6 Sol run with it as a child process. The handover was half-complete by
  construction: the in-flight DECLARATION transferred correctly and the successor adopted it, but
  the run itself was dead, and the worktree held ten modified plus two new files that no commit
  covered. `docs/batch-owner-runbook.md` says "unpushed work drains first", and nothing enforces
  it — a drain only happens on the orderly path, which is exactly the path an unexpected death
  does not take.
  TWO FAULTS COMPOUND, AND THE SECOND HIDES THE FIRST: the adopted declaration named a pid that
  `kill -0` reported ALIVE, so the successor first judged the run to be still building. That pid
  was the short-lived shell wrapper, not the authoring process. Liveness was therefore asserted
  from a process that was merely dying more slowly than its child.
  WHAT IT COSTS: `scripts/author-sol.mjs` refuses to start on a dirty tree — correctly, so new
  work cannot be confused with pre-existing edits — so the stranded remains BLOCK the very
  continuation they belong to. The only way forward was a hand-written rescue commit (`16f71296`,
  `[skip ci]`, attributed to Sol) to get the tree clean again.
  FINAL STATE: a transferred declaration proves liveness against the AUTHORING process, not a
  wrapper, and reports a dead run as dead rather than as in flight. A worktree left dirty by a
  dead run has a named, recorded drain the successor can run — one command that preserves the work
  as an attributed, CI-skipped rescue commit and hands back a clean tree — instead of each
  successor reconstructing that by hand.
  VERIFIABLE: pure cases over the liveness judgement — a declaration whose authoring pid is gone
  reads NOT live even while a wrapper pid survives; a genuinely running author still reads live.
  Plus a case over the drain: a dirty worktree from a dead run yields a clean tree and a rescue
  commit carrying `[skip ci]` and the author model's trailer, and a dirty worktree with a LIVE run
  is refused instead of committed out from under it.
  QUEUE RANK: behind point 174, at the end of the order. Reason: it cost one session a manual
  repair, not correctness, and under the user's ruling of 20.08.2026 a machine-filed point of this
  urgency waits for the release.
  Criticality: medium — no data is corrupted, but delegated work is stranded and the board reports
  a run that no longer exists.
  Bundle: Session- & Repo-Hygiene.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U21): Exercise terminated-author recovery with both uncommitted changes and rewritten branch history.
  Merged from point 906 (verbatim):
    - [ ] 906. The delegated author's interim push cannot recover a branch it rewrote itself, and its
      failure report names an undefined range. MEASURED 25.08.2026 on `feat/894-daemon-control-plane`,
      during GPT-5.6 Sol's second review leg on point 894. The runner pushed two commits, then rewrote
      that same history locally — the trees were byte-identical on both sides (`2a98e852…`), only the
      parent chain differed. From that moment every interim push failed as `non-fast-forward … the tip
      of your current branch is behind its remote counterpart`, and `scripts/author-sol.mjs` retried the
      identical plain push for the remaining ten minutes of the run instead of reconciling. Two defects
      sit on that path. First, the interim push has no lease-gated recovery, so a branch the runner
      itself rewrote stays unpushable for the rest of the run and every later checkpoint is invisible on
      the remote — the exact exposure behind the house rule that only what was pushed survives. Second,
      the diagnostic that should name the unpushed commits printed `fatal: ambiguous argument
      'undefined..undefined'`, so it built its rev range from two undefined variables and reported
      nothing usable about what was at risk. The run's closing report then said `PUSH FAILED — the work
      is committed but only local`, which is true of the local ref and misleading about the work: the
      content was already on the remote. This is the same class as the 24.08.2026 entry in the
      retrospective timeline, but that one ended at the misleading report; this one adds that the run
      cannot get out of the state on its own. SEEN AGAIN 25.08.2026 on `feat/907-interpreter-stdin-write`:
      the run pushed `669b14e8`/`1430a855`/`a5293c31`, then rewrote the same three commits locally as
      `8e0a2341`/`c6988d8c`/`293ae43d` with a `Rescue:` body, and `git diff HEAD origin/…` was EMPTY —
      identical trees, different parents. The closing report again said the work was local-only, and the
      main session recovered it by resetting the local branch onto the remote tip it already matched.
      A THIRD INSTANCE, measured 27.08.2026 01:15-01:19 on `feat/953-never-started-ci-red`: the
      wrapper pushed the leg's two commits at 01:15:17, and at 01:18:49 the local branch carried two
      commits with the same subjects, a byte-identical tree (`91fd8e7b…` on both sides) and different
      SHAs, so the final push was rejected and the closing report again said the work was local-only.
      The main session recovered the same way as on 25.08. — proving the trees identical, then resetting
      onto the remote tip — which is a hand-measured escape, not a path, and the only push that would
      have "worked" from that state is a force push over the wrapper's own publication.
      FINAL STATE: the interim push reconciles a rewritten branch through the same lease-gated
      compare-and-swap the wrapper already uses for checkpoints — a rejected push is re-observed, an
      already-contained head is accepted, and a head that legitimately supersedes the remote is pushed
      under a lease on the observed tip rather than retried bare; a remote that moved outside the local
      history still refuses. The failure diagnostic names the actual commits at risk or says it could
      not determine them, and never prints an undefined range.
      VERIFIABLE: unit cases over the interim-push path — a runner that rewrites its own pushed history
      reconciles and reports the checkpoint transferred; a genuinely unpushed head still reports failure;
      a divergent remote still refuses; and the diagnostic on each of those three paths contains no
      `undefined` and names either the commits or its own inability to name them.
      Criticality: medium — it loses no work, but it blinds the remote for the rest of a run and its
      report sends the reader looking for work that was never lost.
      Bundle: Session- & Repo-Hygiene.

- [ ] 949. A module that resolves repository paths from `import.meta.url` sends a fixture's reads
  and writes back into the live checkout (measured 26.08.2026, 17:57). `scripts/verify/run-record.mjs`
  derived its log directory from the module's own location, so the fixture repository that
  `scripts/dashboard-reminder-hook.test.mjs` builds — `HOA_REPO_ROOT` plus cwd both in a temp dir —
  still saw the LIVE verify run. Both of that test's cases were therefore red in every tier run
  since 1e4a25b9 (22.08.2026) and green standalone; a red that appears only inside the gate is the
  hardest kind to see. Repaired in 6e30025f for that one module. The CLASS is the point: every
  module that resolves repository paths from `import.meta.url` instead of `repo-paths.mjs` can do
  the same thing, and a fixture that reads live state is a test that proves nothing.
  FINAL STATE:
  - THE SWEEP IS DONE AND NAMED: every `scripts/` module that derives a repository path from
    `import.meta.url` is enumerated, and each is either moved onto `repo-paths.mjs` or carries a
    written reason why its own location is the honest source.
  - IT CANNOT COME BACK: a guard refuses a new repository-path resolution from `import.meta.url` in
    the paths the sweep cleared, and names `repo-paths.mjs` in the refusal.
  VERIFIABLE: Vitest — a fixture repository built in a temp dir sees ONLY its own state for each
  swept module (the negative control being the pre-6e30025f behaviour, which must fail the case);
  and the guard refuses a planted `import.meta.url` path resolution in a cleared file.
  Criticality: high — it silently converts fixtures into readers of live state, and it hid two red
  cases inside the gate for four days.
  Bundle: Testinfrastruktur.

- [ ] 939. The 19.08. `webgpu/startup` red is a dev-server transient with no owner (measured
  26.08.2026 on `.claude/render-verify-state.json` while answering point 734's sixth round). The
  run of 19.08.2026 12:09:17 carries one unaccounted console red: "Failed to load resource: the
  server responded with a status of 504 (Outdated Optimize Dep)" — Vite's dependency optimizer
  re-bundling in the middle of the run. By CLAUDE.md's own classification that is an
  ENVIRONMENT/STAGING transient, which fails soft, and not a product defect; but the recorder
  captured it as an ordinary console red, no open point owns it, and the ledger may not charge an
  unfiled red. So a transient that the rules say to fail soft on blocks the gate exactly as a
  product defect would.
  FINAL STATE:
  - THE LANE STOPS PRODUCING THIS RED. The dev server is warmed before the suite starts, so the
    optimizer has re-bundled before the first navigation rather than during it.
  - THE CAPTURE KNOWS THE DIFFERENCE. This exact 504 signature is classified as environment rather
    than product where the console capture decides, and the run says which it saw — a soft-failing
    transient must not be indistinguishable from a defect in the record.
  - THE STORED RUN GETS ITS DISPOSITION through the retroactive route point 734 provides, so it
    stops blocking without a `--defer`.
  VERIFIABLE: Vitest over the console classification — the exact 504 text is read as environment,
  a neighbouring 504 from the app itself is NOT; a warm-up whose absence reproduces the red at
  least once; and the stored 19.08. run accounted for in `--status`.
  Criticality: medium — one run, one line, but it is the cheapest possible demonstration that the
  gate cannot tell a broken machine from a broken game, and that confusion is what makes a red
  gate get waved through.
  SEEN AGAIN 13.09.2026 ON A LANE THE LEDGER CANNOT REACH, and that is the half this point did not
  know it had. The covering picture run of point 1072, `webgpu/flow` on main at 88e6aec92: first
  attempt 36 pass, 0 fail and exactly two console reds, both this 504, the retry clean at 36 pass /
  0 console errors, 8 of 8 frames written on both attempts. So far it is the same transient as the
  four lanes already charged. What is NEW is that no charge could be written for it: `flow` prints
  its console errors inside the tail block rather than as top-level `ERR:` lines, so the recorder
  stored the failing run with NO `reds` array at all, the retry marker fell back to
  `SUSPECT_UNNAMED`, and the run reads as "the first attempt failed without naming a check". A
  ledger entry for that placeholder would excuse every future unnamed failure of the lane —
  including a crash — which is precisely the over-broad signature the charge table forbids, so the
  only valve left was `--defer`. The third bullet of the FINAL STATE therefore has a second
  addressee: as long as a suite's console reds do not reach the record under their own names, the
  disposition route cannot be applied to them at all, and the lane can only ever be deferred.
  THE CAUSE IS NOW MEASURED, not only described (14.09.2026, three `flow` runs on main in one
  sitting). `scripts/render-verify-recorder.mjs` keeps a result line only when it is anchored at the
  line START (`KEPT_LINE`: `FAIL`, `ERR:`, `console errors:`), but `flow` prints its console errors
  INDENTED inside its own tail block — `      | console errors: 2` and then `      |   - <text>`.
  Nothing matches, so the record is written with no `reds` array at all (checked in
  `.claude/render-verify-state.json` for all four `flow` failures of 13. and 14.09.), the guard
  synthesises "the run failed without reporting a single red", and the retry falls back to
  SUSPECT_UNNAMED. That is why THIS lane, alone among the suites, can never be charged, and why
  points 1072, 1073 and the session of 14.09. each had to write the same `--defer` by hand.
  THE TRANSIENT ITSELF IS THE COLD CACHE, reproduced the same morning: the first browser run after
  a push had changed source files reported the two 504s, and the two runs after it — WebGL 2 and
  WebGPU, cache now warm — were clean on the FIRST attempt, 36/0/0 and 8/8 frames each. Warming the
  dev server before the suite starts, the first bullet above, is therefore the whole remedy.
  Bundle: Session- & Repo-Hygiene.

- [ ] 951. Three verification suites navigated into a 90 MB CDN download, and one of them died
  saying nothing at all (measured 26.08.2026, 18:25, with a request probe). `flow`, `world` and
  `preview` navigate with `waitUntil: 'networkidle'` while `speech.ts` pre-warms the Kokoro model at
  game start; the only request still open at the 30 s timeout was the model body on
  `us.aws.cdn.hf.co`. `flow` died UNCLASSIFIED — no FAIL line at all — in both attempts of every
  run, so its red said nothing about the code. `handwriting.mjs` had already met and documented the
  same cause; the remedy, consuming the cache `voice.mjs` records, is now in all four. TWO THREADS
  STAY OPEN, and they are this point:
  FINAL STATE:
  - THE CACHE ACTUALLY SERVES. `voice` reported `hits:0 misses:12` against a cache marked COMPLETE
    on 04.08.2026; in strict mode a complete cache must serve, so the recorded keys are established
    against the assets the app really requests, and either the keys or the recording are corrected.
    The measured result is `hits:12 misses:0`, or a written reason why a miss is legitimate.
  - A SUITE THAT REPORTS ZERO CHECKS IS A LOUDER VERDICT THAN ONE THAT FAILS A CHECK. An
    unclassified death is reported as its own kind, distinct from a failure, and it never passes as
    a plain red whose cause is left to the reader.
  VERIFIABLE: the `voice` run's own hit/miss counters against the COMPLETE cache; and Vitest over
  the verdict layer — a suite that completes zero checks produces the unclassified verdict with its
  own text, while a suite that fails one check keeps the ordinary failure verdict.
  Criticality: medium-high — it cost three suites their meaning and one of them reported nothing at
  all, which is the worst thing a verification lane can do.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U27): Verify complete-cache operation and classify CDN failures consistently across Kokoro-dependent suites.
  Merged from point 1203 (verbatim):
    - [ ] 1203. The voice suite reds on a network hiccup at huggingface.co.
      PROBLEM, measured 23.09.2026 on feat/1174 e5b3b6407, webgl/voice: `TTS assets recorded into
      the local cache` (scripts/verify/voice.mjs) failed with 12 assets served and one
      `fetchErrors` entry — `voices/bm_george.bin` from huggingface.co, "fetch failed". The check
      treats any fetch error as a product red, so an external network transient blocks the render
      gate until someone charges it by hand.
      FINAL STATE: a fetch error that is a network failure of the external model host (no HTTP
      status) is reported as an ENVIRONMENT transient — the check fails soft with that label and the
      run is not counted as a product red — while an HTTP error status or zero assets recorded stays
      a hard red. CLAUDE.md §7.2 ("fail soft for environment/staging transients") is the rule.
      Criticality: low — no player impact; it unblocks the gate from outside noise.
      Test: `npm test -- voice` on WebGL 2 with the host reachable (green) and with a blocked host
      route for one voice file (soft, labelled); a Vitest case if the classification is a pure helper.
      Refs: scripts/verify/voice.mjs, scripts/render-verify-charges.mjs.
      Bundle: Testinfrastruktur

- [ ] 1382. The WebGPU polish-villagers suite finishes inside its wall timeout.
  Queue position: front of Testinfrastruktur — the covering run of point 1380 is owed on both backends.
  Source: findings carrier 19.10.2026 04:01 (covering run after point 1380). main dd8bde59c,
  `VERIFY_GL=webgpu` full polish-villagers: KILLED after the 45-min wall timeout with 51 frames
  written (23 expected floor), last sign of life 16 s-3 min before the kill, so slow rather than
  hung. Log local/verify-logs/2026-10-19T03-15-30-181-polish-villagers.log. Section figure-micro
  was green on both backends at 949aa441a; the WebGL 2 covering run is still owed. Sibling of 1223
  (same symptom on `polish`).
  Final state: measured whether 1380's added sections pushed the suite past
  VERIFY_SUITE_TIMEOUT_MS; the suite is split or given a measured, justified timeout; the covering
  pass then runs on both backends.
  Verifiable: `VERIFY_GL=webgpu npm test -- polish-villagers` ends with its PASS/FAIL line inside
  the timeout; the WebGL 2 pass likewise.
  Bundle: Testinfrastruktur.
  Criticality: high — the villager picture suite yields no full WebGPU evidence.
  Recurred 19.10.2026 on BOTH backends at feat/1343 (WebGPU 3f4d620d9, log local/verify-logs/2026-10-19T09-37-31-282-polish-children-polish-villagers.log; WebGL 2 e5fbb1179, log local/verify-logs/2026-10-19T11-17-49-518-polish-children-polish-villagers.log): KILLED at 45 min each, so the fix covers both backends.
  Also owed once green (findings carrier 19.10.2026): the full `polish-villagers` covering run for landed point 1387, which was checked only with `--section villager-canoe` on both backends; its 19:20 run was aborted at the context watermark.
  Also (26.10.2026, feat/1415 d3201e61c): two WebGPU reds appear only in the long full run — "figure micro-structure: walk frame B shows the same walker at the opposite stride phase" (walker moved out of frame B; log local/verify-logs/2026-10-26T06-39-00-663) and "and he is still under it at the shutter" (adult-errands, the 05:21 run that crashed) — green on the merge-base and in three `--section=figure-micro` runs; measure whether full-run load causes them and split them off if not.

- [ ] 1525. The full polish-settlement suite hangs on WebGPU
  Measured 15.11.2026: `VERIFY_GL=webgpu node scripts/verify/run-all.mjs polish-settlement` on main 7e60e49 (21:31-22:16) was killed by the 45-min wall timeout; it was started bare, so the hanging section is unknown. The preceding WebGL 2 run on feat/358 da7219770 lost its device (0 draw calls in 8 frames). Points 358 and 359 therefore landed on section runs only (359: `--section=kraal-cattle` green on both backends at fecd77446); the render-verify guard has no covering full run since.
  Player impact: none directly; it blocks the covering settlement check for every village render change.
  Final state: the hanging section is named from a logged run (`npm test -- polish-settlement`, with progress) and fixed or charged; a full polish-settlement run completes on WebGPU and on WebGL 2.
  Test: one full polish-settlement run per backend, completed within the suite timeout, with its frames inspected.
  Source: finding of the 358 session, 15.11.2026 21:16; restated at the 359 landing.
  Measured 16.11.2026 on feat/384 9e30eb37d (WebGPU, logged): one run KILLED at 45m07s with 35 frames while still writing (kraal-cattle: 359-zulu-kraal-1890 at 21:06, -1893 at 21:16); the re-run with VERIFY_SUITE_TIMEOUT_MS=7200000 wrote its last frame 356-inhabitant-glance at 21:43 and then nothing for 35 min with a 4 GB Chrome renderer — the hang sits at the start of `fire-smoke` (after `inhabitants-glance`); killed by hand. Logs local/verify-logs/2026-11-16T19-31-52-913- and 2026-11-16T20-18-07-151-polish-settlement.log.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U52): Diagnose the full WebGPU settlement-suite hang after inhabitants-glance with one instrumented run.
  Merged from point 1533 (verbatim):
    - [ ] 1533. The full polish-settlement pass hangs on WebGPU after its inhabitants section
      Measured 17.11.2026 on main 579e7c4e6, WebGPU, no other local job: `VERIFY_GL=webgpu node scripts/verify/run-all.mjs polish-settlement` wrote its frames up to 356-inhabitant-glance (00:25), then wrote nothing for 20 min and was KILLED at the 45 min wall timeout. The three sections after it pass alone on the same SHA and backend: fire-smoke 1m 28s, walker-dust 2m 19s, kraal-cattle 3m 05s (local/verify-logs/2026-11-16T23-45-35-035-polish-settlement.log and its two successors).
      Player impact: none directly; the settlement render changes of 384 (and every later settlement point) cannot get a covering both-backend run, so the render-verify guard stays red.
      Final state: the cause of the stall inside the long pass is named (state carried from an earlier section, a wait that never resolves, GPU resource exhaustion, ...) and fixed, or the suite is split so each part finishes inside its timeout; a full polish-settlement pass completes on WebGPU and WebGL 2.
      Test: the full polish-settlement pass green on both backends; if a wait is the cause, a bounded wait that fails loud instead of hanging.
      Source: finding of the 1529 session, 17.11.2026 00:53.
      Bundle: Testinfrastruktur.

- [ ] 1222. The WebGPU world suite no longer aborts on a click the dialog backdrop intercepts.
  PROBLEM, measured 27.09.2026 in the closing LARGE on main 4f6c83e (WebGPU pass, log
  `local/verify-logs/2026-09-26T20-55-22-675-large.log`): world ends 7 pass, 0 fail, exit 1 — a
  Playwright TimeoutError after 32 click retries because `<div class="dialog-backdrop">` intercepts
  pointer events. No open point carries this red.
  FINAL STATE: the cause is found (a dialog the suite does not close, or one a player cannot close)
  and fixed; world exits 0 on WebGPU and WebGL 2.
  Criticality: medium — the suite's exit hides every later world check on WebGPU.
  Test: world suite green on both backends.
  Refs: scripts/verify/world.mjs, the dialog backdrop component.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U42): Verify the WebGPU world suite can click the rock relief without interception by the dialog backdrop.
  Merged from point 1296 (verbatim):
    - [ ] 1296. The full world suite crashes on WebGPU at the rock-relief click behind an open dialog
      Measured 05.10.2026, 08:40-08:45, on main 69221cd36: `VERIFY_GL=webgpu` world (full suite) exits 1 twice in a row with
      "7 pass, 0 fail" and an uncaught TimeoutError — `page.locator('[data-form="rock-relief"]').click()`
      (`scripts/verify/world.mjs` ~412) retries 30× because `<div class="dialog-backdrop">` intercepts pointer events; last
      frame written 19-worldmodel-communication-erratic. The same suite ran green on WebGL 2 in between. Log:
      `local/verify-logs/2026-10-05T06-44-13-220-world.log`.
      Done when: the dialog whose backdrop covers the click is identified (measured, not assumed), and either the staging
      closes it before the act or a product defect that opens it there is fixed; the full world suite is green on both
      backends with no check weakened.
      Bundle: Testinfrastruktur.
      Criticality: medium — the world suite cannot cover a render change on WebGPU until it is fixed.

- [ ] 514. The compatibility lane has two reds the WebGL lane does not (measured
  05.08.2026 on `main`, both lanes run minutes apart on the same machine, right
  after the lane moved onto the card in point 505). `enrichments` on the WebGPU
  compatibility lane died twice for different reasons — run 1 after 157 green
  checks with `page.evaluate: TypeError: Cannot read properties of undefined
  (reading 'herdsRef')`, i.e. `window.__wildlife` was gone at the moment of
  access; run 2 with `frame 72-water-victoria-falls — its subject is not in the
  rendered picture`. The SAME suite on WebGL 2, twice, showed neither: 244 pass
  and only the measures-nothing dressing flake point 200 already lists. The lane
  is now the project's second evidence lane, so its own faults have to be
  separated from the product's.
  FINAL STATE:
  1. The herdsRef red is CLASSIFIED, on a quiet machine, as either a lane fault or
     a product defect — the suspicion is recorded so nobody re-derives it: the
     dev hook is deleted on unmount and the compat lane builds the scene on a
     different schedule, so the access may fall into a window the suite does not
     wait through.
  2. What turns out to be the suite's own timing is fixed at the READINESS, not
     with a longer wait: the access waits for the hook the same way the boot
     sequence does.
  3. What turns out to be a product difference between the feature levels is
     stated in `docs/host-environment.md`, so a reader knows which lane can carry
     which verdict.
  4. Nothing here weakens the shutter: a frame whose subject is not in the picture
     stays a failure — the point fixes the cause, never the assertion.
  5. `settings` belongs to the same classification (measured 06.08.2026, twice):
     on the compatibility lane every check that switches TRAA OFF fails, because
     the MSAA path it falls back to cannot exist there — `RGBA16Float does not
     support multisampling` arrives as an uncaptured GPUValidationError and the
     scene then renders black (mean 2.2). WebGL 2 passes the same suite 52/0
     minutes apart. If that is structural, the host-environment section says so
     and the lane's verdict for MSAA checks is recorded as unavailable rather
     than red.
  6. IT IS NO LONGER ONE SUITE'S PROBLEM (09.08.2026, two delegated agents
     independently, on different branches and on the merge-base): the same
     `RGBA16Float does not support multisampling` and the same black frames now
     stand between every RENDER point and its merge, because CLAUDE.md §6 demands
     the picture proof on BOTH backends where they can differ. `baseline-classify`
     labels 16 of 17 `settings` failures pre-existing, WebGL 2 passes the same tree
     59/1 with no console error — so the product is not what is red, the lane is.
     Until this point closes, a render package can be verified on WebGL 2 and its
     WebGPU half is OWED, and that owing is stated at the merge rather than passed
     over in silence. This is what raises the point's urgency; it changes nothing
     about what it must deliver.
  7. A SECOND, CHEAPER DEFECT OF THE SAME FAMILY, found while chasing the first:
     `bootGame` in `scripts/verify/_boot.mjs` calls `webglLaunchOptions` WITHOUT the
     environment, so the Gallium pin never lands and any probe built on that boot
     renders a BLACK canvas while the real suites render the game. It cost one agent
     two probe runs and it is exactly the shape that gets misread as a product
     defect. Fixed here, with a pure test that the boot's launch options carry the
     pin.
  NARROWED 20.08.2026: the SECOND red, `frame 72-water-victoria-falls — its subject
  is not in the rendered picture`, leaves this point and is CHARGED to point 521,
  which carries the same frame id and, unlike this point, a MEASURED cause for it:
  `debugJumpTo` sets the position instantly while the travel camera springs, and the
  shutter then fires after a fixed 1500 ms. Struck with it is this point's guess that
  the falls frame sits differently because the compatibility lane forces MSAA off —
  that guess was never measured, and a measured cause outranks it. Nothing else moves:
  the herdsRef red, the `settings`/MSAA classification of items 5 and 6 and the
  `bootGame` pin of item 7 all stay here.
  THE LANE IS HARDWARE-BACKED AND RUNS AT COMPATIBILITY LEVEL, measured 20.08.2026 at
  `622f5113` with `node scripts/verify/backend-lane-check.mjs` (carried from the 10.08.2026
  four-eyes work-order analysis, which asked for exactly this measurement): both lanes draw
  the game through `ANGLE (Microsoft, D3D12 (NVIDIA GeForce RTX 4070 Ti))`, and the WebGPU
  chain reports `level=compatibility`. That is the answer item 5 was waiting for — the
  missing multisampling is the compatibility branch three.js takes, not a slow or software
  device — so it IS structural, and the consequence is bigger than one suite's verdict: this
  lane is coverage of the WebGPU code path and NOT of the core path a player with a full
  WebGPU device gets. The host-environment section says it in those terms, so a reader knows
  which verdict the lane can carry.
  VERIFIABLE: `enrichments` and `settings` run green twice in a row on the
  compatibility lane on a quiet machine, or the host-environment section names the
  difference that makes it structurally impossible there. Plus: a probe built on
  `bootGame` renders the scene, not a black canvas.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U6): Investigate Victoria Falls and other unsettled landmark jumps together, with separate cases for compatibility-lane wildlife readiness and MSAA console errors.
  Merged from point 627 (verbatim):
    - [ ] 627. The Victoria Falls frame photographs somewhere else (measured 11.08.2026 on
      `main` at 3f639f0d, after the point-585 landing; bundle Testinfrastruktur). `world`
      reds on ONE of its seven landmark frames: `15-worldmodel-victoria-falls — its subject is
      not in the rendered picture: off the left and bottom edge of the frame`. It survived the
      suite's own retry, and it is WEBGPU-ONLY: the same suite on WebGL 2, in the same sitting,
      writes all seven frames green — which is why the charge that accounts for it is scoped to
      that lane and a WebGL 2 red stays a real red. On the 585 branch the WebGPU run had passed
      minutes earlier, so it is either a genuine regression of the jump or a rotating timing
      failure, and which of the two is exactly what this point must settle. The six
      other landmarks (Khartoum, Lake Victoria, Kilimanjaro, the Congo mouth, Cape Town, Lake
      Chad) pass in the same run, so it is not the shutter and not the projection: those refuse
      correctly, which is why this was caught at all.
      MEASURED AGAIN 26.08.2026 on `main` at f178ea6d, and it decides the question above: the
      SAME failure, word for word — "its subject is not in the rendered picture: off the left and
      bottom edge of the frame" — now reds on `11-worldmodel-khartoum-confluence` instead, twice
      including the suite's own retry, in two separate sittings, the second on a quiet machine.
      The other six landmarks pass, and `world` on WebGL 2 writes all seven green in the same
      sitting. Khartoum was one of the six that PASSED on 11.08., so this is not a placement
      change at one site: the signature ROTATES between landmarks, which is the second of the two
      causes this point had to choose between. It is therefore an unsettled jump, and the fix is
      the one point 514 already states for its own instance — the wait after a jump POLLS the
      camera having arrived rather than counting milliseconds. Both frames are charged to this
      point in `scripts/render-verify-charges.mjs`, each scoped to `world`/WebGPU.
      MEASURED A THIRD TIME 13.09.2026, on main at 49cef70ee645, and this round carries the
      DETAIL the earlier records lack. Two `baseline-classify.mjs world` runs on a quiet machine
      (load 0.35 over sixteen cores) both red on `11-worldmodel-khartoum-confluence` with the same
      wording, while the other six landmarks pass in both — the rotation stands, and point 995,
      which owns making these entries narrowable at all, now has a recorded measurement to narrow
      this one by.
      AND THE CHARGE DID NOT REACH THE RED, which is a second thing this point has to carry. The
      WebGPU world run of 13.09. reported both this frame and the talus pair as UNACCOUNTED, and
      the reason is structural rather than a mis-filing: the entry is scoped to the compatibility
      feature level, and a run that records no level — or records `core` — matches no level-scoped
      charge. Measured against the shipped ledger that day: `chargeFor` on this red answers point
      627 at `compatibility` and NOTHING at `core` or at no level at all. So a known, owned,
      reproducible red reads as unowned whenever the world suite does not record the level it drew
      at, and `render-verify-guard` then blocks on a defect that is already filed. Whatever this
      point decides about the jump, the world run has to record its feature level, or this entry
      cannot account for the red it was written for.
      FINAL STATE: the cause is NAMED with evidence — the jump to (-17.9, 25.9) not settling
      before the shutter opens, a camera clamp at that latitude, or a real placement change —
      and fixed at that cause. If it is timing, the frame waits on the STATE the jump reaches,
      never on a wall-clock; a fixed sleep is not an answer here (CLAUDE.md §7.2). The charge
      entry in `scripts/render-verify-charges.mjs` that currently accounts for this red goes
      when the point is ticked.
      VERIFIABLE: `world` green on BOTH backends, three runs each, the falls frame written and
      showing the falls; and the deliberate regression (a jump that does not settle) must make
      the check red again.
      Criticality: medium — it blocks no player, but an unaccounted red on `main` blinds the
      render gate for every later change.
  Merged from point 926 (verbatim):
    - [ ] 926. The world suite's Victoria Falls frame misses its subject, and it has been red for
      a while. MEASURED 26.08.2026 on `main` (f14cf8e9) with
      `node scripts/verify/baseline-classify.mjs world --ref main`: the frame
      `15-worldmodel-victoria-falls` fails with "its subject is not in the rendered picture: off
      the left and bottom edge of the frame", red in BOTH baseline runs, and red again in the
      point-595 proof run on its merge candidate. It is NOT point 595's: the landmark loop and the
      check are byte-identical between `main` and that branch apart from the section wrapper's
      indentation, so 595 neither caused the red nor tightened the check — it is only the run that
      finally read it out loud.
      IT IS NOT THE VICTORIA FALLS — IT IS THE LANDMARK LOOP. Measured the same night on the
      WebGL 2 lane of the same tree: there Victoria Falls PASSES and
      `11-worldmodel-khartoum-confluence` fails instead, with the identical symptom "off the left
      and bottom edge of the frame". One frame out of the seven-landmark loop misses its subject on
      every run, and WHICH one it is moves between the lanes. So the camera aim for any single
      landmark is NOT the defect; the loop's staging is: `jump(lat, lon)` returns before the camera
      has settled where the shutter then judges it, and whichever landmark the shutter catches
      mid-flight is the one that reddens. A verdict reached by nudging one landmark's coordinates
      until its check goes green would only move the red to the next frame, and that is exactly the
      papering-over CLAUDE.md §7.2 forbids.
      FIRST JOB is therefore to make `jump` wait on the state the shutter reads — the same class as
      the point-489 blank picture and the point-375 shutter, one layer further out — rather than to
      re-aim a camera.
      THE FRAME IS ACCEPTANCE EVIDENCE for criterion 3 (world model) and 13 (real geodata), so a
      frame the shutter refuses is a missing proof, not a cosmetic blemish.
      VERIFIABLE: `npm test -- world` green whole-suite on WebGPU and WebGL 2 — all seven landmark
      frames present in `verification/` with their subjects visibly in the picture, on BOTH lanes
      and without a retry, since a red that moves between frames is precisely what a single green
      run cannot rule out.
      Criticality: medium — acceptance evidence is missing, but nothing in the game is broken by it.
      Bundle: Testinfrastruktur.
  Merged from point 1011 (verbatim):
    - [ ] 1011. The WebGPU compatibility lane throws five console errors in every run that no charge
      names (measured 29.08.2026 in the LARGE run on `feat/687-roam-bound-fixes`, WebGPU,
      recorded featureLevel=compatibility, twice in the same run).
      `scripts/verify/settings.mjs` records two console pseudo-checks that `scripts/render-verify-charges.mjs`
      does not match: `THREE.WebGPURenderer: Async render pipeline creation failed
      (renderPipeline_ShadowMaterial_1867 / _1868, renderPipeline_MeshStandardMaterial_25 / _1005,
      renderPipeline_MeshStandardNodeMaterial_999 / _1006, renderPipeline_RenderPipeline_9350):
      [Invalid TextureView] is invalid due to a previous error` and `Uncaptured WebGPU
      GPUValidationError: [Invalid CommandBuffer from CommandEncoder "renderContext_11/_14/_32/_42"]
      is invalid due to a previous error`.
      A CAUSE IS SUSPECTED AND NOT ESTABLISHED — and the difference is the whole of this point.
      Point 514 §5 describes a root that would explain these: on the compatibility lane the MSAA
      fallback cannot exist, `RGBA16Float does not support multisampling` arrives as an uncaptured
      GPUValidationError, and its own `why` already lists "the invalid msaa-texture/view/command-buffer
      and async-pipeline errors" as that cascade. But NOTHING IN THE RECORD TIES THESE TWO TEXTS TO
      THAT ROOT: a charge reads one red and never the run around it, so the connection is a reading,
      not a measurement. What IS measured is only this: two compatibility-level WebGPU runs of
      29.08.2026 emitted both texts, and 514's four `match` patterns cover only `RGBA16Float ... does not sup`, `[Invalid Texture "output-msaa"]`,
      `[Invalid Texture "normal-msaa"]` and `[Invalid TextureView] is invalid due to a previous error`.
      The two texts above begin differently, so the anchored patterns never reach them and the same
      measured lane fault blocks the gate through a third door.
      FINAL STATE: every console error of this cascade that the compatibility lane emits is either
      matched by a charge scoped exactly as its siblings are — `suite: 'settings'`, `backend: 'webgpu'`,
      `featureLevel: 'compatibility'`, `kind: 'console'` — or the lane records the MSAA family as
      UNAVAILABLE rather than red, which is the decision point 514 owes anyway. Scope stays narrow on
      purpose: on a CORE adapter, the one the player runs, each of these stays a real red.
      A CHARGE WAS WRITTEN FOR THIS AND WITHDRAWN, 30.08.2026 — read this before writing another.
      Two cross-vendor rounds (GPT-5.6 Sol, effort high) returned do-not-merge on every pattern tried,
      and the second one named why the family cannot be charged from the record as it stands:
      - The stored console NAME is normalised to 120 characters. For the longest object measured,
        `renderPipeline_MeshStandardNodeMaterial_1006`, the cut lands at `[Invalid Tex` — BEFORE the
        cascade's own marker, `is invalid due to a previous error`. So the name can carry the prefix
        and the downstream object's first letters, and nothing that establishes the root.
      - The untruncated DETAIL does carry the whole sentence, but these seven texts share ONE derived
        key while naming SEVEN different pipeline objects, so the recorder marks the detail VARIED and
        refuses any `detailMatch` against it. That safeguard is working, not failing.
      Every pattern that still matched the measured reds therefore also matched an unrelated pipeline
      or command-buffer failure on the same lane — which is the one property a charge must never have.
      FILING THIS POINT IS THE DISPOSITION; an over-broad charge would not be one. The reds stay REAL
      REDS and the render gate stays blocked on them until this point or point 990 lands, and 990 is
      the one that would make a charge writable at all: it owns letting an entry declare the ROOT its
      downstream sentence depends on. This point should be worked AFTER 990 for that reason.
      VERIFIABLE: the `settings` suite's recorded console reds on a compatibility-level WebGPU run are
      all accounted for by `node scripts/render-verify-guard.mjs --status`; and a Vitest case in
      `render-verify-core.test.mjs` that whatever mechanism closes them matches the measured text and
      does NOT match the same wording without the cascade's signature.
      Criticality: medium — it loses nothing and the cause is known, but a red nobody owns teaches the
      reader to skip the whole report, which is the habit every charge in that table exists to prevent.
      Bundle: Session- & Repo-Hygiene.
  Merged from point 1224 (verbatim):
    - [ ] 1224. The Victoria Falls enrichment frame shows its subject on WebGPU.
      PROBLEM, measured 27.09.2026 in the closing LARGE on main 4f6c83e (WebGPU pass): enrichments
      45 pass, 1 fail — frame `72-water-victoria-falls`: its subject is not in the rendered picture
      (off the left and bottom edge of the frame). No open point carries this red.
      FINAL STATE: the frame's camera frames the falls on both backends, or the subject declaration is
      corrected to what a player sees there.
      Criticality: medium — a water-realism evidence frame (§7.1 pt 21) is missing its subject.
      Test: enrichments green on both backends; picture check of the frame.
      Refs: scripts/verify/enrichments.mjs, the Victoria Falls water scene.
      Bundle: Testinfrastruktur.

- [ ] 1012. The measurement runs demand GPU timestamps from an adapter that has none (measured
  29.08.2026 in the LARGE run on `feat/687-roam-bound-fixes`, WebGPU, recorded
  featureLevel=compatibility, twice in the same run).
  Two checks of `scripts/verify/benchmark.mjs` fail: `WebGPU: real GPU timestamps were measured
  for every row - 0/33 rows, reason "adapter without the timestamp-query feature"` and `WebGPU:
  real GPU timestamps were measured for the low-preset rows too - 0/3 low rows with gpu`. The red
  text states its own cause: the adapter does not expose `timestamp-query`, so no run on this lane
  can ever turn these two green. Point 1009 already records that "the two WebGPU timestamp rows
  fail on the baseline in the same run and belong to the same lane", but 1009's subject is the
  benchmark BORROWING the world and not giving it back - its final state and its verifiable list
  name only the five restored settings and `Math.random`, so the timestamp pair rides along in its
  prose without an owner that can close it.
  FINAL STATE: a capability the host does not have is reported as UNAVAILABLE, not as a failure.
  The benchmark asks the adapter for `timestamp-query` before it asserts on timestamps; where the
  feature is absent the two checks record the absence by name and the run stays green on that
  count. On an adapter that DOES expose the feature a missing timestamp stays a real red - the
  point removes a false verdict, never the assertion.
  VERIFIABLE: the two named checks report UNAVAILABLE with the adapter's feature list on the
  measured compatibility lane and the `benchmark` suite no longer reds on them; a Vitest case that
  an adapter reporting `timestamp-query` still fails the checks when rows carry no GPU time, so the
  assertion survives where it can be asked.
  Criticality: low - it costs no code and no data, but it is a check that cannot pass on the lane
  it runs on, which is a red trained to be ignored.
  Bundle: Session- & Repo-Hygiene.

- [ ] 200. Verify-script robustness pass — fix the 26 wall-clock/radius
  findings in the test scripts (Pillar-2 group E; exact list in the 184 log:
  20 in enrichments, plus polish 270, settings 183/277, flow 242, voice 56,
  touch 75). Two patterns, both established: (1) render-loop behaviours polled
  on the SIM clock (__pollSim/__sleepSim/simTime) or on the check's OWN
  condition — never a fixed wall wait (the point-177 class; the elephant-roam
  and lion-feed flakes were exactly this); (2) "in view / beyond the ring"
  judged by __camera.onScreen/ndc projection — never an assumed radius (the
  point-172 class), with checks that TEST a radius-feature keeping the radius
  but saying so. Work file-by-file, run each touched suite after its change
  (both backends for the WebGPU-lane suites; touch/voice webgl-only), and
  fold the result into the final-closing 3× flake-free gate — this point IS
  the systematic version of the one-off de-flakes done so far (some findings
  may already be partly fixed, e.g. settings 277: verify against HEAD first).
  NARROWED 20.08.2026: the systematic SWEEP is no longer this point's job. The inventory of the
  26 sites and both patterns moved to point 642, which owns the sweep, the state-versus-timing
  classification and the gate that keeps the pattern out, and which is the later user instruction
  on exactly this subject; two points demanding one sweep is how it gets done twice or not at all.
  Struck here is the headline mandate "fix the 26 findings". What STAYS is everything this point
  measured that 642 does not carry: the rotating single failure of `enrichments` with its named
  sites and their causes, the DECISION between root-causing the four staging settles and charging
  them in the ledger, the dead ends recorded below so they are not repeated, the tripwire's
  one-frame tolerance, and the owed quiet-machine reading of the dressing streamer.
  PROGRESS 21.07.2026: converted the six named non-enrichments waits (commit
  7ed3c56) + six enrichments family/predator/scavenge/rescue STAGING settles to
  __sleepSim (5127afa, af4533f) — all touched suites green.
  MEASURED 09.08.2026 (closing point 566, WebGL 2): the residue is a ROTATING
  SINGLE failure, and it is what makes the suite unable to produce a clean run on
  demand. Six runs of `enrichments` on byte-identical product code (`src/` did not
  change) gave one fully green 251/251 and five runs of 249–250 pass with 1–2 red
  — never the same check twice: "prey squeezed against a bank flees ALONG it"
  (pt. 201; the failing sample ended `onWater:true`, path 8.2 / net 6.2, against
  11.3 / 11.3 when it passes), "holding Ctrl names the animals in view" (pt. 342;
  `0 animals of 1 labels`), "a calf out of reach past the reunion window is handed
  to the adoption" (pt. 341; `separated:false`) and "a predator staged during the
  window still makes the calf RUN" (pt. 369; `fleeBefore 5 == fleeAfter 5`). The
  runner's own classifier called both double-reds a LOAD/FLAKE signature, and a
  baseline run of the CURRENT checks against the pre-566 tree reproduced the same
  instability — so these are the suite's own staging, not a product defect and not
  the sectioning. Each is a STAGING settle of exactly the two patterns above; fixing
  them is what makes a green run repeatable rather than lucky.
  AND THEY ARE NAMED BUT NOT CHARGED (found 09.08.2026 while preparing point 309).
  The measurement above pins each rotating red to an OPEN point (201, 342, 341, 369),
  but `scripts/render-verify-charges.mjs` holds exactly ONE entry (point 506, polish,
  goat walker) and none of these four. `render-verify-core`'s `runVerdict` counts a
  run as covering only when EVERY red is charged to an open point, so an `enrichments`
  run comes back UNACCOUNTED even though its reds are measured, owned and understood.
  The cost is exact: point 309's one remaining gate is a green LARGE run, and that gate
  cannot be reached by waiting for a quiet machine — the run would have to come up clean
  on the one-in-six chance the measurement recorded.
  DECIDE, DO NOT DRIFT: either these four staging settles are fixed here (the point's
  own job, and the honest fix), or the four reds are CHARGED to their points in the
  ledger the mechanism provides for exactly this case. Charging is legitimate — it is
  what the ledger is for — but it silences the checks, so it is a deliberate decision
  written down with its reason, never a quiet workaround. Whichever is chosen, 309 stops
  waiting on a green that cannot arrive.
  PROGRESS 21.07.2026 (evening): three more increments, each validated green +
  pushed — (1) FAIL-SOFT against a whole-run ABORT (7360b62): a rare mid-check
  scene remount briefly nulls window.__wildlife; a non-optional herdsRef access
  threw an UNCAUGHT error that killed the entire run and DEFEATED the auto-retry
  (a crash on attempt 1 + any rotating flake on attempt 2 = double failure). The
  collision-drive loops now optional-chain the hook and __pollSim wraps its
  doneFn in try/catch — a crash becomes at worst one recoverable check miss. This
  was the key structural win: the suite now reaches green via retry-cushioning as
  designed. (2) Canoe/swim staging settles -> condition polls (same commit).
  (3) The collision drive-in/escape loops bound by SIM time with a wall cap
  (79ff2cb) — a wall-timed window ran too few frames under load (escaped 0 vs
  5.3). NEXT / NOT YET DONE (a flood-convergence batch was tried and REVERTED
  unvalidated — do it right): replace the long weather blend waits
  (waitForTimeout 4000-4500, "blends at 0.02/frame": Nile flood ~5047, Okavango
  ~5090, harmattan ~5119) with a convergence poll — BUT settle on the value the
  CHECK ACTUALLY READS, not just the blend driver: the harmattan check reads
  __climate.fog().far, which LAGS __climate.dust() by its own fog blend, so
  settling on dust() returned before fogFar closed and the Jan<Aug assertion
  failed (161 vs 153). Settle on fogFar (and for the Nile settle on surfaceAt,
  for the Okavango on deltaWaterScale — whatever the check compares), or poll
  until ALL read values are stable. Speeds up every run ~15-20 s AND de-flakes.
  FLAKE SITES OBSERVED IN THE 25.07 CLOSING RUNS (three LARGE runs, quiet machine — each
  red was a DIFFERENT check, which is the signature of rotating flakiness rather than a
  regression): flow fails its FIRST navigation on a cold dev server in every one of the
  three runs (0 pass / exit 1, the networkidle wait) and passes on retry — the most
  reproducible site and the best next fix; collision once (19/20); enrichments twice, at
  DIFFERENT checks — the point-267 blood-stain-on-a-slope check (holeFraction 0 but the
  blob/soak counts short) and the point-278 dressing-growth check reporting samples
  [0,0,0,0,0], i.e. a measurement that collected NOTHING rather than a real growth
  reading (the same class as points 292/334/304 — the check, not the product). Fix these
  four first: they are what stands between the suite and the flake-free closing gate.
  REMAINING drama flakes still rotating (cushioned by the retry, to root-cause
  for the closing's strict 3x gate): point-102 vicinity count, plover 145b,
  calf-play, parent-guards-calf, the crocodile-spawn cluster. NEW SITES seen in
  the 25.07 quiet-machine LARGE (point-309 re-validation): flow's FIRST
  navigation `networkidle` wait times out on a cold dev server (failed twice in
  the LARGE, then 31/31 green on an isolated retry — wait for the app's own
  ready signal instead of networkidle); rotating one-off reds in enrichments:
  the crocodile eye-knobs check (274), the STAGED parent-sacrifice calfFreed
  flag, and the 121f drawn-predator (each red exactly once across two tries).
  PROGRESS 22.07: the lone-scavenger-185 landing is now DETERMINISTIC (commit
  f76dc3d) — before polling, remove other carcasses from its target pool + shove
  nearby live animals clear + commit the bird to the injected carcass. CLOSING
  NOTES for the others (do NOT repeat these dead ends): (a) the vicinity-102
  budget must NOT simply be widened — MORE sim time lets the seeded grazers
  WANDER out of the leave-point radius (the code comment says exactly this), so a
  bigger budget is counterproductive; fix by counting from the settlement ANCHOR
  (where the seeder guarantees the min) or by pinning the count to the immediate
  post-leave moment. (b) calf-play (samples:0): a calf gambols only ~25% duty
  (GAMBOL 4s/16s) AND canPlay needs no active lion + calf near its parent (not
  play-locked) + a CALF_HUNT_SPECIES; force a young calf beside its parent with
  playLock cleared so it stays play-eligible through the poll. (c) plover-145b
  (dead:true): the bird dies before its broken-wing act — keep it alive / force
  its lure state. TRIPWIRE-TRANSIENT
  ROBUSTNESS (for the closing's 3× flake-free): the point-203A anchoring tripwire
  intermittently fires ONE console-error per several enrichments runs on a rare
  1-frame anchoring transient at a state transition — observed a floating
  wildebeest and a buried shore-seeded drinker at the waterline, different each
  run, none reproducible, imperceptible at 60 fps. The tripwire samples per
  frame, so it catches the single transition frame before the next frame
  corrects. FIX for the closing: make the tripwire tolerate a 1-frame transient
  — only console.error when the SAME animal violates on 2+ consecutive
  assert-visits (a per-animal strike counter), so a persistent float (a real
  bug) still fails loudly while a one-frame spawn/drink/shore-seed transition
  does not. Do this as part of the closing prep so the LARGE gate can reach 3×
  clean.
  OBSERVED 22.07 (a WebGL enrichments run during the 210b work): 207 pass, 2 fail,
  0 console-errors — both KNOWN rotating staging flakes, cushioned by the retry:
  (1) plover-145b again `dead:true` (the bird died before its broken-wing act —
  the documented cause above); (2) the point-129 witness "a tree contact blocks
  the entry but leaves N/S/W free" with `reached:false` (minDist 1.41, N/S/W all
  ~2.2-2.4 free) — a NEW entry for the rotating-flake list: the driven post-
  collision move did not COMPLETE in the frames allotted (the 200 SIM-clock class,
  not a real collision bug — the free directions are all open). ADD to the
  closing root-cause set: poll the point-129 driven move on the SIM clock / its
  own arrival condition rather than a fixed frame budget. The point-102 vicinity
  check (this session's anchor fix) PASSED first try, confirming that fix.
  OBSERVED 24.07 (a WebGL enrichments run under CPU overload during the 278
  verify): the point-121 check "a feed that ends without a kill leaves no remnant"
  failed `{deadBefore:4,deadAfter:5,calfAlive:true}` — a NEW rotating-flake entry.
  It counts GLOBAL dead animals over a 2.5-sim-second window during which OTHER
  dramas keep running, so any unrelated concurrent predation in that window fails
  it even though the STAGED feed left the calf alive and no remnant. Confirmed a
  load flake, not a real bug: the same check PASSED on a quiet-machine re-run
  (222 pass, 0 fail). ROOT-CAUSE FIX for the closing: scope the assertion to the
  staged feed — count only deaths of the feed's own actors (or freeze other hunts
  for the window), not the global dead-count, so a concurrent drama can't fail it.
  LESSON reinforced (memory `verify-suites-need-a-quiet-machine`): never run a
  verify suite while a worktree agent builds — evaluate a red only on a quiet box.
  OBSERVED 05.08.2026 (a WebGL enrichments run on the Linux container host, while
  closing point 489): first try 243 pass / 2 fail at the point-119 trampling and the
  point-128 scavenger-drama checks, green on retry (245/0) — neither in that diff's
  touch set, so a THIRD and FOURTH rotating site on this host. The same day, under
  load, the point-278 dressing-growth check read `{samples:[0,0,0,0,0]}` — the
  `__sleepSim(6)` settle elapsed with too few frames for the streamer to populate the
  desert anchor, so `liveInstances()` legitimately read 0; on a quiet machine the same
  check reads `{samples:[18,18,18,18,18]}` and passes. That is this point's pattern (1)
  exactly: a streaming behaviour measured against a settle rather than against its own
  condition. Fix it by polling until the anchor's instance count is non-zero, not by
  lengthening the settle.
  MEASURED AGAIN 17.08.2026 ON MAIN, and it is no longer only a branch's problem: the same
  check read `{samples:[0,0,0,0,0]}` TWICE in one enrichments run on a feature branch and
  then again on plain `main` in a section-only run — same numbers every time, no rotation.
  Two agents were building during all three, so the quiet-machine reading that would tell
  the known load flake apart from a DEAD streamer is still owed, and it is the deciding
  measurement: `{samples:[18,…]}` confirms the flake and the poll fix above, another
  `{samples:[0,…]}` on a quiet box means the desert anchor streams nothing at all any more,
  which is a player-visible regression of the §19.9 dressing and belongs in its own point
  rather than here. Take that reading before touching the check.
  THE ROTATING FAMILY HAS THREE NAMED MEMBERS, all still open (carried 20.08.2026 from the
  10.08.2026 four-eyes work-order analysis, which proposed folding them here): point 336
  (the crocodile staging family, four consecutive runs each failing a different check),
  point 568 (the polish water-sameness check, red then green at the identical commit and
  seed) and point 570 (the children-photographable check, red on `main` and green twice on
  the same change). 336 and 570 already name this point in their own text; 568 did not, and
  now does. They stay separate points because each has its own suspected cause, but they
  are ONE measurement: the quiet-machine repeat run this point owes is taken for all four
  at once rather than paid three more times.
  NARROWED 16.09.2026 (point 1137's covering both-backend LARGE, quiet machine, merge
  candidate 154b54c15, WebGL 2 lane): `flow` is now THE red that stops a both-backend
  LARGE dead. It failed BOTH attempts with `page.reload: Timeout 30000ms exceeded`
  waiting for `networkidle` (`scripts/verify/flow.mjs:118`, the reload AFTER
  `localStorage.clear()`), printed 0 pass / 0 fail and no named check, and the runner
  classed it UNCLASSIFIED — so the charge table cannot match it and the run closes "own
  or unresolved". Because lane 1 went red the run NEVER PROCEEDED to the WebGPU lane:
  while this stands, no single invocation can produce a both-backend picture, which is
  exactly what the release proof needs. That makes this the most valuable of the flake
  sites above, not merely the most reproducible.
  WHAT THIS RULES OUT: the cause documented in flow.mjs' own header comment — the Kokoro
  model download holding `networkidle` open — does NOT apply here. The TTS cache was
  COMPLETE in that worktree (`.cache/tts/.complete` present, 14 files), so
  `installTtsCache` ran strict and served from disk rather than reaching the CDN. The
  documented fix is already in place and the suite timed out anyway; look past it. The
  fix this point already names stands and is cause-independent: wait for the app's own
  ready signal instead of `networkidle`.
  OBSERVED 26.09.2026 (closing LARGE, WebGL 2, main 2a617300a): communication
  `continuous-route` "Three dig initiators lapsed without their invitation" (invitation emitted
  unheard) and the point-121 remnant check again (`deadAfter:2`, calf alive) — both green alone
  on a quiet machine at 487ad8d4f; charged here as rotating-flake entries.
   OBSERVED 18.11.2026 (full enrichments run, WebGPU, feat/336 5f15007e4, 31 min, log
   2026-11-18T02-22-27-712): 8 reds that are green in isolation — burning-grass flame/smoke
   luminance, calf-predation-drama living shield (2), elderly-natural-death giraffes out of
   frame, calf-crossing-flee arrival variant, bird-flight-escape (flamingo flight, take-off
   frame, peregrine). burning-grass and calf-predation-drama run before the only changed block,
   so not the crocodile rebuild. Suspect: state leaking between sections on the shared page, or
   run-time load (31 instead of 16 min).
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U2): Replace load-sensitive timing with checks of simulation or scene state. Preserve the dressing-growth assertion and run the affected sections.
  Merged from point 521 (verbatim):
    - [ ] 521. The enrichment suite aims by stopwatch and aborts before its own
      EVIDENCE (found 05.08.2026 while closing point 323). `scripts/verify/
      enrichments.mjs` jumps the traveller with `debugJumpTo` — which sets the
      POSITION instantly while the travel camera SPRINGS toward it — and then waits a
      fixed 1500 ms before shooting. Whether the camera has arrived is therefore a
      question of frame rate: on a loaded machine, or on the slower backend, it has
      not, and `72-water-victoria-falls` fails "subject not in the picture". The
      failure is not cosmetic — it ABORTS the run before frame 137, the picture the
      blood-stain criterion is judged by, so a green product looks red and its evidence
      never gets taken. Measured: four such aborts on WebGPU under load, 245/245 green
      on the same tree once the machine quietened.
      Measured a third time on the WebGPU COMPATIBILITY lane (05.08.2026, charged here
      from point 514 on 20.08.2026): the same `72-water-victoria-falls` frame missed its
      subject there while the WebGL 2 run of the same suite, minutes apart, did not.
      FINAL STATE: the wait after a jump POLLS the camera having arrived — the spring's
      own settle, read through the existing `window.__camera` projection the shutter
      already uses — instead of counting milliseconds, with a stated timeout that fails
      with the measured distance still to go. `scripts/verify/fixedWaits.test.mjs`
      already forbids fixed waits in the verify scripts; this one survives because it
      is written as a bare `waitForTimeout` the rule's pattern misses, so the rule is
      widened to catch it in the same pass.
      THE SAME CLASS IN `polish`, measured 06.08.2026 while closing point 480: the tag
      frame's standpoint took FOUR iterations to find (a tree and an empty paddock, two
      children behind an adult, a hut wall filling the screen), and a fresh run on the
      other backend still wrote a frame with the chase pair NOT in it while every tag
      check passed — so the aim is fragile in both suites, and a frame can miss its
      subject without anything failing. The frame that carries the criterion is
      additionally shot from beside a hut whose unlit side fills the picture's left
      quarter: legible, but the standpoint is chosen by luck rather than by a rule.
      The aim therefore belongs where the shutter can judge it — the subject
      declaration (§7.2, point 375) names the PAIR, and the shutter refuses the frame
      when it is not drawn, instead of the script hunting for a standpoint by hand.
      VERIFIABLE: pure Vitest that the fixed-wait rule flags this shape, and the
      enrichments suite green on BOTH backends on a machine that is deliberately busy;
      for the tag frame, a run whose standpoint misses the pair FAILS instead of
      writing the frame.
      FOLDED IN FROM POINT 572 (measure 11, "the capture is deterministic, or the attempt is
      abandoned"): the settled camera is this point's own subject, so the rest of that measure
      is delivered here rather than by a second owner of the capture path. Beyond the poll,
      the PRNG is seeded and the timestep fixed exactly as in the F8 benchmark, and
      `node scripts/picture-stability.mjs` is RE-MEASURED afterwards — point 375's shutter
      closed part of this and the stability has not been re-measured since. The extension
      carries its own ABORT criterion: if the noise floor does not fall below the smallest
      real defect (0.75 %), the investment is written off and recorded as such in
      `docs/picture-check-levers.md`, which is a result, not a failure. Nothing diff-based is
      enabled by this point itself.
  Merged from point 1102 (verbatim):
    - [ ] 1102. The drum picture is aimed by stopwatch and fires after the message has ended.
      MEASURED 11.09.2026 on a quiet machine, during point 1086's covering WebGL 2 picture run:
      `polish --section=chief-to-drummer` failed with "the drums were still speaking when the
      picture was taken — the message had already ended at the shutter", then passed on the
      retry. That pair is the signature this house already refuses to read as luck: a run that
      passes the second time is recorded SUSPECT and covers no backend, so one timing race costs
      a whole 56-minute pass. It is the first time this check has ever failed in the kept logs.
      IT IS THE SAME SHAPE AS POINT 521, MIRRORED. 521 shoots too EARLY — a fixed wait after a
      jump, and on a slow frame the camera has not arrived. This one shoots too LATE: the check
      wants the drums mid-message and the message is already over when the frame is taken. Both
      are a stopwatch standing in for a state nobody asked about.
      Final state:
      - The chief-to-drummer frame is taken when the drum message is PROVABLY still running —
        the suite waits on the speaking state the game already holds, not on a duration, and the
        check names that state in its failure text so the next reader is not guessing.
      - If the window is genuinely short, the suite says so where it matters: either it sizes its
        wait so both a fast and a slow frame land inside the message, or the check declares itself
        NON-PREDICTIVE for the narrow rung (`nonPredictive(...)`, point 1086), which the ladder
        then never credits.
      - No retry is used as the fix. The pass must be green on the FIRST attempt, because the
        second attempt is what makes the whole run suspect.
      Test. Vitest over the pure half: a window whose message has ended fails, one that is still
      running passes, and a declared non-predictive check never satisfies the ladder. Browser:
      `npm test -- polish --section=chief-to-drummer` green on the first attempt on both lanes.
      Refs: scripts/verify/polish.mjs (section `chief-to-drummer`), scripts/verify/sections.mjs,
      points 521, 640, 1086.
      Criticality: medium — it reddens no product code, but each occurrence burns a full covering
      pass and produces a SUSPECT record that covers no backend, which is how a finished point
      waits an extra hour.
      Bundle: Testinfrastruktur.
  Merged from point 1115 (verbatim):
    - [ ] 1115. Repair pre-existing enrichments check: the streamed dressing does not grow over
      a session at a fixed anchor (filed automatically by a LARGE run on 12.09.2026 under point
      1089's ownership rule; the user ordered these three reds filed at once on 10.09.2026).
      Streamed dressing stays bounded over a session at a fixed anchor as required by point 278.
      Diagnose and repair the recurring dressing-growth failure without weakening the
      bounded-growth check; add regression coverage. Prove enrichments --section=dressing-growth,
      then the full enrichments suite on the affected backend.
      Observed 10.09.2026: this red held point 1065 across 23 full LARGE runs without ever
      touching its change. This point owns it.
      Refs: scripts/verify/enrichments.mjs, point 1089, point 1065, point 278.
      Bundle: Testinfrastruktur.
  Merged from point 1469 (verbatim):
    - [ ] 1469. Load-sensitive waits in touch virtual-stick and the enrichments river-mouth hygiene step
      Source: findings carrier 30.10.2026 01:40/02:06. In the closing LARGE on a48606517
      (`local/verify-logs/2026-10-29T22-40-04-498-large.log`, WebGL 2, UNDER LOAD) touch "lifting the
      stick stops the walk — settled" was red and enrichments crashed at the river-mouth state-hygiene
      `page.waitForFunction` (scripts/verify/enrichments.mjs:1245, 30 s timeout). Both were green alone on a
      quiet machine 30.10.2026 03:05 (`local/verify-logs/2026-10-30T01-42-54-258-touch-enrichments.log`).
      Final state:
      - The touch settle wait (150 ms settle, then 200 ms drift < 0.1 m) cannot read a stalled frame as
        "settled" or a resumed one as drift; the river-mouth return wait waits on the jump completing
        with a cause-naming failure instead of a bare timeout.
      - Both suites are green in a whole LARGE on WebGL 2; the touch charge is struck.
      Tests: the existing Playwright checks.
      Bundle: Testinfrastruktur.
      Criticality: low - test-only; a false red costs a full LARGE.

- [ ] 523. The panorama leave-capture comes out empty, and two checks on `main`
  HAVE BEEN RED FOR IT (measured 05.08.2026 while closing point 480, on BOTH
  backends, and classified PRE-EXISTING on `main` by
  `node scripts/verify/baseline-classify.mjs polish --ref origin/main`). The two
  failing checks are `the leave capture bakes the surrounding terrain into the band
  (point 227)` and `the band is compass-true`. The numbers name the cause rather
  than a threshold: the leave-capture reads OPAQUE 0.000 with 0 px west and 0 px
  east — it captures NOTHING, so both checks judge an empty image and neither can
  pass. Whatever the band looks like in the game, its evidence has been absent long
  enough that a red on `main` stopped being noticed, which is exactly the state
  point 387 exists to end.
  THE TWO DIAGNOSED CAUSES ARE ON RECORD, one per failing check, and both were
  measured 3 of 3 runs on the slow container host during the point-499 triage
  (04.08.2026). FOR THE TERRAIN BAND: the capture fires as the travel scene
  MOUNTS, so no amount of waiting afterwards can change what it photographed,
  and `panoramaCaptureReady` gates on terrain chunks being COMMITTED rather
  than DRAWABLE — on the fast Windows host the two coincide, on this one they
  do not. The gate therefore has to hold until the surrounding terrain actually
  RENDERS, read from what the renderer draws and never from a chunk count or a
  wall-clock allowance; point 227's grey-horizon check stays and is not
  weakened; and a capture that would still be unready at its deadline says so
  instead of silently writing a black or terrainless band.
  FOR THE COMPASS PILLAR: the water fractions of the SAME capture became
  non-zero once the scene was built, so the capture happens and the DEV probe
  pillar is simply not in it. The recorded suspicion is that
  `hasPanoramaCapture` short-circuits the re-capture, so the check's
  `delete window.__placePanorama` clears the hook but not the cached image and
  the pillar is added to a capture that is never taken again. That suspicion is
  CONFIRMED OR REFUTED at the code before anything is changed — a fix built on
  the wrong cause is the more expensive mistake — and then either the probe
  reliably enters the capture it is set up for, or the orientation is measured
  another way that does not depend on injecting geometry into a cached capture,
  whichever is chosen written down with its reason.
  FINAL STATE: the leave-capture produces a non-empty image again — the cause is
  found and named (a capture taken before the panorama is drawn, a target that
  moved, or a capture path that silently yields a blank surface), not worked around
  by lowering the opacity floor. Both checks then judge a real picture and pass on
  both backends. If the capture legitimately cannot run headless on one backend,
  that is a recorded deferral naming the backend, never a quiet skip.
  VERIFIABLE: `polish` green on WebGL 2 and WebGPU on a quiet machine, with the
  leave-capture's opacity and its west/east pixel counts printed in the run so an
  empty capture can never again read as a threshold miss; plus a pure test that the
  check FAILS on an all-transparent capture instead of reporting a band verdict.
  Both checks pass three consecutive runs on the container host and the band is
  inspected as a PICTURE once, not only as a number; and the compass check FAILS
  when the panorama orientation is deliberately inverted — a check that cannot
  fail proves nothing.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U7): Exercise panorama capture, renderer ownership and Nile and compass pixel evidence through the same lifecycle.
  Merged from point 548 (verbatim):
    - [ ] 548. The panorama band's two review observations (second model, 07.08.2026; it
      judged BOTH as non-blocking and asked for them as their own point rather than as
      argument). (a) THE ONCE-PER-SESSION CAPTURE TARGETS DO NOT SURVIVE A RENDERER
      RECREATION. `src/scenes/travel/panoramaCapture.ts` holds `targets` module-global, and
      the band is GPU-initialised by one clearing pass on whichever renderer was live at the
      FIRST capture. `WebGLTextureUtils.copyTextureToTexture` destructures the destination's
      `textureGPU` with no lazy init, so a NEW renderer — a context loss, a canvas remount —
      would copy into an uninitialised texture and the empty band of point 545 returns
      SILENTLY, with every check green. Unreachable today (one renderer per app lifetime,
      context loss unhandled app-wide), which is why it is low: the capture is no worse off
      than the rest of the game. Remedy: re-run the band's init clear when the renderer
      identity changes, and pin the identity check in the pure layer.
      (b) THE ENTER-SIDE FIRST-CAPTURE STALL HAS NO BUDGET GATE. `withSynchronousPipelineCompile`
      costs a measured ~3.4 s in ONE frame for the first capture on the slow WebGL 2 lane
      (~0.2–0.4 s warm, none on WebGPU), and it lands on the APPROACH into a settlement —
      a path every player on the fallback backend takes. Point 96's fluidity check bounds
      the LEAVE only (`scripts/verify/polish.mjs`), and the capture fires outside its
      measured window, so nothing today would notice that cost growing. It is bounded,
      once per session and honestly documented — a hitch, not a hole — but this project
      enforces rather than remembers. Remedy: a measured budget on the enter transition
      the way `balance.startup.pictureFreezeBudgetMs` bounds the startup standstill,
      calibratable and debug-editable like its sibling.
      FINAL STATE: a renderer recreated mid-session gets a correctly initialised band rather
      than a silently empty one, and the enter-side capture stall is bounded by a check that
      fails when it grows.
      VERIFIABLE: a Vitest case for the renderer-identity re-init, and a browser check that
      measures the ENTER transition the way point 96 measures the leave.
      Criticality: low — neither is reachable or harmful today; both are the kind of thing
      that stays invisible until the day it is not.
  Merged from point 1502 (verbatim):
    - [ ] 1502. The Nile panorama water check sits on its own threshold
      Finding 11.11.2026 (render-verify-guard, covering polish-panorama run on main fe6570d, WebGPU): 'the Nile shows as a water signal in the band' failed with sectors 0.0010/0.0000/0.0002/0.0016 (total 0.0028 against the required > 0.003), while the `travel-panorama-capture` section alone passed it minutes later on the same tree. The capture's water fraction depends on the camera height over the bank dunes, so the check flips at its threshold; no open point owned it. Player impact: none measured, but the red blocks the covering run every render point owes.
      Final state: the check measures the Nile's presence with a margin the capture reliably clears (e.g. a capture aimed at the river or a threshold calibrated from recorded totals over repeated captures), and it still fails when the band shows no water at all (the 07.08.2026 all-zero signature).
      Test: `npm test -- polish-panorama --section=travel-panorama-capture` green on both backends across a throttle probe (`node scripts/throttle-probe.mjs polish-panorama --section=travel-panorama-capture --runs 8`).
      Bundle: Wetter & Wasser.

- [ ] 532. The collision suite counts a different number of checks every run
  (found 07.08.2026 while merging point 349). Three runs of `collision` against the
  SAME tree (`main` 72fe646a) reported 19, 24 and 25 checks: the 24-check run failed
  `PoC village: the teaching stone is in the layout — null` on both its try and its
  retry, the 19-check run never ran that check at all and went green, and WebGPU
  reported 25 green. So a green `collision` run does not prove the coverage the
  previous green run had, and a real teaching-stone defect disappears by itself on
  the next run. This is the class of the closed point 404 — a passing count over a
  set that silently shrank — one suite further on, and it defeats the flake policy
  too: "the same check failed twice" cannot be judged when the check is not always
  asked.
  FINAL STATE:
  1. The suite's check SET is deterministic: the same tree asks the same questions
     every run, on both backends. Whatever the suite currently picks procedurally —
     the evidence points at WHICH settlement it reaches for, and whether that one
     happens to carry a teaching stone — is chosen from a pinned seed or iterated in
     full, not sampled.
  2. A check that cannot run REPORTS that it did not run, as a named skip with its
     reason. A silently absent check is the defect here; a loud skip is not.
  3. The run's summary states the expected check count beside the actual one and
     FAILS when they differ, so a shrunken set is a red rather than a smaller green.
     Where the count is legitimately variable, the pinned expectation says so with
     its range and its reason.
  4. SETTLE THE TEACHING STONE FIRST, because the answer decides (1): is the stone
     optional in the PoC village by design, or was it missing when the 24-check run
     read `null`? If it is genuinely sometimes absent, the check states the
     precondition and skips loudly per (2); if it must always be there, the null is
     a product bug and is fixed here.
  VERIFIABLE: pure Vitest over the suite's check registry where the choice is
  derivable, plus three consecutive `collision` runs on a quiet machine — WebGL 2 and
  WebGPU — reporting the SAME check count, and a deliberately removed check turning
  the run red instead of shrinking it.

- [ ] 611. The fence test tolerates what it claims to forbid (four-eyes finding on point
  604, 10.08.2026). `src/scenes/place/layout.test.ts:664` asserts that no dwelling grows
  through a fence with `toBeGreaterThan(-0.5)`, while the worst real case — the tuareg
  camp's tent through its own windbreak — measures -0.463 m: 3.7 cm of headroom, no comment
  naming what is tolerated, and a test name that claims more than it enforces. The measured
  field (second model, 10.08.2026): tuareg -0.463, maasai +0.04, somali +0.06, pedi +0.12,
  zulu +0.17. They are open wedge corners rather than closed pockets — a player backs out
  the way he came — which is why 604 shipped without them, but a silent threshold is how
  the next real crossing arrives unnoticed.
  FINAL STATE: either the tuareg camp is seated so its tent clears its windbreak like every
  other plan, or the tolerated case is NAMED in the test — the specific plan, the measured
  value and why an open corner is acceptable — with the threshold set just past the named
  case rather than at a round number, so a NEW crossing fails even while the old one stands.
  The other four plans are asserted positive, not merely above -0.5.
  VERIFIABLE: Vitest — the named case passes, a deliberately worsened plan fails, and the
  four clear plans are held above zero.
  Criticality: low — nothing traps the player today, but the assertion is the one thing
  standing between a future crossing and the picture.

- [ ] 615. The not-run gate is disarmed by a comment, and the bootstrap skips its own
  LOCKFILE CHECK (four-eyes review of the landed point 573 by the second model,
  10.08.2026, verdict merge-with-fixes; both defects live-verified by the reviewer, not
  argued). Point 573 closed the false green where a spawn that never ran was read as
  "the linter rejected". Two holes remain in the mechanisms it delivered:
  1. `establishesRun` (`scripts/verify/spawnAssertion.mjs`) matches its RUN_ESTABLISHERS
     against the UNMASKED case text, while every other match in that module runs over
     `maskCode` output — the module's own rule that a string must never be mistaken for
     code. So a COMMENT naming the helper disarms the gate: a case that asserts a
     non-zero exit as a rejection, with `// TODO: route this through didRun once the
     helper lands` above it, yields zero findings. Two further spellings of the same
     defect also slip past: `expect(r.status !== 0).toBe(true)` (the boolean wrap) and
     `expect(r.status).toBe(1)` (the literal code).
     FINAL STATE: run-establishment is decided over MASKED text like every other match in
     the module, and the boolean-wrap and literal-non-zero spellings are recognised as
     the same assertion as `not.toBe(0)`. The alias and wrapper cases
     (`const { status: verdict } = spawnSync(…)`) stay outside the gate's reach and are
     NAMED as its documented limit rather than silently missed.
  2. `planBootstrap`'s `hasOwnDeps` short-circuit (`scripts/worktree-bootstrap-core.mjs`)
     returns "this checkout already has node_modules" BEFORE the lockfile hash is
     compared, so a worktree whose lockfile has since diverged — by its own change or by
     merging main's — keeps running its gates against the donor's dependency tree. That
     is precisely what the plan's own `lockDiffers` reason exists to prevent.
     FINAL STATE: the lockfile hash is compared whenever a linked or installed
     `node_modules` is already present, and a divergence installs for real instead of
     proceeding. A DANGLING link (the donor's tree deleted) is relinked or installed
     rather than throwing a bare EEXIST, and its message names the remedy.
  VERIFIABLE: pure Vitest — the comment-disarmed snippet above, the boolean wrap and the
  literal non-zero each produce a finding; a case that genuinely establishes the run
  produces none; and the plan for a present-but-diverged lockfile is "install", for a
  dangling link "relink or install", both with their reason. Plus the real proof for the
  bootstrap half: a worktree bootstrapped, its lockfile then changed, re-bootstrapped,
  and the resulting tree is the one its own lockfile describes.
  Criticality: medium — both halves restore a signal the fast layer is believed to give
  and does not, which is the same failure class point 573 was opened for.

- [ ] 1079. The only fix for a live vitest advisory is a semver-major jump, and the
  advisory blocks every push until someone decides. GHSA-82fw-gwwq-j7x9 (path traversal /
  arbitrary file read via the `@vitest/mocker` redirect) appeared on 08.09.2026 and made
  `audit-check` red mid-session, which is the pre-push gate: the board could not publish and
  the session boundary could not commit. It is recorded in the `ALLOW` map of
  `scripts/audit-check.mjs` with the measured justification — dev-only dependency, never in
  the shipped bundle, and the attack needs vitest BROWSER MODE while `vitest.config.ts` runs
  `environment: 'jsdom'` with no browser block and nothing imports `@vitest/mocker`. That
  acceptance buys time; it is not the answer. The answer is to decide the upgrade to vitest
  4.1.11 deliberately: read its migration notes, run the full unit layer (14949 tests) and the
  vitest type-check against it, and either land the jump or record why we stay on 3.2.7 and
  what would change that. Do NOT let the ALLOW entry quietly become permanent — it names an
  unfixed arbitrary-file-read in our own toolchain.
  Refs: scripts/audit-check.mjs (`ALLOW`), vitest.config.ts, package.json (`vitest`,
  `@vitest/coverage-v8`), scripts/verify/tiers.mjs (the unit tier), docs/backlog.md.
  Bundle: Testinfrastruktur.

- [ ] 1217. The gamepad and touch suites still call the Nubian chief out of his hut.
  PROBLEM, measured 26.09.2026 in the closing LARGE on main 5dff420 (WebGL 2 lane):
  gamepad `interact-chief` and touch `prompt-tap` red — the prompt shows, but
  `chiefOutside` stays false. Since 333c0c66d only Bambara's chief (DRUM_MESSAGE_VILLAGE)
  steps out (src/state/store.ts L798); the Nubian chief answers with the no-message toast.
  Both checks still enter `nubian-village` — a stale expectation, not a product defect.
  FINAL STATE: both checks enter the drum-message village (or assert the no-message toast
  in the Nubian one); gamepad and touch are green. Remove this point's charges from
  scripts/render-verify-charges.mjs when it lands.
  Criticality: low — test expectation; no player impact.
  Test: gamepad --section=interact-chief and touch --section=prompt-tap green.
  Refs: scripts/verify/gamepad.mjs, scripts/verify/touch.mjs, scripts/render-verify-charges.mjs.
  Bundle: Kommunikation.

- [ ] 1043. The speech-label check stands on one figure, and that figure is a coin toss.
  `polish --section=speech-hypothesis` picks a figure of the maasai village to speak over and
  proves the label sits ON it by ray-probing the rendered scene: the first surface along the
  sight line must be the figure itself, `0.85 <= hitDistance / targetDistance <= 1.15`. Ten
  named figures are offered to it, each at two stand-backs.
  MEASURED 02.09.2026, WebGL 2, on `feat/686-five-word-lexicon-game` and on the merge-base
  `1ae86eb2a` alike: the probe list is IDENTICAL run to run for the first five figures —
  `2.00@ground-disc, 2.00@ground-disc, 0.21@CylinderGeometry, 1.15@BoxGeometry, 1.58@ground-disc,
  1.58@ground-disc, 1.56@ground-disc, 1.58@ground-disc, 1.57@ground-disc, 1.58@ground-disc` — so
  five of the ten candidates NEVER qualify, deterministically, and the whole check hangs on
  figure #5, whose own probe reads `0.97@SphereGeometry` on a run that passes and
  `1.57@ground-disc` on one that does not. A ratio of 1.55-1.58 is the signature of a ray that
  sailed PAST the figure and hit the ground beyond it.
  WHAT IT COST: two SUSPECT records and one unaccounted red against the 686/687 merge candidate
  on 02.09.2026, none of them that candidate's. IT IS NOT THAT CANDIDATE'S: sampled the same day
  with `polish --section=speech-hypothesis` on WebGL 2, THREE of NINE section runs on the
  merge-base code went red on the first attempt (twice this check, once two console errors) and
  NONE of four did on the branch. The flake is pre-existing and belongs to no landing.
  A SECOND CHECK OF THE SAME SECTION, AND THE SAME FRAGILITY (measured 03.09.2026,
  06:09:56Z, webgl/polish in the LARGE run on `feat/1047-bank-game-readable`): `the
  speaking figure itself stands in the frame, under its note (point 485)` wants the body
  under its label in at least six of eight sampled frames and read `body at (651, 776),
  label bottom 700 — 3/8 frames`. The speaker WALKS through the sampling, so the check
  measures whether a walking figure stays in its note's column for eight shutters — the
  same staleness that makes the candidate probe a coin toss, one step further along.
  IT IS NOT THE BANK-GAME BRANCH'S. Sampled the same day with
  `throttle-probe polish --section=speech-hypothesis --no-throttle --runs 6` on a quiet
  host (load 0.6), on BOTH sides: six runs on `main` at 7913c60e9 and six on the branch
  at ec2ed0280 — TWELVE section runs, and this check went red in NONE of them. (One of
  the twelve reddened on the Vite optimize-dep 504 that point 939 owns, on the WebGL 2
  lane, where 939's ledger entry is scoped to WebGPU.) So the single occurrence is
  unreproduced on either side and says nothing about the change under it; it is charged
  to this point in `scripts/render-verify-charges.mjs`, scoped to a sample that fell
  SHORT of the bar — a run that measured nothing at all is a different red and stays
  real.
  WHAT POINT 1058 CHANGED UNDER THIS POINT (06.09.2026). The second check named above —
  `the speaking figure itself stands in the frame, under its note (point 485)` — is no
  longer this point's. It stopped being a flake on 04.09.2026, went red in five of six
  runs on a quiet host, was filed as 1058, and 1058 measured the cause from the frames:
  the note sat correctly over its speaker in EVERY sample, and the body walked out of the
  frame SIDEWAYS (bodyX 496, 360, 234, 123, 11, -70, -140, -208 of a 1440-wide viewport)
  because the block aimed its camera ONCE and then took eight shutters of a figure that
  the paired DIG summons sends off to its site in the same breath as its word. The shot
  now follows its subject before every sample, so this point's third final-state bullet —
  the chosen speaker judged where it IS — is already met for that check, and its charge in
  `scripts/render-verify-charges.mjs` is retired with 1058. What remains open here is the
  FIRST half: the candidate probe whose first five figures never qualify, and a check that
  rests on figure #5 alone.
  Final state:
  - WHY THE FIRST FIVE NEVER QUALIFY IS MEASURED, not guessed. The probe aims at
    `e[13] + max(0.4, scaleY)` above the figure's own origin and reads the group's scale; either
    that height misses those figures, or they carry no geometry `__placeRayHit` can see at all.
  - The check then rests on more than one candidate, or it says out loud that it rests on one
    and why that is the best the scene can offer.
  - AND THE CHOSEN SPEAKER IS JUDGED WHERE IT IS. Whatever the section asserts about the
    note over a figure holds for a figure that KEEPS WALKING while the samples are taken —
    either the sampling follows it, or the check says in its own text that it accepts a
    minority of frames and why.
  - The two console errors observed on one attempt of the same section are named, or shown not
    to exist.
  Test: the browser section stays the proof; the fast layer pins whatever selection rule
  replaces the current one.
  Criticality: medium — it blocks landings that have nothing to do with it, and a retry-green is
  SUSPECT, which covers no backend at all.
  Refs: scripts/verify/polish.mjs (section speech-hypothesis), src/scenes/place/PlaceScene.tsx
  Author lane: astra.
  Why the lane: the communication mechanic is authored by Astra (user 08.09.2026); the
  rendered picture, the browser suites and the landing stay in the main session.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U31): Investigate speech-label speaker selection and the river invitation's targetability together while keeping both original reproductions.
  Merged from point 1263 (verbatim):
    - [ ] 1263. The continuous route's river invitation never targets a speech label on WebGL 2
      Source: covering WebGL 2 pass of point 1262 (02.10.2026).
      THE RED. `VERIFY_GL=webgl npm test -- communication --section=continuous-route` on feat/1262 at
      7f3ad701a (main 543689b21 merged): steps 1-3 green, then `FAIL frame
      communication-webgl-1790917974739-04-river-invitation — its subject is not in the rendered
      picture: no element matches .speech-label.targeted` and `FAIL continuous route at 4-guesses:
      locator.waitFor: Timeout 30000ms exceeded` (log
      `local/verify-logs/2026-10-02T05-12-50-731-communication.log`). Machine quiet unverified. The
      same HEAD ran the section GREEN on WebGPU (log `…2026-10-02T04-58-15-452-…`).
      Final state:
      - The cause is named with its measurement (no RIVER speaker reaches the stand, or the label
        exists but is never targeted on WebGL 2?).
      - `communication --section=continuous-route` passes step 4 on WebGL 2 without a lengthened wait.
      Tests: Vitest for a logic cause; the existing Playwright step is the scene check.
      Bundle: Dorfleben.
      Criticality: medium — a WebGL-2-only red; it blocks the covering WebGL 2 communication proof
      in the next LARGE.

- [ ] 1267. The speech-inaudible assert reads a stale speech bus at the end of a drum message
  Source: first measured 02.10.2026 16:20 in the WebGPU theme run of point 1129 on 9ff47b8f4
  (`polish-speech`, section `artefact-give`); no earlier recorded log holds this signature.
  THE RED. Right after the chief's drum answer, a 4-syllable phrase fired
  `[ASSERT] speech-inaudible — … leave the graph at 0.00e+0 (peak 0.083, speech bus 0.000,
  master 0.500 …) while the speech volume is 3`. `playDrumMessage` quiets the bus with
  `quietSpeechBus` (0 now, volume again at `now + duration`) and `playSpeech` exempts only
  `ctx.currentTime < speechQuietUntil`. Read from the code, not yet proven: `AudioParam.value`
  on the main thread is the rendering thread's last posted value, so for a render quantum or
  more after the window ends it can still read 0 while the restoring automation has already
  run — a detector false positive, not silent speech.
  Final state:
  - The cause is measured (log the param value against `currentTime - speechQuietUntil` at the
    firing, or reproduce it in Vitest with a stubbed context); if it is the stale read, the
    assert computes the chain from the scheduled level past the window instead of the
    stale `.value`, with no exemption wider than the evidence.
  - If the bus is really silent past the window, that is the product defect to fix instead.
  - A Vitest case pins the boundary; `polish-speech --section=artefact-give` green on WebGPU.
  Tests: Vitest (jsdom) in `src/systems/ambience.test.ts`; the existing Playwright section.
  Bundle: Testinfrastruktur.
  Criticality: low — no player impact measured; it blocks the green of `polish-speech`.

- [ ] 1453. polish-speech speech-distance-scale crashes in the figureScreen test hook
  Final state: `npm test -- polish-speech --section=speech-distance-scale` runs to its 9 frames and is green on WebGPU on a quiet machine, or each remaining red is charged to its owning open point with the cause named. `figureScreen` (src/scenes/place/SpeechLabels.tsx) finds the figure's head geometry for the current figure build instead of assuming the first visible `figure-head` is a Mesh; a Vitest case pins the lookup.
  Observed problem: quiet WebGPU run 27.10.2026 02:54Z on main 9044a6684: RED after 53 s, 0/9 frames, `page.evaluate: TypeError: Cannot read properties of undefined (reading 'getAttribute') at figureScreen (SpeechLabels.tsx:261)`. The head found carries no geometry (likely a Group since a figure/garment rebuild). The suite last ran 03.10.2026, so the break went unseen for over three weeks. Log: local/verify-logs/2026-10-27T02-54-43-744-polish-speech.log.
  Criticality: low — dev test hook, no player impact measured; it blocks the green of `polish-speech`.
  Source: findings carrier 27.10.2026 02:55 (1452 step 5, M3 quiet reference); a red closes only when fixed, charged or filed (CLAUDE.md §7.2).
  Bundle: Dorfleben.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U48): Restore the figure-screen read and guard the distance shot against clipping and the inner-transform false positive.
  Merged from backlog entry (verbatim):
    ## Near/far speech-note judge trusts CSS no product path writes (03.10.2026)
    GPT-6 Astra's confirming pass on point 1271 (f1b7fe7, merge-with-fixes) names two
    false-positive paths in `scripts/verify/polish-speech.mjs` `speech-distance-scale`:
    a `clip-path` on `.speech-bubble` would hide a note while its rect and opacity still
    pass, and a horizontal transform on the inner card would not show in the measured
    `.speech-distance` wrapper. Neither CSS exists in the product (the inner card is
    untransformed while not receded, and both notes are staged unreceded), so there is
    no player impact: hardening only, filed here instead of holding the landing.

- [ ] 1172. The dig-pair picture check finds no adults at all at the shutter and reds the whole
  `polish` pass (measured 21.09.2026 while landing point 1158).
  WHAT FAILED: `polish --section=adult-errands`, WebGPU, on `feat/1158-escape-cooldown-return`
  at eaa481567 — `FAIL and both are still at the stroke, on opposite sides of the hole` with
  `{"count":0,"striking":0,"away":[],"span":null,"opposed":false,"offLine":null}` (log
  `local/verify-logs/2026-09-21T09-35-28-998-polish.log`, 303 pass, 1 fail). `count: 0` means
  the check found NO villager still in the digging bout at the shutter, so the frame beside it
  photographs bare earth and the frame's own subject test cannot tell the difference.
  IT IS NOT POINT 1158'S, and that is measured. 1158 changes pointer-lock input handling; its
  only edit outside `pointerLock.ts` and its test is a comment in `PlaceScene.tsx`. The SAME
  branch tip ran the whole `polish` suite GREEN on WebGL 2 thirty minutes earlier — 304 checks,
  0 failures (log `local/verify-logs/2026-09-21T09-02-33-527-collision-polish-settings.log`).
  IT IS ALSO NOT POINT 1121'S. That point owns a different `adult-errands` red — the river-bank
  frame aiming at a drifting fleck — and its cause is the aim block at ~6044-6070. This red is
  the dig-pair block at ~6660-6715, a different check with a different subject.
  WHAT IS MEASURED SINCE: the same rung re-run ALONE on a quiet machine at the merged tip
  d3e82342d went green, 39 pass 0 fail in 2m 54s, and the red run printed "UNDER LOAD — NOT
  AUTHORITATIVE" itself, because two unit suites of the owning session were on the machine at
  the time. That is consistent with load — and consistent with a rare timing race, which is
  exactly why a later green closes nothing (point 640). The distinction is NOT measured.
  WHAT IS NOT MEASURED, named rather than assumed: whether `node scripts/throttle-probe.mjs
  polish --section=adult-errands --runs 8` reproduces it at a quarter of a core; whether the
  bout can end between `waitForFunction` picking the pair and the shutter opening three frames
  later, which is the same shape as 1121's race; and whether the WebGL 2 lane simply never hit
  the window rather than being immune.
  Final state: the red has a named cause and either the check no longer races its own subject —
  the pair it photographs is the pair that is IN the bout at the shutter, re-read at shutter
  time — or the run is shown to be load and the check left alone with the measurement that
  shows it. A check weakened into one that would pass on bare earth does not close this point.
  Test: `node scripts/throttle-probe.mjs polish --section=adult-errands --runs 8` for the
  reproduction, then `polish --section=adult-errands` green on a quiet machine on both backends.
  Criticality: medium — no player impact; it costs a whole `polish` pass its meaning and it
  reds on the everyday WebGPU lane, so every point behind it inherits an unaccounted red.
  Refs: `scripts/verify/polish.mjs` (~6660-6715, the `held` block and the 1125 frame),
  `scripts/render-verify-charges.mjs` (the entry filed with this point); sibling of point 1121.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U39): Make the adult-errands fixture wait for fresh state and verify its dig, water, set-off and earshot cases in the full pass.
  Merged from point 1471 (verbatim):
    - [ ] 1471. Moving capture of the turning errand adult reads it walking on between frames 1 and 2
      Source: v0.3.1 closing LARGE on d6fe67e7c, WebGL 2 (`local/verify-logs/2026-10-30T02-55-25-354-large.log`,
      30.10.2026): polish-villagers `adult-errands` "the filmed errand adult walks on between moving-capture
      frames 1 and 2 (point 1404)" red with no detail printed; not red in the earlier closing LARGE runs.
      Final state:
      - The check prints what it measured (positions/yaw of frames 1 and 2) and the cause is named: the
        adult standing still across the freeze, or the freeze holding life still between the two exposures.
      - The capture or the check is corrected with that reason; green in a whole polish-villagers run on
        WebGL 2 and WebGPU; its charge in scripts/render-verify-charges.mjs is struck.
      Tests: the existing Playwright check.
      Bundle: Testinfrastruktur.
      Criticality: low - test-only; a false red costs a full LARGE.
  Merged from point 1585 (verbatim):
    - [ ] 1585. Errand set-off and walk-on captures miss their adult in the full villager pass
      Source: finding 24.11.2026 22:59 from the full WebGPU polish-villagers run on main cbe76ad2a: 'an errand adult is caught about to set off from its stop, to film its start (point 1582)' and 'the filmed errand adult walks on between moving-capture frames 3 and 4 (point 1404)' are red with empty detail in the full run, green in --section=adult-errands on both backends at 5c0eb8aa3; the errand state after earlier sections likely differs. The full suite also outruns the default 45-min VERIFY_SUITE_TIMEOUT_MS. Also intermittent in the adult-errands section run on WebGPU (25.11.2026: cf2d83c13 red 02:58, green 03:09; ba4b100f1 red 06:46), charged here in scripts/render-verify-charges.mjs.
      Final state: both errand captures find and film their adult in the full polish-villagers run as in the section run, and a red names what it missed instead of an empty detail; the full pass finishes inside its suite timeout.
      Verifiable: a full polish-villagers run on both backends with both captures green and non-empty detail on any red.
      Criticality: medium - the render guard cannot close villager points while the full pass carries uncharged reds.
      Bundle: Dorfleben.
      Absorbed 16.12.2026 (findings carrier, review of point 1476): the set-off catch is also red on WebGL 2 in the adult-errands section, 2 of 3 runs at feat/1476 8c4566d9f under machine load (local/verify-logs/2026-12-16T13-31-19-513-polish-villagers.log, 2026-12-16T13-40-55-571-polish-villagers.log); charged here for WebGL 2 as well.
  Merged from point 1666 (verbatim):
    - [ ] 1666. The set-off check fails a carrier crossing the shoreline on WebGPU
      `polish-villagers --section=adult-errands` on WebGPU at main f02d3514f is red on "the setting-off errand adult stands on land or wades with the water over the feet (point 1590)": the moving carrier's drawn feet match the ground at -0.28 m, but the assertion demands 5 cm of water depth even mid-crossing of the shoreline. Reproduced on main and on feat/1476 at 8c4566d9f; not caused by point 1476.
      Final state: the set-off check accepts a carrier whose drawn feet stand on the drawn ground while it crosses the shoreline, and still fails a carrier floating above or sunk below the ground; the check is green on WebGPU and WebGL 2 in three consecutive adult-errands section runs.
      Verifiable: `polish-villagers --section=adult-errands` on both backends.
      Source: agent finding of 16.12.2026 14:12 UTC via the findings carrier (review of point 1476).
      Bundle: Dorfleben.
  Merged from point 1667 (verbatim):
    - [ ] 1667. The water order and the dig-pair stroke can no longer be photographed after the rim-water landing
      The full `polish-villagers` pass on WebGPU at main 9e917597d (16.12.2026 19:30, first full pass after point 1476 landed) is red on two adult-errands checks no open point owns: "the order at the stand can be photographed: a sender still there and a carrier already going" (no order in 10800 frames; the returning carrier stops 0.95 m from the stand, which is where its goal sits) and "and both are still at the stroke, on opposite sides of the hole" (count 0, striking 0). Neither red appears in any earlier polish-villagers log; point 1476 lowered `bankFillArrivalRadius` from 0.2 to 0.05 and changed the errand step length, so it is the first suspect. The run was flagged as taken on an unverified machine.
      Measure first: re-run `polish-villagers --section=adult-errands` alone on a quiet machine at main and at 1090c9645^1; only a red that reproduces at main and not before 1476 is charged to the 1476 changes.
      Final state: both checks are green on WebGPU and WebGL 2, or each red is explained and owned by the point whose change caused it.
      Verifiable: `polish-villagers --section=adult-errands` on both backends.
      Source: owner run of 16.12.2026 after landing point 1476.
      Bundle: Dorfleben.
  Merged from backlog entry (verbatim):
    ## `polish` adult-errands: die Montage-Wartebedingung akzeptiert veraltete Hooks (22.09.2026)
    Gemessen beim Bildnachweis von Punkt 1184 auf WebGPU: In 2 von 4 Läufen der
    Sektion `adult-errands` (16:50 und 22:41, beide auf `feat/1184-word-then-act`)
    stirbt `polish` an `scripts/verify/polish.mjs:7524` mit
    `TypeError: Cannot read properties of undefined (reading 'digSites')`, weil
    `window.__placeLayout` in diesem Moment fehlt; der Lauf 23:28 am selben Commit
    und der Lauf 23:24 am Merge-Base `d6954d956` kamen an derselben Stelle durch.
    Die Wartebedingung davor (`__placeWalkers?.sample && __placeErrands`) prüft nur
    Hooks aus `PlaceLife`, die beim Ortswechsel stehen bleiben können, nicht den
    `PlaceScene`-Hook `__placeLayout`, den der nächste Schritt liest. Vermutete
    Ursache: Warten auf veraltete Hooks des vorigen Orts; die naheliegende
    Reparatur ist, auch auf `__placeLayout` zu warten. Folge: der Absturz beendet
    die Suite und kostet die Abdeckung der fünf folgenden Sektionen.
    NICHT EINGEREIHT: Infrastruktur-Freeze (Nutzerentscheidung 01.09.2026). Ein
    Wiederholungslauf kommt durch; wird der Absturz reproduzierbar, gehört er als
    Punkt in die Arbeitsordnung.
    - Cross-model review of the lockless user-stop writer (point 1193) was not run: the whole-file range (batch-autostart.mjs) exceeded the 200k review budget and Astra is claude-only. Diff-scoped review of `scripts/batch-pause.mjs`, `batch-pause-core.mjs` classifyPause and the launcher's recovery branch remains open (23.09.2026).
    - Astra outage fallback (point 1194), Fable review notes, 23.09.2026: no manual lift of an active fallback before its probe clock expires (`ask-astra --anyway` is the only manual probe; say so in docs/astra-routing.md); `fallbackLine` names "Fable 5.1 reads Opus 5.5" even when the chain would land on Opus 4.8; `review-astra-cli.test.mjs`'s `run()` helper does not default `ASTRA_SHARE_FILE` to a temp file, so a future outage-stub test could write the real share file; an Astra-lane authoring attempt during an outage exits 5 and is relaunched on Opus by hand — nothing re-dispatches it.
    - Die Leerlauf-Behauptung der Tafel sperrt das Anlegen einer frischen Nutzeranordnung
      (§3.306, gemessen 23.09.2026). `board-first-core` verweigert jede Schreiboperation, solange
      »Gerade keine laufende Arbeit« steht; `now <N>` braucht eine Warteschlangen-Karte aus
      TASKS.md, `closing <N>` einen gemergten Punkt — und der Punkt, der die erste Bedingung
      erfüllen würde, entsteht nur durch genau die verbotene Schreiboperation. Durchgekommen bin
      ich allein über die Einmal-pro-Zug-Freigabe des board-first-Tors.
      NICHT EINGEREIHT: Infrastruktur-Freeze (Nutzerentscheidung 01.09.2026). Der Defekt lässt
      nichts Falsches durch und blockiert keine laufende Spielarbeit; ein vierter Kartentyp wäre
      genau der Wiederaufbau, den CLAUDE.md §2 untersagt.
    - **Hunted calf still treats river water as blocked** (24.09.2026, from point 312). Flights now
      swim rivers, but `calfFleeStep` (a calf run down by a land hunt) still deflects at river banks;
      design.md §19.8 wants the calf run down in the open, so whether it may enter water is a design
      question. (Roaming crossings are wired since point 1527: a drinker at its bank calls
      `roamCrossing`.)
    - **A herd does not follow its crossers** (16.11.2026, from point 1527). Only a herd's drinkers
      at a wet bank share its crossing roll; non-drinking herd-mates stay ashore. design.md §19.5
      makes crossing per animal, so a herd-follows-crosser behaviour would be a design addition.
    - **The main-write guard misses `>>` and heredocs** (24.09.2026). It catches `sed -i` and `>` but
      lets `>>` and heredoc writes through, so a non-owner session can grow a memory file it cannot shrink again. NOT QUEUED: infrastructure freeze (CLAUDE.md §2) — it lets
      nothing false through that a review would miss and blocks no game work.
    - **Toast overlaps the open journal's heading** (24.09.2026, flow frame
      `05-journal-after-chief-meeting.png`). At 1280x800 the centred toast lies over the journal
      panel's "Tagebuch" title. NOT QUEUED: cosmetic layout with no blocked action; queue it if a
      player reports it.
    - **Board shows nothing in progress while a declared wait lacks evidence** (24.09.2026). A
      `batch-in-flight --waiting-on` without `--point/--pid/--log` is judged `no-evidence`, so the
      board read idle for ~30 min while a main-push gate ran. NOT QUEUED: display-only,
      infrastructure freeze (CLAUDE.md §2). Simplification when picked up: default `--pid` to the
      caller, or refuse a declaration without evidence.
    - **A swimmer makes no headway against the Niger near Mopti** (25.09.2026, point 659 route). At
      lat 14.64-14.67, lon -4.10 (water, nothing in the way) a swimmer steering 3.4 units upstream
      made no progress for 15 s: the local current outruns swim speed. NOT QUEUED: a player walks
      the bank round it; queue it if a route needs swimming upstream there (design.md §11).
    - **A water carrier's errand once ended with the empty jar before the water** (24.09.2026, point
      659 route, seed 42, HEAD `503e611a1`). Eight minutes later the carrier was on a dig errand and
      never filled; likely the stall or errand-expiry release dropping the pair. NOT QUEUED: seen
      once, not in the following green runs on either backend; the continuous route now records
      `water-errand-abandoned`, so a repeat is filed with its state.
    - **`board.mjs focus` drops the other now-cards** (25.09.2026, reproduced twice 05:37–05:49).
      With 659 and 1208 both current, `board.mjs focus 659 …` cut "Woran ich gerade arbeite" down to
      the 659 card and removed 1208's now- and queue card; dashboard-guard then refused the stop
      ("open point 1208 appears nowhere"). Workaround: `board-queue.mjs set`, render, `board.mjs
      promote` again. NOT QUEUED: infrastructure under the 01.09 freeze, with a workaround.
  Merged from backlog entry (verbatim):
    ## `polish --section=adult-errands` fails at exactly the earshot boundary (11.09.2026)
    Seen once in the WebGL 2 pass of point 1110, green on the retry and green on
    WebGPU in the same tree: "no adult word ever falls inside the children`s earshot
    — nearest utterance to the children: DIG at 10.0 m from a child". The assertion
    is `nearestBankVoice > 10` against a hearing radius of exactly 10 m, so an adult
    that happens to speak while standing ON the radius fails a check whose intent is
    that the word is not HEARD. Not reproducible and not caused by that point
    (`adultWork.ts` does not use the changed movement helper), so it is recorded here
    rather than charged: if it recurs, the question is whether the bar should be
    `>= 10` — or whether an adult standing exactly at the children's earshot is the
    real finding.

- [ ] 1292. The pounding check counts two strikes against three heard thuds on WebGL 2
  Measured 04.10.2026 on the covering WebGL 2 run of `polish-villagers` after point 1121
  (`local/1121-pv-webgl.log`): FAIL "both women strike the mortar and every strike is heard"
  `{heardThree:true, struck:2, heard:3, thuds:3}` [--section=village-pounding]. Not 1121's (that
  point only changed the river-bank aim block); the same check ran green on WebGPU minutes earlier.
  The strike counter appears to miss a strike whose thud was heard — a counting race, not a missing sound.
  Done when: the strike count and the heard thuds are read from the same moment, and the check stays
  able to fail on a strike that is truly silent.
  Bundle: Testinfrastruktur.
  Criticality: low — a test-side race, no player impact measured.
  Also on WebGPU (18.10.2026): full polish-villagers on feat/1375 35d84fe reds the same
  `{heardThree:true, struck:2, heard:3, thuds:3}` (log local/verify-logs/2026-10-18T02-30-03-836-polish-villagers.log);
  the next `--section=village-pounding` run was green, so the race is not WebGL-2-specific.
  Second wording (18.10.2026, main 7690109ce, WebGL 2 full polish-villagers after point 1354): FAIL
  "back at the mortar both strike again, half a stroke apart" — before [195,194] after [196,194], every
  gap 0.50: the 80-frame window missed the second woman's strike. Same counting race; 1354 only touched
  villager poses. Done-when covers this check too.

- [ ] 1187. The weaver's hand check rotates: it reds inside the pass and greens on its own
  section, at the same tree (measured 22.09.2026 during the covering run of point 1182).
  WHAT WAS MEASURED, three runs, one machine, all WebGPU and all quiet:
  · full `polish` at e1b7d1561 — RED: "BOTH her hands are elsewhere half a pass later — the arms
    work, not only the tool" [--section=village-loom]. Left hand moved 0.045 m, RIGHT hand
    0.0137 m against a bar of 0.02 m, so one hand of two missed it.
  · `polish --section=village-loom` at 86c4babaf (`main`) — the check GREEN (12 pass, 0 fail;
    the run's exit 1 came from two Vite `504 Outdated Optimize Dep` console errors already
    charged to point 939).
  · `polish --section=village-loom` at e1b7d1561, the SAME tree that failed inside the pass —
    GREEN (12 pass, 0 fail, 0 console errors, exit 0).
  So the tree is not what moves. The check landed on 22.09.2026 with 503492100 ("make the
  loom's picture checks ask for arms"), and it samples the weaver twice "half a pass later":
  when the second shutter falls near a turning point of her stroke, the returning hand has
  travelled less than the bar and the check reds although the arms are working.
  THE FAMILY IS NAMED, NOT NEW: this is the rotating-staging family of points 200, 336, 568 and
  570, and point 642 is the decision about what to do with a check whose verdict depends on
  when the shutter falls. This point exists so the newest member is not rediscovered from
  scratch, and so a landing stops paying a 39-minute re-run for it.
  FINAL STATE: the cause is IDENTIFIED before anything is tuned — either the sample is taken at
  an arbitrary phase of the stroke (then the check waits for a stroke phase it names, the way
  the other loom checks poll on the app's own state, rather than on a fixed half-pass), or one
  arm genuinely stops while the other works (then it is a PRODUCT defect and the check is
  right). The bar is NOT lowered to make the red go away until it is established which of the
  two it is.
  Criticality: medium — it hides no product defect on its own, but it reds the covering gate of
  every point whose pass includes `village-loom`, and a rotating red is the thing point 549 was
  built to abolish.
  Test: the section runs ten times on the pinned world with the same verdict every time, and
  whichever cause was found is named in the commit message with its evidence.
  Refs: scripts/verify/polish.mjs:6123, commit 503492100, point 200, point 549, point 568,
  point 570, point 642, point 939
  Bundle: Testinfrastruktur
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U41): Cover the parked loom's hand, plaza scale and river checks together and preserve 1300's mute-shore case in the same villager run.
  Merged from point 1197 (verbatim):
    - [ ] 1197. The loom reads from the plaza in the eight village plans point 1191 left far.
      (Drained from the findings carrier, 23.09.2026; follow-up of point 1191.)
      Bundle: Dorfleben
      PROBLEM, measured 23.09.2026 on main after point 1191 with `buildLayout` over the loom.test.ts
      seeds (7, 42, 1337, 394349866, 1838110026): `loom-unseen-from-plaza` still fires for
      swahili-village at 7/1337/394349866/1838110026, tuareg-village at 1337/1838110026,
      hausa-village at 1838110026 and san-village at 394349866 (53 of 115 pairs on fd009039b, 8 now).
      Separately, the shipped Bambara plan's station stands 16.4 m from the nearest plaza stand,
      over the point's "~15 m", and bambara-village@42 keeps its 28.8 m seat because its plan
      cannot spare a compound (three enclosures is the floor). Traced on Bambara: west of the
      plaza the water head's talk separation, east the children's, north the 4 m inland slack
      leave no free ground within reach; the swahili coastrow has no household that may give way.
      FINAL STATE: none of these pairs fires the assert, the seat stays within 17 m of a stand,
      and the plan floors of point 1191 (compounds, dwellings, ksar block, dressing) still hold —
      the likely lever is a compound shifting outward on its ring rather than being left unbuilt.
      Criticality: medium. Test: Vitest over the five seeds; `polish --section=village-loom`.
      Refs: src/scenes/place/layout.ts (displacedBy, affordable, topUpCompounds),
      src/scenes/place/loom.ts (placeLoom passes), point 1191
  Merged from point 1266 (verbatim):
    - [ ] 1266. The parked loom reads too small from its plaza stand
      Source: reopened 02.10.2026 from the backlog park of point 1255 (by point 1258), because the
      `village-loom` section switches the loom on for its own checks and its plaza red is identical
      on `main` and on feat/1129 (64.3-64.4 px at the 21.285 m stand); an unowned red blocks 1129's
      covering proof, and the park left no owner. Decision recorded by the batch owner: reopen
      rather than soften the check (1129 forbids weakening); veto = return it to the backlog and
      accept that `polish-villagers` cannot read green while the loom is parked.
      THE RED. `polish(-villagers) --section=village-loom`: "from the plaza the station stands at
      least 70 px tall on the screen" — {"px":64.36,"viewport":900,"dist":21.285}. On 23.09.2026
      the same search found 16.4 m and 94.9 px; candidates in `src/scenes/place/` include
      0bd2d2992, a1f26c86c and 22ec01c17.
      Final state:
      - The commit that moved the stand is named with the reading on either side of it.
      - Either the loom again reads from the plaza (>= 70 px from the nearest open stand), or the
        threshold's premise is revised with the reason recorded.
      - `polish-villagers --section=village-loom` green on WebGPU; frame 1183 picture-checked.
      Tests: the existing Playwright check is the right layer; no new mechanism.
      Bundle: Dorfleben.
      Criticality: low — the loom is switched off for the player (`loom.placed: false`).
  Merged from point 1300 (verbatim):
    - [ ] 1300. The loom station and the mute-shore boatman reading are red in polish-villagers independent of any branch
      Queue position: end of the open work order.
      MEASURED 05.10.2026, WebGPU full `polish-villagers` pass on feat/1295 b96a04e78, and with near-identical numbers on 85207f7c6 before any 1295 commit: `village-loom` station 52.8 px tall seen from the plaza (check needs 70); `mute-shore-scene` boatman reading taken at 9.7 s (red). Not yet reproduced on a quiet machine.
      Final state:
      1. Each of the two checks is reproduced on a quiet machine on WebGPU and WebGL 2, or shown to be a load transient (then recorded as such and closed).
      2. A reproduced red is fixed at its cause (scene or check), not by loosening the threshold without a measured reason.
      3. `polish --section=village-loom` and `polish --section=mute-shore-scene` green on both backends.
      Test: the two sections above on both backends; a Vitest on the layer a fix touches.
      Bundle: Testinfrastruktur.
  Merged from point 1571 (verbatim):
    - [ ] 1571. Village-loom river check reads no river although every water point is in frame
      Final state: `polish-villagers --section=village-loom` on WebGPU either sees the river at its projected water points or the check is shown wrong and corrected; the cause is named (water not drawn at the loom shot, or a stale colour reading), and the four held reds are closed by that fix.
      Observed problem: 'the river is in the captured frame, read at the projected water points' FAILS on WebGPU in polish-villagers runs of 21.11.2026 (logs local/verify-logs/2026-11-21T19-58-30-412, 21-09-30-877, 21-22-22-092), the last on the main verify baseline e45b6baa7, so pre-existing and not caused by 1447 or 1566; all 9 projected water points report inFrame=true.
      Source: findings carrier 22.11.2026 06:26 UTC; render-verify-guard holds the reds unexplained and a charge needs an open point (CLAUDE.md §2: a held red is a real blockade of the render gate). Related: 1566, backlog entry 2026-11-21.
      Bundle: Wetter & Wasser.
  Merged from point 1607 (verbatim):
    - [ ] 1607. Village-loom station too small and river check red from the plaza
      Source: finding 01.12.2026 from a full WebGPU polish-villagers diagnostic run on feat/1605 (13:14-14:06 CET): village-loom FAIL "the river is in the captured frame, read at the projected water points" (all 9 points inFrame) and FAIL "from the plaza the station stands at least 70 px tall on the screen" (64.8 px at 27.3 m).
      Final state: both village-loom checks green on both backends, or each red decided as a staging fault (re-staged) versus a player-visible change (fixed).
      Verifiable: polish-villagers --section=village-loom green on WebGPU and WebGL 2.
      Criticality: medium - a section red hides loom regressions.
      Bundle: Dorfleben.

- [ ] 1381. The canoe-fish check sees its third fish hidden by an unnamed BoxGeometry on WebGL 2
  Queue position: end of Testinfrastruktur.
  Source: findings carrier 18.10.2026 21:55 (WebGL 2 covering run after point 1354). main 7690109ce,
  `VERIFY_GL=webgl` full polish-villagers, section villager-canoe: fish samples
  `[{px:84,seen},{px:72,seen},{px:64,seen:false,hit:BoxGeometry}]` — the check wants at least three
  unhidden fish of 25 px or more; green on WebGPU at the same head. 1354 only touched villager poses.
  Final state: the occluding BoxGeometry is named (which scene object it is) and either the check
  aims past it or the occlusion is fixed as a scene defect; the check stays able to fail when fish
  are truly hidden.
  Verifiable: `VERIFY_GL=webgl npm test -- polish-villagers --section=villager-canoe` green on two
  consecutive runs; WebGPU section stays green.
  Also (findings 25.10.2026, same section and occlusion reading): the children's-game check
  "from behind the upstream rock the children's game is in frame" saw 2/5 children on WebGL 2 at
  feat/1446 957968566 and again at feat/1333 8d9d3217e (log 2026-10-25T20-16-48-094), green on
  WebGPU; the same run also reddened "village walk: each arm swings against its own side's leg"
  (gait gaps) on WebGL 2 only. Name both causes here; split if they prove unrelated.
  Also (finding 26.10.2026, feat/1415 d3201e61c): the same gait-gap signature reddened WebGPU
  `--section=village-walk` once in three narrow runs ("planted stances were observed", "a planted
  foot does not slide"; walker 2 gaitWalk 0 at ~2 m/s), log local/1415-suspect-rungs.log, and
  "village walk: the camera found a free spot side-on to the walker" once in the full WebGPU run
  (log local/verify-logs/2026-10-26T06-39-00-663).
  Also (finding 09.11.2026, feat/1301 ec605e18b): the same side-on walker check red once on WebGL 2
  (green on WebGPU at that sha and on WebGL 2 at 1d55f9f75), log local/1301-walk-webgl.log.
  Bundle: Testinfrastruktur.
  Criticality: low — a test-side occlusion, no player impact measured.

- [ ] 563. The tag frame's new readability judge has three soft spots (four-eyes
  review of point 524 by the second model, 08.08.2026, verdict merge; bundle
  Testinfrastruktur). `scripts/verify/tagFrameReading.mjs` decides whether the
  village-tag evidence frame readably shows both children, and it was accepted as
  correct — its 67 px floor is genuinely derived from the figure's own geometry and
  its Vitest pin goes red without a browser. Three findings are recorded rather than
  fixed in that merge, because none of them is the failure the point closed and each
  needs its own measurement.
  FINAL STATE:
  1. THE OCCLUSION BAND STILL ADMITS A HUGGING OCCLUDER. A hit is counted as the
     child itself while it lies within ±15 % of the child's distance, so a surface
     roughly 0.8 m in front of the pair at a 5.5 m stand reads as the child at every
     sample: `occluded` stays 0 and `confirmed` reaches 5 while a human sees a rock.
     The probe names what it hit (`hitName`), and the verdict uses that name — a
     sample confirms the child only when the thing hit IS the child — so the distance
     band stops being the sole evidence of identity.
  2. THE FLOOR IS TIED TO A GEOMETRY NOTHING PINS. `KID_HEIGHT` and `KID_BODY_WIDTH`
     mirror the rendered figure (`src/scenes/place/PlaceLife.tsx`, `src/render/
     figures.ts`) by hand; a future change to the figure silently invalidates the
     derived 67 px without any test noticing. A Vitest sync test derives both from
     the figure source and fails when they drift apart — the same shape as the
     existing quality-doc sync test.
  3. A RED RUN NAMES THE WRONG STANDPOINT. In `scripts/verify/polish.mjs` the
     diagnostic calls its report the "best read" while the variable it prints is
     overwritten by every failing bearing, so a red run hands the reader the LAST
     bearing tried instead of the best one seen — the reader then investigates a
     standpoint that was never the near miss. The reported reading is the best one
     by the judge's own ranking, or the message says plainly that it is the last.
  VERIFIABLE: pure Vitest — a reading whose confirming hits are all a foreign object
  is rejected (1); the sync test fails on a deliberately altered figure constant (2);
  the diagnostic picks the best of a series of failing readings, not the last (3).
  No browser run is needed for any of the three.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U9): Verify that the children checks prove a drawn and readable subject, including the pinned world and full-pass framing.
  Merged from point 570 (verbatim):
    - [ ] 570. The children-photographable check reds on the pinned world (measured
      09.08.2026 on `main` at 3e33ff83, WebGL 2, immediately after point 557 pinned the world
      seed at the launcher; bundle Testinfrastruktur). `polish`'s check "the game is
      photographable: both children read whole, apart and at least 67 px tall, unoccluded,
      WITH the village behind them (point 524)" went RED. Point 524 is CLOSED, so this red
      belongs to nobody: it is either a regression against a criterion the project already
      accepted, or a check that was never stable and only looked stable because every run
      walked a different world.
      WHAT THE EVIDENCE SAYS SO FAR: the point-557 agent ran `polish` twice on the same
      change and this check passed BOTH times; the first run on `main` failed it. So it is
      not simply "the pinned world puts the children out of view" — that would fail every
      time. Two candidates remain: a genuine intermittency in where the children are placed
      or when the frame is taken, and a load sensitivity (the failing run shared the machine
      with a finishing agent).
      FINAL STATE: the cause is ESTABLISHED before anything is tuned — run the check ten
      times on the pinned seed on a QUIET machine and record how many pass. If it fails
      consistently, the children's placement regressed against point 524 and the PRODUCT is
      fixed; if it rotates, it joins the staging-settle family of point 200 and is fixed the
      same way (poll on the app's own clock, never a fixed wait). The threshold (67 px,
      unoccluded, village behind) is NOT relaxed to make the red go away — it is the wording
      point 524 was accepted against.
      MEASURED FURTHER THE SAME MORNING, and it shifts the odds: across four `polish` runs on
      09.08.2026 the suite failed with THREE DIFFERENT pairs of checks and passed twice — the
      children pair, then the water check alone, then two `giza (wet)` checks, then two clean
      runs (WebGL 2 exit 0, WebGPU exit 0 on the retry). So the children check is most likely
      another member of the rotating staging family of point 200 rather than a regression
      against point 524. It is NOT ruled out — the ten-run measurement below still decides —
      but expect the staging fix, not a product fix.
      VERIFIABLE: ten consecutive runs on the pinned seed with the same verdict, and the
      cause named in the commit message with its evidence.
      Criticality: medium — it may be a real regression against a closed criterion, and until
      it is owned it blocks every render-set change from ever recording a covering run.
  Merged from point 1175 (verbatim):
    - [ ] 1175. A children's frame can pass green with no child in it: the shutter tests projection,
      the vantage tests a circle (measured 21.09.2026 while landing point 690).
      Bundle: Testinfrastruktur
      MEASURED STATE. `polish --section=children-motion` photographs the children of every staged
      settlement, and in `cairo` it returned GREEN six times with pictures holding one distant child,
      then none at all — while both guards said the subject was there. Neither guard is wrong about
      what it asks; they simply do not ask about occlusion:
      - the SHUTTER (point 375) refuses a frame whose declared subject does not PROJECT into the
        picture. A body standing behind a warehouse projects perfectly.
      - the VANTAGE search models every solid as a CIRCLE and tests the sightline against it. A port
        warehouse is a box collider; approximated by the circle through its corners it is too round
        at the faces and too fat at the corners, and the search reads a child behind a long wall as
        visible.
      The village never showed it because a village quarter is 13 m across with round huts in it, so
      the circle model is close to the truth and the group is always near its own centre. A port's
      children's quarter is 9.5 m in radius inside a settlement of 40 m, its buildings are boxes, and
      the group scatters — the two approximations meet their worst case together.
      WHY IT MATTERS BEYOND THE PICTURE: a green run whose frame does not contain its subject is the
      exact failure `CLAUDE.md` §7.2 exists against, and it is silent. Every settlement this check is
      ever extended to inherits it.
      Final state: the frame is refused unless a CHILD IS REALLY DRAWN in it, decided by the renderer
      rather than by a geometric model of the settlement — the scene's own occlusion answer for the
      declared child, not a circle the suite keeps its own copy of. A frame the game cannot supply is
      a red with the settlement named, never a green with a wall in it.
      Test: the check reds on a staged standpoint whose child is behind a building and passes on one
      whose child is in the open, both asserted in the same run, so the repair cannot be read off a
      lucky layout.
      Criticality: medium — no player impact; it costs every settlement's children's frame its
      meaning, and it does so silently, which is worse than a red.
      Refs: `scripts/verify/polish.mjs` (`__pickChildVantage`, the `children-motion` frame),
      the shutter's subject check (point 375). Sibling of the frame-aim points 1121 and 1125.
  Merged from point 1244 (verbatim):
    - [ ] 1244. 648-village-children misses its subject off the bottom edge only inside a whole polish pass
      Split out of point 1145. MEASURED 22.09.2026 at e1b7d1561: a whole `polish` pass on WebGL 2 refused
      `648-village-children` off the BOTTOM edge twice in a row, while `polish --section=children-tag`
      passed 16/16 on the same tree and on `main` 86c4babaf; the same wording appeared in a whole WebGPU
      pass at 9259d6dd8. So an earlier polish section leaves the children or the camera displaced. Since
      point 1145 the miss is one failed check, not a dead pass.
      FINAL STATE: the frame is written with its subject inside a whole pass on both backends, or the
      leaking section is named and its state restored.
      Test: whole `polish` on WebGL 2; the section rung `children-tag`.
      Refs: scripts/verify/polish.mjs, point 1145.
      Bundle: Testinfrastruktur.
      Criticality: medium — one red check per polish pass until fixed.

- [ ] 1119. Repair the arriving runner's contact hold, which reds under load and passes on a
  quiet machine (filed 12.09.2026 from a SUSPECT retry in point 1087's LARGE run, under point
  1089's ownership rule).
  The polish check `the arriving runner is read from ROCK to the far side of its contact hold`
  (`scripts/verify/polish.mjs` ~4937, `--section=children-bank-game`) reads the hold to its
  end on a loaded machine as it does on a quiet one, or its frame budget is stated and
  enforced so a short read fails for a named reason rather than as `ended false`.
  Measured 12.09.2026, WebGL 2 lane of the LARGE run in the point-1087 worktree: 137 readings,
  remaining 8.9589 s down to 3.1986 s, `ended false`, heard from 8.57 m against a 10 m radius,
  one unheard opening before acquisition. The retry of the same suite ran 266 pass / 0 fail,
  which the runner recorded as SUSPECT — a second pass covers nothing. The session had put
  its own build, type-check and push gate (15235 unit tests) on the same machine inside that
  window, so LOAD is the leading hypothesis and is not yet measured.
  FIRST STEP, before any repair: `node scripts/throttle-probe.mjs polish
  --section=children-bank-game --runs 8` on a quiet machine. If the probe reproduces the red
  under load only, the defect is the check's frame budget, not the game. If it reds on a quiet
  machine too, the arrival hold itself is short and the game owes the fix.
  The check belongs to point 1106, which is closed, so it cannot take a charge-ledger entry
  (`scripts/render-verify-charges.mjs` refuses a closed point) — which is why it is its own
  point.
  Refs: scripts/verify/polish.mjs (~4878-4960), scripts/throttle-probe.mjs,
  scripts/render-verify-charges.mjs, point 1106, point 1089, point 1087.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U38): Use the bank-round replay to verify stone contact and the announcer's pointing arm.
  Merged from point 1268 (verbatim):
    - [ ] 1268. The bank game's announcing child is read without its pointing arm
      Source: first measured 02.10.2026 ~17:50 in the WebGPU theme run of point 1129 on 74b86cc18
      (`polish-children`, section `children-bank-game`); no earlier recorded log holds this
      signature, and the check moved unchanged from `scripts/verify/polish.mjs`.
      THE RED. `and the same child POINTS it — the arm carries as far as the voice` read
      `{"kind":null,"t":0,"duration":0,"bearing":0}` while the preceding check (the announced
      word READ over the calling child inside the picture) passed in the same poll. `announceRun`
      (`src/scenes/place/bankGame.ts`) gives voice and `point` gesture together, so either the
      word label outlives the gesture (or belongs to an earlier announcement of the same word),
      or the gesture is cleared or never armed while the voice is offered — the second would be
      a player-visible mute arm.
      Final state:
      - The cause is measured (label age and gesture state at the poll, over repeated
        `--section=children-bank-game` runs on a quiet machine); a product cause is fixed in the
        game, a check cause is fixed by reading the gesture of the announcement the label
        belongs to, with no tolerance wider than the evidence.
      - `polish-children --section=children-bank-game` green on WebGPU; a Vitest case pins the
        voice/gesture pairing if the game owed the fix.
      Tests: Vitest (jsdom) beside `bankGame.ts`; the existing Playwright section.
      Bundle: Testinfrastruktur.
      Criticality: low — no player impact measured yet; it blocks the green of `polish-children`.
  Merged from point 1428 (verbatim):
    - [ ] 1428. Bank-game hands stand off their stones on main
      Source: finding 23.10.2026 09:54 during point 1424 (landing gate 2, present on main e35b98a19, WebGPU, quiet host): polish-children --section=children-bank-game is red on main — tapping hand 34.1 cm off the flank 8.96 s into the hold with the touch gesture 0.04 s old; child 3's hand 38.6 cm off the stone in the word frame (shoulder drawn -0.07 rad against -2.65 rad written); the arriving runner's drawn hand 31.6 cm off the far stone; 7 of 15 frames missing. Log: local/verify-logs/2026-10-23T07-28-33-313-polish-children.log.
      Final state: the tapping hand stays within 5 mm of the flank over the whole hold and is on the stone in the word frame; the arriving runner's drawn hand stays within 5 mm of the far stone; all 15 section frames are written.
      Verifiable: polish-children --section=children-bank-game green on both backends; a Vitest on the touch-pose timing where the cause is browserless.
      Criticality: medium - visible hands off the stone in every bank round.
      Bundle: Dorfleben.

- [ ] 1470. Caught-child frame of the bank game finds no shot inside its window in a whole run
  Source: v0.3.1 closing LARGE on d6fe67e7c, WebGL 2 (`local/verify-logs/2026-10-30T02-55-25-354-large.log`,
  30.10.2026): polish-children `children-bank-game` "a caught child was photographed standing slumped
  clear of the run, 10-14 m off (work-order 1239)" red — "no caught child could be photographed inside
  the window" (caughtMoments 568, alone 160, outside 3840, crowded 10720, collider 800). The same
  acquisition red was filed once before from a WebGPU run (archived, 19.10.2026) and closed by a quiet
  re-run; it recurs inside a whole LARGE.
  Final state:
  - The cause is measured: whether the window or the standpoint search misses caught moments that exist
    (568 seen, none shot), or the scene offers none clear of the run; the acquisition is fixed with that
    reason, no check weakened without it.
  - The check is green in a whole polish-children run on WebGL 2 and WebGPU; its charge in
    scripts/render-verify-charges.mjs is struck.
  Tests: the existing Playwright check.
  Bundle: Testinfrastruktur.
  Criticality: low - test-frame acquisition; no player impact shown.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U51): Observe both caught-child failures in one full-suite run, keeping distinct acquisition cases for bank game and tag.
  Merged from point 1493 (verbatim):
    - [ ] 1493. The tag catcher's hand misses the caught child in the full WebGPU polish-children run under load
      Final state: the full WebGPU polish-children run is free of the tag-catch red "at the catch frame the catcher's drawn hand is ON the caught child" (hand-right 9.0 cm off the trunk, hand radius 3.2 cm, catcher 1 -> caught 3) on a quiet machine, or it is traced to a named cause (fixture timing or product) and fixed. Its charge in scripts/render-verify-charges.mjs dies with this point. It also owns the tag-catch red "inside the prepare window one of the catcher's hands is held readied in front while the other keeps swinging" (WebGPU, a17e2f8e1, 09.11.2026 06:38; readied left sweep 0.074 / free right sweep 0.208, NOT HELD in a window from 2.30 m), charged there too.
      Observed problem: full WebGPU polish-children+report run on feat/680-place-life-dump a75df90ca, 09.11.2026 (log local/verify-logs/2026-11-09T12-08-14-648-polish-children-report.log), quiet-machine check "MACHINE NOT QUIET (busy)". The same head ran --section=tag-catch alone (log 2026-11-09T12-53-10-287), GREEN. Point 680 only adds a read-on-dump callback, so the red is owned by no point. The run's two bank-game reds belong to 1268 and 1470.
      Source: picture check of the 680 landing session, 09.11.2026.
      Bundle: Dorfleben.

- [ ] 1572. Low-preset kneel census reds when no villager happens to kneel at its instant
  Final state: `polish-villagers --section=village-walk` judges the low-preset kneeling primitive only once a primitive figure is actually kneeling (bounded wait over frames, or a staged kneel), so `kneeling: 0` can no longer fail the uniform-scale and hand-sink checks; the cause is confirmed (one-instant sample of free village life) or the real defect named if no figure ever kneels on the low preset.
  Observed problem: on feat/1447-settlement-visit-release (e79992b5f, dirty), WebGPU, local/verify-logs/2026-11-21T21-33-28-761-polish-villagers.log, 'low preset: every kneeling primitive figure keeps a uniform scale' and 'low preset: no kneeling primitive's drawn hand sinks into the ground' FAIL with census `{"figures":20,"skinnedFigures":0,"kneeling":0,...}`; the census (`scripts/verify/polish-villagers.mjs` ~6310) samples one instant 8 frames after `setDetailLevel('low')` and requires `kneeling > 0`. Other village-walk runs of 21.11.2026 passed it.
  Source: render-verify-guard held the red unexplained, 22.11.2026 08:08 UTC (CLAUDE.md §2: a held red is a real blockade of the render gate). Related: 1301, 1447, 1566.
  Bundle: Session- & Repo-Hygiene.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U53): Stage or wait for a real low-preset kneel so the primitive pose is measured on both backends.
  Merged from point 1606 (verbatim):
    - [ ] 1606. Village-walk low preset finds no kneeling primitive figure
      Source: polish-villagers --section=village-walk red on both backends since point 1597's runs (01.12.2026): "every kneeling primitive figure keeps a uniform scale" and "no kneeling primitive's drawn hand sinks into the ground" report kneeling:0, legs/hands seen:0.
      Final state: decided whether the low-preset kneeling workers vanished (player-visible regression, then restored) or the check's staging lost them (then re-staged); both checks measure at least one kneeling primitive and pass.
      Verifiable: polish-villagers --section=village-walk green on both backends with kneeling > 0.
      Criticality: medium - possibly missing kneeling villagers on the low preset.
      Bundle: Dorfleben.

- [ ] 1580. Head-carrier basket check went red once in a village walk
  Source: finding 24.11.2026 09:06 UTC during point 1396 sampling (polish-villagers --section=village-walk, WebGPU, branch feat/1396-villager-separation): the check 'head carrier: each walker carries a basket exactly when it is flagged a carrier' went red once and stayed green in the next six runs. Cause not investigated; a retry covers nothing.
  Recurrence: 30.11.2026 12:29 UTC on WebGL 2 (village-walk section, feat/1591 at cd6be6897): walker k=1 flagged carrier without load, crown-base check red on the same walker as its consequence; WebGPU green at the same HEAD; the 1591 diff touches no carrier/basket attach path. Log local/verify-logs/2026-11-30T12-28-50-161-polish-villagers.log.
  Recurrence: 01.12.2026 in the full WebGPU polish-villager-figures run on feat/1605 2975b9c77 (log 2026-12-01T14-17-37-554): walker 1 carrier without load, walker 4 load without carrier, crown base null; the village-walk section alone at the same HEAD green (log 2026-12-01T15-06-54-215).
  Recurrence: 03.12.2026 06:33 on WebGPU under load (full polish-villager-figures, log 2026-12-03T06-33-48-380): no carrier left on the walk once life was held — the same carrier-state timing; the check must find its carrier in one consistent frame.
  Final state: the cause is named — a real basket/flag mismatch at some frame (product defect, fixed) or a shutter-timing race in the check (check reads flag and mesh from one consistent frame).
  Verifiable: a Vitest on the carrier flag/basket attach path (or the check's sampling) reproduces the mismatch window and stays green after the fix; the village-walk section green on WebGPU.
  Criticality: low - one red in seven runs; player impact unmeasured (a carrier briefly without its basket).
  Bundle: Dorfleben.

- [ ] 1468. Traveller head-height check at low detail reads just above its bound
  Source: findings carrier 30.10.2026 02:06. `enrichments --section=traveller-figure` on WebGL 2:
  "Traveller (low): his head stands at villager height" red on 54b326987 (28.10.2026 LARGE, headRise
  1.352 m) and a48606517 (30.10.2026, `local/verify-logs/2026-10-30T01-42-54-258-touch-enrichments.log`,
  1.356 m) against the bound 0.95 < headRise < 1.35; green in the 29.10.2026 LARGE on 8e0b36861.
  Not caused by the 1462 cleanup (red before it).
  Final state:
  - The cause is measured: whether the primitive (low) traveller figure stands too tall or the
    reading samples a pose-dependent head height; the figure or the bound is corrected with that
    reason, no check weakened without it.
  - The check is green on WebGL 2 and WebGPU; its charge in scripts/render-verify-charges.mjs is struck.
  Tests: the existing Playwright check.
  Bundle: Testinfrastruktur.
  Criticality: low - 6 mm over the bound at the low graphics level; hardly visible to a player.

- [ ] 1114. Repair pre-existing settings check: first-person ground shows micro-detail
  (edge energy) (filed automatically by a LARGE run on 12.09.2026 under point 1089's
  ownership rule; the user ordered these three reds filed at once on 10.09.2026).
  The first-person ground-detail frame shows measurable micro-detail and passes its
  edge-energy assertion. Diagnose and fix the rendering, staging or check defect responsible
  for the recurring red; preserve a meaningful assertion and add regression coverage. Prove
  settings --section=ground-detail, then the full settings suite on the affected backend.
  Observed 10.09.2026: point 1065 spent 23 full LARGE runs and 16.2 machine hours with no
  green run, and none of the recurring reds touched its own change. This point owns the
  settings red.
  Refs: scripts/verify/settings.mjs, point 1089, point 1065.
  Bundle: Testinfrastruktur.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U36): Diagnose the September WebGL 2 recurrence against the current Cairo frame and edge-energy check.
  Merged from backlog entry (verbatim):
    ## First-person ground micro-detail fails on both `main` and every branch (12.09.2026)
    `settings --section=ground-detail` fails its edge-energy check on WebGL 2 with a laplacian
    mean of 1.06-1.07, measured on `main` at bf27c94e6 and again on an unrelated feature branch
    at f14ce3438. It touches no feature diff and holds finished work hostage in every whole-suite
    run it appears in, which is exactly the attribution the 10.09.2026 decision decoupled.
    Non-blocking and collected here: it needs its own point once someone measures whether the
    ground really lost its micro-detail or the bar drifted.

- [ ] 1503. The giraffe elder-versus-prime comparison frame misses both giraffes on WebGPU
  Finding 11.11.2026 (whole enrichments on main ed95b5bd2, WebGPU, 21:13): 'the comparison frame shows BOTH the old and the prime giraffe ... (point 1498)' failed with pre.ok false and the prime giraffe not found. Point 1498 is closed, so no open point owned the red. Player impact: none measured; the red blocks a green whole enrichments run.
  Final state: the giraffe comparison staging finds and frames both the elder and the prime giraffe on both backends, and the check still fails when either is absent from the frame.
  Test: `npm test -- enrichments` (the 1498 elder-versus-prime section) green on WebGPU and WebGL 2, with verification/1498-elder-vs-prime-giraffe.png picture-checked.
  Bundle: Tierverhalten.

- [ ] 1537. Frame 130-crocodile-lunge shows no crocodile on either backend
  Defect: after the crocodile staging rebuild (point 336) the enrichments frame `130-crocodile-lunge`
  aims at calfAt, but at the shutter no crocodile is visible: canoe and two giraffes on the bank, no
  lunge (verification/130-crocodile-lunge.png, WebGPU and WebGL 2, main 02e419de0, full enrichments
  runs 18.11.2026). The frame passes while missing its declared subject (CLAUDE.md §7.2), so it
  can back a false approval of the lunge staging.
  Done when: the frame holds the lunging crocodile wholly on screen at the shutter on both backends
  (closer camera or a shutter tied to the lunge pose), and a check asserts its projected presence.
  Test: Playwright enrichments section crocodile-ambush on both backends, picture-checked.
  Source: boundary picture check of point 336, 18.11.2026.
  Bundle: Tierverhalten.

- [ ] 1538. The limping straggler's heal check goes red on a full WebGPU wildlife run
  Measured 18.11.2026 08:59 on main after the 364 landing, full wildlife on WebGPU: 25 pass, 1 fail —
  'the limp heals on its window and the pair is back with its herd (point 363)' with healed/back true,
  gap 8.1 (gap0 14), parentBeside 1.52. The WebGL 2 full run was then refused by the ladder until
  --section=straggler goes green, so 364's covering wildlife run on both backends is still owed.
  Player impact: none directly; an unowned red keeps every full wildlife run from counting as coverage.
  Final state: the cause is named by measurement (a reunion distance the check reads too strictly, or a
  pair that really stays apart), the fix is made on that side, and --section=straggler passes on a
  quiet host over at least six runs on both backends.
  Test: Playwright wildlife --section=straggler on both backends, then the full wildlife run.
  Source: finding of the 364 session, 18.11.2026 08:01.
  Bundle: Tierverhalten.

- [ ] 1575. Walker-dust visibility check reds in the full polish-settlement pass while its section run is green
  Final state: `polish-settlement` judges walker-dust visibility against a still scene in the full pass as in its section run (the OFF-vs-OFF noise floor stays at the section level, or the comparison is made noise-robust), so the check reds only when the dust is actually invisible; the cause of the full-pass noise is named.
  Observed problem: full WebGPU pass on feat/1573 86d1f7296 (local/verify-logs/2026-11-22T21-30-21-089-polish-settlement.log): 'the dust is visible' FAIL, ON-vs-OFF 10.12 against OFF-vs-OFF 8.79 mean |ΔRGB| — the OFF-vs-OFF floor shows the scene was not still. `--section=walker-dust` then passed on main 0d8638c33 (2026-11-22T22-31-56-885) and on the same branch head 86d1f7296 (2026-11-22T22-34-39-610); 1573 changes only the DEV leak judge and its report.
  Test: the full-pass walker-dust block records its OFF-vs-OFF floor; a unit or section case pins the noise-robust comparison.
  Source: agent finding of 22.11.2026 22:07 UTC via the findings carrier; a red that holds landings (CLAUDE.md §2 finding intake). Related: 358, 1573.
  Bundle: Session- & Repo-Hygiene.

- [ ] 1634. Fire-shadows-off ring-stone check red on WebGPU in the settlement suite
  With fire shadows forced off, the ground behind a ring stone must not be darker than beside it — or the check must be charged to the point that owns its red.

  Observed: render-verify-guard 07.12.2026 19:00 — six recorded webgpu/polish-settlement runs red on 'fire shadows OFF (forced): the ground behind a ring stone is as lit as beside it', no cause recorded, no charge in scripts/render-verify-charges.mjs. Not caused by point 1633 (no settlement render change).
  Measure first: `throttle-probe polish-settlement --section=<fire section> --runs 8` on WebGPU, then attribute (product defect: a shadow still cast with fire shadows off; or a check/crop defect) before changing code.
  Final state: the check is green on both backends with the frame judged, or its red is charged to an owning open point with the cause named.
  Tests: the fire section of polish-settlement on both backends; Vitest for any changed shadow-toggle logic.
  Source: agent finding of 07.12.2026 18:00 UTC via the findings carrier (session unknown).
  Bundle: Testinfrastruktur.

- [ ] 1635. Full enrichments run: an earlier section leaves the journal open over the burning-grass frame
  MEASURED 07.12.2026 20:38 on WebGPU, full `enrichments` on main d65bb9e: frame `131-burning-grass` fails every fire probe (no flame at the front, front not brighter/warmer, scar not darker, no smoke) because the Journal panel is open and covers the right third where the front burns; the fire shows at its edge. The section alone ran green at 19:39.
  Final state: the burning-grass frame is captured with the journal closed in a whole-suite run; the check is green on both backends.
  Tests: full `enrichments` on both backends; frame 131 judged.
  Source: agent finding of 07.12.2026 19:38 UTC via the findings carrier.
  Bundle: Testinfrastruktur.

- [ ] 1050. Two picture checks went red on the polish lane in one night and neither has an
  owner (read 03.09.2026 out of `.claude/render-verify-state.json`). Both runs were
  webgpu/polish at compatibility level, on a DIRTY tree at `a9013987e`, and both also
  carried the Vite optimize-dep 504 that point 939 owns:
  - 01:00:06Z — "bambara-village (wet): the boundary ground crop could be measured",
    detail "crop off-frame", section `settlement-edge`.
  - 01:27:16Z — "leaving after several settlement visits stays fluid (point 96)", detail
    "3683 ms", section `travel-panorama-capture`. In that same record the boundary-crop
    check was only SUSPECT — its retry came back green.
  The webgpu run at 02:09:51Z and the webgl run at 02:37:59Z were clean over 44
  screenshots each, which under point 640 closes nothing.
  WHY IT MATTERS: the two reds have different shapes and must not be waved through
  together. "crop off-frame" is a FRAMING failure and reads like a defect; "3683 ms" is a
  DURATION and reads like load. Neither has been separated from the host it was measured
  on, and an unowned red holds the render gate shut for every point that comes after.
  Final state:
  - Each red is decided on a measurement rather than on a later green: the throttle probe
    runs its own section on a quiet host (`node scripts/throttle-probe.mjs report
    --section=settlement-edge --runs 8`, and likewise `travel-panorama-capture`), and this
    point states the measured spread and the verdict — load or defect — for each.
  - A red the probe calls a defect is FIXED here; a red the probe calls load keeps its
    charge, with the measurement that earns it written down.
  SEEN AGAIN 07.09.2026, on the CORE lane this time and in the same pair: `bambara-village
  (wet): the outside ground crop could be measured — crop off-frame` at 05:03:34Z and `leaving
  after several settlement visits stays fluid (point 96) — 3292 ms` at 04:36:58Z, both webgpu/
  polish at bd050ddf8. Neither could be charged: this table scopes EVERY WebGPU entry to the
  compatibility level, and both runs recorded no level at all. Both runs were also aborted by
  that session on a host it had itself polluted — the 04:36 log says so in its own words ("the
  machine is busy … its timing verdicts do NOT count as evidence") and names the leftover dev
  server — and the cleaned re-run at 05:17:36Z was green over 44 screenshots. So the sighting is
  recorded here and deferred, not charged; the probe this point owes now has a second lane to
  compare.
  Test: the probe's report for both sections, plus — for whichever turns out to be a
  defect — an assertion on the layer that can hold it.
  Criticality: medium — no player has seen either symptom, but the pair blocks the render
  gate, and the framing red may be a real defect nobody has looked at yet.
  Refs: .claude/render-verify-state.json (the runs @2026-09-03T01:00:06.905Z and
  @2026-09-03T01:27:16.220Z), scripts/verify/polish.mjs, scripts/throttle-probe.mjs,
  scripts/render-verify-charges.mjs
  Bundle: Session- & Repo-Hygiene.

- [ ] 1253. Picture sections that set a game condition by knob need a player-path counterpart
  Source: request deposited 01.10.2026 05:28 by session d17af0dd (findings carrier), cut from e9515346d.
  Lesson from point 1250: the 1245 polish section `villager-canoe` (scripts/verify/polish.mjs at 733e920) marked ROCK as heard (`g.hearUtterance(g.vocabulary.ROCK)`, justified as "a player standing here has met the rocks already") and cut the children's `roamSeconds` from 55 s to 8 s. Those two "spectator-time knobs" skipped exactly the two gates that left the boatmen and the children mute for over a minute after entry, so the suite was green while the player met a silent scene.
  Rule to record: a knob that only saves waiting time may stay, but whenever a test sets a GAME CONDITION by knob (a heard word, a skipped phase, a pre-seeded state, a shortened phase whose length decides what the player meets), the same behaviour also has a run that enters the scene the way the player does, with no knob turned — like the 1250 section at seed 2425147265.
  Final state:
  1. Audit the browser suites (polish, communication, and the others that write window.__balance or call store actions such as hearUtterance before measuring) and list every section that sets a game condition by knob.
  2. For each one, name its existing untouched player-path counterpart, or add one (an untouched entry plus a time-bounded assertion that the player meets the behaviour), or charge the gap to an open point.
  3. Write the rule once into scripts/verify/README.md (test strategy), next to the knob convention.
  Infrastructure freeze (CLAUDE.md §2) applies: NO new guard, hook or ledger field — this is test coverage plus one documentation rule.
  USER, verbatim:
  Assistant 01.10.2026: "Die Lehre daraus: Wenn ein Testknopf Zeit spart, darf er keine Spiellogik überspringen, sonst sieht der Test nicht mehr, was der Spieler erlebt. Jedes Mal, wenn ein Test eine Spielbedingung per Knopf setzt, muss es zusätzlich einen Lauf geben, der die Szene so betritt wie der Spieler. Soll ich das als Befund für den Batch einreichen?"
  user 01.10.2026: "Ja, mach das."
  Bundle: Testinfrastruktur.
  Criticality: medium — a knob-staged suite can stay green while the player meets a broken scene.

- [ ] 1662. Landing leaves no Erledigt card after settling the now-card
  Observed: landing 1661 (14.12.2026) — `land-point.mjs` step `board` settled the now-card first, then the
  synced audit failed with `erledigt-missing`; `board.mjs done|now|promote 1661` all refuse (no current-work
  or queue card), so no board command can write the Erledigt card. Reproduced by the next session, which had
  to insert the card into `.batch-dashboard.html` by hand before `board.mjs attest` passed.
  Impact: a real blockade of every landing's board step (infrastructure freeze exception).
  Final state: the landing writes the Erledigt card (with start – end meta) for the point it lands before or
  while settling the now-card, or `board.mjs done <N>` accepts a just-ticked point without a current card;
  `board.mjs attest` passes after a landing without hand edits.
  Verifiable: a Vitest case in the board core reproducing the landing order.
  Source: agent finding of 14.12.2026 15:25 UTC via the findings carrier, reproduced 14.12.2026 15:28 UTC.
  Bundle: Testinfrastruktur.

- [ ] 1651. Fill in the measures text of the point-658 done card
  The Erledigt card of point 658 ("Die Netzfreigabe muss den Neustart überleben") on the board shows only "-" under "Umgesetzte Maßnahmen". Replace it with 2-3 German sentences on what was done (merge 3f2647bac0, feat/658-egress-survives-restart):
  - TTL-aware egress refresher (scripts/egress-refresh.mjs + core) re-resolves the dynamic names at about half the shortest TTL into its own set egress-dynamic, entries time out after 15 min.
  - Armed by the container start path (batch-launcher --arm); every launcher tick revives a dead refresher.
  - Reads the domain list from the repository's .devcontainer/init-firewall.sh instead of the image copy.
  - Every failure is logged loudly (EGRESS FAILURE in .claude/egress-refresh.log); a DNS failure keeps the last entries for a bounded grace period.
  - The session start check reports an unreachable OpenAI lane.
  Done by the batch owner (board edit); no code change.
  Source: user request of 09.12.2026 15:57 UTC via the findings carrier (session unknown).
  Bundle: Chat & Tafel.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U56): Repair the 658 card, reject empty measures at close and check the generator's stale closing-status text on completed cards.
  Merged from point 1652 (verbatim):
    - [ ] 1652. Refuse placeholder measures texts when a card is closed
      `requireMeasuresText` in scripts/board-core.mjs (the `board.mjs done` refusal from point 1535) judges only presence, so a placeholder such as "-" passes (happened on the 658 card, 09.12.2026: 1 of 1114 done cards).
      FINAL STATE: `done` refuses a measures text that contains no real words, e.g. one made only of dashes, dots, punctuation or whitespace, or shorter than a few words. Refusal message as today, naming DONE_USAGE. A placeholder can no longer close a card with an empty "Umgesetzte Maßnahmen".
      This deliberately loosens the user order of 17.11.2026 ("only PRESENCE is judged — no content heuristic") at exactly this one point, by user decision 09.12.2026; update the comment at board-core.mjs ~2499 accordingly. No new mechanism: tighten the existing check only.
      VERIFIABLE: unit test in scripts/board-core.test.mjs. "-", "--", "…", " . " and a one-word text are refused; a normal 1-sentence measures text passes.
      Source: user request of 09.12.2026 15:57 UTC via the findings carrier (session unknown).
      Bundle: Chat & Tafel.
  Merged from backlog entry (verbatim):
    ## Erledigt-Karten des Boards behaupten pauschal ausstehende Abschlussarbeiten (14.09.2026)
    Über die Erledigt-Sektion läuft die Schablone „dieser Punkt ist zusammengeführt und
    abgehakt; die Abschlussarbeiten stehen noch aus" — gezählt mindestens acht Karten.
    Für 1087 und 1113 nachgemessen: kein lokaler Zweig, kein Remote-Zweig, kein
    Worktree. Die Arbeiten sind vollständig erledigt, die Karte sagt das Gegenteil.
    Es ist Generator-Verhalten, keine einzelne vergessene Karte: von Hand editiert stünde
    der Satz beim nächsten Publish wieder da. Board-Struktur wird nicht eigenmächtig
    geändert (Dashboard-Regel), deshalb hier gesammelt statt umgesetzt. Nebenbefund:
    dieselbe Sektion enthält transliterierte Umlaute (etwa „Haeuser"), die der
    Umlaut-Audit dort nicht prüft — er greift nur auf Aktuell- und Warteschlangenkarten.

- [ ] 1519. The board's slot line names why independently ready points are not started
  User message on the board chat, 14.11.2026 07:32 UTC: "1518 ist erledigt und trotzdem steht auf dem Dashboard \"2/3 Slots frei: Grund nicht messbar (unabhängig bereit: 348, 353, 354, 356, 357)\"."
  Measured 14.11.2026 08:33: after 1518 landed the board still says "2/3 Slots frei: Grund nicht messbar (unabhängig bereit: 348, 353, 354, 356, 357)". freeSlotReason in scripts/board-slots-core.mjs (~line 115) returns unmeasurable whenever free slots meet independent candidates, so 1518 never covered the most common state: room and ready points, but nothing started.
  Player impact: none in game; the board gives a non-answer to the main throughput question.
  Final state: in that state the line names the measured cause the batch is not filling the slot (e.g. batch lock held by a message responder/chat claim, no live batch session, context fence armed, serving-model or lane pause, CI wait, verify run holding the quiet machine, launcher not due), each read from its existing record (no new ledger fields, infrastructure freeze); only when none is measurable does "Grund nicht messbar" remain, and the finding then names the sources read.
  Test: Vitest cases in scripts/board-slots-core.test.mjs for each cause plus the residual case; a board-publish dry run on main shows a named reason for the current state.
  Source: user request f7555192, 14.11.2026.
  Bundle: unbundled.

- [ ] 1577. Pause reason names the spawned session's actual error
  Final state: when the autostart watchdog pauses the batch after repeated spawns without progress (RUNAWAY, `RUNAWAY_FAIL_LIMIT` in `scripts/batch-autostart-core.mjs`), the pause reason written to `.claude/batch-paused` — and therefore the dashboard and the batch-resume notice — names the last error line the spawned `claude -p` session printed, read from `.claude/autostart-run.log` (e.g. "Failed to authenticate: this login reached its time limit … Run `claude auth login`"); if no such line exists, the reason says so. No new mechanism: only the existing pause-reason text is extended.
  Observed problem: 23.11.2026 the batch stood still for about five hours (RUNAWAY pauses at 09:29, 11:15 and 13:31 Berlin) because the headless Claude login had expired; pause message and dashboard said only "spawn made no progress", the cause stood only deep in `.claude/autostart-run.log`.
  Test: Vitest case in `scripts/batch-autostart-core.test.mjs` for a spawn that died with an auth error line, plus the no-error-line case.
  Source: user request of 23.11.2026 13:18 UTC via the findings carrier, approved: "Ja, reih den Vorschlag mit der Pausenmeldung ein." Real blockade with operator impact (CLAUDE.md §2 finding intake).
  Bundle: Session- & Repo-Hygiene.

- [ ] 1648. Cross-vendor follow-up review of the egress refresher (658)
  Cross-vendor follow-up review of the egress refresher commits (point 658, range 2c6967621..415008b79, merged in 3f2647bac).

  All reviews of that range on 09.12.2026 between 04:43 and 04:46 UTC were done by Opus 4.8, a same-vendor fallback, because the OpenAI quota had run out overnight. The OpenAI lane is reachable again (measured 09.12.2026 11:21: api.openai.com HTTP 421, chatgpt.com HTTP 200).

  Done when:
  - The cross-vendor lane has reviewed the range through scripts/cross-review.mjs, and the result is recorded in .claude/mechanism-reviews.jsonl.
  - Every finding from it is filed as its own point or in docs/backlog.md, following the CLAUDE.md §2 finding intake.
  - The egress refresher is running again (node scripts/batch-launcher.mjs --arm). At session start it had not renewed for 321 minutes, while the launcher was re-armed.
  Source: user request of 09.12.2026 10:23 UTC via the findings carrier (session unknown).
  Bundle: Modell & Wächter.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U55): Remove the same-vendor review fallback and complete the pending cross-vendor re-review under the resulting routing rules.
  Merged from point 1649 (verbatim):
    - [ ] 1649. Drop the Opus 4.8 review fallback: review waits for Sol
      User decision 09.12.2026: "Opus 4.8 raus, Review wartet auf Sol".

      Target state:
      - The main-fallback role (Opus 4.8) is removed from every review chain in scripts/cross-review-core.mjs (REVIEW_CHAINS) and from the lane registry scripts/model-lanes.mjs (fallback record, EXECUTION_ROLES, cliKeys opus48). Legacy readers that only parse old ledger rows may keep recognising the name.
      - Review of work authored by Anthropic models (main or scarce): when the cross lane (Sol) is unreachable or out of quota, there is no hand-over to another Anthropic model. The review WAITS. The point stays unmerged with a recorded "waiting for cross lane" state, and the batch goes on with other work. It is retried once Sol is reachable again.
      - Work Sol co-authored keeps its role-swap review by an Anthropic model (crossAuthored chain without main-fallback).
      - Any doc, help text or test naming Opus 4.8 as a review fallback is updated or deleted.
      - This is a deletion/simplification under the CLAUDE.md §2 infrastructure freeze: no new guard or ledger field. Reuse the existing unavailable/retry state.
      Source: user request of 09.12.2026 10:26 UTC via the findings carrier (session unknown).
      Bundle: Modell & Wächter.

- [ ] 531. The spec documents still describe the old bird's-eye collision (found
  06.08.2026 while closing point 299, escalated by the building agent rather than
  guessed around). Point 299 added a settlement footprint to the bird's-eye
  collision and made a debug jump to an enterable place ENTER it, but the spec still
  describes the state before it.
  RE-MEASURED 20.08.2026, AND TWO OF THE THREE NAMED PASSAGES HAVE MOVED OR GONE.
  What still stands, unchanged: `design.md` §11 names the bird's-eye colliders as the
  large solid dressing (trees and boulder piles) and the wildlife only, with no
  settlement footprint. STRUCK is the `CLAUDE.md` §7.1 point 4 half — after the
  20.08.2026 cut that criterion carries only the pointer to `design.md` §11.1/§11.2
  and no "trees and animals" wording at all. The wording did not disappear, it MOVED:
  `docs/acceptance-criteria-detail.md` §4 now carries it, and that copy still omits
  the settlement footprint, so the third target is that file, not `CLAUDE.md`.
  ALSO STRUCK is the §21.3 premise: the jump-to entry there describes the picker's
  grouping and sorting and says nothing at all about which view a jump lands in, so
  there is no false claim left to correct — only the missing statement of the rule.
  FINAL STATE: `design.md` §11 names the settlement footprint among the bird's-eye
  colliders with its one-way rule, §21.3 states that a jump to an ENTERABLE target
  enters it while a jump to any other target stays a bird's-eye jump, and
  `docs/acceptance-criteria-detail.md` §4 matches. The evidence chain
  (`docs/acceptance-evidence.md` §4) was updated with point 299 and is correct.
  THE BUDGET STILL BLOCKS design.md, which is why this was not done in the same
  commit: re-measured 20.08.2026 it stands at EXACTLY its ceiling in
  `scripts/doc-budget-core.mjs`, 850 of 850 lines and 28,488 of 28,488 words, so not
  one word of the correction fits. `docs/acceptance-criteria-detail.md` has 2 lines
  and 17 words of room, which the shorter half may fit into. The words are won back
  by TIGHTENING prose in the same files — per the standing rule a blocked budget means
  shorten or merge, and raising a ceiling is the last resort and needs the user's
  agreement. If no tightening of comparable value is found, the point ESCALATES the
  ceiling question to the user instead of silently raising it.
  VERIFIABLE: the doc-budget guard green with both passages present;
  `scripts/verify/docs.mjs` no worse than the state its own filed point already
  records; a grep for "trees and animals" finds no bird's-eye collision passage that
  omits the settlement.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U8): Reconcile acceptance prose with the current collision rules and replace criterion 20's hand-maintained control count with its test reference.
  Merged from point 607 (verbatim):
    - [ ] 607. The evidence for criterion 20 names a control count that is two dozen short
      (found while delivering point 605). `docs/acceptance-evidence.md` §20 states that the
      completeness test pins "132 controls"; the debug menu now carries 158. The number was
      right when it was written and has not been maintained since, which makes the evidence
      chain read as current while it is not.
      FINAL STATE: the count is not written in prose at all. §20 names the TEST that pins the
      completeness (which is what actually holds the property) and states the count only
      where a machine keeps it true — or, if the number stays in the document, the sync test
      that already guards `docs/graphics-detail-levels.md` gains the same duty for this
      figure, so a drifted count fails the unit layer instead of quietly aging. The rest of
      `docs/acceptance-evidence.md` is swept for the same class of hand-maintained number in
      the same commit.
      IT DRIFTED AGAIN, measured 20.08.2026 (carried from the 10.08.2026 four-eyes work-order
      analysis, not a fresh finding): `docs/acceptance-evidence.md` §20 now reads "a COMPLETENESS
      pin names all 165 controls" where this point quotes 132 and the menu carried 158 when it
      was written. Three figures for one hand-maintained sentence, in ten days — which is this
      point's own thesis with a third data point under it. The fix is not to write 165 there;
      it is to take the number out of the prose or put a test in charge of it.
      VERIFIABLE: Vitest — the guard fails on a deliberately wrong count and passes on the
      real one; `npm run test:unit` green.
      Criticality: low — a documentation defect, but in the file the closing run reads as
      proof.

- [ ] 422. The beginner guide is full, and four lessons are still outside it
  (29.07.2026, found while doing the guide review the currency guard demands).
  `docs/analysis_de/vibe-coding-anleitung.md` sits at EXACTLY its budget — measured
  13.08.2026, 415 lines of 415 and 3677 words of 3677 (`scripts/guide-brevity-core.mjs`).
  The gate is right to hold it there: a beginner guide that grows without bound stops being
  read, and a full guide makes every new lesson pay for its place. FOUR lessons are still
  waiting, and each is a pitfall in the guide's own form:
  (A) changing WHERE or HOW something is delivered does not carry the old path's guarantees
  along, and what no test pins falls away SILENTLY — the page still loads, the tests stay
  green, only a promise no longer holds. Point 419 measured four such losses from one move.
  Its special case: logic living in a file version control does not track, which no test and
  no second model can see.
  (B) a mechanism defeats itself as soon as the rule is followed exactly (13.08.2026,
  retrospective §3.116): the handover's own prescribed follow-up counts as work and deletes
  the marker it just wrote — three times in one day — and a guard asked by hand, as the rule
  demands, blocks forever on an stdin that only the automatic call supplies. The test question
  belongs in the guide: what happens when someone follows the instruction to the letter, and
  what when they additionally invoke it by hand?
  (C) two rules block each other, so the helper can neither act nor stop (19.08.2026, the
  mechanism half is point 751): what one rule demands at the exit is what another forbids,
  and the helper repeats the same refusal instead of getting out. Its prompt: every lock
  needs an exit no other rule takes back — and if you find yourself repeating, that
  repetition IS the finding, not the answer. The entry is owed in FOUR lines: written out
  once, it cost 5 lines and 79 words over the budget and was taken back out because
  `guide-brevity-core.test.mjs` was the unit layer's only red and blocked every push — which
  is this point's forcing function doing its job, not a reason to skip the lesson. The
  reverted wording stands verbatim in commit 9b484e41 and is the draft to fold in, not to
  invent a second time.
  (D) a bar meant to stop a rejected state from returning was calibrated on the author's OWN
  intended layout and was therefore satisfied by exactly that rejected state (27.08.2026,
  retrospective §3.202, points 967/969): "at most two content rows" is what the rendering the
  user had rejected spends. A check derived from the intended solution measures the author's
  intention and not the user's complaint; it is compatible by construction with every rendering
  its author thought right. Its prompt belongs beside the existing »Fehlalarm behoben« entry,
  which is the same subject from the other side: calibrate a bar against the REJECTED state, and
  treat it as unfinished until a control that RESTORES that state fails it.
  DECIDE AND DO, in this order: (1) read the guide whole and judge which existing entry is
  now the WEAKEST — the budget is a forcing function, so a new lesson earns its place by
  displacing one, not by widening the frame; (2) for (C) the cheapest displacement is
  already identified: MERGE it into the existing »Die Grenze spricht erst beim Aufhören«
  bullet, which is the same subject seen from the other side, and pay for the merged entry
  by tightening ~40 words of the neighbouring bullets; (3) only if genuinely nothing is
  weaker and nothing merges, raise both budgets deliberately in `guide-brevity-core.mjs`
  with the justification in the same commit, the way the doc-budget ceilings are raised —
  this is the LAST resort, not the first; (4) either way the new pitfall goes in with its
  prompt, in the guide's established form.
  VERIFIABLE: `scripts/guide-brevity-core.test.mjs` stays green (the real guide inside its
  budget), the guide contains the new pitfall, and `node scripts/retro-refresh.mjs
  --guide-reviewed` is re-attested afterwards.
  STRUCK 20.08.2026 (work-order review): the deadlock premise — "two mechanisms pulling
  opposite ways, with no path through". Two things took it back. The user withdrew the
  escalation generally on 10.08.2026 (point 621: where no tightening of comparable value
  exists, RAISE the ceiling in the same commit and justify it there), so step (3) above is
  a decision we may take rather than a question that stalls; and the path was walked this
  morning — commit 77d34781 paid a new pitfall out of six neighbouring entries instead of
  out of the ceiling. The 13.08. measurement is stale with it: the guide stands at 413 of
  415 lines and 3556 of 3677 words (measured 20.08.2026), so a small entry fits today
  without displacing anything. Everything else here holds: the lessons are still out
  of the guide, and (1)–(4) are still the order to work them in.
  NOTE: the guide currency was attested on 29.07. against the sources of that day; the
  review found this gap and could not close it, which is what this point exists for.
  ALSO OWED HERE (27.08.2026, found while landing point 969). Commit `2dbce90f` — the one that
  delivered lesson (A) into the guide and the retrospective — is already on `main` and carries a
  recorded DO-NOT-MERGE from GPT-5.6 Sol: a false-refusal imperative, no semantic enforcement of
  the new rule, and no retrospective edit. Nothing answered it, so `mechanism-review-guard`
  raises it at EVERY turn end, and until it is answered the rule COUNTS as enforced while it is
  not — which is the state that guard exists to prevent. Answer the three named defects and
  record the re-review at a commit that DESCENDS from `2dbce90`; a verdict on work that does not
  contain the fix answers nothing. This is part of the same guide work, so it is done in this
  point rather than in one of its own.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U4): Fit the outstanding lessons and the guide's size budget into one revision.
  Merged from backlog entry (verbatim):
    ## The beginner guide has no room left for a new lesson
    Reviewing `docs/analysis_de/vibe-coding-anleitung.md` against the sources of 09.09.2026, one
    pitfall it does not yet carry wanted in: *a numeric bar measured on a single sample* — it stands
    green for months and breaks under a change that does not touch the mechanism it judges, because it
    never held a property, only the luck of one world, one seed, one machine; the lesson is to measure
    the SHIPPED state over several samples before suspecting your own change. The entry does not fit:
    `guide-brevity-core.test.mjs` holds a hard ceiling and demands that both caps carry the guard's
    exact measured size ("no unearned headroom"), so any growth reads red. The entry was therefore
    taken back out; the class itself stands permanently in the retrospective as §3.252. To decide: the
    guide shortens an existing entry to make room, or the ceiling is raised once, deliberately. It does
    not grow quietly, and that is the intent.
  Merged from backlog entry (verbatim):
    ## The beginner guide is missing the ceiling a green run cannot show (13.09.2026)
    The retrospective's newest lesson of the same evening (§3.270) has no counterpart in
    `docs/analysis_de/vibe-coding-anleitung.md`: four CI runs of one branch died as "cancelled"
    because the `fast` job's 15-minute limit was consumed while every signal read green — the
    last two passing runs, one of them on main, left about fifteen seconds of headroom, so the
    next point adding any test at all had to fail, whichever one it was. The failure word names
    neither cause nor repair, and no retry heals it.
    The guide's existing duration pitfall ("Die gemessene Dauer von damals tötet den gesunden
    Lauf von heute") is the other side of it: a stored expectation killing a healthy run. The
    missing one is a healthy run hiding that it has nearly spent its limit — generalisable to
    any reader with a job timeout, which is why it belongs in the guide and not only in the
    retrospective.
    Measured price, 13.09.2026: the bullet as drafted costs 9 lines and 106 words, and the
    guide's ceiling IS the guard's exact measured size and only ratchets down
    (`scripts/guide-brevity-core.test.mjs`, "sets both ceilings to the guard's exact measured
    size"). So the room must be CUT elsewhere first, the way design.md paid for its
    speech-floor section. Drafted, measured, reverted in 55b12d04e's successor commit rather
    than left half-applied; non-blocking, because the guide is prose nobody's build reads.

- [ ] 184. Pre-tag hardening — a much stronger, systematic quality pass to reach a
  high-confidence bug-free state.
  User decision 19.07.2026, after a cluster of elementary-functionality bugs kept
  surfacing in play (178 vultures pop in; 179 a lion tunnels through parent + calf;
  180 elephants wedge at a shore; 181 skyline fauna float; 183 animals pop into the
  frame while driving) DESPITE point 173's quality push.
  STRUCK 20.08.2026 — THE GATE AND THE POSITION, not the method. This was written as
  pre-tag hardening running after 178-183 and gating the v0.2 tag; 178 to 183 are all
  archived done, `v0.2` is a shipped and frozen tag (point 663 treats it as frozen),
  and the release in preparation is `v0.3` (point 174). So the point no longer sits
  before a tag and gates nothing: it is a systematic hardening method that belongs to
  the current release's closing, and point 203 carries its extension.
  EXECUTION (user-approved 19.07.2026): run 184 with ULTRACODE (multi-agent
  Workflow orchestration) on OPUS 4.8. Every stage runs at MEDIUM effort — the
  July HIGH/xhigh split was superseded on 22.09.2026, when Medium became the tier
  for all Anthropic-lane work.
  The audit sweeps and the adversarial finding-verification are the reasoning heart
  — keep those on Opus 4.8. First step is the WebGPU lane (Pillar 3); it may be
  pulled forward if needed to verify a play-test fix (e.g. 181's likely
  WebGPU-specific float).
  WHY 173 DID NOT CATCH THESE — the gap 184 must close: 173 hunted PURE-LOGIC test
  gaps and added ~90 VITEST tests. Vitest runs in jsdom — no 3D scene, no camera,
  no RAF wildlife, no rendering — so it is STRUCTURALLY BLIND to this whole class
  (pop-in, float, wedge, tunnel, unresolved drama), which lives only in the live
  browser scene. 173 ran the EXISTING Playwright checks (and tiered them) but added
  NO systematic, world-wide, CONTINUOUS invariant sweep; the existing browser
  checks assert SPECIFIC scenarios at SPECIFIC spots, and some measure by PROXY (a
  radius, a wall-clock wait) so they stay GREEN while the player sees a bug (183:
  the point-165 check is green at its Maasai spot while the real pop is elsewhere).
  And nobody ran ADVERSARIAL PLAY across the world — exactly how the user found
  them. So 184 attacks the LIVE-SCENE / EMERGENT / VISUAL layer systematically, not
  with more pure-logic tests. THREE PILLARS:
  PILLAR 1 — a CONTINUOUS-INVARIANT "long adversarial play" harness (the core new
  work; a new LARGE-tier suite, e.g. scripts/verify/invariants.mjs). ONE Playwright
  session drives a LONG scripted traversal that crosses EVERY region and biome
  (debugJumpTo between region waypoints, then drive with KeyW + turns while
  SWEEPING THE FULL STANDARD ZOOM RANGE 0.25-0.5 — both the closest 0.25 and the
  widest-standard 0.5, and points between — NEVER a debug wide zoom. BINDING (user
  19.07.2026): everything must work across the WHOLE standard-mode zoom range; a
  green result at only one level, or at a debug zoom, does not count — that
  praxisfremd-zoom testing is exactly what hid bugs the player saw (183). If point
  182 lands first, the standard range starts at 0.125), forces BOTH dry and wet
  seasons at each, enters/leaves
  several settlements, drives river corridors (the Nile end to end), and provokes
  the dramas (inject predators/calves/crocodiles as the existing checks do). EVERY
  FRAME it evaluates GLOBAL INVARIANTS over the live state
  (__wildlife/__camera/__player/__vegetation/__rivers), judged by PROJECTION
  (__camera.onScreen/ndc) and the SIM CLOCK (simTime), and FAILS with full context
  {simTime, invariant, species, pos, ndc} on the FIRST violation:
    I1 NO POP-IN — every animal is off-screen the frame it first joins the herds,
       land AND river, achievable zoom (178/183 class).
    I2 NO FLOAT — every rendered figure / silhouette / landed bird / dragged hull
       foot-y is at its ground/horizon anchor, |delta| bounded (181/128 class).
    I3 NO WEDGE — no animal/inhabitant with a move target stays within epsilon of
       its position past a bounded stuck window (180/155 class).
    I4 NO UNRESOLVED DRAMA — every started drama (caught calf, lunge, charge,
       vigil, mourning, trample, plunge) resolves within its window (179/121 class).
    I5 NO ANIMAL ON IMPASSABLE WATER/OCEAN outside the sanctioned water dramas.
    I6 NO BODY INTERPENETRATION beyond the design.md 19.5 separation threshold.
    I7 NO PREDATOR TUNNELING — a predator that reaches its victim resolves
       (catch/contact/drive-off), never passes through, dt-robust at a big clamped
       dt (179 class).
    Each invariant is ALSO a PURE predicate unit-tested in Vitest with crafted
    states, so the rule itself is testable and the live pass only wires it to the
    scene.
  PILLAR 2 — a SYSTEMATIC CODE AUDIT of the five recurring failure classes, run as
  SEVERAL PARALLEL SUBAGENT SWEEPS (the 173 analysis pattern, aimed at the
  scene/emergent layer), each READING its area and reporting findings WITH CODE
  EVIDENCE: (A) every spawn/despawn/seed/stream path gated by an ASSUMED RADIUS
  (viewR / fog.far / 100x-zoom / a hard-coded distance) instead of the projected
  frustum; (B) every wedge/pin site (water, terrain corners, buildings, props,
  bodies, settlement edges); (C) every ground/horizon anchor (feet vs centre,
  slope/scale lift, with/without a capture); (D) every catch/charge/lunge/
  swept-resolve for dt-tunneling and non-resolution; (E) every live check in
  scripts/verify/*.mjs judging "in view" by a radius or waiting by wall-clock
  instead of projection/sim-clock. Each confirmed finding is fixed and covered by a
  Pillar-1 invariant or a pure test; a non-trivial one may become its own TASKS
  point + atomic commit; small ones fixed inline. LOG every finding.
  MODEL DIVERSITY IN THE SWEEPS (user decision 20.07.2026; its model NAMES struck
  20.08.2026): the reason stands — the code was written mostly by one model, so a
  different-model auditor carries different blind spots and catches what the
  author-model is systematically blind to, and where budget allows a sweep is
  double-covered so two lenses overlap on the same area. The named mix of Opus 4.8 and
  Fable 5 agents is gone: CLAUDE.md §6 now routes authoring to Sol and Opus 5, gives
  Fable 5 only lane-tagged points and the first serving fallback, and leaves Opus 4.8
  as a serving fallback alone. Distribute the five sweeps (A-E) cross-vendor under §6.
  PILLAR 3 — an AUTOMATED WEBGPU LANE (the headless-WebGPU breakthrough,
  19.07.2026 — this replaces the old "manual checklist because headless can't do
  WebGPU"). PROVEN: WebGPU IS testable headless AND autonomously — launch SYSTEM
  Chrome (Playwright channel:'chrome') with --headless=new + --enable-unsafe-webgpu
  + --enable-gpu and navigate to a localhost (SECURE-CONTEXT) page; the game then
  runs on the REAL WebGPU backend (measured: __renderer.backend.isWebGPUBackend =
  true, webglFallback = false, a correct ~548 KB scene screenshot, ZERO console
  errors, on the NVIDIA GPU, no window). The old belief was a Playwright
  BUNDLED-Chromium limitation (its headless requestDevice fails), not a principle.
  BUILD a WebGPU LANE into the verify harness — a launcher switch: bundled-chromium
  / WebGL2 (as today) PLUS system-Chrome / WebGPU — and run the Pillar-1 invariant
  harness AND the acceptance screenshots on the WebGPU backend, ASSERTING the
  backend really is WebGPU (isWebGPUBackend, never a silent fallback). This catches
  the WebGPU-ONLY classes autonomously: the point-175 crown jitter, the reverted
  TRAA/SSR black-screen (pt.32), any backend-specific race. Keep the WebGL2 lane
  too (the game ships both). This is the FIRST step of 184 — Pillars 1-2 gain their
  real teeth once the invariants run on the actual WebGPU backend the player uses;
  and as the lane's own proof, try to REPRODUCE point 175's jitter headless on it.
  A tiny manual note remains only for what even the WebGPU lane cannot see (a
  subjective look call). Caveat: needs a real GPU + Chrome (present on the user's
  machine); flag if a GPU-less CI would fall back.
  BUILD NOTE (scoped 20.07.2026, from the harness): all ~15 verify suites currently
  launch their OWN browser with the identical line `const browser = await
  chromium.launch({ args: ['--enable-unsafe-webgpu','--use-angle=d3d11','--enable-gpu']
  })` — Playwright's BUNDLED Chromium, which silently runs WebGL2 headless despite the
  flags. So the lane is a small, mechanical refactor: (1) add scripts/verify/_browser.mjs
  exporting `launchVerifyBrowser()` that reads an env switch (e.g. VERIFY_GL) — 'webgpu'
  -> `chromium.launch({ channel:'chrome', args:['--headless=new','--enable-unsafe-webgpu',
  '--enable-gpu'] })`, 'webgl' -> today's bundled line — plus `assertBackend(page,'webgpu')`
  reading `window.__renderer.backend.isWebGPUBackend` and THROWING on a silent fallback
  (the guardrail); (2) replace each suite's launch line with the helper and call
  assertBackend right after the game first loads (after the initial waitForFunction
  (window.__game)); (3) in run-all.mjs (launchServer is at ~line 102) loop the suite runs
  over the backend dimension per the TIER DESIGN below and set VERIFY_GL. Do NOT hand-edit
  15 files ad hoc at the end of a session — this is Pillar 3's structured job (validate
  WebGPU-headless holds under FULL-suite load + determinism first, per conditions a-c).
  PROGRESS (20.07.2026, commit 4cc4049): step (1) DONE — scripts/verify/_browser.mjs
  built with launchVerifyBrowser (VERIFY_GL webgpu=system-Chrome+--headless=new /
  webgl=bundled+ANGLE, default webgl during roll-in) + assertBackend (throws on a
  silent fallback via __renderer.backend.isWebGPUBackend). Step (2) STARTED — settings.mjs
  is the first converted suite and the lane is PROVEN END-TO-END: settings runs the FULL
  suite on the REAL WebGPU backend under system Chrome (webgl default 30/0 unchanged;
  VERIFY_GL=webgpu ran with assertBackend confirming WebGPU — no silent fallback). FIRST
  CATCH (the lane's value shown immediately): under WebGPU the 5 lion-feed checks fail
  with ALL-ZERO animation values (head pitch 0, prey-side 0, stain scale 1.0) — the
  render loop is still cold in the checks' wall-clock window (WebGPU shader compile), a
  TEST-ROBUSTNESS gap (the point-177 sim-clock discipline not yet applied to settings'
  feeding block), NOT a game bug (the feed plays on real WebGPU hardware). REMAINING:
  make the timing-sensitive checks WebGPU-robust (wait for the render loop to warm /
  sim-clock the sampling), convert the other suites the same way, wire run-all.mjs's
  tiers over the backend dimension, then flip the default per conditions a-c. This is
  the flagship's determinism work — continue with fresh focus, not rushed.
  PROGRESS 2 (20.07.2026): the feed catch CLASSIFIED as TIMING and fixed WebGPU-robust
  (poll for the depiction; commit a10607f) — settings 30/0 on BOTH backends. Then the
  four biggest/most-diverse suites are on the lane: settings (first-person), enrichments
  (wildlife — 202/0 on WebGPU FIRST TRY, the point-177 sim-clock already hardens it,
  commit 7d48fb6), flow (core loop — 32/0 on WebGPU) and collision (settlement, commit
  6a12035). collision surfaced 8 more timing-class catches: 7 EJECTIONS (push from a
  collider centre to the surface) starved by a fixed pushFrames on the slower WebGPU
  frames — fixed with a poll-based pushUntilClear (webgl 20/0, webgpu ejections pass).
  The PATTERN is now clear and repeatable: render-loop-driven behaviour read via a
  fixed wall-clock window fails on WebGPU's colder/slower headless frames; the fix is
  always to POLL for the behaviour (never a bigger fixed wait — a naive settle bump to
  fix the 8th catch, the chief-hut door LATCH re-arm, let a walker drift onto a door
  standpoint and flaked webgl, so it was reverted). OPEN Pillar-3 items: (i) the
  collision operable check needs a proper latch-aware / walker-robust poll rework so
  the chief-hut door opens on WebGPU without perturbing webgl (currently webgpu 19/20);
  (ii) convert the remaining 9 suites (events/health/voice/i18n/polish/gamepad/
  handwriting/touch/preview) applying the same poll pattern to any timing-class catch;
  (iii) wire run-all.mjs's tiers over the backend dimension; (iv) flip the default per
  conditions a-c. The lane itself is comprehensively PROVEN; the rest is the systematic
  grind — fresh focus.
  PROGRESS 3 (20.07.2026, commits 4c41447 + 2b16df0): ALL 12 DEV SUITES converted to
  the lane (settings/enrichments/flow/collision/events/health/polish/voice/i18n/
  gamepad/handwriting/touch — only preview, the prod-build suite, is left). webgl green
  across all (the default is unchanged). On WebGPU: settings/enrichments/flow/events/
  health/i18n GREEN; the timing-class catches fixed via the poll pattern were the feed,
  the 7 collision ejections and the vulture-circling check. The remaining WebGPU
  catches are ALL the SAME timing class and now clearly a SYSTEMATIC rework rather than
  one-offs: (a) the input-driven suites gamepad (5)/touch (3)/voice (1)/handwriting
  read moved 0.00 / yaw 0.00 / hang because synthetic input -> render-loop movement is
  not processed in a fixed wall-clock window on the slower/colder WebGPU headless
  cadence — every such check must POLL for the movement/yaw/interaction to happen; (b)
  the collision operable chief-hut door (latch re-arm — a naive fixed-settle bump
  traded it for a webgl walker-drift flake, so it needs a latch-aware/walker-robust
  poll); (c) the polish "direct enter falls back" capture reads active true and STAYS
  true past a 15 s poll — a DEEPER, non-timing WebGPU finding (a panorama capture
  persists on a direct place->place enter on WebGPU where WebGL2 falls back), to be
  investigated (real capture-caching difference vs a test-ordering artifact). NEXT
  (the flagship's core, fresh/deliberate — ideally the Ultracode workflow the user
  approved for 184): (1) systematically poll-ify the input/RAF checks + the operable
  rework; (2) investigate the polish capture finding; (3) convert preview + wire the
  run-all tiers over the backend dimension + flip the default; (4) Pillar 1 (the
  continuous-invariant harness) and Pillar 2 (the audit sweeps) — still untouched, the
  bulk of 184's original scope. The WebGPU lane (Pillar 3's foundation) is DONE and
  PROVEN; what remains is the methodical determinism rework + Pillars 1-2.
  PROGRESS 4 (20.07.2026, commits 83f7682 + b45ade8): the SIMPLE timing class is now
  fixed and its poll pattern proven — gamepad's 5 input checks (stick/yaw/journal/
  interact) were poll-ified with two reusable helpers, holdAxesUntil (hold a stick and
  poll the check's own condition, then centre) and pulseButtonUntil (pulse a button on
  clean edges until its effect lands), and gamepad is now 9/0 on BOTH backends;
  handwriting's WebGPU HANG (a bare .entry.writing click waiting on actionability) was
  removed with a force+timeout+catch click (now 9/1, was a hang). But the OTHER input/
  RAF suites turned out to be DEEPER, system-Chrome-specific findings, NOT the simple
  timing class (a poll fix for touch made it WORSE and was reverted): (a) touch — the
  CDP Input.dispatchTouchEvent injection produces NO movement at all under system
  Chrome + WebGPU (holding the finger through a 15 s poll still read moved 0.0), so it
  is a CDP-touch/system-Chrome incompatibility, not frame starvation; (b) voice — the
  Kokoro TTS never reaches the speaking state under system-Chrome-WebGPU, so its
  300000 ms speak-state waits hang the suite; (c) handwriting's click-to-finish still
  fails (9/10); plus the earlier (d) collision operable chief-hut latch (19/20) and (e)
  polish capture-persistence. These five are genuine investigations (system-Chrome CDP/
  TTS quirks vs real issues), NOT quick polls — do them deliberately, not rushed. So
  the honest 184 state: Pillar 3's lane + the tractable timing-class rework are DONE;
  the deeper findings (a-e), preview + the tier wiring + default flip, and Pillars 1
  (invariant harness) and 2 (Ultracode audit) — the bulk of 184's original scope —
  remain, best as a fresh/deliberate effort.
  PROGRESS 5 (20.07.2026, commit 50ea09d): preview (the prod-build suite) routed
  through launchVerifyBrowser too — ALL 15 verify suites now use the shared lane
  launcher; the webgl default is byte-identical so the normal regression is unchanged
  (preview has no DEV __renderer, so no assertBackend — its WebGPU validation goes with
  the tier wiring). READ-ONLY PREP for the touch finding (a): the virtual stick
  (src/ui/TouchControls.tsx) drives movement through POINTER events — onStickDown does
  setPointerCapture(pointerId) and records the origin, onStickMove fires setTouchStick
  ONLY when `stickPointer.current === e.pointerId`. So the likely reason CDP touch
  produces no movement under system-Chrome-WebGPU is a pointer-synthesis difference:
  the touchStart/touchMove may synthesise INCONSISTENT pointerIds (so onStickMove's id
  guard rejects the move), or setPointerCapture rejects the synthetic id, or the hit
  test misses .touch-stick. Confirming needs LIVE instrumentation on system Chrome
  (log the pointerId/target reaching onStickDown vs onStickMove) — not a read-only
  deduction and not a blind poll; do it deliberately.
  PROGRESS 6 (20.07.2026): tried the live pointer diagnostic but run-all.mjs FILTERS a
  suite's stdout to the PASS/FAIL lines, so a console.log('PTRDIAG …') is dropped —
  seeing it needs a DIRECT run against a standalone dev server (extra plumbing). The
  KEY insight makes that unnecessary for the resolution, though: the exact pointerId
  cause does not change the outcome. touch's arm TAP (touchStart+End) works but its
  stick/drag (touchStart+MOVE) does not, and voice's TTS never reaches the speak state
  — both are system-Chrome-HEADLESS limitations (CDP touchMove/pointer-capture and the
  Kokoro WASM speak-state), not game bugs. RESOLUTION (a user tier-design call, flagged
  in the dashboard's "Von dir zu klären"): run touch + voice WebGL2-ONLY and the other
  13 on WebGPU+WebGL2 — legitimate under condition (a) (the WebGL2 fallback is tested
  regardless), but it DEVIATES from "GROSS = all suites on both backends", so it needs
  the user's ok (or the alternative: a deliberate workaround — synthetic pointer events
  for touch, an alternative TTS speak detection for voice). This resolves findings (a)
  touch and (b) voice into a tier decision; (c) handwriting click-finish, (d) collision
  operable latch, (e) polish capture-persistence remain smaller investigations.
  DIRECTION (user 19.07.2026, "run all browser regression on WebGPU?"): make
  WebGPU the PRIMARY/default browser-regression lane — it matches what the player
  runs and catches the WebGPU-only class across the WHOLE suite, not just a special
  test. THREE conditions before flipping the default: (a) KEEP a WebGL2 lane — the
  game ships the WebGL2 fallback for WebGPU-less hardware (CLAUDE §3), so it must
  not go untested (at least a smoke subset every run, the full suite periodically);
  (b) VALIDATE DETERMINISM FIRST — a backend switch shifts every check's render/RAF
  timing profile (incl. the ~15 s WebGPU cold-load stall, App.tsx), and since 177
  is entirely about timing determinism, confirm all ~200 checks stay green AND
  flake-free on WebGPU across several runs before defaulting, or a new flake source
  replaces the old; (c) MEASURE THE COST — the per-launch WebGPU cold-load slows
  the regression; quantify it and, if steep, keep the fast WebGL2 lane for the
  quick everyday gate and run WebGPU on the LARGE tier. Also revisit the
  __ttsForceWasm hook (CLAUDE §3): with a real WebGPU device present, decide
  whether the voice suite still forces WASM (the render-WebGPU vs onnxruntime-
  WebGPU GPU-process contention, point 117) or exercises the WebGPU voice path.
  TIER DESIGN (user 19.07.2026): SMALL runs the current small-tier suite set (point
  173's fast low-flake subset — same suites, same count) on WEBGPU, plus one WebGL2
  SMOKE test (init + a render screenshot + one core flow, so a grossly broken
  fallback is caught). LARGE runs ALL browser suites on BOTH backends — once on
  WebGPU, once on WebGL2 — plus the prod preview. Vitest stays the fast
  backend-independent inner loop. Prerequisites: 177's determinism landed and the
  suites proven green AND flake-free on WebGPU; measure the per-launch cold-load
  cost. Updates CLAUDE §5, scripts/verify/run-all.mjs and scripts/verify/README.md;
  the suite→tier map is unchanged — each tier gains a backend dimension.
  THE TIER DESIGN ABOVE IS DELIVERED AND IS STRUCK FROM WHAT REMAINS (verified
  20.08.2026): `scripts/verify/tiers.mjs` carries `DEFAULT_BACKEND = 'webgpu'` with
  `laneFor`/`WEBGL_ONLY_SUITES`, `run-all.mjs` re-invokes itself per planned backend
  pass through `planBackends`, and CLAUDE.md §7.2 states the everyday WebGPU lane, the
  complete WebGL 2 lane on LARGE and the touch/voice routing to WebGL 2 as settled
  rules — so Pillar-3 items (iii) tier wiring, (iv) default flip and the touch/voice
  question PROGRESS 6 left for the user are all closed. What is still open in Pillar 3
  is only the three deeper findings: (c) handwriting click-to-finish, (d) the collision
  operable chief-hut latch and (e) the polish capture-persistence.
  ACCEPTANCE: (1) the invariant suite (Pillar 1) exists, covers I1-I7 across the
  WHOLE standard-mode zoom range (0.25-0.5, both ends, NEVER a debug zoom — the
  user's binding 19.07.2026 addition specifically for 184), and is GREEN across at
  least THREE consecutive LARGE runs with NO rotating flakes (sim-clock/projection
  throughout); (2) every audit finding (Pillar 2) is fixed
  and regression-covered; (3) the full LARGE regression is green 3x flake-free; (4)
  the WebGPU lane (Pillar 3) runs the invariant harness AND the acceptance
  screenshots on the REAL WebGPU backend (isWebGPUBackend asserted, no silent
  fallback) and is green, with any residual manual-only item named; (5) a written
  summary of what was
  audited, found, fixed and the residual risk. Docs: quality/process point; adds a
  CLAUDE 7.1 verifiable line for the new invariant suite and updates the CLAUDE 5/7.2
  test architecture; the 172/177 disciplines. (Requested 19.07.2026 — "be
  significantly more thorough". The "only THEN the v0.2 tag" ordering was struck
  20.08.2026 with the gate above.)
  PILLAR-2 FINDING LOG (read phase complete, harvested 20.07.2026; full "why"
  texts in the workflow journal wf_716721d3-a95). 51 deduped findings; the
  agent-verify phase was stopped on the user's token concern — each finding is
  verified INLINE at fix time instead. Disposition: 3 filed individually
  (Wildlife 736 → 187 croc-under-surface; Wildlife 3454 → 194 claim-steal;
  Wildlife 3614 → 188 leave-no-deadline, matches the user's ocean-pacing
  report); game-code groups → 195 (radius-not-frustum spawn/despawn: Wildlife
  3441, 3386, 1462+1465, 1084, 3432 + wildlifeBehavior 628, 282), 196
  (bed/ground-anchor depictions: Wildlife 2806, 2751, 2282, 913), 197
  (drama-state exclusions/gating: Wildlife 2091+2092, 3048, 2056, 2136, 1978,
  3340), 198 (PlaceLife 764 nudge failure), 199 (canoeDrag 152 pitch-clamp
  drift); the 26 verify-SCRIPT robustness findings (wall-clock/radius in
  enrichments 753, 928, 946, 969, 1058, 1092, 1141, 1146, 1292, 1671+1690,
  1973, 2375, 3027, 4071, 4102, 4182, 4544, 4611, 4756, 5335; polish 270;
  settings 183, 277; flow 242; voice 56; touch 75) → 200.
  Merged by point 1673 on 17.12.2026 (four-eyes triage, docs/triage-1673/union.json U1): Use one pre-tag audit to review existing assertions, exercise visual and liveness probes, and fix stale checks. Keep the stability gate on image diffs.
  Merged from point 203 (verbatim):
    - [ ] 203. Extend 184 — a systematic visual + liveness bug-finder (user request
      20.07.2026: "Bugs wie die … sollten leicht für dich zu finden sein … Kannst
      du 184 dahingehend erweitern, dass es selbst viel mehr Bugs in der Richtung
      findet?"). ROOT CAUSE of the miss: the invariant harness checks POSITIONS
      (I1 pop-in / I5 ocean / I6 interpenetration), but the whole recurring class
      the user keeps stumbling on is either RENDERED-GEOMETRY-vs-terrain (187 croc
      submerged, 202 vultures clipping, 190 Lake Edward floating, 185 scavenger,
      196 drinkers) or LIVENESS (188 predator pacing, 201 calf stuck, 193 idle
      standoff, 191 foreign family) — neither systematically swept. THREE additions,
      all cost-light (NO agent fan-out — pure/live checks + me inspecting
      screenshots in the main loop; the point-200 token concern applies):
      (A) ANCHORING INVARIANT — the highest-value one. A render hook exposes, per
      rendered animal/bird/prop each frame, its world (x,z), the LOWEST point of its
      POSED+SCALED mesh (bounding-box min-y after the live pitch/roll/scale — for a
      bird that means the pecking head and the spread wing tips), and a support
      point. A driven sweep over all regions asserts for every rendered thing: its
      lowest point is NOT below the sampled ground at its footprint (no clip — sample
      under the wing/limb EXTENTS, not just the centre), it is NOT far above the
      ground with nothing under it (no float), and a water-dweller sits at the
      rendered water SURFACE (no submerge/hover). This single check catches
      187/202/190/185/196 and their future recurrences.
      (B) LIVENESS INVARIANT — the deferred I3/I4 generalised. Over a long driven +
      staged observation, track each actor's position and state; flag any actor in a
      LIVE state (a hunt mode, a leave, a chase-victim, a caught, a finished feed)
      whose position is FROZEN (variance ~0) or OSCILLATING (paces a short segment)
      past a calibratable deadline, and any predator within touch range of LIVE prey
      where for a window neither engages nor flees. Catches 188/201/193 and kin.
      Extend (A) to STATIC water bodies too: every lake sheet / marsh fan sits at or
      just above its own bed and no edge vertex hangs over the lower neighbouring
      terrain (retro-catches 190 Lake Edward, 189 Sudd) — the same geometry-vs-terrain
      idea applied to the placed water, swept over all 8 lakes + the natural sites.
      (C) VISUAL SCREENSHOT SWEEP + INSPECTION — the catch-all for what the
      invariants do not anticipate, done the way the USER finds them but
      exhaustively: drive to a diverse set of spots and STAGE each drama (hunt,
      rescue, crocodile, trample, drink, flood, each biome/season), screenshot each,
      and VISUALLY inspect every image for anomalies (buried / floating / overlapping
      / mis-posed / wrong-looking things). Each anomaly → verify against the code →
      file a real one as its own point + fix. Keep a checklist of scenes so the sweep
      is repeatable and grows.
      KEEP THE VIRTUAL EYES OPEN FOR "LOOKS-WRONG" ODDITIES (user directive
      21.07.2026): the inspection must catch not only functional bugs but things that
      are functionally FINE yet look WEIRD to a human eye — the aesthetic/plausibility
      class the user keeps spotting: the stepped coastline (209), the sea-arm poking
      into the desert (210), a river that stops short of the sea with a beach gap or a
      notch punched in the water (211), and any similar "it works but it's ugly/odd"
      artefact (jagged edges, seams, holes, mismatched scale/colour, an object that
      reads wrong even though nothing errors). These pass every functional check, so
      ONLY the eye finds them — treat "does this look right to a human?" as a
      first-class question on every frame, and file each real one as its own point.
      (D) CROSS-SYSTEM / TARGETING SANITY — the class where a reaction or event fires
      for the WRONG actor or situation (derived from the past reports 162 a flock
      descends on a family the parent just SAVED, 168 carrion not shown when it
      should be, 191 a foreign family chases the hunter, 194 the lion claims the
      crocodile's prey). Invariant: every emergent system OWNS a unique actor (no two
      claim one — the 194 seam), and every reaction is KEYED to its correct trigger
      (only the victim's OWN parent charges/shields; a kill-flock forms only over a
      real feed or remnant; a scavenger commits only to an unowned carcass). Track,
      each frame, the (system → actor) map and the (reaction → trigger) link across a
      driven + staged run and assert no shared claim and no mismatched reaction.
      (E) VISIBLE-EFFECT / "the picture, not the uniform" — the point-147 lesson made
      a standing check (three rounds of uniform-level checks once passed while the
      player saw NOTHING; also 143 rain inside a settlement, 144 plants change,
      164/167 season/rain transitions): for each state toggle (season month, rain,
      flood, harmattan, fire, dress, dry-season bleach) assert the RENDERED frame
      changes measurably in PIXELS between the two states at a spot that should show
      it, AND that the state does NOT leak where it must not (no rain in a rainless
      desert, the season is the PLACE's not the traveller's). Pixel-diff based, a
      small fixed scene set. Retro-catches the whole "passes numerically, invisible
      on screen" family.
      (C) IS THE PRIMARY NET, NOT A FALLBACK (user insight 20.07.2026: "Es kann nicht
      sein, dass ich eine Minute zufällig drauf los laufe und mir direkt mehrere Bugs
      ins Auge springen, obwohl du gerade eine aufwändige Härtung vorgenommen hast").
      The invariants only find what I THOUGHT to check; the game is visual + emergent,
      so the reliable net is to LOOK at it the way the user does — but exhaustively.
      Make (C) a DENSE, standing, repeatable sweep: a grid of locations (each biome,
      each named place + landmark, coasts, river banks, lakes, the graveyard) × a set
      of staged situations (each drama, drink/bathe, flood, fire, each season/weather).
      CRITICAL (user 20.07.2026): a jump to a spot is only the POSITIONING — most bugs
      appear only while MOVING and OVER TIME (pop-in, plants jumping, the predator
      pacing, the calf snagging while it flees, streaming/edge artefacts). So at each
      spot DRIVE (hold a walk, and also a longer traverse across the region) and
      capture a FILMSTRIP of frames along the path, and LET the emergent dramas play
      out — capture a temporal SEQUENCE over several seconds, not one static shot. The
      static shot serves only the anchoring class; the driven filmstrip + the drama
      sequence are what catch the movement/emergent bugs. I VISUALLY inspect every
      frame (and the frame-to-frame deltas) for anything that looks off, logging each
      anomaly. Aim for the coverage a human would need hours of play to hit.
      TIME AXIS (user 20.07.2026): the sweep also varies the CALENDAR — MONTHS and
      YEARS (1890-1895) — and checks the weather/season effects AND THEIR TRANSITIONS
      are correct at the right place: harmattan Sahel Jan-Mar vs Aug, Atlas snow Feb
      vs Jul, the Nile flood crest Oct vs low Apr (at Aswan), the Okavango flood in
      the local-dry Jul vs Jan, equatorial ice, hail only in a heavy storm, the
      rinderpest years vs a clear year, the dry-season bleach vs the wet green, and
      the border-easing of rain (167). Sample intelligently — each feature at its
      PEAK month and an OFF month at its OWN location, plus a couple of stepped
      transitions to see the ease-in — not the full month×place cross product.
      BACKEND AXIS: run the whole sweep on BOTH WebGL2 AND the real WebGPU (the
      system-Chrome lane) — some visual bugs are WebGPU-ONLY (175 crown jitter, 181
      silhouette float) and never show on the headless WebGL2 path the first pass
      used.
      FULL DIMENSION SET (thought through 20.07.2026 — the sweep varies ALL of these,
      sampled intelligently, not the full cross product):
       1. LOCATION (biome, named place, coast, river bank, lake, landmark, graveyard).
       2. SITUATION/EVENT (each drama: hunt/rescue/sacrifice/crocodile/trample/vigil;
          drink & bathe; the weather events: flood, fire, hail, lightning).
       3. MONTH (season/weather + the transitions between them).
       4. YEAR 1890-1895 (rinderpest years, the deadline stages, the flood cycle).
       5. BACKEND (WebGL2 + real WebGPU).
       6. MOVEMENT (static vs a driven filmstrip — the movement/streaming bugs).
       7. ZOOM — the big one: the pop-in / streaming / far-sheet / haze / flora-edge
          class is ZOOM-DEPENDENT (164/171/172/183). Sample the achievable 0.25 & 0.5
          AND the unlocked wide debug zooms up to the whole-continent view; a bug at a
          wide zoom is invisible at 0.5 and vice versa.
       8. SCENE/PERSPECTIVE — the other big one: everything so far is the bird's-eye
          TRAVEL scene, but the FIRST-PERSON SETTLEMENTS are a whole scene with their
          own classes (walker stuck 155/198, collision/clipping into walls 16, dense
          building fabric, inhabitants using dwellings, the §2.5 panorama + its
          wildlife 181, the skyline landmarks). Sweep each port + a sample of villages:
          walk around inside, press against walls, watch the inhabitants and the
          panorama. Also the bird's-eye ⇄ settlement TRANSITION.
       9. PLAYER STATE — the rendered traveller changes: canoe RIDDEN on water vs
          DRAGGED on land, the wound on the figure by severity, swimming chest-deep,
          the item-in-use glow, afflictions. Sweep the canoe on water AND land, a
          wounded figure, a swim.
       10. TIME OF DAY / SUN — if the sky/sun varies within a day (verify), sweep the
          lighting extremes; else note it is fixed.
       11. TRAVEL DIRECTION / CAMERA HEADING — the panorama capture is bearing-
          dependent (82/99); drive several headings.
      The two most important additions are ZOOM (7) and the SETTLEMENT scene (8) —
      neither was in the first pass, and both hide whole bug families.
      SAMPLING METHOD (user 20.07.2026 — the dimensions span a huge space that can
      only be grazed; a principled sample beats a sparse grid). Three ideas combined:
       • SPLIT BY COST. The automated invariants (A/B/D/E/F-N) are CHEAP (pass/fail,
         no human) — run them on a DENSE sample (many location×time×zoom points, even
         thousands). The VISUAL inspection (C) is EXPENSIVE (my eyes) — sample it
         SPARSELY but smartly, and reserve extra visual budget for wherever an
         invariant already flags something. This alone reallocates most of the space
         to the cheap axis.
       • TARGETED for CAUSALLY-LOCATED effects. Weather/season/flood/dress/rinderpest
         do not need a cross product — each effect lives at KNOWN coordinates. Drive
         the effect→coordinate map from docs/climate-1890.md and design.md §19.13:
         each effect at its PEAK month + an OFF month + one stepped TRANSITION, at its
         OWN place. Exact and complete for that family, ~40 cases, no combinatorics.
       • PAIRWISE (2-wise) COVERING ARRAY for the GENERIC dimensions (location,
         movement, zoom, backend, scene, player-state, heading). Empirically the large
         majority of bugs are triggered by ONE factor or the interaction of TWO — a
         covering array that hits every PAIR of dimension-values needs only ~dozens of
         cases (generate with IPOG/AETG-style greedy), not the full product, yet
         catches all 1- and 2-factor interactions. Generate the array in the finder.
       • RISK-WEIGHTED + ADAPTIVE on top. Over-sample the known-hot regions (coasts,
         water edges, the dramas, the exact user-reported spots) and the
         recently-CHANGED code; and DENSIFY around any anomaly a pass turns up (an
         invariant flag or a visual hunch) — a second, finer sample in that slice.
       NET: dense-cheap invariants + a pairwise+targeted+risk visual sample (~100-150
       inspected scenarios) + adaptive follow-up — good coverage at a feasible cost,
       instead of a false-comfort sparse grid. This is the honest answer to "why did a minute of walking beat
      the hardening"; A/B/D/E are the cheap automated first pass under it.
      MORE INVARIANT CLASSES (derived by thinking through what else can look wrong —
      the cheap automated complements to the visual sweep):
       - (F) FACING/ORIENTATION: a moving animal's rendered facing tracks its
         velocity (no walking backwards/sideways); a figure/sign/door faces a sane
         direction (doors already checked — extend to animals + props).
       - (G) SCALE/PROPORTION: every rendered thing is within its species/type size
         band; a calf is smaller than its parent; no giant/tiny outlier; a landmark's
         apparent size is plausible.
       - (H) STATIC-OBJECT OVERLAP: no two solid statics interpenetrate (buildings,
         rocks, large flora, props, landmark meshes) and no label overlaps a monument
         — the I6 idea applied to the non-animal scene.
       - (I) MATERIAL/COLOUR: no pure-black or magenta (missing-texture) pixels where
         geometry renders; no z-fight flicker on a static camera (temporal diff);
         colour plausible per biome (no snow in the desert, no bone-dry tropics).
       - (K) WATER CONTINUITY/FLOW: rivers stay one unbroken descending ribbon (no
         gap, no uphill run, flow direction matches the descent) — extend the pt-21
         checks with a monotonic-descent + flow-direction assertion.
       - (N) TELEPORT/FROZEN: no rendered thing jumps > a threshold in one frame (the
         179/183 tunneling/pop class, generalised); a MOVING animal's animation phase
         advances (no frozen T-pose).
      BUILD ORDER: (A) first (retro-catches the most, cheap), then (B), (D), (E), the
      cheap extras (F/G/H/I/K/N) as they fit, and (C) the dense visual sweep as the
      standing pre-closing pass — run the WHOLE finder before the final closing.
      Across all classes this would have caught the great majority of the past
      emergent-scene reports without the user ever seeing them. Run the whole finder BEFORE the final
      closing so the batch of finds is fixed in one push. Each real find is its own
      atomic point/commit. Docs: CLAUDE §7.2 gains the anchoring + liveness invariant
      suites; this is the pillar the harness was missing.
      DONE (A) 21.07.2026 — the anchoring tripwire is BUILT and it immediately paid
      for itself. Implementation: a throttled (~1/13 per frame) dev-only assert in
      the wildlife render loop compares each rendered body's height against the
      terrain sampled at its OWN anchor (a.x/a.z), tolerances −0.75·scale/+2.5·scale
      (buried/floating), exemptions exactly mirroring the water-sweep's drama locks
      (plus drink until 196) so scripted poses are never flagged; violations go
      through the 207(i) devAssert channel and fail ANY suite. A `grounded` gate
      (set on the animal's first water-sweep visit, which now HARD-sets the standing
      height instead of easing) keeps test-staged injections with hard-coded y from
      false-firing before their first sweep correction. WHAT IT CAUGHT (the real
      class bug, fixed in the same commit): movers carried STALE standing heights —
      every follow/flee/dodge/guard/charge/vigil step updated x/z but not y, so
      on any slope the whole background herd slowly sank into (or floated off) the
      earth as it drifted; the worst case was the ordinary calf-follow step (every
      background calf tails its parent). Fixed by making EVERY mover carry its own
      ground height (land only — water occupants belong to their dramas), including
      the two sweep-skipped rescue-parent walks (the land approach to a calf in the
      water and the escort back), and by refreshing the locally captured render
      height in the same frame a correction lands (no one-frame buried render on a
      long-dt hitch). Proof: enrichments 207 pass / 0 fail / 0 console-errors with
      the tripwire armed; build+lint+vitest+audit clean. (B)-(N) and the visual
      sweep (C) remain open above.
      READ IT AS THE INSPECTION HALF, and nothing more (carried 20.08.2026 from the 10.08.2026
      four-eyes work-order analysis, not a fresh finding): (A) is DELIVERED and standing in the
      code — the anchoring tripwire with its `grounded` gate and its buried/floating visits
      sits in `src/scenes/travel/Wildlife.tsx` and reports through the 207(i) assert channel —
      yet the block still reads as sixty lines of unstarted work in every context that loads
      the work order. WHAT REMAINS is (B), (D), (E), the cheap extras (F/G/H/I/K/N) and (C) as
      the standing pre-closing sweep; the (A) paragraphs are history and are not work.
  Merged from point 207 (verbatim):
    - [ ] 207. Additional finding methods that complement the existing audits (Pillar
      2 code, 203 visual/behaviour, 205 plausibility) and together lift coverage
      sharply (user request 20.07.2026). The existing net is designed-scenario
      invariants + an inspected visual sweep + static review; these orthogonal METHODS
      raise sensitivity a lot:
       (i) [DONE 21.07.2026] IN-GAME INVARIANT ASSERTIONS — built as
         src/systems/devAssert.ts (dev-only, per-code rate limit, console.error so
         EVERY suite's console-error gate fails on a violation, window.__assertLog
         for probes; 3 pure tests). First invariants live, piggybacked on the
         water-sweep slice at no extra pass: finite positions, the crossing/caught/
         croc-grip deadlines (I4 made loud). Proven silent across two full
         enrichments runs (207/0 incl. every staged drama). Extend the invariant
         set opportunistically as systems change. ORIGINAL: the biggest force-multiplier. Instrument the
         game code with DEV-MODE assertions that fire the MOMENT a rule breaks,
         ANYWHERE (no animal rendered below its ground; no NaN/Infinity position;
         every started drama carries a deadline; a lake sheet never below its bed;
         herd counts within bounds; nothing on impassable ocean). One __assert channel
         to the console → every test run AND every manual play session becomes a
         detector, not just where a test happens to look. Turns silent corruption
         loud. DO THIS FIRST — it multiplies every other test's and the user's own
         play's sensitivity at once.
       (ii) GOLDEN-IMAGE DIFFERENTIAL — cheap automated visual regression: bake a
         baseline of the 203 sweep frames; future runs DIFF against them and flag any
         unintended pixel change. A no-inspection alarm that a fix did not break the
         look elsewhere; complements the inspection-heavy sweep.
       (iii) PROPERTY FUZZING + DISTRIBUTION CHECKS — random-sample the state space
         (positions, months, states) and run the cheap invariants on thousands of
         random states (edge cases the designed grid misses); over a long run collect
         distributions (hunt directions, calf ratios, drama outcomes, spawn counts)
         and assert they are not degenerate (the 135/169 variety class).
       (iv) SOAK / ENDURANCE — fast-forward a LONG sim run with the invariants +
         assertions live, watching for leaks, herd ballooning, drama accumulation,
         slowdown, drift (bugs that only surface after long play, e.g. the 186 pin).
       (v) METAMORPHIC RELATIONS — checks needing no golden reference: a round trip
         A→B→A returns to the same state; the same scene at two zooms shows the same
         animals; month X and X+12 look the same; leave-and-re-enter is stable.
       (vi) AUTOMATED PLAYER-JOURNEY across seeds/strategies — extend the one E2E flow
         to many, asserting the goal stays reachable, the hint cascade always leads
         there, no softlock, the deadline beatable.
       (vii) CONSOLE/TELEMETRY MINING — scan every run's console for warnings / NaN /
         shader-recompile / dropped-frame / THREE-deprecation noise, fail on new ones.
      BUILD ORDER: (i) then (ii) first (highest leverage), the rest layer in over the
      finder. These join 203/204/205 as the pre-tag quality framework.
      READ IT AS (ii)-(vii), AND (ii) IS GATED (carried 20.08.2026 from the 10.08.2026
      four-eyes work-order analysis, not a fresh finding). (i) is delivered, by this point's own
      DONE record and `src/systems/devAssert.ts`, so the block is no longer a seven-part
      proposal. And the golden-image differential of (ii) may NOT simply be built: point 361's
      bug replay REJECTED it (`docs/picture-check-levers.md` — the quietest frame diverges
      27.81 % against a 0.75 % signal, and the buggy season diffs 91.60 % and would sail through
      a "did it change?" gate), and CLAUDE.md §7.2 admits the method only once
      `scripts/picture-stability.mjs <suite>` reports STABLE. 361 also handed this point the
      levers that survived as NEW controls rather than cheaper ones — the temporal-variance
      probe, fail-fast on `enrichments`, frame-reading pixel probes, a WebGPU-primary lane. So
      (ii) begins at the stability gate, not at a baseline bake.
  Merged from point 303 (verbatim):
    - [ ] 303. Code review of all changes since v0.1 — validate every test is still valid (user
      24.07.2026). QUEUE POSITION: first of the post-v0.1 review work — this stood as "the NEXT task after 224"
      until the user withdrew 224 on 20.08.2026, and it must not point at an archived number. Stale tests keep surfacing only as
      incidental findings (today alone: a strict type-check, heavy fuzz timeouts, and checks that
      ASSUMED pre-276 defaults — SSAO on, campfire shadows off — so they measured the wrong
      state; worst case is a check that stays GREEN while the feature is broken). Do a SYSTEMATIC
      review of the ENTIRE diff since the `v0.1` tag (code AND tests): for each area, does the
      test still assert what it claims, at a REACHABLE state, judged by the REAL signal — or has
      a later change made it stale / tautological / always-green? Focus classes: checks that
      assume a default a later point changed (the point-276 default flips are the template),
      pixel/screenshot thresholds calibrated against a since-changed look, and invariants a
      refactor turned into no-ops. Fix or re-validate each finding. METHOD: a COMBINATION of
      Opus 5 and Fable 5 (model-diverse review, the point-298 spirit) — the two models review the
      diff independently and cross-check findings. START ONLY AFTER the user's VS Code restart
      (so it runs on Opus 5). ANCHORS: `git diff v0.1..HEAD`, all `src/**/*.test.ts[x]` and
      `scripts/verify/*.mjs`. VERIFIABLE: a written report per reviewed area with a verdict
      (valid / stale→fixed), each stale test fixed with its correction. No player-visible text.

- [ ] 330. Full post-degradation assurance pass (user 25.07.2026, after three separate
  leftovers were found by chance:
  the board's broken umlauts, the board's inconsistency, and a whole night's work
  sitting unpushed on a feature branch). The user's verdict on the cleanup so far:
  incomplete. Do ALL of the following, in this order, and report each with evidence:
  (A) COMPLETENESS — prove that every piece of work exists on GitHub `origin/main`:
  no local commit ahead of origin (`git rev-list --count origin/main..HEAD` == 0 on
  every checkout), no stash, no untracked-but-wanted file, no remote branch holding
  work that main lacks, and the working tree clean; the deployed page builds from
  that same commit. (B) RESIDUE HUNT — sweep for further traces of the degraded
  session beyond the three already found: re-run the mojibake detector over EVERY
  text file in the repo (not just the board), diff main against the pre-degradation
  commit fd85464 file-by-file and justify every remaining difference, check for
  orphaned/never-referenced files added that evening, stale `.claude` state, and any
  test whose assertions cannot fail (the `expect(true)` class) anywhere in the
  suite. (C) FEATURE AUDIT SINCE v0.2 — for EVERY feature merged after the v0.2 tag
  (bafd9b2, 24.07 21:15): 262 orphan adoption, 273 walkable Giza site, 293 benchmark
  low-preset profiling, 305 LOW sun-shadows-off, 306 closing-completeness guard, 308
  dashboard-sync guard, 309 model tripwire, 313 dashboard consistency audit — judge
  the IMPLEMENTATION for plausibility (does it do what its spec claims, at the state
  a player/operator actually reaches?) and the TESTS for validity (would each test
  FAIL if the feature were reverted? does it assert the real signal or a proxy?).
  Use model diversity: a different model than the author reviews. (D) GREEN PROOF —
  a FULL CLOSING RUN, not merely a regression (user 25.07.2026: "the closing
  contains a full regression anyway"): all eleven steps of `scripts/closing-guard-core.mjs`
  (`CLOSING_STEPS`), driven with `node scripts/closing-guard.mjs --status` and
  `--step <id> --evidence "<proof>"` per step — the LARGE regression on a QUIET
  machine on BOTH backends being one of them, plus lint/audit, the dead-code,
  stale-doc, stale-comment and .md audits, the research-doc implementation
  sections, the graphics-detail-level doc, the §7.1 acceptance confirmation, the
  open-items list and the simplifications list. CLOSING FREEZE applies (CLAUDE.md
  §9): no parallel agent work may land while it runs — the in-flight bug agents
  must be merged or parked FIRST, and the closing then runs on the frozen main.
  Any red is either fixed or recorded as a known, justified exception with the
  user's ruling. (E) COHERENCE —
  does everything still fit together (user 25.07.2026)? Cross-check, for the whole
  current state: design.md and CLAUDE.md §7.1 against what the code actually does
  (every feature merged since v0.2 must be described where the docs describe its
  system, and no doc may still pin behaviour the code has left behind); the
  implementations against their tests (every §7.1 "Verifiable" clause names a test
  that exists and still asserts that clause); the research docs' implementation
  sections (peoples-1890 §8, climate-1890 §9, graphics-detail-levels) against the
  code they mirror; the dashboard against TASKS.md (already guarded — confirm the
  guard covers what the 25.07 audit found by hand); and the memory corpus against
  the rules actually in force. VERIFIABLE: a written report per section with the
  commands run and their output; the tick happens only when (D) is genuinely green
  and (E) reports no unexplained mismatch.

  PROGRESS 25.07 (main session): (A) done — 0 local commits ahead of origin/main,
  clean tree, no work-bearing remote branch left (13 fully-merged ones deleted on
  GitHub), the two remaining stashes identified as deliberately parked older work
  (a dead-session perf-bench edit 23.07, a picture-rejected coast attempt 22.07 —
  both pre-degradation, left untouched). (B) partly done — a repo-wide sweep of
  2305 text files found NO double-encoded text outside this guard's own source
  (a self-reference: the detector flagged the damaged sequences quoted in its own
  comment; rewritten so it no longer quotes them), and NO assertion-free test: the
  five candidates the sweep flagged all assert through helper functions
  (`fired()`, `foliageOf()`, `expectRise()`), i.e. scanner false positives. Still
  open in (B): the file-by-file diff against fd85464 and the orphaned-file check.
  (B) COMPLETED 25.07: the file-by-file diff against fd85464 (excluding the
  screenshots) shows 16 differences, every one of them accounted for as today's own
  work — the model tripwire, the dashboard audit, the guard wirings, the two
  analysis docs, the queued points and the deliberately kept closing-state; nothing
  unexplained remains. The orphan scan over all 61 scripts found exactly one never
  imported file, `scripts/check-deployed-benchmark.mjs`, which is a deliberate
  manual tool (documented "Usage:" header, point 277) and not debris. A
  model-diverse review of the two guard commits merged this morning
  (closing-guard fixes + dashboard-sync wiring) additionally verified: the reverted
  Haiku files are byte-identical to the pre-degradation state, the three stub files
  are absent, no merge artefacts remain, and the retained closing-state cannot
  pre-satisfy the tag gate (it is keyed to a different commit; `--status` reports
  0/11 at HEAD). That review's own findings are queued as point 331.

  STRUCK 20.08.2026 (work-order review): the opening freeze, "nothing new starts until
  this is 100 % green". It has not been in force for weeks — hundreds of points have been
  opened and landed since 25.07. — and a clause nobody honours only teaches that the work
  order may be ignored. The pass itself STANDS, without the freeze: (A) and (B) are done
  above, and (A) is now held continuously by `branch-hygiene-guard` and `ci-status-guard`
  rather than by a one-off sweep, so a re-run of (A) is a confirmation, not a hunt.
  (C), (D) and (E) are still owed as written.

- [ ] 1565. Benchmark restore checks go red after the measurement dies under load
  Observed 20.11.2026 (local/verify-logs/2026-11-20T23-02-51-263 and 23-22-27-955, startup..benchmark,
  both backends): benchmark 44 pass / 6 fail, all six the `restored:` checks (ssaoEnabled, travelZoom,
  travelSpeed, seed, day, Math.random) — the teardown read unrestored state after the measurement died
  on a machine busy with leftover point-507 vite servers.
  Final state: the benchmark restores the player's settings and game state even when its measurement
  dies mid-run (restore in a finally path); first re-run `benchmark` alone on a quiet machine on both
  backends to confirm the reds hold before changing code.
  Player impact: a benchmark that aborts leaves the player's settings, seed and day overwritten.
  Test: Vitest for the restore-on-abort path; `benchmark` suite on both backends.
  Source: agent finding via the findings carrier, 21.11.2026 01:06 UTC.
  Bundle: Steuerung & Performance.
