// Headless polish verification, theme polish-panorama: the skyline and the
// panorama: the Giza skyline over Cairo, panorama wildlife and its footing, port
// skylines, the travel panorama capture, the Sphinx and the walkable Giza site
// with its figures, the detailed animal models and the skyline species scale
// (design.md §2.5/§4.4).
// Dev server only. Split out of polish.mjs by theme; the boot and the shared
// helpers live in ./_polish.mjs, and every section below owns its staging.
import { VERIFY_GL, waitForStable } from './_browser.mjs'
import { capturePixels } from './frameSubject.mjs'
import { judgeFootingSeries, judgePitchSeries, MIN_SLOPED_SAMPLES } from './footingSeries.mjs'
import { judgeStanceSlip } from './stanceSlip.mjs'
import { judgeFlickerSeries } from './flickerSeries.mjs'
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { HEAD_MIN_ROWS, judgeSkylineHead, judgeTravelSphinx } from './sphinxSilhouette.mjs'
import { compassVerdict, leaveCaptureVerdict, nileVerdict } from './panorama-capture-verdict.mjs'
import { section, check, probeSilhouetteFooting, page, frame, nextFrames, stepUntil, goToPlace, finishPolishSuite } from './_polish.mjs'

// --- Field Sphinx pixel layers (work-order point 315) ---------------------------
// The field Sphinx is its own mesh with a DEV probe (src/render/sphinxProbe.tsx):
// it projects the Sphinx's bounds and head anchors into the frame and switches
// the mesh to hidden or to a flat magenta mask. Three captures of the same view
// — as drawn, masked, hidden — give the Sphinx's own pixels, what it looks like
// there, and what lies behind it (ground or sky), so a check judges the RENDERED
// result, not the albedo inputs.
async function sphinxLayers(key) {
  const probe = await page.evaluate((k) => window[k]?.project() ?? null, key)
  if (!probe) return null
  const shot = async (mode) => {
    await page.evaluate(([k, m]) => window[k].mode(m), [key, mode])
    await nextFrames(4)
    return sharp(await capturePixels(page, `field Sphinx ${key}, ${mode} layer`)).raw().toBuffer({ resolveWithObject: true })
  }
  const drawn = await shot('normal')
  const mask = await shot('mask')
  const hidden = await shot('hidden')
  await page.evaluate((k) => window[k].mode('normal'), key)
  const { width: W, height: H, channels: C } = drawn.info
  const k = W / probe.width
  const px = (img, i) => [img.data[i * C], img.data[i * C + 1], img.data[i * C + 2]]
  // RELATIVE to the hidden layer: haze, grading and bloom shift the mask's
  // magenta differently per backend, but it always pulls red and blue up
  // against green where the Sphinx is drawn.
  const isMask = (i) => {
    const [r, g, b] = px(mask, i)
    const [rh, gh, bh] = px(hidden, i)
    return r - rh + (b - bh) - 2 * (g - gh) > 90
  }
  return { probe, k, W, H, px, isMask, drawn, hidden }
}
// Surfaces a horizon neighbour may stand on (point 380): the drawn terrain.
const NEIGHBOUR_GROUND = new Set(['landscape-backdrop', 'panorama-band', 'ground-disc'])
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const sat = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, Math.max(r, g, b))

// --- Giza skyline behind Cairo (design.md §4.4, point 82) ----------------------
// In Cairo the great pyramids stand as the western skyline silhouette
// (point-69 pattern, like Cape Town's Table Mountain).
if (section('giza-skyline')) {
  // The section STAGES Cairo itself rather than relying on the boot standing
  // there: a no-op after the boot, the jump wherever this block runs later.
  await goToPlace('cairo')
  await page.waitForFunction(() => !!window.__placeSkyline, null, { timeout: 20000 }).catch(() => {})
  // Point 107: the settlement scatter/fence InstancedMeshes must opt OUT of
  // frustum culling — their bounding sphere is computed at the origin, not over
  // the spread instances, so with culling ON the whole mesh (all rocks/fences)
  // vanished whenever the camera looked away from the settlement centre (user
  // report: "stones disappear at certain spots, reappear when you move").
  const culled = await page.evaluate(() => {
    const scene = window.__scenePass?.scene
    if (!scene) return { checked: 0, culled: 0 }
    let checked = 0
    let culled = 0
    scene.traverse((o) => {
      if (o.isInstancedMesh) {
        checked++
        if (o.frustumCulled) culled++
      }
    })
    return { checked, culled }
  })
  check(
    'settlement instanced meshes opt out of origin-sphere frustum culling (point 107)',
    culled.checked > 0 && culled.culled === 0,
    JSON.stringify(culled),
  )

  const sky = await page.evaluate(() => window.__placeSkyline ?? 'none')
  check('Cairo mounts the Giza pyramid skyline', sky === 'giza-pyramids', `${sky}`)
  // Point 380: the skyline is no longer a hand-written Cairo row but the
  // derived neighbour rule — Giza is in sight and seated WEST of the town.
  const gizaN = await page.evaluate(() => (window.__placeNeighbours ?? []).find((n) => n.id === 'giza') ?? null)
  check(
    'the Giza skyline is the derived horizon neighbour, seated west of Cairo (point 380)',
    !!gizaN && gizaN.bearingDeg > 225 && gizaN.bearingDeg < 315,
    JSON.stringify(gizaN),
  )
  await page.evaluate(() => {
    const p = window.__placePlayer
    p.x = -(window.__placeLayout.radius - 8)
    p.z = 0
    p.yaw = Math.PI / 2
    // No tilt: this frame's composition was accepted at the horizon. (A pitch
    // written here did nothing before point 392 gave the view a vertical axis;
    // now it would aim the camera, so the stray value is gone rather than
    // quietly re-framing an acceptance shot.)
    p.pitch = 0
  })
  await page.waitForTimeout(700)
  const skyBuf = await frame('100-cairo-giza-skyline', { place: 'cairo', label: 'the Giza skyline over Cairo' })

  // Point 315 (owner picture check 11.11.2026): face-on the skyline Sphinx's
  // head must read as the nemes — flat-topped and visibly wider at the
  // shoulders than at the crown — in the FRAME, not only in the geometry. The
  // head's silhouette is cut out of the frame by the mask capture; per row the
  // run of Sphinx pixels through the crown's column is its width.
  {
    const L = await sphinxLayers('__gizaSkylineSphinx')
    if (!L) check('the Cairo skyline Sphinx exposes its picture probe', false, 'no __gizaSkylineSphinx')
    else {
      const { probe, k, W, isMask } = L
      const cx = Math.round(probe.crown[0] * k)
      const baseRow = Math.round(probe.headBase[1] * k)
      let first = -1
      const widths = []
      for (let y = Math.max(0, Math.round(probe.crown[1] * k) - 6); y <= baseRow; y++) {
        // The run through the crown's column (or its nearest mask pixel within 2 px).
        let c = -1
        for (const d of [0, -1, 1, -2, 2]) if (c < 0 && isMask(y * W + cx + d)) c = cx + d
        if (c < 0) {
          if (first >= 0) widths.push(0)
          continue
        }
        let a = c
        let b = c
        while (a > 0 && isMask(y * W + a - 1)) a--
        while (b < W - 1 && isMask(y * W + b + 1)) b++
        if (first < 0) first = y
        widths.push(b - a + 1)
      }
      const j = judgeSkylineHead(widths)
      const detail = `head ${j.occupied} of ${j.rows} rows occupied above its drift; widths crown ${j.crownW}, quarter ${j.quarterW}, shoulders ${j.shoulderW} px; rows ${widths.join(',')}`
      check(`the skyline Sphinx head is large enough in the frame to judge (>= ${HEAD_MIN_ROWS} occupied rows above the drift)`, j.enough, detail)
      check('face-on the skyline Sphinx head is flat-topped in the frame (crown row >= 0.6 of the width a quarter down)', j.flat, detail)
      check('face-on the skyline Sphinx head widens to the shoulders in the frame (shoulders >= 1.4x the upper head)', j.widens, detail)
    }
  }

  // Point 273: Menkaure's red-granite base casing read as a floating RED ERROR
  // BAND at this distant skyline scale, so it was removed (kept only at the
  // walkable site). Prove no strongly red-dominant pixels remain anywhere in the
  // skyline frame (it holds the pyramid silhouette) — a red-granite stripe would
  // light many up. The sky is
  // warm haze (r≈g≈b-ish) and the pyramids are tawny (r>g>b but not RED), so a
  // true red band (r well above BOTH g and b) is the error signature.
  // A refused frame is its own red and leaves nothing to measure (point 1145).
  if (skyBuf) {
    const { data, info } = await sharp(skyBuf).raw().toBuffer({ resolveWithObject: true })
    let redBand = 0
    let total = 0
    for (let i = 0; i < info.width * info.height; i++) {
      const r = data[i * info.channels]
      const g = data[i * info.channels + 1]
      const b = data[i * info.channels + 2]
      total++
      // A saturated brick-red: red clearly dominates green AND blue.
      if (r > 90 && r > g * 1.6 && r > b * 1.9) redBand++
    }
    const frac = redBand / total
    check(
      'no red granite error band on the Cairo skyline pyramids (point 273)',
      frac < 0.002,
      `red-dominant pixel fraction ${frac.toFixed(5)}`,
    )
  }

  // Point 102 (a): in Cairo no VISIBLE panorama silhouette may fall inside the
  // Giza skyline's excluded azimuth span — otherwise an animal drifts across the
  // pyramids (the user's report). Asserted on the dev state, not on pixels.
  await page.waitForFunction(() => Object.keys(window.__placePanoramaWildlifeInfo ?? {}).length >= 3, null, { timeout: 15000 }).catch(() => {})
  const gizaExcl = await page.evaluate(() => {
    const spans = window.__placeSkylineExclusion ?? []
    const info = Object.values(window.__placePanoramaWildlifeInfo ?? {})
    const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d))
    const inSpan = (az) => spans.some((s) => Math.abs(wrap(az - s.center)) <= s.half)
    const violating = info.filter((v) => v.visible !== false && inSpan(v.azimuth)).length
    return { skyline: window.__placeSkyline, spanCount: spans.length, sils: info.length, violating }
  })
  check(
    'no Cairo panorama silhouette crosses the Giza skyline span (point 102)',
    gizaExcl.skyline === 'giza-pyramids' && gizaExcl.spanCount >= 1 && gizaExcl.sils >= 3 && gizaExcl.violating === 0,
    JSON.stringify(gizaExcl),
  )
  await frame('105-cairo-panorama-giza-clear', { place: 'cairo', label: 'the Cairo panorama with the Giza skyline' })
}

// --- Giza sees Cairo (design.md §2.5, point 380) ------------------------------
// The reverse of the skyline above, by the same symmetric rule: standing at the
// Giza site, Cairo stands on the EASTERN horizon. Judged by PROJECTING the
// neighbour's own meshes through the live camera (§7.2), never by a radius.
if (section('giza-sees-cairo')) {
  await goToPlace('giza')
  await page.waitForFunction(() => (window.__placeNeighbours ?? []).some((n) => n.id === 'cairo'), null, { timeout: 20000 }).catch(() => {})
  const cairoN = await page.evaluate(() => (window.__placeNeighbours ?? []).find((n) => n.id === 'cairo') ?? null)
  check(
    'Giza seats Cairo as a horizon neighbour, EAST of the site (point 380)',
    !!cairoN && cairoN.bearingDeg > 45 && cairoN.bearingDeg < 135 && cairoN.kind === 'port',
    JSON.stringify(cairoN),
  )
  if (cairoN) {
    // Stand inside the east rim, level, facing the neighbour.
    await page.evaluate((n) => {
      window.__game.getState().setJournalOpen(false)
      const p = window.__placePlayer
      const r = (window.__placeLayout?.radius ?? 90) - 10
      const d = Math.hypot(n.x, n.z) || 1
      p.x = (n.x / d) * r
      p.z = (n.z / d) * r
      p.pitch = 0
      p.yaw = Math.atan2(-(n.x - p.x), -(n.z - p.z))
    }, cairoN)
    await nextFrames(3)
    const seen = await page.evaluate(() => {
      const scene = window.__placeScene
      const camera = window.__placeCamera
      const n = (window.__placeNeighbours ?? []).find((m) => m.id === 'cairo')
      if (!scene || !camera || !n) return null
      scene.updateMatrixWorld(true)
      const root = scene.getObjectByName('horizon-neighbour-cairo')
      if (!root || !root.visible) return { drawn: false }
      const pts = []
      let topY = -Infinity
      root.traverseVisible((o) => {
        if (!o.isMesh) return
        o.geometry.computeBoundingBox()
        const b = o.geometry.boundingBox
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
          const w = camera.position.clone().set(x, y, z).applyMatrix4(o.matrixWorld)
          topY = Math.max(topY, w.y)
          pts.push(w.project(camera))
        }
      })
      if (!pts.length) return { drawn: false }
      const xs = pts.map((p) => p.x)
      const ys = pts.map((p) => p.y)
      const box = { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) }
      const front = pts.every((p) => p.z > -1 && p.z < 1)
      // The base, as drawn: with the neighbour itself hidden, the first surface
      // on the sight line to its base must be GROUND no further than the base
      // (the point-181 gate) — a nearer pyramid or wall is no footing — and the
      // sight line to its middle must stay clear, so it shows above that ground.
      const ray = (y) => (window.__placeRayHit ? window.__placeRayHit(n.x, y, n.z) : null)
      root.visible = false
      const hit = ray(n.y)
      const mid = ray((n.y + topY) / 2)
      root.visible = true
      return {
        drawn: true,
        front,
        box,
        heightPx: ((box.top - box.bottom) * window.innerHeight) / 2,
        widthPx: ((box.right - box.left) * window.innerWidth) / 2,
        baseRatio: hit && hit.hitDistance != null ? hit.hitDistance / hit.targetDistance : Infinity,
        baseHit: hit?.hitName ?? 'sky',
        midRatio: mid && mid.hitDistance != null ? mid.hitDistance / mid.targetDistance : Infinity,
        midHit: mid?.hitName ?? 'sky',
      }
    })
    const onScreen = !!seen?.drawn && seen.front &&
      seen.box.right > -1 && seen.box.left < 1 && seen.box.top > -1 && seen.box.bottom < 1 &&
      (seen.box.left + seen.box.right) / 2 > -1 && (seen.box.left + seen.box.right) / 2 < 1
    check('from the Giza rim the Cairo neighbour PROJECTS onto the screen, in front of the camera (point 380)', onScreen, JSON.stringify(seen))
    check(
      'the projected Cairo neighbour is a readable band, not a sliver (>= 6 px tall, >= 40 px wide)',
      !!seen?.drawn && seen.heightPx >= 6 && seen.widthPx >= 40,
      JSON.stringify(seen && { heightPx: seen.heightPx, widthPx: seen.widthPx }),
    )
    check(
      'the Cairo neighbour stands on drawn GROUND — the surface at its base is terrain no further than the base (point 181/380)',
      !!seen?.drawn && seen.baseRatio <= 1.05 && NEIGHBOUR_GROUND.has(seen.baseHit),
      JSON.stringify(seen && { baseRatio: seen.baseRatio, baseHit: seen.baseHit }),
    )
    check(
      'the Cairo neighbour shows ABOVE that ground — nothing nearer covers the sight line to its middle',
      !!seen?.drawn && seen.midRatio >= 0.98,
      JSON.stringify(seen && { midRatio: seen.midRatio, midHit: seen.midHit }),
    )
    const buf = await frame('100b-giza-sees-cairo', { place: 'giza', label: 'Cairo on the eastern horizon of the Giza site' })
    // Not a black sliver: the neighbour's OWN pixels — where the frame changes
    // when it is hidden — read as lit, hazed plaster, not the box around it.
    if (buf && seen?.drawn) {
      const layer = async (shown) => {
        await page.evaluate((v) => {
          const root = window.__placeScene?.getObjectByName('horizon-neighbour-cairo')
          if (root) root.visible = v
        }, shown)
        await nextFrames(4)
        return sharp(await capturePixels(page, `Cairo neighbour, ${shown ? 'drawn' : 'hidden'} layer`)).raw().toBuffer({ resolveWithObject: true })
      }
      const drawn = await layer(true)
      const hidden = await layer(false)
      await layer(true)
      const { data, info } = drawn
      const px = (nx, ny) => [Math.round(((nx + 1) / 2) * (info.width - 1)), Math.round(((1 - ny) / 2) * (info.height - 1))]
      const [x0, y1] = px(Math.max(-1, seen.box.left), Math.max(-1, seen.box.bottom))
      const [x1, y0] = px(Math.min(1, seen.box.right), Math.min(1, seen.box.top))
      let dark = 0
      let n = 0
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = (y * info.width + x) * info.channels
        const own = [data[i], data[i + 1], data[i + 2]]
        const behind = [hidden.data[i], hidden.data[i + 1], hidden.data[i + 2]]
        if (Math.max(...own.map((c, k) => Math.abs(c - behind[k]))) < 12) continue
        if (lum(own) < 25) dark++
        n++
      }
      const frac = n ? dark / n : 1
      check(
        'the Cairo neighbour is not a black sliver (>= 60 own px, < 25 % of them near-black)',
        n >= 60 && frac < 0.25,
        `${dark} of ${n} own px near-black`,
      )
    }
    await page.evaluate(() => {
      const p = window.__placePlayer
      p.x = 0
      p.z = 0
    })
  }
}

