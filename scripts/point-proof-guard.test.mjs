// @vitest-environment node
import { execSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { headSha } from './point-proof-guard.mjs'

const git = (cwd, cmd) => execSync(`git ${cmd}`, { cwd, encoding: 'utf8', windowsHide: true }).trim()

describe('point-proof-guard headSha', () => {
  it('skips a commit that only records the ledger, but not one that changes code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'proof-head-'))
    git(dir, 'init -q')
    git(dir, 'config user.email t@t && git config user.name t')
    writeFileSync(join(dir, 'a.txt'), '1')
    git(dir, 'add a.txt && git commit -q -m code')
    const code = git(dir, 'rev-parse HEAD')
    mkdirSync(join(dir, '.claude'))
    writeFileSync(join(dir, '.claude/point-proof-runs.json'), '{}')
    git(dir, 'add .claude && git commit -q -m ledger')
    expect(headSha(dir)).toBe(code)
    writeFileSync(join(dir, 'a.txt'), '2')
    git(dir, 'commit -q -am code2')
    expect(headSha(dir)).toBe(git(dir, 'rev-parse HEAD'))
  })
})
