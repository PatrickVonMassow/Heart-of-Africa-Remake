# Batch-owner runbook

This is operating policy for the session that owns and dispatches the batch.
SessionStart points a proven owner to the sections for its next action.
Delegated authors and stand-down sessions must not act on owner policy.

## Dispatch and landing

- Start with `git status` and the checked-out branch. Resume work already
  underway and avoid double-starting regressions. Use `git worktree list` for
  the checkout inventory and the relevant command’s `--help` for syntax.
- Delegate implementation and infrastructure, guard, documentation, and
  dashboard work to at most three concurrent worktree-isolated authors on
  non-overlapping files. Throttle down if reports threaten context. Run
  tightly coupled same-file points sequentially on one branch.
  `commission-guard` enforces the cap. A free slot owes no explanation.
  Follow [Throughput with cloud authoring](#throughput-with-cloud-authoring)
  to decide how many slots to fill. The owner retains picture judgment,
  serial landing and deploy, and board publication.
- Generate an author's spec with `node scripts/point-brief.mjs <N>`; named
  sections may be read on demand, an ambiguous or insufficient brief is
  escalated, and a brief from an older revision is regenerated.
- A delegation that only locates or summarizes (where is X, which files touch
  Y, collect status or log facts) uses `subagent_type: "Explore"`; authoring,
  review, suites, and anything that writes, commits, or verifies keep their
  current agent types, and the model policy is unchanged.
- A cloud authoring delegate (cloud switch ON) runs build, lint, and Vitest
  on its branch and hands over the pushed sha, the three gate results, and
  open issues. Local acceptance of that branch then runs only what needs the
  quiet machine: the covering browser tier suites (`scripts/verify/tiers.mjs`),
  the picture check (both backends when `isBackendSensitivePath` applies),
  review, and landing; the local tier run stays mandatory and cloud green is
  never browser-suite evidence. A cloud unit result that a later local run
  contradicts is filed as a finding.
- Land with `node scripts/land-point.mjs <N> --model <m>`. It drives the no-ff
  merge, fast gate, work-order tick/archive commit, push, board publish, and
  worktree cleanup, stopping on the first failed step. The post-merge gate is
  mandatory even after a clean merge.
- Schedule a heavy run onto a quiet machine. A whole `polish` pass and a full
  LARGE are 55 and 119 measured minutes (`docs/picture-check-cost.md` §7); a
  CPU gate beside a suite slowed it by 12 % and a second suite by 1.5–3.5 %
  (`docs/1452-step5-measurement.md`). This is scheduling, not construction: no guard enforces it, and `--plan` printing the
  observed band is the whole of its machinery.
- Await a background build log with `node scripts/verify/run-wait.mjs
  --await-log <log>` (as a background call), never an `until grep` loop. A
  STALLED or TIMEOUT result is diagnosed and reported, not re-awaited blindly.
- User-facing aesthetic judgment is against deployed `main`. A test-green,
  independently picture-checked improvement lands before asking whether it is
  aesthetically good enough. Use a branch preview only when the user's eyes are
  required to establish that the change is safe to land.

## Throughput with cloud authoring

For the live venue, launch and monitoring commands, run
`node scripts/cloud-switch.mjs --venue`. For cloud Claude-lane authoring, include
cleanup and union chunks and use the cloud launch in that output. Agent
`isolation: "remote"` ran in a local worktree in the 24.10.2026 check.

Plan of point 1444 (six eyes: blind halves main chain / cross lane, merge scarce
lane, break check cross lane; record `docs/four-eyes/1444-*`). Practice only — no guard
enforces it; it replaces the user order of 23.10.2026 it refines.

**Baseline.** 25 distinct points landed between the 1409 merge (21.10.2026 19:02Z)
and the 1297 merge (25.10.2026 22:05Z): 99.0 h, **3.96 h per landed point**, 3.42 h
without the 13.6 h host-down stretch of 24./25.10. Losses parallelism does not cure:
host down 13.6 h, suite repeats about 8 h, hung WebGPU runs about 4 h. Only one cloud
author ever ran (1440: submission to merge 1.3 h).

**After 1443 alone.** 1443 drained the pool (1414, 1432, 1333, 1297 merged 25.10.2026
11:53Z–22:05Z; closed 22:27Z). From the first free slot (1333 merge, 21:10Z) to
26.10.2026 00:30 local, no cloud author was commissioned and no batch-daemon ran: the
old mode has no step that commissions while a point is accepted, so a free pool does
not by itself overlap anything. The goal is therefore not met by 1443 alone, and a
further old-mode cycle is not run first — it would spend at least 48 h to measure a
mode with no overlap step. The measured cycle
below compares the new mode against the pre-1443 3.42 h.

**Bounds** (provisional; changed only by the measured cycle below):

- Cloud authors submitted or running: at most **1**, counted from submission — a
  cloud session has no branch until it pushes, so `commission-guard` cannot see it;
  `batch-in-flight --status` (its declaration) is what is checked. Reason: 1 is the
  smallest bound that overlaps authoring with acceptance at all; it carries no
  capacity claim, and every branch that waited over a day needed post-sync rework.
  A higher bound needs a measured cycle showing both acceptance standing idle for
  want of a ready successor and no finished branch waiting over a day; it then
  changes this number and the switch-over condition together.
- Finished branches waiting for acceptance: at most **1**. `POOL_CAP` 3 stays the
  branch ceiling, never a target; a free slot owes no explanation (the point-427
  `--slots-free` demand is switched off).
- Local heavy jobs: **1**. While a browser suite, unit gate or picture check runs,
  start no other local agent, browser or Vitest run (a running local author is
  checkpointed first); cloud authoring continues. Measured 27.10.2026 on a
  known-green section against its quiet median of 13m 27s
  (`docs/1452-step5-measurement.md`):
  - M1 ACCEPTED: one cross-vendor review may run beside one browser suite —
    loaded 13m 10s–13m 19s, 0 added reds in 3 runs, peak memory 64.8 % against
    the 85 % budget. It covers only the owner session's remote review call; a
    review that spawns a local model, subagent, browser or Vitest run is a heavy job.
  - M2 REJECTED: no build/lint/unit gate beside a browser suite — 15m 01s and
    15m 07s (+12 %), and the unit layer itself 564 s against 517 s quiet.
  - M3 REJECTED: one browser suite at a time — 4 of 4 overlapped runs slower
    (+1.5 to +3.5 %), 0 reds, peaks 73–75 %. Point 1455 traded that slowdown
    for wall clock and tested it (`docs/1455-step4-log.md`): FAILED at its first
    pair — adult-errands WebGL 2 ‖ villager-dress WebGPU reached 85.5 %. The
    bound stays at 1.
- `POOL_CAP` and `DAEMON_POOL_CAP` stay at 3: no measurement supports a change.
- The cloud switch follows only a user order, independent of the free credits
  and their expiry (user 29.10.2026); OFF since the user order of 23.11.2026
  (`node scripts/cloud-switch.mjs --status`).
- `batch-daemon` stays off while these bounds hold: its refill fills to
  `DAEMON_POOL_CAP` 3 and has no lower setting on its command line (measured
  26.10.2026). Starting it first needs that cap set to the bound.

**Switch-over.** From the first point after 1444: when a local acceptance window
opens, `batch-in-flight --status` shows fewer submitted or running cloud authors than
the bound and no finished branch waits, commission the next ready, file-disjoint queue point through
`author-delegate`/cloud-switch, declare it, and continue the acceptance. The
existing `independentOpenPoints` decides disjointness; the successor is adopted at
the boundary as today. A commission counts only on a `commission-guard --status`
verdict without an unread notice: an allow printed beside one establishes nothing. Picture-fix loops stay local (`author-routing-core`).

**Acceptance discipline (kept).** Gate a branch only after its author declares it
final, on its exact pushed SHA; rerun only the checks a later commit invalidates.
Spend suite waits on lightweight work: the owner's cross-vendor review of the next
finished branch's final SHA (M1) or preparing the next acceptance. Before the author
declares a branch final and before the expensive gates start, sync `main` into it and
fold in the known fixes. Send a fix to ONE destination (the cloud session or one local
agent) with every known finding in that request, after reading the point's cloud
session log (`local/<N>-fix-send.log`, its run log).
After **one** repeat of an unchanged SHA, section, backend and failure signature,
diagnose before running it again; a relevant commit or a recorded changed condition
(an environment repair) reopens it. A red already charged to an open point with
`main` unchanged in that section reuses the recorded `main` run.

**Manageable.** The in-flight declaration is one record that a new `--waiting-on`
replaces, so each declaration names every concurrent job: its text says what runs
where and why (`"cloud author 1450 (session <id>); local suite polish-villagers for
1449"`), and each job adds its evidence (`--branch`, `--worktree`, `--log`, `--pid`).
`node scripts/batch-in-flight.mjs --status` then prints that text and all items in
one output; a job missing from it is the owner's defect, not a gap in the command.

**Simplified.** Routine retrospective and guide-attest updates go into one
bookkeeping commit per boundary. The rank CLI and automatic settlement each
commit their rank update in the command that writes it. If you edit the rank file
directly as part of a work-order change, commit it in that same change. A user-order
publication receipt keeps its required timing. Use the suite's measured duration
for a wait declaration (`run-wait --plan`).

**Kept unchanged.** Pool cap and `commission-guard`, cloud switch and lane routing
as their `--status` records, single owner and serial landing, boundary and ownership fence,
`run-wait` (a `running/-` hang is STALLED and diagnosed), `land-point.mjs`, local
tier suites, both-backend picture check, cross-vendor review. Cloud green never
stands in for a browser suite.

**Rejected without new data** (`docs/four-eyes/1452-union-r1.json`; re-propose only
with a measurement that answers the reason):
- U5, two local suites or a CPU gate beside a suite: measured slower (M2, M3 above);
  a local author beside a suite stays unmeasured and matters only once the user
  turns the cloud switch off.
- U7, more cloud authors: acceptance, not authoring, is the bottleneck; no idle
  acceptance for want of a ready successor was measured.
- U9, stale branches and the bare branch count as slot criterion: no slot is
  blocked (`open []`, parks drop out) and no `branches-open` refusal met idle
  acceptance; another criterion would be new machinery.
- U10, pulling points forward past the front: a finished pulled-forward branch
  would block the front point under the one-waiting-branch bound; no measured idle
  slot with a wholly colliding front.
- U11, covering browser suites on the second backend only on
  `isBackendSensitivePath`: its false-negative rate is unmeasured, so suites keep
  their current backend lanes. The picture-check rule above (both backends when
  `isBackendSensitivePath` applies, one otherwise; CLAUDE.md §6) is unchanged.

**Open.** U2, a per-suite STALLED cut-off in `run-wait` from its `--plan` duration,
needs its false-stall rate measured per suite, section and backend under the
permitted load before any activation.

**Measured cycle.** After 1444 lands, `batch-standstill-report.mjs` over the next
five landed points or 48 h, whichever is later — this is also the post-1443
baseline, since the drained pool is what first allows the one cloud author. Record
per point where each delegation ran, cloud sessions active during acceptance,
waiting branches and repeats. Success: below 3.42 h per landed point without
host-down time; otherwise name the class that absorbed the gain. One cycle is an
observation, not proof.

## Boundary, lease, claims, and wake-up

Continue autonomously without waiting for another `continue` or idle-stopping.
Each session carries one stretch. After the last point, follow CLAUDE.md §9.
The batch-progress guard requires proof of a boundary and an armed launcher
for the handover stop.

Take every point boundary in two phases. After the point being landed is merged
and ticked, run `node scripts/batch-boundary.mjs --prepare <point>`, finish the
bookkeeping it names, then run `--commit <point>` as the last repository action
and end the session. A committed marker is sealed; `--clear` explicitly
withdraws it. Pushed author checkpoints transfer at the boundary and the next
owner adopts them with `node scripts/batch-in-flight.mjs --adopt`; unpushed work
drains first, while a recorded running verification may transfer.
A still-building author with a transferable pushed declaration does not hold
the boundary. Check `node scripts/batch-in-flight.mjs --status` and act on
adopted work before taking a new point.

The context path uses the same boundary with `--context`. The handover mark is
122k and the ceiling is 150k. The PreToolUse context fence carries a handover
brake: at or past 122k (reading plus pending debit) it DENIES a start — agent,
browser suite, new point, authoring — and names the boundary, in both fence
modes; finishing, reads and the boundary stay allowed. The brake is armed only
while the launcher is armed; with a dead, unknown or stopped launcher it stays
at observe and `node scripts/context-fence-guard.mjs --status` says so. The
ceiling admission keeps its own default mode, `observe`, and refuses nothing.
`node scripts/context-incidents.mjs --trend` prints the seven-day overshoot
verdict.

Ownership is a lease in `.claude/batch-lock.json`, renewed before each tool call.
An expired, non-advancing owner stops owning. The ownership fence refuses that
session's merge/push, work-order tick, board publication, and dashboard-state
write. To take the batch back into a visible window, run
`node scripts/batch-claim.mjs --session <id>`; the owner finishes a safe unit,
with no merge or uncheckpointed work mid-flight, transfers pushed author
checkpoints and recorded runs, releases, and that same claim takes ownership.
The claimant adopts the transferred declaration before starting anything else.
A claim ages only once no live owner holds the lock (or as an errand claim),
dead claimants are ignored, and one session wins. Never infer a
dead child from the owner lock: run `batch-in-flight.mjs --agent-check` over its
declared worktree and branch; unreadable output is unknown, not death. Never ask
the user to close a headless owner: verify its pid, use the claim, and use pause
→ stop → release only for the forced path. Withdraw an unused claim before
leaving the window unattended.

`scripts/chat-watcher.mjs` may wake a bounded responder for inbox work only when
there is no live owner and no honored claim, or past `DEFERRAL_MS` for a message
a waiting owner has not collected; the launcher supervises it. A user
message interrupts the batch rather than ending it: answer it, then make the
turn's last action a batch action. The launcher and repair path are described in
`docs/batch-autonomy.md`.

## Standstill journal and report

Run `node scripts/batch-standstill-report.mjs --since 14d` from any checkout to
measure the batch without taking its lock. `--until <UTC>`, `--repo <main
checkout>`, `--ref <first-parent ref>`, `--threshold-min <N>`, and `--json` narrow
or machine-read the same report. The default threshold is 20 minutes: it keeps
the measured four-day baseline comparable and is five minutes beyond one normal
15-minute launcher tick, so scheduler jitter alone does not become a reported
stall.

The command declares every path it read: first-parent commit times, autostart log
and last-start record, boundary and pause markers, boundary log, verification run records, session
transcripts, and `.claude/batch-activity.jsonl`. Linked worktrees append to that
one journal in the main checkout. Each line carries a fenced sequence, UTC time,
event, session/point, pid plus process start, ownership generation, cause, and
evidence. The journal is telemetry, not a guard: a failed append never blocks a
tool, handover, or spawn.

Classification precedence is blocked by user → quota → environment → named
verification → advancing delegated work → completed foreground tool activity →
named CI wait → writer veto → handover → idle owner → no worker → unknown. The
order is applied after splitting at every event boundary, so every millisecond
has one class and no overlap. Meanings:

- Foreground work requires a timestamped session-linked tool call; a transcript
  line, heartbeat, or living process alone is not work.
- Delegated work requires a bounded declaration with a matching live process or
  advancing branch, worktree, or output log. Verification additionally names the
  command, progress lease, and terminal receipt. CI wait names ref, SHA,
  workflow, run id, observations, and terminal result.
- Handover runs from the committed boundary or worker exit to successor claim.
  User, quota, environment, and writer-veto blocks retain their measured cause;
  a writer veto records the writer identity, generation where known, last fenced
  operation, and exact blocking interval.
- No-worker standstill requires explicit process loss or a launcher skip with no
  owner. Idle-owner standstill requires an owner interval with no higher-ranked
  work evidence.
- Missing, contradictory, torn, or pre-journal evidence is `unknown`. Commit
  gaps, heartbeats, and live pids create boundaries or liveness only; they never
  promote unknown time into work.

The first historical run and the reproducible 21 August/four-day fixtures are in
`docs/standstill-analysis-809.md`.

## Authoring and four eyes

`scripts/author-routing-core.mjs` owns the routing cut; the lanes are role
records in `scripts/model-lanes.mjs`, the only place naming models. At the
`default` routing the main chain authors; the scarce lane authors tagged points
and automatic review-round escalations through
`scripts/author-delegate.mjs --lane scarce`, as `CLAUDE.md` §6 states. Review is
cross-vendor through `scripts/cross-review.mjs`: a lane of another vendor than
every author of the range. Serving fallback order is the main chain, the scarce
lane (when switched on), then the main fallback; a different serving model
pauses the batch. The serving-model tripwire records and starts a trusted handoff to
the next allowed lane. Only that fresh lane verifies the offending trailers and
advances the baseline. An unreachable chain probes on a clock.

Routing uses the point text and recorded review history. A point’s
`Author lane:` tag is an operator decision. Ordinary-lane tags yield only to
a reached scarce escalation threshold. Run `node scripts/lane-routing.mjs --status`
to see what routes now. If the cross lane is unreachable, including exhausted
volume, the main chain authors instead of waiting. Commission reachable cross-lane
work with `node scripts/author-delegate.mjs --lane cross --point <N>` in its
worktree. Then review, run suites, check the picture and land the result. The
main chain reviews cross-lane work. See
[“Routed and not commissioned”](lane-routing.md#routed-and-not-commissioned-point-1077).

**After a lane rename lands** (scripts or state files renamed, as on the
generic-lane change): a running batch daemon is restarted before the next
point starts, because it keeps invoking the script names its loaded code holds
(a stopped daemon stays stopped while "Throughput with cloud authoring" keeps it
off), and the memory entries naming old commands are updated in the same handoff.

For blind-parallel work, each input entry carries an id. The third model merges
by meaning through `scripts/blind-merge.mjs`, and every input is counted exactly
once as only A, only B, or merged with another id. Record that third model with
`scripts/mechanism-review.mjs --merged-by`; it may not be either author unless
only two models existed.

## Release and closing

A version tag is a delivery: complete the closing cycle on the exact commit,
obtain explicit approval for that tag, create `vX.Y`, and move `poc` to the same
commit. Tag pushes do not rebuild the Pages targets, so dispatch the deployment
workflow (or land a later `main` push) and verify both `/vX.Y/` and `/poc/`.

`poc` is NOT a version tag, and the coupling runs one way only (user decision
20.09.2026): a new `vX.Y` pulls `poc` up to it, but `poc` may run AHEAD of the
newest version. It is the current playable build, moved to any `main` commit on
request — no closing run, no approval beyond that request, and `closing-guard`
does not gate it. Only the version tag itself is a release act.

Freeze code during closing. Merge or park in-flight branches before it begins;
land no author work during closing and resume development only after it completes.
The machine-readable sequence
is `CLOSING_STEPS` in `scripts/closing-guard-core.mjs` and is driven with
`--status` and `--step <id> --evidence <proof>`.

## Board and owner-only operating hooks

- Append an explicit order to fix a deployed-build defect as its own ready
  point on main and delegate it. Do not fix it ad hoc or drop it. For a problem
  the user only describes or asks about, propose a solution and queue it only
  after the user’s OK in a later message, per CLAUDE.md §6.
- On every batch-state change, update the dashboard first. Read the whole board
  and check every section against the current state for currency, consistency,
  and redundancy. Keep information in its own section and check mobile portrait
  layout. Edit with `node scripts/board.mjs <cmd>` or publish with
  `node scripts/board-publish.mjs`. Propose a structural change only as a
  “Von dir zu klären” card using `node scripts/board.mjs vdzk-add`.
  The structure contract is in the `batch-dashboard-artifact` memory.
- Update the board and focus when the current strand, status, or user-facing
  promise changes and at required checkpoints. Use `board.mjs now` or `promote`
  to edit, set focus, and publish together, and `board.mjs done … --next …` to
  close and promote together. Use `board.mjs attest` when due. It rotates,
  checks the published board, confirms matching focus, and records preparation
  in one call. Use `focus.mjs confirm` for a due confirmation that the review
  has yet to cover. Keep first-action publication, prompt and freshness checks,
  and per-action preflight on their existing schedule.
- Declare the complete set of in-flight jobs together when it changes or a
  required lease renewal is due. Prepare and commit the boundary at the two
  checkpoints above. Run independent read-only queries needed for the phase in
  one tool call. Reuse the results until their inputs change, live evidence
  can have aged, or a required checkpoint calls for a fresh read.
- When queue inputs change, set a card's body, title, and estimate together with
  `board-queue.mjs set`. Rebuild once after the edits and publish at the required
  checkpoint. Use `--check` when a read-only preview is needed.
- Use `node scripts/finding.mjs --drain` to list waiting findings and requests
  together. Apply the CLAUDE.md §2 intake threshold before filing: queue only
  reproducible player impact, security or data risk, a real blockade, or a
  deletion or simplification. Commit and push a new work-order entry before
  `--drained "<title>" --point <N>`. For other findings, record them in
  `docs/backlog.md` and close with `--drained "<title>" --why "backlog: …"`.
  Close duplicates with `--why "duplicate: …"` naming the existing record.
  Queue waiting user requests in this order: `--show`, a verbatim append,
  `--appending "<title>" --point <N>`,
  commit, push main, and only then `--queued` — it proves point N on
  origin/main and refuses otherwise. `node scripts/carrier-reconcile.mjs`
  re-checks every tick against TASKS.md + archive (doctor, session start and
  land-point run it); a RED there is a possibly lost user order. `--blocked`
  is only for one that cannot be carried out. A deferral leaves it pending:
  past the watermark, no `--blocked` and no decision card — `--commit
  --context` hands it on in the carrier and the successor queues it.
- Use `scripts/board.mjs` serially; concurrent calls race on the dashboard file.
  The canonical source is `.batch-dashboard.html` at the repository root and
  `scripts/board-publish.mjs` publishes it to Pages. Its five-section structure
  (the collapsed “Entscheidungsprotokoll” last, below “Erledigt”) changes only
  with explicit approval; never auto-open a card.
- Keep one current-work card per active point, every open point in the queue,
  and only genuine user decisions under “Von dir zu klären”. The board may use a
  public HTTPS transport; privacy is not a constraint.
- The batch never idle-stops, survives crash/reboot through the launcher, and
  signals failures through `scripts/notify.mjs`. Use read-only preparation while
  verification runs. The dormant guards are armed only in an attended point.
