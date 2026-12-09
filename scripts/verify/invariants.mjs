// Pillar 1 of point 184: a CONTINUOUS global-invariant harness. Where enrichments
// SPOT-checks one region, this DRIVES a long route across regions/biomes and checks
// global invariants — every frame for each NEWLY joined animal (I1), every tenth
// frame over all living wildlife (I5) — via frustum projection
// (window.__camera.onScreen — the point-172 picture standard, never an assumed
// radius) and the sim clock (point 177). It runs at the ACHIEVABLE zoom 0.5 (the
// hardest reachable view, point 172) on whichever backend VERIFY_GL selects, so the
// WebGPU-only class is hunted on the real backend the player uses.
//
// It covers the invariants with an UNAMBIGUOUS driven test: I1 (NO POP-IN — no animal
// may appear INSIDE the rendered frame the frame it first joins the herds, the class
// the user hit repeatedly, points 165/183) and I5 (no living animal on an impassable
// OCEAN cell — the §19.5 open-ocean backstop). Deliberately NOT layered in here:
//  - I3 wedge / I4 drama-resolves / I7 predator tunnelling are EVENT-driven and rarely
//    fire under a moving-player drive; the enrichments suite STAGES them explicitly,
//    which is the right place for them.
//  - I6 interpenetration has no clean driven threshold: the game PACKS herds tightly
//    and leaves predators UNRENDERED (point 146), so a distance bar flags intended
//    clustering — "too close" needs the engine's own separation equilibrium, which the
//    enrichments §19.5 body-spacing spot check already owns (tried here and reverted).
//  - I2 floating needs a rendered-y hook the data model does not expose.
import { launchVerifyBrowser, assertBackend } from './_browser.mjs'
import { sectionGate } from './sections.mjs'
import { verifiedBase } from './server-stamp.mjs'

const BASE = await verifiedBase()

// SECTIONS (points 566/595). The unit that costs time here is a ROUTE STOP — a
// jump, a warm-up drive and twelve driven sim-seconds of frame-by-frame scanning,
// six of them per run — so each stop is its own section. The shape differs from
// the other suites (a section SELECTS its stop rather than wrapping its checks)
// because the two invariants are judged over the whole driven route at the end;
// a partial run then judges them over the stops that ran, and is stamped PARTIAL
// like every other one. The names are read out of THIS FILE by
// scripts/verify/sections.mjs, so an unknown one is refused with the list of the
// real ones.
const sections = sectionGate()
const { section } = sections
if (sections.banner()) console.log(sections.banner())

