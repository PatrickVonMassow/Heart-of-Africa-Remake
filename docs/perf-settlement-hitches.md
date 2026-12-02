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
on Medium and 1.93× on High. Rare first-use shader builds still appeared in
the rendering profile. The compatibility lane, dev build and profiling
overhead limit comparisons with the production benchmark on schnellerPC.

The formal WebGPU F8 benchmark, the settlement picture on both backends and
the schnellerPC re-run are pending.
