// Pure layout invariants (design.md §2.6/§4.5, point 15): ports grow an
// organic lane fabric whose buildings front the lanes with their door side,
// villages follow their people's period-accurate organising principle, and
// everywhere doors stay reachable, windows keep a clear line outward and no
// building stands on a lane.

//
// SPLIT BY SUBJECT, NOT SHORTENED (work-order 1178). Every case is still here
// or in a sibling — `layout.fabric`, `layout.waterPath`, `layout.groundWork` —
// and all of them read the same seeds and geometry from `layoutHarness.ts`.

import { beforeAll, describe, expect, it } from 'vitest'
import { setupGeodata } from '../../test/geodata'
import {
  SEEDS,
  PORTS,
  VILLAGES,
  bodyR,
  interactiveR,
  type Body,
  solidBodies,
  laneSamples,
  sharedLayout,
} from './layoutHarness'
import { closestOnPolyline } from './lanePlan'
import { PLACES } from '../../world/geo'
import { VILLAGE_PLANS } from './regionStyles'

// The landmark boulder is placed against the REAL terrain (it refuses every wet
// spot — work-order 585), so this file needs the elevation dataset the browser
// has; without it the whole map reads as ocean and no bank exists to place it on.
beforeAll(async () => {
  await setupGeodata()
})

describe('village plan mapping (design.md §4.5)', () => {
  it('maps every people to a period-accurate plan', () => {
    for (const v of VILLAGES) {
      expect(VILLAGE_PLANS[v.peopleId ?? ''], v.id).toBeTruthy()
    }
  })

  it('the Bemba get no cattle plan (docs/peoples-1890.md §5.1)', () => {
    // They lived in the tsetse belt by citemene finger millet and kept no
    // cattle, so the Central Cattle Pattern ring — which the game mapped them
    // to, kraal and all — was the wrong organising principle for them.
    expect(VILLAGE_PLANS.bemba).not.toBe('ring')
    expect(VILLAGE_PLANS.bemba).toBe('compound')
  })
})

