// Headless verification for CLAUDE.md §7.1.20 (comfort/audio settings) and the
// lion-feed depiction of §7.1.12: the browser-only remainder. The balance
// defaults (mouse/walk/ambience/travel/canoe/jungle/mountain/canteen/reentry/
// strafe) moved to src/config/balance.test.ts, the pure placeWalkVelocity ratio
// to src/systems/movement.test.ts, the F3/F4/Tab-toggle store asserts to
// src/state/store.debug.test.ts, and the DebugMenu label/field/dropdown/
// renderer render asserts to src/ui/DebugMenu.test.tsx. What stays here needs a
// real browser: the first-person eye height (window.__placeCamera), the ground
// detail and shimmer, the in-scene walk measurement, the head bob, the vertical
// look and the pitched frames, the user-select computed style, the RAF-driven
// lion-feed depiction (window.__lionHunt), the ambience engine + proximity
// animal call rise/fade (AudioContext/window.__wildlife) with the drum bed,
// village speech and speech bus, the Tab-no-focus-shift behaviour
// (activeElement/canvas), the TRAA pipeline toggle (real pipeline rebuild +
// frame check), the graphics levels, the debug-panel wheel zoom, the keyboard
// lock, the render-leak watch, the screenshots and the console-error gate.
// Dev server only (dev hooks).
import { launchVerifyBrowser, assertBackend, waitForSceneBuilt, VERIFY_GL } from './_browser.mjs'
import { frameShutter, capturePixels, captureFrame } from './frameSubject.mjs'
import { leakVerdict } from './textureLeak.mjs'
import { SETTINGS_VIEWPORT, SETTINGS_SCENE_LUMA_MIN, settingsSceneLuma } from './settingsSceneLuma.mjs'
import { settingsGroundEdgeEnergy } from './settingsGroundDetail.mjs'
import { sampleAnimalCallFrame } from './settingsAnimalCall.mjs'
import { settingsPipelineState, startSettingsFrameTiming, stopSettingsFrameTiming } from './settingsPipelineState.mjs'
import { sectionGate } from './sections.mjs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { verifiedBase } from './server-stamp.mjs'

const BASE = await verifiedBase()
const OUT = fileURLToPath(new URL('../../verification/', import.meta.url))

// SECTIONS (point 566). Each check below the boot prologue sits in a named block
// that owns the setup it needs: `if (section('<slug>')) { … }`. Without a request
// every one runs in file order; `--section=<slug>`
// (VERIFY_SECTION) runs ONE of them, so a check that itself needs repairing no
// longer costs the whole pass. The names are read out of THIS FILE by
// scripts/verify/sections.mjs, so an unknown one is refused with the list of the
// real ones — and the run is stamped PARTIAL, never counted as suite coverage.
const sections = sectionGate()
const { section } = sections
if (sections.banner()) console.log(sections.banner())

