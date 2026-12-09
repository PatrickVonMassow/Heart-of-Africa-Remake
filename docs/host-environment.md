# What the host must provide

Everything the project needs that is **not** in this repository, and therefore does not
travel with a `git clone`. The move from Windows to a Linux container on 03.08.2026 found
each of these the hard way — five separate gaps, none of which announced itself (retrospective
§3.75). Keep this list in step with reality: a session's start check reads it, and what is not
listed here is not checked.

## Per host

| What | Where | Why it matters |
|---|---|---|
| Memory corpus | `<CLAUDE_CONFIG_DIR>/projects/<slug>/memory/` | ~70 files of binding project rules. Without them a session works from `CLAUDE.md` and the guards alone. |
| GitHub token | `.secrets/github-token` (repo root, git-ignored, mode 0600) | `ci-status-guard` reads CI status. Without it the API runs unauthenticated — 60 requests/hour instead of 5000 — and the guard is one rate-limit away from silently failing open. `node scripts/pages-deploy-unblock.mjs --cancel`, the handle for a Pages deployment stuck on GitHub's side, reads the same file and needs it outright: the deployment status is invisible unauthenticated and a cancel is refused. |
| Session launcher | Windows: the `HoA-Batch-Autostart` scheduled task, watched by `HoA-Batch-Watchdog` (both armed once by `scripts/windows/setup-boot-path.ps1`, elevated) · Linux: the launcher daemon (`scripts/batch-launcher.mjs`) | Wakes the successor session at a point boundary. Without it the batch stops after one point. The two Windows tasks watch each other, so neither is a single point of failure. |
| Browser for the picture verification | `npx playwright install chromium`, plus a system Chrome for the WebGPU lane | Every render/GUI point merges only against a verified picture. Without a browser, no such point can merge. |
| Notification topic | `.claude/ntfy-topic` (and the repo secret `NTFY_TOPIC`) | The only channel that still speaks when a session is wedged — and, since point 513, the only one that speaks for a red CI run on a `feat/**` branch: that run concludes green on purpose so it mails nobody, so a missing failure mail is NOT a green branch. Where each CI verdict is announced (ntfy, the commit status, the run summary) is written out in `scripts/verify/README.md`, "Where a CI failure is announced". A red run on `main` still mails. |

## Container specifics (Linux)

The sandbox firewall allows a fixed domain list. The hosts the browser and TTS
verification need, all in `.devcontainer/init-firewall.sh`:

- `cdn.playwright.dev` — the download entry point (was already allowed).
- `storage.googleapis.com` — where that entry point **redirects** the Chrome-for-Testing
  archive to. Resolved as `/24` ranges, because Google serves it from a large rotating
  address pool and the single address resolved at boot is usually not the one the download
  lands on minutes later.
- `us.aws.cdn.hf.co` and `cdn.jsdelivr.net` — the same redirect trap, one layer down, and
  it cost the whole regression on 04.08.2026 (point 499). `huggingface.co` was allowed and
  answered; the Kokoro model download **redirects** from it to an AWS pool that was not,
  and the ORT-WASM runtime comes from jsdelivr, which was not either. Both TTS suites
  (`handwriting`, `voice`) then died on the unreachable host with no FAIL line at all. Both
  are `/24` pools, both are in `DEFAULT_TOPUP`, so `node scripts/firewall-allow.mjs` alone
  restores them after a restart — and both are green once they are reachable.

**Measured 04.08.2026 (point 493), so nobody has to guess again.** The GPU behind
`/dev/dxg` IS reachable from the container, and what stood between the suites and it was
packages, not hardware (the list follows the 19.08.2026 outage note below).

