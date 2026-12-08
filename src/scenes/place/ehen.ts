import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Quaternion,
  Vector3,
} from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { PlaceDef } from '../../world/geo'

export function tentForm(place: Pick<PlaceDef, 'kind' | 'peopleId'>) {
  return place.kind === 'village' && place.peopleId === 'tuareg' ? 'ehen' : 'market-awning'
}

// Metres at the layout's 1.3 m tent radius. The roof and its screen face +Z.
export const EHEN_RADIUS = 1.3
export const EHEN_DOOR = { halfWidth: 0.32, z: 0.8 }
export const EHEN_HEIGHT = 1.02

const arch = [
  [-1.23, 0.40], [-0.98, 0.68], [-0.64, 0.88], [-EHEN_DOOR.halfWidth, 0.98],
  [0, EHEN_HEIGHT],
  [EHEN_DOOR.halfWidth, 0.98], [0.64, 0.88], [0.98, 0.68], [1.23, 0.40],
]
const hideBands = ['#493128', '#57392c', '#51352b', '#614334', '#50342a']
const mat = '#78573a'
const wood = '#63462d'
const cord = '#a08059'
type Point = [number, number, number]

export function buildEhenGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = []
  function add(part: BufferGeometry, tint: string) {
    const color = new Color(tint)
    const rgb = new Float32BufferAttribute(new Float32Array(part.attributes.position.count * 3), 3)
    for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, color.r, color.g, color.b)
    part.setAttribute('color', rgb)
    parts.push(part)
  }
  function panel(a: Point, b: Point, c: Point, d: Point, tint: string) {
    const part = new BufferGeometry()
    part.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...d], 3))
    part.setIndex([0, 1, 2, 0, 2, 3])
    part.computeVertexNormals()
    add(part, tint)
  }
  function pole(from: Point, to: Point, radius: number, tint: string) {
    const start = new Vector3(...from)
    const end = new Vector3(...to)
    const axis = end.clone().sub(start)
    const part = new CylinderGeometry(radius, radius, axis.length(), 5, 1, true)
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize())
    part.applyQuaternion(rotation)
    part.translate(...start.lerp(end, 0.5).toArray())
    part.deleteAttribute('uv')
    add(part, tint)
  }

  const roofEdge = 0.9
  const screenZ = EHEN_DOOR.z
  for (let i = 1; i < arch.length; i++) {
    const [xa, ya] = arch[i - 1]
    const [xb, yb] = arch[i]
    // Sewn hide bands follow the same arch. Palette variation gives the joins
    // a legible scale without separate seam meshes or texture lookups.
    hideBands.forEach((tint, band) => {
      const back = (2 * band / hideBands.length - 1) * roofEdge
      const front = (2 * (band + 1) / hideBands.length - 1) * roofEdge
      panel([xa, ya, back], [xa, ya, front], [xb, yb, front], [xb, yb, back], tint)
    })
    for (const z of [-0.66, 0.66]) {
      pole([xa, ya - 0.022, z], [xb, yb - 0.022, z], 0.028, wood)
    }
    // The mat fills the end of the roof profile except for the single door
    // on the front. The band across its base reads as the mat's lower edge.
    for (const z of [-screenZ, screenZ]) {
      if (z > 0 && xa >= -EHEN_DOOR.halfWidth && xb <= EHEN_DOOR.halfWidth) continue
      panel([xa, 0, z], [xb, 0, z], [xb, 0.12, z], [xa, 0.12, z], '#69482e')
      panel([xa, 0.12, z], [xb, 0.12, z], [xb, yb, z], [xa, ya, z], mat)
    }
  }

  for (const x of [-1.23, 1.23]) {
    panel([x, 0, -screenZ], [x, 0, screenZ], [x, 0.40, screenZ], [x, 0.40, -screenZ], mat)
    for (const z of [-0.72, 0, 0.72]) {
      const outer = x * 1.15
      pole([outer, 0, z], [outer, 0.30, z], 0.028, wood)
      pole([x, 0.40, z], [outer, 0.28, z], 0.009, cord)
    }
  }
  for (const x of [-EHEN_DOOR.halfWidth, EHEN_DOOR.halfWidth]) {
    pole([x, 0, screenZ], [x, 0.97, screenZ], 0.026, wood)
  }

  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return geometry
}