let failures = 0
const check = (name, ok, detail) => {
  // The section tag goes AFTER the ' — ' separator: the check's NAME is its
  // identity for the red ledger and the baseline classifier and must not change.
  const tail = [detail, sections.tag().trim()].filter(Boolean).join('  ')
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${tail ? ' — ' + tail : ''}`)
  if (!ok) failures++
}

// A URL startup has its own scene and needs none of the shared settings page.
if (sections.requested === 'quality-url') {
  await checkQualityUrl()
  finishSettings([])
}

const browser = await launchVerifyBrowser()
const page = await browser.newPage({ viewport: SETTINGS_VIEWPORT })
const shot = frameShutter(page, OUT)
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(BASE)
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForFunction(() => window.__game && window.__balance, null, { timeout: 60000 })
// Point 184 (Pillar 3): confirm the renderer initialised on the REQUESTED backend —
// throws on a silent WebGL2 fallback under VERIFY_GL=webgpu (the lane's guardrail).
await page.waitForFunction(() => window.__renderer, null, { timeout: 60000 })
await assertBackend(page)
// Wait for the SCENE to finish building, not for the wall clock (point 499). The
// 4 s that stood here was calibrated on a faster host; here the first-person Cairo
// picture is still BLACK at 6 s and only carries its ground micro-structure from
// ~17 s, so the edge-energy check below measured an empty frame and reported the
// feature as gone. `built:false` is surfaced rather than swallowed — a scene that
// never finishes is its own finding, not a silent zero.
const sceneBuilt = await waitForSceneBuilt(page)
check('the first-person scene finishes building before it is measured', sceneBuilt.built, JSON.stringify(sceneBuilt))
await page.evaluate(() => window.__game.getState().setJournalOpen(false))
await page.waitForTimeout(400)

// SHARED STAGING (point 566). A section is a BLOCK SCOPE, so anything two of
// them use lives HERE, above them, never inside one of them — the shape
// scripts/verify/scope.test.mjs fails in the fast layer.
//
// The boot prologue above leaves the game in first-person Cairo, which is the
// state every section down to the debug menu wants. From the lion feed on, the
// suite works in the BIRD'S-EYE view, and each of those sections owns the switch
// through this helper: it is a no-op once the travel scene is up, so a whole run
// leaves the place exactly once, exactly where it always did.
const ensureTravel = async () => {
  if (await page.evaluate(() => window.__game.getState().mode === 'travel')) return
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForTimeout(2500)
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
}

// A screenshot is the reliable way to make a throttled headless page render; an
// 8x8 clip keeps it cheap. rAF alone cannot be awaited here — it is the very
// thing that stalls. The TRAA texture-count reading, the graphics-level TRAA
// draw and the render-leak watch pump their frames with it.
const forceFrame = () => capturePixels(page, 'forced frame for the texture count', { clip: { x: 0, y: 0, width: 8, height: 8 } })

// The first-person look, driven the way a player's mouse drives it — the vertical
// look section measures it, the pitched frames aim with it.
const SENS = await page.evaluate(() => window.__balance.mouseSensitivity)
const PITCH_LIMIT = await page.evaluate(() => (window.__balance.lookPitchLimitDeg * Math.PI) / 180)

/** Wait until the scene's own frame loop has carried the look onto the camera —
 *  the application's clock, never the wall clock. */
const lookSettled = () =>
  page.waitForFunction(
    () =>
      window.__placeCamera &&
      window.__placePlayer &&
      Math.abs(window.__placeCamera.rotation.x - window.__placePlayer.pitch) < 1e-9,
    null,
    { timeout: 15000 },
  )

async function resetLook() {
  await page.evaluate(() => {
    window.__ui.getState().setDialog(null)
    window.__ui.getState().setInvertLook(true)
    const p = window.__placePlayer
    p.x = 0
    p.z = 0
    p.yaw = 0
    p.pitch = 0
  })
  await lookSettled()
}

/** Dispatch `times` mouse moves of (dx, dy) px and read the resulting look. The
 *  handler applies them synchronously, so the state is readable at once. */
async function mouseLook(dx, dy, times = 1) {
  return await page.evaluate(
    ({ dx, dy, times }) => {
      for (let i = 0; i < times; i++) {
        window.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true }))
      }
      return { yaw: window.__placePlayer.yaw, pitch: window.__placePlayer.pitch }
    },
    { dx, dy, times },
  )
}

/** Largest relative luminance step allowed across the disc/backdrop seam in one
 *  frame (point 428). The reported step was a markedly darker backdrop band;
 *  the ground's own mottling stays well under this. Calibratable. */
const SEAM_STEP_MAX = 0.12

/**
 * Luminance step across the walkable disc's edge straight ahead, in the frame
 * on screen now: the edge's screen row is projected through the place camera
 * from the drawn plate's own rim, and a band of columns at the frame centre is
 * averaged on each side of it (rows 4–16 px away, clear of the seam's own
 * anti-aliasing). The step is |above − below| / below.
 */
async function measureSeamStep() {
  const seam = await page.evaluate(() => {
    const disc = window.__placeScene?.getObjectByName('ground-disc')
    const cam = window.__placeCamera
    if (!disc || !cam) return { ok: false, reason: 'no ground disc or place camera mounted' }
    disc.updateMatrixWorld()
    const pos = disc.geometry.attributes.position
    // The rim vertex furthest along +Z: the edge the camera faces.
    let best = null
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i)
      if (!best || z > best.z) best = { x: pos.getX(i), y: pos.getY(i), z }
    }
    const apply = (e, v) => [0, 1, 2, 3].map((r) => e[r] * v[0] + e[r + 4] * v[1] + e[r + 8] * v[2] + e[r + 12] * v[3])
    const m = disc.matrixWorld.elements
    const world = apply(m, [best.x, best.y, best.z, 1])
    const clip = apply(cam.projectionMatrix.elements, apply(cam.matrixWorldInverse.elements, world))
    if (!(clip[3] > 0)) return { ok: false, reason: 'the disc edge is behind the camera' }
    return { ok: true, ndcX: clip[0] / clip[3], ndcY: clip[1] / clip[3], edgeZ: world[2] }
  })
  if (!seam.ok) return seam
  const png = await capturePixels(page, 'disc-to-backdrop seam column')
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true })
  const row = Math.round(((1 - seam.ndcY) / 2) * info.height)
  const col = Math.round(((1 + seam.ndcX) / 2) * info.width)
  const HALF = 40
  if (row < 20 || row > info.height - 20 || col < HALF || col > info.width - HALF) {
    return { ok: false, reason: `the seam projects to ${col}/${row}, outside the measurable frame` }
  }
  const band = (from, to) => {
    let sum = 0
    let n = 0
    for (let y = from; y <= to; y++) {
      for (let x = col - HALF; x <= col + HALF; x++) {
        sum += data[y * info.width + x]
        n++
      }
    }
    return sum / n
  }
  const above = band(row - 16, row - 4)
  const below = band(row + 4, row + 16)
  return { ok: true, row, above, below, step: Math.abs(above - below) / Math.max(below, 1) }
}

// --- First-person eye height -------------------------------------------------
if (section('eye-height')) {
  const eyeY = await page.evaluate(() => window.__placeCamera?.position.y)
  check('first-person eye height lowered to 1.5', Math.abs(eyeY - 1.5) < 1e-6, `${eyeY}`)
}

// --- First-person surface detail (§7.1 pt. 11/15, design.md §2.6) -------------
// Measure grain on the earth beside the Cairo spawn lane at the shipped
// graphics default (medium, SSAO off). Use the same pixels as the review
// frame so the ground detail reading can be checked against its subject.
if (section('ground-detail')) {
  const local = await page.evaluate(() => {
    const layout = window.__placeLayout
    return { x: (layout.spawnX ?? 0) - 2.2, y: 0, z: layout.spawnZ - 4.4 }
  })
  const frame = await shot(`603-cairo-ground-detail-${VERIFY_GL}`, {
    local,
    label: 'the textured foreground earth left of the Cairo spawn lane',
  })
  if (frame) {
    const mean = await settingsGroundEdgeEnergy(frame)
    check('first-person ground shows micro-detail (edge energy)', mean > 1.1, `laplacian mean ${mean.toFixed(2)}`)
  }
}

// --- Temporal stability of the distant ground (§7.1 pt. 15) -------------------
// With a STATIC camera and TRAA on, the mid-distance ground must not tremble:
// unfaded sub-pixel procedural noise resampled under the TRAA jitter shimmered
// across the WHOLE band below the horizon (mean |frame diff| ~1.9), while the
// distance-faded detail leaves the ground still. Gated on the FRACTION of
// changed pixels, minimum across pairs: legitimate movers (a villager, a
// drifting panorama silhouette) touch only a small local patch even under
// full-regression load, whereas the trembling moved most of the crop.
if (section('ground-shimmer')) {
  const frames = []
  for (let i = 0; i < 4; i++) {
    frames.push(await capturePixels(page, 'ground shimmer frame diff'))
    await page.waitForTimeout(250)
  }
  let minFrac = Infinity
  let prev = null
  for (const f of frames) {
    const raw = await sharp(f).extract({ left: 100, top: 470, width: 800, height: 120 }).greyscale().raw().toBuffer()
    if (prev) {
      let changed = 0
      for (let i = 0; i < raw.length; i++) if (Math.abs(raw[i] - prev[i]) > 4) changed++
      minFrac = Math.min(minFrac, changed / raw.length)
    }
    prev = raw
  }
  check(
    'distant ground is temporally stable under TRAA (no trembling)',
    minFrac < 0.08,
    `min changed-pixel fraction ${(minFrac * 100).toFixed(2)} %`,
  )
}

// --- Forward and strafe move in the scene (design.md §2) ---------------------
// The exact 80 % ratio is proven by the pure velocity helper in Vitest
// (src/systems/movement.test.ts); here we only confirm both directions move a
// real character in the live scene (frame-count-dependent distance, so the two
// are not directly comparable).
if (section('walk-move')) {
  async function measureWalk(code) {
    await page.evaluate(() => {
      // Defensive: a modal dialog blocks movement, so close any before measuring.
      // (Buildings now open only on a Space press at the door, design.md §2.3, so a
      // stray walk no longer opens one — this stays as belt-and-braces.)
      window.__ui.getState().setDialog(null)
      const p = window.__placePlayer
      p.x = 0
      p.z = 16
      p.yaw = 0
    })
    await page.waitForTimeout(80)
    const p0 = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
    await page.evaluate((c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), code)
    // Hold the key until the character has clearly moved (or 15s): headless RAF
    // can stall to fractions of a frame per second under full-regression load,
    // so the window is generous and the poll runs on an interval — the default
    // raf polling would itself starve with the frame loop.
    await page
      .waitForFunction(
        (start) => Math.hypot(window.__placePlayer.x - start.x, window.__placePlayer.z - start.z) > 0.6,
        p0,
        { timeout: 15000, polling: 100 },
      )
      .catch(() => {})
    await page.evaluate((c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c })), code)
    await page.waitForTimeout(40)
    const p1 = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
    return Math.hypot(p1.x - p0.x, p1.z - p0.z)
  }
  const fwd = await measureWalk('KeyW')
  const strafeD = await measureWalk('KeyD')
  check('forward walking actually moves the character', fwd > 0.5, `${fwd.toFixed(2)} m`)
  check('strafing actually moves the character', strafeD > 0.5, `${strafeD.toFixed(2)} m`)
}

// --- Walk feel: head bob moves the eye while walking, settles at rest (point 97)
// (the walking check reads the bob's largest deviation from the rest height).
// Bob/footsteps follow the eased VELOCITY and step phase (held-input driven),
// not the distance travelled, so the position is pinned to the centre each
// sample to keep the traveller from walking out of the settlement.
if (section('head-bob')) {
  await page.evaluate(() => {
    window.__ui.getState().setDialog(null)
    const p = window.__placePlayer
    p.x = 0; p.z = 0; p.yaw = 0
    delete window.__walkFeel
  })
  await page.waitForTimeout(120)
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })))
  // Sampled once per RENDERED frame (point 642): a 20×100 ms wall window held
  // too few frames on a slow lane for a stride to land, and read no footstep.
  // Done once a footstep has fired and 60 frames (about a stride) were seen;
  // the wall timeout is only the hang guard.
  const walk = await page
    .waitForFunction(
      () => {
        const w = (window.__bobWalk ??= { ys: [], foot: null })
        const p = window.__placePlayer; p.x = 0; p.z = 0 // pin to centre
        const y = window.__walkFeel?.cameraY ?? null
        if (y !== null) w.ys.push(y)
        w.foot = w.foot ?? window.__walkFeel?.lastFootstepSurface ?? null
        return w.foot && w.ys.length >= 60 ? w : null
      },
      null,
      { polling: 'raf', timeout: 30000 },
    )
    .then((h) => h.jsonValue())
    .catch(() => page.evaluate(() => window.__bobWalk ?? { ys: [], foot: null }))
  await page.evaluate(() => { delete window.__bobWalk })
  const bobSamples = walk.ys
  const footSurface = walk.foot
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })))
  const bobDev = bobSamples.length ? Math.max(...bobSamples.map((y) => Math.abs(y - 1.5))) : 0
  check(
    'the head bobs off the eye height while walking (point 97)',
    bobSamples.length >= 5 && bobDev > 0.008,
    `max |y-1.5| ${bobDev.toFixed(3)} over ${bobSamples.length} samples`,
  )
  check(
    'a footstep fires with a surface class while walking (point 97)',
    footSurface === 'ground' || footSurface === 'stone',
    `surface ${footSurface}`,
  )
  // After stopping, the camera settles back to the eye height — poll the settle
  // condition (point 200) rather than a fixed wall wait; a genuine non-settle
  // still reaches the assert below (which then fails with the real rest y).
  await page
    .waitForFunction(() => window.__walkFeel && Math.abs(window.__walkFeel.cameraY - 1.5) < 0.006, null, { timeout: 5000 })
    .catch(() => {})
  const restY = await page.evaluate(() => window.__walkFeel?.cameraY ?? null)
  check(
    'the head bob settles back to eye height at rest (point 97)',
    restY !== null && Math.abs(restY - 1.5) < 0.006,
    `rest y ${restY}`,
  )
}

// --- Vertical first-person look (design.md §17.5, point 392) -----------------
// Driven LIVE through the very handler a player's mouse feeds: real mousemove
// events carrying movementY. Headless deliberately skips the pointer lock
// (navigator.webdriver), and the scene applies raw movement in that case, so
// this exercises the production path, not a test-only hook.
if (section('vertical-look')) {
  await resetLook()
  // Inverted is the default (user 28.07.2026): mouse FORWARD (movementY < 0) =
  // down. resetLook sets it explicitly, so this reads the inverted mapping; the
  // default value itself is not what is measured here.
  const down1 = await mouseLook(0, -200)
  check(
    'pushing the mouse forward looks DOWN (inverted default, point 392)',
    down1.pitch < 0 && Math.abs(down1.pitch + 200 * SENS) < 1e-6,
    `pitch ${down1.pitch.toFixed(4)} rad`,
  )
  check('the vertical look leaves the yaw alone', Math.abs(down1.yaw) < 1e-9, `yaw ${down1.yaw}`)

  await resetLook()
  const up1 = await mouseLook(0, 300)
  check(
    'pulling the mouse back looks UP at the same sensitivity as the yaw',
    Math.abs(up1.pitch - 300 * SENS) < 1e-6,
    `pitch ${up1.pitch.toFixed(4)} rad, expected ${(300 * SENS).toFixed(4)}`,
  )

  // The clamp: no sequence of moves passes it, in either direction.
  const clampedUp = await mouseLook(0, 5000, 20)
  check(
    'the look clamps short of straight up (point 392)',
    Math.abs(clampedUp.pitch - PITCH_LIMIT) < 1e-9 && PITCH_LIMIT < Math.PI / 2,
    `pitch ${clampedUp.pitch.toFixed(4)} rad, clamp ${PITCH_LIMIT.toFixed(4)}`,
  )
  const clampedDown = await mouseLook(0, -5000, 20)
  check(
    'the look clamps short of straight down (point 392)',
    Math.abs(clampedDown.pitch + PITCH_LIMIT) < 1e-9,
    `pitch ${clampedDown.pitch.toFixed(4)} rad`,
  )

  // The camera itself carries the pitch (YXZ), and the bob stays a position
  // offset: the eye height is unchanged by looking around.
  await lookSettled()
  const camAtClamp = await page.evaluate(() => ({
    x: window.__placeCamera.rotation.x,
    order: window.__placeCamera.rotation.order,
    y: window.__placeCamera.position.y,
  }))
  check(
    'the pitch reaches the camera as its X rotation, eye height untouched',
    Math.abs(camAtClamp.x + PITCH_LIMIT) < 1e-6 && camAtClamp.order === 'YXZ' && Math.abs(camAtClamp.y - 1.5) < 0.01,
    JSON.stringify(camAtClamp),
  )

  // The debug checkbox's store field flips the sense — and only the vertical one.
  await resetLook()
  await page.evaluate(() => window.__ui.getState().setInvertLook(false))
  const plain = await mouseLook(-120, -200)
  check(
    'switching the inversion off looks UP on a forward push, yaw unchanged in sense',
    plain.pitch > 0 && Math.abs(plain.pitch - 200 * SENS) < 1e-6 && plain.yaw > 0,
    `pitch ${plain.pitch.toFixed(4)}, yaw ${plain.yaw.toFixed(4)}`,
  )
  await page.evaluate(() => window.__ui.getState().setInvertLook(true))
}

// --- The pitched frames a human judges (CLAUDE.md §7.2) ----------------------
// Each declares what it must SHOW: the roof of a building overhead, the ground
// at the traveller's own feet, and the ground beyond the walkable disc edge.
if (section('pitched-frames')) {
  const tallest = await page.evaluate(() => {
    const ds = window.__placeLayout?.dwellings ?? []
    let best = null
    for (const d of ds) {
      const top = d.h * (d.floors || 1)
      if (!best || top > best.top) best = { x: d.x, z: d.z, r: d.r, top }
    }
    return best
  })
  if (tallest) {
    // Stand just clear of the building, on its INWARD side: the layout is seeded
    // per run, so a tall house near the rim would otherwise put the standpoint
    // outside the walkable radius — which leaves the settlement (design.md §2.3)
    // and photographs the travel scene instead.
    const stand = await page.evaluate(
      ({ b }) => {
        const len = Math.hypot(b.x, b.z) || 1
        const gap = b.r + 4
        const p = window.__placePlayer
        p.x = b.x - (b.x / len) * gap
        p.z = b.z - (b.z / len) * gap
        p.yaw = Math.atan2(-(b.x - p.x), -(b.z - p.z))
        p.pitch = 0
        return { x: p.x, z: p.z, radius: window.__placeLayout.radius }
      },
      { b: tallest },
    )
    // Drive the pitch live rather than assigning it: same path as the player's.
    await mouseLook(0, Math.round(0.75 / SENS))
    await shot('143-look-up-rooftop', {
      local: { x: tallest.x, y: tallest.top, z: tallest.z },
      label: 'the roof line overhead with the view pitched up',
    })
    check(
      'the up-pitched frame stands inside the settlement',
      Math.hypot(stand.x, stand.z) < stand.radius,
      `at ${stand.x.toFixed(1)}/${stand.z.toFixed(1)} of radius ${stand.radius}`,
    )
  }

  // Looking down at one's own feet: the ground the player stands on.
  await resetLook()
  await page.evaluate(() => {
    const p = window.__placePlayer
    p.x = 0
    p.z = 6
  })
  await mouseLook(0, -Math.round(1.1 / SENS))
  // The subject is the ground a stride in FRONT of the boots (yaw 0 faces -Z):
  // the point directly under the camera sits below even a 63° downward look,
  // since the frame's own half-FOV is 25°.
  await shot('144-look-down-feet', {
    local: { x: 0, y: 0, z: 4.8 },
    label: 'the ground at the traveller’s feet with the view pitched down',
  })

  // Looking down over the walkable disc edge: the §2.5 seam from above.
  const edge = await page.evaluate(() => {
    // The boundary straight ahead (+Z), which bulges round watched scenes.
    const r = window.__placeBoundaryRadius(Math.PI / 2)
    const p = window.__placePlayer
    p.x = 0
    p.z = r - 6
    p.yaw = Math.PI // face +Z, outward over the edge
    p.pitch = 0
    return r
  })
  // A 20° downward look holds BOTH the disc edge a few metres ahead and the
  // ground beyond it inside the frame's 25° half-FOV.
  await mouseLook(0, -Math.round(0.35 / SENS))
  await shot('145-look-down-disc-edge', {
    local: { x: 0, y: 0, z: edge + 8 },
    label: 'the ground past the walkable disc edge, seen over it',
  })
  // The same frame must show ONE ground (point 428): a vertical pixel column
  // across the seam, in this one frame — never a cross-run diff (point 361).
  const seamStep = await measureSeamStep()
  check(
    'the walkable disc and the backdrop read as one ground at the seam (pitched view)',
    seamStep.ok && seamStep.step < SEAM_STEP_MAX,
    seamStep.ok
      ? `seam at row ${seamStep.row}: backdrop side ${seamStep.above.toFixed(1)}, disc side ${seamStep.below.toFixed(1)}, ` +
          `step ${(seamStep.step * 100).toFixed(1)} % (max ${SEAM_STEP_MAX * 100} %)`
      : seamStep.reason,
  )

  await resetLook()
}

// --- Debug menu open: user-select computed style + screenshot ----------------
// The German label/field/dropdown asserts moved to Vitest (DebugMenu.test.tsx);
// the debug menu is opened here for the real-CSS user-select check and the
// acceptance screenshot. Switch to German first (matches the shot's evidence).
if (section('debug-menu-style')) {
  await page.evaluate(() => window.__setLang('de'))
  await page.waitForTimeout(400)
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F1' })))
  await page.waitForTimeout(600)
  // GUI text is not selectable, but form controls keep normal selection.
  const select = await page.evaluate(() => {
    const bar = document.querySelector('.status-bar')
    const label = document.querySelector('.debug-menu label span')
    const input = document.querySelector('.debug-menu input')
    const us = (el) => (el ? getComputedStyle(el).userSelect : null)
    return { bar: us(bar), label: us(label), input: us(input) }
  })
  check('GUI text is not selectable', select.bar === 'none' && select.label === 'none', JSON.stringify(select))
  check('form inputs keep normal text selection', select.input === 'text', JSON.stringify(select))
  // Point 375: the frames prove the thing they are named after is on screen —
  // the open debug menu here, and likewise the feeding lion, the rendered TRAA
  // frame, the pitched frames and the graphics-level frames below.
  await shot('67-settings-debug-menu', { element: '.debug-menu', label: 'the German debug menu' })

  // Close the debug menu and restore English before the scene checks.
  await page.evaluate(() => window.__setLang('en'))
  await page.waitForTimeout(400)
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F1' })))
  await page.waitForTimeout(400)
}

// --- Lion feeding (travel view) ----------------------------------------------
if (section('lion-feeding')) {
  await ensureTravel()
  await page.waitForFunction(() => window.__lionHunt, null, { timeout: 20000 })
  await page.evaluate(() => {
    const pos = window.__game.getState().pos
    const s = window.__lionHunt.state
    // Force a generic grazer feed: a naturally started calf hunt (victimHunt)
    // would keep the scripted prey mesh and the ground stain hidden (the herds draw a calf
    // victim instead), so clear it before forcing the feed state.
    s.victim = null
    s.victimHunt = false
    s.px = pos.x + 5
    s.pz = pos.z - 3
    s.lx = s.px + 0.7
    s.lz = s.pz + 0.25
    s.mode = 'feed'
    s.timer = 15
  })
  // Wait for the render loop to ACTUALLY apply the forced feed — the meshes turn
  // visible and take their pose. A fixed wall wait was too short under the WebGPU
  // backend's cold shader compile: the point-184 lane surfaced the feed reading
  // all-zero because the loop had not yet drawn a feed frame. Poll for the depiction
  // (a real failure to depict exhausts the window), then sample a series — WebGPU
  // frames are sparser headless, and the head bobs on a ~2 s sine, so keep the
  // most-lowered sample and assert the swing across the series. Visibility alone
  // is no proof: a natural chase already shows both meshes, unposed — the
  // 03.10.2026 full-order red read exactly that (all poses 0). Only the feed
  // lays the prey on its side, so wait for that pose.
  await page
    .waitForFunction(
      () => {
        const h = window.__lionHunt
        return h?.lion.current?.visible === true && h?.prey.current?.visible === true && h.prey.current.rotation.z > 1
      },
      null,
      { timeout: 20000 },
    )
    .catch(() => {})
  const pitches = []
  let feedA = null
  for (let i = 0; i < 10; i++) {
    const s = await page.evaluate(() => {
      const h = window.__lionHunt
      return {
        lionVisible: h.lion.current?.visible,
        preyVisible: h.prey.current?.visible,
        // The stain soaks the GROUND (point 267): a tint patch, not a mesh.
        stainActive: h.stain.active,
        headPitch: h.lion.current?.rotation.x,
        preyOnSide: h.prey.current?.rotation.z,
        stainRadius: h.stain.r,
        mode: h.state.mode,
        frames: window.__wildlife?.frames?.() ?? null,
        now: performance.now(),
      }
    })
    pitches.push(s.headPitch ?? 0)
    // Keep the frame with the head most clearly lowered (the sine peak).
    if (!feedA || (s.headPitch ?? 0) > (feedA.headPitch ?? 0)) feedA = s
    // The bob is posed per RENDERED frame (point 642): a wall-only gap could span
    // no frame on a loaded lane and read the same pose twice. Each gap holds at
    // least 3 drawn frames and the old 300 ms spacing.
    await page
      .waitForFunction(
        ({ f0, t0 }) => (f0 == null || (window.__wildlife?.frames?.() ?? f0) >= f0 + 3) && performance.now() - t0 >= 300,
        { f0: s.frames, t0: s.now },
        { polling: 'raf', timeout: 15000 },
      )
      .catch(() => {})
  }
  const pitchSwing = Math.max(...pitches) - Math.min(...pitches)
  check('feeding: lion and carcass visible', feedA.lionVisible === true && feedA.preyVisible === true, '')
  check('feeding: lion head lowered', feedA.headPitch > 0.1, `${feedA.headPitch?.toFixed(3)} (mode ${feedA.mode})`)
  check('feeding: tearing movement animates', pitchSwing > 0.005,
    pitches.map((p) => p?.toFixed(3)).join(' -> '))
  check('feeding: prey lies on its side', feedA.preyOnSide > 1.0, `${feedA.preyOnSide?.toFixed(2)}`)
  check('feeding: stain beneath the carcass', feedA.stainActive === true && feedA.stainRadius > 0.3,
    `radius ${feedA.stainRadius?.toFixed(2)}`)
  // RENDERED, not only posed (point 1290): on WebGL 2 the poses read right while
  // neither mesh reached the picture (only the stain and a shadow did). Per animal,
  // photograph its projected screen box twice with the mesh out of the camera's
  // layers and twice with its own layer mask back, alternating; only pixels that
  // change in every drawn/hidden pair count, so a mover crossing one shot (the
  // vultures circling the kill read 11 % in the hidden pair) cannot pass for the
  // animal. The other animal is out of the layers for all four shots (the lion's
  // head bob read 7.2 % in the carcass box), and neither casts a shadow. Each shot
  // waits for 3 drawn frames, pumped by a tiny capture when headless rAF stalls,
  // or fails. 4 % floor: measured lion 9.6-10.0 %, carcass 13.7-14.2 % over two
  // runs per backend.
  const renderedAnimal = async (key) => {
    const box = await page.evaluate((k) => {
      const h = window.__lionHunt
      // Both meshes are mutated during the probe, so both must exist.
      if (!h?.lion.current?.children[0] || !h?.prey.current?.children[0]) return null
      const m = h[k].current.children[0]
      if (!m.geometry) return null
      // Bounds from the position attribute: the shared geometry is left untouched.
      const pos = m.geometry.attributes.position
      const min = { x: Infinity, y: Infinity, z: Infinity }
      const max = { x: -Infinity, y: -Infinity, z: -Infinity }
      for (let i = 0; i < pos.count; i++) {
        for (const [a, val] of [['x', pos.getX(i)], ['y', pos.getY(i)], ['z', pos.getZ(i)]]) {
          min[a] = Math.min(min[a], val)
          max[a] = Math.max(max[a], val)
        }
      }
      m.updateWorldMatrix(true, false)
      const v = m.position.clone()
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(m.matrixWorld)
        const n = window.__camera.ndc(v.x, v.z, v.y)
        x0 = Math.min(x0, ((n.x + 1) / 2) * innerWidth)
        x1 = Math.max(x1, ((n.x + 1) / 2) * innerWidth)
        y0 = Math.min(y0, ((1 - n.y) / 2) * innerHeight)
        y1 = Math.max(y1, ((1 - n.y) / 2) * innerHeight)
      }
      // Pad a tenth each side: the head bob moves the body inside a fixed crop.
      const px = (x1 - x0) * 0.1
      const py = (y1 - y0) * 0.1
      const x = Math.max(0, Math.floor(x0 - px))
      const y = Math.max(0, Math.floor(y0 - py))
      const width = Math.min(innerWidth, Math.ceil(x1 + px)) - x
      const height = Math.min(innerHeight, Math.ceil(y1 + py)) - y
      return width >= 4 && height >= 4 ? { x, y, width, height } : null
    }, key)
    if (!box) return { box, verdict: 'no screen box (a feed mesh is missing or off screen)' }
    try {
      await page.evaluate((k) => {
        const meshes = ['lion', 'prey'].map((a) => window.__lionHunt[a].current.children[0])
        const m = window.__lionHunt[k].current.children[0]
        const other = meshes.find((o) => o !== m)
        const shadow = meshes.map((o) => o.castShadow)
        window.__feedProbe = { m, mask: m.layers.mask, other, otherMask: other.layers.mask, meshes, shadow }
        for (const o of meshes) o.castShadow = false
        other.layers.disableAll()
      }, key)
      const capture = async (drawn) => {
        const f0 = await page.evaluate((d) => {
          const p = window.__feedProbe
          if (d) p.m.layers.mask = p.mask
          else p.m.layers.disableAll()
          return window.__wildlife?.frames?.() ?? null
        }, drawn)
        if (f0 == null) throw new Error('no wildlife frame counter')
        let drawnFrames = false
        for (let i = 0; i < 10 && !drawnFrames; i++) {
          drawnFrames = await page
            .waitForFunction((f) => window.__wildlife.frames() >= f + 3, f0, { polling: 'raf', timeout: 1500 })
            .then(() => true, () => false)
          if (!drawnFrames) await forceFrame()
        }
        if (!drawnFrames) drawnFrames = await page.evaluate((f) => window.__wildlife.frames() >= f + 3, f0)
        if (!drawnFrames) throw new Error('3 drawn frames did not arrive within 10 pumped waits')
        const png = await capturePixels(page, `feeding ${key} rendered`, { clip: box })
        return sharp(png).removeAlpha().raw().toBuffer()
      }
      const hiddenA = await capture(false)
      const shownA = await capture(true)
      const hiddenB = await capture(false)
      const shownB = await capture(true)
      // A pixel changes when any channel moves by more than 12 levels (a zebra's
      // white stripes sit close to the sand in luma alone). It counts for the animal
      // only when it changes in all four drawn/hidden pairs: a mover in one shot
      // changes it in two pairs at most.
      const moved = (a, b, i) =>
        Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 12
      let drawn = 0
      let noise = 0
      for (let i = 0; i < hiddenA.length; i += 3) {
        if ([shownA, shownB].every((sh) => moved(sh, hiddenA, i) && moved(sh, hiddenB, i))) drawn++
        if (moved(hiddenA, hiddenB, i)) noise++
      }
      const n = hiddenA.length / 3
      return { box, changed: drawn / n, noise: noise / n }
    } catch (e) {
      return { box, verdict: String(e?.message ?? e).split('\n')[0] }
    } finally {
      await page.evaluate(() => {
        const p = window.__feedProbe
        if (!p) return
        p.m.layers.mask = p.mask
        p.other.layers.mask = p.otherMask
        p.meshes.forEach((m, i) => (m.castShadow = p.shadow[i]))
        delete window.__feedProbe
      })
    }
  }
  for (const key of ['lion', 'prey']) {
    const r = await renderedAnimal(key)
    const size = r.box ? `${r.box.width}x${r.box.height}` : 'missing'
    check(`feeding: the ${key} mesh reaches the picture`, !r.verdict && r.changed > 0.04,
      r.verdict ?? `${(r.changed * 100).toFixed(1)} % of its ${size} screen box changes when it is drawn (noise ${(r.noise * 100).toFixed(1)} %)`)
  }
  const lionAt = await page.evaluate(() => {
    const l = window.__lionHunt?.lion.current
    return l ? { x: l.position.x, z: l.position.z } : null
  })
  await shot('68-lion-feeding', { world: lionAt ?? { x: 0, z: 0 }, label: 'the feeding lion', settle: false })
}

// --- Tab toggles the journal without focus problems (design.md §17) ----------
// The journalOpen toggle itself is asserted in Vitest (store.debug.test.ts);
// here we only prove the real-browser focus behaviour: Tab must not park focus
// on a control, so the keyboard keeps steering the character.
if (section('tab-focus')) {
  await ensureTravel()
  await page.evaluate(() => {
    window.__game.getState().setJournalOpen(false)
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
  })
  await page.waitForTimeout(100)
  await page.keyboard.press('Tab')
  const tabActive = await page.evaluate(() => document.activeElement?.tagName)
  check(
    'Tab does not shift focus onto a control (no focus problem)',
    tabActive === 'BODY' || tabActive === 'CANVAS' || tabActive == null,
    `active ${tabActive}`,
  )
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
}

// --- Proximity animal calls under the ambience (design.md §19) ---------------
// A nearby animal raises its own call in the soundscape; the call fades once
// the animal is gone — the reproducer removes it by identity rather than
// walking the player away (the check keeps its 'player moves away' name as its
// ledger identity). Measured via the ambience layer target (audio itself is
// not asserted headless). The engine is started on demand.
if (section('animal-calls')) {
  await ensureTravel()
  const beforeJump = await page.evaluateHandle(() => {
    const wildlife = window.__wildlife
    const frame = wildlife?.frames() ?? 0
    window.__game.getState().setJournalOpen(false)
    window.__balance.ambienceVolume = 0.5 // clear signal for the assertion
    window.__game.getState().debugJumpTo(-2.2, 34.8) // open savanna with herds
    window.__ambience.start()
    return { wildlife, frame }
  })
  // The travel subtree can suspend while the terrain loads. A timed pause can
  // expire before wildlife processes the jump or the fixture, leaving stale
  // zeroes in both the proximity report and the audio layer.
  try {
    const ready = await page.waitForFunction(({ wildlife, frame }) => {
      const current = window.__wildlife
      return current?.herdsRef.current && window.__lionHunt?.state &&
        current.frames() > (current === wildlife ? frame : 0)
    }, beforeJump, { timeout: 60000 })
    await ready.dispose()
  } finally {
    await beforeJump.dispose()
  }

  const fixture = await page.evaluateHandle(() => {
    const wildlife = window.__wildlife
    window.__lionHunt.state.mode = 'idle'
    window.__lionHunt.state.timer = 90
    const herds = wildlife.herdsRef.current
    herds.elephant = []
    return { wildlife, herds, frame: wildlife.frames(), injected: null }
  })
  const sample = async () => {
    const reading = await page.waitForFunction(sampleAnimalCallFrame, fixture, { timeout: 60000 })
    const result = await reading.jsonValue()
    await reading.dispose()
    return result
  }
  const remove = () => fixture.evaluate((f) => {
    if (f.injected === null) return
    // Match by identity. Streaming can replace the species array each frame.
    f.herds.elephant = f.herds.elephant.filter((a) => a !== f.injected)
    f.injected = null
    f.frame = f.wildlife.frames()
  })
  let baseline, near, gone
  try {
    baseline = await sample()
    await fixture.evaluate((f) => {
      const { x, z } = window.__game.getState().pos
      // An untagged fixture is exempt from streaming re-home and culling.
      f.injected = { x: x + 4, z: z + 2, y: 0.2, rot: 0, scale: 1, phase: 0, herd: 999 }
      f.herds.elephant.push(f.injected)
      f.frame = f.wildlife.frames()
    })
    near = await sample()
    await remove()
    gone = await sample()
  } finally {
    await remove()
    await fixture.dispose()
  }
  const aniSound = { baseline, near, gone }
  check('ambience engine starts on demand', baseline.started === true, '')
  check('a nearby animal raises its proximity call',
    baseline.proximity < 0.1 && baseline.layer < 0.02 &&
      near.present && near.proximity > 0.5 && near.layer > baseline.layer + 0.02, JSON.stringify(aniSound))
  // Both halves of the fade: the reported proximity falls AND the audible layer
  // target follows it down (the ramp reaches silence, not only the report).
  check('the animal call fades once the player moves away',
    gone.proximity < 0.1 && gone.layer < 0.02, JSON.stringify(aniSound))
}

// --- Ambience sources: coastal surf fade and per-source birdsong slider (point
// 153), the silenced drum bed (point 672), village speech (§13.4) and its own
// speech bus (point 577) ---------------------------------------------------------
// Read the layer TARGETS synchronously (no await) so the 700 ms ambience
// controller cannot overwrite the forced coast/scene mid-check. Surf follows
// the coast proximity; birdsong scales with its own volume slider.
if (section('ambience-sources')) {
  await ensureTravel()
  // The engine is started on demand and the start is idempotent (startAmbience
  // returns early once running), so this section can own it without disturbing a
  // whole run in which the section above already started it.
  await page.evaluate(() => window.__ambience.start())
  const surf153 = await page.evaluate(() => {
    window.__balance.ambienceVolume = 0.5
    const a = window.__ambience
    a.setCoast(1) // at the shore
    const atCoast = a.layerTarget('surf')
    const wobbleCoast = a.surfWobble()
    a.setCoast(0) // far inland (coastSurfGain(15°) === 0)
    const inland = a.layerTarget('surf')
    const wobbleInland = a.surfWobble()
    // Birdsong: force a central-region travel scene so the birds are audible,
    // then scale the per-source volume and re-apply.
    a.setScene({ region: 'central', mode: 'travel', placeKind: null, nearVillage: false })
    const birdsFull = a.layerTarget('birds')
    window.__balance.birdsongVolume = 0.5
    a.refresh()
    const birdsHalf = a.layerTarget('birds')
    window.__balance.birdsongVolume = 0
    a.refresh()
    const birdsOff = a.layerTarget('birds')
    window.__balance.birdsongVolume = 1
    a.refresh()
    return { atCoast, inland, birdsFull, birdsHalf, birdsOff, wobbleCoast, wobbleInland }
  })
  check('surf plays at the coast and is exactly 0 far inland (point 153)',
    surf153.atCoast > 0 && surf153.inland === 0, JSON.stringify(surf153))
  check('the surf gust also fades to silence inland (no leak past the target)',
    surf153.wobbleCoast > 0 && surf153.wobbleInland === 0, JSON.stringify(surf153))
  check('the birdsong slider scales that source gain (point 153)',
    surf153.birdsFull > 0 && surf153.birdsHalf > 0 && surf153.birdsHalf < surf153.birdsFull && surf153.birdsOff === 0,
    JSON.stringify(surf153))
  // --- The village drum BED is silent at the shipped default (point 672) -------
  // A meaningless bed can be mistaken for the chief's drum MESSAGE, so it ships
  // off — in the village and near one. The debug audition switch must still
  // bring it back, which is what proves the planner survived the silencing.
  const drumBed = await page.evaluate(() => {
    const a = window.__ambience
    const b = window.__balance
    const shipsEnabled = b.drumBed.enabled
    a.setScene({ region: 'west', mode: 'place', placeKind: 'village', nearVillage: false })
    const inVillage = a.layerTarget('drums')
    a.setScene({ region: 'west', mode: 'travel', placeKind: null, nearVillage: true })
    const nearVillage = a.layerTarget('drums')
    b.drumBed.enabled = true
    a.setScene({ region: 'west', mode: 'place', placeKind: 'village', nearVillage: false })
    const auditioned = a.layerTarget('drums')
    b.drumBed.enabled = shipsEnabled
    // Leave the scene as the birdsong measurement above left it.
    a.setScene({ region: 'central', mode: 'travel', placeKind: null, nearVillage: false })
    return { shipsEnabled, inVillage, nearVillage, auditioned }
  })
  check('the ambient drum bed ships OFF and stays silent in and near a village (point 672)',
    drumBed.shipsEnabled === false && drumBed.inVillage === 0 && drumBed.nearVillage === 0,
    JSON.stringify(drumBed))
  check('the debug audition switch brings the bed back, so its planner is intact',
    drumBed.auditioned > 0, JSON.stringify(drumBed))
  // --- Village speech really plays (design.md §13.4) ---------------------------
  // The plan (pace, pause, attenuation) is pinned in the Vitest layer; the browser
  // owes only the fact that a spoken utterance SCHEDULES audio — and that one
  // spoken from beyond the hearing radius schedules nothing at all.
  // THE SHIPPED WORDS, not a typed shape. A five-syllable literal outlived the
  // four-syllable rebuild here: the heard store is string-keyed, so every check
  // below stayed green while proving the audio path for an utterance the game can
  // no longer produce, and the shipped one was covered nowhere (point 686). The
  // atoms are RIVER, UPSTREAM, ROCK, DIG and DOWNSTREAM as
  // src/communication/lexicon.ts beats them, and
  // src/communication/verifySuiteUtterances.test.ts pins these literals against
  // that lexicon so they cannot drift out of it again. DOWNSTREAM stands here
  // because the check below says "every word" and used to carry only the four
  // the drums beat, so its own name outran it (cross-vendor review, 29.08.2026);
  // it is appended rather than inserted, because the indices below name the atoms
  // the audio path is driven with.
  const ATOMS = ['ba-BA-ba-BA', 'ba-ba-BA-BA', 'BA-ba-ba-BA', 'ba-BA-BA-ba', 'BA-BA-ba-ba']
  const BEATS = ATOMS[0].split('-').length
  check('the suite speaks the shipped lexicon, one shape for every word (point 686)',
    ATOMS.every((u) => u.split('-').length === BEATS) && new Set(ATOMS).size === ATOMS.length,
    JSON.stringify(ATOMS))
  const speech = await page.evaluate((atoms) => {
    window.__balance.ambienceVolume = 0.5
    const a = window.__ambience
    a.start()
    const near = { ...a.speechProbe() }
    a.speak(atoms[0], 0) // right beside the speaker
    const spokenNear = { ...a.speechProbe() }
    a.speak(atoms[0], window.__balance.communication.hearingRadius * 3) // out of earshot
    const spokenFar = { ...a.speechProbe() }
    a.speakPhrase([atoms[2], atoms[3]], 0) // rock + dig, as the drums beat them
    const phrase = { ...a.speechProbe() }
    return { near, spokenNear, spokenFar, phrase }
  }, ATOMS)
  check('a nearby utterance schedules its syllables with a positive level (design.md §13.4)',
    speech.spokenNear.spoken === speech.near.spoken + 1 &&
      speech.spokenNear.syllables === speech.near.syllables + BEATS &&
      speech.spokenNear.lastPeak > 0,
    JSON.stringify(speech))
  check('an utterance from beyond the hearing radius schedules nothing',
    speech.spokenFar.spoken === speech.spokenNear.spoken &&
      speech.spokenFar.syllables === speech.spokenNear.syllables,
    JSON.stringify(speech))
  check('a phrase plays every atom (two shipped atoms)',
    speech.phrase.syllables === speech.spokenFar.syllables + 2 * BEATS, JSON.stringify(speech))

  // --- Point 577: the speech is NOT on the "everything else" bus -------------
  // The reported bug (F6 `keineBaBAs.zip`, ambientVolume 0) was invisible to the
  // check above: the plan still reported a positive peak, and only the bus behind
  // it was zero. So this reads the live GAIN of the buses in the running engine.
  const speechBus = await page.evaluate((atom) => {
    const a = window.__ambience
    const b = window.__balance
    const ambientWas = b.ambientVolume
    const speechWas = b.communication.speechVolume
    a.start()
    // The player's own state: "everything else" silenced to hear the voices.
    b.ambientVolume = 0
    a.refresh()
    const before = { ...a.speechProbe() }
    a.speak(atom, 0)
    const muted = {
      probe: { ...a.speechProbe() },
      speech: a.busGain('speech'),
      ambient: a.busGain('ambient'),
    }
    // …and the speech's own slider, which must be the one thing that silences it.
    b.ambientVolume = ambientWas
    b.communication.speechVolume = 0
    a.refresh()
    const off = { speech: a.busGain('speech'), ambient: a.busGain('ambient') }
    b.communication.speechVolume = speechWas
    a.refresh()
    const restored = a.busGain('speech')
    return { before, muted, off, restored }
  }, ATOMS[0])
  check('the syllables still play with "everything else" at zero (point 577)',
    speechBus.muted.probe.syllables === speechBus.before.syllables + BEATS &&
      speechBus.muted.probe.lastPeak > 0 && speechBus.muted.speech > 0 && speechBus.muted.ambient === 0,
    JSON.stringify(speechBus))
  check('the speech slider is the only one that silences it, and the bed stays up',
    speechBus.off.speech === 0 && speechBus.off.ambient > 0 && speechBus.restored > 0,
    JSON.stringify(speechBus))
}

// --- TRAA toggle (design.md §2.7; CLAUDE.md §7.1 pt. 32) ----------------------
// TRAA is the default; toggling rebuilds the downstream post pipeline.
// Both modes share the single-sampled half-float scene MRT, including velocity.
// Assert the scene keeps rendering a non-black frame without new console
// errors on either backend lane.
if (section('traa-toggle')) {
  await ensureTravel()
  const errsBeforeTraa = errors.length
  await page.evaluate(() => window.__ui.getState().setTraaEnabled(true))
  await page.waitForTimeout(2500)
  const traaShot = await shot('69-traa-on', {
    general: 'the travel scene after the TRAA rebuild; brightness is measured only in the interface-free scene crop',
    scene: 'travel',
  })
  // A refused frame is its own red; the luma it would carry is skipped (point 1145).
  if (traaShot) {
    const traaMean = await settingsSceneLuma(traaShot)
    check('TRAA on: scene renders non-black', traaMean > SETTINGS_SCENE_LUMA_MIN, `scene crop mean ${traaMean.toFixed(1)} > ${SETTINGS_SCENE_LUMA_MIN}`)
  }
  check('TRAA on: no new console errors', errors.length === errsBeforeTraa,
    errors.slice(errsBeforeTraa).join(' | ').slice(0, 300))
  const traaOnPipelines = await page.evaluate(settingsPipelineState)
  await page.evaluate(startSettingsFrameTiming)
  await page.evaluate(() => window.__ui.getState().setTraaEnabled(false))
  await page.waitForTimeout(1500)
  const traaOffMean = await settingsSceneLuma(await capturePixels(page, 'TRAA off path mean luma'))
  const traaOffPipelines = await page.evaluate(settingsPipelineState)
  const traaTiming = await page.evaluate(stopSettingsFrameTiming)
  console.log(`TRAA pipeline evidence — ${JSON.stringify({ before: traaOnPipelines, after: traaOffPipelines })}`)
  console.log(`TRAA repeat-link pacing — max painted-frame gap ${(traaTiming.maxGapMs / 1000).toFixed(3)} s; ` +
    `${traaTiming.callbacks} callback completions in ${Math.round(traaTiming.elapsedMs)} ms; ` +
    `repeat links released ${traaOffPipelines.pipelines?.reused - traaOnPipelines.pipelines?.reused}`)
  // The runner keeps only the FAILING check line, so the evidence that names the
  // cause of a black frame is carried IN the detail below; the console lines
  // above serve only a reader of the full log.
  /** Which materials are waiting in the first-use queue — a black scene behind a
   *  backlog of SCENE materials is a relink, behind post materials a pacing cost. */
  const queuedByMaterial = (state) => {
    const counts = new Map()
    for (const program of state.diagnostics?.queued ?? []) {
      const name = program.material || '(unnamed)'
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const ranked = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6)
    return ranked.length ? ranked.map(([name, n]) => `${name}x${n}`).join(', ') : 'none'
  }
  const pipelineDelta = (before, after) => {
    const b = before.pipelines ?? {}, a = after.pipelines ?? {}
    return `programs started ${b.started ?? '?'}\u2192${a.started ?? '?'}, queued ${b.queued ?? '?'}\u2192${a.queued ?? '?'}, ` +
      `dropped ${b.dropped ?? '?'}\u2192${a.dropped ?? '?'}, composites ready ` +
      `${before.composites.filter((c) => c.ready).length}/${before.composites.length}\u2192` +
      `${after.composites.filter((c) => c.ready).length}/${after.composites.length}, ` +
      `renderer frame ${before.frame}\u2192${after.frame}`
  }
  check('TRAA off again: scene renders non-black', traaOffMean > SETTINGS_SCENE_LUMA_MIN,
    `scene crop mean ${traaOffMean.toFixed(1)} > ${SETTINGS_SCENE_LUMA_MIN}; ` +
    `${pipelineDelta(traaOnPipelines, traaOffPipelines)}; ` +
    `${traaTiming.callbacks} frame callbacks in ${Math.round(traaTiming.elapsedMs)} ms, ` +
    `max gap ${(traaTiming.maxGapMs / 1000).toFixed(3)} s; ` +
    `queued by material ${queuedByMaterial(traaOffPipelines)}`)
  check('TRAA off again: no new console errors', errors.length === errsBeforeTraa,
    errors.slice(errsBeforeTraa).join(' | ').slice(0, 300))

  // Repeated toggling must not leak the pipeline: every rebuild disposes the
  // downstream node chain (GTAO, bloom, TRAA history/RTT). The scene MRT stays
  // alive across toggles. The regression
  // was a GPU-memory leak per toggle that blacked out the device after a few
  // switches on real hardware. Gate on the renderer's live texture count — it
  // must RETURN to where it started across cycles, not grow per toggle.
  //
  // MEASURED AT A STEADY STATE (point 334). A rebuild frees the old post chain at
  // commit but the new one allocates its render targets only on the next RENDERED
  // frame — and a headless page that nothing forces to paint falls to zero rAF
  // ticks for seconds (measured: 36 frames per 600 ms while screenshots flow, 0-2
  // once they stop, and the WebGPU lane reaches 0 where the WebGL 2 lane never
  // quite does — the whole reason this gate failed on one backend only). Read in
  // that window the count sits in a DIP with the entire post chain missing (33
  // instead of 47 in the bird's-eye view: 12 render targets, 14 textures). Reading
  // the DIP as the baseline and the settled value at the end is exactly the "+14
  // leaked" the product was accused of. So force a frame and poll until the
  // reading stops moving, and keep a live-texture registry so a real leak can
  // NAME its survivors instead of being two bare numbers.
  const texCount = () => page.evaluate(() => window.__renderer.info.memory.textures)
  /** Force frames until the texture count repeats, i.e. the rebuilt pipeline has
   *  finished allocating. Reports whether it actually settled. */
  const settledReading = async (tries = 12) => {
    let prev = await texCount()
    for (let i = 0; i < tries; i++) {
      await forceFrame()
      await page.waitForTimeout(120)
      const cur = await texCount()
      if (cur === prev) return { count: cur, settled: true, polls: i + 1 }
      prev = cur
    }
    return { count: prev, settled: false, polls: tries }
  }
  // three's own bookkeeping (Info.createTexture/destroyTexture) carries the
  // texture object, so wrapping it yields a live registry — the only way to say
  // WHICH resources survived, since the counter alone cannot.
  await page.evaluate(() => {
    const info = window.__renderer.info
    const live = new Map()
    const origCreate = info.createTexture.bind(info)
    const origDestroy = info.destroyTexture.bind(info)
    info.createTexture = function (t) {
      const img = t.image ?? {}
      live.set(t, {
        cls: t.constructor?.name ?? 'Texture',
        w: img.width ?? t.width ?? 0,
        h: img.height ?? t.height ?? 0,
        depth: img.depth ?? 1,
        format: t.format,
        type: t.type,
        isRT: t.isRenderTargetTexture === true,
        isDepth: t.isDepthTexture === true,
        name: t.name || '',
      })
      return origCreate(t)
    }
    info.destroyTexture = function (t) {
      live.delete(t)
      return origDestroy(t)
    }
    window.__texRegistry = () => [...live.values()]
  })
  const liveTextures = () => page.evaluate(() => window.__texRegistry())
  const toggleTraa = async (on) => {
    await page.evaluate((v) => window.__ui.getState().setTraaEnabled(v), on)
    await page.waitForTimeout(600)
    await forceFrame() // let the rebuilt pipeline actually build its targets
  }
  await toggleTraa(true)
  await toggleTraa(false)
  const firstCycle = await settledReading()
  const liveBefore = await liveTextures()
  for (let i = 0; i < 5; i++) {
    await toggleTraa(true)
    await toggleTraa(false)
  }
  const afterStress = await settledReading()
  const liveAfter = await liveTextures()
  check('TRAA toggle stress: the texture count settles for measurement',
    firstCycle.settled && afterStress.settled,
    `baseline ${firstCycle.count} (reads ${firstCycle.polls}, tracked ${liveBefore.length}), ` +
    `end ${afterStress.count} (reads ${afterStress.polls}, tracked ${liveAfter.length})`)
  const leak = leakVerdict({
    before: firstCycle.count, after: afterStress.count, cycles: 5, tolerance: 2, liveBefore, liveAfter,
  })
  check('TRAA toggle stress: no render-target leak across rebuilds', leak.ok, leak.detail)
  const stressMean = await settingsSceneLuma(await capturePixels(page, 'TRAA toggle stress mean luma'))
  check('TRAA toggle stress: scene still renders non-black', stressMean > SETTINGS_SCENE_LUMA_MIN, `scene crop mean ${stressMean.toFixed(1)} > ${SETTINGS_SCENE_LUMA_MIN}`)
  check('TRAA toggle stress: no new console errors', errors.length === errsBeforeTraa,
    errors.slice(errsBeforeTraa).join(' | ').slice(0, 300))

  // Both scene-pass modes must be single-sampled: omitting samples inherits
  // renderer MSAA (4), which some adapters refuse for our half-float MRT.
  // TRAA also needs single-sampled depth for its history copy.
  await page.evaluate(() => window.__ui.getState().setTraaEnabled(true))
  await page.waitForTimeout(800)
  const traaSamples = await page.evaluate(() => window.__scenePass.renderTarget.samples)
  await page.evaluate(() => window.__ui.getState().setTraaEnabled(false))
  await page.waitForTimeout(800)
  const traaOffSamples = await page.evaluate(() => window.__scenePass.renderTarget.samples)
  check('Scene pass stays single-sampled with TRAA on and off',
    traaSamples === 0 && traaOffSamples === 0, `traa on ${traaSamples}, off ${traaOffSamples}`)
}

// --- Graphics quality levels (design.md §21, F9 / point 276 part B) ------------
// F9 cycles the `detailLevel` (medium → low → high → medium); every render lever
// reads DERIVED from that level's QUALITY_PRESET without clobbering the player's
// debug allow-flags. Assert the F9 cycle order and that the EFFECTIVE reads flip
// with the level, computed the same way the ui.ts selectors do (their maths is
// pure-tested in src/state/ui.test.ts). The FPS win is priced live by the main
// session on both backends.
if (section('graphics-levels')) {
  await ensureTravel()
  const errsBeforeLow = errors.length
  // Start from a known state: the default level, every allow-flag on.
  await page.evaluate(() => {
    const u = window.__ui.getState()
    u.setDetailLevel('medium')
    u.setSsaoEnabled(true)
    u.setTraaEnabled(true)
    u.setShadowsEnabled(true)
    u.setFireShadowsEnabled(true)
    u.setShadowMapHalf(false)
  })
  // Read the effective levers the SAME way ui.ts derives them (level preset AND
  // the allow-flag), so the live check matches the pure-tested selectors.
  const effective = () => page.evaluate(() => {
    const s = window.__ui.getState()
    const P = {
      low: { ssao: false, traa: false, bloom: false, shadows: true, shadowRes: 1024, fire: false },
      medium: { ssao: false, traa: true, bloom: true, shadows: true, shadowRes: 2048, fire: true },
      high: { ssao: true, traa: true, bloom: true, shadows: true, shadowRes: 4096, fire: true },
    }[s.detailLevel]
    return {
      level: s.detailLevel,
      ssao: P.ssao && s.ssaoEnabled,
      traa: P.traa && s.traaEnabled,
      bloom: P.bloom,
      shadows: P.shadows && s.shadowsEnabled,
      shadowRes: Math.max(256, Math.round(P.shadowRes / (s.shadowMapHalf ? 2 : 1))),
      fireShadows: P.fire && s.fireShadowsEnabled,
      // Allow-flags — must be UNTOUCHED by the level cycle.
      baseSsao: s.ssaoEnabled, baseTraa: s.traaEnabled, baseShadows: s.shadowsEnabled,
      baseFire: s.fireShadowsEnabled, baseHalf: s.shadowMapHalf,
    }
  })
  const cycleF9 = async () => {
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F9', bubbles: true })))
    await page.waitForTimeout(900)
    return effective()
  }
  const atMedium = await effective()
  check('graphics level defaults to medium: SSAO off, TRAA+Bloom on, 2048 shadows, campfire on',
    atMedium.level === 'medium' && atMedium.ssao === false && atMedium.traa && atMedium.bloom &&
    atMedium.shadows && atMedium.shadowRes === 2048 && atMedium.fireShadows === true,
    JSON.stringify(atMedium))
  // The black-frame reproducer (TRAA on/off cycles before the LOW preset, frame
  // 1105 below) runs inside this section, so a section-only run still
  // exercises it. Each mode must reach the
  // scene pass and render before the next toggle; batched store writes do not
  // exercise pipeline teardown/rebuild. The MRT is NOT the observable here --
  // the repair keeps velocity allocated in every mode, so waiting for it to
  // disappear would wait forever. Like the traa-toggle section, let the rebuild
  // commit and then force a frame that builds its targets — but awaited on the
  // application's clock rather than that section's fixed pause. End with the allow-flag restored so the F9 effective-lever and
  // flag-preservation checks retain their meaning.
  // The rebuild is awaited on the APPLICATION's clock: __postBuilds counts up
  // when the new pipeline is committed, so no wall-clock pause is needed. A
  // toggle that does not change the EFFECTIVE value rebuilds nothing and is
  // therefore not waited for.
  const setTraaAndDraw = async (on) => {
    const before = await page.evaluate(() => {
      const s = window.__ui.getState()
      return {
        builds: window.__postBuilds ?? 0,
        traa: s.detailLevel !== 'low' && s.traaEnabled,
      }
    })
    await page.evaluate((value) => window.__ui.getState().setTraaEnabled(value), on)
    if (before.traa !== on) {
      await page.waitForFunction((from) => (window.__postBuilds ?? 0) > from, before.builds, { timeout: 15000 })
    }
    await forceFrame()
  }
  for (const on of [true, false, true, false, true]) await setTraaAndDraw(on)
  // F9 #1: medium → low (every fill-rate lever forced DOWN).
  const atLow = await cycleF9()
  check('F9 → low: post off, shadows low-res, no campfire shadows',
    atLow.level === 'low' && atLow.ssao === false && atLow.traa === false && atLow.bloom === false &&
    atLow.shadowRes === 1024 && atLow.fireShadows === false, JSON.stringify(atLow))
  // The defect this section guards was a BLACK picture, so the LOW preset
  // leaves a frame behind rather than a number alone (CLAUDE.md §7.2).
  const lowShot = await shot('1105-graphics-level-low', {
    general: 'the travel scene at LOW after rendered TRAA on/off cycles; brightness is measured only in the interface-free scene crop',
    scene: 'travel',
  })
  // A refused frame is its own red; the luma it would carry is skipped (point 1145).
  if (lowShot) {
    const lowMean = await settingsSceneLuma(lowShot)
    check('F9 low: scene still renders non-black', lowMean > SETTINGS_SCENE_LUMA_MIN, `scene crop mean ${lowMean.toFixed(1)} > ${SETTINGS_SCENE_LUMA_MIN}`)
  }
  // F9 #2: low → high (wraps to the top; SSAO on, sharper shadows).
  const atHigh = await cycleF9()
  check('F9 → high (wraps from the bottom): SSAO on, 4096 shadows, campfire on',
    atHigh.level === 'high' && atHigh.ssao === true && atHigh.shadowRes === 4096 &&
    atHigh.fireShadows === true, JSON.stringify(atHigh))
  // F9 #3: high → medium (back to the default).
  const atMediumAgain = await cycleF9()
  check('F9 → medium: a full cycle returns to the default in three presses',
    atMediumAgain.level === 'medium' && atMediumAgain.shadowRes === 2048, JSON.stringify(atMediumAgain))
  check('graphics levels: the debug allow-flags stay untouched across the cycle (read derived)',
    atHigh.baseSsao && atHigh.baseTraa && atHigh.baseShadows && atHigh.baseFire && atHigh.baseHalf === false,
    JSON.stringify(atHigh))
  check('Graphics levels: no new console errors across the F9 cycle', errors.length === errsBeforeLow,
    errors.slice(errsBeforeLow).join(' | ').slice(0, 300))
}

// --- Point 325: a wheel over the debug panel never moves the zoom -------------
// The bird's-eye zoom listens on `window`, so a wheel over the long debug menu
// used to scroll the panel AND zoom the view underneath it (the panel's own
// scroll is not measured here). The counter-check matters as much: the same
// wheel over the canvas must still zoom, so the gate costs the scene nothing.
// The check moves the camera and briefly opens the debug menu, so it puts the
// zoom back at its end and no later section inherits that state.
if (section('debug-wheel-zoom')) {
  await ensureTravel()
  await page.waitForFunction(() => window.__travelWheelReady === true, null, { timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(300)
  const zoomBefore = await page.evaluate(() => window.__ui.getState().travelZoom)
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F1' })))
  await page.waitForFunction(() => !!document.querySelector('.debug-menu'), null, { timeout: 10000 }).catch(() => {})
  const wheelOverPanel = await page.evaluate(() => {
    const before = window.__ui.getState().travelZoom
    const panel = document.querySelector('.debug-menu')
    // Dispatch on a NESTED child, the realistic case: the pointer sits over a
    // label or a field deep inside the panel, not on its outer box.
    const inner = panel?.querySelector('label span, span, label') ?? panel
    inner?.dispatchEvent(new WheelEvent('wheel', { deltaY: -600, bubbles: true }))
    return { before, after: window.__ui.getState().travelZoom, found: !!panel }
  })
  check(
    'wheel over the debug panel leaves the bird\'s-eye zoom untouched',
    wheelOverPanel.found && wheelOverPanel.after === wheelOverPanel.before,
    `${wheelOverPanel.before} → ${wheelOverPanel.after}`,
  )
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F1' })))
  await page.waitForTimeout(300)
  // The control. Retried like the enrichments zoom check: a freshly revealed
  // terrain chunk can briefly Suspend the travel subtree, dropping its window
  // wheel listener until React remounts it.
  let canvasWheel = { before: 0, after: 0 }
  for (let i = 0; i < 10; i++) {
    const ready = await page.evaluate(() => window.__travelWheelReady === true && window.__game.getState().mode === 'travel')
    if (ready) {
      canvasWheel = await page.evaluate(() => {
        const before = window.__ui.getState().travelZoom
        document.querySelector('canvas')?.dispatchEvent(new WheelEvent('wheel', { deltaY: -600, bubbles: true }))
        return { before, after: window.__ui.getState().travelZoom }
      })
      if (canvasWheel.after !== canvasWheel.before) break
    }
    await page.waitForTimeout(250)
  }
  check(
    'the same wheel over the canvas still zooms (the gate costs the scene nothing)',
    canvasWheel.after !== canvasWheel.before,
    `${canvasWheel.before} → ${canvasWheel.after}`,
  )
  await page.evaluate((z) => window.__ui.getState().setTravelZoom(z), zoomBefore)
}

// --- Keyboard capture (work-order 601, design.md §17.8) ----------------------
// Holding the label modifier while walking IS Ctrl+W, and no keydown handler
// reaches that chord — only the Keyboard Lock API does, and only in fullscreen.
// WHAT NEEDS A BROWSER here is the wiring alone: that the shipped bundle
// installs the document listeners and asks for the lock exactly at the
// fullscreen + pointer transition. The decision itself is pinned without a
// browser in src/systems/keyboardGuard.test.ts. The API is STUBBED rather than
// driven for real: headless grants neither fullscreen nor pointer lock
// dependably, and a check that quietly skips proves nothing.
if (section('keyboard-lock')) {
  await ensureTravel()
  await page.evaluate(() => {
    window.__lockCalls = []
    Object.defineProperty(navigator, 'keyboard', {
      configurable: true,
      value: {
        lock: (codes) => {
          window.__lockCalls.push({ kind: 'lock', codes: [...(codes ?? [])] })
          return Promise.resolve()
        },
        unlock: () => window.__lockCalls.push({ kind: 'unlock' }),
      },
    })
  })
  // Drive the two document conditions the guard reads, then fire the event it
  // listens for — the same path the real transitions take.
  const drive = (state) =>
    page.evaluate((s) => {
      const el = document.body
      const fake = (name, value) => Object.defineProperty(document, name, { configurable: true, get: () => value })
      fake('fullscreenElement', s.fullscreen ? el : null)
      fake('pointerLockElement', s.pointerLocked ? el : null)
      fake('hidden', s.hidden === true)
      // The guard also reads a FILLED viewport as fullscreen (F11 sets no
      // fullscreenElement), so the not-fullscreen case must really not fill it.
      Object.defineProperty(window.screen, 'height', {
        configurable: true,
        get: () => window.innerHeight + (s.fullscreen ? 0 : 400),
      })
      if (s.event === 'resize') window.dispatchEvent(new Event('resize'))
      else document.dispatchEvent(new Event(s.event))
      return window.__lockCalls
    }, state)

  const pointerOnly = await drive({ fullscreen: false, pointerLocked: true, event: 'pointerlockchange' })
  check('the pointer alone does not lock the keyboard (the API needs fullscreen)', pointerOnly.length === 0,
    `${pointerOnly.length} calls`)

  const locked = await drive({ fullscreen: true, pointerLocked: true, event: 'fullscreenchange' })
  const lockCall = locked.find((c) => c.kind === 'lock')
  check('fullscreen + pointer lock requests the keyboard lock for the game keys',
    lockCall != null && lockCall.codes.includes('KeyW') && lockCall.codes.includes('KeyT'),
    lockCall ? `${lockCall.codes.length} codes` : 'no lock requested')
  check('Escape stays the browser\'s, so leaving fullscreen is one press',
    lockCall != null && !lockCall.codes.includes('Escape'))

  const released = await drive({ fullscreen: true, pointerLocked: false, event: 'pointerlockchange' })
  check('losing the pointer lock releases the keyboard', released.at(-1)?.kind === 'unlock',
    released.map((c) => c.kind).join(','))

  await drive({ fullscreen: true, pointerLocked: true, event: 'pointerlockchange' })
  const hidden = await drive({ fullscreen: true, pointerLocked: true, hidden: true, event: 'visibilitychange' })
  check('a hidden tab gives the keyboard back', hidden.at(-1)?.kind === 'unlock',
    hidden.map((c) => c.kind).join(','))

  // F11 AFTER the pointer lock: it fires neither fullscreenchange nor
  // pointerlockchange — the viewport just grows. Only the resize listener sees
  // it, in the state the settings call safe; the reproducer drives that grown
  // browser-fullscreen state as `fullscreen: true`.
  await drive({ fullscreen: false, pointerLocked: true, event: 'pointerlockchange' })
  const beforeF11 = await drive({ fullscreen: false, pointerLocked: true, event: 'resize' })
  const f11 = await drive({ fullscreen: true, pointerLocked: true, event: 'resize' })
  check('F11 while already pointer-locked still reaches the lock (resize is its only event)',
    f11.length === beforeF11.length + 1 && f11.at(-1)?.kind === 'lock',
    f11.map((c) => c.kind).join(','))

  // Hand the page back its own document and keyboard: nothing downstream may
  // measure a stubbed state.
  await page.evaluate(() => {
    for (const name of ['fullscreenElement', 'pointerLockElement', 'hidden']) delete document[name]
    delete window.screen.height
    delete navigator.keyboard
    delete window.__lockCalls
  })
}

// --- DEV render-resource leak invariant (point 295) --------------------------
// The TRAA block above gates ONE transition kind at ONE moment. The invariant
// (src/render/renderLeak.ts) watches every transition of every session, so what
// is checked here is the invariant itself: that a normal run of scene switches,
// detail-level changes and effect toggles leaves it silent, and that a REAL
// leak — render targets allocated and never disposed — makes it scream.
// Everything here needs the watch's dev hook, and one build reaches this suite
// without it: the baseline classifier runs THIS script against an OLDER tree's
// server. That must cost one honest failed check, not an exception that aborts
// the suite seven checks early and makes the comparison unreadable.
if (section('render-leak-watch')) {
  await ensureTravel()
  if ((await page.evaluate(() => window.__renderLeak != null)) === false) {
    check('the render-resource leak watch is armed', false, 'window.__renderLeak missing (older build?)')
  } else {
    const errsBeforeLeak = errors.length
    const leakState = () => page.evaluate(() => window.__renderLeak?.state() ?? null)
    check('the render-resource leak watch is armed', (await leakState()) !== null)
    // Frames, not wall clock: the watch advances one step per RENDERED frame and
    // a headless page paints only when something forces it to (see settledReading
    // above), so each round of this loop forces exactly the tick it waits for.
    // The cap copies the watch's OWN give-up point (SETTLE_POLICY.maxFrames, 600
    // in src/render/renderLeak.ts), not a guessed number: below it a slow cold-compile round could be cut off and the
    // reading dropped, which would show up as a rotating flake rather than as the
    // finding it is. The normal case leaves after ~32 frames.
    const settleWatch = async (tries = 600) => {
      for (let i = 0; i < tries; i++) {
        await forceFrame()
        const s = await leakState()
        if (s && !s.watching) return s
      }
      return leakState()
    }
    // The store subscription runs inside the evaluate, so the watch has already
    // started when it returns — there is nothing to wait for before pumping.
    const transition = async (fn, arg) => {
      await page.evaluate(fn, arg)
      return settleWatch()
    }
    // Every transition kind the point names, walked THREE times: the first two
    // settled readings of a signature form its baseline (a settlement is still
    // building when the first one lands), so only a third pass is JUDGED.
    for (let round = 0; round < 3; round++) {
      await transition(() => window.__game.getState().enterPlace('cairo'))
      await transition(() => window.__game.getState().leavePlace())
      await transition((l) => window.__ui.getState().setDetailLevel(l), 'low')
      await transition((l) => window.__ui.getState().setDetailLevel(l), 'medium')
      await transition((v) => window.__ui.getState().setTraaEnabled(v), false)
      await transition((v) => window.__ui.getState().setTraaEnabled(v), true)
    }
    const walked = await leakState()
    const judged = walked.history.filter((h) => h.outcome === 'ok' || h.outcome === 'leak')
    const kinds = new Set(walked.history.map((h) => h.signature.split('|')[0]))
    check('the leak watch judged repeat visits to travel AND to the settlement',
      judged.length >= 4 && kinds.has('travel') && kinds.has('place:cairo'),
      `${judged.length} judged readings over ${walked.history.length} transitions, states: ${[...kinds].join(', ')}`)
    check('a normal session of switches, detail levels and toggles trips nothing',
      walked.violations.length === 0,
      walked.violations.map((v) => v.detail).join(' | ').slice(0, 300) || 'no violations')

    // The other half: a REAL leak must be caught. forceLeak() allocates render
    // targets and initialises them (which is what three counts) without ever
    // disposing them — exactly the shape of the point-276 pipeline-rebuild leak.
    // Both counts in ONE evaluation (point 642): a frame between two round trips may
    // dispose an unrelated target and shift the baseline.
    const { rtBefore, rtAfter } = await page.evaluate(() => {
      const rtBefore = window.__renderer.info.memory.renderTargets
      return { rtBefore, rtAfter: window.__renderLeak.forceLeak(6) }
    })
    check('the forced leak really raises the render-target count', rtAfter >= rtBefore + 6,
      `${rtBefore} -> ${rtAfter}`)
    await transition((v) => window.__ui.getState().setTraaEnabled(v), false)
    const leaked = await transition((v) => window.__ui.getState().setTraaEnabled(v), true)
    const asserted = await page.evaluate(() =>
      (window.__assertLog ?? []).filter((a) => a.code === 'render-resource-leak').length)
    check('a forced render-target leak trips the invariant', leaked.violations.length > 0,
      leaked.violations.map((v) => v.detail).join(' | ').slice(0, 300) || 'NOT DETECTED')
    check('the leak reports through the dev-assert channel (console.error + probe log)',
      asserted > 0 && errors.slice(errsBeforeLeak).some((e) => e.includes('[ASSERT] render-resource-leak')),
      `${asserted} assert-log entries`)

    // Give the renderer back what the probe took, and re-baseline, so nothing
    // downstream measures a deliberately poisoned state.
    const released = await page.evaluate(() => window.__renderLeak.releaseForced())
    await settleWatch()
    const rtRestored = await page.evaluate(() => window.__renderer.info.memory.renderTargets)
    check('releasing the forced leak gives the render targets back',
      released === 6 && rtRestored <= rtBefore + walked.bounds.renderTargets,
      `${released} targets freed, ${rtAfter} -> ${rtRestored} (started at ${rtBefore})`)
    // The deliberate assert above is the PASS condition of this block, so it must
    // not fail the suite's console-error gate. Only the render-leak asserts are
    // dropped — every other console error still counts, here and everywhere else.
    for (let i = errors.length - 1; i >= errsBeforeLeak; i--) {
      if (errors[i].includes('[ASSERT] render-resource-leak')) errors.splice(i, 1)
    }
    check('the leak block produced no OTHER console errors', errors.length === errsBeforeLeak,
      errors.slice(errsBeforeLeak).join(' | ').slice(0, 300))
  }
}

// --- The river current reads at a glance (work-order 1280) --------------------
// At the Bambara bank on the Niger: two frames a few hundred ms of the game's
// own drift apart, and the water's TEXTURE and its FLOTSAM must both have moved
// DOWNSTREAM by a measurable amount — the texture by the screen shift that best
// re-aligns the two frames, the flotsam by the positions the scene drew. Then
// the 60-220 m band of the same river on medium and high, one frame each for
// the picture judgement of the fine octave's fade (no fade line; temporal
// shimmer is NOT measured), and the frame cost of the low tier's flotsam,
// measured on and off at the same stand against an allowed overhead.
if (section('river-current')) {
  await page.evaluate(() => {
    window.__ui.getState().setDetailLevel('medium')
    window.__game.getState().enterPlace('bambara-village')
  })
  await page.waitForFunction(
    () => window.__game.getState().placeId === 'bambara-village' && window.__placeRiver && window.__placePlayer && window.__placeCamera,
    null,
    { timeout: 60000 },
  )
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await waitForSceneBuilt(page)
  // A level change builds the water's material for its octave count anew, and
  // an object whose pipeline is still compiling is SKIPPED by the renderer — so
  // a frame taken then shows the shore where the water should be (seen on the
  // WebGL 2 lane at high). Wait for the compile queue to drain first.
  const pipelinesIdle = () => page.waitForFunction(() => {
    const s = window.__shaderPipelines?.()
    return !s || (s.pending === 0 && s.queued === 0)
  }, null, { timeout: 120000 })
  await pipelinesIdle()
  const river = await page.evaluate(() => window.__placeRiver())
  check('Bambara draws its river with mixed flotsam at medium (48 items)',
    river.riverId === 'niger' && river.flecks.length === 48 && new Set(river.flecks.map((f) => f.kind)).size === 4,
    `${river.riverId}, ${river.flecks.length} items, kinds ${[...new Set(river.flecks.map((f) => f.kind))].join('/')}`)

  // Stand where a player stands: at the top of the bank, in the middle of the
  // drift band, looking straight out over the water (the polish stand line).
  const standAt = (yawTurn, pitch) => page.evaluate(([r, turn, pitch]) => {
    const p = window.__placePlayer
    const along = r.bank.x * r.downstream.x + r.bank.z * r.downstream.z
    p.x = r.bank.x - r.downstream.x * along - r.normal.x * 1.4
    p.z = r.bank.z - r.downstream.z * along - r.normal.z * 1.4
    // turn > 0 swings the view from straight out toward downstream.
    const dx = r.normal.x * Math.cos(turn) + r.downstream.x * Math.sin(turn)
    const dz = r.normal.z * Math.cos(turn) + r.downstream.z * Math.sin(turn)
    p.yaw = Math.atan2(-dx, -dz)
    p.pitch = pitch
  }, [river, yawTurn, pitch])
  /** NDC of a world point through the live place camera (null behind it). */
  const ndcOf = (pts) => page.evaluate((pts) => {
    const cam = window.__placeCamera
    cam.updateMatrixWorld()
    const apply = (e, v) => [0, 1, 2, 3].map((i) => e[i] * v[0] + e[i + 4] * v[1] + e[i + 8] * v[2] + e[i + 12] * v[3])
    return pts.map(([x, y, z]) => {
      const clip = apply(cam.projectionMatrix.elements, apply(cam.matrixWorldInverse.elements, [x, y, z, 1]))
      return clip[3] > 0 ? { x: clip[0] / clip[3], y: clip[1] / clip[3] } : null
    })
  }, pts)
  const W = SETTINGS_VIEWPORT.width
  const H = SETTINGS_VIEWPORT.height
  const toPx = (n) => ({ x: ((n.x + 1) / 2) * W, y: ((1 - n.y) / 2) * H })
  const WATER_Y = -0.25
  await standAt(0, -0.16)
  await lookSettled()

  // The frame's subject is the flotsam item nearest the picture's middle.
  const pickSubject = async () => {
    const r = await page.evaluate(() => window.__placeRiver())
    const ndc = await ndcOf(r.flecks.map((f) => [f.x, f.y + 0.1, f.z]))
    let best = null
    let bestScore = Infinity
    r.flecks.forEach((f, i) => {
      const n = ndc[i]
      if (!n || Math.abs(n.x) > 0.8 || Math.abs(n.y) > 0.8) return
      const score = Math.hypot(n.x, n.y)
      if (score < bestScore) { bestScore = score; best = f }
    })
    return best
  }
  const readDrift = () => page.evaluate(() => {
    const r = window.__placeRiver()
    const c = window.__placeCanoe?.()
    return { drift: r.drift, flecksDrift: r.flecksDrift, speed: r.driftSpeed, flecks: r.flecks, canoe: c ? { x: c.x, z: c.z, yaw: c.yaw, length: c.hullLength, beam: c.hullBeam } : null }
  })
  const aimA = await pickSubject()
  const subjectA = aimA ? { x: aimA.x, y: aimA.y + 0.1, z: aimA.z } : { x: river.bank.x, y: 0.4, z: river.bank.z }
  // Each frame's drift is bracketed tightly: read just before the capture (after
  // the readiness wait) and just after it.
  const pairShot = async (name, label, sceneReady) => {
    let pre = null
    const buf = await captureFrame(page, OUT, name, { local: subjectA, label, ...(sceneReady === false ? { sceneReady } : {}) },
      { beforeCapture: async () => { pre = await readDrift() } })
    const post = await readDrift()
    return { buf, pre, post, at: pre ? (pre.drift + post.drift) / 2 : post.drift }
  }
  const A = await pairShot('1280-river-current-a', 'the Niger at the Bambara bank, frame A of the drift pair')
  // A few hundred ms of the game's OWN drift, waited for on its clock.
  const GAP_M = 0.2
  await page.waitForFunction((d) => window.__placeRiver().drift >= d, A.post.drift + GAP_M, { timeout: 30000 })
  // The scene settled for frame A and the camera has not moved; waiting again
  // would stretch the pair far past a few hundred ms.
  const B = await pairShot('1280-river-current-b', 'the same stand a few hundred ms of drift later, frame B', false)
  const frameA = A.buf
  // The drift is advanced before the flotsam is placed in the same frame, so
  // between frames the instances stand at exactly the phase the shader reads.
  check('the flotsam is placed at the same drift phase the water reports (no frame lag)',
    [A.post, B.post].every((r) => r.flecksDrift === r.drift),
    `A ${A.post.flecksDrift?.toFixed(4)} vs ${A.post.drift.toFixed(4)}, B ${B.post.flecksDrift?.toFixed(4)} vs ${B.post.drift.toFixed(4)}`)
  const frameB = B.buf
  const beforeA = A.post
  const afterB = B.pre ?? B.post
  const dDrift = B.at - A.at
  console.log(`river drift pair — speed ${beforeA.speed.toFixed(2)} m/s, drift advanced ~${dDrift.toFixed(2)} m between the frames ` +
    `(capture brackets A ${(A.post.drift - (A.pre?.drift ?? A.post.drift)).toFixed(2)} m, B ${(B.post.drift - (B.pre?.drift ?? B.post.drift)).toFixed(2)} m)`)

  // FLOTSAM: the drawn positions, A against B.
  let forward = 0
  let backward = 0
  let moved = 0
  let sum = 0
  const fa = beforeA.flecks
  const fb = afterB.flecks
  for (let i = 0; i < Math.min(fa.length, fb.length); i++) {
    const along = (fb[i].x - fa[i].x) * river.downstream.x + (fb[i].z - fa[i].z) * river.downstream.z
    if (along < -5) continue // re-entered upstream: a wrap, not a backward current
    moved++
    sum += along
    if (along > 1e-3) forward++
    else backward++
  }
  const meanMove = moved ? sum / moved : 0
  const expectMove = afterB.drift - beforeA.drift
  check('the flotsam rides DOWNSTREAM between the two frames, by the drift advanced',
    moved >= 20 && backward === 0 && Math.abs(meanMove - expectMove) < 0.15 && meanMove > GAP_M * 0.9,
    `${forward} of ${moved} items moved downstream (mean ${meanMove.toFixed(2)} m, drift ${expectMove.toFixed(2)} m), ${backward} not`)
  const inFrame = await ndcOf(fa.map((f) => [f.x, f.y + 0.05, f.z]))
  const visibleKinds = new Set(fa.filter((f, i) => inFrame[i] && Math.abs(inFrame[i].x) < 1 && Math.abs(inFrame[i].y) < 1).map((f) => f.kind))
  check('the picture holds a MIXED drift — foam and debris both in frame',
    visibleKinds.has('foam') && visibleKinds.size >= 2, [...visibleKinds].join('/'))

  // TEXTURE: the horizontal shift that best re-aligns a band of open water.
  // Looking straight out, downstream runs across the picture, so the drift is a
  // sideways screen shift whose sign and size the projection predicts.
  if (frameA && frameB) {
    // A water point `out` metres past the waterline, on the stand's own line
    // (along 0), carried `d` metres downstream.
    const waterAt = (out, d) => [
      river.normal.x * (river.distance + out) + river.downstream.x * d,
      WATER_Y,
      river.normal.z * (river.distance + out) + river.downstream.z * d,
    ]
    const bands = []
    for (const out of [3, 7, 12]) {
      const [n0, n1] = await ndcOf([waterAt(out, 0), waterAt(out, dDrift)])
      if (!n0 || !n1 || Math.abs(n0.y) > 0.95) continue
      bands.push({ out, y: toPx(n0).y, expect: toPx(n1).x - toPx(n0).x })
    }
    // The fishing canoe works this stretch and can lie across a band, idling in
    // a call phase while the water flows past it: its hull would anchor the
    // alignment at zero. Its screen box — the hull's length and beam along its
    // yaw, widened by the paddle's reach, up to the paddlers' heads — at both
    // frames is left out of the comparison.
    const canoeBoxes = []
    for (const c of [A.pre?.canoe, A.post.canoe, B.pre?.canoe, B.post.canoe]) {
      if (!c) continue
      const hl = c.length / 2 + 0.3
      const hb = c.beam / 2 + 0.8
      const cos = Math.cos(c.yaw)
      const sin = Math.sin(c.yaw)
      const corners = []
      for (const lx of [-hb, hb]) for (const lz of [-hl, hl]) for (const y of [-0.4, 1.6]) {
        corners.push([c.x + lx * cos + lz * sin, y, c.z - lx * sin + lz * cos])
      }
      const ndc = await ndcOf(corners)
      if (ndc.some((n) => !n)) continue
      const px = ndc.map(toPx)
      canoeBoxes.push({
        x0: Math.min(...px.map((q) => q.x)), x1: Math.max(...px.map((q) => q.x)),
        y0: Math.min(...px.map((q) => q.y)), y1: Math.max(...px.map((q) => q.y)),
      })
    }
    const onCanoe = (x, y) => canoeBoxes.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)
    const grey = async (buf) => sharp(buf).greyscale().raw().toBuffer({ resolveWithObject: true })
    const ga = await grey(frameA)
    const gb = await grey(frameB)
    const results = []
    for (const b of bands) {
      const y0 = Math.max(0, Math.round(b.y - 18))
      const y1 = Math.min(ga.info.height - 1, Math.round(b.y + 18))
      const x0 = Math.round(W * 0.2)
      const x1 = Math.round(W * 0.8)
      const S = Math.max(12, Math.ceil(Math.abs(b.expect) * 2.5))
      const cost = (s) => {
        let acc = 0
        let n = 0
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x < x1; x++) {
            const xb = x + s
            if (xb < 0 || xb >= ga.info.width || onCanoe(x, y) || onCanoe(xb, y)) continue
            acc += Math.abs(ga.data[y * ga.info.width + x] - gb.data[y * gb.info.width + xb])
            n++
          }
        }
        return n ? acc / n : Infinity
      }
      let best = 0
      let bestCost = Infinity
      for (let s = -S; s <= S; s++) {
        const c = cost(s)
        if (c < bestCost) { bestCost = c; best = s }
      }
      results.push({ out: b.out, rowY: Math.round(b.y), expect: b.expect, found: best, still: cost(0), aligned: bestCost })
    }
    const good = results.filter((r) =>
      Math.sign(r.found) === Math.sign(r.expect) && Math.abs(r.found) >= 3 &&
      Math.abs(r.found) >= Math.abs(r.expect) * 0.4 && Math.abs(r.found) <= Math.abs(r.expect) * 2.5 &&
      r.aligned < r.still * 0.9)
    check('the water TEXTURE moves downstream between the frames by about the drift',
      results.length >= 2 && good.length >= 2,
      results.map((r) => `${r.out.toFixed(0)}m out: shift ${r.found}px (expected ${r.expect.toFixed(1)}), diff ${r.still.toFixed(1)}→${r.aligned.toFixed(1)}`).join('; '))
  }

  // The 60-220 m band, on medium and on high: looking out and downstream at a
  // level eye, so the far river fills the lower picture. The subject is the
  // water ~120 m along the view ray.
  const bandShot = async (level) => {
    await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), level)
    await page.waitForFunction((n) => window.__placeRiver && window.__placeRiver().flecks.length === n, level === 'high' ? 90 : 48, { timeout: 30000 })
    await pipelinesIdle()
    await standAt(0.6, -0.04)
    await lookSettled()
    const subject = await page.evaluate(() => {
      const p = window.__placePlayer
      const d = 120
      return { x: p.x - Math.sin(p.yaw) * d, y: -0.25, z: p.z - Math.cos(p.yaw) * d }
    })
    return shot(`1280-river-band-${level}`, {
      local: subject,
      label: `the far river 60-220 m out at ${level}: the fine grain fades without a fade line`,
    })
  }
  await bandShot('medium')
  await bandShot('high')

  // The low tier's flotsam: its frame cost measured on and off, interleaved.
  await page.evaluate(() => window.__ui.getState().setDetailLevel('low'))
  await page.waitForFunction(() => window.__placeRiver && window.__placeRiver().flecks.length === 12, null, { timeout: 30000 })
  await pipelinesIdle()
  await standAt(0, -0.16)
  await lookSettled()
  const timeFrames = (n) => page.evaluate((n) => new Promise((resolve) => {
    const ts = []
    const give = setTimeout(() => resolve(null), 30000)
    const step = () => {
      ts.push(performance.now())
      if (ts.length > n) {
        clearTimeout(give)
        const d = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b)
        resolve({ median: d[Math.floor(d.length / 2)], p95: d[Math.floor(d.length * 0.95)] })
      } else requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }), n)
  const setFlotsam = (on) => page.evaluate((on) => {
    window.__placeScene.traverse((o) => {
      if (/^place-river-(foam|leaf|grass|twig)$/.test(o.name)) o.visible = on
    })
  }, on)
  const runs = { on: [], off: [] }
  // One untimed window first: the level switch's new pipelines compile there.
  await timeFrames(60)
  for (const on of [false, true, false, true, false, true, false, true]) {
    await setFlotsam(on)
    const t = await timeFrames(90)
    if (t) runs[on ? 'on' : 'off'].push(t)
  }
  await setFlotsam(true)
  const avg = (xs, k) => xs.reduce((a, x) => a + x[k], 0) / Math.max(1, xs.length)
  const cost = {
    onMedian: avg(runs.on, 'median'), offMedian: avg(runs.off, 'median'),
    onP95: avg(runs.on, 'p95'), offP95: avg(runs.off, 'p95'),
  }
  console.log(`low-tier flotsam frame cost (12 items) — median frame ${cost.offMedian.toFixed(2)} → ${cost.onMedian.toFixed(2)} ms, ` +
    `p95 ${cost.offP95.toFixed(2)} → ${cost.onP95.toFixed(2)} ms (off → on, ${runs.on.length}+${runs.off.length} windows of 90 frames) — ` +
    `per window on ${runs.on.map((r) => r.median.toFixed(1)).join('/')}, off ${runs.off.map((r) => r.median.toFixed(1)).join('/')}`)
  check('the low tier\'s flotsam was measured on and off', runs.on.length === 4 && runs.off.length === 4,
    `${runs.on.length}+${runs.off.length} timed windows`)
  // Acceptance: the median of the window medians may rise by at most this much
  // with the 12 low-tier items shown (calibratable; a suite threshold, not game
  // config). The rAF clock is vsync-capped at 60 fps, so an overhead inside the
  // frame budget's headroom reads as 0 — the check fails only on a CLEAR
  // overhead, one that pushes frames past the cap; it proves no more than that.
  const FLOTSAM_LOW_ALLOWED_MS = 2.0
  const mid = (xs) => {
    const m = xs.map((x) => x.median).sort((a, b) => a - b)
    return m.length ? (m[Math.floor((m.length - 1) / 2)] + m[Math.ceil((m.length - 1) / 2)]) / 2 : NaN
  }
  const overhead = mid(runs.on) - mid(runs.off)
  check('the low tier\'s flotsam adds no clear frame-time overhead',
    Number.isFinite(overhead) && overhead <= FLOTSAM_LOW_ALLOWED_MS,
    `median of window medians ${mid(runs.off).toFixed(2)} → ${mid(runs.on).toFixed(2)} ms (+${overhead.toFixed(2)}, allowed ${FLOTSAM_LOW_ALLOWED_MS} ms; vsync-capped)`)
  await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
}

// --- The village sound bed (point 357, design.md §19.10/§20) -----------------
// In a REAL village (Bambara, the scene the river-current block above leaves
// standing): the goats and the fire's crackle are audible in the GRAPH's gain
// values (the live node after its fade, not only the target); the fire pit's own
// distance report makes the crackle louder near its ring than part-way out,
// audible at both; the mortar thuds the animated pestle dispatches fall on its
// strikes and schedule a positive level; and the master ambience
// volume at zero silences all three. Last in the file, so it disturbs no block.
if (section('village-bed')) {
  const VILLAGE_FIRE = [-3.5, 2.5] // src/scenes/place/layout.ts VILLAGE_FIRE
  if (await page.evaluate(() => window.__game.getState().placeId !== 'bambara-village')) {
    await page.evaluate(() => window.__game.getState().enterPlace('bambara-village'))
  }
  await page.waitForFunction(
    () => window.__game.getState().placeId === 'bambara-village' && window.__placePlayer,
    null,
    { timeout: 60000 },
  )
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await waitForSceneBuilt(page)
  const errsBeforeBed = errors.length
  const standFromFire = (metres, bearing = 0) => page.evaluate(([fire, m, a]) => {
    const p = window.__placePlayer
    p.x = fire[0] + Math.cos(a) * m
    p.z = fire[1] + Math.sin(a) * m
  }, [VILLAGE_FIRE, metres, bearing])
  // Waits on CONDITIONS, never a fixed delay (scripts/verify/fixedWaits.mjs):
  // the fire pit reports its distance every frame, so a placement is first
  // seen there; a refused spot is undone by the stuck-escape a few frames
  // later, so the stand is judged only after the audio clock has run on.
  const settleStand = async (metres) => {
    await page
      .waitForFunction((m) => Math.abs(window.__ambience.fireDistance() - m) < 0.5, metres, { timeout: 5000, polling: 'raf' })
      .catch(() => {})
    const t0 = await page.evaluate(() => window.__ambience.context()?.currentTime ?? 0)
    await page
      .waitForFunction((t) => (window.__ambience.context()?.currentTime ?? 0) > t + 0.4, t0, { timeout: 5000, polling: 'raf' })
      .catch(() => {})
  }
  // The ring is crowded (cooks, stools, stations): a spot inside a collider is
  // undone by the stuck-escape back to the entry. Try bearings until the fire
  // pit's own report says the traveller stayed beside it.
  const standNearFire = async (metres) => {
    for (let k = 0; k < 12; k++) {
      await standFromFire(metres, (k * Math.PI) / 6)
      await settleStand(metres)
      if (await page.evaluate((m) => Math.abs(window.__ambience.fireDistance() - m) < 0.5, metres)) return true
    }
    return false
  }
  const standBesideFire = () => standNearFire(2.2)
  // The engine's crossfade has run out when every bed layer's live gain sits on
  // its target: a condition, so a slow lane is waited for and a fast one is not.
  const settleBed = () => page
    .waitForFunction(() => ['goats', 'fire'].every((n) => Math.abs(window.__ambience.layerGain(n) - window.__ambience.layerTarget(n)) < 1e-4),
      null, { timeout: 12000, polling: 100 })
    .then(() => true)
    .catch(() => false)
  // The mortar is heard ONLY through the animated pestle (no direct call): stand
  // beside the mortar the scene placed, then watch frame by frame what the
  // pestle dispatches. Every dispatched thud must coincide with a pestle impact
  // in the same frame (the impact counter moves with it, and never without
  // it), and land at the start of a stroke — some pounding woman's time since
  // her impact within one slow frame.
  const standNearMortar = async () => {
    for (let k = 0; k < 12; k++) {
      await page.evaluate((a) => {
        const m = window.__placePounding?.().mortar
        if (!m) return
        const p = window.__placePlayer
        p.x = m.x + Math.cos(a) * 1.6
        p.z = m.z + Math.sin(a) * 1.6
      }, (k * Math.PI) / 6)
      const t0 = await page.evaluate(() => window.__ambience.context()?.currentTime ?? 0)
      await page
        .waitForFunction((t) => (window.__ambience.context()?.currentTime ?? 0) > t + 0.4, t0, { timeout: 5000, polling: 'raf' })
        .catch(() => {})
      const near = await page.evaluate(() => {
        const m = window.__placePounding?.().mortar
        const p = window.__placePlayer
        return !!m && Math.hypot(p.x - m.x, p.z - m.z) < 2.4
      })
      if (near) return true
    }
    return false
  }
  const watchPestle = (want) => page.evaluate(async (n) => {
    const a = window.__ambience
    const stroke = window.__balance.villageLife.mortar.strokeSeconds
    const impactsOf = (pd) => pd.women.reduce((sum, w) => sum + w.impacts, 0)
    if (!window.__placePounding?.()) return { mounted: false }
    const budgetMs = 45000 // the duo also walks to its rack
    const deadline = performance.now() + budgetMs
    // A stalled headless rAF must not leave the observation pending forever:
    // each frame wait races a timer set to the REST of the budget, so the
    // watch always ends by its deadline and reports the stall.
    let stalled = false
    const nextFrame = () => new Promise((r) => {
      const timer = setTimeout(() => r(false), Math.max(0, deadline - performance.now()))
      requestAnimationFrame(() => {
        clearTimeout(timer)
        r(true)
      })
    })
    // The pose counts an impact a frame before its thud reaches the probe, so
    // impacts queue (first in, first out) until a thud consumes them; one
    // unheard after lagFrames is an impact without a thud, and a thud with
    // nothing queued is an extra dispatch.
    const lagFrames = 3
    let probe = { ...a.thudProbe() }
    let impacts = impactsOf(window.__placePounding())
    let frame = 0
    let pd = null
    let now = null
    const step = async () => {
      if (performance.now() >= deadline || !(await nextFrame())) {
        stalled = true
        return false
      }
      pd = window.__placePounding?.()
      if (!pd) return false
      now = { ...a.thudProbe() }
      frame++
      return true
    }
    // Warm-up: the window opens only after lagFrames frames with neither an
    // impact nor a thud, so no thud in it can belong to an earlier impact.
    let quiet = 0
    while (quiet <= lagFrames) {
      if (!(await step())) return { mounted: true, stalled, warmup: true }
      const busy = impactsOf(pd) !== impacts || now.calls !== probe.calls
      quiet = busy ? 0 : quiet + 1
      probe = now
      impacts = impactsOf(pd)
    }
    const start = { ...probe }
    const thuds = []
    const queued = [] // the frame each unheard impact was counted in
    let impactsWithoutThud = 0
    let extraCalls = 0
    const observe = () => {
      const nowImpacts = impactsOf(pd)
      for (let i = 0; i < nowImpacts - impacts; i++) queued.push(frame)
      while (queued.length && frame - queued[0] > lagFrames) {
        queued.shift()
        impactsWithoutThud++
      }
      const calls = now.calls - probe.calls
      if (calls > 0) {
        const struck = Math.min(calls, queued.length)
        queued.splice(0, struck)
        if (thuds.length < n) {
          const since = pd.women.filter((w) => w.phase >= 0).map((w) => w.phase * stroke)
          thuds.push({
            calls,
            struck,
            sinceImpact: since.length ? Math.min(...since) : null,
            scheduled: now.scheduled - probe.scheduled,
            peak: now.lastPeak,
            at: a.context()?.currentTime ?? null,
          })
        } else {
          extraCalls += calls - struck
        }
      }
      probe = now
      impacts = nowImpacts
    }
    while (thuds.length < n && (await step())) observe()
    // Drain until the queue is empty: every impact is heard or expires, so a
    // later impact's thud cannot hide an earlier unheard one, and an extra
    // dispatch is still counted.
    const until = frame + lagFrames + 1
    while (!stalled && (frame < until || queued.length) && (await step())) observe()
    return {
      mounted: true,
      stalled,
      thuds,
      impactsWithoutThud,
      extraCalls,
      scheduled: probe.scheduled - start.scheduled,
      lastPeak: probe.lastPeak,
    }
  }, want)
  await page.evaluate(() => {
    window.__ambience.start()
    window.__balance.ambienceVolume = 0.5
    window.__ambience.refresh()
  })
  const besideOk = await standBesideFire()
  check('the traveller can stand beside the village fire ring (point 357)', besideOk)
  // A reading is only compared once the crossfade has really run out.
  const bedSnapshot = () => page.evaluate(() => {
    const a = window.__ambience
    return Object.fromEntries(['goats', 'fire'].map((n) => [n, { gain: a.layerGain(n), target: a.layerTarget(n) }]))
  })
  const nearSettled = await settleBed()
  check('beside the fire the bed layers settle on their targets (point 357)', nearSettled, JSON.stringify(await bedSnapshot()))
  const audible = await page.evaluate(() => {
    const a = window.__ambience
    return { fireDistance: a.fireDistance(), goats: a.layerGain('goats'), fire: a.layerGain('fire') }
  })
  check('inside a village the goats and the fire are audible in the graph (point 357)',
    audible.fireDistance < 3 && audible.goats > 0 && audible.fire > 0, JSON.stringify(audible))
  const reach = await page.evaluate(() => window.__balance.villageBed.fireAudible)
  // The crackle FOLLOWS the distance, not an on/off switch: compared at two
  // distances that are both inside its reach, the nearer stand is louder and
  // both are audible. The near reading is the settled one taken above.
  const midMetres = Math.round(reach * 0.6 * 10) / 10
  const midOk = await standNearFire(midMetres)
  check('the traveller can stand part-way out from the fire, inside its reach (point 357)', midOk)
  const midSettled = await settleBed()
  check('part-way out the bed layers settle on their targets (point 357)', midSettled, JSON.stringify(await bedSnapshot()))
  const mid = await page.evaluate(() => {
    const a = window.__ambience
    return { fireDistance: a.fireDistance(), fire: a.layerGain('fire'), goats: a.layerGain('goats') }
  })
  check('the fire crackle is louder near its ring than part-way out, audible at both (point 357)',
    nearSettled && midSettled && audible.fireDistance < mid.fireDistance && mid.fireDistance < reach &&
      mid.fire > 0 && audible.fire > mid.fire && mid.goats > 0,
    JSON.stringify({ near: audible, mid }))
  const besideMortar = await standNearMortar()
  check('the traveller can stand beside the village mortar (point 357)', besideMortar)
  const pestle = await watchPestle(3)
  // ONE dispatch per impact, exactly: a doubled dispatch, or a frame whose
  // several impacts were heard as one, breaks the coupling either way.
  check('the mortar thuds come from the animated pestle, one per impact frame, at the stroke\'s strike (point 357)',
    pestle.mounted && !pestle.stalled && pestle.thuds.length === 3 && pestle.impactsWithoutThud === 0 &&
      pestle.extraCalls === 0 &&
      pestle.thuds.every((t) => t.struck >= 1 && t.calls === t.struck && t.sinceImpact !== null && t.sinceImpact <= 0.35),
    JSON.stringify(pestle))
  check('the pestle\'s thuds schedule a positive level beside the mortar (point 357)',
    pestle.mounted && pestle.scheduled >= 1 && pestle.lastPeak > 0, JSON.stringify(pestle))
  await standBesideFire()
  await page.evaluate(() => {
    window.__balance.ambienceVolume = 0 // the master muted
    window.__ambience.refresh()
  })
  // A bounded settle, not one fixed crossfade: a slow lane runs the fade late.
  await page
    .waitForFunction(() => window.__ambience.layerGain('goats') === 0 && window.__ambience.layerGain('fire') === 0, null, { timeout: 12000, polling: 100 })
    .catch(() => {})
  const muted = await page.evaluate(() => {
    const a = window.__ambience
    return { fireDistance: a.fireDistance(), goats: a.layerGain('goats'), fire: a.layerGain('fire') }
  })
  check('the muted master silences the goats and the fire (point 357)',
    muted.fireDistance < 3 && muted.goats === 0 && muted.fire === 0, JSON.stringify(muted))
  // The pestle keeps pounding under the mute; its thuds are dispatched and
  // schedule nothing.
  await standNearMortar()
  const mutedPestle = await watchPestle(2)
  check('the muted master silences the pestle\'s thuds while it keeps pounding (point 357)',
    mutedPestle.mounted && !mutedPestle.stalled && mutedPestle.thuds.length === 2 && mutedPestle.scheduled === 0, JSON.stringify(mutedPestle))
  // Out of the village (master audible again): the whole bed must settle to
  // silence on the travel map, the fire pit's unmount included.
  // The goats are audible again first, so the departure wait below cannot
  // resolve on the mute's own zeros.
  await page.evaluate(() => {
    window.__balance.ambienceVolume = 0.5
    window.__ambience.refresh()
  })
  const reAudible = await page
    .waitForFunction(() => window.__ambience.layerGain('goats') > 0, null, { timeout: 12000, polling: 100 })
    .then(() => true)
    .catch(() => false)
  check('unmuted in the village, the goats are audible again before leaving (point 357)', reAudible)
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  // The scene switch waits for the travel map to take over, so the fade is
  // given a bounded settle rather than one fixed crossfade.
  const leftAt = Date.now()
  const audioAtLeave = await page.evaluate(() => window.__ambience.context()?.currentTime ?? null)
  const settled = await page
    .waitForFunction(() => window.__ambience.layerGain('goats') === 0 && window.__ambience.layerGain('fire') === 0, null, { timeout: 12000, polling: 100 })
    .then(() => true)
    .catch(() => false)
  const left = await page.evaluate(([ok, ms, t0]) => {
    const a = window.__ambience
    const ac = a.context()
    return {
      settled: ok,
      afterMs: ms,
      fireDistance: a.fireDistance(),
      goats: a.layerGain('goats'),
      fire: a.layerGain('fire'),
      goatTarget: a.layerTarget('goats'),
      fireTarget: a.layerTarget('fire'),
      audioState: ac?.state ?? null,
      audioAdvanced: ac && t0 != null ? ac.currentTime - t0 : null,
    }
  }, [settled, Date.now() - leftAt, audioAtLeave])
  check('leaving the village silences the goats and the fire (point 357)',
    left.settled && left.goats === 0 && left.fire === 0 && !(left.fireDistance <= reach), JSON.stringify(left))
  await page.evaluate(() => {
    window.__balance.ambienceVolume = 0.1
    window.__ambience.refresh()
  })
  check('village bed: no new console errors', errors.length === errsBeforeBed, errors.slice(errsBeforeBed).join(' | ').slice(0, 300))
}

await browser.close()
await checkQualityUrl()
finishSettings(errors)

// --- Start level from the URL (design.md §21.1, point 347) ------------------
// `?quality=` seeds the store before the first frame. A fresh page per level
// records the level at the first animation frame that sees the store, so a
// level applied after mount (a medium frame, then a rebuild) reads wrong here.
// The parser and the seed are pure-tested in src/config/startQuality.test.ts
// and src/state/uiStartQuality.test.ts; this proves the live wiring.
// Keep just one renderer alive at a time. In the previous setup the shared
// settings page was still rendering while each cold URL page initialized and
// compiled its scene. On the WebGPU verification host this left little headroom
// under the 120 s scene-build deadline, even when both cases eventually drew.
async function checkQualityUrl() {
  if (section('quality-url')) {
    for (const [param, level, expectShadows] of [['low', 'low', false], ['HIGH', 'high', true]]) {
      const startupBrowser = await launchVerifyBrowser()
      try {
        const p = await startupBrowser.newPage({ viewport: SETTINGS_VIEWPORT })
        const errs = []
        p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
        p.on('pageerror', (e) => errs.push(String(e)))
        await p.addInitScript(() => {
          const raf = window.requestAnimationFrame.bind(window)
          window.requestAnimationFrame = (cb) => raf((t) => {
            if (window.__firstFrameLevel === undefined && window.__ui) window.__firstFrameLevel = window.__ui.getState().detailLevel
            cb(t)
          })
        })
        await p.goto(`${BASE}?quality=${param}`)
        const built = await waitForSceneBuilt(p)
        if (built.built) await assertBackend(p)
        // Read the shipped selector from the same dev-server module graph as the app.
        const r = await p.evaluate(async () => {
          const { useUi, effectiveShadows } = await import('/src/state/ui.ts')
          const s = useUi.getState()
          return { first: window.__firstFrameLevel, now: s.detailLevel, shadows: effectiveShadows(s) }
        })
        check(`?quality=${param} opens at ${level} on the first frame, sun shadows ${expectShadows ? 'on' : 'off'}`,
          built.built && r.first === level && r.now === level && r.shadows === expectShadows, JSON.stringify({ ...r, built }))
        check(`?quality=${param}: no console errors`, errs.length === 0, errs.join(' | ').slice(0, 300))
      } finally {
        await startupBrowser.close()
      }
    }
  }
}

function finishSettings(errors) {
  // A selected section that never executed is a failure.
  const unrun = sections.unrun()
  if (unrun) check('the selected section actually ran', false, unrun)
  console.log('console errors:', errors.length)
  for (const e of errors) console.log('ERR:', e.slice(0, 300))
  if (sections.banner()) console.log(sections.banner())
  process.exit(failures > 0 || errors.length > 0 ? 1 : 0)
}
