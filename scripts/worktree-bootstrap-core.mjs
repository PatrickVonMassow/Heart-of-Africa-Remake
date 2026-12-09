// WHAT A FRESH AGENT WORKTREE OWES ITS GATES — the decision, pure.
// (worktree-bootstrap.mjs does the filesystem work.)
//
// WHY IT EXISTS. CLAUDE.md §6 builds every point in a git WORKTREE, and a
// worktree checks out the tracked tree only: `node_modules/` is git-ignored, so
// it is simply absent. Every gate an agent is told to run then fails for a
// reason that has nothing to do with its change — `npm run test:unit` cannot
// even start (npm resolves `vitest` from `node_modules/.bin` before the script
// runs), and `npm run lint` cannot find `oxlint`. Agents worked around it by
// hand, one by symlinking the main tree's `.bin`, and the pool learned that a
// red fast layer is "normal" — which is how a REAL red gets waved through.
//
// THE DECISION. A worktree lives beside the main checkout and its git objects
// are shared, so the main checkout's `node_modules` is the obvious donor — but
// only if it holds the SAME dependencies. `package-lock.json` is versioned, so a
// branch that changed it must not be tested against the main tree's tree; the
// digests of the two lockfiles decide. Equal → link. Different (or the main tree
// has no dependencies either) → a real install, which is correct but slow.
//
// This module answers only "what should happen"; nothing here touches the disk,
// so every branch is covered by plain Vitest cases.
import { createHash } from 'node:crypto'

/** Actions planBootstrap() can return. */
export const ACTIONS = {
  /** The checkout already has its dependencies — nothing to do. */
  none: 'none',
  /** Link the main checkout's node_modules into this worktree. */
  link: 'link',
  /** Install into this checkout: no usable donor, or the lockfiles differ. */
  install: 'install',
}

/** The reasons, spelled once so the CLI and the tests share the wording. */
export const REASONS = {
  present: 'this checkout already has node_modules with real dependencies',
  cacheOnly: 'this checkout\'s node_modules holds only cache directories, no package and no .bin',
  lockMatch: "the main checkout's lockfile is identical, so its node_modules fits",
  lockDiffers: 'the lockfile differs from the main checkout — linking would test against the wrong dependency tree',
  noDonor: 'the main checkout has no node_modules to lend',
  noMainCheckout: 'no main checkout could be derived from the git common directory',
}

/** Directories Vite and npm create without installing anything. */
export const CACHE_ONLY_ENTRIES = new Set(['.tmp', '.vite', '.vite-temp', '.cache', '.package-lock.json'])

/** Whether a node_modules listing holds a REAL dependency: `.bin` or a package
 *  directory. A node_modules of cache directories alone (measured 10.08.2026:
 *  `.tmp`, `.vite`, `.vite-temp`) is not one — resolution then walks up past it. */
export function hasRealDependencies(entries) {
  if (!Array.isArray(entries)) return false
  return entries.some((name) => name === '.bin' || (!name.startsWith('.') && !CACHE_ONLY_ENTRIES.has(name)))
}

/** The first directory, from `root` upwards, whose node_modules holds real
 *  dependencies — where Node's resolution actually lands — or null.
 *  `hasDepsAt(dir)` is injected so this stays pure. */
export function resolutionLanding(root, hasDepsAt, parentOf) {
  let dir = root
  for (;;) {
    if (hasDepsAt(dir)) return dir
    const up = parentOf(dir)
    if (!up || up === dir) return null
    dir = up
  }
}

/** sha256 of a lockfile's bytes; null for absent content, so a missing lockfile
 *  never compares EQUAL to another missing one. */
export function lockDigest(text) {
  if (typeof text !== 'string' || text.length === 0) return null
  return createHash('sha256').update(text).digest('hex')
}

/**
 * What this checkout needs.
 *
 * @param {object} state
 * @param {boolean} state.hasOwnDeps        node_modules here holds real dependencies
 * @param {boolean} state.ownCacheOnly      node_modules here exists but holds only caches
 * @param {string|null} state.mainCheckout  the main working tree, or null
 * @param {boolean} state.mainHasDeps       node_modules exists over there
 * @param {string|null} state.ownLock       this checkout's package-lock.json text
 * @param {string|null} state.mainLock      the main checkout's package-lock.json text
 * @returns {{ action: string, reason: string, from: string|null, clearCache?: boolean }}
 */
export function planBootstrap(state = {}) {
  const plan = decide(state)
  // The cache-only directory must go before a link or install can take its place.
  return state.ownCacheOnly && !state.hasOwnDeps ? { ...plan, reason: `${REASONS.cacheOnly}; ${plan.reason}`, clearCache: true } : plan
}

function decide({
  hasOwnDeps = false,
  mainCheckout = null,
  mainHasDeps = false,
  ownLock = null,
  mainLock = null,
} = {}) {
  if (hasOwnDeps) return { action: ACTIONS.none, reason: REASONS.present, from: null }
  if (mainCheckout === null) {
    // Either the main checkout itself, or something we cannot place. Either way
    // there is nothing to borrow, and the dependencies are still missing.
    return { action: ACTIONS.install, reason: REASONS.noMainCheckout, from: null }
  }
  if (!mainHasDeps) return { action: ACTIONS.install, reason: REASONS.noDonor, from: mainCheckout }
  const ours = lockDigest(ownLock)
  const theirs = lockDigest(mainLock)
  if (ours !== null && ours === theirs) {
    return { action: ACTIONS.link, reason: REASONS.lockMatch, from: mainCheckout }
  }
  return { action: ACTIONS.install, reason: REASONS.lockDiffers, from: mainCheckout }
}

/** One line per verdict, for the CLI and for a failing gate's message. */
export const formatPlan = (plan, checkoutRoot) =>
  `worktree-bootstrap: ${plan.action.toUpperCase()} — ${plan.reason}` +
  (plan.from ? `\n  donor:    ${plan.from}` : '') +
  (checkoutRoot ? `\n  checkout: ${checkoutRoot}` : '') +
  (plan.resolvesTo !== undefined
    ? `\n  resolves: ${plan.resolvesTo === null ? 'NOWHERE — no node_modules with dependencies on the way up' : `${plan.resolvesTo} (node_modules)`}`
    : '')
