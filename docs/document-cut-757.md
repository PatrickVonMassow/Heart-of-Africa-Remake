# Account — cutting the per-turn document floor

The counted blind merge in `docs/blind-757/union.json` authorized these cuts.
Each line names what left an always-loaded document and its surviving authority.
The five entries awaiting the user's ruling — U6, U45 part 1, U48, U55 and U65
— remain unchanged in substance and are therefore not cut entries below.

## The two measured floors and their surviving evidence

Two floors are involved here and they are NOT interchangeable. Both are the
first assistant message of a real transcript, summed as `input_tokens +
cache_read_input_tokens + cache_creation_input_tokens`, taken before that
session's first tool call.

FLOOR owner :: 20.08.2026 :: `~/.claude/projects/-workspace-hoa/3141e458-63d3-4825-81bf-f135a96a50b4.jsonl`
:: `2 + 22,579 + 21,034 = 43,615` :: EXPIRED :: 19.09.2026 :: 0bb3b56ecd114f6dbb7e8860eaa059e6a09d13e5

FLOOR subagent :: 20.08.2026 :: `~/.claude/projects/-workspace-hoa--claude-worktrees-agent-a3d55aa0d296e011a/ffafb607-4609-4d8c-8ac9-49fc0bd74ea4.jsonl`
:: `2 + 21,417 + 18,118 = 39,537` :: EXPIRED :: 19.09.2026 :: 78a5d1a771c46d3d054398625c986e628a3e3dc1

The owner transcript EXPIRED on 19.09.2026 as well, hours after it was last
read: its number stands on commit
`0bb3b56ecd114f6dbb7e8860eaa059e6a09d13e5` (20.08.2026), which measured it, and
on the committed attestation taken while the file was still readable. That
attestation, `docs/document-cut-757-evidence/owner.json`, preserves the verbatim
first usage row, the preceding same-session user row used to establish kind,
and the earliest timestamp row found by scanning the entire transcript. Source
line numbers, the transcript hash, its path and the read time accompany them.
`node scripts/cut-account-attest.mjs` captures every still-readable named floor;
a named kind can be supplied to require that file. Missing files produce no
attestation, and existing attestations are never overwritten.

The subagent transcript EXPIRED on 19.09.2026 under the platform's 30-day
cleanup. Its number stands on commit
`78a5d1a771c46d3d054398625c986e628a3e3dc1` (20.08.2026), which recorded it;
it can no longer be re-derived on this machine. This changes the evidence
status, not either stated number or their gap.

The check re-derives a readable transcript, otherwise uses a committed
attestation, otherwise requires EXPIRED with a date and a resolvable attesting
commit dated before that expiry day (UTC). LIVE with a missing transcript fails
on the batch machine even if an attestation survives: its status must be updated
to EXPIRED. While a transcript remains readable its attestation must match it
exactly; after deletion the committed capture remains a re-derivable witness.

The owner reading is the one point 757 owed and point 761 took: the first
batch-owner session started after the cut landed, reading its own transcript.
The subagent reading stays exactly where it was, and it is the SUBAGENT floor,
not a second opinion on the owner's — a delegated agent carries neither the
SessionStart batch-resume output nor the owner runbook this cut newly serves to
the lock holder.

The useful number is the gap between them: an owner session pays four thousand
and seventy-eight tokens more than a subagent for the same documents. The
SessionStart hook output and the owner runbook are the largest known part of
that gap and the only part this cut changed — but they are not established as
all of it. The two sessions also differ in their first prompt and their working
directory, and nothing here compares their harness build or tool schemas, so the
gap is an upper bound on what the hook and the runbook cost, not a measurement
of it.

## What the cut actually saved

Against the pre-cut owner baseline of 57,970 the measured owner floor of 43,615
is a measured difference of 14,355 tokens (of which about 11.4k recurs per turn,
below), and the comparison is finally like for like: owner against owner. Point 757 estimated a yield of 4-6k and a resulting
floor near 55-57k, so the executed cut beat its own estimate roughly threefold.
The estimate was low because it assumed a quarter of the documents could go; the
cut removed 45,682 of 68,748 bytes, two thirds of them.

That 14,355 does not all recur, and the reconciliation says why:

- ~11.4k is the removed document text itself — 45,682 bytes at the ~4 bytes per
  token these files run at.
- ~2.1k is an artefact of THIS session and will not repeat in the same form: the
  SessionStart hook printed 10,394 bytes, more than the harness carries inline,
  so it delivered a ~2 KB preview plus a file pointer and the remaining ~8,346
  bytes arrived as a tool result AFTER the floor was taken. An owner session
  whose hook output fits inline reads a floor near 45.7k, not 43,615. This is
  the mechanism open point 597 is about.
