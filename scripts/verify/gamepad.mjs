// Headless verification for CLAUDE.md §7.1.30 (gamepad controls and the
// position query, design.md §17). A virtual gamepad is injected by
// overriding navigator.getGamepads. Dev server only.
import { launchVerifyBrowser, assertBackend, waitForSceneBuilt } from './_browser.mjs'
import { sectionGate } from './sections.mjs'
import { verifiedBase } from './server-stamp.mjs'

const BASE = await verifiedBase()

// SECTIONS (points 566/595). One block per control, each owning the scene it
// needs — the first-person blocks stay in the start port, the travel block leaves
// it, and the three village blocks enter the village themselves through the shared
// helper below rather than inheriting it from the block before. The names are
// read out of THIS FILE by scripts/verify/sections.mjs, so an unknown one is
// refused with the list of the real ones — and the run is stamped PARTIAL, never
// suite coverage.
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
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push(String(e)))

// Virtual gamepad: axes/buttons are steered from the test.
await page.addInitScript(() => {
  window.__pad = {
    id: 'virtual', index: 0, connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
  }
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.__pad] })
})

await page.goto(BASE)
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => window.__game && window.__balance && window.__pad, null, { timeout: 60000 })
await page.waitForFunction(() => window.__renderer, null, { timeout: 60000 })
await assertBackend(page) // point 204: fail loud if the requested backend silently fell back
await page.waitForTimeout(4000)
await page.evaluate(() => {
  window.__balance.randomEventsEnabled = false
  window.__game.getState().setJournalOpen(false)
})

// Hold a stick until the render loop produces the expected result, then centre it —
// the loop reads the axes each frame, and a fixed wait yields too few frames on the
// slower/colder WebGPU headless cadence (point 184). Polling for the check's OWN
// condition is safe: a timeout is a real failure, never a false pass. `cond` runs in
// the page with `base` as its argument.
const holdAxesUntil = async (axes, cond, base, timeout = 15000) => {
  await page.evaluate((a) => (window.__pad.axes = a), axes)
  const ok = await page.waitForFunction(cond, base, { timeout }).then(() => true).catch(() => false)
  await page.evaluate(() => (window.__pad.axes = [0, 0, 0, 0]))
  return ok
}

// Pulse a button (clean press/release edges) until its effect lands — a single 150 ms
// tap can fall between two rAF ticks on the slower WebGPU cadence (point 184). Stops
// on the first pulse that satisfies `cond` (evaluated in the page), so a toggle is
// never over-driven.
const pulseButtonUntil = async (index, cond, timeout = 15000) => {
  const t0 = Date.now()
  let ok = await page.evaluate(cond).catch(() => false)
  while (!ok && Date.now() - t0 < timeout) {
    await page.evaluate((i) => (window.__pad.buttons[i] = { pressed: true, touched: true, value: 1 }), index)
    await page.waitForTimeout(120)
    await page.evaluate((i) => (window.__pad.buttons[i] = { pressed: false, touched: false, value: 0 }), index)
    await page.waitForTimeout(120)
    ok = await page.evaluate(cond).catch(() => false)
  }
  return ok
}

// Frames DRAWN, not milliseconds elapsed: what a key press has to outlast is the
// scene's own loop, and a wall-clock pause spanning a stall proves nothing about
// it (the rule scripts/verify/fixedWaits.mjs keeps).
const nextFrames = (n) =>
  page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let left = count
        const tick = () => (left-- > 0 ? requestAnimationFrame(tick) : resolve())
        requestAnimationFrame(tick)
      }),
    n,
  )

