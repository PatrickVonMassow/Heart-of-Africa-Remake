# Lane routing — moving work between the lanes

Work-order points 654 and 667 (later sections: 1077, 1194). We pay two vendors whose allowances run out at
different times. This is the lever that shifts load towards the cross lane **before**
the main chain's volume is nearly spent, rather than at the last percent.

Point 654 built the cheap half: the READ-ONLY kinds, where the cross lane authored nothing
and no commit carried its trailer, so the author allowlist, the `commit-msg`
hook and the model guard could all stay as they were. That half is described
first below; `default` now also routes blind-parallel enumerate halves to the cross lane.

Point 667 built the other half, because the read-only lever had reached its
maximum while the largest single item of the spend — the AUTHORING of delegated
points, ~58 % of the weighted total — was still entirely the main chain's. The cross lane now
authors suitable points. **Where the cross lane authors, the main chain reviews,
judges the picture and lands.** When a point requires a cross-lane review and
that lane is unavailable, the point waits. Reviewers must be independent of the
work they read. See
[Authoring](#authoring-point-667) for what that costs and what it does not buy.

## The switch

```
node scripts/lane-routing.mjs --status         # current setting, routing table and retained work
node scripts/lane-routing.mjs --more           # one step towards the cross lane
node scripts/lane-routing.mjs --less           # one step back towards the main chain
node scripts/lane-routing.mjs --set offload    # or prefer-cross, default, main-only
```

| setting | review requiring the cross lane | enumerate | diagnose · audit · explain | author | worktree suites · evidence · board text |
| --- | --- | --- | --- | --- | --- |
| `main-only` | waits | main chain | main chain | main chain | main chain |
| `default` | cross lane | cross lane | main chain | main chain | main chain |
| `prefer-cross` | cross lane | cross lane | cross lane | cross lane, for the points the cut gives it | main chain |
| `offload` | cross lane | cross lane | cross lane | cross lane, for the points the cut gives it | cross lane |

The legacy setting names still resolve to their existing routes. At `default`, a
blind audit half uses the existing `--anyway`. At `prefer-cross` and `offload`,
the routing function of [Authoring](#authoring-point-667) decides which points
the cross lane authors.

At `offload`, the tool-enabled authoring launcher commissions the cross lane to
run the point’s covering browser tier suites in its feature worktree, diagnose
red runs, collect test, CI and picture evidence paths, and prepare the board
update text. It returns compact results with evidence paths. The main chain
owns the bundle LARGE on main, the picture verdict, landing, review of
cross-lane authoring, and board publication. `--less` from `offload` restores
`prefer-cross`. The read-only ask command continues to carry its text tasks.

`main-only` lets the operator conserve the cross lane's allowance. Points that
require the cross lane's review wait until the operator restores routing.
Cross-authored work still goes to the first eligible reviewer in the role swap,
main followed by scarce when enabled.

The setting lives in the **main checkout's** `.claude/lane-routing.json` (the legacy file of the old routing command is read
while the new one is absent), which is
git-ignored: it is this machine's operator state, and a delegated agent working
in a worktree resolves the same file through git's common dir, so it reads the
setting the user actually flipped. It can never take down the work that asked: a
**missing** file is `default` (nothing was ever set), while a file that is there
but **unusable** — unreadable, empty from a torn write, or holding something that
is not a setting — falls back to `main-only`, and so does any unrecognised
value anywhere. Falling back to `default` instead would let a corrupted
`main-only` state quietly resume spending the allowance the operator had moved
away from. That fallback is not neutral, and it does not pretend to be: a
corrupted `prefer-cross` state lands on the vendor THAT operator was sparing. There
is no setting that spends nothing on both, so the narrow claim is the honest one
— nothing goes to the SECOND vendor, and the work stays where it would be without
the switch at all. Every consumer prints the problem, and the board note and the
brief line SAY that the setting is a fallback rather than a choice, so it gets
repaired instead of lived with.

While the setting is off its default, the board's footer says so, so nobody
wonders why a diagnosis came back in another voice.

**An unreachable lane.** The switch says where work SHOULD go; it does not know
whether the vendor answers. When the cross lane's volume is exhausted or the lane is
unreachable, authoring falls back to the main chain rather than waiting for the vendor
(user 23.09.2026, after the volume ran out mid-batch and the switch had to be
moved by hand). CLAUDE.md §6 states the rule; point 1194 makes it automatic. A
routed codex run whose outcome is `allowance-exhausted` or `unreachable`
(`OUTAGE_KINDS` in `scripts/lane-routing-core.mjs`) writes a `fallback` record —
signature, kind and a probe clock (`OUTAGE_PROBE_MS`, 30 min, calibratable) —
beside the operator setting, which stays as it was. While the clock runs, asks
and point authoring route to the main chain. A point requiring cross-lane
review stays open on its pushed, unmerged branch while the batch owner takes
the next point. `cross-review.mjs` prints the waiting status, the original
command, and the retry time if an outage record supplies one. The owner reruns
that command after the retry time with cross-lane routing enabled. A successful
cross-lane run clears the outage, and the same outage signature renews it.
`--status`, the delegation brief and the board footer name an active outage.

## Asking another lane

```
node scripts/ask-lane.mjs --lane cross --kind diagnose  --brief "why did the place suite go red?" \
     --log /tmp/place.log --diff main..HEAD
node scripts/ask-lane.mjs --lane cross --kind audit     --brief "…" --file src/world/river.ts
node scripts/ask-lane.mjs --lane cross --kind enumerate --brief "…"        # a blind-parallel half
node scripts/ask-lane.mjs --lane cross --kind explain   --brief "…" --file scripts/board-core.mjs
```

Anything piped on stdin is material too. Nothing is fetched by the model: this
container cannot create user namespaces, so codex's sandbox launcher kills every
command the model would run — the material therefore travels **with** the
request, and what does not fit the budget is cut visibly.

Four kinds, all pure text:

- **diagnose** — name the cause of a red from log plus diff. Ends in a
  `CAUSE:`/`EVIDENCE:` pair.
- **audit** — the enumerating plausibility and bug-finding sweeps. One finding
  per line, `A<n> | <file> | <the defect>`, or the single line `NO FINDINGS: …`
  when the sweep found none — a clean audit is an answer, not a failure.
- **enumerate** — risk, test-case and option lists: a **divergent** stage, so
  the cross lane writes its own complete list from a blank page, numbered
  `B<n> | <file> | <the item>` — the very form `scripts/blind-merge.mjs` counts,
  so the half drops straight into the merge accounting CLAUDE.md §6 demands.
- **explain** — what a subsystem does, where something is handled. Prose.

Where the switch routes a kind to the main chain, the command refuses (exit 3) unless
`--anyway` is given: the point of the switch is that nobody spends the scarce
allowance out of habit.

**An answer nobody gave is never reported as an answer.** A failed run, an answer
without its shape, and a model that says it could not see the material all end
the same way — one line naming the cause, the work handed back to the main
chain, exit 3. A caller can therefore tell "the cross lane answered" from "the cross lane did not"
without reading prose. For the same reason a request whose material could not be
read at all is refused before it is sent (exit 2): an unreadable file travels as
"(could not be read: …)", and that is text a model will answer *about* — a shaped
answer about nothing. A read that failed is named even when the rest went
through.

## Authoring (point 667)

```
node scripts/author-delegate.mjs --routing --all        # which lane owns each open point, and why
node scripts/author-delegate.mjs --routing --point 651  # one point
node scripts/author-delegate.mjs --point 651            # author it here, on this branch
node scripts/author-delegate.mjs --point 651 --dry-run  # the prompt and the argv, nothing spent
node scripts/author-delegate.mjs --point 651 --findings f.md   # the second leg: answer the review
```

Run the command alone, without `setsid` or `tee`, and never redirected onto its
own log. The script
detaches itself and appends to `local/<point>-<lane>-author.log` in the main
checkout, so the log survives removal of the point's worktree. `--log <path>`
overrides that destination; relative paths resolve from the caller's current
directory. Its first line names the
log. The caller waits, streams new log bytes to stdout and returns the child's
exit code. If the caller dies, the detached run keeps writing to the same log.
Redirecting stdout to a different file is supported. Piping through `tee` or
redirecting onto the script's own log destroys it and is unsupported; the script
does not detect that mistake. Help, routing, examination and dry runs create no log.

<!-- rule:model-policy@0c63d429 -->
**The cut is a function, not a taste.** CLAUDE.md §6 is the single prose source
for the authoring and escalation policy. `scripts/author-routing-core.mjs`
applies it from the point text and recorded review history. A point may request
a lane with `Author lane: cross|scarce|main` **as a standalone line** in its
spec; the scarce lane remains subject to `node scripts/lane-switch.mjs --lane scarce --status`.
A point still tagged with a retired lane spelling is read as its role, so the
rename costs no queued point its lane.
A `scarce` tag is immediate, while `cross`/`main` tags yield to ONE thing: the
recorded §6 scarce-lane escalation once its round threshold is actually reached —
the rescue for a stuck point outranks the ordinary routing that got it stuck
(so does the caller's explicit `--anyway`/override argument, which beats both).
`--rounds <n>` is the deliberate override for history the ledger cannot know.
An UNREACHABLE cross lane — exhausted cross-lane volume included — authors on the main chain
instead of waiting for the vendor (user 23.09.2026); see "An unreachable lane" above.

**What the cut actually moved**, measured over the whole open queue on
18.08.2026, before and after the day's ruling: **203 points → 120 to the cross
lane / 0 scarce-lane / 83 main session**, against 65 / 0 / 138 the day before. This is a MEASUREMENT,
not a restatement of the policy — it is the baseline of the cut; the 09.09.2026
re-measurement under "Routed and not commissioned" counts a later, larger queue.

**The lane runs like any delegated agent**: an isolated worktree, its own
`feat/` branch, the point handed over as a BRIEF rather than a reading
assignment, and a commit per self-contained step. The child is given no
credential, so the WRAPPER pushes for it — every two minutes while the run
continues and again when it ends. That is a **residual, not compliance**: §6
says immediately, and a container dying inside those two minutes loses exactly
what the rule protects; it is the smallest gap available without handing a push
token to a run that has no sandbox.

The author runs the three cheap gates on its own work (`test:unit`, `build`,
`lint`) and must name each of them in its closing report — a gate it does not
name is read as one it did not run. At `offload` the cross-lane author also runs
the covering browser tier suites in the feature worktree. At lower settings
the reviewing session runs them. The reviewing session checks the gates and
judges the picture. The main chain lands the point.

**The sandbox is off, and it has to be.** This container cannot create
unprivileged user namespaces, so codex's bubblewrap launcher dies before any
command of the model's runs — `codex sandbox read-only -- echo hi` prints the
bwrap error and nothing else. A reviewer works around that by having its
material fed to it; an author that cannot run `git commit` cannot author. So the
run uses `--dangerously-bypass-approvals-and-sandbox`, whose own documentation
names the condition we are in ("intended solely for running in environments that
are externally sandboxed").

What is still done is **hygiene, not containment**, and the difference is worth
stating plainly: the child's environment is stripped of everything that reads
like a credential (`childEnv`), and the run is refused outright unless it is on
a `feat/` branch in a worktree that is not the main checkout, with a clean tree.
**The residual, named rather than implied:** inside this container the run has
the filesystem access this session has — it can read `.secrets/`, use a
credential helper and push, and no regex over environment names prevents any of
that. What the stripping buys is that nothing leaks by *accident*: a token in
the environment is spent by any command that happens to look there, a token in a
file is spent only by a run that goes for it deliberately. The container is the
trust boundary; if that is not enough for a piece of work, that work is not this
lane's. Afterwards the wrapper checks that the run ended on the branch it
started on, because commits made elsewhere cannot be attributed to the point.

**Nothing is taken on trust afterwards.** What counts is what is in git — the
commits that appeared, their trailers, the tree left behind — never the run's
own account of itself. A run that reports success and committed nothing is
reported as having authored nothing.

## Routed and not commissioned (point 1077)

The lane's own numbers, measured 08. and re-measured 09.09.2026, say the routing
works and the dispatch does not.

| measured 09.09.2026 | |
| --- | --- |
| open points the routing gives to the cross lane | 280 of 379 |
| — nothing marks them otherwise | 156 |
| — tagged HIGH criticality | 76 |
| — a HARD marker matched | 40 |
| — the point carries `Author lane: cross` | 8 |
| open points the routing keeps in the main chain | 99 |
| — of those, routed by `VERIFICATION_MARKERS` | 99 |
| — of those, carrying `Author lane: main` or an override | 0 |
| `Co-Authored-By` on `main` since 06.09. — main and scarce lanes | 182 |
| `Co-Authored-By` on `main` since 06.09. — the cross lane | 6, all six from point 1069 |
| `Reviewed-By: the cross lane` over the same range | 14 |
| `author-delegate.mjs` receipts (then `.claude/author-<N>.log`, now `local/<point>-<lane>-author.log`) ever | 3 — points 1008, 1031 (31.08.), 1069 (07.09.) |
| — of those, in the last three days | 1 — point 1069 |

Those rows say one thing together: **the REVIEW half of the lane runs and the
AUTHORING half is barely called.** the cross lane read fourteen ranges in three days and
was commissioned for exactly one point, while 280 stood routed to it. The claim
is about the recorded COMMISSIONS, not about the cross lane's total contribution: the
receipt file is per point and a re-run then overwrote it (it is appended to now), and unlanded work leaves
no trailer at all, so both counts are floors.

**So no lever that only changes the CUT can move the load.** Reordering the queue
for load was forbidden by the user on 08.09.2026, with one exception (point 1077
itself). Tagging seven communication points `Author lane: cross` on 08.09. moved
seven points at most, and moved no work, because an cross-lane point is still
written here anyway. The two readings around it are 271/103 over 374 open points
on 08.09. and 280/99 over 379 today — five points entered the queue in between,
so the nine-point difference is NOT the tagging's effect and neither reading is
the other's before/after. What is left is not a lever but a command:
`node scripts/author-delegate.mjs --lane cross --point <N>` in the point's own worktree, which
the session-start policy line now names. **The proof owed is one
point authored by the cross lane end to end, and it is owed by point 1072** — the next
cross-lane point in work-order order, and a communication point, which is the
mechanic the 08.09. tagging was about.

### The picture marker is not narrowed, and why (decided 09.09.2026)

The suspicion that opened this was that `VERIFICATION_MARKERS` matches
BOILERPLATE: every player-visible point writes a Test line naming screenshots
and both backends because the house rules demand one, so the marker would route
the whole game to the main chain without any point being about a picture. All 99
main-chain points are indeed there for that reason and no other — none carries
`Author lane: main`.

**Measured, the suspicion is wrong.** Cut the standing tail off every open point
— the `Test`, `Refs:`, `Bundle:`, `Criticality:` and `Author lane:` lines a spec
ends with — and ask the markers only about what the point says in its own words:

| of the 99 main-chain points | |
| --- | --- |
| a marker stands in the point's OWN prose | 97 |
| markers stand ONLY in the standing tail | 2 — points 611 and 1062 |

So the marker is not reading boilerplate. Player-visible points describe pictures
in their own sentences, which is exactly what the list is for, and the narrowing
that looked obvious — cut the tail before matching, the way `PROCESS_PHRASES`
already cuts the workflow phrases — would move **two points of ninety-nine**. It
is not done:

- **It would move no load.** 280 points are routed to the cross lane today and one was
  commissioned. Two more change a number, not a habit. The measurement names the
  missing CALL as the cause; a routing change repairs the half that works.
- **The freeze (CLAUDE.md §2) excludes it.** It blocks no game work and permits
  no false approval, and both marker lists are hardened over eight cross-vendor
  rounds.
- **Two points do not need a mechanism.** Where a verdict cites only markers out
  of a point's standing tail, the dispatcher writes `Author lane: cross` into the
  point as a whole line of its own — the cheap way back the routing file already
  documents. Eight points carry it today.

What is left standing, and stated rather than hidden: the main chain IS the game.
That is not a marker defect — it is what "a point whose verification is the work"
means once every player-visible point owes a picture on both backends. Whether
the game should be authored by one vendor is a question for CLAUDE.md §6 and for
the user, not for a regex in this repository.

**When the question reopens:** once an cross-lane point has been authored by
the cross lane end to end and the lane is then measured to run dry while game points wait
in the main chain. Not before — until the command is used, the cut is not the
constraint.

### Re-measured 30.11.2026 (point 1601): no commission was skipped

No cross-lane authoring receipt since 22.11. (1573, refused at share `default`),
although `prefer-cross` stands since 25.11. 16:34 UTC. Each point landed since then,
judged by the routing verdict its starting session printed (session transcripts):

| point | started | verdict at start | authored |
| --- | --- | --- | --- |
| 1591 | 25.11. 15:15, before the switch (share `default`) | main; later rounds `scarce` | main, then `local/1591-scarce-author.log` |
| 1592 | 30.11. | `main` — "its VERIFICATION is the work (both backends)" | main |
| 1593 | 30.11. | `main` — same reason | main |

The cut was correct for all three, so nothing in the flow is repaired. A
re-run of `--routing --point 1592|1593` now says `cross` only because a closed
point is routed from its archived text, which no longer carries the
verification markers; that verdict does not describe the start. The queue at
the time was mostly verification-bound (today 128 main against 68 cross), so the
picture-owing points kept authoring here. Proof that the command works: point 1596,
the next cross-routed point at the front, was commissioned through
`author-delegate.mjs --lane cross` (`local/1596-cross-author.log`).

### The verification cut is gone (point 1602, 01.12.2026)

Measured 30.11.2026 19:16: `author-delegate.mjs --routing --all` kept 127 of 194
open points on the main chain, every one for the reason "its VERIFICATION is the
work". Under `prefer-cross` that branch is removed from `authorLaneFor`: such a
point now routes to the cross lane like any mechanical or mid-difficulty point.
`VERIFICATION_MARKERS` still match and are returned in `signals.verification`
to every caller of `authorLaneFor` (the one-line queue report shows only the
deciding reason), so the main chain's owed suites and picture stay visible.
Precedence is unchanged: an override, an `Author lane:` tag, and a reached
scarce-lane threshold come first; under the cloud venue, unmarked work
(picture work included) still authors on the main lane. At `default` and
`main-only` the author command keeps a cross-cut point here unless `--anyway`.

## What no setting routes

- REVIEWING what the cross lane itself authored — no model reviews its own work, so
  `cross-review.mjs` refuses such a range before it spends a call on it.
- The **picture verdict**, the bundle LARGE on main, and board publication.
- The landing (`scripts/land-point.mjs`) and the main session's bookkeeping.

The landing and bookkeeping share answers to *reduction* (the point boundary, the
brief), not to a change of vendor.

## What the measurement says it is worth

`node scripts/measure-task-cost.mjs` now splits the verification phase into the
half that needs this machine or a pair of eyes and the half that is pure text.
Measured over 47,863 turns from 391 transcripts (03.–12.08.2026, weighted):

| | share |
| --- | --- |
| verification, of the whole spend | 41.5 % |
| — text (reads a log, a script, a report) | 48.0 % of it |
| — harness (runs a suite) | 39.4 % of it |
| — eyes (looks at a frame) | 7.8 % of it |
| — authoring (edits the verification code) | 4.7 % of it |
| — unclear (never guessed into a half) | 0.1 % of it |

So the routable text half is **19.9 % of the entire spend**, and 46.6 % of the
delegated agents' own verification. That is what makes the read-only lever (point
654) worth having, and what the authoring half (point 667) was argued against.

Eight classification errors were found by the cross-vendor review rounds of
the point-654 branch and are fixed in these figures: an unplaceable call used to be
dropped instead of voting (so a turn that read one log and did one unplaceable
thing read as wholly routable); `node --check` on a verify script counted as a
suite run; the exception for it was asked of the WHOLE shell line, so a line that
checked a file and then ran the suite read as text (each segment votes now, and a
run always wins); a frame in any format other than PNG counted as text rather than
as a picture; and a frame saved to the scratchpad and then looked at got no vote
at all, so the turn's other, textual call carried its whole share; a SEARCH for a
runner word (`rg playwright …`) counted as a run, because a reader's arguments name
whatever it is looking for, and a runner word inside a QUOTED search pattern was
split out of it and matched as a command; and any image file counted as
verification wherever it lay, so editing an asset in `src/` did too — every frame
this project takes is written under `verification/` by the shutter, so nothing was
lost by scoping it there. The `unclear` row exists so the
residue is visible rather than distributed.

## The first real run

Recorded verbatim from 13.08.2026, so it names the commands and files as they were
spelled then — `ask-sol.mjs`, `sol-share.mjs`, `review-sol.mjs` and
`review-sol-cli.test.mjs` are today's `ask-lane.mjs`, `lane-routing.mjs`,
`cross-review.mjs` and `cross-review-cli.test.mjs`.

Not a stub: `scripts/review-sol-cli.test.mjs` was reproduced red on this branch —
18 of 19 cases failing — and the run went

```
node scripts/ask-sol.mjs --kind diagnose \
     --brief "…18 of 19 cases fail. The attached log is the full run and the attached
               patch is the only uncommitted change in the tree. Name the single cause." \
     --log <the 44 kB run log> --log <the working-tree patch> --file scripts/review-sol.mjs --anyway
```

69,179 characters of material, answered in 9 s:

> **CAUSE:** The patch removed `sol-share.mjs` and its dependencies from the test
> fixture's `SCRIPT_FILES`, so the copied fixture cannot load `review-sol.mjs`.
> **EVIDENCE:** The diff deletes `'sol-share.mjs'` from `SCRIPT_FILES`;
> `review-sol.mjs` imports `currentSetting` from `'./sol-share.mjs'`; every failure
> reports `ERR_MODULE_NOT_FOUND` for `/tmp/.../repo/scripts/sol-share.mjs`.

Which is the cause, exactly — the same one that had actually cost a turn earlier
in the build.

## Cloud start of Claude-lane authoring (point 1439)

With the cloud switch ON, a Claude-lane authoring delegation starts as a cloud
session from the CLI, never through Agent `isolation: "remote"`, which ran in a
local worktree on every probe (07.08., 29.09. and 24.10.2026):

- Start: `BRIEF="$(cat <brief file>)" script -qfc 'claude --cloud "$BRIEF"' <log>`.
  `--cloud` refuses `--print`, so the pseudo-terminal carries the interactive
  start; the brief passes through the environment, so quotes and `$(…)` in it
  stay text. The call returns within seconds and the log names the session id
  and its claude.ai link.
- Follow: RemoteTrigger `get_run_log` with that session id (provisioning, clone,
  tool calls, results). Message: `claude -p "<message>" --cloud <session id>`.
- The cloud clone runs this repository's hooks, so its replies carry the chat
  timestamp, and it never holds the local batch lock.
- The cloud names its own branch `claude/<slug>`; the brief must order the
  `feat/<point>-<slug>` branch and a push after every commit.

Evidence, 24.10.2026 02:16: session `session_019CayQyCc3CUhUEMqHA7kKG` reported
host `vm`, cwd `/home/user/Heart-of-Africa-Remake`, branch
`claude/probe-1439-diagnostics-x7fma3`; this container is `66a0eaaacb4b` under
`microsoft-standard-WSL2`. Sandbox allocation to first tool call took 47 s,
most of it the clone.
At 02:20 the same session created `feat/1439-cloud-push-probe` from
`origin/main` and pushed it (`1a8544653`, removed after the check), so a cloud
author can push its own `feat/` branch with the session's credentials.
