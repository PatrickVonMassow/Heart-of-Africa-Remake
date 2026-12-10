# Graphics detail levels — low / medium / high

The game offers **three graphics quality levels** — **low**, **medium** (the
default) and **high** — cycled in game with **F9** (each press steps DOWN one
level and wraps the bottom back to the top: medium → low → high → medium) or
picked from the debug menu's single graphics dropdown (design.md §2.7 / §21,
point 276 part B).

Every quality-relevant render setting is mapped per level in ONE registry —
`QUALITY_PRESETS` in `src/config/quality.ts`. The render consumers never read a
preset field directly; they read the current level's value through the
`effective*` selectors in `src/state/ui.ts`, which combine the level's preset
value with the (internal) per-setting allow-flags. Those allow-flags are no
longer exposed in the debug menu — they are set only by the mobile touch-quality
preset (§17.5) and the F8 benchmark.

**This table is the human-readable breakdown of that registry.** It is kept in
lockstep with the code by `src/config/qualityDoc.test.ts`, a Vitest currency
check that parses the table below and asserts every quality key appears as a row
and that each level's value matches `QUALITY_PRESETS` exactly. If a preset value
changes, or a new quality key is added, that test FAILS until this table is
updated — so the doc can never silently drift from the code.

## Per-level values

Boolean settings read `on` / `off`; `dprCap`'s `native` means R3F's native
device pixel ratio is kept (no cap).

| Setting | Low | Medium | High |
| --- | --- | --- | --- |
| `dprCap` | 0.5 | 1 | native |
| `simpleSea` | on | off | off |
| `simpleTerrain` | on | off | off |
| `skyCloudOctaves` | 1 | 4 | 4 |
| `batchSettlementBuildings` | on | off | off |
| `pipelineWarmupMeshesPerFrame` | 12 | 0 | 0 |
| `pipelineWarmupStableFrames` | 4 | 0 | 0 |
| `pipelineWarmupMaxMs` | 30000 | 0 | 0 |
| `ssao` | off | off | on |
| `traa` | off | on | on |
| `bloom` | off | on | on |
| `sunShadows` | off | on | on |
| `sunShadowResolution` | 1024 | 2048 | 4096 |
| `fireShadows` | off | on | on |
| `fireShadowResolution` | 0 | 256 | 512 |
| `fireShadowSoft` | off | off | on |
| `terrainRefine` | off | on | on |
| `terrainBuildBudgetMs` | 5 | 3 | 3 |
| `terrainBuildSliced` | off | on | on |
| `terrainBaseScale` | 0.375 | 1 | 1 |
| `floraFogFactor` | 0.3 | 1 | 1 |
| `floraDensity` | 0.35 | 1 | 1 |
| `floraMeshScale` | 0.5 | 1 | 1 |
| `floraCastShadow` | off | on | on |
| `weatherIntensity` | 0.6 | 1 | 1 |
| `waterCalm` | on | off | off |
| `wildlifeDensity` | 0.6 | 1 | 1 |
| `offscreenBehaviourInterval` | 3 | 1 | 1 |
| `figureLimbSegments` | 5 | 8 | 12 |
| `placeRiverSegments` | 8 | 32 | 64 |
| `placeRiverFlotsam` | 12 | 48 | 90 |
| `waterDetailOctaves` | 1 | 3 | 4 |
| `faunaBodySegments` | 12 | 18 | 24 |
| `herdGait` | off | off | on |
| `figureBodySegments` | 0 | 16 | 24 |
| `figureGltfBody` | off | on | on |
| `grassFireFlames` | 16 | 28 | 40 |
| `grassFireSmoke` | 6 | 14 | 24 |
| `fireSmokePuffs` | 4 | 7 | 10 |
| `walkerDustPuffs` | 8 | 16 | 24 |
| `sphinxSiteDetail` | reduced | standard | full |
| `springSegments` | 12 | 24 | 36 |
| `springBubbles` | 0 | 4 | 7 |
| `eyeAdaptation` | off | off | on |
| `sunGlare` | off | off | on |
| `sunDiscGain` | 3 | 3 | 14 |
| `horizonMaps` | off | on | on |
| `rainImpacts` | 0 | 250 | 500 |
| `rainLitDrops` | off | on | on |
| `rainDrops` | 770 | 2200 | 3300 |
| `rainLayers` | 1 | 2 | 3 |
| `rainLightDamping` | off | on | on |

