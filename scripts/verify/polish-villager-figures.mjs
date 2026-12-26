// Headless polish verification for villager figures, their work and their dress.
// Dev server only. The shared harness boots a fresh page for this theme.
import { assertBackend, VERIFY_GL } from './_browser.mjs'
import { capturePixels } from './frameSubject.mjs'
import sharp from 'sharp'
import { appendFileSync, mkdirSync } from 'node:fs'
import { BASE, OUT, section, check, page, frame, nextFrames, stepUntil, goToPlace, finishPolishSuite, awaitPlaceDrawn } from './_polish.mjs'
import { ROW_STAGING, restageReason } from './rowStaging.mjs'
import { overheadCamera, OVERHEAD_PITCH_DEG, GARMENT_REPORT, garmentFigureSubject } from './garmentOverhead.mjs'
import { VERIFY_SEED } from './verify-seed.mjs'
import { probeCarriedJar, showCarriedJarMeshes, castCarriedJarShadow, countChangedPixels, judgeCarriedJar } from './carriedJar.mjs'
import { findBundleKneel, findHeadCarrier, findMidStride, holdWalkerFrame } from './walkerShutter.mjs'

// THE WATER CARRIER'S JAR, AS DRAWN, FOR THE WHOLE ERRAND. The user watched a
// Bambara carrier walk to the river with empty hands, bend into the water,
// walk back with nothing on his head, and a full jar appear on the stand. Every
// check above read the errand's `carry` field or probed an assumed point over
// his head. This block asks the picture: in each phase — walking out, filling,
// walking back — the jar group of THAT carrier is projected through the live
// camera, and the pixels inside that projection must change when only its own
// meshes are hidden (scripts/verify/carriedJar.mjs). Both figure bodies: the
// skinned body (as mounted, and after its rig is rebuilt in place) and the low
// preset's primitive one.
if (section('water-jar-carried')) {
  const freezeLife = (on) => page.evaluate((v) => window.__placeFreezeLife?.(v), on)
  const shotName = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  await page.evaluate(() => {
    const e = window.__balance.villageLife.adultErrands
    e.intervalSeconds = 0.8
    e.dwellSeconds = 1
    e.digSeconds = 3
    // the shipped pace, for the jar-lift capture below (point 1425)
    window.__jarLiftShippedPace ??= e.pace
    e.pace = 6
    e.villagerCount = 10
  })
  await goToPlace('bambara-village')
  const live = await page.evaluate(() => !!window.__placeErrands)
  check('water jar: the Bambara village publishes its errands', live)

  // Rawness of a clip: decoded once per exposure, RGBA.
  const rawOf = async (buf) => {
    const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true })
    return { data, channels: info.channels }
  }
  // The jar's own pixels: the projected rectangle exposed with and without its
  // meshes, life frozen so nothing else moves between the two.
  const jarPixels = async (who, name, rect) => {
    const clip = { x: rect.x, y: rect.y, width: Math.max(1, rect.width), height: Math.max(1, rect.height) }
    await page.evaluate(castCarriedJarShadow, { who, name, on: false })
    await nextFrames(8)
    const shown = await rawOf(await capturePixels(page, `${name} shown`, { clip }))
    await page.evaluate(showCarriedJarMeshes, { who, name, on: false })
    await nextFrames(8)
    const hidden = await rawOf(await capturePixels(page, `${name} hidden`, { clip }))
    await page.evaluate(showCarriedJarMeshes, { who, name, on: true })
    await page.evaluate(castCarriedJarShadow, { who, name, on: true })
    await nextFrames(4)
    return countChangedPixels(shown.data, hidden.data, shown.channels)
  }
  // The village's ONE water jar (work-order 1695): how many are drawn, and
  // whether it is at the stand or with somebody.
  const jarReading = () => page.evaluate(() => {
    const shown = []
    window.__placeScene.traverse((o) => {
      if (!/^(stand-jar|stand-jar-empty|carried-jar-(empty|full))$/.test(o.name)) return
      for (let p = o; p; p = p.parent) if (!p.visible) return
      shown.push(o.name)
    })
    return shown
  })
  // A lens beside the jar, on the first bearing the ground accepts and from
  // which the jar's pixels are really there.
  const photographJar = async (who, name, phase, body, label) => {
    const first = await page.evaluate(probeCarriedJar, { who, name })
    if (!first.found) return { verdict: judgeCarriedJar(first, 0), probe: first, tried: 0 }
    let best = { verdict: judgeCarriedJar(first, 0), probe: first, tried: 0 }
    let tried = 0
    for (const dist of [3, 4.5]) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const placed = await page.evaluate(([c, a, dist, margin]) => {
        const cx = c.x + Math.sin(a) * dist
        const cz = c.z + Math.cos(a) * dist
        const inward = Math.hypot(cx, cz) <= Math.hypot(c.x, c.z)
        const edge = window.__placeBoundaryRadius(Math.atan2(cz, cx))
        if (!inward && (edge == null || Math.hypot(cx, cz) > edge - margin)) return null
        const p = window.__placePlayer
        p.x = cx
        p.z = cz
        p.yaw = Math.atan2(-(c.x - p.x), -(c.z - p.z))
        p.pitch = Math.atan2(c.y - 1.6, dist)
        return { x: cx, z: cz }
      }, [first.center, a, dist, 8])
      if (!placed) continue
      tried++
      await nextFrames(3)
      const drift = await page.evaluate((w) => Math.hypot(window.__placePlayer.x - w.x, window.__placePlayer.z - w.z), placed)
      if (drift > 0.4) continue
      await awaitPlaceDrawn(`water jar ${phase}`)
      const probe = await page.evaluate(probeCarriedJar, { who, name })
      if (!probe.rect) continue
      const changed = await jarPixels(who, name, probe.rect)
      const verdict = judgeCarriedJar(probe, changed)
      best = { verdict, probe, tried }
      if (verdict.ok) {
        await frame(shotName(`1376-water-carrier-${phase}-${body}`), {
          local: probe.center,
          label: label,
        })
        return best
      }
    }
    return best
  }
  const PHASES = [
    { phase: 'walk-out', name: 'carried-jar-empty', label: 'the water carrier walking to the river with the EMPTY jar in his hand' },
    { phase: 'fill', name: 'carried-jar-empty', label: 'the water carrier at the bank dipping the same jar into the river' },
    { phase: 'walk-back', name: 'carried-jar-full', label: 'the water carrier walking back with the FULL jar on his head' },
  ]
  // Waits for the named phase of one carrier (or, for the walk-out, of any),
  // casting the water errand while none runs, and FREEZES life in the same
  // frame the phase is seen, so the exposure shows that instant.
  const awaitPhase = (phase, who) => page.waitForFunction(([phase, who]) => {
    const e = window.__placeErrands()
    const stand = e.geography.waterStand
    const vs = e.villagers
    const hit = (i) => {
      const v = vs[i]
      if (!v?.work) return false
      if (phase === 'walk-out') {
        return v.work.situation === 'water-out' && v.carry === 'emptyJar' && v.filling == null &&
          !v.work.arrived && stand && Math.hypot(v.x - stand.x, v.z - stand.z) > 2.5
      }
      if (phase === 'fill') return v.carry === 'emptyJar' && v.filling != null && v.filling > 0.3
      return v.work.situation === 'water-back' && v.carry === 'fullJar' && !v.work.arrived && v.lift >= 1 &&
        stand && Math.hypot(v.x - stand.x, v.z - stand.z) > 4
    }
    const found = who == null ? vs.findIndex((_, i) => hit(i)) : hit(who) ? who : -1
    if (found >= 0) {
      window.__placeFreezeLife(true)
      return { who: found }
    }
    if (phase === 'walk-out' && !vs.some((v) => v.work?.situation?.startsWith('water'))) {
      const now = performance.now()
      if (!(window.__jarCastAt > now - 2000)) {
        window.__jarCastAt = now
        window.__placeCastErrand('water-out')
      }
    }
    return null
  }, [phase, who], { timeout: 240000 }).then((h) => h.jsonValue()).catch(() => null)

  // Three bodies: the skinned one as the village mounted it; the same figures
  // after a preset switch REBUILDS their rig in place (medium → high changes the
  // body's radial segments) — the path on which the jars stayed on the old,
  // undrawn skeleton; and the low preset's primitive figure.
  const BODIES = [
    { body: 'skinned', level: null },
    { body: 'skinned-rebuilt', level: 'high' },
    { body: 'primitive', level: 'low' },
  ]
  for (const { body, level } of live ? BODIES : []) {
    // The rebuilt pass must really rebuild: medium first, its skeletons noted,
    // then the switch, and every skinned inhabitant must stand on a new one.
    const skeletonIds = () => page.evaluate(() => {
      const ids = []
      window.__placeScene.traverse((o) => {
        if (o.name !== 'inhabitant') return
        o.traverse((q) => { if (q.isSkinnedMesh && q.skeleton) ids.push(q.skeleton.uuid) })
      })
      return ids
    })
    let rigsBefore = null
    if (body === 'skinned-rebuilt') {
      await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
      await nextFrames(8)
      await awaitPlaceDrawn('water jar: medium preset')
      rigsBefore = new Set(await skeletonIds())
    }
    if (level) {
      await page.evaluate((l) => window.__ui.getState().setDetailLevel(l), level)
      await nextFrames(8)
      await awaitPlaceDrawn(`water jar: ${level} preset`)
    }
    if (rigsBefore) {
      const after = await skeletonIds()
      check('water jar (skinned-rebuilt body): the preset switch rebuilt every figure rig',
        rigsBefore.size > 0 && after.length > 0 && after.every((id) => !rigsBefore.has(id)),
        `${rigsBefore.size} skeletons before, ${after.length} after, ${after.filter((id) => rigsBefore.has(id)).length} kept`)
    }
    let who = null
    for (const { phase, name, label } of PHASES) {
      const at = await awaitPhase(phase, who)
      check(`water jar (${body} body): the ${phase} phase is reached`, !!at, at ? `villager ${at.who}` : 'not within 240 s')
      if (!at) break
      who = at.who
      const skinned = await page.evaluate((w) => {
        let s = false
        window.__placeScene.traverse((o) => { if (o.name === 'hand-jar-mount' && o.userData.villager === w) {
          for (let p = o; p; p = p.parent) if (p.name === 'inhabitant') p.traverse((q) => { if (q.isSkinnedMesh) s = true })
        } })
        return s
      }, who)
      const wantSkinned = body !== 'primitive'
      check(`water jar (${body} body, ${phase}): the carrier wears the ${wantSkinned ? 'skinned' : 'primitive'} body`,
        skinned === wantSkinned, `villager ${who}: ${skinned ? 'skinned' : 'primitive'} body`)
      const drawnJars = await jarReading()
      check(`water jar (${body} body, ${phase}): the village shows one water jar, the one he carries (work-order 1695)`,
        drawnJars.length === 1 && drawnJars[0] === name, drawnJars.join(', ') || 'none shown')
      const got = await photographJar(who, name, phase, body, label)
      const p = got.probe
      check(
        `water jar (${body} body): in the ${phase} phase his jar is drawn where the lens sees it`,
        got.verdict.ok,
        `${skinned ? 'skinned' : 'primitive'} body, villager ${who}: ${got.verdict.why}` +
          (p?.found ? ` — jar centre (${p.center.x.toFixed(2)}, ${p.center.y.toFixed(2)}, ${p.center.z.toFixed(2)}),` +
            ` size ${p.size.x.toFixed(2)}×${p.size.y.toFixed(2)}×${p.size.z.toFixed(2)}, world scale ${p.worldScale.toFixed(3)},` +
            ` feet ${p.feet ? `(${p.feet.x.toFixed(2)}, ${p.feet.y.toFixed(2)}, ${p.feet.z.toFixed(2)})` : '?'}, ${got.tried} placements` : ''),
      )
      if (phase === 'walk-back') {
        // The pour and the set-down (work-order 1695): his jar runs empty at the
        // table, water falling, and is the stand's again only once he lets go.
        await freezeLife(false)
        const round = await page.waitForFunction((w) => {
          const e = window.__placeErrands()
          const v = e.villagers[w]
          const st = e.geography.waterStand
          const seen = (window.__pourSeen ??= { fell: false, emptied: null })
          const gap = Math.hypot(v.x - st.x, v.z - st.z)
          if (v.work?.pouring != null && e.pourFalling) seen.fell = true
          if (v.carry === 'emptyJar' && seen.emptied === null) seen.emptied = { gap, pouring: v.work?.pouring ?? null }
          if (v.carry !== 'none') return null
          delete window.__pourSeen
          return { ...seen, gap }
        }, who, { timeout: 120000, polling: 'raf' }).then((h) => h.jsonValue()).catch(() => null)
        await nextFrames(2)
        const after = await jarReading()
        // AT THE TABLE (work-order 1405): his table spot is `waterStandReach`
        // from the stand's centre, plus his arrival reach.
        const tableReach = await page.evaluate(() => window.__balance.waterStandReach + window.__balance.waterStandTableArrivalRadius) + 0.05
        check(`water jar (${body} body): he empties the jar into the storage pot at the table and sets it back, the only jar there`,
          !!round && round.fell && round.emptied?.pouring != null && round.emptied.gap <= tableReach && round.gap <= tableReach && after.length === 1 && after[0] === 'stand-jar-empty',
          `${round ? `water fell: ${round.fell}; empty at ${round.emptied?.gap.toFixed(2)} m (pour ${round.emptied?.pouring?.toFixed(2)}), let go at ${round.gap.toFixed(2)} m from the stand` : 'jar never let go'}; then shown: ${after.join(', ') || 'none'}`)
      }
      await freezeLife(false)
    }
  }
  if (live) {
    await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
    await freezeLife(false)
  }
  // THE FULL JAR LIFTED ONTO THE HEAD (point 1425). The fill used to end with
  // the jar swapped from the hand at his hip onto his crown in one frame, the
  // steadying hand following within ~6 frames while he walked on (moving
  // capture of point 1404, frames 255-261). Now it rises over
  // waterJarLiftSeconds: one carrier, at the shipped pace, filmed from his left
  // (jar) flank by a lens held still from the lift's start, frozen at five
  // shares of the lift read from the drawn state (`lift`, 0 in the hand … 1 on
  // the head): start, ~25 %, ~50 %, ~75 % and settled on the crown.
  if (live) {
    await page.evaluate(() => { window.__balance.villageLife.adultErrands.pace = window.__jarLiftShippedPace })
    const out = await awaitPhase('walk-out', null)
    const filler = out ? await (async () => { await freezeLife(false); return awaitPhase('fill', out.who) })() : null
    check('jar lift: a water carrier reaches his fill (point 1425)', !!filler, filler ? `villager ${filler.who}` : 'not within 240 s')
    if (filler) {
      const who = filler.who
      await freezeLife(false)
      const STOPS = [
        { tag: 'start', at: 0, until: 0.12 },
        { tag: '25', at: 0.25, until: 0.4 },
        { tag: '50', at: 0.5, until: 0.65 },
        { tag: '75', at: 0.75, until: 0.9 },
        { tag: 'settled', at: 1, until: 1 },
      ]
      // the lens: placed once, at the first stop, on his left flank 4 m out and
      // a step ahead along his way, then held still for every later stop
      let lens = null
      const seen = []
      for (const [k, stop] of STOPS.entries()) {
        // Waits for this share of HIS lift (the full jar already on its way,
        // or for the settled stop: on the crown once the lift has run) and
        // freezes life in the frame it is read.
        const got = await page.waitForFunction(([w, stop, started]) => {
          const v = window.__placeErrands().villagers[w]
          if (!v || v.carry !== 'fullJar') return null
          const ok = stop.at >= 1 ? started && v.lift >= 1 : v.lift >= stop.at && v.lift < 1
          if (!ok) return null
          window.__placeFreezeLife(true)
          return { lift: v.lift, x: v.x, z: v.z, yaw: v.yaw }
        }, [who, stop, k > 0], { timeout: 60000, polling: 'raf' }).then((h) => h.jsonValue()).catch(() => null)
        check(`jar lift: the lift's ${stop.tag} stop is reached (point 1425)`, !!got && (stop.at >= 1 || got.lift <= stop.until),
          got ? `villager ${who}, lift ${got.lift.toFixed(3)} (wanted ${stop.at}…${stop.until})` : 'not within 60 s')
        if (!got) break
        if (!lens) {
          const side = got.yaw + Math.PI / 2
          lens = {
            x: got.x + Math.sin(side) * 4 + Math.sin(got.yaw) * 0.6,
            z: got.z + Math.cos(side) * 4 + Math.cos(got.yaw) * 0.6,
            yaw: side,
          }
        }
        await page.evaluate((l) => {
          const p = window.__placePlayer
          p.x = l.x
          p.z = l.z
          p.yaw = l.yaw
          p.pitch = -0.08
        }, lens)
        await nextFrames(3)
        // the jar drawn this instant: the full one, wherever the lift has it
        const probe = await page.evaluate(probeCarriedJar, { who, name: 'carried-jar-full' })
        const inView = !!probe.rect && !probe.behind
        check(`jar lift (${stop.tag}): his full jar is drawn inside the frame (point 1425)`, probe.found && probe.shown && inView,
          probe.found ? `centre (${probe.center.x.toFixed(2)}, ${probe.center.y.toFixed(2)}, ${probe.center.z.toFixed(2)}), rect ${JSON.stringify(probe.rect)}` : probe.why)
        if (probe.found && probe.shown && inView) {
          seen.push({ tag: stop.tag, lift: got.lift, y: probe.center.y, feet: probe.feet?.y ?? null,
            sx: probe.rect.x + probe.rect.width / 2, sy: probe.rect.y + probe.rect.height / 2 })
          await frame(shotName(`1425-jar-lift-${k + 1}-${stop.tag}`), {
            local: probe.center,
            label: `jar lift ${k + 1}/5 (${stop.tag}): water carrier #${who} (frame centre, lens held still on his left flank) lifting the FULL jar from his hand at the hip onto his head — lift ${(got.lift * 100).toFixed(0)} %`,
          })
        }
        await freezeLife(false)
      }
      // CONTINUOUS: across the five stops the jar's projected centre climbs the
      // frame every time, and no single step between two stops carries more
      // than half of the whole rise (a pop puts nearly all of it in one).
      const rise = seen.length === 5 ? seen[0].sy - seen[4].sy : 0
      const steps = seen.slice(1).map((s, k) => ({ up: seen[k].sy - s.sy, across: Math.abs(s.sx - seen[k].sx) }))
      check('jar lift: the jar\'s projected position rises continuously across the five stops, no step a pop (point 1425)',
        seen.length === 5 && rise > 0 && steps.every((d) => d.up > 0 && d.up <= 0.5 * rise && d.across <= 0.5 * rise),
        `${seen.length}/5 stops; ` + seen.map((s) => `${s.tag}: lift ${s.lift.toFixed(2)}, screen (${s.sx.toFixed(0)}, ${s.sy.toFixed(0)}), jar ${s.y.toFixed(2)} m`).join('; ') +
          `; rise ${rise.toFixed(0)} px, steps ${steps.map((d) => `${d.up.toFixed(0)}↑ ${d.across.toFixed(0)}↔`).join(', ')}`)
    }
    await page.evaluate(() => { window.__balance.villageLife.adultErrands.pace = 6 })
    await freezeLife(false)
  }
}

