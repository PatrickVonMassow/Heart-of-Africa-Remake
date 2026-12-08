# Claude load baseline

Seven days ending at the authoring commission, from **2026-11-30 21:46:23 UTC** inclusive to **2026-12-07 21:46:23 UTC** exclusive. Call, token, and rework measurements come from the available Claude transcripts. Landings are distinct feature points identified by first-parent merges on `main`. Existing browser run receipts supplement the transcript evidence for the landing class.

```sh
node scripts/measure-task-cost.mjs \
  --since 2026-11-30T21:46:23Z \
  --until 2026-12-07T21:46:23Z \
  --phase baseline
```

The scan covered 2,514 transcript files. It recorded **7,513 main-session calls** at a mean context of **94,460.60 tokens**. Those calls read 699,331,452 cached tokens, wrote 10,336,011 cache tokens, and emitted 2,601,815 output tokens.
The headline includes 1,438 calls outside attributed landed work. Other Claude sessions contributed 71 calls.

### Replay fingerprints

The review replay reproduced the published figures, including the 24 render and 10 infra/doc landings. Run the command with `--json` and compare its `inputs` to check for source drift.

| Input | Files | SHA-256 |
| --- | ---: | --- |
| Transcripts | 2,514 | `3fe8ceebc55ba5b3d88840a0435b6cfd88919000c37342a3c93f1c4e18621053` |
| Browser run records | 3,425 | `e45694023b4895bc125bba8e82d113fc0377fa493e1e55a6bd560304107874a8` |
| Merge history returned by Git | — | `dfd3af621e3b653ec5d3c38ca15981667ae64f88b5044e3b4197a059d1488d27` |
| Usage readings (empty array) | — | `4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945` |

File fingerprints hash the JSON array of relative filename and byte-digest pairs, sorted by filename. The other fingerprints hash the JSON arrays the report uses. The file digests cover complete files, so an append outside the report window can change a digest while leaving the figures intact. A replay still requires access to the underlying inputs.

### Landed points

| Cohort | Landed | With main-session calls | With review receipts |
| --- | ---: | ---: | ---: |
| Overall | 34 | 34 | 24 |
| Render | 24 | 24 | 18 |
| Infra/doc | 10 | 10 | 6 |

| Metric per landed point | Overall median / mean | Render median / mean | Infra/doc median / mean |
| --- | ---: | ---: | ---: |
| Main-session calls | 140 / 178.68 | 190 / 207.25 | 91.50 / 110.10 |
| Mean context tokens per call | 89,627.53 / 90,550.51 | 91,430.09 / 91,365.61 | 88,548.56 / 88,594.26 |
| Cache-read tokens | 12,540,273.50 / 16,342,105 | 16,015,767 / 19,039,280.17 | 8,397,772 / 9,868,884.60 |
| Cache-write tokens | 216,879.50 / 246,427.35 | 271,507 / 274,064.54 | 112,595 / 180,098.10 |
| Output tokens | 51,380.50 / 61,020.79 | 62,290.50 / 70,112 | 28,671 / 39,201.90 |
| Observed rework rounds | 0 / 0.21 | 0 / 0.21 | 0 / 0.20 |
| Context growth in tokens | 53,031.50 / 60,806.97 | 69,485 / 68,327.17 | 41,933.50 / 42,758.50 |

### Main-session cache writes

The recorded lifetime counters cover all 10,336,011 cache-write tokens in this window. All were recorded as one-hour writes.

| Inferred cause | Tokens | Share |
| --- | ---: | ---: |
| Session start | 2,286,673 | 22.12% |
| Model switch | 0 | 0% |
| Pause beyond one hour | 342,150 | 3.31% |
| Toolset change | 62,505 | 0.60% |
| Unattributed | 7,644,683 | 73.96% |

**Plan quota and cross-lane reserve** had no readings in this window.

## How to read the figures

- A call is a folded Claude assistant response with provider usage. The fold counts each response once across streamed blocks and places it at the timestamp of its first recorded usage block. Context is fresh input plus cache-read and cache-write input tokens. The headline, point costs, growth and cache-write shares use top-level Claude sessions. The report counts other Claude calls separately.
- A point includes its attributed calls inside the phase window through its merge. The shared point attribution uses branch, worktree and command evidence, with nearby calls in the same session carried from identified points. The headline includes unassigned calls and work that did not land in the window. Per-class means give each point equal weight. Add `--json` for the individual point rows and sample sizes. Set `MEASURE_TRANSCRIPTS_DIR` to replay a copied transcript archive.
- A render landing has a completed browser run bound to a landed branch commit, or a successful transcript image read with direct point evidence. Browser evidence comes from transcript receipts and existing `local/verify-logs/*.run.json` records in the shared checkout. The `infra/doc` cohort is the remaining landings, so missing verification evidence can affect the class counts.
- Observed rework counts distinct candidates with successful `merge-with-fixes` or `do-not-merge` review receipts. A receipt joins through the branch commit history or an explicit point in the recorded review command. These figures are lower bounds because some reviews, especially of discarded candidates, lack a joinable receipt.
- Context growth is the largest first-to-last context change across a point's uninterrupted main-session episodes with at least two calls. Only consecutive calls attributed to the same point in the same session form an episode. The median gives a size for the voluntary handover trial at point boundaries.
- Cache-write shares are fractions of cache-write tokens. A session start or model ID change takes precedence for the whole call. For other calls, the report attributes the five-minute and one-hour portions to a pause when the gap since the preceding call exceeds their recorded lifetime. The gap suggests expiration. Remaining tokens go to a recorded toolset change if present, or to unattributed. The preceding call can fall before the window.

## Measuring a later phase

Run the same command with the later interval and a label, such as `--phase sol-driven-suites`. The label names the selected time window. Pair the same duration and landing classes when comparing windows. Measure overlapping changes together, including bookkeeping bundling with terse output and polling changes that share a window. Keep Sol-driven suites in their own measurement phase. The package target is roughly one-third less weekly Claude plan consumption.

The report accepts optional manual readings from `local/usage-readings.json` in the shared checkout or a path passed to `--usage-readings`. Each object has an ISO timestamp `at`, Claude's weekly **remaining** percentage `claudeWeeklyPct`, the OpenAI reserve percentage `openaiReservePct`, and the upcoming Claude reset timestamp `resetAt`. If the plan display shows used percentage, enter 100 minus that value.

The Claude drop is the first reading minus the last within the latest observed reset cycle in the interval, in percentage points. Reset timestamps may differ by up to one minute as long as the last reading precedes the earlier recorded reset. A window that spans a reset reports the latest cycle's measured drop. The OpenAI reserve delta uses the last two readings independently. A missing file or an empty interval prints **no readings**. A single reading reports the available levels.

## Connector removal

On 2026-12-08 the claude.ai connectors Strava, Google Drive, Gmail and Google Calendar were disabled for this project through `disabledMcpServers` in the `/workspace/hoa` entry of the user-level `.claude.json` (outside the repository). Two fresh headless sessions on the same `main` commit (`d6161e718`), prompt "Reply with the single word ok. Use no tools.", measured the first call's context (transcripts `d9a413be` enabled, `d4fbbd3f` disabled; the disabled one still lists the Claude Docs tools):

| Connectors | First-call context | Connector tool names in transcript |
| --- | ---: | --- |
| enabled | 43,411 tokens | present |
| disabled | 41,744 tokens | absent |

The first-call context shrank by **1,667 tokens (3.8 %)**. Later calls were not measured; the connector listings belong to the session prefix, so a similar saving per call is expected, not proven. Re-enable a connector by removing its name from that list.
