// THE AUTHORING LANES' WRAPPER, decided (point 667). Pure half. rule:model-policy@0c63d429
//
// One command for every lane with an authoring path (`--lane <role>`): the lane record
// (scripts/model-lanes.mjs) supplies the model, the id, the runtime and the trailer, and
// ONE runtime dispatch (`authoringRuntime`) picks the codex or the claude command line.
//
// `scripts/cross-review.mjs` and `scripts/ask-lane.mjs` send the cross lane work it may
// only READ. This lane sends it work it WRITES: a point, on its own branch, in its
// own worktree, committed step by step. At offload it also runs the feature-worktree
// suites. The main chain reviews it, judges the picture and lands it — CLAUDE.md §6's cross-vendor review, never by an
// author of the range, which keeps two vendors on a point wherever both are
// reachable and lets neither review itself (the outage fallback in lane-routing-core is the named exception).
//
// TWO THINGS ARE DIFFERENT FROM THE READ-ONLY PATHS, and both are load-bearing:
//
// 1. THE SANDBOX IS OFF, and it has to be. Measured 13.08.2026 (and again on
//    every earlier cross-lane path): this container cannot create unprivileged user
//    namespaces, so codex's bubblewrap launcher dies before ANY command of the
//    model's runs — `codex sandbox read-only -- echo hi` prints the bwrap error
//    and nothing else. A read-only reviewer works around it by having the
//    artefact FED to it; an author that cannot run `git commit` cannot author.
//    So the run uses `--dangerously-bypass-approvals-and-sandbox`, whose own
//    documentation names the condition we are in: "intended solely for running
//    in environments that are externally sandboxed". The container is that
//    sandbox. What this file can still control, it does — see `childEnv` and
//    `readinessProblems` — and what it cannot is written down rather than
//    implied: inside this container the run has the filesystem access the
//    session itself has.
//
// 2. NOTHING IS TAKEN ON TRUST AFTERWARDS. The read-only paths refuse to record
//    an answer nobody gave; this one refuses to report work nobody did. What
//    DELIVERS is what is IN GIT — the commits that appeared, their trailers, the
//    tree left behind. The run's own account (its GATES line) can only mark the
//    run unclean, never make it clean (`judgeAuthoring`).
//
// Side-effect free: the spawn, the git work and the push belong to
// scripts/author-delegate.mjs. Pinned by author-delegate-core.test.mjs.

import { CROSS, MAIN, eligibleReviewers, executionTarget, lane, trailerFor } from './model-lanes.mjs'
import { classifyTrailer, modelNamesIn } from './model-guard-core.mjs'
import { sameModel } from './mechanism-review-core.mjs'
import { charStripped, classifyOutcome, rawFieldValue, stripDecoration } from './cross-review-core.mjs'

/** The lanes this command can commission as authors. The main chain authors in its own
 *  session and has no commissioning path here. */
export const AUTHOR_ROLES = Object.freeze(['cross', 'scarce'])

/** The lane commissioned when nothing names one and the routing names no authoring lane. */
export const DEFAULT_AUTHOR_ROLE = CROSS.role

/** The trailer every commit of a lane carries — read from the lane record, so the
 *  `commit-msg` gate and the serving-model tripwire both accept it. */
export function authorTrailer(role = DEFAULT_AUTHOR_ROLE) {
  return `Co-Authored-By: ${trailerFor(role)}`
}

const CROSS_TRAILER = authorTrailer(CROSS.role)

const AUTHOR_COMPLETION_SUBJECT = 'Complete the authored changes'

/**
 * Build the two messages the wrapper is allowed to create.
 *
 * An interim message says, in both machine-readable halves, that the pushed
 * tree is only a durable checkpoint. A final message is deliberately incapable
 * of carrying either half: it is created only after the author process has
 * exited cleanly and its report accounts for all three required gates.
 *
 * THE TRAILER IS THE LANE'S, NOT THIS FILE'S: every lane drives the same wrapper, so a
 * hard-coded cross-lane trailer would sign the scarce lane's checkpoints as the cross
 * lane's — and that trailer is the only machine-readable record of who authored a commit.
 */