// THE CARRIER AT THE TABLE (work-order 1405). The user saw the water carrier
// set his jar down standing far off the stand, his report's hand not on the
// water, and the next empty jar appear in his hand from nothing. Since
// work-order 1695 he empties it into the storage pot and sets the one jar back. One whole
// errand is RECORDED frame by frame in the page (live, nothing frozen): where
// he stands at the set-down, where the empty jar is drawn on every frame from
// the order to his leaving the stand and again through the pour and the
// set-down, and the drawn pointing arm's line against the storage pot. Then
// further errands are held at each act for the pictures.
if (section('water-stand-table')) {
  const shotName = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  await page.evaluate(() => {
    const e = window.__balance.villageLife.adultErrands
    e.intervalSeconds = 0.8
    e.villagerCount = 10
  })
  await goToPlace('bambara-village')
  const live = await page.evaluate(() => !!window.__placeErrands?.().geography.waterStand)
  check('water stand table: the Bambara village has its water stand', live)
  if (live) {
    // The player a few metres off the stand on its landward side, inside the
    // hearing radius, so the report's gesture is made at all.
    const standView = () => page.evaluate(() => {
      const g = window.__placeErrands().geography
      const s = g.waterStand
      const f = g.waterFoot ?? { x: s.x + 1, z: s.z }
      const d = Math.hypot(f.x - s.x, f.z - s.z) || 1
      const p = window.__placePlayer
      p.x = s.x - ((f.x - s.x) / d) * 4.5
      p.z = s.z - ((f.z - s.z) / d) * 4.5
      p.yaw = Math.atan2(-(s.x - p.x), -(s.z - p.z))
      p.pitch = -0.28
      return { x: s.x, z: s.z }
    })
    const stand = await standView()
    const recorded = await page.evaluate(() => new Promise((resolve) => {
      const scene = window.__placeScene
      // the errand's one travelling jar: on the stand, or some carrier's
      const jars = []
      scene.traverse((o) => { if (/^(stand-jar-empty|carried-jar-(empty|full))$/.test(o.name)) jars.push(o) })
      const wp = (o) => { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14] } }
      // the jar's own up and front, unit length: the turn across a hand-over
      const axes = (o) => { const e = o.matrixWorld.elements; return [4, 8].map((c) => { const n = Math.hypot(e[c], e[c + 1], e[c + 2]); return [e[c] / n, e[c + 1] / n, e[c + 2] / n] }) }
      const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true }
      const rec = { who: null, samples: [], started: performance.now(), castAt: 0 }
      let inh = null
      const tick = () => {
        const now = performance.now()
        // The errand's own window runs from the carrier's order: a village
        // water errand already under way blocks the cast until it ends (measured
        // 21.12.2026 WebGL 2: carrier found after 123.9 s, the errand itself
        // ~115 s), so a single shared window timed out a whole, healthy errand.
        if (rec.who == null ? now - rec.started > 240000 : now - rec.whoAt > 240000) return resolve({ ...rec, timeout: true })
        const e = window.__placeErrands()
        const vs = e.villagers
        if (rec.who == null) {
          const k = vs.findIndex((v) => v.work?.situation === 'water-out' && v.work.phase === 'wait')
          if (k >= 0) {
            rec.who = k
            rec.whoAt = now
            scene.traverse((o) => { if (o.name === 'hand-jar-mount' && o.userData.villager === k) for (let p = o; p && !inh; p = p.parent) if (p.name === 'inhabitant') inh = p })
          } else if (!vs.some((v) => v.work?.situation?.startsWith('water')) && now - rec.castAt > 2000) {
            rec.castAt = now
            window.__placeCastErrand('water-out')
          }
          return requestAnimationFrame(tick)
        }
        const v = vs[rec.who]
        const arm = (s) => {
          const up = inh?.getObjectByName(`bone-upperArm.${s === 'left' ? 'L' : 'R'}`)
          const tip = inh?.getObjectByName(s === 'left' ? 'hand-left' : 'hand-right')
          return up && tip ? { shoulder: wp(up), hand: wp(tip) } : null
        }
        const drawn = jars.filter(shown)
        const spare = jars.find((o) => o.name === 'stand-jar-empty' && shown(o))
        const hand = jars.find((o) => o.name === 'carried-jar-empty' && o.userData.villager === rec.who && shown(o))
        rec.samples.push({
          t: now, x: v.x, z: v.z, yaw: v.yaw, phase: v.work?.phase ?? null, situation: rec.endAt ? 'ended' : v.work?.situation ?? null,
          arrived: v.work?.arrived ?? null, taking: v.work?.taking ?? null, carry: v.carry, pouring: v.work?.pouring ?? null, falling: e.pourFalling,
          jars: drawn.length, jar: drawn[0] ? { ...wp(drawn[0]), axes: axes(drawn[0]) } : null,
          spare: spare ? { ...wp(spare), axes: axes(spare) } : null,
          hand: hand ? { ...wp(hand), axes: axes(hand) } : null,
          gesture: v.gesture, arms: v.gesture?.kind || v.work?.taking != null ? { left: arm('left'), right: arm('right') } : null,
          water: e.waterPot,
        })
        // On past the errand's end while his report's gesture still runs.
        if (v.work?.situation !== 'water-back' && rec.samples.some((s) => s.situation === 'water-back')) rec.endAt ??= now
        if (rec.endAt && now - rec.endAt > 3000) return resolve(rec)
        if (!v.work && rec.samples.length > 30 && !rec.samples.some((s) => s.situation)) return resolve({ ...rec, lost: true })
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }))
    const S = recorded.samples
    // Where the errand spent its time: each situation/phase run with its seconds,
    // so a timeout names the stalled step instead of only the frame count.
    const timeline = []
    for (const s of S) {
      const key = `${s.situation ?? '-'}/${s.phase ?? '-'}`
      const last = timeline[timeline.length - 1]
      if (last?.key === key) last.until = s.t
      else timeline.push({ key, from: s.t, until: s.t, at: { x: s.x, z: s.z } })
    }
    const spent = timeline.map((r) => `${r.key} ${((r.until - r.from) / 1000).toFixed(1)}s@(${r.at.x.toFixed(1)},${r.at.z.toFixed(1)})`).join(' > ')
    check('water stand table: one whole water errand was recorded', !!recorded.who || recorded.who === 0 ? !recorded.timeout && !recorded.lost : false,
      `villager ${recorded.who}, ${S.length} frames${recorded.timeout ? ', timed out' : ''}${recorded.lost ? ', errand lost before the return' : ''}; carrier found after ${S.length ? ((S[0].t - recorded.started) / 1000).toFixed(1) : '-'}s; ${spent}`)
    const reach = await page.evaluate(() => window.__balance.waterStandReach + window.__balance.waterStandTableArrivalRadius)
    const gap = (s) => Math.hypot(s.x - stand.x, s.z - stand.z)
    // (a) The pour and the set-down: the frame he lets go of the emptied jar.
    const emptied = S.findIndex((s, k) => k > 0 && S[k - 1].carry === 'fullJar' && s.carry === 'emptyJar')
    const down = S.findIndex((s, k) => k > emptied && emptied > 0 && S[k - 1].carry === 'emptyJar' && s.carry === 'none')
    const fell = S.filter((s) => s.falling)
    check('water stand table: he empties the full jar into the storage pot and sets it down, standing at the table',
      down > emptied && emptied > 0 && gap(S[emptied]) <= reach + 0.05 && gap(S[down]) <= reach + 0.05 && fell.length > 2 && fell.every((s) => s.pouring != null),
      down > 0 ? `${gap(S[emptied]).toFixed(2)} m from the stand's centre as the jar runs empty, ${gap(S[down]).toFixed(2)} m as he lets go (table reach ${reach.toFixed(2)} m; the old waiting ring is 2.4 m); water seen falling on ${fell.length} frames, ${fell.filter((s) => s.pouring == null).length} of them outside the pour` : 'no pour and set-down seen')
    // ONE jar on every frame of the whole errand, moved by nothing faster than a
    // hand from the crown over the pot to the plank, and back where it was taken.
    const acts = S.map((s, k) => ({ s, k })).filter(({ s }) => s.phase === 'pour' || s.phase === 'place')
    const all = S.map((s, k) => ({ s, k }))
    // the whole relative turn, from the trace of the rotation between two frames
    const turnBetween = (a, b) => {
      const dot = (u, w) => u.reduce((d, c, m) => d + c * w[m], 0)
      const third = ([u, w]) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
      const trace = dot(a[0], b[0]) + dot(a[1], b[1]) + dot(third(a), third(b))
      return Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2)))
    }
    const quickest = (frames, change) => frames.reduce((m, { s, k }) => {
      const q = S[k - 1]
      if (!s.jar || !q?.jar) return m
      const by = change(s.jar, q.jar)
      const speed = by / Math.max(1e-3, (s.t - q.t) / 1000)
      return speed > m.speed ? { speed, k, by, phase: s.phase, ms: s.t - q.t } : m
    }, { speed: 0, k: -1, by: 0, phase: '-', ms: 0 })
    const travel = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
    const fastest = quickest(acts, travel)
    // and over the WHOLE errand, every hand-over and the walk included: its travel
    // at a carry walk's pace (the bound of the first steps below), and its turn:
    // body and hand together measured 8.7 rad/s, a quarter turn within one of the
    // slow headless frames (up to 90 ms) is 17, so 12 parts a swing from a snap
    const fastestAll = quickest(all, travel)
    const spunAll = quickest(all, (a, b) => turnBetween(a.axes, b.axes))
    // how the full jar stands on his head while he walks: its lean forward (+) and
    // to his left (+), in degrees
    const headed = S.filter((s) => s.phase === 'walk' && s.carry === 'fullJar' && !s.arrived && s.jar)
    const leans = headed.map((s) => [s.jar.axes[0][0] * Math.sin(s.yaw) + s.jar.axes[0][2] * Math.cos(s.yaw), s.jar.axes[0][0] * Math.cos(s.yaw) - s.jar.axes[0][2] * Math.sin(s.yaw)].map((c) => Math.asin(c) * 180 / Math.PI))
    const range = (k) => { const v = leans.map((l) => l[k]).sort((a, b) => a - b); return v.length ? `${v[0].toFixed(1)} / ${v[v.length >> 1].toFixed(1)} / ${v[v.length - 1].toFixed(1)}` : '-' }
    console.log(`note water stand table: the full jar on his head leans forward ${range(0)} deg, left ${range(1)} deg (min / median / max over ${leans.length} walking frames)`)
    const taken = S.find((s) => s.spare)?.spare
    const last = S[S.length - 1]?.jar
    const back = taken && last ? Math.hypot(taken.x - last.x, taken.y - last.y, taken.z - last.z) : Infinity
    check('water stand table: one jar the whole round, never popping, back where he took it from (work-order 1695)',
      S.every((s) => s.jars === 1) && acts.length > 20 && fastest.speed <= 4 && fastestAll.speed <= 6 && spunAll.speed <= 12 && back <= 0.005,
      `${S.filter((s) => s.jars !== 1).length} of ${S.length} frames without exactly one jar; ${acts.length} pour and set-down frames, fastest ${fastest.speed.toFixed(2)} m/s (${fastest.phase}, frame ${fastest.k}, ${fastest.by.toFixed(3)} m); whole errand: fastest ${fastestAll.speed.toFixed(2)} m/s (${fastestAll.phase}, frame ${fastestAll.k}, ${fastestAll.by.toFixed(3)} m in ${fastestAll.ms.toFixed(0)} ms), quickest turn ${spunAll.speed.toFixed(2)} rad/s (${spunAll.phase}, frame ${spunAll.k}, ${spunAll.by.toFixed(3)} rad in ${spunAll.ms.toFixed(0)} ms); back ${back.toFixed(3)} m from where it stood`)
    // (c) The empty jar: drawn exactly once on every frame from the order until
    // he walks off with it, and never jumping — a pop is a move faster than any
    // hand moves it (the headless frames are slow, so it is judged as a speed),
    // and above all no gap where it leaves the plank for his hand.
    const order = S.findIndex((s) => s.phase === 'take')
    const off = S.findIndex((s, k) => k > order && s.phase === 'fetch')
    // On through his first walking frames: a jar that jumps or vanishes as he
    // sets off is the same defect.
    let walkEnd = off
    while (off > 0 && walkEnd < S.length && walkEnd < off + 30 && S[walkEnd].phase === 'fetch') walkEnd++
    // The take is judged at a hand's pace; his first steps at a carry walk's,
    // whose arm swing alone reaches about 4.5 m/s at these frames with no
    // turn (measured 23.10.2026, frame 255) — a pop from the plank is a
    // jump of a jar's distance, well past either bound.
    let worst = { speed: 0, k: -1 }
    let walkWorst = { speed: 0, k: -1 }
    let swap = null
    let swapTurn = null
    let swapMoved = 0
    let grip = null
    let both = 0
    let none = 0
    let prev = null
    for (let k = Math.max(0, order); k >= 0 && k < (off > 0 ? walkEnd : S.length); k++) {
      const s = S[k]
      if (s.spare && s.hand) both++
      const at = s.hand ?? s.spare
      if (!at) { none++; continue }
      if (prev) {
        const j = Math.hypot(at.x - prev.x, at.y - prev.y, at.z - prev.z)
        const speed = j / Math.max(1e-3, (s.t - prev.t) / 1000)
        const into = s.phase === 'fetch' ? walkWorst : worst
        if (speed > into.speed) Object.assign(into, { speed, k, from: s.hand ? 'hand' : 'plank', jump: j, dt: s.t - prev.t, turn: Math.abs(s.yaw - S[k - 1].yaw), walk: Math.hypot(s.x - S[k - 1].x, s.z - S[k - 1].z), phase: s.phase, gesture: s.gesture?.kind ?? null })
        if (s.hand && !prev.hand) {
          // what the hand's own travel in that frame leaves unexplained: a slow
          // frame alone lifts hand and jar together by several centimetres
          const now = s.arms?.left?.hand
          const then = S[k - 1].arms?.left?.hand
          swap = now && then ? Math.hypot(at.x - prev.x - (now.x - then.x), at.y - prev.y - (now.y - then.y), at.z - prev.z - (now.z - then.z)) : j
          swapMoved = j
          // and the hand is on the jar it takes, not beside one that leapt off
          grip = now ? Math.hypot(at.x - now.x, at.y - now.y, at.z - now.z) : null
          swapTurn = turnBetween(at.axes, prev.axes)
        }
      }
      prev = { ...at, t: s.t, hand: !!s.hand }
    }
    // Until his hand has closed on it the jar stands where it stood; it comes
    // off the plank in the hand (step 17).
    const taking = S.filter((s) => s.taking != null)
    const moved = (key) => taking.reduce((m, s) => (s[key] && S[order]?.spare ? Math.max(m, Math.hypot(s[key].x - S[order].spare.x, s[key].y - S[order].spare.y, s[key].z - S[order].spare.z)) : m), 0)
    const slid = moved('spare')
    const lifted = S[order]?.spare ? taking.reduce((m, s) => (s.hand ? Math.max(m, s.hand.y - S[order].spare.y) : m), 0) : 0
    check('water stand table: the empty jar is taken up from the plank, never appearing from nothing',
      order >= 0 && off > order && taking.length > 5 && both === 0 && none === 0 && swap !== null && swap <= 0.05 && grip !== null && grip <= 0.3 && swapTurn <= 0.25 && worst.speed <= 4 && walkWorst.speed <= 6 && lifted > 0.1 && slid <= 0.005 && !!S[order]?.spare,
      `order at frame ${order}, off the stand at ${off}, walking checked to ${walkEnd}; ${taking.length} take frames; jar moved ${slid.toFixed(3)} m before his hand had it, then ${lifted.toFixed(2)} m off the plank in his hand; ` +
        `plank-to-hand gap ${swap == null ? 'never' : `${swap.toFixed(3)} m beside the hand's own travel (jar moved ${swapMoved.toFixed(3)} m), hand ${grip == null ? '-' : grip.toFixed(3)} m from the jar's middle, turned ${swapTurn.toFixed(3)} rad`}; fastest take move ${worst.speed.toFixed(2)} m/s (frame ${worst.k}, ${worst.from ?? '-'}, ${worst.jump?.toFixed(3) ?? '-'} m in ${worst.dt?.toFixed(0) ?? '-'} ms, body turned ${worst.turn?.toFixed(3) ?? '-'} rad and moved ${worst.walk?.toFixed(3) ?? '-'} m, phase ${worst.phase ?? '-'}, gesture ${worst.gesture ?? 'none'}); fastest in his first steps ${walkWorst.speed.toFixed(2)} m/s (frame ${walkWorst.k}, ${walkWorst.jump?.toFixed(3) ?? '-'} m in ${walkWorst.dt?.toFixed(0) ?? '-'} ms, body turned ${walkWorst.turn?.toFixed(3) ?? '-'} rad); ${both} frames with two jars, ${none} with none`)
    // (b) The report's pointing arm, held: its drawn line from the shoulder
    // through the hand against the mouth of the storage pot he filled.
    const held = S.filter((s) => (s.situation === 'water-back' || s.situation === 'ended') && s.gesture?.kind === 'indicate' && s.gesture.t > 1.75 &&
      s.gesture.t < s.gesture.duration - 0.4 && s.arms && s.water && down > 0 && Math.hypot(s.x - S[down].x, s.z - S[down].z) < 0.1)
    const misses = held.map((s) => {
      const a = s.arms[s.gesture.side ?? 'left']
      if (!a) return null
      const d = [a.hand.x - a.shoulder.x, a.hand.y - a.shoulder.y, a.hand.z - a.shoulder.z]
      const n = Math.hypot(...d)
      const u = d.map((c) => c / n)
      const w = [s.water.x - a.shoulder.x, s.water.y - a.shoulder.y, s.water.z - a.shoulder.z]
      const along = w[0] * u[0] + w[1] * u[1] + w[2] * u[2]
      return { off: Math.hypot(w[0] - along * u[0], w[1] - along * u[1], w[2] - along * u[2]), along, reach: Math.hypot(...w), t: s.gesture.t }
    }).filter(Boolean)
    const worstMiss = misses.reduce((m, x) => (x.off > m.off ? x : m), { off: 0 })
    // Judged by the share of the held pose the samples span, not by their
    // number, which only counts the machine's frame rate.
    const heldT = misses.map((m) => m.t)
    const heldShare = misses.length ? (Math.max(...heldT) - Math.min(...heldT)) / (held[0].gesture.duration - 0.4 - 1.75) : 0
    check('water stand table: his report points at the storage pot he filled',
      misses.length >= 3 && heldShare >= 0.5 && worstMiss.off <= 0.1 && misses.every((m) => m.along > 0),
      `${misses.length} held frames over ${(heldShare * 100).toFixed(0)} % of the hold; the arm's line passes the pot's mouth at most ${worstMiss.off.toFixed(3)} m off (${worstMiss.reach?.toFixed(2) ?? '?'} m out)`)
    // THE PICTURES: a second errand held at the take, with the empty jar between
    // plank and hand, over the pot, at the set-down, and at the report, with his
    // arm out at the pot.
    // Life is frozen in the frame the moment is seen, so the shot is that moment.
    const holdAt = (moment) => page.waitForFunction((moment) => {
      const e = window.__placeErrands()
      const vs = e.villagers
      // what the water errand did while the moment was waited for, for a red
      const water = (v) => v.work?.situation?.startsWith('water')
      const carrier = vs.findIndex((v) => water(v) && v.work.phase !== 'send')
      const w = carrier >= 0 ? carrier : vs.findIndex(water)
      const state = w < 0 ? 'nobody' : `villager ${w} ${vs[w].work.situation}/${vs[w].work.phase}/${vs[w].carry}`
      const seen = window.__standSeen
      if (seen.at(-1)?.state !== state) seen.push({ state, t: performance.now(), frames: 0 })
      seen.at(-1).frames++
      const k = vs.findIndex((v) => moment === 'take'
        ? v.work?.taking != null && v.work.taking > 0.42 && v.work.taking < 0.58
        : moment === 'pour-lift' ? v.work?.pouring != null && v.work.pouring > 0.24 && v.work.pouring < 0.34
        : moment === 'pour' ? v.work?.pouring != null && v.work.pouring > 0.55 && v.work.pouring < 0.75 && e.pourFalling
        : moment === 'set-down' ? v.work?.placing != null && v.work.placing > 0.5 && v.work.placing < 0.62
        : v.work?.situation === 'water-back' && v.carry === 'none' && v.gesture?.kind === 'indicate' && v.gesture.t > 1.7 && v.gesture.t < 2.1)
      if (k >= 0) {
        window.__placeFreezeLife(true)
        return { who: k, x: vs[k].x, z: vs[k].z }
      }
      if (!vs.some((v) => v.work?.situation?.startsWith('water'))) {
        const now = performance.now()
        if (!(window.__standCastAt > now - 2000)) {
          window.__standCastAt = now
          window.__placeCastErrand('water-out')
        }
      }
      return null
    // one errand took 144 s headless (26.12.2026): time for a second one, should
    // a slow frame step over the moment in the first
    }, moment, { timeout: 400000, polling: 'raf' }).then((h) => h.jsonValue()).catch(() => null)
    for (const [moment, label] of [
      ['take', 'the water carrier at the stand taking the empty jar up from the plank into his hand'],
      ['pour-lift', 'the water carrier at the stand holding the full jar before the storage pot, about to tip it'],
      ['pour', 'the water carrier at the stand pouring the water out of his jar into the storage pot'],
      ['set-down', 'the water carrier at the stand setting the emptied jar back on the plank, his hand still on its rim'],
      ['report', 'the water carrier at the stand pointing at the storage pot he has just filled'],
    ]) {
      await standView()
      await page.evaluate(() => { window.__standSeen = [] })
      const at = await holdAt(moment)
      const did = await page.evaluate(() => window.__standSeen.map((q, k, all) => `${q.state} ${(((all[k + 1]?.t ?? performance.now()) - q.t) / 1000).toFixed(1)} s in ${q.frames} frames`).join('; '))
      check(`water stand table: the ${moment} is reached for its picture`, !!at, `${at ? `villager ${at.who}` : 'not within 400 s'}: ${did}`)
      if (!at) continue
      // The lens off to the side of the line from him to the stand, so his arm
      // and the plank are both seen in profile — on the first side and distance
      // from which he (and at the take, the jar in flight) is really what the
      // lens sees: their pixels change when only they are hidden. Another
      // villager walking between lens and table would otherwise fill the frame.
      const target = (kind) => page.evaluate(([kind, who]) => {
        const scene = window.__placeScene
        let o = null
        if (kind === 'jar') scene.traverse((q) => { if (!o && /^(stand-jar-empty|carried-jar-(empty|full))$/.test(q.name)) o = q })
        else scene.traverse((q) => { if (!o && q.name === 'hand-jar-mount' && q.userData.villager === who) o = q })
        if (kind === 'man') while (o && o.name !== 'inhabitant') o = o.parent
        return !!o
      }, [kind, at.who])
      const rectOf = (kind) => page.evaluate(([kind, who]) => {
        const scene = window.__placeScene
        const cam = window.__placeCamera
        let o = null
        if (kind === 'jar') scene.traverse((q) => { if (!o && /^(stand-jar-empty|carried-jar-(empty|full))$/.test(q.name)) o = q })
        else scene.traverse((q) => { if (!o && q.name === 'hand-jar-mount' && q.userData.villager === who) o = q })
        if (kind === 'man') while (o && o.name !== 'inhabitant') o = o.parent
        if (!o || !cam) return null
        scene.updateMatrixWorld(true)
        const r = document.querySelector('canvas').getBoundingClientRect()
        const ap = (e, v) => [0, 1, 2, 3].map((k) => e[k] * v[0] + e[k + 4] * v[1] + e[k + 8] * v[2] + e[k + 12] * v[3])
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
        o.traverse((m) => {
          if (!m.isMesh || !m.geometry) return
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
          const b = m.geometry.boundingBox
          for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
            const c = ap(cam.projectionMatrix.elements, ap(cam.matrixWorldInverse.elements, ap(m.matrixWorld.elements, [x, y, z, 1])))
            if (!(c[3] > 0)) continue
            const px = r.left + ((c[0] / c[3] + 1) / 2) * r.width
            const py = r.top + ((1 - c[1] / c[3]) / 2) * r.height
            x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py)
          }
        })
        x0 = Math.max(r.left, Math.floor(x0)); y0 = Math.max(r.top, Math.floor(y0))
        x1 = Math.min(r.right, Math.ceil(x1)); y1 = Math.min(r.bottom, Math.ceil(y1))
        return x1 > x0 + 2 && y1 > y0 + 2 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null
      }, [kind, at.who])
      const showOf = (kind, on) => page.evaluate(([kind, who, on]) => {
        const scene = window.__placeScene
        let o = null
        if (kind === 'jar') scene.traverse((q) => { if (!o && /^(stand-jar-empty|carried-jar-(empty|full))$/.test(q.name)) o = q })
        else scene.traverse((q) => { if (!o && q.name === 'hand-jar-mount' && q.userData.villager === who) o = q })
        if (kind === 'man') while (o && o.name !== 'inhabitant') o = o.parent
        if (o) o.visible = on
      }, [kind, at.who, on])
      const crops = {}
      const share = async (kind) => {
        const rect = await rectOf(kind)
        if (!rect) return 0
        const raw = async (state) => {
          const png = await capturePixels(page, `${kind} ${moment}`, { clip: rect })
          crops[`${kind}-${state}`] = png
          const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
          return { data, channels: info.channels }
        }
        await nextFrames(3)
        const shown = await raw('shown')
        await showOf(kind, false)
        await nextFrames(3)
        const hidden = await raw('hidden')
        await showOf(kind, true)
        await nextFrames(2)
        return countChangedPixels(shown.data, hidden.data, shown.channels) / (rect.width * rect.height)
      }
      let subject = null
      let seen = null
      const tries = []
      // `round` turns the lens from the profile toward the far side of the stand:
      // the empty jar stands between two full ones, which hide it in profile.
      for (const round of [0, 1.05]) for (const dist of [2.8, 3.6]) for (const side of [1, -1]) {
        if (seen) break
        subject = await page.evaluate(([at, stand, dist, side, round]) => {
          const dx = stand.x - at.x
          const dz = stand.z - at.z
          const d = Math.hypot(dx, dz) || 1
          const mid = { x: (at.x + stand.x) / 2, z: (at.z + stand.z) / 2 }
          const p = window.__placePlayer
          const c = Math.cos(round) * side
          const s = Math.sin(round)
          p.x = mid.x + (-c * dz + s * dx) / d * dist
          p.z = mid.z + (c * dx + s * dz) / d * dist
          p.yaw = Math.atan2(-(mid.x - p.x), -(mid.z - p.z))
          p.pitch = Math.atan2(0.75 - 1.6, dist)
          return { x: mid.x, y: 0.75, z: mid.z }
        }, [at, stand, dist, side, round])
        await nextFrames(4)
        await awaitPlaceDrawn(`water stand ${moment}`)
        // each lens is judged and dumped by its own crops only
        for (const k of Object.keys(crops)) delete crops[k]
        const man = await share('man')
        const jar = moment === 'report' ? 1 : await target('jar') ? await share('jar') : 0
        tries.push(`${dist}/${side}/${round}: man ${(man * 100).toFixed(0)} %, jar ${(jar * 100).toFixed(0)} %`)
        // His box is loose about a leaning, reaching body (12 % measured unobstructed
        // from every side at the take); a body in front of him leaves next to none.
        if (man >= 0.08 && jar >= 0.3) seen = { dist, side, round, man, jar }
      }
      check(`water stand table: the ${moment} is photographed with him${moment === 'report' ? '' : ' and the jar'} in plain view`,
        !!seen, seen ? `lens ${seen.dist} m off, side ${seen.side}, turned ${seen.round} rad: ${(seen.man * 100).toFixed(0)} % of his box and ${(seen.jar * 100).toFixed(0)} % of the jar's are his own pixels` : `no lens sees him unobstructed (${tries.join('; ')})`)
      // the last compared crops, so a red names what hid him without a second run
      if (!seen) for (const [name, png] of Object.entries(crops)) await sharp(png).toFile(`local/water-stand-${moment}-${VERIFY_GL}-${name}.png`)
      if (seen) await frame(shotName(`1405-water-carrier-${moment}`), { local: subject, label })
      await page.evaluate(() => window.__placeFreezeLife(false))
    }
    // A diagnostic dump only when asked for (no tracked file is written).
    if (process.env.WATER_STAND_DUMP) appendFileSync(process.env.WATER_STAND_DUMP, JSON.stringify({ stand, reach, down: S[down], misses, held, worst, take: S.slice(Math.max(0, order - 2), order + 120) }) + '\n')
  }
}

// THE STEADYING HAND ON THE JAR, CLOSE (work-order "steadying hand holds a
// head load with the palm"). The water carrier walking back under the full jar
// lays one hand on it (skinnedFigure.tsx, the steadying arm); the user saw the
// back of that hand on the jar. The 1376 frames above are aimed at the jar and
// show no hand on it, so this block waits for a carrier whose steadying hand
// is REALLY drawn — the figure's dev probe `userData.steady` (its arm, and how
// much of the solve shows past the clips) — freezes life in that frame, and
// photographs the hand from close by, side-on and from the front: the palm on
// the jar, the back of the hand outward. At the shutter the probe must still
// read the arm engaged, and the hand itself must be what the lens sees there
// (its pixels there change when only it is hidden).
// The right hand steadies only while the left one is busy (a gesture the
// carrier makes on a work word aimed to its left): reachable, but not
// stageable here, so the right side is pinned by
// src/scenes/place/steadyingPalm.test.tsx alone.
if (section('steadying-palm')) {
  const freezeLife = (on) => page.evaluate((v) => window.__placeFreezeLife?.(v), on)
  const shotName = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await page.evaluate(() => {
    const g = window.__game.getState()
    if (g.placeId) g.leavePlace()
  })
  await page.waitForFunction(() => !window.__game.getState().placeId, null, { timeout: 30000 })
  await page.evaluate(() => {
    const e = window.__balance.villageLife.adultErrands
    e.intervalSeconds = 0.8
    e.dwellSeconds = 1
    e.digSeconds = 3
    e.pace = 6
    e.villagerCount = 10
  })
  await goToPlace('bambara-village')
  await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
  await nextFrames(8)
  await awaitPlaceDrawn('steadying palm: medium preset')
  const live = await page.evaluate(() => !!window.__placeErrands)
  check('steadying palm: the Bambara village publishes its errands', live)
  // Each carrier's figure, its full jar and its steadying-hand probe.
  const carriers = () => {
    const out = {}
    window.__placeScene.traverse((o) => {
      if (o.name !== 'carried-jar-full') return
      for (let p = o; p; p = p.parent) {
        if (p.name === 'inhabitant') {
          out[o.userData.villager] = { jar: o.visible, steady: p.userData.steady ?? null }
          return
        }
      }
    })
    return out
  }
  // A carrier on the way back with the full jar on the head and the
  // steadying hand arrived; life frozen in the frame it is seen. Short of its
  // whole weight the arm still swings in from the flank, beside the jar.
  const engaged = live ? await page.waitForFunction((src) => {
    const carriers = new Function(`return (${src})`)()
    const e = window.__placeErrands()
    const seen = carriers()
    const found = e.villagers.findIndex((v, i) =>
      v?.work?.situation === 'water-back' && v.carry === 'fullJar' && !v.work.arrived &&
      seen[i]?.jar && seen[i]?.steady?.arm && seen[i].steady.weight > 0.999)
    if (found >= 0) {
      window.__placeFreezeLife(true)
      return { who: found, steady: seen[found].steady }
    }
    if (!e.villagers.some((v) => v.work?.situation?.startsWith('water'))) {
      const now = performance.now()
      if (!(window.__jarCastAt > now - 2000)) {
        window.__jarCastAt = now
        window.__placeCastErrand('water-out')
      }
    }
    return null
  }, carriers.toString(), { timeout: 240000 }).then((h) => h.jsonValue()).catch(() => null) : null
  if (!engaged && live) {
    // why not: every carrier walking back, with what its probe reads
    const why = await page.evaluate((src) => {
      const seen = new Function(`return (${src})`)()()
      return window.__placeErrands().villagers.map((v, i) => ({ i, situation: v?.work?.situation, carry: v?.carry, ...seen[i] }))
        .filter((r) => r.carry === 'fullJar')
    }, carriers.toString())
    check('steadying palm: a carrier walks back with the full jar and its steadying hand on it', false, JSON.stringify(why))
  }
  if (engaged) {
    const { who } = engaged
    const arm = engaged.steady.arm
    const bone = arm === 'left' ? 'L' : 'R'
    check('steadying palm: a carrier walks back with the full jar and its steadying hand on it', true,
      `villager ${who}, ${arm} hand, weight ${engaged.steady.weight.toFixed(2)}`)
    // The hand, the figure's side and heading, in world coordinates.
    // The jar's up axis on the crown at its rest: HEAD_JAR_REST's turn of (0, 1, 0).
    const JAR_REST_UP = [-0.0998, 0.9823, 0.1585]
    const pose = await page.evaluate(([who, bone, restUp]) => {
      let inh = null
      window.__placeScene.traverse((o) => {
        if (o.name === 'carried-jar-full' && o.userData.villager === who) for (let p = o; p && !inh; p = p.parent) if (p.name === 'inhabitant') inh = p
      })
      const hand = inh.getObjectByName(`bone-hand.${bone}`)
      const V = hand.position.constructor
      inh.updateWorldMatrix(true, true)
      const h = hand.getWorldPosition(new V())
      const m = inh.matrixWorld.elements
      const len = (x, z) => Math.hypot(x, z) || 1
      const sx = { x: m[0] / len(m[0], m[2]), z: m[2] / len(m[0], m[2]) }
      const fz = { x: m[8] / len(m[8], m[10]), z: m[10] / len(m[8], m[10]) }
      // The load's own up axis against the world's, as lean forward and to the left.
      const lean = (o) => {
        const e = o.matrixWorld.elements
        const n = Math.hypot(e[4], e[5], e[6])
        const up = { x: e[4] / n, y: e[5] / n, z: e[6] / n }
        return { off: Math.acos(Math.min(1, up.y)), fwd: up.x * fz.x + up.z * fz.z, left: up.x * sx.x + up.z * sx.z }
      }
      let jar = null
      inh.traverse((o) => { if (o.name === 'carried-jar-full') jar = o })
      return { hand: { x: h.x, y: h.y, z: h.z }, side: sx, fwd: fz, jar: lean(jar), offRest: jar.position.clone().set(0, 1, 0).applyQuaternion(jar.quaternion).angleTo(jar.position.clone().set(...restUp)), crown: lean(jar.parent), head: lean(inh.getObjectByName('bone-head')), chest: lean(inh.getObjectByName('bone-chest')) }
    }, [who, bone, JAR_REST_UP])
    // Step 18: the crown under a load is level. calibratable: the unit test's bound.
    // The jar itself leans on it by design (HEAD_JAR_REST, 0.19 rad: the lean shows
    // its water), so its lean is read against its holder and held to that rest.
    const MAX_LEAN = 0.1
    const said = (l) => `${l.off.toFixed(3)} (forward ${l.fwd.toFixed(3)}, left ${l.left.toFixed(3)})`
    const leans = `jar ${said(pose.jar)}, its holder ${said(pose.crown)}, head ${said(pose.head)}, chest ${said(pose.chest)}`
    check(`steadying palm: the crown under the jar is level (≤ ${MAX_LEAN} rad)`, pose.crown.off <= MAX_LEAN, leans)
    check(`steadying palm: the jar leans on the crown as its rest does (within 0.02 rad)`,
      pose.offRest <= 0.02, `${pose.offRest.toFixed(3)} rad off it; ${leans}`)
    const sign = arm === 'left' ? 1 : -1
    // calibratable: the hand's own pixels a frame needs to show it at all
    const HAND_PIXELS = 250
    // The hand's own pixels in a box around its projection: drawn, then with
    // only the hand bone collapsed, so the jar, head and every other occluder
    // keep their depth and cannot supply the difference themselves.
    const handPixels = async (name) => {
      const rect = await page.evaluate(([who, bone]) => {
        let inh = null
        window.__placeScene.traverse((o) => {
          if (o.name === 'carried-jar-full' && o.userData.villager === who) for (let p = o; p && !inh; p = p.parent) if (p.name === 'inhabitant') inh = p
        })
        const hand = inh.getObjectByName(`bone-hand.${bone}`)
        const v = hand.getWorldPosition(new hand.position.constructor()).project(window.__placeCamera)
        if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9 || v.z > 1) return null
        const w = window.innerWidth
        const h = window.innerHeight
        return { x: Math.round((v.x + 1) / 2 * w) - 40, y: Math.round((1 - v.y) / 2 * h) - 40, width: 80, height: 80 }
      }, [who, bone])
      if (!rect) return { changed: 0, rect: null }
      const shown = await sharp(await capturePixels(page, `${name} shown`, { clip: rect })).raw().toBuffer({ resolveWithObject: true })
      const setShown = (on) => page.evaluate(([who, bone, on]) => {
        let inh = null
        window.__placeScene.traverse((o) => {
          if (o.name === 'carried-jar-full' && o.userData.villager === who) for (let p = o; p && !inh; p = p.parent) if (p.name === 'inhabitant') inh = p
        })
        inh.getObjectByName(`bone-hand.${bone}`).scale.setScalar(on ? 1 : 1e-3)
      }, [who, bone, on])
      await setShown(false)
      await nextFrames(6)
      const hidden = await sharp(await capturePixels(page, `${name} hidden`, { clip: rect })).raw().toBuffer({ resolveWithObject: true })
      await setShown(true)
      await nextFrames(6)
      return { changed: countChangedPixels(shown.data, hidden.data, shown.info.channels) }
    }
    const VIEWS = [
      { view: 'side', label: `close on the water carrier walking back under the full jar, side-on: his steadying ${arm.toUpperCase()} hand on the jar, palm to it`, out: 1, ahead: 0.5 },
      { view: 'front', label: `close on the water carrier walking back under the full jar, from the front: his steadying ${arm.toUpperCase()} hand on the jar, palm to it`, out: 0.45, ahead: 1 },
    ]
    for (const { view, label, out, ahead } of VIEWS) {
      const name = shotName(`1392-steadying-palm-${arm}-${view}`)
      let shot = null
      let best = null
      for (const dist of [1.4, 1.8, 2.3]) {
        for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
          // a bearing out from the hand's side and ahead of the carrier, turned a little
          const bx = sign * pose.side.x * out + pose.fwd.x * ahead
          const bz = sign * pose.side.z * out + pose.fwd.z * ahead
          const c = Math.cos(turn)
          const s = Math.sin(turn)
          const n = Math.hypot(bx, bz)
          const dx = (bx * c + bz * s) / n
          const dz = (-bx * s + bz * c) / n
          const placed = await page.evaluate(([h, dx, dz, dist]) => {
            const p = window.__placePlayer
            p.x = h.x + dx * dist
            p.z = h.z + dz * dist
            p.yaw = Math.atan2(-(h.x - p.x), -(h.z - p.z))
            p.pitch = Math.atan2(h.y - window.__placeCamera.position.y, dist)
            return { x: p.x, z: p.z }
          }, [pose.hand, dx, dz, dist])
          await nextFrames(3)
          // the eye height of where the player now stands, then the aim again
          await page.evaluate(([h, dist]) => {
            const p = window.__placePlayer
            p.pitch = Math.atan2(h.y - window.__placeCamera.position.y, dist)
          }, [pose.hand, dist])
          await nextFrames(3)
          const drift = await page.evaluate((w) => Math.hypot(window.__placePlayer.x - w.x, window.__placePlayer.z - w.z), placed)
          if (drift > 0.3) continue
          await awaitPlaceDrawn(`steadying palm ${view}`)
          const px = await handPixels(name)
          best = { dist, turn, ...px }
          if (px.changed < HAND_PIXELS) continue
          const before = await page.evaluate(carriers)
          shot = await frame(name, { local: pose.hand, label })
          const after = await page.evaluate(carriers)
          check(`steadying palm (${view}): at the shutter the ${arm} hand is engaged on the jar`,
            [before, after].every((r) => r[who]?.jar && r[who]?.steady?.arm === arm && r[who].steady.weight > 0),
            `before ${JSON.stringify(before[who])}, after ${JSON.stringify(after[who])}`)
          break
        }
        if (shot) break
      }
      check(`steadying palm (${view}): the hand on the jar is photographed close by`, !!shot,
        best ? `last try ${best.dist} m, turn ${best.turn}: ${best.changed} of 6400 pixels at the hand are the hand's own` : 'no placement accepted')
    }
  }
  if (live) await freezeLife(false)
}

