// Low-poly, vertex-colored geometry for the built cultural landmarks of
// design.md §4.4 (Meroë, Giza incl. the Sphinx, Great Zimbabwe, Lalibela,
// Kilwa, Aksum, Gondar, Bandiagara) plus the natural-site and skyline builders
// (Table Mountain). Same pattern as flora.ts: each builder merges its parts
// into one BufferGeometry with a base color and slight per-vertex jitter for a
// hand-made look; the origin sits at the ground and the footprint stays small
// enough that the silhouette reads from the travel camera (Meroë/Giza are
// deliberately larger, see their pins in landmarks.test.ts).

import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../world/noise'
import { buildPapyrus } from './flora'
import { GIZA_PLINTH, GIZA_PYRAMIDS, GIZA_SKIRT, GIZA_SPHINX, type GizaPyramid } from '../scenes/place/gizaSite'
import { SPHINX_FORM } from '../config/balance'
import { SPHINX_SITE_LOD, sphinxCrownHeight, sphinxDriftHeight, sphinxLodSpec, sphinxPartsFor, type SphinxSiteDetail } from '../world/sphinx'
import { buildSphinxGeometry } from './sphinx'

/** Paint a geometry with a base color plus deterministic per-vertex jitter. */
export function tint(geo: THREE.BufferGeometry, hex: string, jitter = 0.08, seed = 1): THREE.BufferGeometry {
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

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Some landmark builds mix flora parts (papyrus, with the point-144 foliage
  // attribute) into plain parts — mergeGeometries demands the attribute on all
  // or none, so fill the plain ones with 0 (= never collapses; the landmark
  // material carries no positionNode anyway).
  for (const part of parts) {
    if (!part.attributes.foliage) {
      const count = part.attributes.position.count
      part.setAttribute('foliage', new THREE.BufferAttribute(new Float32Array(count), 1))
    }
  }
  const merged = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  return merged
}

/** A single steep square pyramid (four-sided cone), base on the ground. */
function pyramid(x: number, z: number, base: number, height: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(base, height, 4)
  g.rotateY(Math.PI / 4) // faces flat toward the camera axes
  g.translate(x, height / 2, z)
  return tint(g, '#c9a76a', 0.09, seed)
}

/**
 * A Nubian pyramid whose top was taken off by the treasure hunters: the same
 * steep cone cut at `standing` of its height and left with a ragged crown of
 * loosened masonry, plus the rubble the demolition spilled at its foot. The
 * frustum keeps the pyramid's own slope, so the flanks still read as a steep
 * Nubian tomb rather than as a tower.
 */
function brokenPyramid(
  x: number,
  z: number,
  base: number,
  height: number,
  standing: number,
  seed: number,
): THREE.BufferGeometry[] {
  const rand = mulberry32(seed)
  const parts: THREE.BufferGeometry[] = []
  const stump = height * standing
  const topR = base * (1 - standing) // the cone's own radius at the break
  const frustum = new THREE.CylinderGeometry(topR, base, stump, 4)
  frustum.rotateY(Math.PI / 4)
  frustum.translate(x, stump / 2, z)
  parts.push(tint(frustum, '#c9a76a', 0.09, seed))
  // One corner of the courses above the break is still standing: the lopsided
  // silhouette is what makes the top read as torn open rather than sawn flat.
  const wa = rand() * Math.PI * 2
  const remnant = new THREE.BoxGeometry(topR * 0.95, topR * 1.2, topR * 0.6)
  remnant.rotateY(wa)
  remnant.translate(x + Math.cos(wa) * topR * 0.34, stump + topR * 0.35, z + Math.sin(wa) * topR * 0.34)
  parts.push(tint(remnant, '#c4a165', 0.1, seed + 30))
  // Loosened blocks left along the break, half-sunk into it, at uneven
  // heights — the ragged rim.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.8
    const rr = topR * (0.35 + rand() * 0.6)
    const w = topR * (0.32 + rand() * 0.28)
    const bh = topR * (0.3 + rand() * 0.65)
    const block = new THREE.BoxGeometry(w, bh, w)
    block.rotateY(rand() * Math.PI)
    block.rotateZ((rand() - 0.5) * 0.4) // tipped, half-loose
    block.translate(x + Math.cos(a) * rr, stump - topR * 0.2 + bh / 2, z + Math.sin(a) * rr)
    parts.push(tint(block, '#bf9a60', 0.13, seed + 40 + i))
  }
  // Debris thrown down the flanks and heaped at the base.
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2
    const rr = base * (0.85 + rand() * 0.45)
    const s = 0.13 + rand() * 0.2
    const heap = new THREE.CylinderGeometry(s * 0.4, s, s * 0.85, 5)
    heap.translate(x + Math.cos(a) * rr, s * 0.4, z + Math.sin(a) * rr)
    parts.push(tint(heap, '#b8935c', 0.12, seed + 60 + i))
  }
  return parts
}

/**
 * The Meroë field as a ~1890 expedition found it. `standing` is the fraction
 * of the original height still up: 1 means untouched, anything less means the
 * top was taken off. In 1834 Giuseppe Ferlini dismantled Kandake
 * Amanishakheto's pyramid from the top down for its treasure and set off a
 * wave of imitation — Lepsius recorded in 1844 that the discovery "has brought
 * many a pyramid to ruin", and ~40 Nubian pyramids lost their tops. The
 * pointed apexes a modern visitor photographs are 20th-century reconstruction.
 * So MOST of the field is broken-topped and two are left whole for contrast,
 * and none is cut so low that the steep Nubian silhouette stops reading.
 */
