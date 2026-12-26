// Headless polish verification for village life: gestures, canoe, mute shore,
// wedged adults, encounters, the former well, doorway, stations, loom and errands.
// Dev server only. The shared harness boots a fresh page for this theme.
import { waitForSceneBuilt, assertBackend, VERIFY_GL } from './_browser.mjs'
import { capturePixels } from './frameSubject.mjs'
import { DIG_PICTURE, digPictureUnmounted, digPictureView, captureSpoilWalk } from './digSitePicture.mjs'
import { onBaselineLane } from './baseline-classify-core.mjs'
import { describeOverlap, lineOverlap, lineOverlapFrom } from './errandShutter.mjs'
import sharp from 'sharp'
import { appendFileSync } from 'node:fs'
import { BASE, section, check, unmeasured, waitForMoment, page, frame, nextFrames, goToPlace, finishPolishSuite, awaitPlaceDrawn } from './_polish.mjs'
import { standOrderMoment } from './standOrder.mjs'
import { BAND_ROWS_MIN, rimColorSteps, rimSeamPoints } from './rimSeam.mjs'
// --- Villager arms and gestures (point 479) ---------------------------------
// The figures were cones with sphere heads: nobody could show what he was
// talking about. What is checked here is what needs a real browser — that the
// gesture state the live figures publish takes the four poses (each framed on
// the drawn pair), that a gesture ends on
// its own while the game runs, and that a figure at rest really stands at rest.
// The state machine itself (bounded duration, one gesture per figure, the
// return to rest) is pinned purely in src/render/gesture.test.ts.
if (section('villager-gestures')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  await page.evaluate(() => window.__game.getState().enterPlace('maasai-village'))
  const gesturesLive = await page
    .waitForFunction(() => !!window.__placeGestures && !!window.__placeTalkers && !!window.__placeRayHit, null, {
      timeout: 40000,
    })
    .then(() => true)
    .catch(() => false)
  check('the conversing pair publishes its live gesture state', gesturesLive)
  if (gesturesLive) {
    await page.evaluate(() => window.__game.getState().setJournalOpen(false))

    // Stand the player at conversational distance on a bearing whose line to the
    // pair is actually CLEAR — the settlement is dense, and a camera dropped on a
    // fixed bearing can end up inside a hut, which would photograph a wall and
    // prove nothing about an arm.
    //
    // Point 549 — WHY THIS COULD ROTATE ITS VERDICT on an unchanged layout. The
    // search teleported the player and ray-probed inside ONE page call, and
    // `__placeRayHit` casts from the CAMERA, which only follows the player on the
    // next drawn frame. So all sixteen bearings were probed from wherever the
    // camera still stood — one answer, sixteen times, and which answer depended
    // on where the block before had left it. Each bearing is now DRAWN before it
    // is judged (the shape `probeSilhouetteFooting` and the speech probe already
    // use), a first miss is retried from a settled scene, and a real miss names
    // what stood in every line instead of reporting a bare `false`.
    const standAtPair = async () => {
      const centre = await page.evaluate(() => {
        const t = window.__placeTalkers
        return t ? { cx: (t[0].x + t[1].x) / 2, cz: (t[0].z + t[1].z) / 2 } : null
      })
      if (!centre) return { stood: null, tried: 0, blocked: ['the pair publishes no position'] }
      const blocked = []
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        const hit = await page.evaluate(
          ([bearing, c]) =>
            new Promise((res) => {
              const p = window.__placePlayer
              p.x = c.cx + Math.sin(bearing) * 3.3
              p.z = c.cz + Math.cos(bearing) * 3.3
              p.yaw = Math.atan2(-(c.cx - p.x), -(c.cz - p.z))
              p.pitch = -0.06
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  const h = window.__placeRayHit(c.cx, 1.05, c.cz)
                  res({ hit: h.hitDistance, target: h.targetDistance, name: h.hitName })
                }),
              )
            }),
          [a, centre],
        )
        if (hit.hit == null || hit.hit >= hit.target - 0.45) {
          return { stood: { cx: centre.cx, cz: centre.cz, bearing: a }, tried: i + 1, blocked }
        }
        blocked.push(`${a.toFixed(2)}→${hit.name} at ${hit.hit.toFixed(2)} of ${hit.target.toFixed(2)}`)
      }
      return { stood: null, tried: 16, blocked }
    }
    let search = await standAtPair()
    if (!search.stood) {
      // The pair WALKS: a hut that stood in every line a moment ago need not
      // still. Retried once from a settled scene before the miss is believed.
      await waitForSceneBuilt(page).catch(() => {})
      search = await standAtPair()
    }
    const stood = search.stood
    check(
      'a clear standpoint at conversational distance from the pair exists',
      stood != null,
      stood
        ? `bearing ${stood.bearing.toFixed(2)} rad, the ${search.tried}. of 16 tried`
        : `all ${search.tried} bearings blocked: ${search.blocked.join(', ')}`,
    )

    // --- the four poses, one frame each -------------------------------------
    // Long durations so the pose survives the shutter's own settling; the wait
    // is on the pose being open, never on the wall clock.
    const HOLD = 12
    const poseAway = (p) =>
      Math.abs(p.left.pitch - 0.04) +
      Math.abs(p.right.pitch - 0.04) +
      Math.abs(p.left.yaw) +
      Math.abs(p.right.yaw) +
      Math.abs(p.lean) +
      Math.abs(p.turn)
    // The pair GLANCES at a near traveller (design.md §19.10): it turns on the
    // spot with real steps, then stays home for the glance's cooldown. A shutter
    // inside that turn photographs a stride, not the gesture, so each gesture
    // starts only once both face each other and the feet are down. The wait counts
    // the game's own clamped frame time (at most 0.1 s a frame) and is bounded.
    const pairSettled = (seconds) =>
      page.evaluate(
        (need) =>
          new Promise((res) => {
            const read = () => {
              const yaws = window.__placeTalkerYaws()
              const g = window.__placeGestures()[0]
              const turned = Math.max(...window.__placeTalkers.map((t, k) => Math.abs(Math.atan2(Math.sin(yaws[k] - t.yaw), Math.cos(yaws[k] - t.yaw)))))
              return { turned, kind: g.kind, t: g.t }
            }
            const first = read().turned
            let home = 0
            let waited = 0
            let last = performance.now()
            const tick = () => {
              const at = performance.now()
              const dt = Math.min(0.1, (at - last) / 1000)
              last = at
              waited += dt
              const now = read()
              home = now.turned < 1e-3 ? home + dt : 0
              const settled = now.turned < 1e-3 && home >= need
              if (settled || waited > 30) res({ ...now, settled, first })
              else requestAnimationFrame(tick)
            }
            tick()
          }),
        seconds,
      )
    for (const kind of ['beckon', 'point', 'refuse', 'indicate']) {
      const who = 0
      // Settle the pair, watch its turn in EVERY frame from here on, then open the
      // gesture: the first picture and every retake take this same path.
      const openGesture = async () => {
        const settled = await pairSettled(1)
        await page.evaluate(
          ([k, hold, w]) => {
            const watch = (window.__pairWatch = { turned: 0, on: true })
            const tick = () => {
              if (!watch.on) return
              const yaws = window.__placeTalkerYaws()
              window.__placeTalkers.forEach((t, i) => {
                const d = yaws[i] - t.yaw
                watch.turned = Math.max(watch.turned, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))))
              })
              requestAnimationFrame(tick)
            }
            tick()
            window.__placeForceGesture(w, k, hold)
          },
          [kind, HOLD, who],
        )
        // Wait for the POSE to be open, not for a reading on the gesture's clock.
        // That clock is the frame delta CLAMPED to 0.1 s, so on a host rendering
        // at 1 FPS under load it advances ten times slower than the wall clock and
        // a threshold in gesture-seconds turns into minutes of waiting. The pose
        // is the thing the frame must show, and it is open after three frames.
        const open = await page
          .waitForFunction(
            (w) => {
              const g = window.__placeGestures()[w]
              if (!g || !g.kind) return false
              const p = g.pose
              return (
                Math.abs(p.left.pitch - 0.04) + Math.abs(p.right.pitch - 0.04) + Math.abs(p.lean) > 0.5
              )
            },
            who,
            { timeout: 60000 },
          )
          .then(() => true)
          .catch(() => false)
        return { settled: settled.settled, before: settled.first, open }
      }
      let { settled, before, open: opened } = await openGesture()
      check(`the ${kind} gesture opens into a pose that can be seen`, opened)
      const shown = await page.evaluate((w) => window.__placeGestures()[w], who)
      check(
        `${kind}: the figure's arms leave the rest pose`,
        !!shown && shown.kind === kind && poseAway(shown.pose) > 0.5,
        shown ? `${shown.kind}, pose distance ${poseAway(shown.pose).toFixed(2)}` : 'no state',
      )
      // The partner keeps still: a gesture belongs to ONE figure.
      const partner = await page.evaluate(() => window.__placeGestures()[1])
      check(
        `${kind}: the listener is not gesturing at the same time`,
        !!partner && partner.kind === null,
        partner ? String(partner.kind) : 'no state',
      )
      if (stood) {
        // A new glance may start while the gesture runs; its picture is then taken
        // again from a settled pair, at most twice. An unsettled pair is not drawn.
        let good = false
        let seen = null
        let shots = 0
        while (!good && shots < 3) {
          if (shots > 0) ({ settled, before, open: opened } = await openGesture())
          shots++
          if (!settled || !opened) continue
          await nextFrames(4)
          await frame(`479-gesture-${kind}`, {
            local: { x: stood.cx - 0.5, y: 1.15, z: stood.cz },
            label: `the villager's ${kind} gesture`,
          })
          seen = await page.evaluate((w) => {
            window.__pairWatch.on = false
            const g = window.__placeGestures()[w]
            return { turned: window.__pairWatch.turned, kind: g.kind, t: g.t, pose: g.pose }
          }, who)
          good = seen.turned < 1e-3 && seen.kind === kind && poseAway(seen.pose) > 0.5
        }
        check(
          `${kind}: the pair stands facing each other through its picture`,
          good,
          `turned ${before.toFixed(2)} rad before the wait, settled ${settled}, pose open ${opened}, ` +
            (seen ? `at most ${seen.turned.toFixed(3)} rad through the shutter, gesture ${seen.kind} at ${seen.t.toFixed(1)} s, pose distance ${poseAway(seen.pose).toFixed(2)}` : 'no picture taken') +
            `, attempt ${shots} of at most 3`,
        )
      }
    }

    // --- a gesture ENDS by itself, and rest really is rest -------------------
    // A SHORT gesture, so the end arrives within a bounded number of FRAMES even
    // where each frame is a second long.
    await page.evaluate(() => window.__placeForceGesture(0, 'point', 0.6))
    // Read the resting state IN the same poll that observes the end: nothing
    // else poses this pair since point 580, but the read stays inside the poll
    // so the check cannot race whatever drives the arms next.
    const restHandle = await page
      .waitForFunction(
        () => {
          const g = window.__placeGestures()[0]
          if (g.kind !== null) return null
          return { kind: g.kind, left: g.pose.left, right: g.pose.right, lean: g.pose.lean, turn: g.pose.turn }
        },
        null,
        { timeout: 60000 },
      )
      .catch(() => null)
    check('a gesture ends on its own — no figure is left holding a pose', restHandle != null)
    const atRest = restHandle ? await restHandle.jsonValue() : { kind: 'never ended', left: {}, right: {} }
    check(
      'and the figure stands at rest again: both arms down, no lean, no turn',
      atRest.kind === null &&
        atRest.lean === 0 &&
        atRest.turn === 0 &&
        atRest.left.yaw === 0 &&
        atRest.right.yaw === 0,
      JSON.stringify(atRest),
    )

    // --- sampled over the standing conversation -----------------------------
    // A single instant proves nothing about a quiet pair: sample across frames.
    // Since point 580 the sample must find the pair QUIET — the two used to
    // cycle the four gestures as ambient dressing, with no utterance behind any
    // of them and at any distance, which is the mute pantomime the user
    // reported. Every gesture in a settlement now belongs to a figure whose
    // words the player can hear (the children's and adults' teaching paths,
    // covered purely in src/communication/spokenGesture.test.ts).
    const samples = []
    for (let i = 0; i < 30; i++) {
      samples.push(await page.evaluate(() => window.__placeGestures()))
      await nextFrames(4)
    }
    const kinds = ['beckon', 'point', 'refuse', 'indicate']
    const bad = samples.filter((s) => s.some((g) => g.kind !== null && !kinds.includes(g.kind)))
    check('every live gesture is one of the four kinds', bad.length === 0, `${bad.length} of ${samples.length} samples`)
    const overrun = samples.filter((s) => s.some((g) => g.kind !== null && g.t > g.duration))
    check('no gesture ever runs past its own duration', overrun.length === 0, `${overrun.length} overruns`)
    const both = samples.filter((s) => s[0].kind !== null && s[1].kind !== null)
    check('the pair takes turns — the two never gesture over each other', both.length === 0, `${both.length} overlaps`)
    const seen = new Set(samples.flatMap((s) => s.map((g) => g.kind)).filter(Boolean))
    check(
      'the standing pair mimes nothing on its own — no gesture without a word',
      seen.size === 0,
      [...seen].join(', ') || 'quiet',
    )
    const restBroken = samples.filter((s) =>
      s.some((g) => g.kind === null && (g.pose.lean !== 0 || g.pose.turn !== 0 || g.pose.left.yaw !== 0)),
    )
    check('a figure that is not speaking stands exactly at rest', restBroken.length === 0, `${restBroken.length} samples`)
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
}