// --- Backlit backdrop hills hold still (point 1532) -----------------------------
// User 16.11.2026 at Giza: facing the sun, the backdrop hills were streaked and
// trembled — the rock fractal's upper octaves aliased below a pixel and TRAA
// shook them. Standing where the report stood and facing the sun, the hills'
// own pixels (where the frame changes when the backdrop is hidden) must change
// little between two consecutive still-camera frames, and clearly less than
// with the screen-frequency fade switched off.
if (section('backdrop-backlight')) {
  await goToPlace('giza')
  await page.evaluate(() => {
    window.__game.getState().setJournalOpen(false)
    const p = window.__placePlayer
    const [dx, , dz] = window.__sceneSun.disc
    // The report's spot (seed 2226741265, place-local).
    p.x = -21.46
    p.z = 68.12
    p.pitch = 0
    p.yaw = Math.atan2(-dx, -dz)
  })
  await nextFrames(30)
  const backdropVisible = async (v) => {
    await page.evaluate((shown) => {
      const m = window.__placeScene?.getObjectByName('landscape-backdrop')
      if (m) m.visible = shown
    }, v)
    await nextFrames(20)
  }
  const shot = (label) => capturePixels(page, `backdrop backlight: ${label}`)
  const toLuma = async (png) => {
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
    const out = new Float32Array(info.width * info.height)
    for (let i = 0; i < out.length; i++) {
      const j = i * info.channels
      out[i] = 0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2]
    }
    return out
  }
  const luma = async (label) => toLuma(await shot(label))
  // Counts animation frames so a pair reports how many frames really lay between
  // its two captures instead of assuming one.
  await page.evaluate(() => {
    window.__backlightFrames = 0
    const tick = () => {
      window.__backlightFrames++
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const frameCount = () => page.evaluate(() => window.__backlightFrames)
  const rock = await page.evaluate(() => ({ ...window.__balance.backdropRock }))
  const setRock = async (patch) => {
    await page.evaluate((p) => Object.assign(window.__balance.backdropRock, p), patch)
    await nextFrames(20)
  }
  await frame('1532-backdrop-backlit', { place: 'giza', label: 'the backdrop hills west of the Giza site, facing the afternoon sun' })
  await backdropVisible(false)
  const hidden = await luma('backdrop hidden')
  await nextFrames(20)
  const hiddenAgain = await luma('backdrop hidden, second look')
  await backdropVisible(true)
  // TRAA needs its history back after every switch before a pair means anything.
  await nextFrames(60)
  // ONE backdrop mask for every comparison: pixels the hills change, minus any
  // the scene moves or re-exposes on its own between two hidden looks. Built
  // once with the fade on, so switching the fade cannot change who is counted.
  const shown = await luma('backdrop shown, mask')
  const mask = new Uint8Array(shown.length)
  let maskPx = 0
  for (let i = 0; i < shown.length; i++) {
    if (Math.abs(shown[i] - hidden[i]) >= 8 && Math.abs(hiddenAgain[i] - hidden[i]) < 2) {
      mask[i] = 1
      maskPx++
    }
  }
  // Still-camera pairs: both PNGs are taken before either is decoded, and the
  // frames that passed between them are counted and reported, not assumed.
  // Averaged over three pairs so one unlucky jitter phase cannot decide.
  const tremble = async (label) => {
    let s = 0
    let n = 0
    let maxGap = 0
    for (let pair = 0; pair < 3; pair++) {
      const before = await frameCount()
      const pa = await shot(`${label}, pair ${pair} frame A`)
      await nextFrames(1)
      const pb = await shot(`${label}, pair ${pair} frame B`)
      maxGap = Math.max(maxGap, (await frameCount()) - before)
      const a = await toLuma(pa)
      const b = await toLuma(pb)
      for (let i = 0; i < a.length; i++) {
        if (!mask[i]) continue
        n++
        s += Math.abs(a[i] - b[i])
      }
    }
    return { meanDiff: +(s / Math.max(1, n)).toFixed(3), maxFrameGap: maxGap }
  }
  const fadedFirst = await tremble('fade on')
  await setRock({ fadeStartCyclesPerPx: 1e6, fadeEndCyclesPerPx: 2e6 })
  await nextFrames(60)
  await frame('1532-backdrop-backlit-unfaded', { place: 'giza', label: 'the same backlit hills with the rock fade switched off (the old streaks)' })
  const unfaded = await tremble('fade off')
  await setRock(rock)
  await nextFrames(60)
  // Measured again after the comparison, so frame order cannot favour either.
  const fadedAgain = await tremble('fade on again')
  const faded = {
    meanDiff: +((fadedFirst.meanDiff + fadedAgain.meanDiff) / 2).toFixed(3),
    maxFrameGap: Math.max(fadedFirst.maxFrameGap, fadedAgain.maxFrameGap),
  }
  check(
    'backdrop backlight: the hills cover a measurable share of the frame',
    maskPx > 5000,
    JSON.stringify({ maskPx, faded, unfaded }),
  )
  check(
    'backdrop backlight: still-camera frames a few frames apart differ by < 1.5 luma on the hills, and by less than with the fade off',
    faded.meanDiff < 1.5 && faded.meanDiff < unfaded.meanDiff,
    JSON.stringify({ maskPx, fadedFirst, fadedAgain, unfaded }),
  )
  await page.evaluate(() => {
    const p = window.__placePlayer
    p.x = 0
    p.z = 0
  })
}

// --- Panorama wildlife (design.md §2) ---------------------------------------------
if (section('panorama-wildlife')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    g.leavePlace()
    g.enterPlace('maasai-village')
  })
  await page
    .waitForFunction((want) => window.__game.getState().placeId === want && !!window.__placeLayout, "maasai-village", { timeout: 30000 })
    .catch(() => {})
  await page.waitForTimeout(500)
  // The panorama animals stream in over the first seconds of the scene.
  await page.waitForFunction(() => (window.__placePanoramaWildlife ?? 0) >= 3, null, { timeout: 20000 }).catch(() => {})
  const wildlife = await page.evaluate(() => window.__placePanoramaWildlife ?? 0)
  check('distant wildlife drifts through the panorama', wildlife >= 3, `${wildlife} animals`)
  // Points 92/94: every silhouette stays SMALL (bounded subtended angle) and
  // HAZED toward the sky (not a flat near-black blob), and its feet meet ground
  // the frame draws (point 181) rather than the horizon-at-infinity constant.
  await page.waitForFunction(() => Object.keys(window.__placePanoramaWildlifeInfo ?? {}).length >= 3, null, { timeout: 10000 }).catch(() => {})
  const wInfo = await page.evaluate(() => Object.values(window.__placePanoramaWildlifeInfo ?? {}))
  check(
    'every panorama silhouette sits on the ground line it was placed on',
    // Point 300: the body DIPS onto whichever leg is planted (that is what puts
    // the standing foot on the ground), so the anchor may sit below the line by
    // that dip — `drop` — and at most 0.2 above it.
    wInfo.length >= 3 && wInfo.every((w) => w.y >= w.visibleY - w.drop - 1e-3 && w.y <= w.visibleY + 0.2),
    `y vs line [${wInfo.map((w) => `${w.y.toFixed(2)}/${w.visibleY.toFixed(2)}-${(w.drop ?? 0).toFixed(2)}`).join(', ')}]`,
  )
  check(
    'every panorama silhouette reads small (bounded subtended angle, point 94)',
    wInfo.length >= 3 && wInfo.every((w) => w.apparentDeg <= 2.6),
    `apparentDeg [${wInfo.map((w) => w.apparentDeg.toFixed(2)).join(', ')}]`,
  )
  check(
    'every panorama silhouette is hazed toward the sky, not flat black (point 94)',
    wInfo.length >= 3 && wInfo.every((w) => w.hazeLum > 0.42),
    `hazeLum [${wInfo.map((w) => w.hazeLum.toFixed(2)).join(', ')}]`,
  )
  await probeSilhouetteFooting(page, check, 'maasai-village (no capture)')
  // Point 255 (3): the silhouettes must WALK the horizon, not glide along it.
  // Their stride phase rides the ground they cover on the ring, so over the same
  // interval each one's phase advance divided by its (scale-normalised, point 286)
  // gait speed and its cadence is the SAME constant — a wall-clock bob would
  // advance them all alike whatever their speed.
  {
    const sample = () =>
      page.evaluate(() =>
        Object.values(window.__placePanoramaWildlifeInfo ?? {}).map((w) => ({
          gait: w.gait,
          speed: w.gaitSpeed,
          cadence: w.cadence,
        })),
      )
    const before = await sample()
    // Wait for the STRIDE to actually advance rather than for a wall clock: on a
    // stalled headless frame a fixed 1200 ms wait read the identical phase twice
    // and reported every rate as 0.000 with a NaN spread.
    const walked = await stepUntil((b) => {
      const now = Object.values(window.__placePanoramaWildlifeInfo ?? {})
      return now.some((w, i) => Math.abs(w.gait - b[i]?.gait) > 0.2)
    }, before)
    const after = await sample()
    // Point 300: each species walks at its OWN cadence (derived from its leg), so
    // the shared constant is no longer the phase per unit walked but the phase per
    // unit walked DIVIDED by that cadence — one full cycle per stride, for every
    // animal whatever its legs. A clock-driven bob would advance them all alike.
    const rates = before
      .map((b, i) => ({ d: after[i].gait - b.gait, speed: b.speed, cadence: b.cadence }))
      .filter((r) => r.speed > 0 && r.cadence > 0)
      .map((r) => r.d / (r.speed * r.cadence))
    const spread = rates.length ? (Math.max(...rates) - Math.min(...rates)) / Math.max(...rates) : 1
    check(
      'the panorama silhouettes stride with the ground they cover, not the clock (points 255/300)',
      walked && rates.length >= 3 && rates.every((r) => r > 0) && spread < 0.02,
      walked
        ? `phase per unit walked ÷ cadence [${rates.map((r) => r.toFixed(3)).join(', ')}], spread ${(spread * 100).toFixed(1)}%`
        : 'MEASURED NOTHING — no silhouette advanced its stride within the frame cap',
    )
  }
  // Point 286: the silhouettes must WALK FORWARD, never backward. The facing is
  // derived from the ring velocity, so each visible silhouette's displacement over
  // an interval must project POSITIVELY onto its facing (forward = (sin yaw,
  // cos yaw)) or be zero, and at least one must actually advance. The reverted bug set the
  // yaw exactly π off the tangent, so every silhouette moonwalked.
  //
  // Stepped by RENDERED FRAMES, never by a wall clock: this scene occasionally
  // stalls for over a second headless, and a fixed 1200 ms wait that spans such a
  // stall reads the SAME pose twice and reports every silhouette as motionless —
  // the check then fails on "no one advanced" while the walk itself is fine (seen
  // once, passing on the very next run). Waiting for the drift to actually happen
  // removes the false red without touching what is asserted: a silhouette that
  // still refuses to advance within the cap fails exactly as before.
  {
    const snap = () =>
      page.evaluate(() => {
        const info = window.__placePanoramaWildlifeInfo ?? {}
        const out = {}
        for (const k of Object.keys(info)) out[k] = { x: info[k].x, z: info[k].z, yaw: info[k].yaw, visible: info[k].visible }
        return out
      })
    const b0 = await snap()
    for (let f = 0; f < 240; f++) {
      await nextFrames(1)
      const now = await snap()
      if (Object.keys(b0).some((k) => now[k] && Math.hypot(now[k].x - b0[k].x, now[k].z - b0[k].z) > 0.05)) break
    }
    const b1 = await snap()
    const along = []
    for (const k of Object.keys(b0)) {
      const p = b0[k]
      const q = b1[k]
      if (!q || p.visible === false || q.visible === false) continue
      const dx = q.x - p.x
      const dz = q.z - p.z
      along.push({ a: dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw), d: Math.hypot(dx, dz) })
    }
    check(
      'every panorama silhouette walks forward along its facing, never backward (point 286)',
      along.length >= 3 && along.every((r) => r.a >= -1e-3) && along.some((r) => r.d > 1e-3 && r.a > 0),
      `along-facing displacement [${along.map((r) => r.a.toFixed(3)).join(', ')}]`,
    )
  }
  // Point 300: the feet must be PLANTED, not skating. Sample a tracked foot's
  // WORLD position across a series of frames and compare its travel with the
  // body's over the same intervals, counting only the intervals in which that leg
  // never left the ground. A planted foot holds its spot while the body walks on;
  // the old over-driven cadence dragged it along at a large fraction of the
  // body's speed.
  //
  // Point 549 — THE SERIES IS RECORDED IN THE PAGE, ONE SAMPLE PER DRAWN FRAME.
  // The old sampler stepped the scene from Node, one `page.evaluate` per frame,
  // until some animal had covered 5 % of its stride. The scene keeps drawing
  // through those round trips, so the interval was as long as the host was slow —
  // and on this container it grew long enough for the tracked leg to lift, swing
  // and be planted a whole cycle on between two reads. Asking only whether the
  // leg was down at each END then read that replanting as one huge slip: the same
  // unchanged scene reported 0.278, 0.603, 0.727, 0.972 and 1.549 across eight
  // attempts on an idle host, against a bar of 0.25. Recording every frame inside
  // the page makes the sample window the frame it actually is, and lets the
  // judgment demand an UNBROKEN stance across the whole interval, so a wrap is
  // not filtered out — it cannot occur. The judgment itself is the pure,
  // Vitest-covered `judgeStanceSlip` (scripts/verify/stanceSlip.mjs). The
  // renderer now keeps a stance contact in world space even as its body turns,
  // so the judgment reads that world travel directly; compensating for a rigid
  // body's yaw would manufacture movement for a contact whose coordinates did
  // not change.
  //
  // MEASURED SPREAD (19.08.2026, this section run six consecutive times on the
  // branch state, three passes per backend, against the 0.25 bar and the
  // eight-interval enough-gate). Settlement walker (goat), the lane that was
  // red: WebGL 2 — 35/36/36 intervals, worst foot/body travel 0.000 in every
  // pass, body turn up to 0.299/0.247/0.292 rad; WebGPU — 13/15/18 intervals,
  // worst 0.000 in every pass, turn up to 0.433/0.815/0.595 rad. Panorama
  // silhouette over the same runs: WebGL 2 48/50/49 intervals, worst
  // 0.025/0.026/0.026; WebGPU 49/50/47 intervals, worst 0.023/0.023/0.025. The
  // interval population therefore clears the gate on both backends with room
  // (13 is the thinnest run), the goat's contact does not move at all while the
  // body turns up to 0.8 rad over it, and the silhouette's tenth-of-the-bar
  // residue is the only travel any pass measured.
  {
    /** Record the tracked walkers frame by frame, inside the page: one round trip
     *  for the whole series, so no sample window can be stretched by the host.
     *  The reader is named rather than passed as a function — a page-side `new
     *  Function` would be both a lint finding and an indirection for nothing. */
    const recordGait = (kind, frames, maxMs) =>
      page.evaluate(
        ([which, n, cap]) =>
          new Promise((res) => {
            const read = () => {
              const out = {}
              const info = (which === 'panorama' ? window.__placePanoramaWildlifeInfo : window.__placeGoatGait) ?? {}
              for (const k of Object.keys(info)) {
                const w = info[k]
                if (w.visible === false) continue
                out[k] = { x: w.x, z: w.z, yaw: w.yaw, foot: w.foot, stance: w.stance, stride: w.stride }
              }
              return out
            }
            const samples = []
            const t0 = performance.now()
            const step = () => {
              samples.push(read())
              if (samples.length >= n || performance.now() - t0 >= cap) return res(samples)
              requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
          }),
        [kind, frames, maxMs],
      )

    const trackFeet = async (kind, label) => {
      // In chunks, so a fast host stops as soon as it has a verdict's worth of
      // intervals and a slow one still gets its walking time. The stop condition
      // is the MEASUREMENT, never a frame count: a goat crosses its pen at
      // ~0.12 units a second, so how many frames one stance lasts is the host's
      // business, not the check's.
      let samples = []
      let judged = judgeStanceSlip(samples)
      for (let chunk = 0; chunk < 4 && judged.intervals < 8; chunk++) {
        samples = samples.concat(await recordGait(kind, 300, 12000))
        judged = judgeStanceSlip(samples)
      }
      check(`${label}: the planted foot holds its ground spot while the body walks over it (point 300)`, judged.enough && judged.worst < 0.25, judged.detail)
    }
    await trackFeet('panorama', 'panorama silhouette')
    await trackFeet('goat', 'settlement walker (goat)')
  }
  // Point 413: the settlement animals must stay OUT of the settlement's solids and
  // out of one another. The report was a goat crossing a compound fence and, the
  // same night, "wildes Durcheinanderclippen" — goats standing inside one another
  // and inside a tent. Sampled as a SERIES over the walk, never one instant: a
  // wandering animal meets a wall only now and then, and a single frame that
  // happened to catch it in open ground would prove nothing.
  {
    const readOverlap = () =>
      page.evaluate(() => {
        const cs = window.__placeLayout?.colliders ?? []
        const info = window.__placeGoatGait ?? {}
        const ids = Object.keys(info)
        const R = 0.3 // WALKER_RADIUS — the radius the animals move with
        const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
        // How deep a mover at (x,z) sits inside this collider; ≤ 0 is clear.
        const depth = (c, x, z) => {
          if (c.kind === 'box') {
            const sin = Math.sin(c.rot)
            const cos = Math.cos(c.rot)
            const dx = x - c.x
            const dz = z - c.z
            const lx = cos * dx - sin * dz
            const lz = sin * dx + cos * dz
            return R - Math.hypot(lx - clamp(lx, -c.hx, c.hx), lz - clamp(lz, -c.hz, c.hz))
          }
          if (c.kind === 'segment') {
            const ex = c.x2 - c.x1
            const ez = c.z2 - c.z1
            const l2 = ex * ex + ez * ez
            const t = l2 < 1e-12 ? 0 : clamp(((x - c.x1) * ex + (z - c.z1) * ez) / l2, 0, 1)
            return c.r + R - Math.hypot(x - (c.x1 + ex * t), z - (c.z1 + ez * t))
          }
          return c.r + R - Math.hypot(x - c.x, z - c.z)
        }
        let solid = -Infinity
        let pair = Infinity
        for (const id of ids) {
          const g = info[id]
          for (const c of cs) solid = Math.max(solid, depth(c, g.x, g.z))
        }
        for (let i = 0; i < ids.length; i++) {
          for (let j = i + 1; j < ids.length; j++) {
            const a = info[ids[i]]
            const b = info[ids[j]]
            pair = Math.min(pair, Math.hypot(a.x - b.x, a.z - b.z))
          }
        }
        return { animals: ids.length, solid, pair }
      })
    const series = []
    for (let k = 0; k < 20; k++) {
      series.push(await readOverlap())
      await nextFrames(3)
    }
    const solids = series.filter((s) => s.animals >= 1)
    const pairs = series.filter((s) => s.animals >= 2)
    const deepest = solids.length > 0 ? Math.max(...solids.map((s) => s.solid)) : 0
    const closest = pairs.length > 0 ? Math.min(...pairs.map((s) => s.pair)) : 0
    check(
      'no settlement animal stands inside a fence, hut or prop (point 413)',
      solids.length >= 10 && deepest < 0.02,
      solids.length >= 10
        ? `${solids.length} samples, deepest penetration ${deepest.toFixed(3)} m`
        : `MEASURED NOTHING — only ${solids.length} samples carried an animal`,
    )
    check(
      'no settlement animal stands inside another one (point 413)',
      pairs.length >= 10 && closest > 0.45,
      pairs.length >= 10
        ? `${pairs.length} samples, closest pair ${closest.toFixed(2)} m`
        : `MEASURED NOTHING — only ${pairs.length} samples carried two animals`,
    )
    // The picture behind the numbers. The probe borrows the camera and hands the
    // pose back exactly as it found it (the lesson of point 375).
    const aimed = await page.evaluate(() => {
      const p = window.__placePlayer
      const herd = Object.values(window.__placeGoatGait ?? {})
      if (!p || herd.length === 0) return null
      const pose = { x: p.x, z: p.z, yaw: p.yaw }
      const cx = herd.reduce((s, g) => s + g.x, 0) / herd.length
      const cz = herd.reduce((s, g) => s + g.z, 0) / herd.length
      const d = Math.hypot(cx - p.x, cz - p.z) || 1
      p.x = cx - ((cx - p.x) / d) * 7
      p.z = cz - ((cz - p.z) / d) * 7
      p.yaw = Math.atan2(-(cx - p.x), -(cz - p.z))
      return { pose, cx, cz }
    })
    if (aimed) {
      await nextFrames(2)
      // The subject is the HERD, so the shutter projects it (point 375): a frame
      // named after the goats must have the goats in it.
      await frame('143-village-goat-separation', {
        local: { x: aimed.cx, y: 0.5, z: aimed.cz },
        label: 'the goats, each on its own ground',
      })
      await page.evaluate((pose) => {
        const p = window.__placePlayer
        if (!p) return
        p.x = pose.x
        p.z = pose.z
        p.yaw = pose.yaw
      }, aimed.pose)
    }
    // Point 1419: a goat beside a post steps round it rather than through it.
    // Only a fence post standing as its own circle counts (a gate or end post:
    // a round collider centred on a post of `__placeLayout.fences`; its radius
    // is the fence's panel radius, 0.42-0.6 m). When no goat grazes
    // within 0.6 m of one, the DEV steer sets the nearest goat down on one side
    // of the post and walks it to the other, so the collision has to carry it
    // round; its clearance is sampled the whole way, and the shutter frames the
    // midpoint between goat and post with both projected in view.
    const NEAR = 0.6
    const pick = await page.evaluate(() => {
      const herd = window.__placeGoatGait ?? {}
      const cs = window.__placeLayout?.colliders ?? []
      const fencePosts = (window.__placeLayout?.fences ?? []).flatMap((f) => f.posts)
      const posts = cs.filter(
        (c) => (!c.kind || c.kind === 'circle') && fencePosts.some((p) => Math.hypot(p[0] - c.x, p[1] - c.z) < 1e-6),
      )
      let best = null
      for (const [i, g] of Object.entries(herd)) {
        for (const c of posts) {
          const gap = Math.hypot(g.x - c.x, g.z - c.z) - c.r
          if (!best || gap < best.gap) best = { i: Number(i), gap, post: { x: c.x, z: c.z, r: c.r } }
        }
      }
      return best
    })
    let staged = null
    if (pick && pick.gap > NEAR) {
      staged = await page.evaluate(({ i, post }) => {
        const cs = window.__placeLayout?.colliders ?? []
        const R = 0.3
        const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
        const free = (x, z) =>
          cs.every((c) => {
            if (c.x === post.x && c.z === post.z && (!c.kind || c.kind === 'circle')) return true
            if (c.kind === 'box') {
              const sin = Math.sin(c.rot)
              const cos = Math.cos(c.rot)
              const lx = cos * (x - c.x) - sin * (z - c.z)
              const lz = sin * (x - c.x) + cos * (z - c.z)
              return Math.hypot(lx - clamp(lx, -c.hx, c.hx), lz - clamp(lz, -c.hz, c.hz)) >= R + 0.05
            }
            if (c.kind === 'segment') {
              const ex = c.x2 - c.x1
              const ez = c.z2 - c.z1
              const l2 = ex * ex + ez * ez
              const t = l2 < 1e-12 ? 0 : clamp(((x - c.x1) * ex + (z - c.z1) * ez) / l2, 0, 1)
              return Math.hypot(x - (c.x1 + ex * t), z - (c.z1 + ez * t)) >= c.r + R + 0.05
            }
            return Math.hypot(x - c.x, z - c.z) >= c.r + R + 0.05
          })
        const off = post.r + R + 0.6
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2
          const dx = Math.cos(a)
          const dz = Math.sin(a)
          // The goal sits slightly off the axis, so the goat slides round the
          // post rather than butting it head-on.
          const from = { x: post.x + dx * off, z: post.z + dz * off }
          const to = { x: post.x - dx * off - dz * 0.15, z: post.z - dz * off + dx * 0.15 }
          if (!free(from.x, from.z) || !free(to.x, to.z)) continue
          if (!window.__placeGoatSteer?.(i, to, from)) return null
          return { axis: { x: dx, z: dz } }
        }
        return null
      }, pick)
    }
    // Walk (or watch) the goat until it is beside the post, sampling clearance.
    let minGap = Infinity
    let atShutter = null
    // A staged goat stalled on the near face would pass the clearance check
    // without ever stepping round, so reaching the post's line is asserted too.
    let rounded = false
    if (pick) {
      for (let k = 0; k < 120; k++) {
        await nextFrames(2)
        const g = await page.evaluate((i) => {
          const s = (window.__placeGoatGait ?? {})[i]
          return s ? { x: s.x, z: s.z } : null
        }, pick.i)
        if (!g) break
        const gap = Math.hypot(g.x - pick.post.x, g.z - pick.post.z) - pick.post.r
        minGap = Math.min(minGap, gap)
        atShutter = { ...g, gap }
        if (!staged) break
        // Beside the post: the goat has reached the post's own line across the axis.
        const along = (g.x - pick.post.x) * staged.axis.x + (g.z - pick.post.z) * staged.axis.z
        if (along <= 0) {
          rounded = true
          break
        }
      }
    }
    if (staged) {
      check(
        'the steered goat walks up beside the post before the frame cap (point 1419)',
        rounded,
        rounded ? 'reached the post line across its walk' : `still on the near side after 120 steps (gap ${atShutter?.gap.toFixed(3) ?? '?'} m)`,
      )
    }
    check(
      'a goat stands within 0.6 m of a fence post at the shutter (point 1419)',
      !!atShutter && atShutter.gap <= NEAR,
      atShutter
        ? `gap ${atShutter.gap.toFixed(3)} m to a post of radius ${pick.post.r.toFixed(2)} m${staged ? ' (steered past it)' : ''}`
        : pick
          ? 'MEASURED NOTHING — the goat could not be read or steered'
          : 'MEASURED NOTHING — no goat or no free-standing fence post in the place',
    )
    check(
      'that goat never comes inside the post (point 1419)',
      Number.isFinite(minGap) && minGap >= 0.3 - 0.02,
      Number.isFinite(minGap) ? `closest gap ${minGap.toFixed(3)} m (needs ≥ 0.280)` : 'MEASURED NOTHING',
    )
    if (atShutter) {
      const mid = { x: (atShutter.x + pick.post.x) / 2, z: (atShutter.z + pick.post.z) / 2 }
      const pose = await page.evaluate(({ mid, axis }) => {
        const p = window.__placePlayer
        if (!p) return null
        const pose = { x: p.x, z: p.z, yaw: p.yaw }
        // Look across the walk, so the goat's way round the post reads sideways.
        const dx = axis ? -axis.z : p.x - mid.x
        const dz = axis ? axis.x : p.z - mid.z
        const d = Math.hypot(dx, dz) || 1
        p.x = mid.x + (dx / d) * 4
        p.z = mid.z + (dz / d) * 4
        p.yaw = Math.atan2(-(mid.x - p.x), -(mid.z - p.z))
        return pose
      }, { mid, axis: staged?.axis ?? null })
      await nextFrames(2)
      const offscreen = await page.evaluate(({ goat, post }) => {
        const cam = window.__placeCamera
        if (!cam) return ['camera:missing']
        return [
          ['goat', goat.x, 0.5, goat.z],
          ['post', post.x, 0.5, post.z],
        ]
          .map(([name, x, y, z]) => {
            const v = new cam.position.constructor(x, y, z).project(cam)
            return Math.abs(v.x) <= 0.95 && Math.abs(v.y) <= 0.95 && v.z < 1 ? null : `${name}@(${v.x.toFixed(2)},${v.y.toFixed(2)})`
          })
          .filter(Boolean)
      }, { goat: atShutter, post: pick.post })
      check('goat and post both project inside the frame at the shutter (point 1419)', offscreen.length === 0, offscreen.join(' ') || 'both in view')
      await frame('1419-goat-round-post', {
        local: { x: mid.x, y: 0.5, z: mid.z },
        label: 'a goat stepping round a post',
      })
      await page.evaluate(
        ({ pose, i }) => {
          window.__placeGoatSteer?.(i, null)
          const p = window.__placePlayer
          if (!p || !pose) return
          p.x = pose.x
          p.z = pose.z
          p.yaw = pose.yaw
        },
        { pose, i: pick.i },
      )
    }
  }
}
// Point 300, slope footing: a silhouette on a dune must lie ON the incline —
// its body pitched over its own wheelbase, and each foot then seated on the
// ground under ITS OWN spot — so the planted foot touches the ground drawn
// under it instead of hovering above it. Measured as the vertical
// gap between the tracked foot and that ground, in units of the animal's own
// height, and specifically on the silhouettes standing on a genuinely SLOPED
// spot (front and back footing differ).
// It is measured as a SERIES, and where the slope actually is (point 412). The
// old check read ONE instant at maasai-village and passed while reporting
// `slope over the wheelbase [0.00 x4]` and `pitch [0.000 x4]`: the silhouettes
// there stand on the flat disc-horizon line, so the seating under test was a
// NO-OP in the measured frame — a verdict without its population, the same
// class as retrospective §3.47 one step on. Now many frames are sampled, the
// samples that stood on genuinely sloped ground are COUNTED, and a count of
// zero FAILS. `judgeFootingSeries` holds that decision and is pure-tested in
// scripts/verify/footingSeries.test.mjs.
if (section('panorama-slope-footing')) {
  // The TRACKED leg is only planted for half of each cycle, and a single sampled
  // instant can catch every silhouette mid-swing. Reading the feet in the SAME
  // evaluate as the test keeps the pose from changing between deciding and
  // measuring.
  const readFeet = () =>
    page.evaluate(() =>
      Object.values(window.__placePanoramaWildlifeInfo ?? {})
        .filter((w) => w.visible !== false && w.foot && w.stance)
        .map((w) => ({
          gap: w.footGap,
          h: w.worldHeight,
          slope: Math.abs((w.frontY ?? 0) - (w.backY ?? 0)),
          pitch: w.pitch,
          stretch: w.stretch,
        })),
    )
  const sampleSeries = async (frames) => {
    const out = []
    for (let f = 0; f < frames; f++) {
      out.push(...(await readFeet()))
      await nextFrames(2)
    }
    return out
  }
  const goTo = async (id) => {
    await page.evaluate((want) => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
      g.enterPlace(want)
    }, id)
    await page
      .waitForFunction((want) => window.__game.getState().placeId === want && !!window.__placeLayout, id, { timeout: 40000 })
      .catch(() => {})
    await page.waitForFunction(() => Object.keys(window.__placePanoramaWildlifeInfo ?? {}).length >= 3, null, { timeout: 25000 }).catch(() => {})
  }
  // Settlements whose backdrop relief RISES, measured: pedi-village puts every
  // stance sample on a slope (Drakensberg foothills), sidama-village and
  // capetown a smaller share. maasai-village, where this check used to run, and
  // berber-village both measure 0.000 across 150 samples — the flat disc line.
  // The first place that supplies a population is used; falling through them all
  // is itself a failure, never a quiet pass.
  const SLOPED_PLACES = ['pedi-village', 'sidama-village', 'capetown']
  let series = []
  let where = null
  for (const id of SLOPED_PLACES) {
    await goTo(id)
    series = await sampleSeries(30)
    where = id
    if (judgeFootingSeries(series).sloped >= MIN_SLOPED_SAMPLES) break
  }
  // The place goes in the DETAIL, never in the check NAME: the flake and
  // baseline classifiers match checks by name, and a name that moved with the
  // sampling place would read as a different check every run.
  const footing = judgeFootingSeries(series)
  check(
    'every planted panorama foot touches the ground drawn under it, on SLOPED ground (points 300/412)',
    footing.ok,
    `at ${where} — ${footing.detail}`,
  )
  const leaning = judgePitchSeries(series)
  check(
    'no panorama body leans past a stand-able incline, however steep the backdrop reads (points 300/412)',
    leaning.ok,
    `at ${where} — ${leaning.detail}`,
  )
  // Leave the scene in maasai-village, as a whole run always has; every later
  // section stages its own place.
  await goTo('maasai-village')
}

