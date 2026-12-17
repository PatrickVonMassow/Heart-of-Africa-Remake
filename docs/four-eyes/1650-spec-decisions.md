# Point 1650 — owner decisions on the author's escalations (09.12.2026)

Decided by the main chain (Claude Opus 5.5) under "decide and record"; the user
may veto any line, and a veto changes only the named probe or rule.

1. **`waterDetailOctaves 0` (4b).** The probe sets the octave count of EVERY
   sea and river fractal-noise call (travel sea included, which today uses a
   fixed 3) to its cheapest valid value, 1 octave; the travel sea's fixed count
   becomes a probe-controllable parameter for this. Production default stays 3.
   The row label states "octaves -> 1". Veto effect: only this probe's scope.
2. **Ladder eligibility (5).** Only CANDIDATE production changes enter the
   ranking and the cumulative stacks: every 4a-4e switch, fog/haze off,
   lighting reduced and canvas post off. NOT eligible (diagnostic only, kept
   as rows in the single-lever table): empty-scene, every whole-group
   hide-*/flat-* probe (hide-sea, hide-sky, hide-terrain, hide-rivers,
   flat-sea, flat-terrain, hide-landmarks, hide-natural-sites …). dpr levels
   are excluded from the stacks (the stacks are re-measured at dpr 0.6/0.5).
   Mutually exclusive alternatives of one knob (e.g. segment counts, splat
   layer counts) contribute only their best variant. A stack applies all its
   levers at once and is MEASURED, never summed.
3. **Storage failure of both localStorage and IndexedDB (1g).** The run keeps
   the checkpoint in memory, records `storage-failed` (stage + message) in the
   report, and continues; the completeness table states that page-death
   resume was unavailable from that probe on. The final report still
   downloads. Never thrown.
4. **Hitch attribution (3).** Each gap is classified `cpu`, `gpu`,
   `presentation` or `indeterminate`; `indeterminate` is used when the
   available telemetry (no GPU timestamp, no LoAF) cannot separate the cases,
   and the row names which signal was missing.
5. **Baseline gate reds.** The missing work-packages entry is fixed on main
   (ba7fbd443, merged into the branch). The Sphinx skyline timeout and the
   Vitest `onTaskUpdate` RPC timeout are known runner-timeout flakes charged
   to point 803 (docs/backlog.md); they do not block authoring. Report them if
   they recur on the branch's own run, do not fix them here.
