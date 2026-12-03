/** Geometry buffer uploads submitted during a sampled frame, in bytes. */
export interface BenchUploadBytes {
  terrain: number
  dressing: number
}

interface BenchUploadCapture {
  beginFrame(): void
  endFrame(): BenchUploadBytes | null
  restore(): void
}

interface SceneObject {
  name?: string
  parent?: SceneObject | null
}

type Method = (this: unknown, ...args: unknown[]) => unknown

function uploadGroup(object: SceneObject | null | undefined): keyof BenchUploadBytes | null {
  for (let node = object; node; node = node.parent) {
    if (node.name === 'travel-terrain') return 'terrain'
    if (node.name === 'travel-dressing') return 'dressing'
  }
  return null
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
 * geometry attributes. This sees new buffers, widened indices, interleaved
 * buffers and partial updates at the backend, without walking the scene or
 * counting attributes that three leaves resident. Each shared buffer upload
 * is attributed to the object that triggered it.
 */
export function captureBenchmarkUploads(renderer: unknown): BenchUploadCapture | null {
  const { _geometries, backend } = renderer as {
    _geometries?: object
    backend?: { isWebGPUBackend?: boolean; device?: GPUDevice; gl?: WebGL2RenderingContext }
  }
  const undo: Array<() => void> = []
  let bytes: BenchUploadBytes | null = null
  let group: keyof BenchUploadBytes | null = null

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
  const count = (owner: object | undefined, key: string, byteCount: (args: unknown[]) => number): void => {
    patch(owner, key, (original) => function (...args) {
      const result = original.apply(this, args)
      if (bytes && group) bytes[group] += byteCount(args)
      return result
    })
  }
  try {
    patch(_geometries, 'updateAttributes', (original) => function (...args) {
      if (!bytes) return original.apply(this, args)
      const previousGroup = group
      group = uploadGroup((args[0] as { object: SceneObject }).object)
      try {
        return original.apply(this, args)
      } finally {
        group = previousGroup
      }
    })
    if (backend?.isWebGPUBackend === true) {
      count(backend.device, 'createBuffer', ([desc]) => {
        const { mappedAtCreation, size } = desc as GPUBufferDescriptor
        return mappedAtCreation ? size : 0
      })
      count(backend.device?.queue, 'writeBuffer', ([, , source, offset, length]) =>
        sourceBytes(source as BufferSourceSize, offset as number | undefined, length as number | undefined))
    } else {
      count(backend?.gl, 'bufferData', ([, source, , offset, length]) =>
        typeof source === 'object' && source !== null
          ? sourceBytes(source as BufferSourceSize, offset as number | undefined, (length as number) || undefined)
          : 0)
      count(backend?.gl, 'bufferSubData', ([, , source, offset, length]) =>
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
    restore,
  }
}
