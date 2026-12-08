cross-review: the material budget is 200000 characters per round; this range has 4022140 characters of outstanding material.
  It fits in one round.
  pass 1/1 → cross lane reviewer GPT-6.2 Sol; 196989 characters; end state 0cc5e33; files .claude/mechanism-reviews.jsonl, docs/backlog.md, scripts/ci-status-guard-core.mjs, scripts/ci-status-guard-core.test.mjs, scripts/ci-status-guard.mjs, scripts/ci-status-guard.test.mjs
    node scripts/cross-review.mjs --sha 0cc5e336a3f43eab169f2c40dc0a88df3763e353 --since 990651abbc547ff8f92bfbf64230206aea5b2140 --reviewer cross --brief "<what to judge>"
  DROPPED INTERMEDIATE STATES: .claude/mechanism-reviews.jsonl — 1 state was superseded within the range; the current file remains once.
  Coverage plan: 100% planned coverage (6/6 changed files); nothing dropped.
cross-review: asking GPT-6.2 Sol (effort medium) to review 0cc5e33 …
  material: 195741 characters of diff and file content (990651a..0cc5e33, pass 1/1)
--- GPT-6.2 Sol said ---
- **The Stop hook drops report-only observations before checking the sweep.** `scripts/ci-status-guard.mjs:798` filters out `disposition === 'report'`. A live observer for one gating wait can therefore release Stop beside a freshly observed pending or failed report-only ref. The predicate tests supply observations directly and miss this wrapper behavior.
- **The cached-failed skip is reachable while `waitOnly` holds.** In `scripts/ci-status-guard-core.mjs`, the cached-failed branch reaches `if (!recheck) continue` for a settled charged red or a stood-down red cached with `reason: null`. Neither sets `block` or records an observation. A second ref can supply the sole observed wait and allow Stop to release, even though the same red would prevent release on a fresh sweep. The cached-pending branch has a similar gap. Once a cached wait exceeds its budget, it skips the ref without adding to `failedOpen`, so another ref’s wait can release Stop.
- **Existing pending cache entries can bypass the raw-run count.** The cached-pending branch still reads `pendingCount: entry.pendingCount ?? null`. Before this commit, two same-named pending runs were cached as `pendingCount: 1`. Until that entry expires, a matching live observer can still release Stop. The new same-name test covers fresh classification only.

RECEIPT: 61931b94bf26aed5
VERDICT: do-not-merge
EVIDENCE: Statically checked all six supplied diffs and all four full CI files, including the behavioral async-error test. Found release bypasses through report filtering, cached skips, and old pending counts. Tests were not run.
--- end of review ---

cross-review: GPT-6.2 Sol (cross lane, effort medium) reviewed 0cc5e33 → do-not-merge (SCOPED PASS — 6 end-state file(s))
  Statically checked all six supplied diffs and all four full CI files, including the behavioral async-error test. Found release bypasses through report filtering, cached skips, and old pending counts. Tests were not run.

Coverage: PARTIAL REVIEW — 100% of changed files (6/6); block 1/1.
  files read whole: scripts/ci-status-guard-core.mjs, scripts/ci-status-guard-core.test.mjs, scripts/ci-status-guard.mjs, scripts/ci-status-guard.test.mjs
  oversized files read as complete diff only: .claude/mechanism-reviews.jsonl, docs/backlog.md
  opaque bodies declared, with their complete diff read: none
  files split across blocks: none
  assigned to other blocks, not dropped: none
  dropped: none

Record it (the model named is the one that actually ran):
  node scripts/mechanism-review.mjs --record 0cc5e336a3f43eab169f2c40dc0a88df3763e353 --model "GPT-6.2 Sol" --verdict do-not-merge --evidence "Statically checked all six supplied diffs and all four full CI files, including the behavioral async-error test. Found release bypasses through report filtering, cached skips, and old pending counts. Tests were not run." --mode review --pass 1/1 --pass-files ".claude/mechanism-reviews.jsonl,docs/backlog.md,scripts/ci-status-guard-core.mjs,scripts/ci-status-guard-core.test.mjs,scripts/ci-status-guard.mjs,scripts/ci-status-guard.test.mjs"

  This record clears the listed files at 0cc5e33; unchanged files stay cleared, and node scripts/mechanism-review.mjs --list shows the remaining file debt.
board heartbeat: no now-card could be read from the board — it is not being carried
