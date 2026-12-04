// Low-poly, vertex-colored flora/prop geometries. Each builder merges its
// parts into a single BufferGeometry for instanced rendering; splitFoliage
// splits a species into base and crown meshes where the season needs it, and
// the baked 'foliage' attribute drives the dry-season collapse. Colors carry
// slight per-vertex jitter for a hand-made look.

import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ROCK_FOOTPRINT_UNITS } from '../world/communicationRock'
import { mulberry32 } from '../world/noise'

/** Paint a geometry with a base color plus deterministic per-vertex jitter. */
function tint(geo: THREE.BufferGeometry, hex: string, jitter = 0.08, seed = 1): THREE.BufferGeometry {
  const base = new THREE.Color(hex)
  const rand = mulberry32(seed)
  const count = geo.attributes.position.count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const f = 1 + (rand() - 0.5) * 2 * jitter
    colors[i * 3] = Math.min(1, base.r * f)
    colors[i * 3 + 1] = Math.min(1, base.g * f)
    colors[i * 3 + 2] = Math.min(1, base.b * f)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geo
}

/**
 * Mark a part as FOLIAGE (the 'foliage' attribute = its class on every vertex). The
 * dry-season collapse (point 144) keys on this baked, PER-PART-UNIFORM signal
 * — never on the jittered colour: colour varies per vertex by design, and a
 * position mask derived from it collapsed neighbouring vertices by different
 * amounts, tearing the crowns into the shards of the 16.07 critical bug. An
 * attribute set at build time is identical across a part by construction, so
 * the part moves as one and nothing can tear.
 */
// Class 1 = tree crown (bare-branch collapse), class 2 = ground flora
// (anchored at the soil, it SPROUTS/withdraws there — point 151). Always one
// value per part: per-vertex variation is what tore the crowns (16.07 bug).
function foliage(geo: THREE.BufferGeometry, cls: 1 | 2 = 1): THREE.BufferGeometry {
  const count = geo.attributes.position.count
  geo.setAttribute('foliage', new THREE.BufferAttribute(new Float32Array(count).fill(cls), 1))
  return geo
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Every part must carry the foliage attribute or mergeGeometries drops it:
  // unmarked parts (trunks, rocks, nuts) default to 0 = never collapses.
  for (const p of parts) {
    if (!p.attributes.foliage) {
      const count = p.attributes.position.count
      p.setAttribute('foliage', new THREE.BufferAttribute(new Float32Array(count), 1))
    }
  }
  const merged = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  return merged
}

/**
 * Split a merged flora geometry into its CROWN (foliage attribute == 1) and the
 * REST (foliage != 1: trunk, branches, props). In the travel scene the
 * dry-season crown collapse (point 144) then rides the crown mesh's own INSTANCE
 * MATRIX (point 175) instead of a per-instance vertex-shader attribute — the
 * latter races its rebuild re-upload on WebGPU and jittered the crowns. `foliage`
 * is per-part-uniform (set once per merged part), so every triangle belongs to
 * one part and is assigned by its first vertex's value. Returns non-indexed
 * geometries carrying position / normal / color / foliage.
 */
export function splitFoliage(geo: THREE.BufferGeometry): {
  base: THREE.BufferGeometry
  crown: THREE.BufferGeometry
} {
  const src = geo.index ? geo.toNonIndexed() : geo
  const pos = src.attributes.position.array
  const nrm = src.attributes.normal.array
  const col = src.attributes.color.array
  const fol = src.attributes.foliage.array
  const base = { p: [] as number[], n: [] as number[], c: [] as number[], f: [] as number[] }
  const crown = { p: [] as number[], n: [] as number[], c: [] as number[], f: [] as number[] }
  const triCount = pos.length / 9 // 3 verts * 3 components
  for (let t = 0; t < triCount; t++) {
    // Per-part-uniform foliage: the whole triangle shares its first vertex's class.
    const dst = fol[t * 3] === 1 ? crown : base
    for (let k = 0; k < 3; k++) {
      const vi = t * 3 + k
      dst.p.push(pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2])
      dst.n.push(nrm[vi * 3], nrm[vi * 3 + 1], nrm[vi * 3 + 2])
      dst.c.push(col[vi * 3], col[vi * 3 + 1], col[vi * 3 + 2])
      dst.f.push(fol[vi])
    }
  }
  if (geo.index) src.dispose()
  const build = (d: typeof base): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d.p), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(d.n), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(d.c), 3))
    g.setAttribute('foliage', new THREE.BufferAttribute(new Float32Array(d.f), 1))
    return g
  }
  return { base: build(base), crown: build(crown) }
}

