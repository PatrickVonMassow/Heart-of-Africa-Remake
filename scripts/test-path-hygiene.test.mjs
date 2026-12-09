// THE TEST-PATH HYGIENE GATE (retrospective §3.68): a test file gets its paths
// INJECTED and reads no real repository path — `.claude/`, a git-ignored path,
// an absolute path, or a root derived at run time. Detector and its limits:
// test-path-hygiene-core.mjs. Pattern: the completeness gates of
// src/config/quality.test.ts.
//
// The allowlist below is the standing set of 09.12.2026. Every entry names the
// rules it excuses and WHY; an entry without a reason, or one that no longer
// matches, fails this gate — so it cannot be "fixed" by growing it silently.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { repoPath } from './repo-paths.mjs'
import { RULES, ignoredPrefixes, scanTestSource, judge } from './test-path-hygiene-core.mjs'

const { claudePath, ignoredPath, importMetaRoot, gitToplevel } = RULES

const SETTINGS = 'reads the tracked .claude/settings.json hook registry; versioned, identical in every checkout'
const TRACKED_STATE = 'reads a tracked .claude/ ledger or seed file; versioned, identical in every checkout'
const TRACKED_DOCS = 'walks up from its own module to read tracked repository files; identical in every checkout'
const UNTOUCHED = 'probes real runtime state only to prove the suite leaves it unchanged (before/after compare)'
const ABSENT_SKIP =
  'KNOWN offender: reads a git-ignored artefact and skips when it is absent, so it measures the checkout; diagnostic only, not yet injected'

/** @type {{ file: string, rules: string[], reason: string }[]} */
export const ALLOWLIST = [
  { file: 'scripts/test-path-hygiene-core.test.mjs', rules: [claudePath, ignoredPath, importMetaRoot, gitToplevel, RULES.absolutePath, RULES.realpathRoot], reason: "the detector's own fixtures spell every forbidden shape" },
  { file: 'scripts/alert-escalation.test.mjs', rules: [claudePath], reason: UNTOUCHED },
  { file: 'scripts/queue-calibration-cli.test.mjs', rules: [claudePath], reason: UNTOUCHED },
  { file: 'scripts/guard-preflight-core.test.mjs', rules: [claudePath], reason: `${SETTINGS}; plus a mock that hides the real batch-paused flag from the guard` },
  { file: 'scripts/batch-boundary-core.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/board-settled-ruling.test.mjs', rules: [claudePath, importMetaRoot], reason: `${SETTINGS}; root walked up for tracked files` },
  { file: 'scripts/closing-reply-core.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/context-fence-guard.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/context-trigger-consumers.test.mjs', rules: [claudePath, importMetaRoot], reason: SETTINGS },
  { file: 'scripts/commission-guard.test.mjs', rules: [importMetaRoot], reason: SETTINGS },
  { file: 'scripts/cut-account-core.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/guard-compatibility-core.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/guard-health-core.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/guard-hooks.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/guard-registration-core.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/handover-repair-loop.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/tool-output-intercept-core.test.mjs', rules: [claudePath], reason: SETTINGS },
  { file: 'scripts/context-incidents.test.mjs', rules: [claudePath, importMetaRoot], reason: TRACKED_STATE },
  { file: 'scripts/durable-lane-flag-core.test.mjs', rules: [claudePath], reason: TRACKED_STATE },
  { file: 'scripts/mechanism-review-dispositions.test.mjs', rules: [claudePath], reason: TRACKED_STATE },
  { file: 'scripts/mechanism-review-guard.test.mjs', rules: [claudePath], reason: TRACKED_STATE },
  { file: 'scripts/batch-resume-hook-core.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'scripts/board-decision-log.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'scripts/criticality-review-guard.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'scripts/dashboard-reminder-core.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'scripts/deps-preflight.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'scripts/model-lanes.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'scripts/verify/run-wait-core.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'scripts/windows-task-core.test.mjs', rules: [importMetaRoot], reason: TRACKED_DOCS },
  { file: 'src/config/viteDevServer.test.ts', rules: [importMetaRoot], reason: "asserts the Vite config's checkout-anchored watch globs, derived from the same location" },
  { file: 'scripts/repo-paths.test.mjs', rules: [claudePath, gitToplevel], reason: 'tests repo-paths.mjs itself: stubbed git argv and common-root path values' },
  { file: 'scripts/dashboard-state.test.mjs', rules: [ignoredPath], reason: 'uses the ignored board path as a VALUE handed to a pure function; never read' },
  { file: 'scripts/repository-integrity.test.mjs', rules: [ignoredPath], reason: 'proves the integrity guard across the real node_modules link on purpose (review probe reproduction)' },
  { file: 'scripts/board-card-chip.test.mjs', rules: [ignoredPath], reason: ABSENT_SKIP },
  { file: 'scripts/board-core.test.mjs', rules: [ignoredPath], reason: ABSENT_SKIP },
  { file: 'scripts/villager/garments.test.mjs', rules: [ignoredPath, importMetaRoot], reason: ABSENT_SKIP },
]

/** The Vitest include set (vitest.config.ts): scripts/**\/*.test.mjs, src/**\/*.test.{ts,tsx}. */
function testFiles() {
  const out = []
  const walk = (rel, match) => {
    for (const e of readdirSync(repoPath(rel), { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue
      const child = `${rel}/${e.name}`
      if (e.isDirectory()) walk(child, match)
      else if (match.test(e.name)) out.push(child)
    }
  }
  walk('scripts', /\.test\.mjs$/)
  walk('src', /\.test\.tsx?$/)
  return out.sort()
}

describe('test-path hygiene gate', () => {
  const ignored = ignoredPrefixes(readFileSync(repoPath('.gitignore'), 'utf8'))
  const files = testFiles()
  const findings = Object.fromEntries(
    files.map((f) => [f, scanTestSource(readFileSync(repoPath(f), 'utf8'), { ignored })]).filter(([, v]) => v.length > 0),
  )
  const verdict = judge(findings, ALLOWLIST)

  it('scans the whole test set', () => {
    expect(files.length).toBeGreaterThan(500)
    expect(files).toContain('scripts/test-path-hygiene.test.mjs')
  })

  it('finds no test reading a real repository path outside the allowlist', () => {
    expect(verdict.offenders, 'inject the path, or add an allowlist entry WITH a reason').toEqual([])
  })

  it('carries a reason and at least one rule on every allowlist entry', () => {
    expect(verdict.unjustified).toEqual([])
  })

  it('holds no stale entry: every listed rule still matches its file', () => {
    expect(verdict.stale).toEqual([])
  })

  it('lists each file once', () => {
    const names = ALLOWLIST.map((e) => e.file)
    expect(new Set(names).size).toBe(names.length)
  })
})