let failures = 0
const check = (name, ok, detail) => {
  // The tag goes AFTER the ' — ' separator: the check's NAME is its identity for
  // the red ledger and the baseline classifier and must not change.
  const tail = [detail, sections.tag().trim()].filter(Boolean).join('  ')
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${tail ? ' — ' + tail : ''}`)
  if (!ok) failures++
}

const browser = await launchVerifyBrowser()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))

// Bring the page to a ready, configured travel state. Reused to RECOVER after a lost
// graphics context on the sustained multi-region drive (see the route loop below).
async function prepPage() {
  await page.waitForFunction(() => window.__game && window.__ui, null, { timeout: 60000 })
  await page.waitForFunction(() => window.__renderer, null, { timeout: 60000 })
  await assertBackend(page)
  await page.evaluate(() => {
    window.__ui.getState().setWheelZoomEnabled(true)
    window.__game.getState().setJournalOpen(false)
    window.__balance.randomEventsEnabled = false
  })
  await page.waitForTimeout(3000)
}

await page.goto(BASE)
await page.evaluate(() => localStorage.clear())
await page.reload()
await prepPage()

// Representative regions/biomes to drive through (lat, lon of a spot with wildlife).
// The dry-season override keeps the shore seeders active (the point-183 pop path).
// Each stop is DECLARED as a section, one literal call per stop, because the
// declarations are read out of this file as text — a `section(stop.name)` inside
// the loop below would declare nothing a CLI argument could name.
const ROUTE = []
if (section('maasai-savanna')) ROUTE.push({ name: 'maasai-savanna', lat: -2.5, lon: 36.4 })
if (section('congo-jungle')) ROUTE.push({ name: 'congo-jungle', lat: 0.4, lon: 22.5 })
if (section('sahel')) ROUTE.push({ name: 'sahel', lat: 14, lon: 2 })
if (section('nile-corridor')) ROUTE.push({ name: 'nile-corridor', lat: 25.6, lon: 32.6 })
if (section('zambezi-south')) ROUTE.push({ name: 'zambezi-south', lat: -16.5, lon: 26.5 })
if (section('west-guinea')) ROUTE.push({ name: 'west-guinea', lat: 7.5, lon: -6 })

// Drive one stop at the achievable zoom 0.5, scanning EVERY frame for a new animal
// that is on-screen the frame it joins (I1). Continuous held-key driving keeps the
// camera glued to the player, so a later camera reveal never counts as a pop.
const drivePopIn = (stop) =>
  page.evaluate(async (stop) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    window.__game.getState().debugJumpTo(stop.lat, stop.lon)
    window.__ui.getState().setTravelZoom(0.5)
    window.__ui.getState().setSeasonWetnessOverride(0)
    await sleep(1500) // let the jump's big camera lerp finish before driving
    const herds = window.__wildlife.herdsRef.current
    const SP = Object.keys(herds)
    // Drive N sim-seconds, running onFrame each frame. Continuous held-key driving
    // keeps the camera GLUED to the player (small lag), so no teleport-lerp sweep.
    const driveFor = (simSecs, onFrame) =>
      new Promise((resolve) => {
        const s0 = window.__wildlife.simTime()
        const tick = () => {
          if (onFrame) onFrame()
          if (window.__wildlife.simTime() - s0 < simSecs) requestAnimationFrame(tick)
          else resolve()
        }
        requestAnimationFrame(tick)
      })
    const prevSpeed = window.__balance.travelSpeed
    window.__balance.travelSpeed = 6
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }))
    // WARMUP: drive a few sim-seconds WITHOUT scanning so the region's post-jump
    // streaming/seeding settles — that initial population is not a driving pop (the
    // teleport-artifact the point-165 check warns about). Only AFTER it settles do we
    // baseline `seen`, so the scan below counts only genuinely NEW on-screen spawns.
    await driveFor(6, null)
    const seen = new Set()
    for (const sp of SP) for (const a of herds[sp] ?? []) seen.add(a)
    const pops = []
    const oceanViols = []
    const seedNum = window.__game.getState().seed
    const U = 10
    let frame = 0
    await driveFor(12, () => {
      const pos = window.__game.getState().pos
      for (const sp of SP)
        for (const a of herds[sp] ?? []) {
          if (seen.has(a)) continue
          seen.add(a)
          // I1: a NEW animal must not appear inside the frame. Tag the spawn path so
          // a finding can be traced (shoreSeed = the dry-shore guarantee, chunk = the
          // ordinary/vicinity spawn, young = a calf, drink = a shore visitor).
          if (!a.dead && window.__camera.onScreen(a.x, a.z)) {
            // `dist` is from the traveller, who sits ABOVE the picture centre
            // (design.md §2.1 south reach) — `ndcY` says where in the frame it
            // popped (+1 top edge, -1 bottom edge) for the triage.
            pops.push({
              region: stop.name,
              sp,
              dist: +Math.hypot(a.x - pos.x, a.z - pos.z).toFixed(1),
              ndcY: +window.__camera.ndc(a.x, a.z).y.toFixed(2),
              shoreSeed: !!a.shoreSeed,
              chunk: a.chunk ?? null,
              young: !!a.young,
              drink: !!a.drink,
            })
          }
        }
      // I5 (throttled ~1/3 s): no living animal may stand on an OCEAN cell (the
      // impassable sea) — the §19.5 open-ocean backstop must catch every stray. A
      // STATE check, so a periodic sample suffices (and keeps the frame loop light).
      if (frame++ % 10 === 0) {
        for (const sp of SP)
          for (const a of herds[sp] ?? []) {
            if (a.dead) continue
            if (window.__terrainType(-a.z / U, a.x / U, seedNum) === 'ocean') {
              oceanViols.push({ region: stop.name, sp, x: +a.x.toFixed(0), z: +a.z.toFixed(0) })
            }
          }
      }
    })
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }))
    window.__balance.travelSpeed = prevSpeed
    window.__ui.getState().setSeasonWetnessOverride(null)
    return { pops, oceanViols }
  }, stop)

const allPops = []
const allOcean = []
let recovered = false // a region needed a reload-recovery; its teardown errors are benign
for (const stop of ROUTE) {
  let res = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      res = await drivePopIn(stop)
      break
    } catch (e) {
      // The sustained multi-region drive can lose the graphics context under headless
      // (a page-level "execution context was destroyed"); recover by reloading and
      // re-running just this region rather than failing the whole suite on a transient.
      // Two retries keep the per-region miss rate negligible across the route (six
      // stops when no --section narrows it).
      if (attempt === 3) throw e
      recovered = true
      console.log(`  route ${stop.name}: recovering from a failed drive (${e?.message ?? e}) — reloading and retrying`)
      await page.goto(BASE)
      await prepPage()
    }
  }
  allPops.push(...res.pops)
  allOcean.push(...res.oceanViols)
  console.log(`  route ${stop.name}: ${res.pops.length} pop(s), ${res.oceanViols.length} ocean`)
}
check(
  'I1 no pop-in: no animal appears inside the frame the frame it joins, across the driven route (point 184 Pillar 1)',
  allPops.length === 0,
  JSON.stringify(allPops.slice(0, 15)),
)
check(
  'I5 no animal on the impassable ocean, across the driven route (point 184 Pillar 1)',
  allOcean.length === 0,
  JSON.stringify(allOcean.slice(0, 15)),
)

// When a region was recovered by reload, the crashed attempt's page tore down
// mid-frame — its driveFor tick read window.__wildlife.simTime() on the vanishing
// context and threw a benign "undefined (reading 'simTime')" pageerror. Drop those
// teardown artifacts (only when a recovery actually happened) so a recovered run that
// PASSED its invariants is not failed by its own crash noise.
const realErrors = recovered
  ? errors.filter((e) => !/simTime|Execution context was destroyed|navigation/i.test(e))
  : errors

// A selected section that never executed is a FAILURE, not a quiet pass: it is
// the one way a --section run could report green having driven nothing.
const unrun = sections.unrun()
if (unrun) check('the selected section actually ran', false, unrun)

console.log('console errors:', realErrors.length)
for (const e of realErrors) console.log('ERR:', e.slice(0, 300))
// Said again where the verdict is read: a green one-section run is not a green
// suite, and nothing downstream may quote it as one.
if (sections.banner()) console.log(sections.banner())
await browser.close()
process.exit(failures > 0 || realErrors.length > 0 ? 1 : 0)