// Keep each authored part and its transform while reducing primitive grids.
function sphere(radius: number, width: number, height: number, scale: number): THREE.SphereGeometry {
  return new THREE.SphereGeometry(radius, Math.max(3, Math.round(width * scale)), Math.max(2, Math.round(height * scale)))
}

function radialSegments(sides: number, scale: number): number {
  return Math.max(3, Math.round(sides * scale))
}

function dressingStone(radius: number, scale: number): THREE.BufferGeometry {
  return scale < 1 ? new THREE.IcosahedronGeometry(radius, 0) : new THREE.DodecahedronGeometry(radius, 0)
}

/** Umbrella-crowned savanna tree. Height ~2.2 units, origin at the ground. */
export function buildAcacia(scale = 1): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.07, 0.16, 1.5, radialSegments(6, scale))
  trunk.translate(0, 0.75, 0)
  tint(trunk, '#6b4f2a', 0.1, 11)

  const crown = sphere(1.15, 8, 5, scale)
  crown.scale(1, 0.3, 1)
  crown.translate(0.1, 1.75, 0)
  tint(crown, '#6e7c2f', 0.14, 12)
  foliage(crown)

  const crown2 = sphere(0.6, 7, 4, scale)
  crown2.scale(1, 0.32, 1)
  crown2.translate(-0.55, 1.45, 0.3)
  tint(crown2, '#5f6e28', 0.14, 13)
  foliage(crown2)

  return merge([trunk, crown, crown2])
}

/** Tall rainforest tree with a layered canopy. Height ~3.6 units.
 *
 * Crown colours (point 206, Central reopen): THREE.Color converts the authored
 * hex from sRGB to the LINEAR working space, so a "dark green" hex lands far
 * darker than it reads on a colour picker — the old #1f5323/#2a6128/#245a24
 * came out at linear luminance 0.066/0.092/0.078, 2-2.7x darker than every
 * other crown (acacia 0.18/0.14, palm 0.12/0.16, bush 0.19). The global x1.9
 * material lift was calibrated against that brighter average, and the Congo
 * additionally runs under a permanent wet-season sun dim (x0.6 year round) and
 * dense mutual canopy shadow — so jungle crowns alone still read near-black.
 * These hexes put the jungle crown at linear luminance 0.123/0.168/0.141: a
 * LIT deep green, still a step darker than the savanna's olive acacia.
 * Pinned by the max-greenness luminance floor in flora.test.ts. */
export function buildJungleTree(scale = 1): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.12, 0.22, 2.6, radialSegments(6, scale))
  trunk.translate(0, 1.3, 0)
  tint(trunk, '#4e3d24', 0.1, 21)

  const c1 = sphere(1.25, 8, 6, scale)
  c1.scale(1, 0.75, 1)
  c1.translate(0, 2.95, 0)
  tint(c1, '#2b7030', 0.16, 22)
  foliage(c1)

  const c2 = sphere(0.85, 7, 5, scale)
  c2.translate(0.75, 2.5, 0.25)
  tint(c2, '#37813a', 0.16, 23)
  foliage(c2)

  const c3 = sphere(0.7, 7, 5, scale)
  c3.translate(-0.65, 2.65, -0.3)
  tint(c3, '#317736', 0.16, 24)
  foliage(c3)

  return merge([trunk, c1, c2, c3])
}

/**
 * One feathered palm-frond blade: a tapering strip along +z whose centreline
 * arches up then droops to `-tipDrop` at the tip, with the two edges folded
 * below the midrib (a soft V crease) so it reads as a feathered leaf under
 * smooth normals. The flora materials are single-sided, so the strip carries
 * its own back faces (flipped winding, negated normals). Origin at the stalk
 * end — the frond ATTACHES at (0,0,0), never floats off its crown.
 */