## What each setting does

The lever order below follows the real-hardware benchmark (point 277,
`docs/perf-277-user-hardware.md`): fill-rate first (device pixel ratio, then the
post pipeline), geometry last — the cuts that only genuinely weak GPUs feel;
later levers (from `figureLimbSegments` on) are appended in the order they were
added.

- **`dprCap`** — Device-pixel-ratio cap; `native` keeps R3F's native ratio, `1`
  caps it to one physical pixel per CSS pixel, below 1 renders fewer pixels than
  CSS pixels and upscales. The single biggest fill-rate lever on real hardware
  (~35 % GPU), so low leads with it: `0.5` (one quarter of the pixels of dpr 1,
  calibratable) because the LOW frame is pixel-bound
  (`docs/bench/310-projection.md`). Medium caps at `1` (calibratable, point
  1541: -26..30 % GPU on a dpr-1.25 notebook); high keeps `native`. The internal allow-flag `subOneDprEnabled`
  clamps a sub-1 cap back to 1 for A/B tuning within the level.
- **`simpleSea`** — Low lights a flat surface with the scene lights and keeps the vector shoreline mask.
- **`simpleTerrain`** — Low keeps biome tints and seasonal cues with simpler
  travel and settlement shading.
- **`skyCloudOctaves`** — Noise octaves for the drifting cloud layer.
- **`batchSettlementBuildings`** — Low combines static building meshes that
  share a material and render state.
- **`pipelineWarmupMeshesPerFrame`** — Offscreen meshes to prepare per frame
  in the live low-preset render pass.
- **`pipelineWarmupStableFrames`** — Consecutive frames with a drained
  pipeline queue before movement and regular F8 sampling.
- **`pipelineWarmupMaxMs`** — Low resumes movement after this many milliseconds
  even if pipelines are still pending. Regular F8 rejects a timed-out warmup.
- **`ssao`** — Screen-space ambient occlusion (design.md §2.7). High only — a
  ~25 % GPU cost kept for the richest level.
- **`traa`** — Temporal anti-aliasing (design.md §2.7). Off only on low; when a
  level turns it off, anti-aliasing falls back to the render pass' multisampling.
- **`bloom`** — Bloom (design.md §2.7). Off only on low.
- **`sunShadows`** — Whether directional sun shadows are cast at all
  (design.md §2.7 / §21). Off on low (point 305): the M1-Pro real-GPU benchmark
  (`local/m1pro-bench.json`) showed the shadow passes cost ~8.5 ms GPU per frame
  regardless of map resolution (`shadow-half` moved nothing), plus 880 extra
  draw calls (952 → 72) and ~2 M extra shadow-pass triangles — the biggest
  remaining lever once low's dpr and post cuts are in.
- **`sunShadowResolution`** — Sun shadow-map resolution in texels; climbs
  1024 → 2048 → 4096, high deliberately above medium's 2048 for sharper
  shadows. Low's 1024 is moot while its `sunShadows` is off; it stays below
  medium for the strict low < medium < high climb.
- **`fireShadows`** — Whether the campfire cube shadows are cast at all
  (design.md §19.10, point 289). Off on low.
- **`fireShadowResolution`** — Campfire cube-shadow map resolution in texels;
  `0` when `fireShadows` is off, the 256² point-289 variant on medium, the
  costlier 512² variant on high.
- **`fireShadowSoft`** — Soft (PCF) campfire shadow edges — the costlier, more
  realistic high-only variant (design.md §19.10).
- **`terrainRefine`** — Near-ring terrain refinement (point 209); off on low for
  weak, geometry-bound GPUs.
- **`terrainBuildBudgetMs`** — Main-thread ms per frame for sliced terrain chunk
  builds while driving (docs/perf-1543-driving-hitches.md); calibratable.
- **`terrainBuildSliced`** — Chunk builds yield mid-way at the budget; off on low,
  whose unrefined chunks fit the budget whole (the pre-1543 behaviour).