// THE FISHERMEN BESIDE THE CHILDREN'S BANK GAME (work-order 1237, rebuilt by
// 1245). Two men work a drift net from their dugout; the net man's words go to
// the paddler, the catch goes in a woven basket to their own fire. Five
// standing places, each judged by the rendered projection:
//  - the lane's upstream end, for the DOWNSTREAM word;
//  - the boat's, s = +49 m, 2.4 m off the waterline looking out toward the landing:
//    the haul and then the UPSTREAM word over the net man's head are in frame,
//    no child and no play rock is;
//  - behind the UPSTREAM play rock, looking downstream along the moved stretch:
//    the children's game is in frame, and the boat's words cannot be heard
//    there (the stand lies beyond the CALL reach of every place they fall);
//  - inland of the fishers' fire: the carrier, the griller and the smoking rack
//    with its fish are in frame;
//  - the pounding pair by the fishers' fire.
// Spectator-time knobs only, put back afterwards: the roam is shortened as the
// children-bank-game section does, the reading is held long enough for a
// headless shutter, and ROCK is marked heard — the direction words follow the
// listener's first ROCK, and a player standing here has met the rocks already.
if (section('villager-canoe')) {
  const was = await page.evaluate(() => {
    const b = window.__balance.villageLife.bankGame
    const c = window.__balance.communication
    const k = window.__balance.villageLife.canoe
    const kept = { roamSeconds: b.roamSeconds, roamGuardSeconds: b.roamGuardSeconds, labelSeconds: c.labelSeconds, haulSeconds: k.haulSeconds, liftSeconds: k.liftSeconds }
    b.roamSeconds = 8
    b.roamGuardSeconds = 8
    c.labelSeconds = 12
    // A slow haul, so the headless shutter finds the net still half out on
    // the water: the same code path at a longer configured value.
    k.haulSeconds = 60
    // A slow lift at the landing, so the shutter finds the net man still
    // squatting ashore over the basket (point 1387).
    k.liftSeconds = 8
    return kept
  })
  try {
    await goToPlace('bambara-village')
    const ready = await page
      .waitForFunction(() => !!window.__placeCanoe && !!window.__placeFishFire && !!window.__placeLayout?.playRocks && !!window.__placeTag && !!window.__placePlayer, null, { timeout: 40000 })
      .then(() => true)
      .catch(() => false)
    check('the river village carries the fishermen’s dugout and their fire beside the children’s bank game', ready)
    if (ready) {
      await page.evaluate(() => {
        const g = window.__game.getState()
        if (!Object.hasOwn(g.communication.heard, g.vocabulary.ROCK)) g.hearUtterance(g.vocabulary.ROCK)
      })
      // Where a world point lands in the rendered frame, and whether it does —
      // installed once in the page, read by all three standing places below.
      await page.evaluate(() => {
        const apply = (e, v) => [0, 1, 2, 3].map((r) => e[r] * v[0] + e[r + 4] * v[1] + e[r + 8] * v[2] + e[r + 12] * v[3])
        window.__canoeFrameAt = (x, y, z) => {
          const cam = window.__placeCamera
          const eye = apply(cam.matrixWorldInverse.elements, [x, y, z, 1])
          const clip = apply(cam.projectionMatrix.elements, eye)
          const w = clip[3]
          if (!(w > 0)) return { inFrame: false }
          const n = { x: clip[0] / w, y: clip[1] / w, z: clip[2] / w }
          return { inFrame: Math.abs(n.x) <= 1 && Math.abs(n.y) <= 1 && n.z < 1 }
        }
        // Seen = in the frame AND not hidden behind something nearer.
        window.__canoeSeen = (x, y, z, slack = 0.6) => {
          if (!window.__canoeFrameAt(x, y, z).inFrame) return false
          const ray = window.__placeRayHit ? window.__placeRayHit(x, y, z) : null
          return !ray || ray.hitDistance === null || ray.hitDistance >= ray.targetDistance - slack
        }
      })
      const standAt = async (at, look) => {
        await page.evaluate(({ at, look }) => {
          const p = window.__placePlayer
          p.x = at.x
          p.z = at.z
          p.pitch = 0
          // Place-camera yaw 0 looks toward -Z: aim with the +PI complement.
          p.yaw = Math.atan2(look.x - at.x, look.z - at.z) + Math.PI
        }, { at, look })
        await nextFrames(2)
      }
      const inPlace = () => page.evaluate(() => window.__game.getState().placeId === 'bambara-village' && !!window.__placeCamera)

      // --- 0. The DOWNSTREAM word at the lane's upstream end -----------------
      // Heard from the waterline near the lane's upstream end: the net man's
      // word to the paddler, its reading over his head naming DOWNSTREAM, and
      // the paddler's answer — he stops paddling and swings the bow out.
      const upEnd = await page.evaluate(() => {
        const L = window.__placeCanoe().lane
        const s = 4
        return {
          at: { x: L.nx * (L.waterline - 0.6) + L.fx * s, z: L.nz * (L.waterline - 0.6) + L.fz * s },
          look: { x: L.start.x, z: L.start.z },
        }
      })
      await standAt(upEnd.at, upEnd.look)
      const downWord = await page
        .waitForFunction(() => {
          const c = window.__placeCanoe?.()
          if (!c || c.phase !== 'callDown' || !c.word || c.word.state !== 'said') return null
          const l = (window.__speech?.labels() ?? []).find((x) => x.speakerId === 'village-canoe')
          if (!l) return null
          return { atoms: l.atoms, expected: window.__game.getState().vocabulary.DOWNSTREAM }
        }, null, { timeout: 300000, polling: 100 })
        .then((h) => h.jsonValue())
        .catch(() => null)
      check('at the upstream end the net man says DOWNSTREAM to the paddler, the reading over his head',
        !!downWord && downWord.atoms.length === 1 && downWord.atoms[0] === downWord.expected, JSON.stringify(downWord))
      if (downWord) {
        const swung = await page
          .waitForFunction(() => {
            const c = window.__placeCanoe?.()
            return !!c && c.phase === 'turn' && c.paddlerAction === 'swing' && c.net > 0
          }, null, { timeout: 20000, polling: 100 })
          .then(() => true)
          .catch(() => false)
        check('and the paddler answers it: he stops paddling and swings the bow out as the net goes out', swung)
      }

      // --- 1. The boat's standing place: the haul, then the UPSTREAM word ----
      const boat = await page.evaluate(() => {
        const c = window.__placeCanoe()
        const L = c.lane
        // Near where the haul happens (s = +47, 7 m out): close enough that
        // the float line and the fish read at their size.
        // Waded out ankle-to-knee deep, about 5 m from the hull's shore side and
        // a little DOWNSTREAM of it: the float line trails upstream, so the
        // floats still out lie beyond the hull rather than under the lens.
        const s = 49
        const stand = { x: L.nx * (L.waterline + 2.4) + L.fx * s, z: L.nz * (L.waterline + 2.4) + L.fz * s }
        const look = { x: L.nx * (L.out - 1) + L.fx * 46, z: L.nz * (L.out - 1) + L.fz * 46 }
        return { stand, look }
      })
      await standAt(boat.stand, boat.look)
      const boatView = () => page.evaluate(() => {
        const seen = window.__canoeSeen
        const at = window.__canoeFrameAt
        const c = window.__placeCanoe()
        const L = window.__placeLayout
        const kids = (window.__placeTag().children ?? []).map((k) => at(k.x, 0.4, k.z))
        const rocks = [L.playRocks.upstream, L.playRocks.downstream].map((r) => at(r.x, 0.5, r.z))
        return {
          phase: c.phase,
          net: c.net,
          inHull: c.inHull,
          catch: c.catch,
          paddlerAction: c.paddlerAction,
          hull: at(c.x, 0, c.z).inFrame,
          paddler: seen(c.paddler.x, 0.4, c.paddler.z, 0.8),
          netMan: seen(c.netMan.x, 0.4, c.netMan.z, 0.8),
          floats: (c.floats ?? []).filter((f) => at(f.x, -0.2, f.z).inFrame).length,
          kidsInFrame: kids.filter((k) => k.inFrame).length,
          rocksInFrame: rocks.filter((r) => r.inFrame).length,
        }
      })
      const hauling = await page
        .waitForFunction(() => {
          const c = window.__placeCanoe?.()
          // Mid-haul: the float line still out on the water, fish coming up.
          // Late in the haul: several fish up in the net, the last floats still out.
          return !!c && c.phase === 'haul' && c.inHull >= 3 && c.net > 0.3
        }, null, { timeout: 300000, polling: 100 })
        .then(() => true)
        .catch(() => false)
      check('the two men haul the net in at the downstream end, the catch coming up', hauling)
      const atBoat = await inPlace()
      check('the boat’s standing place is inside the settlement', atBoat)
      if (hauling && atBoat) {
        await page.evaluate(() => { window.__placePlayer.pitch = -0.12 })
        await nextFrames(2)
        const seen = await boatView()
        // THE CATCH READS: at least three fish in the frame and not hidden,
        // each drawn long enough on screen to be a fish and not a speck. A
        // fish counts only when the camera's ray to its centre first strikes
        // a fish surface within its half-thickness of that centre — a fish
        // behind the hull, a man or the bank does not.
        const fish = await page.evaluate(() => {
          const scene = window.__placeScene
          const cam = window.__placeCamera
          scene.updateMatrixWorld(true)
          const out = []
          scene.traverseVisible((o) => {
            if (o.name !== 'village-canoe-fish' || !o.visible) return
            const head = cam.position.clone().set(0, 0, 0.5).applyMatrix4(o.matrixWorld).project(cam)
            const tail = cam.position.clone().set(0, 0, -0.5).applyMatrix4(o.matrixWorld).project(cam)
            if ([head, tail].some((p) => Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z >= 1)) return
            const centre = cam.position.clone().set(0, 0, 0).applyMatrix4(o.matrixWorld)
            const ray = window.__placeRayHit(centre.x, centre.y, centre.z)
            const unhidden = ray.hitName === 'village-canoe-fish' && ray.hitDistance !== null && ray.targetDistance - ray.hitDistance <= 0.12
            out.push({ px: Math.hypot((head.x - tail.x) * window.innerWidth / 2, (head.y - tail.y) * window.innerHeight / 2), unhidden, hit: ray.hitName })
          })
          return out
        })
        check('at least three unhidden fish are in the frame, each at least 25 px long',
          fish.filter((f) => f.unhidden && f.px >= 25).length >= 3,
          JSON.stringify(fish.map((f) => ({ px: Math.round(f.px), seen: f.unhidden, hit: f.hit }))))
        check('from the boat’s standing place the hull and both men are in frame, nothing hiding them',
          seen.hull && seen.paddler && seen.netMan, JSON.stringify(seen))
        check('both haul, and there are fish in the hull', seen.paddlerAction === 'haul' && seen.inHull >= 2, JSON.stringify(seen))
        check('the float line is on the water in the frame', seen.floats >= 3, JSON.stringify(seen))
        check('and no child and no play rock is in the picture', seen.kidsInFrame === 0 && seen.rocksInFrame === 0,
          `${seen.kidsInFrame} children, ${seen.rocksInFrame} rocks`)
        const c = await page.evaluate(() => window.__placeCanoe())
        await frame('1245-fishers-haul-from-boat-stand', {
          local: { x: c.x, y: 0.3, z: c.z },
          label: 'the two fishermen hauling the drift net into their dugout at the downstream end, silvery fish in the hull, seen from the boat’s standing place on the waterline; no child and no play rock in the picture',
        })
      }
      // The net man ashore at the landing, squatting to the basket (point
      // 1387): the SAME man who knelt in the hull — one drawn body, no double.
      const ashore = await page
        .waitForFunction(() => {
          const c = window.__placeCanoe?.()
          return !!c && c.phase === 'unload' && !c.netMan.inBoat && c.netMan.reach > 0.3
        }, null, { timeout: 120000, polling: 100 })
        .then(() => true)
        .catch(() => false)
      check('at the landing the net man steps ashore to unload', ashore)
      if (ashore && atBoat) {
        const squatting = () => page.evaluate(() => {
          const c = window.__placeCanoe()
          return c.phase === 'unload' && !c.netMan.inBoat && c.netMan.reach > 0.3
        })
        // HELD FROM A SQUATTING FRAME THROUGH THE SHUTTER (point 1456): the
        // positioning and the shutter's readiness wait ran seconds under load
        // while he finished unloading, so a reading before them judged a pose
        // the picture never showed. Life is frozen in the very frame that
        // reads him squatting, before either, so the readings are the pose in
        // the picture; the thaw runs whatever the capture does.
        const before = await page
          .waitForFunction(() => {
            const c = window.__placeCanoe()
            if (!(c.phase === 'unload' && !c.netMan.inBoat && c.netMan.reach > 0.3)) return false
            window.__placeFreezeLife(true)
            return true
          }, null, { timeout: 30000, polling: 'raf' })
          .then(() => true)
          .catch(() => false)
        let after = false
        try {
          const nm = await page.evaluate(() => { const c = window.__placeCanoe(); return { x: c.netMan.x, z: c.netMan.z } })
          await standAt(boat.stand, nm)
          const one = await page.evaluate(() => {
            const c = window.__placeCanoe()
            let named = 0
            let visible = 0
            window.__placeScene.traverse((o) => {
              if (!o.name.startsWith('village-canoe-netman')) return
              named++
              if (o.visible) visible++
            })
            return { named, visible, inFrame: window.__canoeSeen(c.netMan.x, 0.4, c.netMan.z, 0.8), phase: c.phase, inBoat: c.netMan.inBoat }
          })
          check('ashore he is the one net man figure the hull carried, in the frame', one.named === 1 && one.visible === 1 && one.inFrame && !one.inBoat, JSON.stringify(one))
          await frame('1387-netman-ashore-unloading', {
            local: { x: nm.x, y: 0.5, z: nm.z },
            label: 'at the landing the net man squats ashore over the basket while unloading — the same man, same body and dress, who knelt in the dugout in the haul picture; no child and no play rock in the picture',
          })
          after = await squatting()
        } finally {
          await page.evaluate(() => window.__placeFreezeLife(false))
        }
        check('he was still squatting ashore, unloading, before and after the shutter', before && after, JSON.stringify({ before, after }))
      }
      // The net man's word to the paddler once the basket is set down, and the
      // paddler's hard strokes that answer it.
      const word = await page
        .waitForFunction(() => {
          const c = window.__placeCanoe?.()
          if (!c || c.phase !== 'callUp' || !c.word || c.word.state !== 'said') return null
          const l = (window.__speech?.labels() ?? []).find((x) => x.speakerId === 'village-canoe')
          if (!l) return null
          return { atoms: l.atoms, expected: window.__game.getState().vocabulary.UPSTREAM }
        }, null, { timeout: 120000, polling: 200 })
        .then((h) => h.jsonValue())
        .catch(() => null)
      check('at the landing the net man says UPSTREAM to the paddler, and the reading stands over his head',
        !!word && word.atoms.length === 1 && word.atoms[0] === word.expected, JSON.stringify(word))
      if (word && atBoat) {
        // Turned toward the landing, where the boat now lies.
        const at = await page.evaluate(() => { const c = window.__placeCanoe(); return { x: (c.netMan.x + c.paddler.x) / 2, z: (c.netMan.z + c.paddler.z) / 2 } })
        await standAt(boat.stand, at)
        const label = await page.evaluate(() => {
          const l = window.__speech.anchorScreen('village-canoe')
          return !!l && l.x >= 0 && l.x <= window.innerWidth && l.y >= 0 && l.y <= window.innerHeight ? l : null
        })
        const seen = await boatView()
        check('the word and both men are in the frame from the boat’s standing place', !!label && seen.paddler && seen.netMan, JSON.stringify({ label, seen }))
        const c = await page.evaluate(() => window.__placeCanoe())
        await frame('1245-fishers-upstream-word-from-boat-stand', {
          local: { x: c.netMan.x, y: 0.6, z: c.netMan.z },
          label: 'at the landing, back aboard after the full basket is set on the bank, the net man says UPSTREAM to the paddler — the reading over his head; no child and no play rock in the picture',
        })
        const answered = await page
          .waitForFunction(() => {
            const c = window.__placeCanoe?.()
            // The word obeyed: pushing off, or already back on the lane, with
            // hard strokes either way.
            return !!c && (c.phase === 'launch' || c.phase === 'up') && c.paddlerAction === 'hard'
          }, null, { timeout: 20000, polling: 100 })
          .then(() => true)
          .catch(() => false)
        check('and the paddler answers it with hard strokes, pushing off', answered)
      }

      // --- 2. Behind the upstream rock, looking downstream ------------------
      const played = await page
        .waitForFunction(() => {
          const t = window.__placeTag?.()
          return !!t && (t.phase === 'run' || t.phase === 'regroup')
        }, null, { timeout: 300000, polling: 250 })
        .then(() => true)
        .catch(() => false)
      check('the children come down to the moved stretch and play their round', played)
      if (played) {
        const behind = await page.evaluate(() => {
          const L = window.__placeLayout
          const b = L.bank
          const down = L.playRocks.downstream
          const up = L.playRocks.upstream
          const look = { x: (up.x + down.x) / 2, z: (up.z + down.z) / 2 }
          const reach = (c) =>
            c.kind === 'box' ? Math.hypot(c.hx, c.hz) : c.kind === 'segment' ? c.r + Math.hypot(c.x2 - c.x1, c.z2 - c.z1) / 2 : c.r
          const clearAt = (x, z) => {
            let clear = Infinity
            for (const c of window.__placeColliders ?? []) {
              const m = c.kind === 'segment' ? { x: (c.x1 + c.x2) / 2, z: (c.z1 + c.z2) / 2 } : { x: c.x, z: c.z }
              clear = Math.min(clear, Math.hypot(x - m.x, z - m.z) - reach(c))
            }
            return clear
          }
          for (const inland of [4, 3, 5, 6]) {
            for (const along of [4, 3, 5]) {
              // UPSTREAM of the rock: against the flow direction.
              const at = { x: up.x - b.fx * along - b.nx * inland, z: up.z - b.fz * along - b.nz * inland }
              const clear = clearAt(at.x, at.z)
              if (clear > 0.35) return { at, look, inland, along, clear }
            }
          }
          return null
        })
        check('there is free ground to stand on behind the upstream rock', !!behind,
          behind ? `${behind.along} m upstream of it, ${behind.inland} m inland, ${behind.clear.toFixed(2)} m clear` : 'no free stand')
        if (behind) await standAt(behind.at, behind.look)
        const held = !!behind && await inPlace()
        check('the stand behind the upstream rock is inside the settlement', held)
        if (held) {
          // Between two runs the runners stand at a rock, and at the near one it
          // hides them from here: the picture belongs to a RUN across the open
          // stretch. So the wait is on the round itself, not on a count of
          // rendered frames that a fast machine burns inside one tap pause, and
          // life is held on the very frame that shows it.
          try {
            const game = await page.evaluate(() => new Promise((resolve, reject) => {
              const began = performance.now()
              const trace = []
              let frames = 0
              let latest = { downRock: false, kidsSeen: null, kids: 0 }
              let next = 0
              const settle = (done) => {
                clearTimeout(deadline)
                cancelAnimationFrame(next)
                done()
              }
              const capMs = 180000
              const giveUp = () => settle(() => resolve({ ...latest, good: false, trace: trace.slice(-12) }))
              // A clock of its own: a page that stops drawing never reaches a
              // deadline read inside its own frames.
              const deadline = setTimeout(giveUp, capMs)
              const probe = () => {
                const L = window.__placeLayout
                const t = window.__placeTag()
                const kids = t.children ?? []
                // The sight lines are cast only during a run: on every frame of the
                // whole wait they would slow the page to a couple of frames a second.
                const running = t.phase === 'run'
                const now = {
                  downRock: window.__canoeFrameAt(L.playRocks.downstream.x, 0.5, L.playRocks.downstream.z).inFrame,
                  kidsSeen: running ? kids.filter((k) => window.__canoeSeen(k.x, 0.4, k.z)).length : null,
                  kids: kids.length,
                }
                const seconds = (performance.now() - began) / 1000
                const last = trace[trace.length - 1]
                if (!last || last.phase !== t.phase || last.seen !== now.kidsSeen) trace.push({ phase: t.phase, seen: now.kidsSeen, frame: frames, s: +seconds.toFixed(1) })
                frames++
                const good = running && now.downRock && now.kidsSeen >= 3
                latest = now
                if (!good) return void (next = requestAnimationFrame(look))
                window.__placeFreezeLife(true)
                settle(() => resolve({ ...now, good, trace: trace.slice(-12) }))
              }
              const look = () => {
                try { probe() } catch (error) { settle(() => reject(error)) }
              }
              next = requestAnimationFrame(look)
            }))
            check('from behind the upstream rock the children’s game is in frame, the children not hidden',
              game.good, `${game.kidsSeen}/${game.kids} children seen, downstream rock ${game.downRock}, ${JSON.stringify(game.trace)}`)
            // The boat's words fall at the lane's upstream end and at the landing:
            // both beyond the CALL register's reach of this stand.
            const apart = await page.evaluate((at) => {
              const c = window.__placeCanoe()
              const L = c.lane
              const reach = window.__balance.communication.call.reach
              const nearest = Math.min(
                Math.hypot(at.x - L.start.x, at.z - L.start.z),
                Math.hypot(at.x - L.berth.x, at.z - L.berth.z),
              )
              return { nearest, reach }
            }, behind.at)
            check('the boat’s spoken exchange cannot be heard there', apart.nearest > apart.reach,
              `${apart.nearest.toFixed(1)} m to the nearest word against a ${apart.reach} m CALL reach`)
            await frame('1245-village-children-from-behind-upstream-rock', {
              local: { x: behind.look.x, y: 0.5, z: behind.look.z },
              label: 'the children’s bank game on its moved stretch, seen from behind the upstream play rock looking downstream; the fishermen’s words do not carry here',
            })
          } finally {
            await page.evaluate(() => window.__placeFreezeLife(false))
          }
        }
      }

      // --- 3. The fishers' fire ---------------------------------------------
      const fireStand = await page.evaluate(() => {
        const f = window.__placeFishFire()
        const b = window.__placeLayout.bank
        const s = f.sites
        // Inland of the fire and well downstream of it, looking across at the
        // rack: obliquely, so the kneeling griller does not stand between the
        // camera and his own embers (the first run's frame).
        const look = { x: (s.fire.x + s.rack.x) / 2, z: (s.fire.z + s.rack.z) / 2 }
        return { at: { x: look.x - b.nx * 5.5 + b.fx * 2, z: look.z - b.nz * 5.5 + b.fz * 2 }, look }
      })
      const gutting = await page
        .waitForFunction(() => window.__placeFishFire?.().carrier.phase === 'gut', null, { timeout: 200000, polling: 250 })
        .then(() => true)
        .catch(() => false)
      check('the carrier guts the catch at the fishers’ fire', gutting)
      // The people at the fire have human bodies now (the villager-dress
      // work): a chest hides the rack where a cone's thin top did not. So the
      // stand is tried along the bank as well, and the first from which all
      // four are seen is taken — the check itself stays as strict.
      const readSeen = () =>
        page.evaluate(() => {
          const f = window.__placeFishFire()
          const s = f.sites
          const seen = window.__canoeSeen
          return {
            carrier: seen(f.carrier.x, 0.4, f.carrier.z, 0.8),
            griller: seen(s.griller.x, 0.4, s.griller.z, 0.8),
            rack: seen(s.rack.x, 0.9, s.rack.z, 0.8),
            rackFish: f.rack.length,
            fire: seen(s.fire.x, 0.2, s.fire.z, 0.8),
          }
        })
      const bankDir = await page.evaluate(() => ({ fx: window.__placeLayout.bank.fx, fz: window.__placeLayout.bank.fz }))
      let seen = null
      let atFire = false
      for (const shift of [0, -1.5, 1.5, -3, 3]) {
        const at = { x: fireStand.at.x + bankDir.fx * shift, z: fireStand.at.z + bankDir.fz * shift }
        await standAt(at, fireStand.look)
        atFire = await inPlace()
        if (!atFire) continue
        seen = await readSeen()
        if (seen.carrier && seen.griller && seen.rack && seen.fire) break
      }
      check('the fire’s standing place is inside the settlement', atFire)
      if (gutting && atFire && seen) {
        check('the carrier, the griller, the fire and the smoking rack are in frame, nothing hiding them',
          seen.carrier && seen.griller && seen.rack && seen.fire, JSON.stringify(seen))
        check('and the rack carries fish', seen.rackFish >= 3, JSON.stringify(seen))
        const f = await page.evaluate(() => window.__placeFishFire().sites.fire)
        await frame('1245-fishers-fire', {
          local: { x: f.x, y: 0.4, z: f.z },
          label: 'the fishers’ own fire by the landing: the carrier gutting the catch at the board, the griller turning fish over the embers, the smoking rack with its fish and the storage basket beside it',
        })
      }

      // --- 4. The pounding pair by the fishers' fire (point 1282) ------------
      // One mortar in the village: the fish eater's mortar is gone, and the two
      // pounding women work where it stood. Every few minutes they walk together
      // to the smoking rack, each take a fish and eat it there.
      const mortars = await page.evaluate(() => {
        const spot = window.__placeSpots.pounder
        const found = []
        window.__placeScene.traverse((o) => {
          if (o.name !== 'village-mortar') return
          const v = o.getWorldPosition(new o.position.constructor())
          found.push({ x: +v.x.toFixed(2), z: +v.z.toFixed(2), atCentre: Math.hypot(v.x - spot[0], v.z - spot[1]) < 1 })
        })
        const s = window.__placeFishFire().sites
        return { found, duo: s.duoMortar, eaterPestle: !!window.__placeScene.getObjectByName('eater-pestle') }
      })
      check('the village carries exactly one mortar, none at the old village-centre spot, and no fish eater’s mortar',
        mortars.found.length === 1 && !mortars.found[0].atCentre && !mortars.eaterPestle &&
          Math.hypot(mortars.found[0].x - mortars.duo.x, mortars.found[0].z - mortars.duo.z) < 0.05,
        JSON.stringify(mortars))
      const atMortar = await page
        .waitForFunction(() => window.__placeFishFire?.().duo.phase === 'pound', null, { timeout: 200000, polling: 250 })
        .then(() => true)
        .catch(() => false)
      check('the pair is at its mortar by the river between visits', atMortar)
      if (atMortar) {
        // Held at the mortar for the frame, then sent to the rack below.
        await page.evaluate(() => window.__placeFishDuoNext(1e9))
        const pairStand = await page.evaluate(() => {
          const s = window.__placeFishFire().sites
          const m = s.duoMortar
          // Side-on to the pair: along the line square to their stands, a few
          // metres out, on the village side of the walk to the rack.
          const ax = s.duoStands[1].x - s.duoStands[0].x
          const az = s.duoStands[1].z - s.duoStands[0].z
          const d = Math.hypot(ax, az) || 1
          const sx = -az / d
          const sz = ax / d
          const toRack = (s.rack.x - m.x) * sx + (s.rack.z - m.z) * sz
          const k = toRack > 0 ? -1 : 1
          return { at: { x: m.x + sx * k * 3.6, z: m.z + sz * k * 3.6 }, look: { x: m.x, z: m.z } }
        })
        await standAt(pairStand.at, pairStand.look)
        const inside = await inPlace()
        check('the pair’s standing place is inside the settlement', inside)
        const strokes = []
        for (let i = 0; i < 20; i++) {
          strokes.push(await page.evaluate(() => window.__placePounding().women.map((w) => +w.foot.y.toFixed(2))))
          await nextFrames(4)
        }
        const lifts = [0, 1].map((i) => Math.max(...strokes.map((s) => s[i])) - Math.min(...strokes.map((s) => s[i])))
        check('at the river mortar both women pound: each pestle rises and falls', lifts.every((l) => l > 0.2), JSON.stringify(lifts))
        const seen = await page.evaluate(() => {
          const f = window.__placeFishFire()
          const seen = window.__canoeSeen
          return { phase: f.duo.phase, women: f.duo.women.map((w) => seen(w.x, 0.9, w.z, 0.8)), mortar: seen(f.sites.duoMortar.x, 0.4, f.sites.duoMortar.z, 0.5) }
        })
        check('both women and their mortar are in frame, nothing hiding them', inside && seen.phase === 'pound' && seen.women.every(Boolean) && seen.mortar, JSON.stringify(seen))
        const m = await page.evaluate(() => window.__placeFishFire().sites.duoMortar)
        await frame('1282-pair-pounds-by-the-river', {
          local: { x: m.x, y: 0.7, z: m.z },
          label: 'the village’s one mortar, by the fishers’ fire: two women pounding grain alternately where the fish eater’s mortar stood',
        })
        // Now send them: both finish the stroke in hand and walk to the rack.
        await page.evaluate(() => window.__placeFishDuoNext(0))
        const eating = await page
          .waitForFunction(() => window.__placeFishFire?.().duo.phase === 'eat', null, { timeout: 120000, polling: 100 })
          .then(() => true)
          .catch(() => false)
        check('the pair walks to the fish rack together and both eat there', eating)
        if (eating) {
          const rackStand = await page.evaluate(() => {
            const f = window.__placeFishFire()
            const [a, b] = f.sites.duoAtRack
            const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
            // Obliquely from the water side, beyond the rack's far end (away
            // from the fire): their faces and the fish they raise are toward the
            // lens, the rack stands beside them, and neither hides the other.
            const fx = Math.sin(a.yaw)
            const fz = Math.cos(a.yaw)
            const ux = f.sites.rack.x - f.sites.fire.x
            const uz = f.sites.rack.z - f.sites.fire.z
            const ud = Math.hypot(ux, uz) || 1
            return { at: { x: mid.x + (ux / ud) * 3.6 + fx * 2.4, z: mid.z + (uz / ud) * 3.6 + fz * 2.4 }, look: mid, holding: f.duo.women.map((w) => w.fish > 0) }
          })
          await standAt(rackStand.at, rackStand.look)
          await nextFrames(2)
          const inside2 = await inPlace()
          const seen2 = await page.evaluate(() => {
            const f = window.__placeFishFire()
            const seen = window.__canoeSeen
            return { phase: f.duo.phase, women: f.duo.women.map((w) => seen(w.x, 0.9, w.z, 0.8)), holding: f.duo.women.map((w) => w.fish > 0), rack: seen(f.sites.rack.x, 0.9, f.sites.rack.z, 0.8) }
          })
          check('both women stand eating at the rack, each with a fish in hand, in frame', inside2 && seen2.phase === 'eat' && seen2.women.every(Boolean) && seen2.holding.every(Boolean), JSON.stringify({ rackStand, seen2 }))
          const r = await page.evaluate(() => {
            const [a, b] = window.__placeFishFire().sites.duoAtRack
            return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
          })
          await frame('1282-pair-eats-at-fish-fire', {
            local: { x: r.x, y: 0.9, z: r.z },
            label: 'the two pounding women at the fishers’ smoking rack, each eating a smoked fish before they walk back to their mortar together',
          })
          // And back: both at their stands again, pounding alternately.
          const back = await page
            .waitForFunction(() => window.__placeFishFire?.().duo.phase === 'pound', null, { timeout: 120000, polling: 100 })
            .then(() => true)
            .catch(() => false)
          const atStands = back && (await page.evaluate(() => {
            const f = window.__placeFishFire()
            return f.duo.women.every((w, i) => Math.hypot(w.x - f.sites.duoStands[i].x, w.z - f.sites.duoStands[i].z) < 0.05)
          }))
          check('the pair walks back to the mortar and both stand at their stands again', atStands)
          const before = await page.evaluate(() => window.__placePounding().women.map((w) => w.impacts))
          const gaps = []
          for (let i = 0; i < 20; i++) {
            gaps.push(await page.evaluate(() => {
              const [a, b] = window.__placePounding().women.map((w) => w.phase)
              return a > 0 && b > 0 ? Math.min((b - a + 1) % 1, (a - b + 1) % 1) : null
            }))
            await nextFrames(4)
          }
          const after = await page.evaluate(() => window.__placePounding().women.map((w) => w.impacts))
          const measured = gaps.filter((g) => g !== null)
          check(
            'back at the mortar both strike again, half a stroke apart',
            atStands && after.every((n, i) => n > before[i]) && measured.length > 0 && measured.every((g) => g > 0.45),
            JSON.stringify({ before, after, gaps }),
          )
        }
      }
    }
  } finally {
    await page.evaluate((kept) => {
      const b = window.__balance.villageLife.bankGame
      b.roamSeconds = kept.roamSeconds
      b.roamGuardSeconds = kept.roamGuardSeconds
      window.__balance.communication.labelSeconds = kept.labelSeconds
      window.__balance.villageLife.canoe.haulSeconds = kept.haulSeconds
      window.__balance.villageLife.canoe.liftSeconds = kept.liftSeconds
      delete window.__canoeFrameAt
      delete window.__canoeSeen
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
    }, was)
  }
}

// --- The mute shore scene (work-order 1250) ----------------------------------
// The user's report `SzeneStummUndGrafikfehler`: at seed 2425147265, the Bambara
// village entered from travel, the boatmen and the children said nothing for a
// long while, a large flat yellow band lay on the river between the dugout and
// the near bank, and a camel stood in the water at the far waterline. This
// section enters THAT world — the page is reloaded on the report's seed and
// booted back onto the suite's own world afterwards, so no other section's world
// changes — and, with no knob turned (ROCK is NOT marked heard, the roam is not
// shortened), asserts on the round's own clock that a boatman's and a child's
// reading appear within a few seconds of entry, then photographs the water in
// front of the shore and probes the drawn surface over it for land.
if (section('mute-shore-scene')) {
  const REPORT_SEED = 2425147265
  const shore = page
  const shoreFrame = frame
  // A fresh game on `seed` (the boot of ./_polish.mjs, with the seed named).
  const bootOn = async (seed) => {
    const url = new URL(BASE)
    if (seed !== null) url.searchParams.set('seed', String(seed))
    await shore.goto(url.toString())
    await shore.evaluate(() => localStorage.clear())
    await shore.reload()
    await shore.waitForFunction(() => window.__game && window.__balance && window.__renderer, null, { timeout: 90000 })
    await assertBackend(shore)
    await nextFrames(30)
    await shore.evaluate(() => {
      window.__balance.randomEventsEnabled = false
      window.__game.getState().setJournalOpen(false)
    })
  }
  try {
    await bootOn(REPORT_SEED)
    check('the shore page runs the reported world', (await shore.evaluate(() => window.__game.getState().seed)) === REPORT_SEED)
    // Entered FROM TRAVEL, as the report was: out of the start place, to the
    // reported position, and in by the use key's own action.
    await shore.evaluate(() => window.__game.getState().leavePlace())
    await shore.waitForFunction(() => !!window.__rivers, null, { timeout: 60000 })
    await shore.evaluate(() => window.__game.getState().debugJumpTo(13.0635, -6.091))
    // The travel panorama is captured before the traveller goes in: the band it
    // draws is what showed through the river (see below), so it must be up.
    const captured = await shore
      .evaluate(async (seed) => {
        window.__panoramaModule = await import('/src/scenes/travel/panoramaCapture.ts')
        return seed
      }, REPORT_SEED)
      .then((seed) => shore.waitForFunction((s) => window.__panoramaModule.hasPanoramaCapture('bambara-village', s), seed, { timeout: 60000 }))
      .then(() => true)
      .catch(() => false)
    check('the travel panorama around the Bambara village is captured before entry', captured)
    await shore.evaluate(() => window.__game.getState().enterPlace('bambara-village'))
    const inside = await shore
      .waitForFunction(() => {
        const g = window.__game.getState()
        return g.placeId === 'bambara-village' && g.enteredFromTravel && !!window.__placeCanoe && !!window.__placeTag &&
          !!window.__placePlayer && !!window.__placeLayout?.playRocks
      }, null, { timeout: 60000 })
      .then(() => true)
      .catch(() => false)
    check('the Bambara village entered from travel carries the dugout and the children`s round', inside)
    check('and its captured panorama band stands on the horizon, as in the report',
      await shore.evaluate(() => window.__placePanoramaActive === true))
    if (inside) {
      // ONE STAND THAT HEARS BOTH, taken at once: on the bank between the play
      // rock nearer the dugout's lane and the lane's upstream end, inside the
      // CALL reach of both (the net man's words and the round's calls are CALL).
      const stand = await shore.evaluate(() => {
        const L = window.__placeCanoe().lane
        const R = window.__placeLayout.playRocks
        const d = (a) => Math.hypot(a.x - L.start.x, a.z - L.start.z)
        const rock = d(R.upstream) <= d(R.downstream) ? R.upstream : R.downstream
        let x = (rock.x + L.start.x) / 2
        let z = (rock.z + L.start.z) / 2
        const out = x * L.nx + z * L.nz
        const inland = L.waterline - 3
        if (out > inland) {
          x -= L.nx * (out - inland)
          z -= L.nz * (out - inland)
        }
        const p = window.__placePlayer
        p.x = x
        p.z = z
        p.pitch = 0
        p.yaw = Math.atan2(L.nx, L.nz) + Math.PI
        return { x, z, toLane: d({ x, z }), toRock: Math.hypot(rock.x - x, rock.z - z), reach: window.__balance.communication.call.reach }
      })
      check('the stand lies within call reach of the dugout`s upstream end and of the near play rock',
        stand.toLane < stand.reach && stand.toRock < stand.reach, JSON.stringify(stand))
      const firstCall = await shore.evaluate(() => window.__balance.villageLife.canoe.firstCallSeconds)
      // THE WINDOW'S PREMISE (work-order 1265): the bank round opens at visit
      // start and, first come first spoken, keeps the shared floor through its
      // cycle (measured: child 3.3 s, boat 9.7 s; before d2c3e690b ungated the
      // round, boat 4.1 s). So the boat's first word is owed within its own
      // hold limit — spoken, not given up unspoken — not within 3 s. Order
      // against the child is deliberately not asserted: either may open.
      // A word given up never shows a label, so the 40 s window fails it.
      const wordWait = await shore.evaluate(() => window.__balance.villageLife.canoe.wordWaitSeconds)
      // The round's own clock is the visit's age; the readings are sampled on
      // every animation frame so a short one cannot fall between two polls.
      const heard = await shore
        .waitForFunction(() => {
          const t = window.__placeTag()
          const seen = (window.__shoreSeen = window.__shoreSeen ?? {})
          for (const l of window.__speech?.labels() ?? []) {
            if (l.speakerId === 'village-canoe' && seen.boat === undefined) {
              seen.boat = t.clock
              // Whether ROCK was already heard at the boat's first reading.
              const g = window.__game.getState()
              seen.rockAtBoat = Object.hasOwn(g.communication.heard, g.vocabulary.ROCK)
            }
            if (/^kid-/.test(l.speakerId) && seen.child === undefined) seen.child = t.clock
          }
          seen.clock = t.clock
          return (seen.boat !== undefined && seen.child !== undefined) || t.clock > 40 ? { ...seen } : null
        }, null, { timeout: 300000, polling: 'raf' })
        .then((h) => h.jsonValue())
        .catch(() => null)
      const rockHeard = await shore.evaluate(() => {
        const g = window.__game.getState()
        return Object.hasOwn(g.communication.heard, g.vocabulary.ROCK)
      })
      check('a boatman`s first word is spoken within his own hold limit (first call + word wait), without ROCK marked heard',
        !!heard && heard.boat !== undefined && heard.boat <= firstCall + wordWait && heard.rockAtBoat === false,
        JSON.stringify({ heard, firstCall, wordWait }))
      check('a child`s reading appears within a few seconds of entry',
        !!heard && heard.child !== undefined && heard.child <= 15, JSON.stringify({ heard, rockHeard }))
      console.log(`# mute-shore-scene: first readings at round clock ${JSON.stringify(heard)} (ROCK heard by then: ${rockHeard})`)

      // THE WATER IN FRONT OF THE SHORE. The report's view: from the bank
      // downstream of the normal, across the river and a little downstream,
      // where the band lay between the dugout and the near bank — taken, as the
      // report was, while the dugout drifts down with its net out.
      await shore
        .waitForFunction(() => {
          const c = window.__placeCanoe?.()
          return !!c && c.phase === 'down' && c.s >= 12
        }, null, { timeout: 180000, polling: 250 })
        .catch(() => {})
      const view = await shore.evaluate(() => {
        window.__game.getState().setJournalOpen(false)
        const c = window.__placeCanoe()
        const L = c.lane
        // A little upstream of the dugout, so it stands in the frame as in the
        // report, looking across the river and on downstream past the plateau.
        const s = Math.max(5, Math.min(30, c.s - 6))
        const back = 7
        const turn = 0.45
        const p = window.__placePlayer
        p.x = L.nx * (L.waterline - back) + L.fx * s
        p.z = L.nz * (L.waterline - back) + L.fz * s
        p.pitch = 0
        const lx = L.nx * Math.cos(turn) + L.fx * Math.sin(turn)
        const lz = L.nz * Math.cos(turn) + L.fz * Math.sin(turn)
        p.yaw = Math.atan2(lx, lz) + Math.PI
        return { s, x: p.x, z: p.z }
      })
      await nextFrames(10)
      // Every point of the river surface between the near bank and the lane that
      // lands in the frame is probed: what the frame draws there must be water,
      // never land lying on it.
      const probe = await shore.evaluate(({ s }) => {
        const L = window.__placeCanoe().lane
        const cam = window.__placeCamera
        const apply = (e, v) => [0, 1, 2, 3].map((r) => e[r] * v[0] + e[r + 4] * v[1] + e[r + 8] * v[2] + e[r + 12] * v[3])
        const inFrame = (x, y, z) => {
          const clip = apply(cam.projectionMatrix.elements, apply(cam.matrixWorldInverse.elements, [x, y, z, 1]))
          if (!(clip[3] > 0)) return false
          return Math.abs(clip[0] / clip[3]) <= 1 && Math.abs(clip[1] / clip[3]) <= 1
        }
        let probed = 0
        const land = []
        for (let along = s - 20; along <= s + 90; along += 2) {
          for (let out = L.waterline + 0.5; out <= L.out + 3; out += 1) {
            const x = L.nx * out + L.fx * along
            const z = L.nz * out + L.fz * along
            const y = -0.25
            if (!inFrame(x, y, z)) continue
            const r = window.__placeRayHit(x, y, z)
            if (!r || r.hitDistance === null) continue
            probed++
            // Two ways land lay on the water: the BACKDROP drawn as land over
            // the drawn river, and — the reported band — the panorama band's
            // captured savanna seen THROUGH the transparent water where nothing
            // opaque closed its underside. The near bank's lip, the hull and the
            // figures only stand in front and are not counted.
            const landOver = r.hitName === 'landscape-backdrop' && r.hitWater !== null && r.hitWater < 0.5
            // Seen through = under the water the line reaches the horizon band,
            // the sky, or nothing at all; a hull or a float in the water is not.
            const seenThrough = r.hitName === 'place-river' &&
              (r.behindName === 'panorama-band' || r.behindName === null || (r.behindDistance ?? 0) > 150)
            if (landOver || seenThrough) {
              land.push({ along, out: +(out - L.waterline).toFixed(1), name: r.hitName, behind: r.behindName, water: +(r.hitWater ?? 0).toFixed(2) })
            }
          }
        }
        return { probed, land: land.slice(0, 8), landCount: land.length }
      }, view)
      check('the river in front of the shore is drawn as water: no land surface lies on it',
        probe.probed >= 40 && probe.landCount === 0, JSON.stringify(probe))
      console.log(`# mute-shore-scene: ${probe.probed} river points probed from s = ${view.s.toFixed(1)}, ${probe.landCount} drawn as land`)
      // The camel: every horizon silhouette stands on dry drawn ground.
      const feet = await shore.evaluate(() => {
        const info = Object.values(window.__placePanoramaWildlifeInfo ?? {})
        return info.filter((w) => w.visible).map((w) => {
          // Probed straight down: a far silhouette's feet often stand behind a
          // ridge the camera's sight line hits first, which proves nothing.
          const r = window.__placeRayHit(w.x, w.visibleY - 0.05, w.z, [w.x, w.visibleY + 50, w.z])
          // The hit point lies on the same line as the feet, so the two
          // distances differ by the gap between them.
          const gap = r && r.hitDistance !== null ? Math.abs(r.targetDistance - r.hitDistance) : null
          return {
            x: +w.x.toFixed(1), z: +w.z.toFixed(1), name: r?.hitName ?? null, water: r?.hitWater ?? null,
            gap: gap === null ? null : +gap.toFixed(2), near: gap !== null && gap <= Math.max(2, 0.1 * r.targetDistance),
          }
        })
      })
      // Only the ground the feet stand on proves dry footing: a missed ray, a
      // hut or the panorama band in the way proves nothing.
      const ground = ['landscape-backdrop', 'ground-disc', 'place-river-shore']
      check('no panorama silhouette stands in the water',
        feet.length > 0 && feet.every((f) => ground.includes(f.name) && f.near && !(f.water !== null && f.water >= 0.5)), JSON.stringify(feet))
      const subject = await shore.evaluate(({ s }) => {
        const L = window.__placeCanoe().lane
        const along = s + 18
        const out = (L.waterline + L.out) / 2
        return { x: L.nx * out + L.fx * along, y: -0.25, z: L.nz * out + L.fz * along }
      }, view)
      await shoreFrame('1250-shore-water-without-band', {
        local: subject,
        label: 'the Bambara village shore at the reported seed, entered from travel: the river between the near bank and the dugout lane, looking across and downstream — water all the way to the far bank, no yellow band lying on it',
      })
    }
  } finally {
    // Back onto the suite's own world (the seed route pins a bare URL).
    await bootOn(null)
  }
}

