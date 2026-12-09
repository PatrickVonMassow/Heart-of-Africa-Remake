// Which server a verify suite photographs (point 574). A suite used to fall back
// to `http://localhost:5173/` when BASE_URL was unset and so attached to whatever
// dev server held that port — on 09.08.2026 a leftover from an abandoned worktree
// serving the code BEFORE the fix under test, and the accepted picture showed it.
// Now a suite without BASE_URL refuses, and a supplied server must prove it
// serves THIS checkout: the dev/preview server publishes its config root at
// STAMP_PATH (vite.config.ts), and the suite compares it with its own checkout.
import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const STAMP_PATH = '__hoa-checkout.json'

/** The checkout this script runs from (scripts/verify/ → repo root). */
export const OWN_CHECKOUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function canonical(path) {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/** The JSON body the server publishes at STAMP_PATH. */
export function stampPayload(root) {
  return JSON.stringify({ checkout: canonical(root) })
}

/** BASE_URL or a refusal naming the command that starts a server of its own. */
export function resolveBase(env, suite = '<suite>') {
  const base = env.BASE_URL
  if (base) return { base: base.endsWith('/') ? base : `${base}/` }
  return {
    refusal:
      `verify: ${suite} has no server of its own — BASE_URL is unset, and guessing a port ` +
      `photographs whatever happens to listen there (point 574). Run it through the runner, ` +
      `which starts a dev server from THIS checkout: node scripts/verify/run-all.mjs ${suite}`,
  }
}

/** null when the stamp names this checkout, else the refusal message. */
export function compareStamp({ base, stamp, checkout }) {
  const want = canonical(checkout)
  const got = stamp && typeof stamp.checkout === 'string' ? stamp.checkout : null
  if (got === null) {
    return (
      `verify: the server at ${base} publishes no checkout stamp (${STAMP_PATH}) — it is not a ` +
      `dev/preview server of this project's current config, so what it serves is unknown (point 574). ` +
      `Run through node scripts/verify/run-all.mjs, which starts its own server.`
    )
  }
  if (canonical(got) !== want) {
    return (
      `verify: the server at ${base} serves ${got}, not this checkout ${want} — its pictures would ` +
      `show another tree's code (point 574). Stop that server or run through node scripts/verify/run-all.mjs.`
    )
  }
  return null
}

/** Fetch the stamp and compare; resolves to null or the refusal message. */
export async function checkServer({ base, checkout = OWN_CHECKOUT, fetchImpl = fetch }) {
  let res
  try {
    res = await fetchImpl(new URL(STAMP_PATH, base).href)
  } catch (err) {
    return `verify: no server answers at ${base} (${err?.cause?.code ?? err?.message ?? err}) — run through node scripts/verify/run-all.mjs.`
  }
  // A server without the stamp answers with its SPA fallback (HTML) or a 404.
  let stamp = null
  if (res.ok) stamp = await res.json().catch(() => null)
  return compareStamp({ base, stamp, checkout })
}

/** The base URL every suite uses: refuses (exit 2) without BASE_URL or when the
 *  server serves another checkout. Call once at module top level, before the
 *  first page load — and so before the first screenshot. */
export async function verifiedBase({ env = process.env, argv = process.argv, suite, exit = process.exit, log = console.error } = {}) {
  // `--section=list` only prints the section names and loads no page.
  if (argv.includes('--section=list')) return env.BASE_URL ?? null
  const name = suite ?? (argv[1] ? argv[1].split(/[\\/]/).pop().replace(/\.mjs$/, '') : '<suite>')
  const { base, refusal } = resolveBase(env, name)
  const problem = refusal ?? (await checkServer({ base }))
  if (problem) {
    log(problem)
    exit(2)
    return null
  }
  return base
}
