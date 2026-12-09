// THE SHARED HALF OF THE POLISH THEME SUITES: one browser boot and the helpers
// every theme uses. `polish.mjs` (CLAUDE.md §7.1.31 and neighbours) was split by
// THEME into polish-panorama, polish-speech, polish-settlement, polish-children
// with polish-villagers and polish-villager-figures, so a red costs only its own theme's pass. A theme file
// imports this module (its top-level await boots the page) and calls
// `finishPolishSuite()` last. A section is a BLOCK SCOPE, so anything two themes
// use lives HERE, never inside one of them (scripts/verify/README.md).
// The section gate reads the RUNNING theme file (process.argv[1]), so
// `--section=<slug>` resolves against that theme's own declarations.
import { launchVerifyBrowser, assertBackend } from './_browser.mjs'
import { frameShutter } from './frameSubject.mjs'
import { installColliderProbe } from './colliderProbe.mjs'
import { sectionGate } from './sections.mjs'
import { sectionTag } from '../section-tag-core.mjs'
import { timingVerdict, laneFpsProbe, isWallCap } from './load-proof-core.mjs'
import { fileURLToPath } from 'node:url'
import { verifiedBase } from './server-stamp.mjs'

// The seed is applied by the launcher (verify-seed.mjs), so this is the plain URL.
export const BASE = await verifiedBase()
export const OUT = fileURLToPath(new URL('../../verification/', import.meta.url))
// SECTIONS (point 566). Every block of a theme suite is a named block that owns
// the settlement it works in: `if (section('<slug>')) { … }`. Without a request
// every one runs, in file order; `--section=<slug>` (VERIFY_SECTION) runs ONE of
// them, which is how repairing a single check stops costing the theme's whole
// pass. The names are read out of the RUNNING theme file (process.argv[1]) by
// scripts/verify/sections.mjs, so an unknown one is refused with the list of the
// real ones — and the run is stamped PARTIAL, never counted as suite coverage.
const sections = sectionGate({ onEnter: (name) => console.log(`# Starting section${sectionTag(name)}`) })
export const { section } = sections
if (sections.banner()) console.log(sections.banner())

let failures = 0
// `coverage` is a SUBJECT-DEPENDENT check's own sample count beside its named
// minimum (work-order 1136): `{ subjects, minimum, what }`. Below the minimum
// the line reads NOT-COVERING instead of green — the check saw too little to
// answer, which is neither a defect nor an all-clear.
// UNMEASURED (point 642): a check the lane could not answer — neither red nor
// green, counted and named again beside the verdict.
const unmeasuredChecks = []
export const unmeasured = (name, reason) => {
  console.log(`UNMEASURED  ${name} — ${reason}${sections.tag()}`)
  unmeasuredChecks.push({ name, reason })
}
// A TIMING check declares the frame rate it needs and is judged after it ran
// (timingVerdict): a success is PASS on any lane; a failure below the declared
// rate is UNMEASURED with the measured rate, a failure at or above it is red.
// The rate is measured at the check, and only for a failure: the boot reading
// can include a multi-second build hitch. Returns the UNMEASURED reason (null
// otherwise), so checks built on the same measurement can report UNMEASURED
// with it instead of asserting on a partial reading.
export const checkTiming = async (name, needFps, ok, detail) => {
  // A probe that fails leaves the rate unmeasured (null), never the boot reading:
  // a failure is UNMEASURED only on a rate measured now, else it stays red.
  const fps = ok ? null : await page.evaluate(laneFpsProbe, 2000).catch(() => null)
  const v = timingVerdict({ ok, needFps, measuredFps: fps })
  if (v.verdict === 'unmeasured') {
    unmeasured(name, v.reason)
    return v.reason
  }
  check(name, ok, detail)
  return null
}
export const check = (name, ok, detail, coverage = null) => {
  // The section tag goes AFTER the ' — ' separator: the check's NAME is its
  // identity for the red ledger and the baseline classifier and must not change.
  const tail = [detail, sections.tag().trim()].filter(Boolean).join('  ')
  const { status, failed, note } = sections.checkResult(name, ok, coverage)
  console.log(`${status}  ${name}${tail ? ' — ' + tail : ''}${note}`)
  if (failed) failures++
}

