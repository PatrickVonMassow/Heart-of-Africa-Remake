# Low preset on the very slow PC

## Frame-aligned F8 attribution

Both captures used Chrome 140, WebGPU on Intel Gen 8, 1536 × 864 CSS pixels,
native DPR 1.25 and low render DPR 0.80. Both are aborted full-budget runs.
`local/sehrLangsamerPC2.json` (build `e503fac`) contains three low rows.
`local/sehrLangsamerPC3.json` (build `c287381`, with frame alignment) ended
after 216 seconds with only the two standing rows. The export does not say why
it stopped or whether driving reached settling or sampling.

All timings are milliseconds. CPU subdivisions are medians using the same
frame subset as the reported CPU median. GPU pass columns are means over the
timed frames. FPS comes from the median interval between frame starts.

| Capture | Low phase | Frame median / p95 / max | FPS | CPU median | CPU update / scene / post | GPU median | `output` / `canvas` | GPU frames |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| PC2 | Savanna standing | 58.2 / 87.1 / 215.9 | 17.2 | 50.9 | — | 29.36 | 28.51 / 2.04 | 76 |
| PC2 | Desert standing | 43.0 / 182.8 / 9520.8 | 23.3 | 29.8 | — | 28.57 | 42.00 / 2.49 | 61 |
| PC2 | Savanna driving | 262.4 / 506.4 / 7758.6 | 3.8 | 26.2 | — | 118.55 | 122.97 / 4.37 | 39 |
| PC3 | Savanna standing | 165.4 / 504.6 / 587.7 | 6.0 | 22.5 | 14.3 / 7.5 / 0.5 | 164.56 | 159.89 / 1.45 | 150 |
| PC3 | Desert standing | 216.2 / 625.4 / 9724.8 | 4.6 | 12.4 | 6.1 / 5.9 / 0.4 | 217.38 | 182.41 / 24.50 | 150 |

- **Driving GPU increase.** In PC2, the driving increase appears mainly in
  `output`. This is the scene pass into the render target named `output` by
  Three's `PassNode`. The final draw to screen is `canvas` (see
  [sceneFrame.ts](../src/render/sceneFrame.ts) and
  [benchmarkPasses.ts](../src/systems/benchmarkPasses.ts)). PC3 confirms that
  scene rendering dominates standing GPU time, but has no driving row to
  explain the increase with motion. PC2 captures only part of each phase's
  GPU sample. The builds and readback coverage differ, so the two standing
  comparisons cannot isolate a regression or identify a costly scene group.
- **Standing CPU.** The 50.9 ms savanna CPU median did not recur. PC3 places
  most savanna CPU time before scene submission. Desert splits roughly evenly
  between updates and scene submission. The update bucket covers frame work
  collectively and the report has no per-system breakdown. Each sampled
  standing frame in PC3 recorded zero terrain upload bytes and constant
  dressing bytes (222,976 savanna, 242,816 desert). Those counters measure
  writes to the tracked buffers, so they cannot assign CPU time to a system.
- **Multi-second stalls.** Desert interval 65 spans 9724.8 ms with 12.8 ms
  of CPU work and 234.7 ms of GPU passes on frame 65. Interval 66 spans
  2853.5 ms with 11.7 ms CPU and 187.6 ms GPU. Upload counts stay at the
  phase's usual values. The stall is visible in the frame cadence and
  remains unattributed by the render callbacks and GPU timestamps. Those
  timestamps measure pass execution and omit queue wait and presentation.
  PC2's driving stall has no frame-aligned evidence.

In PC3, only 24 of 149 savanna-standing intervals and 19 of 149
desert-standing intervals are faster than 30 fps. Respectively, 124 and 129
are slower than 20 fps. Driving and the full-run target remain unverified.

## Same-build standing comparison

Both historical builds polled for timestamp readbacks per frame, with one
resolve in flight at a time. The older build used the last frame in each
resolved batch. The newer build retains the available pass timings for each
sampled frame ID and counts buffer uploads during the low travel sample.
The historical medians therefore describe different sets of GPU frames.

On the Intel Gen 8 PC, open the same build with each query below and run F8
from a fresh reload, with the tab in the foreground and the same Chrome
version, viewport and DPR. Download the JSON for each run. Each mode uses
the same scene, fixed timestep, settle count and sample count.

| Query | GPU timestamps and readback | Upload counting |
|---|---|---|
| `?benchCapture=full` | On | On for sampled low travel |
| `?benchCapture=timestamps-only` | On | Off |
| `?benchCapture=off` | Off | Off |

The export records `captureMode`. Compare wall frame intervals and CPU time
for the two standing rows in all three modes. Compare GPU medians and sample
coverage in the first two modes to check the effect of upload counting.
The off run has no GPU durations, so its frame cadence measures the practical
effect of enabling GPU timestamp capture, including query writes and readback.
Repeat in reverse order if the difference varies across runs. If a sweep
stops, include the visible phase, the reason if known and the partial report.

The three same-build Intel Gen 8 WebGPU captures from 7 December 2026 cover
all three modes.

| Capture | Mode |
|---|---|
| `local/sehrLangsamerPC4.json` | Full |
| `local/sehrLangsamerPC4TimestampsOnly.json` | Timestamps only |
| `local/sehrLangsamerPC4BenchCaptureOff.json` | Off |

