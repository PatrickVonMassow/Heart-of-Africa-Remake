// Pure decision core for the SCENE-READINESS WAIT (point 489).
//
// A frame must wait for the PICTURE, not for the clock. The shutter (point 375)
// proves the frame's SUBJECT is in the picture — but a subject projects into an
// empty grey frame exactly as well as into a finished one, so the shutter alone
// accepted frames the world had not been drawn into yet. After entering the
// travel scene on the original Linux host, the renderer took 30 s to build up
// to 222 draw calls and 745k triangles. Two suites wrote
// blank frames through that gap and exited 0 — `world` a 47 kB empty village,
// `collision` an empty `52-collision-port-wall.png` — because both waited on
// something that an EMPTY scene satisfies FASTEST of all (a healthy frame rate).
//
// The signal that means "the picture is finished" is the renderer's own
// per-frame counters standing still: `info.render.drawCalls` and
// `info.render.triangles`. Not the cumulative `info.render.calls` — that one
// counts render passes since start-up and climbs forever, on every host, built
// or not.
//
// The judgement is on the SPREAD over a trailing window, not on growth alone: a
// count that FALLS is a region unloading after a jump, which is no more a
// finished picture than one that climbs. The window is wide because the
// streaming curve is STEPPED (point 499 traced a 4 s plateau mid-build), and the
// tolerance is RELATIVE because a finished scene never stands perfectly still —
// wildlife and dressing entering and leaving the frustum moved the counts by
// 1-7 % of their value in every measured settled state, while a half-built one
// moved by 20-98 %.
//
// Everything here is data-in / verdict-out so the Vitest layer can pin it
// (`scripts/verify/sceneReady.test.mjs`); the browser work — installing the
// in-page sampler, polling it, refusing the frame — lives in
// `scripts/verify/frameSubject.mjs`.

const MEASURED_STREAMING_PLATEAU_MS = 4000 // point 499, mid-build
const PLATEAU_MARGIN_FACTOR = 2

/**
 * Calibrated on the container host this point was measured on (05.08.2026);
 * every value is overridable per capture.
 * - `quietMs`   how long the counters must hold still: twice the longest
 *               measured mid-build streaming plateau.
 * - `tolerance` relative spread that still counts as "standing still".
 * - `minTriangles` rejects the initial wash. On the Cairo travel transition
 *               with seed 42, a WebGL 2 wash held at 3,169 triangles and the
 *               finished view reached 680,527 on both backends. The 20k floor
 *               also allows for the earlier 14–16k wash recorded by world.mjs.
 * - `minSamples` fewer readings than this cannot describe a window.
 * - `pollMs`    how often the in-page buffer is read out.
 * - `timeoutMs` generous on purpose: a wait that ends too early writes a false
 *               picture, one that ends late only costs seconds.
 */
export const SCENE_READY_DEFAULTS = {
  quietMs: MEASURED_STREAMING_PLATEAU_MS * PLATEAU_MARGIN_FACTOR,
  tolerance: 0.1,
  minTriangles: 20000,
  minSamples: 4,
  pollMs: 500,
  timeoutMs: 120000,
}

/**
 * How much of the picture this frame has to wait for. Three answers:
 *
 *   'none'    a clipped or locator-bound element frame.
 *   'drawn'   a frame DELIBERATELY taken in motion (`settle: false` — the
 *             crocodile's lunge, the lioness over her cub, the fire line). It
 *             must not be empty paper, but it may not wait for the scene to
 *             stand still either: what it photographs is a moment, and a full
 *             quiet window would photograph the aftermath instead.
 *   'settled' everything else — the counts must have stopped moving.
 *
 * `sceneReady: true|false` explicitly requests or waives the full wait.
 */
export function sceneReadyMode(d) {
  if (typeof d?.sceneReady === 'boolean') return d.sceneReady ? 'settled' : 'none'
  if (d?.kind === 'element' && (d.clip || d.locator)) return 'none'
  return d?.settle === false ? 'drawn' : 'settled'
}

/** Does this frame wait for the picture at all? */
export function needsSceneReady(d) {
  return sceneReadyMode(d) !== 'none'
}