export const MEROE_PYRAMIDS: ReadonlyArray<{
  x: number
  z: number
  base: number
  height: number
  standing: number
}> = (() => {
  const rand = mulberry32(4201)
  const spots: Array<[number, number]> = [
    [0, 0],
    [2.85, 1.05],
    [-2.55, 1.5],
    [1.2, -2.7],
    [-1.5, -2.4],
    [4.5, -1.2],
  ]
  // Four of six broken (Ferlini worked the richest one); the two left whole
  // keep the field legible.
  const standing = [0.66, 1, 0.72, 0.63, 1, 0.55]
  return spots.map(([x, z], i) => {
    const base = 1.0 + rand() * 0.4
    const height = base * (2.6 + rand() * 0.6) // steep: height well over twice the base
    return {
      x: x + (rand() - 0.5) * 0.6,
      z: z + (rand() - 0.5) * 0.6,
      base,
      height,
      standing: standing[i],
    }
  })
})()

/** Meroë: a cluster of steep-sided Nubian pyramids (steeper than Giza),
 *  sandstone-toned, with slight size/position jitter — most of them
 *  broken-topped as the treasure hunters left them (see MEROE_PYRAMIDS).
 *  Rendered well above tree height (acacia ~2, baobab ~2.6) so the field is
 *  unmistakable at travel zoom (user request: much larger). */
export function buildMeroePyramids(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  MEROE_PYRAMIDS.forEach((p, i) => {
    if (p.standing >= 1) parts.push(pyramid(p.x, p.z, p.base, p.height, 4210 + i))
    else parts.push(...brokenPyramid(p.x, p.z, p.base, p.height, p.standing, 4210 + i))
  })
  return merge(parts)
}

/** How much of Khufu still stands: built to ~146.5 m, its apex and top
 *  courses are long quarried away, leaving ~138.5 m and a small flat summit
 *  platform where the point should be (docs/giza-1890.md §1.1). */
export const KHUFU_STANDING = 0.945

/** Khufu's standing height in the Giza field symbol's own units (base
 *  half-extent 1.6, Old-Kingdom slope): the skyline Sphinx is sized against it. */
export const GIZA_FIELD_KHUFU_HEIGHT = 1.6 * 0.64 * 2 * KHUFU_STANDING

/** The pyramids' weathered core tone in the Giza field symbol: the skyline
 *  Sphinx's stone is drawn in this family (SPHINX_FORM.emphasis.skyline). */
export const GIZA_FIELD_CORE_TONE = '#c9a76a'

/** Giza: the three great pyramids in their real southwest-diagonal row —
 *  Khufu NE (largest), Khafre centre, Menkaure SW, flatter-sided than the
 *  steep Nubian tombs (Old-Kingdom ~52° slope, height ≈ 0.64 · base) — with
 *  the Sphinx east of Khafre, buried to the shoulders as in 1890 (design.md
 *  §4.4; the shared definition's `landmark` level, or its `skyline` outline
 *  where the field stands on Cairo's horizon), and the ~1890 casing cues (docs/giza-1890.md §1.1-§1.2/§3): Khufu
 *  ends in a blunt flat platform, not a point; Khafre alone keeps a paler cap
 *  of original smooth Tura casing near its apex. Menkaure's red-granite casing
 *  is left to the walkable site (see below). Both cues are cosmetic; the
 *  footprint is unchanged. */
export function buildGizaPyramids(sphinxLod: 'landmark' | 'skyline' = 'landmark', withSphinx = true): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const core = GIZA_FIELD_CORE_TONE
  // [x, z, base half-extent] per pyramid: the diagonal row, Khufu largest in
  // the NE. Kept compact: the field stands only ~4 world units west of Cairo
  // (the real 13 km), so the symbol must not swallow the port marker or the
  // Nile.
  {
    // Khufu: the cone cut at KHUFU_STANDING of its height and closed FLAT —
    // the small summit platform 19th-century visitors climbed to.
    const [x, z, b] = [1.3, -1.3, 1.6]
    const stand = GIZA_FIELD_KHUFU_HEIGHT
    const frustum = new THREE.CylinderGeometry(b * (1 - KHUFU_STANDING), b, stand, 4)
    frustum.rotateY(Math.PI / 4)
    frustum.translate(x, stand / 2, z)
    parts.push(tint(frustum, core, 0.09, 8200))
  }
  {
    // Khafre: tawny core, and near the apex the pale smooth cap of surviving
    // Tura-limestone casing — the only Tura casing left on the plateau and the
    // cue that tells Khafre from Khufu at a glance.
    const [x, z, b] = [0, 0, 1.5]
    const h = b * 0.64 * 2
    const capStart = 0.8 // fraction of the height where the casing survives
    const coreH = h * capStart
    const coreG = new THREE.CylinderGeometry(b * (1 - capStart), b, coreH, 4)
    coreG.rotateY(Math.PI / 4)
    coreG.translate(x, coreH / 2, z)
    parts.push(tint(coreG, core, 0.09, 8201))
    const cap = new THREE.ConeGeometry(b * (1 - capStart) * 1.06, h - coreH, 4)
    cap.rotateY(Math.PI / 4)
    cap.translate(x, coreH + (h - coreH) / 2, z)
    // Low jitter: the casing reads smooth against the weathered core.
    parts.push(tint(cap, '#e8dcc2', 0.03, 8203))
  }
  {
    // Menkaure: the smallest, its point intact. Its lower courses ARE cased in
    // red Aswan granite in reality (docs/giza-1890.md §1.1), but at this distant
    // skyline / bird's-eye scale the smallest pyramid subtends only a few pixels
    // and a red base band read as a floating error stripe rather than granite
    // casing (user report, point 273). The casing is a close-range cue, so it is
    // carried ONLY by the walkable-site geometry (gizaSitePyramidParts), where
    // Menkaure is a giant the traveller stands beside; the distant silhouette
    // relies on the three-pyramid row and Khafre's cap for recognition.
    const [x, z, b] = [-1.2, 1.2, 0.8]
    const h = b * 0.64 * 2
    parts.push(pyramid(x, z, b, h, 8202))
  }
  // Sphinx east of Khafre, facing east like the real one: the ONE definition
  // at the distant level the view asks for (src/world/sphinx.ts).
  // The scenes draw it as its own mesh (`withSphinx` false) so the picture
  // checks can mask it (src/render/sphinxProbe.ts).
  if (withSphinx) parts.push(buildFieldSphinx(sphinxLod))
  return merge(parts)
}