function frondBlade(
  len: number,
  halfWidth: number,
  segs: number,
  tipDrop: number,
  rise: number,
): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  for (let s = 0; s <= segs; s++) {
    const t = s / segs
    const z = t * len
    // Quadratic arch: rises with `rise`, ends `tipDrop` below the base.
    const y = rise * t - (rise + tipDrop) * t * t
    // Leaf-shaped taper: near-zero at the stalk AND the tip, widest mid-blade.
    const w = Math.max(halfWidth * Math.sin(Math.PI * Math.pow(t, 0.8)), 0.015)
    const fold = w * 0.75 // edges droop below the midrib (feather crease)
    pos.push(-w, y - fold, z, 0, y, z, w, y - fold, z)
    uv.push(0, t, 0.5, t, 1, t)
  }
  const idx: number[] = []
  for (let s = 0; s < segs; s++) {
    const a = s * 3
    const b = a + 3
    idx.push(a, b, a + 1, a + 1, b, b + 1)
    idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2)
  }
  const front = new THREE.BufferGeometry()
  front.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  front.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2))
  front.setIndex(idx)
  front.computeVertexNormals()
  const back = front.clone()
  const bi = back.index!.array as Uint16Array | Uint32Array
  for (let i = 0; i < bi.length; i += 3) {
    const t = bi[i + 1]
    bi[i + 1] = bi[i + 2]
    bi[i + 2] = t
  }
  const bn = back.attributes.normal.array as Float32Array
  for (let i = 0; i < bn.length; i++) bn[i] = -bn[i]
  const blade = mergeGeometries([front, back], false)
  front.dispose()
  back.dispose()
  return blade
}

/**
 * Coconut palm (redesigned): ONE continuous, gently curved, tapering trunk —
 * a single bent cylinder, never stacked segments (the old build's laterally
 * offset stack read as floating chunks with gaps) — a husk bud seating the
 * crown EXACTLY on the trunk top, and a radial fan of feathered blade fronds
 * in two staggered layers (raised over drooping), every stalk rooted at the
 * trunk-top point. `detailed` is the taller first-person variant with more,
 * longer fronds and coconuts. Fronds are foliage class 1 (dry-season crown
 * collapse); trunk, bud and nuts stay class 0 — the §19.13 season path is
 * unchanged.
 */
export function buildPalm(detailed = false, scale = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const height = detailed ? 4.4 : 2.8
  const lean = detailed ? 0.55 : 0.35
  // Trunk: one tapered cylinder with height segments, bent along a quadratic
  // curve toward +x, normals recomputed for the bend.
  const heightSegs = Math.max(1, Math.round((detailed ? 8 : 6) * scale))
  const trunk = new THREE.CylinderGeometry(0.09, 0.18, height, radialSegments(7, scale), heightSegs)
  trunk.translate(0, height / 2, 0)
  {
    const p = trunk.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, p.getY(i) / height))
      p.setX(i, p.getX(i) + lean * t * t)
    }
    trunk.computeVertexNormals()
  }
  tint(trunk, '#7a5c33', 0.12, 31)
  parts.push(trunk)
  const topX = lean
  const topY = height
  // Husk bud: overlaps the trunk top and the frond stalks — the crown sits ON
  // the trunk, never above a gap.
  const bud = sphere(0.16, 6, 4, scale)
  bud.scale(1, 0.8, 1)
  bud.translate(topX, topY, 0)
  tint(bud, '#6f5a30', 0.1, 36)
  parts.push(bud)
  // Frond fan: feathered blades radiating from the bud, alternating a raised
  // and a drooping layer, with deterministic per-frond variation.
  const fronds = detailed ? 9 : 7
  const baseLen = detailed ? 2.2 : 1.5
  const rand = mulberry32(7)
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + (rand() - 0.5) * 0.25
    const len = baseLen * (0.85 + rand() * 0.3)
    const tilt = (i % 2 ? 0.12 : 0.5) + (rand() - 0.5) * 0.12
    const blade = frondBlade(len, len * 0.14, Math.max(1, Math.round((detailed ? 6 : 4) * scale)), len * 0.4, len * 0.5)
    blade.rotateX(-tilt)
    blade.rotateY(a)
    blade.translate(topX, topY, 0)
    tint(blade, i % 2 ? '#3f6b2a' : '#4a7a30', 0.12, 41 + i)
    foliage(blade)
    parts.push(blade)
  }
  // Coconuts under the bud on the detailed variant.
  if (detailed) {
    for (let i = 0; i < 3; i++) {
      const nut = sphere(0.12, 5, 4, scale)
      const a = (i / 3) * Math.PI * 2 + 0.4
      nut.translate(topX + Math.sin(a) * 0.2, topY - 0.16, Math.cos(a) * 0.2)
      tint(nut, '#5c4526', 0.1, 51 + i)
      parts.push(nut)
    }
  }
  return merge(parts)
}