// SHARED STAGING (point 566). The three village blocks all need to be standing in
// the NORTHERN village — to address its elder, to have the position query answer
// "North", to hear a villager's word — so entering it is a helper each of them
// calls, not something a later one inherits from an earlier one. A no-op once the
// traveller is already standing there (so a whole run still enters exactly once),
// and it steps out of any OTHER settlement first: going out and in is the path the
// player takes.
const enterNubianVillage = async () => {
  const alreadyThere = await page.evaluate(
    () => window.__game.getState().placeId === 'nubian-village' && !!window.__placeLayout,
  )
  if (alreadyThere) return
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.mode === 'place') g.leavePlace()
  })
  await page.evaluate(() => window.__game.getState().enterPlace('nubian-village'))
  await page
    .waitForFunction((want) => window.__game.getState().placeId === want && !!window.__placeLayout, "nubian-village", { timeout: 30000 })
    .catch(() => {})
  // Wait for the SCENE, not the clock. The button poll runs on requestAnimationFrame
  // (src/systems/input.ts), so while the freshly entered settlement is still
  // streaming there are frames in which no press is read at all — measured: a
  // standalone `--section=position-query` pressed Select into that gap and the
  // query answered nothing, while the same check passed in a whole run, where the
  // scene had long settled. A section owns its setup, and this is that setup.
  await waitForSceneBuilt(page)
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
}

// --- Idle axis drift must not steer (worn pads, wheels, flight sticks) -------------
// Below the engagement threshold nothing may move before a deliberate input.
if (section('axis-drift')) {
  await page.evaluate(() => (window.__pad.axes = [0.35, 0.35, 0.4, 0]))
  await page.waitForTimeout(700)
  const driftYaw = await page.evaluate(() => window.__placePlayer?.yaw ?? 0)
  check('idle axis drift steers nothing before engagement', Math.abs(driftYaw) < 0.01, `yaw ${driftYaw.toFixed(3)}`)
  await page.evaluate(() => (window.__pad.axes = [0, 0, 0, 0]))
}

// --- Right stick turns the first-person view (in Cairo at start) -------------------
if (section('right-stick-turn')) {
  const yaw0 = await page.evaluate(() => window.__placePlayer?.yaw ?? 0)
  const turned = await holdAxesUntil([0, 0, 1, 0], (y0) => Math.abs((window.__placePlayer?.yaw ?? 0) - y0) > 0.2, yaw0)
  const yaw1 = await page.evaluate(() => window.__placePlayer?.yaw ?? 0)
  check('right stick turns the first-person view', turned, `yaw ${yaw0.toFixed(2)} → ${yaw1.toFixed(2)}`)
}

// --- Left stick walks in the settlement ----------------------------------------------
if (section('left-stick-walk')) {
  const pos0 = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
  const walkedOk = await holdAxesUntil(
    [0, -1, 0, 0],
    (p0) => Math.hypot(window.__placePlayer.x - p0.x, window.__placePlayer.z - p0.z) > 1,
    pos0,
  )
  const pos1 = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
  const walked = Math.hypot(pos1.x - pos0.x, pos1.z - pos0.z)
  check('left stick walks the character (first-person)', walkedOk, `moved ${walked.toFixed(1)} m`)
}

// --- Y opens the journal, B closes it ---------------------------------------------------
if (section('journal-buttons')) {
  await pulseButtonUntil(3, () => window.__game.getState().journalOpen === true) // Y → Tab (open)
  let journalOpen = await page.evaluate(() => window.__game.getState().journalOpen)
  check('Y toggles the journal', journalOpen === true, '')
  await pulseButtonUntil(1, () => window.__game.getState().journalOpen === false) // B → Escape (close)
  journalOpen = await page.evaluate(() => window.__game.getState().journalOpen)
  check('B closes the journal again', journalOpen === false, '')
}

// --- Left stick travels in the bird's-eye view --------------------------------------------
if (section('left-stick-travel')) {
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForTimeout(1200)
  const tpos0 = await page.evaluate(() => ({ ...window.__game.getState().pos }))
  const travelledOk = await holdAxesUntil(
    [0, 1, 0, 0], // stick down = south
    (p0) => Math.hypot(window.__game.getState().pos.x - p0.x, window.__game.getState().pos.z - p0.z) > 0.5,
    tpos0,
  )
  const tpos1 = await page.evaluate(() => ({ ...window.__game.getState().pos }))
  const travelled = Math.hypot(tpos1.x - tpos0.x, tpos1.z - tpos0.z)
  check("left stick travels in the bird's-eye view", travelledOk, `moved ${travelled.toFixed(2)} units`)
}

