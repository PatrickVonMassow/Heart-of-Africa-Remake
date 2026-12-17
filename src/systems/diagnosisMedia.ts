import type { DiagnosisJob } from './diagnosisRecovery'

const DB_NAME = 'hoa:diagnosis-media'
const STORE = 'captures'

export type DiagnosisMedia = {
  probe: string
  preset: DiagnosisJob['preset']
  phase: DiagnosisJob['phase']
  kind: 'still' | 'clip'
} & ({ file: string; error?: never } | { error: string; file?: never })

export function diagnosisMediaName(job: Pick<DiagnosisJob, 'preset' | 'phase' | 'probe'>, kind: DiagnosisMedia['kind']): string {
  return `${job.preset}/${job.phase}/${job.probe}.${kind === 'clip' ? 'webm' : 'png'}`
}

async function mediaStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error ?? new Error('Diagnosis media transaction aborted'))
    })
  } finally {
    db.close()
  }
}

export function clearDiagnosisMedia(): Promise<undefined> {
  return mediaStore('readwrite', (store) => store.clear())
}

export function saveDiagnosisMedia(file: string, blob: Blob): Promise<IDBValidKey> {
  return mediaStore('readwrite', (store) => store.put(blob, file))
}

export function readDiagnosisMedia(file: string): Promise<Blob | undefined> {
  return mediaStore('readonly', (store) => store.get(file))
}

function encodeStill(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob)
    else reject(new Error('The rendered still could not be encoded'))
  }, 'image/png'))
}

/** Draw the renderer's canvas inside the after-render callback, while the
 * backend's presented frame is still available. Encode the independent copy
 * later, without changing the renderer's drawing buffer settings. */
export function beginDiagnosisMedia(source: HTMLCanvasElement, kind: DiagnosisMedia['kind']) {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const context = canvas.getContext('2d')
  if (!context || canvas.width === 0 || canvas.height === 0) throw new Error('The rendered canvas is unavailable')
  const copy = () => context.drawImage(source, 0, 0)
  if (kind === 'still') return { frame: copy, finish: () => encodeStill(canvas), dispose: () => {} }

  const stream = canvas.captureStream(0)
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(stream, { mimeType: 'video/webm' })
  } catch (error) {
    track.stop()
    throw error
  }
  const chunks: Blob[] = []
  let failure: Error | undefined
  let finish: ((blob: Blob) => void) | undefined
  let fail: ((reason: Error) => void) | undefined
  recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data) }
  recorder.onerror = () => {
    failure = new Error('The rendered clip could not be recorded')
    fail?.(failure)
  }
  recorder.onstop = () => {
    if (failure) fail?.(failure)
    else if (chunks.length === 0) fail?.(new Error('The rendered clip was empty'))
    else finish?.(new Blob(chunks, { type: 'video/webm' }))
  }
  return {
    frame() {
      copy()
      if (recorder.state === 'inactive' && !failure) recorder.start()
      track.requestFrame()
    },
    finish: () => new Promise<Blob>((resolve, reject) => {
      if (failure) return reject(failure)
      finish = resolve
      fail = reject
      // Give the browser a presentation cycle for the final requested frame.
      requestAnimationFrame(() => { if (recorder.state === 'recording') recorder.stop() })
    }),
    dispose() {
      if (recorder.state !== 'inactive') recorder.stop()
      track.stop()
    },
  }
}

/** Keep the media separate from checkpoint JSON and stream each already
 * compressed member into the ZIP without another compression pass. */
export async function diagnosisMediaArchive(files: readonly string[]): Promise<Blob> {
  const { Zip, ZipPassThrough } = await import('three/addons/libs/fflate.module.js')
  const parts: Blob[] = []
  const archive = new Zip()
  const done = new Promise<Blob>((resolve, reject) => {
    archive.ondata = (error, bytes, final) => {
      if (error) return reject(error)
      parts.push(new Blob([new Uint8Array(bytes)]))
      if (final) resolve(new Blob(parts, { type: 'application/zip' }))
    }
  })
  // A read failure terminates the archive and settles the outer operation.
  void done.catch(() => {})
  try {
    for (const file of files) {
      const blob = await readDiagnosisMedia(file)
      if (!blob) throw new Error(`Diagnosis capture is missing: ${file}`)
      const entry = new ZipPassThrough(file)
      archive.add(entry)
      entry.push(new Uint8Array(await blob.arrayBuffer()), true)
    }
    archive.end()
    return await done
  } catch (error) {
    archive.terminate()
    throw error
  }
}
