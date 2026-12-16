// Shared TSL node materials for the settlement surfaces. The micro-structure
// (colour grain and normal relief) comes from BAKED tileable textures
// (scripts/generate-surface-textures.mjs, design.md §2.6): loaded with
// mipmaps + anisotropy, the GPU mip chain band-limits the detail
// automatically — near surfaces stay sharp at millimetre grain, far surfaces
// calm down without the hand-tuned distance fades the procedural fields
// needed (the fades remain only for the few still-procedural materials).
// World-space triplanar mapping keeps every mesh seamless without UV work,
// and blending two texture scales by a low-frequency mask hides the tiling
// repetition.

import * as THREE from 'three/webgpu'
import { FIGURE_MICRO } from '../config/balance'
import { SWEPT_PATCH_MEAN, edgeBandUniforms, sweptNode } from './edgeBand'
import { seasonTintNode, wetFabricColor, wetFabricRoughness, wetGroundColor, wetGroundRoughness } from './seasonTint'
import { shelteredWetNode } from './shelterWetness'
import {
  cameraViewMatrix,
  color,
  dFdx,
  dFdy,
  faceDirection,
  float,
  Fn,
  If,
  mix,
  mx_fractal_noise_float,
  mx_worley_noise_float,
  normalGeometry,
  normalView,
  normalWorld,
  positionGeometry,
  positionView,
  positionWorld,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'

/**
 * Screen-space bump normal for a PROCEDURAL height node (Mikkelsen, the same
 * math as three's BumpMapNode). three's bumpMap() cannot be used here: it
 * derives dH from re-sampling a TEXTURE at offset UVs, and a world-position
 * noise node ignores that UV context — three identical samples, zero
 * gradient, no visible bump. Direct dFdx/dFdy on the height node works for
 * any procedural field.
 */
// The published dFdx/mul typings are narrower than the runtime (they accept
// any float-ish node); the casts below bridge that gap only.
export function proceduralBump(height: unknown, strength: unknown) {
  const dHdx = dFdx(height as never).mul(strength as never)
  const dHdy = dFdy(height as never).mul(strength as never)
  const sigX = positionView.dFdx().normalize()
  const sigY = positionView.dFdy().normalize()
  const r1 = sigY.cross(normalView)
  const r2 = normalView.cross(sigX)
  const det = sigX.dot(r1).mul(faceDirection)
  const grad = det.sign().mul(dHdx.mul(r1).add(dHdy.mul(r2)))
  return det.abs().mul(normalView).sub(grad).normalize()
}

/**
 * Fades procedural detail out with view distance. High-frequency world-space
 * noise turns sub-pixel in the distance, where the TRAA camera jitter samples
 * a different value every frame and the temporal resolve cannot converge —
 * the ground visibly trembles. Detail amplitudes are multiplied by this fade
 * so far surfaces keep only their broad colour field and a flat normal. (The baked
 * settlement textures need none of this: their mip chain band-limits.)
 */
export function detailFade(near: number, far: number) {
  return smoothstep(float(far), float(near), positionView.z.negate())
}

// --- Baked surface textures ------------------------------------------------------

/** Baked settlement-surface kinds (scripts/generate-surface-textures.mjs). */
export type SurfaceKind = 'plaster' | 'mud' | 'thatch' | 'wood' | 'ground'

/** World-space tile size in metres per surface kind (512 px per tile). */
const SURFACE_TILE: Record<SurfaceKind, number> = {
  plaster: 1.4,
  mud: 1.6,
  thatch: 1.1,
  wood: 0.9,
  ground: 2.4,
}

const surfaceTexCache = new Map<string, THREE.Texture>()

/**
 * Loads a baked surface map with repeat wrapping, mipmaps and anisotropy —
 * the mip/anisotropy setup is what makes the relief distance-stable. The
 * albedo is a mid-gray structure map multiplied onto the region tint, so it
 * stays linear (NoColorSpace) like the normal map. Under Vitest (jsdom, no
 * image decode) a bare Texture with the same sampler state stands in.
 */
export function loadSurfaceTexture(name: string): THREE.Texture {
  const cached = surfaceTexCache.get(name)
  if (cached) return cached
  const t =
    import.meta.env.MODE === 'test'
      ? new THREE.Texture()
      : new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/${name}.png`)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 8
  surfaceTexCache.set(name, t)
  return t
}

/** Triplanar blend weights from the world normal (sharpened, sum = 1). */
function triplanarWeights() {
  const bw = normalWorld.abs().pow(3)
  return bw.div(bw.x.add(bw.y).add(bw.z))
}

// Projections use pos.zy / pos.xz / pos.xy (Ben Golus's convention): both
// side projections keep texture v along world Y, so anisotropic maps
// (thatch strands, wood grain) run vertically on every wall face.

// The freq/strength/uv parameters are TSL float/vec nodes; the published
// node typings are narrower than the runtime (same gap proceduralBump
// bridges), so they pass as `unknown` with local casts.

/** Triplanar albedo sample in world space. */
function triplanarColor(tex: THREE.Texture, freq: unknown) {
  const p = positionWorld.mul(freq as never)
  const w = triplanarWeights()
  return texture(tex, p.zy)
    .mul(w.x)
    .add(texture(tex, p.xz).mul(w.y))
    .add(texture(tex, p.xy).mul(w.z))
}

/**
 * Triplanar tangent-space normal map applied to the world normal ("whiteout"
 * blend). `strength` scales the tangent-space xy deflection (0 = flat, e.g.
 * worn paths). Returns a world-space normal.
 */
function triplanarNormal(tex: THREE.Texture, freq: unknown, strength: unknown) {
  const p = positionWorld.mul(freq as never)
  const w = triplanarWeights()
  const unpack = (uv: unknown) => {
    const t = texture(tex, uv as never).xyz.mul(2).sub(1)
    return vec3(t.x.mul(strength as never) as never, t.y.mul(strength as never) as never, t.z as never)
  }
  const tnx = unpack(p.zy)
  const tny = unpack(p.xz)
  const tnz = unpack(p.xy)
  const wn = normalWorld
  const nx = vec3(tnx.x.add(wn.z) as never, tnx.y.add(wn.y) as never, tnx.z.abs().mul(wn.x) as never)
  const ny = vec3(tny.x.add(wn.x) as never, tny.y.add(wn.z) as never, tny.z.abs().mul(wn.y) as never)
  const nz = vec3(tnz.x.add(wn.x) as never, tnz.y.add(wn.y) as never, tnz.z.abs().mul(wn.z) as never)
  return nx.zyx.mul(w.x).add(ny.xzy.mul(w.y)).add(nz.xyz.mul(w.z)).normalize()
}

/** Low-frequency 0..1 mask that switches between the two texture scales. */
function tileBreakMask() {
  return smoothstep(
    float(0.3),
    float(0.7),
    mx_fractal_noise_float(positionWorld.mul(0.17), 2).mul(0.5).add(0.5),
  )
}

/** Structure factor (~1.0 mean): baked albedo at two scales, mask-blended. */
function surfaceStructure(kind: SurfaceKind) {
  const aTex = loadSurfaceTexture(`${kind}_a`)
  const f1 = float(1 / SURFACE_TILE[kind])
  const f2 = f1.mul(0.353)
  return mix(triplanarColor(aTex, f1), triplanarColor(aTex, f2), tileBreakMask()).rgb.mul(2.0)
}

/** Baked normal at two scales, mask-blended in world space, view-space out. */
function surfaceNormal(kind: SurfaceKind, strength: unknown) {
  const nTex = loadSurfaceTexture(`${kind}_n`)
  const f1 = float(1 / SURFACE_TILE[kind])
  const f2 = f1.mul(0.353)
  const blended = mix(
    triplanarNormal(nTex, f1, strength),
    triplanarNormal(nTex, f2, strength),
    tileBreakMask(),
  ).normalize()
  // The blend runs in WORLD space, so view space is one camera rotation away.
  // (transformNormalToView is wrong here: it expects an OBJECT-space normal
  // and would apply each mesh's model rotation a second time — rotated
  // buildings and the tilted ground disc rendered with broken lighting.)
  return cameraViewMatrix.mul(vec4(blended, 0)).xyz.normalize()
}

// --- Figure micro-structure (villagers and the traveller) ---------------------
// The same baked-map technique on the skinned figures, with one difference
// that decides everything: the projection runs in the body's BIND-POSE space
// (positionGeometry / normalGeometry, the attributes before skinning), never in
// world space — world-space triplanar on a deforming body makes the weave swim
// across a walking leg. The tangent frame of each projection plane is rebuilt
// per pixel from the screen derivatives of the DEFORMED view position against
// the bind-space plane coordinates (Schüler's cotangent frame, as three does
// for a normal map without tangents), so the relief turns with the posed limb.

/** Per-vertex micro-structure kind of a figure part (w of figureBody.ts
 *  SECOND_COLOUR_ATTRIBUTE). */
export const FIGURE_FIBRE = { none: 0, skin: 1, cloth: 2, leather: 3 } as const
export type FigureFibreKind = Exclude<keyof typeof FIGURE_FIBRE, 'none'>
const FIGURE_FIBRE_KINDS: readonly FigureFibreKind[] = ['skin', 'cloth', 'leather']

type FloatNode = THREE.Node<'float'>
type Vec2Node = THREE.Node<'vec2'>
type Vec3Node = THREE.Node<'vec3'>

// COST: a fragment pays for ONE kind only. The kinds sit in mutually
// exclusive branches on the fibre code, so a fragment samples its own kind's
// three planes × two scales (6 per map) and fibre `none` samples nothing —
// against 3 kinds × 6 = 18 per map when every kind was sampled and weighted.
// Implicit-derivative sampling is undefined in a non-uniform branch (WGSL
// rejects it), so every sample takes EXPLICIT gradients of the continuous
// plane coordinate, taken before the branch: mips and anisotropy select as
// before, with the same per-kind textures and sampler state.

/** True for the fragments of fibre `code` (codes are integers; the 0.5
 *  window absorbs interpolation error of the flat per-part attribute). */
const isFibre = (fibre: FloatNode, code: number) => fibre.sub(code).abs().lessThan(0.5)

/** Evaluates `node` HERE, in the current (uniform) flow: a bare toVar() is
 *  emitted at its first use, which would be inside the branch. */
function hoist<T extends Vec2Node | Vec3Node>(node: T, zero: T): T {
  const v = zero.toVar()
  v.assign(node)
  return v as unknown as T
}

interface BindPlane {
  uv: Vec2Node
  w: FloatNode
  /** Screen derivatives of `uv`, taken in uniform control flow. */
  dx: Vec2Node
  dy: Vec2Node
}

/** The three bind-space projection planes, weighted by the bind-space normal,
 *  with their screen gradients. Must run inside an Fn, before any branch. */
function bindPlanes(): BindPlane[] {
  const p = positionGeometry
  const bw = normalGeometry.abs().pow(3)
  const w = bw.div(bw.x.add(bw.y).add(bw.z)).toVar()
  return ([
    [p.zy, w.x],
    [p.xz, w.y],
    [p.xy, w.z],
  ] as Array<[Vec2Node, FloatNode]>).map(([uv, pw]) => ({
    uv,
    w: pw,
    dx: hoist(uv.dFdx(), vec2(0, 0)),
    dy: hoist(uv.dFdy(), vec2(0, 0)),
  }))
}

/** Low-frequency 0..1 switch between the two texture scales, in bind space
 *  (so it, too, rides the body). */
function bindTileBreakMask() {
  return smoothstep(
    float(0.3),
    float(0.7),
    mx_fractal_noise_float(positionGeometry.mul(FIGURE_MICRO.breakFreq), 2).mul(0.5).add(0.5),
  )
}

/** One map of a kind at both scales, mask-blended, on one plane — sampled with
 *  the plane's explicit gradients (scaled with the coordinate). */
function twoScaleSample(tex: THREE.Texture, plane: BindPlane, kind: FigureFibreKind, mask: FloatNode) {
  const f1 = 1 / FIGURE_MICRO.tile[kind]
  const f2 = f1 * FIGURE_MICRO.secondScale
  const at = (f: number) => texture(tex, plane.uv.mul(f)).grad(plane.dx.mul(f), plane.dy.mul(f))
  return mix(at(f1), at(f2), mask)
}

/** Runs `body` for the one kind of this fragment (if / else-if chain on the
 *  fibre code; fibre `none` runs none of them). */
function perKind(fibre: FloatNode, body: (kind: FigureFibreKind) => void) {
  let chain: ReturnType<typeof If> | null = null
  for (const kind of FIGURE_FIBRE_KINDS) {
    const cond = isFibre(fibre, FIGURE_FIBRE[kind])
    chain = chain === null ? If(cond, () => body(kind)) : chain.ElseIf(cond, () => body(kind))
  }
}

/**
 * Albedo structure factor (mean ≈ 1) for a figure fragment of fibre `fibre`:
 * the kind's mid-gray baked albedo, doubled, faded toward 1 by the kind's
 * calibratable amount — multiplied onto the per-figure tint by the caller, so
 * every figure keeps its own colours. Fibre `none` (hair, beads, metal) stays 1.
 */
export function figureMicroColor(fibre: FloatNode): FloatNode {
  return Fn(() => {
    const planes = bindPlanes()
    const factor = float(1).toVar()
    perKind(fibre, (kind) => {
      const tex = loadSurfaceTexture(`${kind}_a`)
      const mask = bindTileBreakMask()
      let s: FloatNode = float(0)
      for (const plane of planes) s = s.add(twoScaleSample(tex, plane, kind, mask).r.mul(plane.w))
      factor.assign(s.mul(2).sub(1).mul(FIGURE_MICRO.albedo[kind]).add(1))
    })
    return factor
  })() as unknown as FloatNode
}

/** View-space tangent and bitangent of a bind-space plane coordinate at this
 *  pixel (cotangent frame from screen derivatives; three's TangentUtils).
 *  On a back face normalView is negated, which negates t and b with it: the
 *  whole perturbed normal mirrors, as the far side of a relief should. */
function planeFrame(plane: BindPlane) {
  const q0 = positionView.dFdx()
  const q1 = positionView.dFdy()
  const st0 = plane.dx
  const st1 = plane.dy
  const q1perp = q1.cross(normalView)
  const q0perp = normalView.cross(q0)
  const t = q1perp.mul(st0.x).add(q0perp.mul(st1.x))
  const b = q1perp.mul(st0.y).add(q0perp.mul(st1.y))
  const det = t.dot(t).max(b.dot(b))
  const scale = det.equal(0).select(float(0), det.inverseSqrt())
  return { t: hoist(t.mul(scale), vec3(0, 0, 0)), b: hoist(b.mul(scale), vec3(0, 0, 0)) }
}

/**
 * View-space normal with the figure's baked micro-relief: per plane, the
 * tangent-space normal of the fragment's kind (two scales, kind bump) applied
 * in that plane's per-pixel frame, then the planes blended by the bind-space
 * weights. Fibre `none` keeps the interpolated normal.
 */
export function figureMicroNormal(fibre: FloatNode): Vec3Node {
  return Fn(() => {
    const planes = bindPlanes()
    // The frames use screen derivatives too: built before the branch.
    const frames = planes.map(planeFrame)
    const out = vec3(normalView).toVar()
    perKind(fibre, (kind) => {
      const tex = loadSurfaceTexture(`${kind}_n`)
      const bump = FIGURE_MICRO.bump[kind]
      const mask = bindTileBreakMask()
      let acc: Vec3Node = vec3(0, 0, 0)
      planes.forEach((plane, i) => {
        const n = twoScaleSample(tex, plane, kind, mask).xyz.mul(2).sub(1)
        const { t, b } = frames[i]
        acc = acc.add(t.mul(n.x.mul(bump)).add(b.mul(n.y.mul(bump))).add(normalView.mul(n.z)).normalize().mul(plane.w))
      })
      out.assign(acc.normalize())
    })
    return out
  })() as unknown as Vec3Node
}

export interface SurfaceMaterialOptions {
  base: string
  alt: string
  roughness?: number
  /** Scales the normal map's tangent deflection (1 = as baked). */
  bump?: number
  /** Weathering: darkened base course and faint vertical run-off streaks. */
  weathered?: boolean
  /** Draw both faces. A roof seen from BELOW must be a real surface, not a
   *  back face one can see through (work-order 349): a thatch dome is an open
   *  hemisphere and a cone's flank has no inner shell, so a camera under the
   *  eaves would look straight through a front-side-only material. */
  twoSided?: boolean
}

/**
 * Settlement wall/roof material from the baked maps: the region tint (base→
 * alt by low-frequency world noise) multiplied with the baked structure
 * albedo, and the baked normal map as micro-relief. Low-frequency parts
 * (tint mix, weathering) stay procedural — they cannot tremble under TRAA.
 */
export function createSurfaceMaterial(
  kind: Exclude<SurfaceKind, 'ground'>,
  opts: SurfaceMaterialOptions,
): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial()
  m.roughness = opts.roughness ?? 0.95
  m.metalness = 0
  if (opts.twoSided) m.side = THREE.DoubleSide
  const tone = mx_fractal_noise_float(positionWorld.mul(0.5), 3).mul(0.5).add(0.5)
  let col = mix(color(opts.base), color(opts.alt), tone.clamp(0, 1)).mul(surfaceStructure(kind))
  if (opts.weathered) {
    // Base course: the lowest ~0.6 units darken toward the ground (splash
    // zone), and faint vertical streaks run down the walls (weather run-off).
    const base = smoothstep(float(0.7), float(0.05), positionWorld.y)
    const streaks = mx_fractal_noise_float(positionWorld.mul(vec3(2.2, 0.25, 2.2)), 3)
      .mul(0.5)
      .add(0.5)
    col = col.mul(base.mul(-0.18).add(1))
    col = col.mul(streaks.mul(0.12).add(0.94))
  }
  // Rain wets the built fabric with the ground's one wetness value (design.md
  // §19.13): a uniform read, so a storm never relinks the program (point 96).
  m.colorNode = wetFabricColor(col)
  m.roughnessNode = wetFabricRoughness(float(m.roughness))
  m.normalNode = surfaceNormal(kind, float(opts.bump ?? 1))
  return m
}

export interface NoisyMaterialOptions {
  base: string
  alt: string
  /** Noise frequency per world unit; a vec3 allows anisotropy (e.g. cloth). */
  scale: number | [number, number, number]
  roughness?: number
  octaves?: number
  /** Strength of the micro-relief bump derived from the same noise field. */
  bump?: number
  /** Weathering: darkened base course and faint vertical run-off streaks. */
  weathered?: boolean
}

/** Standard material whose color blends base→alt by world-space fBm noise,
 *  with the same field driving a micro-relief bump. Still fully procedural —
 *  for the materials without a baked map (e.g. cloth); the distance fade
 *  keeps its high-frequency grain from trembling under TRAA. */
export function createNoisyMaterial(opts: NoisyMaterialOptions): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial()
  m.roughness = opts.roughness ?? 0.95
  m.metalness = 0
  const s = typeof opts.scale === 'number' ? [opts.scale, opts.scale, opts.scale] : opts.scale
  const p = positionWorld.mul(vec3(...s))
  const n = mx_fractal_noise_float(p, opts.octaves ?? 4).mul(0.5).add(0.5)
  // A finer second octave breaks the soft look at close range (grain); it is
  // centred and distance-faded so far walls keep the mean brightness without
  // the sub-pixel noise (TRAA trembling).
  const fade = detailFade(14, 40)
  const fine = mx_fractal_noise_float(p.mul(4.0), 2).mul(0.5).add(0.5)
  let col = mix(color(opts.base), color(opts.alt), n.clamp(0, 1))
  col = col.mul(fine.sub(0.5).mul(0.24).mul(fade).add(1.0))
  if (opts.weathered) {
    // Base course: the lowest ~0.6 units darken toward the ground (splash
    // zone), and faint vertical streaks run down the walls (weather run-off).
    const base = smoothstep(float(0.7), float(0.05), positionWorld.y)
    const streaks = mx_fractal_noise_float(positionWorld.mul(vec3(2.2, 0.25, 2.2)), 3)
      .mul(0.5)
      .add(0.5)
    col = col.mul(base.mul(-0.18).add(1))
    col = col.mul(streaks.mul(0.12).add(0.94))
  }
  m.colorNode = wetFabricColor(col)
  m.roughnessNode = wetFabricRoughness(float(m.roughness))
  // Micro-relief from the same field, weighted toward the fine grain: the
  // bump strength works on screen-space derivatives, so the high-frequency
  // octave carries the visible structure at eye height.
  const height = n.mul(0.35).add(fine.mul(0.65))
  m.normalNode = proceduralBump(height, float(opts.bump ?? 1.2).mul(fade))
  return m
}

/**
 * How much of the dark blotch colour the ground's patch mottling ever mixes in.
 * Sand (the open Giza plateau) keeps far less of it, so it reads as even desert
 * sand rather than a pebbled field (point 273). Exported for the settlement
 * edge's contrast test (edgeBand.test.ts), which measures against the ground's
 * MEAN colour that this weight decides (work-order 581) — one number, not two
 * that can drift.
 */
export const GROUND_PATCH_WEIGHT = { earth: 0.5, sand: 0.14 } as const

export interface GroundPathOptions {
  /** Grayscale mask texture: white where a trodden path runs. */
  mask: THREE.Texture
  /** Path color mixed in where the mask is white. */
  color: string
  /** Half-extent of the place in world units the mask spans (±extent). */
  extent: number
}

/** The settlement ground's open-land terms, shared by the walkable disc and the
 *  backdrop's seam band (point 428) — the SAME node instances, so the two
 *  surfaces cannot resolve different albedo where they meet. */
export interface GroundSurface {
  /** Mottled region albedo before season tint (no path, no swept term). */
  mottle: ReturnType<typeof vec3>
  /** Baked earth structure factor (~1 mean). */
  structure: ReturnType<typeof vec3>
  /** Normal-relief strength of open (unswept, unpathed) ground. */
  openRelief: number
  simple?: boolean
}

const groundSurfaces = new Map<string, GroundSurface>()

/** The open-land ground terms for one palette, memoized per palette. */
export function groundSurface(base: string, alt: string, patch: string, sand = false, simple = false): GroundSurface {
  const key = `${base}|${alt}|${patch}|${sand}|${simple}`
  const cached = groundSurfaces.get(key)
  if (cached) return cached
  const p = positionWorld.xz
  const large = mx_fractal_noise_float(vec3(p.mul(0.08), 2.0), simple ? 1 : 4).mul(0.5).add(0.5)
  // Worley noise returns a cell DISTANCE that can exceed 1, so clamp it before
  // `oneMinus().pow(3)`: without the clamp a value > 1 makes the base negative,
  // and pow(negative, 3) is NaN on WGSL/WebGPU (pow = exp(y·log(x)), log of a
  // negative = NaN) — the NaN propagated to a flat-black ground patch that the
  // WebGL 2 path never showed (point 111).
  const cells = mx_worley_noise_float(vec3(p.mul(0.22), 9.0)).clamp(0, 1)
  const even = mix(color(base), color(alt), large.clamp(0, 1))
  const patchWeight = sand ? GROUND_PATCH_WEIGHT.sand : GROUND_PATCH_WEIGHT.earth
  const mottle = simple ? even : mix(even, color(patch), cells.oneMinus().pow(3).mul(patchWeight))
  const surface: GroundSurface = {
    mottle: mottle as unknown as ReturnType<typeof vec3>,
    structure: (simple ? vec3(1) : surfaceStructure('ground')) as unknown as ReturnType<typeof vec3>,
    openRelief: simple ? 0 : (sand ? 0.4 : 0.85) + 0.15,
    simple,
  }
  groundSurfaces.set(key, surface)
  return surface
}

/** Open-land ground albedo: season tint, structure and the unsheltered wetness. */
export function groundOpenColor(s: GroundSurface) {
  return wetGroundColor(seasonTintNode(s.mottle as never).mul(s.structure))
}

/** Open-land ground normal (view space). */
export function groundOpenNormal(s: GroundSurface) {
  return s.simple ? normalView : surfaceNormal('ground', float(s.openRelief))
}

/** Ground roughness under the unsheltered wetness. */
export function groundOpenRoughness() {
  return wetGroundRoughness(float(1))
}

/**
 * Ground material: region tint and large Worley patch mottling over the baked
 * earth structure (grain, pebbles — relief from the baked normal map, so it
 * stays distance-stable under the mip chain). Trodden paths from the optional
 * mask are SMOOTHER than the surrounding ground (worn flat) rather than a
 * painted stripe (design.md §2 lively settlements).
 */
export function createGroundMaterial(
  base: string,
  alt: string,
  patch: string,
  paths?: GroundPathOptions,
  opts?: { sand?: boolean; simple?: boolean },
): THREE.MeshStandardNodeMaterial {
  // Desert-sand ground (the walkable Giza plateau, point 273) reads as even,
  // warm, granular sand — NOT the blotchy pebbled earth the settlements use.
  // Over a large open disc that earth mottling read as wavy pale parchment
  // (user report), so for sand the dark Worley patch is muted
  // (GROUND_PATCH_WEIGHT.sand) and the baked relief is softened.
  const sand = opts?.sand ?? false
  const m = new THREE.MeshStandardNodeMaterial()
  m.roughness = 1
  m.metalness = 0
  const p = positionWorld.xz
  const simple = opts?.simple ?? false
  const surface = groundSurface(base, alt, patch, sand, simple)
  const even = mix(color(base), color(alt), mx_fractal_noise_float(vec3(p.mul(0.08), 2.0), 4).mul(0.5).add(0.5).clamp(0, 1))
  // The settlement edge (design.md §2.6, point 352/488): 1 on the swept ground
  // inside, 0 on the open land outside, ramping across a soft band at the
  // boundary the leave check reads. Three terms of THIS material carry it —
  // there is no second pass and no drawn ring.
  const swept = sweptNode()
  // Textural: the open ground keeps its blotchy dark patches, the swept inside
  // loses them (trodden and swept even). It is levelled to the mottling's MEAN,
  // not to the unblotched colour (work-order 581): sweeping evens a ground, it
  // does not bleach it, and mixing to the bright colour used to give the swept
  // side back most of the darkening the tone step had just applied.
  const patchWeight = sand ? GROUND_PATCH_WEIGHT.sand : GROUND_PATCH_WEIGHT.earth
  let col = surface.mottle as unknown as typeof even
  const levelled = mix(even, color(patch), float(patchWeight * SWEPT_PATCH_MEAN))
  if (!simple) col = mix(col, levelled, swept.mul(edgeBandUniforms.mottle))
  const pathMask = (() => {
    if (!paths) return float(0)
    // Mask canvas maps the square ±extent around the place origin.
    const uvNode = vec2(
      p.x.add(paths.extent).div(paths.extent * 2),
      p.y.add(paths.extent).div(paths.extent * 2),
    )
    const mask = texture(paths.mask, uvNode).r
    if (simple) return mask
    // Ragged path edges via noise so the lanes look trodden, not painted.
    return mask
      .mul(mx_fractal_noise_float(vec3(p.mul(0.8), 3.0), 3).mul(0.28).add(0.86))
      .clamp(0, 1)
  })()
  if (paths) col = mix(col, color(paths.color), pathMask.mul(float(0.95)))
  // Tonal edge term (point 352/488): the compacted, swept inside sits a little
  // darker than the open land. MULTIPLIED ONTO the season-tinted colour, not
  // mixed into the base — so the inside/outside contrast is the same ratio in
  // the dry-season straw as in the rains and the edge cannot bleach away
  // (design.md §19.13; `sweptGroundColor` is its CPU mirror).
  const sweptTone = float(1).sub(swept.mul(edgeBandUniforms.tone))
  // The dust beaten out of a daily-walked yard (work-order 581): the swept side
  // is drawn toward its OWN grey before it is darkened. It moves no brightness —
  // the grey is the colour's weighted luma — so the value step above stays the
  // whole value step, and a sand-coloured village gets a second, chromatic cue
  // where value alone had little to work with.
  // The settlement ground follows the season like the travel terrain does
  // (design.md §19.13, point 143): the tint bleaches any greenish earth toward
  // straw in the dry season and deepens it in the rains, and leaves bare sand
  // and trodden paths alone (its greenness mask). createGroundMaterial is
  // settlement-only, so this never double-tints the travel scene.
  const tinted = seasonTintNode(col)
  const dust = tinted.r.mul(0.35).add(tinted.g.mul(0.5)).add(tinted.b.mul(0.15))
  const dusted = mix(tinted, vec3(dust, dust, dust), swept.mul(edgeBandUniforms.desat))
  // Rain wets the settlement ground (design.md §19.13, point 225): darker and
  // glossier as the storm soaks it, driven by the shared GROUND_WET_U uniform —
  // SPATIALLY: ground under a roof or a crown stays less wet, and a drip band
  // just outside the eaves wetter (shelterWetness.ts). Dry weather is 0 · mask = 0.
  const wet = shelteredWetNode()
  m.colorNode = wetGroundColor(dusted.mul(sweptTone).mul(surface.structure), wet)
  // Baked micro-relief; trodden paths are worn flat (the tangent deflection
  // fades where the mask is strong). Sand keeps a softer grain (weaker relief,
  // same tile) so the open plateau reads as smooth desert sand rather than a
  // pebbled field. The
  // swept settlement ground is worn flatter the same way the paths are, so the
  // edge reads as a change in the SURFACE as well as in the tone.
  const sweptRelief = float(1).sub(swept.mul(edgeBandUniforms.relief))
  if (!simple) m.normalNode = surfaceNormal(
    'ground',
    pathMask.oneMinus().mul(surface.openRelief - 0.15).add(0.15).mul(sweptRelief),
  )
  m.userData.groundSurface = surface
  // Wet gloss: the base roughness (1) pulls down toward a sheen with the wet
  // factor, so the micro-relief normals catch a highlight. `m.roughness` stays
  // its scalar default — the node overrides it.
  m.roughnessNode = wetGroundRoughness(float(1), wet)
  return m
}
