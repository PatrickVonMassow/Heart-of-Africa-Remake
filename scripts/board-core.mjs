// Pure half of the board command (point 372): the card edits, plus the footer,
// criticality and current-work projection passes and the publish preflight they
// share, so the markup the board guard accepts is pinned by tests rather than by
// the shape of one regex written once. The wrapper does the I/O.
//
// The imports are values the gates that read these cards own (the auditor's
// name for "no estimate yet", the handover card's destination predicate, the
// state-card vocabulary, criticality parsing, VDZK admissibility). A card this
// module writes must satisfy those gates, and spelling a value a second time
// here is how writer and readers would drift apart. None of the imported
// modules reaches back to this one, so the direction is no cycle.
import {
  BACKLOG_TITLE,
  ENTSCHEIDUNGEN_ON_BOARD,
  ERLEDIGT_ON_BOARD,
  QUEUE_STUB_BODY,
  QUEUE_STUB_META,
  parseNowCardPoints,
} from './dashboard-guard-core.mjs'
import { ARCHIVE_PAGE_URL, BACKLOG_PAGE_URL } from './board-currency-core.mjs'
import { pointOwnershipFromTitle } from './dashboard-point-reader-core.mjs'
import { namesFollowOnWork } from './handover-card-contract.mjs'
// The derived state card's vocabulary lives beside the derivation itself, so the
// renderer here and the module that decides WHAT to report cannot drift apart.
import { AUTOMATIC_DECISION_TITLE, DERIVED_STATE_KIND, PAUSED_TITLE } from './board-state-core.mjs'
import { criticalityOf, parsePointBlocks } from './criticality-review-guard-core.mjs'
// The admissibility rule for a card written by a script, kept beside the guard's
// own notion of "this asks the user" rather than restated here.
import { judgeAutomatedCard, withoutCategoryLine } from './vdzk-admissibility-core.mjs'

export { namesFollowOnWork }

/** The flag that takes a card's text from STDIN instead of the argv (point 410). */
export const TEXT_STDIN_FLAG = '--text-stdin'

/**
 * LF, ALWAYS — applied to the board as an edit reads it and after its
 * transform (point 439).
 *
 * The Erledigt anchor (`ERLEDIGT_ANCHOR` below) is matched with a literal
 * newline, so the line ending is not cosmetic. On 30.07.2026 a now-card had to be retitled by hand because no
 * command could do it; the editor wrote the file back in Windows text mode,
 * every `\n` became `\r\n`, the following node writes left the file MIXED — and
 * `board-archive-rotate.mjs` then failed to find the Erledigt section at all, so
 * `attest` crashed with a stack trace on a board that looked perfect in the
 * browser. Normalising on the WAY OUT costs nothing and means no writer has to
 * be trusted with it.
 */
export function normaliseLineEndings(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n')
}

/** The literal markup the archive rotation locates the Erledigt section by. */
export const ERLEDIGT_ANCHOR = '<details class="sect">\n<summary><h2>Erledigt</h2></summary>'

/**
 * Where the Erledigt section starts in a board, line endings normalised first.
 * Returns -1 when the anchor is absent; the caller decides how loudly to fail.
 */
export function erledigtSectionStart(html) {
  return normaliseLineEndings(html).indexOf(ERLEDIGT_ANCHOR)
}

/**
 * A card text as the paragraphs it renders to: a BLANK LINE is a paragraph
 * boundary, a single newline is just a wrapped line (point 439).
 *
 * WHY: `board.mjs status` wrapped whatever it was given into ONE <p>, and
 * `dashboard-conciseness-guard` blocks the turn end on "one long unbroken
 * paragraph — split into paragraphs". Blank lines in the piped text were carried
 * through verbatim, so they rendered as one run-on block and the guard was right
 * to refuse it. The only way out was hand-editing the board HTML — the very act
 * that produced the CRLF damage above. So the sanctioned command can now produce
 * what the guard demands.
 */
