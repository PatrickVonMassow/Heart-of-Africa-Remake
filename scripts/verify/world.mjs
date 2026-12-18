// Verification for the world model (CLAUDE.md §7.1.3): browser-only remainder.
// The data-sanity asserts (counts, terrain sampling, coast/river distances)
// moved to the fast Vitest suite (src/world/world.test.ts); what stays here
// needs a real browser: console-error-free rendering, screenshots of the
// bird's-eye view at characteristic locations, and the communication errand's
// live checks (the erratic's seating, the digs, the chief's hand-over, the clay
// mould and the inventory clicks). Dev server only.
import { launchVerifyBrowser, assertBackend } from './_browser.mjs'
import { frameShutter, expectRefusal, jumpBeside } from './frameSubject.mjs'
import { sectionGate } from './sections.mjs'
import { fileURLToPath } from 'node:url'
import { installTtsCache } from './ttsCache.mjs'
import { mkdirSync, existsSync, rmSync } from 'node:fs'
import { verifiedBase } from './server-stamp.mjs'

const BASE = await verifiedBase()
const OUT = fileURLToPath(new URL('../../verification/', import.meta.url))
mkdirSync(OUT, { recursive: true })

// SECTIONS (points 566/595). The blocks share only the boot and the step
// out into travel: the first frame after the scene switch (the point-489 blank
// picture), the communication errand (its frames, digs and hand-over checks),
// the landmark frames, the Lake Albert junction and the follow camera.
// Re-shooting one landmark used to replay the whole errand, dig included;
// `--section=landmark-frames` is that repair loop. The names are read out of
// THIS FILE by scripts/verify/sections.mjs, so an unknown one is refused with
// the list of the real ones — and the run is stamped PARTIAL, never suite
// coverage.
const sections = sectionGate()
const { section } = sections
if (sections.banner()) console.log(sections.banner())

// Point 204: the shared launcher, so VERIFY_GL selects the backend these
// acceptance screenshots are taken on (this suite used to hard-launch the
// bundled Chromium with ANGLE, so its pictures were WebGL 2 whatever the run
// asked for).
const browser = await launchVerifyBrowser()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(String(e)))

// THE STARTUP PRE-WARM PULLS ~90 MB (measured 26.08.2026). speech.ts warms the
// Kokoro model at game start, so a page navigated with `waitUntil: 'networkidle'`
// waits out the whole CDN download — the model request was still open when the
// 30 s navigation timed out, and this suite died in both attempts of every run.
// The cache voice.mjs records and marks complete serves it from disk instead;
// here it is only consumed, exactly as handwriting.mjs consumes it.
await installTtsCache(page)
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__renderer, null, { timeout: 60000 })
await assertBackend(page) // point 204: fail loud if the requested backend silently fell back
await page.waitForTimeout(2500)

// --- Screenshots of the travel view at characteristic locations ------------
const jump = async (lat, lon, ms = 2500) => {
  await page.evaluate(([la, lo]) => {
    const g = window.__game.getState()
    g.setJournalOpen(false)
    g.debugJumpTo(la, lo)
  }, [lat, lon])
  await page.waitForTimeout(ms)
}

// Leave the starting place into travel mode first — with NO cushion behind it.
// The first world frame is taken from exactly this instant (see the blank-frame
// check below), which is the state point 489 was measured in.
await page.evaluate(() => {
  const g = window.__game.getState()
  g.setJournalOpen(false)
  if (g.mode === 'place') g.leavePlace()
})

// Each frame NAMES a place, so the shutter (point 375) proves that place is in
// the rendered picture before the file is written — projected through the live
// camera, never assumed from the jump having been requested. This suite is the
// case that motivated the rule: two runs on identical code photographed
// different places under `12-worldmodel-lake-victoria`, and both exited 0.
const shot = frameShutter(page, OUT)