// --- No adult stays wedged (work-order 1138) ---------------------------------
// The user photographed two adults pressed into the corner between a dwelling's
// wall and a fence panel, still there frame after frame. The escape ladder that
// answers it is pinned in Vitest over the pure decision and over the production
// blocks themselves; what only the real settlement can settle is that nobody
// stays put in the layout the report was taken in — those pockets are drawn by
// THAT village at THAT seed, and no synthetic collider set stands in for them.
//
// The trace is taken INSIDE the page, one entry per rendered frame: a stepper
// that is freed and wedges again between two readings would otherwise be read as
// a body that never moved, and the crossing of the process boundary is exactly
// what would hide it. The window is several times the escape's own, so a body
// still on its spot at the end has outlasted every rung of the ladder.
if (section('wedged-adults')) {
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  // HIS seed, put back afterwards: the settlement layout is derived from place
  // plus seed, so this is the village he stood in and not merely one of the same
  // people — and every section after this one would otherwise read a world it
  // never asked for.
  const bootSeed = await page.evaluate(() => window.__game.getState().seed)
  await page.evaluate(() => window.__game.setState({ seed: 3321422240 }))
  await page.evaluate(() => window.__game.getState().enterPlace('bambara-village'))
  const live = await page
    .waitForFunction(
      () =>
        window.__game.getState().placeId === 'bambara-village' &&
        !!window.__placeErrands &&
        !!window.__placeWalkers,
      null,
      { timeout: 40000 },
    )
    .then(() => true)
    .catch(() => false)
  check('the reported village publishes both of its adult steppers', live)
  const measure = async () => {
    await page.evaluate(() => window.__game.getState().setJournalOpen(false))
    // The knobs the claim is measured against are the game's own, read from the
    // running build rather than restated here.
    const knob = await page.evaluate(() => ({
      seconds: window.__balance.walkerUnstuckSeconds,
      minDistance: window.__balance.walkerUnstuckMinDistance,
    }))
    const readBodies = async (frames) => {
      // The timer can still fire if the renderer stops delivering animation frames.
      const capMs = 120_000
      const { log, timedOut } = await page.evaluate(
        ({ frames, capMs }) =>
          new Promise((resolve) => {
            const log = []
            const read = () => [
              ...(window.__placeWalkers?.states ?? []).map((s, i) => ({ who: `walker ${i}`, x: s.x, z: s.z })),
              ...(window.__placeErrands?.().villagers ?? []).map((v, i) => ({ who: `errand ${i}`, x: v.x, z: v.z })),
            ]
            let raf
            const finish = (timedOut) => {
              clearTimeout(timer)
              if (timedOut) cancelAnimationFrame(raf)
              resolve({ log, timedOut })
            }
            const timer = setTimeout(() => finish(true), capMs)
            const tick = () => {
              log.push({ t: performance.now(), bodies: read() })
              if (log.length === frames) finish(false)
              else raf = requestAnimationFrame(tick)
            }
            raf = requestAnimationFrame(tick)
          }),
        { frames, capMs },
      )
      check(
        `wedged adults: the trace collects all ${frames} requested frames`,
        !timedOut,
        `${log.length}/${frames} frames${timedOut ? ` at the ${capMs / 1000} s wall-clock cap` : ''}`,
      )
      return { log, timedOut }
    }
    const traceSeconds = (log) => log.length > 0 ? (log.at(-1).t - log[0].t) / 1000 : 0
    // Displacement measured against the FIRST reading of each body, over the
    // whole window — the largest distance it ever reached, so a body that walks
    // out and comes back is not read as one that never left.
    const walkedOf = (log) => {
      const start = new Map((log[0]?.bodies ?? []).map((b) => [b.who, b]))
      const out = new Map()
      for (const sample of log) {
        for (const b of sample.bodies) {
          const from = start.get(b.who)
          if (!from) continue
          const d = Math.hypot(b.x - from.x, b.z - from.z)
          if (d > (out.get(b.who) ?? -1)) out.set(b.who, d)
        }
      }
      return out
    }
    const { log: trace, timedOut } = await readBodies(1200)
    const seconds = traceSeconds(trace)
    check(
      'the trace outlasts the escape window it has to outlast',
      seconds >= knob.seconds * 3,
      `${seconds.toFixed(1)} s against a ${knob.seconds} s window`,
    )
    const counted = trace[0]?.bodies ?? []
    // Non-vacuous: a village that published no stepper would satisfy the next
    // check having measured nothing at all.
    check(
      'the trace reads both steppers of the village',
      counted.some((b) => b.who.startsWith('walker')) && counted.some((b) => b.who.startsWith('errand')),
      `${counted.filter((b) => b.who.startsWith('walker')).length} household walkers, `
        + `${counted.filter((b) => b.who.startsWith('errand')).length} errand villagers`,
    )
    const walked = walkedOf(trace)
    const pinned = [...walked.entries()].filter(([, d]) => d < knob.minDistance)
    check(
      'no adult of the reported village is still on the spot it started from',
      walked.size > 0 && pinned.length === 0,
      pinned.length
        ? pinned.map(([who, d]) => `${who} moved ${d.toFixed(2)} m`).join(', ')
        : walked.size > 0
          ? `${walked.size} adults, the least mobile of them ${Math.min(...walked.values()).toFixed(2)} m`
          : 'no bodies sampled',
    )
    if (timedOut) return false
    // THE REPORTED PICTURE, STAGED WHERE THE REPORT WAS MADE: the village's own
    // tightest slot between two different bodies — a hut wall and a fence run is
    // exactly such a pair — with a household walker set down in it. The search
    // takes the smallest gap in the layout and stands in for the reported corner
    // rather than matching its location. What the pair of frames then shows is
    // that slot with an adult pressed
    // into it and, one window later, the same corner with the adult gone. The
    // subject of both shutters is the SLOT, which stays in the picture whether
    // the body is still in it or not (point 375).
    const wedge = await page.evaluate(() => {
      const cs = window.__placeColliders ?? []
      const sample = (c) =>
        c.kind === 'segment'
          ? Array.from({ length: 9 }, (_, i) => [c.x1 + ((c.x2 - c.x1) * i) / 8, c.z1 + ((c.z2 - c.z1) * i) / 8])
          : [[c.x, c.z]]
      let best = null
      for (let i = 0; i < cs.length; i++)
        for (let j = i + 1; j < cs.length; j++) {
          for (const [ax, az] of sample(cs[i]))
            for (const [bx, bz] of sample(cs[j])) {
              const gap =
                Math.hypot(ax - bx, az - bz) - window.__colliderSize(cs[i]) - window.__colliderSize(cs[j])
              if (gap < 0) continue // colliders that merge into one body are no slot
              if (!best || gap < best.gap) best = { gap, x: (ax + bx) / 2, z: (az + bz) / 2 }
            }
        }
      return best
    })
    check(
      'the reported village has a tightest slot to stage the report in',
      !!wedge,
      wedge ? `gap ${wedge.gap.toFixed(2)} m at ${wedge.x.toFixed(1)},${wedge.z.toFixed(1)}` : 'none',
    )
    if (wedge) {
      // Standing between the slot and the village centre and looking back at it:
      // the open side of a pocket between a hut and a fence run is the side the
      // settlement lies on, so a camera placed there sees the body rather than
      // the wall that pinned it.
      const put = await page.evaluate((at) => {
        const s = window.__placeWalkers?.states?.[0]
        if (!s) return null
        s.x = at.x
        s.z = at.z
        const p = window.__placePlayer
        const len = Math.hypot(at.x, at.z) || 1
        p.x = at.x - (at.x / len) * 6
        p.z = at.z - (at.z / len) * 6
        // Place-camera yaw 0 looks toward -Z, so aim with the +PI complement.
        p.yaw = Math.atan2(at.x - p.x, at.z - p.z) + Math.PI
        p.pitch = -0.1
        return { x: s.x, z: s.z }
      }, wedge)
      check('a household walker can be set down in it', !!put)
      if (put) {
        await nextFrames(2)
        await frame('1138-wedged-adults-before', {
          local: { x: wedge.x, y: 0.9, z: wedge.z },
          label: "an adult set down in the reported village's tightest slot",
        })
        // Long enough for every rung of the ladder to have answered: 600 drawn
        // frames, and the check below asserts they spanned at least the escape
        // window's own seconds.
        const { log: freeing, timedOut } = await readBodies(600)
        const out = freeing.at(-1)?.bodies.find((b) => b.who === 'walker 0')
        const seconds2 = traceSeconds(freeing)
        // The shutter also waits on animation frames.
        if (!timedOut) await frame('1138-wedged-adults-after', {
          local: { x: wedge.x, y: 0.9, z: wedge.z },
          label: 'the same slot after the escape window, with the adult out of it',
        })
        const got = out ? Math.hypot(out.x - put.x, out.z - put.z) : 0
        check(
          'and the adult put into it is out of it again within the escape window',
          got >= knob.minDistance && seconds2 >= knob.seconds,
          `${got.toFixed(2)} m in ${seconds2.toFixed(1)} s, against ${knob.minDistance} m after ${knob.seconds} s`,
        )
        // NOT a clearance check on the freed body: a household walker walks
        // THROUGH its own door and stands inside the dwelling, so "clear of every
        // collider" reds on correct behaviour (measured 16.09.2026, clearance
        // -1.75 m inside a hut). That the placement itself lands on free ground
        // is asserted where it is decided — collision.test.ts over every rung.
        return !timedOut
      }
    }
    return true
  }
  const rendererResponding = !live || await measure()
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.evaluate((seed) => window.__game.setState({ seed }), bootSeed)
  // Later sections also need animation frames. Close with the recorded red.
  if (!rendererResponding) await finishPolishSuite()
}

// THE INHABITANTS TAKE NOTICE OF EACH OTHER (point 360, design.md §19.10). Over a
// sampled interval in a village at least one pair of errand walkers meets: both
// turn to face each other, they part when the window ends, the errands still
// arrive afterwards, and no meeting outlasts its window. The meeting CHANCE is
// staged to 1 for the interval (the game's own knob, read from the running build
// and put back): the claim is what a meeting does, not how often the dice fall.
// The pure rules (partner choice, cooldown, the exactly-once handover) are
// asserted in src/scenes/place/encounters.test.ts.
// encounter-readings:start — pure readings of the encounter log, put into the
// page below and unit-tested in polishVillageEncounters.test.mjs. Both run on
// the LIFE clock (`sim`): the render clock `t` runs on through a frozen shutter.
const encounterReadings = {
  samePair: (x, a, b) => (x.a === a && x.b === b) || (x.a === b && x.b === a),
  // The pair's LATEST meeting and the parting that followed it — never a
  // parting of an earlier meeting of the same pair.
  latestParting(log, a, b) {
    const meet = [...log].reverse().find((x) => x.kind === 'meet' && this.samePair(x, a, b))
    const part = meet && log.find((x) => x.kind === 'part' && x.sim >= meet.sim && this.samePair(x, a, b))
    return meet && part ? { meet, part } : null
  },
  // Every meeting that outlasted `limit` seconds of life: a parted one by its
  // span, an open one by the life time since its start, so a countdown that
  // stalls while life runs on is caught.
  late(e, limit) {
    const late = []
    const meets = e.log.filter((x) => x.kind === 'meet')
    for (const m of meets) {
      const part = e.log.find((x) => x.kind === 'part' && x.sim >= m.sim && this.samePair(x, m.a, m.b))
      if (part && part.sim - m.sim > limit) late.push(`${m.a}/${m.b} ${(part.sim - m.sim).toFixed(2)} s`)
    }
    for (const m of e.meetings) {
      const start = [...meets].reverse().find((x) => this.samePair(x, m.a, m.b))
      if (!start) late.push(`open ${m.a}/${m.b} without a logged start`)
      else if (e.lifeClock - start.sim > limit) late.push(`open ${m.a}/${m.b} for ${(e.lifeClock - start.sim).toFixed(2)} s`)
      else if (m.remaining > m.total || m.remaining <= -0.05) late.push(`open ${m.a}/${m.b} remaining ${m.remaining.toFixed(2)}`)
    }
    return late
  },
}
// encounter-readings:end
if (section('villager-encounters')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await goToPlace('bambara-village')
  const live = await page
    .waitForFunction(() => !!window.__placeWalkers?.encounters, null, { timeout: 40000 })
    .then(() => true)
    .catch(() => false)
  check('the village publishes its walkers\' encounters', live)
  if (live) {
    await page.evaluate((src) => { window.__encounterReadings = new Function('return (' + src + ')')() }, `{ ${Object.entries(encounterReadings).map(([k, f]) => (k === 'samePair' ? `samePair: ${f}` : `${f}`)).join(',\n')} }`)
    const knob = await page.evaluate(() => {
      const e = window.__balance.villageLife.encounters
      const was = e.meetChance
      e.meetChance = 1
      return { was, meetSeconds: e.meetSeconds }
    })
    try {
      // 1. A pair meets. Wait for a meeting already past its turn-to-face phase.
      const met = await waitForMoment(
        () => {
          const e = window.__placeWalkers.encounters()
          const m = e.meetings.find((x) => x.progress >= 0.6)
          return m ? { a: m.a, b: m.b, ea: e.facingError(m.a), eb: e.facingError(m.b), arrivals: e.arrivals } : null
        },
        { frames: 12000, minMs: 180000, wallCapMs: 240000 },
      )
      if (met.wallCapped) unmeasured('villager-encounters: a pair meets', 'the lane could not deliver the frame budget')
      check('over the sampled interval at least one pair of walkers meets', !!met.value, met.value ? `walkers ${met.value.a} and ${met.value.b} after ${met.frames} frames` : `${met.frames} frames, no meeting`)
      if (met.value) {
        const { a, b } = met.value
        check(
          'both yaws turn toward each other',
          met.value.ea !== null && met.value.eb !== null && met.value.ea < 0.35 && met.value.eb < 0.35,
          `heading errors ${met.value.ea?.toFixed(2)} / ${met.value.eb?.toFixed(2)} rad`,
        )
        // The picture: the pair from four metres off its side, life held so
        // the shutter's pipeline wait cannot outlast the meeting.
        await page.evaluate(() => window.__placeFreezeLife?.(true))
        const at = await page.evaluate(({ a, b }) => {
          const s = window.__placeWalkers.states
          const mx = (s[a].x + s[b].x) / 2
          const mz = (s[a].z + s[b].z) / 2
          // Square to the line between them, on the side nearer the village middle.
          let nx = -(s[b].z - s[a].z)
          let nz = s[b].x - s[a].x
          const len = Math.hypot(nx, nz) || 1
          nx /= len
          nz /= len
          if (nx * -mx + nz * -mz < 0) { nx = -nx; nz = -nz }
          const p = window.__placePlayer
          p.x = mx + nx * 4
          p.z = mz + nz * 4
          // Place-camera yaw 0 looks toward -Z, so aim with the +PI complement.
          p.yaw = Math.atan2(mx - p.x, mz - p.z) + Math.PI
          p.pitch = -0.08
          return { x: mx, z: mz }
        }, { a, b })
        await nextFrames(2)
        await frame(shot('360-villager-meeting'), {
          local: { x: at.x, y: 0.9, z: at.z },
          label: 'two errand walkers stopped in a meeting, turned to face each other',
        })
        await page.evaluate(() => window.__placeFreezeLife?.(false))
        // 2. They part, inside the window.
        await page.evaluate((pair) => { window.__encounterPair = pair }, [a, b])
        const parted = await waitForMoment(
          () => {
            const e = window.__placeWalkers.encounters()
            const [a, b] = window.__encounterPair
            // The window runs on the LIFE clock (`sim`), not the render clock
            // `t`: the shutter above froze life while `t` ran on, and a lane
            // under 10 fps caps every step at 0.1 s (PlaceLife.tsx, Walkers).
            const r = window.__encounterReadings.latestParting(e.log, a, b)
            return r ? { span: r.part.sim - r.meet.sim, clock: r.part.t - r.meet.t, arrivals: e.arrivals } : null
          },
          { frames: 1200, minMs: (knob.meetSeconds + 4) * 1000, wallCapMs: 60000 },
        ).catch(() => ({ value: null, frames: 0 }))
        check('the pair parts', !!parted.value, parted.value ? `after ${parted.value.span.toFixed(2)} s of life (${parted.value.clock.toFixed(2)} s render clock, shutter included)` : 'still standing')
        if (parted.value) {
          // Non-vacuous both ways: a life clock that stood still would pass "no longer".
          check('the meeting held its window and no longer', parted.value.span >= knob.meetSeconds - 0.25 && parted.value.span <= knob.meetSeconds + 0.25, `${parted.value.span.toFixed(2)} s against ${knob.meetSeconds} s`)
          // 3. The errands still arrive: each of the pair reaches an errand
          // point or completes its round home after the meeting.
          await page.evaluate(({ a, b, base }) => {
            window.__encounterAfter = { a, b, base, home: { [a]: false, [b]: false } }
          }, { a, b, base: parted.value.arrivals })
          const arrived = await waitForMoment(
            () => {
              const w = window.__placeWalkers
              const after = window.__encounterAfter
              const e = w.encounters()
              for (const k of [after.a, after.b]) if (w.states[k].mode === 'inside') after.home[k] = true
              return [after.a, after.b].every((k) => e.arrivals[k] > after.base[k] || after.home[k]) ? true : null
            },
            { frames: 9000, minMs: 90000, wallCapMs: 150000 },
          )
          check('after the meeting both reach their errand point or home again', !!arrived.value, `${arrived.frames} frames`)
        }
      }
      // 4. Nobody stands past its window: every logged meeting parted within it,
      // and every meeting still open is inside it.
      const audit = await page.evaluate((limit) => {
        const e = window.__placeWalkers.encounters()
        const late = window.__encounterReadings.late(e, limit)
        return { late, meetings: e.log.filter((x) => x.kind === 'meet').length, handovers: e.log.filter((x) => x.kind === 'handover').length }
      }, knob.meetSeconds + 0.25)
      check('no walker is left standing past its meeting window', audit.late.length === 0, `${audit.meetings} meetings, ${audit.handovers} handovers; late: ${audit.late.join(', ') || 'none'}`)
    } finally {
      await page.evaluate((was) => {
        window.__balance.villageLife.encounters.meetChance = was
        window.__placeFreezeLife?.(false)
      }, knob.was)
    }
  }
}

// THE WELL LEFT ONE VILLAGE (point 1092). The communication village fetches its
// water from the river, so its well is gone — prop, collider and jar carrier —
// while every other village keeps its own. A CONTROL VILLAGE is visited first:
// without it "no object named village-well" would be green for a renamed prop
// as much as for a removed one.
//
// The layout's KEEP-CLEAR list is not on `window` (it lives inside
// `buildLayout`), so what this section can see is the collider set and the
// drawn scene; the keep-clear half is asserted in
// `src/scenes/place/lifeSpots.test.ts`.
//
// It stands BEFORE `village-stations` rather than after it because
// `polishVillageStations.test.mjs` runs that section by slicing the source
// between its header and the next section's (`village-loom`): a section in
// between would be swept into the slice and run against the stub.
if (section('bambara-no-well')) {
  const bootSeed = await page.evaluate(() => window.__game.getState().seed)
  const WELL_NAME = 'village-well'
  const enterVillage = async (id) => {
    await page.evaluate(() => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
    })
    await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
    await page.evaluate((placeId) => {
      window.__game.setState({ seed: 1838110026 })
      window.__game.getState().enterPlace(placeId)
      window.__game.getState().setJournalOpen(false)
    }, id)
    await page.waitForFunction(
      (placeId) => window.__game.getState().placeId === placeId && !!window.__placeLayout,
      id, { timeout: 40000 })
    await waitForSceneBuilt(page)
  }
  // The well's spot and its collider radius, as the layout builds them — the
  // colliders carry the raw `VILLAGE_SPOTS` coordinates, unscaled.
  const wellState = () => page.evaluate((name) => {
    const spot = window.__placeSpots.well
    const near = (c) => Math.hypot(c.x - spot[0], c.z - spot[1]) < 1e-6
    return {
      spot: { x: spot[0], z: spot[1] },
      drawn: !!window.__placeScene?.getObjectByName(name),
      colliders: window.__placeLayout.colliders.filter((c) => near(c) && c.r === 0.75).length,
      // The jar carrier's stop, a body length to the -x side of the well.
      carrierColliders: window.__placeLayout.colliders.filter(
        (c) => Math.hypot(c.x - (spot[0] - 1.1), c.z - spot[1]) < 1e-6).length,
    }
  }, WELL_NAME)
  try {
    await enterVillage('hausa-village')
    const control = await wellState()
    check('the control village still draws its well and keeps its collider',
      control.drawn && control.colliders === 1, JSON.stringify(control))

    await enterVillage('bambara-village')
    const staged = await page.evaluate((name) => {
      const spot = window.__placeSpots.well
      const layout = window.__placeLayout
      const near = (c) => Math.hypot(c.x - spot[0], c.z - spot[1]) < 1e-6
      const clear = (x, z) => Math.min(...layout.colliders.map((c) => window.__clearanceTo(c, x, z)))
      // The spot is ORDINARY VILLAGE GROUND now, not a reserved clearing: it
      // left the keep-clear list with the well, so the procedural fabric may
      // grow over it — at this seed a family hut does. Whatever stands there is
      // the SUBJECT of the picture, so the sight line is judged against every
      // OTHER collider; only something in between may spoil the frame.
      const onSpot = layout.colliders.filter((c) => window.__clearanceTo(c, spot[0], spot[1]) < 0.5)
      const between = layout.colliders.filter((c) => !onSpot.includes(c))
      const sight = (x, z) => Math.min(...between.map((c) => window.__clearanceTo(c, x, z)))
      // Stand off the former spot, looking INWARD across it, so the frame shows
      // the ground the well left with the village behind it. The farthest
      // workable stand wins: it shows the quarter, not one wall.
      const outward = Math.atan2(spot[0], spot[1])
      const p = window.__placePlayer
      let stand = null
      for (const range of [9, 7, 5]) {
        for (let k = 0; k < 24 && !stand; k++) {
          const angle = outward + (k % 2 ? -1 : 1) * Math.floor((k + 1) / 2) * (Math.PI / 12)
          const x = spot[0] + Math.sin(angle) * range
          const z = spot[1] + Math.cos(angle) * range
          if (Math.hypot(x, z) > layout.radius - 1) continue
          if (clear(x, z) < 0.35) continue
          let visible = true
          for (let step = 1; step <= 16; step++) {
            const t = step / 16
            if (sight(x + (spot[0] - x) * t, z + (spot[1] - z) * t) < 0.1) visible = false
          }
          if (!visible) continue
          stand = { x, z, range, gap: clear(x, z) }
        }
        if (stand) break
      }
      if (stand) {
        p.x = stand.x
        p.z = stand.z
        p.yaw = Math.atan2(spot[0] - p.x, spot[1] - p.z) + Math.PI
        p.pitch = -0.1
      }
      return {
        spot: { x: spot[0], z: spot[1] },
        drawn: !!window.__placeScene?.getObjectByName(name),
        colliders: layout.colliders.filter((c) => near(c) && c.r === 0.75).length,
        carrierColliders: layout.colliders.filter(
          (c) => Math.hypot(c.x - (spot[0] - 1.1), c.z - spot[1]) < 1e-6).length,
        onSpot: onSpot.length,
        stand,
      }
    }, WELL_NAME)
    check('the communication village draws no well', !staged.drawn, JSON.stringify(staged))
    check('its collider set holds no well and no water-carrier stop',
      staged.colliders === 0 && staged.carrierColliders === 0, JSON.stringify(staged))
    check('the camera stands clear of the village and sees the former well spot',
      !!staged.stand && staged.stand.gap >= 0.35, JSON.stringify(staged.stand))
    if (staged.stand) {
      await nextFrames(3)
      // The settlement floor is the flat y=0 plane its props stand on, so the
      // subject sits a chest's height over the former well spot.
      await frame('1092-bambara-former-well-spot', {
        local: { x: staged.spot.x, y: 0.9, z: staged.spot.z },
        label: 'the bambara village at the spot where the well stood: no well '
          + 'anywhere, and (at this seed) a family hut on the ground the well left free',
      })
    }
  } finally {
    await page.evaluate((seed) => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
      window.__game.setState({ seed })
    }, bootSeed)
  }
}