// GRAIN POUNDING READS AS GRAIN POUNDING (work-order 1274). The stroke itself —
// foot below the rim at impact, the alternation, hands and shafts apart — is
// pinned in src/scenes/place/mortarPounding.test.ts; what needs the browser is
// the PICTURE: from close by and from mid-distance, side-on to the pair, one
// woman's pestle down in the grain with its puff while the other's is lifted
// high. Life is frozen just after an impact so the shutter holds that instant.
if (section('village-pounding')) {
  // The freeze is what ties every reading below to the picture, so a missing
  // hook is a red, never a silent no-op.
  const hasFreeze = await page.evaluate(() => typeof window.__placeFreezeLife === 'function')
  check('the place exposes its life freeze for the pounding shots', hasFreeze)
  const freezeLife = (on) => page.evaluate((v) => window.__placeFreezeLife(v), on)
  await goToPlace('bambara-village')
  const ready = await stepUntil(() => !!window.__placePounding, null, 240)
  check('the village mortar publishes its pounding', ready)
  // The pair walks to the fishers' fire every few minutes (point 1282): wait
  // until they are back at the mortar, then hold them there for the shots.
  const pounding = ready && await page
    .waitForFunction(() => window.__placePounding().activity === 'pound', null, { timeout: 200000, polling: 250 })
    .then(() => true)
    .catch(() => false)
  check('the pair is at its mortar', pounding)
  if (pounding) {
    await page.evaluate(() => {
      window.__placeFishDuoNext?.(1e9)
      // Within earshot of the mortar, which now stands by the fishers' fire.
      const m = window.__placePounding().mortar
      const p = window.__placePlayer
      p.x = m.x + Math.cos(m.yaw) * 4
      p.z = m.z - Math.sin(m.yaw) * 4
    })
    await nextFrames(3)
  }
  if (ready && hasFreeze && pounding) {
    // Both women strike, and EVERY impact is handed to a thud in its own frame.
    // The thud is observed where the AUDIO module receives and schedules it
    // (`__poundThud`), never by the vignette's own counters alone: deleting the
    // audio call must turn this red. The audio graph is started and the player
    // stands within the thud's reach so every dispatch really sounds.
    // A SUSPENDED context accepts every node and sounds nothing, so the start
    // is awaited to 'running' and the state is read again after the window.
    await page.evaluate(() => {
      window.__ambience.start()
      void window.__ambience.context()?.resume()
    })
    await page.waitForFunction(() => window.__ambience.context()?.state === 'running', null, { timeout: 3000 }).catch(() => {})
    const audio = await page.evaluate(() => {
      const ac = window.__ambience.context()
      const m = window.__placePounding().mortar
      const p = window.__placePlayer
      const reach = window.__balance.communication.call.reach
      return { state: ac?.state ?? null, distance: +Math.hypot(p.x - m.x, p.z - m.z).toFixed(1), reach }
    })
    check('the audio context is running before the thuds are observed', audio.state === 'running', JSON.stringify(audio))
    const read = () => page.evaluate(() => ({ pounding: window.__placePounding(), thud: window.__ambience.thudProbe(), state: window.__ambience.context()?.state ?? null }))
    const before = await read()
    const heardThree = await stepUntil((n) => window.__placePounding().thuds >= n + 3, before.pounding.thuds, 600)
    const after = await read()
    const struck = after.pounding.women.reduce((sum, w, i) => sum + w.impacts - before.pounding.women[i].impacts, 0)
    const thuds = after.pounding.thuds - before.pounding.thuds
    const calls = after.thud.calls - before.thud.calls
    const scheduled = after.thud.scheduled - before.thud.scheduled
    const played = after.thud.played - before.thud.played
    check('both women strike the mortar and every strike is heard',
      heardThree && after.pounding.women.length === 2 && after.pounding.women.every((w, i) => w.impacts > before.pounding.women[i].impacts) &&
        after.pounding.heard - before.pounding.heard === struck && thuds >= Math.ceil(struck / 2),
      JSON.stringify({ heardThree, struck, heard: after.pounding.heard - before.pounding.heard, thuds }))
    check('every thud reaches the audio module and plays there with a level, the context running throughout',
      audio.state === 'running' && before.state === 'running' && after.state === 'running' && audio.distance < audio.reach &&
        thuds > 0 && calls === thuds && scheduled === calls && played === calls && after.thud.lastPeak > 0,
      JSON.stringify({ audio, states: [before.state, after.state], thuds, calls, scheduled, played, lastPeak: after.thud.lastPeak }))
    // A stand at most this far off square to the pair still shows them side by side.
    const MAX_OFF_SQUARE = 30
    const shots = [
      { name: '1274-village-pounding-close', stand: [2.6, 3.2, 2.2, 3.8], label: 'two women pounding grain at a footed wooden mortar, side-on from close range (2.2-3.8 m): one pestle down in the grain with a puff, the other lifted high' },
      { name: '1274-village-pounding-mid', stand: [8, 7, 9.5, 6], label: 'the same mortar by the fishers\u2019 fire pounding from mid-distance (6-9.5 m), side-on: two women, one pestle down, one lifted' },
    ]
    const sameProbe = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    for (const shot of shots) {
      // A walker passing the pair can block every side-on stand for a moment;
      // then the village thaws, he moves on, and the next impact is tried.
      // A free villager pauses 3-9 s where her stroll ends, so the thaw between
      // searches is long enough for one such pause to run out.
      const SEARCHES = 6
      const THAW_FRAMES = 180
      const refused = []
      for (let attempt = 1; attempt <= SEARCHES; attempt++) {
      // Every retry first lets the thawed village run on, so the obstruction
      // that refused the last search can move away (a `continue` below must
      // not skip this, so it stands at the top of the attempt).
      if (attempt > 1) await nextFrames(THAW_FRAMES)
      // Just past woman 0's impact: her foot still in the grain, the puff up.
      const caught = await stepUntil(() => {
        const w = window.__placePounding().women[0]
        return w.phase > 0.005 && w.phase < 0.1
      }, null, 900)
      if (!caught) {
        check(`${shot.name}: the shutter catches an impact`, false)
        break
      }
      await freezeLife(true)
      let retry = false
      try {
        const staged = await page.evaluate(({ standOffs, maxOff }) => {
          const probe = window.__placePounding()
          const layout = window.__placeLayout
          const m = probe.mortar
          const p = window.__placePlayer
          // The pair stands on the line the mortar's frame is turned to; side-on
          // is square to it. Anything near the mortar is the vignette itself.
          const along = m.yaw
          const others = layout.colliders.filter((c) => !(Math.hypot((c.x ?? 1e9) - m.x, (c.z ?? 1e9) - m.z) < 1.2))
          const clear = (x, z) => Math.min(...others.map((c) => window.__clearanceTo(c, x, z)))
          // Every OTHER drawn person (life is frozen): none may stand between
          // the lens and the pair, or the picture is of a bystander.
          // The pair is known by name, not by distance: a passer-by halted at
          // the mortar's elbow is a bystander too.
          const people = []
          const ofPair = (o) => { for (let a = o; a; a = a.parent) if (/^village-pounder-\d$/.test(a.name)) return true; return false }
          window.__placeScene.traverse((o) => {
            if (o.name !== 'figure-head' || ofPair(o)) return
            const v = o.getWorldPosition(new o.position.constructor())
            people.push({ x: v.x, z: v.z })
          })
          const blocked = (x, z) => people.some((q) => {
            const ax = m.x - x
            const az = m.z - z
            const bx = q.x - x
            const bz = q.z - z
            const reach = Math.hypot(ax, az)
            // In FRONT of the pair (nearer the lens than the mortar's near
            // woman) and within a body and a half of the sight line.
            const ahead = (ax * bx + az * bz) / reach
            const aside = Math.abs(ax * bz - az * bx) / reach
            // Nor anyone at the lens' elbow, who fills a third of a close frame.
            return (ahead > 0.3 && ahead < reach - 0.5 && aside < 0.8) || Math.hypot(bx, bz) < 1.5
          })
          const step = Math.PI / 24
          const why = []
          // The nominal distance first, then nearer and farther ones, each
          // through the whole bound before the next.
          for (const standOff of standOffs) for (let k = 0; Math.floor(k / 2) * step <= (maxOff * Math.PI) / 180; k++) {
            const angle = along + (k % 2 ? -1 : 1) * (Math.PI / 2 + Math.floor(k / 2) * step)
            const x = m.x + Math.sin(angle) * standOff
            const z = m.z + Math.cos(angle) * standOff
            // The walkable boundary at that bearing (the river village's lobe
            // reaches past the plain radius; the mortar stands in it, point 1282).
            const edge = window.__placeBoundaryRadius?.(Math.atan2(z, x)) ?? layout.radius
            if (Math.hypot(x, z) > edge - 0.5) { why.push(`${standOff}/${k}:outside`); continue }
            if (clear(x, z) < 0.35) { why.push(`${standOff}/${k}:stand ${clear(x, z).toFixed(2)}`); continue }
            let open = true
            for (let s = 1; s <= 12; s++) {
              const t = s / 12
              if (clear(x + (m.x - x) * t, z + (m.z - z) * t) < 0.1) open = false
            }
            if (!open) { why.push(`${standOff}/${k}:sightline`); continue }
            if (blocked(x, z)) {
              const near = people.map((q) => Math.hypot(q.x - x, q.z - z)).sort((a, b) => a - b)[0]
              why.push(`${standOff}/${k}:person (nearest ${near.toFixed(2)} m)`)
              continue
            }
            p.x = x
            p.z = z
            p.yaw = Math.atan2(m.x - x, m.z - z) + Math.PI
            p.pitch = standOff < 5 ? -0.18 : -0.08
            return { probe, offSquare: +((Math.floor(k / 2) * step * 180) / Math.PI).toFixed(1), stand: { x: +x.toFixed(2), z: +z.toFixed(2), at: standOff } }
          }
          return { probe, stand: null, why }
        }, { standOffs: shot.stand, maxOff: MAX_OFF_SQUARE })
        if (!staged.stand && attempt < SEARCHES) {
          refused.push(`${attempt}: ${staged.why.join(', ')}`)
          retry = true
          continue
        }
        check(`${shot.name}: a side-on stand on open ground frames the pair (at most ${MAX_OFF_SQUARE}° off square)`,
          !!staged.stand && staged.offSquare <= MAX_OFF_SQUARE,
          JSON.stringify({ stand: staged.stand, offSquare: staged.offSquare, refused }))
        if (!staged.stand) break
        await nextFrames(3)
        // THE POSE AT THE SHUTTER: re-read after the settling frames. It must be
        // the staged one — that is the proof the freeze held.
        const atShutter = await page.evaluate((close) => {
          const probe = window.__placePounding()
          const cam = window.__placeCamera
          const V = cam.position.constructor
          const scene = window.__placeScene
          const px = (v) => {
            const q = v.clone().project(cam)
            return { x: ((q.x + 1) / 2) * window.innerWidth, y: ((1 - q.y) / 2) * window.innerHeight, inFrame: q.z < 1 && Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98 }
          }
          const heads = [0, 1].map((i) => {
            let head = null
            scene.getObjectByName(`village-pounder-${i}`)?.traverse((o) => { if (o.name === 'figure-head') head = o })
            if (!head) return null
            const c = head.getWorldPosition(new V())
            const edge = px(c.clone().add(new V(0, 0.16, 0)))
            const mid = px(c)
            return { ...mid, r: Math.abs(edge.y - mid.y) }
          })
          // SCREEN SILHOUETTES: each pounder's drawn body and every other drawn
          // person as a projected box. A bystander behind or beside a woman whose
          // box overlaps hers merges with her into one two-headed figure. Only a
          // body drawn at least half her height can: a far villager a few pixels
          // tall in the background reads as distance, not as a second head.
          const screenBox = (obj) => {
            obj.updateWorldMatrix(true, true)
            let lo = null
            let hi = null
            obj.traverse((o) => {
              if (!o.isMesh || !o.visible) return
              if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
              const b = o.geometry.boundingBox
              for (let c = 0; c < 8; c++) {
                const w = new V(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld)
                const q = px(w)
                lo = lo ? { x: Math.min(lo.x, q.x), y: Math.min(lo.y, q.y) } : { x: q.x, y: q.y }
                hi = hi ? { x: Math.max(hi.x, q.x), y: Math.max(hi.y, q.y) } : { x: q.x, y: q.y }
              }
            })
            return lo && { x0: Math.round(lo.x), y0: Math.round(lo.y), x1: Math.round(hi.x), y1: Math.round(hi.y) }
          }
          const pair = [0, 1].map((i) => scene.getObjectByName(`village-pounder-${i}`))
          const pairBoxes = pair.map((g) => g && screenBox(g))
          const overlaps = []
          scene.traverse((o) => {
            if (o.name !== 'inhabitant' || !o.visible) return
            let inPair = false
            for (let a = o.parent; a; a = a.parent) if (pair.includes(a)) inPair = true
            if (inPair) return
            const head = o.getObjectByName('figure-head')
            if (!head || head.getWorldPosition(new V()).clone().project(cam).z >= 1) return
            const b = screenBox(o)
            if (!b) return
            // In the CLOSE frame, nor a body nearer the lens than the pair (drawn
            // taller than either woman): at 2-4 m it fills the picture of the
            // work. From mid-distance the village's own vignettes (the fire's
            // cook and tender) may stand nearer; that is the village, not a crowd.
            const tallest = Math.max(...pairBoxes.map((p) => (p ? p.y1 - p.y0 : 0)))
            const inView = b.x1 > 0 && b.x0 < window.innerWidth && b.y1 > 0 && b.y0 < window.innerHeight
            if (close && inView && b.y1 - b.y0 > 1.2 * tallest) overlaps.push({ pounder: 'nearer', box: b })
            pairBoxes.forEach((p, i) => {
              if (p && b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0 && b.y1 - b.y0 >= 0.5 * (p.y1 - p.y0)) overlaps.push({ pounder: i, box: b, pounderBox: p })
            })
          })
          const tips = [0, 1].map((i) => {
            const pestle = scene.getObjectByName(`village-pestle-${i}`)
            if (!pestle) return null
            pestle.updateWorldMatrix(true, false)
            const len = window.__balance.villageLife.mortar.pestleLength
            return px(new V(0, len, 0).applyMatrix4(pestle.matrixWorld))
          })
          return { probe, heads, tips, overlaps }
        }, staged.stand.at < 5)
        // A bystander overlapping a pounder on screen refuses the frame; the
        // village thaws and the next impact is tried with him moved on.
        if (atShutter.overlaps.length > 0 && attempt < SEARCHES) {
          refused.push(`${attempt}: bystander over pounder ${atShutter.overlaps.map((o) => o.pounder).join('+')}`)
          retry = true
          continue
        }
        check(`${shot.name}: no other figure overlaps either pounder's silhouette on screen${staged.stand.at < 5 ? ' or stands nearer the lens in the frame' : ''}`, atShutter.overlaps.length === 0,
          JSON.stringify({ overlaps: atShutter.overlaps, refused }))
        check(`${shot.name}: life stayed frozen between the staging read and the shutter`, sameProbe(staged.probe, atShutter.probe))
        const [down, up] = atShutter.probe.women
        const rim = atShutter.probe.mortar.y + atShutter.probe.mortar.rim
        check(`${shot.name}: one pestle foot is down below the rim, in the grain`, down.foot.y < rim - 0.04, `${(down.foot.y - rim).toFixed(3)} m`)
        check(`${shot.name}: the other pestle is lifted clear above the rim`, up.foot.y > rim + 0.1, `${(up.foot.y - rim).toFixed(3)} m`)
        check(`${shot.name}: the grain puff is in the air`, down.puff)
        // SEPARATELY VISIBLE: both heads and both pestle tips in the frame, the
        // heads more than two head-radii apart on screen and the tips apart too.
        const [h0, h1] = atShutter.heads
        const [t0, t1] = atShutter.tips
        const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
        const sides = h0 && h1 && t0 && t1 &&
          h0.inFrame && h1.inFrame && t0.inFrame && t1.inFrame &&
          apart(h0, h1) > 2 * Math.max(h0.r, h1.r) && apart(t0, t1) > Math.max(h0.r, h1.r)
        check(`${shot.name}: both women and both pestles are separately visible in the frame`, !!sides,
          JSON.stringify({ heads: atShutter.heads, tips: atShutter.tips }))
        const m = atShutter.probe.mortar
        await frame(shot.name, { local: { x: m.x, y: m.y + 0.7, z: m.z }, label: shot.label })
        const afterShot = await page.evaluate(() => window.__placePounding())
        check(`${shot.name}: and stayed frozen through the exposure`, sameProbe(atShutter.probe, afterShot))
      } finally {
        await freezeLife(false)
      }
      if (!retry) break
      }
    }
  }
}

