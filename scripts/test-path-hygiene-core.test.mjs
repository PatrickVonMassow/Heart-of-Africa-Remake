// The test-path hygiene detector: each forbidden shape fails, a compliant file
// passes, and the allowlist only holds with a reason.
import { describe, it, expect } from 'vitest'
import { RULES, ignoredPrefixes, scanTestSource, judge } from './test-path-hygiene-core.mjs'

const IGNORED = ignoredPrefixes('# c\nnode_modules\n/local/\n*.log\n.claude/worktrees/\n.claude/batch-lock.json.tmp-*\n!.vscode/x\n')
const rules = (src) => scanTestSource(src, { ignored: IGNORED }).map((f) => f.rule)

describe('the .gitignore reader', () => {
  it('keeps plain paths and trailing globs, drops negations and extension globs', () => {
    expect(IGNORED).toEqual(['node_modules', 'local/', '.claude/worktrees/', '.claude/batch-lock.json.tmp-*'])
  })
})

describe('a compliant test file', () => {
  it('passes: injected temp roots, a sibling source read, a path value in expect()', () => {
    const src = [
      "const dir = mkdtempSync(join(tmpdir(), 'x-'))",
      "writeFileSync(join(dir, '.claude', 'batch-lock.json'), '{}')",
      "const own = readFileSync(new URL('./thing.mjs', import.meta.url), 'utf8')",
      "expect(lockPath(dir)).toBe(resolve(REPO_ROOT, '.claude', 'batch-lock.json'))",
      "expect(planFor({ cwd: '/repo/.claude/worktrees/a' })).toBe(1)",
      "// readFileSync(repoPath('.claude/settings.json')) in a comment",
      "expect(git('rev-parse', '--show-toplevel')).toBe(fixture)",
      "const design = readFileSync(repoPath('design.md'), 'utf8')",
    ].join('\n')
    expect(scanTestSource(src, { ignored: IGNORED })).toEqual([])
  })
})

describe('each forbidden shape fails', () => {
  it.each([
    [RULES.claudePath, "const s = readFileSync(repoPath('.claude/settings.json'), 'utf8')"],
    [RULES.claudePath, "const s = readFileSync(resolve(process.cwd(), '.claude', 'x.json'))"],
    [RULES.claudePath, "const s = readFileSync('.claude/x.json', 'utf8')"],
    [RULES.claudePath, "const ROOT = resolve(process.cwd())\nconst p = join(ROOT, '.claude', 'x')"],
    [RULES.ignoredPath, "const has = existsSync(resolve(REPO_ROOT, 'local', 'assets'))"],
    [RULES.ignoredPath, "const p = join(REPO_ROOT, 'node_modules', '.bin', 'oxlint')"],
    [RULES.absolutePath, "const s = readFileSync('/workspace/hoa/docs/x.md', 'utf8')"],
    [RULES.realpathRoot, "const ROOT = process.cwd()\nconst real = realpathSync(ROOT)"],
    [RULES.realpathRoot, 'const real = realpathSync(REPO_ROOT)'],
    [RULES.gitToplevel, "const top = execFileSync('git', ['rev-parse', '--show-toplevel']).trim()"],
    [RULES.importMetaRoot, "const root = fileURLToPath(new URL('../..', import.meta.url))"],
    [RULES.importMetaRoot, "const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')"],
    [RULES.importMetaRoot, "const ROOT = resolve(import.meta.dirname, '..')"],
    [RULES.importMetaRoot, "const HERE = dirname(fileURLToPath(import.meta.url))\nconst r = resolve(HERE, '..')"],
  ])('%s: %s', (rule, src) => {
    expect(rules(src)).toContain(rule)
  })

  it('names the line it found', () => {
    const [f] = scanTestSource("const a = 1\nconst real = realpathSync(REPO_ROOT)")
    expect(f).toMatchObject({ rule: RULES.realpathRoot, line: 2 })
  })
})

describe('the allowlist', () => {
  const findings = { 'scripts/a.test.mjs': [{ rule: RULES.claudePath, line: 3, text: 'x' }] }
  const entry = { file: 'scripts/a.test.mjs', rules: [RULES.claudePath], reason: 'reads the tracked settings registry' }

  it('lets an allowlisted file pass when its reason is present', () => {
    expect(judge(findings, [entry])).toEqual({ offenders: [], stale: [], unjustified: [] })
  })

  it('fails a file that is not listed', () => {
    expect(judge(findings, []).offenders).toEqual(['scripts/a.test.mjs:3 [claude-path] x'])
  })

  it('covers only the listed rules: a NEW shape in an allowlisted file still fails', () => {
    const more = { 'scripts/a.test.mjs': [...findings['scripts/a.test.mjs'], { rule: RULES.gitToplevel, line: 9, text: 'y' }] }
    expect(judge(more, [entry]).offenders).toEqual(['scripts/a.test.mjs:9 [git-toplevel] y'])
  })

  it.each([undefined, '', '   ', 'too short'])('rejects an entry whose reason is %j', (reason) => {
    expect(judge(findings, [{ ...entry, reason }]).unjustified).toEqual(['scripts/a.test.mjs'])
  })

  it('rejects an entry without rules, and reports one that no longer matches as stale', () => {
    expect(judge(findings, [{ ...entry, rules: [] }]).unjustified).toEqual(['scripts/a.test.mjs'])
    expect(judge({}, [entry]).stale).toEqual(['scripts/a.test.mjs [claude-path]'])
  })
})
