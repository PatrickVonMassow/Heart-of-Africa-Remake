import type { Object3D } from 'three/webgpu'
import { START_YEAR } from '../config/balance'
import { riverAxisRows, springForRiver } from '../scenes/travel/waterSurface'
import { RIVERS_DATA } from '../world/data/rivers'
import { placeById } from '../world/geo'
import { sampleTerrain } from '../world/terrain'
import { BENCH_DAY, BENCH_SEED } from './benchmark'
import { routeDay, type DiagnosisRoute, type TriggerReading } from './diagnosisRoutes'
import { CURRENT_WEATHER, wetnessAt } from './season'

/** A route with its anchor and day fixed: the coordinates the runner jumps to. */
export interface ResolvedRoute extends DiagnosisRoute {
  routeDay?: number
}

function springAnchor(): { lat: number; lon: number } | null {
  for (const river of RIVERS_DATA) {
    const rows = riverAxisRows(river, BENCH_SEED)
    if (rows.length && springForRiver(river, rows)) return { lat: rows[0].lat, lon: rows[0].lon }
  }
  return null
}

const resolved = new Map<string, ResolvedRoute>()

/** Fix a route's anchor (place, spring) and its climate-chosen day. Deterministic, cached. */
export function resolveDiagnosisRoute(route: DiagnosisRoute): ResolvedRoute {
  const cached = resolved.get(route.name)
  if (cached) return cached
  let { lat, lon } = route
  if (route.placeId) ({ lat, lon } = placeById(route.placeId))
  if (route.anchor === 'spring') {
    // OPEN: no river rising in open land would leave the spring route on its zero anchor.
    const spring = springAnchor()
    if (spring) ({ lat, lon } = spring)
  }
  const elevation = sampleTerrain(lat, lon, BENCH_SEED).elevation
  const day = route.day ? routeDay(route.day, (d) => wetnessAt(d, lat, lon, START_YEAR, elevation), BENCH_DAY) : undefined
  const out: ResolvedRoute = { ...route, lat, lon, ...(day !== undefined ? { routeDay: day } : {}) }
  resolved.set(route.name, out)
  return out
}

function drawn(node: Object3D): boolean {
  for (let current: Object3D | null = node; current; current = current.parent) if (!current.visible) return false
  return true
}

/** Read the scene for a route's triggers: named nodes drawn, instances, live weather and perspective. */
export function readTriggers(scene: Object3D, route: DiagnosisRoute, firstPerson: boolean): TriggerReading {
  const nodes = new Map<string, { visible: boolean; instances: number }>()
  for (const trigger of route.triggers) {
    const name = trigger.kind === 'node' ? trigger.name : trigger.kind === 'grass-fire' ? trigger.node : null
    if (!name || nodes.has(name)) continue
    const node = trigger.kind === 'grass-fire'
      ? scene.getObjectsByProperty('isInstancedMesh', true).find((mesh) => mesh.userData.diagnosisTrigger === name)
      : scene.getObjectByName(name)
    let instances = 0
    node?.traverseVisible((child) => {
      const mesh = child as Object3D & { isInstancedMesh?: boolean; count?: number }
      if (mesh.isInstancedMesh) instances += mesh.count ?? 0
    })
    nodes.set(name, { visible: node !== undefined && drawn(node), instances })
  }
  return { nodes, wetness: CURRENT_WEATHER.wetness, firstPerson }
}