- ~850 tokens are RESIDUAL and the missing information is named: the 57,970
  baseline was read from a different session, and the harness system prompt and
  tool schemas — the ~42k share we do not control — need not have been
  byte-identical between the two readings. Nothing in this repository records
  that share per session, so the residual cannot be closed from here.

So the durable recurring saving is ABOUT 11.4k tokens per turn — the removed
document text, and nothing else that is affirmatively attributed. It is not
12.3k: subtracting only the truncation artefact from 14,355 would quietly bank
the ~850 residual as if it had been explained. The honest statement is 11.4k
attributed, with an upper bound of 12.3k that holds only if the residual turns
out to be document-related too, which nothing here shows.

Two claims here are ATTRIBUTED, not measured, and are marked so on purpose. The
first is the hook-and-runbook share of the gap, bounded above; that is why it is
written as a bound. For surviving evidence the tests establish two things that could
otherwise be faked: the reading's session KIND, from two independent signals
that must agree — the working directory, since a delegated author runs in an
isolation worktree and the owner in the main checkout, and the batch-resume
prompt — and its FRESHNESS, so neither can be a transcript from before the cut.
The EXPIRED subagent reading now rests on the dated commit above, not a fresh
transcript check. No test weighs the hook's share against the other differences. The second
attributed claim is the ~4 bytes per token these documents run at, a ratio taken
from their character counts rather than a tokenizer reading. Both would need a
per-session record of the harness share to become measurements, and that record
does not exist.

## Ceilings and repository-owned measurements

The ceilings below come from `scripts/doc-budget-core.mjs`. Only the checkout's
`CLAUDE.md` has current counts, checked with the guard's `measure()` tokenizer.
`MEMORY.md` and global `CLAUDE.md` live outside the repository: their current
counts and headroom are deliberately not recorded or asserted here. Writing,
editing or deleting a memory does not require updating this table. The budget
guard still enforces the configured ceilings when those files are present.

| document | current repository measurement | ceiling | headroom |
| --- | --- | --- | --- |
| `CLAUDE.md` | 198 lines / 1,341 words / 10,133 B | 199 / 1,355 | 14 words |
| `MEMORY.md` | outside repository | 37 / 523 | not recorded |
| global `CLAUDE.md` | outside repository | 6 / 36 | not recorded |

### Historical measurements and budget decisions

The original confirmation found two documents with nothing to spare. The ceilings were set from figures taken BEFORE the
merge — the code comments in `scripts/doc-budget-core.mjs` still said MEMORY.md
had landed at 45 lines / 700 words and the global stub at five lines, where the
landed files measure 46 / 710 and six. Those comments were corrected in the
commit that first introduced this table. The ceilings themselves were NOT raised in THAT commit:
`MEMORY.md` is designed to gain one index line per new memory, and at zero word
headroom the next one blocks the guard, so the budget needed a decision rather
than a quiet widening. That was filed as its own work-order point. The decision
has since been taken repeatedly, in the open — see the raises recorded below and
in the code comment beside the budget: a raise is allowed only by the MEASURED
size of a genuinely new topic, and it is written down with the topic that bought
it, which is what keeps it from being a quiet widening.

All three readings subsequently changed. The following dated measurements
record the budget decisions; they are not assertions about current external files. `MEMORY.md` stood at 710 words on merge day; on 20.08.2026 a
later session executed the ruled cut of the time-tracking entry and wrote others,
and the count moved twice within the hour. On 21.08.2026 it moved again: a new
memory took the file one line and twenty words over both ceilings, and the room
was made rather than the wall — two hooks about the same GitHub credential were
merged into one entry and two more were tightened. On 23.08.2026 one new standing order of the user took it a
line further, and on 24.08.2026 three more topics did — a lesson about drills
that recreate the step they claim to prove, the user's ruling that a point which
stops converging is split rather than iterated, and the authorization to execute
a stated card recommendation. Each raise moved both ceilings by exactly the
measured hook it bought, with the reason beside it in the code. On 10.09.2026 the
ratchet ran the other way for the first time in weeks: the solved session-death
hunt of 05.09.2026 was retired from the index — its fix and its regression spy
are in the tree and the retrospective carries the story in prose — and the word
ceiling followed the cut down to the measured 783. The line ceiling stayed,
because the freed line was exactly what put the index back inside it. On
14.09.2026 the index was restated once more, at 780 words over the same 51 lines:
three words were tightened out of existing entries, no entry was added or
retired, and the ceiling was left where it stands. That hand restatement is the
last of its kind — it was made only to clear the red this point removes.
On 21.09.2026 the ceilings moved to 52 / 803 for one new entry: how to notice
that the point you are about to start already has a live author on its own
branch. The advice below — cut a retired entry rather than widen again — was
followed first and did not pay: three candidates were examined and all three
still hold their ground (the Fable entry carries the underivable fact that no
detector watches for new versions, the boundary marker guards a gap an open
point has yet to close, and the two picture-judgement entries are two different
statements rather than a duplicate), and nothing in the index measured stale.
The cost of the missing entry was measured the same morning: a finished,
CI-green point was rebuilt from scratch, unit suite included, because no source
the batch resumption reads names an existing branch.

