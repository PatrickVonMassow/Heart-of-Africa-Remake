# Context fence: reading of the observe record (point 932, 09.12.2026)

Source: `.claude/context-fence-observations.jsonl` (local, untracked), 66,947 calls
from 20.08.2026 to 09.12.2026. A line is written only when the ceiling admission
finds a call that does not fit below the 150,000-token ceiling after pending debits
and the handover reserve, so nearly every line (66,542) is a call an armed fence
would have denied.

| Window | Calls an armed fence would deny | Sessions | Sessions at/over 150k | Calls at/over 150k | Session peak p50 / p90 / max |
|---|---|---|---|---|---|
| all (20.08.-09.12.) | 66,542 | 1,503 | — | — | 139,984 / 264,162 / 795,257 |
| last 30 days | 6,765 | 446 | 51 | 589 | 130,627 / 151,636 / 249,076 |
| last 7 days | ~1,000 | 81 | 9 | 152 | 127,731 / 151,144 / 194,853 |

Would-deny calls by kind in the last 7 days: bash 960, browser-suite 27, write 10,
delegated-ask 2, fast-gate 2. By session class over the whole record: batch-owner
1,210 sessions, subagent 196, attended 60.

## Decision

The default stays `observe`. The denials are mostly finishing calls (shell reads,
commits, the boundary itself); an armed admission would leave a session past the
ceiling unable to hand over. Stopping new work past the mark is already done by the
handover brake (122,000 tokens), which is armed whenever the launcher is armed.

Arming condition, recorded beside `CONTEXT_FENCE_MODE_DEFAULT` in
`scripts/context-watermark-core.mjs`: the admission exempts finishing and boundary
calls the way the brake does, and seven consecutive days of the observe record show
no call at or above the ceiling.

## Side observation

`node scripts/context-incidents.mjs --trend` reported 0 overshoots for the same
7 days in which 9 sessions reached the ceiling in this record. The incident series
counts only sessions that take a boundary, so it undercounts (its own output says
so). Filed in `docs/backlog.md`.