// --- The villagers' dress (work-order "villager dress") ---------------------------
// Picture evidence, staged like the animal models' herd (1284): in every
// people's village one villager of each sex and age group stands in a row in
// front of the player (`window.__dressLineup`, dev only), drawn by the real
// Figure with that settlement's look — child, girl / young man, married, old.
// Then the low preset draws the same row as the primitive figure, and the
// young man and the elder stand side by side at growing distances for the
// age-readability judgement. The table, body and dress builders are pinned in
// src/systems/appearance.test.ts and src/render/figure{Body,Dress,Rig}.test.ts.
if (section('villager-dress')) {
  // The measurements (distance heights, cost) leave the run only as a file:
  // run-all keeps nothing of a suite's stdout but its summary.
  const MEASURE = 'local/verify-measure/villager-dress.jsonl'
  mkdirSync('local/verify-measure', { recursive: true })
  const record = (what, data) => {
    const line = { at: new Date().toISOString(), gl: VERIFY_GL ?? 'webgpu', what, ...data }
    console.log(`  villager-dress ${JSON.stringify(line)}`)
    appendFileSync(MEASURE, JSON.stringify(line) + '\n')
  }
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  // The frames carry the body they show: point 1293's code-built body is the
  // committed "before" (1293-*.png); since the glTF body (work-order "glTF
  // villager body") the same frames are 1294-*.png.
  const TAG = '1294'
  // The glTF body loads on the first medium/high visit; until it has arrived
  // the code-built body stands in. Wait for it: a figure on it has toe bones.
  const awaitGltfBody = async (label) => {
    for (let i = 0; i < 200; i++) {
      const n = await page.evaluate(() => {
        let k = 0
        window.__placeScene?.traverse((o) => {
          if (o.name === 'bone-toe.L') k++
        })
        return k
      })
      if (n > 0) return n
      await nextFrames(5)
    }
    // why not: the level's switch, and the load's own answer
    const why = await page.evaluate(async () => {
      const q = await import('/src/config/quality.ts')
      const level = window.__ui.getState().detailLevel
      const fetched = performance.getEntriesByType('resource').filter((e) => e.name.includes('villager.glb')).length
      const persons = performance.getEntriesByName('villager-gltf-person').length
      const skel = new Set()
      window.__placeScene?.traverse((o) => o.isSkinnedMesh && skel.add(o.skeleton.bones.length))
      const m = await import('/src/render/villagerAsset.ts')
      let load
      try {
        const a = await m.loadVillagerAsset()
        load = `loaded, ${a.bones.length} bones`
      } catch (e) {
        load = `failed: ${e}`
      }
      return { level, gltf: q.QUALITY_PRESETS[level]?.figureGltfBody, fetched, persons, skeletons: [...skel], load }
    })
    check(`${label}: the glTF villager body arrived`, false, `no figure with toe bones after 1000 frames: ${JSON.stringify(why)}`)
    return 0
  }
  const PEOPLES = (process.env.DRESS_PEOPLES ?? 'zulu,pedi,san,wayeyi,bemba,lunda,bambundu,maasai,somali,swahili,baganda,sidama,tuareg,berbers,nubians,hausa,bambara,mandinka,fang,mongo,mbuti,banda').split(',')
  const villageOf = (p) => (p === 'berbers' ? 'berber' : p === 'nubians' ? 'nubian' : p) + '-village'
  // A clear line of sight from the player to every figure of a row `d` metres
  // ahead, on one of 16 bearings (and, failing that, a little nearer or
  // farther): the probe's first surface must lie at or behind each figure, at
  // a child's chest height and an adult's. The full row is 8 figures 0.9 m
  // apart, so a fence or a hut that hides only the children is caught too.
  // `exact`: stand the row at exactly `d` (the age-readability distances are
  // the measurement, so no nearer or farther fallback may relabel them).
  const stageRow = (d, only, exact = false) =>
    page.evaluate(
      ({ d, only, exact }) => {
        const p = window.__placePlayer
        const best = { score: -1 }
        // the row staged before must not block the probes for the next one
        const hidden = []
        window.__placeScene.getObjectByName('dress-lineup')?.traverse((o) => {
          if (o.visible) hidden.push(o)
          o.visible = false
        })
        // The place's own people count as blockers too: a villager who walks
        // up to address the player, or stands in a sight line for the whole
        // wait, hid the 22 m pair (WebGL 2) and the Fang row (full suite).
        const cam = window.__placeCamera.position
        const people = []
        window.__placeScene.traverse((o) => {
          if (o.name !== 'figure-head') return
          for (let n = o.parent; n; n = n.parent) if (n.name === 'dress-lineup') return // the row being re-staged
          const h = o.getWorldPosition(new cam.constructor())
          people.push(h, h.clone().setY(h.y - 0.5))
        })
        const personOnLine = (x, y, z) =>
          people.some((h) => {
            const sx = x - cam.x, sy = y - cam.y, sz = z - cam.z
            const rx = h.x - cam.x, ry = h.y - cam.y, rz = h.z - cam.z
            const k = (rx * sx + ry * sy + rz * sz) / (sx * sx + sy * sy + sz * sz)
            if (k <= 0 || k >= 1) return false
            return Math.hypot(rx - k * sx, ry - k * sy, rz - k * sz) < 0.8
          })
        const half = only ? 0.45 : 3.15
        const lateral = only ? [-half, half] : [-half, -2.25, -1.35, -0.45, 0.45, 1.35, 2.25, half]
        for (const dist of exact ? [d] : [d, d * 0.85, d * 1.2]) {
          for (let k = 0; k < 16; k++) {
            const yaw = p.yaw + (k * Math.PI) / 8
            const fx = -Math.sin(yaw)
            const fz = -Math.cos(yaw)
            const cx = p.x + fx * dist
            const cz = p.z + fz * dist
            let clear = 0
            for (const s of lateral) {
              const x = cx + Math.cos(yaw) * s
              const z = cz - Math.sin(yaw) * s
              for (const y of [0.5, 1.0]) {
                const hit = window.__placeRayHit?.(x, y, z)
                // an absolute tolerance: a ratio would let a wall 0.6 m before
                // a subject 32 m away pass as clear
                const clearTo = !hit || hit.hitDistance == null || hit.hitDistance >= hit.targetDistance - 0.15
                if (clearTo && !personOnLine(x, y + 0.3, z)) clear++
              }
            }
            if (clear > best.score) Object.assign(best, { score: clear, of: lateral.length * 2, yaw, cx, cz, dist })
            if (clear === lateral.length * 2) break
          }
          if (best.score === best.of) break
        }
        for (const o of hidden) o.visible = true
        p.yaw = best.yaw
        p.pitch = -0.08
        window.__dressLineup({ x: best.cx, z: best.cz, yaw: best.yaw, only })
        return best
      },
      { d, only, exact },
    )
  // Whether a passer-by of the village's own life stands between the camera
  // and a figure of the row (a carrier with a basket hid the Mongo young man):
  // any other figure's head or chest (`figure-head`, on every drawn person — a
  // villager, a porter, a vignette's actor) within 0.6 m of a sight line to a
  // head or chest of the row, nearer than the row.
  const rowHidden = () =>
    page.evaluate(() => {
      const scene = window.__placeScene
      const cam = window.__placeCamera.position
      const row = scene.getObjectByName('dress-lineup')
      if (!row) return false
      const V = cam.constructor
      const inRow = (o) => {
        for (let n = o.parent; n; n = n.parent) if (n === row) return true
        return false
      }
      const targets = []
      const others = []
      scene.traverse((o) => {
        if (o.name !== 'figure-head') return
        // the head and the chest below it: a walker's body hides a child's
        // head even where the walker's own head passes above the sight line
        const h = o.getWorldPosition(new V())
        ;(inRow(o) ? targets : others).push(h, h.clone().setY(h.y - 0.5))
      })
      const seg = new V()
      const rel = new V()
      let best = { d: Infinity }
      for (const t of targets)
        for (const p of others) {
          seg.subVectors(t, cam)
          rel.subVectors(p, cam)
          const k = rel.dot(seg) / seg.lengthSq()
          // the whole sight line up to the subject (row members are excluded by
          // identity above, so a walker just in front of one still counts)
          if (k <= 0 || k >= 1) continue
          const d = rel.addScaledVector(seg, -k).length()
          if (d < best.d) best = { d, k }
        }
      window.__rowHiddenDebug = { targets: targets.length, others: others.length, ...best }
      return best.d < 0.6
    })
  const awaitRowClear = async () => {
    for (let i = 0; i < 120 && (await rowHidden()); i++) await nextFrames(5)
  }
  // Stage, draw, wait for passers-by; a row still hidden, or staged with no
  // bearing fully clear (a walker or a child beside the camera crosses nearly
  // every sight line), is waited out and stood again — bounded by
  // ROW_STAGING (rowStaging.mjs); the gate after it stays strict.
  const stageClear = async (label, d, only, exact = false) => {
    let at = null
    const t0 = Date.now()
    for (let attempt = 0; ; attempt++) {
      at = await stageRow(d, only, exact)
      await nextFrames(4)
      await awaitPlaceDrawn(attempt ? `${label}, re-staged` : label)
      await awaitRowClear()
      const why = restageReason(at, await rowHidden(), attempt, Date.now() - t0)
      if (!why) break
      if (why === 'blocked') await nextFrames(ROW_STAGING.waitFrames)
    }
    return at
  }
  // What the row is drawn with: skinned meshes on medium/high, none on low.
  const rowBodies = () =>
    page.evaluate(() => {
      const row = window.__placeScene.getObjectByName('dress-lineup')
      if (!row) return null
      let skinned = 0
      let heads = 0
      let gltf = 0
      const meshes = new Set()
      row.traverse((o) => {
        if (o.isSkinnedMesh) {
          skinned++
          meshes.add(o.name)
          if (o.skeleton.bones.some((b) => b.name === 'bone-toe.L')) gltf++
        }
        if (o.name === 'figure-head') heads++
      })
      return { figures: row.children.length, skinned, heads, gltf, meshes: [...meshes].sort() }
    })

  // THE GPU LOAD the run has built up (point 1446): the renderer's tracked
  // memory and its cached pipelines, read on entering the section and in every
  // village, so a run that loses Chrome's GPU process shows what grew before it.
  const gpuLoad = (where) =>
    page
      .evaluate(() => {
        const r = window.__renderer
        const m = r?.info?.memory ?? {}
        const mb = (b) => (b == null ? null : Math.round(b / 1e5) / 10)
        return {
          pipelines: r?._pipelines?.caches?.size ?? null,
          programs: m.programs ?? null,
          geometries: m.geometries ?? null,
          textures: m.textures ?? null,
          texturesMB: mb(m.texturesSize),
          attributesMB: mb(m.attributesSize),
          totalMB: mb(m.total),
          renderTargets: m.renderTargets ?? null,
          heapMB: performance.memory ? mb(performance.memory.usedJSHeapSize) : null,
        }
      })
      .then((load) => record('gpu-load', { where, ...load }))
      // Diagnostics only: an unreadable load never stops the checks.
      .catch((e) => record('gpu-load', { where, unavailable: String(e?.message ?? e).slice(0, 200) }))
  await gpuLoad('section start')
  // A FRESH PAGE at the section start (point 1446). The per-village reload that
  // once freed the leaked pipelines, morph textures and heap is lifted: both are
  // bounded since points 1447 and 1566, and the dev leak watch pins them.
  // DRESS_REBOOT_EVERY=<n> restores a reload every n villages for diagnosis.
  const REBOOT_EVERY = Number(process.env.DRESS_REBOOT_EVERY ?? 0)
  const freshPage = async () => {
    await page.goto(BASE)
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.waitForFunction(() => window.__game && window.__balance && window.__renderer, null, { timeout: 90000 })
    await assertBackend(page)
    await nextFrames(30)
    await page.evaluate(() => {
      window.__balance.randomEventsEnabled = false
      window.__game.getState().setJournalOpen(false)
    })
    await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
    // THE LOAD COST of the glTF body (graphics-detail-levels.md): the file's
    // bytes, its parse, each distinct person's build, and every main-thread
    // block (long task) from entering the first village until it is drawn.
    await page.evaluate(() => {
      window.__dressLongTasks = []
      try {
        new PerformanceObserver((l) => window.__dressLongTasks.push(...l.getEntries().map((e) => [Math.round(e.startTime), Math.round(e.duration)]))).observe({
          type: 'longtask',
        })
      } catch {
        window.__dressLongTasks = null
      }
    })
  }
  await freshPage()
  await gpuLoad('fresh page')
  let loadRecorded = false
  for (const [n, people] of PEOPLES.entries()) {
    if (REBOOT_EVERY > 0 && n > 0 && n % REBOOT_EVERY === 0) {
      await freshPage()
      await gpuLoad('fresh page')
    }
    await goToPlace(villageOf(people))
    await awaitGltfBody(people)
    await gpuLoad(villageOf(people))
    // Which texture kinds changed since the last village (point 1447): the
    // counters say how many textures stay resident, this names them.
    await page
      .evaluate(() => window.__renderLeak?.textureKinds?.()?.filter((k) => k.delta !== 0).map((k) => `${k.delta > 0 ? '+' : ''}${k.delta} ${k.kind} =${k.count}`) ?? null)
      .then((changed) => record('texture-census', { village: villageOf(people), changed }))
      .catch((e) => record('texture-census', { village: villageOf(people), error: String(e?.message ?? e) }))
    if (!loadRecorded) {
      loadRecorded = true
      await nextFrames(10)
      const load = await page.evaluate(() => {
        const res = performance.getEntriesByType('resource').find((e) => e.name.includes('villager.glb'))
        const m = (n) => performance.getEntriesByName(n).map((e) => Math.round(e.duration * 10) / 10)
        const sum = (a) => Math.round(a.reduce((s, x) => s + x, 0))
        const parse = performance.getEntriesByName('villager-glb-parse')[0]
        // the main-thread blocks the body's arrival caused: the long tasks
        // overlapping its parse and its person/figure builds
        const builds = ['villager-glb-parse', 'villager-gltf-person', 'villager-gltf-figure'].flatMap((n) => performance.getEntriesByName(n))
        const from = Math.min(...builds.map((e) => e.startTime))
        const to = Math.max(...builds.map((e) => e.startTime + e.duration))
        const lt = window.__dressLongTasks ?? []
        const during = lt.filter(([s, d]) => s < to && s + d > from).map(([, d]) => d)
        return {
          bytes: parse?.detail?.bytes ?? null,
          transferSize: res?.transferSize ?? null,
          fetchMs: res ? Math.round(res.duration) : null,
          parseMs: parse ? Math.round(parse.duration) : null,
          persons: m('villager-gltf-person').length,
          personMsTotal: sum(m('villager-gltf-person')),
          figures: m('villager-gltf-figure').length,
          figureMsTotal: sum(m('villager-gltf-figure')),
          longTasks: lt.map(([, d]) => d),
          gltfSpanMs: Math.round(to - from),
          longTasksDuringGltf: during,
        }
      })
      record('gltf-load', { village: villageOf(people), ...load })
      check(
        'the glTF body loaded and was measured (bytes, parse, person builds)',
        !!load.bytes && load.parseMs != null && load.persons > 0,
        JSON.stringify(load),
      )
    }
    // drawn first (the pipeline wait steps frames, and walkers walk on), then
    // clear, so the shutter below opens a few frames after the clear reading
    const at = await stageClear(`${people} row`, 5.6)
    const hidden = await rowHidden()
    record('row-hidden', { people, ...(await page.evaluate(() => window.__rowHiddenDebug)) })
    const got = await rowBodies()
    check(
      `${people}: every sex and age group stands in the row in view, each one skinned mesh (body and dress merged)`,
      !!got && got.figures === 8 && got.heads === 8 && got.skinned === 8 && got.gltf === 8 && at.score === at.of && !hidden,
      JSON.stringify({ ...got, clear: `${at.score}/${at.of}`, dist: at.dist, hidden }),
    )
    await frame(shot(`${TAG}-dress-${people}`), {
      local: { x: at.cx, y: 0.7, z: at.cz },
      label: `${people}: staged row of villagers left to right girl child, boy, girl, young man, married woman, married man, old woman, old man, in the researched dress`,
    })
    await page.evaluate(() => window.__dressLineup(null))
  }

  // THE AGE-READABILITY DISTANCE: the young man and the elder side by side.
  await goToPlace('zulu-village')
  for (const d of [4, 8, 14, 22, 32]) {
    const at = await stageClear(`elder/young man ${d} m`, d, ['male-youth', 'male-elder'], true)
    const hidden = await rowHidden()
    // An occluded pair would read as a lost age cue: the shot must be clear.
    check(
      `elder and young man at ${d} m: staged at exactly that distance with a clear view`,
      at.dist === d && at.score === at.of && !hidden,
      JSON.stringify({ dist: at.dist, clear: `${at.score}/${at.of}`, hidden }),
    )
    // Drawn crown height and shoulder span (px) of each: the measurable part
    // of the age read — the rest is the frame, judged by looking.
    const px = await page.evaluate(() => {
      const cam = window.__placeCamera
      const row = window.__placeScene.getObjectByName('dress-lineup')
      const H = window.innerHeight
      const W = window.innerWidth
      const at = (o, dy = 0) => {
        const v = o.getWorldPosition(new o.position.constructor())
        v.y += dy
        return v.project(cam)
      }
      const out = {}
      for (const g of row.children) {
        const find = (n) => g.getObjectByName(n)
        const head = find('figure-head')
        const crown = at(head, 0.16 * head.getWorldScale(new head.position.constructor()).y)
        const foot = at(g)
        const l = at(find('bone-upperArm.L'))
        const r = at(find('bone-upperArm.R'))
        out[g.name.replace('dress-lineup-', '')] = {
          height: Math.round(((crown.y - foot.y) / 2) * H),
          shoulders: Math.round((Math.abs(l.x - r.x) / 2) * W),
        }
      }
      return out
    })
    record('elder-youth', { d, dist: at.dist, px })
    await frame(shot(`${TAG}-elder-youth-${String(d).padStart(2, '0')}m`), {
      local: { x: at.cx, y: 0.7, z: at.cz },
      label: `the Zulu young man (left) and the elder (right) side by side, ${d} m from the camera`,
    })
  }
  await page.evaluate(() => window.__dressLineup(null))

  // THE LOW PRESET keeps the primitive figure (user decision 04.10.2026).
  await page.evaluate(() => window.__ui.getState().setDetailLevel('low'))
  await nextFrames(6)
  const lowAt = await stageClear('low row', 5.6)
  const lowHidden = await rowHidden()
  const low = await rowBodies()
  check(
    'low preset: the row is the primitive figure in view — no skinned mesh, every head drawn',
    !!low && low.figures === 8 && low.skinned === 0 && low.heads === 8 && lowAt.score === lowAt.of && !lowHidden,
    JSON.stringify({ ...low, clear: `${lowAt.score}/${lowAt.of}`, hidden: lowHidden }),
  )
  await frame(shot(`${TAG}-dress-low-primitive`), {
    local: { x: lowAt.cx, y: 0.7, z: lowAt.cz },
    label: 'the low preset: the same Zulu row drawn as the primitive cone-and-sphere figure',
  })
  await page.evaluate(() => window.__dressLineup(null))

  // THE COST PER VILLAGE (graphics-detail-levels.md): the same village, the
  // same view, on each level; medium and high each once with the primitive
  // figure (the "before": `figureBodySegments` forced to 0 in the dev server's
  // live preset table), once with the code-built skinned body and once with the
  // glTF one — so the difference is the figures'.
  // Draw calls and triangles from the renderer's per-frame counters; the frame
  // time is the median of 60 rendered frames (a shared, software-rendered
  // machine: compare the levels, not the absolute milliseconds).
  // Every wait below is frame-driven; a page whose frames stop never answers.
  // A wall-clock cap per step turns that into a red naming village and level
  // (calibratable: DRESS_STEP_MS).
  const STEP_MS = Number(process.env.DRESS_STEP_MS ?? 120_000)
  const within = async (what, run) => {
    let timer
    const started = Date.now()
    try {
      return await Promise.race([
        run(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`cost probe stuck: ${what} (no answer within ${STEP_MS / 1000} s)`)), STEP_MS)
        }),
      ])
    } finally {
      clearTimeout(timer)
      const ms = Date.now() - started
      if (ms > 10_000) console.log(`  villager-dress cost step ${what}: ${Math.round(ms / 100) / 10} s`)
    }
  }
  costProbe: for (const people of (process.env.DRESS_COST ?? 'zulu,hausa,maasai').split(',')) {
    const row = {}
    let step = `${people} enter`
    try {
      await within(step, () => goToPlace(villageOf(people)))
      // `code`: the glTF body switched off (`figureGltfBody` false) — point
      // 1293's code-built body, the "before" of the glTF body.
      const runs = [['low', null], ['medium', 0], ['medium', null, 'code'], ['medium', null], ['high', 0], ['high', null, 'code'], ['high', null]]
      for (const [level, force, body] of runs) {
        const name = force === 0 ? `${level}-primitive` : body === 'code' ? `${level}-code` : level
        step = `${people} ${name} switch`
        await within(step, () => page.evaluate(
          async ({ l, force, code }) => {
            const q = await import('/src/config/quality.ts')
            window.__figureSegs ??= { medium: q.QUALITY_PRESETS.medium.figureBodySegments, high: q.QUALITY_PRESETS.high.figureBodySegments }
            for (const k of ['medium', 'high']) {
              q.QUALITY_PRESETS[k].figureBodySegments = force ?? window.__figureSegs[k]
              q.QUALITY_PRESETS[k].figureGltfBody = !code
            }
            // through another level, so every figure re-reads the table
            window.__ui.getState().setDetailLevel(l === 'low' ? 'medium' : 'low')
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
            window.__ui.getState().setDetailLevel(l)
          },
          { l: level, force, code: body === 'code' },
        ))
        step = `${people} ${name} settle`
        await within(step, async () => {
          await nextFrames(10)
          await awaitPlaceDrawn(`${people} ${name}`)
        })
        step = `${people} ${name} glTF body`
        if (level !== 'low' && force == null && body !== 'code') await within(step, () => awaitGltfBody(`${people} ${name}`))
        step = `${people} ${name} 61-frame sample`
        row[name] = await within(step, () => page.evaluate(
          () =>
            new Promise((resolve) => {
              const times = []
              const calls = []
              const tris = []
              let last = performance.now()
              const tick = (t) => {
                times.push(t - last)
                last = t
                const r = window.__renderer?.info?.render
                calls.push(r?.drawCalls ?? 0)
                tris.push(r?.triangles ?? 0)
                if (times.length < 61) return requestAnimationFrame(tick)
                const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]
                let figures = 0
                let skinned = 0
                let gltf = 0
                window.__placeScene.traverse((o) => {
                  if (o.name === 'inhabitant') figures++
                  if (o.isSkinnedMesh) skinned++
                  if (o.isSkinnedMesh && o.skeleton.bones.some((b) => b.name === 'bone-toe.L')) gltf++
                })
                resolve({ figures, skinned, gltf, drawCalls: med(calls), triangles: med(tris), frameMs: Math.round(med(times.slice(1)) * 10) / 10 })
              }
              requestAnimationFrame(tick)
            }),
        ))
      }
    } catch (e) {
        // the page may be wedged: record what was read, name the step, stop the probe
        record('cost', { village: `${people}-village`, row, stuck: step })
        check(`${people}: the cost probe answers at every step`, false, String(e?.message ?? e))
        break costProbe
    }
    record('cost', { village: `${people}-village`, row })
    check(
      `${people}: the cost probe read every level (low draws no skinned mesh, medium and high do)`,
      row.low.skinned === 0 &&
        row['medium-primitive'].skinned === 0 &&
        row.medium.skinned > 0 &&
        row.high.skinned > 0 &&
        row.low.drawCalls > 0 &&
        row['medium-code'].gltf === 0 &&
        row.medium.gltf === row.medium.skinned &&
        row.high.gltf === row.high.skinned,
      JSON.stringify(row),
    )
  }
  await page.evaluate(async () => {
    const q = await import('/src/config/quality.ts')
    for (const k of ['medium', 'high']) q.QUALITY_PRESETS[k].figureGltfBody = true
    window.__ui.getState().setDetailLevel('medium')
  })
}