/** The Sphinx's body length in the Giza field symbol at a distant level: the
 *  bird's-eye landmark at the field's compressed length, the Cairo skyline at
 *  the real proportion to Khufu (SPHINX_FORM.field.skylineCrownRatio). */
export function fieldSphinxLength(lod: 'landmark' | 'skyline'): number {
  const f = SPHINX_FORM.field
  if (lod === 'landmark') return f.length
  return (f.skylineCrownRatio * GIZA_FIELD_KHUFU_HEIGHT) / sphinxCrownHeight(lod)
}

/** The Sphinx in the Giza field symbol (bird's-eye landmark, Cairo skyline):
 *  the shared definition at a distant level, scaled and placed east of Khafre
 *  (SPHINX_FORM.field). */
export function buildFieldSphinx(lod: 'landmark' | 'skyline'): THREE.BufferGeometry {
  const f = SPHINX_FORM.field
  const geo = buildSphinxGeometry(lod)
  const length = fieldSphinxLength(lod)
  geo.scale(length, length, length)
  geo.translate(f.x, 0, f.z)
  return geo
}

/** Points of the field Sphinx the picture checks project into the frame
 *  (field units, as `buildFieldSphinx` places it): the crown, and the head's
 *  foot where it leaves the drift (the highest drift under the head; the
 *  ground where the level draws no drift). */
export function fieldSphinxAnchors(lod: 'landmark' | 'skyline'): { crown: [number, number, number]; headBase: [number, number, number] } {
  const f = SPHINX_FORM.field
  const len = fieldSphinxLength(lod)
  const head = sphinxPartsFor(lod).filter((p) => p.group === 'head')
  let minX = Infinity
  let maxX = -Infinity
  let half = 0
  for (const p of head) {
    minX = Math.min(minX, p.centre[0] - p.radii[0])
    maxX = Math.max(maxX, p.centre[0] + p.radii[0])
    half = Math.max(half, Math.abs(p.centre[2]) + p.radii[2])
  }
  let base = 0
  if (sphinxLodSpec(lod).driftCells > 0) {
    for (let i = 0; i <= 8; i++)
      for (let j = 0; j <= 8; j++) base = Math.max(base, sphinxDriftHeight(minX + ((maxX - minX) * i) / 8, -half + (2 * half * j) / 8, lod))
  }
  const hx = f.x + ((minX + maxX) / 2) * len
  return { crown: [hx, sphinxCrownHeight(lod) * len, f.z], headBase: [hx, base * len, f.z] }
}

/** The Great Sphinx at the WALKABLE site (design.md §4.4, docs/giza-1890.md
 *  §1.3): the shared definition at the site level the quality preset picks
 *  (`sphinxSiteDetail`), scaled to metres and placed east of Khafre, with the
 *  banding attribute its site material reads. The collider derives from the
 *  same definition (gizaSite.ts). */
export function buildGizaSiteSphinx(detail: SphinxSiteDetail): THREE.BufferGeometry {
  const geo = buildSphinxGeometry(SPHINX_SITE_LOD[detail], { banding: true })
  geo.scale(GIZA_SPHINX.length, GIZA_SPHINX.length, GIZA_SPHINX.length)
  geo.translate(GIZA_SPHINX.x, 0, GIZA_SPHINX.z)
  return geo
}

/** One great pyramid at the WALKABLE Giza site (design.md §4.4, point 273):
 *  the ~1890 casing cues — Khufu's blunt flat summit (missing apex) and
 *  Khafre's pale Tura-limestone cap, shared with buildGizaPyramids, plus
 *  Menkaure's red-granite skirt, which only this site carries — at site scale so the traveller walks
 *  around the mass as a giant building, and lifted onto its own bedrock plinth
 *  (Khafre stands on higher rock and so reads as tall as Khufu). */
export function gizaSitePyramidParts(p: GizaPyramid, seed: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  const core = '#c9a76a'
  const { x, z, base: b, height: h, ground: y0 } = p
  if (y0 > 0) {
    // The bedrock plateau Khafre stands on — a low, wide rock plinth so the
    // lifted pyramid does not float and reads as raised on higher ground.
    const rock = new THREE.CylinderGeometry(b * GIZA_PLINTH.top, b * GIZA_PLINTH.foot, y0, 4)
    rock.rotateY(Math.PI / 4)
    rock.translate(x, y0 / 2, z)
    parts.push(tint(rock, '#b0895a', 0.09, seed + 5))
  }
  if (p.standing < 1) {
    // Blunt top: the cone cut flat where the apex and top courses are gone.
    const stand = h * p.standing
    const frustum = new THREE.CylinderGeometry(b * (1 - p.standing), b, stand, 4)
    frustum.rotateY(Math.PI / 4)
    frustum.translate(x, y0 + stand / 2, z)
    parts.push(tint(frustum, core, 0.09, seed))
  } else if (p.cap) {
    // Stepped tawny core with the pale smooth casing cap near the apex.
    const capStart = 0.8
    const coreH = h * capStart
    const coreG = new THREE.CylinderGeometry(b * (1 - capStart), b, coreH, 4)
    coreG.rotateY(Math.PI / 4)
    coreG.translate(x, y0 + coreH / 2, z)
    parts.push(tint(coreG, core, 0.09, seed))
    const cap = new THREE.ConeGeometry(b * (1 - capStart) * 1.06, h - coreH, 4)
    cap.rotateY(Math.PI / 4)
    cap.translate(x, y0 + coreH + (h - coreH) / 2, z)
    parts.push(tint(cap, '#e8dcc2', 0.03, seed + 3))
  } else {
    const cone = new THREE.ConeGeometry(b, h, 4)
    cone.rotateY(Math.PI / 4)
    cone.translate(x, y0 + h / 2, z)
    parts.push(tint(cone, core, 0.09, seed))
  }
  if (p.skirt) {
    // The red Aswan-granite lower casing (docs/giza-1890.md §1.1): a SOLID
    // seated base course, not an open ringing band. It follows the pyramid's
    // own slope (its radii match the core at the ground and at its top edge) and
    // stands a hair proud so it reads as the cased outer face — capped, so it
    // has a real top course rather than a floating shell edge that z-fights or
    // reads as an error stripe (point 273). This close-range cue is the ONLY
    // place the granite is drawn; the distant skyline/bird's-eye Menkaure omits
    // it (see buildGizaPyramids).
    const { top: skirtTop, flare } = GIZA_SKIRT
    const skirt = new THREE.CylinderGeometry(b * (1 - skirtTop) * flare, b * flare, h * skirtTop, 4, 1, false)
    skirt.rotateY(Math.PI / 4)
    skirt.translate(x, y0 + (h * skirtTop) / 2, z)
    parts.push(tint(skirt, '#96604b', 0.06, seed + 7))
  }
  return parts
}

