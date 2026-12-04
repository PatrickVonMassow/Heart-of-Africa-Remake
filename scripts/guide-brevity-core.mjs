// Pure decision core of the guide-brevity guard.
//
// docs/analysis_de/vibe-coding-anleitung.md is a SHORT beginner's guide: per
// pitfall one or two sentences of risk, then the prompt that solves it. It is
// not a project logbook — the detailed experience belongs in
// retrospektive-zusammenarbeit.md. Left to prose alone the guide drifts back
// into a chronicle, because every new lesson feels worth its own paragraph.
//
// So the brevity is MEASURED, not intended: a total budget, a per-pitfall
// budget, a demand that every pitfall carries a `→ *Prompt:*` or `→ *Mechanismus:*`
// marker within its risk-line bound, a semantic
// contract for the falsification meta-rule, and a detector for the
// project-specific markers that signal a war story leaking in (dates, point
// numbers, repo paths, the project's own tech and nouns).
//
// Side-effect free. The wrapper (guide-brevity-guard.mjs) reads the file and is
// fail-open; guide-brevity-core.test.mjs pins this logic AND audits the real
// document on every unit-test run, so the regression itself is the enforcement.

// The budget caps NARRATIVE growth — a pitfall swelling into a case study — not
// the NUMBER of transferable tips: the guide's whole value is how many usable
// prompts it carries. So it is raised only by the measured size of genuinely new
// tips, each still bound by the per-entry budgets below, and never to make room
// for a longer telling of something already there. Raised on 26.07.2026 by the
// two tips on scoping the most expensive check and on splitting the task list
// from its archive (+18 lines, +163 words), and again on 26.07.2026 by the tip on
// budgeting the documents that are read at every start (+10 lines, +92 words),
// and again on 26.07.2026 by the tip on the QUOTA being the real limit — deliver
// each helper's brief instead of letting it search, and start a fresh context per
// task (+10 lines, +101 words). Raised again on 27.07.2026 by three tips: isolation is a
// property of the environment rather than of an instruction (in the concurrency meta-rule,
// whose prompt gains the clause), the pitfall of asserting an intended state in the
// present tense (+13 lines, +146 words for those two together), and the four-eyes
// counter-check on a MECHANISM needing its own enforcement — what the record has to name,
// and that the author's own "looks fine" is not one (+5 lines, +46 words).
// Raised again on 30.07.2026 by ONE genuinely new tip — what reaches the reader is not what
// was meant: a fallback substituted in silence, and an internal shorthand spoken to him — plus
// one clause on the existing "read at every start" tip, that the dearest text is the one
// carried in EVERY request, especially where it repeats what a gate already refuses
// (+9 lines, +105 words, measured as the audit counts them — the raise is +8, because the
// document stood one line under the old ceiling and that slack was absorbed). Two further
// lessons of that morning were deliberately NOT added here: they are the long-form half and
// live in the retrospective.
// Raised again on 06.08.2026 by ONE genuinely new tip — an alarm keyed on an EVENT is blind
// exactly when the event's own source fails, so what is watched is the STATE (does the served
// thing still match the source?), plus the same lesson's second half, that a sync writing from
// a source may only ADD and never overwrite what is richer downstream. The tip costs +7 lines
// and +67 words gross; ONE neighbouring entry (the versioned-move one, risk half and prompt)
// was tightened by −1 line / −20 words to pay part of it, leaving +6 lines and +47 words net.
// The LINE ceiling is nevertheless LOWERED to the measured fit: the document had drifted 7
// lines under the old 409 and rides that slack, so 408 is the exact count and 417 would have
// been room for a whole future entry — the four-eyes review caught precisely that.
// LOWERED again on 21.08.2026 by two new lessons, both stated as the DEFECT they name: a rescue
// step only the departing side can take is no safety net, so the guide now puts it at the
// SUCCESSOR's start; and a shared function still answers twice where each call site assembles its
// own inputs. Both were FOLDED into the two existing entries whose remedy they sharpen rather than
// added as entries of their own, and three neighbouring entries were tightened to pay for the
// words. The guide came out SMALLER than before, so the ceilings follow it down to 429 / 3828.
// Raised on 22.08.2026 by ONE genuinely new lesson, and by the smallest amount it
// could be had for: a guard whose REACH is inherited from the formatting rather
// than set on purpose — it fires on neighbours it has no business with, and the
// cost is not the false alarm but the change that silently does not happen
// (measured on this project: a counted cut left an entry standing because
// touching a neighbouring rule would have staled twelve stamped files). It was
// NOT added as an entry of its own. The existing "Regeln und Wächter verrotten"
// entry already names the opposite direction — a guard narrower than its sentence
// — so the new direction was FOLDED into it, risk half and prompt, which is the
// shortening step this rule demands before any raise. What remains is +1 line /
// +21 words against the measured 429 / 3828, and the ceilings move by exactly
// that, with zero slack. No existing claim was dropped to fit it. Not escalated
// to the user, under his general withdrawal of ask-before-raising of 10.08.2026;
// this written justification is the last step.
// Raised on 24.08.2026 by ONE genuinely new tip, measured at +8 lines / +89 words net:
// two of your own runs on one project, where the second never learns it took over. It is a
// beginner-reachable trap the moment anything restarts the tool automatically — a schedule, a
// watchdog, a keep-going automation — and the guide had no entry for it: the concurrency
// meta-rule speaks about parallel HELPERS a session hands out, not about two sessions of the
// tool itself. Measured on this project the same day: two CI handovers for different refs
// started two sessions, both worked the same work-order point for five minutes, and the losing
// one found out only because a guard preview happened to say so (retrospective §3.173, point 897).
// SHORTEN-BEFORE-RAISE was applied to the tip itself, not to its neighbours: as first written it
// cost +11 lines / +129 words and broke the per-entry risk budget at 6 lines; cutting the risk
// half to the required 4 lines paid back 3 lines and 40 words. No neighbouring entry was
// tightened, because none of them carries this direction to fold into — the nearest, the
// concurrency meta-rule, states the opposite case and keeps its own claim intact. No existing
// claim was dropped. The long-form telling stays in the retrospective, where it belongs.
// Not escalated to the user, under his general withdrawal of ask-before-raising of 10.08.2026;
// this written justification is the last step.
// Raised on 24.08.2026 by ONE genuinely new tip, measured at +6 lines / +56 words net:
// a REFUSAL whose own stated remedy leaves you worse off than the block did. Measured on this
// project the same day: a Stop guard read a fact about the whole repository out of whichever
// checkout its process happened to stand in, refused a session that had done nothing wrong, and
// told it to register the dashboard — which, followed literally in that checkout, would have
// written a second registration where the dashboard does not even exist (point 898, third
// sibling). SHORTEN-BEFORE-RAISE was applied twice. First the tip's other half — "reads a
// project-wide fact in the wrong place" — was FOLDED into the existing "Der Test hing an seiner
// Umgebung" entry, which already carries that direction for tests; it now names guards too and
// its prompt carries both, at no extra entry. Then the remaining tip was cut from four risk lines
// to two, because the failure needs no telling: who follows the remedy is worse off. As first
// drafted the whole addition cost +8 lines / +89 words; folding and cutting paid back 2 lines and
// 33 words, and the ceilings move by exactly what is left, with zero slack. No existing claim was
// dropped. The long-form telling stays in the retrospective and in the work order, where it
// belongs. Not escalated to the user, under his general withdrawal of ask-before-raising of
// 10.08.2026; this written justification is the last step.
//
// RAISED AGAIN 25.08.2026, +4 lines / +62 words, for the half the guide was missing about gates.
// Measured that day: a gate reads its evidence from a trail only ONE of several legitimate working
// paths leaves behind, so the other path can never clear it however thoroughly it worked — and
// because such a gate bites after the work is done, it then blocks everything that follows (point
// 903, retrospective §3.153, second fall). SHORTEN-BEFORE-RAISE was applied: the lesson was first
// drafted as its own entry at +10 lines / +122 words and was instead FOLDED into the existing
// "Die KI repariert den Wächter, den sie gerade gebaut hat" entry, which already carries the
// direction for a gate that blocks you; it now names both halves and its prompt carries both, at
// no extra entry. That paid back 6 lines and 60 words, and the ceilings move by exactly what is
// left, with zero slack. No existing claim was dropped, and the long form stays in the
// retrospective and the work order.
// 25.08.2026: the mirror of the arrival lesson went in — a tool that reports a FAILED push
// and calls its work "only local" while the content is already on the remote, measured on the
// daemon control-plane branch (retrospective §3.174, point 906). SHORTEN-BEFORE-RAISE was
// applied: drafted as its own entry at +8 lines / +84 words, it was instead FOLDED INTO the
// existing "Erfolgreich heisst nicht angekommen" entry, whose two halves are one lesson about
// judging the target state rather than the attempt; the merged entry names both directions and
// its prompt carries both. That paid back 5 lines and 53 words, and the ceilings move by exactly
// what is left, with zero slack. No existing claim was dropped.
// RAISED AGAIN 25.08.2026, +6 lines / +82 words, for the two gate lessons of that morning
// (retrospective §3.175 and §3.176, points 909 and 910). First: a gate can be correctly built and
// judge correctly and still be documentation, because NO path the project actually walks runs it —
// `test-types` sat red on main for a week while CI and the landing gate both reported green, since
// neither executes it. Second: the diagnosis of such a fault can share the fault's own assumption —
// a guard resolving its board path against the working directory it inherits confirms the wrong
// answer when you run it by hand from the same place, which cost three turns before the condition
// was compared from two roots side by side. SHORTEN-BEFORE-RAISE was applied to both: drafted as
// two new entries at +20 lines / +231 words, they were instead FOLDED into "Gebaut — und nie in
// Betrieb genommen" (which already carries built-but-not-in-operation) and into "Test und Waechter
// hingen an ihrer Umgebung" (which already carries the accidental working directory). That paid
// back 14 lines and 149 words at no extra entry, and the ceilings move by exactly what is left,
// with zero slack. No existing claim was dropped, and the long form stays in the retrospective.
export const LIMITS = {
  // RATCHETED DOWN 25.08.2026 (point 749's boundary): the new lesson §3.179 — a gate whose remedy
  // lies outside the blocked session's reach — was FOLDED into "Die KI repariert den Wächter, den
  // sie gerade gebaut hat", which already carries the self-unblocking gate, and the fold paid for
  // itself: the entry came back under its own 4-line risk budget and the file is one line and
  // eleven words SHORTER than before. The ceilings follow the measurement down, as the rule says.
  // RAISED 26.08.2026 by exactly the measured size of one genuinely new tip (§3.184): a fixture
  // rebuilt from memory instead of derived from the real file passed twice while the live board
  // took a different branch each time. It was FOLDED into "Grüner Test, falsches Bild", which
  // already carries the green-over-a-proxy defect, rather than opening a sixth neighbour — two
  // lines and thirty-four words for a defect class that costs a full review round each time.
  // THE BASELINE IS 6ee80b8a, not the previous commit — the tip arrived as a standalone block in
  // 7a699b0a and was folded down in 52bf0d68, so those two commits are ONE change and only their
  // sum is the +2/+34 this raise records. Sol's four-eyes review of 52bf0d68 alone read a net
  // SHRINK and called the raise inconsistent, correctly for the range it was given; the range was
  // the reviewer's brief, not the code. Split a change like this again and give the reviewer the
  // whole span, because a ratchet can only be judged against the state before the change began.
  // RAISED 26.08.2026 by the measured NET of one genuinely new tip (§3.188): a decision the tool
  // takes for itself is written to the board and NOTHING ever retires it, so a notice whose risk a
  // later measurement refuted keeps standing until the user takes it down. Its sibling class of the
  // same session (§3.187, the escape hatch a second mechanism removes in the same operation) needed
  // NO entry of its own — it was FOLDED into "Die Ausnahme existiert nur in der Verweigerung",
  // which already carries the promised-but-unbuilt special path, and the fold added the missing
  // half (a test that WALKS the way out) inside the existing four lines. Two neighbouring entries
  // were tightened to pay the rest back. NO CLAIM WAS DROPPED, and the fold proved it the hard
  // way: a first attempt shortened the folded entry past its pinned check question, and the suite
  // that pins every entry's claim caught it — the question is back and cost the line it saves.
  // Net: six lines and fifty-four words, which is the new tip plus the fold's added half.
  // RAISED 27.08.2026 by the measured net of two genuinely new claims (§3.195 and §3.196), both
  // FOLDED rather than given entries of their own: what a rescue TIMER must measure — the outcome,
  // a commit or a finished step, never the busyness of the thing it is there to catch, because a
  // session wedged in a loop keeps making tool calls and holds the clock open forever — and that
  // every guard must name the ONE movement that satisfies it, checked against every other guard.
  // Both went into "Der autonome Lauf bleibt stehen", which already carries rescue mechanisms that
  // wedge each other and the second independent timer. Drafted as two standalone entries at
  // +12 lines / +121 words, the fold brought that down to +2 / +26. The third claim of that night —
  // test the escape a guard NAMES, it can report success and still do nothing — needed no words at
  // all: "Die Ausnahme existiert nur in der Verweigerung" already demands a test that WALKS the
  // promised way out.
  // 27.08.2026: the output-is-the-product clause joined the first pitfall while three over-long
  // meta rules gave up their narration, so the ceiling follows the measurement DOWN by two.
  // RAISED 27.08.2026 by exactly the measured size of ONE genuinely new tip: a cause the ticket
  // already NAMES as a suspicion is the most dangerous raw material, because the executor searches
  // for its confirmation from then on — so it is a candidate to be refuted first, and whoever hands
  // the task out measures BLIND ALONGSIDE instead of waiting for the executor's measurement. Measured
  // that morning: a work order's suspected cause was falsified in a disposable clone, and the real
  // one sat an environment layer below the project code. It was FOLDED into the root-cause meta rule,
  // which already demands the mechanical cause, rather than opening a new pitfall — four lines and
  // fifty words as the audit counts them. The lesson's second half — an inherited environment
  // variable no call-site search can find — was deliberately NOT added: it is the long-form half and
  // lives in the retrospective.
  // RAISED 27.08.2026 by the measured net of TWO missing lessons, both FOLDED into existing text:
  // omitted review material must be named to the judging model, with a suspicion's promotion
  // criterion beside the root-cause rule; and neighbouring correct rules may forbid through their
  // gap, so permission shares a sentence with its limit and the periodic review asks what no rule
  // covers. The existing time-window rule and its last-n symptom remain intact beside the new
  // review-material lesson. No standalone pitfall or project telling was added. Net: +6 lines /
  // +70 words, exact fit.
  // RAISED 28.08.2026 by the measured size of ONE genuinely new lesson: a monitor that reads a
  // value its own checking refreshes, so a dead process looks alive and looks fresher the more
  // often you ask. It is neither the environment-dependent test (green for the wrong checkout),
  // nor the permissive loader (green over a program that will not start), nor the shared-generator
  // yardstick (both sides inherit one defect): here the OBSERVER writes the measurement it then
  // reads. The decision a reader copies is to re-measure a QUIESCED subject with and without a
  // look in between — two moving reads alone prove nothing, since a live subject moves them too,
  // a correction the cross-vendor review of this very commit required. Written first at ten lines
  // with a five-line risk over the four-line
  // budget, then cut to five with a two-line risk before the raise, as the shortening step this
  // rule demands; the neighbouring entries were read for redundancy and none could be cut without
  // dropping a claim. What remains is +6 lines / +64 words against the measured 483 / 4341, and
  // the ceilings move by exactly that to 489 / 4405, with zero slack. Three of those words are the
  // cross-vendor correction itself: naming the quiesced subject and the with/without-look control
  // costs more than the unsound one-liner it replaces, and the entry was tightened a SECOND time
  // (the risk clause and the prompt both) before those three were taken. Not escalated to the
  // user, under his general withdrawal of ask-before-raising of 10.08.2026.
  //
  // 28.08.2026, one genuinely new lesson: a justification that refutes itself inside its own
  // document. A safety argument and its own counter-example stood three sections apart in one
  // file, and four cross-vendor rounds saw one half each, because the material is cut into passes
  // by SIZE — so the contradiction was invisible to every single pass. The transferable prompt is
  // to check a new justification against what the same document already claims, and to read a
  // contradiction in the prose as a finding about the CODE. Written first at five lines with a
  // three-clause risk half, then cut to five with a two-clause one and the prompt folded into a
  // single sentence, as the shortening step this rule demands. The neighbouring entries were read
  // for redundancy: the closest is the "priority in prose does not act" entry, which is about a
  // rule nothing enforces, not about two claims contradicting each other, and neither could be
  // cut without dropping a claim. Net +6 lines / +57 words against the measured 489 / 4405, and
  // the ceilings move by exactly that to 495 / 4462, with zero slack. Not escalated to the user,
  // under the same general withdrawal of 10.08.2026.
  // 31.08.2026: the debt-that-grows-while-paid lesson — a veto booked against the FILE blocks
  // every contribution that touched it, and answering one means touching it again — measured
  // 4 → 30 → 40 blocked contributions in a single session and has no entry here. Written first
  // at nine lines with a three-clause risk half and a four-sentence prompt, then cut to six with
  // a two-clause risk half and the caveat folded into the prompt's last clause, as the shortening
  // step this rule demands. The neighbouring entries were read for redundancy: the closest is
  // "Runde um Runde, ohne näher zu kommen", which is about a review that never converges on ONE
  // artefact, not about a verdict spreading to artefacts it never read; neither could be cut
  // without dropping a claim. Net +7 lines / +85 words against the measured 495 / 4462, and the
  // ceilings move by exactly that to 502 / 4547, with zero slack. THE SPAN OF THAT RAISE IS
  // 89107a54~1..4d88250, not 4d88250 alone: the tip arrived in 89107a54 and was shortened in
  // 4d88250, so only their sum is the +7/+85 — the same split-range mistake this block already
  // records for 26.08.2026, made a second time.
  // MINUS ONE, 31.08.2026: the line count above included a phantom line for the file's closing
  // newline. Correcting `measureGuide` takes that line off every measurement at once, so this
  // ceiling follows it down and the effective limit is unchanged. `maxWords` never counted the
  // phantom and does not move for that.
  // RATCHETED DOWN AGAIN, same day, by the four-eyes re-read of the raise above: the new lesson
  // was an UNFOLDED DUPLICATE of "Die Pflicht wächst schneller, als du sie erfüllen kannst",
  // which already carried the obligation that outgrows its discharge. Folded into it, keeping
  // every distinct claim — the veto scoped to the FILE, read separated from merely touched, the
  // repair chain acknowledged at its end state, a new finding as its own ticket, and a refusal
  // that names its reason rather than its backlog — inside that entry's own line budget. The same
  // read caught the neighbouring priority-in-prose entry having been REPLACED rather than
  // shortened a commit earlier: the divergence check and "Priorisiere das Ziel" were gone, and
  // no test missed them. Both are back, paid for inside the same entries, and pinned in
// guide-brevity-core.test.mjs.
  // Measured 500 / 4545, and the ceilings are that, with zero slack.
  // RAISED 31.08.2026 by the measured net of ONE genuinely new claim, FOLDED rather than given an
  // entry of its own: a review verdict judges the MATERIAL it was handed, so a split range, an
  // omitted file or a misnamed receipt buys a verdict on your own cut — and the remedy is to
  // correct the material and ask again, never to overrule the reviewer. It went into "Die Messung
  // — und die Gegenprüfung — sah weniger, als sie behauptet", which already owns the cut-material
  // class; the neighbours were read for redundancy first, and the closest, "Die Begründung, die
  // sich im eigenen Dokument widerlegt", is about a contradiction the cut HIDES, not about the
  // verdict the cut PRODUCES. THE FIRST DRAFT OVERPAID and said so wrongly: it claimed every
  // candidate word carried a claim, having only tried to shorten the entry's EXISTING text and
  // never the new sentence itself. It went through three readings, and each took something the
  // one before had left: the second cut it to one line, the third found that line had stopped
  // SAYING the scope claim and only presupposed it ("Falscher Zuschnitt?" assumes what the entry
  // is there to teach), so the claim is spelled out again at two lines.
  // WHAT THE BUDGET CHECK IS BLIND TO, stated narrowly: `measured > limits` compares the document
  // against a ceiling that moved with it, so it stays green over any number of unneeded words. It
  // is THIS SHAPE that cannot see the overpayment — a ratchet that authorised every increase
  // separately, against the state before the change began, would. Nothing here is that ratchet
  // yet, and until it is, the only reader who can catch it is one who asks whether the words were
  // needed at all.
  // TWO SPANS, TWO NUMBERS, because one of them was quoted for the other: against the state this
  // entry's own fold left behind (500 / 4545) the addition is +2 lines / +21 words, which is what
  // these ceilings move by. Against 495 / 4462 — the state before the whole chain began at
  // 89107a54 — the inclusive delta is +7 / +104, and that is the number a reader auditing the
  // chain as ONE change should check.
  // RAISED 01.09.2026 by the measured size of THREE folds, and the split is written down here
  // because the first version of this note attributed all of it to the first one (cross-vendor
  // reading, 01.09.2026: the refusal entry is +1 line / +22 words while unrelated
  // entries supply the other +2 / +30 — a raise whose reason names the wrong text cannot be
  // audited). The three, measured entry by entry across this commit alone (ea1ab19..dd22289):
  //   +1 line / +22 words — the repeated-refusal lesson (retrospective §3.223): a red gate does
  //     not END the turn, it RESTARTS it, so the session answered the same refusal ten times with
  //     a fresh closing line instead of repairing one of them. SHORTEN-BEFORE-RAISE was applied:
  //     rather than an entry of its own it was FOLDED into "Die KI repariert den Wächter, der sie
  //     gerade sperrt", which already carries how a blocked session reacts to a gate. What the
  //     fold saved is not stated as a number here: the draft it replaced was never committed, so
  //     no reader can check such a figure, and the measured +1 / +22 above is what the ceilings
  //     were actually asked for.
  //   +1 line / +5 words — that a reviewer must be told about SHORTENED material itself, not only
  //     the caller, folded into "Die Messung — und die Gegenprüfung".
  //   +1 line / +24 words — that a veto of the FILE grows the backlog while it is paid off, and
  //     that a refusal printing its whole inventory eats the room for its reason, folded into
  //     "Die Pflicht wächst schneller, als du sie erfüllen kannst".
  // The remaining +1 word is a rewording of "Der Fühler misst sich selbst" that carries no new
  // claim; it is named rather than hidden inside a fold that did not earn it. So the ceilings move
  // by +3 lines / +52 words with zero slack. No existing claim was dropped, and the long form of
  // each fold stays in the retrospective.
  // 01.09.2026: ONE genuinely new tip, "Die Sonde kann ihr Nein nicht erreichen" — a probe whose
  // call site never hands it the evidence its negative verdict needs, so its green is a tautology,
  // plus the half of it that says a shared function's fix must reach ALL its call sites. It is not
  // the neighbouring self-measuring monitor: that one is an observer effect, this one is a branch
  // that is unreachable by construction. Measured today as a 24-minute launcher standstill over a
  // writer that had been dead for 21 minutes. The entry measures +10 lines / +119 words in its
  // final form, so the ceilings move 505 -> 515 and 4618 -> 4737 with zero slack.
  // 01.09.2026 (fourth): ONE genuinely new tip beside the four-eyes-on-mechanisms
  // prompt — that gate must ship its own off switch, because every correction to
  // a mechanism is itself a mechanism change, so the debt outgrows what a session
  // can pay and the gate stops the work it protects. Measured on this project the
  // same day: the whole batch stood behind it. It is not the outer-budget lesson
  // above (a budget bounds how much rule-making happens; this is an escape from a
  // rule already built). The entry measures +7 lines / +61 words, so the ceilings
  // move 515 -> 522 and 4735 -> 4796 with zero slack.
  // 03.09.2026: ONE genuinely new tip — two checks whose demands cannot BOTH be met, where
  // obeying the one is what breaks the other and the session is thrown away for complying.
  // It is neither neighbour: the guard that stands down still measures nothing wrong, and the
  // debt that outgrows its repayment is one duty against itself. Here two separate duties are
  // each satisfiable alone and jointly impossible, so no correct turn exists and the log reads
  // as a violation. Measured today: a wait declaration was refused over free agent slots, the
  // author commissioned to fill them killed the 81-minute run that declaration covered. The
  // entry measures +10 lines / +122 words, so the ceilings move 531 -> 541 and 4903 -> 5025
  // with zero slack.
  // 05.09.2026: ONE genuinely new tip, folded into "Die KI repariert den Wächter, der sie gerade
  // sperrt" — a refusal that comes back WORD FOR WORD after the session complied is not the guard
  // erring but the session's picture of the state; re-measure instead of answering it again. It is
  // not the repeated-refusal lesson already folded there (answering ten refusals with a fresh closing
  // line): that one is about repairing rather than re-closing, this one is about what an identical
  // second refusal MEANS. Measured on 05.09.2026 across a session that answered the same refusal
  // twice. The entry measures +6 lines / +53 words, so the ceilings move 541 -> 547 and
  // 5015 -> 5068 with zero slack.
  // 05.09.2026 (second): TWO genuinely new pitfalls the guide's list did not hold. First, the
  // instruction whose prescribed sequence destroys its own precondition (a handover marker that
  // the prescribed publish counts as work and erases) — the neighbouring "two checks that
  // contradict each other" is about two duties, this is one duty against itself. Second, the
  // fallback that saves the FUNCTION and silently suspends the AGREEMENT about which provider
  // works — the neighbouring "silently substituted" entry is about a broken input answering like
  // a missing one, this is about a fallback that works perfectly and voids a policy. Both entries
  // were written to the tightest form that still carries them, and three neighbouring lines were
  // compressed to pay part of the bill, so together they measure +15 lines / +155 words: the
  // ceilings move 547 -> 562 and 5068 -> 5223 with zero slack.
  // 07.09.2026: ONE genuinely new pitfall — a check that lays several criteria on the SAME
  // measurement and gives only one of them a tolerance, so it reds on the very motion its own
  // reasoning excuses (measured on the Ctrl-label fusion bar: four fused frames of ninety
  // allowed by the count, one reddened by the depth, on the same frames). The neighbouring
  // "two checks that contradict each other" is about two duties; this is one check whose two
  // halves were calibrated apart. Written in the tightest form that still carries it: it
  // measures +8 lines / +88 words, so the ceilings move 562 -> 570 and 5223 -> 5311 with zero
  // slack.
  // 07.09.2026: ONE genuinely new pitfall — every finding becomes work, and the work finds new
  // findings. The rule of queueing everything noticed is right in the first month and the CAUSE
  // in the third: the checking machinery finds its own faults, the inflow has no limit, and the
  // project ends up working on itself. Measured on this project on 01.09.2026: about half of 358
  // open points and nearly every recent commit belonged to the checking and steering
  // infrastructure, not to the product (retrospective §3.227). The guide already carried the
  // outside budget and the emergency brake for a single gate; what it had no entry for is the
  // INTAKE THRESHOLD that stops the inflow — a finding becomes a work item only on user impact,
  // risk, a real blockade or a simplification, everything else going to a collected,
  // NON-BLOCKING list. Written in the tightest form that still carries it, and no neighbouring
  // entry could be shortened without dropping a claim its own test pins: it measures +6 lines /
  // +63 words, so the ceilings move 570 -> 576 and 5309 -> 5372 with zero slack. Not escalated
  // to the user, under his general withdrawal of ask-before-raising of 10.08.2026; this written
  // justification is the last step.
  // RAISED 07.09.2026 by the measured net of ONE genuinely new claim (retrospective §3.241): a
  // dev assertion carried an EXCEPTION for exactly the flag that the mechanism it guards sets, so
  // the check that should report the resulting loss was disarmed by the loss's own cause. FOLDED
  // into "Die Sonde kann ihr Nein nicht erreichen", which already carries the unreachable NO but
  // read it only off the caller's inputs — the check's own exception clause was the half it
  // lacked. No neighbouring entry could pay it back without dropping a pinned claim: +2 lines /
  // +24 words, so the ceilings move 576 -> 578 and 5372 -> 5396 with zero slack.
  // 07.09.2026 (second): the escape-hatch lesson — a lock whose sanctioned way out demanded the
  // very capability the lock withdrew — is a variant of "Die Anweisung hebt ihre eigene
  // Voraussetzung auf" and was FOLDED into it, while two neighbouring entries were compressed to
  // pay for the folding. The measured guide therefore came DOWN: 578 -> 576 lines and
  // 5396 -> 5381 words, no unearned headroom either way.
  // 07.09.2026 (third): the run that DIES with the session that ordered it — a twenty-minute
  // measurement is a child of the window that started it, and its death reads exactly like a
  // failure (exit code set, failing list EMPTY, log cut mid-sentence). Measured twice that
  // evening, it cost point 1070 its verification. No existing entry carries it: the neighbouring
  // ones are about enforcement contradicting itself, not about a lifetime mismatch, so folding
  // would have dropped either the detach rule or the abort-is-not-a-red rule. Its own entry
  // costs +9 lines. Beside it, the exemption-chain half of the same evening (a guard exempt from
  // a lock while its remedies stay under it) WAS folded into "Die Anweisung hebt ihre eigene
  // Voraussetzung auf" and the entry was compressed to stay inside its 11-line ceiling: +2 lines.
  // Ceilings move 576 -> 587 with zero slack.
  // 08.09.2026: the run torn up by its OWN session — waiting is expensive, so the tool fills the
  // wait and switches branch, adds a worktree or commits while a check is running; the run then
  // reports red although every test was green, and the hunt starts in code that never broke. The
  // entry was written and the ceiling was NOT moved with it, which left the audit red on `main`
  // for the whole morning; this is that missing half, not a fresh raise. No existing entry
  // carries the direction: the neighbouring ones are about a run dying with its session and about
  // two sessions of the tool on one project, both lifetime and ownership rather than a session
  // disturbing its own measurement, so folding would have dropped one of their claims. Its own
  // entry costs +7 lines / +83 words. Ceilings move 587 -> 594 with zero slack.
  // 08.09.2026 (second): the rule that names WHO should do the work while nothing counts whether
  // it was ever handed over. Measured the same day on this project: a routing rule assigned 271
  // of 376 open points to a second author, every report of it read green, and the session logs of
  // that author held three authoring runs against forty-one reviews — no call stood between the
  // assignment and the work, and re-labelling more points would only have improved the report.
  // No existing entry carries it: the neighbouring ones are about a decision record that never
  // expires and about a session disturbing its own check, neither about a rule whose audit passes
  // because it only ever audits itself. Its own entry costs +7 lines / +87 words. Ceilings move
  // 594 -> 601 with zero slack.
  // 08.09.2026: the aged-expectation pitfall adds one line net after the three compressions
  // above: 601 -> 602.
  // 08.09.2026 (second): the rule filed under the wrong heading. The same mistake was written
  // down three times that day — a retrospective paragraph, a pitfall in this guide and a
  // measured memory rule — and none of the three fired, because each sat under its TOPIC while
  // the contradicting demand arrived in the wording of another guard. No existing entry carries
  // it: the neighbours are about two checks that contradict each other and about an instruction
  // that voids its own precondition, neither about WHERE a rule has to stand to be read at all.
  // Its own entry costs +9 lines / +106 words. Ceilings move 602 -> 611 with zero slack.
  // 08.09.2026 (fifth): the guard that demands the very thing being produced. Measured that
  // evening: `render-verify-guard` refused every turn end until a covering picture run existed,
  // while that run had been going a quarter hour and needed two more hours — the refusal and its
  // own remedy running against each other, with no way out but to wait inside a turn that may not
  // end. Its second half is the cause that hid it: the guard resolves against the root it happens
  // to run from, so from a worktree it saw the branch's unverified edits while every hand-run
  // diagnostic, called from the main tree, read green. No existing entry carries it: the
  // neighbours are about an aged duration killing a healthy run and about a rule filed under the
  // wrong heading, neither about a check that forbids its own fulfilment. Its own entry costs
  // +8 lines (7 plus its separator) / +81 words. The liveness entry beside it was SHARPENED
  // rather than added to — a finished run leaves the same fresh files as a working one, so
  // corroborating one trace with another proves nothing — at +1 line / +31 words.
  // Ceilings move 611 -> 620 with zero slack.
  // 09.09.2026: the rule-without-a-price lesson (retrospective §3.253, point 1083). A point spent
  // about 16.3 machine hours on five full two-hour proofs, all red, while "the full proof runs
  // exactly once" stood verbatim in its own brief and the last red run PRINTED the two-minute
  // section that reproduces each failure — the planning figures were six weeks old and two to
  // three times short, so no outlier read as one. SHORTEN-BEFORE-RAISE was applied: drafted as
  // its own entry it cost +12 lines / +140 words, and it was instead FOLDED INTO "Die teuerste
  // Pruefung grossflaechig verlangt", whose claim it completes — that entry demanded the
  // expensive check be scoped, this half says a scope without a measured price is not obeyed.
  // The fold, cut twice more to hold the four-line risk contract, pays back 8 lines and 88
  // words. Ceilings move 620 -> 624 with zero slack, and no existing claim was dropped.
  // 10.09.2026: the two lessons of the night the narrow rung lied — a section run green while the
  // full suite failed the same two checks (a merge had aged it; the section measures a window the
  // suite never gives it), and two halves folded into one point to save an expensive run, where
  // the finished half then waited three days on the red one. SHORTEN-BEFORE-RAISE was applied to
  // the new material itself: drafted it cost +19 lines / +212 words, and cutting the risk halves
  // to the four-line contract and dropping a cross-reference clause from the ladder prompt pays
  // back 8 lines and 84 words. Ceilings move 623 -> 634 with zero slack, and no existing claim
  // was dropped.
  // RAISED 10.09.2026 by the measured net of two genuinely new claims, both FOLDED rather than
  // given entries of their own. First (§3.257): a tool that treats an unknown argument as ordinary
  // input turns the question about its operation into the execution of its effect — asking three
  // separate commands for help launched a two-hour regression, twice on the same afternoon by a
  // session that had just read the finding. It went into "Verschlucken sieht aus wie Erfolg",
  // which already carries the tool that misreads its own input; its title gained the second half
  // and lost the never-started clause, which the prompt still states. Second: a verify run refuses
  // a repository that moves under it, and the one most likely to move it is the session that
  // ordered the run, obeying "commit every finished step" in another window — that half went into
  // "Der Prüflauf verändert sein eigenes Projekt", which already demands the mechanism that caught
  // it. Net after the fold: five lines and fifty-two words. Ceilings move 634 -> 639.
  // LOWERED 10.09.2026: the same evening's straightening cut of the two pitfall entries
  // "Gruener Test, falsches Bild" and "Dem Test geht der Gegenstand unter den Fuessen weg"
  // pays back two lines and two words. The ceiling follows the measurement DOWN, because a
  // kept 639 would be exactly the unearned headroom the rule above forbids: 639 -> 637.
  // LOWERED 11.09.2026: the vanished-subject pitfall took the morning's lesson — a proof
  // PICTURE aimed at a coordinate its subject had walked away from — inside its existing entry
  // and was tightened while doing it, so the guide pays a line back: 637 -> 636.
  // RAISED 11.09.2026 (second): a killed covering run showed that the aged-expectation prompt
  // named the WRONG liveness test — it said a run is alive while "sein Protokoll waechst", and
  // the run that was killed wrote nothing to its log for nineteen minutes because it writes per
  // completed SECTION, while writing 35 frames to disk the whole time. The correction went into
  // that existing entry rather than a new one (two neighbouring entries already carry the class:
  // "Zahlen geschaetzt statt gemessen" and this one), and it names the artefacts as the test
  // instead: two lines: 636 -> 638.
  // RAISED 12.09.2026: the refused-commission pitfall — a commissioned author that returns a
  // reasoned refusal instead of code, which every tool reports as a failed run. It is the
  // beginner-facing half of the retrospective's §3.266 and has no neighbour to fold into: the
  // guide's other delegation entries are about a delegate that BUILT something. Eight lines:
  // 638 -> 646.
  // RAISED 12.09.2026 (second): the quiet-machine tip named the machine but not the party who
  // makes it noisy. The evening's lesson is that a long run is killed by the HOUSEKEEPING the
  // reader's own tooling demands of him while it runs — the same tests, the same machine — so
  // prep during a wait means reading only. It went into the existing measurement entry rather
  // than a new one, because "measure on a quiet machine" is exactly where a reader looks for it.
  // Two lines: 646 -> 648.
  // RAISED 13.09.2026: the deleted-shared-entry pitfall is a genuinely new tip with no
  // neighbour to fold into — the guide's other entries warn about a subject that MOVED or a
  // test that measures the wrong thing, never about removing an entry that other code stands
  // on, which is what a red charge retired with its point does. The long telling stays in the
  // retrospective (§3.268); what is here is the risk in four lines and the prompt in three.
  // Eight lines: 648 -> 656.
  // RAISED 14.09.2026: the sensor entry already forbade deriving life from files, which covers
  // the log-mtime half of the morning's double failure. What it did not say is that a dead
  // OWNER is not a dead thing — the queue card declared a running two-backend suite orphaned and
  // ordered it re-set while it was 43 minutes in. Folded into that entry as one sentence rather
  // than a new tip, because "measure an actor, not its paperwork" is where a reader looks for
  // it. The long telling stays in the retrospective (3.272). One line: 656 -> 657.
  // RAISED 14.09.2026 (second): the detached-run entry read an EMPTY failure list as the mark of
  // an abort. The 14.09.2026 case had six reds in it, so the abort read as an ordinary red run and
  // its reds could not be classified at all — the cost was a repeated two-hour pass. Folded into
  // that same entry rather than a new tip, because it corrects a rule the entry already states,
  // and it carries the remedy with it: what decides a run's reading belongs in its record, not in
  // the terminal. The long telling stays in the retrospective (3.200). Two lines: 657 -> 659.
  // RAISED 14.09.2026 (third): the barrier entry said a gate must let "being produced right now"
  // through. The afternoon added the sibling case — a gate that measures its condition on the
  // WRONG OBJECT can never be satisfied at all, and two gates then forbid each other. Folded into
  // that entry because it is the same reader question, and it carries the house answer with it:
  // a contradiction between gates is a defect to file, not a thing to re-answer every turn. The
  // long telling stays in the retrospective (3.201). Two lines: 659 -> 661.
  // RAISED 14.09.2026 (fourth): a genuinely new reader question, not a longer telling of an
  // existing one — two measurements taken under DIFFERENT conditions carry no comparison, yet
  // the tool prints a verdict from them anyway (the baseline measured alone, the candidate
  // inside the full pass, the difference announced as "Regression"). It was NOT folded: the
  // neighbouring entries ask where an expectation comes from and whether the harness loads like
  // production, and neither asks how each side was MEASURED. Written at four lines after the
  // shortening step this rule demands — a first draft at six was cut by a third before any
  // raise. The long telling stays in the retrospective (3.273). Five lines: 661 -> 666.
  // RAISED 15.09.2026: the MIRROR of the aged-expectation entry it joins, and the half that
  // entry never carried. It says a stored DURATION must not alone declare a running job hung;
  // this says a stored BUDGET aborts the healthy run once the measured thing grows under it.
  // It was FOLDED into that entry rather than given one of its own, because it is the same
  // reader question. The long telling stays in the retrospective (3.270). Three lines: 666 -> 669.
  // RAISED 15.09.2026: the red-restarts-the-whole-proof pitfall is the OTHER HALF of the ladder
  // entry beside it, which only warned that a narrow green may not predict the suite. It got an
  // entry of its own rather than a fold, because the reader question is a different one: not
  // "may I trust this green" but "what do I do after a red". SHORTEN-BEFORE-RAISE was applied to
  // it first — seven lines to five — and the long telling stays out of the guide
  // (docs/picture-check-cost.md §8 carries the measurement). Six lines: 669 -> 675.
  // RAISED 15.09.2026 by the measured net of THREE genuinely new lesson classes, all FOLDED into
  // entries that already carry their neighbourhood rather than opening three new ones: a work
  // order is an INPUT and a negation in its heading flips the classifier that reads it (§3.274,
  // into "Prosa wirkt nicht"); an INHERITED finding is a finding and not a measurement, so it is
  // re-measured against the current state, timestamps in ONE timezone, before it becomes a point
  // (§3.275, into "Jeder Befund wird zur Arbeit"); and a chain of gates written for the big job
  // charges the two-minute text change the full price of a point, so the small way has to exist
  // (§3.273, into "Die Kur ist teurer als der Fehler"). Drafted as three standalone entries this
  // is far more; folded it measures +8 lines / +91 words, and the ceilings follow that
  // measurement exactly, with no headroom. 675 -> 683.
  // 15.09.2026, night: the question-read-as-an-order pitfall (§3.276) was paid for out of four
  // existing entries rather than added on top, and they gave back more than it takes — the
  // ceiling follows the guide down: 683 -> 682.
  // RAISED 16.09.2026 by the claim-checked-against-nothing clause (§3.279), FOLDED into the
  // entry that already teaches "what you assert in the present tense, look up first" rather
  // than opening an entry of its own — it is the same reader question, one clause wider: a
  // verdict about what a fault BELONGS TO is also a present-tense claim, and a log read while
  // the run is still going is the intermediate state, not the result. SHORTEN-BEFORE-RAISE was
  // applied hard: drafted as a standalone pitfall at nine lines, it lands at one. 682 -> 683.
  // 17.09.2026: the receiver lesson — a dev assertion that only prints while the run stays green
  // has no reader — was FOLDED into "Die Sonde kann ihr Nein nicht erreichen", whose subject is
  // the same check that cannot deliver a verdict, and that entry was tightened to pay for it, so
  // the guide comes out one line shorter than the old ceiling: 683 -> 682.
  // RAISED 17.09.2026 by TWO genuinely new tips that no existing entry could hold (§3.283,
  // §3.284). Neither is a variation of a tip already there: the first is about REMOVING a
  // safety run — the reader's own next step, once a doubled pass looks wasteful — and the
  // enumeration it demands (every way a fault can arise and go unread) exists nowhere else;
  // the second is the machine-load rule failing over the NAME of the tool rather than over
  // forgetfulness, which the existing load entries do not reach. SHORTEN-BEFORE-RAISE was
  // applied to both: drafted at 24 lines together, they land at 14, and each risk sits inside
  // the four-line limit. The long telling stays in the retrospective. 682 -> 696.
  // RAISED 18.09.2026 by the measured net of ONE genuinely new claim, FOLDED rather than given
  // an entry of its own: automatic hygiene that clears away what a RUNNING job is in the middle
  // of writing — here a doctor quarantine twice took the frames a picture run was drawing, with
  // no error and no red, leaving a judgement made on half the material. It went into "Zwei Läufe
  // gleichzeitig", whose subject is already the machine being disturbed under a run, and that
  // entry's own sentence about the NAME was tightened to pay part of it, so the risk half stays
  // inside its four lines. THE PRIOR ATTEMPT (facb68f3e) drafted it standalone at seven lines,
  // hit this ceiling and DROPPED the lesson instead of folding it — dropping is not a review
  // outcome the house rule offers, and the fingerprint it reverted is restored with this fold.
  // Net: +2 lines / +18 words. 696 -> 698.
  //
  // RAISED AGAIN 18.09.2026, also by a FOLD: answering an escalation is itself writing a
  // specification. Point 1133 was refused twice in one day, and the SECOND refusal hit not the
  // point text but my answer to the first — the other model reproduced and MEASURED the
  // contradiction (a tee onto the log the script was to own truncates it and then feeds the
  // stream back into itself) instead of asserting it. The guide already taught that a reasoned
  // refusal is a result; what it did not teach is that the correction earns the same reading.
  // Folded into that very entry rather than given one of its own, and cut from a nine-line
  // draft to four after this ceiling refused the first attempt — the refusal is what produced
  // the shorter and better version, and the PER-ENTRY ceiling then cut it again from five
  // lines to three. Net: +3 lines / +29 words. 698 -> 701.
  // 18.09.2026: the measured-overage lesson (a user's number that breaches a limit is reported
  // with its number, never quietly shrunk) went into the retrospective and reached the guide as
  // ONE folded clause on the nearest pitfall, paid for by compressing four entries. Net: -1
  // line / +-0 words. 701 -> 700 — the ceiling follows the measurement DOWN as well as up.
  // RAISED 21.09.2026 by a FOLD, and by the measured net after two tightenings. The
  // retrospective's newest problem class (§3.296) is that the sources a resumption reads —
  // work order, focus line, generated brief — describe the WORK and name no branch and no
  // worktree, so a FINISHED delivery sitting in a second worktree is invisible and gets
  // rebuilt, which looks like progress to the end. It did not get an entry of its own: it
  // folded into "Die Reihenfolge wird gerankt, nicht befolgt", whose subject is already
  // "look at what is started before you start", and the fold paid for itself by replacing
  // that entry's weaker "die Sortierprüfungen prüfen die Liste, nie den Punkt in Arbeit"
  // with the stronger Arbeit/Maschine sentence that subsumes it. A seven-line first draft
  // was cut to four by the PER-ENTRY risk ceiling and then once more by hand. Net: +3 lines
  // / +35 words. 700 -> 703.
  // 21.09.2026, second fold of the day: the lesson that several guards can each be right about
  // their own question and jointly blind to the one that matters (retrospective §3.297 — a
  // children's frame that came back GREEN with no child in it, because the shutter asks about
  // projection and the vantage search models a warehouse as a circle). It got no entry of its
  // own: it is one clause on "Grüner Test, falsches Bild", whose whole subject is a check that
  // passes while the picture does not. Net: +2 lines / +22 words. 703 -> 705.
  // 22.09.2026, a fold that paid MORE than it cost: a guard resolving a REMEMBERED path against
  // the working directory it inherits (retrospective §3.303's addendum — a relative dashboard
  // marker that reads as "not registered" from every worktree). It got no entry of its own: it
  // is one clause on "Test und Wächter hingen an ihrer Umgebung", whose subject is already a
  // check measuring its repository instead of the code. SHORTEN-BEFORE-RAISE was applied to the
  // two test-tier prompts, which gave back more than the clause took. Net: -1 line / -2 words.
  // 705 -> 704 — the ceiling follows the measurement down.
  // 23.09.2026, a fold that paid for itself: the lesson that a stood-down session's "not my job"
  // lands in the state everyone reads and stops the whole batch (retrospective §3.304 — a
  // chat-only session wrote the clockless user-stop and vetoed every successor for 75 minutes).
  // It got no entry of its own: it is the headline and one clause on "Der Wächter tritt zurück",
  // whose subject is already a retreat that goes too far. SHORTEN-BEFORE-RAISE was applied to
  // the hold bullet beside it, which gave back a line. Net: -1 line / 0 words. 704 -> 703.
  // 01.10.2026, a genuinely new tip: one card per piece of work — a borrowed card satisfies the
  // board and shows the wrong thing (retrospective, borrowed-card class). Shortened from three
  // lines to two before raising. Net: +2 lines. 703 -> 705.
  // 04.10.2026, a genuinely new tip: a problem report is no approval of a solution — the
  // solution is shown first, approved after, and the words travel with the request
  // (retrospective §3.308). Net: +7 lines. 705 -> 712.
  // 12.10.2026, a genuinely new tip: merged is not running — a long-lived process keeps its old
  // code until restarted (stale chat watcher, point 1352). Shortened from six lines to three
  // before raising. Net: +3 lines. 712 -> 715.
  // 22.10.2026, a genuinely new tip: queued means committed and pushed — an order ticked while
  // still uncommitted was stashed away by a cleanup run (point 1407). Shortened from four lines
  // to three before raising. Net: +3 lines. 715 -> 718.
  // 13.11.2026, a genuinely new tip: a green landing merged a stale local branch while the
  // reviewed fix sat only on origin (point 1514). Net: +4 lines. 718 -> 722.
  // 15.11.2026, a genuinely new tip (retrospective 3.111): a measurement that cannot separate
  // the hypotheses, or a success the user may have clicked through, proves nothing. Net: +5 lines. 722 -> 727.
  // 16.11.2026, a genuinely new tip (backlog 14.11.2026): a delegated author without a
  // browser never sees its picture, so render work stays where the picture is made. Net: +4 lines. 727 -> 731.
  maxLines: 731,
  // 18.09.2026, second fold of the day: the lesson that a check the test environment CANNOT
  // perform is measured and filed as its own visible task, not carried as a footnote, reached
  // the guide as one clause on "Gruener Test, falsches Bild" and was paid for inside the same
  // two entries. Net: +-0 lines / -1 word. The line ceiling stayed where it was (700 then).
  // EXACT FIT, not headroom — corrected 30.07.2026 after the four-eyes review
  // pointed out that the ceiling comments had long stopped describing the numbers. The
  // rule above ("raised only by the measured size of genuinely new tips")
  // converges on zero slack by construction, and granting slack would itself be
  // the unearned loosening the rule forbids. So any net growth blocks, and the
  // block message names the honest way out: cut the long telling over into the
  // retrospective, which is where it belongs anyway.
  //
  // Raised 07.08.2026 by the measured NET size of one genuinely new tip (§3.91,
  // the repair that quiets the check it was meant to sharpen). The INVARIANTS,
  // re-measured with this counter by the four-eyes review: the tip cost 129
  // words as first written, 96 were PAID BACK, 33 is the net raise, and THAT raise
  // moved the word ceiling alone — the line ceiling was met without one. The largest single payer was trimming
  // the TIP ITSELF; the rest came from six neighbouring entries, of which only
  // prose was cut — the one tightening that had dropped a claim ("schreib zu
  // jeder Regel, was sie misst") was restored and repaid inside its own entry.
  // NO per-entry split was recorded for THIS raise, ON PURPOSE: two review rounds each
  // invalidated the previous breakdown, because every internal repayment moves
  // it while the totals stay put. The split lives in the review ledger, which is
  // dated and never rewritten. The standing rule is shorten-before-raise; when
  // genuinely new content still needs a raise, its final step is the written
  // justification here. It produces no decision card: the user withdrew the
  // ask-before-raising requirement generally on 10.08.2026.
  //
  // RAISED to 3677 on 11.08.2026 by the 97 measured words of two genuinely new
  // decisions, and NOT escalated to the user — he withdrew that requirement
  // generally on 10.08.2026 ("Frage mich in Zukunft allgemein nicht mehr bzgl.
  // Anhebungen"), so a raise is ours to take and to justify in writing. What was
  // added: (1) the MERGE of two blind-parallel lists goes to the model that wrote
  // neither, and every input entry stays findable in the union — the merge is the
  // one stage where a finding disappears silently, and the guide taught the
  // blind-parallel half without it; (2) "a lesson counts as served once its
  // enforcer is NAMED" — measured here at 29 of 107 lessons naming an
  // unenforced remainder. Both are DECISIONS a reader must copy, not experience
  // to read about, so neither belongs in the retrospective instead. Shortened
  // first, twice: the four-eyes entry was rewritten tighter than before the
  // addition (it also fell back inside the LINE budget, which is untouched), and
  // the new entry was cut from 8 lines to 5. What remains is the two decisions
  // themselves. EXACT FIT, no headroom: 3580 + 97 = 3677. The LINE ceiling moves too, by the 7 lines those two entries
  // occupy after that tightening — the per-entry ceiling (11) is untouched, so
  // the guide's shape as a list of short tips is unchanged.
  // Raised on 21.08.2026 to the exact measured fit of two genuinely new tips.
  // One names a test suite that mutates the repository it runs in: unlike the
  // existing environment-dependent-test tip, the test itself can report green
  // while damaging its subject. The other names an exception promised only in
  // refusal text, with neither state nor command: unlike a missing exception,
  // it forces the honest exception through forms that only accept a dishonest
  // normal-case account. Both are decisions a reader must copy, not longer
  // tellings of an existing class, and no existing entry or claim was removed.
  // Together they cost +10 body lines / +107 words against the guide's measured
  // 415 / 3666. The old 11-word slack was absorbed, so the ceilings move by
  // +10 lines / +96 words to the exact 425 / 3773 fit, with zero slack. This
  // raise was NOT escalated to the user under his general 10.08.2026 withdrawal
  // of ask-before-raising; the written justification here is the last step.
  // Raised again on 21.08.2026 by ONE genuinely new tip: a run reporting that it
  // delivered NOTHING while finished, unsecured work lies beside it, so the
  // reader's next move clears the work away. It is not the swallowed-error tip
  // (that one hides a failure behind a success) and not the narrow-window tip
  // (that one measures too little of the right thing): here a NEGATIVE claim is
  // made over a state nobody measured at all, and the claim is read exactly when
  // acting on it destroys something. The decision a reader copies is that a
  // denial names the measured state it denies. It cost +6 body lines / +59 words
  // against the guide's measured 425 / 3773, and the ceilings move by exactly
  // that to the 431 / 3832 fit, with zero slack. Nothing was removed to fit it,
  // and no existing entry grew.
  // LOWERED on 22.08.2026, and a lowering needs no justification of the kind a
  // raise does — only the measurement. Point 813's lesson (a wait dies with
  // whoever holds it, so the run stands until the next wake-up) was folded into
  // the existing "Der autonome Lauf bleibt stehen" entry rather than given a new
  // one, since that entry already owns the stalled-run class; the project-specific
  // tail of the guard-rot entry paid for it. The guide now measures 430 / 3842,
  // so the word ceiling drops by 7 to the exact fit. The line ceiling already sat
  // at its measured value and is unchanged.
  // LOWERED AGAIN on 22.08.2026: the lesson that a test may measure its own
  // repository - real history, real main branch - rather than the code went into
  // the existing "Der Test hing an seiner Umgebung" entry, which already owns the
  // environment-dependency class; two verbose entries were tightened to pay for it,
  // so the guide measured 430 / 3841 and the word ceiling dropped by one more.
  // LOWERED ONCE MORE the same evening: the detector that estimates a property the
  // system has already DECIDED (retrospective 3.158) was read against the guide and
  // deliberately NOT added - every entry was already one or two sentences at the
  // ceiling, so buying room would have meant deleting a beginner lesson to make
  // space for a refinement, and the retrospective is where that belongs. Four
  // entries were tightened anyway, so the guide measured 428 / 3826 and BOTH
  // ceilings followed it down to the exact fit. A ceiling still RISES only by the
  // measured size of genuinely new tips, as the rule above allows and the +1 line
  // / +21 words of 22.08.2026 did; what never happens is a ceiling left standing
  // above a guide that has shrunk.
  // RAISED the same evening by ONE genuinely new lesson, and this one earns the
  // room the detector class of the morning did not: a test harness that loads code
  // more permissively than the runtime, so a green suite stands over a program that
  // will not start at all (retrospective 3.159, measured on our own launcher). It is
  // a beginner trap in the exact sense this guide is for - the suite CONFIRMS rather
  // than stays silent. Written first at four lines, then cut to three before the
  // raise, as the shortening step this rule demands; what remains is +4 lines /
  // +40 words against the measured 428 / 3826, and the ceilings move by exactly
  // that, with zero slack. No existing entry was dropped to fit it. Not escalated
  // to the user, under his general withdrawal of ask-before-raising of 10.08.2026.
  // RAISED on 23.08.2026 by ONE genuinely new lesson: a test whose expectation is
  // produced by the SAME generator as the artefact it checks. Both sides of the
  // comparison inherit the generator's defect, so the test proves currency and is
  // read as coverage for correctness — measured here on a generated command index
  // that carried five unresolved placeholders for months under a green test
  // (retrospective 3.165). It is neither the environment-dependent test (that one
  // is green for the wrong checkout) nor the permissive test loader (that one is
  // green over a program that will not start): here the YARDSTICK is not
  // independent of the subject. The decision a reader copies is to ask where a
  // test's expectation comes from. Written first at six lines, cut to five before
  // the raise, as the shortening step this rule demands; the surrounding entries
  // were read for redundancy and none was found that could be cut without dropping
  // a claim. What remains is +6 lines / +64 words against the measured 432 / 3866,
  // and the ceilings move by exactly that to 438 / 3930, with zero slack. Not
  // escalated to the user, under his general withdrawal of ask-before-raising of
  // 10.08.2026.
  // RAISED again on 23.08.2026 by ONE genuinely new lesson: the model that
  // answers is not the model that was ordered — under shortage the environment
  // silently serves a weaker one, the output looks normal, and only the results
  // say it later. It is not the substituted-fallback tip (that one is about a
  // component swapped inside the product): here the WORKER itself is exchanged,
  // and the decision a reader copies is to verify the answering model at session
  // start against an allowed chain, halt and report outside it, and stamp every
  // result with the model that wrote it. Written first at eight lines, cut to
  // six before the raise, as the shortening step this rule demands. What remains
  // is +6 lines / +57 words against the measured 438 / 3930, and the ceilings
  // move by exactly that to 444 / 3987, with zero slack. Not escalated to the
  // user, under his general withdrawal of ask-before-raising of 10.08.2026.
  //
  // 23.08.2026, the unattended-halt pitfall: the lesson out of the
  // fortnight-alone work went in at 8 lines / 81 words, and the room for it came
  // from existing entries rather than from a raise. The cross-vendor review then
  // named two of those cuts as losses of reader-needed guidance — the
  // forward-progress invariant and the backlog half of the sorting rule — so both
  // were restored and paid for out of genuine repetition instead (a risk line
  // that only rephrased its own headline, three times over). The guide measures
  // 444 / 3929 afterwards, so the word ceiling RATCHETS DOWN by 58 to exactly
  // that. The line ceiling stays 444 because the file does.
  // 24.08.2026, the freshness-is-not-liveness pitfall: the lesson out of the
  // dead authoring run went in, and six neighbouring entries paid for it by
  // losing the clauses whose detail already stands in the retrospective. The
  // guide measures 444 / 3926 afterwards, so the word ceiling RATCHETS DOWN by
  // three more. The line ceiling stays 444 because the file does.
  // 24.08.2026, later: the retry-healed red and the non-converging review round
  // went in — one as a sentence on the existing retry prompt, one as its own
  // pitfall — and nine neighbouring entries paid for both by dropping clauses the
  // retrospective already carries in full (§3.171, §3.172). The guide measures
  // 444 / 3893 afterwards, so the word ceiling RATCHETS DOWN by 33 more. The line
  // ceiling stays 444 because the file does.
  // 25.08.2026: the stand-down pitfall went in — a check that may not touch a
  // foreign tree still owes its measured state — and seven neighbouring entries
  // paid for it by dropping clauses the retrospective carries in full (§3.179).
  // The guide measures 470 / 4195 afterwards, so the word ceiling RATCHETS DOWN
  // by seven more. The line ceiling stays 470 because the file does.
  // 25.08.2026, later the same day: the retroactive-rule pitfall went in — a
  // tightened check reading an existing stock condemns records that were correct
  // when they were written, so the duty says from WHEN it applies. Three
  // neighbouring entries paid for it by dropping clauses the retrospective now
  // carries in full (§3.120), and the new tip is three lines. The guide measures
  // 470 / 4180 afterwards, so the word ceiling RATCHETS DOWN by fifteen more; the
  // line ceiling stays 470 because the file does.
  // 25.08.2026, that evening: the walked-exit lesson MERGED into the existing
  // refusal pitfall rather than adding a sixth neighbour — the guide already
  // warned that a remedy may harm or never arrive, and "already carried out" is
  // the third form of the same defect, not a new one. Four neighbouring entries
  // were tightened in the same pass. The guide measures 465 / 4162 afterwards, so
  // BOTH ceilings RATCHET DOWN — the line ceiling by five, the word ceiling by
  // eighteen.
  // 26.08.2026: the folded fixture-derivation clause above measures 4196, so the word ceiling
  // follows the measurement UP by thirty-four — the raise the same entry justifies, no headroom.
  // 26.08.2026, evening: the mutually-wedging-recovery lesson was folded INTO the standstill
  // pitfall and the fixture-derivation clause moved fully to the retrospective (§3.190 carries
  // it), so the ceiling follows the measurement DOWN by five words — a tightening, no raise.
  // 26.08.2026, late: the growing-duty lesson (§3.194) was ADDED and six older entries gave up
  // their narration for it, so the ceiling follows the measurement DOWN by forty-six — the guide
  // is shorter than before it learned tonight's class.
  // 27.08.2026: tonight's lesson — where a tool's OUTPUT is the product, read it at the real
  // corpus — cost twenty words in the first pitfall, and the three meta rules it was taken from
  // gave up twenty-two, so the ceiling follows the measurement DOWN by two.
  // 27.08.2026: the suspicion clause was corrected after review: the rule now demands an
  // independent ATTEMPT to falsify and explicitly lets a true hypothesis survive it. Tightening
  // the surrounding narration pays for that precision, so the ceiling follows the measured guide
  // DOWN by two words, with no claim removed and no headroom added.
  // 27.08.2026: the two folded lessons justified beside maxLines measure 4341 words, so this
  // ceiling follows their +70-word net exactly; the guide has no unearned headroom.
  // 28.08.2026: the self-measuring-monitor lesson justified beside maxLines measures 4405 words
  // after its review correction, so this ceiling follows its +64-word net exactly; the guide keeps
  // no unearned headroom.
  // 31.08.2026: the debt-that-grows-while-paid lesson justified beside maxLines came back down
  // to 4545 words once it was folded into the entry it duplicated and the two claims a
  // neighbouring entry had lost were paid back in place, and then to 4567 with the verdict-judges-
  // its-material claim justified beside maxLines, which then went 4567 → 4556 → 4566 across the
  // three readings of that entry; the guide keeps no unearned headroom at any of them.
  // 01.09.2026: the three folds justified beside maxLines measure 22 + 5 + 24 words in their
  // folded form, plus the one reworded word named there, so this ceiling moves 4566 → 4618 by
  // the same measurement.
  // 01.09.2026 (second): the probe-cannot-reach-its-no tip justified beside maxLines measures
  // 119 words, so this ceiling moves 4618 -> 4737 by the same measurement.
  // 01.09.2026 (third): the outer-budget lesson of the redirection folded into the core lesson
  // and the meta rules were tightened to pay for it, so the measured guide came DOWN two words
  // and the ceiling follows it: 4737 -> 4735, no unearned headroom.
  // 01.09.2026 (fourth): the off-switch tip justified beside maxLines measures
  // 61 words, so this ceiling moves 4735 -> 4796 by the same measurement.
  // 03.09.2026: the wait-loop lesson folded into the self-measuring-probe
  // pitfall lands one word under the old ceiling, so it moves 4904 -> 4903 —
  // the ceiling follows the measurement, never the other way around.
  // 03.09.2026 (second): the two-checks-that-contradict tip justified beside
  // maxLines measures 122 words, so this ceiling moves 4903 -> 5025 by the same
  // measurement.
  // 04.09.2026: the invisible-purpose lesson folded into the rendered-picture
  // pitfall and the probe-reachability entry was cut to pay for it, so the
  // measured guide came DOWN seven words and the ceiling follows it:
  // 5025 -> 5018, no unearned headroom.
  // 04.09.2026 (second): the "measured without a clock" lesson folded into the
  // estimated-numbers pitfall — an accumulated maximum may exonerate, never
  // accuse — and three neighbouring entries were compressed to pay for it, so
  // the measured guide came down three more words: 5018 -> 5015.
  // 07.09.2026: the missing-config case turned out to be the SECOND manifestation
  // of the fallback entry the guide already carried (a failed provider there, an
  // absent settings file here), so it was folded into that entry instead of added
  // beside it. Folding says it in two words less than the old wording: 5311 -> 5309.
  // 07.09.2026: the intake-threshold pitfall justified beside maxLines measures 63 words:
  // 5309 -> 5372.
  // 07.09.2026 (second): the folded escape-hatch lesson plus the two compressions came in fifteen
  // words under the old ceiling: 5396 -> 5381.
  // 07.09.2026 (third): the detached-run pitfall justified beside maxLines measures 99 words and
  // the folded exemption-chain question 29: 5381 -> 5509.
  // 08.09.2026: the run-torn-up-by-its-own-session pitfall justified beside maxLines measures
  // 83 words: 5509 -> 5592.
  // 08.09.2026 (second): the assigned-but-never-commissioned pitfall justified beside maxLines
  // measures 87 words: 5592 -> 5679.
  // 08.09.2026 (third): the aged-expectation pitfall justified beside maxLines measures 52 words,
  // and SHORTEN-BEFORE-RAISE was applied to three neighbouring entries — the growing-obligation,
  // contradicting-checks and self-cancelling-instruction pitfalls gave back 62 between them
  // without dropping a claim (the clause the test pins by name is untouched): 5679 -> 5669.
  // 08.09.2026 (fourth): the wrong-heading pitfall justified beside maxLines measures 106 words:
  // 5669 -> 5775.
  // 08.09.2026 (fifth): the demands-what-is-being-produced pitfall justified beside maxLines
  // measures 81 words, and the liveness sharpening beside it 31: 5775 -> 5887.
  // 09.09.2026: the rule-without-a-price fold justified beside maxLines measures 52 words:
  // 5887 -> 5939.
  // 10.09.2026: the narrow-rung-lied and folded-halves pitfalls justified beside maxLines measure
  // 128 words after their cut: 5936 -> 6064.
  // 10.09.2026 (second): the unknown-argument and write-nothing-while-a-run-runs claims justified
  // beside maxLines measure 52 words after their fold: 6064 -> 6116.
  // 10.09.2026 (third): the straightening cut justified beside maxLines pays back two words:
  // 6116 -> 6114.
  // 11.09.2026: the measure-not-estimate pitfall took the night's lesson — a threshold that
  // computes with the estimate, and a tool that invents an 'all clear' — INSIDE its existing
  // entry and was tightened while doing it, so the guide pays a word back: 6114 -> 6113.
  // 11.09.2026 (second): the guard-that-never-fires pitfall is a genuinely new tip and cost 45
  // words, and it was PAID FOR rather than added on top — three passages of project narrative
  // moved to the retrospective where the contract says they belong (a barrier judging from the
  // wrong root, a point's five red two-hour runs, the count of one misfiled warning). The net is
  // a PAYBACK, so the ceiling follows the measurement DOWN: 6113 -> 6104. Keeping 6113 would be
  // exactly the unearned headroom the rule above forbids.
  // 11.09.2026 (third): the same vanished-subject lesson went in as a clause of the risk and a
  // clause of the prompt, paid for by tightening both, and lands one word under: 6104 -> 6103.
  // 11.09.2026 (fourth): the silent-log correction justified beside maxLines measures 24 words
  // after the fold — the entry gained the artefacts-not-the-log liveness test and the
  // which-number-does-the-threshold-use clause, and a separately drafted pitfall of its own was
  // DROPPED as a duplicate of the two entries that already carry the class: 6103 -> 6127.
  // 12.09.2026 (second): the self-inflicted-load clause justified beside maxLines measures 26
  // words. It is a genuinely new tip, not a longer telling: the existing sentence says WHERE to
  // measure, this one says what the reader himself must not do while the measurement runs, and
  // it is the half no neighbouring entry carries: 6207 -> 6233.
  // 13.09.2026: the deleted-shared-entry pitfall justified beside maxLines measures 83 words
  // after its cut — the first draft ran 129 and five risk lines, which the guard refused, so it
  // was tightened rather than bought headroom for: 6233 -> 6316.
  // 14.09.2026: the dead-owner-is-not-a-dead-thing sentence justified beside maxLines measures
  // 7 words: 6316 -> 6323.
  // 14.09.2026 (second): the abort-that-names-reds correction justified beside maxLines measures
  // 17 words after two rounds of tightening — the first draft ran 98 and was cut rather than
  // bought headroom for: 6323 -> 6340.
  // 14.09.2026 (third): the wrong-object-gate fold justified beside maxLines measures 29 words:
  // 6340 -> 6369.
  // 14.09.2026 (fourth): the unlike-for-unlike comparison entry justified beside maxLines
  // measures 56 words after the shortening step — the first draft ran 73 and was cut rather
  // than bought headroom for: 6369 -> 6425.
  // 15.09.2026: the stale-budget half justified beside maxLines measures 39 words after the
  // shortening step — the first draft ran 57 and was cut rather than bought headroom for, and
  // its closing clause ("a red of this kind never points at whoever triggers it") was DROPPED
  // here because the retrospective's own Lehre already carries it: 6425 -> 6464.
  // 15.09.2026: the red-restarts-the-whole-proof pitfall justified beside maxLines measures 63
  // words after its tightening: 6464 -> 6527.
  // 15.09.2026, later: the three folded lesson classes justified beside maxLines measure 91
  // words: 6527 -> 6618.
  // 15.09.2026, evening: the lost-agent-work half was folded INTO the long-run entry rather
  // than added beside it, and paying for it out of that entry's own wording left the guide one
  // word shorter than before — the ceiling follows it down: 6618 -> 6617.
  // 15.09.2026, night: the question-read-as-an-order pitfall (§3.276) measures 62 words, and the
  // four entries tightened to pay for it gave back 63 — the ceiling follows the measurement down
  // by the difference: 6617 -> 6616.
  // 16.09.2026: the claim-checked-against-nothing clause justified beside maxLines measures 24
  // words after its fold — "name the list you looked in, and read it after the run, not in the
  // middle of it". The long telling stays in the retrospective (§3.279): 6616 -> 6640.
  // 17.09.2026: the pipe-exit-code lesson arrived as a six-line paragraph of its own and was
  // FOLDED into the gate prompt that already forbids hiding a failure — "lies kein Ergebnis am
  // Rückgabewert einer Pipe ab: beweise es am Ziel" — and two neighbouring entries were
  // tightened while doing it, so the guide comes out one word shorter than the old ceiling and
  // the ceiling follows it down: 6640 -> 6639.
  // 17.09.2026: the receiver lesson folded into the probe entry (see maxLines) bought its words
  // back inside that entry, and the guide lands one word under the old ceiling: 6639 -> 6638.
  // RAISED 17.09.2026 by the same two new tips justified at maxLines (§3.283, §3.284). Measured
  // as the audit counts them: 251 words as first drafted, 88 paid back by rewriting both entries
  // down to the four-line risk limit, 163 the net raise. Nothing else was tightened for it — the
  // neighbouring entries have been cut for three earlier raises already, and cutting a claim to
  // buy a tip is the loosening this rule forbids. 6638 -> 6801.
  // RAISED 18.09.2026 with the line ceiling above by the same fold — the running-job hygiene
  // claim folded into "Zwei Läufe gleichzeitig". Measured net +18 words. 6801 -> 6819.
  // LOWERED 18.09.2026 by the fold described at the line ceiling above: the new clause cost
  // 16 words and the compression of the two entries that carry it gave back 17. 6848 -> 6847.
  // 21.09.2026: the invisible-finished-point fold justified beside maxLines measures 35
  // words after both tightenings: 6847 -> 6882.
  // 21.09.2026 (second): the jointly-blind-guards clause justified beside maxLines measures 22
  // words: 6882 -> 6904.
  // 22.09.2026: the click lesson of 21.09. had overrun both ceilings (708 lines,
  // 6957 words); trimmed back into the guide's own budget with two neighbouring
  // sentences losing filler. Net: -2 words. 6904 -> 6902.
  // 22.09.2026 (second): the remembered-relative-path clause justified beside maxLines cost 21
  // words and the two test-tier prompts gave back 23. Net: -2 words. 6902 -> 6900.
  // 23.09.2026: two clauses of the standstill morning (retrospective §3.304) — a retreat that
  // stops everyone, and a display that must name its own age — were folded into the bullets they
  // belong to, and the freshness bullet gave back more filler than they took. Net: -3 words.
  // 6900 -> 6897.
  // 01.10.2026: the borrowed-card tip justified beside maxLines measures 19 words: 6897 -> 6916.
  // 04.10.2026: the approval-sequence tip justified beside maxLines measures 85 words: 6916 -> 7001.
  // 12.10.2026: the merged-is-not-running tip justified beside maxLines measures 37 words: 7001 -> 7038.
  // 22.10.2026: the queued-means-pushed tip justified beside maxLines measures 33 words: 7038 -> 7071.
  // 13.11.2026: the stale-local-branch tip justified beside maxLines measures 54 words: 7071 -> 7125.
  // 15.11.2026: the measured-but-undistinguished tip justified beside maxLines measures 56 words: 7125 -> 7181.
  // 16.11.2026: the author-never-sees-its-picture tip justified beside maxLines measures 43 words: 7181 -> 7224.
  // 03.12.2026: folding the land-first advice into the existing prompt shortened it: 7224 -> 7221.
  maxWords: 7221,
  // A pitfall entry = the risk lines plus its prompt. Anything longer is a
  // story, not a tip.
  maxEntryLines: 11,
  // The risk half alone: name it, do not narrate it.
  maxRiskLines: 4,
  // Below this the pitfall section has plainly been renamed or restructured,
  // and the per-entry checks would silently inspect nothing.
  minEntries: 10,
}

