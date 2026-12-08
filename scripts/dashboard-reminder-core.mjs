// Format only the prompt's current context reading, board or stand-down hint,
// and one-shot attended ceiling notice. Board procedures are in the owner runbook.

/**
 * The claims a gate already enforces, with the phrasing each used to be stated
 * in. None of them may return to the injected text — the test reads this list,
 * so a NEW gate means deleting a sentence here rather than adding one.
 *
 * THESE PATTERNS ARE KEYWORD-LEVEL, NOT PARAPHRASE-PROOF (four-eyes review,
 * 30.07.2026, which demonstrated it: "Genau 4 Sektionen in fester Ordnung"
 * dodges all three of the structure patterns). The primary defence against the
 * text growing back is therefore REMINDER_CHAR_BUDGET below, which no rewording
 * escapes; the patterns catch the literal relapse, which is the likely one.
 */
export const ENFORCED_CLAIMS = [
  { id: 'four-sections', by: 'board-structure-core (sections-wrong)', pattern: /vier sektionen/i },
  { id: 'section-order', by: 'board-structure-core (sections-wrong)', pattern: /reihenfolge/i },
  { id: 'card-shape', by: 'board-structure-core (now-card-outside, section-wrappers)', pattern: /eingeklappt/i },
  { id: 'no-open-attribute', by: 'dashboard-guard-core (auto-open)', pattern: /`open`/i },
  { id: 'queue-header-meta', by: 'dashboard-guard-core (queue-meta)', pattern: /warteschlange/i },
  { id: 'erledigt-collapsible', by: 'dashboard-guard-core (section-not-collapsible)', pattern: /erledigt/i },
]

export const BOARD_REMINDER_TEXT =
  '[dashboard-reminder] Bei geändertem Batch-Zustand zuerst das Dashboard aktualisieren. ' +
  'Siehe docs/batch-owner-runbook.md „Board and owner-only operating hooks“.'

export const REMINDER_CHAR_BUDGET = 180

/**
 * The claims the PROMPT INJECTION as a whole no longer makes, because a gate
 * refuses to let them be broken and hands the remedy at the moment it is needed
 * (point 440, applying 436's rule to the rest of the hook's output). Measured
 * before the cut: the hook printed 1771 characters per prompt, of which about
 * 925 (139 + 358 + 427, plus separators) were these three blocks.
 *
 *   · the chat-timestamp rule, stated TWICE more (a `[timestamp] PFLICHT` line
 *     of 139 characters and a 358-character `WICHTIGSTE REGEL` banner). Both
 *     restated a rule `timestamp-guard` BLOCKS the turn end on, and both handed
 *     a stamp in `dateStyle: 'short'` ("06.08.26, 21:00") — a format
 *     `TIMESTAMP_RE` rejects, so the injection was not merely redundant but
 *     contradicted the gate. The current time itself still arrives every prompt
 *     from the user-scope hook `scripts/hooks/berlin-timestamp.cjs`, in the
 *     mandated long form, and the guard's block text hands the exact line to
 *     paste. Nothing that was only in these blocks was lost.
 *   · the `[focus-guard]` block (427 characters), whose duty is refused by
 *     dashboard-guard-core case (7) FOCUS RECONCILE — a block whose own text
 *     already names `focus.mjs confirm`, `focus.mjs set`, the now-card update,
 *     the republish and `--synced`. The hook still ARMS that marker; only the
 *     prose about it is gone.
 *
 * The test reads this list, so re-stating one of them means deleting an entry
 * here — and the same test proves the two gates really do fire.
 */
export const PROMPT_ENFORCED_CLAIMS = [
  { id: 'timestamp-rule', by: 'timestamp-guard (blocks turn-end, hands the exact line)', pattern: /zeitstempel/i },
  { id: 'timestamp-banner', by: 'timestamp-guard (same block)', pattern: /wichtigste regel/i },
  { id: 'focus-reconcile', by: 'dashboard-guard-core (7) FOCUS RECONCILE', pattern: /focus\.mjs|fokus-abgleich/i },
]

/** The ceiling for either standing branch, including its context-level line. */
export const CONTEXT_LEVEL_CHAR_BUDGET = 80
export const PROMPT_CHAR_BUDGET = REMINDER_CHAR_BUDGET + 1 + CONTEXT_LEVEL_CHAR_BUDGET

/** A one-shot warning has its own budget; it is not part of the text re-sent on
 * every prompt. Raising this still needs a reason, just as the standing text. */
export const ATTENDED_CEILING_NOTICE_CHAR_BUDGET = 430

/** The non-owner message is output through the same formatter as the owner's
 * reminder so the context level cannot disappear in stand-down sessions. */
export const STAND_DOWN_TEXT =
  '[batch-singleton] STAND DOWN: Andere Session hält den Batch. Keine Batch-Arbeit, kein Merge nach main, ' +
  'kein TASKS.md-/Dashboard-Edit. Nutzernachricht normal beantworten.'

/** German thousands grouping, done here rather than through `toLocaleString`
 * so the string does not depend on the ICU data a given Node build carries. */
export function groupThousands(value) {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** The literal suffix for the reply header. A missing measurement is unknown,
 * never zero: zero would claim a real reading that the transcript did not make.
 * The reading is grouped (user 20.08.2026: "143495" does not read as a number). */
export function contextLevelSuffix(tokens) {
  const readable = typeof tokens === 'number' && Number.isFinite(tokens) && tokens > 0
  return ` · Kontext: ${readable ? groupThousands(tokens) : '--'} Tokens`
}

/** The compact per-prompt handoff. The user-scope timestamp hook supplies the
 * bold German stamp; this project hook supplies what belongs directly after it. */
function contextLevelInstruction(tokens) {
  return `[context-level] Kopfzeilen-Suffix:${contextLevelSuffix(tokens)}\n`
}

/** Everything the UserPromptSubmit hook writes, selected without I/O so Vitest
 * can pin the owner and stand-down branches to the same context measurement. */
export function hookInjectionText({
  standDown = false,
  contextTokens = null,
  ceilingNotice = '',
} = {}) {
  const hint = standDown ? STAND_DOWN_TEXT : BOARD_REMINDER_TEXT
  return `${contextLevelInstruction(contextTokens)}${hint}\n${ceilingNotice ?? ''}`
}

/** Asking form while the fence observes; the armed PreToolUse refusal carries
 * the same sole attended remedy. The current answer remains explicitly open. */
export function attendedCeilingNoticeText({ tokens, ceiling, mode } = {}) {
  const observing = String(mode).toLowerCase() !== 'armed'
  return (
    `[context-ceiling] Dieses BEAUFSICHTIGTE Hauptfenster liegt bei ${groupThousands(tokens)} Tokens und damit ` +
    `über der Decke von ${groupThousands(ceiling)}. Der Zaun ist ${observing ? 'OBSERVE und verweigert noch nichts' : 'ARMED'}. ` +
    'Teile dem Benutzer jetzt mit, dass vor weiteren wachsenden Aufrufen `/clear` nötig ist. Beantworte die ' +
    'aktuelle Nachricht trotzdem; Antworten werden nie verweigert. Diese Meldung erscheint in dieser Sitzung einmal.\n'
  )
}