/** The walkable Giza plateau's pyramids (design.md §4.4, point 273): the three
 *  great pyramids in their SW-diagonal row at site scale, each carrying its
 *  ~1890 casing cue. One merged, vertex-colored geometry; the collidable
 *  masses are derived from the SAME GIZA_PYRAMIDS constants in gizaSite.ts.
 *  The Sphinx is its own mesh (buildGizaSiteSphinx): its level follows the
 *  quality preset and its stone carries the banded site material. */
export function buildGizaSiteMonuments(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  GIZA_PYRAMIDS.forEach((p, i) => parts.push(...gizaSitePyramidParts(p, 8300 + i * 10)))
  return merge(parts)
}

/** Great Zimbabwe: a curved mortarless dry-stone wall (segmented boxes) and a
 *  solid conical tower, weathered granite-grey. */
export function buildStoneCity(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const R = 2.0
  const seg = 12
  for (let i = 0; i < seg; i++) {
    // A ~200° arc of wall (leaves an opening) in thick, straight segments.
    const a = -Math.PI * 0.15 + (i / (seg - 1)) * Math.PI * 1.15
    const w = new THREE.BoxGeometry(0.55, 1.0, 0.3)
    w.rotateY(-a)
    w.translate(Math.cos(a) * R, 0.5, Math.sin(a) * R)
    parts.push(tint(w, '#8c847a', 0.1, 4300 + i))
  }
  // The conical tower inside the enclosure.
  const tower = new THREE.CylinderGeometry(0.28, 0.42, 1.5, 10)
  tower.translate(0.3, 0.75, 0.2)
  parts.push(tint(tower, '#948b80', 0.08, 4330))
  return merge(parts)
}

/** Lalibela: a cross-plan church hewn downward out of the living rock —
 *  a cruciform prism sunk into a flat rock slab, reddish tuff. */
export function buildRockChurches(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  // The rock slab the church is cut from.
  const slab = new THREE.BoxGeometry(3.0, 0.5, 3.0)
  slab.translate(0, 0.25, 0)
  parts.push(tint(slab, '#9a5238', 0.06, 4400))
  // A recessed trench (darker) framing the cross so it reads as cut-in.
  const trench = new THREE.BoxGeometry(1.9, 0.42, 0.62)
  trench.translate(0, 0.3, 0)
  parts.push(tint(trench, '#5f3323', 0.06, 4401))
  const trench2 = new THREE.BoxGeometry(0.62, 0.42, 1.9)
  trench2.translate(0, 0.3, 0)
  parts.push(tint(trench2, '#5f3323', 0.06, 4402))
  // The cross-shaped church body, standing a little proud of the slab top.
  const arm1 = new THREE.BoxGeometry(1.4, 0.55, 0.42)
  arm1.translate(0, 0.42, 0)
  parts.push(tint(arm1, '#a86048', 0.07, 4403))
  const arm2 = new THREE.BoxGeometry(0.42, 0.55, 1.4)
  arm2.translate(0, 0.42, 0)
  parts.push(tint(arm2, '#a86048', 0.07, 4404))
  return merge(parts)
}

/** Springing height and radius of the Kilwa arcade's round arches. */
export const KILWA_SPRING = 1.4
export const KILWA_ARCH_RADIUS = 0.5

/** Kilwa: the Great Mosque's broken coral-stone arcade and standing columns
 *  of differing heights on a low platform, pale coral-stone. */
export function buildCoastalRuins(): THREE.BufferGeometry {
  const rand = mulberry32(4500)
  const parts: THREE.BufferGeometry[] = []
  const plat = new THREE.BoxGeometry(3.2, 0.3, 2.0)
  plat.translate(0, 0.15, 0)
  parts.push(tint(plat, '#c9bf9e', 0.05, 4500))
  // Standing columns of varied height.
  const cols: Array<[number, number]> = [
    [-1.1, -0.6],
    [-0.4, 0.5],
    [0.5, -0.5],
    [1.2, 0.4],
  ]
  cols.forEach(([x, z], i) => {
    const h = 0.7 + rand() * 0.8
    const c = new THREE.CylinderGeometry(0.12, 0.14, h, 7)
    c.translate(x, 0.3 + h / 2, z)
    parts.push(tint(c, '#d3c9a8', 0.07, 4510 + i))
  })
  // The Great Mosque's coral-masonry arcade (UNESCO WHL 144): three piers
  // carrying two bays of round arches, ruined by 1890. The west bay keeps
  // most of its arch, broken off short of the far pier; the east bay is down
  // to its two springers. Conservative: no roof or dome is restored, since the
  // 1890 roof state is not evidenced.
  const pierX = [-0.5, 0.5, 1.5]
  pierX.forEach((x, i) => {
    const p = new THREE.BoxGeometry(0.22, KILWA_SPRING - 0.3, 0.22)
    p.translate(x, 0.3 + (KILWA_SPRING - 0.3) / 2, -1.0)
    parts.push(tint(p, '#cabf9e', 0.06, 4520 + i))
  })
  // Arc segments [bay centre x, from, to], angles in radians on a half-circle over each bay
  // (0 = east springer, PI = west springer).
  const segments: Array<[number, number, number]> = [
    [0, 0, 0.72 * Math.PI], // west bay: rises from the middle pier, breaks past the crown
    [0, 0.9 * Math.PI, Math.PI], // west bay: stub on the west pier
    [1.0, 0, 0.2 * Math.PI], // east bay: springer on the east pier
    [1.0, 0.82 * Math.PI, Math.PI], // east bay: springer on the middle pier
  ]
  segments.forEach(([cx, from, to], i) => {
    const arc = new THREE.TorusGeometry(KILWA_ARCH_RADIUS, 0.1, 4, 10, to - from)
    arc.rotateZ(from)
    arc.translate(cx, KILWA_SPRING, -1.0)
    parts.push(tint(arc, '#cdc2a1', 0.06, 4530 + i))
  })
  return merge(parts)
}

