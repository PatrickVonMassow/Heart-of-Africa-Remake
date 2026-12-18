import { DEFAULTS } from './run-digest-core.mjs'
import { parseArgs } from './tiers.mjs'

export const MAX_SELECTED_LINES = 400

export const RUN_LOGGED_USAGE = [
  'Usage: node scripts/verify/run-logged.mjs [<run-all args…>]   (npm test / test:small / test:large)',
  '       node scripts/verify/run-logged.mjs --show <log> [--tail 120] [--grep "FAIL|ERR:"] [--max 400]',
  'Flags read here (everything else goes to run-all.mjs, which refuses what it does not know):',
  '  --stream / --quiet / --verbose   live echo: every raw line / none / every structured line',
  '  --keep N / --tail N              end-digest line budget / raw tail lines on a failure',
  '  --again                          run even when a green receipt for this HEAD would answer',
  '  --no-ladder "<why>"              start a full pass whose cheap rung is unclimbed, recording why',
  '  --log-file P                     write the log here',
  '  --help, -h                       this text and the run-all usage; nothing runs',
].join('\n')

/**
 * `--grep` and `--max` only read a log (`--show`). On a run they used to
 * swallow the next token, so `--grep flow` dropped the selector and started a
 * full LARGE (point 622). Null when the own flags fit the mode.
 */
export function ownArgsRefusal({ own, forward = [], misuse = [] }) {
  if (misuse.length) return `malformed run-logged option(s): ${misuse.join(', ')} — --help prints the usage`
  // `--show` only reads a log: a selector or run flag beside it would be silently ignored.
  if (own.show) {
    // Run options are consumed into `own`, so they are named here, not found in `forward`.
    const runOwn = [own.again && '--again', own.logFile && '--log-file', own.noLadder !== null && '--no-ladder',
      own.keepGiven && '--keep', own.stream && '--stream', own.quiet && '--quiet', own.verbose && '--verbose'].filter(Boolean)
    const stray = [...runOwn, ...forward]
    return stray.length ? `--show only reads a log; it takes no run arguments: ${stray.join(' ')}` : null
  }
  const stray = [own.grep !== null && '--grep', own.maxGiven && '--max'].filter(Boolean)
  return stray.length ? `${stray.join(' and ')} only read a log: \`--show <log> ${stray.join(' … ')} …\`` : null
}

const boundedLines = (value, fallback) => {
  const finite = Number.isFinite(value) ? value : fallback
  return Math.max(0, Math.min(Math.trunc(finite), MAX_SELECTED_LINES))
}

/** Split run-logged's own flags from the arguments forwarded to run-all. The
 * three line selectors are bounded here before either --show or a verify
 * digest sees them; the character budget remains the final output ceiling.
 * `--no-ladder "<why>"` is consumed here too: the wrapper asks the ladder before
 * the runner is spawned and marks it asked (RVA_LADDER_ASKED), and run-all asks
 * it itself only when no parent has. */
export function parseRunLoggedArgs(argv) {
  const own = {
    show: null,
    grep: null,
    tail: DEFAULTS.tailLines,
    max: MAX_SELECTED_LINES,
    keep: DEFAULTS.maxKeptLines,
    stream: false,
    quiet: false,
    // Terse by default (point 1640): live echo carries failures only and a green
    // end block is the one-line receipt; --verbose restores every structured line.
    verbose: false,
    logFile: null,
    again: false,
    // The verification ladder's deliberate escape (point 1086). It carries a
    // REASON on purpose: a bare flag would be a habit within a week, and the
    // reason is what the run record keeps.
    noLadder: null,
  }
  const forward = []
  const misuse = []
  let maxGiven = false
  let keepGiven = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => argv[++i]
    // A numeric option takes only a NUMBER: a following flag (`--keep --help`) or
    // selector (`--keep flow`) stays in `forward`, where help and the refusal see it.
    // A missing or wrong-shaped value is MISUSE, refused — never a silent default
    // that leaves the selection empty and so starts a full LARGE.
    const number = () => (/^\d+$/.test(argv[i + 1] ?? '') ? argv[++i] : (misuse.push(`${a} needs a number`), undefined))
    const path = () => (argv[i + 1] && !argv[i + 1].startsWith('-') ? argv[++i] : (misuse.push(`${a} needs a path`), undefined))
    if (a === '--show') own.show !== null ? (misuse.push('--show given more than once'), path()) : (own.show = path())
    else if (a === '--grep') own.grep = argv[i + 1] !== undefined ? value() : (misuse.push('--grep needs a pattern'), null)
    else if (a === '--tail') own.tail = Number(number())
    else if (a === '--max') { own.max = Number(number()); maxGiven = true }
    else if (a === '--keep') { own.keep = Number(number()); keepGiven = true }
    else if (a === '--log-file') own.logFile = path()
    else if (a === '--no-ladder') {
      // A REASON, NOT THE NEXT FLAG. Consuming the next argument unconditionally
      // meant `npm test -- polish --no-ladder --quiet` waived the ladder with
      // "--quiet" recorded as the explanation — and an explanation nobody wrote
      // is exactly what the reason exists to prevent. An empty reason leaves the
      // refusal standing, which the core already pins.
      // A bare `--no-ladder` is MISUSE (review round 5), not a waiver with an empty reason.
      const next = argv[i + 1]
      own.noLadder = next && !next.startsWith('-') ? argv[++i] : (misuse.push('--no-ladder needs a reason'), '')
    }
    else if (a === '--stream') own.stream = true
    else if (a === '--quiet') own.quiet = true
    else if (a === '--verbose') own.verbose = true
    else if (a === '--again') own.again = true
    else forward.push(a)
  }
  own.tail = boundedLines(own.tail, DEFAULTS.tailLines)
  own.max = boundedLines(own.max, MAX_SELECTED_LINES)
  own.keep = boundedLines(own.keep, DEFAULTS.maxKeptLines)
  own.maxGiven = maxGiven
  own.keepGiven = keepGiven
  return { own, forward, misuse }
}

/** Whether a classified live line is echoed: every structured line under
 *  --verbose, otherwise only what names a failure (point 1640). */
export function echoesLive(kind, line, { verbose = false } = {}) {
  if (!kind) return false
  if (verbose) return true
  if (kind === 'echo' || kind === 'flake') return true
  return kind === 'result' && /^\s*(FAIL|ERR)/.test(String(line ?? ''))
}

/** Refuse an expensive development bundle before a log or browser is opened. */
export function developmentRunRefusal(argv, { noLadder = null } = {}) {
  const { tier, filter, section } = parseArgs(argv)
  const hasReason = typeof noLadder === 'string' && noLadder.trim().length > 0
  if (section === '' || (tier === null && filter.length > 1 && section === null && !hasReason)) {
    return 'Refused: name one suite during development, or use small/large for a tier run. ' +
      'For one section: npm test -- polish-villagers --section=adult-errands (the name attaches to --section=). ' +
      'For a covering multi-suite proof, use --no-ladder "<why>"; the reason is recorded with the run.'
  }
  return null
}