// A family hut's doorway seen from walking distance: the opening is cut out
// of the wall, so it stays dark through its whole height (no wall wedge).
if (section('hut-doorway')) {
  const bootSeed = await page.evaluate(() => window.__game.getState().seed)
  try {
    await page.evaluate(() => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
    })
    await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
    await page.evaluate(() => {
      window.__game.setState({ seed: 1838110026 })
      window.__game.getState().enterPlace('bambara-village')
      window.__game.getState().setJournalOpen(false)
    })
    await page.waitForFunction(
      () => window.__game.getState().placeId === 'bambara-village' && !!window.__placeLayout,
      null, { timeout: 40000 })
    await waitForSceneBuilt(page)
    const staged = await page.evaluate(() => {
      const layout = window.__placeLayout
      const clear = (x, z, skip) => Math.min(...layout.colliders
        .filter((c) => c !== skip).map((c) => window.__clearanceTo(c, x, z)))
      // Stand 3.5 m out along the door's own axis of the first family hut
      // with a clear stand and a clear sight line to its door.
      for (const d of layout.dwellings) {
        if (d.kind !== 'hut') continue
        const dx = Math.sin(d.rot)
        const dz = Math.cos(d.rot)
        const own = layout.colliders.find((c) => window.__clearanceTo(c, d.x, d.z) < 0)
        const x = d.door[0] + dx * 3.5
        const z = d.door[1] + dz * 3.5
        if (Math.hypot(x, z) > layout.radius - 1 || clear(x, z) < 0.35) continue
        let visible = true
        for (let step = 1; step < 16; step++) {
          const t = step / 16
          if (clear(x + (d.door[0] - x) * t, z + (d.door[1] - z) * t, own) < 0.1) visible = false
        }
        if (!visible) continue
        const p = window.__placePlayer
        p.x = x
        p.z = z
        p.yaw = Math.atan2(d.door[0] - x, d.door[1] - z) + Math.PI
        p.pitch = -0.05
        return { hut: { x: d.x, z: d.z, r: d.r, h: d.h }, door: d.door, stand: { x, z }, gap: clear(x, z) }
      }
      return null
    })
    check('a family hut stands with a clear walking-distance view of its door', !!staged, JSON.stringify(staged))
    if (staged) {
      await nextFrames(3)
      await frame('1167-hut-doorway', {
        local: { x: staged.door[0], y: 1, z: staged.door[1] },
        label: 'a bambara family hut door seen from 3.5 m: the opening dark from '
          + 'threshold to lintel, no wall surface standing in it',
      })
    }
  } finally {
    await page.evaluate((seed) => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
      window.__game.setState({ seed })
    }, bootSeed)
  }
}

// The fixed weaver in the user's "Festklemmend" report, not a moving adult.
// Run on each backend with the ordinary polish launcher; the frame declares
// the live figure as its subject, and frames the trading post with her only
// when it stands close.
if (section('village-stations')) {
  const bootSeed = await page.evaluate(() => window.__game.getState().seed)
  try {
    await page.evaluate(() => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
    })
    await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
    await page.evaluate(() => {
      // Weaving is parked in the shipped game (user 29.09.2026); this section
      // tests the kept station, so it lays the loom the way the switch would.
      const parked = window.__balance?.villageLife?.loom
      if (parked) parked.placed = true
      // The settlement plan is cached per balance version: a live balance edit
      // announces itself, or the last visit's plan (without the loom) returns.
      window.__game.getState().bumpBalance()
      window.__game.setState({ seed: 1838110026 })
      window.__game.getState().enterPlace('bambara-village')
      window.__game.getState().setJournalOpen(false)
    })
    await page.waitForFunction(() =>
      window.__game.getState().placeId === 'bambara-village' &&
      !!window.__placeScene?.getObjectByName('village-weaver-body'), null, { timeout: 40000 })
    await waitForSceneBuilt(page)
    const staged = await page.evaluate(() => {
      const scene = window.__placeScene
      const layout = window.__placeLayout
      const loom = scene.getObjectByName('village-loom')
      const figure = scene.getObjectByName('village-weaver-body')
      const at = (object) => {
        object.updateWorldMatrix(true, false)
        const e = object.matrixWorld.elements
        return { x: e[12], y: e[13], z: e[14] }
      }
      const prop = at(loom)
      const body = at(figure)
      const station = layout.loom
      const buildings = layout.colliders.slice(0, layout.interactives.length + layout.dwellings.length)
      const gap = (point, radius) => Math.min(...buildings.map(c => window.__clearanceTo(c, point.x, point.z) - radius))
      // The warp is a LENGTH, not a point (work-order 1157): a gap measured at
      // its midpoint alone says nothing about the stake ends, so the whole run
      // is sampled at the thread's own half-width.
      let warpGap = Infinity
      for (let k = 0; k <= 16; k++) {
        const t = k / 16
        const x = station.upstream.x + (station.downstream.x - station.upstream.x) * t
        const z = station.upstream.z + (station.downstream.z - station.upstream.z) * t
        warpGap = Math.min(warpGap, gap({ x, z }, 0.2))
      }
      const e = figure.matrixWorld.elements
      const facesLoom = e[8] * (prop.x - body.x) + e[10] * (prop.z - body.z) > 0
      // The point wants the trading post's wall VISIBLY CLEAR BEHIND her, so
      // when the wall is close ONE frame carries both: the stand goes to the SIDE of the pair
      // and the view is aimed between them. Square to the pair the loom falls
      // BESIDE her instead of in front of her, and the open ground between her
      // and the wall is what the picture shows. Reject a stand or sight line
      // inside a building or fence; the reported seed may have one there.
      const p = window.__placePlayer
      const market = layout.interactives.find(it => it.type === 'market')
      // The loom's OWN bodies — the warp run and the weaver beside it — are not
      // what a camera stand has to keep clear of; she is the subject.
      const otherBodies = layout.colliders.filter(c => !(
        (c.kind === 'segment' && c.x1 === station.upstream.x && c.z1 === station.upstream.z) ||
        (c.x === station.weaver.x && c.z === station.weaver.z)
      ))
      const clear = (x, z) => Math.min(...otherBodies.map(c => window.__clearanceTo(c, x, z)))
      const toMarket = Math.atan2(market.pos[0] - body.x, market.pos[1] - body.z)
      const span = Math.hypot(market.pos[0] - body.x, market.pos[1] - body.z)
      // A WALL FAR OFF IS NOT IN THE PICTURE. Since the loom lies on the river's
      // axis (work-order 1157) the reported seed seats her twenty metres from
      // the trading post, and no stand nine metres out holds both inside the
      // lens. The clearance the point asks for is then plain in the open ground
      // itself: the frame is aimed at HER, from the side, and the wall is
      // wherever it is. Close by, both are still framed together.
      const far = span > 12
      const aim = far
        ? { x: body.x, z: body.z }
        : { x: body.x + (market.pos[0] - body.x) * 0.4, z: body.z + (market.pos[1] - body.z) * 0.4 }
      // Close by, the lens stands 1.1 × the span back (4.5 to 9 m) to hold her
      // and the trading post in one frame; far off it stands a fixed 6 m from her.
      const stand = far ? 6 : Math.min(9, Math.max(4.5, span * 1.1))
      let cameraGap = -Infinity
      let framed = null
      for (let k = 0; k < 24; k++) {
        // Square to the pair first, then swing AWAY from the hut in steps:
        // that closes the two together, at the price of the loom drifting in
        // front of her, so the squarest stand that frames both (far off: her) wins.
        const angle = toMarket + (k % 2 ? -1 : 1) * (Math.PI / 2 + Math.floor(k / 2) * Math.PI / 24)
        const x = body.x + Math.sin(angle) * stand
        const z = body.z + Math.cos(angle) * stand
        // INSIDE THE SETTLEMENT, or the game leaves it at the next frame and
        // the shutter finds travel mode: the boundary band never runs inside
        // the layout's radius, so a stand short of that radius is always in.
        if (Math.hypot(x, z) > layout.radius - 0.5) continue
        if (clear(x, z) < 0.35) continue
        let visible = true
        for (let step = 1; step <= 16; step++) {
          const t = step / 16
          if (clear(x + (body.x - x) * t, z + (body.z - z) * t) < 0.1) visible = false
        }
        if (!visible) continue
        const vx = aim.x - x
        const vz = aim.z - z
        const reach = Math.hypot(vx, vz)
        const offAxis = (px, pz) => {
          const ax = px - x
          const az = pz - z
          return Math.abs(Math.atan2((ax * vz - az * vx) / reach, (ax * vx + az * vz) / reach) * 180 / Math.PI)
        }
        // Half of the 50-degree vertical fov (App.tsx) spreads to about 37 degrees
        // across the suite's 1440×900 frame; 26 keeps her, and close by the
        // trading post, clear of the very edge.
        const bodyOff = offAxis(body.x, body.z)
        const marketOff = offAxis(market.pos[0], market.pos[1])
        if (bodyOff > 26 || (!far && marketOff > 26)) continue
        p.x = x
        p.z = z
        p.yaw = Math.atan2(aim.x - p.x, aim.z - p.z) + Math.PI
        p.pitch = -0.1
        cameraGap = clear(x, z)
        // The stand's own place in the settlement, printed with the verdict: a
        // stand outside the boundary band would leave the place at the next
        // frame, and that reads as "travel mode" at the shutter.
        framed = {
          bodyOff: +bodyOff.toFixed(1), marketOff: +marketOff.toFixed(1),
          stand: { x: +x.toFixed(2), z: +z.toFixed(2), out: +Math.hypot(x, z).toFixed(2), radius: layout.radius },
        }
        break
      }
      return { body, propGap: warpGap, bodyGap: gap(body, 0.3), cameraGap, facesLoom, framed }
    })
    check('the reported weaver and her whole warp have a walker-wide gap to the village buildings',
      staged.propGap >= 0.6 && staged.bodyGap >= 0.6, JSON.stringify(staged))
    check('the weaver faces her loom', staged.facesLoom)
    check('the weaver photograph stands on open ground', staged.cameraGap >= 0.35, `${staged.cameraGap.toFixed(2)} m`)
    check('one frame carries the weaver and the trading-post wall together',
      !!staged.framed, JSON.stringify(staged.framed))
    await nextFrames(3)
    if (staged.cameraGap >= 0.35) await frame('1143-village-weaver-clear-of-market', {
      local: { x: staged.body.x, y: staged.body.y + 0.9, z: staged.body.z },
      label: 'the reported-seed weaver at her loom seen from the side, on open ground clear of the trading-post wall',
    })
  } finally {
    await page.evaluate((seed) => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
      window.__game.setState({ seed })
      const parked = window.__balance?.villageLife?.loom
      if (parked) parked.placed = false
    }, bootSeed)
  }
}

// THE WEAVER WORKS, AND HER LOOM TEACHES THE RIVER'S TWO DIRECTIONS (work-order
// 1157), from the standpoint of the report that opened it: Bambara Village at
// seed 394349866, where the user photographed a figure with both arms hanging.
//
// Four frames, answering three questions.
//  - THE MOTION. Two frames (working-a/-b) half a pass of the weaver's own clock
//    apart, from ONE close camera stand, must DIFFER where her arms and the
//    shuttle are. A scene-graph reading alone would not
//    settle it: the defect reported was a picture, so the evidence is pixels.
//  - THE TEACHING. One frame carrying the helper part-way along the warp, the
//    weaver's own reading over her head, and the river in the same picture — the
//    three things that make the axis claim checkable by the player; taken from
//    a separate wide stand (named-tending).
//  - THE PLAZA. The station read from the plaza a player crosses (point 1183).
if (section('village-loom')) {
  /** The loom station's projected height from the plaza stand, in pixels of a
   *  900-high viewport (work-order 1191). Measured 23.09.2026: 94.9 px from
   *  16.4 m on the shipped Bambara plan; the 27.7 m seat it replaced scales to
   *  ~56 px. Calibratable. */
  const LOOM_PLAZA_MIN_PX = 70
  const bootSeed = await page.evaluate(() => window.__game.getState().seed)
  try {
    await page.evaluate(() => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
    })
    await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
    await page.evaluate(() => {
      // Weaving is parked in the shipped game (user 29.09.2026); this section
      // tests the kept station, so it lays the loom the way the switch would.
      const parked = window.__balance?.villageLife?.loom
      if (parked) parked.placed = true
      window.__game.setState({ seed: 394349866 })
      window.__game.getState().enterPlace('bambara-village')
      window.__game.getState().setJournalOpen(false)
    })
    await page.waitForFunction(() =>
      window.__game.getState().placeId === 'bambara-village' &&
      !!window.__placeScene?.getObjectByName('village-loom-shuttle'), null, { timeout: 40000 })
    await waitForSceneBuilt(page)

    // THE STANDS: on the inland side of the warp, looking out toward the water.
    // A close stand serves the motion (below); the teaching frame takes a
    // separate wide stand later, because one stand for both failed the eye.
    const stand = await page.evaluate(() => {
      const layout = window.__placeLayout
      const station = layout.loom
      const solids = layout.colliders.filter(c => !(
        (c.kind === 'segment' && c.x1 === station.upstream.x && c.z1 === station.upstream.z) ||
        (c.x === station.weaver.x && c.z === station.weaver.z)
      ))
      const clear = (x, z) => Math.min(...solids.map(c => window.__clearanceTo(c, x, z)))
      const p = window.__placePlayer
      // One framing: `back` metres out on HER side of the warp, `side` metres
      // along it, aimed at `target`. The first distance that stands on open
      // ground with an open sight line wins.
      const place = (backs, side, target, pitch) => {
        for (const back of backs) {
          const x = station.seat.x - station.ax * back + station.fx * side
          const z = station.seat.z - station.az * back + station.fz * side
          if (clear(x, z) < 0.4) continue
          let open = true
          for (let k = 1; k <= 16; k++) {
            const t = k / 16
            if (clear(x + (target.x - x) * t, z + (target.z - z) * t) < 0.15) open = false
          }
          if (!open) continue
          p.x = x
          p.z = z
          p.yaw = Math.atan2(target.x - x, target.z - z) + Math.PI
          p.pitch = pitch
          return { back, side, x, z }
        }
        return null
      }
      window.__loomPlace = place
      window.__loomStation = station
      // THE MOTION IS HERS, so its stand is CLOSE and on her own side. One wide
      // stand for both was tried first and failed the eye rather than the
      // check: the helper stands across the warp from her, so any near-square
      // view puts a whole standing body behind a kneeling one and the frame
      // reads as one blob.
      // Aimed DOWN at her: she kneels at a warp laid low, so a level lens at
      // standing eye height puts her at the bottom edge and the helper behind
      // her fills the frame. The pitch is the angle from the eye to her body,
      // and the offset along the warp swings him out from behind her.
      const close = place([3, 3.5, 2.6, 4], 1.3, station.weaver, -0.42)
      return close && {
        close,
        weaver: station.weaver,
        onRiverAxis: station.onRiverAxis,
      }
    })
    check('a close stand on her own side of the warp sees the weaver over open ground', !!stand,
      JSON.stringify(stand))

    if (stand) {
      check('the Bambara loom lies on the river’s axis, so the two words can be taught here',
        stand.onRiverAxis)
      await nextFrames(3)
      // The crop the motion is measured in: the weaver and the warp in front of
      // her, without the sky or the far bank, so a drifting cloud cannot pass
      // for a working hand.
      const view = page.viewportSize()
      const clip = {
        left: Math.round(view.width * 0.3),
        top: Math.round(view.height * 0.42),
        width: Math.round(view.width * 0.4),
        height: Math.round(view.height * 0.32),
      }
      const readCrop = async (buffer) => {
        const { data, info } = await sharp(buffer).extract(clip).raw().toBuffer({ resolveWithObject: true })
        return { data, info }
      }
      const first = await frame('1157-village-loom-working-a', {
        local: { x: stand.weaver.x, y: 0.8, z: stand.weaver.z },
        label: 'the weaver at her long warp, first of two frames half a pass apart that must differ at her arms and shuttle',
      })
      // The shuttle AND both her hands, in world space: the pixel difference
      // below says that something in the crop changed, and a growing cloth or
      // a thrown shuttle would change it over arms that never moved — which is
      // the reported defect (cross-vendor review, pass 4).
      const shuttleAndHands = () => {
        const m = window.__placeScene.getObjectByName('village-loom-shuttle')
        m.updateWorldMatrix(true, false)
        const e = m.matrixWorld.elements
        const hands = {}
        window.__placeScene.getObjectByName('village-weaver-body').traverse((o) => {
          if (o.name !== 'hand-left' && o.name !== 'hand-right') return
          o.updateWorldMatrix(true, false)
          const h = o.matrixWorld.elements
          hands[o.name] = { x: h[12], y: h[13], z: h[14] }
        })
        return { x: e[12], y: e[13], z: e[14], hands }
      }
      const shuttleA = await page.evaluate((body) => {
        window.__loomPassAt = window.__placeScene.getObjectByName('village-loom').userData.loom.pass
        return new Function('return (' + body + ')()')()
      }, shuttleAndHands.toString())
      // HALF A PASS OF HER OWN CLOCK, not a second of the wall clock: the
      // shuttle is then at the other side of the warp and both arms have
      // swapped their work, which is the largest difference the cycle offers.
      // A fixed pause would be the same picture on a fast machine and three
      // passes later on a slow one.
      // A cycle that never advances is the REPORTED DEFECT, so it reads as a
      // red check here rather than as a harness timeout thrown from the wait.
      const advanced = await page.waitForFunction(() => {
        const now = window.__placeScene?.getObjectByName('village-loom')?.userData?.loom?.pass
        if (typeof now !== 'number') return false
        const since = (now - window.__loomPassAt + 1) % 1
        return since >= 0.45
      }, null, { timeout: 30000 }).then(() => true).catch(() => false)
      check('her cycle advances by itself, half a pass of her own clock', advanced)
      await nextFrames(2)
      const shuttleB = await page.evaluate((body) => new Function('return (' + body + ')()')(), shuttleAndHands.toString())
      const second = await frame('1157-village-loom-working-b', {
        local: { x: stand.weaver.x, y: 0.8, z: stand.weaver.z },
        label: 'the same weaver half a pass later, her arms and the shuttle at the other side of the warp',
      })
      // A refused frame is its own red and leaves nothing to compare (point 1145).
      if (first && second) {
        const a = await readCrop(first)
        const b = await readCrop(second)
        let moved = 0
        for (let i = 0; i < a.data.length; i += a.info.channels) {
          if (Math.abs(a.data[i] - b.data[i]) > 8) moved++
        }
        const share = moved / (a.info.width * a.info.height)
        // The reported defect was a figure that did not move at all, so the bar is
        // the difference between "nothing changed" and "a body worked" — not a
        // tuned pixel count. Anything from a hand crossing the warp clears it.
        check('two frames half a pass apart differ where the weaver works', share > 0.002,
          `${(share * 100).toFixed(2)} % of the crop changed`)
      }
      check('the shuttle is at another place on the warp half a pass later',
        Math.hypot(shuttleA.x - shuttleB.x, shuttleA.z - shuttleB.z) + Math.abs(shuttleA.y - shuttleB.y) > 0.01,
        JSON.stringify({ shuttleA, shuttleB }))
      const handMoved = (name) => {
        const p = shuttleA.hands?.[name]
        const q = shuttleB.hands?.[name]
        return !!p && !!q && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 0.02
      }
      check('BOTH her hands are elsewhere half a pass later — the arms work, not only the tool',
        handMoved('hand-left') && handMoved('hand-right'),
        JSON.stringify({ a: shuttleA.hands, b: shuttleB.hands }))

      // THE TEACHING PICTURE. The stand steps back FIRST: the teaching is the
      // station's — her, the warp, the helper wherever the word sends him, and
      // the river behind them — and it is taken while he is still on his way,
      // so as little as possible runs between the wait and the shutter (two
      // readings and their checks do), and the state is read again after it.
      const wide = await page.evaluate(() =>
        window.__loomPlace([7.5, 8.5, 6.5, 9.5], 2.4, window.__loomStation.seat, -0.05))
      check('a wide stand carries the whole station with the water behind it', !!wide,
        JSON.stringify(wide))
      const tendStand = await page.evaluate(() => {
        const s = window.__placeLayout.loom
        return Math.hypot(s.tend.downstream.x - s.seat.x, s.tend.downstream.z - s.seat.z)
      })
      // PART-WAY, AND WALKING OUT (cross-vendor review, two rounds): a helper
      // parked at his stand, standing beyond it, or on his way BACK is not a
      // body carrying the word she said. He faces the way he walks (0 toward
      // downstream, π toward upstream) and turns to the warp when he stands
      // (±π/2), so outward is the facing that matches the side he is on — and
      // her reading must still stand, because it is the word his walk means.
      // The word falls a few times a minute, so the wait is generous.
      const helperState = (limit) => {
        const helper = window.__placeScene?.getObjectByName('village-loom-helper')
        if (!helper) return null
        const along = helper.position.z
        const yaw = helper.rotation.y
        const outward = along > 0 ? Math.abs(yaw) < 0.1 : Math.abs(Math.abs(yaw) - Math.PI) < 0.1
        const reading = (window.__speech?.labels() ?? []).some(l => l.speakerId === 'village-weaver')
        return { along, partWay: Math.abs(along) > 0.4 && Math.abs(along) < limit, outward, reading }
      }
      // His walk out lasts barely a second at the errand pace, shorter than a
      // shutter (point 1375: he arrived and turned between the two reads), so
      // the life freeze is set IN the predicate, the same frame the state
      // holds, and lifted only after the bracket read below.
      try {
        const called = await page.waitForFunction(({ src, limit }) => {
          const s = new Function('limit', 'return (' + src + ')(limit)')(limit)
          const held = !!s && s.partWay && s.outward && s.reading
          if (held) window.__placeFreezeLife?.(true)
          return held
        }, { src: helperState.toString(), limit: tendStand - 0.4 }, { timeout: 60000 }).then(() => true).catch(() => false)
        check('the weaver’s call sends her helper part-way along the warp, and he is walking it OUT under her reading', called)
        if (called) {
          const view = page.viewportSize()
          const teaching = await page.evaluate(({ width, height, limit, src }) => {
            const layout = window.__placeLayout
            const station = layout.loom
            const state = new Function('limit', 'return (' + src + ')(limit)')(limit)
            const along = state.along
            const screen = window.__speech?.anchorScreen('village-weaver') ?? null
            // Nine points ON THE WATER: three depths beyond the waterline (below)
            // straight out from her seat, each also a stride either way along
            // the warp. Each is projected through the live camera; the frame is
            // then read at the ones inside it.
            const cam = window.__placeCamera
            const V = Object.getPrototypeOf(cam.position).constructor
            // AT THREE DEPTHS, NOT ONE (work-order 1191): from a seat ~29 m back
            // the point 3 m past the modelled waterline projected onto the drawn
            // beach a few pixels under the water band, with the river plainly in
            // the frame. 8 and 15 m out lie on the water from any seat the
            // placement allows; one blue point still answers the question.
            const toLine = layout.bank
              ? layout.bank.distance - (station.seat.x * layout.bank.nx + station.seat.z * layout.bank.nz)
              : 0
            const water = layout.bank
              ? [3, 8, 15].flatMap((beyond) => [-2.5, 0, 2.5].map((d) => {
                  const out = toLine + beyond
                  const x = station.seat.x + layout.bank.nx * out + station.fx * d
                  const z = station.seat.z + layout.bank.nz * out + station.fz * d
                  const v = new V(x, 0, z).project(cam)
                  const inFrame = v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98
                  return { px: Math.round(((v.x + 1) / 2) * width), py: Math.round(((1 - v.y) / 2) * height), inFrame }
                }))
              : []
            return {
              ...state,
              toward: along > 0 ? 'DOWNSTREAM' : 'UPSTREAM',
              screen,
              labelOnScreen: !!screen && screen.x >= 0 && screen.x <= width && screen.y >= 0 && screen.y <= height,
              water,
            }
          }, { width: view.width, height: view.height, limit: tendStand, src: helperState.toString() })
          check('her reading stands over her own head while he walks — and ON the screen',
            teaching.reading && teaching.labelOnScreen, JSON.stringify(teaching))
          check('he is part-way along the warp and still walking out before the picture is taken',
            teaching.partWay && teaching.outward, JSON.stringify({ along: teaching.along, outward: teaching.outward }))
          // The frame declares the HELPER as its subject: he is what the word
          // means, and a picture that lost him would prove nothing.
          const helperWorld = await page.evaluate(() => {
            const helper = window.__placeScene.getObjectByName('village-loom-helper')
            helper.updateWorldMatrix(true, false)
            const e = helper.matrixWorld.elements
            return { x: e[12], y: e[13], z: e[14] }
          })
          const third = await frame('1157-village-loom-named-tending', {
            local: { x: helperWorld.x, y: helperWorld.y + 0.6, z: helperWorld.z },
            label: `the helper ${teaching.toward.toLowerCase()} along the warp after the weaver named it, her reading over her head and the river beyond`,
          })
          // THE SHUTTER IS BRACKETED: the same state read again AFTER the frame.
          // His walk out is monotone and her reading only ever ends, so a state
          // that held before the shutter and still holds after it held at the
          // shutter too — a helper who arrived, or a reading that faded, while
          // the photograph was being taken is caught here.
          const after = await page.evaluate(({ src, limit }) => new Function('limit', 'return (' + src + ')(limit)')(limit),
            { src: helperState.toString(), limit: tendStand })
          check('he was still walking out under her reading when the shutter closed',
            !!after && after.partWay && after.outward && after.reading, JSON.stringify(after))
          // THE WATER IS IN THE PICTURE (item 10): read off the captured frame at
          // the projected water points, not assumed from the stand. Water is the
          // one blue-dominant ground in this village; sand, cloth and a body in
          // the way are not.
          // A refused frame is its own red and leaves nothing to read (point 1145).
          if (third) {
            const { data, info } = await sharp(third).raw().toBuffer({ resolveWithObject: true })
            const blueAt = (px, py) => {
              if (px < 0 || py < 0 || px >= info.width || py >= info.height) return false
              const i = (py * info.width + px) * info.channels
              const r = data[i], g = data[i + 1], b = data[i + 2]
              return b > r + 15 && b >= g - 10
            }
            const waterSeen = teaching.water.filter(w => w.inFrame && blueAt(w.px, w.py))
            check('the river is in the captured frame, read at the projected water points',
              waterSeen.length > 0, JSON.stringify(teaching.water))
          }
        }
      } finally {
        // Lifted on every path, so no later block inherits a frozen village.
        await page.evaluate(() => window.__placeFreezeLife?.(false))
      }

      // FROM THE PLAZA (point 1183): the user's criterion is that the station
      // reads from across the village, not at the loom. Wait until one end has
      // been tended, so the picture carries the mark the word caused and the
      // stack of finished strips beside her.
      const tended = await page.waitForFunction(() => {
        const b = window.__placeScene?.getObjectByName('village-loom')?.userData?.loom?.bundles
        return !!b && b.UPSTREAM !== b.DOWNSTREAM
      }, null, { timeout: 90000 }).then(() => true).catch(() => false)
      check('once the helper has tended an end, the two warp ends differ', tended)
      const plaza = await page.evaluate(() => {
        const layout = window.__placeLayout
        const station = layout.loom
        const solids = layout.colliders.filter(c => !(
          (c.kind === 'segment' && c.x1 === station.upstream.x && c.z1 === station.upstream.z) ||
          (c.x === station.weaver.x && c.z === station.weaver.z)
        ))
        const clear = (x, z) => Math.min(...solids.map(c => window.__clearanceTo(c, x, z)))
        const target = station.weaver
        // The plaza is the village's open middle; search a disc round it for
        // the NEAREST stand whose sight line to her keeps a metre clear of
        // every hut (work-order 1190: the widest line stood ~25 m off and the
        // station arrived as two small figures).
        let best = null
        for (const r of [0, 1.5, 3, 4.5, 6]) {
          for (let k = 0; k < (r ? 16 : 1); k++) {
            const x = Math.cos(k / 16 * Math.PI * 2) * r
            const z = 3 + Math.sin(k / 16 * Math.PI * 2) * r
            const dist = Math.hypot(target.x - x, target.z - z)
            if (dist < 8 || clear(x, z) < 0.4) continue
            let width = Infinity
            // The last 2 m are the station's own ground, not the sight line.
            for (let s = 1; s <= 32; s++) {
              const t = s / 32
              if (dist * (1 - t) < 2) break
              width = Math.min(width, clear(x + (target.x - x) * t, z + (target.z - z) * t))
            }
            // A METRE EITHER SIDE, NOT A CRACK (work-order 1190). At 0.15 m the
            // widest "open" line ran between two dwellings and what arrived in
            // the frame was two small figures; the layout now seats the loom to
            // this same width, so the frame asks what the plan promises.
            if (width < 1) continue
            if (!best || dist < best.dist) best = { x, z, dist, width }
          }
        }
        if (!best) return null
        const p = window.__placePlayer
        p.x = best.x
        p.z = best.z
        p.yaw = Math.atan2(target.x - best.x, target.z - best.z) + Math.PI
        p.pitch = -0.04
        return best
      })
      check('a stand on the plaza sees the loom over open ground from at least 8 m', !!plaza,
        JSON.stringify(plaza))
      if (plaza) {
        await nextFrames(3)
        const seen = await page.evaluate(() => {
          const loom = window.__placeScene.getObjectByName('village-loom')
          const stack = window.__placeScene.getObjectByName('village-loom-finished-cloth')
          return {
            stacked: loom.userData.loom.stacked,
            visibleStrips: stack.children.filter(c => c.visible).length,
            bundles: loom.userData.loom.bundles,
          }
        })
        check('the finished strips lie stacked beside the loom', seen.visibleStrips > 0 && seen.visibleStrips === seen.stacked,
          JSON.stringify(seen))
        // READ, NOT MERELY IN LINE (work-order 1191): the station's drawn body
        // is projected through the live camera and its height on the screen is
        // held to a stated minimum. At 27.7 m it arrived as a cone and a stick;
        // a distance says nothing about the lens, so the pixels are asked.
        const projected = await page.evaluate(() => {
          const loom = window.__placeScene.getObjectByName('village-loom')
          const cam = window.__placeCamera
          const V = Object.getPrototypeOf(cam.position).constructor
          loom.updateWorldMatrix(true, true)
          let top = Infinity
          let bottom = -Infinity
          loom.traverse((o) => {
            if (!o.isMesh || !o.visible || !o.geometry) return
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
            const b = o.geometry.boundingBox
            for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
              const v = new V(x, y, z).applyMatrix4(o.matrixWorld).project(cam)
              if (v.z >= 1) continue
              const py = ((1 - v.y) / 2) * window.innerHeight
              top = Math.min(top, py)
              bottom = Math.max(bottom, py)
            }
          })
          return { px: Number.isFinite(top) ? bottom - top : 0, viewport: window.innerHeight }
        })
        check(`from the plaza the station stands at least ${LOOM_PLAZA_MIN_PX} px tall on the screen`,
          projected.px >= LOOM_PLAZA_MIN_PX, JSON.stringify({ ...projected, dist: plaza.dist }))
        await frame('1183-village-loom-from-plaza', {
          local: { x: stand.weaver.x, y: 0.6, z: stand.weaver.z },
          label: `the loom station seen from the plaza, ${plaza.dist.toFixed(1)} m away through a ${plaza.width.toFixed(2)} m clear sight line: weaver, helper, the tended end's yarn and the cloth stack`,
        })
      }
    }
  } finally {
    await page.evaluate((seed) => {
      const g = window.__game.getState()
      if (g.placeId) g.leavePlace()
      window.__game.setState({ seed })
      const parked = window.__balance?.villageLife?.loom
      if (parked) parked.placed = false
    }, bootSeed)
  }
}