/**
 * Point 181: do the §2.5 panorama silhouettes stand on ground the frame really
 * DRAWS under them, or hang in the sky?
 *
 * The old gate compared each silhouette's y with the EYE_HEIGHT constant it had
 * just been placed at, so it passed for years while the picture showed animals
 * dangling over the captured band (the user's Cairo pyramid screenshot). This
 * one asks the rendered scene instead: stand the player on the silhouette's own
 * bearing, then ray-probe its feet — the first surface behind them must be no
 * further than the feet themselves. A floating silhouette finds nothing until
 * the panorama band or the sky dome, far beyond, and fails loudly.
 */
export const probeSilhouetteFooting = async (page, check, label) => {
  const count = await page.evaluate(() => Object.keys(window.__placePanoramaWildlifeInfo ?? {}).length)
  const rows = []
  // The probe BORROWS the camera — it walks the player onto every silhouette's
  // bearing — so it hands the pose back exactly as it found it. It used to reset
  // only x/z and leave the yaw on the last silhouette, and every frame taken
  // afterwards inherited that arbitrary aim: `93-orientation-highlight` was then
  // photographed from a camera facing a panorama animal, and whether a building
  // marker happened to be in the picture was luck (point 375 caught it).
  const pose = await page.evaluate(() => {
    const p = window.__placePlayer
    return p ? { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch } : null
  })
  for (let i = 0; i < count; i++) {
    const stood = await page.evaluate((idx) => {
      const it = (window.__placePanoramaWildlifeInfo ?? {})[idx]
      if (!it || !it.visible) return false
      const p = window.__placePlayer
      const r = (window.__placeLayout?.radius ?? 40) * 0.9
      const d = Math.hypot(it.x, it.z) || 1
      p.x = (it.x / d) * r
      p.z = (it.z / d) * r
      p.pitch = 0
      p.yaw = Math.atan2(-(it.x - p.x), -(it.z - p.z))
      return true
    }, i)
    if (!stood) continue
    // Let the camera follow the teleport before probing from it.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const row = await page.evaluate((idx) => {
      const it = (window.__placePanoramaWildlifeInfo ?? {})[idx]
      if (!it || !it.visible || !window.__placeRayHit) return null
      const hit = window.__placeRayHit(it.x, it.y, it.z)
      return {
        ratio: hit.hitDistance == null ? Infinity : hit.hitDistance / hit.targetDistance,
        name: hit.hitName ?? 'sky',
      }
    }, i)
    if (row) rows.push(row)
  }
  await page.evaluate((saved) => {
    const p = window.__placePlayer
    if (!p || !saved) return
    p.x = saved.x
    p.z = saved.z
    p.yaw = saved.yaw
    // `pitch` is part of the pose since point 392 (the view looks up and down),
    // so restoring it restores the aim the caller had.
    p.pitch = saved.pitch
  }, pose)
  check(
    `${label}: every panorama silhouette's feet meet drawn ground (point 181)`,
    rows.length >= 2 && rows.every((r) => r.ratio <= 1.05),
    `surface behind the feet [${rows.map((r) => `${r.ratio.toFixed(2)}×@${r.name}`).join(', ')}]`,
  )
}