// --- Port skyline landmarks (design.md §4.4 Part C) ---------------------------
// Cape Town: Table Mountain stands as a flat-topped massif behind the town.
if (section('port-skylines')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    g.leavePlace()
    g.enterPlace('capetown')
  })
  await page
    .waitForFunction((want) => window.__game.getState().placeId === want && !!window.__placeLayout, 'capetown', { timeout: 30000 })
    .catch(() => {})
  await page.waitForTimeout(1200)
  const skyline = await page.evaluate(() => window.__placeSkyline)
  check('Cape Town mounts the Table Mountain skyline', skyline === 'table-mountain', `${skyline}`)
  await page.evaluate(() => {
    window.__game.getState().setJournalOpen(false)
    const p = window.__placePlayer
    p.x = 0
    p.z = window.__placeLayout.radius - 3
    p.yaw = 0
  })
  await page.waitForTimeout(600)
  await frame('96-capetown-table-mountain', { place: 'capetown', label: 'Cape Town under Table Mountain' })

  // Timbuktu: the Djinguereber mosque stands inside the town fabric, with a
  // collider (an oriented box like every rectangular building).
  await page.evaluate(() => {
    const g = window.__game.getState()
    g.leavePlace()
    g.enterPlace('timbuktu')
  })
  await page
    .waitForFunction((want) => window.__game.getState().placeId === want && !!window.__placeLayout, 'timbuktu', { timeout: 30000 })
    .catch(() => {})
  await page.waitForTimeout(1200)
  const mosque = await page.evaluate(() => {
    const d = window.__placeLayout.dwellings.find((dd) => dd.kind === 'mosque')
    return d ? { x: d.x, z: d.z, door: d.door } : null
  })
  check('Timbuktu builds the Djinguereber mosque', !!mosque, JSON.stringify(mosque))
  if (mosque) {
    await page.evaluate((m) => {
      window.__game.getState().setJournalOpen(false)
      const p = window.__placePlayer
      // Stand back from the door point (guaranteed free ground) facing the mosque.
      const dx = m.x - m.door[0]
      const dz = m.z - m.door[1]
      const dl = Math.hypot(dx, dz) || 1
      // Stand on the door approach (kept free by the layout rules), close
      // enough that no neighbouring house can block the view.
      p.x = m.door[0] - (dx / dl) * 5
      p.z = m.door[1] - (dz / dl) * 5
      p.pitch = 0 // level: the minaret is in frame from here (see the Cairo note)
      // Place-camera yaw 0 looks toward -Z, so aim with the +PI complement.
      p.yaw = Math.atan2(m.x - p.x, m.z - p.z) + Math.PI
    }, mosque)
    await page.waitForTimeout(600)
    await frame('97-timbuktu-djinguereber', { local: { x: mosque.x, z: mosque.z, y: 4 }, label: 'the Djinguereber mosque' })
  }
}

