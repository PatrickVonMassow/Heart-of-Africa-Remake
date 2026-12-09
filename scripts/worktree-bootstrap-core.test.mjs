// The bootstrap's decision table, and the real link on disk.
import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, lstatSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  ACTIONS,
  REASONS,
  lockDigest,
  planBootstrap,
  formatPlan,
  hasRealDependencies,
  resolutionLanding,
} from './worktree-bootstrap-core.mjs'
import { inspect, linkDependencies, bootstrap } from './worktree-bootstrap.mjs'
import { REPO_ROOT } from './repo-paths.mjs'

describe('the lockfile digest', () => {
  it('is equal for identical bytes and different for one changed character', () => {
    expect(lockDigest('{"a":1}')).toBe(lockDigest('{"a":1}'))
    expect(lockDigest('{"a":1}')).not.toBe(lockDigest('{"a":2}'))
  })

  it('is null for absent content, so two MISSING lockfiles never count as equal', () => {
    // The dangerous shape: `null === null` would read as "the trees match" and
    // link a worktree against dependencies nothing proved fit.
    expect(lockDigest(null)).toBe(null)
    expect(lockDigest('')).toBe(null)
    expect(lockDigest(undefined)).toBe(null)
    const plan = planBootstrap({ mainCheckout: '/main', mainHasDeps: true, ownLock: null, mainLock: null })
    expect(plan.action).toBe(ACTIONS.install)
    expect(plan.reason).toBe(REASONS.lockDiffers)
  })
})

describe('what a checkout needs', () => {
  const LOCK = '{"lockfileVersion":3}'

  it('does nothing when the dependencies are already there', () => {
    const plan = planBootstrap({ hasOwnDeps: true, mainCheckout: '/main', mainHasDeps: true })
    expect(plan.action).toBe(ACTIONS.none)
    expect(plan.reason).toBe(REASONS.present)
  })

  it('LINKS when the main checkout has dependencies and the same lockfile', () => {
    const plan = planBootstrap({ mainCheckout: '/main', mainHasDeps: true, ownLock: LOCK, mainLock: LOCK })
    expect(plan.action).toBe(ACTIONS.link)
    expect(plan.from).toBe('/main')
  })

  it('INSTALLS rather than link when the lockfiles differ — the branch changed the tree', () => {
    // The failure this prevents is silent: a branch that bumped a dependency,
    // verified green against the dependencies of a different commit.
    const plan = planBootstrap({ mainCheckout: '/main', mainHasDeps: true, ownLock: LOCK, mainLock: '{"lockfileVersion":4}' })
    expect(plan.action).toBe(ACTIONS.install)
    expect(plan.reason).toBe(REASONS.lockDiffers)
  })

  it('INSTALLS when the main checkout has no dependencies to lend', () => {
    const plan = planBootstrap({ mainCheckout: '/main', mainHasDeps: false, ownLock: LOCK, mainLock: LOCK })
    expect(plan.action).toBe(ACTIONS.install)
    expect(plan.reason).toBe(REASONS.noDonor)
  })

  it('INSTALLS in a checkout with no derivable main tree, rather than reporting "nothing to do"', () => {
    const plan = planBootstrap({ hasOwnDeps: false, mainCheckout: null })
    expect(plan.action).toBe(ACTIONS.install)
    expect(plan.reason).toBe(REASONS.noMainCheckout)
  })

  it('is total on no argument at all', () => {
    expect(planBootstrap().action).toBe(ACTIONS.install)
  })

  it('names the donor and the checkout in its one-line verdict', () => {
    const text = formatPlan(planBootstrap({ mainCheckout: '/main', mainHasDeps: true, ownLock: 'x', mainLock: 'x' }), '/wt')
    expect(text).toContain('LINK')
    expect(text).toContain('/main')
    expect(text).toContain('/wt')
  })
})