**Outage and repair, measured 19.08.2026 (point 732).** The passthrough had not
disappeared: `/dev/dxg`, `/usr/lib/wsl/lib`, `d3d12_dri.so`, `libGL.so.1`, and
`libEGL.so.1` were all present. Both browser executables were present too. The loss was
the browser GPU process above that chain: bundled Chrome for Testing 149 and system
Chrome 151 launched ANGLE's former `--use-angle=gl` route against `DISPLAY=:8`, but no
usable X display answered. Chrome stderr said `Could not open the default X display`,
`eglInitialize OpenGL failed`, then `Exiting GPU process due to errors during
initialization`. CDP `SystemInfo.getInfo` supplied the decisive equivalent of
`chrome://gpu`: `glImplementationParts=(gl=none,angle=none)`, zero initialization time,
and both `webgl=disabled_off` and `webgpu=disabled_off`. Bare canvases agreed: no WebGL 2
context and no WebGPU adapter. This is why changing SwiftShader/Vulkan flags could not
help; there was no live GL implementation to fall back from.

The additive repair is ANGLE's headless EGL route, `--use-angle=gl-egl`, on both lanes.
It needs no X display and keeps the same Mesa-D3D12 device: both browser versions now
report `(gl=egl-angle,angle=opengl)` and `ANGLE (Microsoft Corporation, D3D12 (NVIDIA
GeForce RTX 4070 Ti), OpenGL ES 3.1 Mesa 25.0.7-2~bpo12+1)`; a WebGL 2 context and the
WebGPU compatibility adapter both return. `npm run verify:bringup -- --check` reproduces
that bare-canvas/CDP measurement in seconds and distinguishes a host/browser failure
from a later app `window.__renderer` timeout before any suite starts.