// --- Travel panorama capture (design.md §2.5, point 81) -----------------------
// Entering from the travel scene captures the REAL surroundings as the
// first-person horizon: at the riverside Nubian village the Nile must show as a
// directional water signal and an injected compass pillar proves the band
// direction-true, while a direct place->place enter (no travel scene) falls back
// to the geometry backdrop.
if (section('travel-panorama-capture')) {
  await goToPlace('maasai-village')
  const before = await page.evaluate(() => window.__placePanoramaActive ?? null)
  check('a direct enter without the travel scene falls back (no capture)', before === false, `active ${before}`)
  // Point 96 gate: in a whole run this leave happens AFTER several settlement
  // visits (cairo, maasai, pedi or sidama, capetown and timbuktu among
  // them; a single --section run stages none of them) — exactly the recipe that used to freeze the main thread 13-16 s on
  // synchronous shader re-links. With the module-singleton meshes/materials/
  // CSM the travel programs survive the place visits, so the transition must
  // stay fluid.
  // Point 548b: the longest painted-frame gap after this leave (whose own gap
  // point 96 binds) through the nubian ENTER below. The window holds the session's first (cold) capture in a
  // section run, whose synchronous pipeline compile lands on the approach in
  // play; it is bound by balance.panoramaCapture.enterStallBudgetMs.
  await page.evaluate(() => {
    // Each gap is charged to the phase active when it ended, so a red names
    // whether the leave, the capture, the teleport or the enter stalled.
    const rec = { max: 0, last: performance.now(), on: true, phase: 'leave', byPhase: {} }
    window.__enterStallRec = rec
    const tick = (t) => {
      if (!rec.on) return
      const gap = t - rec.last
      rec.max = Math.max(rec.max, gap)
      rec.byPhase[rec.phase] = Math.round(Math.max(rec.byPhase[rec.phase] ?? 0, gap))
      rec.last = t
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const leaveMs = await page.evaluate(async () => {
    const t0 = performance.now()
    window.__game.getState().leavePlace()
    await new Promise((resolve) => {
      const poll = () => {
        if (!window.__game.getState().placeId) requestAnimationFrame(() => resolve(null))
        else setTimeout(poll, 16)
      }
      poll()
    })
    return Math.round(performance.now() - t0)
  })
  check('leaving after several settlement visits stays fluid (point 96)', leaveMs < 3000, `${leaveMs} ms`)
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 15000 })
  // Point 227: the LEAVE capture (the traveller stands inside his own place's
  // approach ring on the first travel frames) must contain the surrounding
  // TERRAIN. It used to fire before the streamed chunk meshes mounted and
  // baked a terrainless band — only water sheets and landmarks — which a
  // re-entry then drew as a hard grey horizon line over the backdrop. The
  // capture is now gated on the committed chunk set, so the band's bottom
  // quarter (near ground at an inland village) must be opaque ground.
  {
    await page.evaluate(() => { window.__enterStallRec.phase = 'leave-capture' })
    await page.waitForFunction(() => window.__placePanorama?.placeId === 'maasai-village', null, { timeout: 45000 }).catch(() => {})
    await page.evaluate(() => { window.__enterStallRec.phase = 'travel' })
    const leaveBand = await page.evaluate(async () => {
      if (window.__placePanorama?.placeId !== 'maasai-village' || !window.__panoCaptureForDump) return null
      const url = await window.__panoCaptureForDump()
      const img = new Image()
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
        img.src = url
      })
      const cnv = document.createElement('canvas')
      cnv.width = img.width
      cnv.height = img.height
      const ctx = cnv.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const all = ctx.getImageData(0, 0, img.width, img.height).data
      let any = 0
      for (let i = 3; i < all.length; i += 4) if (all[i] > 200) any++
      const data = ctx.getImageData(0, Math.floor(img.height * 0.75), img.width, Math.floor(img.height * 0.25)).data
      let opaque = 0
      const total = data.length / 4
      for (let i = 0; i < total; i++) if (data[i * 4 + 3] > 200) opaque++
      return { frac: opaque / total, opaqueAny: any / (all.length / 4), url }
    })
    // Point 523: keep the leave band as a picture for the eye, not only a number.
    if (leaveBand?.url) {
      mkdirSync('local/verify-measure', { recursive: true })
      writeFileSync(`local/verify-measure/523-leave-band-${VERIFY_GL}.png`, Buffer.from(leaveBand.url.split(',')[1], 'base64'))
    }
    // Point 387 — red on `main` at "bottom-quarter opaque 0.000", i.e. NOTHING
    // opaque in the band at all. VERDICT: the PRODUCT was wrong, and neither the
    // bar nor the staging. The band really was empty: point 545 found the shot
    // compiling its pipelines asynchronously (0 of 92 objects ready at the
    // shutter, 0 draw calls) and all four sectors covering the whole band
    // because a per-sector renderer viewport is ignored when drawing into a
    // render target. Both are fixed in panoramaCapture.ts; the bar of 0.7 is
    // UNCHANGED.
    // MEASURED 07.08.2026, quiet machine: 1.000 on WebGL 2 and 1.000 on WebGPU —
    // the near ground fills the band's bottom quarter completely, so this
    // criterion is nowhere near its own edge either.
    // Point 523: an all-transparent capture fails as EMPTY, never as a miss
    // of the 0.7 bar (pure proof: panorama-capture-verdict.test.mjs).
    const leaveVerdict = leaveCaptureVerdict(leaveBand)
    check('the leave capture bakes the surrounding terrain into the band (point 227)', leaveVerdict.ok, leaveVerdict.detail)
  }
  // Compass probe (point 90): a magenta pillar is injected due WEST of the
  // capture point for exactly this capture — seed-independent orientation
  // proof (real water shifts with each seed's dune cover).
  // Point 523 checked the suspicion that hasPanoramaCapture short-circuits this
  // re-capture: REFUTED at the code. panoramaCapture.ts caches ONE capture
  // (`current`), which the maasai leave capture above holds, so nubian-village
  // has none and the probe enters a capture really taken.
  await page.evaluate(() => { window.__panoProbeOffset = { dx: -8, dz: 0 } })
  await page.waitForTimeout(2500) // travel scene mounts, frame loop runs
  await page.evaluate(() => { delete window.__placePanorama }) // fresh capture signal
  await page.evaluate(() => { window.__enterStallRec.phase = 'approach'; window.__game.getState().debugJumpTo(21.8, 31.65) }) // approach ring
  // Wait for the CAPTURE ITSELF (the async readback hook names the place) —
  // under full-suite load the frame loop may need many seconds for it.
  await page.waitForFunction(() => window.__placePanorama?.placeId === 'nubian-village', null, { timeout: 45000 }).catch(() => {})
  await page.evaluate(() => { window.__enterStallRec.phase = 'enter'; window.__game.getState().enterPlace('nubian-village') })
  await page.waitForFunction(() => window.__game.getState().placeId === 'nubian-village' && !!window.__placePlayer, null, { timeout: 30000 })
  {
    const stall = await page.evaluate(() => {
      const rec = window.__enterStallRec
      rec.on = false
      // The 'leave' gap is point 96's (bound above); this budget binds the rest.
      const bound = Object.entries(rec.byPhase).filter(([phase]) => phase !== 'leave').map(([, ms]) => ms)
      return { maxMs: Math.max(0, ...bound), byPhase: rec.byPhase, budgetMs: window.__balance.panoramaCapture.enterStallBudgetMs }
    })
    check(
      'entering a settlement from travel stays within the stall budget, first capture included (point 548)',
      stall.maxMs <= stall.budgetMs,
      `longest frame gap after the leave ${stall.maxMs} ms, budget ${stall.budgetMs} ms, by phase ${JSON.stringify(stall.byPhase)}`,
    )
  }
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await page.waitForTimeout(2000)
  const pano = await page.evaluate(() => ({
    active: window.__placePanoramaActive ?? false,
    fractions: window.__placePanorama?.waterFractions ?? null,
  }))
  check('entering from the travel scene shows the captured panorama', pano.active === true, JSON.stringify(pano))
  // Points 92/181: with a capture active the silhouettes must still stand on
  // DRAWN ground. Anchoring them to the band's horizon-at-infinity (a hard
  // EYE_HEIGHT constant) put nothing under their feet — the town's ground disc
  // and the backdrop relief end below that line and the band showed through the
  // gap, so the animals hung in the sky. The ray probe measures the rendered
  // scene, which the old |y − EYE_HEIGHT| comparison never could.
  await page.waitForFunction(() => Object.keys(window.__placePanoramaWildlifeInfo ?? {}).length >= 3, null, { timeout: 15000 }).catch(() => {})
  await probeSilhouetteFooting(page, check, 'nubian-village (capture active)')
  const f = pano.fractions
  // The Nile must show as a clearly DIRECTIONAL water signal: real water
  // pixels overall with one leading sector (no sector is required to be dry;
  // which way the river bends around the village depends on the run's
  // camera height over the bank dunes — the geography itself is fixed).
  // Water present with a leading sector; the strict east-west proof lives in
  // the rendered-pixel check below. Point 1502: the bar is calibrated from
  // recorded totals and an all-zero band fails by name (nileVerdict).
  const nile = nileVerdict(f)
  check('the Nile shows as a water signal in the band', nile.ok, nile.detail)
  await page.evaluate(() => { const p = window.__placePlayer; p.x = 0; p.z = 0; p.yaw = 0; p.pitch = 0.02 })
  await page.waitForTimeout(700)
  await frame('99-travel-panorama', { place: 'nubian-village', label: 'the surroundings panorama' })

  // Magenta-pillar orientation proof: the probe stood due west of the
  // capture point, so its colour must show looking WEST and not EAST.
  const countMagenta = async () => {
    const buf = await capturePixels(page, 'panorama magenta-pillar orientation')
    const crop = await sharp(buf).extract({ left: 100, top: 250, width: 1240, height: 380 }).raw().toBuffer({ resolveWithObject: true })
    const { data, info } = crop
    let hit = 0
    for (let i = 0; i < info.width * info.height; i++) {
      const r = data[i * info.channels]
      const g = data[i * info.channels + 1]
      const b = data[i * info.channels + 2]
      if (r > 150 && b > 150 && g < 90) hit++
    }
    return hit
  }
  // Condition-based probing: poll until the pillar shows (west) or the
  // window ends (east must stay under a tenth of west) — fixed sleeps starve
  // under load.
  const magentaPx = async (yaw, pollMs) => {
    await page.evaluate((y) => { const p = window.__placePlayer; p.x = 0; p.z = 0; p.yaw = y; p.pitch = 0.02 }, yaw)
    const deadline = Date.now() + pollMs
    let best = 0
    do {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 120))))
      best = Math.max(best, await countMagenta())
      if (best > 200) break
    } while (Date.now() < deadline)
    return best
  }
  const westProbe = await magentaPx(Math.PI / 2, 20000)
  const eastProbe = await magentaPx(-Math.PI / 2, 2500)
  await page.evaluate(() => { delete window.__panoProbeOffset })
  // Point 387 — red on `main` at "west 0px, east 0px". BOTH probes read zero, so
  // the check was never reporting a MIRRORED band; it was reporting a BLANK one.
  // VERDICT: the PRODUCT was wrong — the same empty-capture defect as the leave
  // check above, fixed in panoramaCapture.ts by point 545 (synchronous pipeline
  // compile at the shutter, one square shot per sector copied into its own
  // column). The bar of 200 px, and the 10:1 west-over-east ratio, are UNCHANGED.
  // MEASURED 07.08.2026, quiet machine: west 34418 px / east 0 px on WebGL 2 and
  // west 54236 px / east 0 px on WebGPU. The west readings differ by backend
  // (different pillar coverage at the same aim), but both are two orders of
  // magnitude above the bar with the east side at exactly zero.
  // Point 523: a blank band fails as EMPTY and a mirrored one as INVERTED
  // (pure proof: panorama-capture-verdict.test.mjs).
  const compass = compassVerdict(westProbe, eastProbe)
  check('the band is compass-true: a probe placed due west shows west, not east', compass.ok, compass.detail)
}

// --- Silhouette footing in Cairo, capture active (point 181) -------------------
// The REPORTED case: Cairo carries the Giza skyline and its captured band shows
// the pyramids and the Nile below the horizon line, so a silhouette anchored to
// that line hung in the sky over a pyramid flank. Re-enter Cairo out of the
// travel scene — the only way to get a live capture — and probe the footing.
if (section('cairo-silhouette-footing')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 45000 })
  await page.evaluate(() => window.__game.getState().debugJumpTo(30.05, 31.55)) // Cairo's approach ring
  await page.waitForFunction(() => window.__placePanorama?.placeId === 'cairo', null, { timeout: 60000 }).catch(() => {})
  await page.evaluate(() => window.__game.getState().enterPlace('cairo'))
  await page.waitForFunction(() => window.__game.getState().placeId === 'cairo' && !!window.__placePlayer, null, { timeout: 30000 })
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await page.waitForTimeout(2500)
  const capActive = await page.evaluate(() => window.__placePanoramaActive ?? false)
  check('re-entering Cairo from the travel scene shows the captured band', capActive === true, `active ${capActive}`)
  await page.waitForFunction(() => Object.keys(window.__placePanoramaWildlifeInfo ?? {}).length >= 3, null, { timeout: 15000 }).catch(() => {})
  await probeSilhouetteFooting(page, check, 'cairo (capture active, Giza skyline)')
  // Human-viewable evidence: aim at a silhouette and shoot it against the band.
  const aimedAt = await page.evaluate(() => {
    const it = Object.values(window.__placePanoramaWildlifeInfo ?? {}).filter((w) => w.visible)[0]
    if (!it) return null
    const p = window.__placePlayer
    const r = (window.__placeLayout?.radius ?? 40) * 0.9
    const d = Math.hypot(it.x, it.z) || 1
    p.x = (it.x / d) * r
    p.z = (it.z / d) * r
    p.pitch = 0
    p.yaw = Math.atan2(-(it.x - p.x), -(it.z - p.z))
    return { x: it.x, z: it.z, y: it.y }
  })
  await page.waitForTimeout(800)
  // The silhouette itself is the subject — it stands far past the walkable disc,
  // so its own reported height is what has to be projected, not the ground.
  await frame(
    '136-cairo-silhouette-footing',
    aimedAt ? { local: aimedAt, label: 'the panorama silhouette on its ground line' } : { place: 'cairo', label: 'the Cairo panorama (no silhouette to aim at)' },
  )
  await page.evaluate(() => {
    const p = window.__placePlayer
    p.x = 0
    p.z = 0
  })
}

// --- Sphinx at travel scale (design.md §4.4, point 91) -------------------------
// The Giza field's Sphinx is a modelled couchant lion now; screenshot it from
// the travel camera just south of the field (the skyline-scale view is shot
// 100 above).
if (section('sphinx-travel')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 45000 })
  await page.evaluate(() => {
    window.__game.getState().setJournalOpen(false)
    window.__ui.getState().setTravelZoom(0.25) // closest zoom, sphinx readable
    window.__game.getState().debugJumpTo(29.955, 30.67) // just south-east of the field
  })
  await page.waitForTimeout(2500) // travel scene settles, landmark chunk streams in
  const giza = await page.evaluate(() => window.__culturalLandmarks)
  check('the Giza field (with the Sphinx) is mounted at travel scale', !!giza?.ids?.includes('giza'), JSON.stringify(giza))
  // Giza's own position (the marker jumped to in the block below), not the
  // standpoint: the frame claims the field, so the field must be in the picture.
  await frame('103-giza-sphinx-travel', { world: { lat: 29.98, lon: 30.59 }, label: 'the Giza field with the Sphinx' })
  // Point 315 (owner picture check 11.11.2026): no pale patch. Per pixel of the
  // Sphinx (mask capture), the frame as drawn against the same pixel with the
  // Sphinx hidden (the travel ground behind it): a pixel that is lighter AND
  // less saturated than the ground there is the pale-cream-patch signature.
  {
    const L = await sphinxLayers('__gizaTravelSphinx')
    if (!L) check('the bird\'s-eye Sphinx exposes its picture probe', false, 'no __gizaTravelSphinx')
    else {
      const { probe, k, W, isMask, px, drawn, hidden } = L
      const x0 = Math.max(0, Math.floor(probe.box.minX * k) - 4)
      const x1 = Math.min(W - 1, Math.ceil(probe.box.maxX * k) + 4)
      const y0 = Math.max(0, Math.floor(probe.box.minY * k) - 4)
      const y1 = Math.min(L.H - 1, Math.ceil(probe.box.maxY * k) + 4)
      const pixels = []
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * W + x
          if (isMask(i)) pixels.push({ drawn: px(drawn, i), hidden: px(hidden, i) })
        }
      }
      const t = judgeTravelSphinx(pixels)
      const detail = `${t.n} Sphinx px in box ${x0}-${x1} x ${y0}-${y1}; drawn-vs-ground contrast ${t.meanContrast.toFixed(1)} (changed ${(100 * t.changedShare).toFixed(0)} %); pale ${t.pale} (${((100 * t.pale) / Math.max(1, t.n)).toFixed(1)} %); mean luminance Sphinx ${t.lumDrawn.toFixed(1)} vs ground behind ${t.lumGround.toFixed(1)}`
      check('the bird\'s-eye Sphinx is visible in the frame (>= 150 px, drawn distinctly from the ground behind)', t.visible, detail)
      check('the bird\'s-eye Sphinx draws no pale patch over the ground (< 5 % of its pixels lighter and greyer than the ground behind)',
        t.noPale, detail)
    }
  }
  await page.evaluate(() => window.__ui.getState().setTravelZoom(0.5))
}