const browser = await launchVerifyBrowser()
export const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
// Point 375: every frame below states the subject it must show — the settlement
// it stands in, the building it is aimed at, the overlay it documents — and the
// shutter proves that subject is in the picture before the file is written.
// `frame` itself is defined below the frame helpers: it first waits for the
// shader pipelines to settle (`awaitPlaceDrawn`).
const shutter = frameShutter(page, OUT)
// The collider geometry the wedged-adults and village sections read with (scripts/verify/colliderProbe.mjs).
await installColliderProbe(page)
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(BASE)
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => window.__game && window.__balance, null, { timeout: 60000 })
await page.waitForFunction(() => window.__renderer, null, { timeout: 60000 })
await assertBackend(page) // point 204: fail loud if the requested backend silently fell back
await page.waitForTimeout(4000)
// THE LANE'S MEASURED RATE (point 642), taken once from the running page and
// printed in the header, so every timing verdict below names the lane it was
// taken on. `checkTiming` and `waitForMoment` judge against it.
export const laneFps = await page.evaluate(laneFpsProbe, 2000).catch(() => null)
console.log(`lane rate: ${laneFps != null ? laneFps.toFixed(1) : 'unmeasured'} fps delivered — timing verdicts below were taken on this lane`)
await page.evaluate(() => {
  window.__balance.randomEventsEnabled = false
  window.__game.getState().setJournalOpen(false)
})

// SHARED STAGING (point 566). A section is a BLOCK SCOPE, so anything two of
// them use lives HERE, above them, never inside one of them — the shape
// scripts/verify/scope.test.mjs fails in the fast layer.

// Advance the scene by RENDERED frames. The headless frame time here swings
// between ~20 ms and well over a second, so every motion measurement below
// counts frames DRAWN rather than milliseconds elapsed: a fixed wall wait that
// happens to span a stall reads the same pose twice and reports the whole
// panorama as motionless, and one that spans a fast stretch moves a walker too
// little to measure. Both were seen turning green checks red on this suite.
export const nextFrames = (n) =>
  page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let left = count
        const tick = () => (left-- > 0 ? requestAnimationFrame(tick) : resolve())
        requestAnimationFrame(tick)
      }),
    n,
  )
/** Step frames until the page arrow `ready(arg)` reads true, capped. Returns
 *  whether it ever did — the caller ASSERTS on that, so a scene that never gets
 *  there fails loudly instead of quietly measuring nothing. */
export const stepUntil = async (ready, arg = null, capFrames = 240) => {
  if (await page.evaluate(ready, arg)) return true
  for (let f = 0; f < capFrames; f++) {
    await nextFrames(1)
    if (await page.evaluate(ready, arg)) return true
  }
  return false
}

/** Wait for a moment the app produces (point 642). The predicate runs once per
 *  rendered frame; the budget is `frames` rendered frames AND at least `minMs`,
 *  so a fast lane waits no less than a wall budget did and a slow lane gets the
 *  same number of chances. `wallCapped` says the hang guard ended the wait first:
 *  the lane could not deliver the budget, and the caller reports UNMEASURED. Any
 *  other rejection (the predicate threw) is re-thrown, never wall-capped. */
export const waitForMoment = async (predicate, { frames, minMs, wallCapMs }) => {
  await page.evaluate((src) => {
    window.__moment = { n: 0, t0: performance.now(), fn: new Function('return (' + src + ')')() }
  }, predicate.toString())
  return page
    .waitForFunction(
      ({ budget, min }) => {
        const m = window.__moment
        m.n++
        const v = m.fn()
        if (v) return { value: v, frames: m.n }
        return m.n >= budget && performance.now() - m.t0 >= min ? { value: null, frames: m.n } : null
      },
      { budget: frames, min: minMs },
      { timeout: wallCapMs, polling: 'raf' },
    )
    .then((h) => h.jsonValue())
    .catch(async (err) => {
      if (!isWallCap(err)) throw err
      return { value: null, frames: await page.evaluate(() => window.__moment?.n ?? 0).catch(() => 0), wallCapped: true }
    })
}