// FRAME_SUBJECT_SELFTEST=1 proves the shutter still bites, the way
// VOICE_STALL_SELFTEST / STARTUP_STALL_SELFTEST do for their gates: stand in
// Cairo, claim Lake Victoria, and require the capture to be REFUSED and no file
// to be written. Without this the mechanism could rot into an always-green
// check and nobody would learn of it from a passing run.
if (process.env.FRAME_SUBJECT_SELFTEST) {
  const probeShot = frameShutter(page, OUT, { timeout: 3000 })
  const misaimed = `${OUT}999-frame-subject-selftest.png`
  rmSync(misaimed, { force: true })
  await jump(30.0, 31.3) // the traveller stands at the Nile delta …
  // … while the frame claims a lake 3600 km away. The refusal returns null and
  // reddens the run (point 1145); the self-test takes back the one it provoked.
  const shotResult = await probeShot('999-frame-subject-selftest', { world: { lat: -0.8, lon: 33.0 }, label: 'Lake Victoria' })
  const refusal = expectRefusal('999-frame-subject-selftest')
  const written = existsSync(misaimed)
  const ok = !!refusal && !written && shotResult === null
  console.log(ok ? 'PASS  the shutter refuses a mis-aimed frame' : 'FAIL  the shutter refuses a mis-aimed frame')
  console.log(`      refusal: ${refusal ?? 'NONE — the frame was accepted'}; file written: ${written}`)
  await browser.close()
  process.exit(ok ? 0 : 1)
}

// A frame is only worth judging once the scene has finished BUILDING: after a
// jump the terrain chunks stream in over seconds, and until they land the
// picture is empty paper — into which a named subject projects exactly as well
// as into a finished one, so the shutter (point 375) passed it. That is not
// theory: on a loaded host this suite wrote a 47 kB, wholly blank
// `18-worldmodel-bambara-village-niger` and exited 0.
//
// That wait now lives in the SHUTTER itself (point 489, `sceneReady-core.mjs`),
// because this suite was not the only one racing the streaming — `collision`
// wrote an empty `52-collision-port-wall.png` the same way. Every frame below
// therefore waits for the renderer's own per-frame counters to stand still
// before it is written, and a scene that never gets there refuses the frame
// loudly instead of writing half a picture. Nothing suite-local is needed here.
//
// THE LIVE PROOF of that (point 489): the very first world frame is taken
// straight out of the scene switch above, with nothing waiting in between — the
// state in which this host drew empty paper. The traveller starts at Cairo, so
// the Nile delta frame is the one that can be taken there, and its own bytes are
// the evidence. The first calibration found 37–48 kB blank washes with 14–16k
// triangles and a 1008 kB finished view with 715k triangles. With seed 42 the
// WebGL 2 wash still measured 48 kB (3,169 triangles), and the finished view
// reached 680,527 triangles on both backends. The shutter's 20k triangle
// floor and quiet window cover that transition. The size check below exercises
// this particular Cairo view as a smoke test.
const BLANK_FRAME_BYTES = 200000
if (section('first-travel-frame')) {
  const firstTravelFrame = await shot('10-worldmodel-nile-delta-cairo', {
    world: { lat: 30.0, lon: 31.3 },
    label: 'the Nile delta at Cairo',
  })
  // A refused frame is its own red; its size is not measured (point 1145).
  const bytes = firstTravelFrame ? firstTravelFrame.length : 0
  const firstOk = bytes >= BLANK_FRAME_BYTES
  if (firstTravelFrame) console.log(
    `${firstOk ? 'PASS' : 'FAIL'}  the first world frame after the scene switch shows the terrain, not the background ` +
      `(${bytes} bytes, floor ${BLANK_FRAME_BYTES})${sections.tag()}`,
  )
  if (firstTravelFrame && !firstOk) {
    errors.push(
      `the first travel frame is ${bytes} bytes — a blank or refused picture; the scene-readiness wait did not hold (point 489)`,
    )
  }
}