export function authorCommitMessage({ subject = '', rescue = '', final = false, trailer = CROSS_TRAILER } = {}) {
  const oneLine = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim()
  const plainSubject = oneLine(subject)
    .replace(/\[(?:skip ci|ci skip|no ci|skip actions|actions skip)\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  const heading = plainSubject || (final ? AUTHOR_COMPLETION_SUBJECT : 'Checkpoint authoring work')
  const signature = String(trailer || CROSS_TRAILER)
  if (final) return `${heading}\n\n${signature}`
  const reason = oneLine(rescue) || 'the authoring run is still in progress'
  return `${heading} [skip ci]\n\nRescue: ${reason}\n${signature}`
}

/** A completion message exists only for a run the existing judge found clean. */
export function authorCompletionMessage(judged = {}, trailer = CROSS_TRAILER) {
  return judged?.clean === true ? authorCommitMessage({ final: true, trailer }) : null
}

/** Why a child-authored checkpoint is not safe for an interim push. */
export function interimCommitProblem(commit = {}) {
  const subject = String(commit?.subject ?? '')
  const rescue = String(commit?.rescue ?? '').trim()
  if (!/\[skip ci\]/i.test(subject)) return 'its subject does not carry [skip ci]'
  if (!rescue) return 'it does not carry a Rescue reason'
  return ''
}

/** An authoring run may take longer than a review: it builds and tests. */
export const AUTHOR_TIMEOUT_MS = 60 * 60_000

/**
 * How often the WRAPPER pushes while the run is still going (cross-vendor review
 * of point 667, P2).
 *
 * CLAUDE.md §6 demands a push after every commit, and the child cannot give one:
 * pushing needs a credential, and handing a credential to a sandbox-less run is
 * a worse trade than the delay. So the wrapper pushes on this interval instead —
 * a commit is durable within two minutes of being made rather than at the end of
 * an hour-long run. It is a fast-forward of a branch only this run is writing,
 * so it cannot collide with the work in progress.
 *
 * THIS IS A RESIDUAL, NOT COMPLIANCE (third cross-vendor round). The rule says
 * immediately; this says within two minutes, and a container that dies inside
 * that window loses exactly what the rule protects. It is the smallest gap the
 * trade allows, and it is named rather than counted as a rule kept.
 */
export const PUSH_INTERVAL_MS = 2 * 60_000

/** How long ONE push may take before it is given up on. The interim push runs on
 *  the same event loop as the run's kill timer, so an unbounded one would block
 *  the bound (second cross-vendor round). */
export const PUSH_TIMEOUT_MS = 60_000

/** How long the ONE final, fast-gated push may take. It runs after the author's
 *  child has closed, so it blocks no kill timer, and it must be able to outlast
 *  `scripts/git-hooks/pre-push` — build, lint and the unit suite, measured at
 *  3 min 20 s on 04.09.2026 while an author was working beside it. The 60 s
 *  bound of the checkpoint push turned that gate into a guaranteed SIGKILL. */
export const FINAL_PUSH_TIMEOUT_MS = 15 * 60_000

/** After SIGTERM, how long the run gets to exit before it is SIGKILLed — and
 *  after that, how long its pipes get to close before the wrapper stops waiting.
 *  A timeout that only asks politely is not a bound: a child ignoring SIGTERM,
 *  or a grandchild holding the pipes open, left the promise waiting for ever
 *  (second cross-vendor round). */
export const KILL_GRACE_MS = 20_000

/**
 * The environment the authoring child gets: this one MINUS anything that reads
 * like a credential.
 *
 * HYGIENE, NOT CONTAINMENT — and the difference matters enough to write down
 * (cross-vendor review of point 667, P0). With the sandbox off, the run has this
 * session's filesystem access: it can read `.secrets/`, use a credential helper
 * and push. Removing the variables does not prevent that, and a claim that it
 * did would be false. What it does buy is that nothing leaks by ACCIDENT — a
 * token in the environment is spent by any command that happens to look there,
 * a token in a file is spent only by a run that goes for it deliberately.
 *
 * Fails towards dropping: an unknown variable that merely LOOKS like a secret
 * costs nothing to remove, while one wrongly kept is the whole risk. The
 * segments are matched WHOLE, so `GIT_AUTHOR_NAME` survives while `SSH_AUTH_SOCK`
 * does not.
 */
const SENSITIVE_ENV =
  /(?:^|_)(TOKENS?|SECRETS?|PASSWORDS?|PASSWD|CREDENTIALS?|PAT|KEYS?|AUTH|ASKPASS|COOKIE|SESSION|JWT)(?:_|$)|API_?KEYS?|DATABASE_URL|CONNECTION_STRING|PGPASS|PGSERVICEFILE|NETRC|KUBECONFIG|_PWD$/i

/**
 * …and the whole `GIT_CONFIG_*` family goes together, whatever it is called.
 *
 * `GIT_CONFIG_KEY_0` matches the rule above and `GIT_CONFIG_COUNT` does not, so
 * filtering name by name left git a COUNT with no KEY — a malformed tuple that
 * makes every git command in the run fail (second cross-vendor round). They are
 * also configuration injected from the environment, which a run in an isolated
 * worktree has no business inheriting: the fixture suites drop them for exactly
 * that reason.
 */
const GIT_CONFIG_ENV = /^GIT_CONFIG/i

/** Is this variable withheld from the authoring child? */
export function isWithheldEnv(key) {
  const name = String(key ?? '')
  return SENSITIVE_ENV.test(name) || GIT_CONFIG_ENV.test(name)
}

export function childEnv(env = {}) {
  const out = {}
  for (const [key, value] of Object.entries(env ?? {})) {
    if (!isWithheldEnv(key)) out[key] = value
  }
  return out
}

/** The names `childEnv` removed, so the run can SAY what it withheld. */
export function withheldEnvNames(env = {}) {
  return Object.keys(env ?? {}).filter(isWithheldEnv).sort()
}

/**
 * The `codex exec` command line for an AUTHORING run of a codex-runtime lane.
 *
 * Same shape as the review path's `codexArgs`, with the two differences the lane
 * needs: the sandbox is bypassed (see the header) and the working root is the
 * POINT'S WORKTREE, so every relative path the model uses lands there. Model id and
 * reasoning effort come from the lane record, never from the caller.
 */
export function authoringCodexArgs({ role = CROSS.role, cwd = '', outputFile = '', prompt = '' } = {}) {
  const target = executionTarget(role)
  const args = [
    'exec',
    '--color',
    'never',
    '--dangerously-bypass-approvals-and-sandbox',
    '-m',
    String(target.id),
    '-c',
    `model_reasoning_effort=${String(lane(role).reasoningEffort)}`,
  ]
  if (cwd) args.push('-C', String(cwd))
  if (outputFile) args.push('-o', String(outputFile))
  args.push(String(prompt))
  return args
}

/**
 * May this run start at all? Returns the refusals, empty when it may.
 *
 * The checks are the ones whose absence is unrecoverable rather than merely
 * annoying. Authoring straight onto `main`, or into the main checkout, would put
 * an unreviewed model's commits on the deployed branch — and a dirty tree makes
 * "what did the author write" unanswerable afterwards, which is the question every
 * check below it depends on.
 */
export function readinessProblems({
  branch = '',
  worktree = '',
  mainCheckout = '',
  dirty = '',
  point = '',
  authorName = CROSS.displayName,
} = {}) {
  const problems = []
  const b = String(branch ?? '').trim()
  // THE RULE IS `feat/<point>-<slug>`, SO THAT IS WHAT IS CHECKED. Listing `main`
  // and `HEAD` by name let `master`, `release` and `gh-pages` through (third
  // round); a bare `feat/` prefix then let a run for one point commit onto
  // ANOTHER point's branch (fifth round), which is how work lands under a number
  // that never asked for it.
  const n = String(point ?? '').trim()
  const wanted = n ? new RegExp(`^feat/${n}-.+`) : /^feat\/.+-.+/
  if (!b) problems.push('the branch could not be read — refusing to author into an unknown ref')
  else if (!wanted.test(b)) {
    problems.push(
      `the branch is \`${b}\` — point ${n || '<N>'} is authored on its own \`feat/${n || '<point>'}-<slug>\` branch`,
    )
  }
  const tree = String(worktree ?? '').replace(/[/\\]+$/, '')
  const main = String(mainCheckout ?? '').replace(/[/\\]+$/, '')
  if (!tree) problems.push('no worktree path was given')
  else if (main && tree === main) {
    problems.push('this is the MAIN checkout — the lane authors in an isolated worktree, never here')
  }
  if (String(dirty ?? '').trim()) {
    problems.push(`the tree already has uncommitted changes — what ${authorName} then wrote could not be told apart from them`)
  }
  return problems
}

/** The house rules the authoring prompt states, one per line, for a lane's
 *  trailer. HOUSE_RULES (the default-trailer copy) is exported so the test pins
 *  them: a rule that quietly falls out of the prompt is a rule the lane stops
 *  following, and nothing else would notice. */
const houseRulesFor = (trailer = CROSS_TRAILER, offloadWork = false) => Object.freeze([
  `Every commit ends with the trailer \`${trailer}\` — it is the ONLY machine-readable`,
  '  record of who authored it, and a commit without it is REFUSED by a git hook.',
  'COMMIT AT EVERY SELF-CONTAINED STEP, not at the end. An uncommitted tree is the one state',
  '  nothing can rescue: if this run is killed, only what is committed survives.',
  'Every commit YOU make is an INTERIM rescue: put `[skip ci]` in its SUBJECT and add a',
  '  `Rescue: <what you are in the middle of>` trailer. The wrapper alone writes the FINAL',
  '  unskipped completion commit, after your process exits cleanly and reports all gates green.',
  'Commit messages describe the CHANGE ITSELF, never the point number, and are written in English.',
  'Do NOT push, do NOT merge, do NOT create or move a tag, and do NOT touch TASKS.md,',
  '  the dashboard, .claude/settings.json or the git hooks. The branch is pushed FOR you,',
  '  every two minutes and again when you finish — which is exactly why committing each',
  '  step as you go is what makes it durable.',
  'Do NOT change branch, and do not leave the worktree you were started in. What you commit',
  '  elsewhere cannot be attributed to this point, and the run is reported as having failed.',
  'Add or extend a test for everything you build, in the layer that can assert it:',
  ...(offloadWork
    ? [
        '  Vitest (jsdom, `npm run test:unit`) for logic, state and pure functions.',
        'Run the covering browser tier suites required by the changed behavior in this feature',
        '  worktree. Use scripts/verify/tiers.mjs and follow CLAUDE.md §7.2 for red runs and SUSPECT retries.',
        'Collect test, CI and picture evidence paths and prepare the board update text.',
        '  When a run is red, diagnose it. Return a compact result for each assignment with',
        '  the available evidence paths and the board draft before the closing three lines.',
        'The main chain keeps the bundle LARGE on main, the picture verdict, landing and board publication.',
      ]
    : [
        '  Vitest (jsdom, `npm run test:unit`) for logic, state and pure functions; the browser',
        '  suites are NOT yours to run.',
      ]),
  'Before you finish: `npm run test:unit`, `npm run build` and `npm run lint` must all be green.',
  '  Report their real result — a gate you did not run is reported as not run, never as green.',
  'Where the brief is insufficient or contradicts the code, STOP and say what is missing.',
  '  A guessed spec costs a rebuild, which is more expensive than the question.',
])

export const HOUSE_RULES = houseRulesFor()

/**
 * The prompt an authoring run is given.
 *
 * It carries the BRIEF rather than a reading assignment (point 365): the work
 * order and design.md whole are ~108k tokens, the brief ~1.8k, and the whole
 * saving of this lane would be spent on reading if it were not handed over.
 *
 * `findings` turns the same prompt into the SECOND leg of the loop — the reviewer has
 * reviewed, and these are the findings to answer. That is where the four eyes
 * actually close, so it is the same command rather than a separate one.
 */
export function buildAuthoringPrompt({
  point = '',
  brief = '',
  branch = '',
  findings = '',
  framing = '',
  authorModel = CROSS.displayName,
  authorTrailer: trailer = CROSS_TRAILER,
  reviewer = MAIN.displayName,
  laneDescription = 'the hard and critical ones included',
  offloadWork = false,
} = {}) {
  const answering = String(findings ?? '').trim()
  const stance = String(framing ?? '').trim()
  const houseRules = houseRulesFor(trailer, offloadWork)
  return [
    `You are AUTHORING work-order point ${point} for this repository as ${authorModel}.`,
    'You were chosen for it: this project runs two authoring lanes from different vendors, and',
    `the points are yours to write — ${laneDescription}. A session on ${reviewer} then REVIEWS what you`,
    offloadWork
      ? 'wrote, judges the rendered picture and lands it — so write for a'
      : 'wrote, runs the browser suites, judges the rendered picture and lands it — so write for a',
    'reviewer who will read every line, and leave nothing you would not defend.',
    '',
    `YOUR BRANCH: ${branch} — it is already checked out in the working directory, which is an`,
    'isolated git worktree of the repository. Work only there.',
    '',
    'THE HOUSE RULES, which are not negotiable:',
    // A rule that runs over one line continues INDENTED, not as a second bullet.
    ...houseRules.map((rule) => (/^\s/.test(rule) ? `    ${rule.trim()}` : `  - ${rule}`)),
    '',
    ...(stance
      ? [
          'THIS ROUND IS DELIBERATELY RE-FRAMED. Carry this stance through the whole answer:',
          stance,
          'The framing supplements the findings and the point; it does not replace either.',
          '',
        ]
      : []),
    answering
      ? [
          'THIS IS THE SECOND LEG: your work was REVIEWED and the findings are below. Answer every',
          'one of them — fix it, or say plainly why it is not a defect. Do not re-open what was not',
          'questioned, and commit each answer as its own step.',
          '',
          '=== THE REVIEW FINDINGS ===',
          answering,
          '=== END OF FINDINGS ===',
        ].join('\n')
      : [
          'THE SPEC IS THE BRIEF BELOW, in full. Do NOT read TASKS.md, docs/tasks-archive.md or',
          'design.md whole — that is ~108k tokens and avoiding it is the point of the brief. Any',
          'file or section the brief NAMES you may read on demand.',
          '',
          '=== THE BRIEF ===',
          String(brief ?? '').trim() || '(no brief was attached — stop and report that)',
          '=== END OF BRIEF ===',
        ].join('\n'),
    '',
    'WHEN YOU ARE DONE, end your final message with exactly these lines and nothing after them:',
    'DONE: <what you built, in one line>',
    'GATES: <NAME each of test:unit, build and lint with what it did — an unnamed gate reads as one you did not run>',
    'OPEN: <what you left undone or escalated, or the single word none>',
  ].join('\n')
}

/**
 * The non-authoring step at SPEC_EXAMINATION_ROUND, the round before automatic
 * scarce-lane escalation (author-routing-core.mjs). It gives the other vendor the point text, the generated brief and every recorded finding
 * in one read, and asks for the only two outcomes the ledger accepts.
 */
export function buildSpecExaminationPrompt({
  point = '',
  pointText = '',
  brief = '',
  history = {},
  currentFindings = '',
} = {}) {
  const rounds = Array.isArray(history?.rounds) ? history.rounds : []
  const findings = rounds.length
    ? rounds.map((round) => `round ${round.freshRound ?? 'repeat'}: ${round.evidence || '(no finding text recorded)'}`).join('\n')
    : '(no unsuccessful findings recorded)'
  return [
    `SPEC EXAMINATION FOR WORK-ORDER POINT ${point} — this is not an authoring commission.`,
    'Read the point and its generated brief against every recorded finding below.',
    'Return `sound` if the specification is coherent and the difficulty is real.',
    'Return `amended` only if the work-order point itself must change; identify the exact amendment.',
    'Do not run a suite and do not write a commit.',
    '',
    '=== POINT TEXT ===',
    String(pointText ?? '').trim() || '(point text unavailable)',
    '=== GENERATED POINT BRIEF ===',
    String(brief ?? '').trim() || '(generated brief unavailable)',
    '=== FINDINGS SO FAR ===',
    findings,
    ...(String(currentFindings ?? '').trim()
      ? ['=== CURRENT FINDINGS HAND-OFF ===', String(currentFindings).trim()]
      : []),
  ].join('\n')
}

/** What a GATES line says when the gates are not green. Deliberately broad: the
 *  cost of a false positive is one line of explanation in a report a human reads
 *  anyway, the cost of a false negative is a red delivery reported as clean. */
// `(?!-)` keeps a hyphenated compound out of it: "error-free" is a PASS, and the
// bare-word test read the "error" in it as a confession (fourth round).
const NOT_GREEN =
  /\b(not run|not executed|didn'?t run|un-?run|skipped|failing|failed|fails|red|errors?(?!-)|broken|unverified|pending|non-?zero)\b|\bexit(?:ed|s)?\s*(?:code\s*)?[1-9]/i

/** …with the phrases that contain a negative WORD while saying the opposite cut
 *  out first: "passed without error" is a green line (third cross-vendor round).
 *  `0` counts as none as much as the word does (fourth round). */
const NEGATED = /\b(?:without|no|zero|0)\s+(?:errors?|failures?|warnings?|findings?)\b/gi

/** A word that says a gate actually PASSED. Demanded, because the absence of a
 *  complaint is not a pass: `test:unit, build and lint all exited 1` carries no
 *  blacklisted word at all and was accepted (fourth cross-vendor round). */
const GREEN = /\b(green|pass(?:ed|es|ing)?|ok|okay|clean|success(?:ful)?|error-free)\b/i

/** The three gates the house rules demand, each of which must be NAMED. A line
 *  naming one and staying silent about the others reported a clean run for two
 *  gates nobody ran (third cross-vendor round) — the blacklist alone could not
 *  see an omission, only a confession. */
const GATE_NAMES = Object.freeze([
  { gate: 'test:unit', re: /\b(test:unit|unit|vitest)\b/i },
  { gate: 'build', re: /\bbuild\b/i },
  { gate: 'lint', re: /\b(lint|oxlint)\b/i },
])

/**
 * What is wrong with a GATES line, or '' when it reports all three green.
 *
 * Three things are needed, and each was learned from a line that got past the
 * one before it: the gates must be NAMED (an omission is invisible to a word
 * blacklist), none may be reported as anything but green, and the line must
 * actually SAY they passed — the absence of a complaint is not a pass.
 *
 * IT IS JUDGED CLAUSE BY CLAUSE (fifth cross-vendor round). A single green word
 * anywhere used to carry the whole line, so `test:unit passed; build exited 1;
 * lint exited 1` reported two red gates and exited clean. Every clause that
 * names a gate must carry its own verdict; a clause naming none is prose.
 */
export function gatesProblem(gates) {
  const line = String(gates ?? '').trim()
  if (!line) return 'it reports no gate result at all'
  const missing = GATE_NAMES.filter(({ re }) => !re.test(line)).map(({ gate }) => gate)
  if (missing.length) return `it does not say what ${missing.join(' and ')} did`
  const whole = line.replace(NEGATED, ' ')
  if (NOT_GREEN.test(whole)) return 'it reports a gate as anything but green'
  // `;`, a newline and a spaced ` · ` separate CLAUSES: a comma is how one
  // clause lists several gates ("test:unit, build and lint all green").
  for (const part of whole.split(/[;\n]|(?:\s+·\s+)/)) {
    const clause = part.trim()
    if (!clause || !GATE_NAMES.some(({ re }) => re.test(clause))) continue
    if (!GREEN.test(clause)) return `"${clause}" names a gate without saying it passed`
  }
  // Every gate is named, so at least one clause named one and carried GREEN.
  return ''
}

/** The closing lines of an authoring answer, read off the END of the message.
 *  MATCHED on the stripped line, QUOTED from the raw one (the one rule): the
 *  character strip rewrites content — `src/__init__.py` loses its underscores
 *  — and these three fields are read and reported by the caller. The strip
 *  removes no newline, so lines pair one to one. */
export function parseAuthoringAnswer(text) {
  // stripDecoration, not character deletion (final-round pass 1): deleting
  // characters let a fabricated `D_ONE:` label match `DONE:`.
  const pairs = String(text ?? '')
    .split('\n')
    .map((line) => ({ raw: line, clean: stripDecoration(line).trim() }))
    .filter((p) => p.clean)
  const tail = pairs.slice(-3)
  // EVERY RULING — presence and placeholder — reads the STRIPPED captures
  // (decoration must not change a decision: `**<what you built>**` walked the
  // raw `/^</` test); the returned values are QUOTED from the raw lines.
  const cleanField = (pair, name) =>
    (new RegExp(`^[-*]?\\s*${name}\\s*:\\s*(.+)$`, 'i').exec(pair?.clean ?? '')?.[1] ?? '').trim()
  const doneClean = cleanField(tail[0], 'DONE')
  const gatesClean = cleanField(tail[1], 'GATES')
  const openClean = cleanField(tail[2], 'OPEN')
  if (!doneClean || !gatesClean || !openClean) {
    return { ok: false, error: 'the message does not end in the DONE/GATES/OPEN lines' }
  }
  // A MARKER-ONLY FIELD IS AN EMPTY FIELD (fourth landing round, pass 1):
  // the pair strip leaves an unmatched `_` standing, so `DONE: _` and
  // `OPEN: _` read as answered fields. Presence rules on the net-only
  // spelling, which deletion cannot fabricate.
  if (!charStripped(doneClean).trim() || !charStripped(gatesClean).trim() || !charStripped(openClean).trim()) {
    return { ok: false, error: 'a closing line holds only marker characters — the field was not answered' }
  }
  // ALL THREE fields, OPEN included (final-round pass 1): the check covered
  // only DONE and GATES, so `OPEN: **<what you left undone>**` parsed clean and
  // judgeAuthoring reported a clean run over an unanswered required field.
  // RULED ON THE NET-ONLY SPELLING TOO (landing round): an UNPAIRED marker
  // survives the pair strip, so `OPEN: _<what you left undone>` shielded the
  // placeholder from the anchored test. Character deletion can only ever
  // widen this refusal, never clear one.
  const placeholder = (v) => /^</.test(v) || /^</.test(charStripped(v).trim())
  if (placeholder(doneClean) || placeholder(gatesClean) || placeholder(openClean)) {
    return { ok: false, error: 'the closing lines are the placeholders echoed back' }
  }
  return {
    ok: true,
    done: rawFieldValue(tail[0].raw) || doneClean,
    gates: rawFieldValue(tail[1].raw) || gatesClean,
    open: rawFieldValue(tail[2].raw) || openClean,
    error: '',
  }
}

/**
 * Does this trailer name `model` as the author — the PARSED model name, never
 * the raw line?
 *
 * The raw line carries the address, and an allowlisted commit by another model
 * whose e-mail happens to contain the lane model's name (cross-vendor review of
 * point 667, P1: `<build@sol.example>` under the lane's former name) counted,
 * read off the raw text, as this lane's own work.
 */
function namesModelAsAuthor(trailers, model) {
  return modelNamesIn(trailers).some((name) => sameModel(name, model))
}

/** Summarise Git's `--numstat` output without trusting path spelling. */
export function uncommittedSummary({ dirty = '', numstat = '' } = {}) {
  const changedPaths = String(dirty ?? '')
    .split('\n')
    .filter((line) => line.trim()).length
  let measuredPaths = 0
  let binaryPaths = 0
  let insertions = 0
  let deletions = 0
  for (const line of String(numstat ?? '').split('\n')) {
    const match = line.match(/^(-|\d+)\s+(-|\d+)\s+/)
    if (!match) continue
    measuredPaths += 1
    if (match[1] === '-' || match[2] === '-') binaryPaths += 1
    else {
      insertions += Number(match[1])
      deletions += Number(match[2])
    }
  }
  return { changedPaths, measuredPaths, binaryPaths, insertions, deletions }
}

/**
 * WHAT ACTUALLY HAPPENED, judged from git rather than from the run's own account.
 *
 * `commits` are the ones that appeared on the branch, newest first, each
 * `{ sha, subject, trailers }`. The run's message is an input, never the
 * verdict: a model that reports success while having committed nothing is the
 * exact failure this lane must not paper over, and a stalled run that DID commit
 * is worth keeping rather than throwing away.
 */
export function judgeAuthoring({
  outcome = {},
  commits = [],
  parsed = {},
  dirty = '',
  numstat = '',
  branchAfter = '',
  branch = '',
  authorModel = CROSS.displayName,
  scarceState,
  runtime = 'codex',
} = {}) {
  const list = Array.isArray(commits) ? commits : []
  const uncommitted = uncommittedSummary({ dirty, numstat })
  const problems = []
  if (!list.length) {
    problems.push(
      uncommitted.changedPaths
        ? 'NOTHING WAS COMMITTED — the commits are missing, but the work is not; see its measured UNCOMMITTED SIZE and run CHECKPOINT IT NOW before the review'
        : 'NOTHING WAS COMMITTED — the branch is where it started, so there is nothing to review',
    )
  }
  // THE RUN MUST END WHERE IT STARTED (cross-vendor review, P1). Nothing stops a
  // sandbox-less run from checking out another branch, and `base..HEAD` would
  // then report ITS commits as this point's work while the push names the branch
  // the readiness check approved.
  if (branch && branchAfter && branch !== branchAfter) {
    problems.push(`the run ended on \`${branchAfter}\`, not on \`${branch}\` — what it committed cannot be attributed to this point`)
  }
  for (const commit of list) {
    const verdict = classifyTrailer(commit?.trailers ?? '', scarceState)
    if (verdict === 'forbidden') {
      problems.push(`${short(commit.sha)} names a model outside the author allowlist (${String(commit.trailers).trim()})`)
    } else if (verdict === 'unidentified') {
      problems.push(`${short(commit.sha)} carries a trailer naming no single model — it cannot show who wrote it`)
    } else if (!namesModelAsAuthor(commit?.trailers, authorModel)) {
      problems.push(`${short(commit.sha)} does not name ${authorModel} as its author — this lane's commits must`)
    }
  }
  if (uncommitted.changedPaths) {
    problems.push(
      `the run left UNCOMMITTED changes behind: ${uncommitted.changedPaths} changed path(s), ` +
        `${uncommitted.insertions} insertion(s), ${uncommitted.deletions} deletion(s) — run CHECKPOINT IT NOW before the review`,
    )
  }
  if (!outcome?.ok) problems.push(`the ${runtime} run did not finish cleanly: ${outcome?.cause || 'no cause was reported'}`)
  else if (!parsed?.ok) problems.push(`the run gave no usable closing report (${parsed?.error || 'no reason given'})`)
  // A RUN THAT SAYS ITS GATES ARE NOT GREEN IS NOT A CLEAN RUN (second
  // cross-vendor round). `GATES: not run` parsed perfectly well and the command
  // exited 0 — reporting as a delivery something the prompt's own rules refuse.
  // The reviewer runs the gates itself regardless; this is about the exit code
  // a script chains on.
  else {
    const gates = gatesProblem(parsed.gates)
    if (gates) problems.push(`the run's own GATES line is not a report of three green gates: ${gates} ("${String(parsed.gates).trim()}")`)
  }
  return {
    // DELIVERED means reviewable work exists, which is not the same as a clean
    // run: commits that survived a timeout are still the point's work.
    delivered: list.length > 0,
    clean: problems.length === 0,
    problems,
    commits: list,
    uncommitted,
  }
}

const short = (sha) => String(sha ?? '').slice(0, 7)

/**
 * What the session is told, and what it must do next.
 *
 * The next steps are printed even after a bad run, because the state they act on
 * is real either way — commits that exist are reviewed and landed or thrown
 * away deliberately, never left lying on a branch nobody looked at.
 */
export function formatAuthoringReport({
  point = '',
  branch = '',
  judged = {},
  parsed = {},
  reviewer = MAIN.displayName,
  pushed = null,
  framing = '',
  commandName = 'author-delegate',
  role = CROSS.role,
  authorModel = CROSS.displayName,
  authorDetail = `(effort ${CROSS.reasoningEffort})`,
  authorTrailer: trailer = CROSS_TRAILER,
  reviewCommand = '',
} = {}) {
  const lines = []
  const commits = judged.commits ?? []
  const authorLabel = `${authorModel}${authorDetail ? ` ${authorDetail}` : ''}`
  if (judged.delivered) {
    lines.push(
      `${commandName}: ${authorLabel} authored ${commits.length} commit(s) on ${branch}:`,
      ...commits.map((c) => `    ${short(c.sha)}  ${c.subject ?? ''}`),
    )
  } else if (judged.uncommitted?.changedPaths) {
    lines.push(`${commandName}: ${authorModel} left UNCOMMITTED WORK on ${branch}.`)
  } else {
    lines.push(`${commandName}: ${authorModel} authored NOTHING on ${branch}.`)
  }
  if (judged.uncommitted?.changedPaths) {
    const { changedPaths, measuredPaths = 0, binaryPaths = 0, insertions = 0, deletions = 0 } = judged.uncommitted
    const unmeasuredPaths = Math.max(0, changedPaths - measuredPaths)
    const qualifications = [
      binaryPaths ? `${binaryPaths} binary path(s)` : '',
      unmeasuredPaths ? `${unmeasuredPaths} path(s) whose lines could not be measured` : '',
    ].filter(Boolean)
    lines.push(
      `  UNCOMMITTED SIZE: ${changedPaths} changed path(s), ${insertions} insertion(s), ${deletions} deletion(s)` +
        `${qualifications.length ? `; ${qualifications.join(', ')}` : ''}.`,
      `  CHECKPOINT IT NOW: git add -A && git commit -m 'Checkpoint uncommitted authoring work' -m '${trailer}'` +
        ` && git push -u origin ${branch}`,
    )
  }
  if (parsed?.ok) {
    lines.push(`  DONE:  ${parsed.done}`, `  GATES: ${parsed.gates}`, `  OPEN:  ${parsed.open}`)
  }
  if (pushed === true) lines.push(`  the branch is pushed — nothing of it lives only in this worktree.`)
  if (pushed === false) lines.push('  PUSH FAILED — the work is committed but only local. Push it before anything else.')
  if (judged.problems?.length) {
    lines.push('', '  PROBLEMS with this run — none of them is closed by ignoring it:')
    lines.push(...judged.problems.map((p) => `    · ${p}`))
  }
  if (!judged.delivered) return lines.join('\n')
  lines.push(
    '',
    `  IT IS NOT REVIEWED, AND ${authorModel} MAY NOT REVIEW IT. The role swap makes the rest yours`,
    `  (${reviewer}), in this order:`,
    '    1. READ the diff and judge it — you are the second pair of eyes, so read the change',
    '       before any explanation of it,',
    '    2. run the gates and, for a render change, the picture on both backends,',
    ...(reviewCommand ? [`       Commission the review with: ${reviewCommand}`] : []),
    `    3. hand the findings back for a second leg:  node scripts/${commandName}.mjs --lane ${role} --point ${point} --findings <file>`,
    '    4. record the review where a mechanism was touched:',
    `       node scripts/mechanism-review.mjs --record <sha> --model "${reviewer}" --verdict <v> --evidence "<what you read>" --mode review --point ${point}` +
      `${String(framing).trim() ? ` --author-framing "${String(framing).trim()}"` : ''}`,
    `    5. then land it:  node scripts/land-point.mjs ${point} --model "${authorModel}"`,
  )
  return lines.join('\n')
}

/** A headless Claude Code author, with no fallback that could falsify attribution. */
export function authoringClaudeArgs({ modelId = executionTarget('scarce').id, prompt = '' } = {}) {
  return [
    '-p',
    String(prompt),
    '--model',
    String(modelId),
    '--output-format',
    'json',
    '--dangerously-skip-permissions',
  ]
}

/** Read Claude Code's single-result JSON and prove which model served it. */
export function parseClaudeAuthoringOutput(text, expectedModel = executionTarget('scarce').name) {
  let value
  try {
    value = JSON.parse(String(text ?? '').trim())
  } catch (error) {
    return { ok: false, result: '', models: [], error: `Claude returned no readable result JSON: ${error.message}` }
  }
  const models = Object.keys(value?.modelUsage ?? {})
  if (!models.length) {
    return { ok: false, result: String(value?.result ?? ''), models, error: 'Claude reported no serving model' }
  }
  if (!models.every((model) => sameModel(model, expectedModel))) {
    return {
      ok: false,
      result: String(value?.result ?? ''),
      models,
      error: `Claude served ${models.join(', ')}, not ${expectedModel}`,
    }
  }
  return { ok: true, result: String(value?.result ?? ''), models, error: '' }
}

/** The outcome of a claude-runtime authoring run, in classifyOutcome's shape. */
export function laneAuthoringOutcome(run = {}) {
  if (run.spawnError) return { ok: false, cause: `Claude could not start: ${run.spawnError.message}` }
  if (run.timedOut) return { ok: false, cause: 'Claude timed out before the authoring run completed' }
  if (run.exitCode !== 0) return { ok: false, cause: `Claude exited with code ${run.exitCode}` }
  if (!run.modelResult?.ok) return { ok: false, cause: run.modelResult?.error || 'Claude model attribution is unavailable' }
  return { ok: true, cause: '' }
}

/**
 * THE ONE RUNTIME DISPATCH of an authoring run: the executable, its argv, whether it
 * writes its answer to a file, how its stdout is attributed, and how its outcome is
 * classified — all from the lane record's `runtime`.
 */
export function authoringRuntime(role) {
  const target = executionTarget(role)
  switch (target.runtime) {
    case 'codex':
      return Object.freeze({
        runtime: 'codex',
        bin: 'codex',
        label: 'codex',
        detail: `(effort ${lane(role).reasoningEffort})`,
        writesOutputFile: true,
        args: ({ cwd = '', outputFile = '', prompt = '' } = {}) => authoringCodexArgs({ role, cwd, outputFile, prompt }),
        attribute: () => null,
        outcome: (run) => classifyOutcome(run),
      })
    case 'claude':
      return Object.freeze({
        runtime: 'claude',
        bin: 'claude',
        label: 'Claude',
        detail: '',
        writesOutputFile: false,
        args: ({ prompt = '' } = {}) => authoringClaudeArgs({ modelId: target.id, prompt }),
        attribute: (stdout) => parseClaudeAuthoringOutput(stdout, target.name),
        outcome: (run) => laneAuthoringOutcome(run),
      })
    default:
      throw new Error(`author-delegate: lane "${role}" has no authoring runtime "${target.runtime}"`)
  }
}

/** What each authoring lane is told about the points it gets. */
const LANE_DESCRIPTIONS = Object.freeze({
  cross: 'the hard and critical ones included',
  scarce: 'the points the shared router escalates or explicitly tags for the scarce lane',
})

/**
 * Everything the command needs to commission one lane as author, derived from its
 * record: model, id, trailer, runtime, and the reviewer — the non-scarce lane of a
 * vendor the author does not have. A reviewer that is not the main chain is
 * commissioned through cross-review; the main chain reviews in its own session.
 */
export function authorLaneConfig(role = DEFAULT_AUTHOR_ROLE) {
  if (!AUTHOR_ROLES.includes(role)) {
    throw new Error(`author-delegate: no authoring path for the "${role}" lane (lanes: ${AUTHOR_ROLES.join(', ')})`)
  }
  const target = executionTarget(role)
  const runtime = authoringRuntime(role)
  const reviewer = eligibleReviewers([lane(role).trailerName]).find((record) => !record.scarce) ?? MAIN
  return Object.freeze({
    lane: role,
    commandName: 'author-delegate',
    model: target.name,
    modelId: target.id,
    trailer: authorTrailer(role),
    reviewer: reviewer.displayName,
    reviewerRole: reviewer.role,
    runtime,
    detail: runtime.detail,
    laneDescription: LANE_DESCRIPTIONS[role],
  })
}
