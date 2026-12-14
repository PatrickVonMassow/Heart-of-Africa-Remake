import { diagnosisSceneGroup, diagnosisSource } from './diagnosisGroups'

/** Geometry buffer uploads submitted during a sampled frame, in bytes. */
export interface BenchUploadBytes {
  terrain: number
  dressing: number
}

/** One upload source over a capture: its scene group, nearest named node and kind. */
export interface UploadCause {
  group: string
  source: string
  kind: 'instance-matrix' | 'geometry'
  bytes: number
}

interface BenchUploadCapture {
  beginFrame(): void
  endFrame(): BenchUploadBytes | null
  /** Every group's uploads since the capture began, largest first. */
  causes(): UploadCause[]
  restore(): void
}

interface SceneObject {
  name?: string
  parent?: SceneObject | null
  instanceMatrix?: { array: ArrayBufferView }
}

type Method = (this: unknown, ...args: unknown[]) => unknown

function uploadGroup(object: SceneObject | null | undefined): keyof BenchUploadBytes | null {
  for (let node = object; node; node = node.parent) {
    if (node.name === 'travel-terrain') return 'terrain'
    if (node.name === 'travel-dressing') return 'dressing'
  }
  return null
}

interface Scope {
  legacy: keyof BenchUploadBytes | null
  key: string
}

interface BufferSourceSize {
  byteLength: number
  BYTES_PER_ELEMENT?: number
}

/** WebGL and WebGPU express offsets and sizes in elements for typed arrays. */
function sourceBytes(source: BufferSourceSize, offset = 0, length?: number): number {
  const elementBytes = source.BYTES_PER_ELEMENT ?? 1
  return length === undefined ? source.byteLength - offset * elementBytes : length * elementBytes
}

/**
 * Count actual buffer writes while three r185 is updating a rendered object's
 * geometry attributes or binding its instance matrices as uniforms. This
 * sees new buffers, widened indices, interleaved buffers and partial updates
 * at the backend. Each shared buffer upload belongs to the object that
 * triggered it.
 */
export function captureBenchmarkUploads(renderer: unknown): BenchUploadCapture | null {
  const { _geometries, _bindings, backend } = renderer as {
    _geometries?: object
    _bindings?: object
    backend?: { isWebGPUBackend?: boolean; device?: GPUDevice; gl?: WebGL2RenderingContext }
  }
  const undo: Array<() => void> = []
  let bytes: BenchUploadBytes | null = null
  let scope: Scope | null = null
  let matrixSource: ArrayBufferView | null = null
  const totals = new Map<string, number>()

  const restore = (): void => {
    bytes = null
    for (const restoreMethod of undo.reverse()) restoreMethod()
    undo.length = 0
  }
  const patch = (owner: object | undefined, key: string, wrap: (original: Method) => Method): void => {
    const original = (owner as Record<string, unknown> | undefined)?.[key]
    if (!owner || typeof original !== 'function') throw new Error(`missing upload hook ${key}`)
    const own = Object.getOwnPropertyDescriptor(owner, key)
    Object.defineProperty(owner, key, { value: wrap(original as Method), configurable: true, writable: true })
    undo.push(() => {
      if (own) Object.defineProperty(owner, key, own)
      else Reflect.deleteProperty(owner, key)
    })
  }
  const count = (
    owner: object | undefined,
    key: string,
    sourceIndex: number | null,
    byteCount: (args: unknown[]) => number,
  ): void => {
    patch(owner, key, (original) => function (...args) {
      const result = original.apply(this, args)
      if (bytes && scope && (matrixSource === null || (sourceIndex !== null && args[sourceIndex] === matrixSource))) {
        const n = byteCount(args)
        if (scope.legacy) bytes[scope.legacy] += n
        totals.set(scope.key, (totals.get(scope.key) ?? 0) + n)
      }
      return result
    })
  }
  const scopeObject = (matricesOnly: boolean) => (original: Method): Method => function (...args) {
    if (!bytes) return original.apply(this, args)
    const { object } = args[0] as { object: SceneObject }
    const previousScope = scope
    const previousSource = matrixSource
    matrixSource = matricesOnly ? object.instanceMatrix?.array ?? null : null
    scope = matricesOnly && matrixSource === null ? null : {
      legacy: uploadGroup(object),
      key: [diagnosisSceneGroup(object), diagnosisSource(object), matricesOnly ? 'instance-matrix' : 'geometry'].join('\t'),
    }
    try {
      return original.apply(this, args)
    } finally {
      scope = previousScope
      matrixSource = previousSource
    }
  }
  try {
    patch(_geometries, 'updateAttributes', scopeObject(false))
    patch(_bindings, 'updateForRender', scopeObject(true))
    if (backend?.isWebGPUBackend === true) {
      count(backend.device, 'createBuffer', null, ([desc]) => {
        const { mappedAtCreation, size } = desc as GPUBufferDescriptor
        return mappedAtCreation ? size : 0
      })
      count(backend.device?.queue, 'writeBuffer', 2, ([, , source, offset, length]) =>
        sourceBytes(source as BufferSourceSize, offset as number | undefined, length as number | undefined))
    } else {
      count(backend?.gl, 'bufferData', 1, ([, source, , offset, length]) =>
        typeof source === 'object' && source !== null
          ? sourceBytes(source as BufferSourceSize, offset as number | undefined, (length as number) || undefined)
          : 0)
      count(backend?.gl, 'bufferSubData', 2, ([, , source, offset, length]) =>
        sourceBytes(source as BufferSourceSize, offset as number | undefined, (length as number) || undefined))
    }
  } catch {
    restore()
    return null
  }
  return {
    beginFrame: () => { bytes = { terrain: 0, dressing: 0 } },
    endFrame: () => {
      const frame = bytes
      bytes = null
      return frame
    },
    causes: () => [...totals].map(([key, total]): UploadCause => {
      const [group, source, kind] = key.split('\t')
      return { group, source, kind: kind as UploadCause['kind'], bytes: total }
    }).sort((a, b) => b.bytes - a.bytes),
    restore,
  }
}