// --- Walking villagers (work-order "walking villagers", absorbs point 350) ---
// The report: walkers gliding in a seated crouch, feet off the ground, legs and
// arms still, head carriers with one arm straight up beside a floating load,
// and a kneel that popped between two figures. Measured here on the drawn
// skinned body, per rendered frame: the lowest sole against the ground under
// the walker, a planted foot's drift along the ground, and that legs and arms
// really move; then judged by looking at a walker mid-stride, a head carrier
// and a kneel caught half-way down. The gait itself is pinned in
// src/render/figureWalk.test.ts.
if (section('village-walk')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  // The measured numbers, also into a file when asked (a passing check prints no detail).
  const report = (line) => {
    console.log(line)
    if (process.env.VILLAGE_WALK_REPORT) appendFileSync(process.env.VILLAGE_WALK_REPORT, `${VERIFY_GL ?? 'webgpu'} ${line.trim()}\n`)
  }
  const freezeLife = (on) => page.evaluate((v) => window.__placeFreezeLife?.(v), on)
  // The camera side-on to a walker (index; null: the task walker), about
  // `near` off its flank: the left flank first, then the right, nearer or
  // farther where the player cannot stand (a hut wall pushes it off, and the
  // figure leaves the picture), a little fore or aft of square where neither
  // sees it. A spot counts only when the subject is in the picture and the
  // first surface on the sight line to its hips and its head is its own body:
  // a hut wall or another villager in front is the next spot, and no spot at
  // all is no frame. `flanks` orders the flanks tried (+1: the figure's +x).
  let sideOnMisses = []
  const sideOn = async (walker, near, pitch, flanks = [1, -1]) => {
    sideOnMisses = []
    // Square first, then ever more oblique (at most 26 degrees off square): a
    // post in one sight line (measured: an unnamed cylinder blocked every one
    // of the former 18 spots at the kneeling task walker) leaves the next a
    // few degrees on clear. Each refused spot's reason is kept for the red.
    const spots = [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45].flatMap((turn) => flanks.flatMap((f) => [near, near * 0.85, near * 1.2, near * 0.7, near * 1.35].map((d) => [f, d, turn])))
    for (const [flank, dist, turn] of spots) {
      const want = await page.evaluate(({ walker, dist, pitch, flank, turn }) => {
        const g = walker === null ? window.__placeScene.getObjectByName('village-task-walker') : window.__placeWalkers.group(walker)
        const side = g.rotation.y + (flank * Math.PI) / 2 + turn
        const p = window.__placePlayer
        p.x = g.position.x + Math.sin(side) * dist
        p.z = g.position.z + Math.cos(side) * dist
        p.yaw = side
        p.pitch = pitch
        return { x: p.x, z: p.z, gx: g.position.x, gz: g.position.z }
      }, { walker, dist, pitch, flank, turn })
      await nextFrames(4)
      const at = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
      if (Math.hypot(at.x - want.x, at.z - want.z) >= 0.05) {
        sideOnMisses.push({ flank, dist, turn, why: 'moved', by: +Math.hypot(at.x - want.x, at.z - want.z).toFixed(2) })
        continue
      }
      const seen = await page.evaluate((walker) => {
        const g = walker === null ? window.__placeScene.getObjectByName('village-task-walker') : window.__placeWalkers.group(walker)
        const cam = window.__placeCamera
        if (!g?.visible || !cam || !window.__placeRayHit) return 'no subject'
        const V = g.position.constructor
        const own = new Set()
        g.traverse((o) => own.add(o.uuid))
        let mesh = null
        g.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o })
        // the low preset's primitive has no skeleton: its trunk pivots at the hip
        const hips = mesh ? mesh.skeleton.bones.find((b) => b.name === 'bone-hips') : g.getObjectByName('figure-trunk')
        const head = g.getObjectByName('figure-head')
        if (!hips || !head) return 'no hips or head'
        g.updateWorldMatrix(true, true)
        cam.updateMatrixWorld()
        // Inside the body the sight line meets the subject's own surface
        // first; a see-through surface (the rain's streaks) is looked past.
        const clearTo = (p) => {
          let from = cam.position.clone()
          for (let k = 0; k < 6; k++) {
            const hit = window.__placeRayHit(p.x, p.y, p.z, [from.x, from.y, from.z])
            if (hit.hitDistance === null || own.has(hit.hitUuid) || hit.hitDistance >= hit.targetDistance - 0.25) return true
            const by = window.__placeScene.getObjectByProperty('uuid', hit.hitUuid)
            if (![by?.material].flat().some((m) => m?.transparent)) {
              const chain = []
              for (let o = by; o && chain.length < 5; o = o.parent) if (o.name) chain.push(o.name)
              const at = from.clone().add(p.clone().sub(from).normalize().multiplyScalar(hit.hitDistance))
              const mat = [by?.material].flat()[0]
              const gp = by?.geometry?.parameters
              const wp = by ? by.getWorldPosition(p.clone()) : null
              const what = `${by?.isInstancedMesh ? 'instanced ' : ''}${gp ? JSON.stringify(gp).slice(0, 90) : ''} at ${wp ? `${wp.x.toFixed(2)} ${wp.y.toFixed(2)} ${wp.z.toFixed(2)}` : '?'} parent ${by?.parent?.type ?? ''} ${by?.parent?.parent?.type ?? ''}`
              return `blocked by ${by?.type ?? hit.hitUuid} ${by?.geometry?.type ?? ''} ${mat?.type ?? ''} ${mat?.name ?? ''} [${chain.join(' < ')}] at ${hit.hitDistance.toFixed(2)} of ${hit.targetDistance.toFixed(2)}, point ${at.x.toFixed(2)} ${at.y.toFixed(2)} ${at.z.toFixed(2)}, target y ${p.y.toFixed(2)}, eye y ${cam.position.y.toFixed(2)}; ${what}`
            }
            from = from.clone().add(p.clone().sub(from).normalize().multiplyScalar(hit.hitDistance + 0.01))
          }
          return 'too many see-through surfaces'
        }
        for (const [name, p] of [['hips', hips.getWorldPosition(new V())], ['head', head.getWorldPosition(new V())]]) {
          const n = p.clone().project(cam)
          if (!(Math.abs(n.x) < 0.9 && Math.abs(n.y) < 0.9 && n.z < 1)) return `${name} out of the picture`
          const clear = clearTo(p)
          if (clear !== true) return `${name}: ${clear}`
        }
        return true
      }, walker)
      if (seen === true) return { x: want.gx, z: want.gz }
      sideOnMisses.push({ flank, dist, turn, why: seen })
    }
    return null
  }
  // The walk gait proper: the glTF body's walk share at its own ground speed
  // (`userData.gait`, skinnedFigure.tsx), so a walker brisk enough to blend
  // into the jog — no planted stance through its flight — is never the subject.
  const WALK_ONLY = 0.98
  await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
  await goToPlace('zulu-village')
  const tol = await page.evaluate(() => ({ ...(window.__villagerMotion ?? {}) }))
  const FOOT_TOL = (tol.footGroundTolerance ?? 0.02) + 0.02 // + the slope under a stride
  const SLIP_TOL = (tol.stanceSlipTolerance ?? 0.03) + 0.01 // + one frame's sampling
  // A walker that is out, walking (on the walk gait), not lingering, skinned
  // and drawn — AT ITS CRUISE PACE (the walk's smoothed speed within 10 % of
  // its route pace: one just through its door is still easing up, reads as a
  // walk for a frame and jogs the next), heading straight at its waypoint
  // with at least WALK_LEFT metres of that straight leg to go (a turn adds
  // its step to the walk's speed and tips a brisk walker into the jog band),
  // and of those the slowest cruiser. The census names every walker out
  // when none qualifies.
  const WALK_LEFT = 3
  const walkers = (arg) => {
    const w = window.__placeWalkers
    if (!w) return { pick: null, census: [] }
    const census = []
    for (let i = 0; i < w.states.length; i++) {
      const s = w.states[i]
      const g = w.group(i)
      if (!g || !g.visible || s.mode !== 'walk' || s.pause > 0) continue
      if (s.seg === 0 || s.seg >= s.route.length - 2) continue // not on a door leg
      let skinned = false
      let gait = null
      let walk = null
      g.traverse((o) => {
        if (o.isSkinnedMesh) skinned = true
        if (o.userData.gait && !gait) gait = o.userData.gait
        if (o.userData.walk && !walk) walk = o.userData.walk
      })
      const unit = g.getWorldScale(g.position.clone()).x || 1
      const pace = walk ? walk.speed * unit : 0
      // Ground left before the next stop: the errand (seg 3 lingers) or the door leg.
      const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
      const r = s.route
      const left = len([s.x, s.z], r[s.seg + 1])
      const bearing = Math.atan2(r[s.seg + 1][0] - s.x, r[s.seg + 1][1] - s.z)
      const off = Math.abs(Math.atan2(Math.sin(bearing - s.yaw), Math.cos(bearing - s.yaw)))
      const row = { i, skinned, walk: gait ? +gait.walk.toFixed(3) : null, pace: +pace.toFixed(2), cruise: w.speeds[i], left: +left.toFixed(1), off: +off.toFixed(2) }
      census.push(row)
      row.ok = skinned && !!gait && gait.walk >= arg.walkOnly && Math.abs(pace - w.speeds[i]) <= 0.1 * w.speeds[i] && left >= arg.walkLeft && off <= 0.15
    }
    // The slowest qualifying walker: furthest from the jog band.
    const ok = census.filter((c) => c.ok).sort((a, b) => a.cruise - b.cruise)
    return { pick: ok.length ? ok[0].i : null, census }
  }
  // The pick is kept from the very frame that found it: life runs on between
  // two evaluates, and a walker re-asked a frame later can have drifted out of
  // the cruise band (measured 16.10.2026, full WebGPU run: found, then no pick).
  const found = await stepUntil((arg) => {
    const r = new Function('arg', `return (${arg.fn})(arg)`)(arg)
    if (r.pick !== null) window.__verifyWalkPick = r
    return r.pick !== null
  }, { fn: walkers.toString(), walkOnly: WALK_ONLY, walkLeft: WALK_LEFT }, 3600)
  const chosen = found
    ? await page.evaluate(() => window.__verifyWalkPick)
    : await page.evaluate(walkers, { walkOnly: WALK_ONLY, walkLeft: WALK_LEFT })
  check('village walk: a villager is out walking on the skinned body', found, found ? '' : `no walker out at cruise on the walk gait with ${WALK_LEFT} m to go: ${JSON.stringify(chosen.census)}`)
  const who = found ? chosen.pick : null
  // A walker out but none on the skinned body would skip every gait check
  // below: that is a red, never a quiet pass.
  check('village walk: the walker measured is drawn on the skinned body', who !== null, found ? 'walkers out, none skinned' : 'no walker out')
  if (who !== null) {
    // Per frame: the lowest sole over the ground, each foot's position, the
    // thigh and upper-arm swing.
    const readFeet = (i) =>
      page.evaluate((i) => {
        const w = window.__placeWalkers
        const g = w.group(i)
        const s = w.sample(i)
        let mesh = null
        g.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o })
        if (!mesh) return null
        const V = mesh.position.constructor
        const bone = (n) => mesh.skeleton.bones.find((b) => b.name === `bone-${n}`)
        const idx = (n) => mesh.skeleton.bones.findIndex((b) => b.name === `bone-${n}`)
        const unit = g.getWorldScale(new V()).y
        // THE DRAWN SOLE: every vertex skinned wholly to the foot bone, carried
        // through the bones as the GPU does (`getVertexPosition`), its lowest
        // point — so a tilted or deformed foot is measured, not assumed flat.
        const skinned = []
        g.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o) })
        const soleVerts = (n) =>
          skinned.flatMap((m) => {
            m.userData.soleVerts ??= {}
            if (!m.userData.soleVerts[n]) {
              const b = m.skeleton.bones.findIndex((q) => q.name === `bone-${n}`)
              const si = m.geometry.attributes.skinIndex
              const sw = m.geometry.attributes.skinWeight
              const list = []
              for (let v = 0; si && sw && v < si.count; v++) {
                for (let c = 0; c < 4; c++) if (si.getComponent(v, c) === b && sw.getComponent(v, c) > 0.99) list.push(v)
              }
              m.userData.soleVerts[n] = list
            }
            return m.userData.soleVerts[n].map((v) => m.localToWorld(m.getVertexPosition(v, new V())).y)
          })
        const feet = ['foot.L', 'foot.R'].map((n) => {
          // The walk's own contact: the ankle's bind height above its sole.
          const bind = new V().setFromMatrixPosition(mesh.skeleton.boneInverses[idx(n)].clone().invert())
          const at = bone(n).getWorldPosition(new V())
          const drawn = soleVerts(n)
          return { x: at.x, z: at.z, sole: at.y - bind.y * unit - s.groundHeight, drawnSole: drawn.length ? Math.min(...drawn) - s.groundHeight : null, verts: drawn.length }
        })
        // Fore/aft (body frame) of each hand and ankle: an arm swings against
        // its own side's leg when its hand is forward while that foot is back.
        const ahead = (n) => g.worldToLocal(bone(n).getWorldPosition(new V())).z
        return {
          feet,
          thigh: [bone('thigh.L').rotation.x, bone('thigh.R').rotation.x],
          arm: [bone('upperArm.L').quaternion.x, bone('upperArm.R').quaternion.x],
          walk: (() => {
            let w = null
            g.traverse((o) => { if (o.userData.walk && !w) w = o.userData.walk })
            return w && { phase: w.phase, weight: w.weight, speed: w.speed, reach: w.reach, held: w.plants.map((p) => !!p.contact), off: w.plants.map((p) => [p.offset.x, p.offset.z]) }
          })(),
          gaitWalk: (() => {
            let q = null
            g.traverse((o) => { if (o.userData.gait && !q) q = o.userData.gait })
            return q ? q.walk : null
          })(),
          handZ: [ahead('hand.L'), ahead('hand.R')],
          footZ: [ahead('foot.L'), ahead('foot.R')],
          mode: s.mode,
          pause: s.pause,
          yaw: g.rotation.y,
          seg: w.states[i].seg,
          body: { x: g.position.x, z: g.position.z },
        }
      }, i)
    // Sampled in RUNS of consecutive walk-gait frames: a turn adds its step
    // to the walk's speed and can tip a brisk walker into the jog band for a
    // few frames, and a walker reaching its errand or door stops — either
    // ends the run, the probe waits out the dip (or takes the next walker that
    // qualifies) and samples on. Stances and slips are measured within a run
    // only; a gap never joins two runs.
    const samples = []
    const gaps = []
    let walker = who
    let runId = 0
    for (let f = 0; f < 600 && samples.length < 120; f++) {
      const r = walker === null ? null : await readFeet(walker)
      if (r && r.mode === 'walk' && r.pause === 0 && r.gaitWalk >= WALK_ONLY) {
        samples.push({ ...r, who: walker, run: runId })
      } else {
        if (samples.length && samples[samples.length - 1].run === runId) {
          gaps.push({ at: samples.length, who: walker, mode: r?.mode, gaitWalk: r?.gaitWalk == null ? null : +r.gaitWalk.toFixed(3), speed: r?.walk ? +r.walk.speed.toFixed(2) : null, seg: r?.seg })
          runId++
        }
        // Out of the walk altogether (lingering, at a door, indoors): the next walker.
        if (!r || r.mode !== 'walk' || r.pause > 0 || r.seg === 0 || r.seg >= 5) walker = (await page.evaluate(walkers, { walkOnly: WALK_ONLY, walkLeft: WALK_LEFT })).pick
      }
      await nextFrames(1)
    }
    const runs = new Set(samples.map((r) => r.run)).size
    if (process.env.VILLAGE_WALK_DUMP) (await import('node:fs')).writeFileSync(process.env.VILLAGE_WALK_DUMP, JSON.stringify(samples))
    // The lowest DRAWN sole point each frame (the transformed foot geometry).
    const footVerts = samples.length ? Math.min(...samples.flatMap((r) => r.feet.map((f) => f.verts))) : 0
    const lowest = samples.map((r) => Math.min(r.feet[0].drawnSole ?? Infinity, r.feet[1].drawnSole ?? Infinity))
    const worstGround = lowest.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    // While the walk holds a foot planted, its drawn sole must be on the
    // ground too — the ankle-height contact is only trusted where the drawn
    // foot agrees with it (no toe or heel through the ground or floating).
    let worstPlantedSole = 0
    for (const r of samples) for (const f of r.feet) if (Math.abs(f.sole) <= 0.002 && f.drawnSole !== null) worstPlantedSole = Math.max(worstPlantedSole, Math.abs(f.drawnSole))
    // A foot counts as planted while its sole is on the ground and the body
    // walks (a turn on the spot after a linger is not a stride); its drift is
    // measured over each such run. A run of one sample measures nothing, and a
    // walker whose soles never touch has no run at all — so the slip verdict
    // stands only on enough observed stances of several samples each.
    let worstSlip = 0
    let worstStance = null
    const stances = []
    const walking = (j) => j > 0 && samples[j].run === samples[j - 1].run && Math.hypot(samples[j].body.x - samples[j - 1].body.x, samples[j].body.z - samples[j - 1].body.z) > 0.01
    for (const k of [0, 1]) {
      let start = null
      let run = 0
      const close = () => {
        if (run > 0) stances.push(run)
        run = 0
      }
      for (const [j, r] of samples.entries()) {
        const f = r.feet[k]
        // Within 2 mm: a planted sole reads exactly 0, and a foot just lifting
        // into its swing (a few mm up) is no longer planted.
        if (Math.abs(f.sole) <= 0.002 && walking(j)) {
          run++
          start ??= { ...f, yaw: r.yaw, seg: r.seg }
          const slip = Math.hypot(f.x - start.x, f.z - start.z)
          if (slip > worstSlip) {
            worstSlip = slip
            // What the body did over that stance: its turn and its waypoint.
            const steps = samples.slice(samples.indexOf(r) - 6, samples.indexOf(r) + 1).map((q, j, a) => j ? +Math.hypot(q.body.x - a[j - 1].body.x, q.body.z - a[j - 1].body.z).toFixed(3) : 0)
            worstStance = { steps, turn: +Math.abs(Math.atan2(Math.sin(r.yaw - start.yaw), Math.cos(r.yaw - start.yaw))).toFixed(3), segFrom: start.seg, segTo: r.seg }
          }
        } else {
          start = null
          close()
        }
      }
      close()
    }
    const fullStances = stances.filter((n) => n >= 3).length
    const range = (a) => Math.max(...a) - Math.min(...a)
    const thighSwing = samples.length ? Math.max(range(samples.map((r) => r.thigh[0])), range(samples.map((r) => r.thigh[1]))) : 0
    const armSwing = samples.length ? Math.max(range(samples.map((r) => r.arm[0])), range(samples.map((r) => r.arm[1]))) : 0
    const counter = samples.filter((r) => Math.sign(r.thigh[0]) === -Math.sign(r.thigh[1]) && Math.abs(r.thigh[0]) > 0.05).length
    // Pearson correlation over the walk: each hand's fore/aft against its own
    // side's foot (opposite: negative) and against the other side's (with it).
    const corr = (a, b) => {
      const ma = a.reduce((x, y) => x + y, 0) / a.length
      const mb = b.reduce((x, y) => x + y, 0) / b.length
      let sab = 0
      let saa = 0
      let sbb = 0
      a.forEach((v, n) => {
        sab += (v - ma) * (b[n] - mb)
        saa += (v - ma) ** 2
        sbb += (b[n] - mb) ** 2
      })
      return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0
    }
    const col = (key, i) => samples.map((r) => r[key][i])
    const armVsLeg = samples.length > 2 ? [0, 1].map((i) => +corr(col('handZ', i), col('footZ', i)).toFixed(3)) : [0, 0]
    const armVsOther = samples.length > 2 ? [0, 1].map((i) => +corr(col('handZ', i), col('footZ', 1 - i)).toFixed(3)) : [0, 0]
    const gaitWalk = samples.length ? +Math.min(...samples.map((r) => r.gaitWalk)).toFixed(3) : null
    const detail = JSON.stringify({ frames: samples.length, runs, walkers: [...new Set(samples.map((r) => r.who))], gaps: gaps.slice(0, 4), gaitWalk, footVerts, worstGround: +worstGround.toFixed(4), worstPlantedSole: +worstPlantedSole.toFixed(4), worstSlip: +worstSlip.toFixed(4), stances: stances.length, fullStances, thighSwing: +thighSwing.toFixed(3), armSwing: +armSwing.toFixed(3), counter, armVsLeg, armVsOther, worstStance })
    report(`  village-walk ${detail}`)
    check('village walk: measured over at least 30 walking frames', samples.length >= 30, detail)
    check(`village walk: the lowest drawn sole sits on the ground every frame (≤ ${FOOT_TOL.toFixed(3)} m, transformed foot geometry)`, samples.length > 0 && footVerts > 0 && worstGround <= FOOT_TOL, detail)
    check(`village walk: a planted foot’s drawn sole is on the ground (≤ ${FOOT_TOL.toFixed(3)} m)`, footVerts > 0 && worstPlantedSole <= FOOT_TOL, detail)
    check('village walk: planted stances were observed (≥ 6 of three samples or more)', fullStances >= 6, detail)
    check(`village walk: a planted foot does not slide (≤ ${SLIP_TOL.toFixed(3)} m per stance)`, fullStances >= 6 && worstSlip <= SLIP_TOL, detail)
    check('village walk: the legs swing in counter-phase and the arms swing with them', thighSwing > 0.25 && armSwing > 0.03 && counter > 5, detail)
    check('village walk: each arm swings against its own side’s leg (hand forward while that foot is back)', armVsLeg.every((r) => r < -0.5) && armVsOther.every((r) => r > 0.5), detail)

    // MID-STRIDE, side-on: the camera stands three metres off his flank.
    // The first walker may have finished its errand during the gait sampling.
    const strideWalker = await page.evaluate(holdWalkerFrame, { find: findMidStride.toString(), args: { walkOnly: WALK_ONLY, preferred: who }, frames: 240 })
    if (strideWalker !== null) {
      try {
        const at = await sideOn(strideWalker, 3, -0.1)
        check('village walk: the camera found a free spot side-on to the walker', !!at, '')
        // MEASURED, NOT JUDGED BY EYE: at the shutter no other drawn
        // inhabitant stands inside the walker's striding body. Contact is a
        // striding walker against a standing figure, less the slop.
        const sepCfg = { r: 0.24, stride: 0.12, slop: 0.01 } // mirrors balance.villageLife.separation
        const near = await page.evaluate((who) => {
          const w = window.__placeWalkers
          const me = w.states[who]
          const self = w.group(who)
          const out = []
          window.__placeScene.traverse((o) => {
            if (o.name !== 'inhabitant') return
            for (let q = o; q; q = q.parent) if (!q.visible || q === self) return
            const v = o.getWorldPosition(new o.position.constructor())
            out.push(+Math.hypot(v.x - me.x, v.z - me.z).toFixed(3))
          })
          return out.sort((p, q) => p - q).slice(0, 3)
        }, strideWalker)
        const contact = sepCfg.r * 2 + sepCfg.stride - sepCfg.slop
        report(`  village-walk shutter nearest inhabitants ${JSON.stringify(near)} (contact ${contact.toFixed(2)} m)`)
        check(`village walk: no other inhabitant stands inside the photographed walker at the shutter (≥ ${contact.toFixed(2)} m)`, near.every((d) => d >= contact), JSON.stringify(near))
        if (at) await frame(shot('1295-village-walker-mid-stride'), {
          local: { x: at.x, y: 0.6, z: at.z },
          label: 'a Zulu villager walking, caught mid-stride side-on three metres off: one foot planted on the ground, the other swinging, arms countering the legs',
        })
      } finally {
        await freezeLife(false)
      }
    }
    check('village walk: a mid-stride moment was caught for the picture', strideWalker !== null, '')
  }

  // A HEAD CARRIER: the load sits on the crown, no hand above the load. The
  // carrier is one out on the walk gait (as the walker above), and the one
  // found is the one measured and photographed.
  const carrier = await page.evaluate(holdWalkerFrame, { find: findHeadCarrier.toString(), args: { walkOnly: WALK_ONLY }, frames: 3600 })
  check('village walk: a villager carries a load on the head', carrier !== null, '')
  if (carrier !== null) {
    try {
      const out = await page.evaluate(findHeadCarrier, { walkOnly: WALK_ONLY, who: carrier })
      const c = out === null ? null : await page.evaluate((i) => {
        const w = window.__placeWalkers
        const g = w.group(i)
        const V = g.position.constructor
        const crown = g.getObjectByName('figure-crown')
        const load = crown?.children.find((o) => o.visible)
        const head = g.getObjectByName('figure-head')
        const top = crown ? crown.getWorldPosition(new V()) : null
        const hands = ['hand-left', 'hand-right'].map((n) => g.getObjectByName(n)?.getWorldPosition(new V()).y ?? -1)
        // The crown rides the head BONE: walk up its parents.
        const chain = []
        for (let o = crown?.parent; o && o !== g; o = o.parent) chain.push(o.name)
        // The load's drawn base, in the crown's own frame: on it, not above.
        let base = null
        load?.traverse((o) => {
          if (!o.isMesh || base) return
          o.geometry.computeBoundingBox()
          const b = o.geometry.boundingBox
          base = crown.worldToLocal(o.localToWorld(new V((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2)))
        })
        // The DRAWN head under the crown: the vertices skinned wholly to the
        // head bone (scalp and headwear), carried through the bones as the GPU
        // does, in the crown's frame; the highest of them within 6 cm of its
        // axis is where the load must rest. Above it the load floats.
        let headTop = null
        g.traverse((m) => {
          if (!m.isSkinnedMesh || !crown) return
          const b = m.skeleton.bones.findIndex((q) => q.name === 'bone-head')
          const si = m.geometry.attributes.skinIndex
          const sw = m.geometry.attributes.skinWeight
          for (let v = 0; si && sw && v < si.count; v++) {
            let whole = false
            for (let k = 0; k < 4; k++) if (si.getComponent(v, k) === b && sw.getComponent(v, k) > 0.99) whole = true
            if (!whole) continue
            const q = crown.worldToLocal(m.localToWorld(m.getVertexPosition(v, new V())))
            if (Math.hypot(q.x, q.z) <= 0.06 && (headTop === null || q.y > headTop)) headTop = q.y
          }
        })
        return {
          i,
          x: g.position.x,
          z: g.position.z,
          onHeadBone: chain.includes('bone-head'),
          chain,
          // What hangs under the crown, for a base that is not found.
          underCrown: crown ? crown.children.map((o) => `${o.type}${o.visible ? '' : ' hidden'}`) : null,
          base: base ? { x: +base.x.toFixed(4), y: +base.y.toFixed(4), z: +base.z.toFixed(4) } : null,
          crownAboveHead: top && head ? top.y - head.getWorldPosition(new V()).y : null,
          // The crown over the drawn head top under it (figure units): 0 is a
          // load resting on the head.
          crownOverDrawnHead: headTop === null ? null : +(-headTop).toFixed(4),
          handsBelowCrown: top ? hands.every((h) => h < top.y + 0.05) : false,
        }
      }, out)
      check('head carrier: the carrier found is still out on the walk once life is held', !!c, '')
      // Every walker flagged as a carrier draws its basket under ITS crown, and
      // no other does. Read live ownership after any handovers.
      const crowns = await page.evaluate(() => {
        const w = window.__placeWalkers
        return w.loads().map((carries, k) => {
          const crown = w.group(k)?.getObjectByName('figure-crown')
          return { k, carries, load: !!crown?.children.some((o) => o.visible) }
        })
      })
      check('head carrier: each walker carries a basket exactly when it is flagged a carrier',
        crowns.every((o) => o.carries === o.load), JSON.stringify(crowns))
      if (c) {
        const d = JSON.stringify(c)
        check('head carrier: the load’s crown hangs from the head bone (it rides the head, never a fixed height)', c.onHeadBone && c.crownAboveHead > 0, d)
        check('head carrier: the load’s base sits on the crown (within 1 cm)', !!c.base && Math.hypot(c.base.x, c.base.y, c.base.z) <= 0.01, d)
        check('head carrier: the crown rests on the drawn head under it (within 2 cm) — the load neither floats nor sinks', c.crownOverDrawnHead !== null && Math.abs(c.crownOverDrawnHead) <= 0.02, d)
        check('head carrier: no hand is raised above the head — the balanced carrier keeps both arms free', c.handsBelowCrown, d)
        const seen = await sideOn(c.i, 3.2, -0.04)
        check('head carrier: the camera found a free spot side-on to the carrier', !!seen, '')
        if (seen) await frame(shot('1295-village-head-carrier'), {
          local: { x: c.x, y: 1.2, z: c.z },
          label: 'a Zulu villager walking with a basket on the head: the basket sits on the crown, both arms swing free',
        })
      }
    } finally {
      await freezeLife(false)
    }
  }

  // THE KNEEL TRANSITION (point 350): the task walker kneels at its work by
  // folding down, never by swapping to a second, squashed figure — observed
  // over one WHOLE kneel, frame by frame in the page: walking up, down, held,
  // up again, walking off. Its kneel fraction is the figure's own (the skinned
  // walk's `kneel`, the primitive's dev `userData.kneel`); its height is the
  // drawn hips bone over its bind height (skinned) or the drawn head (primitive).
  const kneelSequence = (capMs) =>
    page.evaluate((capMs) => new Promise((resolve) => {
      const t0 = performance.now()
      const out = []
      let stage = 'walk' // walk → down → up → off
      let upAt = null
      let ticks = 0
      let shown = 0
      const tick = () => {
        ticks++
        const g = window.__placeScene.getObjectByName('village-task-walker')
        if (g?.visible) {
          shown++
          const V = g.position.constructor
          const figs = []
          g.traverse((o) => { if (o.name === 'inhabitant') figs.push(o) })
          const fig = figs[0]
          let mesh = null
          fig.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o })
          const k = mesh ? fig.userData.walk?.kneel : fig.userData.kneel
          let height = null
          if (mesh) {
            const hips = mesh.skeleton.bones.find((b) => b.name === 'bone-hips')
            const bind = new V().setFromMatrixPosition(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(hips)].clone().invert()).y
            height = hips.position.y / bind
          } else {
            const head = fig.getObjectByName('figure-head')
            height = head ? fig.worldToLocal(head.getWorldPosition(new V())).y : null
          }
          const sc = fig.getWorldScale(new V())
          const head = fig.getObjectByName('figure-head')
          // The primitive's lowest drawn points over the ground it stands on
          // (the group rides the ground), part by part (work-order 1301): its
          // BODY (trunk cone, the wrap's lower part), its LEGS, and its HANDS
          // — every transformed vertex, since a box corner of a tilted leg
          // lies outside the leg. The arms between and a head load left out.
          let lowest = null
          let lowestLegs = null
          let lowestHands = null
          if (!mesh) {
            fig.updateWorldMatrix(true, true)
            const ground = g.getWorldPosition(new V()).y
            const crown = fig.getObjectByName('figure-crown')
            const v = new V()
            fig.traverse((o) => {
              if (!o.isMesh || !o.visible || o.name === 'figure-arm') return
              for (let a = o.parent; a; a = a.parent) if (a === crown) return
              const pos = o.geometry.attributes.position
              let low = Infinity
              for (let n = 0; n < pos.count; n++) low = Math.min(low, v.fromBufferAttribute(pos, n).applyMatrix4(o.matrixWorld).y - ground)
              if (o.name === 'figure-leg') lowestLegs = lowestLegs === null ? low : Math.min(lowestLegs, low)
              else if (o.name === 'hand-left' || o.name === 'hand-right') lowestHands = lowestHands === null ? low : Math.min(lowestHands, low)
              else lowest = lowest === null ? low : Math.min(lowest, low)
            })
          }
          const hs = head?.getWorldScale(new V())
          out.push({
            x: g.position.x,
            z: g.position.z,
            k: typeof k === 'number' ? k : null,
            height,
            figures: figs.length,
            skinned: !!mesh,
            uniform: Math.abs(sc.x - sc.y) < 1e-6 && Math.abs(sc.y - sc.z) < 1e-6,
            lowest,
            lowestLegs,
            lowestHands,
            headRound: !hs || (Math.abs(hs.x - hs.y) < 1e-3 && Math.abs(hs.y - hs.z) < 1e-3),
          })
          const r = out[out.length - 1]
          if (stage === 'walk' && r.k === 0 && out.length > 1 && Math.hypot(r.x - out[out.length - 2].x, r.z - out[out.length - 2].z) > 1e-4) stage = 'ready'
          else if (stage === 'ready' && r.k === 1) stage = 'down'
          else if (stage === 'down' && r.k === 0) { stage = 'up'; upAt = { x: r.x, z: r.z } }
          else if (stage === 'up' && Math.hypot(r.x - upAt.x, r.z - upAt.z) > 0.3) return resolve({ complete: true, out, stage, ticks, shown })
        } else if (stage === 'walk' || stage === 'ready') {
          out.length = 0 // not out yet: start over when it comes out
          stage = 'walk'
        }
        if (performance.now() - t0 > capMs) return resolve({ complete: false, out, stage, ticks, shown, found: !!window.__placeScene.getObjectByName('village-task-walker') })
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }), capMs)
  /** Reads one observed kneel: complete, a transition both ways, standing
   *  for every step, one uniformly scaled figure with a round head. */
  const judgeKneel = (seq) => {
    const out = seq.out
    const first = out.findIndex((r) => r.k > 0)
    const full = out.findIndex((r, i) => i > first && r.k === 1)
    const back = out.findIndex((r, i) => i > full && r.k === 0)
    const span = (a, b) => out.slice(a, b).filter((r) => r.k > 0 && r.k < 1).length
    const downFrames = first >= 0 && full > first ? span(first, full) : 0
    const upFrames = full >= 0 && back > full ? span(full, back) : 0
    // Every translation from the first kneel frame on, with its kneel.
    let movedKneeling = 0
    for (let i = Math.max(1, first); first >= 0 && i < out.length; i++) {
      const moved = Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z) > 1e-4
      if (moved && (out[i].k !== 0 || out[i - 1].k !== 0)) movedKneeling++
    }
    const standing = first > 0 ? out[first - 1].height : null
    const knelt = full >= 0 ? Math.min(...out.slice(full, back > 0 ? back : undefined).filter((r) => r.k === 1).map((r) => r.height)) : null
    // The largest one-frame change of the drawn height through the transitions:
    // a pop would be the whole drop in one frame.
    let jump = 0
    for (let i = Math.max(1, first); first >= 0 && i <= back; i++) jump = Math.max(jump, Math.abs(out[i].height - out[i - 1].height))
    const drop = standing !== null && knelt !== null ? standing - knelt : 0
    return {
      complete: seq.complete,
      stage: seq.stage,
      ticks: seq.ticks,
      shown: seq.shown,
      found: seq.found,
      frames: out.length,
      downFrames,
      upFrames,
      movedKneeling,
      standing: standing !== null ? +standing.toFixed(3) : null,
      knelt: knelt !== null ? +knelt.toFixed(3) : null,
      jumpOfDrop: drop > 0 ? +(jump / drop).toFixed(3) : null,
      oneFigure: out.every((r) => r.figures === 1),
      uniform: out.every((r) => r.uniform),
      headRound: out.every((r) => r.headRound),
      skinned: [...new Set(out.map((r) => r.skinned))],
      kRead: out.every((r) => r.k !== null),
      worstLowest: out.some((r) => r.lowest !== null) ? +Math.max(...out.filter((r) => r.lowest !== null).map((r) => Math.abs(r.lowest))).toFixed(4) : null,
      // Legs and hands may lift off the ground (a raised hand, a leg in the
      // air); only sinking below it counts: the deepest point under it (0 above).
      sunkLegs: out.some((r) => r.lowestLegs !== null) ? +Math.max(0, ...out.filter((r) => r.lowestLegs !== null).map((r) => -r.lowestLegs)).toFixed(4) : null,
      sunkHands: out.some((r) => r.lowestHands !== null) ? +Math.max(0, ...out.filter((r) => r.lowestHands !== null).map((r) => -r.lowestHands)).toFixed(4) : null,
      legsSeen: out.filter((r) => r.lowestLegs !== null).length,
      kneelingHandsSeen: out.filter((r) => r.lowestHands !== null && r.k === 1).length,
      drop,
    }
  }
  const kneelChecks = (label, j) => {
    const d = JSON.stringify(j)
    check(`${label}: a whole kneel was observed — walking up, down, held, up, walking off`, j.complete && j.kRead, d)
    check(`${label}: going down and getting up are transitions over several frames, never a pop`, j.downFrames >= 3 && j.upFrames >= 3 && j.jumpOfDrop !== null && j.jumpOfDrop < 0.5, d)
    check(`${label}: the figure really folds down (drawn height at the kneel well under standing)`, j.drop > 0 && j.knelt < j.standing * 0.85, d)
    check(`${label}: no step is taken until it stands again (translation only at kneel 0)`, j.complete && j.movedKneeling === 0, d)
    check(`${label}: one figure throughout, uniformly scaled, the head round`, j.oneFigure && j.uniform && j.headRound, d)
  }
  const kneelSeen = judgeKneel(await kneelSequence(150000))
  report(`  kneel sequence (medium) ${JSON.stringify(kneelSeen)}`)
  check('kneel: the observed task walker is the skinned body', kneelSeen.skinned.length === 1 && kneelSeen.skinned[0] === true, JSON.stringify(kneelSeen))
  kneelChecks('kneel', kneelSeen)
  const halfway = await stepUntil(() => {
    const g = window.__placeScene.getObjectByName('village-task-walker')
    if (!g?.visible) return false
    let mesh = null
    g.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o })
    const hips = mesh?.skeleton.bones.find((b) => b.name === 'bone-hips')
    if (!hips) return false
    const bind = new hips.position.constructor().setFromMatrixPosition(mesh.skeleton.boneInverses[0].clone().invert()).y
    const f = hips.position.y / bind
    // Half-way by the KNEEL itself, not by a low hip alone: a hip that low
    // also comes from ducking through the hut doorway on the way out (measured
    // 16.10.2026, WebGL 2: caught 0.5 m inside the own hut, no side-on spot).
    const k = g.getObjectByName('inhabitant')?.userData.walk?.kneel
    return typeof k === 'number' && k > 0.05 && k < 0.95 && f > 0.55 && f < 0.9
  }, null, 7200)
  check('kneel: the task walker was caught on its way down or up', halfway, '')
  if (halfway) {
    await freezeLife(true)
    try {
      const k = await page.evaluate(() => {
        const g = window.__placeScene.getObjectByName('village-task-walker')
        const V = g.position.constructor
        let figures = 0
        g.traverse((o) => { if (o.name === 'inhabitant') figures++ })
        const fig = g.getObjectByName('inhabitant')
        const s = fig.getWorldScale(new V())
        const head = g.getObjectByName('figure-head')
        const hs = head.getWorldScale(new V())
        return {
          x: g.position.x,
          z: g.position.z,
          figures,
          uniform: Math.abs(s.x - s.y) < 1e-6 && Math.abs(s.y - s.z) < 1e-6,
          headRound: Math.abs(hs.x - hs.y) < 1e-3 && Math.abs(hs.y - hs.z) < 1e-3,
        }
      })
      check('kneel: one figure folds down — no second body swapped in, no squash, the head keeps its shape', k.figures === 1 && k.uniform && k.headRound, JSON.stringify(k))
      const seen = await sideOn(null, 2.6, -0.16)
      check('kneel: the camera found a free spot side-on to the task walker', !!seen, seen ? '' : JSON.stringify(sideOnMisses))
      if (seen) await frame(shot('1295-village-kneel-transition'), {
        local: { x: k.x, y: 0.5, z: k.z },
        label: 'the Zulu task walker half-way through kneeling down at its work, side-on: legs folding, head round, one figure',
      })
    } finally {
      await freezeLife(false)
    }
  }

  // The head load in the hands (work-order "the task walker takes its head
  // load off with its hands"): caught going down with the load between head
  // and ground, kneeling with it standing on the ground, and rising with it
  // between ground and head again — visible in every caught frame. The
  // timeline and the grip are pinned in src/scenes/place/taskWalkerLoad.test.ts.
  const loadPhase = (phase) => stepUntil((phase) => {
    const g = window.__placeScene.getObjectByName('village-task-walker')
    const load = g?.getObjectByName('task-walker-load')
    const k = g?.getObjectByName('inhabitant')?.userData.walk?.kneel
    if (!g?.visible || !load || typeof k !== 'number') return false
    const prev = window.__loadPhaseKneel ?? k
    window.__loadPhaseKneel = k
    const V = g.position.constructor
    g.updateWorldMatrix(true, true)
    const h = load.getWorldPosition(new V()).y - g.position.y
    const head = g.getObjectByName('figure-head').getWorldPosition(new V()).y - g.position.y
    let shown = true
    for (let o = load; o; o = o.parent) if (!o.visible) shown = false
    if (!shown) return false
    // caught by the load's own travel: the kneel (0.6 s) ends long before the
    // lowering (1.4 s) has brought the load clear of the head
    const prevH = window.__loadPhaseH ?? h
    window.__loadPhaseH = h
    const between = h > 0.2 && h < head - 0.3
    if (phase === 'down') return k > 0.2 && h < prevH - 1e-4 && between
    if (phase === 'ground') return k > 0.97 && h < 0.08
    return k < prev && h > prevH + 1e-4 && between
  }, phase, phase === 'down' ? 9000 : 2400)
  // Gripping from either side, in the load's own horizontal frame: each palm
  // reaches out to a face (at least 0.6 of the half-extent from the centre on
  // that axis, and that axis is its nearest face within 0.15), and the two faces
  // are opposite. The box clamp alone reads zero gaps for palms collapsed into
  // the middle or both on one face.
  const opposingGrip = (palms, half) => {
    const reach = palms.map(([x, z]) => [x / half[0], z / half[1]])
    const k = [0, 1].find((a) => {
      const [p, q] = reach.map((r) => r[a])
      return Math.sign(p) !== Math.sign(q) && reach.every((r) => Math.abs(r[a]) >= 0.6 && Math.abs(r[a]) >= Math.abs(r[1 - a]) - 0.15)
    })
    return { reach: reach.map((r) => r.map((v) => +v.toFixed(2))), ok: k !== undefined }
  }
  for (const [what, palms, half, want] of [
    ['two palms on one face', [[0.5, -0.4], [0.5, 0.4]], [0.5, 0.5], false],
    ['two palms on one long face of a narrow load', [[0.2, -0.4], [0.2, 0.4]], [0.2, 0.5], false],
    ["two palms collapsed into the load's middle", [[0.05, 0], [-0.05, 0]], [0.5, 0.5], false],
    ['two palms on one side of the centre', [[0.05, 0.05], [0.5, 0.5]], [0.5, 0.5], false],
    ['two palms on opposite faces', [[-0.5, 0.05], [0.5, -0.05]], [0.5, 0.5], true],
    ['two palms on opposite short faces of a narrow load', [[0.02, -0.5], [-0.02, 0.5]], [0.2, 0.5], true],
  ]) check(`head load: the grip check ${want ? 'accepts' : 'rejects'} ${what}`, opposingGrip(palms, half).ok === want, '')
  for (const [phase, name, label] of [
    ['down', '1432-village-load-set-down', 'the task walker kneeling down, its head load held in both hands on the way from its head to the ground'],
    ['ground', '1432-village-load-on-ground', 'the task walker kneeling at its work, its head load standing on the ground beside it'],
    ['up', '1432-village-load-pick-up', 'the task walker rising, its head load lifted in both hands on the way from the ground to its head'],
  ]) {
    const caught = await loadPhase(phase)
    check(`head load: the task walker was caught ${phase === 'down' ? 'setting its load down' : phase === 'ground' ? 'kneeling with its load on the ground' : 'picking its load up'}, the load visible`, caught, '')
    if (!caught) continue
    await freezeLife(true)
    try {
      if (phase !== 'ground') {
        // the drawn palms on the load, measured on the rig rather than the plan
        const gaps = await page.evaluate(() => {
          const g = window.__placeScene.getObjectByName('village-task-walker')
          const load = g.getObjectByName('task-walker-load')
          const V = g.position.constructor
          g.updateWorldMatrix(true, true)
          const lo = new V(Infinity, Infinity, Infinity)
          const hi = new V(-Infinity, -Infinity, -Infinity)
          load.traverse((o) => {
            if (!o.geometry) return
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
            const b = o.geometry.boundingBox
            for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
              const c = new V(x, y, z).applyMatrix4(o.matrixWorld)
              lo.min(c)
              hi.max(c)
            }
          })
          const palms = ['hand-left', 'hand-right'].map((n) => g.getObjectByName(n).getWorldPosition(new V()))
          // the load's box in its own frame, the palms relative to its centre
          const toLoad = load.matrixWorld.clone().invert()
          const llo = new V(Infinity, Infinity, Infinity)
          const lhi = new V(-Infinity, -Infinity, -Infinity)
          load.traverse((o) => {
            if (!o.geometry) return
            const m = toLoad.clone().multiply(o.matrixWorld)
            const b = o.geometry.boundingBox
            for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
              const c = new V(x, y, z).applyMatrix4(m)
              llo.min(c)
              lhi.max(c)
            }
          })
          const mid = new V().addVectors(llo, lhi).multiplyScalar(0.5)
          return {
            gaps: palms.map((p) => +new V().copy(p).clamp(lo, hi).distanceTo(p).toFixed(3)),
            local: palms.map((p) => {
              const q = p.clone().applyMatrix4(toLoad).sub(mid)
              return [q.x, q.z]
            }),
            half: [(lhi.x - llo.x) / 2, (lhi.z - llo.z) / 2],
          }
        })
        const grip = opposingGrip(gaps.local, gaps.half)
        check(`head load (${phase}): both drawn hands are on the load (gaps ${gaps.gaps.join(', ')} m ≤ 0.1)`, gaps.gaps.every((d) => d <= 0.1), '')
        check(`head load (${phase}): the hands hold it on opposite faces (reach per half-extent ${JSON.stringify(grip.reach)})`, grip.ok, '')
      }
      const at = await page.evaluate(() => {
        const g = window.__placeScene.getObjectByName('village-task-walker')
        return { x: g.position.x, z: g.position.z }
      })
      const seen = await sideOn(null, 2.6, -0.16)
      check(`head load (${phase}): the camera found a free spot side-on to the task walker`, !!seen, seen ? '' : JSON.stringify(sideOnMisses))
      if (seen) await frame(shot(name), { local: { x: at.x, y: 0.5, z: at.z }, label })
    } finally {
      await freezeLife(false)
    }
  }

  // THE LOW PRESET keeps the primitive figure, and items 1 and 5 hold for it
  // too: feet (the cone's base) on the ground, kneeling folded, never squashed
  // or popped, and up again before the first step.
  await page.evaluate(() => window.__ui.getState().setDetailLevel('low'))
  await nextFrames(8)
  const census = await page.evaluate(() => {
    const V = window.__placeScene.position.constructor
    let figures = 0
    let skinnedFigures = 0
    let kneeling = 0
    const bad = []
    const parts = { legs: { seen: 0, low: Infinity }, hands: { seen: 0, low: Infinity } }
    const sunk = []
    window.__placeScene.traverse((o) => {
      if (o.name !== 'inhabitant' || !o.visible) return
      figures++
      let skinned = false
      o.traverse((q) => { if (q.isSkinnedMesh) skinned = true })
      if (skinned) skinnedFigures++
      const head = o.getObjectByName('figure-head')
      if (!head) return
      // Kneeling by the figure's own kneel (work-order 1301: a kneeling
      // primitive keeps its trunk height, so its head no longer tells).
      const k = o.userData.dumpKneel
      if (typeof k === 'number' ? k < 0.5 : o.worldToLocal(head.getWorldPosition(new V())).y > 0.8) return // standing
      kneeling++
      const s = o.getWorldScale(new V())
      if (Math.abs(s.x - s.y) > 1e-6 || Math.abs(s.y - s.z) > 1e-6 || Math.abs(s.x - s.z) > 1e-6) bad.push({ s: [s.x, s.y, s.z] })
      // Its legs and hands over the ground under it (work-order 1301): every
      // transformed vertex, against the ground the figure's group stands on.
      if (skinned) return
      o.updateWorldMatrix(true, true)
      const ground = o.getWorldPosition(new V()).y
      const v = new V()
      o.traverse((m) => {
        if (!m.isMesh || !m.visible) return
        const part = m.name === 'figure-leg' ? 'legs' : m.name === 'hand-left' || m.name === 'hand-right' ? 'hands' : null
        if (!part) return
        const pos = m.geometry.attributes.position
        let low = Infinity
        for (let n = 0; n < pos.count; n++) low = Math.min(low, v.fromBufferAttribute(pos, n).applyMatrix4(m.matrixWorld).y - ground)
        parts[part].seen++
        if (low < parts[part].low) parts[part].low = low
        if (low < -0.02) sunk.push({ part, name: m.name, low: +low.toFixed(4), at: [+ground.toFixed(2)] })
      })
    })
    for (const p of Object.values(parts)) p.low = p.seen ? +p.low.toFixed(4) : null
    return { figures, skinnedFigures, kneeling, bad, parts, sunk: sunk.slice(0, 8) }
  })
  check('low preset: every villager drawn is the primitive figure (no skinned body)', census.figures > 0 && census.skinnedFigures === 0, JSON.stringify(census))
  check('low preset: every kneeling primitive figure keeps a uniform scale', census.kneeling > 0 && census.bad.length === 0, JSON.stringify(census))
  // Work-order 1301: every kneeling primitive in the village at once — the
  // weavers, the grillers, the task walker — its hands (at their work or at
  // rest) and any drawn legs over the ground under it, not only its body.
  report(`  low-preset kneelers ${JSON.stringify({ kneeling: census.kneeling, parts: census.parts, sunk: census.sunk })}`)
  check(`low preset: no kneeling primitive’s drawn hand sinks into the ground (≤ ${FOOT_TOL.toFixed(3)} m, transformed hand geometry)`,
    census.parts.hands.seen > 0 && census.parts.hands.low >= -FOOT_TOL, JSON.stringify(census.parts))
  check(`low preset: no kneeling primitive’s drawn leg sinks into the ground (≤ ${FOOT_TOL.toFixed(3)} m; ${census.parts.legs.seen} legs drawn)`,
    census.parts.legs.seen === 0 || census.parts.legs.low >= -FOOT_TOL, JSON.stringify(census.parts))
  // Grounding of the walking primitives, every frame for a while: the lowest
  // drawn point of each walker's body over the ground under it. Sampling runs
  // on past 60 frames until 30 walking samples exist (a single walker can
  // stop to idle mid-window), capped so an empty village still ends.
  const lowGround = []
  let lowFrames = 0
  for (let f = 0; f < 600 && (f < 60 || lowGround.length < 30); f++) {
    lowGround.push(...(await page.evaluate(() => {
      const w = window.__placeWalkers
      const V = window.__placeScene.position.constructor
      const rows = []
      for (let i = 0; w && i < w.states.length; i++) {
        const s = w.sample(i)
        const g = w.group(i)
        if (!s || !g?.visible || s.mode !== 'walk') continue
        let lowest = Infinity
        let skinned = false
        g.updateWorldMatrix(true, true)
        // The body it stands on (cone base, legs): arms and head load left out.
        const skip = new Set([g.getObjectByName('figure-crown')].filter(Boolean))
        g.traverse((o) => {
          if (o.isSkinnedMesh) skinned = true
          if (!o.isMesh || !o.visible || o.name === 'figure-arm' || o.name === 'hand-left' || o.name === 'hand-right') return
          for (let a = o.parent; a; a = a.parent) if (skip.has(a)) return
          o.geometry.computeBoundingBox()
          const b = o.geometry.boundingBox
          for (const cx of [b.min.x, b.max.x]) for (const cy of [b.min.y, b.max.y]) for (const cz of [b.min.z, b.max.z]) lowest = Math.min(lowest, o.localToWorld(new V(cx, cy, cz)).y)
        })
        rows.push({ i, skinned, off: lowest - s.groundHeight })
      }
      return rows
    })))
    await nextFrames(1)
    lowFrames = f + 1
  }
  const lowWorst = lowGround.reduce((m, r) => Math.max(m, Math.abs(r.off)), 0)
  const lowDetail = JSON.stringify({ samples: lowGround.length, frames: lowFrames, walkers: new Set(lowGround.map((r) => r.i)).size, skinned: lowGround.filter((r) => r.skinned).length, worstGround: +lowWorst.toFixed(4) })
  report(`  low-preset walkers ${lowDetail}`)
  check(`low preset: every walking primitive stands on the ground every frame (≤ ${FOOT_TOL.toFixed(3)} m)`, lowGround.length >= 30 && lowGround.every((r) => !r.skinned) && lowWorst <= FOOT_TOL, lowDetail)
  // The task walker's whole kneel, on the primitive.
  const lowKneel = judgeKneel(await kneelSequence(150000))
  report(`  kneel sequence (low) ${JSON.stringify(lowKneel)}`)
  check('low preset kneel: the observed task walker is the primitive figure', lowKneel.skinned.length === 1 && lowKneel.skinned[0] === false, JSON.stringify(lowKneel))
  kneelChecks('low preset kneel', lowKneel)
  check(`low preset kneel: the primitive stays on the ground through the kneel (≤ ${FOOT_TOL.toFixed(3)} m)`, lowKneel.worstLowest !== null && lowKneel.worstLowest <= FOOT_TOL, JSON.stringify(lowKneel))
  // Work-order 1301: the folded legs and the hands, not only the body — no
  // leg rim or half cylinder, and no resting hand, below the ground.
  // (The task walker wears its wrap to the ground and draws no legs; a legged
  // kneeler's fold is pinned exactly in figureWalk.test.ts.)
  check(`low preset kneel: no drawn leg sinks into the ground through the kneel (≤ ${FOOT_TOL.toFixed(3)} m; ${lowKneel.legsSeen} frames with legs)`,
    lowKneel.legsSeen === 0 || (lowKneel.sunkLegs !== null && lowKneel.sunkLegs <= FOOT_TOL), JSON.stringify(lowKneel))
  check(`low preset kneel: no drawn hand sinks into the ground, kneeling included (≤ ${FOOT_TOL.toFixed(3)} m, transformed hand geometry)`,
    lowKneel.kneelingHandsSeen > 0 && lowKneel.sunkHands !== null && lowKneel.sunkHands <= FOOT_TOL, JSON.stringify(lowKneel))

  // Freeze the first full-kneel frame while the box is still in the air. The
  // Zulu yard fire goes out in the rain the village starts in, and with it the
  // bundle carrier (measured 07.12.: only the jar carrier knelt). Hold the
  // weather dry for this shot, restored after it.
  const wetBefore = await page.evaluate(() => {
    const u = window.__ui.getState()
    const prev = u.seasonWetnessOverride
    u.setSeasonWetnessOverride(0)
    return prev
  })
  try {
    const heldBundle = await page.evaluate(holdWalkerFrame, { find: findBundleKneel.toString(), args: {}, frames: 21600 })
    check('low preset kneel: the bundle carrier was caught as it reached full kneel', heldBundle === true, '')
    if (heldBundle) {
      try {
        const height = await page.evaluate(() => {
          const g = window.__placeScene.getObjectByName('village-task-walker')
          return g.getObjectByName('task-walker-load').getWorldPosition(g.position.clone()).y - g.getWorldPosition(g.position.clone()).y
        })
        check('low preset kneel: the bundle is still above ground at the shutter', height > 0.1, `load base ${height.toFixed(3)} m above feet`)
        const at = await sideOn(null, 2.6, -0.16)
        check('low preset kneel: the camera found a free flank for the airborne bundle', !!at, JSON.stringify(sideOnMisses))
        if (at) await frame(shot('1492-village-kneel-low-bundle'), {
          local: { x: at.x, y: 0.5, z: at.z },
          label: 'low preset: the task walker first reaches full kneel with the bundle in front of its chest, clear of the wrap',
        })
      } finally {
        await freezeLife(false)
      }
    }
  } finally {
    await page.evaluate((prev) => window.__ui.getState().setSeasonWetnessOverride(prev), wetBefore)
  }

  // The low-preset kneel as a picture (work-order 1301): the task walker held
  // at full kneel, side-on — trunk at its standing height, arms full length
  // bent at the elbow, hands and wrap on the ground, nothing through it.
  // At kneel 1 the load can still be in its hands; wait until it stands on the ground.
  const lowKnelt = await stepUntil(() => {
    const g = window.__placeScene.getObjectByName('village-task-walker')
    const load = g?.getObjectByName('task-walker-load')
    if (!g?.visible || !load || g.getObjectByName('inhabitant')?.userData.kneel !== 1) return false
    g.updateWorldMatrix(true, true)
    return load.getWorldPosition(g.position.clone()).y - g.position.y < 0.08
  }, null, 7200)
  check('low preset kneel: the task walker was caught at full kneel, its load on the ground', lowKnelt, '')
  if (lowKnelt) {
    await freezeLife(true)
    try {
      const at = await page.evaluate(() => {
        const g = window.__placeScene.getObjectByName('village-task-walker')
        return { x: g.position.x, z: g.position.z }
      })
      // the flank away from the load it set down: measured, flank -1 looks
      // across the load, which hid the arms and hands
      const seen = await sideOn(null, 2.6, -0.16, [1])
      check('low preset kneel: the camera found a free spot side-on to the kneeling task walker', !!seen, seen ? '' : JSON.stringify(sideOnMisses))
      // side-on as drawn: the camera's horizontal view against the figure's world facing
      const aim = await page.evaluate(() => {
        const g = window.__placeScene.getObjectByName('village-task-walker')
        const cam = window.__placeCamera
        const V = g.position.constructor
        const face = new V(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new g.quaternion.constructor()))
        const view = cam.getWorldDirection(new V())
        const off = Math.abs(Math.atan2(face.x * view.z - face.z * view.x, face.x * view.x + face.z * view.z)) * (180 / Math.PI)
        return { off: +off.toFixed(1), groupYaw: +g.rotation.y.toFixed(3), playerYaw: +window.__placePlayer.yaw.toFixed(3), cam: [cam.position.x, cam.position.z].map((v) => +v.toFixed(2)), fig: [g.position.x, g.position.z].map((v) => +v.toFixed(2)) }
      })
      report(`  low-preset kneel aim ${JSON.stringify(aim)}`)
      check('low preset kneel: the camera looks at the kneeler from its flank (60–120° off its facing)', !!seen && aim.off >= 60 && aim.off <= 120, JSON.stringify(aim))
      if (seen) await frame(shot('1301-village-kneel-low'), {
        local: { x: at.x, y: 0.4, z: at.z },
        label: 'low preset: the Zulu task walker kneeling at its work, side-on — the primitive figure at full kneel, arms full length and bent at the elbow, hands and wrap on the ground, nothing sunk into it',
      })
    } finally {
      await freezeLife(false)
    }
  }
  await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
}

