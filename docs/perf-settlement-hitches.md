# CPU hitches while standing in Cairo

The settlement resource tracker used to walk every recorded material and its
Three.js shader graph in one frame every 30 frames. Its job is to find maps and
texture nodes changed after the first draw so the settlement can free them
when the player leaves.

A targeted CDP CPU profile on the workstation's WebGPU compatibility lane
used Cairo, the F8 benchmark's seed and day, the silent later-entry path,
a 1440 × 900 viewport and the R3F benchmark clock during sampling. Each
capture sampled the main thread at 200 µs for 28 seconds after an 18-second
wait following entry. Frame CPU spans used the benchmark's R3F before/after
effect boundaries. This diagnostic did not run the F8 sweep.

On the base revision, `PlaceReleaseTracker.frame` accounted for 59% of CPU
samples inside the slowest 5% of medium frames and 78% inside the slowest 1%.
The stack was `collectMaterialTextures` through Three.js node traversal.
Slicing only between materials left the node scan at 71% of samples inside
the slowest 1%, because a single shader graph could still overrun a slice.

The tracker now walks each distinct node in a material graph once per scan
and resumes any unfinished walk the next frame. The 2 ms budget is checked
after each node. It still captures resources on first draw, remembers maps
seen during the visit and collects current textures before disposing them
on exit.