- **`terrainBaseScale`** — Segment scale for the base travel-terrain grid.
  Low reduces the dry chunk grids (56/28/20 → 21/11/8). Chunks around rivers
  and lake shores retain full base resolution. For calibration in development,
  set `window.__ui.setState({ terrainBaseScaleOverride: 0.5 })`; clear with `null`.
- **`floraFogFactor`** — Flora fog-radius factor; `< 1` tightens the spawn circle
  so the plant instance count falls quadratically (`floraStreaming.ts`). Low
  tightens it to 0.3.
- **`floraDensity`** — Instance-count factor for the flora dressing on top of the
  `floraFogFactor` radius cut (point 310): the share of the NON-collidable
  dressing (bush, rock, termite mound, dead tree, papyrus) that draws. Collidable
  trees and kopjes always draw, because the collider shares the placement and must
  not depend on the graphics level. The thinning is deterministic and nested
  (raising the level only adds plants). Low `0.35` (calibratable), medium/high `1`.
  The internal allow-flag `floraThinningEnabled` draws the full dressing within
  the level for A/B tuning.
- **`floraMeshScale`** — Primitive tessellation scale for the travel flora and
  rocks. Low uses fewer sides and rings with the same plant placement, canopy
  parts and seasonal motion. Medium/high use the full meshes.
- **`floraCastShadow`** — Whether ground flora (bush / papyrus / rock) casts sun
  shadows. Off on low. The communication PoC's erratic boulder (work-order 482)
  is rock dressing too and rides this same lever rather than inventing a lever
  of its own — it is one mesh, so a separate geometry knob would move nothing
  measurable. Its settlement counterparts, the two play rocks on the bank
  (work-order 688 draws them from the same erratic mesh at settlement scale),
  stand inside a settlement and follow the place scene's `sunShadows` like every
  other prop there.
- **`weatherIntensity`** — Atmospheric haze/rain intensity factor (`1` = full);
  low thins the pall to 0.6 so fewer full-screen fragments are shaded
  (design.md §19.13).
- **`waterCalm`** *(declared, not yet consumed)* — A reduced wave field
  (design.md §11.3). Declared for the §21 sort-into-levels registry; will be
  read by the water material once wired. On for low, off otherwise.
- **`wildlifeDensity`** *(declared, not yet consumed)* — Ambient wildlife
  spawn-density factor (`1` = full, design.md §19.2). Declared for the §21
  registry; will be read by the spawner once wired. 0.6 on low.
- **`offscreenBehaviourInterval`** — The CPU lever for weak phones (point 310):
  an ambient animal OUTSIDE the rendered frame (the shared `isOnScreen`
  projection, never an assumed radius) that is in no drama steps its behaviour
  only every N frames and holds its last pose in between. Every animal in a
  §19 drama (hunt, fight, crossing, rescue, mire, grief, mourning, a dying elder,
  the crocodile, the birds, the elephants) steps every frame, so every sim-time
  deadline runs as before and no drama stalls. Held off-screen animals also skip
  the per-frame elephant-trample check on their held frames. Low `3`
  (calibratable), medium/high `1` (every frame). The internal allow-flag
  `offscreenThrottleEnabled` steps everyone every frame within the level.
- **`figureLimbSegments`** — Radial segments of the villager figures' arms,
  hands and legs (point 479). The limbs are thin and the player stands within a
  metre of them while a figure gestures, so the count decides whether an arm
  reads as a limb or as a rod; a settlement carries a couple of dozen figures,
  which is why the count is a per-level lever rather than a fixed constant.
  Climbs 5 → 8 → 12.
- **`placeRiverSegments`** — Segments along the current of the water surface in
  a settlement that stands on a river (work-order 482). The ripple is a vertex
  displacement, so this decides whether the water undulates or lies flat; one
  surface per settlement, hence a modest climb 8 → 32 → 64.
- **`placeRiverFlotsam`** — How many items of flotsam — foam patches, leaves,
  grass tufts and twigs — ride that current (work-orders 482, 1280). Never zero
  on any level: they carry the reading of WHICH WAY the water runs, which the
  whole upstream/downstream teaching depends on, so a frugal level shows fewer
  (12 → 48 → 90), never none. Medium and high carry ~3x the foam they had; low
  only doubles its 6, to spare the weakest tier — its frame cost was measured.