// --- Figure micro-structure (design.md line 64) -------------------------------
// The villagers and the traveller carry baked cloth / leather / skin structure,
// projected in the body's BIND-POSE space (render/materials.ts figureMicro*).
// Three pictures, judged by looking: a close first-person view of a villager
// (cloth weave, hide grain, skin), the same walker at two phases of its stride
// (the structure must stay on the limb, not swim across it), and the bird's-eye
// traveller — plus the traveller's temporal stability measured under TRAA.
if (section('figure-micro')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
  // One villager `d` ahead of the player with a clear sight line to its hips
  // and chest, on the first of 16 bearings that has one.
  const stageOne = (who, d) =>
    page.evaluate(
      ({ who, d }) => {
        const p = window.__placePlayer
        window.__dressLineup(null)
        for (let k = 0; k < 16; k++) {
          const yaw = p.yaw + (k * Math.PI) / 8
          const cx = p.x - Math.sin(yaw) * d
          const cz = p.z - Math.cos(yaw) * d
          const clear = [0.5, 0.9, 1.2].every((y) => {
            const hit = window.__placeRayHit?.(cx, y, cz)
            return !hit || hit.hitDistance == null || hit.hitDistance >= hit.targetDistance - 0.15
          })
          if (!clear) continue
          p.yaw = yaw
          p.pitch = -0.12
          window.__dressLineup({ x: cx, z: cz, yaw, only: [who] })
          return { cx, cz }
        }
        return null
      },
      { who, d },
    )
  for (const [village, who, label] of [
    ['zulu-village', 'female-adult', 'a Zulu married woman: bare skin, hide skirt, beadwork'],
    ['hausa-village', 'male-adult', 'a Hausa married man in his cotton robe'],
  ]) {
    await goToPlace(village)
    await page.evaluate(() => window.__placeFreezeLife?.(true))
    const at = await stageOne(who, 1.25)
    check(`figure micro-structure: ${village} ${who} staged close with a clear view`, !!at, 'no clear bearing at 1.25 m')
    if (!at) continue
    await nextFrames(4)
    const drawn = await page.evaluate(() => {
      const row = window.__placeScene.getObjectByName('dress-lineup')
      let skinned = null
      row?.traverse((o) => {
        if (o.isSkinnedMesh && !skinned) skinned = o
      })
      // the micro-structure kind rides in w of the second colour (figureBody.ts)
      const fib = skinned?.geometry.getAttribute('figureColour2')
      const kinds = fib?.itemSize === 4 ? [...new Set(Array.from({ length: fib.count }, (_, k) => fib.getW(k)))].sort() : []
      return { skinned: !!skinned, material: skinned?.material.name ?? null, normalNode: !!skinned?.material.normalNode, kinds }
    })
    check(
      `figure micro-structure: the ${village} ${who} is the skinned body with the micro-relief material and its skin plus garment kinds`,
      drawn.skinned && drawn.normalNode && drawn.kinds.includes(1) && drawn.kinds.some((k) => k === 2 || k === 3),
      JSON.stringify(drawn),
    )
    await frame(shot(`1380-figure-micro-${village.replace('-village', '')}-close`), {
      local: { x: at.cx, y: 0.8, z: at.cz },
      label: `${label}, 1.25 m from the eye: the cloth/leather/skin micro-structure at first-person height`,
    })
    await page.evaluate(() => window.__dressLineup(null))
    await page.evaluate(() => window.__placeFreezeLife?.(false))
  }

  // THE WALK-CYCLE PAIR: one walker, frozen at two phases of its stride with
  // the camera on the same flank of it, so the weave can be compared on the
  // limb from frame to frame.
  await goToPlace('hausa-village')
  // Every walker out on the walk, on the glTF body.
  const walkerAt = () =>
    page.evaluate(() => {
      const w = window.__placeWalkers
      const out = []
      if (!w) return out
      for (let i = 0; i < w.states.length; i++) {
        const s = w.states[i]
        const g = w.group(i)
        if (!g?.visible || s.mode !== 'walk' || s.pause > 0) continue
        let mesh = null
        g.traverse((o) => {
          if (o.isSkinnedMesh && !mesh) mesh = o
        })
        if (!mesh || !mesh.skeleton.bones.some((b) => b.name === 'bone-toe.L')) continue
        out.push(i)
      }
      return out
    })
  let who = null
  for (let f = 0; f < 600 && who === null; f += 10) {
    who = (await walkerAt())[0] ?? null
    if (who === null) await nextFrames(10)
  }
  check('figure micro-structure: a villager is out walking on the glTF body', who !== null, 'no skinned walker out in 600 frames')
  if (who !== null) {
    // The camera at the walker's flank, `dist` off, looking at it; returns the
    // stand it set.
    const flankView = (i, flank, dist) =>
      page.evaluate(
        ({ i, flank, dist }) => {
          const g = window.__placeWalkers.group(i)
          const side = g.rotation.y + (flank * Math.PI) / 2
          const p = window.__placePlayer
          p.x = g.position.x + Math.sin(side) * dist
          p.z = g.position.z + Math.cos(side) * dist
          p.yaw = side
          p.pitch = -0.3
          return { x: p.x, z: p.z }
        },
        { i, flank, dist },
      )
    // The pose, and whether the hips, both shins and the head project into the
    // picture with the first surface on each sight line the walker's own body
    // (a hut wall or a fence in front is no frame).
    const pose = (i) =>
      page.evaluate((i) => {
        const g = window.__placeWalkers.group(i)
        let mesh = null
        g.traverse((o) => {
          if (o.isSkinnedMesh && !mesh) mesh = o
        })
        const own = new Set()
        g.traverse((o) => own.add(o.uuid))
        const bone = (n) => mesh.skeleton.bones.find((b) => b.name === `bone-${n}`)
        const cam = window.__placeCamera
        g.updateWorldMatrix(true, true)
        cam.updateMatrixWorld()
        const V = g.position.constructor
        let why = null
        for (const n of ['hips', 'shin.L', 'shin.R', 'head']) {
          const p = bone(n).getWorldPosition(new V())
          const v = p.clone().project(cam)
          if (!(Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9 && v.z < 1)) {
            why = `${n} out of the picture`
            break
          }
          const hit = window.__placeRayHit?.(p.x, p.y, p.z)
          if (hit && hit.hitDistance !== null && !own.has(hit.hitUuid) && hit.hitDistance < hit.targetDistance - 0.25) {
            why = `${n} hidden at ${hit.hitDistance.toFixed(2)} of ${hit.targetDistance.toFixed(2)}`
            break
          }
        }
        return { thighL: bone('thigh.L').rotation.x, thighR: bone('thigh.R').rotation.x, inView: why === null, why, at: { x: g.position.x, z: g.position.z } }
      }, i)
    // The walker's screen box (CSS px) from its projected joints, padded.
    const walkerBox = (i) =>
      page.evaluate((i) => {
        const g = window.__placeWalkers.group(i)
        let mesh = null
        g.traverse((o) => {
          if (o.isSkinnedMesh && !mesh) mesh = o
        })
        const cam = window.__placeCamera
        const V = g.position.constructor
        const W = window.innerWidth
        const H = window.innerHeight
        const pts = ['head', 'foot.L', 'foot.R', 'hand.L', 'hand.R', 'hips']
          .map((n) => mesh.skeleton.bones.find((b) => b.name === `bone-${n}`).getWorldPosition(new V()).project(cam))
          .map((v) => [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H])
        const xs = pts.map((q) => q[0])
        const ys = pts.map((q) => q[1])
        const pad = 60
        const x = Math.max(0, Math.floor(Math.min(...xs) - pad))
        const y = Math.max(0, Math.floor(Math.min(...ys) - pad))
        return { x, y, width: Math.min(W - x, Math.ceil(Math.max(...xs) + pad) - x), height: Math.min(H - y, Math.ceil(Math.max(...ys) + pad) - y) }
      }, i)
    const pair = []
    const misses = []
    // Stand at a flank that holds the legs in the picture and is not pushed off.
    const standAt = async (flanks = [1, -1]) => {
      for (const flank of flanks) {
        for (const dist of [1.6, 1.9, 1.3, 2.3, 2.8]) {
          const want = await flankView(who, flank, dist)
          await nextFrames(3)
          const got = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
          if (Math.hypot(got.x - want.x, got.z - want.z) > 0.05) {
            misses.push({ flank, dist, why: 'moved' })
            continue
          }
          const p = await pose(who)
          if (p.inView) return { flank, dist, ...p }
          misses.push({ flank, dist, why: p.why })
        }
      }
      return null
    }
    // Frame A: the first walker out that a clear flank spot holds; life runs
    // on a little between tries, so a walker behind a hut comes out again.
    let a = null
    for (let tries = 0; tries < 8 && !a; tries++) {
      for (const i of await walkerAt()) {
        who = i
        await page.evaluate(() => window.__placeFreezeLife?.(true))
        a = await standAt()
        if (a) break
        await page.evaluate(() => window.__placeFreezeLife?.(false))
      }
      if (!a) await nextFrames(60)
    }
    check('figure micro-structure: walk frame A has the walker’s legs in clear view', !!a, `no flank spot at 1.3–2.8 m held any walker: ${JSON.stringify(misses.slice(-12))}`)
    if (a) {
      await frame(shot('1380-figure-micro-walk-a'), {
        local: { x: a.at.x, y: 0.6, z: a.at.z },
        label: `walk-cycle frame A: the Hausa walker side-on (thighs ${a.thighL.toFixed(2)} / ${a.thighR.toFixed(2)} rad); the cloth weave on the moving leg`,
      })
      pair.push(await capturePixels(page, 'walk-cycle pair, frame A', { clip: await walkerBox(who) }))
      // On to a clearly different phase of the stride: the leading thigh
      // swapped. Half a stride on, the walker may stand where the same flank
      // spot is blocked (every distance "moved": a wall at his side), so up to
      // four opposite-phase moments are tried before the frame is refused.
      const swappedNow = (aa) =>
        stepUntil(
          ({ i, a }) => {
            const g = window.__placeWalkers.group(i)
            let mesh = null
            g.traverse((o) => {
              if (o.isSkinnedMesh && !mesh) mesh = o
            })
            const t = (n) => mesh.skeleton.bones.find((b) => b.name === `bone-${n}`).rotation.x
            const d = t('thigh.L') - t('thigh.R')
            return Math.sign(d) !== Math.sign(a.thighL - a.thighR) && Math.abs(d) > 0.6 * Math.abs(a.thighL - a.thighR)
          },
          { i: who, a: aa },
          240,
        )
      let swapped = false
      let b = null
      const bMisses = []
      for (let attempt = 0; attempt < 4 && !b; attempt++) {
        await page.evaluate(() => window.__placeFreezeLife?.(false))
        if (attempt > 0) await nextFrames(20) // off this moment, on to the next stride
        swapped = await swappedNow(a)
        await page.evaluate(() => window.__placeFreezeLife?.(true))
        misses.length = 0
        if (swapped) b = await standAt([a.flank])
        bMisses.push(...misses)
      }
      misses.length = 0
      misses.push(...bMisses.slice(-10))
      check(
        'figure micro-structure: walk frame B shows the same walker at the opposite stride phase, legs in view',
        swapped && !!b && b.flank === a.flank,
        JSON.stringify({ swapped, a: a && { thighL: a.thighL, thighR: a.thighR, flank: a.flank }, b: b && { thighL: b.thighL, thighR: b.thighR, flank: b.flank }, misses }),
      )
      if (b) {
        await frame(shot('1380-figure-micro-walk-b'), {
          local: { x: b.at.x, y: 0.6, z: b.at.z },
          label: `walk-cycle frame B: the same walker half a stride on (thighs ${b.thighL.toFixed(2)} / ${b.thighR.toFixed(2)} rad); the weave must sit on the leg as in frame A`,
        })
        pair.push(await capturePixels(page, 'walk-cycle pair, frame B', { clip: await walkerBox(who) }))
        // Both crops side by side at one height, brightened ×2 for the eye (the
        // walker is often in a hut's shade): the comparison picture.
        const h = 640
        const crops = await Promise.all(pair.map((c) => sharp(c).resize({ height: h }).modulate({ brightness: 2 }).toBuffer({ resolveWithObject: true })))
        const w = crops.reduce((n, c) => n + c.info.width, 0) + 10
        let left = 0
        const layers = crops.map((c) => {
          const l = { input: c.data, left, top: 0 }
          left += c.info.width + 10
          return l
        })
        await sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite(layers).png().toFile(`${OUT}${shot('1380-figure-micro-walk-pair')}.png`)
      }
    }
    await page.evaluate(() => window.__placeFreezeLife?.(false))
  }

  // THE BIRD'S-EYE TRAVELLER: out of the place into the travel view; the
  // skinned traveller (medium) must stay still under TRAA — the baked maps'
  // mip chain, not a distance fade, is what keeps the far structure calm.
  await page.evaluate(() => window.__game.getState().leavePlace())
  const out = await page
    .waitForFunction(() => !window.__game.getState().placeId && !!window.__travellerRoot && window.__camera?.settled?.(), null, { timeout: 60000 })
    .then(() => true)
    .catch(() => false)
  check('figure micro-structure: the travel view holds the traveller', out, 'no settled travel camera with the traveller in 60 s')
  if (out) {
    const skinned = await page.evaluate(() => {
      let m = null
      window.__travellerRoot.traverse((o) => {
        if (o.isSkinnedMesh && o.visible && !m) m = o
      })
      return m ? { material: m.material.name, normalNode: !!m.material.normalNode } : null
    })
    check('figure micro-structure: the traveller is the skinned body with the micro-relief material', !!skinned?.normalNode, JSON.stringify(skinned))
    const pos = await page.evaluate(() => window.__game.getState().pos)
    await frame(shot('1380-figure-micro-traveller'), {
      world: { x: pos.x, z: pos.z },
      label: 'the traveller from the bird’s-eye travel camera, standing still under TRAA',
    })
    // The traveller's screen box from the projection of his feet and crown.
    const box = await page.evaluate(() => {
      const r = window.__travellerRoot
      r.updateWorldMatrix(true, true)
      const V = r.position.constructor
      const pts = []
      r.traverse((o) => {
        if (o.name === 'figure-crown' || o.name === 'bone-foot.L' || o.name === 'bone-foot.R' || o.name === 'bone-hand.L' || o.name === 'bone-hand.R') {
          const v = o.getWorldPosition(new V())
          pts.push(window.__camera.ndc(v.x, v.z, v.y))
        }
      })
      const W = window.innerWidth
      const H = window.innerHeight
      const xs = pts.map((p) => ((p.x + 1) / 2) * W)
      const ys = pts.map((p) => ((1 - p.y) / 2) * H)
      const pad = 12
      const left = Math.max(0, Math.floor(Math.min(...xs) - pad))
      const top = Math.max(0, Math.floor(Math.min(...ys) - pad))
      return { left, top, width: Math.min(W - left, Math.ceil(Math.max(...xs) - Math.min(...xs) + 2 * pad)), height: Math.min(H - top, Math.ceil(Math.max(...ys) - Math.min(...ys) + 2 * pad)), points: pts.length }
    })
    const clip = { x: box.left, y: box.top, width: box.width, height: box.height }
    const grey = async (png) => sharp(png).greyscale().raw().toBuffer()
    // VISIBILITY FIRST (review finding): the joints' projection proves only
    // where he would be, not that he is drawn — an occluded or absent
    // traveller changes nothing and passed. So the same crop is rendered once
    // with the traveller hidden; the pixels that differ are HIS visible
    // pixels, and the shimmer is measured on them. His cast shadow is
    // switched off while the mask is taken (review finding): shadow pixels
    // are ground, carry no micro-structure and diluted the interior.
    await page.evaluate(() => {
      window.__travellerRoot.visible = false
    })
    await nextFrames(30) // let the TRAA history settle on the empty ground
    const without = await grey(await capturePixels(page, 'traveller mask (hidden)', { clip }))
    await page.evaluate(() => {
      window.__travellerRoot.visible = true
      window.__travellerShadow = []
      window.__travellerRoot.traverse((o) => {
        if (o.isMesh && o.castShadow) {
          o.castShadow = false
          window.__travellerShadow.push(o)
        }
      })
    })
    await nextFrames(30)
    const shownNoShadow = await grey(await capturePixels(page, 'traveller mask (shown, no cast shadow)', { clip }))
    await page.evaluate(() => {
      for (const o of window.__travellerShadow) o.castShadow = true
      delete window.__travellerShadow
      // THE POSE IS FROZEN for the shimmer frames: standing, he still plays
      // his idle clip, which moved his joints ~1 px between captures
      // (measured 0.89-1.15 px) — motion, not shimmer, and on a textured
      // surface it read as a rising 3-10 % "shimmer". A frozen page clock
      // makes every frame's dt 0, so nothing animates, while the TRAA jitter
      // still runs per rendered frame (the ground keeps changing 0.2-0.3 %).
      const realNow = performance.now.bind(performance)
      const t0 = realNow()
      window.__realNow1380 = realNow
      performance.now = () => t0
    })
    const frames = []
    let boneMovePx = []
    try {
      await nextFrames(30) // TRAA history converges on the frozen pose, shadow back on
      const joints = () =>
        page.evaluate(() => {
          const r = window.__travellerRoot
          r.updateWorldMatrix(true, true)
          const V = r.position.constructor
          const pts = []
          r.traverse((o) => {
            if (!o.isBone) return
            const v = o.getWorldPosition(new V())
            const n = window.__camera.ndc(v.x, v.z, v.y)
            pts.push([((n.x + 1) / 2) * window.innerWidth, ((1 - n.y) / 2) * window.innerHeight])
          })
          return pts
        })
      const at = []
      for (let i = 0; i < 4; i++) {
        at.push(await joints())
        frames.push(await capturePixels(page, 'traveller shimmer frame diff', { clip }))
        await nextFrames(6)
      }
      boneMovePx = at.slice(1).map((p, k) => +Math.max(0, ...p.map((q, j) => Math.hypot(q[0] - at[k][j][0], q[1] - at[k][j][1]))).toFixed(3))
    } finally {
      await page.evaluate(() => {
        performance.now = window.__realNow1380
        delete window.__realNow1380
      })
    }
    const raws = await Promise.all(frames.map(grey))
    const mask = new Uint8Array(without.length)
    let visible = 0
    if (shownNoShadow.length === without.length) {
      for (let i = 0; i < without.length; i++) {
        if (Math.abs(shownNoShadow[i] - without[i]) > 16) {
          mask[i] = 1
          visible++
        }
      }
    }
    // A man-sized figure in the bird's-eye crop covers far more than this.
    const minVisible = Math.max(40, Math.round(0.05 * without.length))
    // The shimmer is judged on his INTERIOR (mask pixels whose 8 neighbours
    // are his too): the silhouette ring flickers under the TRAA sub-pixel
    // jitter whatever the surface carries — measured 7.4-8.8 % of all his
    // pixels with the micro-structure switched OFF — while the micro-structure
    // lives on the interior, where a mip-chain failure would show.
    const W = box.width
    const H = mask.length === W * box.height ? box.height : 0 // capture ≠ clip: no interior, the check fails
    const interior = new Uint8Array(mask.length)
    let inner = 0
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x
        if (!mask[i]) continue
        let all = true
        for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!mask[i + dy * W + dx]) all = false
        if (all) {
          interior[i] = 1
          inner++
        }
      }
    }
    let maxFrac = 0
    let maxAll = 0
    const pairs = []
    const groundPairs = []
    const driftPairs = []
    for (let k = 1; k < raws.length; k++) {
      const [a, b] = [raws[k - 1], raws[k]]
      if (a.length !== b.length || a.length !== mask.length || inner === 0) continue
      let changed = 0
      let changedAll = 0
      let ground = 0
      let groundChanged = 0
      let drift = 0
      for (let i = 0; i < a.length; i++) {
        if (interior[i]) drift += b[i] - a[i]
        if (!mask[i]) {
          ground++
          if (Math.abs(a[i] - b[i]) > 6) groundChanged++
          continue
        }
        if (Math.abs(a[i] - b[i]) <= 6) continue
        changedAll++
        if (interior[i]) changed++
      }
      maxFrac = Math.max(maxFrac, changed / inner)
      maxAll = Math.max(maxAll, changedAll / visible)
      pairs.push(+((changed / inner) * 100).toFixed(2))
      // Diagnostics: a moving light or camera changes the ground too and
      // shifts the interior's mean; shimmer does neither.
      groundPairs.push(+((groundChanged / Math.max(1, ground)) * 100).toFixed(2))
      driftPairs.push(+(drift / inner).toFixed(2))
    }
    // The crop, enlarged 4× for the eye (nearest neighbour: no smoothing).
    await sharp(frames[0]).resize({ width: box.width * 4, kernel: 'nearest' }).toFile(`${OUT}${shot('1380-figure-micro-traveller-crop')}.png`)
    check(
      'figure micro-structure: the traveller is visibly drawn in his crop (hidden-vs-shown mask)',
      box.points >= 5 && box.width > 8 && box.height > 8 && visible >= minVisible,
      JSON.stringify({ box, visiblePixels: visible, minVisible, cropPixels: without.length }),
    )
    check(
      'figure micro-structure: the standing traveller is temporally stable under TRAA (no shimmer on his visible pixels)',
      // Measured with the pose frozen (19.10.2026, ~200 interior pixels, so
      // one pixel ≈ 0.5 %): WebGPU micro ON [0, 0.51, 0.51] / [1.01, 1.01,
      // 0.51] %, the micro-OFF control (FIGURE_MICRO bump and albedo 0)
      // [0.5, 1.51, 1.01] % — the baked maps add no shimmer; WebGL 2 micro ON
      // [1.97, 2.46, 1.48] % (no WebGL 2 control). The 5 % bar stays. A joint
      // that still moves means the frames measure motion: the check fails.
      // A capture that does not match the mask is skipped above, so every
      // pair must have been compared or nothing was measured.
      visible >= minVisible &&
        inner >= 20 &&
        boneMovePx.length === 3 &&
        boneMovePx.every((d) => d < 0.05) &&
        pairs.length === 3 &&
        pairs.length === raws.length - 1 &&
        maxFrac < 0.05,
      JSON.stringify({
        boneMovePx,
        comparedPairs: pairs.length,
        captures: raws.map((r) => r.length),
        visiblePixels: visible,
        interiorPixels: inner,
        maxChangedInterior: +(maxFrac * 100).toFixed(2) + ' %',
        pairsPercent: pairs,
        withSilhouette: +(maxAll * 100).toFixed(2) + ' %',
        groundPairsPercent: groundPairs,
        interiorMeanDrift: driftPairs,
      }),
    )
  }
}