// Work-order 482: the communication PoC's two ends of the errand — the Bambara
// village standing on the Niger, and the erratic upstream where the point-487
// dig happens.
// The coordinates come from the scene's OWN dev hook, so the frames are aimed at
// what the renderer actually placed for this run's seed, never at a coordinate
// copied into this script. The whole errand — its three frames and its two digs
// — is ONE section: the dig proves the spot the frames show, so splitting them
// would leave each half proving half a claim.
if (section('communication-errand')) {
  const poc = await page.evaluate(() => window.__communicationRock ?? null)
  if (!poc) {
    errors.push('window.__communicationRock is missing — the erratic was not placed')
  } else {
    // Both frames are taken inside the player's own zoom range (point 172:
    // 0.125-0.5), close enough that they show what they claim — at the wide
    // default a village and a single block of stone are a few pixels of nothing.
    // The village is framed a step wider so its huts AND the water fit; the
    // erratic at the closest zoom, where its shape is the evidence.
    await page.evaluate(() => window.__ui.getState().setTravelZoom(0.25))
    await jump(poc.village.lat, poc.village.lon)
    await shot('18-worldmodel-bambara-village-niger', {
      world: { lat: poc.village.lat, lon: poc.village.lon },
      label: 'the Bambara village on the Niger',
    })
    await page.evaluate(() => window.__ui.getState().setTravelZoom(0.125))
    await jump(poc.lat, poc.lon)
    await shot('19-worldmodel-communication-erratic', {
      world: { lat: poc.lat, lon: poc.lon },
      label: `the erratic ${poc.upstreamDeg.toFixed(1)}° upstream of the Bambara village`,
    })
    await page.evaluate(() => window.__ui.getState().setTravelZoom(0.5))

    // Work-order 585: the erratic stands ON the ground, and on dry ground. The
    // report was a boulder out in the river with daylight under it, and the two
    // halves of that live in different places — the SITE decides where the block
    // stands, the SCENE decides how high it is drawn, and the defect was the
    // scene lifting it off the site's ground with a floor value of its own. So
    // both are read here from the live run: the height the mesh was given against
    // the height the site says the ground is, and the terrain under the block
    // against the water.
    // AND THE COMPARISON IS AGAINST A SECOND SOURCE, not against itself (four-eyes
    // review, 11.08.2026). This check used to read `r.y` against
    // `r.groundY` — BOTH fields of the same site object — so it proved only that the
    // scene copied the number it was handed. A block drawn a metre high on a site
    // that also said a metre would have passed. The height the block is drawn at is
    // now held against the terrain the WORLD reports under it, sampled independently,
    // which is the field the bird's-eye mesh is built from; the site's own value is
    // reported beside it so a divergence names which of the two moved.
    // The quantity is the LOWEST ground under the whole footprint — the centre
    // sample is the wrong one (Sol's re-review, 11.08.2026): a base above the
    // footprint minimum but below the centre would have passed, and that IS the
    // float this point was filed for. So the footprint's own ring points are
    // re-sampled here from the terrain field, and the drawn base must equal that
    // minimum within float noise (SEAT_TOLERANCE below); a dense grid is read
    // beside it and only reported.
    const seat = await page.evaluate(async () => {
      const t = await import('/src/world/terrain.ts')
      const r = window.__communicationRock
      const seed = window.__game.getState().seed
      const centre = t.sampleTerrain(r.lat, r.lon, seed)
      const rock = await import('/src/world/communicationRock.ts')
      const rad = rock.ROCK_FOOTPRINT_UNITS / 10 // world units → degrees
      // THE SAME POINTS, READ AGAIN — not the same NUMBER read twice. The site's
      // stored ground value is what this check may not trust; the coordinates it is
      // computed over are public, so they are re-sampled here from the terrain
      // field. A dense grid instead would measure a slightly different quantity and
      // could disagree with a correctly seated block on rolling ground (Sol's third
      // pass), so it is reported beside the verdict, never asserted on.
      let lo = Infinity
      for (let k = 0; k < 2; k++) {
        const f = k === 0 ? 0.5 : 1
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2
          const h = t.sampleTerrain(r.lat + Math.cos(a) * rad * f, r.lon + Math.sin(a) * rad * f, seed).height
          lo = Math.min(lo, h)
        }
      }
      lo = Math.min(lo, centre.height)
      let dense = Infinity
      for (let i = -4; i <= 4; i++) {
        for (let j = -4; j <= 4; j++) {
          const dLat = (i / 4) * rad
          const dLon = (j / 4) * rad
          if (Math.hypot(dLat, dLon) > rad + 1e-12) continue
          dense = Math.min(dense, t.sampleTerrain(r.lat + dLat, r.lon + dLon, seed).height)
        }
      }
      return { drawnY: r.y, groundY: r.groundY, type: centre.type, terrainH: centre.height, lo, dense }
    })
    // Numerical, not generous: both sides are the same field read over the same
    // coordinates, so anything above float noise is a real divergence.
    const SEAT_TOLERANCE = 1e-6
    const seated = Math.abs(seat.drawnY - seat.lo) <= SEAT_TOLERANCE
    console.log(
      `${seated ? 'PASS' : 'FAIL'}  the erratic is drawn at the lowest ground under its footprint ` +
        `(drawn ${seat.drawnY.toFixed(6)}, re-measured ${seat.lo.toFixed(6)}, ` +
        `site ${seat.groundY.toFixed(6)}, dense grid ${seat.dense.toFixed(6)})`,
    )
    if (!seated) {
      errors.push(
        `the erratic is drawn at y ${seat.drawnY}, the lowest ground under its footprint is ` +
          `${seat.lo} (its site says ${seat.groundY})`,
      )
    }
    const dry = seat.type !== 'water' && seat.type !== 'ocean' && seat.groundY <= seat.terrainH + 1e-9
    console.log(
      `${dry ? 'PASS' : 'FAIL'}  the erratic stands on dry ground, its base not above it (${seat.type})`,
    )
    if (!dry) errors.push(`the erratic stands on ${seat.type} with its base at ${seat.groundY}`)

    // Point 487, the errand's end, driven in the REAL browser against the
    // placement the scene drew (window.__communicationRock, not a coordinate this
    // script computed): digging away from the block finds nothing, digging at it
    // recovers the artefact, and handing it to the chief in his own village
    // closes the loop. The store transitions themselves are pinned in
    // src/state/store.rockArtefact.test.ts — what this adds is the proof that the
    // spot the picture shows and the spot that yields are the same spot.
    const reachDeg = await page.evaluate(() => window.__balance.digRadius / 10)
    const digAt = async (lat, lon) => {
      await jump(lat, lon, 400)
      return page.evaluate(() => {
        const g = window.__game.getState()
        g.debugAddEquipment('shovel')
        g.dig()
        const s = window.__game.getState()
        return { artefact: s.rockArtefact, keys: s.journal.map((e) => e.text.key) }
      })
    }
    // The procedural caches are cleared for the negative probe so only the
    // boulder's own branch can answer, then put back.
    const caches = await page.evaluate(() => {
      const sites = window.__game.getState().treasureSites
      window.__game.setState({ treasureSites: [] })
      return sites
    })
    const away = await digAt(poc.lat + reachDeg * 4, poc.lon + reachDeg * 4)
    const awayOk = away.artefact === 'buried' && !away.keys.includes('journal.rockArtefact')
    console.log(
      `${awayOk ? 'PASS' : 'FAIL'}  digging clear of the erratic recovers nothing (state ${away.artefact})`,
    )
    if (!awayOk) errors.push(`a dig ${(reachDeg * 4).toFixed(2)}° off the erratic recovered ${away.artefact}`)

    const atRock = await digAt(poc.lat, poc.lon)
    const atRockOk = atRock.artefact === 'carried' && atRock.keys.includes('journal.rockArtefact')
    console.log(
      `${atRockOk ? 'PASS' : 'FAIL'}  digging at the erratic the scene drew recovers the artefact and journals it`,
    )
    if (!atRockOk) errors.push(`the dig at the drawn erratic left the artefact ${atRock.artefact}`)

    // Closing the errand is an ACT ON THE ITEM now (design.md §6): the find is
    // laid in the chief's hands only while he stands out in the open and the
    // traveller is within the give reach of him. The act itself — the item in
    // the bar, the refusal from afar, his answer over his head — is
    // photographed in polish.mjs (`artefact-give`); what this suite still owns
    // is that the errand the ERRATIC opened can be closed at all.
    await page.evaluate(() => {
      window.__game.getState().enterPlace('bambara-village')
      window.__game.getState().callChiefOut()
    })
    // Stand the traveller on the spot the drawn chief occupies and give it. The
    // scene publishes his position once per frame, so the first pass only puts
    // him there and a later one — after a frame has carried it — hands over:
    // waiting on the CONDITION rather than on a clock.
    await page
      .waitForFunction(
        () => {
          const figure = window.__placeScene?.getObjectByName('chief')
          const p = window.__placePlayer
          if (!figure || !p) return false
          figure.updateWorldMatrix(true, false)
          const e = figure.matrixWorld.elements
          p.x = e[12]
          p.z = e[14]
          window.__game.getState().handArtefactToChief()
          return window.__game.getState().rockArtefact === 'given'
        },
        null,
        { timeout: 40000 },
      )
      .catch(() => {})
    const handed = await page.evaluate(() => {
      const s = window.__game.getState()
      return { artefact: s.rockArtefact, keys: s.journal.map((e) => e.text.key), forms: s.carriedForms }
    })
    const handedOk = handed.artefact === 'given' && handed.keys.includes('journal.artefactGiven')
    console.log(
      `${handedOk ? 'PASS' : 'FAIL'}  the artefact laid in the chief's hands is answered and journaled`,
    )
    if (!handedOk) errors.push(`the hand-over left the artefact ${handed.artefact}`)

    // What he pays with, besides the two words: the clay impression, in the
    // pack from this moment on.
    const gotMould = handed.forms.includes('rock-relief')
    console.log(
      `${gotMould ? 'PASS' : 'FAIL'}  the chief hands over the clay impression with his answer`,
    )
    if (!gotMould) errors.push(`the hand-over left the pack carrying ${JSON.stringify(handed.forms)}`)

    // Back onto the map for the remaining frames, with the world as it was.
    await page.evaluate((sites) => {
      const g = window.__game.getState()
      if (g.mode === 'place') g.leavePlace()
      window.__game.setState({ treasureSites: sites })
      window.__game.getState().setJournalOpen(false)
    }, caches)
    // Wait on the STATE, not the wall clock: the map frames below may only be
    // taken once the traveller is back out of the settlement.
    await page.waitForFunction(() => window.__game.getState().mode === 'travel', null, { timeout: 20000 })

    // THE OTHER END OF THE DIRECTION. The words said where; the clay says what
    // to do there. Click the REAL inventory button in the rendered scene.
    // The socket's coordinate comes from the world module that draws the
    // escarpment, never from a copy in this script.
    const talus = await page.evaluate(async () => {
      const forms = await import('/src/world/forms.ts')
      const socket = forms.FORM_SOCKETS.find((x) => x.id === 'bandiagara-talus')
      return { ...forms.socketPosition(socket), id: socket.id, form: socket.form }
    })
    // Keep random-event dialogs out of the inventory click sequence, restoring
    // their setting after the block.
    const eventsWere = await page.evaluate(() => {
      const was = window.__balance.randomEventsEnabled
      window.__balance.randomEventsEnabled = false
      return was
    })
    // WHAT THE TOAST SAID IS RECORDED AS IT IS SET (clickForm's toast log,
    // below), not read back afterwards.
    // The HUD clears a toast by itself after a few seconds; on a loaded machine
    // the read can arrive after that expiry and report an empty toast for a
    // click that answered perfectly well — a flake in the probe, not in the
    // game. It cost this section a first-attempt red on 05.09.2026.
    const at = () =>
      page.evaluate(async () => {
        const geo = await import('/src/world/geo.ts')
        const s = window.__game.getState()
        return geo.worldToLatLon(s.pos.x, s.pos.z)
      })
    // THE ACT STANDS HIM WHERE IT IS JUDGED, as its last step before pressing,
    // and the reading pair below proves he was there. The old order — jump,
    // photograph, change zoom, then act — went red on 08.-15.09.2026 with the
    // reach test reading him out of range; since this order it has not. What
    // moved him then was never measured. Measured 18.11.2026, on main and on
    // the 15.09. tree, fresh and after the errand: jumped onto the talus he
    // stays 0.0000° from the socket for five idle seconds (savanna, no
    // current), so a player standing there is read where he stands.
    const clickForm = async (standAt) => {
      await page.evaluate(() => {
        const g = window.__game.getState()
        g.setToast(null)
        g.setJournalOpen(false)
        // The errand's hand-over starts the drums on the WALL clock; on a slow
        // host their display opened by itself over the inventory mid-block
        // (closing run 29.10.2026). Settle them before the click.
        const ui = window.__ui.getState()
        ui.clearDrumMessage()
        ui.setDialog(null)
        window.__toastLog = []
        // Where he stood when the answer was SET: the position the act judged.
        window.__toastPos = []
        window.__toastUnsub =
          window.__toastUnsub ??
          window.__game.subscribe((s, prev) => {
            if (s.toast && s.toast !== prev.toast) {
              window.__toastLog.push(s.toast)
              window.__toastPos.push({ x: s.pos.x, z: s.pos.z })
            }
          })
      })
      // WHERE HE STOOD IS READ ON BOTH SIDES OF THE CLICK. The act resolves
      // against the LIVE position, so a red that says "no fit" has two very
      // different causes — he was never brought there, or the click itself
      // moved him — and only the pair of readings tells them apart.
      await page.evaluate(([la, lo]) => {
        window.__game.getState().debugJumpTo(la, lo)
      }, [standAt.lat, standAt.lon])
      const before = await at()
      // A dialog standing over the inventory turns the click into a bare
      // Playwright timeout; name the dialog instead.
      const blocking = await page.evaluate(() => window.__ui.getState().dialog ?? null)
      if (blocking) {
        throw new Error(`a dialog stands over the inventory before the click: ${JSON.stringify(blocking)}`)
      }
      await page.locator('[data-form="rock-relief"]').click()
      const after = await at()
      return page.evaluate(
        async ([b, a]) => {
          const geo = await import('/src/world/geo.ts')
          const s = window.__game.getState()
          return {
            said: window.__toastLog,
            spent: s.spentSockets,
            keys: s.journal.map((e) => e.text.key),
            // Reported on a failure so a red names its own cause instead of
            // sending the next reader back to the browser.
            mode: s.mode,
            dialog: window.__ui.getState().dialog ?? null,
            before: b,
            after: a,
            judged: window.__toastPos.map((p) => geo.worldToLatLon(p.x, p.z)),
          }
        },
        [before, after],
      )
    }
    const strings = await page.evaluate(async () => {
      const i18n = await import('/src/i18n/index.ts')
      const t = i18n.getStrings()
      return { noFit: t.toasts.formNoFit, solved: t.toasts.pocSolved, name: t.forms['rock-relief'] }
    })

    // A wrong place answers, and answers with a SENTENCE — the rule the player
    // has to be able to carry to the next lock. Four reaches off the foot is far
    // enough that the drift cannot carry him back into the socket.
    const offTalus = { lat: talus.lat + reachDeg * 4, lon: talus.lon }
    const miss = await clickForm(offTalus)
    // The detail rides ON the FAIL line: the runner echoes only those lines, and
    // the `console errors:` list below never reaches a run log.
    const place = (ll) => `${ll.lat.toFixed(4)}/${ll.lon.toFixed(4)}`
    const clickDetail = (r) =>
      `said ${JSON.stringify(r.said)}, spent ${JSON.stringify(r.spent)}, mode ${r.mode}, ` +
      `dialog ${JSON.stringify(r.dialog)}, stood at ${place(r.before)} and after the click ` +
      `at ${place(r.after)}, judged at ${r.judged.map(place).join(', ') || 'no answer'} ` +
      `(the talus is at ${place(talus)})`
    const missOk = miss.said.includes(strings.noFit) && !miss.spent.includes('bandiagara-talus')
    console.log(
      `${missOk ? 'PASS' : 'FAIL'}  the inventory click clear of the escarpment answers in the traveller's own voice` +
        (missOk ? '' : ` — ${clickDetail(miss)}`),
    )
    if (!missOk) {
      errors.push(`an inventory click ${(reachDeg * 4).toFixed(2)}° off the talus foot: ${clickDetail(miss)}`)
    }

    // And at the foot of the wall it fits. The frame is taken BEFORE the click,
    // so the picture shows the place the claim is about rather than the journal
    // that opens on top of it — and a step wider than the erratic's frame,
    // because the evidence here is the traveller standing at the FOOT of the
    // escarpment: at the closest zoom the slab fills the frame and there is no
    // ground left in it to stand on.
    await page.evaluate(() => window.__ui.getState().setTravelZoom(0.25))
    await jump(talus.lat, talus.lon)
    await shot('20-worldmodel-bandiagara-talus-foot', {
      world: { lat: talus.lat, lon: talus.lon },
      label: `the talus foot below the Bandiagara escarpment, where the ${strings.name} fits`,
    })
    await page.evaluate(() => window.__ui.getState().setTravelZoom(0.5))
    const fitted = await clickForm(talus)
    const fittedOk =
      fitted.said.includes(strings.solved) &&
      fitted.spent.includes('bandiagara-talus') &&
      fitted.keys.includes('journal.mouldFitted')
    console.log(
      `${fittedOk ? 'PASS' : 'FAIL'}  the inventory click at the talus foot fits the impression and solves the puzzle` +
        (fittedOk ? '' : ` — ${clickDetail(fitted)}`),
    )
    if (!fittedOk) errors.push(`the inventory click at the talus foot: ${clickDetail(fitted)}`)

    // A spent socket answers like a wrong place, and writes no second page.
    const again = await clickForm(talus)
    // A noFit from OUT of reach would pass this too, so the readings around
    // the click AND the one taken as the answer was set must show him at the
    // socket: then the answer is the spent one.
    const atSocket = (ll) => Math.hypot(ll.lat - talus.lat, ll.lon - talus.lon) < reachDeg
    const againOk =
      atSocket(again.before) &&
      atSocket(again.after) &&
      again.judged.length > 0 &&
      again.judged.every(atSocket) &&
      again.said.includes(strings.noFit) &&
      again.keys.filter((k) => k === 'journal.mouldFitted').length === 1
    console.log(
      `${againOk ? 'PASS' : 'FAIL'}  a second click at the spent socket answers like a wrong place` +
        (againOk ? '' : ` — ${clickDetail(again)}`),
    )
    if (!againOk) errors.push(`a second click at the spent socket: ${clickDetail(again)}`)

    await page.evaluate((was) => {
      window.__balance.randomEventsEnabled = was
      window.__game.getState().setJournalOpen(false)
    }, eventsWere)
  }
}

