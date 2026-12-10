import * as THREE from 'three/webgpu'
import {
  attribute,
  float,
  mix,
  mx_fractal_noise_float,
  normalMap,
  normalWorldGeometry,
  positionWorld,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl'
import { registerDiagnosisVariant } from '../../render/diagnosisRender'
import { bloodGroundColor, bloodGroundRoughness, groundStainMask } from '../../render/groundStains'
import { horizonShadeNode, horizonSkyOcclusionNode } from '../../render/horizonMaps'
import { seasonFieldTintNode } from '../../render/seasonField'
import { seasonTintNode, wetGroundColor, wetGroundRoughness } from '../../render/seasonTint'
import { seasonalSnowNode } from '../../render/seasonalSnow'
import { effectiveSimpleTerrain, useUi } from '../../state/ui'
import type { DiagnosisLever } from '../../systems/presetDiagnosis'
import { burnEmberEmissive, burnScarColor, burnScarMask } from './burnScarNode'
import { createSimpleTravelTerrainMaterial } from './simpleTerrainMaterial'

let terrainMaterialCache: THREE.MeshStandardNodeMaterial | null = null
let simpleTerrainMaterial: THREE.MeshLambertNodeMaterial | null = null

/**
 * Terrain material (design.md §3): biome vertex tint over splatted tileable
 * PBR ground textures (scripts/generate-terrain-textures.mjs), with detail
 * normal maps and bi-planar rock on steep slopes.
 */
function createTerrainMaterial(): THREE.MeshStandardNodeMaterial {
  // Shared by chunk renders and travel remounts. The meshes opt out of disposal.
  if (terrainMaterialCache) return terrainMaterialCache
  const base = import.meta.env.BASE_URL
  const loader = new THREE.TextureLoader()
  const load = (name: string, srgb: boolean) => {
    const t = loader.load(`${base}geodata/tex/${name}.png`)
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const albedos = [load('sand_a', true), load('grass_a', true), load('rock_a', true), load('forest_a', true)]
  const normalsTex = [load('sand_n', false), load('grass_n', false), load('rock_n', false), load('forest_n', false)]

  const build = (levers: ReadonlySet<DiagnosisLever>): THREE.MeshStandardNodeMaterial => {
    const mat = new THREE.MeshStandardNodeMaterial()
    mat.metalness = 0
    mat.side = THREE.DoubleSide // skirts + steep slopes
    mat.vertexColors = false

    // Cast: the TSL typings do not carry the attribute's vec4 type through.
    const w = attribute('splat', 'vec4') as unknown as ReturnType<typeof vec4>

    const uvTop = positionWorld.xz.mul(0.5)

    const twoLayers = levers.has('terrain-splat-two')
    const noSeason = levers.has('terrain-season-off')
    const firstWeight = twoLayers ? w.x.add(w.z) : w.x
    const secondWeight = twoLayers ? w.y.add(w.w) : w.y
    let albedo = texture(albedos[0], uvTop).rgb.mul(firstWeight)
    albedo = albedo.add(texture(albedos[1], uvTop).rgb.mul(secondWeight))
    if (!twoLayers) {
      albedo = albedo.add(texture(albedos[2], uvTop).rgb.mul(w.z))
      albedo = albedo.add(texture(albedos[3], uvTop).rgb.mul(w.w))
    }

    // Steep slopes turn rocky; bi-planar side projection avoids stretching.
    const ny = normalWorldGeometry.y
    const slopeW = smoothstep(float(0.86), float(0.62), ny)
    const nx = normalWorldGeometry.x.abs()
    const nz = normalWorldGeometry.z.abs()
    const sideBlend = nx.div(nx.add(nz).add(1e-4))
    const rockZY = texture(albedos[2], positionWorld.zy.mul(0.5)).rgb
    const rockXY = texture(albedos[2], positionWorld.xy.mul(0.5)).rgb
    if (!levers.has('terrain-biplanar-off')) albedo = mix(albedo, mix(rockXY, rockZY, sideBlend), slopeW)

    // Vertex tint carries biome/region hue; boost recenters the mid-gray
    // detail albedo around 1.0.
    // Ground tint by the GROUND's own position (point 151): the chunk vertices
    // carry seasonUV into the shared field — never the player's tint.
    const tint = noSeason ? vertexColor().rgb : seasonTintNode(vertexColor().rgb, seasonFieldTintNode())
    const groundColor = tint.mul(albedo.mul(2.6))
    mat.colorNode = noSeason ? groundColor : seasonalSnowNode(groundColor)

    // Blended detail normal map (top projection).
    if (!levers.has('terrain-detail-normals-off')) {
      let nrm = texture(normalsTex[0], uvTop).rgb.mul(firstWeight)
      nrm = nrm.add(texture(normalsTex[1], uvTop).rgb.mul(secondWeight))
      if (!twoLayers) {
        nrm = nrm.add(texture(normalsTex[2], uvTop).rgb.mul(w.z.add(slopeW)))
        nrm = nrm.add(texture(normalsTex[3], uvTop).rgb.mul(w.w))
      }
      mat.normalNode = normalMap(vec4(nrm, 1), vec2(0.55, 0.55))
    }

    // Blood soaks the GROUND (design.md §19.5, point 267): the kill/trample
    // stains are a shading term of the terrain itself, so the red patch follows
    // the relief exactly instead of floating over it as a disc the rising ground
    // pokes through. One mask node, shared by the colour and the roughness below.
    const stainMask = groundStainMask()

    // Per-material roughness, pulled toward a wet sheen as the rain soaks the
    // ground (design.md §19.13, point 225 — shared GROUND_WET_U uniform), and
    // down again where fresh blood glistens.
    const roughness = twoLayers
      ? firstWeight.mul(0.95).add(secondWeight.mul(0.92)) : w.dot(vec4(0.95, 0.92, 0.85, 0.9))
    mat.roughnessNode = bloodGroundRoughness(noSeason ? roughness : wetGroundRoughness(roughness), stainMask)

    // Large-scale brightness variation keeps distant terrain from tiling.
    const macro = mx_fractal_noise_float(vec3(positionWorld.xz.mul(0.05), 1.0), 3).mul(0.5).add(0.5)
    // Rain darkens the terrain toward damp (point 225), applied last over the tint,
    // splat albedo and macro variation so the whole ground reads wet together —
    // and the blood over all of it, so a stain neither bleaches with the season
    // nor washes out in the rain.
    // The grass fire's burn scar soots the ground under the blood (design.md
    // §19.8/§19.13): like the blood it is a term of the terrain itself, so it
    // follows the relief; the ember band at the burning line glows emissive.
    const scarMask = burnScarMask()
    // The land's own shadow and the sky its hollows cannot see (design.md §2.7,
    // render/horizonMaps.ts): both exactly 1 until the baked maps are loaded,
    // and never loaded at the low level.
    const varied = mat.colorNode.mul(macro.mul(0.3).add(0.85))
    mat.colorNode = bloodGroundColor(
      burnScarColor(noSeason ? varied : wetGroundColor(varied), scarMask),
      stainMask,
    ).mul(horizonShadeNode())
    mat.aoNode = horizonSkyOcclusionNode()
    mat.emissiveNode = burnEmberEmissive()
    return mat
  }
  const mat = build(new Set())
  registerDiagnosisVariant(mat, (levers) => {
    const changes = ['terrain-biplanar-off', 'terrain-detail-normals-off', 'terrain-splat-two', 'terrain-season-off'] as const
    return changes.some((lever) => levers.has(lever)) ? build(levers) : null
  })
  terrainMaterialCache = mat
  return mat
}

export function useTravelTerrainMaterial() {
  const simple = useUi(effectiveSimpleTerrain)
  return simple
    ? (simpleTerrainMaterial ??= createSimpleTravelTerrainMaterial())
    : createTerrainMaterial()
}