- **`waterDetailOctaves`** — Fractal octaves of the ONE water detail field
  (work-order 525, `src/render/waterAppearance.ts`): the streaks, the froth and
  the ripple riding the current. It prices the water's per-pixel shading, and it
  is a SINGLE lever for BOTH halves of a settlement river — the surface drawn at
  the bank and the panorama's continuation of it past the ground plate's rim —
  because a level that thinned only one of them would put back the straight seam
  the two used to meet along. Climbs 1 → 3 → 4.
- **`herdGait`** — The bird's-eye herds walk (work-order 414): elephant,
  giraffe, zebra and antelope adults near the traveller draw from the SAME
  body-and-pivoted-legs description the settlement and panorama animals use
  (`buildElephantParts`, `buildGiraffeParts`, `buildZebraParts`,
  `buildAntelopeParts`), their legs swung by the shared distance-driven phase
  (`src/scenes/travel/herdGait.ts`): a standing animal stands still, a faster
  one steps faster. Inside a level that carries it, the walk degrades by
  DISTANCE from the traveller (`HERD_GAIT`, balance.ts, calibratable):
  articulated legs within 60 world units, the body-lift cue only out to 140,
  the plain merged body beyond. Cost: with animals in both pools, up to FIVE extra
  instanced draws per rigged species — the split body plus four legs, beside
  the merged draw — each with its shadow passes, and four leg matrices per
  articulated animal. Low never carries it and high always does (user decision
  29.07.2026); medium is OFF until the F8 benchmark on the player's own
  hardware prices it — an open measurement, not a settled value. Species
  without a part description (wildebeest, warthog, the predators, birds,
  crocodile) and all calves stay unrigged.
- **`faunaBodySegments`** — Radial segments of the swept torso, neck and head
  of the detailed ungulates — zebra, antelope (gazelle) and the settlement goat
  (work-order 1284); legs take 0.6 of it, tails, horns and manes a third. It
  decides whether a close animal's outline reads round or faceted. The pelt
  markings (zebra stripes, gazelle flank band, giraffe patches, cat and hyena
  spots) are not a lever: they identify the species, so every level draws them;
  they are a per-fragment pattern in the one shared fauna material, antialiased
  by their own screen derivative. Climbs 12 → 18 → 24. Measured cost per
  animal (vertices / triangles; one instanced draw per species, unchanged; the
  walking rigs keep their five draws):

  | Build | Before (capsules) | Low 12 | Medium 18 | High 24 |
  | --- | --- | --- | --- | --- |
  | zebra | 1914 / 2960 | 1201 / 2118 | 1597 / 2886 | 2023 / 3712 |
  | antelope | 1984 / 2992 | 1237 / 2178 | 1633 / 2946 | 2071 / 3792 |
  | goat | 1984 / 2992 | 1272 / 2194 | 1668 / 2962 | 2106 / 3808 |

  So medium (the default) draws slightly fewer triangles per animal than the
  capsule build did, low about a quarter fewer, and high about a quarter more.