/** Dry shrub. Height ~0.55 units. */
export function buildBush(scale = 1): THREE.BufferGeometry {
  const b1 = sphere(0.42, 6, 4, scale)
  b1.scale(1, 0.65, 1)
  b1.translate(0, 0.28, 0)
  tint(b1, '#7d7c35', 0.18, 61)
  foliage(b1, 2)
  const b2 = sphere(0.28, 5, 4, scale)
  b2.scale(1, 0.7, 1)
  b2.translate(0.3, 0.2, 0.15)
  tint(b2, '#8a8340', 0.18, 62)
  foliage(b2, 2)
  return merge([b1, b2])
}

/** Weathered boulder. */
export function buildRock(scale = 1): THREE.BufferGeometry {
  const r = dressingStone(0.5, scale)
  r.scale(1, 0.62, 0.8)
  r.translate(0, 0.24, 0)
  tint(r, '#8a8178', 0.12, 71)
  return merge([r]) // through merge so it carries the (zero) foliage attribute
}

/**
 * How high the scattered boulder's top stands above the ground it sits on, in
 * the mesh's own units — what a child's feet are at when it climbs one
 * (work-order 1080). Its instance scale multiplies this exactly as it multiplies
 * the footprint the collider is derived from, so the drawn stone and the height
 * the game stands a child at cannot drift apart.
 *
 * Read off `buildRock`'s own transform rather than measured by eye: the highest
 * vertex of a unit dodecahedron sits at φ/√3 of its radius, and the geometry is
 * built at radius 0.5, squashed to 0.62 in Y and lifted 0.24 clear of the
 * ground. `flora.test.ts` pins this against the geometry itself.
 */
const DODECAHEDRON_TOP = (1 + Math.sqrt(5)) / 2 / Math.sqrt(3)
export const ROCK_TOP_UNITS = 0.5 * DODECAHEDRON_TOP * 0.62 + 0.24

/**
 * How far the scattered boulder's DRAWN silhouette reaches sideways, in the
 * mesh's own units: the radius `buildRock` builds its dodecahedron at, which
 * its X axis keeps untouched (Z is squashed to 0.8 of it). No vertex of the
 * rotated solid quite reaches it — the widest is 0.4884 — so this is the drawn
 * stone's own footprint, rounded OUT rather than in.
 *
 * A stone low enough to be walked over raises the ground exactly this far
 * (work-order 1149), so the rise covers the whole silhouette and still ends
 * within a few centimetres of it — never lifting a foot standing on the open
 * grass beside it. `flora.test.ts` pins both halves against the geometry.
 */
export const ROCK_RADIUS_UNITS = 0.5

/** Native height of the settlement-scale play-rock mesh. Its instance scale is
 *  still derived from its footprint, so renderer and collider stay coupled. */
export const PLAY_ROCK_HEIGHT_UNITS = 1.05

/**
 * One of the two large rocks used by the children's bank game. The scattered
 * dressing keeps `buildRock`'s cheap detail-0 mesh; only these two conspicuous
 * instances pay for detail 1 and deterministic vertex weathering.
 *
 * The bottom band is flattened after weathering and the mesh is left level.
 * Its instance may yaw around that base, but never rolls onto an arbitrary
 * dodecahedron vertex — the failure that made the large stones look balanced.
 */
