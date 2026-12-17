# Triage status (handover note)

- Blind prompt: `blind-prompt.md` (identical for both halves).
- Half B (GPT-6.2 Sol, `codex exec -s read-only`): done 17.12.2026 11:06,
  output `local/triage-1673/half-B.json` (72 entries, order of 104). It reported
  commit 2bef9f2 instead of the worktree head; inputs differ from the head only
  in the position of this point in TASKS.md.
- Half A (Opus 5.5, headless `claude -p`): first run 10:57 was blocked by the
  project's Stop hooks (no JSON); rerun 11:18 with `--safe-mode`, output
  `local/triage-1673/half-A.json`.
- Next: copy both halves into this folder, `node scripts/blind-merge.mjs --a A --b B`,
  write the union (merger: no untainted model while the scarce lane is OFF, so the
  recorded two-model fallback applies), count, then apply to TASKS.md, backlog and
  docs/tasks-archive.md, and record the evidence named in the point.