Across the three captures, low savanna standing stays at 6.0–6.7 fps and
low desert standing stays at 5.4–6.0 fps. The GPU `output` pass takes about
142–157 ms in the timestamp-enabled captures. The off capture has no GPU
timings by design. Turning capture off leaves the standing slowdown in
place, ruling out capture as its cause. Desert draws roughly one third of
savanna's triangles at comparable cost, which points to per-pixel work.
The low-preset diagnosis measures which scene and rendering changes reduce
that cost.

## One-pass low-preset diagnosis

The 9 December capture, `local/sehrLangsamerPC5.json` (build `7412602`),
ended after 239 seconds in the savanna-standing DPR 0.4 sample. A single
20,411 ms frame tripped the 20,000 ms no-frames watchdog. The run did not
lose its device. It recorded 39 gaps above 500 ms, including earlier
intervals of 12.1, 8.5, 8.3 and 7.9 seconds. Thirteen probes returned rows,
all in savanna-standing.

The low baseline was GPU-bound at 5.8 fps, with a GPU median of 173 ms and
a CPU median of 16.6 ms. These are the measured GPU savings against it.

| Probe | GPU ms saved |
|---|---:|
| Hide sea | 118 |
| Flat sea | 99 |
| DPR 0.5 | 88 |
| Flat terrain | 84 |
| DPR 0.6 | 70 |
| Hide sky | 48 |
| Hide rivers | 29 |
| Hide landmarks | 15 |
| Hide terrain | 1 |

Variation between rows was about ±10 ms. Hiding natural sites cost 10 ms
more than baseline. Hiding terrain leaves the sea plane to fill those pixels,
while flattening terrain removes shader work. The sky dome shades the whole
screen first at render order −10. The 720-unit transparent sea plane extends
beyond the visible terrain, disables depth writes, and runs several fractal
and Worley noise calls per pixel. The DPR and flat-material results point to
per-pixel shader cost and make overdraw a candidate for direct measurement.

On the Intel Gen 8 PC, open the game in Chrome with WebGPU and press
**Shift+F8** from the running 3D view. Keep the tab in the foreground. The
progress panel shows the current phase, probe and remaining time. Download
the JSON at the end, or press Esc to stop and download the completed probes.
If the tab closes during the run, reopen the same game origin with
`?lowDiagnosis=report` to retrieve its last saved checkpoint.

The extended run takes about 2–2.5 hours on the Intel Gen 8 PC. The run on
9 December 2026 took 142 minutes and sampled 60 frames per probe after settling.
Each phase ranks the probes by median frame time saved against its own
low-preset baseline. The table gives measured FPS and CPU and GPU deltas.
The rows include the counts above 30 fps and below 20 fps, and the report
records frame gaps above 500 ms. Read GPU times alongside wall cadence when
a probe reaches the display's refresh limit. A probe that times out waiting for scene geometry or pipelines records a
failed attempt. Only ready samples contribute to savings or the best result.

The canvas-post probe keeps the scene target and a raw copy to the canvas
while skipping grading, vignette and the output color transform. The
empty-scene probe keeps the ordinary target and canvas path with the scene
hidden. Cairo has its own buildings and figures probes. Its port layout has
no separate local river draw.

## Extended Intel Gen 8 capture

The completed WebGPU run on build `7307dcf` saved 491 rows.
Of those, 275 were flagged for readiness, including 101 of 151 in savanna
standing and 96 of 148 in savanna driving. Some of those rows drew the same
triangle count as the hide-sea control or drew only 1,217 triangles. Peak
probe FPS from those rows cannot establish the target.

In ready rows, flat sea measured about 42 ms GPU in desert standing and
35 ms in savanna driving. Flat terrain measured about 41 and 36 ms there,
respectively. The original low baselines measured about 102 and 108 ms.
In Cairo, hiding buildings brought draw calls down to about 212 and CPU
time to about 24 ms. The longest detailed gap marked as compiling was
19.8 s. The report retains 128 detailed gaps out of 473 recorded.

The low preset combines the simpler sea and terrain materials, fewer cloud
noise octaves, a 0.5 DPR cap and batched settlement buildings. It warms
mounted scene pipelines before player movement. Run the normal **F8**
benchmark on the Intel Gen 8 PC to verify cadence in the three travel
phases and Cairo.

## Proposed split

1. **Low scene GPU cost.** Use the dedicated low-preset diagnosis on the
   Intel Gen 8 PC to compare scene and rendering changes against the low
   baseline in each travel phase and in Cairo.
2. **Low standing CPU.** Profile the standing update and scene-submit
   callbacks on the same PC. Identify which systems account for the measured
   CPU time and whether the older 51 ms median can be reproduced.
3. **Low multi-second frame gaps.** Record a browser performance trace with
   frame boundaries, main-thread tasks, GPU scheduling and presentation
   around the desert stall, then check driving for the same signature.
   Record the stop reason and the phase or stage if F8 aborts again.

The captures support this diagnostic split. Production changes need a
specific measured cause. The deciding check is a full F8 rerun on the same
PC after the fixes, with low mostly above 30 fps and rarely below 20 fps in
all three travel phases.