describe('the link on a real disk', () => {
  it('makes the donor\'s binaries resolvable from the borrowing checkout', () => {
    const base = mkdtempSync(join(tmpdir(), 'hoa-bootstrap-'))
    try {
      const donor = join(base, 'main')
      const borrower = join(base, 'wt')
      mkdirSync(join(donor, 'node_modules', '.bin'), { recursive: true })
      mkdirSync(borrower, { recursive: true })
      writeFileSync(join(donor, 'node_modules', '.bin', 'oxlint'), '#!/bin/sh\n')
      linkDependencies(borrower, donor)
      expect(existsSync(join(borrower, 'node_modules', '.bin', 'oxlint'))).toBe(true)
      expect(readFileSync(join(borrower, 'node_modules', '.bin', 'oxlint'), 'utf8')).toBe('#!/bin/sh\n')
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })

  it('reports NONE for the checkout this suite is running in — it has its dependencies', () => {
    // Whether that came from an install or from this script's own link, the
    // bootstrap must be idempotent: running it twice may never act twice.
    expect(inspect(REPO_ROOT).action).toBe(ACTIONS.none)
  })
})

describe('a node_modules of cache directories only (measured 10.08.2026)', () => {
  it('is no real dependency; `.bin` or a package directory is', () => {
    expect(hasRealDependencies(['.tmp', '.vite', '.vite-temp'])).toBe(false)
    expect(hasRealDependencies([])).toBe(false)
    expect(hasRealDependencies(null)).toBe(false)
    expect(hasRealDependencies(['.vite', '.bin'])).toBe(true)
    expect(hasRealDependencies(['.vite', 'vitest'])).toBe(true)
    expect(hasRealDependencies(['@types'])).toBe(true)
  })

  it('plans a link that first clears the cache directory, and says so', () => {
    const plan = planBootstrap({ ownCacheOnly: true, mainCheckout: '/main', mainHasDeps: true, ownLock: 'L', mainLock: 'L' })
    expect(plan).toMatchObject({ action: ACTIONS.link, clearCache: true })
    expect(plan.reason).toContain(REASONS.cacheOnly)
  })

  it('names where resolution lands: the first ancestor with real dependencies', () => {
    const deps = new Set(['/main'])
    expect(resolutionLanding('/main/.claude/worktrees/x', (d) => deps.has(d), dirname)).toBe('/main')
    expect(resolutionLanding('/elsewhere/x', (d) => deps.has(d), dirname)).toBe(null)
    expect(formatPlan({ action: 'none', reason: 'r', from: null, resolvesTo: '/main' }, '/wt')).toContain('resolves: /main (node_modules)')
    expect(formatPlan({ action: 'none', reason: 'r', from: null, resolvesTo: null }, '/wt')).toContain('resolves: NOWHERE')
  })

  it('reports a fixture worktree as NOT bootstrapped, names the walk-up landing, and links it', () => {
    const base = mkdtempSync(join(tmpdir(), 'hoa-bootstrap-cache-'))
    try {
      const main = join(base, 'main')
      const wt = join(main, '.claude', 'worktrees', 'point-1')
      mkdirSync(join(main, '.git'), { recursive: true })
      mkdirSync(join(main, 'node_modules', '.bin'), { recursive: true })
      writeFileSync(join(main, 'node_modules', '.bin', 'oxlint'), '#!/bin/sh\n')
      for (const d of ['.tmp', '.vite', '.vite-temp']) mkdirSync(join(wt, 'node_modules', d), { recursive: true })
      writeFileSync(join(main, 'package-lock.json'), '{"lock":1}')
      writeFileSync(join(wt, 'package-lock.json'), '{"lock":1}')
      const commonDir = join(main, '.git')

      const plan = inspect(wt, { commonDir })
      expect(plan.action).toBe(ACTIONS.link)
      expect(plan.reason).toContain(REASONS.cacheOnly)
      // Before the link, Node resolution walks up into the main tree.
      expect(plan.resolvesTo).toBe(main)

      expect(bootstrap(wt, { commonDir })).toBe(true)
      expect(lstatSync(join(wt, 'node_modules')).isSymbolicLink()).toBe(true)
      expect(existsSync(join(wt, 'node_modules', '.bin', 'oxlint'))).toBe(true)
      const after = inspect(wt, { commonDir })
      expect(after.action).toBe(ACTIONS.none)
      expect(after.resolvesTo).toBe(wt)
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })
})
