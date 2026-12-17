// Per-suite evidence log (point 460): the runner keeps each suite's COMPLETE
// captured output in a named file, so a red suite is diagnosed by reading that
// file rather than by running the suite again. Pure shaping only; the writing
// lives in run-all.mjs.
import { join } from 'node:path'

/** Default failure tail; calibratable through VERIFY_FAIL_TAIL. */
export const DEFAULT_FAIL_TAIL = 12

/** Tail length from the environment; a non-integer or negative value falls back. */
export function failTailLength(env = process.env) {
  const raw = env.VERIFY_FAIL_TAIL
  if (raw === undefined || raw === '') return DEFAULT_FAIL_TAIL
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_FAIL_TAIL
}

/** One stamp per runner invocation, sortable and filesystem-safe (UTC). */
export function runStamp(date = new Date()) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/:/g, '-')
}

/** `local/verify-logs/<run-stamp>/<suite>-<backend>.log`, relative to `root`. */
export function suiteLogPath(root, stamp, suite, backend) {
  return join(root, 'local', 'verify-logs', stamp, `${suite}-${backend || 'unknown'}.log`)
}

/** The line printed beside the verdict that names the complete log. */
export function logPathLine(path) {
  return `      log: ${path}`
}

/** What the runner echoes under a suite's verdict line beyond the counts.
 *  Green: nothing. Red: the FAIL/ERR lines, then the last `tail` non-blank
 *  lines of the output — for EVERY failure, not only a crash. */
export function failureEcho(out, ok, tail = DEFAULT_FAIL_TAIL) {
  if (ok) return []
  const lines = (out ?? '').split('\n')
  const named = lines.filter((l) => /^FAIL\s{2,}\S|^ERR:/.test(l)).map((l) => '      ' + l)
  const rest = tail > 0 ? lines.filter((l) => l.trim()).slice(-tail).map((l) => '      | ' + l) : []
  return [...named, ...rest]
}