export function cardParagraphs(text) {
  return normaliseLineEndings(text)
    .split(/\n[ \t]*\n+/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
}

/**
 * A card body as indented `<p>` lines — one per paragraph, the stamp (when
 * given) leading the FIRST one. `escape` is opt-in because only `addVdzk`
 * escapes today, and silently escaping the others would change markup the
 * board guard's parsers already read.
 */
export function renderCardBody(text, { stamp = null, indent = '    ', escape = null } = {}) {
  const paras = cardParagraphs(text).map((p) => (escape ? escape(p) : p))
  if (!paras.length) return ''
  const lead = stamp ? `<span class="stamp">Stand ${stamp}</span> ` : ''
  return paras.map((p, i) => `${indent}<p>${i === 0 ? lead : ''}${p}</p>`).join('\n')
}

// TWO SECTIONS PER POINT CARD (user 05.10.2026): the description says what the
// point delivers and only `board.mjs describe` changes it; the status below the
// divider is what every progress update replaces. Description and heading are
// `<p class=…>`, so every reader of plain `<p>` (statusOf, cardBodyText, the
// stub carry-over) keeps reading the status alone.
export const DESCRIPTION_MISSING_TEXT = 'Beschreibung fehlt'
export const STATUS_SECTION_TITLE = 'Stand der Umsetzung'
// A DONE CARD SAYS WHAT WAS DONE (point 1535, user 17.11.2026): the same
// section under its own heading, with the measures in plain `<p>` (so statusOf
// and cardBodyText read them unchanged) and the picture check as one small
// classed note after them, which those readers skip.
export const MEASURES_SECTION_TITLE = 'Umgesetzte Maßnahmen'
/** The backfill text of a done card whose work cannot be attributed. */
export const MEASURES_UNKNOWN_TEXT = 'Maßnahmen nicht mehr nachvollziehbar.'
/** The trailing picture-check note of a done card ('' when none is recorded). */
export const checkNoteText = (checked) => (String(checked ?? '').trim() ? `✓ geprüft: ${String(checked).trim()}` : '')
/** The status a queue card shows: no work has started on it. */
export const QUEUE_STATUS_TEXT = 'Noch nicht begonnen.'
/** A description longer than this is a status or a spec, not 1-3 sentences. */
export const DESCRIPTION_WORD_LIMIT = 60

const DESC_PARA_RE = /<p class="desc">([\s\S]*?)<\/p>/g

/** Whether a card already carries the description/status split. */
export function hasCardSections(card) {
  return /<hr class="split">/.test(String(card ?? ''))
}

/** The card's description text (paragraphs joined by a blank line), '' when none or placeholder. */
export function descriptionOf(card) {
  return [...String(card ?? '').matchAll(DESC_PARA_RE)]
    .map((m) => m[1].trim())
    .filter(Boolean)
    .join('\n\n')
}

/**
 * A card body with both sections: the description (or the visible
 * placeholder), the divider, the status heading, the stamped status.
 */
export function renderCardSections({ description = '', status = '', stamp = null, indent = '    ', escape = null, title = STATUS_SECTION_TITLE, checked = '' } = {}) {
  const desc = cardParagraphs(description).map((p) => (escape ? escape(p) : p))
  const head = desc.length
    ? desc.map((p) => `${indent}<p class="desc">${p}</p>`)
    : [`${indent}<p class="desc-missing">${DESCRIPTION_MISSING_TEXT}</p>`]
  return [...head, renderStatusSection({ status, stamp, indent, escape, title, checked })].join('\n')
}

/** The divider, the status heading and the stamped status — the part a progress update replaces. */
export function renderStatusSection({ status = '', stamp = null, indent = '    ', escape = null, title = STATUS_SECTION_TITLE, checked = '' } = {}) {
  const statusLines = renderCardBody(status, { stamp, indent, escape })
  const note = checkNoteText(checked)
  return [
    `${indent}<hr class="split">`,
    `${indent}<p class="status-head">${title}</p>`,
    ...(statusLines ? [statusLines] : []),
    ...(note ? [`${indent}<p class="check-note">${note}</p>`] : []),
  ].join('\n')
}

const escapeHtmlText = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * The German description `.claude/board-queue.json` keeps for `point` (its
 * `body` paragraphs, HTML-escaped and joined by a blank line); '' when none.
 * The second source of a card's description after the card itself — the
 * English work-order text is never one (user 19.10.2026: the board is German).
 */
export function queuedDescription(queueData, point) {
  const entry = queueData?.points?.[String(Number(point))]
  if (!entry || typeof entry !== 'object') return ''
  return (Array.isArray(entry.body) ? entry.body : [entry.body])
    .filter((p) => typeof p === 'string' && p.trim())
    .map((p) => escapeHtmlText(p.trim()))
    .join('\n\n')
}

const unescapeHtmlText = (text) =>
  String(text ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

/**
 * A status text without a leading repetition of the card title ("<Titel> — …",
 * "<Titel>: …"). The title stands in the card head already; repeating it at the
 * start of the status pushed the actual state out of the first line (user
 * 19.10.2026). Strips, never refuses: a status that is nothing but the title
 * is kept as it is.
 */
export function stripLeadingTitle(status, title) {
  const text = String(status ?? '')
  const subject = unescapeHtmlText(title).trim()
  if (!subject) return text
  const body = text.trimStart()
  for (const form of new Set([subject, escapeHtmlText(subject)])) {
    if (body.slice(0, form.length).toLowerCase() !== form.toLowerCase()) continue
    const sep = body.slice(form.length).match(/^\s*[—–\-:;,.|]+\s*/)
    if (!sep) continue
    const rest = body.slice(form.length + sep[0].length)
    if (rest.trim()) return rest.replace(/^\p{Ll}/u, (c) => c.toUpperCase())
  }
  return text
}

/**
 * A card's text — from the argv words, or, when `--text-stdin` stands among
 * them, from what the wrapper read on stdin as UTF-8.
 *
 * WHY THE SECOND PATH EXISTS: German prose handed to this script as a
 * command-line ARGUMENT arrives mangled on Windows, so every session had taken
 * to transliterating its umlauts by hand ("faellt weg", "kuenftig") — and the
 * board is German prose the user reads on a phone, where that reads as broken.
 * The transliteration was the workaround, not the defect; the defect is the
 * shell in the path. On stdin the shell never sees the text.
 *
 * The argument form keeps working (ASCII is safe and it is the shorter call),
 * but the two may not be mixed: a caller that passes both meant one of them,
 * and silently picking would drop the other.
 */
export function resolveCardText(words, stdinText) {
  const list = (Array.isArray(words) ? words : []).map((w) => String(w))
  // A BARE `--` ENDS THE FLAGS (point 439): everything after it is text, however
  // it starts. Without that escape the refusal below would make a card whose
  // first word is a dash unwritable.
  const sep = list.indexOf('--')
  const flagged = sep < 0 ? list : list.slice(0, sep)
  const literal = sep < 0 ? [] : list.slice(sep + 1)
  // A FLAG IS NEVER PROSE (point 439). `board-queue.mjs set` had no
  // `--text-stdin`, so a session that piped German prose into it stored the
  // literal string `--text-stdin` as the card body — six cards, three of them
  // live, showed the user a command-line flag where their explanation belonged.
  // A value that begins with `--` is therefore refused, and the refusal NAMES
  // the flag that was meant.
  const stray = flagged.find((w) => w !== TEXT_STDIN_FLAG && w.startsWith('--'))
  if (stray) {
    throw new Error(
      `board: refusing to write the flag "${stray}" into a card as prose — this command knows ` +
        `${TEXT_STDIN_FLAG} (pipe the text in). Text that really starts with a dash goes after a bare "--".`,
    )
  }
  const argvWords = [...flagged.filter((w) => w !== TEXT_STDIN_FLAG), ...literal]
  if (!flagged.includes(TEXT_STDIN_FLAG)) return argvWords.join(' ')
  if (argvWords.length) {
    throw new Error(`board: ${TEXT_STDIN_FLAG} takes the WHOLE text — drop the argument text ("${argvWords.join(' ')}")`)
  }
  // Normalise the line ending a Windows pipe adds and the trailing newline every
  // heredoc carries; the text itself — BLANK LINES INCLUDED, they are what
  // `cardParagraphs` turns into <p> boundaries — is passed through untouched.
  const text = normaliseLineEndings(typeof stdinText === 'string' ? stdinText : '').trim()
  if (!text) throw new Error(`board: ${TEXT_STDIN_FLAG} was given but nothing arrived on stdin`)
  return text
}

/** Berlin wall clock — the stamp every status carries (point 371). */
export function berlinStamp(now = new Date()) {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now)
}

/** Berlin date and wall clock — "27.07.2026, 16:32", the footer's own notation. */
function berlinDateStamp(now = new Date()) {
  const parts = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(now)
  const at = (type) => parts.find((p) => p.type === type)?.value
  return `${at('day')}.${at('month')}.${at('year')}, ${at('hour')}:${at('minute')}`
}

/** What the footer says when the board carries no statement of its own. */
const FOOTER_TAIL = 'lädt sich alle 30 s selbst neu.'

/**
 * Rewrite the footer's date and open-point count, keeping every other segment
 * the board states for itself (the tag line). The count is not a statement but
 * a fact the repository holds, and leaving it to the hand made every tick
 * produce a stale board that the audit then refused — the figure is derived
 * here instead, from the same parse the audit compares against.
 */
export function refreshFooter(html, { openCount, now = new Date() } = {}) {
  const m = String(html ?? '').match(/<footer>([\s\S]*?)<\/footer>/)
  if (!m) throw new Error('board: no footer to refresh')
  if (!Number.isInteger(openCount) || openCount < 0) {
    throw new Error(`board: not an open-point count: ${openCount}`)
  }
  const kept = m[1]
    .split('·')
    .map((s) => s.trim())
    .filter((s) => s && !/^Stand:/.test(s) && !/^\d+\s+offene[rn]?\s+Punkte?$/.test(s))
  const count = openCount === 1 ? '1 offener Punkt' : `${openCount} offene Punkte`
  const segments = [`Stand: ${berlinDateStamp(now)} (Europe/Berlin)`, count, ...(kept.length ? kept : [FOOTER_TAIL])]
  return html.replace(m[0], () => `<footer>${segments.join(' · ')}</footer>`)
}

/**
 * THE NUMBERED CHIP (point 655, user 11.08.2026). Every card in "Woran ich
 * gerade arbeite" carries its point number in the SAME chip the queue cards
 * use, and its title names the SUBJECT rather than the stage of the work. The
 * board is read on a phone at a glance by someone who does not carry the work
 * order in his head, and a card titled "Abschlussarbeiten zum gerade beendeten
 * Punkt" told him neither which point nor what it was about.
 *
 * The deliberate exceptions belong to NO point and stay unnumbered: the handover
 * card (`NO_CURRENT_WORK_TITLE`), which names the successor's point in prose
 * instead, the derived state card, the stub and the empty-state element.
 */
const numberChip = (point) => `<span class="num">${point}</span>`

/** German board labels for the English criticality vocabulary used by code. */
const CRITICALITY_LABELS = Object.freeze({ low: 'niedrig', med: 'mittel', high: 'hoch' })

const CRITICALITY_BADGE_RE =
  /<span\s+class="criticality(?:\s+criticality-(?:low|med|high))?"[^>]*>[\s\S]*?<\/span>\s*/g
const CRITICALITY_BADGE_SOURCE =
  '<span\\s+class="criticality(?:\\s+criticality-(?:low|med|high))?"[^>]*>[\\s\\S]*?<\\/span>\\s*'
const CRITICALITY_STYLE_ID = 'board-criticality-style'
const CARD_HEADER_LEFT_CLASS = 'card-header-left'
// A published board persists this visual wrapper around every numeric chip.
// Raw card readers must match it in place: flattening a copy would invalidate
// the source offsets used by archive and section slicing consumers.
const CARD_HEADER_LEFT_PREFIX_SOURCE = `(?:<span class="${CARD_HEADER_LEFT_CLASS}">\\s*)?`
const CARD_NUMBER_SOURCE = (pointSource) =>
  `${CARD_HEADER_LEFT_PREFIX_SOURCE}<span class="num">\\s*${pointSource}\\s*<\\/span>`
const CARD_TITLE_HEAD_SOURCE = (pointSource) =>
  `${CARD_NUMBER_SOURCE(pointSource)}\\s*(?:${CRITICALITY_BADGE_SOURCE})?(?:<\\/span>\\s*)?<span class="t">`
const CARD_HEADER_LEFT_SOURCE =
  `<span class="${CARD_HEADER_LEFT_CLASS}">\\s*(<span class="num">\\s*\\d+\\s*<\\/span>)\\s*` +
  `(?:${CRITICALITY_BADGE_SOURCE})?<\\/span>`
/**
 * THE CARD HEADER IS THREE COLUMNS (point 969, user sketch 27.08.2026 13:49).
 * LEFT the number with its criticality badge, CENTER the title, RIGHT the times
 * with the disclosure marker beside them. The columns never reorder and the
 * title never takes a full-width row of its own: the three rounds before this
 * one (941, 963, 967) each answered a squeezed title by stacking the groups at a
 * breakpoint, and the user rejected that rendering on sight every time.
 *
 * STACKING IS CONTENT-DRIVEN, NOT BREAKPOINT-DRIVEN (user addendum 13:52). Each
 * column is its own wrapping flex line, so it breaks ITS OWN content only when
 * the row is genuinely too narrow for it — a short header stays on one line at
 * portrait width, and the same header on a desktop viewport stays on one line
 * too. There is deliberately no @media rule here.
 *
 * The title is the greedy column: its `flex-basis:auto` makes its shrink share
 * the largest, so under pressure the outer columns reach their own content
 * width first and stack there, which is what hands the title the width.
 */
const CRITICALITY_STYLE = `<style id="${CRITICALITY_STYLE_ID}">
.card-header-left{display:inline-flex;flex:0 1 auto;flex-wrap:wrap;align-items:baseline;gap:0 8px;min-width:auto;max-width:100%}
.card-header-left>*{min-width:auto;max-width:100%;white-space:nowrap;overflow-wrap:normal}
details:not(.sect)>summary{flex-wrap:nowrap;align-items:baseline;column-gap:7px;row-gap:0;min-width:0;max-width:100%}
details:not(.sect)>summary>.t{flex:1 1 auto;min-width:0;max-width:100%;overflow-wrap:anywhere}
details:not(.sect)>summary>.right{display:inline-flex;flex:0 1 auto;flex-wrap:wrap;justify-content:flex-end;align-items:baseline;column-gap:6px;row-gap:0;min-width:min(100%,3.2rem);max-width:34%;margin-left:auto;padding-left:0;white-space:normal}
details:not(.sect)>summary>.right>*{min-width:0;max-width:100%;white-space:normal;overflow-wrap:break-word}
details:not(.sect)>summary::after{content:"▸";flex:0 0 auto;align-self:baseline;margin-left:4px}
details:not(.sect)[open]>summary::after{content:"▾"}
.criticality{flex:0 1 auto;min-width:auto;max-width:100%;white-space:nowrap;overflow-wrap:normal;border:1px solid currentColor;border-radius:999px;padding:.08em .48em;font-size:.72em;font-weight:700;line-height:1.35}
.criticality-low{background:#dcebd9;color:#24511f}.criticality-med{background:#f3e4ad;color:#684e00}.criticality-high{background:#f3d1cb;color:#7a2115}
.body hr.split{border:0;border-top:1px solid var(--rule,#cdbf9c);margin:10px 0 6px}
.body .status-head{font-weight:700;font-size:.8em;letter-spacing:.03em;color:var(--soft,#7c6c4d);margin-bottom:2px}
.body .desc-missing{font-style:italic;color:var(--warn,#a85f28)}
.body .origin{font-size:.8em;color:var(--soft,#7c6c4d);margin-top:4px}
.body .check-note{font-size:.78em;color:var(--soft,#7c6c4d);margin-top:4px}
.body .dist-head{font-weight:700;font-size:.8em;letter-spacing:.03em;color:var(--soft,#7c6c4d);margin:8px 0 2px}
.body .dist{font-size:.85em;color:var(--soft,#7c6c4d)}
details.sect>summary>.slots{display:block;margin:0 0 8px;font-size:.8em;font-weight:400;color:var(--soft,#7c6c4d);overflow-wrap:anywhere}
</style>`

const criticalityBadge = (level) =>
  level && CRITICALITY_LABELS[level]
    ? `<span class="criticality criticality-${level}">${CRITICALITY_LABELS[level]}</span>`
    : ''

/**
 * Flatten the derived visual group before a card editor applies its strict,
 * head-anchored transformations. The published board groups number + badge so
 * flex wrapping cannot split them into different columns; the editing grammar
 * deliberately continues to use its older, simple number/title sequence.
 */
export function unwrapCardHeaderGroups(html) {
  return String(html ?? '').replace(new RegExp(CARD_HEADER_LEFT_SOURCE, 'g'), '$1')
}

/**
 * Derive every numbered card's criticality badge from the work order.
 *
 * This is deliberately a whole-document render pass rather than another field
 * accepted by the card writers: a typed value could drift, while this pass also
 * repairs already-published and hand-edited cards on the next edit or publish.
 * Summaries without a pure numeric point chip are returned verbatim, including
 * the handover card and the queue's non-point request card.
 */
export function renderCardCriticalities(html, tasksText) {
  const levels = new Map(
    parsePointBlocks(tasksText).map((point) => [String(point.n), criticalityOf(point.body).level]),
  )
  let groups = 0
  let out = String(html ?? '').replace(/<summary>([\s\S]*?)<\/summary>/g, (whole, summary) => {
    const flat = unwrapCardHeaderGroups(summary)
    const { chip } = summaryPoint(flat)
    if (chip == null) return whole
    const clean = flat.replace(CRITICALITY_BADGE_RE, '')
    const badge = criticalityBadge(levels.get(chip))
    groups += 1
    return `<summary>${clean.replace(
      new RegExp(`^(\\s*<span class="num">\\s*${chip}\\s*</span>)`),
      `<span class="${CARD_HEADER_LEFT_CLASS}">$1${badge}</span>`,
    )}</summary>`
  })

  // Remove only the line ending this renderer writes after its style. `\s`
  // includes U+FEFF in ECMAScript; consuming arbitrary trailing whitespace here
  // deleted the live board's BOM after an older render had displaced it.
  const styleRe = new RegExp(
    `<style id="${CRITICALITY_STYLE_ID}">[\\s\\S]*?</style>(?:[\\t ]*\\r?\\n)?`,
    'g',
  )
  out = out.replace(styleRe, '')
  if (!groups) return out
  if (out.includes('</head>')) return out.replace('</head>', `${CRITICALITY_STYLE}\n</head>`)
  // The live headless board starts with BOM, title, metadata and its own
  // stylesheet. That stylesheet's first `</style>` is an unambiguous landmark
  // before any script (whose comments mention `<main>` before the real element),
  // so intervening metadata cannot change this anchor or put CSS in JavaScript.
  const firstStyleEnd = out.search(/<\/style>/i)
  if (firstStyleEnd >= 0) {
    const at = firstStyleEnd + '</style>'.length
    return `${out.slice(0, at)}\n${CRITICALITY_STYLE}${out.slice(at)}`
  }
  // A different headless fragment may have no stylesheet. Keep a leading BOM
  // at byte zero while placing the derived stylesheet before the fragment.
  const bom = out.startsWith('\uFEFF') ? '\uFEFF' : ''
  return `${bom}${CRITICALITY_STYLE}\n${out.slice(bom.length)}`
}

/**
 * A card TITLE as markup-safe text (four-eyes review, 12.08.2026). When the
 * title readers — the gate, the finders, the retitle itself — matched `[^<]*`,
 * a raw `<` in a title made the card unreadable to all of them AND unrepairable
 * by the very command that had written it; a title is still escaped so it can
 * never carry markup. Entity-aware, so a title carried from
 * one card to another does not gain a second `&amp;` on each move.
 */
function escapeCardTitle(text) {
  return String(text ?? '')
    .replace(/&(?!(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);)/gi, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * THE DASH between a legacy title's number and its subject — em, en or plain.
 * ONE definition for every matcher (four-eyes review, 12.08.2026): the strip,
 * the upgrade, the finder and the retitle each carried their own list, and a
 * card written with the plain hyphen fell between them — refused by the gate,
 * upgraded by nothing, found by nothing, and removable by nothing.
 */
const DASH = '[—–-]'

/** Whatever stands inside a title span — bounded by its closing tag, not by `<`. */
const TITLE_TEXT = '((?:(?!</span>)[\\s\\S])*)'

/**
 * Lift every current-work card written BEFORE point 655 into the shape this
 * module now writes: the number out of the title and into the chip, the two
 * state cards marked with their kind.
 *
 * WHY A MIGRATION AND NOT A ONE-OFF FIX. The board is a single living file that
 * is never checked out fresh, so on the day this lands its cards are all in the
 * old shape — and the publish gate refuses a now-card without a chip. The only
 * repair left would be hand-editing the board HTML, which is what wrecked the
 * line endings on 30.07.2026 and stacked three idle cards on the user's phone.
 * Every `board.mjs` edit runs this on the way out instead, so the board heals
 * itself on the next command whatever that command was.
 */
export function upgradeNowCards(html) {
  let out = String(html ?? '')
  for (const [kind, title] of Object.entries(LEGACY_STATE_TITLE)) {
    out = out.replace(
      new RegExp(`<details class="now"([^>]*)>(${WITHIN_CARD}<span class="t">${title}</span>)`, 'g'),
      (_m, attrs, head) => `<details class="now"${attrs.replace(/\s*data-state="[^"]*"/, '')}${STATE_ATTR(kind)}>${head}`,
    )
  }
  return out.replace(
    new RegExp(
      `<details class="now"([^>]*)>(\\s*<summary>)<span class="t">(\\d+)\\s*${DASH}\\s*${TITLE_TEXT}</span>`,
      'g',
    ),
    (_m, attrs, head, point, title) =>
      `<details class="now"${attrs}>${head}${numberChip(point)}<span class="t">${title.trim()}</span>`,
  )
}

/** A card as the plain text it showed — what a removal hands back to be printed. */
const cardText = (card) => String(card).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * The document without the current-work cards that name NEITHER a point NOR a
 * state — the shape no command could otherwise remove (four-eyes review,
 * 12.08.2026). Returns the cleaned document and, for each card removed, its
 * title AND its text: this is the one sweep that removes cards no command
 * named, so what it loses is handed back for the caller to print. The other
 * removals (state writers, projection and derived-card strips, done-card
 * merges, VDZK removal) take only the cards they own.
 *
 * Such a card is refused by the publish gate anyway, and every way of repairing
 * it needs a number it does not have — while a numbered card standing beside it
 * blocks the state writers. So the sanctioned edits drop it, and the board that
 * could not be published becomes publishable by the next command, whichever it
 * was.
 */
export function dropStrayNowCards(html) {
  const dropped = []
  const doc = String(html ?? '')
  // WHERE the card stands decides whether being a state card saves it: the state
  // writers replace only inside the current-work section, so an unnumbered state
  // card that has drifted OUT of it is reachable by nothing else and would stand
  // for ever (four-eyes review, 12.08.2026). Here it is removed and reported,
  // which is the whole point of this being the reporting sweep.
  let inSection = () => true
  try {
    const { from, end } = sectionBounds(doc, 'now')
    inSection = (at) => at >= from && at < end
  } catch {
    /* no section — judge the fragment as it stands */
  }
  const out = doc.replace(/<details class="now"[^>]*>[\s\S]*?<\/details>\s*/g, (card, at) => {
    const summary = (card.match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1] ?? ''
    const title = (summary.match(new RegExp(`<span class="t">${TITLE_TEXT}</span>`)) ?? [])[1] ?? ''
    // A NUMBER, or a state card's own title, is repairable: a numbered card is
    // reached by `title`/`queue`/`done`, and the handover card by `none`. Below,
    // the authenticated derived card and a marked closing card are kept too. A marker alone does not save a card here either, or an
    // impostor wearing one would be exactly as unremovable as before.
    // OUTSIDE THE SECTION NOTHING IS REACHABLE (four-eyes review, 12.08.2026):
    // every writer and every state removal works inside the current-work section,
    // so a card that has drifted out — numbered or not — can be repaired by
    // nothing. It is swept HERE, where the removal is reported, and the
    // `now-card-outside` violation goes with it.
    if (!inSection(at)) {
      dropped.push({ title: title.trim() || '<untitled>', text: cardText(card) })
      return ''
    }
    const { chip, legacy } = summaryPoint(summary)
    if (chip || legacy) return card
    if (isStateCardTitle(title)) return card
    // THE DERIVED CARD IS NOT STRAY (point 749). It carries no number by design
    // and is replaced by the derivation on the very next edit, so sweeping it
    // here would report a "lost" card on every command while removing nothing
    // that was not about to be rewritten anyway.
    if (isTrulyDerivedCard(card)) return card
    // A genuine state card that lost its chip is still replaceable by its own
    // command (`none`, `closing <N>`), so it is kept rather than swept.
    if (/data-state="closing"/.test(card) && looksLikeClosingTitle(title)) return card
    dropped.push({ title: title.trim() || '<untitled>', text: cardText(card) })
    return ''
  })
  return { html: out, dropped }
}

/**
 * The point a SUMMARY names, and where it names it: `{ chip, legacy }`.
 *
 * HEAD-ANCHORED, because that is what the point commands can find (four-eyes
 * review, 12.08.2026). A chip buried behind another span passed the publish gate
 * while `title`, `status`, `queue` and `done` all missed it — a card accepted as
 * numbered that no numbered command could reach. One definition, so the gate and
 * the finders cannot disagree about what "numbered" means.
 */
export function summaryPoint(summary) {
  const text = String(summary ?? '')
  const chip = text.match(new RegExp(`^\\s*${CARD_TITLE_HEAD_SOURCE('(\\d+)')}`))
  if (chip) return { chip: chip[1], legacy: null }
  const legacy = text.match(new RegExp(`^\\s*<span class="t">\\s*(\\d+)\\s*${DASH}`))
  return { chip: null, legacy: legacy ? legacy[1] : null }
}

/** A title without the leading "651 — " a card written before the chip carried. */
function stripPointPrefix(title, point) {
  return String(title ?? '')
    .replace(new RegExp(`^\\s*${point}\\s*${DASH}\\s*`), '')
    .trim()
}

/** The queue card for `point`, or null. Exported so the caller can check first. */
export function queueCard(html, point) {
  const re = new RegExp(`<details>\\s*<summary>${CARD_NUMBER_SOURCE(point)}[\\s\\S]*?</details>\\s*`)
  const m = String(html ?? '').match(re)
  return m ? m[0] : null
}

/**
 * The description a queue card hands on: its description section, or — on a
 * card written before the split — its prose. The generated stub is no prose.
 */
function queueDescription(card) {
  const text = hasCardSections(card) ? descriptionOf(card) : statusOf(card)
  return [QUEUE_STUB_BODY, escapePlain(QUEUE_STUB_BODY)].includes(text.trim()) ? '' : text
}

/**
 * Move a point's card out of the queue and into the current-work section as a
 * `now` card with the given title, times and stamped status.
 *
 * With a `span` (the card-times record, see `recordPromotion`) the header is
 * rendered from the RECORDED start, never from the caller's `times`: a
 * successor session must not overwrite when the work began (user 05.10.2026).
 *
 * This exists because hand-rolling the regex per move kept failing on shell
 * escaping — three times in one day — and a board edit that silently matches
 * nothing is exactly the class of failure the guards were built for.
 */
export function promoteToNow(html, point, { title, times, status, stamp = berlinStamp(), description = '', queueData = null, span = null }) {
  const card = queueCard(html, point)
  if (!card) throw new Error(`board: no queue card for point ${point}`)
  if (!title || !status) throw new Error('board: promote needs a title and a status')
  // THE QUEUE TITLE IS THE NOW-CARD'S TITLE, so the rule that governs one governs
  // the other (four-eyes review, 12.08.2026): promoting a card titled
  // "Vorbereitung" would write exactly the card the publish gate refuses.
  const subject = stripPointPrefix(title, point)
  if (stageOnlyTitle(subject) || looksLikeClosingTitle(subject)) {
    throw new Error(
      `board: the queue card for point ${point} is titled "${title}", which names a STAGE rather ` +
        'than a subject — the promoted card would say nothing about the point, or claim to be the ' +
        `closing card. Give it a subject first: node scripts/board-queue.mjs set ${point} --title "<Betreff>"`,
    )
  }
  const now =
    `<details class="now">\n  <summary>${numberChip(point)}<span class="t">${escapeCardTitle(stripPointPrefix(title, point))}</span>` +
    `<span class="right"><span class="meta">${span ? cardTimeLine(span) : times ?? stamp}</span></span></summary>\n` +
    `  <div class="body">\n${renderCardSections({
      description: String(description ?? '').trim() || queueDescription(card) || queuedDescription(queueData, point),
      status: stripLeadingTitle(status, subject),
      stamp,
    })}\n  </div>\n</details>\n`
  // Both state cards go with it (points 470/544): the moment a point is current
  // work, "nothing is running" is false and "only closing duties are left" is
  // false, and leaving one standing is how the board came to say two things at
  // once.
  return insertAsFirstNowCard(stripStateCards(html.replace(card, '')), now)
}

/**
 * Put a rendered card at the TOP of the current-work section. The order is
 * cosmetic between renders — the focus reconciliation matches the declared
 * focus against ANY now-card, and `reconcileNowProjection` reorders the
 * section itself (the focused strand first; point 713) — but the point just
 * taken up is also the point just focused, so leading with it matches what
 * the next render decides anyway.
 */
function insertAsFirstNowCard(html, card) {
  // The same structural rule as every read (seventh cross-review): the writer
  // must not insert after a heading that only LOOKS like the section.
  const { from } = sectionBounds(html, 'now')
  return `${html.slice(0, from)}\n${card}${html.slice(from).replace(/^\n/, '')}`
}

/** The decision log's heading (user order 22.09.2026): the fifth section. */
export const DECISION_LOG_TITLE = 'Entscheidungsprotokoll'

/** The five section headings, in the order the board fixes them. */
const HEAD = {
  now: '<summary><h2>Woran ich gerade arbeite</h2></summary>',
  vdzk: '<summary><h2>Von dir zu klären</h2></summary>',
  queue: '<summary><h2>Warteschlange</h2></summary>',
  done: '<summary><h2>Erledigt</h2></summary>',
  log: `<summary><h2>${DECISION_LOG_TITLE}</h2></summary>`,
  backlog: `<summary><h2>${BACKLOG_TITLE}</h2></summary>`,
}

/** The wrapper every section heading lives directly inside. */
const SECT_OPEN = '<details class="sect">'

/** What may follow a heading's `</h2>`: the derived slot line, then the summary's closer. */
const SLOT_TAIL_RE = /^(?:<span class="slots">[^<]*<\/span>)?<\/summary>/

/**
 * Where a section's content begins and ends. Throws rather than guessing.
 *
 * The heading counts ONLY inside its own `<details class="sect">` wrapper
 * (seventh cross-review): a bare `indexOf(head)` accepted a heading orphaned
 * by damage, or one standing unescaped inside a card's prose — and the slice
 * then treated the FOREIGN region after it as the section, which the render
 * could project into and the comparison would bless. An occurrence not
 * directly preceded by the wrapper is no heading; none left, or more than one
 * left, refuses by name — the fail-closed callers propagate, the fail-open
 * ones already catch. Only WHITESPACE may stand between the wrapper and its
 * heading, in ANY amount (eighth cross-review): a 32-character lookback cap
 * rejected a legitimately deep indent, and formatting depth is not damage.
 */
export function sectionBounds(html, key) {
  const head = HEAD[key]
  const text = String(html ?? '')
  // The heading may carry the derived slot line below its <h2> (board-slots-core).
  const open = head.slice(0, -'</summary>'.length)
  const hits = []
  for (let at = text.indexOf(open); at >= 0; at = text.indexOf(open, at + open.length)) {
    const rest = SLOT_TAIL_RE.exec(text.slice(at + open.length))
    if (rest && text.slice(0, at).trimEnd().endsWith(SECT_OPEN)) hits.push({ at, length: open.length + rest[0].length })
  }
  if (hits.length === 0) {
    throw new Error(
      text.includes(open)
        ? `board: the ${key} section heading stands outside its <details class="sect"> wrapper — ` +
          'structural damage, refusing to guess the section'
        : `board: section not found: ${key}`,
    )
  }
  if (hits.length > 1) {
    throw new Error(`board: the ${key} section heading appears ${hits.length} times — refusing to guess the section`)
  }
  const from = hits[0].at + hits[0].length
  // THE SECTION ENDS AT ITS OWN CLOSER, COUNTED (ninth cross-vendor round).
  // Two cheaper answers were tried and both fail open: the next
  // `<details class="sect">` token can stand inside authored prose, and the
  // last `</details>` before it is just as likely to be a CARD's closer as the
  // wrapper's. Counting the nesting is the only reading that cannot be fooled
  // by what a card says, and a wrapper that never closes is structural damage —
  // swallowing the rest of the document instead was the fail-open under a
  // preflight that must fail closed.
  const tag = /<details\b[^>]*>|<\/details\s*>/g
  tag.lastIndex = from
  let depth = 1
  let close = -1
  for (let m = tag.exec(text); m; m = tag.exec(text)) {
    depth += m[0].startsWith('</') ? -1 : 1
    if (depth === 0) {
      close = m.index
      break
    }
  }
  if (close < 0) {
    throw new Error(
      `board: the ${key} section is never closed — structural damage, refusing to guess the section`,
    )
  }
  const end = text[close - 1] === '\n' ? close - 1 : close
  return { from, end }
}

/**
 * A current-work card's summary head for `point`, in BOTH shapes: the numbered
 * chip it carries since point 655, and the leading title number of a card
 * written before that. One source for every matcher, so the writer and the
 * finders cannot drift apart — the drift that made `CLOSING_WORK_TITLE`
 * unreplaceable in the first place.
 */
const NOW_HEAD = (point) =>
  `<details class="now"[^>]*>\\s*<summary>\\s*(?:${CARD_NUMBER_SOURCE(point)}|<span class="t">\\s*${point}\\s*${DASH})`

/** The current-work card for `point`, or null. Searched in its own section. */
export function nowCard(html, point) {
  const re = new RegExp(`${NOW_HEAD(point)}[\\s\\S]*?</details>\\s*`)
  const m = nowSectionSlice(html).text.match(re)
  return m ? m[0] : null
}

/**
 * The current-work SECTION as `{ from, end, text }`. THROWS when the heading
 * is missing (sixth cross-review): the old whole-document fallback let a
 * render read cards out of foreign sections and let the comparison bless the
 * result — a structural fail-open under a preflight that must fail CLOSED. A
 * caller with a deliberate fragment semantics (`setCardTitle`, which rewrites
 * one card by its head) opts in with `whenMissing: 'document'`; nothing gets
 * the whole document as "the section" by default any more.
 */
function nowSectionSlice(html, { whenMissing = 'throw' } = {}) {
  const text = String(html ?? '')
  try {
    const { from, end } = sectionBounds(text, 'now')
    return { from, end, text: text.slice(from, end) }
  } catch (e) {
    // The ONE sanctioned fragment semantics, and it is opt-in per call: a
    // caller that rewrites ONE card by its `<details class="now">` head reads
    // nothing out of a foreign section — that markup exists nowhere else — so
    // a bare card fragment is a legitimate input for it. The render and the
    // comparison never pass this: for them a missing section is the
    // fail-closed refusal above.
    if (whenMissing !== 'document') throw e
    return { from: 0, end: text.length, text }
  }
}

/** A card's authored body text, stamp spans stripped — the prose a render owes. */
function cardBodyText(card) {
  const body = (String(card).match(/<div class="body">([\s\S]*?)<\/div>/) ?? [])[1] ?? ''
  return [...body.matchAll(/<p>([\s\S]*?)<\/p>/g)]
    .map((m) => m[1].replace(/<span class="stamp">[\s\S]*?<\/span>\s*/g, '').trim())
    .filter(Boolean)
    .join('\n\n')
}

/** Every complete current-work card in section order, with its exact bytes. */
function projectedNowCards(html, knownPoints = []) {
  const section = nowSectionSlice(html).text
  return [...section.matchAll(/<details class="now"[^>]*>[\s\S]*?<\/details>\s*/g)].map((match) => {
    const summary = (match[0].match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1] ?? ''
    const { chip } = summaryPoint(summary)
    const title = (summary.match(new RegExp(`<span class="t">${TITLE_TEXT}</span>`)) ?? [])[1]
    const legacy = pointOwnershipFromTitle(title, { knownPoints, allowUnseparatedSingle: true }).points[0] ?? null
    const rawPoint = chip ?? legacy
    return { point: rawPoint == null ? null : Number(rawPoint), html: match[0], at: match.index }
  })
}

/**
 * A card that REALLY is the closing state (point 544): the marker AND the
 * composed closing title. It carries its point's chip since point 655, and that
 * point is TICKED by design — so the projection and the comparison must judge
 * it as a state card, never as numbered work whose point has no active record.
 * Reading it as work made the point-713 render delete the one card whose whole
 * job is to stand after the tick.
 */
function isTrulyClosingCard(card) {
  return /data-state="closing"/.test(String(card ?? '')) && isTrulyStateCard(card, 'closing')
}

const pointsInSection = (html, key) => {
  try {
    const { from, end } = sectionBounds(html, key)
    const section = String(html).slice(from, end)
    return [...section.matchAll(/class="(?:num|t)">\s*(\d+)/g)].map((m) => Number(m[1]))
  } catch {
    return []
  }
}

/** The parser-distinct honest zero state — deliberately not a `.now` card. */
export const NOW_EMPTY_STATE_TEXT = 'Gerade ist kein Punkt nachweisbar in Arbeit.'
export const NOW_EMPTY_STATE_MARKUP =
  `<p class="now-empty" data-state="idle">${NOW_EMPTY_STATE_TEXT}</p>`

const emptyStatePattern = () => /<p class="now-empty" data-state="idle">[\s\S]*?<\/p>\s*/g

/**
 * Compare the rendered numbered membership with the normalized active record.
 * This is shared by the fail-open Stop hook and fail-closed publish preflight.
 */
export function compareNowProjection(html, expectedPoints, { knownPoints = null, focusPoint = null } = {}) {
  try {
    // A document without the now-section heading is judged NOWHERE: the lenient
    // slice would read cards from any section as the projection and bless the
    // result, leaving the fail-closed preflight open (fifth cross-vendor round,
    // pass 2). A missing section refuses by name, never guesses.
    try {
      sectionBounds(String(html ?? ''), 'now')
    } catch {
      return {
        ok: false,
        error: 'the current-work section heading is missing — nothing to compare against',
        missing: [],
        extra: [],
        duplicates: [],
      }
    }
    const expected = Array.isArray(expectedPoints) ? expectedPoints.map(Number) : []
    if (expected.some((n) => !Number.isInteger(n) || n <= 0) || new Set(expected).size !== expected.length) {
      return { ok: false, error: 'the expected active-point set is malformed', missing: [], extra: [], duplicates: [] }
    }
    const expectedKnown = knownPoints instanceof Set ? new Set([...knownPoints, ...expected]) : new Set(expected)
    const cards = projectedNowCards(html, expectedKnown)
    // THE CLOSING CARD IS A STATE, NOT WORK (point 544; regression via point
    // 713): counted into the numbered membership it turned "extra"/"unknown"
    // the moment its point was ticked — which is the only moment it exists.
    const closingCards = cards.filter((card) => isTrulyClosingCard(card.html))
    const actual = cards
      .filter((card) => card.point != null && !isTrulyClosingCard(card.html))
      .map((card) => card.point)
    const counts = new Map()
    for (const point of actual) counts.set(point, (counts.get(point) ?? 0) + 1)
    const expectedSet = new Set(expected)
    const actualSet = new Set(actual)
    const missing = expected.filter((point) => !actualSet.has(point))
    const extra = [...actualSet].filter((point) => !expectedSet.has(point)).sort((a, b) => a - b)
    const duplicates = [...counts].filter(([, count]) => count > 1).map(([point]) => point).sort((a, b) => a - b)
    const known = knownPoints instanceof Set ? knownPoints : null
    const unknown = known ? [...actualSet].filter((point) => !known.has(point)).sort((a, b) => a - b) : []
    const elsewhere = new Map()
    // ERLEDIGT IS HISTORY, NOT A COMPETING SECTION (sixth cross-vendor round):
    // `toDone` states the lifecycle — "a point comes back into current work
    // whenever a session boundary or a follow-up reopens it" — and keeps its one
    // archive card. Counting that card as a cross-section conflict made every
    // reopened point unpublishable, with nothing that could resolve it short of
    // deleting written history. A queue or clarification copy stays a real
    // conflict: those say the point is waiting, which contradicts running.
    for (const [key, label] of [['vdzk', 'Von dir zu klären'], ['queue', 'Warteschlange']]) {
      for (const point of pointsInSection(html, key)) {
        if (!expectedSet.has(point)) continue
        if (!elsewhere.has(point)) elsewhere.set(point, [])
        if (!elsewhere.get(point).includes(label)) elsewhere.get(point).push(label)
      }
    }
    const crossSection = [...elsewhere].map(([point, sections]) => ({ point, sections }))
    // THE FOCUS IS CHECKED, NOT ONLY RENDERED (ninth cross-vendor round): the
    // render puts the focused strand first, but the comparison never looked at
    // the focus at all — so a board whose focus names a point with no card, or
    // whose focused card is not the one standing first, passed the fail-closed
    // preflight while the render's own rule was broken. Both halves have to
    // agree about the same thing or neither means anything.
    const focused = Number(focusPoint)
    const focusChecked = Number.isInteger(focused) && focused > 0
    // A focus still naming the just-ticked point is REPRESENTED by its closing
    // card — the card names exactly that point.
    const focusUnrepresented = focusChecked && !actualSet.has(focused)
      && !closingCards.some((card) => card.point === focused)
    const focusMisplaced = focusChecked && focusUnrepresented === false && actualSet.has(focused) && actual[0] !== focused
    const emptyStateCount = (nowSectionSlice(html).text.match(emptyStatePattern()) ?? []).length
    const unnumbered = cards.filter((card) => card.point == null && !isTrulyClosingCard(card.html))
    const unnumberedCards = unnumbered.length
    const idleCards = unnumbered.filter((card) => isTrulyStateCard(card.html, 'idle')).length
    const handoverCards = unnumbered.filter((card) => isHandoverCard(card.html)).length
    // Every unnumbered card that is neither the idle claim, a derived card, nor
    // the ONE sanctioned handover card (sixth cross-vendor round).
    const derivedCards = unnumbered.filter((card) => isTrulyDerivedCard(card.html)).length
    const strayCards = unnumberedCards - idleCards - derivedCards - Math.min(handoverCards, 1)
    // Verified zero has two authored honest forms (second cross-vendor review;
    // the closing card below is the third): the one
    // authored idle card carrying the written handover reason, or — when nobody
    // wrote one — exactly the one parser-distinct empty element. Never both,
    // never a stack, and never a non-idle card standing in for either.
    // …and beside expected active work, NEITHER zero-claim form may stand: an
    // idle card or the empty element next to numbered cards is the board
    // saying two things at once (second cross-vendor round).
    // NOR ANY OTHER UNNUMBERED CARD (sixth cross-vendor round): only the idle
    // form was counted, so an arbitrary hand-written `.now` card stood visibly
    // in the section, belonged to no active point, and the fail-closed publish
    // preflight blessed it as a faithful projection. Beside active work the
    // section holds only numbered cards, derived cards and at most one handover
    // card; the render refuses the same state,
    // so the two halves cannot disagree about it.
    // AND THE DERIVED STATE CARD IS EXEMPT HERE TOO (point 935, measured on the
    // live board): the exemption existed only in the branch below, so a machine
    // decision or a pause standing while nothing ran made the section
    // unpublishable — in the exact state every session ends in. The card is
    // rendered by this module from state kept elsewhere, carries no authored
    // text and claims nothing about what is running, which is the same reason
    // it may stand beside active work.
    const claimCards = unnumberedCards - derivedCards
    // …and there is at most ONE of them (point 935's review): subtracting every
    // derived card without bounding the count let a stack of them cancel the
    // zero claim out, so damaged machine state was blessed instead of refused.
    // This module renders exactly one; a second is never something it wrote.
    const duplicateDerived = derivedCards > 1
    // The closing card is the THIRD honest zero-work form (point 544): while it
    // stands, neither the idle card nor the empty element may — and beside
    // expected active work it is the same contradiction the idle card would be.
    const closingClaim = closingCards.length > 0
    const closingBesideWork = expected.length > 0 && closingClaim
    const duplicateClosing = closingCards.length > 1
    const emptyStateWrong = expected.length === 0
      ? (idleCards === 1
          ? emptyStateCount !== 0 || claimCards !== 1 || closingClaim
          : closingClaim
            ? emptyStateCount !== 0 || claimCards > 0
            : emptyStateCount !== 1 || claimCards > 0)
      : emptyStateCount > 0 || idleCards > 0 || strayCards > 0
    return {
      ok: !missing.length && !extra.length && !duplicates.length && !unknown.length && !crossSection.length
        && !emptyStateWrong && !duplicateDerived && !focusUnrepresented && !focusMisplaced
        && !closingBesideWork && !duplicateClosing,
      closingBesideWork,
      duplicateClosing,
      closingCards: closingCards.length,
      duplicateDerived,
      focusPoint: focusChecked ? focused : null,
      focusUnrepresented,
      focusMisplaced,
      missing,
      extra,
      duplicates,
      unknown,
      crossSection,
      emptyStateCount,
      unnumberedCards,
      idleCards,
      strayCards,
    }
  } catch (error) {
    return { ok: false, error: error?.message ?? String(error), missing: [], extra: [], duplicates: [] }
  }
}

/** The one sentence an unwritten stub says; renderNowStub may append carried prose after it. */
const NOW_STUB_TEXT = 'Diese Karte braucht noch ihren handgeschriebenen Text.'

/** The stub's title when nothing names the point — the last rung of `stubTitleSources`. */
const NOW_STUB_TITLE = 'Text für diesen Punkt fehlt noch'

/** A visible placeholder; its copy is explicitly not mistaken for authored prose.
 *  `carried` is authored text rescued from the idle card the render replaces —
 *  it rides in the stub's body so the transition never blanks what a session
 *  wrote (fifth cross-vendor round, pass 2). `title` and `queued` come from
 *  `stubTitleSources`: the point keeps its name and its queue prose when the
 *  projection moves it out of the queue (user 05.10.2026). */
function renderNowStub(point, { stamp = berlinStamp(), carried = '', title = '', queued = '' } = {}) {
  const note = String(carried ?? '').trim()
  const fromQueue = String(queued ?? '').trim()
  // The queue prose is the point's description; the stub text is its status.
  const text = [NOW_STUB_TEXT, note ? `Aus der Übergabekarte übernommen: ${note}` : ''].filter(Boolean).join('\n\n')
  const heading = stripPointPrefix(String(title ?? '').trim(), point) || NOW_STUB_TITLE
  return (
    `<details class="now" data-state="stub">\n  <summary>${numberChip(point)}` +
    `<span class="t">${escapeCardTitle(heading)}</span>` +
    `<span class="right"><span class="meta">${stamp}</span></span></summary>\n` +
    `  <div class="body">\n${renderCardSections({ description: fromQueue, status: text, stamp })}\n` +
    '  </div>\n</details>\n'
  )
}

/** Plain text as card markup (the queue data file stores plain text). */
const escapePlain = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A first body line is a fallback title, so it is cut like a work-order headline. */
function titleFromLine(line, maxLength = 90) {
  const first = String(line ?? '').split('\n')[0].trim()
  return first.length > maxLength ? `${first.slice(0, maxLength - 1).trimEnd()}…` : first
}

/**
 * Where a newly projected stub takes its title and prose from (user 05.10.2026:
 * a stub titled only "Text für diesen Punkt fehlt noch" hid for hours what was
 * being worked on, although the queue card the projection removed had named it).
 * In this order: the point's queue card on the board (title and body), the entry
 * in `.claude/board-queue.json` (`queueData`; title, else the first body line),
 * the work-order headline (`titles`). The placeholder stands only when none of
 * them exists. The queue's own "Punkt N" fallback and its stub body name nothing
 * and are skipped.
 */
function stubTitleSources(source, points, { queueData = null, titles = {} } = {}) {
  const wanted = new Set(points)
  const out = new Map()
  const unnamed = (title, point) => !title || title === `Punkt ${point}`
  const stubBodies = new Set([QUEUE_STUB_BODY, escapePlain(QUEUE_STUB_BODY)])
  let cards = []
  try {
    const { from, end } = sectionBounds(source, 'queue')
    cards = [...source.slice(from, end).matchAll(/<details>\s*<summary>[\s\S]*?<\/details>/g)].map((m) => m[0])
  } catch {
    cards = []
  }
  for (const card of cards) {
    const point = Number((card.match(/class="num">\s*(\d+)/) ?? [])[1])
    if (!wanted.has(point) || out.has(point)) continue
    const title = ((card.match(/<span class="t">([^<]*)<\/span>/) ?? [])[1] ?? '').trim()
    const queued = (hasCardSections(card) ? descriptionOf(card) : cardBodyText(card))
      .split('\n\n')
      .filter((p) => !stubBodies.has(p))
      .join('\n\n')
    out.set(point, { title: unnamed(title, point) ? '' : title, queued })
  }
  const stored = queueData && typeof queueData === 'object' && queueData.points && typeof queueData.points === 'object'
    ? queueData.points
    : {}
  for (const point of wanted) {
    const have = out.get(point) ?? { title: '', queued: '' }
    const entry = stored[point] && typeof stored[point] === 'object' ? stored[point] : {}
    const body = (Array.isArray(entry.body) ? entry.body : [entry.body])
      .filter((p) => typeof p === 'string' && p.trim())
      .map((p) => p.trim())
    const storedTitle = typeof entry.title === 'string' ? entry.title.trim() : ''
    const headline = typeof titles?.[point] === 'string' ? titles[point].trim() : ''
    const title = have.title
      || (storedTitle ? escapePlain(storedTitle) : '')
      || (body.length ? escapePlain(titleFromLine(body[0])) : '')
      || escapePlain(headline)
    const queued = have.queued || body.map(escapePlain).join('\n\n')
    out.set(point, { title, queued })
  }
  return out
}

/** Remove queue copies for points whose membership is now derived as active. */
function stripProjectedQueueCards(html, points) {
  const wanted = new Set(points)
  if (!wanted.size) return String(html ?? '')
  try {
    const source = String(html ?? '')
    const { from, end } = sectionBounds(source, 'queue')
    const section = source.slice(from, end).replace(/<details>\s*<summary>[\s\S]*?<\/details>\s*/g, (card) => {
      const point = Number((card.match(/class="num">\s*(\d+)/) ?? [])[1])
      return wanted.has(point) ? '' : card
    })
    return source.slice(0, from) + section + source.slice(end)
  } catch {
    return String(html ?? '')
  }
}

/**
 * Project the numbered now-card set while retaining every surviving card byte
 * for byte. `transformExisting` exists only to make the loss-prevention
 * invariant directly testable; production uses the identity transform.
 */
export function reconcileNowProjection(
  html,
  expectedPoints,
  {
    focusPoint = null,
    stamp = berlinStamp(),
    transformExisting = (card) => card,
    queueData = null,
    titles = {},
  } = {},
) {
  const source = String(html ?? '')
  // A missing now-section heading REFUSES (fifth cross-vendor round, pass 2):
  // the lenient slice treated the whole document as the section, so the render
  // deleted cards out of foreign sections and inserted stubs outside any.
  let bounds
  try {
    bounds = sectionBounds(source, 'now')
  } catch (error) {
    // The CAUSE survives the refusal (ninth cross-vendor round): a heading that
    // is missing, doubled, standing outside its wrapper or never closed are four
    // different repairs, and one generic sentence sent every one of them looking
    // for a heading that was there all along.
    throw new Error(`board: refusing to project the now-section — ${error?.message ?? error}`)
  }
  const expected = Array.isArray(expectedPoints) ? expectedPoints.map(Number) : []
  if (expected.some((n) => !Number.isInteger(n) || n <= 0) || new Set(expected).size !== expected.length) {
    throw new Error('board: active-point projection is malformed')
  }
  const cards = projectedNowCards(source, new Set(expected))
  // The closing card is a STATE (point 544): it carries the chip of a point
  // that is ticked by design, so reading it as numbered work made this render
  // delete it silently (regression via point 713). It is kept like the idle
  // handover card — and refused beside active work, like the idle card.
  const closingCards = cards.filter((card) => isTrulyClosingCard(card.html))
  if (expected.length > 0 && closingCards.length > 0) {
    throw new Error(
      `board: refusing to render active point(s) ${expected.join(', ')} beside the standing closing ` +
        'card — the board would contradict itself in one screen. Promote the work through board.mjs ' +
        '(now/done --next), which replaces the state card.',
    )
  }
  const numbered = cards.filter((card) => card.point != null && !isTrulyClosingCard(card.html))
  const counts = new Map()
  for (const card of numbered) counts.set(card.point, (counts.get(card.point) ?? 0) + 1)
  const conflicts = [...counts].filter(([, count]) => count > 1).map(([point]) => point)
  if (conflicts.length) throw new Error(`board: conflicting current-work copies for point(s) ${conflicts.join(', ')}`)
  const unnumbered = cards.filter((card) => card.point == null && !isTrulyClosingCard(card.html))
  // …and the derived state card is not one of them (point 935): it is exempt
  // beside active work for reasons that hold just as well beside none, and
  // refusing it here made the board unpublishable at every session boundary
  // where a machine decision or a pause still stood.
  if (
    expected.length === 0 &&
    unnumbered.some((card) => !isTrulyStateCard(card.html, 'idle') && !isTrulyDerivedCard(card.html))
  ) {
    throw new Error('board: refusing to replace an authored unnumbered non-idle card with the empty-state element')
  }
  // The idle card claims "nothing is running". BESIDE numbered cards that is
  // the board saying two things at once — refused, because dropping either
  // side here would blank authored text; only a hand-edit can reach the pair
  // (the sanctioned writers refuse or strip it). Standing ALONE it is the
  // legitimate lifecycle moment "idleness ends, work resumes": the render
  // REPLACES it with the derived cards, exactly as `promoteToNow` does — a
  // throw here killed that transition on the publish path (fourth
  // cross-vendor round).
  if (
    expected.length > 0 &&
    numbered.length > 0 &&
    unnumbered.some((card) => isTrulyStateCard(card.html, 'idle'))
  ) {
    throw new Error(
      `board: refusing to render active point(s) ${expected.join(', ')} beside the standing ` +
        '"nothing is running" card — the board would contradict itself in one screen. Promote the ' +
        'work through board.mjs (now/done --next), which replaces the state card.',
    )
  }

  // AND NO OTHER UNNUMBERED CARD STANDS BESIDE ACTIVE WORK (sixth cross-vendor
  // round). Such a card used to be kept byte for byte and then blessed by the
  // comparison, so the section carried something the active-work record does
  // not know about. No sanctioned writer can create one — every point command
  // needs the number it lacks, and the handover card is the idle form refused
  // above — so this is a hand edit, and it is said out loud rather than
  // silently carried or silently dropped.
  // THE DERIVED STATE CARD IS NOT A STRAY (eighth cross-vendor round): this
  // module renders it itself, it is unnumbered by design, and it is documented
  // to stand BESIDE running work — a paused batch still has a running point.
  // Refusing it here would have broken every pause and automatic-decision
  // projection.
  const stray = unnumbered.filter(
    (card) =>
      !isTrulyStateCard(card.html, 'idle') &&
      !isTrulyDerivedCard(card.html) &&
      !isHandoverCard(card.html),
  )
  if (expected.length > 0 && stray.length > 0) {
    throw new Error(
      `board: ${stray.length} unnumbered current-work card(s) stand beside active point(s) ` +
        `${expected.join(', ')} and belong to none of them. The section is the derived set beside the one ` +
        'handover card: give the card its point with node scripts/board.mjs now <N> "<Text>", or remove it.',
    )
  }

  // The lone idle card's authored handover prose is CARRIED, never dropped
  // with the card (point 491's lesson; fifth cross-vendor round, pass 2): when
  // active work replaces the idle state, the written reason moves into the
  // first created stub instead of vanishing with the `return ''` below.
  const carried = expected.length > 0
    ? unnumbered
        .filter((card) => isTrulyStateCard(card.html, 'idle'))
        .map((card) => cardBodyText(card.html))
        .filter(Boolean)
        .join('\n\n')
    : ''

  const byPoint = new Map(numbered.map((card) => [card.point, card.html]))
  const kept = []
  for (const point of expected) {
    const original = byPoint.get(point)
    if (!original) continue
    const transformed = String(transformExisting(original, point) ?? '')
    if (transformed !== original) {
      throw new Error(`board: reconciliation would rewrite or blank authored prose for point ${point}`)
    }
    kept.push({ point, html: original })
  }

  // Focus is the only permitted reorder; every other card keeps its previous
  // relative order, independent of insertion time. THE FOCUS LEADS EVEN WHEN IT
  // IS NEW (sixth cross-vendor round): the reorder used to run over the
  // SURVIVORS alone, so opening the focused strand — the very moment the focus
  // moves — left the older card first and contradicted the stated order.
  const previous = numbered.map((card) => card.point).filter((point) => new Set(expected).has(point))
  const survivorMap = new Map(kept.map((card) => [card.point, card.html]))
  const newPoints = expected.filter((point) => !survivorMap.has(point))
  const focused = Number(focusPoint)
  const sequence = [...previous, ...newPoints]
  const displayOrder = Number.isInteger(focused) && sequence.includes(focused)
    ? [focused, ...sequence.filter((point) => point !== focused)]
    : sequence
  // Unreachable today (idle beside numbered work threw above, so a carried
  // text always meets an all-stub render) — but if a future path got here with
  // prose and nowhere to put it, refusing beats blanking it.
  if (carried && newPoints.length === 0) {
    throw new Error("board: reconciliation would drop the idle card's authored prose with nowhere to carry it")
  }
  // The carried prose rides in the first CREATED stub, which is a question of
  // creation order, not of where the focus puts it on screen.
  const named = stubTitleSources(source, newPoints, { queueData, titles })
  const stubs = new Map(
    newPoints.map((point, index) => [
      point,
      renderNowStub(point, { stamp, carried: index === 0 ? carried : '', ...named.get(point) }),
    ]),
  )
  const ordered = displayOrder.map((point) => ({ point, html: survivorMap.get(point) ?? stubs.get(point) }))

  const now = { ...bounds, text: source.slice(bounds.from, bounds.end) }
  let derivedKept = 0
  let closingKept = 0
  let remainder = now.text
    .replace(/<details class="now"[^>]*>[\s\S]*?<\/details>\s*/g, (card) => {
      // The closing card survives byte for byte — ONE of them (the beside-work
      // contradiction threw above, so expected is empty here); a duplicate is
      // damaged state and normalised away like a stacked derived card.
      if (isTrulyClosingCard(card)) {
        closingKept += 1
        return closingKept > 1 ? '' : card
      }
      const summary = (card.match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1] ?? ''
      const { chip, legacy } = summaryPoint(summary)
      if (chip != null || legacy != null) return ''
      // ONE derived state card, never a stack (point 935's review). This module
      // renders it and it holds no information of its own — `stripDerivedStateCard`
      // is documented safe to call unconditionally for exactly that reason — so a
      // duplicate is damaged machine state that is normalised away rather than
      // carried. The comparison refuses the stack it would otherwise have blessed.
      if (isTrulyDerivedCard(card)) {
        derivedKept += 1
        return derivedKept > 1 ? '' : card
      }
      // Active work ENDS the idle state: a lone idle card is replaced by the
      // derived cards (the beside-numbered contradiction threw above).
      if (expected.length > 0 && isTrulyStateCard(card, 'idle')) return ''
      return card
    })
    .replace(emptyStatePattern(), '')
    .trim()
  // Verified zero NEVER blanks what a session wrote (second cross-vendor
  // review): the idle card `done --none` puts up carries the handover reason
  // the reader opens the board for, so it survives the render byte for byte.
  // The generic empty element is only the fallback when nobody wrote anything.
  if (expected.length === 0) {
    // THE ZERO CLAIM IS MADE EVEN WHEN THE DERIVED CARD FILLS THE SECTION
    // (point 935): the remainder was only tested for emptiness, so a standing
    // machine decision suppressed the empty element and the comparison then
    // found no zero claim at all. "Nothing is running" and "this is what the
    // machine decided" are two statements, and the reader is owed both.
    // …and the closing card is the third honest zero-work form (point 544):
    // while it stands, adding the empty element would stack two claims.
    const claims = unnumbered.some((card) => isTrulyStateCard(card.html, 'idle')) || closingCards.length > 0
    if (!claims) remainder = remainder ? `${remainder}\n${NOW_EMPTY_STATE_MARKUP}` : NOW_EMPTY_STATE_MARKUP
  }
  else remainder = `${ordered.map((card) => card.html).join('')}${remainder ? `\n${remainder}` : ''}`.trimEnd()
  const projected = source.slice(0, now.from) + `\n${remainder}\n` + source.slice(now.end).replace(/^\n/, '')
  return stripProjectedQueueCards(projected, expected)
}

/** Fail-closed publish preflight: source, render and exact check are one pure step. */
export function projectNowForPublish(
  html,
  activeWork,
  { knownPoints = null, stamp = berlinStamp(), queueData = null, titles = {} } = {},
) {
  if (!activeWork || activeWork.ok !== true || !Array.isArray(activeWork.points)) {
    const why = activeWork?.errors?.join('; ') || 'the active-work source is unreadable'
    throw new Error(`active-work source unresolved: ${why}`)
  }
  const projected = reconcileNowProjection(html, activeWork.points, {
    focusPoint: activeWork.focusPoint,
    stamp,
    queueData,
    titles,
  })
  const comparison = compareNowProjection(projected, activeWork.points, {
    knownPoints,
    focusPoint: activeWork.focusPoint ?? null,
  })
  if (!comparison.ok) {
    const facts = [
      comparison.missing?.length ? `missing ${comparison.missing.join(', ')}` : '',
      comparison.extra?.length ? `extra ${comparison.extra.join(', ')}` : '',
      comparison.duplicates?.length ? `duplicate ${comparison.duplicates.join(', ')}` : '',
      comparison.unknown?.length ? `unknown ${comparison.unknown.join(', ')}` : '',
      comparison.crossSection?.length
        ? `cross-section ${comparison.crossSection.map((item) => item.point).join(', ')}`
        : '',
      comparison.focusUnrepresented ? `the focus names point ${comparison.focusPoint}, which has no card` : '',
      comparison.focusMisplaced ? `the focused point ${comparison.focusPoint} does not stand first` : '',
      comparison.duplicateDerived ? 'more than one derived state card stands in the section' : '',
    ].filter(Boolean)
    throw new Error(`now-section exact-set preflight failed: ${facts.join('; ') || comparison.error || 'state mismatch'}`)
  }
  return { html: projected, comparison }
}

/** "~2,5 h · Feature" → 2.5; anything without an hour figure → null. */
export function estimateHours(meta) {
  const m = String(meta ?? '').match(/~\s*(\d+(?:[.,]\d+)?)\s*h/)
  return m ? Number(m[1].replace(',', '.')) : null
}

/** 2.5 → "~2,5 h" — the queue header's own notation (German decimal comma). */
export function hoursLabel(hours) {
  const rounded = Math.max(0.5, Math.round(hours * 2) / 2)
  return `~${String(rounded).replace('.', ',')} h`
}

/** "16:20" + 2.5 → "18:50", wrapping past midnight. */
export function addHours(stamp, hours) {
  const m = String(stamp ?? '').match(/^(\d{1,2}):(\d{2})$/)
  if (!m) throw new Error(`board: not a HH:MM stamp: ${stamp}`)
  const total = (Number(m[1]) * 60 + Number(m[2]) + Math.round(hours * 60) + 1440 * 2) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** The difference between the two stamps of a now-card header, in hours. */
export function spanHours(times, { now = new Date(), recorded = null } = {}) {
  // THE RECORD FIRST (second cross-vendor round): its timestamps are exact,
  // where a header without a year can only be placed by context.
  if (recorded?.start && (recorded.end || recorded.eta)) {
    return (new Date(recorded.end ?? recorded.eta) - new Date(recorded.start)) / 3600000
  }
  const stamp = '(?:(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2})?\\s+)?~?\\s*(\\d{1,2}):(\\d{2})'
  const m = String(times ?? '').match(new RegExp(`${stamp}\\s*[·–]\\s*~?\\s*${stamp}`))
  if (!m) return null
  const [, d1, mo1, y1, h1, mi1, d2, mo2, y2, h2, mi2] = m
  // DATED on both sides (a span over 24 h): the full duration, not the clock
  // difference modulo a day (cross-vendor review). "DD.MM.YY" names its years;
  // a "DD.MM." span is placed by context — its start is the latest such date
  // not after `now` — and spans more than 24 h up to exactly one year, so an
  // end that does not lie after the start lies a year later.
  if (d1 && d2) {
    const at = (year, d, mo, h, mi) => Date.UTC(year, Number(mo) - 1, Number(d), Number(h), Number(mi))
    // Compared in Berlin wall time on both sides, so no slack is needed
    // (third cross-vendor round: a day of slack put a start a day ahead in the
    // current year).
    const nowParts = berlinParts(new Date(now))
    const nowWall = at(Number(nowParts.year) + 2000, nowParts.day, nowParts.month, ...nowParts.clock.split(':'))
    // A 29.02. exists only in a leap year; Date.UTC would roll it to 01.03.
    const exists = (year, d, mo) => {
      const date = new Date(Date.UTC(year, Number(mo) - 1, Number(d)))
      return date.getUTCDate() === Number(d) && date.getUTCMonth() === Number(mo) - 1
    }
    let startYear = y1 ? 2000 + Number(y1) : Number(nowParts.year) + 2000
    if (!y1) {
      // Bounded: a date no year has (31.02.) is no span, not an endless search.
      for (let tries = 0; !exists(startYear, d1, mo1) || at(startYear, d1, mo1, h1, mi1) > nowWall; tries += 1) {
        if (tries > 8) return null
        startYear -= 1
      }
    } else if (!exists(startYear, d1, mo1)) return null
    const from = at(startYear, d1, mo1, h1, mi1)
    let endYear = y2 ? 2000 + Number(y2) : startYear
    if (!y2) {
      for (let tries = 0; !exists(endYear, d2, mo2) || at(endYear, d2, mo2, h2, mi2) <= from; tries += 1) {
        if (tries > 8) return null
        endYear += 1
      }
    } else if (!exists(endYear, d2, mo2)) return null
    const to = at(endYear, d2, mo2, h2, mi2)
    return (to - from) / 3600000
  }
  const from = Number(h1) * 60 + Number(mi1)
  const to = Number(h2) * 60 + Number(mi2)
  return ((to - from + 1440) % 1440) / 60
}

const titleOf = (card) => (card.match(new RegExp(`<span class="t">${TITLE_TEXT}</span>`)) ?? [])[1] ?? ''
const metaOf = (card) => (card.match(/<span class="meta">([^<]*)<\/span>/) ?? [])[1] ?? ''
/** The card's status text, every paragraph, stamp spans stripped — what a move carries over. */
const statusOf = (card) => {
  // EVERY paragraph, not only the last (point 439): once a card text may carry
  // blank-line paragraph breaks, taking the tail alone would silently drop the
  // body of a multi-paragraph status on the way to the queue or the archive.
  // Re-joined with a blank line, so the move round-trips through the same rule.
  const paras = [...card.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((p) => p[1])
  return paras
    .map((p) => p.replace(/<span class="stamp">[^<]*<\/span>\s*/, '').trim())
    .filter(Boolean)
    .join('\n\n')
}

/**
 * Promote a QUEUED point into current work, deriving its title and its
 * projected end from the queue card itself. That derivation is the point: the
 * caller types a point number and a status, and the header the guard reads
 * cannot drift from the queue entry it came from.
 */
export function toNow(html, point, status, { stamp = berlinStamp(), description = '', queueData = null, span = null } = {}) {
  const card = queueCard(html, point)
  if (!card) throw new Error(`board: no queue card for point ${point}`)
  const hours = estimateHours(metaOf(card))
  return promoteToNow(html, point, {
    title: titleOf(card),
    times: hours == null ? stamp : `${stamp} · ~${addHours(stamp, hours)}`,
    status,
    stamp,
    description,
    queueData,
    span,
  })
}

/**
 * Send a current-work card back to the queue — the move that had to be done by
 * hand today, and that the board guard blocks the turn on when it is forgotten
 * (a point listed in both sections at once). The estimate is recovered from the
 * card's own start/end span unless the caller states a new one.
 *
 * A card that carries NO recoverable span falls back to the NAMED stub meta
 * rather than to no meta at all: the audit accepts "no estimate yet" only when
 * it is said in so many words, so an omitted meta is a `queue-meta` violation.
 * That is reachable in one step — a point promoted straight from a stub queue
 * card has a start time and no end, so `spanHours` is null on the way back —
 * and it turned the whole unit layer red over a board move that looked routine.
 */
export function toQueue(html, point, { text, estimate, recorded = null, now = new Date() } = {}) {
  const card = nowCard(html, point)
  // Both sections travel: the description stays, the status is the text given
  // or the card's own.
  const renderEntry = (title, meta, body, description) =>
    `<details>\n  <summary><span class="num">${point}</span><span class="t">${title}</span>` +
    `<span class="right"><span class="meta">${meta}</span></span>` +
    `</summary>\n  <div class="body">\n${renderCardSections({ description, status: body })}\n  </div>\n</details>\n`
  // IDEMPOTENT AGAINST BOARD DRIFT (point 700, measured 17.08.2026): a board
  // that already lists the point in the Warteschlange — however it came to —
  // must not receive a SECOND card for it, because the resulting
  // `dup-in-section` turns the unit layer red and the pre-push gate then
  // refuses exactly the handover bookkeeping this move exists for. The
  // standing queue entry keeps the place; only the now-card goes. Scoped to
  // the queue SECTION, because an Erledigt card shares the bare markup shape.
  let standing = null
  try {
    const { from, end } = sectionBounds(html, 'queue')
    standing = queueCard(html.slice(from, end), point)
  } catch {
    /* no queue section — the insertion below reports it */
  }
  // A caller's UPDATE is honoured on the standing card, never swallowed
  // (Sol review of d0aebb6, finding 5): text replaces its body, estimate its
  // meta, and what was not given keeps the standing card's own value. The
  // bare handover call (`queue <n>`) leaves it untouched.
  const updateStanding = (doc) => {
    // A standing card without a description takes the now-card's along.
    const carried = card && !queueDescription(standing) ? descriptionOf(card) : ''
    if (!text?.trim() && estimate == null) {
      // Description-only carry-over: the status markup stays byte for byte.
      return carried ? doc.replace(standing, () => withCardDescription(standing, carried)) : doc
    }
    const body = text?.trim() || statusOf(standing)
    if (!body) throw new Error('board: refusing to queue a card with an empty body')
    const meta = estimate ?? (metaOf(standing).trim() || QUEUE_STUB_META)
    const description = queueDescription(standing) || (card ? descriptionOf(card) : '')
    return doc.replace(standing, renderEntry(stripPointPrefix(titleOf(standing), point), meta, body, description))
  }
  if (!card) {
    // A REPEATED move is a SUCCESS, not a typo (point 700; Sol review of
    // 534c2ba, finding 5). Of the spec's two options — legitimise the
    // handover state or demand a numbered now-card even then — this takes
    // the first: with the point already standing in the queue and no
    // now-card left, the desired end state HOLDS, and the spec says the last
    // bookkeeping of a session must not be blocked by the session ending —
    // which a throw here did, at the most expensive moment there is. The
    // no-op still honours a caller's text/estimate, exactly as the drift
    // path does. The throw is kept ONLY for a point with neither a current-work
    // nor a queue card — the typo it was always protecting against.
    if (standing) return updateStanding(html)
    throw new Error(`board: point ${point} is nowhere on the board — no current-work card and no queue card`)
  }
  if (standing) return updateStanding(html.replace(card, ''))
  const body = text?.trim() || statusOf(card)
  if (!body) throw new Error('board: refusing to queue a card with an empty body')
  const hours = spanHours(metaOf(card), { now, recorded })
  const meta = estimate ?? (hours == null ? QUEUE_STUB_META : hoursLabel(hours))
  const entry = renderEntry(stripPointPrefix(titleOf(card), point), meta, body, descriptionOf(card))
  const out = html.replace(card, '')
  const { from } = sectionBounds(out, 'queue')
  return `${out.slice(0, from)}\n${entry}${out.slice(from).replace(/^\n/, '')}`
}

/**
 * Move a current-work card into the archive, keeping its START time (the
 * earliest across the point's merged Erledigt cards) and adding the end — the
 * shape the Erledigt section fixes. Without explicit measures, ordinary work
 * cards carry their status over. Closing state cards require measures because
 * their status describes outstanding duties.
 */
export function toDone(html, point, { text, end = berlinStamp(), span = null, queueData = null, checked = '' } = {}) {
  const card = nowCard(html, point)
  if (!card) throw new Error(`board: no current-work card for point ${point}`)
  const measures = text?.trim()
  if (!measures && isTrulyClosingCard(card)) requireMeasuresText(measures, point)
  const body = measures || statusOf(card)
  if (!body) throw new Error('board: refusing to archive a card with an empty body')
  const start = (metaOf(card).match(START_FIELD_RE) ?? [])[1] ?? end
  // The Erledigt title is the subject alone (user 19.10.2026): archiving the
  // closing card must not carry its stage label into the archive.
  const title = stripClosingStage(stripPointPrefix(titleOf(card), point))
  const out = html.replace(card, '')
  // ONE POINT, ONE ERLEDIGT CARD (user 18.08.2026, measured on point 700, which
  // stood there FOUR times). A point comes back into current work whenever a
  // session boundary or a follow-up reopens it, and every archiving appended
  // another card, so the section read as four finished points. The EARLIEST
  // start is kept — that is when the work began — the newest end and the newest
  // closing text replace the old ones.
  // The OLDEST card's start is the true one, and it is found by ORDER, not by
  // comparing clock faces: the archive is newest-first and the stamps carry no
  // date, so `21:17` from last night is EARLIER than `00:45` this morning while
  // arithmetic says the opposite (measured on point 700's four cards).
  const existing = doneCards(out, point)
  const earliest = earliestStart(existing) || start
  // The German queue text is the last source (point 1363): a landing whose
  // projection discarded the now card leaves nothing else to carry over.
  const description =
    descriptionOf(card) || existing.map(descriptionOf).find(Boolean) || queuedDescription(queueData, point)
  const meta = span ? cardTimeLine(span) : `${earliest} · ${end}`
  const entry = renderDoneEntry({ point, title, meta, body, description, checked })
  const cleaned = dropDoneCards(out, point)
  const { from } = sectionBounds(cleaned, 'done')
  return `${cleaned.slice(0, from)}\n${entry}${cleaned.slice(from).replace(/^\n/, '')}`
}

/** One Erledigt entry, the single writer of that markup. */
function renderDoneEntry({ point, title, meta, body, description = '', checked = '' }) {
  return (
    `<details>\n  <summary><span class="num">${point}</span><span class="t">${title}</span>` +
    `<span class="right"><span class="meta">${meta}</span></span></summary>\n` +
    `  <div class="body">\n${renderCardSections({ description, status: body, title: MEASURES_SECTION_TITLE, checked })}\n  </div>\n</details>\n`
  )
}

/**
 * A card with its START field replaced, whatever shape the old one had.
 *
 * The field is everything between `class="meta">` and the range separator (or
 * the closing tag when the card carries a single stamp), so a damaged start is
 * REPLACED rather than partially overwritten (review rounds 3 and 5).
 */
export function withStart(card, start) {
  return String(card ?? '').replace(/(class="meta">)([^<]*)/, (whole, lead, content) => {
    const at = content.search(/[·–]/)
    return at < 0 ? `${lead}${start}` : `${lead}${start} ${content.slice(at)}`
  })
}

/** Remove every Erledigt card for `point`, INSIDE the section alone. */
function dropDoneCards(html, point) {
  const source = String(html ?? '')
  const b = doneBounds(source)
  if (!b) return source
  const entries = doneEntries(source).filter((e) => e.point === String(point))
  if (!entries.length) return source
  const section = source.slice(b.from, b.end)
  let out = ''
  let cursor = 0
  for (const e of entries) {
    out += section.slice(cursor, e.at)
    cursor = e.at + e.text.length
  }
  out += section.slice(cursor)
  return `${source.slice(0, b.from)}${out}${source.slice(b.end)}`
}

/** Where the Erledigt section's cards sit, or null when there is no section. */
export function doneBounds(html) {
  try {
    return sectionBounds(String(html ?? ''), 'done')
  } catch {
    return null
  }
}

/** An Erledigt card, matched inside the section alone. */
const DONE_CARD_RE =
  new RegExp(`<details>\\s*<summary>${CARD_NUMBER_SOURCE('(\\d+)')}[\\s\\S]*?<\\/details>\\n?`, 'g')

/** Every Erledigt card as `{ point, text, at }`, in document order (newest first). */
export function doneEntries(html) {
  const b = doneBounds(html)
  if (!b) return []
  const section = String(html).slice(b.from, b.end)
  return [...section.matchAll(DONE_CARD_RE)].map((m) => ({ point: m[1], text: m[0], at: m.index }))
}

/** Every Erledigt card for `point`, newest first — normally none or one. */
export function doneCards(html, point) {
  return doneEntries(html)
    .filter((e) => e.point === String(point))
    .map((e) => e.text)
}

/** The FIRST Erledigt card for `point`, or null. */
export function doneCard(html, point) {
  return doneCards(html, point)[0] ?? null
}

/**
 * The start stamp an Erledigt card carries, or '' when it carries none that is
 * a real time of day.
 *
 * `99:99` used to pass and then win the comparison it took part in
 * (cross-vendor review 18.08.2026): a damaged card must not decide when the work
 * began — it must simply not answer.
 */
export function doneStart(card) {
  // The stamp must END where the markup says it does (review rounds 2 and 4):
  // a bare digit boundary still read `12:34:56` and `12:34x` as `12:34`, so a
  // damaged card could decide the merged start. What may follow is the range
  // separator or the closing tag, nothing else.
  // A long span's start carries its date ("03.10. 09:12", "03.10.25 09:12"),
  // and the merge must keep it whole (cross-vendor review).
  const m = String(card ?? '').match(
    /class="meta">\s*((\d{1,2})\.(\d{1,2})\.(?:\d{2})?\s+)?(\d{1,2}):(\d{2})(?=\s*(?:·|–|<\/span>))/,
  )
  if (!m) return ''
  const [, date = '', day, month, h, min] = m
  if (Number(h) > 23 || Number(min) > 59) return ''
  if (date && (Number(day) < 1 || Number(day) > 31 || Number(month) < 1 || Number(month) > 12)) return ''
  return `${date.trim() ? `${date.trim()} ` : ''}${h}:${min}`
}

/**
 * The start of the OLDEST card that carries a usable one.
 *
 * By ORDER, not by comparing clock faces: the archive is newest-first and the
 * stamps carry no date, so last night's `21:17` precedes this morning's `00:45`
 * while arithmetic says the opposite. Scanning on past a malformed card matters
 * for the same reason — one damaged stamp must not throw the answer back to the
 * newest card (same review).
 */
export function earliestStart(cards = []) {
  for (let i = cards.length - 1; i >= 0; i--) {
    const s = doneStart(cards[i])
    if (s) return s
  }
  return ''
}

/**
 * Fold every duplicate Erledigt card into one, for a board that already carries
 * them (point 700 stood there four times before `toDone` learned to merge).
 *
 * The NEWEST card keeps its POSITION and its text — the archive is ordered by
 * when a point finished — and takes the earliest start it can find. The section
 * is rebuilt from its own cards rather than string-replaced: two byte-identical
 * duplicates made `replace` delete the FIRST occurrence, which is the survivor,
 * and an identical card in another section could be deleted instead (same
 * review).
 */
export function mergeDoneDuplicates(html) {
  const source = String(html ?? '')
  const b = doneBounds(source)
  if (!b) return { html: source, merged: [] }
  const entries = doneEntries(source)
  const counts = new Map()
  for (const e of entries) counts.set(e.point, (counts.get(e.point) ?? 0) + 1)
  const merged = [...counts.entries()].filter(([, n]) => n > 1).map(([point]) => point)
  if (!merged.length) return { html: source, merged: [] }

  const section = source.slice(b.from, b.end)
  let out = ''
  let cursor = 0
  const seen = new Set()
  for (const e of entries) {
    out += section.slice(cursor, e.at)
    cursor = e.at + e.text.length
    if (seen.has(e.point)) continue // an older duplicate: dropped
    seen.add(e.point)
    if (counts.get(e.point) > 1) {
      const start = earliestStart(doneCards(source, e.point))
      // The whole START FIELD is replaced, not the digits in it (review rounds 3
      // and 5): a damaged newest stamp is not always numeric — `oops · 01:10`
      // survived untouched and `12x:34` became `21:17x:34`.
      out += start ? withStart(e.text, start) : e.text
    } else {
      out += e.text
    }
  }
  out += section.slice(cursor)
  return { html: `${source.slice(0, b.from)}${out}${source.slice(b.end)}`, merged }
}

// ═══ Point 416 — closing a point must not leave the board blank ═══
// Closing used to be two board edits — archive the finished card, promote the
// next one — and between them "Woran ich gerade arbeite" was EMPTY. The user
// reported that hole twice within one hour ("you are not working on
// anything?"), and `board-core.test.mjs` refuses to sweep a board without
// current work, so the window also turned the whole unit layer red and the
// pre-push gate blocked an otherwise green merge. The test is RIGHT; what was
// missing is a way to close a point without opening the hole. Below is that
// way: one call, one document, no observable in-between.

/** Does "Woran ich gerade arbeite" hold a card? False on a board without the section. */
export function hasCurrentWork(html) {
  try {
    const { from, end } = sectionBounds(html, 'now')
    return /<details\b/.test(html.slice(from, end))
  } catch {
    return false
  }
}

/** The title of the card that stands in for current work when there is none. */
export const NO_CURRENT_WORK_TITLE = 'Gerade keine laufende Arbeit'

/**
 * The STAGE word the closing card ends on (point 655, user 11.08.2026). Its
 * title is composed per point now — "Das Trommelbett ist eine 1,9-Sekunden-
 * Schleife: Abschlussarbeiten": the subject FIRST, the stage last.
 *
 * WHY THE TITLE IS NO LONGER A CONSTANT. It was `CLOSING_WORK_TITLE`, one fixed
 * sentence for every point, so the card named only the STAGE the session was in:
 * "Abschlussarbeiten zum gerade beendeten Punkt". On the phone that is the whole
 * screen — no number, no subject — and the reader has to go and look up what
 * just ended. Because the matcher can then no longer key on the literal text, it
 * keys on the `data-state` marker below.
 */
export const CLOSING_STAGE = 'Abschlussarbeiten'

/** The pre-655 closing title, still recognised so an older board stays readable. */
export const CLOSING_WORK_TITLE = 'Abschlussarbeiten zum gerade beendeten Punkt'

/**
 * The closing-stage tail ("<Betreff>: Abschlussarbeiten", "— abschlussarbeiten"):
 * ONE grammar for detecting and removing it, so nothing the publish gate reads
 * as a closing title survives the strip.
 */
const closingSuffixRe = () => new RegExp(`\\s*[:—–]\\s*${CLOSING_STAGE}\\s*$`, 'i')

/** A subject with its closing-stage tail removed — composing twice must not stack. */
const stripClosingStage = (text) => String(text ?? '').trim().replace(closingSuffixRe(), '').trim()

/**
 * Is this title the shape the CLOSING card composes — "<Betreff>: <Stage>"?
 *
 * It lives HERE, beside the composer, because both the strip below and the
 * publish gate ask it and neither may answer it differently. Only the closing
 * stage counts, not every stage word (four-eyes review, 12.08.2026): "Karten:
 * Vorbereitung" is an ordinary title with a real subject.
 */
export function looksLikeClosingTitle(title) {
  return closingSuffixRe().test(String(title ?? '').trim())
}

/** "<Betreff>: Abschlussarbeiten" — what `board.mjs closing <N>` composes. */
export function closingCardTitle(subject) {
  const text = stripClosingStage(subject)
  if (!text) throw new Error('board: a closing card needs the point SUBJECT for its title')
  return `${text}: ${CLOSING_STAGE}`
}

/**
 * THE STAGE WORDS a card title may not consist of (point 655, user 11.08.2026,
 * both languages). A stage says WHERE in the work the session stands, never what
 * the work IS — "Abschlussarbeiten" was the whole title of a card, and the user
 * read it on his phone without learning which point had ended or what it had
 * been about.
 */
export const STAGE_WORDS = [
  'Abschlussarbeiten',
  'Nacharbeit',
  'Nacharbeiten',
  'Vorbereitung',
  'Vorbereitungen',
  'Aufräumen',
  'Aufraeumen',
  'Aufräumarbeiten',
  'closing work',
  'closing duties',
  'closing',
  'rework',
  'preparation',
  'cleanup',
  'clean-up',
  'tidying',
]

/**
 * The words that name no subject: articles, prepositions and the words that
 * only point BACK at the point itself ("zum gerade beendeten Punkt"). They are
 * what separates the card the user complained about from a legitimate title that
 * happens to open on a stage word.
 */
const FILLER_WORDS = new Set([
  'zum', 'zur', 'zu', 'am', 'an', 'im', 'in', 'auf', 'für', 'fur', 'des', 'der', 'die', 'das', 'den', 'dem',
  'ein', 'eine', 'einen', 'einem', 'eines', 'und', 'noch', 'nur', 'gerade', 'eben', 'soeben', 'letzten',
  'letzte', 'aktuellen', 'aktuelle', 'beendeten', 'beendete', 'abgeschlossenen', 'fertigen', 'meines',
  'meiner', 'diesem', 'diesen', 'dieses', 'punkt', 'punkts', 'punktes', 'point', 'points', 'the', 'this',
  'that', 'of', 'for', 'to', 'on', 'at', 'just', 'now', 'current', 'finished', 'closed', 'my', 'work',
  'works', 'duties', 'a', 'and',
])

/**
 * Does this title say only what STAGE the work is in (point 655)?
 *
 * THE RULE, and why it is not simply "begins with a stage word" (four-eyes
 * review, 12.08.2026): the title is stripped of its number prefix,
 * of every stage word and of the FILLER above — and if NOTHING is left, it named
 * no subject. "Abschlussarbeiten zum gerade beendeten Punkt" leaves nothing and
 * is refused; "Vorbereitung der Karten", "Cleanup parser for Windows" and
 * "<Betreff>: Abschlussarbeiten" all leave a subject and pass. A refusal here
 * costs a retitle, so it must fire only where the card really says nothing.
 */
export function stageOnlyTitle(title) {
  let text = String(title ?? '')
    .replace(new RegExp(`^\\s*\\d+\\s*${DASH}\\s*`), '')
    .trim()
  if (!text) return true
  for (const w of STAGE_WORDS) text = text.replace(new RegExp(`\\b${w}\\b`, 'gi'), ' ')
  const rest = text
    .toLowerCase()
    .split(/[^a-zäöüß0-9-]+/i)
    .filter((t) => t && !FILLER_WORDS.has(t))
  return rest.length === 0
}

/**
 * THE MARKER THE STATE CARDS ARE FOUND BY (point 655). A state card is REPLACED,
 * never appended, so whatever writes one has to find the one standing — and
 * while the closing card's title was a constant, the pattern could be built from
 * that title. A per-point title makes that impossible, so the KIND is written
 * into the markup and every matcher keys on it. The legacy titles stay
 * recognised beside it: a board written before this point must still be read,
 * and its state card must still be replaceable.
 */
const STATE_ATTR = (kind) => ` data-state="${kind}"`

/** Any run of markup that stays INSIDE one card — never past its closing tag. */
const WITHIN_CARD = '(?:(?!</details>)[\\s\\S])*?'

/** The pre-655 title of each state card — the fallback every matcher carries. */
const LEGACY_STATE_TITLE = { idle: NO_CURRENT_WORK_TITLE, closing: CLOSING_WORK_TITLE }

/**
 * THE DERIVED STATE CARD (point 749). It is not a kind any session writes: it is
 * re-derived from the pause marker, the alert ladder and the retry state on every
 * board edit and every publish, so a condition that has passed disappears from
 * the board on its own instead of having to be cleared by hand — which is the
 * whole reason the machine's own status reports may leave "Von dir zu klären".
 *
 * It stands BESIDE the other voices rather than replacing them: a paused batch
 * still has a running point, so this card is excluded from the one-kind rule and
 * from `stripStateCards`.
 */
const derivedCardPattern = () =>
  new RegExp(`<details class="now"[^>]*data-state="${DERIVED_STATE_KIND}"[^>]*>[\\s\\S]*?</details>\\s*`, 'g')

const escapeForRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A card's meta field carries a clock time and nothing else. */
const STAMP_SHAPE = /^\d{1,2}:\d{2}$/
const cardStamp = (stamp) => {
  const value = String(stamp ?? '').trim()
  return STAMP_SHAPE.test(value) ? value : berlinStamp()
}

/**
 * The summary `applyDerivedStateCard` writes — and nothing else.
 *
 * FOUR ROUNDS of one review widened a NEGATIVE test ("this summary shows no
 * point number"), and every round found another spelling of HTML that walked
 * past it — an extra attribute, single quotes, an unquoted or upper-case
 * attribute, a foreign tag, an entity, a nested element, `<wbr>` between the
 * digits, a quoted `>` inside an attribute, a zero-width space. Twice it found
 * the widening REFUSING a legitimate card instead. Proving that negative over
 * arbitrary markup means writing a browser, and each attempt bought a
 * false-negative at the price of a false-positive.
 *
 * So the card is authenticated the other way round. It is written by ONE
 * function, applyDerivedStateCard below, in one shape; anything that is not that
 * shape is not the machine's card and gets no exemption. Every evasion of the
 * negative test fails this one, and no card this module writes can.
 */
const DERIVED_SUMMARY = new RegExp(
  `^<span class="t">(?:${escapeForRegExp(PAUSED_TITLE)}|${escapeForRegExp(AUTOMATIC_DECISION_TITLE)})</span>` +
    '<span class="right"><span class="meta">\\d{1,2}:\\d{2}</span></span>$',
)

/**
 * Is this really the derived card — unnumbered, and titled as one of its two
 * states? A marker is hand-writable, so here as everywhere it never authorises a
 * removal on its own.
 */
function isTrulyDerivedCard(card) {
  const text = String(card ?? '')
  // THE MARKER IS REQUIRED, AS IT IS FOR THE HANDOVER CARD (ninth cross-vendor
  // round): the reserved title alone let any hand-written unnumbered card wear
  // it and stand beside active work, past the fail-closed comparison. The
  // eighth round closed exactly this hole on the handover card; the derived
  // card had the same one.
  if (!new RegExp(`<details class="now"[^>]*data-state="${DERIVED_STATE_KIND}"[^>]*>`).test(text)) return false
  const summary = (text.match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1] ?? ''
  // DERIVED_SUMMARY anchors the two reserved titles itself.
  return DERIVED_SUMMARY.test(summary.trim())
}

/**
 * The document without the derived state card. Safe to call unconditionally: the
 * card holds no information of its own, only a rendering of state kept elsewhere.
 */
export function stripDerivedStateCard(html) {
  return withinNowSection(html, (scope) =>
    scope.replace(derivedCardPattern(), (card) => (isTrulyDerivedCard(card) ? '' : card)),
  )
}

/**
 * Render the derived state card, or remove it when there is no state to report.
 * IDEMPOTENT by construction — the strip runs either way — which is what makes
 * calling it on every edit and every publish safe.
 */
export function applyDerivedStateCard(html, derived, { stamp = berlinStamp() } = {}) {
  const stripped = stripDerivedStateCard(html)
  if (!derived || !String(derived.body ?? '').trim()) return stripped
  // THE STAMP IS A CLOCK TIME OR IT IS THE CLOCK'S (final round of the review):
  // the meta field went into the markup uninterpolated, so a caller-supplied
  // `stamp` could carry entity-encoded digits a browser renders as a point
  // number — or markup that this writer emits and its own authentication then
  // refuses. One shape, written and read.
  const at = cardStamp(stamp)
  const card =
    `<details class="now"${STATE_ATTR(DERIVED_STATE_KIND)}>\n  <summary>` +
    `<span class="t">${escapeCardTitle(derived.title)}</span>` +
    `<span class="right"><span class="meta">${at}</span></span></summary>\n` +
    `  <div class="body">\n${renderCardBody(derived.body, { stamp: at })}\n  </div>\n</details>\n`
  return insertAsFirstNowCard(stripped, card)
}

/**
 * The UNNUMBERED state-card titles. The handover card owns no point chip by
 * design, but must name its follow-on point in prose, so rules written for a
 * numbered card — the topic guard's foreign-point complaint above all — have
 * to know it by name. The closing card carries a number since point 655; its
 * legacy title stays listed so a board written earlier is still exempted.
 */
export const STATE_CARD_TITLES = [NO_CURRENT_WORK_TITLE, CLOSING_WORK_TITLE]

/** Is this now-card title one of the unnumbered state cards? */
export function isStateCardTitle(title) {
  return STATE_CARD_TITLES.includes(String(title ?? '').trim())
}

/**
 * A state card's markup, matched globally: by its marker, or — for a card
 * written before point 655 — by its literal title. A fresh regex per call; a
 * shared global one carries `lastIndex` between callers.
 */
const stateCardPattern = (kind) =>
  new RegExp(
    `<details class="now"[^>]*data-state="${kind}"[^>]*>[\\s\\S]*?</details>\\s*` +
      `|<details class="now"[^>]*>${WITHIN_CARD}<span class="t">${LEGACY_STATE_TITLE[kind]}</span>[\\s\\S]*?</details>\\s*`,
    'g',
  )

const classTokens = (attrs) => {
  // `\bclass` also matches the tail of `data-class`, which read an ordinary
  // authored attribute as a title span and RETIRED a legitimate card. The
  // attribute has to start where an attribute starts.
  const m = String(attrs ?? '').match(/(?:^|\s)class\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>=`]+))/i)
  return (m ? m[1] ?? m[2] ?? m[3] ?? '' : '').split(/\s+/).filter(Boolean)
}

/** The text a browser would show: tags removed, numeric entities resolved. */
const visibleText = (html) =>
  String(html ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))

/**
 * Does this summary carry a point number ANYWHERE?
 *
 * `summaryPoint` reads the CANONICAL leading chip, which is the right reading
 * when the question is "which point is this card's" — and the WRONG one when
 * the question is "is this card unnumbered" (point 935's review). A card marked
 * `data-state="derived"`, wearing a reserved title and carrying
 * `<span class="num">935</span>` further along its summary, passed as
 * unnumbered — and with an empty expected set that publishes a visible point
 * chip under the claim that nothing is running. `parseNowCardPoints` has always
 * scanned the whole section; the handover and state-card predicates now agree
 * with it.
 */
const summaryCarriesPoint = (summary) => {
  // A COMMENT IS NOT VISIBLE, so a number inside one is not a chip — scanning it
  // as markup retired legitimate cards (same round as the `data-class` slip).
  const text = String(summary ?? '').replace(/<!--[\s\S]*?-->/g, '')
  const { chip, legacy } = summaryPoint(text)
  if (chip != null || legacy != null) return true
  // …AND THE FALLBACK READS MARKUP, NOT ONE SPELLING OF IT (two confirming
  // passes of the same review). The first spelling-bound attempt missed
  // `<span class="num" aria-label="Punkt">935</span>`; the second still missed
  // single quotes, an unquoted or upper-case attribute, a tag other than
  // `span`, an entity-encoded digit and a number wrapped in a nested element.
  // So the summary is WALKED as markup: every element that carries the `num`
  // class token is asked what a BROWSER would show inside it, and the legacy
  // "651 — Titel" spelling counts wherever it stands rather than only first.
  const tag = /<\s*(\/?)\s*([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>])*)>/g
  const open = []
  const legacyStart = new RegExp(`^\\s*\\d+\\s*${DASH}`)
  for (let m = tag.exec(text); m; m = tag.exec(text)) {
    const [whole, closing, , attrs] = m
    if (closing) {
      const element = open.pop()
      if (!element) continue
      const shown = visibleText(text.slice(element.from, m.index))
      if (element.num && /^\s*\d+\s*$/.test(shown)) return true
      if (element.legacy && legacyStart.test(shown)) return true
      continue
    }
    if (/\/\s*$/.test(attrs)) continue
    const tokens = classTokens(attrs)
    open.push({ num: tokens.includes('num'), legacy: tokens.includes('t'), from: m.index + whole.length })
  }
  return false
}

/**
 * The session handover card — one of the two unnumbered cards that may stand
 * beside derived numbered ones (point 700's clause, answered by point 713).
 *
 * THE MARKER ALONE IS NOT THE PROOF (eighth cross-vendor round), here as
 * everywhere else in this file: a marker is hand-writable, so a card wearing
 * it must also HAVE the shape — no point chip, and a body that actually says
 * something. Otherwise any hand-marked card would buy itself the exemption
 * that the stray rule exists to deny.
 */
function isHandoverCard(card) {
  const text = String(card ?? '')
  if (!/<details class="now"[^>]*data-state="handover"[^>]*>/.test(text)) return false
  const summary = (text.match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1] ?? ''
  if (summaryCarriesPoint(summary)) return false
  return cardBodyText(text).length > 0
}

/**
 * Is this card REALLY the state its marker claims (four-eyes review,
 * 12.08.2026)? A marker is hand-writable and a state card is REPLACED, so a
 * marker alone must never authorise a deletion: the idle card is unnumbered and
 * carries its constant title, the closing card carries a composed closing title.
 * Anything else keeps standing and the publish gate names it.
 */
function isTrulyStateCard(card, kind) {
  const summary = (String(card).match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1] ?? ''
  const title = ((summary.match(new RegExp(`<span class="t">${TITLE_TEXT}</span>`)) ?? [])[1] ?? '').trim()
  const numbered = summaryCarriesPoint(summary)
  if (kind === 'idle') return title === NO_CURRENT_WORK_TITLE && !numbered
  // THE LEGACY TITLE ONLY COUNTS ON AN UNNUMBERED CARD (four-eyes review,
  // 12.08.2026). That card never had a number; a NUMBERED card wearing the old
  // sentence is a point card whose title is merely wrong, and removing it would
  // delete real work without passing the one path that reports what it removes.
  if (title === CLOSING_WORK_TITLE) return !numbered
  return looksLikeClosingTitle(title)
}

const noWorkCardPattern = () => stateCardPattern('idle')
const closingCardPattern = () => stateCardPattern('closing')

/** Every idle card standing in the document — normally none or one. */
export function noCurrentWorkCards(html) {
  return String(html ?? '').match(noWorkCardPattern()) ?? []
}

/** Every closing card standing in the document — normally none or one. */
export function closingWorkCards(html) {
  return String(html ?? '').match(closingCardPattern()) ?? []
}

/**
 * The document without any idle card. The state is REPLACED, never appended —
 * but only where the card really IS the handover card: a numbered running card
 * that somehow wears the idle marker is running work, and deleting it would cost
 * exactly what the marker was introduced to protect.
 */
function stripNoCurrentWork(html) {
  return withinNowSection(html, (scope) =>
    scope
      .replace(noWorkCardPattern(), (card) => (isTrulyStateCard(card, 'idle') ? '' : card))
      .replace(emptyStatePattern(), ''),
  )
}

/**
 * Apply an edit to the current-work SECTION alone — never to the whole document
 * (four-eyes review, 12.08.2026). A state card that has drifted out of the
 * section is a `now-card-outside` violation the gate reports; deleting it from
 * the archive or the queue on the next state write would take that evidence away
 * silently; such a card is removed only by dropStrayNowCards, which reports it.
 * A document without the section is edited as it stands.
 */
function withinNowSection(html, edit) {
  const text = String(html ?? '')
  try {
    const { from, end } = sectionBounds(text, 'now')
    return text.slice(0, from) + edit(text.slice(from, end)) + text.slice(end)
  } catch {
    return edit(text)
  }
}

/**
 * The document without any closing card. Same rule: a state replaces.
 *
 * A MARKER ALONE IS NOT THE STATE (four-eyes review, 12.08.2026). A card that
 * wears `data-state="closing"` over an ordinary subject title is not closing
 * work, and removing it would silently delete RUNNING work — the marker is
 * hand-writable, so it must not be able to authorise a deletion on its own. Such
 * a card is left standing and the publish gate refuses it by name; it carries a
 * number, so `queue <N>`, `done <N>` and `title <N>` all reach it.
 */
function stripClosingWork(html) {
  return withinNowSection(html, (scope) =>
    scope.replace(closingCardPattern(), (card) => (isTrulyStateCard(card, 'closing') ? '' : card)),
  )
}

/**
 * The document without the idle and closing state cards. The two kinds are
 * mutually exclusive (`board-structure-core` refuses a board carrying both), so
 * whatever writes one kind clears the other in the same edit. The derived state
 * card stands beside them and is not touched here; an unnumbered card that is
 * neither state is swept (and reported) by dropStrayNowCards.
 */
function stripStateCards(html) {
  return stripClosingWork(stripNoCurrentWork(html))
}

/**
 * The points of the NUMBERED current-work cards, the state cards excluded. The
 * closing card carries a number since point 655, and counting it here would make
 * the boundary's own handover card unwritable ("651 still stands as current
 * work") right after that very card said the point was finished.
 */
function standingPointCards(html) {
  return [...parseNowCardPoints(stripStateCards(String(html ?? '')))]
}

/**
 * Does the board's current-work section CLAIM that nothing is running
 * (point 470)? This is the predicate `board-first-guard` denies on, so it is
 * scoped to the section: an idle card quoted anywhere else — in the archive, in
 * a queue entry's prose — is not the claim.
 *
 * A document WITHOUT the section heading claims NOTHING (sixth cross-vendor
 * round). The old whole-text fallback made an idle card quoted in any other
 * section — the archive, a queue entry's prose — read as the claim, and this
 * predicate is the one `board-first-guard` DENIES on: a broken heading turned
 * a fail-open guard into a deny with no way out. Nothing established is
 * nothing claimed.
 *
 * THE CLOSING CARD IS NOT THIS CLAIM (point 544). It says the opposite — work is
 * still owed on the point that just ended — so the deny must not fire under it.
 * That falls out of the marker; the tests pin it so no future widening of this
 * predicate can quietly take the other card with it.
 */
export function claimsNoCurrentWork(html) {
  const text = String(html ?? '')
  let scope = null
  try {
    const { from, end } = sectionBounds(text, 'now')
    scope = text.slice(from, end)
  } catch {
    return false
  }
  return sectionStateCards(text, 'idle').length > 0 || (scope.match(emptyStatePattern()) ?? []).length > 0
}

/** Does the current-work section say that only closing duties are left? */
export function claimsClosingWork(html) {
  return sectionStateCards(html, 'closing').length > 0
}

/**
 * The cards in the current-work section that REALLY are the given state — the
 * marker checked against the card itself (four-eyes review, 12.08.2026).
 *
 * A numbered card wearing the idle marker is running work, not a claim to stop.
 * Trusting the marker there fired the point-470 deny on a card the strip
 * deliberately refuses to remove, and the deny's remedies (`now`, `closing`)
 * cannot reach it while the ones that can (`title`, `queue`) are themselves the
 * state-changing calls it blocks — a trap with no way out.
 */
function sectionStateCards(html, kind) {
  const text = String(html ?? '')
  let scope = ''
  try {
    const { from, end } = sectionBounds(text, 'now')
    scope = text.slice(from, end)
  } catch {
    // No heading, no section, so no card STANDS IN it (sixth cross-vendor
    // round): scanning the whole document found state cards quoted in the
    // archive and in queue prose, and both callers are claims about the
    // current-work section alone.
    return []
  }
  return (scope.match(stateCardPattern(kind)) ?? []).filter((card) => isTrulyStateCard(card, kind))
}

/**
 * A current-work card that NAMES the absence of current work — the honest form
 * of an empty section, for the rare tick where nothing can be promoted (empty
 * queue, or a session boundary about to be taken). It carries no point number,
 * so it adds none of the point-per-section conflicts; declare a non-point focus
 * (`focus.mjs set - "<why>"`) alongside it.
 *
 * IT IS A STATE, NOT AN ENTRY (point 470). Writing it REPLACES any idle card
 * already standing. On 30.07.2026 three of them stood stacked on the board the
 * user reads, because the only sanctioned writer needed a point to close and the
 * session hand-edited the file instead — and a hand-edit APPENDS. Two idle cards
 * are now unreachable through this path, whatever calls it and however often.
 *
 * IT IS THE ONE AUTHORED UNNUMBERED CARD (point 655), so it owes the reader in prose what
 * the numbered cards give him in a chip: the reason must NAME the point the
 * successor picks up, or say canonically that the work order has none. The
 * publish gate refuses a handover card that does neither.
 *
 * AND IT MUST BE TRUE WHEN IT IS WRITTEN. A numbered card standing in the
 * section is work the board itself says is running, so the claim would
 * contradict the document it is written into — exactly the pair the user read
 * that evening ("470 läuft" above "Gerade keine laufende Arbeit"). Refused, with
 * both sanctioned ways out named.
 */
export function toNoCurrentWork(html, reason, { stamp = berlinStamp() } = {}) {
  return writeStateCard(html, {
    kind: 'idle',
    title: NO_CURRENT_WORK_TITLE,
    text: reason,
    stamp,
    emptyReason: 'board: --none needs a reason — the reader must learn WHY nothing is running',
    claim: 'that nothing is running',
    // THE WRITER REFUSES WHAT ITS OWN GATE WOULD REFUSE (four-eyes review,
    // 12.08.2026). `none "Sitzungsgrenze."` used to write a card the publish gate
    // then rejected — a sanctioned command producing an unpublishable board is
    // the worst of both, because the refusal arrives a step after the mistake.
    precondition: (text) =>
      namesFollowOnWork(text)
        ? null
        : 'board: the handover card is the one card without a number, so its reason must NAME the ' +
          'point the batch picks up next ("… der Nachfolger nimmt Punkt 656") or use the dictated ' +
          'no-open-point form. The publish gate refuses a handover card that does neither.',
  })
}

/**
 * The current-work card for a session that has MERGED AND TICKED its point and
 * still owes its closing duties — the four-eyes record on the tick commit, the
 * retrospective's new problem class (point 544). It CARRIES ITS POINT since
 * point 655: the number in the chip, the point's subject in the title, the stage
 * last, and a body that says what the point was about before what is left of it.
 *
 * IT IS A STATE, like the idle card, and the two are mutually exclusive: writing
 * this one clears any idle card standing, and the boundary's `none` clears this
 * one. Refused while a NUMBERED point card stands, for the same reason the idle
 * card is: the board would contradict itself in one screen.
 *
 * IT IS NOT A CLAIM TO STOP. That is the whole point of it — `board-first-guard`
 * denies under the idle card and lets the work through under this one.
 */
export function toClosingWork(html, point, { subject, reason, stamp = berlinStamp(), queueData = null } = {}) {
  if (!/^\d+$/.test(String(point ?? ''))) {
    throw new Error(
      `board: closing takes the POINT it closes, got "${point}" — node scripts/board.mjs closing <N> "<Grund>"`,
    )
  }
  // The REASON is judged before the composition: the subject line this card
  // prepends would otherwise make an empty reason look like a full body.
  const duties = String(reason ?? '').trim()
  if (!duties) {
    throw new Error('board: closing needs a reason — the reader must learn WHICH duties are still owed')
  }
  const name = String(subject ?? '').trim() || pointSubject(html, point) || ''
  if (name && stageOnlyTitle(name)) {
    throw new Error(
      `board: "${name}" is a STAGE, not a subject — the card would read "${name}: ${CLOSING_STAGE}" and ` +
        'say nothing about the point. Give the point\'s own subject: node scripts/board.mjs closing ' +
        `${point} --title "<Betreff des Punktes>" "<Grund>".`,
    )
  }
  if (!name) {
    throw new Error(
      `board: no German subject for point ${point} stands anywhere on the board, so the card would ` +
        `say only "${CLOSING_STAGE}" — the very thing point 655 ended. Give it one: ` +
        `node scripts/board.mjs closing ${point} --title "<Betreff des Punktes>" "<Grund>".`,
    )
  }
  const subject_ = stripClosingStage(name)
  return writeStateCard(html, {
    kind: 'closing',
    point,
    title: closingCardTitle(subject_),
    // THE CARD SAYS WHAT THE POINT IS ABOUT BEFORE WHAT STAGE IT IS IN (user
    // 11.08.2026, 19.10.2026): the point's description on top, the status below
    // the divider. The subject stands in the title; the status does not repeat it.
    description: closingDescription(html, point, queueData),
    text: `Zusammengeführt und abgehakt; die ${CLOSING_STAGE} stehen noch aus.\n\n${stripLeadingTitle(duties, subject_)}`,
    stamp,
    claim: 'that only closing duties are left',
  })
}

/**
 * The description the closing card shows: the point's own card (Erledigt,
 * current work, queue or a standing closing card), else its German text in
 * `.claude/board-queue.json`; '' leaves the visible placeholder.
 */
function closingDescription(html, point, queueData) {
  let now = null
  try {
    now = nowCard(html, point)
  } catch {
    /* no current-work section — nothing to carry from it */
  }
  // Scoped to the Warteschlange: the whole-document match would also find an
  // Erledigt card and hand its status on as a description.
  let queued = null
  try {
    const { from, end } = sectionBounds(html, 'queue')
    queued = queueCard(html.slice(from, end), point)
  } catch {
    /* no queue section — nothing to carry from it */
  }
  return (
    [...doneCards(html, point), now].map(descriptionOf).find(Boolean) ||
    (queued ? queueDescription(queued) : '') ||
    queuedDescription(queueData, point)
  )
}

/**
 * Every Erledigt title without the closing stage label (user 19.10.2026): an
 * archived card titled "<Betreff>: Abschlussarbeiten" read as the closing card
 * listed twice. Runs on every board edit, so a board written before the fix
 * heals on the next command.
 */
export function cleanDoneTitles(html) {
  return editSectionCards(String(html ?? ''), 'done', (card) =>
    card.html.replace(
      new RegExp(`(<span class="t">)${TITLE_TEXT}(</span>)`),
      (whole, open, title, close) => (looksLikeClosingTitle(title) ? `${open}${stripClosingStage(title)}${close}` : whole),
    ),
  )
}

/**
 * The German subject a point is known by on this board: from its numbered chip
 * (a queue, Erledigt or current-work card) or from a title still written in the
 * pre-655 "651 — …" shape. Null when the point stands nowhere.
 */
export function pointSubject(html, point) {
  const doc = String(html ?? '')
  const chip = doc.match(new RegExp(`${CARD_TITLE_HEAD_SOURCE(point)}${TITLE_TEXT}</span>`))
  const legacy = chip ? null : doc.match(new RegExp(`<span class="t">${point}\\s*${DASH}\\s*${TITLE_TEXT}</span>`))
  const text = stripClosingStage((chip ?? legacy ?? [])[1])
  return text || null
}

/** Write one state card, replacing whichever one stands. */
function writeStateCard(html, { kind, point = null, title, text: reason, description = null, stamp, emptyReason, claim, precondition }) {
  const text = String(reason ?? '').trim()
  if (!text) throw new Error(emptyReason)
  const standing = standingPointCards(html)
  if (standing.length) {
    throw new Error(
      `board: refusing to claim ${claim} while ${standing.join(', ')} still stands as current ` +
        'work — the board would contradict itself in one screen. Close that card in the same edit ' +
        `(done ${standing[0]} --none "<reason>") or send it back (queue ${standing[0]}).`,
    )
  }
  // Judged AFTER the contradiction above, which is the more fundamental refusal:
  // a card that may not be written at all owes no advice about its wording.
  const objection = precondition ? precondition(text) : null
  if (objection) throw new Error(objection)
  const card =
    `<details class="now"${STATE_ATTR(kind)}>\n  <summary>${point == null ? '' : numberChip(point)}` +
    `<span class="t">${escapeCardTitle(title)}</span>` +
    `<span class="right"><span class="meta">${stamp}</span></span></summary>\n` +
    `  <div class="body">\n${
      description == null ? renderCardBody(text, { stamp }) : renderCardSections({ description, status: text, stamp })
    }\n  </div>\n</details>\n`
  return insertAsFirstNowCard(stripStateCards(html), card)
}

/**
 * Archive `point` AND settle what current work is afterwards, in ONE document.
 * Either a successor is promoted from the queue (`next` + `nextStatus`), or the
 * absence is named (`none`), or — with parallel work — the section still holds
 * another card on its own. Anything else is REFUSED: leaving the section empty
 * is the defect, and forgetting must not be able to reach it.
 */
export function closeCard(html, point, { text, end = berlinStamp(), next = null, nextStatus, none, stamp, queueData = null, span = null, nextSpan = null, checked = '' } = {}) {
  if (next != null && none) throw new Error('board: done takes EITHER --next or --none, never both')
  const at = stamp ?? end
  const archived = toDone(html, point, { text, end, span, queueData, checked })
  if (next != null) {
    const status = String(nextStatus ?? '').trim()
    if (!status) throw new Error(`board: --next ${next} needs the new card's status text`)
    return toNow(archived, next, status, { stamp: at, queueData, span: nextSpan })
  }
  if (none) return toNoCurrentWork(archived, none, { stamp: at })
  if (!hasCurrentWork(archived)) {
    throw new Error(
      `board: archiving ${point} would leave "Woran ich gerade arbeite" EMPTY, which the reader ` +
        'reads as "nothing is happening" and the unit layer reads as a failure. Say what follows in ' +
        `the SAME edit: done ${point} --next <m> "<status>" to promote the next point, or ` +
        `done ${point} --none "<reason>" when there is genuinely nothing to promote.`,
    )
  }
  return archived
}

/**
 * Split `done`'s argv into its buckets: the closing text, an optional
 * `--next <m> "<status>"` and an optional `--none "<reason>"`. Pure so the
 * flag handling is pinned by tests rather than by the shape of one `indexOf`.
 */
export function parseDoneArgs(rest) {
  const args = (Array.isArray(rest) ? rest : []).map((a) => String(a))
  const out = { point: args[0], words: [], next: null, nextWords: [], noneWords: [], hasNone: false, checked: '' }
  let bucket = 'words'
  const tail = args.slice(1)
  for (let i = 0; i < tail.length; i += 1) {
    const a = tail[i]
    // `--checked "<backends>"` takes exactly its one value and leaves the bucket
    // as it was, so it may stand anywhere on the line (point 1535).
    if (a === '--checked') {
      out.checked = String(tail[i + 1] ?? '').trim()
      i += 1
      continue
    }
    if (a === '--next') {
      if (out.next != null) throw new Error('board: --next given twice')
      bucket = 'next-point'
      continue
    }
    if (a === '--none') {
      out.hasNone = true
      bucket = 'noneWords'
      continue
    }
    if (bucket === 'next-point') {
      if (!/^\d+$/.test(a)) throw new Error(`board: --next takes the successor's POINT NUMBER, got "${a}"`)
      out.next = a
      bucket = 'nextWords'
      continue
    }
    out[bucket].push(a)
  }
  if (bucket === 'next-point') throw new Error('board: --next needs a point number')
  return out
}

/** The exact accepted `done` syntax, printed by the one measures refusal. */
export const DONE_USAGE =
  'node scripts/board.mjs done <point> "<Umgesetzte Maßnahmen: 1-3 Sätze, was sich für den Spieler geändert hat>" ' +
  '[--checked "<beide Backends|WebGPU|WebGL 2>"] [--next <m> "<status>" | --none "<reason>"] ' +
  `(any "<text>" may be ${TEXT_STDIN_FLAG}, but stdin feeds only one of them)`

/**
 * `done` now requires at least three words containing letters to reject
 * placeholders (user decision 09.12.2026, superseding the presence-only check).
 */
export function requireMeasuresText(text, point) {
  const words = String(text ?? '').split(/\s+/).filter((word) => /\p{L}/u.test(word))
  if (words.length >= 3) return
  throw new Error(`board: done ${point ?? '<point>'} needs the measures text (what was changed). Accepted syntax: ${DONE_USAGE}`)
}

/**
 * Split `closing`'s argv into the point it closes, an optional `--title
 * "<Betreff>"` and the reason. Pure, so the flag handling is pinned by tests —
 * and the point is a POSITIONAL argument now (point 655), because the card must
 * name it and a caller that has to remember to write it into the text will one
 * day not.
 */
export function parseClosingArgs(rest) {
  const args = (Array.isArray(rest) ? rest : []).map((a) => String(a))
  const [point, ...tail] = args
  const out = { point: point ?? '', subject: null, words: [] }
  for (let i = 0; i < tail.length; i += 1) {
    if (tail[i] !== '--title') {
      out.words.push(tail[i])
      continue
    }
    if (out.subject != null) throw new Error('board: --title given twice')
    out.subject = String(tail[i + 1] ?? '').trim()
    if (!out.subject) throw new Error('board: --title needs the point SUBJECT as its value')
    i += 1
  }
  return out
}

/**
 * Put a question to the user as a "Von dir zu klären" card, at the TOP of the
 * section (point 421). Until now the board could only DROP such a card, so the
 * one thing the rule demands — that every decision asked of the user stands
 * there — had to be hand-edited into the HTML, and the guard's remedy could not
 * name a command. The card carries a TITLE ONLY in its collapsed header, per the
 * board's binding structure, and the body says what is to be decided.
 */
export function addVdzk(html, title, text) {
  // EVERY CALLER IS HELD TO THE SAME TYPED AUTHORITY. `--automated` used to be
  // the enforcement boundary, which left a direct vdzk-add call able to park an
  // owner-decidable question. The pure judge now stands at the lowest writer.
  // Keep the specific empty-field errors: they name the visible damage better
  // than the general admissibility refusal does.
  if (!String(title ?? '').trim()) throw new Error('board: vdzk-add needs a title — the collapsed card shows nothing else')
  if (!String(text ?? '').trim()) throw new Error('board: vdzk-add needs the question itself as the card body')
  const verdict = judgeAutomatedCard({ title, body: text })
  if (!verdict.ok) throw new Error(verdict.reason)
  // ESCAPED, body included — the only builder that escapes its body (four-eyes
  // review 30.07.2026): the
  // guard's remedy line hands out a literal `"<Titel der Frage>"` placeholder, so
  // a paste of it is the LIKELY first call — and an unescaped `<` produces a card
  // whose title parses as empty, i.e. an invisible open question.
  const esc = (s) => String(s ?? '').trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const head = esc(title)
  // THE AUTHORITY TAG IS JUDGED, THEN DROPPED. It selects the user-owned
  // category for the gate above; on the rendered card it would be English jargon
  // in front of a German question, addressed to the writer rather than the
  // reader. The refusals stay reachable either way — the tag is read from the
  // caller's text, not from the card.
  const body = renderCardBody(withoutCategoryLine(text), { escape: esc })
  if (!body) throw new Error('board: vdzk-add needs the question itself as the card body')
  // THE ONE ROUTING CUT (user order 22.09.2026): a decision the batch already
  // took is no open question, so its record goes to the decision log below
  // Erledigt instead of flooding "Von dir zu klären". Decided here, at the
  // lowest writer, by the title prefix alone — every producer keeps its text.
  const key = isDecisionRecordTitle(title) ? 'log' : 'vdzk'
  const { from, end } = sectionBounds(html, key)
  const section = html.slice(from, end)
  const standing = [...section.matchAll(/<details>\s*<summary><span class="t">[\s\S]*?<\/details>\s*/g)]
    .map((card) => titleOf(card[0]))
    .find((standingTitle) => standingTitle === head)
  if (standing) {
    throw new Error(
      key === 'log'
        ? `board: decision record "${standing}" already stands under "${DECISION_LOG_TITLE}" — ` +
          'a genuinely new record needs a distinguishable title'
        : `board: open question "${standing}" already stands under "Von dir zu klären" — ` +
          'a genuinely new question needs a distinguishable title',
    )
  }
  const card =
    `<details>\n  <summary><span class="t">${head}</span></summary>\n` +
    `  <div class="body">\n${body}\n  </div>\n</details>\n`
  return `${html.slice(0, from)}\n${card}${html.slice(from).replace(/^\n/, '')}`
}

/** The title prefix every decision record carries (the admissible shape of vdzk-admissibility-core). */
export const DECISION_RECORD_PREFIX = `${DECISION_LOG_TITLE}:`

/** Is this the title of a decision record rather than of an open question? */
export function isDecisionRecordTitle(title) {
  return /^Entscheidungsprotokoll:/i.test(String(title ?? '').trim())
}

/**
 * Record a decision the batch took on its own in the decision log. The writer
 * is `addVdzk`, so the admissibility judgement and the escaping are the same;
 * this entry point only insists on the prefix that routes the card there.
 */
export function addDecisionRecord(html, title, text) {
  if (!isDecisionRecordTitle(title)) {
    throw new Error(
      `board: a decision record's title begins "${DECISION_RECORD_PREFIX}" — an open question for the user ` +
        'goes in with: node scripts/board.mjs vdzk-add "<Titel der Frage>" --text-stdin',
    )
  }
  return addVdzk(html, title, text)
}

/**
 * Remove a card from one section, matched on a fragment of its title. An
 * ambiguous fragment throws with the candidates rather than deleting the wrong one.
 */
function removeTitledCard(html, key, fragment, noun) {
  if (!fragment || !String(fragment).trim()) throw new Error('board: need a title fragment')
  const { from, end } = sectionBounds(html, key)
  const section = html.slice(from, end)
  const cards = [...section.matchAll(/<details>\s*<summary><span class="t">[\s\S]*?<\/details>\s*/g)]
  const needle = String(fragment).toLowerCase()
  const hits = cards.filter((c) => titleOf(c[0]).toLowerCase().includes(needle))
  if (hits.length === 0) throw new Error(`board: no ${noun} matching "${fragment}"`)
  if (hits.length > 1) {
    throw new Error(`board: "${fragment}" matches ${hits.length}: ${hits.map((h) => titleOf(h[0])).join(' | ')}`)
  }
  return html.slice(0, from) + section.replace(hits[0][0], '') + html.slice(end)
}

/** Remove a decision record from the decision log (a vetoed or superseded one). */
export function removeDecisionRecord(html, fragment) {
  return removeTitledCard(html, 'log', fragment, 'decision record')
}

/**
 * Remove a "Von dir zu klären" card the user has answered, matched on a
 * fragment of its title. An ambiguous fragment throws with the candidates
 * rather than deleting the wrong question.
 */
export function removeVdzk(html, fragment) {
  return removeTitledCard(html, 'vdzk', fragment, 'open question')
}

/** The empty decision log as the migration writes it: collapsed like every section. */
const DECISION_LOG_SECTION = `<details class="sect">${HEAD.log}\n</details>\n`

/** The board's own restore script opened every section but Erledigt on a first
 *  visit; the decision log stays closed beside it (user order 22.09.2026). */
export const RESTORE_CLOSED_BEFORE = '!/Erledigt/.test(k)'
export const RESTORE_CLOSED_AFTER = '!/Erledigt|Entscheidungsprotokoll/.test(k)'

/** Does the board carry this section? False when absent; throws on structural damage. */
function hasSection(html, key) {
  try {
    sectionBounds(html, key)
    return true
  } catch (error) {
    if (/section not found/.test(String(error?.message))) return false
    throw error
  }
}

/** Every "Von dir zu klären"-shaped card of a section, as matched text in document order. */
const titledCards = (section) => [...section.matchAll(/<details>\s*<summary><span class="t">[\s\S]*?<\/details>\s*/g)].map((m) => m[0])

/**
 * THE ONE-OFF MOVE, repeated harmlessly (user order 22.09.2026). Idempotent:
 * adds the decision log below Erledigt when it is missing, moves every
 * `Entscheidungsprotokoll:` card still standing under "Von dir zu klären" to the
 * top of it in its current order and verbatim, and keeps the new section closed
 * in the board's restore script. A board that already has all three comes back
 * unchanged. Total on a damaged board: it returns the input rather than guess.
 */
export function migrateDecisionLog(html) {
  const source = normaliseLineEndings(html)
  let out = source
  try {
    if (!hasSection(out, 'log')) {
      const { end } = sectionBounds(out, 'done')
      const close = out.indexOf('</details>', end)
      if (close < 0) return source
      let after = close + '</details>'.length
      if (out[after] === '\n') after += 1
      out = `${out.slice(0, after)}${DECISION_LOG_SECTION}${out.slice(after)}`
    }
    const vdzk = sectionBounds(out, 'vdzk')
    const section = out.slice(vdzk.from, vdzk.end)
    const records = titledCards(section).filter((card) => isDecisionRecordTitle(titleOf(card)))
    if (records.length) {
      let left = section
      for (const card of records) left = left.replace(card, '')
      out = out.slice(0, vdzk.from) + left + out.slice(vdzk.end)
      // BELOW the records already in the log (cross-vendor review, fourth
      // round): once the writer routes by prefix, no new record lands under
      // "Von dir zu klären", so the ones still standing there are older than
      // every record in the log and newest-first puts them underneath.
      const { from, end } = sectionBounds(out, 'log')
      const logCards = [...out.slice(from, end).matchAll(/<details>\s*<summary>[\s\S]*?<\/details>\s*/g)]
      const moved = records.map((card) => `${card.trimEnd()}\n`).join('')
      if (logCards.length) {
        const last = logCards[logCards.length - 1]
        let at = from + last.index + last[0].trimEnd().length
        const lead = out[at] === '\n' ? '' : '\n'
        if (!lead) at += 1
        out = `${out.slice(0, at)}${lead}${moved}${out.slice(at)}`
      } else {
        out = `${out.slice(0, from)}\n${moved}${out.slice(from).replace(/^\n/, '')}`
      }
    }
  } catch {
    return source
  }
  return out.split(RESTORE_CLOSED_BEFORE).join(RESTORE_CLOSED_AFTER)
}

/** The archive page's own heading for the decision log, and its link anchor. */
export const ARCHIVE_LOG_ANCHOR = 'entscheidungsprotokoll'
const ARCHIVE_LOG_HEAD = `<h2 id="${ARCHIVE_LOG_ANCHOR}">${DECISION_LOG_TITLE}</h2>`

/** The two archive links' German wording, in the phrasing of the done section. */
export const ARCHIVE_LINK_TEXT = {
  done: {
    label: 'Archiv der erledigten Punkte',
    many: (n) => `Die älteren ${n} erledigten Punkte stehen im`,
    one: 'Der ältere erledigte Punkt steht im',
    none: 'Die älteren erledigten Punkte stehen im',
  },
  log: {
    label: 'Archiv des Entscheidungsprotokolls',
    many: (n) => `Die älteren ${n} Entscheidungen stehen im`,
    one: 'Die ältere Entscheidung steht im',
    none: 'Die älteren Entscheidungen stehen im',
  },
}

/**
 * Rotate and PERSIST in the one order that cannot lose a record (cross-vendor
 * review 29.09.2026): the archive is written first, the board second. A failure
 * before or at the archive write leaves the board untouched; a failure between
 * the two leaves the cards on BOTH pages, and the next pass removes them from
 * the board without archiving them twice.
 */
export function runArchiveRotation({ board, archive, writeArchive, writeBoard, pageUrl = ARCHIVE_PAGE_URL }) {
  const r = rotateBoardArchives({ board, archive, pageUrl })
  if (r.archive !== archive) writeArchive(r.archive)
  if (r.board !== board) writeBoard(r.board)
  return r
}

/**
 * The publish path's board start (cross-vendor review, fourth round): migrate
 * AND rotate, so a first publish that moves more than the cap of records into
 * the log cannot publish it oversized. Archive written first, as above; the
 * board comes back for the publisher's own single write. No archive page, or a
 * board the rotation cannot read: migrate only, and the structure gate judges.
 */
export function rotateForPublish({ board, archive, writeArchive, pageUrl = ARCHIVE_PAGE_URL }) {
  if (archive == null) return migrateDecisionLog(board)
  let r
  try {
    r = rotateBoardArchives({ board, archive, pageUrl })
  } catch {
    return migrateDecisionLog(board)
  }
  if (r.archive !== archive) writeArchive(r.archive)
  return r.board
}

/** One section's archive link paragraph, counting the cards the archive holds for it. */
export function archiveLinkParagraph(key, archived, pageUrl = ARCHIVE_PAGE_URL) {
  const text = ARCHIVE_LINK_TEXT[key]
  const n = Number(archived) || 0
  const lead = n > 1 ? text.many(n) : n === 1 ? text.one : text.none
  const href = key === 'log' ? `${pageUrl}#${ARCHIVE_LOG_ANCHOR}` : pageUrl
  return `<p class="archive-link">${lead} <a href="${href}">${text.label}</a>.</p>`
}

/** Where each of the archive page's two sections holds its cards. Positions
 *  are taken right after each closing `</h2>` (a newline there is skipped), so a
 *  single-line archive places its cards inside their section too (cross-vendor
 *  review 29.09.2026: a next-newline lookup returned 0 there). */
export function archiveSpans(archive) {
  const doneHead = archive.indexOf('<h2>')
  const logHead = archive.indexOf(ARCHIVE_LOG_HEAD)
  const tail = [archive.indexOf('<footer', logHead), archive.indexOf('</main>', logHead)].filter((i) => i > logHead)
  const after = (at) => (archive[at] === '\n' ? at + 1 : at)
  return {
    done: { at: after(archive.indexOf('</h2>', doneHead) + '</h2>'.length), end: logHead },
    log: { at: after(logHead + ARCHIVE_LOG_HEAD.length), end: tail.length ? Math.min(...tail) : archive.length },
  }
}

const ARCHIVE_CARD = /<details>\s*<summary>[\s\S]*?<\/details>\s*/g

/**
 * Rotate BOTH capped sections in one pass (point 371, widened by the user order
 * of 22.09.2026): the oldest cards beyond each cap move to the top of their own
 * section on the archive page, newest first like the board, and each section's
 * link paragraph is rewritten with the count its archive now holds. The decision
 * log section is added to the archive page below the done cards when missing;
 * the done cards keep going under the FIRST `<h2>`, so the two never mix.
 * Pure; throws when a section cannot be found, as the rotation always did.
 */
export function rotateBoardArchives({ board, archive, pageUrl = ARCHIVE_PAGE_URL, caps } = {}) {
  let b = migrateDecisionLog(board)
  let a = normaliseLineEndings(archive)
  if (a.indexOf('<h2>') < 0) throw new Error('archive page has no <h2> — did the archive markup change?')
  if (!a.includes(ARCHIVE_LOG_HEAD)) {
    const tail = [a.indexOf('<footer'), a.indexOf('</main>')].filter((i) => i >= 0)
    const at = tail.length ? Math.min(...tail) : a.length
    a = `${a.slice(0, at)}${ARCHIVE_LOG_HEAD}\n${a.slice(at)}`
  }
  const limits = { done: ERLEDIGT_ON_BOARD, log: ENTSCHEIDUNGEN_ON_BOARD, ...(caps ?? {}) }
  const moved = { done: 0, log: 0 }
  const archived = { done: 0, log: 0 }
  for (const key of ['done', 'log']) {
    const { from, end } = sectionBounds(b, key)
    const section = b.slice(from, end)
    const cards = section.match(ARCHIVE_CARD) ?? []
    const overflow = cards.slice(limits[key])
    let kept = section
    for (const card of overflow) kept = kept.replace(card, '')
    b = b.slice(0, from) + kept + b.slice(end)
    // A RETRY AFTER AN INTERRUPTED ROTATION ADDS NOTHING TWICE: the archive is
    // written first, so an earlier pass whose board write never landed left its
    // overflow as the TOP block of the archive section, in the same order, and
    // this pass's overflow ENDS with that block. Only that exact suffix/prefix
    // overlap is skipped (cross-vendor review, fourth round): a text match
    // anywhere in the archive would drop a legitimately repeated record, whose
    // older twin was archived before the cards that stood between them.
    const span = archiveSpans(a)[key]
    const top = (a.slice(span.at, span.end).match(ARCHIVE_CARD) ?? []).map((card) => card.trimEnd())
    let overlap = Math.min(overflow.length, top.length)
    const same = (k) => overflow.slice(overflow.length - k).every((card, i) => card.trimEnd() === top[i])
    while (overlap > 0 && !same(overlap)) overlap -= 1
    const fresh = overflow.slice(0, overflow.length - overlap)
    if (fresh.length) {
      a = a.slice(0, span.at) + fresh.map((card) => `${card.trimEnd()}\n`).join('') + a.slice(span.at)
    }
    moved[key] = overflow.length
  }
  for (const key of ['done', 'log']) {
    const span = archiveSpans(a)[key]
    archived[key] = (a.slice(span.at, span.end).match(ARCHIVE_CARD) ?? []).length
    const { from, end } = sectionBounds(b, key)
    const section = b.slice(from, end).replace(/\n?<p class="archive-link">[\s\S]*?<\/p>/g, '')
    const hasCards = (section.match(ARCHIVE_CARD) ?? []).length > 0
    const link = hasCards || archived[key] ? `\n${archiveLinkParagraph(key, archived[key], pageUrl)}` : ''
    b = b.slice(0, from) + section.replace(/\n*$/, '') + link + b.slice(end)
  }
  return { board: b, archive: a, moved, archived }
}

/**
 * Replace the body of the current-work card for `point` with the text's
 * paragraphs, the first one stamped. Throws when there is no such card — a status for a point that is
 * not shown as current work would be a status nobody can read, and silently
 * doing nothing is the failure this project keeps paying for.
 */
export function setCardStatus(html, point, text, stamp = berlinStamp()) {
  if (typeof html !== 'string' || !html) throw new Error('board: empty document')
  html = unwrapCardHeaderGroups(html)
  if (!/^\d+$/.test(String(point))) throw new Error(`board: not a point number: ${point}`)
  if (!text || !String(text).trim()) throw new Error('board: refusing to write an empty status')
  // BOUNDED TO ITS OWN CARD (four-eyes review, 12.08.2026). The run to the body
  // used to be free, so a card that had lost its body sent the rewrite into the
  // NEXT card's body — a status for one point silently overwriting another
  // point's text, with markup that still looked plausible afterwards. A card
  // without a body is now simply not found, and the refusal says so.
  const re = new RegExp(`(${NOW_HEAD(point)}${WITHIN_CARD}<div class="body">)${WITHIN_CARD}(</div>\\s*</details>)`)
  const { from, end, text: section } = nowSectionSlice(html)
  if (!re.test(section)) throw new Error(`board: no current-work card for point ${point} — add the card first`)
  const card = nowCard(html, point)
  const status = card ? stripLeadingTitle(text, stripClosingStage(stripPointPrefix(titleOf(card), point))) : text
  // ONLY THE STATUS IS REPLACED: the description is read back from the card and
  // written unchanged (byte-identical; only `describe` changes it).
  const rewritten = section.replace(re, (whole, head, tail) => {
    // Cut at the divider ELEMENT, whatever the line breaks around it.
    const inner = whole.slice(head.length, whole.length - tail.length)
    const at = inner.indexOf('<hr class="split">')
    const kept = at < 0 ? '' : inner.slice(0, at).trimEnd()
    return kept
      ? `${head}${kept}\n${renderStatusSection({ status, stamp })}\n  ${tail}`
      : `${head}\n${renderCardSections({ status, stamp })}\n  ${tail}`
  })
  return html.slice(0, from) + rewritten + html.slice(end)
}

/** The description lines alone (the placeholder when there is none). */
function renderDescriptionSection(description, { indent = '    ' } = {}) {
  const all = renderCardSections({ description, indent })
  return all.slice(0, all.indexOf(`${indent}<hr class="split">`)).replace(/\n$/, '')
}

const CARD_BODY_RE = /(<div class="body">)([\s\S]*?)(\s*<\/div>\s*<\/details>)/

/**
 * `card` with its description set to `description`. A card already split keeps
 * its status bytes; a card from before the split keeps its whole body, byte
 * for byte, as the status (`status` replaces it — the queue's case).
 */
function withCardDescription(card, description, { status = null } = {}) {
  return String(card).replace(CARD_BODY_RE, (_m, open, inner, close) => {
    const desc = renderDescriptionSection(description)
    const at = inner.indexOf('<hr class="split">')
    if (at >= 0) return `${open}\n${desc}\n    ${inner.slice(at)}${close}`
    const rest = status == null
      ? [`    <hr class="split">`, `    <p class="status-head">${STATUS_SECTION_TITLE}</p>`, ...(inner.trim() ? [`    ${inner.trim()}`] : [])].join('\n')
      : renderStatusSection({ status })
    return `${open}\n${desc}\n${rest}${close}`
  })
}

/** Every point card of one section as `{ point, html, state }`, in order. */
function sectionPointCards(html, key) {
  let bounds
  try {
    bounds = sectionBounds(html, key)
  } catch {
    return []
  }
  const section = String(html).slice(bounds.from, bounds.end)
  return [...section.matchAll(/<details(?: class="now"[^>]*)?>\s*<summary>[\s\S]*?<\/details>/g)]
    .map((m) => {
      const summary = (m[0].match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1] ?? ''
      const { chip, legacy } = summaryPoint(summary)
      const state = (m[0].match(/^<details[^>]*data-state="([^"]*)"/) ?? [])[1] ?? null
      return { point: chip ?? legacy, html: m[0], state }
    })
    .filter((c) => c.point != null)
}

/** Replace the cards `edit` returns a new text for, inside the section alone. */
function editSectionCards(html, key, edit) {
  let bounds
  try {
    bounds = sectionBounds(html, key)
  } catch {
    return html
  }
  let section = html.slice(bounds.from, bounds.end)
  for (const card of sectionPointCards(html, key)) {
    const next = edit(card)
    if (next != null && next !== card.html) section = section.replace(card.html, () => next)
  }
  return html.slice(0, bounds.from) + section + html.slice(bounds.end)
}

/** The section ('now' | 'queue' | 'done') whose card `describe` edits for `point`, or null. */
export function describedSection(html, point) {
  return ['now', 'queue', 'done'].find((key) => sectionPointCards(html, key).some((c) => c.point === String(point))) ?? null
}

/**
 * `board.mjs describe`: set the DESCRIPTION of a point's card — its current-work
 * card, else its queue card, else its Erledigt card. The only writer of the
 * description after the card exists; the status stays as it is.
 */
export function setCardDescription(html, point, text) {
  if (!/^\d+$/.test(String(point))) throw new Error(`board: not a point number: ${point}`)
  const description = String(text ?? '').trim()
  if (!description) throw new Error('board: refusing to write an empty description')
  const words = description.split(/\s+/).length
  if (words > DESCRIPTION_WORD_LIMIT) {
    throw new Error(
      `board: a description is 1-3 sentences on what the point delivers — ${words} words is over ` +
        `${DESCRIPTION_WORD_LIMIT}; progress belongs in the status (node scripts/board.mjs status <point> "<text>")`,
    )
  }
  const key = describedSection(html, point)
  if (!key) throw new Error(`board: point ${point} has no card on the board to describe`)
  let done = false
  return editSectionCards(html, key, (card) => {
    if (done || card.point !== String(point)) return null
    done = true
    const status = key === 'queue' && !hasCardSections(card.html) ? QUEUE_STATUS_TEXT : null
    return withCardDescription(card.html, description, { status })
  })
}

/**
 * ONE-TIME MIGRATION to the description/status split. A current-work or
 * Erledigt card keeps its whole body as its status and gets the description
 * taken from the point's German text in `.claude/board-queue.json` (`queueData`);
 * a queue card's prose IS its description (the queue rebuild renders it so)
 * and its status says no work has started. Cards already split are left alone;
 * state cards are not point cards. Returns the board and what it did,
 * including the points whose description stays the visible placeholder.
 */
export function migrateCardDescriptions(html, queueData = null) {
  const counts = { now: 0, queue: 0, done: 0 }
  const missing = { now: [], queue: [], done: [] }
  const skipped = []
  let out = String(html ?? '')
  for (const key of ['now', 'queue', 'done']) {
    out = editSectionCards(out, key, (card) => {
      if (hasCardSections(card.html)) return null
      if (key === 'now' && card.state && card.state !== 'stub') return null
      counts[key]++
      if (key === 'queue') {
        // Only a body of plain paragraphs is prose this can carry; anything
        // else (a list, a table) stays untouched and is reported.
        const inner = (card.html.match(CARD_BODY_RE) ?? [])[2] ?? ''
        if (inner.replace(/<p>[\s\S]*?<\/p>/g, '').trim()) {
          counts.queue--
          skipped.push(card.point)
          return null
        }
        const prose = queueDescription(card.html)
        if (!prose) missing.queue.push(card.point)
        // The generated stub stays what the queue rebuild renders for "no prose yet".
        return withCardDescription(card.html, prose || escapePlain(QUEUE_STUB_BODY), { status: QUEUE_STATUS_TEXT })
      }
      const description = queuedDescription(queueData, card.point)
      if (!description) missing[key].push(card.point)
      return withCardDescription(card.html, description)
    })
  }
  return { html: out, counts, missing, skipped }
}

/**
 * Move the PROJECTED END of a current-work card's header to `end` ("HH:MM"),
 * keeping the start stamp it already carries.
 *
 * WHY IT EXISTS: `dashboard-guard-core`'s `now-eta-past` audit refuses a turn
 * end while a running card promises an end time that has passed, and it names
 * the remedy — "give each a realistic new ~HH:MM". Until now NOTHING could
 * write one. `promoteToNow` needs a queue card the running point no longer
 * has, `toNow` derives the header from that same missing card, and `status`
 * touches only the body — so the only ways out were hand-editing the HTML (the
 * edit that once wrote the file back with CRLF and crashed `attest`) or
 * `--waive-audit`, which papers over exactly what the audit is for. On
 * 09.09.2026 the user hit the visible half of this: the board promised 11:46
 * for work still running at 13:40.
 */
export function setCardTimes(html, point, end, { span = null, now = new Date() } = {}) {
  if (typeof html !== 'string' || !html) throw new Error('board: empty document')
  html = unwrapCardHeaderGroups(html)
  if (!/^\d+$/.test(String(point))) throw new Error(`board: not a point number: ${point}`)
  const wanted = String(end ?? '').trim().replace(/^~\s*/, '')
  if (!/^\d{1,2}:\d{2}$/.test(wanted)) {
    throw new Error(`board: not a time of day: ${end} — give the projected end as "HH:MM"`)
  }
  // BOUNDED TO ITS OWN CARD, exactly as `setCardStatus` is: a free run to the
  // next `<span class="meta">` would rewrite the NEXT card's header when this
  // card has none.
  const re = new RegExp(`(${NOW_HEAD(point)}${WITHIN_CARD}<span class="meta">)([^<]*)(</span>)`)
  const { from, end: to, text: section } = nowSectionSlice(html)
  const m = section.match(re)
  if (!m) throw new Error(`board: no current-work card for point ${point} — add the card first`)
  // The START is never rewritten: it is when the work actually began, and a
  // re-estimate that moved it would erase how long the point has been running.
  const start = (String(m[2]).match(START_FIELD_RE) ?? [])[1]
  if (!start) throw new Error(`board: the card for point ${point} carries no start time: "${m[2]}"`)
  // With the card-times record the start comes from the record (and is the same
  // moment); the line is rendered whole, session count included.
  const line = span ? cardTimeLine(span) : legacyTimeLine(m[2], start, wanted, now)
  const rewritten = section.replace(re, (_all, head, _old, tail) => `${head}${line}${tail}`)
  return html.slice(0, from) + rewritten + html.slice(to)
}

/**
 * Retitle the card for `point` — the current-work card when there is one, the
 * queue card otherwise. Times, estimate and body are left exactly as they were.
 *
 * WHY IT EXISTS (point 439): a now-card had no retitling command at ALL, so the
 * three current-work cards of 30.07.2026 had to be fixed by hand-editing the
 * board HTML — the act that then wrote the file back with CRLF and crashed
 * `attest` (see `normaliseLineEndings`). The queue side had the same gap in a
 * milder form: only `.claude/board-queue.json` could be hand-typed.
 */
export function setCardTitle(html, point, title) {
  if (typeof html !== 'string' || !html) throw new Error('board: empty document')
  html = unwrapCardHeaderGroups(html)
  if (!/^\d+$/.test(String(point))) throw new Error(`board: not a point number: ${point}`)
  const text = String(title ?? '').trim()
  if (!text) throw new Error('board: refusing to write an empty title')
  // A SANCTIONED WRITER MAY NOT PRODUCE WHAT THE PUBLISH GATE REFUSES (four-eyes
  // review, 12.08.2026): a title that says only which STAGE the work is in is
  // exactly the card point 655 ended, and writing one here would leave the board
  // unpublishable one command later.
  if (stageOnlyTitle(text)) {
    throw new Error(
      `board: "${text}" names a STAGE and no subject — a card title says what the point IS. ` +
        `For the closing card use node scripts/board.mjs closing ${point} "<Grund>", which composes ` +
        `"<Betreff>: ${CLOSING_STAGE}" itself.`,
    )
  }
  // Both sections carry the number in a chip of its own since point 655, so a
  // retitle only ever rewrites the SUBJECT — and a now-card still written in the
  // old shape ("439 — …") is lifted into the chip shape on the way. The queue
  // branch below writes the text as given, without stripping a "439 — " prefix.
  // ON A CLOSING CARD THE TITLE KEEPS ITS SHAPE. The marker and the composed
  // title are one statement; retitling only the subject would leave a card the
  // gate reads as a false closing marker.
  const now = nowSectionSlice(html, { whenMissing: 'document' })
  const closingMarked = new RegExp(
    `<details class="now"[^>]*data-state="closing"[^>]*>\\s*<summary>[\\s\\S]*?${CARD_NUMBER_SOURCE(point)}`,
  ).test(now.text)
  // A CLOSING SHAPE IS THE CLOSING STATE (four-eyes review, 12.08.2026). Writing
  // that title onto an ordinary card would produce the unmarked closing card the
  // gate refuses — and the command that writes the state properly is one line
  // away, so it is named rather than approximated.
  if (!closingMarked && looksLikeClosingTitle(text)) {
    throw new Error(
      `board: "${text}" is the CLOSING card's shape, and this card is not the closing card. ` +
        `Write that state with node scripts/board.mjs closing ${point} "<Grund>", which composes the ` +
        'title and sets the marker together.',
    )
  }
  const bare = escapeCardTitle(closingMarked ? closingCardTitle(stripPointPrefix(text, point)) : stripPointPrefix(text, point))
  const chipRe = new RegExp(
    `(<details class="now"[^>]*>\\s*<summary>\\s*${CARD_TITLE_HEAD_SOURCE(point)})` +
      `(?:(?!</span>)[\\s\\S])*(</span>)`,
  )
  if (chipRe.test(now.text)) {
    const rewritten = now.text.replace(chipRe, (_m, head, tail) => `${head}${bare}${tail}`)
    return html.slice(0, now.from) + rewritten + html.slice(now.end)
  }
  const legacyRe = new RegExp(
    `(<details class="now"[^>]*>\\s*<summary>\\s*)<span class="t">\\s*${point}\\s*${DASH}(?:(?!</span>)[\\s\\S])*(</span>)`,
  )
  if (legacyRe.test(now.text)) {
    const rewritten = now.text.replace(
      legacyRe,
      (_m, head, tail) => `${head}${numberChip(point)}<span class="t">${bare}${tail}`,
    )
    return html.slice(0, now.from) + rewritten + html.slice(now.end)
  }
  // SCOPED TO THE QUEUE (four-eyes review, 12.08.2026): the archived cards carry
  // the very same markup, so an unscoped fallback retitled FINISHED work for a
  // point that had no card left in either live section — silently, since the
  // command reports success either way. The Erledigt section is history; a
  // retitle there is a hand edit's business, not this command's.
  const queueRe = new RegExp(
    `(<summary>${CARD_TITLE_HEAD_SOURCE(point)})(?:(?!</span>)[\\s\\S])*(</span>)`,
  )
  try {
    const { from, end } = sectionBounds(html, 'queue')
    const section = html.slice(from, end)
    if (queueRe.test(section)) {
      const rewritten = section.replace(queueRe, (_m, head, tail) => `${head}${escapeCardTitle(text)}${tail}`)
      return html.slice(0, from) + rewritten + html.slice(end)
    }
  } catch {
    /* no queue section — the refusal below is the honest answer */
  }
  throw new Error(`board: no current-work or queue card for point ${point}`)
}

/** Hours the queue card for `point` promises, or null — what a promotion carries. */
export function queueEstimateHours(html, point) {
  const card = queueCard(html, point)
  return card ? estimateHours(metaOf(card)) : null
}

/**
 * What to TELL the caller when a point is promoted with no estimate (point 439):
 * the now-card then renders its start time alone, so the reader gets a card in
 * active work with no expected end — the invisibility this point is about. A
 * string to print, or null when the estimate is there and the header carries it.
 */
export function promotionEstimateWarning(html, point) {
  return queueEstimateHours(html, point) == null
    ? `board: point ${point} was promoted with NO estimate, so its card shows a start time and no ` +
        `expected end. Give it one: node scripts/board.mjs eta ${point} "<HH:MM>" (a queue --estimate no ` +
        'longer reaches the promoted card)'
    : null
}

// ═══ Card times: the original start, the session count, dated spans ═══
// User 05.10.2026: a successor session wrote its takeover time as the card's
// start ("14:00 – 14:30" for many hours of work), and a span over 24 h was
// indistinguishable from a short one. The start is now RECORDED once, at the
// first promotion (`.claude/board-card-times.json`, written by board.mjs), and
// every header is rendered from that record.

/** An optional "DD.MM." / "DD.MM.YY" date in front of a clock, as source text. */
const DATE_PREFIX = '\\d{1,2}\\.\\d{1,2}\\.(?:\\d{2})?\\s+'
/** A header's start field: the clock, with the date a long span puts in front. */
const START_FIELD_RE = new RegExp(`^\\s*((?:${DATE_PREFIX})?\\d{1,2}:\\d{2})`)

/** The separator between start and end, and the session suffix's noun. */
export const CARD_SPAN_SEPARATOR = ' – '
export const SESSIONS_WORD = 'Sitzungen'

const BERLIN_PARTS = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  year: '2-digit',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function berlinParts(date) {
  const p = Object.fromEntries(BERLIN_PARTS.formatToParts(date).map((x) => [x.type, x.value]))
  return { day: p.day, month: p.month, year: p.year, clock: `${p.hour}:${p.minute}` }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Which notation a span needs: 'time' (≤ 24 h), 'date' (> 24 h), 'year' (> 1 calendar year). */
export function cardSpanBand(start, end) {
  const from = new Date(start)
  const to = new Date(end)
  const [a, b] = from <= to ? [from, to] : [to, from]
  const yearOn = new Date(a)
  yearOn.setUTCFullYear(yearOn.getUTCFullYear() + 1)
  if (b > yearOn) return 'year'
  if (b - a > DAY_MS) return 'date'
  return 'time'
}

function bandStamp(date, band, { projected = false } = {}) {
  const p = berlinParts(date)
  const clock = `${projected ? '~' : ''}${p.clock}`
  if (band === 'year') return `${p.day}.${p.month}.${p.year} ${clock}`
  if (band === 'date') return `${p.day}.${p.month}. ${clock}`
  return clock
}

/**
 * "09:12 – 14:30", "03.10. 09:12 – 05.10. 14:30" or
 * "03.10.25 09:12 – 05.10.26 14:30" (Europe/Berlin), by the distance between the
 * two. A projected end carries "~" before its clock, after any date, so the
 * estimate audit's `~HH:MM` still finds it.
 */
export function formatCardSpan(start, end, { projected = false } = {}) {
  const band = cardSpanBand(start, end)
  return `${bandStamp(new Date(start), band)}${CARD_SPAN_SEPARATOR}${bandStamp(new Date(end), band, { projected })}`
}

/**
 * A card's whole time line: the span (or the start alone, dated by its distance
 * to `now`, while a running card has no expected end) plus "· <n> Sitzungen"
 * when more than one session worked it.
 */
export function cardTimeLine({ start, end = null, projected = false, sessions = 1, now = new Date() } = {}) {
  const line = end
    ? formatCardSpan(start, end, { projected })
    : bandStamp(new Date(start), cardSpanBand(start, now))
  return Number(sessions) > 1 ? `${line} · ${sessions} ${SESSIONS_WORD}` : line
}

/**
 * The record after `point` is promoted. The START is set once — the first
 * promotion, or the point's first branch commit when that is earlier (the
 * fallback for work begun before a card was promoted) — and never moved again.
 * A promotion by a session other than the last one counts one more session; an
 * unknown session counts as a new one.
 */
export function recordPromotion(entry, { now = new Date(), session = '', fallbackStart = null, eta = null } = {}) {
  const at = new Date(now)
  const fallback = fallbackStart ? new Date(fallbackStart) : null
  const start = entry?.start ?? (fallback && fallback < at ? fallback : at).toISOString()
  // DISTINCT sessions (cross-vendor review): A → B → A is two sessions, so the
  // ids already counted are kept; an unknown session always counts.
  const sessionIds = Array.isArray(entry?.sessionIds) ? [...entry.sessionIds] : entry?.session ? [entry.session] : []
  const known = Boolean(session && sessionIds.includes(session))
  if (session && !known) sessionIds.push(session)
  const sessions = entry ? (Number(entry.sessions) || 1) + (known ? 0 : 1) : 1
  return { start, sessions, session: session || '', sessionIds, eta: eta ? new Date(eta).toISOString() : null, end: null }
}

/** The span a recorded card renders: running (projected end) or finished. */
export function spanOf(entry, { now = new Date() } = {}) {
  if (!entry?.start) return null
  const finished = Boolean(entry.end)
  return {
    start: entry.start,
    end: finished ? entry.end : entry.eta ?? null,
    projected: !finished,
    sessions: entry.sessions ?? 1,
    now,
  }
}

/**
 * The moment whose Berlin clock reads `clock` ("HH:MM"), next to `reference`:
 * the nearest one, or with `future` the first at or after the reference (an
 * hour of slack, so an estimate typed at 14:31 for 14:30 stays today).
 */
export function resolveBerlinClock(clock, reference = new Date(), { future = false } = {}) {
  const m = String(clock ?? '').match(/^\s*(\d{1,2}):(\d{2})\s*$/)
  if (!m) return null
  const ref = new Date(reference)
  const [h, min] = berlinParts(ref).clock.split(':').map(Number)
  const base = ref.getTime() - ref.getUTCSeconds() * 1000 - ref.getUTCMilliseconds() +
    ((Number(m[1]) * 60 + Number(m[2])) - (h * 60 + min)) * 60000
  const candidates = [base - DAY_MS, base, base + DAY_MS].map((t) => new Date(t))
  if (future) return candidates.find((c) => c.getTime() >= ref.getTime() - 3600000) ?? candidates[2]
  return candidates.reduce((best, c) => (Math.abs(c - ref) < Math.abs(best - ref) ? c : best))
}

/** The end clock a free "<times>" string names ("09:12 · ~14:30" → "14:30"), or null. */
export function timesEndClock(times) {
  const m = String(times ?? '').match(new RegExp(`[·–-]\\s*~?\\s*(?:${DATE_PREFIX})?~?\\s*(\\d{1,2}:\\d{2})`))
  return m ? m[1] : null
}

/** The first card-head regex match's meta, rewritten — one card's text. */
function withMeta(card, line) {
  return card.replace(/(<span class="meta">)[^<]*(<\/span>)/, (_all, open, close) => `${open}${line}${close}`)
}

const NOW_CARD_RE = new RegExp(`<details class="now"[^>]*>\\s*<summary>\\s*${CARD_NUMBER_SOURCE('(\\d+)')}[\\s\\S]*?</details>`, 'g')

/**
 * Render every recorded card's header from the record: running cards in the
 * current-work section, finished ones in Erledigt — or, with `archive`, every
 * Erledigt-shaped card of an archive page. Cards without a record keep their
 * value. Returns `{ html, rendered }`.
 */
export function applyCardTimes(html, store, { now = new Date(), archive = false } = {}) {
  const source = String(html ?? '')
  const points = store?.points ?? {}
  let rendered = 0
  const render = (text, re, finished) =>
    text.replace(re, (card, point) => {
      const entry = points[point]
      if (!entry?.start || Boolean(entry.end) !== finished) return card
      rendered++
      return withMeta(card, cardTimeLine(spanOf(entry, { now })))
    })
  const doneRe = () => new RegExp(DONE_CARD_RE.source, 'g')
  if (archive) return { html: render(source, doneRe(), true), rendered }
  let out = source
  for (const [key, re, finished] of [['now', NOW_CARD_RE, false], ['done', doneRe(), true]]) {
    let b
    try {
      b = sectionBounds(out, key)
    } catch {
      continue
    }
    out = `${out.slice(0, b.from)}${render(out.slice(b.from, b.end), new RegExp(re.source, 'g'), finished)}${out.slice(b.end)}`
  }
  return { html: out, rendered }
}

/**
 * The records the retroactive pass derives for cards that carry none: start =
 * the point's first branch commit; end = the card's own end clock, placed next
 * to the merge (or last branch commit), never before the start; sessions = the
 * distinct sessions the traces name (at least one), kept as `sessionIds` so a
 * later promotion by one of them is not counted again. A card without a trace is
 * counted in `untraceable` and keeps its value.
 */
export function backfillCardTimes({ store = {}, cards = [], traces = {}, now = new Date() } = {}) {
  const points = { ...(store.points ?? {}) }
  const added = []
  const untraceable = []
  for (const { point, meta, finished } of cards) {
    if (points[point]?.start) continue
    const trace = traces[point]
    if (!trace?.firstCommit) {
      untraceable.push(point)
      continue
    }
    const start = new Date(trace.firstCommit)
    const bare = String(meta ?? '').replace(new RegExp(`\\s*·\\s*\\d+\\s+${SESSIONS_WORD}\\s*$`), '')
    const endClock = finished ? (bare.match(/(\d{1,2}:\d{2})\s*$/) ?? [])[1] : null
    let end = null
    if (finished) {
      const near = new Date(trace.lastCommit ?? trace.firstCommit)
      end = (endClock && resolveBerlinClock(endClock, near)) || near
      if (end < start) end = near < start ? start : near
    }
    const etaClock = finished ? null : timesEndClock(meta)
    points[point] = {
      start: start.toISOString(),
      sessions: Math.max(1, Number(trace.sessions) || 1, trace.sessionIds?.length ?? 0),
      session: '',
      sessionIds: Array.isArray(trace.sessionIds) ? [...trace.sessionIds] : [],
      eta: etaClock ? resolveBerlinClock(etaClock, now, { future: true }).toISOString() : null,
      end: end ? end.toISOString() : null,
    }
    added.push(point)
  }
  return { store: { ...store, v: 1, points }, added, untraceable }
}

/** `{ point, meta, finished }` for every numbered now- and Erledigt card (or every archive card). */
export function timedCards(html, { archive = false } = {}) {
  const source = String(html ?? '')
  const collect = (text, re, finished) =>
    [...text.matchAll(re)].map((m) => ({ point: m[1], meta: metaOf(m[0]), finished }))
  if (archive) return collect(source, new RegExp(DONE_CARD_RE.source, 'g'), true)
  const out = []
  for (const [key, re, finished] of [['now', NOW_CARD_RE, false], ['done', DONE_CARD_RE, true]]) {
    try {
      const b = sectionBounds(source, key)
      out.push(...collect(source.slice(b.from, b.end), new RegExp(re.source, 'g'), finished))
    } catch {
      /* no such section */
    }
  }
  return out
}

/**
 * The whole retroactive pass as ONE transaction over the board, the archive
 * page and the LATEST record (cross-vendor review): the caller runs it inside
 * the board edit lock, so a promotion recorded meanwhile is merged, never
 * overwritten, and both pages are written before anything is published.
 * `traceOf(points)` supplies the branch/session traces.
 */
export function backfillTransaction({ html, archiveHtml = null, store = {}, traceOf = () => ({}), now = new Date() } = {}) {
  const cards = [...timedCards(html), ...(archiveHtml == null ? [] : timedCards(archiveHtml, { archive: true }))]
  const points = [...new Set(cards.map((c) => c.point))]
  const result = backfillCardTimes({ store, cards, traces: traceOf(points), now })
  const board = applyCardTimes(html, result.store, { now })
  const archive = archiveHtml == null ? null : applyCardTimes(archiveHtml, result.store, { now, archive: true })
  return {
    html: board.html,
    archiveHtml: archive?.html ?? null,
    store: result.store,
    cards: cards.length,
    points: points.length,
    added: result.added,
    untraceable: [...new Set(result.untraceable)],
    rendered: board.rendered + (archive?.rendered ?? 0),
  }
}

/**
 * A re-estimated header WITHOUT a record: the start field, its separator and
 * the session suffix stay; a dated start gets a dated end in the same notation
 * (cross-vendor review), an undated one the bare "~HH:MM" it always had.
 */
function legacyTimeLine(meta, start, wanted, now = new Date()) {
  const sep = String(meta).includes('–') ? CARD_SPAN_SEPARATOR : ' · '
  const suffix = (String(meta).match(new RegExp(`\\s*·\\s*\\d+\\s+${SESSIONS_WORD}\\s*$`)) ?? [''])[0]
  const dated = start.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2})?\s/)
  const end = dated
    ? bandStamp(resolveBerlinClock(wanted, now, { future: true }), dated[3] ? 'year' : 'date', { projected: true })
    : `~${wanted}`
  return `${start}${sep}${end}${suffix}`
}

/**
 * The `backfill-times` command as one orchestration with its I/O injected, so
 * the lost-update race is testable (second cross-vendor round). Outside the
 * lock only the dry run reads anything; the real pass reads board, archive and
 * the record INSIDE `editBoard`, whose transform returns `{ html, store }` and
 * whose `afterWrite` writes the archive before the publish.
 */
export function runCardTimesBackfill({
  dryRun = false,
  now = new Date(),
  readBoard,
  readArchive = () => null,
  readStore,
  traceOf,
  editBoard,
  writeArchive = () => {},
} = {}) {
  let tx = null
  const pass = (html) =>
    (tx = backfillTransaction({ html, archiveHtml: readArchive(), store: readStore(), traceOf, now }))
  if (dryRun) {
    pass(readBoard())
    return tx
  }
  editBoard(
    (html) => {
      pass(html)
      return { html: tx.html, store: tx.store }
    },
    () => {
      if (tx?.archiveHtml != null) writeArchive(tx.archiveHtml)
    },
  )
  return tx
}

/**
 * THE BACKLOG SECTION (user order 19.11.2026): collapsed below Erledigt, the
 * count of open docs/backlog.md entries, the newest few, and a link to the
 * whole file. Derived at publish, never edited by hand.
 */
export const BACKLOG_ON_BOARD = 10 // ESTIMATE, calibratable: the section is collapsed

/** A resolution marker in an entry's head line: an upper-case status word in a
 *  marker position (line start, after a bullet's leading date, or after "(",
 *  "—", "–", ",", ";", ":"), or a lower-case "closed" at the start, after a dash,
 *  or after "(", ",", ";", ":" when a date, ":" or ")" follows — so a title that
 *  merely names the word ("Explain the CLOSED badge", "Show the panel (closed by
 *  default)") stays open. */
const BACKLOG_RESOLVED_HEAD =
  /(?:^(?:\d{4}-\d{2}-\d{2}\s+)?|[(—–,;:]\s*)(?:FIXED|ERLEDIGT|CLOSED|WONTFIX|EINGEREIHT)\b|(?:^(?:\d{4}-\d{2}-\d{2}\s+)?|[—–]\s*)closed\b|[(,;:]\s*closed(?=\s*(?:[:)]|\d{2}\.\d{2}\.\d{4}\b|\d{4}-\d{2}-\d{2}\b))/
/** A body line opening with a resolution marker ("ERLEDIGT (17.09.2026): …"). */
const BACKLOG_RESOLVED_LINE = /^\s*(?:FIXED|ERLEDIGT|CLOSED|EINGEREIHT|WONTFIX|[Cc]losed)\b/
const BACKLOG_TITLE_MAX = 120

const DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{2})\.(\d{2})\.(\d{4})\b/

/** An entry's date as ISO `YYYY-MM-DD`, or ''. A heading's trailing
 *  "(DD.MM.YYYY)" and a bullet's leading ISO date win over a date in the prose. */
function backlogDate(head, form) {
  const own = form === 'heading' ? /\((\d{2}\.\d{2}\.\d{4})\)\s*$/.exec(head) : /^(\d{4}-\d{2}-\d{2})\b/.exec(head)
  const m = DATE_RE.exec(own ? own[1] : head)
  if (!m) return ''
  return m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6]}-${m[5]}-${m[4]}`
}

function backlogEntryTitle(head, form) {
  let t = form === 'bullet' ? head.replace(/^\d{4}-\d{2}-\d{2}\s+/, '') : head.replace(/\s*\(\d{2}\.\d{2}\.\d{4}\)\s*$/, '')
  t = t.replace(/\s+/g, ' ').trim()
  if (t.length <= BACKLOG_TITLE_MAX) return t
  const cut = t.slice(0, BACKLOG_TITLE_MAX)
  const space = cut.lastIndexOf(' ')
  return `${(space > BACKLOG_TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()} …`
}

/**
 * The open entries of docs/backlog.md, newest first, as `{ count, entries:
 * [{ title, date }] }`. An entry is a `## ` heading or a top-level `- ` bullet;
 * indented lines and fenced code belong to the entry above. An entry marked
 * resolved or queued in its head line, or by a body line opening with the
 * marker, is neither shown nor counted. Undated entries sort last; equal dates
 * keep the later-written entry first. Throws only on a non-string.
 */
export function parseBacklog(text) {
  if (typeof text !== 'string') throw new Error('backlog: not readable')
  const raw = []
  let cur = null
  let fence = null // the open fence's run (``` or ~~~, any length), CommonMark-style
  for (const line of normaliseLineEndings(text).split('\n')) {
    const run = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (run && run[0] === fence[0] && run.length >= fence.length && !line.slice(line.indexOf(run) + run.length).trim()) fence = null
      continue
    }
    // A backtick run whose info string holds a backtick is inline code, not a fence.
    if (run && !(run[0] === '`' && line.slice(line.indexOf(run) + run.length).includes('`'))) {
      fence = run
      continue
    }
    const head = /^## +(\S.*)$/.exec(line) ?? /^- +(\S.*)$/.exec(line)
    if (head) {
      const form = line.startsWith('## ') ? 'heading' : 'bullet'
      // A heading's optional closing hashes ("## Title (19.11.2026) ##") are not text.
      const text = (form === 'heading' ? head[1].replace(/[ \t]+#+[ \t]*$/, '') : head[1]).trim()
      cur = { head: text, form, resolved: BACKLOG_RESOLVED_HEAD.test(text), at: raw.length }
      raw.push(cur)
    } else if (/^# /.test(line)) {
      cur = null
    } else if (cur && BACKLOG_RESOLVED_LINE.test(line)) {
      cur.resolved = true
    }
  }
  const entries = raw
    .filter((e) => !e.resolved)
    .map((e) => ({ title: backlogEntryTitle(e.head, e.form), date: backlogDate(e.head, e.form), at: e.at }))
    .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : b.at - a.at))
    .map(({ title, date }) => ({ title, date }))
  return { count: entries.length, entries }
}

/** The Backlog section's markup for a parsed backlog, or the unknown state for null. */
export function renderBacklogSection(backlog, { url = BACKLOG_PAGE_URL, limit = BACKLOG_ON_BOARD } = {}) {
  const known = Number.isInteger(backlog?.count) && Array.isArray(backlog?.entries)
  const shown = known ? backlog.entries.slice(0, limit) : []
  const count = !known
    ? 'Anzahl unbekannt — docs/backlog.md war nicht lesbar.'
    : backlog.count === 1
      ? '1 offener Eintrag.'
      : `${backlog.count} offene Einträge${shown.length && shown.length < backlog.count ? `, die neuesten ${shown.length}:` : '.'}`
  const items = shown.map((e) => {
    const date = e.date ? ` <span class="meta">${e.date.split('-').reverse().join('.')}</span>` : ''
    return `<li>${escapeHtmlText(e.title)}${date}</li>`
  })
  const list = items.length ? `<ul class="backlog">\n${items.join('\n')}\n</ul>\n` : ''
  return (
    `${SECT_OPEN}\n${HEAD.backlog}\n<p class="backlog-count">${count}</p>\n${list}` +
    `<p class="backlog-link">Der vollständige Backlog steht in <a href="${url}">docs/backlog.md</a>.</p>\n</details>`
  )
}

/**
 * The board with its Backlog section rendered from `backlogText` and standing
 * directly below Erledigt: an existing one is removed wherever it stands and the
 * fresh one inserted after Erledigt's closer, so the call is idempotent. An
 * unreadable backlog renders the unknown count (fail soft); a board without an
 * Erledigt section throws, like every section edit.
 */
export function applyBacklogSection(html, backlogText, options = {}) {
  let backlog = null
  try {
    backlog = parseBacklog(backlogText)
  } catch {
    backlog = null
  }
  let text = String(html ?? '')
  // Past the section's own closer, as sectionBounds counted it (`</details >` included).
  const pastCloser = (t, end) => end + /^\n?<\/details\s*>/.exec(t.slice(end))[0].length
  if (text.includes(`<h2>${BACKLOG_TITLE}</h2>`)) {
    const { from, end } = sectionBounds(text, 'backlog')
    const start = text.lastIndexOf(SECT_OPEN, from)
    text = `${text.slice(0, start).replace(/\n$/, '')}${text.slice(pastCloser(text, end))}`
  }
  const { end } = sectionBounds(text, 'done')
  const after = pastCloser(text, end)
  return `${text.slice(0, after)}\n${renderBacklogSection(backlog, options)}${text.slice(after)}`
}
