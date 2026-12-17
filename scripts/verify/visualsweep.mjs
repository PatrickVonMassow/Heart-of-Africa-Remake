// Point 203 (C) — the VISUAL SWEEP, the primary bug-finding net. A jump only
// POSITIONS; most bugs appear while MOVING and OVER TIME, so at each spot this
// DRIVES (holds a walk) and captures a FILMSTRIP of frames along the path, and
// lets the emergent scene run — so the frames can be VISUALLY inspected for
// anomalies the way a player finds them, but exhaustively. It also varies the
// CALENDAR for the weather-bearing spots. This script only CAPTURES; the finding
// is the inspection of the images. Not a pass/fail suite.
//
// Env: BASE_URL (dev server — the sweep drives the dev hooks), SWEEP_OUT (folder),
// VERIFY_GL (webgl|webgpu).
import { launchVerifyBrowser, assertBackend } from './_browser.mjs'
import { frameShutter, jumpBeside } from './frameSubject.mjs'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { verifiedBase } from './server-stamp.mjs'

const BASE = await verifiedBase()
const OUT = process.env.SWEEP_OUT ?? fileURLToPath(new URL('../../verification/sweep/', import.meta.url))
fs.mkdirSync(OUT, { recursive: true })

// (name, lat, lon, month) — month optional (0-11) to probe a season. A spot with
// wildlife/water/coast to exercise the movement + anchoring + drama classes.
const SPOTS = [
  ['maasai-savanna', -2.5, 36.4],
  ['cairo-coast', 30.05, 31.25],
  ['nile-bank', 25.6, 32.6],
  ['zambezi-bank', -16.5, 26.5],
  ['congo-jungle', 0.4, 22.5],
  ['lake-edward', -0.35, 29.6],
  ['sahel-harmattan', 14.0, 2.0, 0], // January — harmattan pall
  ['sahel-wet', 14.0, 2.0, 7], // August — wet
  ['aswan-flood', 24.1, 32.9, 9], // October — Nile flood crest
  ['okavango-dryflood', -19.3, 22.9, 6], // July — dry-season flood
]

const browser = await launchVerifyBrowser()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(BASE)
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => window.__game && window.__ui, null, { timeout: 60000 })
await page.waitForFunction(() => window.__renderer, null, { timeout: 60000 })
await assertBackend(page) // point 204: fail loud if the requested backend silently fell back
await page.evaluate(() => {
  window.__ui.getState().setWheelZoomEnabled(true)
  // Do-not-disturb keeps discovery entries from re-opening the journal over the
  // frames (closing per shot lost the race against mid-drive discoveries).
  window.__ui.getState().setJournalDnd(true)
  window.__game.getState().setJournalOpen(false)
  window.__balance.randomEventsEnabled = false
})
await page.waitForTimeout(2000)

const shot = frameShutter(page, OUT)
for (const [name, lat, lon, month] of SPOTS) {
  // Start beside moving water so the current cannot carry the traveller
  // out of sight before the filmstrip's first, geographically named frame.
  if (!(await jumpBeside(page, lat, lon, `${name}-f0`))) continue
  await page.evaluate((mo) => {
    window.__ui.getState().setTravelZoom(0.5)
    // The real month API (the first sweep's setDebugMonth was a silent no-op).
    if (mo != null) window.__game.getState().debugJumpToMonth(mo)
  }, month)
  await page.waitForTimeout(2500) // settle the jump lerp + let wildlife stream in
  // Drive a filmstrip: hold forward and grab a frame every ~1.8 s of wall clock so the
  // movement/streaming/emergent bugs (pop-in, jumping flora, pacing, snagging)
  // show up between frames.
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' })))
  for (let f = 0; f < 4; f++) {
    await page.waitForTimeout(1800) // wall-clock cadence — a capture, not an assertion
    // Keep the journal from covering the scene — belt and braces beside the
    // do-not-disturb above, for any entry that still opens it.
    await page.evaluate(() => window.__game.getState().setJournalOpen(false))
    // The first frame of each filmstrip claims the named spot and is checked
    // against the live camera; the later ones deliberately drive AWAY from it,
    // which is what the strip is for — declared rather than inferred (pt. 375).
    await shot(
      `${name}-f${f}`,
      f === 0
        ? { world: { lat, lon }, label: name, settle: false }
        : { general: `frame ${f} of the ${name} filmstrip — the traveller is deliberately driving away from the spot`, settle: false },
    )
  }
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' })))
  // The calendar is NOT reset between spots: a spot without a month inherits the
  // last jumped one (there is no setDebugMonth to clear it).
}

console.log('console errors:', errors.length)
for (const e of errors) console.log('ERR:', e.slice(0, 200))
await browser.close()
console.log(`SWEEP DONE — ${SPOTS.length} spots x 4 frames in ${OUT}`)
