// Pure decision core of the guard-health check.
//
// A guard that cannot fire is worse than a missing one: the rule COUNTS as
// enforced, so nobody looks again. Two live specimens on 25.07.2026 — the
// wait-time prep guard armed only for a shell this project barely uses, and
// scripts/pre-push-gate.mjs sitting in the tree while no hooks path pointed at
// it, so it could never run once. Neither was found by a check; both were found
// by chance.
//
// The cheapest reliable signal for "can it fire at all" is WIRING: an enforcer
// script that appears in no hook command and in no git hooks path is dead by
// construction, whatever its contents. The second is a TESTED pure core, the
// project's schema for making a guard's own logic trustworthy.
//
// Dormancy is allowed — but as a RECORDED verdict, never as silence. That is
// the same rule the corpus audit applies to a retired memory: a reader who
// knows the script must see that it was parked on purpose.
//
// Side-effect free; the wrapper (guard-health-guard.mjs) reads the tree and is
// fail-open.

/** Files that enforce something: guards, gates and hooks (never their cores). */
export const ENFORCER_RE = /^(?!.*-core\.)([a-z0-9-]+-(?:guard|gate|hook))\.mjs$/

/**
 * Enforcers that are deliberately not wired anywhere, each with the reason.
 * An entry here is a DECISION on the record; an empty reason is not accepted,
 * so "park it quietly" is not available as an escape.
 */
// It has emptied twice — 30.07.2026 and again 19.08.2026 — and each time the
// dormant guards had sat finished, tested and enforcing nothing because their
// hook line lives in `.claude/settings.json`, a protected path an unattended
// session cannot edit. The lesson: a guard the corpus KNOWS is dormant still does
// not guard, and the recorded reason is no substitute for the wiring. An entry
// must be removed in the same commit that adds its hook line.
export const INTENTIONALLY_DORMANT = {
  // commission-guard.mjs left this map on 18.08.2026, in the commit that added
  // its PreToolUse line ("Agent|Task|Bash|PowerShell") — the rule above, kept.
  // bundle-first-guard.mjs left it on 19.08.2026, the last of point 542's four:
  // its precondition was the real work — every open point in a bundle of
  // docs/work-packages.md — and the Stop line was added in the same commit that
  // deleted this entry.
  // Switched off 04.12.2026 by the Stop-hook simplification (user-approved,
  // attended session): measured over 14 days they were the two largest sources
  // of repeated turn-end rework rounds that guard no approval.
  'push-arrival-guard.mjs':
    'Switched off 04.12.2026: 299 Stop blocks in 14 days, up to 24 rounds in one turn; the push-after-every-commit rule stays, unenforced at turn end.',
  'retro-currency-guard.mjs':
    'Switched off 04.12.2026: 282 Stop blocks in 14 days, up to 38 rounds in one turn, for document bookkeeping only; refresh the retrospective by hand.',
}

/**
 * IS THIS ENFORCER WIRED, AND ON THE EVENT AND TOOLS IT NEEDS? PURE, over the
 * settings TEXT.
 *
 * The blunt question the map above answers from MEMORY, asked of the FACT
 * instead, and asked of the STRUCTURE rather than of the characters: the first
 * cut scanned the whole file for the basename, so a malformed settings file, a
 * name inside another guard's arguments, or the guard wired on the WRONG event
 * all read as armed (Sol, review of dd7fd78c). A guard that reports itself armed
 * while it refuses nothing is the failure this module exists for, and it is
 * worse coming from the guard's own mouth — so anything that does not parse, or
 * parses without the entry, is NOT wired.
 *
 * `event` narrows to one hook event (`PreToolUse`, `Stop`, …); `tools` demands
 * that the matchers of the entries wiring it together name every one of them, because a hook that never
 * sees the call that opens work refuses nothing either.
 */