// The Nile delta is photographed by the first-travel-frame section, out of the
// scene switch itself.
// Each jump stands on its own — the block needs nothing the errand left behind,
// and it restores no state, so it runs alone exactly as it runs in sequence.
if (section('landmark-frames')) {
  const shots = [
    [15.6, 32.6, '11-worldmodel-khartoum-confluence', 'the Nile confluence at Khartoum'],
    [-0.8, 33.0, '12-worldmodel-lake-victoria', 'Lake Victoria'],
    [-3.05, 37.3, '13-worldmodel-kilimanjaro', 'Kilimanjaro'],
    [-5.9, 12.8, '14-worldmodel-congo-mouth-boma', 'the Congo mouth at Boma'],
    [-17.9, 25.9, '15-worldmodel-victoria-falls', 'Victoria Falls'],
    [-33.9, 18.6, '16-worldmodel-cape-town', 'Cape Town'],
    [13.2, 14.2, '17-worldmodel-lake-chad', 'Lake Chad'],
  ]
  for (const [lat, lon, name, label] of shots) {
    await page.evaluate(() => window.__game.getState().setJournalOpen(false))
    // The shutter waits for the subject and the drawn scene.
    if (!(await jumpBeside(page, lat, lon, name))) continue // its FAIL line carries the red
    await shot(name, { world: { lat, lon }, label })
  }
}