/**
 * The Aksum field as a ~1890 traveller found it — the opposite of the modern
 * postcard. Of the three great royal stelae only King Ezana's (~21 m) still
 * stood: it is "the only one of the three major royal obelisks that was never
 * broken". The 33 m Great Stele collapsed in antiquity (coins beneath it date
 * the fall to the late 4th century) and lay broken across the field — the
 * biggest object there — and the 24 m obelisk the Italians took to Rome in
 * 1937 (re-erected in Aksum only in 2008) lay fallen beside it. Around them a
 * scatter of smaller, rough, undecorated stelae.
 */
export const AKSUM_EZANA_HEIGHT = 2.6
/** The small rough stelae still upright: low and plain, none rivalling Ezana's. */
export const AKSUM_MINOR_HEIGHTS: readonly number[] = [0.8, 0.55, 0.65]
/** End-to-end span of the fallen Great Stele's broken pieces — the biggest
 *  object in the field, longer than the lone standing giant is tall. */
export const AKSUM_FALLEN_LENGTH = 3.4

/** Aksum: ONE lone giant standing — King Ezana's stele, tall, slender, still
 *  crowned — among FALLEN giants: the broken Great Stele lying clear across
 *  the field and a second fallen royal shaft, with a scatter of low rough
 *  stelae between and the broken stump at the fall's foot. Weathered granite
 *  grey (see AKSUM_* above for the record). */
export function buildStelae(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  // King Ezana's stele: clearly the tallest thing in the field and more
  // slender than anything else standing.
  const eh = AKSUM_EZANA_HEIGHT
  const ezana = new THREE.CylinderGeometry(0.055, 0.11, eh, 6)
  ezana.translate(0, eh / 2, 0)
  parts.push(tint(ezana, '#8f8a80', 0.08, 4600))
  const cap = new THREE.SphereGeometry(0.08, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2)
  cap.translate(0, eh, 0)
  parts.push(tint(cap, '#8f8a80', 0.08, 4601))
  // The scatter of small rough stelae: squat five-sided shafts, uncrowned.
  const minorSpots: Array<[number, number]> = [
    [0.85, 0.5],
    [-0.75, 0.6],
    [0.35, 1.05],
  ]
  AKSUM_MINOR_HEIGHTS.forEach((mh, i) => {
    const [x, z] = minorSpots[i]
    const shaft = new THREE.CylinderGeometry(0.05, 0.13, mh, 5)
    shaft.translate(x, mh / 2, z)
    parts.push(tint(shaft, '#8a857c', 0.1, 4610 + i))
  })
  // The fallen Great Stele: two broken pieces lying almost in line, thicker
  // than the standing giant and spanning AKSUM_FALLEN_LENGTH end to end.
  const dir = 0.5 // lie of the fall, radians about y
  const dx = Math.cos(dir)
  const dz = -Math.sin(dir)
  const cx = 0.1
  const cz = -0.9
  const pieces: Array<[number, number]> = [
    // [piece length, axial centre offset from the fall's midpoint]
    [1.9, -(AKSUM_FALLEN_LENGTH / 2 - 1.9 / 2)],
    [1.4, AKSUM_FALLEN_LENGTH / 2 - 1.4 / 2],
  ]
  pieces.forEach(([len, off], i) => {
    const r = 0.2
    const piece = new THREE.CylinderGeometry(r * 0.85, r, len, 6)
    piece.rotateZ(Math.PI / 2)
    piece.rotateY(dir)
    piece.translate(cx + dx * off, r, cz + dz * off)
    parts.push(tint(piece, '#87827a', 0.08, 4620 + i))
  })
  // The second fallen giant — the shaft Italy later carried to Rome.
  const r2 = 0.15
  const second = new THREE.CylinderGeometry(r2 * 0.85, r2, 2.2, 6)
  second.rotateZ(Math.PI / 2)
  second.rotateY(-0.9)
  second.translate(-1.05, r2, -0.15)
  parts.push(tint(second, '#87827a', 0.08, 4623))
  // The broken stump the Great Stele left standing at its base.
  const stump = new THREE.CylinderGeometry(0.16, 0.18, 0.35, 6)
  stump.translate(-1.55, 0.17, -0.2)
  parts.push(tint(stump, '#87827a', 0.08, 4624))
  return merge(parts)
}

/**
 * What is left of the keep's parapet, slot by slot along one long wall: the
 * merlon height, or 0 where the merlon is gone (a short wall carries two fixed
 * merlons of its own). Mahdist forces stormed and
 * burned Gondar in JANUARY 1888 — two years before the expedition sets out —
 * torching most of its churches; Fasil Ghebbi itself "fell into ruins" as the
 * city declined, and the unbroken parapets and conical tower caps a visitor
 * photographs today are mid-20th-century Italian and Haile Selassie
 * restoration plus a 1999-2002 UNESCO campaign. So the parapet stands gapped
 * and uneven, never as a complete row.
 */
export const GONDAR_PARAPET: readonly number[] = [0.18, 0, 0.11, 0.16, 0, 0.15]

/** Tower heights: neither carries a roof. Gondarine tower caps were largely
 *  gone by the period, and the sack left the shells open to the sky — one
 *  tower stands lower than the other, its upper courses collapsed. */
