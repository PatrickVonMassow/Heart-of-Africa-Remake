# Context fence: reading of the observe record (point 932, 09.12.2026)

Source: `.claude/context-fence-observations.jsonl` (local, untracked), 66,947 calls
from 20.08.2026 to 09.12.2026. The file holds two row kinds: ceiling rows (with
`callKind`), written when the ceiling admission finds a call that does not fit below
the 150,000-token ceiling after pending debits and the handover reserve, and
handover-brake rows (with `brake`, no `callKind`, 629 over the whole record). Nearly
every line (66,542) is a call an armed fence or brake would have denied.

| Window | Calls an armed fence would deny | Sessions | Sessions at/over 150k | Calls at/over 150k | Session peak p50 / p90 / max |
|---|---|---|---|---|---|
| all (20.08.-09.12.) | 66,542 | 1,503 | — | — | 139,984 / 264,162 / 795,257 |
| last 30 days | 6,765 | 446 | 51 | 589 | 130,627 / 151,636 / 249,076 |
| last 7 days | ~1,000 | 81 | 9 | 152 | 127,731 / 151,144 / 194,853 |

Re-measured 09.12.2026 01:41 over the trailing 7 days: 1,025 rows, of them 1,008
ceiling rows (bash 967, browser-suite 27, write 10, delegated-ask 2, fast-gate 2) and
17 brake rows (Bash 15, Write 1, Edit 1). The Bash calls are not classified by
purpose, so the record does not say how many were finishing or boundary calls. By session class over the whole record: batch-owner
1,210 sessions, subagent 196, attended 60.

## Decision

The default stays `observe`. The ceiling admission has no exemption for finishing
or boundary calls, and the record shows sessions past the ceiling every day, so an
armed admission could leave such a session unable to hand over. Stopping new work past the mark is already done by the
handover brake (122,000 tokens), which is armed whenever the launcher is armed.

Arming condition, recorded beside `CONTEXT_FENCE_MODE_DEFAULT` in
`scripts/context-watermark-core.mjs`: the admission exempts finishing and boundary
calls the way the brake does, and seven consecutive days of ceiling rows show no
call at or above the ceiling. Those seven days count only with coverage evidence: at
least one ceiling or brake row from a batch-owner session on each day, because the
append is best-effort and a paused batch passes every call without writing.

## Side observation

`node scripts/context-incidents.mjs --trend` reported 0 overshoots for the same
7 days in which 9 sessions reached the ceiling in this record. The incident series
counts only sessions that take a boundary, so it undercounts (its own output says
so). Filed in `docs/backlog.md`.