if (section('lake-albert-junction')) {
  const name = '1669-lake-albert-junction'
  const world = { lat: 2.34, lon: 31.37 }
  const ui = await page.evaluate(() => {
    const state = window.__ui.getState()
    state.setTravelZoom(0.4)
    window.__game.getState().setJournalOpen(false)
    return state.travelZoom
  })
  // Stage west of the junction so the current cannot move the camera.
  if (await jumpBeside(page, 2.35, 31.0, name)) {
    await shot(name, { world, label: 'Lake Albert’s northern shore with the Victoria Nile inlet and White Nile outlet' })
  }
  const flatTips = await page.evaluate(async () => {
    const { LAKE_ALBERT_INDEX } = await import('/src/world/data/lakes.ts')
    const geometry = window.__scenePass?.scene.getObjectByName('rivers-ribbon')?.geometry
    const sheet = window.__rivers?.lakeInfo[LAKE_ALBERT_INDEX]?.y
    if (!geometry?.hasAttribute('lakeTip') || sheet === undefined) return null
    const tip = geometry.getAttribute('lakeTip')
    const blend = geometry.getAttribute('lakeBlend')
    const position = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    const rows = new Set()
    let maxStep = 0
    let minCalm = 1
    for (let i = 0; i < tip.count; i++) {
      if (tip.getX(i) === 0) continue
      rows.add(uv.getX(i))
      maxStep = Math.max(maxStep, Math.abs(position.getY(i) - sheet))
      minCalm = Math.min(minCalm, blend.getX(i))
    }
    return { rows: rows.size, maxStep, minCalm }
  })
  const flat = flatTips?.rows === 2 && flatTips.maxStep < 1e-5 && flatTips.minCalm === 1
  const contactDetail = `both rendered ribbon tips meet the lake at its surface height without whitewater — ${JSON.stringify(flatTips)}`
  console.log(`${flat ? 'PASS' : 'FAIL'}  ${contactDetail}${sections.tag()}`)
  if (!flat) errors.push(contactDetail)
  await page.evaluate((zoom) => window.__ui.getState().setTravelZoom(zoom), ui)
}