export function isEnforcerWired(settingsText, name, { event = null, tools = [] } = {}) {
  const wanted = String(name ?? '').trim()
  if (!wanted) return false
  let parsed
  try {
    parsed = JSON.parse(String(settingsText ?? ''))
  } catch {
    return false
  }
  const hooks = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.hooks : null
  if (!hooks || typeof hooks !== 'object' || Array.isArray(hooks)) return false
  const events = event ? [event] : Object.keys(hooks)
  const needed = (Array.isArray(tools) ? tools : [tools]).map((t) => String(t)).filter(Boolean)
  const covered = new Set()
  for (const ev of events) {
    for (const entry of Array.isArray(hooks[ev]) ? hooks[ev] : []) {
      const names = (Array.isArray(entry?.hooks) ? entry.hooks : []).some((h) =>
        h?.type === 'command' && executedScriptRefs(h?.command).some((ref) => ref.split(/[/\\]/).pop() === wanted),
      )
      if (!names) continue
      if (needed.length === 0) return true
      for (const tool of needed) if (matcherCoversTool(entry?.matcher, tool)) covered.add(tool)
    }
  }
  return needed.length > 0 && needed.every((tool) => covered.has(tool))
}

/**
 * The script each shell segment EXECUTES — never one that is merely an ARGUMENT
 * (fourth review, finding 14: `node scripts/other-guard.mjs --config
 * scripts/commission-guard.mjs` reported the commission guard ARMED, the exact
 * failure the structural parse was installed to end). The rule: a command is
 * read segment by segment (`&&`, `||`, `;`, `|`, `&`, newline), and a segment
 * only counts when its command is Node and the path is Node's entry script —
 * never a later argument. Thus `echo scripts/x.mjs`, `git diff --
 * scripts/x.mjs`, and `node --check scripts/x.mjs` execute no guard.
 */