- **WebGL 2 now runs on the card.** `--use-angle=gl-egl` with `GALLIUM_DRIVER=d3d12` in the
  browser's environment comes up as `ANGLE (Microsoft Corporation, D3D12 (NVIDIA GeForce
  RTX 4070 Ti), OpenGL ES 3.1)`. Measured against the SwiftShader lane it replaced: **170 vs
  22.7 renderer calls per second** on the identical scene, and the `flow` suite went from
  red-and-unfinished-after-ten-minutes to **green in 58 seconds**. Both halves are
  load-bearing, and the next container rebuild needs BOTH: without `libgl1`, `libglx-mesa0`
  and `libegl1` ANGLE has nothing to dlopen (`Could not dlopen libGL.so.1` → `Exiting GPU
  process due to errors during initialization`), and without the Gallium pin Mesa 25 serves
  llvmpipe while every interface still looks healthy (Mesa 22.3.6 chose d3d12 by itself;
  the 25.0.7 backport does not).
- **WebGPU runs on the card too, at the COMPATIBILITY level** (point 505, 05.08.2026).
  System Chrome exposes `navigator.gpu` on a secure-context page — the earlier "undefined"
  reading came from probing `about:blank`/`data:` URLs, which are not secure contexts — and
  the lane now rides Dawn's **OpenGLES** backend over the same Mesa-d3d12 chain WebGL 2
  uses: `--use-gl=angle --use-angle=gl-egl --use-webgpu-adapter=opengles
  --force-webgpu-compat`, no Vulkan flag and no ICD in sight. Measured against the software
  lane in the same session: **103.7 vs 15.3 renderer calls per second**, 487 KB frames
  against 29 KB, ANGLE reporting `D3D12 (NVIDIA GeForce RTX 4070 Ti), OpenGL 4.6`, no
  console error. `launch-args-core.mjs` wires it wherever the GL chain is installed and
  keeps the old software flags (ANGLE *and* Dawn both pinned to Chrome's bundled
  SwiftShader) as the fallback for a host without it — left to disagree, those two stacks
  report an adapter, initialise `isWebGPUBackend`, advance the frame counter and paint
  nothing (`Instance dropped in popErrorScope`, a black canvas behind a live HUD).
- **A black PRODUCTION screenshot is this host, not the build** (point 1201, 23.09.2026).
  An ad-hoc shot with bare `--headless=new --enable-unsafe-webgpu --enable-gpu` gets
  neither flag set above, so Dawn loses its instance and paints the black canvas — on
  the dev server exactly as on `vite preview`, /poc/ or the root deployment, with a
  moving FPS readout and `createBuffer … too large` beside the popErrorScope errors.
  The same two builds under `verifyLaunchOptions('webgpu', …)` both draw Cairo:
  `verification/1201-black-production-picture-headless.png`. Before reading a black
  picture as a defect, shoot it with the lane's options.
- **The level is a THIRD lane, not core coverage.** three.js always requests the
  `compatibility` feature level and then decides by `core-features-and-limits`; the GLES
  adapter carries none, so three sets `compatibilityMode`, drops MSAA and runs compat
  branches the player never enters. `assertBackend` therefore reads the level and the run
  record keeps it (`featureLevel`), `backend-lane-check.mjs` prints it, and
  `coveringRun(…, {featureLevel:'core'})` refuses a compat run — without that third signal
  the render-verify guard would book compat as the player's path, the same confusion class
  as software reported as hardware.
- **Core-level WebGPU is the open item.** It needs a Vulkan device, and Vulkan here means
  Dozen (dzn, Vulkan-on-D3D12). No distribution ships it — not Debian 12's Mesa 22.3.6, not
  the 25.0.7 backport — but it builds from the Debian mesa source
  (`sudo bash scripts/verify-host-setup.sh --with-dzn`) and `vulkaninfo` then enumerates
  `Microsoft Direct3D12 (NVIDIA GeForce RTX 4070 Ti)`. Chrome 151 still declines it, and the
  CAUSE is measured: that device reports `fullDrawIndexUint32 = false`, a feature Dawn's
  Vulkan backend requires outright, so it discards the physical device — which is the
  one-second SwiftShader answer, and no launch flag reaches into it (`--use-vulkan` steers
  Skia, `--use-webgpu-adapter` takes only `default|swiftshader|compat|opengles`). With the
  full ICD set visible a browser launched with `--enable-features=Vulkan` also HANGS at
  adapter time (>40 s, reproduced). So the build stays OPT-IN, the default install places no
  ICD — nothing can wander into the hang — and the remaining paths are a one-line
  `fullDrawIndexUint32` patch to the self-built dzn (a knowing specification lie, lane-only)
  or a browser that accepts a system Vulkan device. **Read this before rebuilding dzn: the
  verdict is worth more than the build.**

**What the SOFTWARE lane could not answer, measured 05.08.2026** — the reason the GLES lane
above is worth having. Re-run alone on a quiet machine, five suites stayed red on it and not
one red was a product defect: `polish`/`settings` fail four checks that measure a RATE the
lane cannot deliver (the goat's planted foot reports "MEASURED NOTHING, 1 usable stance
interval" against 23 on the WebGL lane; the dry-season reading never settles; the walking
footstep never fires — all green on WebGL 2, point 506), `benchmark` cannot finish its fixed
864-frame route inside 300 s (506), `enrichments` dies in a pixel probe on Playwright's
undeclared 30 s (492), and `invariants` loses the device mid-run and still reports `2 pass,
0 fail` (507). Its FRAMES carry the same shortfall — `100-cairo-giza-skyline.png` came back
29 KB against 568 KB from a lane with the GPU, an all-but-empty picture the shutter still
accepted (point 489). Never record acceptance screenshots from the software fallback lane.

**The `invariants` device loss, decided 20.11.2026 (point 507).** The renderer now awaits
`device.lost` and a suite fails at the loss, naming it. With that detector armed, one run of
`VERIFY_GL=webgpu npm test -- invariants` on the compatibility lane completed `2 pass, 0 fail,
0 console-errors` (`dcf3844e3`): the detector reported no loss on that attempt, which proves
nothing beyond that attempt. A CDP `Browser.crashGpuProcess` on this host reproduces the exact
05.08 message `A valid external Instance reference no longer exists`, so a lost GPU process is
one way to produce that message; whether a page teardown produces it too is untested, and what
caused it on 05.08 stays unconfirmed. The
player's benchmark of 20.11.2026 (weak Intel Gen-8 notebook) shows drawCalls 0 in every row.
That justifies the INVALID verdict, but it is not by itself proof of a device-loss event, nor
of its timing; whether the in-game notice would have fired there needs separate loss evidence.

Quiet, the hardware WebGL 2 lane kept (05.08.2026) five red checks under four named
points (500–503), each red twice: the leave capture and the two band probes (500/501) in `polish`, the calf that
does not drown and the High Atlas snow (502/503) in `enrichments`. The panorama reds appear
on both lanes and are those same defects. The dressing-growth check reporting
`samples [0,0,0,0,0]` failed in one run of two — the measures-nothing flake point 200 lists.
Nothing else on that lane was red then.

`scripts/verify-host-setup.sh` installs all of it (root, once, idempotent) and
`scripts/verify/backend-lane-check.mjs` proves the result at the PICTURE — it boots the
real game on each lane, reads the pixels back out of the canvas and names the device that
drew them, so a software rasteriser can never be reported as if it were the GPU.

**Two container facts worth keeping.** The image leaves `~/.config` owned by root; Chrome
derives its crash-database path from it, cannot create one, and aborts with
`chrome_crashpad_handler: --database is required` before a page loads (Playwright's own
launch routes around it, a bare one does not). And `deb.debian.org` moves between address
ranges, so an `apt-get` that worked an hour ago can fail. The supported, ADDITIVE fix is
`node scripts/firewall-allow.mjs <host> --net24`. Never re-run `init-firewall.sh` to
"refresh" it, and never `iptables -F/-X/-P`, `ipset destroy` or `iptables-restore`: they
flush every rule while the default policy stays DROP and can seal the container. A
PreToolUse guard refuses all four.

**Rotation is handled by the egress refresher.** `node scripts/batch-launcher.mjs --arm`
(the container's start path) starts `scripts/egress-refresh.mjs --daemon`, and every
launcher tick resurrects a dead one. It reads the domain list from the repository's
`.devcontainer/init-firewall.sh` — not the image copy — re-resolves it at about half the
shortest TTL with jitter into its own set `egress-dynamic` (entries time out after
15 min), and logs every failure as `EGRESS FAILURE …` in `.claude/egress-refresh.log`. The
session start-up check reports an unreachable OpenAI lane. Read-only check:
`node scripts/egress-refresh.mjs --check`.

Rendering needs a real GPU. Without one, Chrome falls back to SwiftShader, which drops the
frame rate to roughly one frame per second and makes every motion or interaction check
meaninglessly slow — a green run there proves nothing about timing. Under WSL2 the GPU
reaches the container through `--device=/dev/dxg`, a read-only bind mount of `/usr/lib/wsl`
and `LD_LIBRARY_PATH=/usr/lib/wsl/lib`. **If the host exposes no WSL GPU, that device
argument prevents the container from starting at all** — removing it and the mount is the
way back, at the cost of falling back to software rendering.

The working copy lives on a container volume at `/workspace/hoa` (since 04.08.2026), not on
a bind mount of the Windows filesystem. The reason is measured, on 300 small files: on the
9p bind **write 1590 ms, read 621 ms, stat 331 ms**, on the volume **5 ms / 3 ms / 1 ms** —
a factor of 200 to 300 per file operation. That, not Linux and not the tests, was why the
unit layer took twenty minutes and anything spawning a process per record took minutes.
`fill-workspace.sh` clones the volume from the Windows folder, which stays mounted
READ-ONLY at `/backup/hoa` as the backup it now is; `postCreateCommand` then runs
`npm install`, and the image creates the mount point owned by `node` so the volume inherits
that ownership. Since 04.08.2026 the image also grants `node` passwordless root, on the
user's decision that no step inside the container is handed back to him — the egress
firewall stays configured but is, against anything running as `node`, no longer a hard
boundary.

**The definition Docker reads is the host's, not this repository's.** VS Code builds from
`<devcontainer folder>/.devcontainer/` on the Windows side, mounted at `/workspace`; the
copy under `.devcontainer/` here exists so the definition travels with a clone. The two
drift silently: on 04.08.2026 the repository copy still held a `git clone` that the real
one had already replaced, and a rebuild from it would have failed. Change one, copy it to
the other in the same commit, and `diff` all four files (`Dockerfile`, `devcontainer.json`,
`fill-workspace.sh`, `init-firewall.sh`) when a container question comes up.

The image ships **npm 11**. The bundled npm 10.8.2 of `node:20` does not know
`package-lock.json`'s `libc` field and strips it silently, which left the tree dirty after
every container create.

The settings that live in the container definition take effect only on a container
rebuild, never on a restart; the live repairs above (the firewall top-up, the browser
flags) apply at once.