// Point 1286: the bird's-eye camera keeps ONE viewing angle while walking east,
// walking north and after a stop. The live view direction is sampled through
// the walk; the former per-frame lerp aimed at the exact traveller and swung it
// by about a degree. Frames of the walk and of the stop go to the picture check.
if (section('follow-camera')) {
  await page.evaluate(() => {
    window.__ui.getState().setTravelZoom(0.5)
    window.__ui.getState().setJournalDnd(true) // no region entry pops over the walk frames
  })
  await jump(12.5, 26.0, 1500) // open dry Darfur plain, no water in the path
  await page.waitForFunction(() => window.__camera?.settled(), null, { timeout: 30000 })
  const dir = () => page.evaluate(() => window.__camera.viewDir())
  const pos = () => page.evaluate(() => ({ ...window.__game.getState().pos }))
  // The region entry opens the journal; it would cover the frames. The rest
  // frame's shutter also waits for the jumped-to terrain to finish building.
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  const origin = await pos()
  await shot('1286-follow-rest', { world: { x: origin.x, z: origin.z }, label: 'the traveller at rest before the walk' })
  const rest = await dir()
  // Samples the view direction on every animation frame until `until` holds in
  // the page (the app's own clock, no wall-clock pause) and returns the worst
  // deviation from the rest direction in degrees.
  const sampleWorst = (until) =>
    page.evaluate(
      ({ rest, until }) =>
        new Promise((resolve) => {
          const done = new Function('return ' + until)
          let worst = 0
          const step = () => {
            const d = window.__camera.viewDir()
            const dot = Math.min(1, d.x * rest.x + d.y * rest.y + d.z * rest.z)
            worst = Math.max(worst, (Math.acos(dot) * 180) / Math.PI)
            if (done()) resolve(worst)
            else requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }),
      { rest, until },
    )
  for (const [key, heading] of [['KeyD', 'east'], ['KeyW', 'north']]) {
    const start = await pos()
    await page.evaluate(() => window.__game.getState().setJournalOpen(false))
    await page.keyboard.down(key)
    // Walk until the traveller is 4 units away, sampling every frame.
    let worst = await sampleWorst(
      `Math.hypot(window.__game.getState().pos.x - ${start.x}, window.__game.getState().pos.z - ${start.z}) > 4`,
    )
    const here = await pos()
    await shot(`1286-follow-walk-${heading}`, {
      world: { x: here.x, z: here.z },
      label: `the traveller walking ${heading}`,
      settle: false,
    })
    await page.keyboard.up(key)
    // The stop: sample every frame until the follow camera has caught up.
    worst = Math.max(worst, await sampleWorst('window.__camera.settled()'))
    const end = await pos()
    const moved = Math.hypot(end.x - start.x, end.z - start.z)
    const ok = worst < 0.05 && moved > 1
    console.log(
      `${ok ? 'PASS' : 'FAIL'}  the bird's-eye viewing angle stays constant walking ${heading} and on the stop ` +
        `(max deviation ${worst.toFixed(4)}°, walked ${moved.toFixed(1)} units)${sections.tag()}`,
    )
    if (!ok) errors.push(`follow camera swung ${worst.toFixed(4)}° walking ${heading} (walked ${moved.toFixed(1)})`)
  }
  const stop = await pos()
  await shot('1286-follow-stopped', { world: { x: stop.x, z: stop.z }, label: 'the traveller after the stop' })
}

// A selected section that never executed is a FAILURE, not a quiet pass: it is
// the one way a --section run could report green having photographed nothing.
// This suite reports through `errors`, so it is said in that language.
const unrun = sections.unrun()
if (unrun) {
  console.log(`FAIL  the selected section actually ran — ${unrun}`)
  errors.push(unrun)
}

console.log('console errors:', errors.length ? errors : 'none')
// Said again where the verdict is read: a green one-section run is not a green
// suite, and nothing downstream may quote it as one.
if (sections.banner()) console.log(sections.banner())
await browser.close()
process.exit(errors.length ? 1 : 0)