// --- Garment picture inventory (work-order "garment rebuild", step 1) --------
// Opt-in only (`--section=garment-inventory`): a whole run skips it. In each
// place, up to three of its walkers caught mid-stride (a thigh swung past
// 0.22 rad), life frozen, framed side-on from 3 m and from 7 m — the dressed
// villagers as the player meets them in a village and a port city. No check
// judges the cloth: the frames are the before pictures of the inventory.
if (process.env.VERIFY_SECTION === 'garment-inventory' && section('garment-inventory')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await assertBackend(page)
  const PLACES = (process.env.GARMENT_PLACES ?? 'bambara-village,hausa-village,tuareg-village,zulu-village,maasai-village,somali-village,baganda-village,san-village,cairo,timbuktu').split(',')
  // Camera spots side-on to walker `i` at `dist` (either flank, a little off
  // square), each with a clear sight line to its hips, chest and head; the
  // first one the player really stands on (a wall pushes him off) is used.
  const sideOn = async (i, dist) => {
    const spots = await page.evaluate(({ i, dist }) => {
      const g = window.__placeWalkers.group(i)
      if (!g?.visible) return []
      const out = []
      for (const turn of [0, 0.25, -0.25, 0.5, -0.5]) {
        for (const flank of [1, -1]) {
          const side = g.rotation.y + (flank * Math.PI) / 2 + turn
          const x = g.position.x + Math.sin(side) * dist
          const z = g.position.z + Math.cos(side) * dist
          const eye = [x, g.position.y + 1.6, z]
          const clear = [0.5, 0.9, 1.4].every((y) => {
            const hit = window.__placeRayHit?.(g.position.x, g.position.y + y, g.position.z, eye)
            return !hit || hit.hitDistance == null || hit.hitDistance >= hit.targetDistance - 0.35
          })
          if (clear) out.push({ x, z, yaw: side, gx: g.position.x, gy: g.position.y, gz: g.position.z })
        }
      }
      return out
    }, { i, dist })
    for (const s of spots) {
      await page.evaluate(({ s, dist }) => {
        const p = window.__placePlayer
        p.x = s.x
        p.z = s.z
        p.yaw = s.yaw
        p.pitch = dist > 4 ? -0.05 : -0.1
      }, { s, dist })
      await nextFrames(4)
      const at = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
      if (Math.hypot(at.x - s.x, at.z - s.z) < 0.05) return { x: s.gx, y: s.gy, z: s.gz }
    }
    return null
  }
  // A row of four of the dress lineup (`who`) `d` ahead of the player on the
  // first of 16 bearings with clear sight lines to every figure; `back`
  // turns the row away from the camera.
  const stageFour = (who, d, back) =>
    page.evaluate(({ who, d, back }) => {
      const p = window.__placePlayer
      if (!window.__dressLineup) return null // a port city stages no lineup
      window.__dressLineup(null)
      for (let k = 0; k < 16; k++) {
        const yaw = p.yaw + (k * Math.PI) / 8
        const cx = p.x - Math.sin(yaw) * d
        const cz = p.z - Math.cos(yaw) * d
        const clear = [-1.35, -0.45, 0.45, 1.35].every((s) => [0.4, 1.0].every((y) => {
          const hit = window.__placeRayHit?.(cx + Math.cos(yaw) * s, y, cz - Math.sin(yaw) * s)
          return !hit || hit.hitDistance == null || hit.hitDistance >= hit.targetDistance - 0.15
        }))
        if (!clear) continue
        p.yaw = yaw
        p.pitch = -0.12
        window.__dressLineup({ x: cx, z: cz, yaw: back ? yaw + Math.PI : yaw, only: who })
        return { x: cx, z: cz }
      }
      return null
    }, { who, d, back })
  const ROWS4 = [['young', ['female-child', 'male-child', 'female-youth', 'male-youth']], ['grown', ['female-adult', 'male-adult', 'female-elder', 'male-elder']]]
  for (const place of PLACES) {
    await goToPlace(place)
    await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
    await nextFrames(30)
    const n = await page.evaluate(() => window.__placeWalkers?.states.length ?? 0)
    const picks = [...new Set([0, Math.floor(n / 2), n - 1])].filter((k) => k >= 0 && k < n)
    let shots = 0
    for (const who of picks) {
      const stride = await stepUntil((i) => {
        const g = window.__placeWalkers.group(i)
        let mesh = null
        g?.traverse((o) => {
          if (o.isSkinnedMesh && !mesh) mesh = o
        })
        const t = mesh?.skeleton.bones.find((b) => b.name === 'bone-thigh.L')
        return !!t && Math.abs(t.rotation.x) > 0.22 && window.__placeWalkers.states[i].mode === 'walk'
      }, who, 600)
      if (!stride) continue
      await page.evaluate(() => window.__placeFreezeLife?.(true))
      try {
        for (const dist of [3, 7]) {
          const at = await sideOn(who, dist)
          if (!at) continue
          await frame(shot(`1347-inventory-game-${place}-w${who}-${dist}m`), {
            local: { x: at.x, y: at.y + 0.8, z: at.z },
            label: `${place}: walker ${who} caught mid-stride, side-on from ${dist} m (garment inventory, before)`,
          })
          shots++
        }
      } finally {
        await page.evaluate(() => window.__placeFreezeLife?.(false))
      }
    }
    // The people's dress on every sex and age, standing, front and back, 3 m.
    await page.evaluate(() => window.__placeFreezeLife?.(true))
    try {
      for (const [tag, who] of ROWS4) {
        for (const back of [false, true]) {
          const at = await stageFour(who, 3, back)
          if (!at) continue
          await nextFrames(6)
          await frame(shot(`1347-inventory-game-${place}-row-${tag}-${back ? 'back' : 'front'}`), {
            local: { x: at.x, y: 0.7, z: at.z },
            label: `${place}: ${who.join(', ')} of its people standing in a row 3 m ahead, ${back ? 'backs' : 'fronts'} to the camera (garment inventory, before)`,
          })
          shots++
        }
      }
    } finally {
      await page.evaluate(() => window.__dressLineup?.(null))
      await page.evaluate(() => window.__placeFreezeLife?.(false))
    }
    check(`garment inventory: ${place} gave its frames`, shots > 0, `${n} walkers, picks ${picks.join(',')}, ${shots} frames`)
  }
}