- **`figureBodySegments`** — The villagers' body (work-order "villager dress"):
  `0` keeps the primitive cone, sphere and cylinder figure (user decision
  04.10.2026: the low level keeps it); otherwise the ring resolution of the
  code-built skinned body — trunk and head; limbs take two thirds — and of the
  dress layers drawn on it from the appearance table
  (`src/systems/appearance.ts`, `src/render/figureBody.ts`,
  `src/render/figureDress.ts`). Body and dress are merged into ONE skinned
  mesh per inhabitant with one shared material, so a villager is one draw
  (the primitive figure is about a dozen); geometries are cached per distinct
  body and dress. Climbs 0 → 16 → 24. Cost per village, measured 04.10.2026
  (`polish-villagers.mjs` section `villager-dress`; the same view of a village
  on each level, once with `figureBodySegments` forced to
  0 — the "before" — and once as shipped; per-frame draw calls / triangles,
  WebGPU, WebGL 2 within a few percent):

  | Village | Inhabitants | Low (primitive) | Medium before → after | High before → after |
  | --- | --- | --- | --- | --- |
  | Zulu | 25 | 37 / 43 k | 544 / 141 k → 344 / 269 k | 524 / 144 k → 354 / 351 k |
  | Hausa | 25 | 295 / 75 k | 835 / 170 k → 489 / 392 k | 864 / 185 k → 519 / 549 k |
  | Maasai | 25 | 289 / 90 k | 794 / 231 k → 464 / 422 k | 765 / 236 k → 470 / 518 k |

  So on medium and high the skinned villagers cost about 40 % FEWER draw calls
  than the primitive figures did and about twice the triangles (+130 k to
  +360 k per village). These are OBSERVATIONS, not a controlled experiment:
  the village keeps living while the variants are read one after the other,
  so walkers and activities move between readings; the draw-call drop is far
  larger than that drift (the primitive figure is about a dozen draws, the
  skinned one one), the exact triangle difference less so. The median frame time did not separate the variants on
  this shared, software-composited machine (16.7–66.7 ms in every column,
  quantised to the display's vsync), so no frame-time cost is claimed either
  way; low is unchanged by construction.

- **`figureGltfBody`** — The villagers' body is the CC0 glTF one
  (work-order "glTF villager body"; `public/models/villager.glb`, built by
  `node scripts/villager/build.mjs` from MakeHuman/MPFB2 and Quaternius
  sources) instead of the code-built one. Off on low, which keeps the
  primitive figure and never fetches the file; on for medium and high, where
  the body is the same 6 000-triangle mesh on both (`figureBodySegments`
  still prices the dress layers). The file loads on the first medium/high
  settlement visit, never with the start-up chunks; per distinct person
  (sex × age × build, at most 24) its morphs are baked and it is re-posed into
  the code-built rest on the CPU, so every pose, the dress layers and the
  anchors carry over (`src/render/villagerFigureBody.ts`). Until it has
  arrived — or if it cannot load — the code-built body stands in. Measured
  05.10.2026 (`polish-villagers.mjs` section `villager-dress`, WebGPU, on a
  machine other agents were loading — read the milliseconds as an upper
  bound):

  - **Load size:** `villager.glb` 694 968 bytes (679 KiB; body, 9 clips and
    the extras — the clips belong to the follow-up animation work). Parse
    13–22 ms.
  - **Load size with the pipeline garments** (12.10.2026): the 32 fitted
    garments add 56 124 vertices (the settle's edge refinement), each with
    9 dense body-shape morph deltas — 10.90 MB written like the body. They
    ship without normals (recomputed after the morph bake), weights and
    morph deltas as normalized shorts (KHR_mesh_quantization, 0.04 mm
    steps, deltas under 0.25 mm left out): `villager.glb` 6 902 076 bytes,
    gzip 4.3 MB. Measured further: meshopt compression
    (EXT_meshopt_compression, decoder in three) would bring it to about
    4 MB; OPEN, not done (an encoder dev dependency).
  - **Per-village build cost** (Zulu village, first visit): 21 distinct
    persons in 189–228 ms together (~9–11 ms each) and 33 dressed figure
    geometries in 144–207 ms together; geometries are cached for the
    session, so a later visit builds only the persons and dress combinations
    it has not seen. The long tasks overlapping that work were 469 ms and
    1 168 ms (the latter shared with the settlement's own mount). Against the
    load-freeze budget (`pictureFreezeBudgetMs`, 4 000 ms, design-reference
    §21.2) the glTF body adds at most about 0.4 s of main-thread work, and
    only on a settlement visit.
  - **Per frame** (draw calls / triangles, the same view, code-built body →
    glTF body; observations of a living village, see the caveat above):

  | Village | Medium code → glTF | High code → glTF |
  | --- | --- | --- |
  | Zulu | 362 / 237 k → 347 / 348 k | 354 / 309 k → 370 / 451 k |
  | Hausa | 512 / 391 k → 513 / 604 k | 495 / 465 k → 501 / 563 k |
  | Maasai | 465 / 436 k → 472 / 648 k | 482 / 544 k → 483 / 667 k |

  Draw calls are unchanged (still one skinned mesh per villager); the glTF
  body costs about +100 k to +210 k triangles per village. The median frame
  time did not separate the variants on this shared machine.

> **Declared-but-not-yet-consumed keys:** `waterCalm` and `wildlifeDensity` are
> present in every preset (so the completeness gate passes and future work has a
> per-level value to read) but no render consumer reads them yet. They are listed
> honestly here as declared registry keys, not shipped behaviour.


- **`grassFireFlames`** — Flame billboards standing along the grass fire's
  burning line (design.md §19.8/§19.13, `src/scenes/travel/grassFireFront.ts`).
  The line itself — the glowing ember edge and the burn scar behind it — is a
  shading term of the ground and draws on every level, so a frugal level thins
  the tongues, never the front. One instanced draw. Climbs 16 → 28 → 40.
- **`grassFireSmoke`** — Smoke puffs rising behind the line: alpha-blended,
  camera-facing sprites, so it prices overdraw while a fire burns in view, and
  nothing otherwise. One instanced draw. Climbs 6 → 14 → 24.
- **`fireSmokePuffs`** — Soft billboards of the thin smoke column over the
  village fire (design.md §19.10, `src/scenes/place/SmokeDust.tsx`); it thins
  and gutters with the fire's own rain factor. One instanced draw over one
  spot. Climbs 4 → 7 → 10.
- **`walkerDustPuffs`** — The pool of dust puffs walkers kick up on dry ground
  (design.md §19.10); wet ground raises none. One instanced draw. Climbs
  8 → 16 → 24.
- **`sphinxSiteDetail`** — The level of the Great Sphinx's mesh at the
  walkable Giza site (`src/world/sphinx.ts`, the ONE definition every view of
  the monument derives from; `src/render/sphinx.ts` builds it). `reduced` is
  the named frugal mesh of the low level: the same parts, coarser rings, a
  coarser drift grid and no painted eye and mouth marks; `standard` and
  `full` add tessellation, the face marks and a finer drift. The face's
  modelled features (brow ridge, cheekbones, nose stump, lips, chin) and the
  shoulder tops are site parts on every site level; the bird's-eye landmark
  keeps the nemes trapezoid, face block, lappets, neck, chest, shoulder tops and
  spine, the Cairo skyline only the head, the neck and the back ridge above its
  drift (owner verdict 11.11.2026). The landmark is the one definition under
  its documented travel-scale emphasis (`SPHINX_FORM.emphasis.landmark`: head
  block ×1.45 with the neck scaled alongside, the two forepaws revealed in
  stone at their own length — lifted, spread and widened, joined to the chest,
  the notch between them open — the back ridge widened ×2.2, stone tones
  ×0.66) and draws NO drift: an untextured sand mesh cannot take the travel
  ground's textured response and rendered as a pale patch (owner picture
  check 11.11.2026), so at travel scale the stone alone carries the figure.
  The skyline is drawn true in proportion and sized so its crown stands
  20/138.5 of Khufu's standing height; its nemes, wings, lappets and nemes
  back are drawn as their one derived tapered block (`sphinxHeadBlock`, the
  flat-topped trapezoid widening to the shoulders, normalised on its drawn
  surface to its sources' crown and full width, the foot flared ×1.2,
  tessellated three times finer) and its stone ×1.38 in the pyramids' core
  tone family. Both distant levels are judged on rendered pixels too
  (`polish-panorama`, sections `sphinx-travel` and `giza-skyline`, through
  the field Sphinx's DEV probe, `src/render/sphinxProbe.tsx`). The limestone banding is a per-fragment
  term of its TSL material on every site level. One draw.
  Counted per level (vertices / triangles; the bird's-eye landmark and the
  Cairo skyline outline are fixed distant levels outside the presets):

  | Level | Vertices | Triangles |
  | --- | --- | --- |
  | reduced (low) | 3927 | 5634 |
  | standard (medium) | 12352 | 19642 |
  | full (high) | 26041 | 42616 |
  | landmark (bird's-eye) | 1770 | 2580 |
  | skyline (Cairo) | 644 | 870 |

  The measured frame cost at the site on both backends at LOW and MEDIUM is
  owed by the owner's local run (`polish-panorama`, section `sphinx`).
- **`springSegments`** — Radial segments of the 3D spring body at an
  open-land river source (design.md §11.3, `src/scenes/travel/springGeometry.ts`);
  the ring count is half of it. The welling dome, its ripple rings and the
  wet apron are one mesh whose surface bubbles by TSL vertex displacement, so
  this decides how round the dome reads. A handful of springs, one draw each.
  Climbs 12 → 24 → 36.
- **`springBubbles`** — Bubble spheres rising out of each spring's dome. The
  dome surface bubbles on every level, so low drops the spheres, never the
  bubbling. Climbs 0 → 4 → 7.
- **`eyeAdaptation`** — First-person eye adaptation (design.md §2.7, point
  344). The exposure follows the mean luminance of the HDR frame, measured on
  the GPU from a 128² luminance mip chain (no CPU readback), inside the bounded
  `balance.exposure` range around today's 1.05; adapting to bright light is
  fast, to the dark slow. Settlement scenes only — the bird's-eye view keeps its
  fixed exposure at every level, a readability rule, not a cost choice. High
  only.
- **`sunGlare`** — The sun's glare (design.md §2.7, point 344): the upstream
  `LensflareNode` ghosts over the bloom plus a glare star, both multiplied by a
  depth occlusion test at the sun's projected position, so a wall or roof edge in
  front of the sun kills the glare in the same frame. Needs bloom; settlement
  scenes only. High only. Estimated cost of both effects together ~0.3-0.8 ms;
  the real number comes from F8.
- **Sun shafts — tried and removed** (design.md §2.7, point 345, 14.11.2026).
  No `godrays` key: five picture-checked rounds drew no shaft worth its cost.
  The upstream `GodraysNode` (three rounds) raymarched the sun's shadow map,
  which resolves a palm frond at one or two texels, and drew a uniform veil or
  seams along silhouettes. A screen-space radial blur of the open sky around
  the sun averaged that sky into a milky veil over the whole frame; with the
  unobstructed blur subtracted the veil was gone, but so was the effect — the
  sun box changed by 0.02 levels while buildings in the lower half of the lobe
  darkened the ground by 7.5 (WebGPU, Cairo, sun behind a palm crown). The
  glare's occlusion cut and the eye adaptation carry the dazzle without it.
- **`sunDiscGain`** — Gain of the sky dome's sun disc. 3 (the disc before point
  344) already passes the 0.88 bloom threshold; high lifts it to 14 so the disc
  blooms on its own and feeds the glare. Settlement scenes only: the same dome
  serves the bird's-eye view, which keeps 3 at every level. Climbs 3 → 3 → 14.
- **`horizonMaps`** — The land shades itself over hundreds of kilometres
  (design.md §2.7, point 346). Two RGBA maps baked offline from the DEM
  (`scripts/build-horizon-maps.mjs`, half DEM resolution, 1460×1500 texels of
  ~5.6 km) hold, per texel, the horizon toward six sun directions of the
  16:00 arc (233°–307°) plus the mean horizon round the full circle. The
  bird's-eye terrain darkens where the land toward the sun rises above the
  sun's elevation (slices interpolated by the current azimuth; a debug hour
  outside the arc clamps to the nearest slice and reports it on the console),
  and its hollows lose ambient light by their mean horizon. Tuning in
  `balance.horizonMaps`. Cost: two lookups per terrain fragment, but a
  4.85 MB download (2.58 + 2.27 MB PNG) and ~17.5 MB of video memory — so at
  low the maps are NOT FETCHED at all: the request is gated on the effective
  level (`src/render/horizonMapGate.ts`), and raising the level at runtime
  fetches them once and applies them when they arrive. Settlements are
  untouched. Quarter resolution (`--scale 4`, 0.65 + 0.57 MB) is the fallback
  if the download budget bites; the picture decides.
- **`rainImpacts`** — Settlement rain impacts (design.md §19.13,
  `src/scenes/place/rainMaterials.ts`): how many of the drawn drops bloom a
  short-lived splash where they arrive — one flat, faint ring, pale on the
  river's water, dark wet earth on ground, none on a roofed floor; it is
  capped at ~10 px and fades out near the eye. The
  impact replays the drop's own fall in the shader (no CPU spawn); one
  instanced, alpha-blended draw. Low draws none. Climbs 0 → 250 → 500.
- **`rainLitDrops`** — Lit settlement rain drops: a streak's brightness
  follows the sun and the view angle (bright against dark walls and ground,
  nearly gone against the bright sky, glinting toward the sun) with a per-drop
  spread. Off keeps the plain one-colour streak. On every level, unpriced: the
  drops end on the ground or water under their own x/z (sampled on the CPU
  once per wrap of the column, plus a rolling refresh of all of them every
  2 s spread over the frames while it rains)
  and the built fabric takes the ground's wetness (one uniform read). Each
  streak is faint (`balance.rain.dropOpacity`); near the eye it shortens to at
  most `dropMaxFrameFraction` of the frame, measured on screen after the full
  projection (both tips in clip space, so off-axis and pitched views hold
  too), thins and fades out
  (`dropNearFadeM` to its FOV-derived fit distance), so none reads as a pole.
  Low off, medium and high on.
- **`rainDrops`** — Settlement rain streaks drawn at full rain (one instanced
  draw; the CPU samples each drop's arrival when it wraps, plus the rolling
  refresh: ~0.5 ms a frame at 3300 in a Node benchmark).
  Lighter rain draws fewer (`balance.rain.dropDensityMinFraction` at the
  faintest), so heavy rain is a dense veil of faint short streaks and light
  rain stays sparse. Low keeps the earlier 770, so it pays nothing extra.
  Climbs 770 → 2200 → 3300.
- **`rainLayers`** — Depth of the settlement rain (design.md §19.13,
  `src/scenes/place/rainLayers.ts`): the preset's drops are shared among
  1–3 layers at growing distance and falling speed (near, mid, far:
  `balance.rainDepth.layer*`; drop k is in layer k mod n), a far layer fading
  out inside its inner distance so it reads behind the near one. The drop
  count does not change, so depth costs no extra particle — only a short
  select chain per vertex. On every level each streak's length and slant
  follow the drop's velocity relative to the eased camera velocity
  (`exposureS`, clamped to `streakMinM`–`streakMaxM`; a paused frame reads as
  standing, a jump is clamped to `maxCameraSpeed`) and its ends are soft
  (`headSoft`/`tailSoft`); a standing eye sees the earlier 0.35 m streak in
  low's 22 m/s curtain; the depth layers scale it with their speed (about 0.38 / 0.30 /
  0.24 m at 24 / 19 / 15 m/s).
  Low keeps the single 16 m curtain at 22 m/s. Climbs 1 → 2 → 3.
- **`rainLightDamping`** — The rain damps the settlement light
  (`src/scenes/place/rainLight.ts`, `balance.rainLight`): with the rain amount
  the sun and the sky light dim on top of the wetness dim, the fog colour
  grays a step further and the fog planes close in (42–320 m at full rain to
  ~23–176 m), so a downpour reads as one from inside a hut too and the fire is
  the brightest thing in the village. Lights and fog only — the sky dome's
  overcast (point 354) is unchanged and the dome draws fog-free. Rain 0 is
  the dry light exactly. No cost (a few uniforms). Low off (the undimmed sun),
  medium and high on.

## Profiling the low preset (F8 benchmark, point 293)

The in-game render benchmark (**F8** / `?bench`, design.md §21.1) exists to price
these levers on the player's own hardware. Its config sweep forces the **high**
level so every lever stays measurable, but a slow-PC player wants the opposite
question: *at the low level, where does the frame cost still sit, and what should
I cut next?* So the benchmark runs one extra **low-preset profiling pass** that
applies the actual `low` values above and reports, per route section at low, the
per-system scene-graph triangle count, the `renderer.info` draw calls/triangles
and the GPU/CPU/wall series — **ranked most-expensive-first** — with a digest line
naming the dominant remaining systems (e.g. *"at LOW the frame is dominated by:
terrain 42 %, flora 28 %, wildlife 12 % …"*), echoed as a localized line in the
result panel. The per-system split is by rendered-triangle share (GPU timestamps
resolve per render pass, not per object group, so a per-system GPU cost cannot be
measured and is never fabricated); the frame series give the absolute cost the
ranking sits inside. The applied `low` preset is echoed into the report file so it
records exactly which values were profiled.
