import type { UploadCause } from './benchmarkUploads'

/** The largest upload sources a row keeps. */
const KEPT_CAUSES = 4

/** Per-frame upload bytes by scene group and the largest sources of one row (item B2). */
export function uploadSummary(causes: readonly UploadCause[], frames: number) {
  const per = (bytes: number) => frames > 0 ? Math.round(bytes / frames) : 0
  const bytesPerFrame: Record<string, number> = {}
  for (const cause of causes) bytesPerFrame[cause.group] = (bytesPerFrame[cause.group] ?? 0) + cause.bytes
  for (const group of Object.keys(bytesPerFrame)) bytesPerFrame[group] = per(bytesPerFrame[group])
  return {
    bytesPerFrame,
    causes: [...causes].sort((a, b) => b.bytes - a.bytes).slice(0, KEPT_CAUSES)
      .map((cause) => ({ ...cause, bytesPerFrame: per(cause.bytes) })),
  }
}