export function buildPlayRock(seed: number): THREE.BufferGeometry {
  const rock = new THREE.DodecahedronGeometry(0.5, 1)
  const position = rock.getAttribute('position') as THREE.BufferAttribute
  const rand = mulberry32(seed >>> 0)
  const weathering = new Map<string, number>()
  let maxRadius = 0

  // PolyhedronGeometry repeats positions at face seams. Keying the seeded noise
  // by coordinate gives every copy the same displacement, so weathering cannot
  // tear a seam open.
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    const key = `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`
    let factor = weathering.get(key)
    if (factor === undefined) {
      factor = 0.9 + rand() * 0.2
      weathering.set(key, factor)
    }
    position.setXYZ(i, x * factor, y * factor, z * factor)
    maxRadius = Math.max(maxRadius, Math.hypot(x * factor, z * factor))
  }

  const footprintScale = ROCK_FOOTPRINT_UNITS / Math.max(Number.EPSILON, maxRadius)
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(
      i,
      position.getX(i) * footprintScale,
      position.getY(i),
      position.getZ(i) * footprintScale,
    )
    minY = Math.min(minY, position.getY(i))
    maxY = Math.max(maxY, position.getY(i))
  }

  const spanY = Math.max(Number.EPSILON, maxY - minY)
  const baseBand = PLAY_ROCK_HEIGHT_UNITS * 0.2
  for (let i = 0; i < position.count; i++) {
    const y = ((position.getY(i) - minY) / spanY) * PLAY_ROCK_HEIGHT_UNITS
    position.setY(i, y <= baseBand ? 0 : y)
  }
  position.needsUpdate = true
  rock.computeVertexNormals()
  tint(rock, '#8a8178', 0.1, seed ^ 0x504c4159)
  return merge([rock])
}

/**
 * The erratic of the communication PoC (work-order 482): the same weathered
 * rock as the dressing, but a single UPRIGHT block on a low foot of splinters —
 * ~1.8 units across and ~3.2 tall, where the tallest dressing pile (a kopje at
 * its largest instance scale) reaches ~1.9. It is meant to be recognised from a
 * distance and mistaken for nothing else, which is why it differs in SHAPE
 * (standing, not squatting) and not only in size. Built at the world scale the
 * scene draws it at, so `world/communicationRock.ts`'s footprint and height are
 * the mesh's own.
 */
export function buildErraticBoulder(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  // The standing block: a stretched dodecahedron, leant slightly off plumb so
  // it reads as a fallen erratic rather than a placed pillar.
  const block = new THREE.DodecahedronGeometry(0.62, 0)
  block.scale(1.28, 2.5, 1.1)
  block.rotateZ(0.13)
  block.rotateY(0.4)
  block.translate(0, 1.62, 0)
  tint(block, '#7f776d', 0.11, 171)
  parts.push(block)
  // Splinters at its foot, the way a weathered block sheds them.
  const foot = [
    [0.42, 0.2, 0.2, 0.3],
    [-0.4, 0.16, -0.18, 0.28],
    [0.06, 0.14, -0.42, 0.24],
  ] as const
  foot.forEach(([x, y, z, r], i) => {
    const chip = new THREE.DodecahedronGeometry(r, 0)
    chip.scale(1, 0.68, 0.9)
    chip.rotateY(i * 1.1)
    chip.translate(x, y, z)
    tint(chip, '#8a8178', 0.13, 174 + i)
    parts.push(chip)
  })
  return merge(parts)
}

/** Baobab: massive bottle trunk with a sparse, flat branch crown. ~3 units. */
export function buildBaobab(scale = 1): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.42, 0.62, 2.2, radialSegments(8, scale))
  trunk.translate(0, 1.1, 0)
  tint(trunk, '#9a7f5e', 0.08, 91)
  const parts: THREE.BufferGeometry[] = [trunk]
  // A ring of stubby branches under a thin, flat crown that collapses in the
  // dry season (foliage).
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const branch = new THREE.CylinderGeometry(0.05, 0.11, 0.9, radialSegments(5, scale))
    branch.translate(0, 0.45, 0)
    branch.rotateZ(0.9)
    branch.rotateY(a)
    branch.translate(Math.cos(a) * 0.2, 2.15, Math.sin(a) * 0.2)
    tint(branch, '#8f755a', 0.1, 92 + i)
    parts.push(branch)
  }
  const crown = sphere(0.95, 7, 4, scale)
  crown.scale(1, 0.22, 1)
  crown.translate(0, 2.65, 0)
  tint(crown, '#7a7434', 0.2, 98)
  foliage(crown)
  parts.push(crown)
  return merge(parts)
}