const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** min/max/spread of one metric over the window, plus its relative spread. */
function spreadOf(samples, key) {
  let min = Infinity
  let max = -Infinity
  for (const s of samples) {
    const v = finite(s?.[key])
    if (v < min) min = v
    if (v > max) max = v
  }
  if (!samples.length) return { min: 0, max: 0, spread: 0, ratio: 0 }
  const spread = max - min
  return { min, max, spread, ratio: max > 0 ? spread / max : spread > 0 ? 1 : 0 }
}

const round = (n) => Math.round(n)

/**
 * Is the scene finished building?
 *
 * `samples` is the in-page buffer: `[{ t, frame, drawCalls, triangles }, …]`, oldest
 * first, `t` in wall-clock ms. `null`/`undefined` means the page could not be
 * asked at all (no `window.__renderer` — a production build has no dev hook);
 * that is reported as `unavailable`, NOT as "not ready", because no amount of
 * waiting would change it.
 *
 * `mode` says how much is demanded (see `sceneReadyMode`): 'settled' — the
 * default — asks for a drawn picture that has stopped moving, 'drawn' only that
 * there is a picture at all.
 *
 * Returns { ready, reason, unavailable?, spanMs, samples, drawCalls, triangles }.
 */
export function judgeSceneReady(samples, opts = {}) {
  const o = { ...SCENE_READY_DEFAULTS, ...opts }
  const now = typeof o.now === 'number' ? o.now : Date.now()
  if (samples == null) {
    return {
      ready: false,
      unavailable: true,
      reason: 'window.__renderer is not installed — no scene here, or a production build without the dev hook, so readiness cannot be judged',
      spanMs: 0,
      samples: 0,
      drawCalls: spreadOf([], 'drawCalls'),
      triangles: spreadOf([], 'triangles'),
    }
  }
  const all = Array.isArray(samples) ? samples.filter((s) => s && Number.isFinite(s.t)) : []
  // The window REACHES BACK past the quiet period rather than starting inside
  // it: the last reading taken at or before the boundary is kept, so a window
  // that covers `quietMs` really does span `quietMs`. Starting at the first
  // sample INSIDE the boundary would leave the span one sampling interval short
  // of the quiet time forever, and no scene could ever be called ready.
  const edge = all.findLastIndex((s) => s.t <= now - o.quietMs)
  const win = edge >= 0 ? all.slice(edge) : all.slice()
  const drawCalls = spreadOf(win, 'drawCalls')
  const triangles = spreadOf(win, 'triangles')
  const spanMs = win.length ? win[win.length - 1].t - win[0].t : 0
  const base = { spanMs, samples: win.length, drawCalls, triangles }

  if (!all.length) return { ...base, ready: false, reason: 'the renderer has not been sampled yet' }
  if (triangles.max <= 0 || drawCalls.max <= 0) {
    return { ...base, ready: false, reason: `no frame has been drawn yet (${drawCalls.max <= 0 ? '0 draw calls' : '0 triangles'})` }
  }
  // The FLOOR is asked of every mode: a frame taken in motion may be a moment,
  // but it may not be empty paper. It reads the LAST sample rather than the
  // window's peak, because in 'drawn' mode there is no window to speak of yet.
  const drawn = finite(all[all.length - 1].triangles)
  if (drawn < o.minTriangles) {
    return {
      ...base,
      ready: false,
      reason: `only ${drawn} triangles are drawn — below the ${o.minTriangles} a drawn scene never falls under, so this is empty paper`,
    }
  }
  // Point 1221: three.js SKIPS every object whose shader pipeline is not ready
  // (src/render/asyncPipelines.ts), so a slow WebGL 2 link can hold the counts
  // still for longer than `quietMs` while the place ground is simply missing.
  // The latest reading must show the pipeline set warm; a page without the
  // hook (`pending` absent) is judged on the counts alone. Asked of 'drawn'
  // too: a frame in motion may be a moment, but a WebGL 2 frame taken while
  // pipelines link lacks whole objects (the Bambara Chief and villagers).
  const last = all[all.length - 1]
  if (Number.isFinite(last.pending) && (last.pending > 0 || finite(last.queued) > 0)) {
    return {
      ...base,
      ready: false,
      reason: `shader pipelines are still compiling (${last.pending} pending, ${finite(last.queued)} queued) — objects without one are not drawn yet`,
    }
  }
  if (o.mode === 'drawn') {
    return { ...base, ready: true, reason: `${drawn} triangles are drawn; this frame is deliberately taken in motion and waits for no more` }
  }
  if (win.length < o.minSamples || spanMs < o.quietMs) {
    return {
      ...base,
      ready: false,
      reason: `the scene has stood still for only ${round(spanMs)} ms of the ${o.quietMs} ms the wait asks for (${win.length} reading(s))`,
    }
  }
  // Require a recent advance as well as a quiet history. A loop that stopped
  // near the end of the window can still have different first and last IDs.
  // Two polling intervals give the sampler room for a duplicate reading.
  const recent = win.findLast((s) => s.t <= last.t - 2 * o.pollMs) ?? win[0]
  if (!Number.isFinite(last.frame) || !Number.isFinite(recent.frame) || last.frame <= recent.frame) {
    return { ...base, ready: false, reason: 'the renderer frame counter is not advancing' }
  }
  if (triangles.ratio > o.tolerance) {
    return {
      ...base,
      ready: false,
      reason: `the triangle count is still moving (${triangles.min} → ${triangles.max} within ${round(spanMs)} ms, ${(triangles.ratio * 100).toFixed(1)} %)`,
    }
  }
  if (drawCalls.ratio > o.tolerance) {
    return {
      ...base,
      ready: false,
      reason: `the draw-call count is still moving (${drawCalls.min} → ${drawCalls.max} within ${round(spanMs)} ms, ${(drawCalls.ratio * 100).toFixed(1)} %)`,
    }
  }
  return {
    ...base,
    ready: true,
    reason: `${drawCalls.max} draw calls and ${triangles.max} triangles held still for ${round(spanMs)} ms`,
  }
}