export const GONDAR_TOWER_HEIGHTS: readonly number[] = [1.35, 1.0]

/** Gondar (Fasil Ghebbi) as a ~1890 expedition found it, two years after the
 *  Mahdist sack: a burnt-out keep — walls standing around a dark, roofless
 *  interior, one long wall collapsed to half height — a gapped parapet, two
 *  roofless tower shells with broken rims, and rubble at the foot of the
 *  breach. Grey stone, sooted where the fire ran. */
export function buildCastles(): THREE.BufferGeometry {
  const rand = mulberry32(4700)
  const parts: THREE.BufferGeometry[] = []
  const stone = '#8d857b' // fire-darkened, not the restored parapet grey
  const sooted = '#6d645b'
  const W = 1.5
  const D = 1.0
  const T = 0.16
  const H = 1.1
  // The burnt-out interior: the roof is gone, so from above the keep reads as
  // an open, blackened shell rather than a solid block.
  const floor = new THREE.BoxGeometry(W - T * 2, 0.12, D - T * 2)
  floor.translate(0, 0.06, 0)
  parts.push(tint(floor, '#463f39', 0.07, 4701))
  // Four walls at uneven heights; the south wall is breached to half.
  const walls: Array<[number, number, number, number, number, string]> = [
    [0, -(D / 2 - T / 2), W, T, H, stone],
    [0, D / 2 - T / 2, W, T, H * 0.46, sooted], // the breach
    [-(W / 2 - T / 2), 0, T, D - T * 2, H * 0.86, sooted],
    [W / 2 - T / 2, 0, T, D - T * 2, H, stone],
  ]
  walls.forEach(([cx, cz, w, d, h, hex], i) => {
    const wall = new THREE.BoxGeometry(w, h, d)
    wall.translate(cx, h / 2, cz)
    parts.push(tint(wall, hex, 0.09, 4702 + i))
  })
  // Gapped parapet on the two walls still standing high enough to carry one.
  GONDAR_PARAPET.forEach((mh, i) => {
    if (mh <= 0) return
    const merlon = new THREE.BoxGeometry(0.18, mh, T)
    merlon.translate(-0.6 + i * 0.24, H + mh / 2, -(D / 2 - T / 2))
    parts.push(tint(merlon, stone, 0.08, 4710 + i))
  })
  for (const [dz, mh] of [[-0.24, 0.15], [0.2, 0.1]] as const) {
    const merlon = new THREE.BoxGeometry(T, mh, 0.2)
    merlon.translate(W / 2 - T / 2, H + mh / 2, dz)
    parts.push(tint(merlon, stone, 0.08, 4716 + (dz > 0 ? 1 : 0)))
  }
  // Two roofless tower shells, their rims broken.
  const towers: Array<[number, number]> = [
    [0.95, 0.55],
    [-0.95, -0.55],
  ]
  towers.forEach(([tx, tz], si) => {
    const h = GONDAR_TOWER_HEIGHTS[si]
    const tower = new THREE.CylinderGeometry(0.28, 0.32, h, 9)
    tower.translate(tx, h / 2, tz)
    parts.push(tint(tower, si ? sooted : '#968e84', 0.08, 4720 + si))
    // A dark disc on the top reads as the open, blackened shell of a burnt-off cap.
    const hollow = new THREE.CylinderGeometry(0.21, 0.21, 0.06, 9)
    hollow.translate(tx, h - 0.03, tz)
    parts.push(tint(hollow, '#443d38', 0.06, 4724 + si))
    // Broken rim: uneven wall stubs where the parapet stood.
    for (let i = 0; i < 5; i++) {
      if (rand() < 0.3) continue // a gap in the rim
      const a = (i / 5) * Math.PI * 2 + rand() * 0.5
      const sh = 0.05 + rand() * 0.12
      const stub = new THREE.BoxGeometry(0.11, sh, 0.07)
      stub.rotateY(-a)
      stub.translate(tx + Math.cos(a) * 0.235, h + sh / 2 - 0.02, tz + Math.sin(a) * 0.235)
      parts.push(tint(stub, sooted, 0.1, 4726 + si * 8 + i))
    }
  })
  // Rubble spilled from the breach and burnt beams thrown down beside it.
  for (let i = 0; i < 8; i++) {
    const s = 0.08 + rand() * 0.11
    const block = new THREE.BoxGeometry(s * (1 + rand()), s * 0.4, s * (0.6 + rand() * 0.5))
    block.rotateY(rand() * Math.PI)
    block.rotateZ((rand() - 0.5) * 0.5) // fallen, not stacked
    block.translate(-0.45 + rand() * 0.95, s * 0.2, D / 2 + 0.1 + rand() * 0.3)
    parts.push(tint(block, i % 3 === 0 ? '#4f463f' : '#877d72', 0.12, 4750 + i))
  }
  return merge(parts)
}

/** Bandiagara: an angled cliff slab with small box dwellings on ledges at
 *  two heights — ochre mud tone. */
export function buildCliffDwellings(): THREE.BufferGeometry {
  const rand = mulberry32(4800)
  const parts: THREE.BufferGeometry[] = []
  // The escarpment: a tall slab leaning slightly back.
  const cliff = new THREE.BoxGeometry(3.4, 2.2, 0.6)
  cliff.rotateX(-0.16)
  cliff.translate(0, 1.1, -0.5)
  parts.push(tint(cliff, '#a9805a', 0.08, 4800))
  // Dwellings on two ledge heights, small boxes with flat roofs.
  const ledges: Array<[number, number]> = [
    [-1.2, 0.55],
    [-0.4, 0.55],
    [0.45, 0.55],
    [1.15, 0.55],
    [-0.75, 1.25],
    [0.15, 1.25],
    [0.95, 1.25],
  ]
  ledges.forEach(([x, y], i) => {
    const w = 0.3 + rand() * 0.14
    const h = 0.26 + rand() * 0.1
    const hut = new THREE.BoxGeometry(w, h, 0.3)
    hut.translate(x, y + h / 2, -0.05 + (y > 1 ? -0.14 : 0))
    parts.push(tint(hut, '#c49a6b', 0.09, 4810 + i))
  })
  parts.push(buildTalusVillage())
  return merge(parts)
}