On 23.09.2026 the ceilings moved to 53 / 820 for one new entry, the user's
standing order that exactly one session is attended ("Only one head session").
The 10.09.2026 reading had shown zero word headroom for a file designed to gain
a line per memory; its advice — cut a retired entry rather than widen again —
was tried first on 21.09.2026 (above) and did not pay.
On 22.08.2026 `CLAUDE.md` moved for the first time since the merge: the
four-eyes cut of point 768 rewrote the file, and the cross-vendor review of that
cut put one rule back that had left the file without an enforcer ("Keep branches
short"). That reading was 192 lines / 1,318 words, with a 193 / 1,319 ceiling
that followed the restored rule by exactly the four words it costs. On
23.08.2026 §6 gained the 13-word rule permitting a second model trailer for the
cross-vendor reviewer. On 24.08.2026 the stated-recommendation authorization
added 31 words because its grant and boundary must stand in one sentence. Its
word ceiling rose by exactly those words, preserving the one word of headroom; its
unchanged line ceiling is now exact. Later rewrites brought the file to the
table's 205 / 1,468 with no headroom.
The global stub is GONE: the user released it in the same ruling and it was
deleted on 20.08.2026 (backup `local/global-CLAUDE-before-deletion-20-08-2026.md`),
and `doc-budget-guard` simply skips a budget whose file no longer exists. The
table retains its configured ceiling, without tracking the home-directory file.

## The cut entries

- `CLAUDE.md §1` :: U1 duplicate design-authority sentence :: DROPPED -> user ruling 20.08.2026: merge duplicate statements in place
- `CLAUDE.md §8` :: U2 duplicate outside-scope section :: DROPPED -> user ruling 20.08.2026: fold its only distinct condition into §2
- `CLAUDE.md §2` :: U3 duplicate debug-menu balance explanation :: DROPPED -> user ruling 20.08.2026: design.md §21 and criterion 20 remain authoritative
- `CLAUDE.md §3` :: U4 renderer rationale and modern-hardware history :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §3` :: U5 renderer initialization and fallback mechanics :: MOVED -> docs/render-architecture.md
- `CLAUDE.md §3` :: U7 TTS decision history, warm-up, caching and device mechanics :: MOVED -> docs/tts-architecture.md
- `CLAUDE.md §4` :: U8 derivable ASCII directory listing :: DROPPED -> user ruling 20.08.2026: a directory listing is not a rule
- `CLAUDE.md §4` :: U9 document synchronization elaboration :: COVERED -> rule-echo-guard
- `CLAUDE.md §5` :: U10 test architecture examples and coverage map :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §5` :: U11 duplicated regression-tier explanation :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §6` :: U12 dated feature-branch durability history :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §6` :: U13 rescue syntax and durability mechanics :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §6` :: U14 render-backend example and merge verification mechanics :: COVERED -> render-verify-guard
- `CLAUDE.md §6` :: U15 branch-debris incident and measurement :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §6` :: U16 cross-cutting commit measurement :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §6` :: U17 worktree-isolation elaboration :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U18 work-order split rationale and consumer mechanics :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §6` :: U19 landing-command step enumeration :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U20 release and tag operation :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U21 deployed-main judgment and preview exception :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U22 dispatcher pool and retained-duty mechanics :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U23 point-brief resolver mechanics and measurement :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U24 boundary, lease, claim, launcher and watcher operation :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U25 context-fence mode mechanics :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U26 model-routing operation and dated reversals :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U27 four-eyes rationale and cost history :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §6` :: U28 counted blind-merge operation :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §6` :: U29 voice-markup file chain :: MOVED -> docs/tts-architecture.md
- `CLAUDE.md §6` :: U30 repository-answer incident history :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §6` :: U31 duplicated self-verification reminder :: DROPPED -> user ruling 20.08.2026: §7.2 remains binding
- `CLAUDE.md §7.1` :: U32 acceptance-detail and evidence move rationale :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §7.1` :: U33 criteria 1, 10, 11 and 18 complete wording :: MOVED -> docs/acceptance-criteria-detail.md
- `CLAUDE.md §7.1` :: U34 criteria 2–9 and 12–31 enumerated requirements :: MOVED -> docs/acceptance-criteria-detail.md
- `CLAUDE.md §7.1` :: U35 criterion 32 delivery and removal history :: MOVED -> docs/acceptance-criteria-detail.md
- `CLAUDE.md §7.2` :: U36 build, lint, audit and suite-composition detail :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §7.2` :: U37 achievable-state numeric examples and projection rationale :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §7.2` :: U38 shutter mechanics and frame-subject incident :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §7.2` :: U39 backend launcher assertions and routing matrix :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §7.2` :: U40 Stop-chain inventory and incidents :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §7.2` :: U41 preflight loop measurement :: MOVED -> docs/rule-corpus-audit.md
- `CLAUDE.md §7.2` :: U42 screenshot replay measurements and rejected shortcut :: MOVED -> docs/picture-check-levers.md
- `CLAUDE.md §7.2` :: U43 red-run waiver and throttle-probe mechanics :: MOVED -> scripts/verify/README.md
- `CLAUDE.md §9` :: U44 closing sequence implementation and history :: MOVED -> docs/batch-owner-runbook.md
- `CLAUDE.md §9` :: U45 closing-freeze procedure :: MOVED -> docs/batch-owner-runbook.md
- `MEMORY.md` :: U46 ended Sol-default entry :: DROPPED -> user ruling 20.08.2026: delete entries marked ENDED
- `MEMORY.md` :: U47 dead halves of Fable and provider-volume entries :: DROPPED -> user ruling 20.08.2026: delete DEAD and ended clauses while keeping live hooks
- `MEMORY.md` :: U49 solved parallel-session incident :: MOVED -> docs/batch-singleton-analysis.md
- `MEMORY.md` :: U50 corrected WebGPU headless detail :: MOVED -> ~/.claude/projects/-workspace-hoa/memory/webgpu-testable-headless.md
- `MEMORY.md` :: U51 findings-carrier path derivation and workflow :: MOVED -> ~/.claude/projects/-workspace-hoa-/memory/findings-carrier.md
- `MEMORY.md` :: U52 project-path index duplicate :: COVERED -> path-scope-guard
- `MEMORY.md` :: U52 container-work index duplicate :: COVERED -> container-ask-guard
- `MEMORY.md` :: U52 chat-timestamp index duplicate :: COVERED -> timestamp-guard
- `MEMORY.md` :: U52 board-card index duplicates :: COVERED -> dashboard-card-topic-guard
- `MEMORY.md` :: U52 queue and bundle index duplicates :: COVERED -> queue-order-guard + bundle-first-guard
- `MEMORY.md` :: U52 preparation index duplicate :: COVERED -> prep-guard
- `MEMORY.md` :: U52 retrospective index duplicate :: DROPPED -> user ruling 04.12.2026: retro-currency-guard switched off with the Stop-hook simplification; the retrospective is refreshed by hand
- `MEMORY.md` :: U53 effort-high-for-implementation hook :: MOVED -> ~/.claude/projects/-workspace-hoa/memory/effort-high-for-implementation.md
- `MEMORY.md` :: U53 remaining second copies of project policy rules :: DROPPED -> user ruling 20.08.2026: project CLAUDE.md is their single binding copy
- `MEMORY.md` :: U54 batch-owner and board-operation hooks :: MOVED -> docs/batch-owner-runbook.md
- `MEMORY.md` :: U56 detail beyond each surviving one-line hook :: MOVED -> ~/.claude/projects/-workspace-hoa/memory/
- `MEMORY.md` :: U57 regrowth prevention and entry-length ceiling :: COVERED -> doc-budget-guard
- `MEMORY.md` :: U58 review and compaction provenance :: MOVED -> docs/rule-corpus-audit.md
- `global-CLAUDE.md` :: U59 cross-project adaptable-defaults caveat :: DROPPED -> user ruling 20.08.2026: this repository is the only reader
- `global-CLAUDE.md` :: U60 invariant assertions and transient-failure rule :: MOVED -> CLAUDE.md
- `global-CLAUDE.md` :: U61 work-order durability duplicate :: COVERED -> tasks-spec-guard
- `global-CLAUDE.md` :: U61 commit and documentation duplicates :: COVERED -> rule-echo-guard
- `global-CLAUDE.md` :: U62 progress-board duplicates :: COVERED -> dashboard-guard
- `global-CLAUDE.md` :: U63 model-diverse review rule :: MOVED -> CLAUDE.md
- `global-CLAUDE.md` :: U63 phased release QA rule :: MOVED -> docs/maximum-qa.md
- `global-CLAUDE.md` :: U63 fan-out budget rule :: MOVED -> ~/.claude/projects/-workspace-hoa/memory/workflows-token-budget.md
- `global-CLAUDE.md` :: U64 judgment, confirmation and faithful-reporting rules :: MOVED -> CLAUDE.md
- `CLAUDE.md §budgets` :: U66 every cut lands with its twin and lowered ceiling :: COVERED -> rule-echo-guard + doc-budget-guard
