// A finding recorded inside a linked worktree must reach the main tree's
// carrier: the worktree and its directory are deleted at cleanup, and a
// carrier keyed to the worktree is one no session drains.
import { afterEach, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { withoutGitLocalEnvironment } from './repo-paths.mjs'

const FINDING = resolve(process.cwd(), 'scripts/finding.mjs')
const cleanEnv = withoutGitLocalEnvironment()
const parents = []

afterEach(() => {
  for (const parent of parents.splice(0)) rmSync(parent, { recursive: true, force: true })
})

describe('the findings carrier belongs to the repository', () => {
  it('lists a finding recorded in a removed worktree when the main tree drains', () => {
    const parent = mkdtempSync(join(tmpdir(), 'hoa-findings-worktree-'))
    parents.push(parent)
    const main = join(parent, 'main')
    const home = join(parent, 'home')
    const linked = join(main, '.claude', 'worktrees', 'point-fixture')
    mkdirSync(main, { recursive: true })
    mkdirSync(home)
    const git = (...args) => execFileSync('git', ['-C', main, ...args], {
      windowsHide: true, env: cleanEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    git('init', '-q', '-b', 'main')
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'seed')
    git('worktree', 'add', '-qb', 'fixture', linked)

    const env = { ...cleanEnv, HOME: home, USERPROFILE: home }
    delete env.FINDINGS_MEMORY_DIR
    const finding = (cwd, ...args) => execFileSync(process.execPath, [FINDING, ...args], {
      windowsHide: true, cwd, env: { ...env, HOA_REPO_ROOT: cwd }, encoding: 'utf8', timeout: 20_000,
    })

    expect(finding(linked, '--record', 'worktree fixture finding', '--detail', 'recorded from a linked worktree'))
      .toContain('finding recorded')
    git('worktree', 'remove', '--force', linked)
    expect(existsSync(linked)).toBe(false)

    const drained = finding(main, '--drain')
    expect(drained).toContain('worktree fixture finding')
    expect(drained).toContain(join(home, '.claude', 'projects'))
  })
})