/**
 * Poll until the scene is ready, or say that it never was.
 *
 * The I/O is injected — `read()` returns the sample buffer (or `null`), `sleep`
 * waits, `now` reads the clock — so the whole wait INCLUDING its timeout path is
 * pinned in the Vitest layer without a browser. It raises no error of its own
 * (a rejection from the injected `read`/`sleep` still propagates): the caller
 * decides what a timeout means for its frame.
 */
export async function awaitSceneReady({ read, sleep, now = Date.now, ...opts } = {}) {
  const o = { ...SCENE_READY_DEFAULTS, ...opts }
  const started = now()
  for (;;) {
    const verdict = judgeSceneReady(await read(), { ...o, now: now() })
    const waitedMs = now() - started
    if (verdict.ready || verdict.unavailable) return { ...verdict, timedOut: false, waitedMs }
    if (waitedMs >= o.timeoutMs) return { ...verdict, timedOut: true, waitedMs }
    await sleep(o.pollMs)
  }
}

/**
 * The loud refusal. First line keeps the `FAIL  <name> — <detail>` shape the run
 * triage parses (`baseline-classify-core.mjs`), so a frame refused for an
 * unfinished picture is a check like any other.
 */
export function formatSceneReadyFailure(frame, verdict, opts = {}) {
  const o = { ...SCENE_READY_DEFAULTS, ...opts }
  return [
    `FAIL  frame ${frame} — the scene never finished drawing: ${verdict.reason}`,
    `      waited ${round(verdict.waitedMs ?? 0)} ms of ${o.timeoutMs} ms; last reading ${verdict.drawCalls.max} draw calls / ${verdict.triangles.max} triangles`,
    `      The frame was NOT written. A half-drawn picture is a false one (point 489):`,
    `      give the host more time (timeoutMs), or fix what keeps the scene from settling.`,
  ].join('\n')
}

/** The one-line note that goes with a frame the wait cleared. */
export function formatSceneReadyPass(verdict) {
  if (!verdict) return ''
  if (verdict.unavailable) return ' [scene readiness not judged — the page installs no renderer hook]'
  return ` [scene ready: ${verdict.drawCalls.max} draw calls / ${verdict.triangles.max} triangles, waited ${round(verdict.waitedMs ?? 0)} ms]`
}
