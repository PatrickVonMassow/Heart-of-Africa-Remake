// Shared Playwright boot helpers for the verify suites and scratch probes
// (process point 4, 2026-07-14): every script repeated the same launch /
// clear / wait-for-game block — this is its shared home. The suites' own
// backend-asserting launch lives in _browser.mjs.
import { chromium } from 'playwright'
import { webglLaunchOptions } from './launch-args-core.mjs'
import { applySeedRoute } from './verify-seed.mjs'
import { verifiedBase } from './server-stamp.mjs'

export const BASE = await verifiedBase()

/** Launch a page and boot the game to a fresh state (localStorage cleared).
 *  Returns { browser, page, errors } — errors collects console/page errors. */
export async function bootGame({ viewport = { width: 1440, height: 900 } } = {}) {
  // Same WebGL 2 lane as launchVerifyBrowser, args chosen by PLATFORM (point 475 —
  // --use-angle=d3d11 is Direct3D and exists only on Windows, where this yields the
  // identical list it always did). bootGame stays a plain launch: it is also used by
  // scratch probes, which must not arm the render-verify run recorder.
  // Same world seed as launchVerifyBrowser, by the same route (point 557): a scratch
  // probe that reproduces a suite's finding must meet the suite's world.
  const browser = applySeedRoute(await chromium.launch(webglLaunchOptions(process.platform, process.env.VERIFY_ANGLE)))
  const page = await browser.newPage({ viewport })
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForFunction(() => window.__game && window.__balance, null, { timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.evaluate(() => {
    window.__balance.randomEventsEnabled = false
    window.__game.getState().setJournalOpen(false)
  })
  return { browser, page, errors }
}

/** Leave the start place and wait for the travel scene (rivers built). */
export async function enterTravel(page) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    g.setJournalOpen(false)
    g.leavePlace()
  })
  await page.waitForFunction(() => window.__rivers, null, { timeout: 60000 })
  await page.waitForTimeout(1200)
}

/** Jump near a position in travel, then enter a place and wait for it. */
export async function jumpAndEnter(page, lat, lon, placeId) {
  await page.evaluate(([la, lo]) => window.__game.getState().debugJumpTo(la, lo), [lat, lon])
  await page.waitForTimeout(1500)
  await page.evaluate((id) => window.__game.getState().enterPlace(id), placeId)
  await page.waitForFunction(
    (want) => window.__game.getState().placeId === want && !!window.__placePlayer,
    placeId,
    { timeout: 30000 },
  )
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await page.waitForTimeout(1500)
}
