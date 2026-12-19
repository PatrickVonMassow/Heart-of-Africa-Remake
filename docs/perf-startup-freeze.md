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
7,632 / 8,167 / 7,833 / 7,801 ms. The closing run at `a4e1a811a`
measured 4,026 ms on WebGL 2 and repeat readings near 4,000 ms on that lane.
The charge ledger preserves those results. WebGPU core has no measurement
in this comparison.