// --- Walkable Giza monument site (design.md §4.4, point 273) -------------------
// Jump onto the Giza marker so the "Space to enter" hint arms, confirm entry
// with the Space use key, then check that the three great pyramids and the
// sand-buried Sphinx render as collidable masses on the walkable plateau —
// with a screenshot standing back from the cluster.
if (section('giza-site')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 45000 })
  // Giza's river-cleared position (src/world/geo.ts). Jumping onto the marker
  // arms the enter hint; a Space press then confirms entry (design.md §2.3).
  await page.evaluate(() => window.__game.getState().debugJumpTo(29.98, 30.59))
  await page.waitForFunction(() => window.__ui.getState().enterPlaceId === 'giza', null, { timeout: 15000 })
  const gizaPrompt = await page.evaluate(() => window.__ui.getState().prompt ?? '')
  check('the enter hint arms and names Giza (discovered, localized)', /Giza|Gizeh/.test(gizaPrompt), gizaPrompt)
  // Wait for the approach capture (points 227/335): the band may only be shot
  // once the terrain ring around the capture point is committed, so entering
  // before it lands would leave the monument on the geometry backdrop and make
  // the horizon check below vacuous.
  await page.waitForFunction(() => window.__placePanorama?.placeId === 'giza', null, { timeout: 60000 }).catch(() => {})
  // Re-set the live position right before the press (Space re-derives from it).
  await page.evaluate(() => window.__game.getState().debugJumpTo(29.98, 30.59))
  await page.keyboard.press('Space')
  await page.waitForFunction(
    () => window.__game.getState().placeId === 'giza' && !!window.__placeLayout && !!window.__placeMonuments,
    null,
    { timeout: 30000 },
  )
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await waitForStable(page)
  const site = await page.evaluate(() => ({
    mode: window.__game.getState().mode,
    monuments: window.__placeMonuments,
    colliders: window.__placeLayout?.colliders?.length ?? 0,
    interactives: window.__placeLayout?.interactives?.length ?? 0,
  }))
  check('Space enters the walkable Giza site', site.mode === 'place', JSON.stringify({ mode: site.mode }))
  check(
    'the three great pyramids and the buried Sphinx render',
    site.monuments?.pyramids === 3 && site.monuments?.sphinxBuried === true,
    JSON.stringify(site.monuments),
  )
  check(
    'the monuments are collidable and the site has no trade and no chief',
    site.colliders >= 4 && site.interactives === 0,
    JSON.stringify({ colliders: site.colliders, interactives: site.interactives }),
  )
  // Stand at the arrival standpoint, look north over the cluster, and shoot.
  // The APPROACH distance, not the radius (point 390 widened the disc for the
  // desert; the view of the pyramid row must not widen with it).
  await page.evaluate(() => {
    const p = window.__placePlayer
    p.x = window.__placeLayout?.spawnX ?? 0
    p.z = window.__placeLayout?.spawnZ ?? 50
    p.yaw = 0 // yaw 0 faces −Z (north), toward the pyramids
  })
  await page.waitForTimeout(1000)
  const siteBuf = await frame('139-giza-walkable-site', { place: 'giza', label: 'the walkable Giza plateau' })

  // Point 273: the plateau must read as warm DESERT SAND, not a pale, cool,
  // wavy parchment. Sample the near foreground (the bottom-centre strip, always
  // ground) and assert the mean is a warm sand tone: clearly warm (r > g > b, a
  // real r−b spread) and not the washed-out pale grey the old port-earth ground
  // showed on the open disc.
  if (siteBuf) {
    const meta = await sharp(siteBuf).metadata()
    const W = meta.width
    const H = meta.height
    const cw = Math.round(W * 0.4)
    const { data, info } = await sharp(siteBuf)
      .extract({
        left: Math.round(W / 2 - cw / 2),
        top: Math.round(H * 0.84),
        width: cw,
        height: Math.round(H * 0.12),
      })
      .raw()
      .toBuffer({ resolveWithObject: true })
    let rs = 0
    let gs = 0
    let bs = 0
    const n = info.width * info.height
    for (let i = 0; i < n; i++) {
      rs += data[i * info.channels]
      gs += data[i * info.channels + 1]
      bs += data[i * info.channels + 2]
    }
    const r = rs / n
    const g = gs / n
    const b = bs / n
    check(
      'the walkable Giza ground reads as warm desert sand (point 273)',
      r > g && g > b && r - b > 22 && r > 120,
      `mean ground rgb ${r.toFixed(0)}/${g.toFixed(0)}/${b.toFixed(0)}`,
    )
  }

  // Point 335: no FOREIGN flat band across the horizon. The reported picture
  // showed a long grey/silver strip along the horizon line, with the desert's
  // own dunes and ridge visible above AND below it. The monument is a late
  // third place kind, so first pin that it takes the band path at all.
  {
    const bandActive = await page.evaluate(() => window.__placePanoramaActive ?? false)
    check(
      'the monument site shows its captured travel band like any settlement (point 335)',
      bandActive === true,
      `band active ${bandActive}`,
    )

    // The gate, measured per PIXEL ROW on the artefact that carries the defect.
    //
    // What made the strip foreign was a HOLE: the capture reached 900 wu while
    // the travel scene streams terrain to ~144, and the sea plane / river
    // ribbons / lake sheets have no such bound — so a column of the band ran
    // terrain, then NOTHING (the far field past the window), then a lone water
    // sheet floating at the top. Drawn over the geometry backdrop that hole let
    // the backdrop's relief through above and below the sheet, which is exactly
    // the reported picture. A column of real surroundings can never do that:
    // ground is contiguous from the horizon down, so every opaque run is ONE
    // run. Counting columns whose opaque rows are split by a transparent gap
    // therefore isolates the defect with no assumed tone, row or distance.
    //
    // (The frame-level reading — a flat non-ground strip sandwiched between
    // ground — cannot be the gate: east of Giza the world really does put the
    // Red Sea and the trimmed Arabian shelf on the horizon, and that reads the
    // same way while being the surroundings the band is meant to show.)
    const bandGaps = await page.evaluate(async () => {
      if (!window.__panoCaptureForDump) return null
      const url = await window.__panoCaptureForDump()
      const img = new Image()
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
        img.src = url
      })
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const d = ctx.getImageData(0, 0, c.width, c.height).data
      const OPAQUE = 40
      let split = 0
      let worst = 0
      for (let x = 0; x < c.width; x++) {
        let first = -1
        let last = -1
        for (let y = 0; y < c.height; y++) {
          if (d[(y * c.width + x) * 4 + 3] > OPAQUE) {
            if (first < 0) first = y
            last = y
          }
        }
        if (first < 0) continue
        let clear = 0
        for (let y = first; y <= last; y++) if (d[(y * c.width + x) * 4 + 3] <= OPAQUE) clear++
        if (clear > 0) {
          split++
          if (clear > worst) worst = clear
        }
      }
      return { width: c.width, splitColumns: split, worstGapRows: worst }
    })
    // Measured before the bound: with the capture reaching 900 wu the band
    // split 231/3072 of Giza's columns (and 168/3072 of Cairo's — the defect was
    // never Giza-only, just most visible on an open plateau), gaps up to 11 rows;
    // bounded to the committed ring it splits none, and a settlement's worst is
    // 3 columns of one-row silhouette antialiasing.
    check(
      'the Giza band holds no floating strip over a hole in the surroundings (point 335)',
      bandGaps !== null && bandGaps.splitColumns / bandGaps.width < 0.02,
      bandGaps === null ? 'no capture to read' : `${bandGaps.splitColumns}/${bandGaps.width} columns split, worst gap ${bandGaps.worstGapRows} rows`,
    )

    // Point 381: the seam between the walkable ground and the §2.5 panorama
    // must be CLOSED. The reported picture had the plateau end in a hard
    // straight edge and give way to the captured band's low rows and the sky
    // behind them — because the geometry backdrop sank up to 6 units below the
    // ground plane just past the disc rim and never rose back into the eye's
    // grazing line inside its own reach.
    //
    // Read the rendered scene, not the formula: from each standpoint sweep the
    // elevation upward through the horizon and record which surface the frame
    // draws. A closed horizon reads ground-disc → landscape-backdrop → band/sky.
    // A torn one steps straight from the disc to the band or to nothing, which
    // is what this asserts against. Standpoints include the rim, where the
    // grazing line is shallowest and the tear was worst.
    {
      const siteR = await page.evaluate(() => window.__placeLayout?.radius ?? 60)
      const seamBad = []
      let seamProbed = 0
      for (const stand of [
        [0, 0],
        [0, siteR * 0.8],
        [siteR * 0.8, 0],
      ]) {
        await page.evaluate(([x, z]) => {
          const p = window.__placePlayer
          p.x = x
          p.z = z
          p.pitch = 0
        }, stand)
        // Let the camera follow the teleport: the ray probe casts from IT.
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
        const res = await page.evaluate(() => {
          const cam = window.__placeCamera
          const bad = []
          let probed = 0
          for (let ai = 0; ai < 24; ai++) {
            const yaw = (ai / 24) * Math.PI * 2
            const seq = []
            for (let i = 0; i <= 60; i++) {
              const t = ((-6 + i * 0.1) * Math.PI) / 180
              const dx = -Math.sin(yaw) * Math.cos(t)
              const dz = -Math.cos(yaw) * Math.cos(t)
              const dy = Math.sin(t)
              const L = 3500
              const h = window.__placeRayHit(cam.position.x + dx * L, cam.position.y + dy * L, cam.position.z + dz * L)
              const name = h.hitDistance == null ? 'nothing' : h.hitName
              if (seq[seq.length - 1] !== name) seq.push(name)
            }
            probed++
            const disc = seq.indexOf('ground-disc')
            if (disc < 0) continue // a building or monument fills this bearing
            const next = seq[disc + 1]
            if (next === 'panorama-band' || next === 'nothing' || next === undefined) {
              bad.push({ yawDeg: Math.round((yaw * 180) / Math.PI), seq })
            }
          }
          return { probed, bad }
        })
        seamProbed += res.probed
        for (const b of res.bad) seamBad.push({ stand, ...b })
      }
      check(
        'the walkable ground meets the panorama with no torn horizon (point 381)',
        seamProbed > 0 && seamBad.length === 0,
        `${seamProbed} bearings probed, ${seamBad.length} torn${seamBad.length ? ' — ' + JSON.stringify(seamBad.slice(0, 3)) : ''}`,
      )
    }

    // Human-viewable evidence from two standpoints on the site.
    const radius = await page.evaluate(() => window.__placeLayout?.radius ?? 60)
    // South rim, then east rim.
    const posts = [
      [0, radius * 0.75, Math.PI / 2],
      [radius * 0.7, 0, Math.PI],
    ]
    let shot = 0
    for (const [px, pz, yaw] of posts) {
      await page.evaluate(
        ([x, z, y]) => {
          const p = window.__placePlayer
          p.x = x
          p.z = z
          p.yaw = y
          p.pitch = 0
        },
        [px, pz, yaw],
      )
      await page.waitForTimeout(600)
      shot++
      await frame(`141-giza-horizon-${shot}`, { place: 'giza', label: 'the Giza horizon from the site rim' })
    }

    // Point 390: the walkable sand must reach to where the PICTURE stops
    // offering ground. The desert around the plateau runs unbroken to the
    // horizon, so the old 60 m disc ended the world ~18 m past the outermost
    // mass — the player met an invisible wall (or was thrown back to the
    // bird's-eye view) while standing on the same sand that kept going.
    //
    // The exact radius is pinned in the Vitest layer (it is DERIVED from the
    // §2.5 band); here only the live shape is asserted, plus the picture from
    // the two standpoints the point asks for.
    {
      // Settle on the app's OWN clock (rendered frames), never a wall-clock
      // sleep: the camera follows the teleport on the next frame and the
      // temporal resolve needs a few more.
      const settleFrames = (n) =>
        page.evaluate(
          (k) =>
            new Promise((res) => {
              let i = 0
              const tick = () => (++i >= k ? res(true) : requestAnimationFrame(tick))
              requestAnimationFrame(tick)
            }),
          n,
        )
      const geo = await page.evaluate(() => ({
        radius: window.__placeLayout?.radius ?? 0,
        spawnZ: window.__placeLayout?.spawnZ ?? 0,
      }))
      check(
        'the Giza disc carries the open-plain radius and its own arrival distance (point 390)',
        geo.radius > 90 && geo.spawnZ > 0 && geo.spawnZ < geo.radius - 20,
        JSON.stringify(geo),
      )
      // At the walkable LIMIT the frame must still draw ground running outward:
      // disc first, then the geometry backdrop — never the band or nothing.
      // This is the standpoint the old disc turned into a wall in open sand.
      await page.evaluate((r) => {
        const p = window.__placePlayer
        p.x = 0
        p.z = r - 2
        p.yaw = Math.PI // yaw π faces +Z (south), straight out of the site
        p.pitch = 0
      }, geo.radius)
      await settleFrames(4)
      const edgeGround = await page.evaluate(() => {
        const cam = window.__placeCamera
        const seq = []
        for (let i = 0; i <= 60; i++) {
          const t = ((-6 + i * 0.1) * Math.PI) / 180
          const L = 3500
          const h = window.__placeRayHit(
            cam.position.x,
            cam.position.y + Math.sin(t) * L,
            cam.position.z + Math.cos(t) * L,
          )
          const name = h.hitDistance == null ? 'nothing' : h.hitName
          if (seq[seq.length - 1] !== name) seq.push(name)
        }
        return seq
      })
      const discAt = edgeGround.indexOf('ground-disc')
      check(
        'from the walkable edge the ground runs on to the backdrop (point 390)',
        discAt >= 0 && edgeGround[discAt + 1] === 'landscape-backdrop',
        JSON.stringify(edgeGround),
      )
      await settleFrames(30)
      await frame('390-giza-sand-edge', { place: 'giza', label: 'the open sand seen from the walkable edge' })
      // And from the monument row itself, looking out over the sand the player
      // may now cross. NOT from (0, 0): Khafre stands there (gizaSite.ts), so a
      // camera at the site's geometric centre sits INSIDE the pyramid and the
      // frame came out as a dark slit — a picture that did not show what its
      // name claimed. The standpoint is the open sand just south of the row.
      // (10, 45): south-east of Khafre's plinth since the masses were drawn at
      // monumental scale (design.md §4.4), clear of the Sphinx's drift.
      await page.evaluate(() => {
        const p = window.__placePlayer
        p.x = 10
        p.z = 45
        p.yaw = Math.PI
        p.pitch = 0
      })
      await settleFrames(30)
      await frame('390-giza-sand-open', { place: 'giza', label: 'the open sand seen from beside the monument row' })
    }
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// --- The walkable Abu Simbel site (point 379, design.md §4.4) ---------------
// Same entry as Giza: sighted, on the marker, Space enters; the temples are
// collidable and the site has no trade. Two frames from the arrival point.
if (section('abu-simbel-site')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 45000 })
  const abu = await page.evaluate(async () => {
    const { placeById } = await import('/src/world/geo.ts')
    const p = placeById('abu-simbel')
    const g = window.__game
    g.setState({ landmarksSeen: [...g.getState().landmarksSeen, 'abu-simbel'] })
    g.getState().debugJumpTo(p.lat, p.lon)
    return { lat: p.lat, lon: p.lon }
  })
  await page.waitForFunction(() => window.__ui.getState().enterPlaceId === 'abu-simbel', null, { timeout: 15000 })
  const abuPrompt = await page.evaluate(() => window.__ui.getState().prompt ?? '')
  check('the enter hint arms and names Abu Simbel once sighted', /Abu Simbel/.test(abuPrompt), abuPrompt)
  await page.evaluate((s) => window.__game.getState().debugJumpTo(s.lat, s.lon), abu)
  await page.keyboard.press('Space')
  await page.waitForFunction(
    () => window.__game.getState().placeId === 'abu-simbel' && !!window.__placeLayout,
    null,
    { timeout: 30000 },
  )
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await waitForStable(page)
  const abuSite = await page.evaluate(async () => {
    const { GREAT_COLOSSI, THRONE_DEPTH, cliffToSite } = await import('/src/scenes/place/abuSimbelSite.ts')
    const { standingClear, WALKER_RADIUS } = await import('/src/scenes/place/collision.ts')
    const layout = window.__placeLayout
    // A walker standing on each colossus's lap must be refused by the live layout.
    const colossiBlocked = GREAT_COLOSSI.filter((c) => {
      const p = cliffToSite(c.u, THRONE_DEPTH / 2)
      return !standingClear(layout?.colliders ?? [], p.x, p.z, WALKER_RADIUS)
    }).length
    return {
      mode: window.__game.getState().mode,
      colossiBlocked,
      interactives: layout?.interactives?.length ?? 0,
    }
  })
  check(
    'Space enters the walkable Abu Simbel site: every colossus blocks, no trade, no chief',
    abuSite.mode === 'place' && abuSite.colossiBlocked === 4 && abuSite.interactives === 0,
    JSON.stringify(abuSite),
  )
  for (const [name, yaw, label] of [
    ['379-abu-simbel-site-north', 0, 'the rock temples seen north from the arrival point'],
    ['379-abu-simbel-site-facades', Math.PI / 4, 'the Great Temple facade and its four colossi'],
  ]) {
    await page.evaluate((y) => {
      const p = window.__placePlayer
      p.x = window.__placeLayout?.spawnX ?? 0
      p.z = window.__placeLayout?.spawnZ ?? 50
      p.yaw = y
      p.pitch = 0
    }, yaw)
    await waitForStable(page)
    await frame(name, { place: 'abu-simbel', label })
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// --- The monumental first-person scale at Giza (design.md §4.4) --------------
// Three standpoints, both backends: at the foot of Khufu's south face looking
// level north (the apex must stand far above the frame top), from the arrival
// point with all three masses in one frame, and beside the Sphinx with the row
// behind it. The bird's-eye landmark and the Cairo skyline are sections
// `sphinx-travel` and `giza-skyline`; they must be unchanged.
if (section('giza-scale')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await goToPlace('giza')
  await page.waitForFunction(() => window.__game.getState().placeId === 'giza' && !!window.__placeMonuments?.pyramidSites,
    null, { timeout: 30000 })
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  const m = await page.evaluate(() => window.__placeMonuments)
  const spawn = await page.evaluate(() => ({ x: window.__placeLayout?.spawnX ?? 0, z: window.__placeLayout?.spawnZ ?? 0 }))
  const byId = Object.fromEntries(m.pyramidSites.map((p) => [p.id, p]))
  const standAt = (x, z, tx, tz, pitch = 0) =>
    page.evaluate(
      ({ x, z, tx, tz, pitch }) => {
        const p = window.__placePlayer
        p.x = x
        p.z = z
        p.yaw = Math.atan2(tx - x, tz - z) + Math.PI
        p.pitch = pitch
      },
      { x, z, tx, tz, pitch },
    )
  // Where a world point lands in the live camera's frame (NDC), and the eye.
  const project = (pt) =>
    page.evaluate(({ x, y, z }) => {
      const cam = window.__placeCamera
      cam.updateMatrixWorld()
      const v = cam.position.clone().set(x, y, z).project(cam)
      return { x: v.x, y: v.y, z: v.z }
    }, pt)
  const k = byId.khufu
  await standAt(k.x, k.z + k.foot + 1.2, k.x, k.z, 0)
  await waitForStable(page)
  const kApex = await project({ x: k.x, y: k.apex, z: k.z })
  check('from the foot of Khufu the apex stands far above the frame top', kApex.z < 1 && kApex.y > 1.5, JSON.stringify(kApex))
  // The level view is face only; the picture stands near the south-east corner
  // and looks up, so the edge rising out of frame against the sky reads as scale.
  const ex = k.x + k.foot * 0.8
  await standAt(ex, k.z + k.foot + 8, ex, k.z, 0.2)
  await waitForStable(page)
  const kApexUp = await project({ x: k.x, y: k.apex, z: k.z })
  check('looking up from the foot of Khufu the apex is still out of frame', kApexUp.z < 1 && kApexUp.y > 1, JSON.stringify(kApexUp))
  await frame(shot('391-giza-khufu-base'), { local: { x: ex, y: k.apex * 0.2, z: k.z + k.foot * 0.8 }, label: 'the foot of the Great Pyramid, looking up its south face' })

  const mid = m.pyramidSites.reduce((a, p) => ({ x: a.x + p.x / 3, z: a.z + p.z / 3 }), { x: 0, z: 0 })
  // The arrival view itself: at the spawn, facing north, glancing up.
  await standAt(spawn.x, spawn.z, spawn.x, spawn.z - 1, 0.12)
  await waitForStable(page)
  const apexes = await Promise.all(m.pyramidSites.map((p) => project({ x: p.x, y: p.apex, z: p.z })))
  check('from the arrival point all three apexes fall inside the frame', apexes.every((a) => a.z < 1 && Math.abs(a.x) < 1 && Math.abs(a.y) < 1), JSON.stringify(apexes))
  // In the frame is not in sight: the eye-to-apex ray (just below each summit)
  // must not pass through another mass, each taken conservatively as a square
  // pyramid of its whole drawn foot rising to its apex.
  const eye = await page.evaluate(() => window.__placeCamera.position.toArray())
  const hidden = []
  for (const p of m.pyramidSites) {
    const t0 = [p.x, p.apex - 0.5, p.z]
    for (let t = 0.02; t < 0.98; t += 0.005) {
      const [x, y, z] = [0, 1, 2].map((i) => eye[i] + (t0[i] - eye[i]) * t)
      for (const q of m.pyramidSites) {
        if (q === p || y >= q.apex) continue
        if (Math.max(Math.abs(x - q.x), Math.abs(z - q.z)) <= q.foot * (1 - y / q.apex)) hidden.push(`${p.id} behind ${q.id}`)
      }
    }
  }
  check('from the arrival point no apex is hidden behind another pyramid', hidden.length === 0, JSON.stringify([...new Set(hidden)]))
  await frame(shot('391-giza-all-three'), { local: { x: mid.x, y: 10, z: mid.z }, label: 'the three great pyramids from the arrival point, facing north' })

  const sx = m.sphinx
  await standAt(sx.x + 1.4 * sx.length, sx.z + 0.9 * sx.length, sx.x, sx.z, 0.05)
  await waitForStable(page)
  await frame(shot('391-giza-at-sphinx'), { local: { x: sx.x, y: 0.15 * sx.length, z: sx.z }, label: 'the Sphinx with the pyramid row behind it' })
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// --- The Great Sphinx from every standpoint (work-order point 315) ------------
// One definition, three levels (src/world/sphinx.ts). At the walkable site: a
// frame face on, in profile, from behind and low along the drift, then a
// moving-camera pass round the monument (a frame series for the flicker
// judgement — no z-offset hides a fight, so a fight would show here), and the
// frame cost at the site at LOW and MEDIUM. Both backends: the names carry the
// backend. The bird's-eye landmark and the Cairo skyline frames are sections
// `sphinx-travel` and `giza-skyline`.
if (section('sphinx')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await goToPlace('giza')
  await page.waitForFunction(() => window.__game.getState().placeId === 'giza' && !!window.__placeMonuments?.sphinx,
    null, { timeout: 30000 })
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  const level = await page.evaluate(() => window.__ui.getState().detailLevel)
  const sx = await page.evaluate(() => window.__placeMonuments.sphinx)
  const L = sx.length
  // Stand at (x, z) looking at the target (tx, tz); yaw 0 faces −z.
  const standAt = (x, z, tx, tz, pitch = 0) =>
    page.evaluate(
      ({ x, z, tx, tz, pitch }) => {
        const p = window.__placePlayer
        p.x = x
        p.z = z
        p.yaw = Math.atan2(tx - x, tz - z) + Math.PI
        p.pitch = pitch
      },
      { x, z, tx, tz, pitch },
    )
  const head = { x: sx.x + 0.28 * L, y: 0.24 * L, z: sx.z }
  try {
    await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
    const stands = [
      ['315-sphinx-face', [sx.x + 0.95 * L, sx.z, head.x, head.z, 0.02], head, 'the Sphinx face on: nemes, brow band, lappets, broken nose'],
      ['315-sphinx-profile', [sx.x + 0.05 * L, sx.z + 0.85 * L, sx.x, sx.z, 0], { x: sx.x, y: 0.15 * L, z: sx.z }, 'the Sphinx in profile: head over the couchant drift'],
      ['315-sphinx-behind', [sx.x - 0.95 * L, sx.z + 0.15 * L, head.x, head.z, 0.04], head, 'the Sphinx from behind: back ridge, queue, head'],
      ['315-sphinx-low-drift', [sx.x + 0.6 * L, sx.z + 0.38 * L, sx.x - 0.3 * L, sx.z, -0.02], { x: sx.x, y: 0.12 * L, z: sx.z }, 'low along the drift: shoulder swell, paw lobes, back ridge'],
    ]
    for (const [name, at, subject, label] of stands) {
      await standAt(...at)
      await waitForStable(page)
      await frame(shot(name), { local: subject, label })
    }
    const monuments = await page.evaluate(() => window.__placeMonuments)
    check('the Sphinx stands at its medium level, its drift running under the ground', monuments.sphinxDetail === 'standard' && monuments.sphinxBuried === true, JSON.stringify(monuments))
    // The moving-camera pass: four continuous arcs round the monument (face,
    // flank, back, other flank). The camera advances one small step per
    // sample and every step is captured; a depth fight flips pixels
    // A → B → A, true motion does not (scripts/verify/flickerSeries.mjs).
    // The browser renders on between captures, so the series is made of
    // CONSECUTIVE CAMERA POSES rather than of consecutive frame ids: before a
    // capture the pass waits until the rendered camera has settled on the
    // step's pose (no smoothing still under way), and after it confirms the
    // pose did not move — so every frame drawn between two captures shows one
    // of the two captured poses, and no intermediate pose goes unrecorded
    // (cross-vendor review of 8879aa7, P2). A step that never settles fails.
    const ARC_FRAMES = 24
    const STEP = (0.35 * Math.PI) / 180
    // A pose: the rendered camera's position and view direction. "Settled"
    // is relative to the step: between two frames the camera moves less than
    // SETTLE_SHARE of one arc step (position and direction) — exact matrix
    // equality never holds on real hardware (float noise, idle sway).
    const SETTLE_SHARE = 0.05
    const stepLen = STEP * 0.8 * L
    const pose = () =>
      page.evaluate(() => {
        const c = window.__scenePass?.camera
        if (!c) return null
        const e = c.matrixWorld.elements
        return { p: [e[12], e[13], e[14]], f: [-e[8], -e[9], -e[10]] }
      })
    const moved = (a, b) => {
      if (!a || !b) return { dp: Infinity, da: Infinity }
      const dp = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2])
      const dot = (a.f[0] * b.f[0] + a.f[1] * b.f[1] + a.f[2] * b.f[2]) / (Math.hypot(...a.f) * Math.hypot(...b.f))
      return { dp, da: Math.acos(Math.min(1, Math.max(-1, dot))) }
    }
    const still = (m) => m.dp <= SETTLE_SHARE * stepLen && m.da <= SETTLE_SHARE * STEP
    // The plateau's walkers are held: a figure crossing the Sphinx is true
    // motion, but its swinging limbs read as A → B → A flips to the judge.
    await page.evaluate(() => window.__placeFreezeLife?.(true))
    for (let arc = 0; arc < 4; arc++) {
      const a0 = (arc / 4) * Math.PI * 2 - (ARC_FRAMES / 2) * STEP
      const series = []
      let unsettled = 0
      let maxSettle = 0
      let worstDrift = 0
      for (let k = 0; k < ARC_FRAMES; k++) {
        const a = a0 + k * STEP
        await standAt(sx.x + Math.cos(a) * 0.8 * L, sx.z + Math.sin(a) * 0.8 * L, sx.x + 0.1 * L, sx.z, 0)
        let prev = await pose()
        let settle = 0
        let ok = false
        for (; settle < 30; settle++) {
          await nextFrames(1)
          const cur = await pose()
          if (still(moved(prev, cur))) {
            ok = true
            prev = cur
            break
          }
          prev = cur
        }
        maxSettle = Math.max(maxSettle, settle)
        const png = await capturePixels(page, `Sphinx moving-camera arc ${arc + 1}, frame ${k + 1}`)
        const after = moved(prev, await pose())
        worstDrift = Math.max(worstDrift, after.dp / stepLen)
        if (!ok || !still(after)) unsettled++
        const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
        series.push({ data, width: info.width, height: info.height, channels: info.channels })
      }
      check(`the moving-camera arc ${arc + 1} samples settled consecutive poses (no unrecorded pose between captures)`, unsettled === 0,
        `${unsettled} of ${ARC_FRAMES} captures not on a settled pose (motion per frame above ${SETTLE_SHARE * 100} % of a step); settling took at most ${maxSettle} frame(s); worst drift across a capture ${(worstDrift * 100).toFixed(2)} % of a step`)
      const flicker = judgeFlickerSeries(series)
      console.log(`SPHINX FLICKER ${VERIFY_GL ?? 'webgpu'} arc ${arc + 1}: worst ${(flicker.worst * 100).toFixed(3)}% at frame ${flicker.worstAt + 1}`)
      check(`no flicker on the Sphinx while the camera moves (arc ${arc + 1} of 4, ${ARC_FRAMES} consecutive poses)`, flicker.ok,
        `worst flip share ${(flicker.worst * 100).toFixed(3)}% > ${(flicker.limit * 100).toFixed(3)}% at frame ${flicker.worstAt + 1}`)
      await frame(shot(`315-sphinx-orbit-${arc}`), { local: { x: sx.x, y: 0.15 * L, z: sx.z }, label: `the end of moving-camera arc ${arc + 1} of 4 round the Sphinx` })
    }
    await page.evaluate(() => window.__placeFreezeLife?.(false))
    // The frame cost at the site, LOW and MEDIUM, standing in profile.
    await standAt(sx.x + 0.05 * L, sx.z + 0.85 * L, sx.x, sx.z, 0)
    for (const lvl of ['low', 'medium']) {
      await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), lvl)
      await nextFrames(20)
      const cost = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const times = []
            const calls = []
            const tris = []
            let last = performance.now()
            // A counter the renderer does not report stays MISSING (null), never
            // zero, so the check below cannot pass on a substituted value.
            const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
            const tick = (t) => {
              times.push(t - last)
              last = t
              const r = window.__renderer?.info?.render
              calls.push(num(r?.drawCalls))
              tris.push(num(r?.triangles))
              if (times.length < 61) return requestAnimationFrame(tick)
              const med = (a) => (a.some((v) => v === null) ? null : [...a].sort((x, y) => x - y)[a.length >> 1])
              resolve({ detail: window.__placeMonuments?.sphinxDetail, sphinxTriangles: window.__placeMonuments?.sphinxTriangles, drawCalls: med(calls), triangles: med(tris), frameMs: Math.round(med(times.slice(1)) * 10) / 10 })
            }
            requestAnimationFrame(tick)
          }),
      )
      console.log(`SPHINX FRAME COST ${VERIFY_GL ?? 'webgpu'} ${lvl}: ${JSON.stringify(cost)}`)
      check(`the Sphinx at ${lvl} draws its ${lvl === 'low' ? 'reduced' : 'standard'} mesh`,
        cost.detail === (lvl === 'low' ? 'reduced' : 'standard') && cost.sphinxTriangles > 0, JSON.stringify(cost))
      // The cost sample counts only on MEASURED values: the renderer's draw
      // calls and triangles must be reported and nonzero, the frame time
      // positive, and the frame must draw at least the Sphinx's own triangles.
      check(`the Sphinx frame cost at ${lvl} is measured, not substituted`,
        cost.drawCalls > 0 && cost.triangles >= cost.sphinxTriangles && cost.frameMs > 0, JSON.stringify(cost))
    }
  } finally {
    await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), level)
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// --- The plateau's people on the villagers' body (work-order 1378) ------------
// The guides, the cameleer, the donkey-boy and the two tourists are drawn
// through the villagers' Figure: skinned and dressed on medium (and high), the
// primitive on low, at villager stature. One frame of the ambient life per
// backend, and one closer of the tourist man beside a guide.
if (section('giza-figures')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await goToPlace('giza')
  await page.waitForFunction(() => window.__game.getState().placeId === 'giza' && !!window.__placeLayout && !!window.__placeScene,
    null, { timeout: 30000 })
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  // Held from arrival: the frames below are aimed at the ambient anchors.
  await page.evaluate(() => window.__placeFreezeLife?.(true))
  const level = await page.evaluate(() => window.__ui.getState().detailLevel)
  try {
    const census = (skinnedWanted) =>
      page
        .waitForFunction((skinnedWanted) => {
          const out = []
          window.__placeScene.traverse((o) => {
            if (o.name !== 'inhabitant') return
            let skinned = 0
            let head = null
            o.traverse((c) => {
              if (c.isSkinnedMesh) skinned++
              if (c.name === 'figure-head' && !head) head = c
            })
            o.updateWorldMatrix(true, true)
            const base = o.matrixWorld.elements[13]
            out.push({ kind: o.userData.actor?.kind, skinned, headRise: head ? +(head.matrixWorld.elements[13] - base).toFixed(3) : null })
          })
          if (out.length === 0 || out.some((f) => (f.skinned > 0) !== skinnedWanted || f.headRise === null)) return null
          return out
        }, skinnedWanted, { timeout: 30000 })
        .then((h) => h.jsonValue())
        .catch(() => null)
    for (const lvl of ['low', 'medium']) {
      await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), lvl)
      const people = await census(lvl !== 'low')
      const kinds = (people ?? []).map((f) => f.kind).sort()
      check(`Giza figures (${lvl}): every person is one villager Figure, ${lvl === 'low' ? 'primitive' : 'skinned'}`,
        JSON.stringify(kinds) === JSON.stringify(['cameleer', 'donkeyboy', 'guide', 'guide', 'tourist', 'tourist']),
        JSON.stringify(people))
      // Villager stature: the head stands where a villager's does (FIGURE_STATURE
      // 1.34), the donkey-boy a youth a little lower — not the old 1.32 m cone
      // shrunk to 0.82 for him.
      check(`Giza figures (${lvl}): every head stands at villager height`,
        !!people && people.every((f) => f.headRise > 0.95 && f.headRise < 1.35), JSON.stringify(people))
    }
    // The wide frame: from the south over the approach (the spawn side, +z),
    // looking north past the plateau's people toward the pyramids. Aimed at
    // where the held figures stand NOW (they walk, work-order 1529), not at a
    // fixed spot: a fixed (3, 40) went stale when the site rescale moved the
    // anchors ~40 m south and stood the camera north of every figure. The
    // stand backs off along the view until every figure fits the inner 85 %
    // of the frame width.
    const wide = await page.evaluate(() => {
      const live = window.__gizaActivity()
      const cam = window.__placeCamera
      const tanH = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect
      const cx = live.reduce((s, q) => s + q.x, 0) / live.length
      const cz = live.reduce((s, q) => s + q.z, 0) / live.length
      const yaw = 0.08
      const fwd = [-Math.sin(yaw), -Math.cos(yaw)]
      const right = [Math.cos(yaw), -Math.sin(yaw)]
      for (let d = 8; d <= 45; d += 0.5) {
        const x = cx - fwd[0] * d
        const z = cz - fwd[1] * d
        const fits = live.every((q) => {
          const dx = q.x - x
          const dz = q.z - z
          const depth = dx * fwd[0] + dz * fwd[1]
          return depth > 3 && Math.abs((dx * right[0] + dz * right[1]) / depth) < 0.85 * tanH
        })
        if (!fits) continue
        const p = window.__placePlayer
        p.x = x
        p.z = z
        p.yaw = yaw
        p.pitch = -0.06
        return { x: +x.toFixed(2), z: +z.toFixed(2), back: d }
      }
      return null
    })
    check('Giza figures: a south stand frames every held figure', !!wide, JSON.stringify(wide))
    await waitForStable(page)
    await frame(shot('1378-giza-ambient'), { place: 'giza', label: "the plateau's ambient life on the villagers' dressed body" })
    // The frame must actually show them: each live pose's drawn body (the
    // person's Figure or the mount's marked group, matched within 0.5 m) is
    // projected through the frame's own camera, 1 m above its feet, and must
    // fall inside the frame and in front of the camera. A mis-aimed frame
    // (figures behind or beside the view) turns the section red.
    const inFrame = await page.evaluate(() => {
      const live = window.__gizaActivity()
      const cam = window.__placeCamera
      cam.updateMatrixWorld(true)
      const bodies = []
      // traverseVisible: a hidden body (or one under a hidden ancestor) is not
      // in the picture, so it must not satisfy the match.
      window.__placeScene.traverseVisible((o) => {
        const kind = o.userData?.actor?.kind
        if (o.name === 'inhabitant' || kind === 'camel' || kind === 'donkey') bodies.push(o)
      })
      const v = cam.position.clone()
      return live.map((q) => {
        let best = null
        let bestD = Infinity
        for (const o of bodies) {
          o.getWorldPosition(v)
          const d = Math.hypot(v.x - q.x, v.z - q.z)
          if (d < bestD) {
            bestD = d
            best = o
          }
        }
        if (!best || bestD > 0.5) return { role: q.role, drawn: false }
        best.getWorldPosition(v)
        v.y += 1
        const ahead = v.clone().sub(cam.position).dot(cam.getWorldDirection(cam.position.clone())) > 0
        v.project(cam)
        const inside = ahead && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1
        return { role: q.role, drawn: true, ndc: [+v.x.toFixed(2), +v.y.toFixed(2)], ahead, inside }
      })
    })
    check('Giza figures: the ambient frame shows every plateau figure (projected inside the frame)',
      inFrame.length === 9 && inFrame.every((f) => f.inside), JSON.stringify({ stand: wide, figures: inFrame }))
    // Closer: the tourist man in his sun helmet beside a guide in galabiya and
    // turban — where they stand NOW, still held.
    const near = await page.evaluate(() => {
      const live = window.__gizaActivity()
      const [gx, gz] = [live[0].x, live[0].z]
      const [tx, tz] = [live[1].x, live[1].z]
      const cx = (gx + tx) / 2
      const cz = (gz + tz) / 2
      const p = window.__placePlayer
      p.x = cx - 1.5
      p.z = cz + 5.5
      p.yaw = Math.atan2(cx - p.x, cz - p.z) + Math.PI
      p.pitch = -0.12
      return { x: cx, z: cz }
    })
    await waitForStable(page)
    await frame(shot('1378-giza-tourist-guide'), {
      local: { x: near.x, y: 1.0, z: near.z },
      label: 'the tourist in suit and sun helmet beside a guide in galabiya and turban',
    })
  } finally {
    await page.evaluate(() => window.__placeFreezeLife?.(false))
    await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), level)
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// --- The plateau's people at work (work-order 1529) -----------------------------
// The guides walk their tourists between monument viewpoints, the cameleer
// leads his camel, the donkey-boy walks his donkey (gizaActivity.ts). The live
// poses must change over a few seconds and every mount must stay beside its
// handler; one frame catches the guide's party mid-walk, held by the life freeze.
if (section('giza-activity')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await goToPlace('giza')
  await page.waitForFunction(() => window.__game.getState().placeId === 'giza' && !!window.__placeLayout && !!window.__placeScene && !!window.__gizaActivity,
    null, { timeout: 30000 })
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  try {
    const before = await page.evaluate(() => window.__gizaActivity())
    // Polled, not a fixed wait: done as soon as four figures have walked off.
    const after = await page
      .waitForFunction((before) => {
        const live = window.__gizaActivity()
        const moved = live.filter((p, i) => Math.hypot(p.x - before[i].x, p.z - before[i].z) > 0.5).length
        return moved >= 4 ? live : null
      }, before, { timeout: 30000, polling: 250 })
      .then((h) => h.jsonValue())
      .catch(() => null)
    check('Giza activity: the plateau\'s figures walk off their places (not statues)', !!after, JSON.stringify({ before }))
    // Mounts move WITH their handlers (gizaActivity.ts GIZA_PARTIES: camel 2
    // with guide 0, camel 4 with the cameleer 3, donkey 6 with the donkey-boy
    // 5): sampled every 250 ms until every mount AND its handler have each
    // walked over 2 m from where they stood, the gap between them checked at
    // every sample — not one instant, which stationary mounts could pass.
    // Gap bounds: over the two bodies' radii (0.85 m for the donkey and its
    // boy), under lag + side + 1 m (GIZA_ACTIVITY: 2.4 + 0.7 + 1).
    const pairs = [[2, 0], [4, 3], [6, 5]]
    // Sampled in the page by the poll itself (no wall-clock pause): each poll
    // records the pairs' gaps and how far each body has walked from the start.
    const walked = await page
      .waitForFunction((pairs) => {
        const now = window.__gizaActivity()
        const rec = (window.__gizaMountWalk ??= { start: now, walked: pairs.map(() => ({ mount: 0, handler: 0, minGap: Infinity, maxGap: 0, samples: 0 })) })
        const far = (i) => Math.hypot(now[i].x - rec.start[i].x, now[i].z - rec.start[i].z)
        pairs.forEach(([m, h], k) => {
          const w = rec.walked[k]
          const gap = Math.hypot(now[m].x - now[h].x, now[m].z - now[h].z)
          w.minGap = Math.min(w.minGap, gap)
          w.maxGap = Math.max(w.maxGap, gap)
          w.mount = Math.max(w.mount, far(m))
          w.handler = Math.max(w.handler, far(h))
          w.samples++
        })
        return rec.walked.every((w) => w.mount > 2 && w.handler > 2) ? rec.walked : null
      }, pairs, { timeout: 90000, polling: 250 })
      .then((h) => h.jsonValue())
      .catch(() => page.evaluate(() => window.__gizaMountWalk?.walked ?? []))
    await page.evaluate(() => delete window.__gizaMountWalk)
    const report = JSON.stringify(walked.map((w, k) => ({ pair: pairs[k], ...w, minGap: +w.minGap.toFixed(2), maxGap: +w.maxGap.toFixed(2), mount: +w.mount.toFixed(2), handler: +w.handler.toFixed(2) })))
    check('Giza activity: every mount itself walks off its place with its handler', walked.length === pairs.length && walked.every((w) => w.mount > 2 && w.handler > 2), report)
    check('Giza activity: every mount stays beside its handler throughout the walk', walked.length === pairs.length && walked.every((w) => w.samples > 1 && w.minGap > 0.85 && w.maxGap < 4.1), report)
    // Mid-walk: wait for the guide's party to be under way, then hold it.
    const walking = await page
      .waitForFunction(() => {
        const live = window.__gizaActivity()
        return live[0].moving && live[1].moving ? live : null
      }, null, { timeout: 60000, polling: 250 })
      .then((h) => h.jsonValue())
      .catch(() => null)
    check('Giza activity: the guide\'s party is caught walking', !!walking, 'no walking moment within 60 s')
    await page.evaluate(() => window.__placeFreezeLife?.(true))
    const party = await page.evaluate(() => {
      const live = window.__gizaActivity()
      const [g, t, c] = [live[0], live[1], live[2]]
      const cx = (g.x + t.x + c.x) / 3
      const cz = (g.z + t.z + c.z) / 3
      // Stand off to the party's side, a few metres out, looking at it.
      const side = g.yaw + Math.PI / 2
      const p = window.__placePlayer
      p.x = cx + Math.sin(side) * 7
      p.z = cz + Math.cos(side) * 7
      p.yaw = Math.atan2(cx - p.x, cz - p.z) + Math.PI
      p.pitch = -0.1
      return { x: cx, z: cz }
    })
    await waitForStable(page)
    await frame(shot('1529-giza-activity'), {
      local: { x: party.x, y: 1.0, z: party.z },
      label: "the guide walking the tourist and his camel between the monuments, mid-stride",
    })
  } finally {
    await page.evaluate(() => window.__placeFreezeLife?.(false))
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// --- The Giza camel's model (swept dromedary) ----------------------------------
// The camel is the swept dromedary (Camel.tsx) on medium and high, the primitive
// on low. One close-up per backend from the camel's side, life held, so the
// hump, the S-neck, the head and the jointed legs on their pads can be judged.
if (section('giza-camel')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await goToPlace('giza')
  await page.waitForFunction(() => window.__game.getState().placeId === 'giza' && !!window.__placeLayout && !!window.__placeScene && !!window.__gizaActivity,
    null, { timeout: 30000 })
  await page.evaluate(() => window.__game.getState().setJournalOpen(false))
  await page.evaluate(() => window.__placeFreezeLife?.(true))
  const level = await page.evaluate(() => window.__ui.getState().detailLevel)
  try {
    // Per level: the camel's marked group holds the swept model (a 'camel'
    // group with four meshes on medium) or the primitive (no __camelModel).
    for (const lvl of ['low', 'medium']) {
      await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), lvl)
      const swept = lvl !== 'low'
      const ok = await page
        .waitForFunction((swept) => (swept ? (window.__camelModel?.radial ?? 0) > 0 : !window.__camelModel), swept, { timeout: 15000 })
        .then(() => true)
        .catch(() => false)
      // A missing camel must not pass for the primitive: count the visible
      // meshes under the 'camel' groups at this level.
      const meshes = await page.evaluate(() => {
        let n = 0
        window.__placeScene.traverseVisible((o) => {
          if (o.name !== 'camel') return
          o.traverseVisible((m) => {
            if (m.isMesh) n++
          })
        })
        return n
      })
      check(`Giza camel (${lvl}): ${swept ? 'the swept dromedary' : 'the primitive camel'} is drawn`, ok && meshes > 0,
        JSON.stringify({ model: await page.evaluate(() => window.__camelModel ?? null), meshes }))
    }
    // The cameleer's camel (GIZA_AMBIENT index 4), seen in profile from 4.5 m:
    // the stand is off its flank, perpendicular to its heading.
    const camel = await page.evaluate(() => {
      const live = window.__gizaActivity()
      const c = live.find((q, i) => i === 4 && q.role === 'camel') ?? live.find((q) => q.role === 'camel')
      if (!c) return null
      const side = c.yaw + Math.PI / 2
      const p = window.__placePlayer
      p.x = c.x + Math.sin(side) * 4.5
      p.z = c.z + Math.cos(side) * 4.5
      p.yaw = Math.atan2(c.x - p.x, c.z - p.z) + Math.PI
      p.pitch = -0.05
      return { x: c.x, z: c.z }
    })
    check('Giza camel: a live camel to frame', !!camel, JSON.stringify(camel))
    await waitForStable(page)
    // The frame must show it: the camel's marked group, 1.2 m above its feet,
    // projects inside the frame and in front of the camera.
    const seen = await page.evaluate((camel) => {
      const cam = window.__placeCamera
      cam.updateMatrixWorld(true)
      let best = null
      let bestD = Infinity
      const v = cam.position.clone()
      window.__placeScene.traverseVisible((o) => {
        if (o.userData?.actor?.kind !== 'camel') return
        o.getWorldPosition(v)
        const d = Math.hypot(v.x - camel.x, v.z - camel.z)
        if (d < bestD) {
          bestD = d
          best = o
        }
      })
      if (!best || bestD > 0.5) return { drawn: false }
      best.getWorldPosition(v)
      v.y += 1.2
      const ahead = v.clone().sub(cam.position).dot(cam.getWorldDirection(cam.position.clone())) > 0
      v.project(cam)
      return { drawn: true, ahead, ndc: [+v.x.toFixed(2), +v.y.toFixed(2)], inside: ahead && Math.abs(v.x) <= 0.8 && Math.abs(v.y) <= 0.8 }
    }, camel)
    check('Giza camel: the close-up shows the camel (projected inside the frame)', !!seen?.inside, JSON.stringify(seen))
    await frame(shot('1530-giza-camel'), {
      local: { x: camel?.x ?? 0, y: 1.2, z: camel?.z ?? 0 },
      label: 'the Giza dromedary in profile: one hump, S-neck, muzzle and ears, jointed legs on pads',
    })
  } finally {
    await page.evaluate(() => window.__placeFreezeLife?.(false))
    await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), level)
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// --- Detailed animal models (work-order 1284) ----------------------------------
// The zebra, the antelope and the settlement goat are shaped models with face,
// horns/mane and jointed legs; the zebra and the gazelle carry their pelt
// marking. Per species one frame inside a settlement and one from the bird's-eye
// view at zoom 0.5 — judged by looking (is the species recognisable?). The goat
// lives only in the settlements, so it has no bird's-eye frame. Zebra and
// antelope stand in a settlement only as the panorama silhouettes, which the
// dev probe names by species.
if (section('animal-models')) {
  // The silhouettes are clamped to a couple of degrees on purpose (point 94),
  // so a full 1440x900 frame shows them as specks among their neighbours. Each
  // settlement frame therefore stands at the settlement edge where its animal
  // stands clear of other species and narrows the framing to a window around
  // it (a quarter of the view each way), shifted away from any other species,
  // so the named one is the main subject and large enough to judge.
  const VIEW = { width: 1440, height: 900 }
  const CLIP = { width: 360, height: 225 }
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  // Two walkers can share a bearing in one settlement for the whole run, so the
  // aim tries the region's settlements in turn (east first: the zebra and the
  // antelope both walk there) and takes the first where the named one stands
  // clear; a species with no clear stand gets no shot.
  // Clear standpoints for `sp` here, best first: on the settlement edge
  // looking OUT, scored by how far in bearing the nearest silhouette of another
  // species stands from the named one (walkers sharing an azimuth from the
  // centre can part by parallax from the edge); among clear ones the nearest.
  const standpoints = (sp) =>
    page.evaluate((sp) => {
      const rows = Object.entries(window.__placePanoramaWildlifeInfo ?? {}).filter(([, w]) => w.visible)
      const R = (window.__placeLayout?.radius ?? 40) * 0.9
      const bearing = (fx, fz, w) => Math.atan2(w.z - fz, w.x - fx)
      const out = []
      for (const [key, it] of rows.filter(([, w]) => w.species === sp)) {
        for (let k = 0; k < 48; k++) {
          const a = (k / 48) * Math.PI * 2
          const fx = Math.cos(a) * R
          const fz = Math.sin(a) * R
          const dist = Math.hypot(it.x - fx, it.z - fz)
          if (((it.x - fx) * Math.cos(a) + (it.z - fz) * Math.sin(a)) / dist < 0.5) continue
          const b0 = bearing(fx, fz, it)
          const sep = Math.min(
            Math.PI,
            ...rows
              .filter(([, o]) => o.species !== sp)
              .map(([, o]) => Math.abs(Math.atan2(Math.sin(bearing(fx, fz, o) - b0), Math.cos(bearing(fx, fz, o) - b0)))),
          )
          if (sep >= (12 * Math.PI) / 180) out.push({ key, fx, fz, sepDeg: Math.round((sep * 180) / Math.PI), dist: Math.round(dist) })
        }
      }
      return out.sort((p, q) => p.dist - q.dist).slice(0, 8)
    }, sp)
  // Stand there, aim at the animal's mid-body and ray-probe the line of sight
  // (point 181's probe): no hut, fence or ridge may stand in front of it.
  const standAndSee = async (c) => {
    await page.evaluate((c) => {
      const it = window.__placePanoramaWildlifeInfo?.[c.key]
      const p = window.__placePlayer
      p.x = c.fx
      p.z = c.fz
      p.pitch = 0
      p.yaw = Math.atan2(-(it.x - p.x), -(it.z - p.z))
    }, c)
    await nextFrames(2)
    return page.evaluate((c) => {
      const it = window.__placePanoramaWildlifeInfo?.[c.key]
      const p = window.__placePlayer
      if (!it || !it.visible || !window.__placeRayHit) return null
      const hit = window.__placeRayHit(it.x, it.y + (it.worldHeight ?? 2) / 2, it.z)
      const moved = Math.hypot(p.x - c.fx, p.z - c.fz)
      // The probe skips the silhouettes, so the first surface must lie at or
      // BEHIND the animal's mid-body; anything nearer stands in front of it.
      const ratio = hit.hitDistance == null ? Infinity : hit.hitDistance / hit.targetDistance
      const seen = ratio >= 0.98 && moved < 0.5
      return { ...c, x: it.x, z: it.z, y: it.y, seen, hit: `${hit.hitName ?? 'sky'}@${ratio.toFixed(2)}`, moved: Math.round(moved * 10) / 10 }
    }, c)
  }
  // Two walkers can share a bearing in one settlement for the whole run, so the
  // aim tries the region's settlements in turn (east: the zebra and the
  // antelope both walk there) and takes the first clear, unobstructed view.
  const STAGES = ['maasai-village', 'sidama-village', 'baganda-village', 'swahili-village']
  for (const species of ['zebra', 'antelope']) {
    let aimed = null
    const tried = []
    for (const place of STAGES) {
      await goToPlace(place)
      await page.waitForFunction(() => Object.values(window.__placePanoramaWildlifeInfo ?? {}).filter((w) => w.visible).length >= 2, null, { timeout: 25000 }).catch(() => {})
      for (const c of await standpoints(species)) {
        const got = await standAndSee(c)
        if (got?.seen) {
          aimed = { ...got, place }
          break
        }
        tried.push(`${place}:${got ? got.hit : 'lost'}`)
      }
      if (aimed) break
    }
    check(`a ${species} silhouette stands clear and in sight of a settlement edge`, !!aimed, aimed ? JSON.stringify(aimed) : `none clear [${tried.join(', ')}]`)
    if (!aimed) continue
    await nextFrames(3)
    // Re-read the walker at the shutter (it drifts along its ring) and frame
    // the window around its projection through the place camera.
    const at = await page.evaluate(
      ({ key, view, clipSize }) => {
        const info = window.__placePanoramaWildlifeInfo ?? {}
        const it = info[key]
        const cam = window.__placeCamera
        if (!it || !cam) return null
        cam.updateMatrixWorld()
        const apply = (e, v) => [0, 1, 2, 3].map((r) => e[r] * v[0] + e[r + 4] * v[1] + e[r + 8] * v[2] + e[r + 12] * v[3])
        const px = (x, y, z) => {
          const c = apply(cam.projectionMatrix.elements, apply(cam.matrixWorldInverse.elements, [x, y, z, 1]))
          if (!(c[3] > 0)) return null
          return { x: ((c[0] / c[3] + 1) / 2) * view.width, y: ((1 - c[1] / c[3]) / 2) * view.height }
        }
        const mid = it.y + (it.worldHeight ?? 2) / 2
        const self = px(it.x, mid, it.z)
        if (!self) return null
        const top = px(it.x, it.y + (it.worldHeight ?? 2), it.z)
        const others = Object.entries(info)
          .filter(([k, o]) => k !== key && o.visible && o.species !== it.species)
          .map(([, o]) => ({ species: o.species, at: px(o.x, o.y + (o.worldHeight ?? 2) / 2, o.z) }))
          .filter((o) => o.at)
        // Centre on the animal; slide the window (keeping the animal inside
        // with a margin) away from another species that would share it.
        let cx = self.x
        const margin = clipSize.width * 0.3
        for (const o of others) {
          if (Math.abs(o.at.y - self.y) > clipSize.height) continue
          const dx = o.at.x - cx
          if (Math.abs(dx) < clipSize.width / 2 + 40) cx = Math.max(self.x - clipSize.width / 2 + margin, Math.min(self.x + clipSize.width / 2 - margin, self.x - Math.sign(dx || 1) * clipSize.width))
        }
        const x = Math.round(Math.max(0, Math.min(view.width - clipSize.width, cx - clipSize.width / 2)))
        const y = Math.round(Math.max(0, Math.min(view.height - clipSize.height, self.y - clipSize.height * 0.55)))
        const clip = { x, y, width: clipSize.width, height: clipSize.height }
        const inClip = (q) => q.x >= clip.x && q.x <= clip.x + clip.width && q.y >= clip.y && q.y <= clip.y + clip.height
        return {
          local: { x: it.x, y: mid, z: it.z },
          clip,
          heightPx: top ? Math.round(self.y - top.y) * 2 : null,
          intruders: others.filter((o) => inClip(o.at)).map((o) => o.species),
        }
      },
      { key: aimed.key, view: VIEW, clipSize: CLIP },
    )
    check(
      `the ${species} frame shows no other species beside it`,
      !!at && at.intruders.length === 0,
      at ? `clip ${JSON.stringify(at.clip)}, height ${at.heightPx}px, other species in frame: [${at.intruders.join(', ')}]` : 'walker lost at the shutter',
    )
    await frame(shot(`1284-${species}-settlement`), {
      local: at?.local ?? aimed,
      clip: at?.clip,
      label: `the ${species} silhouette on the settlement skyline`,
    })
  }
  await goToPlace('maasai-village')
  // A goat at close range and in PROFILE: the standpoint lies square to its
  // facing, on the side toward the herd's centre (inside the pen, away from
  // the fence and the people outside it).
  await page.waitForFunction(() => Object.keys(window.__placeGoatGait ?? {}).length > 0, null, { timeout: 15000 }).catch(() => {})
  const goat = await page.evaluate(() => {
    const p = window.__placePlayer
    const herd = Object.values(window.__placeGoatGait ?? {})
    if (!p || herd.length === 0) return null
    const g = herd[0]
    const cx = herd.reduce((s, h) => s + h.x, 0) / herd.length
    const cz = herd.reduce((s, h) => s + h.z, 0) / herd.length
    const sx = Math.cos(g.yaw ?? 0)
    const sz = -Math.sin(g.yaw ?? 0)
    const side = sx * (cx - g.x) + sz * (cz - g.z) >= 0 ? 1 : -1
    p.x = g.x + side * sx * 3.2
    p.z = g.z + side * sz * 3.2
    p.pitch = -0.15
    p.yaw = Math.atan2(-(g.x - p.x), -(g.z - p.z))
    return { x: g.x, z: g.z }
  })
  check('the settlement has goats to photograph', !!goat, goat ? JSON.stringify(goat) : 'no goats')
  if (goat) {
    await nextFrames(3)
    const g = await page.evaluate(() => {
      const herd = Object.values(window.__placeGoatGait ?? {})
      return herd[0] ? { x: herd[0].x, z: herd[0].z } : null
    })
    await frame(shot('1284-goat-settlement'), { local: { x: (g ?? goat).x, y: 0.4, z: (g ?? goat).z }, label: 'a settlement goat at close range' })
  }

  // Bird's-eye at zoom 0.5: a small herd of each species staged beside the
  // player in open savanna, the hunt held idle so nothing chases them off.
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 45000 })
  await page.evaluate(() => {
    window.__game.getState().setJournalOpen(false)
    window.__ui.getState().setTravelZoom(0.5)
    window.__game.getState().debugJumpTo(-2.2, 34.8)
  })
  await page.waitForFunction(() => !!window.__wildlife?.herdsRef?.current, null, { timeout: 30000 }).catch(() => {})
  // Let the jump settle on the app clock before staging the herds.
  await nextFrames(10)
  const staged = await page.evaluate(() => {
    const herds = window.__wildlife?.herdsRef?.current
    if (!herds) return null
    if (window.__lionHunt) {
      window.__lionHunt.state.mode = 'idle'
      window.__lionHunt.state.timer = 999
    }
    const p = window.__game.getState().pos
    const out = {}
    for (const [sp, dx] of [['zebra', 4], ['antelope', -4]]) {
      herds[sp] = herds[sp].filter((a) => Math.hypot(a.x - p.x, a.z - p.z) > 30)
      const group = [[0, 0], [1.6, 1.1], [0.8, -1.4]].map(([ox, oz], i) => ({ x: p.x + dx + ox * Math.sign(dx), z: p.z + oz, y: 0, rot: 0.6 + i, scale: 1, phase: i }))
      group[0].__shot = sp
      herds[sp].push(...group)
      out[sp] = { x: group[0].x, z: group[0].z }
    }
    return out
  })
  check('zebra and antelope staged in the bird\'s-eye view', !!staged, JSON.stringify(staged))
  if (staged) {
    for (const species of ['zebra', 'antelope']) {
      await nextFrames(4)
      // The lead animal where it stands at the shutter (the herd sim moves it).
      const at = (await page.evaluate((sp) => {
        const a = window.__wildlife?.herdsRef?.current?.[sp]?.find((x) => x.__shot === sp)
        return a ? { x: a.x, z: a.z } : null
      }, species)) ?? staged[species]
      await frame(shot(`1284-${species}-birdseye-zoom05`), { world: { x: at.x, z: at.z }, label: `the ${species} herd at zoom 0.5` })
    }
  }
}

