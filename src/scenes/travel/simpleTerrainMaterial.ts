import { DoubleSide, MeshLambertNodeMaterial } from 'three/webgpu'
import { vertexColor } from 'three/tsl'
import { bloodGroundColor, groundStainMask } from '../../render/groundStains'
import { seasonFieldTintNode } from '../../render/seasonField'
import { seasonTintNode, wetGroundColor } from '../../render/seasonTint'
import { seasonalSnowNode } from '../../render/seasonalSnow'
import { burnEmberEmissive, burnScarColor, burnScarMask } from './burnScarNode'

export function createSimpleTravelTerrainMaterial(): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial({ side: DoubleSide })
  const tint = seasonTintNode(vertexColor().rgb, seasonFieldTintNode())
  material.colorNode = bloodGroundColor(
    burnScarColor(wetGroundColor(seasonalSnowNode(tint)), burnScarMask()),
    groundStainMask(),
  )
  Object.assign(material, { emissiveNode: burnEmberEmissive() })
  return material
}
