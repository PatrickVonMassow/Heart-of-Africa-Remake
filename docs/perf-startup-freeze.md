# Startup picture freeze

The loading picture has a 4000 ms standstill budget (design.md §21.2).
The startup suite measures the maximum of the raw 20 ms timer gap and the
gap between completed page animation callbacks. The callback gap is a proxy
for missing picture updates. It does not measure compositor presentation.

## Baseline on 19 December 2026

All rows used headless Chromium at 1440 × 900 on the same RTX 4070 Ti through
ANGLE, surfaceless EGL and Mesa D3D12. WebGPU used the OpenGLES compatibility
adapter. WebGL 2 used Playwright Chromium with WebGPU disabled. The host could
not report GPU load, so the red timing runs are diagnostic. The development
suite used seed 42. The deployed release used a fresh browser context with
the game's normal seed selection.

| Build | Backend | Standstill | Outside callbacks | Inside callbacks | Callback gap |
| --- | --- | ---: | ---: | ---: | ---: |
| Development `7d8c681fb` | WebGPU compatibility | 15,612 ms | 5,719 ms | 1,110 ms | 15,612 ms |
| Development `7d8c681fb` | WebGL 2 | 3,565 ms | 1,155 ms | 2,712 ms | 3,565 ms |
| Playable `ade3d93c2` | WebGPU compatibility | 6,112 ms | 886 ms | 2,247 ms | 6,112 ms |
| Playable `ade3d93c2` | WebGL 2 | 3,222 ms | 830 ms | 2,498 ms | 2,498 ms |

The development runs are reproducible with the logged `startup` suite, first
with the ordinary WebGPU lane and then with `VERIFY_GL=webgl`. The two
local baseline runs wrote one frame apiece and reported no console errors.
The deployed measurements used [the playable build](https://patrickvonmassow.github.io/Heart-of-Africa-Remake/poc/)
with the same timer and callback probes injected at document start. They
identified the context actually created and sampled JavaScript stacks with
Chrome DevTools Protocol at 2 ms intervals. The deployed build omits the
development pipeline counters, so those captures ended after the canvas and
HUD mounted and the timer and callback trains settled.

In the playable WebGPU run, the longest callback lasted 2,247 ms, with about
1,827 ms sampled in three.js's WebGPU texture upload
`WebGPUTextureUtils._copyImageToTexture` below the first scene render. In
WebGL 2, the longest callback lasted 2,498 ms, with about 2,031 ms sampled
inside WebGL `getParameter` below a nested render. Startup drives expensive
first-use rendering on both backends. On the compatibility lane the larger
WebGPU standstill also included a separate 6,112 ms interval between
callbacks while the timer continued to run. The texture upload reading
accounts for the long callback on this playable WebGPU run. The gap between
callbacks requires separate attribution.

The historical WebGPU compatibility results at `b2f6f5f5` were
7,632 / 8,167 / 7,833 / 7,801 ms across two runs at load average 3.1–4.7.
They measured about 3,300 ms outside callbacks and 2,300 ms inside one
frame. The closing run at `a4e1a811a` measured 4,026 ms on WebGL 2, with
further readings of 3,962 / 4,020 / 3,998 / 3,981 ms at load average
2.3–2.6. Its split was about 1,300 ms outside callbacks and 2,700 ms inside
one frame. These were the measurements behind the startup failure charges.
WebGPU core has no measurement in this comparison.

## Attribution and repair

On the development build, a fresh WebGL 2 context requested by
`RenderContextBridge → startProbeName → probeWebglRendererName` accounted
for about 4,328 ms of the WebGPU run's 6,140 ms timer gap. That context
was created after WebGPU started submitting work. The probe now runs only
when the adapter and pixel ratio match a quality rule that reads the WebGL
name. In the first profile after that change, the raw timer gap fell to
2,077 ms, while a 9,704 ms gap between animation callbacks remained.

The main thread was available during that remaining gap. As a controlled
intervention on the same compatibility backend, the profiler submitted
one native asynchronous render-pipeline request at a time, yielding between
requests, with the same scene and unchanged assets, graphics settings and
threshold. The longest callback gap fell to 1,271 ms and the worst timer
gap to 1,826 ms. The run completed 107 native requests without console
errors and the last request finished 44.8 s after navigation. This identifies
the burst of asynchronous pipeline requests on the compatibility driver
as the source of the larger between-callback stall. The separate long
callback in the deployed baseline was dominated by external image upload,
and the development WebGL 2 profile sampled 2,178 ms in the renderer's
WebGL state query during its longest callback.

The repair yields between native compatibility WebGPU pipeline requests.
It keeps the existing settlement pipeline cache and leaves the 4000 ms
threshold in place. The trade-off is that the full set of pipelines can
finish later while the picture updates between requests. The serial
request path is scoped to the compatibility adapter and the three.js
revision whose descriptor lifecycle it handles.

| Quiet-machine validation at `e36ddbea4` | Standstill | Outside callbacks | Inside callbacks | Callback gap |
| --- | ---: | ---: | ---: | ---: |
| WebGPU compatibility | 1,920 ms | 1,292 ms | 792 ms | 1,337 ms |
| WebGL 2 | 3,486 ms | 1,135 ms | 2,622 ms | 3,486 ms |