// --- Skyline species at true proportions (work-order 1285) -------------------
// One factor sizes every species: the skyline giraffe stands tallest, the
// elephant below it, zebra and antelope about half a degree. ONE frame holds
// all four, found from a standpoint where they share the view unobstructed.
if (section('skyline-species-scale')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  const ALL = ['giraffe', 'elephant', 'zebra', 'antelope']
  const STAGES = ['maasai-village', 'sidama-village', 'baganda-village', 'swahili-village', 'zulu-village', 'pedi-village', 'bemba-village']
  // Shared factor: worldHeight / true height is one number for every silhouette.
  const TRUE_H = { elephant: 4.2, giraffe: 5.5, zebra: 2.1, antelope: 1.85 }
  // The five walkers spread round the whole ring, so four species never share
  // a view on their own: stand on the settlement edge looking OUT and walk one
  // walker per species to ring angles just either side of that bearing (each a
  // spot it could reach; the hook refuses water).
  const stageAt = (a) =>
    page.evaluate(({ a, ALL }) => {
      const info = window.__placePanoramaWildlifeInfo ?? {}
      const aim = window.__placePanoramaWildlifeAim
      const R = (window.__placeLayout?.radius ?? 30) * 0.9
      if (!aim) return null
      const keys = []
      const offsets = [-0.12, -0.04, 0.04, 0.12]
      for (const [n, sp] of ALL.entries()) {
        const idx = Object.entries(info).find(([, w]) => w.species === sp)?.[0]
        if (idx == null || !aim(Number(idx), a + offsets[n])) return null
        keys.push(idx)
      }
      return { fx: Math.cos(a) * R, fz: Math.sin(a) * R, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), keys }
    }, { a, ALL })
  // Stand, aim, and probe each walker's line of sight (point 181's probe).
  const standAndSee = async (c) => {
    await page.evaluate((c) => {
      const p = window.__placePlayer
      p.x = c.fx
      p.z = c.fz
      p.pitch = 0
      p.yaw = c.yaw
    }, c)
    await nextFrames(2)
    return page.evaluate((c) => {
      const info = window.__placePanoramaWildlifeInfo ?? {}
      const p = window.__placePlayer
      if (!window.__placeRayHit || Math.hypot(p.x - c.fx, p.z - c.fz) > 0.5) return { seen: false, why: 'moved' }
      const blocked = []
      for (const key of c.keys) {
        const it = info[key]
        if (!it?.visible) { blocked.push(`${key}:hidden`); continue }
        const hit = window.__placeRayHit(it.x, it.y + it.worldHeight / 2, it.z)
        const ratio = hit.hitDistance == null ? Infinity : hit.hitDistance / hit.targetDistance
        if (ratio < 0.98) blocked.push(`${it.species}:${hit.hitName}@${ratio.toFixed(2)}`)
      }
      return { seen: blocked.length === 0, why: blocked.join(' ') }
    }, c)
  }
  let aimed = null
  const tried = []
  for (const place of STAGES) {
    await goToPlace(place)
    await page.waitForFunction(() => Object.values(window.__placePanoramaWildlifeInfo ?? {}).filter((w) => w.visible).length >= 4, null, { timeout: 25000 }).catch(() => {})
    for (let k = 0; k < 24 && !aimed; k++) {
      const c = await stageAt((k / 24) * Math.PI * 2)
      if (!c) { tried.push(`${place}@${k}:unstageable`); continue }
      await nextFrames(2)
      const got = await standAndSee(c)
      if (got.seen) aimed = { ...c, place }
      else tried.push(`${place}@${k}:${got.why}`)
    }
    if (aimed) break
  }
  check('all four skyline species share one unobstructed view', !!aimed, aimed ? `${aimed.place} from (${aimed.fx.toFixed(1)}, ${aimed.fz.toFixed(1)})` : `none [${tried.slice(-12).join(', ')}]`)
  const rows = await page.evaluate(() => Object.values(window.__placePanoramaWildlifeInfo ?? {}))
  const fac = rows.map((w) => ({ sp: w.species, f: w.worldHeight / TRUE_H[w.species], deg: w.apparentDeg, r: w.radius }))
  const fMin = Math.min(...fac.map((x) => x.f))
  const fMax = Math.max(...fac.map((x) => x.f))
  check('every skyline species is drawn by the one shared factor', fac.length >= 4 && fMax - fMin < 1e-3 * fMax, fac.map((x) => `${x.sp} ${x.deg.toFixed(2)}° @${Math.round(x.r)}m`).join(', '))
  check('no skyline silhouette reaches the 2.5° safety net', fac.every((x) => x.deg < 2.5), fac.map((x) => x.deg.toFixed(2)).join(', '))
  // Absolute calibration: the shared factor puts a giraffe at mid ring at ≈1.4°.
  const midDeg = rows.map((w) => (Math.atan2((w.worldHeight / TRUE_H[w.species]) * TRUE_H.giraffe, w.midRing) * 180) / Math.PI)
  check('a mid-ring giraffe subtends about 1.4°', midDeg.length >= 4 && midDeg.every((d) => Math.abs(d - 1.4) < 0.05), midDeg.map((d) => d.toFixed(3)).join(', '))
  if (aimed) {
    await nextFrames(3)
    // The subject point: the walker nearest the view's centre, at the shutter.
    const centre = await page.evaluate((keys) => {
      const info = window.__placePanoramaWildlifeInfo ?? {}
      const p = window.__placePlayer
      const fwd = [-Math.sin(p.yaw), -Math.cos(p.yaw)]
      const pickIt = keys.map((k) => info[k]).filter(Boolean).sort((a, b) => {
        const off = (w) => Math.abs(Math.atan2((w.x - p.x) * fwd[1] - (w.z - p.z) * fwd[0], (w.x - p.x) * fwd[0] + (w.z - p.z) * fwd[1]))
        return off(a) - off(b)
      })[0]
      return pickIt ? { x: pickIt.x, y: pickIt.y + pickIt.worldHeight / 2, z: pickIt.z } : null
    }, aimed.keys)
    // All four walkers project inside the viewport at the shutter.
    const inFrame = await page.evaluate((keys) => {
      const info = window.__placePanoramaWildlifeInfo ?? {}
      const cam = window.__placeCamera
      return keys.map((k) => {
        const it = info[k]
        if (!it || !cam) return `${k}:missing`
        const v = new cam.position.constructor(it.x, it.y + it.worldHeight / 2, it.z).project(cam)
        return Math.abs(v.x) <= 0.95 && Math.abs(v.y) <= 0.95 && v.z < 1 ? null : `${it.species}@(${v.x.toFixed(2)},${v.y.toFixed(2)})`
      }).filter(Boolean)
    }, aimed.keys)
    check('all four skyline species project inside the frame at the shutter', inFrame.length === 0, inFrame.join(' ') || 'all in view')
    await frame(shot('1285-skyline-four-species'), { local: centre ?? { x: aimed.fx, y: 1.5, z: aimed.fz }, label: 'the skyline with giraffe, elephant, zebra and antelope' })
  }
}

await finishPolishSuite()