if (section('adult-errands')) {
  // Village life held still between a line read and its exposure (point 1108).
  // A pre-change baseline build lacks the hook: the call is then a no-op and
  // the fill shot's drift check reports the unfrozen exposure.
  const freezeLife = (on) => page.evaluate((v) => window.__placeFreezeLife?.(v), on)
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  // The sample window's calibration is set BEFORE the settlement mounts: the
  // group size is read once per visit. A village of four once spent the whole
  // window on the water errand; ten adults and the section's own casting of the
  // errands it needs (work-order 1136) replaced that wait.
  // Every one of these is a balance value the debug menu edits.
  await page.evaluate(() => {
    const e = window.__balance.villageLife.adultErrands
    e.intervalSeconds = 0.8
    e.dwellSeconds = 1
    e.digSeconds = 3
    // the shipped pace, for the moving capture and the gait census (point 1404)
    window.__errandShippedPace = e.pace
    e.pace = 6
    // Keep the measured ten-adult standalone setup. How many errands this
    // window then sees is no longer left to luck: it casts them itself and
    // counts them (work-order 1136).
    e.villagerCount = 10
  })
  await page.evaluate(() => window.__game.getState().enterPlace('bambara-village'))
  const live = await page
    .waitForFunction(
      () => window.__game.getState().placeId === 'bambara-village' && !!window.__placeErrands,
      null,
      { timeout: 40000 },
    )
    .then(() => true)
    .catch(() => false)
  check('the village adults publish their live errands', live)
  // Read inside the settlement, used again after leaving it (the cross-view
  // check at the end of this block).
  let river = null
  if (live) {
    await page.evaluate(() => window.__game.getState().setJournalOpen(false))
    const geography = await page.evaluate(() => window.__placeErrands().geography)
    check(
      'the village draws the ground work the adults teach DIG at',
      (geography.digSites ?? []).length >= 2,
      `${(geography.digSites ?? []).length} dig sites`,
    )
    check(
      'and the water path the adults teach RIVER along (work-order 688)',
      !!geography.waterHead && !!geography.waterFoot,
      JSON.stringify({ head: geography.waterHead, foot: geography.waterFoot }),
    )
    // A NEW HEADING IS TURNED TO, NEVER SNAPPED (point 1404): over five seconds
    // of errands, words and digging, no adult's body swings further in one
    // drawn frame than its fastest turn (walking or on the spot) allows for
    // that frame's own dt. Measured INSIDE the game frame (`turnWorst`): a
    // requestAnimationFrame sampler beside it can see two game frames in one
    // of its own after a hitch and read a bounded turn as a snap.
    // Measured before the fix: 1.2-2.9 rad in one frame.
    await page.evaluate(() => window.__placeErrands().resetTurnWorst())
    // 300 drawn frames (about five seconds at 60 fps), counted, not timed
    await page.evaluate(() => new Promise((done) => {
      let n = 0
      const tick = () => (++n >= 300 ? done() : requestAnimationFrame(tick))
      requestAnimationFrame(tick)
    }))
    const swings = await page.evaluate(() => ({ worst: window.__placeErrands().turnWorst }))
    check(
      'no village adult swings round to a new heading in one frame — it turns (point 1404)',
      swings.worst.over <= 1e-6,
      JSON.stringify(swings),
    )
    // The capture and the census below run at the SHIPPED errand pace: at this
    // window's calibrated 6 m/s every errand adult is rightly drawn in a sprint,
    // and that sprint was the mid-air flight of the first capture (frame-jump
    // telemetry, 23.10.2026: worst jump exactly 6.0 m/s, no shove, no escape).
    await page.evaluate(() => { window.__balance.villageLife.adultErrands.pace = window.__errandShippedPace })
    // THE MOVING CAPTURE the point is judged by (point 1404): one walking adult
    // whose heading is far off its next way, four frames about 0.3 s apart, the
    // camera FOLLOWING that one body (4 m off its first flank, re-placed per
    // frame) so the turner is the figure in the middle of every frame — its yaw,
    // way heading and drawn gait ride in each frame's label.
    const turner = await page
      .waitForFunction(() => {
        const vs = window.__placeErrands().villagers
        const i = vs.findIndex((v) => v.work && !v.work.arrived && Math.abs(Math.atan2(Math.sin(Math.atan2(v.work.x - v.x, v.work.z - v.z) - v.yaw), Math.cos(Math.atan2(v.work.x - v.x, v.work.z - v.z) - v.yaw))) > 0.8)
        return i >= 0 ? { i } : false
      }, null, { timeout: 60000, polling: 50 })
      .then((h) => h.jsonValue())
      .then((r) => r.i)
      .catch(() => null)
    check('an errand adult is caught facing away from its next way, to film its turn (point 1404)', turner !== null)
    if (turner !== null) {
      const side0 = await page.evaluate((i) => window.__placeErrands().villagers[i].yaw + Math.PI / 2, turner)
      const follow = ({ i, side }) => {
        const v = window.__placeErrands().villagers[i]
        const p = window.__placePlayer
        p.x = v.x + Math.sin(side) * 4
        p.z = v.z + Math.cos(side) * 4
        p.yaw = side
        p.pitch = -0.15
      }
      // Frame 1 once showed only water (23.10.2026, both backends): the first
      // view of this spot stalls the shutter while the turner walks on out of
      // it. Village life is held still from the camera placement to the
      // exposure, as for the fill shot (point 1108).
      await page.evaluate(follow, { i: turner, side: side0 })
      await nextFrames(8)
      for (const k of [1, 2, 3, 4]) {
        await page.evaluate(follow, { i: turner, side: side0 })
        await nextFrames(2)
        await freezeLife(true)
        await page.evaluate(follow, { i: turner, side: side0 })
        const at = await page.evaluate((i) => {
          const v = window.__placeErrands().villagers[i]
          const way = v.work ? Math.atan2(v.work.x - v.x, v.work.z - v.z) : null
          return { x: v.x, z: v.z, yaw: v.yaw, way, gait: v.drawn.gait, speed: v.drawn.speed }
        }, turner)
        const deg = (a) => (a === null ? 'n/a' : Math.round((a * 180) / Math.PI))
        const g = at.gait ? `walk ${at.gait.walk.toFixed(2)} jog ${at.gait.jog.toFixed(2)} sprint ${at.gait.sprint.toFixed(2)}` : 'no gait'
        const label = `moving capture ${k}/4: errand adult #${turner} (frame centre, camera following 4 m off its first flank) turning toward its next way — yaw ${deg(at.yaw)} deg, way ${deg(at.way)} deg, ${g}`
        console.log(label)
        try {
          await frame(`1404-errand-turn-${k}${VERIFY_GL === 'webgl' ? '-webgl2' : ''}`, {
            local: { x: at.x, y: 0.9, z: at.z },
            label,
          })
        } finally {
          await freezeLife(false)
        }
        if (k === 4) break
        // the next frame once the turner has walked on about 0.35 m (≈0.3 s);
        // a turner standing still makes four frames of one instant, not a moving capture
        const walked = await page
          .waitForFunction(({ i, x, z }) => {
            const v = window.__placeErrands().villagers[i]
            return Math.hypot(v.x - x, v.z - z) > 0.35
          }, { i: turner, x: at.x, z: at.z }, { timeout: 5000, polling: 'raf' })
          .then(() => true)
          .catch(() => false)
        check(`the filmed errand adult walks on between moving-capture frames ${k} and ${k + 1} (point 1404)`, walked)
        if (!walked) break
      }
    }
    // THE SET-OFF CAPTURE (point 1582): an errand adult dwelling at its stop,
    // filmed as it sets off — four frames about 0.12 s apart through the
    // ~0.5 s start, the camera 4 m off its flank at the stop. The feet must
    // stay on the stand until the walk clip lifts them, no leg snapped straight.
    const starter = await page
      .waitForFunction(() => {
        const vs = window.__placeErrands().villagers
        const i = vs.findIndex((v) => v.work && v.work.arrived && !v.digging && v.drawn.speed !== null && v.drawn.speed < 0.05 && (v.work.dwellRemaining ?? 9) < 0.4)
        return i >= 0 ? { i } : false
      }, null, { timeout: 60000, polling: 'raf' })
      .then((h) => h.jsonValue())
      .then((r) => r.i)
      .catch(() => null)
    check('an errand adult is caught about to set off from its stop, to film its start (point 1582)', starter !== null)
    if (starter !== null) {
      const side = await page.evaluate((i) => window.__placeErrands().villagers[i].yaw + Math.PI / 2, starter)
      const anchor = await page.evaluate((i) => { const v = window.__placeErrands().villagers[i]; return { x: v.x, z: v.z } }, starter)
      // the camera stays put at the stop: the start walks out of its centre
      const place = ({ a, s }) => {
        const p = window.__placePlayer
        p.x = a.x + Math.sin(s) * 4
        p.z = a.z + Math.cos(s) * 4
        p.yaw = s
        p.pitch = -0.15
      }
      await page.evaluate(place, { a: anchor, s: side })
      const setOff = await page
        .waitForFunction((i) => (window.__placeErrands().villagers[i].drawn.speed ?? 0) > 0.03, starter, { timeout: 5000, polling: 'raf' })
        .then(() => true)
        .catch(() => false)
      check('the filmed errand adult sets off from its stop (point 1582)', setOff)
      const legs = []
      for (const k of setOff ? [1, 2, 3, 4] : []) {
        await freezeLife(true)
        await page.evaluate(place, { a: anchor, s: side })
        const at = await page.evaluate((i) => {
          const v = window.__placeErrands().villagers[i]
          const r = window.__placeRiver ? window.__placeRiver() : null
          const out = r ? v.x * r.normal.x + v.z * r.normal.z : null
          const along = r ? v.x * r.downstream.x + v.z * r.downstream.z : null
          return { x: v.x, z: v.z, gait: v.drawn.gait, speed: v.drawn.speed, feetY: v.drawn.feetY, groundY: v.drawn.groundY, out, along, waterline: r ? r.distance : null, walkEdge: r ? r.walkEdge : null, wadeRing: v.drawn.wadeRing }
        }, starter)
        const g = at.gait ? `walk ${at.gait.walk.toFixed(2)}` : 'no gait'
        const y = (n) => (n == null ? '?' : n.toFixed(2))
        const label = `set-off capture ${k}/4: errand adult #${starter} (frame centre, camera 4 m off its flank at its stop) setting off — speed ${(at.speed ?? 0).toFixed(2)} m/s, ${g}, ${Math.hypot(at.x - anchor.x, at.z - anchor.z).toFixed(2)} m from the stop, at (${at.x.toFixed(2)}, ${at.z.toFixed(2)}), feet y ${y(at.feetY)}, ground y ${y(at.groundY)}, ${y(at.out)} m out / ${y(at.along)} m along the bank (waterline ${y(at.waterline)}, plate edge ${y(at.walkEdge)})`
        console.log(label)
        legs.push(at)
        // Point 1590: no villager stands ON the water. Feet above the -0.25 m
        // plane need land under them; feet below it need 5 cm of water over them
        // and the wade ring showing the waterline at the legs.
        const surface = -0.25
        const onLand = at.groundY != null && at.groundY >= surface - 0.01
        const covered = at.feetY != null && at.feetY <= surface - 0.05 && at.wadeRing === true
        check(`the setting-off errand adult stands on land or wades with the water over the feet (point 1590) — ${label}`, onLand || covered)
        try {
          await frame(`1582-set-off-${k}${VERIFY_GL === 'webgl' ? '-webgl2' : ''}`, { local: { x: at.x, y: 0.9, z: at.z }, label })
        } finally {
          await freezeLife(false)
        }
        if (k < 4) await nextFrames(7)
      }
      // Point 1590: a set-off from a wading stop leaves the water by the
      // shortest way — straight in toward the bank, not on along it through
      // the shallows (the walk back's first leg is `bankFillExit`).
      const [first, last] = [legs[0], legs[legs.length - 1]]
      if (first && last && first.out != null && first.groundY != null && first.groundY < -0.25) {
        const inward = first.out - last.out
        const sideways = Math.abs(last.along - first.along)
        check(`the errand adult setting off from the water walks straight in toward the bank (point 1590) — ${inward.toFixed(2)} m in, ${sideways.toFixed(2)} m along over the four frames`, inward > 0.2 && sideways < inward * 0.5)
      }
    }
    // THE SHOVEL WALK (point 1690): an errand adult walking with the shovel on
    // its shoulder, from its flank and from ahead, the camera following it.
    const bearer = await page
      .waitForFunction(() => {
        const vs = window.__placeErrands().villagers
        if (!vs.some((v) => v.carry === 'digTool')) window.__placeCastErrand('dig-first')
        const i = vs.findIndex((v) => v.carry === 'digTool' && v.work && !v.work.arrived && (v.drawn.speed ?? 0) > 0.4 && Math.hypot(v.work.x - v.x, v.work.z - v.z) > 3)
        return i >= 0 ? { i } : false
      }, null, { timeout: 90000, polling: 100 })
      .then((h) => h.jsonValue())
      .then((r) => r.i)
      .catch(() => null)
    check('an errand adult is caught walking with the shovel (point 1690)', bearer !== null)
    for (const [view, off] of bearer === null ? [] : [['side', -Math.PI / 2], ['front', 0.35]]) {
      const follow = ({ i, off }) => {
        const v = window.__placeErrands().villagers[i]
        const a = v.yaw + off
        const p = window.__placePlayer
        p.x = v.x + Math.sin(a) * 3
        p.z = v.z + Math.cos(a) * 3
        p.yaw = a
        p.pitch = -0.15
      }
      await page.evaluate(follow, { i: bearer, off })
      await nextFrames(8)
      await freezeLife(true)
      await page.evaluate(follow, { i: bearer, off })
      const at = await page.evaluate((i) => {
        const v = window.__placeErrands().villagers[i]
        return { x: v.x, z: v.z, carry: v.carry, speed: v.drawn.speed ?? 0 }
      }, bearer)
      const label = `errand adult #${bearer} (frame centre, camera 3 m off, ${view}) walking with the shovel on its shoulder — ${at.speed.toFixed(2)} m/s`
      check(`the filmed adult still walks with the shovel (point 1690) — ${label}`, at.carry === 'digTool' && at.speed > 0.2)
      try {
        await frame(`1690-shovel-walk-${view}${VERIFY_GL === 'webgl' ? '-webgl2' : ''}`, { local: { x: at.x, y: 0.9, z: at.z }, label })
      } finally {
        await freezeLife(false)
      }
    }
    // NO VILLAGE ADULT FLIES (point 1404 oddity, frame 1 of 23.10.2026: a woman
    // drawn near horizontal in mid-air, legs splayed). The drawn gait of every
    // errand adult over ~10 s: an errand walks; a sprint share means the body's
    // measured ground speed jumped (a snap, an escape) and the clip flies.
    const flight = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let worst = { sprint: 0, jog: 0, speed: 0, who: null }
          let frames = 0
          const seen = new Set()
          let adults = 0
          const t0 = performance.now()
          let last = null
          let lastT = t0
          const tick = () => {
            frames++
            const now = performance.now()
            const dt = Math.max(1e-3, (now - lastT) / 1000)
            lastT = now
            const vs = window.__placeErrands().villagers
            adults = vs.length
            const p = window.__placePlayer
            vs.forEach((v, i) => {
              const g = v.drawn.gait
              if (g) seen.add(i)
              // what the body really did since the last sample, for the cause
              const was = last?.[i]
              const move = was ? Math.hypot(v.x - was.x, v.z - was.z) / dt : null
              const spin = was ? Math.abs(Math.atan2(Math.sin(v.yaw - was.yaw), Math.cos(v.yaw - was.yaw))) / dt : null
              if (g && (g.sprint > worst.sprint || (g.sprint === worst.sprint && g.jog > worst.jog)))
                worst = { sprint: g.sprint, jog: g.jog, speed: v.drawn.speed, move, spin, dt, who: i, x: v.x, z: v.z, player: Math.hypot(p.x - v.x, p.z - v.z), work: v.work?.phase ?? null, arrived: v.work?.arrived ?? null }
            })
            last = vs.map((v) => ({ x: v.x, z: v.z, yaw: v.yaw }))
            if (performance.now() - t0 < 10000) requestAnimationFrame(tick)
            else resolve({ ...worst, frames, adults, gaitSeen: seen.size })
          }
          requestAnimationFrame(tick)
        }),
    )
    check('no village adult on an errand is drawn in a sprint (point 1404 flight oddity)', flight.adults > 0 && flight.gaitSeen === flight.adults && flight.sprint < 0.5, JSON.stringify(flight))
    await page.evaluate(() => { window.__balance.villageLife.adultErrands.pace = 6 })

    // WHAT THE SCENE ACTUALLY CARRIES OUT, aggregated across the window rather
    // than read off the last sample: a situation that is staged and cleared
    // ENTIRELY BETWEEN two samples is never observed, and the largest value each
    // key ever showed survives a reset and a remount alike.
    //
    // The WHERE of every word is pinned in Vitest over the pure module, which
    // can hold a whole village still and read every utterance's own position.
    // What only the live scene can settle is that PlaceLife carries the work out:
    // a man at the digging pose, a man with a jar on the way to the water, and
    // both words really reaching the player.
    // WHERE THE CHILDREN ARE, so an adult voice can be measured against it. The
    // water's foot alone stood for the whole stage before, which is neither the
    // rocks the round is played between nor the quarter the group roams in.
    const stage = await page.evaluate(() => {
      const l = window.__placeLayout
      const pts = []
      if (l?.playRocks) {
        pts.push({ what: 'upstream rock', x: l.playRocks.upstream.x, z: l.playRocks.upstream.z })
        pts.push({ what: 'downstream rock', x: l.playRocks.downstream.x, z: l.playRocks.downstream.z })
      }
      if (l?.waterPath) pts.push({ what: "the water's foot", x: l.waterPath.foot.x, z: l.waterPath.foot.z })
      return { pts, roam: l?.playGround ? { x: l.playGround.x, z: l.playGround.z, r: l.playGround.radius } : null }
    })
    const staged = {}
    const heard = {}
    let dug = 0
    // THE STROKE BELONGS TO THE RIM (work-order 1125). The geometry is pinned in
    // Vitest; what the live scene settles is that the village really carries it
    // out — every body at the dig pose stands at its OWN pit's working rim, and
    // a pair at one pit has the hole BETWEEN them rather than standing shoulder
    // to shoulder over the same arc.
    const balanceRim = await page.evaluate(() => {
      const e = window.__balance.villageLife.adultErrands
      return { digStandDistance: e.digStandDistance, digStandTolerance: e.digStandTolerance }
    })
    const rimLimit = balanceRim.digStandDistance + balanceRim.digStandTolerance
    const offRim = []
    const sideBySide = []
    let pairsSeen = 0
    let carriedEmpty = 0
    let carriedFull = 0
    let atWork = 0
    let nearestBankVoice = Infinity
    let nearestVoiceWhat = null
    // THE UTTERANCE ALREADY STANDING WHEN THE WINDOW OPENS IS NOT ONE OF OURS.
    // `last` survives its own moment, so the first sample would otherwise be
    // counted as a fresh word and measured at a speaker who has since walked on
    // (cross-vendor review, confirming round). It is read once, before the loop, and
    // becomes the thing every later sample is compared against.
    const first = await page.evaluate(() => window.__placeErrands())
    let seen = first.last
      ? { key: `${first.last.id}/${first.last.concept}/${first.last.speaker}`, age: first.last.age }
      : null
    for (let i = 0; i < 240; i++) {
      // THE RARE SITUATION IS CREATED, NOT WAITED FOR (work-order 1136). ONE
      // water errand runs at a time and it waits its turn behind the two
      // digging situations, so this window used to depend on the village
      // happening to send a carrier: alone it saw many, inside the full pass it
      // saw ONE, and twelve green climbs had measured nothing. Whenever no
      // water errand is running, the village's own casting queue is put back on
      // it — and the casting, the two men it picks and every phase after it
      // stay the game's.
      const now = await page.evaluate(() => {
        const errands = window.__placeErrands()
        const running = errands.villagers.some(
          (v) => v.work && (v.work.situation === 'water-out' || v.work.situation === 'water-back'),
        )
        if (!running) window.__placeCastErrand('water-out')
        return errands
      })
      for (const [id, n] of Object.entries(now.staged ?? {})) {
        staged[id] = Math.max(staged[id] ?? 0, n ?? 0)
      }
      // THE POPULATION IS THE GAME'S OWN STATEMENT THAT THE BOUT HAS BEGUN —
      // phase and arrival — NOT `digging`. `digging` already carries the rim
      // test, so a reading taken over it could never fail: the very body that
      // would prove the defect is the one it drops (cross-vendor
      // round). Read over the bout instead, both halves are real: the village
      // brings BOTH men to the rim, and the stroke therefore plays.
      const atPit = new Map()
      for (const v of now.villagers) {
        if (v.digging) dug++
        if (v.work?.phase === 'dig' && v.work.arrived) {
          const site = v.work.siteIndex == null ? null : now.geography.digSites[v.work.siteIndex]
          const away = site ? Math.hypot(v.x - site.x, v.z - site.z) : null
          if (away === null || away > rimLimit) {
            offRim.push(`sample ${i}: a body in its dig bout ${away === null ? 'with no site' : `${away.toFixed(2)} m`} from its pit`)
          } else if (!v.digging) {
            offRim.push(`sample ${i}: a body at its pit's rim, ${away.toFixed(2)} m out, playing no stroke`)
          }
          if (site) atPit.set(v.work.siteIndex, [...(atPit.get(v.work.siteIndex) ?? []), v])
        }
        if (v.carry === 'emptyJar') carriedEmpty++
        if (v.carry === 'fullJar') carriedFull++
        if (v.work) atWork++
      }
      for (const [siteIndex, pair] of atPit) {
        if (pair.length !== 2) continue
        pairsSeen++
        const site = now.geography.digSites[siteIndex]
        // ACROSS THE HOLE, MEASURED AS SUCH (cross-vendor round).
        // A midpoint reading proves nothing: both bodies are already inside
        // `rimLimit`, so their middle always is too — two men side by side on
        // one arc pass it. What must hold is that the site lies BETWEEN them:
        // their bearings from it point into opposite half-planes, and they are
        // not sharing one spot.
        //
        // HOW NEARLY OPPOSITE is NOT asserted here, on purpose. The placement
        // rule takes the widest pair of rim bearings the ground offers, and a
        // village whose fabric blocks the far side legitimately gives less than
        // a straight line — this run measured a pair 3.18 m apart whose joining
        // line ran 0.52 m past the pit. Exact opposition is asserted where the
        // ground is unconstrained and the claim is the rule's own: the Vitest
        // sweep and `placeGround.test.ts`.
        const one = { x: pair[0].x - site.x, z: pair[0].z - site.z }
        const other = { x: pair[1].x - site.x, z: pair[1].z - site.z }
        const span = Math.hypot(one.x - other.x, one.z - other.z)
        const opposed = one.x * other.x + one.z * other.z < 0
        if (!opposed || span <= balanceRim.digStandDistance) {
          sideBySide.push(`sample ${i}: bearings ${opposed ? 'opposed' : 'on the same side of the pit'}, ${span.toFixed(2)} m apart`)
        }
      }
      // AND NO ADULT VOICE EVER FALLS INSIDE THE CHILDREN'S EARSHOT (the spec's
      // own rule). The speaker is read as near to WHERE HE STOOD WHEN HE SPOKE
      // as sampling allows — on the first sample that carries a NEW utterance
      // (a new key, or `age` falling back). Reading his CURRENT place on every later sample instead
      // measured a man who had walked on: a correct carrier says RIVER at the
      // head of the path and then goes down to the water, which failed the check
      // though nothing was wrong, while a word really spoken at the bank slipped
      // through as soon as its speaker walked away (cross-vendor review, first
      // cross-vendor round, D1).
      const last = now.last
      const key = last ? `${last.id}/${last.concept}/${last.speaker}` : null
      const fresh = last && (!seen || seen.key !== key || last.age < seen.age)
      if (fresh) {
        heard[last.concept] = (heard[last.concept] ?? 0) + 1
        const who = now.villagers[last.speaker]
        if (who) {
          // AGAINST THE CHILDREN THEMSELVES, first. The stage says where they
          // belong; a child on the speaker's side of a rock is nearer him than
          // the rock is, and it is the child who hears (cross-vendor review, confirming
          // round). The stage points stay as a floor for the moment when the
          // children are elsewhere entirely.
          const kids = await page.evaluate(() => window.__placeTag?.()?.children ?? [])
          for (const kid of kids) {
            const d = Math.hypot(who.x - kid.x, who.z - kid.z)
            if (d < nearestBankVoice) {
              nearestBankVoice = d
              nearestVoiceWhat = `${last.concept} at ${d.toFixed(1)} m from a child`
            }
          }
          for (const pt of stage.pts) {
            const d = Math.hypot(who.x - pt.x, who.z - pt.z)
            if (d < nearestBankVoice) {
              nearestBankVoice = d
              nearestVoiceWhat = `${last.concept} at ${d.toFixed(1)} m from ${pt.what}`
            }
          }
          if (stage.roam) {
            const d = Math.max(0, Math.hypot(who.x - stage.roam.x, who.z - stage.roam.z) - stage.roam.r)
            if (d < nearestBankVoice) {
              nearestBankVoice = d
              nearestVoiceWhat = `${last.concept} at ${d.toFixed(1)} m from the roaming quarter's rim`
            }
          }
        }
      }
      if (last) seen = { key, age: last.age }
      await nextFrames(2)
    }
    const stagedTotal = Object.values(staged).reduce((a, b) => a + b, 0)
    check(
      'the adults teach their two words by working (work-order 688)',
      stagedTotal > 0 && atWork > 0,
      `${stagedTotal} situations staged at the window's peak over 240 samples ` +
        `(${Object.entries(staged)
          .map(([k, n]) => `${k}×${n}`)
          .join(', ')}), ${atWork} villager-samples at work`,
    )
    // HOW MANY WATER ERRANDS THE WINDOW REALLY SAW (work-order 1136). The
    // errand is now cast on purpose above rather than hoped for, so the honest
    // reading is the number that was actually cast — `water-out` is staged once
    // per casting by the game itself, which is why it is read here and not
    // counted by the sampler.
    //
    // Below the floor the verdict is NOT COVERING: the window said nothing
    // about the jar, which is neither a defect nor an all-clear. That is
    // exactly the state twelve green climbs used to report as green on
    // 09.09.2026.
    const errandsCast = staged['water-out'] ?? 0
    // WHAT THE JAR ASSERTION NEEDS IS A FILLED TRIP TURNED FOR HOME, not a casting
    // (cross-vendor round): the game stages 'water-back' at the
    // moment the fill ends and the carrier turns for home, so it counts the
    // trips that had an empty leg and filled — the full leg home has begun,
    // not necessarily ended. ONE is the honest
    // floor — one round trip is exactly the evidence the assertion asks for,
    // and the measured blockade of 10.09.2026 had none: its single errand was
    // 33 of about 2000 ticks into the fetch when the window closed.
    const roundTrips = staged['water-back'] ?? 0
    // AND THE CREATION IS PROVED, not assumed. A hook that stopped working would
    // otherwise leave every reading below at zero and the block would simply go
    // quiet about it.
    check(
      'the deliberate casting really sends carriers to the water (work-order 1136)',
      errandsCast > 0,
      `${errandsCast} water errand(s) cast over 240 samples, ${roundTrips} of them turned for home`,
    )
    // DIGGING IS ITS OWN CHECK AND CARRIES NO WATER COVERAGE (cross-vendor review,
    // cross-vendor round). Bundled into the jar assertion it inherited the water
    // errand's sample count, so a broken digging animation in a window with few
    // errands would have read NOT-COVERING instead of red — and the DIG
    // utterance beside it cannot see an animation at all. The dig situations are
    // cast every round and depend on no carrier, so this one simply asserts.
    check(
      'a villager is seen digging (work-order 688)',
      dug > 0,
      `${dug} villager-samples at the dig pose`,
    )
    check(
      'and the jar goes down EMPTY and comes back FULL',
      carriedEmpty > 0 && carriedFull > 0,
      `${carriedEmpty} villager-samples with the empty jar, ${carriedFull} with the full one`,
      { subjects: roundTrips, minimum: 1, what: 'completed water round trips' },
    )
    // BOTH WORDS ARE ACTUALLY HEARD. Nothing here used to require either of them:
    // the staging, digging and carrying checks are satisfied by animation alone,
    // and the earshot check passed EXPLICITLY when nobody spoke at all — so a
    // broken speech path would have gone green (first cross-vendor
    // round, D2).
    check(
      'and both adult words are really spoken — RIVER and DIG',
      (heard.RIVER ?? 0) > 0 && (heard.DIG ?? 0) > 0,
      `RIVER ×${heard.RIVER ?? 0}, DIG ×${heard.DIG ?? 0} over 240 samples`,
    )
    // ITS SUBJECT IS THE UTTERANCE, so a silent window measures nothing here
    // either (work-order 1136). It used to report that in the detail line and
    // then fail anyway, charging a red to a village that may be working
    // perfectly; a window that heard nobody now says the question is open.
    const heardTotal = Object.values(heard).reduce((a, b) => a + b, 0)
    check(
      'and no adult word ever falls inside the children`s earshot',
      Number.isFinite(nearestBankVoice) && nearestBankVoice > 10,
      Number.isFinite(nearestBankVoice)
        ? `nearest utterance to the children: ${nearestVoiceWhat}`
        : 'NO ADULT SPOKE IN THE WINDOW — nothing was measured',
      { subjects: heardTotal, minimum: 1, what: 'adult words' },
    )
    // AND THE STROKE FALLS AT THE RIM (work-order 1125). It sits outside the
    // jar block on purpose: `polishJarCoverage.test.mjs` executes that block's
    // own source, and a reading of its own belongs beside it, not inside it.
    check(
      'and every dig bout is worked from its own pit\u2019s working rim (work-order 1125)',
      dug > 0 && offRim.length === 0,
      offRim.length ? offRim.slice(0, 4).join('; ') : `${dug} villager-samples at the stroke, every bout inside ${rimLimit.toFixed(2)} m of its pit`,
    )
    check(
      'and a pair at one pit works it from opposite sides, the hole between them',
      pairsSeen > 0 && sideBySide.length === 0,
      sideBySide.length ? sideBySide.slice(0, 4).join('; ') : `${pairsSeen} samples of a full pair at one pit`,
    )

    // --- THE FILL READS AS FETCHING, NOT AS FALLING (work-order 1085) ---------
    // Four re-aimed cameras all read the old fill as a man face-down in the
    // river, so what is photographed here is the FIGURE, not another angle on
    // it: a villager pinned into the decided pose at the hold, judged by a
    // reader who is told only "what is this man doing?".
    // THE MAN HAS TO BE ALONE IN THE FRAME. The first attempt stood three metres
    // off whoever came first and photographed a thicket of ten cones: a fold
    // cannot be judged against a silhouette that overlaps two other bodies. So
    // the check below asks that the carrier stands clear of the others, and the
    // camera takes the bearing whose line to him is actually clear.
    // THE SUBJECT IS THE MAN WHO IS REALLY FILLING (work-order 1087). Until the
    // errand had a fill of its own, this block picked the most ISOLATED villager
    // and forced the pose onto him wherever he happened to stand — a drill that
    // recreated the aftermath and would have stayed green over a fill that never
    // reached the water. The errand dips now, so the check waits for a carrier
    // in the 'fill' phase and photographs HIM, at the spot he is really standing
    // on. The pin stays, and only holds that same man still for the shutter.
    // THE DIP IS HELD LONG ENOUGH TO BE CAUGHT (work-order 1087). At its played
    // value the fill lasts well under two seconds, which a polling check can
    // walk straight past; this stretches the hold for the capture and changes
    // nothing about the act itself.
    // IT IS STRETCHED HERE AND NOT AT THE TOP OF THE BLOCK (work-order 1136).
    // Held at eight seconds for the whole visit, the fill dominated the round
    // trip and the sample window above saw two errands where it now sees
    // several — a photographic convenience was quietly throttling the very
    // subject the window is counting.
    await page.evaluate(() => {
      window.__balance.bankFillSeconds = 8
    })
    const posed = await page
      .waitForFunction(
        () => {
          if (typeof window.__placeForceFill !== 'function') return null
          const errands = window.__placeErrands()
          const v = errands.villagers
          // THE WAIT CREATES ITS SUBJECT TOO (work-order 1136). Three minutes of
          // polling for an errand the fair queue may not send is the same
          // non-measurement the sample window above had; the queue is put back
          // on the water whenever no carrier is out.
          if (!v.some((p) => p.work && (p.work.situation === 'water-out' || p.work.situation === 'water-back'))) {
            window.__placeCastErrand('water-out')
          }
          for (let i = 0; i < v.length; i++) {
            if (v[i].work?.phase !== 'fill') continue
            // A QUARTER OF THE WAY IN — and that is already the FULL depth, not a
            // fraction of it: `fillDip` reaches 1 at progress 0.2 and holds it to
            // 0.76 (src/render/gesture.ts), so a live figure at 0.25 stands at the
            // same 0.72 squat the dev route poses at 0.5. Waiting for half way
            // bought no strictness and cost the ORDER check its window: one errand
            // runs at a time, and a fill held longer leaves the next check waiting
            // for the errand after it.
            // AND NOT PAST THE PLATEAU EITHER: after 0.76 the dip
            // ramps back out, so a sample at 0.92 reads a y-scale of 0.93 on a
            // figure that is drawing exactly as designed, and the squat check calls
            // that a defect. Measured on WebGL 2, 15.09.2026: first pass red at
            // "y-scale 0.9294 at fill 0.9245", green on the retry — a correct
            // product reddened by the sampler's own window.
            if (!(v[i].filling >= 0.25 && v[i].filling <= 0.76)) continue
            let near = Infinity
            for (let j = 0; j < v.length; j++) {
              if (j === i) continue
              near = Math.min(near, Math.hypot(v[i].x - v[j].x, v[i].z - v[j].z))
            }
            // READ BEFORE THE PIN. Everything below is judged on a villager the
            // dev route is holding, so it could never tell a fill the game plays
            // from a pose put on for the camera — which is exactly what it was
            // measuring while `filling` came from the dev route alone.
            const live = v[i].drawn ? (v[i].drawn.hipsShare ?? v[i].drawn.squatY) : null
            window.__placeForceFill(i, 0.5)
            return {
              who: i,
              x: v[i].x,
              z: v[i].z,
              carry: v[i].carry,
              clearance: near,
              liveSunk: live,
              liveFilling: v[i].filling,
              fill: errands.geography.waterFill,
              foot: errands.geography.waterFoot,
              others: v.map((p, j) => ({ who: j, x: p.x, z: p.z })).filter((o) => o.who !== i),
            }
          }
          return null
        },
        null,
        // THREE MINUTES, not ninety seconds. ONE water errand runs at a time and
        // its round trip is a small share of a window the DIG pairs otherwise
        // fill, so a fill of a few seconds is genuinely missed by a short poll —
        // measured repeatedly. Waiting longer for the REAL act is the honest
        // lever; the cast above only puts a carrier on the water when none is
        // out, it does not shorten or skip the act itself.
        { timeout: 180000 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => null)
    check(
      'a village adult is really filling his jar, clear of the others',
      posed != null && posed.clearance > 1.5,
      posed
        ? `villager ${posed.who}, nearest neighbour ${posed.clearance.toFixed(1)} m`
        : 'no carrier reached the fill phase in 180 s',
    )
    // AND THE DIP IS THE GAME'S, NOT THE CAMERA'S (work-order 1087). The pose came
    // from the dev route alone: in play the carrier stood upright for his whole
    // hold and then simply had a full jar, while every check below read a figure
    // the route was posing. This one is measured on the LIVE villager, one frame
    // before he is pinned.
    check(
      'and he was bending of his own accord, before the camera pinned him',
      posed != null && posed.liveFilling != null && posed.liveSunk != null && posed.liveSunk < 0.85,
      posed
        ? `hips at ${String(posed.liveSunk)} of standing at fill ${String(posed.liveFilling)}`
        : 'no filling carrier',
    )
    // THE GEOMETRY THE CHECK MEASURES (work-order 1087). The errand used to halt
    // at the water path's landing, about 2.7 m up the bank, and no camera
    // position could make that read as fetching water. He stands at the fill
    // spot now, which is solved in the water itself.
    check(
      'and he is standing at the water, not up the bank where the path lands',
      posed != null &&
        posed.fill != null &&
        Math.hypot(posed.x - posed.fill.x, posed.z - posed.fill.z) < 1.5,
      posed && posed.fill
        ? `${Math.hypot(posed.x - posed.fill.x, posed.z - posed.fill.z).toFixed(2)} m from the fill spot, ` +
          `${posed.foot ? Math.hypot(posed.x - posed.foot.x, posed.z - posed.foot.z).toFixed(2) : '?'} m from the path's landing`
        : 'no filling carrier',
    )
    // ... and the jar he is dipping is still EMPTY: it fills by being dipped.
    check(
      'and the jar he is dipping is still the empty one',
      posed != null && posed.carry === 'emptyJar',
      posed ? `carrying ${posed.carry}` : 'no filling carrier',
    )
    if (posed) {
      await nextFrames(6)
      const drawnAll = await page.evaluate((w) => {
        const e = window.__placeErrands()
        return { v: e.villagers[w], ring: e.fillRing }
      }, posed.who)
      const drawn = drawnAll.v
      // The two halves the design decided on, read off the DRAWN figure rather
      // than off the pose that asked for them: the body sank, and the carrying
      // hand came down to where water at a standing man's feet is. The angles
      // themselves are pinned in src/render/gesture.test.ts.
      check(
        'the filling body sinks instead of only folding over',
        // the glTF body bends at its joints, the primitive squashes its group
        (drawn?.drawn.hipsShare ?? drawn?.drawn.squatY ?? Infinity) < 0.85,
        drawn ? `hips at ${String(drawn.drawn.hipsShare)} of standing, y-scale ${String(drawn.drawn.squatY)}` : 'no villager',
      )
      check(
        'and the head stays round through the sink, instead of flattening with it',
        !!drawn && drawn.drawn.headAspect != null && Math.abs(drawn.drawn.headAspect - 1) < 0.08,
        drawn
          ? `head height/width ${drawn.drawn.headAspect == null ? 'nothing' : drawn.drawn.headAspect.toFixed(3)}`
          : 'no villager',
      )
      check(
        'and its carrying hand arrives at ankle height, out in front of it',
        !!drawn && drawn.drawn.handY != null && drawn.drawn.handY < 0.3,
        drawn ? `hand at ${drawn.drawn.handY == null ? 'nothing' : drawn.drawn.handY.toFixed(3)} m` : 'no villager',
      )
      // design.md §13.4 (work-order 1117): the jar's MOUTH tips under the
      // surface, and the water answers with a ring while he fills.
      const surfaceY = drawnAll.ring?.surfaceY
      check(
        "and the jar's mouth is tipped under the water surface",
        !!drawn && drawn.drawn.mouthY != null && surfaceY != null && drawn.drawn.mouthY < surfaceY,
        drawn
          ? `mouth at ${String(drawn.drawn.mouthY)} m, surface at ${String(surfaceY)} m ` +
            `(hand ${String(drawn.drawn.handY)}, feet ${String(drawn.drawn.feetY)}, ground ${String(drawn.drawn.groundY)})`
          : 'no villager',
      )
      check(
        'and the water answers the dip with a ring',
        !!drawnAll.ring && drawnAll.ring.shown && drawnAll.ring.visible > 0,
        `ring ${JSON.stringify(drawnAll.ring)}`,
      )
      // Three metres off on a CLEAR bearing, level with him: the fold is a
      // silhouette question, so nothing may stand in the line, and a camera
      // looking down its own axis at a bent figure foreshortens the very angle
      // under judgement. Each bearing is DRAWN before it is judged — the camera
      // only follows the player on the next frame (point 549).
      const search = async (others) => {
        const blocked = []
        // NOBODY MAY OVERLAP HIM IN THE PICTURE, in front of him or behind.
        // The frame is judged on a silhouette, and two cones that touch in the
        // picture have none between them — so the question is ANGULAR, measured
        // from the lens, and never a fixed corridor in metres. Measured
        // 11.09.2026 on both lanes: a band that only looked PAST him caught the
        // villager standing behind the crouching one on WebGL 2, then let the
        // WebGPU frame through, where two neighbours stood BESIDE him — inside
        // three metres, so never "past him" — and buried his outline anyway.
        // The test itself is `lineOverlap` (scripts/verify/errandShutter.mjs).
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2
          const over = lineOverlap(posed, a, others)
          if (over) {
            blocked.push(`${a.toFixed(2)}→${describeOverlap(over)}`)
            continue
          }
          const hit = await page.evaluate(
            ([bearing, v]) =>
              new Promise((res) => {
                const p = window.__placePlayer
                p.x = v.x + Math.sin(bearing) * 3
                p.z = v.z + Math.cos(bearing) * 3
                p.yaw = Math.atan2(-(v.x - p.x), -(v.z - p.z))
                // Down onto the water: the dip's tipped jar and its ring sit at
                // the surface, below the frame at a level look (work-order 1117).
                p.pitch = -0.3
                // IN PROFILE, CARRYING SIDE TOWARD THE LENS. Profile is the
                // only view that shows both halves at once — the trunk's fold as
                // a silhouette, and the arm reaching down in front of it rather
                // than straight at the camera. The SIDE matters as much: the jar
                // hangs on the figure's left, so a profile taken from its right
                // photographs the fill with the whole act behind the cone, which
                // is what the second frame showed.
                window.__placeForceFill(v.who, 0.5, bearing - Math.PI / 2)
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    // BOTH HALVES OF HIM, not the trunk alone. The act is a
                    // fold AND a hand down at ankle height, and it was the
                    // LOWER half the near field swallowed on WebGPU: a vessel
                    // close to the lens covered the jar and the reaching arm
                    // while a ray at 0.5 m passed clear over it. So the line is
                    // probed at the hand as well, and the nearer obstruction
                    // decides the bearing.
                    const probes = [window.__placeRayHit(v.x, 0.5, v.z), window.__placeRayHit(v.x, 0.22, v.z)]
                    const h = probes.reduce((worst, c) =>
                      c.hitDistance != null && (worst.hitDistance == null || c.hitDistance < worst.hitDistance)
                        ? c
                        : worst,
                    )
                    res({ hit: h.hitDistance, target: h.targetDistance, name: h.hitName, bearing })
                  }),
                )
              }),
            [a, posed],
          )
          if (hit.hit == null || hit.hit >= hit.target - 0.6) return { bearing: a, tried: i + 1, blocked }
          blocked.push(`${a.toFixed(2)}→${hit.name} at ${hit.hit.toFixed(2)} of ${hit.target.toFixed(2)}`)
        }
        return { bearing: null, tried: 16, blocked }
      }
      // THE LINE IS JUDGED AT THE SHUTTER, NOT BEFORE IT (work-order 1108). Only
      // he is pinned: the others keep walking their errands through the search
      // and the settling frames, and in a full pass, with the errands well on,
      // a line clear when chosen came back with two cones over him while the
      // suite stayed green. So the line is read again at the shutter, from
      // where the lens actually stands — a bearing is a request the ground's
      // collision may move — and a spoiled frame is taken again from a bearing
      // chosen afresh; only a search that runs out reds.
      // Lens and neighbours in ONE read, so the line is judged at one instant.
      const readLine = () =>
        page.evaluate((w) => {
          const e = window.__placeCamera.matrixWorld.elements
          return {
            lens: { x: e[12], z: e[14] },
            others: window.__placeErrands().villagers.map((p, j) => ({ who: j, x: p.x, z: p.z })).filter((o) => o.who !== w),
          }
        }, posed.who)
      const SHUTTER_SEARCHES = 4
      // A read before the shutter and one after it both race the neighbours'
      // walk (cross-vendor review of d0005286d), so their life is FROZEN, the
      // line read, and only a clear line exposed — the read is the instant the
      // picture shows. A spoiled line thaws them and searches afresh.
      let shot = null
      let spoiled = null
      let searches = 0
      const refusals = []
      while (searches < SHUTTER_SEARCHES) {
        searches++
        shot = await search((await readLine()).others)
        if (shot.bearing == null) {
          refusals.push(`${searches}: all 16 bearings blocked (${shot.blocked.join(', ')})`)
          await nextFrames(30)
          continue
        }
        await nextFrames(6)
        await freezeLife(true)
        try {
          const line = await readLine()
          spoiled = lineOverlapFrom(line.lens, posed, line.others)
          if (!spoiled) {
            await frame('1085-village-adult-fills-a-jar', {
              local: { x: posed.x, y: 0.6, z: posed.z },
              label: 'the village water carrier at the bottom of his dip, standing in the river, side-on, three metres off',
            })
            // The freeze is what ties the read to the picture; prove it held.
            const after = await readLine()
            const drift = Math.max(...line.others.map((o, k) => Math.hypot(o.x - after.others[k].x, o.z - after.others[k].z)), 0)
            check('and no neighbour moved between the line read and the exposure', drift < 1e-6, `${drift.toFixed(6)} m`)
          }
        } finally {
          await freezeLife(false)
        }
        if (!spoiled) break
        refusals.push(`${searches}: ${describeOverlap(spoiled)}`)
      }
      // HE MUST STILL BE WHERE THE CAMERA IS AIMED. The pin held his pose and
      // left his errand walking underneath it: on WebGL 2, at 33-52 FPS, he was
      // metres away by the shutter and the frame came back as an empty bank —
      // while this section reported 18 pass, 0 fail, because nothing asked. The
      // subject's own position is the one thing a frame of a single figure
      // cannot take on trust (CLAUDE.md §7.2).
      const stood = await page.evaluate((w) => {
        const v = window.__placeErrands().villagers[w]
        return { x: v.x, z: v.z }
      }, posed.who)
      check(
        'and he is still standing where the shutter is aimed, rather than having walked on',
        Math.hypot(stood.x - posed.x, stood.z - posed.z) < 0.05,
        `${Math.hypot(stood.x - posed.x, stood.z - posed.z).toFixed(2)} m from the aim point`,
      )
      check(
        'and the line to him is clear at the shutter',
        shot.bearing != null && !spoiled,
        shot.bearing != null && !spoiled
          ? `bearing ${shot.bearing.toFixed(2)} rad, the ${shot.tried}. of 16 tried, search ${searches} of ${SHUTTER_SEARCHES}` +
            (refusals.length ? ` (refused: ${refusals.join('; ')})` : '')
          : `after ${searches} searches — ${refusals.join('; ')}`,
      )
      await page.evaluate(() => window.__placeForceFill(null))
      await nextFrames(4)
    }

    // A CAMERA THAT LANDED WHERE IT WAS PUT. Setting `__placePlayer` is a
    // REQUEST: the settlement's own collision resolves it, and a spot 3.2 m to
    // the side of a man walking up out of the river is in the river, so the
    // player was pushed metres away and the subject came back a speck at the
    // frame's edge — while the shutter's subject test still passed. Each bearing
    // is therefore set, drawn, and READ BACK; the first one the ground actually
    // accepts, with a clear line to the subject, wins.
    /** How far inside the settlement's edge a lens set beside a subject has
     *  to stay: well clear of the leave check, and of the bank's wade limit. */
    const CAMERA_EDGE_MARGIN = 8
    // WHAT MUST BE SEEN, not the empty air between (work-order 1108): each of
    // `seen.who` (villagers, read live) and `seen.points` has to land inside the
    // rendered frame with nothing nearer on the line to it. Returns the names
    // of those that do not.
    await page.evaluate(() => {
      const apply = (e, v) => [0, 1, 2, 3].map((r) => e[r] * v[0] + e[r + 4] * v[1] + e[r + 8] * v[2] + e[r + 12] * v[3])
      window.__errandUnseen = (seen) => {
        const cam = window.__placeCamera
        const vs = window.__placeErrands().villagers
        const targets = [
          ...seen.who.map((w) => ({ name: `villager ${w}`, x: vs[w].x, y: 1, z: vs[w].z })),
          ...seen.points,
        ]
        return targets.filter((t) => {
          const clip = apply(cam.projectionMatrix.elements, apply(cam.matrixWorldInverse.elements, [t.x, t.y, t.z, 1]))
          const w = clip[3]
          if (!(w > 0) || Math.abs(clip[0] / w) > 1 || Math.abs(clip[1] / w) > 1 || clip[2] / w >= 1) return true
          const ray = window.__placeRayHit(t.x, t.y, t.z)
          return ray.hitDistance != null && ray.hitDistance < ray.targetDistance - 0.6
        }).map((t) => t.name)
      }
    })
    const placeCamera = async (subject, radius, pitch, seen = null) => {
      // NEVER OUTSIDE THE SETTLEMENT. Putting the lens past the walkable region
      // does not merely move it: the leave check hands the player back to the
      // bird's-eye view and DESTROYS the place scene — measured as
      // "Execution context was destroyed" mid-capture, and before that as three
      // frames of an empty river. A spot no further from the settlement's middle
      // than the subject himself stands for inland of him (the river lies
      // outward); it is a proxy, not the bank normal.
      //
      // A subject near the MIDDLE has no such spot at the distance asked — the
      // water stand that moved out of the children's earshot stands 3.5 m from
      // it — so a spot well inside the settlement's own boundary on its bearing
      // (`__placeBoundaryRadius`, the edge the leave check uses) is accepted on
      // a second pass, so a subject the first rule serves keeps its frame.
      const subjectR = Math.hypot(subject.x, subject.z)
      for (const nearMiddle of [false, true]) for (let i = 0; i < 12; i++) {
        const bearing = (i / 12) * Math.PI * 2
        const cx = subject.x + Math.sin(bearing) * radius
        const cz = subject.z + Math.cos(bearing) * radius
        const inward = Math.hypot(cx, cz) <= subjectR
        if (inward === nearMiddle) continue
        if (nearMiddle) {
          const edge = await page.evaluate(([x, z]) => window.__placeBoundaryRadius(Math.atan2(z, x)), [cx, cz])
          if (edge == null || Math.hypot(cx, cz) > edge - CAMERA_EDGE_MARGIN) continue
        }
        const got = await page.evaluate(
          ([a, v, r, tilt, want]) =>
            new Promise((res) => {
              const p = window.__placePlayer
              p.x = v.x + Math.sin(a) * r
              p.z = v.z + Math.cos(a) * r
              p.yaw = Math.atan2(-(v.x - p.x), -(v.z - p.z))
              p.pitch = tilt
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  const hit = window.__placeRayHit(v.x, 1.2, v.z)
                  const unseen = want ? window.__errandUnseen(want) : []
                  res({
                    x: p.x,
                    z: p.z,
                    drift: Math.hypot(p.x - (v.x + Math.sin(a) * r), p.z - (v.z + Math.cos(a) * r)),
                    blocked: want ? unseen.length > 0 : hit.hitDistance != null && hit.hitDistance < hit.targetDistance - 0.6,
                    what: want ? unseen.join(', ') : hit.hitName,
                  })
                }),
              )
            }),
          [bearing, subject, radius, pitch, seen],
        )
        if (got.drift < 0.4 && !got.blocked) {
          // Re-aim from where he stands NOW, one frame before the exposure.
          await page.evaluate((v) => {
            const p = window.__placePlayer
            p.yaw = Math.atan2(-(v.x - p.x), -(v.z - p.z))
          }, subject)
          return { bearing, ...got }
        }
      }
      return null
    }

    // --- The errand's other two subjects (work-order 1087) -------------------
    //
    // The fill is one moment of three. What the user could not read was the
    // whole errand: that a man is SENT, and that what comes back is full. Both
    // are photographed where they happen, and both wait for the real state
    // rather than posing one.
    // THE CARRIERS ARE WALKING, AND NEITHER SHUTTER IS INSTANT. At the section's
    // calibrated pace of 6 the carrier left the stand before the order window
    // could be caught at all, and on the way back he crossed the frame between
    // the aim and the exposure. So the settlement is slowed to a crawl (pace
    // 0.5) for the shutter —
    // but only AFTER a moment has been found, never while one is being waited
    // for. Slowing it to FIND one was measured to be self-defeating: every errand
    // slows with it, so the DIG pairs hold the free adults three times as long,
    // the water errand comes round a third as often, and the very wait that was
    // widened is the one that times out. A green that needed a retry covers
    // nothing (CLAUDE.md §7.2).
    // The old 180 s at 60 fps, and never less than 180 s; the hang guard lets a
    // lane down to 20 fps answer. OPEN: frames figure is an estimate, calibrate
    // against the lane rate the run header prints.
    const MOMENT_BUDGET = { frames: 10800, minMs: 180000, wallCapMs: 540000 }
    const holdStill = () => page.evaluate(() => { window.__balance.villageLife.adultErrands.pace = 0.5 })
    const letThemWalk = () => page.evaluate(() => { window.__balance.villageLife.adultErrands.pace = 6 })
    await page.evaluate(() => {
      window.__errandWatch = { seen: {} }
    })
    // LOAD-PROOF (point 642): a STATE check — the errand produces the moment or
    // it does not — whose wait was a 180 s wall budget, so a slow lane saw fewer
    // errands and reddened. The wait now counts rendered frames (MOMENT_BUDGET);
    // a lane that cannot deliver them before the hang guard is UNMEASURED.
    const orderWait = await waitForMoment(standOrderMoment, MOMENT_BUDGET)
    const order = orderWait.value
    const watched = await page.evaluate(() => window.__errandWatch ?? { seen: {} })
    if (orderWait.wallCapped) {
      unmeasured(
        'the order at the stand can be photographed: a sender still there and a carrier already going',
        `lane delivered ${orderWait.frames} of ${MOMENT_BUDGET.frames} frames before the ${MOMENT_BUDGET.wallCapMs / 1000} s hang guard — it cannot answer whether the errand produces the moment`,
      )
    } else check(
      'the order at the stand can be photographed: a sender still there and a carrier already going',
      // AND THE SENDER IS AT THE STAND. Both utterances falling inside the
      // village, at the stand, is the half of the spec that replaced a word
      // spoken at the water path's head at radius 15 — and this check measured
      // the sender's distance without ever bounding it. He works from
      // JOIN_STAND_OFF, 2.4 m out, so 4 m is his own ground and nothing further.
      order != null
        && Math.hypot(order.sender.x - order.stand.x, order.sender.z - order.stand.z) <= 4,
      order
        ? `carrier ${order.gap.toFixed(1)} m off the stand, ` +
          `sender ${Math.hypot(order.sender.x - order.stand.x, order.sender.z - order.stand.z).toFixed(1)} m`
        : `no order in ${orderWait.frames} frames — phases seen: ${Object.entries(watched.seen).map(([k, n]) => `${k}×${n}`).join(', ') || 'none'}; ` +
          `returning carrier got to ${watched.back != null ? `${watched.back.toFixed(2)} m` : 'never seen'} of the stand, ` +
          `arrived-samples ${watched.backArrived ?? 0}, his goal sits ${watched.backGoal != null ? `${watched.backGoal.toFixed(2)} m` : '?'} from it`,
    )
    if (order) await holdStill()
    if (order) {
      // Backed off their midpoint on the first of twelve bearings that
      // `placeCamera` accepts, so both and the stand between them are in one frame.
      // BOTH MEN AND THE STAND, not their midpoint (work-order 1108): a post in
      // front of either man leaves the empty air between them clear. And judged
      // AT THE SHUTTER, as the fill is: both keep walking at the held pace, so
      // a bearing that has gone stale by the exposure is chosen afresh from
      // where they stand then; only a search that runs out reds.
      const seen = {
        who: [order.sender.who, order.carrier.who],
        points: [{ name: 'the stand', x: order.stand.x, y: 0.36, z: order.stand.z }],
      }
      const midNow = () =>
        page.evaluate(([a, b]) => {
          const v = window.__placeErrands().villagers
          return { x: (v[a].x + v[b].x) / 2, z: (v[a].z + v[b].z) / 2 }
        }, seen.who)
      let mid = { x: (order.carrier.x + order.sender.x) / 2, z: (order.carrier.z + order.sender.z) / 2 }
      let from = null
      let unseen = []
      let searches = 0
      const refusals = []
      // THE STATE IS READ AT THE INSTANT THE PICTURE SHOWS: life is frozen,
      // the sight lines read, and only a clear view exposed (cross-vendor
      // review of d0005286d); a spoiled view thaws them for the next search,
      // and a search with no bearing waits for them to move.
      while (searches < 4) {
        searches++
        // Far enough back that the further of the two men is still in the picture,
        // and on a bearing the ground accepts with nothing standing in the line —
        // the first attempt put a shelter post through the middle of the frame.
        from = await placeCamera(mid, Math.min(16, Math.max(7, order.gap * 0.8 + 5)), -0.1, seen)
        if (from) {
          await nextFrames(4)
          await freezeLife(true)
          try {
            unseen = await page.evaluate((want) => window.__errandUnseen(want), seen)
            if (!unseen.length) {
              await frame('1087-village-water-order-at-the-stand', {
                local: { x: mid.x, y: 0.8, z: mid.z },
                label: 'the village water stand: the adult who said RIVER still standing at it, the carrier he sent already on his way',
              })
            }
          } finally {
            await freezeLife(false)
          }
          if (!unseen.length) break
          refusals.push(`${searches}: out of sight: ${unseen.join(', ')}`)
        } else {
          refusals.push(`${searches}: all 12 bearings refused`)
          await nextFrames(30)
        }
        mid = await midNow()
      }
      check(
        'and both men and the stand are in sight at the shutter',
        from != null && !unseen.length,
        from != null && !unseen.length
          ? `bearing ${from.bearing.toFixed(2)} rad, ${from.drift.toFixed(2)} m of drift, search ${searches}` +
            (refusals.length ? ` (refused: ${refusals.join('; ')})` : '')
          : `after ${searches} searches — ${refusals.join('; ')}`,
      )
    }
    await letThemWalk()

    const returnWait = await waitForMoment(
        () => {
          const e = window.__placeErrands()
          const v = e.villagers
          const stand = e.geography.waterStand
          if (!stand) return null
          // HE HAS TO BE BACK AMONG THE VILLAGE. 'water-back' begins the instant
          // he turns round, which is while he is still standing IN the river.
          // A lens put three metres to his side out there lies outside the
          // settlement's walkable region, and that does not merely move it: the
          // leave check hands the player back to the bird's-eye view and tears
          // the place scene down mid-capture ("Execution context was
          // destroyed"). Before that it came back as three frames of empty
          // river, with the shutter's own subject test passing each time. Near
          // the stand the ground is inside beyond doubt — and he walks there
          // anyway, so nothing about the errand is bent to be photographed.
          for (let i = 0; i < v.length; i++) {
            if (v[i].carry !== 'fullJar' || v[i].work?.situation !== 'water-back' || v[i].work.arrived) continue
            if (Math.hypot(v[i].x - stand.x, v[i].z - stand.z) > 15) continue
            // AND NOBODY AT HIS ELBOW (work-order 1108): a neighbour walking
            // beside him stands in every line to him, and the shutter-time
            // check refused all 24 placements for one such companion.
            if (v.some((o, j) => j !== i && Math.hypot(o.x - v[i].x, o.z - v[i].z) < 2.5)) continue
            return { who: i, x: v[i].x, z: v[i].z }
          }
          return null
        },
        // THREE MINUTES' worth, as for the fill: ONE water errand runs at a
        // time, and its return leg within 15 m of the stand is a short share of a
        // round trip the DIG pairs' window otherwise fills.
        MOMENT_BUDGET,
      )
    const returning = returnWait.value
    if (returnWait.wallCapped) {
      unmeasured(
        'the return walk can be photographed: a carrier under a full jar',
        `lane delivered ${returnWait.frames} of ${MOMENT_BUDGET.frames} frames before the ${MOMENT_BUDGET.wallCapMs / 1000} s hang guard`,
      )
    } else {
      check(
        'the return walk can be photographed: a carrier under a full jar',
        returning != null,
        returning ? `villager ${returning.who}` : `no carrier walked back within ${returnWait.frames} frames`,
      )
    }
    if (returning) await holdStill()
    if (returning) {
      // Side-on and close, a little above the jar rather than below it: the water
      // surface at the rim is the subject, and it is an ELLIPSE that closes as
      // the lens drops toward the jar's own height.
      // NEVER ON THE WATER SIDE: a lens there lies outside the walkable region
      // and the leave check tears the scene down. So only bearings no further
      // from the settlement's middle than he stands, or well inside its own
      // edge, are tried (the river lies outward; a proxy, not the bank normal),
      // SIDE-ON first: he walks
      // inland, so a lens along his path is one he walks into — the frame came
      // back filled by the shadowed flank of his own cone.
      // JUDGED AT THE SHUTTER (work-order 1108): a fence panel in the near
      // field or a neighbour across his line spoiled the frame on WebGL 2
      // while every check passed, because none asked. So each candidate is
      // placed, re-aimed, and judged from the lens read back against where
      // everyone stands at the exposure; a spoiled one is re-chosen, and only
      // an exhausted search reds.
      // Two rounds: the neighbours walk on at the held pace, so a search that
      // ran out is tried once more after they have had time to move.
      const RETURN_TRIES = [0, 1].flatMap((round) =>
        [0, 1, 2, 3, 4, 5].flatMap((k) => [[k, 5, round], [k, 6.5, round]]))
      const RETURN_OFF_AXIS = 0.4
      let still = null
      let atShutter = null
      let spoiledBy = 'no placement inland of him'
      let tries = 0
      const refused = []
      for (const [rank, dist, round] of RETURN_TRIES) {
        tries++
        if (round && !rank && dist === 5) await nextFrames(60)
        try {
          const placed = await page.evaluate(([w, rank, dist, margin]) => {
            const v = window.__placeErrands().villagers[w]
            const p = window.__placePlayer
            const r = Math.max(0.001, Math.hypot(v.x, v.z))
            const ok = []
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * Math.PI * 2
              const sx = Math.sin(a)
              const sz = Math.cos(a)
              const cx = v.x + sx * dist
              const cz = v.z + sz * dist
              // Inland of him, or — as placeCamera's second pass — well inside
              // the settlement's own edge: back among the huts he stands near
              // the middle, and inland alone left one or two bearings.
              const inward = Math.hypot(cx, cz) <= r
              if (!inward) {
                const edge = window.__placeBoundaryRadius(Math.atan2(cz, cx))
                if (edge == null || Math.hypot(cx, cz) > edge - margin) continue
              }
              // |cos| to the radial: 0 is side-on.
              ok.push({ sx, sz, inward, along: Math.abs((sx * v.x + sz * v.z) / r) })
            }
            ok.sort((a, b) => (b.inward - a.inward) || (a.along - b.along))
            const c = ok[rank]
            if (!c) return false
            p.x = v.x + c.sx * dist
            p.z = v.z + c.sz * dist
            p.yaw = Math.atan2(-(v.x - p.x), -(v.z - p.z))
            // Slightly DOWN, so the jar on his head is met from a little above
            // and the water standing at its rim is an ellipse rather than an edge.
            p.pitch = -0.04
            // Held from the placement to the reading after the exposure: the waits
            // for the scene took 36 s on WebGL 2, and he walked 14 m and set the
            // jar down meanwhile.
            window.__placeFreezeLife(true)
            return true
          }, [returning.who, rank, dist, CAMERA_EDGE_MARGIN])
          if (!placed) continue
          await nextFrames(2)
          // The new view's shader pipelines are waited for HERE, under the hold
          // and before the aim, so the shutter's own wait stays short.
          await awaitPlaceDrawn('the return shot')
          still = await page.evaluate((w) => {
            const v = window.__placeErrands().villagers[w]
            const p = window.__placePlayer
            // The last aim is taken at where he IS, not at where the placement
            // read him: the hold begins only at the placement's end.
            p.yaw = Math.atan2(-(v.x - p.x), -(v.z - p.z))
            return {
              x: v.x, z: v.z, carry: v.carry,
              px: p.x, pz: p.z, yaw: p.yaw, pitch: p.pitch,
              gap: Math.hypot(v.x - p.x, v.z - p.z),
            }
          }, returning.who)
          // READ AT THE SHUTTER, not off the sample above: before the hold he
          // walked on while the shutter waited, and a reading taken ahead of it
          // judged a frame with him at its edge and a neighbour in front of the
          // lens. So the frame is written first and
          // the state it was taken in is read straight after; a spoiled one is
          // shot again from the next placement, overwriting the file.
          await frame('1087-village-carrier-returns-with-water', {
            local: { x: still.x, y: 1.5, z: still.z },
            label: 'the water carrier walking back to the village under a full jar, the water surface at its rim',
          })
          atShutter = await page.evaluate((w) => {
            const vs = window.__placeErrands().villagers
            const cam = window.__placeCamera
            const e = cam.matrixWorld.elements
            const apply = (m, v) => [0, 1, 2, 3].map((r) => m[r] * v[0] + m[r + 4] * v[1] + m[r + 8] * v[2] + m[r + 12] * v[3])
            const clip = apply(cam.projectionMatrix.elements, apply(cam.matrixWorldInverse.elements, [vs[w].x, 1.2, vs[w].z, 1]))
            // ACROSS HIS WIDTH, not only down his axis: a near neighbour over
            // one flank of his cone, and a post over half his jar, left the
            // centre lines clear and passed on WebGL 2. So each height is probed
            // at its edges too, perpendicular to the line from the lens.
            const d = Math.max(0.001, Math.hypot(vs[w].x - e[12], vs[w].z - e[14]))
            const sx = (vs[w].z - e[14]) / d
            const sz = -(vs[w].x - e[12]) / d
            const points = []
            for (const [part, y, half] of [['his jar', 1.9, 0.15], ['his body', 0.75, 0.12], ['his feet', 0.3, 0.22]]) {
              for (const [side, k] of [['', 0], [' (left)', -1], [' (right)', 1]]) {
                points.push({ name: part + side, x: vs[w].x + sx * half * k, y, z: vs[w].z + sz * half * k })
              }
            }
            return {
              x: vs[w].x, z: vs[w].z, carry: vs[w].carry,
              lens: { x: e[12], z: e[14] },
              ndcX: clip[0] / clip[3],
              unseen: window.__errandUnseen({ who: [w], points }),
              others: vs.map((p, j) => ({ who: j, x: p.x, z: p.z })).filter((o) => o.who !== w),
            }
          }, returning.who)
        } finally {
          // The neighbours walk on between two placements.
          await page.evaluate(() => window.__placeFreezeLife(false))
        }
        const over = lineOverlapFrom(atShutter.lens, atShutter, atShutter.others)
        // The reading distance is taken at the exposure too, not only at the aim.
        atShutter.gap = Math.hypot(atShutter.x - atShutter.lens.x, atShutter.z - atShutter.lens.z)
        // In the middle of the frame, not at its edge: the aim is taken at
        // him, so a subject that drifted off it is a lens that moved.
        spoiledBy = !(atShutter.gap > 2.5 && atShutter.gap < 7)
          ? `the lens stood ${atShutter.gap.toFixed(2)} m off him at the shutter`
          : atShutter.unseen.length || over
          ? [atShutter.unseen.length && `out of sight: ${atShutter.unseen.join(', ')}`, over && describeOverlap(over)]
            .filter(Boolean).join('; ')
            : Math.abs(atShutter.ndcX) > RETURN_OFF_AXIS ? `${atShutter.ndcX.toFixed(2)} off the frame's middle` : null
        if (!spoiledBy) break
        // Recorded before giving up on a set-down jar, so the refusal keeps it.
        refused.push(`${tries}: ${spoiledBy}`)
        if (atShutter.carry !== 'fullJar') break
      }
      // THE SUBJECT IS WHERE THE LENS IS, not merely somewhere in the picture.
      // Three aimings in a row came back showing an empty river with the carrier
      // a speck at the edge, and the shutter's own subject test passed every
      // time: "inside the frustum" is not "readable".
      check(
        'and the carrier stands at reading distance from the lens, neither on it nor lost in it',
        !!atShutter && atShutter.gap > 2.5 && atShutter.gap < 7,
        !atShutter ? 'no placement inland of him' : `${atShutter.gap.toFixed(2)} m from the lens at the shutter — subject (${atShutter.x.toFixed(1)}, ${atShutter.z.toFixed(1)}), ` +
          `lens (${atShutter.lens.x.toFixed(1)}, ${atShutter.lens.z.toFixed(1)}) yaw ${still.yaw.toFixed(2)} pitch ${still.pitch.toFixed(2)}`,
      )
      check(
        'and nothing stands between him and the lens at the shutter',
        !spoiledBy,
        spoiledBy ? `after ${tries} of ${RETURN_TRIES.length} placements — ${refused.join('; ')}` : `clear on placement ${tries}, ${atShutter?.ndcX.toFixed(2)} off the middle`,
      )
      check(
        'and he is still under it at the shutter, rather than having set it down',
        atShutter?.carry === 'fullJar',
        !atShutter ? 'never placed' : `carrying ${atShutter.carry}, ${Math.hypot(atShutter.x - returning.x, atShutter.z - returning.z).toFixed(2)} m on, ` +
          `${Math.hypot(atShutter.x - still.x, atShutter.z - still.z).toFixed(2)} m since the aim`,
      )
    }
    await letThemWalk()

    // --- The digging pair at its pit (work-order 1125) ------------------------
    // The measurements above say WHERE the two stand; this is the one picture
    // that says what the player sees of it. The pair is caught while both are
    // really at the stroke, the settlement is held still only once the moment
    // exists, and the lens is aimed at the hole they share.
    const digging = await page
      .waitForFunction(
        () => {
          const e = window.__placeErrands()
          const pits = new Map()
          for (const v of e.villagers) {
            if (!v.digging || v.work?.siteIndex == null) continue
            pits.set(v.work.siteIndex, [...(pits.get(v.work.siteIndex) ?? []), { x: v.x, z: v.z }])
          }
          for (const [siteIndex, pair] of pits) {
            if (pair.length !== 2) continue
            return { siteIndex, site: e.geography.digSites[siteIndex], pair }
          }
          return null
        },
        null,
        { timeout: 40000 },
      )
      .then((h) => h.jsonValue())
      .catch(() => null)
    check('a full digging pair stands at one pit for the shutter (work-order 1125)', !!digging, JSON.stringify(digging))
    if (digging) {
      await holdStill()
      // Far enough back and tilted down enough that the full-grown spoil mound
      // beside the pit cannot stand in front of the two men.
      const lens = await placeCamera(digging.site, 6.5, -0.26)
      check(
        'and the ground takes a lens with a clear line to their pit',
        !!lens,
        lens ? `bearing ${lens.bearing.toFixed(2)} rad` : 'all 12 bearings refused or blocked',
      )
      if (lens) {
        await nextFrames(3)
        // BOTH MEN ARE STILL AT THE HOLE AT THE SHUTTER. A pair whose bout ended
        // between the aim and the exposure leaves a picture of bare earth, and
        // the frame's own subject test cannot tell the difference.
        const held = await page.evaluate((at) => {
          const e = window.__placeErrands()
          // The bout, not the pose: a body the rim test has already dropped is
          // exactly the one a picture of untouched ground would contain.
          const still = e.villagers.filter((v) => v.work?.siteIndex === at && v.work.phase === 'dig' && v.work.arrived)
          const site = e.geography.digSites[at]
          const from = still.map((v) => ({ x: v.x - site.x, z: v.z - site.z }))
          const span = from.length === 2 ? Math.hypot(from[0].x - from[1].x, from[0].z - from[1].z) : null
          return {
            count: still.length,
            striking: still.filter((v) => v.digging).length,
            away: from.map((d) => Math.hypot(d.x, d.z)),
            span,
            opposed: from.length === 2 ? from[0].x * from[1].x + from[0].z * from[1].z < 0 : false,
            offLine: span ? Math.abs(from[0].x * from[1].z - from[0].z * from[1].x) / span : null,
          }
        }, digging.siteIndex)
        check(
          'and both are still at the stroke, on opposite sides of the hole',
          held.count === 2 && held.striking === 2 && held.away.every((d) => d <= rimLimit)
            && held.opposed && held.span > balanceRim.digStandDistance,
          JSON.stringify(held),
        )
        await frame('1125-dig-pair-at-the-working-rim', {
          local: { x: digging.site.x, y: 0.9, z: digging.site.z },
          label: 'the two village adults digging one pit from opposite sides of its rim, the hole between them',
        })
      }
      await letThemWalk()
    }

    // --- The river itself (work-order 482) ------------------------------------
    // Two things only the live scene can settle: that the water is DRAWN in the
    // settlement rather than painted into the surroundings, and that its
    // direction is legible from the bank. The second is measured, not assumed —
    // the foam the player watches is real geometry, so the check reads the
    // positions of the very patches the picture shows and asks which way they
    // went. The whole UPSTREAM/DOWNSTREAM teaching hangs on that reading.
    river = await page.evaluate(() => (window.__placeRiver ? window.__placeRiver() : null))
    check(
      'the village draws its river in the SCENE, on its own ground',
      !!river && river.riverId === 'niger' && river.distance > 28,
      river ? `${river.riverId}, waterline ${river.distance.toFixed(1)} m out` : 'no __placeRiver',
    )
    if (river) {
      const drift = await page.evaluate(() => window.__placeRiver().flecks)
      await nextFrames(24)
      const drifted = await page.evaluate(() => window.__placeRiver().flecks)
      let forward = 0
      let backward = 0
      let moved = 0
      for (let i = 0; i < Math.min(drift.length, drifted.length); i++) {
        const along =
          (drifted[i].x - drift[i].x) * river.downstream.x + (drifted[i].z - drift[i].z) * river.downstream.z
        // A patch that reached the end of the drawn stretch re-enters upstream;
        // that is a jump of the whole span, not a current running backwards.
        if (along < -1) continue
        if (Math.abs(along) < 1e-4) continue
        moved++
        if (along > 0) forward++
        else backward++
      }
      check(
        'the current RUNS: the foam on it travels downstream, none of it back',
        moved >= 3 && backward === 0 && forward === moved,
        `${forward} of ${moved} moving patches went downstream, ${backward} against it`,
      )

      // Stand at the bank looking out over the water, and photograph a patch of
      // foam the standpoint can actually SEE — so the frame's subject IS the
      // thing that showed the direction.
      //
      // NEAR IS NOT THE SAME AS IN THE PICTURE (red of 18.09.2026, three times
      // on WebGPU: "off the right edge", then "off the bottom edge"). The flecks
      // lie in a long band ALONG the river, so the one nearest the bank spot can
      // sit far downstream or steeply below the eye, while the camera keeps
      // looking straight out along the bank normal. Which fleck drifts nearest
      // at the shutter is chance, which is why this passed for weeks and then
      // failed. Nothing short of the real projection settles it, so this asks the
      // place camera itself, with the SAME matrix math the shutter judges a
      // `local` subject with (scripts/verify/frameSubject.mjs), and keeps the
      // fleck that sits well inside the picture; the probe itself does not move
      // the camera.
      //
      // OFF THE FOAM (red of 01.10.2026, every WebGPU pass): `river.bank` is the
      // middle of the children's stretch, ~28 m upstream since 0bd2d2992, while
      // the foam drifts in a RIVER_DRIFT_SPAN band centred where the bank normal
      // runs through the village centre. Measured at the shutter: all sixteen
      // patches projected at ndc x 2-11, `aim` came back null and the fallback
      // subject sat below the frame. So the photograph slides along the same
      // stand line to the middle of that band, and the seam reading gets the
      // children's spot back afterwards.
      const standAt = (r, along) =>
        page.evaluate(
          ([r, along]) => {
            const p = window.__placePlayer
            const shift = r.bank.x * r.downstream.x + r.bank.z * r.downstream.z - along
            p.x = r.bank.x - r.downstream.x * shift - r.normal.x * 1.4
            p.z = r.bank.z - r.downstream.z * shift - r.normal.z * 1.4
            p.yaw = Math.atan2(-r.normal.x, -r.normal.z)
            p.pitch = -0.16
          },
          [r, along],
        )
      const bankAlong = river.bank.x * river.downstream.x + river.bank.z * river.downstream.z
      await standAt(river, 0)
      // The matrices follow the pose only on the next drawn frames; projecting
      // before that would aim at where the camera USED to look. The pipeline
      // wait the shutter runs anyway is run HERE, before the aim, so the time
      // between choosing the patch and opening the shutter is as short as the
      // shutter itself allows.
      await nextFrames(6)
      await awaitPlaceDrawn('482-village-river-bank aim')
      // THE AIM RACES ITS OWN SUBJECT (point 1121, red of 14.09.2026 on WebGL 2:
      // "off the right edge"). The foam drifts with the current — that is what
      // the check above measures — so a patch chosen while it is in the picture
      // can have ridden out of it by the time the shutter opens, and on a slower
      // lane the frames in between cost more wall time. So the patch is chosen
      // for where it WILL be as well: it must sit inside the picture now AND
      // `AIM_LEAD_M` metres further downstream, without re-entering upstream in
      // between. After the shutter the SAME patch is re-read, and the frame only
      // counts when the foam is still in the picture it was declared for — an
      // empty river gives no aim and fails, never a picture of plain water.
      const AIM_LEAD_M = 6
      const aimRead = (arg) => {
        const cam = window.__placeCamera
        const p = window.__placePlayer
        const r = window.__placeRiver()
        if (!cam || !cam.projectionMatrix || !cam.matrixWorldInverse) return null
        const apply = (e, v) =>
          [0, 1, 2, 3].map((i) => e[i] * v[0] + e[i + 4] * v[1] + e[i + 8] * v[2] + e[i + 12] * v[3])
        const ndcOf = (x, y, z) => {
          const eye = apply(cam.matrixWorldInverse.elements, [x, y, z, 1])
          const clip = apply(cam.projectionMatrix.elements, eye)
          if (!(clip[3] > 0)) return null
          return { x: clip[0] / clip[3], y: clip[1] / clip[3], z: clip[2] / clip[3] }
        }
        // The subject is declared 15 cm above the patch, so that is the point
        // that has to be in the picture.
        const inside = (x, y, z, rim) => {
          const ndc = ndcOf(x, y + 0.15, z)
          return !!ndc && ndc.z < 1 && Math.abs(ndc.x) <= rim && Math.abs(ndc.y) <= rim ? ndc : null
        }
        if (arg.index != null) {
          // The re-read at the shutter: where the chosen patch has drifted to.
          const f = r.flecks[arg.index]
          const ndc = f ? inside(f.x, f.y, f.z, 1) : null
          return { inPicture: !!ndc, ndc, driftedM: r.flecksDrift - arg.drift }
        }
        let best = null
        let bestScore = Infinity
        r.flecks.forEach((f, index) => {
          // Along the drift band, centred where the bank normal runs through the
          // village (src/render/placeRiver.ts fleckPosition): a patch that would
          // reach the band's end within the lead re-enters upstream, out of shot.
          const along = f.x * r.downstream.x + f.z * r.downstream.z
          if (along + arg.lead > arg.span / 2 - 0.5) return
          // On screen at all — and the score below then pulls the choice toward
          // the middle, so a patch at the very rim only ever wins when the
          // picture holds nothing better.
          const ndc = inside(f.x, f.y, f.z, 0.9)
          if (!ndc) return
          const ahead = { x: f.x + r.downstream.x * arg.lead, z: f.z + r.downstream.z * arg.lead }
          if (!inside(ahead.x, f.y, ahead.z, 0.9)) return
          // Centring weighs most, and distance adds 0.002 per metre to every
          // score, so of two near-equally centred patches the nearer wins: a
          // patch dead ahead 200 m downstream reads as water, not as the foam at
          // this bank.
          const score = Math.hypot(ndc.x, ndc.y) + Math.hypot(f.x - p.x, f.z - p.z) * 0.002
          if (score < bestScore) {
            bestScore = score
            best = { index, x: f.x, y: f.y, z: f.z, drift: r.flecksDrift }
          }
        })
        return best
      }
      // span: RIVER_DRIFT_SPAN in src/render/placeRiver.ts (a .mjs cannot import it).
      const aim = await page.evaluate(aimRead, { lead: AIM_LEAD_M, span: 40 })
      check(
        'the river-bank frame finds a foam patch that stays in the picture until the shutter',
        !!aim,
        aim ? `patch ${aim.index} at ${aim.x.toFixed(1)}, ${aim.z.toFixed(1)}` : 'no patch in the picture now and 6 m downstream',
      )
      // THE AIM IS TAKEN AGAIN AT THE SHUTTER (point 1456): the readiness wait
      // inside the shutter ran long enough under load for the first patch to
      // ride 13 m, past its lead. The camera stands still, so the patch chosen
      // right before the exposure is the one the picture holds.
      let atShutter = null
      const shot = await frame('482-village-river-bank', {
        local: aim ? { x: aim.x, y: aim.y + 0.15, z: aim.z } : { x: river.bank.x, y: 0.4, z: river.bank.z },
        label: 'the river bank, with the foam riding the current',
      }, {
        beforeCapture: async () => {
          atShutter = await page.evaluate(aimRead, { lead: AIM_LEAD_M, span: 40 })
        },
      })
      if (aim && shot) {
        const after = atShutter ? await page.evaluate(aimRead, { index: atShutter.index, drift: atShutter.drift }) : null
        // The drift phase only grows, so a drift within the validated lead means
        // the patch rode a straight stretch whose both ends were checked inside
        // the (convex) frustum, without wrapping upstream: it was in the picture
        // at the shutter too. A larger drift proves nothing and fails.
        const withinLead = !!after && after.driftedM >= 0 && after.driftedM <= AIM_LEAD_M
        check(
          'the river-bank frame: the foam it was aimed at is still in the picture after the shutter',
          !!after && after.inPicture && withinLead,
          !atShutter
            ? 'no patch in the picture and 6 m downstream at the shutter'
            : after
            ? `patch ${atShutter.index}: drifted ${after.driftedM.toFixed(2)} m (lead ${AIM_LEAD_M} m)` +
                (after.ndc ? `, ndc ${after.ndc.x.toFixed(2)}, ${after.ndc.y.toFixed(2)}` : ', out of the picture')
            : 'no reading',
        )
      }
      await standAt(river, bankAlong)
      await nextFrames(6)

      // --- No seam where the drawn water hands over to the panorama (525) ----
      // From this same spot the two halves of the river meet: the surface drawn
      // on the settlement's own ground, and — past the ground plate's rim — the
      // §2.5 panorama continuing the same Niger. They used to meet along a
      // perfectly straight line across the whole picture, a bright teal band
      // against a duller, greyer one, because each was shaded by its own
      // material. They read ONE description now (src/render/waterAppearance.ts),
      // and this is the reading a human makes of that: sample narrow vertical
      // strips ACROSS the rim and compare the water just above it with the water
      // just below.
      //
      // The reading has to survive the water's own pattern, which fights back in
      // two directions. Across the frame, each row is the median over strips so
      // a foam patch or a rock cannot dominate it. Down the frame, average each
      // row over the drift phases, then estimate the tone under the remaining
      // bright streaks on each side. Compare those tones at the same row: the
      // sky reflection already makes water brighter at a grazing angle.
      const RIM_STEP_LIMIT = 12
      // Drift phases in metres: twelve over 44 m, wider than the streaks (STREAK_ALONG).
      const RIM_PHASES = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44]
      // The strips are chosen from the blockers read HERE and judged on pictures
      // taken later; a speech label that walks into a strip between the two reads
      // a villager as a seam, and how far it walks depends on the frame rate. So
      // village life is held still from this read through the last capture
      // (point 642). The captures sample the moving water across drift phases.
      await page.evaluate(() => window.__placeFreezeLife?.(true))
      // The lines are aimed at the handover itself — the drawn surface's far
      // edge — along the camera's own forward line (scripts/verify/rimSeam.mjs).
      const camAt = await page.evaluate(() => ({ x: window.__placeCamera.position.x, z: window.__placeCamera.position.z }))
      const lines = river.reach > 0 ? rimSeamPoints(river, camAt) : null
      const seam = await page.evaluate(({ lines }) => {
        const cam = window.__placeCamera
        const apply = (e, v) => [0, 1, 2, 3].map((i) => e[i] * v[0] + e[i + 4] * v[1] + e[i + 8] * v[2] + e[i + 12] * v[3])
        const project = (x, y, z) => {
          const eye = apply(cam.matrixWorldInverse.elements, [x, y, z, 1])
          const clip = apply(cam.projectionMatrix.elements, eye)
          const w = clip[3]
          if (!(w > 0)) return null
          return { x: ((clip[0] / w) * 0.5 + 0.5) * window.innerWidth, y: (0.5 - (clip[1] / w) * 0.5) * window.innerHeight }
        }
        if (!lines) return null
        // The handover zone, bounded by geometry rather than guessed: from the
        // drawn surface's far edge (where the panorama's water takes over) out
        // across the panorama's tucked rim. Plus the line three metres out from
        // the waterline, where the shore froth ends — the near band stops there
        // rather than measuring froth.
        const far = project(lines.far.x, lines.far.y, lines.far.z)
        const top = project(lines.top.x, lines.top.y, lines.top.z)
        const bottom = project(lines.bottom.x, lines.bottom.y, lines.bottom.z)
        const froth = project(lines.froth.x, lines.froth.y, lines.froth.z)
        // Everything on screen that is NOT the picture.
        const blockers = []
        for (const el of document.body.querySelectorAll('*')) {
          if (el.tagName === 'CANVAS' || el.children.length > 0) continue
          const b = el.getBoundingClientRect()
          if (b.width < 2 || b.height < 2) continue
          if (b.width * b.height > window.innerWidth * window.innerHeight * 0.4) continue
          const st = getComputedStyle(el)
          if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) continue
          blockers.push({ x0: b.left, x1: b.right, y0: b.top, y1: b.bottom })
        }
        return { far, top, bottom, froth, blockers, w: window.innerWidth }
      }, { lines })
      if (!seam || !seam.far || !seam.top || !seam.bottom || !seam.froth) {
        await page.evaluate(() => window.__placeFreezeLife?.(false))
        check('the river’s rim is in the picture to measure (work-order 525)', false, JSON.stringify(seam))
      } else {
        const MARGIN = 6 // clearance kept from the handover zone
        const HALF = 6 // strip half-width, in CSS pixels
        const pick = (xs, at) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * at))]
        const readings = []
        // The near band carries the drifting streaks, the far sheet their mean
        // (waterAppearance.ts), so one capture's step follows the pattern's phase:
        // measured 0.2-16/255 across pinned drift phases, sign included. Compare
        // the phase MEAN instead: pin the drift to RIM_PHASES spread over the
        // streaks and average each band across them (work-order 568).
        for (let pass = 0; pass < RIM_PHASES.length; pass++) {
          await page.evaluate(async (d) => {
            const m = await import('/src/render/waterAppearance.ts')
            m.riverDrift.value = d
          }, RIM_PHASES[pass])
          await nextFrames(2)
          const shot = await capturePixels(page, 'river rim colour step')
          const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true })
          const scale = info.width / seam.w
          const yTop = Math.round(seam.top.y * scale)
          const yBottom = Math.round(seam.bottom.y * scale)
          // Each band spans its own rows: the near one out to the froth line, the
          // far one the same metres of water past the zone (rimSeam.mjs), which
          // the horizon compresses into fewer rows.
          // Neither band crosses its projected bound (froth line, far shore) or
          // the frame edge; a band squeezed below BAND_ROWS_MIN VISIBLE rows fails
          // the reading instead of being stretched into froth or shore.
          const depth = Math.min(140, Math.round(seam.froth.y * scale) - MARGIN - (yBottom + MARGIN))
          const farDepth = Math.min(140, yTop - MARGIN - Math.round(seam.far.y * scale))
          const y0 = Math.max(0, yTop - MARGIN - Math.max(0, farDepth))
          const y1 = Math.min(info.height - 1, yBottom + MARGIN + Math.max(0, depth))
          const strips = []
          for (let i = 1; i <= 14; i++) {
            const cx = (i / 15) * seam.w
            const covered = seam.blockers.some(
              (b) => b.x1 > cx - HALF && b.x0 < cx + HALF && b.y1 > y0 / scale && b.y0 < y1 / scale,
            )
            if (!covered) strips.push(Math.round(cx * scale))
          }
          const half = Math.max(1, Math.round(HALF * scale))
          const rows = []
          for (let y = y0; y <= y1; y++) {
            const perStrip = strips.map((cx) => {
              const acc = [0, 0, 0]
              let n = 0
              for (let x = Math.max(0, cx - half); x <= Math.min(info.width - 1, cx + half); x++) {
                const i = (y * info.width + x) * info.channels
                acc[0] += data[i]
                acc[1] += data[i + 1]
                acc[2] += data[i + 2]
                n++
              }
              return acc.map((v) => v / n)
            })
            rows.push([0, 1, 2].map((k) => pick(perStrip.map((c) => c[k]), 0.5)))
          }
          const bands = {
            far: rows.slice(0, Math.max(0, yTop - MARGIN - y0 + 1)),
            near: rows.slice(Math.max(0, yBottom + MARGIN - y0)),
            zone: rows.slice(Math.max(0, yTop - y0), Math.max(0, yBottom - y0 + 1)),
          }
          const enough = strips.length >= 6 && bands.far.length >= BAND_ROWS_MIN && bands.near.length >= BAND_ROWS_MIN && bands.zone.length > 0
          readings.push({ strips: strips.length, bands, enough })
          // Per-run inputs the seed does not pin (work-order 568): one JSON line
          // per capture, so a green and a red run can be compared.
          if (process.env.RIM_INPUTS_DUMP) {
            const inputs = await page.evaluate(() => {
              const cam = window.__placeCamera
              const fog = window.__placeScene?.fog
              const { fireBlaze, ...season } = window.__placeSeason?.() ?? {}
              return {
                day: window.__game.getState().day,
                season,
                fog: fog ? { color: fog.color?.getHexString?.(), near: fog.near, far: fog.far } : null,
                cam: { p: cam.position.toArray().map((v) => +v.toFixed(3)), q: cam.quaternion.toArray().map((v) => +v.toFixed(4)) },
                vp: [window.innerWidth, window.innerHeight, window.devicePixelRatio],
                t: performance.now(),
                drift: window.__placeRiver?.()?.drift,
              }
            })
            const tones = enough ? rimColorSteps([bands], MARGIN) : null
            appendFileSync(process.env.RIM_INPUTS_DUMP, JSON.stringify({ gl: VERIFY_GL ?? 'webgpu', pass, inputs, seam, y: [y0, yTop, yBottom, y1], strips, tones, bands }) + '\n')
          }
        }
        await page.evaluate(() => window.__placeFreezeLife?.(false))
        const say = (c) => c.map((v) => v.toFixed(0)).join('/')
        const tones = readings.every((r) => r.enough) ? rimColorSteps(readings.map((r) => r.bands), MARGIN) : null
        const sample = readings.find((r) => !r.enough) ?? readings[0]
        const coverage = `${sample.strips} clear strips · ${sample.bands.far.length}/${sample.bands.near.length} far/near rows · ${sample.bands.zone.length} rim rows`
        check(
          `the water beyond the plate’s rim is the SAME water as the water at the bank (≤ ${RIM_STEP_LIMIT}/255 per channel)`,
          tones != null && tones.step <= RIM_STEP_LIMIT,
          tones
            ? `${coverage} · far ${say(tones.far)} against near ${say(tones.near)} at the rim over ${readings.length} drift phases · step ${tones.step.toFixed(1)}`
            : coverage,
        )
        check(
          'and the handover zone itself carries neither band’s edge — no line at the rim',
          tones != null && tones.zoneStep <= RIM_STEP_LIMIT,
          tones ? `rim deviation ${tones.zoneStep.toFixed(1)} over ${readings.length} drift phases` : coverage,
        )
      }
    }
  }
  await page.evaluate(() => window.__game.getState().leavePlace())
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  // Wait for the travel scene's water to be MOUNTED before asking it anything —
  // the condition, not a wall-clock guess.
  await page.waitForFunction(() => !!window.__rivers, null, { timeout: 30000 }).catch(() => {})

  // --- The same river, the same side, in the OTHER view (work-order 482) ------
  // Asked of the DRAWN course, not of the model both views were built from: the
  // bird's-eye ribbon's own vertices decide where the water lies from the
  // village, and that bearing has to be the bearing the settlement's bank is on.
  if (river) {
    const overhead = await page.evaluate(() => {
      const s = window.__game.getState()
      // leavePlace sets the traveller exactly one exit offset south of the
      // village, so the village's own world position follows from it.
      const village = { x: s.pos.x, z: s.pos.z - (window.__balance.placeEnterRadius + 0.5) }
      const scene = window.__scenePass?.scene
      if (!scene) return null
      let ribbon = null
      scene.traverse((o) => {
        if (o.name === 'rivers-ribbon') ribbon = o
      })
      if (!ribbon) return null
      const p = ribbon.geometry.getAttribute('position')
      let best = Infinity
      let bx = 0
      let bz = 0
      for (let i = 0; i < p.count; i++) {
        const dx = p.getX(i) - village.x
        const dz = p.getZ(i) - village.z
        const d = dx * dx + dz * dz
        if (d < best) {
          best = d
          bx = dx
          bz = dz
        }
      }
      return { bearing: Math.atan2(bz, bx), distance: Math.sqrt(best) }
    })
    check('the bird’s-eye view draws the Niger past the village', !!overhead && overhead.distance < 8, JSON.stringify(overhead))
    if (overhead) {
      const bankBearing = Math.atan2(river.normal.z, river.normal.x)
      let delta = Math.abs(overhead.bearing - bankBearing) % (Math.PI * 2)
      if (delta > Math.PI) delta = Math.PI * 2 - delta
      check(
        'and the settlement puts its bank on the SAME side of the village',
        delta < 0.4,
        `${((overhead.bearing * 180) / Math.PI).toFixed(0)}° drawn overhead against ${((bankBearing * 180) / Math.PI).toFixed(0)}° at the bank`,
      )
    }
  }

  // The shared excavation picture has its own measured composition, within the
  // same adult-errands run. DIG_PICTURE's seed puts a store pit and patch 9-14 m
  // apart with an open standing view (the layout unit test pins both the view and crossing).
  //
  // IT ASKS THE BUILD WHETHER IT CAN BE PHOTOGRAPHED AT ALL. The baseline
  // classifier (run by hand since point 1135) runs THIS suite file against the
  // PRE-CHANGE app, which has no
  // durable dig record — and an unguarded call to it threw an uncaught
  // TypeError that killed the whole baseline run after 225 of 274 checks, twice
  // (measured 14.09.2026). A died baseline yields no verdict, so every red of
  // this suite then defaults to "real regression" and the point is held by a
  // crash rather than by evidence. Skipping the block instead leaves the other
  // 225 checks classifiable, which is the entire purpose of the baseline lane.
  // ONLY THE BASELINE LANE MAY STAND THE BLOCK DOWN. The exemption exists for
  // the PRE-change app, which has no durable dig record; on the candidate the
  // same missing capability IS the regression this block is here to catch, and
  // a silent SKIP would report it as green (cross-vendor review of
  // 23495d5, 14.09.2026). `baseline-classify.mjs` sets the marker when it spawns
  // the suite inside the baseline checkout, and nothing else sets it.
  const baselineLane = onBaselineLane(process.env)
  const digPictureSupported = await page.evaluate(
    () => typeof window.__game.getState().recordVillageDig === 'function',
  )
  if (!digPictureSupported && baselineLane) {
    console.log('  SKIP  the excavation picture — this BASELINE build has no durable dig record to pose it from')
  }
  if (!digPictureSupported && !baselineLane) {
    check(
      'the build carries the durable dig record the excavation picture is posed from',
      false,
      'window.__game.getState().recordVillageDig is not a function, and this is not the baseline lane',
    )
  }
  if (digPictureSupported) {
  const digPictureSaved = await page.evaluate(() => {
    const g = window.__game.getState()
    const saved = { seed: g.seed, progress: g.villageDigProgress, conceptLabels: window.__ui.getState().speechConceptLabels,
      interval: window.__balance.villageLife.adultErrands.intervalSeconds }
    if (g.placeId) g.leavePlace()
    return saved
  })
  await page.waitForFunction(digPictureUnmounted, null, { timeout: 30000 })
  try {
    await page.evaluate(({ placeId, seed }) => {
      window.__ui.getState().setSpeechConceptLabels(false)
      window.__game.setState({ seed })
      // Load finished bouts through the durable game path. A single accelerated
      // three-second bout is only six worker-seconds, not the full 18 required
      // for a 0.54 m mound. Both the drawn meshes and live ground read this save.
      window.__game.getState().recordVillageDig(placeId, [
        { dug: 18, strikes: 12, completed: true }, { dug: 18, strikes: 12, completed: true },
      ])
      window.__balance.villageLife.adultErrands.intervalSeconds = 10000
      window.__game.getState().enterPlace(placeId)
    }, DIG_PICTURE)
    const mounted = await page.waitForFunction(() => window.__placeWalkers?.sample && window.__placeErrands,
      null, { timeout: 40000 }).then(() => true).catch(() => false)
    check('the composed excavation village mounts with a sampled inhabitant', mounted)
    // The route step reads the layout hook, which mounts in its own effect.
    const layoutReady = mounted && await page.waitForFunction(() => !!window.__placeLayout?.digSites,
      null, { timeout: 20000 }).then(() => true).catch(() => false)
    if (mounted) check('the excavation village exposes its layout for the dig picture', layoutReady)
    if (layoutReady) {
      const sites = await page.evaluate(() => window.__placeErrands().geography.digSites)
      const view = digPictureView(sites)
      check('the excavation picture has two distinct nearby sites', !!view, JSON.stringify(sites))
      if (view) {
        await page.evaluate((view) => {
          Object.assign(window.__placePlayer, view)
          window.__game.getState().setJournalOpen(false)
          window.__speech?.clear()
        }, view)
        await nextFrames(6)
        const route = await page.evaluate(async () => {
          const { digLocalToWorld, spoilOffset, placeGroundHeight } = await import('/src/scenes/place/placeGround.ts')
          const layout = window.__placeLayout
          const site = layout?.digSites.find((s) => s.kind === 'patch')
          // A null place means the picture stand lies past the settlement's edge.
          if (!site) return { error: 'no patch dig site', place: window.__game.getState().placeId, kinds: layout?.digSites.map((s) => s.kind) ?? null }
          const start = digLocalToWorld(site, spoilOffset(site), -1.6)
          const end = digLocalToWorld(site, spoilOffset(site), 1.6)
          const ground = { bank: layout.bank, sites: layout.digSites, progress: window.__placeErrands().digProgress, rocks: layout.rocks }
          const height = placeGroundHeight(ground, start.x, start.z)
          if (Math.abs(height) > 0.001) return { error: 'start is not flat', height, start }
          return { who: 0, start, end }
        })
        check('the spoil crossing starts on flat ground', !route.error, JSON.stringify(route))
        if (!route.error) await captureSpoilWalk(page, check, frame, nextFrames, route)
      }
    }
  } finally {
    await page.evaluate(() => window.__game.getState().leavePlace())
    await page.waitForFunction(digPictureUnmounted, null, { timeout: 30000 })
    await page.evaluate((saved) => {
      window.__game.setState({ seed: saved.seed, villageDigProgress: saved.progress })
      window.__ui.getState().setSpeechConceptLabels(saved.conceptLabels)
      window.__balance.villageLife.adultErrands.intervalSeconds = saved.interval
    }, digPictureSaved)
  }
  }

}

await finishPolishSuite()