describe.each(SEEDS)('layout invariants (seed %i)', (seed) => {
  it.each(PLACES.map((p) => [p.id] as const))('%s: windows keep a clear line outward', (id) => {
    const layout = sharedLayout(id, seed)
    const port = PORTS.some((p) => p.id === id)
    const bodies = solidBodies(layout, port)
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const gap = Math.hypot(bodies[i].x - bodies[j].x, bodies[i].z - bodies[j].z) - bodies[i].r - bodies[j].r
        expect(gap, `${id}: bodies ${i}/${j} wall gap`).toBeGreaterThan(0.85)
      }
    }
  })

  it.each(PLACES.map((p) => [p.id] as const))('%s: no building stands on a lane', (id) => {
    const layout = sharedLayout(id, seed)
    const port = PORTS.some((p) => p.id === id)
    const bodies = solidBodies(layout, port)
    for (const path of layout.paths) {
      for (const [sx, sz] of laneSamples(path.points)) {
        for (const b of bodies) {
          expect(Math.hypot(sx - b.x, sz - b.z), `${id}: lane sample inside a body`).toBeGreaterThan(b.r - 0.05)
        }
      }
    }
  })

  it.each(PLACES.map((p) => [p.id] as const))('%s: every door is reachable, no corner squeeze', (id) => {
    const layout = sharedLayout(id, seed)
    const port = PORTS.some((p) => p.id === id)
    const bodies = solidBodies(layout, port)
    const doors: Array<{ door: [number, number]; owner: Body | null }> = layout.dwellings.map((d) => ({
      door: d.door,
      owner: { x: d.x, z: d.z, r: bodyR(d) },
    }))
    for (const it of layout.interactives) {
      if (it.door) doors.push({ door: it.door, owner: { x: it.pos[0], z: it.pos[1], r: interactiveR(it, port) } })
    }
    for (const { door, owner } of doors) {
      expect(Math.hypot(door[0], door[1]), `${id}: door inside the walkable radius`).toBeLessThan(layout.radius)
      for (const b of bodies) {
        if (owner && b.x === owner.x && b.z === owner.z) continue
        // A standing spot exists directly at the door: no OTHER body covers it.
        expect(Math.hypot(door[0] - b.x, door[1] - b.z), `${id}: door sealed by a neighbour`).toBeGreaterThan(b.r + 0.3)
      }
    }
  })

  it.each(PLACES.map((p) => [p.id] as const))('%s: no building corner reaches the walkable edge', (id) => {
    const layout = sharedLayout(id, seed)
    for (const d of layout.dwellings) {
      const cornerR =
        d.kind === 'warehouse' ? Math.hypot(d.r, 2.3) : d.kind === 'box' ? d.r * 1.33 : d.kind === 'mosque' ? d.r * 1.29 : d.r
      expect(
        Math.hypot(d.x, d.z) + cornerR,
        `${id}: ${d.kind} corner inside the radius`,
      ).toBeLessThan(layout.radius - 0.85)
    }
  })

  it.each(PLACES.map((p) => [p.id] as const))('%s: the spawn corridor stays clear', (id) => {
    const layout = sharedLayout(id, seed)
    const port = PORTS.some((p) => p.id === id)
    for (const b of solidBodies(layout, port)) {
      if (b.z > 5 && b.z < layout.radius) {
        expect(Math.abs(b.x) - b.r, `${id}: body juts into the spawn corridor`).toBeGreaterThan(0.6)
      }
    }
  })

  it.each(PORTS.map((p) => [p.id] as const))('%s: winding lanes, a square, buildings front their lane', (id) => {
    const layout = sharedLayout(id, seed)
    // An organic network: main + cross lane + square (+ alleys with size),
    // and the main lanes are genuinely winding, not straight axes.
    expect(layout.paths.length).toBeGreaterThanOrEqual(3)
    expect(layout.paths.some((p) => p.width >= 6), `${id}: a small square exists`).toBe(true)
    const [main, cross] = layout.paths
    let lateral = 0
    for (const lane of [main, cross]) {
      const a = lane.points[0]
      const b = lane.points[lane.points.length - 1]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (const [px, pz] of lane.points.slice(1, -1)) {
        lateral += Math.abs(((b[0] - a[0]) * (a[1] - pz) - (a[0] - px) * (b[1] - a[1])) / len)
      }
      expect(lane.points.length, `${id}: lane is a polyline, not an axis`).toBeGreaterThanOrEqual(4)
    }
    expect(lateral, `${id}: lanes are winding`).toBeGreaterThan(1)
    // Six functional buildings, each fronting a lane with its door.
    const functional = layout.interactives
    expect(functional).toHaveLength(6)
    for (const it of functional) {
      expect(it.rot, `${id}: ${it.type} carries its yaw`).toBeTypeOf('number')
      const d = Math.min(...layout.paths.map((p) => closestOnPolyline(p.points, it.door![0], it.door![1]).dist))
      expect(d, `${id}: ${it.type} door reachable directly from a lane`).toBeLessThan(3.2)
    }
    // Every dwelling house fronts a lane too (stalls/tents dress the market,
    // the landmark tower is no dwelling).
    for (const d of layout.dwellings) {
      if (d.kind === 'stall' || d.kind === 'tent' || d.kind === 'tower') continue
      const dist = Math.min(...layout.paths.map((p) => closestOnPolyline(p.points, d.door[0], d.door[1]).dist))
      expect(dist, `${id}: ${d.kind} door reachable directly from a lane`).toBeLessThan(3.4)
    }
  })

  it('the ehen approaches lie on the final layout facing', () => {
    const tents = sharedLayout('tuareg-village', seed).dwellings.filter((d) => d.kind === 'tent')
    expect(tents.length).toBeGreaterThan(0)
    for (const d of tents) {
      const dx = d.door[0] - d.x
      const dz = d.door[1] - d.z
      const distance = Math.hypot(dx, dz)
      expect(distance).toBeGreaterThan(d.r * 1.3)
      expect(dx / distance).toBeCloseTo(Math.sin(d.rot))
      expect(dz / distance).toBeCloseTo(Math.cos(d.rot))
    }
  })

  it.each(VILLAGES.map((v) => [v.id, VILLAGE_PLANS[v.peopleId ?? '']] as const))(
    '%s: follows its %s plan',
    (id, plan) => {
      const layout = sharedLayout(id, seed)
      const huts = layout.dwellings.filter((d) => d.kind === 'hut' || d.kind === 'box' || d.kind === 'tent' || d.kind === 'shelter')
      expect(huts.length, `${id}: the village is inhabited`).toBeGreaterThanOrEqual(6)
      if (plan === 'ring') {
        // Central Cattle Pattern / enkang: cattle enclosure at the centre,
        // huts on the ring, a perimeter fence.
        expect(layout.pen, `${id}: central cattle enclosure`).not.toBeNull()
        expect(layout.fences.length).toBeGreaterThanOrEqual(2)
        for (const h of huts) {
          const r = Math.hypot(h.x, h.z)
          expect(r, `${id}: hut on the ring`).toBeGreaterThan(11.5)
          expect(r, `${id}: hut on the ring`).toBeLessThan(19)
        }
      } else if (plan === 'street') {
        // One cleared wide axis with two facing rows.
        const axis = layout.paths.find((p) => p.width >= 6)
        expect(axis, `${id}: the street axis exists`).toBeTruthy()
        let left = 0
        let right = 0
        for (const h of huts) {
          const c = closestOnPolyline(axis!.points, h.x, h.z)
          expect(Math.hypot(h.door[0] - c.x, h.door[1] - c.z), `${id}: door on the street`).toBeLessThan(6.5)
          if (h.x < c.x) left++
          else right++
        }
        expect(left, `${id}: houses face each other across the street`).toBeGreaterThanOrEqual(2)
        expect(right, `${id}: houses face each other across the street`).toBeGreaterThanOrEqual(2)
      } else if (plan === 'scatter') {
        // No lanes beyond the common paths, no compound fences.
        expect(layout.paths.length).toBe(3)
        const fenceAllowance = id === 'tuareg-village' ? 1 : 0 // the goat pen
        expect(layout.fences.length).toBeLessThanOrEqual(fenceAllowance)
      } else if (plan === 'ksar') {
        // Fortified block: a stone perimeter, dense flat-roofed houses.
        expect(layout.fences.some((f) => f.kind === 'stone'), `${id}: perimeter wall`).toBe(true)
        expect(layout.dwellings.filter((d) => d.kind === 'box').length).toBeGreaterThanOrEqual(8)
      } else if (plan === 'riverstrip' || plan === 'coastrow') {
        // A house band along one shore-parallel lane, doors onto it.
        const shore = layout.paths.find((p) => p.width >= 2 && Math.abs(p.points[0][0]) > 10)
        expect(shore, `${id}: the shore lane exists`).toBeTruthy()
        const boxes = layout.dwellings.filter((d) => d.kind === 'box')
        expect(boxes.length).toBeGreaterThanOrEqual(7)
        for (const b of boxes) {
          const c = closestOnPolyline(shore!.points, b.door[0], b.door[1])
          expect(Math.hypot(b.door[0] - c.x, b.door[1] - c.z), `${id}: door on the shore lane`).toBeLessThan(3.2)
        }
      } else {
        // Compound cluster: lanes to the compound entrances (beyond the 3
        // common paths) and fenced enclosures where the region fences.
        expect(layout.paths.length).toBeGreaterThanOrEqual(6)
        if (id === 'hausa-village' || id === 'mandinka-village') {
          expect(layout.fences.length, `${id}: walled compounds`).toBeGreaterThanOrEqual(3)
          expect(layout.dwellings.some((d) => d.kind === 'granary'), `${id}: granaries inside`).toBe(true)
        }
        if (id === 'bemba-village') {
          // docs/peoples-1890.md §5.1: tsetse belt, citemene millet — no
          // cattle, so no kraal; and no wall either, since the stockade is
          // attested for their VICTIMS, not for Bemba villages themselves.
          expect(layout.pen, `${id}: no livestock pen`).toBeNull()
          expect(layout.fences.length, `${id}: no invented stockade`).toBe(0)
          expect(layout.dwellings.some((d) => d.kind === 'granary'), `${id}: millet granaries`).toBe(true)
        }
      }
    },
  )

  it('timbuktu always builds the Djinguereber mosque', () => {
    // The landmark is guaranteed per run (design.md §4.4) — a fixed-spot-only
    // placement silently skipped it in ~6 % of seeds (found by the polish
    // gate); sweep-verified across a wide seed range here. 14 seeds per outer
    // seed keep the 42-seed range while staying far below the test timeout
    // under a loaded full run (40 per outer seed took ~9 s alone).
    for (let s = seed; s < seed + 14; s++) {
      const layout = sharedLayout('timbuktu', s)
      expect(layout.dwellings.some((d) => d.kind === 'mosque'), `seed ${s}`).toBe(true)
    }
  })

  it('ports outscale villages in fabric (Cairo vs Boma)', () => {
    const cairo = sharedLayout('cairo', seed)
    const boma = sharedLayout('boma', seed)
    expect(cairo.radius).toBeGreaterThan(boma.radius)
    expect(cairo.dwellings.length).toBeGreaterThan(boma.dwellings.length)
  })
})
