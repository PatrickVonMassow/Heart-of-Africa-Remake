# Settlement entry timing

A focused Chrome WebGPU compatibility-mode probe used the benchmark seed, day,
zoom, high graphics flags, and Cairo entry helper. The viewport was 1440 × 900
at DPR 1.25. It alternated savanna-standing and Cairo-standing twice, with
travel mounted and its pipeline queue drained before each change. The adapter
did not expose its description. Each settle window counted eight React Three
Fiber after-frame callbacks, as the short benchmark does.

## Phase rows

All durations are in milliseconds. “First scene” is the first after-frame
callback with the requested scene mounted. Cairo can still have an outgoing
travel draw on the first callback, so `firstSettleFrameMs` alone can understate
the time until the player sees the settlement. Pipeline readiness uses the
first callback with no pending pipelines after the incoming scene mounts.

| Run | Phase | firstSettleFrameMs | First scene | settleFrames | Settle time | Pipelines ready |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Before performance changes | Savanna, first | 1415 | 1415 | 8 | 5618 | 5618 |
| Before performance changes | Cairo, first | 10 | 2535 | 8 | 12527 | 12527 |
| Before performance changes | Savanna, repeat | 74 | 74 | 8 | 687 | 626 |
| Before performance changes | Cairo, repeat | 2083 | 2083 | 8 | 12150 | 12049 |
| After performance changes | Savanna, first | 1821 | 1821 | 8 | 6582 | 6582 |
| After performance changes | Cairo, first | 14 | 1932 | 8 | 12118 | 12118 |
| After performance changes | Savanna, repeat | 97 | 97 | 8 | 990 | 922 |
| After performance changes | Cairo, repeat | 9 | 1680 | 8 | 7485 | 7410 |

## Repeat Cairo attribution

| Work through the first Cairo frame | Before, ms | After, ms | Measurement |
| --- | ---: | ---: | --- |
| Villager rig construction, including geometry | 694 | 495 | CPU samples under `buildRig` |
| Navigation grid construction | 292 | 9 | CPU samples under `buildPlaceNavGrid` |
| Node graph construction | 505 | 532 | 61 Three node builder calls in both probes |
| Vertex and instance attribute creation | 12 | 25 | Synchronous backend attribute calls |
| Texture uploads | 27 | 37 | Synchronous backend update calls |
| Shader module and asynchronous pipeline submission | 4 | 10 | Main-thread GPU device calls |

The rig and grid rows are samples from the entry capture. The other rows are
wall-clock timings of individual calls. The table covers the named systems
and leaves layout-effect work, scene traversal, bindings and draw submission
outside those measurements. The first settlement frame issued 54 Three
pipeline requests in both runs. Two more arrived during settle. The bounded
GPU cache cut native compilation from 56 to 33 requests on the repeat visit.

The first-frame stall spans both mounting and rendering. At this configuration
the largest measured remaining costs are node graph construction and the
villager rig build, including dressed meshes. Asynchronous pipeline completion
contributes a separate wait after the first frame. The changes reduce these
costs, with the repeat Cairo settle window falling from 12.15 s to 7.49 s.
The 1.68 s wait for the first Cairo frame still exceeds the few-frame target.
The full benchmark route and immediate-entry picture check remain for browser
review.

## Node program ownership

The node graph rebuild is a confirmed entry cost. In Three r185, retaining a
`NodeMaterial` across a remount leaves two dependencies unresolved.

- `RenderObjects.createRenderObject` removes the render object's bindings,
  pipeline, and node state when the material is disposed. `NodeManager.delete`
  removes the built state from its cache when its last render object releases
  it. Skipping disposal would also retain the old render objects and their GPU
  resources, which the place return leak gate measures.
- `RenderObject.getCacheKey` includes light identities and, for instancing,
  the mesh UUID. The geometry key includes the morph attribute IDs. The built
  state contains bindings and update nodes alongside the shader source, so
  forcing the prior key on a new scene could bind old lights, instance data,
  or morph textures.

Program retention needs an explicit lifetime for the renderer resources those
programs reference, including how a bounded resident scene would be counted by
the travel return leak gate. The material-only cache is blocked on that decision.