/** Termite mound: reddish earthen spires (savanna). ~1.1 units. */
export function buildTermiteMound(scale = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const spec = [
    [0, 0, 0.34, 1.1],
    [0.28, 0.1, 0.22, 0.65],
    [-0.24, -0.12, 0.18, 0.5],
  ] as const
  spec.forEach(([x, z, r, h], i) => {
    const spire = new THREE.ConeGeometry(r, h, radialSegments(6, scale))
    spire.translate(x, h / 2, z)
    tint(spire, '#a3603a', 0.1, 101 + i)
    parts.push(spire)
  })
  return merge(parts)
}

/** Dead, bare tree (droughts, elephant damage). ~2 units. */
export function buildDeadTree(scale = 1): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.06, 0.14, 1.6, radialSegments(5, scale))
  trunk.translate(0, 0.8, 0)
  tint(trunk, '#7d7466', 0.1, 111)
  const parts: THREE.BufferGeometry[] = [trunk]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    const branch = new THREE.CylinderGeometry(0.03, 0.06, 0.9, radialSegments(4, scale))
    branch.translate(0, 0.45, 0)
    branch.rotateZ(0.7 + i * 0.15)
    branch.rotateY(a)
    branch.translate(0, 1.45, 0)
    tint(branch, '#736a5c', 0.1, 112 + i)
    parts.push(branch)
  }
  return merge(parts)
}

/** Papyrus/reed clump for river banks and lake shores. ~1.3 units. */
export function buildPapyrus(scale = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const lean = 0.12 + (i % 3) * 0.06
    const stem = new THREE.CylinderGeometry(0.02, 0.03, 1.15, radialSegments(4, scale))
    stem.translate(0, 0.58, 0)
    stem.rotateZ(lean)
    stem.rotateY(a)
    stem.translate(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08)
    tint(stem, '#5f7c33', 0.15, 121 + i)
    foliage(stem, 2)
    parts.push(stem)
    const head = sphere(0.11, 5, 4, scale)
    head.scale(1, 0.7, 1)
    head.translate(Math.cos(a) * (0.08 + Math.sin(lean) * 1.1), 1.18, Math.sin(a) * (0.08 + Math.sin(lean) * 1.1))
    tint(head, '#88a04a', 0.18, 131 + i)
    foliage(head, 2)
    parts.push(head)
  }
  return merge(parts)
}

/** Kopje: stacked granite boulders (savanna/high plateau). ~1.4 units. */
export function buildKopje(scale = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const spec = [
    [0, 0.4, 0, 0.85],
    [0.55, 0.35, 0.3, 0.55],
    [-0.5, 0.3, -0.2, 0.5],
    [0.1, 1.0, 0.1, 0.45],
  ] as const
  spec.forEach(([x, y, z, r], i) => {
    const rock = dressingStone(r, scale)
    rock.scale(1, 0.75, 0.9)
    rock.translate(x, y, z)
    tint(rock, '#96897c', 0.1, 141 + i)
    parts.push(rock)
  })
  return merge(parts)
}

/** Tuft of dry grass: crossed, tapered blades. Used as close-up scatter. */
export function buildGrassTuft(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.ConeGeometry(0.09, 0.42, 3)
    blade.scale(1, 1, 0.2)
    blade.rotateZ((i % 2 ? 1 : -1) * 0.18)
    blade.rotateY((i / 4) * Math.PI)
    blade.translate((i % 2) * 0.1 - 0.05, 0.2, ((i + 1) % 2) * 0.1 - 0.05)
    tint(blade, '#a89e55', 0.2, 81 + i)
    foliage(blade, 2)
    parts.push(blade)
  }
  return merge(parts)
}
