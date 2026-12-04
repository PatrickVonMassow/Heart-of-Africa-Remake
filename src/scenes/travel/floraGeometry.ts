// Travel-only geometry variants. Settlement dressing uses the authored builders
// at their default resolution. The canopy split keeps its own instance matrix.
import type { BufferGeometry } from 'three'
import type { FloraSpecies } from './floraSpecies'
import {
  buildAcacia,
  buildBaobab,
  buildBush,
  buildDeadTree,
  buildJungleTree,
  buildKopje,
  buildPalm,
  buildPapyrus,
  buildRock,
  buildTermiteMound,
  splitFoliage,
} from '../../render/flora'

export const CROWN_SPECIES: ReadonlySet<FloraSpecies> = new Set(['acacia', 'jungle', 'palm', 'baobab'])

export interface VegetationGeometry {
  base: Record<FloraSpecies, BufferGeometry>
  crown: Partial<Record<FloraSpecies, BufferGeometry>>
}

export function buildVegetationGeometry(scale: number): VegetationGeometry {
  const base: Record<FloraSpecies, BufferGeometry> = {
    acacia: buildAcacia(scale),
    jungle: buildJungleTree(scale),
    palm: buildPalm(false, scale),
    bush: buildBush(scale),
    rock: buildRock(scale),
    baobab: buildBaobab(scale),
    termite: buildTermiteMound(scale),
    deadtree: buildDeadTree(scale),
    papyrus: buildPapyrus(scale),
    kopje: buildKopje(scale),
  }
  const crown: VegetationGeometry['crown'] = {}
  for (const sp of CROWN_SPECIES) {
    const merged = base[sp]
    const parts = splitFoliage(merged)
    merged.dispose()
    base[sp] = parts.base
    crown[sp] = parts.crown
  }
  return { base, crown }
}