// --- A interacts (Space): addresses the elder in a village -------------------------------------
// The A button maps to the Space use key (design.md §17.5), which at the chief's
// door brings him out of his hut (design.md §12). The northern Nubian village
// keeps the following position query in the North.
if (section('interact-chief')) {
  await enterNubianVillage()
  await page.evaluate(() => {
    const it = window.__placeLayout.interactives.find((i) => i.type === 'chief')
    const p = window.__placePlayer
    p.x = it.door[0]
    p.z = it.door[1]
  })
  await page.waitForTimeout(500)
  const chiefIsOut = () => {
    const g = window.__game.getState()
    return g.chiefOutside[g.placeId] === true
  }
  await pulseButtonUntil(0, chiefIsOut) // A → Space → the chief steps out
  const cameOut = await page.evaluate(chiefIsOut)
  check('A interacts: the chief comes out of his hut', cameOut === true, '')
}

// --- Position query (P / Select) in both languages -------------------------------------------
if (section('position-query')) {
  await enterNubianVillage()
  // Count FRAMES, not milliseconds (point 1062). Measured: on the WebGPU lane rAF
  // can deliver no frame for 4.6-12.3 s after the village is built, so an 8 s toast
  // window expired with the poller never run, and a 150 ms release pause falling
  // into such a stall left gamepadButtonDown[8] true, so the next press was no edge.
  // Both waits therefore advance only on frames the poller actually got; the 60 s
  // wall cap only keeps a dead page from hanging the suite.
  const toastWithinFrames = (frames) =>
    page.evaluate(
      (n) =>
        new Promise((resolve) => {
          let left = n
          const done = (v) => {
            clearTimeout(cap)
            resolve(v)
          }
          const cap = setTimeout(() => done(window.__game.getState().toast ?? null), 60000)
          const tick = () => {
            const t = window.__game.getState().toast
            if (t) done(t)
            else if (left-- <= 0) done(null)
            else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
      frames,
    )
  const setSelect = (pressed) =>
    page.evaluate(
      (p) => (window.__pad.buttons[8] = { pressed: p, touched: p, value: p ? 1 : 0 }),
      pressed,
    )
  const queryToast = async () => {
    // The poller must have SEEN the button up, or the press is no edge.
    await setSelect(false)
    await nextFrames(3)
    await page.evaluate(() => window.__game.getState().setToast(null))
    await setSelect(true)
    const toast = await toastWithinFrames(240)
    await setSelect(false)
    await nextFrames(3)
    return toast
  }
  let toast = await queryToast()
  check('position query reports coordinates and region (EN)', !!toast && toast.includes('Latitude') && toast.includes('North'), `"${toast}"`)
  // Switch, then wait for the switch to have LANDED (the locale store keeps
  // <html lang> in sync) — pressing into the re-render answers in no language.
  await page.evaluate(() => window.__setLang('de'))
  await page.waitForFunction(() => document.documentElement.lang === 'de', null, { timeout: 10000 }).catch(() => {})
  toast = await queryToast()
  check('position query localized (DE)', !!toast && toast.includes('Breite'), `"${toast}"`)
  await page.evaluate(() => window.__setLang('en'))
}

// --- The two settlement keys on the pad (design.md §13.4/§17.5, point 1139) ------
// SPACE uses and E guesses on the KEYBOARD, but the §17.5 button map has no free
// face button, so button A still means both. Only a browser can answer this: the
// split lives in the place scene's handlers and its frame loop, and a pure test
// of the decision helpers would pass with that wiring reverted — which is exactly
// what the four-eyes review of 16.09.2026 held against the unit layer.
if (section('guess-key')) {
  await enterNubianVillage()
  const UTTERANCE = 'ba-BA-ba-BA' // one of the six words; its meaning is rolled per run
  // Stand the traveller a few steps from a speaking villager, in the open: no
  // door is in reach there, so what answers a key is the WORD or nothing.
  const staged = await page.evaluate((u) => {
    const scene = window.__placeScene
    const p = window.__placePlayer
    if (!scene || !p) return false
    let figure = null
    scene.traverse((o) => {
      if (!figure && o.name === 'inhabitant') figure = o
    })
    if (!figure) return false
    figure.updateWorldMatrix(true, false)
    const e = figure.matrixWorld.elements
    p.x = e[12] + 4
    p.z = e[14]
    p.pitch = 0
    p.yaw = Math.atan2(e[12] - p.x, e[14] - p.z) + Math.PI
    // A note shows only over speech the player has already heard, and a long
    // lifetime keeps this block off the expiry clock.
    window.__game.getState().hearUtterance(u)
    window.__game.getState().setUtteranceHypothesis(u, '')
    figure.name = 'guess-probe-figure'
    const ok = window.__speech?.speak('pad-guess-speaker', [u], 'guess-probe-figure', 120) === true
    figure.name = 'inhabitant'
    return ok
  }, UTTERANCE)
  check('a villager can be staged to speak beside the player', staged, `staged ${staged}`)
  const guessOpen = () => !!document.querySelector('.dialog.speech-guess')
  const closeGuess = async () => {
    await page.evaluate(() => window.__ui.getState().setDialog(null))
    await page.waitForFunction(() => !document.querySelector('.dialog.speech-guess'), null, { timeout: 10000 })
  }
  // What the SCENE says it is offering, read when a press answered nothing: a
  // key that found no word says so here rather than leaving "nothing happened".
  const offering = () =>
    page.evaluate(() => ({
      guessKeyArmed: window.__ui.getState().guessKeyArmed,
      prompt: window.__ui.getState().prompt,
      dialog: window.__ui.getState().dialog,
      targeted: document.querySelector('.speech-label.targeted')?.getAttribute('data-speaker') ?? null,
      labels: window.__speech?.labels().map((l) => l.speakerId) ?? null,
      player: { x: window.__placePlayer?.x, z: window.__placePlayer?.z },
    }))
  // The note has to STAND before a key can mean it: the target is chosen in the
  // scene's own frame loop, not by the staging call.
  const armed = await page
    .waitForFunction(() => window.__ui.getState().guessKeyArmed === true, null, { timeout: 15000 })
    .then(() => true)
    .catch(() => false)
  check('the staged word arms the guess key', armed, armed ? '' : JSON.stringify(await offering()))
  // 1. The keyboard's use key no longer reaches the word — the collision the
  //    split removed, seen from the side that had to LOSE something.
  await page.keyboard.press('Space')
  // Frames, not a pause: the press is handled synchronously and the scene draws
  // what followed from it, so two drawn frames are the whole window in which a
  // dialog it opened could appear.
  await nextFrames(2)
  const openedBySpace = await page.evaluate(guessOpen)
  check(
    'SPACE leaves the word alone now (point 1139)',
    openedBySpace === false,
    openedBySpace ? 'the use key opened the guess' : '',
  )
  // 2. E is what places the guess.
  await page.keyboard.press('KeyE')
  const openedByE = await page
    .waitForFunction(() => !!document.querySelector('.dialog.speech-guess'), null, { timeout: 10000 })
    .then(() => true)
    .catch(() => false)
  check(
    'E places the guess at the spoken word (point 1139)',
    openedByE,
    openedByE ? '' : `no guess dialog appeared — ${JSON.stringify(await offering())}`,
  )
  await closeGuess()
  // 3. And the PAD's A button still carries both meanings, because it has no
  //    button of its own for the guess. The dialog must be SHUT before the
  //    button is pulsed: `pulseButtonUntil` reads its condition first, so an
  //    open dialog would report a success no button ever produced.
  check(
    'the guess is shut again before the pad is asked',
    (await page.evaluate(guessOpen)) === false,
    JSON.stringify(await offering()),
  )
  const openedByPad = await pulseButtonUntil(0, guessOpen)
  check(
    'button A still reaches the word the keyboard gave up (design.md §17.5)',
    openedByPad,
    openedByPad ? '' : `A opened no guess — ${JSON.stringify(await offering())}`,
  )
  await closeGuess()
}

// A selected section that never executed is a FAILURE, not a quiet pass: it is
// the one way a --section run could report green having verified nothing.
const unrun = sections.unrun()
if (unrun) check('the selected section actually ran', false, unrun)

console.log('console errors:', errors.length)
for (const e of errors) console.log('ERR:', e.slice(0, 300))
// Said again where the verdict is read: a green one-section run is not a green
// suite, and nothing downstream may quote it as one.
if (sections.banner()) console.log(sections.banner())
await browser.close()
process.exit(failures > 0 || errors.length > 0 ? 1 : 0)