/** Flat-roofed banco houses on the talus, [x, z, width, depth, height]. */
const TALUS_HOUSES: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [1.42, 0.32, 0.34, 0.28, 0.24],
  [1.98, 0.5, 0.3, 0.3, 0.27],
  [1.5, 1.08, 0.32, 0.26, 0.23],
  [2.08, 1.12, 0.28, 0.3, 0.25],
  [-1.4, 0.38, 0.32, 0.28, 0.25],
  [-2.0, 0.62, 0.3, 0.28, 0.23],
]
/** Thatch-capped round granaries between the houses, [x, z]. */
const TALUS_GRANARIES: ReadonlyArray<readonly [number, number]> = [
  [1.74, 0.78],
  [1.28, 0.74],
  [2.24, 0.82],
  [-1.72, 0.95],
]
/** The village's open shelter (toguna) and the hearth whose smoke shows it lived in. */
const TALUS_TOGUNA: readonly [number, number] = [-1.5, 1.2]
const TALUS_HEARTH: readonly [number, number] = [1.76, 0.28]

/** Bandiagara: the occupied Dogon village on the talus at the cliff foot
 *  (UNESCO WHL 516) — beside the talus socket on both flanks, never on it.
 *  Darker banco walls, conical thatch caps and a hearth smoke set it apart
 *  from the pale flat boxes of the cliff granaries and burial niches. */
export function buildTalusVillage(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  TALUS_HOUSES.forEach(([x, z, w, d, h], i) => {
    const house = new THREE.BoxGeometry(w, h, d)
    house.translate(x, h / 2, z)
    parts.push(tint(house, '#8a5a3c', 0.1, 4830 + i))
    // Roof lip: a thin darker slab overhanging the walls.
    const roof = new THREE.BoxGeometry(w + 0.04, 0.03, d + 0.04)
    roof.translate(x, h + 0.015, z)
    parts.push(tint(roof, '#5e3f2b', 0.08, 4840 + i))
  })
  TALUS_GRANARIES.forEach(([x, z], i) => {
    const body = new THREE.CylinderGeometry(0.085, 0.095, 0.24, 8)
    body.translate(x, 0.12, z)
    parts.push(tint(body, '#94623f', 0.1, 4850 + i))
    const cap = new THREE.ConeGeometry(0.13, 0.17, 8)
    cap.translate(x, 0.24 + 0.085, z)
    parts.push(tint(cap, '#8c8160', 0.1, 4856 + i))
  })
  // Toguna: six squat posts under a thick, low thatch roof.
  const [tx, tz] = TALUS_TOGUNA
  for (let i = 0; i < 6; i++) {
    const post = new THREE.BoxGeometry(0.05, 0.14, 0.05)
    post.translate(tx - 0.16 + (i % 3) * 0.16, 0.07, tz - 0.08 + Math.floor(i / 3) * 0.16)
    parts.push(tint(post, '#6b4a33', 0.08, 4862 + i))
  }
  const thatch = new THREE.BoxGeometry(0.46, 0.09, 0.3)
  thatch.translate(tx, 0.185, tz)
  parts.push(tint(thatch, '#7f765a', 0.1, 4868))
  // Hearth: a dark fire ring and an opaque pale smoke wisp (tone, not alpha).
  const [hx, hz] = TALUS_HEARTH
  const ring = new THREE.CylinderGeometry(0.07, 0.07, 0.03, 8)
  ring.translate(hx, 0.015, hz)
  parts.push(tint(ring, '#2f2620', 0.06, 4870))
  const smoke = new THREE.ConeGeometry(0.07, 0.4, 6)
  smoke.rotateX(Math.PI) // opening upward
  smoke.translate(hx + 0.03, 0.26, hz)
  parts.push(tint(smoke, '#bdb8b1', 0.05, 4871))
  return merge(parts)
}

/** Ngorongoro: a low broad circular rim of tilted rock segments (open bowl
 *  silhouette) — dry-grass/rock tone. */
export function buildCrater(): THREE.BufferGeometry {
  const rand = mulberry32(4900)
  const parts: THREE.BufferGeometry[] = []
  const R = 1.9
  const seg = 14
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2
    const h = 0.5 + rand() * 0.3
    const block = new THREE.BoxGeometry(0.9, h, 0.42)
    block.rotateX(-0.28) // tilted outward: an open bowl silhouette
    block.rotateY(-a)
    block.translate(Math.cos(a) * R, h / 2, Math.sin(a) * R)
    parts.push(tint(block, i % 2 ? '#a89a6c' : '#958861', 0.09, 4900 + i))
  }
  return merge(parts)
}

/** Ol Doinyo Lengai: a steep dark basalt cone with a flattened top plus a
 *  subtle, opaque pale smoke hint (no particle system). */
export function buildVolcano(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const cone = new THREE.CylinderGeometry(0.28, 1.5, 2.4, 12)
  cone.translate(0, 1.2, 0)
  parts.push(tint(cone, '#4c4642', 0.08, 5000))
  const crater = new THREE.CylinderGeometry(0.34, 0.3, 0.14, 12)
  crater.translate(0, 2.45, 0)
  parts.push(tint(crater, '#3a3531', 0.06, 5001))
  // Smoke hint: two stacked soft grey cones above the summit. Rendered with
  // the shared vertex-color material (opaque), so the hint stays subtle by
  // tone rather than by alpha — no separate transparent material needed.
  const smoke1 = new THREE.ConeGeometry(0.3, 0.5, 8)
  smoke1.rotateX(Math.PI) // opening upward
  smoke1.translate(0.06, 2.85, 0)
  parts.push(tint(smoke1, '#b9b6b2', 0.05, 5002))
  const smoke2 = new THREE.ConeGeometry(0.42, 0.55, 8)
  smoke2.rotateX(Math.PI)
  smoke2.translate(0.16, 3.3, 0.06)
  parts.push(tint(smoke2, '#c7c4c0', 0.05, 5003))
  return merge(parts)
}