| Capture | Frames | CPU median (ms) | CPU p95 (ms) | CPU p99 (ms) | CPU max (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Medium before | 274 | 18.2 | 38.8 | 103.1 | 111.1 |
| Medium after | 291 | 22.6 | 37.5 | 54.2 | 85.3 |
| High after | 249 | 23.0 | 44.4 | 67.6 | 80.6 |

After the change, the refresh peaked at 2.2 ms on Medium and 2.7 ms on High.
It spent 0 ms in each preset's four slowest frames. CPU p95 was 1.66× median
on Medium and 1.93× on High. The compatibility lane, dev build and profiling
overhead limit comparisons with the production benchmark on schnellerPC.

## Refresh cost in a repeat capture

A second 28-second Medium capture used Cairo on WebGPU compatibility at
1440 × 900 with a native DPR of 1.25, capped to 1 by the preset. The texture
refresh was timed separately inside the same R3F CPU span. It registered
nonzero time in 31 of 252 frames and averaged 0.21 ms per frame. The median
and p95 were 21.6 and 34.6 ms. Subtracting each frame's own refresh time
before taking the percentiles gave 21.5 and 34.6 ms.

A scan starts at most once per 30 frames and uses multiple slices only
until it finishes. The earlier 4.4 ms median increase compares separate
captures and its full cause is undetermined. Texture refresh does not explain
that rise. It accounts for 0.1 ms of the median in the repeat capture. A smaller
slice or a longer pause would delay detecting textures swapped out during
the visit, so the existing cadence and slice are retained.

## Residual slow frames

Repeat profiles used the same Cairo entry and frame clock for Medium and High.
Frames were also grouped by the renderer's pending and queued pipeline counts
at the end of the frame. The warm subset is a diagnostic of that counter only.
It does not apply the F8 triangle stability gate or reproduce its sample window.

| Capture | Frames | CPU median (ms) | CPU p95 (ms) | CPU p99 (ms) | CPU max (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Medium, all | 252 | 21.6 | 34.6 | 48.2 | 58.4 |
| Medium, zero pipelines pending or queued | 226 | 21.7 | 34.3 | 44.5 | 48.2 |
| High, all | 301 | 19.8 | 33.0 | 48.9 | 60.5 |
| High, zero pipelines pending or queued | 269 | 19.8 | 31.8 | 48.9 | 60.5 |

Direct timing of `NodeManager._createNodeBuilder`'s synchronous `build()` in
a subsequent High capture identified the late programs. In a 66.7 ms frame
with zero texture refresh, Three.js spent 30.6 ms on the `figure-masked`
color program and 9.8 ms on a `ShadowMaterial` program, both for `figure-body`
meshes. Three more figure shadow builds took 9.9–13.5 ms each on separate
frames. The figures' live morph targets contribute their attribute IDs to
Three.js's program cache key, so a warm shared material alone cannot cover all
figure geometry variants. The same trace found two first-use `walker-dust`
programs in one 29.3 ms frame, taking 6.9 ms together. The dust pool now enters
the render list once with zero instances, so its program can build on entry
before it needs to draw a puff. Subsequent empty frames omit it again. A
36-second High recapture after the change recorded both dust builds on the
zero-instance entry frame, at 3.9 and 3.0 ms, and no dust builds in the standing
sample. The recapture still reached 58.9 ms CPU overall and 41.7 ms on a frame
with an empty pipeline queue.

Among the slowest frames with an empty pipeline queue, the main recurring
stacks were Three.js draw submission (`_renderObjectDirect`, including node
and binding updates) and villager animation (`skinnedFigure` and the gait
pose solver). Cold `touchLevel` and `groundLevel` gait cache fills accounted
for 43 profiler samples in Medium's 48.2 ms frame. F8's standing window still
needs to measure those draw and animation costs.

## Figure warm-up recapture

The first scene draw after a rig mounts now submits its actual skinned meshes
with frustum culling disabled. A body hidden indoors enters both the color
and shadow passes with a zero draw count and its props hidden. The real
geometry and render targets preserve the morph-specific program keys. The
body's hierarchy, visibility and culling are restored before post-processing.
The warm-up runs once per rig without a time or batch budget.

Two WebGPU compatibility recaptures used the same Cairo entry, viewport,
benchmark clock, 18-second entry wait and synchronous node-builder timing.
CDP profiled for 36 seconds in each run. The first complete recorded R3F
frame began 18.6 seconds after entry on Medium and 22.9 seconds on High.
Each run built 17 `figure-masked` color programs and 17 `ShadowMaterial`
programs before the standing sample, with six of each on zero-count bodies.
The figure builds took 563 ms on Medium and 636 ms on High in aggregate
during entry. These totals include builds that previously happened on entry.

| Preset | Standing frames | CPU median (ms) | CPU p95 (ms) | CPU p99 (ms) | CPU max (ms) | Frames over 2× median | Of those, with program builds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Medium | 479 | 16.2 | 25.2 | 31.2 | 53.3 | 3 | 0 |
| High | 442 | 15.4 | 24.2 | 39.6 | 61.6 | 13 | 0 |

Neither standing capture recorded a synchronous node-program build. CPU p95
was 1.56× median on Medium and 1.57× on High. The remaining tails still
include villager animation, gait cache fills and draw submission. The
reviewer sweep and the faster PC run below are still needed to verify the
standing frame-time target.

## Reviewer sweep

The main-chain reviewer ran the full F8 sweep (`scripts/perf-f8-bench.mjs`)
on WebGPU against production builds of `main` 77e7f13b0 and the merged branch
147475c22, at 2752 × 1152 and DPR 1.25 on the workstation. This host reports
no GPU timer and runs slower than schnellerPC, so only the shape of the
distribution compares. Both reports had `readyTimeout: false` and no page
errors. CPU ms for Cairo `settlement-standing`:

| Preset | Build | Median | p95 | p99 | Max | p95 ÷ median |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Medium | main | 42.8 | 82.1 | 127.9 | 370.0 | 1.92 |
| Medium | branch | 44.5 | 69.3 | 88.3 | 92.3 | 1.56 |
| High | main | 44.3 | 80.8 | 469.1 | 518.9 | 1.82 |
| High | branch | 44.0 | 82.1 | 501.9 | 512.6 | 1.87 |

The half-second High tail also appears in `shadow-half` and, at about
350 ms, in `shadows-off` and `all-off` on both builds. It follows the
shadow setting change and predates this work; it is filed as a separate
finding. The WebGPU and WebGL 2 `walker-dust` and `inhabitants-glance`
captures show the first dust puff, the figures and their shadows without
pop-in.

## Live shadow switch profile

The follow-up profiled `0621a2ebd` on WebGPU compatibility at 2752 × 1152
and native DPR 1.25. Cairo stayed mounted while the shadow flags changed.
Playwright recorded the R3F before/after frame span, Three.js node-builder
calls, and native WebGPU allocation and pipeline calls. The table shows the
slowest CPU frame in the first 50 frames after each change.

| Change at High | Frame CPU (ms) | Synchronous node builds | Build time (ms) | Native texture allocation (ms) |
| --- | ---: | ---: | ---: | ---: |
| Full to half resolution | 35.6 | 0 | 0 | 0 |
| Shadows off | 602.3 | 37 | 510.7 | 0 |
| Shadows on at full resolution | 815.7 | 70 | 664.6 | 0.1 |

When shadows were re-enabled, the 56 native asynchronous pipeline requests
spent 8.1 ms on the CPU in that frame. The main cost was synchronous shader
node generation. Frames 6–50 stayed within 37 ms after the off switch and
29 ms after re-enabling shadows. The actual Low-to-High preset change peaked
at 942.0 ms, including 760.9 ms in node builds. A resolution-only switch
preserved the light and did not reproduce the half-second CPU stall.

In the current short F8 sweep at 1440 × 900 and DPR 1.25 the Cairo CPU maxima
were 14.1 ms for `shadows-off`, 16.8 ms for `shadow-half`, 13.5 ms for
`all-off`, and 22.8 ms for `high-preset`. Every Cairo row reached readiness.
The 313.8 ms frame interval in `shadows-off` was outside the measured CPU
span. The browser receipt was red for two GPU timestamp checks charged to
point 1012 because the adapter lacked `timestamp-query`.

A second Playwright run used full-length phases at 2752 × 1152, DPR 1.25, and
the four original route phases. It narrowed the sweep to the affected
configurations, the baseline and Low. All 24 rows completed without a
reported issue. Each Cairo row included 149 CPU samples.

| F8 configuration | Peak node-build time before sampling (ms) | Standing CPU max (ms) |
| --- | ---: | ---: |
| `baseline` | 701.7 | 20.6 |
| `shadows-off` | 546.9 | 23.6 |
| `shadow-half` | 702.3 | 20.4 |
| `all-off` | 556.8 | 16.5 |
| `high-preset` | 687.1 | 21.3 |

These are Cairo entry rebuilds. F8 applies each config in travel before the
settlement entry. No node builds appeared in the Cairo sampling windows.
The benchmark now records a failed phase if readiness reaches its cap and
omits that phase's standing sample. The live setting change still incurs the
one-off shader-node rebuild.

## Acceptance evidence pending

- User lane. Repeat the full sweep on schnellerPC at the original 2752 × 1152
  viewport and native DPR 1.25. Verify the absolute Medium frame-time target
  in addition to the CPU ratio, and check High playability.
