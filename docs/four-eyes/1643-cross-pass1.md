cross-review: the material budget is 200000 characters per round; this range has 640796 characters of outstanding material.
  e634a0d has 2 RUNNABLE PASSES over the END-STATE FILE SET's reviewable material, cut by independent reviewer and then by size:
  pass 1/2 → cross lane reviewer GPT-6.2 Sol; 182343 characters; end state e634a0d; files docs/backlog.md, scripts/ci-status-guard-core.mjs, scripts/ci-status-guard-core.test.mjs, scripts/ci-status-guard.mjs, scripts/ci-status-guard.test.mjs
    node scripts/cross-review.mjs --sha e634a0df5db7d91ab28ca4401a049438c5cccc5f --since 3a7c14fba60b77997cc521bda540892f7b3df7c0 --reviewer cross --brief "<what to judge>" --pass 1
  pass 2/2 → cross lane reviewer GPT-6.2 Sol; 151939 characters; end state e634a0d; files scripts/dashboard-guard-core.mjs, scripts/dashboard-guard-core.test.mjs, scripts/timestamp-guard-core.mjs
    node scripts/cross-review.mjs --sha e634a0df5db7d91ab28ca4401a049438c5cccc5f --since 3a7c14fba60b77997cc521bda540892f7b3df7c0 --reviewer cross --brief "<what to judge>" --pass 2
  Coverage plan: 100% planned coverage (8/8 changed files); nothing dropped.
cross-review: asking GPT-6.2 Sol (effort medium) to review e634a0d …
  material: 182989 characters of diff and file content (3a7c14f..e634a0d, pass 1/2)
--- GPT-6.2 Sol said ---
- **P1 — Stop can release a wait that no observer covers.** `observed` accepts any pending record with a wake token. `reconcileCiWait()` retains an unmatched pending record and persists only one wait, while `observeDurableWait()` polls only that record’s SHA. If A is already being watched and B is the current gating wait, Stop releases on A’s token. B can turn red while A remains pending without waking a successor for B. Require coverage for every gating wait before releasing Stop. [Release predicate](/workspace/hoa/scripts/ci-status-guard.mjs:779) · [Wait reconciliation](/workspace/hoa/scripts/ci-status-guard-core.mjs)

- **P1 — A wake token does not establish observer liveness.** `gatherCiStatusInputs()` sets `observed` before calling `startWaitObserver()` and ignores the result. If no observer is alive and starting one fails, `main()` still suppresses the rejection. Require a live observer or a confirmed claim for the matching wait. The backlog’s promise that unobserved waits still block is therefore inaccurate. [CI guard](/workspace/hoa/scripts/ci-status-guard.mjs:779) · [Backlog](/workspace/hoa/docs/backlog.md:2647)

- **P2 — The wrapper test checks source text.** It matches the token predicate and ternary without exercising the Stop decision. The core test does execute the sweep and confirms that a blocking red found in the same sweep wins over a wait. Add behavioral wrapper coverage for a failed observer launch, an unrelated token, and multiple pending refs. [Wrapper test](/workspace/hoa/scripts/ci-status-guard.test.mjs:19) · [Core test](/workspace/hoa/scripts/ci-status-guard-core.test.mjs:903)

RECEIPT: e6ec1a68e9cdafda
VERDICT: do-not-merge
EVIDENCE: Statically checked all four CI files and the complete backlog patch. The sweep preserves detected blocking reds and leaves its preflight decision intact, but Stop can release without a live observer covering the gating wait. Both switch-offs record what, why, and how to veto. Board and header implementation are in pass 2.
--- end of review ---

cross-review: GPT-6.2 Sol (cross lane, effort medium) reviewed e634a0d → do-not-merge (PASS 1/2 — 5 file(s) of a range too large for one round)
  Statically checked all four CI files and the complete backlog patch. The sweep preserves detected blocking reds and leaves its preflight decision intact, but Stop can release without a live observer covering the gating wait. Both switch-offs record what, why, and how to veto. Board and header implementation are in pass 2.

Coverage: PARTIAL REVIEW — 62% of changed files (5/8); block 1/2.
  files read whole: scripts/ci-status-guard-core.mjs, scripts/ci-status-guard-core.test.mjs, scripts/ci-status-guard.mjs, scripts/ci-status-guard.test.mjs
  oversized files read as complete diff only: docs/backlog.md
  opaque bodies declared, with their complete diff read: none
  files split across blocks: none
  assigned to other blocks, not dropped: scripts/dashboard-guard-core.mjs, scripts/dashboard-guard-core.test.mjs, scripts/timestamp-guard-core.mjs
  dropped: none

Record it (the model named is the one that actually ran):
  node scripts/mechanism-review.mjs --record e634a0df5db7d91ab28ca4401a049438c5cccc5f --model "GPT-6.2 Sol" --verdict do-not-merge --evidence "Statically checked all four CI files and the complete backlog patch. The sweep preserves detected blocking reds and leaves its preflight decision intact, but Stop can release without a live observer covering the gating wait. Both switch-offs record what, why, and how to veto. Board and header implementation are in pass 2." --mode review --point 1643 --pass 1/2 --pass-files "docs/backlog.md,scripts/ci-status-guard-core.mjs,scripts/ci-status-guard-core.test.mjs,scripts/ci-status-guard.mjs,scripts/ci-status-guard.test.mjs"

  This record clears the listed files at e634a0d; unchanged files stay cleared, and node scripts/mechanism-review.mjs --list shows the remaining file debt.