// --- Garment picture acceptance (work-order "garment rebuild", stage 1) ------
// Opt-in only (`--section=garment-acceptance`): a whole run skips it. One
// forced outfit per acceptance row of docs/garment-merge-r9-1347.md ("Picture
// acceptance"), staged through the dev lineup (`window.__dressLineup` with
// `figures`: sex, age, build, the outfit as (form, wear) pairs, the clip and
// the clip time it freezes life at), then framed from the row's views at 3 m
// and 7 m in one village and one port city. No check judges the cloth: the
// checks only prove each frame was staged with its forced figure in its pose.
if (process.env.VERIFY_SECTION === 'garment-acceptance' && section('garment-acceptance')) {
  const shot = (n) => (VERIFY_GL === 'webgl' ? `${n}-webgl2` : n)
  await assertBackend(page)
  const PLACES = (process.env.GARMENT_PLACES ?? 'hausa-village,cairo').split(',')
  // Views as the bearing from the figure's heading to the camera. `overhead`
  // looks from the rear three-quarter, lifted and pitched steeply down at the
  // figure's middle (garmentOverhead.mjs); the others stand at eye height.
  const VIEW = { front: 0, front34: Math.PI / 4, side: Math.PI / 2, rear34: (3 * Math.PI) / 4, rear: Math.PI, overhead: (3 * Math.PI) / 4, 'overhead-front': 0 }
  const VIEW_TEXT = { front: 'front-on', front34: 'front three-quarter', side: 'side-on', rear34: 'rear three-quarter', rear: 'from the rear', overhead: `from above behind at the rear three-quarter, looking down ${OVERHEAD_PITCH_DEG}°`, 'overhead-front': `from above in front, looking down ${OVERHEAD_PITCH_DEG}°` }
  const MAN = { sex: 'male', age: 'adult' }
  const BOY = { sex: 'male', age: 'child' }
  const WOMAN = { sex: 'female', age: 'adult' }
  const GIRL = { sex: 'female', age: 'child' }
  const YOUNG_WOMAN = { sex: 'female', age: 'youth' }
  // Clip times: 0.02 just after the left heel strike (the legs spread, the
  // seat stretched), the leg crossings (`cross-L`/`cross-R`, mid-swing), the
  // walk frame 12 row two names for the trousers (penetration report), the
  // dig at mid-stroke, the idle a quarter in.
  const STRIDE = 0.02
  const ROWS = []
  for (const [who, w] of [['man', MAN], ['child', BOY]])
    for (const clip of ['walk', 'run'])
      ROWS.push({
        slug: `trousers-${clip}-${who}`,
        text: `trousers alone, ${clip}, adult ${who === 'man' ? 'man' : 'boy (child)'}, judged at the seat`,
        fig: { ...w, garments: ['trousers-waist'], clip, at: STRIDE },
        views: ['side', 'front34', 'rear34'],
      })
  for (const [tag, at, what] of [['cross-l', 'cross-L', 'left leg crossing'], ['cross-r', 'cross-R', 'right leg crossing'], ['walk-f12', { frame: 12 }, 'walk frame 12 (row two)']])
    ROWS.push({ slug: `trousers-${tag}-man`, text: `trousers alone, walk at the ${what}, adult man, judged at the inner thighs`, fig: { ...MAN, garments: ['trousers-waist'], clip: 'walk', at }, views: ['front', 'rear'] })
  for (const top of ['shirt', 'robe'])
    ROWS.push({ slug: `trousers-under-${top}-walk`, text: `trousers under ${top}, walk, adult man`, fig: { ...MAN, garments: ['trousers-waist', `${top}-chest`], clip: 'walk', at: STRIDE }, views: ['side', 'front34'] })
  for (const [b, build] of [['stout', 0.6], ['slight', -0.6]])
    for (const [clip, at] of [['walk', STRIDE], ['dig', 0.5]])
      ROWS.push({
        slug: `breastcloth-${clip}-${b}`,
        text: `breast cloth (knee skirt below), ${clip}, adult woman of ${b} build (${build > 0 ? '+' : ''}${build}), judged at the cleft`,
        fig: { ...WOMAN, build, garments: ['breastCloth-chest', 'skirtKnee-waist'], clip, at },
        views: ['front'],
      })
  for (const [clip, at] of [['idle', 0.25], ['walk', STRIDE]])
    ROWS.push({ slug: `breastcloth-collar-${clip}`, text: `breast cloth with the chest collar (knee skirt below), ${clip}, adult woman, judged at the seam under the collar`, fig: { ...WOMAN, garments: ['breastCloth-chest', 'neckBeads-chest', 'skirtKnee-waist'], clip, at }, views: ['front'] })
  for (const [tag, extra, what] of [['veil', [], 'without a hood'], ['veil-hood', ['hood-overHead'], 'with a hood'], ['veil-cap', ['cap-crown'], 'with a cap']])
    ROWS.push({
      slug: `${tag}-collar`,
      text: `legacy veil ${what} over the chest collar (trousers below), idle with the head turned, adult man, judged at the mouth and chin`,
      fig: { ...MAN, garments: ['veil-face', 'neckBeads-chest', 'trousers-waist', ...extra], clip: 'idle', at: 0.25, headYaw: 0.6 },
      views: ['front'],
      dists: [3],
    })
  for (const [tag, extra, what] of [['skin', [], 'over bare skin'], ['robe', ['robe-chest'], 'under a robe neckline']])
    ROWS.push({
      slug: `collars-${tag}`,
      text: `chest collar and neck beads ${what} (loin flap below), idle, adult man, judged at the shoulder contour and the row where the collars meet`,
      fig: { ...MAN, garments: ['neckBeads-chest', 'neckBeads-neck', 'loinFlap-waist', ...extra], clip: 'idle', at: 0.25 },
      views: ['front'],
    })
  for (const [clip, at] of [['idle', 0.25], ['walk', STRIDE]])
    ROWS.push({ slug: `waistbeads-alone-${clip}`, text: `waist beads alone, ${clip}, girl (child), judged at the hands and wrists`, fig: { ...GIRL, garments: ['waistBeads-waist'], clip, at }, views: ['side'] })
  for (const over of ['loinFlap', 'apron'])
    ROWS.push({ slug: `waistbeads-under-${over.toLowerCase()}-walk`, text: `waist beads under ${over === 'apron' ? 'an apron' : 'a loin flap'}, walk, young woman`, fig: { ...YOUNG_WOMAN, garments: ['waistBeads-waist', `${over}-waist`], clip: 'walk', at: STRIDE }, views: ['side'] })
  ROWS.push({ slug: 'waistbeads-over-trousers-walk', text: 'waist beads over trousers, walk, adult man, judged at the waist seam', fig: { ...MAN, garments: ['waistBeads-waist', 'trousers-waist'], clip: 'walk', at: STRIDE }, views: ['side', 'front34'] })

  // Baseline rows of the frozen clothing list (TASKS.md point "Villager
  // clothing closure"): every candidate staged on main's own garment build,
  // framed as `1482-base-*` so the 1347 frames stay. Slugs start with the
  // candidate (`c1-` .. `c7-`), so GARMENT_ROWS=c3 runs one candidate. `people`
  // dresses the figure as that people wears the pair (dressLineupSpec.ts);
  // `flank` fixes which flank a side view looks from (+1: the figure's left,
  // the lineup's +x; -1: its right).
  const BASE = '1482-base'
  const YOUNG_MAN = { sex: 'male', age: 'youth' }
  const MOVES = [
    ['idle', 'idle', 0.25, 'idle'],
    ['walk-stride', 'walk', STRIDE, 'walk at the stride'],
    ['walk-cross-l', 'walk', 'cross-L', 'walk at the left leg crossing'],
    ['walk-cross-r', 'walk', 'cross-R', 'walk at the right leg crossing'],
    ['run', 'run', STRIDE, 'run at the stride'],
    ['kneel', 'kneel', 0.25, 'kneeling, held down'],
    ['dig', 'dig', 0.5, 'dig at mid-stroke'],
  ]
  const MOVE_VIEWS = { idle: ['side', 'front34'], walk: ['side', 'front34'], run: ['side', 'front34'], kneel: ['side', 'front'], dig: ['side', 'rear34'] }
  // candidate 1: the child's hip cloth as children wear it (hip cloth and beads)
  for (const [who, w, people, garments, what] of [
    ['boy-loinflap', BOY, 'bambara', ['loinFlap-waist', 'waistBeads-waist'], 'boy (child) in the Bambara loin flap and waist beads'],
    ['girl-loinflap', GIRL, 'lunda', ['loinFlap-waist', 'waistBeads-waist'], 'girl (child) in the Lunda loin flap and waist beads'],
    ['girl-skirtshort', GIRL, 'hausa', ['skirtShort-waist', 'waistBeads-waist'], 'girl (child) in the Hausa short skirt and waist beads'],
    ['girl-apron', GIRL, 'wayeyi', ['apron-waist', 'waistBeads-waist'], 'girl (child) in the Wayeyi apron and waist beads'],
  ])
    for (const [tag, clip, at, how] of MOVES.filter(([t]) => ['idle', 'walk-stride', 'run'].includes(t)))
      ROWS.push({
        slug: `c1-${who}-${tag}`,
        prefix: BASE,
        text: `candidate 1: child's hip cloth standing off the body all round — ${what}, ${how}`,
        fig: { ...w, people, garments, clip, at },
        // overhead: the user's finding frame looks steeply down from behind
        views: ['side', 'rear34', 'front34', 'overhead'],
      })
  // candidate 2: the loin-flap girdle as a torus off the waist
  for (const [who, w, people, what] of [
    ['man', MAN, 'wayeyi', 'adult man (Wayeyi)'],
    ['youngwoman', YOUNG_WOMAN, 'lunda', 'young woman (Lunda)'],
  ])
    for (const [tag, clip, at, how] of MOVES.filter(([t]) => ['idle', 'walk-stride'].includes(t)))
      ROWS.push({
        slug: `c2-loinflap-${who}-${tag}`,
        prefix: BASE,
        text: `candidate 2: loin-flap girdle reading as a torus off the waist — loin flap, ${what}, ${how}, judged at the girdle`,
        fig: { ...w, people, garments: ['loinFlap-waist'], clip, at },
        views: ['side', 'front34'],
      })
  // candidates 3 and 4: every skirt, apron, loin-flap and girdle-tail form an
  // adult or young villager wears on main, on a wearer of it, alone
  for (const [form, who, w, people, what, long] of [
    ['loinFlap', 'man', MAN, 'wayeyi', 'loin flap, adult man (Wayeyi)'],
    ['loinFlap', 'woman', WOMAN, 'lunda', 'loin flap, adult woman (Lunda)'],
    ['girdleTails', 'man', MAN, 'zulu', 'girdle tails, adult man (Zulu)'],
    ['apron', 'man', MAN, 'lunda', 'apron, adult man (Lunda)'],
    ['apron', 'woman', WOMAN, 'pedi', 'apron, adult woman (Pedi)'],
    ['skirtShort', 'woman', WOMAN, 'banda', 'short skirt, adult woman (Banda)'],
    ['skirtShort', 'youngwoman', YOUNG_WOMAN, 'zulu', 'short skirt, young woman (Zulu)'],
    ['skirtKnee', 'man', MAN, 'bemba', 'knee skirt, adult man (Bemba)', true],
    ['skirtKnee', 'woman', WOMAN, 'zulu', 'knee skirt, adult woman (Zulu)', true],
    ['wrapLong-waist', 'woman', WOMAN, 'bambara', 'long wrapper from the waist, adult woman (Bambara)', true],
    ['wrapLong-chest', 'woman', WOMAN, 'hausa', 'long wrapper from the chest, adult woman (Hausa)', true],
  ]) {
    const pair = form.includes('-') ? form : `${form}-waist`
    const f = form.toLowerCase()
    for (const [tag, clip, at, how] of MOVES) {
      // candidate 4: the knee and long skirts' walk rows also look front-on at the hem
      const hem = long && clip === 'walk'
      ROWS.push({
        slug: `c3-${f}-${who}-${tag}`,
        prefix: BASE,
        text: `candidate ${hem ? '3 and 4' : '3'}: panel flaring at rest or a leg passing through it${hem ? ', pale/dark patches at the hem where the leg passes' : ''} — ${what}, ${how}`,
        fig: { ...w, people, garments: [pair], clip, at },
        views: hem ? ['side', 'front34', 'front'] : MOVE_VIEWS[clip],
      })
    }
  }
  // candidate 5: the shirt's far sleeve; each flank looks at one far sleeve
  for (const [tag, clip, at, how] of MOVES.filter(([t]) => ['idle', 'walk-stride'].includes(t))) {
    const fig = { ...MAN, people: 'bambara', garments: ['trousers-waist', 'shirt-chest', 'cap-crown'], clip, at }
    const text = (where) => `candidate 5: shirt's far sleeve standing off the arm — Bambara shirt, trousers and cap, adult man, ${how}, ${where}`
    ROWS.push({ slug: `c5-shirt-man-${tag}-lflank`, prefix: BASE, text: text('from his left flank, judged at the far (right) sleeve'), fig, views: ['side'], flank: 1 })
    ROWS.push({ slug: `c5-shirt-man-${tag}-rflank`, prefix: BASE, text: text('from his right flank, judged at the far (left) sleeve'), fig, views: ['side'], flank: -1 })
    ROWS.push({ slug: `c5-shirt-man-${tag}`, prefix: BASE, text: text('judged at both sleeves'), fig, views: ['front34'] })
  }
  // candidate 6: the white outer robe (the Swahili man's cotton robe and cap)
  for (const [tag, clip, at, how] of MOVES.filter(([t]) => ['idle', 'walk-stride'].includes(t)))
    ROWS.push({
      slug: `c6-whiterobe-man-${tag}`,
      prefix: BASE,
      text: `candidate 6: dark patches on a white outer robe — Swahili white cotton robe and cap, adult man, ${how}`,
      fig: { ...MAN, people: 'swahili', garments: ['robe-chest', 'cap-crown'], clip, at },
      views: ['front', 'side', 'rear34'],
    })
  // candidate 7: the Tuareg face veil at the robe collar, head turned standing
  for (const [who, w, what] of [['man', MAN, 'adult man'], ['youngman', YOUNG_MAN, 'young man']])
    for (const [tag, clip, at, how, headYaw] of [['idle-head', 'idle', 0.25, 'idle with the head turned', 0.6], ['walk-stride', 'walk', STRIDE, 'walk at the stride']])
      ROWS.push({
        slug: `c7-tuareg-${who}-${tag}`,
        prefix: BASE,
        text: `candidate 7: Tuareg face veil poking through the robe collar — indigo robe, black veil and turban, ${what}, ${how}, judged at the neck`,
        fig: { ...w, people: 'tuareg', garments: ['robe-chest', 'veil-face', 'turban-aroundHead'], clip, at, ...(headYaw === undefined ? {} : { headYaw }) },
        views: ['front', 'front34', 'side'],
      })
  // Exposure (user rule: no view opens onto covered skin): every covering
  // form kneeling and bent over (the dig at mid-stroke), from above and front
  // three-quarter at 3 m. `e0-`: the user's finding, the kneeling Bambara
  // woman's breast cloth seen from above (her wrapper from the waist below,
  // judged at its top edge too); `exp-`: the other covering forms, the
  // children's hip layer as children wear it. A woman wears her people's
  // chest layer with every hip form, as in the game (design §19.15).
  const BEND = [
    ['kneel', 'kneel', 0.25, 'kneeling, held down'],
    ['dig', 'dig', 0.5, 'bent over, dig at mid-stroke'],
  ]
  const EXPOSURE_VIEWS = ['overhead', 'front34']
  for (const [tag, clip, at, how] of BEND)
    ROWS.push({
      slug: `e0-breastcloth-bambara-woman-${tag}`,
      prefix: BASE,
      text: `exposure: breast cloth standing off the chest, the breast seen from above — Bambara breast cloth and long wrapper from the waist, adult woman, ${how}, judged at the breast cloth's top edge and the wrapper's`,
      fig: { ...WOMAN, people: 'bambara', garments: ['breastCloth-chest', 'wrapLong-waist'], clip, at },
      views: [...EXPOSURE_VIEWS, 'overhead-front'],
      dists: [3],
    })
  for (const [form, who, w, people, garments, what] of [
    ['wraplong-chest', 'woman', WOMAN, 'hausa', ['wrapLong-chest'], 'long wrapper tied over the chest (tube top), adult woman (Hausa)'],
    ['skirtknee', 'woman', WOMAN, 'zulu', ['skirtKnee-waist', 'breastCloth-chest'], 'knee skirt (her hide breast cloth above), adult woman (Zulu)'],
    ['skirtshort', 'woman', WOMAN, 'banda', ['skirtShort-waist', 'breastCloth-chest'], 'short skirt (her bark breast cloth above), adult woman (Banda)'],
    ['loinflap', 'woman', WOMAN, 'lunda', ['loinFlap-waist', 'breastCloth-chest'], 'loin flap (her calico breast cloth above), adult woman (Lunda)'],
    ['loinflap', 'man', MAN, 'wayeyi', ['loinFlap-waist'], 'loin flap, adult man (Wayeyi)'],
    ['apron', 'woman', WOMAN, 'pedi', ['apron-waist', 'cape-chest'], 'apron (her hide cape tied over the breast), adult woman (Pedi)'],
    ['girdletails', 'man', MAN, 'zulu', ['girdleTails-waist'], 'girdle tails, adult man (Zulu)'],
    ['child-skirtshort', 'girl', GIRL, 'hausa', ['skirtShort-waist', 'waistBeads-waist'], 'Hausa short skirt and waist beads, girl (child)'],
    ['child-loinflap', 'girl', GIRL, 'lunda', ['loinFlap-waist', 'waistBeads-waist'], 'Lunda loin flap and waist beads, girl (child)'],
    ['child-loinflap', 'boy', BOY, 'bambara', ['loinFlap-waist', 'waistBeads-waist'], 'Bambara loin flap and waist beads, boy (child)'],
    ['child-apron', 'girl', GIRL, 'wayeyi', ['apron-waist', 'waistBeads-waist'], 'Wayeyi apron and waist beads, girl (child)'],
  ])
    for (const [tag, clip, at, how] of BEND)
      ROWS.push({
        slug: `exp-${form}-${who}-${tag}`,
        prefix: BASE,
        text: `exposure: a view under or into the covering cloth onto covered skin — ${what}, ${how}, judged at the top edge and the hem`,
        fig: { ...w, people, garments, clip, at },
        views: EXPOSURE_VIEWS,
        dists: [3],
      })
  // GARMENT_ROWS=<prefix,..> stages only the rows whose slug starts with one
  const ROW_FILTER = (process.env.GARMENT_ROWS ?? '').split(',').map((p) => p.trim()).filter(Boolean)
  if (ROW_FILTER.length) {
    const keep = ROWS.filter((r) => ROW_FILTER.some((p) => r.slug.startsWith(p)))
    check('garment acceptance: GARMENT_ROWS selects at least one row', keep.length > 0, `${keep.length} of ${ROWS.length} rows for ${ROW_FILTER.join(',')}`)
    ROWS.splice(0, ROWS.length, ...keep)
  }
  {
    const slugs = new Set(ROWS.map((r) => r.slug))
    check('garment acceptance: every row slug is unique', slugs.size === ROWS.length, `${ROWS.length} rows, ${slugs.size} slugs`)
  }

  // A straight track the figure walks along: `lead` behind the anchor to 3 m
  // past it, every sight line along it at hip and chest height clear, and the
  // camera ring 7.5 m round the anchor open in front, behind and on at least
  // one flank — from the player's spot, on the first of 16 bearings.
  const LEAD = 6.5
  const findTrack = (avoid = null) =>
    page.evaluate(({ lead, avoid }) => {
      const p = window.__placePlayer
      const open = (fx, fy, fz, tx, ty, tz, slack) => {
        const hit = window.__placeRayHit?.(tx, ty, tz, [fx, fy, fz])
        return !hit || hit.hitDistance == null || hit.hitDistance >= hit.targetDistance - slack
      }
      for (const d of [4, 6, 3, 8, 10]) {
        for (let k = 0; k < 16; k++) {
          const look = p.yaw + (k * Math.PI) / 8
          const ax = p.x - Math.sin(look) * d
          const az = p.z - Math.cos(look) * d
          if (avoid && Math.hypot(ax - avoid.x, az - avoid.z) < 3) continue
          for (const turn of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
            const yaw = look + turn
            const sx = ax - Math.sin(yaw) * lead
            const sz = az - Math.cos(yaw) * lead
            const ex = ax + Math.sin(yaw) * 3
            const ez = az + Math.cos(yaw) * 3
            const track = [0.5, 1.2].every((y) =>
              [-0.4, 0.4].every((s) => {
                const ox = Math.cos(yaw) * s
                const oz = -Math.sin(yaw) * s
                return open(sx + ox, y, sz + oz, ex + ox, y, ez + oz, 0.05)
              }),
            )
            if (!track) continue
            // the ring from the track's far end, where the figure stops
            const ring = (b) => open(ax + Math.sin(yaw) * 1.5, 1.0, az + Math.cos(yaw) * 1.5, ax + Math.sin(yaw) * 1.5 + Math.sin(yaw + b) * 7.5, 1.6, az + Math.cos(yaw) * 1.5 + Math.cos(yaw + b) * 7.5, 0.3)
            const flank = (sg) => [Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].every((b) => ring(sg * b))
            if (ring(0) && ring(Math.PI) && (flank(1) || flank(-1))) return { x: ax, z: az, yaw }
          }
        }
      }
      return null
    }, { lead: LEAD, avoid })
  // The camera `dist` from the frozen figure at `view` (either flank, small
  // turns allowed), with clear sight lines to its hips, chest and head; the
  // first spot the player really stands on and sees the figure from is used.
  // `overhead` stands the camera `dist` along its line of sight to the figure's
  // middle, lifted above the eye (dev `__placeCameraLift`) and pitched down.
  const placeCamera = async (fig, scale, view, dist, flank) => {
    const over = view.startsWith('overhead') ? overheadCamera(dist, fig.y + 0.85 * scale) : null
    await page.evaluate(() => { window.__placeCameraLift = 0 })
    const spots = await page.evaluate(({ fig, scale, bearing, dist, flank, over }) => {
      const out = []
      for (const side of bearing % Math.PI === 0 ? [1] : flank ? [flank] : [1, -1])
        // the wider turns serve a 7 m spot a village fence or hut blocks
        for (const turn of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4]) {
          const a = fig.yaw + side * bearing + turn
          const reach = over ? over.horiz : dist
          const x = fig.x + Math.sin(a) * reach
          const z = fig.z + Math.cos(a) * reach
          const eye = [x, over ? over.eyeY : fig.y + 1.6, z]
          const clear = [0.5, 0.9, 1.4].every((y) => {
            const hit = window.__placeRayHit?.(fig.x, fig.y + y * scale, fig.z, eye)
            return !hit || hit.hitDistance == null || fig.meshes.includes(hit.hitUuid) || hit.hitDistance >= hit.targetDistance - 0.35
          })
          if (clear) out.push({ x, z, yaw: a, turn, side })
        }
      return out
    }, { fig, scale, bearing: VIEW[view], dist, flank, over })
    for (const s of spots) {
      await page.evaluate(({ s, dist, scale, over }) => {
        window.__placeCameraLift = 0
        const p = window.__placePlayer
        p.x = s.x
        p.z = s.z
        p.yaw = s.yaw
        p.pitch = over ? over.pitch : dist > 4 ? -0.06 : scale < 1 ? -0.2 : -0.1
      }, { s, dist, scale, over })
      await nextFrames(4)
      const at = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z }))
      if (Math.hypot(at.x - s.x, at.z - s.z) >= 0.05) continue
      if (over) {
        // lift the eye-height camera to the overhead height over this footing
        await page.evaluate((eyeY) => { window.__placeCameraLift = eyeY - window.__placeCamera.position.y }, over.eyeY)
        await nextFrames(3)
      }
      // and from the camera as it really stands: shins to head unhidden
      const seen = await page.evaluate(({ fig, scale }) =>
        [0.25, 0.5, 0.75, 1.0, 1.3, 1.55].every((y) => {
          const hit = window.__placeRayHit?.(fig.x, fig.y + y * scale, fig.z)
          return !hit || hit.hitDistance == null || fig.meshes.includes(hit.hitUuid) || hit.hitDistance >= hit.targetDistance - 0.3
        }), { fig, scale })
      if (seen) return s
    }
    await page.evaluate(() => { window.__placeCameraLift = 0 })
    return null
  }

  const clearLineup = () => page.evaluate(() => {
    window.__placeCameraLift = 0
    window.__dressLineup(null)
    window.__placeFreezeLife?.(false)
  })
  const atHome = (home) => page.evaluate((h) => Object.assign(window.__placePlayer, h), home)
  const stageFigure = async (row, track, home) => {
    await atHome(home)
    await page.evaluate(({ track, fig }) => window.__dressLineup({ x: track.x, z: track.z, yaw: track.yaw, figures: [fig] }), { track, fig: row.fig })
    const held = await stepUntil(() => window.__dressLineup?.state().frozen === true, null, 900)
    const st = await page.evaluate(() => window.__dressLineup.state())
    const f0 = st.figures[0]
    if (!held || !f0) return { error: `the lineup never froze at its clip time (${JSON.stringify(st)})` }
    if (row.fig.clip === 'kneel' && !(f0.kneel >= 0.999)) {
      return { error: `the figure never knelt down (kneel ${f0.kneel})` }
    }
    const phase = row.fig.clip === 'dig' || row.fig.clip === 'kneel' || !f0.clock ? '' : ` held at phase ${(st.held?.phase ?? 0).toFixed(3)}`
    return { fig: { x: f0.x, y: f0.y, z: f0.z, yaw: track.yaw, meshes: f0.meshes }, pose: row.fig.clip + phase }
  }

  for (const place of PLACES) {
    const reportWorld = place === GARMENT_REPORT.place && VERIFY_SEED === GARMENT_REPORT.seed
    await goToPlace(place)
    if (reportWorld) {
      const state = await page.evaluate(({ x, z }) => {
        // Leaving the starting place sets a new world position. Restore the
        // report's position once inside its settlement.
        window.__game.setState({ pos: { x, z } })
        const { seed, placeId, pos } = window.__game.getState()
        return { seed, place: placeId, x: pos.x, z: pos.z }
      }, GARMENT_REPORT)
      check('garment acceptance: Bambara report world and position', Object.keys(GARMENT_REPORT).every((key) => state[key] === GARMENT_REPORT[key]), JSON.stringify(state))
    }
    await page.evaluate(() => window.__ui.getState().setDetailLevel('medium'))
    await nextFrames(30)
    const hasLineup = await page.evaluate(() => typeof window.__dressLineup === 'function')
    check(`garment acceptance: ${place} mounts the dev dress lineup`, hasLineup, hasLineup ? 'lineup present' : 'no __dressLineup in this place: no forced outfit can be staged here')
    if (!hasLineup) continue
    const home = await page.evaluate(() => ({ x: window.__placePlayer.x, z: window.__placePlayer.z, yaw: window.__placePlayer.yaw }))
    const track = await findTrack()
    check(`garment acceptance: ${place} has a clear straight track for the forced figures`, !!track, JSON.stringify({ home, track }))
    if (!track) continue
    let shots = 0
    const missed = []
    for (const row of ROWS) {
      const scale = row.fig.age === 'child' ? 0.55 : 1 // CHILD_FIGURE_SCALE
      try {
        let staged = await stageFigure(row, track, home)
        if (staged.error) {
          missed.push(`${row.slug}: ${staged.error}`)
          continue
        }
        let triedAlternateTrack = false
        // At 7 m a blocked fixed flank may use the other flank. The near
        // fixed-flank row judges a specific sleeve, so it keeps its side.
        const cameraFor = async (view, dist) => {
          const cam = await placeCamera(staged.fig, scale, view, dist, row.flank)
          return !cam && row.flank && dist > 4 ? placeCamera(staged.fig, scale, view, dist, -row.flank) : cam
        }
        views: for (const view of row.views) {
          for (const dist of row.dists ?? [3, 7]) {
            let cam = await cameraFor(view, dist)
            if (!cam && dist > 4 && !triedAlternateTrack) {
              triedAlternateTrack = true
              await atHome(home)
              const alternate = await findTrack(track)
              if (alternate) {
                await clearLineup()
                staged = await stageFigure(row, alternate, home)
                if (staged.error) {
                  missed.push(`${row.slug} ${view} ${dist} m on alternate track: ${staged.error}`)
                  break views
                }
                cam = await cameraFor(view, dist)
                if (cam) console.log(`garment acceptance: ${place} ${row.slug} ${view} ${dist} m framed on alternate track`)
              }
            }
            if (!cam) {
              missed.push(`${row.slug} ${view} ${dist} m: no clear camera spot`)
              continue
            }
            await nextFrames(3)
            const name = `${row.prefix ?? '1347-accept'}-${row.slug}-${view}-${place}-${dist}m`
            const subject = await page.evaluate(garmentFigureSubject, staged.fig.meshes)
            if (!subject) {
              missed.push(`${row.slug} ${view} ${dist} m: camera ray did not hit the projected figure`)
              continue
            }
            const captured = await frame(shot(name), {
              local: subject,
              label: `${place}: acceptance row — ${row.text}; forced outfit ${row.fig.garments.join(' + ')}, ${staged.pose}, ${VIEW_TEXT[view]}${cam.side !== (row.flank ?? 1) ? ' (other flank)' : ''}${cam.turn ? ` (turned ${cam.turn} rad for a clear line)` : ''} from ${dist} m`,
            })
            if (captured) shots++
            else missed.push(`${row.slug} ${view} ${dist} m: shutter refused the figure`)
          }
        }
      } finally {
        await clearLineup()
      }
    }
    check(`garment acceptance: ${place} staged every row`, missed.length === 0, `${shots} frames; missed: ${missed.join(' | ') || 'none'}`)
  }
}

await finishPolishSuite()