function executedScriptRefs(command) {
  const out = []
  for (const seg of String(command ?? '').split(/\n|&&|\|\||[;|&]/)) {
    const tokens = seg.match(/"(?:\\.|[^"])*"|'[^']*'|\S+/g) ?? []
    const unquote = (token) => String(token ?? '').replace(/^(['"])(.*)\1$/, '$2')
    let program = unquote(tokens.shift())
    // `exec node …` is the normal final line of a Git hook. `exec` replaces
    // the shell process; it does not make Node an argument. Reading only the
    // first token therefore called every such hook inert. Environment
    // assignments can precede the command for the same reason, and are skipped
    // only before the program — an assignment after `node` is an argument.
    while (program === 'exec' || /^[A-Za-z_][A-Za-z0-9_]*=/.test(program)) {
      program = unquote(tokens.shift())
    }
    if (!/(?:^|[/\\])node(?:\.exe)?$/i.test(program)) continue
    let entry = ''
    for (let i = 0; i < tokens.length; i += 1) {
      const token = unquote(tokens[i])
      if (token === '--check' || token === '-c' || token === '--eval' || token === '-e' || token === '--print' || token === '-p') {
        entry = ''
        break
      }
      if (token === '--require' || token === '-r' || token === '--import') {
        i += 1
        continue
      }
      if (token === '--') {
        entry = unquote(tokens[i + 1])
        break
      }
      if (token.startsWith('-')) continue
      entry = token
      break
    }
    const ref = entry.match(SCRIPT_REF_RE)?.[0]
    if (ref) out.push(ref)
  }
  return out
}

/** Whether one of the measured commands ACTUALLY executes this enforcer.
 *
 * The old audit searched one concatenated blob. A comment, a sample hook, or a
 * path used as another command's argument therefore armed a guard that could
 * never fire. The wrapper now supplies only commands from parsed settings and
 * recognized executable Git hooks; this final pure step still insists that the
 * file is Node's entry script in a shell segment. That deliberately excludes an
 * npm script which invokes it indirectly, a dispatcher which imports it, and a
 * `node -e`/`--eval` program which dynamically imports it: this reader cannot
 * prove that any of those paths reaches the enforcer. A future indirect wiring
 * must either become a direct invocation or extend this reader to measure that
 * shape. `wiredText` callers are kept compatible by passing its lines here, but
 * prose and comments prove nothing.
 */
export function enforcerWiredByCommands(commands, name) {
  const wanted = String(name ?? '').trim()
  if (!wanted) return false
  const rows = Array.isArray(commands) ? commands : []
  return rows.some((command) =>
    executedScriptRefs(command).some((ref) => ref.split(/[/\\]/).pop() === wanted),
  )
}

/**
 * DOES THIS MATCHER COVER THIS TOOL? The harness treats a PreToolUse matcher as
 * a full-string pattern per tool name, so it is judged HERE the same way — a
 * bare substring test read `SubAgent|TaskOutput|BashTool|PowerShellX` as
 * covering Agent/Task/Bash/PowerShell while it matches none of them (fourth
 * review, finding 15). `''` and `'*'` match every tool, as the harness does; a
 * matcher that is not a valid pattern covers NOTHING: the harness cannot
 * reliably fire it, and salvaging valid-looking alternatives would recreate a
 * false ARMED report.
 */
function matcherCoversTool(matcher, tool) {
  const m = String(matcher ?? '').trim()
  if (m === '' || m === '*') return true
  const t = String(tool ?? '')
  try {
    return new RegExp(`^(?:${m})$`).test(t)
  } catch {
    return false
  }
}

/**
 * Enforcers known to lack a tested decision core, recorded 25.07.2026. This is
 * a RATCHET, not an amnesty: existing debt does not block a turn — a guard that
 * fires on every turn end trains the reader to skip it, and skipped is dead —
 * but a NEW enforcer without a test does, so the list can only shrink. Remove a
 * name here the moment its core gains a test.
 *
 * All of these hang off the batch-lock/singleton and dashboard-state modules,
 * which carry real decision logic and no tests; that is the actual debt.
 */
export const KNOWN_UNTESTED = new Set([
  'batch-progress-guard.mjs',
  'batch-resume-hook.mjs',
  'dashboard-reminder-hook.mjs',
  'lock-heartbeat-hook.mjs',
  'lock-release-hook.mjs',
  'prep-arm-hook.mjs',
  // prep-guard.mjs left the list on 07.08.2026: registering it with the guard
  // preflight (point 437 E) required its decision to be a pure core, so it got
  // one — prep-guard-core.mjs, with a test. The list only ever shrinks.
])

// ---------------------------------------------------------------------------
// CAN IT FIRE FROM ANY WORKING DIRECTORY? (point 438)
//
// The second way a wired guard turns out to be no guard: every project hook was
// wired RELATIVELY (`node scripts/x.mjs`), so a session whose cwd is not the
// repo root lost the WHOLE chain to a non-blocking `Cannot find module` —
// silently, because a hook error produces no notice. Measured over 46
// transcripts (06.–29.07.2026): one session 99 failures against 11 hits, three
// more between 44/51 and 12/81. The failing cwds were the memory directory,
// `hoa/local`, `~/.claude` and a second checkout. THE PROOF OF CAUSE: the two
// user-scope hooks are wired absolutely and never failed once.
//
// It is worse than a missing hook, because a guard signals a block through
// stdout JSON with EXIT 0 — a crashed guard exits 1, which the harness reads as
// "no objection". The veto is not delayed, it is LOST: a crashed closing-guard
// would have let a version tag through.
//
// The check is deliberately structural, not textual: it judges the hook COMMANDS
// out of `.claude/settings.json`, one row each, never the concatenated wiring
// blob. The hooks in `scripts/git-hooks/` (pre-commit, pre-push, commit-msg) are
// relative ON PURPOSE (git always runs a hook from the repo root), so a blob-wide
// grep would accuse three correct files. They are excluded by construction: they are not in this
// input at all.
// ---------------------------------------------------------------------------

/**
 * A `scripts/…/<name>.mjs` path token as a hook command spells it, prefix
 * included. NESTED on purpose: a one-level pattern read `scripts/verify/x.mjs`
 * as no script reference at all and cleared it — a false clearance is the one
 * failure this check may not have (four-eyes review 07.08.2026).
 */
const SCRIPT_REF_SRC = String.raw`[^\s"']*scripts[/\\](?:[A-Za-z0-9._-]+[/\\])*[A-Za-z0-9._-]+\.mjs`
const SCRIPT_REF_RE = new RegExp(SCRIPT_REF_SRC, 'g')
/** The same token WITH the quotes around it, so a rewrite can replace them. */
const QUOTED_SCRIPT_REF_RE = new RegExp(String.raw`(['"]?)(${SCRIPT_REF_SRC})\1`, 'g')

/**
 * A script path the node bootstrap resolves against the env var itself, i.e. the
 * one place a relative-LOOKING string is genuinely anchored. Matched per
 * occurrence and by SHAPE — the env var, an optional quoted `|| '…'` default, then the
 * path as the next argument. Both loosenings were measured false clearances: a
 * whole-command substring test cleared every other ref on the line, so
 * `node -e "<bootstrap>" && node scripts/b-guard.mjs` passed with its second
 * guard dead, and a mere proximity window still cleared a quoted ref a few
 * characters after any mention of the variable. A bootstrap written in some
 * other shape is ACCUSED — that is deliberate: a false accusation is visible and
 * costs a rewrite, a false clearance is invisible and costs the guard.
 */
const BOOTSTRAP_REF_RE = new RegExp(
  String.raw`process\.env\.CLAUDE_PROJECT_DIR\s*(?:\|\|\s*(?:'[^']*'|"[^"]*"))?\s*,\s*['"](${SCRIPT_REF_SRC})['"]`,
  'g',
)

/**
 * How a single path token resolves:
 *   'project-dir'  anchored on $CLAUDE_PROJECT_DIR (POSIX, braced, %VAR% for cmd,
 *                  or `${CLAUDE_PROJECT_DIR:-/abs}` with an absolute default)
 *   'absolute'     a full path — it fires, but binds this committed file to one
 *                  checkout, so it is the last resort, never the goal
 *   'relative'     resolved against the cwd, i.e. against luck
 */
export function refAnchoring(ref) {
  const text = String(ref ?? '')
  // The braces must MATCH: `"${CLAUDE_PROJECT_DIR/scripts/x.mjs"` is a bad
  // substitution at runtime, and an independently optional `{`/`}` cleared it.
  if (/^(\$CLAUDE_PROJECT_DIR|\$\{CLAUDE_PROJECT_DIR\}|%CLAUDE_PROJECT_DIR%)[/\\]/.test(text)) return 'project-dir'
  // A DEFAULTED form counts ONLY when its default is itself ABSOLUTE:
  // `${CLAUDE_PROJECT_DIR:-/srv/hoa}/scripts/x.mjs` fires from any cwd whether
  // the variable is set or not, which is this function's whole contract.
  // `:-.` does NOT qualify and `:-` (empty) least of all — the first is
  // cwd-relative when the variable is unset, the second expands to the already
  // rejected `/scripts/x.mjs`. I first accepted any default on the argument that
  // it is "never worse than the bare form"; Sol's re-review of 044ec3dd showed
  // that misses the point — the contract is ANY working directory, not "no worse
  // than the other broken one", and the test then merely pinned the
  // misclassification. A `:-.` line is an unfinished rollout line and belongs in
  // RELATIVE_WIRING_ROLLOUT, where it is visible, not silently blessed here.
  if (/^\$\{CLAUDE_PROJECT_DIR:-[/\\][^}]*\}[/\\]/.test(text)) return 'project-dir'
  if (/^([A-Za-z]:[/\\]|[/\\])/.test(text)) return 'absolute'
  return 'relative'
}

/**
 * Judge a whole command, ref by ref. A path the node bootstrap resolves from
 * `process.env.CLAUDE_PROJECT_DIR` is anchored however relative it looks — that
 * is the shell-agnostic form kept in reserve for a shell that does not expand
 * `$VAR`, and it must not be accused for the string it necessarily contains.
 * Every OTHER ref on the same line is still judged on its own.
 */
export function commandAnchoring(command) {
  const text = String(command ?? '')
  const found = [...text.matchAll(SCRIPT_REF_RE)].map((m) => ({ ref: m[0], at: m.index }))
  if (found.length === 0) return { refs: [], relative: [], anchored: true, kind: 'no-script' }

  const bootstrapped = new Set()
  for (const m of text.matchAll(BOOTSTRAP_REF_RE)) bootstrapped.add(m.index + m[0].indexOf(m[1]))

  // SINGLE QUOTES SUPPRESS THE EXPANSION. `node '$CLAUDE_PROJECT_DIR/scripts/x.mjs'`
  // reaches node as that literal string and dies from every cwd, so the form
  // that LOOKS most anchored is the one that fires nowhere.
  const quotedLiteral = (f) => text.charAt(f.at - 1) === "'" && f.ref.startsWith('$')
  const kinds = found.map((f) =>
    bootstrapped.has(f.at) ? 'bootstrap' : quotedLiteral(f) ? 'relative' : refAnchoring(f.ref),
  )
  const relative = found.filter((_, i) => kinds[i] === 'relative').map((f) => f.ref)
  return { refs: found.map((f) => f.ref), relative, anchored: relative.length === 0, kind: kinds[0] }
}

/**
 * Rewrite a relatively wired command into the anchored form, for the rollout.
 * The replacement REPLACES whatever quoting was there rather than nesting inside
 * it: wrapping a double-quoted ref again produced `""$CLAUDE_PROJECT_DIR/…""`,
 * an unquoted expansion between two empty strings, and keeping SINGLE quotes
 * produced a line no shell expands at all — a handed-over dead hook, which is
 * the worst thing a repair suggestion can be.
 */
export function anchorCommand(command) {
  const text = String(command ?? '')
  const bootstrapped = new Set()
  for (const m of text.matchAll(BOOTSTRAP_REF_RE)) bootstrapped.add(m.index + m[0].indexOf(m[1]))
  return text.replace(QUOTED_SCRIPT_REF_RE, (whole, quote, ref, at) => {
    if (bootstrapped.has(at + quote.length) || refAnchoring(ref) !== 'relative') return whole
    return `"$CLAUDE_PROJECT_DIR/${ref.replace(/\\/g, '/')}"`
  })
}

/**
 * The hooks still wired relatively, as a RECORDED, SHRINKING list.
 *
 * Why a list at all: rewiring lives in `.claude/settings.json`, a protected path
 * that only an attended session may edit, and the rollout is staged on purpose —
 * ONE harmless high-frequency hook first (`lock-heartbeat-hook`), verified in a
 * NEW session from a non-root cwd, and only then the rest. Never all at once: a
 * failed expansion would disable all of them silently, which is the very failure this
 * point exists to end. A guard that blocked the whole chain the moment the check
 * landed would have trapped the headless batch on an edit it is not allowed to
 * make.
 *
 * So this is the same idiom as INTENTIONALLY_DORMANT above, and it carries the
 * same ratchet: a hook NOT in this list must be anchored, and an entry that is
 * no longer relative is itself a finding — it must be removed in the commit that
 * rewires it, so the record can never outlive the state it describes.
 */
export const RELATIVE_WIRING_ROLLOUT = {
  reason:
    'Staged rollout of point 438: `.claude/settings.json` is a protected path, so each line is rewired by an ' +
    'attended session — the pilot (lock-heartbeat-hook) first, verified in a new session started outside the ' +
    'repo root, then the rest. Remove a name here in the SAME commit that anchors its hook line.',
  scripts: [
    'batch-progress-guard.mjs',
    'batch-resume-hook.mjs',
    'board-first-guard.mjs',
    'branch-hygiene-guard.mjs',
    'ci-status-guard.mjs',
    'closing-guard.mjs',
    'container-ask-guard.mjs',
    'criticality-review-guard.mjs',
    'dashboard-card-topic-guard.mjs',
    'dashboard-conciseness-guard.mjs',
    'dashboard-guard.mjs',
    'dashboard-integrity-guard.mjs',
    'dashboard-reminder-hook.mjs',
    'dashboard-sync.mjs',
    'decision-card-guard.mjs',
    'doc-budget-guard.mjs',
    'findings-guard.mjs',
    'firewall-guard.mjs',
    'guard-health-guard.mjs',
    'guide-brevity-guard.mjs',
    'lock-heartbeat-hook.mjs',
    'lock-release-hook.mjs',
    'mechanism-review-guard.mjs',
    'model-guard.mjs',
    'prep-arm-hook.mjs',
    'prep-guard.mjs',
    'queue-order-guard.mjs',
    'render-verify-guard.mjs',
    // Wired 17.08.2026 as `${CLAUDE_PROJECT_DIR:-.}/scripts/rule-echo-guard.mjs`.
    // The default makes it fire from the repo root when the variable is unset,
    // which is better than the bare form but still not "from ANY cwd" — so it is
    // an unfinished rollout line like the rest, recorded rather than blessed.
    'rule-echo-guard.mjs',
    'rule-review-guard.mjs',
    'tasks-archive-guard.mjs',
    'tasks-spec-guard.mjs',
    'timestamp-guard.mjs',
    'worktree-reminder.mjs',
  ],
}

/** The script a hook command runs, for naming it in a finding. */
function scriptOf(ref) {
  const m = /([A-Za-z0-9._-]+\.mjs)$/.exec(String(ref ?? ''))
  return m ? m[1] : String(ref ?? '')
}

/**
 * Judge the ANCHORING of the wired project hooks.
 *
 *   hookCommands  [{ event, matcher, command }] out of `.claude/settings.json`.
 *                 null/undefined means "not measured" — an unreadable settings
 *                 file is a measurement failure, never a finding (fail-open).
 *   rollout       override for RELATIVE_WIRING_ROLLOUT (tests inject their own)
 */
export function auditHookAnchoring({ hookCommands = null, rollout = RELATIVE_WIRING_ROLLOUT } = {}) {
  const violations = []
  if (!Array.isArray(hookCommands) || hookCommands.length === 0) return violations
  const recorded = new Set(Array.isArray(rollout?.scripts) ? rollout.scripts : [])
  const stillRelative = new Set()

  for (const row of hookCommands) {
    const command = String(row?.command ?? '')
    const where = row?.event ? `${row.event}${row.matcher ? `(${row.matcher})` : ''}` : 'hook'
    const { relative } = commandAnchoring(command)
    for (const ref of relative) {
      const script = scriptOf(ref)
      stillRelative.add(script)
      if (recorded.has(script)) continue
      violations.push({
        kind: 'relative-hook-wiring',
        script,
        detail:
          `${where} ruft \`${command}\` mit einem cwd-relativen Pfad auf. Eine Sitzung, deren Arbeitsverzeichnis ` +
          'nicht die Repo-Wurzel ist, bekommt dafür ein nicht-blockierendes `Cannot find module` — der Hook ist ' +
          `still tot und die Regel gilt trotzdem als abgesichert. Anker setzen: \`${anchorCommand(command)}\`.`,
      })
    }
  }

  for (const script of recorded) {
    if (stillRelative.has(script)) continue
    violations.push({
      kind: 'stale-relative-record',
      script,
      detail:
        `${script} steht in RELATIVE_WIRING_ROLLOUT, ist aber nicht mehr relativ verdrahtet — der Eintrag ` +
        'gehört in denselben Commit wie die Anker-Zeile entfernt, sonst behauptet die Liste weiter eine ' +
        'Baustelle, die es nicht gibt.',
    })
  }

  return violations
}

/**
 * Judge the health of the enforcer set.
 *
 * Inputs (all plain data, so the whole thing is testable without a filesystem):
 *   files        every filename in scripts/
 *   sources      { filename: text } for the enforcers, so the core a wrapper
 *                actually IMPORTS can be read rather than guessed from its name
 *   wiredText    concatenated text of everything that can INVOKE an enforcer —
 *                compatibility input, parsed line-by-line as commands
 *   wiringCommands commands measured structurally from parsed settings and
 *                recognized executable Git hooks (preferred)
 *   hookCommands the settings' hook rows, structured — the ANCHORING check needs
 *                to know which line came from where, which the blob cannot say
 *   dormant, knownUntested, rollout  overrides for INTENTIONALLY_DORMANT,
 *                KNOWN_UNTESTED and RELATIVE_WIRING_ROLLOUT (tests inject their own)
 *
 * Returns { ok, violations: [{ kind, script, detail }], report }.
 */
export function auditGuardHealth({
  files = [],
  sources = {},
  wiredText = '',
  wiringCommands = null,
  hookCommands = null,
  dormant = INTENTIONALLY_DORMANT,
  knownUntested = KNOWN_UNTESTED,
  rollout = RELATIVE_WIRING_ROLLOUT,
} = {}) {
  const all = Array.isArray(files) ? files : []
  const names = all.filter((f) => ENFORCER_RE.test(f))
  const text = String(wiredText ?? '')
  const commands = Array.isArray(wiringCommands) ? wiringCommands : text.split(/\r?\n/)
  const violations = []
  const report = []

  for (const file of names.sort()) {
    // Wired = something that can actually run it names it. Matching the file
    // name (not the base) keeps `foo-guard.mjs` from being satisfied by a
    // mention of `foo-guard-core.mjs`.
    const wired = enforcerWiredByCommands(commands, file)
    // Which local modules does this wrapper import? Any one counts as its core
    // here; testedness then asks whether one of them has a test. Guessing the core
    // from the wrapper's NAME produced false accusations — retro-currency-guard
    // imports retro-core, which is thoroughly tested, and a name-based rule
    // called it untested. A guard that cries wolf trains the reader to skip it.
    const imported = localImports(sources[file])
    const core = imported.length > 0
    // Tested if any imported module has a test, OR a test carries the wrapper's
    // own name (timestamp-guard.test.mjs covers timestamp-guard-core.mjs).
    const tested =
      imported.some((m) => all.includes(`${m.replace(/\.mjs$/, '')}.test.mjs`)) ||
      all.includes(`${file.replace(/\.mjs$/, '')}.test.mjs`)
    const reason = Object.prototype.hasOwnProperty.call(dormant, file) ? String(dormant[file] ?? '') : null

    report.push({ script: file, wired, core, tested, imports: imported, dormant: reason !== null })

    // THE RECORD MUST NOT OUTLIVE THE DORMANCY (four-eyes review 30.07.2026).
    // Before that review a dormant entry was read ONLY while the guard was unwired, so a
    // guard that got its hook line and kept its entry produced no violation at
    // all: the map went on claiming an enforcer was inert while it enforced, and
    // a reader who checks the map before trusting a rule is told the opposite of
    // the truth. The convention "remove the entry in the same commit that adds
    // the hook line" is now the mechanism rather than a sentence somebody has to
    // obey.
    if (wired && reason !== null) {
      violations.push({
        kind: 'dormant-but-wired',
        script: file,
        detail:
          `${file} ist VERDRAHTET, steht aber weiterhin in INTENTIONALLY_DORMANT ("${firstSentence(reason)}") — ` +
          'die Karte behauptet, der Durchsetzer schlafe, während er durchsetzt. Den Eintrag entfernen ' +
          '(er gehört in denselben Commit wie die Hook-Zeile), oder die Hook-Zeile zurücknehmen.',
      })
    }

    if (!wired) {
      if (reason === null) {
        violations.push({
          kind: 'cannot-fire',
          script: file,
          detail:
            `${file} wird von nichts aufgerufen — weder aus den Hook-Einstellungen noch aus einem aktiven ` +
            'Git-Hook. Es KANN nie auslösen, die Regel gilt aber als abgesichert. Verdrahten, oder mit ' +
            'Begründung in INTENTIONALLY_DORMANT eintragen.',
        })
      } else if (!reason.trim()) {
        violations.push({
          kind: 'dormant-without-reason',
          script: file,
          detail: `${file} steht als absichtlich schlafend, aber ohne Begründung — eine Ausnahme ohne Grund ist keine.`,
        })
      }
    }

    // Only judge testedness where a source was actually supplied; otherwise the
    // finding would report the reader's blind spot as the guard's defect. And
    // only for enforcers outside the recorded debt list — see KNOWN_UNTESTED.
    if (sources[file] !== undefined && !tested && reason === null && !knownUntested.has(file)) {
      violations.push({
        kind: core ? 'untested-core' : 'no-core',
        script: file,
        detail: core
          ? `${file} importiert ${imported.join(', ')}, aber davon hat kein Modul einen Test — ` +
            'die Entscheidungslogik des Durchsetzers ist selbst ungeprüft.'
          : `${file} hat gar keinen reinen Kern (kein lokaler Import) — seine Entscheidung ist nicht ` +
            'testbar. Projektschema: reiner Kern + Vitest + fail-open-Wrapper.',
      })
    }
  }

  violations.push(...auditHookAnchoring({ hookCommands, rollout }))

  return { ok: violations.length === 0, violations, report }
}

/** The head of a dormancy reason, so the finding quotes it without reprinting it. */
function firstSentence(reason, maxChars = 90) {
  const text = String(reason ?? '').trim()
  const stop = text.search(/[.:—]\s/)
  const head = stop > 0 ? text.slice(0, stop) : text
  return head.length > maxChars ? `${head.slice(0, maxChars - 1)}…` : head
}

/** Local `./x.mjs` modules a source imports (never its own core-less builtins). */
function localImports(source) {
  const out = []
  for (const m of String(source ?? '').matchAll(/from\s+'\.\/([a-z0-9-]+\.mjs)'/g)) {
    if (!out.includes(m[1])) out.push(m[1])
  }
  return out
}

/** Render the audit as the guard's block message. */
export function formatGuardHealth(violations) {
  if (!violations.length) return ''
  return [
    `WÄCHTER-GESUNDHEIT: ${violations.length} Befund(e).`,
    ...violations.map((v) => `  · [${v.kind}] ${v.detail}`),
    '',
    'Ein Wächter, der nie auslösen kann, ist so kaputt wie einer, der immer auslöst —',
    'nur schlimmer, weil die Regel als abgesichert gilt und niemand mehr nachsieht.',
    'Prüfen mit: node scripts/guard-health-guard.mjs --status',
    ...(violations.some((v) => v.kind === 'relative-hook-wiring' || v.kind === 'stale-relative-record')
      ? ['Verdrahtung im Detail:  node scripts/guard-health-guard.mjs --wiring']
      : []),
  ].join('\n')
}