/**
 * Step frames until the shader-pipeline set is WARM: nothing compiling and, on
 * WebGL 2, nothing waiting for its throttled first-use release
 * (`window.__shaderPipelines`, src/render/asyncPipelines.ts). Until then
 * three.js silently SKIPS every object whose pipeline is not ready, so a freshly
 * entered place draws as pure fog — the frames 93, 102, 148 and 690 of point
 * 1129, which in the unsplit run only looked right because earlier sections had
 * warmed the same materials. Warm must HOLD for a few frames, because an object
 * drawn for the first time starts its pipeline a frame later. A set that never
 * settles is a red check; the shot is still taken, for the record.
 */
export const awaitPlaceDrawn = async (label, capFrames = 900) => {
  let warmRun = 0
  for (let f = 0; f < capFrames; f++) {
    const s = await page.evaluate(() => window.__shaderPipelines?.() ?? null)
    warmRun = !s || (s.pending === 0 && s.queued === 0) ? warmRun + 1 : 0
    if (warmRun >= 3) return true
    await nextFrames(1)
  }
  const s = await page.evaluate(() => window.__shaderPipelines?.() ?? null)
  check(`${label}: the shader pipelines settle before the shot (point 1129)`, false, JSON.stringify(s))
  return false
}

/** The frame shutter (point 375), behind the pipeline wait above. */
export const frame = async (name, decl, extra) => {
  await awaitPlaceDrawn(name)
  return shutter(name, decl, extra)
}

/**
 * Stand in `id` by a DIRECT place->place enter (no travel scene, so no panorama
 * capture — that is what the capture section's fallback check reads). It is the
 * setup the sections that work "wherever the suite happens to stand" own for
 * themselves; a no-op once the place is already the one asked for, so a whole
 * run walks exactly the path it always did.
 */
export const goToPlace = async (id) => {
  if ((await page.evaluate(() => window.__game.getState().placeId)) === id) return
  await page.evaluate((want) => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
    g.enterPlace(want)
  }, id)
  await page
    .waitForFunction((want) => window.__game.getState().placeId === want && !!window.__placeLayout, id, { timeout: 40000 })
    .catch(() => {})
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  // The layout exists before the place is DRAWN; wait for that too (point 1129).
  await awaitPlaceDrawn(`entering ${id}`)
}

/**
 * The END of every polish theme suite, called as its last statement: the
 * unrun-section failure, the open questions, the console-error gate and the
 * exit code. One copy, so no theme can drop a gate the others keep.
 */
export async function finishPolishSuite() {
  // A selected section that never executed is a FAILURE, not a quiet pass: it is
  // the one way a --section run could report green having verified nothing.
  const unrun = sections.unrun()
  if (unrun) check('the selected section actually ran', false, unrun)

  // WHAT THIS RUN COULD NOT ANSWER (work-order 1136). A check that saw too few
  // subjects is neither red nor green, so its exit code says nothing about it —
  // which is why the open questions are named again beside the verdict, where a
  // reader of the summary cannot walk past them.
  for (const n of sections.notCovering()) {
    console.log(
      `NOT-COVERING  ${n.check} — ${n.seen} of a needed ${n.minimum} ${n.what} seen` +
        `${n.section ? `  [section: ${n.section}]` : ''}`,
    )
  }

  for (const u of unmeasuredChecks) console.log(`UNMEASURED  ${u.name} — ${u.reason}`)
  if (unmeasuredChecks.length) console.log(`unmeasured checks: ${unmeasuredChecks.length} (they did not run; not both-backend coverage)`)
  console.log('console errors:', errors.length)
  // A dev assert carries its diagnosis at the end (e.g. the census kinds that
  // grew), so it is printed longer than an ordinary console error.
  for (const e of errors) console.log('ERR:', e.slice(0, e.startsWith('[ASSERT]') ? 1500 : 300))
  // Said again where the verdict is read: a green one-section run is not a green
  // suite, and nothing downstream may quote it as one.
  if (sections.banner()) console.log(sections.banner())
  await browser.close()
  process.exit(failures > 0 || errors.length > 0 ? 1 : 0)
}
