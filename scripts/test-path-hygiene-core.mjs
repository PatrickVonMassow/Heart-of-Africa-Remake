// TEST-PATH HYGIENE — the detector, pure (the gate is test-path-hygiene.test.mjs).
//
// A test must get its paths INJECTED. One that reads a real repository path
// measures the checkout it runs in: green in the main tree, red in a worktree
// (or the reverse) — retrospective §3.68, point 773's cut-account case.
//
// HEURISTIC LIMITS (a static, per-line scan): an anchor and its path must sit on
// one line; roots are followed only through `const X = …` assignments in the
// same file (from import.meta.url/dirname, process.cwd(), REPO_ROOT, …). A real root reached through several helpers, a
// computed path string, or a glob-only .gitignore rule (`*.log`) is not seen.
// `REPO_ROOT`/`repoPath()` alone are allowed (tracked files are the same in
// every checkout); they are flagged only together with `.claude/` or an
// ignored path.

/** Rule ids, spelled once for the gate, the allowlist and the tests. */
export const RULES = {
  claudePath: 'claude-path',
  ignoredPath: 'ignored-path',
  absolutePath: 'absolute-path',
  realpathRoot: 'realpath-root',
  gitToplevel: 'git-toplevel',
  importMetaRoot: 'import-meta-root',
}