/** Okavango: the papyrus tufts between the braided channels; the water
 *  ribbons themselves are buildDeltaWater. */
export function buildDelta(): THREE.BufferGeometry {
  // Papyrus tufts between the channels. The WATER fan is a separate build
  // (buildDeltaWater) so the Okavango inversion can scale it with the flood —
  // object-level, whole-mesh, which is safe where vertex-mask displacement is
  // not (the bare-branches shards, point 144).
  const parts: THREE.BufferGeometry[] = []
  const tufts: Array<[number, number]> = [
    [-0.8, 0.3],
    [0.7, 0.1],
    [0.1, -0.5],
    [-1.3, 1.0],
    [1.4, 0.9],
  ]
  tufts.forEach(([x, z], i) => {
    const t = buildPapyrus()
    t.scale(0.55, 0.5 + (i % 3) * 0.12, 0.55)
    t.translate(x, 0, z)
    parts.push(t)
  })
  return merge(parts)
}

/**
 * The delta's braided water fan, separate so it can swell and shrink with the
 * flood (point 139): the Okavango peaks in the LOCAL dry season, June-August.
 */
export function buildDeltaWater(): THREE.BufferGeometry {
  const rand = mulberry32(5100)
  const parts: THREE.BufferGeometry[] = []
  // Braided ribbons fanning outward from an apex.
  for (let i = 0; i < 5; i++) {
    const a = -0.7 + i * 0.35
    const len = 2.2 + rand() * 0.8
    const ribbon = new THREE.BoxGeometry(0.28, 0.04, len)
    ribbon.rotateY(a)
    ribbon.translate(Math.sin(a) * (len / 2), 0.05, Math.cos(a) * (len / 2) - 1.2)
    parts.push(tint(ribbon, '#4a7d97', 0.06, 5100 + i))
  }
  return merge(parts)
}

/** Sudd (point 189): a broad, LOBED marsh reaching toward the river (+z is the
 *  riverward axis — the scene orients it at the White Nile), not the detached
 *  circular pond the first build read as. Overlapping irregular shallow sheets
 *  form the swamp water; dense papyrus belts crowd the lobe edges so the flat
 *  reads as reed marsh, distinct from the Okavango's braiding. */
export function buildWetland(): THREE.BufferGeometry {
  const rand = mulberry32(5200)
  const parts: THREE.BufferGeometry[] = []
  // Water lobes: jittered ellipses marching along the riverward axis, so the
  // marsh visually joins the channel instead of floating beside it.
  // Scaled to stay inside the shared travel-marker footprint (< 6 units, the
  // landmark family cap) while still the broadest site of the family.
  const F = 0.82
  const lobes: Array<[number, number, number, number]> = [
    // [x, z, radius, squash]
    [0, -1.6 * F, 1.7 * F, 0.8],
    [-1.1 * F, -0.2 * F, 1.5 * F, 0.7],
    [1.2 * F, -0.4 * F, 1.4 * F, 0.75],
    [-0.5 * F, 1.2 * F, 1.6 * F, 0.7],
    [0.9 * F, 1.8 * F, 1.5 * F, 0.65],
    [0.1 * F, 3.0 * F, 1.35 * F, 0.6], // the riverward tongue — its reeds hug the bank
  ]
  lobes.forEach(([x, z, r, squash], i) => {
    const sheet = new THREE.CylinderGeometry(r, r, 0.05, 14)
    sheet.scale(1, 1, squash)
    sheet.rotateY(rand() * Math.PI)
    sheet.translate(x, 0.025 + (i % 3) * 0.006, z)
    parts.push(tint(sheet, i % 2 ? '#54808f' : '#4f7f86', 0.05, 5200 + i))
  })
  // Dense papyrus belts at the lobe edges (the §19.9 reed rule): clumped, not
  // an even scatter — the clumps are what read as reed marsh from the air.
  for (let i = 0; i < 26; i++) {
    const lobe = lobes[i % lobes.length]
    const a = rand() * Math.PI * 2
    const edge = lobe[2] * (0.75 + rand() * 0.35)
    const t = buildPapyrus()
    const sc = 0.4 + rand() * 0.2
    t.scale(sc, sc, sc)
    t.translate(lobe[0] + Math.cos(a) * edge, 0.02, lobe[1] + Math.sin(a) * edge * lobe[3])
    parts.push(t)
  }
  return merge(parts)
}

/**
 * Table Mountain skyline massif for Cape Town's first-person backdrop
 * (design.md §4.4 Part C): a broad flat-topped plateau flanked by two lesser
 * peaks (Devil's Peak, Lion's Head), sized for the settlement panorama
 * (~230 units wide with its flanking peaks, the table alone ~185) rather than
 * the travel map. Placed and scaled by the
 * scene; origin at the ground, the plateau top around y≈26.
 */
export function buildTableMountain(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  // The main table: a wide truncated prism with a flat top.
  const table = new THREE.CylinderGeometry(52, 68, 26, 26, 1)
  table.scale(1.35, 1, 0.42)
  table.translate(0, 13, 0)
  parts.push(tint(table, '#7d7468', 0.07, 5300))
  // A slightly lighter plateau cap reads as the sunlit table top.
  const cap = new THREE.CylinderGeometry(52.5, 53, 1.6, 26, 1)
  cap.scale(1.35, 1, 0.42)
  cap.translate(0, 26.2, 0)
  parts.push(tint(cap, '#948a7a', 0.05, 5301))
  // Devil's Peak (east) and Lion's Head (west): steeper flanking cones.
  const devils = new THREE.ConeGeometry(26, 30, 16)
  devils.translate(96, 15, 6)
  parts.push(tint(devils, '#776e62', 0.08, 5302))
  const lions = new THREE.ConeGeometry(14, 22, 14)
  lions.translate(-92, 11, -4)
  parts.push(tint(lions, '#7d7468', 0.08, 5303))
  return merge(parts)
}