// Markers of project-specific content. Each one belongs in the retrospective
// instead — the guide must read for someone who has never seen this repo.
// (A LIMITS note, kept here by history:) the LIMITS ceilings above were raised on 02.09.2026
// by ONE genuinely new tip, measured at +9 lines / +108 words net:
// a test whose SUBJECT moves out from under it. It keeps asking its question and keeps
// answering correctly — about nothing at all — and unlike a red it never says so. Measured on
// this project the same day: moving one quarter emptied a whole block of a pinned test, of
// which exactly one case went red and two went silently green; on the same branch a test
// invented a replacement when the layout gave none, and another replayed a system that had
// been deleted. The cross-vendor round then found five of the ANSWERING tests carrying the
// same shape: they waited for the situation instead of staging it, so the guarded rule could
// have been removed under them. SHORTEN-BEFORE-RAISE was applied to the tip itself: as first
// written it cost +11 lines / +140 words, and cutting the risk half and the prompt to what the
// reader needs paid back 2 lines and 32 words. No neighbouring entry was folded into — the
// nearest, "Grüner Test, falsches Bild", names a test that never called the thing, which is a
// different failure from one that calls it about the wrong world — and no existing claim was
// dropped. The long-form telling stays in the retrospective (§3.113). Not escalated to the
// user, under his general withdrawal of ask-before-raising of 10.08.2026; this written
// justification is the last step.
export const PROJECT_MARKERS = [
  { re: /\b\d{1,2}\.\d{1,2}\.\d{4}\b/, hint: 'konkretes Datum' },
  { re: /\b(?:Punkt|point)\s+\d+\b/i, hint: 'Punkt-Nummer aus der Aufgabenliste' },
  {
    // A SECOND segment is required: `src/` and `docs/` alone are universal
    // conventions a tool-neutral guide may name; `scripts/verify/x.mjs` is not.
    re: /(?:^|[\s("'`])(?:src|scripts|docs|verification|public|local|\.claude)\/\w/,
    hint: 'Pfad aus diesem Repository',
  },
  {
    re: /\b(?:WebGPU|WebGL|three\.js|Playwright|Vitest|oxlint|Kokoro|R3F|TSL|jsdom)\b/i,
    hint: 'Technologie dieses Projekts (die Anleitung bleibt werkzeug-neutral)',
  },
  {
    // No bare "Elefant" — it also lives in the German idiom about the elephant in
    // the room, and a guard must not police figures of speech — so the elephant
    // matches only in compounds; the other nouns match bare or with any suffix.
    re: /\b(?:Krokodil|Elefantenherde|Elefantenbulle|Savanne|Kanu|Dorfältest|Karawane|Giraffe|Löwenjagd)\w*/i,
    hint: 'Spielinhalt dieses Projekts',
  },
  { re: /\bin diesem Projekt\b/i, hint: 'Anekdoten-Einleitung' },
  { re: /\ban einem einzigen Tag\b/i, hint: 'Anekdoten-Einleitung' },
]

/** Measure exactly the body that the guide budget governs. */
export function measureGuide(text) {
  let source = String(text ?? '').replace(/\r\n/g, '\n')
  // COMPLETE comments are bookkeeping and disappear below. An unmatched
  // opener is malformed syntax, not a licence to hide the rest of the guide:
  // remove that opener and measure its entire would-be comment tail as prose.
  // Subsequent openers are inside that malformed tail under HTML's non-nesting
  // comment rules, so they are neutralised too instead of starting a new hole.
  let cursor = 0
  let unmatchedStart = -1
  while (cursor < source.length) {
    const start = source.indexOf('<!--', cursor)
    if (start < 0) break
    const end = source.indexOf('-->', start + 4)
    if (end < 0) {
      unmatchedStart = start
      break
    }
    cursor = end + 3
  }
  if (unmatchedStart >= 0) {
    // Replace, do not delete: deletion can join `<!-` on the left to `-` on
    // the right and manufacture a fresh `<!--` at either replacement seam.
    // A space also keeps `word<!--more` as two measured words.
    source =
      source.slice(0, unmatchedStart) +
      ' ' +
      source.slice(unmatchedStart + 4).replaceAll('<!--', ' ')
  }
  // A TERMINATING NEWLINE ENDS THE LAST LINE, it does not open another one.
  // `split('\n')` leaves a phantom entry for it, so every POSIX-terminated file
  // measured one line too many and the ceilings above were all ratcheted against
  // that inflated count (four-eyes finding on 4d88250, 31.08.2026).
  // Drop exactly that one sentinel — never all trailing blanks, which are real
  // lines a guide can waste — and read the empty document as no lines at all.
  const split = source.split('\n')
  const lines = source === '' ? [] : source.endsWith('\n') ? split.slice(0, -1) : split
  const body = []
  let inComment = false
  for (const line of lines) {
    let rest = line
    let visible = ''
    let touchedComment = false
    while (rest || inComment) {
      if (inComment) {
        touchedComment = true
        const end = rest.indexOf('-->')
        if (end < 0) {
          rest = ''
          break
        }
        rest = rest.slice(end + 3)
        inComment = false
        continue
      }
      const start = rest.indexOf('<!--')
      if (start < 0) {
        visible += rest
        rest = ''
        break
      }
      touchedComment = true
      visible += rest.slice(0, start)
      rest = rest.slice(start + 4)
      inComment = true
    }
    // A bookkeeping comment contributes neither physical lines nor words. If
    // a line also carries real guide text, retain that visible fragment.
    if (!touchedComment || visible.trim()) body.push(visible)
  }
  return {
    lines: body.length,
    words: body.join(' ').split(/\s+/).filter(Boolean).length,
  }
}

/**
 * Return the body of a `## <heading>` section, with the line number each line
 * had in the full document (1-based), so a violation can be reported at its
 * real position.
 */
export function sliceSection(text, headingRe) {
  const lines = String(text ?? '').split('\n')
  const start = lines.findIndex((l) => /^##\s+/.test(l) && headingRe.test(l))
  if (start < 0) return []
  const out = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) break
    out.push({ line: i + 1, text: lines[i] })
  }
  return out
}

/**
 * Split a section's lines into top-level `- **…**` entries. A new entry starts
 * at a line matching `-`, whitespace and a bold opener at column 0; everything
 * indented under it (and blank lines inside it) belongs to that entry, and any
 * other un-indented line — an unbolded bullet included — ends it.
 */
export function parseEntries(sectionLines) {
  const entries = []
  let cur = null
  for (const { line, text } of sectionLines) {
    if (/^-\s+\*\*/.test(text)) {
      const bold = text.match(/\*\*(.+?)\*\*/)
      cur = { line, title: bold ? bold[1] : text.trim(), lines: [text] }
      entries.push(cur)
      continue
    }
    if (!cur) continue
    if (/^\S/.test(text)) {
      // Un-indented prose ends the entry (a section footer, say).
      cur = null
      continue
    }
    if (text.trim() === '' && cur.lines.at(-1)?.trim() === '') continue
    cur.lines.push(text)
  }
  // Trailing blank lines are formatting, not content.
  for (const e of entries) {
    while (e.lines.length && e.lines.at(-1).trim() === '') e.lines.pop()
  }
  return entries
}

/**
 * Content lines inside the pitfall section that belong to no entry — a war
 * story pasted between the bullets, or a bullet written without its bold title.
 * Without this the per-entry budgets are trivially bypassed: parseEntries
 * simply drops such lines, so they would face only the whole-document budget.
 * Blank lines and the `---` section rule are formatting, not content.
 */
export function strayLines(sectionLines) {
  const stray = []
  let inEntry = false
  for (const { line, text } of sectionLines) {
    if (/^-\s+\*\*/.test(text)) {
      inEntry = true
      continue
    }
    if (text.trim() === '' || /^-{3,}$/.test(text.trim())) continue
    if (/^\s/.test(text)) {
      if (!inEntry) stray.push({ line, text })
      continue
    }
    inEntry = false
    stray.push({ line, text })
  }
  return stray
}

const ACTION_RE = /→\s*\*(?:Prompt|Mechanismus)\s*:\*/
const ROOT_CAUSE_RULE_RE = /^1\.\s+\*\*Root-Cause vor Fix\.\*\*/
const NUMBERED_META_RULE_RE = /^\d+\.\s+\*\*/

const ROOT_CAUSE_REQUIREMENTS = [
  {
    re: /\bVersuch\w*\b[^.]*\bzuerst\b[^.]*\bunabhängig\b[^.]*\bwiderleg\w*/iu,
    detail: 'Die Root-Cause-Meta-Regel verlangt keinen ersten unabhängigen Widerlegungsversuch',
  },
  {
    re: /\bHält sie stand, darf sie wahr sein\b/iu,
    detail: 'Die Root-Cause-Meta-Regel sagt nicht, dass eine wahre Hypothese den Versuch übersteht',
  },
  {
    re: /\bWer den Auftrag vergibt\b[^.]*\bmisst\b[^.]*\bblind mit\b/iu,
    detail: 'Die Root-Cause-Meta-Regel verlangt keine blinde Gegenmessung durch den Auftraggeber',
  },
  {
    re: /\bwelcher Befund\b[^.]*\bzur Tatsache macht\b/iu,
    detail: 'Die Root-Cause-Meta-Regel nennt kein Beförderungskriterium für die Vermutung',
  },
]

/**
 * Audit the guide. Returns { ok, violations: [{ kind, line, detail }] }.
 *
 * `limits` is injectable so a test can prove a budget bites without editing the
 * real document.
 */
export function auditGuide(text, limits = LIMITS) {
  const src = String(text ?? '')
  const violations = []
  const push = (kind, line, detail) => violations.push({ kind, line, detail })

  // CRLF must audit identically to LF. The fingerprint comment is bookkeeping:
  // measureGuide excludes it from BOTH budgets; `lines` feeds only the marker scan.
  const lines = src.replace(/\r\n/g, '\n').split('\n')
  const measured = measureGuide(src)

  if (measured.lines > limits.maxLines) {
    push('length', measured.lines, `${measured.lines} Zeilen > Budget ${limits.maxLines}`)
  }
  if (measured.words > limits.maxWords) {
    push('length', 1, `${measured.words} Wörter > Budget ${limits.maxWords}`)
  }

  // Project markers are checked over the WHOLE document — a war story leaks in
  // just as easily through an intro paragraph as through a pitfall.
  const seen = new Set()
  lines.forEach((l, i) => {
    for (const { re, hint } of PROJECT_MARKERS) {
      const m = l.match(re)
      if (!m) continue
      const key = `${i}:${hint}`
      if (seen.has(key)) continue
      seen.add(key)
      push('project-specific', i + 1, `„${m[0].trim()}" — ${hint}; gehört in die Retrospektive`)
    }
  })

  // Structural sanity FIRST. Renaming the pitfall heading or dropping the
  // `- **Titel**` form would make every per-entry check inspect an empty list
  // and report a clean bill of health — the "guard that never fires" failure
  // this project has hit before. So a missing or gutted section is itself a
  // violation, and prose smuggled between the bullets is reported too.
  const section = sliceSection(src, /Fallstrick/i)
  const entries = parseEntries(section)
  if (!section.length) {
    push('structure', 1, 'Keine Fallstrick-Sektion gefunden — die Eintrags-Prüfungen liefen ins Leere')
  } else if (entries.length < limits.minEntries) {
    push(
      'structure',
      section[0].line,
      `nur ${entries.length} Fallstrick-Einträge erkannt (< ${limits.minEntries}) — Format geändert? ` +
        'Die Eintrags-Budgets prüfen sonst nichts',
    )
  }
  for (const { line, text: l } of strayLines(section)) {
    push('stray-prose', line, `„${l.trim().slice(0, 60)}…" gehört zu keinem Fallstrick-Eintrag`)
  }

  // The aggregate budgets cannot protect a claim: deleting a meta-rule and
  // spending its words elsewhere would still fit. Scope these checks to the
  // first numbered rule so scattering the right words across neighbouring
  // rules cannot manufacture compliance.
  const metaSection = sliceSection(src, /Drei Meta-Regeln/i)
  const rootCauseStart = metaSection.findIndex(({ text: l }) => ROOT_CAUSE_RULE_RE.test(l))
  if (rootCauseStart < 0) {
    push('meta-rule', metaSection[0]?.line ?? 1, 'Meta-Regel „Root-Cause vor Fix" nicht gefunden')
  } else {
    const nextRuleOffset = metaSection
      .slice(rootCauseStart + 1)
      .findIndex(({ text: l }) => NUMBERED_META_RULE_RE.test(l))
    const rootCauseEnd = nextRuleOffset < 0
      ? metaSection.length
      : rootCauseStart + 1 + nextRuleOffset
    const rootCauseLines = metaSection.slice(rootCauseStart, rootCauseEnd)
    const rootCauseText = rootCauseLines.map(({ text: l }) => l).join(' ').replace(/\s+/g, ' ')
    const rootCauseLine = rootCauseLines[0].line

    for (const requirement of ROOT_CAUSE_REQUIREMENTS) {
      if (!requirement.re.test(rootCauseText)) push('meta-rule', rootCauseLine, requirement.detail)
    }
  }

  for (const entry of entries) {
    if (entry.lines.length > limits.maxEntryLines) {
      push(
        'entry-too-long',
        entry.line,
        `„${entry.title}" braucht ${entry.lines.length} Zeilen > ${limits.maxEntryLines}`,
      )
    }
    const actionIdx = entry.lines.findIndex((l) => ACTION_RE.test(l))
    if (actionIdx < 0) {
      push('no-prompt', entry.line, `„${entry.title}" nennt kein „→ *Prompt:*" oder „→ *Mechanismus:*" — Risiko ohne Lösung`)
    } else if (actionIdx > limits.maxRiskLines) {
      push(
        'risk-too-long',
        entry.line,
        `„${entry.title}" beschreibt das Risiko in ${actionIdx} Zeilen > ${limits.maxRiskLines}`,
      )
    }
  }

  return { ok: violations.length === 0, violations }
}

/** Render an audit result as the guard's block message. */
export function formatViolations(violations) {
  if (!violations.length) return ''
  const body = violations
    .map((v) => `  · Zeile ${v.line} [${v.kind}]: ${v.detail}`)
    .join('\n')
  return (
    'VIBE-CODING-ANLEITUNG VERLETZT IHREN KURZFORM-VERTRAG ' +
    `(${violations.length} Verstoß/Verstöße):\n${body}\n` +
    'Die Anleitung ist eine KURZE Einsteiger-Anleitung: Pflichtaussagen und Struktur ' +
    'bleiben erhalten; ausführliche Projekterfahrung gehört nach ' +
    'docs/analysis_de/retrospektive-zusammenarbeit.md — kürze dort hinüber; das Budget steigt ' +
    'nur um die gemessene Größe eines wirklich neuen Tipps. Prüfen mit: node scripts/guide-brevity-guard.mjs --status'
  )
}