const FS_CALL = '(?:readFileSync|existsSync|statSync|lstatSync|readdirSync|readFile|openSync|accessSync|createReadStream)'
// Shapes that yield the checkout the process runs in, rather than an injected root.
const DERIVED = /import\.meta\.(?:url|dirname)|process\.cwd\(\)|repositoryRoot\(|show-toplevel/
const SEED_IDS = ['REPO_ROOT', 'COMMON_REPO_ROOT']
const PATH_LITERALS = /['"`]([^'"`\s]*)['"`]/g
const DOTS_ONLY = /^\.{1,2}(?:\/\.{1,2})*\/?$/
const SYSTEM_DIRS = /^\/(?:proc|dev|sys|tmp|etc)\//
const esc = (id) => id.replace(/[$]/g, '\\$')

/** `.gitignore` text → plain path prefixes (negations and pure-glob rules dropped). */
export function ignoredPrefixes(gitignoreText) {
  const out = []
  for (const raw of String(gitignoreText ?? '').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('!')) continue
    const path = line.replace(/^\//, '')
    const star = path.indexOf('*')
    // Only a trailing glob is kept (`x.tmp-*`); `*.log` and the like are not paths.
    if (star !== -1 && star !== path.length - 1) continue
    if (path.length < 3 || !/[A-Za-z]/.test(path)) continue
    out.push(path)
  }
  return out
}

const isComment = (line) => /^\s*(?:\/\/|\*|\/\*)/.test(line)

const matchesIgnored = (path, prefixes) => {
  const p = path.replace(/^\.\//, '').replace(/^\//, '')
  return prefixes.some((pre) => {
    if (pre.endsWith('*')) return p.startsWith(pre.slice(0, -1))
    const dir = pre.replace(/\/$/, '')
    return p === dir || p.startsWith(`${dir}/`)
  })
}

/**
 * Scan one test file's source.
 * @param {string} source
 * @param {{ ignored?: string[] }} [options]  path prefixes git ignores
 * @returns {{ rule: string, line: number, text: string }[]}
 */
export function scanTestSource(source, { ignored = [] } = {}) {
  const findings = []
  const lines = String(source).split(/\r?\n/)
  const realIds = new Set(SEED_IDS)
  const hereIds = new Set()
  const realIdRe = () => new RegExp(`\\b(?:${[...realIds].map(esc).join('|')})\\b`)
  lines.forEach((line, i) => {
    if (isComment(line)) return
    const hit = (rule) => findings.push({ rule, line: i + 1, text: line.trim() })
    const literals = [...line.matchAll(PATH_LITERALS)].map((m) => m[1])
    const assigned = line.match(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=(.*)$/)

    // The named derived-root shapes.
    if (/realpathSync\(\s*(?:ROOT|process\.cwd\(\))\b/.test(line) || (/realpathSync\(/.test(line) && realIdRe().test(line.slice(line.indexOf('realpathSync('))))) {
      hit(RULES.realpathRoot)
    }
    // Asserting a FIXTURE repository's toplevel inside expect() is not using it as a root.
    if (/show-toplevel/.test(line) && !/\bexpect\(/.test(line) && !/['"]-C['"]\s*,\s*(?!process\.cwd|ROOT|REPO)\w/.test(line)) {
      hit(RULES.gitToplevel)
    }
    const walksUp = (/import\.meta\.(?:url|dirname)/.test(line) && literals.some((l) => DOTS_ONLY.test(l) && l.includes('..'))) ||
      [...hereIds].some((id) => new RegExp(`\\(\\s*${esc(id)}\\s*,\\s*['"\`]\\.\\.`).test(line))
    if (walksUp) hit(RULES.importMetaRoot)

    // A literal anchored on a real root: reading it, or naming it for a later read.
    const anchored = /\b(?:repoPath|commonRepoPath)\(|process\.cwd\(\)|\bresolve\(\s*['"`]/.test(line) ||
      new RegExp(`\\b${FS_CALL}\\(\\s*['"\`](?!/)`).test(line) ||
      new RegExp(`\\b(?:resolve|join)\\w*\\(\\s*(?:${[...realIds].map(esc).join('|')})\\b`).test(line)
    // A path VALUE compared in expect() is not a read.
    const reads = new RegExp(`\\b${FS_CALL}\\(`).test(line) || !/\bexpect\(/.test(line)
    if (anchored && reads) {
      if (literals.some((l) => /^(?:\.\/)?\.claude(?:\/|$)/.test(l))) hit(RULES.claudePath)
      else if (literals.some((l) => matchesIgnored(l, ignored))) hit(RULES.ignoredPath)
    }
    if (new RegExp(`\\b${FS_CALL}\\(\\s*['"\`](?:/|[A-Za-z]:\\\\)`).test(line) && !literals.some((l) => SYSTEM_DIRS.test(l))) {
      hit(RULES.absolutePath)
    }

    if (assigned) {
      const rhs = assigned[2]
      if (/import\.meta\.(?:url|dirname)/.test(rhs) && !literals.some((l) => /[A-Za-z]/.test(l))) hereIds.add(assigned[1])
      if (DERIVED.test(rhs) || realIdRe().test(rhs) || hereIds.has(assigned[1])) {
        if (!literals.some((l) => /\.\w+$/.test(l))) realIds.add(assigned[1]) // a file path is not a root
      }
    }
  })
  return findings
}

/**
 * Judge the whole set against the allowlist.
 * @param {Record<string, { rule: string }[]>} findingsByFile
 * @param {{ file: string, rules: string[], reason: string }[]} allowlist
 * @returns {{ offenders: string[], stale: string[], unjustified: string[] }}
 */
export function judge(findingsByFile, allowlist) {
  const unjustified = allowlist
    .filter((e) => typeof e.reason !== 'string' || e.reason.trim().length < 20 || !Array.isArray(e.rules) || e.rules.length === 0)
    .map((e) => e.file)
  const byFile = new Map(allowlist.map((e) => [e.file, new Set(e.rules)]))
  const offenders = []
  for (const [file, findings] of Object.entries(findingsByFile)) {
    const allowed = byFile.get(file) ?? new Set()
    for (const f of findings) if (!allowed.has(f.rule)) offenders.push(`${file}:${f.line} [${f.rule}] ${f.text}`)
  }
  const stale = []
  for (const e of allowlist) {
    const rules = new Set((findingsByFile[e.file] ?? []).map((f) => f.rule))
    for (const r of e.rules ?? []) if (!rules.has(r)) stale.push(`${e.file} [${r}]`)
  }
  return { offenders, stale, unjustified }
}
