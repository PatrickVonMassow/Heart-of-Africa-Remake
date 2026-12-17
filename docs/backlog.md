# Backlog (non-blocking)

Collected findings that did not pass the intake rule of CLAUDE.md §2 (user
decision 01.09.2026): no reproducible player impact, no security or data risk,
no real blockade, and not a deletion/simplification. Nothing here gates a merge,
a landing, or the closing; entries are batched, deduplicated, and revisited only
when their area is touched anyway or a triage says otherwise.

Format: one line per finding — `- YYYY-MM-DD <source> — <finding>`.

<!-- entries -->
- 2026-12-08 villager clothing (one-fix rule of point 1488) — the long wrapper's front hem still shows the forward shin as a skin-coloured notch at knee height in the walk stride, chest wrapper on WebGPU and WebGL 2 and waist wrapper on WebGPU (Cairo 3 m frames `verification/1482-base-c3-wraplong-*-walk-stride-front-cairo-3m*.png`); the white wrapper beside it also shows a flap sticking out at the rear hem. The one fix (6a89f3d9a, hem room for the forward shin) did not hold and was reverted; the old state stays. Not a coverage failure (shin only).
- 2026-10-23 polish-children WebGL 2 — the 1239 check "a caught child was photographed standing slumped clear of the run" missed its window once in a full branch run of feat/1424 (86a68f5c1, log 2026-10-23T09-47-34-993; caught moments mostly "crowded"), green in the branch's section run (10-39-36-506) and on main (10-30-21-518, 10-51-21-476). Same chaotic class as the meeting count in 1424's commit; watch at the next LARGE.
- 2026-10-23 polish-children WebGL 2 on main ac714e5cf — "the children are photographed from a standpoint in the open" red (2 of 5 in the clear, maasai-village), owned by no point (log 2026-10-23T10-51-21-476); WebGL-2-only, waits for the next LARGE.
- 2026-10-23 cloud probe — `parseMarker` in `scripts/cloud-switch.mjs` reads only `hostname: <h>`; the probe of 23.10. wrote `hostname vm` and read NOT PASSED until recorded by hand. Accept both forms when the switch is next touched.
- 2026-10-23 model guard — `model-handoff-core.mjs` sets `verifiedThrough` to the commit's own second while `findForbiddenCommits` skips only `c.when < sinceMs`, so a verified commit stays a hit and the handoff answers 'no advanceable timestamp' (199be6e; baseline advanced by hand in 657b243bd). Fix: compare `<=` or add 1000 ms; adjust model-handoff-core.test.mjs:41.
- 2026-10-06 pre-push gate — the unit gate for 124d7b9 (TASKS split only) went red while a Blender fit loaded the host, without naming the failing file or test; the superset run on f8cb1ab was green (588 files / 17299 tests) and the next gated push passed. Suspected load-sensitive unit test; the gate should print the failing test names.
- 2026-11-18 CLOSED WONTFIX (user decision 18.11.2026: the red band is Menkaure's Aswan-granite skirt required by design.md §4.4; no action needed) — work-order point 1163. The red band at the leftmost Giza pyramid is Menkaure's red Aswan-granite skirt, drawn on purpose: `src/render/landmarks.ts` `gizaSitePyramidParts` (`p.skirt`, tint `#96604b`), set only for Menkaure in `src/scenes/place/gizaSite.ts` and required by design.md §4.4 ("a red Aswan-granite base casing (a solid, seated lower course, not a floating band)") and docs/giza-1890.md §3 item 3 (point 273). It is a solid seated course, not depth fighting. The point's final state ("nothing reads as a different material") would remove a design-mandated feature, so it is parked rather than built; reopen only with a design.md §4.4 change. Owner decision 18.11.2026, veto via the board's decision log.
  Original text:
    - [ ] 1163. The leftmost pyramid stands on a red band the other two do not have (seen
    18.09.2026 in the covering polish frame `verification/139-giza-walkable-site.png`, WebGPU
    run 2026-09-18T22:17:33 and the WebGL 2 run after it, both GREEN — no check reads the
    colour, so the suite walks past it).
    MEASURED STATE: at the monument site the middle and right pyramids meet the ground in a
    tan sand apron that reads as the site's own plate. The leftmost pyramid's lowest band is
    a distinctly reddish terracotta instead, the one saturated colour in an otherwise sand
    and sky picture, and it stops at a hard horizontal line rather than fading into the
    ground. `src/scenes/place/gizaSite.ts` carries no colour at all, so the band comes from
    somewhere else — the sand apron, the pyramid material's lower ring, or a plate drawn at
    the same height as the ground and fighting it for depth.
    Final state:
    - The three pyramids meet the ground the same way: whatever the middle one does at its
      base, the left one does too, and nothing reads as a different material.
    - The cause is NAMED in the commit — which mesh drew the red, and why only this one —
      rather than repainted at the symptom.
    - If the band turns out to be depth fighting rather than a colour, it is fixed as depth
      fighting; a colour that merely hides it does not close this.
    Test: `polish --section=giza-site` on both backends, and the frame
    `139-giza-walkable-site` is INSPECTED, not merely green — the suite has no check for
    this and a new one is only worth adding if it can read the base band without pinning the
    art.
    Criticality: low — it costs nothing but the look of the site the player walks up to.
    Refs: verification/139-giza-walkable-site.png, src/scenes/place/gizaSite.ts
    Bundle: Monumente.
- 2026-10-01 parked work-order point 1257. On WebGL 2 the loom helper never walks the warp inside the section's waits — parked by point 1258 while the loom is
  switched off (`loom.placed: false`, user 29.09.2026); reopen as a point when it is switched on.
  Original text:
    Source: covering WebGL 2 pass of point 1254 (01.10.2026, log
    `local/verify-logs/2026-10-01T16-54-15-528-polish.log`, feat/1254 7c497edd1).
    THE RED. `VERIFY_GL=webgl npm test -- polish --section=village-loom`: "the weaver's call sends
    her helper part-way along the warp, and he is walking it OUT under her reading" (60 s wait)
    and "once the helper has tended an end, the two warp ends differ" (90 s wait) both time out.
    On WebGPU the same commit read both green (log `2026-10-01T16-15-27-118-polish.log`), and
    1254 changes only two React keys, so this is a WebGL-2-only moment-catcher, not 1254's.
    Final state: the cause is named with its measurement (frame rate, loom clock or wait
    width) and both checks are green on WebGL 2, or reclassified under point 642.
    Tests: the existing Playwright checks; no new mechanism.
    Bundle: Dorfleben.
    Criticality: low — WebGL-2-only, may wait for the next LARGE (CLAUDE.md §7.2).
- 2026-10-01 point 1246 picture check — `687-bank-play-rocks.png` shows the caller's
  speech bubble anchored at the near rock while the calling child itself stands hidden
  behind that rock from the camera; the bubble reads as spoken by the stone. No occlusion
  rule hides or re-anchors a bubble whose speaker is out of sight. Promote only if it
  recurs in play as a confusing speaker attribution.
- 2026-09-25 point 659 round 6, R6-N1 — the frame shutter checks subject projection but
  did not detect hut occlusion: `05-chief-walks-out.png` was accepted from inside the hut
  although the chief himself was absent from the visible picture. WebGPU continuous-route
  run on `b9cffdc7b`, log `local/verify-logs/2026-09-25T11-00-29-016-communication.log`,
  receipt and frames `local/659-round6-red/` (reviewer's main checkout). The subsequent
  phase assertion correctly failed because the chief had reached the drummer. The driver
  now faces the chief's path from the door before calling him; the shared shutter's occlusion limitation remains
  non-blocking. Promote only if it reproduces as a false approval outside this driver.
- 2026-09-21 Weberin-Gespräch (`docs/peoples-1890.md`, `src/scenes/place/lifeSpots.ts` `LOOM_SPOT`)
  — die Völker-Doku kennt kein Weben: `grep -rli "weaver|loom" docs` trifft `peoples-1890.md`
  nicht. `design.md` nennt Weben unter den Alltagstätigkeiten, aber weder Bauform noch Technik
  sind belegt, und der stehende Rahmen im Dorf ist damit eine reine Setzung. Für Bambara/Mande
  wäre die lange, flach gespannte Schmalbandkette die zu prüfende Alternative. Kein Spielerimpakt
  heute; PROMOTE, sobald der Webstuhl eine tragende Rolle bekommt — der unten skizzierte zweite
  Kanal hängt an einer langen, gerichteten Kette.
- 2026-09-21 Nutzergespräch (Entwurf, ausdrücklich unbeauftragt: »erstmal nur diskutieren«)
  — ZWEITER KANAL FÜR `UPSTREAM`/`DOWNSTREAM` AN DER WEBERIN. Der Webstuhl liegt parallel zum
  Fluss, die Weberin sitzt in der MITTE der Kette und nennt eine Richtung; die Gehilfin geht die
  Kette entlang in diese Richtung und arbeitet dort. Trägt `design.md`:416 (kein Wort ohne
  Adressaten, Reaktion und sichtbare Folge) und :412 (eine Richtung wird von einem Körper
  getragen, nicht berührt); der Sitz in der Mitte schließt die Fehllesung „komm/geh"
  konstruktiv aus, weil beide Rufe von ihr WEGführen. Der Nutzen ist der Schnitt, nicht die
  Wiederholung: die einzige Gemeinsamkeit von Uferspiel und Webstuhl ist die Flussachse.
  ZWEI OFFENE STELLEN: (1) Sichtlinie aufs Wasser gegen 10 m Abstand zur Kinderstrecke
  (`talk.reach` 10, `BANK_MIN_GAP` 4 / `BANK_MAX_GAP` 14); (2) das flussab-Ende der Kette fällt
  in dieselbe Hörweite wie `RIVER` am Wasserpfadkopf (Punkt 688 §1). Kehrt außerdem 688 §3 um
  („The direction words are the children's now") und wäre damit eine Designänderung an
  `design.md`, `docs/communication-poc-spec.md` und der archivierten 688 gemeinsam. Skizze:
  https://claude.ai/code/artifact/e74c2571-24b2-4dae-84e0-6b5429c673d3
  NACHTRAG Nutzer 21.09.2026, 14:29: die prozedurale Dorferzeugung müsste dafür Platz
  garantieren — zwischen der Weberin samt Gerät und dem Kinderspiel muss der Abstand sicher
  eingehalten werden, nicht zufällig entstehen. Dazu die Beobachtung, dass es **beim Kinderspiel
  heute schon manchmal eng** ist; das ist noch nicht mit Seed und Bild gemessen und deshalb
  hier statt als Punkt. PROMOTE, sobald eine Enge reproduziert ist — dann trägt sie auch die
  Platzgarantie, denn eine zweite Station an derselben Achse verschärft eine Enge, die es
  bereits gibt.
- 2026-09-17 batch owner (01:26 and 08:05, `.claude/batch-launcher.log` "stopping on SIGTERM")
  — a `kill` sent from inside the container to headless Chrome processes (orphans reparented
  to PID 1, or a process group holding the detached logged run) stopped the WHOLE container
  within seconds, twice in one morning, with the WSL VM alive the second time. A suite that
  closes Chrome through Playwright survives. Operating rule recorded in the owner memory:
  never signal Chrome from inside; abandon a run with `batch-in-flight.mjs --clear` and let
  the wrapper run out. Point 1069 should record the trigger as the signal, not the suite;
  point 1064 covers the missing container restart policy. PROMOTE to a point if it recurs
  without a kill.
- 2026-09-17 context handover (`scripts/batch-in-flight.mjs` ~1286, `assessTransfer`)
  — a declared logged run is judged transferable only when its record's HEAD equals
  `currentHeadOf({cwd})`, the MAIN tree's HEAD, so a run on a point's worktree can never
  transfer: `--prepare --context` blocks with "its run covers HEAD <branch tip>, not the
  <main HEAD> being handed over", and of its four named ways out only ABANDON works, which
  throws the run away (measured twice: 01:23 by the predecessor, 08:03 by this session).
  Simplification: compare against the declared `--branch` tip when the declaration names one.
- 2026-09-16 point 1139 landing (`scripts/verify/baseline-classify.mjs`, `scripts/render-verify-guard.mjs`)
  — a classification run records its BASELINE measurement into the point's own render-verify
  state, so the branch inherits reds that belong to the code WITHOUT its change. Measured today:
  the classifier's `polish` pass over the baseline printed "the invitation names the guess key E",
  "E opens the guess for the highlighted speaker" and six further point-1139/588 checks as reds —
  which is exactly right for code that does not carry the change, and exactly wrong as a red of
  the branch. The guard then offers only fix / charge / file for them, and none of the three fits
  a measurement of the old code. It did not block here (no render path pending at that HEAD) and
  the covering runs of both lanes were recorded separately, so this is collected, not a point.

- 2026-09-13 point 1072 landing (`scripts/verify/run-wait.mjs`) — a healthy LARGE was reported
  HUNG and recorded as a batch standstill. The run record's `expectedRuntimeMs` covers the SUITE
  time only (42m 16s here), but a run that ends with red suites then enters its baseline
  classification and runs every red suite TWICE against the merge-base checkout. On this run that
  phase was working normally — the log growing, one baseline log appearing per suite — when
  `--await` printed "HUNG — 108m 11s is past 2.5x this run's expectation. The wait has been
  recorded as hung and the batch emergency lane will treat it as a standstill; end the run rather
  than waiting again." The run in fact ran to its end at 120m 28s and carried the only both-backend
  evidence that could land the point; ending it there would have cost the landing and handed a
  working batch to the emergency lane. The 2.5x bound is measured against a number that never
  claimed to cover classification. Two cheap directions if it is ever picked up: the writer extends
  the expectation when it enters the classification phase, or the hung test stops applying once the
  log shows the classification banner. Collected rather than queued: it mis-advises, it does not
  block — judgment overrode it here — and the infrastructure freeze of CLAUDE.md §2 keeps it out of
  the work order until it actually costs a run.
  CLOSED by point 1137 (16.09.2026): it did cost a run two days later, twice, and became the
  blockade in front of the release. The repair is neither of the two directions above but the one
  they share: the hung verdict now needs SILENCE as well as the clock — no log line, no record
  update and no frame for a whole 15-minute progress lease — so the classification phase, a long
  `polish` pass and every other long-but-working run report OVERDUE instead of HUNG.
- 2026-09-13 point 1072 LARGE (WebGPU, `polish`, feat/1072 at 5a5c8d7a5) — the suite went red on
  its first attempt and clean on the retry, so the run is recorded SUSPECT and covers nothing
  (CLAUDE.md §7.2). Three of its reds have owners and one family has none. Owned: `leaving after
  several settlement visits stays fluid (point 96) — 3528 ms` [`travel-panorama-capture`] is the
  duration signature point 1050 already carries at 3683 ms and 3292 ms, and the recorder resolved
  it to 1050 by itself; the console red `[ASSERT] adult-atom-lost — dig-first: villager 2 ran out
  of time with his site word unspoken` is charged to point 1073. UNOWNED: the four
  `adult-errands` checks (`a village adult is really filling his jar, clear of the others — no
  carrier reached the fill phase in 180 s`, and the three that follow it with "no filling
  carrier"), and the console red `[ASSERT] adult-atom-lost — water-back: villager 0 ran out of
  time with his walk word unspoken`. Both are the 180 s `errandSeconds` backstop being reached:
  the errand does not finish, so the fill phase never arrives and the owed word is dropped. The
  1073 charge scopes itself to the DIG readings on purpose and names the water errand's own point
  as the owner of the rest — but that point, 1087, has since closed, so the water reading now has
  no owner at all. Not charged and not queued here: it is not reproducible. The WebGL 2 LARGE of
  the same code (b50ccb836, which differs from the tip only by a review record in
  `.claude/mechanism-reviews.jsonl`) had `adult-errands` green and a DIFFERENT polish section red
  (`settlement-season` at the full 60 s, charged to 642), the WebGPU retry was clean over 266
  checks, and the branch diff cannot reach errand scheduling or the hush — it threads a camera
  bearing and a voice register through the existing speech calls. A rotating, load-shaped
  signature on a host whose quiet-machine check reported MACHINE STATE UNKNOWN. If it recurs on a
  measured quiet host, the question is whether the water reading should widen the 1073 charge
  (the mechanism is the one 1073 owns for every errand, not only for dig) or become its own point.
- 2026-09-06 point 689 LARGE regression (`world`, feat/689 at 8c70662b8, WebGL 2) — the landmark
  frame `11-worldmodel-khartoum-confluence` red with "its subject is not in the rendered picture:
  off the left and bottom edge of the frame". That is verbatim the unsettled-jump signature point
  627 owns, but every measurement behind the charge in `scripts/render-verify-charges.mjs` is
  WebGPU/compatibility, and that entry states outright that a WebGL 2 red stays a real red — so
  this is the FIRST WebGL 2 sighting of the signature, and it carries the detail line the
  point-627 entry says it has been waiting for (point 995 owns re-recording these reds). The run
  died in its own `world` retry when the session did, so the retry's verdict was never written.
  Re-measured 06.09. 08:02 on the same branch and backend, `world --section=landmark-frames`:
  green, all seven landmark frames written and none refused by the shutter. Not reproducible; no
  player impact — the frame is a test camera jump, not a game state. The red is NOT covered by
  that green: point 689 lands only on a LARGE that goes green on its own.
- 2026-09-06 point 689 WebGPU proof runs (`world`, feat/689 at 49df5fb3d) — the two talus-foot
  checks ("the use key at the talus foot fits the impression and solves the puzzle", "a second
  press at the spent socket answers like a wrong place") went red in 3 of 6 runner attempts
  across three sittings (05.09. 23:51 run 1, 06.09. 00:24 run 2, 06.09. 04:34 run 2), always
  both together and always after the wrong-place press had passed, and green in 8 of 8 attempts
  afterwards (3 section-only, 3 full standalone, 2 runner). The runner discards the suite's
  `console errors:` detail, so no attempt recorded what the press said, the mode, or an open
  dialog; the branch now prints that detail on the FAIL line itself. Not reproducible, no player
  impact; revisit with the next red's detail line.
- 2026-07-14 memory r3f-clock-deprecation-watch — the dev console warns `THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.` (three r185+). It comes from @react-three/fiber v9's internal render-loop Clock, not from this project's code. On a dependency-maintenance pass, check whether a newer @react-three/fiber has migrated its loop to `THREE.Timer`; if so, update and confirm the warning is gone. No change in this repository is expected.
- 2026-09-01 cross-vendor review of point 1036 (GPT-5.6 Sol, merge-with-fixes) — the spawned status regression in `scripts/guard-hooks.test.mjs` covers the ordinary finding path, not the `report-gap` path: no case arranges a gap state and asserts that the findings still print above the gap report. No player impact and no blockade — the composed printing is covered by reading, the gap arrangement is expensive to build in a temp repo.
- 2026-09-03 point 688 picture verification (WebGL 2) — the `speech-hypothesis` section's "the speaking figure itself stands in the frame, under its note (point 485)" reported 5 of 8 frames off (body at 821,761 against a label bottom at 691) on one WebGL 2 polish pass, and passed on the retry and on a fresh first-try run of the same suite at the same HEAD. No reproduction in three passes, no WebGPU sighting, and nothing in the diff touches the label's placement. Worth a look the next time that section is worked: the rotation suggests the label is measured before it has settled, not that it sits wrong.
- 2026-09-03 F6 "BalancierendeFelsen" (seed 516331552, bambara-village, WebGPU) — beside the
  balancing play rocks the frame shows a white quadruped floating above the open water in the
  middle distance, feet off the surface; the report's wildlife section lists 0 animals in
  radius, so the floater sits outside it or is place dressing. Worth a look when wildlife
  anchoring is next worked; archive: local/incoming-f6/BalancierendeFelsen/.
- 2026-09-03 polish frames, both backends (verification/111-village-season-wet.png) — among the
  thin rain streaks one oversized billboard renders as a solid vertical pillar (WebGPU) or a
  broad translucent band (WebGL 2), roughly a hut wide and half the frame tall. Likely a rain
  particle whose scale or near-camera clamp misses; purely aesthetic, no check judges it.
- 2026-09-03 Sol lane down provider-side: the ChatGPT Codex backend answers 404 on
  /backend-api/codex/responses for every request — valid login, any model id, with and
  without -m; the last successful Sol ledger entry is 02.09. ~14:07. A CLI update
  0.147.0→0.153.0 changed nothing and `review-sol --probe` still passes, so the id
  handling is fine and the outage is on the provider. Confirmed 03.09. ~17:10: BOTH
  vendors had incidents on their status pages (user), Anthropic threw 529 Overloaded on
  Opus in the same window, and fresh community reports matched the exact Codex 404.
  Effect: the OpenAI-lane commands exit 3. User decision 03.09.2026: do NOT take
  the §6 same-vendor fallback for this — wait until the providers recover; the work goes
  to the top models. No repo defect; re-probe with a minimal `ask-astra --kind explain`
  before routing OpenAI-lane work. CLOSED 05.09.2026: `codex exec -m gpt-6-astra` answers
  over provider `openai`, and the lane moved to GPT-6 Astra with that measurement.
- 2026-09-04 `mechanism-review.mjs --record` prints the wrong reason when `--model-at`
  is not anchored. The reviewer identity check wants a timestamp that lands on an actual
  `message.model` row of the session transcript; a freshly generated `new Date()` is a
  little later than the last written row and is rejected — but the refusal is the same
  text it prints when the two flags are MISSING ("pass --model-at <ISO> and
  --model-transcript <session.jsonl>"), so the obvious reading is "the flags did not
  arrive" and the same wrong value gets retried. `checkAuthorshipFile` itself returns a
  clean `agreement` for the anchored timestamp, so only the message is wrong. Cost three
  attempts while recording the point-1051 review; the working call reads the anchor out
  of the transcript's last model-bearing row first. Non-blocking: the gate stands down
  under the 01.09. decision, and the record went through once anchored.
- 2026-09-05 session-death hunt — `scripts/finding.mjs --record` appends its MEMORY.md index line
  with `appendFileSync` and no leading newline; when the index has no trailing newline (the
  doc-budget count keeps it that way) the line glues onto the last entry. Cosmetic, fixed by
  hand once; a `\n`-guard before the append would end it.
- 2026-09-05 session-death hunt — `.claude/session-process.json` (the claude-ancestor cache the
  emergency strike reads as its target list) holds 93 entries, most for pids long dead, some
  keyed by fixture ids (`x`, `answer-test-session`, `tool-output-interception-test`) that tests
  wrote into the live file. No harm now that the tests are pinned, but a live registry that
  tests can write is the shape that made 05.09. possible; worth a sweep and a fixture path.
- 2026-09-05 four abandoned feature branches and their worktrees survive their points.
  Measured on main: `feat/834-durable-authoring-lane` (122 commits ahead, last 24.08.) belongs
  to a point that was CUT that same day into 889–895 and landed instead through
  `feat/834-takeover-drills` (merge b8f169f73), so its branch is dead work still holding a
  worktree; `feat/847-brevity-guard-gaps` (17 commits, last 23.08.) belongs to a point that is
  still OPEN, so its work is unmerged rather than dead; `feat/901-superseded-ci-run` and
  `feat/1049-queue-order-rule` each carry a single "Record hostile-test authoring commission"
  commit and nothing else. Nothing is lost — everything is committed and on a branch — but the
  five live worktrees are what makes `batch-doctor --gate` report every unit run INCONCLUSIVE
  under load, which is how they were found. Non-blocking, and deliberately NOT acted on here:
  deleting 847's branch would discard work for an open point, and the "merge ends the branch"
  rule says nothing about a branch whose point was cut. Whoever picks this up decides per
  branch, and asks before any deletion.
- 2026-09-06 three picture observations from the point-689 evidence frames, none of them that
  point's own claim, all read at full resolution from `verification/18|19|20`:
  (a) the Bandiagara escarpment renders as a smooth brown box. Two frames earlier the
  communication erratic reads convincingly as rock — faceted grey block, scree at its foot —
  and the cliff the whole PoC puzzle ends at reads as a crate. The socket works and 689 does
  not ask for cliff geometry, so this is scenery debt, not a defect of that point.
  (b) same frame: two elephants stand at the puzzle's climax, one apparently overlapping the
  ruin geometry. Whether the animal walks THROUGH the landmark or only looks that way from the
  top-down camera was NOT resolved. Note against it: the `collision` suite passed 40 checks in
  the same run, which makes the camera the likelier reading.
  (c) `18-worldmodel-bambara-village-niger.png`: only the traveller's head is visible, sitting
  on the roof of the middle hut, his body hidden by it — it reads as the figure standing INSIDE
  a hut. The frame predates 689 (04.09.) and was only regenerated here. Same caveat as (b):
  `collision` sees nothing.
- 2026-09-06 the three picture-heavy suites of a LARGE run take two to three times their
  measured medians on this host: `polish` 21 min against a median of 5.7, `enrichments` ~19 min,
  while the light suites ran at normal speed. The renderer is genuinely busy throughout
  (64-69 % CPU, frames written continuously), so it is a slowdown and not a hang. What is
  missing is the measurement that would decide it: the quiet-machine check reports
  "GPU load NOT measured (no sysfs gpu_busy_percent, no nvidia-smi)" on this host, so whatever
  else uses the card is invisible to us. One whole-suite LARGE now costs ~90 min per backend.
- 2026-09-06 point 603's ground-detail measurement is DRIFTING, which its own text does not yet
  record: 1.08-1.09 on 13.08.2026, twice 1.07 today (06.09.) against the unchanged bar of 1.1,
  both attempts on the same run. A number that moves is a different question from a number that
  sits still under its bar, and 603 owes the verdict either way.
- 2026-09-06 the board and the in-flight declaration contradict each other the moment a landed
  point still owes closing work. `batch-in-flight.mjs --waiting-on` insists every evidence item
  name a point ("1 evidence item(s) name no point"), while `board-publish.mjs` refuses to render
  a now-section whose focus names a point that is no longer open ("the owner focus names point
  689, which is not open"). Passing `--point 689` therefore satisfies the first and breaks the
  second, and omitting it breaks the first — so a wait taken during a landed point's closing
  duties cannot be declared at all. Measured today between the merge of 689 and its covering
  WebGL run: four attempts, every combination refused. The `closing <N>` board card exists for
  exactly this state and is accepted; the in-flight declaration simply does not know about it.
  No player impact, and the workaround is to run the wait undeclared, which is why this is an
  observation and not a point.
- 2026-09-06 `20-worldmodel-bandiagara-talus-foot.png` on BOTH backends of the merged state
  (WebGPU compatibility 21 FPS, WebGL 2 49 FPS): the two elephants dominate the upper half of
  the frame and read as oversized against the traveller and the ruin slab beside them. This is
  the scale question, separate from the overlap noted above on 05.09.: there the doubt was
  whether an animal walks through the landmark, here it is how big the animal is at all. Both
  frames are otherwise identical between the backends, so it is not a renderer artefact.

- 06.09.2026: A batch claim expires after 30 min without claimant ACTIVITY, and a background polling loop is not activity — the launcher took the released lock first. Renew the claim (re-run batch-claim.mjs) while waiting, or claim only when the release is near.

- 2026-09-06 the `polish` suite's cost table is stale, and `run-wait.mjs --await` therefore calls
  a healthy run HUNG. Measured today on `feat/691-space-guess-and-nearest-candidate`: the plan
  promised "21 frames, 5m 41s"; the WebGPU pass wrote 44 frames in 26m 48s and the WebGL 2 pass
  44 frames in 49m 02s, both GREEN. Past 2.5x the expectation the await prints "HUNG … end the
  run rather than waiting again" and records a standstill for the emergency lane — so the
  advice, followed, would have thrown away two green passes of a mandatory both-backends picture
  check. The frame count is already reported as "a floor, not a ceiling"; the TIME is not, and
  it is the one the hung verdict is computed from. No player impact; the workaround is to judge
  progress from the frames being written and keep awaiting.

- 2026-09-06 under a HARD throttle the browser lane dies before it measures anything, and the
  death has no owner. Measured with `throttle-probe polish --section=speech-hypothesis --backend
  webgl --runs 6` at about a quarter of one core: run 2 of 6 read `0 pass, 0 fail, 0
  console-errors (exit 1)` with `page.evaluate: Execution context was destroyed, most likely
  because of a navigation` thrown from `assertBackend` (`scripts/verify/_browser.mjs:100`, called
  at `scripts/verify/polish.mjs:146`) — the dev server reloaded the page while the backend
  assertion was reading `window.__renderer`, so the run measured nothing at all rather than
  failing a check. The same six runs were otherwise green, and twelve unthrottled runs on both
  backends carried no red, so it is load-shaped: the Vite optimizer re-bundling behind an open
  page, the same environment class point 939 owns for the 504 console reading, but a different
  signature and not covered by its charge. No player impact and no blockade — a full suite run is
  never taken at a quarter core — which is why this is an observation rather than a point. If it
  ever reaches an unthrottled lane it needs an owner, because a run that measured nothing is a
  real red and no retry may close it.

- 2026-09-06 `batch-doctor --gate` derives "live agent" from a worktree EXISTING rather than from
  its activity, so its gate verdict can never come back cleanly green while a corpse stands.
  Measured on tonight's run: the gate declared INCONCLUSIVE (load) and named "4 live agent
  worktree(s)" — `point-1049`, `point-834`, `point-847`, `point-901`. `batch-in-flight
  --agent-check` over those exact four paths judged them `quiet`, "no commit and nothing written
  for 5299 min" — roughly 88 hours dead. So the activity test the doctor is missing already
  exists in the same repository. Nothing is at risk in them: all four branches are fully pushed
  (1049 and 901 one commit each, 847 seventeen, 834 one hundred twenty-two). The same run had a
  second, GENUINE load source — the concurrent `test:unit` of point 1058's landing — so this
  reading alone did not decide the verdict, and the doctor's own advice ("repeat once the agent
  pool is idle") is unreachable as long as existence counts as work. No player impact and no
  blockade: an inconclusive verdict never approves anything, and the doctor says the batch
  continues. The cheap fix is one call, not a new mechanism.

- 2026-09-12 point 1087 picture review — `verification/1087-village-carrier-returns-with-water.png`
  carries its declared subject (the carrier with the full jar and a readable water disc at its
  rim), but he stands at the LEFT EDGE and about two thirds of the frame is empty savannah and
  sky; a human reader does not find the subject first. The check is green because it requires the
  carrier to be CONTAINED, not centred. Framing only — the stale-shutter defects of the same
  section already belong to point 1108, and this is neither of them.
- 2026-09-12 batch operation — `scripts/batch-doctor.mjs --gate` and a running verification run
  collide. The Stop hook demanded the doctor gate because of a parallel session; its gate runs
  `npm run test:unit` + `build` + `lint` in the main tree while point 1087's LARGE run, which
  begins with the same unit suite, was running in the worktree. The LARGE run died after 6 m 53 s
  on a 20 s timeout in `scripts/mechanism-review-guard.test.mjs`, and the runner itself wrote
  "UNDER LOAD — a timeout failure under load is not evidence of a broken test". Two hours of run
  time lost. Neither side knows about the other; the in-flight declaration would know, but the
  doctor does not read it. No player impact and no blockade, so it is collected here.

## Point 1064's cross-vendor review covers only half its files (07.09.2026)

GPT-6 Astra reviewed pass 1/2 of `cd0418380` — `PlaceScene.tsx`, `chiefMeeting.ts`,
`chiefPresence.ts` — with the verdict `merge` and no defects; the record stands in
`.claude/mechanism-reviews.jsonl`. Pass 2 was launched after the merge had landed and refused:
"cd04183 does not diverge from main, so there is no branch range to show". Still owed a
reviewer are `src/state/store.ts`, `src/ui/Hud.tsx` and `src/world/finds.ts` — the give's
refusal path, the bar's carried-only rule and the find list. Re-runnable with an explicit
`--since 107af759566b3c201e91367bd711312924be5ec8 --pass 2` plus those three `--file`s;
`mechanism-review.mjs --list` shows the debt. Non-blocking: the mechanism gate no longer
blocks under the infrastructure freeze and the point is landed. Recorded so the range is not
re-derived — the lesson is to run the review BEFORE the merge takes the branch range away.

## Richtungsansage des Ufer-Spiels bleibt außer Hörweite (07.09.2026)

Die Runde sagt vor jedem Lauf an (bankGame.ts announceRun, lueckenlos, da der Lauf auf s.direction!==null wartet), aber der Ansager ist der Laeufer am STARTfelsen und der Faenger tippt ROCK am ZIELfelsen. Die Felsen stehen 19,7 m auseinander (riverBank.ts), hearingRadius ist 10 m und ein HARTER Schnitt: jenseits davon kein Ton, kein Label und keine Zeigegeste (spokenGesture.ts speechReach, PlaceLife.tsx speakBankUtterance). Die Seiten wechseln pro Lauf, also ist ein Zuschauer an einem Felsen bestenfalls jeden zweiten Lauf in Hoerweite; in der Mitte 9,85 m zu beiden bei ~4 % Pegel. Beleg: State-Dump hoa-state-2026-09-07-1186491426 (bambara-village) enthaelt nach der ganzen Sitzung nur zwei gehoerte Woerter, BA-ba-ba-BA und ba-ba-BA-BA; RIVER und beide Richtungswoerter fehlen. Testluecke: bankGame.test.ts prueft nur die Alternation und laeuft mit utteranceGapSeconds 0 ohne jede Distanzpruefung. Nutzer-Meldung 07.09.2026: 'Die Kinder muessen vor jedem Start ihre Richtung ansagen. Ich sehe sie das nur selten machen.'

## Rate-Einladung ist in der Konzept-Ansicht unsichtbar (07.09.2026)

Die Einladung 'Space – Bedeutung raten' haengt am Sprechzettel (SpeechLabelCard.tsx: targeted && !conceptLabels) und ist damit abgeschaltet, solange die Debug-Konzeptansicht laeuft. Im State-Dump hoa-state-2026-09-07-1186491426 steht ui.speechConceptLabels: true — der Nutzer hatte sie an und sah deshalb nie eine Aufforderung; er hielt es fuer eine Regression der SPACE-Umstellung (Punkt 691). Zusaetzlich erscheint die Einladung nur innerhalb hearingRadius 10 m (speechUseCandidate) und nur fuer die ~2,6 s, die das Label steht (communication.labelSeconds). Nutzer-Meldung 07.09.2026: 'Zudem fehlt die Aufforderung, dass man mittels Benutzen-Taste eine Vermutung hinterlegen kann.'

## stallSeconds der Erwachsenen-Errands wird nirgends gelesen (07.09.2026)

balance.villageLife.adultErrands.stallSeconds (20 s, 'kein Fortschritt -> Errand loslassen', Punkt 586) ist im Interface AdultWorkConfig deklariert, im Debug-Menue einstellbar (DebugMenu.tsx adultErrandStall) und in adultWork.test.ts gesetzt — aber stepAdultWork liest cfg.stallSeconds NIRGENDS; nur cfg.errandSeconds (180 s) wird ausgewertet. Die Steckengeblieben-Erkennung in PlaceLife.tsx greift ausserdem nur bei einem Villager, der zu GEHEN versucht (moved < step*0.25), nicht bei einem, der planmaessig steht. Dazu die Hush-Blockade: ein DIG-Paar wird stumm geschaltet, sobald ein Kind in Hoerweite ist oder die Grube nicht frei ist (adultWork.ts t.hushed = true), und steht dann bis zum 180-s-Backstop. Seit dem Ufer-Spiel (Punkt 687) laufen die Kinder quer durchs Dorf, 'Kind in Hoerweite' ist also viel haeufiger als bei der Platzierung der Grubenplaetze angenommen. Passt zur Nutzer-Meldung im Report hoa-state-2026-09-07-1186491426 (bambara-village): 'Was ist mit diesen beiden Erwachsenen. Die stehen da die ganze Zeit herum.' Am Bild noch nicht bestaetigt — das PNG im Archiv unter /backup/hoa/local/ ist noch nicht angesehen.

## Wasserholen der Erwachsenen ist ein Kreislauf ohne Ziel (07.09.2026)

Nutzer-Meldung 07.09.2026: 'Die Erwachsenen scheinen zum Selbstzweck Wasser zu holen. Sie laufen damit ein paar Meter Richtung Dorf, ohne das Wasser irgendwo hinzubringen, sagen dann wieder River, kehren um und holen wieder neues.' Nachgemessen in adultWork.ts/PlaceLife.tsx: (1) water-back wird auf den naechsten FREIEN Villager im Umkreis WATER_FOOT_REACH=4 um den Wasserfuss besetzt (nearestFree) — das ist in aller Regel genau der Mann, der eben die water-out-Errand dort beendet hat (dwellSeconds 6, danach task=null, free=true). Derselbe Mann geht also runter und kommt hoch. (2) Der volle Krug entsteht aus dem Nichts: water-back setzt carry='fullJar' beim Casting, niemand fuellt etwas; water-out behaelt bis zuletzt 'emptyJar' und endet am Wasser, ohne je voll zurueckzukommen. (3) Das Ziel der Rueckkehr ist waterHead bei Radius 15 (layout.ts WATER_PATH_HEAD_RADIUS) — der Rand des bebauten Grundes, keine Huette, kein Wasserplatz, kein Empfaenger. Bei Ankunft faellt RIVER, dann 'else if (t.arrived && t.phase===walk) state.tasks[i]=null' — Aufgabe weg, carry='none', der volle Krug verschwindet auf der Stelle (PlaceLife headJar.visible = carry==='fullJar'). Die Spec (docs/communication-poc-spec.md 'The adults teach RIVER through an empty-jar departure and a full-jar return at the village end of the water path') beschreibt genau diese zwei Situationen — der Code folgt ihr also woertlich; was fehlt, ist ein sichtbares Ziel des Wassers, damit die Lehre nicht als Selbstzweck liest. Braucht eine Design-Entscheidung (Wasserplatz/Krugreihe an der Huette als Empfangspunkt) plus getrennte Traeger fuer Hin- und Rueckweg.

## NUTZER-AUFTRAG 07.09.2026: Brunnen komplett aus dem Dorf entfernen (07.09.2026) — EINGEREIHT als Punkt 1092 (10.09.2026), dort in der Fassung des Nutzers vom 10.09.: nur bambara-village, die anderen Doerfer behalten den Brunnen

Nutzer-Auftrag, priorisiert, Begruendung Kommunikationsmechanik: 'Zudem macht der Brunnen in dem Dorf ohnehin wenig Sinn, wenn die Erwachsenen immer zum Fluss laufen. Entferne ihn komplett aus dem Dorf (priorisierter Fix fuer Kommunikationsmechanik).' Ausloeser war Report hoa-state-2026-09-07-1702816850 (bambara-village, seed 1702816850): 'Brunnen haengt im Zaun'. UMFANG (gemessen): lifeSpots.ts — 'well' aus VILLAGE_SPOTS (Z9) streichen, dazu die beiden Stationen in villageAdultStations (Z32 der Brunnen, Z33 der Halt des Wassertraegers) und die Aufzaehlung im Kopfkommentar Z17. PlaceLife.tsx — Komponente Well (Z1599-1633) und ihr Rendering (Z2999) loeschen, dazu der TaskWalker mit carry='jar' (Z3010-3019), dessen Ziel der Brunnenhalt ist; Kommentare Z7 und Z2558 ziehen mit. layout.ts — der Brunnen-Collider (Z1452) faellt weg; Z762 (Object.values(VILLAGE_SPOTS)) schrumpft von selbst. lifeSpots.test.ts Z48-51 erwartet den Brunnen unter den Stationen und muss mit. ENTSCHEIDUNG zum Krugtraeger: ersatzlos streichen statt umhaengen — alle Krug-Wege gehoeren damit den Errand-Erwachsenen auf dem Wasserpfad, und die Lehre bekommt keinen stummen dritten Krugtraeger daneben. Weniger Stationen machen die Platzierung des Kinder-Spielgrunds (Punkt 481.4) nur leichter, kein Regressionsrisiko.

## NUTZER-AUFTRAG 07.09.2026: eigener spaeterer Task fuer das Clipping von Lebens-Requisiten (07.09.2026) — EINGEREIHT als Punkt 1093 (10.09.2026)

Nutzer-Auftrag: 'reihe einen weiteren Task fuer das Clipping-Problem ein, der spaeter erledigt wird' — also NICHT priorisiert, eigener Punkt, nach dem Brunnen-Fix. Befund dazu (gemessen in layout.ts): die festen Requisitenplaetze VILLAGE_SPOTS werden gegen WOHNBAUTEN freigehalten (isFree Z774 prueft jeden Kandidaten gegen lifeSpots), aber ZAEUNE werden ohne jede Lebens-Requisiten-Pruefung gesetzt: fences.push an Z1108, Z1113, Z1229 (Gehoeftring), Z1293 und Z1335 (Steinring r 17.5 um (0,0.5)) konsultiert lifeSpots nirgends. Deshalb kann ein Gehoeftring quer durch einen festen Requisitenplatz laufen — im Report hoa-state-2026-09-07-1702816850 traf es den Brunnen bei (9, 8.5). Der Brunnen verschwindet zwar mit dem prioritaeren Auftrag, die Exposition bleibt aber fuer Sprecherpaar (4.6,5.6), Stampferin (-7,1.2), Trommler (-2.2,0.2) und Weberin (-8.5,-7) bestehen. Aufgabe: Zaunzuege gegen die Requisitenplaetze pruefen (Zaun weglassen, Ring verschieben oder Platz aus dem Plan heraus setzen wie beim Wasserpfad), plus ein Test ueber mehrere Seeds, dass kein Requisiten-Collider einen Zaunpfosten oder eine Wohnbaute schneidet.

Building and fence clearance implemented with point 1143: `layout.ts` opens fence panels around the full prop and figure footprints. `lifeStationClearance.test.ts` covers 300 seeds each for Bambara, Maasai and Swahili, plus representative seeds for every village plan. The `polish` section `village-stations` stages the reported weaver for both-backend picture review.

## Clipping trifft die Kommunikationslehre nicht — 1045 tut es (07.09.2026)

Frage des Nutzers 07.09.2026: betrifft das Clipping ausser dem Brunnen auch anderes, das fuer die Kommunikationsmechanik zaehlt? Gemessen in layout.ts: (a) Der WASSERPFAD wird gegen den GESAMTEN Collider-Satz inkl. Gehoeftzaeune geprueft (Z1554-1600, collidersNearRun/standingClear); findet der Sweep keinen freien geraden Lauf, wird waterPath=null gesetzt (Z1642) — der Pfad clippt also nie, das Dorf verliert dann aber die RIVER-Lehre ganz. Genau das ist der OFFENE Punkt 1045 ('Two village layouts have no straight walk to the water, so they teach no RIVER', TASKS.md Z14430), gemessen an bambara seed 7 und 1337. (b) DIG-SITES pruefen ebenfalls standingClear gegen den Collider-Satz (Z1827) plus Kinder-Hoerweite (Z1828). (c) Die PLAY ROCKS liegen auf der Uferlobe bei ~32,5 m, ausserhalb des Gehoeftbandes. Ungeprueft bleiben allein die FESTEN Requisitenplaetze VILLAGE_SPOTS: clears() des Gehoeftrings (Z1192-1207) kennt nur andere Ringe und die funktionalen Gebaeude, und isFree haelt nur WOHNBAUTEN von den Plaetzen frei. Exposition nach Radius: Brunnen (9,8.5) r 12.4 mitten im Gehoeftband cr 13.5-17.5 minus Ring ~7, also Innenkante ~6.5; Sprecherpaar r 7.2 und Stampferin r 7.1 knapp erreichbar; Trommler r 2.2 sicher. FOLGERUNG: das Clipping ist ein Bild- und Begehbarkeitsfehler, kein Lehrfehler — es bricht keine der drei Lehrflaechen. Empfehlung an den Nutzer: Requisiten-Clipping bleibt der spaetere Task, vorgezogen gehoert stattdessen Punkt 1045.

## Bank game: the direction call never reaches the documented spectator stand (07.09.2026)

Measured 07.09.2026 (discussion only, no code change). The children's bank game announces the run direction at the START rock (bankGame.ts announceRun, speaker = nearest child to rockAt(stage, s.from)), and the sides swap every run so the announcer alternates between the two rock ends. The stretch between the play rocks is 19.7 m (riverBank.ts, pinned by riverBank.test.ts). balance.communication.hearingRadius is 10 m with a HARD cutoff (heard.ts isWithinHearing) and gain = 1/(1+24*(d/r)^2) (speaking.ts hearingGain): 14 % at half the radius, 4 % at the rim. bankPlayRocksView -- the stand the project itself defines as where the stage is watched and photographed, the only one with both rocks in frame -- sits one full stretch length off the axis from the middle, i.e. hypot(19.7, 9.85) = 22.0 m from EACH rock. So from that stand the announcement is not merely faint, it is outside the cutoff entirely: reception is zero, every run. The player can only hear it by standing at a rock, where he loses the stretch, and then only on the runs that start at his end. Raising hearingRadius alone does not fix it and breaks three other things: the value also bounds gesture and overhead label (balance.ts, 'range of the WHOLE act'); childPlayGround minClearance plus the devAssert 'tag-play-ground-unseparated' (PlaceLife.tsx) require the children's quarter to clear every adult vignette by that radius, which is geometrically impossible at 20 m in a 28 m disc with the drummer 2.2 m off centre; and adultWork's childrenHear / invitationClear hush the adults and refuse DIG invitations within radius + arrival slack of the play ground, both play rocks and the water foot, so 20 m would silence the adults' RIVER/DIG teaching. Even 20 m would not reach the 22 m stand. Candidate direction discussed with the operator: make carrying distance a property of the UTTERANCE (a call across the bank is a shout, a dig invitation beside the hole is not) rather than of the settlement -- one balance field, no new mechanism -- so the separation budget stays at 10 m for ordinary speech. The missing test measures reception over a full round FROM bankPlayRocksView, which today is zero. Not yet queued; the operator asked for discussion first.

## Village speech has no stereo bearing, and the hush flag is both cause and exemption (07.09.2026)

Measured 07.09.2026 (discussion only, no code change). TWO things found while checking whether the adults' hush could be dropped in favour of the player telling voices apart by ear. (1) NO SPATIALISATION AT ALL: src/ contains no PannerNode, createPanner, StereoPanner or PositionalAudio. speaking.ts phrasePlan takes a scalar distance and returns a scalar peak (hearingGain), and ambience.ts routes every syllable through one mono speechBus. All village speech arrives dead centre, whatever the bearing to the speaker. Two overlapping voices therefore cannot be separated by direction, only by level -- and the level says nothing when the two speakers stand at similar distance. Every voice also shares one timbre and the same two pitches (ba/BA, 140 Hz and 1.68x), which is the hardest case for the ear. So any argument of the form 'overlap is fine, stereo sorts it out' does not hold on the current build; a StereoPanner per utterance driven by the camera bearing would be a small, self-contained addition and would make the argument true. (2) THE HUSH FLAG IS ITS OWN EXEMPTION: in adultWork.ts, view.childrenHear() sets t.hushed = true and leaves t.owes true, so the word is DEFERRED, not cancelled -- it falls as soon as the children are out of earshot. But assertNoOwedWord (adultWork.ts:176-182) fires 'adult-atom-lost' only when !task.owes || task.hushed === true is false, i.e. hushed is exactly the exemption that permits an owed word to be dropped when the villager runs out of time. At the current 10 m radius the hush is rare and brief, so this is latent. Any enlargement of the hearing/carrying radius makes the hush frequent or permanent, and the adults' RIVER/DIG words would then be lost SILENTLY, with the one assert that should catch it disarmed by the very flag causing the loss. If the carrying distance is ever raised, the hush must become a bounded deferral (speak anyway after a hold) rather than an open one, and the assert must stop taking hushed as a blanket excuse. WHAT DOES WORK as a disambiguator, confirmed: pickSpeechTarget takes the NEAREST speaker inside the hearing radius and his label alone carries highlight and SPACE invitation; other speakers' labels stand unhighlighted (speechLabel.ts showSpeechLabel keeps one label per speaker); pickUseCandidate arbitrates the speaker against doors and other SPACE meanings. The player is never in doubt WHICH utterance he is annotating. The residual gap is that hearUtterance records EVERY in-range utterance, target or not, so overlap fills the journal with entries whose accompanying act the player could not attach. Not yet queued; the operator asked for discussion first.

## Der dokumentierte Pfad des Findings-Traegers ist der falsche — der Owner liest eine leere Datei (07.09.2026)

Gemessen 07.09.2026 18:50. Der Batch-Owner-Runbook (docs/batch-owner-runbook.md, Abschnitt 'Board and owner-only operating hooks') nennt als Traeger /home/node/.claude/projects/-workspace-hoa-/memory/findings-carrier.md — MIT Bindestrich am Slug — und der Kopfkommentar IM Traeger begruendet diesen Bindestrich ausdruecklich ('findings-paths.mjs derives that slug from the repository root trailing slash'). scripts/finding.mjs benutzt aber tatsaechlich /home/node/.claude/projects/-workspace-hoa/memory/findings-carrier.md, OHNE Bindestrich. BEIDE Dateien existieren. WIRKUNG, in dieser Sitzung real eingetreten: Ich habe zu Beginn des Zuges die dokumentierte Datei mit Bindestrich gelesen, dort 0 offene Eintraege gezaehlt (alle 297 abgehakt) und dem Nutzer 'Findings-Traeger geprueft: 0 offene Eintraege, nichts zu uebertragen' gemeldet. Das war FALSCH: im echten Traeger ohne Bindestrich standen zu diesem Zeitpunkt 9 wartende Befunde von 16:11-16:49, DARUNTER ZWEI NUTZER-AUFTRAEGE vom 07.09.2026 (Brunnen komplett aus dem Dorf entfernen; eigener spaeterer Task fuer Requisiten-Clipping). Sichtbar wurde das erst, als der PostToolUse-Hook nach batch-in-flight --clear von sich aus 'FINDINGS CARRIER: 9 waiting' meldete — nicht durch meine Pruefung. Der Traeger mit Bindestrich ist also ein historischer Rest, dessen eigener Kopftext die Verwechslung aktiv erzeugt. VORSCHLAG: entweder den Rest-Traeger loeschen und Runbook plus Kopfkommentar auf den Pfad ohne Bindestrich stellen, oder die Nennung eines Pfades in der Doku ganz streichen und ausschliesslich 'node scripts/finding.mjs --drain' als Zugang dokumentieren — der Befehl war die ganze Zeit richtig, nur die Datei daneben nicht.

## Punkt 1070: der Autoren-Screenshot ist bei 4 FPS aufgenommen und das CHIEF-Label sitzt ueber dem Huettendach (07.09.2026)

Gemessen 07.09.2026 am committeten verification/151-chief-beside-his-drummer.png des Zweigs feat/1070-chief-to-drummer (HEAD 4a995578c), angesehen in voller Aufloesung. WAS STIMMT: Haeuptling (weisse Kopfbedeckung, gelbes Gewand) steht neben dem Trommler, beide von vorn, Trommeln und Trommelstock im Bild, Szene vollstaendig gestreamt (Huetten, Feuer, Zaun, Wasser am Horizont, Himmel). ZWEI OFFENE PUNKTE FUER DAS BILDURTEIL DES NACHFOLGERS: (1) Der HUD-Zaehler zeigt 4 FPS. Der Container-Befund vom 04.08.2026 haelt fest, dass die Szene bei niedriger Bildrate rund fuenfmal langsamer einstroemt und Suiten mit festen Wartezeiten zu frueh fotografieren; hier ist die Szene zwar sichtbar voll, aber eine Bewegungsaussage — der Haeuptling GEHT sichtbar heraus und kommt an — laesst sich aus einem Standbild bei 4 FPS nicht belegen. Die Gehphase gehoert auf beiden Backends bewegt geprueft, nicht am Einzelbild. (2) Das Sprechzettel-Label 'Chief' schwebt ueber dem Dach der rechten Huette, deutlich oberhalb und links versetzt zu jeder Figur. Ob es damit den Trommler meint, der laut Punktspezifikation AUF DIE HUETTE ZEIGT und das Wort CHIEF spricht, oder ob es fehlplatziert ueber der Figur haengt, ist am Standbild nicht entscheidbar. Beides muss vor dem Landen am laufenden Bild geklaert werden. Nicht als Fehler behauptet — als ungepruefter Rest markiert, weil die Sitzung den Batch-Zaun verloren hat, bevor sie die Suiten fahren konnte.

## User decision 07.09.2026: stereo panner for village speech, and higher pitches for children (07.09.2026)

Operator decision during the bank-game hearing discussion, verbatim: 'Okay, dann brauchen wir einen StereoPanner. Zudem sollen die Kinder zwei Tonhoehen verwenden, die hoeher sind als bei den Erwachsenen. Dann klingt es auch mehr nach Kinderstimmen.' TWO ordered changes. (1) STEREO PANNER: village speech currently has no spatialisation at all -- no PannerNode/StereoPanner/PositionalAudio anywhere in src, speaking.ts phrasePlan returns a scalar peak from a scalar distance, ambience.ts routes every syllable through one mono speechBus. Add a per-utterance stereo position driven by the bearing from the camera to the speaker, so two overlapping voices can be told apart by direction. This is what makes the operator's argument true -- that overlapping teaching voices need not be prevented by hushing, because the player can separate them by ear. (2) CHILD PITCHES: every voice currently shares one carrier pitch and one interval (balance.communication.speechPitchHz 140, speechPitchInterval 1.68 -- a major sixth), so children and adults are acoustically identical. The children get their own, HIGHER low/high pair, which both sounds like children and gives the player a second separation cue independent of direction and level. The two-tone low/high relation itself must stay intact -- it is what carries the whole language (lexicon.ts direction pair is an exact tonal mirror) -- so this is a transposition of the pair, not a new interval, unless the interval is deliberately chosen too. Consequences to carry: the ambience.test.ts speech headroom measurement is calibrated against the deployed audio graph and will need re-measuring for the new pitches; the balance fields are calibratable per CLAUDE.md 2. Both changes are prerequisites for relaxing the adults' hush (see the finding on hearingRadius coupling and the adult-atom-lost exemption). Not yet queued as work-order points -- the operator asked for a numbered summary first.

## Die Hush-Begruendung der Ufer-Karte traegt nicht: hushed haengt an der Kindernaehe, nicht an der Ruf-Tragweite (07.09.2026)

Gemessen 07.09.2026 19:15 beim Ausformulieren der sechs Karten-Aspekte. Die Karte 'Ufer-Ansage' begruendet Aspekt 4 (Verstummen begrenzen) damit, dass Aspekt 3 (Tragweite als Eigenschaft der Aeusserung, Ruf ~22 m) ohne ihn zum stillen Wortverlust wuerde. Diese Kausalkette traegt so NICHT. childrenHear (PlaceLife.tsx:2243-2253) prueft die Distanz KIND->SPRECHENDER Erwachsener gegen balance.communication.hearingRadius; ebenso invitationClear (PlaceLife.tsx:2259-2270) gegen hearingRadius + WORK_ARRIVE_RADIUS. Eine SEPARATE callReach-Groesse fuer die Ruf-Momente laesst beide unveraehrt bei 10 m — das Trennungsbudget bleibt, wie die Karte selbst zusagt, und genau deshalb erzeugt Aspekt 3 keinen zusaetzlichen Hush. Die urspruengliche Begruendung stammt aus dem Backlog-Befund 'Village speech has no stereo bearing', der von einer GLOBALEN Radiusvergroesserung ausging ('Any enlargement of the hearing/carrying radius makes the hush frequent or permanent'); die Karte hat den Aspekt danach auf die Aeusserung verfeinert, die Begruendung aber mitgenommen. WAS STATTDESSEN TRAEGT, ebenfalls gemessen: t.hushed wird in adultWork.ts an drei Stellen gesetzt (339 Einladung, 349 und 352 Grubenwort) und innerhalb einer laufenden Aufgabe NIE zurueckgenommen — das einzige delete steht in 266 beim Giessen einer frischen Initiator-Aufgabe. assertNoOwedWord (176-182) nimmt hushed===true als Freibrief, das geschuldete Wort fallen zu lassen. Seit dem Ufer-Spiel (Punkt 687) laufen die Kinder quer durchs Dorf, 'Kind in Hoerweite' ist also viel haeufiger als bei der Platzierung der Grubenplaetze angenommen, und der einzige Ausgang ist der 180-s-errandSeconds-Backstop (stallSeconds 20 s wird nirgends gelesen — siehe den Backlog-Eintrag dazu). Das ist derselbe Defekt wie die Nutzer-Meldung 'Was ist mit diesen beiden Erwachsenen. Die stehen da die ganze Zeit herum.' FOLGE FUER DEN PUNKTTEXT: Aspekt 4 bleibt faellig und bleibt mit 3+5 gebuendelt (Nutzer-Entscheidung 07.09.2026 19:08, 'Setze alle 6 Punkte so um, wie jetzt in der Karte beschrieben'), aber seine Begruendung wird auf diese Messung umgeschrieben statt auf die Kausalkette der Karte. Dem Nutzer 19:16 gemeldet.

## Der sanktionierte Nicht-Owner-Weg ist unbenutzbar: --request verlangt eine Datei, und der Stand-down verbietet jede Datei (07.09.2026)

Gemessen 07.09.2026 19:10-19:12. Situation: Der Nutzer erteilte in DIESEM Fenster einen Arbeitsauftrag (sechs Aspekte der Karte 'Ufer-Ansage' einreihen), waehrend Sitzung 937c9c08 den Batch-Lock hielt. Das Memory 'user-orders-go-through-the-carrier' und der Kopftext des Traegers nennen dafuer genau einen Weg: node scripts/finding.mjs --request "<Titel>" --spec-file <pfad> --why-file <pfad>. Dieser Weg ist fuer eine Nicht-Owner-Sitzung NICHT GEHBAR, weil --request (scripts/finding.mjs:181-185) die fertige Spezifikation ausschliesslich als DATEI annimmt — es gibt kein --spec/--why als Inline-Text —, der Batch-Stand-down aber JEDE Schreiboperation dieser Sitzung ablehnt. Gemessen abgelehnt wurden: Write nach /tmp/claude-1000/<session>/scratchpad/spec-voice.md, Write nach why-voice.md, bash 'mkdir -p' auf dasselbe Scratchpad-Verzeichnis, und sogar 'git branch -a --sort=-committerdate' (als 'state-changing segment ... on main' zurueckgewiesen). WAS DAGEGEN FUNKTIONIERT, in derselben Sitzung geprueft: finding.mjs --record mit inline --detail laeuft durch, und batch-claim.mjs laeuft durch. Der Traeger selbst ist also nicht gesperrt — nur der Umweg ueber Dateien, den ausgerechnet der --request-Pfad erzwingt. WIRKUNG: Der eine Mechanismus, der einen Nutzer-Auftrag aus einem Nicht-Owner-Fenster nachweisbar an den Owner uebergibt, faellt genau dann aus, wenn er gebraucht wird; als Ersatz blieb nur der Batch-Anspruch, also ein echter Eingriff in den laufenden Batch (der Nutzer hat ihn 07.09.2026 19:12 ausdruecklich gewaehlt). VORSCHLAG: --request zusaetzlich --spec/--why als Inline-Flags annehmen lassen, so wie --record es fuer --detail bereits tut; dann braucht der Nicht-Owner-Weg keine Datei und keinen Batch-Anspruch. Reproduzierbar: aus einer Sitzung ohne Lock ein Write in das eigene Scratchpad versuchen.

## Gegenbeleg: am 06.09. gingen drei --request-Uebergaben aus einem Nicht-Owner-Fenster gegen einen LEBENDEN Owner durch (07.09.2026)

Gemessen 07.09.2026 19:20 auf Nachfrage des Nutzers ('Bisher konntest du doch immer Specs ohne Batch uebergeben, oder?'). ERGAENZT den Befund 'Der sanktionierte Nicht-Owner-Weg ist unbenutzbar'. BELEG: Der Traeger enthaelt 14 [request]-Eintraege; die juengsten drei stammen vom 2026-09-06T11:52:27Z, 11:52:54Z und 11:53:22Z, Sitzungs-Tag 6c6d1be1, und wurden zu den Punkten 1064, 1065 und 1066. Aus .claude/batch-activity.jsonl: der Lock gehoerte zu diesem Zeitpunkt b7321dff (owner-claim 2026-09-06T10:35:51Z 'successor-converted-pending-spawn'), das naechste Ereignis ist erst 'pause awaiting-user' um 12:10:47Z, und b7321dff sendete um 11:37, 11:46, 11:56 und 12:01 foreground-activity mit lebender pid 2387673 (process-exit erst 12:01:23Z). 6c6d1be1 selbst beansprucht den Lock erst 12:32:17Z. Also: Nicht-Owner-Fenster, lebender Fremd-Owner, drei erfolgreiche Datei-basierte Uebergaben. WAECHTER UNVERAENDERT: ownershipStandDownDecision (board-first-core.mjs:163-206) blockiert seit 23cee76d4 vom 24.08.2026 jedes Edit/Write/MultiEdit/NotebookEdit/Agent ohne Pfadausnahme (einzige Ausnahmen: isBoardFile, paused===true, isWorktreeCheckout); seit dem 06.09. gibt es keinen Commit auf board-first-core.mjs, board-first-guard.mjs, command-classify-core.mjs oder batch-lease-core.mjs. HEUTE GEMESSEN ABGELEHNT in derselben Lage: Write ins eigene Scratchpad (zweimal, verschiedene Dateien), 'mkdir -p' auf ein BEREITS BESTEHENDES Scratchpad-Verzeichnis, 'git branch -a --sort=-committerdate'. NICHT AUFGEKLAERT und deshalb nicht als Regression behauptet: ueber welchen Schreibweg 6c6d1be1 seine --spec-file/--why-file-Dateien am 06.09. erzeugt hat. Die Klassifikation urteilt segmentweise am Kommando-KOPF (command-classify-core.mjs isMutatingSegment/segmentIntent), 'node' ist kein schreibender Kopf — ein 'node -e' mit writeFileSync oder ein Heredoc koennte also durchgelaufen sein, waehrend das Write-Werkzeug abgelehnt wird. Das waere kein funktionierender Weg, sondern ein Loch: derselbe Vorgang haengt davon ab, welches Werkzeug man waehlt. BEIDE Auflagen des Vorschlags bleiben: --request Inline-Flags geben (dann braucht der Weg keine Datei), UND entscheiden, ob die Kopf-Klassifikation ein Loch ist oder eine gewollte Ausnahme.
- 2026-09-07 user proposal (ChatGPT) — an OpenAI "owner-assistant" would take the owner work
  itself: hand it point brief, git status, author report, review receipt and verify digest, get
  back STATE/VERDICT/NEXT_COMMAND/RISKS/NEEDS_CLAUDE_JUDGMENT, and normally just run NEXT_COMMAND.
  VERIFIED, not assumed: `scripts/ask-astra.mjs` really does carry --kind diagnose|audit|enumerate|
  explain with --file/--log/--diff, so a fifth kind `owner-step` would be small, and the cost
  diagnosis holds (07.09.: Opus 5 141k output against 28.4M cache-read, Fable 486k against 43.9M —
  the spend is context, not thinking). THREE OBJECTIONS: the middle of the proposal is already
  routed (diff inspection, log diagnosis and test-result judgment are our diagnose/audit and have
  gone to Astra since 14:48; only "analyse state, determine the next step" is new); ask-astra
  fetches nothing, so the SELECTION of the material is the judgment work, and a fixed five-artefact
  packet is mechanical exactly where we really burn context — chasing a red into a file nobody
  predicted; and running NEXT_COMMAND unread abolishes the check instead of moving it, against our
  own rule that a reviewer handed a finished list checks that list. MEASURED remainder: of 374 open
  points 115 stay here through the verification carve-out, 196 go to Astra unmarked and 62 as hard;
  only 19 of the 115 matched on an incidental word (webgpu/webgl/visual/both backends), so cutting
  the markers narrower would move 5 % of the queue. `prefer-astra` is already the top switch
  setting. RECOMMENDATION: build `owner-step` as a fifth ask-astra kind but NOT as the normal
  path — only for the red triage after a verify run, where the material really is bounded (log,
  diff, charge ledger); NEEDS_CLAUDE_JUDGMENT stays a hard gate and no NEXT_COMMAND runs unread
  where the step is irreversible (landing, merge, push, tag). Not built: the user asked for an
  answer only (07.09.2026, 21:59). Not a work-order point under the CLAUDE.md §2 intake rule — no
  player impact, no risk, no blockade, and it adds rather than deletes.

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

## The polish suite's recorded cost is a quarter of what it measures (measured 08.09.2026)

`run-wait.mjs --await` announces `expected 5m 41s` for the `polish` suite and declares the wait
HUNG at 2.5x that. Measured on this host the same day: 27m 17s, 32m 18s and 24m 41s for three
separate green runs. The consequence is not cosmetic — an honest blocking wait on a healthy run is
told it is a standstill and advised to "end the run rather than waiting again", which is exactly
the wrong move, and the batch emergency lane records the wait as hung. Related, and with the same
root: `batch-in-flight.mjs` refuses to record a waiting position for such a run, because the suite
writes its log only when a suite finishes, so the evidence check reads the log as "silent for 24
min" while the run is demonstrably writing a frame every three minutes. No player impact; the fix
is a re-measurement of the cost table, not a mechanism.

## The flow suite's chief frame may claim a pairing its village does not show (measured 08.09.2026)

`verification/04-chief-outside-his-hut.png` is declared "the chief standing beside his drummer,
both seen from the front" (`scripts/verify/flow.mjs`), and the version the 07.09.2026 22:21 run drew
shows the chief half BEHIND a second figure carrying a pole, with the drums several metres to their
left beside a third man. The geometry point 1070 really proves — one stride beside the drummer,
abreast, same bearing — is measured by `polish.mjs` in the BAMBARA village, while flow photographs
the NUBIAN one, where nothing checks the pairing before the shutter. Either the label overclaims
for that village or the walk lands him elsewhere there. The freshly drawn frame was not committed
and the older one was not re-judged, so this is a question, not a measured defect: no player impact,
and the mechanism itself is proven where it is checked.

## Infrastructure grew threefold while the game stood still (measured 08.09.2026)

Line counts on `main`, taken from the git history: `scripts/` went 97,542 lines (06.08.) →
191,757 (20.08.) → 266,859 (01.09.) → 273,603 (08.09.). `src/` without tests went 54,256 →
63,122 → 63,324 → 66,038 — between 20.08. and 01.09. that is 202 lines of game code in twelve
days. Open `TASKS.md` points over the same span: 118 → 237 → 358 → 374. Merges per day on `main`
held at 9–16 from 19.08. to 28.08. and fell to 1–4 from 29.08. onward, so the merge count read
healthy for the ten days in which almost everything merged was infrastructure. The infrastructure
freeze of 01.09. is measurable: `scripts/` has since grown 6,700 rather than 75,000 lines per week.
No player impact and no mechanism to build — this is the evidence base for the open Umsteuerung
measures 4–9, recorded so the next stocktaking does not have to re-derive it.

## The play rock's measured radius is an upper bound, not the surface (measured 08.09.2026)

`playRockSurface.ts` bins each triangle EDGE's crossing of a ring height by bearing and keeps
the LARGEST radius in each bin (`measure`, ~line 93); `fillGaps` then copies a neighbour's
radius into any bin no edge crossed. Both err outward: the drawn face between two vertices lies
INSIDE the radius of those vertices, so the answer is the circumscribed radius of the facet,
not the facet. `reachFrom` therefore places the touching hand a little too far out — a hair of
air rather than a hand through the stone, which is the harmless direction. Magnitude, measured
against the constants: `PROFILE_BINS = 32` gives 11.25° bins, and the lookup rounds to the
NEAREST bin, so the worst chord sagitta on a 1.2 m rock is 1.2·(1−cos 5.625°) ≈ 5.8 mm — under
a centimetre, against a spec tolerance of "a few centimetres, never through it"
(work-order 1065 PART A). Found by GPT-6 Astra's cross-vendor review of d35e890 and rated P1
there; the measurement above is why it is filed here instead: no reproducible player impact,
no blockade, and nothing deleted or simplified by fixing it (CLAUDE.md §2 finding intake). The
exact fix, if the tolerance ever tightens, is to intersect the requested radial ray with the
actual triangle cross-section rather than binning its endpoints. Note that `fillGaps` has no
such bound — a bin with no crossing takes a neighbour's radius whole — so a much coarser rock
mesh would need this looked at again.
## The polish runtime expectation is a quarter of the measured one (measured 08.09.2026)

`run-wait.mjs --plan polish` promises 5m 41s and 21 frames; the constant behind it
(`scripts/verify/run-wait-core.mjs` `polish: 340.9`, mirrored from
`docs/picture-check-cost.md` §1, whose measurement window is 25.–27.07.2026) is six weeks old.
Measured over every FULL-suite polish run record in this checkout and its worktrees
(`local/verify-logs/*.run.json`, `--section` runs excluded): 19 runs, median 1658.6 s; the 14
passing ones median 1614.0 s at 44 frames; the nine passing WebGL-2 ones median 1470.0 s. The
consequence is a false verdict, not a lost run: `--await` gives up after 9m 01s, calls the run
HUNG at 20 min and books it into the emergency lane as a standstill, while the Chrome GPU and
renderer processes are measurably computing at 69 % and 33 % and the dev server stands. The run
itself finishes and its completion notification arrives, so the wait is recoverable by declaring
it with `batch-in-flight --waiting-on`. `scripts/measure-picture-cost.mjs` reports a polish median
of 127.0 s over 15 runs, which is lower still — it appears to count PARTIAL `--section` runs, so
refreshing the table needs that separation first. No player impact and no blockade under the
infrastructure freeze; recorded so the next refresh of §1 does not have to re-derive it.

## The play rock's binned radius is a circumscribed bound, not its surface (measured 08.09.2026)

`playRockSurface.measure` keeps, per 11.25° bin, the LARGEST radius at which an edge of the
drawn face crosses that bin, and `fillGaps` copies a neighbouring bin into an empty one. Both
round outward, so the radius a toucher is placed against is the bin's circumscribed bound rather
than the face inside it. GPT-6 Astra rated it P1 in the `d35e890` round of work-order 1065.
Measured against the shipped `PROFILE_BINS = 32` on a 1.2 m play rock the worst case is under
5.8 mm — an order under the few-centimetre tolerance the tap is judged at (`TOUCH_GAP` 3 cm,
the browser check 6 cm), and it errs toward AIR rather than through the stone, so the hand
never disappears into the rock. The exact fix, when the file is open anyway: keep the minimum
radius over the bin's own edge samples instead of the maximum, and interpolate an empty bin
between its two neighbours rather than copying one. No player impact and no blockade, so it is
filed here under the CLAUDE.md §2 intake rule instead of becoming a point.

## The clothing research carries adults, not children (discussion 08.09.2026, no code change)

The user asked whether the village figures have a sex. They do not: `child` and `villager`
carry a grammatical gender and nothing else, a bank child has role, arrival and heading but no
such field, the bodies differ only in scale, cloth, role, kneeling and legs, and `dress.ts`
knows six seasonal wraps and no sex at all.

Whether that should change is a design question, and the corpus answers only half of it.
`docs/peoples-1890.md` distinguishes women and men extensively and with sources — the Zulu
isidwaba against the isipuku worn "by males and females", the Tuareg tagelmust explicitly "by
men, not women", the Swahili kanga period-correct from 1876-86, the two cloths of Bambara and
Hausa women in Barth, the larger Nama and San leather cloak an infant is carried in, the Somali
chignon in its dark blue bag with no face veil, and the standing warning that Atlas Berber women
do NOT veil. For CHILDREN the same research yields almost nothing: Pedi herd boys, San children
often without even a cloak, and Barth's schoolboys. A girl or a boy would therefore be largely
invented, which CLAUDE.md §2 forbids; the documented difference between children is the WORKING
ROLE, not the dress.

Two hooks if it is ever decided. The journal already tells the player that among the Tuareg it
is the men who go veiled and not the women, while the picture shows sexless cones — that is the
strongest entry point, because the text already claims what the scene does not show. And the
hold-Ctrl label knows only the KIND today, so a visibly female figure needs a noun per figure
rather than per kind. One warning for any such build: the corpus's passages on women's clothing
run straight into period reports of extensive nakedness, so a depiction would have to clothe
deliberately against its own source, and that choice would have to be argued rather than made
silently.

Why the dress work never split by sex, from the record rather than from memory. The order of
16.07.2026 behind point 137 named two axes and sex was not one of them — "deutliche Unterschiede
bzgl. der Kleidung je nach Region und Jahreszeit" (`docs/tasks-archive.md`, point 137) — and
design.md carries no sex for the inhabitants to this day. The research pass was read with the
SEASONAL question: §2.6 asks whether the same person wears more in the cold and §7 is a pure
season sweep, so the women's and men's material in §2 was never put as its own question; where
the source does touch sex it reports NO difference, the isipuku being worn "by males and
females". The body could not have carried it either: point 120g recorded on 16.07.2026 that the
primitive figures cannot even show a wrap worn differently, and arms arrived only with point 479
on 03.08.2026, so the one shape change ever built is the Somali head-muffle. And the system has
the wrong axis for it: `dress.ts` hangs on physical drivers (coldness, harmattan, karif), while
sex has no driver and would be a per-figure attribute rather than another table row.

One inconsistency found on the way, small and real: `docs/design-reference.md` §19.15 states for
the Tuareg that "the wealthier MEN wear the bernus", while the scene puts the cloak on roughly a
third of ARBITRARY figures — a rank gate standing where the source names a rank AND sex gate. It
is the only place where the current depiction contradicts its own recorded source, and the
cheapest thing to correct if the topic is ever picked up.

## The LARGE run of 08.09.2026 started on a machine that was not quiet

The quiet-machine check of the 1065 LARGE run reported MACHINE NOT QUIET at the shutter: a
forgotten vite dev server from that very checkout was still running (pid 2848232, port 42729),
and GPU load could not be read at all on this host (no sysfs `gpu_busy_percent`, no `nvidia-smi`).
The pick contained startup, polish, voice, settings, enrichments and benchmark — precisely the
timing-sensitive suites. The run proceeded and its pass/fail verdicts stand; its TIMING verdicts
cover nothing, which is 115 minutes of measurement thrown away. The server was left alive because
the run was still using the tree. Not filed as a point: point 296 already owns the quiet-machine
check, and the fix is operational — shut the dev servers down before a LARGE run, not more
mechanism.

## A red first backend lane ends the LARGE run, so the second lane never runs

Read on 08.09.2026 while reporting progress: with the WebGL 2 lane near its end and three suites
already carrying a CANDIDATE REAL FAILURE, the remaining runtime was reported as "the same round
again on WebGPU". That round cannot come. The run ended with exit 1 after 115m 20s and its
receipt names `backend: WebGL 2` alone — a red first lane terminates the run. The consequence for
any progress report: once lane one carries a candidate real failure, the remainder is the rest of
lane one, never a second lane, and the covering second-backend run has to be started separately —
which is exactly what `render-verify-guard` then demands before the branch may merge. The runner
behaves correctly here; what was wrong was the reading of it, so this is a note rather than a
point.

## The polish retry hangs after a red, and its expected runtime is stale

Measured 08.09.2026. After a red first attempt, `run-all` started the prescribed retry (point
200) and then wrote nothing for 24 minutes: `polish.mjs` alive at 2 % CPU, two Chrome instances
standing, the log ending at the retry line. `run-wait --await` booked the run as HUNG after
51m 30s — two and a half times the 5m 41s expectation — and pointed at killing it rather than
waiting again; SIGTERM did not clear the processes, SIGKILL did. Open: whether the retry raises
its own dev server and wedges on the occupied port or on the first attempt's still-open Chrome.
Noticed beside it: polish takes about 28 minutes on this machine against the
`expectedRuntimeMs` of 340900 ms recorded in run.json, so every hang detection fires early.
Infrastructure, and the freeze (CLAUDE.md §2) keeps it here until it reproducibly blocks.

## The scattered boulders are far darker than the play rocks

Seen on the picture evidence `187-child-on-the-boulder` (09.09.2026, both backends): the stone
the child stands on reads almost black, while the two play rocks in the same village
(`687-bank-play-rocks`) stand there a light stone grey. Both sit on the same bright sand under
the same sun. The scattered stone comes from `buildRock` (dodecahedron, detail 0, tint
`#8a8178`), the play rocks from `buildPlayRock` (detail 1, its own weathering); the scattered
stones also share the `GroundScatter` material with the grass tufts, whose `colorNode` runs
through `seasonTintNode`. To check: whether the season tint or the coarse faceting of the
detail-0 mesh darkens them. No blocker — the climb reads on both backends — but it looks wrong
to a human eye.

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

## Two polish runs on one checkout tear each other up (09.09.2026)

Non-blocking, collected. On 09.09.2026 two `polish` runs were started 7.3 s
apart on the SAME checkout while a third was still finishing. Both drew into
the one `verification/` directory, wrote partial frame sets (32 and 35 of 48)
and exited 1; neither log printed a single section, so neither carried a red
anybody could own. Both were signed off as crashes with their evidence, and the
fresh WebGL 2 run afterwards came back green.

Nothing stops the second start: the quiet-machine check NAMES the leftovers and
lets the run proceed by design. Whether that is worth a refusal rather than a
warning is a judgement for whoever next touches that check — it costs two runs
each time, and it happened twice in one night.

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

## `wait-lease --status` calls a dead run's lease running (measured 10.09.2026)

Non-blocking, collected. `node scripts/wait-lease.mjs --status` reported three leases as `running`
at session start today while all three processes were gone — the LARGE runs of the session that had
died with the container. `waitTimeoutDecision` in `scripts/wait-lease-core.mjs` derives the state
from `deadlineAt` and `hungAt` alone and never asks whether the pid is alive, so a lease of a dead
run reads as live until its own deadline crosses, which for a LARGE is over an hour away.

It cost nothing here: `--release` cleared all three and `.claude/wait-leases.json` went back to the
empty state it is committed in. What it can cost is a session that believes the line and waits for
a run nobody is running — the shape the whole await mechanism exists to prevent. The lease already
records `pid` and `pidStartedAt`, so the liveness check is a comparison it can already make.

## The fill frame's camera picks a side without checking it (09.09.2026)

Non-blocking, collected. The frame of the water carrier now stands square to
the walk into the water rather than on the line from the world origin, which is
what made the dip legible at all. GPT-6 Astra pointed out in the same review
that the perpendicular has TWO sides and the code takes one of them unchecked:
with a bank that curves, the chosen anchor can land inside land even when the
other side is open, and nothing measures clearance before the shutter.

It is not a defect in the one village the PoC draws — the frame was judged and
it carries its subject — so it stays collected rather than becoming a point.
Whoever adds a second river village decides it there, with a ground sample at
both candidates and the one nearer the carrier's own footing winning.

The frame it describes was shed from feat/1065-teaching-hands-touch with the
rest of the water carrier on 10.09.2026 and belongs to work-order 1087 now. The
finding is kept here rather than deleted, because the camera will be rebuilt.

- **`run-wait.mjs --await` resolves a relative log against the main worktree, then blames the caller.**
  Measured 10.09.2026. Called from a worktree with the log path relative to that worktree,
  it answered "no verify run record at <path>. … A run started through `npm test` … writes
  one beside its log; a suite started by hand does not." The record existed, and the run had
  been started through the wrapper — the message diagnoses the wrong cause and sends the
  caller off to restart a two-hour run. An absolute path works. Non-blocking: the remedy is
  to resolve the path against the caller's cwd, or to say "not found at <resolved path>"
  instead of asserting how the run was started.

- **A commissioned author closes with an empty commit.**
  Measured 10.09.2026 on point 1088: the Astra lane's final commit `d5d5c87` ("Complete the
  authored changes") carries no file at all, and it is the commit the branch tip stands on,
  so the tip's subject describes nothing that was written. Non-blocking: it costs a reader
  one lookup to find the commit that holds the work. The remedy is for the lane to skip the
  closing commit when the tree is already clean.

## A run the operator ends himself is recorded as a CRASHED RUN (11.09.2026)

Non-blocking, collected. `render-verify-guard` keeps a list of runs that "died
rather than reported", and it grew by two on 11.09.2026 — both of them WebGL 2
`polish` passes this session terminated on purpose: one on the explicit
instruction of `run-wait --await` ("end the run rather than waiting again"), one
by a `pkill` of my own. A deliberate SIGTERM is not an observed failure of the
product, but it enters the same list and leaves it only through the same
signature as a real crash.

It costs nothing but the signature, and the signature is honest work — the
record does say what happened. Kept here rather than made a point because
nothing is blocked and nobody is misled: the list names the backend, the suite
and the minute, and a reader who was there knows which is which. Whoever
touches that recorder next can carry the operator's own termination as its own
outcome, so the crash list stays a list of crashes.

## The tagged child's head flattens with its crouch (11.09.2026)

Non-blocking, collected; target point 687. `PlaceLife.tsx` squats a tagged child
with `g.scale.set(1, CROUCH_SQUAT, 1)` on its whole group, and that reaches the
head sphere: at 0.66 the skull is drawn as a disc.

Point 1085 measured the identical artefact on the water carrier at 0.72 — a
deflated ball hovering over a traffic cone — and fixed it by handing `Figure` the
caller's squash through a `squat` prop. Note what that fix had to be: a local
`scale.y` on the head CANNOT undo the squash, because the squash sits on the
figure's group ABOVE the trunk and the trunk is rotated by the lean, so the exact
inverse is `Rx(-lean) · diag(1,1/s,1)` — a counter-rotation as well as a stretch.
The check that proves it reads the head off its WORLD MATRIX; a `Box3` over the
same head called it 0.73 where the matrix calls it 1.000, because a box's corners
swing out under the counter-rotation.

The tagged child does not pass that prop and keeps the flattened head.
Pre-existing and fast-moving, no player blockade, so it waits here: the fix is the
one prop on the child's `Figure`, and the check is the matrix reading, not a box.

## A `--section` run pays a cold browser and dev-server boot every time (11.09.2026)

Measured on point 1085: `verify polish --section=adult-errands` takes 110 s, of
which the 18 assertions are a fraction — the rest is the quiet-machine check, the
GPU preflight with its own browser, and `starting dev server` (the 504 "Outdated
Optimize Dep" errors in the same logs are the server being rebuilt under a test).
`scripts/verify/_server.mjs` reuses nothing between runs. A warm server held across
the section runs of one development cycle would take the cheap rung from ~110 s to
an estimated ~25 s and is the largest structural lever left after point 1104 — but
it is a rebuild of the server lifecycle, not a small change, so it waits here.

## A teaching arrival outside the player's earshot shows nothing at all (11.09.2026)

Measured while landing point 1110. A runner that arrives, reaches the stone and
holds a perfectly good contact — 1.37 mm solved gap — draws **no gesture at all**
if it stands beyond the 10 m hearing radius: `speakBankUtterance` calls
`gestureIfHeard`, which rests the arm (point 580). The child then walks to the
rock and simply stands there, arm down, and the teaching moment the player is
meant to read never exists.

That gate is pre-existing and deliberate. What 1110 changed is how OFTEN it is
hit: the alternate-facet search added for the contact fix can pick a stand well
round the flank, and a measured +25° approach put the runner 10.43 m from the
listener where the straight-in stand is closer. So silent, armless arrivals are
now somewhat more likely than before.

No player blockade — the tap moment at the near rock is unaffected and the round
still teaches — so it waits here rather than becoming a point. Two directions if
it is ever picked up: prefer the audible stand among equally good candidates, or
let the arm reach even when the word is not heard, on the grounds that a hand on
a stone is a thing you can SEE from outside earshot. The second is a design
question for `design.md` 13.4, not a bug fix.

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

## First-person ground micro-detail fails on both `main` and every branch (12.09.2026)

`settings --section=ground-detail` fails its edge-energy check on WebGL 2 with a laplacian
mean of 1.06-1.07, measured on `main` at bf27c94e6 and again on an unrelated feature branch
at f14ce3438. It touches no feature diff and holds finished work hostage in every whole-suite
run it appears in, which is exactly the attribution the 10.09.2026 decision decoupled.
Non-blocking and collected here: it needs its own point once someone measures whether the
ground really lost its micro-detail or the bar drifted.

## LOW now allocates a velocity attachment it never reads (12.09.2026)

Point 1112's repair keeps the scene MRT identical in every mode, so the LOW graphics
level allocates and writes an RGBA16F velocity attachment although no temporal resolve
consumes it. Calculated, not measured: 8 bytes per render pixel, ~10.4 MB of additional
logical payload per full image write at 1440x900 / DPR 1, ~593 MiB/s at 60 writes per
second. Overdraw, clears, compression and tiling are not represented, and no frame time
was taken. Omitting velocity on LOW would change the fragment layout again and bring the
relink the repair exists to remove, so the alternative is a second scene pass, not a
smaller MRT. Non-blocking: the LOW picture draws, and no measurement says the fill cost
is player-visible. It needs its own point only once someone measures the frame time on a
weak GPU.

## What the closing regression actually costs, measured at one point (12.09.2026)

Measured across point 1112's twelve suite runs (161 min of suite wall clock): the cheap
ladder works — iteration ran on 1-3 minute sections and the full regression ran exactly
once, at the end, where it found no side effect of the point at all. The cost now sits in
that single round: 138 of the 161 minutes are the two closing passes (WebGL 2, 98 min
against an expectation of 25; WebGPU, 40 min), and three causes multiply. The regression
starts chronically red and no red belongs to the point under test (ground-detail,
dressing-growth, chief-to-drummer, the fill-pose staging, the Victoria Falls frame); every
red suite is retried once, so three red suites become six passes rather than three; and the
result then carries "MACHINE STATE UNKNOWN" and "UNDER LOAD — NOT AUTHORITATIVE" and asks
for another run. Each foreign red afterwards costs hand work in the charge ledger.

The point for this already exists and is open: 1089 describes the same thing from the
measurement at point 1065. What this measurement adds is that the cure is not another
process mechanism but the four or five chronically red checks themselves — repair them, or
lay each down once as a classified baseline (measure 1 of point 1104, done so far for a
single red). Non-blocking and collected here on the user's instruction of 12.09.2026 to
discuss this first and change nothing in the process yet.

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

## Der Saum-Test des Erdhaufens beweist die Saumschließung nicht (14.09.2026)

`src/scenes/place/digSpoilGeometry.test.ts` prüft, dass die Vertex-Positionen des
Polar-Netzes eindeutig sind. Das beweist die Eigenschaft nicht, die der Test tragen
soll: ließe man die umlaufenden Dreiecke am Saum weg, blieben diese Zusicherung und
die Normalen-Prüfungen grün. Belastbar wäre eine Kantenzählung — nur die Kanten des
Außenrands haben ein inzidentes Dreieck, alle anderen zwei.

Gefunden von GPT-6 Astra im cross-vendor Review von d9e60b3c0 (P3, Gesamturteil
merge). Kein Produktdefekt: das Netz ist nachgerechnet korrekt, nur der Test hält
weniger, als er verspricht. Nicht sofort behoben, weil der Zweig zu diesem Zeitpunkt
unter einem laufenden Zwei-Backend-Bildlauf stand und eine Änderung ihn entwertet
hätte.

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

## Lebendigkeit wird aus der Buchhaltung abgeleitet statt am Prozess gemessen (14.09.2026)

Zwei Ausprägungen derselben Abkürzung an einem Vormittag, beide an der laufenden
Zwei-Backend-LARGE für Punkt 1056 gemessen. Ausführlich steht der Fall als §3.272 in
der Retrospektive; hier nur, was am Mechanismus zu tun bliebe.

ERSTENS die Ernte-Anweisung. Die Warteschlangen-Karte erklärte den Lauf für verwaist
und wies an, ihn neu aufzusetzen. Tot war nur sein Besitzer; der Lauf stand nach 43
Minuten in den langen Suiten. Ein Neuaufsetzen hätte diese 43 Minuten weggeworfen.
Wer einen Lauf für verwaist erklärt, muss getrennt messen und getrennt melden, ob
sein BESITZER lebt und ob ER lebt — aus einem toten Besitzer folgt eine Adoption
(`--adopt`), nie ein Neustart.

ZWEITENS die In-Flight-Prüfung. Sie wies die Deklaration der Wartestellung mit
`evidence-gone` und der Begründung „log silent for 28 min" ab, während der Lauf
nachweislich rechnete: chrome-headless auf 63,3 % und 49,5 % CPU bei 17:50 bzw. 13:56
CPU-Zeit, zwei frische Beweisbilder binnen fünf Minuten. Die `polish`-Suite schreibt
ihre Logzeile erst am Suite-Ende und läuft im Median 55 Minuten — die Mtime des Logs
ist in dieser Spanne per Konstruktion alt. Der Fortschrittsbeweis einer Bildsuite sind
die geschriebenen FRAMES und die CPU-Zeit des Browsers, nicht die Logdatei.

Nicht umgesetzt wegen des Infrastruktur-Freezes: Beide Fälle wurden erkannt und
umgangen, keiner hat Spielarbeit dauerhaft blockiert. Die Umgehung für den zweiten
ist eine Deklaration ohne `--log`, die auf der Worktree-Aktivität durchgeht.

NEBENBEFUND aus demselben Vormittag: Jeder aufgezeichnete Befund verändert den
Quellen-Fingerprint der Retrospektive und meldet sie damit als STALE. Der geforderte
Refresh erzeugt dann eine Änderung, die nur aus Fingerprint und Zeitstempel besteht.
Zweimal hintereinander gemessen. Ein Tretrad, kein Defekt — aber es kostet je einen
Lauf und einen Commit.

## Ein vom Nutzer erlassenes Closing kostet dreizehn einzelne Verzichtsbuchungen (14.09.2026)

Beim `poc`-Tag vom 14.09.2026 hat der Nutzer den Closing-Durchlauf ausdrücklich
erlassen („In diesem Fall ist kein Closing-Durchlauf notwendig"). `closing-guard`
verweigerte das Tag bei 0/13 Schritten; sein einziger vorgesehener Weg ist, JEDEN
der dreizehn Schritte einzeln mit der Verzichtserklärung als Evidenz zu buchen.
Zusätzlich lehnt `regression-after-cleanup` eine wortgleiche Evidenz zu
`large-regression` ab — der Verzicht braucht also zwei verschieden formulierte
Texte für denselben Sachverhalt.

Inhaltlich ist das richtig: der Verzicht bleibt als Text in der Checkliste stehen,
statt als erfundene Grün-Meldung zu verschwinden. Es fehlt nur der eine Befehl
dafür, etwa ein `--waive-all "<Zitat des Nutzers>"`, das die dreizehn Buchungen mit
je eigener Formulierung setzt.

Nicht umgesetzt wegen des Infrastruktur-Freezes: kein Spielerimpakt, keine
Blockade — der Weg existiert und wurde gegangen, er ist nur umständlich.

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

## Der deckende Lauf stirbt mit seinem Arbeitsverzeichnis (15.09.2026)

Die beiden deckenden `polish`-Läufe für Punkt 1127 liefen im Arbeitsverzeichnis
des Punktes. Beim Landen räumt die Kette das Verzeichnis ab — und mit ihm das
Protokoll (`local/verify-logs/`) und den Laufdatensatz (`.claude/render-verify-state.json`),
die beide PRO Checkout liegen. Auf `main` steht danach ein Bildwächter, der von
zwei gefahrenen Läufen nichts weiß, obwohl die Bilder selbst als
`verification/*.png` im Repositorium committet sind.

Ausweg war eine protokollierte Ausnahme (`render-verify-guard --defer`) mit den
Messwerten im Text — also genau die Handschrift, die das Ladenbuch abschaffen
sollte. Der billige Weg wäre, den Laufdatensatz beim Landen aus dem
Arbeitsverzeichnis in den Haupt-Checkout zu übernehmen, bevor das Verzeichnis
fällt; die Kette weiß an dieser Stelle beides.

Nicht als Punkt eingereiht wegen des Infrastruktur-Freezes: kein Spielerimpakt,
keine stehende Blockade — der Weg existiert und wurde gegangen. Kommt es
wieder, gehört es zu Punkt 1123, der schon zwei Defekte derselben Familie trägt.

ERLEDIGT (17.09.2026): es kam wieder und wurde als Punkt 1142 gefahren.
Laufdatensatz und Protokoll liegen jetzt im Haupt-Checkout, und der Wächter
liest einen Lauf über den Commit, den er nennt — nach dem Merge ein Vorfahr von
`main`.

## Der Bildschirm-Wächter verweigert jeden Zug, wenn die Sitzung im Arbeitsverzeichnis steht (15.09.2026)

Der Stop-Wächter liest `.claude/dashboard-state.json` AUS DEM VERZEICHNIS, in dem
er läuft. Ein Arbeitsverzeichnis eines Punktes hat eine eigene, praktisch leere
Fassung dieser Datei — ohne `dashboardPath` und ohne Veröffentlichungs-Eintrag.
Steht die Sitzung dort, findet er keine Registrierung und meldet "BATCH DASHBOARD
NOT REGISTERED", obwohl Board, Fokus und Registrierung im Haupt-Checkout tadellos
stehen und derselbe Wächter von dort grün ist.

Gemessen am 15.09.2026: der Wächter hat vier Züge hintereinander verweigert.
Aus dem Haupt-Checkout mit derselben Sitzungs-ID auf stdin war er still; aus dem
Arbeitsverzeichnis blockierte er. Nachregistrieren HILFT DORT NICHT — `--synced`
verweigert im Arbeitsverzeichnis mit "this board was never published", weil auch
der Veröffentlichungs-Eintrag pro Checkout liegt.

Die Reparatur ist, das Arbeitsverzeichnis der Sitzung im Haupt-Checkout zu
lassen und Befehle für den Punkt-Checkout mit `git -C` oder in einer Subshell zu
fahren, statt mit `cd` dorthin zu wandern. Das deckt sich mit der stehenden
Notiz "Session cwd stays in main tree".

Nicht als Punkt eingereiht wegen des Infrastruktur-Freezes: kein Spielerimpakt,
und der Weg daran vorbei ist eine Verhaltensregel, keine Änderung. Kommt es
wieder, wäre der billige Weg, den Marker aus dem gemeinsamen Git-Verzeichnis zu
lesen statt aus dem laufenden Checkout — die Registrierung gilt ohnehin für die
ganze Batch, nicht für einen Checkout.

## Die Wartehilfe erklärt einen gesunden Bild-Lauf für hängend (15.09.2026)

`run-wait.mjs --await` meldet "HUNG" und rät zum Abbruch, sobald ein Lauf das
2,5-fache seiner ERWARTUNG überschreitet. Für `polish` ist diese Erwartung
5m 41s aus der Median-Tabelle — derselbe Aufruf druckt zwei Zeilen darüber
seine eigene Beobachtungsreihe: 9,9 bis 61,5 Minuten, Median 55,2, über sechs
Läufe. Die Abbruchschwelle liegt damit bei 14 Minuten, also unterhalb der
Hälfte dessen, was das Werkzeug selbst als typisch ausweist.

Gemessen am 15.09.2026: der Alleinlauf der Bild-Suite wurde nach 18m 16s als
hängend erfasst, während er alle drei Minuten ein Bild schrieb und der
GPU-Prozess auf 68 % stand. Gefolgt wäre der Rat, einen gesunden Lauf
abzuwürgen — und ein Abbruch deckt nichts, also hätte er den Lauf ein zweites
Mal gekostet.

Nicht als Punkt eingereiht wegen des Infrastruktur-Freezes: kein Spielerimpakt,
und der Weg daran vorbei ist gemessenes Urteil statt Gehorsam. Der billige Weg
wäre, die Schwelle an die BEOBACHTETE Bandbreite zu hängen statt an die
Median-Tabelle, wo beide ohnehin nebeneinander gedruckt werden.

Zum dritten Mal gemessen, 15.09.2026, 10:49, beim Deckungsbeweis des Punktes
1126: derselbe Rat nach 29m 19s, während der Lauf zwei Minuten zuvor noch
Bilder schrieb. Ich habe hier zunächst einen Arbeitsauftrag daraus gemacht und
ihn wieder zurückgenommen — genau das meint §2 mit „Duplikate werden
geschlossen, nicht neu mechanisiert". Die Zählung bleibt: dreimal gesehen,
dreimal ohne Spielerimpakt, weiterhin kein Punkt.

## Der batch-resume-Kopf nach /clear ist auf den Sitzungsbeginn eingefroren (15.09.2026)

Gemessen 15.09.2026, 12:08–12:12: Die `SessionStart:clear`-Zeile meldete „402
open point(s); the first in work-order order is 1126", obwohl Punkt 1126 seit
11:42 abgehakt war. Ein direkter Aufruf von `scripts/batch-resume-hook.mjs` um
12:12 antwortete korrekt mit 401 offenen Punkten und 1076 an der Spitze — der
Kern liest die Arbeitsliste also richtig, die zugestellte Zeile stammt aus einer
älteren Berechnung.

Wirkung: ein frischer Worker nach `/clear` kann auf einen bereits gelandeten
Punkt gezeigt werden und ihn erneut anfassen. Nicht als Punkt eingereiht wegen
des Infrastruktur-Freezes: kein Spielerimpakt, und der erste Blick auf den
Zweig- und Hakenstand fängt es ab. Der billige Weg wäre, die Zeile beim
Zustellen zu berechnen statt beim Sitzungsstart.

## Vier Ortsmarken stapeln sich am Kilimandscharo (15.09.2026)

Beim Nachhalten der aufgefrischten Abnahmebilder gesehen, WebGL-2-Spur,
`verification/13-worldmodel-kilimanjaro.png`: „Unknown village", zweimal
„Unknown mountain" und „Unknown landmark" überlagern einander, zwei davon sind
am linken Bildrand abgeschnitten, und der Kompatibilitätshinweis druckt
zusätzlich quer durch die oberste Marke. Dasselbe Bild steht seit dem letzten
Stand unverändert im Archiv — es ist kein Rückfall, sondern der bisherige
Zustand.

Wirkung: an einer dichten Landmarkengruppe wird die Beschriftung unlesbar; der
Spieler kann nicht zuordnen, welcher Name zu welchem Berg gehört. Nicht als
Punkt eingereiht: kein blockierender Defekt, keine Datenfrage, und die Marken
verlieren ihre Überlappung, sobald der Spieler einen Schritt weitergeht. Der
billige Weg wäre, überlappende Marken gegeneinander auszublenden statt sie zu
versetzen.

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

## Der 45-Minuten-Riegel je Suite steht unter dem gemessenen Band (16.09.2026)

Aus Punkt 1137 mitgemessen, noch nie ausgelöst: `run-all.mjs` tötet eine Suite
nach `SUITE_TIMEOUT_MS` = 45 min mit SIGKILL und der Zeile „KILLED after 45 min
wall timeout (hung, not slow)". Ein ganzer `polish`-Durchgang wurde im September
mit 9,9–61,5 min gemessen (docs/picture-check-cost.md §7). Das Band gilt für den
ganzen Durchgang samt Bau-, Lint- und Unit-Stufe, die Suite selbst liegt
darunter — in 314 abgelegten Läufen steht die Zeile kein einziges Mal. Aber es
ist dieselbe Familie wie der Hängend-Befund: eine feste Zahl gegen eine Laufzeit,
die niemand nachgemessen hat, und im Zweifel stirbt der gesunde Lauf.

Wirkung: keine gemessene — kein Lauf hat den Riegel je berührt. Nicht als Punkt
eingereiht: kein Spielerimpakt, keine Datenfrage, keine Blockade, und der
Infrastruktur-Freeze hält ihn draußen, bis er wirklich einen Lauf kostet. Der
billige Weg wäre, ihn gegen dieselbe Stillstandsprobe zu tauschen, die der
Hängend-Befund jetzt benutzt, statt die Zahl zu erhöhen.

## Geparkte Zweige zählen als lebende Agentenlanes (16.09.2026)

`batch-doctor --gate` hat am 16.09. ein rotes `npm run test:unit` als
„INCONCLUSIVE (load)" eingestuft und dabei fünf Arbeitsbäume als „live agent
worktree(s)" genannt — `point-1049`, `point-1133`, `point-834`, `point-847`,
`point-901`. In keinem davon lief ein Prozess; es sind geparkte Zweige offener
Punkte, der jüngste vom 15.09., der älteste vom 23.08. Gezählt wird ihre bloße
Existenz, nicht ihre Arbeit.

Wirkung: das Tor kann auf diesem Rechner kein rotes Urteil mehr fällen, solange
irgendein Zweig geparkt ist — ein Rot wird immer als Last erklärt. Nicht als
Punkt eingereiht: es macht ein Urteil weicher, statt eines zu fälschen, und die
Last-Einstufung ist genau die Vorsicht, die die Retrospektive §3.22/§3.48
verlangt. Der billige Weg wäre, denselben Lebendtest zu benutzen, den
`batch-in-flight.mjs --agent-check` schon fährt: ein Arbeitsbaum ohne laufenden
Prozess und ohne fortschreitenden Zweig ist geparkt, nicht belegt.

## Ein festgefahrener Lauf kann von fremden Bildern am Leben gehalten werden (16.09.2026)

Aus fünf Prüfrunden zu Punkt 1137, von GPT-6 Astra gefunden und nicht
geschlossen: Der Prüfläufer erkennt einen festgefahrenen Lauf daran, dass dieser
eine ganze Viertelstunde lang nichts mehr geschrieben hat. Weil eine lange
Bildsuite zwischen ihrer Startzeile und ihrer Ergebniszeile nichts ins Log
schreibt, tastet der Lauf zusätzlich seine eigenen Bilder ab — und
`verification/` ist ein gemeinsames Verzeichnis ohne Laufkennung. Ein wirklich
festgefahrener Lauf hält seinen Aufseher am Leben; nimmt in dieser Zeit ein
anderer Lauf Bilder auf, wandert die Fortschrittsmarke des festgefahrenen mit.
Von innen korrigiert das nichts, denn ein festgefahrener Lauf schreibt nie eine
eigene echte Marke.

Wirkung: das Hängend-Urteil kann sich verzögern, solange jemand anders
fotografiert — es fällt nicht falsch, es fällt später. Die lesende Seite ist
davon frei: sie sieht nur Marke und Log des Laufs, nach dem sie gefragt wird.
Nicht als Punkt eingereiht: die entgegengesetzte Störung ist die teure und die
belegte — an einem Abend wurden zwei kerngesunde Läufe beendet und die
Veröffentlichung stand hinter dem deckenden Bildlauf still, den sie erzeugt
hätten. Ein Melder, der gelegentlich spät anschlägt, ist einem vorzuziehen, der
zuverlässig tötet, was er beobachtet. Der saubere Weg wäre ein Bild, das seinen
Lauf benennt — eine Änderung an jedem Suite-Auslöser, nicht am Prüfläufer.

## Eine Marke, deren Besitzer sich mitten im Lauf ändert, bleibt stehen (16.09.2026)

Aus der zehnten Prüfrunde zu Punkt 1137, von GPT-6 Astra gefunden und bewusst
nicht geschlossen: Der Lauf hält seine Fortschrittsmarke offen und verschiebt
ihren Zeitstempel über den Dateideskriptor. Ein ausdrückliches Setzen des
Zeitstempels unterliegt aber nicht denselben Rechteprüfungen wie ein gewöhnliches
Schreiben — ändert jemand mitten im Lauf den Besitzer der Markendatei, verweigert
das System das Setzen, während das Log weiter Bytes annimmt. Der Lauf wird dann
allein an seinem Log gemessen; eine lange, stille Bildsuite könnte so nach einer
Viertelstunde als hängend gemeldet werden.

Wirkung: eine Falschmeldung, kein getöteter Lauf — das Hängend-Urteil berichtet,
es beendet nichts. Voraussetzung ist ein Eingriff von außen an einer Datei, die
dem Lauf gehört. Nicht als Punkt eingereiht: kein Spielerimpakt, keine
Datenfrage, keine Blockade — und die Brücken, die in den Runden sechs bis neun
für genau diese Klasse gebaut wurden, haben jedes Mal mehr gekostet als der Fall,
den sie abdeckten (zerschnittene Ergebniszeilen im Log, eine Frist, die sich
selbst erneuerte, verlorene Beobachtungen). Der billige Weg wäre, gar keinen zu
bauen und die Meldung zu lesen, wie sie gemeint ist.

## Zehn Prüfrunden an einem Punkt: die Abbruchentscheidung (16.09.2026)

Punkt 1137 hat zehn kreuzverlagerte Prüfrunden durchlaufen; jede fand etwas
Echtes, und die Voraussetzungen wurden von Runde zu Runde enger — von einer
veralteten Kostentabelle über eine Umfrage, die ihre eigene Akte neu schreibt,
bis zu einem Besitzerwechsel an einer Datei mitten im Lauf. Abgebrochen wurde
nach Runde zehn, mit folgender Begründung: Alles, was einen **gesunden Lauf
beenden** kann, ist repariert und durch Tests festgehalten. Was bleibt, lässt das
Hängend-Urteil zu spät oder falsch **melden** — und eine Meldung tötet nichts.
Der Infrastruktur-Freeze (CLAUDE.md §2) arbeitet an einem Infrastrukturdefekt
nur, wenn er reproduzierbar blockiert oder eine falsche Freigabe erlaubt; beides
trifft auf den Rest nicht zu.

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

## Der Warteschlangen-Neubau überschreibt die Prosa der aktuellen Karte (16.09.2026)

`node scripts/board-queue.mjs` baut die Warteschlange aus dem Arbeitsauftrag neu — und ersetzt
dabei den Text der Karte unter „Woran ich gerade arbeite" durch die abgeleitete Zeile aus der
In-Flight-Markierung (`point <N>: current work · Wartestellung: <englischer --waiting-on-Text>`).
Am 16.09.2026 ist das in einer Sitzung zweimal passiert: einmal nach dem Nachziehen von drei
Zeitschätzungen, einmal nach einer Kartenänderung. Beide Male stand danach englischer
Werkzeug-Jargon auf einer Seite, die der Nutzer auf dem Telefon liest, und der eigentliche
Status war weg.

Folge: Nach jedem `board-queue.mjs` muss der Status der aktuellen Karte von Hand neu geschrieben
werden. Wer das vergisst, veröffentlicht eine Karte, die nicht mehr sagt, was läuft.

Nicht blockierend — der Status lässt sich sofort wiederherstellen. Die saubere Lösung wäre, dass
der Neubau die Prosa der aktuellen Karte gar nicht anfasst; das ist aber eine Änderung am
Board-Werkzeug und fällt unter den Infrastruktur-Stopp, solange es nur Nacharbeit kostet.

## Der Arbeitsbaum eines beauftragten Agenten sieht den Fehlerbericht nicht (16.09.2026)

Der Auftrag zu Punkt 1138 nennt `local/ErwachseneEingeklemmt.zip` als das zu messende Bild —
und der Astra-Autorenlauf hat die Arbeit verweigert, weil die Datei fehlte. `local/` ist
git-ignoriert, also bekommt ein frischer `git worktree add` sie nie, und
`scripts/worktree-bootstrap.mjs` verlinkt ausschließlich `node_modules`.

Ein Symlink auf das ganze Verzeichnis löst es NICHT: `.gitignore` Zeile 221 lautet `/local/`
mit Schrägstrich, was ein Verzeichnis trifft, einen Symlink aber nicht — der Arbeitsbaum zeigte
`?? local`, und `author-astra.mjs` startet auf einem schmutzigen Baum gar nicht erst. Von Hand
aufgelöst mit einem echten `local/`-Verzeichnis, das Symlinks auf die beiden Beweis-Einträge
enthält.

Jeder künftige Punkt, der einen übergebenen Fehlerbericht misst (680, 1082 …), läuft in
dieselbe Wand. Der saubere Weg ist Dokumentation, nicht ein Link: `scripts/point-brief.mjs`
sollte `local/`-Pfade als absoluten Pfad des Haupt-Checkouts ausgeben, den ein Agent direkt
lesen kann. Ein Symlink auf das ganze Verzeichnis darf NICHT leichtfertig dazukommen —
`scripts/worktree-cleanup.mjs` existiert, weil `rm -rf` bzw. `git worktree remove` dem
`node_modules`-Link am 29.07.2026 zweimal in den Hauptbaum gefolgt ist, und in `local/` liegen
die unwiederbringlichen Fehlerberichte des Nutzers.

Nicht als Punkt eingereiht: der Handgriff dauert Sekunden und ist hier beschrieben; die Blockade
ist damit aufgehoben, und der Infrastruktur-Stopp gilt weiter.

## Der Unit-Lauf liest eine Datei außerhalb jedes Checkouts und stirbt an ihr (17.09.2026)

Der Bildlauf zu Punkt 1045 starb nach 7m 04s in der Unit-Stufe, ohne ein
einziges Bild zu zeichnen: `scripts/guard-hooks.test.mjs > doc-budget-guard >
ALLOWS documents within budget` erwartete `clean` und bekam `would-block`.
Ursache war keine Codeänderung, sondern eine Zeile in `MEMORY.md`, die die
Sitzung während des Laufs hinzufügte und zwei Minuten später wieder entfernte.
`scripts/doc-budget-core.mjs` führt `MEMORY.md` (Ort `project-memory`) unter den
Dokumenten, die es LIVE vermisst; für diese zwei Minuten lag die Datei über
ihrem Budget, und der Test, der nur prüft, ob der Wächter überhaupt
durchlässt, ging mit ihr rot. Derselbe Baum lief danach in 1,9 s grün.

Die Absicherung, die genau das verhindern soll, konnte es nicht sehen:
`scripts/repository-integrity.mjs` prüft HEAD, Index, eigenen Branch-Ref und
geteilte Config des laufenden Arbeitsbaums. `MEMORY.md` liegt in
`~/.claude/projects/…/memory/`, außerhalb jedes Checkouts — kein Ref, kein
Index, kein Arbeitsbaum hat sich bewegt. Der Lauf ist an dieser Stelle also
nicht hermetisch: jede Sitzung, die ihr Gedächtnis pflegt, kann eine fremde
Verifikation umbringen, und der Befund nennt dabei ein Dokument, das mit der
geprüften Änderung nichts zu tun hat.

Nicht als Punkt eingereiht: kein Spielerimpakt und keine falsche Freigabe — der
Lauf wird korrekt rot und korrekt aufgezeichnet. Die Kosten sind Maschinenzeit
und eine irreführende Fehlermeldung. Zwei billige Wege stehen offen, falls es
wiederkommt: den Budget-Fall des Wächtertests gegen eine FESTE Vorrichtung
laufen lassen statt gegen die lebenden Dokumente, oder `MEMORY.md` aus der
live vermessenen Liste nehmen und ihr Budget allein im Stop-Hook prüfen.
Bis dahin gilt die Regel, die jetzt im Gedächtnis steht: Während eines Laufs
wird gelesen — auch im Gedächtnisverzeichnis.

## Die i18n-Suite meldet „0 pass, 0 fail", obwohl sie prüft (17.09.2026)

Im Beweislauf zu Punkt 1140 meldete `scripts/verify/i18n.mjs` auf WebGPU als
VOLLE Suite `PASS i18n 0 pass, 0 fail, 0 console-errors`. Ich habe die Zeile
zweimal als „diese Suite hat nichts geprüft" gelesen und sie so an den Nutzer
gemeldet, bevor ich ihre Quelle aufschlug.

Das war falsch. Die Suite hat bewusst keine `check()`-Aufrufe — ihr eigener
Kommentar sagt es: die Textasserts sind nach Vitest gezogen, und was in ihr
bleibt, braucht einen echten Browser. Geprüft wird durch drei Dinge, die der
Zähler nicht zählt: die fünf Verschluss-Aufnahmen (der Shutter von Punkt 375
wirft, wenn das Element nicht auf dem Schirm steht, statt ein Bild als Beleg
für einen nie geöffneten Dialog abzulegen), das Konsolenfehler-Tor (`exit 1`
bei jedem Fehler) und die Wache gegen einen ausgewählten Abschnitt, der nie
ausgeführt wurde.

Kein Deckungsloch, sondern ein Lesefehler-Risiko in der Verdikt-Zeile: „0 pass,
0 fail" ist für einen Leser nicht von einer Nullprüfung zu unterscheiden, und
die Verwechslung führt geradewegs zu einer falschen Rot- oder Leermeldung über
eine Suite, die ihre Arbeit getan hat.

Nicht als Punkt eingereiht (Befundaufnahme CLAUDE.md §2): kein Spielerimpakt,
kein Sicherheitsrisiko, keine Blockade und keine falsche Freigabe — die Suite
schlägt korrekt fehl, wenn eine Aufnahme oder die Konsole rot wird. Der billige
Weg, falls es wieder stört: die Verdikt-Zeile einer suite ohne `check()` nennen
lassen, was stattdessen lief (Aufnahmen, Fehlertor), statt eine Null zu drucken.

## Das Steuerkreuz wählt einen Inventarplatz, den nichts benutzen kann (17.09.2026)

Punkt 1140 gibt dem Gamepad Zugang zur Inventarleiste: Steuerkreuz links und
rechts wandern durch die Plätze, der gewählte Platz bekommt einen Rahmen. Nur
benutzen kann ihn niemand — die Spezifikation des Punktes sagt ausdrücklich
„A bleibt die Benutzen-Taste", und A löst weiter den Rateversuch aus. Die
Auswahl ist damit eine Anzeige ohne Wirkung.

Das ist keine Regression: Vor 1140 war die Leiste reine Mausbedienung, ein
Gamepad-Spieler kam also genausowenig an einen Gegenstand. Der Punkt hat den
Zustand nicht verschlechtert, sondern nur sichtbar gemacht.

Nicht als Punkt eingereiht (Befundaufnahme CLAUDE.md §2): Der Autor hat die
Vorgabe wörtlich umgesetzt, und die fehlende Benutzen-Taste ist eine
Gestaltungsentscheidung, keine Fehlfunktion — §17.5 lässt dem Steuerkreuz keine
freie Taste übrig, was genau der Grund war, A nicht doppelt zu belegen. Der
billige Weg, falls es stört: eine Schultertaste oder ein kurzer Druck auf L3
benutzt den gewählten Platz. Das ist eine Belegungsentscheidung des Nutzers,
kein Mangel, den ich allein entscheiden sollte.

## Der Hänge-Detektor liest die Polish-Suite falsch, die erst am Ende schreibt (17.09.2026)

Gemessen 17.09.2026 (Befund aus dem Träger, 17:40): `run-wait --await` erklärte
einen gesunden vollen Polish-Lauf nach 19m04s für hängend („written nothing for
15m00s") und meldete der Notfallspur einen Stillstand. Der Lauf arbeitete in
diesem Moment (Chrome-Renderer bei 67 % CPU, GPU-Prozess bei 33 %) und endete
danach normal. Die Ursache ist strukturell: Polish schreibt konstruktionsbedingt
nur eine Zeile am Start und die PASS/FAIL-Zeile am Ende, und sein gemessenes
Band liegt bei 9,9–61,5 min (Median 55,2). Ein Schweigedetektor von 15 min kann
für diese Suite nie richtig liegen.

Nicht als Punkt eingereiht (Befundaufnahme CLAUDE.md §2, Infrastruktur-Freeze):
Der Lauf selbst war grün, das Fehlurteil hat keine Landung blockiert und keine
falsche Freigabe erzeugt. Falls es stört, ist der billige Weg, die Regel
abzuschalten, nicht sie umzubauen: den Schweigedetektor für Polish aussetzen
oder ihm die Frames unter `verification/` als Fortschrittssignal geben, statt
das Log. Kosten, wenn es bleibt: die meistgelaufene Suite wird bei jedem vollen
Durchgang als Stillstand gemeldet, und der Bediener lernt, das Urteil zu
ignorieren.

## Die Laufprotokolle eines Branches sterben gar nicht mit seinem Worktree (18.09.2026)

Gemessen 18.09.2026 beim Bau von Punkt 1134. Der Punkt bestellt, die `run.json`
eines gelandeten Punktes beim Merge in das Haupt-Checkout zu kopieren, weil
`local/verify-logs/` ignoriert und pro Worktree sei und die Protokolle mit dem
Baum verschwänden. Der Kopierschritt ist gebaut und liegt auf `main` — er hat
bei seiner eigenen Landung aber NICHTS zu tun gefunden: alle fünf `run.json` der
Branch-Läufe lagen bereits unter `/workspace/hoa/local/verify-logs/`, obwohl
jeder Lauf mit cwd im Worktree gestartet wurde. Die Quittung der Läufe nennt
denselben Hauptbaum-Pfad.

Nicht als Punkt eingereiht (Befundaufnahme CLAUDE.md §2, Infrastruktur-Freeze):
kein Spielerbelang, keine Blockade, keine falsche Freigabe — der Kopierschritt
ist in dieser Konfiguration schlicht ein No-op und schadet nicht. Offen bleibt
die Frage, für welche Lauf-Formen die im Punkt genannte Messgrenze überhaupt
gilt; wer sie das nächste Mal braucht, misst sie an einer Suite, die ihr Log
tatsächlich im Worktree anlegt, statt sie aus dem Punkttext zu übernehmen.

## Fünf `feat/`-Branches überleben ihren Merge, zwei davon mit ungemergter Arbeit

Gemessen 18.09.2026 auf `main` d8e1e6129. `git worktree list` und `git branch`
nennen `feat/1049-queue-order-rule`, `feat/834-durable-authoring-lane`,
`feat/847-brevity-guard-gaps`, `feat/901-superseded-ci-run` und
`feat/1133-detached-authoring-run` — jeweils mit Worktree und Remote-Branch.
CLAUDE.md §6 sagt: der Merge beendet den Branch.

Zwei tragen Substanz, die niemand gemergt hat. `feat/847` hält 622 Zeilen über
`scripts/guide-brevity-core.mjs` und dessen Test, sein Punkt 847 ist noch OFFEN,
und `main` ist seit dem 23.08. in mindestens fünf Commits durch dieselbe Datei
gelaufen — der Branch ist ein Monat Divergenz. `feat/834` hält 12402 Zeilen über
54 Dateien, während sein Punkt in `docs/tasks-archive.md` als erledigt steht: was
834 gelandet hat, war nicht dieser Branch. Die beiden anderen halten je einen
Datensatz in `.claude/mechanism-reviews.jsonl`.

Nicht als Punkt eingereiht (Befundaufnahme CLAUDE.md §2, Infrastruktur-Freeze):
kein Spielerbelang, keine Blockade, keine falsche Freigabe — alle fünf sind
gepusht, es geht nichts verloren. Was fehlt, ist die Unterscheidbarkeit: ein
Leser sieht den aufgegebenen Branches nicht an, dass sie aufgegeben sind. Wer
847 anfasst, prüft zuerst, ob die 622 Zeilen gegen das heutige `main` überhaupt
noch tragen, statt sie zu mergen.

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

## Der Doktor hat keine Prüfung für seine eigene Pfadliste (20.09.2026)

`scripts/batch-doctor.mjs` las die Pfade seiner schmutzigen Dateien mit einem festen
`slice(3)`, während sein Git-Helfer die ganze Ausgabe trimmt — das erste Zeichen der ersten
Zeile fiel weg. Der Fehler überlebte, weil die Liste nur GEZÄHLT und nie GELESEN wurde; erst
eine Ausnahme, die einen Pfad vergleicht, brachte ihn ans Licht (Commit „Keep the doctor from
quarantining the wait it is standing next to"). Behoben ist er, ungeprüft bleibt er: die
Extraktion sitzt im Skript, nicht im Kern, und ein Test dafür verlangte einen Export, also
Umbau. Nicht als Punkt eingereiht: kein Spielerimpakt, und der Defekt ist gemessen behoben
(dirty=2 → dirty=1 auf demselben Baum). Wer den Kern das nächste Mal ohnehin anfasst, zieht
die Zeile mit hinüber und prüft sie dort.

## Der Zeigersperr-Beobachter bleibt über sein Zeitfenster hinaus scharf (21.09.2026)

Die Erholung in `src/scenes/place/pointerLock.ts` (Punkt 1158) hält ihre Absicht
`wantsLock` absichtlich über das 3-Sekunden-Fenster hinaus, damit eine späte echte
Bewegungstaste die Sperre noch holen kann, wenn der Browser frische Nutzeraktivierung
verlangt. Solange diese Absicht steht, bleibt auch der `MutationObserver` verbunden, der
auf `document.body` mit `subtree: true` und `attributes: true` jede Klassenänderung im
ganzen Dokument sieht — und die HUD-Elemente ändern ihre Klassen häufig. Aufgelöst wird er
erst durch Gewährung, Escape, Dialog, Overlay, Fensterwechsel, verborgene Seite, HUD-Klick
oder Szenenabbau; der Rückruf selbst macht nur ein `querySelector('.overlay')`.
Nicht als Punkt eingereiht: kein gemessener Spielerimpakt, keine reproduzierbare
Bildrate-Einbuße, und die Absicht über das Fenster hinaus ist die eigentliche Antwort auf
die zweite Lesart des Punktes. Wer die Datei das nächste Mal anfasst, misst, ob der
Beobachter in einer belebten Siedlung spürbar kostet, und engt ihn sonst auf den
Overlay-Wurzelknoten ein, statt ihn über den ganzen Baum zu legen.

## Ein laufender beauftragter Autor ist in keiner Wiederaufnahme-Prüfung sichtbar (21.09.2026)

Die Batch-Wiederaufnahme las `scripts/focus.mjs show` („1158: returned to queue"),
TASKS.md (1158 als ersten offenen Punkt) und den Punkt-Brief. Alle drei stimmten und
alle drei waren irreführend: In `.claude/worktrees/point-1158` lag `feat/1158-escape-cooldown-return`
mit dem fertigen Fix, 190 Zeilen Tests, vermerkter Mechanismus-Prüfung und einem bereits
CI-grünen Merge mit main. Keine der gelesenen Quellen nennt einen Worktree oder einen
Branch, also wurde der Punkt komplett neu gebaut — samt voller Unit-Suite —, bis `ps`
zufällig dessen laufendes `run-all.mjs` zeigte. Die Quelle, die es gesagt hätte, ist
`git worktree list` beziehungsweise `git branch -a`. Nicht als Punkt eingereiht: kein
Spielerimpakt, keine Blockade, und die wirksame Abhilfe ist eine Gewohnheit, kein
Mechanismus — sie steht als Memory-Regel „Check for an existing branch first". Wer die
Wiederaufnahme ohnehin anfasst, lässt sie den Branch oder Worktree zum Punkt nennen,
bevor sie ihn als offen anbietet.

## `--agent-check` urteilt „alive" auf Dateien, die eine beendete Suite geschrieben hat (21.09.2026)

Im selben Vorgang meldete `node scripts/batch-in-flight.mjs --agent-check --worktree
.claude/worktrees/point-1158` zweimal „DO NOT REPLACE THIS AGENT: work output 0 min old
(working files)", obwohl in der Prozessliste kein Autorprozess mehr stand — die 0 Minuten
alten Dateien waren die 76 `verification/*.png`, die seine gerade beendete Bild-Suite
geschrieben hatte. Das Urteil ist bewusst vorsichtig (am 30.07.2026 wurde ein lebender
Agent für tot erklärt und zwei fertige Punkte neu gebaut), also ist die Richtung richtig;
was fehlt, ist die Unterscheidung zwischen „der Autor schreibt" und „sein Werkzeug hat
geschrieben". Nicht als Punkt eingereiht: die falsche Richtung ist die harmlose, und die
Infrastruktur steht unter Einfriergebot. Wer es ohnehin anfasst, schließt regenerierbare
Ausgabeordner aus der Lebendprüfung aus oder verlangt zusätzlich einen Prozess.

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

## Fünf verwaiste Autor-Arbeitsbäume stehen ohne Eintrag irgendwo (21.09.2026)

Nachdem der Neubau von Punkt 1158 genau an dieser Blindheit lag, wurde der Bestand gemessen:
`git worktree list` zeigt fünf Punkt-Arbeitsbäume, und in keinem läuft ein Autorprozess.

| Punkt | Zweig | vor/hinter main | letzter Commit | Punkt offen? |
| --- | --- | --- | --- | --- |
| 690 | `feat/690-port-city-tag-game` | +10 / −35 | vor 21 Stunden | ja |
| 1049 | `feat/1049-queue-order-rule` | +1 / −1550 | vor 3 Wochen | ja |
| 834 | `feat/834-durable-authoring-lane` | +122 / −3326 | vor 4 Wochen | nein |
| 847 | `feat/847-brevity-guard-gaps` | +17 / −3518 | vor 4 Wochen | ja |
| 901 | `feat/901-superseded-ci-run` | +1 / −2003 | vor 3 Wochen | ja |

Der alarmierendste Fall löst sich auf: Punkt 834 ist geschlossen und trägt trotzdem 122 Commits
mit 12.402 Zeilen, die main nicht hat — aber das Archiv sagt warum. Der Punkt wurde am
24.08.2026 zerschnitten, weil die Gegenlese von ~12.000 Zeilen in keine Runde passt; die Nähte
sind die Punkte 889 bis 895, und der Zweig ist das aufbewahrte Material dafür. **Er darf nicht
gelöscht werden**, und dasselbe gilt für jeden anderen hier, solange seine Arbeit weder gelandet
noch geprüft verworfen ist.

Was bleibt, ist die Sichtbarkeit: Keine dieser fünf Lagen steht auf dem Board, im Auftrag oder
in der Fokuszeile, und 690 ist der NÄCHSTE Punkt in der Reihenfolge — sein Zweig trägt bereits
zehn Commits mit dem Betreff „Complete the authored changes". Wer dort ankommt, übernimmt und
landet, statt neu zu bauen. Nicht als Punkt eingereiht: kein Spielerimpakt, nichts ist verloren,
und die Abhilfe ist dieselbe Gewohnheit wie oben — vor jedem Punktbeginn den Bestand ansehen.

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

## Die Spiegelregel der Trommelsprache ist nicht eindeutig: RIVER und CHIEF (21.09.2026)

Aus einer Nutzerfrage: Wird die Bedeutung der hohen und tiefen BA-Folgen je Spielstart neu
ausgewürfelt, und könnten flussauf und flussab als Gegenteile gebaut sein? Beides ist
beantwortet, und die Antwort ist gut — aber sie legt eine Schwäche frei.

Nichts wird ausgewürfelt: Das Lexikon ist eine feste Modulkonstante (`src/communication/
lexicon.ts`), ohne Seed und ohne Startwahl. Und das Richtungspaar ist bereits doppelt
motiviert — `UPSTREAM` ba-ba-BA-BA steigt, `DOWNSTREAM` BA-BA-ba-ba fällt, sichtbar gegen die
Strömung (`src/scenes/place/bankGame.ts`), und die beiden sind exakte Umkehrungen voneinander,
per Test festgenagelt (`src/communication/lexicon.test.ts`). Das Rätsel erzwingt die Anwendung,
weil die Häuptlingsantwort nur `DOWNSTREAM` enthält (`src/communication/drumMessage.ts`).

Die Schwäche: Unter der Bauregel — vier Silben, gerade Zahl Hochtöne — gibt es sechs gemischte
Folgen. `ROCK` BA-ba-ba-BA und `DIG` ba-BA-BA-ba sind Palindrome und stützen die Regel damit
(kein Gegenteil, also eigener Spiegel). `RIVER` ba-BA-ba-BA und `CHIEF` BA-ba-BA-ba bilden
jedoch ein Spiegelpaar OHNE Gegensatzbedeutung. Wer aus dem Richtungspaar „Umkehrung heißt
Gegenteil" verallgemeinert, bekommt dort genau die falsche Hypothese, vor der die Gegenlese vom
13.08.2026 gewarnt hat.

Innerhalb des heutigen Vorrats ist die Lücke nicht zu schließen: Für `CHIEF` gibt es keinen
freien Platz. Übrig sind nur die beiden Eintonfolgen, also vier identische Schläge, und die sind
am schlechtesten hörbar. Eine Änderung bräuchte den Bruch der Längen- und Paritätsregel und
kostete damit die Zwei-Silben-Verhördistanz, auf der die ganze Hörbarkeit steht. Der Code kennt
die Lücke und argumentiert an Ort und Stelle damit, dass nur das Richtungspaar im selben Atemzug
gesagt wird (`lexicon.ts`).

WEITERGEFÜHRT ALS PUNKT 1174 (21.09.2026): Der Nutzer hat am selben Tag verlangt, das Vokabular
je Spielstart zu würfeln. Damit wandert das überzählige Spiegelpaar von Start zu Start, und der
Punkt hält es mit seiner Regel (b) aus dem Auftrag heraus, wo es am meisten schadet. Was hier
stehen bleibt, ist die Abzählung, auf der diese Regel steht — nicht mehr eine offene Schwäche.

## Fünf verwaiste Worktrees, einer davon ein offener Punkt (22.09.2026)

Gemessen 22.09.2026 11:12: `git worktree list` zeigt neben dem Haupt-Checkout fünf
`feat/`-Worktrees ohne lebenden Autor — point-1049 (`feat/1049-queue-order-rule`, drei
Wochen), point-1174 (`feat/1174-rolled-lexicon`, vier Stunden), point-834
(`feat/834-durable-authoring-lane`, vier Wochen), point-847 (`feat/847-brevity-guard-gaps`,
vier Wochen), point-901 (`feat/901-superseded-ci-run`, drei Wochen). Kein claude-, astra- oder
codex-Prozess lief im selben Zug auf einem davon. 1174 ist ein OFFENER Punkt (TASKS.md), die
anderen vier sind drei bis vier Wochen alt. Offen ist, ob einer ungelandete Arbeit hält oder ob
alle fünf Reste sind. Aufgeräumt wird ausschließlich mit `scripts/worktree-cleanup.mjs`, nie mit
den nackten git-Befehlen — der `node_modules`-Link folgt sonst in den Hauptbaum. NICHT als Punkt
eingereiht: kein Spielerschaden, keine Blockade, und der Infrastruktur-Freeze (CLAUDE.md §2)
lässt Aufräumarbeit an Worktrees nicht vor Spielarbeit.

## render-verify-guard blockt auf testreinen Harness-Dateien (22.09.2026)

Gemessen 22.09.2026: Der Guard blockt das Zugende für `src/scenes/place/layoutHarness.ts` und
`src/scenes/place/tagShuffleHarness.ts` (aus den Punkten 1178/1180). Beide Dateien sind
TESTREIN — ein grep über `src/` und `scripts/` findet keinen Importeur außerhalb von
`*.test.ts`, und `layoutHarness.ts` sagt das in Zeile 2 selbst. Sie rufen `buildLayout`, eine
reine Funktion, und cachen deren Ergebnis je (place, seed); sie ändern nichts an dem, was
gerendert wird. Der Guard entscheidet allein am Pfadpräfix `src/scenes/place/` und kann Harness
von Renderpfad nicht unterscheiden. FOLGE: zwei Suite-Läufe von je rund dreißig Minuten für eine
Änderung, die kein Pixel bewegen kann — jeder Test-Fixture-Refactor unter `src/scenes/` kostet
das. MÖGLICHE ENGFÜHRUNG, nicht gebaut: eine Datei unter einem Renderpfad, die kein
Nicht-Test-Modul importiert, schuldet kein Bild. Unter dem Infrastruktur-Freeze (CLAUDE.md §2)
wird die Regel im Einzelfall mit `--defer` abgeschaltet statt umgebaut; als Punkt lohnt sie sich
erst, wenn sie wiederholt Spielarbeit aufhält.

## Die Webstuhl-Hilfsperson hat keine Arbeitsanimation, und beide Kettenenden sehen gleich aus (22.09.2026)

Aus der Nutzermeldung vom 22.09.2026: „Das mit dem Weben funktioniert. Allerdings finde ich nicht
erkennbar, dass da jemand am Weben ist und was die Hilfsperson macht." Gemessen im selben Zug,
ZWEI getrennte Befunde.

(1) DIE HILFSPERSON IST UNFERTIG. `PlaceLife.tsx` setzt bei `helperWorking` beide Arme auf
`armAim(0, -0.85)` und `lean 0.35` — ein STEHENDES Bild ohne Zyklus, `tendDwellSeconds` = 5 s
lang unbewegt, nichts in den Händen, und am getendeten Kettenende ändert sich hinterher nichts.
„Was macht der" ist damit auch aus zwei Metern nicht beantwortbar. Schwerer wiegt die Folge für
den Zweck der Station: Beide Kettenenden sehen identisch aus, also trägt das Wort
UPSTREAM/DOWNSTREAM keine sichtbare Konsequenz, und der Gang liest sich als Herumlaufen statt als
Folge des Wortes.

(2) DAS WEBEN IST VORHANDEN, ABER SCHWACH. `loomPose` schreibt beide Arme jeden Frame
(`carry = atan2(0.16, 0.28)`, also ±30°, `lean` 0.1..0.24), das Schiffchen fährt, das Tuch wächst
0,11 je 2,6-s-Durchgang. Aber `LOOM_BUILD.warpY` 0,22, `stakeHeight` 0,34, `stripWidth` 0,12 — der
ganze Apparat liegt unter Kniehöhe, die gesamte Bewegung ist waagerecht und klein, und es gibt
KEINEN Ton: `src/systems/ambience.ts` kennt Trommel, Schritte, Donner, Trampeln und Sprache, aber
kein einziges Arbeitsgeräusch im Dorf — dabei ist ein Schmalstreifen-Webstuhl vor allem ein
Klacken. `speechRoute(ac, dest, pan)` existiert inzwischen, ein ortsbezogener Riet-Schlag ist
also machbar.

NICHT EINGEREIHT: Der Nutzer wollte ausdrücklich erst diskutieren. Die Frage, ob die Station vom
Platz aus oder erst davor lesbar sein soll, steht als Entscheidungskarte „Webstuhl: vom Platz aus
erkennen oder erst, wenn man davorsteht?" auf der Tafel. Befund (1) wird unabhängig von der
Antwort gebaut, (2) hängt an ihr.

## Der Retry-Takt der automatischen Pause kennt keinen Nutzer-Halt (22.09.2026)

Gemessen am 22.09.2026 zwischen 20:52 und 20:58. Der Nutzer hatte die Batch
angehalten und in der laufenden Sitzung ausdrücklich gesagt, vor dem
Weiterlaufen stehe eine Umstellung an; der SessionStart-Hook wies dieselbe
Sitzung korrekt an, nicht selbst fortzusetzen. Die Pause-Marke war aber vom
Typ `automatic` (cause `runaway`, `retry-after` 18:46:06Z), und als dieser
Takt ablief, startete der Autostart-Watchdog um 20:56 eine autonome Sitzung
(`claimedAt` 1790103392299, trigger `watchdog`), die den Lock nahm und der
betreuten Sitzung jede Mutation mit STAND-DOWN verweigerte. Ein maschinell
gesetzter Retry-Takt überschreibt damit einen menschlichen Halt, der nach dem
Setzen der Marke ausgesprochen wurde.

Die Sitzung, die den Lock abgab, hat die Marke anschließend als `user-stop`
mit `retry-after: never` neu geschrieben — das ist die richtige Form, aber sie
entstand von Hand und erst nach dem Zwischenfall. Was fehlt, ist der Übergang:
Ein Nutzer-Halt, der während einer laufenden automatischen Pause ausgesprochen
wird, muss deren Takt löschen, statt ihn weiterlaufen zu lassen.

NICHT EINGEREIHT: Infrastruktur-Freeze (Nutzerentscheidung 01.09.2026). Der
Fall hat kein Spielwerk blockiert und keine falsche Freigabe erlaubt; er hat
eine Sitzung Arbeitszeit gekostet.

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

## Board card titles keep a hold marker after the point resumes

Found 25.09.2026 (board chat). The queue card for point 659 still read
"Die ganze Verständigungskette durchgespielt (angehalten)" although the point
had long since resumed and its round 6 was the live focus. The marker lives in
the card title in `.claude/board-queue.json` and nothing strips it when a point
is picked up again, so the board contradicted itself until the user reported it.
Corrected by hand with `scripts/board.mjs title 659`. Non-blocking: no player
impact, board bookkeeping only.

## Communication route: two framing weaknesses seen in round 7

Found 26.09.2026 in the point-659 route evidence (`communication-webgpu-1790372136841-*`).
`03-dig-invitation`: the driver keeps within 0.6 × talk reach of the initiator, so on WebGPU it
stood right behind him; his head fills the foreground and the label sits high above it. The WebGL
twin shows the pair and the label cleanly. `07-clay-impression` / `07-answer-sounding`: the
"Space — Have the answer beaten again" prompt sits over inventory slot 6 ("Clay Impression of a
Rock"); both stay legible. Non-blocking: the game behaves correctly and every word is readable.

## CI flake: batch-daemon M40 lease-fence test

Found 26.09.2026 on main `22f10b130` (CI run 36199903308, job fast (1)):
`scripts/batch-daemon.test.mjs` › "fences a resumed worker whose lease moved on" (M40)
read "no usable lease; ownership is uncertain…" instead of /not the lease that stands/.
The same commit was green in the local pre-push gate and the rerun of the failed job
was green. Non-blocking: infrastructure timing under the 01.09 freeze, no player impact;
queue it only if it reproduces.
- 2026-10-18 feat/1354 92fc1ef1b, local full `npm run test:unit` (602 files, host busy with the same
  tree's build) — the whole "the daemon lifecycle in the sandbox" group red at once (12 cases, "the
  probed process is not the one the lock names"); the file alone 25/25 green and the next full run
  17,778 green on the same tree. Load-only, branch touches no daemon path; still not queued.
- 2026-09-26 main 62a6642d0, webgpu/communication `--section=continuous-route` — red once under
  load (a concurrent Astra vitest run): `[ASSERT] adult-atom-lost — bambara-village: water-back pair
  1/0/walk: forced after 224.77s; overrun situation water-out pair 0/1 (speaker blocked)`. The same
  section on the quiet machine at 5f34e87dd went green (12/12). Not reproducible, so not queued;
  a second sighting on a quiet host makes it a point. The whole-suite covering run on both
  backends is still owed for the render paths landed since 27d3cc2.
  Settled 26.09.2026: `VERIFY_GL=webgl node scripts/verify/run-all.mjs communication` on
  bae5ea3b5 went green (exit 0, 74 frames); the WebGPU whole-suite run was already clean.
- 2026-09-26 main bae5ea3b5, `node scripts/verify/board-layout.mjs` — 8 FAILs on the LIVE board
  only: title-share and column-width checks for cards #9632 and #1192 (long card titles). The
  fixture board is green. Board presentation, no player impact; queue it only if a card
  becomes unreadable in portrait.

## Board liveness: running verification unattributed on Windows

Found 26.09.2026 in the round-2 review of the board-liveness point (feat/1195, `903cb438e`):
`scripts/board-liveness.mjs` reads a process's directory only through `/proc/<pid>/cwd`, so on
Windows every run is dropped and the progress line says no verification runs. The batch runs in
the Linux container; board wording only, no player impact. Queue it if the batch ever runs on
Windows.

## Doctor quarantine stash sweeps a live run's frames

Found 26.09.2026 during the closing LARGE: `scripts/batch-doctor.mjs` quarantines with
`git stash push -u` over the whole tree. Live-run frames are left out of the dirty count, but once
any other file is dirty the planned `--repair` stash would still take the running suite's
`verification/` frames along. Avoided by committing the one attributable file instead. Fix when it
recurs: stash only the counted paths.

## Blind-reviewer net rejects complete enumerations

Found 27.09.2026 during closing 633's blind cleanup: `BLIND_FIRST_PERSON` in
`scripts/mechanism-review-core.mjs` treats any first-person "I could not check …" as an admission,
even when the answer says the whole file was read and carries 40+ evidenced entries (10 of 23 Opus
parts, 1 Astra part). A duplicated list (B1 twice) is likewise rejected whole. Worked around by a
brief amendment (`local/blind-633-4f6c83e/run-lane.sh`). Fix when it recurs: scope the net to the
material itself, not to context outside it.

## Closing 633 cleanup: 1011 backlog decisions

The blind-parallel cleanup of closing 633 decided 1011 union entries as `backlog` (no player
impact, no risk, no blockade). They stay in their tracked decision records rather than being copied
here; list them with
`node -e 'for(const f of require("fs").readdirSync("docs/blind-633/decisions"))for(const e of require("./docs/blind-633/decisions/"+f))if(e.decision==="backlog")console.log(f,e.id,e.reason)'`.
The four entries decided `point` became points 1226-1229.

## CI flake: batch-daemon cancel-attempt journals a stale pushed SHA

Found 28.09.2026 on main `54bd6bb37` (CI run 36413079847, job fast (1)):
`scripts/batch-daemon.test.mjs` › "cancels the attempt, preserves the branch, and journals the last
pushed SHA" read `lastPushedSha` f067d28… against the tip 02fd536…. Local unit runs were green twice
and the failed-job rerun was green. Second batch-daemon CI timing flake after M40 (26.09 above);
promote to a point on a third sighting.

## Chat responder holds the batch lock and loops in batch stop guards

Found 28.09.2026 15:39 (finding 89f6e96d): a `claude -p` responder session (one chat message, lock
forbidden) stood in `.claude/batch-lock.json` as owner; after `batch-singleton release` a hook
re-took the lock on its next tool call. `batch-progress-guard`, `dashboard-guard` and
`retro-currency-guard` then treat it as the batch worker and demand doctor/focus/retro work it may
not do — a stop loop without an exit. None of the three guards has a responder exception. Backlog
under the infrastructure freeze: it blocks no game work; promote when it blocks a landing.

## Bookkeeping commits on main invalidate the running closing regression

Found 28.09.2026 during closing 633: `closing-guard-core` requires the second LARGE to name
exactly HEAD, but stop guards (retro currency, findings carrier, push arrival) force doc-only
commits on main while that run is in flight. f2a30fcd0 was lost this way, and the run on
40cfcea76 now trails doc-only commits. Candidate for a point if the closing cannot be recorded:
treat commits after the run target that touch only docs/ as covered.

## The standstill watchdog fires during a declared LARGE wait

Found 29.09.2026 during closing 633: at 01:54 the watchdog reported "the batch has not moved
for 126 min" and started a successor, while the owner held a live `batch-in-flight` declaration
(pid, advancing log, re-declared every ~20 min) for a three-hour LARGE regression. The owner kept
the lock; the only effect was an automatic-decision card on the board. Backlog under the
infrastructure freeze: no player impact and no lost work. Promote if it ever takes a live lock.
Also seen in the same closing: the closing guard reads any "commit <sha>" in the second
regression's evidence as a run target, and a timestamp as older than cleanup steps re-recorded
after a HEAD change; wording the evidence around it cost two retries.

## `awk` is classified as a read, so its program can write unguarded

Found 29.09.2026 in review of point 1207: `directSegmentIntent` classifies
`awk '{print > "/workspace/hoa/x"}' /tmp/in` as read, so neither the main-write
fence nor the ownership stand-down sees the write its program performs. Pre-existing
classifier gap, not caused by 1207; no player impact. Backlog under the
infrastructure freeze.

## Decision-log rotation retry: text identity cannot tell every twin from a retry

Found 29.09.2026 in the fifth cross-vendor round of point 1185 (GPT-6 Astra, receipt
f29f820762742d03). `rotateBoardArchives` skips, on a retry after an interrupted rotation, the
overflow suffix that equals the archive section's top block. Two multi-step sequences still
defeat it: (1) archive record A, remove all twenty remaining log records by hand, re-add an
identical A, add twenty more — the new A is taken for a retry and not archived again; (2)
interrupt a rotation between its archive and board writes, then remove a retained record before
the retry — one archived card is written twice. Decision records carry no identity beyond their
text, so (1) loses only the multiplicity of a textually identical record and (2) only duplicates
one card in the collapsed archive; nothing is lost. A real fix needs per-card identity (a new
field under the infrastructure freeze). Backlog: no player impact, no information loss.

## Mid-lake animal keeps a crossing target at its own position

Found 29.09.2026 while fixing point 1234 (unreactive calf). An animal in open water with no
land within reach still receives a crossing target at its own position. Since 1234 such a
crossing resolves on its first frame and no longer suppresses the player-shy flee, but the
animal can stay in the water. Backlog: no player impact measured.

## Calf play bout falls into the river readily near a bend

Found 29.09.2026 in the WebGL 2 run of point 1234. A calf whose parent stands across the
water, outside every threat ring, fell into the river during a play bout 4.4 s in and started
the §19.8 rescue drama. That accident is by design, but it may happen too often near river
bends. Backlog: needs a frequency measurement before calibration.

## Sketch: dugout canoe as a second upstream/downstream teaching picture

Discussion sketch of 29.09.2026 (https://claude.ai/artifact/JS3wieo3W3zLxtNBZMtyAD), not a
work order. Variant A puts a paddler lane on the near bank at least 7 m out, audible only
while wading at the downstream plateau corner; variant B uses the far bank at about 107 m,
beyond call reach, so a child on the near bank speaks and points instead. Values are derived
from constants, not measured on a built layout. OPEN: villager canoes are absent from
`design.md`; whether the place scene draws the far bank at 109 m is unverified; a calling
paddler reaches the children's zone in every variant. Backlog: design concept missing.

## Speaking cue on the figure itself: examined and not built

Examined 29.09.2026 with the speech-label tails and receding older labels. A figure could show
that it is speaking, but no channel of the gesture machinery (`src/render/gesture.ts`) is free for
it: the head is a featureless sphere, so a head motion moves no pixel; the trunk turn and lean
already carry the refusal shake and the chase posture, and the arms carry the concept gestures.
Only one gesture runs at a time, so a speaking gesture would replace the concept gesture issued
with the same word, or itself read as one and teach a false meaning
(`docs/communication-poc-spec.md`). The tail and the receding older label already answer whose
note it is. Backlog: needs a separate, non-gestural channel (for example a mouth or face mark)
that `design.md` does not describe.

- 2026-09-30 `board-first-guard` refuses a delegated author's every mutation once the owner has set the
  handover none-card that `batch-boundary --prepare --context` prescribes; a subagent inherits the
  parent session id, so the guard's "repeat the call" escape did not help (1241's author, 01:43).
  Workaround: prepare the boundary only after the authors have pushed.

- 2026-09-30 `scripts/batch-claim-core.test.mjs:1176` failed once inside the 1239 landing gate
  (the claimant's own gather returned `mine: false`) and passed alone and in a full Vitest run right
  after. Suspect: the real `probePid(process.pid)` start-time identity under full-suite load. Not
  reproduced; charge it if it reddens a gate again.

## Board reads "BATCH STEHT" while the owner is landing (30.09.2026)

Lock heartbeat seen frozen since the claim while the owner session was landing a point; the board
then showed a stopped batch. Infrastructure under the freeze — collected here, not a work-order point.

## Speech bubble crosses the viewport edge (30.09.2026)

In the 1245 upstream-word frame (boat stand) the net man's head sits at the left picture edge and
his bubble runs out of the viewport: readable on WebGPU, a few pixels clipped on WebGL 2
("a-BA-BA", "…ess meaning"). The bubble is not clamped to the viewport; the frame passes its checks.

## A live claimant loses the released lock after the 30-minute pick-up cap (01.10.2026)

From closing 1248: on 30.09.2026 the lock released to c3fd94cf was taken by the regular launcher
tick at 13:35:58 although the claimant window was alive, because the pick-up cap
(`HOA_CLAIM_MAX_MIN`, 30 min = 2 ticks, points 446/461) had expired. Open question, no change made:
should a live claimant outlast the cap, renew its `activityAt`, or should the cap be recalibrated?

From the picture check of 1256 (02.10.2026): the continuous-route frame `03-empty-jar`
(communication, WebGPU) tilts toward the ground; the carrier with the empty jar sits cut at the
top-left corner. The subject is barely in frame. No player impact.

From the landing of 1262 (02.10.2026): `land-point.mjs` runs its fast gate before the tick, so a
`RED_CHARGES` entry owned by the landed point expires only afterwards and reds
`render-verify-core.test.mjs` ("charges only points the work order still holds OPEN") in the
pre-push gate of main. Repaired by hand (5066489a2). The tick step could drop the landed point's
charges. Infrastructure freeze: deferred.

From the cross-vendor review of 1129 (02.10.2026, carried verbatim from the old `polish.mjs`):
in `polish-children`, `heldToTheEnd = holdTrace.length >= 6` accepts six samples taken anywhere
before a contact hold ends, so a hold read from mid-way still passes "the whole hold was read";
and the end-hold camera scores `-|sin(a - base)| * 2`, which favours bearings along the pair's
axis, while the free partner is left out of the clearance check. Possible false approval of a
frame check, no player impact. Infrastructure freeze: deferred.

From the picture check of 1129 (02.10.2026): `690-cairo-children` (polish-children,
`children-motion`) frames the child well on WebGPU, but on WebGL 2 the child stands cut off at
the lower-left edge, and main's frame from the unsplit `polish` shows no child at all. The aim
is taken before the shot while the child keeps walking; the shutter accepts the projection.
Pre-existing, test-frame aim only, no player impact. Infrastructure freeze: deferred.

From the 1108 work (03.10.2026): the unit run's repository-integrity teardown threw "own index
changed" with nothing staged and HEAD unchanged (567/567 files, 16933 pass). Likely a stat
refresh of the index by a git call during the run, which a byte comparison reads as leakage.
Test-harness noise, no player impact. Infrastructure freeze: deferred.

From the picture check of 1108 (03.10.2026): `1087-village-carrier-returns-with-water` keeps the
carrier and his full jar clear, but its lens can land against a hut flank (right third of the
WebGL 2 frame) or behind a cooking fire with a seated figure (WebGPU). Composition only, the
subject reads. Test-frame aim, no player impact: deferred.
The same holds for `1087-village-water-order-at-the-stand` on WebGPU: stand and carrier read,
but a bystander can stand large in the near field (03.10.2026, at 62bf7150b).

## Near/far speech-note judge trusts CSS no product path writes (03.10.2026)

GPT-6 Astra's confirming pass on point 1271 (f1b7fe7, merge-with-fixes) names two
false-positive paths in `scripts/verify/polish-speech.mjs` `speech-distance-scale`:
a `clip-path` on `.speech-bubble` would hide a note while its rect and opacity still
pass, and a horizontal transform on the inner card would not show in the measured
`.speech-distance` wrapper. Neither CSS exists in the product (the inner card is
untransformed while not receded, and both notes are staged unreceded), so there is
no player impact: hardening only, filed here instead of holding the landing.

## WebGL 2 fish-fire frame draws no ground or river (03.10.2026)

From the picture check of 1273 at 0711a3c25: on WebGL 2 (39 FPS) the new frame
`1273-fish-fire-framed-from-inland` shows fire, rack frame and performers but no
terrain, no river, no fish on the rack and baskets as bare rims. The same camera on
WebGPU, and the later Bambara frame `604-unstuck-freed` on WebGL 2, draw everything.
Suspected first-view material readiness at a shutter two frames after the walk; not
shown to be player-visible. Re-check at the next LARGE; a repeat makes it a point.

From the third cross-vendor review of the mortar-pounding audio check (1274 at
bd138038d): the thud probe counts a thud as played only when the AudioContext is
running at dispatch, and the suite checks the state before and after the window; a
suspend-and-resume between two dispatches would still pass. No player impact (each
counted thud was dispatched into a running context); a test-harness rigor edge after
two fix rounds. Record state transitions in the window if the check is touched again.

From the speech-note trio author (03.10.2026): when a speaker goes indoors, their
speech note keeps floating over the hut. Product question (should a hidden speaker's
note fade or stay as a voice from inside?); not changed. A user decision makes it a point.

River current sketch B (03.10.2026, user decision pending, do not queue unapproved):
V-wakes at the fishermen's dugout and a stake, an eddy behind a bank stone, a low
0.4-0.8 m crinkle drifting downstream; builds on sketch A (queued as point 1280).
Sketch: https://claude.ai/artifact/Ug2L7bnc1cDCkyfttYYkwx . Open items: no stake
exists in Bambara; a moving dugout needs a moving wake; real crinkle height needs a
finer near mesh; TRAA shimmer of fine detail past ~60 m (shared with 1280).

- WebGL run overwrites tracked WebGPU reference frames (03.10.2026): `VERIFY_GL=webgl node scripts/verify/run-all.mjs polish-villagers` on main rewrote 26 tracked `verification/*.png` with WebGL captures; restored by hand. Risk: a later commit could carry WebGL frames as WebGPU references.

- Faint angular wedge on the panorama river's tucked rim (03.10.2026): at the Bambara bank stand (`settings --section=river-current`, band frames, x~870-1000 y~465-495) the coarse streaks still draw a dim wedge on the backdrop's tilted rim facets (`backdropBase`, `src/scenes/place/backdrop.ts:111`); present on main before 1280, which only faded its fine grain there. Also from 1280: ~9 older reversed smoothstep calls (water.ts:136, Rivers.tsx:336, PlaceRain.tsx:45 …) that GLSL ES leaves undefined.

- Board cannot record an Erledigt card after land-point settled the now-card away (03.10.2026, point 1276): `dashboard-guard --synced` refused [erledigt-missing] while `board.mjs done/now/promote` all refused because the point stood nowhere on the board. Workaround that worked: `board.mjs queue <next>`, `board.mjs closing <point> --title …`, then `board.mjs done <point> --next <next> …`.

- CI terminal handoff treats a cancelled run as RED (04.10.2026): run 37211729457 on `feat/1284-detailed-animal-models` was cancelled after the merge deleted the branch, yet `ciTerminalPrompt` (`scripts/batch-autostart-core.mjs:821`) sent the successor a RED repair handoff; `ci-status-guard` exit 0 and main `f9b38f395` green. Cost: one session start; a cancelled run on a gone ref should count as superseded. Recurred 05.10.2026: main run 37227313531 (7429c3a0c, fast(2) cancelled by concurrency) handed a RED repair path 42 green main commits later. Recurred 10.10.2026: main run 38065924507 (1c2aa395b, both unit shards cancelled by concurrency when 6f1aedcd6 was pushed) handed a RED repair path; 6f1aedcd6 CI 38066589448 green. Recurred 22.10.2026: main run 39824992059 (4b3a2ff82, fast(2) unit cancelled by concurrency when 32a8cd653 was pushed) handed a RED repair path; 32a8cd653 CI 39826680255 green. Recurred 27.10.2026: main run 40566203956 (d86c25405, fast(1) unit cancelled by concurrency when 8fe19f399 was pushed) handed a RED repair path; 8fe19f399 CI 40567657481 green. Recurred 05.11.2026: main run 41959045614 (5a38ccfbe, fast(2) unit cancelled by concurrency when fd2226834 was pushed) handed a RED repair path; fd2226834 CI 41960164576 green. Recurred 17.12.2026: main run 50015496505 (ce3ee3795, fast(2) unit cancelled by concurrency when 2bef9f29a was pushed) handed a RED repair path; ci-status-guard exit 0.

- No rain streaks in the WebGL 2 rain-shelter frame (04.10.2026, point 1275): `collision --section=fish-shelter-rain` at 5ec8101ab draws rain streaks over the Bambara fishers' cook-shelter on WebGPU, while the WebGL 2 frame of the same section (1 FPS) shows none, although it is raining and the fire's rain checks pass. Cause open: frame timing at 1 FPS, or place rain not drawn on WebGL 2; a WebGL 2 rain frame taken after a wait will tell.

- Maasai men's shoulder cloak reads as a flat box panel (05.10.2026, point 1293): in `verification/1293-dress-maasai(-webgl2).png` the adult men's shoulder cloak is a flat rectangular tan panel without drape, unlike the draped cloaks of the other peoples. Aesthetic only, both backends.

- Three render-verify charges passed on the 1293 `polish-villagers` run (05.10.2026, branch 85207f7): points 1172 ("both are still at the stroke"), 1187 ("BOTH her hands are elsewhere half a pass later") and 1202 ("the spoil crossing starts on flat ground") in `scripts/render-verify-charges.mjs:1627/1671/1692`. One green run does not prove them fixed; strike after a second green run on both backends.

- Follow-camera frame-time wiring has no call-site test (05.10.2026, point 1286): `TravelScene` passes the uncapped `rawDt` to `stepFollow` while movement uses the 0.1 s cap; the Vitest covers only the pure step, so a revert to the capped `dt` would pass (GPT-6 Astra, receipt b8f515f1845b5b73). No player impact today; a jsdom harness for the scene's frame loop does not exist.

- The WebGL 2 head-carrier frame of `village-walk` stands behind the village fence (05.10.2026, point 1295): two runs in a row framed `verification/1295-village-head-carrier-webgl2.png` from outside the fence, so only the carrier's head and load show. The load on the crown is visible and the WebGL 2 mid-stride frame shows the carrier whole; the standpoint search does not reject a fence between camera and subject. Verification framing only, no player impact.

- The first WebGPU bird's-eye frame can show untextured grey ground under heavy machine load (05.10.2026, point 1310): two `flow --section=core-loop` runs at load 12–18 and 1–2 FPS shot `verification/01-birdseye-view.png` with pale grey ground; a quieter run (load 3.8) rendered sand at the same camera value. Likely the screenshot does not wait for the ground texture on WebGPU; verification timing only, no player impact shown.

- A baseline verify run writes its frames into the point worktree (08.10.2026, point 1313): the `polish-villagers` baseline against origin/main d22f82796 (`local/verify-baseline-logs/polish-villagers-baseline-d22f82796fb1-run1.log`) overwrote 58 tracked `verification/*.png` in `.claude/worktrees/point-1313` from 01:05 on, so the branch's WebGPU `1294-dress-*` frames showed main's uncovered women and children. A picture check or frame commit after a baseline run would judge main's output as the point's evidence (possible false approval); restored with `git restore`. The baseline lane should write only into its own `local/verify-baseline/<sha>` checkout.

- Rule review of 09.10.2026 left ten infrastructure contradictions open (infrastructure freeze, no player impact): (1) answer sessions are told both not to edit and to append to `TASKS.md` (`dashboard-reminder-core.mjs:112-114` vs `batch-resume-hook-core.mjs:205-213`); the answer text should name `finding.mjs --request`. (2) The pause text of `batch-resume-hook.mjs` names `batch-lock.mjs clearPaused`, which has no CLI, and forbids resuming also for `--awaiting-user` pauses with a restart clock. (3) `RESUME_BODY` repeats the pool limit and landing chain from the runbook. (4) `mechanism-review-guard` and `criticality-review-guard` are switched off (`applicable:false`) but still run on every Stop (attended-only `settings.json` edit). (5) User-scope hooks `~/.claude/hooks/*.cjs` drift from `scripts/hooks/*.cjs` (berlin-timestamp lacks the last-real-prompt fix). (6) Memory `track-permission-prompts` names `defaultMode dontAsk`, measured is `bypassPermissions` (user decision). (7) `MEMORY.md` indexes 42 of 111 memories. (8) `wait-command-guard` and `request-approval-guard` postdate the freeze without a recorded exception. (9) CLAUDE.md jumps from §7 to §9. (10) Memory filenames `effort-high-for-implementation.md` and `hard-cases-go-to-sol.md` mislead.

- The garment penetration hole and cut columns count only hidden skin (10.10.2026, point 1332 review pass 1, GPT-6 Astra): a sleeve opening left by the armhole cutter that shows skin would not be counted. No player impact before point 1315 draws pipeline garments; a sleeve-coverage check belongs with point 1334 or 1315.

- The bank-traveller unit test times out under machine load (10.10.2026, main push gate): `src/scenes/place/tagShuffle.bankTraveller.test.ts` "walks round a traveller planted in the running lane" takes 13 s alone but crossed its 20 s timeout in the full unit run beside a pipeline author. Raise the per-test timeout with a measured margin or cut the planted-traveller simulation; no player impact.

- Penetration report markdown outgrows every review round (10.10.2026): `verification/villager-body/penetration-report.md` is 663 kB (468 kB diff on point 1336), so `scripts/review-astra.mjs` marks it uncoverable; worked around with `--file` groups over the code and the JSON. Candidate simplification: cap the per-garment case list in the markdown.

- Cap crown drawn as a ring above the head on the runtime sheets (12.10.2026, point 1316): `verification/villager-body/runtime-walk-side.png` shows g-cap-crown as a thin ring ~0.1 u above the adult man's scalp in every frame of the runtime composition. Not yet seen in game; becomes a point once a port-city or village frame shows it to the player.
- 2026-10-12 garment penetration gate — two build-pose layering residuals stay named, not fixed (main's report re-measured on the 31 shipped garments). (1) `g-wrapLong-chest` inner 0.0061 (spine) / 0.0045 (chest) under `g-breastCloth-chest`: no cell of `PEOPLE_DRESS` (src/systems/appearance.ts; its year, season and sling variants add neither form) wears the pair — Bambara/Mandinka wear the wrap at the waist. Missing information: whether the pair is ever worn, and if so its layer order (mask.LAYER puts hip under torso). (2) `g-veil-face` inner at the neck under `g-shirt-chest` 0.0369, `g-robe-chest` 0.0335, `g-cape-leftShoulder` 0.0259, `g-cloak-chest` 0.0238, `g-cape-chest` 0.0096, `g-cloak-bothShoulders` 0.0050 (build pose; idle up to 0.0396 in 532 frames). Veil + robe IS worn (Tuareg youth/adult/elder men), so this one is reachable — handed to the owner as a point candidate, not parked here. Missing information: why the veil went from 0.0000 in the build pose on the stale baseline (43515f095) to 0.0369 now — the garment-set change 83d5e49fa or the mask-push-before-squash measurement changes (2503ca657, ced3b1bea), not bisected (one penetration run ≈ 2.5 h); its value at the male corners that wear it (the report keeps only the worst corner); and the layer order of a face veil against a robe collar (mask.LAYER puts head under torso and shoulder).
- Fast-gate unit red with an unnamed timer timeout (14.10.2026, landing of point 1357): the first gate run showed only a `listOnTimeout`/`processTimers` stack, while an orphaned `npm run test:unit` from the previous session ran at the same time; the full suite right after was green (595/595). land-point keeps only the tail of the gate output, so the test stays unnamed. The second red on that landing was a real float flake (`store.communication.test.ts`, drum on arrival), fixed in b8ae37a11.
- `ci-status-guard` blocks every turn end on a red that its point already owns (15.10.2026): `origin/feat/1342-natural-motion-b` ac8a558 (CI run 38591097319, red) is charged to point 1342 by its decision of 14.10.2026, yet the guard has no notion of a charged red and refuses the Stop for the whole 24 h push window. No player impact; infrastructure freeze — a candidate only if it blocks a landing.
- Review passes carry the whole range's diffstat (15.10.2026, point 1342): `planPasses` charges every pass the full stat, so a range of ~130+ files overflows the 5 % stat share (10279 > 10000) and every pass of the plan refuses "the DIFFSTAT was cut", although the plan itself lists the passes as runnable. Workaround: run one `--file`-scoped review-astra per pass group. Not fixed under the infrastructure freeze (workaround exists).
- Boundary prepare reported the launcher unknown while its daemon ran (16.10.2026 18:45, `--prepare 1366`): it advised `batch-launcher --start` while daemon pid 1774945 was alive, which produced two daemons (the old one stopped by SIGTERM). Presumably `.claude/batch-launcher.json` no longer named the running daemon; cause unmeasured. Not reproduced at the next boundary (`--prepare 1363`, 19:13: launcher armed). A candidate point only if it recurs; then status should find a live daemon by process and `--start` should refuse while one runs.

- Tag chaser chest gaze jumps at the bearing wrap (19.10.2026, point 1384 author): `chestYaw * bearing` in `src/scenes/place/tagGame.ts` still jumps by chestYaw·2π when the quarry crosses straight behind the chaser; 1384 unwrapped only the readied arm (`holdBearing`). Unmeasured on screen.
- Board cards fall back to the English work-order final-state sentence (board-core.mjs pointDescription fallback) although a German body stands in .claude/board-queue.json, and the closing status repeats the card subject (findings carrier 19.10.2026 22:50; proposal a-c awaits the user approval in the chat session).
- Hint toast sits inside the status bar on the victory frame (20.10.2026, flow on WebGPU): `verification/07-victory.png` shows the swim hint toast at y≈16 over the location text "Norden · …", while `04-chief-hut-meeting.png` places its toast below the bar (y≈70). Seen only under the victory veil; becomes a point once an in-play frame shows the overlap.
- WebGL 2 walker frame passed with an orange slab across the walker (20.10.2026, point 1330): `verification/1295-village-walker-mid-stride-webgl2.png` (11:21) shows a near-lens orange slab over the walker's torso and arms, yet the side-on free-spot check accepted it; the feet stay visible. Possible false approval of that frame's occlusion probe — a point once a second frame shows it.
- Blocked villager walker jitters ~2 cm per frame (20.10.2026, point 1330 author, sample dump): a walker blocked by another body oscillates back and forth while nearly standing (collision/separation). Not seen in play yet.
- `village-walk` arm-swing check reddened once on WebGL 2 (20.10.2026, point 1330 diagnostic run, pre-fix code): armVsLeg −0.61 together with the camera free-spot side-on check; not reproduced in later green runs.

- 22.10.2026 (Fable 5.1 review of point 1411): the main-write fence skips quoted
  arguments, so `sed --in-place='.bak' …` and `sed -i'.bak' …` still classify as
  reads. Predates 1411 and follows the module's "quoted text never decides" rule;
  no player impact, collected here.

- mechanism-review-guard `--status` passes on a git ENOBUFS crash (finding 22.10.2026 06:57) — should fail loud.
- From the 1393 review: unlocked lane-switch read-modify-write; criticality fixture same-vendor review; cross-review `--brief` plan spends a round (finding 22.10.2026 06:57).
- The 1402 interleave test (src/render/villagerClipPose.test.ts:583) passes trivially without a toe-release frame; assert a release-frame count > 0 (Fable 5.1 review, 22.10.2026).

- polish-villagers full pass walls at 45 min with a 7.9 GB Chrome renderer (23.10.2026, feat/1404 983fe682f; village-walk alone 3:34) — the bundle LARGE cannot cover the suite until per-page memory growth across sections is fixed or the suite split.
- Retro lesson from 1426: guards read missing local (unversioned) state as "off" and locked out the cloud clone; the loosening needed five cross-review rounds for seven gaps. Separate "state missing" from "state says no"; review loosenings like new code (finding 23.10.2026 04:23).

- 23.10.2026 branch reconciliation (point 1429) — parked or removed branches, shas kept here
  because the branches are gone (local, remote and worktree):
  - `feat/847-brevity-guard-gaps` @ 42411828e — 17 commits closing the four ways past
    `scripts/guide-brevity-core.mjs` plus later review rounds (last verdict: round sixteen);
    missing: a clean cross-vendor pass and the merge. Parked under the infrastructure freeze
    (a doc-length guard; no game blockade, no false approval of game work); point 847 closed.
  - `feat/901-superseded-ci-run` @ d9b9ec985 — only a "Record hostile-test authoring
    commission" commit; the fix (cancelled CI runs counted as failed) was never written.
    Parked under the freeze (a false red, not a false approval); point 901 closed.
  - `feat/834-durable-authoring-lane` @ 091f66b55 — 122 commits kept as material for the cut
    points 889–895, all of which have landed; superseded.
  - `feat/1049-queue-order-rule` @ 9815ce1b1 — only the commission record; abandoned, point
    1049 stays open.
  - `feat/1255-loom-plaza-distance` @ 79fcb509f — lowers the loom plaza height bar to 60 px;
    point 1255 was parked by 1258 ("land nothing"), its red lives on in open point 1266, which
    forbids weakening the check, so the commit is reference only.
- Water carrier's report gesture reads as pointing at a villager (finding 23.10.2026 16:40): in `verification/1405-water-carrier-report.png` (WebGPU, feat/1405 98049d22b) a Bambara woman stands between him and the jars, so his aim at the water (0.032 m off) reads on screen as pointing at her. Staging only, the measured aim is right; a table-side keep-clear for idle villagers would end it.
- Separate cloud-author cap (23.10.2026, union U11; A1 vs B6/B16, Fable 5.1: measure first): raise the authoring cap above 3 and stop counting pushed-but-unverified branches only if, after the branch clean-up and the cloud pre-check points, the pool sits at 3 with the owner idle; then change `POOL_CAP` (scripts/batch-in-flight-core.mjs) and `DAEMON_POOL_CAP` (scripts/batch-daemon-core.mjs) together — a test asserts they agree.
- Rule-set review 23.10.2026 (memory fixes done directly; these repo-text findings are parked under the freeze):
  - `scripts/batch-resume-hook.mjs:335` pause text names `scripts/batch-lock.mjs clearPaused`, which has no CLI entry; only deleting the marker works.
  - `scripts/batch-resume-hook.mjs:272-276` "a delegated author still building does NOT hold the boundary" contradicts CLAUDE.md §6 and `scripts/batch-adoption-core.mjs:143` (a session-bound lane blocks it).
  - `scripts/batch-resume-hook.mjs:267-268` "every user-reported defect becomes a ready TASKS point" overrides the CLAUDE.md §2 finding-intake filter.
  - CLAUDE.md §7.2 "required render/mechanism PROOF supplied" has no enforcement left: `mechanism-review-guard.mjs:91` and `criticality-review-guard.mjs:71` are switched off, yet both (~2,000 lines) still run at every Stop — deletion candidate.
  - `scripts/criticality-review-guard.mjs:983` says "end the turn again" while line 973 says only `--status` reaches it.
  - `scripts/rule-echo-guard.mjs:140`, `scripts/queue-rank-core.mjs:493,539` and `scripts/board-currency-core.mjs:325` attribute a fail-open rule to CLAUDE.md §7.2, which has none.
  - The rule-echo stamp on memory `fable-sparingly` read "ok" while that memory was stale; a stamp proves the hash, not the content.
  - The reply timestamp is enforced twice at turn end (project `timestamp-guard` and the user-global `check-reply-timestamp.cjs`).
- [promoted to point 1451, 26.10.2026] Cloud clone reds 10 Vitest cases that pass locally (finding 24.10.2026 03:37): the 1440 cloud author saw `scripts/container-entrypoint.test.mjs` (6) and `scripts/land-point-runner.test.mjs` (4) red in its clone, also on main 1ce3814; locally 615/615 files green. Environment-sensitive under the cloud clone; the local gate stays the decider, so no blockade — fix when a cloud delegate's handover is misread because of it.
- One-off WebGL 2 red in villager-canoe (finding 25.10.2026): the full polish-villagers WebGL 2 run on feat/1446 957968566 (`local/verify-logs/2026-10-25T08-04-49-636-polish-villagers.log`, machine quiet unverified) failed "from behind the upstream rock the children's game is in frame, the children not hidden" with 2/5 children seen; `--section=villager-canoe` alone on WebGL 2 at the same head (09:48 UTC) passed it. Not reproduced, so no point; file one if it recurs, next to 1381 (same section, same occlusion reading).
- Launcher daemon reads as "unknown" after clock drift (finding 25.10.2026 12:10): the probed pid start time of `hoa-batch-launcher` differed by more than the 2 s tolerance from the recorded one while the daemon was alive and ticking. No blockade (the session started normally); infrastructure freeze.
- `finding.mjs --drained` cannot retire one of two entries with identical titles (batch-doctor filed the same rescue twice, 25.10.2026 11:26:40/43); the duplicate was marked by hand in the carrier.
- 2026-10-26 batch-doctor fires almost daily (finding 26.10.2026): six `rescue/doctor-*` branches 22.–26.10. (two on 26.10.), each only a `.claude/queue-rank.json` snapshot superseded by main; deleted on user order 26.10. 09:59. `branch-hygiene-core` never counts rescue refs as debris, so they pile up unseen. Open: why the doctor rescues protected files this often; a deletion candidate if queue-rank rescues need no branch. Infrastructure freeze, no blockade (rescue refs hold no pool slot).
- Two unowned intermittent polish-villagers reds (finding 27.10.2026): "he was still squatting ashore, unloading, before and after the shutter" (villager-canoe; WebGPU 9bb6e1736 and 1e681ce07 on 26.10., WebGL 2 30a5b55f5 on 27.10., `{before:true,after:false}`) and "the river-bank frame: the foam it was aimed at is still in the picture after the shutter" (adult-errands; WebGPU 9bb6e1736 26.10., WebGL 2 main f57fa3250 clean 26.10., WebGL 2 30a5b55f5 27.10., drifted 13.22 m at lead 6 m). Shutter-timing verdicts on unrelated heads, the last one under load; not caused by point 1420's walk/jog blend. File a point if either reproduces on a quiet machine.
- Cloud clone tripwire misjudges the scarce lane (finding 27.10.2026 15:47; recurred 29.10.2026 in the 1464 cloud author session_019XD8QvMkokFcKD2dAvXi7G, which looped nine Stop blocks after hitting the context fence and ended with no commit): the 1419 cloud author (session_019XD8Qts48RxNzEfjXP9wSR) got repeated Stop-hook SERVING-MODEL TRIPWIRE feedback on main commit c6a6fcf (Fable 5.1 trailer), because its clone has no recorded lane-switch state and falls back to the default, while the owner checkout carries a recorded state (`node scripts/lane-switch.mjs --lane scarce --status` decides). No blockade (the delegate kept working, the owner checkout decides); costs delegate context after every Fable commit on main. Infrastructure freeze. Another `queue-rank.json` doctor rescue the same day (rescue/doctor-2026-10-27T15-44-56-106Z-3729893, only the landed point 1455's rank removal) belongs to the entry above.
- Conditional in-flight clear residuals (point 1308, Sol review of 9db653b06, 28.10.2026): `clearDeclarationIf` reads, then renames a matching declaration aside; a declaration written in that microsecond window is out of sight until its link-back, and a persistently unremovable aside copy stays as `.clear-*` debris named in the loud error. Closing either needs a writer lock, which the infrastructure freeze excludes; no blockade, nothing reads `.clear-*`.
- A superseded CI run is handed off as RED (finding 29.10.2026): CI 40806851841 on f4487b6 was cancelled by the concurrency group when 95623b4 was pushed; the gate job concluded `failure` (unit=cancelled counted in FAILED_STEPS) and the launcher started a successor as the CI-terminal repair path. No test had failed; the next run on cf77ff4 was green. The gate or the handoff should read cancelled-by-supersession as not concluded. Costs one successor session per rapid double push to main; infrastructure freeze, no false approval.
- ask-lane refuses answers a blind brief prescribes (findings 29.10.2026, closing 1462): `scripts/ask-lane.mjs --kind enumerate` refused half B part p09's reply `===== part p09 =====\n(none)` as "no usable answer", although docs/blind-1462/QUESTION.md prescribes `(none)` for an empty part (seen twice, local/blind-1462-b/p09.err; the owner recorded Sol's verbatim reply by hand); and the Fable union merge's first answer with `F<n>` fold ids was refused rc=3 (local/blind-1462-merge-try1-rejected.err) because the format check accepts only `B<n>`. A legitimate answer reads as a lane failure and costs a retry; no player impact, infrastructure freeze.

- garment-acceptance section of polish-villagers outruns the 45-min suite wall timeout (finding 03.11.2026): the WebGPU run on feat/1482 5a3172fcc was KILLED after 45 min while still writing frames (~300 acceptance frames at ~6/min); the re-run sets `VERIFY_SUITE_TIMEOUT_MS=7200000`. `run-wait --plan` has no measured runtime for it. Costs one wasted run when forgotten; infrastructure freeze.
- Wait-marker hook writes an unattributable in-flight declaration that blocks board publish (finding 03.11.2026 15:38): with an inherited live polish-villagers run, the PostToolUse wait-marker hook re-wrote the declaration without point/branch; `board-publish` refused ("evidence item 1 cannot be attributed to a point") and `board.mjs now/queue/eta` did not publish. Workaround: `batch-in-flight.mjs --clear && board-publish.mjs` in one command, then `--waiting-on … --point N`. Infrastructure freeze (workaround exists).

## v0.3.1 closing cleanup (1462, docs part 1)

- `scripts/help-core.mjs` usage harvest picks up source fragments as usage text (`docs/command-index.md` rows ask-lane `' + KINDS.join(...) + '`, cut-account-attest `verbatim(usage)…}`, help-core `usage:` strings…`, measure-context-cost `foldUsage(usages) }`, measure-task-cost-core `usage: u }`); fix the harvester, then `node scripts/help.mjs --write`.
- `docs/1455-step4-log.md` block 1: after the watcher died with its session (14:13) the test was restarted at 14:37, while plan §4.1/§4.4 (`docs/1455-step2-merged-plan.md`) count a failed sampler as a stopping breach; check whether the closed 1455 verdict still holds under its own protocol.
- `scripts/batch-daemon.test.mjs` "cancels the attempt, preserves the branch, and journals the last pushed SHA" failed once in a full `test:unit` on the cloud gate of feat/642 bf20e00 and passed 25/25 alone (31.10.2026). No player impact; the 1463 plan deletes the daemon pillar with its tests.
- `scripts/guard-preflight-core.test.mjs:546` (rule-echo parity, gathers the real repository twice) hit the 20 s testTimeout in CI run 41225127063 (feat/1347 f7c9a9d, job fast (2)); main CI 41209915105 passed it (31.10.2026). No player impact; infra freeze — watch for a repeat before raising its timeout.
- `scripts/repository-integrity.test.mjs:280` (shared clone with clone-local GIT_DIR) hit the 20 s testTimeout in a full local `test:unit` on feat/1347 b88a3d143 (572 s run, four agent worktrees on the host) and passed 32/32 alone in 14.7 s (01.11.2026). Same class as the guard-preflight-core:546 timeout above; no player impact, infra freeze — watch for a repeat.
- `scripts/batch-daemon.test.mjs` "gets a checkpoint acknowledged with the pushed SHA" failed once in a full local `test:unit` on feat/1478 683314415 (expected 1ecc5c1c…, got 5b6dffe5…; 02.11.2026) and passed 25/25 isolated on main a7eff028e; same sandbox-under-load class as the "cancels the attempt" entry above. Also: CI run 41393581230 on main a7eff02 red only by a vitest-worker `onTaskUpdate` RPC timeout with all 9990 tests green (runner-timeout class). Repeats: CI runs 41409116847 (main 0edc5af) and 41413354701 (main dc4c2fe) red the same way, shard fast (1) (02.11.2026); charged to point 803.
- `scripts/land-point.mjs`: after a red `board` step (post-tick) its repair line says "re-run", but the re-run refuses with "point N is not in TASKS.md", so cleanup and `--synced` had to be done by hand (1478, 02.11.2026).
- Breastcloth reads as a strip under the bust (finding 03.11.2026): `verification/1347-accept-breastcloth-walk-slight-front-cairo-3m.png` (WebGPU, feat/1482 5a3172fcc) shows the slight-form breastcloth below both breasts, which stay exposed. Intended coverage of the band is not stated in `design.md`/the garment plan; not a 1482 garment. Becomes a point once the intended cut is decided.
- `scripts/ci-gate-verdict-core.test.mjs` gate import-closure walker (added on feat/803 at 079afe4) recognises only single-quoted `from` clauses; double-quoted and side-effect imports bypass it, so an import outside `scripts/` could pass while breaking the sparse gate checkout. Real closure verified complete 03.11.2026 (ci-gate-verdict -> ci-gate-verdict-core -> pre-push-gate-core, no further imports). Cross-review bfc62bcba37407eb (GPT-6.1 Sol).
- Beginner guide lacks the pitfall for retrospective lesson 3.307 (finding 03.11.2026 22:02): the lesson is in `docs/analysis_de/retrospektive-zusammenarbeit.md` and `lesson-mechanisms.md` but not in the beginner guide; add it at the next guide attestation.
- CI run 41817200627 on main 9aaca84 red with all three jobs green: the `gate` job (`needs: fast`, `if: always()`) was never created (no job record; run completed 11:19:05Z, ~70 s after `fast (1)`, before the next push), so a platform scheduling transient, not a concurrency cancel. Superseding run 41820234071 on a49a9a0 green incl. `gate` (04.11.2026). No defect; repeats would justify a gate-presence check in the verdict.
- CI terminal observer charged a cancelled feature-branch run to main (finding 04.11.2026 17:31): the successor of 17:27 started as CI-TERMINAL-HANDOFF RED for origin/main bb7b8f664 `Deploy to GitHub Pages` run 41864882181, whose build and deploy jobs both succeeded. The terminal evidence names run 41864993324 instead: workflow `CI` on `feat/1477-breast-cloth-band` at the same sha, `cancelled` by concurrency after a later push to that branch. `scopeToBranch` (scripts/ci-status-guard-core.mjs) keeps every branch's runs at the sha unless the own branch has a failed gate, and `FAILED_CONCLUSIONS` includes `cancelled`. Effect: one misdirected repair session; ci-status-guard exit 0, no blockade, no false approval (infrastructure freeze). A fix would drop a cancelled run of a foreign branch from a ref's verdict.
- Villager build without stall timeout (finding 05.11.2026 01:30): `node scripts/villager/build.mjs` (pid 627356, orphaned to ppid 1) from the 1477 raised-top rebuild stopped logging at 23:05 after its ten penetration rows, while twelve Blender workers held full CPU for 2h20 until killed by pid. Its GLB and report frames were already committed (39c281481, 2d0dab67f). Effect: the WebGL 2 lineup preflight and one main push gate timed out (environment red, both rerun green-path). A fix would give the penetration step a stall timeout; infrastructure freeze, one occurrence.
- `scripts/batch-doctor-protected.test.mjs` REPLAY 21.10.2026 (2 of 17: the expected `FAILED rescue-protected-commit push` and the pushed rescue branch) red in the cloud author session session_019XD8QuBFG7k4oqMqCMwKW9 on feat/1482-clothing-closure 381dc14 and on main a9c0f86, while locally on main 4c875cd29 the file is 17/17 green (05.11.2026). Cloud-environment push behaviour, not the branch; cloud unit hand-overs carry this red. No player impact; infrastructure freeze — the 1463 plan decides the doctor's fate.
- Villager clothing leftovers after the clothing closure's deadline (06.11.2026, point 1487 stop rule; asset 7debb2965, forced-outfit rows `1482-base-*` in polish-villagers, both backends alike unless named):
  - c2: the loin-flap girdle's rear band still loops off the small of the back (side cairo 3 m); the front torus reading is gone.
  - c3(a): loin flap and apron, adult woman, dig side cairo 3 m: a pale strip trails behind the thigh off the buttocks, unchanged against the baseline.
  - c3(b): short skirt, adult woman, dig: the skirt still balloons into a rigid shell off the hips, unchanged.
  - c3(d): chest wrapper, dig rear34: the long wrapper still forms a tube round the forward thigh; the waist wrapper's kneel reads acceptable.
  - hem regression of the third pass: on walk-stride front cairo 3 m the forward shin pokes through the front of the long wrapper's hem (not in the baseline; the c4 hem patches are gone).
- CI run 42229828912 on main 6551e63 red only by a vitest-worker `onTaskUpdate` RPC timeout in shard fast (1), on the first attempt AND on the 803 NOT-JUDGED re-run (321 files / 10058 tests, no failing test named); 42227852494 on 086f7f2 cancelled by concurrency. The next run 42238126259 on e2a30ad (TASKS.md-only diff) green incl. `gate` (06.11.2026). Runner-timeout class charged to 803; two consecutive timeouts in one job is new — repeats would justify a third attempt or a wider `rpc` timeout. REPEAT 19.11.2026: CI run 44447088181 on main cafd6ca (retrospective-fingerprint-only diff) red the same way — two consecutive onTaskUpdate timeouts in fast (1), 357 files / 10641 tests, no failing test named; the threshold this entry named is now met. REPEAT 22.11.2026: CI run 45072390766 on main d3c11ca (review-ledger-only diff) red the same way — two consecutive onTaskUpdate timeouts in fast (1), 366 files / 10818 tests all green, no failing test named; failed job re-run.
- Rule inventory review 07.11.2026 (14-day interval, read-only; input for point 1463, no new mechanism under the freeze): (1) batch-resume hook names 1463 as the next point although 1463 step 4 waits on user approval, and user-gate-core's closed act list has no fitting key, so every successor re-reads 1463 and skips it by hand; (2) render-verify-guard demands a whole-suite run on both backends after every render commit (render-verify-core `partial` never covers), against the point-1134 ladder (section rung plus picture) and CLAUDE.md §7.2 (WebGL-2-only defects may wait for LARGE); (3) CLAUDE.md §6 "both backends when isBackendSensitivePath applies, one otherwise" vs the brief's VERIFICATION_LADDER "two-backend PICTURE judgement" without exception; (4) batch-resume hook "every defect ... APPENDED as its own ready TASKS point" vs CLAUDE.md §2 finding intake; (5) batch-resume hook "MAXIMAL DELEGATION ... 3 concurrent agents" vs CLAUDE.md §6 "session-bound Agent-tool children block handover"; (6) memory no-standstill §3 ("not as a Von-dir-zu-klären card") vs CLAUDE.md §6 card authorization and the board reminder; (7) CLAUDE.md §6 context fence 122k vs CONTEXT_CEILING_TOKENS 150k, not told apart; (8) memories fable-sparingly, six-eyes-with-final-check and TASKS 1463 name models, against §6 "model-lanes.mjs the only place naming models"; (10) memory findings-carrier.md is an 8k-line data ledger kept in memory. Fixed at once: (9) memory umsteuerung-vereinfachungsplan marked superseded by 1463. Kept: (11) effort memory slug misleading but its index line is correct; (12) dashboard-reminder text clean.
- Villager build runtime shell rows take hours (07.11.2026, point 1379's rebuild): the `sheets,penetration` pass with the eleven runtime subjects sat >3 h in 10 fork workers, the log silent throughout because `shell_rows` prints nothing per subject; no subject had finished at 21:00. Throughput only, no player impact. Candidates: a per-subject progress line, a stride default for the runtime shell rows.
- 2026-11-07 Western coat build-pose residual (point 1379) — `g-coat-chest` shows skin through the cloth at upperArm.L in the build pose at the female elder corner (0.0038 against the 0.003 tolerance, 4 frames; female adult 0.0028). No CAST_DRESS cell (src/systems/appearance.ts) dresses a female figure in the coat — the European and expedition women wear the gown, whose long sleeve is the same builder and measures 0.0000 — so it is not player-reachable. Missing information: why the coat's torso settles differently from the gown's at that shoulder (same sleeve rings, different hem and flare); not bisected (one glb build ≈ 2 h). The report test (villagerPenetrationReport.test.ts) admits only that case key at a female adult/elder corner up to 0.004; still unseparated: a male corner under the female worst at the same key, because the report keeps only each key's worst frame — missing information: per-corner build rows in penetration.py. Also from the 1379 review, not reachable: `g-trousersLong-waist` shares shell rank 3 with `g-waistBeads-waist` (shells.py), so their waist faces would coincide if both were worn — no cell wears them together.
- polish-children `children-bank-game` section near the 45-min wall timeout (finding 08.11.2026 04:41): at feat/1344 429fb29e1 (WebGPU) the section was KILLED after 45m05s with 7/15 frames written (local/verify-logs/2026-11-08T03-56-07-807-polish-children.log); the same section took 41m08s at 8efc30a23. One section within 10 % of VERIFY_SUITE_TIMEOUT_MS turns a mildly loaded machine into a verdict-less kill; 1344 landed on a re-run with VERIFY_SUITE_TIMEOUT_MS=4500000. Same class as points 1223/1382 (suites at the wall timeout); no player impact, infrastructure freeze.
- Children frame shutter visibility (cross review 43cc38432c8b5169, point 1385 at e5ef0ce8e, 08.11.2026): polish-children proves the declared child in view by two projections, before and after the shutter, not at capture; a child turning sharply between the readings could leave and return. Proper fix: record visibility with the captured frame or hold child and camera through capture. Test-frame aim only, no player impact; picture-checked on both backends. Also seen there: the WebGPU Cairo frame draws a 'Tool Hut' place label under the HUD top bar — not reproduced in play, so no point yet; a player-visible repeat makes it one.
- Pre-push unit gate red under self-inflicted load (08.11.2026 11:02): `scripts/repository-integrity.test.mjs` "keeps both a shared clone…" failed at 34.4 s while a `batch-doctor --gate` unit run ran beside the push gate; alone 11.6 s green, re-push on a quiet host green (a11a9fa79). Two concurrent vitest runs; do not run `doctor --gate` beside a push. No player impact.
- Unlanded garment fix of cancelled point 1341 (08.11.2026): origin/feat/1341-garment-smooth-surface 2605a829c (robes hang straight below the hips, hood as a dome over the crown) + 8b2986ee4 (rebuilt villager.glb, 10.3 MB against 9.8 MB on main). Dress lineup WebGPU (local/verify-logs/2026-11-08T22-09-42-763-polish-villagers.log, section villager-dress green, 17 FPS): the white kanzu still reads lumpy and the red head cover still peaks, so the fix alone does not reach the look; no WebGL 2 check, no FPS comparison. Revive only by owner decision. The branch was deleted on 11.11.2026 by user order; its commits survive only in the untracked bundle local/branch-archive/1341-garment-smooth-surface.bundle on the owner machine (`git fetch <bundle> 'refs/remotes/origin/feat/1341-garment-smooth-surface:feat/1341-garment-smooth-surface'`), as do those of the closed points 1482 and 1485 beside it.
- Maned "lioness" in frame 133 (finding 09.11.2026, point 565 picture check): `verification/133-lioness-defends-cub.png` (enrichments, calf-predation-drama) shows two adult lions beside the cub on WebGPU and WebGL 2, both with the dark male mane, so the defending mother reads as a male. Missing information: whether the lion model has a female variant at all or the scene spawns a male as the defender; not checked in code. Cosmetic, mechanics unaffected; a point once a player-visible lioness is confirmed maned in play.
- Elephants on a smoking grass-fire scar (finding 10.11.2026, point 321 picture check): `verification/131-burning-grass.png` (enrichments burning-grass, feat/321 b2023ba37, WebGL 2) shows five elephants standing calmly on the still-smoking scar right behind the burning line; the WebGPU shot had none. Missing information: whether wildlife avoids an active fire outside the staged victim — `design.md` does not say. Cosmetic; a point once seen in play.
- Fast-gate unit red with its test name lost (landing of point 321, 10.11.2026 01:03): `land-point` reported `serial: unit red`, but the operator's `tail -30` cut the failing test's name. A full `vitest run` on main 9c00ec0be right after: 649 files / 18616 tests green; the landing re-run's gate green. Missing information: the failing test's name — a later red gate keeps the full output.
- Crocodile catch as a rigid upright column (finding 10.11.2026, point 319 picture check): `verification/383-crocodile-feeds-in-water.png` (enrichments crocodile-ambush, WebGPU and WebGL 2) shows the seized zebra as a stiff striped cylinder standing on end at the jaws, reaching onto the grass bank with its own ground shadow, instead of a body dragged flat in the water; main's 18.10. frame shows the same pose, so 319 did not introduce it. Missing information: whether the held-prey transform tilts the body on purpose — not checked in code. Cosmetic; a point once seen in play.
- 2026-11-11 parked work-order point 1463 (drastic zero-based infrastructure simplification) — deferred by user order 11.11.2026 08:40Z (board chat: "Schiebe 1463 erstmal ins Backlog. Ich melde mich, falls das umgesetzt werden soll."); resume only on explicit user request. Its "Von dir zu klären" card stays on the board.
  Decision 12.11.2026 (point 1505): PARK, not continue or close. What: feat/1463-infra-simplification (10 plan-document commits, tip 796a58f32, 855 behind main) and its worktree `.claude/worktrees/point-1463` are kept; the branch is parked out of the pool-slot count with `node scripts/commission-guard.mjs --park` (measured after: 0 open slot branches, 3 of 3 slots free). Why: the user already chose the backlog on 11.11.2026 08:40Z, so continuing would override that order, and closing would delete the six-eyes plan the card still asks the user about. Veto effect: "1463 weiterführen" unparks it (`--unpark`) and re-ranks it; "1463 schließen" deletes branch and worktree and archives this entry. Any new commit on the branch also ends the park.
  Original text:
    - [ ] 1463. Drastic zero-based simplification of the whole infrastructure, analysed six-eyes with final cross-vendor check
      Source: User order 28.10.2026 in chat session cf715472: "Wie wäre es mit einer gründlichen Analyse, die feststellt, ob wir nicht drastische Vereinfachungen der gesamten Infrastruktur durchführen können, durch die auch ganz viele der noch offenen Infra-Punkte obsolet würden?" and "Ja, drastisch bedeutet, auch ganze Säulen ersatzlos zu streichen und zahlreiche noch offene Infra-Punkte zu löschen. Reihe einen solchen Punkt vorne in der Queue ein - wie du sagst, mit sechs Augen und Nachkontrolle." Limits on new points were rejected as symptom treatment; the cause is the infrastructure's own complexity. Wording approved by the user: "ja, beide so einreichen".
      Final state: the repository's infrastructure (scripts/ outside the game's verify suites, hooks in .claude/settings.json, guards, lanes, locks, ledgers, board, daemon, launcher, their docs) is drastically simplified from a zero base, and every open infrastructure point made obsolete by it is deleted from the work order.
    
      Measured 28.10.2026: infrastructure ~326k lines against ~167k in src/; 93 guard files, 100 hook entries; of 82 points landed 14.-28.10. only 33 touched src/; the open queue grew 451 -> 467, with 133 "Session- & Repo-Hygiene", 41 "Testinfrastruktur", 33 "Modell & Wächter", 19 "Chat & Tafel" points. The 01.09.2026 freeze did not stop the growth: mechanisms that block each other keep producing "real blockades", each a regular fix.
    
      SCOPE (user decision 28.10.2026): "drastic" includes deleting whole pillars without replacement (e.g. lane routing, batch lock, board, daemon) and deleting numerous open infrastructure points.
    
      ANALYSIS QUESTIONS:
       1. Zero base: what minimum does the game need to be built, verified and landed safely (build, lint, unit tests, browser suites on both backends, picture check, cross-vendor review, landing)? Everything beyond it must justify its existence.
       2. Inventory of every mechanism: the incident it was built for and whether that risk still exists; its cost (lines, refusals in the session transcripts, points it caused); which other mechanisms it collides with.
       3. Cause count over closed and open infrastructure points: how many arose from interaction between mechanisms rather than from a game problem.
       4. Result: a delete/replace list (standard tools such as GitHub CI and branch protection instead of own guards where that fits), for every open infrastructure point the verdict "obsolete: yes/no" with reason, and a teardown order in which the game stays buildable, testable and landable after every step.
    
      PROCEDURE — "Sechs-Augen-Prinzip mit zusätzlicher Nachkontrolle" (analysis BEFORE any change):
       1. Analysis A (main chain, Opus 5.5) and analysis B (cross-vendor lane) run BLIND and in parallel from identical raw material (scripts/, .claude/settings.json, hooks, tests, docs, TASKS.md, docs/tasks-archive.md, session transcripts). B receives only the analysis questions above, not A's work.
       2. A third, distinct model (Fable 5.1 if node scripts/lane-switch.mjs --lane scarce --status permits, else Opus 4.8) checks both and merges them via scripts/blind-merge.mjs (ids counted); disagreements resolved with stated reasons, not by union.
       3. The merged plan goes to the model of the other vendor than the merger for a final check: does every step keep the game buildable and every remaining safety duty covered? Objections are fixed and re-checked.
       4. The approved plan, with its list of points to delete, is presented to the user; deletion of mechanisms and points starts only after the user approves it. Other points continue meanwhile.
       5. Implementation follows the approved plan in small landable steps with the usual cross-vendor code review. Deleted points move to docs/tasks-archive.md with the reason "obsolete by infrastructure simplification", not to docs/backlog.md.
    
      Infrastructure-freeze fit: a deletion/simplification (CLAUDE.md §2); this point adds no mechanism.
      Queue position: at the very top of the open work order, directly after the v0.3.1 release point (user order 28.10.2026).
      Bundle: Session- & Repo-Hygiene.
      Criticality: high — touches every batch mechanism.
- Goat-stance charge passes again on WebGPU (finding 11.11.2026, catch-up polish-panorama run after the Sphinx landing): the guard printed STRIKE for the `settlement walker (goat): the planted foot …` entry charged to open point 725 in `scripts/render-verify-charges.mjs`. Not struck: five ledger tests (`render-verify-core`, `render-verify-recorder`) are built on that entry, and one green run is weak evidence while 725 disputes the cause. Missing information: whether the pass holds over several WebGPU runs — 725 settles it.
- Spring apron reads as a pale mint half-disc (finding 11.11.2026, point 320 frames `320-spring-3d-a/b`, both backends): the damp apron around the 3D spring shows as a pale greenish translucent half-disc with a ragged edge, cut by the river ribbon — more decal than wet ground. Aesthetic, non-blocking; the calibratable tint lives in `springMaterial.ts` (darker wet soil, soft falloff).
- 2026-11-12 board slot line (point 1506) — during the 1506 landing the line beside "Woran ich gerade arbeite" read "3 von 3 Slots frei: Grund nicht messbar (Dateien der laufenden Arbeit nicht lesbar)"; no measured branch of `slotReasonDecision` (`scripts/board-slots-core.mjs`) explained the idle slots. Measured at the boundary afterwards: "3 von 3 Slots frei: Grund nicht messbar (unabhängig bereit: 1490, 1507, 1508, 343, 344)" — free slots beside ready independent points, i.e. no session dispatching, is labelled unmeasurable instead of named. Board-only, no player impact; name that state when the slot line is next touched. (Its re-filing on every publish was fixed at once: it blocked every session end.) CLOSED 13.11.2026: the line now names a missing or waiting batch owner and commit-less active branches, and stands as a block below the heading.
- 2026-11-12 git pack stays large after gc (point 1509): `git gc` took .git from 29 GB to 26 GB (46 packs/27.6 GiB -> 1 pack/23.0 GiB, plus 2.5 GiB unreachable loose objects until the 2-week prune expiry). The pack is history of tracked binaries: `verification/villager-body/` alone 1.7 GB over 3441 blob versions, then single screenshots re-committed 120-190 times each (e.g. `verification/85-elephant-graveyard.png` 264 MB, `84-movement-penalty.png` 252 MB), `verification/screenshots.zip` 69 MB. No history rewrite (point scope); the lever is committing fewer screenshot revisions, decided by the user if wanted.

- Housekeeping process-table read fails transiently (12.11.2026): the recurring run filed `proc-unreadable`, and the per-removal re-read fails while other own-uid processes spawn. Fail-closed (entries kept), no player impact; revisit if the run keeps skipping steps.
- 2026-11-13 slot census counts a merged leftover branch of an open point (cross review pass 2/5 of 56e9e34, point 1510): `openFeatBranches` admits every `--merged` feat branch whose point is open, so an old merged `feat/<N>-x` of a still-open point counts as an occupied slot without active evidence. Needs a leftover merged branch, which branch hygiene normally deletes; board-only, no player impact. Lever if it shows up in practice: tell a fresh cut (tip == main cut point / unfetched remote progress) from completed work, with an open-point-debris fixture.
- 2026-11-13 land-point leaves a ticked point without an Erledigt card (landing of the re-rank point 1507): the `board` step settled the now-card away, the `closing` step then refused, and afterwards `board.mjs done|now|queue|promote` all refuse because the point is nowhere on the board, so `dashboard-guard --synced` reported `erledigt-missing` with `--waive-audit` as the only way out. Board-only, no player impact; lever: let the board step write the Erledigt card itself, or let `done` accept a ticked point without a card.
- 2026-11-13 main push gate red once, cause unread (same session): the first `git push origin main` after the 1507 landing exited red while a vitest run of the landing and the batch doctor's unit gate ran beside it; the output was cut to its last line, so the failing step is unknown. The immediate re-push was green — a retry is SUSPECT and covers nothing. Missing information: the failing test name; the next red push gate must keep its full log.
- 2026-11-14 board idle-claim and request drain deadlock each other (owner session at the 1518 append): with "Gerade keine laufende Arbeit" on the board, `board.mjs now` refuses until a pending request is drained, while the TASKS append that drains it is refused by the point-470 idle-claim deny; `board.mjs none` keeps the claim. Way out that worked: `focus.mjs set`, then an Edit-tool append to TASKS.md, then `finding.mjs --appending` lets `board.mjs now` through. Candidate fix: count the drain path (finding.mjs, the TASKS append) as session-safe. No player impact; workaround exists (CLAUDE.md §2 finding intake).
- 2026-11-14 beginner guide lacks the cloud render-authoring lesson (finding 12:32, drained at the point-345 boundary): `docs/analysis_de/vibe-coding-anleitung.md` should gain the pitfall "Der Autor sieht sein Bild nie" — render work only where the picture is produced; without progress change place or approach — then `retro-refresh --guide-reviewed`. The quarantine stash `doctor-quarantine-2026-11-14T12-24-07` holds only a fingerprint and may be dropped. Docs only, no player impact.

- Walking-hitch follow-up (15.11.2026, after point 1523): the fix is landed and measured on the verify host (savanna-driving cpu p99 450-593 ms -> 6-40 ms WebGPU, <= 24 ms WebGL 2; `docs/perf-1523-findings.md`). Owed: the user's F8 re-run on the reference profile for the absolute goal (frame p99 <= 33 ms, max <= 50 ms on LOW and default, both backends), and a `benchmark` suite check that savanna-driving p99 stays within 2x of savanna-standing p99 per config. Residual: WebGL 2 low-preset driving max 58.9 ms vs standing 16.8 ms (cpu p99 9 ms, one GPU-side frame of the short route).
- 2026-11-15 WebGL 2 render-loop stall ~3.6 s after the village weather is forced dry (measured during point 358, zulu-village, `setSeasonWetnessOverride(0)`, fire relights): the renderer frame counter held at 129 while wall time ran on. Seen only under the dev wetness override; whether a natural season transition stalls the same way is unmeasured — that is the missing information before it becomes a point. Cause not investigated.
- 2026-11-15 smoke/dust puff noise ignores the dev life freeze (cross review GPT-6.1 Sol, point 358 pass 6, P2): `src/scenes/place/SmokeDust.tsx:51` drives puff noise with the running TSL `time`, so `__placeFreezeLife` freezes puff positions and ages but not their shimmer. The 358 attribution is unaffected (both OFF shots draw the effect at opacity 0); a future proof that compares two ON shots would see it. Lever: a freeze-aware time uniform. No player impact.
- 2026-11-16 encounter picture camera can land inside a shade-roof collider (point 360 picture check, WebGL 2 @fa142ee5a): `polish-villagers` section `villager-encounters` places the player 4 m off the meeting pair's side without consulting colliders, so the camera was pushed under the Bambara shade roof, a pillar split the frame and one partner stood far closer than the other. Subject stays in frame and the yaw check is numeric, so no false approval; framing only. Lever: pick the side whose 4 m stand point is collider-free.
- 2026-11-16 crocodile drive-off kick faces away from the lion, not the crocodile (seen on point 362 staging): `src/scenes/travel/Wildlife.tsx` kick branch sets `yaw = atan2(a.x - LION_STATE.lx, a.z - LION_STATE.lz)` also after a crocodile drive-off (since point 130, waterline and mid-channel), so the 'tail to the predator' strike points in an arbitrary direction.
- 2026-11-16 Abu Simbel's door niche reads as a black picture frame (point 379 picture check, both backends): in `379-abu-simbel-site-facades`/`-north` the Ra-Horakhty niche above the Great Temple entrance renders as a hollow black rectangle with a lit panel inside, like a framed window. Aesthetic only, no player impact. Lever: `src/render/abuSimbel.ts` niche as a recess with a figure, not a frame.
- 2026-11-16 Abu Simbel's cliff reads as a flat untextured slab (polish-panorama WebGPU full run 13:26, frame `379-abu-simbel-site-north`): the sandstone cliff beside and above the facades is one smooth uniform brown block with straight edges and a hard top line against the sky, unlike the relief-shaded desert ridges around it. Aesthetic only, no player impact. Lever: `src/render/abuSimbel.ts` cliff with strata/weathering variation and a broken skyline edge.
- 2026-11-16 horizon-neighbour base may miss a sub-sample ground dip (cross review GPT-6.1 Sol, point 380 ad7eed1 pass 3/3): `neighbourBaseY` in `src/scenes/place/horizonNeighbours.ts` takes the sampled minimum minus a sink and does not bound the height missed between footprint samples (synthetic dip to -10 permits a base at -5.3). The drawn backdrop is piecewise at twice the sample spacing, so a narrower dip is not drawn; no floating base reproduced. Revisit if a picture shows one.
- 2026-11-17 Giza routine slows below 10 FPS (cross review GPT-6.1 Sol, point 1529 @509cf29, P2): `PlaceScene.tsx` advances `stepGizaActivity` by `min(delta, GIZA_ACTIVITY.maxFrame)` = 0.1 s, so at 5 FPS the plateau's people cover half their routine per second. Deliberate: it equals the figure's own stride clamp (`skinnedFigure.tsx` `min(rawDt, 0.1)`, which slows every figure alike) and keeps a hitch from reading as a sprint. No effect at 10 FPS or above. Lever if wanted: substep the routine over the full delta and let only the stride measure clamp.
- 2026-11-17 Giza camel hump reads as a loaf set on the back (point 1530 frames `verification/1530-giza-camel*.png`): the swept hump shows a shading seam along the back line instead of growing out of it; leg tops join the barrel thin. Cosmetic.
- 2026-11-17 settlement rain at low detail renders darker on WebGL 2 than on WebGPU (point 385 picture check @3385e2ab6, frame `385-rain-roof-low`): fences, cattle and hut walls read much darker on WebGL 2; medium/high match across backends. Likely the rain sun damping without the eye-adaptation lift on the low tier. Readable, WebGL-2 fallback only; watch at the next LARGE.

- 2026-11-17 batch-doctor-protected tests are red only in cloud sessions (finding of 17.11.2026 18:38); local runs are green. No player impact.
- 2026-11-17 Stop guards keep blocking after a committed context boundary (finding 19:01, drained at the point-414 boundary): reported by the session before the 414 resumption; the guard that refused was not named in the finding. No player impact; re-measure at the next refusal before acting.
- 2026-11-17 land-point leaves no way to write the Erledigt card after it settles the now-card (point 414 landing 20:37): steps merge..cleanup OK, then `synced` failed `erledigt-missing`; afterwards `board.mjs done/now/promote 414` refuse (no current-work or queue card), so the audit was closed with `dashboard-guard --waive-audit`. Lever: land-point writes the Erledigt card itself before settling the now-card, or `done` accepts a ticked point without a card.
- 2026-11-18 flood-drama unit-test gaps (cross review GPT-6.2 Sol, point 364 @93bd254, passes 1/3/4): `world.test.ts` checks `riverIdAt` only at Cairo (add direct Nile, Okavango, unrelated-river and off-channel assertions); its crest-versus-low-water width case does not measure the drawn ribbon; `DebugMenu.test.tsx` never edits `floodFlowScale`/`floodSweepChance`; the sweep frame-rate test checks the hazard formula, not the live hashed roll; acceptance evidence should carry point 362's staging-only reachability limit for herd crossings. The live `flood-crest-calf` section covers the sweep end to end on both backends. No player impact.
- 2026-11-18 land-point ticks a point that still holds a red charge, so its main push dies on the unit gate (point 1078 landing 13:12): merge, gate and tick were OK, then the push failed because `render-verify-core.test.mjs` ("charges only points the work order still holds OPEN") saw the 1078 entry in `scripts/render-verify-charges.mjs`; the fast gate runs before the tick and cannot see it. Repaired by hand in 87bb8567f. Lever: the tick step drops the ticked point's charge entries. No player impact.
- 2026-11-18 board.mjs deadlock while user requests wait to drain (finding 19:13): `board.mjs now <N>` refuses until requests drain, and board-first denies the drain's TASKS commit until a card stands; worked around with a closing card and a hand edit. Lever: let the drain path pass the no-work-claim gate. Same family: a point landed without a board card cannot get an Erledigt card (finding 20:28, see the 17.11. entry above). No player impact.
- 2026-11-18 unidentified unit red on feat/1541 aa4b99a (finding 19:34): 1 file / 8 tests failed once, green on rerun at 5daa03d; output truncated, file unknown. Name the file on its next occurrence. No player impact known.
- 2026-11-19 point 1164 — flora materials may square their vertex colour: three `NodeMaterial.setupDiffuse` multiplies `vertexColor()` onto `colorNode` when `vertexColors` is on, and `PlaceScene.tsx:2719` (settlement trees/bushes), `TravelScene.tsx:476/:548/:1399` (travel flora) and `render/sphinxMaterial.ts:24` may also read `vertexColor` in their colour node. `FLORA_COLOR_LIFT` 1.9 (point 206) likely compensates, so the player sees calibrated colours; a fix recalibrates many frames on both backends. Take it up when flora materials are touched anyway.
- 2026-11-19 point 1361 moved here by the user-approved reorder 1557 (no real blockade; the bare `node scripts/board.mjs vdzk-keep …` passes the ownership stand-down): decision-card-guard demands from a non-owner session a vdzk-keep that a wrapped call is refused, a Stop deadlock (findings 16.10.2026 09:02 and 22:14). Lever: in `scripts/decision-card-guard.mjs`, stand down (or carry without a keep demand) when `heldByOtherLiveOwner`.
- 2026-11-19 dashboard-guard demands an Erledigt card for a point archived as moved to the backlog (finding 21:17): reorder 1557 archived 1361 into this file; `--synced` then reported `erledigt-missing` for 1361 and `board.mjs done 1361` refused without a current-work card. Not reproducing on 20.11.2026; no player impact. Duplicate in kind of the 2026-11-17 land-point Erledigt-card entry above.
- 2026-11-19 killing a verify run by its logged pid leaves its dev server running (finding 22:18): TERM to the run pid left `npm run dev`/vite reparented to 1, so the next run measured MACHINE NOT QUIET. Kill the process group or the dev-server pids the receipt names. No player impact.
- 2026-11-20 migrateLegacyGates skips a closed legacy marker standing before an unclosed one (cross-vendor review of 7b8106e, point 1554): a head ending `AWAITING-USER(2026-11-19; choose blue) AWAITING-USER(unclosed USER-ANSWERED(2026-11-21)` peels the answer, then the unclosed prefix no longer matches the tail expression, so the closed marker goes unreported. Hand-broken line with two legacy markers; tooling only, no player impact.
- 2026-11-20 board sectionBounds counts a `</details>` inside an HTML comment (cross-vendor review of 51fd567, point 1559): a `<!-- </details> -->` inside Erledigt would end the counted section early, so applyBacklogSection inserts the Backlog inside the comment, and every other section operation reads the wrong bounds. Pre-existing shared scanner, not reachable from escaped card text; deferred under the infrastructure freeze.

- 2026-11-20 point 309 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Serving-model degradation: repair + tripwire (user 25.07.2026). REPAIR: the
- 2026-11-20 point 333 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Why the docs drift — and a mechanism against it (root-cause analysis
- 2026-11-20 point 448 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): One command that says "ready for a fortnight alone" (30.07.2026; bundle
- 2026-11-20 point 449 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The chaos drill — kills at random moments (user 30.07.2026: "Beachte, dass ein
- 2026-11-20 point 451 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The reply that sent its own flag (user 30.07.2026: "Was ist mit dem Chat los?" —
- 2026-11-20 point 457 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A recorded "do not merge" must not satisfy the gate (retrospective §3.67,
- 2026-11-20 point 463 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Two liveness readings the forced handover proved wrong (30.07.2026, both
- 2026-11-20 point 464 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A red unit layer reached `main` through the pre-push gate (user 30.07.2026:
- 2026-11-20 point 465 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A now-card outlives the session that wrote it (user 30.07.2026, from the board
- 2026-11-20 point 467 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The versioned board refresher reaches no reader (30.07.2026, found by the agent
- 2026-11-20 point 468 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The same blind parse sits in two more readers of the work order (30.07.2026,
- 2026-11-20 point 471 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The work order starves the pool it is supposed to feed (user 30.07.2026, drawn
- 2026-11-20 point 491 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Queue prose written only into the HTML is lost on the next rebuild
- 2026-11-20 point 495 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A versioned git hook without its executable bit is silently inert
- 2026-11-20 point 497 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The German-language rule has no mechanism at all, and the audit
- 2026-11-20 point 504 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Every batch owner is dispossessed at half an hour of age
- 2026-11-20 point 508 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Each now-card is judged by its own number (measured 05.08.2026, bundle
- 2026-11-20 point 511 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The memory index still carries what thirty guards now enforce
- 2026-11-20 point 520 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board demands a time it gives no way to write (found 05.08.2026
- 2026-11-20 point 529 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A Stop hook in the user scope now enforces what a project guard
- 2026-11-20 point 533 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): What brings the container back after a host reboot (found 07.08.2026 while
- 2026-11-20 point 534 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): One project-slug resolver, and a finding recorded from a worktree survives
- 2026-11-20 point 535 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): One definition of what counts as a mechanism, and it reaches the hooks
- 2026-11-20 point 536 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The two wired enforcers no selector reaches get conventional names
- 2026-11-20 point 537 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The untested-guard ratchet is ratcheted, and the real debt named
- 2026-11-20 point 538 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Two memories that describe mechanisms that are gone
- 2026-11-20 point 552 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The CI guard replays a frozen reason and sends the reader at a green run
- 2026-11-20 point 553 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): An explicit context budget per point, and a written handoff when it is spent
- 2026-11-20 point 554 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The chat watcher leaks orphans the supervision cannot see (measured
- 2026-11-20 point 559 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The time-tracking mandate is abolished, its useful half kept (user decision
- 2026-11-20 point 560 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The only active channel for a red branch run is not configured (measured
- 2026-11-20 point 561 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The silenced branch gate has three blind spots (four-eyes review of point 513
- 2026-11-20 point 591 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Does the project still obey its own rules? A full adherence audit (user
- 2026-11-20 point 596 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The tail is visible while it runs (point 572's measure 6). A point's running
- 2026-11-20 point 599 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Measure what the cache and the calendar hide (point 572's measure 9). Two
- 2026-11-20 point 602 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): What else did we build and never use? (user 09.08.2026, on learning that the
- 2026-11-20 point 616 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The idle modes point 612 does not reach (blind-parallel enumeration by both
- 2026-11-20 point 617 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): An owner that works once and then idles still holds the batch for an hour
- 2026-11-20 point 621 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A ceiling raise is no longer a question for the user (user decision
- 2026-11-20 point 625 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The same defect was built twice, in parallel (measured 11.08.2026, 00:12).
- 2026-11-20 point 630 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A shell write into `.claude/` raises a prompt in the user's VS Code window
- 2026-11-20 point 632 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A lesson counts as served the moment its enforcer is named — not when it stands
- 2026-11-20 point 635 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The queue is cut into releases, and the cut is data (user 11.08.2026, sketching
- 2026-11-20 point 636 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A finished block closes and tags itself (user 11.08.2026: "Du sollst diese
- 2026-11-20 point 637 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board becomes a place to decide, not only to read (user 11.08.2026: "Drag &
- 2026-11-20 point 638 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A ticket I open myself gets its urgency decided, not its default (user
- 2026-11-20 point 639 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The assurance regime for the release machinery (user 11.08.2026: "Das Ganze ist
- 2026-11-20 point 643 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A red is released by the wrong proof: the suite passed, not the check (found by
- 2026-11-20 point 646 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The repo doctor is the second door into the same disaster (found 11.08.2026 by the
- 2026-11-20 point 652 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The session may not assert a state it did not measure, and is handed the facts it
- 2026-11-20 point 660 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): One session, two identities: the fence locks out the session that is working
- 2026-11-20 point 664 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The estimate on the board expires unseen, and every card says "stand" twice (user
- 2026-11-20 point 665 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Every board card names its problem before its status — and a mechanism enforces it
- 2026-11-20 point 668 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The landing gate proves the charges only while the point is still open (measured
- 2026-11-20 point 670 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A filtered gate chain destroys the evidence its own suspect record demands (measured
- 2026-11-20 point 677 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A guard run by hand hangs forever on its own stdin (measured 13.08.2026, 19:20). The
- 2026-11-20 point 678 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A lane is routed to when it has nothing left, and what dies there is rescued by hand
- 2026-11-20 point 683 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The seal lets the work order through, because it classifies by target (Sol's
- 2026-11-20 point 696 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A handed-over session kept writing, and the successor was told it was dead (measured
- 2026-11-20 point 704 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board defeats every cache, so a reader who reloads is rate-limited out of it
- 2026-11-20 point 705 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board is republished once per guard correction, instead of once at the end
- 2026-11-20 point 706 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The queue commands lose the card text one way and re-write a blocked one the other
- 2026-11-20 point 708 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Only the landing is one command; the beginning and the turn's end are hand-driven chains
- 2026-11-20 point 710 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The remaining forty-five sequences of the multi-step analysis are worked into the
- 2026-11-20 point 715 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The staged rewiring of the hook paths is finished, and the check accepts the defaulted
- 2026-11-20 point 719 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The Stop chain fires ONCE per headless batch session, so every guard whose
- 2026-11-20 point 722 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The mechanism gate's HISTORICAL backlog on main is worked off with the rebuilt planner.
- 2026-11-20 point 724 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A feature branch fully contained in a SIBLING branch keeps eating a pool slot
- 2026-11-20 point 728 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The chat responder answers while a session owns the batch, and answers one message
- 2026-11-20 point 729 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A truthful "5 skipped" reads as a failed gate (found by the point 727 run,
- 2026-11-20 point 735 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The mechanism gate fires on a TOUCH, where it was built for a CHANGE (user
- 2026-11-20 point 736 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The escalation lane has no way back DOWN, so one point sits on the scarcest model
- 2026-11-20 point 738 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The lease fence does not know the fold command, so a dispossessed session can still
- 2026-11-20 point 739 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Taking the batch is fenced by the HANDOVER mark, so a window can take it with a third
- 2026-11-20 point 741 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A carrier entry carries its writer's situation as though it were the finding's own
- 2026-11-20 point 746 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A point is not begun that cannot finish under the ceiling (19.08.2026, the same
- 2026-11-20 point 747 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The ceiling is recalibrated from a series, and gives ground back only against
- 2026-11-20 point 750 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A session that dies without a boundary leaves no reading, so the overshoot series
- 2026-11-20 point 754 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The rule corpus carries twenty-three measured defects, four of them in code that
- 2026-11-20 point 755 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Three more mandatory Stop guards demand at the exit what the context fence forbids,
- 2026-11-20 point 756 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The context fence reads the BODY of a heredoc as a command and denies the board card
- 2026-11-20 point 759 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The context fence's worktree stand-down never fires, so every delegated agent is
- 2026-11-20 point 760 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The launcher's own CLI can lose its native binary, and the arming probe cannot see it
- 2026-11-20 point 762 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The memory index has no line of headroom, so the next memory blocks the guard
- 2026-11-20 point 763 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Three of the five ruled document cuts are still standing in the documents
- 2026-11-20 point 764 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The chat header's context reading is required by nothing, and six replies proved it
- 2026-11-20 point 765 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A finding whose target point is already archived counts itself as delivered
- 2026-11-20 point 766 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The lesson register cannot be kept for the last two dozen lessons, and the document
- 2026-11-20 point 767 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The five-round escalation covers commissions only, so the batch's own work can never
- 2026-11-20 point 774 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): `bundle-first-guard --status` reports a stand-down that does not apply to the session
- 2026-11-20 point 777 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A decision card published after its answer arrived is never retired (measured
- 2026-11-20 point 778 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Answer the cross-vendor review of the suspended Fable escalation (GPT-5.6 Sol,
- 2026-11-20 point 785 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The chat header's context reading is wrong exactly where it is read most — at the start
- 2026-11-20 point 786 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A tick is not a delivery, and nothing in the work order tells the two apart — so every
- 2026-11-20 point 791 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A user's waiver of the closing has to be typed thirteen times, and once it has to sound
- 2026-11-20 point 797 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The watermark only speaks at the END of the turn, so it warns after the expensive turn
- 2026-11-20 point 798 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The doctor's quarantine says nothing about having swept away a finished finding, and its
- 2026-11-20 point 799 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): `watcherSupervision` can no longer return `stop`, but the launcher still handles it and the
- 2026-11-20 point 802 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The design.md budget still owes the user a yes he withdrew ten days earlier
- 2026-11-20 point 804 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Merge attribution survives only while the merged parent stays in the analysed commit set
- 2026-11-20 point 806 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The repair-loop bound speaks on the ninth commit, one minute after the human already
- 2026-11-20 point 810 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Sixteen candidate defects in the CI guard and the launcher, found by the blind half of
- 2026-11-20 point 814 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The dictated handover card claims nothing is running while a delegated authoring run
- 2026-11-20 point 815 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The standstill classifier scales quadratically with the journal it reads, and the
- 2026-11-20 point 817 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The activity journal's tail read can hand out a sequence number twice, and appends onto
- 2026-11-20 point 818 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The standstill report blanks or mislabels the very time it exists to measure (found
- 2026-11-20 point 819 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The queue's front block predates the ranking gate and was never cleared, so 34 points
- 2026-11-20 point 822 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A now-card names the mechanism instead of the problem, and outlives its own landing
- 2026-11-20 point 823 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The parallel-session detector counts the predecessor that has just handed over, and a
- 2026-11-20 point 825 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The criticality gate demands a receipt that no command writes (measured 21.08.2026,
- 2026-11-20 point 826 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The criticality gate measures coverage against the reviewed sha, never against the
- 2026-11-20 point 830 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The model-policy fingerprint swallows the rest of §6, so seven unrelated rules cannot be
- 2026-11-20 point 831 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The launcher's singleton is the RECORD, so a live daemon the record does not name is
- 2026-11-20 point 832 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The ratchet holds against today's ceiling, not against the one it replaced — and three
- 2026-11-20 point 833 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The timestamp guard's own test loses a minute race under load. MEASURED 22.08.2026:
- 2026-11-20 point 836 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): `author-sol` reports every run as a PROBLEM as soon as the test line says "skipped"
- 2026-11-20 point 837 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The four-eyes gate on `main` has been standing open on a suspended demand, and the debt
- 2026-11-20 point 838 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Point 834's estimate is 1.8x the whole programme it is the front stage of, and the 676
- 2026-11-20 point 839 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The four-eyes gate on main has become unresolvable, and it refuses every turn end
- 2026-11-20 point 841 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The parallel-session detector counts a stood-down chat session as a second batch worker
- 2026-11-20 point 842 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The link witness still has three routes to a clean pass over a real link failure
- 2026-11-20 point 845 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A unit test pins the size of a file that lives outside the repository, so an unrelated
- 2026-11-20 point 849 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The parallel-session alert fires on the retired predecessor that already handed over.
- 2026-11-20 point 850 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The generated command index publishes commands nobody can run, and its own test
- 2026-11-20 point 853 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The guard preflight names a remediation that cannot clear its own block. MEASURED
- 2026-11-20 point 855 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The confirming review of the budget fixes names two test gaps its verdict leaves owed.
- 2026-11-20 point 856 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The review planner reads a reviewer credit as authorship and calls the commit unreviewable.
- 2026-11-20 point 867 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): An exhausted vendor allowance parks its point on a probe, not on the user. Point 861's
- 2026-11-20 point 868 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The Windows launcher can be re-armed without an attended session. Point 861's inventory
- 2026-11-20 point 869 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board command cannot be run from a session that has no `CLAUDE_SESSION_ID`. MEASURED
- 2026-11-20 point 871 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The boundary's dictated handover card claims nothing is running while it transfers a live
- 2026-11-20 point 872 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A merge's conflict resolution is still attributed to the side it merged, not to the model
- 2026-11-20 point 873 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): `guard-preflight` predicts a block where `mechanism-review-guard` rules a review gap, and
- 2026-11-20 point 875 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A corrupt Fable-switch file makes the whole tree uncommittable, and the gate that does
- 2026-11-20 point 876 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Guard-health reads absence and measurement failure as one state, and clears a dead
- 2026-11-20 point 877 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The urgency parser reads negation by proximity and takes a question for a claim.
- 2026-11-20 point 878 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A proven red CI verdict is thrown away by a lock timeout, and the guard's own tests
- 2026-11-20 point 881 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Armed, the context fence would refuse the very commands that end a session — and on a
- 2026-11-20 point 882 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Deleting a governed document disables its budget, and a misspelled ceiling disables half
- 2026-11-20 point 883 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The queue's urgency baseline proves membership and stops there. MEASURED 24.08.2026 by
- 2026-11-20 point 887 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Part of the durable-lane branch can be cleared by no reviewer, so the point cannot land
- 2026-11-20 point 888 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Naming the cross-vendor reviewer in a commit trailer silently removes those files from
- 2026-11-20 point 896 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): `review-sol.mjs` swallows an unknown flag and spends a real cross-vendor pass on it.
- 2026-11-20 point 898 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The pause file and the in-flight declaration stayed per checkout after the lock and the
- 2026-11-20 point 899 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): `board-first-guard` locks a delegated author out of its own worktree. MEASURED
- 2026-11-20 point 900 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The review recorder answers a failed identity check with the advice to do what was
- 2026-11-20 point 904 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Three findings the whole-range review found in the landed attempt lease. MEASURED
- 2026-11-20 point 905 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The Git-only point-file fallback re-lists every merge on main once per review row.
- 2026-11-20 point 908 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The parallel-session detector counts the session's OWN declared authoring
- 2026-11-20 point 910 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A session working in a worktree is blocked by `dashboard-guard` with a repair
- 2026-11-20 point 911 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The escape drill's "launcher's shape" is a comment, not a coupling, and the
- 2026-11-20 point 912 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): An interrupted takeover drill leaves its daemon and its sandbox behind, and the
- 2026-11-20 point 914 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A multi-pass review's diffstat is pass-scoped while its manifest swears it is
- 2026-11-20 point 915 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The review planner names a reviewer the recorder then refuses, so a multi-group pass
- 2026-11-20 point 916 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A tightened ledger row contract was applied to the whole PAST, so 216 recorded reviews
- 2026-11-20 point 919 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A sha whose ref has already moved on is reported as a red CI verdict, and
- 2026-11-20 point 920 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Appending a work-order point is hand work, so it can take a number that is already
- 2026-11-20 point 922 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A worktree working directory makes the four-eyes gate report a missing baseline it
- 2026-11-20 point 924 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The pre-push fast gate calls `test:unit` red where the same command, in the same tree
- 2026-11-20 point 929 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board's core hardens against damaged and hand-edited input — the remainder of the
- 2026-11-20 point 930 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A now-card removed by the projection takes its handwritten text with it — the one
- 2026-11-20 point 931 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A machine ranking that parks a high-criticality point stays invisible to the user
- 2026-11-20 point 933 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A commit subject naming a review pass index goes stale the moment the split is recut
- 2026-11-20 point 934 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The dependency mechanism is built as the smaller core Sol's review prescribes, not as
- 2026-11-20 point 937 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): After a landing the board's closing state is unreachable, and it blocks the branch
- 2026-11-20 point 940 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The derived state card is authenticated by a shape that is not the writer's (cross-vendor
- 2026-11-20 point 942 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The criticality gate's second way out has no command that writes it (measured 26.08.2026
- 2026-11-20 point 950 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A documentation cut and the guard that parses that documentation must land in one commit
- 2026-11-20 point 952 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board-layout suite measures a COPY of the board stylesheet, so the pressure it calls
- 2026-11-20 point 954 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The board header's outer groups still never break, so a phone squeezes the title while
- 2026-11-20 point 956 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A merge-with-fixes verdict leaves its named fix owed, and nothing tracks it (measured
- 2026-11-20 point 959 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A done card reports the last run's start and end, so a point worked over several
- 2026-11-20 point 960 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A filed finding is never checked against the work order, so with 313 open points the
- 2026-11-20 point 961 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The `commit-msg` hook checks two properties of a message and not its SHAPE, so a body
- 2026-11-20 point 962 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The readiness check charges a delegated lane with the main commits its own brief told it
- 2026-11-20 point 964 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The launcher's stalled-writer recovery is unreachable, so only a DECLARED delegate can
- 2026-11-20 point 965 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The closing card the board's own refusal prescribes cannot reach the page. MEASURED
- 2026-11-20 point 970 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Canonical model trailers are not enforced at commit time. MEASURED 27.08.2026, 14:14, in
- 2026-11-20 point 972 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A file cut from the review material reaches no manifest, so the reviewer reports its
- 2026-11-20 point 974 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The criticality gate charges a high-criticality point with every file that landed near
- 2026-11-20 point 975 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A four-eyes debt whose fix comes from the other vendor can be cleared by nobody.
- 2026-11-20 point 976 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A point landed by the command loses every route to its own Erledigt card. MEASURED
- 2026-11-20 point 978 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): `done` accepts an empty card text and publishes the internal focus note instead.
- 2026-11-20 point 980 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The retrospective hands out the same section number to several lessons. MEASURED
- 2026-11-20 point 981 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Fifteen rule-corpus findings of the 28.08.2026 cross-vendor review are recorded and
- 2026-11-20 point 984 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Every landing writes its tick commit with the author model at the wrong vendor address.
- 2026-11-20 point 986 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The criticality gate charges a point for every main commit that landed beside it.
- 2026-11-20 point 987 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A verified Claude review receipt with no text result is blamed on the wrong model.
- 2026-11-20 point 989 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A current-work card's ESTIMATE has no board command, so changing it costs two focus
- 2026-11-20 point 990 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A red charge cannot verify the ROOT its downstream sentence points back to.
- 2026-11-20 point 992 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The compatibility-lane console charge is not scoped to the lane it was measured on.
- 2026-11-20 point 994 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A writer veto with a known expiry does not wake the launcher when it expires, and never
- 2026-11-20 point 995 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Three charge-ledger entries cannot be narrowed to the failure mode their own evidence
- 2026-11-20 point 997 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The queue order for the context work rests on three readings that do not carry it, and
- 2026-11-20 point 998 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The mechanism gate bills a merged contribution PER COMMIT, so a long branch owes
- 2026-11-20 point 999 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The review ledger's physical order does not follow its `at` stamps, so a reader that
- 2026-11-20 point 1000 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Two waved-red cases still construct a console identity the recorder cannot mint, and
- 2026-11-20 point 1001 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The Sol authoring lane judges commits it only MERGED IN as its own lane's work.
- 2026-11-20 point 1004 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Nineteen review rounds settled the bundle reader and left five findings standing,
- 2026-11-20 point 1005 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Bookkeeping without a point has no card, and `board-first-guard` locks the owner out
- 2026-11-20 point 1006 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A later same-vendor clearance over the same files silently displaces the earlier
- 2026-11-20 point 1007 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The durable lane's measured trial is run, and its verdict decides the switch (split
- 2026-11-20 point 1010 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The Ctrl-label fusion check names a point that is closed, so its red has no owner
- 2026-11-20 point 1014 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The Anthropic share of the batch has no lever left except ending the session (user
- 2026-11-20 point 1015 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Half the red-charge table still names a check by its prefix and excuses whatever
- 2026-11-20 point 1017 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A charge is scoped to the lane it was first measured on, so the same red needs a
- 2026-11-20 point 1020 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The handover card is judged for length only after the fence has forbidden changing
- 2026-11-20 point 1021 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A stale chat timestamp still costs the user a second message — nine guard blocks in one
- 2026-11-20 point 1022 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The brevity guard raises its own ceiling to admit the document it is measuring
- 2026-11-20 point 1023 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A refusal that reprints its whole inventory bills the blocked session for the size of
- 2026-11-20 point 1024 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The handover card claims a standstill while transferable work is still building
- 2026-11-20 point 1025 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A delegate the boundary named only in prose vetoes its own successor, and the batch
- 2026-11-20 point 1027 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A launcher that needed two seconds to write its record is disowned forever, and every
- 2026-11-20 point 1028 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): An examination recorded at the old round-4 boundary suppresses the round-9 examination
- 2026-11-20 point 1029 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The bundle table's shared-file exclusions are one-sided, so the half that reads the
- 2026-11-20 point 1030 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A refusal is consumed as coverage: a recorded `do-not-merge` CLEARS the very file it
- 2026-11-20 point 1032 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A blocking Stop guard can refuse the same finding forever, and every refusal spends a
- 2026-11-20 point 1035 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The charge ledger landed with six named findings against it, and two of them widen
- 2026-11-20 point 1042 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The context handover cannot be recorded while another session holds a now-card.
- 2026-11-20 point 1048 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The batch crawled through the night while every safeguard reported health:
- 2026-11-20 point 1049 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A user front-order and the communication-first rule both failed to order the
- 2026-11-20 point 1054 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A content guard demands a write from a session that no guard lets write
- 2026-11-20 point 1055 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A killed board writer keeps the board's edit lock, and the next three board
- 2026-11-20 point 1059 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Every context boundary kills the interactive session with exit code 143 and Re-checked by 1560 on 20.11.2026: not reproduced (no exit 143 in the launcher log; docs/1560-reorder-dispositions.md).
- 2026-11-20 point 1060 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Seven findings of 05.09.2026 that the carrier held while the batch stood still.
- 2026-11-20 point 1071 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The prepared container-restart path is deployed on the host and proven without an
- 2026-11-20 point 1084 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The planning price that was only ever meant to size a wait also
- 2026-11-20 point 1095 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The guide's ceiling equals its size, so the review that demands a new lesson
- 2026-11-20 point 1096 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The landing's cleanup keeps every branch alive while any detached worktree
- 2026-11-20 point 1097 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A pause the session wrote itself holds the batch forever and is booked as user
- 2026-11-20 point 1098 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Half the memory rules are stated but never loaded (measured 11.09.2026).
- 2026-11-20 point 1099 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The wait calls a healthy picture run hung after a quarter of its normal length
- 2026-11-20 point 1100 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A verification for a just-landed point can publish no board at all (measured
- 2026-11-20 point 1122 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A third session-death class is undocumented, so every recurrence is re-derived from
- 2026-11-20 point 1153 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A landed point's board bookkeeping has a door that locks behind it, and the
- 2026-11-20 point 1179 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A session that is waiting cannot declare its wait while it does closing work, and
- 2026-11-20 point 1188 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A daemon checkpoint acknowledges one SHA while another is what actually landed, and
- 2026-11-20 point 1189 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The parallel alert re-raises itself from a stale reading and blocks the session
- 2026-11-20 point 1214 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Apply the rule-review findings of 25.09.2026 (deletions and contradiction fixes).
- 2026-11-20 point 1226 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Worktree cleanup refuses a locked registered worktree without an expectation.
- 2026-11-20 point 1231 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Cloud authoring may run during a local regression once the cloud offload switch is ON and proven
- 2026-11-20 point 1235 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Stop guards trap a releasing session while the free lock is reserved for a claimant
- 2026-11-20 point 1261 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Let the answering window remove an answered board card; drop point 1240
- 2026-11-20 point 1289 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Stop guards keep binding a session whose lock was released to a reserved claimant Re-checked by 1560 on 20.11.2026: not reproduced since 17.11.2026 (docs/1560-reorder-dispositions.md).
- 2026-11-20 point 1291 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): retro-currency-guard deadlocks a session after a committed context boundary
- 2026-11-20 point 1304 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A request whose open questions read "none" is queued, not turned into a decision card
- 2026-11-20 point 1328 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): A chat-answer session recorded as batch-lock holder cannot end Re-checked by 1560 on 20.11.2026: not reproduced (docs/1560-reorder-dispositions.md).
- 2026-11-20 point 1369 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Astra routing sends a point the share switch then refuses to commission
- 2026-11-20 point 1373 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): The approval guard refuses ordinary commands that merely contain quotes or operators
- 2026-11-20 point 1436 moved here by 1558 (1463 plan, deferred under the freeze; spec verbatim in docs/tasks-archive.md): Evidence that a cloud-authored point landed under the cloud gate flow
- 2026-11-20 beginner guide lacks the bulk-disposition pitfall (finding 04:40, drained during point 1558): 1558 took four cross-vendor rounds plus three confirming passes, each picking new rows of a 261-row group rationale. Add a pitfall and prompt to `docs/analysis_de/vibe-coding-anleitung.md`: fix a group rationale's claim before the first review and evidence each row that does more than park losslessly. No player impact.
- 2026-11-20 guard baselines after the 1558 bulk closure (finding 06:17, drained 20.11. 09:33): dashboard-guard stale list and dashboard-integrity snapshots still name bulk-closed points; one-time baseline advance, no new mechanism. Non-blocking this session (no refusal measured). 1559 already landed.
- 2026-11-20 benchmark short mode measures half-built scenes on WebGL 2 (finding 10:28, drained during point 1561): baseline rows after the short warm-up drew 3019 settlement / 450210 desert triangles against 76k-153k / 740034 for later configs; WebGPU steady. Full F8 run (80 settle frames) unmeasured. Lever: settle until the draw count stabilises, or assert per-row geometry. Non-blocking until a full-mode run shows it.
- 2026-11-20 benchmark.ts: the benchReadinessPush JSDoc sits above benchFrameReady since 8488996 (cross-review nit, point 1561); move it back. Comment only.
- 2026-11-21 cloud-author wait evidence (finding 05:03, drained 21.11. 06:20): `batch-in-flight --waiting-on` accepts only pid/branch/worktree/log, and a cloud author has none of them alive locally (batch-in-flight-core.mjs:589-598); ci-status-guard reads only the local push reflog, so a cloud branch's CI is unseen. Not a blockade: measured 21.11. 06:06, a local push watcher (`git ls-remote` loop with its own log, declared by `--pid`/`--log`) is accepted evidence. Main's CI after landing is still seen. Related: 1436 (deferred under the freeze).
- 2026-11-21 rule-review drift list (finding 05:03, review of 21.11. 05:03): timestamp hook says 'compares exactly' and omits the Kontext suffix the guard demands (berlin-timestamp.cjs:26-33 vs timestamp-guard-core.mjs:240-249); user-scope check-reply-timestamp.cjs duplicates timestamp-guard; repo vs installed hook copies differ; batch-resume-hook.mjs:264 'worktree-isolated agents' vs :331 cloud-only delegation; batch-progress-guard dead block-slots-free branch (needsReason hard-coded false) and stray 'check TASKS.md formatting' text at :900; CLAUDE.md §6 lanes sentence vs author-routing-core.mjs:526-541; '122k' fence number vs CONTEXT_TRIGGER/150k ceiling; ci-status-guard 'every pushed ref' overstated; retro-core.mjs:505 offers 'build a new guard' against the infra freeze; MEMORY.md links 47 of 114 memories; sol-authors-by-default.md ended but kept; effort memory filename says high. Protected paths: attended-only edits; input for 1463.
- 2026-11-21 suite runs die with their launching session (finding 17:04, drained 21.11. 17:07): polish-settlement+polish-villagers on feat/1447 crashed twice (12:37, 15:23 runs) with crashSource uncaught-exception at the exact minute the launching session ended at its context watermark; run-all printed no FAIL line (spawnSync parent gone, child on a closed pipe). Not a blockade: `setsid nohup npm test -- … & disown` survives the handover (measured 17:04). Lever: have run-logged detach itself. Related: 1463 (infra freeze).
- 2026-11-21 village-loom river check red on main (finding 22:23, drained 22:50): 'the river is in the captured frame, read at the projected water points' FAILS on main e45b6baa7 and feat/1447 (WebGPU --section=village-loom) with all 9 projected points inFrame — water not drawn at the loom shot, or a stale colour reading. Pre-existing, not 1447. Lever: one frame look at the loom shot decides player-visible (then a point) vs. test reading.
- 2026-11-21 village-walk low-preset kneeling checks measure nothing (finding 22:33, drained 22:50): both 'low preset: … kneeling primitive …' checks FAIL on main e45b6baa7 and feat/1447 with kneeling 0, legs/hands seen 0 — no kneeling primitive exists at the sample, so the check is vacuous-red. Test-side; lever: pick a scene with a kneeling worker or drop the check.
- 2026-11-21 head carrier carries[k]/group(k) mismatch, intermittent (finding 22:37, drained 22:50): red 1 of 3 feat/1447 e79992b5f village-walk runs (k1 carries without load, k4 load without flag), green in the other two. Read race between two evaluates or a pooled slot remap; unmeasured on main. Non-blocking until it reproduces.
- 2026-11-22 batch-boundary names a deferred point as next (finding 02:40, drained 02:45): `batch-boundary --prepare 1447` card text names 1543 as the next open point, but 1543 awaits user confirmation (defer-for-user) and the SessionStart hook skips it, so the board names a point the successor will not start. Cosmetic board text; lever: skip defer-for-user points in the boundary's next-point lookup. Related: 1463 (infra freeze).
- 2026-11-23 queue-rank --seed misreports a held split (cross review of the split-boundary fix, 01:02): `seedRecord` calls `appendGateState(list, record)` without bodies or release point, so with a settled baseline and a held tail split it refuses with 'Every appended point has been decided' while the Stop guard holds the split. The refusal itself still prevents reseeding; message only. Lever: pass bodies and release point there too. Related: 1463 (infra freeze).
- 2026-11-23 batch-launcher-daemon unit case times out under load (finding 01:58, drained during point 1169): runDaemon 'two dead ticks send one alert…' hit the 30000 ms test timeout in the main pre-push gate at 02:57 on 23.11.2026 (be47d13, docs-only change), green in the two unit runs before it and in the 1169 full unit run at 05:16 (fbc3ccf). Load-dependent test timeout, no player impact. Lever: fake timers or a larger per-case timeout. Related: 1463 (infra freeze).
- 2026-11-23 guard-hooks lesson-ledger cases depend on filtered-out setup (finding 05:18, drained during point 1169): `npx vitest run scripts/guard-hooks.test.mjs -t 'lesson ledger'` fails 'BLOCKS on a brand-new subsection…' and 'BLOCKS a decision that claims an enforcer nobody built' (reproduced 23.11.2026 06:50 on 98b5d0a), while the full file (38/38) and the full unit gate are green. The cases lean on state set up by a sibling describe that -t skips. No player impact, no gate red. Lever: move that setup into the ledger's own beforeEach. Related: 1463 (infra freeze).
- 2026-11-23 board now-card ETA far beyond its estimate (finding 13:23, drained 15:50): `.claude/board-card-times.json` points.1169.eta = 2026-12-08T23:01:25Z rendered '19.11. 09:00 – 09.12. ~00:01 · 10 Sitzungen' against a ~3 h queue estimate; neither documented ETA path yields it. Operator-only, misleading board text; fix proposals await the user's OK. Related: 1463 (infra freeze).
- 2026-11-23 land-point killed mid-push by the 10-min foreground limit (finding 14:35, drained 15:50): land-point 1169 run in the foreground was moved to background and SIGTERM-killed at the push step; main stood merged and ticked but unpushed, and land-point refused to resume ('point not in TASKS.md'). Workaround: start land-point with run_in_background and a long timeout. Lever: let land-point resume after its tick. Related: 1463 (infra freeze).
- 2026-11-24 render-verify-guard counts a --section ladder run as the last run of its backend (finding 01:20): after point 1309's burning-grass section runs (enrichments --section, both backends, green) the guard books them as unaccounted reds and reports the earlier polish-villagers change as unverified on both backends. A ladder rung for one point should not displace the covering run of an earlier landed change. Operator-only, no false approval. Related: 1463 (infra freeze).
- 2026-11-24 land-point settles the now-card away before the Erledigt card exists (finding 03:22, drained 03:25): landing 1395 removed the current-work card in its board step, then 'synced' refused [erledigt-missing]; board.mjs done/now/promote all refuse a ticked point without a card, so no documented command can write the Erledigt card. Closed by dashboard-guard --waive-audit. Recurred 25.11.2026 at landing 1423, closed the same way. Not a player impact; infra freeze — collect only.
- 2026-11-24 full polish-villagers run exceeds the 45-minute suite wall timeout (finding 07:34, drained 08:36): KILLED after 45 min twice, at 03:31 on feat/1579 375a3a368 and at 06:48 on main f73671781 (WebGPU), each with 77 frames written and an empty .progress file, so the log names no hanging section; --section=villager-gestures stays green in ~1.5 min. render-verify-guard therefore never gets a covering run after a villager render change. The same session also saw land-point killed mid-push again (see 2026-11-23 entry). No player impact. Lever: measure the full runtime and split the suite or raise its timeout, or find the section that hangs. Related: 1463 (infra freeze).
- 2026-11-24 steady villager walk exceeds the 1.48 m/s clip knee bound (finding 15:32, drained 16:44): the author of 1582 measured that the plain walk clip's own per-frame knee range grows at slower steady speeds (0.326 rad at 0.6 m/s, 0.232 at 1.0, 0.219 at 1.2), so walkers at 1.05-1.2 m/s exceed the 1.48 m/s bound while walking steadily, independent of the start. The clip itself produces it; no visible defect named, so collect only. Lever if it shows: bound per speed, or a slower clip variant. Related: 1582.
- 2026-11-25 ci-status-guard keeps a concluded green run pending (finding 13:01, drained 25.11. 14:41): `gh run view 45617298113` and `gh run list -b main` reported completed/success for 8fec743, yet the guard re-asked at 14:01 and still cached the state as pending ('still running'), holding the Stop until its 30-min fail-open. No player impact, no false approval, fails open; infrastructure freeze.
- 2026-11-25 ci-status-guard judges main by a feature-branch run of the same sha (finding 16:30, drained 16:33): origin/main 59ee3df had green CI run 45640589238 (push to main), but the guard reported run 45640766946 — the first push of feat/1425 at the same sha, cancelled by that branch's next push (cancel-in-progress) — as RED for main; a re-run is cancelled again by the next branch push. Lever: filter runs by headBranch. No player impact, no false approval; infrastructure freeze — collect only.
- 2026-11-25 held ball and tip drift in turns (finding 23:04, drained 23:06): the round-5 author of 1591 (7f5fd0a) measured a villager foot's held ball and tip drifting up to 3.6 cm per unit of leg in turns, identical with the heel brake off, so it predates 1591; the 1591 slide check covers the heel only. Measured in Vitest only, no visible defect named yet, so collect only. Lever if it shows: extend the held-contact slide check to ball and tip in the curve cases. Related: 1592 (held foot flung up in sharp curves).
- 2026-11-25 author-delegate routes by the worktree's stale review ledger (finding 23:40, drained 23:43): from the main tree `author-delegate --routing --point 1591` says scarce (10 unsuccessful rounds); inside the point's worktree it reads the branch copy of `.claude/mechanism-reviews.jsonl`, finds no rounds and routes to main. Commissioned with --anyway on the main-tree verdict. No player impact, no false approval; infrastructure freeze — collect only.
- 2026-11-25 scarce lane out of usage credits (finding 23:41, drained 23:43): `author-delegate --lane scarce --point 1591` exited 1 with "Fable 5.2 requires usage credits" although `lane-switch --status` let the lane author; round 6 went to the main chain under the unreachable-lane rule. No player impact; collect only.
- 2026-12-01 cross-review reads a clear VERDICT line as no parseable verdict (finding 00:50, drained 00:55): point 1602 round 1 (receipt 7da1af60efcf9b08), the reviewer printed 'VERDICT: merge-with-fixes', yet cross-review.mjs reported FALLBACK 'no parseable verdict', likely triggered by the evidence phrase 'No material was marked truncated'. Rounds 2-3 parsed fine. No player impact, no false approval; infrastructure freeze — collect unless it recurs.
- 2026-12-01 land-point clears the now-card before the Erledigt card exists, again (finding 17:59, drained 18:02): landing 1605 ran merge..cleanup OK, then synced FAIL (erledigt-missing); board.mjs done/now/queue all refuse a point that is nowhere on the board, so the Erledigt card was hand-edited into .batch-dashboard.html. Same pattern as the 24.11.2026 finding for 1395. Also: a background landing with the default 10-min tool budget was SIGTERMed mid-gate (merge committed locally, nothing pushed; the re-run resumed cleanly). No player impact, no false approval; infrastructure freeze — collect only.

- Minor notes from the 1427 confirming review (01.12.2026): `childSeparation.ts` leaves surplus bodies active when bodies outnumber children; a partial pass-0 success in `pushBody` can mask wedge accounting; one stale doc comment. Non-blocking.
- 2026-12-02 unit timeout on a CI shard in `villagerFigureBody.test.ts:647` (finding 00:33, drained 01:37): CI run 46775248241 for feat/1427 (sha 780d38d) set `ci/gate` to failure via `shard-2/unit` after "no code-built layer reaches the glTF body" exceeded its 20 s timeout. The test takes 6.7 s locally and the diff does not touch `src/render`; the failed jobs were re-run. The first filing blamed a stale guard cache, which was wrong: the guard read the red gate status correctly. No player impact; collect unless it recurs.
- 2026-12-02 Maasai village-children picture framed behind the boulder ring (finding 10:12, drained 12:38): the refreshed WebGPU `verification/690-maasai-village-children.png` (17e839779) puts the camera behind the kraal's boulder ring, so foreground boulders hide the children's legs; the subject is still contained. Camera pick in the polish-children 690 capture could frame it cleaner. No player impact; collect only.
- 2026-12-04 resident settlement re-entry: no test pins the second visit's child count (finding 01:34, drained 01:34): cross review of 1621 (receipt 3b311ec15320f8ae) — `useVisitPresence.test` pins the season change on one mounted hook, the browser seasonal check reads walkers only. A leave/re-entry of the resident Maasai scene asserting walker and child counts on the second visit would pin it. `kidCount` is computed per render from the visit-scoped presence, so no player impact; collect only.
- 2026-12-04 main-push unit gate red once, green on rerun (finding 01:49, drained 02:52): the pre-push `test:unit` for TASKS-only commit 2759c32f9 failed; output was cut by `tail`, so the failing test is unknown. A standalone rerun and the second push both passed (20082 tests). Likely a load-dependent timeout; keep the full log on the next red push. No player impact; collect unless it recurs.
- 2026-12-04 land-point: a failed recordStage('merge') relabels a real merge as FAILED (finding 08:02, drained 08:03): pre-existing, from the main-lane review of the 1616 fix round — if the batch journal refuses the merge stage, the merge stays on local main unjournaled, the final catch reports merge FAILED, and the printed repair re-enters the non-resume path at the merge commit. Nothing lost or pushed; the report misleads. No player impact, so backlog.
- 2026-12-04 board cannot write the Erledigt card after land-point removed the now-card (finding 09:12, drained 10:20): landing 1617 — land-point's synced and closing steps failed; afterwards `board.mjs done 1617` and `now 1617` both refused (no current-work/queue card), so `dashboard-guard --synced` stayed refused (erledigt-missing) and needed `--waive-audit`. Worked around; no player impact; infrastructure freeze, so collect unless it blocks a landing again.
- 2026-12-04 further Stop-hook simplification candidates (from the Stop-hook switch-off, measured over 14 days / 271 transcripts; blocks, 2nd+ rounds in one turn, max rounds per turn): ci-status-guard 320/202/7 and render-verify-guard 260/171/12 stay because they prevent a false approval; dashboard-guard 308/167/12 (mostly "BATCH DASHBOARD OUT OF DATE: HEAD moved" after every commit — a candidate to merge into dashboard-sync's turn-end auto-publish), batch-progress-guard 212/127/38 (batch driver; the 38-round turns were watermark/parallel-session loops), findings-guard 106/44/6, queue-order-guard 43/17/12 and timestamp-guard 180/22/3 (mostly single rounds, a user rule). No further switch-off without a new user decision.
- 2026-12-07 rule-inventory audit, 12 items on hooks, MEMORY and CLAUDE.md (finding 14:29, drained 14:57): cross-lane audit (GPT-6.2 Sol). A1/A2 dashboard-reminder-hook demands the board without a confirmed owner or with an empty session id; A3 commissioning text also during pause/stand-down; A4 defect-order text duplicates §6; A5 batch-resume calls the doctor twice; A6 a silent catch swallows orientation; A7 MEMORY "cloud AUS seit 23.11." reads as permanent; A8 board cannot write the Erledigt card after land-point (recurred at 1492, card written by hand — see the 04.12 entry; still worked around); A9 §6 strict cross-vendor vs same-model fallback wording; A10 §7.2 BOARD duty lacks the owner condition; A11 §7.2 LARGE-WebGL exception vs §5; A12 §9 "during the run" means closing. Also: land-point left main 12 commits unpushed once (measured pushed again 07.12. 14:44, doctor divergence +0/-0). Hook/CLAUDE.md/settings edits are protected paths (attended only) and fall under the infrastructure freeze; no player impact, so collect.
- 2026-12-07 merged 1492 left uncommitted WebGL2 village frames in its worktree (finding 16:17, drained 16:20): 7 modified + 1 new `verification/*-webgl2.png` (1295/1301/1432 village frames, `1492-village-kneel-low-bundle-webgl2.png` never committed). Backed up to `local/1492-leftover-webgl2-frames/` before the worktree cleanup. The next both-backend LARGE of the bundle regenerates and commits them; no player impact, so collect.

## Stop-hook rejection loops (point 1643, 08.12.2026)

Measured from session transcripts since the 04.12.2026 switch-off (46 sessions,
496 turn-end rejections): CI wait 107, board HEAD freshness 75, reply header 71,
findings carrier 27, point boundary 24, focus reconcile 23, render verification
22+6, unexplained red 18, batch progress 15, context hand-over 13.

Switched off (user approval 07.12.2026):
- **Board HEAD freshness** (`dashboard-guard` invariant 2). Why: a moved HEAD
  forced a four-section re-review after every commit; the content invariants
  (stale queue, done-claims, now-card sync, publish parity) still judge the
  board. Accepted risk (cross-vendor review 08.12.2026): after a new commit
  the now-card may still say "CI grün" for the previous SHA until the next
  republish. Board prose gates nothing; CI per pushed SHA is measured by
  `ci-status-guard`, and a prose check would be a new guard (freeze). Veto
  effect: restore invariant 2 in `dashboard-guard-core.mjs`.

Shortened, not switched off: the reply-header rejection is one line.
Not switched off: the CI wait poll (`ci-status-guard`, Stop hook) stays as on
main; its release was cut off this point on 08.12.2026 after three
cross-vendor rounds each found a new bypass, and is point 1645.
Kept as false-approval guards: render verification, unexplained red, done-claims.
Remaining offenders (findings carrier, focus reconcile) are backlog candidates.

- CI Stop release (08.12.2026, cross review of the wait release): the wiring
  test of `ci-status-guard.mjs` pins source text; a behavioural Stop-hook test
  (held pure wait, actionable red, wait turning terminal during the probe)
  would need an injectable state and fetch seam. Non-blocking; no false
  approval found. `classifyRuns` also undercounts `pendingCount` after branch
  scoping; the release is covered by `soleRun`, the count itself is cosmetic.
- San shelter labels (08.12.2026, picture check of the San grass-shelter camp):
  the San trade and chief spots are now open grass shelters but keep the
  labels "Market Hut" and "Chief's Hut". Naming only; the San had no chiefs in
  the Zulu sense, so a people-specific label wants a design decision first.
- Journal dates vs status bar (08.12.2026, polish-settlement WebGPU frames
  348-san-flame-on-hearth-rain and 135-fire-cook-shelter-rain on main
  0312773): the status bar reads 15.01.1890 while the San and Bemba diary
  entries are dated July 15, 1890 and the Tuareg entry January 15, 1890.
  Likely test staging (the season sections set the date); becomes a point
  only if a player can reach it.
- Kraal fence seams show legs (08.12.2026, 359-zulu-kraal and
  359-maasai-kraal frames, both backends, feat/1526 eb26df6 and main before
  it): a pale cattle leg shows as a thin vertical stripe through the gap
  between two fence panels. Pre-existing; cosmetic at kraal distance.
- Context-incident trend undercounts ceiling overshoots (09.12.2026, point 932):
  `context-incidents.mjs --trend` showed 0 overshoots for 02.-09.12. while the
  fence observe record shows 9 sessions at/over 150k in the same window. Known
  blind spot (no boundary, no record); the observe record is the better series.
- `collision --section=list` crashes instead of listing (09.12.2026, findings
  carrier): the section listing of the collision suite throws rather than
  printing the available slugs. Tooling only, no player impact; a plain
  `--section=<slug>` still works.
- Low diagnosis review residuals (10.12.2026, point 1632 review round 3,
  passes 1-6): (a) hide/flat/reduced-lighting probes traverse the scene in
  the timed render-submit every frame, the baseline does not, so their CPU
  savings read slightly low (`diagnosisRender.ts` render()); (b) Use/Guess/U
  keys and touch-look are not gated while the Low pipeline warmup runs;
  (c) Low building batches are frozen copies and release sets every piece
  visible again (`buildingBatches.ts`), safe only while settlement buildings
  stay static; (d) the warmup's offscreen list is taken once, so meshes that
  stream in later still compile on first view (`lowPipelineWarmup.ts`);
  (e) a drive probe that streams in a new pipeline errors without reload
  (`benchmarkRun.ts` sampling check), untested; (f) `quality.test.ts` does
  not pin `batchSettlementBuildings`/`pipelineWarmup*` for medium/high.
  None makes a false approval or a player-visible defect; re-check (d) if
  the user's Gen-8 rerun still shows multi-second gaps.
- Board has no command to card an already-landed point (10.12.2026, findings
  carrier, two duplicate entries): after a context handover 1657 was ticked
  with no board card; `board.mjs done/now/queue` refuse a point that is
  nowhere on the board, so `attest` stayed red (erledigt-missing) until the
  card was inserted by hand in the Erledigt format. Infrastructure freeze: no
  new mechanism unless it recurs.

- Pre-push unit gate names no failing test and keeps no log (10.12.2026): a red unit step costs a second full run (~12 min) to find the cause. Print the FAIL lines or keep the log.
- F8 settlement probes rebuild 68 pipelines after each scene reset
  (14.12.2026, measured on the 1661 short reports): every Cairo diagnosis
  configuration now remounts the place, 12.1-14.9 s readiness per probe on
  both backends (savanna 1.7-2.9 s). Simplification candidate: keep compiled
  pipelines across the benchmark remount while still resetting scene state.
  Re-open only if a full preset diagnosis becomes impractically long.
- board-publish refuses while the owner focus or an in-flight wait names a
  just-ticked point (16.12.2026, 1243 landing): `focus.mjs set <N>` and
  `batch-in-flight --waiting-on … --point <N>` both make the now-section
  unresolvable ("names point N, which is not open"), and a wait without
  `--point` is refused when the focus is `-`. Workaround: `focus.mjs set -`,
  publish the `board.mjs closing` card, then declare the wait (board stays
  stale). Infrastructure freeze: re-open only if it recurs.

- **Aswan low-water and flood frames look alike from above** (17.12.2026, review of the shutter point): `117-nile-low-april` and `118-nile-flood-october` show the same river width on both backends; the flood rise is asserted only numerically (`oct.y - apr.y > 0.3`). Also: the canvas-dominance gate counts exact RGB, and the Cairo start-up wash measured only 63 % one colour, so a dithered haze passes it (the triangle floor catches it today).
